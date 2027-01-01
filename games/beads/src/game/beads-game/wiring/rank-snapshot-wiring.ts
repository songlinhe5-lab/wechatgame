/**
 * F5a · 好友榜面板 + 快照投影宿主装配（WXG-T-1408）：原 `beads-game.ts` 构造区
 * L686–898 装配体逐行迁出（`self.`/`this.` → `t.`）。
 * 协作类只读宿主视图：getter 惰性回指 `t._X`，构造一次、逐帧只读不建。
 * `onboardingEnabled` 经显式参数桥接静态 `BeadsGame.ONBOARDING_ENABLED`。
 */

import { rankTheme } from '../../../systems/rank-panel.js';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../../config/ad-placements.js';
import { SMART_URGENT_FREE_SLOTS } from '../../../config/tuning/motion-flight.js';
import { flowComboMultiplierForTier, flowComboTierForStreak } from '../../../config/tuning/gameplay-scoring.js';
import type { RankPanel, RankPanelOptions } from '../../../systems/rank-panel.js';
import type { SnapshotSource } from '../snapshot-projection.js';
import type { ApprenticeRank } from '../../../systems/apprentice-track.js';
import type { BoardCameraController } from '../board-camera-controller.js';
import type { BoardAnchor } from '../board-tap-router.js';
import type { GameServices, ModalLifecycle, StateMachine } from '@wxgame/framework';
import type { ClearCoinGrant } from '../../meta-state.js';
import type { ClearPanel } from '../../../systems/clear-panel.js';
import type { FinishPanel } from '../../../systems/finish-panel.js';
import type { RunFlowModifiers } from '../../../systems/flow-modifiers.js';
import type { FeedbackFx } from '../feedback-fx.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { IdleHintPick } from '../../../systems/idle-hint.js';
import type { InRunGuideGate } from '../../../systems/progressive-unlock.js';
import type { InputRouter } from '../input-router.js';
import type { BeadsLevelRaw } from '../../../config/levels.js';
import type { StateMachineBuilderHost } from '../state-machine-builder.js';
import type { BeadsPhase, GameMode } from '../../state.js';
import type { PausePanel } from '../../../systems/pause-panel.js';
import type { PowerupCoordinator } from '../powerup-coordinator.js';
import type { PowerupLevels } from '../../../systems/powerup-upgrade.js';
import type { PowerupSystem } from '../../../systems/powerups.js';
import type { GameSettings } from '../game-settings.js';
import type { SolverFxController } from '../solver-fx-queue.js';
import type { SprintTracker } from '../../../systems/sprint.js';
import type { SprintSettlePanel } from '../../../systems/sprint-settle.js';
import type { GameTimer } from '../../../systems/timer.js';
import type { Tray } from '../../../entities/tray.js';
import type { BeadsPalette } from '../../../view/palette.js';
import type { AllPowerupType } from '../../../config/tuning/gameplay-powerups.js';
import type { GridLayout } from '../../../config/tuning/board-camera.js';
import type { RunStatePlay } from '../run-state-play.js';
import type { RunStateProgress } from '../run-state-progress.js';
import type { RunStateSession } from '../run-state-session.js';

/**
 * RankSnapshotWiringTarget（F5a 窄宿主接口）：只列本文件装配器真实读 / 写 / 调用的
 * `BeadsGame` 成员，名称与类型逐一对齐宿主字段 / 方法（⛔ 全集）。
 */
