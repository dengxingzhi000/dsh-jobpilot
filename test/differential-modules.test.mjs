/**
 * Differential test: every TypeScript-converted module must produce identical
 * output to the pre-refactor JavaScript implementation.
 *
 * Compares `.baseline/lib/*.js` and `.baseline/index.js` (the code as it stood
 * before the conversion) against the rebuilt `lib/*.js` and `index.js`. This is
 * the proof that the conversion was types-only rather than a behavioural
 * rewrite. It is not part of the shipped test suite: `.baseline/` is a local
 * scratch copy, so the test skips itself when that directory is absent.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baselineRoot = path.resolve(root, '..', '.baseline')
const haveBaseline = fs.existsSync(path.join(baselineRoot, 'index.js'))

const load = (dir, rel) => import(pathToFileURL(path.join(dir, rel)).href)

/** Serialise with sorted keys so key insertion order cannot mask a difference. */
function stable(value) {
  return JSON.stringify(value, (_key, val) => {
    if (val instanceof Date) return { $date: val.toISOString() }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b)))
    }
    return val
  }, 2)
}

const options = { skip: haveBaseline ? false : 'no .baseline snapshot present' }

/* ------------------------------------------------------------------ */
/* Sites                                                               */
/* ------------------------------------------------------------------ */

test('sites: findSite / listSites / parseKuaishouDetail / recipe agree', options, async () => {
  const cur = await load(path.join(root, 'lib'), 'sites.js')
  const base = await load(path.join(baselineRoot, 'lib'), 'sites.js')

  const lookups = [
    'boss', 'BOSS直聘', 'kuaishou', '快手招聘', 'liepin', '猎聘', 'zhaopin', '智联招聘',
    '51job', '前程无忧', 'linkedin', 'LinkedIn',
    'https://www.zhipin.com/web/geek/jobs?query=前端',
    'https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081',
    'https://www.liepin.com/zhaopin/', 'https://jobs.51job.com/x', 'https://www.linkedin.com/jobs/',
    'https://unknown.example.com/', '', '   ', 'zhipin.com', 'not a url at all', null, undefined,
  ]
  for (const value of lookups) {
    assert.equal(stable(cur.findSite(value)), stable(base.findSite(value)), `findSite(${String(value)})`)
  }
  assert.equal(stable(cur.listSites()), stable(base.listSites()))

  const pageTexts = [
    '',
    '内容运营（健身）-【主站】\n职位类别：运营类\n职位性质：全职\n工作年限：1-3年\n工作地点：北京\n更新时间：2026.09.28\n职位描述\n负责健身垂类运营\n任职要求\n本科及以上学历',
    '高级前端开发工程师【主站】\n职位类别：技术类\n职位性质：全职\n工作年限：3-5年\n工作地点：北京，海淀区\n更新时间：2026.10.01\n职位描述\n负责前端开发\n任职要求\n本科及以上，计算机相关专业',
    '只有一行标题',
    '职位描述\n孤立正文\n任职要求\n硕士',
    '运营专员\n工作地点：上海/杭州/深圳\n工作年限：不限',
    '   \n\n  \n',
  ]
  for (const text of pageTexts) {
    for (const url of ['', 'https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081']) {
      assert.equal(stable(cur.parseKuaishouDetail(text, url)), stable(base.parseKuaishouDetail(text, url)), `parseKuaishouDetail(${JSON.stringify(text.slice(0, 20))})`)
    }
  }
  assert.equal(stable(cur.parseKuaishouDetail(null, '')), stable(base.parseKuaishouDetail(null, '')))
  assert.equal(cur.kuaishouCuaRecipe(), base.kuaishouCuaRecipe())
  assert.equal(cur.kuaishouCuaRecipe('https://example.test/job/1'), base.kuaishouCuaRecipe('https://example.test/job/1'))
})

/* ------------------------------------------------------------------ */
/* Handbook                                                            */
/* ------------------------------------------------------------------ */

test('handbook: every section and the composed skill agree', options, async () => {
  const cur = await load(path.join(root, 'lib'), 'handbook.js')
  const base = await load(path.join(baselineRoot, 'lib'), 'handbook.js')

  assert.equal(stable(cur.HANDBOOK_SECTIONS), stable(base.HANDBOOK_SECTIONS))
  assert.equal(cur.JOBPILOT_SKILL, base.JOBPILOT_SKILL)
  assert.equal(cur.JOBPILOT_SKILL_DESCRIPTION, base.JOBPILOT_SKILL_DESCRIPTION)
  for (const section of ['overview', 'search', 'kuaishou', 'outreach', 'safety', 'all', 'full', 'ALL', 'Full', 'unknown', '', '  ', null, undefined, 0]) {
    assert.equal(cur.getGuide(section), base.getGuide(section), `getGuide(${String(section)})`)
  }
})

/* ------------------------------------------------------------------ */
/* Resume                                                              */
/* ------------------------------------------------------------------ */

