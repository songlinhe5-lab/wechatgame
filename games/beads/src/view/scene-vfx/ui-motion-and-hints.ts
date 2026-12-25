/**
 * `scene-vfx` 切片 · **通用飞钟 / 倒计时弹跳 / 数字滚动 / 卷帘 / 托盘抽屉 / 告急钟摆**（Wave F4d · WXG-T-1407）。
 *
 * 从宿主 `view/scene-vfx.ts` 逐字迁出（零包络数值/曲线/输出槽语义变化）：
 * `[WXG-T-1291 · spec §3.3]` 飞钟弧线 / 弹跳 / 滚动，`[WXG-T-1294 · spec §3.2]` 包 D2
 * 卷帘 / 缓落 / 托盘抽屉，`[WXG-T-1350 · spec §3.2]` Wave 1-B 夹心环线宽 / 寻珠收拢 / 告急钟。
 * `TIME_FLY_ARC_OFFSET` 与 `timeFlyPointInto` 同落本文件（spec §3.1 切缝）。
 * tuning 常量按符号直连 `config/tuning/<subfile>.js`（⛔ barrel）；⛔ 反引宿主、零同级 runtime 互引。
 *
 * ⚠️ `clamp01` / `clamp` 为宿主私有工具的**同构副本**（F4b 判例，逐字同构），
 * 改动须与宿主史及其他子片同步（正本见 git 史 `view/scene-vfx.ts` L349 / L992）。
 */

import { TIMER_BOUNCE_SCALE_MAX, URGENT_SPRINT_S } from '../../config/tuning/motion-flight.js';

/** 归一化钳位（本模块既有各函数内联同式，G8 起收为一个局部式）。 */
function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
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

/** `[WXG-T-1428]` 告急闹钟单一节拍包络出参：背板静止（scale 恒 1），`pulse` 驱动同频红晕/声波弧。 */
export interface UrgentClockState {
  readonly scale: number;
  readonly angleRad: number;
  readonly tintSprint: boolean;
  readonly pulse: number;
}

type MutableUrgentClockState = { -readonly [K in keyof UrgentClockState]: UrgentClockState[K] };
const _urgentClock: MutableUrgentClockState = { scale: 1, angleRad: 0, tintSprint: false, pulse: 0 };

const URGENT_WARN_PERIOD_MS = 1000;
const URGENT_SPRINT_PERIOD_MS = 600;
const URGENT_WARN_ACTIVE_MS = 340;
const URGENT_SPRINT_ACTIVE_MS = 320;
const URGENT_WARN_MAX_ANGLE_RAD = 0.2;
const URGENT_SPRINT_MAX_ANGLE_RAD = 0.34;
const URGENT_WARN_REDUCE_PULSE = 0.6;
const URGENT_SPRINT_REDUCE_PULSE = 0.9;
const URGENT_BEAT_WAVES = 5;

/**
 * `[WXG-T-1428 · spec §3.3]` + `[WXG-T-1434]` 告急闹钟同频包络：背板木牌静止（`scale` 恒 1），
 * 预警周期 1000ms / 活跃 340ms / 最大角 0.20rad；冲刺周期 600ms / 活跃 320ms / 最大角 0.34rad；
 * 活跃窗内 `beatEnv = sin(bt·π)` 同步驱动 `pulse` 与 `angleRad = sin(bt·5π)·maxAng·beatEnv`。
 * `!urgentVisual` 恒等；`reduceMotion` 静态（angle 0 / pulse 0.6 或 0.9 / tintSprint）。
 */
export function urgentClockEnvelope(
  remaining: number,
  urgentVisual: boolean,
  urgentSprint: boolean,
  pulseClock: number,
  reduceMotion: boolean,
): UrgentClockState {
  const sprint = urgentSprint || (Number.isFinite(remaining) && remaining <= URGENT_SPRINT_S);
  _urgentClock.scale = 1;
  if (!urgentVisual) {
    _urgentClock.angleRad = 0;
    _urgentClock.tintSprint = false;
    _urgentClock.pulse = 0;
    return _urgentClock;
  }
  if (reduceMotion) {
    _urgentClock.angleRad = 0;
    _urgentClock.tintSprint = sprint;
    _urgentClock.pulse = sprint ? URGENT_SPRINT_REDUCE_PULSE : URGENT_WARN_REDUCE_PULSE;
    return _urgentClock;
  }
  const clock = Number.isFinite(pulseClock) ? pulseClock : 0;
  const period = sprint ? URGENT_SPRINT_PERIOD_MS : URGENT_WARN_PERIOD_MS;
  const phase = ((clock % period) + period) % period;
  const activeMs = sprint ? URGENT_SPRINT_ACTIVE_MS : URGENT_WARN_ACTIVE_MS;
  if (phase >= activeMs) {
    _urgentClock.angleRad = 0;
    _urgentClock.tintSprint = sprint;
    _urgentClock.pulse = 0;
    return _urgentClock;
  }
  const bt = phase / activeMs;
  const beatEnv = Math.sin(bt * Math.PI);
  const maxAng = sprint ? URGENT_SPRINT_MAX_ANGLE_RAD : URGENT_WARN_MAX_ANGLE_RAD;
  _urgentClock.angleRad = Math.sin(bt * Math.PI * URGENT_BEAT_WAVES) * maxAng * beatEnv;
  _urgentClock.pulse = beatEnv;
  _urgentClock.tintSprint = sprint;
  return _urgentClock;
}