export interface RankSnapshotWiringTarget {
  _play: RunStatePlay;
  _progress: RunStateProgress;
  _session: RunStateSession;
  _apprenticeRank: ApprenticeRank;
  _assist: 'off' | 'bot';
  _beadLod: boolean;
  _board: BoardCameraController;
  _boardSelected: BoardAnchor | null;
  _bootErrors: string[];
  _buyConfirmModal: ModalLifecycle;
  _calmMode: boolean;
  _capsuleBottom: number;
  _castFreezeRemainingSec: number;
  _clearApprenticeUnlockLine: string;
  _clearArtisanOrderFirst: boolean;
  _clearArtisanOrderTitle: string;
  _clearCoins: ClearCoinGrant | null;
  _clearDifficultyMul: number;
  _clearDoubled: boolean;
  _clearElapsed: number;
  _clearIsNewBest: boolean;
  _clearNextTeaserLine: string;
  _clearPanel: ClearPanel;
  _clearPanelAgeMs: number;
  _clearPostcardShareVisible: boolean;
  _clearSkinsShortcutVisible: boolean;
  _comboBonusSec: number;
  _dailyDateKey: string;
  _debugFlags: number;
  _debugOutlines: boolean;
  _debugPlaytest: boolean;
  _failConfirming: boolean;
  _failHint: string;
  _failModal: ModalLifecycle;
  _finishAllClear: boolean;
  _finishFirstLevel(): number;
  _finishNextArcOpen: boolean;
  _finishPanel: FinishPanel;
  _finishRowCount(): number;
  _flowAuraArmed: boolean;
  _flowModifiers: RunFlowModifiers;
  _frameMs: number;
  _freezeRemainingSec: number;
  _freezeTotalSec: number;
  _fx: FeedbackFx;
  _getPowerupBalance?: () => number;
  _getPowerupInventory?: () => Readonly<Record<AllPowerupType, number>>;
  _grid: BeadGrid;
  _hourglassSlotEnabled: boolean;
  _activePowerupSlots: [AllPowerupType, AllPowerupType, AllPowerupType];
  _hudDy(): number;
  _idleHintCount: number;
  _idlePicks: IdleHintPick[];
  _inRunGuideGate: InRunGuideGate;
  _input: InputRouter;
  _isArcFinalIndex(index: number): boolean;
  _isNewBest: boolean;
  _isReplayAvailable?: () => boolean;
  _lastSettleScore: number;
  _lastStars: number;
  _layout: GridLayout;
  _levelIndex: number;
  _levels: readonly BeadsLevelRaw[];
  _locateCooldownMs: number;
  _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  _maxPlaceCombo: number;
  _menuDailyDateKey: string | null;
  _mode: GameMode;
  _onboardDone: boolean;
  _openRankSettings(): Promise<void>;
  _panel: PausePanel;
  _pendingBuy: AllPowerupType | null;
  _placeStreak: number;
  _placeWindow: number;
  _placeWindowMax: number;
  _powerupBarVisible: boolean;
  _powerupCoord: PowerupCoordinator;
  _powerupHint: string;
  _powerupLevels: PowerupLevels;
  _powerups: PowerupSystem;
  _pressedButton: string | null;
  _rankPanel: RankPanel;
  _reviveAdUsable(): boolean;
  _reviveCount: number;
  _safeBottom: number;
  _safeTop: number;
  _services: GameServices | null;
  _settings: GameSettings;
  _solverFx: SolverFxController;
  _sprint: SprintTracker;
  _sprintBestScore: number;
  _sprintSettle: SprintSettlePanel;
  _stageIndex: number;
  _starsByLevel: number[];
  _timer: GameTimer;
  _tray: Tray;
  _trayCanExpand(): boolean;
  _trayExpandFree(): boolean;
  _trayFullRejected: boolean;
  _unplacedTotal(): number;
  _urgentVisual: boolean;
  _watchingAd: boolean;
  activeBeadStyle: string;
  assistAdsLeft: number;
  calmOfferAvailable: boolean;
  clearDoubleAvailable: boolean;
  palette: BeadsPalette;
  settleBestForLevel(index: number): number;
}

export function buildRankPanelOptions(t: RankSnapshotWiringTarget): RankPanelOptions {
  return {
    theme: rankTheme(t.palette),
    openSettings: () => {
      void t._openRankSettings();
    },
    // `[WXG-T-1190]` 注入每日能力 ⇒ 总榜/今日挑战双 Tab（key = 当日键，弹窗/结算共用）。
    // `[T-Fix-03]` 每日局内优先开局快照 `_dailyDateKey`（跨午夜不变），局外回落壳层同步键。
    dailyDateKey: () =>
      t._progress._dailyDateKey !== '' ? t._progress._dailyDateKey : (t._menuDailyDateKey ?? ''),
  };
}

