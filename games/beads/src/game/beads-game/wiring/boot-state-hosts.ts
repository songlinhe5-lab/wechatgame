/**
 * F5a · 状态机构建 / 启动装配协调器宿主面装配（WXG-T-1408）：原构造区 L1546–1592
 * 宿主面字面量逐行迁出（`self.`/`this.` → `t.`）。boot-setup 的音频派发腿经
 * 本类回接（⛔ 协调器直引 effects-dispatch 同级腿）。
 */

import { attachAudioCues } from '../effects-dispatch.js';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { BootSetupCoordinatorHost } from '../boot-setup-coordinator.js';
import type { ApprenticeRank } from '../../../systems/apprentice-track.js';
import type { BoardCameraController } from '../board-camera-controller.js';
import type { BoardAnchor } from '../board-tap-router.js';
import type { GameServices, ModalLifecycle, SaveManager, StateMachine } from '@wxgame/framework';
import type { ClearCoinGrant } from '../../meta-state.js';
import type { ArtisanOrderKind, ClearPanel } from '../../../systems/clear-panel.js';
import type { BeadConservation } from '../bead-conservation.js';
import type { CrashSnapshotIO } from '../crash-snapshot-io.js';
import type { BeadsEvents } from '../../beads-game-types.js';
import type { FinishPanel } from '../../../systems/finish-panel.js';
import type { BeadsSave, FirstClearRecord } from '../../save-schema.js';
import type { RunFlowModifiers } from '../../../systems/flow-modifiers.js';
import type { FeedbackFx } from '../feedback-fx.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { InRunGuideGate, InRunGuideName } from '../../../systems/progressive-unlock.js';
import type { InputRouter } from '../input-router.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { BeadsPhase, GameMode } from '../../state.js';
import type { PausePanel } from '../../../systems/pause-panel.js';
import type { PowerupSystem } from '../../../systems/powerups.js';
import type { ProgressionGuideCoordinator } from '../progression-guide-coordinator.js';
import type { GameSettings } from '../game-settings.js';
import type { SolverFxController } from '../solver-fx-queue.js';
import type { Spawner } from '../../../systems/spawner.js';
import type { SprintTracker } from '../../../systems/sprint.js';
import type { SprintSettlePanel } from '../../../systems/sprint-settle.js';
import type { GameTimer } from '../../../systems/timer.js';
import type { Tray } from '../../../entities/tray.js';
import type { GridLayout } from '../../../config/tuning/board-camera.js';
import type { AllPowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { BeadsTuning } from '../../../config/tuning/gameplay-scoring.js';

/**
 * BootStateWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface BootStateWiringTarget {
  _actionsPlaying: number;
  _apprenticeRank: ApprenticeRank;
  _armClockOnStart: boolean;
  _assist: 'off' | 'bot';
  _beadLod: boolean;
  _bestComboByUid: Record<string, number>;
  _board: BoardCameraController;
  _boardSelected: BoardAnchor | null;
  _bootErrors: string[];
  _buyConfirmModal: ModalLifecycle;
  _calmMode: boolean;
  _cancelSmartSelect(): void;
  _castFreezeCountThisLevel: number;
  _castFreezeRemainingSec: number;
  _clearApprenticeUnlockLine: string;
  _clearArtisanOrderFirst: boolean;
  _clearArtisanOrderTitle: string;
  _clearCoins: ClearCoinGrant | null;
  _clearDifficultyMul: number;
  _clearDoubled: boolean;
  _clearElapsed: number;
  _clearHint(): void;
  _clearIsNewBest: boolean;
  _clearNextTeaserLine: string;
  _clearPanel: ClearPanel;
  _clearPanelAgeMs: number;
  _clearPanelPending: boolean;
  _clearPostcardShareVisible: boolean;
  _clearReviveBookkeeping(): void;
  _clearScorePrevBest: number;
  _clearSkinsShortcutVisible: boolean;
  _clearStarsAnnounced: number;
  _clock: () => number;
  _clockArmed: boolean;
  _comboBonusMilestoneCount: number;
  _comboBonusSec: number;
  _comboBonusTimeGivenMask: number;
  _conservation: BeadConservation;
  _crashIO: CrashSnapshotIO;
  _dailyDateKey: string;
  _debugPlaytest: boolean;
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _failConfirming: boolean;
  _failModal: ModalLifecycle;
  _failStreakCount: number;
  _failStreakLevelKey: string;
  _finishEndIndex: number;
  _finishPanel: FinishPanel;
  _finishReturnToClear: boolean;
  _finishRowsAnnounced: number;
  _firstClearByUid: Record<string, FirstClearRecord>;
  _flowAuraArmed: boolean;
  _flowModifiers: RunFlowModifiers;
  _flowRaw: Partial<RunFlowModifiers>;
  _frameSeq: number;
  _freezeRemainingSec: number;
  _freezeThawWarned: boolean;
  _freezeTotalSec: number;
  _fx: FeedbackFx;
  _grid: BeadGrid;
  _hasApprenticeFlow: boolean;
  _inRunGuideGate: InRunGuideGate;
  _input: InputRouter;
  _isNewBest: boolean;
  _lastAnyHintMs: number;
  _lastLayoutZoom: number;
  _lastPlayedIndex: number;
  _lastReportedRankTotal: number;
  _lastSettleScore: number;
  _lastStars: number;
  _lastValidActionMs: number;
  _layout: GridLayout;
  _levelIndex: number;
  _levelKeys: readonly string[];
  _levels: readonly BeadsLevelRaw[];
  _locateCooldownMs: number;
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _maxPlaceCombo: number;
  _maybeColorCue(colorIdx: number, row: number, col: number): void;
  _mode: GameMode;
  _noBootAssembly: boolean;
  _onAdError(): void;
  _onAdRewarded(): void;
  _onArtisanOrderComplete?: (levelId: string, kind: ArtisanOrderKind) => boolean;
  _onClearCoins?: (stars: number, isBoss: boolean, prevStars: number) => ClearCoinGrant | undefined;
  _onDailyClear?: (dateKey: string, settleScore: number, stars: number) => ClearCoinGrant | null | undefined;
  _onZenClear?: () => void;
  _onboardDone: boolean;
  _onboardPlacedBeads: number;
  _onboardPlacedGroups: number;
  _openFailModal(): void;
  _openingHintMs: number;
  _openingTagText(): string;
  _panel: PausePanel;
  _pauseIntent: 'manual' | 'system' | null;
  _pendingBuy: AllPowerupType | null;
  _pendingCombos: { active: boolean; batchId: number; streak: number; tier: number; kind: number; row: number; col: number; beatPoints: number; bonusSec: number }[];
  _persistProgress(): void;
  _placeStreak: number;
  _placeTier: number;
  _placeUpFrame: number;
  _placeWindow: number;
  _placeWindowMax: number;
  _playingMs: number;
  _powerups: PowerupSystem;
  _progression: ProgressionGuideCoordinator;
  _recordSprintEnd(): void;
  _refreshApprenticeFlow(): void;
  _replayRevived: boolean;
  _replaySandbox: boolean;
  _resetIdleHint(): void;
  _resetSelectedIdle(resetKey?: boolean): void;
  _retrieveExtendedSincePlace: boolean;
  _reviveBonusSec: number;
  _reviveCount: number;
  _runClockMs: number;
  _runFlowScore: number;
  _save: SaveManager<BeadsSave> | null;
  _services: GameServices | null;
  _settings: GameSettings;
  _settleBestByUid: Record<string, number>;
  _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void;
  _solverFx: SolverFxController;
  _spawner: Spawner;
  _sprint: SprintTracker;
  _sprintCap: number;
  _sprintSettle: SprintSettlePanel;
  _stageIndex: number;
  _starJudgeBonusSec: number;
  _starsByLevel: number[];
  _stepFinish(dt: number): void;
  _stepLevelClear(dt: number): void;
  _stepPlaying(dt: number): void;
  _tierThisLevel: number;
  _timer: GameTimer;
  _tray: Tray;
  _trialArmedInRun: boolean;
  _trialBeadStyle: string | null;
  _tryShowInRunGuide(id: InRunGuideName | number): void;
  _unplacedTotal(): number;
  _unsubs: (() => void)[];
  _urgentVisual: boolean;
  _watchingAd: boolean;
  actionsThisLevel: number;
  activeBeadStyle: string;
  clearDoubleAvailable: boolean;
  elapsedPlayingMs: number;
  revived: boolean;
  tapsThisLevel: number;
  tuning: BeadsTuning;
}

/** [WXG-T-1393] 状态机构建宿主面（getter 惰性回指；回调形参 `game` 即本对象）。 */
export function buildStateMachineHost(t: BootStateWiringTarget): StateMachineBuilderHost {
  return {
    get _panel() { return t._panel; }, get _clearPanel() { return t._clearPanel; }, get _finishPanel() { return t._finishPanel; }, get _sprintSettle() { return t._sprintSettle; }, get _failModal() { return t._failModal; }, get _fx() { return t._fx; }, get _crashIO() { return t._crashIO; }, get _tray() { return t._tray; }, get _grid() { return t._grid; }, get _timer() { return t._timer; },
    get _powerups() { return t._powerups; }, get _levels() { return t._levels; }, get _levelIndex() { return t._levelIndex; }, get _mode() { return t._mode; }, get _levelKeys() { return t._levelKeys; }, get _starsByLevel() { return t._starsByLevel; }, get _settleBestByUid() { return t._settleBestByUid; }, get _bestComboByUid() { return t._bestComboByUid; }, get _firstClearByUid() { return t._firstClearByUid; }, get _clock() { return t._clock; },
    get _services() { return t._services; }, get _replaySandbox() { return t._replaySandbox; }, get _dailyDateKey() { return t._dailyDateKey; }, get _calmMode() { return t._calmMode; }, get _tierThisLevel() { return t._tierThisLevel; }, get _reviveBonusSec() { return t._reviveBonusSec; }, get _freezeTotalSec() { return t._freezeTotalSec; }, get _starJudgeBonusSec() { return t._starJudgeBonusSec; }, get _maxPlaceCombo() { return t._maxPlaceCombo; }, get _runFlowScore() { return t._runFlowScore; },
    get _onZenClear() { return t._onZenClear; }, get _onDailyClear() { return t._onDailyClear; }, get _onClearCoins() { return t._onClearCoins; }, get _onArtisanOrderComplete() { return t._onArtisanOrderComplete; },
    get revived() { return t.revived; }, get elapsedPlayingMs() { return t.elapsedPlayingMs; },
    get tapsThisLevel() { return t.tapsThisLevel; }, get actionsThisLevel() { return t.actionsThisLevel; },
    get clearDoubleAvailable() { return t.clearDoubleAvailable; },
    get _pauseIntent() { return t._pauseIntent; }, set _pauseIntent(v) { t._pauseIntent = v; }, get _lastReportedRankTotal() { return t._lastReportedRankTotal; }, set _lastReportedRankTotal(v) { t._lastReportedRankTotal = v; }, get _failConfirming() { return t._failConfirming; }, set _failConfirming(v) { t._failConfirming = v; }, get _finishReturnToClear() { return t._finishReturnToClear; }, set _finishReturnToClear(v) { t._finishReturnToClear = v; }, get _clearDoubled() { return t._clearDoubled; }, set _clearDoubled(v) { t._clearDoubled = v; }, get _failStreakCount() { return t._failStreakCount; }, set _failStreakCount(v) { t._failStreakCount = v; }, get _failStreakLevelKey() { return t._failStreakLevelKey; }, set _failStreakLevelKey(v) { t._failStreakLevelKey = v; }, get _boardSelected() { return t._boardSelected; }, set _boardSelected(v) { t._boardSelected = v; },
    get _clearPanelPending() { return t._clearPanelPending; }, set _clearPanelPending(v) { t._clearPanelPending = v; }, get _clearStarsAnnounced() { return t._clearStarsAnnounced; }, set _clearStarsAnnounced(v) { t._clearStarsAnnounced = v; }, get _clearElapsed() { return t._clearElapsed; }, set _clearElapsed(v) { t._clearElapsed = v; }, get _lastStars() { return t._lastStars; }, set _lastStars(v) { t._lastStars = v; }, get _clearCoins() { return t._clearCoins; }, set _clearCoins(v) { t._clearCoins = v; }, get _clearIsNewBest() { return t._clearIsNewBest; }, set _clearIsNewBest(v) { t._clearIsNewBest = v; }, get _clearScorePrevBest() { return t._clearScorePrevBest; }, set _clearScorePrevBest(v) { t._clearScorePrevBest = v; }, get _clearDifficultyMul() { return t._clearDifficultyMul; }, set _clearDifficultyMul(v) { t._clearDifficultyMul = v; },
    get _clearPanelAgeMs() { return t._clearPanelAgeMs; }, set _clearPanelAgeMs(v) { t._clearPanelAgeMs = v; }, get _lastSettleScore() { return t._lastSettleScore; }, set _lastSettleScore(v) { t._lastSettleScore = v; }, get _clearArtisanOrderTitle() { return t._clearArtisanOrderTitle; }, set _clearArtisanOrderTitle(v) { t._clearArtisanOrderTitle = v; }, get _clearArtisanOrderFirst() { return t._clearArtisanOrderFirst; }, set _clearArtisanOrderFirst(v) { t._clearArtisanOrderFirst = v; }, get _finishRowsAnnounced() { return t._finishRowsAnnounced; }, set _finishRowsAnnounced(v) { t._finishRowsAnnounced = v; },
    _emit(type, payload) { t._emit(type, payload); }, _sfx(clipId) { t._sfx(clipId); },
    _stepPlaying(dt) { t._stepPlaying(dt); }, _stepLevelClear(dt) { t._stepLevelClear(dt); }, _stepFinish(dt) { t._stepFinish(dt); },
    _persistProgress() { t._persistProgress(); }, _unplacedTotal() { return t._unplacedTotal(); },
    _recordSprintEnd() { t._recordSprintEnd(); }, _openFailModal() { t._openFailModal(); },
  };
}

/** [WXG-T-1393] 启动装配协调器宿主面（跨协调器腿：progression / step-hint / panels / board 经本类既有委派点）。 */
export function buildBootSetupHost(t: BootStateWiringTarget): BootSetupCoordinatorHost {
  return {
    get _save() { return t._save; }, get _levels() { return t._levels; }, get _lastPlayedIndex() { return t._lastPlayedIndex; }, get _mode() { return t._mode; }, get _services() { return t._services; }, get _unsubs() { return t._unsubs; }, get _tray() { return t._tray; }, get _board() { return t._board; }, get _input() { return t._input; }, get _fx() { return t._fx; }, get _settings() { return t._settings; }, get _timer() { return t._timer; }, get _sprint() { return t._sprint; }, get _spawner() { return t._spawner; }, get _powerups() { return t._powerups; }, get _solverFx() { return t._solverFx; }, get _conservation() { return t._conservation; }, get _crashIO() { return t._crashIO; }, get _buyConfirmModal() { return t._buyConfirmModal; }, get _inRunGuideGate() { return t._inRunGuideGate; }, get _starsByLevel() { return t._starsByLevel; }, get _pendingCombos() { return t._pendingCombos; }, get _flowModifiers() { return t._flowModifiers; }, get _flowRaw() { return t._flowRaw; }, get _hasApprenticeFlow() { return t._hasApprenticeFlow; }, get _apprenticeRank() { return t._apprenticeRank; }, get _flowAuraArmed() { return t._flowAuraArmed; }, get _armClockOnStart() { return t._armClockOnStart; }, get _noBootAssembly() { return t._noBootAssembly; }, get _replaySandbox() { return t._replaySandbox; }, get _replayRevived() { return t._replayRevived; }, get _trialBeadStyle() { return t._trialBeadStyle; }, get _debugPlaytest() { return t._debugPlaytest; }, get _frameSeq() { return t._frameSeq; }, get _machine() { return t._machine; },
    get tuning() { return t.tuning; }, get activeBeadStyle() { return t.activeBeadStyle; },
    get _bootErrors() { return t._bootErrors; }, set _bootErrors(v) { t._bootErrors = v; }, get _levelIndex() { return t._levelIndex; }, set _levelIndex(v) { t._levelIndex = v; }, get _grid() { return t._grid; }, set _grid(v) { t._grid = v; }, get _trialArmedInRun() { return t._trialArmedInRun; }, set _trialArmedInRun(v) { t._trialArmedInRun = v; }, get _onboardDone() { return t._onboardDone; }, set _onboardDone(v) { t._onboardDone = v; }, get _calmMode() { return t._calmMode; }, set _calmMode(v) { t._calmMode = v; }, get _failStreakLevelKey() { return t._failStreakLevelKey; }, set _failStreakLevelKey(v) { t._failStreakLevelKey = v; }, get _failStreakCount() { return t._failStreakCount; }, set _failStreakCount(v) { t._failStreakCount = v; }, get _finishEndIndex() { return t._finishEndIndex; }, set _finishEndIndex(v) { t._finishEndIndex = v; }, get _clearArtisanOrderTitle() { return t._clearArtisanOrderTitle; }, set _clearArtisanOrderTitle(v) { t._clearArtisanOrderTitle = v; }, get _clearArtisanOrderFirst() { return t._clearArtisanOrderFirst; }, set _clearArtisanOrderFirst(v) { t._clearArtisanOrderFirst = v; }, get _clearApprenticeUnlockLine() { return t._clearApprenticeUnlockLine; }, set _clearApprenticeUnlockLine(v) { t._clearApprenticeUnlockLine = v; }, get _clearNextTeaserLine() { return t._clearNextTeaserLine; }, set _clearNextTeaserLine(v) { t._clearNextTeaserLine = v; }, get _clearSkinsShortcutVisible() { return t._clearSkinsShortcutVisible; }, set _clearSkinsShortcutVisible(v) { t._clearSkinsShortcutVisible = v; }, get _clearPostcardShareVisible() { return t._clearPostcardShareVisible; }, set _clearPostcardShareVisible(v) { t._clearPostcardShareVisible = v; }, get _locateCooldownMs() { return t._locateCooldownMs; }, set _locateCooldownMs(v) { t._locateCooldownMs = v; }, get _urgentVisual() { return t._urgentVisual; }, set _urgentVisual(v) { t._urgentVisual = v; }, get _openingHintMs() { return t._openingHintMs; }, set _openingHintMs(v) { t._openingHintMs = v; }, get _runClockMs() { return t._runClockMs; }, set _runClockMs(v) { t._runClockMs = v; }, get _lastValidActionMs() { return t._lastValidActionMs; }, set _lastValidActionMs(v) { t._lastValidActionMs = v; }, get _lastAnyHintMs() { return t._lastAnyHintMs; }, set _lastAnyHintMs(v) { t._lastAnyHintMs = v; }, get _actionsPlaying() { return t._actionsPlaying; }, set _actionsPlaying(v) { t._actionsPlaying = v; }, get _playingMs() { return t._playingMs; }, set _playingMs(v) { t._playingMs = v; }, get _assist() { return t._assist; }, set _assist(v) { t._assist = v; }, get _layout() { return t._layout; }, set _layout(v) { t._layout = v; }, get _lastLayoutZoom() { return t._lastLayoutZoom; }, set _lastLayoutZoom(v) { t._lastLayoutZoom = v; }, get _beadLod() { return t._beadLod; }, set _beadLod(v) { t._beadLod = v; }, get _boardSelected() { return t._boardSelected; }, set _boardSelected(v) { t._boardSelected = v; }, get _stageIndex() { return t._stageIndex; }, set _stageIndex(v) { t._stageIndex = v; }, get _tierThisLevel() { return t._tierThisLevel; }, set _tierThisLevel(v) { t._tierThisLevel = v; }, get _clockArmed() { return t._clockArmed; }, set _clockArmed(v) { t._clockArmed = v; }, get _sprintCap() { return t._sprintCap; }, set _sprintCap(v) { t._sprintCap = v; }, get _starJudgeBonusSec() { return t._starJudgeBonusSec; }, set _starJudgeBonusSec(v) { t._starJudgeBonusSec = v; }, get _isNewBest() { return t._isNewBest; }, set _isNewBest(v) { t._isNewBest = v; }, get _onboardPlacedGroups() { return t._onboardPlacedGroups; }, set _onboardPlacedGroups(v) { t._onboardPlacedGroups = v; }, get _onboardPlacedBeads() { return t._onboardPlacedBeads; }, set _onboardPlacedBeads(v) { t._onboardPlacedBeads = v; }, get _reviveCount() { return t._reviveCount; }, set _reviveCount(v) { t._reviveCount = v; }, get _freezeRemainingSec() { return t._freezeRemainingSec; }, set _freezeRemainingSec(v) { t._freezeRemainingSec = v; }, get _freezeTotalSec() { return t._freezeTotalSec; }, set _freezeTotalSec(v) { t._freezeTotalSec = v; }, get _freezeThawWarned() { return t._freezeThawWarned; }, set _freezeThawWarned(v) { t._freezeThawWarned = v; }, get _castFreezeRemainingSec() { return t._castFreezeRemainingSec; }, set _castFreezeRemainingSec(v) { t._castFreezeRemainingSec = v; }, get _castFreezeCountThisLevel() { return t._castFreezeCountThisLevel; }, set _castFreezeCountThisLevel(v) { t._castFreezeCountThisLevel = v; }, get _pendingBuy() { return t._pendingBuy; }, set _pendingBuy(v) { t._pendingBuy = v; }, get _watchingAd() { return t._watchingAd; }, set _watchingAd(v) { t._watchingAd = v; }, get _placeStreak() { return t._placeStreak; }, set _placeStreak(v) { t._placeStreak = v; }, get _placeWindow() { return t._placeWindow; }, set _placeWindow(v) { t._placeWindow = v; }, get _placeWindowMax() { return t._placeWindowMax; }, set _placeWindowMax(v) { t._placeWindowMax = v; }, get _retrieveExtendedSincePlace() { return t._retrieveExtendedSincePlace; }, set _retrieveExtendedSincePlace(v) { t._retrieveExtendedSincePlace = v; }, get _placeTier() { return t._placeTier; }, set _placeTier(v) { t._placeTier = v; }, get _maxPlaceCombo() { return t._maxPlaceCombo; }, set _maxPlaceCombo(v) { t._maxPlaceCombo = v; }, get _runFlowScore() { return t._runFlowScore; }, set _runFlowScore(v) { t._runFlowScore = v; }, get _comboBonusTimeGivenMask() { return t._comboBonusTimeGivenMask; }, set _comboBonusTimeGivenMask(v) { t._comboBonusTimeGivenMask = v; }, get _comboBonusMilestoneCount() { return t._comboBonusMilestoneCount; }, set _comboBonusMilestoneCount(v) { t._comboBonusMilestoneCount = v; }, get _comboBonusSec() { return t._comboBonusSec; }, set _comboBonusSec(v) { t._comboBonusSec = v; }, get _clearIsNewBest() { return t._clearIsNewBest; }, set _clearIsNewBest(v) { t._clearIsNewBest = v; }, get _clearScorePrevBest() { return t._clearScorePrevBest; }, set _clearScorePrevBest(v) { t._clearScorePrevBest = v; }, get _clearDifficultyMul() { return t._clearDifficultyMul; }, set _clearDifficultyMul(v) { t._clearDifficultyMul = v; }, get _clearPanelAgeMs() { return t._clearPanelAgeMs; }, set _clearPanelAgeMs(v) { t._clearPanelAgeMs = v; }, get _placeUpFrame() { return t._placeUpFrame; }, set _placeUpFrame(v) { t._placeUpFrame = v; },
    _emit(type, payload) { t._emit(type, payload); },
    _sfx(clipId, opts) { t._sfx(clipId, opts); },
    _maybeColorCue(colorIdx, row, col) { t._maybeColorCue(colorIdx, row, col); },
    _onAdRewarded() { t._onAdRewarded(); }, _onAdError() { t._onAdError(); }, _clearHint() { t._clearHint(); },
    // [WXG-T-1393] 音频派发腿：boot-setup ⛔ 不直引 effects-dispatch（同级协调器互引红线），经本类回接。
    _attachAudioCues() {
      if (!t._services) return [];
      // [WXG-T-1166 · TODO-AV-03] 第四参 = 普通模式门：`combo:break(timeout)` 音效静默。
      // [WXG-T-1167 · TODO-AV-04] 第五参 = 实时材质门：物理接触双音按 `beadStyle` 调制。
      // [WXG-T-1189] 门口径改 `!== 'sprint'` ⇒ 禅意局保留普通关 ASMR 五声音阶与材质触觉。
      return attachAudioCues(
        t._services.events,
        (clipId, opts) => t._sfx(clipId, opts),
        () => t._fx.groupLanding,
        () => t._mode !== 'sprint',
        () => t.activeBeadStyle, // [WXG-T-1191] 试用面生效时 ASMR 材质随体验态（无试用 ⇒ 恒等旧值）
      );
    },
    _resetIdleHint() { t._resetIdleHint(); }, _resetSelectedIdle(resetKey) { t._resetSelectedIdle(resetKey); },
    _refreshApprenticeFlow() { t._refreshApprenticeFlow(); }, setFlowModifiers(raw) { t._progression.setFlowModifiers(raw); },
    _tryShowInRunGuide(id) { t._tryShowInRunGuide(id); }, _openingTagText() { return t._openingTagText(); },
    _cancelSmartSelect() { t._cancelSmartSelect(); }, _clearReviveBookkeeping() { t._clearReviveBookkeeping(); },
  };
}
