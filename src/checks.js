import { existsSync, openSync, readSync, closeSync, statSync } from 'node:fs'
import { extname } from 'node:path'
import { resolveAssetPath } from './parser.js'

function readHead(file, length = 65536) {
  let fd
  try {
    fd = openSync(file, 'r')
    const buffer = Buffer.alloc(length)
    const bytes = readSync(fd, buffer, 0, length, 0)
    return buffer.subarray(0, bytes)
  } catch {
    return null
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {
        /* ignore */
      }
    }
  }
}

export function readImageSize(file) {
  const buffer = readHead(file)
  if (!buffer || buffer.length < 10) return null
  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at 16/20
  if (buffer.length >= 24 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), format: 'png' }
  }
  // GIF: GIF87a / GIF89a, little-endian width/height at 6/8
  if (buffer.subarray(0, 3).toString('ascii') === 'GIF' && buffer.length >= 10) {
    return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8), format: 'gif' }
  }
  // JPEG: scan SOF markers
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1
        continue
      }
      const marker = buffer[offset + 1]
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        offset += 2
        continue
      }
      if (offset + 4 >= buffer.length) break
      const length = buffer.readUInt16BE(offset + 2)
      const isSof = (marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)
      if (isSof && offset + 9 < buffer.length) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5), format: 'jpeg' }
      }
      if (length < 2) break
      offset += 2 + length
    }
  }
  return null
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '0B'
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
}

function imageInfo(article, ref) {
  const abs = resolveAssetPath(article, ref)
  if (!abs || !existsSync(abs)) return { ref, abs, exists: false }
  let size = 0
  try {
    size = statSync(abs).size
  } catch {
    size = 0
  }
  const dims = readImageSize(abs)
  return { ref, abs, exists: true, size, dims, ext: extname(abs).toLowerCase() }
}

function ratioOf(dims) {
  if (!dims || !dims.width || !dims.height) return null
  return dims.width / dims.height
}

