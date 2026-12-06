#!/usr/bin/env node
/**
 * calibrate-level-timing.mjs — 关卡心流难度与 1★/2★/3★ 倒计时校准脚本（P0 只读分析，不改关卡 JSON）。
 *
 * 功能：
 * 1. 基于 `palette.json` 与 `singles/L*.json` 实算每关结构与视觉指标：
 *    base / N / fill / C / C_eff(香农有效色数) / maxShare / minDeltaE / closePairs(<28,<25) /
 *    adjRate / islandRatio(≤2颗孤立块占比) / openingBlobs(开局大错位块)。
 * 2. 用 A01（L00012–L00020）已知真机首通 t_act 拟合双分量心流模型（认图+决策+执行+缩放+近色+疲劳），
 *    对比现行公式与心流新公式误差。
 * 3. 输出全库 63 关的现行 vs 新建议 1★/2★/3★ 倒计时、starTierK 及 P1 门禁体检结果。
 *
 * 用法：
 *   node tools/scripts/calibrate-level-timing.mjs [--write-report <path>] [--apply]
 *     [--samples <path>] [--samples-confirmed]
 *
 * `[WXG-T-1180 / TODO-LV-04]` 新增：默认吃样本台账 `production/qa/beads/timing-samples.jsonl`
 * （`--samples` 可覆写；缺失回落内嵌 A01 基线），外部样本按 uid 取**首通中位数**覆盖内嵌值；
 * §4 阈值判定 / §5 分档斜率提案 / §6 候选顶越界计数（普通 600 / BOSS 1200，只提案不定案）；
 * `--apply` 机械闸：无 `--samples-confirmed` 直接 exit 1（防误写全库）。
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const LEVELS_DIR = join(ROOT, 'games/beads/design/levels');
const COLOR_ALPHABET = '123456789ABCDEFG';

/** A01（L00012–L00020）首通实测 t_act（真源 = config/tuning/gameplay.ts §SEC_PER_TAP_BY_TIER 注）。 */
const A01_PLAYTEST_TACT = {
    L00012: 82,
    L00013: 86,
    L00014: 88,
    L00015: 70,
    L00016: 166,
    L00017: 226,
    L00018: 147,
    L00019: 339,
    L00020: 334,
};

/** 建议的 P1 分档基线目标（[T0简单, T1中等, T2难, T3超难]）。 */
const TIER_TARGETS = [
    { name: '简单', nMin: 140, nMax: 240, cEffMin: 3.2, maxShareCap: 0.40, islandCap: 0.02, openingMinSize: 5 },
    { name: '中等', nMin: 250, nMax: 380, cEffMin: 4.8, maxShareCap: 0.35, islandCap: 0.02, openingMinSize: 5 },
    { name: '难', nMin: 400, nMax: 560, cEffMin: 7.0, maxShareCap: 0.28, islandCap: 0.05, openingMinSize: 4 },
    { name: '超难', nMin: 600, nMax: 850, cEffMin: 9.5, maxShareCap: 0.22, islandCap: 0.05, openingMinSize: 4 },
];

