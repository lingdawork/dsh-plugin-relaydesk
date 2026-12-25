# 发布台 RelayDesk

> **一稿入台，多端就绪。**
>
> DSH 右侧栏里的内容发布工作台：一份 Markdown 源稿，自动生成公众号可粘贴版、CSDN 长文、B站发布包、发布前检查与 ZIP 发布包；账号具备接口权限时，可把公众号草稿直接建到公众号后台（默认只建草稿，绝不自动发布）；CSDN / B站可生成浏览器辅助草稿页，逐项复制到官方编辑器，并记录尝试历史、失败原因与重试。

`dsh-plugin-relaydesk` · v0.3.1 · Apache-2.0 · 本地优先 · 手动模式零账号 · 不自动群发

![RelayDesk v0.3：CSDN 浏览器辅助草稿面板](docs/assets/relaydesk-v03-csdn-panel.png)

## 为什么做

从飞书/Markdown 直接把正文复制进公众号编辑器，列表圆点和正文会被拆开，加粗、代码块、引用样式都会掉；同一篇内容还要分别维护公众号、CSDN、B站的版本、封面、标签和素材，发布后链接只能靠记忆。

RelayDesk 做一个中间层：**Markdown 是唯一事实源，平台版本是派生产物；公众号草稿 API 与 CSDN/B站浏览器辅助草稿是可选增强，手动复制模式永久保留**。

```
Markdown 源稿（frontmatter / 旧版发布稿）
        ↓ 解析 · 渲染 · 检查
公众号内联 HTML / CSDN Markdown / B站发布文案 / 检查报告
        ├─ 手动模式：复制 · 导出 ZIP（零网络请求）
        ├─ 草稿 API 模式（可选）：上传封面/正文图 → draft/add → draft/get 回查
        └─ 浏览器辅助草稿（CSDN/B站）：生成本地复制页 → 打开官方编辑器 → 人工发布后回填
        ↓
各平台后台（人工确认后发布）
```

## v0.3 能做什么

### 本地发布包（v0.1 起）

- **源稿解析**：读取 Markdown + YAML frontmatter；兼容旧版「主标题 / 摘要 / 正文」结构的发布稿。
- **公众号渲染**：Markdown → 全内联样式 HTML，无 `<style>`、无 class；支持标题、段落、加粗、行内代码、代码块、引用、表格、分隔线、嵌套列表与图片占位框。
- **一键复制**：独立公众号可粘贴版 HTML 与右侧栏富文本复制。
- **CSDN 发布包**：标题、摘要、标签、分类、封面清单 + Markdown 正文；支持 `asset_base_url` 改写外链。
- **B站发布包**：标题、简介、标签、置顶评论、动态文案、视频/字幕/封面/分区检查清单。
- **发布前检查**：列表/代码块结构、标题摘要长度、品牌禁用词与署名、主体禁词、素材存在与尺寸/体积、CSDN/B站字段。
- **ZIP 发布包**：文档 + 素材 + 视频 + 字幕 + `publish.json`。
- **本地台账**：每篇文章每个平台的 `未生成 / 已生成 / 已复制 / 草稿 / 已发布 / 失败` 状态与链接。

### 公众号草稿 API（v0.2 新增，可选）

- **凭证引用**：只保存 `appIdRef` / `appSecretRef`（环境变量名或 DSH 凭证引用名），通过 `ctx.credentials` 或环境变量按次解析；**不保存明文 AppSecret、不返回前端、不写日志**。
- **权限自检**：`stable_token` → 素材接口权限 → 草稿接口权限；对 `40164`（IP 白名单）、`48001`（未授权）、`40013`（AppID 无效）、`40125`（AppSecret 无效）等给出可操作中文提示。
- **自动上传**：
  - 封面 → 永久素材 `material/add_material` 得到 `thumb_media_id`；
  - 正文图片 → `media/uploadimg` 得到微信 URL，替换源稿图片占位；
  - 支持 JPG/PNG 且单张 ≤1MB；GIF 或超限图片在上传前拦截并提示继续用手动复制模式。
