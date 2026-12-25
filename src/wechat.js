import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { cacheDir, normalizeWechatConfig } from './config.js'
import { buildArticle } from './build.js'
import { resolveAssetPath } from './parser.js'
import { renderWechatHtml } from './markdown.js'
import { platformStates, updatePlatformState, appendRun } from './store.js'

const DEFAULT_API_BASE = 'https://api.weixin.qq.com'
const TOKEN_MARGIN_MS = 5 * 60 * 1000
const REQUEST_TIMEOUT_MS = 20000

const ERROR_HINTS = {
  40164: '当前出口 IP 不在公众号 IP 白名单中：到公众号后台「设置与开发 → 基本配置 → IP 白名单」添加后重试。',
  48001: '当前公众号账号未获得该接口权限（常见于未认证的个人订阅号）。请继续使用手动复制模式。',
  40013: 'AppID 无效：请检查凭证引用是否指向正确的公众号 AppID。',
  40125: 'AppSecret 无效：请检查凭证引用是否指向正确的 AppSecret。',
  41002: '缺少 AppID。',
  41004: '缺少 AppSecret。',
  40001: 'access_token 无效或已失效：请检查 AppSecret 是否正确，或稍后重试。',
  40014: 'access_token 无效：请重新自检后重试。',
  42001: 'access_token 已过期：请重试。',
  40007: '草稿或素材 media_id 不存在，可能已在公众号后台删除。',
  45009: '接口调用次数已达今日上限，请明天再试或手动复制。',
  45002: '正文内容过长，超过公众号草稿限制。',
  45110: '作者名过长：公众号限制最多 16 个字符。',
  40009: '图片过大：请压缩图片后重试。',
  40005: '文件类型不支持：正文图片请使用 JPG/PNG。',
  53404: '公众号账号当前受限，暂时无法调用接口。',
}

export function mapWechatError(code, errmsg = '') {
  const numeric = Number(code) || 0
  return {
    code: numeric,
    errmsg: String(errmsg || ''),
    hint: ERROR_HINTS[numeric] || (numeric ? '公众号接口返回错误，请核对错误码与公众号后台权限设置。' : '无法连接公众号接口，请检查网络或接口地址。'),
  }
}

export class WechatApiError extends Error {
  constructor(message, { code = 0, wechatCode = 0, hint = '', step = '', status = 0, detail = '' } = {}) {
    super(message)
    this.name = 'WechatApiError'
    this.code = code
    this.wechatCode = wechatCode
    this.hint = hint
    this.step = step
    this.status = status
    this.detail = detail
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      wechatCode: this.wechatCode,
      message: this.message,
      hint: this.hint,
      step: this.step,
      detail: this.detail,
    }
  }
}

export class WechatDraftError extends Error {
  constructor(code, message, extra = {}) {
    super(message)
    this.name = 'WechatDraftError'
    this.code = code
    this.hint = extra.hint || ''
    this.wechatCode = extra.wechatCode || 0
    this.step = extra.step || ''
    this.detail = extra.detail || ''
    this.verify = extra.verify || null
    this.draftId = extra.draftId || ''
  }

  toJSON() {
    return {
      ok: false,
      error: this.code,
      detail: this.message,
      hint: this.hint,
      wechatCode: this.wechatCode,
      step: this.step,
      verify: this.verify,
      draftId: this.draftId,
    }
  }
}

async function resolveRef(ctx, ref) {
  const name = String(ref || '').trim()
  if (!name) return ''
  try {
    const service = typeof ctx?.get === 'function' ? ctx.get('credentials') : ctx?.credentials
    if (service && typeof service.resolve === 'function') {
      const hit = await service.resolve(name)
      const value = hit && typeof hit === 'object' ? hit.value : hit
      if (value) return String(value).trim()
    }
  } catch {
    /* fall through to process environment */
  }
  const value = process.env[name]
  return value ? String(value).trim() : ''
}

