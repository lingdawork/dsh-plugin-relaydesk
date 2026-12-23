# 发布台 RelayDesk

> **一稿入台，多端就绪。**
>
> DSH 右侧栏里的本地内容发布工作台：一份 Markdown 源稿，自动生成公众号可粘贴版、CSDN 长文、B站发布包、发布前检查与 ZIP 发布包，并记录每个平台的发布状态。

`dsh-plugin-relaydesk` · v0.1.0 · Apache-2.0 · 本地优先 · 零账号 · 不自动群发

![RelayDesk 右侧栏面板](docs/assets/relaydesk-panel.png)

## 为什么做

从飞书/Markdown 直接把正文复制进公众号编辑器，列表圆点和正文会被拆开，加粗、代码块、引用样式都会掉；同一篇内容还要分别维护公众号、CSDN、B站的版本、封面、标签和素材，发布后链接只能靠记忆。

RelayDesk 做一个中间层：**Markdown 是唯一事实源，平台版本是派生产物**。

```
Markdown 源稿（frontmatter / 旧版发布稿）
        ↓ 解析 · 渲染 · 检查
公众号内联 HTML / CSDN Markdown / B站发布文案 / 检查报告
        ↓ 复制 · 草稿 · 导出 ZIP
各平台后台（人工确认后发布）
```

## v0.1 能做什么

- **源稿解析**：读取 Markdown + YAML frontmatter；兼容旧版「主标题 / 摘要 / 正文」结构的发布稿（本次塔台 0.12.19 即用旧版格式直接跑通）。
- **公众号渲染**：Markdown → 全内联样式 HTML，无 `<style>`、无 class；支持标题、段落、加粗、行内代码、代码块、引用、表格、分隔线、嵌套列表与图片占位框。
- **一键复制**：独立的公众号可粘贴版 HTML，顶部「复制全文到公众号」按钮；右侧栏里同样可以复制富文本。
- **CSDN 发布包**：标题、摘要、标签、专栏、封面清单 + 可直接粘贴的 Markdown 正文；支持 `asset_base_url` 把本地图片替换成 raw 外链。
- **B站发布包**：标题、简介、标签、置顶评论、动态文案、视频/字幕/封面/分区检查清单。
- **发布前检查**：列表/代码块渲染结构、公众号标题与摘要长度、品牌禁用词与署名、主体禁词、CSDN 标签/摘要、B站标题、图片/封面/视频/字幕是否存在与尺寸/体积提醒。
- **ZIP 发布包**：`文档/`、`素材/`、`视频/`、`字幕`、`publish.json` 打成自包含 ZIP。
- **发布台账**：本地记录每篇文章每个平台的 `未生成 / 已生成 / 已复制 / 已发布` 状态与链接；生成/导出不会把已复制或已发布状态覆盖回去。
- **三种入口**：
  - DSH 右侧栏「发布台」面板（输入框工具行也有入口）
  - 本机 HTTP API：`/dsh-relaydesk/api`
  - CLI：`relaydesk list / inspect / check / build / export`
  - DSH Agent 工具：`relaydesk_list`、`relaydesk_inspect`、`relaydesk_check`、`relaydesk_render`、`relaydesk_export`

### 不做什么（v0.1 边界）

- 不连接公众号/CSDN/B站账号，不调用任何平台接口；
- 不自动发布、不群发、不绕过验证码/风控；
- 不上传源稿或素材，不发任何网络请求；
- 不做富文本在线编辑（排版交给内联渲染器与公众号后台）。

公众号草稿 API 计划在 v0.2 接入；CSDN/B站浏览器辅助与回查在 v0.3；先把手动发布链路做稳。

## 安装

### 从 npm 安装（发布后）

```bash
dsh plugin --profile web add dsh-plugin-relaydesk
```

装完**完全退出 DSH 再打开**（不是刷新页面），在输入框工具行点「发布台」，或从右侧栏标签打开「发布台」。

### 本地开发 / 未发布时

```bash
git clone https://github.com/lingdawork/dsh-plugin-relaydesk.git
cd dsh-plugin-relaydesk
npm install
dsh plugin --profile <your-profile> add link:$(pwd)
```

也可以在当前 profile 的 `package.json` 中加入：

```json
{
  "dependencies": { "dsh-plugin-relaydesk": "link:/path/to/dsh-plugin-relaydesk" }
}
```

并把 `dsh-plugin-relaydesk` 加入 `dsh.profile.bundles`。

要求：Node.js ≥ 22.6，DSH 兼容范围见 `package.json`（已验证 `0.3.0-rc.2`）。

## 配置稿件目录

RelayDesk 只读取你在 `config.json` 中配置的目录，不会扫描全盘。默认位置：

```
$DSH_HOME/relaydesk/config.json
```

