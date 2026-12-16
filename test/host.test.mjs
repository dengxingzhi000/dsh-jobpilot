import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as Plugin from '../index.js'

function setup(t, extraConfig = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobpilot-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const stateFile = path.join(dir, 'state.json')
  const tools = new Map()
  const skills = []
  const routes = []
  const ctx = {
    tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    get(key) {
      if (key === 'skills') return { register(skill) { skills.push(skill); return () => {} } }
      if (key === 'webServer') return { register(route) { routes.push(route); return () => {} } }
      return undefined
    },
  }
  Plugin.apply(ctx, { stateFile, defaultLimit: 10, maxJobs: 500, ...extraConfig })
  return { dir, stateFile, tools, skills, routes }
}

const exec = { agent: { id: 'jobpilot-test-session' } }
const call = (env, name, args, context = exec) => env.tools.get(name).execute(args, context)

test('registers eight tools and the jobpilot skill', (t) => {
  const env = setup(t)
  assert.deepEqual([...env.tools.keys()].sort(), ['jobpilot_guide', 'jobpilot_match', 'jobpilot_plan', 'jobpilot_preferences', 'jobpilot_profile', 'jobpilot_resume', 'jobpilot_site', 'jobpilot_track'])
  assert.equal(env.skills.length, 1)
  assert.equal(env.skills[0].name, 'jobpilot')
  assert.ok(env.skills[0].content.includes('cua_run_code'))
  assert.equal(env.skills[0].invocation.modelInvocable, true)
  for (const tool of env.tools.values()) {
    assert.equal(typeof tool.execute, 'function')
    assert.ok(tool.output && typeof tool.output.render === 'function')
    assert.equal(tool.parameters.type, 'object')
  }
})

test('full flow: profile -> brief -> confirm -> ingest -> score -> approval -> sent -> report -> persisted reload', async (t) => {
  const env = setup(t)
  const profile = await call(env, 'jobpilot_profile', { action: 'save', profile: {
    rawDescription: '我是 5 年前端开发，主要做 React、TypeScript、Vue，带过 3 人团队，做过性能优化。本科。',
    currentTitle: '前端开发工程师', yearsExperience: 5, cities: ['上海'],
    minMonthlySalaryK: 25, targetMonthlySalaryK: 35, education: '本科',
  } })
  assert.equal(profile.ok, true)
  assert.equal(profile.readiness.score, 100)

  const created = await call(env, 'jobpilot_plan', { action: 'create', requestText: '想在上海找个前端的工作，钱多一点，不想加班，最好是大厂' })
  assert.equal(created.brief.roleFamilies[0].key, 'frontend')
  assert.equal(created.needsUserConfirmation, true)
  assert.equal(created.brief.confirmation.confirmed, false)
  await assert.rejects(async () => call(env, 'jobpilot_plan', { action: 'confirm' }), /userQuote/)
  const confirmed = await call(env, 'jobpilot_plan', { action: 'confirm', userQuote: '对，就是这个意思' })
  assert.equal(confirmed.brief.confirmation.confirmed, true)

  const ingested = await call(env, 'jobpilot_match', { action: 'ingest', query: '前端开发工程师', jobs: [
    { source: 'boss', url: 'https://www.zhipin.com/job_detail/fake1.html', title: '高级前端开发工程师', company: '某科技公司', city: '上海', salaryText: '25-40K·15薪', experienceText: '3-5年', education: '本科', description: '负责 React + TypeScript 前端开发，熟悉 Vue 优先，有性能优化经验；周末双休，不加班。', tags: ['React', 'TypeScript'] },
    { source: 'boss', title: '销售经理', company: '某公司', city: '北京', salaryText: '8-12K', experienceText: '1-3年', education: '大专', description: '销售，996，大小周。', tags: ['销售'] },
  ] })
  assert.equal(ingested.accepted, 2); assert.equal(ingested.added, 2)
  assert.equal(ingested.results.length, 2)
  assert.equal(ingested.results[0].title, '高级前端开发工程师')
  assert.ok(ingested.results[0].score >= 80)
  assert.equal(ingested.results[1].verdict, 'skip')
  assert.equal(ingested.results[0].dimensions, undefined, 'summary detail should omit dimensions')
  assert.ok(ingested.stats.queriesRun === 1)

  const topId = ingested.results[0].jobId
  const detail = await call(env, 'jobpilot_match', { action: 'get', jobId: topId })
  assert.equal(detail.match.dimensions.length, 8)
  assert.equal(detail.match.dimensions.reduce((s, d) => s + d.weight, 0), 100)
  const full = await call(env, 'jobpilot_match', { action: 'rank', detail: 'full', limit: 1 })
  assert.equal(full.results[0].dimensions.length, 8)

  const approval = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: topId, kind: 'greeting', text: '您好，我是5年前端，React+TS，看到贵司前端岗，想请教一下。' })
  assert.equal(approval.approval.status, 'pending')
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'record_sent', approvalId: approval.approval.id }), /confirm_approval/)
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'confirm_approval', approvalId: approval.approval.id, userQuote: '' }), /userQuote/)
  const confirmedApproval = await call(env, 'jobpilot_track', { action: 'confirm_approval', approvalId: approval.approval.id, userQuote: '确认发送' })
  assert.equal(confirmedApproval.approval.status, 'confirmed')
  const sent = await call(env, 'jobpilot_track', { action: 'record_sent', approvalId: approval.approval.id, evidence: '消息气泡显示 已送达' })
  assert.equal(sent.approval.status, 'sent')
  assert.equal(sent.status.status, 'contacted')
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'record_sent', approvalId: approval.approval.id }), /confirm_approval/)

  const report = await call(env, 'jobpilot_track', { action: 'report' })
  assert.ok(report.report.includes('JobPilot 求职进展报告'))
  assert.ok(report.report.includes('高级前端开发工程师'))
  assert.equal(report.stats.total, 2)

  // Reload from disk with a fresh plugin context: state must survive.
  const env2 = setup(t, { stateFile: env.stateFile })
  const list = await call(env2, 'jobpilot_track', { action: 'list' })
  assert.equal(list.rows.length, 2)
  assert.equal(list.rows.find(r => r.jobId === topId).status, 'contacted')
  assert.ok(fs.existsSync(env.stateFile))
})