- **创建草稿**：`draft/add`，字段包含标题、作者、摘要、正文、原文链接、封面 `media_id`。
- **强制回查**：创建后一定调用 `draft/get` 校验标题、作者、摘要、封面 `media_id`、正文非空、正文图 URL 存在、无上传占位；校验不通过标记 `failed` 并保留草稿 ID。
- **幂等复用**：同一文章 + 同内容 hash 重复点击，默认先回查已有草稿，通过则直接复用，不重复上传/建草稿；源稿变化或 `force=true` 才新建。
- **安全边界**：只调用素材上传、草稿新增与草稿查询接口，**永不调用发布/群发接口**；发布永远留给公众号后台人工确认。
- **手动模式始终可用**：没有 API 权限（如未认证个人订阅号）时继续「复制全文到公众号」+ ZIP 发布包。

### 浏览器辅助草稿（v0.3 新增，CSDN / B站）

- **准备浏览器草稿**：预检通过后生成草稿 ID（`browser-csdn-<hash8>` / `browser-bilibili-<hash8>`）、内容 hash 与本地复制页；同内容再次准备会复用草稿标识，但会重新记录一次尝试。
- **字段拆解**：
  - CSDN：标题、摘要、标签、分类、封面路径、Markdown 正文；
  - B站：标题候选、简介、标签、置顶评论、动态文案、上传清单。
- **一键复制页**：自包含 HTML（无外链脚本），每个字段独立「复制」按钮，并提供「打开 CSDN Markdown 编辑器」/「打开 B站投稿页」按钮；页面字段全部 HTML 转义。
- **不接触账号**：不读取 Cookie、不登录、不模拟点击、不调用 CSDN/B站发布接口；发布始终由用户在官方编辑器人工确认。
- **状态留痕**：准备成功记为 `draft_ready` 并保存 `browserDraft` 对象；预检失败记为 `failed` 且 `retryable=true`。

![CSDN 浏览器草稿复制页：逐项复制标题、摘要、标签、封面与正文，再打开官方编辑器](docs/assets/relaydesk-v03-csdn-page.png)

![B站 浏览器草稿复制页：标题候选、简介、标签、置顶评论、动态文案与上传清单](docs/assets/relaydesk-v03-bilibili-page.png)


### 台账增强与失败重试（v0.3 新增）

- **尝试历史**：每个平台状态新增 `attemptCount`、`lastAttemptAt`、`lastAttemptOk`、`lastError`、`lastErrorCode`、`retryable` 与最近 10 条 `history`；每次准备/创建/重试都会写入 `runs.jsonl`。
- **汇总与筛选**：台账提供 `articles / published / draftReady / failed / attempts` 汇总；面板支持按「全部 / 失败 / 草稿 / 已发布 / 未开始」筛选。
- **CSV 导出**：右侧栏与 `GET /ledger.csv` 可下载带 BOM 的 UTF-8 CSV，包含草稿标识、发布链接、尝试次数、最近尝试时间、最近错误与备注。
- **失败重试**：
  - 仅 `failed` 状态可重试，其余返回 409 `not-failed`；
  - 公众号重试必须再次显式确认（`confirm=true`），仍只建草稿、不发布；`48001` 等权限问题标记为不可重试并提示先处理权限；
  - CSDN / B站重试会重新执行预检并刷新浏览器辅助草稿。

![CSDN 预检失败：缺失封面时记录失败原因，修复后可一键重试](docs/assets/relaydesk-v03-csdn-failed.png)

![公众号草稿创建失败（mock 45009）：保留最近错误与重试入口，不残留旧成功提示](docs/assets/relaydesk-v03-wechat-failed.png)

![公众号草稿重试成功：人工确认后重新创建并回查通过，仍只建草稿不发布](docs/assets/relaydesk-v03-wechat-retry-ok.png)

![发布记录页失败筛选：显示失败平台、最近错误、尝试次数与记录级重试按钮](docs/assets/relaydesk-v03-records-failed.png)

![发布台账 v0.3：汇总文章/草稿/失败/尝试次数，支持筛选、CSV 导出与草稿页入口](docs/assets/relaydesk-v03-records.png)


### 不做什么

