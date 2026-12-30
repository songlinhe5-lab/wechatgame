/**
 * `scene-vfx` 切片 · **核心打击 / 飞行手感 / 三道具手作演出**（Wave F4d · WXG-T-1407）。
 *
 * 从宿主 `view/scene-vfx.ts` 逐字迁出（零包络数值/曲线/输出槽语义变化）：
 * `[WXG-T-1285 · spec §3.3]` 触底挤压 / 冲击环 / 整盘脉冲 / 邻珠涟漪 / 飞行弧线，
 * `[WXG-T-1290 · spec §3.4]` 包 C 三道具（烫熨 / 筛网 / 刷子）。
 * tuning 常量按符号直连 `config/tuning/<subfile>.js`（⛔ barrel）；⛔ 反引宿主、零同级 runtime 互引。
 *
 * ⚠️ `easeOut` / `clamp01` 为宿主私有工具的**同构副本**（F4b 判例，逐字同构），
 * 改动须与宿主史及其他子片同步（正本见 git 史 `view/scene-vfx.ts` L103–106 / L349）。
 */

import { resolveBeadMaterialImpact } from '../../config/bead-material-feedback.js';
import {
    BATCH_PULSE_BIG_SCALE,
    BATCH_PULSE_MED_SCALE,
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
    NEIGHBOR_RIPPLE_SINGLE_DELAY_MS,
    NEIGHBOR_RIPPLE_SINGLE_MS,
    NEIGHBOR_RIPPLE_SINGLE_SCALE_PEAK,
} from '../../config/tuning/motion-flight.js';
import {
    POWERUP_BRUSH_STRANDS,
    POWERUP_FX_IRON_MS,
    POWERUP_IRON_FILL_ALPHA,
    POWERUP_IRON_PRESS_MS,
    POWERUP_IRON_PRESS_SCALE,
    POWERUP_IRON_WAVE_ALPHA,
    POWERUP_SIEVE_HOP_PX,
    POWERUP_SIEVE_RATTLE_CYCLES,
    POWERUP_SIEVE_RATTLE_PX,
    SOLVER_HINT_MS,
} from '../../config/tuning/motion-solver.js';

/** ease-out（§1.6.4「鼓起」侧）：与 `wrongFlashAlpha` 同族的 `p(2−p)` 写法。 */
function easeOut(p: number): number {
    const u = p < 0 ? 0 : p > 1 ? 1 : p;
    return u * (2 - u);
}

/** 归一化钳位（本模块既有各函数内联同式，G8 起收为一个局部式）。 */
function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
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
    // 压入段：easeOut 快速沉入槽底并在谷底停顿一拍（硬质珠呈真 Z 轴内缩）
    const t = easeOut(p / IMPACT_SQUASH_PRESS_RATIO);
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
 * `[WXG-T-1489]` 吧嗒入槽微沉卡扣位移（Y-up：负值 = 压入凸钉槽底）：
 * `[0, 0.24]` 快沉 → `(0.24, 0.40]` 1 帧机械咬合停顿 → `(0.40, 0.78]` 脆弹过冲 `+0.22×sink` → 收平 0。
 * 非法/越界/`reduceMotion` 恒 0。
 */
export function impactDetentDy(
  popProgress: number,
  materialId: string | undefined,
  reduceMotion: boolean,
): number {
  const p = popProgress;
  if (reduceMotion || !Number.isFinite(p) || p <= 0 || p >= 1) return 0;
  const sink = resolveBeadMaterialImpact(materialId).detentSinkPx ?? 2.0;
  if (p <= 0.24) return -sink * easeOut(p / 0.24);
  if (p <= 0.40) return -sink;
  if (p <= 0.78) return -sink + sink * 1.22 * easeOut((p - 0.40) / 0.38);
  return sink * 0.22 * (1 - (p - 0.78) / 0.22);
}

/**
 * J1-2 邻珠 1 圈涟漪（仅 scale、零位移）：`tier === 1` 为单颗轻邻珠微震（20ms 延迟 / 110ms / 1.026×），
 * 默认 `tier = 2` 为大批尾豆涟漪（30ms / 160ms / 1.05×）；窗外或 `reduceMotion` 恒 `1`（0 往复）。
 */
export function neighborRippleScale(
  elapsedMs: number,
  reduceMotion: boolean,
  tier = 2,
): number {
  const delay = tier === 1 ? NEIGHBOR_RIPPLE_SINGLE_DELAY_MS : NEIGHBOR_RIPPLE_DELAY_MS;
  const dur = tier === 1 ? NEIGHBOR_RIPPLE_SINGLE_MS : NEIGHBOR_RIPPLE_MS;
  const peak = tier === 1 ? NEIGHBOR_RIPPLE_SINGLE_SCALE_PEAK : NEIGHBOR_RIPPLE_SCALE_PEAK;
  if (reduceMotion || !Number.isFinite(elapsedMs) || elapsedMs <= delay) return 1;
  const end = delay + dur;
  if (elapsedMs >= end) return 1;
  const p = (elapsedMs - delay) / dur;
  return 1 + (peak - 1) * Math.sin(Math.PI * p);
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
