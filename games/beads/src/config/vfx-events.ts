/**
 * GPU 原生光效事件契约与四档预算表（引擎无关纯 TS，`games/beads/src/`）。
 * 遵循 spec.md §3.1：零引擎与平台 API 依赖（L2/L3），零伪随机全局调用（L4），扁平可复用载荷。
 */

import { FLIGHT_ARC_DIST_RATIO, FLIGHT_ARC_MAX_PX, FLIGHT_ARC_MIN_PX } from './tuning/motion-flight.js';

export type VfxThemeId = 'classic' | 'window-sakura';

export type VfxPowerupKind = 'windowRestore' | 'randomRestore' | 'trayRestore' | 'hourglass';

export interface PowerupGpuPalette {
  readonly primaryHex: string; readonly secondaryHex: string;
  readonly flashHex: string; readonly semanticLocked: boolean;
}

/** 0=T0极速, 1=T1标准, 2=T2高质, 3=T3极致 */
export type VfxQualityTier = 0 | 1 | 2 | 3;

export type VfxQualityPreference = 'auto' | 'ultra' | 'standard' | 'low';

export type VfxEventKind =
  | 'flight-start'
  | 'flight-end'
  | 'impact'
  | 'combo'
  | 'color-wave'
  | 'powerup-sweep'
  | 'iron-finale'
  | 'victory-finale';

/** 抢占优先级：0=P0 通关/烫熨，1=P1 单色齐备/连击/道具扫光，2=P2 落豆，3=P3 飞珠拖尾 */
export type VfxPriority = 0 | 1 | 2 | 3;

export const VFX_EVENT_BUS_TOPIC = 'vfx:emit' as const;

export interface VfxEmitEvent {
  kind: VfxEventKind;
  x: number;
  y: number;
  toX: number;
  toY: number;
  cellSize: number;
  colorHex: string;
  tier: number;
  stage: number;
  durationMs: number;
  powerupKind: string;
  rectX: number;
  rectY: number;
  rectW: number;
  rectH: number;
  anchorRow: number;
  anchorCol: number;
  radiusPx: number;
  beadCount: number;
  freezeSec: number;
  delayMs: number;
  flightOrder: number;
  colorIdx: number;
  neighborMask: number;
}

export interface VfxTierBudget {
  readonly tier: VfxQualityTier;
  readonly emitRateScale: number;
  readonly maxActiveParticles: number;
  readonly useDissolveShader: boolean;
  readonly allowRimFlow: boolean;
  readonly allowFullscreenOverlay: boolean;
  readonly allowAmbientDust: boolean;
  readonly victoryBurstShort: boolean;
}

export const VFX_TIER_BUDGETS: readonly [
  VfxTierBudget,
  VfxTierBudget,
  VfxTierBudget,
  VfxTierBudget,
] = Object.freeze([
  Object.freeze({
    tier: 0,
    emitRateScale: 0.2,
    maxActiveParticles: 24,
    useDissolveShader: false,
    allowRimFlow: false,
    allowFullscreenOverlay: false,
    allowAmbientDust: false,
    victoryBurstShort: true,
  }),
  Object.freeze({
    tier: 1,
    emitRateScale: 0.45,
    maxActiveParticles: 55,
    useDissolveShader: false,
    allowRimFlow: true,
    allowFullscreenOverlay: true,
    allowAmbientDust: false,
    victoryBurstShort: false,
  }),
  Object.freeze({
    tier: 2,
    emitRateScale: 0.75,
    maxActiveParticles: 100,
    useDissolveShader: true,
    allowRimFlow: true,
    allowFullscreenOverlay: true,
    allowAmbientDust: false,
    victoryBurstShort: false,
  }),
  Object.freeze({
    tier: 3,
    emitRateScale: 1.0,
    maxActiveParticles: 160,
    useDissolveShader: true,
    allowRimFlow: true,
    allowFullscreenOverlay: true,
    allowAmbientDust: true,
    victoryBurstShort: false,
  }),
] as const);

