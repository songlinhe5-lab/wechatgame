/**
 * F5a · 棋盘交互 / 步进提示协调器宿主面装配（WXG-T-1408）：原构造区 L1397–1541
 * 宿主面字面量逐行迁出（`self.`/`this.` → `t.`）。跨协调器腿经本类既有委派点
 * （⛔ 同级互引）。`onboardingEnabled` 经显式参数桥接静态门。
 */

import type { BeadsPhase, GameMode } from '../../state.js';
import type { BeadsEvents, ReplayCommandArgs, ReplayCommandType } from '../../beads-game-types.js';
import type { BoardAnchor, BoardTapRouter } from '../board-tap-router.js';
import type { InRunGuideName } from '../../../systems/progressive-unlock.js';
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
import type { RankPanel } from '../../../systems/rank-panel.js';
import type { BeadsSave } from '../../save-schema.js';
import type { GameSettings } from '../game-settings.js';
import type { SprintTracker } from '../../../systems/sprint.js';
import type { GameTimer } from '../../../systems/timer.js';
import type { Tray } from '../../../entities/tray.js';
import type { GridLayout } from '../../../config/tuning/board-camera.js';
import type { AllPowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { BeadsTuning } from '../../../config/tuning/gameplay-scoring.js';

/**
 * BoardStepWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface BoardStepWiringTarget {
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
    get tray() { return t._tray; },
    get fx() { return t._fx; },
    get grid() { return t._grid; },
    get layout() { return t._layout; },
    get board() { return t._board; },
    get settings() { return t._settings; },
    get conservation() { return t._conservation; },
    get locateScratch() { return t._locateScratch; },
    get smartBounds() { return t._smartBounds; },
    get flowModifiers() { return t._flowModifiers; },
    get levels() { return t._levels; },
    get levelIndex() { return t._levelIndex; },
    get mode() { return t._mode; },
    get tuning() { return t.tuning; },
    get save() { return t._save; },
    get sprint() { return t._sprint; },
    get sprintCap() { return t._sprintCap; },
    get timer() { return t._timer; },
    get boardTaps() { return t._boardTaps; },
    get runClockMs() { return t._runClockMs; },
    get placeStreak() { return t._placeStreak; },
    get onSaveWritten() { return t._onSaveWritten; },
    get assist() { return t._assist; },
    get boardSelected() { return t._boardSelected; }, set boardSelected(v: BoardAnchor | null) { t._boardSelected = v; },
    get lastValidActionMs() { return t._lastValidActionMs; }, set lastValidActionMs(v: number) { t._lastValidActionMs = v; },
    get castFreezeRemainingSec() { return t._castFreezeRemainingSec; }, set castFreezeRemainingSec(v: number) { t._castFreezeRemainingSec = v; },
    get clockArmed() { return t._clockArmed; }, set clockArmed(v: boolean) { t._clockArmed = v; },
    get smartMs() { return t._smartMs; }, set smartMs(v: number) { t._smartMs = v; },
    get smartPath() { return t._smartPath; }, set smartPath(v: number) { t._smartPath = v; },
    get smartColor() { return t._smartColor; }, set smartColor(v: number) { t._smartColor = v; },
    get smartRefRow() { return t._smartRefRow; }, set smartRefRow(v: number) { t._smartRefRow = v; },
    get smartRefCol() { return t._smartRefCol; }, set smartRefCol(v: number) { t._smartRefCol = v; },
    get smartMask() { return t._smartMask; }, set smartMask(v: number) { t._smartMask = v; },
    get selectedIdleMs() { return t._selectedIdleMs; }, set selectedIdleMs(v: number) { t._selectedIdleMs = v; },
    get selectedIdleFired() { return t._selectedIdleFired; }, set selectedIdleFired(v: boolean) { t._selectedIdleFired = v; },
    get locateCooldownMs() { return t._locateCooldownMs; }, set locateCooldownMs(v: number) { t._locateCooldownMs = v; },
    get placeWindow() { return t._placeWindow; }, set placeWindow(v: number) { t._placeWindow = v; },
    get retrieveExtendedSincePlace() { return t._retrieveExtendedSincePlace; }, set retrieveExtendedSincePlace(v: boolean) { t._retrieveExtendedSincePlace = v; },
    get onboardDone() { return t._onboardDone; }, set onboardDone(v: boolean) { t._onboardDone = v; },
    get onboardPlacedGroups() { return t._onboardPlacedGroups; }, set onboardPlacedGroups(v: number) { t._onboardPlacedGroups = v; },
    get onboardPlacedBeads() { return t._onboardPlacedBeads; }, set onboardPlacedBeads(v: number) { t._onboardPlacedBeads = v; },
    get trayFullRejected() { return t._trayFullRejected; }, set trayFullRejected(v: boolean) { t._trayFullRejected = v; },
    get isNewBest() { return t._isNewBest; }, set isNewBest(v: boolean) { t._isNewBest = v; },
    get sprintBestScore() { return t._sprintBestScore; }, set sprintBestScore(v: number) { t._sprintBestScore = v; },
    get sprintBestStage() { return t._sprintBestStage; }, set sprintBestStage(v: number) { t._sprintBestStage = v; },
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
    get tray() { return t._tray; },
    get fx() { return t._fx; },
    get grid() { return t._grid; },
    get layout() { return t._layout; }, set layout(v: GridLayout) { t._layout = v; },
    get board() { return t._board; },
    get settings() { return t._settings; },
    get locateScratch() { return t._locateScratch; },
    get idlePicks() { return t._idlePicks; },
    get flowModifiers() { return t._flowModifiers; },
    get levels() { return t._levels; },
    get levelIndex() { return t._levelIndex; },
    get mode() { return t._mode; },
    get tuning() { return t.tuning; },
    get timer() { return t._timer; },
    get sprint() { return t._sprint; },
    get placeStreak() { return t._placeStreak; },
    get boardTaps() { return t._boardTaps; },
    buyConfirmAdUsable() { return t._powerupCoord.buyConfirmAdUsable(); },
    get hud() { return t._hud; },
    get rankPanel() { return t._rankPanel; },
    get pendingBuy() { return t._pendingBuy; },
    get assist() { return t._assist; },
    get apprenticeRank() { return t._apprenticeRank; },
    get hourglassInventoryCount() { return t._hourglassInventoryCount; },
    get runClockMs() { return t._runClockMs; },
    get lastValidActionMs() { return t._lastValidActionMs; },
    get onboardingEnabled() { return opts.onboardingEnabled(); },
    get panelHit() { return t._panelHit; },
    get onboardDone() { return t._onboardDone; },
    get boardSelected() { return t._boardSelected; }, set boardSelected(v: BoardAnchor | null) { t._boardSelected = v; },
    get idleHintCount() { return t._idleHintCount; }, set idleHintCount(v: number) { t._idleHintCount = v; },
    get idleMs() { return t._idleMs; }, set idleMs(v: number) { t._idleMs = v; },
    get idleAvoidMask() { return t._idleAvoidMask; }, set idleAvoidMask(v: number) { t._idleAvoidMask = v; },
    get idleNeedMs() { return t._idleNeedMs; }, set idleNeedMs(v: number) { t._idleNeedMs = v; },
    get lastSelectedKey() { return t._lastSelectedKey; }, set lastSelectedKey(v: number) { t._lastSelectedKey = v; },
    get selectedIdleMs() { return t._selectedIdleMs; }, set selectedIdleMs(v: number) { t._selectedIdleMs = v; },
    get selectedIdleFired() { return t._selectedIdleFired; }, set selectedIdleFired(v: boolean) { t._selectedIdleFired = v; },
    get wrongStreak() { return t._wrongStreak; }, set wrongStreak(v: number) { t._wrongStreak = v; },
    get blindStreak() { return t._blindStreak; }, set blindStreak(v: number) { t._blindStreak = v; },
    get lastAnyHintMs() { return t._lastAnyHintMs; }, set lastAnyHintMs(v: number) { t._lastAnyHintMs = v; },
    get urgentVisual() { return t._urgentVisual; }, set urgentVisual(v: boolean) { t._urgentVisual = v; },
    get openingHintMs() { return t._openingHintMs; }, set openingHintMs(v: number) { t._openingHintMs = v; },
    get freezeRemainingSec() { return t._freezeRemainingSec; }, set freezeRemainingSec(v: number) { t._freezeRemainingSec = v; },
    get freezeTotalSec() { return t._freezeTotalSec; }, set freezeTotalSec(v: number) { t._freezeTotalSec = v; },
    get freezeThawWarned() { return t._freezeThawWarned; }, set freezeThawWarned(v: boolean) { t._freezeThawWarned = v; },
    get castFreezeRemainingSec() { return t._castFreezeRemainingSec; }, set castFreezeRemainingSec(v: number) { t._castFreezeRemainingSec = v; },
    get clockArmed() { return t._clockArmed; }, set clockArmed(v: boolean) { t._clockArmed = v; },
    get playingMs() { return t._playingMs; }, set playingMs(v: number) { t._playingMs = v; },
    get locateCooldownMs() { return t._locateCooldownMs; }, set locateCooldownMs(v: number) { t._locateCooldownMs = v; },
    get placeWindow() { return t._placeWindow; }, set placeWindow(v: number) { t._placeWindow = v; },
    get lastLayoutZoom() { return t._lastLayoutZoom; }, set lastLayoutZoom(v: number) { t._lastLayoutZoom = v; },
    get beadLod() { return t._beadLod; }, set beadLod(v: boolean) { t._beadLod = v; },
    get consumedTap() { return t._consumedTap; }, set consumedTap(v: boolean) { t._consumedTap = v; },
    get clearPanelPending() { return t._clearPanelPending; }, set clearPanelPending(v: boolean) { t._clearPanelPending = v; },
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