test('sessions are isolated and duplicate ingest updates rather than duplicates', async (t) => {
  const env = setup(t)
  const other = { agent: { id: 'another-session' } }
  const a = await call(env, 'jobpilot_profile', { action: 'save', profile: { desiredRoles: ['数据分析师'], skills: ['SQL', 'Python'] } })
  assert.equal(a.ok, true)
  const b = await call(env, 'jobpilot_profile', { action: 'get' }, other)
  assert.equal(b.exists, false)
  const job = { source: 'boss', url: 'https://example.test/job-1', title: '数据分析师', company: 'A公司', city: '上海', description: 'SQL Python 数据分析' }
  const first = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [job] })
  assert.equal(first.added, 1); assert.equal(first.total, 1)
  const second = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ ...job, salaryText: '20-30K' }] })
  assert.equal(second.added, 0); assert.equal(second.updated, 1); assert.equal(second.total, 1)
  const otherList = await call(env, 'jobpilot_match', { action: 'list' }, other)
  assert.equal(otherList.total, 0)
})

test('invalid job rows and unknown ids return clear errors without corrupting the state', async (t) => {
  const env = setup(t)
  const out = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ title: '只有标题' }, { title: 'A', company: 'B', city: '上海' }] })
  assert.equal(out.accepted, 1)
  assert.equal(out.invalid.length, 1)
  assert.equal(out.invalid[0].index, 0)
  await assert.rejects(async () => call(env, 'jobpilot_match', { action: 'get', jobId: 'nope' }), /找不到岗位/)
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'update', jobId: 'nope', status: 'contacted' }), /找不到岗位/)
  const report = await call(env, 'jobpilot_track', { action: 'report' })
  assert.ok(report.report.includes('暂无岗位') === false || report.stats.total === 1)
  assert.equal(report.stats.total, 1)
})

