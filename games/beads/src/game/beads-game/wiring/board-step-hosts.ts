/**
 * F5a · 棋盘交互 / 步进提示协调器宿主面装配（WXG-T-1408）：原构造区 L1397–1541
 * 宿主面字面量逐行迁出（`self.`/`this.` → `t.`）。跨协调器腿经本类既有委派点
 * （⛔ 同级互引）。`onboardingEnabled` 经显式参数桥接静态门。
 */

import type { BeadsPhase, GameMode } from '../../state.js';
import type { BeadsEvents, ReplayCommandArgs, ReplayCommandType } from '../../beads-game-types.js';
import type { BoardAnchor, BoardTapRouter } from '../board-tap-router.js';
import type { InRunGuideName } from '../../../systems/progressive-unlock.js';
import type { TutorialFlagKey, TutorialFlags } from '../../../systems/tutorial-director.js';
import type { BoardInteractionCoordinator, BoardInteractionCoordinatorHost } from '../board-interaction-coordinator.js';
import type { StepHintCoordinator, StepHintCoordinatorHost } from '../step-hint-coordinator.js';
import type { ApprenticeRank } from '../../../systems/apprentice-track.js';
import type { BoardCameraController } from '../board-camera-controller.js';
import type { BeadConservation } from '../bead-conservation.js';
import type { RunFlowModifiers } from '../../../systems/flow-modifiers.js';
import type { FeedbackFx } from '../feedback-fx.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { HudRouter } from '../hud-router.js';
import type { IdleHintPick, LocateTarget } from '../../../systems/idle-hint.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { SaveManager, StateMachine } from '@wxgame/framework';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { PowerupCoordinator } from '../powerup-coordinator.js';
import type { SolverFxController } from '../solver-fx-queue.js';
import type { RankPanel } from '../../../systems/rank-panel.js';
import type { BeadsSave } from '../../save-schema.js';
import type { GameSettings } from '../game-settings.js';
import type { SprintTracker } from '../../../systems/sprint.js';
import type { GameTimer } from '../../../systems/timer.js';
import type { Tray } from '../../../entities/tray.js';
import type { GridLayout } from '../../../config/tuning/board-camera.js';
import type { AllPowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { BeadsTuning } from '../../../config/tuning/gameplay-scoring.js';
import type { RunStatePlay } from '../run-state-play.js';
import type { RunStateProgress } from '../run-state-progress.js';
import type { RunStateSession } from '../run-state-session.js';

/**
 * BoardStepWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface BoardStepWiringTarget {
  _play: RunStatePlay;
  _progress: RunStateProgress;
  _session: RunStateSession;
  _afterTrayInsert(): void;
  _apprenticeRank: ApprenticeRank;
  _armDeniedFx(row: number, col: number): void;
  _armPlaceActionBeat(row: number, col: number, batchId: number, pushedFlight: boolean, placedCount: number, isDirectFill: boolean): void;
  _assist: 'off' | 'bot';
  _beadLod: boolean;
  _blindStreak: number;
  _board: BoardCameraController;
  _boardInteraction: BoardInteractionCoordinator;
  _boardSelected: BoardAnchor | null;
  _boardTaps: BoardTapRouter;
  _breakPlaceCombo(reason: 'wrong' | 'timeout'): void;
  _castFreezeRemainingSec: number;
  _clearPanelPending: boolean;
  _clockArmed: boolean;
  _conservation: BeadConservation;
  _consumedTap: boolean;
  _countAction(ok: boolean): boolean;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _flowModifiers: RunFlowModifiers;
  _freezeRemainingSec: number;
  _freezeThawWarned: boolean;
  _freezeTotalSec: number;
  _fx: FeedbackFx;
  _getTutorialFlags: () => TutorialFlags;
  _markTutorialFlag(flag: TutorialFlagKey, value: boolean): void;
  _tutorialEnabled: boolean;
  _hudDy(): number;
  _capsuleBottom: number;
  _safeTop: number;
  _starsByLevel: number[];
  _grid: BeadGrid;
  _hitGridCell(x: number, y: number): { row: number; col: number } | null;
  _hourglassInventoryCount: number;
  _hud: HudRouter;
  _idleAvoidMask: number;
  _idleHintCount: number;
  _idleMs: number;
  _idleNeedMs: number;
  _idlePicks: IdleHintPick[];
  _isNewBest: boolean;
  _lastAnyHintMs: number;
  _lastLayoutZoom: number;
  _lastSelectedKey: number;
  _lastValidActionMs: number;
  _layout: GridLayout;
  _levelIndex: number;
  _levels: readonly BeadsLevelRaw[];
  _loadStage(n: number): void;
  _locateCooldownMs: number;
  _locateScratch: LocateTarget;
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _maybeGuideBlockedZeroEmpty(color: number): void;
  _mode: GameMode;
  _onSaveWritten?: () => void;
  _onboardDone: boolean;
  _onboardPlacedBeads: number;
  _onboardPlacedGroups: number;
  _openClearPanel(): void;
  _openingHintMs: number;
  _panelHit: ((phase: BeadsPhase, x: number, y: number) => boolean) | null;
  _pendingBuy: AllPowerupType | null;
  _placeStreak: number;
  _placeWindow: number;
  _playingMs: number;
  _powerupCoord: PowerupCoordinator;
  _solverFx: SolverFxController;
  _rankPanel: RankPanel;
  _reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void;
  _retrieveExtendedSincePlace: boolean;
  _runClockMs: number;
  _save: SaveManager<BeadsSave> | null;
  _selectedIdleFired: boolean;
  _selectedIdleMs: number;
  _settings: GameSettings;
  _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void;
  _smartBounds: { minRow: number; maxRow: number; minCol: number; maxCol: number };
  _smartColor: number;
  _smartMask: number;
  _smartMs: number;
  _smartPath: number;
  _smartRefCol: number;
  _smartRefRow: number;
  _sprint: SprintTracker;
  _sprintBestScore: number;
  _sprintBestStage: number;
  _sprintCap: number;
  _stepHint: StepHintCoordinator;
  _timer: GameTimer;
  _tray: Tray;
  _trayDrawRows(): number;
  _trayFullRejected: boolean;
  _tryShowInRunGuide(id: InRunGuideName | number): void;
  _urgentVisual: boolean;
  _wrongStreak: number;
  cancelPowerupBuy(): void;
  confirmPowerupBuy(): boolean;
  dismissInRunGuide(): boolean;
  routePanelTap(phase: BeadsPhase, x: number, y: number): boolean;
  takeOverFromBot(): boolean;
  tapDebugPanel(x: number, y: number): boolean;
  tuning: BeadsTuning;
  watchPowerupAd(): boolean;
}

/** `[WXG-T-1390]` 棋盘/托盘交互与落子协调器 host：逐字段 getter 惰性回指 `self._X`（换关重建后 仍取最新引用），写口一律落回本类真源（⛔ 协调器不另持状态）；构造一次、零每帧分配。 跨协调器（步进/提示域）腿经本类委派 `_stepHint`（⛔ 同级互引）。 */
export function buildBoardInteractionHost(t: BoardStepWiringTarget): BoardInteractionCoordinatorHost {
  return {
    get phase() { return t._machine.current; },
    get tray() { return t._play._tray; },
    get fx() { return t._fx; },
    get grid() { return t._grid; },
    get layout() { return t._play._layout; },
    get board() { return t._board; },
    get settings() { return t._settings; },
    get conservation() { return t._conservation; },
    get locateScratch() { return t._locateScratch; },
    get smartBounds() { return t._smartBounds; },
    get flowModifiers() { return t._flowModifiers; },
    get levels() { return t._levels; },
    get levelIndex() { return t._play._levelIndex; },
    get mode() { return t._play._mode; },
    get tuning() { return t.tuning; },
    get save() { return t._progress._save; },
    get sprint() { return t._play._sprint; },
    get sprintCap() { return t._progress._sprintCap; },
    get timer() { return t._timer; },
    get boardTaps() { return t._boardTaps; },
    get runClockMs() { return t._play._runClockMs; },
    get placeStreak() { return t._placeStreak; },
    get onSaveWritten() { return t._progress._onSaveWritten; },
    get assist() { return t._assist; },
    get boardSelected() { return t._play._boardSelected; }, set boardSelected(v: BoardAnchor | null) { t._play._boardSelected = v; },
    get lastValidActionMs() { return t._play._lastValidActionMs; }, set lastValidActionMs(v: number) { t._play._lastValidActionMs = v; },
    get castFreezeRemainingSec() { return t._castFreezeRemainingSec; }, set castFreezeRemainingSec(v: number) { t._castFreezeRemainingSec = v; },
    get clockArmed() { return t._clockArmed; }, set clockArmed(v: boolean) { t._clockArmed = v; },
    get smartMs() { return t._play._smartMs; }, set smartMs(v: number) { t._play._smartMs = v; },
    get smartPath() { return t._play._smartPath; }, set smartPath(v: number) { t._play._smartPath = v; },
    get smartColor() { return t._play._smartColor; }, set smartColor(v: number) { t._play._smartColor = v; },
    get smartRefRow() { return t._play._smartRefRow; }, set smartRefRow(v: number) { t._play._smartRefRow = v; },
    get smartRefCol() { return t._play._smartRefCol; }, set smartRefCol(v: number) { t._play._smartRefCol = v; },
    get smartMask() { return t._play._smartMask; }, set smartMask(v: number) { t._play._smartMask = v; },
    get selectedIdleMs() { return t._play._selectedIdleMs; }, set selectedIdleMs(v: number) { t._play._selectedIdleMs = v; },
    get selectedIdleFired() { return t._play._selectedIdleFired; }, set selectedIdleFired(v: boolean) { t._play._selectedIdleFired = v; },
    get locateCooldownMs() { return t._play._locateCooldownMs; }, set locateCooldownMs(v: number) { t._play._locateCooldownMs = v; },
    get placeWindow() { return t._placeWindow; }, set placeWindow(v: number) { t._placeWindow = v; },
    get retrieveExtendedSincePlace() { return t._play._retrieveExtendedSincePlace; }, set retrieveExtendedSincePlace(v: boolean) { t._play._retrieveExtendedSincePlace = v; },
    get onboardDone() { return t._progress._onboardDone; }, set onboardDone(v: boolean) { t._progress._onboardDone = v; },
    get onboardPlacedGroups() { return t._progress._onboardPlacedGroups; }, set onboardPlacedGroups(v: number) { t._progress._onboardPlacedGroups = v; },
    get onboardPlacedBeads() { return t._progress._onboardPlacedBeads; }, set onboardPlacedBeads(v: number) { t._progress._onboardPlacedBeads = v; },
    get trayFullRejected() { return t._play._trayFullRejected; }, set trayFullRejected(v: boolean) { t._play._trayFullRejected = v; },
    get isNewBest() { return t._progress._isNewBest; }, set isNewBest(v: boolean) { t._progress._isNewBest = v; },
    get sprintBestScore() { return t._progress._sprintBestScore; }, set sprintBestScore(v: number) { t._progress._sprintBestScore = v; },
    get sprintBestStage() { return t._progress._sprintBestStage; }, set sprintBestStage(v: number) { t._progress._sprintBestStage = v; },
    transitionTo(phase: BeadsPhase) { t._machine.transition(phase); },
    emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]) { t._emit(type, payload); },
    reportCommand(type: ReplayCommandType, args: ReplayCommandArgs) { t._reportCommand(type, args); },
    countAction(ok: boolean) { return t._countAction(ok); },
    sfx(clipId: string) { t._sfx(clipId); },
    dismissInRunGuide() { t.dismissInRunGuide(); },
    maybeGuideBlockedZeroEmpty(color: number) { t._maybeGuideBlockedZeroEmpty(color); },
    afterTrayInsert() { t._afterTrayInsert(); },
    armDeniedFx(row: number, col: number) { t._armDeniedFx(row, col); },
    breakPlaceCombo(reason: 'wrong' | 'timeout') { t._breakPlaceCombo(reason); },
    armPlaceActionBeat(row: number, col: number, batchId: number, pushedFlight: boolean, placedCount: number, isDirectFill: boolean) { t._armPlaceActionBeat(row, col, batchId, pushedFlight, placedCount, isDirectFill); },
    loadStage(n: number) { t._loadStage(n); },
    trayDrawRows() { return t._trayDrawRows(); },
    armLocateHint(row: number, col: number, colorIdx: number, source: 1 | 2 | 3, kind: 1 | 2 | 3, originX = 0, originY = 0) { t._stepHint._armLocateHint(row, col, colorIdx, source, kind, originX, originY); },
    resetSelectedIdle(resetKey = false) { t._stepHint._resetSelectedIdle(resetKey); },
    noteWrongTap() { t._stepHint._noteWrongTap(); },
    hintBestNext(source: 1 | 2 | 3, originX = 0, originY = 0) { return t._stepHint._hintBestNext(source, originX, originY); },
  };
}

