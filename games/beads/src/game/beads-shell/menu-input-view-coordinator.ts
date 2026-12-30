/**
 * MenuInputViewCoordinator — 菜单输入与视图数据域（Wave C4-R2b 剥离自 beads-shell.ts `#region menu-input-view`）。
 * 纯逻辑、引擎无关；宿主经 {@link MenuInputViewCoordinatorHost} 单向注入 play / meta / 路由 / 走马灯
 * 与跨域回调；本模块⛔不引宿主或同级协调器（保 `cycles = 0`、零 `R-1-child-to-host`、零同级互引）。
 * pure-refactor：零行为变化 / 零视觉变化 / 零存档变更。
 */
import type { GameServices, ModalLifecycle } from '@wxgame/framework';
import { ARC_OPEN_MAX, ARCS } from '../../config/arcs.js';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../config/ad-placements.js';
import { TAP_SLOP_CSS } from '../../config/tuning/menu-clear.js';
import { SHOP_CAT_DEFAULT_STYLE_SET, type ShopCatStyleSet } from '../../config/tuning/menu-shop-cat.js';

import type { BeadsLevelRaw } from '../../config/data-contract.js';
import { galleryStyleScrollLimit, galleryStyleViewport, inBox, settingsScrollLimit, settingsViewport } from '../../ui/meta-binding.js';
import type { MainMenuPresenter } from '../../ui/main-menu-presenter.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { MenuProjection } from '../beads-game/menu-projection.js';
import type { BeadsGame } from '../beads-game.js';
import type { MetaState, ShopCatController } from '../meta-state.js';
import type { MetaButton, MetaViewData } from '../../view/meta-types.js';
import type { GalleryRightTab, ProgressiveUnlockState } from '../../systems/progressive-unlock.js';
import type { DailyPrepViewData, GalleryModalTab, SigninModalTab, SkinsTabKind, StampsViewData } from '../../view/meta-types.js';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import type { AnnouncementEntry } from '../../config/announcements.js';
import type { RankPanelAction } from '../../systems/rank-panel.js';

type MutableMetaViewData = { -readonly [K in keyof MetaViewData]: MetaViewData[K] };
type CatProjArg = { canPetRewardToday: boolean; accessoryId: string | null; styleSet: ShopCatStyleSet };

/** 最小单向宿主接口（`BeadsShell` 结构实现）：只读注入 + 写口 + 跨域回调，⛔ 不反向依赖宿主类型。 */
export interface MenuInputViewCoordinatorHost {
    readonly play: BeadsGame; readonly meta: MetaState | undefined;
    readonly services: GameServices | undefined; readonly phase: PhaseRouteBinder;
    readonly proj: MenuProjection; readonly menu: MainMenuPresenter;
    readonly viewData: MutableMetaViewData; readonly clock: () => number;
    readonly debugAllowed: boolean; readonly progressiveUnlock: boolean;
    readonly announcementsVisible: boolean; readonly studio: unknown;
    readonly menuModal: ModalLifecycle; readonly unlockFlags: ProgressiveUnlockState | undefined;
    readonly unlockDirty: boolean; readonly noticeActive: MetaViewData['activeMetaNotice'];
    readonly galleryRightTab: GalleryRightTab; readonly apprenticeStudy: MetaViewData['apprenticeStudy'];
    readonly apprenticeSummaryBadge: string; readonly showL09Bubble: boolean;
    readonly signinTab: SigninModalTab; readonly galleryTab: GalleryModalTab; readonly stampsPage: number;
    readonly skinsTab: SkinsTabKind; readonly skinsPage: number; readonly powerupUpgradeEnabled: boolean;
    readonly hourglassSlotEnabled: boolean;
    readonly powerupSwapPendingSlot: 0 | 1 | 2 | null;
    readonly powerupSwapPendingType: AllPowerupType | null;
    readonly dailyPrepCache: DailyPrepViewData | null; readonly stampsCache: StampsViewData | null;
    readonly cachedVisibleAnnouncements: readonly AnnouncementEntry[];
    readonly catCtrl: ShopCatController | null; readonly catProjArg: CatProjArg; readonly catTimeSec: number;
    refreshDaily(force: boolean): void; refreshProgressive(): void; dismissMetaNotice(): void;
    beginMenuEnter(): void; hitMetaGated(x: number, y: number): MetaButton | null;
    applyMetaAction(btn: MetaButton): boolean;
}

