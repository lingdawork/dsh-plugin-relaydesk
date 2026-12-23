import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { loadConfig } from '../src/config.js'
import { buildArticle } from '../src/build.js'

const TOWER_ARTICLE =
  '/home/user/Doubao/chats/38454830685269506/塔台三平台发布包/01-公众号-塔台0.12.19.md'

test('legacy Tower 0.12.19 release draft produces an equivalent package', { skip: !existsSync(TOWER_ARTICLE) }, () => {
  const config = loadConfig()
  const build = buildArticle({ filePath: TOWER_ARTICLE, config })
  assert.equal(build.article.legacy, true)
  assert.equal(build.article.title, '同时开 6 个 DSH 会话，我怎么一眼看出谁卡住了')
  assert.equal(build.article.images.length, 4)
  assert.equal(build.stats.li, 25)
  assert.equal(build.stats.codeBlocks, 2)
  assert.equal(build.stats.images, 4)
  assert.equal(build.checks.summary.error, 0)
  assert.ok(build.article.platforms.bilibili.video.endsWith('.mp4'))
  assert.ok(build.article.platforms.bilibili.srt.endsWith('.srt'))
  const html = build.docs[build.names.wechatHtml]
  assert.ok(html.includes('复制全文到公众号'))
  assert.equal((html.match(/发布时请在此处上传/g) || []).length, 4)
  assert.ok(build.docs[build.names.csdnMd].includes('## 正文'))
  assert.ok(build.docs[build.names.bilibiliMd].includes('## 简介'))
})