/**
 * Site adapters for JobPilot's computer-use workflows.
 *
 * These are deterministic descriptions of sites that JobPilot has been taught
 * to read with a real browser. The Kuaishou adapter was checked against the
 * live social-recruitment detail page on 2026-12-15 (job id 32081).
 */

import type { JobInput } from './types.js'

/**
 * One supported job site. Every field is optional except the routing keys,
 * because the adapters were filled in incrementally: only the sites with a
 * documented workflow carry `detailFields` / `applyNotes` / `login` / `notes`.
 */
export interface SiteProfile {
  id: string
  name: string
  hosts: string[]
  priority: number
  entry: string
  summary: string
  detailFields?: string[]
  applyNotes?: string[]
  applyControls?: string[]
  login?: string
  notes?: string[]
}

/** The compact registry row `listSites` returns (no long-form notes). */
export type SiteSummary = Pick<SiteProfile, 'id' | 'name' | 'hosts' | 'priority' | 'entry' | 'summary'>

/** The result of `parseKuaishouDetail`. */
export interface KuaishouParseResult {
  ok: boolean
  job: JobInput
  missing: string[]
  warnings: string[]
}

export const SITE_PROFILES: SiteProfile[] = [
  {
    id: 'boss', name: 'BOSS直聘', hosts: ['zhipin.com', 'www.zhipin.com'], priority: 1,
    entry: 'https://www.zhipin.com/',
    summary: '岗位量大，可直接和招聘者沟通。搜索页常见路径 /web/geek/jobs?query=…（参数会变，以页面为准）。',
    detailFields: ['职位名', '公司', '薪资', '城市/区', '经验', '学历', '职位描述', '任职要求', '招聘者活跃度'],
    applyNotes: ['页面有「立即沟通」「投递简历」等入口；点击「立即沟通」可能同时发默认招呼语/微简历。'],
  },
  {
    id: 'kuaishou', name: '快手招聘', hosts: ['zhaopin.kuaishou.cn'], priority: 2,
    entry: 'https://zhaopin.kuaishou.cn/recruit/official/',
    summary: '快手官方招聘站：顶部有「社会招聘 / 日常实习 / 校园招聘 / 关于快手」。社招详情为 hash SPA：/recruit/official/#/official/social/job-info/<id>。',
    detailFields: ['职位名称', '职位类别', '职位性质', '工作年限', '工作地点', '更新时间', '职位描述', '任职要求'],
    applyControls: ['页面底部复选框「我已阅读并同意隐私政策」', '页面底部按钮「投递简历」'],
    login: '页面右上角「注册/登录」。未登录也可阅读完整 JD；投递前登录/短信/扫码验证由用户本人在同一浏览器完成。',
    notes: [
      '已实测（2026-12-15）直接打开 job-info/32081 得到「内容运营（健身）-【主站】」详情，无需登录可读全部 JD。',
      'Chrome 的 getAccessibilityTree 在本机只返回浏览器 chrome（不含网页正文）；应 getScreenshot 观察页面文字，必要时 Ctrl+A、Ctrl+C 后读剪贴板。',
      '页面是 SPA，导航后等 3–5 秒或看到标题出现再截图；不依赖截图写死坐标，每次重读。',
      '该页未显示薪资；不要在 salaryText 编造数字。',
    ],
  },
  {
    id: 'liepin', name: '猎聘', hosts: ['liepin.com', 'www.liepin.com'], priority: 3,
    entry: 'https://www.liepin.com/',
    summary: '中高端岗位较多，详情含学历/经验/薪资；登录与验证由用户完成。',
  },
  {
    id: 'zhaopin', name: '智联招聘', hosts: ['zhaopin.com', 'www.zhaopin.com'], priority: 4,
    entry: 'https://www.zhaopin.com/',
    summary: '综合招聘站；搜索、筛选、详情与投递都按可见 UI 操作。',
  },
  {
    id: '51job', name: '前程无忧', hosts: ['51job.com', 'www.51job.com', 'jobs.51job.com'], priority: 5,
    entry: 'https://www.51job.com/',
    summary: '综合招聘站；搜索、筛选、详情与投递都按可见 UI 操作。',
  },
  {
    id: 'linkedin', name: 'LinkedIn', hosts: ['linkedin.com', 'www.linkedin.com'], priority: 6,
    entry: 'https://www.linkedin.com/jobs/',
    summary: '海外/外企岗位；Easy Apply 与站内申请均须用户明确确认后提交。',
  },
]

function norm(value: unknown): string {
  return String(value ?? '').trim().toLowerCase()
}

/** Match a site by id, display name, or URL hostname. */
export function findSite(value: string): SiteProfile | null {
  const raw = norm(value)
  if (!raw) return null
  let host = ''
  try { host = new URL(String(value)).hostname.toLowerCase() } catch { /* plain name */ }
  for (const profile of SITE_PROFILES) {
    if (raw === profile.id || raw === norm(profile.name)) return profile
    if (host && profile.hosts.some((h) => host === h || host.endsWith('.' + h))) return profile
    if (!host && profile.hosts.some((h) => raw.includes(h))) return profile
  }
  return null
}

