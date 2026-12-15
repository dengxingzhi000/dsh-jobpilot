/**
 * Differential test: the TypeScript-converted engine must produce byte-identical
 * output to the original JavaScript engine for a broad corpus of inputs.
 *
 * Compares `.baseline/lib/engine.js` (the pre-refactor implementation) with the
 * rebuilt `lib/engine.js`. Not part of the shipped test suite; it exists to prove
 * the conversion was types-only.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const baselineDir = path.resolve(root, '..', '.baseline', 'lib')

const current = await import(pathToFileURL(path.join(root, 'lib', 'engine.js')).href)
const baseline = await import(pathToFileURL(path.join(baselineDir, 'engine.js')).href)

const salaries = [
  '', '面议', '15-25K', '15K-25K', '15k~25k', '20-30万', '1.5-2.5万', '35-50K·16薪',
  '25-35K·14薪', '月薪3k-5k', '5000-8000元/月', '年薪30-50万', '年薪 40 万',
  '时薪50-80元', '日薪300-500元', '30万/year', '8000元', '3-5K', '面议·13薪',
  '20-30K/月', '40-60K·15薪', '6k-8k', '10-20k·13薪', '50-80元/小时',
]
const experiences = [
  '', '不限', '应届', '1-3年', '3-5年', '5-10年', '3年以上', '2年以内', '三年', '十年',
  '一年以上', '1年及以上', '在校', '无经验', '两年', '社工', '3—5年', '5~10年',
]
const degrees = [
  '', '不限', '学历不限', '本科', '硕士', '博士', '大专', '高中', '本科及以上',
  '本科（专升本优先）', '硕士优先', '专科', '研究生',
]
const skillTexts = [
  '', 'React TypeScript Webpack', 'Java Spring Boot MySQL Redis', 'Python 机器学习 深度学习',
  'js es6', 'Vue3 Vite 小程序', 'Docker Kubernetes Linux CI/CD', '数据分析 Excel SQL Tableau',
  'Go 微服务 分布式 高并发', 'node.js express', '销售 客户开发 商务谈判', 'HRBP 招聘 薪酬绩效',
  'C++ Rust', '产品经理 PRD Axure Figma', 'Photoshop 平面设计',
]
const profiles = [
  {},
  { rawDescription: '5 年前端，React TypeScript，性能优化', currentTitle: '前端开发工程师', yearsExperience: 5, cities: ['上海'], skills: ['React', 'TypeScript'], education: '本科' },
  { rawDescription: '3年后端 Java Spring Boot', desiredRoles: ['Java开发工程师'], yearsExperience: 3, cities: ['北京', '杭州'], minMonthlySalaryK: 20, targetMonthlySalaryK: 30 },
  { skills: ['SQL', 'Python'], cities: ['深圳'], education: '硕士', workModes: ['远程'] },
  { yearsExperience: 8, cities: ['上海'], companyPreferences: ['大厂', '外企'], dealbreakers: ['不加班', '不出差'] },
  { education: { level: '本科' }, workModes: ['hybrid', 'onsite'] },
  { rawDescription: '在校生 实习', desiredRoles: '运营', skills: 'Excel,数据分析' },
]
const jobs = [
  {},
  { title: '高级前端开发工程师', company: '星云科技', city: '上海', salaryText: '35-50K·16薪', experienceText: '5-10年', education: '本科', description: 'React + TypeScript 前端架构与性能优化，周末双休，不加班。', tags: ['React', 'TypeScript'] },
  { title: 'Java后端开发工程师', company: '山岚科技', city: '上海', salaryText: '20-30K·14薪', experienceText: '3-5年', education: '本科', description: 'Java Spring Boot MySQL Redis 后端开发。' },
  { title: '销售经理', company: '宏图科技', city: '北京', salaryText: '10-20K', experienceText: '1-3年', education: '大专', description: '大客户销售，996，大小周。' },
  { title: '数据分析师', company: '青木数据', city: '深圳', salaryText: '面议', description: '', tags: [] },
  { title: '算法工程师', company: '远见智能', city: '杭州', salaryText: '40-60K·15薪', experienceText: '3-5年', education: '硕士', description: '机器学习 深度学习 PyTorch 大模型', companyType: '大型互联网公司', companySize: '10000人以上' },
  { title: '产品经理', company: '微木科技', city: '成都', salaryText: '1.5-2.5万', experienceText: '不限', education: '学历不限', description: '需求分析 产品规划 原型设计 Axure' },
  { title: '前端开发工程师', company: '澄海网络', city: '上海', salaryText: '面议', experienceText: '3-5年', education: '本科', description: '', tags: [], benefits: [] },
  { title: '测试开发工程师', company: '青柠科技', city: '广州', salaryText: '15-25K', experienceText: '1-3年', description: 'Python 自动化测试 接口测试 Selenium', recruiterActive: '半年前活跃' },
  { title: '全栈开发工程师', company: '海盐科技', city: '上海', salaryText: '25-40K·13薪', experienceText: '3-5年', education: '本科', description: 'React Node.js TypeScript 全栈，双休不加班。', tags: ['React', 'Node.js'] },
]
const briefRequests = [
  '想在上海找个前端的工作，钱多一点，不想加班，最好是大厂',
  '找工作',
  '想换个后端工作，北京或者杭州，月薪30K以上，不出差',
  '想找远程的数据分析工作，钱多，不要996',
  '想找个稳定的国企工作，离家近一点，双休',
  '',
  '   ',
  '应届生想找运营实习，深圳，工资少点没关系但要有成长',
]
const overrideSets = [
  {},
  { desiredRoles: ['高级前端工程师'] },
  { cities: ['北京'], workModes: ['remote'], minMonthlySalaryK: 30, targetMonthlySalaryK: 45 },
  { roleFamily: 'backend', exclude: ['销售'], mustHave: ['Spring'] },
  { dealbreakers: ['不加班', '不出差'], weights: { skills: 50 } },
  { seniority: '高级', roleFamily: '不存在的方向' },
]

/** Serialise with sorted keys so key insertion order cannot mask a difference. */
function stable(value) {
  return JSON.stringify(value, (_key, val) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b)))
    }
    return val
  }, 2)
}

