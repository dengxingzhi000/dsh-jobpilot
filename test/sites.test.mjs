import test from 'node:test'
import assert from 'node:assert/strict'
import { SITE_PROFILES, findSite, listSites, parseKuaishouDetail, kuaishouCuaRecipe } from '../lib/sites.js'

const KUAISHOU_TEXT = `内容运营（健身）-【主站】 ♥
职位类别：运营类
职位性质：全职
工作年限：1-3年
工作地点：北京
更新时间：2026.09.28
职位描述
1、负责健身垂类运营，独立完成生态分析，制定用户激励策略和成长体系；
2、深度合作行业头部，扶持潜力作者，打造爆款短直内容；
3、围绕用户需求与业务节奏策划并落地内容活动。
任职要求
1、本科及以上学历，1-3年互联网垂类运营/作者运营相关经验；
2、热爱运动健身，内容敏锐度和用户洞察力强；
3、目标导向、细心扎实，善于逻辑思考、数据分析。
我已阅读并同意隐私政策
投递简历`

test('site registry includes Kuaishou official recruitment and matches its URL', () => {
  assert.ok(SITE_PROFILES.some(s => s.id === 'kuaishou'))
  const byName = findSite('快手招聘')
  const byUrl = findSite('https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081')
  assert.equal(byName.id, 'kuaishou'); assert.equal(byUrl.id, 'kuaishou')
  assert.equal(findSite('https://www.zhipin.com/job_detail/x.html').id, 'boss')
  assert.equal(findSite('https://example.com/job'), null)
  assert.ok(listSites().length >= 6)
  assert.ok(listSites().some(s => s.id === 'kuaishou' && s.entry.includes('zhaopin.kuaishou.cn')))
})

test('parseKuaishouDetail turns the screenshot page text into a jobpilot job', () => {
  const r = parseKuaishouDetail(KUAISHOU_TEXT, 'https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081')
  assert.equal(r.ok, true)
  assert.equal(r.job.title, '内容运营（健身）-【主站】')
  assert.equal(r.job.company, '快手')
  assert.equal(r.job.city, '北京')
  assert.equal(r.job.experienceText, '1-3年')
  assert.equal(r.job.education, '本科')
  assert.equal(r.job.jobType, '全职')
  assert.ok(r.job.tags.includes('运营类'))
  assert.ok(r.job.description.includes('负责健身垂类运营'))
  assert.ok(r.job.description.includes('本科及以上学历'))
  assert.equal(r.job.salaryText, '') // not on this page — never invent it
  assert.equal(r.missing.length, 0)
  assert.ok(r.warnings.some(w => w.includes('隐私政策')))
})

test('parseKuaishouDetail reports missing fields instead of inventing them', () => {
  const r = parseKuaishouDetail('只有一句无关文本')
  assert.equal(r.ok, false)
  assert.ok(r.missing.includes('title'))
  assert.ok(r.missing.includes('description'))
})

test('kuaishouCuaRecipe references the observed detail URL and approval guard', () => {
  const code = kuaishouCuaRecipe('https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081')
  assert.ok(code.includes('zhaopin.kuaishou.cn'))
  assert.ok(code.includes('getScreenshot'))
  assert.ok(code.includes('投递简历'))
  assert.ok(code.includes('confirm'))
  assert.ok(code.includes('cua.getCapabilities'))
})