export function runChecks({ article, config, brand, bodyStats }) {
  const items = []
  const add = (id, level, title, detail = '') => items.push({ id, level, title, detail })
  const stats = bodyStats || { li: 0, p: 0, headings: 0, codeBlocks: 0, inlineCode: 0, quotes: 0, images: 0, tables: 0, links: 0 }
  const body = article.body || ''
  const raw = article.raw || body

  // 1. Rendering structure
  const looksLikeList = /^\s*(?:[-*+]|\d+\.)\s+\S/m.test(body)
  if (looksLikeList) {
    if (stats.li > 0) add('render.lists', 'pass', '列表结构渲染通过', `识别 ${stats.li} 个列表项`)
    else add('render.lists', 'error', '列表未渲染成 <li>', '源稿包含列表语法，但公众号 HTML 未识别出列表，粘贴后可能出现断行')
  } else {
    add('render.lists', 'pass', '列表结构检查通过', '源稿未使用列表')
  }

  const looksLikeCode = /(^|\n)(```|~~~)|^\s{4}\S/m.test(body)
  if (looksLikeCode) {
    if (stats.codeBlocks > 0) add('render.code', 'pass', '代码块渲染通过', `识别 ${stats.codeBlocks} 个代码块`)
    else add('render.code', 'error', '代码块未渲染成块', '源稿包含代码块，但公众号 HTML 未识别')
  } else {
    add('render.code', 'pass', '代码块检查通过', '源稿未使用代码块')
  }

  if (article.images.length > 0) add('render.placeholders', 'pass', '正文图片位齐全', `${article.images.length} 个图片位`)
  else add('render.placeholders', 'pass', '正文图片位检查通过', '未使用正文图片')

  // 2. WeChat metadata
  const wxTitle = article.platforms.wechat.title || article.title || ''
  if (!wxTitle) add('wechat.title', 'error', '公众号标题为空', '请填写 frontmatter 的 title 或 platforms.wechat.title')
  else if (wxTitle.length > 30) add('wechat.title', 'warn', '公众号标题偏长', `${wxTitle.length} 字，建议 ≤30 字（列表页可能截断）`)
  else add('wechat.title', 'pass', '公众号标题长度通过', `${wxTitle.length} 字`)

  const digest = (article.platforms.wechat.digest || article.summary || '').replace(/\s+/g, '')
  if (!digest) add('wechat.digest', 'warn', '公众号摘要未填写', '建议补一段 ≤120 字的摘要')
  else if (digest.length > 120) add('wechat.digest', 'warn', '公众号摘要偏长', `${digest.length} 字，建议 ≤120 字`)
  else add('wechat.digest', 'pass', '公众号摘要长度通过', `${digest.length} 字`)

  const externalLinks = (body.match(/https?:\/\/[^\s)）]+/g) || []).length
  if (externalLinks > 0) add('wechat.links', 'warn', '公众号正文含外链', `${externalLinks} 个链接；公众号正文对站外链接有展示限制，发布前确认`)
  else add('wechat.links', 'pass', '公众号正文无外链', '')

  // 3. Brand compliance
  const banned = [...new Set([...(brand?.bannedWords || []), ...(config?.bannedWords || []), ...(article.bannedWords || [])].map((x) => String(x).trim()).filter(Boolean))]
  const hits = banned.filter((word) => raw.includes(word))
  if (hits.length > 0) add('brand.banned', 'error', '命中品牌禁用词', hits.slice(0, 5).join('、'))
  else if (banned.length === 0) add('brand.banned', 'pass', '品牌禁用词检查通过', '未配置禁用词；可在 config.json 的 bannedWords 中添加真实姓名/公司名')
  else add('brand.banned', 'pass', '品牌禁用词检查通过', `已检查 ${banned.length} 个词`)

  const signature = brand?.signature || ''
  if (signature && raw.includes(signature)) add('brand.signature', 'pass', '品牌署名出现', signature)
  else if (signature) add('brand.signature', 'warn', '正文未出现统一署名', `建议在文末或作者区使用「${signature}」`)
  else add('brand.signature', 'pass', '品牌署名检查通过', '')

  const entities = [...new Set([...(config?.forbiddenEntities || []), ...(brand?.forbiddenEntities || [])].map((x) => String(x).trim()).filter(Boolean))]
  const entityHits = entities.filter((word) => raw.includes(word))
  if (entityHits.length > 0) add('brand.entities', 'error', '命中禁止混用的主体名称', entityHits.slice(0, 5).join('、'))
  else add('brand.entities', 'pass', '主体口径检查通过', entities.length ? `已检查 ${entities.length} 项` : '未配置额外主体禁词')

  // 4. CSDN
  const csdn = article.platforms.csdn
  if ((csdn.tags || []).length === 0) add('csdn.tags', 'warn', 'CSDN 标签未设置', '建议 3～5 个标签')
  else if (csdn.tags.length > 5) add('csdn.tags', 'warn', 'CSDN 标签偏多', `${csdn.tags.length} 个，建议 ≤5 个`)
  else add('csdn.tags', 'pass', 'CSDN 标签数量通过', `${csdn.tags.length} 个`)
  const csdnSummary = (csdn.summary || '').replace(/\s+/g, '')
  if (!csdnSummary) add('csdn.summary', 'warn', 'CSDN 摘要未填写', '建议补写摘要')
  else if (csdnSummary.length > 120) add('csdn.summary', 'warn', 'CSDN 摘要偏长', `${csdnSummary.length} 字，建议 ≤120 字`)
  else add('csdn.summary', 'pass', 'CSDN 摘要长度通过', `${csdnSummary.length} 字`)

  // 5. Bilibili
  const bili = article.platforms.bilibili
  const biliTitle = bili.title || article.title || ''
  if (biliTitle.length > 80) add('bilibili.title', 'warn', 'B站标题偏长', `${biliTitle.length} 字，建议 ≤80 字`)
  else add('bilibili.title', 'pass', 'B站标题长度通过', `${biliTitle.length} 字`)

  // 6. Body images
  if (article.images.length > 0) {
    const missing = []
    const heavy = []
    for (const img of article.images) {
      const info = imageInfo(article, img.path)
      if (!info.exists) {
        missing.push(img.path)
        continue
      }
      if (info.size > 10 * 1024 * 1024) heavy.push(`${img.path}（${formatBytes(info.size)}）`)
    }
    if (missing.length) add('assets.images', 'error', '正文图片缺失', missing.join('、'))
    else add('assets.images', 'pass', '正文图片文件齐全', `${article.images.length} 张`)
    if (heavy.length) add('assets.images.size', 'warn', '正文图片体积偏大', heavy.join('、'))
  } else {
    add('assets.images', 'pass', '正文图片检查通过', '未使用正文图片')
  }

  // 7. Covers
  const coverRefs = new Set()
  if (article.platforms.wechat.enabled !== false && article.platforms.wechat.cover) coverRefs.add(article.platforms.wechat.cover)
  if (article.platforms.csdn.enabled !== false && article.platforms.csdn.cover) coverRefs.add(article.platforms.csdn.cover)
  if (article.platforms.bilibili.enabled !== false && article.platforms.bilibili.cover) coverRefs.add(article.platforms.bilibili.cover)
  if (coverRefs.size === 0) {
    add('assets.covers', 'warn', '未配置封面图', '公众号/CSDN/B站都建议准备封面')
  }
  for (const ref of coverRefs) {
    const info = imageInfo(article, ref)
    if (!info.exists) {
      add(`assets.cover:${ref}`, 'error', '封面文件缺失', ref)
      continue
    }
    const dims = info.dims
    const ratio = ratioOf(dims)
    const isWechatCover = ref === article.platforms.wechat.cover
    if (isWechatCover) {
      if (dims && (dims.width < 900 || dims.height < 383)) add(`assets.cover:${ref}`, 'warn', '公众号封面尺寸偏小', `${dims.width}×${dims.height}，建议 ≥900×383`)
      else if (ratio && (ratio < 1.9 || ratio > 2.8)) add(`assets.cover:${ref}`, 'warn', '公众号封面比例偏离', `${dims.width}×${dims.height}，推荐 2.35:1（900×383）`)
      else add(`assets.cover:${ref}`, 'pass', '封面检查通过', dims ? `${dims.width}×${dims.height} · ${formatBytes(info.size)}` : formatBytes(info.size))
    } else {
      if (dims && (dims.width < 1200 || dims.height < 675)) add(`assets.cover:${ref}`, 'warn', '封面分辨率偏低', `${dims.width}×${dims.height}，建议 ≥1200×675（16:9）`)
      else if (ratio && (ratio < 1.45 || ratio > 1.9)) add(`assets.cover:${ref}`, 'warn', '封面比例不是 16:9', `${dims.width}×${dims.height}`)
      else add(`assets.cover:${ref}`, 'pass', '封面检查通过', dims ? `${dims.width}×${dims.height} · ${formatBytes(info.size)}` : formatBytes(info.size))
    }
    if (info.size > 5 * 1024 * 1024) add(`assets.cover.size:${ref}`, 'warn', '封面文件偏大', `${formatBytes(info.size)}，建议 <5MB`)
  }

  // 8. Bilibili media
  if (bili.enabled !== false) {
    if (!bili.video) add('bilibili.video', 'warn', '未配置 B站视频文件', 'v0.1 不自动上传视频，发布时手动上传即可')
    else {
      const abs = resolveAssetPath(article, bili.video)
      if (!abs || !existsSync(abs)) add('bilibili.video', 'error', 'B站视频文件缺失', bili.video)
      else {
        const size = statSync(abs).size
        add('bilibili.video', 'pass', 'B站视频文件存在', `${bili.video} · ${formatBytes(size)}`)
      }
    }
    if (!bili.srt) add('bilibili.srt', 'warn', '未配置 B站字幕文件', '如需要外挂字幕，请在 platforms.bilibili.srt 中配置')
    else {
      const abs = resolveAssetPath(article, bili.srt)
      if (!abs || !existsSync(abs)) add('bilibili.srt', 'error', 'B站字幕文件缺失', bili.srt)
      else add('bilibili.srt', 'pass', 'B站字幕文件存在', bili.srt)
    }
  }

  const summary = {
    pass: items.filter((item) => item.level === 'pass').length,
    warn: items.filter((item) => item.level === 'warn').length,
    error: items.filter((item) => item.level === 'error').length,
  }
  return { ok: summary.error === 0, summary, items }
}