/** 快照投影宿主（WXG-T-420 T6）：逐字段 getter 回指 `self._X`，构造一次、逐帧只读不建。 `hudDy` / `onboardingEnabled` 分别桥接方法 `self._hudDy()` 与静态 `BeadsGame.ONBOARDING_ENABLED`。 */
export function buildSnapshotSource(t: RankSnapshotWiringTarget, opts: { onboardingEnabled: () => boolean }): SnapshotSource {
  return {
    get machine() { return t._machine; },
    // `[WXG-T-1206 · beads-flow-hint-ui §3.3]` 寻珠钮冷却剩余 ms（投影归一 0..1）。
    get locateHintCooldownMs() { return t._play._locateCooldownMs; },
    // `[WXG-T-1349 · spec §3.4]` 流改器寻珠腿 + 告急闩锁 + 提示强度档（只读投影源）。
    get flowLocateEnabled() { return t._flowModifiers.locateEnabled; },
    get flowLocateCooldownMs() { return t._flowModifiers.locateCooldownMs; },
    get selectedIdleFired() { return t._play._selectedIdleFired; },
    // `[WXG-T-1351]` Wave 2-B 视图只读投影源（学徒阶 / 当前局内引导位 / 道具栏可见门）。
    get apprenticeRank() { return t._play._apprenticeRank; },
    get activeInRunGuideId() { return t._inRunGuideGate.activeGuideId; },
    get powerupBarVisible() { return t._play._powerupBarVisible; },
    get urgentVisual() { return t._play._urgentVisual; },
    get hintStyleTier() {
      // `[T-Fix-04 · spec §3.4]` 个人档为 `'B'` 或 **告急 / 濒满槽 / 残局** 任一命中 ⇒ 动态升 `'B'`；
      // 残局口径同 `remainingUnplaced`（`grid.misplacedCount + tray.holdingCount`）。标量比较零分配。
      const unplaced = t._unplacedTotal();
      return t._flowModifiers.hintStyleTier === 'B'
        || t._play._urgentVisual
        || t._play._tray.freeCount <= SMART_URGENT_FREE_SLOTS
        || (unplaced > 0 && unplaced <= t._flowModifiers.idleEndgameMaxUnplaced)
        ? 'B'
        : 'A';
    },
    get mode() { return t._play._mode; },
    // §3.5/§3.7 v2.23（从容一局，WXG-T-1270）：本局从容标 + 失败面板资格门（只读投影源）。
    get calmMode() { return t._calmMode; },
    // `[WXG-T-1230]` 归位连击峰值（只读投影源；panel 片按模式收口后写 `clearMaxCombo`）。
    get maxPlaceCombo() { return t._play._maxPlaceCombo; },
    // `[WXG-T-1315]` 连击奖励总加时（只读投影源；panel 片按模式收口后写 `clearComboBonusSec`）。
    get comboBonusSec() { return t._play._comboBonusSec; },
    get calmOfferAvailable() { return t.calmOfferAvailable; },
    get assist() { return t._assist; },
    // `[WXG-T-1248]` 托管激励日限余量（getter 惰性读，句柄注入后即生效）。
    get assistAdsLeft() { return t.assistAdsLeft; },
    get assistAdUsable() { return isPlacementAdUsable(t._services, BEADS_AD_PLACEMENTS.botAssist); },
    get replayAvailable() { return t._progress._isReplayAvailable?.() ?? false; },
    get lastSettleScore() { return t._lastSettleScore; }, // [WXG-T-1190] daily 品质分投影源
    // `[WXG-T-1291 · spec §3.4]` 普通关心流四阶连击（mode 收口投影源；非 normal 中性值）。
    get flowComboStreak() { return t._play._mode === 'normal' ? t._placeStreak : 0; },
    get flowComboTier() {
      return t._play._mode === 'normal' ? flowComboTierForStreak(t._placeStreak) : 0;
    },
    get flowComboMultiplier() {
      return t._play._mode === 'normal' ? flowComboMultiplierForTier(flowComboTierForStreak(t._placeStreak)) : 1;
    },
    get flowComboWindowRatio() {
      return t._play._mode === 'normal' && t._play._placeWindowMax > 0
        ? Math.max(0, Math.min(1, t._placeWindow / t._play._placeWindowMax))
        : 0;
    },
    get clearIsNewBest() { return t._session._clearIsNewBest; },
    get clearDifficultyMul() { return t._session._clearDifficultyMul; },
    get clearPanelAgeMs() { return t._session._clearPanelAgeMs; },
    get reviveAdUsable() { return t._reviveAdUsable(); },
    get levelIndex() { return t._play._levelIndex; },
    get levels() { return t._levels; },
    get stageIndex() { return t._progress._stageIndex; },
    get starsByLevel() { return t._starsByLevel; },
    // `[WXG-T-1320]` 每关历史最好得分（通关画面得分列投影源；读存档 getter 直透）。
    settleBestForLevel(index: number) { return t.settleBestForLevel(index); },
    get finishNextArcOpen() { return t._progress._finishNextArcOpen; }, // [WXG-T-1321] FINISH 主钮门票档
    get timer() { return t._timer; },
    get grid() { return t._grid; },
    get layout() { return t._play._layout; },
    get board() { return t._board; },
    get tray() { return t._play._tray; },
    get trayCanExpand() { return t._trayCanExpand(); },
    get trayExpandFree() { return t._trayExpandFree(); },
    get powerups() { return t._powerups; },
    get powerupAdUsable() {
      return isPlacementAdUsable(t._services, BEADS_AD_PLACEMENTS.powerupWindow)
        || isPlacementAdUsable(t._services, BEADS_AD_PLACEMENTS.powerupRandom)
        || isPlacementAdUsable(t._services, BEADS_AD_PLACEMENTS.powerupTray);
    },
    get powerupHint() { return t._play._powerupHint; },
    get pendingBuy() { return t._pendingBuy; },
    get buyConfirmAdUsable() { return t._powerupCoord.buyConfirmAdUsable(); },
    get powerupBalance() { return t._progress._getPowerupBalance?.() ?? 0; },
    get powerupInventory() { return t._getPowerupInventory?.() ?? null; },
    get powerupInventoryMode() { return t._getPowerupInventory !== undefined; },
    get powerupPreauthMask() {
      return (t._powerupCoord.hasPreauthorized('windowRestore') ? 1 : 0)
        | (t._powerupCoord.hasPreauthorized('randomRestore') ? 2 : 0);
    },
    // `[WXG-T-1362]` 四型道具等级只读投影源（真源 = 本类 `_powerupLevels`）。
    get powerupLevels() { return t._play._powerupLevels; },
    get clearPanel() { return t._clearPanel; },
    get finishPanel() { return t._finishPanel; },
    get sprintSettle() { return t._sprintSettle; },
    get sprint() { return t._play._sprint; },
    get panel() { return t._panel; },
    get settings() { return t._settings; },
    get fx() { return t._fx; },
    get input() { return t._input; },
    get solverFx() { return t._solverFx.current; },
    get boardSelected() { return t._play._boardSelected; },
    get clearCoins() { return t._session._clearCoins; },
    // `[WXG-T-1191]` 2× 领豆钮与试用珠面投影源（真源 getter 回指本类，⛔ 第二份状态）。
    get clearDoubleAvailable() { return t.clearDoubleAvailable; },
    get clearDoubled() { return t._progress._clearDoubled; },
    get activeBeadStyle() { return t.activeBeadStyle; },
    get clearElapsed() { return t._clearElapsed; },
    // `[WXG-T-1231]` 匠人订单结算态投影源（真源字段回指本类，⛔ 第二份状态）。
    get clearArtisanOrderTitle() { return t._session._clearArtisanOrderTitle; },
    get clearArtisanOrderFirst() { return t._session._clearArtisanOrderFirst; },
    get clearApprenticeUnlockLine() { return t._session._clearApprenticeUnlockLine; },
    get clearNextTeaserLine() { return t._session._clearNextTeaserLine; },
    get clearSkinsShortcutVisible() { return t._session._clearSkinsShortcutVisible; },
    get clearPostcardShareVisible() { return t._session._clearPostcardShareVisible; },
    get lastStars() { return t._lastStars; },
    get pressedButton() { return t._session._pressedButton; },
    get sprintBestScore() { return t._progress._sprintBestScore; },
    get isNewBest() { return t._progress._isNewBest; },
    get debugOutlines() { return t._session._debugOutlines; },
    get debugPlaytest() { return t._session._debugPlaytest; },
    // `[WXG-T-1119]` 双保险：即使 `_debugFlags` 因故残留，覆层关掉时快照也恒 0（release 零分支）。
    get debugFlags() { return t._settings.values.debugInfo ? t._session._debugFlags : 0; },
    get frameMs() { return t._session._frameMs; },
    get hudDy() { return t._hudDy(); },
    get safeTop() { return t._play._safeTop; },
    get capsuleBottom() { return t._capsuleBottom; },
    get safeBottom() { return t._play._safeBottom; },
    get bootErrors() { return t._session._bootErrors; },
    get reviveCount() { return t._reviveCount; },
    get watchingAd() { return t._session._watchingAd; },
    get failHint() { return t._session._failHint; },
    get failConfirming() { return t._session._failConfirming; },
    get beadLod() { return t._play._beadLod; },
    get onboardDone() { return t._progress._onboardDone; },
    // `[WXG-T-1153 · TODO-FLOW-06]` 首关触发门：严格限定第 1 关（生产 `id === 1`），
    // 使 `simpleTestLevel()`（id 90/91）等测试关默认零受扰。
    get onboardingLevelEligible() { return t._play._levelIndex === 0 && (t._levels[0]?.id === 1); },
    get trayFullRejected() { return t._play._trayFullRejected; },
    // `[WXG-T-1173]` 闲置提示锁存只读面（持有在本类；投影逐帧只抄「在带」结果）。
    get idleHintCount() { return t._play._idleHintCount; },
    get idleHintPicks() { return t._idlePicks; },
    get onboardingEnabled() { return opts.onboardingEnabled(); },
    get finishLevelCount() { return t._finishRowCount(); },
    // `[WXG-T-923]` 通关画面范围分档：首行关号 + 是否全部通关（标题/总览口径同源）。
    get finishFirstLevel() { return t._finishFirstLevel(); },
    get finishAllClear() { return t._progress._finishAllClear; },
    get isArcFinalLevel() { return t._isArcFinalIndex(t._play._levelIndex); },
    // `[WXG-T-432]` 好友榜面板只读视图（投影入口落 `snapshot-projection`）。
    get rankPanel() { return t._rankPanel; },
    // `[WXG-T-1222]` 包 3：fail / 购买确认 Q 弹时钟（模版动效相位投影源）。
    get failModal() { return t._failModal; },
    get buyConfirmModal() { return t._buyConfirmModal; },
    // `[WXG-T-1356 · spec §2.4-6]` 沙漏 / 演出短冻结只读投影源（真源在本类；视图消费归 Wave 3-B）。
    get hourglassFreezeRemainingSec() { return t._play._freezeRemainingSec; },
    get hourglassFreezeTotalSec() { return t._freezeTotalSec; },
    get hourglassUsedThisLevel() { return t._powerups.hourglassUsedThisLevel; },
    get hourglassSlotEnabled() { return t._play._hourglassSlotEnabled; },
    get activePowerupSlots() { return t._play._activePowerupSlots; },
    get castFreezeActive() { return t._castFreezeRemainingSec > 0; },
    // `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】只读投影源（daily/sprint/zen 恒 false 收口）。
    get flowAuraActive() { return t._play._mode === 'normal' && t._play._flowAuraArmed; },
    get flowAuraGraduated() { return t._play._mode === 'normal' && t._play._flowAuraArmed && t._play._apprenticeRank >= 4; },
  };
}
