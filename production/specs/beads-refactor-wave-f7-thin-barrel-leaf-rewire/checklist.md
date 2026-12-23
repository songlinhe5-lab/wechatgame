# Checklist: Wave F7 · 薄桶错位三处改引到声明叶子

> 关联：`production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1414`

## 1. 契约与白名单
- [ ] 仅修改 `spec.md §4` 列出的三份 src、对应镜像与本包 `tasks.md` / `checklist.md`
- [ ] `spec.md` 文首含「上下文读取预算声明」
- [ ] 零改测试；`git diff -- games/beads/tests` 为空
- [ ] 未改 `beads-game.ts` 及其切片
- [ ] 未触碰 `spec.md §5` Out of Scope

### 1.1 三处改写核对
- [ ] `flow-modifiers.ts`：`GridLayout` ← `board-camera.js`
- [ ] `bead-outline.ts`：`BEAD_CELL`/`BEAD_PITCH` ← `board-grid.js`；`gridLayoutFor` ← `board-camera.js`；`TILE_BLEED` 仍 ← `board.js`
- [ ] `dialog-shell.ts`：`MENU_TEXTURES`/`UI_PRESS_SINK` ← `menu-textures.js`；`UI_CONTAINER` ← `menu-shop-cat.js`
- [ ] 符号名、函数体、数值零变化

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`
- [ ] `bead-outline.ts` 改后仍 ≤500L / ≤7,500 tok
- [ ] 无新增 `config/tuning.js` barrel 导入

## 3. 测试覆盖与自动化门禁
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `flow-modifiers` / `dialog-shell` / `thumb-outline` 全绿
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因）

## 4. 视觉 / 金样本 / 框架镜像（如涉及）
- [ ] 已执行 `pnpm run framework:sync` 且 `framework:sync:check` 通过
- [ ] 本单不改绘制逻辑；金样本应零漂移

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1414`
- [ ] `pnpm run kb:sync -- --task=WXG-T-1414` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`，并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
