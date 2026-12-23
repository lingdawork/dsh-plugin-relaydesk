import test from 'node:test'
import assert from 'node:assert/strict'
import { parseArticle } from '../src/parser.js'
import { renderWechatHtml } from '../src/markdown.js'
import { loadConfig } from '../src/config.js'
import { makeWorkspace } from './helpers.mjs'

test('parses frontmatter, merges platform overrides and extracts image placeholders', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  const article = parseArticle(`${dir}/article.md`, { config, root: dir })
  assert.equal(article.title, '测试文章标题')
  assert.equal(article.slug, 'test-article')
  assert.equal(article.author, '林正')
  assert.deepEqual(article.tags, ['DeepSeek Harness', '开源', '效率工具'])
  assert.equal(article.platforms.csdn.title, 'CSDN 测试标题')
  assert.equal(article.platforms.bilibili.title, 'B站测试标题')
  assert.equal(article.images.length, 1)
  assert.equal(article.images[0].path, '素材/body.png')
  assert.ok(!article.body.includes('title: "测试文章标题"'))
})

test('renders WeChat HTML with inline styles, lists, nested lists, code, tables and image placeholder', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  const article = parseArticle(`${dir}/article.md`, { config, root: dir })
  const result = renderWechatHtml(article.body, { brand: article.brand, footer: false })
  const html = result.html

  assert.ok(!html.includes('<style'))
  assert.ok(!html.includes('class='))
  assert.equal((html.match(/<li /g) || []).length, 4)
  assert.equal((html.match(/<ul /g) || []).length, 2)
  assert.ok(html.includes('font-weight:700'))
  assert.ok(html.includes('<pre style='))
  assert.ok(html.includes('<blockquote style='))
  assert.ok(html.includes('<table style='))
  assert.ok(html.includes('发布时请在此处上传'))
  assert.equal((html.match(/发布时请在此处上传/g) || []).length, 1)
  assert.equal(result.stats.li, 4)
  assert.equal(result.stats.images, 1)
  assert.equal(result.stats.codeBlocks, 1)
  assert.equal(result.stats.inlineCode, 1)
  assert.equal(result.stats.tables, 1)
  assert.ok(!html.includes('<p style="font-size:16px;line-height:1.85;color:#2B2F36;margin:0 0 16px;letter-spacing:0.3px;"><section'))
})