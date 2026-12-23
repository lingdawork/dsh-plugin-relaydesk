# Changelog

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