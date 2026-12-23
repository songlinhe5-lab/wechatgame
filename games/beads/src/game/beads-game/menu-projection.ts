/**
 * 菜单/选关投影（协作模块）——大关三态、完成进度、陈列关、墙表与跨章闸门的**纯归约**
 * + `MenuProjection` 服务对象（墙表/门票/走马灯三组缓存与归约，WXG-T-1193 · TODO-11）。
 * 自 `beads-shell.ts` 同名私有方法逐行搬出，只把 `this.play.*` / `this._wallBaseLevels`
 * 换成入参；**不重排、不改算式**。shell 只留路由与扣心闸门；本模块零新增热路径分配。
 */
import { ARC_OPEN_MAX, ARCS } from '../../config/arcs.js';
import { COPY_TOKENS } from '../../config/copy-tokens.js';
import { STAR_MAX } from '../../config/tuning/gameplay-scoring.js';
import { DIFFICULTY_TIERS } from '../../config/tuning/gameplay-tiers.js';
import { WALL_CAPACITY } from '../../config/tuning/menu-wall.js';

import type { BeadsLevelRaw } from '../../config/data-contract.js';
import type { MetaBossState } from '../../view/meta-types.js';
import { arcEntryTicket, emptyArcTicketResult, type ArcTicketResult } from '../../systems/arc-ticket.js';
import { difficultyOf } from '../difficulty.js';

/**
 * `slot → levelIndex` = **本大关清单展开**（EP13-S2，`tls §4` 注 A：只换集合来源）：
 * 大关行的 `levelRefs`（1-based 连续区间）逐区间展开为 0-based 关索引，按区间书写序排列；
 * 截断到 `WALL_CAPACITY`（本版 9 ≤ 12 ⇒ 不触发溢出；清单短于容量 ⇒ 空槽由视图读成
 * `undefined` ⇒ 画空槽、零事件）。大关页无实体（空橱窗页）或清单为空 ⇒ 空表（R12 空态）。
 */
export function rebuildWallSlots(arc: number, levelCount: number): readonly number[] {
    const slots: number[] = [];
    const refs = ARCS[arc]?.levelRefs;
    if (!refs) return slots;
    for (let r = 0; r < refs.length; r++) {
        const [from, to] = refs[r]!;
        for (let lv = from; lv <= to && slots.length < WALL_CAPACITY && lv <= levelCount; lv++) slots.push(lv - 1);
    }
    return slots;
}

/**
 * 按已定陈列序取关卡本体。基准表外的项（beads-studio 导入的追加关）在 shell 可见面内
 * **无 raw** ⇒ `undefined` ⇒ 视图该格回落编号占位。
 */
export function rebuildWallLevels(
    base: readonly BeadsLevelRaw[],
    slots: readonly number[],
): readonly (BeadsLevelRaw | undefined)[] {
    const out: (BeadsLevelRaw | undefined)[] = [];
    for (let s = 0; s < slots.length; s++) out.push(base[slots[s]!]);
    return out;
}

/** 大关收尾关（`levelRefs` 末区间 `to`，1-based）→ 关卡本体；越界/空表 ⇒ `undefined`。 */
export function arcBossLevel(arcIdx: number, base: readonly BeadsLevelRaw[]): BeadsLevelRaw | undefined {
    const refs = ARCS[arcIdx]?.levelRefs;
    if (!refs) return undefined;
    const last = refs[refs.length - 1]!;
    return base[last[1] - 1];
}

/**
 * `[WXG-T-913]` 走马灯陈列关 = **该大关解锁范围内第一个 0 星关**（与选关高亮 T-912 同口径）：
 * 推到哪一关就展示哪一关。本大关全通 / 尚未解锁 ⇒ 回落大关收尾关（boss，保底展示该章作品）。
 * 只读星账原始引用 + 解锁位，单趟整数、零分配（每帧两页 × ≤9 关）。
 */
