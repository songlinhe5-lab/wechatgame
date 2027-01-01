/**
 * F5a · 输入 / 守恒 / 道具 / 崩溃快照装配（WXG-T-1408）：原构造区 L1146–1255
 * 依赖字面量逐行迁出（`self.`/`this.` → `t.`）。
 */

import { PUZZLE_BAND, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal } from '../../../config/tuning/layout.js';
import { trayTopY } from '../../../config/tuning/board-tray.js';
import type { PowerupCommandMeta } from '../run-flow-ops.js';
import { requestRewardedAd } from '../effects-dispatch.js';
import type { BeadsPhase, GameMode } from '../../state.js';
import type { InputRouterHost } from '../input-router.js';
import type { BeadConservation, BeadConservationHost } from '../bead-conservation.js';
import type { PowerupCoordinator, PowerupCoordinatorHost } from '../powerup-coordinator.js';
import type { CrashSnapshotHost } from '../crash-snapshot-io.js';
import type { BoardCameraController } from '../board-camera-controller.js';
import type { BoardAnchor } from '../board-tap-router.js';
import type { GameServices, ModalLifecycle, StateMachine } from '@wxgame/framework';
import type { ControlMap } from '../control-map.js';
import type { BeadsEvents } from '../../beads-game-types.js';
import type { FeedbackFx } from '../feedback-fx.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { PowerupLevels } from '../../../systems/powerup-upgrade.js';
import type { PowerupSystem } from '../../../systems/powerups.js';
import type { GameSettings } from '../game-settings.js';
import type { ToastTone } from '../../../view/toast-view.js';
import type { SolverFxController } from '../solver-fx-queue.js';
import type { Spawner } from '../../../systems/spawner.js';
import type { SprintTracker } from '../../../systems/sprint.js';
import type { GameTimer } from '../../../systems/timer.js';
import type { Tray } from '../../../entities/tray.js';
import type { AllPowerupType, PowerupLevel, PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { RunStatePlay } from '../run-state-play.js';
import type { RunStateProgress } from '../run-state-progress.js';
import type { RunStateSession } from '../run-state-session.js';

/**
 * InputPowerupCrashWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface InputPowerupCrashWiringTarget {
  _play: RunStatePlay;
  _progress: RunStateProgress;
  _session: RunStateSession;
  _adKind: 'revive' | 'staminaRefill' | 'trayExpand' | 'double-coins' | 'bot-assist' | 'powerup' | null;
  _board: BoardCameraController;
  _boardSelected: BoardAnchor | null;
  _buyConfirmModal: ModalLifecycle;
  _calmMode: boolean;
  _cancelSmartSelect(): void;
  _castFreezeCountThisLevel: number;
  _castFreezeRemainingSec: number;
  _clearHint(): void;
  _clearHintsForPowerup(): void;
  _trayDrawRows(): number;
  _hudDy(): number;
  _hitGridCell(x: number, y: number): { row: number; col: number } | null;
  _powerupCoord: PowerupCoordinator;
  _clockArmed: boolean;
  _completeStage(): void;
  _conservation: BeadConservation;
  _controls: ControlMap;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _freezeRemainingSec: number;
  _freezeThawWarned: boolean;
  _fx: FeedbackFx;
  _grid: BeadGrid;
  _isNewBest: boolean;
  _levelIndex: number;
  _levels: readonly BeadsLevelRaw[];
  _loadStage(n: number): void;
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _maxPlaceCombo: number;
  _mode: GameMode;
  _onAdDismissed(): void;
  _onAdError(): void;
  _onAdRewarded(): void;
  _onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  /** `[WXG-T-1361 · B3=A]` 四型库存读数腿（`beads-game.ts` 注入；经窄接口 unknown 抹平 private 名义兼容）。 */
  _getPowerupInventory?: () => Readonly<Record<AllPowerupType, number>>;
  _onHourglassPurchase?: () => boolean;
  _onPowerupFreeSpent?: (depleted: Readonly<Record<PowerupType, boolean>>) => void;
  _onPowerupPurchase?: (type: PowerupType) => boolean;
  _pauseIntent: 'manual' | 'system' | null;
  _pendingAdPowerup: PowerupType | null;
  _pendingBuy: AllPowerupType | null;
  _powerupLevels: PowerupLevels;
  _powerups: PowerupSystem;
  _replaySandbox: boolean;
  _reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel, meta?: PowerupCommandMeta): void;
  _reviveBonusSec: number;
  _reviveCount: number;
  _routeTap(x: number, y: number): void;
  _runFlowScore: number;
  _services: GameServices | null;
  _settings: GameSettings;
  _setupLevel(index: number): void;
  _showHint(text: string, ttlMs?: number, tone?: ToastTone): void;
  _solverFx: SolverFxController;
  _spawner: Spawner;
  _sprint: SprintTracker;
  _timer: GameTimer;
  _tray: Tray;
  _tutorialEnabled?: boolean;
  _watchingAd: boolean;
  hitBoardCellAt(x: number, y: number): boolean;
}

