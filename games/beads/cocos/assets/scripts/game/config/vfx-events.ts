/**
 * GPU 原生光效事件契约与四档预算表（引擎无关纯 TS，`games/beads/src/`）。
 * 遵循 spec.md §3.1：零引擎与平台 API 依赖（L2/L3），零伪随机全局调用（L4），扁平可复用载荷。
 */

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
  p90DowngradeThresholdMs: 22,
  p90ConsecutiveWindows: 2,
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
  if (params.colorHex !== undefined) out.colorHex = params.colorHex;
  return out;
}
