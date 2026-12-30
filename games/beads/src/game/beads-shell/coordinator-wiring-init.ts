/**
 * CoordinatorWiringInit — 协调器 host 字面量装配（追加件，`[WXG-T-1409]` Wave F5b 剥离自
 * beads-shell.ts 构造区 L901–1021）：菜单开局 / 输入视图 / 渐进过渡 / 初始化装配四域
 * `*CoordinatorHost` 字面量。与 `coordinator-wiring.ts` 分文件是 §3.1 上限细分（超限则同目录
 * 追加件，理由登记 checklist §1）。装配器只返回 host 对象，字段赋值留宿主（spec §3.3.3）。
 * 本模块 ⛔ 反引宿主、⛔ 同级 runtime 互引（仅 `import type`）。pure-refactor：零行为变化。
 */

import type { FeatureRegistry, GameServices, ModalLifecycle } from '@wxgame/framework';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import type { BeadsFeatureContext } from '../../features/index.js';
import type {
    ApprenticeStudyView,
    DailyPrepViewData,
    GalleryModalTab,
    MetaButton,
    MetaNoticeBubbleView,
    SigninModalTab,
    SkinsTabKind,
    StampsViewData,
} from '../../view/meta-types.js';
import type { GalleryRightTab, MetaNotice, MetaNoticeQueue, ProgressiveUnlockState } from '../../systems/progressive-unlock.js';
import type { ApprenticeRank } from '../../systems/apprentice-track.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { BeadsGame } from '../beads-game.js';
import { type MetaState, type ShopCatController } from '../meta-state.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { AnnouncementEntry } from '../../config/announcements.js';
import type { ShopCatStyleSet } from '../../config/tuning/menu-shop-cat.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { MainMenuPresenter } from '../../ui/main-menu-presenter.js';
import type { MenuProjection } from '../beads-game/menu-projection.js';
import type { InterstitialPacer } from '../beads-game/effects-dispatch.js';
import type { ReplayRecorder } from '../../replay/recorder.js';
import type { HttpGet } from '../level-import.js';
import type { BeadsCloudSyncController } from '../cloud-sync.js';
import type { ShellPerfProbe, StressSummary } from '../../diagnostics/shell-perf-probe.js';
import type { ReplayCoordinator } from './replay-coordinator.js';
import type { GalleryDailyCoordinator } from './gallery-daily-coordinator.js';
import type { MenuStartCoordinator, MenuStartCoordinatorHost } from './menu-start-coordinator.js';
import type { MenuInputViewCoordinatorHost } from './menu-input-view-coordinator.js';
import type { ProgressiveTransitionCoordinator, ProgressiveTransitionCoordinatorHost } from './progressive-transition-coordinator.js';
import type { ShellInitCoordinatorHost } from './shell-init-coordinator.js';
import type { BeadsShellViewData } from './view-data.js';

/** 宿主 `StudioImportOptions` 同形（⛔ 反引宿主，结构重述）。 */
type StudioImportOptionsLite = { readonly baseUrl: string; readonly get?: HttpGet };
/** 宿主 `Ux04Handle` 同形（⛔ 反引宿主，结构重述）。 */
interface Ux04HandleLite {
    start(tag?: string): void;
    stop(): StressSummary | null;
    report(): StressSummary | null;
    line(): string;
}
/** 宿主 `Lv04Handle` 同形（⛔ 反引宿主，结构重述）。 */
interface Lv04HandleLite {
    rows(): string;
    count(): number;
    clear(): void;
}
/** 宿主 `ResetSaveHandle` 同形（⛔ 反引宿主，结构重述）。 */
type ResetSaveHandleLite = () => Promise<{ readonly ok: boolean; readonly cloud: boolean; readonly cleared: readonly string[] }>;

