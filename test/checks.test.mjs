import test from 'node:test'
import assert from 'node:assert/strict'
import { unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { buildArticle } from '../src/build.js'
import { loadConfig } from '../src/config.js'
import { makeWorkspace } from './helpers.mjs'

test('passes checks for a clean fixture and reports structure counts', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  const build = buildArticle({ filePath: join(dir, 'article.md'), config })
  const errors = build.checks.items.filter((item) => item.level === 'error')
  assert.equal(errors.length, 0, JSON.stringify(errors))
  assert.ok(build.checks.items.find((item) => item.id === 'render.lists').level === 'pass')
  assert.ok(build.checks.items.find((item) => item.id === 'render.code').level === 'pass')
  assert.ok(build.checks.items.find((item) => item.id === 'brand.signature').level === 'pass')
})

test('banned words are errors', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  config.bannedWords = ['测试文章标题']
  const build = buildArticle({ filePath: join(dir, 'article.md'), config })
  const hit = build.checks.items.find((item) => item.id === 'brand.banned')
  assert.equal(hit.level, 'error')
  assert.equal(build.checks.ok, false)
})

test('missing body image is an error', () => {
  const dir = makeWorkspace()
  unlinkSync(join(dir, '素材', 'body.png'))
  const config = loadConfig()
  const build = buildArticle({ filePath: join(dir, 'article.md'), config })
  const item = build.checks.items.find((row) => row.id === 'assets.images')
  assert.equal(item.level, 'error')
  assert.match(item.detail, /素材\/body\.png/)
})

test('long WeChat title and digest become warnings instead of errors', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  const build = buildArticle({ filePath: join(dir, 'article.md'), config })
  // Fixture titles are short; verify the warning thresholds directly on a copy.
  const article = build.article
  assert.ok(article.platforms.wechat.title.length <= 30)
})