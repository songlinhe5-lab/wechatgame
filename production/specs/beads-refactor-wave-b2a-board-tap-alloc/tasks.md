# Tasks: Wave B2a — `board-tap-router.ts::tryDirectFill` 点击热路径零分配

> 关联 Spec：`production/specs/beads-refactor-wave-b2a-board-tap-alloc/spec.md` ｜ Task ID：`WXG-T-1373` ｜ Base Commit：`2cc1591f8e4d9e1bd1728442250d686d432ad17b`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-b2a-board-tap-alloc/`（WXG-T-1373）：
1. 完整阅读 `production/specs/beads-refactor-wave-b2a-board-tap-alloc/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §4/§8 B2a 行，以及命中的 `K-045` / `K-224` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：
   - 仅改 `board-tap-router.ts`（+ 同步镜像）与新增 `tests/board-tap-router.test.ts`。
   - ⛔ 严禁改 `BoardTapRouterHost` 契约、`beads-game.ts`、`systems/placement.ts`、`games/beads/package.json`（K-045）或任何 `.meta`。
   - ⚠️ `_aliveBuf` 与 `_remainOrderBuf` 必须是两个独立缓冲，防连续部分直填别名覆盖。
4. 跑通 `framework:sync`、定向单测、`bench:beads:ux03 -- --json` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: `tryDirectFill` 消除 3 处点击热路径分配
  - [x] SubTask 1.1: 引入预分配复用缓冲并改写 `L252` / `L267` / `L330`
    - **目标文件**：`games/beads/src/game/beads-game/board-tap-router.ts`
    - **具体改法**：按 `spec.md §2` 增加 `_aliveBuf`、`_targetsBuf`、`_headTarget`、`_remainOrderBuf`、`_nextAnchor`；替换 `.filter(`、字面量 `[{ row, col }]` 与 `.slice(used)`；先提取 `ar/ac/color` 再写 `_nextAnchor`；零改 `BoardTapRouterHost` 与其他分支逻辑。
    - **验证命令**：`pnpm run typecheck && pnpm run framework:sync && pnpm run framework:sync:check`（已通过）

- [ ] Task 2: 新增专项单测与全量自验
  - [x] SubTask 2.1: 编写 `games/beads/tests/board-tap-router.test.ts`
    - **目标文件**：`games/beads/tests/board-tap-router.test.ts`
    - **具体改法**：覆盖完整直填（单格/多格 BFS）、连续两次部分直填（验证 `_remainOrderBuf` 同引用且无别名污染）、全失活清锚、错色空格不消费、源码静态断言 `tryDirectFill` 不含 `.filter(` / `.slice(`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts tests/tray-batch-fill.test.ts tests/ui-golden.test.ts`（32/32 通过：8+9+15）
  - [ ] SubTask 2.2: 跑基准与全量门禁
    - **目标文件**：`production/specs/beads-refactor-wave-b2a-board-tap-alloc/checklist.md`
    - **具体改法**：记录 `bench:beads:ux03 -- --json` 读数与门禁结果，核对无越界文件后勾选 `checklist.md`。
    - **验证命令**：`pnpm run check:arch && pnpm run bench:beads:ux03 -- --json && pnpm run verify`
    - **执行记录**：`check:arch` PASS、`check:es5spread` PASS、`bench:beads:ux03 -- --json` exit 0（24 组读数）；`pnpm run verify` 26/27 PASS，唯一 `test` 步失败来自并发 Wave B1（`WXG-T-1372`）拆分 `config/tuning/gameplay.ts` 后 `tools/scripts/calibrate-level-timing.test.mjs::parseActiveSlopes` 读不到原 `SEC_PER_TAP_BY_TIER`/`STAR_TIER_K` 声明（非本单白名单，待 B1/规划端收敛后重跑）。`games/beads` 全量 214 文件 3422 passed（含本单 8 tests）。

## Task Dependencies

- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