示例：

```json
{
  "version": 1,
  "roots": [
    "/home/you/content/塔台三平台发布包",
    "/home/you/content/drafts"
  ],
  "defaultBrand": "linzheng-shenyan",
  "brands": {}
}
```

也可以在右侧栏点右上角「目录」直接添加/删除目录。API 与 Agent 工具只接受 `roots` 内的 Markdown 文件。

### 品牌禁用词（可选）

在 `config.json` 里追加：

```json
{
  "bannedWords": ["你的真实全名", "某个不想出现的旧称呼"],
  "forbiddenEntities": ["不想混用的公司主体名"]
}
```

命中 `bannedWords` / `forbiddenEntities` 会在发布前检查里报 **错误**；品牌 `signature` 未出现则是提醒。

## 源稿格式

### 推荐：Markdown + frontmatter

```markdown
---
title: "同时开 6 个 DSH 会话，我怎么一眼看出谁卡住了"
slug: "tower-0-12-19"
brand: "linzheng-shenyan"
author: "林正"
summary: "≤120 字摘要"
date: "2026-12-23"
cover: "素材/公众号封面-900x383.png"
cover_16x9: "素材/头图-tower-cover-1600x900.png"
tags: ["DeepSeek Harness", "Agent", "开源"]
canonical: "https://github.com/lingdawork/dsh-plugin-tower"
asset_base_url: "https://raw.githubusercontent.com/lingdawork/dsh-plugin-tower/main/docs/assets"
platforms:
  wechat:
    enabled: true
    title: "公众号标题（≤30 字）"
    digest: "公众号摘要（≤120 字）"
    cover: "素材/公众号封面-900x383.png"
  csdn:
    enabled: true
    title: "CSDN 标题"
    summary: "CSDN 摘要"
    tags: ["DeepSeek Harness", "Agent", "开源"]
    category: "开发工具"
    cover: "素材/头图-tower-cover-1600x900.png"
  bilibili:
    enabled: true
    title: "B站标题（≤80 字）"
    desc: "B站简介"
    tags: ["DeepSeek Harness", "开源"]
    video: "视频/B站-演示.mp4"
    srt: "视频/B站-演示.srt"
    cover: "素材/B站封面-1600x900.png"
    partition: "科技 / 计算机技术"
---

正文从这里开始……
```

正文里写公众号图片位：

```markdown
【图1｜上传 `素材/演示动图.gif`】
```

也支持标准 Markdown 图片 `![说明](素材/xxx.png)`；两种写法在公众号 HTML 中都会变成虚线占位框，在 CSDN 发布稿中会还原成 Markdown 图片。

### 兼容：旧版发布稿

没有 frontmatter 也可以识别「**主标题** / **摘要** / **作者** / **封面** / 文中图片上传顺序 + `## 正文` + 分隔线」这种结构；塔台 0.12.19 的 `01-公众号-塔台0.12.19.md` 即直接通过。

旧版源稿会尝试从同目录自动识别：

- `素材/` 里的头图/16:9 封面与 B站封面；
- `*.mp4`（优先「配音配乐」）与 `*.srt` 作为 B站视频/字幕。

## 使用

### 右侧栏面板

1. 打开右侧栏「发布台」，选择稿件；
2. 切换「公众号 / CSDN / B站」平台标签，查看内联预览与检查；
3. 公众号：点「复制全文到公众号」→ 去公众号编辑器粘贴 → 在虚线图片位上传对应素材；
4. CSDN：复制 Markdown，在 CSDN 编辑器切到 Markdown 模式整篇粘贴；
5. B站：复制发布文案，按检查清单上传视频/字幕/封面；
6. 点「导出发布包 ZIP」得到完整压缩包，右上角出现下载链接；
7. 发布后在「标记已发布」里填写链接；「发布记录」页可统一查看。

生成/导出默认写到：

```
$DSH_HOME/relaydesk/
├── state.json       # 发布台账
├── runs.jsonl       # 操作审计（不含密钥）
├── exports/
│   ├── <slug>/      # 最新的 6 个发布文档
│   └── <slug>-发布包.zip
```

### CLI

```bash
# 列出已配置目录中的可发布稿件
relaydesk list

# 检查一篇稿件（有 error 时退出码为 1）
relaydesk check article.md

# 查看解析结果与检查摘要
relaydesk inspect article.md

# 生成 6 个发布文档到指定目录
relaydesk build article.md --out ./out

# 导出完整发布包 ZIP
relaydesk export article.md --out ./tower-release.zip
```

### Agent 工具

安装插件后，在 DSH 会话里可以直接让 Agent 调用：

