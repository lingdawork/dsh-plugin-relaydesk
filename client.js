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
.rld-dot[data-s="draft_ready"] { background: #8E5BD9; }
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
    const PLATFORM_EDITOR = {
      csdn: 'https://editor.csdn.net/md/',
      bilibili: 'https://member.bilibili.com/platform/upload/video/frame',
    }

    function formatTime(ts) {
      const num = Number(ts) || 0
      if (!num) return ''
      try {
        return new Date(num).toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      } catch {
        return ''
      }
    }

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
      if (!res.ok || !data || data.ok === false) {
        const err = new Error((data && (data.detail || data.message || data.hint || data.error)) || `HTTP ${res.status}`)
        err.data = data
        err.hint = data && data.hint
        err.status = res.status
        throw err
      }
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
        const [wechatStatus, setWechatStatus] = React.useState(null)
        const [editWechat, setEditWechat] = React.useState(false)
        const [wechatForm, setWechatForm] = React.useState({
          enabled: false,
          appIdRef: 'WECHAT_APP_ID',
          appSecretRef: 'WECHAT_APP_SECRET',
          apiBase: 'https://api.weixin.qq.com',
          author: '',
        })
        const [wechatResult, setWechatResult] = React.useState(null)
        const [wechatConfirm, setWechatConfirm] = React.useState(false)
        const [confirmAction, setConfirmAction] = React.useState('draft')
        const [ledgerSummary, setLedgerSummary] = React.useState(null)
        const [recordFilter, setRecordFilter] = React.useState('all')
        const previewRef = React.useRef(null)

        function showNotice(message, delay) {
          setNotice(message)
          if (delay) {
            window.setTimeout(() => {
              setNotice((prev) => (prev === message ? '' : prev))
            }, delay)
          }
        }

        function clearTransient() {
          setNotice('')
          setError('')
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
            setLedgerSummary(res.summary || null)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          }
        }

        async function loadWechatConfig() {
          try {
            const res = await getJson(`${API}?config=1&t=${Date.now()}`)
            if (res.config && res.config.wechat) setWechatForm((prev) => Object.assign({}, prev, res.config.wechat))
            if (res.wechat) setWechatStatus(res.wechat)
          } catch {
            /* config load failure must not hide the publishing desk */
          }
        }

        React.useEffect(() => {
          loadArticles()
          loadWechatConfig()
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

        async function handleSaveWechat() {
          setBusy('wechat-save')
          setError('')
          try {
            const res = await postJson('/config', { wechat: wechatForm })
            if (res.config && res.config.wechat) setWechatForm((prev) => Object.assign({}, prev, res.config.wechat))
            if (res.wechat) setWechatStatus(res.wechat)
            setEditWechat(false)
            showNotice('公众号草稿设置已保存（只保存引用名，不保存明文密钥）', 3200)
          } catch (err) {
            setError(String(err && err.message ? err.message : err))
          } finally {
            setBusy('')
          }
        }

        async function handleWechatCheck() {
          if (busy) return
          setBusy('wechat-check')
          clearTransient()
          setWechatResult(null)
          try {
            const res = await postJson('/wechat/check', {})
            setWechatResult({ type: 'check', data: res })
            showNotice(res.ok ? '公众号接口权限自检通过' : '公众号接口权限自检未通过', 3000)
          } catch (err) {
            const hint = err && err.hint ? ` ${err.hint}` : ''
            setNotice('')
            setError(`${err && err.message ? err.message : err}${hint}`)
          } finally {
            setBusy('')
          }
        }

        async function confirmWechatDraft(force) {
          if (!selected || busy) return
          const mode = confirmAction === 'retry' ? 'retry' : 'draft'
          setBusy('wechat-draft')
          clearTransient()
          try {
            const body = mode === 'retry'
              ? { article: selected, platform: 'wechat', confirm: true }
              : { article: selected, confirm: true, force: force === true }
            const res = await postJson(mode === 'retry' ? '/retry' : '/wechat/draft', body)
            setWechatConfirm(false)
            setConfirmAction('draft')
            setWechatResult({ type: 'draft', data: res })
            if (res.state) {
              setData((prev) => (prev ? Object.assign({}, prev, { state: res.state }) : prev))
            }
            const prefix = mode === 'retry' ? '重试成功：' : ''
            showNotice(res.reused ? `${prefix}已复用已有草稿：${res.draftId}` : `${prefix}公众号草稿已创建并回查通过：${res.draftId}`, 4200)
          } catch (err) {
            setWechatConfirm(false)
            setConfirmAction('draft')
            const hint = err && err.hint ? ` ${err.hint}` : ''
            setNotice('')
            setError(`${err && err.message ? err.message : err}${hint}`)
            const st = err && err.data && err.data.state
            if (st) setData((prev) => (prev ? Object.assign({}, prev, { state: st }) : prev))
          } finally {
            setBusy('')
          }
        }

        function askWechatConfirm(mode) {
          setError('')
          setWechatResult(null)
          setConfirmAction(mode)
          setWechatConfirm(true)
        }

        async function handleBrowserDraft(plat) {
          if (!selected || busy) return
          const target = plat || platform
          let tab = null
          try {
            tab = window.open('about:blank', '_blank')
          } catch {
            tab = null
          }
          setBusy('browser-' + target)
          clearTransient()
          try {
            const res = await postJson('/browser-draft', { article: selected, platform: target })
            if (res.state) setData((prev) => (prev ? Object.assign({}, prev, { state: res.state }) : prev))
            showNotice(`浏览器辅助草稿已准备：${res.draftId}`, 3600)
            if (res.pageUrl) {
              const href = new URL(res.pageUrl, window.location.origin).href
              if (tab) {
                try {
                  tab.opener = null
                  tab.location.href = href
                } catch {
                  tab = null
                }
              }
              if (!tab) showNotice('草稿页已准备，请点击「打开草稿页」', 4200)
            }
          } catch (err) {
            if (tab) {
              try { tab.close() } catch { /* ignore */ }
            }
            const hint = err && err.hint ? ` ${err.hint}` : ''
            setNotice('')
            setError(`${err && err.message ? err.message : err}${hint}`)
            const st = err && err.data && err.data.state
            if (st) setData((prev) => (prev ? Object.assign({}, prev, { state: st }) : prev))
          } finally {
            setBusy('')
          }
        }

        function openBrowserDraftPage(plat) {
          const b = states[plat] && states[plat].browserDraft
          if (!b || !b.pageUrl) {
            showNotice('请先生成浏览器辅助草稿', 2600)
            return
          }
          window.open(b.pageUrl, '_blank', 'noopener')
        }

        function openPlatformEditor(plat) {
          const b = states[plat] && states[plat].browserDraft
          const url = (b && b.editorUrl) || PLATFORM_EDITOR[plat]
          if (url) window.open(url, '_blank', 'noopener')
        }

        async function retryBrowserPlatform(plat) {
          if (!selected || busy) return
          setBusy('retry-' + plat)
          clearTransient()
          try {
            const res = await postJson('/retry', { article: selected, platform: plat })
            if (res.state) setData((prev) => (prev ? Object.assign({}, prev, { state: res.state }) : prev))
            showNotice(`${PLATFORM_LABEL[plat]} 重试成功：浏览器辅助草稿已准备`, 3600)
            if (res.pageUrl) window.open(res.pageUrl, '_blank', 'noopener')
          } catch (err) {
            const hint = err && err.hint ? ` ${err.hint}` : ''
            setNotice('')
            setError(`${err && err.message ? err.message : err}${hint}`)
            const st = err && err.data && err.data.state
            if (st) setData((prev) => (prev ? Object.assign({}, prev, { state: st }) : prev))
          } finally {
            setBusy('')
          }
        }

        async function handleRecordRetry(rec, plat) {
          if (busy) return
          if (plat === 'wechat') {
            let ok = false
            try {
              ok = window.confirm('重试创建公众号草稿？只创建草稿并回查，不会发布或群发。')
            } catch {
              ok = false
            }
            if (!ok) return
          }
          const key = `record-retry-${rec.slug}-${plat}`
          setBusy(key)
          clearTransient()
          try {
            const res = await postJson('/retry', {
              article: rec.path || rec.slug,
              platform: plat,
              confirm: plat === 'wechat' ? true : undefined,
            })
            const nextStatus = res.state && res.state[plat] ? res.state[plat].status : 'draft_ready'
            showNotice(`已重试 ${PLATFORM_LABEL[plat]}：${STATUS_LABEL[nextStatus] || nextStatus}`, 3200)
            await loadRecords()
            if (res.pageUrl) window.open(res.pageUrl, '_blank', 'noopener')
          } catch (err) {
            const hint = err && err.hint ? ` ${err.hint}` : ''
            setNotice('')
            setError(`${err && err.message ? err.message : err}${hint}`)
            await loadRecords()
          } finally {
            setBusy('')
          }
        }

        function selectArticle(id) {
          setSelected(id)
          setExportInfo(null)
          setNotice('')
          setWechatResult(null)
          setWechatConfirm(false)
          setConfirmAction('draft')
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
            h('span', { className: 'rld-brand__ver' }, 'v0.3')
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'rld-btn rld-btn--ghost',
              title: '公众号草稿 API 设置',
              onClick: () => {
                setEditWechat((v) => !v)
                setEditRoots(false)
                loadWechatConfig()
              },
            },
            '公众号'
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'rld-btn rld-btn--ghost',
              title: '编辑稿件目录',
              onClick: () => {
                setEditRoots((v) => !v)
                setEditWechat(false)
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
            { type: 'button', className: 'rld-tab', 'data-on': view === 'desk' ? '1' : '0', onClick: () => { clearTransient(); setView('desk') } },
            '发布工作台'
          ),
          h(
            'button',
            { type: 'button', className: 'rld-tab', 'data-on': view === 'records' ? '1' : '0', onClick: () => { clearTransient(); setView('records') } },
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
        if (editWechat) {
          const fieldRow = (label, key, placeholder, hint) =>
            h(
              'div',
              { style: { marginBottom: 9 } },
              h('div', { style: { fontSize: 10.5, color: T.text2, marginBottom: 3 } }, label),
              h('input', {
                className: 'rld-field',
                value: wechatForm[key] || '',
                placeholder,
                onChange: (e) => setWechatForm((prev) => Object.assign({}, prev, { [key]: e.target.value })),
              }),
              hint ? h('div', { style: { marginTop: 3, color: T.muted, fontSize: 10, lineHeight: 1.5 } }, hint) : null
            )
          body = h(
            'div',
            { className: 'rld-body' },
            h(
              'div',
              { className: 'rld-card' },
              h('div', { className: 'rld-card__title' }, '公众号草稿 API 设置（只建草稿，不发布）'),
              h(
                'label',
                { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 9, fontSize: 11 } },
                h('input', {
                  type: 'checkbox',
                  checked: wechatForm.enabled === true,
                  onChange: (e) => setWechatForm((prev) => Object.assign({}, prev, { enabled: e.target.checked })),
                }),
                '启用公众号草稿 API 模式'
              ),
              fieldRow('AppID 凭证引用名', 'appIdRef', 'WECHAT_APP_ID', '引用 DSH 凭证或环境变量中的变量名，不填写 AppID 明文。'),
              fieldRow('AppSecret 凭证引用名', 'appSecretRef', 'WECHAT_APP_SECRET', '插件不会读取展示或落盘明文 AppSecret，也不发送给前端。'),
              fieldRow('接口地址（高级）', 'apiBase', 'https://api.weixin.qq.com', '默认官方地址；测试时可指向本机协议兼容服务。'),
              fieldRow('作者覆盖（可选）', 'author', '默认使用品牌作者', '公众号草稿作者字段最多 16 个字符。'),
              h(
                'div',
                { style: { marginTop: 4, marginBottom: 9, padding: '7px 9px', borderRadius: 7, background: T.surface2, color: T.text2, fontSize: 10.5, lineHeight: 1.6 } },
                wechatStatus && wechatStatus.configured
                  ? '凭证引用已解析到值；可以运行「权限自检」。'
                  : `当前未解析到完整凭证：${wechatStatus ? `${wechatStatus.appIdConfigured ? 'AppID ✓' : 'AppID ✗'} ${wechatStatus.appSecretConfigured ? 'AppSecret ✓' : 'AppSecret ✗'}（引用 ${wechatForm.appIdRef || '-'} / ${wechatForm.appSecretRef || '-'}）` : '保存后可运行权限自检'}`
              ),
              h(
                'div',
                { style: { display: 'flex', gap: 6, marginTop: 8 } },
                h('button', { type: 'button', className: 'rld-btn rld-btn--primary', disabled: busy === 'wechat-save', onClick: handleSaveWechat }, busy === 'wechat-save' ? '保存中…' : '保存设置'),
                h('button', { type: 'button', className: 'rld-btn', onClick: () => setEditWechat(false) }, '取消')
              ),
              h('div', { style: { marginTop: 9, color: T.muted, fontSize: 10.5, lineHeight: 1.6 } }, '安全边界：只调用 stable_token、素材上传、草稿新增与草稿回查接口；永不调用发布/群发接口。')
            )
          )
        } else if (editRoots) {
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
          const filterBtn = (key, label) =>
            h(
              'button',
              {
                type: 'button',
                className: 'rld-btn' + (recordFilter === key ? ' rld-btn--primary' : ''),
                style: { minHeight: 22, padding: '0 8px', fontSize: 10.5 },
                onClick: () => setRecordFilter(key),
              },
              label
            )
          const filteredRecords = records.filter((rec) =>
            recordFilter === 'all'
              ? true
              : ['wechat', 'csdn', 'bilibili'].some((key) => ((rec.platforms && rec.platforms[key]) || {}).status === recordFilter)
          )
          body = h(
            'div',
            { className: 'rld-body' },
            h(
              'div',
              { className: 'rld-card' },
              h(
                'div',
                { className: 'rld-card__title' },
                h('span', null, '发布台账'),
                h(
                  'a',
                  {
                    className: 'rld-link',
                    href: API + '/ledger.csv',
                    target: '_blank',
                    rel: 'noreferrer noopener',
                    style: { fontWeight: 400 },
                  },
                  '导出 CSV'
                )
              ),
              h(
                'div',
                { style: { color: T.text2, fontSize: 10.5, lineHeight: 1.6, marginBottom: 7 } },
                ledgerSummary
                  ? `文章 ${ledgerSummary.articles} · 已发布 ${ledgerSummary.published} · 草稿 ${ledgerSummary.draftReady} · 失败 ${ledgerSummary.failed} · 尝试 ${ledgerSummary.attempts}`
                  : '统计加载中…'
              ),
              h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', gap: 5 } },
                filterBtn('all', '全部'),
                filterBtn('failed', '失败'),
                filterBtn('draft_ready', '草稿'),
                filterBtn('published', '已发布'),
                filterBtn('idle', '未开始')
              )
            ),
            filteredRecords.length === 0
              ? h(
                  'div',
                  { className: 'rld-empty' },
                  recordFilter === 'all' ? '还没有发布记录。生成、复制或标记已发布后会出现在这里。' : '当前筛选下没有记录。'
                )
              : filteredRecords.map((rec) => {
                  const retryBtn = (key, label) => {
                    const busyKey = `record-retry-${rec.slug}-${key}`
                    return h(
                      'button',
                      {
                        type: 'button',
                        className: 'rld-btn rld-btn--accent',
                        style: { minHeight: 20, padding: '0 7px', fontSize: 10.5 },
                        disabled: busy === busyKey,
                        onClick: () => handleRecordRetry(rec, key),
                      },
                      busy === busyKey ? '重试中…' : label
                    )
                  }
                  return h(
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
                      const browser = st.browserDraft
                      const draftKey = st.draftId || (browser && browser.id) || ''
                      if (!draftKey && !st.lastError && !st.attemptCount) return null
                      return h(
                        'div',
                        {
                          key: 'detail-' + key,
                          className: 'rld-record__row',
                          style: { alignItems: 'center' },
                        },
                        h('span', { style: { fontWeight: 600, color: T.text2 } }, PLATFORM_LABEL[key]),
                        draftKey
                          ? h(
                              'span',
                              null,
                              `草稿 ${draftKey}${st.draftId ? (st.draftVerified ? ' · 已回查' : '') : browser && browser.preparedAt ? ` · ${formatTime(browser.preparedAt)} 准备` : ''}`
                            )
                          : null,
                        browser && browser.pageUrl
                          ? h(
                              'a',
                              { className: 'rld-link', href: browser.pageUrl, target: '_blank', rel: 'noreferrer noopener' },
                              '打开草稿页'
                            )
                          : null,
                        st.attemptCount ? h('span', null, `尝试 ${st.attemptCount} 次`) : null,
                        st.lastError ? h('span', { style: { color: T.bad, wordBreak: 'break-word' } }, st.lastError) : null,
                        st.status === 'failed' ? retryBtn(key, '重试') : null
                      )
                    }),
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
                })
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

          const wState = states.wechat || {}
          const wc = wechatStatus || {}
          const wechatDraftCard =
            platform === 'wechat'
              ? h(
                  'div',
                  { className: 'rld-card', id: 'rld-wechat-draft' },
                  h(
                    'div',
                    { className: 'rld-card__title' },
                    h('span', null, '公众号草稿 API（只建草稿，不发布）'),
                    h(
                      'span',
                      { style: { fontWeight: 400, color: wc.configured ? T.ok : T.muted } },
                      wc.configured ? '凭证已配置' : '未配置'
                    )
                  ),
                  wc.configured
                    ? h(
                        'div',
                        { style: { color: T.text2, fontSize: 10.5, lineHeight: 1.6, marginBottom: 7 } },
                        `凭证引用 ${wc.appIdRef} / ${wc.appSecretRef} · 接口 ${wc.apiBase}`
                      )
                    : h(
                        'div',
                        { style: { color: T.muted, fontSize: 10.5, lineHeight: 1.6, marginBottom: 7 } },
                        '先在「公众号」设置里填写 AppID / AppSecret 凭证引用名（插件不保存明文密钥）。没有 API 权限时继续用「复制全文到公众号」。'
                      ),
                  wState.draftId
                    ? h(
                        'div',
                        { style: { marginBottom: 7, padding: '6px 8px', borderRadius: 6, background: T.surface2, fontSize: 10.5, lineHeight: 1.6, wordBreak: 'break-all' } },
                        h('div', null, `草稿 ID：${wState.draftId}`),
                        h('div', { style: { color: wState.draftVerified ? T.ok : T.bad } }, wState.draftVerified ? '回查校验：通过' : '回查校验：未通过'),
                        wState.lastError ? h('div', { style: { color: T.bad } }, wState.lastError) : null
                      )
                    : null,
                  wState.status === 'failed'
                    ? h(
                        'div',
                        { style: { marginBottom: 7, padding: '6px 8px', borderRadius: 6, border: `1px solid ${T.borderStrong}`, background: T.surface2, fontSize: 10.5, lineHeight: 1.6, wordBreak: 'break-word' } },
                        h('div', { style: { fontWeight: 600, color: T.bad, marginBottom: 2 } }, '最近一次失败'),
                        wState.lastError ? h('div', { style: { color: T.bad } }, wState.lastError) : null,
                        h(
                          'div',
                          { style: { color: T.muted } },
                          `尝试 ${wState.attemptCount || 0} 次${wState.lastAttemptAt ? ` · ${formatTime(wState.lastAttemptAt)}` : ''}`
                        )
                      )
                    : null,
                  h(
                    'div',
                    { style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: wechatResult || wechatConfirm ? 8 : 0 } },
                    h(
                      'button',
                      { type: 'button', className: 'rld-btn', disabled: busy === 'wechat-check', onClick: handleWechatCheck },
                      busy === 'wechat-check' ? '自检中…' : '权限自检'
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'rld-btn rld-btn--primary',
                        disabled: Boolean(busy) || (wechatStatus && !wechatStatus.configured),
                        onClick: () => askWechatConfirm('draft'),
                      },
                      busy === 'wechat-draft' && confirmAction === 'draft' ? '创建中…' : '生成公众号草稿'
                    ),
                    wState.status === 'failed'
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'rld-btn rld-btn--accent',
                            disabled: Boolean(busy),
                            onClick: () => askWechatConfirm('retry'),
                          },
                          busy === 'wechat-draft' && confirmAction === 'retry' ? '重试中…' : '重试创建草稿'
                        )
                      : null
                  ),
                  wechatConfirm
                    ? h(
                        'div',
                        { style: { padding: '8px 9px', borderRadius: 7, border: `1px solid ${T.borderStrong}`, background: T.surface2, fontSize: 10.5, lineHeight: 1.65 } },
                        h(
                          'div',
                          { style: { fontWeight: 600, marginBottom: 4 } },
                          confirmAction === 'retry' ? '确认重试创建公众号草稿？' : '确认在公众号后台创建草稿？'
                        ),
                        h(
                          'div',
                          { style: { color: T.text2, marginBottom: 7 } },
                          `将上传封面与 ${article.images ? article.images.length : 0} 张正文图，然后${confirmAction === 'retry' ? '重新' : ''}创建一篇草稿并回查校验。不会发布或群发，发布仍需你在公众号后台人工确认。`
                        ),
                        h(
                          'div',
                          { style: { display: 'flex', gap: 6 } },
                          h(
                            'button',
                            { type: 'button', className: 'rld-btn rld-btn--primary', disabled: busy === 'wechat-draft', onClick: () => confirmWechatDraft(false) },
                            busy === 'wechat-draft'
                              ? confirmAction === 'retry'
                                ? '重试中…'
                                : '创建草稿中…'
                              : confirmAction === 'retry'
                                ? '确认重试'
                                : '确认创建草稿'
                          ),
                          h('button', { type: 'button', className: 'rld-btn', onClick: () => setWechatConfirm(false) }, '取消')
                        )
                      )
                    : null,
                  wechatResult && wechatResult.type === 'check'
                    ? h(
                        'div',
                        { style: { marginTop: 7, display: 'flex', flexDirection: 'column', gap: 4 } },
                        (wechatResult.data.steps || []).map((step, idx) =>
                          h(
                            'div',
                            { key: step.name || idx, className: 'rld-check' },
                            h('span', { className: 'rld-check__ico', style: { color: step.ok ? T.ok : T.bad } }, step.ok ? '✓' : '✕'),
                            h(
                              'div',
                              { className: 'rld-check__title' },
                              h('div', null, `${step.title || step.name}：${step.ok ? '通过' : '未通过'}`),
                              h('div', { className: 'rld-check__detail' }, step.message || ''),
                              step.hint ? h('div', { className: 'rld-check__detail', style: { color: T.warn } }, step.hint) : null
                            )
                          )
                        )
                      )
                    : null,
                  wechatResult && wechatResult.type === 'draft'
                    ? h(
                        'div',
                        { style: { marginTop: 7, padding: '7px 9px', borderRadius: 7, background: T.surface2, fontSize: 10.5, lineHeight: 1.65, wordBreak: 'break-all' } },
                        h('div', { style: { fontWeight: 600, color: T.ok } }, wechatResult.data.reused ? '复用已有草稿（内容未变化）' : '草稿已创建并回查通过'),
                        h('div', null, `草稿 ID：${wechatResult.data.draftId}`),
                        h('div', { style: { color: T.muted } }, `回查字段：${(wechatResult.data.verify && wechatResult.data.verify.checks ? wechatResult.data.verify.checks.length : 0)} 项全部通过`)
                      )
                    : null,
                  h(
                    'div',
                    { style: { marginTop: 7, color: T.muted, fontSize: 10, lineHeight: 1.55 } },
                    '安全边界：只调用素材上传、draft/add 与 draft/get；不调用发布/群发接口。'
                  )
                )
              : null

          const bState = states[platformKey] || {}
          const bDraft = bState.browserDraft || null
          const browserBusyKey = 'browser-' + platformKey
          const browserRetryKey = 'retry-' + platformKey
          const browserCard =
            platform !== 'wechat'
              ? h(
                  'div',
                  { className: 'rld-card', id: 'rld-browser-draft' },
                  h(
                    'div',
                    { className: 'rld-card__title' },
                    h('span', null, `${PLATFORM_LABEL[platform]} 浏览器辅助草稿（不自动发布）`),
                    h(
                      'span',
                      { style: { fontWeight: 400, color: bState.status === 'failed' ? T.bad : bDraft ? T.ok : T.muted } },
                      bState.status === 'failed' ? '准备失败' : bDraft ? '已准备' : '未生成'
                    )
                  ),
                  h(
                    'div',
                    { style: { color: T.text2, fontSize: 10.5, lineHeight: 1.6, marginBottom: 7 } },
                    '生成独立草稿页，在浏览器里逐项复制标题、正文/简介和标签，再打开官方编辑器人工发布。插件不会登录平台或保存 Cookie。'
                  ),
                  bDraft
                    ? h(
                        'div',
                        { style: { marginBottom: 7, padding: '6px 8px', borderRadius: 6, background: T.surface2, fontSize: 10.5, lineHeight: 1.65, wordBreak: 'break-all' } },
                        h('div', null, `草稿 ID：${bDraft.id}`),
                        h(
                          'div',
                          { style: { color: T.muted } },
                          `内容版本：${(bDraft.contentHash || '').slice(0, 10)}${bDraft.preparedAt ? ` · 准备于 ${formatTime(bDraft.preparedAt)}` : ''}`
                        ),
                        h('div', { style: { color: T.text2 } }, '状态：待平台人工确认（插件不自动发布）')
                      )
                    : null,
                  bState.status === 'failed'
                    ? h(
                        'div',
                        { style: { marginBottom: 7, padding: '6px 8px', borderRadius: 6, border: `1px solid ${T.borderStrong}`, background: T.surface2, fontSize: 10.5, lineHeight: 1.6, wordBreak: 'break-word' } },
                        h('div', { style: { fontWeight: 600, color: T.bad, marginBottom: 2 } }, '最近一次失败'),
                        bState.lastError ? h('div', { style: { color: T.bad } }, bState.lastError) : null,
                        h(
                          'div',
                          { style: { color: T.muted } },
                          `尝试 ${bState.attemptCount || 0} 次${bState.lastAttemptAt ? ` · ${formatTime(bState.lastAttemptAt)}` : ''}`
                        )
                      )
                    : null,
                  h(
                    'div',
                    { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'rld-btn rld-btn--primary',
                        disabled: Boolean(busy),
                        onClick: () => handleBrowserDraft(platformKey),
                      },
                      busy === browserBusyKey ? '准备中…' : bDraft ? '重新生成草稿页' : '准备并打开草稿页'
                    ),
                    bDraft
                      ? h(
                          'button',
                          { type: 'button', className: 'rld-btn', onClick: () => openBrowserDraftPage(platformKey) },
                          '打开草稿页'
                        )
                      : null,
                    h(
                      'button',
                      { type: 'button', className: 'rld-btn', onClick: () => openPlatformEditor(platformKey) },
                      `打开${PLATFORM_LABEL[platform]}编辑器`
                    ),
                    bState.status === 'failed'
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'rld-btn rld-btn--accent',
                            disabled: Boolean(busy),
                            onClick: () => retryBrowserPlatform(platformKey),
                          },
                          busy === browserRetryKey ? '重试中…' : '重试准备草稿'
                        )
                      : null
                  ),
                  h(
                    'div',
                    { style: { marginTop: 7, color: T.muted, fontSize: 10, lineHeight: 1.55 } },
                    '安全边界：只生成并打开本地草稿页；不登录平台、不保存 Cookie、不自动提交发布。'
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
                    onClick: () => {
                      clearTransient()
                      setWechatResult(null)
                      setWechatConfirm(false)
                      setPlatform(key)
                    },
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
              wechatDraftCard,
              browserCard,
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