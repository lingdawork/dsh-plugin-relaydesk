/**
 * RelayDesk extension API (v1) — stable, tiny host surface for companion plugins.
 *
 * Community core stays self-contained. Companion packages (for example
 * `@lingda-ai/dsh-plugin-relaydesk-pro`) import from `dsh-plugin-relaydesk/extensions`
 * and register a manifest during their own DSH `apply(ctx)`.
 *
 * The registry is stored under a `Symbol.for(...)` slot so both packages share the
 * same registry even if npm resolves duplicate copies of this module.
 */

export const EXTENSION_API_VERSION = 1
export const EXTENSION_HOOKS = Object.freeze(['build:after'])

const REGISTRY_KEY = Symbol.for('relaydesk.extensions.v1')
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

export class ExtensionError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ExtensionError'
    this.code = code
  }
}

function registry() {
  let slot = globalThis[REGISTRY_KEY]
  if (!slot) {
    slot = { extensions: new Map() }
    globalThis[REGISTRY_KEY] = slot
  }
  return slot
}

function normalizeStringArray(value, field) {
  if (value == null) return []
  if (!Array.isArray(value)) throw new ExtensionError('extension-invalid', `${field} 必须是字符串数组`)
  const out = []
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) throw new ExtensionError('extension-invalid', `${field} 必须是非空字符串数组`)
    const text = item.trim()
    if (!out.includes(text)) out.push(text)
  }
  return out
}

function validateManifest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ExtensionError('extension-invalid', '扩展清单必须是对象')
  }
  const id = String(input.id || '').trim()
  if (!ID_PATTERN.test(id)) throw new ExtensionError('extension-invalid', '扩展 id 必须为 2–64 位小写字母、数字、点、连字符或下划线')
  const name = String(input.name || '').trim()
  if (!name) throw new ExtensionError('extension-invalid', '扩展 name 不能为空')
  const version = String(input.version || '').trim()
  if (!SEMVER_PATTERN.test(version)) throw new ExtensionError('extension-invalid', '扩展 version 必须是 semver（如 0.1.0）')
  const apiVersion = input.apiVersion == null ? EXTENSION_API_VERSION : Number(input.apiVersion)
  if (apiVersion !== EXTENSION_API_VERSION) {
    throw new ExtensionError('extension-api-unsupported', `扩展 API 版本 ${input.apiVersion} 不受支持，当前为 ${EXTENSION_API_VERSION}`)
  }
  const capabilities = normalizeStringArray(input.capabilities, 'capabilities')
  const hooks = input.hooks && typeof input.hooks === 'object' && !Array.isArray(input.hooks) ? input.hooks : {}
  for (const [hookName, handler] of Object.entries(hooks)) {
    if (!EXTENSION_HOOKS.includes(hookName)) {
      throw new ExtensionError('extension-hook-unsupported', `不支持的扩展钩子：${hookName}`)
    }
    if (typeof handler !== 'function') {
      throw new ExtensionError('extension-invalid', `钩子 ${hookName} 必须是函数`)
    }
  }
  return { id, name, version, apiVersion, capabilities, hooks: { ...hooks } }
}

/**
 * Register (or replace by id) a companion extension manifest.
 * Returns the public descriptor (hooks are not exposed in metadata).
 */
export function registerExtension(input) {
  const manifest = validateManifest(input)
  const slot = registry()
  const existing = slot.extensions.get(manifest.id)
  if (existing && existing.version !== manifest.version && !existing.allowReplace) {
    // Re-registering the same id is allowed (DSH hot reload), but only with the
    // same declared version unless the caller explicitly passes `replace: true`.
    if (input.replace !== true) {
      throw new ExtensionError(
        'extension-duplicate',
        `扩展 ${manifest.id} 已注册为 ${existing.version}，升级到 ${manifest.version} 请传入 replace: true`
      )
    }
  }
  slot.extensions.set(manifest.id, manifest)
  return publicDescriptor(manifest)
}

export function unregisterExtension(id) {
  return registry().extensions.delete(String(id || ''))
}

export function getExtension(id) {
  return registry().extensions.get(String(id || '')) || null
}

export function listExtensions() {
  return [...registry().extensions.values()].sort((a, b) => a.id.localeCompare(b.id))
}

function publicDescriptor(manifest) {
  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    apiVersion: manifest.apiVersion,
    capabilities: [...manifest.capabilities],
    hooks: Object.keys(manifest.hooks),
  }
}

/** Serializable snapshot exposed through the host API and panel. */
export function getExtensionSnapshot() {
  return {
    apiVersion: EXTENSION_API_VERSION,
    hooks: [...EXTENSION_HOOKS],
    extensions: listExtensions().map(publicDescriptor),
  }
}

/**
 * Run a named hook across all registered extensions in id order.
 * Hook failures are isolated: one bad extension never breaks core build/preview.
 * Returns `{ hook, results }` for diagnostics; core ignores the result payload.
 */
export async function runHook(hookName, payload = {}, context = {}) {
  if (!EXTENSION_HOOKS.includes(hookName)) {
    throw new ExtensionError('extension-hook-unsupported', `不支持的扩展钩子：${hookName}`)
  }
  const results = []
  for (const manifest of listExtensions()) {
    const handler = manifest.hooks[hookName]
    if (typeof handler !== 'function') continue
    try {
      const result = await handler(payload, context)
      results.push({ extension: manifest.id, ok: true, result: result === undefined ? null : result })
    } catch (error) {
      results.push({ extension: manifest.id, ok: false, error: String(error?.message || error) })
    }
  }
  return { hook: hookName, results }
}

/** Test helper: clear the shared registry without touching core state. */
export function clearExtensions() {
  registry().extensions.clear()
}