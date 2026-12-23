import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// 1x1 transparent PNG
export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

export function makeWorkspace(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'relaydesk-test-'))
  mkdirSync(join(dir, '素材'), { recursive: true })
  writeFileSync(join(dir, '素材', 'cover.png'), PNG_1X1)
  writeFileSync(join(dir, '素材', 'body.png'), PNG_1X1)
  const article = `---
title: "测试文章标题"
slug: "test-article"
brand: "linzheng-shenyan"
summary: "这是一段测试摘要，用于验证解析、渲染与检查流程。"
author: "林正"
date: "2026-12-23"
cover: "素材/cover.png"
cover_16x9: "素材/cover.png"
tags: ["DeepSeek Harness", "开源", "效率工具"]
platforms:
  wechat:
    title: "测试文章标题"
    digest: "这是一段测试摘要，用于验证解析、渲染与检查流程。"
    cover: "素材/cover.png"
  csdn:
    title: "CSDN 测试标题"
    tags: ["DeepSeek Harness", "开源", "效率工具"]
    cover: "素材/cover.png"
  bilibili:
    title: "B站测试标题"
    video: ""
    srt: ""
    cover: "素材/cover.png"
---

第一段正文，带 **加粗** 和 \`inline code\`。

## 二级标题

- 列表项一
- 列表项二
  - 嵌套项 A
  - 嵌套项 B

### 三级标题

> 引用一段话。

\`\`\`bash
echo hello
\`\`\`

| 列 A | 列 B |
| --- | --- |
| 值 1 | 值 2 |

---

【图1｜上传 \`素材/body.png\`】

林正｜林正深研
`
  writeFileSync(join(dir, 'article.md'), overrides.article || article)
  return dir
}