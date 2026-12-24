# Checklist: Wave F7 · 薄桶错位三处改引到声明叶子

> 关联：`production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1414`

## 1. 契约与白名单
- [x] 仅修改 `spec.md §4` 列出的三份 src、对应镜像与本包 `tasks.md` / `checklist.md`
- [x] `spec.md` 文首含「上下文读取预算声明」
- [x] 零改测试；`git diff -- games/beads/tests` 为空（实测 0 行）
- [x] 未改 `beads-game.ts` 及其切片
- [x] 未触碰 `spec.md §5` Out of Scope

### 1.1 三处改写核对
- [x] `flow-modifiers.ts`：`GridLayout` ← `board-camera.js`（L20，保持 `import type`）
- [x] `bead-outline.ts`：`BEAD_CELL`/`BEAD_PITCH` ← `board-grid.js`；`gridLayoutFor` ← `board-camera.js`；`TILE_BLEED` 仍 ← `board.js`（L35–37 拆三行）
- [x] `dialog-shell.ts`：`MENU_TEXTURES`/`UI_PRESS_SINK` ← `menu-textures.js`；`UI_CONTAINER` ← `menu-shop-cat.js`
- [x] 符号名、函数体、数值零变化（git diff 仅 import 路径 6+/3-）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（framework:sync 报告「.meta 永不触碰」，暂存面 grep = 0）
- [x] L2/L3：无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`
- [x] `bead-outline.ts` 改后仍 ≤500L / ≤7,500 tok（实测 357L）
- [x] 无新增 `config/tuning.js` barrel 导入

## 3. 测试覆盖与自动化门禁
- [x] `pnpm run typecheck` 通过（beads + breakout Done）
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过（arch 2 WARN 为存量编辑器件披露，非本单引入）
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `flow-modifiers`(40) / `dialog-shell`(36) / `thumb-outline`(16) 全绿
- [x] `pnpm run verify` 全量门禁 27 PASS / 1 WARN / 0 SKIP / 0 FAIL（WARN = `check:split-candidates` 存量观察项 `beads-game.ts` 属 WXG-T-1413 轨，K-243 只报不修；0 SKIP）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [x] 已执行 `pnpm run framework:sync`（写入恰为本单 3 镜像，未变 405）且 `framework:sync:check` 通过
- [x] 本单不改绘制逻辑；金样本零漂移（verify `test` 腿含 ui-golden 全绿）

## 5. 收尾闭环（盲审 PASS 后已执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1414`
- [x] `pnpm run kb:sync -- --task=WXG-T-1414` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`，并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 盲审结论（2026-12-24）
- **总体结论**：PASS（零缺陷）。
- **审阅范围**：签发 Base `3db243433`；施工 `8da70a876`。工作树干净。
- **复测**：`flow-modifiers.ts:20` 的 `GridLayout` 来自 `board-camera.js` 且保持 `import type`；`bead-outline.ts:35-37` 的 `BEAD_CELL`/`BEAD_PITCH` 来自 `board-grid.js`，`gridLayoutFor` 来自 `board-camera.js`，`TILE_BLEED` 仍来自 `board.js`；`dialog-shell.ts:14-15` 的 `MENU_TEXTURES`/`UI_PRESS_SINK` 来自 `menu-textures.js`，`UI_CONTAINER` 来自 `menu-shop-cat.js`。三文件相对 Base 的函数体与数值零 diff。`bead-outline.ts` 官方 357L。`games/beads/tests` 相对施工区间零改；`thumb-outline.test.ts` 仍从 `board.js` 取符号。声明叶子与 spec §2 一致。定向 `flow-modifiers`(40) / `dialog-shell`(36) / `thumb-outline`(16) 全绿。本轮复跑 `verify` **28 PASS / 0 WARN / 0 SKIP / 0 FAIL**（1413 已使拆分候选 WARN 消失）。

## 7. 二次盲审结论（2026-12-24）
- **总体结论**：PASS（零缺陷）。
- **审阅范围**：签发 Base `3db243433`；施工 `8da70a876`；对照 HEAD `b4c5588d8`。相对一轮闭合，本单三份源文件零改动。
- **复测**：三处 import 仍落在声明叶子；`TILE_BLEED` 仍来自 `board.js`；函数体与数值相对 Base 零 diff；测试零改。`bead-outline.ts` 357L。定向 40 / 36 / 16 全绿。`verify` **28 PASS / 0 WARN / 0 SKIP / 0 FAIL**。

## 8. 三次盲审结论（2026-12-24）
- **总体结论**：PASS（零缺陷）。
- **审阅范围**：签发 Base `3db243433`；施工 `8da70a876`；对照 HEAD `4ff198540`。相对二轮闭合，本单三份源文件零改动。
- **复测**：`flow-modifiers.ts:20` 的 `GridLayout` 来自 `board-camera.js` 且保持 `import type`；`bead-outline.ts:35-37` 的 `BEAD_CELL`/`BEAD_PITCH` 来自 `board-grid.js`，`gridLayoutFor` 来自 `board-camera.js`，`TILE_BLEED` 仍来自 `board.js`；`dialog-shell.ts:14-15` 的 `MENU_TEXTURES`/`UI_PRESS_SINK` 来自 `menu-textures.js`，`UI_CONTAINER` 来自 `menu-shop-cat.js`。三文件相对 Base 的函数体与数值零 diff（仅 import 路径 6+/3-）。`bead-outline.ts` 官方 357L。`games/beads/tests` 相对签发区间零改；`thumb-outline.test.ts` 仍从 `board.js` 取符号。声明叶子与 spec §2 一致。定向 `flow-modifiers`(40) / `dialog-shell`(36) / `thumb-outline`(16) 全绿。本轮复跑 `verify` **28 PASS / 0 WARN / 0 SKIP / 0 FAIL**。
