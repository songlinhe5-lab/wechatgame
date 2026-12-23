# 交接规格：Wave C5-R2b · `beads-game.ts` 剥离棋盘交互与逐帧步进协调器

- **Feature**：`beads-refactor-wave-c5-r2b-game-board-step`
- **Task ID**：`WXG-T-1390`
- **Target**：`games/beads`（`beads-game.ts` 棋盘/托盘交互与落子结算 + 逐帧步进/闲置提示域剥离）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 2 / 方案 C 全量拆透）
- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`（并发脏文件隔离）、`K-255`（禁手工伪造 `.meta`）
  - 同域先例：`WXG-T-1384`（C5）、`WXG-T-1386`（C5-R2a）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C4-R2b`（`WXG-T-1391`）及 `C2-R2`（`WXG-T-1392`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C5 与 C5-R2a 后，`games/beads/src/game/beads-game.ts` 现 `5,661L / 85.7k tok`。本包一次剥离 2 个核心高频域，预期将宿主压降至 `~4,200L / ~62k tok`（其余 `lifecycle-loop` / `boot-setup` / `state-machine` / `public-progress-api` / `constructor` 留待 **Batch 3 · `C5-R2c`** 收口）：

1. `board-interaction-coordinator.ts`（目标 `<= 780` 行）：`#region board-tray-actions`（L2604–3149）+ `#region place-persist-onboarding` 中的落子/阶段/冲刺/引导方法（**不含 `_persistProgress()` 与 `_sfx()`**）。
2. `step-hint-coordinator.ts`（目标 `<= 640` 行）：`#region step-loops-hints`（L4347–4922）。

## 2. 关键静态门、白盒与热路径防坑（零改测试文件！）

1. **严禁迁出 `_persistProgress()` 与其后继注释锚**（守 `tests/save-identity-boot.test.ts:249-265, 313-321`）：
   - `private _persistProgress(): void`（L5262–5314）与紧随其后的注释锚 `// ───────────────────────────────────────────────────────────── hit testing` 必须留在 `beads-game.ts`；
   - 区间内仍含 `collapseStars(this._starsByLevel, this._levelKeys)` 且 0 处 `levelIdentityKeys(`；全文件 `lastPlayedKey:` 恰 2 处。
2. **既有静态门与白盒权威字段一律保留在宿主**：
   - 保留 `unlockAcrossArc`、`importLevel`、`applySettingsAction`、`_applyPanelAction`、`_reviveAvailable()`、`_powerupInputs()` 与 `_sfx()` 在 `beads-game.ts`；
   - 全部权威字段（`_castFreezeRemainingSec`、`_placeStreak`、`_placeWindow`、`_freezeTotalSec`、`_freezeRemainingSec`、`_timer`、`_flowModifiers`、`_controls`、`_powerups`、`_solverFx`、`_lastStars`、`_clear*`）保留在 `BeadsGame`，经 Host getter/setter 读写（零复制状态，保既有白盒单测零改动全绿）。
3. **架构依赖红线**：
   - 两新文件**严禁 `import '../beads-game.js'`**；
   - 彼此间及与既有 `powerup-coordinator.ts` / `run-flow-coordinator.ts` / `panels-rank-ad-coordinator.ts` **严禁同级互引**（跨协调器交互一律走 Host 回调）；
   - **严禁运行时 `view/*` 导入**（仅允许 `import type`）；两新文件（含注释）禁含 `cycle-skin` / `cycle-bead-style`。
4. **热路径零分配**：`_stepPlaying` / `_stepIdleHint` / `selectBoardBead` / `_placeSelected` 严禁新增每帧闭包、对象字面量或集合分配；L2–L5 守住、零裸 hex。
5. **模块地图更新**：更新 `beads-game.ts` L27–50 模块地图，新增登记 `board-interaction-coordinator.ts` 与 `step-hint-coordinator.ts`。

## 3. 接口、数据与数值契约

### 3.1 新增 `games/beads/src/game/beads-game/board-interaction-coordinator.ts`（`<= 780` 行）

