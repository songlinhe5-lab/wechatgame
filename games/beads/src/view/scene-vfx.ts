/**
 * 场景级 VFX 包络（WXG-T-146 · T-128「动态质感章」落码②）。
 *
 * 规格正本：`art/assets-spec.md` §1.6.3（`vfx_powerup_sweep`）与 §1.6.4（`vfx_complete_wave`）；
 * 毫秒真源：`design/ux/ux-spec.md` §5「道具生效」400ms /「过关庆祝」800ms + 20ms/列。
 *
 * 本模块只放**纯函数**（进度 → 几何/幅值），不 import `cc`/DOM/`wx`、不持任何状态（L3/L5）；
 * 命令发射留在 `view-model.ts`，逐帧计时槽留在 `game/beads-game.ts`。
 *
 * G2′（§1.6.2a 解环器归位）的相 B **不在此重列落座公式** —— 规格写「逐字复用 §1.6.1」
 * ⇒ 直接调 `bead-render.ts::fillPopEnvelope`；本模块只给逐颗的**局部相位与环 α**。
 */

import {
    BATCH_PULSE_BIG_SCALE,
    BATCH_PULSE_MED_SCALE,
    CONFETTI_FALL_FACTOR,
    CONFETTI_FADE_START,
    CONFETTI_GOLDEN_ANGLE,
    CONFETTI_GOLDEN_RATIO,
    CONFETTI_H,
    CONFETTI_MAIN_COUNT,
    CONFETTI_SPAWN_STEP_Y,
    CONFETTI_SPIN_TURNS,
    CONFETTI_SWAY_CYCLES,
    CONFETTI_SWAY_PX,
    CONFETTI_W,
    DENIED_PRESS_MS,
    DENIED_PRESS_SCALE_TROUGH,
    DENIED_PRESS_TROUGH_MS,
    DESIGN_H,
    DESIGN_W,
    FLIGHT_ARC_SCALE_PEAK,
    IMPACT_FLASH_ALPHA_MAX,
    IMPACT_RING_ALPHA_MAX,
    IMPACT_RING_RADIUS_END,
    IMPACT_RING_RADIUS_START,
    IMPACT_SQUASH_PRESS_RATIO,
    IMPACT_SQUASH_REBOUND_RATIO,
    NEIGHBOR_RIPPLE_DELAY_MS,
    NEIGHBOR_RIPPLE_MS,
    NEIGHBOR_RIPPLE_SCALE_PEAK,
    POWERUP_BRUSH_STRANDS,
    POWERUP_IRON_FILL_ALPHA,
    POWERUP_FX_IRON_MS,
    POWERUP_IRON_PRESS_MS,
    POWERUP_IRON_PRESS_SCALE,
    POWERUP_IRON_WAVE_ALPHA,
    POWERUP_SIEVE_HOP_PX,
    POWERUP_SIEVE_RATTLE_CYCLES,
    POWERUP_SIEVE_RATTLE_PX,
    SOLVER_HINT_MS,
    GROUP_LAND_MIN_GAP_MS,
    GROUP_LAND_SPREAD_MS,
    GROUP_LAND_TOTAL_MS,
    IRON_CELL_FUSE_MS,
    IRON_FINALE_MS,
    IRON_LIFT_PEAK_SCALE,
    IRON_PAPER_BASE_ALPHA,
    IRON_REDUCE_MOTION_MS,
    IRON_STAGE1_MS,
    IRON_STAGE2_END_MS,
    IRON_STAGE2_START_MS,
    IRON_STAGE3_END_MS,
    IRON_STAGE3_START_MS,
    IRON_STAGE4_END_MS,
    IRON_STAGE4_START_MS,
    SOLVER_STAGGER_MS,
    SOLVER_PER_BEAD_MS,
    SELECT_LIFT_PEAK_T,
    SELECT_LIFT_REBOUND,
    SELECT_LIFT_STAGGER,
    SWEEP_TAN,
    SWEEP_WIDTHS,
    SWEEP_X_FROM,
    SWEEP_X_TO,
    SWEEP_Y_MAX,
    SWEEP_Y_MIN,
    TIMER_BOUNCE_SCALE_MAX,
    URGENT_SPRINT_S,
    WAVE_COL_DELAY_MS,
    WAVE_LIFT_PX,
    WAVE_MS,
    WAVE_RISE_RATIO,
    WAVE_SCALE_PEAK,
    WAVE_WINDOW_MIN_MS,
} from '../config/tuning.js';
import { resolveBeadMaterialImpact } from '../config/bead-material-feedback.js';

/** 规格只写通用名 `easeInOut(p)`（§1.6.3 未钉具体曲线）⇒ 实现取 **smoothstep**（首末速度 0）。 */
function easeInOut(p: number): number {
    const u = p < 0 ? 0 : p > 1 ? 1 : p;
    return u * u * (3 - 2 * u);
}

/** ease-in（§1.6.2/§1.6.4 的「落下 / 被吸走」侧）：`p²`。 */
function easeIn(p: number): number {
    const u = p < 0 ? 0 : p > 1 ? 1 : p;
    return u * u;
}

/** ease-out（§1.6.4「鼓起」侧）：与 `wrongFlashAlpha` 同族的 `p(2−p)` 写法。 */
function easeOut(p: number): number {
    const u = p < 0 ? 0 : p > 1 ? 1 : p;
    return u * (2 - u);
}

// G2′ `vfx_solver_restore`（§1.6.2a）
// ⚠️ 总时长的**单一真源 = `tuning.solverSequenceMs`**（game 侧定计时窗口也要用它）⇒
//    本模块只放「相位 → 幅值」的纯函数，不重复那份公式（漂移先例 = §1.6.4 `lodLayers`）。

/**
 * 相 A 状态环 α：`sin(π·t/200)` ⇒ 单峰、**0 往复**（不违 D2）。
 * D1（`reduceMotion`）**不关停本相**：纯 α 通道、非形变非位移（§1.6.2a D1 行）。
 */
export function solverHintAlpha(tMs: number): number {
    if (tMs <= 0 || tMs >= SOLVER_HINT_MS) return 0;
    return Math.sin((Math.PI * tMs) / SOLVER_HINT_MS);
}

/**
 * 相 B 第 `step` 颗的**局部**落座相位 `p ∈ (0,1)`；未轮到 / 已走完 ⇒ 0。
 * `0` 兼作「未激活」哨兵（与 G1 `placeProgress`、G3/G4 同族约定 ⇒ 视图守卫 `> 0`）。
 * 拿到 `p` 后送 `bead-render.ts::fillPopEnvelope(p, reduceMotion, out)`——相 B 不重列公式。
 */
export function solverBeadProgress(tMs: number, step: number): number {
    const tau = tMs - (SOLVER_HINT_MS + SOLVER_STAGGER_MS * step);
    if (tau <= 0 || tau >= SOLVER_PER_BEAD_MS) return 0;
    return tau / SOLVER_PER_BEAD_MS;
}

