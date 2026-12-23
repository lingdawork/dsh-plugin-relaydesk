import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace, PNG_1X1 } from './helpers.mjs'
import { startWechatMock } from './wechat-mock-server.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-wechat-'))
process.env.RELAYDESK_DATA_DIR = join(process.env.DSH_HOME, 'relaydesk')

const { loadConfig, saveConfig, stateFile } = await import('../src/config.js')
const { checkWechatCredentials, createWechatDraft, wechatCredentialStatus, WechatDraftError } = await import('../src/wechat.js')
const { loadState } = await import('../src/store.js')

async function setup(t, { secret = 'test_secret', appId = 'wx_test_appid' } = {}) {
  const mock = await startWechatMock({ appId, appSecret: secret })
  t.after(() => mock.close())
  process.env.WECHAT_APP_ID = appId
  process.env.WECHAT_APP_SECRET = secret
  rmSync(stateFile(), { force: true })
  const dir = makeWorkspace()
  const base = loadConfig()
  saveConfig(
    Object.assign({}, base, {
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
  return { mock, dir, config: loadConfig() }
}

test('wechat credential status + self check against protocol mock', async (t) => {
  const { mock, config } = await setup(t)
  const status = await wechatCredentialStatus(config)
  assert.equal(status.configured, true)
  assert.equal(status.appIdConfigured, true)
  assert.equal(status.appSecretConfigured, true)
  assert.equal(JSON.stringify(status).includes('test_secret'), false)

  const result = await checkWechatCredentials({ config })
  assert.equal(result.ok, true)
  assert.equal(result.steps.length, 3)
  assert.deepEqual(result.steps.map((s) => s.name), ['token', 'material', 'draft'])
  assert.equal(result.steps.every((s) => s.ok), true)
  assert.equal(JSON.stringify(result).includes('test_secret'), false)
  assert.ok(mock.state.requests.some((r) => r.path === '/cgi-bin/stable_token'))
  assert.ok(mock.state.requests.some((r) => r.path === '/cgi-bin/draft/count'))
  assert.ok(mock.state.requests.every((r) => !r.path.includes('freepublish') && !r.path.includes('publish')))
})

test('self check reports wrong secret, IP whitelist and missing permission with hints', async (t) => {
  const { config } = await setup(t)
  process.env.WECHAT_APP_SECRET = 'wrong_secret'
  let result = await checkWechatCredentials({ config: loadConfig() })
  assert.equal(result.ok, false)
  assert.equal(result.steps.length, 1)
  assert.equal(result.steps[0].wechatCode, 40125)
  assert.ok(result.steps[0].hint.includes('AppSecret'))
  process.env.WECHAT_APP_SECRET = 'test_secret'
})

test('self check maps 40164 IP whitelist and 48001 unauthorized', async (t) => {
  const { mock, config } = await setup(t)
  mock.setScenario({ tokenError: { errcode: 40164, errmsg: 'invalid ip 1.2.3.4, not in whitelist' } })
  let result = await checkWechatCredentials({ config })
  assert.equal(result.ok, false)
  assert.equal(result.steps[0].wechatCode, 40164)
  assert.ok(result.steps[0].hint.includes('IP 白名单'))

  mock.setScenario({ draftPermissionError: { errcode: 48001, errmsg: 'api unauthorized' } })
  result = await checkWechatCredentials({ config })
  assert.equal(result.ok, false)
  const draftStep = result.steps.find((s) => s.name === 'draft')
  assert.equal(draftStep.ok, false)
  assert.equal(draftStep.wechatCode, 48001)
  assert.ok(draftStep.hint.includes('未获得'))
  const materialStep = result.steps.find((s) => s.name === 'material')
  assert.equal(materialStep.ok, true)
})

test('draft creation requires explicit confirm and does no network call without it', async (t) => {
  const { mock, dir, config } = await setup(t)
  await assert.rejects(
    () => createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: false }),
    (error) => error instanceof WechatDraftError && error.code === 'confirmation-required'
  )
  assert.equal(mock.state.requests.length, 0)
})

test('creates draft: uploads cover + body image, replaces placeholder, verifies via draft/get', async (t) => {
  const { mock, dir, config } = await setup(t)
  const result = await createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true })
  assert.equal(result.ok, true)
  assert.equal(result.reused, false)
  assert.equal(result.verified, true)
  assert.equal(result.draftId, 'draft_media_1')
  assert.equal(result.state.status, 'draft_ready')
  assert.equal(result.state.draftVerified, true)
  assert.equal(result.imageUrls.length, 1)
  assert.ok(result.imageUrls[0].startsWith(mock.url + '/img/'))
  assert.equal(mock.state.drafts.size, 1)
  assert.equal(mock.state.uploads.filter((u) => u.kind === 'cover').length, 1)
  assert.equal(mock.state.uploads.filter((u) => u.kind === 'body').length, 1)

  const draft = mock.state.drafts.get('draft_media_1').news_item[0]
  assert.equal(draft.title, '测试文章标题')
  assert.equal(draft.author, '林正')
  assert.equal(draft.thumb_media_id, 'cover_media_1')
  assert.ok(draft.content.includes(result.imageUrls[0]))
  assert.ok(draft.content.includes('<img '))
  assert.equal(draft.content.includes('发布时请在此处上传'), false)
  assert.ok(draft.content.includes('第一段正文'))

  // Never calls publish/freepublish endpoints
  const paths = mock.state.requests.map((r) => r.path)
  assert.equal(paths.some((p) => p.includes('freepublish') || p.includes('publish')), false)
  assert.ok(paths.includes('/cgi-bin/draft/add'))
  assert.ok(paths.includes('/cgi-bin/draft/get'))

  const stored = loadState().articles['test-article'].platforms.wechat
  assert.equal(stored.status, 'draft_ready')
  assert.equal(stored.draftId, 'draft_media_1')
  assert.equal(stored.draftVerified, true)
})