function hexToLab(hex) {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const r = lin(parseInt(clean.slice(0, 2), 16) / 255);
    const g = lin(parseInt(clean.slice(2, 4), 16) / 255);
    const b = lin(parseInt(clean.slice(4, 6), 16) / 255);
    const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    const y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.0;
    const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const f = (t) => (t > 0.008856 ? t ** (1 / 3) : 7.787 * t + 16 / 116);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE(labA, labB) {
    return Math.sqrt((labA[0] - labB[0]) ** 2 + (labA[1] - labB[1]) ** 2 + (labA[2] - labB[2]) ** 2);
}

/** 统计 8 邻域同色连通块尺寸列表；targetRows 可选传入 misplaced 错位盘（仅统计与 pattern 不同的位置）。 */
function collect8Components(rows, targetRows = null) {
    const h = rows.length;
    const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const seen = new Uint8Array(h * w);
    const sizes = [];
    const dirs = [-1, 0, 1];
    for (let r = 0; r < h; r++) {
        const line = rows[r] ?? '';
        for (let c = 0; c < line.length; c++) {
            const ch = line[c];
            if (ch === '.' || ch === 'x' || ch === ' ') continue;
            if (targetRows && (targetRows[r]?.[c] ?? ch) === ch) continue;
            const startIdx = r * w + c;
            if (seen[startIdx]) continue;
            seen[startIdx] = 1;
            const queue = [[r, c]];
            let size = 0;
            for (let qi = 0; qi < queue.length; qi++) {
                const [cr, cc] = queue[qi];
                size++;
                for (const dr of dirs) {
                    for (const dc of dirs) {
                        if (dr === 0 && dc === 0) continue;
                        const nr = cr + dr;
                        const nc = cc + dc;
                        if (nr < 0 || nr >= h || nc < 0 || nc >= (rows[nr]?.length ?? 0)) continue;
                        const nIdx = nr * w + nc;
                        if (seen[nIdx]) continue;
                        if (rows[nr][nc] !== ch) continue;
                        if (targetRows && (targetRows[nr]?.[nc] ?? ch) === ch) continue;
                        seen[nIdx] = 1;
                        queue.push([nr, nc]);
                    }
                }
            }
            sizes.push(size);
        }
    }
    return sizes;
}

const BRAND_PALETTE_CACHE = new Map();

function resolveLevelPalette(raw, globalPalette) {
    if (Array.isArray(raw.palette)) return raw.palette;
    if (typeof raw.palette === 'string' && Array.isArray(raw.paletteCodes)) {
        let codeMap = BRAND_PALETTE_CACHE.get(raw.palette);
        if (!codeMap) {
            codeMap = new Map();
            const specPath = join(ROOT, 'games/beads/design/art/specs', `${raw.palette}.json`);
            if (existsSync(specPath)) {
                const spec = JSON.parse(readFileSync(specPath, 'utf8'));
                const codes = spec.codes ?? [];
                const colors = spec.palette ?? [];
                for (let i = 0; i < codes.length; i++) {
                    if (colors[i]) codeMap.set(codes[i], colors[i]);
                }
            }
            BRAND_PALETTE_CACHE.set(raw.palette, codeMap);
        }
        return raw.paletteCodes.map((code) => codeMap.get(code) ?? '#888888');
    }
    return globalPalette;
}

function computeLevelMetrics(uid, raw, globalPalette, chapterMap) {
    const pat = raw.pattern ?? [];
    const rows = pat.length;
    const cols = pat.reduce((m, r) => Math.max(m, r.length), 0);
    const base = Math.max(rows, cols);
    const counts = new Map();
    let n = 0;
    let adjSame = 0;
    let adjTot = 0;

    for (let r = 0; r < rows; r++) {
        const row = pat[r];
        for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch === '.' || ch === 'x' || ch === ' ') continue;
            n++;
            counts.set(ch, (counts.get(ch) ?? 0) + 1);
            for (const [dr, dc] of [[0, 1], [1, 0]]) {
                const nr = r + dr;
                const nc = c + dc;
                const nch = pat[nr]?.[nc];
                if (nch && nch !== '.' && nch !== 'x' && nch !== ' ') {
                    adjTot++;
                    if (nch === ch) adjSame++;
                }
            }
        }
    }

    const c = counts.size;
    let entropy = 0;
    let maxCount = 0;
    for (const cnt of counts.values()) {
        const p = cnt / Math.max(1, n);
        entropy -= p * Math.log(p);
        if (cnt > maxCount) maxCount = cnt;
    }
    const cEff = n > 0 ? Math.exp(entropy) : 0;
    const maxShare = n > 0 ? maxCount / n : 0;
    const fill = base > 0 ? n / (base * base) : 0;
    const adjRate = adjTot > 0 ? adjSame / adjTot : 0;

    // 计算本关实配颜色之间的最小感知色距 ΔE
    const pal = resolveLevelPalette(raw, globalPalette);
    const labs = [];
    for (const ch of counts.keys()) {
        const idx = COLOR_ALPHABET.indexOf(ch);
        if (idx >= 0 && pal[idx]) labs.push(hexToLab(pal[idx]));
    }
    let minDeltaE = Infinity;
    let closePairs28 = 0;
    let closePairs25 = 0;
    let closePairs22 = 0; // [WXG-T-1168] 全库硬闸红线（ΔE < 22）
    for (let i = 0; i < labs.length; i++) {
        for (let j = i + 1; j < labs.length; j++) {
            const de = deltaE(labs[i], labs[j]);
            if (de < minDeltaE) minDeltaE = de;
            if (de < 28) closePairs28++;
            if (de < 25) closePairs25++;
            if (de < 22) closePairs22++;
        }
    }
    if (!Number.isFinite(minDeltaE)) minDeltaE = 99;

    const targetComps = collect8Components(pat);
    const islandCells = targetComps.reduce((s, sz) => s + (sz <= 2 ? sz : 0), 0);
    const islandRatio = n > 0 ? islandCells / n : 0;

    const pr = raw.pricing ?? {};
    const tier = typeof pr.tier === 'number' ? pr.tier : 0;
    const steps12 = pr.stepsByCap?.['12'] ?? pr.steps ?? 0;
    const steps24 = pr.stepsByCap?.['24'] ?? steps12;
    const taps = pr.taps ?? 0;
    const openingMin = TIER_TARGETS[tier]?.openingMinSize ?? 4;
    const misSizes = raw.misplaced?.length ? collect8Components(raw.misplaced, pat) : [];
    const openingBlobs = misSizes.filter((sz) => sz >= openingMin).length;

    const oldT1 = raw.time ?? 0;
    const oldK = raw.starTierK ?? [1.0, 0.85, 0.70];
    const oldT2 = Math.round(oldT1 * oldK[1]);
    const oldT3 = Math.round(oldT1 * oldK[2]);

    return {
        uid,
        name: raw.name ?? uid,
        chapter: chapterMap.get(uid) ?? '-',
        base,
        n,
        fill,
        c,
        cEff,
        maxShare,
        minDeltaE,
        closePairs28,
        closePairs25,
        closePairs22,
        adjRate,
        islandRatio,
        openingBlobs,
        tier,
        taps,
        steps12,
        steps24,
        oldT1,
        oldT2,
        oldT3,
    };
}

