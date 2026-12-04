/**
 * 结构难度主序（WXG-T-266 EP12-S5 起 · **单一真源**；WXG-T-997 换方案 C 离散四档）。
 *
 * 正本 = `games/beads/design/proposals/difficulty-rewrite-stage0-20261119.md` §3 C 案 / §6.1 裁定。
 * 对外输出四档标签 `tier`；对内输出确定性主键 `di` 供门禁⑥ 与陈列序消费。
 * 旧连续式 `round₁₀(M × f_C × f_K)` 已退居史证读数 `a/k/fC/fK`，**不再参与主序**。
 *
 * 铁律：
 * - **L4 零 RNG**：纯输入 → 输出，同 `pattern`/`misplaced` 跑两次逐位相等（守卫 G2）。
 * - **脱钩于「价」**：输入集合只含 N / C / T=12 / 错位初盘连通块，不读 `steps`、
 *   不读 `SEC_PER_STEP`、不跑 bot、不碰 `pricing`；`pricing.steps` 仍是定价与门禁⑦真源。
 * - **邻域单一真源**：错位盘同色连通块走 `grid.ts::collectMisplacedGroup`（8 邻域一步 BFS，
 *   与玩家组选同源）；⛔ 不在此造第二套 BFS，⛔ 不 import 离线取证层 `design/forensics/g3`。
 *
 * 消费方：EP12-S6 陈列序 · `sync-levels-data.mjs` 门禁⑥（G6 生成期无退化）。
 */

import {
    DIFFICULTY,
    DIFFICULTY_TIERS,
    FLOW_CLOSE_DELTA_E_GATE,
    FLOW_CLOSE_DELTA_E_HARD_FLOOR,
    FLOW_CLOSE_DELTA_E_TIMING,
    FLOW_TIER_TARGETS,
} from '../config/tuning.js';
import { LEVELS_DATA } from '../config/levels-data.js';
import { PALETTES } from '../config/palettes-data.js';
import { colorIndexOfChar } from '../config/bead-charset.js';
import { boardStats } from './level-import.js';
import { assembleFromMisplaced, type AssembledBoard } from './misplaced-assembler.js';
import { BeadGrid, collectMisplacedGroup } from '../entities/grid.js';

/** difficultyOf 的关卡输入（只取难度所需结构字段，与 `BeadsLevelRaw` 兼容的子集）。 */
export interface DifficultyLevel {
    /**
     * 关卡身份（manifest uid）。两口径分流：
     * - 命中 `DIFFICULTY_TIERS.LEGACY_UIDS` 的存量关 ⇒ 旧档口径（N 150/300/700 + C≥6 + G 修正）；
     * - 其余（A01 起与缺省 uid 的合成盘）⇒ 色数硬定档（4–5/6–8/9–12/13–16）。
     * `[WXG-T-1136]` 旧 `D = C + N/250` 公式已退役（A02–A05 并入色数档）。
     */
    readonly uid?: string;
    readonly pattern: readonly string[];
    /** 全错位初盘 rowstring（存在则替代 swaps 作初盘真源，M 与此盘连通块由此实算）。 */
    readonly misplaced?: readonly string[];
    /** 交换构造法（无 misplaced 时走此，恒 2-环 ⇒ M = 2k；无错位初盘 ⇒ G 修正不启用）。 */
    readonly swaps?: readonly (readonly [number, number, number, number])[];
    /** 可选品牌色板 slug（用于 CIE76 ΔE 视觉区分度评估）。 */
    readonly palette?: string;
    /** 可选品牌色号表（与 palette 成对使用）。 */
    readonly paletteCodes?: readonly string[];
    /** 可选显式 hex 色板覆盖（缺省回落 LEVELS_DATA.palette）。 */
    readonly paletteHex?: readonly string[];
}