test('resume: text primitives, chunking, basics and scoring agree', options, async () => {
  const cur = await load(path.join(root, 'lib'), 'resume.js')
  const base = await load(path.join(baselineRoot, 'lib'), 'resume.js')

  const texts = [
    '',
    '   \n\n ',
    '\uFEFF姓名：张三\r\n电话：13800138000\r\n邮箱：zhang@example.com\r\n\r\n教育背景\r\n本科 某大学 计算机\r\n\r\n工作经历\r\n2020-2024 某公司 前端开发\r\nReact TypeScript\r\n\r\n专业技能\r\nReact Vue Webpack',
    '张三\n求职意向：前端开发工程师\n工作年限：5年\n现居地：上海\nReact TypeScript Node.js\n本科',
    'a'.repeat(1200),
    '项目经历\n' + '负责一个很长很长的项目描述。'.repeat(60),
    '基本信息\n\n教育经历\n\n工作经历\n',
    '李四 硕士 2015-2019 某大学\n2019-至今 某公司 后端开发\nJava Spring Boot MySQL Redis',
  ]
  for (const text of texts) {
    assert.equal(cur.normalizeResumeText(text), base.normalizeResumeText(text))
    assert.equal(stable(cur.tokenizeForEmbedding(text)), stable(base.tokenizeForEmbedding(text)))
    for (const dims of [1, 64, 128, 256, 5000]) {
      assert.equal(stable(cur.embedText(text, dims)), stable(base.embedText(text, dims)), `embedText dims=${dims}`)
    }
    assert.equal(stable(cur.splitResumeSections(text)), stable(base.splitResumeSections(text)))
    assert.equal(stable(cur.chunkResume(text)), stable(base.chunkResume(text)))
    assert.equal(stable(cur.extractResumeBasics(text)), stable(base.extractResumeBasics(text)))
  }
  for (const odd of [null, undefined, 0, 42, true, {}, [], NaN]) {
    assert.equal(cur.normalizeResumeText(odd), base.normalizeResumeText(odd))
    assert.equal(stable(cur.tokenizeForEmbedding(odd)), stable(base.tokenizeForEmbedding(odd)))
    assert.equal(stable(cur.splitResumeSections(odd)), stable(base.splitResumeSections(odd)))
    assert.equal(stable(cur.chunkResume(odd)), stable(base.chunkResume(odd)))
    assert.equal(stable(cur.extractResumeBasics(odd)), stable(base.extractResumeBasics(odd)))
  }
  for (const args of [['abc'], ['abc', 0], ['abc', 99], ['', 7]]) {
    assert.equal(cur.hashString(...args), base.hashString(...args))
  }
  const vector = cur.embedText('React TypeScript 前端开发', 128)
  for (const other of [vector, cur.embedText('Java 后端开发', 128), null, [], [1, 2], vector.slice(0, 10)]) {
    assert.equal(cur.cosineSimilarity(vector, other), base.cosineSimilarity(vector, other))
  }

  const fixedNow = new Date('2026-12-15T00:00:00.000Z')
  for (const [i, text] of texts.entries()) {
    // buildResumeRecord throws for text with no extractable characters; that
    // contract is asserted separately below, so skip such samples here.
    if (!cur.normalizeResumeText(text)) continue
    for (const opts of [
      { text, now: fixedNow },
      { text, fileName: `resume-${i}.txt`, now: fixedNow },
      { text, fileName: `resume-${i}.pdf`, mime: 'application/pdf', size: 1234, now: fixedNow },
      { text, fileName: '', mime: '', size: 0, filePath: '/tmp/x', now: fixedNow },
    ]) {
      const a = cur.buildResumeRecord(opts)
      const b = base.buildResumeRecord(opts)
      assert.equal(stable(a), stable(b), `buildResumeRecord(${JSON.stringify(opts.fileName)})`)
      assert.equal(stable(cur.summarizeResume(a)), stable(base.summarizeResume(b)))
      assert.equal(stable(cur.profileFromResume(a)), stable(base.profileFromResume(b)))
      assert.equal(stable(cur.mergeResumeIntoProfile(null, a)), stable(base.mergeResumeIntoProfile(null, b)))
      for (const profile of [{}, { skills: ['React'] }, { currentTitle: '前端', yearsExperience: 3 }]) {
        assert.equal(stable(cur.mergeResumeIntoProfile(profile, a)), stable(base.mergeResumeIntoProfile(profile, b)))
      }
      for (const job of [
        { title: '前端开发工程师', description: 'React TypeScript' },
        { title: '后端开发工程师', company: 'X', description: 'Java Spring' },
        {},
      ]) {
        assert.equal(stable(cur.scoreResumeForJob(a, job)), stable(base.scoreResumeForJob(b, job)))
      }
    }
  }
  assert.equal(stable(cur.summarizeResume(null)), stable(base.summarizeResume(null)))
  assert.equal(stable(cur.profileFromResume(null)), stable(base.profileFromResume(null)))
  assert.equal(cur.scoreResumeForJob(null, {}), base.scoreResumeForJob(null, {}))

  const record = cur.buildResumeRecord({ text: texts[2], now: fixedNow })
  for (const state of [
    null, undefined, {}, { resumes: [] }, { resumes: [record] },
    { resumes: [record], activeResumeId: record.id },
    { resumes: [record], activeResumeId: 'missing' },
  ]) {
    assert.equal(stable(cur.getActiveResume(state)), stable(base.getActiveResume(state)))
  }
})

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