/** `[WXG-T-1390]` 步进/提示协调器 host：同上口径；跨协调器（棋盘交互域）腿经本类委派 `_boardInteraction`。 */
export function buildStepHintHost(t: BoardStepWiringTarget, opts: { onboardingEnabled: () => boolean }): StepHintCoordinatorHost {
  return {
    get phase() { return t._machine.current; },
    get tray() { return t._play._tray; },
    get fx() { return t._fx; },
    get grid() { return t._grid; },
    get layout() { return t._play._layout; }, set layout(v: GridLayout) { t._play._layout = v; },
    get board() { return t._board; },
    get settings() { return t._settings; },
    get locateScratch() { return t._locateScratch; },
    get idlePicks() { return t._idlePicks; },
    get flowModifiers() { return t._flowModifiers; },
    get levels() { return t._levels; },
    get levelIndex() { return t._play._levelIndex; },
    get mode() { return t._play._mode; },
    get tuning() { return t.tuning; },
    get timer() { return t._timer; },
    get sprint() { return t._play._sprint; },
    get placeStreak() { return t._placeStreak; },
    get boardTaps() { return t._boardTaps; },
    buyConfirmAdUsable() { return t._powerupCoord.buyConfirmAdUsable(); },
    get hud() { return t._hud; },
    get rankPanel() { return t._rankPanel; },
    get pendingBuy() { return t._pendingBuy; },
    get assist() { return t._assist; },
    get apprenticeRank() { return t._play._apprenticeRank; },
    get hourglassInventoryCount() { return t._play._hourglassInventoryCount; },
    get runClockMs() { return t._play._runClockMs; },
    get lastValidActionMs() { return t._play._lastValidActionMs; },
    get onboardingEnabled() { return opts.onboardingEnabled(); },
    get panelHit() { return t._session._panelHit; },
    get onboardDone() { return t._progress._onboardDone; },
    // `[WXG-T-1428 · spec §3.1]` Layer A 强引导接线（读档 / 落档 / 几何 / 退场落盘）。
    get tutorialEnabled() { return t._tutorialEnabled; },
    get replaySandbox() { return t._progress._replaySandbox; },
    get level1ClearedBefore() { return (t._starsByLevel[0] ?? 0) > 0; },
    get hudDy() { return t._hudDy(); },
    get safeTop() { return t._safeTop; },
    get capsuleBottom() { return t._capsuleBottom; },
    get hourglassSlotEnabled() { return t._play._hourglassSlotEnabled; },
    get powerupBarVisible() { return t._play._powerupBarVisible; },
    get activePowerupSlots() { return t._play._activePowerupSlots; },
    readTutorialFlags() { return t._getTutorialFlags(); },
    markTutorialFlag(flag: TutorialFlagKey, value: boolean) { t._markTutorialFlag(flag, value); },
    completeOnboarding() { t._boardInteraction._completeOnboarding(); },
    // `[WXG-T-1428 · T-Fix-02]` Scene 4 道具经济直施校验与落地后提交腿（经 `_powerupCoord` 跨协调器腿，⛔ 同级互引）。
    powerupCastable(type: AllPowerupType) { return t._powerupCoord.canAffordDirect(type); },
    commitTutorialScene4Consume() { t._powerupCoord.commitTutorialScene4Consume(); },
    routeAimingTap(x: number, y: number) { return t._powerupCoord.routeAimingTap(x, y, t._hudDy(), t._play._tray.capacity, t._trayDrawRows(), t.tuning.width, (px, py) => t._hitGridCell(px, py)); },
    get powerupBusy() { return t._fx.powerupVfx.aimingPowerup !== '' || t._fx.powerupFxActive || t._fx.powerupVfx.hourglassFxElapsedMs >= 0 || t._pendingBuy !== null || t._solverFx.active; },
    get boardSelected() { return t._play._boardSelected; }, set boardSelected(v: BoardAnchor | null) { t._play._boardSelected = v; },
    get idleHintCount() { return t._play._idleHintCount; }, set idleHintCount(v: number) { t._play._idleHintCount = v; },
    get idleMs() { return t._play._idleMs; }, set idleMs(v: number) { t._play._idleMs = v; },
    get idleAvoidMask() { return t._play._idleAvoidMask; }, set idleAvoidMask(v: number) { t._play._idleAvoidMask = v; },
    get idleNeedMs() { return t._play._idleNeedMs; }, set idleNeedMs(v: number) { t._play._idleNeedMs = v; },
    get lastSelectedKey() { return t._play._lastSelectedKey; }, set lastSelectedKey(v: number) { t._play._lastSelectedKey = v; },
    get selectedIdleMs() { return t._play._selectedIdleMs; }, set selectedIdleMs(v: number) { t._play._selectedIdleMs = v; },
    get selectedIdleFired() { return t._play._selectedIdleFired; }, set selectedIdleFired(v: boolean) { t._play._selectedIdleFired = v; },
    get wrongStreak() { return t._play._wrongStreak; }, set wrongStreak(v: number) { t._play._wrongStreak = v; },
    get blindStreak() { return t._play._blindStreak; }, set blindStreak(v: number) { t._play._blindStreak = v; },
    get lastAnyHintMs() { return t._play._lastAnyHintMs; }, set lastAnyHintMs(v: number) { t._play._lastAnyHintMs = v; },
    get urgentVisual() { return t._play._urgentVisual; }, set urgentVisual(v: boolean) { t._play._urgentVisual = v; },
    get openingHintMs() { return t._play._openingHintMs; }, set openingHintMs(v: number) { t._play._openingHintMs = v; },
    get freezeRemainingSec() { return t._play._freezeRemainingSec; }, set freezeRemainingSec(v: number) { t._play._freezeRemainingSec = v; },
    get freezeTotalSec() { return t._freezeTotalSec; }, set freezeTotalSec(v: number) { t._freezeTotalSec = v; },
    get freezeThawWarned() { return t._play._freezeThawWarned; }, set freezeThawWarned(v: boolean) { t._play._freezeThawWarned = v; },
    get castFreezeRemainingSec() { return t._castFreezeRemainingSec; }, set castFreezeRemainingSec(v: number) { t._castFreezeRemainingSec = v; },
    get clockArmed() { return t._clockArmed; }, set clockArmed(v: boolean) { t._clockArmed = v; },
    get playingMs() { return t._play._playingMs; }, set playingMs(v: number) { t._play._playingMs = v; },
    get locateCooldownMs() { return t._play._locateCooldownMs; }, set locateCooldownMs(v: number) { t._play._locateCooldownMs = v; },
    get placeWindow() { return t._placeWindow; }, set placeWindow(v: number) { t._placeWindow = v; },
    get lastLayoutZoom() { return t._play._lastLayoutZoom; }, set lastLayoutZoom(v: number) { t._play._lastLayoutZoom = v; },
    get beadLod() { return t._play._beadLod; }, set beadLod(v: boolean) { t._play._beadLod = v; },
    get consumedTap() { return t._play._consumedTap; }, set consumedTap(v: boolean) { t._play._consumedTap = v; },
    get clearPanelPending() { return t._session._clearPanelPending; }, set clearPanelPending(v: boolean) { t._session._clearPanelPending = v; },
    transitionTo(phase: BeadsPhase) { t._machine.transition(phase); },
    emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]) { t._emit(type, payload); },
    breakPlaceCombo(reason: 'wrong' | 'timeout') { t._breakPlaceCombo(reason); },
    tryShowInRunGuide(id: InRunGuideName | number) { t._tryShowInRunGuide(id); },
    dismissInRunGuide() { t.dismissInRunGuide(); },
    trayDrawRows() { return t._trayDrawRows(); },
    hitGridCell(x: number, y: number) { return t._hitGridCell(x, y); },
    takeOverFromBot() { return t.takeOverFromBot(); },
    watchPowerupAd() { return t.watchPowerupAd(); },
    confirmPowerupBuy() { return t.confirmPowerupBuy(); },
    cancelPowerupBuy() { t.cancelPowerupBuy(); },
    tapDebugPanel(x: number, y: number) { return t.tapDebugPanel(x, y); },
    routePanelTap(phase: BeadsPhase, x: number, y: number) { return t.routePanelTap(phase, x, y); },
    openClearPanel() { t._openClearPanel(); },
    selectTraySlot(slot: number, soft = false) { return t._boardInteraction.selectTraySlot(slot, soft); },
    selectBoardBead(row: number, col: number, soft = false) { return t._boardInteraction.selectBoardBead(row, col, soft); },
    retrieveSelectedGroup() { return t._boardInteraction.retrieveSelectedGroup(); },
    triggerTrayFullAlert() { t._boardInteraction._triggerTrayFullAlert(); },
    focusLocateCellIfZoomedOut(row: number, col: number) { t._boardInteraction._focusLocateCellIfZoomedOut(row, col); },
  };
}
