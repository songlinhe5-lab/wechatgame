// 生成期/入关期「真引擎实测」工具 —— 难度公式 v0.2（§3.5 v1.41）的时长真源。
//
// **为什么存在**：v0.1 按颗定价（`M × 22.5s`）在 32 盘真实语料上 **32/32 触顶 420s**，
// 且隐含「每点击秒数」跨 0.46–70s（150 倍）⇒ 既造出倒计时内不可能通关的盘，也造出白给
// 3★ 的盘。取证（`games/beads/design/forensics/diff-v02/grid.log.txt`）进一步证明：静态
// 结构量预测不了点击数（6 个候选模型最好的中位误差 38%、最大 87%）—— 真实批量由托盘占用
// 动态与「同色空格连通域」几何支配，全错位初盘空格数为 0、连通域随玩法演化，静态盘面看不见。
// ⇒ 不拟合代理公式，**直接测**：单盘 bot 全程 0.1–0.4s。
//
// 铁律（同 g3-lib）：**不复制任何判定逻辑**。装配走生产 BOOT（`pattern` + `misplaced`），
// 每一步操作走 `BeadsGame` 公开命令（经 g3 已验证的 `runBot`），时长/难度走生产
// `measuredLevelTime`，闸门阈值走生产 `tuning` 常量。本文件只做「装盘 + 埋点计数 + 汇总」。
//
// 用法（仓内；容器无引擎 ⇒ 不可用，见 README「部署边界」）：
//   node --experimental-transform-types \
//     --import=./games/beads/design/forensics/g3/g3-hooks.mjs \
//     tools/scripts/beads-bot.ts <pattern.json | levels.json> [--id N] [--patch]
// stdout **最后一行** = 结果 JSON（单关对象 / `--levels` 无 `--id` 时为数组）；
// `--patch` 把实测 `time`（与 pattern 模式的 `difficulty`）写回目标文件。

import { readFileSync, writeFileSync } from 'node:fs';
import { createBeadsHarness, simpleTestLevel } from '../../games/beads/tests/helpers.js';
import {
    measuredLevelTimeByFlow,
    measuredLevelTimeByTaps,
    tierStepBudget,
    type FlowTimeResult,
} from '../../games/beads/src/game/level-import.js';
import { difficultyOf } from '../../games/beads/src/game/difficulty.js';
import {
    FLOW_OPENING_BLOBS_MIN,
    FLOW_TIER_TARGETS,
    LEVEL_TIME_MAX,
    MIN_SEC_PER_BEAD_BY_TIER,
    SEC_PER_STEP,
    SEC_PER_TAP_BY_TIER,
    STAR_TIER_K,
    TRAY_BASE_SLOTS,
    TRAY_TIER_SLOTS,
} from '../../games/beads/src/config/tuning.js';
import { blobAnchors, runBot } from '../../games/beads/design/forensics/g3/g3-lib.js';
import { pinTrayCapacity } from './lib/tray-capacity.js';
import type { BeadsLevelRaw } from '../../games/beads/src/config/levels-data.js';

