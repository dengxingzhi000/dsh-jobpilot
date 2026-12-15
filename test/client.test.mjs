import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

function loadClient() {
  let definition
  const sandbox = { window: { __ModuleLoader__: { load(value) { definition = value } } } }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  const React = {
    createElement() { return null },
    useState() { return [false, () => {}] },
    useRef() { return { current: null } },
    useEffect() {},
    useId() { return 'jp-test' },
  }
  const module = definition.factory((name) => name === 'react' ? React : (() => { throw new Error('unexpected require ' + name) })())
  return { definition, module }
}

test('client bundle exposes only the JobPilot 求职助手 sidebar entry and main dashboard (no composer/hero launcher)', () => {
  const { definition, module } = loadClient()
  assert.equal(definition.id, 'dsh-jobpilot')
  let dict = null
  const slots = []
  const ctx = {
    effect(fn) { return fn() },
    locale: { register(ns, value) { assert.equal(ns, 'jobpilot'); dict = value; return () => {} } },
    slots: { inject(name, fn) { fn() }, register(reg, comp) { slots.push({ reg, comp }); return () => {} } },
  }
  module.apply(ctx)
  assert.ok(dict)
  assert.deepEqual(Object.keys(dict.zh).sort(), Object.keys(dict.en).sort())
  assert.ok(Object.values(dict.zh).every(v => typeof v === 'string' && v.trim()))
  assert.ok(Object.keys(dict.zh).some(k => k.startsWith('dash.')))
  const literalKeys = [...source.matchAll(/(?<![A-Za-z0-9_])t\('([^']+)'/g)].map(m => m[1])
    .filter(k => !k.endsWith('.') && !k.endsWith('emptyStep'))
  for (const key of literalKeys) assert.ok(dict.zh[key] !== undefined, 'missing zh key: ' + key)
  for (const n of [1, 2, 3, 4]) assert.ok(dict.zh['dash.emptyStep' + n] !== undefined)
  assert.ok(slots.every(s => s.reg.name !== 'conversation.composer.dock' && s.reg.name !== 'conversation.hero.options'))
  assert.ok(!source.includes('conversation.composer.dock'))
  assert.ok(!source.includes('conversation.hero.options'))
  assert.equal(dict.zh['nav.title'], 'JobPilot 求职助手')
  assert.equal(dict.zh['dash.title'], 'JobPilot 求职助手')
  const nav = slots.find(s => s.reg.name === 'sidebar.panellist' && s.reg.id === 'jobpilot')
  assert.ok(nav)
  assert.equal(typeof nav.reg.label, 'function')
  assert.equal(nav.reg.locale, 'jobpilot')
  assert.ok(slots.some(s => s.reg.name === 'main' && s.reg.key === 'jobpilot' && s.reg.locale === 'jobpilot'))
  assert.ok(slots.every(s => typeof s.comp === 'function'))
  assert.equal(slots.length, 2)
})

test('client bundle avoids Harness Client package imports and keeps theme colors token-based', () => {
  assert.ok(!source.includes('@deepseek-ai/dsh-client'))
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(source), 'visible UI should not hard-code hex colors')
  assert.ok(source.includes('--dsw-alias-brand-primary'))
  assert.ok(source.includes("'aria-expanded'"))
  assert.ok(source.includes('aria-live'))
})

test('resume center and in-page forms render in both the data and the empty branch', () => {
  // The empty branch used to show only onboarding, so an uploaded resume was
  // invisible until some job existed. Both branches must mount the same card.
  assert.ok(/const resumeCardNode =/.test(source), 'resume card factory should be defined once')
  const resumeCardUses = [...source.matchAll(/resumeCardNode\([^)]*\)/g)].length
  assert.ok(resumeCardUses >= 2, 'resume card must be mounted by both branches')
  const emptyBranch = source.slice(source.indexOf('const emptyStart'))
  assert.ok(emptyBranch.includes('resumeCardNode('), 'empty branch must include the resume card')
  assert.ok(emptyBranch.includes('profileFormPanel'), 'empty branch must include the profile form')
  assert.ok(emptyBranch.includes('planFormPanel'), 'empty branch must include the brief form')
  // Form state must be declared once, before the branch, so the empty branch can use it.
  const firstBranch = source.indexOf('let body = null')
  assert.ok(source.indexOf('const profileFormPanel') < firstBranch)
  assert.equal([...source.matchAll(/const profileFormPanel =/g)].length, 1)
  assert.equal([...source.matchAll(/const actionBar =/g)].length, 1)
  // No ESM syntax may leak into the AMD bundle.
  assert.ok(!/^\s*export\s/m.test(source), 'client bundle must not contain ESM export statements')
})

test('client bundle registers on every execution (classic script may be re-run for a new rev)', () => {
  // The page loads this bundle as a classic script and re-executes it when the
  // revision changes. A top-level `const` would throw "already declared" the
  // second time, so the loader would report
  // `loaded without registering "dsh-jobpilot"`.
  const React = {
    createElement() { return null }, Fragment: null,
    useState: (initial) => [initial, () => {}], useRef: (initial) => ({ current: initial }),
    useEffect() {}, useId: () => 'jp-test',
  }
  const loaded = []
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(definition) {
          loaded.push(definition.id)
          const module = definition.factory((name) => name === 'react' ? React : (() => { throw new Error('unexpected require ' + name) })())
          assert.equal(typeof module.apply, 'function')
        },
      },
    },
  }
  for (let run = 0; run < 2; run++) {
    assert.doesNotThrow(() => vm.runInNewContext(source, sandbox, { filename: 'client.js' }), `run ${run + 1} must not throw`)
  }
  assert.deepEqual(loaded, ['dsh-jobpilot', 'dsh-jobpilot'], 'both executions must register the module')
  // Guard the structural cause: no top-level binding outside the IIFE.
  const beforeIife = source.slice(0, source.indexOf('(function registerJobPilotClient'))
  assert.ok(!/^(?:const|let|var|function|class)\s/m.test(beforeIife), 'no top-level declarations may precede the registration IIFE')
})