export class MenuInputViewCoordinator {
    private readonly _host: MenuInputViewCoordinatorHost;
    /**
     * **抬起提交门**（WXG-T-295 · `input-control §2.1`）：菜单 / overlay 上的按钮按下**只登记**
     * 命中的缓存钮，抬起帧重测热区、**id + slot 同者**才派发。`null` = 无登记。
     */
    private _menuPress: MetaButton | null = null;
    /** `[WXG-T-432]` 好友榜面板的按下登记（抬起同点才派发，口径同 `_menuPress`）。 */
    private _rankPress: RankPanelAction | null = null;
    /** Scratch pointer for screen→design (never retained)。 */
    private readonly _pointer = { x: 0, y: 0 };
    /** `[WXG-T-935]` 设置弹窗中间可视窗的已滚量（设计 px）；打开设置时归零。 */
    private _settingsScroll = 0;
    /** 设置内容拖拽起点（按下帧记录；`pressInView` = 起点在可视窗内，否则不接管手势）。 */
    private _settingsPressInView = false;
    private _settingsDragging = false;
    private _settingsDragStartY = 0;
    private _settingsDragStartScroll = 0;
    /** `[WXG-T-1446]` 纪念卡单行材质胶囊横向拖拽滚动状态。 */
    private _galleryStyleScrollX = 0;
    private _galleryStylePressInView = false;
    private _galleryStyleDragging = false;
    private _galleryStyleDragStartX = 0;
    private _galleryStyleDragStartScroll = 0;
    /** `[WXG-T-1343]` 选关弹窗用途：`'play'` = 选关进玩法；`'demo'` = 看演示选关。 */
    private _levelsPurpose: 'play' | 'demo' = 'play';
    /** `[WXG-T-445]` Debug 触点探针：最近一次**按下帧**的判定点与命中的钮 id（仅 Debug 开时外发）。 */
    private _tapTrace: { x: number; y: number; label: string } | undefined;

    constructor(host: MenuInputViewCoordinatorHost) { this._host = host; }

    /** 设置可视窗滚动量（绘制与命中同读；壳层 `metaActions` host 读写口）。 */
    get settingsScroll(): number { return this._settingsScroll; }
    set settingsScroll(v: number) { this._settingsScroll = v; }
    get settingsPressInView(): boolean { return this._settingsPressInView; }
    set settingsPressInView(v: boolean) { this._settingsPressInView = v; }
    get settingsDragging(): boolean { return this._settingsDragging; }
    set settingsDragging(v: boolean) { this._settingsDragging = v; }
    get levelsPurpose(): 'play' | 'demo' { return this._levelsPurpose; }
    set levelsPurpose(v: 'play' | 'demo') { this._levelsPurpose = v; }
    /** 菜单按压登记清空（进玩法腿防 phantom tap）。 */
    clearMenuPress(): void { this._menuPress = null; }

    /** `[WXG-T-920]` 试玩全开门（调试许可 ∧ debugPlaytest；`MenuProjection.isDebugUnlockAll` 消费）。 */
    get debugUnlockAll(): boolean {
        return this._host.debugAllowed && this._host.play.debugPlaytest;
    }

    get debugInfiniteStamina(): boolean {
        return this._host.debugAllowed && this._host.play.debugPlaytest;
    }