test('guide sections cover search, outreach and safety', async (t) => {
  const env = setup(t)
  const overview = await call(env, 'jobpilot_guide', { section: 'overview' })
  assert.ok(overview.text.includes('jobpilot_plan'))
  const search = await call(env, 'jobpilot_guide', { section: 'search' })
  assert.ok(search.text.includes('cua_run_code'))
  assert.ok(search.text.includes('getAccessibilityTree'))
  const safety = await call(env, 'jobpilot_guide', { section: 'safety' })
  assert.ok(safety.text.includes('确认'))
  assert.ok(safety.text.includes('验证码'))
})

test('output.render carries the structured payload the model needs (QA regression)', async (t) => {
  const env = setup(t)
  const saved = await call(env, 'jobpilot_profile', { action: 'save', profile: { rawDescription: '5 年前端，React，TypeScript', skills: ['React'], cities: ['上海'] } })
  const savedText = env.tools.get('jobpilot_profile').output.render({}, saved)[0].text
  assert.ok(savedText.includes('"profile"'))
  assert.ok(savedText.includes('React'))
  const got = await call(env, 'jobpilot_profile', { action: 'get' })
  const gotText = env.tools.get('jobpilot_profile').output.render({ action: 'get' }, got)[0].text
  assert.ok(gotText.includes('"readiness"'))
  assert.ok(gotText.includes('"skills"'))
  const listed = await call(env, 'jobpilot_track', { action: 'list' })
  const listText = env.tools.get('jobpilot_track').output.render({ action: 'list' }, listed)[0].text
  assert.ok(listText.includes('"rows"'))
  assert.ok(listText.includes('"stats"') || listText.includes('"byStatus"'))
  const guide = await call(env, 'jobpilot_guide', { section: 'overview' })
  assert.ok(env.tools.get('jobpilot_guide').output.render({}, guide)[0].text.includes('jobpilot_plan'))
})

test('card-level re-ingest preserves a previously captured full JD (QA regression)', async (t) => {
  const env = setup(t)
  await call(env, 'jobpilot_profile', { action: 'save', profile: { rawDescription: '5年前端 React TypeScript 本科', currentTitle: '前端开发工程师', yearsExperience: 5, skills: ['React', 'TypeScript'], cities: ['上海'], minMonthlySalaryK: 25, education: '本科' } })
  const brief = await call(env, 'jobpilot_plan', { action: 'create', requestText: '上海前端' })
  const base = { source: 'boss', url: 'https://www.zhipin.com/job_detail/merge-test.html', title: '高级前端开发工程师', company: '某某科技', city: '上海' }
  const first = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ ...base, salaryText: '25-40K·15薪', experienceText: '3-5年', education: '本科', description: '负责 React + TypeScript 前端开发，熟悉 Vue 优先，有性能优化经验；周末双休，不加班。', tags: ['React', 'TypeScript'] }] })
  const again = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [base] })
  assert.equal(again.updated, 1)
  assert.equal(again.results[0].score, first.results[0].score)
  const stored = await call(env, 'jobpilot_match', { action: 'get', jobId: again.results[0].jobId })
  assert.ok(stored.job.description.length > 40)
  assert.equal(stored.job.salaryText, '25-40K·15薪')
  assert.deepEqual(stored.job.tags, ['React', 'TypeScript'])
  assert.ok(brief.ok)
})

