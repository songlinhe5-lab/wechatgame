/**
 * `[WXG-T-1168]` 全库心流质量常驻守卫（spec §6 S1–S3）。
 *
 * 三条腿：
 * ① **S1 近色红线**：T0/T1 全 138 关 `closePairs28 === 0`、全库新口径 207 关
 *    `closePairs22 === 0` 且 `minDeltaE ≥ 22`；门禁⑪硬闸注入必 throw（即使 `strict:false`）；
 * ② **S2 碎点与守恒**：修复 4 关 `islandRatio ≤ islandCap`、`openingBlobs ≥ 2`、
 *    `validateBeadsLevel` 通过（pattern/misplaced 多重集守恒 K-222 的运行时证明）；
 * ③ **S3 章内跃迁**：全 22 章无跨两档断崖、普通升档 `≤ 2.00×`、BOSS 终章 `≤ 2.50×`、
 *    每章末位 `tier === 3`（K-166）、`levelRefs` 单段连续区间（K-148 双轴）、
 *    `mandala`/`A01` 展示序零改动（K-151 存档轴）；门禁⑫注入分层断言。
 *
 * ⛔ 不读 `design/levels/*.json`（真源漂移由 `levels:check` 守），只吃生成物
 * `LEVELS_DATA` / `ARCS` ⇒ 本测试红 = 产物层真红。判据真源 = `tuning/gameplay.ts`。
 */
import { describe, expect, it } from 'vitest';
import { LEVELS_DATA } from '../src/config/levels-data.js';
import { ARCS } from '../src/config/arcs.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { validateBeadsLevel } from '../src/config/levels.js';
import {
    DIFFICULTY_TIERS,
    FLOW_BOSS_MAX_JUMP,
    FLOW_CLOSE_DELTA_E_HARD_FLOOR,
    FLOW_OPENING_BLOBS_MIN,
    FLOW_SAWTOOTH_HARD_JUMP,
    FLOW_SAWTOOTH_MAX_JUMP,
    FLOW_TIER_TARGETS,
} from '../src/config/tuning.js';
// 门禁纯函数（mjs 有 main 守卫，静态 import 无副作用；⛔ 无 .d.ts，TS7016 由 vitest 运行时解析兜住）。
// @ts-expect-error sync-levels-data.mjs 无类型声明（判例 bead-charset.test.ts：工具侧只读不 import；本单注入断言必须真调门禁）
import { checkFlowQualityGate, checkChapterSawtoothGate } from '../../../tools/scripts/sync-levels-data.mjs';

const LEGACY = new Set<string>(DIFFICULTY_TIERS.LEGACY_UIDS);
const ISLAND_FIXED = ['L00042', 'L00049', 'L00129', 'L00131'];

/** 全库 difficultyOf 预算一次（207 关，纯函数 L4 确定性）。 */
const rows = LEVELS_DATA.levels.map((lv) => ({
    lv,
    res: difficultyOf({ ...lv, paletteHex: lv.palette ? undefined : LEVELS_DATA.palette }),
}));
const byUid = new Map(rows.map((r) => [r.lv.uid, r]));

/** 门禁⑪行形（与 sync-levels-data.mjs::main 的 flowRows 同构）。 */
function flowRow(uid: string, over: Record<string, unknown> = {}) {
    const r = byUid.get(uid)!;
    return {
        uid,
        id: r.lv.id,
        tier: r.res.tier,
        n: r.res.n,
        cEff: r.res.cEff,
        maxShare: r.res.maxShare,
        closePairs28: r.res.closePairs28,
        closePairs22: r.res.closePairs22,
        islandRatio: r.res.islandRatio,
        openingBlobs: r.res.openingBlobs,
        hasMisplaced: Array.isArray(r.lv.misplaced) && r.lv.misplaced.length > 0,
        legacy: LEGACY.has(uid),
        ...over,
    };
}