| 工具 | 作用 |
|---|---|
| `relaydesk_list` | 列出配置目录中的稿件 |
| `relaydesk_inspect` | 读取稿件元数据、素材位与检查摘要 |
| `relaydesk_check` | 执行完整发布前检查 |
| `relaydesk_render` | 生成 6 个发布文档并返回预览片段 |
| `relaydesk_export` | 导出完整发布包 ZIP |

所有工具只读写本机，不调用第三方平台。

## 发布前检查

| 检查项 | 级别 | 说明 |
|---|---|---|
| 列表结构 | 通过 / 错误 | 源稿有列表语法但未渲染出 `<li>` 时错误 |
| 代码块 | 通过 / 错误 | 源稿有代码块但未渲染出 `<pre>` 时错误 |
| 图片位 | 通过 | 统计正文图片位数量 |
| 公众号标题 | 通过 / 提醒 | 建议 ≤30 字 |
| 公众号摘要 | 提醒 | 建议 ≤120 字 |
| 公众号外链 | 提醒 | 正文出现 http(s) 链接时提醒 |
| 品牌禁用词 | 通过 / 错误 | 命中 `bannedWords` 时错误 |
| 品牌署名 | 提醒 | 正文未出现 `signature` 时提醒 |
| 主体禁词 | 通过 / 错误 | 命中 `forbiddenEntities` 时错误 |
| CSDN 标签/摘要 | 提醒 | 标签建议 ≤5 个；摘要建议 ≤120 字 |
| B站标题 | 提醒 | 建议 ≤80 字 |
| 正文图片/封面 | 通过 / 提醒 / 错误 | 文件缺失错误；尺寸/比例/体积提醒 |
| B站视频/字幕 | 通过 / 提醒 / 错误 | 未配置提醒；文件缺失错误 |

## 安全与隐私

- 所有解析、渲染、检查、导出都在本机完成；**零网络请求**；
- 只读 `roots` 配置的目录，API 拒绝目录外路径；
- 默认只生成发布包，不执行发布；没有保存 AppID/AppSecret/Cookie；
- 本地 HTTP 路由沿用 DSH 宿主的准入校验（`connection.requestRejection`）；
- 审计日志 `runs.jsonl` 只记动作与文件，不含密钥或正文。

## 开发

```bash
cd dsh-plugin-relaydesk
npm install
npm test
```

测试覆盖：

- frontmatter 解析、平台覆盖合并、旧版发布稿解析；
- 公众号 HTML 内联样式、列表/嵌套列表/代码块/表格/图片位；
- 品牌禁用词、缺失素材、检查规则；
- 6 个文档生成、`publish.json`、ZIP 结构与 `unzip -t`；
- HTTP API：配置目录、列表、预览、渲染、复制记录、发布记录、导出、下载、越界拒绝；
- Agent 工具定义与执行；
- 塔台 0.12.19 真实旧版源稿回归。

### 目录结构

```
dsh-plugin-relaydesk/
├── index.js                 # DSH Host：API 路由、Agent 工具注册
├── client.js                # DSH 右侧栏面板 + 输入框入口
├── bin/relaydesk.js         # 本地 CLI
├── src/
│   ├── parser.js            # Markdown + frontmatter / 旧版发布稿解析
│   ├── markdown.js          # 公众号内联 HTML 渲染器
│   ├── platforms.js         # 公众号可粘贴页 / CSDN / B站 / 总览
│   ├── checks.js            # 发布前检查与图片尺寸读取
│   ├── build.js             # 构建与 ZIP 打包
│   ├── zip.js               # 无依赖 ZIP 写入器
│   ├── store.js             # 发布台账
│   ├── config.js            # 品牌/目录配置
│   └── agent-tools.js       # DSH Agent 工具
├── test/                    # node --test 测试
├── docs/                    # 验收记录与截图
└── locale/                  # zh/en 元数据
```

## 路线图

| 版本 | 内容 | 状态 |
|---|---|---|
| **v0.1** | 本地发布包：解析、公众号内联 HTML、CSDN/B站、检查、ZIP、台账、右侧栏、CLI/Agent 工具 | ✅ 已完成 |
| v0.2 | 公众号草稿 API：凭证引用、权限自检、封面上传、正文图上传、草稿创建与回查；默认只建草稿 | 待做 |
| v0.3 | CSDN/B站浏览器辅助草稿、发布台账增强与失败重试 | 待做 |
| v0.4 | 品牌主题、平台改写 diff、知乎/掘金 | 待做 |
| v1.0 | README/截图/CI/Release/npm/dsh-plugin.org 收录 | 待做 |

## 验收记录

见 [`docs/v0.1-验收记录.md`](docs/v0.1-验收记录.md)：塔台 0.12.19 跑通，25 个列表项 / 7 个列表 / 29 个段落 / 4 个图片位，复制按钮与 DSH 面板端到端验证通过。

## License

Apache-2.0 © LingDaAi