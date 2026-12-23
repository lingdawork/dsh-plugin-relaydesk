import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-agent-'))
process.env.RELAYDESK_DATA_DIR = join(process.env.DSH_HOME, 'relaydesk')

const { saveConfig, loadConfig } = await import('../src/config.js')
const { createAgentToolDefinitions, registerAgentTools } = await import('../src/agent-tools.js')

test('agent tools register and execute inspect/check/render/export', async () => {
  const dir = makeWorkspace()
  saveConfig(Object.assign(loadConfig(), { roots: [dir] }))
  const definitions = createAgentToolDefinitions()
  const byName = Object.fromEntries(definitions.map((tool) => [tool.name, tool]))
  for (const name of ['relaydesk_list', 'relaydesk_inspect', 'relaydesk_check', 'relaydesk_render', 'relaydesk_export', 'relaydesk_wechat_check', 'relaydesk_wechat_draft']) {
    assert.ok(byName[name], `missing tool ${name}`)
    assert.equal(byName[name].parameters.type, 'object')
    assert.equal(byName[name].output.schema.type, 'string')
  }

  const list = JSON.parse(await byName.relaydesk_list.execute({}))
  assert.equal(list.ok, true)
  assert.equal(list.count, 1)

  const inspect = JSON.parse(await byName.relaydesk_inspect.execute({ article: 'test-article' }))
  assert.equal(inspect.ok, true)
  assert.equal(inspect.title, '测试文章标题')
  assert.equal(inspect.checks.summary.error, 0)
  assert.equal(inspect.stats.images, 1)

  const check = JSON.parse(await byName.relaydesk_check.execute({ article: 'test-article' }))
  assert.equal(check.ok, true)
  assert.ok(Array.isArray(check.checks.items))

  const render = JSON.parse(await byName.relaydesk_render.execute({ article: 'test-article', platform: 'csdn' }))
  assert.equal(render.ok, true)
  assert.equal(render.platform, 'csdn')
  assert.ok(render.preview.includes('## 正文'))
  assert.ok(render.writtenFiles.length === 6)

  const exported = JSON.parse(await byName.relaydesk_export.execute({ article: 'test-article' }))
  assert.equal(exported.ok, true)
  assert.ok(exported.zipSize > 1000)
  assert.ok(exported.zipPath.endsWith('.zip'))

  // Verify registration path against a mock tools registry
  const registered = []
  registerAgentTools({
    get: (name) => (name === 'tools' ? { register: (def) => { registered.push(def.name); return () => {} } } : null),
    effect: () => {},
  })
  assert.equal(registered.length, 7)
})