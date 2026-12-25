import { parseArticle } from './parser.js'
import { platformStates, updatePlatformState } from './store.js'
import { prepareBrowserDraft } from './browser-draft.js'
import { createWechatDraft, WechatDraftError } from './wechat.js'

const PLATFORMS = ['wechat', 'csdn', 'bilibili']
const PLATFORM_LABEL = { wechat: '公众号', csdn: 'CSDN', bilibili: 'B站' }
const PRE_LEDGER_WECHAT_CODES = new Set(['preflight-failed', 'field-invalid', 'credentials-missing', 'asset-missing', 'render-mismatch'])

export class RetryError extends Error {
  constructor(code, message, { hint = '', status = 400 } = {}) {
    super(message)
    this.name = 'RetryError'
    this.code = code
    this.hint = hint
    this.status = status
  }

  toJSON() {
    return { ok: false, error: this.code, detail: this.message, hint: this.hint }
  }
}

export async function retryPlatform({ filePath, config, ctx = null, platform, confirm = false } = {}) {
  const plat = String(platform || '').trim()
  if (!PLATFORMS.includes(plat)) {
    throw new RetryError('platform-invalid', '平台参数无效：仅支持 wechat、csdn、bilibili', { status: 400 })
  }
  const article = parseArticle(filePath, { config })
  const current = platformStates(article)[plat]
  if (!current || current.status !== 'failed') {
    throw new RetryError('not-failed', `${PLATFORM_LABEL[plat]}当前状态不是失败，无需重试`, {
      hint: '只有失败状态的任务支持重试；先查看右侧栏里的失败原因。',
      status: 409,
    })
  }

  if (plat === 'wechat') {
    if (confirm !== true) {
      throw new RetryError('confirmation-required', '重试创建公众号草稿需要人工确认（confirm=true）', {
        hint: '请在右侧栏点击「重试创建草稿」并在确认框里确认。只会创建草稿，不会发布。',
        status: 400,
      })
    }
    try {
      const result = await createWechatDraft({ filePath, config, ctx, confirm: true, force: false })
      return Object.assign({ retried: true }, result)
    } catch (error) {
      if (error instanceof WechatDraftError && PRE_LEDGER_WECHAT_CODES.has(error.code)) {
        updatePlatformState(
          article,
          'wechat',
          {
            status: 'failed',
            lastError: error.message,
            lastErrorCode: error.code,
            note: error.message,
            retryable: true,
          },
          {
            attempt: {
              action: 'retry',
              ok: false,
              code: error.code,
              error: error.message,
              retryable: true,
            },
          }
        )
      }
      throw error
    }
  }

  const result = prepareBrowserDraft({ filePath, config, platform: plat })
  return Object.assign({ retried: true }, result)
}