/** 宿主壳成员的最小窄接口（菜单开局 / 输入视图 / 渐进过渡 / 初始化装配四域读写的壳成员）。 */
export interface CoordinatorInitWiringTarget {
    play: BeadsGame;
    meta?: MetaState;
    _services?: GameServices;
    _disposed: boolean;
    _phase: PhaseRouteBinder;
    _proj: MenuProjection;
    _menu: MainMenuPresenter;
    _viewData: BeadsShellViewData;
    _clock: () => number;
    _saveKey?: string;
    _metaKey?: string;
    _progressiveUnlock: boolean;
    _hourglassSlotEnabled: boolean;
    _powerupUpgradeEnabled: boolean;
    readonly _debugAllowed: boolean;
    readonly announcementsEnabled: boolean;
    readonly announcementsVisible: boolean;
    _wallBaseLevels: readonly BeadsLevelRaw[];
    _features: FeatureRegistry<BeadsFeatureContext>;
    _adOffs: Array<() => void>;
    _eventOffs: Array<() => void>;
    _cloudSync: BeadsCloudSyncController | null;
    _serverClockOffsetMs: number;
    _remoteAnnouncements: readonly AnnouncementEntry[];
    _remoteConfig: Readonly<Record<string, unknown>>;
    _cachedVisibleAnnouncements: readonly AnnouncementEntry[];
    _maxComboTierReached: number;
    _catCtrl: ShopCatController | null;
    _perfProbe: ShellPerfProbe | null;
    _ux04: Ux04HandleLite | null;
    _lv04: Lv04HandleLite | null;
    _resetSave: ResetSaveHandleLite | null;
    readonly _pacer: InterstitialPacer;
    _materialTrialPending: boolean;
    _materialTrialStyleId: string | null;
    readonly _debugUnlockAll: boolean;
    readonly _debugInfiniteStamina: boolean;
    _galleryArc: number;
    _unlockFlags: ProgressiveUnlockState | undefined;
    _unlockDirty: boolean;
    _noticeActive: MetaNoticeBubbleView | null;
    _noticeQueue: MetaNoticeQueue<MetaNotice>;
    _menuModal: ModalLifecycle;
    _studio?: StudioImportOptionsLite;
    _studioBusy: boolean;
    _levelsPurpose: 'play' | 'demo';
    _galleryRightTab: GalleryRightTab;
    _apprenticeStudy: ApprenticeStudyView | null;
    _apprenticeRank: ApprenticeRank;
    _apprenticeSummaryBadge: string;
    _showL09Bubble: boolean;
    _dailyPrepCache: DailyPrepViewData | null;
    _stampsCache: StampsViewData | null;
    _prepSwapPendingSlot: number;
    _catProjArg: { canPetRewardToday: boolean; accessoryId: string | null; styleSet: ShopCatStyleSet };
    _catTimeSec: number;
    _signinTab: SigninModalTab;
    _galleryTab: GalleryModalTab;
    _stampsPage: number;
    _skinsTab: SkinsTabKind;
    _skinsPage: number;
    _powerupSwapPendingSlot: 0 | 1 | 2 | null;
    _powerupSwapPendingType: AllPowerupType | null;
    _settingsScroll: number;
    _zenReturnToGallery: boolean;
    _replay: ReplayRecorder;
    _replayCoord: ReplayCoordinator;
    _galleryDaily: GalleryDailyCoordinator;
    _menuStart: MenuStartCoordinator;
    _progressiveTransition: ProgressiveTransitionCoordinator;
    _ux04MoveCount(): number;
    _showShellToast(text: string, ttlMs: number, tone: ToastTone): void;
    _finishMaterialTrialRewarded(): void;
    _finishMaterialTrialDismissed(): void;
    _finishMaterialTrialError(): void;
    _evaluateAndUnlockStamps(): void;
    _emitOverlay(open: boolean): void;
    _markProgressiveDirty(): void;
    _refreshProgressive(): void;
    _applyApprenticeFlow(): void;
    _pumpMetaNotice(): void;
    _onProgressiveClear(): void;
    _shouldChargeStartStamina(levelIndex: number): boolean;
    _tryApprenticeTeaBreak(levelIndex: number): void;
    _dismissMetaNotice(): void;
    _applyMetaAction(btn: MetaButton): boolean;
    _hitMetaGated(x: number, y: number): MetaButton | null;
    _beginMenuEnter(): void;
    _cancelPageFx(): void;
}