export function arcShowcaseLevel(
    arcIdx: number,
    stars: readonly number[],
    levelCount: number,
    maxUnlocked: number,
    base: readonly BeadsLevelRaw[],
): BeadsLevelRaw | undefined {
    const refs = ARCS[arcIdx]?.levelRefs;
    if (!refs) return undefined;
    for (let r = 0; r < refs.length; r++) {
        const range = refs[r]!;
        for (let lv = range[0]; lv <= range[1] && lv <= levelCount && lv <= maxUnlocked; lv++) {
            if ((stars[lv - 1] ?? 0) === 0) return base[lv - 1];
        }
    }
    return arcBossLevel(arcIdx, base);
}

/**
 * 大关状态归约（`tls §8.2 TODO-6` 已裁 = 甲，只换数据源）：
 * 任一关可进未通 ⇒ `pushing`；全通关 ⇒ `cleared`；全满星 ⇒ `fullstar`（`[WXG-T-579]`）；
 * 一关未开 ⇒ `locked`；空清单 ⇒ `undefined`（R12）。单趟整数循环、零分配。
 */
export function arcState(
    arcIdx: number,
    stars: readonly number[],
    levelCount: number,
    maxUnlocked: number,
): MetaBossState | undefined {
    const refs = ARCS[arcIdx]?.levelRefs;
    if (!refs) return undefined;
    let anyLevel = false;
    let anyUnlocked = false;
    let allCleared = true;
    let allFullStar = true;
    for (let r = 0; r < refs.length; r++) {
        const range = refs[r]!;
        for (let lv = range[0]; lv <= range[1] && lv <= levelCount; lv++) {
            anyLevel = true;
            if (lv <= maxUnlocked) anyUnlocked = true;
            const got = stars[lv - 1] ?? 0;
            if (got <= 0) allCleared = false;
            if (got < STAR_MAX) allFullStar = false;
        }
    }
    if (!anyLevel) return undefined;
    if (!anyUnlocked) return 'locked';
    if (allFullStar) return 'fullstar';
    return allCleared ? 'cleared' : 'pushing';
}

/**
 * `[2026-11-20 · WXG-T-1006]` 大关完成进度（0..1）= **已通关小关 / 总小关**（星账 > 0 即算通关）。
 * 单趟整数、零分配；空表 ⇒ 0。
 */
export function arcProgress(arcIdx: number, stars: readonly number[], levelCount: number): number {
    const refs = ARCS[arcIdx]?.levelRefs;
    if (!refs) return 0;
    let done = 0;
    let total = 0;
    for (let r = 0; r < refs.length; r++) {
        const range = refs[r]!;
        for (let lv = range[0]; lv <= range[1] && lv <= levelCount; lv++) {
            total += 1;
            if ((stars[lv - 1] ?? 0) > 0) done += 1;
        }
    }
    return total === 0 ? 0 : done / total;
}

/** 关索引 → 所属大关下标（`levelRefs` 1-based 区间）；无归属 ⇒ `-1`（数据异常，⛔ 猜）。 */
export function arcIndexOfLevel(index: number): number {
    const lv = index + 1;
    for (let a = 0; a < ARCS.length; a += 1) {
        const refs = ARCS[a]?.levelRefs;
        if (!refs) continue;
        for (let r = 0; r < refs.length; r += 1) {
            const range = refs[r]!;
            if (lv >= range[0] && lv <= range[1]) return a;
        }
    }
    return -1;
}

/**
 * 跨章推进闸门（传给 `BeadsGame.canAdvanceAcrossArc`）：门票**只在章界那一刻**参与解锁位推进。
 * - 同章 / 无归属（dev 导入关）/ 非相邻跨章 ⇒ 放行（闸门只守相邻章界，⛔ 兜数据异常）；
 * - 相邻跨章（`to` = 下一章首关）⇒ 目标章门票（= 上一章全通关且累计星达标）。
 */
export function canAdvanceAcrossArc(
    fromIndex: number,
    toIndex: number,
    ticketSatisfied: (arc: number) => boolean,
): boolean {
    const fromArc = arcIndexOfLevel(fromIndex);
    const toArc = arcIndexOfLevel(toIndex);
    if (fromArc < 0 || toArc < 0 || fromArc === toArc) return true;
    if (toArc !== fromArc + 1) return true;
    return ticketSatisfied(toArc);
}