test('parsers agree with the pre-refactor implementation', () => {
  for (const s of salaries) assert.equal(stable(current.parseSalaryText(s)), stable(baseline.parseSalaryText(s)), `parseSalaryText(${s})`)
  for (const s of experiences) assert.equal(stable(current.parseExperience(s)), stable(baseline.parseExperience(s)), `parseExperience(${s})`)
  for (const s of degrees) assert.equal(stable(current.parseDegree(s)), stable(baseline.parseDegree(s)), `parseDegree(${s})`)
  for (const s of skillTexts) assert.equal(stable(current.extractSkills(s)), stable(baseline.extractSkills(s)), `extractSkills(${s})`)
  for (const n of [null, undefined, 0, 1, 2, 3, 4, 5, 6, 7]) {
    assert.equal(current.degreeLabel(n), baseline.degreeLabel(n), `degreeLabel(${n})`)
  }
  for (const n of ['React', 'react', 'TS', 'typescript', 'SQL', '某不存在的技能', '', null]) {
    assert.equal(current.canonicalSkillLabel(n), baseline.canonicalSkillLabel(n), `canonicalSkillLabel(${n})`)
  }
})

test('normalizeProfile / profileReadiness agree with the pre-refactor implementation', () => {
  for (const p of profiles) {
    assert.equal(stable(current.normalizeProfile(p)), stable(baseline.normalizeProfile(p)))
    assert.equal(stable(current.profileReadiness(p)), stable(baseline.profileReadiness(p)))
  }
  for (const bad of [null, undefined, 0, 'str', [], NaN]) {
    assert.equal(stable(current.normalizeProfile(bad)), stable(baseline.normalizeProfile(bad)))
    assert.equal(stable(current.profileReadiness(bad)), stable(baseline.profileReadiness(bad)))
  }
})

