# Tasks: Wave F2 · `view/play-page/draw-grid.ts` 按绘制层正交切片（v1.1 · 6 子片）

> 关联 Spec：`production/specs/beads-refactor-wave-f2-draw-grid-split/spec.md`（v1.1）｜ Task ID：`WXG-T-1401`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行改单后任务 `production/specs/beads-refactor-wave-f2-draw-grid-split/`（spec v1.1，6 正交子片）：
1. 完整阅读 `production/specs/beads-refactor-wave-f2-draw-grid-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单（6 新子片 + `draw-grid.ts` + `ux03-render-baseline.test.ts` L540–556）：全部新子片须 ≤500L/≤7,500 tok、直连 `../../../config/tuning/<subfile>.js`（禁新增 barrel 导入）、零同级 runtime 互引（仅允许 `import type`）、零反引 `../draw-grid.js`、禁手造 `.meta`；严禁碰并发会话文件、`TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 6 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [x] Task 1: 按 v1.1 拆出 6 个正交绘制子片并瘦身 `draw-grid.ts`
  - [x] SubTask 1.1: 新建 `games/beads/src/view/play-page/draw-grid/base-helpers.ts`（≤260L / ≤4,500 tok）
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/base-helpers.ts`
    - **具体改法**：导出纯类型 `GridFrameCtx` / `FilledCellEval`、`drawGridPreBase`（L454–526）、`idleRingForBoard`、`focusBlockRingAlpha`、`drawApprenticeEndgameCornerMarks`；保留 `back: true` 与告急宽光晕先于 `drawBoardOutline` 顺序；直连 `../../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建 `games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`（≤300L / ≤5,500 tok）
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`
    - **具体改法**：迁出 `locked` / `empty` 格分支（L527–670）、`wrongFlashAlpha`、`drawFocusTargetRing`；保持热路径零分配，直连 `../../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 新建 `cell-filled-draft.ts`（≤400L / ≤6,800 tok）与 `cell-filled-render.ts`（≤280L / ≤5,800 tok）
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/cell-filled-draft.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled-render.ts`
    - **具体改法**：按自然边界 `L911` 二分：`cell-filled-draft.ts` 承接 L671–910（**保留模块级 `beadDraft` 与 `const draft = beadDraft;`**，结果写入模块级预分配 `FilledCellEval` 槽）及 5 个单一消费者工具函数；`cell-filled-render.ts` 承接 L911–1078（底图/坑/影/珠/glint/高光/釉罩/尾态环组，学徒角标由 `draw-grid.ts` 调 `base-helpers`）；零同级 runtime 互引、直连 `../../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.4: 新建 `overlays-locate.ts`（≤300L / ≤4,800 tok）与 `overlays-finale.ts`（≤340L / ≤5,500 tok）
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/overlays-locate.ts`、`games/beads/src/view/play-page/draw-grid/overlays-finale.ts`
    - **具体改法**：按 `L1255` 二分：`overlays-locate.ts` 承接 L1080–1254 与 `drawDashedLine`；`overlays-finale.ts` 承接 L1255–1490（M4 四拍烫熨、DEBUG 轮廓、`drawImpactEffects`、金星芒）；直连 `../../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.5: 瘦身 `games/beads/src/view/play-page/draw-grid.ts` 至 ≤320L / ≤5,500 tok
    - **目标文件**：`games/beads/src/view/play-page/draw-grid.ts`
    - **具体改法**：仅做帧级包络计算与底图→格循环（含 `idleBoard && apprenticeRank === 1` 学徒角标调 `base-helpers`）→叠层编排转发；保持 `export function drawGrid(...)` 签名与命令序 100% 不变。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [x] Task 2: 静态热路径守卫路径随迁
  - [x] SubTask 2.1: 更新 `games/beads/tests/ux03-render-baseline.test.ts` L540–556，将 `gridSrc` 路径随迁至 `src/view/play-page/draw-grid/cell-filled-draft.ts` 并保持断言强度不削弱
    - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
    - **具体改法**：仍严格断言无 `const draft = {` 且必含 `const draft = beadDraft;`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts`

- [x] Task 3: 专项回归与全量门禁
  - [x] SubTask 3.1: 运行定向 6 套件与 `pnpm run verify`，确认 `ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移且 `draw-grid.ts` 退出 `check:split-candidates`

## 执行端施工回报（2026-12-23 · Trae · v1.1 全量落地）

