/**
 * F5a · 核心系统依赖对象装配（WXG-T-1408）：原构造区 L899–1145 的
 * SolverFx / GameSettings / FeedbackFx / BoardCamera / HudRouter / BoardTapRouter /
 * ControlMap / PanelRouter 依赖字面量逐行迁出（`self.`/`this.` → `t.`）。
 * ProgressiveControlMap 的后两个箭头参数留宿主构造。
 */

import { applyMaterialAudioRate, applyMaterialVolume, hapticForBatchImpact, resolveBeadMaterialFeedback } from '../../../config/bead-material-feedback.js';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../../config/ad-placements.js';
import { AUDIO_CLIP_CLEAR, AUDIO_CLIP_COLOR_COMPLETE, AUDIO_CLIP_IRON_STEAM, AUDIO_CLIP_PLACE, AUDIO_CLIP_TRAY_LAND, AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL, AUDIO_TRAY_LAND_FIRST_RATE, AUDIO_TRAY_LAND_LAST_RATE, AUDIO_TRAY_LAND_MIN_INTERVAL, placeCadenceForBatch, placeVolumeForRate, samplePentatonicRate } from '../../../config/tuning/audio.js';
import { IMPACT_TIER_BIG_MIN } from '../../../config/tuning/motion-flight.js';
import { trayTopY } from '../../../config/tuning/board-tray.js';
import { IRON_STAGE1_MS } from '../../../config/tuning/motion-wave.js';
import { VFX_EVENT_BUS_TOPIC } from '../../../config/vfx-events.js';
import type { BoardAnchor, BoardTapRouterHost } from '../board-tap-router.js';
import type { PausePanel, PausePanelAction } from '../../../systems/pause-panel.js';
import type { SolverFxHost } from '../solver-fx-queue.js';
import type { GameSettings, GameSettingsHost } from '../game-settings.js';
import type { FeedbackFx, FeedbackFxHost } from '../feedback-fx.js';
import type { BoardCameraController, BoardCameraHost } from '../board-camera-controller.js';
import type { HudRouterHost } from '../hud-router.js';
import type { ControlMap, ControlMapHost } from '../control-map.js';
import type { PanelRouterHost } from '../panel-router.js';
import type { ClearPanel } from '../../../systems/clear-panel.js';
import type { BeadConservation } from '../bead-conservation.js';
import type { BeadsEvents, ReplayCommandArgs, ReplayCommandType } from '../../beads-game-types.js';
import type { FinishPanel } from '../../../systems/finish-panel.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { IdleHintPick } from '../../../systems/idle-hint.js';
import type { InputRouter } from '../input-router.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { GameServices, SaveManager, StateMachine } from '@wxgame/framework';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { BeadsPhase, BeadsSnapshot, GameMode } from '../../state.js';
import type { PowerupCoordinator } from '../powerup-coordinator.js';
import type { BeadsSave } from '../../save-schema.js';
import type { SprintSettlePanel } from '../../../systems/sprint-settle.js';
import type { Tray } from '../../../entities/tray.js';
import type { BeadsPalette } from '../../../view/palette.js';
import type { AllPowerupType, PowerupLevel, PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { GridLayout } from '../../../config/tuning/board-camera.js';
import type { RunStatePlay } from '../run-state-play.js';
import type { RunStateProgress } from '../run-state-progress.js';
import type { RunStateSession } from '../run-state-session.js';

/**
 * CoreSystemsWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface CoreSystemsWiringTarget {
  _play: RunStatePlay;
  _progress: RunStateProgress;
  _session: RunStateSession;
  _advanceAfterClear(): void;
  _applyPanelAction(action: PausePanelAction): void;
  _armDeniedFx(row: number, col: number): void;
  _armDirectFillHintForColor(color: number, fromRow: number, fromCol: number): void;
  _armPlaceActionBeat(row: number, col: number, batchId: number, pushedFlight: boolean, placedCount: number, isDirectFill: boolean): void;
  _armSmartSelect(path: number, refRow: number, refCol: number, color: number, mask?: number): void;
  _board: BoardCameraController;
  _boardSelected: BoardAnchor | null;
  _cancelSelectionOnVoid(tapX?: number, tapY?: number): boolean;
  _capsuleBottom: number;
  _castFreezeRemainingSec: number;
  _clearPanel: ClearPanel;
  _completeStage(): void;
  _confirmAction: 'menu' | 'restart';
  _conservation: BeadConservation;
  _consumedTap: boolean;
  _controls: ControlMap;
  _countAction(ok: boolean): boolean;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _failConfirming: boolean;
  _finishPanel: FinishPanel;
  _fx: FeedbackFx;
  _grid: BeadGrid;
  _hasEmptyOfColor(color: number): boolean;
  _hourglassSlotEnabled: boolean;
  _activePowerupSlots: [AllPowerupType, AllPowerupType, AllPowerupType];
  _hudDy(): number;
  _idleHintCount: number;
  _idlePicks: IdleHintPick[];
  _input: InputRouter;
  _isArcFinalIndex(index: number): boolean;
  _isReplayAvailable?: () => boolean;
  _lastValidActionMs: number;
  _layout: GridLayout;
  _levelIndex: number;
  _levels: readonly BeadsLevelRaw[];
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _mode: GameMode;
  _noteBlindTap(): void;
  _noteWrongTap(): void;
  _onMenuRequest?: () => void;
  _onOnboardingDirectFill(placedCount: number): void;
  _onPlaceBatchLanded(batchId: number, row: number, col: number): void;
  _onReplayRequest?: () => void;
  _onSaveWritten?: () => void;
  _ownsSkin?: (skinId: string) => boolean;
  _ownsVfxTheme?: (vfxThemeId: string) => boolean;
  _panel: PausePanel;
  _pendingBuy: AllPowerupType | null;
  _placeSelected(row: number, col: number): boolean;
  _powerupBarVisible: boolean;
  _powerupCoord: PowerupCoordinator;
  _recomputeLayout(): void;
  _reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void;
  _requestPause(intent: 'manual' | 'system'): void;
  _resetLevelForArtifact(): void;
  _reviveAvailable(): boolean;
  _runClockMs: number;
  _safeTop: number;
  _save: SaveManager<BeadsSave> | null;
  _services: GameServices | null;
  _setFailConfirming(yes: boolean): void;
  _settings: GameSettings;
  _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void;
  _share(): void;
  _snapshot: BeadsSnapshot;
  _sprintSettle: SprintSettlePanel;
  _startSprintRun(): void;
  _tray: Tray;
  _trayCanExpand(): boolean;
  _trayDrawRows(): number;
  _triggerTrayFullAlert(): void;
  calmOfferAvailable: boolean;
  clearDoubleAvailable: boolean;
  closeFinish(): boolean;
  enterNextArc(): boolean;
  locateSelectedTrayTarget(): void;
  openDailyRank(): void;
  openLevelRank(): void;
  palette: BeadsPalette;
  requestDoubleCoins(): boolean;
  requestHourglassFromHud(): boolean;
  requestRevive(): boolean;
  requestTrayExpand(): boolean;
  restartRun(): boolean;
  retrieveSelectedGroup(): boolean;
  retryLevel(calmMode?: boolean): boolean;
  selectBoardBead(row: number, col: number, soft?: boolean): boolean;
  selectTraySlot(slot: number, soft?: boolean): boolean;
  startNormal(): void;
  takeOverFromBot(): boolean;
  triggerLocateHint(): boolean;
  usePowerup(type: PowerupType, levelOverride?: PowerupLevel): boolean;
}

export function buildSolverFxHost(t: CoreSystemsWiringTarget): SolverFxHost {
  return {
    get phase() { return t._machine.current; },
    get mode() { return t._play._mode; },
    solveMisplaced(row, col, fx, step) { return t._powerupCoord.solveMisplaced(row, col, fx, step); },
    isGridComplete() { return t._grid.isComplete(); },
    completeStage() { t._completeStage(); },
    transitionToClear() { t._machine.transition('level-clear'); },
    onVisualWaveImpact(row, col, colorIdx, waveIdx, waveTotal) {
      t._fx.registerCellImpact(row, col, colorIdx);
      const profile = resolveBeadMaterialFeedback(t._settings.values.beadStyle);
      const isLast = waveIdx >= waveTotal - 1;
      const finalRate = applyMaterialAudioRate(samplePentatonicRate(waveIdx), profile.place.rateMul);
      t._sfx(AUDIO_CLIP_PLACE, {
        rate: finalRate,
        minInterval: isLast ? 0 : 0.04,
        volume: applyMaterialVolume(profile.place.volumeMul * placeVolumeForRate(finalRate) * (isLast ? AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL : 1)),
      });
      if (isLast && waveTotal >= 3) t._emit('haptic:trigger', { kind: 'medium' });
      else if (waveIdx === 0) t._emit('haptic:trigger', { kind: 'light' });
    },
  };
}

export function buildGameSettingsHost(t: CoreSystemsWiringTarget): GameSettingsHost {
  return {
    get save() { return t._progress._save; },
    get services() { return t._services; },
    applyPalette(tokens) { t.palette = tokens; },
    emitVibrate(on) { t._emit('settings:vibrate', { on }); },
    // `[WXG-T-363]` 买断门：拥有态只经本口子读 shell 的 `MetaState`（⛔ 本类不存副本）。
    ownsSkin: t._progress._ownsSkin,
    ownsVfxTheme: t._progress._ownsVfxTheme,
    onSaveWritten: t._progress._onSaveWritten,
  };
}

export function buildFeedbackFxHost(t: CoreSystemsWiringTarget): FeedbackFxHost {
  return {
    get playing() { return t._machine.current === 'playing'; },
    get reduceMotion() { return t._settings.values.reduceMotion; },
    // [WXG-T-1147 · TODO-FLOW-02] 触底拍：声跟真实触底帧（五声音阶变调 + 0.035 抽稀地板），
    // 触觉跟节拍（首拍 / 每 2 颗 / 末拍 light）。
    // `[WXG-T-1154 · P0-3]` 末珠拍 `minInterval: 0` 强制放行 ⇒ 末音严格卡在末珠触底帧。
    // `[WXG-T-1167 · TODO-AV-04]` 实时读 `beadStyle`：倍频/音量按材质表调制（同局切换
    // 下一拍即生效）；触觉改由 `hapticForBatchImpact` 按批规模阶梯升格（大批末拍 `medium`，
    // ⛔ 绝不 `heavy`）与材质步幅驱动（`facet-4` 小/中批 ⇒ 逐字等价旧 `vibrate` 节拍，S4①）。
    // ⛔ 禁对象 spread 构造 opts（check:es5spread）。
    placeBeat(rate, _vibrate, lastInBatch, order, batchSize) {
      const profile = resolveBeadMaterialFeedback(t._settings.values.beadStyle);
      // [WXG-T-1194 · v2.17] 高音等响度微减益：随 rate 升高 volume 单调不增
      // （`placeVolumeForRate(finalRate)`），材质音量乘子叠乘后经 `applyMaterialVolume` 钳位。
      // [WXG-T-1286 · v2.24] 大批末拍叠 `AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL`（1.12）重音，
      // 经 `applyMaterialVolume` 钳 `[0.5, 1.0]` 防爆音；抽稀地板改自适应
      // `placeCadenceForBatch(batchSize).minIntervalSec`（末拍仍 `0` 强制放行）。
      const finalRate = applyMaterialAudioRate(rate, profile.place.rateMul);
      const size = batchSize ?? 1;
      const lastAccent =
        lastInBatch === true && size >= IMPACT_TIER_BIG_MIN ? AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL : 1;
      t._sfx(AUDIO_CLIP_PLACE, {
        rate: finalRate,
        minInterval: lastInBatch ? 0 : placeCadenceForBatch(size).minIntervalSec,
        volume: applyMaterialVolume(
          profile.place.volumeMul * placeVolumeForRate(finalRate) * lastAccent,
        ),
      });
      const kind = hapticForBatchImpact(order ?? 0, lastInBatch === true, batchSize ?? 1, profile);
      if (kind !== null) t._emit('haptic:trigger', { kind });
    },
    // [WXG-T-1165 · TODO-AV-02] 单色齐备引爆帧：专属 `sfx_color_complete`（Fmaj9 马林巴，
    // ⛔ 不再复用 `combo_t3`）+ medium 触觉。
    colorCueClimax() {
      t._sfx(AUDIO_CLIP_COLOR_COMPLETE);
      t._emit('haptic:trigger', { kind: 'medium' });
    },
    // [WXG-T-1164 · TODO-AV-01] 烫熨三段落点：段1 起播 = 相机复位补间；段2 起点 = 热烫音；
    // 段2 终点/快进 = "叮" + success 震动。
    // [WXG-T-1165 · TODO-AV-02] 热烫音转正 = 专用 `sfx_iron_steam` 原速（旧借
    // `sfx_dissolve@0.65` 在 200ms 上限下仅 ≈308ms 提前断尾，已撤）。
    onWaveBegin() {
      t._board.tweenToFit(IRON_STAGE1_MS);
    },
    onIronSteam() {
      t._sfx(AUDIO_CLIP_IRON_STEAM);
    },
    onIronDing() {
      t._sfx(AUDIO_CLIP_CLEAR);
      t._emit('haptic:trigger', { kind: 'success' });
    },
    // [WXG-T-1286 · spec §3.3] 末珠真实触底帧引爆待点火动作拍连击（与触底拍/冲击环同帧）。
    onPlaceBatchLanded(batchId, row, col) {
      t._onPlaceBatchLanded(batchId, row, col);
    },
    // `[WXG-T-1290 · spec §3.3]` 取回触槽拍 `sfx_tray_land`（与落子音阶 `placeBeat` 硬隔离，
    // ⛔ 不碰音阶基准）。首颗 `AUDIO_TRAY_LAND_FIRST_RATE`（0.98）允许 40ms 地板限流，
    // 末颗 `AUDIO_TRAY_LAND_LAST_RATE`（1.04）透传 `minInterval: 0` 强放行卡末珠触底帧。
    // ⛔ 禁对象 spread 构造 opts（check:es5spread）。
    trayLandBeat(lastInBatch) {
      const profile = resolveBeadMaterialFeedback(t._settings.values.beadStyle);
      t._sfx(AUDIO_CLIP_TRAY_LAND, {
        rate: applyMaterialAudioRate(
          lastInBatch ? AUDIO_TRAY_LAND_LAST_RATE : AUDIO_TRAY_LAND_FIRST_RATE,
          profile.place.rateMul,
        ),
        volume: applyMaterialVolume(profile.place.volumeMul),
        minInterval: lastInBatch ? 0 : AUDIO_TRAY_LAND_MIN_INTERVAL,
      });
    },
    // `[WXG-T-1291 · spec §3.5-7]` 飞钟到达闹钟帧：广播到达事件（effects-dispatch 派发真采样 + light 触觉）。
    onTimeBonusFlyArrived() {
      t._emit('timer:bonus-arrived', {});
    },
    // `[WXG-T-1459]` GPU 光效全量事件转发至统一只读总线。
    emitVfx(ev) {
      t._services?.events.emit(VFX_EVENT_BUS_TOPIC, ev);
    },
  };
}

export function buildBoardCameraHost(t: CoreSystemsWiringTarget): BoardCameraHost {
  return {
    get grid() { return t._grid; },
    get layout() { return t._play._layout; },
    get reduceMotion() { return t._settings.values.reduceMotion; },
    get playing() { return t._machine.current === 'playing'; },
    selectedColor() {
      // `[WXG-T-1148 S2]` 低倍智能门读当前选中色：优先托盘组色，其次 board 锚色。⛔ 与路由侧选色取同一判据。
      if (t._play._tray.selectedSlot >= 0) return t._play._tray.selectedColor;
      const a = t._play._boardSelected;
      return a ? a.color : -1;
    },
    handleTap(x, y) { t._input.handleTap(x, y); },
    layoutChanged() { t._recomputeLayout(); },
    // [WXG-T-1173 · spec §3.6] 箭头腿直读锁存 picks（快照只写在带那几颗）。
    selectedIdleFired() { return t._play._selectedIdleFired; },
    idleHintCount() { return t._play._idleHintCount; },
    idleHintPick(i) { return t._idlePicks[i]!; },
    // `[WXG-T-1349 · spec §3.4]` 残局统一口径：全盘未归位需计入托盘持豆。
    trayHoldingCount() { return t._play._tray.holdingCount; },
    isAiming() { return t._fx.powerupVfx.aimingPowerup !== ''; },
    trayTopY() { return trayTopY(t._trayDrawRows()); },
    isPowerupBusy() { return t._fx.powerupVfx.aimingPowerup !== '' || t._fx.powerupFxActive || t._fx.powerupVfx.hourglassFxElapsedMs >= 0 || t._pendingBuy !== null; },
  };
}

export function buildHudRouterHost(t: CoreSystemsWiringTarget): HudRouterHost {
  return {
    get board() { return t._board; },
    get hudDy() { return t._hudDy(); },
    get safeTop() { return t._play._safeTop; },
    get capsuleBottom() { return t._capsuleBottom; },
    get mode() { return t._play._mode; }, // [WXG-T-1189] 禅意跳过道具卡/扩槽钮命中
    get trayExpanded() { return t._play._tray.expanded; },
    // [WXG-T-1189] 禅意锁 12 槽 / 未配扩槽广告位 ⇒ 扩槽钮不可见/不可点（Q2=A 双保险触摸腿）。
    get trayCanExpand() { return t._trayCanExpand(); },
    sfx(clipId: string) { t._sfx(clipId); },
    pauseManual() { t._requestPause('manual'); },
    takeOverFromBot() { return t.takeOverFromBot(); },
    usePowerup(type: PowerupType) { t.usePowerup(type); },
    requestExpand() { t.requestTrayExpand(); },
    // `[WXG-T-1206]` 免费「寻珠指路」：托管接管已在 route 内先行判定。
    triggerLocateHint() { return t.triggerLocateHint(); },
    // `[WXG-T-1349 · spec §3.5]` 钮可见门直读快照常驻面（同帧 `_syncSnapshot` 已投影；
    // 默认 `false` ⇒ 分支不可达）。⛔ 不在路由内重跑投影。
    get showLocateHint() { return t._snapshot.showLocateHint; },
    // `[WXG-T-1359 · spec §2.5/§3.1]` 道具栏可见门（真源 = `_powerupBarVisible`；隐藏期道具卡零误触）。
    get powerupBarVisible() { return t._play._powerupBarVisible; },
    get hourglassSlotEnabled() { return t._play._hourglassSlotEnabled; },
    get activePowerupSlots() { return t._play._activePowerupSlots; },
    get powerupAimingEnabled() { return t._play._powerupAimingEnabled; },
    requestAiming(type: PowerupType) { t._powerupCoord.requestAiming(type); },
    requestHourglassFromHud() { t.requestHourglassFromHud(); },
  };
}

export function buildBoardTapRouterHost(t: CoreSystemsWiringTarget): BoardTapRouterHost {
  return {
    get grid() { return t._grid; },
    get tray() { return t._play._tray; },
    get boardSelected() { return t._play._boardSelected; },
    setBoardSelected(anchor: BoardAnchor | null) { t._play._boardSelected = anchor; },
    get fx() { return t._fx; },
    get mode() { return t._play._mode; },
    emit(type, payload) { t._emit(type, payload); },
    checkConservation(op: string) { t._conservation.check(op); },
    completeStage() { t._completeStage(); },
    requestLevelClear() { t._machine.transition('level-clear'); },
    countAction(ok: boolean) { return t._countAction(ok); },
    reportCommand(type, args) { t._reportCommand(type, args); },
    placeSelected(row: number, col: number) { return t._placeSelected(row, col); },
    selectTraySlot(slot: number) { return t.selectTraySlot(slot); },
    selectBoardBead(row: number, col: number) { return t.selectBoardBead(row, col); },
    retrieveSelectedGroup() { return t.retrieveSelectedGroup(); },
    // [WXG-T-1205 · spec §3.5] 已选中托盘槽再点 ⇒ 雷达定位（零玩法写入/计量/录制）。
    locateSelectedTrayTarget() { t.locateSelectedTrayTarget(); },
    markConsumed() { t._play._consumedTap = true; },
    armDenied(row: number, col: number) { t._armDeniedFx(row, col); },
    armSmartSelect(path: number, refRow: number, refCol: number, color: number) {
      t._armSmartSelect(path, refRow, refCol, color);
    },
    hasEmptyOfColor(color: number) { return t._hasEmptyOfColor(color); },
    armDirectFillHintForColor(color: number, row: number, col: number) {
      t._armDirectFillHintForColor(color, row, col);
    },
    triggerTrayFullAlert() { t._triggerTrayFullAlert(); },
    // `[WXG-T-1349 · spec §3.6]` 出错/盲点轻提示计数腿 + 点 `void` 空白取消选中（宿主侧唯一实现）。
    noteWrongTap() { t._noteWrongTap(); },
    noteBlindTap() { t._noteBlindTap(); },
    cancelSelectionOnVoid(tapX?: number, tapY?: number) { return t._cancelSelectionOnVoid(tapX, tapY); },
    // `[WXG-T-1153 · TODO-FLOW-06]` 盘内直填退场门（直填 = 首次「体验盘内整片直填」完成）。
    // [WXG-T-1286 · spec §3.3] 同批回传动作拍锚点（末落格坐标 + 是否有飞行在途）。
    onDirectFillCompleted(placedCount: number, lastRow?: number, lastCol?: number, pushedFlight?: boolean) {
      if (placedCount > 0) t._play._lastValidActionMs = t._play._runClockMs; // `[WXG-T-1351]` 盘内直填有效操作刷新
      if (placedCount > 0) t._castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效操作即止短冻结
      t._onOnboardingDirectFill(placedCount);
      if (placedCount > 0 && t._play._mode === 'normal' && lastRow !== undefined && lastCol !== undefined) {
        t._armPlaceActionBeat(lastRow, lastCol, t._fx.activeBatchId, pushedFlight === true, placedCount, true);
      }
    },
  };
}

export function buildControlMapHost(t: CoreSystemsWiringTarget): ControlMapHost {
  return {
    get phase() { return t._machine.current; },
    get mode() { return t._play._mode; },
    get services() { return t._services; },
    get board() { return t._board; },
    get hudDy() { return t._hudDy(); },
    get safeTop() { return t._play._safeTop; },
    get capsuleBottom() { return t._capsuleBottom; },
    get trayExpanded() { return t._play._tray.expanded; },
    // [WXG-T-1189] 同 HudRouter 口径：禅意或未配广告位下扩槽钮热区与显隐一并失效。
    get trayCanExpand() { return t._trayCanExpand(); },
    get reviveAvailable() { return t._reviveAvailable(); },
    // §3.5 v2.23（从容一局，WXG-T-1270）：失败面板「从容一局」钮命中门（与视图同源）。
    get calmOfferAvailable() { return t.calmOfferAvailable; },
    // `[WXG-T-1191]` 结算 2× 钮与回放钮的命中门（与视图 `clearReplayAvailable` 同口径，冻结表索引位）。
    get clearDoubleAvailable() { return t.clearDoubleAvailable; },
    // [2026-12-25 用户裁定] 过关弹窗暂时屏蔽回放入口（与视图 `clearReplayAvailable` 同源关闭）。
    get replayAvailable() { return false; },
    get levelCount() { return t._levels.length; },
    get isLastLevel() { return t._play._levelIndex >= t._levels.length - 1; },
    get isArcFinalLevel() { return t._isArcFinalIndex(t._play._levelIndex); },
    // `[WXG-T-923]` 命中已不依赖布局（按钮固定几何）⇒ 本层不再需要 finish 范围字段。
    get panel() { return t._panel; },
    get clearPanel() { return t._clearPanel; },
    get finishPanel() { return t._finishPanel; },
    get sprintSettle() { return t._sprintSettle; },
    get buyConfirmOpen() { return t._pendingBuy !== null; },
    get buyConfirmAdUsable() { return t._powerupCoord.buyConfirmAdUsable(); },
    get hourglassSlotEnabled() { return t._play._hourglassSlotEnabled; },
    get activePowerupSlots() { return t._play._activePowerupSlots; },
    get powerupBarVisible() { return t._play._powerupBarVisible; },
    // `[WXG-T-1222]` 包 3：放弃确认态（hitUi / pressedButton 走 hitFailConfirm 含右上叉）。
    get failConfirming() { return t._session._failConfirming; },
    get assistAdUsable() { return isPlacementAdUsable(t._services, BEADS_AD_PLACEMENTS.botAssist); },
    get showLocateHint() { return t._snapshot.showLocateHint; },
  };
}

export function buildPanelRouterHost(t: CoreSystemsWiringTarget): PanelRouterHost {
  return {
    get mode() { return t._play._mode; },
    get reviveAvailable() { return t._reviveAvailable(); },
    // §3.5 v2.23（从容一局，WXG-T-1270）：失败面板透传资格门 + calm-retry 路由入口。
    get calmOfferAvailable() { return t.calmOfferAvailable; },
    retryLevelCalm() { t.retryLevel(true); },
    get failConfirming() { return t._session._failConfirming; },
    get assistAdUsable() { return isPlacementAdUsable(t._services, BEADS_AD_PLACEMENTS.botAssist); },
    get levelCount() { return t._levels.length; },
    // `[WXG-T-923]` 命中已不依赖布局（按钮固定几何）⇒ 本层不再需要 finish 范围字段。
    get panel() { return t._panel; },
    get clearPanel() { return t._clearPanel; },
    get finishPanel() { return t._finishPanel; },
    get sprintSettle() { return t._sprintSettle; },
    clearPanelOptions() { return t._controls.clearPanelOptions(); },
    sfx(clipId: string) { t._sfx(clipId); },
    startNormal() { t.startNormal(); },
    retryLevel() { t.retryLevel(); },
    requestRevive() { t.requestRevive(); },
    requestDoubleCoins() { t.requestDoubleCoins(); }, // [WXG-T-1191] 结算「▶ 2× 领豆」：不关面板
    advanceAfterClear() { t._advanceAfterClear(); },
    startSprintRun() { t._startSprintRun(); },
    restartRun() { t.restartRun(); },
    openMenu() { t._progress._onMenuRequest?.(); }, // core-loop v2.3：go-menu 同通道（pause-settings §2.2 判例）
    confirmExit() {
      if (t._session._confirmAction === 'restart') t._resetLevelForArtifact();
      else t._progress._onMenuRequest?.();
    },
    closeFinish() { return t.closeFinish(); },
    enterNextArc() { return t.enterNextArc(); }, // [WXG-T-1321] FINISH 主钮「进入下一章」
    openReplay() { t._progress._onReplayRequest?.(); }, // EP15-S4：结算「回放」钮 → 壳层回放页
    applyPanelAction(action: PausePanelAction) { t._applyPanelAction(action); },
    share() { t._share(); },
    openLevelRank() { t.openLevelRank(); },
    openDailyRank() { t.openDailyRank(); },
    setFailConfirming(yes: boolean) { t._setFailConfirming(yes); },
  };
}
