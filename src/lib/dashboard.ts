/**
 * Pure view-model builders for the JobPilot dashboard.
 *
 * The host HTTP route returns this JSON; the Client dashboard renders it.
 * Keeping the projection here makes it testable without a browser.
 */

import * as Engine from './engine.js'
import { getActiveResume, summarizeResume, mergeResumeIntoProfile, scoreResumeForJob, buildResumeRecord } from './resume.js'
import { listSites } from './sites.js'

/** Same coercion the Host applies, kept here so the view model is self-contained. */
function normalizePreferences(input: unknown): JobPilotPreferences {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<JobPilotPreferences>
  const score = Number(raw.autoOutreachMinScore)
  const cap = Number(raw.autoOutreachMaxPerRun)
  return {
    platforms: Array.isArray(raw.platforms) ? raw.platforms.filter((v: unknown) => typeof v === 'string') : [],
    platformMode: raw.platformMode === 'selected' ? 'selected' : 'all',
    autoOutreach: raw.autoOutreach === true,
    autoOutreachMinScore: Number.isFinite(score) ? Math.max(60, Math.min(100, Math.round(score))) : 80,
    autoOutreachRequireResume: raw.autoOutreachRequireResume !== false,
    autoOutreachMaxPerRun: Number.isFinite(cap) ? Math.max(1, Math.min(20, Math.round(cap))) : 5,
  }
}
import type {
  Approval,
  ApprovalKind,
  ApprovalStatus,
  Grade,
  IsoTimestamp,
  JobInput,
  JobMatch,
  JobPilotPreferences,
  JobPilotState,
  JobTrack,
  MatchSummary,
  NormalizedProfile,
  ProfileInput,
  ProfileReadiness,
  ResumeMatch,
  ResumeRecord,
  ResumeSummary,
  SearchBrief,
  SearchLogEntry,
  SessionEvent,
  SessionStatus,
} from './types.js'

const TOP_MATCH_LIMIT = 30

/** Approval counters rendered as a compact pill row on the dashboard. */
interface ApprovalCounts {
  pending: number
  confirmed: number
  sent: number
  cancelled: number
  other: number
}

/** Histogram of letter grades for one session. */
type GradeCounts = Record<Grade, number>

/** The profile card of one session. */
interface SessionProfileView {
  currentTitle: string
  desiredRoles: string[]
  yearsExperience: number | null
  education: string
  skills: string[]
  cities: string[]
  workModes: string[]
  minMonthlySalaryK: number | null
  targetMonthlySalaryK: number | null
  companyPreferences: string[]
  dealbreakers: string[]
  strengths: string[]
  achievements: string[]
  completeness: number
  missing: string[]
  rawDescription: string
}

/**
 * One ranked job row. `weights` is stripped because the UI never renders it;
 * the pipeline columns (`rank`/`status`/`note`) come from the persisted tracks.
 */
export type SessionTopMatch = Omit<JobMatch, 'weights' | 'resumeMatch'> & {
  jobId: string | null
  rank: number
  status: SessionStatus
  note: string
  manualOutreach: boolean
  url: string
  resumeMatch?: ResumeMatch | null
}

/** Aggregate counters for one session. */
export interface SessionStats extends MatchSummary {
  averageConfidence: number
  grades: GradeCounts
  byStatus: Record<string, number>
  approvals: ApprovalCounts
  queriesRun: number
}

/** One row of the "待确认" approval list. */
export interface PendingApprovalView {
  id?: string
  kind?: ApprovalKind
  jobId?: string
  text?: string
  createdAt?: IsoTimestamp | null
}

/** One row of the "最近审批" list. */
export interface ActiveApprovalView {
  id?: string
  kind?: ApprovalKind
  status?: ApprovalStatus
  jobId?: string
  text?: string
  createdAt?: IsoTimestamp | null
}

/** One row of the search-coverage list. */
export interface SessionSearchLogView {
  at?: IsoTimestamp | null
  query?: string
  submitted?: number
  newCount?: number
}

/** One row of the recent-activity list. */
export interface SessionEventView {
  at?: IsoTimestamp | null
  type?: string
  summary?: string
}

