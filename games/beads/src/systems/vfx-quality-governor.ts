/**
 * 四档静态定档与双环防卡顿导演核心（引擎无关纯 TS，`games/beads/src/`）。
 * 遵循 spec.md §3.2：零引擎/平台依赖（L2/L3），热路径零对象分配。
 */

import {
  priorityForVfxEvent,
  VFX_GOVERNOR_TUNING,
  VFX_TIER_BUDGETS,
  type VfxEventKind,
  type VfxQualityPreference,
  type VfxQualityTier,
} from '../config/vfx-events.js';

export interface DeviceCapabilityProbe {
  benchmarkLevel: number;
  platform: string;
  model: string;
  pixelRatio: number;
  screenWidth: number;
  screenHeight: number;
  webgl2: boolean;
  maxTextureSize: number;
  historicalDowngradeStreak?: number;
}

export type VfxEmitDenyReason =
  | 'ok'
  | 'reduce-motion'
  | 'dt-spike'
  | 'budget-preempted'
  | 'overdraw-mutex'
  | 'tier-disabled';

export interface VfxEmitDecision {
  readonly allowed: boolean;
  readonly reason: VfxEmitDenyReason;
  readonly emitScale: number;
  readonly skipSecondaryRing: boolean;
  readonly useLiteRingShader: boolean;
}

export interface VfxGovernorMetrics {
  readonly tier: VfxQualityTier;
  readonly baseTier: VfxQualityTier;
  readonly p90Ms: number;
  readonly consecutiveHighWindows: number;
  readonly downgradedThisLevel: boolean;
  readonly historicalDowngradeStreak: number;
  readonly rimFlowMuted: boolean;
}

interface MutableDecision {
  allowed: boolean;
  reason: VfxEmitDenyReason;
  emitScale: number;
  skipSecondaryRing: boolean;
  useLiteRingShader: boolean;
}

interface MutableMetrics {
  tier: VfxQualityTier;
  baseTier: VfxQualityTier;
  p90Ms: number;
  consecutiveHighWindows: number;
  downgradedThisLevel: boolean;
  historicalDowngradeStreak: number;
  rimFlowMuted: boolean;
}

const P90_INDEX = Math.ceil(VFX_GOVERNOR_TUNING.p90WindowFrames * 0.9) - 1;

function clampTier(value: number): VfxQualityTier {
  if (value <= 0) return 0;
  if (value >= 3) return 3;
  return Math.round(value) as VfxQualityTier;
}

function resolveIosBaseTier(model: string): VfxQualityTier {
  const m = model.trim();
  if (
    /iPhone\s*1[5-9],/i.test(m) ||
    /iPhone\s*2\d,/i.test(m) ||
    /iPhone\s*14,[23]/i.test(m) ||
    /iPhone\s+1[5-9]/i.test(m) ||
    /iPhone\s+1[34]\s*Pro/i.test(m)
  ) {
    return 3;
  }
  if (/iPhone\s*1[2-4],/i.test(m) || /iPhone\s+1[1-4]\b/i.test(m)) return 2;
  if (/iPhone\s*1[01],/i.test(m) || /iPhone\s*(X|XR|XS)/i.test(m)) return 1;
  return 1;
}

export function resolveStaticVfxTier(
  probe: DeviceCapabilityProbe,
  preference: VfxQualityPreference = 'auto',
  reduceMotion = false,
): VfxQualityTier {
  if (reduceMotion) return 0;
  if (preference === 'ultra') return 3;
  if (preference === 'standard') return 1;
  if (preference === 'low') return 0;

  let tier: number;
  if (probe.platform.toLowerCase() === 'ios' && probe.benchmarkLevel < 0) {
    tier = resolveIosBaseTier(probe.model);
  } else if (probe.benchmarkLevel >= 40) {
    tier = 3;
  } else if (probe.benchmarkLevel >= 25) {
    tier = 2;
  } else if (probe.benchmarkLevel >= 15) {
    tier = 1;
  } else {
    tier = 0;
  }

  if (probe.maxTextureSize > 0 && probe.maxTextureSize < 4096) tier -= 1;

  const physicalPixels =
    probe.screenWidth * probe.screenHeight * probe.pixelRatio * probe.pixelRatio;
  if (physicalPixels > VFX_GOVERNOR_TUNING.highDpiPixelThreshold && tier <= 2) tier -= 1;

  if ((probe.historicalDowngradeStreak ?? 0) >= VFX_GOVERNOR_TUNING.historyDowngradeStreakThreshold) {
    tier -= 1;
  }
  if (!probe.webgl2) tier = Math.min(tier, 2);
  return clampTier(tier);
}