/**
 * **[T-244 七批 · 用户裁定「顺序上只要按照落珠顺序展现动画即可」]**
 * 第 `order` 颗落珠的**起播偏移**（ms）= `SPREAD × order / maxOrder`
 * ⟹ **每颗等差错峰**（80ms 预算内均分），落珠顺序 = `planGroupFill` 填充序（被点格 + BFS 由近及远）
 * ⟹ 视觉上仍是「由近及远逐颗浮现」，只是**同环不再强制同时**（顺序即语义，不再按环聚合）。
 *
 * - ⛔ **总时长与颗数无关**：`SPREAD(80) + PER_BEAD(120) = 200ms` 恒定（用户硬上限 0.2 秒）。
 * - ⛔ game 侧 `totalMs` 用**同式**（跨层同式，注释互指；game 不依赖 view 故不复用函数）。
 * - ⚠ 口径史：环号（BFS 同环同时）↔ 落珠序号（每颗错峰）在 T-244 二~七批间摇摆过两轮，
 *   最终按用户裁定取**落珠序号**；`chebyshev` 因此删了又复活、复活又删。
 */
/** [T-244 甲案] 错峰**预算**（ms）：`min(SPREAD, (n−1) × MIN_GAP)` ⟹ 1 颗时 = 0（单颗独占整窗）。 */
export function groupLandSpreadMs(maxOrder: number): number {
    if (maxOrder <= 0) return 0;
    return Math.min(GROUP_LAND_SPREAD_MS, maxOrder * GROUP_LAND_MIN_GAP_MS);
}

export function groupLandOffsetMs(order: number, maxOrder: number): number {
    if (maxOrder <= 0) return 0;
    return (groupLandSpreadMs(maxOrder) * order) / maxOrder;
}

/** [T-244 甲案] 单颗落位窗（ms）= 总时长 − 错峰预算 ⟹ 1 颗 200ms / 2 颗 135ms / 3+ 70ms。 */
export function groupLandPerBeadMs(maxOrder: number): number {
    return Math.max(1, GROUP_LAND_TOTAL_MS - groupLandSpreadMs(maxOrder));
}

/**
 * **[T-244 修正二批]** 落位**下落位移**（y 向上）：`(1−p)² × DROP` —— ease-out 落体
 * （起步快、末段缓到位），`p` = 该珠的落位包络进度（与压下 pop 同一个 `p`）。
 * 走 `lift` 通道（G4 波浪同款）⟹ 与 `scale` 压下互不冲突（两通道正交）。
 */
export function groupLandDropDy(p: number, dropPx: number): number {
    const q = Math.min(1, Math.max(0, p));
    return (1 - q) * (1 - q) * dropPx;
}

// ───────────────────────── §5 选中抬起（v1.5-r16：错峰 + ease-in-out + 回弹）

/**
 * **组内错峰相位**：同一帧里把“从锚揭开”读出来，而不是整组齐跳（实测 L2/L4 的选中组 = 24/18 颗）。
 *
 * 名序 = `snap.boardGroupRows` 的下标 —— 该数组由 game 侧按**消费序**填（`planConsumeOrder`，
 * 锚恒在序首，WXG-T-186）⇒ 视图只读序号，⛔ 不在本层重算 BFS（L5，也不与玩法序漂耦）。
 * 形式上沿用 `solverBeadProgress` 的「逐颗局部相位」思路，但走**同窗口偏移**：总时长不变
 * ⇒ **零新增毫秒值**（与 G2′ 需要逐颗累加时长的口径不同）。首颗占 `[0, 1−SPREAD]`、
 * 组尾占 `[SPREAD, 1]` ⇒ 组尾与首颗同在 `p = 1` 到位（不留悬珠）。
 *
 * D1（`reduceMotion`）**不走本函数**（调用侧直接给 1：无斜坡、无错峰、无回弹）。
 */
export function liftStaggerPhase(
    progress: number,
    rank: number,
    lastRank: number,
): number {
    const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 1;
    if (!(lastRank > 0) || !(rank > 0)) {
        return Math.min(1, p / (1 - SELECT_LIFT_STAGGER));
    }
    const q = Math.min(1, rank / lastRank) * SELECT_LIFT_STAGGER;
    return Math.max(0, Math.min(1, (p - q) / (1 - SELECT_LIFT_STAGGER)));
}

/**
 * **抬起曲线：ease-in-out 升 + 一次回弹**（用户 2026-09-26 要求）。
 *
 * 形状：`[0, PEAK_T]` 走 ease-in-out 升到 `1 + REBOUND`（过冲），`[PEAK_T, 1]` 走 ease-in-out
 * 落回 `1` ⇒ “拿起来、“抖一下”定住”。分段在 `PEAK_T` 处连续（两段各取到 `1+R`）；
 * **两端精确 `f(0) = 0`、`f(1) = 1`** ⇒ 稳态抬起量不变（现有 Δy 类判据不漂）。
 * 缓动复用本模块已有的 `easeInOut`（smoothstep，与 `sweepCenterX` 同源），⛔ 不另开一份。
 *
 * 入参 = `liftStaggerPhase` 的**本珠相位**；非有限入参按 1（已到位）处理——与旧 `easeOutQuad`
 * 同口径（避免异常值把珠永远压在底面）。
 */
export function liftEase(p: number): number {
    const x = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 1;
    if (x <= SELECT_LIFT_PEAK_T) {
        return (1 + SELECT_LIFT_REBOUND) * easeInOut(x / SELECT_LIFT_PEAK_T);
    }
    return 1 + SELECT_LIFT_REBOUND *
        (1 - easeInOut((x - SELECT_LIFT_PEAK_T) / (1 - SELECT_LIFT_PEAK_T)));
}

// ───────────────────────────────── G3 `vfx_powerup_sweep`（§1.6.3）

/** 层数固定 3（核心 / 中 / 广）；绘制序 = **反序**（先广后核心 ⇒ 后画的更亮）。 */
export const SWEEP_LAYER_COUNT = 3;

/** 斜带中心线在**底部**（`y = SWEEP_Y_MIN`）处的 x。`p` 为归一化进度。 */
export function sweepCenterX(p: number): number {
    return SWEEP_X_FROM + (SWEEP_X_TO - SWEEP_X_FROM) * easeInOut(p);
}

/**
 * 第 `i` 层（0=核心 / 1=中 / 2=广）的四角写入 `out[0..7]` 并返回 `out`。
 *
 * 斜切方向：y 越大 x 越靠右 ⇒ 顶部相对底部右移 `SWEEP_TAN × (Y_MAX − Y_MIN) ≈ 442px`（20°）。
 * `[WXG-T-211-A / ADR-0024]` 本参数的**动机已核销**：`polygon()` 过去按引用保存 points，
 * 共用 scratch 会让上一帧命令跟着变形；现在建令当刻就把顶点拷进帧内 arena（值语义），
 * 跨帧复用 scratch 不再串形。此处保留「调用方每次新建」的现状只是为了不把无关改动
 * 混进本单的零视觉对拍，不是还必要。
 */
export function sweepQuad(i: number, centerX: number, out: number[], dy = 0): number[] {
    const half = (SWEEP_WIDTHS[i] ?? SWEEP_WIDTHS[0]!) / 2;
    const yTop = SWEEP_Y_MAX + dy; // `[WXG-T-280]` 动态高：顶缘随 HUD 带上移，不盖 HUD
    out[0] = centerX - half + SWEEP_TAN * SWEEP_Y_MIN;
    out[1] = SWEEP_Y_MIN;
    out[2] = centerX + half + SWEEP_TAN * SWEEP_Y_MIN;
    out[3] = SWEEP_Y_MIN;
    out[4] = centerX + half + SWEEP_TAN * yTop;
    out[5] = yTop;
    out[6] = centerX - half + SWEEP_TAN * yTop;
    out[7] = yTop;
    return out;
}