/** 原构造 L901–935：菜单开局与体力门域 host（`[WXG-T-1391]` Wave C4-R2b 口径逐字保留）。 */
export function buildMenuStartHost(w: CoordinatorInitWiringTarget): MenuStartCoordinatorHost {
    return {
        play: w.play, get meta() { return w.meta; }, get services() { return w._services; },
        phase: w._phase, proj: w._proj, menu: w._menu, viewData: w._viewData,
        clock: () => w._clock(), get debugAllowed() { return w._debugAllowed; },
        get progressiveUnlock() { return w._progressiveUnlock; },
        get announcementsVisible() { return w.announcementsVisible; },
        get debugInfiniteStamina() { return w._debugInfiniteStamina; },
        get galleryRightTab() { return w._galleryRightTab; },
        get unlockFlags() { return w._unlockFlags; }, get noticeActive() { return w._noticeActive; },
        get stampsCache() { return w._stampsCache; }, get dailyPrepCache() { return w._dailyPrepCache; },
        get signinTab() { return w._signinTab; }, get galleryTab() { return w._galleryTab; },
        get stampsPage() { return w._stampsPage; }, get skinsTab() { return w._skinsTab; },
        get skinsPage() { return w._skinsPage; }, get powerupUpgradeEnabled() { return w._powerupUpgradeEnabled; },
        get hourglassSlotEnabled() { return w._hourglassSlotEnabled; },
        get settingsScroll() { return w._settingsScroll; }, set settingsScroll(v) { w._settingsScroll = v; },
        get zenReturnToGallery() { return w._zenReturnToGallery; }, set zenReturnToGallery(v) { w._zenReturnToGallery = v; },
        get materialTrialPending() { return w._materialTrialPending; }, set materialTrialPending(v) { w._materialTrialPending = v; },
        get materialTrialStyleId() { return w._materialTrialStyleId; }, set materialTrialStyleId(v) { w._materialTrialStyleId = v; },
        discardReplay: () => { w._replay.discard(); },
        refreshDaily: (force) => { w._galleryDaily.refreshDaily(force); },
        openGallery: (preserveArc) => { w._galleryDaily.openGallery(preserveArc); },
        clearSkinConfirm: () => { w._galleryDaily.clearSkinConfirm(); },
        applyMetaAction: (btn) => w._applyMetaAction(btn),
        dismissMetaNotice: () => { w._dismissMetaNotice(); },
        markProgressiveDirty: () => { w._markProgressiveDirty(); },
        refreshProgressive: () => { w._refreshProgressive(); },
        pumpMetaNotice: () => { w._pumpMetaNotice(); },
        applyApprenticeFlow: () => { w._applyApprenticeFlow(); },
        cancelPageFx: () => { w._cancelPageFx(); },
        shouldChargeStartStamina: (i) => w._shouldChargeStartStamina(i),
        tryApprenticeTeaBreak: (i) => { w._tryApprenticeTeaBreak(i); },
        emitOverlay: (open) => { w._emitOverlay(open); },
    };
}

/** 原构造 L936–961：菜单输入与视图数据域 host。 */
export function buildInputViewHost(w: CoordinatorInitWiringTarget): MenuInputViewCoordinatorHost {
    return {
        play: w.play, get meta() { return w.meta; }, get services() { return w._services; },
        phase: w._phase, proj: w._proj, menu: w._menu, viewData: w._viewData,
        clock: () => w._clock(), get debugAllowed() { return w._debugAllowed; },
        get progressiveUnlock() { return w._progressiveUnlock; },
        get announcementsVisible() { return w.announcementsVisible; },
        get studio() { return w._studio; }, menuModal: w._menuModal,
        get unlockFlags() { return w._unlockFlags; }, get unlockDirty() { return w._unlockDirty; },
        get noticeActive() { return w._noticeActive; }, get galleryRightTab() { return w._galleryRightTab; },
        get apprenticeStudy() { return w._apprenticeStudy; }, get apprenticeSummaryBadge() { return w._apprenticeSummaryBadge; },
        get showL09Bubble() { return w._showL09Bubble; }, get signinTab() { return w._signinTab; },
        get galleryTab() { return w._galleryTab; }, get stampsPage() { return w._stampsPage; },
        get skinsTab() { return w._skinsTab; }, get skinsPage() { return w._skinsPage; },
        get powerupUpgradeEnabled() { return w._powerupUpgradeEnabled; },
        get hourglassSlotEnabled() { return w._hourglassSlotEnabled; },
        get powerupSwapPendingSlot() { return w._powerupSwapPendingSlot; },
        get powerupSwapPendingType() { return w._powerupSwapPendingType; },
        get dailyPrepCache() { return w._dailyPrepCache; }, get stampsCache() { return w._stampsCache; },
        get cachedVisibleAnnouncements() { return w._cachedVisibleAnnouncements; },
        get catCtrl() { return w._catCtrl; }, catProjArg: w._catProjArg,
        get catTimeSec() { return w._catTimeSec; },
        refreshDaily: (force) => { w._galleryDaily.refreshDaily(force); },
        refreshProgressive: () => { w._refreshProgressive(); },
        dismissMetaNotice: () => { w._dismissMetaNotice(); },
        beginMenuEnter: () => { w._beginMenuEnter(); },
        hitMetaGated: (x, y) => w._hitMetaGated(x, y),
        applyMetaAction: (btn) => w._applyMetaAction(btn),
    };
}

/** 原构造 L962–973：渐进装配 / 回厅通知 / 菜单过渡与导入域 host。 */
export function buildProgressiveHost(w: CoordinatorInitWiringTarget): ProgressiveTransitionCoordinatorHost {
    return {
        play: w.play, get meta() { return w.meta; }, get services() { return w._services; },
        phase: w._phase, clock: () => w._clock(),
        get progressiveUnlock() { return w._progressiveUnlock; },
        get debugUnlockAll() { return w._debugUnlockAll; },
        menuModal: w._menuModal, noticeQueue: w._noticeQueue,
        get noticeActive() { return w._noticeActive; }, set noticeActive(v) { w._noticeActive = v; },
        get studio() { return w._studio; },
        get studioBusy() { return w._studioBusy; }, set studioBusy(v) { w._studioBusy = v; },
        get levelsPurpose() { return w._levelsPurpose; }, set levelsPurpose(v) { w._levelsPurpose = v; },
        emitOverlay: (open) => { w._emitOverlay(open); },
    };
}