export class VfxQualityGovernor {
  private _tier: VfxQualityTier;
  private _baseTier: VfxQualityTier;
  private _overrideTier: VfxQualityTier | null = null;
  private _reduceMotion: boolean;
  private _historicalDowngradeStreak: number;
  private _downgradedThisLevel = false;
  private _lastImpactMs = -1;
  private _overdrawMutexUntilMs = -1;

  private readonly _frameSamples = new Float32Array(VFX_GOVERNOR_TUNING.p90WindowFrames);
  private readonly _frameScratch = new Float32Array(VFX_GOVERNOR_TUNING.p90WindowFrames);
  private _sampleCount = 0;
  private _p90Ms = 0;
  private _consecutiveHighWindows = 0;

  private readonly _decision: MutableDecision = {
    allowed: false,
    reason: 'ok',
    emitScale: 0,
    skipSecondaryRing: false,
    useLiteRingShader: false,
  };

  private readonly _metrics: MutableMetrics = {
    tier: 0,
    baseTier: 0,
    p90Ms: 0,
    consecutiveHighWindows: 0,
    downgradedThisLevel: false,
    historicalDowngradeStreak: 0,
    rimFlowMuted: false,
  };

  constructor(initialTier: VfxQualityTier, reduceMotion = false, historicalDowngradeStreak = 0) {
    const safeTier = clampTier(initialTier);
    this._tier = safeTier;
    this._baseTier = safeTier;
    this._reduceMotion = reduceMotion;
    this._historicalDowngradeStreak = Math.max(0, Math.floor(historicalDowngradeStreak));
  }

  decideEmit(
    kind: VfxEventKind,
    nowMs: number,
    frameDtMs: number,
    activeParticles: number,
    requestedParticles: number,
  ): VfxEmitDecision {
    const d = this._decision;
    const budget = VFX_TIER_BUDGETS[this._tier];
    const priority = priorityForVfxEvent(kind);

    d.allowed = true;
    d.reason = 'ok';
    d.emitScale = budget.emitRateScale;
    d.skipSecondaryRing = false;
    d.useLiteRingShader = !budget.useDissolveShader;

    if (this._reduceMotion) {
      d.skipSecondaryRing = true;
      d.useLiteRingShader = true;
      d.emitScale = 0;
      if (kind !== 'impact' && kind !== 'iron-finale' && kind !== 'victory-finale') {
        d.allowed = false;
        d.reason = 'reduce-motion';
      }
      return d;
    }

    if (frameDtMs > VFX_GOVERNOR_TUNING.frameSpikeSkipMs && priority >= 2) {
      d.allowed = false;
      d.reason = 'dt-spike';
      d.emitScale = 0;
      d.skipSecondaryRing = true;
      return d;
    }

    if (!budget.allowFullscreenOverlay) {
      if (kind === 'color-wave' || kind === 'powerup-sweep') {
        d.allowed = false;
        d.reason = 'tier-disabled';
        d.emitScale = 0;
        d.skipSecondaryRing = true;
        return d;
      }
      if (kind === 'impact' || kind === 'combo') {
        d.skipSecondaryRing = true;
        d.useLiteRingShader = true;
      }
    }

    const isFullscreenOverdraw =
      kind === 'color-wave' || kind === 'iron-finale' || kind === 'victory-finale';
    // 主动道具（powerup-sweep）是玩家消耗库存/付费的强反馈动作，禁止被被动 color-wave 的 400ms 互斥锁静默吞掉；
    // 被动 color-wave 仍受 400ms 互斥窗约束（含沙漏 markFullscreenOverdraw 后），防止全屏叠爆。
    if (kind === 'color-wave' && nowMs < this._overdrawMutexUntilMs) {
      d.allowed = false;
      d.reason = 'overdraw-mutex';
      d.emitScale = 0;
      d.skipSecondaryRing = true;
      return d;
    }

    if (kind === 'impact') {
      if (
        this._lastImpactMs >= 0 &&
        nowMs - this._lastImpactMs < VFX_GOVERNOR_TUNING.rapidTapWindowMs
      ) {
        d.emitScale *= VFX_GOVERNOR_TUNING.rapidTapScale;
        d.skipSecondaryRing = true;
      }
      this._lastImpactMs = nowMs;
    }

    const req = Math.max(0, requestedParticles);
    if (activeParticles + Math.ceil(req * d.emitScale) > budget.maxActiveParticles) {
      if (priority >= 2) {
        d.allowed = false;
        d.reason = 'budget-preempted';
        d.emitScale = 0;
        d.skipSecondaryRing = true;
        return d;
      }
      const remaining = Math.max(0, budget.maxActiveParticles - activeParticles);
      d.emitScale = Math.max(0.1, Math.min(d.emitScale, req > 0 ? remaining / req : d.emitScale));
    }

    if (isFullscreenOverdraw) {
      this._overdrawMutexUntilMs = nowMs + VFX_GOVERNOR_TUNING.overdrawMutexMs;
    }
    return d;
  }