// ───────────────────────────────── G4 `vfx_complete_wave`（§1.6.4）

/**
 * 单列窗口时长 `W`（§1.6.4「派生」行的**唯一自洽推导**，不新造时长）：
 * `W = max(WAVE_WINDOW_MIN_MS, totalMs − colDelayMs × (cols − 1))`
 * ⇒ cols=13 → 560ms；cols=7 → 680ms；cols=1 → 800ms。
 *
 * [T-244 十七批] 后两参有默认值 = G4 原样 ⇒ **既有调用点逐字不变**；单色对齐波浪只换
 * 时长/错峰两个入参（⛔ 不在调用方重列本式，免得两处推导错开）。
 */
export function waveWindowMs(
    cols: number,
    totalMs: number = WAVE_MS,
    colDelayMs: number = WAVE_COL_DELAY_MS,
): number {
    const c = cols < 1 ? 1 : cols;
    return Math.max(WAVE_WINDOW_MIN_MS, totalMs - colDelayMs * (c - 1));
}

export interface WaveEnvelope {
    /** 珠体缩放（⛔ 不乘 `outer`，见 §1.6.1 层序死结论）。 */
    scale: number;
    /** 微抬（px，单峰 0 往复）。 */
    dy: number;
    /** 该列是否处于动画中（`0 < p < 1`）⇒ 决定是否走 LOD 降层。 */
    active: boolean;
}

/**
 * 第 `j` 列在总时长进度 `t ∈ [0, 总时长]` 下的波形（列错峰 `colDelayMs`）。
 *
 * 结果写入 `out` 并返回 —— 热路径零分配：调用方在循环**外**建一个槽整帧复用。
 *
 * [T-244 十七批] `colDelayMs` / `liftPx` 默认值 = G4 原值 ⇒ G4 调用点不传即逐字不变；
 * 单色对齐波浪传 `COLOR_WAVE_*`（错峰更紧 + 跳高 = 选中抬起同值）。⛔ 只拆这两个旋钮，
 * 曲线形状（`WAVE_RISE_RATIO` / `WAVE_SCALE_PEAK` / 单峰 `sin`）**没有分家**。
 */
export function waveEnvelope(
    j: number,
    t: number,
    windowMs: number,
    out: WaveEnvelope,
    colDelayMs: number = WAVE_COL_DELAY_MS,
    liftPx: number = WAVE_LIFT_PX,
): WaveEnvelope {
    const tau = t - colDelayMs * j;
    if (tau <= 0) {
        out.scale = 1;
        out.dy = 0;
        out.active = false; // 未轮到 ⇒ 满层静息（波浪前沿的「质感落差」正来自这里）
        return out;
    }
    const p = tau >= windowMs ? 1 : tau / windowMs;
    if (p >= 1) {
        out.scale = 1;
        out.dy = 0;
        out.active = false; // 该列已回静息
        return out;
    }
    out.scale =
        p < WAVE_RISE_RATIO
            ? 1 + (WAVE_SCALE_PEAK - 1) * easeOut(p / WAVE_RISE_RATIO)
            : WAVE_SCALE_PEAK -
            (WAVE_SCALE_PEAK - 1) * easeIn((p - WAVE_RISE_RATIO) / (1 - WAVE_RISE_RATIO));
    out.dy = liftPx * Math.sin(Math.PI * p);
    out.active = true;
    return out;
}

/**
 * [WXG-T-1211 二十一批 · 治 R3「被看见的一下」] `pulse` 档单峰：**快起慢落**（峰在 p=0.25），
 * 端点 0、窗口内极值点恰 1（零往复 ⇒ §3.8 ≤3Hz 与「α 极值点 ≤1」判例同族）。
 * 旧 `sin(πp)` 对称包络高于半峰仅 ≈100ms（200ms 窗）⇒ 读作「一闪而过」；
 * 本式 × 新 400ms 闪窗 ⇒ 半峰可读段 ≈200ms，尾段（p 0.5→1.0）为可读余晖。
 * ⛔ 不改 `waveEnvelope` 本体（G4 / `jump` 共用）；⛔ 不新建包络文件——单函数即全部。
 */
export function colorWavePulse(p: number): number {
    return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(p));
}

// ───────────────────────────────── G8 `vfx_iron_finale`（WXG-T-1164 → WXG-T-1353 v4.6 四拍手作烫熨）

/**
 * 烫熨演出逐帧状态（[WXG-T-1353] 规格正本 = v4.6 spec §2.3）。
 *
 * 调用方在格循环**外**建槽整帧复用（热路径零分配，与 `WaveEnvelope` 同族约定）；
 * `ironFinaleEnvelope` 每帧**无条件覆写全部 9 字段** ⇒ 零跨帧粘连。
 */
export interface IronFinaleState {
    active: boolean;
    stage: 0 | 1 | 2 | 3 | 4;
    elapsedMs: number;
    sweepProgress: number;
    paperAlpha: number;
    paperDropProgress: number;
    peelProgress: number;
    liftScale: number;
    sparkleProgress: number;
}

/** 归一化钳位（本模块既有各函数内联同式，G8 起收为一个局部式）。 */
function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** easeInOutSine（拍 2 热压半熔平滑推进）。 */
function easeInOutSine(p: number): number {
    return 0.5 - 0.5 * Math.cos(Math.PI * clamp01(p));
}

/**
 * 进度 `p ∈ [0,1]`（分母 = game 侧激活窗长：正常 `IRON_FINALE_MS` 1650 / D1 `IRON_REDUCE_MOTION_MS` 400）
 * → 四拍包络，写入 `out`。
 *
 * · `p <= 0` ⇒ 全字段归零 + `active = false`（静态快路径哨兵，调用侧守卫 `active`）。
 * · D1（`reduceMotion`）⇒ 400ms **静态暖光晕**：单峰 α、`liftScale ≡ 1`、`peelProgress ≡ 0`、无星屑。
 * · 正常 ⇒
 *   - 拍 1（`0..280ms`）：前半复位、后半 `paperDropProgress: 0→1`，`paperAlpha: 0→0.32`；
 *   - 拍 2（`280..1020ms`）：`sweepProgress = easeInOutSine`，`paperAlpha` 稳态 `0.32`（零跳闪）；
 *   - 拍 3（`1020..1380ms`）：`peelProgress: 0→1`，`paperAlpha = 0.32 × (1 - peelProgress)`（无缝揭纸）；
 *   - 拍 4（`1380..1650ms`）：`liftScale = 1 → 1.045 → 1` 单峰，`sparkleProgress: 0→1`。
 */
