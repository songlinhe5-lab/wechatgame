# 交接规格：Wave C5-R2a · `beads-game.ts` 剥离流程与面板榜单协调器

- **Feature**：`beads-refactor-wave-c5-r2a-game-flow-panels`
- **Task ID**：`WXG-T-1386`
- **Target**：`games/beads`（`beads-game.ts` 局内流程与面板榜单广告/调试装扮域剥离）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 1 / 方案 C 全量拆透）
- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`（并发脏文件隔离）、`K-183`（静态守卫随迁口径）、`K-255`（禁手工伪造 `.meta`）
  - 同域先例：`WXG-T-1384`（Wave C5 `powerup-coordinator.ts`）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C4-R2a`（`WXG-T-1387`）及 `C1-R2`（`WXG-T-1388`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/game/beads-game.ts`（现 `6,576L / 95.6k tok`）仍是全仓最大手写文件。本包在 C5 范式已验证基础上一次剥离 2 个独立协调域，预期将宿主降至 `~5,250L / ~76k tok`（后续在 C5-R2b / C5-R2c 继续拆透至 `≤ 25k tok`）：

1. `run-flow-coordinator.ts`（目标 `<= 720` 行）：局内流程动作域（`#region run-flow-actions`，L3083–3829，排除 3 个静态门方法）。
2. `panels-rank-ad-coordinator.ts`（目标 `<= 700` 行）：面板/排行榜/广告奖励与调试装扮 API 域（`#region panels-rank-ad` L5249–5789 不含 `_applyPanelAction` + `#region debug-skin-panel-api` L6173–6326）。

## 2. 关键静态门与白盒防坑（零改测试文件！）

1. **严禁迁出静态门守卫方法**：
   - **`unlockAcrossArc(index: number)`**（L3705–3729）与 **`importLevel(raw: BeadsLevelRaw)`**（L3730–3754）必须留在 `beads-game.ts`（守 `tests/save-identity-boot.test.ts:249-265, 313-320` 与 `tests/save-schema.test.ts:957-960`：`lastPlayedKey:` 恰 2 处、`levelIdentityKeys(` 恰 2 处）。
   - **`applySettingsAction`**（L3801–3823）与 **`_applyPanelAction`**（L5415–5468）必须留在 `beads-game.ts`。
   - **两个新协调器文件内（含注释！）严禁出现字面量 `cycle-skin` 或 `cycle-bead-style`**（守 `tests/skin-system.test.ts:361-389` 与 `tests/bead-style-settings.test.ts:617-628`）。
2. **保留白盒字段与探针**：
   - 保留 `_lastStars` / `_clearCoins` / `_clearElapsed` / `_clearArtisanOrder*` 字段与对应 getter 在 `beads-game.ts`（守 `tests/powerup-inventory-and-hourglass.test.ts:642-677` 与 `tests/progressive-ui-and-shell.test.ts:678-704`）。
   - 保留 1 行私有转发探针：
     `private _reviveAvailable(): boolean { return this._runFlow.reviveAvailable(); }`
     （守 `tests/camera-phase-gate.test.ts:105, 220`）。
3. **架构依赖红线**：
   - 两新文件**严禁 `import '../beads-game.js'`**（`R-1-child-to-host = 0`、`cycles = 0`）。
   - 两新文件间**严禁互相 `import`**，也不得 `import './powerup-coordinator.js'`（跨协调器交互一律经 Host 回调）。
   - **严禁新增任何运行时 `view/*` 导入**（仅允许 `import type`，守 `tests/game-view-decoupling.test.ts`）。
   - 零裸 hex、L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()`）。
4. **模块地图更新**：更新 `beads-game.ts` L27–48 模块地图，新增登记 `run-flow-coordinator.ts` 与 `panels-rank-ad-coordinator.ts`。

## 3. 接口、数据与数值契约

### 3.1 新增 `games/beads/src/game/beads-game/run-flow-coordinator.ts`（`<= 720` 行）

- 导出 `RunFlowCoordinatorHost`（最小单向宿主接口：只读 getter 取最新权威态引用 + 必要写口/回调，不复制状态）。
- 导出 `class RunFlowCoordinator`，完整等价迁入 `#region run-flow-actions` 除 `unlockAcrossArc` / `importLevel` / `applySettingsAction` 外的全部局内流程方法：
  - `expandTray`、`requestTrayExpand`、`tapDesign`、`retryLevel`、`abandonRun`、`exitToMenu`
  - `reviveAdUsable`、`reviveAvailable`、`requestRevive`、`clearDoubleAvailable`、`requestDoubleCoins`
  - `gateRunStart`、`requestStaminaRefill`、`closeFinish`、`enterNextArc`、`restartRun`、`share`
  - `goToLevel`、`startZenLevel`、`dailyDateKey`、`syncDailyDateKey`、`startDailyLevel`
  - `applyReplayContext`、`applySandboxRevive`、`startSprint`、`handleToggleAssist`、`startNormal`
  - 及区域内其余私有辅助（如入场帘幕辅助等）。
