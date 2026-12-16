# Tasks: 关卡豆面确认与单关精修流水线

> 关联 Spec：`production/specs/beads-level-face-review/spec.md` ｜ Task ID：`WXG-T-1322`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-level-face-review/`：
1. 完整阅读 `production/specs/beads-level-face-review/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5）；本单**不改任何关卡数据/游戏源码**，不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `node --test tools/scripts/level-face-review.test.mjs`、`pnpm run check:links`、`pnpm run check:tasks`、`pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 生成器数据层 `tools/scripts/level-face-review.mjs`
  - [x] SubTask 1.1: 实现 `loadFaceReviewModel()` 数据装配
    - **目标文件**：`tools/scripts/level-face-review.mjs`
    - **具体改法**：读 `games/beads/design/levels/manifest.json`、`chapters/*.json`、`singles/*.json`、`palette.json`、`art/specs/<slug>.json`；复用 `tools/scripts/lib/pattern-legibility.mjs` 的 `analyze`/`judge` 填 `legibility`；按 `spec.md §3.1/§3.4/§3.2` 解析色板（品牌 `paletteCodes`→hex、demo 回落、`#33333D` 兜底）并读取/归一台账（缺失文件全部 `pending`，未知 uid 忽略，非法 status 回退 `pending`，台账 JSON 非法抛出可识别错误）；关卡排序 = 章顺序 + manifest.order。
    - **验证命令**：`node -e "import('./tools/scripts/level-face-review.mjs').then(m=>{const x=m.loadFaceReviewModel(); if(x.levels.length!==207) throw new Error('levels '+x.levels.length); console.log('ok', x.levels.length);})"`
  - [x] SubTask 1.2: 实现 `renderReviewHtml()` 自包含审阅页
    - **目标文件**：`tools/scripts/level-face-review.mjs`
    - **具体改法**：按 `spec.md §3.5` 生成单文件 HTML（内联数据/CSS/JS，无外链）：顶栏进度/状态页签/章下拉/搜索/导出/导入；207 张卡片含标题行 + `data-canvas="pattern"` + `<details>` 内 `data-canvas="misplaced"` + 状态按钮 + 备注 `textarea`；`refined` 徽标与「通过/仍有问题」；localStorage 草稿键 `beads-level-face-review:v1`（按 `baseGeneratedAt` 判新旧）；导出 `FaceReviewLedger` JSON（全部 uid 升序、2 空格 + 换行）；导入校验 `schemaVersion===1`，非法显示页面内错误不崩溃；`. `/`x` 与错位格标记按 Spec 画法。
    - **验证命令**：`node tools/scripts/level-face-review.mjs --out=temp/level-face-review/index.html && test -s temp/level-face-review/index.html && node -e "const fs=require('fs');const h=fs.readFileSync('temp/level-face-review/index.html','utf8'); if((h.match(/L00\d{3}/g)||[]).length<207) throw new Error('missing levels'); if(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(h)) throw new Error('external url'); console.log('html ok', h.length);"`
  - [x] SubTask 1.3: CLI 参数/摘要/退出码
    - **目标文件**：`tools/scripts/level-face-review.mjs`
    - **具体改法**：按 `spec.md §3.3` 解析 `--game` / `--out` / `--ledger`（默认值写死为约定路径）；自动建输出目录；成功 stdout 仅一行 JSON 摘要；台账非法/未知参数 exit 2 + stderr；`import.meta.url` 直执门避免被测试 import 时执行 CLI。
    - **验证命令**：`node tools/scripts/level-face-review.mjs --out=/tmp/face-review-smoke.html | tail -1 | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s); if(j.total!==207) process.exit(1); console.log(j);})"`

- [x] Task 2: 单关精修 SOP 文档
  - [x] SubTask 2.1: 编写 `games/beads/design/levels/face-review.md`
    - **目标文件**：`games/beads/design/levels/face-review.md`
    - **具体改法**：按 `spec.md §3.6` 逐条落纸：目的、确认页生成/导出/导入命令、状态机 `pending→confirmed|issue`、`issue→refined`、`refined→confirmed|issue`；单关精修 9 步（定位与判读、单豆从 `5970cbb16^` 仅还原被吞格 + 配平 + `pattern-legibility.md §7` 登记、`structure` 单关 `repairLevel`、`sizing` 不自动改需用户确认、手工改 `pattern` 约束、写回 `singles/<uid>.json`、`beads-bot --patch` 重定价、`levels:sync`/`levels:check`/`framework:sync`/`verify`、台账置 `refined` 重出审阅页）；禁止项（⛔ 全池批修、⛔ 未反馈关自动改、⛔ 调 T1–T7 门限、⛔ 手改 `levels-data.ts`/金样/`.meta`、⛔ 破 K-222 守恒）。
    - **验证命令**：`pnpm run check:links`

- [ ] Task 3: 测试与验证入口
  - [x] SubTask 3.1: 新增 `tools/scripts/level-face-review.test.mjs`
    - **目标文件**：`tools/scripts/level-face-review.test.mjs`
    - **具体改法**：`node:test` + `node:assert/strict`，覆盖 `spec.md §6`：207 关生成与摘要计数、L00001/L00012 色值解析（与源 JSON 独立推导对比）、台账预载 confirmed/issue note、台账缺失全 pending、未知 uid/缺失 uid/非法 status/非法 JSON/未知参数、品牌色号缺失兜底 `#33333D`、HTML 含关键控件且无外部 URL；测试使用 `mkdtemp` 临时目录输出，不污染仓库；不削弱任何既有断言。
    - **验证命令**：`node --test tools/scripts/level-face-review.test.mjs`
  - [x] SubTask 3.2: 根 `package.json` test 脚本接入
    - **目标文件**：`package.json`
    - **具体改法**：仅把 `tools/scripts/level-face-review.test.mjs` 追加进根 `test` 脚本的 `node --test ...` 文件列表（其余脚本一字不动）。
    - **验证命令**：`pnpm run test`
  - [ ] SubTask 3.3: 全量自验
    - **目标文件**：无源码改动（收尾验证）
    - **具体改法**：跑生成器产出 `temp/level-face-review/index.html` 并报告路径；跑全量门禁；回填 `checklist.md` 与 `production/TASKS.md` / `production/TASKS-DETAIL.md` 状态。
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 1 依赖无（先做 1.1 → 1.2 → 1.3）
- Task 2 依赖 Task 1（命令名与默认路径须与实现一致）
- Task 3 依赖 Task 1（3.1/3.2 在生成器可用后）；3.3 依赖 Task 1–3.2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`

- [x] `T-Fix-01` **[P1]** `tools/scripts/level-face-review.mjs:212,217` — 嵌入式页面 localStorage 草稿防陈旧守卫失效：`PAGE_JS` 两处引用 `MODEL.ledger.generatedAt`，但 `FaceReviewLedger` 字段只有 `updatedAt`（无 `generatedAt`），运行期该值为 `undefined`。结果 `baseGeneratedAt` 序列化时被丢弃，刷新时 `undefined === undefined` 恒真 ⇒ 旧草稿永远覆盖新嵌入台账，违背 `spec.md §3.5`「仅当 baseGeneratedAt === 当前嵌入 ledger/generatedAt 才恢复草稿，否则丢弃旧草稿（防陈旧覆盖）」。
  - **目标文件**：`tools/scripts/level-face-review.mjs`
  - **修改要求**：`PAGE_JS` 内 `save()` 与初始化恢复两处 `MODEL.ledger.generatedAt` 统一改为已存在的 `MODEL.generatedAt`（模型顶层字段，ISO 8601）；并在 `tools/scripts/level-face-review.test.mjs` 增一条断言：渲染出的 HTML 不含 `MODEL.ledger.generatedAt` 且含 `MODEL.generatedAt`（防回归）。
  - **验证命令**：`node --test tools/scripts/level-face-review.test.mjs && node tools/scripts/level-face-review.mjs --out=temp/level-face-review/index.html && node -e "const h=require('fs').readFileSync('temp/level-face-review/index.html','utf8'); if(h.includes('MODEL.ledger.generatedAt')) throw new Error('stale field'); if(!h.includes('MODEL.generatedAt')) throw new Error('missing baseGeneratedAt'); console.log('draft guard ok');"`