test('record_sent requires evidence and advanced update needs a sent approval or manualOutreach (QA regression)', async (t) => {
  const env = setup(t)
  const job = { id: 'j1', title: '前端开发工程师', company: 'A', city: '上海', description: 'React TypeScript 双休' }
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [job] })
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'update', jobId: 'j1', status: 'applied' }), /sent 审批|manualOutreach/)
  const manual = await call(env, 'jobpilot_track', { action: 'update', jobId: 'j1', status: 'applied', manualOutreach: true, note: '用户说已在官网自行投递' })
  assert.equal(manual.status.status, 'applied')
  assert.equal(manual.status.manualOutreach, true)

  // A different job proves the normal ledger path and evidence gate.
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ ...job, id: 'j2' }] })
  const a = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: 'j2', kind: 'greeting', text: '您好，我是5年前端。' })
  await call(env, 'jobpilot_track', { action: 'confirm_approval', approvalId: a.approval.id, userQuote: '确认发送' })
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'record_sent', approvalId: a.approval.id }), /evidence/)
  await assert.rejects(async () => call(env, 'jobpilot_track', { action: 'record_sent', approvalId: a.approval.id, evidence: '   ' }), /evidence/)
  const sent = await call(env, 'jobpilot_track', { action: 'record_sent', approvalId: a.approval.id, evidence: '消息气泡显示已送达' })
  assert.equal(sent.status.status, 'contacted')
  const replied = await call(env, 'jobpilot_track', { action: 'update', jobId: 'j2', status: 'replied' })
  assert.equal(replied.status.status, 'replied')
})

test('record_sent never rewinds a more advanced progress state (QA regression)', async (t) => {
  const env = setup(t)
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'j1', title: '前端开发工程师', company: 'A', city: '上海', description: 'React 双休' }] })
  const a1 = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: 'j1', kind: 'greeting', text: '第一句' })
  await call(env, 'jobpilot_track', { action: 'confirm_approval', approvalId: a1.approval.id, userQuote: '确认' })
  await call(env, 'jobpilot_track', { action: 'record_sent', approvalId: a1.approval.id, evidence: '已送达' })
  await call(env, 'jobpilot_track', { action: 'update', jobId: 'j1', status: 'interview_scheduled' })
  const a2 = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: 'j1', kind: 'greeting', text: '第二句' })
  await call(env, 'jobpilot_track', { action: 'confirm_approval', approvalId: a2.approval.id, userQuote: '确认' })
  const sent2 = await call(env, 'jobpilot_track', { action: 'record_sent', approvalId: a2.approval.id, evidence: '已送达' })
  assert.equal(sent2.status.status, 'interview_scheduled')
})

test('maxJobs trimming removes orphan statuses, and two store instances do not lose each other sessions (QA regression)', async (t) => {
  const env = setup(t, { maxJobs: 2 })
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'A', title: '前端A', company: 'A', city: '上海' }] })
  await call(env, 'jobpilot_track', { action: 'update', jobId: 'A', status: 'contacted', manualOutreach: true, note: '用户自报已联系' })
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'B', title: '前端B', company: 'B', city: '上海' }, { id: 'C', title: '前端C', company: 'C', city: '上海' }] })
  const list = await call(env, 'jobpilot_track', { action: 'list' })
  assert.equal(list.rows.length, 2)
  assert.deepEqual(list.stats.byStatus, { new: 2 })
  assert.ok(!JSON.stringify(list.stats.byStatus).includes('contacted'))

  const share = setup(t)
  const other = setup(t, { stateFile: share.stateFile })
  await call(share, 'jobpilot_profile', { action: 'save', profile: { desiredRoles: ['前端'] } }, { agent: { id: 'sess-a' } })
  await call(other, 'jobpilot_profile', { action: 'save', profile: { desiredRoles: ['后端'] } }, { agent: { id: 'sess-b' } })
  const fresh = setup(t, { stateFile: share.stateFile })
  assert.equal((await call(fresh, 'jobpilot_profile', { action: 'get' }, { agent: { id: 'sess-a' } })).exists, true)
  assert.equal((await call(fresh, 'jobpilot_profile', { action: 'get' }, { agent: { id: 'sess-b' } })).exists, true)
})

