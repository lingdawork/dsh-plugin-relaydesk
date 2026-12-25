#!/usr/bin/env node
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { loadConfig, dataDir, exportsDir } from '../src/config.js'
import { listArticles } from '../src/parser.js'
import { buildArticle, exportPackage, writeBuildDocuments } from '../src/build.js'
import { runChecks } from '../src/checks.js'
import { renderWechatHtml } from '../src/markdown.js'
import { checkWechatCredentials, createWechatDraft, WechatDraftError } from '../src/wechat.js'
import { prepareBrowserDraft, writeBrowserDraftPage, BrowserDraftError } from '../src/browser-draft.js'
import { retryPlatform, RetryError } from '../src/retry.js'
import { listRecords, ledgerSummary, ledgerCsv } from '../src/store.js'

function help() {
  console.log(`RelayDesk v0.3 — local publishing desk CLI

Usage:
  relaydesk list [--root <dir>]...
  relaydesk inspect <article.md>
  relaydesk build <article.md> [--out <dir>]
  relaydesk check <article.md>
  relaydesk export <article.md> [--out <zip>]
  relaydesk wechat-check
  relaydesk wechat-draft <article.md> --confirm [--force]
  relaydesk browser-draft <article.md> --platform csdn|bilibili [--out <html>] [--json]
  relaydesk retry <article.md> --platform wechat|csdn|bilibili [--confirm] [--json]
  relaydesk records [--json]
  relaydesk ledger [--out <csv>]
  relaydesk config

Data directory: ${dataDir()}
`)
}

function parseArgs(argv) {
  const args = []
  const flags = {}
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i]
    if (item.startsWith('--')) {
      const key = item.slice(2)
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) {
        if (key === 'root') {
          flags.root = flags.root || []
          flags.root.push(next)
        } else flags[key] = next
        i += 1
      } else flags[key] = true
    } else args.push(item)
  }
  return { args, flags }
}

function checkLine(item) {
  const icon = item.level === 'pass' ? '✓' : item.level === 'warn' ? '⚠' : '✗'
  return `${icon} ${item.title}${item.detail ? ` — ${item.detail}` : ''}`
}

