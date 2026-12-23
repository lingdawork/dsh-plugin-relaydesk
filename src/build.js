import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { getBrand, exportsDir } from './config.js'
import { parseArticle, collectReferencedAssets, resolveAssetPath } from './parser.js'
import { renderWechatHtml } from './markdown.js'
import { runChecks } from './checks.js'
import { createZip } from './zip.js'
import {
  renderStandaloneWechatHtml,
  generateCsdnMarkdown,
  generateBilibiliMarkdown,
  generateOverviewMarkdown,
  generateCheckReport,
  localTimestamp,
} from './platforms.js'

const PLUGIN_VERSION = (() => {
  try {
    return String(createRequire(import.meta.url)('../package.json').version || '0.0.0')
  } catch {
    return '0.0.0'
  }
})()

const MAX_PACKAGE_BYTES = 512 * 1024 * 1024
const MAX_PACKAGE_FILES = 500

function walkFiles(dir, prefix = '', depth = 0, out = []) {
  if (depth > 3 || out.length > MAX_PACKAGE_FILES) return out
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (out.length > MAX_PACKAGE_FILES) break
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) walkFiles(full, rel, depth + 1, out)
    else if (entry.isFile()) out.push({ abs: full, name: rel })
  }
  return out
}

export function loadArticleForBuild(filePath, config) {
  const article = parseArticle(filePath, { config })
  const brand = getBrand(config, article.brandId)
  article.brand = brand
  return { article, brand }
}

export function buildArticle({ filePath, config, now = new Date() }) {
  const { article, brand } = loadArticleForBuild(filePath, config)
  const generatedAt = localTimestamp(now)
  const wechat = renderWechatHtml(article.body, {
    brand,
    theme: article.platforms.wechat.theme || brand.wechatTheme,
    footer: false,
  })
  const checks = runChecks({ article, config, brand, bodyStats: wechat.stats })
  const slug = article.slug
  const names = {
    wechatHtml: `01-公众号-${slug}-可粘贴版.html`,
    csdnMd: `02-CSDN-${slug}.md`,
    bilibiliMd: `03-B站-${slug}-发布文案.md`,
    overviewMd: '00-发布总览.md',
    checkReport: '发布检查报告.md',
    publishJson: 'publish.json',
  }
  const overviewMd = generateOverviewMarkdown({ article, outputs: wechat, checks, generatedAt, files: names })
  const checkReport = generateCheckReport({ article, checks, generatedAt })
  const wechatHtml = renderStandaloneWechatHtml({ article, bodyHtml: wechat.html, theme: wechat.theme, generatedAt })
  const csdnMd = generateCsdnMarkdown({ article })
  const bilibiliMd = generateBilibiliMarkdown({ article })
  const publishJson = {
    schema: 1,
    generator: `dsh-plugin-relaydesk@${PLUGIN_VERSION}`,
    generatedAt,
    article: {
      title: article.title,
      slug: article.slug,
      path: article.path,
      summary: article.summary,
      author: article.author,
      brandId: article.brandId,
      date: article.date,
      tags: article.tags,
      cover: article.cover,
      cover_16x9: article.cover_16x9,
      canonical: article.canonical,
      legacySource: article.legacy,
      images: article.images,
      platforms: article.platforms,
    },
    checks,
    stats: wechat.stats,
    files: names,
  }
  const docs = {
    [names.wechatHtml]: wechatHtml,
    [names.csdnMd]: csdnMd,
    [names.bilibiliMd]: bilibiliMd,
    [names.overviewMd]: overviewMd,
    [names.checkReport]: checkReport,
    [names.publishJson]: JSON.stringify(publishJson, null, 2) + '\n',
  }
  return {
    article,
    brand,
    checks,
    stats: wechat.stats,
    theme: wechat.theme,
    previewHtml: wechat.html,
    generatedAt,
    names,
    docs,
  }
}

export function writeBuildDocuments(build, outDir) {
  mkdirSync(outDir, { recursive: true })
  const written = []
  for (const [name, content] of Object.entries(build.docs)) {
    const target = join(outDir, name)
    writeFileSync(target, content, 'utf8')
    written.push(target)
  }
  return written
}

export function collectPackageEntries(build) {
  const { article } = build
  const entries = []
  const added = new Set()
  let total = 0

  const addFile = (abs, name) => {
    if (!abs || !existsSync(abs)) return
    try {
      if (!statSync(abs).isFile()) return
    } catch {
      return
    }
    const cleanName = String(name).replace(/\\/g, '/').replace(/^\/+/, '')
    if (!cleanName || added.has(cleanName)) return
    if (entries.length >= MAX_PACKAGE_FILES) return
    const st = statSync(abs)
    if (total + st.size > MAX_PACKAGE_BYTES) return
    const data = readFileSync(abs)
    total += data.length
    added.add(cleanName)
    entries.push({ name: cleanName, data, mtimeMs: st.mtimeMs })
  }

  // Documents
  for (const [name, content] of Object.entries(build.docs)) {
    addFileFromBuffer(entries, name, Buffer.from(content, 'utf8'))
    added.add(name)
  }

  // Referenced assets
  for (const ref of collectReferencedAssets(article)) {
    const abs = resolveAssetPath(article, ref)
    let name = ref
    if (abs.startsWith(article.dir + sep)) name = relative(article.dir, abs).split(sep).join('/')
    else name = `素材/${basename(abs)}`
    addFile(abs, name)
  }

  // Whole asset folders (the user's release-package convention)
  for (const folder of ['素材', '视频', '头像']) {
    const absDir = join(article.dir, folder)
    if (!existsSync(absDir)) continue
    for (const item of walkFiles(absDir, folder)) addFile(item.abs, item.name)
  }

  return { entries, totalBytes: total }
}

function addFileFromBuffer(entries, name, data) {
  entries.push({ name, data, mtimeMs: Date.now() })
}

export function exportPackage({ filePath, config, now = new Date() }) {
  const build = buildArticle({ filePath, config, now })
  const dir = join(exportsDir(), build.article.slug)
  const written = writeBuildDocuments(build, dir)
  const { entries, totalBytes } = collectPackageEntries(build)
  const zip = createZip(entries)
  mkdirSync(dirname(dir), { recursive: true })
  const zipName = `${build.article.slug}-发布包.zip`
  const zipPath = join(exportsDir(), zipName)
  writeFileSync(zipPath, zip)
  return {
    ...build,
    outputDir: dir,
    writtenFiles: written,
    zipPath,
    zipName,
    zipSize: zip.length,
    packageEntries: entries.map((entry) => ({ name: entry.name, size: entry.data.length })),
    packageBytes: totalBytes,
  }
}