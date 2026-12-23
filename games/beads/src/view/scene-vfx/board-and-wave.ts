/**
 * `scene-vfx` 切片 · **解环器 / 成组落座 / 选中抬起 / 扫光 / 波纹**（Wave F4d · WXG-T-1407）。
 *
 * 从宿主 `view/scene-vfx.ts` 逐字迁出（零包络数值/曲线/输出槽语义变化）：
 * G2′ `vfx_solver_restore`（§1.6.2a）、§5 选中抬起、G3 `vfx_powerup_sweep`（§1.6.3）、
 * G4 `vfx_complete_wave`（§1.6.4）与 `colorWavePulse` 全部包络与输出槽。
 * tuning 常量按符号直连 `config/tuning/<subfile>.js`（⛔ barrel）；⛔ 反引宿主、零同级 runtime 互引。
 *
 * ⚠️ `easeInOut` / `easeIn` / `easeOut` 为宿主私有工具的**同构副本**（F4b 判例，逐字同构），
 * 改动须与宿主史及其他子片同步（正本见 git 史 `view/scene-vfx.ts` L91–106）。
 */

import {
    GROUP_LAND_MIN_GAP_MS,
    GROUP_LAND_SPREAD_MS,
    GROUP_LAND_TOTAL_MS,
    SOLVER_HINT_MS,
    SOLVER_PER_BEAD_MS,
    SOLVER_STAGGER_MS,
    SWEEP_TAN,
    SWEEP_WIDTHS,
    SWEEP_X_FROM,
    SWEEP_X_TO,
    SWEEP_Y_MAX,
    SWEEP_Y_MIN,
} from '../../config/tuning/motion-solver.js';
import {
    SELECT_LIFT_PEAK_T,
    SELECT_LIFT_REBOUND,
    SELECT_LIFT_STAGGER,
} from '../../config/tuning/motion-feedback.js';
import {
    WAVE_COL_DELAY_MS,
    WAVE_LIFT_PX,
    WAVE_MS,
    WAVE_RISE_RATIO,
    WAVE_SCALE_PEAK,
    WAVE_WINDOW_MIN_MS,
} from '../../config/tuning/motion-wave.js';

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
