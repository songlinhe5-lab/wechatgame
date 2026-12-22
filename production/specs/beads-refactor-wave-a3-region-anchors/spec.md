# Wave A3: 9 大巨石文件 `#region` 结构锚点与模块地图修正 Spec

- **Feature**: `beads-refactor-wave-a3-region-anchors`
- **Task ID**: `WXG-T-1371`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave A 并行包 A3，与 A1 `WXG-T-1369` / A2 `WXG-T-1370` 白名单完全不相交，可 3 会话并行施工）
- **Change Type**: `context-infra`（纯注释变更，零可执行代码/import/换行变化）
- **Base Commit**: `22979eee6427ab2f6c01f68ae00990c09b62c751`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md` v2.0（Context-First Isolation · `#region` 分区锚点）
  - `production/plans/beads-refactor-baseline.md` §1.2 / §4 / §8 A3 行（`WXG-T-1368` 基线）
  - `docs/architecture/control-manifest.md`（L1–L5、§15/§18 注释与禁用词约束）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-265`（push 前 fetch）

## 1. Why

`WXG-T-1368` 实证显示：`games/beads/src/` 当前 **0 处 `// #region` 锚点**，Top 巨石文件（`beads-game.ts` 103.6k tok、`play-page.ts` 69.3k tok、`beads-shell.ts` 62.4k tok 等）迫使 AI 在定位子域时反复整读或盲扫；同时 `beads-game.ts` L27–46 模块地图漏登记第 14 个协作类 `menu-projection.ts`。本单仅在 9 个巨石文件中补齐规范化 `// #region <kebab-id> <简述>` / `// #endregion` 锚点并修补该滞后注释，零运行时行为变化，让 `analyze-beads-arch.mjs --code-map` 立即具备语义行区间跳转价值。

## 2. What Changes

仅添加/成对闭合 `// #region <kebab-id> <简述>` 与 `// #endregion` 注释（以及 `beads-game.ts` 模块地图补 1 行 `menu-projection.ts`），**零代码/import/表达式/签名/空行外的语句移动**；9 个目标文件与最低 region 数要求如下：

| # | 目标文件（`games/beads/src/` 下） | 当前行 / 估算 tok | 最低 `#region` 数 | 建议分区方向（按文件真实语义块成对包裹） |
|---:|---|---|---:|---|
| 1 | `game/beads-game.ts` | 7,145 / 103,571 | ≥8 | types-constants、fields、constructor-boot、subscribe-lifecycle、state-machine、board-tray-actions、powerups-solver-fx、progress-audio-api（＋模块地图 L27–46 补 `menu-projection.ts`） |
| 2 | `view/play-page.ts` | 4,569 / 69,284 | ≥8 | constants-layout、iron-sweep-scratch、nav-zoom-controls、hud、flying-beads、grid、tray、combo-powerup-vfx |
| 3 | `game/beads-shell.ts` | 4,280 / 62,365 | ≥5 | types-fields、init-lifecycle、meta-action-dispatch、progressive-cloud-sync、replay-shop-daily |
| 4 | `game/beads-game/feedback-fx.ts` | 2,352 / 29,181 | ≥4 | types-constants、state-pools、step-triggers、write-snapshot |
| 5 | `game/meta-state.ts` | 1,919 / 22,084 | ≥7 | types-constants、stamina-wallet、levels-progress、skins-mats、stamps-daily-prep、shop-cat-fsm、persistence-sync |
| 6 | `view/view-model.ts` | 1,589 / 20,804 | ≥6 | types-helpers、pause-panel、buy-confirm-sprint、fail-panel、clear-panel-confetti、finish-screen |
| 7 | `game/state.ts` | 1,314 / 16,557 | ≥5 | play-shard、panel-shard、menu-shard、debug-shard、fx-shard（注：当前 0 条分隔注释） |
| 8 | `view/bead-render.ts` | 1,470 / 23,181 | ≥4 | types-cache、geometry-layout、bead-drawing、outline-vfx-overlays |
| 9 | `game/cloud-sync.ts` | 1,545 / 16,071 | ≥4 | types-constants、merge-helpers、quota-circuit-breaker、sync-reset-api |

合计最低 **≥51** 个成对 `#region`。同时通过 `pnpm run framework:sync` 自动同步这 9 个文件的 Cocos 镜像（0 新增 `.meta`）。

## 3. 接口、数据与数值契约

- **锚点语法契约**（与 `tools/scripts/analyze-beads-arch.mjs:124-137` 解析正则精确对齐）：
  - 开始行：`// #region <kebab-id> <简述>`（如 `// #region draw-grid 棋盘网格绘制`）
  - 结束行：`// #endregion`（或 `// #endregion <kebab-id>`）
  - **禁止嵌套错位或未闭合**：每个 `#region` 必须成对闭合且 `startLine < endLine <= lines`。