function predictT2(m, w) {
    const tScan = 4.0 + 0.6 * m.cEff;
    const tDec = m.steps12 * (w.dec0 + w.dec1 * Math.log2(Math.max(1, m.cEff)));
    const tExec = Math.max(0, m.taps - m.steps12) * w.exec;
    const zoomMul = 1 + w.zoom * Math.max(0, m.base - 26);
    const closeMul = 1 + 0.025 * m.closePairs25;
    const tRaw = (tScan + tDec + tExec) * zoomMul * closeMul;
    const fatigueMul = 1 + 0.12 * Math.max(0, (tRaw - 180) / 300);
    return Math.round(tRaw * fatigueMul);
}

function fitCalibrationWeights(levels, tActByUid = A01_PLAYTEST_TACT) {
    const a01 = levels.filter((m) => tActByUid[m.uid] !== undefined);
    const evalMape = (w) => {
        let sumErr = 0;
        for (const m of a01) {
            const actual = tActByUid[m.uid];
            const pred = predictT2(m, w);
            sumErr += Math.abs(pred - actual) / actual;
        }
        return sumErr / a01.length;
    };

    let bestW = { dec0: 0.55, dec1: 0.35, exec: 0.42, zoom: 0.008 };
    let bestMape = evalMape(bestW);

    for (let dec0 = 0.35; dec0 <= 0.85 + 1e-9; dec0 += 0.05) {
        for (let dec1 = 0.18; dec1 <= 0.48 + 1e-9; dec1 += 0.03) {
            for (let exec = 0.30; exec <= 0.55 + 1e-9; exec += 0.025) {
                for (let zoom = 0.004; zoom <= 0.014 + 1e-9; zoom += 0.002) {
                    const w = { dec0, dec1, exec, zoom };
                    const mape = evalMape(w);
                    if (mape < bestMape) {
                        bestMape = mape;
                        bestW = {
                            dec0: Number(dec0.toFixed(2)),
                            dec1: Number(dec1.toFixed(2)),
                            exec: Number(exec.toFixed(3)),
                            zoom: Number(zoom.toFixed(3)),
                        };
                    }
                }
            }
        }
    }

    const oldErrors = a01.map((m) => Math.abs(m.oldT2 - tActByUid[m.uid]) / tActByUid[m.uid]);
    const newErrors = a01.map((m) => Math.abs(predictT2(m, bestW) - tActByUid[m.uid]) / tActByUid[m.uid]);
    const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
    const median = (arr) => {
        const s = [...arr].sort((a, b) => a - b);
        return s[Math.floor(s.length / 2)];
    };

    return {
        bestW,
        oldMape: mean(oldErrors),
        oldMedian: median(oldErrors),
        oldMax: Math.max(...oldErrors),
        newMape: mean(newErrors),
        newMedian: median(newErrors),
        newMax: Math.max(...newErrors),
        a01Rows: a01.map((m) => ({
            uid: m.uid,
            name: m.name,
            actual: tActByUid[m.uid],
            oldT2: m.oldT2,
            newT2: predictT2(m, bestW),
        })),
    };
}

/**
 * `[WXG-T-1184]` 结构硬顶从 tuning 真源动态解（⛔ 不硬抄 2500/1200 第二真源）；解不到回落 1200。
 */
export function parseLevelTimeMax(src) {
    const m = src.match(/export const LEVEL_TIME_MAX\s*=\s*(\d+)/);
    return m && Number.isFinite(Number(m[1])) ? Number(m[1]) : 1200;
}

export function deriveProposedTimes(m, w, t2Override = null, cap = 1200) {
    const t2Raw = Math.max(26, t2Override ?? predictT2(m, w));
    const a1 = m.tier <= 1 ? 1.25 : 1.18;
    // `[T-Fix-01]` 对齐正本 `level-import.ts:226-229`：先钳 t1 至 [30, cap] 再压 t2 ≤ t1−4；
    // 旧外层 Math.max(t2+4, …) 顺序在 t2 > cap−4 时反穿结构硬顶（盲审 P1 返工）。
    const t1 = Math.min(cap, Math.max(30, Math.round(t2Raw * a1)));
    const t2 = Math.max(26, Math.min(t1 - 4, t2Raw));
    const a3 = t2 < 90 ? 0.82 : t2 < 240 ? 0.78 : 0.75;
    const stepsOpt = Math.min(m.steps12, m.steps24 || m.steps12);
    const tHumanMin = 4 + 0.38 * Math.max(0, m.taps - stepsOpt) + 0.75 * stepsOpt;
    const maxAllowedT3 = t2 - Math.max(6, Math.round(0.10 * t2));
    const t3 = Math.max(22, Math.min(t2 - 4, maxAllowedT3, Math.max(Math.round(t2 * a3), Math.round(1.08 * tHumanMin))));
    return {
        t1,
        t2,
        t3,
        k: [1, Number((t2 / t1).toFixed(4)), Number((t3 / t1).toFixed(4))],
    };
}

