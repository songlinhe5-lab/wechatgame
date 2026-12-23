/**
 * F5a · 生命周期调试 / 进度引导协调器宿主面装配（WXG-T-1408）：原构造区
 * L1595–1613 宿主面字面量逐行迁出（`self.`/`this.` → `t.`）。
 */

import type { LifecycleDebugCoordinatorHost } from '../lifecycle-debug-coordinator.js';
import type { ProgressionGuideCoordinatorHost } from '../progression-guide-coordinator.js';
import type { ApprenticeRank } from '../../../systems/apprentice-track.js';
import type { BoardCameraController } from '../board-camera-controller.js';
import type { BootSetupCoordinator } from '../boot-setup-coordinator.js';
import type { GameServices, ModalLifecycle, OpenDataProvider, SaveManager, StateMachine } from '@wxgame/framework';
import type { ClearPanel } from '../../../systems/clear-panel.js';
import type { ControlMap } from '../control-map.js';
import type { CrashSnapshotIO } from '../crash-snapshot-io.js';
import type { BeadsEvents } from '../../beads-game-types.js';
import type { FinishPanel } from '../../../systems/finish-panel.js';
import type { RunFlowModifiers } from '../../../systems/flow-modifiers.js';
import type { FeedbackFx } from '../feedback-fx.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { ToastTone } from '../../../view/toast-view.js';
import type { BeadsSave } from '../../save-schema.js';
import type { InRunGuideGate } from '../../../systems/progressive-unlock.js';
import type { InputRouter } from '../input-router.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { BeadsPhase, BeadsSnapshot, GameMode } from '../../state.js';
import type { PausePanel } from '../../../systems/pause-panel.js';
import type { PowerupLevels } from '../../../systems/powerup-upgrade.js';
import type { PowerupSystem } from '../../../systems/powerups.js';
import type { RankPanel } from '../../../systems/rank-panel.js';
import type { GameSettings } from '../game-settings.js';
import type { SolverFxController } from '../solver-fx-queue.js';
import type { SprintSettlePanel } from '../../../systems/sprint-settle.js';
import type { Tray } from '../../../entities/tray.js';