/** The per-session dashboard projection. */
export interface SessionView {
  id: string
  updatedAt: IsoTimestamp
  createdAt: IsoTimestamp | null
  profile: SessionProfileView | null
  brief: SearchBrief | null
  stats: SessionStats
  topMatches: SessionTopMatch[]
  shownMatches: number
  searchLog: SessionSearchLogView[]
  pendingApprovals: PendingApprovalView[]
  recentEvents: SessionEventView[]
  activeApprovals: ActiveApprovalView[]
}

/** Cross-session counters for the dashboard header. */
export interface OverviewTotals {
  sessions: number
  jobs: number
  apply: number
  consider: number
  verify: number
  skip: number
  topScore: number
  averageScore: number
}

/** The cross-session projection returned by the host route. */
export interface OverviewPayload {
  ok: true
  version: number
  generatedAt: IsoTimestamp
  demo: boolean
  demoNote?: string
  resume: ResumeSummary | null
  /** Search/outreach policy the user configured; drives the dashboard controls. */
  preferences?: JobPilotPreferences
  /** Adapted sites with their display names, so the UI need not hard-code them. */
  sites?: Array<{ id: string; name: string }>
  totals: OverviewTotals
  sessions: SessionView[]
}

/**
 * A session as persisted in `state.json`. Technically it is `SessionState`, but
 * the file is read from disk and may be malformed or older, so every field is
 * optional and re-guarded at each use site.
 */
interface PersistedSession {
  createdAt?: IsoTimestamp | null
  updatedAt?: IsoTimestamp | null
  profile?: ProfileInput | NormalizedProfile | null
  brief?: SearchBrief | null
  jobs?: JobInput[]
  statuses?: Record<string, Partial<JobTrack>>
  approvals?: Approval[]
  events?: SessionEvent[]
  searchLog?: SearchLogEntry[]
}

function round1(value: number): number {
  return Math.round(Number(value) * 10) / 10
}

function emptyApprovals(): ApprovalCounts {
  return { pending: 0, confirmed: 0, sent: 0, cancelled: 0, other: 0 }
}

/** Deep-copy the brief so the view never aliases persisted state. */
function briefView(brief: SearchBrief | null | undefined): SearchBrief | null {
  if (!brief) return null
  return JSON.parse(JSON.stringify(brief)) as SearchBrief
}

function profileView(
  profile: ProfileInput | NormalizedProfile | null | undefined,
  readiness?: ProfileReadiness,
): SessionProfileView | null {
  if (!profile) return null
  const p = Engine.normalizeProfile(profile)
  return {
    currentTitle: p.currentTitle,
    desiredRoles: p.desiredRoles,
    yearsExperience: p.yearsExperience,
    education: p.education,
    skills: p.skills,
    cities: p.cities,
    workModes: p.workModes,
    minMonthlySalaryK: p.minMonthlySalaryK,
    targetMonthlySalaryK: p.targetMonthlySalaryK,
    companyPreferences: p.companyPreferences,
    dealbreakers: p.dealbreakers,
    strengths: p.strengths.slice(0, 4),
    achievements: p.achievements.slice(0, 3),
    completeness: readiness?.score ?? 0,
    missing: (readiness?.missing ?? []).map(item => item.question).slice(0, 4),
    rawDescription: p.rawDescription.slice(0, 260),
  }
}