async function main() {
  const { args, flags } = parseArgs(process.argv.slice(2))
  const command = args[0] || 'help'
  const config = loadConfig()

  if (command === 'help' || flags.help) {
    help()
    return 0
  }
  if (command === 'config') {
    console.log(
      JSON.stringify(
        { dataDir: dataDir(), exportsDir: exportsDir(), roots: config.roots, defaultBrand: config.defaultBrand, wechat: config.wechat },
        null,
        2
      )
    )
    return 0
  }
  if (command === 'list') {
    const roots = flags.root && flags.root.length ? flags.root.map((r) => resolve(r)) : config.roots
    if (roots.length === 0) {
      console.error('未配置稿件目录：传入 --root <dir>，或在 config.json 中设置 roots。')
      return 2
    }
    const articles = listArticles(roots, { config })
    if (articles.length === 0) {
      console.log('没有找到可发布稿件。')
      return 0
    }
    for (const item of articles) console.log(`${item.slug}\t${item.title}\t${item.path}`)
    return 0
  }

  if (command === 'wechat-check') {
    const result = await checkWechatCredentials({ config })
    if (flags.json) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(`公众号草稿权限自检：${result.ok ? '通过' : '未通过'}`)
      for (const step of result.steps || []) {
        console.log(`${step.ok ? '✓' : '✗'} ${step.title}: ${step.message}${step.hint ? `\n  → ${step.hint}` : ''}`)
      }
    }
    return result.ok ? 0 : 1
  }

  if (command === 'records') {
    const output = { summary: ledgerSummary(), records: listRecords() }
    if (flags.json) {
      console.log(JSON.stringify(output, null, 2))
    } else {
      const s = output.summary
      console.log(`台账：${s.articles} 篇文章 · 已发布 ${s.published} · 草稿 ${s.draftReady} · 失败 ${s.failed} · 尝试 ${s.attempts}`)
      for (const rec of output.records) {
        console.log(`\n${rec.title || rec.slug}`)
        for (const key of ['wechat', 'csdn', 'bilibili']) {
          const st = rec.platforms[key]
          const draft = st.draftId || (st.browserDraft && st.browserDraft.id) || ''
          console.log(`  ${key}\t${st.status}\t尝试 ${st.attemptCount || 0}${draft ? `\t草稿 ${draft}` : ''}${st.lastError ? `\t${st.lastError}` : ''}`)
        }
      }
    }
    return 0
  }

  if (command === 'ledger') {
    const csv = ledgerCsv()
    if (flags.out) {
      const out = resolve(flags.out)
      mkdirSync(dirname(out), { recursive: true })
      writeFileSync(out, csv, 'utf8')
      console.log(`台账 CSV 已导出：${out}`)
    } else {
      process.stdout.write(csv)
    }
    return 0
  }

  const filePath = args[1]
  if (!filePath) {
    console.error(`缺少稿件路径。使用 relaydesk ${command} <article.md>`)
    return 2
  }
  const abs = resolve(filePath)

  if (command === 'inspect') {
    const build = buildArticle({ filePath: abs, config })
    console.log(
      JSON.stringify(
        {
          title: build.article.title,
          slug: build.article.slug,
          author: build.article.author,
          brand: build.brand.name,
          legacy: build.article.legacy,
          images: build.article.images,
          platforms: build.article.platforms,
          stats: build.stats,
          checks: build.checks.summary,
        },
        null,
        2
      )
    )
    for (const item of build.checks.items.filter((row) => row.level !== 'pass')) console.log(checkLine(item))
    return build.checks.ok ? 0 : 1
  }

  if (command === 'build') {
    const build = buildArticle({ filePath: abs, config })
    const outDir = flags.out ? resolve(flags.out) : join(exportsDir(), build.article.slug)
    const written = writeBuildDocuments(build, outDir)
    console.log(`已生成 ${written.length} 个文件 → ${outDir}`)
    for (const file of written) console.log('  ' + file)
    console.log(`检查：通过 ${build.checks.summary.pass} · 提醒 ${build.checks.summary.warn} · 错误 ${build.checks.summary.error}`)
    return build.checks.ok ? 0 : 1
  }

  if (command === 'check') {
    const build = buildArticle({ filePath: abs, config })
    for (const item of build.checks.items) console.log(checkLine(item))
    console.log(`\n通过 ${build.checks.summary.pass} · 提醒 ${build.checks.summary.warn} · 错误 ${build.checks.summary.error}`)
    return build.checks.ok ? 0 : 1
  }

  if (command === 'export') {
    const result = exportPackage({ filePath: abs, config })
    let outPath = result.zipPath
    if (flags.out) {
      outPath = resolve(flags.out)
      mkdirSync(dirname(outPath), { recursive: true })
      copyFileSync(result.zipPath, outPath)
    }
    console.log(`发布包：${outPath} (${result.zipSize} bytes, ${result.packageEntries.length} 个文件)`)
    console.log(`文档目录：${result.outputDir}`)
    console.log(`检查：通过 ${result.checks.summary.pass} · 提醒 ${result.checks.summary.warn} · 错误 ${result.checks.summary.error}`)
    return result.checks.ok ? 0 : 1
  }

  if (command === 'wechat-draft') {
    if (flags.confirm !== true) {
      console.error('创建公众号草稿需要显式确认：请追加 --confirm（只创建草稿，不会发布/群发）。')
      return 2
    }
    try {
      const result = await createWechatDraft({ filePath: abs, config, confirm: true, force: flags.force === true })
      if (flags.json) {
        console.log(JSON.stringify(result, null, 2))
      } else {
        console.log(`${result.reused ? '复用已有草稿' : '已创建公众号草稿'}：${result.draftId}`)
        console.log(`回查校验：${result.verified ? '通过' : '未通过'}`)
        console.log(`状态：${result.state?.status || 'draft_ready'}`)
      }
      return 0
    } catch (error) {
      if (error instanceof WechatDraftError) {
        console.error(`✗ ${error.message}`)
        if (error.hint) console.error(`  → ${error.hint}`)
        if (error.wechatCode) console.error(`  错误码：${error.wechatCode}`)
        if (error.draftId) console.error(`  草稿 ID：${error.draftId}`)
        return 1
      }
      throw error
    }
  }

  if (command === 'browser-draft') {
    const platform = flags.platform || 'csdn'
    try {
      const result = prepareBrowserDraft({ filePath: abs, config, platform })
      const page = writeBrowserDraftPage({ filePath: abs, config, platform, outFile: typeof flags.out === 'string' ? flags.out : '' })
      if (flags.json) {
        console.log(JSON.stringify(Object.assign({}, result, { pagePath: page.filePath }), null, 2))
      } else {
        console.log(`浏览器辅助草稿：${result.platform} · ${result.title}`)
        console.log(`草稿 ID：${result.draftId}${result.reused ? '（复用已有草稿）' : ''}`)
        console.log(`本地草稿页：${page.filePath}`)
        console.log(`官方编辑器：${result.editorUrl}`)
        console.log('提示：插件不会登录平台或自动发布；在浏览器里逐项复制后人工发布。')
      }
      return 0
    } catch (error) {
      if (error instanceof BrowserDraftError) {
        console.error(`✗ ${error.message}`)
        if (error.hint) console.error(`  → ${error.hint}`)
        return 1
      }
      throw error
    }
  }

  if (command === 'retry') {
    if (!flags.platform) {
      console.error('缺少 --platform：请指定 wechat、csdn 或 bilibili。')
      return 2
    }
    try {
      const result = await retryPlatform({
        filePath: abs,
        config,
        platform: flags.platform,
        confirm: flags.confirm === true,
      })
      if (result.platform === 'csdn' || result.platform === 'bilibili') {
        try {
          const page = writeBrowserDraftPage({ filePath: abs, config, platform: result.platform })
          result.pagePath = page.filePath
        } catch {
          /* retry itself already succeeded; page file is best-effort */
        }
      }
      if (flags.json) {
        console.log(JSON.stringify(result, null, 2))
      } else {
        console.log(`重试成功：${flags.platform} · ${result.title || ''}`)
        if (result.draftId) console.log(`草稿 ID：${result.draftId}${result.reused ? '（复用已有草稿）' : ''}`)
        if (result.verified) console.log('回查校验：通过')
        if (result.pagePath) console.log(`本地草稿页：${result.pagePath}`)
        if (result.editorUrl) console.log(`官方编辑器：${result.editorUrl}`)
      }
      return 0
    } catch (error) {
      if (error instanceof RetryError || error instanceof WechatDraftError || error instanceof BrowserDraftError) {
        console.error(`✗ ${error.message}`)
        if (error.hint) console.error(`  → ${error.hint}`)
        if (error.draftId) console.error(`  草稿 ID：${error.draftId}`)
        return 1
      }
      throw error
    }
  }

  console.error(`未知命令：${command}`)
  help()
  return 2
}

main()
  .then((code) => {
    process.exitCode = code
  })
  .catch((error) => {
    console.error(String(error && error.stack ? error.stack : error))
    process.exitCode = 1
  })