export interface MeasureResult {
    readonly id: number;
    readonly name: string;
    readonly dims: string;
    readonly beadCount: number;
    /** M = 装配后实算错位珠数（全错位模式 = 可填豆数；交换模式 = 2k）。 */
    readonly m: number;
    /** 错位同色 8 向连通块中位大小（组选真码度量；交换模式下无意义 ⇒ 0）。 */
    readonly bMed: number;
    /**
     * 真引擎点击数（**只计成功命令**）。
     *
     * ⚠️ **旧注释「= 人类点击数的下界」已于 2026-09-23 playtest 证伪，不得再用**：
     * L8 实测人类 104 击 > bot 84 击；`t_act ÷ bot_taps` 跨 0.72–1.27（±38%）
     * ⇒ **不能用本值推人类用时/点击**。bot 在小而碎的盘上退化到接近「1 击 1 颗」
     * （L7 `taps = 1.88 × M`）。本值的定位 = **真最小动作数的可达上界**（贪心策略，
     * 非最优）+ 规模闸的保守剪枝。正本：`levels-spec §5.0` 「bot 的适用边界」/ §5.0.1。
     */
    readonly taps: number;
    /**
     * 可证明的动作数**下界** = 初始盘上「同色 8 向连通错位块」的**个数**（`blobAnchors().length`，
     * 与玩家选组走同一个 `collectMisplacedGroup`）。
     *
     * 成立理由：每颗错位珠必须被某个动作消费，而一次消费（整组取回或盘上直填）
     * **只能动一个连通组内的珠**（移除只会拆分组、不会让两组连通；填回的是「就位珠」
     * 不属于错位集）⇒ 消费动作数 ≥ 组数。
     *
     * ⚠️ **很松，不得当难度代理量**：v1.46 关表 8 关实测 `actionsLB ÷ actions` = **0.13–0.20**
     * （L5 组数 33 vs 实测 236 击；L8 最紧 17 vs 84）⇒ 差 5–8 倍且比值会随盘形飘，
     * 无外推价值。它的作用限于 = 区间左端点 + 异常盘哨兵（`actions < actionsLB` ⇒ 必错）。
     */
    readonly actionsLB: number;
    /** 动作分解（取证）：`places` 托盘→洞、`directFills` 盘上锤直填、`retrieves` 整组取回。 */
    readonly split: { readonly moves: number; readonly places: number; readonly directFills: number; readonly retrieves: number };
    readonly cleared: boolean;
    /** 批量动作数（`直填+取回+落子`，`BAC` 尝试序）= **时长定价的自变量**（公式 v0.5，取基础档）。 */
    readonly steps: number;
    /**
     * **三档容量各测一遍**（§3.4 v1.83：12 / 24 / 48 槽，`{cap: steps}`）。
     * 用途 = 关卡设计判「这关要几档才拿得到 3★」（`tierStepBudget` 复核），⛔ 不是定价输入。
     * ⚠ bot 是贪心：**不单调**（实测 L5 48 槽 110 步 > 12 槽 64 步）⇒ 只当同策略相对读数。
     */
    readonly stepsByCap: Readonly<Record<number, number>>;
    /** 四档难度档（`difficultyOf().tier`，0 简单 / 1 中等 / 2 难 / 3 超难）= 点击单价的选取依据。 */
    readonly tier: number;
    readonly time: number;
    readonly difficulty: number;
    /** 12 槽实测过程中托盘最大占用槽位数（P1 托盘压力心流指标）。 */
    readonly peakTrayUsed12: number;
    /** 12 槽实测过程中托盘触及满容量的次数。 */
    readonly trayFullHits12: number;
    /** 初始错位盘满足档位阈值的大连通块数（破冰块数）。 */
    readonly openingBlobs: number;
    /** 香农有效色数。 */
    readonly cEff: number;
    /** 双分量心流 1★/2★/3★ 倒计时推荐读数。 */
    readonly flow: FlowTimeResult;
    /** 硬拦判据（非空 ⇒ 不可入关）；阈值全来自 `tuning`（§3.13/§3.5）。 */
    readonly blockers: readonly string[];
    /**
     * 提示（不拦入关）：三档容量-星级自洽的**设计读数**。
     * 为何不硬拦：「3★ 档步数预算」出自 `SEC_PER_STEP`（残差 ±29%）× bot 贪心（非最优），
     * 拿它判死一关属于**用先验否证设计**；正解是由关卡设计据此调盘/调时长。
     */
    readonly warnings: readonly string[];
}

/** 四个公开命令 = 玩家四种点击；包一层计数，**不改判定逻辑**。 */
const CMDS = ['tapGridCell', 'selectBoardBead', 'selectTraySlot', 'retrieveSelectedGroup'] as const;

