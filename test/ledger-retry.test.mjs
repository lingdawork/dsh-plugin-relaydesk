import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'
import { startWechatMock } from './wechat-mock-server.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-retry-'))
process.env.RELAYDESK_DATA_DIR = join(process.env.DSH_HOME, 'relaydesk')

const { saveConfig, loadConfig, stateFile } = await import('../src/config.js')
const { parseArticle } = await import('../src/parser.js')
const { platformStates, updatePlatformState, listRecords, ledgerSummary, ledgerCsv } = await import('../src/store.js')
const { prepareBrowserDraft } = await import('../src/browser-draft.js')
const { retryPlatform, RetryError } = await import('../src/retry.js')
const { createWechatDraft, WechatDraftError } = await import('../src/wechat.js')

function setup() {
  rmSync(stateFile(), { force: true })
  const dir = makeWorkspace()
  saveConfig(Object.assign(loadConfig(), { roots: [dir], defaultBrand: 'linzheng-shenyan' }))
  const config = loadConfig()
  const filePath = join(dir, 'article.md')
  return { dir, config, filePath, article: parseArticle(filePath, { config }) }
}

test('ledger tracks attempts, summary, history and CSV export', () => {
  const { config, filePath, article } = setup()
  prepareBrowserDraft({ filePath, config, platform: 'csdn' })
  updatePlatformState(
    article,
    'bilibili',
    { status: 'failed', lastError: '网络错误', lastErrorCode: 'network', note: '模拟失败', retryable: true },
    { attempt: { action: 'browser-draft', ok: false, code: 'network', error: '网络错误', retryable: true } }
  )
  const state = platformStates(article).bilibili
  assert.equal(state.status, 'failed')
  assert.equal(state.attemptCount, 1)
  assert.equal(state.lastError, '网络错误')
  assert.equal(state.lastErrorCode, 'network')
  assert.equal(state.retryable, true)
  assert.equal(state.history.length, 1)
  assert.equal(state.history[0].ok, false)
  assert.equal(state.history[0].action, 'browser-draft')

  const summary = ledgerSummary()
  assert.equal(summary.articles, 1)
  assert.equal(summary.draftReady, 1)
  assert.equal(summary.failed, 1)
  assert.equal(summary.attempts, 2)

  const records = listRecords()
  assert.equal(records.length, 1)
  assert.equal(records[0].platforms.csdn.browserDraft.id.startsWith('browser-csdn-'), true)
  assert.equal(records[0].platforms.bilibili.attemptCount, 1)

  const csv = ledgerCsv()
  assert.equal(csv.charCodeAt(0), 0xfeff)
  assert.ok(csv.includes('文章标题'))
  assert.ok(csv.includes('测试文章标题'))
  assert.ok(csv.includes('bilibili'))
  assert.ok(csv.includes('failed'))
  assert.ok(csv.includes('网络错误'))
})

test('retryPlatform retries failed browser draft and refuses non-failed state', async () => {
  const { config, filePath, article } = setup()
  updatePlatformState(
    article,
    'bilibili',
    { status: 'failed', lastError: '上次失败', lastErrorCode: 'network', retryable: true },
    { attempt: { action: 'browser-draft', ok: false, code: 'network', error: '上次失败', retryable: true } }
  )
  const result = await retryPlatform({ filePath, config, platform: 'bilibili' })
  assert.equal(result.ok, true)
  assert.equal(result.retried, true)
  assert.equal(result.platform, 'bilibili')
  assert.equal(result.state.status, 'draft_ready')
  assert.equal(result.state.attemptCount, 2)
  assert.equal(result.state.history.at(-1).ok, true)
  assert.ok(result.state.browserDraft.id.startsWith('browser-bilibili-'))

  await assert.rejects(
    () => retryPlatform({ filePath, config, platform: 'bilibili' }),
    (error) => error instanceof RetryError && error.code === 'not-failed' && error.status === 409
  )
})

test('retryPlatform retries failed wechat draft only with explicit confirmation', async (t) => {
  const { dir, config } = setup()
  const mock = await startWechatMock({ appId: 'wx_test_appid', appSecret: 'test_secret' })
  t.after(() => mock.close())
  process.env.WECHAT_APP_ID = 'wx_test_appid'
  process.env.WECHAT_APP_SECRET = 'test_secret'
  saveConfig(
    Object.assign({}, config, {
      roots: [dir],
      wechat: {
        enabled: true,
        appIdRef: 'WECHAT_APP_ID',
        appSecretRef: 'WECHAT_APP_SECRET',
        apiBase: mock.url,
        author: '',
      },
    })
  )
  const nextConfig = loadConfig()
  const filePath = join(dir, 'article.md')
  const article = parseArticle(filePath, { config: nextConfig })

  mock.setScenario({ draftAddError: { errcode: 45009, errmsg: 'reach max api daily quota limit' } })
  await assert.rejects(
    () => createWechatDraft({ filePath, config: nextConfig, confirm: true }),
    (error) => error instanceof WechatDraftError
  )
  let state = platformStates(article).wechat
  assert.equal(state.status, 'failed')
  assert.equal(state.retryable, true)
  assert.equal(state.attemptCount, 1)
  assert.equal(state.history.at(-1).ok, false)
  const attemptsBefore = state.attemptCount

  mock.setScenario({})
  await assert.rejects(
    () => retryPlatform({ filePath, config: nextConfig, platform: 'wechat', confirm: false }),
    (error) => error instanceof RetryError && error.code === 'confirmation-required' && error.status === 400
  )
  assert.equal(platformStates(article).wechat.attemptCount, attemptsBefore)
  assert.equal(mock.state.drafts.size, 0)

  const result = await retryPlatform({ filePath, config: nextConfig, platform: 'wechat', confirm: true })
  assert.equal(result.ok, true)
  assert.equal(result.retried, true)
  assert.equal(result.verified, true)
  assert.equal(result.draftId, 'draft_media_1')
  assert.equal(result.state.status, 'draft_ready')
  assert.equal(result.state.attemptCount, 2)
  assert.equal(result.state.history.at(-1).ok, true)
  assert.equal(mock.state.drafts.size, 1)
  assert.equal(state.history[0].retryable, true)
  const paths = mock.state.requests.map((req) => req.path)
  assert.equal(paths.some((p) => p.includes('publish')), false)

  await assert.rejects(
    () => retryPlatform({ filePath, config: nextConfig, platform: 'wechat', confirm: true }),
    (error) => error instanceof RetryError && error.code === 'not-failed'
  )
  state = platformStates(article).wechat
  assert.equal(state.status, 'draft_ready')
})