export function ironFinaleEnvelope(
    progress: number,
    reduceMotion: boolean,
    out: IronFinaleState,
): void {
    if (progress <= 0) {
        out.active = false;
        out.stage = 0;
        out.elapsedMs = 0;
        out.sweepProgress = 0;
        out.paperAlpha = 0;
        out.paperDropProgress = 0;
        out.peelProgress = 0;
        out.liftScale = 1;
        out.sparkleProgress = 0;
        return;
    }
    const p = clamp01(progress);
    out.active = true;
    if (reduceMotion) {
        out.stage = 2;
        out.elapsedMs = p * IRON_REDUCE_MOTION_MS;
        out.sweepProgress = p;
        out.paperAlpha = IRON_PAPER_BASE_ALPHA * Math.sin(Math.PI * p);
        out.paperDropProgress = 0;
        out.peelProgress = 0;
        out.liftScale = 1;
        out.sparkleProgress = 0;
        return;
    }
    const t = p * IRON_FINALE_MS;
    out.elapsedMs = t;
    if (t < IRON_STAGE1_MS) {
        const half = IRON_STAGE1_MS * 0.5;
        out.stage = 1;
        out.sweepProgress = 0;
        out.paperDropProgress = clamp01((t - half) / half);
        out.paperAlpha = IRON_PAPER_BASE_ALPHA * out.paperDropProgress;
        out.peelProgress = 0;
        out.liftScale = 1;
        out.sparkleProgress = 0;
    } else if (t < IRON_STAGE2_END_MS) {
        const u2 = (t - IRON_STAGE2_START_MS) / (IRON_STAGE2_END_MS - IRON_STAGE2_START_MS);
        out.stage = 2;
        out.sweepProgress = easeInOutSine(u2);
        out.paperDropProgress = 1;
        out.paperAlpha = IRON_PAPER_BASE_ALPHA;
        out.peelProgress = 0;
        out.liftScale = 1;
        out.sparkleProgress = 0;
    } else if (t < IRON_STAGE3_END_MS) {
        const p3 = clamp01((t - IRON_STAGE3_START_MS) / (IRON_STAGE3_END_MS - IRON_STAGE3_START_MS));
        out.stage = 3;
        out.sweepProgress = 1;
        out.paperDropProgress = 1;
        out.peelProgress = p3;
        out.paperAlpha = IRON_PAPER_BASE_ALPHA * (1 - p3);
        out.liftScale = 1;
        out.sparkleProgress = 0;
    } else {
        const p4 = clamp01((t - IRON_STAGE4_START_MS) / (IRON_STAGE4_END_MS - IRON_STAGE4_START_MS));
        out.stage = 4;
        out.sweepProgress = 1;
        out.paperDropProgress = 1;
        out.peelProgress = 1;
        out.paperAlpha = 0;
        out.liftScale = 1 + (IRON_LIFT_PEAK_SCALE - 1) * Math.sin(Math.PI * p4);
        out.sparkleProgress = p4;
    }
}

/**
 * 格 `(row, col)` 在演出时刻 `elapsedMs` 的**融合进度** `∈ [0,1]`（0 = 未扫到，1 = 完全闭缝）。
 *
 * 错峰 = 行列对角序（`(row+col)` 归一）⇒ 与 45° 光带前沿同向（「从左到右」沿用 G4 语义）。
 * 派生钉死（spec §3.2）：横穿可用跨度 = `STAGE2_END − STAGE2_START − CELL_FUSE`（末格恰在
 * 段2 收尾帧到 `fuseP = 1`，无截尾）。D1 ⇒ 全盘**均匀**去缝（无空间错峰）。
 * `rows + cols − 2 === 0`（1×1 极小盘）⇒ 分母取 1，零 NaN（S4-1）。
 */
export function ironCellFuseProgress(
    row: number,
    col: number,
    rows: number,
    cols: number,
    elapsedMs: number,
    reduceMotion: boolean,
): number {
    if (reduceMotion) return clamp01(elapsedMs / IRON_REDUCE_MOTION_MS);
    const d = (row + col) / Math.max(1, rows + cols - 2);
    const travelSpan = IRON_STAGE2_END_MS - IRON_STAGE2_START_MS - IRON_CELL_FUSE_MS;
    const tArrive = IRON_STAGE2_START_MS + d * travelSpan;
    return clamp01((elapsedMs - tArrive) / IRON_CELL_FUSE_MS);
}

// G7 `vfx_denied_press`（§1.6.7）：分段逐帧公式的正本在规格卡，**零位移/零 α/零描边/零色变**
// ⇒ 本函数只产一个 scale（clamp [0.96, 1.00]）；D1 退化环在 `view-model.ts` 消费处分支。

/**
 * 轻压包络（`assets-spec §1.6.7` 逐帧公式）：进度 `p ∈ [0,1]` → scale。
 * `t < 40ms`：`1.00 − 0.04·easeOut(t/40)`；`t ≥ 40ms`：`0.96 + 0.04·easeOut((t−40)/80)`
 * ⇒ 谷 0.96@40ms，两端恒 1.00（与 G1 同族的 ease-out 写法，不二次过冲）。
 */
export function deniedPressScale(p: number): number {
    const u = p < 0 ? 0 : p > 1 ? 1 : p;
    const t = u * DENIED_PRESS_MS;
    return t < DENIED_PRESS_TROUGH_MS
        ? 1 - (1 - DENIED_PRESS_SCALE_TROUGH) * easeOut(t / DENIED_PRESS_TROUGH_MS)
        : DENIED_PRESS_SCALE_TROUGH +
        (1 - DENIED_PRESS_SCALE_TROUGH) *
        easeOut((t - DENIED_PRESS_TROUGH_MS) / (DENIED_PRESS_MS - DENIED_PRESS_TROUGH_MS));
}

// ───────────────────────── G6 结算彩带（§1.6.6 · WXG-T-153）
//
// 零 RNG（L4）：44 枚的位置/相位/错高/层全部由 idx 黄金比派生，同输入同画面；
// 本模块只给「idx + 进度 → 几何」纯函数，颜色数组住 `palette.ts`（消费方在 view-model）。

/** idx ∈ [0,44)：黄金比均布 x = 750 × frac(idx × 0.618)（不聚不空）。 */
export function confettiBaseX(idx: number): number {
    const v = idx * CONFETTI_GOLDEN_RATIO;
    return DESIGN_W * (v - Math.floor(v));
}

/** 黄金角错相（度）：摆动相位与旋转初相同源，相邻枚不齐平。 */
export function confettiPhaseDeg(idx: number): number {
    return idx * CONFETTI_GOLDEN_ANGLE;
}

/** 五档错高（idx mod 5，规格卡原式）：起点在屏底往上阶梯分布，避免齐平运动。 */
export function confettiSpawnY(idx: number, top: number = DESIGN_H): number {
    return top - (idx % 5) * CONFETTI_SPAWN_STEP_Y;
}

/** idx < 36 ⇒ MAIN（面板遮罩之前）；其余 ⇒ FOREGROUND（面板之后）。 */
export function confettiIsForeground(idx: number): boolean {
    return idx >= CONFETTI_MAIN_COUNT;
}

/** 逐帧标量态（复用对象写入；命令只抄标量 ⇒ 与 `WaveState` 同判例）。 */
export interface ConfettiBeadState {
    x: number;
    y: number;
    theta: number;
    alpha: number;
}

/**
 * 逐帧（§1.6.6 公式**字面移植**）：`y = spawnY − 1334×1.15×easeIn(p)` ⇒ y 单调**递减**
 * （设计坐标 **y 向上** ⇒ 递减 = 屏面下落，目视「飘落」与卡文案一致；旧注「递减 = 上行出屏」
 * 系误按 y 向下读，**差异 2 已闭合**——用户 2026-09-17「认可」+ burst v2.1 实证，见 §1.6.6 回写注）。
 * 横向摆动 2 周期；旋转 1.25 转 ⇒ 1.25Hz < 3Hz（D2）；`p ≥ 0.7` 线性淡出防硬切。`p` 钳制 [0,1]。
 */