export async function resolveWechatCredentials(config, ctx = null) {
  const cfg = normalizeWechatConfig(config?.wechat)
  const [appId, appSecret] = await Promise.all([resolveRef(ctx, cfg.appIdRef), resolveRef(ctx, cfg.appSecretRef)])
  return { cfg, appId, appSecret }
}

export async function wechatCredentialStatus(config, ctx = null) {
  const { cfg, appId, appSecret } = await resolveWechatCredentials(config, ctx)
  return {
    enabled: cfg.enabled,
    appIdRef: cfg.appIdRef,
    appSecretRef: cfg.appSecretRef,
    apiBase: cfg.apiBase,
    author: cfg.author,
    appIdConfigured: Boolean(appId),
    appSecretConfigured: Boolean(appSecret),
    configured: Boolean(appId && appSecret),
  }
}

function cacheFileFor(appId, apiBase, override) {
  if (override) return override
  const digest = createHash('sha256').update(`${appId}|${apiBase}`).digest('hex').slice(0, 16)
  return join(cacheDir(), `wechat-token-${digest}.json`)
}

function readCachedToken(file, appId, apiBase) {
  try {
    if (!existsSync(file)) return null
    const data = JSON.parse(readFileSync(file, 'utf8'))
    if (!data || data.appId !== appId || data.apiBase !== apiBase) return null
    if (!data.accessToken || !Number.isFinite(data.expiresAt)) return null
    if (data.expiresAt - TOKEN_MARGIN_MS <= Date.now()) return null
    return data
  } catch {
    return null
  }
}