/** The registry as the `jobpilot_site list/get` tools render it. */
export function listSites(): SiteSummary[] {
  return SITE_PROFILES.map((p) => ({ id: p.id, name: p.name, hosts: p.hosts, priority: p.priority, entry: p.entry, summary: p.summary }))
}

function firstLineAfter(lines: string[], heading: string): string {
  const start = lines.findIndex((line) => line === heading || line.includes(heading))
  if (start < 0) return ''
  const collected: string[] = []
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]
    if (/^(职位描述|任职要求|职位类别|职位性质|工作年限|工作地点|更新时间|我已阅读|Copyright)/.test(line)) break
    collected.push(line)
  }
  return collected.join('\n').trim()
}

/**
 * Parse the visible text copied/screenshotted from a Kuaishou social-recruitment
 * detail page into the Job fields expected by jobpilot_match.
 *
 * @param text - visible page text (copy-all or OCR output), line breaks preserved.
 * @param url - the page URL when known.
 */
export function parseKuaishouDetail(text: string, url = ''): KuaishouParseResult {
  const raw = String(text ?? '').replace(/\r/g, '').replace(/\u00a0/g, ' ')
  const lines = raw.split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const joined = lines.join('\n')
  const grab = (label: string): string => {
    const m = joined.match(new RegExp(label + '\\s*[：:]\\s*([^\\n]+)'))
    return m ? m[1].trim() : ''
  }
  let title = lines.find((line) => /【.+】/.test(line) && line.length <= 80 && !/(职位|要求|描述)/.test(line)) || ''
  if (!title) title = lines.slice(0, 5).find((line) => line.length >= 4 && line.length <= 50 && /(运营|工程师|开发|经理|专员|设计师|销售|产品|分析师|研究员|助理|顾问|编辑|会计|客服|实习生|总监|主管|架构师|算法|测试|设计|策划|研发|翻译|主播|讲师|律师|HR|人力)/i.test(line)) || ''
  title = title.replace(/\s*♥.*$/, '').replace(/\s+$/, '')

  const desc = firstLineAfter(lines, '职位描述')
  const req = firstLineAfter(lines, '任职要求')
  const description = [desc, req].filter(Boolean).join('\n').trim()
  const education = /博士|硕士|研究生/.test(req) ? (/博士/.test(req) ? '博士' : '硕士') : (/本科/.test(req) ? '本科' : (/大专|专科/.test(req) ? '大专' : ''))
  const city = grab('工作地点').split(/[，,、/]/)[0]?.trim() || ''
  const category = grab('职位类别')
  const jobType = grab('职位性质')

  const job: JobInput = {
    source: 'kuaishou',
    ...(url ? { url } : {}),
    title,
    company: '快手',
    city,
    jobType,
    experienceText: grab('工作年限'),
    education,
    salaryText: '',
    postedAt: grab('更新时间'),
    tags: [category, jobType].filter(Boolean),
    description,
  }
  const missing: string[] = []
  if (!title) missing.push('title')
  if (!description) missing.push('description')
  if (!city) missing.push('city')
  if (!grab('工作年限')) missing.push('experienceText')
  return {
    ok: missing.length === 0,
    job,
    missing,
    warnings: ['该页面未显示薪资，不要编造 salaryText。', '「投递简历」前需勾选「我已阅读并同意隐私政策」；投递必须经用户确认。'],
  }
}

/**
 * A compact Computer Use recipe for the live Kuaishou detail page. The model
 * runs the code through the ordinary cua_run_code tool; this is not a hidden
 * side effect and credentials never enter the script.
 */
export function kuaishouCuaRecipe(url?: string): string {
  const target = url || 'https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081'
  return [
    '// 1) read capabilities + pick the Chrome window (id from cua.listApps)',
    'const caps = await cua.getCapabilities(); inspect(caps)',
    'const apps = await cua.listApps(); inspect(apps.filter(a => /chrome|edge/i.test(a.id || a.displayName || "")))',
    '// const chrome = await cua.getApp("<id from listApps>"); const wins = await chrome.getWindows(); const win = await chrome.getWindow(wins[0].windowId)',
    '// 2) open a new tab and go to the job detail; wait for the SPA to render',
    'await win.pressKey("t", ["ctrl"]); await win.pressKey("l", ["ctrl"]); await win.typeText(' + JSON.stringify(target) + '); await win.pressKey("Enter"); await new Promise(r => setTimeout(r, 4000))',
    'inspect(await win.getScreenshot())',
    '// 3) Chrome accessibility may show only browser chrome; screenshot is the readable JD.',
    '// 4) verify the visible title/meta/职位描述/任职要求, then jobpilot_site action:"parse_kuaishou" with the text.',
    '// 5) DO NOT tick the privacy checkbox or click 投递简历 until the user explicitly confirms an approval.',
  ].join('\n')
}
