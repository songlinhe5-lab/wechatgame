# Tasks: Wave F4b · `view/bead-render.ts` 按类型契约、基元、填充珠与空槽切片

> 关联 Spec：`production/specs/beads-refactor-wave-f4b-bead-render-split/spec.md` ｜ Task ID：`WXG-T-1405`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f4b-bead-render-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f4b-bead-render-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；4 个新子片须 ≤380L/≤5,800 tok、直连 `../../config/tuning/<subfile>.js`（禁新增 barrel 导入）、零同级 runtime 互引（仅允许 `import type` 自 `./types.js`）、零反引 `../bead-render.js`、热路径零新增每帧分配、禁手造或暂存 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 8 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [x] Task 1: 拆出 4 个正交子模块并瘦身 `bead-render.ts`
  - [x] SubTask 1.1: 新建 `types.ts`（≤280L，纯类型零运行时）与 `primitives.ts`（≤340L）
    - **目标文件**：`games/beads/src/view/bead-render/types.ts`、`games/beads/src/view/bead-render/primitives.ts`
    - **具体改法**：`types.ts` 定义全部导出接口与 `BeadRenderRuntimeCtx`；`primitives.ts` 迁出 `fillPopEnvelope`/`drawTargetTileImpl`/`drawDebugCellOutline`/`drawLiftBeadShadow`/`drawLockedBead`/`SELECTED_SHADOW_ALPHA`/`drawStateRing`；直连 `../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建 `filled-bead.ts`（≤340L）与 `empty-socket.ts`（≤320L）
    - **目标文件**：`games/beads/src/view/bead-render/filled-bead.ts`、`games/beads/src/view/bead-render/empty-socket.ts`
    - **具体改法**：保持 `styleInput`/`polyWorld` 模块级复用零分配；`empty-socket.ts` 经 `runtimeCtx` 调 `drawTargetTile`（零同级 runtime 互引）；直连 `../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 瘦身 `games/beads/src/view/bead-render.ts` 至 ≤320L / ≤4,800 tok
    - **目标文件**：`games/beads/src/view/bead-render.ts`
    - **具体改法**：宿主持有模块级 `runtimeState`/`tintBlitOpts`/`runtimeCtx`（预分配零每格分配）与运行时句柄工厂，显式转发全部 24 项既有导出与 L97/L108 既有 re-export。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [x] Task 2: 零改测试回归与全量门禁
  - [x] SubTask 2.1: 运行定向 8 套件与 `pnpm run verify`，确认 `ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移、`bead-render.ts` 退出 `check:split-candidates`，勾选 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f4b-bead-render-split/checklist.md`
    - **具体改法**：同步 Cocos 镜像后跑通全门禁；提交前核 `git diff --cached --stat`（零测试文件、零 `.meta`、`K-045`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bead-render.test.ts tests/bead-render-baked.test.ts tests/bead-tint-arm.test.ts tests/bead-style-seal.test.ts tests/bead-style-ledger.test.ts tests/fill-pop.test.ts tests/ghost-symbol.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1, 1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