/** 主序结果：`tier` 对外，`di` 对内；`a/k/fC/fK` 为旧体系史证读数（不参与主序）。 */
export interface DifficultyResult {
    /** N = 可填格数（图元）。 */
    readonly n: number;
    /** C = 用色数。 */
    readonly c: number;
    /** 四档标签：0 简单 / 1 中等 / 2 难 / 3 超难。 */
    readonly tier: number;
    /** 对外可读的中文档名（真源 = `DIFFICULTY_TIERS.LABELS`，UI 不得硬编）。 */
    readonly label: string;
    /** G(T) 参考值（T = 12/24/48）；主序锁 12，后两档只作参考、不回写档。 */
    readonly g: readonly [number, number, number];
    /** 确定性主键 = tier×1e12 + N×1e8 + C×1e4 + G(12)。⛔ 不是难度分数。 */
    readonly di: number;
    /** A = 答案盘 4 邻域同色相邻率（三位；史证读数）。 */
    readonly a: number;
    /** K = 1 − A（三位；史证读数）。 */
    readonly k: number;
    /** M = 错位珠数（misplaced/swaps 实算）。 */
    readonly m: number;
    /** ρ = M / N（现池近 1，零分辨力，仅留口）。 */
    readonly rho: number;
    /** f_C = 旧色数因子（三位；史证读数）。 */
    readonly fC: number;
    /** f_K = 旧碎片度因子（三位；史证读数）。 */
    readonly fK: number;
    /** 香农有效色数 exp(-Σ p_i ln p_i)（三位，防“主色占绝大多数的伪多色”）。 */
    readonly cEff: number;
    /** 最大单色占比（四位）。 */
    readonly maxShare: number;
    /** 本关实配颜色间最小 CIE76 ΔE（两位；不足 2 色时为 99）。 */
    readonly minDeltaE: number;
    /** CIE76 ΔE < 28 的近色对数（简单/中等可读性门槛）。 */
    readonly closePairs28: number;
    /** CIE76 ΔE < 25 的近色对数（双分量心流认知罚时用）。 */
    readonly closePairs25: number;
    /** `[WXG-T-1168]` CIE76 ΔE < 22 的高危近色对数（全库硬闸红线）。 */
    readonly closePairs22: number;
    /** 目标盘 8 邻域同色连通块 size <= 2 的格子占总珠数 N 的比例（四位）。 */
    readonly islandRatio: number;
    /** 初始错位盘 8 邻域同色块满足 size >= FLOW_TIER_TARGETS[tier].openingMinSize 的个数。 */
    readonly openingBlobs: number;
}

/** 确定性小数取整（§3.2 逐字口径，跨端一致否则漂移）。 */
const round2 = (x: number): number => Math.round(x * 100) / 100;
const round3 = (x: number): number => Math.round(x * 1000) / 1000;
const round4 = (x: number): number => Math.round(x * 10000) / 10000;

/** 解析本关实配色板 hex 列表（优先显式 paletteHex ⇒ 品牌查表 ⇒ LEVELS_DATA 默认表）。 */
function resolveLevelPaletteHex(level: DifficultyLevel): readonly string[] {
    if (level.paletteHex && level.paletteHex.length > 0) return level.paletteHex;
    if (level.palette !== undefined && level.paletteCodes && level.paletteCodes.length > 0) {
        const entry = PALETTES[level.palette];
        if (entry) {
            return level.paletteCodes.map((code) => {
                const idx = entry.codes.indexOf(code);
                return idx >= 0 ? (entry.palette[idx] ?? '') : '';
            });
        }
    }
    return LEVELS_DATA.palette ?? [];
}