export function confettiFrame(
    idx: number,
    p: number,
    out: ConfettiBeadState,
    /** 动态高：屏顶设计 y（缺省 = 1334 基准 ⇒ 既有调用逐字不变）；落距同按它缩放。 */
    top: number = DESIGN_H,
): ConfettiBeadState {
    const u = p < 0 ? 0 : p > 1 ? 1 : p;
    const phase = confettiPhaseDeg(idx);
    out.x =
        confettiBaseX(idx) +
        CONFETTI_SWAY_PX *
        Math.sin(2 * Math.PI * (CONFETTI_SWAY_CYCLES * u + phase / 360));
    out.y =
        confettiSpawnY(idx, top) - top * CONFETTI_FALL_FACTOR * easeIn(u);
    out.theta = 360 * CONFETTI_SPIN_TURNS * u + phase;
    out.alpha =
        u < CONFETTI_FADE_START
            ? 1
            : Math.max(0, 1 - (u - CONFETTI_FADE_START) / (1 - CONFETTI_FADE_START));
    return out;
}

/**
 * 无旋转变换通道 ⇒ 逐帧算四角（规格卡几何式，hw=3/hh=7）。`out` 为 8-float 扁平点列，
 * `off` 指定写入段偏移（默认 0 兼容旧调用）。
 * `[v1.4·WXG-T-128 裁定 B（用户 2026-09-17）]` 支持写入**预分配 scratch 缓 冲的段**：
 * 调用方传 `Float32Array(352)` + `off = idx × 8` ⇒ 44 枚各占固定 8-float 段、逐帧整段重写。
 * `[WXG-T-211-A / ADR-0024]` `polygon()` 不再以 subarray **视图引用**这段，而是在建令
 * 当刻逐浮点拷进帧内 arena ⇒「段在下一帧前不得改写」的旧纪律作废；预分配本身仍有效
 * （它省掉的是每帧 44 次数组分配，而不是拷贝）。
 */
