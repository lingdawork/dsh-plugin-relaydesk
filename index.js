/**
 * dsh-plugin-relaydesk — Host half.
 *
 * v0.1: local-only publishing desk (Markdown -> WeChat inline HTML / CSDN / Bilibili / ZIP).
 * v0.2: optional WeChat Official Account draft API (credentials via refs; draft only, never publish).
 */

import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { rejectUntrusted } from './lib/admission.js'
import { loadConfig, saveConfig, listBrands, dataDir, exportsDir, normalizeWechatConfig } from './src/config.js'
import { listArticles, resolveArticleInput, parseArticle } from './src/parser.js'
import { buildArticle, exportPackage, writeBuildDocuments } from './src/build.js'
import { platformStates, updatePlatformState, markGenerated, listRecords, ledgerSummary, ledgerCsv, appendRun, ensureParent } from './src/store.js'
import { registerAgentTools, createAgentToolDefinitions } from './src/agent-tools.js'
import { checkWechatCredentials, createWechatDraft, wechatCredentialStatus, WechatDraftError } from './src/wechat.js'
import { prepareBrowserDraft, renderBrowserDraftPage, BrowserDraftError } from './src/browser-draft.js'
import { retryPlatform, RetryError } from './src/retry.js'
import { getExtensionSnapshot, runHook } from './src/extensions.js'

const API_PREFIX = '/dsh-relaydesk/api'
const MAX_BODY_BYTES = 2 * 1024 * 1024
const VALID_STATUS = new Set(['idle', 'generated', 'copied', 'draft_ready', 'published', 'failed'])

const PLUGIN_VERSION = (() => {
  try {
    return String(createRequire(import.meta.url)('./package.json').version || '0.0.0')
  } catch {
    return '0.0.0'
  }
})()

export const inject = ['webServer']

function service(ctx, name) {
  try {
    if (typeof ctx.get === 'function') return ctx.get(name) ?? null
    return ctx[name] ?? null
  } catch {
    return null
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function escapeHtmlText(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function sendHtml(res, status, html) {
  res.statusCode = status
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(html)
}

function simpleHtml(title, message) {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtmlText(title)}</title><style>body{margin:0;padding:40px 18px;background:#ECEAE2;color:#111418;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}.box{max-width:640px;margin:0 auto;background:#fff;border:1px solid #D7D2C4;border-radius:10px;padding:22px 24px}h1{margin:0 0 8px;font-size:17px;color:#0F4C5C}p{margin:0;color:#4D545C;font-size:13px;line-height:1.75}</style></head><body><div class="box"><h1>${escapeHtmlText(title)}</h1><p>${escapeHtmlText(message)}</p></div></body></html>`
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let size = 0
    const chunks = []
    let failed = false
    req.on('data', (chunk) => {
      if (failed) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        failed = true
        resolve(null)
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (failed) return
      if (chunks.length === 0) return resolve({})
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(parsed && typeof parsed === 'object' ? parsed : null)
      } catch {
        resolve(null)
      }
    })
    req.on('error', () => resolve(null))
  })
}

function articleBrief(article) {
  return {
    id: article.id,
    path: article.path,
    relativePath: article.relativePath,
    title: article.title,
    slug: article.slug,
    summary: article.summary,
    author: article.author,
    brandId: article.brandId,
    legacy: article.legacy,
    images: article.images,
    platforms: article.platforms,
    files: null,
  }
}

function previewPayload(build, platform = 'wechat') {
  const p = ['wechat', 'csdn', 'bilibili'].includes(platform) ? platform : 'wechat'
  const article = articleBrief(build.article)
  article.brand = {
    id: build.brand.id,
    name: build.brand.name,
    signature: build.brand.signature,
    colors: build.brand.colors,
  }
  article.files = build.names
  let previewHtml = ''
  let previewText = ''
  if (p === 'wechat') previewHtml = build.previewHtml
  else if (p === 'csdn') previewText = build.docs[build.names.csdnMd]
  else previewText = build.docs[build.names.bilibiliMd]
  return {
    ok: true,
    platform: p,
    generatedAt: build.generatedAt,
    article,
    stats: build.stats,
    checks: build.checks,
    previewHtml,
    previewText,
    files: build.names,
    state: platformStates(build.article),
  }
}