/** 单档容量的实测读数（`cap = TRAY_BASE_SLOTS` 即旧口径）。 */
interface Leg {
    readonly steps: number;
    readonly taps: number;
    readonly cleared: boolean;
    readonly stuck: string;
    readonly split: MeasureResult['split'];
    /** 初始错位同色连通块尺寸（升序；`bMed` 与下界都从它派生）。 */
    readonly sizes: readonly number[];
    readonly m: number;
    readonly peakTrayUsed: number;
    readonly trayFullHits: number;
}

/**
 * **最省解扫描用的策略组**（生成期「3★ 够不够」判据的右端）。
 *
 * 为何需要：定价口径（`ACB` + `retrieve:'max'` + 不用锚复用）是一条**固定策略**，它在
 * 大容量下明显偏松——L9 在 48 槽按定价口径 76 步，而换策略最省只要 50 步（差 52%）。
 * 若不扫，`stepsByCap` 会把「48 槽也拿不到 3★」判成事实，实际只是这条策略走不动。
 * ⛔ 本组**只服务「可达性」判据**，不参与定价（定价永远用单一固定口径，保证跨关可比）。
 */
const BEST_EFFORT_POLICIES = [
    { branchOrder: 'ACB', retrieve: 'max' as const, reuseAnchor: true },
    { branchOrder: 'CAB', retrieve: 'max' as const, reuseAnchor: false },
    { branchOrder: 'CAB', retrieve: 'max' as const, reuseAnchor: true },
    { branchOrder: 'CBA', retrieve: 'max' as const, reuseAnchor: true },
    { branchOrder: 'BCA', retrieve: 'min' as const, reuseAnchor: true },
    { branchOrder: 'ABC', retrieve: 'min' as const, reuseAnchor: false },
] as const;

/** 在指定容量档上跑一遍 bot（走生产 BOOT + 公开命令；容量钉住只影响托盘，不改规则）。 */
function runLeg(
    raw: BeadsLevelRaw,
    seed: string,
    cap: number,
    opt: { branchOrder?: string; retrieve?: 'max' | 'min'; reuseAnchor?: boolean } = {},
): Leg {
    const level = simpleTestLevel({ ...raw, time: LEVEL_TIME_MAX });
    const h = createBeadsHarness({ seed, levels: [level] });
    h.game.goToLevel(0);
    pinTrayCapacity(h.game, cap);
    const grid = h.game.grid;
    const sizes = blobAnchors(grid).map((b) => b.size).sort((a, b) => a - b);

    const g = h.game as unknown as Record<string, unknown>;
    const orig: ((...a: never[]) => boolean)[] = [];
    let taps = 0;
    let peakTrayUsed = 0;
    let trayFullHits = 0;
    CMDS.forEach((name, i) => {
        const fn = g[name] as (...a: never[]) => boolean;
        orig[i] = fn.bind(h.game) as (...a: never[]) => boolean;
        g[name] = (...a: never[]): boolean => {
            const r = orig[i]!(...a);
            if (r) {
                taps++;
                const tray = h.game.tray;
                let used = 0;
                for (let k = 0; k < tray.capacity; k++) {
                    if (tray.slot(k)?.state !== 'free') used++;
                }
                if (used > peakTrayUsed) peakTrayUsed = used;
                if (used >= tray.capacity) trayFullHits++;
            }
            return r;
        };
    });
    // ⚠ v2（WXG-T-394）：序由 `'BAC'` 改 `'ACB'`。
    // 旧序 = 取回优先 ⇒ 只要有空槽就先囤货，把「直填 1 步/颗」换成「取回 + 逐颗落子 ≈2 步/颗」，
    // 托盘越大囤得越多 ⇒ 步数随容量**递增**（L5 实测 12/24/48 槽 = 64/68/110），容量轴不可解释。
    // `'ACB'` = 归位 → 直填 → 取回，与 `runBot` 头注的回归基准一致，且容量单调（同盘 29/20/17）。
    const r = runBot(h, {
        allowDirectFill: true,
        retrieve: opt.retrieve ?? 'max',
        usePowerups: false,
        maxMoves: 20000,
        branchOrder: opt.branchOrder ?? 'ACB',
        reuseAnchor: opt.reuseAnchor ?? false,
    });
    CMDS.forEach((name, i) => {
        g[name] = orig[i];
    });
    // 动作分解（取证用）：taps 花在「逐个直填」还是「批量取回+批量填充」上，
    // 决定了 `SEC_PER_STEP` 的量级，不能只看总数。
    const split = { moves: r.moves, places: r.places, directFills: r.directFills, retrieves: r.retrieves };
    /**
     * 定价自变量 = **批量动作数**（选锚并入被它服务的动作）。道具关闭 ⇒ 恰等于循环次数。
     * 尝试序取 **`ACB`**（归位→直填→取回，`runBot` 头注的回归基准）。⚠ 2026-10-25 前用 `BAC`
     * （取回优先）：只要有空槽就囤货，把「直填 1 步/颗」换「取回 + 逐颗落子 ≈2 步/颗」⇒ 步数随
     * 托盘容量**递增**（L5 64/68/110），容量轴不可解释。换 `ACB` 后 10 关全单调，且
     * `Spearman(DI,steps)` 反而升到 0.95（BAC 时代是 0.833）。
     */
    return {
        steps: r.places + r.directFills + r.retrieves,
        taps,
        cleared: r.cleared,
        stuck: r.stuck,
        split,
        sizes,
        m: grid.misplacedCount,
        peakTrayUsed,
        trayFullHits,
    };
}