export function buildInputRouterHost(t: InputPowerupCrashWiringTarget): InputRouterHost {
  return {
    get phase() { return t._machine.current; },
    get services() { return t._services; },
    get board() { return t._board; },
    // `[WXG-T-1154 · P1-11]` 购买确认弹窗在屏 ⇒ `navigationHit` 让位（⛔ 弹窗钮与
    // 底部导航条带重叠时误触切走关卡）。
    get buyConfirmOpen() { return t._pendingBuy !== null; },
    get tutorialActive() { return t._tutorialEnabled === true && t._fx.tutorial.active; },
    beginAimDrag(x, y, justUp) { return t._powerupCoord.beginAimDrag(x, y, justUp, t._play._layout, t._trayDrawRows(), t._hudDy(), (px, py) => t._hitGridCell(px, py)); },
    moveAimDrag(x, y) { return t._powerupCoord.moveAimDrag(x, y, t._play._layout); },
    endAimDrag() { return t._powerupCoord.endAimDrag(); },
    cancelAimDrag() { t._powerupCoord.cancelAimDrag(); },
    hitUiControl(x: number, y: number) { return t._controls.hitUi(x, y); },
    // `[WXG-T-1089]` 起手域扩展：带外命中盘面格也算棋盘腿（抬起提交 + 可拖动）。
    hitBoardCellAt(x: number, y: number) { return t.hitBoardCellAt(x, y); },
    dispatchTap(x: number, y: number) { t._routeTap(x, y); },
  };
}

export function buildBeadConservationHost(t: InputPowerupCrashWiringTarget): BeadConservationHost {
  return {
    get grid() { return t._grid; },
    get tray() { return t._play._tray; },
  };
}

/** `[WXG-T-1384]` 道具域协调器：逐字段 getter 回指 `self._X`（换关重建后仍取最新引用）， 写口一律落回本类真源（⛔ 协调器不另持状态）；构造一次、零每帧分配。 */
export function buildPowerupCoordinatorHost(t: InputPowerupCrashWiringTarget): PowerupCoordinatorHost {
  return {
    get mode() { return t._play._mode; },
    get phase() { return t._machine.current; },
    get replaySandbox() { return t._progress._replaySandbox; },
    get grid() { return t._grid; },
    get tray() { return t._play._tray; },
    get boardSelected() { return t._play._boardSelected; },
    get powerups() { return t._powerups; },
    get powerupLevels() { return t._play._powerupLevels; },
    get levels() { return t._levels; },
    get levelIndex() { return t._play._levelIndex; },
    get services() { return t._services; },
    get reduceMotion() { return t._settings.values.reduceMotion; },
    get powerupAimingEnabled() { return t._play._powerupAimingEnabled; },
    get fx() { return t._fx; },
    get conservation() { return t._conservation; },
    get pendingBuy() { return t._pendingBuy; },
    get watchingAd() { return t._session._watchingAd; },
    get freezeRemainingSec() { return t._play._freezeRemainingSec; },
    get castFreezeCountThisLevel() { return t._castFreezeCountThisLevel; },
    // 三条 shell 腿经 getter 惰性读 ⇒ 测试/壳层后置注入即刻生效。
    get onConsumePowerupInventory() { return t._onConsumePowerupInventory; },
    // `[WXG-T-1428 · T-Fix-02]` 非破坏性库存读数（构造期建一次稳定闭包、调用时惰性读 getter，零每帧分配）。
    powerupInventoryCount: (type: AllPowerupType): number => t._getPowerupInventory?.()[type] ?? 0,
    get hasPowerupInventoryReader() { return t._getPowerupInventory !== undefined; },
    get onPowerupFreeSpent() { return t._progress._onPowerupFreeSpent; },
    get onPowerupPurchase() { return t._onPowerupPurchase; },
    get onHourglassPurchase() { return t._onHourglassPurchase; },
    setPendingBuy(type) { t._pendingBuy = type; if (type !== null) t._clearHintsForPowerup(); },
    openBuyConfirmModal(durationMs) { t._buyConfirmModal.open(durationMs); },
    resetBuyConfirmModal() { t._buyConfirmModal.reset(); },
    setClockArmed() { t._clockArmed = true; }, // [WXG-T-1084] 真正落一步 ⇒ 起跑
    setFreezeState(durationSec) {
      t._play._freezeRemainingSec = durationSec;
      t._play._freezeThawWarned = false;
    },
    armCastFreeze(durationSec) {
      t._castFreezeRemainingSec = durationSec;
      t._castFreezeCountThisLevel += 1;
    },
    startPowerupAd(type, placement) {
      const services = t._services;
      if (!services) return; // 协调器已过 services 闸门；防御性零副作用
      t._session._adKind = 'powerup';
      t._session._pendingAdPowerup = type;
      t._session._watchingAd = true;
      t._emit('iaa:click', { placement });
      requestRewardedAd(services, placement, {
        onRewarded: () => t._onAdRewarded(),
        onDismissed: () => t._onAdDismissed(),
        onError: () => t._onAdError(),
      });
    },
    cancelSmartSelect() { t._cancelSmartSelect(); },
    showHint(text, ttlMs, tone) { t._showHint(text, ttlMs, tone); },
    clearHint() { t._clearHint(); },
    emit(type, payload) { t._emit(type, payload); },
    reportPowerupCommand(type, effectiveLevel, meta) { t._reportPowerupCommand(type, effectiveLevel, meta); },
    armSolverFx(cells, type) { t._solverFx.arm(cells, type); },
    armVisualSolverFx(namedCells, landCells, landSteps, type, waveImpacts, landOldColors) {
      t._solverFx.armVisual(namedCells, landCells, landSteps, type, waveImpacts, landOldColors);
    },
    get boardLayout() { return t._play._layout; },
    trayDrawRows: () => t._trayDrawRows(),
    onClearAllHints: () => t._clearHintsForPowerup(),
    focusBoardCellIfOffscreen(row, col) {
      const lay = t._play._layout;
      const half = lay.cell * 0.5;
      const cx = lay.left + half + lay.pitch * col;
      const cy = lay.top - half - lay.pitch * row;
      const visYMin = trayTopY(t._trayDrawRows());
      const visYMax = Math.max(PUZZLE_BAND.yMax, liveDesignHeight() - 160);
      if (
        cx < liveVisibleXMinVal() + half
        || cx > liveVisibleXMaxVal() - half
        || cy < visYMin + half
        || cy > visYMax - half
      ) {
        t._board.focusCell(row, col);
      }
    },
    completeStage() { t._completeStage(); },
    transitionToClear() { t._machine.transition('level-clear'); },
  };
}

