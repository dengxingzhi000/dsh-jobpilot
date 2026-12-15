import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from '../lib/engine.js'

const profileInput = {
  rawDescription: '我是 5 年前端开发，主要做 React、TypeScript、Vue，带过 3 人团队，做过性能优化，把首屏从 3 秒优化到 1 秒。本科。',
  currentTitle: '前端开发工程师',
  desiredRoles: ['前端开发工程师'],
  yearsExperience: 5,
  cities: ['上海'],
  minMonthlySalaryK: 25,
  targetMonthlySalaryK: 35,
  education: '本科',
}

test('parseSalaryText handles common Chinese job-board formats', () => {
  const a = E.parseSalaryText('15-25K·14薪')
  assert.equal(a.minK, 15); assert.equal(a.maxK, 25); assert.equal(a.months, 14)
  assert.equal(a.basis, 'monthly')
  assert.equal(E.parseSalaryText('年薪30-50万').minK, 25)
  assert.equal(E.parseSalaryText('年薪30-50万').maxK, 41.7)
  assert.equal(E.parseSalaryText('20-30万/年').minK, 16.7)
  assert.equal(E.parseSalaryText('月薪3万').minK, 30)
  assert.equal(E.parseSalaryText('月薪25K以上').minK, 25)
  assert.equal(E.parseSalaryText('3.5-5万·13薪').minK, 35)
  assert.equal(E.parseSalaryText('3.5-5万·13薪').maxK, 50)
  assert.equal(E.parseSalaryText('薪资面议').negotiable, true)
  assert.equal(E.parseSalaryText(''), null)
})

test('parseExperience / parseDegree / extractSkills', () => {
  assert.deepEqual(E.parseExperience('3-5年'), { min: 3, max: 5, label: '3-5年' })
  assert.equal(E.parseExperience('10年以上').min, 10)
  assert.equal(E.parseExperience('经验不限').min, 0)
  assert.equal(E.parseDegree('本科及以上').level, 4)
  assert.equal(E.parseDegree('学历不限').level, 0)
  const skills = E.extractSkills('熟悉 React、TypeScript、Node.js 和 MySQL')
  assert.ok(skills.includes('React')); assert.ok(skills.includes('Node.js')); assert.ok(skills.includes('MySQL'))
  assert.ok(!skills.includes('JavaScript'), 'Node.js must not be misread as JavaScript')
})

test('normalizeProfile extracts evidence and profileReadiness reports missing data', () => {
  const p = E.normalizeProfile(profileInput)
  assert.ok(p.skills.includes('React')); assert.ok(p.skills.includes('性能优化'))
  assert.equal(p.yearsExperience, 5)
  const ready = E.profileReadiness(p)
  assert.equal(ready.score, 100)
  const empty = E.profileReadiness({})
  assert.ok(empty.missing.some(x => x.field === 'rawDescription'))
  assert.ok(empty.score < 30)
})

test('createBrief turns a vague request into a structured, weighted brief', () => {
  const brief = E.createBrief({ requestText: '想在上海找个前端的工作，钱多一点，不想加班，最好是大厂', profile: profileInput })
  assert.equal(brief.roleFamilies[0].key, 'frontend')
  assert.ok(brief.targetTitles.includes('前端开发工程师'))
  assert.ok(brief.searchQueries.length >= 5)
  assert.ok(brief.searchQueries.some(q => q.kind === 'adjacent'))
  assert.ok(brief.searchQueries.some(q => q.kind === 'skill'))
  assert.ok(brief.locations.cities.includes('上海'))
  assert.equal(brief.compensation.minMonthlyK, 25)
  assert.equal(brief.compensation.targetMonthlyK, 35)
  assert.ok(brief.dealbreakerCodes.includes('overtime'))
  assert.ok(brief.weights.compensation > E.DEFAULT_WEIGHTS.compensation)
  assert.ok(brief.weights.workLife > E.DEFAULT_WEIGHTS.workLife)
  assert.ok(brief.weights.company > E.DEFAULT_WEIGHTS.company)
  assert.equal(Object.values(brief.weights).reduce((a, b) => a + b, 0), 100)
  assert.ok(brief.weightReasons.length >= 2)
  assert.equal(brief.confirmation.confirmed, false)
})

