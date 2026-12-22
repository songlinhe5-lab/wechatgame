# 交接规格：Wave B4a · 抽出 `SolverFxQueue` 解环器表现队列

- **关联任务单**：`WXG-T-1378`
- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`（`develop` == `origin/develop`，Wave B Batch 1 全 5/5 闭合）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)

> **⚠️ 串行依赖警告（必读）**：本包与 **`B2b`（`WXG-T-1377`）** 共同修改 `games/beads/src/game/beads-game.ts`。**必须等待 `B2b` 合并后再开工**（或在独立 git worktree 施工后按序合并），**严禁与 `B2b` 在同一 worktree 并发编辑 `beads-game.ts`**。与 `B7`（`WXG-T-1379`）零重叠。

## 1. 目标与背景

`beads-game.ts` 中 G2′ 解环器序列相关逻辑散落在 4 处：`interface SolverFxQueue`（L265–290）、字段 `_solverFx`（L518）、起播 `_armSolverFx`（L6957–6989）与逐帧推进 `_stepSolverFx`（L6991–7030），并分散在 7 处调用点。本包将其抽出为独立单向协作模块 `games/beads/src/game/beads-game/solver-fx-queue.ts`，缩减巨石职责并在 `beads-game.ts` 模块地图（L45）登记，逐帧时序、警告与过关判据 100% 等价保持。

## 2. Out of Scope（严禁越界）

1. **禁止在本包把 `arm()` 内的定长数组改为固定复用池**——`new Array<number>(SOLVER_MAX_CELLS).fill(-1)` 与 `SOLVER_MAX_CELLS * 2` 分配**必须原样保留**；固定池性能优化归 **Wave D `D3`**，本包严守 `pure-refactor` 红线。
2. **禁止修改 `games/beads/src/game/beads-game/snapshot-projection.ts`**（其已通过结构化 `SolverFxView` 解耦，无需修改）。
3. **禁止修改 `_solveMisplaced` 归位/交换算法语义**，亦不得触碰 `BoardTapRouter`（归 `B2b`）。

## 3. 精确契约设计

### 3.1 新增 `games/beads/src/game/beads-game/solver-fx-queue.ts`（目标 `<= 200` 行）

依赖方向：**仅允许 `import` `../state.js` 与 `../../config/tuning.js`**，**严禁 `import` `beads-game.ts`**（确保 `cycles.length === 0`）。

- `export interface SolverFxQueue`：自 `beads-game.ts:271-290` 原样迁出（字段含 `elapsedMs`、`totalMs`、`count`、`step`、`solved`、`cellRows`、`cellCols`、`landCount`、`landRows`、`landCols`、`landSteps`、`kind?: 'windowRestore' | 'randomRestore'`；结构兼容 `snapshot-projection.ts::SolverFxView`）。
- `export interface SolverFxHost`：
  ```ts
  export interface SolverFxHost {
    readonly phase: BeadsPhase;
    readonly mode: GameMode;
    solveMisplaced(row: number, col: number, fx: SolverFxQueue, step: number): boolean;
    isGridComplete(): boolean;
    completeStage(): void;
    transitionToClear(): void;
  }
  ```
- `export function recordSolverLand(fx: SolverFxQueue, step: number, row: number, col: number): void`：供 `_noteSolverLand` 在 `fx !== null` 时写入 `landRows/landCols/landSteps/landCount`（越界静默丢弃，与原 L3604–3609 完全一致）。
- `export class SolverFxController`：
  - `private _queue: SolverFxQueue | null = null;`
  - `constructor(private readonly _host: SolverFxHost)`
  - `get current(): SolverFxQueue | null`
  - `get active(): boolean`（返回 `this._queue !== null`）
  - `reset(): void`（置 `this._queue = null`）
  - `arm(cells: readonly { row: number; col: number }[], type?: PowerupType): void`（原 `_armSolverFx` L6962–6989 逐行等价搬移，**保留现有 `new Array(...).fill(-1)` 分配**）
  - `step(dt: number): void`（原 `_stepSolverFx` L7000–7030 逐行等价搬移：`paused` 冻结不作废、非 `playing` 作废、`while` 追帧、`console.warn(\`[beads] S6 解环器点名 ${fx.count} 格、实际归位 0 格\`)`、`isGridComplete()` 分支 `sprint → completeStage()` / 否则 `transitionToClear()`）。

### 3.2 修改 `games/beads/src/game/beads-game.ts`

1. 模块地图注释（L27–46）：新增登记 `solver-fx-queue.ts`，并从 L45「留在本类」移除 `解环器表现（_armSolverFx / _stepSolverFx）`。
2. `import { SolverFxController, recordSolverLand, type SolverFxQueue } from './beads-game/solver-fx-queue.js';`；若 `SOLVER_HINT_MS` / `SOLVER_MAX_CELLS` / `SOLVER_STAGGER_MS` / `solverSequenceMs` 在 `beads-game.ts` 内再无其他引用，清理对应未用 import。
3. 删除原 L265–290 本地 `interface SolverFxQueue` 与 L6957–7030 `_armSolverFx` / `_stepSolverFx`。
4. L518 改为 `private readonly _solverFx: SolverFxController;` 并在构造函数中一次性以 `const self = this;` 创建 `SolverFxHost` 装配（零每帧分配）。
5. 精确替换调用点：
   - L1131：`get solverFx() { return self._solverFx.current; },`
   - L2165：`this._solverFx.step(dt);`
   - L2176：`this._fx.stepPresentation(dt, this._solverFx.active);`
   - L3309：`if (!outcome.trayPlan) this._solverFx.arm(outcome.affectedCells, outcome.type);`
   - L3324：`this._solverFx.arm(bonusCells, 'trayRestore');`
   - L3536 / L3595：`_solveMisplaced` 与 `_noteSolverLand` 保持 `fx: SolverFxQueue | null` 签名（`_noteSolverLand` 在 `fx` 非空时调用 `recordSolverLand(fx, step, row, col)`）。
   - L4898：`this._solverFx.reset();`

### 3.3 追加 `games/beads/tests/solver-vfx.test.ts`

**禁止删改或削弱既有断言**；新增 `SolverFxController` 独立单测覆盖：`arm` 空列表早退、`kind` 仅透传 `'windowRestore' | 'randomRestore'`、`paused` 冻结不作废、非 `playing` 作废、大 `dt` `while` 追帧、`solved === 0` 触发 `console.warn`、过关触发 `sprint → completeStage` 与 `normal → transitionToClear`、`reset()` 清空队列，以及 `recordSolverLand` 越界静默丢弃。

## 4. 文件白名单

### 允许新增
- `games/beads/src/game/beads-game/solver-fx-queue.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/solver-fx-queue.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（`pnpm run framework:sync` 自动同步）
- `games/beads/tests/solver-vfx.test.ts`
- `production/specs/beads-refactor-wave-b4a-solver-fx-queue/tasks.md`
- `production/specs/beads-refactor-wave-b4a-solver-fx-queue/checklist.md`

### 明确禁止修改
- `games/beads/package.json`（`K-045` / `K-224`）
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/board-tap-router.ts`（归 `B2b`）
- 任何 `.meta` / `.scene` / `.prefab` 文件（L1 / `K-255`）

## 5. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/solver-fx-queue.ts.meta` 须待 Cocos Creator 3.8.8 GUI 打开项目自动生成；**禁止手工伪造 `.meta`**，施工端与盲审收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 6. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts tests/snapshot-shards.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：
- `games/beads/src/game/beads-game/solver-fx-queue.ts` 行数 `<= 200`；
- `analyze-beads-arch.mjs --json` 报告 `cycles.length === 0`；
- 定向单测全绿、`ui-golden.test.ts` 零漂移、`pnpm run verify` 27/27 PASS。
