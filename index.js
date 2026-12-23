/**
 * dsh-plugin-relaydesk — Host half.
 *
 * v0.1 scope: local-only publishing desk.
 *   - Parse a Markdown source + frontmatter (or legacy Tower release draft)
 *   - Render WeChat inline-style HTML, CSDN Markdown, Bilibili release copy
 *   - Run brand/asset preflight checks
 *   - Export a complete release package ZIP
 *   - Keep a local publish ledger in $DSH_HOME/relaydesk/
 *
 * No third-party account, no network call, no automatic publishing.
 */

import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { rejectUntrusted } from './lib/admission.js'
import { loadConfig, saveConfig, listBrands, dataDir, exportsDir } from './src/config.js'
import { listArticles, resolveArticleInput, parseArticle } from './src/parser.js'
import { buildArticle, exportPackage, writeBuildDocuments } from './src/build.js'
import { platformStates, updatePlatformState, markGenerated, listRecords, appendRun, ensureParent } from './src/store.js'
import { registerAgentTools, createAgentToolDefinitions } from './src/agent-tools.js'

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

async function handleGet(ctx, req, res, url) {
  const config = loadConfig()
  const q = url.searchParams
  if (q.get('articles') === '1' || q.get('articles') === 'true') {
    const articles = listArticles(config.roots, { config })
    sendJson(res, 200, { ok: true, articles, roots: config.roots, version: PLUGIN_VERSION })
    return
  }
  if (q.get('records') === '1') {
    sendJson(res, 200, { ok: true, records: listRecords(), version: PLUGIN_VERSION })
    return
  }
  if (q.get('config') === '1') {
    sendJson(res, 200, { ok: true, config: publicConfig(config), version: PLUGIN_VERSION })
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
    sendJson(res, 200, previewPayload(build, q.get('platform') || 'wechat'))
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
  const action = url.pathname.slice(API_PREFIX.length).replace(/^\/+/, '').split('/')[0] || ''

  if (action === 'config') {
    if (!Array.isArray(body.roots)) {
      sendJson(res, 400, { ok: false, error: 'roots-invalid', hint: 'roots 必须是目录数组' })
      return
    }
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
    const next = Object.assign({}, config, { roots: [...new Set(roots)] })
    if (typeof body.defaultBrand === 'string' && body.defaultBrand.trim()) next.defaultBrand = body.defaultBrand.trim()
    saveConfig(next)
    sendJson(res, 200, { ok: true, config: publicConfig(next) })
    return
  }

  const resolved = resolveRequestedArticle(config, body.article)
  if (resolved.error) {
    sendJson(res, 404, { ok: false, error: 'article-not-found', detail: resolved.error })
    return
  }

  if (action === 'render') {
    try {
      const build = buildArticle({ filePath: resolved.filePath, config })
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
      const state = updatePlatformState(article, platform, {
        status,
        url: typeof body.url === 'string' ? body.url.trim() : '',
        note: typeof body.note === 'string' ? body.note.trim() : '',
      })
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