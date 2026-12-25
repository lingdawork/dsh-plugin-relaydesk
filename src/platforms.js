import { escapeHtml, buildTheme, renderCsdnBody } from './markdown.js'

function isoLocal(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function renderStandaloneWechatHtml({ article, bodyHtml, theme, generatedAt }) {
  const title = article.platforms.wechat.title || article.title
  const author = article.platforms.wechat.author_display || article.author || ''
  const safeTitle = escapeHtml(title)
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle} · 公众号可粘贴版</title>
<style>
  html, body { margin: 0; padding: 0; }
  body { background: #ECEAE2; color: ${theme.ink}; font-family: ${theme.font}; -webkit-font-smoothing: antialiased; }
  .rd-topbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    padding: 12px 20px; background: rgba(17, 20, 24, 0.96); color: #F5F2EA; box-shadow: 0 2px 10px rgba(0,0,0,.15); }
  .rd-topbar__title { min-width: 0; flex: 1 1 260px; font-size: 13px; line-height: 1.5; }
  .rd-topbar__title strong { display: block; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rd-topbar__title span { color: rgba(245,242,234,.62); font-size: 12px; }
  .rd-btn { appearance: none; border: 1px solid rgba(245,242,234,.28); border-radius: 8px; background: transparent;
    color: #F5F2EA; font: inherit; font-size: 13px; padding: 8px 13px; cursor: pointer; white-space: nowrap; }
  .rd-btn:hover { background: rgba(245,242,234,.1); }
  .rd-btn--primary { background: ${theme.orange}; border-color: ${theme.orange}; color: #FFFFFF; font-weight: 700; }
  .rd-btn--primary:hover { filter: brightness(1.06); background: ${theme.orange}; }
  .rd-status { min-width: 140px; font-size: 12px; color: #B9E4C9; }
  .rd-wrap { max-width: 720px; margin: 26px auto 60px; padding: 0 16px; }
  .rd-note { margin: 0 0 14px; padding: 10px 13px; border: 1px solid #D7D2C4; border-radius: 8px; background: #F8F6F0;
    color: #5C626A; font-size: 12px; line-height: 1.65; }
  .rd-note strong { color: ${theme.teal}; }
  .rd-paper { background: #FFFFFF; border-radius: 10px; padding: 30px 26px 36px; box-shadow: 0 8px 30px rgba(17,20,24,.08); }
  #wechat-content { max-width: 677px; margin: 0 auto; font-family: ${theme.font}; }
  #wechat-content > :first-child { margin-top: 0; }
  #wechat-content > :last-child { margin-bottom: 0; }
  @media (max-width: 560px) {
    .rd-paper { padding: 22px 17px 28px; border-radius: 6px; }
    .rd-btn { padding: 7px 10px; font-size: 12px; }
  }
</style>
</head>
<body>
  <header class="rd-topbar">
    <div class="rd-topbar__title">
      <strong>${safeTitle}</strong>
      <span>林正深研 · 公众号可粘贴版${author ? ` · 作者：${escapeHtml(author)}` : ''}${generatedAt ? ` · ${escapeHtml(generatedAt)}` : ''}</span>
    </div>
    <button class="rd-btn rd-btn--primary" id="copy-btn" type="button">复制全文到公众号</button>
    <span class="rd-status" id="copy-status" role="status" aria-live="polite"></span>
  </header>
  <main class="rd-wrap">
    <p class="rd-note"><strong>使用方式：</strong>点上方「复制全文到公众号」，在公众号编辑器正文区粘贴。列表、加粗、引用、代码块会保留；虚线框是正文图片位，粘贴后在对应位置上传图片即可。</p>
    <article class="rd-paper">
      <div id="wechat-content">${bodyHtml}</div>
    </article>
  </main>
<script>
(function () {
  var btn = document.getElementById('copy-btn');
  var status = document.getElementById('copy-status');
  var content = document.getElementById('wechat-content');
  var timer = null;
  function toast(message, ok) {
    status.textContent = message;
    status.style.color = ok ? '#B9E4C9' : '#FFC9B8';
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { status.textContent = ''; }, 3600);
  }
  function legacyCopy() {
    try {
      var range = document.createRange();
      range.selectNodeContents(content);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      var ok = document.execCommand('copy');
      sel.removeAllRanges();
      return ok;
    } catch (e) { return false; }
  }
  btn.addEventListener('click', function () {
    var html = content.innerHTML;
    var text = content.innerText || '';
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        var item = new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' })
        });
        navigator.clipboard.write([item]).then(function () {
          toast('已复制，去公众号粘贴', true);
        }).catch(function () {
          toast(legacyCopy() ? '已复制，去公众号粘贴' : '复制失败，请手动全选复制', true);
        });
        return;
      } catch (e) { /* fall through */ }
    }
    toast(legacyCopy() ? '已复制，去公众号粘贴' : '复制失败，请手动全选复制', true);
  });
})();
</script>
</body>
</html>
`
}

export function buildCsdnDraftFields(article) {
  const cfg = article.platforms.csdn || {}
  return {
    title: cfg.title || article.title,
    summary: (cfg.summary || article.summary || '').replace(/\n+/g, ' '),
    tags: (cfg.tags || []).join('、'),
    tagsList: Array.isArray(cfg.tags) ? cfg.tags : [],
    category: cfg.category || '',
    cover: cfg.cover || '',
    assetBaseUrl: cfg.asset_base_url || '',
    body: renderCsdnBody(article.body, { assetBaseUrl: cfg.asset_base_url }),
  }
}

export function generateCsdnMarkdown({ article }) {
  const cfg = article.platforms.csdn || {}
  const fields = buildCsdnDraftFields(article)
  const tags = fields.tags || '未设置'
  const lines = [
    `# CSDN 发布稿 · ${article.title}`,
    '',
    `**作者**：${article.author || article.brand?.name || ''}${article.brand?.name ? `（公众号：${article.brand.name}）` : ''}`,
    '',
    `**标题**：${fields.title}`,
    '',
    '**摘要**（≤120 字）：',
    `> ${fields.summary || '未填写摘要'}`,
    '',
    `**标签**：${tags}`,
    '',
    `**分类专栏**：${fields.category || '未设置（发布时选最贴近的专栏）'}`,
    '',
    `**封面图**：${fields.cover ? `上传 \`${fields.cover}\`` : '未设置'}`,
    '',
    '**发布选项**：原创；封面按 16:9 检查',
    '',
  ]
  if (!fields.assetBaseUrl && article.images.length > 0) {
    lines.push('> 图片说明：正文图片保留相对路径；在 CSDN 编辑器中上传同位置图片，或配置 `asset_base_url` 后重新生成外链。')
    lines.push('')
  }
  lines.push('---', '', '## 正文（在 CSDN 编辑器切到 Markdown 模式后整篇粘贴）', '', fields.body, '')
  return lines.join('\n')
}

export function buildBilibiliDraftFields(article) {
  const cfg = article.platforms.bilibili || {}
  const pinned = cfg.pinned_comment || `这篇把「${article.title}」从问题到落地讲了一遍。相关链接和安装方式都在简介里，有问题直接在评论区问。`
  const dynamic =
    cfg.dynamic ||
    `${article.title}\n\n${(cfg.desc || article.summary || '').replace(/\n+/g, ' ')}\n\n${article.canonical || ''}`.trim()
  return {
    titles: [cfg.title || article.title, article.title],
    desc: (cfg.desc || article.summary || '').trim(),
    tags: (cfg.tags || []).join('、'),
    tagsList: Array.isArray(cfg.tags) ? cfg.tags : [],
    pinnedComment: pinned,
    dynamic,
    cover: cfg.cover || '',
    video: cfg.video || '',
    srt: cfg.srt || '',
    partition: cfg.partition || '科技 → 计算机技术（按账号实际分区为准）',
    canonical: article.canonical || '',
    author: article.author || article.brand?.signature || '',
  }
}

export function generateBilibiliMarkdown({ article }) {
  const cfg = article.platforms.bilibili || {}
  const fields = buildBilibiliDraftFields(article)
  const tags = fields.tags || '未设置'
  const cover = fields.cover ? `\`${fields.cover}\`` : '未设置'
  const video = fields.video ? `\`${fields.video}\`` : '未配置（发布时上传视频文件）'
  const srt = fields.srt ? `\`${fields.srt}\`` : '未配置（可选）'
  const lines = [
    `# B站发布稿 · ${article.title}`,
    '',
    `**作者 / UP 主署名**：${article.author || article.brand?.name || ''}`,
    '',
    `**上传视频（主用）**：${video}`,
    `**外挂字幕**：${srt}`,
    `**封面**：${cover}`,
    `**分区**：${fields.partition}`,
    '**创作声明**：自制',
    '**类型**：视频投稿；发布后可再发一条动态，并同步专栏长文',
    '',
    '---',
    '',
    '## 标题（≤80 字，选一个）',
    '',
    `1. ${fields.titles[0]}`,
    `2. ${fields.titles[1]}`,
    '',
    '## 简介（直接复制）',
    '',
    '```text',
    fields.desc || '未填写简介',
    '',
  ]
  if (fields.canonical) lines.push(`项目 / 原文：${fields.canonical}`)
  lines.push(`作者：${fields.author}`)
  lines.push('```', '', '## 标签', '', tags, '', '## 置顶评论', '', '```text', fields.pinnedComment, '```', '', '## 动态文案', '', '```text', fields.dynamic, '```', '')
  lines.push('## 发布前检查', '', `- [ ] 视频已上传：${fields.video || '待上传'}`, `- [ ] 封面已上传：${fields.cover || '待上传'}`, `- [ ] 字幕已上传：${fields.srt || '可选'}`, `- [ ] 标题、简介、标签已粘贴`, `- [ ] 分区已选择`, `- [ ] 发布后记录 BV 号 / 链接到发布台`, '')
  return lines.join('\n')
}

export function generateOverviewMarkdown({ article, outputs, checks, generatedAt, files }) {
  const wordCount = (article.body.match(/[\u4e00-\u9fff]|[A-Za-z0-9]+/g) || []).length
  const lines = [
    `# 发布总览 · ${article.title}`,
    '',
    `> 生成时间：${generatedAt}  `,
    `> 源稿：\`${article.path}\`  `,
    `> 品牌：${article.brand?.name || article.brandId}  ·  作者：${article.author || ''}  ·  约 ${wordCount} 字`,
    '',
    '## 一、平台文件',
    '',
    '| 平台 | 文件 | 状态 |',
    '| --- | --- | --- |',
    `| 公众号 | \`${files.wechatHtml}\` | 打开后点「复制全文到公众号」 |`,
    `| CSDN | \`${files.csdnMd}\` | 切到 Markdown 模式整篇粘贴 |`,
    `| B站 | \`${files.bilibiliMd}\` | 复制标题/简介/标签，上传视频与封面 |`,
    `| 检查 | \`${files.checkReport}\` | 发布前过一遍 |`,
    '',
    '## 二、公众号操作步骤（手动模式，零权限）',
    '',
    `1. 用浏览器打开 \`${files.wechatHtml}\`；`,
    '2. 点顶部「复制全文到公众号」；',
    '3. 在公众号编辑器正文区粘贴，检查列表、加粗、引用、代码块；',
    '4. 按正文里的虚线图片位依次上传素材并替换；',
    `5. 封面使用：${article.platforms.wechat.cover ? `\`${article.platforms.wechat.cover}\`` : '待配置'}；`,
    `6. 标题：${article.platforms.wechat.title || article.title}；`,
    `7. 摘要：${article.platforms.wechat.digest || article.summary || '待填写'}。`,
    '',
    '## 三、发布前检查',
    '',
    `通过 ${checks.summary.pass} 项 · 提醒 ${checks.summary.warn} 项 · 错误 ${checks.summary.error} 项`,
    '',
    ...checks.items.map((item) => `- ${item.level === 'pass' ? '✅' : item.level === 'warn' ? '⚠️' : '❌'} ${item.title}${item.detail ? `：${item.detail}` : ''}`),
    '',
    '## 四、素材映射',
    '',
  ]
  if (article.images.length === 0) lines.push('- 正文未检测到图片占位。')
  for (const img of article.images) lines.push(`- 图 ${img.index}：\`${img.path}\``)
  if (article.platforms.wechat.cover) lines.push(`- 公众号封面：\`${article.platforms.wechat.cover}\``)
  if (article.platforms.csdn.cover && article.platforms.csdn.cover !== article.platforms.wechat.cover) lines.push(`- CSDN 封面：\`${article.platforms.csdn.cover}\``)
  if (article.platforms.bilibili.video) lines.push(`- B站视频：\`${article.platforms.bilibili.video}\``)
  if (article.platforms.bilibili.srt) lines.push(`- B站字幕：\`${article.platforms.bilibili.srt}\``)
  lines.push('', '## 五、发布记录', '', '发布完成后，在发布台右侧栏标记状态并填入链接；或编辑 `publish.json` 后重新生成。', '')
  return lines.join('\n')
}

export function generateCheckReport({ article, checks, generatedAt }) {
  const lines = [
    `# 发布检查报告 · ${article.title}`,
    '',
    `> 生成时间：${generatedAt}  ·  通过 ${checks.summary.pass} · 提醒 ${checks.summary.warn} · 错误 ${checks.summary.error}`,
    '',
  ]
  for (const level of ['error', 'warn', 'pass']) {
    const rows = checks.items.filter((item) => item.level === level)
    if (rows.length === 0) continue
    lines.push(`## ${level === 'error' ? '错误（必须处理）' : level === 'warn' ? '提醒（建议处理）' : '通过'}`, '')
    for (const row of rows) lines.push(`- ${row.title}${row.detail ? `：${row.detail}` : ''}`)
    lines.push('')
  }
  return lines.join('\n')
}

export function localTimestamp(date = new Date()) {
  return isoLocal(date)
}