- 不自动群发、不调用公众号发布/`freepublish` 接口；
- 不连接 CSDN/B站账号、不读取 Cookie、不调用其发布接口；浏览器辅助草稿只生成本地复制页并打开官方编辑器；
- 不保存明文 AppSecret / Cookie；
- 不做富文本在线编辑。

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

## 配置稿件目录与公众号草稿

RelayDesk 只读取你在 `config.json` 中配置的目录，不会扫描全盘。默认位置：

```
$DSH_HOME/relaydesk/config.json
```

完整示例：

```json
{
  "version": 1,
  "roots": [
    "/home/you/content/塔台三平台发布包",
    "/home/you/content/drafts"
  ],
  "defaultBrand": "linzheng-shenyan",
  "brands": {},
  "wechat": {
    "enabled": true,
    "appIdRef": "WECHAT_APP_ID",
    "appSecretRef": "WECHAT_APP_SECRET",
    "apiBase": "https://api.weixin.qq.com",
    "author": ""
  }
}
```

- `roots`、`defaultBrand` 可在右侧栏「目录」里编辑；
- `wechat` 可在右侧栏「公众号」设置里编辑，保存时**只写引用名与接口地址**；
- 实际的 AppID / AppSecret 通过 DSH 凭证服务（`ctx.credentials.resolve(ref)`）或同名环境变量提供；
- `author` 可选，为空时使用 `platforms.wechat.author_display` 或品牌作者；
- `apiBase` 默认官方地址，测试时可指向本机协议兼容服务。

### 公众号凭证怎么提供

任选一种：

1. 在 DSH 凭证配置里保存 `WECHAT_APP_ID` 与 `WECHAT_APP_SECRET`；
2. 启动 DSH 时设置同名环境变量：

```bash
export WECHAT_APP_ID=wx...
export WECHAT_APP_SECRET=...
```

插件不会读取、展示或记录明文值；自检与创建草稿时按次解析。

### 品牌禁用词（可选）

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
    author_display: "林正"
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

也支持标准 Markdown 图片 `![说明](素材/xxx.png)`；两种写法在公众号 HTML 中都会变成虚线占位框，在 CSDN 发布稿中会还原成 Markdown 图片。创建公众号草稿时，图片位会被上传后的微信 URL 替换成 `<img>`。

> 公众号草稿接口只接受 JPG/PNG 正文图且 ≤1MB。正文包含 GIF 时创建草稿会在上传前被拦截并提示；请继续用「复制全文到公众号」手动上传 GIF，或把图片转为 JPG/PNG。

### 兼容：旧版发布稿

没有 frontmatter 也可以识别「**主标题** / **摘要** / **作者** / **封面** / 文中图片上传顺序 + `## 正文` + 分隔线」这种结构；塔台 0.12.19 的 `01-公众号-塔台0.12.19.md` 即直接通过。

旧版源稿会尝试从同目录自动识别头图/16:9 封面、B站封面、视频与字幕。

## 使用

### 右侧栏面板

1. 打开右侧栏「发布台」，选择稿件；
2. 切换「公众号 / CSDN / B站」平台标签，查看内联预览与检查；
3. 公众号手动模式：点「复制全文到公众号」→ 去公众号编辑器粘贴 → 在虚线图片位上传对应素材；
4. CSDN：复制 Markdown，在 CSDN 编辑器切到 Markdown 模式整篇粘贴；
5. B站：复制发布文案，按检查清单上传视频/字幕/封面；
6. CSDN / B站浏览器辅助草稿（v0.3）：在对应平台标签点「准备并打开浏览器草稿」→ 新标签页逐项「复制」→ 点「打开官方编辑器」粘贴并人工发布 → 回面板「标记已发布」回填链接；
7. 点「导出发布包 ZIP」得到完整压缩包，右上角出现下载链接；
8. 公众号草稿 API 模式（可选）：
   - 点右上角「公众号」填写 AppID / AppSecret 引用名并保存；
   - 点「权限自检」确认三项通过；
   - 点「生成公众号草稿」→ 在确认框里点「确认创建草稿」；
   - 面板显示草稿 ID、回查校验结果与状态「公众号 · 草稿」；
   - 再次点击同内容会提示「复用已有草稿（内容未变化）」；
   - 失败时卡片显示错误原因与「重试创建草稿」按钮，重试同样需要确认；
