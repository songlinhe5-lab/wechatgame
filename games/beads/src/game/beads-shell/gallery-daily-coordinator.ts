/**
 * GalleryDailyCoordinator — 展厅 / 每日挑战 / 备料单 / 印章 / 分享与海报页域（Wave C4-R2a）。
 * 纯逻辑、引擎无关；宿主经 {@link GalleryDailyCoordinatorHost} 单向注入 viewData / play / meta /
 * services / 阶段路由与壳层回调；本模块⛔不引宿主或同级协调器（保 `cycles = 0`、零 `R-1-child-to-host`）。
 * pure-refactor：零行为变化 / 零视觉变化 / 零存档变更。
 */
import type { GameServices } from '@wxgame/framework';
import { baseBeadStyleId, beadStyleLabel, FACET4_STYLE_ID } from '../../config/tuning/bead-style.js';
import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, STAR_MAX } from '../../config/tuning/gameplay-scoring.js';
import { SHOP_CAT_DEFAULT_STYLE_SET } from '../../config/tuning/menu-shop-cat.js';

import { ARCS, OPEN_ARCS } from '../../config/arcs.js';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../config/ad-placements.js';
import { parseDateKeyYmd, pickDailyLevelIndex, evaluateStampUnlockIds, type StampEvalFacts } from '../../systems/daily-challenge.js';
import { skinHallStyleIds } from '../../config/bead-styles/registry.js';
import { arcIndexOfLevel } from '../beads-game/menu-projection.js';
import { emitIaaFunnel, fireShare, requestRewardedAd } from '../beads-game/effects-dispatch.js';
import { exportPosterImage, sharePoster, type OffscreenCanvasFactory, type PosterExportResult } from '../../ui/poster-export.js';
import type { PosterCardModel } from '../../view/poster-view.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { DailyPrepViewData, GalleryModalTab, MetaViewData, SkinsTabKind, StampsViewData } from '../../view/meta-types.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { ApprenticeRank } from '../../systems/apprentice-track.js';
import type { ProgressiveUnlockState } from '../../systems/progressive-unlock.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { BeadsGame } from '../beads-game.js';
import type { MetaState } from '../meta-state.js';
import { difficultyOf } from '../difficulty.js';
type MutableMetaViewData = { -readonly [K in keyof MetaViewData]: MetaViewData[K] } & { galleryOwnedStyles: readonly boolean[]; galleryCardLevelIndex: number };
/** 最小单向宿主接口（`BeadsShell` 结构实现）：只读 getter + 写口 + 壳层动作回调。 */
export interface GalleryDailyCoordinatorHost {
    readonly viewData: MutableMetaViewData; readonly play: BeadsGame; readonly meta: MetaState | undefined;
    readonly services: GameServices | undefined; readonly phase: PhaseRouteBinder;
    readonly wallBaseLevels: readonly BeadsLevelRaw[]; readonly progressiveUnlock: boolean; galleryArc: number;
    readonly unlockFlags: ProgressiveUnlockState | undefined; readonly unlockDirty: boolean;
    readonly stampsUnlocked: boolean; readonly apprenticeRank: ApprenticeRank;
    readonly maxComboTierReached: number; readonly menuOffset: number;
    readonly createOffscreenCanvas: OffscreenCanvasFactory | undefined;
    readonly onPosterExported: ((result: PosterExportResult) => void) | undefined;
    dailyPrepCache: DailyPrepViewData | null; stampsCache: StampsViewData | null;
    prepSwapPendingSlot: number; apprenticeSummaryBadge: string; zenReturnToGallery: boolean;
    galleryTab: GalleryModalTab; stampsPage: number; showL09Bubble: boolean;
    skinsTab: SkinsTabKind; skinsPage: number;
    threeStarCount(): number; refreshProgressive(): void; markProgressiveDirty(): void;
    emitOverlay(open: boolean): void; beginMenuEnter(): void; showMenu(): void;
    dismissMetaNotice(): void; cancelPageFx(): void; recordRewardedAd(): void;
    showShellToast(text: string, ttlMs: number, tone: ToastTone): void;
}
export class GalleryDailyCoordinator {
    private readonly _host: GalleryDailyCoordinatorHost;
    private get _viewData(): MutableMetaViewData { return this._host.viewData; }
    private get _phase(): PhaseRouteBinder { return this._host.phase; }
    private get _services(): GameServices | undefined { return this._host.services; }
    private get play(): BeadsGame { return this._host.play; }
    private get meta(): MetaState | undefined { return this._host.meta; }
    /** `[WXG-T-1186]` 展厅本地展示态与预分配缓冲（绝不写回游戏设置）。 */
    private _galleryPreviewStyle = FACET4_STYLE_ID;
    private readonly _gallerySlots = new Array<number>(9).fill(-1);
    private readonly _galleryLevels = new Array<BeadsLevelRaw | undefined>(9).fill(undefined);
    private readonly _galleryOwnedStyles = new Array<boolean>(4).fill(false);
    /** `[WXG-T-1190 · TODO-MT-04]` 每日投影缓存日期键。 */
    private _dailyKey = '';
    private readonly _dailyCache = {
        dateKey: '', dateLabel: '', levelIndex: 0, level: undefined as BeadsLevelRaw | undefined,
        difficultyLabel: '', clearedToday: false, streak: 0, cycleDay: 0, bestScore: 0,
    };
    constructor(host: GalleryDailyCoordinatorHost) { this._host = host; }
    /** 当前每日投影日期键（元动作分发 `daily-open-rank` 只读消费）。 */
    get dailyDateKey(): string { return this._dailyCache.dateKey; }
    /** [WXG-T-1186] 打开展厅：落当前走马灯大关与当前全局材质（仅局部预览）。 */
    /** `[WXG-T-1189]` `preserveArc = true` = 禅意回展厅腿：保留当前 `_galleryArc`，不回落走马灯页位。 */
    openGallery(preserveArc = false): void {
        // `[WXG-T-1220]` T-Fix-04 ③ 口径收拢：`_beginMenuEnter` 先硬复位时钟 ⇒ 不再泄漏选关页弹出残余。
        if (!preserveArc) {
            this._host.galleryArc = Math.max(0, Math.min(OPEN_ARCS.length - 1, this._host.menuOffset));
        }
        this._galleryPreviewStyle = this.play.beadStyle;
        this.syncGalleryOwnership();
        this._viewData.galleryLockedHint = '';
        this._viewData.galleryShareHint = '';
        // `[WXG-T-1335 · P3-C4]` 重开展厅复位到展墙页 + 刷新印章投影（spec §3.6）。
        this._host.galleryTab = 'wall';
        this._host.stampsPage = 0;
        this._host.showL09Bubble = false;
        this._host.markProgressiveDirty();
        this._host.refreshProgressive();
        this.refreshStamps();
        this.refreshGallery();
        this._phase.openModal('gallery');
        this._host.emitOverlay(true);
        this._host.beginMenuEnter();
    }
    syncGalleryOwnership(): void {
        const ids = skinHallStyleIds();
        for (let i = 0; i < this._galleryOwnedStyles.length; i += 1) {
            const id = ids[i];
            this._galleryOwnedStyles[i] = id !== undefined && (!this.meta || this.meta.ownsBeadStyle(id));
        }
        this._viewData.galleryOwnedStyles = this._galleryOwnedStyles;
        this._viewData.galleryPreviewStyle = this._galleryPreviewStyle;
    }
    stepGalleryArc(delta: number): void {
        const next = Math.max(0, Math.min(OPEN_ARCS.length - 1, this._host.galleryArc + delta));
        if (next === this._host.galleryArc) return;
        this._host.galleryArc = next;
        this.refreshGallery();
    }
    /** 只在打开 / 翻章时重建预分配槽位；普通绘制帧零分配。 */
    refreshGallery(): void {
        // T-Fix-04 ②：展厅章节真源 = `OPEN_ARCS`（开放章），与走马灯装载同源。
        const arc = OPEN_ARCS[this._host.galleryArc];
        const stars = this.play.starsByLevelRaw;
        let totalCleared = 0;
        let totalStars = 0;
        for (let i = 0; i < stars.length; i += 1) {
            const s = stars[i] ?? 0;
            totalCleared += s > 0 ? 1 : 0;
            totalStars += s;
        }
        // T-Fix-03：`arc.levelRefs` 是 1-based 闭区间数组（非单关），必须双层展开逐关填槽
        // （口径同 `_prepareArcPrev`）；先清缓冲再填，热路径零分配。
        const slots = this._gallerySlots;
        const levels = this._galleryLevels;
        for (let i = 0; i < slots.length; i += 1) {
            slots[i] = -1;
            levels[i] = undefined;
        }
        let cleared = 0;
        let total = 0;
        let slot = 0;
        const refs = arc?.levelRefs;
        if (refs) {
            for (let r = 0; r < refs.length && slot < slots.length; r += 1) {
                const range = refs[r]!;
                for (let lv = range[0]; lv <= range[1] && slot < slots.length; lv += 1) {
                    const index = lv - 1;
                    if (index < 0 || index >= this._host.wallBaseLevels.length) break;
                    slots[slot] = index;
                    levels[slot] = this._host.wallBaseLevels[index];
                    total += 1;
                    if ((stars[index] ?? 0) > 0) cleared += 1;
                    slot += 1;
                }
            }
        }
        const v = this._viewData;
        v.galleryArcIndex = this._host.galleryArc;
        v.galleryArcCount = OPEN_ARCS.length;
        v.galleryArcTitle = arc?.title;
        v.galleryArcCleared = cleared;
        v.galleryArcTotal = total;
        v.galleryTotalCleared = totalCleared;
        v.galleryTotalLevels = stars.length;
        v.galleryTotalStars = totalStars;
        v.galleryMaxStars = stars.length * STAR_MAX;
        v.gallerySlots = this._gallerySlots;
        v.galleryLevels = this._galleryLevels;
    }
    openGalleryCard(slot: number): boolean {
        const index = this._gallerySlots[slot];
        if (index === undefined || index < 0 || (this.play.starsByLevelRaw[index] ?? 0) <= 0) return false;
        const level = this._host.wallBaseLevels[index];
        if (!level) return false;
        const diff = difficultyOf(level);
        const arc = OPEN_ARCS[this._host.galleryArc];
        const v = this._viewData;
        v.galleryCardLevelIndex = index;
        v.galleryCardLevel = level;
        v.galleryCardChapterTitle = arc?.title;
        // T-Fix-04 ①：馆藏号 = 1-based **全局**关号（`index + 1`），非章内槽号（§3.3 / §6 Scenario 4）。
        v.galleryCardSeq = index + 1;
        v.galleryCardTierLabel = diff.label;
        v.galleryCardColorCount = diff.c;
        v.galleryCardBeadCount = diff.n;
        v.galleryCardBestStars = this.play.starsByLevelRaw[index] ?? 0;
        v.galleryCardBestSettle = this.play.settleBestForLevel(index);
        v.galleryCardFirstClear = this.play.firstClearForLevel(index);
        v.galleryPreviewStyle = this._galleryPreviewStyle;
        v.galleryLockedHint = '';
        v.galleryShareHint = '';
        this._phase.openModal('gallery-card');
        this._host.emitOverlay(true);
        this._host.beginMenuEnter();
        return true;
    }
    selectGalleryStyle(slot: number): void {
        const styleId = skinHallStyleIds()[slot];
        if (!styleId) return;
        const v = this._viewData;
        const has = v.galleryOwnedStyles[slot] === true;
        if (!has) {
            v.galleryLockedHint = `「${beadStyleLabel(styleId)}」需在装扮馆解锁`;
            v.galleryShareHint = '';
            return;
        }
        this._galleryPreviewStyle = styleId;
        v.galleryPreviewStyle = styleId;
        v.galleryLockedHint = '';
        v.galleryShareHint = '';
    }
    closeGalleryCard(): void {
        this._viewData.galleryCardLevelIndex = -1;
        this._viewData.galleryCardLevel = undefined;
        this._viewData.galleryCardFirstClear = undefined;
        this._viewData.galleryLockedHint = '';
        this._viewData.galleryShareHint = '';
        this._phase.close();
        this._host.emitOverlay(false);
    }
    closeGallery(): void {
        this._host.showL09Bubble = false;
        this._phase.close();
        this._host.emitOverlay(false);
    }
    /** `[WXG-T-1190 · TODO-MT-04]` 每日投影重算：跨日 / 重开菜单 / 开弹窗时重算并把当日键同步给 play。 */
    refreshDaily(force: boolean): void {
        const m = this.meta;
        if (!m) {
            this._viewData.daily = null;
            return;
        }
        const today = m.todayDateKey;
        if (!force && today === this._dailyKey) return;
        this._dailyKey = today;
        const index = pickDailyLevelIndex(today, this._host.wallBaseLevels);
        const level = this._host.wallBaseLevels[index];
        const diff = level === undefined ? undefined : difficultyOf(level);
        const ymd = parseDateKeyYmd(today);
        const p = this._dailyCache;
        p.dateKey = today;
        p.dateLabel = ymd === null ? today : `${ymd.year}年${ymd.month}月${ymd.day}日`;
        p.levelIndex = index;
        p.level = level;
        p.difficultyLabel = diff?.label ?? '';
        p.clearedToday = m.dailyClearedToday;
        p.streak = m.dailyStreak;
        p.cycleDay = m.dailyCycleDay;
        p.bestScore = m.dailyBestScoreToday;
        this._viewData.daily = p;
        this.play.syncDailyDateKey(today);
    }
    /**
     * `[WXG-T-1335 · P3-C4]` 备料单投影刷新（spec §3.6）：只在事件/进页签腿调（⛔ 非每帧）；
     * `canSwapTaskAd` 入参 = 广告位能力门（槽位/日限内判已由 `getDailyPrepViewData` 内置）。
     */
    refreshDailyPrep(): void {
        const services = this._services;
        const m = this.meta;
        if (!m) {
            this._host.dailyPrepCache = null;
            return;
        }
        // `[WXG-T-1360 · spec §2.6-7]` 渐进开启：透传 DailyPrepUnlockFilter（未开每日 / 3★ 关数过滤）。
        if (this._host.progressiveUnlock && this._host.unlockDirty) this._host.refreshProgressive();
        const filter = this._host.progressiveUnlock && this._host.unlockFlags !== undefined
            ? { dailyUnlocked: this._host.unlockFlags.openDaily, threeStarCount: this._host.threeStarCount() }
            : undefined;
        this._host.dailyPrepCache = m.getDailyPrepViewData(
            services !== undefined && isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.dailyPrepSwap),
            filter,
        );
    }
    /** `[WXG-T-1335 · P3-C4]` 印章投影刷新（解锁/开厅/进页签腿；每帧只读引用赋值）。 */
    refreshStamps(): void {
        this._host.stampsCache = this.meta?.getStampsViewData() ?? null;
        if (this._host.progressiveUnlock) {
            this._host.apprenticeSummaryBadge = this._host.stampsUnlocked ? `学徒 ${this._host.apprenticeRank} 阶` : '';
        }
    }
    /** `[WXG-T-1335 · P3-C4]` 16 枚印章自动评估闭环（spec §3.6；渐进开启走 `evaluateStampsWithGate`）。 */
    evaluateAndUnlockStamps(): void {
        const m = this.meta;
        if (!m) return;
        const save = m.saveManager.data;
        const stars = this.play.starsByLevelRaw;
        let cleared = 0;
        let total = 0;
        for (let i = 0; i < stars.length; i += 1) {
            const s = stars[i] ?? 0;
            if (s > 0) cleared += 1;
            total += s;
        }
        const ownedBeadFamilies = new Set<string>();
        for (let i = 0; i < save.ownedBeadStyleIds.length; i += 1) {
            ownedBeadFamilies.add(baseBeadStyleId(save.ownedBeadStyleIds[i]!));
        }
        const facts: StampEvalFacts = {
            clearedLevels: cleared,
            totalStars: total,
            ownedMatCount: save.ownedSkinIds.length,
            ownedBeadStyleCount: ownedBeadFamilies.size,
            maxComboTierReached: this._host.maxComboTierReached,
            artisanOrderCount: save.artisanOrderUids.length,
            // 印章判据 = 「曾完成每日挑战」（desc：完成 1 次），⛔ 当日口径：
            // 跨午夜通关与阶段 3 上线前已通关的老玩家不得被要求再通一次（盲审 P2-1）。
            hasDailyClear: m.dailyClearedDate !== '',
            catPetTotalDays: m.catPetTotalDays,
            signinClaims: save.signinClaims,
            weeklyChestClaims: save.weeklyChestClaims,
        };
        if (this._host.progressiveUnlock) {
            this._host.refreshProgressive();
            const stampsUnlocked = this._host.unlockFlags?.stampsUnlocked === true;
            m.evaluateStampsWithGate(facts, stampsUnlocked);
            // L09 已开 ⇒ 追溯消费暂存事实（`evaluateStampsWithGate` 已含 flush，此处幂等兜底）。
            if (stampsUnlocked) m.flushDeferredStamps(facts);
            this._host.markProgressiveDirty();
            this._host.refreshProgressive();
            // `[WXG-T-1360 · T-Fix-05]` 去冗余双刷：单次刷新投影（新章 / 解锁 / 徽章一并同步）。
            this.refreshStamps();
            return;
        }
        const ids = evaluateStampUnlockIds(facts, new Set(m.unlockedStampIds));
        if (ids.length === 0) return;
        m.unlockStamps(ids);
        this.refreshStamps();
    }
    /** `[WXG-T-1360 · spec §2.6-8]` 结算「去装扮」：回厅并打开 `skins` 覆盖层。 */
    openSkinsFromClear(): void {
        this._host.showMenu();
        this._host.skinsTab = 'bead-style';
        this._host.skinsPage = 0;
        this._viewData.skinsTab = 'bead-style';
        this._viewData.skinsPage = 0;
        this._phase.openModal('skins');
        this._host.emitOverlay(true);
        this._host.beginMenuEnter();
    }
    /** `[WXG-T-1360 · spec §2.6-8]` 结算「寄明信片」：复用既有海报导出 + 分享（安全降级）。 */
    shareClearPostcard(): void {
        this.shareFinishPoster();
    }
    /**
     * `[WXG-T-1335 · P3-C4]` 看广告换任务（spec §3.6 P2 硬收口）：四门——广告位可用 +
     * 投影 `canSwapTaskAd` + 目标槽「未领且未完成」+ 单飞；全过 ⇒ 记在途槽 + click 漏斗 + 拉广告。
     * 收口经 handlers 腿与 init 广播腿双路共用 `_finishPrepSwap*`（口径同材质试用 T-Fix-02）。
     */
    requestPrepSwap(slot: number): void {
        const services = this._services;
        const m = this.meta;
        const prep = this._host.dailyPrepCache;
        if (!services || !m || !prep || this._host.prepSwapPendingSlot !== -1) return;
        if (slot < 0 || slot > 2 || !prep.canSwapTaskAd) return;
        const task = prep.tasks[slot];
        if (!task || task.claimed || task.completed) return;
        if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.dailyPrepSwap)) return;
        this._host.prepSwapPendingSlot = slot;
        emitIaaFunnel(services.events, 'click', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
        requestRewardedAd(services, BEADS_AD_PLACEMENTS.dailyPrepSwap, {
            onRewarded: () => this.finishPrepSwapRewarded(),
            onDismissed: () => this.finishPrepSwapDismissed(),
            onError: () => this.finishPrepSwapError(),
        });
    }
    /** `[WXG-T-1335 · P3-C4]` 换单发奖收口：⛔ 不靠闭包（广播腿可达）；看完即重置插屏冷却。 */
    finishPrepSwapRewarded(): void {
        const slot = this._host.prepSwapPendingSlot;
        if (slot === -1) return;
        this._host.prepSwapPendingSlot = -1;
        const services = this._services;
        if (services) emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
        this.meta?.swapDailyPrepTask(slot);
        this._host.recordRewardedAd(); // §3.11 v2.16：任意激励看完 ⇒ 重置插屏冷却
        this.refreshDailyPrep();
    }
    finishPrepSwapDismissed(): void {
        if (this._host.prepSwapPendingSlot === -1) return;
        this._host.prepSwapPendingSlot = -1;
        const services = this._services;
        if (services) emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
    }
    finishPrepSwapError(): void {
        if (this._host.prepSwapPendingSlot === -1) return;
        this._host.prepSwapPendingSlot = -1;
        const services = this._services;
        if (services) emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
        this._host.showShellToast(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
    }
    /**
     * `[WXG-T-1190 · TODO-MT-04]` 每日弹窗「开始挑战 / 再刷高分」（spec §6 Scenario 3）：
     * **0 心免体力直进**（⛔ 不检查/不扣体力、不拉广告，判例同 `_startGalleryZen`），
     * 关弹窗 → 切 `play` → `startDailyLevel(缓存关, 开局日期键)`。无投影 ⇒ `false` 零切屏。
     */
    startDaily(): boolean {
        this.refreshDaily(false);
        const p = this._dailyCache;
        if (this._viewData.daily === null || p.level === undefined) return false;
        this._host.dismissMetaNotice();
        this._host.cancelPageFx();
        this._phase.resetTo('play');
        this._host.emitOverlay(false);
        this.play.startDailyLevel(p.levelIndex, p.dateKey);
        this.play.armLevelEnterCurtain(); // `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场
        return true;
    }
    /**
     * `[WXG-T-1189 · TODO-MT-03]` 纪念卡「禅意重拼」入口（Q1=A 单入口、Q2=A 免体力）：
     * 只认**已通关**画作（`starsByLevelRaw > 0`），0 心亦放行（⛔ 不检查/不扣体力、不拉广告）；
     * 置回展厅标志 → 切 `play` → `startZenLevel(index)`。校验不过 ⇒ `false` 零切屏。
     */
    startGalleryZen(): boolean {
        const index = this._viewData.galleryCardLevelIndex;
        const level = this._host.wallBaseLevels[index];
        if (!level) return false;
        if ((this.play.starsByLevelRaw[index] ?? 0) <= 0) return false;
        this._host.zenReturnToGallery = true;
        this._host.dismissMetaNotice();
        this._viewData.galleryLockedHint = '';
        this._viewData.galleryShareHint = '';
        this._host.cancelPageFx(); // 同 `_openGallery` 口径：硬复位在途时钟，清弹出残余
        this._phase.resetTo('play');
        this._host.emitOverlay(false);
        this.play.startZenLevel(index);
        this.play.armLevelEnterCurtain(); // `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场
        return true;
    }
    /**
     * [WXG-T-1187] 海报数据切片（纪念卡 / 通关页共用）：星账 / 品质 / 首通读 `play` 同一腿，
     * 难度三读数走 `difficultyOf`（与纪念卡打开时同源）；材质由调用侧传入（所见即所得）。
     */
    posterModel(level: BeadsLevelRaw, index: number, chapterTitle: string, beadStyle: string): PosterCardModel {
        const diff = difficultyOf(level);
        return {
            level,
            levelSeq: index + 1,
            chapterTitle,
            beadStyle,
            beadSize: this.play.beadSize,
            stars: this.play.starsByLevelRaw[index] ?? 0,
            bestSettle: this.play.settleBestForLevel(index),
            firstClear: this.play.firstClearForLevel(index),
            colorCount: diff.c,
            beadCount: diff.n,
            tierLabel: diff.label,
            skinId: this.play.skinId,
            matVariant: this.play.matVariant,
            // `[WXG-T-1335 · P3-C4]` 海报出镜咪豆：静态庆祝姿（⛔ 不依赖 FSM 瞬态；装扮/双套随档）。
            shopCat: {
                visible: true,
                pose: 'celebrate',
                frameIndex: 0,
                accessoryId: this.meta?.catAccessoryId ?? null,
                bubbleText: null,
                canPetRewardToday: false,
                styleSet: this.meta?.catStyleSet ?? SHOP_CAT_DEFAULT_STYLE_SET,
            },
        };
    }
    /** 纪念卡「分享海报」：当前局部预览材质 → 导出 → 派发 → 非侵入提示（零玩法副作用）。 */
    shareGalleryPoster(): boolean {
        const v = this._viewData;
        const level = v.galleryCardLevel;
        const index = v.galleryCardLevelIndex;
        if (level === undefined || index < 0) return false;
        const model = this.posterModel(level, index, v.galleryCardChapterTitle ?? '', this._galleryPreviewStyle);
        const result = exportPosterImage(model, this._host.play.palette, this._host.createOffscreenCanvas);
        sharePoster(this._services, result);
        this._host.onPosterExported?.(result);
        v.galleryLockedHint = '';
        v.galleryShareHint = result.kind === 'wx-temp'
            ? '海报已生成，正在分享'
            : result.kind === 'data-url'
              ? '已导出海报 PNG'
              : '已发起分享';
        return true;
    }
    /** 通关页「炫耀」：正式穿戴材质走同一海报管线；越界 / 无服务回退静态 `fireShare`。 */
    shareFinishPoster(): void {
        const index = this.play.levelIndex;
        const level = this._host.wallBaseLevels[index];
        if (level === undefined || this._services === undefined) {
            if (this._services) fireShare(this._services);
            return;
        }
        const arc = arcIndexOfLevel(index);
        const chapterTitle = arc >= 0 ? ARCS[arc]?.title ?? '' : '';
        const model = this.posterModel(level, index, chapterTitle, this.play.beadStyle);
        const result = exportPosterImage(model, this._host.play.palette, this._host.createOffscreenCanvas);
        sharePoster(this._services, result);
        this._host.onPosterExported?.(result);
    }
    /** `[WXG-T-601]` 清关卡详情态（back / start-detail 后调用；`-1` = 未开）。 */
    clearDetailLevel(): void {
        this._viewData.detailLevelIndex = -1;
        this._viewData.detailLevel = undefined;
        this._viewData.detailChapterTitle = undefined;
        this._viewData.detailTierLabel = undefined;
        this._viewData.detailColorCount = undefined;
        this._viewData.detailBeadCount = undefined;
        this._viewData.detailDemo = false;
        this._viewData.detailArtisanOrder = undefined; // [WXG-T-1231] 关详情 ⇒ 订单胶囊一并清
        this._viewData.detailTip = undefined; // [WXG-T-1344] 教学提示随详情一并清
    }
    /** `[ux v1.57]` 清装扮馆二次确认态。 */
    clearSkinConfirm(): void {
        this._viewData.skinConfirmIndex = -1;
        this._viewData.skinConfirmMode = undefined;
        this._viewData.powerupConfirmType = null;
    }
}
