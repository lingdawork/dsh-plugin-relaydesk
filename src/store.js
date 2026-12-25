import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { dataDir, exportsDir, runsFile, stateFile } from './config.js'

export const PLATFORMS = ['wechat', 'csdn', 'bilibili']
const DEFAULT_STATE = { version: 1, articles: {} }
const HISTORY_LIMIT = 10

const PLATFORM_DEFAULTS = {
  status: 'idle',
  updatedAt: 0,
  url: '',
  note: '',
  draftId: '',
  draftVerified: false,
  draftMode: '',
  browserDraft: null,
  publishedAt: 0,
  attemptCount: 0,
  lastAttemptAt: 0,
  lastAttemptOk: null,
  lastError: '',
  lastErrorCode: '',
  retryable: false,
  history: [],
}

export function normalizePlatformState(value) {
  const raw = value && typeof value === 'object' ? value : {}
  const merged = Object.assign({}, PLATFORM_DEFAULTS, raw)
  merged.history = Array.isArray(raw.history) ? raw.history.slice(-HISTORY_LIMIT) : []
  merged.browserDraft = raw.browserDraft && typeof raw.browserDraft === 'object' ? raw.browserDraft : null
  return merged
}

export function loadState() {
  try {
    if (existsSync(stateFile())) {
      const parsed = JSON.parse(readFileSync(stateFile(), 'utf8'))
      if (parsed && typeof parsed === 'object' && parsed.articles && typeof parsed.articles === 'object') return parsed
    }
  } catch {
    /* corrupt state must not break publishing */
  }
  return JSON.parse(JSON.stringify(DEFAULT_STATE))
}