/** 投影所需的最小 play 只读面（结构接口，⛔ 引 `BeadsGame` 类型防循环依赖）。 */
export interface MenuProjectionPlay {
    readonly levelCount: number;
    readonly levelIndex: number;
    readonly maxUnlockedLevel: number;
    readonly starsByLevelRaw: readonly number[];
}

/** 门票闸门写入的视图三 primitive（shell 的 `_viewData` 结构子集；L5：视图只渲染、⛔ 二次推导）。 */
export interface ArcGateView {
    arcTicketOpen: boolean;
    arcStarGot: number | undefined;
    arcStarNeed: number | undefined;
}

export interface MenuProjectionOptions {
    /** 陈列序基准表引用（与 play 构造式 `options.levels ?? LEVELS` 逐字同表达式，构造期取一次）。 */
    baseLevels: readonly BeadsLevelRaw[];
    play: MenuProjectionPlay;
    view: ArcGateView;
    /** `[WXG-T-920]` Debug 全解锁（shell `_debugAllowed ∧ play.debugPlaytest` 的合成口径，惰性读）。 */
    isDebugUnlockAll: () => boolean;
}

/**
 * `[WXG-T-1193 · arch-review TODO-11]` 菜单投影服务对象：**墙表 / 门票 / 走马灯三组缓存与归约**
 * 自 shell 逐行下沉（判据、缓存键、写入时序与旧私有方法一致，行为零变化）。
 * shell 只留路由与扣心闸门；`refreshArcGate` 仍写 shell 传入的 `view` 三 primitive（非每帧，
 * 只在墙表重建 / 开选关页 / 页位落定 / Debug 切换四类事件时刻）。
 */
export class MenuProjection {
    private readonly _base: readonly BeadsLevelRaw[];
    private readonly _play: MenuProjectionPlay;
    private readonly _view: ArcGateView;
    private readonly _isDebugUnlockAll: () => boolean;
    /** `slot → levelIndex` 缓存（一次性构建，⛔ 不在每帧路径 sort/map/filter）。 */
    private _wallSlots: readonly number[] = [];
    /** `slot → 关卡本体` 缓存（与 {@link _wallSlots} **同批同序同长**重建）。 */
    private _wallLevels: readonly (BeadsLevelRaw | undefined)[] = [];
    /** `[WXG-T-1179]` `slot → 难/超难角标文案` 缓存（与 {@link _wallSlots} 同批重建，⛔ 每帧）。 */
    private _wallTierBadges: readonly (string | undefined)[] = [];
    /** 缓存失效键：关表长度（`importLevel` 追加 ⇒ 计数变 ⇒ 重建）。 */
    private _wallKeyCount = -1;
    /** 同上，缓存失效键之二 = 当前大关页（切大关 ⇔ 换清单）。 */
    private _wallKeyArc = -1;
    /**
     * `[WXG-T-345]` S-4 门票闸门的复用出参 + 「上一章清单」缓存（0-based 关下标）。
     * `[WXG-T-920]` 另加**解锁前沿**消费（`unlockedFrontier`），该腿只在「章首 > 推进位」时触发。
     */
    private readonly _arcTicket: ArcTicketResult = emptyArcTicketResult();
    private readonly _arcPrevSlots: number[] = [];
    private _arcPrevArc = -1;
    private _arcPrevCount = -1;
    /** 「该章存在上一章」（首章 ⇒ false ⇒ 门票恒开、进度件不创建）。 */
    private _arcPrevPresent = false;
    /** 进度件当前口径所属大关页（`-1` = 尚未算过）；只在页位变号时重算（WXG-T-346）。 */
    private _gateArc = -1;
    /** `[WXG-T-914 → T-1044 → T-1047 → T-1054]` 木牌第二行双槽字符串缓存（数值签名复用）。 */
    private readonly _arcSeqSlots = [
        { idx: -1, got: -1, total: -1, cleared: -1, gate: -1, open: false, unlocked: false, pushing: false, seq: -1, text: undefined as string | undefined },
        { idx: -1, got: -1, total: -1, cleared: -1, gate: -1, open: false, unlocked: false, pushing: false, seq: -1, text: undefined as string | undefined },
    ];