- **`beads-game.ts` 模块地图修正**（L27–46）：
  - 补登记 `menu-projection.ts`（例如 `- \`menu-projection.ts\`         菜单快照投影（只读投影，无状态）。`），核对 `games/beads/src/game/beads-game/` 实际为 14 个协作文件。
- **注释卫生红线（`control-manifest.md` §15 / §18）**：
  - ⛔ 注释中禁止出现 `[...x]`、`[].concat(` 或裸 `TODO` / `FIXME` / `HACK` 等触发静态扫描或检查器的字样。
- **纯注释等价契约**：
  - 9 个文件逐一去除 `// ...` 单行注释（以及 `beads-game.ts` 头注里新增的 `menu-projection.ts` 1 行）与纯空行后，必须与 `HEAD`（`22979eee6`）**逐字节完全相等**。
  - **特别警示**：`tests/snapshot-shards.test.ts` 与 `tests/game-view-decoupling.test.ts` 会按文本解析源码结构，严禁改动任何函数签名行、花括号位置或 `import` 行。
- **数值与色板真源**：不涉及（零逻辑、零数值、零色板变动）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- 无

### 允许修改
- `games/beads/src/game/beads-game.ts`（仅 `// #region` / `// #endregion` + L27–46 模块地图补 `menu-projection.ts`）
- `games/beads/src/view/play-page.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/game/beads-shell.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/game/beads-game/feedback-fx.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/game/meta-state.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/view/view-model.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/game/state.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/view/bead-render.ts`（仅 `// #region` / `// #endregion`）
- `games/beads/src/game/cloud-sync.ts`（仅 `// #region` / `// #endregion`）
- 上述 9 个文件在 `games/beads/cocos/assets/scripts/game/**` 下的对应镜像（**仅允许**由 `pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-a3-region-anchors/tasks.md`
- `production/specs/beads-refactor-wave-a3-region-anchors/checklist.md`

### 明确禁止触碰
- ⛔ 任何其他 `games/beads/src/**`（含 A2 涉及的 `audio-voices.ts` / `levels.ts` / `difficulty.ts` / `palette.ts` / `index.ts` / `data-facade.ts`）
- ⛔ A1 涉及的 `package.json`、`.ignore`、`.cursorignore`、`.vscode/settings.json`、`.gitignore`、`tools/scripts/**`
- ⛔ `games/beads/tests/**`、`packages/framework/**`、`games/beads/package.json`（并发脏件，`K-045`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）

## 5. Out of Scope（明确不做）

- ❌ 不拆分任何文件、不抽函数、不移动代码行（归 Wave B / C）
- ❌ 不修改 `beads-game.ts:64` 超长 `tuning.js` import 或 `control-map.ts::hitUi` 漂移（归 Wave B）
- ❌ 不修改 `feedback-fx.ts` / `SolverFxQueue` 分配或逻辑（归 Wave B/D）
- ❌ 不生成或提交 `ctx/code-map.local.md`（归 A1 `WXG-T-1369`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（9 文件锚点全覆盖）
- **WHEN** 运行 `node tools/scripts/analyze-beads-arch.mjs --json` 并读取 `codeMapEntries`
- **THEN** 9 个目标文件全部满足 `regions.length >= 下表阈值`、每条 region `startLine < endLine <= entry.lines`、总 `#region` 数 **≥50**（且所有锚点闭合无悬空）。

### Scenario: 边界 / 纯注释字节级等价
- **WHEN** 用 Node 校验脚本剥离 9 个文件的 `// ...` 单行注释（以及 `beads-game.ts` 头注新增的 `menu-projection.ts` 描述行）与纯空行并与 `HEAD`（`22979eee6`）比较
- **THEN** 9/9 文件**逐字节完全相等**；`beads-game.ts` 模块地图包含 `menu-projection.ts`。

### Scenario: 源码正则测试与镜像同步零回退
- **WHEN** 运行 `pnpm run framework:sync:check` 与 `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/game-view-decoupling.test.ts tests/ui-golden.test.ts` 与 `pnpm run verify`
- **THEN** 全部通过，`ui-golden` 15/15 零漂移，零新增 `.meta`。

### Scenario: 异常 / 注释卫生防范
- **WHEN** 检索 `git diff` 新增行
- **THEN** 无 `[...`、`[].concat(`、裸 `TODO`/`FIXME`/`HACK`；无任何可执行语句增删改。
