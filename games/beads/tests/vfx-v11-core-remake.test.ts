/**
 * `[WXG-T-1467]` v1.1 光效重做 Wave 1 专项单测（覆盖 spec.md §6 S1–S6）。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  blendFlightColorHex,
  flightRibbonAgeAlpha,
  flightRibbonAgeScale,
  flightRibbonSpatialScale,
  flightRibbonWakeDelayMs,
  normalizeVfxBeadColorHex,
  resolveFlightBatchPlan,
  resolveFlightMaterialProfile,
} from '../src/config/vfx-events.js';
import {
  DEFAULT_CLASSIC_MANIFEST,
  DEFAULT_SAKURA_MANIFEST,
  VFX_PARTICLE_POOL_CAPS,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const RUNNER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const EVENTS_PATH = resolve(REPO_ROOT, 'games/beads/src/config/vfx-events.ts');
const DRAW_VFX_PATH = resolve(REPO_ROOT, 'games/beads/src/view/play-page/draw-combo-vfx.ts');

function hexLuma(hex: string): number {
  const b = hex.startsWith('#') ? hex.slice(1) : hex;
  const r = parseInt(b.slice(0, 2), 16);
  const g = parseInt(b.slice(2, 4), 16);
  const bl = parseInt(b.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * bl) / 255;
}

describe('WXG-T-1467 S1 · BOARD_TO_BOARD 2D/GPU 统一上拱 +Y', () => {
  it('draw-combo-vfx.ts 中 FLIGHT_KIND_BOARD_TO_BOARD 分支使用 arcSign = 1', () => {
    const src = readFileSync(DRAW_VFX_PATH, 'utf8');
    const idx = src.indexOf('else if (kind === FLIGHT_KIND_BOARD_TO_BOARD)');
    expect(idx).toBeGreaterThan(-1);
    const block = src.slice(idx, idx + 450);
    expect(block).toContain('arcSign = 1;');
    expect(block).not.toContain('arcSign = -1;');
  });
});

describe('WXG-T-1467 S2 · 极端黑/白豆亮度安全钳位', () => {
  it('暗豆提亮至 L>=0.35，浅豆压边至 L<=0.78，常规色保留原值，非法/#FFFFFF 回落主题色', () => {
    const blackOut = normalizeVfxBeadColorHex('#141418', '#F0B642');
    expect(blackOut).toMatch(/^#[0-9A-F]{6}$/);
    expect(hexLuma(blackOut)).toBeGreaterThanOrEqual(0.35);

    const blackDarkAccent = normalizeVfxBeadColorHex('#08080A', '#222233');
    expect(hexLuma(blackDarkAccent)).toBeGreaterThanOrEqual(0.35);

    const whiteClassic = normalizeVfxBeadColorHex('#FBFBF8', '#F0B642');
    expect(hexLuma(whiteClassic)).toBeLessThanOrEqual(0.78);

    const whiteSakura = normalizeVfxBeadColorHex('#FBFBF8', '#FFB7CE');
    expect(hexLuma(whiteSakura)).toBeLessThanOrEqual(0.78);

    expect(normalizeVfxBeadColorHex('#E84C3D', '#F0B642')).toBe('#E84C3D');
    expect(normalizeVfxBeadColorHex('#FFFFFF', '#ff9eb8')).toBe('#FF9EB8');
    expect(normalizeVfxBeadColorHex('#ffffff', '#f0b642')).toBe('#F0B642');
    expect(normalizeVfxBeadColorHex('', '#f0b642')).toBe('#F0B642');
    expect(normalizeVfxBeadColorHex('bad-hex', '#f0b642')).toBe('#F0B642');

    // blendFlightColorHex 先经亮度钳位预处理再与主题色线性混合
    expect(hexLuma(blendFlightColorHex('#141418', '#F0B642', 0.55))).toBeGreaterThanOrEqual(0.35);
    expect(blendFlightColorHex('#FBFBF8', '#FFB7CE', 0.55)).toBe(
      blendFlightColorHex(whiteSakura, '#FFB7CE', 0.55),
    );
    expect(hexLuma(blendFlightColorHex('#FBFBF8', '#F0B642', 0.55))).toBeLessThanOrEqual(0.78);
  });
});

describe('WXG-T-1467 S3 · 8 珠面 -> 4 光学材质族全覆盖与零分配', () => {
  it('全部 8 种现役珠面（含 -holeless）落入对应冻结静态对象，未知回落 facet-4', () => {
    const facet = resolveFlightMaterialProfile('facet-4');
    const jelly = resolveFlightMaterialProfile('jelly');
    const pearl = resolveFlightMaterialProfile('pearl');
    const celadon = resolveFlightMaterialProfile('celadon-crackle');
    const matte = resolveFlightMaterialProfile('matte');

    expect(resolveFlightMaterialProfile('amber-beeswax')).toBe(jelly);
    expect(resolveFlightMaterialProfile('amber-beeswax-holeless')).toBe(jelly);
    expect(resolveFlightMaterialProfile('ceramic-glaze')).toBe(pearl);
    expect(resolveFlightMaterialProfile('ceramic-glaze-holeless')).toBe(pearl);
    expect(resolveFlightMaterialProfile('wood-lacquer')).toBe(matte);
    expect(resolveFlightMaterialProfile('wood-lacquer-holeless')).toBe(matte);
    expect(resolveFlightMaterialProfile('matte-holeless')).toBe(matte);
    expect(resolveFlightMaterialProfile('celadon-crackle-holeless')).toBe(celadon);
    expect(resolveFlightMaterialProfile('non-existent-style')).toBe(facet);

    for (const prof of [facet, jelly, pearl, celadon, matte]) {
      expect(Object.isFrozen(prof)).toBe(true);
    }
    expect(resolveFlightMaterialProfile('matte')).toBe(matte);
    expect(new Set([facet.widthMul, jelly.widthMul, pearl.widthMul, celadon.widthMul, matte.widthMul]).size).toBe(5);
  });
});

describe('WXG-T-1467 S4 · outQuad 唤醒、时间/空间解耦与 20 颗满批零抢占', () => {
  it('outQuad 唤醒延迟精确匹配 dur*(1-sqrt(1-t0))', () => {
    expect(flightRibbonWakeDelayMs(0, 155)).toBe(0);
    expect(flightRibbonWakeDelayMs(0.75, 160)).toBe(80);
    expect(flightRibbonWakeDelayMs(1, 155)).toBe(155);
    expect(flightRibbonWakeDelayMs(0.5, 155)).toBeLessThan(flightRibbonWakeDelayMs(0.75, 155));
  });

  it('ageScale 与 ageAlpha 峰值后严格单调递减；spatialScale 拱顶呼吸且末段 15% 收束', () => {
    expect(flightRibbonAgeScale(0)).toBeCloseTo(1.0, 6);
    expect(flightRibbonAgeScale(1)).toBeCloseTo(0.15, 6);
    let prevScale = flightRibbonAgeScale(0);
    let prevAlpha = flightRibbonAgeAlpha(0.10);
    expect(prevAlpha).toBeCloseTo(1.0, 6);
    expect(flightRibbonAgeAlpha(0)).toBeCloseTo(0.65, 6);
    expect(flightRibbonAgeAlpha(1)).toBeCloseTo(0.0, 6);
    for (let i = 1; i <= 10; i++) {
      const p = i / 10;
      const sc = flightRibbonAgeScale(p);
      expect(sc).toBeLessThan(prevScale);
      prevScale = sc;
      if (p > 0.10) {
        const a = flightRibbonAgeAlpha(p);
        expect(a).toBeLessThan(prevAlpha);
        prevAlpha = a;
      }
    }

    expect(flightRibbonSpatialScale(0.5)).toBeCloseTo(1.12, 6);
    expect(flightRibbonSpatialScale(1.0)).toBeLessThan(flightRibbonSpatialScale(0.85));
    expect(flightRibbonSpatialScale(1.0)).toBeCloseTo(0.65, 6);
  });

  it('beadCount = 1, 6, 12, 20 下 ∑ribbonSegs <= 40 且 ∑emitTrailParticles <= 2；B2B 为 60% 降档', () => {
    for (const n of [1, 2, 6, 7, 10, 12, 18, 20]) {
      let totalSegs = 0;
      let totalTrail = 0;
      for (let order = 0; order < n; order++) {
        const plan = resolveFlightBatchPlan(order, n, 220, false);
        expect(Object.isFrozen(plan)).toBe(true);
        totalSegs += plan.ribbonSegs;
        if (plan.emitTrailParticles) totalTrail++;
      }
      expect(totalSegs, `beadCount=${n} totalSegs=${totalSegs}`).toBeLessThanOrEqual(40);
      expect(totalTrail, `beadCount=${n} totalTrail=${totalTrail}`).toBeLessThanOrEqual(VFX_PARTICLE_POOL_CAPS.trail);
    }

    // BOARD_TO_BOARD 60% 分级、无起飞闪、仅 order<=0 允许 trail
    const t2b0 = resolveFlightBatchPlan(0, 6, 200, false);
    const b2b0 = resolveFlightBatchPlan(0, 6, 200, true);
    const b2b2 = resolveFlightBatchPlan(2, 6, 200, true);
    expect(b2b0.ribbonWidthMul).toBeCloseTo(t2b0.ribbonWidthMul * 0.6, 2);
    expect(b2b0.emitLaunchFlash).toBe(false);
    expect(b2b0.emitTrailParticles).toBe(true);
    expect(b2b0.dustCount).toBeLessThanOrEqual(1);
    expect(b2b2.emitLaunchFlash).toBe(false);
    expect(b2b2.emitTrailParticles).toBe(false);
  });
});

describe('WXG-T-1467 S5 · Runner 预算、契约与硬门禁', () => {
  it('vfx-theme-manifest 恢复 trail=2 与 T3=12/14', () => {
    expect(VFX_PARTICLE_POOL_CAPS).toEqual({ burst: 6, trail: 2, finale: 1 });
    expect(DEFAULT_CLASSIC_MANIFEST.presets['flight-trail'].maxParticlesT3).toBe(12);
    expect(DEFAULT_SAKURA_MANIFEST.presets['flight-trail'].maxParticlesT3).toBe(14);
  });

  it('vfx-pool-runner.ts <= 320L、vfx-events.ts <= 500L 且包含全部 v1.1 运行时接线', () => {
    const runner = readFileSync(RUNNER_PATH, 'utf8');
    const runnerLines = runner.split(/\r?\n/).length;
    expect(runnerLines).toBeLessThanOrEqual(320);

    const events = readFileSync(EVENTS_PATH, 'utf8');
    const eventsLines = events.split(/\r?\n/).length;
    expect(eventsLines).toBeLessThanOrEqual(500);

    expect(runner).toContain('flightRibbonWakeDelayMs');
    expect(runner).toContain('flightRibbonSpatialScale');
    expect(runner).toContain('flightRibbonAgeScale');
    expect(runner).toContain('flightRibbonAgeAlpha');
    expect(runner).toContain('normalizeVfxBeadColorHex');
    expect(runner).toContain('batch.ribbonSegs > 0');
    expect(runner).toContain('batch.dustCount');
    expect(runner).toContain('s.durationMs + 240');
    expect(runner).toContain("if (ev.kind === 'flight-end') return false;");
    expect(runner).toContain("if (ev.kind === 'iron-finale' || ev.kind === 'impact') return false;");
    // WXG-T-1489 微距光学卡扣：恢复极坐标双锋环 + 四材质族 + 尾豆定音 + 邻珠咬合微光
    const impactBlock = runner.slice(runner.indexOf("if (ev.kind === 'impact')"), runner.indexOf("if (ev.kind === 'combo')"));
    expect(impactBlock).toContain('resolveImpactMaterialProfile');
    expect(impactBlock).toContain('resolveImpactBatchPlan');
    expect(impactBlock).toContain("'ringFrost'");
    expect(impactBlock).toContain("'ring'");
    expect(impactBlock).toContain("'ribbonBrush'");
    expect(runner).toContain('ev.stage === 2');
    expect(runner).toContain('0.18 + randFn() * 0.04');
    expect(runner).not.toContain('Math.random');
    expect(runner).not.toMatch(/\bwx\./);
    expect(runner).not.toMatch(/\btt\./);
    expect(runner).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
    expect(runner).not.toMatch(/themeId\s*===\s*['"](?:window-sakura|classic)['"]/);
  });
});

describe('WXG-T-1467 S6 · 边界与异常兜底', () => {
  it('越界输入零抛错、零 NaN 且安全钳位', () => {
    expect(flightRibbonWakeDelayMs(-0.5, 155)).toBe(0);
    expect(flightRibbonWakeDelayMs(1.5, 155)).toBe(155);
    expect(flightRibbonWakeDelayMs(0.5, 0)).toBe(0);
    expect(flightRibbonWakeDelayMs(0.5, -100)).toBe(0);
    expect(Number.isFinite(flightRibbonSpatialScale(-1))).toBe(true);
    expect(Number.isFinite(flightRibbonSpatialScale(2))).toBe(true);
    expect(flightRibbonAgeScale(-0.5)).toBeCloseTo(1.0, 6);
    expect(flightRibbonAgeScale(2)).toBeCloseTo(0.15, 6);
    expect(flightRibbonAgeAlpha(-0.5)).toBeCloseTo(0.65, 6);
    expect(flightRibbonAgeAlpha(2)).toBeCloseTo(0.0, 6);
    expect(resolveFlightBatchPlan(-1, 0, -50).ribbonSegs).toBeGreaterThanOrEqual(0);
    expect(normalizeVfxBeadColorHex('###', '???')).toBe('#FFFFFF');
  });
});
