# 交接规格：Wave C4-R2b · `beads-shell.ts` 终拆菜单流与渐进过渡域

- **Feature**：`beads-refactor-wave-c4-r2b-shell-menu-lifecycle`
- **Task ID**：`WXG-T-1391`
- **Target**：`games/beads`（`beads-shell.ts` 本批彻底收口至 `<= 1,750L / <= 25k tok` + 顺收 Batch 1 P2）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 2 / 方案 C 全量拆透）
- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`（并发脏文件隔离）、`K-255`（禁手工伪造 `.meta`）
  - 同域先例：`WXG-T-1383`（C4）、`WXG-T-1387`（C4-R2a）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C5-R2b`（`WXG-T-1390`）及 `C2-R2`（`WXG-T-1392`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C4 与 C4-R2a 后，`games/beads/src/game/beads-shell.ts` 现 `3,156L / 48.2k tok`。本包一次性剥离剩余 4 个菜单/渐进/初始化域，将宿主瘦身至 **`<= 1,750L / <= 25k tok`** 彻底收口达标，并顺带清理 `WXG-T-1387` 唯一 P2 债（`meta-action-coordinator.ts:41-42` 重复声明行）：

1. `menu-start-coordinator.ts`（目标 `<= 460` 行）：`#region menu-start-stamina`（L1924–2313）。
2. `menu-input-view-coordinator.ts`（目标 `<= 480` 行）：`#region menu-input-view`（L2732–3144）。
3. `progressive-transition-coordinator.ts`（目标 `<= 450` 行）：`#region progressive-assembly`（L2333–2590）+ `#region menu-transitions-import`（L2604–2730）。
4. `shell-init-coordinator.ts`（目标 `<= 430` 行）：`init(services)` 内部服务/云同步/广告/公告/店猫订阅装配（L1271–1668）+ `_debugResetSave` / `_localResetKeys`（L1796–1821）。

## 2. 关键静态门与白盒防坑（零改测试文件！）

1. **保留 `bead-style-settings.test.ts:1285-1294` 静态门**：
   - `constructor` 保留 `new PhaseRouteBinder`、唯一 1 处 `buildMetaView(`、唯一 1 处 `renderPlayPage(this.play, b)` 且 `new PhaseRouteBinder` 位于 `buildMetaView(` 之前；
   - `buildRenderModel` 保留 `this._uiRoot.draw(builder, this.play.palette);`；
   - `update(dt)`、`buildRenderModel(builder)`、`onPause()`、`dispose()` 留在 `beads-shell.ts`。
2. **保留既有 `meta-menu-wall` 与 `bead-style-settings` 静态门**：
   - `_applyMetaAction` 保留 `btn.slot`（无 `btn.levelIndex`），保留唯一 1 处 `applySettingsAction(`（`Host.forwardSettingsAction`）。
3. **保留全部既有白盒转发方法与权威字段**：
   - `private _metaViewData(): MetaViewData { return this._menuInputView.metaViewData(); }`（守 `poster-share.test.ts:115`、`progressive-ui-and-shell.test.ts:149`）；
   - `private _onProgressiveClear(): void { this._progressiveTransition.onProgressiveClear(); }`（守 `progressive-ui-and-shell.test.ts:495, 507`）；
   - 保留既有 `_refreshDailyPrep()` 与 `_evaluateAndUnlockStamps()` 1 行转发；
   - 保留字段 `_viewData`、`_menu`、`_proj`、`_phase`、`_perfProbe`、`_dailyPrepCache`、`_powerupUpgradeEnabled`、`_services` 在 `BeadsShell`。
4. **架构依赖红线**：
   - 4 个新文件**严禁 `import '../beads-shell.js'`**；
   - `beads-shell/` 下**全部 7 个协调器彼此严禁同级互引**（跨协调器交互一律经 Host 回调）；
   - 全新文件（含注释）禁含 `cycle-skin` / `cycle-bead-style`、零 `.sort(`、零裸 hex、零 `Math.random` / `createRng`（L4）。

## 3. 接口、数据与数值契约

### 3.1 新增 4 个协调模块