    /** 菜单真输入通道（原 `update()` 菜单腿 `_readMenuInput` 逐行等价）。 */
    readMenuInput(): void {
        const host = this._host;
        const services = host.services;
        if (!services) return;
        const play = host.play;
        const snap = services.input.snapshot;
        services.viewport.screenToDesign(this._pointer, snap.x, snap.y);
        // `[WXG-T-1116]` 调试面板 = 恒置顶 UI：菜单真输入通道也要先判它（与 `dispatchMetaTap`
        // 同语义，命中即吞）——否则面板矩形不在 `hitTestMeta` 按钮表内 ⇒ 抬起提交门零派发。
        if (snap.justDown && play.tapDebugPanel(this._pointer.x, this._pointer.y)) return;
        // `[WXG-T-432]` 好友榜面板 = 模态：占用期菜单输入全拦，只处理面板按钮的按下/抬起同点派发。
        // `[WXG-T-442]` 占用判据 = 「接受点击 **或** 落在面板静态边界内」：板外连点放行、板内余震仍吞。
        if (
            play.rankOpen &&
            (play.rankInteractive || play.rankContains(this._pointer.x, this._pointer.y))
        ) {
            if (snap.justDown) {
                this._rankPress = play.hitRank(this._pointer.x, this._pointer.y);
                if (this._rankPress === null && play.rankInteractive && !play.rankContains(this._pointer.x, this._pointer.y)) {
                    this._rankPress = 'close';
                }
                // `[WXG-T-445]` 面板打开期同样留探针（看「点在哪 / 有没有被面板吃掉」）。
                this._tapTrace = {
                    x: this._pointer.x,
                    y: this._pointer.y,
                    label: this._rankPress ? `rank:${this._rankPress}` : 'rank:MISS',
                };
            }
            this._menuPress = null;
            host.viewData.pressed = null;
            if (!snap.isDown) {
                const press = this._rankPress;
                this._rankPress = null;
                const hit = play.hitRank(this._pointer.x, this._pointer.y);
                if (press && (hit === press || (press === 'close' && !play.rankContains(this._pointer.x, this._pointer.y)))
                ) {
                    play.tapRank(press);
                }
            }
            return;
        }
        this._rankPress = null;
        // `[WXG-T-935]` 设置可视窗拖拽滚动：按下只登记起点，纵向位移超 tap-slop 才接管
        // （→ 取消按钮提交门）；松手结束手势、不派发按钮。
        if (host.phase.overlay === 'settings') {
            if (snap.justDown) {
                const vp = settingsViewport();
                this._settingsPressInView = inBox(vp, this._pointer.x, this._pointer.y);
                this._settingsDragStartY = this._pointer.y;
                this._settingsDragStartScroll = this._settingsScroll;
                this._settingsDragging = false;
            } else if (this._settingsPressInView && snap.isDown) {
                const scale = host.services?.viewport.fit.scale ?? 1;
                const slop = Math.round(TAP_SLOP_CSS / scale);
                const dy = this._pointer.y - this._settingsDragStartY;
                if (!this._settingsDragging && Math.abs(dy) > slop) {
                    this._settingsDragging = true;
                    this._menuPress = null;
                    host.viewData.pressed = null;
                }
                if (this._settingsDragging) {
                    const max = settingsScrollLimit(host.debugAllowed);
                    const next = this._settingsDragStartScroll + dy;
                    this._settingsScroll = next < 0 ? 0 : next > max ? max : next;
                }
            }
            if (!snap.isDown) {
                this._settingsPressInView = false;
                if (this._settingsDragging) {
                    this._settingsDragging = false;
                    this._menuPress = null;
                    host.viewData.pressed = null;
                    // `[ADR-0037]` 不吸附整行：滚动停在手指停下的位置，半露行由裁切渲染。
                    return;
                }
            }
        } else {
            this._settingsPressInView = false;
            this._settingsDragging = false;
        }
        // `[WXG-T-1446]` 纪念卡单行材质胶囊横向拖拽滚动（2.5 颗可见，支持左右滑动查看全部 8 款）。
        if (host.phase.overlay === 'gallery-card') {
            if (snap.justDown) {
                const vp = galleryStyleViewport();
                this._galleryStylePressInView = inBox(vp, this._pointer.x, this._pointer.y);
                this._galleryStyleDragStartX = this._pointer.x;
                this._galleryStyleDragStartScroll = this._galleryStyleScrollX;
                this._galleryStyleDragging = false;
            } else if (this._galleryStylePressInView && snap.isDown) {
                const scale = host.services?.viewport.fit.scale ?? 1;
                const slop = Math.round(TAP_SLOP_CSS / scale);
                const dx = this._pointer.x - this._galleryStyleDragStartX;
                if (!this._galleryStyleDragging && Math.abs(dx) > slop) {
                    this._galleryStyleDragging = true;
                    this._menuPress = null;
                    host.viewData.pressed = null;
                }
                if (this._galleryStyleDragging) {
                    const max = galleryStyleScrollLimit();
                    const next = this._galleryStyleDragStartScroll - dx;
                    this._galleryStyleScrollX = next < 0 ? 0 : next > max ? max : next;
                    (host.viewData as { galleryStyleScrollX?: number }).galleryStyleScrollX = this._galleryStyleScrollX;
                }
            }
            if (!snap.isDown) {
                this._galleryStylePressInView = false;
                if (this._galleryStyleDragging) {
                    this._galleryStyleDragging = false;
                    this._menuPress = null;
                    host.viewData.pressed = null;
                    return;
                }
            }
            (host.viewData as { galleryStyleScrollX?: number }).galleryStyleScrollX = this._galleryStyleScrollX;
        } else {
            this._galleryStylePressInView = false;
            this._galleryStyleDragging = false;
        }
        if (snap.justDown) {
            // `[WXG-T-1360 · T-Fix-02]` 生产真输入链同口径关闭回厅通知气泡并写回 seenNoticeMask。
            if (host.noticeActive !== null) host.dismissMetaNotice();
            const btn = host.hitMetaGated(this._pointer.x, this._pointer.y);
            // `[WXG-T-445]` 记下「判定到的点 + 吃这颗点的钮」，Debug 开时画成十字探针。
            this._tapTrace = { x: this._pointer.x, y: this._pointer.y, label: btn ? btn.id : 'MISS' };
            if (btn?.id === 'open-levels' && host.phase.overlay === 'none') {
                // 点在玻璃上先记下来，松手再决定是点按还是翻页。
                host.menu.press(this._pointer.x, this._pointer.y, host.clock());
            } else {
                this._menuPress = btn; // 抬起提交门：按下不派发，只登记（未命中任何钮 = null）
            }
        } else if (host.menu.glass && snap.isDown) {
            host.menu.move(this._pointer.x, this._pointer.y, host.clock());
        }
        if (!snap.isDown) {
            // 抬起帧：先结玻璃手势，再结按钮提交门（一固定步内的 down+up 不被吞，WXG-T-170）。
            if (host.menu.glass) this.releaseGlass();
            this.commitMenuPress();
            host.viewData.pressed = null;
            return;
        }
        // 拖玻璃时不点亮滑过的别的钮。
        host.viewData.pressed = host.menu.dragging
            ? null
            : host.hitMetaGated(this._pointer.x, this._pointer.y);
    }