/** 装一盘（生产 BOOT 装配）→ bot 在三档容量上各打到通关 → 实测点击数与时长。 */
export function measureBoard(raw: BeadsLevelRaw, seed = 'beads-bot'): MeasureResult {
    // 基础档 = 12 槽读数（定价档是 **24 槽**，§3.5 v2.03；两者都在 stepsByCap 里）。
    const base = runLeg(raw, seed, TRAY_BASE_SLOTS);
    const stepsByCap: Record<number, number> = {};
    for (const cap of TRAY_TIER_SLOTS) {
        stepsByCap[cap] = cap === TRAY_BASE_SLOTS ? base.steps : runLeg(raw, seed, cap).steps;
    }

    const m = base.m;
    const full = m > 0 && (raw.misplaced?.length ?? 0) > 0;
    const bMed = full ? (base.sizes[Math.floor(base.sizes.length / 2)] ?? 0) : 0;
    const steps = base.steps;
    // 定价自变量 = 点击数（公式 v1.0，2026-11-25 用户拍板）；单价按四档难度取斜率。
    // 旧口径 `steps × SEC_PER_STEP` 的残差来自 `taps ÷ steps` 跨 2.07–4.00，本式直接消除该轴。
    const diff = difficultyOf(raw);
    const tier = diff.tier;
    let beadCount = 0;
    for (const r of raw.pattern) for (const ch of r) if (ch !== '.' && ch !== 'x' && ch !== ' ') beadCount++;
    const { time, difficulty, clamped } = measuredLevelTimeByTaps(base.taps, tier, beadCount);
    const flow = measuredLevelTimeByFlow({
        taps: base.taps,
        steps12: steps,
        steps24: stepsByCap[24] ?? steps,
        tier,
        base: Math.max(raw.cols, raw.rows),
        cEff: diff.cEff,
        closePairs25: diff.closePairs25,
    });
    const blockers: string[] = [];
    if (!base.cleared) blockers.push(`bot 未通关（${base.stuck.slice(0, 40)}）⇒ 可解性未证实，不可入关`);
    // 规模闸（§3.13）**只用真值**：实测步数 × 每步单价 击空倒计时预算 ⇒ 拒。
    // 为何不用静态代理量（M / B_med）：已入库关卡实测证伪 —— 甜心 B_med=6 但 44 taps
    // 可通关、猫咪脸 B_med=6 而 134 taps 超预算，B_med 同为 6 结果相反 ⇒ 静态量无分辨力；
    // 而 bot 单盘 0.3s，也不需要静态量做早期剪枝。
    if (steps * SEC_PER_STEP > LEVEL_TIME_MAX)
        blockers.push(`实测 ${steps} 个批量动作 × ${SEC_PER_STEP}s = ${Math.round(steps * SEC_PER_STEP)}s > ${LEVEL_TIME_MAX}s（1★ 档内不可能通关）`);
    // ── 容量-星级自洽判据（§5.0 公式 v1.0 配套，用户 2026-11-25 裁「放宽 2★ 预算口径」）──
    // 钳位关跳过：`tierSecondsFor` 的地板会让档秒数与步数脱钩（同 `assertPricing` 的 clamped 口径）。
    const warnings: string[] = [];
    if (!clamped) {
        const budget2 = tierStepBudget(time, 2);
        // 判据用 **24 槽**（定价档，§3.5 v2.03）：旧实现拿 12 槽 steps 比，与 `level-import.ts`
        // `tierStepBudget` 头注「steps@24 ⇒ 2★ 可达」相反（T-985 换 24 槽后漏改）。
        // 放宽（用户 2026-11-25）：2★ 不可达由 blocker 降为 **warning** —— 按点击定价后
        // 步/预算比 ≈1.5÷斜率，32×32 艺术盘系统性过不去（T-1068）；硬安全由规模闸守着。
        const steps24 = stepsByCap[24] ?? steps;
        if (steps24 > budget2)
            warnings.push(`24 槽最省 ${steps24} 步 > 2★ 档预算 ${budget2} 步 ⇒ 24 槽也拿不到 2★（需 48 槽或回调定价；不拒装）`);
        else if (steps > budget2)
            warnings.push(`基础档（${TRAY_BASE_SLOTS} 槽）${steps} 步 > 2★ 档预算 ${budget2} 步；24 槽 ${steps24} 步可达 ⇒ 2★ 需扩槽（不拒装）`);
        const alt = TRAY_TIER_SLOTS.filter((c) => c !== TRAY_BASE_SLOTS);
        const budget3 = tierStepBudget(time, 3, raw.starTierK);
        // `starTierK` = 单关覆盖（§3.7 v1.86）。带了覆盖的关通常把 3★ 压到「容量极限」，
        // 单一口径（定价用）会误报「拿不到」⇒ 只有这类关才付「扫最省解」的成本。
        const bestByCap: Record<number, number> = raw.starTierK ? {} : { ...stepsByCap };
        if (raw.starTierK) {
            for (const c of TRAY_TIER_SLOTS) {
                let best = Number.POSITIVE_INFINITY;
                for (const pol of BEST_EFFORT_POLICIES) {
                    const leg = runLeg(raw, 'beads-bot-best', c, pol);
                    if (leg.cleared) best = Math.min(best, leg.steps);
                }
                bestByCap[c] = best;
            }
        }
        const readings = TRAY_TIER_SLOTS.map((c) => bestByCap[c]).join('/');
        const needCap = [TRAY_BASE_SLOTS, ...alt].find((c) => (bestByCap[c] ?? Infinity) <= budget3);
        const kTag = raw.starTierK ? `（单关系数 3★=${raw.starTierK[2]}，读数为最省解扫描）` : '';
        if (!needCap)
            warnings.push(`3★ 预算 ${budget3} 步${kTag} < 任何容量档最省可达 ${Math.min(...TRAY_TIER_SLOTS.map((c) => bestByCap[c] ?? Infinity))} 步 ⇒ 拿不到 3★（需人工复核或调盘/调时长）`);
        else
            warnings.push(`3★ 需 ≤${budget3} 步${kTag}：12/24/48 槽 = ${readings} 步 ⇒ 开 ${needCap} 槽可达${needCap === TRAY_BASE_SLOTS ? '（基础档即可，未吃容量）' : ''}`);
        if (raw.starTierK && needCap && needCap !== TRAY_BASE_SLOTS) {
            const below = [TRAY_BASE_SLOTS, ...alt].filter((c) => c < needCap);
            const tight = Math.min(...below.map((c) => bestByCap[c] ?? Infinity)) - budget3;
            warnings.push(`容量闸自洽：低档最省仍差 ${tight} 步 ⇒ 「必须 ${needCap} 槽」成立`);
        }
    }
    const flowTarget = FLOW_TIER_TARGETS[tier];
    if (flowTarget && base.peakTrayUsed > flowTarget.peakTrayMax12) {
        warnings.push(`12 槽峰值占用 ${base.peakTrayUsed}/${TRAY_BASE_SLOTS} > 档位上限 ${flowTarget.peakTrayMax12}（满盘 ${base.trayFullHits} 次）`);
    }
    if (full && diff.openingBlobs < FLOW_OPENING_BLOBS_MIN) {
        warnings.push(`开局破冰大块仅 ${diff.openingBlobs} 个（建议 ≥${FLOW_OPENING_BLOBS_MIN}）`);
    }
    return {
        id: raw.id,
        name: raw.name,
        dims: `${raw.cols}x${raw.rows}`,
        m,
        bMed,
        taps: base.taps,
        /** 下界 = 初始错位组数（见 `MeasureResult.actionsLB` 成立理由）。 */
        actionsLB: base.sizes.length,
        steps,
        stepsByCap,
        split: base.split,
        cleared: base.cleared,
        tier,
        time,
        beadCount,
        difficulty,
        peakTrayUsed12: base.peakTrayUsed,
        trayFullHits12: base.trayFullHits,
        openingBlobs: diff.openingBlobs,
        cEff: diff.cEff,
        flow,
        blockers,
        warnings,
    };
}