9. 发布后在「标记已发布」里填写链接；「发布记录」页可统一查看状态、草稿 ID、尝试次数、最近错误与链接，支持筛选与导出 CSV。

![发布记录页](docs/assets/relaydesk-v02-records.png)

### 草稿生成流程与状态

```
权限自检（只读探针）
  ├─ stable_token
  ├─ material/get_materialcount
  └─ draft/count
创建草稿（需要面板显式确认）
  ├─ 发布前检查（有 error 直接拒绝）
  ├─ 校验封面与全部正文图（格式/大小，先校验再上传）
  ├─ material/add_material（封面 → thumb_media_id）
  ├─ media/uploadimg（正文图 → 微信 URL）
  ├─ draft/add（只建草稿）
  └─ draft/get 回查（标题/作者/摘要/封面/正文图/无占位）
成功 → draft_ready；回查失败或接口报错 → failed（保留 draftId / lastError）
```

同一篇源稿、同一份内容 hash：已有 `draft_ready` 草稿且回查通过时直接复用；内容变化或显式 `force` 才新建。旧的公众号草稿不会自动删除。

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

# 公众号草稿权限自检
relaydesk wechat-check

# 创建公众号草稿（必须显式 --confirm，只建草稿）
relaydesk wechat-draft article.md --confirm
relaydesk wechat-draft article.md --confirm --force   # 忽略同内容复用

# v0.3：准备 CSDN / B站浏览器辅助草稿，并写出复制页 HTML
relaydesk browser-draft article.md --platform csdn --out ./csdn-draft.html
relaydesk browser-draft article.md --platform bilibili --json

# v0.3：重试失败任务（公众号需 --confirm；CSDN/B站重新准备草稿）
relaydesk retry article.md --platform csdn
relaydesk retry article.md --platform wechat --confirm

# v0.3：查看台账汇总 / 导出 CSV
relaydesk records --json
relaydesk ledger --out ./relaydesk-ledger.csv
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
| `relaydesk_browser_draft` | 准备 CSDN/B站浏览器辅助草稿并写出复制页 HTML |
| `relaydesk_retry` | 重试失败的平台任务（公众号必须显式 `confirm=true`） |
| `relaydesk_wechat_check` | 检查公众号凭证与三项接口权限（只读探针） |
| `relaydesk_wechat_draft` | 创建公众号草稿并回查；`confirm=true` 必须来自用户明确确认，默认只建草稿 |

![Agent 工具真实调用](docs/assets/relaydesk-v02-agent.png)

所有本地工具只读写本机；草稿相关工具仅访问配置的公众号接口，不调用发布/群发接口。

## 本地 API

前缀：`/dsh-relaydesk/api`（沿用 DSH 宿主同源准入校验）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `?articles=1` | 稿件列表 |
| GET | `?records=1` | 发布台账（含草稿 ID、回查标记、尝试历史与汇总） |
| GET | `?config=1` | 公共配置与凭证是否已解析 |
| GET | `?wechat=1` | 公众号凭证状态（不含值） |
| GET | `?article=<id>&platform=wechat` | 稿件预览与检查 |
| POST | `/config` | 保存 roots 和/或 wechat 设置（拒绝不存在目录；wechat 只接受引用名） |
| POST | `/render` / `/export` / `/copy` / `/record` | 本地渲染 / 打包 / 复制记录 / 状态记录 |
| POST | `/wechat/check` | 公众号权限自检 |
| POST | `/wechat/draft` | 创建草稿 `{article, confirm:true, force?:false}`；未确认返回 400 |
| POST | `/browser-draft` | 准备 CSDN/B站浏览器辅助草稿 `{article, platform:csdn|bilibili}` |
| GET | `/browser-draft?article=<id>&platform=<csdn|bilibili>` | 打开自包含的浏览器草稿复制页（HTML） |
| POST | `/retry` | 重试失败任务 `{article, platform, confirm?}`；公众号必须 `confirm=true` |
| GET | `/ledger.csv` | 下载发布台账 CSV |
| GET | `/download?name=<zip>` | 下载本地发布包 |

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