export const VFX_GOVERNOR_TUNING = Object.freeze({
  rapidTapWindowMs: 80,
  rapidTapScale: 0.5,
  overdrawMutexMs: 400,
  frameSpikeSkipMs: 33,
  p90WindowFrames: 30,
  p90DowngradeThresholdMs: 32,
  p90ConsecutiveWindows: 3,
  frameSampleMaxMs: 250,
  highDpiPixelThreshold: 3200000,
  historyDowngradeStreakThreshold: 2,
  poolCapImpact: 8,
  poolCapFlight: 4,
  poolCapOverlay: 1,
} as const);

export function priorityForVfxEvent(kind: VfxEventKind): VfxPriority {
  switch (kind) {
    case 'victory-finale':
    case 'iron-finale':
      return 0;
    case 'color-wave':
    case 'combo':
    case 'powerup-sweep':
      return 1;
    case 'impact':
      return 2;
    case 'flight-start':
    case 'flight-end':
      return 3;
  }
}

export function createVfxEmitEvent(): VfxEmitEvent {
  return {
    kind: 'impact',
    x: 0,
    y: 0,
    toX: 0,
    toY: 0,
    cellSize: 0,
    colorHex: '#FFFFFF',
    tier: 0,
    stage: 0,
    durationMs: 0,
    powerupKind: '',
    rectX: 0,
    rectY: 0,
    rectW: 0,
    rectH: 0,
    anchorRow: 0,
    anchorCol: 0,
    radiusPx: 0,
    beadCount: 0,
    freezeSec: 0,
    delayMs: 0,
    flightOrder: 0,
    colorIdx: 0,
    neighborMask: 0,
  };
}

export function resetVfxEmitEvent(ev: VfxEmitEvent, kind: VfxEventKind): VfxEmitEvent {
  ev.kind = kind;
  ev.x = 0;
  ev.y = 0;
  ev.toX = 0;
  ev.toY = 0;
  ev.cellSize = 0;
  ev.colorHex = '#FFFFFF';
  ev.tier = 0;
  ev.stage = 0;
  ev.durationMs = 0;
  ev.powerupKind = '';
  ev.rectX = 0;
  ev.rectY = 0;
  ev.rectW = 0;
  ev.rectH = 0;
  ev.anchorRow = 0;
  ev.anchorCol = 0;
  ev.radiusPx = 0;
  ev.beadCount = 0;
  ev.freezeSec = 0;
  ev.delayMs = 0;
  ev.flightOrder = 0;
  ev.colorIdx = 0;
  ev.neighborMask = 0;
  return ev;
}

const HOURGLASS_PALETTE: PowerupGpuPalette = Object.freeze({
  primaryHex: '#6CC6B5',
  secondaryHex: '#D8F3EC',
  flashHex: '#FFFFFF',
  semanticLocked: true,
});

const POWERUP_PALETTES_CLASSIC: Readonly<Record<Exclude<VfxPowerupKind, 'hourglass'>, PowerupGpuPalette>> = Object.freeze({
  windowRestore: Object.freeze({ primaryHex: '#E0B866', secondaryHex: '#F7E0B0', flashHex: '#FFF9EE', semanticLocked: false }),
  randomRestore: Object.freeze({ primaryHex: '#78C2AD', secondaryHex: '#D2F0E6', flashHex: '#FFFFFF', semanticLocked: false }),
  trayRestore: Object.freeze({ primaryHex: '#E59B5E', secondaryHex: '#F9DCC0', flashHex: '#FFF8EE', semanticLocked: false }),
});

const POWERUP_PALETTES_SAKURA: Readonly<Record<Exclude<VfxPowerupKind, 'hourglass'>, PowerupGpuPalette>> = Object.freeze({
  windowRestore: Object.freeze({ primaryHex: '#FF9EB8', secondaryHex: '#FFE0EA', flashHex: '#FFF9FC', semanticLocked: false }),
  randomRestore: Object.freeze({ primaryHex: '#FFB0C8', secondaryHex: '#FFDCE8', flashHex: '#FFFFFF', semanticLocked: false }),
  trayRestore: Object.freeze({ primaryHex: '#F48FB1', secondaryHex: '#FFE3EC', flashHex: '#FFFFFF', semanticLocked: false }),
});