test('dashboard route is registered as an authenticated read-only JSON resource', async (t) => {
  const env = setup(t)
  const route = env.routes.find(r => r.path === '/api/dsh-jobpilot/overview')
  assert.ok(route)
  assert.equal(route.kind, 'exact')
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.resource, 'function')
  let res = await route.resource(new Request('http://localhost/api/dsh-jobpilot/overview'))
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /application\/json/)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  let data = await res.json()
  assert.equal(data.ok, true); assert.equal(data.demo, false); assert.deepEqual(data.sessions, [])

  await call(env, 'jobpilot_profile', { action: 'save', profile: { rawDescription: '5年前端 React TypeScript', desiredRoles: ['前端开发工程师'], yearsExperience: 5, cities: ['上海'], skills: ['React', 'TypeScript'] } })
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'x1', title: '前端开发工程师', company: 'A', city: '上海', description: 'React TypeScript 双休', tags: ['React', 'TypeScript'] }] })
  res = await route.resource(new Request('http://localhost/api/dsh-jobpilot/overview'))
  data = await res.json()
  assert.equal(data.sessions.length, 1)
  assert.equal(data.sessions[0].stats.total, 1)
  assert.equal(data.sessions[0].topMatches.length, 1)
  assert.equal(data.sessions[0].topMatches[0].dimensions.length, 8)
  assert.equal(data.sessions[0].profile.skills.includes('React'), true)

  res = await route.resource(new Request('http://localhost/api/dsh-jobpilot/overview?demo=1'))
  data = await res.json()
  assert.equal(data.demo, true)
  assert.equal(data.sessions[0].stats.total, 10)
  assert.ok(data.sessions[0].topMatches[0].score >= data.sessions[0].topMatches[9].score)
  assert.equal(data.sessions[0].stats.grades.S + data.sessions[0].stats.grades.A + data.sessions[0].stats.grades.B + data.sessions[0].stats.grades.C + data.sessions[0].stats.grades.D, 10)
})

test('jobpilot_site exposes site adapters and parses Kuaishou detail text', async (t) => {
  const env = setup(t)
  const list = await call(env, 'jobpilot_site', { action: 'list' })
  assert.ok(list.sites.some(s => s.id === 'kuaishou'))
  const match = await call(env, 'jobpilot_site', { action: 'match', url: 'https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081' })
  assert.equal(match.site.id, 'kuaishou')
  const parsed = await call(env, 'jobpilot_site', { action: 'parse', text: '内容运营（健身）-【主站】\n职位类别：运营类\n职位性质：全职\n工作年限：1-3年\n工作地点：北京\n更新时间：2026.09.28\n职位描述\n负责健身垂类运营\n任职要求\n本科及以上学历' })
  assert.equal(parsed.ok, true)
  assert.equal(parsed.job.company, '快手')
  assert.equal(parsed.job.title, '内容运营（健身）-【主站】')
  const recipe = await call(env, 'jobpilot_site', { action: 'recipe', site: 'kuaishou' })
  assert.ok(recipe.code.includes('cua.getCapabilities'))
  const guide = await call(env, 'jobpilot_guide', { section: 'kuaishou' })
  assert.ok(guide.text.includes('zhaopin.kuaishou.cn'))
  assert.ok(guide.text.includes('getScreenshot'))
  assert.ok(guide.text.includes('投递简历'))
})

async function invokeDashboardAction(env, payload) {
  const route = env.routes.find(r => r.path === '/api/dsh-jobpilot/action')
  assert.ok(route, 'action route registered')
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.handler, 'function')
  const body = Buffer.from(JSON.stringify(payload))
  const req = { method: 'POST', async *[Symbol.asyncIterator]() { yield body } }
  let status = 0; let raw = ''
  const res = { headersSent: false, writeHead(code) { status = code }, end(text) { raw = text } }
  await route.handler(req, res)
  return { status, json: JSON.parse(raw) }
}