- **手动模式**：解析、渲染、检查、导出全部在本机完成，零网络请求；
- **浏览器辅助草稿**：只生成本机自包含 HTML 并打开官方编辑器地址；不读取 Cookie、不登录账号、不调用 CSDN/B站接口；
- **草稿模式**：仅当用户配置凭证并点击自检/创建草稿时，访问配置的公众号接口；调用范围仅限 `stable_token`、`material/get_materialcount`、`draft/count`、`material/add_material`、`media/uploadimg`、`draft/add`、`draft/get`；**没有发布/群发接口调用**；
- 只读 `roots` 配置的目录，API 拒绝目录外路径；
- AppID / AppSecret 仅以引用名保存；通过 DSH 凭证或环境变量按次解析，不返回前端、不写日志、不进入发布包；
- access_token 只缓存在 `$DSH_HOME/relaydesk/cache/`（文件权限 0600），不写日志；
- 审计日志 `runs.jsonl` 只记动作、slug、草稿 ID、错误码与摘要，不含密钥或正文；
- 默认只创建草稿；发布永远需要用户在公众号后台人工确认。

## 开发

```bash
cd dsh-plugin-relaydesk
npm install
npm test

# DSH 面板端到端自动化验收（复用当前 DSH_HOME，自动备份/恢复 RelayDesk 配置）
# 可用环境变量：DSH_ROOT、PLAYWRIGHT_MODULE、PLAYWRIGHT_CHROMIUM、E2E_OUT
npm run e2e:dsh
```

当前 **35 项单元/API/CLI 测试：34 通过、1 跳过（历史塔台 0.12.19 样稿文件不存在）、0 失败**，另有 **1 条 DSH 面板端到端自动化链路**全部通过，覆盖：：34 通过、1 跳过（历史塔台 0.12.19 样稿文件不存在）、0 失败**，覆盖：

- frontmatter 解析、平台覆盖合并、旧版发布稿解析；
- 公众号 HTML 内联样式、列表/嵌套列表/代码块/表格/图片位、上传图 URL 替换；
- 品牌禁用词、缺失素材、检查规则；
- 6 个文档生成、`publish.json`、ZIP 结构与 `unzip -t`；
- HTTP API：配置目录/凭证、列表、预览、渲染、复制记录、发布记录、导出、下载、越界拒绝；
- Agent 工具定义与执行（9 个工具，含浏览器草稿与失败重试）；
- 浏览器辅助草稿：CSDN/B站字段拆解、复制页渲染、HTML 转义防注入、同内容复用、预检失败记录 `failed + retryable`、非法平台拒绝；
- 台账增强与重试：尝试次数/历史、汇总口径、CSV 导出、仅失败可重试、CSDN/B站重试、公众号重试必须确认、mock 下失败→重试成功且不调用发布接口；
- v0.3 API：浏览器草稿页、准备草稿、非法平台 400、非失败重试 409、失败后重试 200、records 汇总、CSV 下载；
- v0.3 DSH 面板 E2E（`scripts/e2e-dsh.mjs`）：真实 DSH 0.3.0-rc.2 + Playwright Chromium + 协议兼容 mock 微信服务，覆盖 CSDN/B站浏览器草稿与剪贴板复制、CSDN 预检失败与面板重试、公众号自检→45009 失败→人工确认重试、B站失败→记录页筛选与重试、CSV 下载、落盘尝试次数与「绝不调用发布接口」断言，并自动生成 README 截图；
- 塔台 0.12.19 真实旧版源稿回归（文件存在时）；
- 公众号协议兼容 mock 服务：凭证解析、权限自检、错误码映射（40125/40164/48001）、封面/正文图 multipart 上传、`draft/add`、`draft/get` 回查、回查失败、GIF 预检、幂等复用与内容变更、绝不调用发布接口。

### 目录结构

