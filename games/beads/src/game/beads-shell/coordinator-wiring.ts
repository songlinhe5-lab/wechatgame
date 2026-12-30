/**
 * CoordinatorWiring — 协调器 host 字面量装配（`[WXG-T-1409]` Wave F5b 剥离自 beads-shell.ts
 * 构造区 L747–900）：回放页域 / 展厅·每日·分享·海报域 / 元动作分发域三个 `*CoordinatorHost`
 * 字面量。装配器只返回 host 对象；`this._xxxCoord = new XxxCoordinator(host)` 字段赋值留宿主
 * （spec §3.3.3）。⛔ 不含 `PhaseRouteBinder` 与 spec §3.2 静态门字符串
 * （`applySettingsAction` 调用经宿主 `_forwardSettingsAction` 一处转发保留）。
 * 本模块 ⛔ 反引宿主、⛔ 同级 runtime 互引（仅 `import type`）。pure-refactor：零行为变化。
 */

import type { GameServices } from '@wxgame/framework';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import type {
    DailyPrepViewData,
    GalleryModalTab,
    MetaAction,
    SigninModalTab,
    SkinsTabKind,
    StampsViewData,
} from '../../view/meta-types.js';
import type { ApprenticeRank } from '../../systems/apprentice-track.js';
import type { ProgressiveUnlockState } from '../../systems/progressive-unlock.js';
import { type PhaseRouteBinder, type ShellScreen } from '../../ui/phase-route-binder.js';
import type { BeadsGame } from '../beads-game.js';
import { type MetaState, type ShopCatController } from '../meta-state.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { OffscreenCanvasFactory, PosterExportResult } from '../../ui/poster-export.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { MainMenuPresenter } from '../../ui/main-menu-presenter.js';
import type { MenuProjection } from '../beads-game/menu-projection.js';
import type { InterstitialPacer } from '../beads-game/effects-dispatch.js';
import type { ReplayRecorder, ReplayRecording } from '../../replay/recorder.js';
import type { PausePanelAction } from '../../systems/pause-panel.js';
import type { ReplayCoordinator, ReplayCoordinatorHost } from './replay-coordinator.js';
import type { GalleryDailyCoordinator, GalleryDailyCoordinatorHost } from './gallery-daily-coordinator.js';
import type { MetaActionCoordinatorHost } from './meta-action-coordinator.js';
import type { ProgressiveTransitionCoordinator } from './progressive-transition-coordinator.js';
import type { BeadsShellViewData } from './view-data.js';
import type { ShellInitCoordinator } from './shell-init-coordinator.js';