// ───────────────────────────────────────────────────────────────────── CLI

/**
 * 定价溯源块（**dev-only**）：随关卡真源落盘，`sync-levels-data.mjs` 会整块剔除，
 * 不进 `LEVELS_DATA` / cocos 镜像 / 包体。
 *
 * 为何要落：现在 `time` 是个孤儿数字 —— 它是 `taps × SEC_PER_TAP` 算完即扔的结果，
 * 谁改了 `pattern` 不会有人发现 `time` 已过期。存下动作数 + 当时单价后，
 * `levels:check` 能校 `time` 与定价方式一致；公式 v0.3 的校准面（bot 值 ↔ 人类
 * 实测 `t_act`）也有了对齐落点。
 *
 * `source` 两态：`bot` = 生成期先验；`playtest` = 已人工试玩，额外带
 * `tAct`（实测用时）/ `k`（紧度系数）/ `humanActions`（= 结算面板「N 击」），
 * 此时 `time = round(tAct × k)`（§5.0 公式 v0.3）。
 *
 * `clamped` = `taps × SEC_PER_TAP` 被 `LEVEL_TIME_MIN/MAX` 钳过 ⇒ `levels:check`
 * 的等式不变式跳过本关（钳位上下界住在 `tuning.ts`，本脚本不跨语言再抄一份）。
 */