export function buildCrashSnapshotHost(t: InputPowerupCrashWiringTarget): CrashSnapshotHost {
  return {
    get phase() { return t._machine.current; },
    get levels() { return t._levels; },
    get grid() { return t._grid; },
    get tray() { return t._play._tray; },
    get sprint() { return t._play._sprint; },
    get timer() { return t._timer; },
    get spawner() { return t._play._spawner; },
    get powerups() { return t._powerups; },
    get mode() { return t._play._mode; },
    set mode(v: GameMode) { t._play._mode = v; },
    // §3.5/§3.7 v2.23（从容一局，WXG-T-1270）：崩溃快照保真（capture 写 / apply 置 `setupLevel` 后写回）。
    get calmMode() { return t._calmMode; },
    set calmMode(v: boolean) { t._calmMode = v; },
    // `[WXG-T-1230]` 连击峰值崩溃保值：capture 读 / apply 置 `setupLevel` 后写回（同 `calmMode` 判例）。
    get maxPlaceCombo() { return t._play._maxPlaceCombo; },
    set maxPlaceCombo(v: number) { t._play._maxPlaceCombo = v; },
    // `[WXG-T-1294 · spec §3.5 P2-2]` 心流落珠分崩溃保值：capture 读 / apply 置 `setupLevel` 后写回。
    get runFlowScore() { return t._play._runFlowScore; },
    set runFlowScore(v: number) { t._play._runFlowScore = v; },
    get levelIndex() { return t._play._levelIndex; },
    set levelIndex(v: number) { t._play._levelIndex = v; },
    get pauseIntent() { return t._progress._pauseIntent; },
    set pauseIntent(v: 'manual' | 'system' | null) { t._progress._pauseIntent = v; },
    get reviveCount() { return t._reviveCount; },
    set reviveCount(v: number) { t._reviveCount = v; },
    get reviveBonusSec() { return t._progress._reviveBonusSec; },
    set reviveBonusSec(v: number) { t._progress._reviveBonusSec = v; },
    get isNewBest() { return t._progress._isNewBest; },
    set isNewBest(v: boolean) { t._progress._isNewBest = v; },
    loadStage(stageIndex: number) { t._loadStage(stageIndex); },
    setupLevel(index: number) { t._setupLevel(index); },
    resetToPaused() { t._machine.reset('paused'); },
  };
}