test('upload resume -> chunk + embed + basics -> profile for matching -> delivery file available', async (t) => {
  const env = setup(t)
  const resumeText = '李雷\n求职意向：前端开发工程师\n电话：13800138000\n邮箱：lilei@example.com\n现居：上海\n工作年限：5年\n\n教育背景\n2015.09-2019.06 上海大学 计算机科学与技术 本科\n\n工作经历\n2019.07-至今 星云科技 高级前端开发工程师\n负责 React、TypeScript 前端开发，建设组件库，主导首屏性能优化。\n\n项目经历\n搭建 Webpack / Vite 构建体系，组件被 10 条业务线复用。\n\n专业技能\nReact、TypeScript、Vue、Webpack、Vite、前端工程化、性能优化'
  const dataBase64 = 'data:text/plain;base64,' + Buffer.from(resumeText).toString('base64')
  const up = await invokeDashboardAction(env, { type: 'upload_resume', fileName: 'resume.txt', mime: 'text/plain', dataBase64 })
  assert.equal(up.status, 200); assert.equal(up.json.ok, true)
  assert.equal(up.json.resume.fileName, 'resume.txt')
  assert.ok(up.json.resume.chunkCount >= 4)
  assert.equal(up.json.resume.embeddingDim, 128)
  assert.equal(up.json.basics.name, '李雷')
  assert.equal(up.json.basics.phone, '13800138000')
  assert.equal(up.json.basics.city, '上海')
  assert.equal(up.json.basics.yearsExperience, 5)
  assert.equal(up.json.basics.education, '本科')
  assert.ok(up.json.resume.chunks.every(c => c.embeddingDim === 128 && c.embeddingPreview.length === 8))
  assert.ok(up.json.resume.chunks.some(c => c.heading === '工作经历'))

  const got = await call(env, 'jobpilot_resume', { action: 'get' })
  assert.equal(got.exists, true); assert.equal(got.resume.chunkCount >= 4, true)
  const prof = await call(env, 'jobpilot_profile', { action: 'get' })
  assert.equal(prof.exists, true); assert.equal(prof.derivedFromResume, true)
  assert.equal(prof.profile.yearsExperience, 5); assert.ok(prof.profile.skills.includes('TypeScript'))

  const delivery = await call(env, 'jobpilot_resume', { action: 'delivery' })
  assert.equal(delivery.ready, true); assert.ok(fs.existsSync(delivery.filePath)); assert.equal(delivery.fileName, 'resume.txt')

  const ingested = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ title: '高级前端开发工程师', company: '星云科技', city: '上海', description: '负责 React TypeScript 前端开发，性能优化，Webpack Vite。', tags: ['React', 'TypeScript'] }] })
  assert.equal(ingested.accepted, 1)
  assert.ok(ingested.results[0].resumeMatch, 'resume evidence attached')
  assert.ok(ingested.results[0].resumeMatch.score > 0)
  assert.ok(ingested.results[0].resumeMatch.topChunks.length > 0)
})

test('dashboard action saves profile and creates/confirms a brief without a chat draft', async (t) => {
  const env = setup(t)
  let res = await invokeDashboardAction(env, { type: 'save_profile', profile: { rawDescription: '5 年前端 React TypeScript', desiredRoles: ['前端开发工程师'], yearsExperience: 5, cities: ['上海'], skills: ['React', 'TypeScript'], education: '本科' } })
  assert.equal(res.status, 200); assert.equal(res.json.ok, true); assert.ok(res.json.readiness.score > 0)
  res = await invokeDashboardAction(env, { type: 'create_plan', requestText: '想在上海找个前端工作，钱多一点，不想加班' })
  assert.equal(res.json.ok, true); assert.ok(res.json.brief.searchQueries.length > 0); assert.equal(res.json.brief.confirmation.confirmed, false)
  res = await invokeDashboardAction(env, { type: 'confirm_plan', userQuote: '确认' })
  assert.equal(res.json.brief.confirmation.confirmed, true)
  res = await invokeDashboardAction(env, { type: 'bogus' })
  assert.equal(res.status, 400)
})

