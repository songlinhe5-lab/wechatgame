/**
 * GPU 原生光效事件契约与四档预算表（引擎无关纯 TS，`games/beads/src/`）。
 * 遵循 spec.md §3.1：零引擎与平台 API 依赖（L2/L3），零伪随机全局调用（L4），扁平可复用载荷。
 */

export type VfxThemeId = 'classic' | 'window-sakura';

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
  return ev;
}
