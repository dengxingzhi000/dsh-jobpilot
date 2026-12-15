import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeResumeText, splitResumeSections, chunkResume, embedText, cosineSimilarity,
  extractResumeBasics, buildResumeRecord, summarizeResume, profileFromResume, scoreResumeForJob,
} from '../lib/resume.js'

const TEXT = `李雷
求职意向：前端开发工程师
电话：13800138000
邮箱：lilei@example.com
现居：上海
工作年限：5年

教育背景
2015.09-2019.06 上海大学 计算机科学与技术 本科

工作经历
2019.07-至今 星云科技 高级前端开发工程师
负责 React、TypeScript 前端开发，建设组件库，主导首屏性能优化。

项目经历
搭建 Webpack / Vite 构建体系，组件被 10 条业务线复用。

专业技能
React、TypeScript、Vue、Webpack、Vite、前端工程化、性能优化`

test('resume text is split into heading-aware chunks', () => {
  assert.equal(normalizeResumeText('a\r\n\r\n\r\nb'), 'a\n\nb')
  const sections = splitResumeSections(TEXT)
  assert.ok(sections.some(s => s.heading === '教育经历'))
  assert.ok(sections.some(s => s.heading === '工作经历'))
  assert.ok(sections.some(s => s.heading === '项目经历'))
  assert.ok(sections.some(s => s.heading === '专业技能'))
  const chunks = chunkResume(TEXT)
  assert.ok(chunks.length >= 4)
  assert.ok(chunks.every(c => c.id.startsWith('chunk-') && c.embedding.length === 128 && c.embeddingModel === 'jp-hash-128-v1'))
  assert.ok(chunks.some(c => c.heading === '工作经历' && c.text.includes('星云科技')))
})

test('embedding is deterministic, normalised, and similar text scores higher than unrelated', () => {
  const a = embedText('React TypeScript 前端开发 性能优化')
  const b = embedText('React TypeScript 前端开发 性能优化')
  const c = embedText('销售经理 渠道拓展 商务谈判')
  assert.deepEqual(a, b)
  assert.ok(Math.abs(a.reduce((s, v) => s + v * v, 0) - 1) < 0.01)
  assert.ok(cosineSimilarity(a, b) > cosineSimilarity(a, c))
})

test('extractResumeBasics gets user-provided basic info only', () => {
  const b = extractResumeBasics(TEXT)
  assert.equal(b.name, '李雷')
  assert.equal(b.phone, '13800138000')
  assert.equal(b.email, 'lilei@example.com')
  assert.equal(b.city, '上海')
  assert.equal(b.yearsExperience, 5)
  assert.equal(b.education, '本科')
  assert.equal(b.currentTitle, '前端开发工程师')
  assert.ok(b.skills.includes('React') && b.skills.includes('TypeScript'))
})

test('buildResumeRecord -> summarize omits full vectors; profile and evidence are usable', () => {
  const rec = buildResumeRecord({ text: TEXT, fileName: '李雷-前端-5年.txt' })
  assert.equal(rec.chunkCount, rec.chunks.length)
  assert.equal(rec.basics.name, '李雷')
  const sum = summarizeResume(rec)
  assert.ok(sum.chunks[0].embeddingPreview.length === 8)
  assert.equal(sum.chunks[0].embedding, undefined)
  const prof = profileFromResume(rec)
  assert.equal(prof.yearsExperience, 5); assert.ok(prof.skills.includes('React')); assert.deepEqual(prof.cities, ['上海'])
  const good = scoreResumeForJob(rec, { title: '高级前端开发工程师', company: '星云科技', description: 'React TypeScript 前端开发 性能优化 Webpack Vite' })
  const bad = scoreResumeForJob(rec, { title: '销售经理', company: '未知', description: '渠道拓展和客户谈判' })
  assert.ok(good.score > bad.score)
  assert.ok(good.topChunks[0].similarity > 0)
  assert.ok(good.matchedSkills.includes('React'))
})