/** 方案 1 · 语义+主题混合配色解析（`hourglass` 任何主题恒锁青瓷语义色）。 */
export function resolvePowerupGpuPalette(kind: VfxPowerupKind, themeId: VfxThemeId): PowerupGpuPalette {
  if (kind === 'hourglass') return HOURGLASS_PALETTE;
  const table = themeId === 'window-sakura' ? POWERUP_PALETTES_SAKURA : POWERUP_PALETTES_CLASSIC;
  return table[kind];
}

/** 原地覆写复用 `VfxEmitEvent` 槽，发射四道具 `powerup-sweep` 事件（热路径零分配）。 */
export function fillPowerupVfxEvent(
  out: VfxEmitEvent,
  params: {
    readonly powerupKind: VfxPowerupKind; readonly x: number; readonly y: number;
    readonly toX?: number; readonly toY?: number; readonly rectX?: number; readonly rectY?: number;
    readonly rectW?: number; readonly rectH?: number; readonly anchorRow?: number; readonly anchorCol?: number;
    readonly radiusPx?: number; readonly beadCount?: number; readonly freezeSec?: number;
    readonly tier?: number;
    readonly durationMs: number; readonly colorHex?: string;
  },
): VfxEmitEvent {
  resetVfxEmitEvent(out, 'powerup-sweep');
  out.powerupKind = params.powerupKind;
  out.x = params.x;
  out.y = params.y;
  out.toX = params.toX ?? 0;
  out.toY = params.toY ?? 0;
  out.rectX = params.rectX ?? 0;
  out.rectY = params.rectY ?? 0;
  out.rectW = params.rectW ?? 0;
  out.rectH = params.rectH ?? 0;
  out.anchorRow = params.anchorRow ?? 0;
  out.anchorCol = params.anchorCol ?? 0;
  out.radiusPx = params.radiusPx ?? 0;
  out.beadCount = params.beadCount ?? 0;
  out.freezeSec = params.freezeSec ?? 0;
  out.tier = params.tier ?? 1;
  out.durationMs = params.durationMs;
  if (params.colorHex !== undefined) out.colorHex = params.colorHex;
  return out;
}

/** 原地覆写复用 `VfxEmitEvent` 槽，发射非道具类 7 种玩法光效事件（热路径零分配）。 */
export function fillGameplayVfxEvent(
  out: VfxEmitEvent,
  params: {
    readonly kind: Exclude<VfxEventKind, 'powerup-sweep'>;
    readonly anchorRow?: number; readonly anchorCol?: number;
    readonly rectX?: number; readonly rectY?: number; readonly rectW?: number; readonly rectH?: number;
    readonly tier?: number; readonly stage?: number; readonly durationMs?: number;
    readonly colorHex?: string; readonly beadCount?: number;
    readonly delayMs?: number; readonly flightOrder?: number; readonly colorIdx?: number; readonly neighborMask?: number;
  },
): VfxEmitEvent {
  resetVfxEmitEvent(out, params.kind);
  out.anchorRow = params.anchorRow ?? -1;
  out.anchorCol = params.anchorCol ?? -1;
  out.rectX = params.rectX ?? 0;
  out.rectY = params.rectY ?? 0;
  out.rectW = params.rectW ?? 0;
  out.rectH = params.rectH ?? 0;
  out.tier = params.tier ?? 0;
  out.stage = params.stage ?? 0;
  out.durationMs = params.durationMs ?? 0;
  out.beadCount = params.beadCount ?? 0;
  out.delayMs = params.delayMs ?? 0;
  out.flightOrder = params.flightOrder ?? 0;
  out.colorIdx = params.colorIdx ?? 0;
  out.neighborMask = params.neighborMask ?? 0;
  if (params.colorHex !== undefined) out.colorHex = params.colorHex;
  return out;
}

export interface FlightBatchPlan {
  readonly ribbonSegs: number;
  readonly ribbonWidthMul: number;
  readonly emitTrailParticles: boolean;
  readonly emitLaunchFlash: boolean;
  readonly dustCount: number;
}

