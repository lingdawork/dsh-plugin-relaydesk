/**
 * dsh-plugin-relaydesk — Client half (right sidebar tab + input toolbar entry).
 *
 * The host concatenates plugin client.js files into a classic script, so this
 * file has no import/export; it registers one module via __ModuleLoader__.
 * Data comes from same-origin /dsh-relaydesk/api.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-relaydesk',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ID = 'dsh-plugin-relaydesk'
    const KIND = 'relaydesk.publish'
    const API = '/dsh-relaydesk/api'

    const T = {
      surface: 'var(--dsw-alias-bg-layer-1, color-mix(in srgb, currentColor 4%, transparent))',
      surface2: 'var(--dsw-alias-bg-layer-2, color-mix(in srgb, currentColor 7%, transparent))',
      border: 'var(--dsw-alias-border-l1, color-mix(in srgb, currentColor 12%, transparent))',
      borderStrong: 'var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 20%, transparent))',
      text: 'var(--dsw-alias-label-primary, currentColor)',
      text2: 'var(--dsw-alias-label-secondary, color-mix(in srgb, currentColor 66%, transparent))',
      muted: 'color-mix(in srgb, currentColor 50%, transparent)',
      faint: 'color-mix(in srgb, currentColor 38%, transparent)',
      brand: 'var(--dsw-alias-brand-primary, #4d6bfe)',
      ok: 'var(--dsw-alias-state-success-primary, #22a06b)',
      warn: 'var(--dsw-alias-state-warn-primary, #d98a17)',
      bad: 'var(--dsw-alias-state-error-primary, #dc4a3d)',
      idle: 'var(--dsw-alias-state-idle-primary, #8a8f98)',
      sidebar: 'var(--dsw-specific-sidebar-fill, transparent)',
      mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    }

    const CSS = `
.rld-root, .rld-root * { box-sizing: border-box; }
.rld-root { display: flex; flex-direction: column; height: 100%; min-height: 0; color: ${T.text}; background: ${T.sidebar}; font-size: 12px; }
.rld-root ::-webkit-scrollbar { width: 8px; height: 8px; }
.rld-root ::-webkit-scrollbar-thumb { background: color-mix(in srgb, currentColor 18%, transparent); border-radius: 999px; border: 2px solid transparent; background-clip: padding-box; }
.rld-head { display: flex; align-items: center; gap: 6px; padding: 10px 12px 8px; border-bottom: 1px solid ${T.border}; flex: 0 0 auto; }
.rld-brand { display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; }
.rld-brand__glyph { width: 22px; height: 22px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; background: #0F4C5C; color: #F5F2EA; flex: 0 0 auto; }
.rld-brand__name { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rld-brand__ver { font-size: 10px; color: ${T.muted}; flex: 0 0 auto; }
.rld-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 24px; padding: 0 9px;
  border: 1px solid ${T.border}; border-radius: 6px; background: transparent; color: ${T.text2}; font: inherit; font-size: 11px; cursor: pointer; white-space: nowrap; }
.rld-btn:hover { background: ${T.surface2}; border-color: ${T.borderStrong}; color: ${T.text}; }
.rld-btn[disabled] { opacity: .45; cursor: default; }
.rld-btn--primary { background: #0F4C5C; border-color: #0F4C5C; color: #F5F2EA; font-weight: 600; }
.rld-btn--primary:hover { background: #126072; border-color: #126072; color: #FFFFFF; }
.rld-btn--accent { background: #E36414; border-color: #E36414; color: #FFFFFF; font-weight: 600; }
.rld-btn--accent:hover { background: #EE7526; border-color: #EE7526; color: #FFFFFF; }
.rld-btn--ghost { border-color: transparent; }
.rld-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding: 8px 12px 6px; flex: 0 0 auto; }
.rld-select { flex: 1 1 180px; min-width: 0; height: 26px; border: 1px solid ${T.border}; border-radius: 6px; background: ${T.surface}; color: ${T.text}; font: inherit; font-size: 11px; padding: 0 6px; outline: none; }
.rld-select:focus { border-color: ${T.brand}; }
.rld-meta { padding: 0 12px 6px; color: ${T.muted}; font-size: 10.5px; line-height: 1.55; flex: 0 0 auto; }
.rld-meta strong { color: ${T.text}; font-weight: 600; }
.rld-tabs { display: flex; gap: 2px; padding: 0 12px; border-bottom: 1px solid ${T.border}; flex: 0 0 auto; }
.rld-tab { border: 0; border-bottom: 2px solid transparent; background: transparent; color: ${T.text2}; font: inherit; font-size: 11.5px; padding: 6px 9px 7px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.rld-tab:hover { color: ${T.text}; }
.rld-tab[data-on="1"] { color: ${T.text}; font-weight: 600; border-bottom-color: #E36414; }
.rld-dot { width: 6px; height: 6px; border-radius: 999px; display: inline-block; background: ${T.idle}; flex: 0 0 auto; }
.rld-dot[data-s="generated"] { background: ${T.ok}; }
.rld-dot[data-s="copied"] { background: #2B8CBE; }
.rld-dot[data-s="published"] { background: ${T.ok}; }
.rld-dot[data-s="failed"] { background: ${T.bad}; }
.rld-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 8px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.rld-card { border: 1px solid ${T.border}; border-radius: 9px; background: ${T.surface}; padding: 9px 10px; }
.rld-card__title { font-size: 10.5px; font-weight: 600; color: ${T.text2}; margin-bottom: 6px; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.rld-preview { background: #FFFFFF; color: #111418; border-radius: 8px; padding: 14px 12px; border: 1px solid #E3DED2; max-height: 340px; overflow: auto; }
.rld-preview pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: ${T.mono}; font-size: 11px; line-height: 1.65; color: #111418; }
.rld-preview .rld-content { min-width: 0; }
.rld-empty { padding: 22px 12px; text-align: center; color: ${T.muted}; line-height: 1.7; font-size: 11.5px; }
.rld-statusline { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.rld-chip { display: inline-flex; align-items: center; gap: 4px; padding: 1px 6px; border-radius: 999px; border: 1px solid ${T.border}; font-size: 10px; line-height: 16px; color: ${T.text2}; }
.rld-check { display: flex; gap: 6px; align-items: flex-start; line-height: 1.55; padding: 2px 0; font-size: 11px; }
.rld-check__ico { flex: 0 0 auto; width: 14px; text-align: center; font-weight: 700; }
.rld-check__title { min-width: 0; }
.rld-check__detail { color: ${T.muted}; font-size: 10.5px; word-break: break-word; }
.rld-actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px 10px; border-top: 1px solid ${T.border}; background: ${T.sidebar}; flex: 0 0 auto; }
.rld-notice { padding: 6px 12px; font-size: 11px; color: ${T.text2}; background: ${T.surface2}; border-bottom: 1px solid ${T.border}; flex: 0 0 auto; display: flex; align-items: center; gap: 8px; }
.rld-notice--bad { color: ${T.bad}; }
.rld-link { color: #0F4C5C; text-decoration: underline; cursor: pointer; }
.rld-field { width: 100%; border: 1px solid ${T.border}; border-radius: 6px; background: ${T.surface}; color: ${T.text}; font: inherit; font-size: 11px; padding: 6px 8px; outline: none; }
.rld-field:focus { border-color: ${T.brand}; }
.rld-textarea { width: 100%; min-height: 70px; resize: vertical; border: 1px solid ${T.border}; border-radius: 6px; background: ${T.surface}; color: ${T.text}; font: inherit; font-size: 11px; padding: 6px 8px; outline: none; }
.rld-entry { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 7px; border: 1px solid transparent; border-radius: 6px;
  background: transparent; color: ${T.text2}; font: inherit; font-size: 11px; cursor: pointer; }
.rld-entry:hover { background: ${T.surface2}; color: ${T.text}; }
.rld-record { border: 1px solid ${T.border}; border-radius: 8px; padding: 8px 10px; background: ${T.surface}; display: flex; flex-direction: column; gap: 5px; }
.rld-record__title { font-size: 11.5px; font-weight: 600; line-height: 1.45; word-break: break-word; }
.rld-record__row { display: flex; flex-wrap: wrap; gap: 4px 8px; color: ${T.muted}; font-size: 10.5px; }
`

    function Glyph({ size = 13 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M4 5.5h16v13H4z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }),
        h('path', { d: 'M8 9h8M8 12.5h8M8 16h4.5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
      )
    }

    function getService(ctx, name) {
      try {
        if (typeof ctx.get === 'function') return ctx.get(name) ?? null
        return ctx[name] ?? null
      } catch {
        return null
      }
    }

    function formatBytes(bytes) {
      const value = Number(bytes) || 0
      if (value < 1024) return value + 'B'
      if (value < 1024 * 1024) return (value / 1024).toFixed(1) + 'KB'
      return (value / (1024 * 1024)).toFixed(1) + 'MB'
    }

    const STATUS_LABEL = {
      idle: '未生成',
      generated: '已生成',
      copied: '已复制',
      draft_ready: '草稿',
      published: '已发布',
      failed: '失败',
    }
    const PLATFORM_LABEL = { wechat: '公众号', csdn: 'CSDN', bilibili: 'B站' }

    async function getJson(url) {
      const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data || data.ok === false) throw new Error((data && (data.detail || data.error)) || `HTTP ${res.status}`)
      return data
    }

    async function postJson(path, body) {
      const res = await fetch(API + path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data || data.ok === false) throw new Error((data && (data.detail || data.error)) || `HTTP ${res.status}`)
      return data
    }

    function legacyCopyElement(el) {
      try {
        const range = document.createRange()
        range.selectNodeContents(el)
        const sel = window.getSelection()
        sel.removeAllRanges()
        sel.addRange(range)
        const ok = document.execCommand('copy')
        sel.removeAllRanges()
        return ok
      } catch {
        return false
      }
    }

    async function copyPlainText(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(text)
          return true
        } catch {
          /* fall through */
        }
      }
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.focus()
        area.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(area)
        return ok
      } catch {
        return false
      }
    }

    function makePanel() {
      return function RelayDeskPanel() {
        const [articles, setArticles] = React.useState([])
        const [selected, setSelected] = React.useState('')
        const [platform, setPlatform] = React.useState('wechat')
        const [data, setData] = React.useState(null)
        const [loading, setLoading] = React.useState(false)
        const [busy, setBusy] = React.useState('')
        const [error, setError] = React.useState('')
        const [notice, setNotice] = React.useState('')
        const [view, setView] = React.useState('desk')
        const [records, setRecords] = React.useState([])
        const [roots, setRoots] = React.useState([])
        const [editRoots, setEditRoots] = React.useState(false)
        const [rootsText, setRootsText] = React.useState('')
        const [exportInfo, setExportInfo] = React.useState(null)
        const previewRef = React.useRef(null)

        function showNotice(message, delay) {
          setNotice(message)
          if (delay) {
            window.setTimeout(() => {
              setNotice((prev) => (prev === message ? '' : prev))
            }, delay)
          }
        }

        async function loadArticles(preferId) {
          setError('')
          try {
            const res = await getJson(`${API}?articles=1&t=${Date.now()}`)
            const list = Array.isArray(res.articles) ? res.articles : []
            setArticles(list)
            setRoots(Array.isArray(res.roots) ? res.roots : [])
            setRootsText((Array.isArray(res.roots) ? res.roots : []).join('\n'))
            const next = preferId && list.some((item) => item.id === preferId) ? preferId : list[0] ? list[0].id : ''
            setSelected(next)
            if (!next) setData(null)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          }
        }

        async function loadArticle(id, plat) {
          if (!id) return
          setLoading(true)
          setError('')
          try {
            const res = await getJson(`${API}?article=${encodeURIComponent(id)}&platform=${encodeURIComponent(plat || platform)}&t=${Date.now()}`)
            setData(res)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
            setData(null)
          } finally {
            setLoading(false)
          }
        }

        async function loadRecords() {
          try {
            const res = await getJson(`${API}?records=1&t=${Date.now()}`)
            setRecords(Array.isArray(res.records) ? res.records : [])
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          }
        }

        React.useEffect(() => {
          loadArticles()
        }, [])

        React.useEffect(() => {
          if (selected) loadArticle(selected, platform)
        }, [selected, platform])

        React.useEffect(() => {
          if (view === 'records') loadRecords()
        }, [view])

        const article = data && data.article ? data.article : null
        const checks = data && data.checks ? data.checks : null
        const states = data && data.state ? data.state : {}
        const platformKey = platform

        async function handleRender() {
          if (!selected || busy) return
          setBusy('render')
          setError('')
          try {
            const res = await postJson('/render', { article: selected, platform })
            setData(res)
            showNotice('已生成预览与发布文件（本地）', 3200)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          } finally {
            setBusy('')
          }
        }

        async function handleExport() {
          if (!selected || busy) return
          setBusy('export')
          setError('')
          try {
            const res = await postJson('/export', { article: selected })
            setExportInfo(res)
            if (res.state) setData((prev) => (prev ? Object.assign({}, prev, { state: res.state }) : prev))
            showNotice(`发布包已导出：${res.zipName}`, 3600)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          } finally {
            setBusy('')
          }
        }

        async function recordCopy(plat) {
          try {
            const res = await postJson('/copy', { article: selected, platform: plat })
            setData((prev) => {
              if (!prev) return prev
              const nextState = Object.assign({}, prev.state, { [plat]: res.state })
              return Object.assign({}, prev, { state: nextState })
            })
          } catch {
            /* copy-to-clipboard success should not be hidden by a ledger write failure */
          }
        }

        async function handleCopyWechat() {
          if (!previewRef.current) return
          let ok = false
          try {
            const html = previewRef.current.innerHTML
            const text = previewRef.current.innerText || ''
            if (navigator.clipboard && window.ClipboardItem) {
              try {
                const item = new ClipboardItem({
                  'text/html': new Blob([html], { type: 'text/html' }),
                  'text/plain': new Blob([text], { type: 'text/plain' }),
                })
                await navigator.clipboard.write([item])
                ok = true
              } catch {
                ok = false
              }
            }
          } catch {
            ok = false
          }
          if (!ok) ok = legacyCopyElement(previewRef.current)
          if (ok) {
            showNotice('已复制公众号富文本，去公众号粘贴', 3000)
            recordCopy('wechat')
          } else {
            showNotice('复制失败：请在预览区手动全选复制', 3800)
          }
        }

        async function handleCopyText() {
          if (!data || !data.previewText) return
          const ok = await copyPlainText(data.previewText)
          if (ok) {
            showNotice(`已复制 ${PLATFORM_LABEL[platform]} 发布文案`, 3000)
            recordCopy(platform)
          } else {
            showNotice('复制失败，请打开预览区手动复制', 3600)
          }
        }

        async function handleMarkPublished() {
          if (!article) return
          let link = ''
          try {
            link = window.prompt('粘贴发布后的链接（可留空）', (states[platform] && states[platform].url) || '') || ''
          } catch {
            link = ''
          }
          try {
            const res = await postJson('/record', { article: selected, platform, status: 'published', url: link })
            setData((prev) => {
              if (!prev) return prev
              return Object.assign({}, prev, { state: Object.assign({}, prev.state, { [platform]: res.state }) })
            })
            showNotice('已记为已发布', 2500)
            if (view === 'records') loadRecords()
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          }
        }

        async function handleSaveRoots() {
          const list = rootsText
            .split(/\r?\n/)
            .map((item) => item.trim())
            .filter(Boolean)
          setBusy('roots')
          setError('')
          try {
            const res = await postJson('/config', { roots: list })
            setRoots(res.config.roots || [])
            setEditRoots(false)
            await loadArticles(selected)
            showNotice('稿件目录已更新', 2400)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          } finally {
            setBusy('')
          }
        }

        function selectArticle(id) {
          setSelected(id)
          setExportInfo(null)
          setNotice('')
        }

        const checkIco = (level) => (level === 'pass' ? '✓' : level === 'warn' ? '!' : '✕')
        const checkColor = (level) => (level === 'pass' ? T.ok : level === 'warn' ? T.warn : T.bad)

        const header = h(
          'div',
          { className: 'rld-head' },
          h(
            'div',
            { className: 'rld-brand' },
            h('span', { className: 'rld-brand__glyph' }, h(Glyph, { size: 13 })),
            h('span', { className: 'rld-brand__name' }, '发布台 RelayDesk'),
            h('span', { className: 'rld-brand__ver' }, 'v0.1')
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'rld-btn rld-btn--ghost',
              title: '编辑稿件目录',
              onClick: () => {
                setEditRoots((v) => !v)
                setRootsText((roots || []).join('\n'))
              },
            },
            '目录'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'rld-btn rld-btn--ghost',
              title: '刷新',
              onClick: () => {
                loadArticles(selected)
                if (selected) loadArticle(selected, platform)
              },
            },
            '刷新'
          )
        )

        const viewTabs = h(
          'div',
          { className: 'rld-tabs' },
          h(
            'button',
            { type: 'button', className: 'rld-tab', 'data-on': view === 'desk' ? '1' : '0', onClick: () => setView('desk') },
            '发布工作台'
          ),
          h(
            'button',
            { type: 'button', className: 'rld-tab', 'data-on': view === 'records' ? '1' : '0', onClick: () => setView('records') },
            '发布记录'
          )
        )

        const notices = []
        if (error) notices.push(h('div', { key: 'err', className: 'rld-notice rld-notice--bad' }, error))
        if (notice) notices.push(h('div', { key: 'ok', className: 'rld-notice' }, notice))
        if (exportInfo) {
          notices.push(
            h(
              'div',
              { key: 'zip', className: 'rld-notice' },
              h('span', null, `ZIP ${formatBytes(exportInfo.zipSize)}`),
              h(
                'a',
                {
                  className: 'rld-link',
                  href: exportInfo.downloadUrl,
                  download: exportInfo.zipName,
                  onClick: (e) => {
                    e.preventDefault()
                    window.open(exportInfo.downloadUrl, '_blank', 'noopener')
                  },
                },
                '下载发布包'
              )
            )
          )
        }

        let body = null
        if (editRoots) {
          body = h(
            'div',
            { className: 'rld-body' },
            h(
              'div',
              { className: 'rld-card' },
              h('div', { className: 'rld-card__title' }, '稿件目录（每行一个本机路径）'),
              h('textarea', {
                className: 'rld-textarea',
                value: rootsText,
                placeholder: '/home/user/your-content-folder',
                onChange: (e) => setRootsText(e.target.value),
              }),
              h(
                'div',
                { style: { display: 'flex', gap: 6, marginTop: 8 } },
                h('button', { type: 'button', className: 'rld-btn rld-btn--primary', disabled: busy === 'roots', onClick: handleSaveRoots }, busy === 'roots' ? '保存中…' : '保存目录'),
                h('button', { type: 'button', className: 'rld-btn', onClick: () => setEditRoots(false) }, '取消')
              ),
              h('div', { style: { marginTop: 8, color: T.muted, fontSize: 10.5, lineHeight: 1.6 } }, '发布台只读取这些目录下的 Markdown 源稿与素材，不上传、不出网。')
            )
          )
        } else if (view === 'records') {
          body = h(
            'div',
            { className: 'rld-body' },
            records.length === 0
              ? h('div', { className: 'rld-empty' }, '还没有发布记录。生成、复制或标记已发布后会出现在这里。')
              : records.map((rec) =>
                  h(
                    'div',
                    { key: rec.slug + rec.path, className: 'rld-record' },
                    h('div', { className: 'rld-record__title' }, rec.title || rec.slug),
                    h(
                      'div',
                      { className: 'rld-record__row' },
                      ['wechat', 'csdn', 'bilibili'].map((key) => {
                        const st = (rec.platforms && rec.platforms[key]) || {}
                        return h(
                          'span',
                          { key, style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
                          h('span', { className: 'rld-dot', 'data-s': st.status || 'idle' }),
                          `${PLATFORM_LABEL[key]} · ${STATUS_LABEL[st.status] || st.status || '未生成'}`
                        )
                      })
                    ),
                    ['wechat', 'csdn', 'bilibili'].map((key) => {
                      const st = (rec.platforms && rec.platforms[key]) || {}
                      if (!st.url) return null
                      return h(
                        'div',
                        { key: 'url-' + key, className: 'rld-record__row' },
                        h('span', null, PLATFORM_LABEL[key] + '：'),
                        h('a', { className: 'rld-link', href: st.url, target: '_blank', rel: 'noreferrer noopener' }, st.url)
                      )
                    })
                  )
                )
          )
        } else if (roots.length === 0) {
          body = h(
            'div',
            { className: 'rld-body' },
            h(
              'div',
              { className: 'rld-empty' },
              '还没有配置稿件目录。点右上角「目录」，填入存放 Markdown 源稿的本机文件夹路径即可开始。'
            )
          )
        } else if (articles.length === 0) {
          body = h(
            'div',
            { className: 'rld-body' },
            h('div', { className: 'rld-empty' }, '已配置的目录里没有找到带 frontmatter（title）或旧版「主标题」的 Markdown 稿件。')
          )
        } else if (loading && !data) {
          body = h('div', { className: 'rld-body' }, h('div', { className: 'rld-empty' }, '正在读取稿件与素材…'))
        } else if (data && article) {
          const preview =
            platform === 'wechat'
              ? h(
                  'div',
                  { className: 'rld-card' },
                  h(
                    'div',
                    { className: 'rld-card__title' },
                    h('span', null, '公众号正文预览（内联样式）'),
                    h('span', { style: { color: T.muted, fontWeight: 400 } }, `${data.stats ? data.stats.images : 0} 个图片位 · ${data.stats ? data.stats.li : 0} 个列表项`)
                  ),
                  h(
                    'div',
                    { className: 'rld-preview', style: { maxHeight: 380 } },
                    h('div', {
                      className: 'rld-content',
                      id: 'rld-wechat-content',
                      ref: previewRef,
                      dangerouslySetInnerHTML: { __html: data.previewHtml || '' },
                    })
                  )
                )
              : h(
                  'div',
                  { className: 'rld-card' },
                  h('div', { className: 'rld-card__title' }, `${PLATFORM_LABEL[platform]} 发布文案预览`),
                  h('div', { className: 'rld-preview' }, h('pre', null, data.previewText || ''))
                )

          const checkCard = checks
            ? h(
                'div',
                { className: 'rld-card' },
                h(
                  'div',
                  { className: 'rld-card__title' },
                  h('span', null, '发布前检查'),
                  h(
                    'span',
                    { style: { fontWeight: 400, color: T.muted } },
                    `通过 ${checks.summary.pass} · 提醒 ${checks.summary.warn} · 错误 ${checks.summary.error}`
                  )
                ),
                checks.items.map((item, index) =>
                  h(
                    'div',
                    { key: item.id || index, className: 'rld-check' },
                    h('span', { className: 'rld-check__ico', style: { color: checkColor(item.level) } }, checkIco(item.level)),
                    h(
                      'div',
                      { className: 'rld-check__title' },
                      h('div', null, item.title),
                      item.detail ? h('div', { className: 'rld-check__detail' }, item.detail) : null
                    )
                  )
                )
              )
            : null

          const actions =
            platform === 'wechat'
              ? [
                  h('button', { key: 'copy', type: 'button', className: 'rld-btn rld-btn--primary', onClick: handleCopyWechat }, '复制全文到公众号'),
                  h('button', { key: 'render', type: 'button', className: 'rld-btn', disabled: busy === 'render', onClick: handleRender }, busy === 'render' ? '生成中…' : '生成 / 刷新'),
                ]
              : [
                  h('button', { key: 'copy', type: 'button', className: 'rld-btn rld-btn--primary', onClick: handleCopyText }, platform === 'csdn' ? '复制 CSDN Markdown' : '复制 B站发布文案'),
                  h('button', { key: 'render', type: 'button', className: 'rld-btn', disabled: busy === 'render', onClick: handleRender }, busy === 'render' ? '生成中…' : '生成 / 刷新'),
                ]

          body = h(
            React.Fragment,
            null,
            h(
              'div',
              { className: 'rld-toolbar' },
              h(
                'select',
                {
                  className: 'rld-select',
                  value: selected,
                  'aria-label': '选择稿件',
                  onChange: (e) => selectArticle(e.target.value),
                },
                articles.map((item) => h('option', { key: item.id, value: item.id }, item.title))
              )
            ),
            h(
              'div',
              { className: 'rld-meta' },
              h('strong', null, article.title),
              h('br'),
              `${article.author || '未设置作者'} · ${article.legacy ? '旧版发布稿' : 'Markdown + frontmatter'} · ${article.relativePath || article.path}`,
              article.summary ? h('div', { style: { marginTop: 3 } }, article.summary) : null
            ),
            h(
              'div',
              { className: 'rld-tabs' },
              ['wechat', 'csdn', 'bilibili'].map((key) =>
                h(
                  'button',
                  {
                    key,
                    type: 'button',
                    className: 'rld-tab',
                    'data-on': platform === key ? '1' : '0',
                    onClick: () => setPlatform(key),
                  },
                  h('span', { className: 'rld-dot', 'data-s': (states[key] && states[key].status) || 'idle' }),
                  PLATFORM_LABEL[key]
                )
              )
            ),
            h(
              'div',
              { className: 'rld-body' },
              h(
                'div',
                { className: 'rld-statusline' },
                h('span', { className: 'rld-chip' }, `${PLATFORM_LABEL[platformKey]} · ${STATUS_LABEL[(states[platformKey] && states[platformKey].status) || 'idle']}`),
                states[platformKey] && states[platformKey].url
                  ? h('a', { className: 'rld-link', href: states[platformKey].url, target: '_blank', rel: 'noreferrer noopener' }, '已发布链接')
                  : null,
                h(
                  'button',
                  { type: 'button', className: 'rld-btn rld-btn--ghost', onClick: handleMarkPublished },
                  states[platformKey] && states[platformKey].status === 'published' ? '更新发布链接' : '标记已发布'
                )
              ),
              preview,
              checkCard
            ),
            h(
              'div',
              { className: 'rld-actions' },
              ...actions,
              h('button', { key: 'export', type: 'button', className: 'rld-btn rld-btn--accent', disabled: busy === 'export', onClick: handleExport }, busy === 'export' ? '打包中…' : '导出发布包 ZIP')
            )
          )
        } else {
          body = h('div', { className: 'rld-body' }, h('div', { className: 'rld-empty' }, '选择一篇稿件开始。'))
        }

        return h(
          'div',
          { className: 'rld-root' },
          h('style', null, CSS),
          header,
          viewTabs,
          h('div', null, ...notices),
          body
        )
      }
    }

    function makeTitle() {
      return function RelayDeskTitle() {
        return h(
          'span',
          { style: { display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 } },
          h(Glyph, { size: 12 }),
          h('span', null, '发布台')
        )
      }
    }

    function makeEntry(openPanel) {
      return function RelayDeskEntryButton() {
        return h(
          'button',
          {
            type: 'button',
            className: 'rld-entry',
            title: '打开发布台 RelayDesk',
            'aria-label': '打开发布台 RelayDesk',
            onClick: openPanel,
          },
          h(Glyph, { size: 13 }),
          h('span', null, '发布台')
        )
      }
    }

    function openSessionById(ctx, sessionId) {
      const uiWorkspace = getService(ctx, 'uiWorkspace')
      if (typeof uiWorkspace?.openSession !== 'function') return
      try {
        uiWorkspace.openSession(sessionId)
      } catch {
        try {
          uiWorkspace.openSession({ kind: 'id', id: sessionId })
        } catch {
          /* ignore */
        }
      }
    }

    function makeOpener(ctx) {
      return function openPanel() {
        const layout = getService(ctx, 'layout')
        const right = getService(ctx, 'sidebarRight')
        try {
          if (typeof layout?.openRightbar === 'function') layout.openRightbar(true, false)
        } catch {
          /* ignore */
        }
        const opened = () => {
          try {
            const tabs = right?.openTabs?.getSnapshot?.()
            if (!Array.isArray(tabs)) return false
            return tabs.some((row) => row && row.kind === KIND)
          } catch {
            return false
          }
        }
        try {
          if (typeof right?.openTab === 'function') right.openTab(KIND)
        } catch {
          /* ignore */
        }
        if (!opened()) {
          try {
            if (typeof right?.openTab === 'function') right.openTab(KIND, { params: {} })
          } catch {
            /* ignore */
          }
        }
      }
    }

    async function apply(ctx) {
      const tabs = ctx.sidebarRightTabs
      if (!tabs || typeof tabs.register !== 'function') return
      const openPanel = makeOpener(ctx)
      const definition = {
        id: ID,
        kind: KIND,
        title: () => '发布台',
        priority: 'extension',
        keepMounted: false,
        guide: [
          {
            id: 'relaydesk.open',
            order: 35,
            title: () => '发布台',
            description: () => '一份 Markdown 稿，生成公众号可粘贴版、CSDN/B站发布包与发布前检查',
          },
        ],
      }
      let disposeTab = null
      try {
        disposeTab = tabs.register(definition)
      } catch (error) {
        console.warn('[relaydesk] 右栏 tab 登记失败：', error)
        return
      }

      const slots = getService(ctx, 'slots')
      let disposeBody = null
      let disposeTitle = null
      let disposeEntry = null
      if (typeof slots?.inject === 'function' && typeof slots.register === 'function') {
        try {
          disposeBody = slots.inject('sidebar.right.pane.tab', () => slots.register({ name: 'sidebar.right.pane.tab', key: ID }, makePanel()))
          disposeTitle = slots.inject('sidebar.right.pane.tab.title', () => slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, makeTitle()))
        } catch (error) {
          console.warn('[relaydesk] 面板正文挂载失败：', error)
        }
        try {
          disposeEntry = slots.inject('conversation.input.right', () =>
            slots.register({ name: 'conversation.input.right', id: 'dsh-relaydesk-entry', order: 45 }, makeEntry(openPanel))
          )
        } catch (error) {
          console.warn('[relaydesk] 输入框入口挂载失败：', error)
        }
      }

      const cleanup = () => {
        for (const dispose of [disposeEntry, disposeTitle, disposeBody, disposeTab]) {
          try {
            dispose?.()
          } catch {
            /* ignore */
          }
        }
      }
      if (typeof ctx.effect === 'function') ctx.effect(() => cleanup)
      else if (typeof ctx.on === 'function') ctx.on('dispose', cleanup)
    }

    return {
      inject: ['sidebarRightTabs'],
      apply,
      __test: { makePanel, makeTitle, makeEntry },
    }
  },
})