test('build_handoff composes a task prompt that carries resume, brief and safety limits', async (t) => {
  const env = setup(t)
  let res = await invokeDashboardAction(env, { type: 'build_handoff', mode: 'search' })
  assert.equal(res.json.blocked, 'resume', 'no resume yet')
  assert.equal(res.json.prompt, '')

  const dataBase64 = 'data:text/plain;base64,' + Buffer.from('李雷\n求职意向：前端开发工程师\n现居：上海\n工作年限：5年\n专业技能\nReact TypeScript 性能优化').toString('base64')
  await invokeDashboardAction(env, { type: 'upload_resume', fileName: 'resume.txt', mime: 'text/plain', dataBase64 })
  res = await invokeDashboardAction(env, { type: 'build_handoff', mode: 'search' })
  assert.equal(res.status, 200)
  assert.equal(res.json.blocked, 'brief', 'brief still required for a search handoff')

  await invokeDashboardAction(env, { type: 'save_profile', profile: { rawDescription: '5 年前端 React TypeScript', desiredRoles: ['前端开发工程师'], yearsExperience: 5, cities: ['上海'], skills: ['React', 'TypeScript'], education: '本科' } })
  await invokeDashboardAction(env, { type: 'create_plan', requestText: '想在上海找个前端工作，钱多一点，不想加班' })

  res = await invokeDashboardAction(env, { type: 'build_handoff', mode: 'search' })
  const prompt = res.json.prompt
  assert.ok(prompt.includes('【站点范围】'), 'site scope section is present')
  assert.ok(/BOSS直聘|快手招聘/.test(prompt), 'adapted platforms are named')
  assert.ok(prompt.includes('jobpilot_match action=ingest'), 'ingest instruction is present')
  assert.ok(prompt.includes('request_approval'), 'approval gate is stated')
  assert.ok(prompt.includes('resume.txt'), 'resume file is referenced')
  assert.ok(prompt.includes('投递简历') || prompt.includes('jobpilot_resume action=delivery'), 'delivery path is explained')
  assert.ok(prompt.includes('红线') || prompt.includes('搜索词'), 'brief details are carried over')
  assert.ok(/登录|验证码/.test(prompt), 'login/captcha stop rule is stated')

  res = await invokeDashboardAction(env, { type: 'build_handoff', mode: 'apply' })
  assert.ok(res.json.prompt.includes('投递'), 'apply mode asks for applications')
  assert.equal(res.json.mode, 'apply')
})

test('preferences select platforms and gate the standing authorization', async (t) => {
  const env = setup(t)
  let prefs = await call(env, 'jobpilot_preferences', { action: 'get' })
  assert.equal(prefs.preferences.autoOutreach, false, 'standing authorization is off by default')
  assert.equal(prefs.preferences.platformMode, 'all')
  assert.equal(prefs.preferences.autoOutreachMinScore, 80)

  await assert.rejects(async () => call(env, 'jobpilot_preferences', { action: 'save', platforms: ['nope'] }), /未知站点/)
  const saved = await call(env, 'jobpilot_preferences', { action: 'save', platforms: ['boss', 'kuaishou'], platformMode: 'selected', autoOutreach: true, autoOutreachMinScore: 80, autoOutreachMaxPerRun: 2 })
  assert.equal(saved.preferences.platformMode, 'selected')
  assert.deepEqual(saved.preferences.platforms, ['boss', 'kuaishou'])
  assert.equal(saved.preferences.autoOutreach, true)

  // A strong match is auto-confirmed under the standing authorization.
  await call(env, 'jobpilot_profile', { action: 'save', profile: { rawDescription: '5 年前端 React TypeScript 本科', desiredRoles: ['前端开发工程师'], yearsExperience: 5, cities: ['上海'], skills: ['React', 'TypeScript'], education: '本科' } })
  await call(env, 'jobpilot_plan', { action: 'create', requestText: '想在上海找个前端工作' })
  await call(env, 'jobpilot_plan', { action: 'confirm', userQuote: '确认' })
  const dataBase64 = 'data:text/plain;base64,' + Buffer.from('李雷\n求职意向：前端开发工程师\n工作年限：5年\n专业技能\nReact TypeScript').toString('base64')
  await invokeDashboardAction(env, { type: 'upload_resume', fileName: 'resume.txt', mime: 'text/plain', dataBase64 })
  const strong = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'strong', title: '高级前端开发工程师', company: 'A', city: '上海', salaryText: '35-50K·16薪', experienceText: '5-10年', education: '本科', description: 'React TypeScript 前端开发，双休，大厂', tags: ['React', 'TypeScript'] }] })
  const strongId = strong.results[0].jobId
  assert.ok(strong.results[0].score >= 80, 'fixture should score at least 80')

  const auto = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: strongId, kind: 'greeting', text: '您好，我是 5 年前端。', preAuthorized: true })
  assert.equal(auto.preAuthorized, true)
  assert.equal(auto.approval.status, 'confirmed', 'standing authorization confirms without a per-job ask')
  assert.equal(auto.approval.auto, true)

  // Turning it off restores per-job confirmation.
  await call(env, 'jobpilot_preferences', { action: 'save', autoOutreach: false })
  const manual = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: strongId, kind: 'greeting', text: '再来一条', preAuthorized: true })
  assert.equal(manual.preAuthorized, false)
  assert.equal(manual.approval.status, 'pending')
})

