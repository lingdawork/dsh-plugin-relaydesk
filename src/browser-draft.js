import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { buildArticle } from './build.js'
import { exportsDir } from './config.js'
import { parseArticle } from './parser.js'
import { buildCsdnDraftFields, buildBilibiliDraftFields } from './platforms.js'
import { escapeHtml } from './markdown.js'
import { platformStates, updatePlatformState } from './store.js'

export const BROWSER_DRAFT_PLATFORMS = ['csdn', 'bilibili']
export const BROWSER_EDITORS = {
  csdn: 'https://editor.csdn.net/md/',
  bilibili: 'https://member.bilibili.com/platform/upload/video/frame',
}
const PLATFORM_LABEL = { csdn: 'CSDN', bilibili: 'B站' }

export class BrowserDraftError extends Error {
  constructor(code, message, { hint = '', detail = '', status = 422, build = null } = {}) {
    super(message)
    this.name = 'BrowserDraftError'
    this.code = code
    this.hint = hint
    this.detail = detail
    this.status = status
    this.build = build
  }

  toJSON() {
    return {
      ok: false,
      error: this.code,
      detail: this.message,
      hint: this.hint,
    }
  }
}

function assertPlatform(platform) {
  const value = String(platform || '').trim()
  if (!BROWSER_DRAFT_PLATFORMS.includes(value)) {
    throw new BrowserDraftError('platform-invalid', '浏览器辅助草稿仅支持 csdn 或 bilibili', {
      hint: '请选择 CSDN 或 B站。',
      status: 400,
    })
  }
  return value
}

function draftTitle(platform, fields) {
  return platform === 'csdn' ? fields.title : fields.titles[0]
}

function hashDraft(platform, fields) {
  return createHash('sha256')
    .update(JSON.stringify({ platform, fields }))
    .digest('hex')
}

export function getBrowserDraftData({ filePath, config, platform }) {
  const plat = assertPlatform(platform)
  const build = buildArticle({ filePath, config })
  const { article } = build
  if (!build.checks.ok) {
    const errors = build.checks.items.filter((item) => item.level === 'error').map((item) => (item.detail ? `${item.title}（${item.detail}）` : item.title))
    throw new BrowserDraftError('preflight-failed', `发布前检查未通过：${errors.join('；')}`, {
      hint: '先修复检查里的错误项，再重新生成浏览器辅助草稿。',
      detail: errors.join('; '),
      status: 422,
      build,
    })
  }
  const fields = plat === 'csdn' ? buildCsdnDraftFields(article) : buildBilibiliDraftFields(article)
  const contentHash = hashDraft(plat, fields)
  const draftId = `browser-${plat}-${contentHash.slice(0, 8)}`
  const editorUrl = BROWSER_EDITORS[plat]
  const pageUrl = `/dsh-relaydesk/api/browser-draft?article=${encodeURIComponent(article.id || article.slug)}&platform=${plat}`
  return {
    ok: true,
    platform: plat,
    build,
    article,
    fields,
    title: draftTitle(plat, fields),
    contentHash,
    draftId,
    editorUrl,
    pageUrl,
  }
}

function markPreflightFailure(filePath, config, platform, error) {
  const build = error.build || null
  let article = build?.article || null
  if (!article) {
    try {
      article = parseArticle(filePath, { config })
    } catch {
      article = null
    }
  }
  if (!article) return
  updatePlatformState(
    article,
    platform,
    {
      status: 'failed',
      draftMode: 'browser',
      note: '浏览器辅助草稿生成失败：发布前检查未通过',
      lastError: error.message,
      lastErrorCode: error.code,
      retryable: true,
    },
    {
      attempt: {
        action: 'browser-draft',
        ok: false,
        code: error.code,
        error: error.message,
        retryable: true,
      },
    }
  )
}