export function pricingOf(res: MeasureResult, useFlow = false) {
    // §3.5 v2.03（用户 2026-11-22 令）：定价档 = **24 槽**（TRAY_TIER_SLOTS[1]），
    // 不再用 12 槽基础档 —— 「按 24 槽计算，保持紧凑」。stepsByCap 仍三档全留作设计依据。
    const pricingCap = TRAY_TIER_SLOTS[1]!;
    const steps = res.stepsByCap[pricingCap] ?? res.steps;
    const basePricing = {
        source: 'bot' as const,
        steps,
        stepsLB: res.actionsLB,
        /** 步数取自哪一档容量（§3.5 v2.03：定价档 = 24 槽）。 */
        baseCap: pricingCap,
        /** 三档容量实测步数（设计依据，⛔ 不参与 `time` 计算）。 */
        stepsByCap: res.stepsByCap,
        taps: res.taps,
        actionsSplit: res.split,
        /** 定价自变量 = 点击数 + 豆数保底；单价按难度档取 `SEC_PER_TAP_BY_TIER[tier]` / `MIN_SEC_PER_BEAD_BY_TIER[tier]`。 */
        tier: res.tier,
        secPerTap: SEC_PER_TAP_BY_TIER[res.tier] ?? SEC_PER_TAP_BY_TIER[1]!,
        minSecPerBead: MIN_SEC_PER_BEAD_BY_TIER[res.tier] ?? MIN_SEC_PER_BEAD_BY_TIER[1]!,
        beadCount: res.beadCount,
        /** 步数单价：自查 v1.0 起只服务规模闸/门禁⑦，⛔ 不再参与 `time` 推导。 */
        secPerStep: SEC_PER_STEP,
        peakTrayUsed12: res.peakTrayUsed12,
        trayFullHits12: res.trayFullHits12,
        cleared: res.cleared,
    };
    if (useFlow) {
        return {
            ...basePricing,
            formula: 'flow-v2' as const,
            flowTime: res.flow.time,
            clamped: res.flow.clamped,
        };
    }
    return {
        ...basePricing,
        /** 定价基准档系数（`STAR_TIER_K[1]` = 2★ 档）。 */
        tierK: STAR_TIER_K[1]!,
        clamped: measuredLevelTimeByTaps(res.taps, res.tier, res.beadCount).clamped,
    };
}