test('standing authorization respects the score threshold and the per-run cap', async (t) => {
  const env = setup(t)
  await call(env, 'jobpilot_preferences', { action: 'save', autoOutreach: true, autoOutreachMinScore: 90, autoOutreachMaxPerRun: 1 })
  await call(env, 'jobpilot_profile', { action: 'save', profile: { desiredRoles: ['前端开发工程师'], yearsExperience: 5, skills: ['React'], education: '本科', cities: ['上海'] } })
  // Below the threshold: still a per-job ask.
  const weak = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'weak', title: '销售经理', company: 'B', city: '北京', description: '渠道销售 996 大小周', tags: ['销售'] }] })
  const weakApproval = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: weak.results[0].jobId, kind: 'greeting', text: '你好', preAuthorized: true })
  assert.equal(weakApproval.preAuthorized, false, 'below-threshold jobs still need a per-job ask')
  assert.equal(weakApproval.approval.status, 'pending')

  const b64 = 'data:text/plain;base64,' + Buffer.from('李雷\n求职意向：前端开发工程师\n工作年限：5年\n专业技能\nReact TypeScript').toString('base64')
  await invokeDashboardAction(env, { type: 'upload_resume', fileName: 'resume.txt', mime: 'text/plain', dataBase64: b64 })

  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'good', title: '前端开发工程师', company: 'C', city: '上海', salaryText: '30-45K', experienceText: '3-5年', education: '本科', description: 'React 前端开发 双休 大厂', tags: ['React'] }] })
  const first = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: 'good', kind: 'greeting', text: '第一条', preAuthorized: true })
  assert.equal(first.preAuthorized, true)
  await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 'good2', title: '前端开发工程师', company: 'D', city: '上海', salaryText: '30-45K', experienceText: '3-5年', education: '本科', description: 'React 前端开发 双休 大厂', tags: ['React'] }] })
  const second = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: 'good2', kind: 'greeting', text: '第二条', preAuthorized: true })
  assert.equal(second.preAuthorized, false, 'cap stops the standing authorization from becoming a bulk blast')
})

test('standing authorization refuses to auto-apply when no resume is on file', async (t) => {
  const env = setup(t)
  await call(env, 'jobpilot_preferences', { action: 'save', autoOutreach: true, autoOutreachMinScore: 80 })
  await call(env, 'jobpilot_profile', { action: 'save', profile: { desiredRoles: ['前端开发工程师'], yearsExperience: 5, skills: ['React'], education: '本科', cities: ['上海'] } })
  const strong = await call(env, 'jobpilot_match', { action: 'ingest', jobs: [{ id: 's', title: '前端开发工程师', company: 'C', city: '上海', salaryText: '30-45K', experienceText: '3-5年', education: '本科', description: 'React 前端开发 双休 大厂', tags: ['React'] }] })
  assert.ok(strong.results[0].score >= 80)
  const blocked = await call(env, 'jobpilot_track', { action: 'request_approval', jobId: 's', kind: 'greeting', text: '未上传简历', preAuthorized: true })
  assert.equal(blocked.preAuthorized, false, 'no resume means no automatic application')
  assert.equal(blocked.approval.status, 'pending')
})
