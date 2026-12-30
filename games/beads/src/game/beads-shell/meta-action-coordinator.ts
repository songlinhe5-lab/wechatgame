/**
 * MetaActionCoordinator — 元动作分发域（Wave C4-R2a 剥离自 beads-shell.ts）。
 * 纯逻辑、引擎无关；宿主经 {@link MetaActionCoordinatorHost} 单向注入 viewData / play / meta / 阶段
 * 路由与跨域回调；本模块⛔不引宿主或同级协调器（保 `cycles = 0`、零 `R-1-child-to-host`、零同级互引）；pure-refactor：零行为/视觉/存档变更。
 */
import type { GameServices } from '@wxgame/framework';
import { BEAD_STYLE_PRICES_COINS } from '../../config/tuning/bead-style.js';
import { ALL_POWERUP_TYPES, POWERUP_MAX_LEVEL, type AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { clearPowerupSwapPending, closeSkinsOverlay, handlePowerupLoadoutAction, openPowerupsFromDetail } from './meta-action/loadout-actions.js';
import { ALL_POWERUP_LABELS } from '../../systems/powerups.js';
import { SKIN_PRICES_COINS, STAMINA_START_COST } from '../../config/tuning/menu-meta.js';
import { VFX_THEME_PRICES_COINS, discountedCosmeticPrice } from '../../config/tuning/menu-shop-cat.js';

import { ARCS } from '../../config/arcs.js';
import { BEADS_AD_PLACEMENTS } from '../../config/ad-placements.js';
import { LEVEL_DETAIL_TIPS } from '../../config/detail-tips.js';
import { levelIdOf } from '../../config/levels.js';
import { isRegisteredStyleId, skinHallStyleIds } from '../../config/bead-styles/registry.js';
import { registeredSkins } from '../../config/skins/registry.js';
import { registeredVfxThemes } from '../../config/vfx-themes.js';
import { emitIaaFunnel, requestRewardedAd } from '../beads-game/effects-dispatch.js';
import { applyResetConfirmAction } from '../reset-confirm-actions.js';
import { artisanOrderForLevel } from '../../systems/clear-panel.js';
import type { MetaAction, MetaButton, SigninModalTab, SkinsTabKind, GalleryModalTab, MetaViewData, StampsViewData } from '../../view/meta-types.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { ProgressiveUnlockState } from '../../systems/progressive-unlock.js';
import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { MenuProjection } from '../beads-game/menu-projection.js';
import type { BeadsGame } from '../beads-game.js';
import type { MetaState, ShopCatController } from '../meta-state.js';
import { AUDIO_CLIP_CAT_CHIRP, AUDIO_CLIP_DENIED, AUDIO_CLIP_REWARD_CLAIM, AUDIO_CLIP_STAMP_SEAL, AUDIO_CLIP_UI_TAP } from '../../config/tuning/audio.js';
import { difficultyOf } from '../difficulty.js';
import { skinsTotalPages } from '../../ui/meta-binding.js';
type MutableMetaViewData = { -readonly [K in keyof MetaViewData]: MetaViewData[K] } & { detailLevelIndex: number };
/** 最小单向宿主接口（`BeadsShell` 结构实现）：只读 getter + 写口 + 跨域回调。 */
export interface MetaActionCoordinatorHost {
    readonly viewData: MutableMetaViewData; readonly play: BeadsGame; readonly meta: MetaState | undefined;
    readonly proj: MenuProjection; readonly phase: PhaseRouteBinder; readonly services: GameServices | undefined;
    readonly wallBaseLevels: readonly BeadsLevelRaw[]; readonly levelsPurpose: 'play' | 'demo'; readonly progressiveUnlock: boolean;
    readonly powerupUpgradeEnabled: boolean; readonly hourglassSlotEnabled: boolean; readonly debugInfiniteStamina: boolean; readonly announcementsVisible: boolean; readonly catCtrl: ShopCatController | null;
    readonly dailyDateKey: string; readonly stampsCache: StampsViewData | null; readonly unlockFlags: ProgressiveUnlockState | undefined; readonly l09TransitionNoticeBit: number;
    signinTab: SigninModalTab; skinsTab: SkinsTabKind; skinsPage: number; galleryTab: GalleryModalTab; stampsPage: number; showL09Bubble: boolean;
    powerupSwapPendingSlot: 0 | 1 | 2 | null; powerupSwapPendingType: AllPowerupType | null;
    settingsScroll: number; settingsPressInView: boolean; settingsDragging: boolean;
    materialTrialPending: boolean; materialTrialStyleId: string | null; zenReturnToGallery: boolean;
    hiddenByProgressive(action: MetaAction): boolean; startGame(): boolean; openLevelsFromMenu(purpose?: 'play' | 'demo'): boolean; nudgeMenu(direction: -1 | 1): void;
    wallSlotsFor(): readonly number[]; promptNickname(): void; importFromStudio(): void; enterBotDemo(levelIndex: number): boolean; startLevel(index: number): boolean;
    shouldChargeStartStamina(levelIndex: number): boolean; tryApprenticeTeaBreak(levelIndex: number): void; materialTrialAdUsable(services: GameServices): boolean;
    finishMaterialTrialRewarded(): void; finishMaterialTrialDismissed(): void; finishMaterialTrialError(): void;
    requestStaminaRefill(): void; markProgressiveDirty(): void; refreshProgressive(): void;
    emitOverlay(open: boolean): void; beginMenuEnter(): void; beginLevelsExit(): void; cancelPageFx(): void;
    showShellToast(text: string, ttlMs: number, tone: ToastTone): void; forwardSettingsAction(action: MetaAction): void;
    openGallery(preserveArc?: boolean): void; stepGalleryArc(delta: number): void; openGalleryCard(slot: number): boolean;
    closeGalleryCard(): void; closeGallery(): void; selectGalleryStyle(slot: number): void; remakeGalleryCardArtwork(): boolean; shareGalleryPoster(): boolean; startGalleryZen(): boolean;
    refreshDaily(force: boolean): void; refreshDailyPrep(): void; refreshStamps(): void; evaluateAndUnlockStamps(): void;
    requestPrepSwap(slot: number): void; startDaily(): boolean; clearDetailLevel(): void; clearSkinConfirm(): void;
    requestResetGame(): void;
}
export class MetaActionCoordinator {
    private readonly _host: MetaActionCoordinatorHost;
    private _skinsReturnToDetail = false;
    private get _viewData(): MutableMetaViewData { return this._host.viewData; }
    private get _proj(): MenuProjection { return this._host.proj; }
    private get _phase(): PhaseRouteBinder { return this._host.phase; }
    private get _services(): GameServices | undefined { return this._host.services; }
    private get play(): BeadsGame { return this._host.play; }
    private get meta(): MetaState | undefined { return this._host.meta; }
    constructor(host: MetaActionCoordinatorHost) { this._host = host; }
    /** `[WXG-T-1446]` 外围壳层短音播放（遵守全局静音开关，缺失音频后端时静默）。 */
    private _playSfx(clipId: string): void {
        if (this.play.sfxMuted) return;
        this._services?.audio.play(clipId);
    }
    /** 原 `_applyMetaAction` `case 'pick-level'` 逻辑（宿主 `btn.slot` 入口路由）。 */
    pickLevelSlot(slot: number | undefined): boolean {
        if (this._host.hiddenByProgressive('pick-level')) return false;
            // 陈列序 = 配置文件顺序（恒等，槽位 = 关索引）；映射仍经 `_wallSlotsFor()`（保留 slot 间接层，视图契约不变）。
            const levelIdx = slot === undefined ? undefined : this._host.wallSlotsFor()[slot];
            if (levelIdx === undefined) return false;
            // `[WXG-T-601]` 选关卡卡 → 关卡详情弹窗（闸门同源，真正进关挪到 `start-detail`）；
            // `[WXG-T-920]` 解锁 = `_unlockedFrontier`（唯一判据，章首之外越不过）。
            if (levelIdx + 1 > this._proj.unlockedFrontier(this._phase.levelsArc)) return false;
            this._viewData.detailLevelIndex = levelIdx;
            this._viewData.detailLevel = this._host.wallBaseLevels[levelIdx];
            this._viewData.detailDemo = this._host.levelsPurpose === 'demo';
            this._viewData.detailDemoHighlight = !this._viewData.detailDemo && this._viewData.unlockFlags?.botDemo === true && levelIdx < 4 && (this.play.starsByLevel[levelIdx] ?? 0) === 0;
            // `[WXG-T-602]` 副标题「大关名·第 N 关」：页内大关固定 ⇒ 直接投影 `ARCS[levelsArc].title`。
            this._viewData.detailChapterTitle = ARCS[this._phase.levelsArc]?.title;
            // `[WXG-T-1135/1179]` 同一次 `difficultyOf` 投影 label / c / n（视图不自查关表，零重复计算）。
            const diff = this._viewData.detailLevel ? difficultyOf(this._viewData.detailLevel) : undefined;
            this._viewData.detailTierLabel = diff?.label;
            this._viewData.detailColorCount = diff?.c;
            this._viewData.detailBeadCount = diff?.n;
            // `[WXG-T-1344]` 教学提示：用注入 rng 抽一行（L4）；池空 ⇒ undefined。
            const tipCount = LEVEL_DETAIL_TIPS.length;
            if (tipCount > 0) {
                const raw = this._services ? this._services.rng.next() : 0;
                const tipIdx = Math.min(tipCount - 1, Math.floor(Math.max(0, raw) * tipCount));
                this._viewData.detailTip = LEVEL_DETAIL_TIPS[tipIdx];
            } else {
                this._viewData.detailTip = undefined;
            }
            // `[WXG-T-1231/1344]` 匠人订单胶囊仅正常打关且已 3★ 时投影（演示入口恒不投）。
            if (this._host.levelsPurpose !== 'demo' && (this.play.starsByLevel[levelIdx] ?? 0) >= 3 && this._viewData.detailLevel) {
                const uid = levelIdOf(this._viewData.detailLevel);
                const order = artisanOrderForLevel(
                    uid,
                    this._viewData.detailLevel.time,
                    this._viewData.detailLevel.starTierK,
                    diff?.n,
                );
                this._viewData.detailArtisanOrder = {
                    title: order.title,
                    desc: order.desc,
                    completed: this.meta?.hasArtisanOrder(uid) ?? false,
                };
            } else {
                this._viewData.detailArtisanOrder = undefined;
            }
            this._phase.openModal('level-detail');
            this._host.emitOverlay(true);
            this._host.beginMenuEnter();
            return true;
    }
    /** @returns false = 该点未消费任何状态变更（留菜单、不扣心、不发事件）。 */
    applyMetaAction(btn: MetaButton): boolean {
        const action: MetaAction = btn.id;
        if (this._host.hiddenByProgressive(action)) return false;
        switch (action) {
            case 'start':
                this._host.startGame();
                return true;
            // `[WXG-T-993/1343]` 演示入口：先开选关弹窗（demo 用途）→ 详情 CTA「看演示」⇒ `bot-demo` 回放。
            case 'bot-demo':
                return this._host.openLevelsFromMenu('demo');
            case 'open-gallery':
                this._host.openGallery();
                return true;
            case 'gallery-prev-arc':
            case 'gallery-next-arc':
                this._host.stepGalleryArc(action === 'gallery-prev-arc' ? -1 : 1);
                return true;
            case 'gallery-pick':
                return this._host.openGalleryCard(btn.slot ?? -1);
            case 'close-gallery':
            case 'dismiss-gallery':
                this._host.closeGallery();
                return true;
            case 'gallery-select-style': this._host.selectGalleryStyle(btn.slot ?? -1); return true;
            case 'gallery-remake-artwork': return this._host.remakeGalleryCardArtwork();
            // [WXG-T-1187 / WXG-T-1445] 纪念卡「分享海报」：先全屏预览海报，再由玩家点击「确认分享」或「返回」。
            case 'gallery-share-poster':
                this._phase.openModal('poster-preview');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                return true;
            case 'gallery-poster-cancel':
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            case 'gallery-poster-confirm': {
                const ok = this._host.shareGalleryPoster();
                this._phase.close();
                this._host.emitOverlay(false);
                return ok;
            }
            // [WXG-T-1189 · TODO-MT-03] 纪念卡「禅意重拼」：已通关画作免体力进 zen 模式（Q1/Q2=A）。
            case 'gallery-start-zen':
                return this._host.startGalleryZen();
            case 'close-gallery-card':
            case 'dismiss-gallery-card':
                this._host.closeGalleryCard();
                return true;
            // `[WXG-T-1190 · TODO-MT-04]` 每日入口：开弹窗前强制刷新投影并同步当日键给 play。
            case 'open-daily':
                this._host.refreshDaily(true);
                this._phase.openModal('daily');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                return true;
            case 'daily-start':
                return this._host.startDaily();
            // 先关每日弹窗再开今日好友榜（spec §6 Scenario 6：防遮挡；榜画在菜单底页容器）。
            case 'daily-open-rank':
                this._phase.close();
                this._host.emitOverlay(false);
                this.play.openRank('daily', this._host.dailyDateKey);
                return true;
            case 'close-daily':
            case 'dismiss-daily':
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            // `[WXG-T-1265]` 公告入口：隐藏态（开关关 / 空表）点击完全无响应（spec §3.4 门控）。
            case 'open-announcements':
                if (!this._host.announcementsVisible) return false;
                this._phase.openModal('announcements');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                return true;
            case 'close-announcements':
            case 'dismiss-announcements':
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            // `[WXG-T-1265]` 通用提示弹窗关闭（reject 落库失败后的「知道了」/ ✕ / 牌外）。
            case 'close-notice-alert':
            case 'dismiss-notice-alert':
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            // `[WXG-T-1265]` 设置弹窗「玩家昵称」行：拉起宿主输入，未注入 ⇒ 无操作不抛错。
            case 'edit-nickname':
                void this._host.promptNickname();
                return true;
            case 'open-levels':
                // menu-architecture §1.3 第五轮：主菜单走马灯卡 = 菜单唯一选关入口（点卡 → 开 `levels` overlay）。
                return this._host.openLevelsFromMenu();
            // `[WXG-T-280]` 橱窗 ◀▶：只在锚定档热区表里存在 ⇒ 静态档零影响；语义 = 已通序翻页（集合归本 shell）。
            case 'carousel-prev':
                this._host.nudgeMenu(-1);
                return true;
            case 'carousel-next':
                this._host.nudgeMenu(1);
                return true;
            case 'pick-level':
                return this.pickLevelSlot(btn.slot);
            case 'demo-detail':
            case 'start-detail': {
                const levelIdx = this._viewData.detailLevelIndex;
                if (levelIdx < 0 || levelIdx + 1 > this._proj.unlockedFrontier(this._phase.levelsArc)) return false;
                if (action === 'demo-detail' || this._host.levelsPurpose === 'demo') {
                    if (!this._host.enterBotDemo(levelIdx)) return false;
                    this._host.clearDetailLevel();
                    return true;
                }
                if (!this._host.debugInfiniteStamina && this.meta && this._host.shouldChargeStartStamina(levelIdx)) {
                    this._host.tryApprenticeTeaBreak(levelIdx);
                    if (this.meta.stamina < STAMINA_START_COST) {
                        this._phase.openModal('stamina-empty');
                        this._host.emitOverlay(true);
                        this._host.beginMenuEnter();
                        return true;
                    }
                }
                this._host.clearDetailLevel();
                this._host.startLevel(levelIdx);
                return true;
            }
            case 'studio-import':
                this._host.importFromStudio();
                return true;
            case 'open-signin':
                // `[WXG-T-1335 · P3-C4]` 重开签到复位日历页签 + 强刷备料单投影（当日进度即时可见）。
                this._host.signinTab = 'calendar';
                this._host.markProgressiveDirty();
                this._host.refreshProgressive();
                this._host.refreshDailyPrep();
                this._phase.openModal('signin');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                return true;
            case 'open-settings':
                // `[WXG-T-935]` 每次打开回到顶部（重开不闪上次滚位）。
                this._host.settingsScroll = 0;
                this._host.settingsPressInView = false;
                this._host.settingsDragging = false;
                this._phase.openModal('settings');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                return true;
            // `[WXG-T-363]` 装扮馆入口（设置弹窗行5 左格，钮面与原换肤循环钮同串）。
            case 'open-skins':
                this._skinsReturnToDetail = false; this._host.skinsTab = 'bead-style'; this._host.skinsPage = 0;
                clearPowerupSwapPending(this._host, this._viewData);
                this._viewData.skinsTab = 'bead-style'; this._viewData.skinsPage = 0;
                this._phase.openModal('skins'); this._host.emitOverlay(true); this._host.beginMenuEnter();
                return true;
            case 'skins-tab-bead':
            case 'skins-tab-mat':
            case 'skins-tab-vfx':
            case 'skins-tab-powerup': {
                if (action === 'skins-tab-powerup' && !this._host.powerupUpgradeEnabled) return false;
                const tab: SkinsTabKind = action === 'skins-tab-powerup'
                    ? 'powerup-upgrade'
                    : action === 'skins-tab-vfx'
                        ? 'vfx-tray'
                        : action === 'skins-tab-mat' ? 'table-mat' : 'bead-style';
                this._host.skinsTab = tab;
                this._host.skinsPage = 0;
                clearPowerupSwapPending(this._host, this._viewData);
                this._viewData.skinsTab = tab;
                this._viewData.skinsPage = 0;
                return true;
            }
            case 'skins-page-prev':
            case 'skins-page-next': {
                const total = skinsTotalPages(this._host.skinsTab);
                const next = this._host.skinsPage + (action === 'skins-page-next' ? 1 : -1);
                this._host.skinsPage = next < 0 ? 0 : next > total - 1 ? total - 1 : next;
                this._viewData.skinsPage = this._host.skinsPage;
                return true;
            }
            // `[WXG-T-432]` 主菜单好友榜：榜页唯一总榜 `settle-total`（ADR-0035 §3.2 Q1=B）。
            case 'open-rank':
                // [T-Fix-03] 先同步当日键（首帧前/跨午夜直点榜再切 `tab-daily` ⇒ ⛔ 空或旧 key）。
                this._host.refreshDaily(false);
                this.play.openRank('settle-total', '');
                return true;
            case 'skin-powerup-buy': {
                const slot = btn.slot ?? -1;
                const m = this.meta;
                const type = ALL_POWERUP_TYPES[slot];
                if (!this._host.powerupUpgradeEnabled || !m || !type) return false;
                const res = m.buyPowerupToInventory(type);
                if (!res.ok) {
                    this._playSfx(AUDIO_CLIP_DENIED);
                    const msg = res.reason === 'type_cap' ? '该道具库存已满（3/3）'
                        : res.reason === 'total_cap' ? '背包总库存已满（8/8）'
                        : `豆子不足，还差 ${res.price - res.coins} 豆`;
                    this._host.showShellToast(msg, 2000, 'warning');
                    return false;
                }
                this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                this._host.showShellToast(`已购入「${ALL_POWERUP_LABELS[type]}」×1（库存 ${res.inventory[type]}/3）`, 2000, 'success');
                return true;
            }
            case 'skin-powerup-upgrade': {
                const slot = btn.slot ?? -1;
                const m = this.meta;
                const type = ALL_POWERUP_TYPES[slot];
                if (!this._host.powerupUpgradeEnabled || !m || !type) return false;
                if (m.powerupLevel(type) >= POWERUP_MAX_LEVEL) {
                    this._playSfx(AUDIO_CLIP_DENIED);
                    this._host.showShellToast('已升至满阶', 1800, 'info');
                    return true;
                }
                this._viewData.skinConfirmIndex = slot;
                this._viewData.powerupConfirmType = type;
                this._viewData.skinConfirmMode = 'upgrade-powerup';
                this._phase.openModal('skin-confirm');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                return true;
            }
            case 'detail-open-powerups':
                return openPowerupsFromDetail(this._host, this._viewData, (clip) => this._playSfx(clip)) && (this._skinsReturnToDetail = true);
            case 'skin-powerup-equip':
            case 'skin-powerup-slot':
                return handlePowerupLoadoutAction(action, btn, this._host, this._viewData, (clip) => this._playSfx(clip)) ?? false;
            // `[WXG-T-363 · ux v1.59]` 装扮馆点卡：已穿戴恒等零操作；否则弹出二次确认对话框。
            case 'skin-tap': {
                const slot = btn.slot ?? -1;
                const m = this.meta;
                if (this._host.skinsTab === 'vfx-tray') {
                    // `[WXG-T-1357]` 光效托盘页签：已穿戴零弹窗，否则弹 `'equip'` / `'buy-vfx'`。
                    const theme = registeredVfxThemes()[slot];
                    if (!theme) return false;
                    if (theme.id === this.play.vfxThemeId) return true;
                    const ownedVfx = !m || m.ownsVfxTheme(theme.id);
                    if (!ownedVfx && VFX_THEME_PRICES_COINS[theme.id] === undefined) return false;
                    this._viewData.skinConfirmIndex = slot;
                    this._viewData.skinConfirmMode = ownedVfx ? 'equip' : 'buy-vfx';
                    this._phase.openModal('skin-confirm');
                    this._host.emitOverlay(true);
                    this._host.beginMenuEnter();
                    return true;
                }
                if (this._host.skinsTab === 'table-mat') {
                    // `[WXG-T-1331]` 台面垫页签：注册序下标读 `registeredSkins()`；否则弹 `'equip'` / `'buy-mat'`。
                    const skin = registeredSkins()[slot];
                    if (!skin) return false;
                    if (skin.id === this.play.skinId) return true;
                    const ownedMat = !m || m.ownsSkin(skin.id);
                    if (!ownedMat && SKIN_PRICES_COINS[skin.id] === undefined) return false;
                    this._viewData.skinConfirmIndex = slot;
                    this._viewData.skinConfirmMode = ownedMat ? 'equip' : 'buy-mat';
                    this._phase.openModal('skin-confirm');
                    this._host.emitOverlay(true);
                    this._host.beginMenuEnter();
                    return true;
                }
                const styleId = skinHallStyleIds()[slot];
                if (!styleId) return false;
                if (styleId === this.play.beadStyle) return true;
                const owned = !m || m.ownsBeadStyle(styleId);
                if (!owned && BEAD_STYLE_PRICES_COINS[styleId] === undefined) return false;
                this._viewData.skinConfirmIndex = slot;
                this._viewData.skinConfirmMode = owned ? 'equip' : 'buy';
                this._phase.openModal('skin-confirm');
                this._host.emitOverlay(true);
                this._host.beginMenuEnter();
                // `[WXG-T-1191]` buy 态且试用可用（含广告位守卫）⇒ 发 1 次试用曝光。
                if (
                    !owned && m && this._services && m.canWatchMaterialTrialAd
                    && this.play.trialBeadStyle !== styleId
                    && this._host.materialTrialAdUsable(this._services)
                ) {
                    emitIaaFunnel(this._services.events, 'offer', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
                }
                return true;
            }
            case 'skin-confirm-ok': {
                if (this._host.skinsTab === 'powerup-upgrade') {
                    const type = this._viewData.powerupConfirmType;
                    if (!type) {
                        this._host.clearSkinConfirm();
                        this._phase.close();
                        this._host.emitOverlay(false);
                        return false;
                    }
                    const m = this.meta;
                    if (!m || m.powerupLevel(type) >= POWERUP_MAX_LEVEL) return false;
                    const res = m.upgradePowerup(type);
                    if (!res.ok) {
                        this._playSfx(AUDIO_CLIP_DENIED);
                        this._host.showShellToast(`豆子不足，还差 ${res.cost - res.coins} 豆`, 2000, 'warning');
                        return false;
                    }
                    this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                    this.play.setPowerupLevels(m.powerupLevels);
                    this._host.clearSkinConfirm();
                    this._phase.close();
                    this._host.emitOverlay(false);
                    this._host.showShellToast(`已升至 Lv${m.powerupLevel(type)}`, 2000, 'success');
                    return true;
                }
                if (this._host.skinsTab === 'vfx-tray') {
                    // `[WXG-T-1357 / WXG-T-1447]` 光效确认：失败留弹窗+Toast+拒绝音；成功/穿戴播音效并弹 Toast。
                    const theme = registeredVfxThemes()[this._viewData.skinConfirmIndex ?? -1];
                    const mode = this._viewData.skinConfirmMode;
                    if (!theme) {
                        this._host.clearSkinConfirm();
                        this._phase.close();
                        this._host.emitOverlay(false);
                        return false;
                    }
                    const m = this.meta;
                    const useTicket = m ? m.stampDiscountTickets > 0 : false;
                    const wasOwnedVfx = m ? m.ownsVfxTheme(theme.id) : false;
                    if (mode === 'buy-vfx' && m && !wasOwnedVfx && !m.buyVfxTheme(theme.id, useTicket)) {
                        const short = Math.max(0, discountedCosmeticPrice(VFX_THEME_PRICES_COINS[theme.id] ?? 0, useTicket) - m.coins);
                        this._playSfx(AUDIO_CLIP_DENIED);
                        this._host.showShellToast(short > 0 ? `豆子不足，还差 ${short} 豆` : '暂无法购买', 2000, 'warning');
                        return false;
                    }
                    const newlyBoughtVfx = mode === 'buy-vfx' && !wasOwnedVfx;
                    this._playSfx(newlyBoughtVfx ? AUDIO_CLIP_REWARD_CLAIM : AUDIO_CLIP_UI_TAP);
                    this.play.wearVfxTheme(theme.id);
                    this._host.clearSkinConfirm(); this._phase.close(); this._host.emitOverlay(false);
                    this._host.showShellToast(newlyBoughtVfx ? `已解锁并穿戴：${theme.label}` : `已切换：${theme.label}`, newlyBoughtVfx ? 2000 : 1600, newlyBoughtVfx ? 'success' : 'info');
                    this._host.markProgressiveDirty(); this._host.evaluateAndUnlockStamps();
                    return true;
                }
                if (this._host.skinsTab === 'table-mat') {
                    // `[WXG-T-1331 / WXG-T-1446]` 台面垫确认：余额不足弹警告 Toast + 拒绝音；成功/穿戴播音效 + 提示生效范围。
                    const skin = registeredSkins()[this._viewData.skinConfirmIndex ?? -1];
                    const mode = this._viewData.skinConfirmMode;
                    if (!skin) {
                        this._host.clearSkinConfirm();
                        this._phase.close();
                        this._host.emitOverlay(false);
                        return false;
                    }
                    const m = this.meta;
                    const useTicket = m ? m.stampDiscountTickets > 0 : false;
                    const wasOwnedMat = m ? m.ownsSkin(skin.id) : false;
                    if (mode === 'buy-mat' && m && !wasOwnedMat && !m.buySkin(skin.id, useTicket)) {
                        const rawPrice = SKIN_PRICES_COINS[skin.id] ?? 0;
                        const need = discountedCosmeticPrice(rawPrice, useTicket);
                        const short = Math.max(0, need - m.coins);
                        this._playSfx(AUDIO_CLIP_DENIED);
                        this._host.showShellToast(short > 0 ? `豆子不足，还差 ${short} 豆` : '暂无法购买', 2000, 'warning');
                        return false;
                    }
                    const newlyBoughtMat = mode === 'buy-mat' && !wasOwnedMat;
                    if (newlyBoughtMat) this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                    else this._playSfx(AUDIO_CLIP_UI_TAP);
                    this.play.wearSkin(skin.id);
                    this._host.clearSkinConfirm();
                    this._phase.close();
                    this._host.emitOverlay(false);
                    this._host.showShellToast(
                        newlyBoughtMat
                            ? `已解锁并换上「${skin.label}」（对局与海报生效）`
                            : `已换上台面垫「${skin.label}」（对局与海报生效）`,
                        2200,
                        'success',
                    );
                    // `[WXG-T-1335 · P3-C4]` 购买/穿戴后印章事实可能变化（`ownedMatCount`）⇒ 评估。
                    this._host.markProgressiveDirty();
                    this._host.evaluateAndUnlockStamps();
                    return true;
                }
                const styleId = skinHallStyleIds()[this._viewData.skinConfirmIndex ?? -1];
                const mode = this._viewData.skinConfirmMode;
                if (!styleId) {
                    this._host.clearSkinConfirm();
                    this._phase.close();
                    this._host.emitOverlay(false);
                    return false;
                }
                const m = this.meta;
                const useTicket = m ? m.stampDiscountTickets > 0 : false;
                const wasOwnedStyle = m ? m.ownsBeadStyle(styleId) : false;
                if (mode === 'buy' && m && !wasOwnedStyle && !m.buyBeadStyle(styleId, useTicket)) {
                    const rawPrice = BEAD_STYLE_PRICES_COINS[styleId] ?? 0;
                    const need = discountedCosmeticPrice(rawPrice, useTicket);
                    const short = Math.max(0, need - m.coins);
                    this._playSfx(AUDIO_CLIP_DENIED);
                    this._host.showShellToast(short > 0 ? `豆子不足，还差 ${short} 豆` : '暂无法购买', 2000, 'warning');
                    return false;
                }
                if (mode === 'buy' && !wasOwnedStyle) this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                this.play.wearBeadStyle(styleId);
                this._host.clearSkinConfirm();
                this._phase.close();
                this._host.emitOverlay(false);
                // `[WXG-T-1335 · P3-C4]` 购买新珠面后 `ownedBeadStyleCount` 事实变化 ⇒ 印章评估。
                this._host.markProgressiveDirty();
                this._host.evaluateAndUnlockStamps();
                return true;
            }
            // `[WXG-T-1191 · TODO-MT-05]` 装扮馆「试用1局」（spec §3.4.2 壳腿）：激励看完 → 扣日额 → 体验态 → 收弹窗。
            case 'skin-confirm-trial': {
                const services = this._services;
                const m = this.meta;
                const styleId = skinHallStyleIds()[this._viewData.skinConfirmIndex ?? -1];
                if (!services || !m || !styleId || this._host.materialTrialPending) return false;
                if (this._viewData.skinConfirmMode !== 'buy') return false;
                if (!isRegisteredStyleId(styleId) || m.ownsBeadStyle(styleId)) return false;
                if (!m.canWatchMaterialTrialAd || this.play.trialBeadStyle === styleId) return false;
                // [WXG-T-1191 · T-Fix-04] 能力守卫收拢 `_materialTrialAdUsable`（与 skin-tap 曝光同口径）。
                if (!this._host.materialTrialAdUsable(services)) return false;
                this._host.materialTrialPending = true;
                this._host.materialTrialStyleId = styleId; // [WXG-T-1191 · T-Fix-02] 广播腿共用收口 ⇒ id 落字段不只活闭包
                emitIaaFunnel(services.events, 'click', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
                requestRewardedAd(services, BEADS_AD_PLACEMENTS.materialTrial, {
                    onRewarded: () => this._host.finishMaterialTrialRewarded(),
                    onDismissed: () => this._host.finishMaterialTrialDismissed(),
                    onError: () => this._host.finishMaterialTrialError(),
                });
                return true;
            }
            case 'stamina-refill-ok':
                this._host.requestStaminaRefill();
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            case 'stamina-refill-cancel':
            case 'close-stamina-empty':
            case 'dismiss-stamina-empty':
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            case 'skin-confirm-cancel':
            case 'close-skin-confirm':
            case 'dismiss-skin-confirm':
                this._host.clearSkinConfirm();
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            case 'close-detail':
            case 'dismiss-detail':
            case 'close-levels':
            case 'dismiss-levels':
            case 'close-settings':
            case 'dismiss-settings':
            case 'close-skins': case 'dismiss-skins': {
                const backToDetail = this._skinsReturnToDetail;
                this._skinsReturnToDetail = false;
                return closeSkinsOverlay(backToDetail, this._host, this._viewData);
            }
            // `[WXG-T-1220]` 签到右上 ✕ / 牌外四边带 ⇒ 与既有组同语义（同步出栈，`_emitOverlay(false)` 收口时钟）。
            case 'close-signin':
            case 'dismiss-signin':
            case 'back':
                // `[WXG-T-1220]` 仅选关页播 150ms Q 弹弹出（弹出期间 overlay 仍归页，终点才置 `none`）。
                if (this._phase.overlay === 'levels') {
                    this._host.beginLevelsExit();
                } else {
                    this._skinsReturnToDetail = false;
                    this._host.clearDetailLevel();
                    this._host.clearSkinConfirm();
                    clearPowerupSwapPending(this._host, this._viewData);
                    this._phase.close();
                    this._host.emitOverlay(false);
                }
                return true;
            case 'claim':
                this.meta?.claimSignin();
                this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                // `[WXG-T-1335 · P3-C4]` 签到领取改变 `signinClaims` 事实 ⇒ 印章评估（spec §3.6）。
                this._host.markProgressiveDirty();
                this._host.evaluateAndUnlockStamps();
                return true;
            // `[WXG-T-1335 · P3-C4]` 签到双页签：纯 UI 瞬态零写档；切入备料单页签时重算投影。
            case 'signin-tab-calendar':
            case 'signin-tab-prep': {
                const tab: SigninModalTab = action === 'signin-tab-prep' ? 'daily-prep' : 'calendar';
                // `[WXG-T-1360 · spec §2.3-4]` 渐进开启且备料单未解锁 ⇒ 忽略切页（单页日历）。
                if (tab === 'daily-prep' && this._host.progressiveUnlock && this._host.unlockFlags?.dailyPrepTabVisible !== true) {
                    return false;
                }
                this._host.signinTab = tab;
                if (tab === 'daily-prep') this._host.refreshDailyPrep();
                return true;
            }
            case 'daily-prep-claim': {
                const slot = btn.slot ?? -1;
                if (slot < 0 || (this.meta?.claimDailyPrepTask(slot) ?? 0) === 0) return false;
                this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                this._host.refreshDailyPrep();
                this._host.markProgressiveDirty();
                this._host.evaluateAndUnlockStamps();
                return true;
            }
            case 'daily-prep-chest': {
                if ((this.meta?.claimDailyPrepWeeklyChest() ?? 0) === 0) return false;
                this._playSfx(AUDIO_CLIP_REWARD_CLAIM);
                const g = this.meta?.lastWeeklyChestPowerupGrant?.outcome;
                const msg = !g || g.blockedByBudget ? '周宝箱已领 +100 豆'
                    : g.convertedCoins > 0 ? `周宝箱 +100 豆（道具已满折+${g.convertedCoins}豆）`
                    : '周宝箱 +100 豆，附赠抖豆筛 ×1';
                this._host.showShellToast(msg, 2200, 'success');
                this._host.refreshDailyPrep();
                this._host.markProgressiveDirty();
                this._host.evaluateAndUnlockStamps();
                return true;
            }
            // `[WXG-T-1335 · P3-C4]` 看广告换任务（日限 1 次）：守卫收拢 `_requestPrepSwap`。
            case 'daily-prep-swap':
                this._host.requestPrepSwap(btn.slot ?? -1);
                return true;
            // `[WXG-T-1335 · P3-C4]` 展厅双页签 + 印章册翻页（Q1=甲，spec §3.6）。
            case 'gallery-tab-wall':
                this._host.galleryTab = 'wall';
                this._host.showL09Bubble = false;
                return true;
            case 'gallery-tab-stamps':
                this._host.galleryTab = 'stamps';
                this._host.stampsPage = 0;
                // 先固定本轮 `isNew` 投影再清持久未读态（⛔ 红点本轮闪退）。
                this._host.refreshStamps();
                const hasUnreadStamp = this._host.stampsCache?.hasUnread === true;
                this.meta?.markStampsRead();
                // `[WXG-T-1360 · spec §2.6-9]` L09 首次开启手艺印章页签 ⇒ 一次性过渡泡（阅后置位）。
                if (this._host.progressiveUnlock && this.meta && this._host.unlockFlags?.stampsUnlocked === true) {
                    const mask = this.meta.seenNoticeMask;
                    if ((mask & this._host.l09TransitionNoticeBit) === 0) {
                        this._host.showL09Bubble = true;
                        this.meta.setSeenNoticeMask(mask | this._host.l09TransitionNoticeBit);
                    }
                }
                if (hasUnreadStamp || this._host.showL09Bubble) this._playSfx(AUDIO_CLIP_STAMP_SEAL);
                return true;
            case 'stamps-page-prev':
            case 'stamps-page-next': {
                // 页数公式与 `view/gallery-view.ts::stampsTotalPages` 同源内联（L6：壳层不引 view 常量）。
                const total = Math.max(1, Math.ceil((this._host.stampsCache?.totalCount ?? 16) / 8));
                const next = this._host.stampsPage + (action === 'stamps-page-next' ? 1 : -1);
                this._host.stampsPage = next < 0 ? 0 : next > total - 1 ? total - 1 : next;
                return true;
            }
            // `[WXG-T-1335 · P3-C4]` 主菜单摸猫（spec §3.6）：领豆→FSM 反馈→备料单 `pet_cat`→印章。
            case 'cat-pet': {
                const m = this.meta;
                const ctrl = this._host.catCtrl;
                if (!m || !ctrl) return false;
                const rewarded = m.claimCatPetReward();
                this._playSfx(AUDIO_CLIP_CAT_CHIRP);
                ctrl.onPet(rewarded);
                m.recordDailyPrepEvent('pet_cat', 1);
                this._host.refreshDailyPrep();
                this._host.markProgressiveDirty();
                this._host.evaluateAndUnlockStamps();
                if (rewarded > 0) this._host.showShellToast(`摸了摸咪豆，获得 +${rewarded} 豆`, 2000, 'success');
                return true;
            }
            // `[WXG-T-1335 · P3-C4]` 设置页咪豆双套循环切换（Q2=甲）。
            case 'cycle-cat-style': {
                const m = this.meta;
                if (!m) return false;
                m.setCatStyleSet(m.catStyleSet === 'style5' ? 'style2' : 'style5');
                return true;
            }
            case 'resume-ok':
                this.play.restoreCrashSnapshot(true);
                this._host.zenReturnToGallery = false;
                this._phase.resetTo('play');
                this._host.cancelPageFx();
                this._host.emitOverlay(false);
                return true;
            case 'resume-cancel':
                this.play.discardCrashSnapshot();
                this._phase.close();
                this._host.emitOverlay(false);
                return true;
            default: if (applyResetConfirmAction(this._host, action)) return true;
                // toggle-* 与设置页选项动作同串值 ⇒ 复用 play 设置 setter；行4 循环钮同走本分支。
                this._host.forwardSettingsAction(action);
                return true;
        }
    }
}
