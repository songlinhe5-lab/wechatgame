# Wave B5: `game/state.ts` 按五分片拆分瘦身 Spec

- **Feature**: `beads-refactor-wave-b5-state-shards`
- **Task ID**: `WXG-T-1375`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave B Batch 1 并行包 B5，与 B1/B2a/B3/B6 白名单完全不相交，可 5 会话并行施工）
- **Change Type**: `pure-refactor`（运行时扁平对象形状与导出全集 100% 等价）
- **Base Commit**: `2cc1591f8e4d9e1bd1728442250d686d432ad17b`
- **Authoritative Sources**:
  - `production/plans/beads-refactor-baseline.md` §1.2 / §8 B5 行
  - `games/beads/src/game/snapshot-shards.ts`（五分片唯一清单）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-255`（禁手造 `.meta`）、`K-265`（push 前 fetch）

## 1. Why

`games/beads/src/game/state.ts` 当前 **1,334 行 / 16,557 tok**（fan-in 27、与 `beads-game.ts` 高频共变），单改任一域字段均需整读巨石。本单按 `snapshot-shards.ts` 的既有五分片边界拆出 `game/state/{play,panel,menu,debug,fx}.ts`，`state.ts` 瘦身为聚合入口（≤200 行 / ≤3,500 tok），运行时扁平对象形状逐键不变。

## 2. What Changes

- 新增 5 个子分片文件（字段归属严格对齐 `snapshot-shards.ts` 五清单，每片含 `*SnapshotFields` 接口 + `create*Shard` 工厂；目标每片 **≤3,500 tok**）：
  1. `games/beads/src/game/state/play.ts`（`PlaySnapshotFields` + `createPlayShard(tuning)`）
  2. `games/beads/src/game/state/panel.ts`（`PanelSnapshotFields` + `createPanelShard()`）
  3. `games/beads/src/game/state/menu.ts`（`MenuSnapshotFields` + `createMenuShard()`）
  4. `games/beads/src/game/state/debug.ts`（`DebugSnapshotFields` + `createDebugShard()`）
  5. `games/beads/src/game/state/fx.ts`（`FxSnapshotFields` + `createFxShard()`）
- 瘦身 `games/beads/src/game/state.ts`（目标 ≤200 行 / ≤3,500 tok）：
  - 保留 `BeadsPhase`、`GameMode`、`PHASE_TRANSITIONS`、`SnapshotCell`、`SnapshotSlot`、`createSnapshot(tuning)`（仍展开五片合并为同形扁平对象）、`bannerFor(...)`；
  - `export interface BeadsSnapshot extends PlaySnapshotFields, PanelSnapshotFields, MenuSnapshotFields, DebugSnapshotFields, FxSnapshotFields {}`；
  - 额外 `export type { PlaySnapshotFields, PanelSnapshotFields, MenuSnapshotFields, DebugSnapshotFields, FxSnapshotFields }` 供后续薄消费使用。
- **⚠️ 必守防坑 1（静态白名单同步）**：`games/beads/tests/bead-style-settings.test.ts:907` 的 `ALLOWED_SRC_FILES` 限制了允许出现 `beadStyle`/`beadSize` 的文件；迁移 `menu` 分片后，**仅允许**在 `ALLOWED_SRC_FILES` 数组新增一行 `'game/state/menu.ts'`（严禁修改或削弱该文件任何断言）。
- **⚠️ 必守防坑 2（零环 & L3/L4/无裸 hex）**：子片之间禁止互引；子片若需引用 `BeadsPhase`/`GameMode`/`SnapshotCell`/`SnapshotSlot` 必须走 `import type`（保证 runtime `cycles === 0`）；五片零裸 hex、零 `import 'cc'`、零 `Math.random()`（满足 `vfx-theme-and-tray-skins.test.ts:1542,1571`）。
- 通过 `pnpm run framework:sync` 自动同步 `state.ts` 及 5 个新建子片镜像（5 个新 `.meta` 留 `[R]`，严禁手造，L1 / `K-255`）。

## 3. 接口、数据与数值契约

- **公开导出兼容性**：`game/state.ts` 既有导出（`BeadsPhase`、`GameMode`、`PHASE_TRANSITIONS`、`SnapshotCell`、`SnapshotSlot`、`BeadsSnapshot`、`createSnapshot`、`bannerFor`）100% 保持原名、原型与运行值。
- **分片同构契约**：`Object.keys(createSnapshot(DEFAULT_TUNING))` 与 `snapshot-shards.ts` 五张清单 100% 互为镜像（由 `tests/snapshot-shards.test.ts` 机械校验）。
- **L1 边界**：5 个新文件 `games/beads/cocos/assets/scripts/game/game/state/{play,panel,menu,debug,fx}.ts.meta` 标 `[R]` 留待 Cocos Creator 3.8.8 GUI 生成（`K-255`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/state/play.ts`
- `games/beads/src/game/state/panel.ts`
- `games/beads/src/game/state/menu.ts`
- `games/beads/src/game/state/debug.ts`
- `games/beads/src/game/state/fx.ts`
- 上述 5 文件经 `pnpm run framework:sync` 自动生成的 `games/beads/cocos/assets/scripts/game/game/state/{play,panel,menu,debug,fx}.ts`

### 允许修改
- `games/beads/src/game/state.ts`
- `games/beads/cocos/assets/scripts/game/game/state.ts`（由 `pnpm run framework:sync` 自动同步）
- `games/beads/tests/bead-style-settings.test.ts`（**仅允许**在 `ALLOWED_SRC_FILES` 新增 `'game/state/menu.ts'`）
- `production/specs/beads-refactor-wave-b5-state-shards/tasks.md`
- `production/specs/beads-refactor-wave-b5-state-shards/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/game/snapshot-shards.ts`、`snapshot-projection.ts`、`beads-game.ts`
- ⛔ `games/beads/tests/snapshot-shards.test.ts`、`games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- ⛔ `games/beads/package.json`（并发脏件，`K-045` / `K-224`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，`K-255`）

## 5. Out of Scope（明确不做）

- ❌ 不迁移 `game/state.ts:40` 的 `type-only` 生成载荷引用（归 Batch 2 `B7`；可原样落入 `play.ts` 或 `state.ts`）
- ❌ 不改 `createSnapshot` 扁平对象运行形状或字段默认值
- ❌ 不改 `snapshot-shards.ts` 五清单或投影写入逻辑

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（分片瘦身且零环）
- **WHEN** 运行 `node tools/scripts/analyze-beads-arch.mjs --json`
- **THEN** `cycles.length === 0`；`game/state.ts` 与 `game/state/{play,panel,menu,debug,fx}.ts` 每件 `estTokens <= 3500`（注：若 `play.ts` 因字段注释略超，须控制在 `<= 5500` 并在 checklist 说明，不得留巨石）。

### Scenario: 契约同构与静态测试全绿
- **WHEN** 运行 `pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/bead-style-settings.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/ui-golden.test.ts`
- **THEN** 全部通过，`snapshot-shards` 五片键集 100% 同构，`ui-golden` 15/15 零漂移。

### Scenario: 异常 / 回归防线
- **WHEN** 检查 `git diff --name-only` 与 `pnpm run verify`
- **THEN** `bead-style-settings.test.ts` 仅新增 `'game/state/menu.ts'` 一行，无 `.meta` 变动，`verify` 全量通过。