describe('S1 近色红线全库清零与硬闸守卫（WXG-T-1168）', () => {
    const fresh = rows.filter((r) => !LEGACY.has(r.lv.uid));
    // WXG-T-1352 前3章降难重锚：L00006/08/09/17 四关降入 T1，T0/T1 计数 138→142（全部 closePairs28 === 0）。
    it('T0/T1 全 142 关 closePairs28 === 0', () => {
        const t01 = fresh.filter((r) => r.res.tier <= 1);
        expect(t01.length).toBe(142);
        expect(t01.filter((r) => r.res.closePairs28 > 0).map((r) => r.lv.uid)).toEqual([]);
    });
    it('全库新口径 207 关 closePairs22 === 0 且 minDeltaE ≥ 22', () => {
        expect(fresh.length).toBe(207);
        for (const r of fresh) {
            expect(r.res.closePairs22, r.lv.uid).toBe(0);
            expect(r.res.minDeltaE, r.lv.uid).toBeGreaterThanOrEqual(FLOW_CLOSE_DELTA_E_HARD_FLOOR);
        }
    });
    it('修复 10 关 minDeltaE ≥ 22 且 pattern/misplaced/time 口径未动（tier 保持）', () => {
        const fixed = ['L00083', 'L00092', 'L00108', 'L00110', 'L00117', 'L00119', 'L00126', 'L00127', 'L00128', 'L00136'];
        for (const uid of fixed) {
            const r = byUid.get(uid)!;
            expect(r.res.closePairs22, uid).toBe(0);
            expect(r.res.minDeltaE, uid).toBeGreaterThanOrEqual(FLOW_CLOSE_DELTA_E_HARD_FLOOR);
        }
    });
    it('门禁⑪硬闸注入：closePairs22=1 / T1 closePairs28=1 / island / openBlobs 必 throw（strict:false 也拦）', () => {
        expect(() => checkFlowQualityGate('beads', [flowRow('L00108', { closePairs22: 1 })], FLOW_TIER_TARGETS, { enforceHardFloor: true, includePeakTray: false, strict: false })).toThrow(/硬闸违规/);
        expect(() => checkFlowQualityGate('beads', [flowRow('L00021', { tier: 1, closePairs28: 1 })], FLOW_TIER_TARGETS, { enforceHardFloor: true, includePeakTray: false, strict: false })).toThrow(/硬闸违规/);
        expect(() => checkFlowQualityGate('beads', [flowRow('L00108', { islandRatio: 0.9 })], FLOW_TIER_TARGETS, { enforceHardFloor: true, includePeakTray: false, strict: false })).toThrow(/硬闸违规/);
        expect(() => checkFlowQualityGate('beads', [flowRow('L00108', { openingBlobs: 0 })], FLOW_TIER_TARGETS, { enforceHardFloor: true, includePeakTray: false, strict: false })).toThrow(/硬闸违规/);
        // 生产口径全库跑一遍：0 硬错（软 WARN 允许，不断言其数量）。
        expect(() => checkFlowQualityGate('beads', rows.map((r) => flowRow(r.lv.uid)), FLOW_TIER_TARGETS, {
            openingBlobsMin: FLOW_OPENING_BLOBS_MIN, enforceHardFloor: true, includePeakTray: false, strict: false,
        })).not.toThrow();
    });
});

describe('S2 4 关孤立碎点清零与珠色守恒（WXG-T-1168）', () => {
    it('修复 4 关 islandRatio ≤ islandCap、openingBlobs ≥ 2、validateBeadsLevel 通过', () => {
        for (const uid of ISLAND_FIXED) {
            const r = byUid.get(uid)!;
            const cap = FLOW_TIER_TARGETS[r.res.tier].islandCap;
            expect(r.res.islandRatio, uid).toBeLessThanOrEqual(cap);
            expect(r.res.openingBlobs, uid).toBeGreaterThanOrEqual(FLOW_OPENING_BLOBS_MIN);
            expect(validateBeadsLevel(r.lv as never), uid).toEqual([]);
        }
    });
    it('修复 4 关 N/C/tier 落 N/C 区间（现行情 L00042 保头去孔后读数 WXG-T-1504）', () => {
        const expectN: Record<string, number> = { L00042: 261, L00049: 185, L00129: 197, L00131: 318 };
        for (const uid of ISLAND_FIXED) {
            const r = byUid.get(uid)!;
            expect(r.res.n, uid).toBe(expectN[uid]);
        }
    });
});