interface PatternDoc {
    cols: number;
    rows: number;
    pattern: string[];
    misplaced?: string[];
    swaps?: unknown[];
    levelDraft?: { time?: number | null; cols?: number; rows?: number; pattern?: string[]; misplaced?: string[]; swaps?: unknown[] };
    report?: { difficulty?: unknown } & Record<string, unknown>;
}
interface LevelsDoc {
    levels: BeadsLevelRaw[];
}
/** 真源层关卡 = 运行时形状 + dev-only `pricing`（产物不含，故**不进** `BeadsLevelRaw`）。 */
type SourceLevel = BeadsLevelRaw & { readonly pricing?: ReturnType<typeof pricingOf> };

const argv = process.argv.slice(2);
const target = argv.find((a) => !a.startsWith('--'));
const idArg = argv.indexOf('--id');
const wantId = idArg >= 0 ? Number(argv[idArg + 1]) : null;
const patch = argv.includes('--patch');
const useFlow = argv.includes('--flow');
if (!target) {
    console.error('用法：beads-bot.ts <pattern.json | level.json | levels.json> [--id N] [--patch] [--flow]');
    process.exit(2);
}

const doc = JSON.parse(readFileSync(target, 'utf8')) as PatternDoc & Partial<LevelsDoc & { levels: SourceLevel[] } & SourceLevel>;
const results: MeasureResult[] = [];