/**
 * LifecycleProgressionWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface LifecycleProgressionWiringTarget {
  _apprenticeFlowHandedOff: boolean;
  _apprenticeFlowSeal: boolean;
  _apprenticeRank: ApprenticeRank;
  _board: BoardCameraController;
  _bootErrors: string[];
  _bootSetup: BootSetupCoordinator;
  _buyConfirmModal: ModalLifecycle;
  _cancelSmartSelect(): void;
  _capsuleBottom: number;
  _clearPanel: ClearPanel;
  _controls: ControlMap;
  _crashIO: CrashSnapshotIO;
  _dbgProbed: boolean;
  _dbgSegmented: boolean;
  _debugExpanded: boolean;
  _debugFlags: number;
  _debugPlaytest: boolean;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _failModal: ModalLifecycle;
  _finishPanel: FinishPanel;
  _flowAuraArmed: boolean;
  _flowModifiers: RunFlowModifiers;
  _flowRaw: Partial<RunFlowModifiers>;
  _frameMs: number;
  _frameSeq: number;
  _fx: FeedbackFx;
  _grid: BeadGrid;
  _hasApprenticeFlow: boolean;
  _hasEmptyOfColor(color: number): boolean;
  _hintElapsedMs: number;
  _hintTone: ToastTone;
  _hintTotalMs: number;
  _hintTtlMs: number;
  _hourglassInventoryCount: number;
  _hourglassSlotEnabled: boolean;
  _hydrateLedgerMirrors(save: BeadsSave): void;
  _idleAvoidMask: number;
  _idleHintCount: number;
  _idleMs: number;
  _idleNeedMs: number;
  _inRunGuideGate: InRunGuideGate;
  _inRunGuidesEnabled: boolean;
  _input: InputRouter;
  _lastPlayedIndex: number;
  _lastSelectedKey: number;
  _levelKeys: readonly string[];
  _levels: readonly BeadsLevelRaw[];
  _locateCooldownMs: number;
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _maxUnlockedIndex: number;
  _mode: GameMode;
  _onboardDone: boolean;
  _openDataProvider: OpenDataProvider | null;
  _panel: PausePanel;
  _powerupHint: string;
  _powerupLevels: PowerupLevels;
  _powerups: PowerupSystem;
  _pressedButton: string | null;
  _rankPanel: RankPanel;
  _requestPause(intent: 'manual' | 'system'): void;
  _resetIdleHint(): void;
  _resetSelectedIdle(resetKey?: boolean): void;
  _runClockMs: number;
  _runSmartSelect(): void;
  _safeBottom: number;
  _safeTop: number;
  _save: SaveManager<BeadsSave> | null;
  _saveKey: string;
  _selectedIdleFired: boolean;
  _selectedIdleMs: number;
  _services: GameServices | null;
  _settings: GameSettings;
  _smartMs: number;
  _snapshot: BeadsSnapshot;
  _solverFx: SolverFxController;
  _sprintBestScore: number;
  _sprintBestStage: number;
  _sprintSettle: SprintSettlePanel;
  _tray: Tray;
  _trialBeadStyle: string | null;
  _uiTick: number;
  _unsubs: (() => void)[];
  _urgentVisual: boolean;
  toggleDebugFlag(bit: number): boolean;
}

/** [WXG-T-1393] 生命周期协调器宿主面。 */
export function buildLifecycleHost(t: LifecycleProgressionWiringTarget): LifecycleDebugCoordinatorHost {
  return {
    get _powerups() { return t._powerups; }, get _settings() { return t._settings; }, get _saveKey() { return t._saveKey; }, get _crashIO() { return t._crashIO; }, get _levels() { return t._levels; }, get _levelKeys() { return t._levelKeys; }, get _debugPlaytest() { return t._debugPlaytest; }, get _input() { return t._input; }, get _controls() { return t._controls; }, get _machine() { return t._machine; }, get _board() { return t._board; }, get _solverFx() { return t._solverFx; }, get _fx() { return t._fx; }, get _panel() { return t._panel; }, get _clearPanel() { return t._clearPanel; }, get _finishPanel() { return t._finishPanel; }, get _sprintSettle() { return t._sprintSettle; }, get _failModal() { return t._failModal; }, get _buyConfirmModal() { return t._buyConfirmModal; }, get _rankPanel() { return t._rankPanel; }, get _idleHintCount() { return t._idleHintCount; }, get _idleMs() { return t._idleMs; }, get _idleAvoidMask() { return t._idleAvoidMask; }, get _lastSelectedKey() { return t._lastSelectedKey; }, get _selectedIdleMs() { return t._selectedIdleMs; }, get _snapshot() { return t._snapshot; }, get _debugFlags() { return t._debugFlags; }, get _hintTone() { return t._hintTone; }, get _unsubs() { return t._unsubs; },
    get _services() { return t._services; }, set _services(v) { t._services = v; }, get _openDataProvider() { return t._openDataProvider; }, set _openDataProvider(v) { t._openDataProvider = v; }, get _save() { return t._save; }, set _save(v) { t._save = v; }, get _bootErrors() { return t._bootErrors; }, set _bootErrors(v) { t._bootErrors = v; }, get _maxUnlockedIndex() { return t._maxUnlockedIndex; }, set _maxUnlockedIndex(v) { t._maxUnlockedIndex = v; }, get _lastPlayedIndex() { return t._lastPlayedIndex; }, set _lastPlayedIndex(v) { t._lastPlayedIndex = v; }, get _sprintBestScore() { return t._sprintBestScore; }, set _sprintBestScore(v) { t._sprintBestScore = v; }, get _sprintBestStage() { return t._sprintBestStage; }, set _sprintBestStage(v) { t._sprintBestStage = v; }, get _frameSeq() { return t._frameSeq; }, set _frameSeq(v) { t._frameSeq = v; }, get _runClockMs() { return t._runClockMs; }, set _runClockMs(v) { t._runClockMs = v; }, get _pressedButton() { return t._pressedButton; }, set _pressedButton(v) { t._pressedButton = v; }, get _powerupHint() { return t._powerupHint; }, set _powerupHint(v) { t._powerupHint = v; }, get _hintElapsedMs() { return t._hintElapsedMs; }, set _hintElapsedMs(v) { t._hintElapsedMs = v; }, get _hintTtlMs() { return t._hintTtlMs; }, set _hintTtlMs(v) { t._hintTtlMs = v; }, get _hintTotalMs() { return t._hintTotalMs; }, set _hintTotalMs(v) { t._hintTotalMs = v; }, get _smartMs() { return t._smartMs; }, set _smartMs(v) { t._smartMs = v; }, get _selectedIdleFired() { return t._selectedIdleFired; }, set _selectedIdleFired(v) { t._selectedIdleFired = v; }, get _locateCooldownMs() { return t._locateCooldownMs; }, set _locateCooldownMs(v) { t._locateCooldownMs = v; }, get _urgentVisual() { return t._urgentVisual; }, set _urgentVisual(v) { t._urgentVisual = v; }, get _uiTick() { return t._uiTick; }, set _uiTick(v) { t._uiTick = v; }, get _frameMs() { return t._frameMs; }, set _frameMs(v) { t._frameMs = v; }, get _grid() { return t._grid; }, set _grid(v) { t._grid = v; }, get _debugExpanded() { return t._debugExpanded; }, set _debugExpanded(v) { t._debugExpanded = v; }, get _dbgSegmented() { return t._dbgSegmented; }, set _dbgSegmented(v) { t._dbgSegmented = v; }, get _dbgProbed() { return t._dbgProbed; }, set _dbgProbed(v) { t._dbgProbed = v; }, get _safeTop() { return t._safeTop; }, set _safeTop(v) { t._safeTop = v; }, get _capsuleBottom() { return t._capsuleBottom; }, set _capsuleBottom(v) { t._capsuleBottom = v; }, get _safeBottom() { return t._safeBottom; }, set _safeBottom(v) { t._safeBottom = v; },
    _subscribe() { t._bootSetup._subscribe(); }, _boot() { t._bootSetup._boot(); },
    _hydrateLedgerMirrors(save) { t._hydrateLedgerMirrors(save); },
    _cancelSmartSelect() { t._cancelSmartSelect(); }, _runSmartSelect() { t._runSmartSelect(); },
    _resetIdleHint() { t._resetIdleHint(); }, _resetSelectedIdle(resetKey) { t._resetSelectedIdle(resetKey); },
    toggleDebugFlag(bit) { return t.toggleDebugFlag(bit); }, _requestPause(intent) { t._requestPause(intent); },
  };
}