test('createBrief flags missing information as questions and keeps neutral assumptions', () => {
  const brief = E.createBrief({ requestText: '帮我找个工作吧，干啥都行' })
  assert.equal(brief.roleFamilies.length, 0)
  assert.ok(brief.questions.some(q => q.id === 'role'))
  assert.ok(brief.questions.some(q => q.id === 'city'))
  assert.ok(brief.questions.some(q => q.id === 'salary'))
  assert.ok(brief.assumptions.some(a => a.includes('不设薪资下限')))
  assert.equal(Object.values(brief.weights).reduce((a, b) => a + b, 0), 100)
})

test('createBrief reads salary intent and applies explicit overrides', () => {
  const b = E.createBrief({ requestText: '找前端，月薪30K以上，远程也行，不要销售', profile: profileInput, overrides: { cities: ['杭州'] } })
  assert.equal(b.compensation.minMonthlyK, 30)
  assert.ok(b.locations.workModes.includes('remote'))
  assert.ok(b.exclusions.includes('销售'))
  assert.deepEqual(b.locations.cities, ['杭州'])
})

test('scoreJob produces a helpful high score and a hard-stop for a red-line job', () => {
  const brief = E.createBrief({ requestText: '想在上海找个前端的工作，钱多一点，不想加班，最好是大厂', profile: profileInput })
  const good = E.scoreJob({
    id: 'good', source: 'boss', url: 'https://example.test/1', title: '高级前端开发工程师', company: '某科技公司', city: '上海',
    salaryText: '25-40K·15薪', experienceText: '3-5年', education: '本科',
    description: '负责 React + TypeScript 前端开发，熟悉 Vue 优先，有性能优化经验；周末双休，不加班。公司为知名大厂，10000人以上。',
    tags: ['React', 'TypeScript'],
  }, profileInput, brief)
  assert.ok(good.score >= 80, `expected high score, got ${good.score}`)
  assert.equal(good.grade, 'S')
  assert.equal(good.verdict, 'apply')
  assert.equal(good.dimensions.length, 8)
  assert.ok(good.matchedSkills.includes('React'))
  assert.equal(good.dimensions.reduce((s, d) => s + d.weight, 0), 100)

  const bad = E.scoreJob({
    title: '销售经理', company: '某公司', city: '北京', salaryText: '8-12K', experienceText: '1-3年', education: '大专',
    description: '负责销售，996，大小周，单休。', tags: ['销售'],
  }, profileInput, brief)
  assert.equal(bad.hardStop, true)
  assert.equal(bad.verdict, 'skip')
  assert.ok(bad.score <= 35)
  assert.ok(bad.riskFlags.some(x => x.includes('红线')))
})

test('scoreJob exposes skill gaps, confidence and the verify state for thin JDs', () => {
  const p = E.normalizeProfile({ rawDescription: '3年 Java 后端，Spring Boot，MySQL', yearsExperience: 3, skills: ['Java', 'Spring Boot', 'MySQL'], cities: ['杭州'], minMonthlySalaryK: 20, education: '本科' })
  const brief = E.createBrief({ requestText: '杭州 Java 后端', profile: p })
  const thin = E.scoreJob({ title: '高级Java开发工程师', company: '未知公司', city: '杭州' }, p, brief)
  assert.ok(thin.confidence < 45)
  assert.equal(thin.verdict, 'verify')
  const gap = E.scoreJob({ title: 'Java开发工程师', company: 'A', city: '杭州', salaryText: '25-35K', experienceText: '3-5年', education: '本科', description: '要求熟练使用 Kafka、Kubernetes、Redis，3年以上经验，本科及以上。', tags: ['Kafka', 'Kubernetes', 'Redis'] }, p, brief)
  assert.ok(gap.missingSkills.includes('Kafka'))
  assert.ok(gap.dimensions.find(d => d.key === 'skills').score < 100)
})

