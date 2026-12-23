/**
 * `scene-vfx` 切片 · **烫豆终章 / 轻压 / 结算彩带**（Wave F4d · WXG-T-1407）。
 *
 * 从宿主 `view/scene-vfx.ts` 逐字迁出（零包络数值/曲线/输出槽语义变化）：
 * G8 `vfx_iron_finale`（WXG-T-1353 v4.6 四拍手作烫熨）、G7 `vfx_denied_press`（§1.6.7）、
 * G6 结算彩带（§1.6.6 · WXG-T-153）。`easeInOutSine` 仅本段使用，随本文件落位。
 * tuning 常量按符号直连 `config/tuning/<subfile>.js`（⛔ barrel）；⛔ 反引宿主、零同级 runtime 互引。
 *
 * ⚠️ `easeIn` / `easeOut` / `clamp01` 为宿主私有工具的**同构副本**（F4b 判例，逐字同构），
 * 改动须与宿主史及其他子片同步（正本见 git 史 `view/scene-vfx.ts` L97–106 / L349）。
 */

import {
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
} from '../../config/tuning/motion-hint.js';
import { DESIGN_H, DESIGN_W } from '../../config/tuning/layout.js';
import {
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
} from '../../config/tuning/motion-wave.js';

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

/** 归一化钳位（本模块既有各函数内联同式，G8 起收为一个局部式）。 */
function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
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
