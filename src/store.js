import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { dataDir, exportsDir, runsFile, stateFile } from './config.js'

const PLATFORMS = ['wechat', 'csdn', 'bilibili']
const DEFAULT_STATE = { version: 1, articles: {} }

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
  for (const key of PLATFORMS) {
    out[key] = Object.assign({ status: 'idle', updatedAt: 0, url: '', note: '' }, platforms[key] || {})
  }
  return out
}

export function updatePlatformState(article, platform, patch, { quiet = false } = {}) {
  if (!PLATFORMS.includes(platform)) return null
  const state = loadState()
  const key = articleKey(article)
  const prev = state.articles[key] || {
    path: article.path,
    title: article.title,
    slug: article.slug,
    createdAt: Date.now(),
    platforms: {},
  }
  prev.path = article.path
  prev.title = article.title
  prev.slug = article.slug
  prev.updatedAt = Date.now()
  prev.platforms = prev.platforms || {}
  prev.platforms[platform] = Object.assign({ status: 'idle', updatedAt: 0, url: '', note: '' }, prev.platforms[platform] || {}, patch, {
    updatedAt: Date.now(),
  })
  state.articles[key] = prev
  saveState(state)
  if (!quiet) {
    appendRun({
      at: new Date().toISOString(),
      action: 'platform-state',
      article: key,
      platform,
      status: prev.platforms[platform].status,
      url: prev.platforms[platform].url || '',
    })
  }
  return prev.platforms[platform]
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
      platforms: Object.fromEntries(
        PLATFORMS.map((key) => [key, Object.assign({ status: 'idle', updatedAt: 0, url: '', note: '' }, rec.platforms?.[key] || {})]),
      ),
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

export function ensureExportsDir() {
  mkdirSync(exportsDir(), { recursive: true })
  return exportsDir()
}

export function ensureParent(file) {
  mkdirSync(dirname(file), { recursive: true })
  return file
}