function collectGateFlags(m) {
    const flags = [];
    const spec = TIER_TARGETS[m.tier];
    if (m.uid > 'L00009' && spec) {
        if (m.n < spec.nMin || m.n > spec.nMax) flags.push(`N(${m.n})∉[${spec.nMin},${spec.nMax}]`);
        if (m.cEff < spec.cEffMin) flags.push(`Ceff(${m.cEff.toFixed(1)})<${spec.cEffMin}`);
        if (m.maxShare > spec.maxShareCap) flags.push(`Max色(${(m.maxShare * 100).toFixed(0)}%)>${(spec.maxShareCap * 100).toFixed(0)}%`);
        if (m.tier <= 1 && m.closePairs28 > 0) flags.push(`近色<28(${m.closePairs28})`);
        if (m.islandRatio > spec.islandCap) flags.push(`碎点(${(m.islandRatio * 100).toFixed(1)}%)>${(spec.islandCap * 100).toFixed(0)}%`);
        if (m.openingBlobs < 2) flags.push(`破冰块(${m.openingBlobs})<2`);
    }
    return flags;
}

// ── [WXG-T-1180 / TODO-LV-04] 样本台账消费与定案门槛（可测纯函数，selftest = 同名 .test.mjs）──

/** 候选顶（变更单草案值，真源 = proposals/sec3-5-level-time-cap-draft.md；非 §3 冻结值）。 */
export const CAP_NORMAL_S = 600;
export const CAP_BOSS_S = 1200;

export function medianOf(nums) {
    const s = [...nums].sort((a, b) => a - b);
    if (!s.length) return null;
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * jsonl 行 → 逐 uid 首通聚合（n / 玩家数 / 中位数）。
 * 口径（规程 §2）：失败 = 截尾样本不计 n；`firstClear !== true`（复刷/未注记）不入；
 * 非正/非有限 `tActS` 不入。
 */
export function aggregateSamples(rows) {
    const acc = new Map();
    for (const r of rows) {
        if (!r || typeof r.uid !== 'string' || !r.uid) continue;
        if (r.outcome === 'failed') continue;
        if (r.firstClear !== true) continue;
        if (typeof r.tActS !== 'number' || !Number.isFinite(r.tActS) || r.tActS <= 0) continue;
        let g = acc.get(r.uid);
        if (!g) { g = { vals: [], players: [] }; acc.set(r.uid, g); }
        g.vals.push(r.tActS);
        if (r.player && !g.players.includes(r.player)) g.players.push(r.player);
    }
    const out = {};
    for (const [uid, g] of acc) out[uid] = { n: g.vals.length, players: g.players, median: medianOf(g.vals) };
    return out;
}

/** 内嵌基线 ⊕ 台账首通中位数（后者逐 uid 覆盖）。 */
export function mergeTAct(embedded, agg) {
    const t = {};
    for (const k of Object.keys(embedded)) t[k] = embedded[k];
    for (const uid of Object.keys(agg)) if (agg[uid].median != null) t[uid] = agg[uid].median;
    return t;
}

/** §5.0.1-2 触发判定：单关 |t_act−T2|/T2 > 25% 或全池均值偏差幅 > 15% ⇒ 校准触发。 */
export function thresholdVerdict(tActByUid, levels) {
    const rows = [];
    for (const m of levels) {
        const t = tActByUid[m.uid];
        if (t == null || !m.oldT2) continue;
        rows.push({ uid: m.uid, tAct: t, t2: m.oldT2, devPct: ((t - m.oldT2) / m.oldT2) * 100 });
    }
    const hits = rows.filter((r) => Math.abs(r.devPct) > 25);
    const meanAbs = rows.length ? rows.reduce((s, r) => s + Math.abs(r.devPct), 0) / rows.length : 0;
    const meanSigned = rows.length ? rows.reduce((s, r) => s + r.devPct, 0) / rows.length : 0;
    return {
        rows,
        hits,
        meanAbsPct: meanAbs,
        meanSignedPct: meanSigned,
        triggered: hits.length > 0 || Math.abs(meanSigned) > 15,
        sampleLevels: rows.length,
    };
}

/**
 * 分档单价 `Σt_act ÷ Σpricing.taps` + n 规则（草案 §3 门槛，只提案）：
 * n≥8 且跨 ≥3 玩家 ⇒ direct-tier-mean；n∈[3,8) ⇒ uniform-scale；n<3 ⇒ playtest-only。
 * 无台账聚合的 uid 按内嵌基线计 n=1、玩家 = internal-baseline。
 */
export function tierRateProposal(tActByUid, levels, agg, bossSet) {
    const groups = {};
    for (const m of levels) {
        const t = tActByUid[m.uid];
        if (t == null || !m.taps) continue;
        const key = bossSet.has(m.uid) ? 'BOSS' : `T${m.tier}`;
        if (!groups[key]) groups[key] = { sumT: 0, sumTaps: 0, n: 0, players: [], levelsHit: 0 };
        const g = groups[key];
        g.sumT += t;
        g.sumTaps += m.taps;
        g.levelsHit += 1;
        const a = agg && agg[m.uid];
        if (a) {
            g.n += a.n;
            for (const p of a.players) if (!g.players.includes(p)) g.players.push(p);
        } else {
            g.n += 1;
            if (!g.players.includes('internal-baseline')) g.players.push('internal-baseline');
        }
    }
    const byTier = {};
    for (const key of Object.keys(groups)) {
        const g = groups[key];
        byTier[key] = {
            rate: Number((g.sumT / g.sumTaps).toFixed(4)),
            n: g.n,
            players: g.players.length,
            levelsHit: g.levelsHit,
            action: g.n >= 8 && g.players.length >= 3 ? 'direct-tier-mean' : g.n >= 3 ? 'uniform-scale' : 'playtest-only',
        };
    }
    const ordered = ['T0', 'T1', 'T2', 'T3'].map((k) => byTier[k]).filter((x) => x);
    let monotone = true;
    for (let i = 1; i < ordered.length; i++) if (ordered[i].rate < ordered[i - 1].rate) monotone = false;
    return { byTier, monotone };
}

/** 建议斜率重算 T1（`ceil(ceil(taps×rate) ÷ k1)`），按章末位 BOSS 判据计数越界。 */
export function capFeasibility(levels, ratesByTier, k1, bossSet, caps = { normal: CAP_NORMAL_S, boss: CAP_BOSS_S }) {
    const over = { normal: [], boss: [] };
    for (const m of levels) {
        const rate = ratesByTier[`T${m.tier}`];
        if (!rate || !m.taps || !k1) continue;
        const t1 = Math.ceil(Math.ceil(m.taps * rate) / k1);
        if (bossSet.has(m.uid)) { if (t1 > caps.boss) over.boss.push({ uid: m.uid, t1 }); }
        else if (t1 > caps.normal) over.normal.push({ uid: m.uid, t1 });
    }
    return { overNormal: over.normal.length, overBoss: over.boss.length, details: over };
}

/** 现役斜率/星级系数从 tuning 真源动态解（⛔ 不硬抄，防漂移）；解不到返 null。 */
export function parseActiveSlopes(src) {
    const s = src.match(/SEC_PER_TAP_BY_TIER[^=]*=\s*(?:Object\.freeze\()?\[([^\]]+)\]/);
    const k = src.match(/STAR_TIER_K[^=]*=\s*\[([^\]]+)\]/);
    if (!s || !k) return null;
    const slopes = s[1].split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
    const ks = k[1].split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
    if (slopes.length !== 4 || ks.length < 2) return null;
    return { slopes, k1: ks[1] };
}