    /**
     * 抬起提交门的抬起腿（WXG-T-295）：抬起点仍命中**同一颗钮**（id + slot）才按旧腿派发；
     * 拖出热区 / 换钮 ⇒ 静默取消（零事件、零扣心、不发 `meta:overlay`）。无论提交或取消都清登记。
     */
    private commitMenuPress(): void {
        const host = this._host;
        const press = this._menuPress;
        this._menuPress = null;
        if (!press) return;
        const hit = host.hitMetaGated(this._pointer.x, this._pointer.y);
        if (hit && hit.id === press.id && hit.slot === press.slot) {
            host.applyMetaAction(hit);
            return;
        }
        // `[WXG-T-443/450]` 抬起容差 = 屏幕尺度 `TAP_SLOP_CSS`（design = css / fit.scale）：
        // 只对**已登记的那颗钮**外扩容差再判一次；⛔ 不跨钮命中（换钮仍取消，零事件零扣心）。
        const scale = host.services?.viewport.fit.scale ?? 1;
        const slop = Math.round(TAP_SLOP_CSS / scale);
        if (inBox(press.box, this._pointer.x, this._pointer.y, slop)) host.applyMetaAction(press);
    }

    /** 松手：点按 ⇒ 进选关；拖动 ⇒ 翻页 / 回弹已在 Presenter 内启动。 */
    private releaseGlass(): void {
        if (this._host.menu.release(this._host.clock()) !== 'open') return;
        this.openLevelsFromMenu(); // EP13-S2：与 `open-levels` 两入口同源同闸
    }