function publicConfig(config) {
  const wc = normalizeWechatConfig(config.wechat)
  return {
    roots: config.roots || [],
    defaultBrand: config.defaultBrand || 'linzheng-shenyan',
    brands: listBrands(config).map((brand) => ({
      id: brand.id,
      name: brand.name,
      author: brand.author,
      signature: brand.signature,
      colors: brand.colors,
      bannedWordsCount: (brand.bannedWords || []).length,
    })),
    wechat: {
      enabled: wc.enabled === true,
      appIdRef: wc.appIdRef,
      appSecretRef: wc.appSecretRef,
      apiBase: wc.apiBase,
      author: wc.author,
    },
    dataDir: dataDir(),
    exportsDir: exportsDir(),
    version: PLUGIN_VERSION,
  }
}

function resolveRequestedArticle(config, input) {
  const filePath = resolveArticleInput(input, config)
  if (!filePath) return { error: '未找到稿件，请确认路径在已配置的稿件目录内（.md）' }
  try {
    return { filePath }
  } catch (error) {
    return { error: String(error?.message || error) }
  }
}

function handleBrowserDraftPage(req, res, url) {
  const config = loadConfig()
  const q = url.searchParams
  const resolved = resolveRequestedArticle(config, q.get('article') || '')
  if (resolved.error) {
    sendHtml(res, 404, simpleHtml('未找到稿件', resolved.error))
    return
  }
  try {
    const html = renderBrowserDraftPage({ filePath: resolved.filePath, config, platform: q.get('platform') || '' })
    sendHtml(res, 200, html)
  } catch (error) {
    if (error instanceof BrowserDraftError) {
      sendHtml(res, error.status || 422, simpleHtml('无法生成浏览器辅助草稿', `${error.message}${error.hint ? `。${error.hint}` : ''}`))
      return
    }
    sendHtml(res, 500, simpleHtml('生成浏览器辅助草稿失败', String(error?.message || error)))
  }
}

function handleLedgerCsv(req, res) {
  try {
    const csv = ledgerCsv()
    res.statusCode = 200
    res.setHeader('content-type', 'text/csv; charset=utf-8')
    res.setHeader('content-disposition', "attachment; filename*=UTF-8''relaydesk-ledger.csv")
    res.setHeader('cache-control', 'no-store')
    res.end(csv)
  } catch (error) {
    sendJson(res, 500, { ok: false, error: 'ledger-export-failed', detail: String(error?.message || error) })
  }
}

async function handleGet(ctx, req, res, url) {
  const config = loadConfig()
  const q = url.searchParams
  if (q.get('articles') === '1' || q.get('articles') === 'true') {
    const articles = listArticles(config.roots, { config })
    sendJson(res, 200, { ok: true, articles, roots: config.roots, version: PLUGIN_VERSION })
    return
  }
  if (q.get('records') === '1') {
    sendJson(res, 200, { ok: true, records: listRecords(), summary: ledgerSummary(), version: PLUGIN_VERSION })
    return
  }
  if (q.get('config') === '1') {
    const wechat = await wechatCredentialStatus(config, ctx)
    sendJson(res, 200, { ok: true, config: publicConfig(config), wechat, version: PLUGIN_VERSION })
    return
  }
  if (q.get('extensions') === '1') {
    sendJson(res, 200, { ok: true, ...getExtensionSnapshot(), version: PLUGIN_VERSION })
    return
  }
  if (q.get('wechat') === '1') {
    sendJson(res, 200, { ok: true, wechat: await wechatCredentialStatus(config, ctx), version: PLUGIN_VERSION })
    return
  }
  const articleInput = q.get('article')
  if (!articleInput) {
    sendJson(res, 400, { ok: false, error: 'missing-query', hint: '使用 articles=1、records=1、config=1 或 article=<id>' })
    return
  }
  const resolved = resolveRequestedArticle(config, articleInput)
  if (resolved.error) {
    sendJson(res, 404, { ok: false, error: 'article-not-found', detail: resolved.error })
    return
  }
  try {
    const build = buildArticle({ filePath: resolved.filePath, config })
    const platform = q.get('platform') || 'wechat'
    await runHook('build:after', { article: build.article, build, config, platform, source: 'preview' }, { ctx })
    sendJson(res, 200, previewPayload(build, platform))
  } catch (error) {
    sendJson(res, 500, { ok: false, error: 'build-failed', detail: String(error?.message || error) })
  }
}

