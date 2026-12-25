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
import type { RunStatePlay } from '../run-state-play.js';
import type { RunStateProgress } from '../run-state-progress.js';
import type { RunStateSession } from '../run-state-session.js';
import type { TutorialFlagKey } from '../../../systems/tutorial-director.js';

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
  _play: RunStatePlay;
  _progress: RunStateProgress;
  _session: RunStateSession;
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
  _markTutorialFlag(flag: TutorialFlagKey, value: boolean): void;
  _tutorialEnabled: boolean;
  calmOfferAvailable: boolean;
  clearTrialBeadStyle(): void;
  setAssist(mode: 'off' | 'bot'): void;
}

export function buildRunFlowHost(t: FlowPanelsWiringTarget): RunFlowCoordinatorHost {
  return {
    get phase() { return t._machine.current; },
    get tray() { return t._play._tray; },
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
    get consumedTap() { return t._play._consumedTap; },
    get replaySandbox() { return t._progress._replaySandbox; },
    get assistAdHandlers() { return t._progress._assistAdHandlers; },
    get clearCoins() { return t._session._clearCoins; },
    get clearDoubled() { return t._progress._clearDoubled; },
    get calmOfferAvailable() { return t.calmOfferAvailable; },
    get tutorialEnabled() { return t._tutorialEnabled; },
    markTutorialFlag(flag: TutorialFlagKey, value: boolean) { t._markTutorialFlag(flag, value); },
    get canStartRun() { return t._progress._canStartRun; },
    get onStaminaRefill() { return t._progress._onStaminaRefill; },
    get canWatchStaminaAd() { return t._progress._canWatchStaminaAd; },
    get canWatchDoubleCoinAd() { return t._progress._canWatchDoubleCoinAd; },
    get onDoubleClearCoins() { return t._progress._onDoubleClearCoins; },
    get onShareRequest() { return t._progress._onShareRequest; },
    get onAfterClearAdvance() { return t._progress._onAfterClearAdvance; },
    get mode() { return t._play._mode; }, set mode(v: GameMode) { t._play._mode = v; },
    get levelIndex() { return t._play._levelIndex; }, set levelIndex(v: number) { t._play._levelIndex = v; },
    get watchingAd() { return t._session._watchingAd; }, set watchingAd(v: boolean) { t._session._watchingAd = v; },
    get adKind() { return t._session._adKind; }, set adKind(v: FlowAdKind | null) { t._session._adKind = v; },
    get failHint() { return t._session._failHint; }, set failHint(v: string) { t._session._failHint = v; },
    get pendingRunStart() { return t._progress._pendingRunStart; }, set pendingRunStart(v: (() => boolean) | null) { t._progress._pendingRunStart = v; },
    get reviveCount() { return t._reviveCount; }, set reviveCount(v: number) { t._reviveCount = v; },
    get reviveBonusSec() { return t._progress._reviveBonusSec; }, set reviveBonusSec(v: number) { t._progress._reviveBonusSec = v; },
    get calmMode() { return t._calmMode; }, set calmMode(v: boolean) { t._calmMode = v; },
    get tierThisLevel() { return t._tierThisLevel; }, set tierThisLevel(v: number) { t._tierThisLevel = v; },
    get replayRevived() { return t._progress._replayRevived; }, set replayRevived(v: boolean) { t._progress._replayRevived = v; },
    get dailyDateKey() { return t._progress._dailyDateKey; }, set dailyDateKey(v: string) { t._progress._dailyDateKey = v; },
    get menuDailyDateKey() { return t._menuDailyDateKey; }, set menuDailyDateKey(v: string | null) { t._menuDailyDateKey = v; },
    get zenSavedLevelIndex() { return t._progress._zenSavedLevelIndex; }, set zenSavedLevelIndex(v: number | null) { t._progress._zenSavedLevelIndex = v; },
    get dailySavedLevelIndex() { return t._progress._dailySavedLevelIndex; }, set dailySavedLevelIndex(v: number | null) { t._progress._dailySavedLevelIndex = v; },
    get abandoned() { return t._progress._abandoned; }, set abandoned(v: boolean) { t._progress._abandoned = v; },
    get trialArmedInRun() { return t._progress._trialArmedInRun; }, set trialArmedInRun(v: boolean) { t._progress._trialArmedInRun = v; },
    get finishReturnToClear() { return t._progress._finishReturnToClear; }, set finishReturnToClear(v: boolean) { t._progress._finishReturnToClear = v; },
    get finishNextArcOpen() { return t._progress._finishNextArcOpen; }, set finishNextArcOpen(v: boolean) { t._progress._finishNextArcOpen = v; },
    get debugPlaytest() { return t._session._debugPlaytest; }, set debugPlaytest(v: boolean) { t._session._debugPlaytest = v; },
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
    get mode() { return t._play._mode; }, set mode(v: GameMode) { t._play._mode = v; },
    get levelIndex() { return t._play._levelIndex; }, set levelIndex(v: number) { t._play._levelIndex = v; },
    get services() { return t._services; },
    get settings() { return t._settings; },
    get fx() { return t._fx; },
    get timer() { return t._timer; },
    get grid() { return t._grid; },
    get layout() { return t._play._layout; },
    get board() { return t._board; },
    get capsuleBottom() { return t._capsuleBottom; },
    get lastStars() { return t._lastStars; },
    get clearIsNewBest() { return t._session._clearIsNewBest; },
    get levels() { return t._levels; },
    get levelKeys() { return t._levelKeys; },
    get rankPanel() { return t._rankPanel; },
    get clearPanel() { return t._clearPanel; },
    get finishPanel() { return t._finishPanel; },
    get controls() { return t._controls; },
    get crashIO() { return t._crashIO; },
    get openDataProvider() { return t._session._openDataProvider; },
    get powerups() { return t._powerups; },
    get buyConfirmModal() { return t._buyConfirmModal; },
    get clearCoins() { return t._session._clearCoins; }, set clearCoins(v: ClearCoinGrant | null) { t._session._clearCoins = v; },
    get assistAdHandlers() { return t._progress._assistAdHandlers; },
    get onAdRewardedAny() { return t._progress._onAdRewardedAny; },
    get onAfterClearAdvance() { return t._progress._onAfterClearAdvance; },
    get onOpenSkinsFromClear() { return t._progress._onOpenSkinsFromClear; },
    get onShareClearPostcard() { return t._progress._onShareClearPostcard; },
    get canAdvanceAcrossArc() { return t._progress._canAdvanceAcrossArc; },
    get onStaminaRefill() { return t._progress._onStaminaRefill; },
    get onDoubleClearCoins() { return t._progress._onDoubleClearCoins; },
    get adKind() { return t._session._adKind; }, set adKind(v: AdFlowKind | null) { t._session._adKind = v; },
    get pendingAdPowerup() { return t._session._pendingAdPowerup; }, set pendingAdPowerup(v: PowerupType | null) { t._session._pendingAdPowerup = v; },
    get pendingBuy() { return t._pendingBuy; }, set pendingBuy(v: AllPowerupType | null) { t._pendingBuy = v; },
    get pendingRunStart() { return t._progress._pendingRunStart; }, set pendingRunStart(v: (() => boolean) | null) { t._progress._pendingRunStart = v; },
    get watchingAd() { return t._session._watchingAd; }, set watchingAd(v: boolean) { t._session._watchingAd = v; },
    get failHint() { return t._session._failHint; }, set failHint(v: string) { t._session._failHint = v; },
    get abandoned() { return t._progress._abandoned; }, set abandoned(v: boolean) { t._progress._abandoned = v; },
    get reviveCount() { return t._reviveCount; }, set reviveCount(v: number) { t._reviveCount = v; },
    get reviveBonusSec() { return t._progress._reviveBonusSec; }, set reviveBonusSec(v: number) { t._progress._reviveBonusSec = v; },
    get clearDoubled() { return t._progress._clearDoubled; }, set clearDoubled(v: boolean) { t._progress._clearDoubled = v; },
    get pauseIntent() { return t._progress._pauseIntent; }, set pauseIntent(v: 'manual' | 'system' | null) { t._progress._pauseIntent = v; },
    get clearPanelPending() { return t._session._clearPanelPending; }, set clearPanelPending(v: boolean) { t._session._clearPanelPending = v; },
    get clearStarsAnnounced() { return t._session._clearStarsAnnounced; }, set clearStarsAnnounced(v: number) { t._session._clearStarsAnnounced = v; },
    get clearPanelAgeMs() { return t._session._clearPanelAgeMs; }, set clearPanelAgeMs(v: number) { t._session._clearPanelAgeMs = v; },
    get finishStartIndex() { return t._progress._finishStartIndex; }, set finishStartIndex(v: number) { t._progress._finishStartIndex = v; },
    get finishEndIndex() { return t._progress._finishEndIndex; }, set finishEndIndex(v: number) { t._progress._finishEndIndex = v; },
    get finishAllClear() { return t._progress._finishAllClear; }, set finishAllClear(v: boolean) { t._progress._finishAllClear = v; },
    get finishNextArcOpen() { return t._progress._finishNextArcOpen; }, set finishNextArcOpen(v: boolean) { t._progress._finishNextArcOpen = v; },
    get finishRowsAnnounced() { return t._progress._finishRowsAnnounced; }, set finishRowsAnnounced(v: number) { t._progress._finishRowsAnnounced = v; },
    get trialArmedInRun() { return t._progress._trialArmedInRun; }, set trialArmedInRun(v: boolean) { t._progress._trialArmedInRun = v; },
    get dailyDateKey() { return t._progress._dailyDateKey; }, set dailyDateKey(v: string) { t._progress._dailyDateKey = v; },
    get zenSavedLevelIndex() { return t._progress._zenSavedLevelIndex; }, set zenSavedLevelIndex(v: number | null) { t._progress._zenSavedLevelIndex = v; },
    get dailySavedLevelIndex() { return t._progress._dailySavedLevelIndex; }, set dailySavedLevelIndex(v: number | null) { t._progress._dailySavedLevelIndex = v; },
    get debugFlags() { return t._session._debugFlags; }, set debugFlags(v: number) { t._session._debugFlags = v; },
    get debugOutlines() { return t._session._debugOutlines; }, set debugOutlines(v: boolean) { t._session._debugOutlines = v; },
    get debugPlaytest() { return t._session._debugPlaytest; }, set debugPlaytest(v: boolean) { t._session._debugPlaytest = v; },
    get frameMs() { return t._session._frameMs; }, set frameMs(v: number) { t._session._frameMs = v; },
    get uiTick() { return t._session._uiTick; }, set uiTick(v: number) { t._session._uiTick = v; },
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
