# 交接规格：Wave C5-R2c · `beads-game.ts` 终拆状态机与启动装配域

- **Feature**：`beads-refactor-wave-c5-r2c-game-final-slice`
- **Task ID**：`WXG-T-1393`
- **Target**：`games/beads`（`beads-game.ts` 终拆收口为纯权威状态表 + Host 装配 + 单行委派总装壳 + 顺收 `WXG-T-1390` P2-1）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 3 收官批 / 方案 C 全量拆透）
- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`、`K-255`
  - 同域先例：`WXG-T-1384`（C5）、`WXG-T-1386`（C5-R2a）、`WXG-T-1390`（C5-R2b）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C6-R2`（`WXG-T-1394`）及 `C3-R2`（`WXG-T-1395`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C5 / C5-R2a / C5-R2b 后，`games/beads/src/game/beads-game.ts` 已由 `7,145L / 103.6k` 降至 `4,464L / 68.7k tok`。本包作为 **Wave C-R2 收官批** 剥离最后 4 个独立业务域，将宿主瘦身至 **`<= 2,600L / <= 36k tok`**（较最初累计压降 **-65%–70%**），并顺收 `WXG-T-1390` P2-1：

1. `state-machine-builder.ts`（目标 `<= 420` 行）：`#region state-machine`（L3117–3466）。
2. `boot-setup-coordinator.ts`（目标 `<= 560` 行）：`#region boot-setup`（L3468–3956）。
3. `lifecycle-debug-coordinator.ts`（目标 `<= 420` 行）：`#region lifecycle-loop`（L2384–2743，**不含 `this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));`**）。
4. `progression-guide-coordinator.ts`（目标 `<= 380` 行）：`#region public-progress-api` 的有状态业务段。

## 2. 关键静态门与白盒防坑（零改测试文件！）

1. **保留 2 处 `levelIdentityKeys(` 在 `beads-game.ts`**（守 `tests/save-identity-boot.test.ts:313-321` 与 `tests/save-schema.test.ts:957-960`）：
   - `BeadsGame.init(services)` 内保留 `this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));`（原 L2448）；
   - `importLevel` 内保留第 2 处（原 L3066）。
2. **保留 2 处 `lastPlayedKey:` 与 `_persistProgress()` + `// ───... hit testing` 注释锚**：
   - `unlockAcrossArc`（原 L3050）与 `private _persistProgress()`（原 L4116–4120，含 `collapseStars(this._starsByLevel, this._levelKeys)`）及后继 `hit testing` 注释锚必须留在 `beads-game.ts`。
3. **保留 `applySettingsAction` 与 `_applyPanelAction`**（原 L4026/4028 含 `cycle-bead-style`/`cycle-skin`）；4 个新文件（含注释）**严禁出现 `cycle-skin` 或 `cycle-bead-style`**。
4. **保留全部既有白盒权威字段与探针**（`_flowModifiers`、`_timer`、`_powerups`、`_solverFx`、`_controls`、`_fx`、`_lastStars`、`_clear*`、`_reviveAvailable()`、`_powerupInputs()`）在 `BeadsGame`。
5. **架构依赖与热路径红线**：
   - 4 个新文件**严禁 `import '../beads-game.js'`**；
   - `beads-game/` 下所有协调器彼此**严禁同级互引**（跨协调器交互一律走 Host 回调）；
   - 零运行时 `view/*` 导入（仅 `import type`）、零裸 hex、热路径零新增每帧分配、L2–L5 守住。
6. **模块地图与注释精简**：更新 `beads-game.ts` 模块地图（L27–55）登记 4 新文件；允许精简 `#region class-fields` 纯冗余注释（零非注释代码改动）助力达到 `<= 2,600L / <= 36k tok`。

## 3. 精确拆分清单

### 3.1 新增 4 个协调模块