export function prepareBrowserDraft({ filePath, config, platform }) {
  let data
  try {
    data = getBrowserDraftData({ filePath, config, platform })
  } catch (error) {
    if (error instanceof BrowserDraftError && error.code === 'preflight-failed') {
      markPreflightFailure(filePath, config, platform, error)
    }
    throw error
  }
  const { article, fields, contentHash, draftId, editorUrl, pageUrl, title, platform: plat, build } = data
  const previous = platformStates(article)[plat] || {}
  const sameDraft = previous.browserDraft && previous.browserDraft.contentHash === contentHash
  const keepPublished = previous.status === 'published' && sameDraft
  const preparedAt = Date.now()
  const browserDraft = {
    id: draftId,
    platform: plat,
    title,
    editorUrl,
    pageUrl,
    contentHash,
    preparedAt,
  }
  const state = updatePlatformState(
    article,
    plat,
    {
      status: keepPublished ? 'published' : 'draft_ready',
      draftMode: 'browser',
      browserDraft,
      note: keepPublished ? '浏览器辅助草稿已更新（保留已发布状态）' : '浏览器辅助草稿已准备（待平台人工确认）',
      lastError: '',
      lastErrorCode: '',
      retryable: false,
    },
    {
      attempt: {
        action: 'browser-draft',
        ok: true,
        code: sameDraft ? 'reused' : 'prepared',
        note: draftId,
      },
    }
  )
  return {
    ok: true,
    platform: plat,
    title,
    draftId,
    contentHash,
    editorUrl,
    pageUrl,
    preparedAt,
    reused: Boolean(sameDraft && previous.status === 'draft_ready'),
    checks: build.checks,
    state,
  }
}

function fieldCard(id, title, value, hint = '') {
  return `<section class="rd-card">
  <div class="rd-card__head">
    <h2>${escapeHtml(title)}</h2>
    <button class="rd-btn rd-btn--copy" type="button" data-copy="${escapeHtml(id)}">复制</button>
  </div>
  <pre class="rd-value${id.endsWith('-body') ? ' rd-value--body' : ''}" id="${escapeHtml(id)}">${escapeHtml(value || '')}</pre>
  ${hint ? `<p class="rd-hint">${hint}</p>` : ''}
</section>`
}

function checklistText(platform, fields) {
  if (platform === 'csdn') {
    return [
      `标题：${fields.title}`,
      `标签：${fields.tags || '未设置'}`,
      `分类专栏：${fields.category || '未设置'}`,
      `封面图：${fields.cover || '未设置'}`,
    ].join('\n')
  }
  return [
    `视频：${fields.video || '待上传（请选择本机视频文件）'}`,
    `外挂字幕：${fields.srt || '可选，未配置'}`,
    `封面：${fields.cover || '待上传'}`,
    `分区：${fields.partition}`,
    `UP 主署名：${fields.author || '未设置'}`,
  ].join('\n')
}