test('same content reuses existing draft without uploads; force and changed content create new draft', async (t) => {
  const { mock, dir, config } = await setup(t)
  const first = await createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true })
  const uploadsAfterFirst = mock.state.uploads.length
  const addCallsAfterFirst = mock.state.requests.filter((r) => r.path === '/cgi-bin/draft/add').length

  const second = await createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true })
  assert.equal(second.reused, true)
  assert.equal(second.draftId, first.draftId)
  assert.equal(second.verified, true)
  assert.equal(mock.state.uploads.length, uploadsAfterFirst)
  assert.equal(mock.state.requests.filter((r) => r.path === '/cgi-bin/draft/add').length, addCallsAfterFirst)

  const forced = await createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true, force: true })
  assert.equal(forced.reused, false)
  assert.notEqual(forced.draftId, first.draftId)
  assert.equal(mock.state.drafts.size, 2)

  appendFileSync(join(dir, 'article.md'), '\n新增一段内容，触发新草稿。\n')
  const changed = await createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true })
  assert.equal(changed.reused, false)
  assert.notEqual(changed.draftId, forced.draftId)
  assert.equal(mock.state.drafts.size, 3)
})

test('draft/get mismatch marks ledger failed and reports verification detail', async (t) => {
  const { mock, dir, config } = await setup(t)
  mock.setScenario({ tamperGetTitle: true })
  await assert.rejects(
    () => createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true }),
    (error) => {
      assert.equal(error instanceof WechatDraftError, true)
      assert.equal(error.code, 'draft-verify-failed')
      assert.equal(error.draftId, 'draft_media_1')
      assert.ok(error.message.includes('回查校验失败'))
      assert.ok(error.verify && error.verify.ok === false)
      return true
    }
  )
  const stored = loadState().articles['test-article'].platforms.wechat
  assert.equal(stored.status, 'failed')
  assert.equal(stored.draftVerified, false)
  assert.equal(stored.draftId, 'draft_media_1')
  assert.ok(stored.lastError.includes('title'))
})

test('48001 draft-add and 40164 cover upload produce actionable hints and failed ledger', async (t) => {
  const { mock, dir, config } = await setup(t)
  mock.setScenario({ draftAddError: { errcode: 48001, errmsg: 'api unauthorized' } })
  await assert.rejects(
    () => createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true }),
    (error) => error instanceof WechatDraftError && error.wechatCode === 48001 && error.hint.includes('未获得')
  )
  assert.equal(loadState().articles['test-article'].platforms.wechat.status, 'failed')

  rmSync(stateFile(), { force: true })
  mock.setScenario({ coverError: { errcode: 40164, errmsg: 'invalid ip 1.2.3.4, not in whitelist' } })
  await assert.rejects(
    () => createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true }),
    (error) => error instanceof WechatDraftError && error.wechatCode === 40164 && error.hint.includes('IP 白名单')
  )
})

test('GIF body image is rejected before any upload, leaving no orphan cover', async (t) => {
  const { mock, dir, config } = await setup(t)
  const gif = join(dir, '素材', 'body.gif')
  writeFileSync(gif, Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'))
  const articlePath = join(dir, 'article.md')
  writeFileSync(articlePath, readFileSync(articlePath, 'utf8').replace('素材/body.png', '素材/body.gif'))
  await assert.rejects(
    () => createWechatDraft({ filePath: articlePath, config, confirm: true }),
    (error) => error instanceof WechatDraftError && error.code === 'image-unsupported' && error.hint.includes('GIF')
  )
  assert.equal(mock.state.uploads.length, 0)
  assert.equal(mock.state.requests.filter((r) => r.path === '/cgi-bin/material/add_material').length, 0)
})

test('cover permanent upload sends real PNG bytes as multipart', async (t) => {
  const { mock, dir, config } = await setup(t)
  const result = await createWechatDraft({ filePath: join(dir, 'article.md'), config, confirm: true })
  assert.equal(result.ok, true)
  const coverUpload = mock.state.uploads.find((u) => u.kind === 'cover')
  assert.equal(coverUpload.filename, 'cover.png')
  assert.ok(coverUpload.bytes > PNG_1X1.length)
})
test('resolves credential references through DSH credentials service before env', async () => {
  const mock = await startWechatMock({ appId: 'wx_from_credentials', appSecret: 'credential_secret' })
  try {
    const oldId = process.env.WECHAT_APP_ID
    const oldSecret = process.env.WECHAT_APP_SECRET
    delete process.env.WECHAT_APP_ID
    delete process.env.WECHAT_APP_SECRET
    const ctx = {
      get(name) {
        if (name !== 'credentials') return null
        return {
          async resolve(ref) {
            if (ref === 'WECHAT_APP_ID') return { value: 'wx_from_credentials' }
            if (ref === 'WECHAT_APP_SECRET') return { value: 'credential_secret' }
            return undefined
          },
        }
      },
    }
    const base = loadConfig()
    const config = Object.assign({}, base, {
      wechat: { enabled: true, appIdRef: 'WECHAT_APP_ID', appSecretRef: 'WECHAT_APP_SECRET', apiBase: mock.url, author: '' },
    })
    const status = await wechatCredentialStatus(config, ctx)
    assert.equal(status.configured, true)
    const result = await checkWechatCredentials({ config, ctx })
    assert.equal(result.ok, true)
    assert.equal(result.steps.length, 3)
    assert.equal(JSON.stringify(result).includes('credential_secret'), false)
    process.env.WECHAT_APP_ID = oldId
    process.env.WECHAT_APP_SECRET = oldSecret
  } finally {
    await mock.close()
  }
})
