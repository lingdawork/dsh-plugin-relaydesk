# Contributing to RelayDesk

感谢愿意改进 RelayDesk。请先阅读以下边界，避免在 Issue/PR 上返工。

## 范围

欢迎的贡献：

- 缺陷复现、最小修复与回归测试；
- 文档、平台字段适配、检查规则与可用性改进；
- 新的本地导出/检查能力，但必须遵守安全边界。

不在社区仓库接受：

- 自动发布、群发、模拟登录、读取 Cookie/会话凭据；
- 绕过微信官方接口限制或平台风控的功能；
- 商业版（Pro / Team / Enterprise）功能代码——请通过独立商业仓库处理。

## 开发流程

1. 先开 Issue 描述问题或提案，确认方向后再提交 PR。
2. Fork 仓库并从 `master` 切分支；保持改动聚焦。
3. 运行测试：`npm test`；涉及面板/宿主行为时补充或运行 `npm run e2e:dsh`（需要真实 DSH 0.3.x 环境）。
4. 更新 `CHANGELOG.md` 的 `Unreleased` 段落，说明行为变化与兼容性影响。
5. 提交 PR 前确认没有提交任何 token、AppSecret、私钥或真实账号凭证。

## DCO（Developer Certificate of Origin）

本项目采用 DCO，不要求转让版权。每个 commit 必须包含签名行：

```bash
git commit -s -m "fix: describe the change"
```

提交即表示你同意 [DCO 1.1](https://developercertificate.org/)：你有权按本仓库许可证（Apache-2.0）提交这些改动，并保留版权。

## 许可与商标

- 贡献代码按 Apache-2.0 许可进入本仓库。
- 修改后的分发请保留版权与许可声明；不得使用「RelayDesk 官方」名义或暗示官方背书，详见 [`TRADEMARK.md`](TRADEMARK.md)。
- 扩展 API 见 [`docs/extension-api.md`](docs/extension-api.md)；新增扩展钩子需先讨论，以保持 API 稳定。

## 安全问题

不要在公开 Issue 中贴出真实 AppID/AppSecret、token、Cookie、用户稿件或私钥。请通过仓库私密渠道联系维护者，或只提交脱敏复现。