import { describe, expect, it } from 'vitest';
import {
  createVfxEmitEvent,
  priorityForVfxEvent,
  resetVfxEmitEvent,
  VFX_GOVERNOR_TUNING,
  VFX_TIER_BUDGETS,
} from '../src/config/vfx-events.js';
import {
  resolveStaticVfxTier,
  VfxQualityGovernor,
  type DeviceCapabilityProbe,
} from '../src/systems/vfx-quality-governor.js';

function baseProbe(overrides: Partial<DeviceCapabilityProbe> = {}): DeviceCapabilityProbe {
  return {
    benchmarkLevel: 45,
    platform: 'android',
    model: 'Pixel 8',
    pixelRatio: 2,
    screenWidth: 1080,
    screenHeight: 2400,
    webgl2: true,
    maxTextureSize: 4096,
    historicalDowngradeStreak: 0,
    ...overrides,
  };
}

function feedWindow(gov: VfxQualityGovernor, msList: number[]): boolean {
  let downgraded = false;
  for (let i = 0; i < msList.length; i++) {
    if (gov.recordFrameMs(msList[i]!)) {
      downgraded = true;
    }
  }
  return downgraded;
}

describe('vfx-events contract', () => {
  it('freezes four-tier budgets and priorities', () => {
    expect(VFX_TIER_BUDGETS).toHaveLength(4);
    expect(VFX_TIER_BUDGETS[0].maxActiveParticles).toBe(24);
    expect(VFX_TIER_BUDGETS[1].maxActiveParticles).toBe(55);
    expect(VFX_TIER_BUDGETS[2].maxActiveParticles).toBe(100);
    expect(VFX_TIER_BUDGETS[3].maxActiveParticles).toBe(160);
    expect(VFX_TIER_BUDGETS[0].allowFullscreenOverlay).toBe(false);
    expect(VFX_TIER_BUDGETS[1].useDissolveShader).toBe(false);
    expect(VFX_TIER_BUDGETS[2].useDissolveShader).toBe(true);
    expect(VFX_TIER_BUDGETS[3].allowAmbientDust).toBe(true);

    expect(priorityForVfxEvent('victory-finale')).toBe(0);
    expect(priorityForVfxEvent('iron-finale')).toBe(0);
    expect(priorityForVfxEvent('color-wave')).toBe(1);
    expect(priorityForVfxEvent('combo')).toBe(1);
    expect(priorityForVfxEvent('powerup-sweep')).toBe(1);
    expect(priorityForVfxEvent('impact')).toBe(2);
    expect(priorityForVfxEvent('flight-start')).toBe(3);
    expect(priorityForVfxEvent('flight-end')).toBe(3);

    const ev = createVfxEmitEvent();
    ev.x = 123;
    ev.powerupKind = 'hammer';
    const same = resetVfxEmitEvent(ev, 'combo');
    expect(same).toBe(ev);
    expect(ev.kind).toBe('combo');
    expect(ev.x).toBe(0);
    expect(ev.powerupKind).toBe('');
  });
});