/** 宿主壳成员的最小窄接口（回放 / 展厅每日 / 元动作三装配器真实读写的壳成员）。 */
export interface CoordinatorWiringTarget {
    play: BeadsGame;
    meta?: MetaState;
    _services?: GameServices;
    _phase: PhaseRouteBinder;
    _pointer: { x: number; y: number };
    _replay: ReplayRecorder;
    _replayCoord: ReplayCoordinator;
    _galleryDaily: GalleryDailyCoordinator;
    _progressiveTransition: ProgressiveTransitionCoordinator;
    _proj: MenuProjection;
    _clock: () => number;
    _wallBaseLevels: readonly BeadsLevelRaw[];
    _viewData: BeadsShellViewData;
    _progressiveUnlock: boolean;
    _galleryArc: number;
    _unlockFlags: ProgressiveUnlockState | undefined;
    _unlockDirty: boolean;
    _stampsUnlocked: boolean;
    _apprenticeRank: ApprenticeRank;
    _maxComboTierReached: number;
    _menu: MainMenuPresenter;
    _createOffscreenCanvas?: OffscreenCanvasFactory;
    _onPosterExported?: (result: PosterExportResult) => void;
    _dailyPrepCache: DailyPrepViewData | null;
    _stampsCache: StampsViewData | null;
    _prepSwapPendingSlot: number;
    _apprenticeSummaryBadge: string;
    _zenReturnToGallery: boolean;
    _galleryTab: GalleryModalTab;
    _stampsPage: number;
    _showL09Bubble: boolean;
    _skinsTab: SkinsTabKind;
    _skinsPage: number;
    _levelsPurpose: 'play' | 'demo';
    _powerupUpgradeEnabled: boolean;
    _hourglassSlotEnabled: boolean;
    _powerupSwapPendingSlot: 0 | 1 | 2 | null;
    _powerupSwapPendingType: AllPowerupType | null;
    readonly _debugInfiniteStamina: boolean;
    readonly announcementsVisible: boolean;
    _catCtrl: ShopCatController | null;
    _signinTab: SigninModalTab;
    _settingsScroll: number;
    _settingsPressInView: boolean;
    _settingsDragging: boolean;
    _materialTrialPending: boolean;
    _materialTrialStyleId: string | null;
    readonly _pacer: InterstitialPacer;
    buildBotDemo(levelIndex?: number): ReplayRecording | null;
    _cancelPageFx(): void;
    _threeStarCount(): number;
    _refreshProgressive(): void;
    _markProgressiveDirty(): void;
    _emitOverlay(open: boolean): void;
    _beginMenuEnter(): void;
    showMenu(): void;
    _dismissMetaNotice(): void;
    _showShellToast(text: string, ttlMs: number, tone: ToastTone): void;
    _hiddenByProgressive(id: MetaAction): boolean;
    startGame(): boolean;
    _openLevelsFromMenu(purpose?: 'play' | 'demo'): boolean;
    _wallSlotsFor(): readonly number[];
    _promptNickname(): Promise<void>;
    _importFromStudio(): void;
    _startLevel(index: number): boolean;
    _shouldChargeStartStamina(levelIndex: number): boolean;
    _tryApprenticeTeaBreak(levelIndex: number): void;
    _materialTrialAdUsable(services: GameServices): boolean;
    _finishMaterialTrialRewarded(): void;
    _finishMaterialTrialDismissed(): void;
    _finishMaterialTrialError(): void;
    _requestStaminaRefill(): void;
    _beginLevelsExit(): void;
    /** 宿主唯一设置动作转发腿（spec §3.2：`applySettingsAction` 调用点留在 beads-shell.ts）。 */
    _forwardSettingsAction(action: PausePanelAction): void;
    _refreshDailyPrep(): void;
    _evaluateAndUnlockStamps(): void;
    /** 玩家「重置游戏」确认腿（清云 + 清本地 + 重启）。 */
    _shellInit: ShellInitCoordinator;
}

/** 原构造 L747–766：回放页域 host（`[WXG-T-1383]` Wave C4 口径逐字保留）。 */
export function buildReplayHost(w: CoordinatorWiringTarget): ReplayCoordinatorHost {
    // `[WXG-T-1383]` Wave C4：回放页域单向装配（host 注入屏幕 / 关卡墙 / play / services / 指针 / 录制器 /
    // 切屏动作），构造期一次性完成，零每帧分配；`buildBotDemo` 走宿主公开方法腿 ⇒ 保既有测试
    // `vi.spyOn(shell, 'buildBotDemo')` 白盒拦截零漂移。
    return {
        get screen(): ShellScreen { return w._phase.screen; },
        get wallBaseLevels(): readonly BeadsLevelRaw[] { return w._wallBaseLevels; },
        play: w.play,
        get services(): GameServices | null { return w._services ?? null; },
        pointer: w._pointer,
        get replayRecorder(): ReplayRecorder { return w._replay; },
        buildBotDemo: (levelIndex) => w.buildBotDemo(levelIndex),
        resetPhaseTo: (screen) => { w._phase.resetTo(screen); },
        syncPlayPhase: (): void => {
            w._phase.syncPhase(w.play.phase, w.play.mode, w.play.clearPanel.visible,
                w.play.rankPanel.visible);
        },
        cancelPageFx: () => { w._cancelPageFx(); },
    };
}