    /**
     * `[WXG-T-919]` 菜单 → 选关页的**唯一闸门**（钮提交门 / 玻璃手势两入口共用）：R13 空橱窗
     * 零事件 + 章门票未达成（`arcTicketOpen === false`）拦截（改判 R14；页内格级闸门 R15 保留
     * = 第二层防御）。@returns false = 零事件（不切 overlay、不发事件、零扣心、不翻页）。
     */
    openLevelsFromMenu(purpose: 'play' | 'demo' = 'play'): boolean {
        const host = this._host;
        // EP13-S4 · R13：末页空橱窗无大关实体 ⇒ 零事件。
        if (host.menu.offset >= ARC_OPEN_MAX) return false;
        // S-4：入口闸门 = 门票成立 ∨ 推进位已越过章首（首章恒真）；⛔ 每帧算，只在此刻算。
        host.proj.refreshArcGate(host.menu.offset);
        if (!host.viewData.arcTicketOpen) {
            // `[WXG-T-1349 · spec §3.5]` 门票拦截归因埋点（零事件闸门不变 ⇒ 仍不切 overlay）。
            host.services?.events.emit('arc_gate_blocked', {
                arc: host.menu.offset,
                purpose,
                starGot: host.viewData.arcStarGot ?? 0,
                starNeed: host.viewData.arcStarNeed ?? 0,
            });
            return false;
        }
        this._levelsPurpose = purpose;
        host.phase.openLevels(host.menu.offset);
        this.emitOverlay(true);
        host.beginMenuEnter();
        return true;
    }

    /**
     * 作品墙陈列序（`[WXG-T-1193]` 缓存与重建已下沉 `MenuProjection.wallSlotsFor`）：
     * 本域只算门票重算口径页（菜单态 = 橱窗当前页，选关态 = `levelsArc`，WXG-T-490 裁定）。
     */
    wallSlotsFor(): readonly number[] {
        const host = this._host;
        return host.proj.wallSlotsFor(host.phase.levelsArc,
            host.phase.overlay === 'none' ? host.menu.offset : host.phase.levelsArc);
    }

    /** `slot → 关卡引用`（先走 {@link wallSlotsFor} 的同批重建，再取缓存引用 ⇒ 每帧零分配）。 */
    wallLevelsFor(): readonly (BeadsLevelRaw | undefined)[] {
        const host = this._host;
        return host.proj.wallLevelsFor(host.phase.levelsArc,
            host.phase.overlay === 'none' ? host.menu.offset : host.phase.levelsArc);
    }

