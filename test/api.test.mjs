import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-dsh-'))
process.env.RELAYDESK_DATA_DIR = join(process.env.DSH_HOME, 'relaydesk')

const { handleRequest } = await import('../index.js')

function startServer() {
  const server = http.createServer((req, res) => {
    handleRequest({}, req, res).catch((error) => {
      res.statusCode = 500
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ ok: false, error: String(error) }))
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      resolve({ server, base: `http://127.0.0.1:${port}` })
    })
  })
}

async function json(url, options) {
  const res = await fetch(url, options)
  const body = await res.json()
  return { res, body }
}

test('host API: configure roots, preview, render, copy, record, export and download', async () => {
  const dir = makeWorkspace()
  const { server, base } = await startServer()
  try {
    let r = await json(`${base}/dsh-relaydesk/api?articles=1`)
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.articles.length, 0)

    r = await json(`${base}/dsh-relaydesk/api/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roots: [dir] }),
    })
    assert.equal(r.body.ok, true)
    assert.deepEqual(r.body.config.roots, [dir])

    r = await json(`${base}/dsh-relaydesk/api?articles=1`)
    assert.equal(r.body.articles.length, 1)
    const id = r.body.articles[0].id
    assert.equal(r.body.articles[0].title, '测试文章标题')

    r = await json(`${base}/dsh-relaydesk/api?article=${encodeURIComponent(id)}&platform=wechat`)
    assert.equal(r.res.status, 200)
    assert.ok(r.body.previewHtml.includes('发布时请在此处上传'))
    assert.equal(r.body.checks.summary.error, 0)

    r = await json(`${base}/dsh-relaydesk/api/render`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id, platform: 'csdn' }),
    })
    assert.equal(r.body.ok, true)
    assert.ok(r.body.previewText.includes('## 正文'))
    assert.equal(r.body.state.wechat.status, 'generated')

    r = await json(`${base}/dsh-relaydesk/api/copy`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id, platform: 'wechat' }),
    })
    assert.equal(r.body.state.status, 'copied')

    r = await json(`${base}/dsh-relaydesk/api/record`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id, platform: 'wechat', status: 'published', url: 'https://mp.weixin.qq.com/s/demo' }),
    })
    assert.equal(r.body.state.status, 'published')

    r = await json(`${base}/dsh-relaydesk/api/export`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id }),
    })
    assert.equal(r.body.ok, true)
    assert.ok(r.body.zipSize > 1000)
    assert.ok(r.body.downloadUrl.includes('/dsh-relaydesk/api/download?name='))
    assert.equal(r.body.state.wechat.status, 'published')

    const zipRes = await fetch(`${base}${r.body.downloadUrl}`)
    assert.equal(zipRes.status, 200)
    assert.equal(zipRes.headers.get('content-type'), 'application/zip')
    const bytes = Buffer.from(await zipRes.arrayBuffer())
    assert.equal(bytes.subarray(0, 2).toString('ascii'), 'PK')

    r = await json(`${base}/dsh-relaydesk/api?records=1`)
    assert.equal(r.body.records.length, 1)
    assert.equal(r.body.records[0].platforms.wechat.status, 'published')
  } finally {
    server.close()
  }
})

test('host API rejects articles outside configured roots', async () => {
  const dir = makeWorkspace()
  const { server, base } = await startServer()
  try {
    await json(`${base}/dsh-relaydesk/api/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roots: [dir] }),
    })
    const outside = Buffer.from('/etc/passwd.md').toString('base64url')
    const r = await json(`${base}/dsh-relaydesk/api?article=${outside}`)
    assert.equal(r.res.status, 404)
    assert.equal(r.body.ok, false)
  } finally {
    server.close()
  }
})