export function confettiQuad(
    cx: number,
    cy: number,
    thetaDeg: number,
    out: number[] | Float32Array,
    off = 0,
): number[] | Float32Array {
    const hw = CONFETTI_W / 2;
    const hh = CONFETTI_H / 2;
    const r = (thetaDeg * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    out[off] = cx - hw * c - hh * s;
    out[off + 1] = cy - hw * s + hh * c;
    out[off + 2] = cx + hw * c - hh * s;
    out[off + 3] = cy + hw * s + hh * c;
    out[off + 4] = cx + hw * c + hh * s;
    out[off + 5] = cy + hw * s - hh * c;
    out[off + 6] = cx - hw * c + hh * s;
    out[off + 7] = cy - hw * s - hh * c;
    return out;
}

// ──────────────────────────────────────────────────────────────────────
// [WXG-T-1285 · beads-phase2-impact-and-flight-feel spec §3.3] 核心打击与飞行手感包络。
// 全部纯函数：单峰 0 往复（≤3Hz 红线）、零分配写 `out` 槽（或纯标量返回）、
// 非法/越界输入安全钳位、`reduceMotion` 干净退化。`fillPopEnvelope`（bead-render.ts）
// 原函数逐字节不动（spec §5 Out of Scope）。
// ──────────────────────────────────────────────────────────────────────

/** J1-1 触底挤压包络输出槽（`impactSquashEnvelope` 原地写值，零分配）。 */
export interface ImpactSquashState {
  scaleX: number;
  scaleY: number;
  flashAlpha: number;
}

/** J1-1 冲击环包络输出槽（`impactRingEnvelope` 原地写值，零分配）。 */
export interface ImpactRingState {
  radiusRatio: number;
  alpha: number;
}

/** 高光闪窗（正常/退化共口径）：`flashAlpha` 在 `[0, 0.75]` 单峰 `sin`，`> 0.75` 恒 `0`。 */
const IMPACT_FLASH_WINDOW_RATIO = 0.75;

/**
 * J1-1 触底挤压回弹 + 暖白高光闪（材质差异化）。
 *
 * · 非法/越界（`!isFinite(p) || p <= 0 || p >= 1`）⇒ `(1, 1, 0)`（零残留）；
 * · `reduceMotion` ⇒ 形变归零（`scaleX ≡ scaleY ≡ 1`），仅留单峰微高光
 *   （峰值 ≤ `IMPACT_FLASH_ALPHA_MAX × 0.65 × flashMul`）；
 * · 正常态三段：`[0, 0.32]` 压实至 `(squashX, squashY)`、`(0.32, 0.72]` 回弹至
 *   `(reboundX, reboundY)`、`(0.72, 1]` 收定 `(1, 1)`；α 峰值 ≤ `IMPACT_FLASH_ALPHA_MAX × flashMul`。
 */
export function impactSquashEnvelope(
  popProgress: number,
  materialId: string | undefined,
  reduceMotion: boolean,
  out: ImpactSquashState,
): ImpactSquashState {
  const p = popProgress;
  if (!Number.isFinite(p) || p <= 0 || p >= 1) {
    out.scaleX = 1;
    out.scaleY = 1;
    out.flashAlpha = 0;
    return out;
  }
  const impact = resolveBeadMaterialImpact(materialId);
  const flashShape = p <= IMPACT_FLASH_WINDOW_RATIO
    ? Math.sin((Math.PI * p) / IMPACT_FLASH_WINDOW_RATIO)
    : 0;
  if (reduceMotion) {
    out.scaleX = 1;
    out.scaleY = 1;
    out.flashAlpha = flashShape * IMPACT_FLASH_ALPHA_MAX * 0.65 * impact.flashMul;
    return out;
  }
  if (p <= IMPACT_SQUASH_PRESS_RATIO) {
    // 压实段：1 → (squashX, squashY)
    const t = p / IMPACT_SQUASH_PRESS_RATIO;
    out.scaleX = 1 + (impact.squashX - 1) * t;
    out.scaleY = 1 + (impact.squashY - 1) * t;
  } else if (p <= IMPACT_SQUASH_REBOUND_RATIO) {
    // 回弹段：(squashX, squashY) → (reboundX, reboundY)
    const t = (p - IMPACT_SQUASH_PRESS_RATIO) / (IMPACT_SQUASH_REBOUND_RATIO - IMPACT_SQUASH_PRESS_RATIO);
    out.scaleX = impact.squashX + (impact.reboundX - impact.squashX) * t;
    out.scaleY = impact.squashY + (impact.reboundY - impact.squashY) * t;
  } else {
    // 收定段：(reboundX, reboundY) → (1, 1)
    const t = (p - IMPACT_SQUASH_REBOUND_RATIO) / (1 - IMPACT_SQUASH_REBOUND_RATIO);
    out.scaleX = impact.reboundX + (1 - impact.reboundX) * t;
    out.scaleY = impact.reboundY + (1 - impact.reboundY) * t;
  }
  out.flashAlpha = flashShape * IMPACT_FLASH_ALPHA_MAX * impact.flashMul;
  return out;
}

/**
 * J1-1 冲击环扩散包络（零往复：半径单调外扩、α 单调衰减到 0）。
 * `reduceMotion` 或越界 ⇒ `(0, 0)`（零图元）。
 */
export function impactRingEnvelope(
  progress: number,
  reduceMotion: boolean,
  out: ImpactRingState,
): ImpactRingState {
  const p = progress;
  if (reduceMotion || !Number.isFinite(p) || p <= 0 || p >= 1) {
    out.radiusRatio = 0;
    out.alpha = 0;
    return out;
  }
  out.radiusRatio = IMPACT_RING_RADIUS_START + (IMPACT_RING_RADIUS_END - IMPACT_RING_RADIUS_START) * p;
  out.alpha = IMPACT_RING_ALPHA_MAX * (1 - p);
  return out;
}

/**
 * J1-2 整盘轻缩脉冲（**仅 scale 返回值，结构性无 dx/dy** ⇒ §3.8 零位移震屏）：
 * 三角单峰 `1 → peak → 1`（`tier >= 2` 峰值 `BATCH_PULSE_BIG_SCALE`、`tier === 1`
 * 峰值 `BATCH_PULSE_MED_SCALE`、`tier <= 0` 恒 `1`）；两端与 `reduceMotion` 恒 `1`。
 */
export function batchPulseScale(
  progress: number,
  tier: number,
  reduceMotion: boolean,
): number {
  const p = progress;
  if (reduceMotion || !Number.isFinite(p) || p <= 0 || p >= 1) return 1;
  const peak = tier >= 2 ? BATCH_PULSE_BIG_SCALE : tier === 1 ? BATCH_PULSE_MED_SCALE : 1;
  if (peak === 1) return 1;
  const t = p < 0.5 ? p / 0.5 : (1 - p) / 0.5;
  return 1 + (peak - 1) * t;
}

/**
 * J1-2 邻珠 1 圈涟漪（仅 scale、零位移）：`elapsedMs <= NEIGHBOR_RIPPLE_DELAY_MS`
 * 或 `>= NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS` 或 `reduceMotion` 恒 `1`；
 * 窗内单峰 `1 + NEIGHBOR_RIPPLE_SCALE_PEAK 增量 × sin(πp)`（0 往复）。
 */
export function neighborRippleScale(
  elapsedMs: number,
  reduceMotion: boolean,
): number {
  if (reduceMotion || !Number.isFinite(elapsedMs) || elapsedMs <= NEIGHBOR_RIPPLE_DELAY_MS) return 1;
  const end = NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS;
  if (elapsedMs >= end) return 1;
  const p = (elapsedMs - NEIGHBOR_RIPPLE_DELAY_MS) / NEIGHBOR_RIPPLE_MS;
  return 1 + (NEIGHBOR_RIPPLE_SCALE_PEAK - 1) * Math.sin(Math.PI * p);
}

/**
 * J4-1 飞行弧线高度透视缩放：`(0, 1)` 内 `1 + FLIGHT_ARC_SCALE_PEAK × sin(πp)`
 * （峰 ≈ 1.12×）；非法/越界/`reduceMotion` 恒 `1`。只乘尺寸，中心坐标逐像素不变
 * （兼容既有飞行几何断言）。
 */
export function flightArcScale(
  progress: number,
  reduceMotion: boolean,
): number {
  const p = progress;
  if (reduceMotion || !Number.isFinite(p) || p <= 0 || p >= 1) return 1;
  return 1 + FLIGHT_ARC_SCALE_PEAK * Math.sin(Math.PI * p);
}

// ──────────────────────────────────────────────────────────────────────
// `[WXG-T-1290 · spec §3.4]` 三道具专属手作演出（包 C）——零分配纯函数：
// 全单峰 0 往复、零 `Math.random()`、`reduceMotion` 退化；只算几何/幅值（L5）。
// ──────────────────────────────────────────────────────────────────────

/** 烫熨（`windowRestore`）包络输出槽（`ironPowerupEnvelopeInto` 原地写值，零分配）。 */
export interface IronPowerupEnvelope {
  pressScale: number;
  frameAlpha: number;
  fillAlpha: number;
  waveProgress: number;
  waveAlpha: number;
  steamProgress: number;
}

/** 烫熨压框「贴合窗」占比 = `POWERUP_IRON_PRESS_MS / POWERUP_FX_IRON_MS`（≈ 0.333）。 */
const IRON_PRESS_FRAC = POWERUP_IRON_PRESS_MS / POWERUP_FX_IRON_MS;
/** 烫熨柔框淡出尾窗占比。 */
const IRON_FADE_TAIL = 0.2;

/**
 * `windowRestore` 6×6 暖铜压框 + 暖光底 + 框内 45° 热波 + 蒸汽上飘的**包络**（0–1 进度）。
 * · 越界（`!isFinite || p<=0 || p>=1`）⇒ 全零（未起播 / 已到点，零图元）；
 * · `reduceMotion` ⇒ 静态 1.00× 暖金柔框（`frameAlpha/fillAlpha` 定值，无热波/蒸汽）；
 * · 正常：压框 `1.08×→1.00×`（`easeOut` 于 `[0, IRON_PRESS_FRAC]`）；柔框淡入淡出；
 *   热波/蒸汽仅在压合后窗内，均单峰 `sin(π·t)` 0 往复；α 上阈分别 ≤ `0.16 / 0.22`。
 */
export function ironPowerupEnvelopeInto(
  progress: number,
  reduceMotion: boolean,
  out: IronPowerupEnvelope,
): void {
  const p = progress;
  if (!Number.isFinite(p) || p <= 0 || p >= 1) {
    out.pressScale = 1;
    out.frameAlpha = 0;
    out.fillAlpha = 0;
    out.waveProgress = 0;
    out.waveAlpha = 0;
    out.steamProgress = 0;
    return;
  }
  if (reduceMotion) {
    out.pressScale = 1;
    out.frameAlpha = 1;
    out.fillAlpha = POWERUP_IRON_FILL_ALPHA;
    out.waveProgress = 0;
    out.waveAlpha = 0;
    out.steamProgress = 0;
    return;
  }
  out.pressScale =
    p <= IRON_PRESS_FRAC
      ? 1 + (POWERUP_IRON_PRESS_SCALE - 1) * (1 - easeOut(p / IRON_PRESS_FRAC))
      : 1;
  const env = clamp01(p / IRON_PRESS_FRAC) * clamp01((1 - p) / IRON_FADE_TAIL);
  out.frameAlpha = env;
  out.fillAlpha = POWERUP_IRON_FILL_ALPHA * env;
  const sweep = clamp01((p - IRON_PRESS_FRAC) / (1 - IRON_PRESS_FRAC));
  out.waveProgress = sweep;
  out.waveAlpha = POWERUP_IRON_WAVE_ALPHA * Math.sin(Math.PI * sweep);
  out.steamProgress = sweep;
}

/**
 * `randomRestore` 相 A（`0 < solverElapsedMs < SOLVER_HINT_MS`）点名珠局格**微晃 X 偏移**：
 * 三角往复 `RATTLE_CYCLES` 次（每颗按 `cellIndex` 错相），严格落 `[-RATTLE_PX, +RATTLE_PX]`；
 * `reduceMotion` 或非窗内 ⇒ `0`（零屏震、零图元）。纯函数、零分配。
 */
export function sieveRattleOffsetX(
  solverElapsedMs: number,
  cellIndex: number,
  reduceMotion: boolean,
): number {
  if (reduceMotion || !Number.isFinite(solverElapsedMs)) return 0;
  if (solverElapsedMs <= 0 || solverElapsedMs >= SOLVER_HINT_MS) return 0;
  const t = solverElapsedMs / SOLVER_HINT_MS;
  const phase = t * POWERUP_SIEVE_RATTLE_CYCLES * Math.PI * 2 + cellIndex * 0.7;
  return POWERUP_SIEVE_RATTLE_PX * Math.sin(phase);
}

/**
 * `randomRestore` 相 B 落座珠**高拱跳落抬升**（抛物单峰）：`HOP_PX × 4p(1-p)`，`p` 越界钳 `[0,1]`；
 * `reduceMotion` ⇒ `0`。纯函数、零分配。
 */
export function sieveHopLiftPx(popProgress: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(popProgress)) return 0;
  const p = popProgress < 0 ? 0 : popProgress > 1 ? 1 : popProgress;
  return POWERUP_SIEVE_HOP_PX * 4 * p * (1 - p);
}