describe('Scenario 1: resolveStaticVfxTier', () => {
  it('maps Android benchmark tiers correctly', () => {
    expect(resolveStaticVfxTier(baseProbe({ benchmarkLevel: 45 }))).toBe(3);
    expect(
      resolveStaticVfxTier(baseProbe({ benchmarkLevel: 26, screenWidth: 720, screenHeight: 1600, pixelRatio: 1 })),
    ).toBe(2);
    expect(
      resolveStaticVfxTier(baseProbe({ benchmarkLevel: 18, screenWidth: 720, screenHeight: 1600, pixelRatio: 1 })),
    ).toBe(1);
    expect(resolveStaticVfxTier(baseProbe({ benchmarkLevel: 10 }))).toBe(0);
  });

  it('maps iOS benchmarkLevel=-1 by model generation', () => {
    expect(resolveStaticVfxTier(baseProbe({ platform: 'ios', benchmarkLevel: -1, model: 'iPhone15,3' }))).toBe(3);
    expect(
      resolveStaticVfxTier(
        baseProbe({
          platform: 'ios',
          benchmarkLevel: -1,
          model: 'iPhone12,1',
          pixelRatio: 2,
          screenWidth: 414,
          screenHeight: 896,
        }),
      ),
    ).toBe(2);
    expect(
      resolveStaticVfxTier(
        baseProbe({
          platform: 'ios',
          benchmarkLevel: -1,
          model: 'iPhone9,1',
          pixelRatio: 2,
          screenWidth: 375,
          screenHeight: 667,
        }),
      ),
    ).toBe(1);
  });

  it('enforces webgl1 cap, high-dpi penalty, low maxTextureSize penalty, history streak, and reduceMotion', () => {
    expect(resolveStaticVfxTier(baseProbe({ webgl2: false }))).toBe(2);
    // High-DPI penalty for tier <= 2
    expect(
      resolveStaticVfxTier(
        baseProbe({
          benchmarkLevel: 26,
          screenWidth: 1080,
          screenHeight: 2400,
          pixelRatio: 2,
        }),
      ),
    ).toBe(1);
    // Low maxTextureSize penalty (logical viewport avoids stacking high-DPI penalty)
    expect(
      resolveStaticVfxTier(
        baseProbe({
          benchmarkLevel: 45,
          maxTextureSize: 2048,
          screenWidth: 375,
          screenHeight: 812,
          pixelRatio: 2,
        }),
      ),
    ).toBe(2);
    // Historical downgrade streak >= 2 penalty
    expect(
      resolveStaticVfxTier(
        baseProbe({
          benchmarkLevel: 45,
          historicalDowngradeStreak: 2,
          screenWidth: 375,
          screenHeight: 812,
          pixelRatio: 2,
        }),
      ),
    ).toBe(2);
    // Preference overrides
    expect(resolveStaticVfxTier(baseProbe({ benchmarkLevel: 5 }), 'ultra', false)).toBe(3);
    expect(resolveStaticVfxTier(baseProbe({ benchmarkLevel: 50 }), 'standard', false)).toBe(1);
    expect(resolveStaticVfxTier(baseProbe({ benchmarkLevel: 50 }), 'low', false)).toBe(0);
    // reduceMotion always forces 0
    expect(resolveStaticVfxTier(baseProbe({ benchmarkLevel: 50 }), 'ultra', true)).toBe(0);
  });
});

describe('Scenario 2: inner-loop instant anti-jank decisions', () => {
  it('preempts P2/P3 when exceeding budget while letting P0/P1 through', () => {
    const gov = new VfxQualityGovernor(2);
    const dImpact = gov.decideEmit('impact', 100, 16, 95, 20);
    expect(dImpact.allowed).toBe(false);
    expect(dImpact.reason).toBe('budget-preempted');

    const dVictory = gov.decideEmit('victory-finale', 100, 16, 95, 40);
    expect(dVictory.allowed).toBe(true);
    expect(dVictory.emitScale).toBeGreaterThanOrEqual(0.1);
  });

  it('throttles rapid taps within 80ms and restores after 90ms', () => {
    const gov = new VfxQualityGovernor(2);
    const first = gov.decideEmit('impact', 1000, 16, 0, 10);
    const firstScale = first.emitScale;
    expect(first.allowed).toBe(true);
    expect(first.skipSecondaryRing).toBe(false);

    const second = gov.decideEmit('impact', 1040, 16, 0, 10);
    expect(second.allowed).toBe(true);
    expect(second.emitScale).toBeCloseTo(firstScale * VFX_GOVERNOR_TUNING.rapidTapScale, 5);
    expect(second.skipSecondaryRing).toBe(true);

    const third = gov.decideEmit('impact', 1130, 16, 0, 10);
    expect(third.allowed).toBe(true);
    expect(third.emitScale).toBeCloseTo(firstScale, 5);
    expect(third.skipSecondaryRing).toBe(false);
  });

  it('enforces 400ms fullscreen overdraw mutex and dt>33ms touch-first gate', () => {
    const gov = new VfxQualityGovernor(3);
    const wave = gov.decideEmit('color-wave', 500, 16, 0, 20);
    expect(wave.allowed).toBe(true);
    expect(gov.isRimFlowMuted(700)).toBe(true);
    // 被动 color-wave 在 400ms 互斥窗内拦截，但主动道具 powerup-sweep 绝不被被动 color-wave 误杀
    const blockedColorWave = gov.decideEmit('color-wave', 700, 16, 0, 10);
    expect(blockedColorWave.allowed).toBe(false);
    expect(blockedColorWave.reason).toBe('overdraw-mutex');
    const allowedPowerup = gov.decideEmit('powerup-sweep', 700, 16, 0, 10);
    expect(allowedPowerup.allowed).toBe(true);
    expect(gov.isRimFlowMuted(950)).toBe(false);

    expect(gov.decideEmit('impact', 1000, 40, 0, 8).reason).toBe('dt-spike');
    expect(gov.decideEmit('flight-start', 1000, 40, 0, 4).reason).toBe('dt-spike');
    expect(gov.decideEmit('victory-finale', 1000, 40, 0, 20).allowed).toBe(true);
  });

  it('selects lite ring shader on T0/T1, disables fullscreen overlay on T0, and obeys reduceMotion', () => {
    const g1 = new VfxQualityGovernor(1);
    expect(g1.decideEmit('impact', 0, 16, 0, 8).useLiteRingShader).toBe(true);
    const g2 = new VfxQualityGovernor(2);
    expect(g2.decideEmit('impact', 0, 16, 0, 8).useLiteRingShader).toBe(false);

    const g0 = new VfxQualityGovernor(0);
    expect(g0.decideEmit('color-wave', 0, 16, 0, 10).reason).toBe('tier-disabled');
    expect(g0.decideEmit('powerup-sweep', 0, 16, 0, 10).reason).toBe('tier-disabled');
    expect(g0.isRimFlowMuted(0)).toBe(true);

    g2.setReduceMotion(true);
    expect(g2.decideEmit('flight-start', 0, 16, 0, 4).reason).toBe('reduce-motion');
    const rmImpact = g2.decideEmit('impact', 0, 16, 0, 8);
    expect(rmImpact.allowed).toBe(true);
    expect(rmImpact.emitScale).toBe(0);
    expect(rmImpact.useLiteRingShader).toBe(true);

    // Zero-allocation identity checks
    const d1 = g2.decideEmit('impact', 10, 16, 0, 8);
    const d2 = g2.decideEmit('impact', 20, 16, 0, 8);
    expect(d1).toBe(d2);
    expect(g2.getMetrics(0)).toBe(g2.getMetrics(10));
  });
});

