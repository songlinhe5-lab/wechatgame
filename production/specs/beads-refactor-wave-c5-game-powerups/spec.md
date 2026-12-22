# 交接规格：Wave C5 · `beads-game.ts` 剥离道具协调器 `powerup-coordinator.ts`

- **关联任务单**：`WXG-T-1384`
- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`（`develop` == `origin/develop`，Wave C Batch 1 全 3/3 包已闭环）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `C4`（`WXG-T-1383`）及 `C6`（`WXG-T-1385`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/game/beads-game.ts`（现 7,084L / ~147k tok）中的 `#region powerups-solver`（L2940–3589）聚集了约 630 行道具库存优先/购买确认/激励视频/定格沙漏/扫豆刷同帧执行/解环器落位协调逻辑。本包将其抽出至 `games/beads/src/game/beads-game/powerup-coordinator.ts`（目标 `<= 700` 行 / ~15k tok），同步更新 `beads-game.ts` 模块地图（L27–46），将修改道具逻辑的上下文工作集从 ~147k tok 压降至 ~15k tok（-90%）。

**Out of Scope**：不拆 `_openFailModal` / `_setFailConfirming`（L3227–3236 属失败弹窗，留在 `beads-game.ts`）；不改 `SolverFxController` / `FeedbackFx` / `BoardTapRouter` / `systems/powerups.ts`；不改 RNG 消费序与事件/埋点载荷形状。

## 2. 关键白盒兼容与防坑（必读）

1. **严守 `R-1-child-to-host` 零反引与零环**：`powerup-coordinator.ts` **严禁 `import` `../beads-game.js`**。
2. **保留既有白盒单测探针（零改测试文件！）**：
   - `tests/powerup-inventory-and-hourglass.test.ts:97, 715` 直调 `priv(h)._powerupInputs()` → `BeadsGame` 须保留 1 行私有转发：`private _powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs { return this._powerupCoord.buildInputs(levelOverride, type); }`；
   - `tests/powerup-upgrade-and-flow-aura.test.ts:86` 读 `priv(h)._powerups` 与 `priv(h)._solverFx.current` → `BeadsGame` 保持持有 `_powerups` 与 `_solverFx`，经 `PowerupCoordinatorHost` 只读暴露。
3. **勿夹带非道具方法**：`_openFailModal` 与 `_setFailConfirming`（L3227–3236）保留在 `beads-game.ts`。

## 3. 精确契约设计

### 3.1 新增 `games/beads/src/game/beads-game/powerup-coordinator.ts`（目标 `<= 700` 行）

- 导出 `PowerupCoordinatorHost`（最小单向宿主接口）：
  - 只读：`mode`、`phase`、`replaySandbox`、`grid`、`tray`、`boardSelected`、`powerups`、`powerupLevels`、`levels`、`levelIndex`、`services`、`reduceMotion`、`fx`、`conservation`、`pendingBuy`、`watchingAd`、`freezeRemainingSec`、`castFreezeCountThisLevel`、`onConsumePowerupInventory`、`onPowerupFreeSpent`、`onPowerupPurchase`、`onHourglassPurchase`
  - 写口/回调：`setPendingBuy`、`openBuyConfirmModal`、`resetBuyConfirmModal`、`setClockArmed`、`setFreezeState`、`armCastFreeze`、`startPowerupAd`、`cancelSmartSelect`、`showHint`、`clearHint`、`emit`、`reportPowerupCommand`、`armSolverFx`、`completeStage`、`transitionToClear`
- 导出 `class PowerupCoordinator`：完整等价迁入：
  - `usePowerup(type, levelOverride?)`、`useHourglass()`、`requestHourglassFromHud()`
  - `activateHourglass(level, source)`、`buyConfirmAdUsable()`、`setPowerupFreeDepleted(flags)`
  - `confirmPowerupBuy()`、`cancelPowerupBuy()`、`watchPowerupAd()`、`powerupAdPlacement(type)`
  - `applyPowerupUse(outcome, preferredColors?)`、`execTrayPlan(plan)`、`misplacedBeads()`
  - `buildInputs(levelOverride?, type?)`（原 `_powerupInputs`）、`solveMisplaced(row, col, fx, step)`、`noteSolverLand(fx, step, row, col)`

### 3.2 修改 `games/beads/src/game/beads-game.ts`

- 模块地图（L27–46）新增登记 `powerup-coordinator.ts`。
- 构造期一次性装配 `private readonly _powerupCoord: PowerupCoordinator;`。
- 全部公开方法（`usePowerup`、`useHourglass`、`requestHourglassFromHud`、`setPowerupFreeDepleted`、`confirmPowerupBuy`、`cancelPowerupBuy`、`watchPowerupAd`）与私有调用点（`_buyConfirmAdUsable`、`_applyPowerupUse`、`_powerupInputs` 白盒转发、`_solveMisplaced` 供 `SolverFxHost`）改为 1 行委派 `this._powerupCoord.*`。
- 删除迁出后的旧实现并清理仅被迁出段使用的未用 import。

## 4. 文件白名单

### 允许新增
- `games/beads/src/game/beads-game/powerup-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/powerup-coordinator.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c5-game-powerups/tasks.md`
- `production/specs/beads-refactor-wave-c5-game-powerups/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `games/beads/src/game/beads-shell.ts`（归 `C4`）、`games/beads/src/game/beads-game/feedback-fx.ts`（归 `C6`）
- `games/beads/src/game/beads-game/solver-fx-queue.ts` / `board-tap-router.ts`
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有 7 份未跟踪 `.meta`（`K-045`）

## 5. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/powerup-coordinator.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 6. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/powerups.test.ts tests/powerups-account.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/solver-vfx.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、`powerup-coordinator.ts <= 700` 行、定向 6 套件全绿、`pnpm run verify` 27/27 PASS。
