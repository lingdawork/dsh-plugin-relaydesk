/**
 * RelayDesk core façade for the official Pro companion plugin.
 *
 * This is a narrow, versioned surface over community internals. It is not a
 * general third-party extension API (use `./extensions` for that); breaking
 * changes are avoided within a minor line and announced in CHANGELOG.
 */

export {
  BUILTIN_BRANDS,
  defaultConfig,
  defaultWechatConfig,
  dshHome,
  dataDir,
  configFile,
  exportsDir,
  loadConfig,
  saveConfig,
  normalizeWechatConfig,
  getBrand,
  listBrands,
} from './config.js'

export { listArticles, resolveArticleInput, parseArticle } from './parser.js'
export { buildArticle, exportPackage, writeBuildDocuments } from './build.js'
export { runChecks } from './checks.js'
export { platformStates, listRecords, ledgerSummary } from './store.js'
export {
  createWechatDraft,
  checkWechatCredentials,
  wechatCredentialStatus,
  WechatDraftError,
  WechatApiError,
} from './wechat.js'
export { prepareBrowserDraft, BrowserDraftError } from './browser-draft.js'
export { retryPlatform, RetryError } from './retry.js'