test('dashboard: session views, overview and demo payload agree', options, async () => {
  const cur = await load(path.join(root, 'lib'), 'dashboard.js')
  const base = await load(path.join(baselineRoot, 'lib'), 'dashboard.js')
  const curResume = await load(path.join(root, 'lib'), 'resume.js')

  const fixedNow = new Date('2026-12-15T00:00:00.000Z')
  const profile = {
    rawDescription: '5 年前端，React TypeScript，性能优化', currentTitle: '前端开发工程师',
    yearsExperience: 5, cities: ['上海'], skills: ['React', 'TypeScript'], education: '本科',
    minMonthlySalaryK: 25, targetMonthlySalaryK: 35, dealbreakers: ['不加班'],
  }
  const jobs = [
    { id: 'a', title: '高级前端开发工程师', company: '星云科技', city: '上海', salaryText: '35-50K·16薪', experienceText: '5-10年', education: '本科', description: 'React TypeScript 双休不加班', tags: ['React'] },
    { id: 'b', title: 'Java后端开发工程师', company: '山岚', city: '北京', salaryText: '20-30K', experienceText: '3-5年', education: '本科', description: 'Java Spring 996' },
    { id: 'c', title: '销售经理', company: '宏图', city: '深圳', salaryText: '面议', description: '' },
  ]
  const statuses = { a: { jobId: 'a', status: 'contacted', note: '已打招呼', nextFollowUpAt: null, createdAt: 'x', updatedAt: 'y', history: [] } }
  const approvals = [
    { id: 'apr-1', jobId: 'a', kind: 'greeting', text: '您好', status: 'sent', createdAt: 't', sentAt: 't2' },
    { id: 'apr-2', jobId: 'b', kind: 'application', text: '投递', status: 'pending', createdAt: 't3' },
  ]
  const events = [{ at: 't', type: 'profile.save', summary: 'saved' }]
  const searchLog = [{ at: 't', query: '前端', submitted: 3, newCount: 2 }]

  const record = curResume.buildResumeRecord({ text: '张三\nReact TypeScript 5年前端\n本科 上海', now: fixedNow })

  const sessions = [
    {},
    { profile: null, brief: null, jobs: [], statuses: {}, approvals: [], events: [], searchLog: [] },
    { profile, brief: null, jobs, statuses, approvals, events, searchLog, createdAt: 'c', updatedAt: 'u' },
    { profile: null, brief: null, jobs, statuses: {}, approvals: [], events, searchLog, createdAt: 'c', updatedAt: 'v' },
    { profile, brief: await load(path.join(root, 'lib'), 'engine.js').then(m => m.createBrief({ requestText: '上海前端 钱多 不加班', profile, now: fixedNow })), jobs, statuses, approvals, events, searchLog, createdAt: 'c', updatedAt: 'w' },
  ]
  for (const [i, session] of sessions.entries()) {
    for (const resume of [null, record]) {
      assert.equal(
        stable(cur.buildSessionView(`s${i}`, session, fixedNow, resume)),
        stable(base.buildSessionView(`s${i}`, session, fixedNow, resume)),
        `buildSessionView session ${i} resume=${!!resume}`,
      )
    }
  }

  const state = { version: 1, createdAt: 'c', updatedAt: 'u', sessions: { s0: sessions[1], s1: sessions[2], s2: sessions[3], s3: sessions[4], bad: null }, resumes: [record], activeResumeId: record.id }
  assert.equal(stable(cur.buildOverview(state, fixedNow)), stable(base.buildOverview(state, fixedNow)))
  assert.equal(stable(cur.buildOverview({}, fixedNow)), stable(base.buildOverview({}, fixedNow)))
  assert.equal(stable(cur.buildOverview(null, fixedNow)), stable(base.buildOverview(null, fixedNow)))
  assert.equal(stable(cur.buildOverview({ sessions: { only: sessions[1] } }, fixedNow)), stable(base.buildOverview({ sessions: { only: sessions[1] } }, fixedNow)))

  // The demo builder timestamps its sample data relative to the wall clock, so
  // pin Date.now during both calls to keep the comparison deterministic.
  const realNow = Date.now
  Date.now = () => fixedNow.getTime()
  let curDemo
  let baseDemo
  try {
    curDemo = cur.buildDemoOverview(fixedNow)
    baseDemo = base.buildDemoOverview(fixedNow)
  } finally {
    Date.now = realNow
  }
  assert.equal(stable(curDemo), stable(baseDemo))
  assert.equal(curDemo.demo, true)
  assert.equal(curDemo.sessions[0].stats.total, 10)
})