if (Array.isArray(doc.levels)) {
    // levels JSON 模式：逐关（或 `--id` 单关）。
    for (const lv of doc.levels) {
        if (wantId !== null && lv.id !== wantId) continue;
        results.push(measureBoard(lv));
    }
    if (patch) {
        for (const res of results) {
            const i = doc.levels.findIndex((l) => l.id === res.id);
            // 实测值回写真源（sync-levels-data 随后同步进 src/cocos）；整体替换而非赋值
            // —— `BeadsLevelRaw.time` 是 readonly（关卡数据不可局部突变）。
            if (i >= 0) {
                doc.levels[i] = {
                    ...doc.levels[i]!,
                    time: useFlow ? res.flow.time : res.time,
                    ...(useFlow ? { starTierK: [...res.flow.starTierK] } : {}),
                    pricing: pricingOf(res, useFlow),
                };
            }
        }
        writeFileSync(target, JSON.stringify(doc, null, 2) + '\n');
    }
} else if (Array.isArray(doc.pattern) && !doc.levelDraft) {
    // 单关源 JSON 模式（如 design/levels/singles/L00066.json）。
    const rawLevel = doc as unknown as BeadsLevelRaw;
    const res = measureBoard(rawLevel);
    results.push(res);
    if (patch) {
        const nextDoc = {
            ...doc,
            time: useFlow ? res.flow.time : res.time,
            ...(useFlow ? { starTierK: [...res.flow.starTierK] } : {}),
            pricing: pricingOf(res, useFlow),
        };
        writeFileSync(target, JSON.stringify(nextDoc, null, 2) + '\n');
    }
} else {
    // pattern.json 模式（beads-gen 产物）：用 levelDraft 装盘。
    const d = doc.levelDraft;
    if (!d || !Array.isArray(d.pattern)) {
        console.error('pattern.json 缺 levelDraft.pattern（mis=none 或错位构造失败）');
        process.exit(3);
    }
    const res = measureBoard({
        id: 900,
        name: 'beads-gen 产物',
        cols: d.cols as number,
        rows: d.rows as number,
        time: LEVEL_TIME_MAX,
        swaps: (d.swaps as BeadsLevelRaw['swaps']) ?? [],
        cycleProfile: 'short',
        decoys: [],
        pattern: d.pattern as string[],
        ...(Array.isArray(d.misplaced) ? { misplaced: d.misplaced as string[] } : {}),
    } as BeadsLevelRaw);
    results.push(res);
    if (patch) {
        // 写回位置 = **前端契约**：beads-studio `index.html` 读 `report.difficulty.{score,timeEst,misplaced}`，
        // 装盘读 `levelDraft.time`。字段名不变，值源从 v0.1 公式换成实测；
        // `taps`/`bMed`/`split`/`blockers` 是 v0.2 新增的取证字段。
        if (doc.levelDraft) {
            doc.levelDraft.time = useFlow ? res.flow.time : res.time;
            if (useFlow) (doc.levelDraft as Record<string, unknown>).starTierK = [...res.flow.starTierK];
            (doc.levelDraft as Record<string, unknown>).pricing = pricingOf(res, useFlow);
        }
        if (doc.report) {
            doc.report.difficulty = {
                score: res.difficulty,
                timeEst: useFlow ? res.flow.time : res.time,
                misplaced: res.m,
                taps: res.taps,
                bMed: res.bMed,
                split: res.split,
                steps: res.steps,
                cleared: res.cleared,
                tier: res.tier,
                peakTrayUsed12: res.peakTrayUsed12,
                trayFullHits12: res.trayFullHits12,
                openingBlobs: res.openingBlobs,
                cEff: res.cEff,
                flow: res.flow,
                secPerTap: SEC_PER_TAP_BY_TIER[res.tier] ?? SEC_PER_TAP_BY_TIER[1]!,
                secPerStep: SEC_PER_STEP,
                blockers: res.blockers,
                formula: useFlow ? 'flow-v2（双分量心流模型）' : 'v1.0（真引擎实测点击数 × 按四档难度的秒/点击）',
            };
        }
        writeFileSync(target, JSON.stringify(doc, null, 2) + '\n');
    }
}

for (const res of results) {
    console.error(
        `${res.name} ${res.dims}｜M=${res.m}｜B_med=${res.bMed}｜taps=${res.taps}` +
        `（mv${res.split.moves}/放${res.split.places}/直${res.split.directFills}/取${res.split.retrieves}）` +
        `｜通关=${res.cleared ? 'Y' : 'N'}` +
        `｜time=${res.time}s｜tray12=${res.peakTrayUsed12}/${TRAY_BASE_SLOTS}(满${res.trayFullHits12})｜flow=${res.flow.time}/${res.flow.t2}/${res.flow.t3}s｜D=${res.difficulty}` +
        (res.blockers.length ? `｜⛔ ${res.blockers.join('；')}` : '') +
        (res.warnings.length ? `｜⚠ ${res.warnings.join('；')}` : ''),
    );
}
// stdout 末行 = 调用方契约（`server.mjs measureWithBot/measureCells` 直接 JSON.parse）：
// 除 `MeasureResult` 本身外附带 `pricing` 溯源块 ⇒ 调用方不重建构造式，单一真源在 `pricingOf`。
const out = results.map((r) => ({ ...r, pricing: pricingOf(r, useFlow) }));
console.log(JSON.stringify(out.length === 1 ? out[0] : out));
if (results.some((r) => r.blockers.length > 0)) process.exit(4); // 硬拦：调用方据退出码拒产/拒收