  recordFrameMs(frameMs: number): boolean {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > VFX_GOVERNOR_TUNING.frameSampleMaxMs) {
      return false;
    }
    this._frameSamples[this._sampleCount++] = frameMs;
    if (this._sampleCount < VFX_GOVERNOR_TUNING.p90WindowFrames) return false;

    this._sampleCount = 0;
    this._frameScratch.set(this._frameSamples);
    this._frameScratch.sort();
    const p90 = this._frameScratch[P90_INDEX] ?? 0;
    this._p90Ms = p90;

    if (p90 > VFX_GOVERNOR_TUNING.p90DowngradeThresholdMs) {
      this._consecutiveHighWindows += 1;
      if (this._consecutiveHighWindows >= VFX_GOVERNOR_TUNING.p90ConsecutiveWindows) {
        this._consecutiveHighWindows = 0;
        if (this._tier > 0) {
          this._tier = (this._tier - 1) as VfxQualityTier;
          this._downgradedThisLevel = true;
          return true;
        }
      }
    } else {
      this._consecutiveHighWindows = 0;
    }
    return false;
  }

  onMemoryWarning(): boolean {
    if (this._tier <= 0) return false;
    this._tier = (this._tier - 1) as VfxQualityTier;
    this._downgradedThisLevel = true;
    return true;
  }

  isRimFlowMuted(nowMs: number): boolean {
    const budget = VFX_TIER_BUDGETS[this._tier];
    return !budget.allowRimFlow || this._reduceMotion || nowMs < this._overdrawMutexUntilMs;
  }

  /** 全屏波（如定格沙漏冰霜波）主动开启 400ms Overdraw 互斥窗，期间静音 `rimFlow`。 */
  markFullscreenOverdraw(nowMs: number): void {
    this._overdrawMutexUntilMs = nowMs + VFX_GOVERNOR_TUNING.overdrawMutexMs;
  }

  resetForNewLevel(nextBaseTier?: VfxQualityTier): void {
    this._historicalDowngradeStreak = this._downgradedThisLevel
      ? this._historicalDowngradeStreak + 1
      : 0;
    if (nextBaseTier !== undefined) this._baseTier = clampTier(nextBaseTier);
    this._downgradedThisLevel = false;
    this._consecutiveHighWindows = 0;
    this._sampleCount = 0;
    this._lastImpactMs = -1;
    this._overdrawMutexUntilMs = -1;

    if (this._overrideTier !== null) {
      this._tier = this._overrideTier;
    } else if (
      this._historicalDowngradeStreak >= VFX_GOVERNOR_TUNING.historyDowngradeStreakThreshold
    ) {
      this._tier = clampTier(this._baseTier - 1);
    } else {
      this._tier = this._baseTier;
    }
  }

  setTierOverride(tier: VfxQualityTier | null): void {
    if (tier === null) {
      this._overrideTier = null;
      this._tier = this._baseTier;
      return;
    }
    const clamped = clampTier(tier);
    this._overrideTier = clamped;
    this._tier = clamped;
  }

  setReduceMotion(enabled: boolean): void {
    this._reduceMotion = enabled;
  }

  getMetrics(nowMs = 0): VfxGovernorMetrics {
    const m = this._metrics;
    m.tier = this._tier;
    m.baseTier = this._baseTier;
    m.p90Ms = this._p90Ms;
    m.consecutiveHighWindows = this._consecutiveHighWindows;
    m.downgradedThisLevel = this._downgradedThisLevel;
    m.historicalDowngradeStreak = this._historicalDowngradeStreak;
    m.rimFlowMuted = this.isRimFlowMuted(nowMs);
    return m;
  }
}
