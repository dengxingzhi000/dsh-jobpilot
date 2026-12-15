import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

test('manifest exports and files point at real packaged resources', () => {
  assert.equal(manifest.name, 'dsh-jobpilot')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(manifest.engines.dsh.startsWith('^0.3.0-rc.2'))
  for (const rel of Object.values(manifest.exports)) {
    if (rel.includes('*')) continue
    assert.ok(fs.statSync(path.join(root, rel)).isFile(), rel)
  }
  for (const entry of ['index.js', 'client.js', 'lib/engine.js', 'lib/handbook.js', 'lib/dashboard.js', 'lib/sites.js', 'lib/resume.js', 'lib/resume-io.js', 'cordis.patch.yml', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.svg', 'docs/DASHBOARD.md', 'docs/KUAISHOU_CUA.md', 'docs/kuaishou-live.png', 'docs/resume-center-live.png', 'docs/resume-evidence-live.png', 'icon.svg']) {
    assert.ok(fs.statSync(path.join(root, entry)).isFile(), entry)
  }
})

test('localized display metadata exists and detail docs are exactly one image line', () => {
  for (const lang of ['en', 'zh']) {
    const loc = JSON.parse(fs.readFileSync(path.join(root, `locale/${lang}.json`), 'utf8'))
    assert.ok(loc.meta.title.length > 2)
    assert.ok(loc.meta.description.length > 120)
    assert.equal(loc.meta.detail.startsWith('docs/'), true)
    assert.ok(fs.existsSync(path.join(root, loc.meta.detail)))
    const text = fs.readFileSync(path.join(root, loc.meta.detail), 'utf8').trim()
    assert.equal(text.split(/\r?\n/).filter(Boolean).length, 1)
    assert.match(text, /^!\[[^\]]+\]\(preview\.svg\)$/)
  }
})

test('icon is a self-contained 36px SVG within display limits', () => {
  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.ok(fs.statSync(path.join(root, 'icon.svg')).size < 256 * 1024)
  assert.ok(icon.includes('viewBox="0 0 36 36"'))
  assert.ok(!/<script|<foreignObject|<image|<text\b|onload=/i.test(icon))
  const preview = fs.readFileSync(path.join(root, 'docs/preview.svg'), 'utf8')
  assert.ok(preview.includes('viewBox="0 0 640 300"'))
  assert.ok(!/<script|<foreignObject|<image|<text\b|onload=/i.test(preview))
})

test('no peer or runtime dependency is needed by the bundle', () => {
  assert.equal(manifest.dependencies, undefined)
  assert.equal(manifest.peerDependencies, undefined)
  for (const name of ['index.js', 'lib/engine.js', 'lib/handbook.js', 'client.js']) {
    const text = fs.readFileSync(path.join(root, name), 'utf8')
    assert.ok(!text.includes("from '@deepseek-ai/"), `${name} must not import Harness Client packages`)
  }
})