    constructor(options: MenuProjectionOptions) {
        this._base = options.baseLevels;
        this._play = options.play;
        this._view = options.view;
        this._isDebugUnlockAll = options.isDebugUnlockAll;
    }

    /**
     * 作品墙陈列序（EP12-S6 Deliverable 2/6）：返回**缓存引用**，命中缓存时零分配、零排序。
     * 失效键 = `play.levelCount` ∪ **当前大关页**（EP13-S2：关表变长、或 `levels` 页切大关 ⇒ 清单变）。
     * ⚠ 同批产出 `slot → 关卡引用`（`_wallLevels`）⇒ 两表永远同步，不存在第二份失效键。
     * @param levelsArc 当前选关页大关（失效键之二）。
     * @param gateArc 门票重算口径页（菜单态 = 橱窗当前页，选关态 = `levelsArc`；shell 侧算好下传）。
     */
    wallSlotsFor(levelsArc: number, gateArc: number): readonly number[] {
        const n = this._play.levelCount;
        if (n !== this._wallKeyCount || levelsArc !== this._wallKeyArc) {
            this._wallSlots = rebuildWallSlots(levelsArc, n);
            this._wallLevels = rebuildWallLevels(this._base, this._wallSlots);
            // `[WXG-T-1179]` 角标表随墙序同批重建（仅本分支，⛔ 每帧）；tier≥2 才挂档名。
            this._wallTierBadges = this._wallLevels.map(lv => {
                if (!lv) return undefined;
                const t = difficultyOf(lv).tier;
                return t >= 2 ? DIFFICULTY_TIERS.LABELS[t] : undefined;
            });
            this._wallKeyCount = n;
            this._wallKeyArc = levelsArc;
            // S-4：换页 / 关表变长 ⇒ 门票与 n/N 同批重算（非每帧：只在重建分支）。
            // `[WXG-T-490]` 菜单态（overlay `none`）取**橱窗当前页**而非 `levelsArc`（后者在菜单下 =
            // 上次开选关的页/默认 0）⇒ 与 {@link refreshArcGateOnMenuPage}（WXG-T-346 裁定）同口径。
            // 旧行为：开机落在章 2 页 ⇒ 首帧绘制走本重建腿拿 `levelsArc` 把木牌 n/N 擦成
            // `undefined`（下一帧才自纠 ⇒ 实际为一帧错值，测试可捕）。
            this.refreshArcGate(gateArc);
        }
        return this._wallSlots;
    }

    /** `slot → 关卡引用`（先走 {@link wallSlotsFor} 的同批重建，再取缓存引用 ⇒ 每帧零分配）。 */
    wallLevelsFor(levelsArc: number, gateArc: number): readonly (BeadsLevelRaw | undefined)[] {
        this.wallSlotsFor(levelsArc, gateArc);
        return this._wallLevels;
    }

    /** `[WXG-T-1179]` 槽位 → 角标（与 {@link wallSlotsFor} 同批缓存；读前先走一次重建检查）。 */
    get wallTierBadges(): readonly (string | undefined)[] {
        return this._wallTierBadges;
    }

    /** 大关收尾关（`levelRefs` 末区间 `to`，1-based）→ 关卡本体；越界/空表 ⇒ `undefined`。 */
    arcBossLevel(arcIdx: number): BeadsLevelRaw | undefined {
        return arcBossLevel(arcIdx, this._base);
    }

