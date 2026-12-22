# 交接规格：Wave B7 · 纯类型契约 `data-contract.ts` 清零 `typeOnly` 载荷直引

- **关联任务单**：`WXG-T-1379`
- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`（`develop` == `origin/develop`，Wave B Batch 1 全 5/5 闭合）
- **类型**：`pure-refactor`（零 runtime 代码变更、零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `B2b`（`WXG-T-1377`）及 `B4a`（`WXG-T-1378`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

Wave A2（`WXG-T-1370`）已将生成载荷的 **runtime** 直引收口至 `config/data-facade.ts`（9 → 3），但全仓仍有 **11 处 `type-only` 直接引用 `config/levels-data.ts`**（约 171k tok 生成巨石）。本包新建轻量纯类型契约模块 `games/beads/src/config/data-contract.ts`（`<= 150` 行、零 runtime、**零 import 生成载荷**），将这 11 处 `type-only` 引用全部切换至 `data-contract.js`，使 `analyze-beads-arch.mjs` 的 `typeOnly` 生成载荷直引从 **11 → 0**。

## 2. 关键坑点预警（严禁踩坑）

1. **严禁修改 `games/beads/src/config/levels-data.ts`**：生成文件，受 `pnpm run levels:check` 校验。
2. **`data-contract.ts` 严禁 `export type { BeadsLevelRaw } from './levels-data.js'`**！若转导出 `levels-data.js`，`analyze-beads-arch.mjs` 仍会统计为 1 条 `typeOnly` 直引，验收直接失败。**必须在 `data-contract.ts` 内直接声明**与 `levels-data.ts:14-111` 100% 结构等价的 `export interface BeadsLevelRaw` 与 `export interface LevelsData`（所有字段名、`readonly`、可选 `?`、`'short' | 'mixed' | 'long'` 字面量联合逐项一致）。TypeScript 结构类型系统会经 `pnpm run typecheck` 机械验证其与 `LEVELS_DATA.levels` 双向兼容。
3. **严禁修改 `games/beads/src/config/data-facade.ts`**（Wave A2 已收口为唯三 runtime 入口，保持不动）。
4. **新增 `.meta` 严格留 `[R]` 未勾选**（`K-255`）。

## 3. 精确变更清单

### 3.1 新增 `games/beads/src/config/data-contract.ts`（`<= 150` 行）

- 纯 TypeScript 接口定义，**零 runtime 导出、零 `import` 任何生成载荷（`levels-data.ts` / `palettes-data.ts` / `audioAssets.ts`）**。
- 原样声明 `export interface BeadsLevelRaw`（对齐 `levels-data.ts:14-99` 全部 16 字段：`uid` / `id` / `name` / `title?` / `cols` / `rows` / `time` / `starTierK?` / `swaps` / `cycleProfile` / `decoys` / `misplaced?` / `pattern` / `palette?` / `paletteCodes?` / `skin?`）及 `export interface LevelsData`（对齐 `levels-data.ts:101-111`：`version` / `gameId` / `palette?` / `description?` / `levels`）。
- 顶部注释标明契约源与漂移防线：结构与 `levels-data.ts` 保持同步，若 `sync-levels-data.mjs` 变更字段则 `pnpm run typecheck` 报错拦截。

### 3.2 修改精确 11 处 `type-only` 引用（`levels-data.js` → `data-contract.js`）

| # | 文件 | 行号 | 原路径 | 新路径 |
|---|---|---|---|---|
| 1 | `games/beads/src/game/beads-game/menu-projection.ts` | L10 | `../../config/levels-data.js` | `../../config/data-contract.js` |
| 2 | `games/beads/src/game/beads-shell.ts` | L100 | `../config/levels-data.js` | `../config/data-contract.js` |
| 3 | `games/beads/src/game/level-import.ts` | L25 | `../config/levels-data.js` | `../config/data-contract.js` |
| 4 | `games/beads/src/game/state/panel.ts` | L8 | `../../config/levels-data.js` | `../../config/data-contract.js` |
| 5 | `games/beads/src/game/step-bounds.ts` | L24 | `../config/levels-data.js` | `../config/data-contract.js` |
| 6 | `games/beads/src/ui/play-binding.ts` | L26 | `../config/levels-data.js` | `../config/data-contract.js` |
| 7 | `games/beads/src/view/bead-outline.ts` | L36 | `../config/levels-data.js` | `../config/data-contract.js` |
| 8 | `games/beads/src/view/level-select-view-model.ts` | L12 | `../config/levels-data.js` | `../config/data-contract.js` |
| 9 | `games/beads/src/view/menu-signage.ts` | L67 | `../config/levels-data.js` | `../config/data-contract.js` |
| 10 | `games/beads/src/view/meta-menu.ts` | L17 | `../config/levels-data.js` | `../config/data-contract.js` |
| 11 | `games/beads/src/view/meta-types.ts` | L12 | `../config/levels-data.js` | `../config/data-contract.js` |

## 4. 文件白名单

### 允许新增
- `games/beads/src/config/data-contract.ts`
- `games/beads/cocos/assets/scripts/game/config/data-contract.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- 上表 11 份 `games/beads/src/**` 文件（**仅改该 1 行 import 路径**）
- 上表 11 份文件在 `games/beads/cocos/assets/scripts/game/` 下的对应镜像（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-b7-data-contract/tasks.md`
- `production/specs/beads-refactor-wave-b7-data-contract/checklist.md`

### 明确禁止修改
- `games/beads/src/config/levels-data.ts` / `palettes-data.ts` / `audioAssets.ts`
- `games/beads/src/config/data-facade.ts`
- `games/beads/src/game/beads-game.ts` / `board-tap-router.ts`
- `games/beads/package.json`（`K-045` / `K-224`）
- 任何 `.meta` / `.scene` / `.prefab` 文件（L1 / `K-255`）

## 5. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/config/data-contract.ts.meta` 须待 Cocos Creator 3.8.8 GUI 打开项目自动生成；**禁止手工伪造 `.meta`**，施工端与盲审收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 6. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run levels:check && pnpm run palettes:check && pnpm run check:arch && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/levels.test.ts tests/snapshot-shards.test.ts tests/meta-menu-wall.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标（逐条机械核验）：
- `generatedPayloadDirectImports.filter(e => e.typeOnly).length === 0`（从 **11 → 0**）；
- `generatedPayloadDirectImports.filter(e => !e.typeOnly).length === 3`（全部位于 `config/data-facade.ts`）；
- `cycles.length === 0`；
- `games/beads/src/config/data-contract.ts` 行数 `<= 150`；
- `pnpm run verify` 27/27 PASS。