/** sRGB `#RRGGBB` → CIE76 Lab（D65 标准光源）。非法格式返回 null。 */
function hexToLab(hex: string): readonly [number, number, number] | null {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    if (clean.length !== 6) return null;
    const rRaw = Number.parseInt(clean.slice(0, 2), 16);
    const gRaw = Number.parseInt(clean.slice(2, 4), 16);
    const bRaw = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isFinite(rRaw) || !Number.isFinite(gRaw) || !Number.isFinite(bRaw)) return null;
    const lin = (v: number): number => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const r = lin(rRaw);
    const g = lin(gRaw);
    const b = lin(bRaw);
    const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    const y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.0;
    const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const f = (t: number): number => (t > 0.008856 ? t ** (1 / 3) : 7.787 * t + 16 / 116);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE76(a: readonly [number, number, number], b: readonly [number, number, number]): number {
    return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

/** 统计目标盘面的有效色数、最大占比、8 邻域孤立碎点占比及用色索引列表。 */
function patternFlowStats(pattern: readonly string[]): {
    readonly cEff: number;
    readonly maxShare: number;
    readonly islandRatio: number;
    readonly usedColorIndices: readonly number[];
} {
    const h = pattern.length;
    let w = 0;
    for (let r = 0; r < h; r++) {
        if ((pattern[r]?.length ?? 0) > w) w = pattern[r]!.length;
    }
    const counts = new Map<number, number>();
    let n = 0;
    for (let r = 0; r < h; r++) {
        const row = pattern[r] ?? '';
        for (let c = 0; c < row.length; c++) {
            const idx = colorIndexOfChar(row[c]!);
            if (typeof idx !== 'number') continue;
            n++;
            counts.set(idx, (counts.get(idx) ?? 0) + 1);
        }
    }
    if (n === 0) {
        return { cEff: 0, maxShare: 0, islandRatio: 0, usedColorIndices: [] };
    }
    let entropy = 0;
    let maxCount = 0;
    for (const cnt of counts.values()) {
        const p = cnt / n;
        entropy -= p * Math.log(p);
        if (cnt > maxCount) maxCount = cnt;
    }
    const cEff = round3(Math.exp(entropy));
    const maxShare = round4(maxCount / n);

    const seen = new Uint8Array(h * w);
    const qr: number[] = [];
    const qc: number[] = [];
    let islandCells = 0;
    for (let r = 0; r < h; r++) {
        const row = pattern[r] ?? '';
        for (let c = 0; c < row.length; c++) {
            const idx = colorIndexOfChar(row[c]!);
            if (typeof idx !== 'number') continue;
            const start = r * w + c;
            if (seen[start]) continue;
            seen[start] = 1;
            qr.length = 0;
            qc.length = 0;
            qr.push(r);
            qc.push(c);
            for (let qi = 0; qi < qr.length; qi++) {
                const cr = qr[qi]!;
                const cc = qc[qi]!;
                for (let dr = -1; dr <= 1; dr++) {
                    for (let dc = -1; dc <= 1; dc++) {
                        if (dr === 0 && dc === 0) continue;
                        const nr = cr + dr;
                        const nc = cc + dc;
                        if (nr < 0 || nr >= h) continue;
                        const nRow = pattern[nr] ?? '';
                        if (nc < 0 || nc >= nRow.length) continue;
                        const nFlat = nr * w + nc;
                        if (seen[nFlat]) continue;
                        if (colorIndexOfChar(nRow[nc]!) !== idx) continue;
                        seen[nFlat] = 1;
                        qr.push(nr);
                        qc.push(nc);
                    }
                }
            }
            if (qr.length <= 2) islandCells += qr.length;
        }
    }

    return {
        cEff,
        maxShare,
        islandRatio: round4(islandCells / n),
        usedColorIndices: Array.from(counts.keys()),
    };
}

/** 计算实配色之间的最小 ΔE 及近色对数（仅统计当前盘面用到的颜色）。 */
function colorDistanceStats(
    usedColorIndices: readonly number[],
    paletteHex: readonly string[],
): { readonly minDeltaE: number; readonly closePairs28: number; readonly closePairs25: number; readonly closePairs22: number } {
    const labs: (readonly [number, number, number])[] = [];
    for (const colorIdx of usedColorIndices) {
        const hex = paletteHex[colorIdx - 1];
        if (!hex) continue;
        const lab = hexToLab(hex);
        if (lab) labs.push(lab);
    }
    let minDeltaE = Number.POSITIVE_INFINITY;
    let closePairs28 = 0;
    let closePairs25 = 0;
    let closePairs22 = 0;
    for (let i = 0; i < labs.length; i++) {
        for (let j = i + 1; j < labs.length; j++) {
            const de = deltaE76(labs[i]!, labs[j]!);
            if (de < minDeltaE) minDeltaE = de;
            if (de < FLOW_CLOSE_DELTA_E_GATE) closePairs28++;
            if (de < FLOW_CLOSE_DELTA_E_TIMING) closePairs25++;
            if (de < FLOW_CLOSE_DELTA_E_HARD_FLOOR) closePairs22++;
        }
    }
    return {
        minDeltaE: Number.isFinite(minDeltaE) ? round2(minDeltaE) : 99,
        closePairs28,
        closePairs25,
        closePairs22,
    };
}

/**
 * 错位初盘上的同色连通块尺寸。复用 `collectMisplacedGroup`（8 邻域一步 BFS），
 * 用 `seen` 去重保证每块只计一次；非热路径，分配可接受。
 * 无 `misplaced` 初盘（legacy swaps 关）返回空数组 ⇒ G 参考值全 0、G 修正不启用。
 */
function misplacedBlobSizes(pattern: readonly string[], board: AssembledBoard | null): number[] {
    if (!board) return [];
    const grid = new BeadGrid(pattern);
    const cols = board.cols;
    for (let i = 0; i < board.beads.length; i++) {
        const bead = board.beads[i]!;
        if (bead > 0) grid.fill(Math.floor(i / cols), i % cols, bead);
    }
    const seen = new Set<number>();
    const sizes: number[] = [];
    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            if (seen.has(r * cols + c) || !grid.isMisplaced(r, c)) continue;
            const group = collectMisplacedGroup(grid, r, c);
            for (const cell of group) seen.add(cell.row * cols + cell.col);
            sizes.push(group.length);
        }
    }
    return sizes;
}