/** Build the display model for one Session's JobPilot state. */
export function buildSessionView(
  id: string,
  session: unknown,
  now: Date = new Date(),
  resume: ResumeRecord | null = null,
): SessionView {
  const s: PersistedSession = session && typeof session === 'object' ? session as PersistedSession : {}
  const jobs: JobInput[] = Array.isArray(s.jobs) ? s.jobs : []
  const statuses: Record<string, Partial<JobTrack>> = s.statuses && typeof s.statuses === 'object' ? s.statuses : {}
  const approvalsList: Approval[] = Array.isArray(s.approvals) ? s.approvals : []
  const events: SessionEvent[] = Array.isArray(s.events) ? s.events : []
  const searchLog: SearchLogEntry[] = Array.isArray(s.searchLog) ? s.searchLog : []

  const effectiveProfile = resume ? mergeResumeIntoProfile(s.profile, resume) : s.profile
  const scored = jobs.map((job, index) => ({ job, index, match: Engine.scoreJob(job, effectiveProfile, s.brief) }))
    .sort((a, b) => b.match.score - a.match.score || b.match.confidence - a.match.confidence || a.index - b.index)

  const stats = Engine.summarizeMatches(scored.map(x => x.match))
  const grades: GradeCounts = { S: 0, A: 0, B: 0, C: 0, D: 0 }
  for (const x of scored) grades[x.match.grade] = (grades[x.match.grade] ?? 0) + 1
  const avgConfidence = scored.length ? round1(scored.reduce((sum, x) => sum + x.match.confidence, 0) / scored.length) : 0

  const byStatus: Record<string, number> = {}
  for (const job of jobs) {
    const status = statuses[job.id as string]?.status ?? 'new'
    byStatus[status] = (byStatus[status] ?? 0) + 1
  }

  const approvals = emptyApprovals()
  for (const a of approvalsList) approvals[a.status] = (approvals[a.status] ?? 0) + 1

  const readiness = Engine.profileReadiness(effectiveProfile ?? {})
  const topMatches: SessionTopMatch[] = scored.slice(0, TOP_MATCH_LIMIT).map((x, i) => {
    const st = statuses[x.job.id as string] ?? null
    const { weights: _weights, ...match } = x.match
    return {
      ...match,
      jobId: x.job.id ?? match.jobId,
      rank: i + 1,
      status: st?.status ?? 'new',
      note: st?.note ?? '',
      manualOutreach: st?.manualOutreach === true,
      url: x.job.url ?? '',
      ...(resume ? { resumeMatch: scoreResumeForJob(resume, x.job) } : {}),
    }
  })

  return {
    id,
    updatedAt: s.updatedAt ?? s.createdAt ?? now.toISOString(),
    createdAt: s.createdAt ?? null,
    profile: profileView(effectiveProfile, readiness),
    brief: briefView(s.brief),
    stats: {
      ...stats,
      averageConfidence: avgConfidence,
      grades,
      byStatus,
      approvals,
      queriesRun: new Set(searchLog.map(x => x.query)).size,
    },
    topMatches,
    shownMatches: topMatches.length,
    searchLog: searchLog.slice(-8).map(x => ({ at: x.at ?? null, query: x.query ?? '', submitted: x.submitted ?? 0, newCount: x.newCount ?? 0 })),
    pendingApprovals: approvalsList.filter(a => a.status === 'pending').slice(0, 6).map(a => ({ id: a.id, kind: a.kind, jobId: a.jobId, text: a.text, createdAt: a.createdAt ?? null })),
    recentEvents: events.slice(-12).reverse().map(e => ({ at: e.at ?? null, type: e.type ?? '', summary: e.summary ?? '' })),
    activeApprovals: approvalsList.slice(-8).reverse().map(a => ({ id: a.id, kind: a.kind, status: a.status, jobId: a.jobId, text: (a.text ?? '').slice(0, 120), createdAt: a.createdAt ?? null })),
  }
}

/** Build the cross-session dashboard projection returned by the host route. */
export function buildOverview(state: unknown, now: Date = new Date()): OverviewPayload {
  const root = state && typeof state === 'object' ? state as { sessions?: Record<string, unknown> } : {}
  const rawSessions = root.sessions && typeof root.sessions === 'object' ? root.sessions : {}
  const activeResume = getActiveResume(state as JobPilotState)
  const resume = summarizeResume(activeResume)
  const sessions: SessionView[] = []
  for (const [id, session] of Object.entries(rawSessions)) {
    if (!session || typeof session !== 'object') continue
    const candidate = session as PersistedSession
    const hasData = !!candidate.profile || !!candidate.brief ||
      (Array.isArray(candidate.jobs) && candidate.jobs.length > 0) ||
      (Array.isArray(candidate.approvals) && candidate.approvals.length > 0)
    if (!hasData) continue
    sessions.push(buildSessionView(id, session, now, activeResume))
  }
  sessions.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))

  let totalJobs = 0, totalApply = 0, totalConsider = 0, totalVerify = 0, totalSkip = 0
  let weightedScore = 0, topScore = 0
  for (const s of sessions) {
    totalJobs += s.stats.total
    totalApply += s.stats.apply
    totalConsider += s.stats.consider
    totalVerify += s.stats.verify
    totalSkip += s.stats.skip
    weightedScore += s.stats.averageScore * s.stats.total
    topScore = Math.max(topScore, s.stats.topScore)
  }
  return {
    ok: true,
    version: 1,
    generatedAt: now.toISOString(),
    demo: false,
    resume,
    preferences: normalizePreferences((state as JobPilotState)?.preferences),
    sites: listSites().map(s => ({ id: s.id, name: s.name })),
    totals: {
      sessions: sessions.length, jobs: totalJobs, apply: totalApply, consider: totalConsider,
      verify: totalVerify, skip: totalSkip, topScore,
      averageScore: totalJobs ? round1(weightedScore / totalJobs) : 0,
    },
    sessions,
  }
}