    /** 菜单视图数据组装（原 `_metaViewData` 逐行等价；热路径零分配，只读引用赋值）。 */
    metaViewData(): MetaViewData {
        const host = this._host;
        const v = host.viewData;
        const m = host.meta;
        const play = host.play;
        // `[WXG-T-1190]` 每日投影：每帧只比一次日期键（跨日才重算选图/难度，热路径零重算）。
        host.refreshDaily(false);
        // `[WXG-T-1360]` 渐进投影仅在事件腿置脏后重算（热路径只读引用）。
        if (host.progressiveUnlock && host.unlockDirty) host.refreshProgressive();
        // `[WXG-T-1265]` 公告 / 昵称投影：只读缓存引用与快照 getter，每帧零分配（⛔ 不 slice/重算）。
        v.announcements = host.cachedVisibleAnnouncements;
        v.announcementsVisible = host.announcementsVisible;
        v.nickname = m ? m.nickname : '';
        v.stamina = m ? m.stamina : 0;
        v.staminaMax = m ? m.staminaMax : 0;
        // `[WXG-T-1268]` 空位（未配 stamina-refill）⇒ 弹窗屏蔽看视频提示与广告入口（`heartAdUsable=false`）。
        const heartAdUsable = isPlacementAdUsable(host.services, BEADS_AD_PLACEMENTS.staminaRefill);
        v.heartAdUsable = heartAdUsable;
        // §3.14 v1.99：心条只出 `cur/max`；本字段仅留作只读快照。
        v.heartAdsLeft = m && heartAdUsable ? m.heartAdsLeft : 0;
        v.staminaNextRegenSec = m ? Math.ceil(m.nextHeartMs / 1000) : 0;
        // `[WXG-T-1191]` 装扮馆试用钮投影（日限余量 + 现役试用珠面 ⇒ 禁用态判据，§3.4.2）。
        v.materialTrialAdsLeft = m ? m.materialTrialAdsLeft : 0;
        v.trialBeadStyle = play.trialBeadStyle;
        v.coins = m ? m.coins : 0;
        v.overlay = host.phase.overlay;
        // `[WXG-T-935]` 设置可视窗滚动量（绘制与命中同读本字段）。
        v.settingsScroll = this._settingsScroll;
        // `[WXG-T-1331]` 装扮馆双页签 / 页码（纯 UI 瞬态只读投影）。
        v.skinsTab = host.skinsTab;
        v.skinsPage = host.skinsPage;
        // `[WXG-T-1362]` 道具升级兼容门只读投影（门关恒 false；等级直读 meta 预分配引用）。
        v.powerupUpgradeEnabled = host.powerupUpgradeEnabled;
        v.powerupLevels = host.powerupUpgradeEnabled && m ? m.powerupLevels : undefined;
        v.powerupInventory = host.powerupUpgradeEnabled && m ? m.powerupInventory : undefined;
        v.activePowerupSlots = host.hourglassSlotEnabled && m ? m.activePowerupSlots : undefined;
        v.powerupSwapPendingSlot = host.powerupUpgradeEnabled ? host.powerupSwapPendingSlot : null;
        v.powerupSwapPendingType = host.powerupUpgradeEnabled ? host.powerupSwapPendingType : null;
        // `[WXG-T-1220]` 菜单弹窗 Q 弹相位/进度投影（测试后门绕过 `_beginMenuEnter` 直压栈
        // （`phase === 'closed'`）⇒ 回退 `'open'/1` 稳态，不画空）。
        if (host.phase.overlay === 'none') {
            v.modalState = undefined;
            v.modalProgress = undefined;
        } else if (host.menuModal.phase === 'closed') {
            v.modalState = 'open';
            v.modalProgress = 1;
        } else {
            v.modalState = host.menuModal.phase;
            v.modalProgress = host.menuModal.progress;
        }
        // `[WXG-T-340]` 选关页空带大关名（§11.4：与墙同源 = `levelsArc` 的大关 title）。
        v.chapterTitle = ARCS[host.phase.levelsArc]?.title;
        v.signinDay = m ? m.signinDay : 0;
        v.canClaim = m ? m.canClaim : false;
        v.bgmMuted = play.bgmMuted;
        v.sfxMuted = play.sfxMuted;
        v.reduceMotion = play.reduceMotion;
        v.largeText = play.largeText;
        v.vibrate = play.vibrateOn;
        if (v.debugPlaytest !== play.debugPlaytest) {
            host.proj.refreshArcGate(host.menu.offset);
            host.refreshProgressive();
        }
        v.debugInfo = play.debugInfo;
        v.debugGuides = play.debugGuides;
        v.debugPlaytest = play.debugPlaytest;
        v.debugAllowed = host.debugAllowed;
        // `[WXG-T-445]` 触点探针只在 Debug 开时外发（关 ⇒ 字段缺省 ⇒ 渲染层零指令）。
        v.tapTrace = play.debugGuides ? this._tapTrace : undefined;
        // [WXG-T-434] E4 幽灵符号开关回显（暂停面板行5 与盘面渲染共读同一 getter）。
        v.ghostSymbol = play.ghostSymbol;
        // [WXG-T-1151 DEC-2] 智能续选开关回显（设置弹窗行共读同一 getter）。
        v.smartAutoSelect = play.smartAutoSelect;
        // EP11-S5 行4 两钮回显 + EP12-S8 皮肤钮回显（同一 getter 单源 ⇒ 两入口恒一致）。
        v.beadStyle = play.beadStyle;
        v.beadSize = play.beadSize;
        v.skinId = play.skinId;
        v.matVariant = play.matVariant;
        // `[WXG-T-1357]` 光效托盘主题与 S12 良工 9 折券余额投影（每帧只读，零分配）。
        v.vfxThemeId = play.vfxThemeId;
        v.stampDiscountTickets = m ? m.stampDiscountTickets : 0;
        // 选关屏数据（均只读引用，零分配）。
        v.levelCount = play.levelCount;
        // `[WXG-T-912/920]` 选关高亮 = **解锁范围内第一个 0 星关**（全通回落解锁前沿）；
        // 只读星账原始引用 + 解锁位，≤关卡数整数比较、零分配（热路径）。
        const stars = play.starsByLevelRaw;
        const unlocked = Math.max(0, Math.min(host.proj.unlockedFrontier(host.phase.levelsArc), play.levelCount));
        let current = unlocked > 0 ? unlocked - 1 : 0;
        for (let i = 0; i < unlocked; i += 1) {
            if ((stars[i] ?? 0) === 0) {
                current = i;
                break;
            }
        }
        v.currentLevelIndex = current;
        v.maxUnlockedLevel = host.proj.unlockedFrontier(host.phase.levelsArc);
        v.starsByLevel = stars;
        // 陈列序映射 / 槽位引用 / 难超难角标：同一缓存批，每帧只读引用（零分配）。
        v.wallSlots = this.wallSlotsFor();
        v.wallLevels = this.wallLevelsFor();
        v.wallTierBadges = host.proj.wallTierBadges;
        // 走马灯 = **大关页**（EP13-S4，C-2 ③⑤；Q16 = 甲）：末页 `ARC_OPEN_MAX` = 空橱窗（R13）。
        const off = host.menu.offset;
        const soon = off >= ARC_OPEN_MAX;
        v.carouselComingSoon = soon;
        // `[BD-62]` 边界可见性：与 `nudge` 的 clamp 同语义（首张无上一可翻、末张无下一可翻）。
        v.carouselFirst = off <= 0;
        v.carouselLast = off >= host.menu.pages - 1;
        // `[WXG-T-490]` 起点页投影（条 4）：离开起点页 ⇒ 主钮文案走浏览态、艺术字切图让位文字腿。
        v.carouselOnStartPage = off === host.proj.startArcPage();
        v.startLevelSeq = play.currentLevel.id;
        // `[WXG-T-913]` 陈列关 = 本大关解锁内第一个 0 星关；大关全通 / 未解锁 ⇒ 回落 boss。
        // 橱窗展品 = 本大关 boss 关珠面缩略（`[2026-11-20]` 用户令：取消 boss 纹理展示）。
        const showcase = soon ? undefined : host.proj.arcShowcaseLevel(off);
        v.carouselLevel = showcase;
        v.carouselTitle = showcase !== undefined && showcase !== host.proj.arcBossLevel(off)
            ? ARCS[off]?.title
            : undefined;
        // `[WXG-T-914]` 没有在推的关（陈列回落 boss）⇒ 第二行改状态词（已通关 / 未开启）。
        v.carouselSeqLabel = soon ? undefined : host.proj.arcSeqLabel(off, 0);
        v.carouselState = soon ? undefined : host.proj.arcState(off);
        v.carouselArtLevel = soon ? undefined : host.proj.arcBossLevel(off);
        v.carouselProgress = soon ? 0 : host.proj.arcProgress(off);
        v.carouselDx = host.menu.dx;
        v.carouselT = host.menu.t;
        const sign = host.menu.peerSign();
        const pi = off + sign;
        const peerSoon = sign !== 0 && pi === ARC_OPEN_MAX;
        const peerPage = sign !== 0 && pi >= 0 && pi < ARC_OPEN_MAX ? pi : -1;
        v.carouselPeerComingSoon = peerSoon;
        v.carouselPeerSign = sign === 0 ? undefined : sign;
        if (peerPage < 0) {
            v.carouselPeer = undefined;
            v.carouselPeerTitle = undefined;
            v.carouselPeerSeqLabel = undefined;
            v.carouselPeerState = undefined;
            v.carouselPeerArtLevel = undefined;
            v.carouselPeerProgress = 0;
        } else {
            const peerShowcase = host.proj.arcShowcaseLevel(peerPage);
            v.carouselPeer = peerShowcase;
            v.carouselPeerTitle = peerShowcase !== undefined && peerShowcase !== host.proj.arcBossLevel(peerPage)
                ? ARCS[peerPage]?.title
                : undefined;
            v.carouselPeerSeqLabel = host.proj.arcSeqLabel(peerPage, 1);
            v.carouselPeerState = host.proj.arcState(peerPage);
            v.carouselPeerArtLevel = host.proj.arcBossLevel(peerPage);
            v.carouselPeerProgress = host.proj.arcProgress(peerPage);
        }
        v.studioEnabled = host.studio !== undefined;
        // `[WXG-T-432]` 好友榜面板（复用视图对象，零分配）。
        v.rank = play.rankOpen ? play.rankView() : undefined;
        // `[WXG-T-470/471/472]` 批 1 派生投影：遍历 starsByLevel（只读引用，零分配），热路径零分配纪律。
        let ts = 0;
        let cc = 0;
        for (let i = 0; i < v.starsByLevel.length; i++) {
            const s = v.starsByLevel[i] ?? 0;
            ts += s;
            if (s > 0) cc++;
        }
        v.totalStars = ts;
        v.clearedCount = cc;
        // `[WXG-T-1335 · P3-C4]` 咪豆每帧就地投影（复用写槽零分配；⛔ 无控制器 ⇒ 字段缺省）。
        const catCtrl = host.catCtrl;
        if (catCtrl) {
            const arg = host.catProjArg;
            arg.canPetRewardToday = m ? m.canPetCatRewardToday : true;
            arg.accessoryId = m?.catAccessoryId ?? null;
            arg.styleSet = m?.catStyleSet ?? SHOP_CAT_DEFAULT_STYLE_SET;
            v.shopCat = catCtrl.project(arg);
            v.shopCatTimeSec = host.catTimeSec;
            v.catStyleSet = arg.styleSet;
        } else {
            v.shopCat = undefined;
            v.catStyleSet = undefined;
        }
        // `[WXG-T-1360 · spec §2.3-4]` 渐进开启且备料单未解锁 ⇒ 保持 undefined（单页日历兼容门）。
        const showPrep = !host.progressiveUnlock || host.unlockFlags?.dailyPrepTabVisible === true;
        v.signinTab = showPrep ? host.signinTab : undefined;
        v.dailyPrep = showPrep ? (host.dailyPrepCache ?? undefined) : undefined;
        v.galleryTab = host.galleryTab;
        v.stamps = host.stampsCache ?? undefined;
        v.stampsPage = host.stampsPage;
        // `[WXG-T-1360 · spec §2.3]` 渐进 UI 只读投影（缺省 / 关闭 ⇒ 逐指令保持旧版）。
        v.progressiveUnlock = host.progressiveUnlock;
        v.unlockFlags = host.progressiveUnlock ? host.unlockFlags : undefined;
        v.activeMetaNotice = host.progressiveUnlock ? host.noticeActive : null;
        v.galleryRightTab = host.progressiveUnlock ? host.galleryRightTab : 'stamps';
        v.apprenticeStudy = host.progressiveUnlock ? host.apprenticeStudy : null;
        v.showL09StampsTransitionBubble = host.progressiveUnlock
            && host.showL09Bubble
            && host.galleryTab === 'stamps';
        v.apprenticeSummaryBadge = host.progressiveUnlock ? host.apprenticeSummaryBadge : '';
        return v;
    }

    /** 弹窗开合事件（`meta:overlay`）：关闭 = 弹窗出栈 ⇒ 时钟同帧收口（9 弹窗同步关契约）。 */
    emitOverlay(open: boolean): void {
        // `[WXG-T-1220]` levels 弹出终点经此幂等复位（`closing` 态唯一允许携带的关闭调用方）。
        if (!open) this._host.menuModal.reset();
        this._host.services?.events.emit('meta:overlay', { open, name: open ? this._host.phase.overlay : 'none' });
    }
}