- 公开方法签名、返回值、RNG 消费序、事件与埋点载荷、`onRewarded` / `onDismissed` / `onError` 时序 100% 保持原样。

### 3.2 新增 `games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`（`<= 700` 行）

- 导出 `PanelsRankAdCoordinatorHost`（最小单向宿主接口，含只读状态 getter、写口与回调）。
- 导出 `class PanelsRankAdCoordinator`，完整等价迁入：
  - `#region panels-rank-ad`（L5249–5789，**不含 `_applyPanelAction`**）：`routePanelTap`、`tapRankPanel`、`openRank`、`_openRankWithAuth`、`_openRankSettings`、`openLevelRank`、`openDailyRank`、`closeRank`、`rankOpen`、`rankInteractive`、`rankContains`、`rankView`、`updateRank`、`hitRank`、`tapRank`、`_requestPause`、`_hudDy`、`_openClearPanel`、`_stepLevelClear`、`_stepFinish`、`_isArcFinalIndex`、`_finishRowCount`、`_finishFirstLevel`、`_advanceAfterClear`、`_startSprintRun`、`_resetLevelForArtifact`、`_clearReviveBookkeeping`、`_adPlacementFor`、`_onAdDismissed`、`_onAdError`、`_onAdRewarded`、`_continueFromReward`。
  - `#region debug-skin-panel-api` 调试/装扮切换方法（L6173–6326）：`setZoomForDebug`、`setDebugOutlines`、`setColorCueMode`、`setDebugInfo`、`toggleDebugFlag`、`setDebugGuides`、`setDebugPlaytest`、`wearSkin`、`wearBeadStyle`、`wearVfxTheme`、`debugHitCell`、`debugCellCenter`、`dragging`、`gliding`、`debugGestureState`。

### 3.3 修改 `games/beads/src/game/beads-game.ts`

- 模块地图（L27–48）登记 `run-flow-coordinator.ts` 与 `panels-rank-ad-coordinator.ts`。
- 构造期一次性装配 `private readonly _runFlow: RunFlowCoordinator;` 与 `private readonly _panelsRankAd: PanelsRankAdCoordinator;`（零每帧分配）。
- 对应公开 API 与私有回调改为 1 行委派，保留前述 4 项静态门与白盒探针不动；清理仅被迁出段使用的未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/run-flow-coordinator.ts`
- `games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/run-flow-coordinator.ts`（`pnpm run framework:sync` 自动生成）
- `games/beads/cocos/assets/scripts/game/game/beads-game/panels-rank-ad-coordinator.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c5-r2a-game-flow-panels/tasks.md`
- `production/specs/beads-refactor-wave-c5-r2a-game-flow-panels/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `games/beads/src/game/beads-shell.ts`（归 `C4-R2a`）、`games/beads/src/view/play-page.ts`（归 `C1-R2`）
- 既有协调器：`powerup-coordinator.ts`、`feedback-fx.ts`、`solver-fx-queue.ts`、`board-tap-router.ts`
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有未跟踪 `.meta` 与外部 `checklist.md`（`K-045`）

## 5. Out of Scope

- 不拆 `state-machine`、`boot-setup`、`step-loops-hints`、`board-tray-actions`、`place-persist-onboarding`、`constructor`（留待 `C5-R2b` / `C5-R2c`）。
- 不改 `systems-index.md §3` 冻结常量、不改存档 schema、不改 UI 呈现与 RNG 消费序。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 调用 `BeadsGame` 局内流程（`startNormal`/`retryLevel`/`expandTray`/`requestRevive`/`goToLevel`）、面板/排行榜/广告回调或调试装扮 API THEN 行为、事件序列、广告锁与 UI 金样 100% 等价，10 个定向套件全绿且 `ui-golden` 零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `beads-game.ts` 仍保留 `lastPlayedKey:` 2 处、`levelIdentityKeys(` 2 处、`applySettingsAction`、`_applyPanelAction`、`_reviveAvailable()` 与结算白盒字段/getter；两新文件不含字面量 `cycle-skin`/`cycle-bead-style`，零 `R-1-child-to-host`、零同级互引、零运行时 `view/*` 导入。
3. **异常/兼容状态**：WHEN 无宿主 `services` 或广告不可用时调用 `requestTrayExpand` / `requestRevive` / `requestDoubleCoins` THEN 仍按原降级路径执行（首档 12→24 限免直开或提示不可用，不抛异常、不漏锁）。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/run-flow-coordinator.ts.meta`、`panels-rank-ad-coordinator.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts tests/save-identity-boot.test.ts tests/save-schema.test.ts tests/skin-system.test.ts tests/bead-style-settings.test.ts tests/game-view-decoupling.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/progressive-ui-and-shell.test.ts tests/run-start-stamina.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`run-flow-coordinator.ts <= 720` 行、`panels-rank-ad-coordinator.ts <= 700` 行、定向 10 套件全绿、`pnpm run verify` 27/27 PASS。
