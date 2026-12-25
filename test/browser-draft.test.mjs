import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeWorkspace } from './helpers.mjs'

process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'relaydesk-browser-'))
process.env.RELAYDESK_DATA_DIR = join(process.env.DSH_HOME, 'relaydesk')

const { saveConfig, loadConfig, stateFile } = await import('../src/config.js')
const { parseArticle } = await import('../src/parser.js')
const { platformStates } = await import('../src/store.js')
const { prepareBrowserDraft, renderBrowserDraftPage, writeBrowserDraftPage, BrowserDraftError } = await import('../src/browser-draft.js')

function setup(overrides = {}) {
  rmSync(stateFile(), { force: true })
  const dir = makeWorkspace(overrides)
  saveConfig(Object.assign(loadConfig(), { roots: [dir], defaultBrand: 'linzheng-shenyan' }))
  return { dir, config: loadConfig(), filePath: join(dir, 'article.md') }
}

test('csdn browser draft: prepares, reuses, renders copy page and records attempts', () => {
  const { filePath, config } = setup()
  const first = prepareBrowserDraft({ filePath, config, platform: 'csdn' })
  assert.equal(first.ok, true)
  assert.equal(first.platform, 'csdn')
  assert.equal(first.title, 'CSDN 测试标题')
  assert.match(first.draftId, /^browser-csdn-[a-f0-9]{8}$/)
  assert.equal(first.editorUrl, 'https://editor.csdn.net/md/')
  assert.ok(first.pageUrl.startsWith('/dsh-relaydesk/api/browser-draft?'))
  assert.equal(first.reused, false)

  const article = parseArticle(filePath, { config })
  let state = platformStates(article).csdn
  assert.equal(state.status, 'draft_ready')
  assert.equal(state.draftMode, 'browser')
  assert.equal(state.browserDraft.id, first.draftId)
  assert.equal(state.attemptCount, 1)
  assert.equal(state.lastAttemptOk, true)
  assert.equal(state.history.length, 1)
  assert.equal(state.history[0].action, 'browser-draft')

  const second = prepareBrowserDraft({ filePath, config, platform: 'csdn' })
  assert.equal(second.reused, true)
  assert.equal(second.draftId, first.draftId)
  state = platformStates(article).csdn
  assert.equal(state.attemptCount, 2)
  assert.equal(state.history.length, 2)

  const html = renderBrowserDraftPage({ filePath, config, platform: 'csdn' })
  assert.ok(html.includes('打开 CSDN Markdown 编辑器'))
  assert.ok(html.includes('https://editor.csdn.net/md/'))
  assert.ok(html.includes('CSDN 测试标题'))
  assert.ok(html.includes('## 二级标题'))
  assert.ok(html.includes('复制'))
  assert.equal(html.includes('<script src='), false)
  assert.ok(html.includes(first.draftId))

  const written = writeBrowserDraftPage({ filePath, config, platform: 'csdn' })
  assert.equal(existsSync(written.filePath), true)
  assert.ok(written.filePath.endsWith('浏览器草稿-csdn.html'))
  assert.ok(readFileSync(written.filePath, 'utf8').includes('CSDN 测试标题'))
})

test('bilibili browser draft: renders title, desc, tags, pinned comment and upload checklist', () => {
  const { filePath, config } = setup()
  const result = prepareBrowserDraft({ filePath, config, platform: 'bilibili' })
  assert.equal(result.platform, 'bilibili')
  assert.equal(result.title, 'B站测试标题')
  assert.equal(result.editorUrl, 'https://member.bilibili.com/platform/upload/video/frame')
  const html = renderBrowserDraftPage({ filePath, config, platform: 'bilibili' })
  assert.ok(html.includes('打开 B站投稿页'))
  assert.ok(html.includes('标题候选'))
  assert.ok(html.includes('置顶评论'))
  assert.ok(html.includes('上传清单'))
  assert.ok(html.includes('bili-dynamic'))
  assert.ok(html.includes('DeepSeek Harness、开源、效率工具'))
})

test('browser draft escapes article content and does not inject scripts', () => {
  const dir = makeWorkspace()
  const raw = readFileSync(join(dir, 'article.md'), 'utf8').replace('第一段正文', '<script>alert(1)</script> 第一段正文')
  writeFileSync(join(dir, 'article.md'), raw, 'utf8')
  rmSync(stateFile(), { force: true })
  saveConfig(Object.assign(loadConfig(), { roots: [dir] }))
  const config = loadConfig()
  const html = renderBrowserDraftPage({ filePath: join(dir, 'article.md'), config, platform: 'csdn' })
  assert.equal(html.includes('<script>alert(1)</script>'), false)
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
})

test('browser draft preflight failure records failed state with retryable attempt', () => {
  const dir = makeWorkspace()
  const raw = readFileSync(join(dir, 'article.md'), 'utf8').replaceAll('素材/cover.png', '素材/missing-cover.png')
  writeFileSync(join(dir, 'article.md'), raw, 'utf8')
  rmSync(stateFile(), { force: true })
  saveConfig(Object.assign(loadConfig(), { roots: [dir] }))
  const config = loadConfig()
  const filePath = join(dir, 'article.md')
  assert.throws(
    () => prepareBrowserDraft({ filePath, config, platform: 'csdn' }),
    (error) => error instanceof BrowserDraftError && error.code === 'preflight-failed' && error.status === 422
  )
  const state = platformStates(parseArticle(filePath, { config })).csdn
  assert.equal(state.status, 'failed')
  assert.equal(state.lastErrorCode, 'preflight-failed')
  assert.equal(state.retryable, true)
  assert.equal(state.attemptCount, 1)
  assert.equal(state.history[0].ok, false)
  assert.match(state.lastError, /封面/)
})

test('browser draft rejects unsupported platform', () => {
  const { filePath, config } = setup()
  assert.throws(
    () => prepareBrowserDraft({ filePath, config, platform: 'wechat' }),
    (error) => error instanceof BrowserDraftError && error.code === 'platform-invalid' && error.status === 400
  )
})