async function handlePost(ctx, req, res, url) {
  const body = await readJsonBody(req)
  if (body === null) {
    sendJson(res, 400, { ok: false, error: 'body-invalid' })
    return
  }
  const config = loadConfig()
  const action = url.pathname.slice(API_PREFIX.length).replace(/^\/+/, '').replace(/\/+$/, '') || ''

  if (action === 'config') {
    const hasRoots = Array.isArray(body.roots)
    const hasWechat = body.wechat && typeof body.wechat === 'object'
    if (!hasRoots && !hasWechat) {
      sendJson(res, 400, { ok: false, error: 'config-invalid', hint: '请提供 roots 目录数组或 wechat 配置对象' })
      return
    }
    const next = Object.assign({}, config)
    if (hasRoots) {
      const roots = []
      for (const item of body.roots) {
        const dir = String(item || '').trim()
        if (!dir) continue
        if (!existsSync(dir) || !statSync(dir).isDirectory()) {
          sendJson(res, 400, { ok: false, error: 'root-not-found', detail: dir })
          return
        }
        roots.push(dir)
      }
      next.roots = [...new Set(roots)]
    }
    if (typeof body.defaultBrand === 'string' && body.defaultBrand.trim()) next.defaultBrand = body.defaultBrand.trim()
    if (hasWechat) {
      next.wechat = normalizeWechatConfig(Object.assign({}, config.wechat || {}, body.wechat))
    }
    saveConfig(next)
    sendJson(res, 200, {
      ok: true,
      config: publicConfig(next),
      wechat: await wechatCredentialStatus(next, ctx),
    })
    return
  }

  if (action === 'wechat/check') {
    try {
      const result = await checkWechatCredentials({ config, ctx })
      sendJson(res, 200, result)
    } catch (error) {
      sendJson(res, 500, { ok: false, error: 'wechat-check-failed', detail: String(error?.message || error) })
    }
    return
  }

  const resolved = resolveRequestedArticle(config, body.article)
  if (resolved.error) {
    sendJson(res, 404, { ok: false, error: 'article-not-found', detail: resolved.error })
    return
  }

  if (action === 'browser-draft') {
    let articleForState = null
    try {
      articleForState = parseArticle(resolved.filePath, { config })
    } catch {
      articleForState = null
    }
    try {
      const result = prepareBrowserDraft({ filePath: resolved.filePath, config, platform: body.platform })
      sendJson(res, 200, Object.assign({}, result, { state: articleForState ? platformStates(articleForState) : result.state }))
    } catch (error) {
      if (error instanceof BrowserDraftError) {
        const payload = error.toJSON()
        if (articleForState) payload.state = platformStates(articleForState)
        sendJson(res, error.status || 422, payload)
      } else {
        sendJson(res, 500, { ok: false, error: 'browser-draft-failed', detail: String(error?.message || error) })
      }
    }
    return
  }

  if (action === 'retry') {
    let articleForState = null
    try {
      articleForState = parseArticle(resolved.filePath, { config })
    } catch {
      articleForState = null
    }
    try {
      const result = await retryPlatform({
        filePath: resolved.filePath,
        config,
        ctx,
        platform: body.platform,
        confirm: body.confirm === true,
      })
      sendJson(res, 200, Object.assign({}, result, { state: articleForState ? platformStates(articleForState) : result.state }))
    } catch (error) {
      if (error instanceof RetryError) {
        const payload = error.toJSON()
        if (articleForState) payload.state = platformStates(articleForState)
        sendJson(res, error.status || 400, payload)
        return
      }
      if (error instanceof WechatDraftError) {
        const status = error.code === 'confirmation-required' || error.code === 'credentials-missing' ? 400 : error.code === 'preflight-failed' ? 422 : 502
        const payload = error.toJSON()
        if (articleForState) payload.state = platformStates(articleForState)
        sendJson(res, status, payload)
        return
      }
      if (error instanceof BrowserDraftError) {
        const payload = error.toJSON()
        if (articleForState) payload.state = platformStates(articleForState)
        sendJson(res, error.status || 422, payload)
        return
      }
      sendJson(res, 500, { ok: false, error: 'retry-failed', detail: String(error?.message || error) })
    }
    return
  }

  if (action === 'render') {
    try {
      const build = buildArticle({ filePath: resolved.filePath, config })
      await runHook('build:after', { article: build.article, build, config, platform: body.platform || 'wechat', source: 'render' }, { ctx })
      const outDir = join(exportsDir(), build.article.slug)
      const written = writeBuildDocuments(build, outDir)
      markGenerated(build.article, ['wechat', 'csdn', 'bilibili'], { note: 'local-render' })
      appendRun({ at: new Date().toISOString(), action: 'render', article: build.article.slug, files: actuallyWritten(written) })
      const payload = previewPayload(build, body.platform || 'wechat')
      payload.outputDir = outDir
      payload.writtenFiles = written
      payload.state = platformStates(build.article)
      sendJson(res, 200, payload)
    } catch (error) {
      sendJson(res, 500, { ok: false, error: 'render-failed', detail: String(error?.message || error) })
    }
    return
  }

  if (action === 'export') {
    try {
      const result = exportPackage({ filePath: resolved.filePath, config })
      markGenerated(result.article, ['wechat', 'csdn', 'bilibili'], { note: 'local-export' })
      appendRun({
        at: new Date().toISOString(),
        action: 'export',
        article: result.article.slug,
        zip: result.zipName,
        bytes: result.zipSize,
      })
      sendJson(res, 200, {
        ok: true,
        article: articleBrief(result.article),
        checks: result.checks,
        stats: result.stats,
        zipName: result.zipName,
        zipSize: result.zipSize,
        downloadUrl: `${API_PREFIX}/download?name=${encodeURIComponent(result.zipName)}`,
        outputDir: result.outputDir,
        packageEntries: result.packageEntries,
        state: platformStates(result.article),
      })
    } catch (error) {
      sendJson(res, 500, { ok: false, error: 'export-failed', detail: String(error?.message || error) })
    }
    return
  }

  if (action === 'wechat/draft') {
    let articleForState = null
    try {
      articleForState = parseArticle(resolved.filePath, { config })
    } catch {
      articleForState = null
    }
    try {
      const result = await createWechatDraft({
        filePath: resolved.filePath,
        config,
        ctx,
        confirm: body.confirm === true,
        force: body.force === true,
      })
      sendJson(res, 200, {
        ...result,
        state: platformStates(articleForState || { slug: result.slug }),
      })
    } catch (error) {
      if (error instanceof WechatDraftError) {
        const status =
          error.code === 'confirmation-required' || error.code === 'credentials-missing' ? 400 : error.code === 'preflight-failed' ? 422 : 502
        const payload = error.toJSON()
        if (articleForState) payload.state = platformStates(articleForState)
        sendJson(res, status, payload)
      } else {
        if (articleForState) {
          try {
            updatePlatformState(articleForState, 'wechat', {
              status: 'failed',
              note: String(error?.message || error),
              lastError: String(error?.message || error),
              lastErrorCode: 'wechat-draft-failed',
              retryable: true,
            }, {
              attempt: {
                action: 'wechat-draft',
                ok: false,
                code: 'wechat-draft-failed',
                error: String(error?.message || error),
                retryable: true,
              },
            })
          } catch {
            /* ignore ledger failure */
          }
        }
        sendJson(res, 500, {
          ok: false,
          error: 'wechat-draft-failed',
          detail: String(error?.message || error),
          state: articleForState ? platformStates(articleForState) : undefined,
        })
      }
    }
    return
  }

  if (action === 'copy') {
    const platform = String(body.platform || '').trim()
    if (!['wechat', 'csdn', 'bilibili'].includes(platform)) {
      sendJson(res, 400, { ok: false, error: 'platform-invalid' })
      return
    }
    try {
      const article = parseArticle(resolved.filePath, { config })
      const state = updatePlatformState(article, platform, { status: 'copied', note: 'copied-from-panel' })
      sendJson(res, 200, { ok: true, platform, state })
    } catch (error) {
      sendJson(res, 500, { ok: false, error: 'copy-record-failed', detail: String(error?.message || error) })
    }
    return
  }

  if (action === 'record') {
    const platform = String(body.platform || '').trim()
    const status = String(body.status || '').trim()
    if (!['wechat', 'csdn', 'bilibili'].includes(platform) || !VALID_STATUS.has(status)) {
      sendJson(res, 400, { ok: false, error: 'record-invalid' })
      return
    }
    try {
      const article = parseArticle(resolved.filePath, { config })
      const patch = {
        status,
        url: typeof body.url === 'string' ? body.url.trim() : '',
        note: typeof body.note === 'string' ? body.note.trim() : '',
      }
      if (status === 'published') {
        patch.lastError = ''
        patch.lastErrorCode = ''
        patch.retryable = false
      }
      const state = updatePlatformState(article, platform, patch)
      sendJson(res, 200, { ok: true, platform, state })
    } catch (error) {
      sendJson(res, 500, { ok: false, error: 'record-failed', detail: String(error?.message || error) })
    }
    return
  }

  sendJson(res, 404, { ok: false, error: 'unknown-action', action })
}