```
dsh-plugin-relaydesk/
├── index.js                 # DSH Host：API 路由、Agent 工具注册
├── client.js                # DSH 右侧栏面板 + 输入框入口
├── bin/relaydesk.js         # 本地 CLI
├── src/
│   ├── parser.js            # Markdown + frontmatter / 旧版发布稿解析
│   ├── markdown.js          # 公众号内联 HTML 渲染器（支持上传图 URL）
│   ├── platforms.js         # 公众号可粘贴页 / CSDN / B站 / 总览
│   ├── checks.js            # 发布前检查与图片尺寸读取
│   ├── wechat.js            # 公众号草稿适配器（token/上传/草稿/回查）
│   ├── browser-draft.js     # CSDN/B站浏览器辅助草稿（字段/复制页/状态）
│   ├── retry.js             # 失败任务重试（公众号/CSDN/B站）
│   ├── build.js             # 构建与 ZIP 打包
│   ├── zip.js               # 无依赖 ZIP 写入器
│   ├── store.js             # 发布台账
│   ├── config.js            # 品牌/目录/公众号配置
│   └── agent-tools.js       # DSH Agent 工具
├── test/
│   ├── wechat-mock-server.mjs  # 协议兼容假微信服务（真实 HTTP + multipart）
│   ├── browser-draft.test.mjs  # 浏览器辅助草稿测试
│   ├── ledger-retry.test.mjs   # 台账与失败重试测试
│   ├── v03-api.test.mjs        # v0.3 API 端到端测试
│   └── wechat.test.mjs         # 草稿适配器与安全边界测试
├── scripts/
│   ├── run-tests.mjs           # 自动化测试运行器
│   └── e2e-dsh.mjs             # DSH 面板端到端验收 + README 截图生成
├── docs/                    # v0.1 / v0.2 / v0.3 验收记录、截图与商业方案
└── locale/                  # zh/en 元数据
```

## 路线图

| 版本 | 内容 | 状态 |
|---|---|---|
| **v0.1** | 本地发布包：解析、公众号内联 HTML、CSDN/B站、检查、ZIP、台账、右侧栏、CLI/Agent 工具 | ✅ 已完成 |
| **v0.2** | 公众号草稿 API：凭证引用、权限自检、封面上传、正文图上传、草稿创建与回查、幂等与失败台账、Agent 工具/CLI | ✅ 已完成（协议兼容 mock 端到端验收；真实账号待凭证） |
| **v0.3** | CSDN/B站浏览器辅助草稿、台账增强与失败重试 | ✅ 已完成（自动化/API/CLI 验收；待发布） |
| v0.4 | 品牌主题、平台改写 diff、知乎/掘金 | 待做 |
| v1.0 | CI/Release/npm/dsh-plugin.org 收录 | 进行中 |

## 验收记录

- [`docs/v0.1-验收记录.md`](docs/v0.1-验收记录.md)：塔台 0.12.19 跑通，25 个列表项 / 7 个列表 / 29 个段落 / 4 个图片位。
- [`docs/v0.2-验收记录.md`](docs/v0.2-验收记录.md)：公众号草稿全链路（权限自检 → 封面上传 → 正文图上传 → 草稿创建 → 回查 → 幂等复用 → 发布记录）在真实 DSH 面板 + 协议兼容 mock 微信服务端到端通过。
- [`docs/v0.3-验收记录.md`](docs/v0.3-验收记录.md)：CSDN/B站浏览器辅助草稿、台账汇总与 CSV、失败重试的自动化/API/CLI 验收，以及真实 DSH 0.3.0-rc.2 面板 + Playwright Chromium 的端到端验收结果与 8 张 README 截图。
- [`docs/开源与商业版本方案.md`](docs/开源与商业版本方案.md)：RelayDesk 开源版与商业版（Pro / Team / Enterprise）的边界、授权、分发、定价与落地路线。
- [`docs/extension-api.md`](docs/extension-api.md)：社区核心导出的扩展 API（`dsh-plugin-relaydesk/extensions`）、`build:after` 钩子与商业版接入约定。
- [`TRADEMARK.md`](TRADEMARK.md)：RelayDesk / 灵搭品牌使用与 fork 命名边界；[`CONTRIBUTING.md`](CONTRIBUTING.md) 说明 DCO 贡献流程。

## License

Apache-2.0 © LingDaAi