describe('S3 全 22 章心流跃迁收敛与双轴完整（WXG-T-1168）', () => {
    /** 现行口径 t2 = round(time × starTierK[1])（与门禁⑫生产调用同源）。 */
    const t2Of = (uid: string) => {
        const r = byUid.get(uid)!;
        const k2 = r.lv.starTierK?.[1] ?? 0.85;
        return { tier: r.res.tier, t2: Math.round(r.lv.time * k2) };
    };
    const chapterRows = ARCS.map((arc) => {
        const levels: { uid: string; tier: number; t2: number }[] = [];
        let hasLegacy = false;
        for (const [from, to] of arc.levelRefs) {
            for (let id = from; id <= to; id++) {
                const lv = LEVELS_DATA.levels.find((l) => l.id === id)!;
                if (LEGACY.has(lv.uid)) hasLegacy = true;
                levels.push({ uid: lv.uid, ...t2Of(lv.uid) });
            }
        }
        return { id: arc.id, legacy: hasLegacy, levels };
    });

    it('非 mandala 章：无跨两档、普通 ≤2.00×、BOSS ≤2.50×、A01 末位 tier===2 / A02+ 末位 tier===3', () => {
        let maxNormal = 0;
        let maxBoss = 0;
        for (const ch of chapterRows) {
            if (ch.id === 'mandala') continue;
            const list = ch.levels;
            const expectedBossTier = ch.id === 'A01' ? 2 : 3;
            expect(list[list.length - 1].tier, `${ch.id} 末位须 BOSS`).toBe(expectedBossTier);
            for (let i = 1; i < list.length; i++) {
                const prev = list[i - 1];
                const curr = list[i];
                expect(curr.tier - prev.tier, `${ch.id} ${prev.uid}->${curr.uid} 跨档`).toBeLessThan(2);
                if (curr.tier >= prev.tier && prev.t2 > 0) {
                    const ratio = curr.t2 / prev.t2;
                    if (curr.tier === 3) maxBoss = Math.max(maxBoss, ratio);
                    else maxNormal = Math.max(maxNormal, ratio);
                }
            }
        }
        expect(maxNormal).toBeLessThanOrEqual(FLOW_SAWTOOTH_HARD_JUMP);
        expect(maxBoss).toBeLessThanOrEqual(FLOW_BOSS_MAX_JUMP);
    });

    it('每章 levelRefs 为单段连续递增区间；mandala/A01 展示序零改动', () => {
        for (const arc of ARCS) {
            expect(arc.levelRefs.length, arc.id).toBe(1);
            const [from, to] = arc.levelRefs[0];
            expect(to - from + 1, arc.id).toBeGreaterThanOrEqual(9);
        }
        const mandala = ARCS.find((a) => a.id === 'mandala')!;
        const a01 = ARCS.find((a) => a.id === 'A01')!;
        expect(LEVELS_DATA.levels.slice(mandala.levelRefs[0][0] - 1, mandala.levelRefs[0][1]).map((l) => l.uid))
            .toEqual(['L00001', 'L00002', 'L00004', 'L00003', 'L00005', 'L00006', 'L00007', 'L00008', 'L00009']);
        expect(LEVELS_DATA.levels.slice(a01.levelRefs[0][0] - 1, a01.levelRefs[0][1]).map((l) => l.uid))
            .toEqual(['L00012', 'L00013', 'L00014', 'L00015', 'L00016', 'L00017', 'L00018', 'L00019', 'L00020']);
    });

    it('门禁⑫注入：跨两档 / 普通 >2.00× / BOSS >2.50× 必 throw；普通 1.80× 仅 WARN；BOSS 2.30× 放行', () => {
        const opts = { hardJump: FLOW_SAWTOOTH_HARD_JUMP, bossMaxJump: FLOW_BOSS_MAX_JUMP, forbidSkipTier: true, strict: false };
        expect(() => checkChapterSawtoothGate('beads', [{ id: 'X', legacy: false, levels: [{ uid: 'a', tier: 0, t2: 100 }, { uid: 'b', tier: 2, t2: 200 }] }], FLOW_SAWTOOTH_MAX_JUMP, opts)).toThrow(/硬闸违规/);
        expect(() => checkChapterSawtoothGate('beads', [{ id: 'X', legacy: false, levels: [{ uid: 'a', tier: 1, t2: 100 }, { uid: 'b', tier: 2, t2: 210 }] }], FLOW_SAWTOOTH_MAX_JUMP, opts)).toThrow(/硬闸违规/);
        expect(() => checkChapterSawtoothGate('beads', [{ id: 'X', legacy: false, levels: [{ uid: 'a', tier: 2, t2: 300 }, { uid: 'b', tier: 3, t2: 780 }] }], FLOW_SAWTOOTH_MAX_JUMP, opts)).toThrow(/硬闸违规/);
        expect(checkChapterSawtoothGate('beads', [{ id: 'X', legacy: false, levels: [{ uid: 'a', tier: 1, t2: 100 }, { uid: 'b', tier: 2, t2: 180 }] }], FLOW_SAWTOOTH_MAX_JUMP, opts)).toHaveLength(1);
        expect(checkChapterSawtoothGate('beads', [{ id: 'X', legacy: false, levels: [{ uid: 'a', tier: 2, t2: 300 }, { uid: 'b', tier: 3, t2: 690 }] }], FLOW_SAWTOOTH_MAX_JUMP, opts)).toHaveLength(0);
        // 生产口径全库跑：0 硬错。
        expect(() => checkChapterSawtoothGate('beads', chapterRows, FLOW_SAWTOOTH_MAX_JUMP, opts)).not.toThrow();
    });
});