    /**
     * `[WXG-T-913]` 走马灯陈列关 = **该大关解锁范围内第一个 0 星关**（与选关高亮 T-912 同口径）。
     * 本大关全通 / 尚未解锁 ⇒ 回落大关收尾关（boss，保底展示该章作品）。
     */
    arcShowcaseLevel(arcIdx: number): BeadsLevelRaw | undefined {
        // `[WXG-T-920]` 解锁 = `unlockedFrontier`（门票成立 ⇒ 章首必已解锁）。
        return arcShowcaseLevel(arcIdx, this._play.starsByLevelRaw, this._play.levelCount, this.unlockedFrontier(arcIdx), this._base);
    }

    /** 大关状态归约（`tls §8.2 TODO-6` 已裁 = 甲，只换数据源）：单趟整数循环、零分配。 */
    arcState(arcIdx: number): MetaBossState | undefined {
        // `[WXG-T-920]` 解锁 = `unlockedFrontier`（门票成立 ⇒ 章首必已解锁，单一判据）。
        return arcState(arcIdx, this._play.starsByLevelRaw, this._play.levelCount, this.unlockedFrontier(arcIdx));
    }

    /** `[2026-11-20 · WXG-T-1006]` 大关完成进度（0..1）= 已通关小关 / 总小关；空表 ⇒ 0。 */
    arcProgress(arcIdx: number): number {
        return arcProgress(arcIdx, this._play.starsByLevelRaw, this._play.levelCount);
    }

    /**
     * `[WXG-T-920]` **有效解锁前沿 = 「解锁」的唯一判据**（用户 2026-11-12 令：
     * 「门票成立 ⇒ 章首关解锁一定成立」）。判据收拢在此一处，⛔ 各消费腿不再各写一套。
     * 未跨章界 ⇒ 零额外开销（不调门票归约）；跨章界 ⇒ 复用缓存出参（O(上一章槽数)、零分配）。
     */
    unlockedFrontier(arc: number): number {
        if (this._isDebugUnlockAll()) return this._play.levelCount;
        const max = this._play.maxUnlockedLevel;
        const first = ARCS[arc]?.levelRefs[0]?.[0];
        if (first === undefined || first <= max) return max;
        return this._arcTicketSatisfied(arc).satisfied ? Math.min(first, this._play.levelCount) : max;
    }

    /**
     * `[WXG-T-345]` S-4 **章门票闸门 + 只读告知件的唯一计算点**（ADR-0034 §6 S-4 行）。
     * 调用点 = 墙表重建 / 开选关页（两入口）/ 走马灯页位落定 / Debug 全解锁切换 —— **⛔ 每帧重算**。
     * 结果写进 `view` 的三个 primitive（视图只渲染、⛔ 二次推导，L5）。
     */
    refreshArcGate(arc: number): void {
        const ticket = this._arcTicketSatisfied(arc);
        // 入口开 = **章首关已解锁**（`unlockedFrontier` 同一判据的展开式：门票成立 ⇒ 章首必已解锁；
        // 棘轮：推进位已越过章首 ⇒ 入口已得、内容再变也不回收，I7 / §8-20）。
        // 空橱窗页（无 ARCS 行）⇒ `?? 1` ⇒ 不锁（该页无实体，R13 零事件）。
        const open = this._arcGateOpen(arc, ticket);
        const show = !open && ticket.total > 0;
        this._view.arcTicketOpen = open;
        this._view.arcStarGot = show ? ticket.starSum : undefined;
        this._view.arcStarNeed = show ? ticket.gate : undefined;
        // `[WXG-T-1043 → T-1054]` 下一章差星预告知退场（用户 2026-11-24 令「去掉」）：
        // 缺口信息保留在木牌第二行 `下关差 X★`（`arcSeqLabel`），⛔ 另立胶囊条。
        this._gateArc = arc;
    }

    /**
     * `[WXG-T-346 取证补漏]` 走马灯页位落定 ⇒ 进度件跟着**当前页**走。
     * 比较只读一个 int（零分配），归约仍只在变号时发生。
     * @param menuOffset 走马灯当前页（`_menu.offset`）。
     * @param onMenuPage 是否菜单态（`overlay === 'none'`；选关页内不跟页位走）。
     */
    refreshArcGateOnMenuPage(menuOffset: number, onMenuPage: boolean): void {
        if (!onMenuPage) return;
        if (menuOffset === this._gateArc) return;
        this.refreshArcGate(menuOffset);
    }

