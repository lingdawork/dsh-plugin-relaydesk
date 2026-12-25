import { join } from 'node:path'
import { loadConfig, exportsDir } from './config.js'
import { listArticles, resolveArticleInput, parseArticle } from './parser.js'
import { buildArticle, exportPackage, writeBuildDocuments } from './build.js'
import { markGenerated, platformStates } from './store.js'
import { checkWechatCredentials, createWechatDraft, WechatDraftError } from './wechat.js'
import { prepareBrowserDraft, writeBrowserDraftPage, BrowserDraftError } from './browser-draft.js'
import { retryPlatform, RetryError } from './retry.js'

function resolveForAgent(input, config) {
  const raw = String(input || '').trim()
  if (!raw) throw new Error('缺少 article 参数：请传入稿件路径、文章 id 或 slug')
  let filePath = resolveArticleInput(raw, config)
  if (!filePath) {
    const q = raw.toLowerCase()
    const list = listArticles(config.roots, { config })
    const hit = list.find(
      (item) =>
        item.id === raw ||
        item.slug.toLowerCase() === q ||
        item.path === raw ||
        item.relativePath.toLowerCase() === q ||
        item.title.toLowerCase().includes(q)
    )
    if (hit) filePath = hit.path
  }
  if (!filePath) {
    throw new Error(`未找到稿件「${raw}」。请先用 relaydesk_list 查看已配置目录内的稿件，或把稿件放入配置的 roots。`)
  }
  return filePath
}

function tool(name, description, parameters, handler) {
  return {
    name,
    description,
    parameters: Object.assign({ type: 'object', additionalProperties: false }, parameters),
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    async execute(args) {
      const input = args && typeof args === 'object' ? args : {}
      const result = await handler(input)
      return JSON.stringify(result, null, 2)
    },
  }
}

function summarizeChecks(checks) {
  return {
    ok: checks.ok,
    summary: checks.summary,
    warnings: checks.items.filter((item) => item.level === 'warn').map((item) => ({ id: item.id, title: item.title, detail: item.detail })),
    errors: checks.items.filter((item) => item.level === 'error').map((item) => ({ id: item.id, title: item.title, detail: item.detail })),
  }
}

