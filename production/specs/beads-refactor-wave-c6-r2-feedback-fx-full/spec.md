# 交接规格：Wave C6-R2 · `feedback-fx.ts` 全量深拆三表现池

- **Feature**：`beads-refactor-wave-c6-r2-feedback-fx-full`
- **Task ID**：`WXG-T-1394`
- **Target**：`games/beads`（`feedback-fx.ts` 一次性彻底收口并退出 `check:split-candidates`）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 3 收官批 / 方案 C 全量拆透）
- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`、`K-255`
  - 同域先例：`WXG-T-1385`（Wave C6 `flight-pool.ts`）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C5-R2c`（`WXG-T-1393`）及 `C3-R2`（`WXG-T-1395`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C6 剥离 `flight-pool.ts` 后，`games/beads/src/game/beads-game/feedback-fx.ts` 现 `1,982L / 24.9k tok`。本包一次性剥离剩余 3 个独立表现池，将宿主瘦身至 **`<= 850L / <= 11k tok`**，彻底收口并退出 `check:split-candidates`：

1. `wave-celebration-fx.ts`（目标 `<= 420` 行）：庆祝波浪 + 彩带 + 色满扫光。
2. `combo-impact-pool.ts`（目标 `<= 480` 行）：连击飘字 + 加时飞字 + 连击脉动 + 打击/批脉动/邻域涟漪/色满环。
3. `powerup-locate-fx.ts`（目标 `<= 380` 行）：道具扫光与三道具演出 + 寻珠指路/聚光/直填提示/学徒开局标/轻提示/错点/落子/拒点/满槽告警。

## 2. 关键静态门、白盒与热路径防坑（零改测试文件！）

1. **严守 `systems/combo-vfx.ts` 运行时边**（守 `tests/game-view-decoupling.test.ts:142`）：
   - `import { comboVfxProgress, type ComboVfxKind, type ComboVfxSpec } from '../../systems/combo-vfx.js'` 及 `_comboVfx` / `comboVfx` / `armCombo` / `_stepCombo` 必须留在 `feedback-fx.ts`。
2. **严守 `SnapshotFx` 分片写入门**（守 `tests/snapshot-shards.test.ts:89`）：
   - `FeedbackFx.writeSnapshot(s: SnapshotFx)` 留在 `feedback-fx.ts`（仅接 `SnapshotFx`），并分派 4 个子池的 `writeSnapshot(s)`。
3. **保留全部既有白盒兼容探针与宿主标量字段**：
   - 保留既有 `get _flights()` 与 `_host`（守 `flow-audit-regressions.test.ts:565`、`bead-material-feedback.test.ts:85`）；
   - 保留/新增转发：`get _waveElapsedMs()` / `set _waveElapsedMs(v)`、`get _colorWaveElapsedMs()` / `set _colorWaveElapsedMs(v)`、`get _colorWavePendingIdx()` 转发至 `_waveFx`（守 `idle-hint.test.ts:502-526`、`flow-audit-regressions.test.ts:590`）；
   - 保留 `_deselectDropKind`、`_deselectDropElapsedMs`、`_endgameAudioOffset`（及 `armDeselectDrop`、`armLevelEnterCurtain`、`armTrayExpand`、`setEndgameAudio`、`setCue`、三处音频拍回调）在 `FeedbackFx`（守 `flow-modifiers.test.ts:475-481, 554-558, 752-753`）。
4. **架构与热路径红线**：
   - 3 新文件**严禁 `import '../feedback-fx.js'` 或 `'../../beads-game.js'`**；
   - `feedback-fx/` 下全部 4 个子模块（含既有 `flight-pool.ts`）**彼此严禁同级互引**；
   - 所有定长池构造期一次预分配，`step*` / `writeSnapshot` 零每帧新增分配；零运行时 `view/*` 导入、零裸 hex、L2–L5 守住。

## 3. 精确拆分清单

### 3.1 新增 3 个表现池子模块