/** 一块 b 颗在 T 槽托盘下需 ceil(b/T) 次周转；整盘求和即 G(T)。 */
const gAt = (sizes: readonly number[], t: number): number =>
    sizes.reduce((sum, b) => sum + Math.ceil(b / t), 0);

/**
 * 两口径四档（WXG-T-1060 / 用户 2026-11-29 色数下限裁定；WXG-T-1136 全库统一）：
 *
 * - **色数硬定档（A02 起与缺省 uid）**：档位只由 C 落在哪个区间决定 ——
 *   简 4–5 / 中 6–8 / 难 9–12 / 超 13–16；N 不参与定档（只决定时长与同档内排序）。
 *   旧 `D = C + N ÷ 250` 已退役：它让 7 色 + 大珠数判「难」，与色带 9–12 冲突，
 *   补到 9 色又必越档界 ⇒ 「色数区间 + 档位」无法同时成立（WXG-T-1136 审计）。
 * - **旧口径（存量冻结）**：仅 `DIFFICULTY_TIERS.LEGACY_UIDS`（现 = A00 曼陀罗九关 L00001–L00009）命中时生效 =
 *   N 档 150/300/700 + C≥6 升一档 + G(12) 一次性升降档。A01 已于 2026-11-29 移出，改走色数硬定档。
 *
 * 两口径都不读 steps / SEC_PER_STEP / 不跑 bot、不碰 `pricing`（与「价」脱钩铁律不变）。
 */