/** [WXG-T-1393] 进度·引导协调器宿主面。 */
export function buildProgressionHost(t: LifecycleProgressionWiringTarget): ProgressionGuideCoordinatorHost {
  return {
    get _save() { return t._save; }, get _levels() { return t._levels; }, get _levelKeys() { return t._levelKeys; }, get _mode() { return t._mode; }, get _settings() { return t._settings; }, get _fx() { return t._fx; }, get _tray() { return t._tray; }, get _inRunGuideGate() { return t._inRunGuideGate; }, get _machine() { return t._machine; }, get _runClockMs() { return t._runClockMs; },
    get _flowRaw() { return t._flowRaw; }, set _flowRaw(v) { t._flowRaw = v; }, get _flowModifiers() { return t._flowModifiers; }, set _flowModifiers(v) { t._flowModifiers = v; }, get _idleNeedMs() { return t._idleNeedMs; }, set _idleNeedMs(v) { t._idleNeedMs = v; }, get _apprenticeRank() { return t._apprenticeRank; }, set _apprenticeRank(v) { t._apprenticeRank = v; }, get _powerupLevels() { return t._powerupLevels; }, set _powerupLevels(v) { t._powerupLevels = v; }, get _flowAuraArmed() { return t._flowAuraArmed; }, set _flowAuraArmed(v) { t._flowAuraArmed = v; }, get _hasApprenticeFlow() { return t._hasApprenticeFlow; }, set _hasApprenticeFlow(v) { t._hasApprenticeFlow = v; }, get _apprenticeFlowSeal() { return t._apprenticeFlowSeal; }, set _apprenticeFlowSeal(v) { t._apprenticeFlowSeal = v; }, get _apprenticeFlowHandedOff() { return t._apprenticeFlowHandedOff; }, set _apprenticeFlowHandedOff(v) { t._apprenticeFlowHandedOff = v; }, get _inRunGuidesEnabled() { return t._inRunGuidesEnabled; }, set _inRunGuidesEnabled(v) { t._inRunGuidesEnabled = v; }, get _hourglassInventoryCount() { return t._hourglassInventoryCount; }, set _hourglassInventoryCount(v) { t._hourglassInventoryCount = v; }, get _hourglassSlotEnabled() { return t._hourglassSlotEnabled; }, set _hourglassSlotEnabled(v) { t._hourglassSlotEnabled = v; }, get _trialBeadStyle() { return t._trialBeadStyle; }, set _trialBeadStyle(v) { t._trialBeadStyle = v; }, get _sprintBestScore() { return t._sprintBestScore; }, set _sprintBestScore(v) { t._sprintBestScore = v; }, get _sprintBestStage() { return t._sprintBestStage; }, set _sprintBestStage(v) { t._sprintBestStage = v; }, get _maxUnlockedIndex() { return t._maxUnlockedIndex; }, set _maxUnlockedIndex(v) { t._maxUnlockedIndex = v; }, get _lastPlayedIndex() { return t._lastPlayedIndex; }, set _lastPlayedIndex(v) { t._lastPlayedIndex = v; }, get _onboardDone() { return t._onboardDone; }, set _onboardDone(v) { t._onboardDone = v; },
    _hydrateLedgerMirrors(save) { t._hydrateLedgerMirrors(save); }, _hasEmptyOfColor(color) { return t._hasEmptyOfColor(color); },
    _emit(type, payload) { t._emit(type, payload); },
  };
}
