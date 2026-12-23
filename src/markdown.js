import MarkdownIt from 'markdown-it'

const md = new MarkdownIt({
  html: false,
  linkify: false,
  breaks: false,
  typographer: false,
})

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildTheme(brand, options = {}) {
  const colors = Object.assign(
    {
      ink: '#111418',
      teal: '#0F4C5C',
      paper: '#F5F2EA',
      orange: '#E36414',
    },
    brand?.colors || {},
  )
  return {
    name: options.theme || brand?.wechatTheme || 'brand-ink',
    brandName: brand?.name || '林正深研',
    signature: brand?.signature || '林正｜林正深研',
    ink: colors.ink,
    teal: colors.teal,
    paper: colors.paper,
    orange: colors.orange,
    text: '#2B2F36',
    muted: '#6B7280',
    line: '#E3DED2',
    codeBg: colors.ink,
    codeFg: '#F5F2EA',
    font: "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif",
    mono: "Menlo,Monaco,Consolas,'Liberation Mono','Courier New',monospace",
  }
}

function normalizeMarkdownForWechat(body) {
  // Convert the hand-written placeholder syntax into standard Markdown images
  // before parsing, because backticks inside the placeholder would otherwise be
  // tokenized as inline code.
  return String(body || '')
    .replace(/【图\s*(\d+)\s*[｜|]\s*上传\s*`([^`]+)`\s*】/g, (_, index, path) => `![图 ${index}](${path})`)
    .replace(/^\s*---\s*$/gm, '\n---\n')
}

function placeholderHtml({ index, label, path, theme }) {
  const shown = path.length > 72 ? `${path.slice(0, 36)}…${path.slice(-30)}` : path
  const number = index ? `图 ${index}` : '图片位'
  return (
    `<section style="margin:20px 0;padding:22px 14px;border:1px dashed ${theme.teal};border-radius:8px;` +
    `background:${theme.paper};text-align:center;color:${theme.teal};font-size:14px;line-height:1.7;">` +
    `<strong style="display:block;margin-bottom:4px;color:${theme.ink};font-size:15px;">${escapeHtml(number)}${label ? ` · ${escapeHtml(label)}` : ''}</strong>` +
    `<span style="display:block;color:${theme.teal};font-size:13px;">发布时请在此处上传：</span>` +
    `<code style="display:inline-block;margin-top:6px;padding:2px 6px;border-radius:4px;background:#FFFFFF;color:${theme.orange};` +
    `font-family:${theme.mono};font-size:12px;word-break:break-all;">${escapeHtml(shown)}</code>` +
    `</section>`
  )
}

/**
 * Render Markdown into WeChat-friendly HTML.
 * Every element carries inline styles; no <style>, no class, no external CSS.
 */
