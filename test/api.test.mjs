import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'
import { startWechatMock } from './wechat-mock-server.mjs'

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
test('host API: wechat config, check, confirmed draft, records and idempotency', async () => {
  process.env.WECHAT_APP_ID = 'wx_test_appid'
  process.env.WECHAT_APP_SECRET = 'test_secret'
  const dir = makeWorkspace()
  const mock = await startWechatMock({ appId: 'wx_test_appid', appSecret: 'test_secret' })
  const { server, base } = await startServer()
  try {
    let r = await json(`${base}/dsh-relaydesk/api/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        roots: [dir],
        wechat: {
          enabled: true,
          appIdRef: 'WECHAT_APP_ID',
          appSecretRef: 'WECHAT_APP_SECRET',
          apiBase: mock.url,
          author: '',
        },
      }),
    })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.wechat.configured, true)
    assert.equal(JSON.stringify(r.body).includes('test_secret'), false)

    r = await json(`${base}/dsh-relaydesk/api?wechat=1`)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.wechat.configured, true)
    assert.equal(r.body.wechat.apiBase, mock.url)

    r = await json(`${base}/dsh-relaydesk/api?articles=1`)
    const id = r.body.articles[0].id

    r = await json(`${base}/dsh-relaydesk/api/wechat/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.steps.length, 3)

    const requestsBeforeDraft = mock.state.requests.length
    r = await json(`${base}/dsh-relaydesk/api/wechat/draft`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id }),
    })
    assert.equal(r.res.status, 400)
    assert.equal(r.body.error, 'confirmation-required')
    assert.equal(mock.state.requests.length, requestsBeforeDraft)

    r = await json(`${base}/dsh-relaydesk/api/wechat/draft`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id, confirm: true }),
    })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.draftId, 'draft_media_1')
    assert.equal(r.body.verified, true)
    assert.equal(r.body.reused, false)
    assert.equal(r.body.state.wechat.status, 'draft_ready')
    assert.equal(mock.state.drafts.size, 1)
    assert.ok(mock.state.drafts.get('draft_media_1').news_item[0].content.includes(mock.url + '/img/'))

    r = await json(`${base}/dsh-relaydesk/api/wechat/draft`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ article: id, confirm: true }),
    })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.reused, true)
    assert.equal(r.body.draftId, 'draft_media_1')
    assert.equal(mock.state.drafts.size, 1)

    r = await json(`${base}/dsh-relaydesk/api?records=1`)
    const rec = r.body.records.find((item) => item.slug === 'test-article')
    assert.equal(rec.platforms.wechat.status, 'draft_ready')
    assert.equal(rec.platforms.wechat.draftId, 'draft_media_1')
    assert.equal(rec.platforms.wechat.draftVerified, true)

    const paths = mock.state.requests.map((req) => req.path)
    assert.equal(paths.some((p) => p.includes('freepublish') || p.includes('publish')), false)
  } finally {
    server.close()
    await mock.close()
  }
})