/**
 * `trayRestore` 单束流线采样点（托盘起槽 → 盘面终点格）：二次 Bezier，控制点 = 起终点中点
 * 沿**垂直方向**按 `strand` 偏移（`strand` 奇偶决定凹向），确定性弓高。零 `Math.random()`、零分配。
 */
export function brushStreamlinePointInto(
  t: number,
  strand: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  out: { x: number; y: number },
): void {
  const u = clamp01(t);
  const mx = (x0 + x1) * 0.5;
  const my = (y0 + y1) * 0.5;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  // 垂直单位法向（len=0 ⇒ 零偏移，退化为直线）。
  const nx = len > 0 ? -dy / len : 0;
  const ny = len > 0 ? dx / len : 0;
  // 束号 → 弓高（中间束最直、两侧最弯），奇偶决定凹向。
  const bend = (strand - (POWERUP_BRUSH_STRANDS - 1) * 0.5) * (len > 0 ? len * 0.12 : 0);
  const cx = mx + nx * bend;
  const cy = my + ny * bend;
  const inv = 1 - u;
  out.x = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
  out.y = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
}

// ──────────────────────────────────────────────────────────────────────
// `[WXG-T-1291 · spec §3.3]` 通用飞钟弧线 / 倒计时胶囊弹跳 / 结算数字滚动
// —— 零分配纯函数，零 `Math.random()`（L4），`reduceMotion` 优雅退化。
// ──────────────────────────────────────────────────────────────────────

/** 飞钟弧线中点偏移（design px，向左/上偏）。 */
const TIME_FLY_ARC_OFFSET = 56;
/** 飞钟采样输出槽（`timeFlyPointInto` 原地写值，零分配）。 */
export interface TimeFlyPoint {
  x: number;
  y: number;
  alpha: number;
}

/**
 * `+Xs` 飞钟二次贝塞尔柔和上弧采样（写进 `out`，零分配）：
 * 控制点 = 起终点中点向左/上各偏 `56px`；`alpha` 前 15% 淡入、末 20% 收拢。
 */
export function timeFlyPointInto(
  progress: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  out: TimeFlyPoint,
): void {
  const p = clamp01(progress);
  const cx = (x0 + x1) * 0.5 - TIME_FLY_ARC_OFFSET;
  const cy = (y0 + y1) * 0.5 + TIME_FLY_ARC_OFFSET;
  const inv = 1 - p;
  out.x = inv * inv * x0 + 2 * inv * p * cx + p * p * x1;
  out.y = inv * inv * y0 + 2 * inv * p * cy + p * p * y1;
  const fadeIn = p < 0.15 ? p / 0.15 : 1;
  const fadeOut = p > 0.8 ? Math.max(0, (1 - p) / 0.2) : 1;
  out.alpha = fadeIn * fadeOut;
}

/**
 * 倒计时胶囊弹跳缩放：`reduceMotion` 或越界 ⇒ `1`；窗内单峰
 * `1 + (TIMER_BOUNCE_SCALE_MAX - 1) × sin(πp)`（0 往复）。纯函数、零分配。
 */
export function timerBounceScale(progress: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(progress) || progress <= 0 || progress >= 1) return 1;
  return 1 + (TIMER_BOUNCE_SCALE_MAX - 1) * Math.sin(Math.PI * progress);
}

/**
 * 结算数字滚动：`reduceMotion` 或 `elapsedMs >= durationMs`（或时长非法）⇒ 终值
 * `Math.round(target)`；否则 ease-out cubic：`Math.round(target × (1 − (1 − t)³))`。
 */
export function rollDisplayInt(
  target: number,
  elapsedMs: number,
  durationMs: number,
  reduceMotion: boolean,
): number {
  if (!Number.isFinite(target)) return 0;
  if (reduceMotion || !Number.isFinite(durationMs) || durationMs <= 0 || !Number.isFinite(elapsedMs)) {
    return Math.round(target);
  }
  if (elapsedMs >= durationMs) return Math.round(target);
  const t = clamp01(elapsedMs / durationMs);
  const eased = 1 - (1 - t) * (1 - t) * (1 - t);
  return Math.round(target * eased);
}

// ──────────────────────────────────────────────────────────────────────
// `[WXG-T-1294 · spec §3.2]` 包 D2：进关亚麻卷帘 / 取消选中缓落 / 托盘抽屉展开
// —— 零分配纯函数，零 `Math.random()`（L4），`reduceMotion` 优雅退化。
// ──────────────────────────────────────────────────────────────────────

/**
 * 进关亚麻卷帘对开进度：`reduceMotion` 或越界（`<=0` / `>=1`）返 `1`（已完全打开）；
 * 窗内 ease-in-out smoothstep `p²(3 − 2p)`（单峰零往复；起势缓，首帧仍近乎合拢）。
 */
export function curtainSlideFraction(progress: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(progress) || progress <= 0 || progress >= 1) return 1;
  const p = clamp01(progress);
  return p * p * (3 - 2 * p);
}

/**
 * 进关卷帘遮罩 α：`reduceMotion` 或越界返 `0`；`p < 0.75` 满档 `1`；
 * `0.75..1` 线性淡出至 `0`（单峰 0 往复）。
 */
export function curtainOverlayAlpha(progress: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(progress) || progress <= 0 || progress >= 1) return 0;
  if (progress < 0.75) return 1;
  return clamp01((1 - progress) / 0.25);
}

/**
 * 取消选中缓落抬起比：`reduceMotion` 或越界或 `startLiftRatio <= 0` 返 `0`；
 * 窗内 `clamp01(startLiftRatio) × (1 − p)²`（ease-out 归位）。
 */
export function deselectDropLiftRatio(progress: number, startLiftRatio: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(progress) || progress <= 0 || progress >= 1 || !(startLiftRatio > 0)) return 0;
  const u = 1 - clamp01(progress);
  return clamp01(startLiftRatio) * u * u;
}

/**
 * 托盘扩容抽屉展开显示高度：`reduceMotion` 或越界返 `toH`；窗内以柔和 easeOutBack
 * （`c1 = 1.1`）从 `fromH` 插值至 `toH`，结果钳不低于 `min(fromH, toH)`。
 */
export function trayExpandDisplayHeight(fromH: number, toH: number, progress: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(progress) || progress <= 0 || progress >= 1) return toH;
  if (!Number.isFinite(fromH) || !Number.isFinite(toH)) return toH;
  const c1 = 1.1;
  const c3 = c1 + 1;
  const u = clamp01(progress) - 1;
  const eased = 1 + c3 * u * u * u + c1 * u * u;
  const h = fromH + (toH - fromH) * eased;
  const minH = fromH < toH ? fromH : toH;
  return h < minH ? minH : h;
}

/**
 * 托盘扩容新增行槽位/珠子 α：`reduceMotion` 或越界或 `fromRows <= 0` 或既有行（`row < fromRows`）
 * 返 `1`；新增行按列左→右错峰（`delay = clamp01(col / 12) × 0.35`）在剩余窗口内 `0→1` 线性淡入。
 */
