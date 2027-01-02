/**
 * ProgressiveTransitionCoordinator — 渐进装配 / 回厅通知 / 菜单过渡与导入域（Wave C4-R2b 剥离自
 * beads-shell.ts `#region progressive-assembly` + `#region menu-transitions-import`）。纯逻辑、引擎
 * 无关；宿主经 {@link ProgressiveTransitionCoordinatorHost} 单向注入；本模块⛔不引宿主或同级协调器
 * （保 `cycles = 0`、零 `R-1-child-to-host`、零同级互引）。pure-refactor：零行为/视觉/存档变更。
 */
import type { GameServices, ModalLifecycle } from '@wxgame/framework';
import { STAR_MAX } from '../../config/tuning/gameplay-scoring.js';
import { isBossLevelId } from '../../config/tuning/menu-wall.js';

import { levelIdOf } from '../../config/levels.js';
import { clearApprenticeUnlockText, clearNextTeaserText } from '../../systems/clear-panel.js';
import { resolveApprenticeRank, type ApprenticeFacts, type ApprenticeRank } from '../../systems/apprentice-track.js';
import {
    resolveProgressiveUnlock,
    type GalleryRightTab, type MetaNoticeQueue, type MetaNotice,
    type ProgressiveUnlockFacts, type ProgressiveUnlockState,
} from '../../systems/progressive-unlock.js';
import { arcIndexOfLevel } from '../beads-game/menu-projection.js';
import { DIALOG_MOTION, sampleDialogMotion, type MutableDialogMotionSample } from '../../config/tuning/dialog.js';
import { importLatest, type HttpGet } from '../level-import.js';
import type { PhaseModal, PhaseRouteBinder } from '../../ui/phase-route-binder.js';
import type { BeadsGame } from '../beads-game.js';
import type { MetaState } from '../meta-state.js';
import type { ApprenticeStudyView, MetaNoticeBubbleView } from '../../view/meta-types.js';

/**
 * `[WXG-T-1360 · spec §2.6]` 回厅单槽通知已见位掩码（持久化 `BeadsMeta.seenNoticeMask`）：
 * bit 0..5 = 各功能开启；bit 6 = S12 印章横幅；bit 7 = 道具首赠；bit 8 = L09 展厅过渡泡。
 */
const NOTICE_BIT = Object.freeze({
    openGallery: 1 << 0, openSignin: 1 << 1, openSkins: 1 << 2, botDemo: 1 << 3,
    openRank: 1 << 4, openDaily: 1 << 5, s12Banner: 1 << 6, powerupFirstGift: 1 << 7, l09Transition: 1 << 8,
});

/** 学徒五阶「下一阶条件」文案 / 已享能力清单（与 `apprenticeFlowModifiers` 口径一致；下标 = 阶位 0..4）。 */
const APPRENTICE_NEXT_GOAL: readonly string[] = Object.freeze([
    '下一阶：通关 L01', '下一阶：通关 L05 或 12★', '下一阶：通关 L13 或 32★',
    '下一阶：通关 L27 或 58★+Lv2', '已出师 · 定心印已交棒',
]);
const APPRENTICE_PERKS_BY_RANK: readonly (readonly string[])[] = Object.freeze([
    Object.freeze(['基础提示陪伴']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗', '寻珠指路已开启']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗', '寻珠指路已开启', '寻珠更快 · 中盘更从容']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗', '寻珠指路已开启', '寻珠更快 · 中盘更从容', '出师满配已开启']),
]);