const DEMO_PROFILE: ProfileInput = {
  rawDescription: '5 年前端开发，主攻 React / TypeScript，做过性能优化与组件库建设，带过 3 人小组。本科，想在 上海 找前端开发工作。',
  desiredRoles: ['前端开发工程师'],
  currentTitle: '前端开发工程师',
  yearsExperience: 5,
  skills: ['React', 'TypeScript', 'Vue', 'Webpack', 'Vite', '性能优化', '前端工程化', '团队管理'],
  strengths: ['组件库与工程化', '性能优化'],
  achievements: ['首屏 3s → 1s', '组件库被 10+ 业务线复用'],
  education: '本科',
  cities: ['上海'],
  workModes: ['hybrid'],
  minMonthlySalaryK: 25,
  targetMonthlySalaryK: 35,
  companyPreferences: ['大厂'],
  dealbreakers: ['不加班'],
  notes: '示例档案，仅用于看板预览',
}

const DEMO_JOBS: JobInput[] = [
  {
    id: 'demo-1', source: 'boss', url: 'https://example.invalid/jobs/1', title: '高级前端开发工程师', company: '星云科技', city: '上海',
    salaryText: '35-50K·16薪', experienceText: '5-10年', education: '本科',
    description: '一线互联网大厂核心交易团队，负责 React + TypeScript 前端架构与性能优化，推进组件库与工程化建设；周末双休，不加班。',
    tags: ['React', 'TypeScript', 'Webpack'], benefits: ['周末双休', '弹性工作', '五险一金'], companyType: '大型互联网公司', companySize: '10000人以上', industry: '互联网',
  },
  {
    id: 'demo-2', source: 'boss', url: 'https://example.invalid/jobs/2', title: '前端开发工程师（React）', company: '青木数据', city: '上海',
    salaryText: '25-35K·14薪', experienceText: '3-5年', education: '本科',
    description: '负责数据产品 React + TypeScript 前端开发，熟悉 Vue、Webpack、Vite；周末双休，弹性上下班。',
    tags: ['React', 'TypeScript', 'Vite'], benefits: ['周末双休', '弹性上下班'], companyType: '民营', companySize: '500-999人', industry: '数据服务',
  },
  {
    id: 'demo-3', source: 'boss', url: 'https://example.invalid/jobs/3', title: '前端架构师', company: '远见智能', city: '上海',
    salaryText: '40-60K·15薪', experienceText: '5-10年', education: '本科',
    description: '负责前端架构设计、React 技术方案、组件化与前端工程化，指导团队完成性能优化与技术选型；双休。',
    tags: ['React', 'TypeScript', '前端工程化'], benefits: ['双休'], companyType: '民营', companySize: '1000-9999人', industry: '人工智能',
  },
  {
    id: 'demo-4', source: 'boss', url: 'https://example.invalid/jobs/4', title: '全栈开发工程师（Node.js）', company: '海盐科技', city: '上海',
    salaryText: '25-40K·13薪', experienceText: '3-5年', education: '本科',
    description: '负责 React + Node.js 全栈开发，TypeScript 优先，参与前端工程化建设；双休不加班。',
    tags: ['React', 'Node.js', 'TypeScript'], benefits: ['双休', '不加班'], companyType: '民营', companySize: '100-499人', industry: '企业服务',
  },
  {
    id: 'demo-5', source: 'boss', url: 'https://example.invalid/jobs/5', title: '小程序开发工程师', company: '微木科技', city: '上海',
    salaryText: '20-30K·13薪', experienceText: '3-5年', education: '本科',
    description: '负责微信小程序与 H5 开发，熟悉 React 或 Vue，有跨端经验优先；周末双休。',
    tags: ['小程序', 'React', 'Vue'], benefits: ['周末双休'], companyType: '民营', companySize: '100-499人', industry: '电商',
  },
  {
    id: 'demo-6', source: 'boss', url: 'https://example.invalid/jobs/6', title: 'Web前端工程师（数据可视化）', company: '青柠科技', city: '上海',
    salaryText: '22-32K·13薪', experienceText: '3-5年', education: '本科',
    description: '负责数据可视化前端开发，熟练 React、TypeScript、Webpack，有性能优化经验；双休。',
    tags: ['React', 'TypeScript', '数据可视化'], benefits: ['双休'], companyType: '民营', companySize: '100-499人', industry: '数据服务',
  },
  {
    id: 'demo-7', source: 'boss', url: 'https://example.invalid/jobs/7', title: '高级前端开发工程师', company: '极光电商', city: '上海',
    salaryText: '30-45K·14薪', experienceText: '5-10年', education: '本科',
    description: '负责 React + TypeScript 前端开发，核心大促项目；大小周，项目攻坚期需加班。',
    tags: ['React', 'TypeScript'], benefits: [], companyType: '民营', companySize: '1000-9999人', industry: '电商',
  },
  {
    id: 'demo-8', source: 'boss', url: 'https://example.invalid/jobs/8', title: 'Java后端开发工程师', company: '山岚科技', city: '上海',
    salaryText: '20-30K·14薪', experienceText: '3-5年', education: '本科',
    description: '负责 Java、Spring Boot 后端服务开发，MySQL、Redis 使用经验。',
    tags: ['Java', 'Spring Boot', 'MySQL'], benefits: ['双休'], companyType: '民营', companySize: '500-999人', industry: '企业服务',
  },
  {
    id: 'demo-9', source: 'boss', url: 'https://example.invalid/jobs/9', title: '销售经理', company: '宏图科技', city: '上海',
    salaryText: '10-20K', experienceText: '1-3年', education: '大专',
    description: '负责大客户销售、客户开发与商务谈判，底薪加提成。',
    tags: ['销售'], benefits: [], companyType: '民营', companySize: '100-499人', industry: '广告营销',
  },
  {
    id: 'demo-10', source: 'boss', url: 'https://example.invalid/jobs/10', title: '前端开发工程师', company: '澄海网络', city: '上海',
    salaryText: '面议', experienceText: '3-5年', education: '本科',
    description: '', tags: [], benefits: [], companyType: '民营', companySize: '20-99人', industry: '互联网',
  },
]

