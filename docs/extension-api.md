# RelayDesk 扩展 API（v1）

社区版核心包以独立、轻量的扩展点提供给商业版或其他伴随插件使用。目标是把「开源核心」与「商业功能」的接口边界固定下来，避免商业代码回灌或侵入核心。

## 约定

- 扩展 API 入口：`dsh-plugin-relaydesk/extensions`（npm 导入路径）。
- 当前 API 版本：`1`；清单里的 `apiVersion` 必须等于 `1`，否则注册时报 `extension-api-unsupported`。
- 注册方式：伴随插件在自己的 DSH `apply(ctx)` 里调用 `registerExtension(manifest)`。
- 注册表挂在 `Symbol.for('relaydesk.extensions.v1')`，即使宿主加载了多份社区版模块，也会共享同一个进程内注册表。
- 社区核心不依赖任何商业包；未安装商业版时，扩展列表为空，核心功能完全正常。
- 扩展失败被隔离：钩子抛错只记录在 `runHook()` 的返回结果中，不影响核心构建、预览与发布台。

## 清单（manifest）

```js
import { registerExtension } from 'dsh-plugin-relaydesk/extensions'

registerExtension({
  id: 'relaydesk-pro',
  name: 'RelayDesk Pro',
  version: '0.1.0',
  apiVersion: 1,
  capabilities: ['multi-wechat', 'themes', 'rewrite-diff', 'calendar'],
  hooks: {
    'build:after': async ({ article, build, config, platform, source }, context) => {
      // 只读观察或补充外部状态；不要修改核心对象。
    },
  },
})
```

字段约束：

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 2–64 位小写字母、数字、点、连字符、下划线，例如 `relaydesk-pro` |
| `name` | 是 | 展示名，例如 `RelayDesk Pro` |
| `version` | 是 | semver，例如 `0.1.0` |
| `apiVersion` | 否 | 默认 `1`；仅支持 `1` |
| `capabilities` | 否 | 当前已授权或已启用的能力标识数组，用于面板展示与诊断 |
| `hooks` | 否 | 支持的钩子函数表，见下文 |
| `replace` | 否 | 仅用于升级：同 id 已注册为旧版本时传 `true` 才允许替换 |

同 id 同版本重复注册视为热重载；同 id 不同版本未传 `replace: true` 会抛出 `extension-duplicate`。

## 钩子

当前稳定钩子只有 `build:after`：

- 触发时机：社区版生成预览（`GET /dsh-relaydesk/api?article=...`）与渲染落盘（`POST /dsh-relaydesk/api/render`）完成构建之后。
- 载荷：`{ article, build, config, platform, source }`，其中 `source` 为 `preview` 或 `render`。
- 第二个参数：`{ ctx }`，即 DSH 上下文，便于扩展读取宿主服务。
- 约束：钩子只用于观察与锦上添花，不应修改 `article` / `build` / `config`，也不要执行自动发布、群发或读取 Cookie。
- 返回：`runHook()` 返回 `{ hook, results: [{ extension, ok, result | error }] }`；核心当前忽略返回值，仅用于诊断与测试。

后续若新增钩子，会以新的 `EXTENSION_HOOKS` 条目加入，并在本文档与 CHANGELOG 中说明；未列出的钩子名会被拒绝，避免扩展依赖未稳定的内部时序。

## 社区版导出接口

```js
import {
  EXTENSION_API_VERSION,
  EXTENSION_HOOKS,
  ExtensionError,
  registerExtension,
  unregisterExtension,
  getExtension,
  listExtensions,
  getExtensionSnapshot,
  runHook,
  clearExtensions,
} from 'dsh-plugin-relaydesk/extensions'
```

对应的只读 HTTP 端点（供面板与诊断使用）：

```
GET /dsh-relaydesk/api?extensions=1
```

返回示例：

```json
{
  "ok": true,
  "apiVersion": 1,
  "hooks": ["build:after"],
  "extensions": [
    {
      "id": "relaydesk-pro",
      "name": "RelayDesk Pro",
      "version": "0.1.0",
      "apiVersion": 1,
      "capabilities": ["multi-wechat", "themes"],
      "hooks": ["build:after"]
    }
  ],
  "version": "0.3.1"
}
```

快照只包含可序列化元数据，不暴露函数、密钥、License 文件内容或用户配置。

## 官方商业版可用的核心入口

除扩展注册外，官方商业版（`@lingda-ai/dsh-plugin-relaydesk-pro`）还可以导入 `dsh-plugin-relaydesk/core`，复用社区核心的解析、构建、检查、公众号草稿与导出能力：

```js
import {
  loadConfig, saveConfig, listArticles, parseArticle,
  buildArticle, exportPackage, createWechatDraft, WechatDraftError,
} from 'dsh-plugin-relaydesk/core'
```

该入口面向官方伴随插件，随社区版一起维护；第三方若使用请锁定版本并在升级前跑自己的测试。商业功能仍应留在 Pro 包内，通过 `config.brands` / `config.wechat` 等既有配置注入，不修改社区仓库代码。

## 商业版接入建议

1. `@lingda-ai/dsh-plugin-relaydesk-pro` 依赖社区版并导入 `dsh-plugin-relaydesk/extensions`。
2. Pro 在自己的 `apply(ctx)` 中先校验本地 License，再把当前套餐能力写入 `capabilities` 并注册扩展。
3. License 校验、Pro 路由、Pro UI 都留在 Pro 包；社区核心不引入 License 逻辑。
4. Pro 功能在 API / CLI / Agent 工具层统一走 `requireEntitlement()`；核心只有 `build:after` 观察钩子，不提供绕过入口。
5. 不读取 Cookie、不模拟登录、不自动发布或群发；所有外部写操作仍需人工确认。

## 兼容性

- v1 内只做向后兼容的新增；不重命名已有导出，不改变已有钩子载荷的核心字段。
- 任何破坏性变化都会提升 `EXTENSION_API_VERSION` 并至少保留一个大版本的弃用期。
- 社区版本号不决定扩展 API 版本：`0.3.x` 到 `0.4.x` 均保持 `apiVersion: 1`，除非发布说明明确声明升级。

## 测试

社区仓库的 `test/extensions.test.mjs` 覆盖：

- 清单校验、重复注册与升级、注销；
- 钩子按扩展 id 顺序执行、支持异步、失败隔离；
- `GET ...?extensions=1` 快照不泄露函数；
- 预览与渲染触发 `build:after`。

运行：

```bash
npm test
```

## 非目标

- 不允许扩展通过本 API 注入任意 HTTP 路由或修改核心 HTML/JS；Pro 作为独立 DSH 插件拥有自己的路由与面板。
- 不提供动态 `eval`、远程代码加载或云端心跳，保持本地优先与可审计。
- 不把社区版已有功能（公众号草稿 API、浏览器辅助草稿、台账/重试、检查与打包）设为商业扩展点收费。