/** 最小单向宿主接口（`BeadsShell` 结构实现）：只读注入 + 写口 + 跨域回调，⛔ 不反向依赖宿主类型。 */
export interface ProgressiveTransitionCoordinatorHost {
    readonly play: BeadsGame; readonly meta: MetaState | undefined;
    readonly services: GameServices | undefined; readonly phase: PhaseRouteBinder;
    readonly clock: () => number; readonly progressiveUnlock: boolean;
    readonly debugUnlockAll: boolean;
    readonly menuModal: ModalLifecycle; readonly noticeQueue: MetaNoticeQueue<MetaNotice>;
    noticeActive: MetaNoticeBubbleView | null;
    readonly studio: { readonly baseUrl: string; readonly get?: HttpGet } | undefined;
    studioBusy: boolean; levelsPurpose: 'play' | 'demo';
    emitOverlay(open: boolean): void;
}

export class ProgressiveTransitionCoordinator {
    private readonly _host: ProgressiveTransitionCoordinatorHost;
    /** `[WXG-T-1360]` 渐进开启矩阵缓存（事件腿重算；热路径只读引用）。 */
    private _unlockFlags: ProgressiveUnlockState | undefined;
    private _unlockDirty = true;
    /** `[WXG-T-1360]` 学徒阶位 / 研习投影 / 展厅右页签 / L09 过渡泡 / 印章册摘要徽标。 */
    private _apprenticeRank: ApprenticeRank = 0;
    private _s12HandedOff = false;
    private _apprenticeStudy: ApprenticeStudyView | null = null;
    private _galleryRightTab: GalleryRightTab = 'stamps';
    private _stampsUnlocked = false;
    private _showL09Bubble = false;
    private _apprenticeSummaryBadge = '';
    /** `[WXG-T-1360]` 会话级渐进事实累计（道具使用 / A00 开局失败）。 */
    private _usedPowerupCount = 0;
    private _failedInArc0Opening = false;
    /** `[2026-12-26 方案 A]` 单次回厅通知已连弹条数（最多连弹 2 条防打扰；回厅重置）。 */
    private _noticeShownInReturn = 0;
    /** `levels` 弹出在途门标：退场终点才离页 + 发关闭事件（期间命中仍归页）。 */
    private _closingLevels = false;
    /** 遮罩渐变采样复用写槽（热路径零分配）。 */
    private readonly _menuMotionBuf: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };
    private readonly _phaseMotionBuf: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };

    constructor(host: ProgressiveTransitionCoordinatorHost) { this._host = host; }

    /** 渐进只读面（壳层向 metaActions / galleryDaily / inputView / menuStart host 转发）。 */
    get unlockFlags(): ProgressiveUnlockState | undefined { return this._unlockFlags; }
    get unlockDirty(): boolean { return this._unlockDirty; }
    get apprenticeRank(): ApprenticeRank { return this._apprenticeRank; }
    get galleryRightTab(): GalleryRightTab { return this._galleryRightTab; }
    get stampsUnlocked(): boolean { return this._stampsUnlocked; }
    get apprenticeStudy(): ApprenticeStudyView | null { return this._apprenticeStudy; }
    get apprenticeSummaryBadge(): string { return this._apprenticeSummaryBadge; }
    set apprenticeSummaryBadge(v: string) { this._apprenticeSummaryBadge = v; }
    get showL09Bubble(): boolean { return this._showL09Bubble; }
    set showL09Bubble(v: boolean) { this._showL09Bubble = v; }
    get l09TransitionNoticeBit(): number { return NOTICE_BIT.l09Transition; }
    get usedPowerupCount(): number { return this._usedPowerupCount; }
    set usedPowerupCount(v: number) { this._usedPowerupCount = v; }
    get failedInArc0Opening(): boolean { return this._failedInArc0Opening; }
    set failedInArc0Opening(v: boolean) { this._failedInArc0Opening = v; }

    /** `[WXG-T-1360]` 标记渐进投影需重算（事件腿调用；热路径只读缓存引用）。 */
    markProgressiveDirty(): void { this._unlockDirty = true; }

    /** `[WXG-T-1360]` 统计 3★ 关数（备料单 `prep_artisan_1` 解锁过滤输入）。 */
    threeStarCount(): number {
        const stars = this._host.play.starsByLevelRaw;
        let n = 0;
        for (let i = 0; i < stars.length; i += 1) {
            if ((stars[i] ?? 0) >= STAR_MAX) n += 1;
        }
        return n;
    }

    /** `[WXG-T-1360]` 只读投影学徒 / 渐进事实（星账 + meta + 会话累计）。 */
    private _collectProgressiveFacts(): { unlock: ProgressiveUnlockFacts; apprentice: ApprenticeFacts } {
        const host = this._host;
        const m = host.meta;
        const stars = host.play.starsByLevelRaw;
        let cleared = 0;
        let firstThree = 0;
        for (let i = 0; i < stars.length; i += 1) {
            const s = stars[i] ?? 0;
            if (s > 0) cleared += 1;
            if (i < 27) firstThree += s;
        }
        let bestCombo = 0;
        const levelCount = host.play.levelCount;
        for (let i = 0; i < levelCount; i += 1) {
            const c = host.play.bestComboForLevel(i);
            if (c > bestCombo) bestCombo = c;
        }
        const arc0Boss = (stars[8] ?? 0) > 0;
        const arc1Boss = (stars[17] ?? 0) > 0;
        const arc2Boss = (stars[26] ?? 0) > 0;
        const lastSignin = m?.saveManager.data.signinLastDate ?? '';
        const today = m?.todayDateKey ?? '';
        const nextDay = lastSignin !== '' && today !== '' && lastSignin !== today;
        const unlock: ProgressiveUnlockFacts = {
            clearedCount: cleared, firstThreeArcsStars: firstThree, coins: m?.coins ?? 0,
            hasFailedInArc0Opening: this._failedInArc0Opening, usedPowerupCount: this._usedPowerupCount,
            isNextDayLogin: nextDay, clearedArc0Boss: arc0Boss, clearedArc2Boss: arc2Boss,
            legacyFullUnlock: !host.progressiveUnlock || host.debugUnlockAll,
        };
        const apprentice: ApprenticeFacts = {
            clearedCount: cleared, firstThreeArcsStars: firstThree, bestNormalComboStreak: bestCombo,
            clearedArc0Boss: arc0Boss, clearedArc1Boss: arc1Boss, clearedArc2Boss: arc2Boss,
            storedRank: m?.apprenticeRank,
        };
        return { unlock, apprentice };
    }

    /** `[WXG-T-1360]` 组装学徒研习只读投影（复用模块级常量，零额外文案分配）。 */
    private _buildApprenticeStudy(rank: ApprenticeRank, s12HandedOff: boolean): ApprenticeStudyView {
        return {
            rank,
            nextGoal: APPRENTICE_NEXT_GOAL[rank] ?? '',
            unlockedPerks: APPRENTICE_PERKS_BY_RANK[rank] ?? APPRENTICE_PERKS_BY_RANK[0]!,
            s12HandedOff,
        };
    }

    /** `[WXG-T-1360]` 重算渐进矩阵 / 学徒阶位 / 通知入队（仅事件腿，热路径不调）。 */
    refreshProgressive(): void {
        const host = this._host;
        const m = host.meta;
        const facts = this._collectProgressiveFacts();
        const unlock = resolveProgressiveUnlock(facts.unlock);
        const transition = resolveApprenticeRank(facts.apprentice);
        this._unlockFlags = unlock;
        this._unlockDirty = false;
        this._apprenticeRank = transition.rank;
        this._s12HandedOff = transition.s12HandedOff;
        this._galleryRightTab = unlock.galleryRightTab;
        this._stampsUnlocked = unlock.stampsUnlocked;
        this._apprenticeStudy = host.progressiveUnlock
            ? this._buildApprenticeStudy(transition.rank, transition.s12HandedOff)
            : null;
        this._apprenticeSummaryBadge = host.progressiveUnlock && unlock.stampsUnlocked
            ? `学徒 ${transition.rank} 阶`
            : '';
        if (host.progressiveUnlock && !host.debugUnlockAll && m) this._enqueueProgressiveNotices(unlock);
    }

    /** `[WXG-T-1360 · spec §2.6-3]` 未读功能开启 / S12 横幅 / 道具首赠入队（同 id 幂等去重）。 */
    private _enqueueProgressiveNotices(unlock: ProgressiveUnlockState): void {
        const host = this._host;
        const m = host.meta;
        if (!m) return;
        const seen = m.seenNoticeMask;
        const q = host.noticeQueue;
        if (unlock.openSignin && (seen & NOTICE_BIT.openSignin) === 0) q.enqueue({ id: 'unlock:open-signin', kind: 'feature_unlock', text: '签到已开启', anchorBtnId: 'open-signin' });
        if (unlock.openGallery && (seen & NOTICE_BIT.openGallery) === 0) q.enqueue({ id: 'unlock:open-gallery', kind: 'feature_unlock', text: '展厅已开启', anchorBtnId: 'open-gallery' });
        if (unlock.openSkins && (seen & NOTICE_BIT.openSkins) === 0) q.enqueue({ id: 'unlock:open-skins', kind: 'feature_unlock', text: '装扮馆已开启', anchorBtnId: 'open-skins' });
        if (unlock.botDemo && (seen & NOTICE_BIT.botDemo) === 0) q.enqueue({ id: 'unlock:bot-demo', kind: 'feature_unlock', text: '看演示已开启', anchorBtnId: 'bot-demo' });
        if (unlock.openRank && (seen & NOTICE_BIT.openRank) === 0) q.enqueue({ id: 'unlock:open-rank', kind: 'feature_unlock', text: '好友榜已开启', anchorBtnId: 'open-rank' });
        if (unlock.openDaily && (seen & NOTICE_BIT.openDaily) === 0) q.enqueue({ id: 'unlock:open-daily', kind: 'feature_unlock', text: '每日挑战已开启', anchorBtnId: 'open-daily' });
        if (unlock.stampsUnlocked && (seen & NOTICE_BIT.s12Banner) === 0) q.enqueue({ id: 's12:stamp-banner', kind: 's12_stamp_banner', text: '手艺印章开张啦', anchorBtnId: 'open-gallery' });
        if (unlock.powerupBarVisible && (seen & NOTICE_BIT.powerupFirstGift) === 0) q.enqueue({ id: 'powerup:first-gift', kind: 'powerup_first_gift', text: '道具首赠已到', anchorBtnId: 'start' });
    }

    /** `[WXG-T-1360 · spec §2.6-3]` 从单槽队列取 1 条投影为当前气泡（已展示则保持同条；方案 A 支持单次回厅最多连弹 2 条）。 */
    pumpMetaNotice(isChain = false): void {
        const host = this._host;
        if (!host.progressiveUnlock || !host.meta) {
            host.noticeActive = null;
            this._noticeShownInReturn = 0;
            return;
        }
        if (!isChain) this._noticeShownInReturn = 0;
        if (host.noticeActive !== null) return;
        if (this._noticeShownInReturn >= 2) return;
        const next = host.noticeQueue.dequeue();
        if (next === null) {
            host.noticeActive = null;
            return;
        }
        const text = typeof next.text === 'string' ? next.text : '';
        const anchorBtnId = typeof next.anchorBtnId === 'string' ? next.anchorBtnId : '';
        if (text === '' || anchorBtnId === '') {
            host.noticeActive = null;
            return;
        }
        this._noticeShownInReturn += 1;
        host.noticeActive = { id: next.id, kind: next.kind, text, anchorBtnId };
    }

    /** `[WXG-T-1360 · spec §2.6-3]` 关闭当前通知并写回 `seenNoticeMask`（幂等）；`[2026-12-26 方案 A]` 队内若仍有通知则接力连弹（单次回厅上限 2 条）。 */
    dismissMetaNotice(): void {
        const host = this._host;
        const active = host.noticeActive;
        if (active === null) return;
        host.noticeActive = null;
        let bit = 0;
        switch (active.id) {
            case 'unlock:open-gallery': bit = NOTICE_BIT.openGallery; break;
            case 'unlock:open-signin': bit = NOTICE_BIT.openSignin; break;
            case 'unlock:open-skins': bit = NOTICE_BIT.openSkins; break;
            case 'unlock:bot-demo': bit = NOTICE_BIT.botDemo; break;
            case 'unlock:open-rank': bit = NOTICE_BIT.openRank; break;
            case 'unlock:open-daily': bit = NOTICE_BIT.openDaily; break;
            case 's12:stamp-banner': bit = NOTICE_BIT.s12Banner; break;
            case 'powerup:first-gift': bit = NOTICE_BIT.powerupFirstGift; break;
            default: break;
        }
        const m = host.meta;
        if (bit !== 0 && m) m.setSeenNoticeMask(m.seenNoticeMask | bit);
        if (this._noticeShownInReturn < 2 && host.noticeQueue.size > 0) {
            this.pumpMetaNotice(true);
        }
    }

    /** `[WXG-T-1360 · spec §2.6-4]` 向对局注入学徒修饰器 / 道具栏 / 引导门 / 已见掩码。 */
    applyApprenticeFlow(): void {
        const host = this._host;
        const m = host.meta;
        if (!host.progressiveUnlock || !m) return;
        const rank = this._apprenticeRank;
        const handed = this._s12HandedOff;
        host.play.applyApprenticeFlowModifiers(rank, handed, handed);
        host.play.setPowerupBarVisible(this._unlockFlags?.powerupBarVisible ?? true);
        host.play.setInRunGuidesEnabled(true);
        host.play.setSeenGuideMask(m.seenGuideMask);
    }

    /** `[2026-12-25]` 全关开局恒扣 1 心（取消 L01–L03 免扣）；保留下放委托以兼容宿主覆盖。 */
    shouldChargeStartStamina(levelIndex: number): boolean {
        const host = this._host;
        if (!host.meta) return true;
        return host.meta.shouldChargeStartStamina(levelIndex);
    }

    /** `[WXG-T-1360 · spec §2.6-5]` A00 内低体力一次性茶歇（+2 心，由 MetaState 判门）。 */
    tryApprenticeTeaBreak(levelIndex: number): void {
        const host = this._host;
        if (!host.progressiveUnlock || !host.meta) return;
        if (arcIndexOfLevel(levelIndex) === 0) host.meta.tryGrantApprenticeTeaBreak(true);
    }

    /** `[WXG-T-1360 · spec §2.6-6]` 结算渐进投影：阶位晋升写盘 + 音效/埋点事件 + 结算四字段。 */
    onProgressiveClear(): void {
        const host = this._host;
        const m = host.meta;
        if (!m) return;
        const play = host.play;
        if (!host.progressiveUnlock) {
            play.setClearProgressiveMeta({ apprenticeUnlockLine: '', nextTeaserLine: '', skinsShortcutVisible: false, postcardShareVisible: false });
            return;
        }
        const prevStored = m.apprenticeRank ?? 0;
        const facts = this._collectProgressiveFacts();
        const transition = resolveApprenticeRank(facts.apprentice);
        const unlock = resolveProgressiveUnlock(facts.unlock);
        this._unlockFlags = unlock;
        this._unlockDirty = false;
        this._apprenticeRank = transition.rank;
        this._s12HandedOff = transition.s12HandedOff;
        this._galleryRightTab = unlock.galleryRightTab;
        this._stampsUnlocked = unlock.stampsUnlocked;
        this._apprenticeStudy = this._buildApprenticeStudy(transition.rank, transition.s12HandedOff);
        this._apprenticeSummaryBadge = unlock.stampsUnlocked ? `学徒 ${transition.rank} 阶` : '';
        if (!host.debugUnlockAll) this._enqueueProgressiveNotices(unlock);
        // `[WXG-T-1517]` L01 通关直点「下一关」进 L02 时（不回厅、未升阶）也须立即同步道具栏可见性。
        play.setPowerupBarVisible(unlock.powerupBarVisible);
        const arcIdx = arcIndexOfLevel(play.levelIndex);
        const levelId = play.currentLevel ? levelIdOf(play.currentLevel) : '';
        if (transition.promoted) {
            m.setApprenticeRank(transition.rank);
            host.services?.events.emit('apprentice:rankup', { fromRank: prevStored, toRank: transition.rank, level: play.levelIndex + 1 });
            host.services?.events.emit('apprentice_rank_up', { fromRank: prevStored, toRank: transition.rank, levelId, early: transition.earlyGraduated });
            this.applyApprenticeFlow();
        }
        const isBoss = isBossLevelId(play.levelIndex + 1);
        // `[WXG-T-1360 · T-Fix-04]` 与结算「新纪录」印章同源：仅 3★ 且得分 > 0 且破纪录才算新纪录
        // （禁非 Boss 1★/2★ 首通 `prevBest === 0` 误弹明信片）。
        const isNewBest = play.lastStars >= STAR_MAX && play.lastSettleScore > 0
            && play.lastSettleScore > play.clearScorePrevBest;
        play.setClearProgressiveMeta({
            apprenticeUnlockLine: clearApprenticeUnlockText(prevStored, transition.rank, transition.s12HandedOff, arcIdx),
            nextTeaserLine: clearNextTeaserText(facts.apprentice.clearedCount, facts.apprentice.clearedArc0Boss),
            // 严格仅 `coins >= 150`（与 `unlock.clearSkinsBannerEligible` 同源）。
            skinsShortcutVisible: m.coins >= 150,
            postcardShareVisible: isBoss || isNewBest,
        });
    }

    // ───────────────────────────────────────── 菜单过渡（WXG-T-1220 / 1222）与导入

    /**
     * `[WXG-T-1220]` 菜单弹窗 Q 弹弹入（ux §5 口径 200ms，`ModalLifecycle` 固定步进，⛔ 不用墙钟）：
     * 打开站点此处先硬复位再起跳（T-Fix-04 ③ 口径并入）；D1（reduceMotion）⇒ `open(0)` 同帧静息。
     */
    beginMenuEnter(): void {
        const host = this._host;
        this._closingLevels = false;
        host.menuModal.reset();
        host.menuModal.open(host.play.reduceMotion ? 0 : DIALOG_MOTION.enterMs);
    }

    /**
     * `[WXG-T-1220]` 选关页 Q 弹弹出（150ms）：退场终点才离页 + 发关闭事件（期间 overlay 仍归页，
     * 沿 WXG-T-314 口径）；重按 back 不自套。reduceMotion / 已静息 ⇒ 同帧 `_finishLevelsClose` 离页。
     */
    beginLevelsExit(): void {
        const host = this._host;
        if (this._closingLevels) return;
        this._closingLevels = true;
        host.menuModal.close(host.play.reduceMotion ? 0 : DIALOG_MOTION.exitMs);
        if (host.menuModal.phase === 'closed') this._finishLevelsClose();
    }

    /** levels 退场终点：真正离页并发关闭事件（唯一允许携带 `closing` 态的 `_emitOverlay(false)` 调用方）。 */
    private _finishLevelsClose(): void {
        const host = this._host;
        this._closingLevels = false;
        host.levelsPurpose = 'play';
        host.phase.close();
        host.emitOverlay(false);
    }

    /**
     * `[WXG-T-1220]` 菜单遮罩渐变乘子（与面板动效同源）：无弹窗 / 后门直压栈未起跳 ⇒ 恒 1（满浓度，
     * 不画空）；否则取 Q 弹采样 `scrimAlphaMul`（写 `_menuMotionBuf` 复用槽，热路径零分配）。
     */
    menuScrimProgress(): number {
        const host = this._host;
        if (host.phase.overlay === 'none') return 1;
        if (host.menuModal.phase === 'closed') return 1;
        return sampleDialogMotion(host.menuModal.phase, host.menuModal.progress,
            host.play.reduceMotion, this._menuMotionBuf).scrimAlphaMul;
    }

    /** `[WXG-T-1222]` 包 3：对局 modal 路由遮罩渐变乘子（只读 `play` 快照投影；写 `_phaseMotionBuf` 零分配）。 */
    phaseScrimProgress(name: PhaseModal): number {
        const s = this._host.play.snapshot;
        switch (name) {
            case 'pause': return sampleDialogMotion(s.panelModalState, s.panelProgress, s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'clear': return sampleDialogMotion(s.clearPanelModalState, s.clearPanelProgress, s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'fail': return sampleDialogMotion(s.failModalState, s.failProgress, s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'sprint-settle': return sampleDialogMotion(s.sprintSettleModalState, s.sprintSettleProgress, s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'finish': return sampleDialogMotion(s.finishPanelModalState, s.finishPanelProgress, s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'rank':
                if (s.rankPanel === undefined || s.rankPanel.modalState === 'closed') return 0;
                return sampleDialogMotion(s.rankPanel.modalState, s.rankPanel.progress, s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
        }
    }

    /** 切屏 / 回菜单 / 直进关卡 ⇒ 时钟硬复位静息、清弹出门标（其余 9 弹窗同步出栈口径）。 */
    cancelPageFx(): void {
        const host = this._host;
        this._closingLevels = false;
        host.levelsPurpose = 'play';
        host.menuModal.reset();
    }

    /** 推进 Q 弹时钟（`dt` 固定步进秒，⛔ 不用墙钟 ⇒ 金样本可复现）：弹出终点才离页发关闭事件。 */
    stepPageFx(dt: number): void {
        const host = this._host;
        host.menuModal.update(dt * 1000);
        if (this._closingLevels && host.menuModal.phase === 'closed') {
            this._finishLevelsClose();
        }
    }

    /**
     * 一键导入（WXG-T-179 调试）：拉取服务最新一条结果 → 校验转形 → 追加进关表并直接入局。
     * 不走扣心闸门（调试通道，不污染 §3.14 体力语义）；结果经 `meta:studio-import` 事件回报告知 UI。
     */
    importFromStudio(): void {
        const host = this._host;
        const studio = host.studio;
        if (!studio || host.studioBusy) return;
        host.studioBusy = true;
        const events = host.services?.events;
        const done = (ok: boolean, detail: string): void => {
            host.studioBusy = false;
            // 失败不得只进事件（无 UI 监听 ⇒ 静默）；console 是调试通道的最低反馈（WXG-T-179）。
            console.info(`[studio] ${ok ? '导入成功' : '导入失败'}：${detail}`);
            events?.emit('meta:studio-import', { ok, detail });
        };
        const get: HttpGet =
            host.services?.httpGet ?? studio.get ??
            ((url: string): Promise<unknown> =>
                (globalThis as unknown as { fetch: (u: string) => Promise<{ json(): Promise<unknown> }> }).fetch(url).then((r) => r.json()));
        importLatest(studio.baseUrl, get).then(
            (outcome) => {
                if (!outcome.ok || !outcome.level) return done(false, outcome.errors[0] ?? '导入失败');
                const errs = host.play.importLevel(outcome.level);
                if (errs.length) return done(false, errs[0] ?? '校验失败');
                host.phase.resetTo('play');
                this.cancelPageFx();
                host.emitOverlay(false);
                done(true, outcome.level.name);
            },
            (e: unknown) => done(false, String((e as { message?: string })?.message ?? e)),
        );
    }
}