describe('Scenario 3: outer-loop 30-frame P90 hysteresis and downgrade-only lock', () => {
  it('filters >250ms outliers, downgrades after 3 consecutive high windows, never upgrades mid-level', () => {
    const gov = new VfxQualityGovernor(3);
    const highWindow = [...Array(26).fill(16), ...Array(4).fill(35)];

    // Outlier frames must be ignored
    expect(gov.recordFrameMs(500)).toBe(false);
    expect(gov.recordFrameMs(-1)).toBe(false);
    expect(gov.recordFrameMs(Number.NaN)).toBe(false);

    // 1st high window: no downgrade yet
    expect(feedWindow(gov, highWindow)).toBe(false);
    expect(gov.getMetrics().tier).toBe(3);
    expect(gov.getMetrics().consecutiveHighWindows).toBe(1);

    // 2nd consecutive high window: still no downgrade (threshold is 3 windows)
    expect(feedWindow(gov, highWindow)).toBe(false);
    expect(gov.getMetrics().tier).toBe(3);
    expect(gov.getMetrics().consecutiveHighWindows).toBe(2);

    // 3rd consecutive high window: downgrade to T2
    expect(feedWindow(gov, highWindow)).toBe(true);
    expect(gov.getMetrics().tier).toBe(2);
    expect(gov.getMetrics().downgradedThisLevel).toBe(true);

    // 120 smooth frames: stays locked at T2
    expect(feedWindow(gov, Array(120).fill(14))).toBe(false);
    expect(gov.getMetrics().tier).toBe(2);

    // Memory warning immediately drops to T1
    expect(gov.onMemoryWarning()).toBe(true);
    expect(gov.getMetrics().tier).toBe(1);

    // Cross-level streak tracking
    gov.resetForNewLevel(3); // streak = 1 -> returns to 3
    expect(gov.getMetrics().historicalDowngradeStreak).toBe(1);
    expect(gov.getMetrics().tier).toBe(3);

    gov.onMemoryWarning(); // downgrade again in next level
    gov.resetForNewLevel(3); // streak = 2 -> capped at base - 1 = 2
    expect(gov.getMetrics().historicalDowngradeStreak).toBe(2);
    expect(gov.getMetrics().tier).toBe(2);
  });
});