/** A demo track; the real store fills `nextFollowUpAt`, the preview omits it. */
type DemoTrack = Omit<JobTrack, 'nextFollowUpAt'> & { nextFollowUpAt?: string | null }

function demoTimestamp(offsetMinutes: number, base: number = Date.now()): IsoTimestamp {
  return new Date(base - offsetMinutes * 60_000).toISOString()
}

/** A clearly-labelled, fictional preview shown only when the user asks for demo data. */
export function buildDemoOverview(now: Date = new Date()): OverviewPayload {
  const profile = Engine.normalizeProfile(DEMO_PROFILE)
  const brief = Engine.createBrief({
    requestText: '想在上海找个前端的工作，钱多一点，不想加班，最好是大厂',
    profile,
    now,
  })
  brief.confirmation = { confirmed: true, confirmedAt: demoTimestamp(34), userQuote: '确认，就这样找', note: '示例确认' }
  brief.questions = []
  const scored = DEMO_JOBS.map(job => ({ job, match: Engine.scoreJob(job, profile, brief) }))

  const statuses: Record<string, DemoTrack> = {}
  const setStatus = (jobId: string, status: SessionStatus, note = ''): void => { statuses[jobId] = { jobId, status, note, createdAt: demoTimestamp(30), updatedAt: demoTimestamp(5), history: [] } }
  setStatus('demo-1', 'contacted', '已发送打招呼，等待回复')
  setStatus('demo-2', 'shortlisted', '待确认打招呼')
  setStatus('demo-3', 'shortlisted', '待评估')
  setStatus('demo-4', 'shortlisted', '待评估')
  setStatus('demo-5', 'new')
  setStatus('demo-6', 'new')
  setStatus('demo-7', 'new')
  setStatus('demo-8', 'new')
  setStatus('demo-9', 'new')
  setStatus('demo-10', 'new')

  const approvals: Approval[] = [
    { id: 'apr-demo-1', jobId: 'demo-1', kind: 'greeting', text: '您好，我是 5 年前端，主攻 React / TypeScript，做过性能优化和组件库建设，看到贵司高级前端岗位很匹配，想和您聊聊。', status: 'sent', createdAt: demoTimestamp(25), confirmedAt: demoTimestamp(20), sentAt: demoTimestamp(18), userQuote: '确认发送', evidence: '消息气泡显示 已送达' },
    { id: 'apr-demo-2', jobId: 'demo-2', kind: 'greeting', text: '您好，我是 5 年前端，React / TypeScript 熟练，做过首屏性能优化，想了解这个岗位。', status: 'pending', createdAt: demoTimestamp(8) },
  ]

  const events: SessionEvent[] = [
    { at: demoTimestamp(40), type: 'profile.save', summary: '职业档案已保存（完整度 100%）' },
    { at: demoTimestamp(34), type: 'plan.confirm', summary: '用户确认了求职需求' },
    { at: demoTimestamp(30), type: 'match.ingest', summary: '录入 10 条岗位（来自 5 个搜索词）' },
    { at: demoTimestamp(25), type: 'approval.request', summary: '为星云科技 高级前端开发工程师生成打招呼草稿' },
    { at: demoTimestamp(20), type: 'approval.confirm', summary: '用户确认发送：确认发送' },
    { at: demoTimestamp(18), type: 'approval.sent', summary: '已记录发送：星云科技 高级前端开发工程师' },
    { at: demoTimestamp(5), type: 'track.update', summary: '星云科技 高级前端开发工程师 → contacted' },
  ]
  const searchLog: SearchLogEntry[] = [
    { at: demoTimestamp(32), query: '前端开发工程师', submitted: 8, newCount: 4 },
    { at: demoTimestamp(31), query: '前端工程师', submitted: 7, newCount: 3 },
    { at: demoTimestamp(30), query: 'web前端', submitted: 5, newCount: 1 },
    { at: demoTimestamp(29), query: '全栈工程师', submitted: 5, newCount: 1 },
    { at: demoTimestamp(28), query: 'React 前端开发', submitted: 4, newCount: 1 },
  ]

  const sessionState = {
    createdAt: demoTimestamp(45), updatedAt: demoTimestamp(5),
    profile, brief, jobs: DEMO_JOBS, statuses, approvals, events, searchLog,
  }
  const demoResume = buildResumeRecord({
    fileName: '示例简历-前端-5年.pdf', mime: 'application/pdf', now,
    text: '示例候选人\n求职意向：前端开发工程师\n电话：13800001234\n邮箱：demo.candidate@example.com\n现居：上海\n工作年限：5年\n\n教育背景\n2016.09-2020.06  华东理工大学 计算机科学与技术 本科\n\n工作经历\n2020.07-至今  星云科技 高级前端开发工程师\n负责 React + TypeScript 前端开发，建设组件库与工程化体系，主导首屏性能优化。\n\n项目经历\n组件库与前端工程化：搭建 Webpack / Vite 构建，组件被 10+ 业务线复用。\n性能优化：首屏从 3 秒优化到 1 秒。\n\n专业技能\nReact、TypeScript、Vue、Webpack、Vite、前端工程化、性能优化、团队管理',
  })
  const overview = buildOverview({ sessions: { 'demo-session': sessionState }, resumes: [demoResume], activeResumeId: demoResume.id }, now)
  overview.demo = true
  overview.demoNote = '演示数据为虚构示例，仅用于预览看板。'
  // Sort the demo jobs by computed score so topMatches is stable and informative.
  const top = overview.sessions[0].topMatches
  if (top) top.sort((a, b) => b.score - a.score)
  return overview
}