function actuallyWritten(paths) {
  return paths.map((p) => basename(p))
}

function handleDownload(req, res, url) {
  const name = url.searchParams.get('name') || ''
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..') || !name.endsWith('.zip')) {
    sendJson(res, 400, { ok: false, error: 'bad-name' })
    return
  }
  const file = join(exportsDir(), basename(name))
  if (!existsSync(file)) {
    sendJson(res, 404, { ok: false, error: 'not-found' })
    return
  }
  try {
    const data = readFileSync(file)
    res.statusCode = 200
    res.setHeader('content-type', 'application/zip')
    res.setHeader('content-length', String(data.length))
    res.setHeader('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(basename(name))}`)
    res.setHeader('cache-control', 'no-store')
    res.end(data)
  } catch (error) {
    sendJson(res, 500, { ok: false, error: 'read-failed', detail: String(error?.message || error) })
  }
}

export async function handleRequest(ctx, req, res) {
  const url = new URL(req.url || '/', 'http://localhost')
  const method = String(req.method || 'GET').toUpperCase()

  if (method === 'GET' && url.pathname === `${API_PREFIX}/download`) {
    handleDownload(req, res, url)
    return
  }
  if (method === 'GET' && url.pathname === `${API_PREFIX}/ledger.csv`) {
    handleLedgerCsv(req, res)
    return
  }
  if (method === 'GET' && url.pathname === `${API_PREFIX}/browser-draft`) {
    handleBrowserDraftPage(req, res, url)
    return
  }
  if (method === 'GET') {
    await handleGet(ctx, req, res, url)
    return
  }
  if (method === 'POST') {
    await handlePost(ctx, req, res, url)
    return
  }
  res.writeHead(405, { allow: 'GET, HEAD, POST', 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ ok: false, error: 'method-not-allowed' }))
}

export function apply(ctx) {
  let connection = null
  const route = {
    kind: 'prefix',
    path: API_PREFIX,
    handler: (req, res) => {
      if (rejectUntrusted(req, res, connection)) return
      return handleRequest(ctx, req, res)
    },
  }
  try {
    ctx.inject(['connection?'], (inner) => {
      connection = inner.connection ?? (typeof inner.get === 'function' ? inner.get('connection') : null)
    })
  } catch {
    /* older hosts have no connection service */
  }
  ctx.effect(() => ctx.webServer.register(route))
  registerAgentTools(ctx)
}

export const __internal = {
  handleRequest,
  previewPayload,
  publicConfig,
  createAgentToolDefinitions,
  PLUGIN_VERSION,
}