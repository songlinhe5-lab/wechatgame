# 交接规格：Wave C6 · `feedback-fx.ts` 剥离飞行与批量落座池 `flight-pool.ts`

- **关联任务单**：`WXG-T-1385`
- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`（`develop` == `origin/develop`，Wave C Batch 1 全 3/3 包已闭环）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `C4`（`WXG-T-1383`）及 `C5`（`WXG-T-1384`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/game/beads-game/feedback-fx.ts`（现 2,366L / ~43.8k tok）承载飞行槽池、组落座、托盘进珠、落子批音阶状态、连击、光带与道具特效。本包剥离**飞行与批量落座池**域（`_flights`、`_groupLandFx`、`_trayLandFx`、落子批音阶状态、`#region flight-and-batches` L1096–1353、`stepLandings`、`_stepFlights` 与对应 `SnapshotFx` 写出段）至 `games/beads/src/game/beads-game/feedback-fx/flight-pool.ts`（目标 `<= 550` 行 / ~10k tok），将飞行/落座特效编辑工作集从 ~43.8k tok 降至 ~10k tok（-77%）。

**Out of Scope**：不拆 `combo` / `wave` / `cue` / `impact` / `powerupFx`（一单仅剥 1 域）。

## 2. 关键白盒兼容与防坑（必读）

1. **严守 `R-1-child-to-host` 零反引与零环**：`feedback-fx/flight-pool.ts` **严禁 `import` `../feedback-fx.js` 或 `../../beads-game.js`**。
2. **保留既有白盒单测探针（零改测试文件！）**：`tests/flow-audit-regressions.test.ts:411-412, 564-565` 直读 `(fx as any)._flights` → `FeedbackFx` 须保留只读兼容 getter：
   ```ts
   get _flights(): readonly FlightSlot[] { return this._flightPool.slots; }
   ```
3. **守住两大静态门**：
   - `tests/snapshot-shards.test.ts:89` 校验 `['game/beads-game/feedback-fx.ts', 'writeSnapshot']` 只写 `SnapshotFx` 片 → `FeedbackFx.writeSnapshot(s: SnapshotFx)` 留在 `feedback-fx.ts` 并委派 `this._flightPool.writeSnapshot(s)`（仅接 `SnapshotFx`）；
   - `tests/game-view-decoupling.test.ts:142` 校验 `feedback-fx.ts` 保留 `systems/combo-vfx.ts` 运行时边 → 本包不拆 combo，天然保持绿灯。
4. **热路径零分配**：`FlightSlot` 定长池（`FLIGHT_POOL_MAX`）在 `FlightPool` 构造期一次预分配，`stepLandings` / `stepFlights` / `writeSnapshot` 零每帧新增分配。

## 3. 精确契约设计

### 3.1 新增 `games/beads/src/game/beads-game/feedback-fx/flight-pool.ts`（目标 `<= 550` 行）

- 导出 `FlightSlot`、`GroupLandFx`、`TrayLandFx`、`FlightPoolHost`（最小单向宿主接口：只读 `phase`、`reduceMotion`、`pulseClock`、`fillPopMs`；回调：`fireFlightBeatAt`、`registerFlightImpact`、`fireTrayLandBeat`、`fireGroupLandBeat` 等与原逻辑逐行一致的最小回调面）。
- 导出 `class FlightPool`：封装 10 个私有字段（`_flights`、`_groupLandFx`、`_trayLandFx`、`_placeScaleBase`、`_placeBatchAtMs`、`_activeBatchId`、`_batchOpenForGroup`、`_batchOpenForFlight`、`_curFlightBatchId`、`_curFlightBatchBase`），提供：
  - 读：`slots`、`groupLanding`、`activeBatchId`、`placeScaleBase`、`hasPlacementFlights`、`hasFlyingFlights`、`samplePentatonicRateAt(i)`
  - 写/推进：`pushTrayLand`、`beginPlaceBatch`、`pushGroupLand`、`pushBoardToTray`、`pushTrayToBoard`、`pushBoardToBoard`、`shiftTrayFlightTargets`、`stepLandings(dt)`、`stepFlights(dt)`、`clearOnNonPlaying()`、`resetForLevel()`、`writeSnapshot(s: SnapshotFx)`

### 3.2 修改 `games/beads/src/game/beads-game/feedback-fx.ts`

- 构造期一次性装配 `private readonly _flightPool: FlightPool;`。
- 保留 `get _flights(): readonly FlightSlot[] { return this._flightPool.slots; }` 白盒兼容探针，并将对应公开方法、`resetForLevel`、`stepLandings`、`stepPresentation` 内飞行步进与 `writeSnapshot` 飞行/落座段委派 `this._flightPool.*`。
- 清理迁出的 10 个私有字段与旧实现。

## 4. 文件白名单

### 允许新增
- `games/beads/src/game/beads-game/feedback-fx/flight-pool.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/flight-pool.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c6-feedback-fx-flight/tasks.md`
- `production/specs/beads-refactor-wave-c6-feedback-fx-flight/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `games/beads/src/game/beads-shell.ts`（归 `C4`）、`games/beads/src/game/beads-game.ts`（归 `C5`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有 7 份未跟踪 `.meta`（`K-045`）

## 5. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.meta`、`feedback-fx/flight-pool.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 6. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/flow-audit-regressions.test.ts tests/group-land-fx.test.ts tests/game-view-decoupling.test.ts tests/scene-vfx.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、`flight-pool.ts <= 550` 行、定向 6 套件全绿、`pnpm run verify` 27/27 PASS。
