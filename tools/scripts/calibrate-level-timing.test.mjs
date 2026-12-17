#!/usr/bin/env node
/**
 * `[WXG-T-1180 / TODO-LV-04]` calibrate-level-timing.mjs 纯函数 selftest（node --test）。
 * 覆盖：中位数聚合、25%/15% 触发边界、n 规则三档、cap 越界计数、现役斜率解析、`--apply` 机械闸。
 * ⛔ 不写任何文件（闸用例只 spawn `--apply`，断言其在写盘前 exit 1）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    CAP_NORMAL_S,
    CAP_BOSS_S,
    aggregateSamples,
    capFeasibility,
    deriveProposedTimes,
    medianOf,
    mergeTAct,
    parseActiveSlopes,
    parseLevelTimeMax,
    thresholdVerdict,
    tierRateProposal,
} from './calibrate-level-timing.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// ── 中位数 / 聚合 ────────────────────────────────────────────────────────────

test('medianOf：奇/偶/空', () => {
    assert.equal(medianOf([3, 1, 2]), 2);
    assert.equal(medianOf([4, 1, 2, 3]), 2.5);
    assert.equal(medianOf([]), null);
});

test('aggregateSamples：首通中位数；失败/复刷/未注记/坏值不入', () => {
    const agg = aggregateSamples([
        { uid: 'L1', firstClear: true, tActS: 100, player: 'a' },
        { uid: 'L1', firstClear: true, tActS: 80, player: 'b' },
        { uid: 'L1', firstClear: true, tActS: 90, player: 'a' },
        { uid: 'L1', outcome: 'failed', firstClear: true, tActS: 300, player: 'c' }, // 截尾不入
        { uid: 'L2', firstClear: false, tActS: 50, player: 'a' },                     // 复刷不入
        { uid: 'L3', firstClear: null, tActS: 50, player: 'a' },                      // 未注记不入
        { uid: 'L4', firstClear: true, tActS: 0, player: 'a' },                       // 非正不入
        { uid: 'L5', firstClear: true, tActS: Number.NaN, player: 'a' },              // 非有限不入
        { uid: '', firstClear: true, tActS: 50, player: 'a' },                        // 空 uid 不入
        null,                                                                          // 坏行不入
    ]);
    assert.deepEqual(agg['L1'], { n: 3, players: ['a', 'b'], median: 90 });
    assert.equal(agg['L2'], undefined);
    assert.equal(agg['L3'], undefined);
    assert.deepEqual(aggregateSamples([]), {});
});

test('mergeTAct：台账中位数覆盖内嵌基线，未覆盖者保留', () => {
    const merged = mergeTAct({ L00012: 82, L00013: 86 }, { L00012: { n: 4, players: ['a', 'b'], median: 95 } });
    assert.equal(merged.L00012, 95);
    assert.equal(merged.L00013, 86);
});

// ── 阈值判定（§5.0.1-2）──────────────────────────────────────────────────────

test('thresholdVerdict：单关 25% 严格边界（=25% 不触发，>25% 触发）', () => {
    const levels = [
        { uid: 'A', oldT2: 100 }, // t_act 125 ⇒ dev +25%（不越）
        { uid: 'B', oldT2: 100 }, // t_act 125.1 ⇒ dev >25%（越）
    ];
    const v = thresholdVerdict({ A: 125, B: 125.1 }, levels);
    assert.equal(v.hits.length, 1);
    assert.equal(v.hits[0].uid, 'B');
    assert.equal(v.triggered, true); // 有 hit 即触发
});

test('thresholdVerdict：全池均值 15% 严格边界 + 历史判例（A01 −33.5% 型触发）', () => {
    // 无单关越 25%，均值恰 −15% ⇒ 不触发（严格 >）
    const flat = [
        { uid: 'A', oldT2: 100 },
        { uid: 'B', oldT2: 100 },
    ];
    const v15 = thresholdVerdict({ A: 85, B: 85 }, flat);
    assert.equal(v15.hits.length, 0);
    assert.equal(v15.triggered, false);
    // 均值 −15.1% ⇒ 触发
    const vOver = thresholdVerdict({ A: 84.9, B: 84.9 }, flat);
    assert.equal(vOver.triggered, true);
    // 历史口径核对：九关均值偏差 −33.5% 型（单关也越）⇒ triggered
    const lv = [{ uid: 'X', oldT2: 128 }, { uid: 'Y', oldT2: 153 }];
    const vHist = thresholdVerdict({ X: 82, Y: 86 }, lv);
    assert.equal(vHist.triggered, true);
    assert.ok(vHist.meanSignedPct < -15);
});

// ── n 规则三档 + 单调性 + BOSS 分桶 ─────────────────────────────────────────

test('tierRateProposal：n 规则三档（≥8×3 玩家 direct / [3,8) uniform / <3 playtest-only）', () => {
    const levels = [];
    const tAct = {};
    const rows = [];
    // T0：10 个样本跨 4 玩家（direct）
    for (let i = 0; i < 10; i++) {
        const uid = `T0_${i}`;
        levels.push({ uid, tier: 0, taps: 100 });
        tAct[uid] = 80;
        rows.push({ uid, firstClear: true, tActS: 80, player: `p${i % 4}` });
    }
    // T1：单关 4 样本 1 玩家（uniform-scale）
    levels.push({ uid: 'T1_A', tier: 1, taps: 100 });
    tAct.T1_A = 100;
    for (let i = 0; i < 4; i++) rows.push({ uid: 'T1_A', firstClear: true, tActS: 100, player: 'q' });
    // T2：单关 2 样本（playtest-only）
    levels.push({ uid: 'T2_A', tier: 2, taps: 100 });
    tAct.T2_A = 120;
    rows.push({ uid: 'T2_A', firstClear: true, tActS: 120, player: 'q' }, { uid: 'T2_A', firstClear: true, tActS: 120, player: 'r' });
    // T3 + BOSS 分桶（同 tier=3，章末位走 BOSS）
    levels.push({ uid: 'T3_A', tier: 3, taps: 100 }, { uid: 'BOSS_A', tier: 3, taps: 100 });
    tAct.T3_A = 140;
    tAct.BOSS_A = 200;
    rows.push({ uid: 'T3_A', firstClear: true, tActS: 140, player: 'q' }, { uid: 'BOSS_A', firstClear: true, tActS: 200, player: 'q' });

    const agg = aggregateSamples(rows);
    const p = tierRateProposal(tAct, levels, agg, new Set(['BOSS_A']));
    assert.equal(p.byTier.T0.action, 'direct-tier-mean');
    assert.equal(p.byTier.T0.n, 10);
    assert.equal(p.byTier.T0.players, 4);
    assert.equal(p.byTier.T1.action, 'uniform-scale');
    assert.equal(p.byTier.T2.action, 'playtest-only');
    assert.equal(p.byTier.T2.players, 2);
    assert.ok(p.byTier.BOSS, 'BOSS 单列分桶');
    assert.equal(p.byTier.BOSS.rate, 2); // 200 ÷ 100
    assert.equal(p.monotone, true); // 0.8 / 1 / 1.2 / 1.4
});

test('tierRateProposal：非单调检出（T2 > T3 ⇒ monotone=false）', () => {
    const levels = [
        { uid: 'A', tier: 0, taps: 100 },
        { uid: 'B', tier: 1, taps: 100 },
        { uid: 'C', tier: 2, taps: 100 },
        { uid: 'D', tier: 3, taps: 100 },
    ];
    const p = tierRateProposal({ A: 100, B: 110, C: 130, D: 120 }, levels, {}, new Set());
    assert.equal(p.monotone, false);
    // 无台账聚合的 uid 按内嵌基线计 n=1 × 关数
    assert.equal(p.byTier.T0.n, 1);
    assert.equal(p.byTier.T0.players, 1);
});

// ── cap 越界计数 ─────────────────────────────────────────────────────────────

test('capFeasibility：>600 / >1200 严格越界，恰顶不越；BOSS 按章末位判', () => {
    assert.equal(CAP_NORMAL_S, 600);
    assert.equal(CAP_BOSS_S, 1200);
    // T1 = ceil(ceil(taps×rate)/k1)
    const levels = [
        { uid: 'OK', tier: 0, taps: 510 },   // ceil(510×1)=510 ÷0.85 = 600 ⇒ 恰顶不越
        { uid: 'OVER', tier: 0, taps: 511 }, // 511÷0.85=601.2→602 > 600
        { uid: 'BOSS_OK', tier: 3, taps: 1020 }, // 1020÷0.85=1200 恰顶
        { uid: 'BOSS_OVER', tier: 3, taps: 1021 }, // >1200
        { uid: 'NOBOSS_FLAG', tier: 3, taps: 511 }, // 非章末位 ⇒ 走普通顶（602>600 记普通）
    ];
    const r = capFeasibility(levels, { T0: 1, T3: 1 }, 0.85, new Set(['BOSS_OK', 'BOSS_OVER']));
    assert.equal(r.overNormal, 2); // OK 恰顶不越；OVER + NOBOSS_FLAG
    assert.equal(r.overBoss, 1);
    assert.deepEqual(r.details.normal.map((d) => d.uid).sort(), ['NOBOSS_FLAG', 'OVER']);
    assert.deepEqual(r.details.boss.map((d) => d.uid), ['BOSS_OVER']);
});

// ── 现役斜率解析 ─────────────────────────────────────────────────────────────

test('parseActiveSlopes：fixture 形态 + tuning 真源可解', () => {
    const fx = 'export const SEC_PER_TAP_BY_TIER = Object.freeze([0.95, 1.00, 1.18, 1.23] as const);\nexport const STAR_TIER_K = [1.00, 0.80, 0.60] as const;';
    assert.deepEqual(parseActiveSlopes(fx), { slopes: [0.95, 1.0, 1.18, 1.23], k1: 0.8 });
    assert.equal(parseActiveSlopes('nothing here'), null);
    // 真源防漂移：解不到 ⇒ 上游格式变了，闸要响
    const real = parseActiveSlopes(readFileSync(join(HERE, '../../games/beads/src/config/tuning/gameplay.ts'), 'utf8'));
    assert.ok(real, 'tuning/gameplay.ts 现役斜率解析失败 ⇒ 修 parseActiveSlopes');
    assert.equal(real.slopes.length, 4);
    assert.ok(real.k1 > 0 && real.k1 < 1);
});

// ── 结构硬顶同源（WXG-T-1184）───────────────────────────────────────────────

test('parseLevelTimeMax：tuning 真源解到 900；解不到回落 900（v2.29，⛔ 不再硬编码旧 1200/2500）', () => {
    const real = parseLevelTimeMax(readFileSync(join(HERE, '../../games/beads/src/config/tuning/gameplay.ts'), 'utf8'));
    assert.equal(real, 900);
    assert.equal(parseLevelTimeMax('nothing here'), 900);
});

test('deriveProposedTimes：高 t2 场景 t1 精准上钳至 cap=1200，不再越过旧硬编码 2500', () => {
    const m = { tier: 3, taps: 2000, steps12: 400, steps24: 400 };
    // t2=1100 ⇒ round(1100×1.18)=1298 → 钳 1200（t2+4=1104 < 1200 不反抬）
    const p = deriveProposedTimes(m, {}, 1100, 1200);
    assert.equal(p.t1, 1200);
    assert.ok(p.t1 <= 1200, 't1 不得越过结构硬顶');
    // 未触顶场景不受钳：t2=500 ⇒ 590
    assert.equal(deriveProposedTimes(m, {}, 500, 1200).t1, 590);
});

// `[T-Fix-01]` 盲审 P1 返工：t2 > cap−4 时旧外层 Math.max(t2+4,…) 反穿 cap（如 t2=1198→1202）。
test('deriveProposedTimes：贴顶反抬边界 t2=1198 恒满足 t1≤cap 且 t1−t2≥4（T-Fix-01）', () => {
    const m = { tier: 3, taps: 2000, steps12: 400, steps24: 400 };
    const p = deriveProposedTimes(m, {}, 1198, 1200);
    assert.equal(p.t1, 1200);
    assert.ok(p.t2 <= 1196, `t2 须压至 t1−4 以下，实得 ${p.t2}`);
    assert.ok(p.t1 - p.t2 >= 4);
    assert.equal(p.k[0], 1);
    assert.ok(p.k[1] < 1 && p.k[2] < p.k[1] && p.k[2] > 0, `k 序须 1>k[1]>k[2]>0，实得 ${JSON.stringify(p.k)}`);
});

test('deriveProposedTimes：spec §6 S4 场景 t2=1500（t2 > 1200）不再击穿结构硬顶（T-Fix-01）', () => {
    const m = { tier: 3, taps: 2000, steps12: 400, steps24: 400 };
    const p = deriveProposedTimes(m, {}, 1500, 1200);
    assert.equal(p.t1, 1200);
    assert.ok(p.t2 <= 1196, `t2 须压至 t1−4 以下，实得 ${p.t2}`);
    assert.ok(p.t1 - p.t2 >= 4);
    assert.equal(p.k[0], 1);
    assert.ok(p.k[1] < 1 && p.k[2] < p.k[1] && p.k[2] > 0, `k 序须 1>k[1]>k[2]>0，实得 ${JSON.stringify(p.k)}`);
});

// ── --apply 机械闸 ──────────────────────────────────────────────────────────

test('--apply 无 --samples-confirmed ⇒ exit 1 且不写关表', () => {
    const script = join(HERE, 'calibrate-level-timing.mjs');
    const repoRoot = resolve(HERE, '../..');
    const porcelain = () => spawnSync('git', ['status', '--porcelain', '--', 'games/beads/design/levels'], { cwd: repoRoot, encoding: 'utf8' }).stdout;
    const before = porcelain(); // 快照而非钉空：允许存在本批其他任务的合法文档改动
    const r = spawnSync(process.execPath, [script, '--apply'], { cwd: repoRoot, encoding: 'utf8', timeout: 120_000 });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /机械闸/);
    // 闸在写盘分支之前 ⇒ 跑前跑后关表面零变化
    assert.equal(porcelain(), before);
});

test('默认只读跑通（吃真实样本台账）⇒ exit 0', () => {
    const script = join(HERE, 'calibrate-level-timing.mjs');
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 180_000 });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /## 4\. 样本台账与阈值判定/);
    assert.match(r.stdout, /## 6\. 候选顶越界计数/);
    assert.match(r.stdout, /不定案·样本不足/);
});
