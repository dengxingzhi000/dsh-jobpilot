/**
 * Resume ingestion for JobPilot: section-aware chunking, a small deterministic
 * text embedding, basic-info extraction, and resume-vs-JD evidence scoring.
 *
 * The embedding is an offline hashed character/word n-gram vector
 * (`jp-hash-128-v1`). It is deliberately transparent: no API key, no network,
 * same input always produces the same vector. It is a retrieval signal, not a
 * claim of semantic understanding equal to a trained model.
 */

import * as Engine from './engine.js'
import type {
  JobInput,
  NormalizedProfile,
  ProfileInput,
  ResumeBasics,
  ResumeChunk,
  ResumeMatch,
  ResumeMatchChunk,
  ResumeRecord,
  ResumeSection,
  ResumeSummary,
} from './types.js'

export const EMBEDDING_MODEL = 'jp-hash-128-v1'
export const EMBEDDING_DIM = 128
const MAX_CHUNK_CHARS = 360

export function normalizeResumeText(value: unknown): string {
  return String(value ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

function round4(value: number): number {
  return Math.round(Number(value) * 10000) / 10000
}

/** Small stable string hash (FNV-1a 32-bit). */
export function hashString(value: unknown, seed = 2166136261): number {
  let h = seed >>> 0
  const s = String(value)
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function tokenizeForEmbedding(text: unknown): string[] {
  const s = String(text ?? '').normalize('NFKC').toLowerCase()
  const tokens: string[] = []
  const words = s.match(/[a-z][a-z0-9+#./_-]{1,}/g) || []
  for (const w of words) {
    tokens.push('w:' + w)
    if (w.length >= 5) tokens.push('p:' + w.slice(0, 4))
  }
  const cjk = s.match(/[\u4e00-\u9fff]+/g) || []
  for (const run of cjk) {
    for (let i = 0; i < run.length; i++) {
      tokens.push('c:' + run[i])
      if (i + 1 < run.length) tokens.push('b:' + run.slice(i, i + 2))
    }
  }
  for (const n of s.match(/\d+(?:\.\d+)?\+?/g) || []) tokens.push('n:' + n)
  return tokens
}

/** Deterministic 128-dim hashed, L2-normalised bag-of-n-grams vector. */
export function embedText(text: unknown, dimensions = EMBEDDING_DIM): number[] {
  const dim = Math.max(8, Math.min(1024, Math.floor(Number(dimensions) || EMBEDDING_DIM)))
  const vector: number[] = new Array(dim).fill(0)
  for (const token of tokenizeForEmbedding(text)) {
    const h = hashString(token)
    const bucket = h % dim
    const sign = ((h >>> 24) & 1) === 0 ? 1 : -1
    const weight = token.startsWith('w:') ? 1.6 : token.startsWith('b:') ? 1.2 : token.startsWith('p:') ? 0.6 : 0.7
    vector[bucket] += sign * weight
  }
  let norm = 0
  for (const v of vector) norm += v * v
  norm = Math.sqrt(norm)
  if (norm === 0) return vector.map(() => 0)
  return vector.map((v) => round4(v / norm))
}

/**
 * Cosine similarity of two vectors.
 *
 * `unknown` on purpose: callers may hand over anything that was persisted or
 * shipped as JSON, and the runtime already degrades malformed input to 0.
 */
export function cosineSimilarity(a: unknown, b: unknown): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
  if (!na || !nb) return 0
  return dot / Math.sqrt(na * nb)
}

const SECTION_RULES: Array<[string, string[]]> = [
  ['基本信息', ['基本信息', '个人信息', '基本资料', '联系方式', '个人资料']],
  ['求职意向', ['求职意向', '求职目标', '目标岗位', '应聘岗位', '期望职位']],
  ['教育经历', ['教育背景', '教育经历', '学历背景', '教育信息']],
  ['工作经历', ['工作经历', '工作经验', '实习经历', '职业经历', '工作履历']],
  ['项目经历', ['项目经历', '项目经验', '项目实践']],
  ['专业技能', ['专业技能', '技能特长', '技能清单', '技术栈', '技能证书', '技能']],
  ['证书奖项', ['证书奖项', '获奖经历', '荣誉奖项', '资格证书', '证书']],
  ['自我评价', ['自我评价', '个人总结', '个人简介', '自我介绍', '个人优势']],
]

function headingForLine(line: string): string | null {
  const cleaned = String(line).trim().replace(/^[#>*\-\s\d.、]+/, '').replace(/[【\[]|[】\]]/g, '').replace(/[：:]\s*$/, '').trim()
  if (!cleaned || cleaned.length > 20) return null
  for (const [heading, aliases] of SECTION_RULES) {
    if (aliases.includes(cleaned)) return heading
  }
  return null
}

/** Split a resume into heading-aware blocks (基本信息 / 教育经历 / 工作经历 / ...). */
export function splitResumeSections(text: unknown): ResumeSection[] {
  const lines = normalizeResumeText(text).split('\n')
  const sections: ResumeSection[] = []
  let current: { heading: string; lines: string[] } = { heading: '基本信息', lines: [] }
  for (const line of lines) {
    const h = headingForLine(line)
    if (h) {
      if (current.lines.some(x => x.trim())) sections.push({ heading: current.heading, text: current.lines.join('\n').trim() })
      current = { heading: h, lines: [] }
    } else {
      current.lines.push(line)
    }
  }
  if (current.lines.some(x => x.trim())) sections.push({ heading: current.heading, text: current.lines.join('\n').trim() })
  if (!sections.length && normalizeResumeText(text)) sections.push({ heading: '基本信息', text: normalizeResumeText(text) })
  return sections
}

function splitLongText(text: string, limit = MAX_CHUNK_CHARS): string[] {
  const paragraphs = String(text).split(/\n+/).map(x => x.trim()).filter(Boolean)
  const out: string[] = []
  let buf = ''
  const flush = (): void => { if (buf.trim()) out.push(buf.trim()); buf = '' }
  for (const para of paragraphs) {
    if (para.length > limit) {
      flush()
      const sentences = para.split(/(?<=[。！？!?；;])/)
      let line = ''
      for (const sentence of sentences) {
        if (line.length + sentence.length > limit && line) { out.push(line.trim()); line = '' }
        if (sentence.length > limit) {
          for (let i = 0; i < sentence.length; i += limit) out.push(sentence.slice(i, i + limit).trim())
        } else line += sentence
      }
      if (line.trim()) out.push(line.trim())
    } else if (buf.length + para.length + 1 > limit) {
      flush(); buf = para
    } else {
      buf = buf ? buf + '\n' + para : para
    }
  }
  flush()
  return out.length ? out : [String(text).trim()].filter(Boolean)
}

/** Heading-aware resume chunks with keywords and embeddings. */
export function chunkResume(text: unknown, dimensions = EMBEDDING_DIM): ResumeChunk[] {
  const sections = splitResumeSections(text)
  const chunks: ResumeChunk[] = []
  let index = 0
  for (const section of sections) {
    for (const part of splitLongText(section.text)) {
      const clean = part.trim()
      if (!clean) continue
      index += 1
      chunks.push({
        id: `chunk-${index}`,
        index,
        heading: section.heading,
        text: clean,
        charCount: clean.length,
        tokenEstimate: Math.ceil(clean.length / 1.6),
        keywords: Engine.extractSkills(section.heading + '\n' + clean).slice(0, 8),
        embedding: embedText(section.heading + '\n' + clean, dimensions),
        embeddingModel: EMBEDDING_MODEL,
      })
    }
  }
  return chunks
}

const DEGREE_ORDER = ['博士', '硕士', '研究生', '本科', '学士', '大专', '专科', '高中', '中专']

export function extractResumeBasics(text: unknown): ResumeBasics {
  const raw = normalizeResumeText(text)
  const grab = (label: string): string => {
    const m = raw.match(new RegExp('(?:' + label + ')\\s*[：:]\\s*([^\\n]+)'))
    return m ? m[1].trim().slice(0, 80) : ''
  }
  let name = grab('姓\\s*名|name')
  if (!name) {
    const first = raw.split('\n').map(x => x.trim()).find(Boolean) || ''
    if (/^[\u4e00-\u9fa5·]{2,6}$/.test(first)) name = first
  }
  const phoneMatch = raw.match(/(?:\+?86[-\s]?)?1[3-9]\d{9}/)
  const emailMatch = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
  const city = (grab('现居(?:地)?|所在城市|居住地|期望城市|工作地点').split(/[\s,，.。|/]/)[0] || '').trim()
  let years: number | null = null
  const yearsMatch = raw.match(/(?:工作年限|工作经验|相关经验)\s*[：:]?\s*(\d+(?:\.\d+)?)\s*年/) || raw.match(/(\d+(?:\.\d+)?)\s*年(?:以上)?(?:工作|研发|开发|运营|从业|相关)?经验/)
  if (yearsMatch) years = Number(yearsMatch[1])
  if (years === null) {
    const spans = [...raw.matchAll(/(20\d{2})[.\-/年]?(?:\d{1,2})?[.\-/月]?\s*(?:-|—|~|至|–)\s*(20\d{2}|至今|现在)/g)]
    let months = 0
    for (const s of spans) {
      const start = Number(s[1]); const end = /20\d{2}/.test(s[2]) ? Number(s[2]) : 2026
      months += Math.max(0, (end - start) * 12)
    }
    if (months) years = Math.round(months / 12 * 10) / 10
  }
  let education = ''
  for (const d of DEGREE_ORDER) if (raw.includes(d)) { education = d === '研究生' ? '硕士' : d === '学士' ? '本科' : d === '专科' ? '大专' : d; break }
  const intent = (grab('求职意向|求职目标|目标岗位|应聘岗位|期望职位').split(/[，,、|/]/)[0] || '').trim()
  const currentTitle = grab('当前职位|现任职位|当前岗位|职位') || intent || ''
  const skills = Engine.extractSkills(raw).slice(0, 40)
  return {
    name: name.slice(0, 40), phone: phoneMatch ? phoneMatch[0].replace(/\s+/g, '') : '', email: emailMatch ? emailMatch[0] : '',
    city, yearsExperience: years, education, currentTitle, desiredRoles: intent ? [intent] : [], skills,
    summary: raw.split('\n').map(x => x.trim()).filter(Boolean).slice(2).join(' ').slice(0, 220),
  }
}

/** Options `buildResumeRecord` accepts; only `text` is required. */
export interface BuildResumeOptions {
  text: unknown
  fileName?: string
  mime?: string
  size?: number | string | null
  filePath?: string
  now?: Date | string | number
  dimensions?: number
}

/** Build a complete persistable resume record from extracted text. */
export function buildResumeRecord({ text, fileName = 'resume.txt', mime = 'text/plain', size = 0, filePath = '', now = new Date(), dimensions = EMBEDDING_DIM }: BuildResumeOptions): ResumeRecord {
  const normalized = normalizeResumeText(text)
  if (!normalized) throw new Error('简历没有可解析的文字。')
  const chunks = chunkResume(normalized, dimensions)
  return {
    id: 'resume-' + hashString(fileName + '|' + normalized).toString(36),
    fileName: String(fileName || 'resume.txt').slice(0, 240),
    mime: String(mime || 'text/plain'),
    size: Number(size) || Buffer.byteLength(normalized, 'utf8'),
    uploadedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
    updatedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
    filePath: String(filePath || ''),
    text: normalized,
    charCount: normalized.length,
    chunkCount: chunks.length,
    chunks,
    basics: extractResumeBasics(normalized),
    embeddingModel: EMBEDDING_MODEL,
    embeddingDim: dimensions,
  }
}

/** Summary sent to the Browser UI; vectors stay on the Host. */
export function summarizeResume(record: ResumeRecord | null | undefined): ResumeSummary | null {
  if (!record) return null
  return {
    id: record.id, fileName: record.fileName, mime: record.mime, size: record.size,
    uploadedAt: record.uploadedAt, updatedAt: record.updatedAt, charCount: record.charCount,
    chunkCount: record.chunks?.length ?? record.chunkCount ?? 0,
    embeddingModel: record.embeddingModel || EMBEDDING_MODEL, embeddingDim: record.embeddingDim || EMBEDDING_DIM,
    basics: record.basics || {},
    chunks: (record.chunks || []).map((c) => ({
      id: c.id, index: c.index, heading: c.heading, text: c.text, charCount: c.charCount,
      tokenEstimate: c.tokenEstimate, keywords: c.keywords || [],
      embeddingDim: c.embedding?.length || 0,
      embeddingPreview: (c.embedding || []).slice(0, 8).map(v => Math.round(v * 1000) / 1000),
    })),
  }
}

/** The slice of persisted state `getActiveResume` reads; kept permissive. */
interface ResumeStateSlice {
  resumes?: ResumeRecord[] | null
  activeResumeId?: string | null
}

export function getActiveResume(state: ResumeStateSlice | null | undefined): ResumeRecord | null {
  const resumes: unknown = state?.resumes
  const list: ResumeRecord[] = Array.isArray(resumes) ? resumes : []
  if (!list.length) return null
  return list.find(r => r && r.id === state?.activeResumeId) || list[0]
}

/** Convert resume basics to the structured career profile that matching uses. */
export function profileFromResume(record: ResumeRecord | null | undefined): NormalizedProfile {
  if (!record) return Engine.normalizeProfile({})
  const b: Partial<ResumeBasics> = record.basics || {}
  return Engine.normalizeProfile({
    rawDescription: String(record.text || '').slice(0, 6000),
    currentTitle: b.currentTitle || '',
    desiredRoles: b.desiredRoles || [],
    yearsExperience: b.yearsExperience,
    skills: b.skills || [],
    education: b.education || '',
    cities: b.city ? [b.city] : [],
  })
}

export function mergeResumeIntoProfile(
  existing: ProfileInput | NormalizedProfile | null | undefined,
  record: ResumeRecord | null | undefined,
): NormalizedProfile {
  if (!existing) return profileFromResume(record)
  const old = Engine.normalizeProfile(existing)
  const from = profileFromResume(record)
  return Engine.normalizeProfile({
    ...old,
    rawDescription: old.rawDescription || from.rawDescription,
    currentTitle: old.currentTitle || from.currentTitle,
    desiredRoles: old.desiredRoles.length ? old.desiredRoles : from.desiredRoles,
    yearsExperience: old.yearsExperience ?? from.yearsExperience,
    skills: [...old.skills, ...from.skills],
    education: old.education || from.education,
    cities: old.cities.length ? old.cities : from.cities,
  })
}

/** Compare a job's text with the resume chunks using vector cosine; return top evidence. */
export function scoreResumeForJob(record: ResumeRecord | null | undefined, job: JobInput | null | undefined): ResumeMatch | null {
  if (!record || !Array.isArray(record.chunks) || !record.chunks.length) return null
  const jobText = [job?.title, job?.company, job?.description, ...(Array.isArray(job?.tags) ? job.tags : [])].filter(Boolean).join('\n')
  const qv = embedText(jobText, record.embeddingDim || EMBEDDING_DIM)
  const ranked: ResumeMatchChunk[] = record.chunks.map((c) => ({
    id: c.id, heading: c.heading, text: String(c.text || '').slice(0, 140),
    similarity: Math.round(cosineSimilarity(c.embedding, qv) * 1000) / 1000,
  })).sort((a, b) => b.similarity - a.similarity)
  const top = ranked.slice(0, 3)
  const raw = top[0]?.similarity ?? 0
  // Cosine from hashed n-grams is small in absolute value; map a likely range
  // to a 0-100 relevance for display, and keep the raw cosine for transparency.
  const score = Math.round(Math.max(0, Math.min(100, raw * 300)) * 10) / 10
  const skillLower = (record.basics?.skills || []).map(s => String(s).toLowerCase())
  const jt = jobText.toLowerCase()
  return { score, topSimilarity: raw, topChunks: top, matchedSkills: (record.basics?.skills || []).filter((_, i) => jt.includes(skillLower[i])).slice(0, 10) }
}