export function renderWechatHtml(markdown, options = {}) {
  const theme = buildTheme(options.brand, { theme: options.theme })
  const source = normalizeMarkdownForWechat(markdown)
  const imageUrls = options.imageUrls && typeof options.imageUrls === 'object' ? options.imageUrls : null
  const tokens = md.parse(source, {})
  const stats = { li: 0, p: 0, headings: 0, codeBlocks: 0, inlineCode: 0, quotes: 0, images: 0, tables: 0, links: 0 }
  let imageCounter = 0
  let listItemDepth = 0
  const liParagraphCounts = []

  const styles = {
    h1: `font-size:24px;line-height:1.4;font-weight:700;color:${theme.ink};margin:30px 0 16px;`,
    h2: `font-size:21px;line-height:1.45;font-weight:700;color:${theme.ink};margin:34px 0 14px;padding-left:10px;border-left:4px solid ${theme.teal};`,
    h3: `font-size:18px;line-height:1.5;font-weight:700;color:${theme.teal};margin:26px 0 11px;`,
    h4: `font-size:16px;line-height:1.55;font-weight:700;color:${theme.ink};margin:22px 0 9px;`,
    p: `font-size:16px;line-height:1.85;color:${theme.text};margin:0 0 16px;letter-spacing:0.3px;`,
    pQuote: `font-size:15px;line-height:1.8;color:#3A3F45;margin:0 0 8px;letter-spacing:0.2px;`,
    strong: `font-weight:700;color:${theme.ink};`,
    em: `font-style:italic;`,
    del: `text-decoration:line-through;color:${theme.muted};`,
    a: `color:${theme.teal};text-decoration:underline;word-break:break-all;`,
    inlineCode:
      `font-family:${theme.mono};font-size:13px;color:${theme.orange};background:#F0F2F4;` +
      `padding:2px 5px;border-radius:4px;word-break:break-all;`,
    pre:
      `margin:18px 0;padding:14px 16px;border-radius:8px;background:${theme.codeBg};color:${theme.codeFg};` +
      `font-size:13px;line-height:1.7;overflow-x:auto;white-space:pre-wrap;word-break:break-word;`,
    preCode: `font-family:${theme.mono};font-size:13px;line-height:1.7;color:${theme.codeFg};background:transparent;white-space:pre-wrap;word-break:break-word;`,
    blockquote:
      `margin:18px 0;padding:12px 16px;border-left:3px solid ${theme.teal};border-radius:0 6px 6px 0;` +
      `background:${theme.paper};color:#3A3F45;`,
    ul: (nested) =>
      `margin:${nested ? '6px 0' : '0 0 18px'};padding-left:24px;list-style-type:disc;color:${theme.text};`,
    ol: (nested) =>
      `margin:${nested ? '6px 0' : '0 0 18px'};padding-left:24px;list-style-type:decimal;color:${theme.text};`,
    li: `margin:6px 0;line-height:1.8;color:${theme.text};font-size:16px;`,
    hr: `border:none;border-top:1px solid ${theme.line};margin:28px 0;height:0;`,
    table: `width:100%;border-collapse:collapse;margin:18px 0;font-size:14px;line-height:1.65;color:${theme.text};`,
    th: `border:1px solid ${theme.line};background:${theme.paper};padding:8px 10px;text-align:left;font-weight:700;color:${theme.ink};`,
    td: `border:1px solid ${theme.line};padding:8px 10px;vertical-align:top;color:${theme.text};`,
  }

  function renderInline(children) {
    let out = ''
    for (const token of children || []) {
      switch (token.type) {
        case 'text':
          out += token.content
            .split('\n')
            .map((line) => escapeHtml(line))
            .join('<br>')
          break
        case 'strong_open':
          out += `<strong style="${styles.strong}">`
          break
        case 'strong_close':
          out += '</strong>'
          break
        case 'em_open':
          out += `<em style="${styles.em}">`
          break
        case 'em_close':
          out += '</em>'
          break
        case 's_open':
          out += `<s style="${styles.del}">`
          break
        case 's_close':
          out += '</s>'
          break
        case 'code_inline':
          stats.inlineCode += 1
          out += `<code style="${styles.inlineCode}">${escapeHtml(token.content)}</code>`
          break
        case 'softbreak':
          out += '\n'
          break
        case 'hardbreak':
          out += '<br>'
          break
        case 'link_open': {
          stats.links += 1
          const href = token.attrGet('href') || '#'
          out += `<a href="${escapeHtml(href)}" style="${styles.a}">`
          break
        }
        case 'link_close':
          out += '</a>'
          break
        case 'image': {
          stats.images += 1
          imageCounter += 1
          let src = token.attrGet('src') || ''
          try {
            src = decodeURIComponent(src)
          } catch {
            /* leave percent-encoded URLs untouched */
          }
          const alt = token.content || ''
          let index = 0
          const altMatch = String(alt).match(/图\s*(\d+)/)
          if (altMatch) index = Number(altMatch[1])
          else index = imageCounter
          const uploaded = imageUrls
            ? imageUrls[src] || imageUrls[src.replace(/^\.\//, '')] || null
            : null
          if (uploaded) {
            out +=
              `<section style="margin:20px 0;text-align:center;">` +
              `<img src="${escapeHtml(uploaded)}" alt="${escapeHtml(alt || `图 ${index}`)}" ` +
              `style="display:block;max-width:100%;height:auto;margin:0 auto;border-radius:6px;">` +
              `</section>`
          } else {
            out += placeholderHtml({ index, label: '', path: src, theme })
          }
          break
        }
        case 'html_inline':
          out += escapeHtml(token.content)
          break
        default:
          if (token.content) out += escapeHtml(token.content)
          break
      }
    }
    return out
  }

  function renderBlock(tokens) {
    let out = ''
    const listStack = []
    let imageOnlyParagraph = false
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i]
      switch (token.type) {
        case 'inline':
          out += renderInline(token.children)
          break
        case 'heading_open': {
          stats.headings += 1
          const tag = token.tag || 'h2'
          const style = styles[tag] || styles.h2
          out += `<${tag} style="${style}">`
          if (tokens[i + 1]?.type === 'inline') {
            out += renderInline(tokens[i + 1].children)
            i += 1
          }
          out += `</${tag}>`
          break
        }
        case 'heading_close':
          break
        case 'paragraph_open': {
          if (listItemDepth > 0) {
            const count = liParagraphCounts.length ? liParagraphCounts[liParagraphCounts.length - 1] : 0
            if (count > 0) out += '<br>'
            liParagraphCounts[liParagraphCounts.length - 1] = count + 1
          } else {
            const next = tokens[i + 1]
            if (next && next.type === 'inline' && Array.isArray(next.children) && next.children.length === 1 && next.children[0].type === 'image') {
              // A standalone image already renders as a block-level placeholder.
              imageOnlyParagraph = true
              break
            }
            stats.p += 1
            const style = quoteDepth > 0 ? styles.pQuote : styles.p
            out += `<p style="${style}">`
          }
          break
        }
        case 'paragraph_close':
          if (imageOnlyParagraph) imageOnlyParagraph = false
          else if (listItemDepth === 0) out += '</p>'
          break
        case 'bullet_list_open':
        case 'ordered_list_open': {
          const nested = listStack.length > 0
          const tag = token.type === 'bullet_list_open' ? 'ul' : 'ol'
          const style = tag === 'ul' ? styles.ul(nested) : styles.ol(nested)
          out += `<${tag} style="${style}">`
          listStack.push(tag)
          break
        }
        case 'bullet_list_close':
        case 'ordered_list_close': {
          const tag = listStack.pop() || (token.type === 'bullet_list_close' ? 'ul' : 'ol')
          out += `</${tag}>`
          break
        }
        case 'list_item_open':
          stats.li += 1
          listItemDepth += 1
          liParagraphCounts.push(0)
          out += `<li style="${styles.li}">`
          break
        case 'list_item_close':
          listItemDepth = Math.max(0, listItemDepth - 1)
          liParagraphCounts.pop()
          out += '</li>'
          break
        case 'blockquote_open':
          stats.quotes += 1
          quoteDepth += 1
          out += `<blockquote style="${styles.blockquote}">`
          break
        case 'blockquote_close':
          quoteDepth = Math.max(0, quoteDepth - 1)
          out += '</blockquote>'
          break
        case 'fence':
        case 'code_block': {
          stats.codeBlocks += 1
          out += `<pre style="${styles.pre}"><code style="${styles.preCode}">${escapeHtml(token.content.replace(/\n$/, ''))}</code></pre>`
          break
        }
        case 'hr':
          out += `<hr style="${styles.hr}">`
          break
        case 'table_open':
          stats.tables += 1
          out += `<table style="${styles.table}"><tbody>`
          break
        case 'table_close':
          out += '</tbody></table>'
          break
        case 'thead_open':
        case 'thead_close':
        case 'tbody_open':
        case 'tbody_close':
          break
        case 'tr_open':
          out += '<tr>'
          break
        case 'tr_close':
          out += '</tr>'
          break
        case 'th_open':
          out += `<th style="${styles.th}">`
          if (tokens[i + 1]?.type === 'inline') {
            out += renderInline(tokens[i + 1].children)
            i += 1
          }
          break
        case 'th_close':
          out += '</th>'
          break
        case 'td_open':
          out += `<td style="${styles.td}">`
          if (tokens[i + 1]?.type === 'inline') {
            out += renderInline(tokens[i + 1].children)
            i += 1
          }
          break
        case 'td_close':
          out += '</td>'
          break
        default:
          break
      }
    }
    return out
  }

  // quoteDepth must exist before block rendering starts
  let quoteDepth = 0
  const html = renderBlock(tokens)
  if (options.footer !== false && options.brand?.footer) {
    const footer = `<p style="${styles.p}color:${theme.muted};font-size:14px;">${escapeHtml(options.brand.footer)}</p>`
    return { html: `${html}\n${footer}`, stats, theme }
  }
  return { html, stats, theme }
}

/**
 * Transform local image placeholders into standard Markdown images for CSDN.
 * When an asset base URL is supplied, local files under 素材/ are rewritten to
 * raw URLs; otherwise relative paths stay intact so the author can upload them.
 */
export function renderCsdnBody(body, options = {}) {
  const base = String(options.assetBaseUrl || '').replace(/\/+$/, '')
  let out = String(body || '').replace(
    /【图\s*(\d+)\s*[｜|]\s*上传\s*`([^`]+)`\s*】/g,
    (_, index, path) => {
      const clean = String(path).replace(/^\.\//, '')
      const src = base ? `${base}/${clean.replace(/^素材\//, '')}` : clean
      return `![图 ${index}](${src})`
    },
  )
  if (base) {
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (full, alt, src) => {
      if (/^(https?:)?\/\//i.test(src) || src.startsWith('data:')) return full
      const clean = src.replace(/^\.\//, '')
      return `![${alt}](${base}/${clean.replace(/^素材\//, '')})`
    })
  }
  return out.trim()
}