# Wave B2a: `board-tap-router.ts::tryDirectFill` 点击热路径零分配 Spec

- **Feature**: `beads-refactor-wave-b2a-board-tap-alloc`
- **Task ID**: `WXG-T-1373`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave B Batch 1 并行包 B2a，与 B1/B3/B5/B6 白名单完全不相交，可 5 会话并行施工）
- **Change Type**: `perf`（仅点击热路径分配消除，**不改 `BoardTapRouterHost` 契约**、不改 `beads-game.ts`）
- **Base Commit**: `2cc1591f8e4d9e1bd1728442250d686d432ad17b`
- **Authoritative Sources**:
  - `production/plans/beads-refactor-baseline.md` §4 / §8 B2a 行
  - `docs/architecture/control-manifest.md`（热路径零分配纪律）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-265`（push 前 fetch）

## 1. Why

`WXG-T-1368` 基线实证：`games/beads/src/game/beads-game/board-tap-router.ts::tryDirectFill` 在每次盘内直填点击时存在 **3 处临时数组/闭包/对象分配**（`L252 anchor.order.filter(...)`、`L267 [{ row, col }]`、`L330 consumption.slice(used)`）。本单通过类级预分配复用缓冲消除这 3 处分配，保持玩法语义与 Host 契约 100% 不变（`this._host.boardSelected` 直写收敛留待 Wave B Batch 2 `B2b`）。

## 2. What Changes

- `games/beads/src/game/beads-game/board-tap-router.ts`：
  - 新增 4 个类级私有复用槽：
    - `private readonly _aliveBuf: { row: number; col: number }[] = [];`
    - `private readonly _targetsBuf: { row: number; col: number }[] = [];`
    - `private readonly _headTarget = { row: 0, col: 0 };`
    - `private readonly _remainOrderBuf: { row: number; col: number }[] = [];`
    - `private readonly _nextAnchor: BoardAnchor = { row: 0, col: 0, anchorRow: 0, anchorCol: 0, color: 0, order: this._remainOrderBuf };`
  - 改写 `tryDirectFill` 3 处分配点（逻辑顺序、守恒核验、事件派发与 `onDirectFillCompleted` 逐字不变）：
    1. `L252` `anchor.order.filter(...)` → 清空 `_aliveBuf.length = 0`，手写 `for` 存活复核并 `push` 原坐标对象（零闭包、零新数组）。
    2. `L267-269` `const targets = [{ row, col }]` → 更新 `_headTarget.row = row; _headTarget.col = col;`，清空 `_targetsBuf.length = 0; _targetsBuf.push(_headTarget);`，再循环追加 `planGroupFill(...)` 返回项（⛔ 不修改 `systems/placement.ts`）。
    3. `L324-331` `order: consumption.slice(used)` → 先保留局部变量 `ar/ac/color = anchor.color`，再清空 `_remainOrderBuf.length = 0` 并依次 `push` `alive[used..alive.length - 1]`，原地写回 `_nextAnchor` 字段并赋值 `this._host.boardSelected = this._nextAnchor;`。
  - **别名安全说明**：当连续两次部分直填时，`anchor` 参数即 `_nextAnchor`（`anchor.order === _remainOrderBuf`），而 `alive` 已先独立拷贝进 `_aliveBuf`，故写回 `_remainOrderBuf` 时**零读写冲突**。
- 新增 `games/beads/tests/board-tap-router.test.ts`：
  - 覆盖完整直填清锚（单格与多格 BFS 连续直填，校验消费序、落格、`boardSelected === null`、`armSmartSelect`）；
  - 覆盖部分直填留锚与连续第二次部分直填（校验 `anchorRow/Col` 不变、头珠前移、复用缓冲无别名污染、`order` 数组引用复用）；
  - 覆盖边界/异常（空 `order` / 全部失活清锚返 `null`、错色空格不消费返 `null`）与源码静态断言（`tryDirectFill` 函数体内不含 `.filter(` / `.slice(`）。
- 通过 `pnpm run framework:sync` 自动同步 Cocos 镜像（零新 `.meta`）。

## 3. 接口、数据与数值契约

- **公开接口零变化**：`BoardAnchor`、`BoardTapRouterHost`、`BoardTapRouter` 构造签名与方法签名 100% 保持原样。
- **不变量**：
  - `_aliveBuf` 与 `_remainOrderBuf` 必须为**两个独立数组实例**（严禁混用导致部分直填二次点击覆盖自身输入）；
  - `tryDirectFill` 返回 `true` / `false` / `null` 语义与 `Base Commit` 逐枝一致。
- **数值与色板真源**：不涉及。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/board-tap-router.test.ts`

### 允许修改
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-tap-router.ts`（仅由 `pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-b2a-board-tap-alloc/tasks.md`
- `production/specs/beads-refactor-wave-b2a-board-tap-alloc/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/game/beads-game.ts`（归 B6 / Batch 2 `B2b`）
- ⛔ `games/beads/src/systems/placement.ts`（`planGroupFill` 签名与实现不动）
- ⛔ `BoardTapRouterHost` 接口字段与签名（`boardSelected` 直写收口归 Batch 2 `B2b`）
- ⛔ `games/beads/package.json`（并发脏件，`K-045` / `K-224`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）

## 5. Out of Scope（明确不做）

- ❌ 不收敛 `this._host.boardSelected = ...` 直写为具名写口（归 Batch 2 `B2b`）
- ❌ 不改造 `planGroupFill` 内部分配（不在本单白名单）
- ❌ 不修改任何 `beads-game.ts` 或视图代码

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（完整与连续部分直填）
- **WHEN** 分别执行单格/多格完整直填与连续两次部分直填
- **THEN** 落格与消费序和重构前一致；完整直填清锚并调用 `armSmartSelect`；连续部分直填 `anchorRow/Col` 恒定、头珠前移、无坐标丢失或重复消费，且两次留锚的 `boardSelected.order` 为同一数组引用。

### Scenario: 边界 / 空状态 / 异常
- **WHEN** `anchor.order` 全失活、或目标为错色空格、或 `boardSelected === null`
- **THEN** 全失活清锚并返 `null`；错色空格不调用 `markConsumed()` 并返 `null`；无锚直返 `null`。

### Scenario: 静态门禁与基准回归
- **WHEN** 运行 `pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts tests/tray-batch-fill.test.ts tests/ui-golden.test.ts` 与 `pnpm run bench:beads:ux03 -- --json` 与 `pnpm run verify`
- **THEN** 全部通过，`ui-golden` 15/15 零漂移，`tryDirectFill` 内零 `.filter(` / `.slice(`。