export interface FlightMaterialProfile {
  readonly widthMul: number;
  readonly alphaMul: number;
  readonly beadWeight: number;
  readonly flashScale: number;
}

const mkPlan = (ribbonSegs: number, ribbonWidthMul: number, emitTrailParticles: boolean, emitLaunchFlash: boolean, dustCount: number): FlightBatchPlan =>
  Object.freeze({ ribbonSegs, ribbonWidthMul, emitTrailParticles, emitLaunchFlash, dustCount });
const mkB2b = (p: FlightBatchPlan, allowTrail: boolean): FlightBatchPlan =>
  mkPlan(p.ribbonSegs, Math.round(p.ribbonWidthMul * 60) / 100, allowTrail && p.emitTrailParticles, false, Math.min(1, p.dustCount));

const FB_SHORT = mkPlan(4, 1.0, true, true, 3);
const FB_SINGLE = mkPlan(6, 1.0, true, true, 3);
const FB_M0 = mkPlan(5, 0.90, true, true, 2);
const FB_M1 = mkPlan(4, 0.80, false, true, 1);
const FB_M2 = mkPlan(4, 0.80, true, true, 1);
const FB_M_LAST = mkPlan(4, 0.68, false, false, 1);
const FB_M_REST = mkPlan(4, 0.68, false, false, 0);
const FB_L0 = mkPlan(5, 0.88, true, true, 2);
const FB_L1 = mkPlan(4, 0.78, false, true, 1);
const FB_L2 = mkPlan(4, 0.72, true, true, 1);
const FB_L_SAMPLE = mkPlan(4, 0.64, false, false, 1);
const FB_SKIP = mkPlan(0, 0.0, false, false, 0);

const FB_SHORT_B2B = mkB2b(FB_SHORT, true);
const FB_SINGLE_B2B = mkB2b(FB_SINGLE, true);
const FB_M0_B2B = mkB2b(FB_M0, true);
const FB_M1_B2B = mkB2b(FB_M1, false);
const FB_M2_B2B = mkB2b(FB_M2, false);
const FB_M_LAST_B2B = mkB2b(FB_M_LAST, false);
const FB_M_REST_B2B = mkB2b(FB_M_REST, false);
const FB_L0_B2B = mkB2b(FB_L0, true);
const FB_L1_B2B = mkB2b(FB_L1, false);
const FB_L2_B2B = mkB2b(FB_L2, false);
const FB_L_SAMPLE_B2B = mkB2b(FB_L_SAMPLE, false);