export function trayExpandRowAlpha(
  row: number,
  fromRows: number,
  col: number,
  progress: number,
  reduceMotion: boolean,
): number {
  if (
    reduceMotion ||
    !Number.isFinite(progress) ||
    progress <= 0 ||
    progress >= 1 ||
    !(fromRows > 0) ||
    row < fromRows
  ) {
    return 1;
  }
  const delay = clamp01(col / 12) * 0.35;
  const window = 1 - delay;
  if (window <= 0) return 1;
  if (progress <= delay) return 0;
  return clamp01((progress - delay) / window);
}

// ──────────────────────────────────────────────────────────────
// `[WXG-T-1350 · spec §3.2]` Wave 1-B：告急钟摆 / 夹心环线宽 / 寻珠收拢半径
// —— 零分配纯函数（模块级出参复用），零 `Math.random()`（L4），`reduceMotion` 优雅退化。
// ──────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 三层高反差夹心环线宽（设计 px）。 */
export interface SandwichRingWidths {
  readonly haloW: number;
  readonly inkW: number;
  readonly mainW: number;
}

type MutableSandwichRingWidths = { -readonly [K in keyof SandwichRingWidths]: SandwichRingWidths[K] };
const _sandwichWidths: MutableSandwichRingWidths = { haloW: 0, inkW: 0, mainW: 0 };

/**
 * E2 三层夹心环线宽（`spec §3.2`）：
 * `haloW = clamp(gridCell × 0.22, 2.8, 6.5)`、`inkW = clamp(gridCell × 0.06, 1.0, 1.5)`、
 * `mainW = clamp(gridCell × 0.14, 1.8, 3.5)`。
 * 返回模块级复用出参（热路径零分配）⇒ 调用方须立即消费，⛔ 保存引用跨帧比较。
 */
export function sandwichRingWidths(gridCell: number): SandwichRingWidths {
  const cell = Number.isFinite(gridCell) && gridCell > 0 ? gridCell : 0;
  _sandwichWidths.haloW = clamp(cell * 0.22, 2.8, 6.5);
  _sandwichWidths.inkW = clamp(cell * 0.06, 1.0, 1.5);
  _sandwichWidths.mainW = clamp(cell * 0.14, 1.8, 3.5);
  return _sandwichWidths;
}

/** 寻珠收拢环屏幕最小可见半径保底（设计 px；对应 `spec §3.2`「>= 26px → >= 12px」）。 */
export const LOCATE_PULSE_MIN_START_RADIUS_PX = 26;
export const LOCATE_PULSE_MIN_RADIUS_PX = 12;

/**
 * E1 寻珠收拢环屏幕半径（设计 px）：`gridCell × (1.15 → 0.56 格)` ease-out 单调收拢
 * （零往复；`p` 钳 `[0,1]`）。`[T-Fix-02 · 一轮盲审 P1]` 起点/终点各取屏幕最小保底
 * （`max(cell × 1.15, 26) → max(cell × 0.56, 12)`）后线性收拢 ⇒ 密盘（`cell = 10`）仍严格
 * `26 → 12` 单调递减、不退化死圆；常规盘 `cell = 36` 仍为 `41.4 → 20.16`（零变化）。
 */
export function locatePulseScreenRadius(gridCell: number, progress: number): number {
  const cell = Number.isFinite(gridCell) && gridCell > 0 ? gridCell : 0;
  const p = Number.isFinite(progress) ? clamp01(progress) : 0;
  const eased = 1 - (1 - p) * (1 - p);
  const rStart = Math.max(cell * 1.15, LOCATE_PULSE_MIN_START_RADIUS_PX);
  const rEnd = Math.max(cell * 0.56, LOCATE_PULSE_MIN_RADIUS_PX);
  return rStart + (rEnd - rStart) * eased;
}

/** 告急闹钟两段递进包络出参。 */
export interface UrgentClockState {
  readonly scale: number;
  readonly angleRad: number;
  readonly tintSprint: boolean;
}

type MutableUrgentClockState = { -readonly [K in keyof UrgentClockState]: UrgentClockState[K] };
const _urgentClock: MutableUrgentClockState = { scale: 1, angleRad: 0, tintSprint: false };

const URGENT_BEAT_PERIOD_MS = 1000;
const URGENT_BEAT_ACTIVE_MS = 300;
const URGENT_WARN_SCALE_PEAK = 1.1;
const URGENT_WARN_ANGLE_RAD = (6 * Math.PI) / 180;
const URGENT_SPRINT_SCALE_PEAK = 1.14;
const URGENT_SPRINT_ANGLE_RAD = (10 * Math.PI) / 180;

/**
 * U1 告急闹钟两段递进包络（`spec §3.2`）：
 * - `!urgentVisual` ⇒ 恒等（`scale=1, angleRad=0, tintSprint=false`）；
 * - `reduceMotion` ⇒ 静态退化（`scale=1, angleRad=0, tintSprint=urgentSprint`）；
 * - 正常：每秒单拍（拍内 300ms 单峰 `0→1→0` 停稳 700ms）；预警段 `1.10× / ±6°`，
 *   冲刺段（`urgentSprint` 或 `remaining <= URGENT_SPRINT_S`）`1.14× / ±10°` + `tintSprint=true`。
 * 返回模块级复用出参（热路径零分配）⇒ 调用方须立即消费，⛔ 保存引用跨帧比较。
 */
export function urgentClockEnvelope(
  remaining: number,
  urgentVisual: boolean,
  urgentSprint: boolean,
  pulseClock: number,
  reduceMotion: boolean,
): UrgentClockState {
  const sprint = urgentSprint || (Number.isFinite(remaining) && remaining <= URGENT_SPRINT_S);
  if (!urgentVisual) {
    _urgentClock.scale = 1;
    _urgentClock.angleRad = 0;
    _urgentClock.tintSprint = false;
    return _urgentClock;
  }
  if (reduceMotion) {
    _urgentClock.scale = 1;
    _urgentClock.angleRad = 0;
    _urgentClock.tintSprint = sprint;
    return _urgentClock;
  }
  const clock = Number.isFinite(pulseClock) ? pulseClock : 0;
  const phase = ((clock % URGENT_BEAT_PERIOD_MS) + URGENT_BEAT_PERIOD_MS) % URGENT_BEAT_PERIOD_MS;
  if (phase >= URGENT_BEAT_ACTIVE_MS) {
    _urgentClock.scale = 1;
    _urgentClock.angleRad = 0;
    _urgentClock.tintSprint = sprint;
    return _urgentClock;
  }
  const u = phase / URGENT_BEAT_ACTIVE_MS; // 0..1
  const hump = Math.sin(Math.PI * u); // 0 → 1 → 0（停稳）
  const swing = Math.sin(2 * Math.PI * u); // 0 → +1 → 0 → -1 → 0（± 双向）
  const peakScale = sprint ? URGENT_SPRINT_SCALE_PEAK : URGENT_WARN_SCALE_PEAK;
  const peakAngle = sprint ? URGENT_SPRINT_ANGLE_RAD : URGENT_WARN_ANGLE_RAD;
  _urgentClock.scale = 1 + (peakScale - 1) * hump;
  _urgentClock.angleRad = peakAngle * swing;
  _urgentClock.tintSprint = sprint;
  return _urgentClock;
}
