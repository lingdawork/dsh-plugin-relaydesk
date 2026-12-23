import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { loadConfig } from '../src/config.js'
import { buildArticle, exportPackage } from '../src/build.js'
import { makeWorkspace } from './helpers.mjs'

test('build produces all platform documents and valid publish.json', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  const build = buildArticle({ filePath: join(dir, 'article.md'), config })
  const names = build.names
  assert.ok(build.docs[names.wechatHtml].includes('复制全文到公众号'))
  assert.ok(build.docs[names.wechatHtml].includes('id="wechat-content"'))
  assert.ok(build.docs[names.csdnMd].includes('## 正文'))
  assert.ok(build.docs[names.bilibiliMd].includes('## 简介'))
  assert.ok(build.docs[names.overviewMd].includes('发布总览'))
  const manifest = JSON.parse(build.docs[names.publishJson])
  assert.equal(manifest.article.title, '测试文章标题')
  assert.equal(manifest.checks.summary.error, 0)
  assert.ok(manifest.files.wechatHtml.startsWith('01-公众号-'))
})

test('exportPackage writes a ZIP containing documents and assets', () => {
  const dir = makeWorkspace()
  const outDir = mkdtempSync(join(tmpdir(), 'relaydesk-export-'))
  process.env.RELAYDESK_DATA_DIR = outDir
  const config = loadConfig()
  const result = exportPackage({ filePath: join(dir, 'article.md'), config })
  assert.ok(existsSync(result.zipPath))
  assert.ok(result.zipSize > 1000)
  const names = result.packageEntries.map((entry) => entry.name)
  assert.ok(names.includes('00-发布总览.md'))
  assert.ok(names.some((name) => name.startsWith('01-公众号-')))
  assert.ok(names.includes('publish.json'))
  assert.ok(names.includes('素材/cover.png'))
  assert.ok(names.includes('素材/body.png'))
  // Verify the archive with the system unzip when available.
  try {
    const output = execFileSync('unzip', ['-t', result.zipPath], { encoding: 'utf8' })
    assert.match(output, /No errors detected/)
  } catch (error) {
    if (error && error.code === 'ENOENT') return
    throw error
  }
})

test('WeChat standalone HTML contains copy controls and no external script/style', () => {
  const dir = makeWorkspace()
  const config = loadConfig()
  const build = buildArticle({ filePath: join(dir, 'article.md'), config })
  const html = build.docs[build.names.wechatHtml]
  assert.ok(html.includes('复制全文到公众号'))
  assert.ok(html.includes('navigator.clipboard'))
  assert.ok(html.includes('execCommand'))
  assert.ok(html.includes('id="copy-btn"'))
  assert.ok(!/<script[^>]+src=/i.test(html))
  assert.ok(!/<link[^>]+stylesheet/i.test(html))
  assert.ok(readFileSync(join(dir, 'article.md'), 'utf8').includes('测试文章标题'))
})