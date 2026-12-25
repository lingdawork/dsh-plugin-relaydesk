# Changelog

## v0.3.2 — 2026-12-25

### Added

- 核心入口：新增 `dsh-plugin-relaydesk/core` 导出（`src/core-api.js`），向官方商业版暴露窄接口的解析、构建、检查、配置、存储、公众号草稿、浏览器草稿与重试函数，避免商业版 fork 社区核心。
- 文档：`docs/extension-api.md` 新增「官方商业版可用的核心入口」说明。
- 测试：新增 `test/core-api.test.mjs`，验证 `./core` 导出函数与基础行为。

### Changed

- `package.json` 增加 `"./core": "./src/core-api.js"` 导出；社区版全部既有功能保持不变。

## v0.3.1 — 2026-12-25

### Added

- 扩展 API v1：新增 `dsh-plugin-relaydesk/extensions` 导出（`src/extensions.js`），提供 `registerExtension` / `runHook` / `getExtensionSnapshot` 与 `build:after` 钩子；扩展失败隔离，注册表通过 `Symbol.for` 在进程内共享。
- Host API：新增 `GET /dsh-relaydesk/api?extensions=1` 只读扩展快照；预览与渲染在构建完成后触发 `build:after` 钩子。
- 文档：新增 `TRADEMARK.md`、`CONTRIBUTING.md`（DCO）与 `docs/extension-api.md`；README 补充入口。
- 测试：新增 `test/extensions.test.mjs`，覆盖清单校验、重复/升级、钩子顺序与失败隔离、快照接口及预览/渲染触发。

## v0.3.0 — 2026-12-25

### Added

- CSDN / B站浏览器辅助草稿：`src/browser-draft.js`，预检通过后拆解平台字段（CSDN 标题/摘要/标签/分类/封面/正文；B站标题候选/简介/标签/置顶评论/动态/上传清单），生成 `browser-csdn-<hash8>` / `browser-bilibili-<hash8>` 草稿标识与内容 hash。
- 自包含浏览器草稿复制页：`GET /dsh-relaydesk/api/browser-draft`，每个字段独立复制按钮、打开官方编辑器按钮、人工发布步骤；字段全部 HTML 转义，无外链脚本。
- 发布台账增强：平台状态新增 `attemptCount`、`lastAttemptAt`、`lastAttemptOk`、`lastError`、`lastErrorCode`、`retryable`、`history`（最近 10 条）与 `publishedAt`；新增台账汇总与带 BOM 的 CSV 导出（`GET /ledger.csv`）。
- 失败重试：`src/retry.js` 与 `POST /retry`；仅 `failed` 状态可重试。公众号必须 `confirm=true` 且仍只建草稿；CSDN / B站重新执行预检并刷新浏览器辅助草稿。
- 右侧栏 v0.3：CSDN / B站浏览器辅助草稿卡片；公众号失败原因与「重试创建草稿」；发布记录页支持汇总、状态筛选、尝试次数、最近错误、重试与导出 CSV。
- CLI：`relaydesk browser-draft`、`relaydesk retry`、`relaydesk records`、`relaydesk ledger`。
- Agent 工具：新增 `relaydesk_browser_draft`、`relaydesk_retry`（共 9 个）。
- 测试：新增 `test/browser-draft.test.mjs`、`test/ledger-retry.test.mjs`、`test/v03-api.test.mjs`，扩展 `test/agent-tools.test.mjs`；总计 35 项（34 通过、1 跳过、0 失败）。
- 端到端验收：新增 `scripts/e2e-dsh.mjs`（`npm run e2e:dsh`），真实 DSH 0.3.0-rc.2 + Playwright Chromium + 协议兼容 mock 微信服务，覆盖 CSDN/B站浏览器草稿、剪贴板复制、预检失败与面板重试、公众号 45009 失败与确认重试、记录页筛选与重试、CSV 下载及发布接口零调用断言；自动生成 8 张 README 截图。
- 文档：新增 `docs/开源与商业版本方案.md`（Open Core + Pro/Team/Enterprise 边界、授权、定价、路线图与风险）。

### Changed

- 全量版本与界面标识升至 `v0.3`；`package.json` 描述与关键词加入 CSDN/B站浏览器辅助草稿、失败重试与发布台账。
- `src/platforms.js` 抽出 `buildCsdnDraftFields` / `buildBilibiliDraftFields` 供浏览器草稿复用，既有发布文档输出保持兼容。
- 公众号草稿创建与复用路径接入尝试历史；`/record` 标记已发布时清空最近错误与可重试标记；预检失败信息同时包含检查项标题与明细。

### Security

- 浏览器辅助草稿只生成本地 HTML 并打开官方编辑器地址；不读取 Cookie、不登录账号、不调用 CSDN/B站发布接口。
- 重试公众号草稿仍要求显式确认，所有草稿路径均不调用发布/群发接口。

### Fixed

- 面板操作失败或切换平台/视图时，清空上一次绿色成功提示，避免与红色错误提示同时出现；补充 DSH E2E 断言防回归。

### Docs

- README 更新到 v0.3（功能、使用步骤、CLI、Agent 工具、API、安全边界、测试覆盖、路线图），并嵌入 8 张 v0.3 实机截图。
- 新增 `docs/v0.3-验收记录.md`、`docs/开源与商业版本方案.md`。

## v0.2.0 — 2026-12-24

### Added

- 公众号草稿 API 模式（可选）：`stable_token`、权限自检、封面永久素材上传、正文图 `uploadimg` 上传与 HTML 替换、`draft/add`、`draft/get` 强制回查。
- 凭证引用：`wechat.appIdRef` / `wechat.appSecretRef`，通过 DSH `ctx.credentials` 或环境变量解析；不保存/不返回/不记录明文 secret。
- 右侧栏「公众号」设置页与草稿卡片：权限自检、显式确认框、草稿 ID 与回查结果、失败原因展示。
- 幂等：相同内容 hash 优先回查并复用已有草稿；`force` 可强制新建。
- CLI：`relaydesk wechat-check`、`relaydesk wechat-draft <article> --confirm [--force]`。
- Agent 工具：`relaydesk_wechat_check`、`relaydesk_wechat_draft`。
- 协议兼容 mock 微信服务（`test/wechat-mock-server.mjs`）与 10 项适配器测试，总计 25 项自动化测试。
- 中文错误提示：40125 / 40164 / 48001 / 40013 / 40001 / 42001 / 40007 / 45009 等。

### Security

- 草稿 API 仅调用素材上传与草稿相关接口，**不调用发布/群发接口**。
- 正文 GIF/超 1MB 图片在上传前拦截，避免产生孤儿封面素材。

### Docs

- README 更新到 v0.2；新增 `docs/v0.2-验收记录.md` 与验收截图。

## v0.1.0 — 2026-12-23

### Added

- 本地发布包：Markdown + frontmatter / 旧版发布稿解析、公众号内联 HTML、CSDN Markdown、B站发布文案、发布前检查、ZIP 发布包、本地发布台账。
- DSH 右侧栏面板、输入框入口、本机 HTTP API、CLI 与 5 个 Agent 工具。
- 塔台 0.12.19 真实稿件验收通过；13 项自动化测试。