function saveState(state) {
  mkdirSync(dataDir(), { recursive: true })
  const tmp = `${stateFile()}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8')
  renameSync(tmp, stateFile())
}

export function articleKey(article) {
  return article.slug || article.id || 'article'
}

export function platformStates(article) {
  const state = loadState()
  const rec = state.articles[articleKey(article)] || {}
  const platforms = rec.platforms || {}
  const out = {}
  for (const key of PLATFORMS) out[key] = normalizePlatformState(platforms[key])
  return out
}

export function applyAttemptToState(previous, attempt = {}) {
  const at = Number(attempt.at) || Date.now()
  const ok = attempt.ok !== false
  const entry = {
    at,
    action: String(attempt.action || 'operation').slice(0, 48),
    ok,
    code: String(attempt.code || '').slice(0, 80),
    error: ok ? '' : String(attempt.error || '').slice(0, 400),
    retryable: ok ? false : attempt.retryable !== false,
    note: String(attempt.note || '').slice(0, 240),
  }
  const history = (Array.isArray(previous?.history) ? previous.history : []).slice(-(HISTORY_LIMIT - 1))
  history.push(entry)
  return {
    attemptCount: (Number(previous?.attemptCount) || 0) + 1,
    lastAttemptAt: at,
    lastAttemptOk: ok,
    lastError: ok ? '' : entry.error,
    lastErrorCode: ok ? '' : entry.code,
    retryable: ok ? false : entry.retryable,
    history,
  }
}

export function updatePlatformState(article, platform, patch, { quiet = false, attempt = null } = {}) {
  if (!PLATFORMS.includes(platform)) return null
  const state = loadState()
  const key = articleKey(article)
  const prevRec = state.articles[key] || {
    path: article.path,
    title: article.title,
    slug: article.slug,
    createdAt: Date.now(),
    platforms: {},
  }
  prevRec.path = article.path
  prevRec.title = article.title
  prevRec.slug = article.slug
  prevRec.updatedAt = Date.now()
  prevRec.platforms = prevRec.platforms || {}
  const previous = normalizePlatformState(prevRec.platforms[platform])
  const next = Object.assign({}, previous, patch && typeof patch === 'object' ? patch : {})
  if (attempt) Object.assign(next, applyAttemptToState(previous, attempt))
  next.updatedAt = Date.now()
  if (next.status === 'published' && !next.publishedAt) next.publishedAt = next.updatedAt
  if (next.status !== 'published' && patch && Object.prototype.hasOwnProperty.call(patch, 'status')) next.publishedAt = 0
  next.history = Array.isArray(next.history) ? next.history.slice(-HISTORY_LIMIT) : []
  prevRec.platforms[platform] = next
  state.articles[key] = prevRec
  saveState(state)
  if (!quiet) {
    const event = {
      at: new Date().toISOString(),
      action: attempt ? 'platform-attempt' : 'platform-state',
      article: key,
      platform,
      status: next.status,
      url: next.url || '',
    }
    if (attempt) {
      event.attempt = attempt.action || 'operation'
      event.ok = attempt.ok !== false
      if (attempt.code) event.code = attempt.code
      if (attempt.ok === false && attempt.error) event.error = String(attempt.error).slice(0, 240)
    }
    appendRun(event)
  }
  return next
}

export function recordAttempt(article, platform, attempt = {}) {
  return updatePlatformState(article, platform, {}, { attempt })
}

export function markGenerated(article, platforms, extra = {}) {
  const list = platforms && platforms.length ? platforms : PLATFORMS
  const current = platformStates(article)
  for (const platform of list) {
    const prev = current[platform] || { status: 'idle' }
    const keepStatus = ['copied', 'draft_ready', 'published', 'failed'].includes(prev.status)
    const patch = {
      status: keepStatus ? prev.status : 'generated',
      generatedAt: Date.now(),
    }
    if (!keepStatus && extra.note) patch.note = extra.note
    updatePlatformState(article, platform, patch, { quiet: false })
  }
}

export function appendRun(event) {
  try {
    mkdirSync(dataDir(), { recursive: true })
    appendFileSync(runsFile(), JSON.stringify(event) + '\n', 'utf8')
  } catch {
    /* audit log failure must not break the main action */
  }
}

export function listRecords() {
  const state = loadState()
  return Object.values(state.articles || {})
    .map((rec) => ({
      slug: rec.slug,
      title: rec.title,
      path: rec.path,
      updatedAt: rec.updatedAt || 0,
      platforms: Object.fromEntries(PLATFORMS.map((key) => [key, normalizePlatformState(rec.platforms?.[key])])),
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

export function ledgerSummary() {
  const records = listRecords()
  const summary = { articles: records.length, published: 0, draftReady: 0, failed: 0, attempts: 0 }
  for (const rec of records) {
    for (const key of PLATFORMS) {
      const st = rec.platforms[key]
      if (st.status === 'published') summary.published += 1
      if (st.status === 'draft_ready') summary.draftReady += 1
      if (st.status === 'failed') summary.failed += 1
      summary.attempts += Number(st.attemptCount) || 0
    }
  }
  return summary
}

function csvCell(value) {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function isoTime(ts) {
  const num = Number(ts) || 0
  return num > 0 ? new Date(num).toISOString() : ''
}

export function ledgerCsv() {
  const header = [
    '文章标题',
    '文章Slug',
    '稿件路径',
    '平台',
    '状态',
    '草稿标识',
    '发布链接',
    '尝试次数',
    '最近尝试时间',
    '最近错误',
    '更新时间',
    '备注',
  ]
  const rows = [header]
  for (const rec of listRecords()) {
    for (const key of PLATFORMS) {
      const st = rec.platforms[key]
      const draftKey = st.draftId || (st.browserDraft && st.browserDraft.id) || ''
      rows.push([
        rec.title || rec.slug || '',
        rec.slug || '',
        rec.path || '',
        key,
        st.status || 'idle',
        draftKey,
        st.url || '',
        st.attemptCount || 0,
        isoTime(st.lastAttemptAt),
        st.lastError || '',
        isoTime(st.updatedAt),
        st.note || '',
      ])
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function ensureExportsDir() {
  mkdirSync(exportsDir(), { recursive: true })
  return exportsDir()
}

export function ensureParent(file) {
  mkdirSync(dirname(file), { recursive: true })
  return file
}