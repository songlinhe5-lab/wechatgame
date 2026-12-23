# Wave D3 · 解环器队列定长池零分配改造 Spec

- **Feature**: `beads-refactor-wave-d3-solver-fx-pool`
- **Task ID**: `WXG-T-1398`
- **Target**: `beads`
- **Task Type**: `perf`（单变量分配消除，行为逐帧等价）
- **Orchestration Mode**: `跨域编排子包`（Wave D · 并行 3 包之 D3）
- **Base Commit**: `4f4f909470d85495510142a4917c829d1b8b5c26`
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v2.0 §0 P5/P6、§2.4 R-1~R-5、§3）
  - `production/plans/beads-refactor-baseline.md`（§4、§8 D3）
  - 命中教训：`K-249`、`K-258`、`K-045`

## 1. Why

Wave B4a（`WXG-T-1378`）已将解环器表现队列抽出至 `games/beads/src/game/beads-game/solver-fx-queue.ts`，但 `SolverFxController.arm()`（L103–123）每次道具臂化仍新建 1 个 `SolverFxQueue` 对象 + 5 个定长数组（`cellRows`/`cellCols` 各 `SOLVER_MAX_CELLS`，`landRows`/`landCols`/`landSteps` 各 `SOLVER_MAX_CELLS * 2`）。本单将其改为构造期预分配定长池原地复用，消除道具点击帧对象与数组分配，行为逐帧等价。

## 2. What Changes

- `games/beads/src/game/beads-game/solver-fx-queue.ts`: 构造期预分配 `_slot: SolverFxQueue` 与 `_active = false` 标志；`arm()` 原地覆写并清残留尾槽，`reset()` / 结束 / 非 `playing` 作废仅置 `_active = false`。
- `games/beads/tests/solver-vfx.test.ts`: 补充连续 `arm()` 引用复用断言、满→短残留清零断言及 `arm([])` 不破坏既有态断言。

## 3. 接口、数据与数值契约

- **公开导出与签名零改动**：`SolverFxQueue`、`SolverFxHost`、`recordSolverLand`、`SolverFxController`（含 `current` / `active` / `reset` / `arm` / `step`）保持原样。
- **定长槽复用语义**：
  - 构造期一次性预分配 `private readonly _slot: SolverFxQueue`（5 数组长度分别锁定 `SOLVER_MAX_CELLS` 与 `SOLVER_MAX_CELLS * 2`，全部初始 `.fill(-1)`），并设 `private _active = false;`。
  - `get current(): SolverFxQueue | null { return this._active ? this._slot : null; }`
  - `get active(): boolean { return this._active; }`
  - `reset(): void { this._active = false; }`
  - `arm(cells, type)`：
    - `const n = cells.length < SOLVER_MAX_CELLS ? cells.length : SOLVER_MAX_CELLS;`
    - `if (n === 0) return;`（严禁改写 `_active` 或 `_slot`）；
    - 将上轮残留尾槽 `cellRows/cellCols[n .. slot.count - 1]` 置 `-1`；将上轮已写 `landRows/landCols/landSteps[0 .. slot.landCount - 1]` 置 `-1`；
    - 原地覆写 `cellRows/cellCols[0..n-1]` 与全部标量（`elapsedMs=0`、`totalMs=solverSequenceMs(n)`、`count=n`、`step=0`、`solved=0`、`landCount=0`、`kind = type === 'windowRestore' || type === 'randomRestore' ? type : undefined`）；
    - 置 `this._active = true;`。
    - **`arm()` 内严禁出现 `new Array` 或对象字面量分配**。
  - `step(dt)`：判 `!this._active` 早退，使用 `this._slot`；`paused` 冻结不作废；非 `playing` 作废或序列完成时仅置 `this._active = false`；完整保留 `while` 追帧、`solved === 0` 原文 `console.warn` 与 `isGridComplete()` 过关分流。
- **数值与色板真源**：复用既有 `SOLVER_HINT_MS`、`SOLVER_MAX_CELLS`、`SOLVER_STAGGER_MS`、`solverSequenceMs`（来源：`config/tuning/motion-solver.ts`），零新增魔法数字。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无（零新增 `.ts`、零新增 `.meta`）

### 允许修改
- `games/beads/src/game/beads-game/solver-fx-queue.ts`
- `games/beads/tests/solver-vfx.test.ts`
- `pnpm run framework:sync` 自动同步的 1 份 Cocos 镜像：
  - `games/beads/cocos/assets/scripts/game/game/beads-game/solver-fx-queue.ts`
- `production/specs/beads-refactor-wave-d3-solver-fx-pool/tasks.md`
- `production/specs/beads-refactor-wave-d3-solver-fx-pool/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `entities/grid.ts`、`snapshot-projection.ts`、`board-camera-controller.ts`（Wave D1 专属）
- ⛔ `systems/consume-order.ts`、`systems/placement.ts`、`board-interaction-coordinator.ts`（Wave D2 专属）
- ⛔ `game/beads-game.ts`、`powerup-coordinator.ts`、`feedback-fx.ts`、`tests/__fixtures__/**`（`ui-golden` 夹具）、`packages/framework/**`

## 5. Out of Scope（明确不做）

- ❌ 不改 `powerup-coordinator.ts` 或 `feedback-fx.ts`
- ❌ 不改 `SOLVER_MAX_CELLS` 等冻结常量
- ❌ 不改解环器时序、预警或视觉语义

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（零重分配复用）
- **WHEN** 连续多次调用 `ctrl.arm(...)` 并推进完成
- **THEN** 每次 `ctrl.current` 与其 5 个数组（`cellRows`/`cellCols`/`landRows`/`landCols`/`landSteps`）均与首次为**同一引用**（`toBe`），相 A 预警 / 相 B 逐颗归位 / `recordSolverLand` / 过关判定逐帧等价。

### Scenario: 边界 / 残留清零
- **WHEN** 先以满容量 `SOLVER_MAX_CELLS` 臂化并多次调用 `recordSolverLand`，再以短列表（如 2 颗）重新 `arm`，随后再调 `arm([])`
- **THEN** 短列表 `arm` 后 `cellRows/Cols[2..]` 与 `landRows/Cols/Steps[0..]` 全部归 `-1`，`landCount`/`step`/`solved`/`elapsedMs`/`kind` 复位；随后 `arm([])` 不破坏既有 `_active` 与 `_slot` 内容。

### Scenario: 异常 / 作废与回归
- **WHEN** 调用 `reset()` 或在 `step()` 时处于非 `playing` 相位，并运行 `solver-vfx`、`powerup-upgrade-and-flow-aura`、`ui-golden`、`pnpm run verify`
- **THEN** `current === null` 且 `active === false`；全部测试与门禁通过（`ui-golden` 15/15 零漂移、`verify` 零 FAIL）。