test('rankMatches sorts and honors limit/minScore/detail', () => {
  const p = E.normalizeProfile(profileInput)
  const b = E.createBrief({ requestText: '上海前端', profile: p })
  const jobs = [
    { id: 'a', title: '销售', company: 'x', city: '上海', description: '销售 996' },
    { id: 'b', title: '前端开发工程师', company: 'y', city: '上海', salaryText: '30-40K', experienceText: '3-5年', education: '本科', description: 'React TypeScript 双休 不加班', tags: ['React', 'TypeScript'] },
  ]
  const ranked = E.rankMatches(jobs, p, b, { limit: 1 })
  assert.equal(ranked.length, 1); assert.equal(ranked[0].jobId, 'b')
  assert.equal(ranked[0].dimensions, undefined)
  assert.equal(E.rankMatches(jobs, p, b, { limit: 1, detail: 'full' })[0].dimensions.length, 8)
})

test('normalizeWeights always yields integer weights summing to 100', () => {
  const w = E.normalizeWeights({ role: 999, skills: 0.1, compensation: 2 })
  assert.equal(Object.values(w).reduce((a, b) => a + b, 0), 100)
  assert.ok(Object.values(w).every(x => Number.isInteger(x)))
})

test('salary parser handles ranges where both sides carry units (QA regression)', () => {
  const cases = [
    ['15K-25K', 15, 25, 'monthly'], ['15k-25k', 15, 25, 'monthly'], ['15K~25K', 15, 25, 'monthly'],
    ['15K—25K', 15, 25, 'monthly'], ['月薪3k-5k', 3, 5, 'monthly'], ['月薪 15K-25K', 15, 25, 'monthly'],
    ['1.5万-2.5万', 15, 25, 'monthly'], ['15K-25K·13薪', 15, 25, 'monthly'],
    ['5000-8000元/月', 5, 8, 'monthly'], ['20-30万', 16.7, 25, 'annual'],
  ]
  for (const [text, min, max, basis] of cases) {
    const out = E.parseSalaryText(text)
    assert.equal(out.minK, min, text + ' min'); assert.equal(out.maxK, max, text + ' max'); assert.equal(out.basis, basis, text + ' basis')
  }
})

test('experience and degree parsers do not truncate "及以上" or pick the preferred degree', () => {
  assert.deepEqual(E.parseExperience('3年及以上'), { min: 3, max: null, label: '3年及以上' })
  assert.deepEqual(E.parseExperience('3年或以上'), { min: 3, max: null, label: '3年或以上' })
  assert.equal(E.parseExperience('一年以上').min, 1)
  assert.equal(E.parseDegree('本科及以上，硕士优先').level, 4)
  assert.equal(E.parseDegree('硕士及以上').level, 5)
  assert.equal(E.parseDegree('学历不限').level, 0)
  assert.equal(E.parseDegree('不限').level, 0)
})

test('override and profile dealbreakers apply even without a brief; mustHave is enforced', () => {
  const b = E.createBrief({ requestText: '找个前端', profile: profileInput, overrides: { dealbreakers: ['不加班', '不出差'] } })
  assert.ok(b.dealbreakerCodes.includes('overtime'))
  assert.ok(b.dealbreakerCodes.includes('travel'))
  const noBrief = E.scoreJob({ title: '前端开发工程师', company: 'A', city: '上海', description: '前端 React，996，大小周' }, { ...profileInput, dealbreakers: ['不加班'] }, null)
  assert.equal(noBrief.hardStop, true)
  assert.ok(noBrief.score <= 35)
  const must = E.createBrief({ requestText: '前端', profile: profileInput, overrides: { mustHave: ['双休'] } })
  assert.equal(E.scoreJob({ title: '前端开发工程师', company: 'A', city: '上海', description: 'React，965' }, profileInput, must).hardStop, true)
  assert.equal(E.scoreJob({ title: '前端开发工程师', company: 'A', city: '上海', description: 'React，周末双休' }, profileInput, must).hardStop, false)
})
