/**
 * F5a · 局内流程 / 面板·榜·广告协调器宿主面装配（WXG-T-1408）：原构造区
 * L1256–1396 宿主面字面量逐行迁出（`self.`/`this.` → `t.`）。
 */

import type { BeadsPhase, GameMode } from '../../state.js';
import type { ToastTone } from '../../../view/toast-view.js';
import type { BeadsEvents, ReplayCommandArgs, ReplayCommandType } from '../../beads-game-types.js';
import type { FlowAdKind, RunFlowCoordinator, RunFlowCoordinatorHost } from '../run-flow-coordinator.js';
import type { PowerupInputs, PowerupOutcome, PowerupSystem } from '../../../systems/powerups.js';
import type { ClearCoinGrant } from '../../meta-state.js';
import type { AdFlowKind, PanelsRankAdCoordinator, PanelsRankAdCoordinatorHost } from '../panels-rank-ad-coordinator.js';
import type { BoardCameraController } from '../board-camera-controller.js';
import type { GameServices, ModalLifecycle, OpenDataProvider, StateMachine } from '@wxgame/framework';
import type { ClearPanel } from '../../../systems/clear-panel.js';
import type { ControlMap } from '../control-map.js';
import type { CrashSnapshotIO } from '../crash-snapshot-io.js';
import type { FinishPanel } from '../../../systems/finish-panel.js';
import type { FeedbackFx } from '../feedback-fx.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { InputRouter } from '../input-router.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { PanelRouter } from '../panel-router.js';
import type { PowerupCoordinator } from '../powerup-coordinator.js';
import type { RankPanel } from '../../../systems/rank-panel.js';
import type { GameSettings } from '../game-settings.js';
import type { SprintSettlePanel } from '../../../systems/sprint-settle.js';
import type { GameTimer } from '../../../systems/timer.js';
import type { Tray } from '../../../entities/tray.js';
import type { AllPowerupType, PowerupLevel, PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { GridLayout } from '../../../config/tuning/board-camera.js';

/** 宿主文件内定义的 `AssistAdHandlers`（⛔ 反引 `beads-game.js` ⇒ 结构等价本地副本）。 */
interface AssistAdHandlers {
  readonly getAdsLeft: () => number;
  readonly consumeAd: () => boolean;
}
/**
 * FlowPanelsWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface FlowPanelsWiringTarget {
  _abandoned: boolean;
  _adKind: 'revive' | 'staminaRefill' | 'trayExpand' | 'double-coins' | 'bot-assist' | 'powerup' | null;
  _assist: 'off' | 'bot';
  _assistAdHandlers: AssistAdHandlers | null;
  _board: BoardCameraController;
  _buyConfirmModal: ModalLifecycle;
  _calmMode: boolean;
  _canAdvanceAcrossArc?: (fromIndex: number, toIndex: number) => boolean;
  _canStartRun?: () => boolean;
  _canWatchDoubleCoinAd?: () => boolean;
  _canWatchStaminaAd?: () => boolean;
  _capsuleBottom: number;
  _clearCoins: ClearCoinGrant | null;
  _clearDoubled: boolean;
  _clearIsNewBest: boolean;
  _clearPanel: ClearPanel;
  _clearPanelAgeMs: number;
  _clearPanelPending: boolean;
  _clearStarsAnnounced: number;
  _consumedTap: boolean;
  _controls: ControlMap;
  _crashIO: CrashSnapshotIO;
  _dailyDateKey: string;
  _dailySavedLevelIndex: number | null;
  _debugFlags: number;
  _debugOutlines: boolean;
  _debugPlaytest: boolean;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _failHint: string;
  _finishAllClear: boolean;
  _finishEndIndex: number;
  _finishNextArcOpen: boolean;
  _finishPanel: FinishPanel;
  _finishReturnToClear: boolean;
  _finishRowsAnnounced: number;
  _finishStartIndex: number;
  _frameMs: number;
  _fx: FeedbackFx;
  _grid: BeadGrid;
  _hitGridCell(x: number, y: number): { row: number; col: number } | null;
  _input: InputRouter;
  _lastStars: number;
  _layout: GridLayout;
  _levelIndex: number;
  _levelKeys: readonly string[];
  _levels: readonly BeadsLevelRaw[];
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _menuDailyDateKey: string | null;
  _mode: GameMode;
  _onAdRewardedAny?: () => void;
  _onAfterClearAdvance?: () => void;
  _onDoubleClearCoins?: (extraCoins: number) => boolean;
  _onOpenSkinsFromClear?: () => void;
  _onShareClearPostcard?: () => void;
  _onShareRequest?: () => void;
  _onStaminaRefill?: () => void;
  _openDataProvider: OpenDataProvider | null;
  _panelRouter: PanelRouter;
  _panelsRankAd: PanelsRankAdCoordinator;
  _pauseIntent: 'manual' | 'system' | null;
  _pendingAdPowerup: PowerupType | null;
  _pendingBuy: AllPowerupType | null;
  _pendingRunStart: (() => boolean) | null;
  _powerupCoord: PowerupCoordinator;
  _powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs;
  _powerups: PowerupSystem;
  _rankPanel: RankPanel;
  _replayRevived: boolean;
  _replaySandbox: boolean;
  _reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void;
  _reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel): void;
  _reviveBonusSec: number;
  _reviveCount: number;
  _runFlow: RunFlowCoordinator;
  _services: GameServices | null;
  _settings: GameSettings;
  _setupLevel(index: number): void;
  _setupSprintRun(): void;
  _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void;
  _showHint(text: string, ttlMs?: number, tone?: ToastTone): void;
  _sprintSettle: SprintSettlePanel;
  _starsByLevel: number[];
  _tierThisLevel: number;
  _timer: GameTimer;
  _tray: Tray;
  _trialArmedInRun: boolean;
  _uiTick: number;
  _watchingAd: boolean;
  _zenSavedLevelIndex: number | null;
  calmOfferAvailable: boolean;
  clearTrialBeadStyle(): void;
  setAssist(mode: 'off' | 'bot'): void;
}

export function buildRunFlowHost(t: FlowPanelsWiringTarget): RunFlowCoordinatorHost {
  return {
    get phase() { return t._machine.current; },
    get tray() { return t._tray; },
    get input() { return t._input; },
    get fx() { return t._fx; },
    get settings() { return t._settings; },
    get timer() { return t._timer; },
    get crashIO() { return t._crashIO; },
    get sprintSettle() { return t._sprintSettle; },
    get clearPanel() { return t._clearPanel; },
    get finishPanel() { return t._finishPanel; },
    get services() { return t._services; },
    get levels() { return t._levels; },
    get starsByLevel() { return t._starsByLevel; },
    get consumedTap() { return t._consumedTap; },
    get replaySandbox() { return t._replaySandbox; },
    get assistAdHandlers() { return t._assistAdHandlers; },
    get clearCoins() { return t._clearCoins; },
    get clearDoubled() { return t._clearDoubled; },
    get calmOfferAvailable() { return t.calmOfferAvailable; },
    get canStartRun() { return t._canStartRun; },
    get onStaminaRefill() { return t._onStaminaRefill; },
    get canWatchStaminaAd() { return t._canWatchStaminaAd; },
    get canWatchDoubleCoinAd() { return t._canWatchDoubleCoinAd; },
    get onDoubleClearCoins() { return t._onDoubleClearCoins; },
    get onShareRequest() { return t._onShareRequest; },
    get onAfterClearAdvance() { return t._onAfterClearAdvance; },
    get mode() { return t._mode; }, set mode(v: GameMode) { t._mode = v; },
    get levelIndex() { return t._levelIndex; }, set levelIndex(v: number) { t._levelIndex = v; },
    get watchingAd() { return t._watchingAd; }, set watchingAd(v: boolean) { t._watchingAd = v; },
    get adKind() { return t._adKind; }, set adKind(v: FlowAdKind | null) { t._adKind = v; },
    get failHint() { return t._failHint; }, set failHint(v: string) { t._failHint = v; },
    get pendingRunStart() { return t._pendingRunStart; }, set pendingRunStart(v: (() => boolean) | null) { t._pendingRunStart = v; },
    get reviveCount() { return t._reviveCount; }, set reviveCount(v: number) { t._reviveCount = v; },
    get reviveBonusSec() { return t._reviveBonusSec; }, set reviveBonusSec(v: number) { t._reviveBonusSec = v; },
    get calmMode() { return t._calmMode; }, set calmMode(v: boolean) { t._calmMode = v; },
    get tierThisLevel() { return t._tierThisLevel; }, set tierThisLevel(v: number) { t._tierThisLevel = v; },
    get replayRevived() { return t._replayRevived; }, set replayRevived(v: boolean) { t._replayRevived = v; },
    get dailyDateKey() { return t._dailyDateKey; }, set dailyDateKey(v: string) { t._dailyDateKey = v; },
    get menuDailyDateKey() { return t._menuDailyDateKey; }, set menuDailyDateKey(v: string | null) { t._menuDailyDateKey = v; },
    get zenSavedLevelIndex() { return t._zenSavedLevelIndex; }, set zenSavedLevelIndex(v: number | null) { t._zenSavedLevelIndex = v; },
    get dailySavedLevelIndex() { return t._dailySavedLevelIndex; }, set dailySavedLevelIndex(v: number | null) { t._dailySavedLevelIndex = v; },
    get abandoned() { return t._abandoned; }, set abandoned(v: boolean) { t._abandoned = v; },
    get trialArmedInRun() { return t._trialArmedInRun; }, set trialArmedInRun(v: boolean) { t._trialArmedInRun = v; },
    get finishReturnToClear() { return t._finishReturnToClear; }, set finishReturnToClear(v: boolean) { t._finishReturnToClear = v; },
    get finishNextArcOpen() { return t._finishNextArcOpen; }, set finishNextArcOpen(v: boolean) { t._finishNextArcOpen = v; },
    get debugPlaytest() { return t._debugPlaytest; }, set debugPlaytest(v: boolean) { t._debugPlaytest = v; },
    get assist() { return t._assist; },
    transitionTo(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish') { t._machine.transition(phase); },
    resetMachine(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish') { t._machine.reset(phase); },
    emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]) { t._emit(type, payload); },
    reportCommand(type: ReplayCommandType, args: ReplayCommandArgs) { t._reportCommand(type, args); },
    showHint(text: string, ttlMs = 0, tone: ToastTone = 'info') { t._showHint(text, ttlMs, tone); },
    setupLevel(index: number) { t._setupLevel(index); },
    setupSprintRun() { t._setupSprintRun(); },
    clearTrialBeadStyle() { t.clearTrialBeadStyle(); },
    setAssist(mode: 'off' | 'bot') { t.setAssist(mode); },
    onAdRewarded() { t._panelsRankAd._onAdRewarded(); },
    onAdDismissed() { t._panelsRankAd._onAdDismissed(); },
    onAdError() { t._panelsRankAd._onAdError(); },
  };
}

export function buildPanelsRankAdHost(t: FlowPanelsWiringTarget): PanelsRankAdCoordinatorHost {
  return {
    get phase() { return t._machine.current; },
    get mode() { return t._mode; }, set mode(v: GameMode) { t._mode = v; },
    get levelIndex() { return t._levelIndex; }, set levelIndex(v: number) { t._levelIndex = v; },
    get services() { return t._services; },
    get settings() { return t._settings; },
    get fx() { return t._fx; },
    get timer() { return t._timer; },
    get grid() { return t._grid; },
    get layout() { return t._layout; },
    get board() { return t._board; },
    get capsuleBottom() { return t._capsuleBottom; },
    get lastStars() { return t._lastStars; },
    get clearIsNewBest() { return t._clearIsNewBest; },
    get levels() { return t._levels; },
    get levelKeys() { return t._levelKeys; },
    get rankPanel() { return t._rankPanel; },
    get clearPanel() { return t._clearPanel; },
    get finishPanel() { return t._finishPanel; },
    get controls() { return t._controls; },
    get crashIO() { return t._crashIO; },
    get openDataProvider() { return t._openDataProvider; },
    get powerups() { return t._powerups; },
    get buyConfirmModal() { return t._buyConfirmModal; },
    get clearCoins() { return t._clearCoins; }, set clearCoins(v: ClearCoinGrant | null) { t._clearCoins = v; },
    get assistAdHandlers() { return t._assistAdHandlers; },
    get onAdRewardedAny() { return t._onAdRewardedAny; },
    get onAfterClearAdvance() { return t._onAfterClearAdvance; },
    get onOpenSkinsFromClear() { return t._onOpenSkinsFromClear; },
    get onShareClearPostcard() { return t._onShareClearPostcard; },
    get canAdvanceAcrossArc() { return t._canAdvanceAcrossArc; },
    get onStaminaRefill() { return t._onStaminaRefill; },
    get onDoubleClearCoins() { return t._onDoubleClearCoins; },
    get adKind() { return t._adKind; }, set adKind(v: AdFlowKind | null) { t._adKind = v; },
    get pendingAdPowerup() { return t._pendingAdPowerup; }, set pendingAdPowerup(v: PowerupType | null) { t._pendingAdPowerup = v; },
    get pendingBuy() { return t._pendingBuy; }, set pendingBuy(v: AllPowerupType | null) { t._pendingBuy = v; },
    get pendingRunStart() { return t._pendingRunStart; }, set pendingRunStart(v: (() => boolean) | null) { t._pendingRunStart = v; },
    get watchingAd() { return t._watchingAd; }, set watchingAd(v: boolean) { t._watchingAd = v; },
    get failHint() { return t._failHint; }, set failHint(v: string) { t._failHint = v; },
    get abandoned() { return t._abandoned; }, set abandoned(v: boolean) { t._abandoned = v; },
    get reviveCount() { return t._reviveCount; }, set reviveCount(v: number) { t._reviveCount = v; },
    get reviveBonusSec() { return t._reviveBonusSec; }, set reviveBonusSec(v: number) { t._reviveBonusSec = v; },
    get clearDoubled() { return t._clearDoubled; }, set clearDoubled(v: boolean) { t._clearDoubled = v; },
    get pauseIntent() { return t._pauseIntent; }, set pauseIntent(v: 'manual' | 'system' | null) { t._pauseIntent = v; },
    get clearPanelPending() { return t._clearPanelPending; }, set clearPanelPending(v: boolean) { t._clearPanelPending = v; },
    get clearStarsAnnounced() { return t._clearStarsAnnounced; }, set clearStarsAnnounced(v: number) { t._clearStarsAnnounced = v; },
    get clearPanelAgeMs() { return t._clearPanelAgeMs; }, set clearPanelAgeMs(v: number) { t._clearPanelAgeMs = v; },
    get finishStartIndex() { return t._finishStartIndex; }, set finishStartIndex(v: number) { t._finishStartIndex = v; },
    get finishEndIndex() { return t._finishEndIndex; }, set finishEndIndex(v: number) { t._finishEndIndex = v; },
    get finishAllClear() { return t._finishAllClear; }, set finishAllClear(v: boolean) { t._finishAllClear = v; },
    get finishNextArcOpen() { return t._finishNextArcOpen; }, set finishNextArcOpen(v: boolean) { t._finishNextArcOpen = v; },
    get finishRowsAnnounced() { return t._finishRowsAnnounced; }, set finishRowsAnnounced(v: number) { t._finishRowsAnnounced = v; },
    get trialArmedInRun() { return t._trialArmedInRun; }, set trialArmedInRun(v: boolean) { t._trialArmedInRun = v; },
    get dailyDateKey() { return t._dailyDateKey; }, set dailyDateKey(v: string) { t._dailyDateKey = v; },
    get zenSavedLevelIndex() { return t._zenSavedLevelIndex; }, set zenSavedLevelIndex(v: number | null) { t._zenSavedLevelIndex = v; },
    get dailySavedLevelIndex() { return t._dailySavedLevelIndex; }, set dailySavedLevelIndex(v: number | null) { t._dailySavedLevelIndex = v; },
    get debugFlags() { return t._debugFlags; }, set debugFlags(v: number) { t._debugFlags = v; },
    get debugOutlines() { return t._debugOutlines; }, set debugOutlines(v: boolean) { t._debugOutlines = v; },
    get debugPlaytest() { return t._debugPlaytest; }, set debugPlaytest(v: boolean) { t._debugPlaytest = v; },
    get frameMs() { return t._frameMs; }, set frameMs(v: number) { t._frameMs = v; },
    get uiTick() { return t._uiTick; }, set uiTick(v: number) { t._uiTick = v; },
    transitionTo(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish') { t._machine.transition(phase); },
    resetMachine(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish') { t._machine.reset(phase); },
    emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]) { t._emit(type, payload); },
    showHint(text: string, ttlMs = 0, tone: ToastTone = 'info') { t._showHint(text, ttlMs, tone); },
    sfx(clipId: string) { t._sfx(clipId); },
    setupLevel(index: number) { t._setupLevel(index); },
    setupSprintRun() { t._setupSprintRun(); },
    clearTrialBeadStyle() { t.clearTrialBeadStyle(); },
    setAssist(mode: 'off' | 'bot') { t.setAssist(mode); },
    armLevelEnterCurtain() { t._runFlow.armLevelEnterCurtain(); },
    expandTray() { return t._runFlow.expandTray(); },
    panelRoute(phase: BeadsPhase, x: number, y: number) { return t._panelRouter.route(phase, x, y); },
    hitGridCell(x: number, y: number) { return t._hitGridCell(x, y); },
    powerupMisplacedBeads() { return t._powerupCoord.misplacedBeads(); },
    powerupAdPlacement(type: PowerupType) { return t._powerupCoord.powerupAdPlacement(type); },
    powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType) { return t._powerupInputs(levelOverride, type); },
    powerupApplyUse(outcome: Extract<PowerupOutcome, { kind: 'used' }>, preferredColors?: readonly number[]) { t._powerupCoord.applyPowerupUse(outcome, preferredColors); },
    reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel) { t._reportPowerupCommand(type, effectiveLevel); },
  };
}