/** 原构造 L974–1021：初始化装配域 host。 */
export function buildShellInitHost(w: CoordinatorInitWiringTarget, restartApp?: () => void): ShellInitCoordinatorHost {
    return {
        get services() { return w._services; }, set services(v) { w._services = v; },
        get disposed() { return w._disposed; }, set disposed(v) { w._disposed = v; },
        play: w.play, get meta() { return w.meta; }, set meta(v) { w.meta = v; },
        phase: w._phase, proj: w._proj, menu: w._menu, viewData: w._viewData,
        clock: () => w._clock(), get saveKey() { return w._saveKey; }, get metaKey() { return w._metaKey; },
        get progressiveUnlock() { return w._progressiveUnlock; },
        get hourglassSlotEnabled() { return w._hourglassSlotEnabled; },
        get powerupUpgradeEnabled() { return w._powerupUpgradeEnabled; },
        get debugAllowed() { return w._debugAllowed; }, get announcementsEnabled() { return w.announcementsEnabled; },
        get wallBaseLevels() { return w._wallBaseLevels; }, features: w._features,
        adOffs: w._adOffs, eventOffs: w._eventOffs,
        get cloudSync() { return w._cloudSync; }, set cloudSync(v) { w._cloudSync = v; },
        get serverClockOffsetMs() { return w._serverClockOffsetMs; }, set serverClockOffsetMs(v) { w._serverClockOffsetMs = v; },
        get remoteAnnouncements() { return w._remoteAnnouncements; }, set remoteAnnouncements(v) { w._remoteAnnouncements = v; },
        get remoteConfig() { return w._remoteConfig; }, set remoteConfig(v) { w._remoteConfig = v; },
        get cachedVisibleAnnouncements() { return w._cachedVisibleAnnouncements; }, set cachedVisibleAnnouncements(v) { w._cachedVisibleAnnouncements = v; },
        get maxComboTierReached() { return w._maxComboTierReached; }, set maxComboTierReached(v) { w._maxComboTierReached = v; },
        get catCtrl() { return w._catCtrl; }, set catCtrl(v) { w._catCtrl = v; },
        get perfProbe() { return w._perfProbe; }, set perfProbe(v) { w._perfProbe = v; },
        get ux04() { return w._ux04; }, set ux04(v) { w._ux04 = v; },
        get lv04() { return w._lv04; }, set lv04(v) { w._lv04 = v; },
        get resetSave() { return w._resetSave; }, set resetSave(v) { w._resetSave = v; },
        get pacer() { return w._pacer; }, get materialTrialPending() { return w._materialTrialPending; },
        get debugInfiniteStamina() { return w._debugInfiniteStamina; },
        ux04MoveCount: () => w._ux04MoveCount(),
        showShellToast: (t, ms, tone) => { w._showShellToast(t, ms, tone); },
        finishMaterialTrialRewarded: () => { w._finishMaterialTrialRewarded(); },
        finishMaterialTrialDismissed: () => { w._finishMaterialTrialDismissed(); },
        finishMaterialTrialError: () => { w._finishMaterialTrialError(); },
        refillPending: () => w._menuStart.refillPending, setRefillPending: (v) => { w._menuStart.refillPending = v; },
        prepSwapActive: () => w._prepSwapPendingSlot !== -1,
        finishPrepSwapRewarded: () => { w._galleryDaily.finishPrepSwapRewarded(); },
        finishPrepSwapDismissed: () => { w._galleryDaily.finishPrepSwapDismissed(); },
        finishPrepSwapError: () => { w._galleryDaily.finishPrepSwapError(); },
        evaluateAndUnlockStamps: () => { w._evaluateAndUnlockStamps(); },
        emitOverlay: (open) => { w._emitOverlay(open); },
        markProgressiveDirty: () => { w._markProgressiveDirty(); },
        refreshProgressive: () => { w._refreshProgressive(); },
        applyApprenticeFlow: () => { w._applyApprenticeFlow(); },
        pumpMetaNotice: () => { w._pumpMetaNotice(); },
        onProgressiveClear: () => { w._onProgressiveClear(); },
        shouldChargeStartStamina: (i) => w._shouldChargeStartStamina(i),
        tryApprenticeTeaBreak: (i) => { w._tryApprenticeTeaBreak(i); },
        setFailedInArc0Opening: (v) => { w._progressiveTransition.failedInArc0Opening = v; },
        bumpUsedPowerupCount: () => { w._progressiveTransition.usedPowerupCount += 1; },
        restartApp,
    };
}