function writeCachedToken(file, data) {
  try {
    mkdirSync(dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(data) + '\n', { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, file)
  } catch {
    /* token cache is an optimization; never break the request */
  }
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  if (typeof timer.unref === 'function') timer.unref()
  return controller.signal
}

function isImageFile(filePath) {
  return /\.(jpe?g|png|gif|bmp|webp)$/i.test(filePath)
}

function assertArticleImage(filePath) {
  const st = assertFile(filePath, '正文图片')
  const ext = extname(filePath).toLowerCase()
  if (!['.jpg', '.jpeg', '.png'].includes(ext)) {
    throw new WechatDraftError('image-unsupported', `公众号正文图片仅支持 JPG/PNG：${basename(filePath)}`, {
      hint: 'GIF 等格式请继续使用「复制全文到公众号」手动上传；或把该图转为 JPG/PNG 后重试。',
      step: 'body-image-upload',
    })
  }
  if (st.size > 1024 * 1024) {
    throw new WechatDraftError('image-too-large', `公众号正文图片需 ≤1MB：${basename(filePath)}（${Math.round(st.size / 1024)}KB）`, {
      hint: '压缩图片到 1MB 以内后重试，或使用手动复制模式上传。',
      step: 'body-image-upload',
    })
  }
  return st
}

function assertFile(filePath, label) {
  if (!filePath) throw new WechatDraftError('asset-missing', `缺少${label}`, { hint: `请在源稿或平台配置中设置${label}路径。` })
  if (!existsSync(filePath)) throw new WechatDraftError('asset-missing', `${label}不存在：${filePath}`, { hint: '请检查源稿里的素材路径。' })
  const st = statSync(filePath)
  if (!st.isFile()) throw new WechatDraftError('asset-missing', `${label}不是文件：${filePath}`)
  return st
}

export class WechatClient {
  constructor({ appId, appSecret, apiBase = DEFAULT_API_BASE, ctx = null, fetchImpl = globalThis.fetch, tokenCacheFile = '', timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
    this.appId = appId
    this.appSecret = appSecret
    this.apiBase = String(apiBase || DEFAULT_API_BASE).replace(/\/+$/, '')
    this.ctx = ctx
    this.fetchImpl = fetchImpl
    this.timeoutMs = timeoutMs
    this.cacheFile = cacheFileFor(appId, this.apiBase, tokenCacheFile)
    this.token = null
  }

  async getToken({ forceRefresh = false, skipCache = false } = {}) {
    const memory = this.token
    if (!forceRefresh && !skipCache && memory && memory.expiresAt - TOKEN_MARGIN_MS > Date.now()) return memory.accessToken
    if (!forceRefresh && !skipCache) {
      const disk = readCachedToken(this.cacheFile, this.appId, this.apiBase)
      if (disk) {
        this.token = disk
        return disk.accessToken
      }
    }
    const data = await this.rawJson('/cgi-bin/stable_token', {
      method: 'POST',
      body: {
        grant_type: 'client_credential',
        appid: this.appId,
        secret: this.appSecret,
        force_refresh: Boolean(forceRefresh),
      },
      step: 'token',
      auth: false,
    })
    if (!data.access_token) {
      throw new WechatApiError('公众号接口未返回 access_token', { code: 'wechat-no-token', step: 'token' })
    }
    const expiresIn = Number(data.expires_in) || 7200
    this.token = {
      appId: this.appId,
      apiBase: this.apiBase,
      accessToken: data.access_token,
      expiresAt: Date.now() + expiresIn * 1000,
      updatedAt: new Date().toISOString(),
    }
    writeCachedToken(this.cacheFile, this.token)
    return data.access_token
  }

  async rawJson(path, { method = 'POST', query = {}, body, form, step = 'api', auth = true, retried = false } = {}) {
    if (typeof this.fetchImpl !== 'function') {
      throw new WechatApiError('当前运行环境不支持 fetch', { code: 'fetch-unavailable', step })
    }
    let token = ''
    if (auth) token = await this.getToken()
    const params = new URLSearchParams()
    if (auth) params.set('access_token', token)
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null) params.set(key, String(value))
    }
    const url = `${this.apiBase}${path}${params.toString() ? `?${params.toString()}` : ''}`
    const init = { method, signal: timeoutSignal(this.timeoutMs), headers: {} }
    if (form) {
      init.body = form
    } else if (body !== undefined) {
      init.headers['content-type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    let response
    try {
      response = await this.fetchImpl(url, init)
    } catch (error) {
      throw new WechatApiError(`连接公众号接口失败：${error?.message || error}`, {
        code: 'network-error',
        step,
        hint: '请检查网络连接，或稍后重试。',
      })
    }
    const text = await response.text()
    let data
    try {
      data = text ? JSON.parse(text) : {}
    } catch {
      throw new WechatApiError(`公众号接口返回了非 JSON 内容（HTTP ${response.status}）`, {
        code: 'invalid-response',
        step,
        status: response.status,
        detail: text.slice(0, 200),
      })
    }
    if (data && Number(data.errcode) !== 0 && data.errcode !== undefined) {
      const errcode = Number(data.errcode)
      const mapped = mapWechatError(errcode, data.errmsg)
      // Token invalid/expired: refresh once and retry idempotent request.
      if (auth && !retried && [40001, 40014, 42001].includes(errcode)) {
        this.token = null
        await this.getToken({ forceRefresh: true })
        return this.rawJson(path, { method, query, body, form, step, auth, retried: true })
      }
      const error = new WechatApiError(mapped.errmsg || `公众号接口错误 ${errcode}`, {
        code: `wechat-${errcode}`,
        wechatCode: errcode,
        hint: mapped.hint,
        step,
        detail: mapped.errmsg,
      })
      throw error
    }
    if (!response.ok) {
      throw new WechatApiError(`公众号接口 HTTP ${response.status}`, {
        code: `http-${response.status}`,
        step,
        status: response.status,
        detail: text.slice(0, 200),
      })
    }
    return data
  }

  async uploadPermanentImage(filePath, { step = 'cover-upload' } = {}) {
    const st = assertFile(filePath, '封面图')
    if (!isImageFile(filePath)) {
      throw new WechatDraftError('asset-invalid', `封面图格式不支持：${basename(filePath)}`, {
        hint: '封面图请使用 JPG/PNG 图片。',
        step,
      })
    }
    if (st.size > 10 * 1024 * 1024) {
      throw new WechatDraftError('asset-invalid', `封面图超过 10MB：${basename(filePath)}`, {
        hint: '压缩封面图到 10MB 以内后重试。',
        step,
      })
    }
    const buffer = readFileSync(filePath)
    const form = new FormData()
    form.append('media', new Blob([buffer], { type: extname(filePath).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg' }), basename(filePath))
    const data = await this.rawJson('/cgi-bin/material/add_material', {
      method: 'POST',
      query: { type: 'image' },
      form,
      step,
    })
    if (!data.media_id) {
      throw new WechatApiError('封面上传成功但未返回 media_id', { code: 'cover-no-media-id', step })
    }
    return { mediaId: data.media_id, url: data.url || '' }
  }

  async uploadArticleImage(filePath, { step = 'body-image-upload' } = {}) {
    assertArticleImage(filePath)
    const ext = extname(filePath).toLowerCase()
    const buffer = readFileSync(filePath)
    const form = new FormData()
    form.append('media', new Blob([buffer], { type: ext === '.png' ? 'image/png' : 'image/jpeg' }), basename(filePath))
    const data = await this.rawJson('/cgi-bin/media/uploadimg', { method: 'POST', form, step })
    if (!data.url) {
      throw new WechatApiError('正文图片上传成功但未返回 url', { code: 'image-no-url', step })
    }
    return { url: data.url }
  }

  async addDraft(article) {
    const data = await this.rawJson('/cgi-bin/draft/add', {
      method: 'POST',
      body: { articles: [article] },
      step: 'draft-add',
    })
    if (!data.media_id) {
      throw new WechatApiError('创建草稿成功但未返回 media_id', { code: 'draft-no-media-id', step: 'draft-add' })
    }
    return { mediaId: data.media_id }
  }

  async getDraft(mediaId) {
    return this.rawJson('/cgi-bin/draft/get', {
      method: 'POST',
      body: { media_id: mediaId },
      step: 'draft-get',
    })
  }

  async getDraftCount() {
    return this.rawJson('/cgi-bin/draft/count', { method: 'GET', step: 'draft-permission' })
  }

  async getMaterialCount() {
    return this.rawJson('/cgi-bin/material/get_materialcount', { method: 'GET', step: 'material-permission' })
  }
}

export async function checkWechatCredentials({ config, ctx = null, fetchImpl, tokenCacheFile } = {}) {
  const { cfg, appId, appSecret } = await resolveWechatCredentials(config, ctx)
  const base = {
    configured: Boolean(appId && appSecret),
    appIdConfigured: Boolean(appId),
    appSecretConfigured: Boolean(appSecret),
    appIdRef: cfg.appIdRef,
    appSecretRef: cfg.appSecretRef,
    apiBase: cfg.apiBase,
    checkedAt: new Date().toISOString(),
  }
  if (!appId || !appSecret) {
    const missing = []
    if (!appId) missing.push(cfg.appIdRef)
    if (!appSecret) missing.push(cfg.appSecretRef)
    return {
      ...base,
      ok: false,
      steps: [
        {
          name: 'credentials',
          ok: false,
          message: `缺少公众号凭证引用：${missing.join('、')}`,
          hint: '在 DSH 凭证或环境变量中提供对应变量，并在「公众号设置」里填写引用名；本插件不保存明文密钥。',
        },
      ],
    }
  }
  const client = new WechatClient({ appId, appSecret, apiBase: cfg.apiBase, ctx, fetchImpl, tokenCacheFile })
  const steps = []
  let tokenOk = false
  let materialOk = false
  let draftOk = false

  try {
    await client.getToken({ skipCache: true })
    tokenOk = true
    steps.push({ name: 'token', title: 'stable_token 获取', ok: true, message: 'access_token 获取成功' })
  } catch (error) {
    const info = error instanceof WechatApiError ? error : new WechatApiError(String(error?.message || error), { step: 'token' })
    steps.push({
      name: 'token',
      title: 'stable_token 获取',
      ok: false,
      wechatCode: info.wechatCode || 0,
      message: info.detail || info.message,
      hint: info.hint,
    })
    return { ...base, ok: false, steps }
  }

  try {
    const data = await client.getMaterialCount()
    materialOk = true
    steps.push({
      name: 'material',
      title: '素材接口权限',
      ok: true,
      message: `通过（图片 ${Number(data.image_count) || 0}，草稿图文 ${Number(data.news_count) || 0}）`,
    })
  } catch (error) {
    const info = error instanceof WechatApiError ? error : new WechatApiError(String(error?.message || error), { step: 'material-permission' })
    steps.push({
      name: 'material',
      title: '素材接口权限',
      ok: false,
      wechatCode: info.wechatCode || 0,
      message: info.detail || info.message,
      hint: info.hint,
    })
  }

  try {
    const data = await client.getDraftCount()
    draftOk = true
    steps.push({
      name: 'draft',
      title: '草稿接口权限',
      ok: true,
      message: `通过（当前草稿箱 ${Number(data.total_count) || 0} 篇）`,
    })
  } catch (error) {
    const info = error instanceof WechatApiError ? error : new WechatApiError(String(error?.message || error), { step: 'draft-permission' })
    steps.push({
      name: 'draft',
      title: '草稿接口权限',
      ok: false,
      wechatCode: info.wechatCode || 0,
      message: info.detail || info.message,
      hint: info.hint,
    })
  }

  return { ...base, ok: tokenOk && materialOk && draftOk, steps }
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function fileFingerprint(filePath) {
  try {
    const st = statSync(filePath)
    return `${st.size}:${Math.round(st.mtimeMs)}`
  } catch {
    return 'missing'
  }
}

function buildPayload({ article, brand }) {
  const platform = article.platforms.wechat || {}
  const title = String(platform.title || article.title || '').trim()
  const author = String(platform.author_display || article.author || brand.author || '').trim()
  const digest = String(platform.digest || article.summary || '').trim().slice(0, 120)
  const coverRef = String(platform.cover || article.cover || '').trim()
  return {
    title,
    author,
    digest,
    coverRef,
    coverPath: coverRef ? resolveAssetPath(article, coverRef) : '',
    contentSourceUrl: String(article.canonical || '').trim(),
    images: (article.images || []).map((item) => ({ index: item.index, ref: item.path, abs: resolveAssetPath(article, item.path) })),
  }
}

function computeContentHash(article, payload) {
  const parts = [
    'relaydesk-wechat-draft-v1',
    payload.title,
    payload.author,
    payload.digest,
    payload.contentSourceUrl,
    String(article.body || ''),
    payload.coverRef,
    fileFingerprint(payload.coverPath),
    ...payload.images.map((img) => `${img.ref}|${fileFingerprint(img.abs)}`),
  ]
  return sha256(parts.join('\n'))
}

function normalizeDraftItem(data) {
  if (Array.isArray(data?.news_item)) return data.news_item[0] || null
  if (data?.news_item && typeof data.news_item === 'object') return data.news_item
  return null
}

export function verifyDraft(data, expected) {
  const item = normalizeDraftItem(data)
  const checks = []
  if (!item) {
    return {
      ok: false,
      checks: [{ field: 'news_item', ok: false, expected: '存在草稿内容', actual: '缺失' }],
      mismatches: ['草稿回查没有返回 news_item'],
    }
  }
  const compare = (field, actual, want) => {
    const ok = String(actual ?? '') === String(want ?? '')
    checks.push({ field, ok, expected: want, actual })
    return ok
  }
  compare('title', item.title, expected.title)
  compare('author', item.author, expected.author)
  compare('digest', item.digest, expected.digest)
  compare('thumb_media_id', item.thumb_media_id, expected.thumbMediaId)
  const content = String(item.content || '')
  const imageChecks = (expected.imageUrls || []).map((url) => {
    const ok = content.includes(url)
    checks.push({ field: 'body_image', ok, expected: url, actual: ok ? '包含' : '缺失' })
    return ok
  })
  const noPlaceholder = !content.includes('发布时请在此处上传')
  checks.push({ field: 'placeholders_removed', ok: noPlaceholder, expected: '无上传占位', actual: noPlaceholder ? '无占位' : '仍含占位' })
  const hasContent = content.replace(/<[^>]*>/g, '').trim().length > 0
  checks.push({ field: 'content_non_empty', ok: hasContent, expected: '正文非空', actual: hasContent ? `${content.replace(/<[^>]*>/g, '').trim().length} 字` : '空' })
  const imageCountOk = (expected.imageUrls || []).length === 0 || imageChecks.every(Boolean)
  const mismatches = checks.filter((item) => !item.ok).map((item) => `${item.field}: 期望 ${String(item.expected).slice(0, 80)}，实际 ${String(item.actual).slice(0, 80)}`)
  return { ok: checks.every((item) => item.ok) && imageCountOk, checks, mismatches }
}

function draftPlatformState(article, patch, attempt = null) {
  return updatePlatformState(article, 'wechat', patch, { attempt })
}

function retryableWechatFailure(code = '', wechatCode = 0) {
  if (Number(wechatCode) === 48001 || String(code) === '48001') return false
  return true
}

export async function createWechatDraft({
  filePath,
  config,
  ctx = null,
  confirm = false,
  force = false,
  fetchImpl,
  tokenCacheFile,
  client: injectedClient,
} = {}) {
  if (confirm !== true) {
    throw new WechatDraftError('confirmation-required', '创建公众号草稿需要人工确认（confirm=true）', {
      hint: '请在右侧栏点击「生成公众号草稿」并在确认框里点「确认创建草稿」。',
    })
  }
  const build = buildArticle({ filePath, config })
  const { article, brand, checks } = build
  if (!checks.ok) {
    const errors = checks.items.filter((item) => item.level === 'error').map((item) => item.detail || item.title)
    throw new WechatDraftError('preflight-failed', `发布前检查未通过：${errors.join('；')}`, {
      hint: '先修复检查里的错误项，再创建公众号草稿。',
      detail: errors.join('; '),
    })
  }
  const payload = buildPayload({ article, brand })
  if (!payload.title) throw new WechatDraftError('field-invalid', '缺少公众号标题')
  if (payload.title.length > 64) throw new WechatDraftError('field-invalid', `公众号标题过长（${payload.title.length} 字，最多 64 字）`, { hint: '缩短公众号标题后重试。' })
  if (payload.author.length > 16) throw new WechatDraftError('field-invalid', `公众号作者名过长（最多 16 个字符）`, { hint: '在公众号平台配置里缩短 author_display，或使用品牌配置的简称。' })
  if (!payload.coverPath) throw new WechatDraftError('asset-missing', '缺少公众号封面图', { hint: '在源稿或公众号平台配置里设置 cover。' })
  assertFile(payload.coverPath, '公众号封面图')
  const contentHash = computeContentHash(article, payload)

  const { cfg, appId, appSecret } = await resolveWechatCredentials(config, ctx)
  if (!appId || !appSecret) {
    throw new WechatDraftError('credentials-missing', `缺少公众号凭证引用：${!appId ? cfg.appIdRef : ''}${!appId && !appSecret ? '、' : ''}${!appSecret ? cfg.appSecretRef : ''}`, {
      hint: '先配置凭证引用并在 DSH 凭证或环境变量中提供 AppID / AppSecret；插件不保存明文密钥。',
    })
  }
  const client = injectedClient || new WechatClient({ appId, appSecret, apiBase: cfg.apiBase, ctx, fetchImpl, tokenCacheFile })
  const previous = platformStates(article).wechat || {}

  const reuseIfAvailable = async () => {
    if (force) return null
    if (!previous.draftId || previous.contentHash !== contentHash) return null
    if (!['draft_ready', 'published'].includes(previous.status)) return null
    try {
      const data = await client.getDraft(previous.draftId)
      const item = normalizeDraftItem(data)
      if (!item) return null
      // Verify the fields we can verify against the stored draft without re-uploading.
      const expected = {
        title: payload.title,
        author: payload.author,
        digest: payload.digest,
        thumbMediaId: previous.thumbMediaId || item.thumb_media_id || '',
        imageUrls: Array.isArray(previous.imageUrls) ? previous.imageUrls : [],
      }
      const verify = verifyDraft(data, expected)
      if (!verify.ok) return null
      const state = draftPlatformState(article, {
        status: previous.status === 'published' ? 'published' : 'draft_ready',
        draftId: previous.draftId,
        draftVerified: true,
        contentHash,
        thumbMediaId: expected.thumbMediaId,
        imageUrls: expected.imageUrls,
        note: '复用已有草稿（内容未变化）',
        lastError: '',
        lastErrorCode: '',
      }, { action: 'wechat-draft', ok: true, code: 'reused', note: 'reused-existing-draft' })
      appendRun({ at: new Date().toISOString(), action: 'wechat-draft-reuse', article: article.slug, draftId: previous.draftId })
      return { ok: true, reused: true, title: payload.title, slug: article.slug, draftId: previous.draftId, verified: true, verify, state }
    } catch (error) {
      if (error instanceof WechatApiError && error.wechatCode === 40007) return null
      throw error
    }
  }

  let draftId = ''
  let uploadedImages = []
  try {
    const reused = await reuseIfAvailable()
    if (reused) return reused

    // Validate every body image before uploading anything, so an unsupported
    // GIF or oversized image does not leave an orphan cover in material library.
    for (const img of payload.images) assertArticleImage(img.abs)

    // 1. Cover -> permanent material media_id
    const cover = await client.uploadPermanentImage(payload.coverPath, { step: 'cover-upload' })

    // 2. Body images -> WeChat-hosted URLs
    const imageUrls = {}
    uploadedImages = []
    for (const img of payload.images) {
      const uploaded = await client.uploadArticleImage(img.abs, { step: 'body-image-upload' })
      imageUrls[img.ref] = uploaded.url
      imageUrls[img.ref.replace(/^\.\//, '')] = uploaded.url
      uploadedImages.push(uploaded.url)
    }

    // 3. Render final WeChat HTML with uploaded image URLs
    const rendered = renderWechatHtml(article.body, {
      brand,
      theme: article.platforms.wechat.theme || brand.wechatTheme,
      footer: false,
      imageUrls,
    })
    if (rendered.stats.images !== (article.images || []).length) {
      throw new WechatDraftError('render-mismatch', `正文图片位数量不一致：源稿 ${(article.images || []).length}，渲染 ${rendered.stats.images}`, {
        hint: '检查正文图片语法后重试；也可以继续使用手动复制模式。',
      })
    }

    // 4. Create draft (never calls publish/freepublish)
    const draftArticle = {
      title: payload.title,
      author: payload.author,
      digest: payload.digest,
      content: rendered.html,
      content_source_url: payload.contentSourceUrl,
      thumb_media_id: cover.mediaId,
      need_open_comment: 0,
      only_fans_can_comment: 0,
    }
    const added = await client.addDraft(draftArticle)
    draftId = added.mediaId

    // 5. Always read back and verify
    const fetched = await client.getDraft(draftId)
    const verify = verifyDraft(fetched, {
      title: payload.title,
      author: payload.author,
      digest: payload.digest,
      thumbMediaId: cover.mediaId,
      imageUrls: uploadedImages,
    })
    if (!verify.ok) {
      const state = draftPlatformState(article, {
        status: 'failed',
        draftId,
        draftVerified: false,
        contentHash,
        thumbMediaId: cover.mediaId,
        imageUrls: uploadedImages,
        note: '草稿已创建但回查校验失败',
        lastError: verify.mismatches.join('；'),
        lastErrorCode: 'draft-verify-failed',
      }, {
        action: 'wechat-draft',
        ok: false,
        code: 'draft-verify-failed',
        error: verify.mismatches.join('；'),
        retryable: true,
        note: 'created-draft-verify-failed',
      })
      appendRun({ at: new Date().toISOString(), action: 'wechat-draft-verify-failed', article: article.slug, draftId })
      throw new WechatDraftError('draft-verify-failed', `草稿已创建（${draftId}），但回查校验失败：${verify.mismatches.join('；')}`, {
        hint: '请到公众号后台草稿箱核对这篇草稿；如内容缺失可在后台手动修正。',
        draftId,
        verify,
      })
    }

    const state = draftPlatformState(article, {
      status: 'draft_ready',
      draftId,
      draftVerified: true,
      contentHash,
      thumbMediaId: cover.mediaId,
      imageUrls: uploadedImages,
      note: `公众号草稿已创建并回查通过（${draftId}）`,
      lastError: '',
      lastErrorCode: '',
    }, { action: 'wechat-draft', ok: true, code: 'created', note: 'created-and-verified' })
    appendRun({
      at: new Date().toISOString(),
      action: 'wechat-draft',
      article: article.slug,
      draftId,
      verified: true,
      images: uploadedImages.length,
    })
    return {
      ok: true,
      reused: false,
      title: payload.title,
      slug: article.slug,
      draftId,
      verified: true,
      verify,
      coverMediaId: cover.mediaId,
      imageUrls: uploadedImages,
      state,
    }
  } catch (error) {
    const existingDraftId = draftId || previous.draftId || ''
    if (error instanceof WechatDraftError) {
      if (!['confirmation-required', 'preflight-failed', 'field-invalid', 'credentials-missing', 'asset-missing', 'render-mismatch'].includes(error.code)) {
        draftPlatformState(article, {
          status: 'failed',
          draftId: existingDraftId,
          draftVerified: false,
          contentHash,
          lastError: error.message,
          lastErrorCode: error.code,
          note: error.message,
          retryable: retryableWechatFailure(error.code, error.wechatCode),
        }, {
          action: 'wechat-draft',
          ok: false,
          code: error.code || 'wechat-draft-failed',
          error: error.message,
          retryable: retryableWechatFailure(error.code, error.wechatCode),
        })
        appendRun({ at: new Date().toISOString(), action: 'wechat-draft-failed', article: article.slug, code: error.code, error: error.message.slice(0, 240) })
      }
      throw error
    }
    const info = error instanceof WechatApiError ? error : new WechatApiError(String(error?.message || error), { step: 'unknown' })
    draftPlatformState(article, {
      status: 'failed',
      draftId: existingDraftId,
      draftVerified: false,
      contentHash,
      lastError: info.message,
      lastErrorCode: info.code,
      note: info.message,
      retryable: retryableWechatFailure(info.code, info.wechatCode),
    }, {
      action: 'wechat-draft',
      ok: false,
      code: info.code || 'wechat-api-error',
      error: info.message,
      retryable: retryableWechatFailure(info.code, info.wechatCode),
    })
    appendRun({
      at: new Date().toISOString(),
      action: 'wechat-draft-failed',
      article: article.slug,
      code: info.code,
      wechatCode: info.wechatCode || 0,
      step: info.step || '',
      error: info.message.slice(0, 240),
    })
    throw new WechatDraftError(info.code || 'wechat-api-error', info.message, {
      hint: info.hint,
      wechatCode: info.wechatCode || 0,
      step: info.step || '',
      draftId: existingDraftId,
    })
  }
}