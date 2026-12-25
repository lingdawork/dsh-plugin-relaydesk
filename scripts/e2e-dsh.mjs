#!/usr/bin/env node
/**
 * RelayDesk v0.3 DSH 端到端验收脚本
 *
 * 复用当前 DSH_HOME（备份/恢复 relaydesk 配置，临时创建独立 profile）
 * 启动真实 web profile + 协议兼容 mock 微信服务，
 * 再用 Playwright 驱动 Chromium 完成：
 *   1. CSDN / B站浏览器辅助草稿生成、复制页字段与剪贴板复制
 *   2. CSDN 预检失败 → 面板重试成功
 *   3. 公众号权限自检 → mock 45009 失败 → 人工确认后重试成功（只建草稿、不发布）
 *   4. B站失败 → 发布记录筛选 → 记录页重试成功
 *   5. 发布台账汇总、CSV 下载与落盘状态校验
 *   6. 自动截取 README 用截图到 docs/assets/relaydesk-v03-*.png
 *
 * 依赖（不随插件生产依赖安装，按环境变量或默认路径自动发现）：
 *   DSH_ROOT              安装 DSH 0.3.x 的目录（含 node_modules/.bin/dsh）
 *   PLAYWRIGHT_MODULE     Playwright 模块目录（含 @playwright/test）
 *   PLAYWRIGHT_CHROMIUM   Chromium 可执行文件路径（可选）
 *   E2E_OUT               截图输出目录（默认 <repo>/docs/assets）
 *
 * 示例：
 *   DSH_ROOT=/home/user/dsh-032 \
 *   PLAYWRIGHT_MODULE=/home/user/lingzhi/node_modules/@playwright/test \
 *   PLAYWRIGHT_CHROMIUM=/opt/vm/preinstall/ms-playwright/chromium-1169/chrome-linux/chrome \
 *   npm run e2e:dsh
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startWechatMock } from '../test/wechat-mock-server.mjs'

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const OUT = process.env.E2E_OUT || path.join(REPO, 'docs', 'assets')
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'relaydesk-e2e-'))
// 复用已初始化的 DSH_HOME（含凭证/工作区设置），只临时创建独立 profile，
// 并在 finally 中完整备份/恢复 $DSH_HOME/relaydesk，避免污染用户配置。
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const PROFILE = `relaydesk-e2e-${process.pid}`
const WORKSPACE = path.join(WORK, 'workspace')
const DSH_LOG = path.join(WORK, 'dsh.log')
const RELAYDESK_HOME = path.join(DSH_HOME, 'relaydesk')
const BACKUP_DIR = path.join(WORK, 'relaydesk-backup')

function findDshRoot() {
  const candidates = [process.env.DSH_ROOT, '/home/user/dsh-032', '/home/user/lingwu-src', '/home/user/dsh-030'].filter(Boolean)
  for (const dir of candidates) {
    const bin = path.join(dir, 'node_modules', '.bin', 'dsh')
    const pkg = path.join(dir, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
    if (fs.existsSync(bin) && fs.existsSync(pkg)) return dir
  }
  throw new Error('找不到 DSH 0.3.x：请设置 DSH_ROOT 指向含 node_modules/.bin/dsh 的目录')
}

function loadPlaywright() {
  const require = createRequire(import.meta.url)
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    '/home/user/lingzhi/node_modules/@playwright/test',
    'playwright',
    '@playwright/test',
  ].filter(Boolean)
  for (const mod of candidates) {
    try {
      return require(mod)
    } catch {
      /* try next */
    }
  }
  throw new Error('找不到 Playwright：请设置 PLAYWRIGHT_MODULE 指向 @playwright/test 目录，或全局安装 playwright')
}

function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM) return process.env.PLAYWRIGHT_CHROMIUM
  const bases = ['/opt/vm/preinstall/ms-playwright', path.join(os.homedir(), '.cache', 'ms-playwright')]
  for (const base of bases) {
    if (!fs.existsSync(base)) continue
    for (const name of fs.readdirSync(base).filter((n) => n.startsWith('chromium-')).sort().reverse()) {
      const bin = path.join(base, name, 'chrome-linux', 'chrome')
      if (fs.existsSync(bin)) return bin
    }
  }
  return undefined
}

function writeFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
}

function writeArticle() {
  writeFile(path.join(WORKSPACE, 'article.md'), `---
title: "RelayDesk v0.3：一稿多平台，失败可重试"
slug: "relaydesk-v03-e2e"
brand: "linzheng-shenyan"
author: "林正"
summary: "一份 Markdown 源稿生成公众号、CSDN、B站发布材料，支持浏览器辅助草稿、发布台账与失败重试。"
date: "2026-12-25"
cover: "素材/cover.png"
cover_16x9: "素材/cover.png"
tags: ["DeepSeek Harness", "RelayDesk", "内容发布"]
platforms:
  wechat:
    title: "RelayDesk v0.3：一稿多平台，失败可重试"
    digest: "一份 Markdown 源稿生成公众号、CSDN、B站发布材料，支持浏览器辅助草稿、发布台账与失败重试。"
    cover: "素材/cover.png"
    author_display: "林正"
  csdn:
    title: "RelayDesk v0.3：浏览器辅助草稿、台账与失败重试"
    summary: "从公众号草稿 API 扩展到 CSDN / B站浏览器辅助草稿，并补齐尝试历史、失败原因与重试闭环。"
    tags: ["DeepSeek Harness", "RelayDesk", "开源", "内容发布"]
    category: "开发工具"
    cover: "素材/cover.png"
  bilibili:
    title: "RelayDesk v0.3 演示：一稿多平台，失败可重试"
    desc: "演示一份 Markdown 源稿如何生成公众号、CSDN 与 B站发布材料，以及浏览器辅助草稿和失败重试流程。"
    tags: ["DeepSeek Harness", "RelayDesk", "开源", "效率工具"]
    cover: "素材/cover.png"
    partition: "科技 / 计算机技术"
---

一份 Markdown 源稿，同时生成公众号内联 HTML、CSDN 长文与 B站发布文案。

## v0.3 验收要点

- CSDN 与 B站生成浏览器辅助草稿，逐项复制到官方编辑器
- 发布台账记录尝试次数、最近错误与可重试标记
- 失败任务可以重试，公众号重试仍需人工确认
- 全流程不读取 Cookie，不自动发布

\`\`\`bash
relaydesk browser-draft article.md --platform csdn
relaydesk retry article.md --platform wechat --confirm
\`\`\`

【图1｜上传 \`素材/body.png\`】

林正｜林正深研
`)
  const cover = path.join(REPO, 'docs', 'assets', 'relaydesk-v02-draft.png')
  const body = path.join(REPO, 'docs', 'assets', 'relaydesk-v02-settings.png')
  assert.ok(fs.existsSync(cover) && fs.existsSync(body), '缺少 E2E 稿件素材（docs/assets/relaydesk-v02-*.png）')
  fs.mkdirSync(path.join(WORKSPACE, '素材'), { recursive: true })
  fs.copyFileSync(cover, path.join(WORKSPACE, '素材', 'cover.png'))
  fs.copyFileSync(body, path.join(WORKSPACE, '素材', 'body.png'))
}

function setupProfile() {
  if (!fs.existsSync(DSH_HOME)) throw new Error(`DSH_HOME 不存在：${DSH_HOME}；请先启动过一次 DSH 或设置 DSH_HOME`)
  const profileDir = path.join(DSH_HOME, 'profiles', PROFILE)
  const modDir = path.join(profileDir, 'node_modules')
  fs.mkdirSync(modDir, { recursive: true })
  fs.symlinkSync(REPO, path.join(modDir, 'dsh-plugin-relaydesk'), 'dir')
  writeFile(path.join(profileDir, 'package.json'), JSON.stringify({
    name: 'dsh-profile-relaydesk-e2e',
    private: true,
    dependencies: { 'dsh-plugin-relaydesk': `link:${REPO}` },
    dsh: {
      profile: {
        bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-plugin-relaydesk'],
      },
    },
  }, null, 2))
  writeFile(path.join(profileDir, 'cordis.yml'), '# relaydesk e2e profile root\n[]\n')
  writeFile(path.join(profileDir, 'cordis.patch.yml'), `- id: ui-settings-general
  name: "@deepseek-ai/dsh-client-ui-settings-general"
  config:
    welcomeNoticeVersion: 2026-09-28.1
`)
}

