import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-v03-api-'))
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

async function req(base, path, options) {
  const res = await fetch(base + '/dsh-relaydesk/api' + path, options)
  const text = await res.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = null
  }
  return { res, text, body }
}

const post = (base, path, payload) =>
  req(base, path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {}),
  })

test('v0.3 API: browser draft page, browser draft prepare, retry, ledger summary and CSV', async () => {
  const dir = makeWorkspace()
  const { server, base } = await startServer()
  try {
    let r = await post(base, '/config', { roots: [dir] })
    assert.equal(r.res.status, 200)
    r = await req(base, '?articles=1')
    const id = r.body.articles[0].id

    const page = await req(base, `/browser-draft?article=${encodeURIComponent(id)}&platform=csdn`)
    assert.equal(page.res.status, 200)
    assert.match(page.res.headers.get('content-type') || '', /text\/html/)
    assert.ok(page.text.includes('打开 CSDN Markdown 编辑器'))
    assert.ok(page.text.includes('CSDN 测试标题'))

    r = await post(base, '/browser-draft', { article: id, platform: 'bilibili' })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.platform, 'bilibili')
    assert.ok(r.body.draftId.startsWith('browser-bilibili-'))
    assert.ok(r.body.pageUrl.startsWith('/dsh-relaydesk/api/browser-draft?'))
    assert.equal(r.body.state.bilibili.status, 'draft_ready')
    assert.equal(r.body.state.bilibili.attemptCount, 1)
    assert.equal(r.body.state.bilibili.browserDraft.id, r.body.draftId)

    r = await post(base, '/browser-draft', { article: id, platform: 'wechat' })
    assert.equal(r.res.status, 400)
    assert.equal(r.body.error, 'platform-invalid')

    r = await post(base, '/retry', { article: id, platform: 'bilibili' })
    assert.equal(r.res.status, 409)
    assert.equal(r.body.error, 'not-failed')

    r = await post(base, '/record', { article: id, platform: 'bilibili', status: 'failed', note: '模拟失败' })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.state.status, 'failed')

    r = await post(base, '/retry', { article: id, platform: 'bilibili' })
    assert.equal(r.res.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.retried, true)
    assert.equal(r.body.state.bilibili.status, 'draft_ready')
    assert.equal(r.body.state.bilibili.attemptCount, 2)
    assert.equal(r.body.state.bilibili.history.at(-1).ok, true)

    r = await req(base, '?records=1')
    assert.equal(r.res.status, 200)
    assert.equal(r.body.records.length, 1)
    assert.equal(r.body.summary.articles, 1)
    assert.equal(r.body.summary.draftReady, 1)
    assert.ok(r.body.summary.attempts >= 2)

    const csv = await req(base, '/ledger.csv')
    assert.equal(csv.res.status, 200)
    assert.match(csv.res.headers.get('content-type') || '', /text\/csv/)
    assert.ok(csv.text.includes('文章标题'))
    assert.ok(csv.text.includes('测试文章标题'))
    assert.ok(csv.text.includes('bilibili'))
  } finally {
    server.close()
  }
})

test('v0.3 API: browser draft HTML reports preflight errors', async () => {
  const dir = makeWorkspace()
  const fs = await import('node:fs')
  const raw = fs.readFileSync(join(dir, 'article.md'), 'utf8').replaceAll('素材/cover.png', '素材/missing-cover.png')
  fs.writeFileSync(join(dir, 'article.md'), raw, 'utf8')
  const { server, base } = await startServer()
  try {
    await post(base, '/config', { roots: [dir] })
    const list = await req(base, '?articles=1')
    const id = list.body.articles[0].id
    const page = await req(base, `/browser-draft?article=${encodeURIComponent(id)}&platform=csdn`)
    assert.equal(page.res.status, 422)
    assert.ok(page.text.includes('无法生成浏览器辅助草稿'))
    assert.ok(page.text.includes('封面'))
  } finally {
    server.close()
  }
})