1. `games/beads/src/game/beads-game/state-machine-builder.ts`（`<= 420` 行）：导出 `StateMachineBuilderHost` 与 `buildBeadsStateMachine(host)`（等价迁入 `#region state-machine` L3117–3466）。
2. `games/beads/src/game/beads-game/boot-setup-coordinator.ts`（`<= 560` 行）：导出 `BootSetupCoordinatorHost` 与 `BootSetupCoordinator`（等价迁入 `#region boot-setup` L3468–3956：`_boot`、`_subscribe`、`_resetPowerups`、`_setupLevel`、`_setupSprintRun`、`_loadStage`、`_armPlaceActionBeat`、`_fireComboBeat`、`_onPlaceBatchLanded`、`_breakPlaceCombo`、`_resetPlaceCombo`）。
3. `games/beads/src/game/beads-game/lifecycle-debug-coordinator.ts`（`<= 420` 行）：导出 `LifecycleDebugCoordinatorHost` 与 `LifecycleDebugCoordinator`（等价迁入 `#region lifecycle-loop` L2384–2743，**`levelIdentityKeys` 行留在宿主 `init`**）。
4. `games/beads/src/game/beads-game/progression-guide-coordinator.ts`（`<= 380` 行）：导出 `ProgressionGuideCoordinatorHost` 与 `ProgressionGuideCoordinator`（迁入 `applyMergedSave`、`setFlowModifiers`、`setApprenticeRank`、`setPowerupLevels`、`setFlowAuraActive`、`getReplayModifiers`、`_refreshApprenticeFlow`、`applyApprenticeFlowModifiers`、`setInRunGuidesEnabled`、`setHourglassInventoryCount`、`setHourglassSlotEnabled`、`_openingTagText`、`setSeenGuideMask`、`tryInRunGuide`、`dismissInRunGuide`、`_tryShowInRunGuide`、`_maybeGuideBlockedZeroEmpty`、`_afterTrayInsert`、`_hasTraySameColorPair`、`setTrialBeadStyle`、`clearTrialBeadStyle`）。

### 3.2 顺收 `WXG-T-1390` P2-1

- 修改 `games/beads/src/game/beads-game/step-hint-coordinator.ts`：移除 `import type { PowerupCoordinator } from './powerup-coordinator.js'` 及 `readonly powerupCoord: PowerupCoordinator`，改为 `buyConfirmAdUsable(): boolean` Host 回调（并在 `beads-game.ts` 对应 Host 传入 `buyConfirmAdUsable() { return self._powerupCoord.buyConfirmAdUsable(); }`）。

### 3.3 修改 `games/beads/src/game/beads-game.ts`（目标 `<= 2,600L / <= 36k tok`）

- 更新模块地图登记 4 新文件；构造期一次性装配 4 个新协调器与状态机；对应方法改为 1 行委派。
- 保留 §2 全部静态门、注释锚与白盒权威字段；清理未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/{state-machine-builder,boot-setup-coordinator,lifecycle-debug-coordinator,progression-guide-coordinator}.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/{state-machine-builder,boot-setup-coordinator,lifecycle-debug-coordinator,progression-guide-coordinator}.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-game/step-hint-coordinator.ts`（**仅 P2-1 清理 `PowerupCoordinator` 同级类型引**）
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（自动同步）
- `games/beads/cocos/assets/scripts/game/game/beads-game/step-hint-coordinator.ts`（自动同步）
- `production/specs/beads-refactor-wave-c5-r2c-game-final-slice/tasks.md`
- `production/specs/beads-refactor-wave-c5-r2c-game-final-slice/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `feedback-fx.ts`（归 `C6-R2`）、`view-model.ts`（归 `C3-R2`）、其余既有协调器
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）

## 5. Out of Scope

- 不改 `systems-index.md §3` 冻结常量、不改存档 schema、不改 RNG 消费序与热路径语义。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 运行 `init`/BOOT/状态机迁移/换关装配/冲刺/连击拍/主循环 `update`/崩溃恢复/引导提示/调试面板 THEN 行为、事件序列与 UI 金样 100% 等价，12 个定向套件全绿且 `ui-golden` 零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `beads-game.ts <= 2,600L`，保 `levelIdentityKeys(` 2 处、`lastPlayedKey:` 2 处、`_persistProgress()` + `hit testing` 注释锚、`applySettingsAction`、`_applyPanelAction` 及模块地图登记；`step-hint-coordinator.ts` 已去除 `PowerupCoordinator` 同级类型引；4 新文件零反引、零同级互引、零运行时 `view/*`、零禁词。
3. **异常/降级**：WHEN 存档损坏备份、无宿主 `services`、空关表或并发暂停/恢复时 THEN 与拆分前完全一致，不抛异常。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/{state-machine-builder,boot-setup-coordinator,lifecycle-debug-coordinator,progression-guide-coordinator}.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/save-identity-boot.test.ts tests/save-schema.test.ts tests/skin-system.test.ts tests/bead-style-settings.test.ts tests/game-view-decoupling.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/progressive-unlock.test.ts tests/flow-modifiers.test.ts tests/in-level-snapshot.test.ts tests/camera-phase-gate.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`beads-game.ts <= 2,600L`、4 新模块均达行数上限、定向 12 套件全绿、`pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL。
