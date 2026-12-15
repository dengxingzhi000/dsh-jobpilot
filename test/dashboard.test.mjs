import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOverview, buildSessionView, buildDemoOverview } from '../lib/dashboard.js'
import * as Engine from '../lib/engine.js'

const profile = {
  rawDescription: '5年前端，React TypeScript，本科，上海，期望25K以上',
  currentTitle: '前端开发工程师', yearsExperience: 5, skills: ['React', 'TypeScript'],
  education: '本科', cities: ['上海'], minMonthlySalaryK: 25, targetMonthlySalaryK: 35,
}

test('buildOverview ignores empty sessions and totals only real job-search work', () => {
  const empty = buildOverview({ sessions: { empty: { profile: null, brief: null, jobs: [], approvals: [] } } })
  assert.deepEqual(empty.sessions, [])
  assert.equal(empty.totals.sessions, 0)
  assert.equal(empty.totals.jobs, 0)
  assert.equal(empty.demo, false)

  const brief = Engine.createBrief({ requestText: '上海前端', profile })
  const state = { sessions: {
    s1: { updatedAt: '2026-12-15T01:00:00Z', profile, brief, jobs: [{ id: 'j1', title: '前端开发工程师', company: 'A', city: '上海', description: 'React TypeScript 双休 不加班', tags: ['React', 'TypeScript'] }], statuses: {}, approvals: [], events: [{ at: '2026-12-15T01:00:00Z', type: 'x', summary: 'hello' }], searchLog: [{ query: '前端', at: '2026-12-15T01:00:00Z' }] },
    s2: { updatedAt: '2026-12-15T02:00:00Z', profile, brief, jobs: [], statuses: {}, approvals: [], events: [], searchLog: [] },
  } }
  const view = buildOverview(state)
  assert.equal(view.sessions.length, 2)
  assert.equal(view.sessions[0].id, 's2') // newer first
  assert.equal(view.totals.sessions, 2)
  assert.equal(view.totals.jobs, 1)
  assert.equal(view.totals.apply + view.totals.consider + view.totals.verify + view.totals.skip, 1)
  const one = view.sessions.find(s => s.id === 's1')
  assert.equal(one.stats.total, 1)
  assert.equal(one.stats.grades.S + one.stats.grades.A + one.stats.grades.B + one.stats.grades.C + one.stats.grades.D, 1)
  assert.equal(one.topMatches[0].dimensions.length, 8)
  assert.equal(one.topMatches[0].rank, 1)
  assert.equal(one.topMatches[0].weights, undefined)
  assert.equal(one.recentEvents[0].summary, 'hello')
  assert.equal(one.stats.queriesRun, 1)
  assert.equal(one.profile.completeness > 0, true)
  assert.equal(one.brief.goalSummary.length > 0, true)
})

test('buildSessionView marks pipeline states and approvals from persisted state', () => {
  const brief = Engine.createBrief({ requestText: '上海前端', profile })
  const state = { profile, brief, jobs: [
    { id: 'j1', title: '前端开发工程师', company: 'A', city: '上海', description: 'React TypeScript 双休', tags: ['React', 'TypeScript'] },
    { id: 'j2', title: '前端开发工程师', company: 'B', city: '上海', description: 'React 双休' },
  ], statuses: { j1: { status: 'contacted', note: '已打招呼' }, j2: { status: 'shortlisted' } }, approvals: [{ id: 'a1', jobId: 'j1', kind: 'greeting', status: 'sent', text: 'hi' }, { id: 'a2', jobId: 'j2', kind: 'greeting', status: 'pending', text: 'hello' }], events: [], searchLog: [] }
  const v = buildSessionView('x', state)
  assert.equal(v.stats.byStatus.contacted, 1)
  assert.equal(v.stats.byStatus.shortlisted, 1)
  assert.equal(v.stats.approvals.sent, 1)
  assert.equal(v.stats.approvals.pending, 1)
  assert.equal(v.pendingApprovals.length, 1)
  assert.ok(v.topMatches.some(m => m.status === 'contacted' && m.note === '已打招呼'))
})

test('demo overview is explicitly demo, coherent, and shows all dashboard data', () => {
  const o = buildDemoOverview(new Date('2026-12-15T08:00:00Z'))
  assert.equal(o.demo, true)
  assert.match(o.demoNote, /虚构/)
  assert.equal(o.sessions.length, 1)
  const s = o.sessions[0]
  assert.equal(s.id, 'demo-session')
  assert.equal(s.brief.confirmation.confirmed, true)
  assert.equal(s.stats.total, 10)
  assert.equal(s.stats.apply + s.stats.consider + s.stats.verify + s.stats.skip, 10)
  assert.equal(Object.values(s.stats.grades).reduce((a, b) => a + b, 0), 10)
  assert.ok(s.stats.apply > 0 && s.stats.verify > 0 && s.stats.skip > 0)
  assert.equal(s.topMatches.length, 10)
  for (let i = 1; i < s.topMatches.length; i++) assert.ok(s.topMatches[i - 1].score >= s.topMatches[i].score)
  assert.equal(s.topMatches[0].dimensions.length, 8)
  assert.ok(s.topMatches[0].topReasons.length > 0)
  assert.ok(s.topMatches[0].matchedSkills.includes('React'))
  assert.equal(s.pendingApprovals.length, 1)
  assert.ok(s.recentEvents.length > 0)
  assert.equal(s.stats.queriesRun, 5)
  assert.equal(s.stats.byStatus.contacted, 1)
  assert.equal(s.profile.completeness, 100)
  assert.equal(s.brief.weightReasons.length > 0, true)
  assert.deepEqual(Object.keys(s.stats.grades).sort(), ['A', 'B', 'C', 'D', 'S'])
})