export function renderBrowserDraftPage({ filePath, config, platform }) {
  const data = getBrowserDraftData({ filePath, config, platform })
  const { platform: plat, article, fields, draftId, contentHash, editorUrl, pageUrl, title } = data
  const label = PLATFORM_LABEL[plat]
  const editorLabel = plat === 'csdn' ? '打开 CSDN Markdown 编辑器' : '打开 B站投稿页'
  const steps =
    plat === 'csdn'
      ? [
          `点右上角「${editorLabel}」并登录 CSDN（插件不会接触账号密码或 Cookie）。`,
          '逐项点「复制」：标题、摘要、标签、分类、封面路径和正文 Markdown。',
          '在 CSDN 编辑器切到 Markdown 模式，粘贴正文；按提示上传封面与正文图片。',
          '人工检查后在 CSDN 后台发布；回到发布台点「标记已发布」并回填文章链接。',
        ]
      : [
          `点右上角「${editorLabel}」并登录 B站（插件不会接触账号密码或 Cookie）。`,
          '按清单上传视频、封面、字幕，选择分区。',
          '逐项点「复制」：标题候选、简介、标签、置顶评论；需要时再复制动态文案。',
          '人工检查后在 B站投稿；回到发布台点「标记已发布」并回填 BV 号 / 链接。',
        ]

  const cards =
    plat === 'csdn'
      ? [
          fieldCard('csdn-title', '标题', fields.title),
          fieldCard('csdn-summary', '摘要', fields.summary || '未填写摘要'),
          fieldCard('csdn-tags', '标签', fields.tags || '未设置'),
          fieldCard('csdn-category', '分类专栏', fields.category || '未设置（发布时选最贴近的专栏）'),
          fieldCard('csdn-cover', '封面图路径', fields.cover || '未设置'),
          fieldCard(
            'csdn-body',
            '正文 Markdown',
            fields.body,
            !fields.assetBaseUrl && article.images.length > 0
              ? '正文图片保留相对路径；在 CSDN 编辑器上传同位置图片，或配置 <code>asset_base_url</code> 后重新生成。'
              : ''
          ),
        ]
      : [
          fieldCard('bili-titles', '标题候选（≤80 字，选一个）', fields.titles.join('\n')),
          fieldCard('bili-desc', '简介', fields.desc || '未填写简介'),
          fieldCard('bili-tags', '标签', fields.tags || '未设置'),
          fieldCard('bili-pinned', '置顶评论', fields.pinnedComment),
          fieldCard('bili-dynamic', '动态文案', fields.dynamic),
          fieldCard('bili-checklist', '上传清单', checklistText(plat, fields)),
        ]

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(label)} 浏览器辅助草稿 · ${escapeHtml(title)}</title>
<style>
  html, body { margin: 0; padding: 0; }
  body { background: #ECEAE2; color: #111418; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; -webkit-font-smoothing: antialiased; }
  .rd-top { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 22px; background: rgba(17,20,24,.97); color: #F5F2EA; box-shadow: 0 2px 10px rgba(0,0,0,.15); }
  .rd-top__main { flex: 1 1 340px; min-width: 0; }
  .rd-badge { display: inline-block; padding: 2px 7px; border-radius: 999px; background: rgba(227,100,20,.2); color: #FFC79F; font-size: 11px; margin-bottom: 4px; }
  .rd-top h1 { margin: 0; font-size: 15px; line-height: 1.45; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rd-top p { margin: 3px 0 0; color: rgba(245,242,234,.65); font-size: 12px; line-height: 1.5; }
  .rd-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .rd-btn { appearance: none; border: 1px solid rgba(245,242,234,.3); border-radius: 8px; background: transparent; color: #F5F2EA; font: inherit; font-size: 12px; padding: 7px 11px; cursor: pointer; text-decoration: none; white-space: nowrap; }
  .rd-btn:hover { background: rgba(245,242,234,.1); }
  .rd-btn--primary { background: #E36414; border-color: #E36414; color: #FFFFFF; font-weight: 700; }
  .rd-btn--primary:hover { filter: brightness(1.06); }
  .rd-wrap { max-width: 900px; margin: 22px auto 56px; padding: 0 16px; }
  .rd-note { background: #F8F6F0; border: 1px solid #D7D2C4; border-radius: 10px; padding: 13px 16px; margin: 0 0 14px; color: #4D545C; font-size: 12.5px; line-height: 1.75; }
  .rd-note strong { color: #0F4C5C; }
  .rd-steps { margin: 6px 0 0 18px; padding: 0; }
  .rd-steps li { margin: 3px 0; }
  .rd-meta { display: flex; gap: 8px; flex-wrap: wrap; margin: 0 0 14px; color: #5C626A; font-size: 11.5px; }
  .rd-meta span { background: #FFFFFF; border: 1px solid #D7D2C4; border-radius: 999px; padding: 3px 9px; }
  .rd-card { background: #FFFFFF; border: 1px solid #E3DED2; border-radius: 10px; padding: 12px 14px; margin: 0 0 11px; box-shadow: 0 4px 16px rgba(17,20,24,.04); }
  .rd-card__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; }
  .rd-card__head h2 { margin: 0; color: #0F4C5C; font-size: 12.5px; }
  .rd-btn--copy { background: #0F4C5C; border-color: #0F4C5C; color: #F5F2EA; padding: 4px 11px; font-size: 11.5px; }
  .rd-btn--copy:hover { background: #126072; border-color: #126072; }
  .rd-value { margin: 0; padding: 10px 11px; border-radius: 7px; border: 1px solid #E3DED2; background: #FBFAF6; color: #111418; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.7; max-height: 240px; overflow: auto; }
  .rd-value--body { max-height: 480px; }
  .rd-hint { margin: 7px 0 0; color: #7A8088; font-size: 11px; line-height: 1.6; }
  .rd-hint code { background: #F0EEE8; padding: 1px 4px; border-radius: 4px; }
  .rd-toast { position: fixed; right: 18px; bottom: 18px; z-index: 20; padding: 9px 13px; border-radius: 8px; background: #111418; color: #F5F2EA; font-size: 12px; opacity: 0; transform: translateY(6px); transition: all .18s ease; pointer-events: none; }
  .rd-toast[data-on="1"] { opacity: 1; transform: none; }
  @media (max-width: 600px) { .rd-top { padding: 11px 14px; } .rd-value { font-size: 11.5px; } }
</style>
</head>
<body>
  <header class="rd-top">
    <div class="rd-top__main">
      <span class="rd-badge">RelayDesk · 浏览器辅助草稿</span>
      <h1>${escapeHtml(label)} · ${escapeHtml(title)}</h1>
      <p>草稿 ID：${escapeHtml(draftId)} · 内容版本：${escapeHtml(contentHash.slice(0, 10))}</p>
    </div>
    <div class="rd-actions">
      <a class="rd-btn rd-btn--primary" href="${escapeHtml(editorUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(editorLabel)}</a>
    </div>
  </header>
  <main class="rd-wrap">
    <div class="rd-note">
      <strong>使用方式：</strong>插件不会登录 ${escapeHtml(label)}、不会保存 Cookie，也不会自动提交发布。请先打开官方编辑器并登录，再逐项复制下方字段，人工检查后发布。
      <ol class="rd-steps">${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
    </div>
    <div class="rd-meta">
      <span>源稿：${escapeHtml(article.title)}</span>
      <span>作者：${escapeHtml(article.author || '未设置')}</span>
      <span>不自动发布</span>
    </div>
    ${cards.join('\n    ')}
  </main>
  <div class="rd-toast" id="rd-toast" role="status" aria-live="polite"></div>
<script>
(function () {
  var toast = document.getElementById('rd-toast');
  var timer = null;
  function show(message, ok) {
    toast.textContent = message;
    toast.style.background = ok ? '#111418' : '#9B2C22';
    toast.setAttribute('data-on', '1');
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { toast.removeAttribute('data-on'); }, 1800);
  }
  function fallbackCopy(text) {
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.focus();
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (e) { return false; }
  }
  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
    }
    return fallbackCopy(text);
  }
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      var el = document.getElementById(btn.getAttribute('data-copy'));
      if (!el) return;
      var ok = await copyText(el.textContent || '');
      show(ok ? '已复制' : '复制失败，请手动选择文本复制', ok);
    });
  });
})();
</script>
</body>
</html>
`
}

export function writeBrowserDraftPage({ filePath, config, platform, outFile = '' }) {
  const plat = assertPlatform(platform)
  const data = getBrowserDraftData({ filePath, config, platform: plat })
  const html = renderBrowserDraftPage({ filePath, config, platform: plat })
  const target = outFile || join(exportsDir(), `${data.article.slug}-浏览器草稿-${plat}.html`)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, html, 'utf8')
  return {
    ok: true,
    platform: plat,
    title: data.title,
    draftId: data.draftId,
    contentHash: data.contentHash,
    editorUrl: data.editorUrl,
    pageUrl: data.pageUrl,
    filePath: target,
    bytes: Buffer.byteLength(html, 'utf8'),
  }
}