const FLIGHT_MAT_FACET: FlightMaterialProfile = Object.freeze({ widthMul: 1.0, alphaMul: 1.0, beadWeight: 0.55, flashScale: 1.05 });
const FLIGHT_MAT_JELLY: FlightMaterialProfile = Object.freeze({ widthMul: 1.12, alphaMul: 0.88, beadWeight: 0.65, flashScale: 0.92 });
const FLIGHT_MAT_PEARL: FlightMaterialProfile = Object.freeze({ widthMul: 0.94, alphaMul: 0.92, beadWeight: 0.42, flashScale: 1.0 });
const FLIGHT_MAT_CELADON: FlightMaterialProfile = Object.freeze({ widthMul: 0.90, alphaMul: 0.96, beadWeight: 0.48, flashScale: 1.08 });
const FLIGHT_MAT_MATTE: FlightMaterialProfile = Object.freeze({ widthMul: 0.86, alphaMul: 0.84, beadWeight: 0.50, flashScale: 0.82 });

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function luma255(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function parseHexBytePair(raw: string): number {
  if (!raw || raw.length !== 6) return -1;
  const n = parseInt(raw, 16);
  return Number.isNaN(n) || n < 0 || n > 0xffffff ? -1 : n;
}

function normHex6(hex: string): string {
  if (!hex) return '';
  const body = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  if (body.length !== 6) return '';
  for (let i = 0; i < 6; i++) {
    const ch = body.charCodeAt(i);
    const ok = (ch >= 48 && ch <= 57) || (ch >= 65 && ch <= 70) || (ch >= 97 && ch <= 102);
    if (!ok) return '';
  }
  return body.toUpperCase();
}

function hex2(v: number): string {
  const c = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  return c < 16 ? `0${c.toString(16).toUpperCase()}` : c.toString(16).toUpperCase();
}

/** 二次贝塞尔控制点法向偏移（2 × 飞豆中点抬升量），确保 B(0.5) 与 drawFlights 逐像素贴合。 */
export function flightArcLiftPx(dx: number, dy: number): number {
  const dist = Math.hypot(dx, dy);
  const clamped = Math.max(FLIGHT_ARC_MIN_PX, Math.min(FLIGHT_ARC_MAX_PX, dist * FLIGHT_ARC_DIST_RATIO));
  return 2 * clamped;
}

/** 极端珠色亮度安全钳位：暗豆(L<0.25)提亮至≥0.35，浅豆(L>0.85)压边至≤0.78，非法/#FFFFFF回落主题色。 */
export function normalizeVfxBeadColorHex(beadHex: string, themeAccentHex: string): string {
  const accentBody = normHex6(themeAccentHex);
  const fallback = accentBody ? `#${accentBody}` : '#FFFFFF';
  const beadBody = normHex6(beadHex);
  if (!beadBody || beadBody === 'FFFFFF') return fallback;
  const bVal = parseHexBytePair(beadBody);
  if (bVal < 0) return fallback;
  let br = (bVal >> 16) & 255, bg = (bVal >> 8) & 255, bb = bVal & 255;
  const luma = luma255(br, bg, bb);
  if (luma >= 0.25 && luma <= 0.85) return `#${beadBody}`;
  const aVal = accentBody ? parseHexBytePair(accentBody) : -1;
  const ar = aVal >= 0 ? (aVal >> 16) & 255 : 229, ag = aVal >= 0 ? (aVal >> 8) & 255 : 166, ab = aVal >= 0 ? aVal & 255 : 46;
  if (luma < 0.25) {
    const aLuma = luma255(ar, ag, ab);
    if (aLuma > 0.35) {
      const t = Math.max(0.35, Math.min(0.75, (0.35 - luma) / Math.max(0.05, aLuma - luma)));
      br = br + (ar - br) * t; bg = bg + (ag - bg) * t; bb = bb + (ab - bb) * t;
    } else {
      const bump = (0.35 - luma) * 255;
      br += bump; bg += bump; bb += bump;
    }
    const outL = luma255(br, bg, bb);
    if (outL < 0.35) {
      const fix = (0.352 - outL) * 255;
      br += fix; bg += fix; bb += fix;
    }
    return `#${hex2(br)}${hex2(bg)}${hex2(bb)}`;
  }
  const s = 0.78 / luma;
  br = (br * s) * 0.65 + ar * 0.35; bg = (bg * s) * 0.65 + ag * 0.35; bb = (bb * s) * 0.65 + ab * 0.35;
  const outL = luma255(br, bg, bb);
  if (outL > 0.78) { const k = 0.776 / outL; br *= k; bg *= k; bb *= k; }
  return `#${hex2(br)}${hex2(bg)}${hex2(bb)}`;
}

/** 线性 RGB 混合珠色与主题高光色；先经亮度安全钳位预处理。 */
export function blendFlightColorHex(beadHex: string, themeAccentHex: string, beadWeight = 0.55): string {
  const accentBody = normHex6(themeAccentHex);
  const normBead = normalizeVfxBeadColorHex(beadHex, themeAccentHex);
  const beadBody = normHex6(normBead);
  if (!accentBody) return beadBody ? `#${beadBody}` : '#FFFFFF';
  if (!beadBody) return `#${accentBody}`;
  const bVal = parseHexBytePair(beadBody), aVal = parseHexBytePair(accentBody);
  if (bVal < 0 || aVal < 0) return `#${accentBody}`;
  const w = clamp01(beadWeight), inv = 1 - w;
  const r = ((bVal >> 16) & 255) * w + ((aVal >> 16) & 255) * inv;
  const g = ((bVal >> 8) & 255) * w + ((aVal >> 8) & 255) * inv;
  const b = (bVal & 255) * w + (aVal & 255) * inv;
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

/** 批量连飞合流减噪档位（20 颗总段数 ≤ 40、trail ≤ 2，零分配返回冻结对象）。 */
export function resolveFlightBatchPlan(order: number, beadCount: number, distPx: number, isBoardToBoard = false): FlightBatchPlan {
  if (beadCount <= 2) return distPx < 140 ? (isBoardToBoard ? FB_SHORT_B2B : FB_SHORT) : (isBoardToBoard ? FB_SINGLE_B2B : FB_SINGLE);
  if (beadCount <= 6) {
    if (order <= 0) return isBoardToBoard ? FB_M0_B2B : FB_M0;
    if (order === 1) return isBoardToBoard ? FB_M1_B2B : FB_M1;
    if (order === 2) return isBoardToBoard ? FB_M2_B2B : FB_M2;
    return order === beadCount - 1 ? (isBoardToBoard ? FB_M_LAST_B2B : FB_M_LAST) : (isBoardToBoard ? FB_M_REST_B2B : FB_M_REST);
  }
  if (order <= 0) return isBoardToBoard ? FB_L0_B2B : FB_L0;
  if (order === 1) return isBoardToBoard ? FB_L1_B2B : FB_L1;
  if (order === 2) return isBoardToBoard ? FB_L2_B2B : FB_L2;
  const stride = Math.max(2, Math.ceil((beadCount - 3) / 5));
  if (order === beadCount - 1 || (order - 3) % stride === 0) return isBoardToBoard ? FB_L_SAMPLE_B2B : FB_L_SAMPLE;
  return FB_SKIP;
}

/** 8 种现役珠面归入 4 个光学材质族的飞行微调配置（零分配，未知回落 facet-4）。 */
export function resolveFlightMaterialProfile(beadStyle: string): FlightMaterialProfile {
  const key = beadStyle && beadStyle.endsWith('-holeless') ? beadStyle.slice(0, -9) : beadStyle;
  if (key === 'jelly' || key === 'amber-beeswax') return FLIGHT_MAT_JELLY;
  if (key === 'pearl' || key === 'ceramic-glaze') return FLIGHT_MAT_PEARL;
  if (key === 'celadon-crackle') return FLIGHT_MAT_CELADON;
  if (key === 'matte' || key === 'wood-lacquer') return FLIGHT_MAT_MATTE;
  return FLIGHT_MAT_FACET;
}

/** outQuad 丝带唤醒延迟：豆子实际到达参数 t0 时刻才唤醒该段，避免抢跑。 */
export function flightRibbonWakeDelayMs(t0: number, durationMs: number): number {
  return Math.round(Math.max(0, durationMs) * (1 - Math.sqrt(Math.max(0, 1 - clamp01(t0)))));
}

/** 空间维温和拱顶呼吸(+12%) × 末段 15% 收束指向目标格心。 */
export function flightRibbonSpatialScale(tMid: number): number {
  const tm = clamp01(tMid);
  return (1 + 0.12 * Math.sin(Math.PI * tm)) * (tm > 0.85 ? 1 - 0.35 * ((tm - 0.85) / 0.15) : 1);
}

/** 时间维彗星渐细：被豆经过瞬间最宽(1.0)，随老化单调收窄至 0.15。 */
export function flightRibbonAgeScale(ageRatio: number): number {
  return 0.15 + 0.85 * Math.pow(1 - clamp01(ageRatio), 1.15);
}

/** 时间维瞬发慢收透明曲线：1–2 帧达峰 1.0，随后单调衰减至 0。 */
export function flightRibbonAgeAlpha(ageRatio: number): number {
  const p = clamp01(ageRatio);
  return p < 0.10 ? 0.65 + 3.5 * p : Math.pow(1 - (p - 0.10) / 0.90, 1.25);
}

/** 彗星式单调渐变收窄宽度（tMid=0 尾端最细，tMid=1 珠头最粗）。 */
export function flightRibbonTaperWidth(baseWidthPx: number, tMid: number, materialWidthMul: number): number {
  const t = clamp01(tMid);
  return baseWidthPx * materialWidthMul * (0.28 + 0.72 * Math.pow(t, 0.75));
}
