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
    CONFETTI_FALL_FACTOR, CONFETTI_FADE_START, CONFETTI_GOLDEN_ANGLE, CONFETTI_GOLDEN_RATIO,
    CONFETTI_H, CONFETTI_MAIN_COUNT, CONFETTI_SPAWN_STEP_Y, CONFETTI_SPIN_TURNS, CONFETTI_SWAY_CYCLES,
    CONFETTI_SWAY_PX, CONFETTI_W, DENIED_PRESS_MS, DENIED_PRESS_SCALE_TROUGH, DENIED_PRESS_TROUGH_MS,
    FINALE_CANNON_GRAVITY_PX, FINALE_CANNON_RANGE_PX, FINALE_CANNON_SPREAD_RAD, FINALE_CONFETTI_CANNONS,
    FINALE_CONFETTI_PER_SIDE, FINALE_FIREWORK_ROCKETS, FINALE_FIREWORK_SPARKS, FINALE_FIREWORK_TRAIL,
    FINALE_POOL_MAX, FINALE_ROCKET_DELAYS,
} from '../../config/tuning/motion-hint.js';
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../../config/tuning/layout.js';
import { COMBO_PLAQUE_INK, PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../config/vfx-themes.js';
import type { BeadsSnapshot } from '../../game/state.js';
import { withAlpha } from '../palette.js';
import {
    IRON_CELL_FUSE_MS, IRON_COMPACT_CELL_FUSE_MS, IRON_COMPACT_FINALE_MS, IRON_COMPACT_LIFT_PEAK_SCALE,
    IRON_COMPACT_STAGE1_MS, IRON_COMPACT_STAGE2_END_MS, IRON_COMPACT_STAGE2_START_MS, IRON_COMPACT_STAGE3_END_MS,
    IRON_COMPACT_STAGE3_START_MS, IRON_COMPACT_STAGE4_END_MS, IRON_COMPACT_STAGE4_START_MS,
    IRON_FINALE_MS, IRON_LIFT_PEAK_SCALE, IRON_PAPER_BASE_ALPHA, IRON_REDUCE_MOTION_MS,
    IRON_STAGE1_MS, IRON_STAGE2_END_MS, IRON_STAGE2_START_MS, IRON_STAGE3_END_MS, IRON_STAGE3_START_MS,
    IRON_STAGE4_END_MS, IRON_STAGE4_START_MS,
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
    grand = true,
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
    const totalMs = grand ? IRON_FINALE_MS : IRON_COMPACT_FINALE_MS;
    const s1End = grand ? IRON_STAGE1_MS : IRON_COMPACT_STAGE1_MS;
    const s2Start = grand ? IRON_STAGE2_START_MS : IRON_COMPACT_STAGE2_START_MS;
    const s2End = grand ? IRON_STAGE2_END_MS : IRON_COMPACT_STAGE2_END_MS;
    const s3Start = grand ? IRON_STAGE3_START_MS : IRON_COMPACT_STAGE3_START_MS;
    const s3End = grand ? IRON_STAGE3_END_MS : IRON_COMPACT_STAGE3_END_MS;
    const s4Start = grand ? IRON_STAGE4_START_MS : IRON_COMPACT_STAGE4_START_MS;
    const s4End = grand ? IRON_STAGE4_END_MS : IRON_COMPACT_STAGE4_END_MS;
    const liftPeak = grand ? IRON_LIFT_PEAK_SCALE : IRON_COMPACT_LIFT_PEAK_SCALE;
    const t = p * totalMs;
    out.elapsedMs = t;
    if (t < s1End) {
        const half = s1End * 0.5;
        out.stage = 1;
        out.sweepProgress = 0;
        out.paperDropProgress = clamp01((t - half) / half);
        out.paperAlpha = IRON_PAPER_BASE_ALPHA * out.paperDropProgress;
        out.peelProgress = 0;
        out.liftScale = 1;
        out.sparkleProgress = 0;
    } else if (t < s2End) {
        const u2 = (t - s2Start) / (s2End - s2Start);
        out.stage = 2;
        out.sweepProgress = easeInOutSine(u2);
        out.paperDropProgress = 1;
        out.paperAlpha = IRON_PAPER_BASE_ALPHA;
        out.peelProgress = 0;
        out.liftScale = 1;
        out.sparkleProgress = 0;
    } else if (t < s3End) {
        const p3 = clamp01((t - s3Start) / (s3End - s3Start));
        out.stage = 3;
        out.sweepProgress = 1;
        out.paperDropProgress = 1;
        out.peelProgress = p3;
        out.paperAlpha = IRON_PAPER_BASE_ALPHA * (1 - p3);
        out.liftScale = 1;
        out.sparkleProgress = 0;
    } else {
        const p4 = clamp01((t - s4Start) / (s4End - s4Start));
        out.stage = 4;
        out.sweepProgress = 1;
        out.paperDropProgress = 1;
        out.peelProgress = 1;
        out.paperAlpha = 0;
        if (grand) {
            out.liftScale = p4 < 0.28
                ? 1 + (liftPeak - 1) * (1 - (1 - p4 / 0.28) * (1 - p4 / 0.28))
                : p4 < 0.60
                    ? liftPeak - (liftPeak - 1.04) * easeInOutSine((p4 - 0.28) / 0.32)
                    : 1.04 - 0.015 * ((p4 - 0.60) / 0.40);
        } else {
            out.liftScale = 1 + (liftPeak - 1) * Math.sin(Math.PI * p4);
        }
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
    _col: number,
    rows: number,
    _cols: number,
    elapsedMs: number,
    reduceMotion: boolean,
    grand = true,
): number {
    if (reduceMotion) return clamp01(elapsedMs / IRON_REDUCE_MOTION_MS);
    const s2Start = grand ? IRON_STAGE2_START_MS : IRON_COMPACT_STAGE2_START_MS;
    const s2End = grand ? IRON_STAGE2_END_MS : IRON_COMPACT_STAGE2_END_MS;
    const cellFuseMs = grand ? IRON_CELL_FUSE_MS : IRON_COMPACT_CELL_FUSE_MS;
    // `[WXG-T-1484]` 改按自上而下行序推进，与居中 S 形小熨斗自上而下压平轨迹视觉同拍。
    const d = row / Math.max(1, rows - 1);
    const travelSpan = s2End - s2Start - cellFuseMs;
    const tArrive = s2Start + d * travelSpan;
    return clamp01((elapsedMs - tArrive) / cellFuseMs);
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
    /** 纵轴半高缩放（3D 翻滚质感：`max(0.22, |cos(flip)|)`；缺省 1 ⇒ 旧调用逐字不变）。 */
    scaleY = 1,
): number[] | Float32Array {
    const hw = CONFETTI_W / 2;
    const hh = (CONFETTI_H / 2) * scaleY;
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

// ───────────────────────── `[WXG-T-1428 · spec §3.3]` 空中烟花 + 双彩带炮
// `[WXG-T-1434]` 3 枚礼花弹两段式（升空金尾白头 → 闪光球/扩散环/24 重力拖尾菊花 + 14 旋转 4 角星屑），
// 54 枚彩带纵轴乘 3D 翻滚缩放；预分配 ≤180 槽确定性粒子池（黄金比/黄金角，零 Math.random / 零分配）；reduceMotion 静退。
const _finalePool = new Float32Array(FINALE_POOL_MAX * 4);
const _finaleQuad = new Float32Array(8);
const _finaleStar = new Float32Array(16);
const FINALE_ROCKET_RISE_RATIO = 0.28;
const FINALE_ROCKET_BURST_RATIO = 1 - FINALE_ROCKET_RISE_RATIO;
const FINALE_ROCKET_LAUNCH_Y = 120;
const FINALE_ROCKET_TRAIL_LEN = 0.18;
const FINALE_FLASH_RATIO = 0.28;
const FINALE_BURST_GRAVITY_PX = 56;
const FINALE_BLINK_START = 0.45;
const FINALE_FIREWORK_COLORS = [
    COMBO_PLAQUE_INK.lv3Fill,
    WOOD_CONTROL_INK.dangerText,
    WOOD_CONTROL_INK.goldAccent,
    PLAY_PLAN_D_TOKENS.celadonMist,
] as const;
const FINALE_RIBBON_COLORS = [
    WOOD_CONTROL_INK.goldAccent,
    WOOD_CONTROL_INK.amberTabTop,
    WOOD_CONTROL_INK.dangerText,
    WOOD_CONTROL_INK.warmCreamSub,
    PLAY_PLAN_D_TOKENS.celadonMist,
    COMBO_PLAQUE_INK.lv4Stroke,
] as const;
const FINALE_GOLDEN_RATIO = 0.618;
const FINALE_GOLDEN_ANGLE_RAD = (137.5 * Math.PI) / 180;
// `[WXG-T-1447]` 模块级预分配礼花/彩带主题混色池（仅切换主题时重算，热路径零分配）。
const _finaleFireworkColorsBuf: string[] = ['', '', '', ''];
const _finaleRibbonColorsBuf: string[] = ['', '', '', '', '', ''];
let _cachedFinaleThemeId = '', _cachedFinaleTintRatio = -1;
const hexCh = (s: string, i: number) => Math.round(parseInt(s.slice(i, i + 2), 16));
const chHex = (n: number) => (n < 16 ? `0${n.toString(16)}` : n.toString(16));
function blendHex(a: string, b: string, r: number): string {
    const ch = (i: number) => Math.round(hexCh(a, i) + (hexCh(b, i) - hexCh(a, i)) * r);
    return `#${chHex(ch(1))}${chHex(ch(3))}${chHex(ch(5))}`.toUpperCase();
}
function ensureFinaleColors(t: VfxTheme): void {
    const r = t.finaleTintRatio;
    if (_cachedFinaleThemeId === t.id && _cachedFinaleTintRatio === r) return;
    _cachedFinaleThemeId = t.id; _cachedFinaleTintRatio = r;
    for (let i = 0; i < 4; i += 1) {
        const tint = i === 1 ? t.vfxGlow : i === 2 ? t.vfxSecondary : t.vfxAccent;
        _finaleFireworkColorsBuf[i] = blendHex(FINALE_FIREWORK_COLORS[i]!, tint, r);
    }
    for (let i = 0; i < 6; i += 1) {
        const tint = i === 1 || i === 3 ? t.vfxGlow : i === 2 || i === 5 ? t.vfxSecondary : t.vfxAccent;
        _finaleRibbonColorsBuf[i] = blendHex(FINALE_RIBBON_COLORS[i]!, tint, r);
    }
}
/** 双彩带炮 54 枚翻滚彩纸条 + 3 枚错峰两段式礼花弹（≤180 槽确定性粒子池）。 */
export function drawFinaleFireworks(builder: RenderModelBuilder, snap: BeadsSnapshot, theme: VfxTheme = DEFAULT_VFX_THEME): void {
    const p = snap.confettiProgress;
    if (!(p > 0) || p >= 1 || snap.reduceMotion) return;
    const useThemeColors = !theme.isClassic && theme.finaleTintRatio > 0;
    if (useThemeColors) ensureFinaleColors(theme);
    const fireworkColors: readonly string[] = useThemeColors ? _finaleFireworkColorsBuf : FINALE_FIREWORK_COLORS;
    const ribbonColors: readonly string[] = useThemeColors ? _finaleRibbonColorsBuf : FINALE_RIBBON_COLORS;
    const trailHeadHex = useThemeColors ? theme.vfxGlow : WOOD_CONTROL_INK.goldAccent;
    const pool = _finalePool;
    let slot = 0;
    for (let i = 0; i < FINALE_CONFETTI_CANNONS; i += 1) {
        const side = i < FINALE_CONFETTI_PER_SIDE ? 0 : 1;
        const k = side === 0 ? i : i - FINALE_CONFETTI_PER_SIDE;
        const frac = (k * FINALE_GOLDEN_RATIO) % 1;
        const u = Math.min(1, p / 0.95);
        const ease = 1 - (1 - u) * (1 - u);
        // y-up: cos(ang)>0 向右。左炮（side 0, ox=24）射向右上内侧用 0.32π;
        // 右炮（side 1, ox=726）射向左上内侧用 0.68π（cos<0）。[T-Fix-04] 修正原互换 bug。
        const baseAng = side === 0 ? Math.PI * 0.32 : Math.PI * 0.68;
        const ang = baseAng + (frac - 0.5) * 2 * FINALE_CANNON_SPREAD_RAD;
        const range = FINALE_CANNON_RANGE_PX * (0.72 + 0.28 * ((k * 0.381) % 1)) * ease;
        const ox = side === 0 ? 24 : DESIGN_W - 24;
        const oy = 120;
        const x = ox + Math.cos(ang) * range;
        const y = oy + Math.sin(ang) * range - FINALE_CANNON_GRAVITY_PX * u * u;
        const rot = 360 * 1.1 * u + frac * 360;
        const alpha = u > 0.75 ? (1 - u) / 0.25 : 1;
        pool[slot * 4] = x;
        pool[slot * 4 + 1] = y;
        pool[slot * 4 + 2] = rot;
        pool[slot * 4 + 3] = alpha;
        slot += 1;
    }
    for (let i = 0; i < FINALE_CONFETTI_CANNONS; i += 1) {
        const al = pool[i * 4 + 3]!;
        if (!(al > 0.01)) continue;
        const frac = (((i < FINALE_CONFETTI_PER_SIDE ? i : i - FINALE_CONFETTI_PER_SIDE) * FINALE_GOLDEN_RATIO) % 1);
        const u = Math.min(1, p / 0.95);
        const scaleY = Math.max(0.22, Math.abs(Math.cos(u * Math.PI * 4 + frac * Math.PI * 2)));
        confettiQuad(pool[i * 4]!, pool[i * 4 + 1]!, pool[i * 4 + 2]!, _finaleQuad, 0, scaleY);
        builder.polygon(_finaleQuad, {
            fill: withAlpha(ribbonColors[i % ribbonColors.length]!, al),
        }, 8);
    }
    for (let r = 0; r < FINALE_FIREWORK_ROCKETS; r += 1) {
        const delay = FINALE_ROCKET_DELAYS[r]!;
        const u = Math.min(1, Math.max(0, (p - delay) / (1 - delay)));
        if (u <= 0) continue;
        const cx = DESIGN_W * (0.24 + 0.26 * r) + (r % 2 === 0 ? -12 : 12);
        const cy = DESIGN_H * (0.74 - 0.05 * r);
        if (u < FINALE_ROCKET_RISE_RATIO) {
            const t = u / FINALE_ROCKET_RISE_RATIO;
            const tilt = (r - 1) * 32;
            const startX = cx - tilt;
            const easeRise = 1 - (1 - t) * (1 - t);
            const rx = startX + (cx - startX) * easeRise;
            const ry = FINALE_ROCKET_LAUNCH_Y + (cy - FINALE_ROCKET_LAUNCH_Y) * easeRise;
            const tPrev = Math.max(0, t - FINALE_ROCKET_TRAIL_LEN);
            const easePrev = 1 - (1 - tPrev) * (1 - tPrev);
            const px = startX + (cx - startX) * easePrev;
            const py = FINALE_ROCKET_LAUNCH_Y + (cy - FINALE_ROCKET_LAUNCH_Y) * easePrev;
            builder.line(px, py, rx, ry, withAlpha(trailHeadHex, 0.9), 2.6);
            builder.circle(rx, ry, 5.2, { fill: withAlpha(COMBO_PLAQUE_INK.lv4Crown, 1) });
            continue;
        }
        const b = Math.min(1, (u - FINALE_ROCKET_RISE_RATIO) / FINALE_ROCKET_BURST_RATIO);
        const ease = 1 - (1 - b) * (1 - b);
        const color = fireworkColors[r % fireworkColors.length]!;
        const fade = 1 - b;
        const gravity = FINALE_BURST_GRAVITY_PX * b * b;
        if (b < FINALE_FLASH_RATIO) {
            const fb = b / FINALE_FLASH_RATIO;
            builder.circle(cx, cy, 10 + 26 * fb, { fill: withAlpha(color, (1 - fb) * 0.85) });
        }
        builder.circle(cx, cy, 24 + 120 * ease, { stroke: withAlpha(color, fade * 0.6), lineWidth: 3 });
        for (let k = 0; k < FINALE_FIREWORK_TRAIL; k += 1) {
            const ang = k * FINALE_GOLDEN_ANGLE_RAD + r * 1.2;
            const len = (36 + 96 * ease) * (0.78 + 0.22 * ((k * FINALE_GOLDEN_RATIO) % 1));
            const tx = cx + Math.cos(ang) * len;
            const ty = cy + Math.sin(ang) * len * 0.8 - gravity;
            const ix = cx + Math.cos(ang) * len * 0.72;
            const iy = cy + Math.sin(ang) * len * 0.72 * 0.8 - gravity * 0.6;
            const blink = b > FINALE_BLINK_START ? 0.55 + 0.45 * Math.sin(b * Math.PI * 12 + k) : 1;
            const a = fade * blink;
            if (slot < FINALE_POOL_MAX) {
                pool[slot * 4] = tx;
                pool[slot * 4 + 1] = ty;
                pool[slot * 4 + 2] = ang;
                pool[slot * 4 + 3] = a;
                slot += 1;
            }
            builder.line(ix, iy, tx, ty, withAlpha(color, a * 0.85), 2.4);
            builder.circle(tx, ty, 3.6 * (1 - 0.45 * b), { fill: withAlpha(COMBO_PLAQUE_INK.lv4Crown, a) });
        }
        for (let k = 0; k < FINALE_FIREWORK_SPARKS; k += 1) {
            const ang = k * FINALE_GOLDEN_ANGLE_RAD * 1.7 + r;
            const tw = 0.5 + 0.5 * Math.sin(b * Math.PI * 4 + k);
            const len = (24 + 118 * ease) * (0.5 + 0.5 * ((k * FINALE_GOLDEN_RATIO) % 1));
            const tx = cx + Math.cos(ang) * len;
            const ty = cy + Math.sin(ang) * len * 0.8 - gravity;
            if (slot < FINALE_POOL_MAX) {
                pool[slot * 4] = tx;
                pool[slot * 4 + 1] = ty;
                pool[slot * 4 + 2] = ang;
                pool[slot * 4 + 3] = fade * tw;
                slot += 1;
            }
            const sr = (4.2 + 2.0 * tw) * (1 - 0.4 * b);
            const inner = sr * 0.36;
            const rot = ang + b * Math.PI * 3 + k;
            const cs = Math.cos(rot);
            const sn = Math.sin(rot);
            for (let q = 0; q < 8; q += 1) {
                const rr = (q & 1) === 0 ? sr : inner;
                const aa = q * (Math.PI / 4);
                const ca = Math.cos(aa);
                const sa = Math.sin(aa);
                _finaleStar[q * 2] = tx + rr * (ca * cs - sa * sn);
                _finaleStar[q * 2 + 1] = ty + rr * (sa * cs + ca * sn);
            }
            builder.polygon(_finaleStar, { fill: withAlpha(color, fade * tw) }, 16);
        }
    }
}
