# Wave F7 · 薄桶错位三处改引到声明叶子 Spec

- **Feature**: `beads-refactor-wave-f7-thin-barrel-leaf-rewire`
- **Task ID**: `WXG-T-1414`
- **Target**: `beads`
- **Task Type**: `pure-refactor`（零逻辑、零数值、零测试；只改三处 import 落点）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 5 · 与 `WXG-T-1413` 并行，白名单零交集）
- **Base Commit**: `3db2434330fc86528e7b0078d82c0bbc8d3a883d`（签发锚。开工时 `git fetch` 后复测三处 import 行，见 `K-051` / `K-183`）
- **用户拍板（2026-12-24）**：三处薄桶错位全部改到声明叶子；零逻辑变化；可与宿主瘦身并行。
- **Authoritative Sources**:
  - `production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/checklist.md` §6 P2-1 与 §7 三处披露
  - `games/beads/src/config/tuning/{board,board-camera,board-grid,menu,menu-textures,menu-shop-cat}.ts`
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-183`、`K-243`
- **上下文读取预算声明**：三份业务文件各只读 import 段（`flow-modifiers.ts` L18–22、`bead-outline.ts` L34–37、`dialog-shell.ts` L13–17）≈ 0.4k tok；六个 tuning 叶子各读 export 命中行 ≈ 1k tok；相关测试只确认它们不钉这三处 import 路径 ≈ 0.6k tok。合计 ≈ **2k tok**。禁止整读无关宿主或测试全文。

## 1. Why

F1 把 `config/tuning.ts` 官方扇入从 140 降到 2，但仍有三处从**薄重导出桶**取符号：`board.ts` 再导出 `board-grid` / `board-camera`，`menu.ts` 再导出 `menu-textures` / `menu-shop-cat`。F1 规格要求符号落到声明叶子；这三处在 F1 开工前已存在，当时只披露未修。本单把它们改到真正声明文件，逻辑与数值不动。

## 2. What Changes

只改三处 import，符号名与用法不变：

| 文件 | 现行 | 改后 |
|---|---|---|
| `games/beads/src/systems/flow-modifiers.ts` L20 | `import type { GridLayout } from '../config/tuning/board.js'` | `from '../config/tuning/board-camera.js'`（`GridLayout` 声明于 `board-camera.ts` L11） |
| `games/beads/src/view/bead-outline.ts` L35 | `BEAD_CELL, BEAD_PITCH, gridLayoutFor, TILE_BLEED` 均从 `board.js` | `BEAD_CELL`/`BEAD_PITCH` → `board-grid.js`；`gridLayoutFor` → `board-camera.js`；**`TILE_BLEED` 留在 `board.js`**（声明于 `board.ts` L38，合法薄桶） |
| `games/beads/src/view/dialog-shell.ts` L14 | `MENU_TEXTURES, UI_CONTAINER, UI_PRESS_SINK` 从 `menu.js` | `MENU_TEXTURES`/`UI_PRESS_SINK` → `menu-textures.js`；`UI_CONTAINER` → `menu-shop-cat.js` |

## 3. 接口、数据与数值契约

### 3.1 改写规则
1. 只改 import 路径，不改符号名、不改数值、不改函数体。
2. `import type` 保持 type-only。
3. 合法薄桶引用不得“顺手修正”：`TILE_BLEED` 必须继续从 `board.js`（或 `board.ts`）引入；`gameplay.js` 难度常量不在本单。
4. 禁止改 `config/tuning.ts` 与任何 `config/tuning/**` 本体。
5. 禁止新增 barrel 导入。

### 3.2 测试
- **零改测试**。`thumb-outline.test.ts` 仍从 `board.js` 取 `BEAD_PITCH, gridLayoutFor`，那是测试文件，F1 已允许测试走 barrel/薄桶。
- `dialog-shell.test.ts` 静态门只查去注释后的 `new` / `.map(` / `.filter(`，不钉 import 路径。
- 若发现某测试钉死这三处 src import 路径，停工回报，禁止自行改测试。

### 3.3 硬约束
- 与 `WXG-T-1413` 并行：本单禁止改 `beads-game.ts` 及其切片、禁止改静态门测试、禁止改 `arch-baseline.json`。
- 三文件均无独立棘轮，走 `newFileLimits` 500L / 7,500 tok。签发体量：`bead-outline.ts` 约 355L，`dialog-shell.ts` 约 184L，`flow-modifiers.ts` 约 172L。`bead-outline.ts` 拆成三行 import 后仍须 ≤500L。
- 存量/环境红只报不修（`K-243`）。开工前 `git fetch`（`K-183`）。
- L1 禁手造或暂存 `.meta`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无

### 允许修改
- `games/beads/src/systems/flow-modifiers.ts`
- `games/beads/src/view/bead-outline.ts`
- `games/beads/src/view/dialog-shell.ts`
- 上列三文件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（不含 `.meta`）：
  - `games/beads/cocos/assets/scripts/game/systems/flow-modifiers.ts`
  - `games/beads/cocos/assets/scripts/game/view/bead-outline.ts`
  - `games/beads/cocos/assets/scripts/game/view/dialog-shell.ts`
- `production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/tasks.md`
- `production/specs/beads-refactor-wave-f7-thin-barrel-leaf-rewire/checklist.md`

### 明确禁止触碰
- ⛔ 所有 `games/beads/tests/**`
- ⛔ `games/beads/src/game/beads-game.ts` 与 `game/beads-game/**`（属 `WXG-T-1413`）
- ⛔ `games/beads/src/config/tuning.ts` 与 `config/tuning/**`
- ⛔ `tools/scripts/**`、`packages/**`、`games/breakout/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`

## 5. Out of Scope（明确不做）

- ❌ 不改测试里的 barrel / 薄桶导入
- ❌ 不把 `beads-game.ts` 收到 `<1,000L`
- ❌ 不清理 F1 剩余官方扇入 2（`index.ts` 与 `draw-powerup-band.ts`）
- ❌ 不把合法的 `TILE_BLEED` → `board.js` 改走
- ❌ 不归档规划、不移交 Track 5

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（三处落到声明叶子）
- **WHEN** 打开三份源文件的 import 段
- **THEN** `GridLayout` 来自 `board-camera.js`；`BEAD_CELL`/`BEAD_PITCH` 来自 `board-grid.js`；`gridLayoutFor` 来自 `board-camera.js`；`TILE_BLEED` 仍来自 `board.js`；`MENU_TEXTURES`/`UI_PRESS_SINK` 来自 `menu-textures.js`；`UI_CONTAINER` 来自 `menu-shop-cat.js`。函数体与数值零 diff。

### Scenario: 边界 / 合法薄桶不得误伤
- **WHEN** 扫描 `bead-outline.ts` 的 `TILE_BLEED` 导入
- **THEN** 仍指向 `board.js`；不得改到 `board-grid.js` 或 `board-camera.js`。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误；相关单测（`flow-modifiers`、`dialog-shell`、`thumb-outline`）全绿；白名单外红项只报不修。