- 导出 `BoardInteractionCoordinatorHost` 与 `BoardInteractionCoordinator`。
- 完整等价迁入：
  - `#region board-tray-actions`（L2604–3149）：`selectTraySlot`、`locateSelectedTrayTarget`、`triggerLocateHint`、`_focusLocateCellIfZoomedOut`、`selectBoardBead`、`_clearTraySelection`、`checkBeadConservation`、`tapGridCell`、`retrieveBead`、`retrieveSelectedGroup`、`_hasEmptyOfColor`、`_armDirectFillHintForColor`、`_triggerTrayFullAlert`、`_armSmartSelect`、`_cancelSmartSelect`、`_computeSmartBounds`、`_runSmartSelect`。
  - `#region place-persist-onboarding` 迁出段（不含 `_persistProgress()` 与 `_sfx()`）：`_placeSelected`（L5041–5224）、`_completeStage`、`_recordSprintEnd`、`_completeOnboarding`、`_onOnboardingDirectFill`。

### 3.2 新增 `games/beads/src/game/beads-game/step-hint-coordinator.ts`（`<= 640` 行）

- 导出 `StepHintCoordinatorHost` 与 `StepHintCoordinator`。
- 完整等价迁入 `#region step-loops-hints`（L4347–4922）：`_stepPlaying`、`_stepIdleHint`、`_resetIdleHint`、`_resetSelectedIdle`、`_settleIdleTap`、`_armLocateHint`、`_unplacedTotal`、`_anchorColor`、`_noteWrongTap`、`_noteBlindTap`、`_lightMisplaced`、`_hintBestNext`、`_cancelSelectionOnVoid`、`_isOnboardingActive`、`_recomputeLayout`、`_routeTap`。

### 3.3 修改 `games/beads/src/game/beads-game.ts`

- L27–50 模块地图登记 2 个新文件。
- 构造期一次性装配 `this._boardInteraction` 与 `this._stepHint`（零每帧分配）。
- 对应公开方法与私有回调改为 1 行委派，保留 §2 全部静态门、注释锚与白盒权威字段；清理未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/board-interaction-coordinator.ts`
- `games/beads/src/game/beads-game/step-hint-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-interaction-coordinator.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/game/beads-game/step-hint-coordinator.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c5-r2b-game-board-step/tasks.md`
- `production/specs/beads-refactor-wave-c5-r2b-game-board-step/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- 既有协调器（`powerup-coordinator.ts`、`run-flow-coordinator.ts`、`panels-rank-ad-coordinator.ts`、`feedback-fx.ts`、`solver-fx-queue.ts`、`board-tap-router.ts`）
- `games/beads/src/game/beads-shell.ts`（归 `C4-R2b`）、`games/beads/src/game/meta-state.ts`（归 `C2-R2`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有未跟踪 `.meta` 与外部 `checklist.md`（`K-045`）

## 5. Out of Scope

- 不拆 `lifecycle-loop`、`boot-setup`、`state-machine`、`public-progress-api`、`constructor`（留待 **Batch 3 · `C5-R2c`**）。
- 不改 `systems-index.md §3` 冻结常量、不改存档 schema、不改 RNG 消费序与热路径语义。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 触发选珠/取回/归位/直填/智能连选/寻珠指路/闲置提示/逐帧推进 THEN 行为、事件序列、守恒检查与 UI 金样 100% 等价，12 个定向套件全绿且 `ui-golden` 零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `beads-game.ts` 保留 `_persistProgress()`、`hit testing` 注释锚、`lastPlayedKey:` 2 处、`levelIdentityKeys(` 2 处及模块地图登记；两新文件零反引、零同级互引、零运行时 `view/*`、零禁词。
3. **热路径与异常**：WHEN 盘面满槽/空色/错点/盲点/减弱动效/冻结算态下运行 `_stepPlaying` 与 `_stepIdleHint` THEN 冻结门、误触冷却、零新增每帧分配与边界早退与拆分前完全一致。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/board-interaction-coordinator.ts.meta`、`step-hint-coordinator.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts tests/selection-anchor.test.ts tests/idle-hint.test.ts tests/flow-hint-core.test.ts tests/flow-audit-regressions.test.ts tests/save-identity-boot.test.ts tests/save-schema.test.ts tests/game-view-decoupling.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/progressive-unlock.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`board-interaction-coordinator.ts <= 780` 行、`step-hint-coordinator.ts <= 640` 行、定向 12 套件全绿、`pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL。