1. `games/beads/src/game/beads-game/feedback-fx/wave-celebration-fx.ts`（`<= 420` 行）：导出 `WaveCelebrationFxHost`、`WaveCelebrationFx`（迁入 `startWave`/`cancelWave`/`ironFused`/`canSkipWave`/`skipWave`/`stepWave`/`_beginWave`/`_waveTotalMs`/`startConfetti`/`_stepConfetti`/`markColorAligned`/`clearColorWavePending`/`colorWavePending`/`isColorWaveActive`/`_stepColorWave`/`_colorWaveTotalMs` + 对应池、`resetForLevel()`、`writeSnapshot(s)`）。
2. `games/beads/src/game/beads-game/feedback-fx/combo-impact-pool.ts`（`<= 480` 行）：导出 `ComboImpactPoolHost`、`ComboImpactPool`（迁入 `armComboToast`/`_stepComboToasts`/`_comboToastTotalMs`/`armTimeBonusFly`/`_stepTimeFlies`/`_stepTimerBounce`/`armComboPulse`/`_stepComboPulse`/`registerCellImpact`/`_registerImpact`/`_registerFlightImpact`/`_armBatchPulse`/`_armNeighborRipple`/`_stepImpacts`/`_stepBatchPulse`/`_stepRipple`/`armColorCompleteRing`/`clearComboPresentations` + 对应池、`resetForLevel()`、`writeSnapshot(s)`）。
3. `games/beads/src/game/beads-game/feedback-fx/powerup-locate-fx.ts`（`<= 380` 行）：导出 `PowerupLocateFxHost`、`PowerupLocateFx`（迁入 `startSweep`/`startPowerupFx`/`_stepSweep`/`_stepPowerupFx`/`armLocatePulse`/`clearLocatePulse`/`clearLocateHold`/`dismissLocateSpotlight`/`armDirectFillHint`/`armOpeningTag`/`clearOpeningTag`/`armTrayFullAlert`/`armWrong`/`armPlace`/`armDenied`/`showTapHint`/`_stepWrong`/`_stepPlace`/`_stepDenied`/`_stepTapHint` + 对应池、`resetForLevel()`、`writeSnapshot(s)`）。

### 3.2 修改 `games/beads/src/game/beads-game/feedback-fx.ts`（目标 `<= 850L / <= 11k tok`）

- 构造期一次性装配 3 个新子池（与既有 `_flightPool` 共 4 个）。
- 保留 §2 全部静态门、白盒兼容 getter/setter 与音频拍回调；`resetForLevel` / `stepPresentation` / `writeSnapshot` 统一委派 4 个子池；清理迁出字段与未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/beads-game/feedback-fx/{wave-celebration-fx,combo-impact-pool,powerup-locate-fx}.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/{wave-celebration-fx,combo-impact-pool,powerup-locate-fx}.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.ts`（自动同步）
- `production/specs/beads-refactor-wave-c6-r2-feedback-fx-full/tasks.md`
- `production/specs/beads-refactor-wave-c6-r2-feedback-fx-full/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `feedback-fx/flight-pool.ts`、`beads-game.ts`（归 `C5-R2c`）、`view-model.ts`（归 `C3-R2`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）

## 5. Out of Scope

- 不改 `flight-pool.ts`、不改 `systems/combo-vfx.ts`、不改任何表现时序或快照字段形状。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 触发庆祝波浪、彩带、色满扫光、连击飘字/加时飞字/脉动、打击涟漪、道具扫光、寻珠指路/直填/错点/拒点 THEN 行为、快照写出与 UI 金样 100% 等价，10 个定向套件全绿且 `ui-golden` 零漂移。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `feedback-fx.ts <= 850L`（退出 `check:split-candidates`），保 `systems/combo-vfx.ts` 运行时边、`writeSnapshot(s: SnapshotFx)` 与全部白盒探针；4 子模块零反引、零同级互引、零运行时 `view/*`、零每帧分配。
3. **异常/降级**：WHEN `reduceMotion=true`、非 PLAYING 离场或 `resetForLevel()` 时 THEN 4 子池同步清空/复位，无残留帧态。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/{wave-celebration-fx,combo-impact-pool,powerup-locate-fx}.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/flow-audit-regressions.test.ts tests/group-land-fx.test.ts tests/game-view-decoupling.test.ts tests/scene-vfx.test.ts tests/idle-hint.test.ts tests/bead-material-feedback.test.ts tests/flow-modifiers.test.ts tests/e4-e6-locate-and-guide-ui.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`feedback-fx.ts <= 850L`、3 新子模块均达行数上限、定向 10 套件全绿、`pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL。