test('normalizeJob / jobIdFor agree with the pre-refactor implementation', () => {
  for (const j of jobs) {
    assert.equal(stable(current.normalizeJob(j)), stable(baseline.normalizeJob(j)))
    assert.equal(current.jobIdFor(j), baseline.jobIdFor(j))
  }
  for (const bad of [null, undefined, 0, 'x']) {
    assert.equal(stable(current.normalizeJob(bad)), stable(baseline.normalizeJob(bad)))
    assert.equal(current.jobIdFor(bad), baseline.jobIdFor(bad))
  }
})

test('createBrief agrees across request text, profiles and overrides', () => {
  const fixedNow = new Date('2026-12-15T00:00:00.000Z')
  for (const requestText of briefRequests) {
    for (const profile of profiles) {
      for (const overrides of overrideSets) {
        let actual
        let expected
        let actualError = null
        let expectedError = null
        try { actual = current.createBrief({ requestText, profile, overrides, now: fixedNow }) } catch (error) { actualError = String(error.message) }
        try { expected = baseline.createBrief({ requestText, profile, overrides, now: fixedNow }) } catch (error) { expectedError = String(error.message) }
        assert.equal(actualError, expectedError, `error mismatch for ${JSON.stringify(requestText)}`)
        if (!actualError) assert.equal(stable(actual), stable(expected), `brief mismatch for ${JSON.stringify(requestText)} / ${JSON.stringify(overrides)}`)
      }
    }
  }
})

test('scoreJob agrees for every job / profile / brief combination', () => {
  const fixedNow = new Date('2026-12-15T00:00:00.000Z')
  const briefs = [
    null,
    {},
    current.createBrief({ requestText: '想在上海找个前端的工作，钱多一点，不想加班，最好是大厂', profile: profiles[1], now: fixedNow }),
    current.createBrief({ requestText: '想换后端工作，北京，不出差', profile: profiles[2], now: fixedNow }),
    current.createBrief({ requestText: '远程数据分析，钱多', profile: profiles[3], now: fixedNow }),
  ]
  for (const job of jobs) {
    for (const profile of profiles) {
      for (const brief of briefs) {
        assert.equal(
          stable(current.scoreJob(job, profile, brief)),
          stable(baseline.scoreJob(job, profile, brief)),
          `scoreJob mismatch for ${job.title ?? '(untitled)'}`,
        )
      }
    }
  }
})

test('rankMatches / summarizeMatches / formatBrief agree', () => {
  const fixedNow = new Date('2026-12-15T00:00:00.000Z')
  const brief = current.createBrief({ requestText: '上海前端，钱多，不加班', profile: profiles[1], now: fixedNow })
  for (const opts of [{}, { limit: 3 }, { minScore: 50 }, { detail: 'full' }, { limit: 1, detail: 'full' }, { limit: 50, minScore: 0 }]) {
    assert.equal(
      stable(current.rankMatches(jobs, profiles[1], brief, opts)),
      stable(baseline.rankMatches(jobs, profiles[1], brief, opts)),
      `rankMatches ${JSON.stringify(opts)}`,
    )
  }
  const matches = jobs.map(job => current.scoreJob(job, profiles[1], brief))
  assert.equal(stable(current.summarizeMatches(matches)), stable(baseline.summarizeMatches(matches)))
  assert.equal(stable(current.summarizeMatches([])), stable(baseline.summarizeMatches([])))
  for (const b of [brief, null, undefined]) {
    assert.equal(current.formatBrief(b), baseline.formatBrief(b))
  }
  for (const w of [{}, { skills: 50 }, { role: 1, company: 99 }, null, undefined]) {
    assert.equal(stable(current.normalizeWeights(w)), stable(baseline.normalizeWeights(w)))
  }
})
