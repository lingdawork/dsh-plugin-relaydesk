#!/usr/bin/env node
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { loadConfig, dataDir, exportsDir } from '../src/config.js'
import { listArticles } from '../src/parser.js'
import { buildArticle, exportPackage, writeBuildDocuments } from '../src/build.js'
import { runChecks } from '../src/checks.js'
import { renderWechatHtml } from '../src/markdown.js'

function help() {
  console.log(`RelayDesk v0.1 — local publishing desk CLI

Usage:
  relaydesk list [--root <dir>]...
  relaydesk inspect <article.md>
  relaydesk build <article.md> [--out <dir>]
  relaydesk check <article.md>
  relaydesk export <article.md> [--out <zip>]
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
    console.log(JSON.stringify({ dataDir: dataDir(), exportsDir: exportsDir(), roots: config.roots, defaultBrand: config.defaultBrand }, null, 2))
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