    /**
     * `[WXG-T-490]` 起点页 = 续玩关（`play.levelIndex`，即主钮真实目标）所属大关页；
     * 无归属（dev 导入关 = `-1`）⇒ 首页兜底（⛔ 猜页）。
     * `[WXG-T-1039 → T-1043 甲]` 续玩位 = 章末关且有下一章：门票**已达成** ⇒ 落下一章页；
     * 门票**未达** ⇒ **停在上一章 T 页**（用户 2026-11-24 裁「提示放在第一时间看到」）。
     */
    startArcPage(): number {
        const arc = arcIndexOfLevel(this._play.levelIndex);
        if (arc < 0) return 0;
        const refs = ARCS[arc]?.levelRefs;
        const next = arc + 1;
        if (next < ARCS.length && refs !== undefined && refs[refs.length - 1]![1] === this._play.levelIndex + 1) {
            return this._arcGateOpen(next) ? next : arc;
        }
        return arc;
    }

    /**
     * 跨章推进闸门（传给 `BeadsGame.canAdvanceAcrossArc`）：门票**只在章界那一刻**参与解锁位推进。
     * - 同章 / 无归属（dev 导入关）/ 非相邻跨章 ⇒ 放行（闸门只守相邻章界，⛔ 兜数据异常）；
     * - 相邻跨章（`to` = 下一章首关）⇒ 目标章门票（= 上一章全通关且累计星达标）。
     */
    canAdvanceAcrossArc(fromIndex: number, toIndex: number): boolean {
        return canAdvanceAcrossArc(fromIndex, toIndex, (arc) => this._arcTicketSatisfied(arc).satisfied);
    }

    /**
     * `[WXG-T-1043]` 章入口是否开 = 门票成立 ∨ 棘轮已越过章首。
     * 与 `refreshArcGate` / `startArcPage` **同一判据**，⛔ 两处各写一份。
     */
    private _arcGateOpen(arc: number, ticket?: ArcTicketResult): boolean {
        if (this._isDebugUnlockAll()) return true;
        const t = ticket ?? this._arcTicketSatisfied(arc);
        const firstLevel = ARCS[arc]?.levelRefs[0]?.[0] ?? 1;
        return t.satisfied || this._play.maxUnlockedLevel >= firstLevel;
    }

    /**
     * 归约「第 `arc` 章的门票」= **上一章清单** × 展平星账（首章 ⇒ 无前置 ⇒ 放行），
     * 委托纯函数 {@link arcEntryTicket}（DEC-8 判据源隔离）；结果写进复用出参，零分配。
     */
    private _arcTicketSatisfied(arc: number): ArcTicketResult {
        const hasPrev = this._prepareArcPrev(arc);
        return arcEntryTicket(this._play.starsByLevelRaw, hasPrev ? this._arcPrevSlots : undefined, this._arcTicket);
    }

    /**
     * 确保 {@link _arcPrevSlots} = 第 `arc` 章的**上一章**清单（0-based，`levelRefs` 展开）；
     * 返回「存在上一章」。缓存键 = (arc, 关表长)（导入追加关 ⇒ 重建；非热路径）。
     * ⚠ 只看区间（章清单的**位置事实**），不读章 id（M-16）。
     */
    private _prepareArcPrev(arc: number): boolean {
        const levelCount = this._play.levelCount;
        if (arc === this._arcPrevArc && levelCount === this._arcPrevCount) return this._arcPrevPresent;
        this._arcPrevArc = arc;
        this._arcPrevCount = levelCount;
        this._arcPrevSlots.length = 0;
        const refs = arc > 0 ? ARCS[arc - 1]?.levelRefs : undefined;
        if (refs) {
            for (let r = 0; r < refs.length; r += 1) {
                const range = refs[r]!;
                for (let lv = range[0]; lv <= range[1] && lv <= levelCount; lv += 1) this._arcPrevSlots.push(lv - 1);
            }
        }
        this._arcPrevPresent = refs !== undefined;
        return this._arcPrevPresent;
    }