- **实测读数**（`estimateTokens` 同 `check:arch` R-7 口径，K-051 落码差分）：宿主 `draw-grid.ts` **241L / 4,650 tok**；`base-helpers` 230L / 3,201 · `cell-empty-locked` 208L / 3,419 · `cell-filled-draft` **427L / 6,412** · `cell-filled-render` 209L / 4,154 · `overlays-locate` 234L / 3,291 · `overlays-finale` 277L / 4,155。
- **唯一预算偏差登记**：`cell-filled-draft.ts` 实测 427L，超 §3.1 行数估算 27L（token 6,412 ≤ 6,800 达标、双维硬顶 ≤500L/≤7,500 tok 达标，checklist §1 判据即硬顶口径）。根因 = 契约类型 `FilledCellEval` 字段注与模块级草稿槽注释随行数走；不削注释、不再加切分（YAGNI）。
- **命令序等价**：`ux03-render-baseline` 22 例（含 S6 新锚 `evalFilledCell`→`flightIndexForBoard`）、`play-page`、`ui-golden` 15/15、`bead-style-seal` 12/12、`iron-finale`、`v4-urgent-hint-vfx-ui` 合计 **128/128 绿**，夹具零重录。
- **全量门禁**：`pnpm run verify` = **27 PASS / 1 WARN（`check:split-candidates`，`draw-grid.ts` 已不在列）/ 0 SKIP / 0 FAIL**；`framework:sync` 镜像已同步（`.meta` 待 Cocos 编辑器 reimport 签发，⛔ 未手造）。
- **隔离核验**：6 子片零同级 runtime 互引（仅 `import type` base-helpers 契约）、零反引宿主、零新增 barrel；宿主 tuning 亦已改直连子文件。
    - **目标文件**：`production/specs/beads-refactor-wave-f2-draw-grid-split/checklist.md`
    - **具体改法**：勾选 §1–§4（留空 §5），提交前核 `git diff --cached --stat`（`K-045`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts tests/play-page.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/iron-finale.test.ts tests/v4-urgent-hint-vfx-ui.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.5 depends on SubTasks 1.1–1.4
- Task 2 depends on SubTask 1.3
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

## 执行端缺口回报（2026-12-23 · Trae · 未施工，待规划端改单）

按 `wxgame-handoff-exec` SOP Step 2 停止施工：spec §3.1 的切片分工在 §4 白名单内**机械性不可行**，`cell-filled.ts` 无法落进新文件硬顶（`tools/scripts/arch-baseline.json` `newFileLimits: 500L / 7,500 tok`，判据同 `check:arch` R-7 的 `estimateTokens` 口径）。

**实测证据**（对 Base 态 `draw-grid.ts` 1,535L / 25,624 tok 分段复算，K-051 差分）：

| 迁出段 | 行号 | 实测 | 预算 | 判定 |
|---|---|---|---|---|
| filled 分支主体 | L671–1078 | 408L / **8,716 tok** | ≤450L / ≤7,500 tok | **超 ~3,800 tok**（未含 beadDraft 草稿槽 ~700 tok、imports、ctx 接口等 ~2,600 tok 固定开销） |
| 格后叠层 + drawImpactEffects | L1080–1427 + L1429–1490 | 410L / 6,083 tok | ≤450L / ≤7,500 tok | 加开销后 ~7,300 tok，贴线高风险 |
| 小工具 + 底图层 / locked+empty / preloop | 其余 | 均 <3,000 tok | — | ✓ |

根因：filled 分支中文注释密度 ~21 tok/行（全文件均值 16.7），§3.1「≤450L」按行数立项推论失真。白名单内唯一绕行（尾态环组 L1014–1077 + glint 段 L969–1012 挪入 `base-helpers.ts`、宿主逐格 scratch 转接）实测后 `cell-filled.ts` 仍 ~7,100 tok 贴线，且违反 §3.1「filled 格分支绘制」整段分工与零互引转接纪律 ⇒ 执行端不采纳。

**请规划端裁决（用户 2026-12-23 已选「回规划端改单」）**：
1. 建议 §4 白名单新增第 5 子片（如 `draw-grid/cell-filled-rings.ts`），filled 按「落珠主体（L671–1013，含 glint/impact/釉罩）+ 尾态环组（L1014–1077）」二分，并同步复核 `overlays.ts` 贴线（可考虑 `drawImpactEffects` 独立成片）；
2. 或调整 §3.1 分工边界后重发交接三件套。执行端待更新后按新白名单接续，本轮零代码改动、零勾选。

> **规划端改单闭环（2026-12-23）**：已升级 spec v1.1 为 6 正交子片（L911 与 L1255 双点切分，全片预留 ≥1,100–3,700 tok 安全余量），执行端可直接按新白名单开工。
