# Tasks: Wave F7 · 薄桶错位三处改引到声明叶子

> 关联 Spec：`production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/spec.md` ｜ Task ID：`WXG-T-1414`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`。三份业务文件只读 import 段。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；只改三处 src import；`TILE_BLEED` 必须留在 `board.js`；禁止改 tuning 本体；禁止改 `beads-game.ts`；禁手造或暂存 `.meta`。白名单外存量/环境红只报不修（K-243）。开工前先 `git fetch`（K-183）。可与 `WXG-T-1413` 并行；后闭合一方须重跑 `framework:sync:check`。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前立即核 `git diff --cached --stat`；发现他单文件先 `git restore --staged`；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `pnpm run typecheck`、`pnpm run framework:sync:check`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 复测三处错位与声明叶子
  - [x] SubTask 1.1: 核对三处现行 import 与签发文本一致；漂移则停工
    - **目标文件**：`games/beads/src/systems/flow-modifiers.ts`、`view/bead-outline.ts`、`view/dialog-shell.ts`（只读 import 段）
    - **具体改法**：对照 `spec.md §2` 表格。
    - **验证命令**：`rg -n "from '\\.\\./config/tuning/(board|menu)\\.js'" games/beads/src/systems/flow-modifiers.ts games/beads/src/view/bead-outline.ts games/beads/src/view/dialog-shell.ts`
  - [x] SubTask 1.2: 确认符号声明文件：`GridLayout`/`gridLayoutFor` → `board-camera.ts`；`BEAD_CELL`/`BEAD_PITCH` → `board-grid.ts`；`TILE_BLEED` → `board.ts`；`MENU_TEXTURES`/`UI_PRESS_SINK` → `menu-textures.ts`；`UI_CONTAINER` → `menu-shop-cat.ts`
    - **目标文件**：对应 tuning 叶子（只读 export 行）
    - **具体改法**：多处导出则停工。
    - **验证命令**：`rg -n "export (interface GridLayout|function gridLayoutFor|const BEAD_CELL|const BEAD_PITCH|const TILE_BLEED|const MENU_TEXTURES|const UI_PRESS_SINK|const UI_CONTAINER)" games/beads/src/config/tuning`

- [x] Task 2: 改写三处 import
  - [x] SubTask 2.1: `flow-modifiers.ts` 的 `GridLayout` 改到 `board-camera.js`
    - **目标文件**：`games/beads/src/systems/flow-modifiers.ts`
    - **具体改法**：只改 L20 路径，保持 `import type`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`
  - [x] SubTask 2.2: `bead-outline.ts` 拆 import；`TILE_BLEED` 留 `board.js`
    - **目标文件**：`games/beads/src/view/bead-outline.ts`
    - **具体改法**：按 `spec.md §2`；改后文件仍 ≤500L。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/thumb-outline.test.ts`
  - [x] SubTask 2.3: `dialog-shell.ts` 拆到 `menu-textures.js` 与 `menu-shop-cat.js`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：按 `spec.md §2`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`

- [x] Task 3: 镜像同步与全量自验
  - [x] SubTask 3.1: 官方脚本同步三份 Cocos 镜像
    - **目标文件**：`spec.md §4` 列出的三份镜像 `.ts`
    - **具体改法**：`pnpm run framework:sync`；若 `WXG-T-1413` 已改宿主切片，再跑 `framework:sync:check`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check`
  - [x] SubTask 3.2: 全量门禁；零改测试
    - **目标文件**：不适用
    - **具体改法**：确认 `git diff -- games/beads/tests` 为空。
    - **验证命令**：`pnpm run typecheck && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