    /**
     * `[WXG-T-914 → T-1044 → T-1047 → T-1054]` 木牌第二行按状态优先：
     * 整章未解锁 ⇒ `未开启`；有在推小关 ⇒ `第 N 关`（**大关内小关序号**，用户 2026-11-24 令）；
     * 本章全通 ∧ 下一大关未开 ⇒ `下关差 X★`；其余已开态 ⇒ `差 X★满星`，全满 ⇒ `全满星`。
     * ⛔ 不改门槛 / 存档 / 判据；⛔ 视图层自读星账。双槽按数值签名复用字符串 ⇒ 热路径零分配。
     */
    arcSeqLabel(arcIdx: number, slot: 0 | 1): string | undefined {
        const cache = this._arcSeqSlots[slot]!;
        const arc = ARCS[arcIdx];
        let got = 0;
        let total = 0;
        let cleared = 0;
        // `[WXG-T-1048 → T-1054]` 解锁范围内仍有 0★ 关 = 正在推的小关 ⇒ 木牌第二行「第 N 关」，
        // N = 该关在**大关内**的序号（⛔ 全局关号）。口径同 `arcShowcaseLevel`（第一个已解锁 0★ 关）；
        // ⛔ 不能用 showcase !== boss 判：章末关恰是首个 0★ 关时两者相同，仍是在推态。
        let pushing = false;
        let pushSeq = -1;
        let anyUnlocked = false;
        if (arc !== undefined) {
            const maxUnlocked = this.unlockedFrontier(arcIdx);
            const levelCount = this._play.levelCount;
            for (const [start, end] of arc.levelRefs) {
                for (let n = start; n <= end; n += 1) {
                    total += 1;
                    if (n <= levelCount && n <= maxUnlocked) anyUnlocked = true;
                    const raw = this._play.starsByLevelRaw[n - 1] ?? 0;
                    if (raw > 0) cleared += 1;
                    else if (n <= levelCount && n <= maxUnlocked && !pushing) { pushing = true; pushSeq = total; }
                    got += raw > STAR_MAX ? STAR_MAX : raw < 0 ? 0 : raw;
                }
            }
        }
        if (total === 0) return undefined; // 空 / 敬请期待页 ⇒ 视图照旧回落关序。
        const next = arcIdx + 1;
        const hasNext = next < ARC_OPEN_MAX && ARCS[next] !== undefined;
        const ticket = hasNext ? this._arcTicketSatisfied(next) : undefined;
        const gate = ticket === undefined ? 0 : ticket.gate;
        const open = ticket === undefined ? true : this._arcGateOpen(next, ticket);
        if (cache.idx === arcIdx && cache.got === got && cache.total === total
            && cache.cleared === cleared && cache.gate === gate && cache.open === open
            && cache.unlocked === anyUnlocked && cache.pushing === pushing && cache.seq === pushSeq) return cache.text;
        let text: string | undefined;
        if (!anyUnlocked) {
            text = COPY_TOKENS.plate_arc_locked_label;
        } else if (pushing) {
            text = `第 ${pushSeq} 关`; // 大关内序号（T-1054；⛔ 全局 id，那会让花间集首关显「第 10 关」）。
        } else if (hasNext && !open && cleared === total) {
            text = `下关差 ${Math.max(0, gate - got)}★`;
        } else {
            const remain = Math.max(0, total * STAR_MAX - got);
            text = remain === 0 ? '全满星' : `差 ${remain}★满星`;
        }
        cache.idx = arcIdx;
        cache.got = got;
        cache.total = total;
        cache.cleared = cleared;
        cache.gate = gate;
        cache.open = open;
        cache.unlocked = anyUnlocked;
        cache.pushing = pushing;
        cache.seq = pushSeq;
        cache.text = text;
        return text;
    }
}