function main() {
    const palette = JSON.parse(readFileSync(join(LEVELS_DIR, 'palette.json'), 'utf8')).palette;
    const chapterMap = new Map();
    const chapDir = join(LEVELS_DIR, 'chapters');
    if (existsSync(chapDir)) {
        for (const f of readdirSync(chapDir).sort()) {
            if (!f.endsWith('.json')) continue;
            const ch = JSON.parse(readFileSync(join(chapDir, f), 'utf8'));
            for (const uid of ch.levels ?? []) chapterMap.set(uid, ch.id);
        }
    }

    const singlesDir = join(LEVELS_DIR, 'singles');
    const files = readdirSync(singlesDir).filter((f) => /^L\d+\.json$/.test(f)).sort();
    const levels = files.map((f) => {
        const uid = f.replace('.json', '');
        const raw = JSON.parse(readFileSync(join(singlesDir, f), 'utf8'));
        return computeLevelMetrics(uid, raw, palette, chapterMap);
    });

    // `[WXG-T-1180]` 章末位 = BOSS 判据（沿 `isBossLevelId` 源口径；⛔ 不看 tier）。
    const bossSet = new Set();
    if (existsSync(chapDir)) {
        for (const f of readdirSync(chapDir).sort()) {
            if (!f.endsWith('.json')) continue;
            const ids = JSON.parse(readFileSync(join(chapDir, f), 'utf8')).levels ?? [];
            if (ids.length) bossSet.add(ids[ids.length - 1]);
        }
    }

    // `[WXG-T-1180]` 样本台账装载：默认吃 T2 jsonl，缺失回落内嵌 A01 基线（K-053 不删史）。
    const samplesArgIdx = process.argv.indexOf('--samples');
    const samplesRel = samplesArgIdx >= 0 ? process.argv[samplesArgIdx + 1] : 'production/qa/beads/timing-samples.jsonl';
    const samplesPath = resolve(ROOT, samplesRel);
    const samplesLoaded = existsSync(samplesPath);
    const sampleRows = [];
    if (samplesLoaded) {
        for (const line of readFileSync(samplesPath, 'utf8').split('\n')) {
            const t = line.trim();
            if (!t) continue;
            try {
                sampleRows.push(JSON.parse(t));
            } catch {
                console.error(`样本行解析失败（跳过）：${t.slice(0, 60)}`);
            }
        }
    }
    const sampleAgg = aggregateSamples(sampleRows);
    const tActByUid = mergeTAct(A01_PLAYTEST_TACT, sampleAgg);

    const fit = fitCalibrationWeights(levels, tActByUid);
    const verdict = thresholdVerdict(tActByUid, levels);
    const proposal = tierRateProposal(tActByUid, levels, sampleAgg, bossSet);
    const gameplaySrc = readFileSync(join(ROOT, 'games/beads/src/config/tuning/gameplay.ts'), 'utf8');
    const active = parseActiveSlopes(gameplaySrc);
    // `[WXG-T-1184]` 建议 t1 上钳与 §3.5 结构硬顶同源（现 1200，⛔ 旧硬编码 2500）。
    const levelTimeMax = parseLevelTimeMax(gameplaySrc);
    // 越界计数所用斜率：仅 `direct-tier-mean` 档吃提案单价，其余回退现役斜率。
    const ratesForCaps = {};
    for (let i = 0; i < 4; i++) {
        const key = `T${i}`;
        const p = proposal.byTier[key];
        const act = active ? active.slopes[i] : null;
        ratesForCaps[key] = p && p.action === 'direct-tier-mean' ? p.rate : (act ?? (p ? p.rate : 0));
    }
    const caps = active ? capFeasibility(levels, ratesForCaps, active.k1, bossSet) : null;
    const confirmed = Object.values(proposal.byTier).some((x) => x.action === 'direct-tier-mean');
    const enriched = levels.map((m) => ({
        ...m,
        prop: deriveProposedTimes(m, fit.bestW, null, levelTimeMax),
        flags: collectGateFlags(m),
    }));

    // 章内锯齿波耗时跃迁只读告警（[WXG-T-1168] 分层定标：普通 >1.70× WARN / >2.00× 硬、
    // BOSS 终章（T3）单列 >2.50× 硬、跨两档断崖单列计数）
    const byUid = new Map(enriched.map((m) => [m.uid, m]));
    let sawtoothJumps = 0;
    let hardJumps = 0;
    let bossHardJumps = 0;
    let skipTierJumps = 0;
    if (existsSync(chapDir)) {
        for (const f of readdirSync(chapDir).sort()) {
            if (!f.endsWith('.json') || f === 'mandala.json') continue;
            const ch = JSON.parse(readFileSync(join(chapDir, f), 'utf8'));
            const ids = ch.levels ?? [];
            for (let i = 1; i < ids.length; i++) {
                const prev = byUid.get(ids[i - 1]);
                const curr = byUid.get(ids[i]);
                if (!prev || !curr) continue;
                const ratio = curr.prop.t2 / prev.prop.t2;
                if (curr.tier - prev.tier >= 2) {
                    skipTierJumps++;
                    curr.flags.push(`跨两档(${(prev.tier)}→${curr.tier} ${ratio.toFixed(2)}×)`);
                    continue;
                }
                if (curr.tier >= prev.tier) {
                    if (curr.tier === 3 && ratio > 2.5) {
                        bossHardJumps++;
                        curr.flags.push(`BOSS跃迁(${ratio.toFixed(2)}×>2.5×)`);
                    } else if (curr.tier < 3 && ratio > 2.0) {
                        hardJumps++;
                        curr.flags.push(`普通硬跃迁(${ratio.toFixed(2)}×>2.0×)`);
                    } else if (ratio > 1.7) {
                        sawtoothJumps++;
                        curr.flags.push(`章内跃迁(${ratio.toFixed(2)}×>1.7×)`);
                    }
                }
            }
        }
    }

    const applyMode = process.argv.includes('--apply');
    // `[WXG-T-1180]` 机械闸：无 `--samples-confirmed` 旗标 ⇒ `--apply` 直接拒执（防误写全库）。
    if (applyMode && !process.argv.includes('--samples-confirmed')) {
        console.error('[LV-04 机械闸] --apply 必须同时带 --samples-confirmed（样本门槛已过并已定案）；本批禁跑。');
        process.exit(1);
    }
    let appliedCount = 0;
    if (applyMode) {
        for (const m of enriched) {
            if (m.uid <= 'L00009') continue;
            const p = join(singlesDir, `${m.uid}.json`);
            const raw = JSON.parse(readFileSync(p, 'utf8'));
            raw.time = m.prop.t1;
            raw.starTierK = m.prop.k;
            if (raw.pricing && typeof raw.pricing === 'object') {
                if (raw.pricing.source === 'playtest') {
                    raw.pricing.tAct = m.prop.t2;
                    raw.pricing.k = Number((m.prop.t1 / m.prop.t2).toFixed(4));
                } else {
                    raw.pricing.formula = 'flow-v2';
                    raw.pricing.flowTime = m.prop.t1;
                    raw.pricing.tierK = m.prop.k[1];
                    raw.pricing.clamped = false;
                }
            }
            writeFileSync(p, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
            appliedCount++;
        }
    }

    const outArgIdx = process.argv.indexOf('--write-report');
    const outPath = outArgIdx >= 0 ? process.argv[outArgIdx + 1] : '';

    const lines = [];
    lines.push(`# 关卡心流难度与 1★/2★/3★ 倒计时校准报告（${applyMode ? '已按心流写回' : 'P0 只读体检'}）`);
    lines.push('');
    lines.push(`> 基于全库 **${enriched.length} 关** 与 A01 首通实测 \`t_act\` 拟合；${applyMode ? `已将心流模型 \`time\` / \`starTierK\` 写回 **${appliedCount} 关** JSON（优先保证 2★ 合理时长，章内 \`>1.70×\` 仅作参考告警）。` : '只读分析，不修改现有关卡 JSON。'}`);
    lines.push('');
    lines.push('## 1. A01 实测拟合对比（拟合目标：`T2 ≈ t_act`）');
    lines.push('');
    lines.push(`- **拟合权重**：\`dec0=${fit.bestW.dec0}\`, \`dec1=${fit.bestW.dec1}\`, \`exec=${fit.bestW.exec}\`, \`zoom=${fit.bestW.zoom}\``);
    lines.push(`- **现行公式误差（A01, n=9）**：MAPE **${(fit.oldMape * 100).toFixed(1)}%** / 中位 **${(fit.oldMedian * 100).toFixed(1)}%** / 最大 **${(fit.oldMax * 100).toFixed(1)}%**`);
    lines.push(`- **心流新公式误差（A01, n=9）**：MAPE **${(fit.newMape * 100).toFixed(1)}%** / 中位 **${(fit.newMedian * 100).toFixed(1)}%** / 最大 **${(fit.newMax * 100).toFixed(1)}%**`);
    lines.push('');
    lines.push('| 关号 | 名称 | 实测 `t_act` | 现行 `T2` | 新拟合 `T2` | 新偏差 |');
    lines.push('|---|---|---:|---:|---:|---:|');
    for (const r of fit.a01Rows) {
        const diff = (((r.newT2 - r.actual) / r.actual) * 100).toFixed(1);
        lines.push(`| ${r.uid} | ${r.name} | ${r.actual}s | ${r.oldT2}s | ${r.newT2}s | ${Number(diff) >= 0 ? '+' : ''}${diff}% |`);
    }

    const postA01 = enriched.filter((m) => m.uid > 'L00009');
    lines.push('');
    lines.push(`## 2. 全部新口径关（${postA01.length} 关）门禁体检命中统计`);
    lines.push('');
    const countFlag = (prefix) => postA01.filter((m) => m.flags.some((f) => f.startsWith(prefix))).length;
    lines.push(`- 珠数 \`N\` 越出建议区间（防倒挂）：**${countFlag('N(')} / ${postA01.length}** 关`);
    lines.push(`- 有效色数 \`C_eff\` 低于下限（防凑色）：**${countFlag('Ceff(')} / ${postA01.length}** 关`);
    lines.push(`- 单色占比超帽：**${countFlag('Max色(')} / ${postA01.length}** 关`);
    lines.push(`- 简单/中等存在 \`ΔE < 28\` 近色对：**${countFlag('近色<28')} / ${postA01.length}** 关`);
    const hard22 = postA01.filter((m) => m.closePairs22 > 0);
    lines.push(`- 全库 \`ΔE < 22\` 高危近色对（硬闸红线）：**${hard22.length} / ${postA01.length}** 关`);
    lines.push(`- 1–2 颗孤立碎点占比超标：**${countFlag('碎点(')} / ${postA01.length}** 关`);
    lines.push(`- 开局破冰大块不足 2 个：**${countFlag('破冰块(')} / ${postA01.length}** 关`);
    lines.push(`- 章内跃迁 \`>1.70×\` 观察哨：**${sawtoothJumps}** 处；普通 \`>2.00×\` 硬违规：**${hardJumps}** 处；BOSS 终章 \`>2.50×\`：**${bossHardJumps}** 处；跨两档断崖：**${skipTierJumps}** 处`);

    // [WXG-T-1168] §2b：T2/T3 处于 22 ≤ ΔE < 28 的近色关触发集（TODO-LV-02 ghostSymbol 消费清单）
    lines.push('');
    lines.push('## 2b. `TODO-LV-02` 近色触发集（T2/T3 且 `22 ≤ ΔE < 28`）');
    lines.push('');
    const lv02 = postA01.filter((m) => m.tier >= 2 && m.closePairs22 === 0 && m.closePairs28 > 0 && m.chapter !== 'A01');
    const lv02A01 = postA01.filter((m) => m.tier >= 2 && m.closePairs22 === 0 && m.closePairs28 > 0 && m.chapter === 'A01');
    lines.push(`共 **${lv02.length} 关**（全库 \`ΔE < 22\` 已清零，本清单为「可辨识但偏近」灰区，供自动符号兜底精确触发；按 spec §2.3 不含 \`A01\`，A01 另有 ${lv02A01.length} 关灰区：${lv02A01.map((m) => m.uid).join(' / ')}）：`);
    lines.push('');
    lines.push('| UID | 章 | 名称 | T | `minΔE` | `closePairs28` | `closePairs25` |');
    lines.push('|---|---|---|---|---:|---:|---:|');
    for (const m of lv02) {
        lines.push(`| ${m.uid} | ${m.chapter} | ${m.name} | T${m.tier} | ${m.minDeltaE.toFixed(1)} | ${m.closePairs28} | ${m.closePairs25} |`);
    }

    lines.push('');
    lines.push(`## 3. 全库 ${enriched.length} 关现行 vs 新建议倒计时对照`);
    lines.push('');
    lines.push('| UID | 章 | 名称 | T | B/N/Fill | C/Ceff | ΔEmin/碎点 | taps/s12 | 现行 T1/T2/T3 | 新建议 T1/T2/T3 | 体检告警 |');
    lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
    for (const m of enriched) {
        const flagStr = m.flags.length ? m.flags.join(', ') : 'OK';
        lines.push(
            `| ${m.uid} | ${m.chapter} | ${m.name} | T${m.tier} | ${m.base}/${m.n}/${m.fill.toFixed(2)} | ${m.c}/${m.cEff.toFixed(1)} | ${m.minDeltaE.toFixed(1)}/${(m.islandRatio * 100).toFixed(1)}% | ${m.taps}/${m.steps12} | ${m.oldT1}/${m.oldT2}/${m.oldT3} | ${m.prop.t1}/${m.prop.t2}/${m.prop.t3} | ${flagStr} |`,
        );
    }

    // `[WXG-T-1180]` §4–§6：样本台账消费面（开闸批首版 = 仅内部样本）。
    lines.push('');
    lines.push(`> ⛔ **不定案·样本不足**（${confirmed ? '已有分档达 direct 门槛' : '全部分档未过 direct 门槛，本表仅基线参考'}）：真机外部首通样本待 \`production/qa/beads/lv04-timing-sample-protocol.md\` 解除 BLOCKED 后回填。`);
    lines.push('');
    lines.push('## 4. 样本台账与阈值判定（§5.0.1-2 · WXG-T-1180）');
    lines.push('');
    lines.push(`- 样本源：\`${samplesLoaded ? samplesRel : `${samplesRel}（缺失 ⇒ 回落内嵌 A01 基线）`}\`，共 ${sampleRows.length} 行；有效首通 uid **${Object.keys(sampleAgg).length}** 个（失败截尾 / 复刷 / firstClear 未注记行不入）`);
    const hitStr = verdict.hits.length ? verdict.hits.map((h) => `${h.uid} ${h.devPct >= 0 ? '+' : ''}${h.devPct.toFixed(1)}%`).join(' / ') : '无';
    lines.push(`- 单关 |t_act−T2|/T2 > 25% 触发：**${verdict.hits.length} 关**（${hitStr}）`);
    lines.push(`- 参与判定样本关 **${verdict.sampleLevels}**；均值偏差 **${verdict.meanSignedPct >= 0 ? '+' : ''}${verdict.meanSignedPct.toFixed(1)}%**（绝对幅 ${verdict.meanAbsPct.toFixed(1)}%）⇒ **${verdict.triggered ? '校准触发' : '未触发'}**`);
    lines.push('');
    lines.push('## 5. 分档斜率提案（⛔ 只提案，定案批消费）');
    lines.push('');
    lines.push(`- 单调性：T0→T3 提案单价${proposal.monotone ? '单调不减 ✓' : '**非单调** ⇒ 即便 n 达标也须回落统一缩放（v1.1 判例）'}`);
    lines.push('');
    lines.push('| 档 | 单价 t_act÷taps (s/击) | 有效首通 n | 玩家数 | 样本关数 | n 规则判定 |');
    lines.push('|---|---:|---:|---:|---:|---|');
    for (const key of ['T0', 'T1', 'T2', 'T3', 'BOSS']) {
        const p = proposal.byTier[key];
        if (!p) { lines.push(`| ${key} | — | 0 | 0 | 0 | playtest-only（无样本） |`); continue; }
        lines.push(`| ${key} | ${p.rate} | ${p.n} | ${p.players} | ${p.levelsHit} | ${p.action} |`);
    }
    lines.push('');
    lines.push('判定口径：n≥8 且跨 ≥3 玩家 ⇒ direct-tier-mean；n∈[3,8) ⇒ uniform-scale；n<3 ⇒ playtest-only（规程 §3 / 草案 §3）。');
    lines.push('');
    lines.push(`## 6. 候选顶越界计数（普通 ${CAP_NORMAL_S}s / BOSS ${CAP_BOSS_S}s，草案 §2）`);
    lines.push('');
    if (caps) {
        lines.push(`- 所用斜率：${Object.entries(ratesForCaps).map(([k, v]) => `${k}=${v}`).join(' / ')}（仅 direct 档吃提案，其余 = 现役 tuning 真源）；STAR_TIER_K[1] = ${active.k1}`);
        lines.push(`- 重算 T1 越界：普通 **${caps.overNormal}** 关 / BOSS **${caps.overBoss}** 关${caps.overNormal || caps.overBoss ? `（明细：${[...caps.details.normal, ...caps.details.boss].map((d) => `${d.uid}=${d.t1}s`).join(' / ')}）` : ''}；定案前提 = 越界必须为 0，否则先重算越界关或上调候选顶`);
    } else {
        lines.push('- ⚠ 现役斜率解析失败（tuning/gameplay.ts 格式变动）⇒ 本节计数不可用，先修 `parseActiveSlopes`');
    }

    const report = lines.join('\n') + '\n';
    if (outPath) {
        const absOut = resolve(ROOT, outPath);
        mkdirSync(dirname(absOut), { recursive: true });
        writeFileSync(absOut, report, 'utf8');
        console.log(`校准完成：已写入 ${outPath}${applyMode ? `，并按心流写回 ${appliedCount} 关` : ''}（A01 新 MAPE ${(fit.newMape * 100).toFixed(1)}% vs 现行 ${(fit.oldMape * 100).toFixed(1)}%）`);
    } else {
        console.log(report);
    }
}

// ESM 入口守卫：被 selftest import 时不执行主流程。
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