export function createAgentToolDefinitions(ctx = null) {
  return [
    tool(
      'relaydesk_list',
      '列出 RelayDesk 已配置稿件目录中的可发布 Markdown 稿件（标题、slug、路径、平台与更新时间）。只读本地文件，不上传、不发布。',
      { properties: {} },
      async () => {
        const config = loadConfig()
        const articles = listArticles(config.roots, { config })
        return { ok: true, roots: config.roots, count: articles.length, articles }
      }
    ),
    tool(
      'relaydesk_inspect',
      '读取一篇 Markdown 源稿，返回标题、摘要、品牌、平台配置、图片占位、渲染统计与发布前检查摘要。article 可传绝对路径、插件返回的 id 或 slug。只读，不写文件。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
        },
        required: ['article'],
      },
      async ({ article }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        const build = buildArticle({ filePath, config })
        return {
          ok: true,
          title: build.article.title,
          slug: build.article.slug,
          path: build.article.path,
          author: build.article.author,
          brand: build.brand.name,
          legacySource: build.article.legacy,
          images: build.article.images,
          platforms: build.article.platforms,
          stats: build.stats,
          checks: summarizeChecks(build.checks),
        }
      }
    ),
    tool(
      'relaydesk_check',
      '对一篇 Markdown 源稿执行发布前检查：列表/代码块渲染结构、公众号标题摘要长度、品牌禁用词与署名、CSDN 标签摘要、B站标题、图片/封面/视频/字幕素材是否齐全。只读，不写文件。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
        },
        required: ['article'],
      },
      async ({ article }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        const build = buildArticle({ filePath, config })
        return { ok: build.checks.ok, title: build.article.title, slug: build.article.slug, checks: build.checks }
      }
    ),
    tool(
      'relaydesk_render',
      '把一篇 Markdown 源稿渲染为公众号内联样式 HTML、CSDN Markdown、B站发布文案，并把 6 个发布文档写到本地 exports 目录（不会发布到任何平台）。返回检查摘要与预览片段。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
          platform: { type: 'string', enum: ['wechat', 'csdn', 'bilibili'], description: '要返回的预览平台，默认 wechat' },
        },
        required: ['article'],
      },
      async ({ article, platform }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        const build = buildArticle({ filePath, config })
        const outDir = join(exportsDir(), build.article.slug)
        const written = writeBuildDocuments(build, outDir)
        markGenerated(build.article, ['wechat', 'csdn', 'bilibili'], { note: 'agent-render' })
        const p = ['wechat', 'csdn', 'bilibili'].includes(platform) ? platform : 'wechat'
        const rawPreview = p === 'wechat' ? build.previewHtml : build.docs[build.names[p === 'csdn' ? 'csdnMd' : 'bilibiliMd']]
        const limit = 4000
        return {
          ok: true,
          title: build.article.title,
          slug: build.article.slug,
          platform: p,
          stats: build.stats,
          checks: summarizeChecks(build.checks),
          files: build.names,
          outputDir: outDir,
          writtenFiles: written.map((file) => file.split(/[\\/]/).pop()),
          preview: rawPreview.slice(0, limit),
          previewTruncated: rawPreview.length > limit,
        }
      }
    ),
    tool(
      'relaydesk_export',
      '把一篇 Markdown 源稿连同引用素材导出为本地发布包 ZIP（文档 + 素材 + 视频 + 字幕 + publish.json），返回 ZIP 路径、大小与检查摘要。只写本地，不发布到任何平台。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
        },
        required: ['article'],
      },
      async ({ article }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        const result = exportPackage({ filePath, config })
        markGenerated(result.article, ['wechat', 'csdn', 'bilibili'], { note: 'agent-export' })
        return {
          ok: true,
          title: result.article.title,
          slug: result.article.slug,
          zipPath: result.zipPath,
          zipName: result.zipName,
          zipSize: result.zipSize,
          outputDir: result.outputDir,
          packageFiles: result.packageEntries.length,
          checks: summarizeChecks(result.checks),
        }
      }
    ),
    tool(
      'relaydesk_browser_draft',
      '为 CSDN 或 B站生成浏览器辅助草稿：写出一份本地独立草稿页（逐项复制标题、摘要、标签、正文/简介），并记录为草稿状态。不登录平台、不保存 Cookie、不发布任何内容。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
          platform: { type: 'string', enum: ['csdn', 'bilibili'], description: '目标平台：csdn 或 bilibili' },
        },
        required: ['article', 'platform'],
      },
      async ({ article, platform }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        try {
          const result = prepareBrowserDraft({ filePath, config, platform })
          const page = writeBrowserDraftPage({ filePath, config, platform })
          return {
            ok: true,
            platform: result.platform,
            title: result.title,
            draftId: result.draftId,
            pagePath: page.filePath,
            pageUrl: result.pageUrl,
            editorUrl: result.editorUrl,
            contentHash: result.contentHash,
            reused: result.reused,
            state: result.state,
          }
        } catch (error) {
          if (error instanceof BrowserDraftError) {
            return Object.assign({}, error.toJSON(), { state: platformStates(parseArticle(filePath, { config })) })
          }
          return { ok: false, error: 'browser-draft-failed', detail: String(error?.message || error) }
        }
      }
    ),
    tool(
      'relaydesk_retry',
      '重试失败状态的平台任务：CSDN/B站会重新准备浏览器辅助草稿；公众号会重新创建草稿并回查（必须由用户明确确认后才能传 confirm=true）。只重试失败任务，不发布、不群发。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
          platform: { type: 'string', enum: ['wechat', 'csdn', 'bilibili'], description: '要重试的平台' },
          confirm: { type: 'boolean', description: '重试公众号草稿时必须为 true，且需用户明确确认' },
        },
        required: ['article', 'platform'],
      },
      async ({ article, platform, confirm }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        try {
          const result = await retryPlatform({
            filePath,
            config,
            ctx,
            platform,
            confirm: confirm === true,
          })
          return {
            ok: true,
            retried: true,
            platform: result.platform || platform,
            title: result.title,
            draftId: result.draftId || '',
            reused: result.reused === true,
            verified: result.verified === true,
            pageUrl: result.pageUrl || '',
            editorUrl: result.editorUrl || '',
            state: result.state,
          }
        } catch (error) {
          if (error instanceof RetryError || error instanceof WechatDraftError || error instanceof BrowserDraftError) {
            return Object.assign({}, error.toJSON(), { state: platformStates(parseArticle(filePath, { config })) })
          }
          return { ok: false, error: 'retry-failed', detail: String(error?.message || error) }
        }
      }
    ),
    tool(
      'relaydesk_wechat_check',
      '检查公众号草稿 API 是否可用：解析 AppID/AppSecret 凭证引用，依次测试 stable_token、素材接口权限、草稿接口权限。只产生极少量只读权限探针请求，不上传素材、不创建草稿、不发布。',
      { properties: {} },
      async () => {
        const config = loadConfig()
        return checkWechatCredentials({ config, ctx })
      }
    ),
    tool(
      'relaydesk_wechat_draft',
      '把一篇源稿创建为公众号草稿：上传封面与正文图片、调用 draft/add、再用 draft/get 回查校验。默认只创建草稿，绝不调用发布/群发接口。必须由用户在对话中明确确认后才能传 confirm=true；相同内容会复用已有草稿不重复创建。',
      {
        properties: {
          article: { type: 'string', description: '稿件路径、id 或 slug' },
          confirm: { type: 'boolean', description: '用户明确确认创建草稿后才可传 true' },
          force: { type: 'boolean', description: '可选：忽略同内容幂等复用，强制新建草稿（默认 false）' },
        },
        required: ['article', 'confirm'],
      },
      async ({ article, confirm, force }) => {
        const config = loadConfig()
        const filePath = resolveForAgent(article, config)
        try {
          const result = await createWechatDraft({
            filePath,
            config,
            ctx,
            confirm: confirm === true,
            force: force === true,
          })
          return {
            ok: true,
            reused: result.reused,
            title: result.title,
            slug: result.slug,
            draftId: result.draftId,
            verified: result.verified,
            verify: result.verify,
            state: result.state,
          }
        } catch (error) {
          if (error instanceof WechatDraftError) {
            const parsed = parseArticle(filePath, { config })
            return { ...error.toJSON(), state: platformStates(parsed) }
          }
          return { ok: false, error: 'wechat-draft-failed', detail: String(error?.message || error) }
        }
      }
    ),
  ]
}

export function registerAgentTools(ctx) {
  const registered = []
  const attach = (tools) => {
    if (!tools || typeof tools.register !== 'function') return
    for (const definition of createAgentToolDefinitions(ctx)) {
      try {
        const dispose = tools.register(definition)
        if (typeof dispose === 'function') registered.push(dispose)
      } catch (error) {
        console.warn(`[relaydesk] 注册工具 ${definition.name} 失败：`, error)
      }
    }
  }

  let tools = null
  try {
    if (typeof ctx.get === 'function') tools = ctx.get('tools') ?? null
  } catch {
    tools = null
  }
  if (tools) attach(tools)
  else {
    try {
      ctx.inject(['tools?'], (inner) => {
        const svc = inner.tools ?? (typeof inner.get === 'function' ? inner.get('tools') : null)
        attach(svc)
      })
    } catch {
      /* older host without tools service: sidebar and HTTP API still work */
    }
  }

  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => {
      for (const dispose of registered.splice(0)) {
        try {
          dispose()
        } catch {
          /* ignore */
        }
      }
    })
  }
}