/** 原构造 L767–816：展厅 / 每日 / 分享 / 海报域 host。 */
export function buildGalleryDailyHost(w: CoordinatorWiringTarget): GalleryDailyCoordinatorHost {
    // `[WXG-T-1387]` Wave C4-R2a：展厅/每日/分享/海报域与元动作分发域单向装配（构造期一次性，零每帧分配）。
    return {
        get viewData() { return w._viewData; },
        get play() { return w.play; },
        get meta() { return w.meta; },
        get services() { return w._services; },
        get phase() { return w._phase; },
        get wallBaseLevels() { return w._wallBaseLevels; },
        get progressiveUnlock() { return w._progressiveUnlock; },
        get galleryArc() { return w._galleryArc; }, set galleryArc(v) { w._galleryArc = v; },
        get unlockFlags() { return w._unlockFlags; },
        get unlockDirty() { return w._unlockDirty; },
        get stampsUnlocked() { return w._stampsUnlocked; },
        get apprenticeRank() { return w._apprenticeRank; },
        get maxComboTierReached() { return w._maxComboTierReached; },
        get menuOffset() { return w._menu.offset; },
        get createOffscreenCanvas() { return w._createOffscreenCanvas; },
        get onPosterExported() { return w._onPosterExported; },
        get dailyPrepCache() { return w._dailyPrepCache; },
        set dailyPrepCache(v) { w._dailyPrepCache = v; },
        get stampsCache() { return w._stampsCache; },
        set stampsCache(v) { w._stampsCache = v; },
        get prepSwapPendingSlot() { return w._prepSwapPendingSlot; },
        set prepSwapPendingSlot(v) { w._prepSwapPendingSlot = v; },
        get apprenticeSummaryBadge() { return w._apprenticeSummaryBadge; },
        set apprenticeSummaryBadge(v) { w._apprenticeSummaryBadge = v; },
        get zenReturnToGallery() { return w._zenReturnToGallery; },
        set zenReturnToGallery(v) { w._zenReturnToGallery = v; },
        get galleryTab() { return w._galleryTab; },
        set galleryTab(v) { w._galleryTab = v; },
        get stampsPage() { return w._stampsPage; },
        set stampsPage(v) { w._stampsPage = v; },
        get showL09Bubble() { return w._showL09Bubble; },
        set showL09Bubble(v) { w._showL09Bubble = v; },
        get skinsTab() { return w._skinsTab; },
        set skinsTab(v) { w._skinsTab = v; },
        get skinsPage() { return w._skinsPage; },
        set skinsPage(v) { w._skinsPage = v; },
        threeStarCount: () => w._threeStarCount(),
        refreshProgressive: () => { w._refreshProgressive(); },
        markProgressiveDirty: () => { w._markProgressiveDirty(); },
        emitOverlay: (open) => { w._emitOverlay(open); },
        beginMenuEnter: () => { w._beginMenuEnter(); },
        showMenu: () => { w.showMenu(); },
        dismissMetaNotice: () => { w._dismissMetaNotice(); },
        cancelPageFx: () => { w._cancelPageFx(); },
        recordRewardedAd: () => { w._pacer.recordRewardedAd(); },
        showShellToast: (text, ttlMs, tone) => { w._showShellToast(text, ttlMs, tone); },
    };
}

