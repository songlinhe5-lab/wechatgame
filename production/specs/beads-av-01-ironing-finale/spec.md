# Beads AV-01 过关 3 段式「烫熨融合成型」收尾演出 Spec

- **Feature**: `beads-av-01-ironing-finale`
- **Task ID**: `WXG-T-1164`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`
- **Base Commit**: `0feba30cfd9839f7f0076063d0a86210aefae2a7`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（§3.6、§3.8、Track C `TODO-AV-01`）
  - `games/beads/design/gdd/systems-index.md §3`（冻结常量唯一真源：`BEAD_PITCH = 32`、`BEAD_CELL = 30`、`AUDIO_CLIP_TOTAL = 20`）
  - `games/beads/design/ux/ux-spec.md §3.4 & §5`
  - `games/beads/design/art/specs/assets-spec.md §1.6.4` & `games/beads/design/art/specs/tint-mask-asset-spec.md`
  - `docs/architecture/control-manifest.md`（L1–L5 红线、热路径零分配）
  - `knowledge/` 同域教训：`K-046`、`K-052`、`K-082`、`K-110`、`K-114`、`K-167`、`K-190`、`K-243`

## 1. Why

现网 `level-clear` 过关仅以 `WAVE_MS = 800` 执行单峰逐列跳动即打开居中结算木牌，未体现线下拼豆“隔助烫纸熨烫 → 珠孔消融与缝隙闭合 → 揭纸轻抬定型”的核心仪式感；同时 `PhaseRouteBinder.syncPhase` 在进入 `level-clear` 当帧即推入带 `scrimAlpha` 的 `clear` 路由，导致动画窗内盘面过早被半透黑罩压暗（见 `beads-game.ts:2687` 与 `phase-route-binder.ts:153`）。

本单按用户拍板（Q1–Q4 全选推荐案 A）落地 **3 段式 1400ms 烫熨融合成型演出**（零新增贴图、零自定义 Shader）：
1. 复用现有 `waveProgress` 与末珠触底点火门（`_wavePending` 等最后飞行珠落地才启播），不新增 `BeadsPhase`；
2. 保留 `WAVE_MS = 800`、`AUDIO_CLIP_TOTAL = 20`、`DEFAULT_PALETTE` 与居中 `ClearPanel`（Figma `269:44`）版式不变；
3. 全程 0–300–1050–1400ms 期间抑制 `clear:scrim` 蒙版；300ms 起支持任意点击快进至定型展示态且防穿透误触面板按钮；`reduceMotion` 走 400ms 静态暖光晕与平滑去缝且随时可跳过。

## 2. What Changes

- `games/beads/design/ux/ux-spec.md` & `games/beads/design/art/specs/assets-spec.md`：先行对齐过关庆祝 1400ms 3 段式时序、400ms D1 退化与双端融合口径。
- `games/beads/src/config/tuning/motion.ts`（及 `tuning.ts` 导出）：保留 `WAVE_MS = 800` 不动，新增 `IRON_*` 常量并令 `CLEAR_PANEL_DELAY_MS = IRON_FINALE_MS`。
- `games/beads/src/view/scene-vfx.ts`：新增零分配纯函数 `ironFinaleEnvelope` 与 `ironCellFuseProgress`。
- `games/beads/src/game/state.ts` & `snapshot-shards.ts`：在 `BeadsSnapshot` 新增 `ironFused: boolean` 并登记进 `FX_SHARD_FIELDS`。
- `games/beads/src/game/beads-game/board-camera-controller.ts`：扩展 `'finale'` 相机补间，`tweenToFit(durationMs)`、`snapFinale()`，非 playing 下放行 `'finale'`。
- `games/beads/src/game/beads-game/feedback-fx.ts`：扩展 `FeedbackFxHost` 回调、`stepWave` 三段音震触发点、`canSkipWave()` / `skipWave()`、`ironFused` 与 `reduceMotion` 400ms 时钟。
- `games/beads/src/game/beads-game.ts`：接入回调（`tweenToFit` / `AUDIO_CLIP_DISSOLVE@0.65` / `AUDIO_CLIP_CLEAR` + `haptic('success')`）、进 `level-clear` 清选区并统一 `startWave()`、快进点击拦截与防穿透。
- `games/beads/src/ui/phase-route-binder.ts` & `beads-shell.ts`：`syncPhase` 增 `clearPanelVisible = true` 参数，仅面板可见时压入 `clear` 蒙版路由。
- `games/beads/src/view/play-page.ts`：在 `waveProgress > 0 || ironFused` 时实现 Canvas2D + Cocos tint-blit 双端逐格融合（`holeless` + `hideHole` + `drawInset → 0` + `size → gridPitch + TILE_BLEED * 2`）、暖白助烫纸扫光与星屑；静态默认帧零新增图元。
- `games/beads/tests/iron-finale.test.ts`（新增）及 `scene-vfx.test.ts` / `confetti.test.ts` / `ui-golden.json`：覆盖 S1–S4、同步回归断言、官方重抓 `clear` 金样。

## 3. 接口、数据与数值契约

### 3.1 `games/beads/src/config/tuning/motion.ts`（经 `tuning.ts` 导出）
- **保持不变**：`export const WAVE_MS = 800;`（`COLOR_WAVE_MS = 400`、`COLOR_WAVE_SWEEP_MS = 800`、`waveWindowMs` 均不受影响）。
- **新增常量**（均进 `tuning/motion.ts`，禁止裸字面量）：
  - `export const IRON_FINALE_MS = 1400;`
  - `export const IRON_STAGE1_MS = 300;`
  - `export const IRON_STAGE2_START_MS = IRON_STAGE1_MS;`（`300`）
  - `export const IRON_STAGE2_END_MS = 1050;`
  - `export const IRON_STAGE3_START_MS = IRON_STAGE2_END_MS;`（`1050`）
  - `export const IRON_STAGE3_END_MS = IRON_FINALE_MS;`（`1400`）
  - `export const IRON_CELL_FUSE_MS = 120;`
  - `export const IRON_SKIP_UNLOCK_MS = IRON_STAGE1_MS;`（`300`）
  - `export const IRON_REDUCE_MOTION_MS = 400;`
  - `export const IRON_LIFT_PEAK_SCALE = 1.04;`
  - `export const IRON_PAPER_BASE_ALPHA = 0.22;`
  - `export const IRON_PAPER_EDGE_ALPHA = 0.55;`
  - `export const IRON_SPARKLE_COUNT = 8;`
  - `export const IRON_STEAM_AUDIO_RATE = 0.65;`
- **修改延迟门**：`export const CLEAR_PANEL_DELAY_MS = IRON_FINALE_MS;`

### 3.2 `games/beads/src/view/scene-vfx.ts`（纯函数、热路径零分配）
- **导出类型与函数**：
  ```ts
  export interface IronFinaleState {
    active: boolean;
    stage: 0 | 1 | 2 | 3;
    elapsedMs: number;
    sweepProgress: number;
    paperAlpha: number;
    liftScale: number;
    sparkleProgress: number;
  }

  export function ironFinaleEnvelope(
    progress: number,
    reduceMotion: boolean,
    out: IronFinaleState,
  ): void;

  export function ironCellFuseProgress(
    row: number,
    col: number,
    rows: number,
    cols: number,
    elapsedMs: number,
    reduceMotion: boolean,
  ): number;
  ```
- **语义钉死**：
  - `ironFinaleEnvelope` 无条件覆写 `out` 全部 7 个字段（零跨帧粘连）：
    - `progress <= 0`：`active = false, stage = 0, elapsedMs = 0, sweepProgress = 0, paperAlpha = 0, liftScale = 1, sparkleProgress = 0`。
    - `reduceMotion === true`：`p = clamp(progress, 0, 1)`，`active = true, stage = 2, elapsedMs = p * IRON_REDUCE_MOTION_MS, sweepProgress = p, paperAlpha = IRON_PAPER_BASE_ALPHA * Math.sin(Math.PI * p), liftScale = 1, sparkleProgress = 0`。
    - 正常：`elapsedMs = clamp(progress, 0, 1) * IRON_FINALE_MS`，`active = true`：
      - `< 300`：`stage = 1, sweepProgress = 0, paperAlpha = 0, liftScale = 1, sparkleProgress = 0`。
      - `300..<1050`：`stage = 2, sweepProgress = (elapsedMs - 300) / 750, paperAlpha = IRON_PAPER_BASE_ALPHA * Math.sin(Math.PI * sweepProgress), liftScale = 1, sparkleProgress = 0`。
      - `>= 1050`：`stage = 3, sweepProgress = 1, paperAlpha = 0, p3 = clamp((elapsedMs - 1050) / 350, 0, 1), liftScale = 1 + (IRON_LIFT_PEAK_SCALE - 1) * Math.sin(Math.PI * p3), sparkleProgress = p3`。
  - `ironCellFuseProgress`：
    - `reduceMotion === true`：`clamp(elapsedMs / IRON_REDUCE_MOTION_MS, 0, 1)`。
    - 正常：`d = (row + col) / Math.max(1, rows + cols - 2)`，`travelSpan = IRON_STAGE2_END_MS - IRON_STAGE2_START_MS - IRON_CELL_FUSE_MS`（`630`），`tArrive = IRON_STAGE2_START_MS + d * travelSpan`，返回 `clamp((elapsedMs - tArrive) / IRON_CELL_FUSE_MS, 0, 1)`。

### 3.3 `state.ts` & `snapshot-shards.ts`
- `BeadsSnapshot` 新增 `ironFused: boolean`（`createSnapshot()` 初值 `false`）。
- `FX_SHARD_FIELDS` 登记 `'ironFused'`（`tests/snapshot-shards.test.ts` 必全绿）。
- 复用 `waveProgress: number`（激活期 `0..1`，非激活期 `0`）。

### 3.4 `board-camera-controller.ts`
- `CameraTweenKind` 扩展为 `'focus' | 'panorama' | 'return' | 'target' | 'finale' | null`。
- 新增方法：
  - `tweenToFit(durationMs: number): void`：清除滑行（`_clearGlide()`）、全景/记忆/屏外箭头标记；目标取 `computeFitZoom(cols, rows, this._host.grid.contentColSpan())` 与 `offsetX = 0, offsetY = 0` 并经 `clampCamera` 夹紧；若 `this._host.reduceMotion || durationMs <= 0` 直接 `_snapFocus()`，否则以 `kind = 'finale'` 启动 `durationMs / 1000` 补间。
  - `snapFinale(): void`：若 `this._focusActive && this._tweenKind === 'finale'`，调用 `this._snapFocus()`。
- `_advanceFocus(dt)`：仅当 `!this._host.playing && this._tweenKind !== 'finale'` 时才直接 `_snapFocus()`；`'finale'` 允许在 `level-clear` 非 playing 相位逐帧推进。

### 3.5 `feedback-fx.ts` & `beads-game.ts`
- `FeedbackFxHost` 新增可选回调：`onWaveBegin?: () => void;`、`onIronSteam?: () => void;`、`onIronDing?: () => void;`。
- `FeedbackFx` 合同：
  - `startWave()` 统一走 `_wavePending = true`（含 `reduceMotion`，总时长按 `reduceMotion ? IRON_REDUCE_MOTION_MS : IRON_FINALE_MS`），重置 `_ironSteamFired` / `_ironDingFired` / `_ironFused`；无在飞珠则当帧 `_beginWave()`。
  - `_beginWave()` 触发 `this._host.onWaveBegin?.()`。
  - `stepWave(dt)` 推进 `_waveElapsedMs`；非 `reduceMotion` 下在 `_waveElapsedMs >= IRON_STAGE2_START_MS` 触发一次 `onIronSteam`、在 `_waveElapsedMs >= IRON_STAGE2_END_MS` 触发一次 `onIronDing` 并置 `_ironFused = true`；到点时保证 `onIronDing` 至少触发一次、置 `_ironFused = true`、`_waveElapsedMs = -1`。
  - 新增 `get ironFused(): boolean`、`canSkipWave(): boolean`（`!_wavePending && _waveElapsedMs >= 0 && (_host.reduceMotion || _waveElapsedMs >= IRON_SKIP_UNLOCK_MS)`）、`skipWave(): boolean`（命中则置 `_ironFused = true`、`_waveElapsedMs = -1`、补触发未响的 `onIronDing` 并返回 `true`）。
  - `cancelWave()` 与 `resetForLevel()` 同步清零 `_ironFused` / `_ironSteamFired` / `_ironDingFired`。
  - `projectToSnapshot(s)` 用当前激活时长作分母输出 `s.waveProgress`（无则 `0`），并写 `s.ironFused = this._ironFused`。
- `BeadsGame` 接线：
  - 构造 `FeedbackFxHost`：`onWaveBegin: () => self._board.tweenToFit(IRON_STAGE1_MS)`、`onIronSteam: () => self._sfx(AUDIO_CLIP_DISSOLVE, IRON_STEAM_AUDIO_RATE)`、`onIronDing: () => { self._sfx(AUDIO_CLIP_CLEAR); self._haptic('success'); }`。
  - `level-clear` `onEnter`：清空托盘与盘面选中/锚（`self._tray.clearSelection()` + 盘面选区归零，确保 Focus Dim 与状态环即刻消隐），且 **无论是否 `reduceMotion`** 一律 `game._fx.startWave(); game._clearPanelPending = true;`。
  - `_stepLevelClear(dt)`：`_clearPanelPending && !this._fx.waveActive` 时开面板、仅 `!this._settings.values.reduceMotion` 时 `this._fx.startConfetti()`、播 `AUDIO_CLIP_PANEL_IN`。
  - `_routeTap(x, y)` `case 'level-clear'`：若 `this._clearPanelPending` 为真，调用 `this._fx.skipWave()`——成功则 `this._board.snapFinale()`、`_clearPanelPending = false`、开 `_clearPanel`、条件 `startConfetti()`、播 `AUDIO_CLIP_PANEL_IN`、`_consumedTap = true`；否则 `_consumedTap = false`；**直接 `return`**，绝不穿透到 `ClearPanel` 按钮热区。

### 3.6 `phase-route-binder.ts` & `beads-shell.ts`
- `PhaseRouteBinder.syncPhase(phase: BeadsPhase, mode: GameMode, clearPanelVisible = true): void`：当 `phase === 'level-clear' && !clearPanelVisible` 时 `want = null`（演出期间不推入 `clear` 模态容器与 `clear:scrim` 暗罩）。
- `beads-shell.ts` 两处（`setPanelPresenter` 与 `buildRenderModel`）调用 `syncPhase` 时传入 `this.play.clearPanel.visible`。

### 3.7 `games/beads/src/view/play-page.ts`（双端一致与色表零变更）
- 在格循环外预分配 `ironState: IronFinaleState`（热路径零堆分配）。
- **静态默认门**：当 `snap.waveProgress === 0 && !snap.ironFused` 时，走零分叉快路径，**不改动现有图元数与命令流**。
- **演出/定型期**（`snap.waveProgress > 0 || snap.ironFused`）：
  - 若 `snap.waveProgress > 0` 调用 `ironFinaleEnvelope(snap.waveProgress, snap.reduceMotion, ironState)`；否则 `ironState` 归 `active=false, liftScale=1`。
  - 计算盘面中心 `(boardCx, boardCy)` 与整体轻抬缩放 `boardScale = ironState.active ? ironState.liftScale : 1`。
  - 逐 filled 格 `(i, j)`：`fuseP = snap.ironFused ? 1 : (ironState.active ? ironCellFuseProgress(i, j, snap.gridRows, snap.gridCols, ironState.elapsedMs, snap.reduceMotion) : 0)`。当 `fuseP > 0`：
    - `draft.maskGauge = 'holeless'`、`draft.hideHole = true`、`draft.drawInset = beadDrawInset * (1 - fuseP)`；
    - `baseSize = snap.gridCell + (snap.gridPitch + TILE_BLEED * 2 - snap.gridCell) * fuseP`、`draft.size = baseSize * boardScale`；
    - 绘制坐标同步按 `(boardCx, boardCy)` 乘 `boardScale`（保证 Cocos tint-blit 臂与 Canvas2D 矢量臂同步实现 `30→33px` 无缝融合与段 3 `1.04×` 轻抬）；
    - `boardScale !== 1` 时 `drawTargetTile` 中心与边长同乘 `boardScale`，且当 `boardScale > 1 || fuseP >= 0.5` 时跳过底层 `drawBoardOutline` / `drawEmptySocket`，防止未融合底框露边。
  - **助烫纸光带（段 2）**：在盘面珠绘制之后，使用既有 `palette.panel`（经 `withAlpha(..., ironState.paperAlpha)`，⛔ 不改 `DEFAULT_PALETTE`）绘全盘暖白底罩 `rect`；非 `reduceMotion` 下再绘一条沿 45° 斜穿盘面矩形的暖白扫光锋线 `polygon`（α `IRON_PAPER_EDGE_ALPHA`）。
  - **星屑（段 3）**：非 `reduceMotion` 且 `ironState.stage === 3` 时，围绕盘面外缘按黄金角确定性绘制 `IRON_SPARKLE_COUNT` 枚小星屑（复用 `palette.woodSheen` / `palette.clearRewardInk`，禁用 `Math.random()`）。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界。

### 允许新增
- `games/beads/tests/iron-finale.test.ts`

### 允许修改
- `games/beads/design/ux/ux-spec.md`
- `games/beads/design/art/specs/assets-spec.md`
- `games/beads/src/config/tuning/motion.ts`
- `games/beads/src/config/tuning.ts`（仅当需要显式再导出新增常量时）
- `games/beads/src/view/scene-vfx.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/ui/phase-route-binder.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/tests/scene-vfx.test.ts`
- `games/beads/tests/confetti.test.ts`
- `games/beads/tests/__fixtures__/ui-golden.json`（仅经官方 `ui-golden-capture.ts` 重抓，仅允许 `clear` 场景变动）
- `games/beads/cocos/assets/scripts/game/**`（仅经 `pnpm run framework:sync` 生成）
- `ctx/{index.json,BUDGET.md,hot-files.md}`、`memory/INDEX.md`（仅经 `pnpm run ctx:build` 生成）
- `production/specs/beads-av-01-ironing-finale/tasks.md`
- `production/specs/beads-av-01-ironing-finale/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `games/beads/src/systems/clear-panel.ts`（Q1=A：保持 Figma `269:44` 居中木牌不变）
- ⛔ `games/beads/src/view/palette.ts` 的 `DEFAULT_PALETTE` 键与色值
- ⛔ `games/beads/design/gdd/systems-index.md §3`（Q2/Q3=A：冻结常量零修改）
- ⛔ `games/beads/tests/__fixtures__/wxg-t-211-s3-seal.json`（静息封箱基线零漂移）
- ⛔ `packages/framework/**` 与 `games/breakout/**`
- ⛔ 工作区既有未提交脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`，按 K-243 不碰不暂存）

## 5. Out of Scope（明确不做）

- ❌ `TODO-AV-02`（真实 ASMR 采样音效资产替换及 `AUDIO_CLIP_TOTAL` 20→22 变更）
- ❌ `TODO-MT-01/02`（主菜单拼豆展厅与成品分享海报导出）
- ❌ 将 `ClearPanel` 改版下移或改动按钮几何
- ❌ 新增任何 PNG/WebP 纹理或自定义 Cocos Shader

## 6. 验收场景（WHEN / THEN）

### Scenario S1: 正常 3 段式路径与末珠触底点火门
- **WHEN** 相机处于放大偏移动态且存在最后一颗在途飞珠时完成最后一格填色进入 `level-clear`
- **THEN**
  1. 末珠尚未触底前 `waveProgress === 0`、`clearPanelVisible === false`，`PhaseRouteBinder` 栈顶不含 `'clear'`（无半透黑蒙版）；
  2. 末珠触底后进入段 1（`0–300ms`），选区与 Focus Dim 清零，相机平滑补间回 `fitZoom` 居中；
  3. 进入段 2（`300–1050ms`），`AUDIO_CLIP_DISSOLVE` 以 `0.65` 倍率触发 1 次，助烫纸暖白底罩与 45° 扫光锋线渲染，被扫过格切为 `maskGauge: 'holeless'`、`hideHole: true`、`drawInset → 0` 且边长渐胀至 `gridPitch + TILE_BLEED * 2`（Canvas2D 矢量臂与注入 tint-blit 臂均需断言）；
  4. 越过 `1050ms` 时触发 1 次 `AUDIO_CLIP_CLEAR` + `haptic('success')` 并置 `ironFused = true`，进入段 3（`1050–1400ms`）整体 `1.00 → 1.04 → 1.00` 轻抬并出 `IRON_SPARKLE_COUNT` 星屑；
  5. 到达 `1400ms` 时打开 `ClearPanel`、武装彩带与 `AUDIO_CLIP_PANEL_IN`，且 `ironFused` 在木牌下保持 `true`。

### Scenario S2: 300ms 后点击快进与防穿透
- **WHEN** 在 `150ms` 点击屏幕，随后在 `400ms` 点击 `ClearPanel` 主钮坐标，再于面板打开后再次点击该按钮
- **THEN**
  1. `150ms` 点击被忽略，演出继续，`clearPanelVisible === false`；
  2. `400ms` 点击立即将相机吸附到 `fitZoom`、置 `ironFused = true`、补齐 `AUDIO_CLIP_CLEAR` + `haptic('success')` 1 次并打开 `ClearPanel` + `AUDIO_CLIP_PANEL_IN`，且该次点击消费完毕、**不得触发** `next`/`retry`/`menu`；
  3. 面板打开后的下一次点击正常触发 `ClearPanel` 按钮。

### Scenario S3: `reduceMotion`（D1）退化路径
- **WHEN** 开启 `reduceMotion` 后通关
- **THEN** 相机 0ms 瞬时复位到 `fitZoom`，在 `400ms` 内呈现静态暖光晕与均匀去缝（无 45° 移动光带 polygon、`liftScale === 1`、无星屑、无彩带），`400ms` 到点或期间任意点击立即打开 `ClearPanel` 且防穿透。

### Scenario S4: 边界、异常清理与零漂移守卫
- **WHEN** ① `1×1` 极小盘与 `48×48` 大盘运行烫熨曲线；② 从 `level-clear` 切出（`retryLevel` / `advanceAfterClear` / `openMenu`）；③ 在静态 `playing` 帧渲染并核对单色波浪常量
- **THEN**
  1. `1×1`（`rows + cols - 2 === 0`）无 `NaN`/`Infinity`，`48×48` 在 `1050ms` 时末格 `(47, 47)` `fuseP === 1`；
  2. 离开 `level-clear` 后 `ironFused === false`、`waveProgress === 0`；
  3. `bead-style-seal.test.ts` 零改动通过，`ui-golden` 除 `clear` 外其余 10 帧零漂移，`COLOR_WAVE_MS === 400`、`COLOR_WAVE_SWEEP_MS === 800` 不变。