1. `games/beads/src/game/beads-shell/menu-start-coordinator.ts`（`<= 460` 行）：导出 `MenuStartCoordinatorHost` 与 `MenuStartCoordinator`（迁入 `showMenu`、`startGame`、`_nextStartIndex`、`_startLevel`、`_pacer`、`_maybeTriggerNaturalBreakInterstitial`、`_requestStaminaRefill`、`_materialTrialAdUsable`、`_finishMaterialTrialRewarded/Dismissed/Error`、`_showShellToast`、`_readToastState`、`_buyPowerup`、`tapMeta`、`setSettingsScroll`、`_dispatchMetaTap`、`_hitMetaGated`、`_hiddenByProgressive`）。
2. `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`（`<= 480` 行）：导出 `MenuInputViewCoordinatorHost` 与 `MenuInputViewCoordinator`（迁入 `_readMenuInput`、`_commitMenuPress`、`_releaseGlass`、`_openLevelsFromMenu`、`_wallSlotsFor`、`_wallLevelsFor`、`_debugUnlockAll`、`_debugInfiniteStamina`、`_metaViewData`、`_emitOverlay`）。
3. `games/beads/src/game/beads-shell/progressive-transition-coordinator.ts`（`<= 450` 行）：导出 `ProgressiveTransitionCoordinatorHost` 与 `ProgressiveTransitionCoordinator`（迁入 `#region progressive-assembly` + `#region menu-transitions-import`）。
4. `games/beads/src/game/beads-shell/shell-init-coordinator.ts`（`<= 430` 行）：导出 `ShellInitCoordinatorHost` 与 `ShellInitCoordinator`（迁入 `init(services)` 装配体与 `_debugResetSave` / `_localResetKeys`）。

### 3.2 顺收 Batch 1 P2 债

- 修改 `games/beads/src/game/beads-shell/meta-action-coordinator.ts`（**仅限 L41–42**）：删除重复声明的 `finishMaterialTrialRewarded` / `finishMaterialTrialDismissed` / `finishMaterialTrialError` 行。

### 3.3 修改 `games/beads/src/game/beads-shell.ts`（目标 `<= 1,750L / <= 25k tok`）

- 构造期一次性装配 4 个新协调器（零每帧分配）。
- `init(services)` 与对应方法改为 1 行委派，保留 §2 全部静态门、白盒转发与字段；清理未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-shell/menu-start-coordinator.ts`
- `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`
- `games/beads/src/game/beads-shell/progressive-transition-coordinator.ts`
- `games/beads/src/game/beads-shell/shell-init-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/{menu-start-coordinator,menu-input-view-coordinator,progressive-transition-coordinator,shell-init-coordinator}.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`（**仅限 L41–42 去重**）
- `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`（自动同步）
- `games/beads/cocos/assets/scripts/game/game/beads-shell/meta-action-coordinator.ts`（自动同步）
- `production/specs/beads-refactor-wave-c4-r2b-shell-menu-lifecycle/tasks.md`
- `production/specs/beads-refactor-wave-c4-r2b-shell-menu-lifecycle/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `replay-coordinator.ts`、`gallery-daily-coordinator.ts`、`beads-game.ts`、`meta-state.ts`
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有未跟踪 `.meta` 与外部 `checklist.md`（`K-045`）

## 5. Out of Scope

- 不改 `update(dt)` / `buildRenderModel(builder)` / `onPause()` / `dispose()` 主流程语义；不改任何菜单交互或视觉输出。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 完成 `init`、菜单翻页/开局/体力闸门/输入点击/渐进提示/弹窗过渡/导入 THEN 状态机、事件、Toast 与 UI 金样 100% 等价，13 个定向套件全绿且 `ui-golden` 零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `beads-shell.ts <= 1,750L`，保 `PhaseRouteBinder`/`buildMetaView`/`renderPlayPage`/`btn.slot`/唯一 `applySettingsAction(`/白盒转发；7 个协调器零反引、零同级互引、零 `.sort(`、零 RNG、零禁词；`meta-action-coordinator.ts` 无重复声明行。
3. **异常/降级**：WHEN 无云服务/广告不可用/试玩调试开关变化/`meta === null` 时 THEN 保持原降级与守卫分支，不抛异常。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-shell/menu-start-coordinator.ts.meta`、`menu-input-view-coordinator.ts.meta`、`progressive-transition-coordinator.ts.meta`、`shell-init-coordinator.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/meta-menu-wall.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts tests/phase3-final-assembly.test.ts tests/progressive-ui-and-shell.test.ts tests/poster-share.test.ts tests/arc-ticket-gate.test.ts tests/arc-stamina-refill.test.ts tests/dialog-template-menu.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/ux04-stress-probe.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`beads-shell.ts <= 1,750L`、4 新模块均达行数上限、定向 13 套件全绿、`pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL。
