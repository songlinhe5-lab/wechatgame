/**
 * MenuStartCoordinator — 菜单开局与体力门域（Wave C4-R2b 剥离自 beads-shell.ts `#region menu-start-stamina`）。
 * 纯逻辑、引擎无关；宿主经 {@link MenuStartCoordinatorHost} 单向注入 play / meta / 路由与跨域回调；
 * 本模块⛔不引宿主或同级协调器（保 `cycles = 0`、零 `R-1-child-to-host`、零同级互引）。
 * pure-refactor：零行为变化 / 零视觉变化 / 零存档变更。
 */
import type { GameServices } from '@wxgame/framework';
import { AUDIO_CLIP_BGM } from '../../config/tuning/audio.js';
import { powerupBuyPrice, type PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS } from '../../config/tuning/gameplay-scoring.js';
import { STAMINA_START_COST } from '../../config/tuning/menu-meta.js';
import { toastTtlMs } from '../../config/tuning/motion-feedback.js';

import { ARCS } from '../../config/arcs.js';
import { BEADS_AD_PLACEMENTS, BEADS_INTERSTITIAL_PLACEMENTS, isPlacementAdUsable } from '../../config/ad-placements.js';
import {
    InterstitialPacer, emitIaaFunnel, emitIaaInterstitial, requestInterstitialAd, requestRewardedAd,
} from '../beads-game/effects-dispatch.js';
import { arcIndexOfLevel, type MenuProjection } from '../beads-game/menu-projection.js';
import { hitTestMeta, settingsScrollLimit } from '../../ui/meta-binding.js';
import type { MainMenuPresenter } from '../../ui/main-menu-presenter.js';
import type { PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { BeadsGame } from '../beads-game.js';
import type { MetaState } from '../meta-state.js';
import type {
    DailyPrepViewData, GalleryModalTab, MetaAction, MetaButton, MetaNoticeBubbleView,
    MetaViewData, SigninModalTab, SkinsTabKind, StampsViewData,
} from '../../view/meta-types.js';
import type { GalleryRightTab, ProgressiveUnlockState } from '../../systems/progressive-unlock.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { UiToastState } from '../../ui/ui-host.js';

/** 最小单向宿主接口（`BeadsShell` 结构实现）：只读注入 + 跨域回调，⛔ 不反向依赖宿主类型。 */
export interface MenuStartCoordinatorHost {
    readonly play: BeadsGame; readonly meta: MetaState | undefined;
    readonly services: GameServices | undefined; readonly phase: PhaseRouteBinder;
    readonly proj: MenuProjection; readonly menu: MainMenuPresenter;
    readonly viewData: MetaViewData; readonly clock: () => number;
    readonly debugAllowed: boolean; readonly progressiveUnlock: boolean; readonly announcementsVisible: boolean;
    readonly debugInfiniteStamina: boolean; readonly galleryRightTab: GalleryRightTab;
    readonly unlockFlags: ProgressiveUnlockState | undefined;
    readonly noticeActive: MetaNoticeBubbleView | null; readonly stampsCache: StampsViewData | null;
    readonly dailyPrepCache: DailyPrepViewData | null;
    readonly signinTab: SigninModalTab; readonly galleryTab: GalleryModalTab; readonly stampsPage: number;
    readonly skinsTab: SkinsTabKind; readonly skinsPage: number; readonly powerupUpgradeEnabled: boolean;
    readonly hourglassSlotEnabled: boolean;
    settingsScroll: number; zenReturnToGallery: boolean;
    materialTrialPending: boolean; materialTrialStyleId: string | null;
    discardReplay(): void; refreshDaily(force: boolean): void; openGallery(preserveArc?: boolean): void;
    clearSkinConfirm(): void; applyMetaAction(btn: MetaButton): boolean; dismissMetaNotice(): void;
    markProgressiveDirty(): void; refreshProgressive(): void; pumpMetaNotice(): void; applyApprenticeFlow(): void;
    cancelPageFx(): void; shouldChargeStartStamina(levelIndex: number): boolean;
    tryApprenticeTeaBreak(levelIndex: number): void; emitOverlay(open: boolean): void;
}

export class MenuStartCoordinator {
    private readonly _host: MenuStartCoordinatorHost;
    /** 菜单侧广告加心位在途标（EP13-S3）：防连点重复 show；`onClose`/`onError` 清。 */
    private _refillPending = false;
    /** `[WXG-T-1191]` 材质单局试用激励在途标（壳侧）：防连点；发奖/关闭/报错清（§3.4.2）。 */
    private _materialTrialPending = false;
    /** `[WXG-T-1191 · T-Fix-02]` 在飞试用的珠面 id（单飞收口用）：广播腿须能自行还原「扣次 + 设体验态 + 漏斗」。 */
    private _materialTrialStyleId: string | null = null;
    /** `[WXG-T-1191]` 自然断点插屏频控（懒建：`totalClears` 以账号星账初始化，见 {@link pacer}）。 */
    private _iaaPacer: InterstitialPacer | null = null;
    private _shellToastText = '';
    private _shellToastTone: ToastTone = 'info';
    private _shellToastTtlMs = 0;
    private _shellToastElapsedMs = 0;
    private _shellToastTotalMs = 0;
    /** UI-25：壳层 Toast 投影复用对象（热路径零分配）。 */
    private readonly _uiToast: UiToastState = { text: '', tone: 'info', alpha: 0, dy: 0, largeText: false };

    constructor(host: MenuStartCoordinatorHost) { this._host = host; }

    /** 加心位在途标（init 广播腿守卫共用，收口本域）。 */
    get refillPending(): boolean { return this._refillPending; }
    set refillPending(v: boolean) { this._refillPending = v; }
    /** 材质试用在途标与在飞珠面 id（init 广播腿 / meta 分发共用，收口本域）。 */
    get materialTrialPending(): boolean { return this._materialTrialPending; }
    set materialTrialPending(v: boolean) { this._materialTrialPending = v; }
    get materialTrialStyleId(): string | null { return this._materialTrialStyleId; }
    set materialTrialStyleId(v: string | null) { this._materialTrialStyleId = v; }

    /**
     * `[WXG-T-1191]` 插屏频控器（spec §3.5.1）：`init` 启动预建（见 shell-init 注释），本 getter
     * 仅作无 `init` 直调兜底。`totalClears` 初始化 = 账号星账（≥1 星关数），防新 session 重置新手保护。
     */
    get pacer(): InterstitialPacer {
        if (!this._iaaPacer) {
            let cleared = 0;
            for (const s of this._host.play.starsByLevelRaw) if (s > 0) cleared++;
            this._iaaPacer = new InterstitialPacer({ clock: this._host.clock, totalClears: cleared });
        }
        return this._iaaPacer;
    }

    /** 暂停次钮「回主菜单」：切菜单、清 overlay（本局弃置 + 收面板链——`play.exitToMenu()`，`[WXG-T-452]`）。 */
    showMenu(): void {
        const host = this._host;
        // `[WXG-T-1189]` 必须在 `exitToMenu()`（还原 mode/游标）**之前**读禅意回展厅标志。
        const returnToGallery = host.zenReturnToGallery && host.play.mode === 'zen';
        // `[WXG-T-1191]` 结算页「回主界面」= 自然断点（spec §3.5.3）；同须先读相位再切态。
        const breakFromClear = host.play.mode === 'normal' && host.play.phase === 'level-clear';
        host.zenReturnToGallery = false;
        host.play.exitToMenu();
        host.discardReplay(); // EP15-S3：弃局 ⇒ 在录录像作废（已完成的「上一局」保留）
        host.phase.resetTo('menu');
        host.meta?.refresh(); // 回首页首帧即读最新体力（本局期间自然恢复已按壁钟结算）
        host.play.switchBgmClip(AUDIO_CLIP_BGM); // [WXG-T-1201 · v2.20] 回主菜单 ⇒ 曲1 菜单主题曲
        host.cancelPageFx();
        // `[WXG-T-1190]` 回菜单强制刷一次每日投影（每日首通后红点 / 弹窗状态须即时消隐）。
        host.refreshDaily(true);
        // `[WXG-T-1360 · spec §2.6-3]` 回厅渐进刷新 + 单槽通知出队（每次回厅最多 1 条）。
        host.markProgressiveDirty();
        host.refreshProgressive();
        host.pumpMetaNotice();
        // `[WXG-T-1039 → T-1043 甲]` 回主菜单重走起点定位腿（与 init 同源，同页 seek = 无感）。
        host.menu.seek(host.proj.startArcPage());
        // `[WXG-T-1189 · TODO-MT-03]` 展厅禅意局完工/暂停「回展厅」⇒ 无缝回展厅并保留章节下标。
        if (returnToGallery) {
            host.openGallery(true);
            return;
        }
        host.emitOverlay(true);
        // [WXG-T-1191] 先完成切态再静默评估插屏（非阻断，§3.5.3「先切换后展示」口径）。
        if (breakFromClear) this.maybeTriggerNaturalBreakInterstitial('menu-from-clear');
    }

    /**
     * 主菜单主钮「开始游戏」：`[WXG-T-1288]` 目标取 {@link nextStartIndex}（纯星账 + 解锁前沿推导，
     * 与 `lastPlayedIndex` 无关）。@returns true 当且仅当已进入玩法（0 心 ⇒ false，留菜单走加心激励位）。
     */
    startGame(): boolean {
        return this.startLevel(this.nextStartIndex());
    }

    /**
     * `[WXG-T-1288]` 主钮目标关（星账只读引用、整数比较，零分配；与 `lastPlayedIndex` 无关）：
     * ① 解锁范围内第一个 0 星关；② 全推到前沿且下一章门票成立 ⇒ 下一章章首；
     * ③ 本章全通但下一章未开 ⇒ 本章章末 boss；④ 无归属 ⇒ 回落解锁范围内最新解锁关（钳位不越界）。
     */
    nextStartIndex(): number {
        const play = this._host.play;
        const stars = play.starsByLevelRaw;
        const count = play.levelCount;
        const max = Math.max(0, Math.min(play.maxUnlockedLevel, count));
        for (let i = 0; i < max; i += 1) {
            if ((stars[i] ?? 0) === 0) return i;
        }
        const arc = arcIndexOfLevel(max - 1);
        if (arc >= 0) {
            const f = this._host.proj.unlockedFrontier(arc + 1);
            if (f > max && f <= count) return f - 1;
            const refs = ARCS[arc]?.levelRefs;
            const lastRange = refs?.[refs.length - 1];
            if (lastRange !== undefined) {
                return Math.max(0, Math.min(lastRange[1] - 1, max - 1, count - 1));
            }
        }
        return Math.max(0, Math.min(max - 1, count - 1));
    }

    /**
     * 进玩法统一下入口：扣心→推续玩位→切屏→`goToLevel(index)` 装配该局。0 心不切屏：
     * 留本页 + 拉起**既有**广告加心激励位（EP13-S3 · `tls §4-R7`，零新数值）。扣心**之后**恒调
     * `unlockAcrossArc(index)` 把两根进度指针棘轮到该关（三条入口同源；试玩全开内部早退）。
     */
    startLevel(index: number): boolean {
        const host = this._host;
        if (!host.meta) return false;
        // `[2026-12-25]` 用户令：取消 L01–L03 免扣，所有关开局一律扣 1 心；A00 低体力先发一次性茶歇。
        host.tryApprenticeTeaBreak(index);
        const needsStamina = host.shouldChargeStartStamina(index);
        if (!host.debugInfiniteStamina && needsStamina && !host.meta.spendStamina(STAMINA_START_COST)) {
            if (isPlacementAdUsable(host.services, BEADS_AD_PLACEMENTS.staminaRefill)) {
                this.requestStaminaRefill();
            } else {
                // 空位（WXG-T-1268）⇒ 弹既有体力不足弹窗反馈，⛔ 无假广告腿、⛔ 无声死点击。
                host.phase.openModal('stamina-empty');
                host.emitOverlay(true);
            }
            return false;
        }
        // `[WXG-T-1360]` 开新局前清当前通知（已写 seenNoticeMask），并按最新阶位注入修饰器。
        host.dismissMetaNotice();
        if (host.progressiveUnlock) {
            host.refreshProgressive();
            host.applyApprenticeFlow();
        }
        host.play.unlockAcrossArc(index);
        host.zenReturnToGallery = false; // [WXG-T-1189] 普通进关 ⇒ 禅意回展厅标志复位
        host.phase.resetTo('play');
        host.cancelPageFx();
        host.emitOverlay(false);
        host.play.goToLevel(index); // 棋盘复位到该关初始（关卡指针/解锁进度不变）
        host.play.armLevelEnterCurtain(); // `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场
        return true;
    }

    /**
     * `[WXG-T-1191 · TODO-MT-05]` 自然断点插屏（spec §3.5.3）：三门频控评估后静默点火；
     * 无论是否展示、成功失败 ⇒ ⛔ 永不阻断界面流转；每次评估恰发 1 条 `iaa:interstitial`。
     */
    maybeTriggerNaturalBreakInterstitial(trigger: string): void {
        const services = this._host.services;
        if (!services) return;
        const placement = BEADS_INTERSTITIAL_PLACEMENTS.naturalBreak;
        const verdict = this.pacer.evaluate();
        // `=== false` 而非 `!`：Cocos 镜像 tsc 跑 `strict:false`（strictNullChecks 关），
        // 布尔判别式在 `!x.allowed` 形态下不收窄 ⇒ `verdict.reason` 报 TS2339。
        if (verdict.allowed === false) {
            emitIaaInterstitial(services.events, { placement, trigger, shown: false, reason: verdict.reason });
            return;
        }
        requestInterstitialAd(services, placement, (shown) => {
            if (shown) this.pacer.markShown();
            emitIaaInterstitial(services.events, { placement, trigger, shown, reason: shown ? 'shown' : 'unavailable' });
        });
    }

    /**
     * 菜单侧 0 心广告加心位（§3.11 第二 live 位；§3.14 v1.99 固定加心、可突破上限）。
     * 无广告服务/无 meta/已有在飞/日限用尽 ⇒ 零副作用。`[WXG-T-1191]` 补全 `iaa:*` 漏斗与冷却重置。
     */
    requestStaminaRefill(): void {
        const host = this._host;
        const services = host.services;
        if (!services || !host.meta || this._refillPending) return;
        if (!host.meta.canWatchHeartAd) return; // 日限用尽 ⇒ 不拉广告（满心也可看，§3.14 v1.99）
        // 未配位 ⇒ 零假请求零漏斗噪音（WXG-T-1268）；菜单反馈腿见 `startLevel` 0 心分支。
        if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.staminaRefill)) return;
        this._refillPending = true;
        emitIaaFunnel(services.events, 'click', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
        requestRewardedAd(services, BEADS_AD_PLACEMENTS.staminaRefill, {
            onRewarded: () => {
                if (!this._refillPending) return;
                this._refillPending = false;
                host.meta?.grantAdHearts();
                this.pacer.recordRewardedAd();
                emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            },
            onDismissed: () => {
                if (!this._refillPending) return;
                this._refillPending = false;
                emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            },
            onError: () => {
                if (!this._refillPending) return;
                this._refillPending = false;
                emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            },
        });
    }

    /**
     * `[WXG-T-1191 · T-Fix-04]` 材质试用广告位能力守卫（与 `BeadsGame._reviveAdUsable` 同口径）：
     * 未声明广告能力的宿主 `?? true` 保演示语义；`skin-tap` 曝光与 `skin-confirm-trial` 点击门两处共用。
     */
    materialTrialAdUsable(services: GameServices): boolean {
        return isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.materialTrial);
    }

    /**
     * `[WXG-T-1191 · T-Fix-02]` 材质试用发奖收口（handlers 腿与 init 广播腿共用，单飞守卫）：
     * 扣次成功才设体验态 + 记漏斗；⛔ 不写 settings/存档（§3.4.1）。收弹窗前守卫 `overlay === 'skin-confirm'`。
     */
    finishMaterialTrialRewarded(): void {
        const host = this._host;
        if (!this._materialTrialPending) return;
        this._materialTrialPending = false;
        const services = host.services;
        const styleId = this._materialTrialStyleId;
        this._materialTrialStyleId = null;
        if (!services || styleId === null) return;
        if (host.meta?.consumeMaterialTrialAd()) {
            host.play.setTrialBeadStyle(styleId);
            this.pacer.recordRewardedAd();
            emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
        }
        if (host.phase.overlay === 'skin-confirm') {
            host.clearSkinConfirm();
            host.phase.close();
            host.emitOverlay(false);
        }
    }

    /** 未看完关闭 ⇒ 零扣次零设态、弹窗保留可重试（§3.4.2），只清在途标 + 记漏斗。 */
    finishMaterialTrialDismissed(): void {
        if (!this._materialTrialPending) return;
        this._materialTrialPending = false;
        const services = this._host.services;
        const styleId = this._materialTrialStyleId;
        this._materialTrialStyleId = null;
        if (services && styleId !== null) {
            emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
        }
    }

    /** 广告报错 ⇒ 同关闭腿（零扣次、可重试），漏斗记 error + 轻 Toast。 */
    finishMaterialTrialError(): void {
        if (!this._materialTrialPending) return;
        this._materialTrialPending = false;
        const services = this._host.services;
        const styleId = this._materialTrialStyleId;
        this._materialTrialStyleId = null;
        if (services && styleId !== null) {
            emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
        }
        this.showShellToast(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
    }

    showShellToast(text: string, ttlMs: number, tone: ToastTone = 'info'): void {
        // `[WXG-T-1424 · D3=A / #19–#22]` 缺省时长（0）走字数 × tone 公式；显式传入以调用方为准。
        const ttl = ttlMs > 0 ? ttlMs : toastTtlMs(text, tone);
        // `[WXG-T-1428]` 同文案同 tone 连发 ⇒ 原地刷新 TTL 续命（保留 elapsed，不重播进场）。
        if (this._shellToastText === text && this._shellToastTone === tone) {
            this._shellToastTtlMs = ttl;
            this._shellToastTotalMs = ttl;
            return;
        }
        this._shellToastText = text;
        this._shellToastTone = tone;
        this._shellToastTtlMs = ttl;
        this._shellToastElapsedMs = 0;
        this._shellToastTotalMs = ttl;
    }

    /** 壳层 Toast 时钟推进（原 `update()` toast 段逐行等价，⛔ 不用墙钟 ⇒ 金样本可复现）。 */
    tickToast(dt: number): void {
        if (this._shellToastText === '') return;
        this._shellToastElapsedMs += dt * 1000;
        if (this._shellToastTtlMs > 0) {
            this._shellToastTtlMs = Math.max(0, this._shellToastTtlMs - dt * 1000);
            if (this._shellToastTtlMs === 0) {
                this._shellToastText = '';
                this._shellToastElapsedMs = 0;
                this._shellToastTotalMs = 0;
            }
        }
    }

    readToastState(): UiToastState {
        const play = this._host.play;
        if (this._shellToastText !== '') {
            const out = this._uiToast;
            out.text = this._shellToastText;
            out.tone = this._shellToastTone;
            out.largeText = play.largeText;
            const enterT = this._shellToastElapsedMs >= 180 ? 1 : this._shellToastElapsedMs / 180;
            const exitT = this._shellToastTotalMs > 0 && this._shellToastTtlMs < 220
                ? Math.max(0, this._shellToastTtlMs / 220)
                : 1;
            out.alpha = enterT < exitT ? enterT : exitT;
            out.dy = play.reduceMotion ? 0 : -6 * (1 - enterT) * (1 - enterT);
            return out;
        }
        return play.toastState(this._uiToast);
    }

    /** 道具超限购买扣款（§3.6 v1.80）：豆子够则扣并放行，否则 false（play 侧只落轻提示）。 */
    buyPowerup(type: PowerupType): boolean {
        const meta = this._host.meta;
        if (!meta) return false;
        return meta.spendCoins(powerupBuyPrice(type));
    }

    /**
     * Drive a menu tap in design space (mirrors `BeadsGame.tapDesign`). @returns true when consumed.
     * ⚠ **未解锁作品格 / 越界槽 = `false`**（与真输入通道走同一个 {@link dispatchMetaTap}）。
     */
    tapMeta(x: number, y: number): boolean {
        return this.dispatchMetaTap(x, y);
    }

    /**
     * 测试 / harness：设置可视窗滚动量（钳位 `[0, settingsScrollLimit()]`，与拖拽路径同口径）。
     * 滚到底部之后的行（第 6 行起）只有滚动后才在窗内，单测靠它点中这些行。
     */
    setSettingsScroll(y: number): void {
        const max = settingsScrollLimit(this._host.debugAllowed);
        this._host.settingsScroll = y < 0 ? 0 : y > max ? max : y;
    }

    /** 命中 + 派发的唯一腿（菜单 / overlay 共用）；返回是否被控件消费。 */
    dispatchMetaTap(x: number, y: number): boolean {
        const host = this._host;
        // `[WXG-T-1116]` 调试面板画在 UiRoot 最后（恒置顶）：菜单腿 tap 先判它，命中即吞。
        if (host.play.tapDebugPanel(x, y)) return true;
        // `[WXG-T-1360 · spec §2.6-3]` 任意菜单点击关闭当前通知气泡并写回 seenNoticeMask。
        if (host.noticeActive !== null) host.dismissMetaNotice();
        // `[WXG-T-1265]` 命中走门控封装（隐藏态吞公告入口；档位透传 ⇒ 与绘制同表，⛔ 幽灵热区）。
        const btn = this.hitMetaGated(x, y);
        if (!btn) return false;
        return host.applyMetaAction(btn);
    }

    /**
     * `[WXG-T-1265]` 命中腿封装（spec §3.4 门控）：与 `hitTestMeta` 同参同缓存，唯一差异 =
     * 公告入口隐藏态吞 `'open-announcements'` + 渐进隐藏入口吞点击（绘制腿同闸门 ⇒ 金样本零漂移）。
     */
    hitMetaGated(x: number, y: number): MetaButton | null {
        const host = this._host;
        // `[WXG-T-1335 · P3-C4]` 备料单隐藏腿（spec §3.6）：与 `meta-view.ts` 绘制腿同式——
        // 逐槽「未领且未完成」位掩码 + `canSwapTaskAd` 总门。
        const prep = host.dailyPrepCache;
        const prepCanSwap = prep?.canSwapTaskAd === true;
        let prepSwapMask = 0;
        if (prepCanSwap && prep !== null) {
            const tasks = prep.tasks;
            for (let i = 0; i < tasks.length && i < 3; i += 1) {
                const task = tasks[i];
                if (task !== undefined && !task.claimed && !task.completed) prepSwapMask |= 1 << i;
            }
        }
        // `[WXG-T-1360 · T-Fix-01]` 签到单页兼容门与 `_metaViewData` 同源：未开备料单时
        // `signinTab = undefined`（视图画 `medium` 单页日历），命中腿必须同参 ⇒ 否则留幽灵热区。
        const hitSigninTab = !host.progressiveUnlock || host.unlockFlags?.dailyPrepTabVisible === true
            ? host.signinTab
            : undefined;
        // `[WXG-T-1360 · T-Fix-02]` 「工坊研习」页无印章分页器（`stampsTotal = 0` ⇒ totalPages=1）
        // 与绘制同源，清 `stamps-page-*` 幽灵热区。
        const hitStampsTotal = host.progressiveUnlock && host.galleryRightTab === 'apprentice'
            ? 0
            : (host.stampsCache?.totalCount ?? 16);
        const detailLoadoutEnabled = host.powerupUpgradeEnabled && host.viewData.detailDemo !== true;
        const btn = hitTestMeta(
            host.phase.overlay, x, y, host.viewData.anchors, host.settingsScroll, host.debugAllowed,
            host.viewData.skinConfirmMode ?? 'buy', host.skinsTab, host.skinsPage, hitSigninTab,
            prepCanSwap, host.galleryTab, host.stampsPage, hitStampsTotal, prepSwapMask,
            host.powerupUpgradeEnabled, host.viewData.galleryStyleScrollX ?? 0, detailLoadoutEnabled,
        );
        if (btn !== null && btn.id === 'open-announcements' && !host.announcementsVisible) return null;
        if (btn !== null && this.hiddenByProgressive(btn.id)) return null;
        return btn;
    }

    /** `[WXG-T-1360]` 当前渐进矩阵下该菜单钮是否隐藏（非渐进 / 未刷新 ⇒ 恒 `false`）。 */
    hiddenByProgressive(id: MetaAction): boolean {
        const host = this._host;
        if (!host.progressiveUnlock) return false;
        // `[WXG-T-1360 · T-Fix-02]` 「工坊研习」页无分页器 ⇒ 吞印章翻页幽灵热区。
        if ((id === 'stamps-page-prev' || id === 'stamps-page-next') && host.galleryRightTab === 'apprentice') {
            return true;
        }
        const f = host.unlockFlags;
        if (f === undefined) return false;
        switch (id) {
            case 'open-gallery': return !f.openGallery;
            case 'open-signin': return !f.openSignin;
            case 'open-skins': return !f.openSkins;
            case 'open-rank': return !f.openRank;
            case 'open-daily': return !f.openDaily;
            case 'bot-demo': return !f.botDemo;
            case 'cat-pet': return !f.catPet;
            // `[2026-12-25]` 用户令：L01 即放行点橱窗进选关、◀▶ 翻页与橱窗滑动（`carouselAndLevels`
            // 不再作为主界面导航屏蔽项）。
            default:
                return false;
        }
    }
}
