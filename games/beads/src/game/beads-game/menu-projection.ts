/**
 * 菜单/选关投影（协作模块）——大关三态、完成进度、陈列关、墙表与跨章闸门的**纯归约**。
 * 自 `beads-shell.ts` 同名私有方法逐行搬出（TODO-11），只把 `this.play.*` / `this._wallBaseLevels`
 * 换成入参；**不重排、不改算式**。`_arcSeqLabel` / 门票缓存 / `_refreshArcGate` 仍留壳内
 * （前者复用字符串缓存、后两者写 `_viewData`），本模块零实例状态、零新增热路径分配。
 */
import { ARCS } from '../../config/arcs.js';
import { STAR_MAX, WALL_CAPACITY } from '../../config/tuning.js';
import type { BeadsLevelRaw } from '../../config/levels-data.js';
import type { MetaBossState } from '../../view/meta-types.js';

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