/** 原构造 L817–900：元动作分发域 host。 */
export function buildMetaActionsHost(w: CoordinatorWiringTarget): MetaActionCoordinatorHost {
    return {
        get viewData() { return w._viewData; },
        get play() { return w.play; },
        get meta() { return w.meta; },
        get proj() { return w._proj; },
        get phase() { return w._phase; },
        get services() { return w._services; },
        get wallBaseLevels() { return w._wallBaseLevels; },
        get levelsPurpose() { return w._levelsPurpose; },
        get progressiveUnlock() { return w._progressiveUnlock; },
        get powerupUpgradeEnabled() { return w._powerupUpgradeEnabled; },
        get debugInfiniteStamina() { return w._debugInfiniteStamina; },
        get announcementsVisible() { return w.announcementsVisible; },
        get catCtrl() { return w._catCtrl; },
        get dailyDateKey() { return w._galleryDaily.dailyDateKey; },
        get stampsCache() { return w._stampsCache; },
        get unlockFlags() { return w._unlockFlags; },
        get l09TransitionNoticeBit() { return w._progressiveTransition.l09TransitionNoticeBit; },
        get signinTab() { return w._signinTab; },
        set signinTab(v) { w._signinTab = v; },
        get skinsTab() { return w._skinsTab; },
        set skinsTab(v) { w._skinsTab = v; },
        get skinsPage() { return w._skinsPage; },
        set skinsPage(v) { w._skinsPage = v; },
        get powerupSwapPendingSlot() { return w._powerupSwapPendingSlot; },
        set powerupSwapPendingSlot(v) { w._powerupSwapPendingSlot = v; },
        get powerupSwapPendingType() { return w._powerupSwapPendingType; },
        set powerupSwapPendingType(v) { w._powerupSwapPendingType = v; },
        get hourglassSlotEnabled() { return w._hourglassSlotEnabled; },
        get settingsScroll() { return w._settingsScroll; },
        set settingsScroll(v) { w._settingsScroll = v; },
        get settingsPressInView() { return w._settingsPressInView; },
        set settingsPressInView(v) { w._settingsPressInView = v; },
        get settingsDragging() { return w._settingsDragging; },
        set settingsDragging(v) { w._settingsDragging = v; },
        get galleryTab() { return w._galleryTab; },
        set galleryTab(v) { w._galleryTab = v; },
        get stampsPage() { return w._stampsPage; },
        set stampsPage(v) { w._stampsPage = v; },
        get showL09Bubble() { return w._showL09Bubble; },
        set showL09Bubble(v) { w._showL09Bubble = v; },
        get materialTrialPending() { return w._materialTrialPending; },
        set materialTrialPending(v) { w._materialTrialPending = v; },
        get materialTrialStyleId() { return w._materialTrialStyleId; },
        set materialTrialStyleId(v) { w._materialTrialStyleId = v; },
        get zenReturnToGallery() { return w._zenReturnToGallery; },
        set zenReturnToGallery(v) { w._zenReturnToGallery = v; },
        hiddenByProgressive: (action) => w._hiddenByProgressive(action),
        startGame: () => w.startGame(),
        openLevelsFromMenu: (purpose) => w._openLevelsFromMenu(purpose),
        nudgeMenu: (direction) => { w._menu.nudge(direction, w._clock()); },
        wallSlotsFor: () => w._wallSlotsFor(),
        promptNickname: () => { void w._promptNickname(); },
        importFromStudio: () => { w._importFromStudio(); },
        enterBotDemo: (levelIndex) => w._replayCoord.enter('bot-demo', levelIndex),
        startLevel: (index) => w._startLevel(index),
        shouldChargeStartStamina: (levelIndex) => w._shouldChargeStartStamina(levelIndex),
        tryApprenticeTeaBreak: (levelIndex) => { w._tryApprenticeTeaBreak(levelIndex); },
        materialTrialAdUsable: (services) => w._materialTrialAdUsable(services),
        finishMaterialTrialRewarded: () => { w._finishMaterialTrialRewarded(); },
        finishMaterialTrialDismissed: () => { w._finishMaterialTrialDismissed(); },
        finishMaterialTrialError: () => { w._finishMaterialTrialError(); },
        requestStaminaRefill: () => { w._requestStaminaRefill(); },
        markProgressiveDirty: () => { w._markProgressiveDirty(); },
        refreshProgressive: () => { w._refreshProgressive(); },
        emitOverlay: (open) => { w._emitOverlay(open); },
        beginMenuEnter: () => { w._beginMenuEnter(); },
        beginLevelsExit: () => { w._beginLevelsExit(); },
        cancelPageFx: () => { w._cancelPageFx(); },
        showShellToast: (text, ttlMs, tone) => { w._showShellToast(text, ttlMs, tone); },
        forwardSettingsAction: (action) => w._forwardSettingsAction(action as PausePanelAction),
        openGallery: (preserveArc) => { w._galleryDaily.openGallery(preserveArc); },
        stepGalleryArc: (delta) => { w._galleryDaily.stepGalleryArc(delta); },
        openGalleryCard: (slot) => w._galleryDaily.openGalleryCard(slot),
        closeGalleryCard: () => { w._galleryDaily.closeGalleryCard(); },
        closeGallery: () => { w._galleryDaily.closeGallery(); },
        selectGalleryStyle: (slot) => { w._galleryDaily.selectGalleryStyle(slot); },
        remakeGalleryCardArtwork: () => w._galleryDaily.remakeGalleryCardArtwork(),
        shareGalleryPoster: () => w._galleryDaily.shareGalleryPoster(),
        startGalleryZen: () => w._galleryDaily.startGalleryZen(),
        refreshDaily: (force) => { w._galleryDaily.refreshDaily(force); },
        refreshDailyPrep: () => { w._refreshDailyPrep(); },
        refreshStamps: () => { w._galleryDaily.refreshStamps(); },
        evaluateAndUnlockStamps: () => { w._evaluateAndUnlockStamps(); },
        requestPrepSwap: (slot) => { w._galleryDaily.requestPrepSwap(slot); },
        startDaily: () => w._galleryDaily.startDaily(),
        clearDetailLevel: () => { w._galleryDaily.clearDetailLevel(); },
        clearSkinConfirm: () => { w._galleryDaily.clearSkinConfirm(); },
        requestResetGame: () => {
            void w._shellInit.resetGame().then((r) => {
                if (!r.ok) w._showShellToast('重置失败，请稍后重试', 2200, 'warning');
            });
        },
    };
}
