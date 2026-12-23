import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

export const BUILTIN_BRANDS = {
  'linzheng-shenyan': {
    id: 'linzheng-shenyan',
    name: '林正深研',
    author: '林正',
    signature: '林正｜林正深研',
    colors: {
      ink: '#111418',
      teal: '#0F4C5C',
      paper: '#F5F2EA',
      orange: '#E36414',
    },
    wechatTheme: 'brand-ink',
    bannedWords: [],
    footer: '如果这篇文章对你有用，欢迎关注「林正深研」。深研 AI 落地，只讲做过的事。',
  },
  lingdawork: {
    id: 'lingdawork',
    name: '灵搭 LingDaWork',
    author: '灵搭 LingDaWork',
    signature: '灵搭 LingDaWork',
    colors: {
      ink: '#0D1B2A',
      teal: '#1D6FA5',
      paper: '#F4F8FB',
      orange: '#F2994A',
    },
    wechatTheme: 'brand-blueprint',
    bannedWords: [],
    footer: '灵搭 LingDaWork · 让工具接上工作流。',
  },
}

export function dshHome() {
  return process.env.DSH_HOME ? resolve(process.env.DSH_HOME) : join(homedir(), '.dsh')
}

export function dataDir() {
  return process.env.RELAYDESK_DATA_DIR ? resolve(process.env.RELAYDESK_DATA_DIR) : join(dshHome(), 'relaydesk')
}

export function configFile() {
  return join(dataDir(), 'config.json')
}

export function stateFile() {
  return join(dataDir(), 'state.json')
}

export function runsFile() {
  return join(dataDir(), 'runs.jsonl')
}

export function exportsDir() {
  return join(dataDir(), 'exports')
}

export function cacheDir() {
  return join(dataDir(), 'cache')
}

export function defaultWechatConfig() {
  return {
    enabled: false,
    appIdRef: 'WECHAT_APP_ID',
    appSecretRef: 'WECHAT_APP_SECRET',
    apiBase: 'https://api.weixin.qq.com',
    author: '',
  }
}

export function defaultConfig() {
  const roots = []
  if (process.env.RELAYDESK_ROOTS) {
    for (const item of process.env.RELAYDESK_ROOTS.split(process.platform === 'win32' ? ';' : ':')) {
      if (item && item.trim()) roots.push(resolve(item.trim()))
    }
  }
  return {
    version: 1,
    roots,
    defaultBrand: 'linzheng-shenyan',
    brands: {},
    theme: 'brand-ink',
    wechat: defaultWechatConfig(),
  }
}

const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

export function normalizeWechatConfig(input) {
  const base = defaultWechatConfig()
  const raw = input && typeof input === 'object' ? input : {}
  const out = Object.assign(base, raw)
  out.enabled = raw.enabled === true
  out.appIdRef = REF_PATTERN.test(String(out.appIdRef || '')) ? String(out.appIdRef) : base.appIdRef
  out.appSecretRef = REF_PATTERN.test(String(out.appSecretRef || '')) ? String(out.appSecretRef) : base.appSecretRef
  out.apiBase = String(out.apiBase || base.apiBase).trim().replace(/\/+$/, '') || base.apiBase
  try {
    const url = new URL(out.apiBase)
    if (!['http:', 'https:'].includes(url.protocol)) out.apiBase = base.apiBase
  } catch {
    out.apiBase = base.apiBase
  }
  out.author = String(out.author || '').trim()
  return out
}

export function loadConfig({ refresh = false } = {}) {
  const file = configFile()
  let disk = null
  try {
    if (existsSync(file)) disk = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    disk = null
  }
  const base = defaultConfig()
  const merged = Object.assign({}, base, disk || {})
  merged.roots = Array.isArray(merged.roots) ? merged.roots.map((item) => resolve(String(item))).filter(Boolean) : []
  if (process.env.RELAYDESK_ROOTS) {
    for (const item of process.env.RELAYDESK_ROOTS.split(process.platform === 'win32' ? ';' : ':')) {
      if (item && item.trim() && !merged.roots.includes(resolve(item.trim()))) merged.roots.push(resolve(item.trim()))
    }
  }
  // De-dupe while preserving order
  merged.roots = [...new Set(merged.roots)]
  merged.brands = Object.assign({}, merged.brands || {})
  merged.wechat = normalizeWechatConfig(Object.assign({}, base.wechat, merged.wechat || {}))
  return merged
}

export function saveConfig(next) {
  const dir = dataDir()
  mkdirSync(dir, { recursive: true })
  const file = configFile()
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8')
  renameSync(tmp, file)
  return next
}

export function getBrand(config, id) {
  const key = id || config.defaultBrand || 'linzheng-shenyan'
  const custom = (config.brands && config.brands[key]) || null
  const builtin = BUILTIN_BRANDS[key] || null
  if (custom || builtin) {
    return Object.assign({}, builtin || BUILTIN_BRANDS['linzheng-shenyan'], custom || {})
  }
  return Object.assign({}, BUILTIN_BRANDS['linzheng-shenyan'], { id: key })
}

export function listBrands(config) {
  const out = new Map()
  for (const [id, brand] of Object.entries(BUILTIN_BRANDS)) out.set(id, { ...brand })
  for (const [id, brand] of Object.entries(config.brands || {})) {
    out.set(id, Object.assign({}, out.get(id) || {}, brand))
  }
  return [...out.values()]
}