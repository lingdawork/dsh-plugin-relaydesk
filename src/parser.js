import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import YAML from 'yaml'
import { getBrand } from './config.js'

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', 'dist', 'build', '.next', '.cache', 'coverage', 'vendor', '.idea', '.vscode'])
const SKIP_FILES = new Set(['readme.md', 'changelog.md', 'contributing.md', 'license.md', 'agents.md'])
const MAX_SCAN_DEPTH = 4
const MAX_SCAN_FILES = 300

function normalizeRef(value) {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/\\/g, '/').replace(/^\.\//, '')
}

function stripQuotes(value) {
  const s = String(value || '').trim()
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('“') && s.endsWith('”'))) return s.slice(1, -1)
  if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1)
  return s
}

function firstBacktick(text) {
  const match = String(text || '').match(/`([^`]+)`/)
  return match ? normalizeRef(match[1]) : ''
}

function normalizeTags(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  if (typeof value === 'string') {
    return value
      .split(/[,，、;；]/)
      .map((item) => stripQuotes(item.trim()))
      .filter(Boolean)
  }
  return []
}

export function slugify(value) {
  const raw = String(value || '').trim()
  const normalized = raw
    .replace(/\.md$/i, '')
    .replace(/^\d+-?(公众号|CSDN|B站|知乎|掘金)-?/i, '')
    .replace(/[.。\s_]+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return normalized || 'article'
}

function metaLine(text, labelPattern) {
  const re = new RegExp(`^\\s*\\*\\*${labelPattern}[^*]*\\*\\*\\s*[：:]\\s*(.*)$`, 'm')
  const match = text.match(re)
  return match ? match[1].trim() : ''
}

function extractBlockquoteAfter(text, markerPattern) {
  const lines = text.split(/\r?\n/)
  let collecting = false
  const out = []
  for (const line of lines) {
    if (!collecting) {
      if (new RegExp(markerPattern).test(line)) {
        collecting = true
        const afterColon = line.replace(/^.*?[：:]\s*/, '').trim()
        if (afterColon && !line.trim().startsWith('>')) out.push(afterColon)
      }
      continue
    }
    const trimmed = line.trim()
    if (trimmed.startsWith('>')) {
      out.push(trimmed.replace(/^>\s?/, '').trim())
      continue
    }
    if (!trimmed) {
      if (out.length > 0) break
      continue
    }
    break
  }
  return out.join('\n').trim()
}

function extractLegacyBody(raw) {
  const heading = raw.match(/^##\s*正文[^\n]*$/m)
  if (!heading || heading.index === undefined) return null
  const afterHeading = raw.slice(heading.index + heading[0].length)
  const divider = afterHeading.match(/^\s*---\s*$/m)
  if (divider && divider.index !== undefined) {
    return afterHeading.slice(divider.index + divider[0].length).replace(/^\s+/, '')
  }
  return afterHeading.replace(/^\s+/, '')
}

function listLegacyMedia(dir) {
  const out = []
  const scan = (folder, prefix) => {
    try {
      for (const name of readdirSync(folder)) {
        const full = join(folder, name)
        try {
          if (!statSync(full).isFile()) continue
        } catch {
          continue
        }
        if (/\.(png|jpe?g|gif|webp|mp4|mov|srt)$/i.test(name)) out.push(prefix ? `${prefix}/${name}` : name)
      }
    } catch {
      /* folder may not exist */
    }
  }
  scan(dir, '')
  scan(join(dir, '素材'), '素材')
  scan(join(dir, '视频'), '视频')
  return out
}

function pickLegacyMedia(files) {
  const isImage = (name) => /\.(png|jpe?g|gif|webp)$/i.test(name)
  const base = (name) => name.split('/').pop()
  const wide =
    files.find((f) => isImage(f) && /头图|cover.*1600|16x9/i.test(base(f))) ||
    files.find((f) => isImage(f) && /B站封面|bilibili.*cover/i.test(base(f))) ||
    ''
  const biliCover =
    files.find((f) => isImage(f) && /B站封面|bilibili.*cover/i.test(base(f))) ||
    files.find((f) => isImage(f) && /1600x900/i.test(base(f))) ||
    ''
  const video =
    files.find((f) => /\.mp4$/i.test(f) && /配音配乐|主用|with-?bgm|mix/i.test(base(f))) ||
    files.find((f) => /\.mp4$/i.test(f) && /配音|voice/i.test(base(f))) ||
    files.find((f) => /\.mp4$/i.test(f)) ||
    ''
  const srt = files.find((f) => /\.srt$/i.test(f)) || ''
  return { wide, biliCover, video, srt }
}

function extractLegacyMeta(raw) {
  const title = stripQuotes(metaLine(raw, '主标题')) || ''
  if (!title) return null
  const summary = extractBlockquoteAfter(raw, '^\\s*\\*\\*摘要\\*\\*')
  const author = stripQuotes(metaLine(raw, '作者'))
  const cover = firstBacktick(metaLine(raw, '封面'))
  const tags = normalizeTags(metaLine(raw, '标签'))
  const body = extractLegacyBody(raw)
  if (body === null) return null
  const imageOrder = []
  for (const match of raw.matchAll(/【图\s*(\d+)\s*[｜|]\s*上传\s*`([^`]+)`\s*】/g)) {
    imageOrder.push({ index: Number(match[1]), path: normalizeRef(match[2]) })
  }
  if (imageOrder.length === 0) {
    const orderLine = metaLine(raw, '文中图片上传顺序')
    for (const match of orderLine.matchAll(/(?:图\s*(\d+)\s*=\s*)?`([^`]+)`/g)) {
      imageOrder.push({ index: Number(match[1]) || imageOrder.length + 1, path: normalizeRef(match[2]) })
    }
  }
  // Legacy B站-style metadata (optional, used when the source itself is a B站 release draft)
  const videoPrimary = firstBacktick(metaLine(raw, '上传视频'))
  const srt = firstBacktick(metaLine(raw, '外挂字幕'))
  return {
    title,
    summary,
    author,
    cover,
    tags,
    imageOrder: imageOrder.sort((a, b) => a.index - b.index),
    video: videoPrimary,
    srt,
    body,
  }
}

function normalizePlatformOverrides(platforms, article) {
  const input = platforms && typeof platforms === 'object' ? platforms : {}
  const out = {}
  for (const key of ['wechat', 'csdn', 'bilibili']) {
    const raw = input[key] && typeof input[key] === 'object' ? input[key] : {}
    out[key] = Object.assign({ enabled: true }, raw)
  }

  out.wechat = Object.assign(
    {
      enabled: true,
      title: article.title,
      digest: article.summary,
      author_display: article.author || article.brand?.name || '',
      cover: article.cover,
      theme: article.brand?.wechatTheme || article.theme || 'brand-ink',
    },
    out.wechat,
  )
  out.wechat.title = out.wechat.title || article.title
  out.wechat.digest = out.wechat.digest || article.summary
  out.wechat.author_display = out.wechat.author_display || article.author || article.brand?.name || ''
  out.wechat.cover = normalizeRef(out.wechat.cover || article.cover)

  out.csdn = Object.assign(
    {
      enabled: true,
      title: article.platforms?.csdn?.title || article.title,
      summary: article.platforms?.csdn?.summary || article.summary,
      tags: article.platforms?.csdn?.tags || article.tags,
      category: '',
      cover: article.cover_16x9 || article.cover,
      asset_base_url: article.asset_base_url || '',
    },
    out.csdn,
  )
  out.csdn.title = out.csdn.title || article.title
  out.csdn.summary = out.csdn.summary || article.summary
  out.csdn.tags = normalizeTags(out.csdn.tags)
  out.csdn.cover = normalizeRef(out.csdn.cover || article.cover_16x9 || article.cover)
  out.csdn.asset_base_url = String(out.csdn.asset_base_url || article.asset_base_url || '').replace(/\/+$/, '')

  out.bilibili = Object.assign(
    {
      enabled: true,
      title: article.platforms?.bilibili?.title || article.title,
      desc: article.platforms?.bilibili?.desc || article.summary,
      tags: article.platforms?.bilibili?.tags || article.tags,
      cover: article.cover_16x9 || article.cover,
      video: '',
      srt: '',
      partition: '',
      pinned_comment: '',
      dynamic: '',
    },
    out.bilibili,
  )
  out.bilibili.title = out.bilibili.title || article.title
  out.bilibili.desc = out.bilibili.desc || article.summary
  out.bilibili.tags = normalizeTags(out.bilibili.tags)
  out.bilibili.cover = normalizeRef(out.bilibili.cover || article.cover_16x9 || article.cover)
  out.bilibili.video = normalizeRef(out.bilibili.video)
  out.bilibili.srt = normalizeRef(out.bilibili.srt)

  return out
}

export function parseArticle(filePath, options = {}) {
  const absPath = resolve(filePath)
  if (!existsSync(absPath)) throw new Error(`文章不存在：${absPath}`)
  if (extname(absPath).toLowerCase() !== '.md') throw new Error('只支持 .md 源稿')
  const raw = readFileSync(absPath, 'utf8').replace(/^\uFEFF/, '')
  const dir = dirname(absPath)

  let frontmatter = null
  let body = raw
  const fmMatch = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/)
  if (fmMatch) {
    try {
      const parsed = YAML.parse(fmMatch[1])
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        frontmatter = parsed
        body = raw.slice(fmMatch[0].length)
      }
    } catch (error) {
      throw new Error(`frontmatter 解析失败：${error.message}`)
    }
  }

  let legacy = null
  let meta = {
    title: '',
    summary: '',
    author: '',
    brand: '',
    date: '',
    tags: [],
    cover: '',
    cover_16x9: '',
    canonical: '',
    asset_base_url: '',
    platforms: {},
  }

  if (frontmatter) {
    meta = {
      title: String(frontmatter.title || '').trim(),
      summary: String(frontmatter.summary || frontmatter.digest || '').trim(),
      author: String(frontmatter.author || '').trim(),
      brand: String(frontmatter.brand || '').trim(),
      date: String(frontmatter.date || '').trim(),
      tags: normalizeTags(frontmatter.tags),
      cover: normalizeRef(frontmatter.cover || ''),
      cover_16x9: normalizeRef(frontmatter.cover_16x9 || ''),
      canonical: String(frontmatter.canonical || '').trim(),
      asset_base_url: String(frontmatter.asset_base_url || '').trim(),
      platforms: frontmatter.platforms && typeof frontmatter.platforms === 'object' ? frontmatter.platforms : {},
    }
    if (!meta.title) {
      // A leading H1 is a reasonable fallback when frontmatter forgot the title.
      const h1 = body.match(/^#\s+(.+)$/m)
      if (h1) meta.title = h1[1].trim()
    }
  } else {
    legacy = extractLegacyMeta(raw)
    if (legacy) {
      const picked = pickLegacyMedia(listLegacyMedia(dir))
      meta = {
        title: legacy.title,
        summary: legacy.summary,
        author: legacy.author,
        brand: '',
        date: '',
        tags: legacy.tags,
        cover: legacy.cover,
        cover_16x9: picked.wide || legacy.cover,
        canonical: '',
        asset_base_url: '',
        platforms: {
          csdn: {
            cover: picked.wide || legacy.cover,
          },
          bilibili: {
            video: legacy.video || picked.video || '',
            srt: legacy.srt || picked.srt || '',
            cover: picked.biliCover || picked.wide || legacy.cover || '',
          },
        },
      }
      body = legacy.body
    }
  }

  if (!meta.title) {
    const h1 = body.match(/^#\s+(.+)$/m)
    if (h1) meta.title = h1[1].trim()
  }
  if (!meta.title) meta.title = basename(absPath, extname(absPath))

  const config = options.config || null
  const brand = config ? getBrand(config, meta.brand) : null
  const author = meta.author || (brand ? brand.author : '')

  const imageOrder = []
  for (const match of body.matchAll(/^\s*【图\s*(\d+)\s*[｜|]\s*上传\s*`([^`]+)`\s*】\s*$/gm)) {
    imageOrder.push({ index: Number(match[1]), path: normalizeRef(match[2]), alt: `图 ${match[1]}` })
  }
  // Any inline placeholder form should also be listed, even if not standalone.
  for (const match of body.matchAll(/【图\s*(\d+)\s*[｜|]\s*上传\s*`([^`]+)`\s*】/g)) {
    const path = normalizeRef(match[2])
    if (!imageOrder.some((item) => item.index === Number(match[1]) && item.path === path)) {
      imageOrder.push({ index: Number(match[1]), path, alt: `图 ${match[1]}` })
    }
  }
  for (const match of body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const path = normalizeRef(match[2])
    if (/^(https?:)?\/\//i.test(path)) continue
    imageOrder.push({ index: imageOrder.length + 1, path, alt: match[1] || '' })
  }

  const article = {
    path: absPath,
    dir,
    relativePath: options.root ? relative(options.root, absPath).split(sep).join('/') : basename(absPath),
    id: Buffer.from(absPath).toString('base64url'),
    slug: slugify(frontmatter?.slug || basename(absPath)),
    raw,
    body,
    ...meta,
    author,
    brand: brand || null,
    brandId: meta.brand || (config ? config.defaultBrand : 'linzheng-shenyan'),
    legacy: Boolean(legacy),
    images: dedupeImages(imageOrder),
    mtimeMs: statSync(absPath).mtimeMs,
  }

  article.platforms = normalizePlatformOverrides(meta.platforms, article)
  return article
}

function dedupeImages(list) {
  const out = []
  for (const item of list) {
    const path = normalizeRef(item.path)
    if (!path) continue
    if (out.some((row) => row.path === path)) continue
    out.push({ index: out.length + 1, path, alt: item.alt || `图 ${out.length + 1}` })
  }
  return out
}

export function resolveAssetPath(article, ref) {
  if (!ref) return ''
  return /^([a-zA-Z]:[\\/]|\/)/.test(ref) ? resolve(ref) : resolve(article.dir, ref)
}

export function collectReferencedAssets(article) {
  const refs = new Set()
  const add = (value) => {
    const ref = normalizeRef(value)
    if (ref && !/^https?:\/\//i.test(ref)) refs.add(ref)
  }
  add(article.cover)
  add(article.cover_16x9)
  for (const img of article.images || []) add(img.path)
  for (const platform of Object.values(article.platforms || {})) {
    if (!platform || typeof platform !== 'object') continue
    add(platform.cover)
    add(platform.video)
    add(platform.srt)
  }
  return [...refs]
}

function isLikelyArticle(file, raw, frontmatterTitle) {
  if (frontmatterTitle) return true
  if (/^\s*\*\*主标题\*\*\s*[：:]/m.test(raw)) return true
  return false
}

export function listArticles(roots, options = {}) {
  const seen = new Set()
  const results = []
  const maxDepth = options.maxDepth ?? MAX_SCAN_DEPTH
  const maxFiles = options.maxFiles ?? MAX_SCAN_FILES

  function walk(dir, depth, root) {
    if (depth > maxDepth || results.length >= maxFiles) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (results.length >= maxFiles) return
      if (entry.name.startsWith('.') && entry.name !== '.') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        walk(full, depth + 1, root)
        continue
      }
      if (!entry.isFile()) continue
      const lower = entry.name.toLowerCase()
      if (!lower.endsWith('.md')) continue
      if (SKIP_FILES.has(lower)) continue
      if (seen.has(full)) continue
      let raw
      try {
        const st = statSync(full)
        if (st.size > 2 * 1024 * 1024) continue
        raw = readFileSync(full, 'utf8')
      } catch {
        continue
      }
      let fmTitle = ''
      const fm = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/)
      if (fm) {
        try {
          const parsed = YAML.parse(fm[1])
          if (parsed && typeof parsed === 'object' && parsed.title) fmTitle = String(parsed.title).trim()
        } catch {
          /* ignore invalid frontmatter while scanning */
        }
      }
      if (!isLikelyArticle(full, raw, fmTitle)) continue
      seen.add(full)
      try {
        const parsed = parseArticle(full, { root, config: options.config })
        results.push({
          id: parsed.id,
          path: parsed.path,
          relativePath: parsed.relativePath,
          title: parsed.title,
          summary: parsed.summary,
          author: parsed.author,
          brandId: parsed.brandId,
          slug: parsed.slug,
          updatedAt: parsed.mtimeMs,
          platforms: Object.fromEntries(
            Object.entries(parsed.platforms).map(([key, value]) => [key, { enabled: value.enabled !== false, title: value.title || parsed.title }]),
          ),
          imageCount: parsed.images.length,
          root: root || '',
        })
      } catch {
        /* one bad file must not break the list */
      }
    }
  }

  for (const root of roots || []) {
    const abs = resolve(String(root))
    if (!existsSync(abs)) continue
    try {
      if (!statSync(abs).isDirectory()) continue
    } catch {
      continue
    }
    walk(abs, 0, abs)
  }
  results.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0) || a.title.localeCompare(b.title))
  return results
}

export function decodeArticleId(id) {
  try {
    const path = Buffer.from(String(id), 'base64url').toString('utf8')
    if (!path || path.includes('\u0000')) return ''
    return path
  } catch {
    return ''
  }
}

export function resolveArticleInput(input, config) {
  const raw = String(input || '').trim()
  if (!raw) return ''
  const decoded = decodeArticleId(raw)
  const candidates = [raw, decoded].filter(Boolean)
  const roots = (config?.roots || []).map((item) => resolve(item))
  if (roots.length === 0) return ''
  for (const candidate of candidates) {
    if (!candidate.endsWith('.md')) continue
    const abs = resolve(candidate)
    if (!existsSync(abs)) continue
    const inRoot = roots.some((root) => abs === root || abs.startsWith(root + sep))
    if (!inRoot) continue
    return abs
  }
  return ''
}