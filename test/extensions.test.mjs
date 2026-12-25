import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-ext-dsh-'))
process.env.RELAYDESK_DATA_DIR = join(process.env.DSH_HOME, 'relaydesk')

const {
  EXTENSION_API_VERSION,
  ExtensionError,
  clearExtensions,
  registerExtension,
  unregisterExtension,
  getExtensionSnapshot,
  runHook,
} = await import('../src/extensions.js')
const { handleRequest } = await import('../index.js')

function baseManifest(overrides = {}) {
  return {
    id: 'relaydesk-pro',
    name: 'RelayDesk Pro',
    version: '0.1.0',
    capabilities: ['multi-wechat', 'themes'],
    ...overrides,
  }
}

test('extension registry: register, snapshot, replace and unregister', () => {
  clearExtensions()
  assert.equal(EXTENSION_API_VERSION, 1)

  const descriptor = registerExtension(baseManifest({ hooks: { 'build:after': () => ({ ok: true }) } }))
  assert.equal(descriptor.id, 'relaydesk-pro')
  assert.deepEqual(descriptor.hooks, ['build:after'])

  let snapshot = getExtensionSnapshot()
  assert.equal(snapshot.apiVersion, 1)
  assert.equal(snapshot.extensions.length, 1)
  assert.equal(snapshot.extensions[0].hooks[0], 'build:after')
  assert.equal(Array.isArray(snapshot.extensions[0].hooks), true)
  assert.equal(JSON.stringify(snapshot).includes('build:after'), true)

  // Same id + same version is treated as hot reload.
  assert.equal(registerExtension(baseManifest()).version, '0.1.0')

  // Version bump requires explicit replace.
  assert.throws(
    () => registerExtension(baseManifest({ version: '0.2.0' })),
    (error) => error instanceof ExtensionError && error.code === 'extension-duplicate'
  )
  registerExtension(baseManifest({ version: '0.2.0', replace: true }))
  snapshot = getExtensionSnapshot()
  assert.equal(snapshot.extensions[0].version, '0.2.0')

  assert.equal(unregisterExtension('relaydesk-pro'), true)
  assert.equal(getExtensionSnapshot().extensions.length, 0)
})

test('extension registry: rejects malformed manifests and unsupported hooks', () => {
  clearExtensions()
  assert.throws(() => registerExtension(null), /扩展清单必须是对象/)
  assert.throws(
    () => registerExtension(baseManifest({ id: 'Bad ID' })),
    (error) => error instanceof ExtensionError && error.code === 'extension-invalid'
  )
  assert.throws(
    () => registerExtension(baseManifest({ version: 'v1' })),
    (error) => error instanceof ExtensionError && error.code === 'extension-invalid'
  )
  assert.throws(
    () => registerExtension(baseManifest({ apiVersion: 2 })),
    (error) => error instanceof ExtensionError && error.code === 'extension-api-unsupported'
  )
  assert.throws(
    () => registerExtension(baseManifest({ hooks: { 'publish:auto': () => null } })),
    (error) => error instanceof ExtensionError && error.code === 'extension-hook-unsupported'
  )
  assert.equal(getExtensionSnapshot().extensions.length, 0)
})

test('extension hooks: ordered execution, async support and failure isolation', async () => {
  clearExtensions()
  const calls = []
  registerExtension(
    baseManifest({
      id: 'ext-a',
      hooks: {
        'build:after': async (payload) => {
          calls.push(`a:${payload.source}`)
          return { badge: 'A' }
        },
      },
    })
  )
  registerExtension(
    baseManifest({
      id: 'ext-b',
      hooks: {
        'build:after': () => {
          calls.push('b')
          throw new Error('boom')
        },
      },
    })
  )
  registerExtension(
    baseManifest({
      id: 'ext-c',
      hooks: {
        'build:after': (payload) => {
          calls.push(`c:${payload.platform}`)
          return { badge: 'C' }
        },
      },
    })
  )

  const out = await runHook('build:after', { source: 'preview', platform: 'wechat' })
  assert.deepEqual(calls, ['a:preview', 'b', 'c:wechat'])
  assert.equal(out.hook, 'build:after')
  assert.deepEqual(out.results.map((item) => item.extension), ['ext-a', 'ext-b', 'ext-c'])
  assert.equal(out.results[0].ok, true)
  assert.deepEqual(out.results[0].result, { badge: 'A' })
  assert.equal(out.results[1].ok, false)
  assert.match(out.results[1].error, /boom/)
  assert.equal(out.results[2].ok, true)

  await assert.rejects(() => runHook('unknown:hook', {}), /不支持的扩展钩子/)
  clearExtensions()
})

test('host API: extensions snapshot is exposed and build:after fires on preview', async () => {
  clearExtensions()
  const dir = makeWorkspace()
  const events = []
  registerExtension(
    baseManifest({
      hooks: {
        'build:after': (payload) => {
          events.push({ slug: payload.article.slug, platform: payload.platform, source: payload.source })
        },
      },
    })
  )

  const server = http.createServer((req, res) => {
    handleRequest({}, req, res).catch((error) => {
      res.statusCode = 500
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ ok: false, error: String(error) }))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  async function json(url, options) {
    const res = await fetch(url, options)
    return { res, body: await res.json() }
  }

  try {
    let r = await json(`${base}/dsh-relaydesk/api?extensions=1`)
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.apiVersion, 1)
    assert.deepEqual(r.body.extensions.map((item) => item.id), ['relaydesk-pro'])
    assert.equal(r.body.extensions[0].hooks.includes('build:after'), true)
    assert.equal(JSON.stringify(r.body).includes('function'), false)

    r = await json(`${base}/dsh-relaydesk/api/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roots: [dir] }),
    })
    assert.equal(r.body.ok, true)

    r = await json(`${base}/dsh-relaydesk/api?articles=1`)
    const id = r.body.articles[0].id

    r = await json(`${base}/dsh-relaydesk/api?article=${encodeURIComponent(id)}&platform=csdn`)
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.deepEqual(events, [{ slug: 'test-article', platform: 'csdn', source: 'preview' }])

    r = await json(`${base}/dsh-relaydesk/api/render`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id, platform: 'wechat' }),
    })
    assert.equal(r.body.ok, true)
    assert.deepEqual(events.at(-1), { slug: 'test-article', platform: 'wechat', source: 'render' })
  } finally {
    await new Promise((resolve) => server.close(resolve))
    clearExtensions()
  }
})