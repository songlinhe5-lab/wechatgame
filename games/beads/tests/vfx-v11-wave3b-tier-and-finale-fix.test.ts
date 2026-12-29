/**
 * WXG-T-1473 — 光效 v1.1 真机 T0 双轨撕裂修复、2D 彩纸退让与烫豆横幅/礼花优化
 * 覆盖 spec.md §6 验收场景 S1–S5。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type DrawCommand, type PolygonCommand, type RectCommand, type TextCommand } from '@wxgame/framework';
import { CONFETTI_FG_COUNT, CONFETTI_MAIN_COUNT, DESIGN_W, hudProgressBarBottomY, liveDesignHeight } from '../src/config/tuning.js';
import { VFX_GOVERNOR_TUNING } from '../src/config/vfx-events.js';
import { resolveStaticVfxTier, VfxQualityGovernor, type DeviceCapabilityProbe } from '../src/systems/vfx-quality-governor.js';
import { CONFETTI_COLORS, DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsView, buildPhasePanel } from '../src/view/view-model.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const ROOT = resolve(process.cwd());

function probe(overrides: Partial<DeviceCapabilityProbe>): DeviceCapabilityProbe {
  return {
    benchmarkLevel: 45,
    platform: 'android',
    model: 'TestPhone',
    pixelRatio: 2,
    screenWidth: 375,
    screenHeight: 812,
    webgl2: false,
    maxTextureSize: 4096,
    historicalDowngradeStreak: 0,
    ...overrides,
  };
}

function feedWindow(gov: VfxQualityGovernor, msList: number[]): boolean {
  let downgraded = false;
  for (let i = 0; i < msList.length; i++) {
    if (gov.recordFrameMs(msList[i]!)) downgraded = true;
  }
  return downgraded;
}

function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

function confettiPolys(cmds: readonly DrawCommand[]): PolygonCommand[] {
  const rgbPrefixes = CONFETTI_COLORS.map((c) => `rgba(${hexToRgb(c)},`);
  return cmds.filter(
    (c): c is PolygonCommand =>
      c.kind === 'polygon' &&
      c.count === 4 &&
      !c.stroke &&
      typeof c.fill === 'string' &&
      rgbPrefixes.some((p) => c.fill!.startsWith(p)),
  );
}

describe('WXG-T-1473: S1 WebGL1 cap & P90 hysteresis tuning', () => {
  it('caps WebGL1 flagship/mid devices to T2 instead of forcing T0, while keeping low-end & reduceMotion at T0', () => {
    expect(
      resolveStaticVfxTier(
        probe({ benchmarkLevel: 45, webgl2: false, screenWidth: 412, screenHeight: 915, pixelRatio: 3 }),
      ),
    ).toBe(2);
    expect(
      resolveStaticVfxTier(
        probe({ benchmarkLevel: 30, webgl2: false, screenWidth: 375, screenHeight: 812, pixelRatio: 2 }),
      ),
    ).toBe(2);
    expect(resolveStaticVfxTier(probe({ benchmarkLevel: 10, webgl2: false }))).toBe(0);
    expect(resolveStaticVfxTier(probe({ benchmarkLevel: 45, webgl2: false }), 'auto', true)).toBe(0);
  });

  it('uses 32ms / 3 consecutive windows for P90 downgrade', () => {
    expect(VFX_GOVERNOR_TUNING.p90DowngradeThresholdMs).toBe(32);
    expect(VFX_GOVERNOR_TUNING.p90ConsecutiveWindows).toBe(3);

    const gov = new VfxQualityGovernor(2);
    const w25 = [...Array(26).fill(16), ...Array(4).fill(25)];
    expect(feedWindow(gov, w25)).toBe(false);
    expect(feedWindow(gov, w25)).toBe(false);
    expect(gov.getMetrics().tier).toBe(2);

    const w35 = [...Array(26).fill(16), ...Array(4).fill(35)];
    expect(feedWindow(gov, w35)).toBe(false);
    expect(feedWindow(gov, w35)).toBe(false);
    expect(feedWindow(gov, w35)).toBe(true);
    expect(gov.getMetrics().tier).toBe(1);
  });
});

describe('WXG-T-1473: S2 BeadsBootstrap T0 bus mutex guard', () => {
  it('keeps gpuPowerupVfxActive anchor verbatim and blocks tier <= 0 in VFX_EVENT_BUS_TOPIC handler', () => {
    const src = readFileSync(resolve(ROOT, 'cocos/assets/scripts/BeadsBootstrap.ts'), 'utf8');
    expect(src).toContain('return this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0;');
    expect(src).toContain('if (!d || !d.isReady || d.tier <= 0) return;');
  });
});

describe('WXG-T-1473: S3 2D confetti yield & S4 iron banner pill', () => {
  function sampleSnap(overrides: Record<string, unknown> = {}) {
    const h = createBeadsHarness({
      noAssemble: true,
      levels: [simpleTestLevel()],
      saveKey: 't1473-view-test',
    });
    return { ...h.game.snapshot, ...overrides };
  }

  it('hides 2D confetti in buildBeadsView and buildPhasePanel(clear) when gpuPowerupVfxActive=true, preserves default=false', () => {
    const snap = sampleSnap({
      confettiProgress: 0.4,
      clearPanelVisible: false,
      panelVisible: false,
      finishPanelVisible: false,
      sprintSettleVisible: false,
      failOverlayActive: false,
      reduceMotion: false,
    });

    const dh = liveDesignHeight();
    const bBase = new RenderModelBuilder(DESIGN_W, dh);
    bBase.begin();
    buildBeadsView(bBase, { ...snap, confettiProgress: 0 }, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const baseMain = confettiPolys(bBase.end().commands).length;

    const bDefault = new RenderModelBuilder(DESIGN_W, dh);
    bDefault.begin();
    buildBeadsView(bDefault, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    expect(confettiPolys(bDefault.end().commands).length - baseMain).toBe(CONFETTI_MAIN_COUNT);

    const bGpu = new RenderModelBuilder(DESIGN_W, dh);
    bGpu.begin();
    buildBeadsView(bGpu, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, { gpuPowerupVfxActive: true });
    expect(confettiPolys(bGpu.end().commands).length - baseMain).toBe(0);

    const clearSnap = sampleSnap({
      confettiProgress: 0.4,
      clearPanelVisible: true,
      reduceMotion: false,
    });
    const pBase = new RenderModelBuilder(DESIGN_W, dh);
    pBase.begin();
    buildPhasePanel(pBase, { ...clearSnap, confettiProgress: 0 }, DEFAULT_PALETTE, 'clear');
    const baseFg = confettiPolys(pBase.end().commands).length;

    const pDefault = new RenderModelBuilder(DESIGN_W, dh);
    pDefault.begin();
    buildPhasePanel(pDefault, clearSnap, DEFAULT_PALETTE, 'clear');
    const fgDefaultCount = confettiPolys(pDefault.end().commands).length - baseFg;
    expect(fgDefaultCount).toBeGreaterThan(0);
    expect(fgDefaultCount).toBeLessThanOrEqual(CONFETTI_FG_COUNT);

    const pGpu = new RenderModelBuilder(DESIGN_W, dh);
    pGpu.begin();
    buildPhasePanel(pGpu, clearSnap, DEFAULT_PALETTE, 'clear', true);
    expect(confettiPolys(pGpu.end().commands).length - baseFg).toBe(0);
  });

  it('replaces 200px full-width banner backdrop with compact top pill during GPU iron wave', () => {
    const snap = sampleSnap({
      banner: '过关！',
      waveProgress: 0.5,
      confettiProgress: 0,
      clearPanelVisible: false,
      panelVisible: false,
      finishPanelVisible: false,
      sprintSettleVisible: false,
      failOverlayActive: false,
    });

    const dh = liveDesignHeight();
    const bDefault = new RenderModelBuilder(DESIGN_W, dh);
    bDefault.begin();
    buildBeadsView(bDefault, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const defaultRects = bDefault.end().commands.filter((c): c is RectCommand => c.kind === 'rect');
    expect(defaultRects.some((r) => r.x === 0 && r.y === 610 && r.w === DESIGN_W && r.h === 200)).toBe(true);

    const bGpu = new RenderModelBuilder(DESIGN_W, dh);
    bGpu.begin();
    buildBeadsView(bGpu, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, { gpuPowerupVfxActive: true });
    const gpuCmds = bGpu.end().commands;
    const gpuRects = gpuCmds.filter((c): c is RectCommand => c.kind === 'rect');
    const gpuTexts = gpuCmds.filter((c): c is TextCommand => c.kind === 'text');
    expect(gpuRects.some((r) => r.w === DESIGN_W && r.h === 200)).toBe(false);

    const pill = gpuRects.find((r) => r.w === 188 && r.h === 34 && r.radius === 17);
    expect(pill).toBeTruthy();
    const expectedCenterY = hudProgressBarBottomY(snap.safeTop, liveDesignHeight()) - 18;
    expect(pill!.y + pill!.h / 2).toBeCloseTo(expectedCenterY, 2);
    expect(gpuTexts.some((t) => t.text === '过关！' && Math.abs(t.y - expectedCenterY) < 0.1)).toBe(true);
  });
});

describe('WXG-T-1473: S5 victory-finale side firework tuning & line budget', () => {
  it('pulls side cannons inward (0.40) and lengthens hang time (1180+380) within 320 lines', () => {
    const src = readFileSync(resolve(ROOT, 'cocos/assets/scripts/vfx/vfx-pool-runner.ts'), 'utf8');
    expect(src).toContain('Math.round(designW * 0.40)');
    expect(src).toContain('1180 + Math.round(randFn() * 380)');
    const lines = src.replace(/\r?\n$/, '').split(/\r?\n/).length;
    expect(lines).toBeLessThanOrEqual(320);
  });
});