export function difficultyOf(level: DifficultyLevel): DifficultyResult {
    const board = level.misplaced
        ? assembleFromMisplaced(level.pattern, level.misplaced)
        : null;
    const m = board ? board.misplacedCount : (level.swaps?.length ?? 0) * 2;

    // N / C 复用 boardStats（不重造，ponytail 梯 2）。
    const stats = boardStats(level.pattern, m);
    const n = stats.fillable;
    const c = stats.colors;

    // 旧连续式的中间量：保留为史证读数，⛔ 不参与下列 tier / di 计算。
    const a = round3(stats.adjRate);
    const k = round3(1 - a);
    const fC = round3(
        Math.min(
            DIFFICULTY.FC_HI,
            Math.max(DIFFICULTY.FC_LO, 1 + DIFFICULTY.c_C * (c - DIFFICULTY.C_REF)),
        ),
    );
    const fK = round3(Math.max(DIFFICULTY.FK_FLOOR, 1 + DIFFICULTY.c_K * (k - DIFFICULTY.K_REF)));

    const sizes = misplacedBlobSizes(level.pattern, board);
    const t = DIFFICULTY_TIERS.T_REFS;
    const g: [number, number, number] = [gAt(sizes, t[0]), gAt(sizes, t[1]), gAt(sizes, t[2])];

    const legacy = level.uid !== undefined && DIFFICULTY_TIERS.LEGACY_UIDS.includes(level.uid);
    let tier: number;
    if (legacy) {
        // ── 旧口径（仅 LEGACY_UIDS 冻结档）：N 档 150/300/700 + C≥6 升档 + G(12) 修正 ──
        tier = n < DIFFICULTY_TIERS.N_SIMPLE ? 0
            : n < DIFFICULTY_TIERS.N_HARD ? 1
                : n < DIFFICULTY_TIERS.N_EXTREME ? 2 : 3;
        if (c >= DIFFICULTY_TIERS.C_PROMOTE) tier += 1;

        const gMin = Math.ceil(n / DIFFICULTY_TIERS.T_PRIMARY);
        if (sizes.length > 0 && gMin > 0) {
            const ratio = g[0] / gMin;
            if (ratio > DIFFICULTY_TIERS.G_PROMOTE_RATIO) tier += 1;
            else if (ratio < DIFFICULTY_TIERS.G_DEMOTE_RATIO) tier -= 1;
        }
    } else {
        // ── 色数硬定档（A02 起与缺省 uid，用户 2026-11-29）：简 4–5 / 中 6–8 / 难 9–12 / 超 13–16 ──
        const [m1, m2, m3] = DIFFICULTY_TIERS.COLOR_TIER_MAX_C;
        tier = c <= m1 ? 0 : c <= m2 ? 1 : c <= m3 ? 2 : 3;
    }
    tier = Math.min(DIFFICULTY_TIERS.TIER_MAX, Math.max(0, tier));

    const di = tier * DIFFICULTY_TIERS.KEY_TIER
        + n * DIFFICULTY_TIERS.KEY_N
        + c * DIFFICULTY_TIERS.KEY_C
        + g[0];

    const flowStats = patternFlowStats(level.pattern);
    const paletteHex = resolveLevelPaletteHex(level);
    const colorDist = colorDistanceStats(flowStats.usedColorIndices, paletteHex);
    const openingMinSize = FLOW_TIER_TARGETS[tier]?.openingMinSize ?? 4;
    let openingBlobs = 0;
    for (const sz of sizes) {
        if (sz >= openingMinSize) openingBlobs++;
    }

    return {
        n, c, tier, label: DIFFICULTY_TIERS.LABELS[tier], g, di,
        a, k, m, rho: n ? m / n : 0, fC, fK,
        cEff: flowStats.cEff,
        maxShare: flowStats.maxShare,
        minDeltaE: colorDist.minDeltaE,
        closePairs28: colorDist.closePairs28,
        closePairs25: colorDist.closePairs25,
        closePairs22: colorDist.closePairs22,
        islandRatio: flowStats.islandRatio,
        openingBlobs,
    };
}
