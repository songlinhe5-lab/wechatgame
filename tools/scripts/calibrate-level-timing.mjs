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

function fitCalibrationWeights(levels) {
    const a01 = levels.filter((m) => A01_PLAYTEST_TACT[m.uid] !== undefined);
    const evalMape = (w) => {
        let sumErr = 0;
        for (const m of a01) {
            const actual = A01_PLAYTEST_TACT[m.uid];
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

    const oldErrors = a01.map((m) => Math.abs(m.oldT2 - A01_PLAYTEST_TACT[m.uid]) / A01_PLAYTEST_TACT[m.uid]);
    const newErrors = a01.map((m) => Math.abs(predictT2(m, bestW) - A01_PLAYTEST_TACT[m.uid]) / A01_PLAYTEST_TACT[m.uid]);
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
            actual: A01_PLAYTEST_TACT[m.uid],
            oldT2: m.oldT2,
            newT2: predictT2(m, bestW),
        })),
    };
}

function deriveProposedTimes(m, w, t2Override = null) {
    const t2 = Math.max(26, t2Override ?? predictT2(m, w));
    const a1 = m.tier <= 1 ? 1.25 : 1.18;
    const t1 = Math.max(t2 + 4, Math.min(2500, Math.max(30, Math.round(t2 * a1))));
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

    const fit = fitCalibrationWeights(levels);
    const enriched = levels.map((m) => ({
        ...m,
        prop: deriveProposedTimes(m, fit.bestW),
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

main();