function backupRelaydesk() {
  fs.rmSync(BACKUP_DIR, { recursive: true, force: true })
  if (fs.existsSync(RELAYDESK_HOME)) fs.cpSync(RELAYDESK_HOME, BACKUP_DIR, { recursive: true })
}

function restoreRelaydesk() {
  fs.rmSync(RELAYDESK_HOME, { recursive: true, force: true })
  if (fs.existsSync(BACKUP_DIR)) fs.cpSync(BACKUP_DIR, RELAYDESK_HOME, { recursive: true })
}

function cleanupProfile() {
  fs.rmSync(path.join(DSH_HOME, 'profiles', PROFILE), { recursive: true, force: true })
}

function startDsh(dshRoot) {
  const child = spawn(path.join(dshRoot, 'node_modules', '.bin', 'dsh'), ['--profile', PROFILE, '--no-open', '--port', '0'], {
    cwd: dshRoot,
    env: {
      ...process.env,
      DSH_HOME,
      WECHAT_APP_ID: 'wx_test_appid',
      WECHAT_APP_SECRET: 'test_secret',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  const append = (chunk) => {
    output += chunk.toString()
    writeFile(DSH_LOG, output)
  }
  child.stdout.on('data', append)
  child.stderr.on('data', append)

  return new Promise((resolve, reject) => {
    const started = Date.now()
    const timer = setInterval(() => {
      const match = output.match(/dsh web: (http\S+)/)
      if (match) {
        clearInterval(timer)
        resolve({ child, url: match[1] })
      } else if (Date.now() - started > 120_000) {
        clearInterval(timer)
        reject(new Error(`DSH 启动超时（120s），日志见 ${DSH_LOG}`))
      } else if (child.exitCode !== null) {
        clearInterval(timer)
        reject(new Error(`DSH 提前退出（code ${child.exitCode}），日志见 ${DSH_LOG}`))
      }
    }, 250)
  })
}

async function run() {
  const dshRoot = findDshRoot()
  const { chromium } = loadPlaywright()
  fs.mkdirSync(OUT, { recursive: true })

  const mock = await startWechatMock({ appId: 'wx_test_appid', appSecret: 'test_secret' })
  writeArticle()
  backupRelaydesk()
  setupProfile()
  fs.rmSync(RELAYDESK_HOME, { recursive: true, force: true })
  writeFile(path.join(RELAYDESK_HOME, 'config.json'), JSON.stringify({
    version: 1,
    roots: [WORKSPACE],
    defaultBrand: 'linzheng-shenyan',
    brands: {},
    theme: 'brand-ink',
    wechat: {
      enabled: true,
      appIdRef: 'WECHAT_APP_ID',
      appSecretRef: 'WECHAT_APP_SECRET',
      apiBase: mock.url,
      author: '林正',
    },
  }, null, 2))

  let dsh = null
  let browser = null
  let failed = false
  try {
    dsh = await startDsh(dshRoot)
    const launchOpts = { headless: true, args: ['--no-sandbox'] }
    const executablePath = findChromium()
    if (executablePath) launchOpts.executablePath = executablePath
    browser = await chromium.launch(launchOpts)
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
    const page = await context.newPage()
    const consoleErrors = []
    const pageErrors = []
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
    page.on('pageerror', (err) => pageErrors.push(String(err)))
    page.on('dialog', async (dialog) => { await dialog.accept() })

    const waitText = async (text, timeout = 12000) => {
      await page.waitForFunction((t) => document.body.innerText.includes(t), text, { timeout })
      await page.waitForTimeout(150)
    }
    const mockControl = async (pathname, body) => {
      const res = await fetch(mock.url + pathname, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
      assert.equal(res.status, 200, `mock ${pathname} failed`)
    }
    const mockState = async () => (await fetch(mock.url + '/__control/state')).json()
    const bodyText = () => page.locator('body').innerText()
    const setCoverBroken = (broken) => {
      const cover = path.join(WORKSPACE, '素材', 'cover.png')
      const bak = path.join(WORKSPACE, '素材', 'cover.png.bak')
      if (broken) fs.renameSync(cover, bak)
      else fs.renameSync(bak, cover)
    }

    const cover = path.join(WORKSPACE, '素材', 'cover.png')
    const coverBak = path.join(WORKSPACE, '素材', 'cover.png.bak')
    if (fs.existsSync(coverBak) && !fs.existsSync(cover)) fs.renameSync(coverBak, cover)

    // 1. open panel
    await page.goto(dsh.url, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(4500)
    await page.getByRole('button', { name: /发布台/ }).first().click()
    await page.getByText('发布台 RelayDesk').waitFor({ timeout: 12000 })
    await page.waitForTimeout(1200)
    await waitText('RelayDesk v0.3：一稿多平台，失败可重试')

    // 2. CSDN browser draft + clipboard copy
    await page.locator('.rld-tabs').getByRole('button', { name: 'CSDN', exact: true }).click()
    await waitText('CSDN 浏览器辅助草稿（不自动发布）')
    const [csdnPage] = await Promise.all([
      context.waitForEvent('page', { timeout: 15000 }),
      page.getByRole('button', { name: /准备并打开草稿页/ }).click(),
    ])
    await csdnPage.waitForLoadState('domcontentloaded')
    await csdnPage.waitForTimeout(800)
    const csdnText = await csdnPage.locator('body').innerText()
    assert.ok(csdnText.includes('RelayDesk v0.3：浏览器辅助草稿、台账与失败重试'))
    assert.ok(csdnText.includes('打开 CSDN Markdown 编辑器'))
    assert.ok(csdnText.includes('browser-csdn-'))
    await csdnPage.screenshot({ path: path.join(OUT, 'relaydesk-v03-csdn-page.png'), fullPage: true })
    let copied = ''
    try {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(dsh.url).origin })
      await csdnPage.locator('button[data-copy="csdn-title"]').click()
      copied = await csdnPage.evaluate(() => navigator.clipboard.readText())
    } catch {
      /* headless 环境剪贴板权限可能不可用，不阻塞主流程 */
    }
    if (copied) assert.equal(copied, 'RelayDesk v0.3：浏览器辅助草稿、台账与失败重试')
    await csdnPage.close()
    await page.waitForTimeout(800)
    await waitText('草稿 ID：browser-csdn-')
    await page.screenshot({ path: path.join(OUT, 'relaydesk-v03-csdn-panel.png') })

    // 3. Bilibili browser draft page
    await page.locator('.rld-tabs').getByRole('button', { name: 'B站', exact: true }).click()
    await waitText('B站 浏览器辅助草稿（不自动发布）')
    const [biliPage] = await Promise.all([
      context.waitForEvent('page', { timeout: 15000 }),
      page.getByRole('button', { name: /准备并打开草稿页/ }).click(),
    ])
    await biliPage.waitForLoadState('domcontentloaded')
    await biliPage.waitForTimeout(800)
    const biliText = await biliPage.locator('body').innerText()
    assert.ok(biliText.includes('B站 · RelayDesk v0.3 演示：一稿多平台，失败可重试'))
    assert.ok(biliText.includes('打开 B站投稿页'))
    for (const field of ['标题候选', '简介', '标签', '置顶评论', '动态文案', '上传清单']) {
      assert.ok(biliText.includes(field), `B站 草稿页缺少字段：${field}`)
    }
    await biliPage.screenshot({ path: path.join(OUT, 'relaydesk-v03-bilibili-page.png'), fullPage: true })
    await biliPage.close()
    await page.waitForTimeout(800)

    // 4. CSDN preflight failure + panel retry
    await page.locator('.rld-tabs').getByRole('button', { name: 'CSDN', exact: true }).click()
    await page.waitForTimeout(500)
    setCoverBroken(true)
    await page.getByRole('button', { name: '重新生成草稿页' }).click()
    await waitText('准备失败')
    await waitText('最近一次失败')
    const failText = await bodyText()
    assert.ok(failText.includes('封面'))
    assert.ok(failText.includes('重试准备草稿'))
    assert.ok(!failText.includes('浏览器辅助草稿已准备：'), '失败后不应残留上一次成功提示')
    await page.screenshot({ path: path.join(OUT, 'relaydesk-v03-csdn-failed.png') })
    setCoverBroken(false)
    const [retryPage] = await Promise.all([
      context.waitForEvent('page', { timeout: 15000 }),
      page.getByRole('button', { name: '重试准备草稿' }).click(),
    ])
    await retryPage.waitForLoadState('domcontentloaded')
    await retryPage.waitForTimeout(500)
    await retryPage.close()
    await page.waitForTimeout(1200)
    assert.ok(!(await bodyText()).includes('准备失败'))
    await waitText('已准备')

    // 5. WeChat self-check -> 45009 failure -> confirm retry -> verified
    await page.locator('.rld-tabs').getByRole('button', { name: '公众号', exact: true }).click()
    await page.waitForTimeout(600)
    assert.ok(!(await bodyText()).includes('未配置\n先在'))
    await page.getByRole('button', { name: '权限自检' }).click()
    await waitText('stable_token 获取')
    assert.ok((await bodyText()).includes('通过'))
    await mockControl('/__control/scenario', { draftAddError: { errcode: 45009, errmsg: 'reach max api daily quota limit' } })
    await page.getByRole('button', { name: '生成公众号草稿' }).click()
    await waitText('确认在公众号后台创建草稿？')
    await page.getByRole('button', { name: '确认创建草稿' }).click()
    await waitText('最近一次失败')
    await waitText('重试创建草稿')
    const wxFailText = await bodyText()
    assert.ok(wxFailText.includes('45009') || wxFailText.includes('今日') || wxFailText.includes('次数'))
    assert.ok(!wxFailText.includes('公众号接口权限自检通过'), '失败后不应残留自检成功提示')
    await page.screenshot({ path: path.join(OUT, 'relaydesk-v03-wechat-failed.png') })
    await mockControl('/__control/scenario', {})
    await page.getByRole('button', { name: '重试创建草稿' }).click()
    await waitText('确认重试创建公众号草稿？')
    await page.getByRole('button', { name: '确认重试' }).click()
    await waitText('草稿已创建并回查通过')
    const wxOkText = await bodyText()
    assert.ok(wxOkText.includes('draft_media_1'))
    assert.ok(wxOkText.includes('回查校验：通过'))
    await page.waitForTimeout(800)
    await page.screenshot({ path: path.join(OUT, 'relaydesk-v03-wechat-retry-ok.png') })

    const mockAfterWechat = await mockState()
    assert.equal(mockAfterWechat.drafts.length, 1, '重试成功后应只有一篇草稿')
    const mockPaths = mockAfterWechat.requests.map((r) => r.path)
    assert.equal(mockPaths.some((p) => p.includes('publish')), false, '不得调用发布接口')
    assert.equal(mockPaths.filter((p) => p.endsWith('/draft/add')).length, 2, 'draft/add 应调用两次（失败 + 重试）')

    // 6. Bilibili failure -> records page filter -> record retry -> CSV
    await page.locator('.rld-tabs').getByRole('button', { name: 'B站', exact: true }).click()
    await page.waitForTimeout(500)
    setCoverBroken(true)
    await page.getByRole('button', { name: '重新生成草稿页' }).click()
    await waitText('准备失败')
    setCoverBroken(false)
    await page.locator('.rld-tabs').getByRole('button', { name: '发布记录' }).click()
    await waitText('发布台账')
    await page.waitForTimeout(800)
    assert.ok((await bodyText()).includes('文章 1 · 已发布 0 · 草稿 2 · 失败 1'))
    await page.getByRole('button', { name: '失败', exact: true }).click()
    await page.waitForTimeout(400)
    const failRec = await bodyText()
    assert.ok(failRec.includes('B站') && failRec.includes('重试'))
    await page.screenshot({ path: path.join(OUT, 'relaydesk-v03-records-failed.png') })
    const [recRetryPopup] = await Promise.all([
      context.waitForEvent('page', { timeout: 15000 }),
      page.getByRole('button', { name: '重试', exact: true }).last().click(),
    ])
    await recRetryPopup.waitForLoadState('domcontentloaded')
    await recRetryPopup.waitForTimeout(400)
    await recRetryPopup.close()
    await page.waitForTimeout(1600)
    assert.ok((await bodyText()).includes('文章 1 · 已发布 0 · 草稿 3 · 失败 0'))
    await page.getByRole('button', { name: '全部', exact: true }).click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(OUT, 'relaydesk-v03-records.png') })

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.getByRole('link', { name: '导出 CSV' }).click(),
    ])
    const csvPath = await download.path()
    const csv = fs.readFileSync(csvPath, 'utf8')
    assert.equal(csv.charCodeAt(0), 0xfeff, 'CSV 应以 BOM 开头')
    assert.ok(csv.includes('RelayDesk v0.3：一稿多平台，失败可重试'))
    assert.ok(csv.includes('browser-csdn-') && csv.includes('browser-bilibili-') && csv.includes('draft_media_1'))
    assert.ok(csv.includes('尝试次数'))

    const state = JSON.parse(fs.readFileSync(path.join(RELAYDESK_HOME, 'state.json'), 'utf8'))
    const rec = Object.values(state.articles || state)[0]
    const platforms = rec.platforms || rec
    assert.equal(platforms.csdn.status, 'draft_ready')
    assert.equal(platforms.bilibili.status, 'draft_ready')
    assert.equal(platforms.wechat.status, 'draft_ready')
    assert.equal(platforms.wechat.draftId, 'draft_media_1')
    assert.equal(platforms.csdn.attemptCount, 3) // 首次准备 + 预检失败 + 重试
    assert.equal(platforms.wechat.attemptCount, 2) // 失败 + 重试
    assert.equal(platforms.bilibili.attemptCount, 3) // 首次准备 + 失败 + 记录页重试

    const unexpected = consoleErrors.filter((text) => !/Failed to load resource: the server responded with a status of (422|502)/.test(text))
    assert.equal(unexpected.length, 0, `unexpected console errors: ${unexpected.join(' | ')}`)
    assert.equal(pageErrors.length, 0, `page errors: ${pageErrors.join(' | ')}`)

    // 保存一份结构化报告，便于在验收记录中引用
    writeFile(path.join(WORK, 'report.json'), JSON.stringify({
      ok: true,
      version: JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).version,
      clipboardVerified: Boolean(copied),
      attempts: { csdn: platforms.csdn.attemptCount, bilibili: platforms.bilibili.attemptCount, wechat: platforms.wechat.attemptCount },
      mock: { drafts: mockAfterWechat.drafts.length, draftAddCalls: 2, publishCalls: 0 },
      intentionalHttpErrors: consoleErrors.filter((t) => t.includes('Failed to load resource')),
      pageErrors,
      screenshots: fs.readdirSync(OUT).filter((name) => name.startsWith('relaydesk-v03-') && name.endsWith('.png')).sort(),
    }, null, 2))
    console.log('E2E_OK', JSON.stringify({
      dshRoot,
      out: OUT,
      clipboardVerified: Boolean(copied),
      attempts: { csdn: platforms.csdn.attemptCount, bilibili: platforms.bilibili.attemptCount, wechat: platforms.wechat.attemptCount },
      mockDrafts: mockAfterWechat.drafts.length,
      draftAddCalls: mockPaths.filter((p) => p.endsWith('/draft/add')).length,
      publishCalls: 0,
      intentionalHttpErrors: consoleErrors.filter((t) => t.includes('Failed to load resource')),
    }))
  } catch (error) {
    failed = true
    throw error
  } finally {
    try { if (browser) await browser.close() } catch { /* ignore */ }
    try { if (dsh && dsh.child.exitCode === null) dsh.child.kill('SIGTERM') } catch { /* ignore */ }
    try { await mock.close() } catch { /* ignore */ }
    try { restoreRelaydesk() } catch (error) { console.error('恢复 relaydesk 配置失败:', error) }
    try { cleanupProfile() } catch { /* ignore */ }
    if (!process.env.E2E_KEEP) fs.rmSync(WORK, { recursive: true, force: true })
    else console.log('E2E temp kept:', WORK)
  }
  if (failed) process.exitCode = 1
}

run().catch((error) => {
  console.error('E2E_FAIL', error && error.stack ? error.stack : error)
  process.exit(1)
})
