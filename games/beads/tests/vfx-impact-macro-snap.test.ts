/**
 * `[WXG-T-1489]` 「微距光学卡扣（Macro Optical Snap）」落子光效专项单测。
 *
 * 覆盖：
 * 1. FeedbackFx 透传 colorIdx 与 stage（过程豆 0 / 单颗与尾豆 1），维持零分配复用；
 * 2. resolveGameplayVfxDesignCoords 真实珠色回填与 4 邻格同色 neighborMask 位掩码；
 * 3. resolveImpactMaterialProfile 全 8 款现役珠面（含 -holeless）与四大光学材质族；
 * 4. resolveImpactBatchPlan 单颗 / 过程豆减法 / 尾豆定音节奏；
 * 5. cell-filled-render Layer 1 在 gpuVfxActive=true 时撤除 impactFlashA 白方块并切为 55ms 入钉聚光；
 * 6. vfx-pool-runner.ts / vfx-ring-dissolve.effect / vfx-ring-lite.effect / 经典合图红线与预算。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, type CircleCommand, type PolygonCommand, type RectCommand } from '@wxgame/framework';
import { DESIGN_H, DESIGN_W } from '../src/config/tuning/layout.js';
import { createVfxEmitEvent, type VfxEmitEvent } from '../src/config/vfx-events.js';
import {
  resolveImpactBatchPlan,
  resolveImpactMaterialProfile,
  VFX_THEME_BUNDLE_BUDGET_BYTES,
} from '../src/config/vfx-theme-manifest.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { BEAD_HIGHLIGHT_HEX, DEFAULT_PALETTE, DEMO_BEAD_INKS, withAlpha } from '../src/view/palette.js';
import { drawGrid } from '../src/view/play-page/draw-grid.js';
import { resolveGameplayVfxDesignCoords } from '../src/view/vfx-event-coords.js';
import { impactDetentDy, impactSquashEnvelope, neighborRippleScale } from '../src/view/scene-vfx.js';
import {
  FLIGHT_TRAY_TO_BOARD_MS,
  IMPACT_TIER_BIG_MIN,
  NEIGHBOR_RIPPLE_SINGLE_DELAY_MS,
  NEIGHBOR_RIPPLE_SINGLE_MS,
  NEIGHBOR_RIPPLE_SINGLE_SCALE_PEAK,
} from '../src/config/tuning/motion-flight.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const RUNNER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const EVENTS_PATH = resolve(REPO_ROOT, 'games/beads/src/config/vfx-events.ts');
const RING_DISSOLVE_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect');
const RING_LITE_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-lite.effect');
const CLASSIC_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-classic');
const CLASSIC_ATLAS_PATH = resolve(CLASSIC_DIR, 'atlas_classic_512x256.png');

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePngRgba(filePath: string): { width: number; height: number; rgba: Uint8Array } {
  const buf = readFileSync(filePath);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  let plte: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatParts: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9]!;
    } else if (type === 'PLTE') plte = new Uint8Array(data);
    else if (type === 'tRNS') trns = new Uint8Array(data);
    else if (type === 'IDAT') idatParts.push(data);
    else if (type === 'IEND') break;
  }
  const bpp = colorType === 6 ? 4 : colorType === 3 ? 1 : 3;
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * bpp;
  const scan = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const cur = raw[rowIn + x]!;
      const left = x >= bpp ? scan[rowOut + x - bpp]! : 0;
      const up = y > 0 ? scan[rowOut - stride + x]! : 0;
      const upLeft = y > 0 && x >= bpp ? scan[rowOut - stride + x - bpp]! : 0;
      let val = cur;
      if (filter === 1) val = (cur + left) & 255;
      else if (filter === 2) val = (cur + up) & 255;
      else if (filter === 3) val = (cur + ((left + up) >> 1)) & 255;
      else if (filter === 4) val = (cur + paeth(left, up, upLeft)) & 255;
      scan[rowOut + x] = val;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  if (colorType === 6) rgba.set(scan);
  else if (colorType === 3 && plte) {
    for (let i = 0; i < width * height; i++) {
      const idx = scan[i]!;
      rgba[i * 4] = plte[idx * 3]!;
      rgba[i * 4 + 1] = plte[idx * 3 + 1]!;
      rgba[i * 4 + 2] = plte[idx * 3 + 2]!;
      rgba[i * 4 + 3] = trns && idx < trns.length ? trns[idx]! : 255;
    }
  }
  return { width, height, rgba };
}

function bundleSizeExclMeta(dir: string): number {
  let sum = 0;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) sum += bundleSizeExclMeta(full);
    else if (!name.endsWith('.meta')) sum += st.size;
  }
  return sum;
}

describe('WXG-T-1489 · FeedbackFx 珠色与尾豆定音标志透传', () => {
  it('批量飞行触底时过程豆 stage=0、尾豆 stage=1，且透传 colorIdx', () => {
    const impacts: Array<{ colorIdx: number; stage: number; beadCount: number }> = [];
    const flightEnds: Array<{ colorIdx: number }> = [];
    const refs = new Set<VfxEmitEvent>();
    const fx = new FeedbackFx({
      playing: true,
      reduceMotion: false,
      emitVfx: (ev) => {
        refs.add(ev);
        if (ev.kind === 'impact') impacts.push({ colorIdx: ev.colorIdx, stage: ev.stage, beadCount: ev.beadCount });
        if (ev.kind === 'flight-end') flightEnds.push({ colorIdx: ev.colorIdx });
      },
    });

    expect(fx.pushTrayToBoard(0, 0, 0, 2, 0, 3)).toBe(true);
    expect(fx.pushTrayToBoard(1, 0, 1, 2, 1, 3)).toBe(true);
    expect(fx.pushTrayToBoard(2, 0, 2, 2, 2, 3)).toBe(true);
    for (let i = 0; i < 60; i++) fx.stepPresentation(0.02, false);

    expect(impacts.length).toBe(3);
    expect(impacts.every((x) => x.colorIdx === 2 && x.beadCount === 3)).toBe(true);
    expect(impacts[0]!.stage).toBe(0);
    expect(impacts[1]!.stage).toBe(0);
    expect(impacts[2]!.stage).toBe(1);
    expect(flightEnds.length).toBe(3);
    expect(flightEnds.every((x) => x.colorIdx === 2)).toBe(true);
    expect(refs.size).toBe(1);
  });

  it('registerCellImpact 与 armPlace 均透传 colorIdx 且 stage=1', () => {
    const impacts: Array<{ colorIdx: number; stage: number }> = [];
    const fx = new FeedbackFx({
      playing: true,
      reduceMotion: false,
      emitVfx: (ev) => {
        if (ev.kind === 'impact') impacts.push({ colorIdx: ev.colorIdx, stage: ev.stage });
      },
    });
    fx.registerCellImpact(1, 1, 3);
    fx.armPlace(1, 2, 4);
    expect(impacts).toEqual([
      { colorIdx: 3, stage: 1 },
      { colorIdx: 4, stage: 1 },
    ]);
  });
});

describe('WXG-T-1489 · 真实珠色回填与 4 邻格同色咬合位掩码', () => {
  it('精确回填 colorHex 并按 上=1 右=2 下=4 左=8 置位（空格/异色/void 不置位；显式值不覆写）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 't1489-coords' });
    const cols = 3;
    const rows = 3;
    const mk = (state: 'empty' | 'filled' | 'locked', colorIdx: number, beadColorIdx: number, isVoid = false) => ({
      state, colorIdx, beadColorIdx, void: isVoid,
    });
    const cells = [
      mk('empty', 0, 0, true),   mk('filled', 2, 2),       mk('empty', 0, 0, true), // row 0: up=同色(1)
      mk('empty', 2, 0),         mk('filled', 2, 2),       mk('filled', 3, 3),      // row 1: left=空, center=2, right=异色
      mk('empty', 0, 0, true),   mk('locked', 2, 2),       mk('empty', 0, 0, true), // row 2: down=同色(4)
    ];
    const snap = { ...h.game.snapshot, gridCols: cols, gridRows: rows, gridLeft: 100, gridTop: 900, gridCell: 46, gridPitch: 50, cells };

    const ev = createVfxEmitEvent();
    ev.kind = 'impact';
    ev.anchorRow = 1;
    ev.anchorCol = 1;
    ev.colorIdx = 2;
    ev.colorHex = '#FFFFFF';
    resolveGameplayVfxDesignCoords(ev, snap, DESIGN_H);
    expect(ev.colorHex).not.toBe('#FFFFFF');
    expect(ev.colorHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(ev.neighborMask).toBe(1 | 4);

    // 显式注入 neighborMask 不得被覆写
    const evExplicit = createVfxEmitEvent();
    evExplicit.kind = 'impact';
    evExplicit.anchorRow = 1;
    evExplicit.anchorCol = 1;
    evExplicit.colorIdx = 2;
    evExplicit.neighborMask = 10;
    resolveGameplayVfxDesignCoords(evExplicit, snap, DESIGN_H);
    expect(evExplicit.neighborMask).toBe(10);
  });
});

describe('WXG-T-1489 · 四大光学材质族与批量连落定音纯数据表', () => {
  it('覆盖全部 8 款现役珠面（含 -holeless），未知回落 facet-4，全冻结', () => {
    const facet = resolveImpactMaterialProfile('facet-4');
    const jelly = resolveImpactMaterialProfile('jelly');
    const pearl = resolveImpactMaterialProfile('pearl');
    const celadon = resolveImpactMaterialProfile('celadon-crackle');
    const matte = resolveImpactMaterialProfile('matte');

    expect(facet.family).toBe('facet');
    expect(facet.accentStar).toBe(true);
    expect(jelly.family).toBe('jelly');
    expect(jelly.causticAlpha).toBeGreaterThan(0);
    expect(jelly.chipGravity).toBeLessThan(0);
    expect(resolveImpactMaterialProfile('amber-beeswax')).toBe(jelly);
    expect(resolveImpactMaterialProfile('amber-beeswax-holeless')).toBe(jelly);
    expect(pearl.family).toBe('glaze');
    expect(pearl.pinpointSparkle).toBe(true);
    expect(resolveImpactMaterialProfile('ceramic-glaze')).toBe(pearl);
    expect(resolveImpactMaterialProfile('ceramic-glaze-holeless')).toBe(pearl);
    expect(celadon.useFrostRing).toBe(true);
    expect(resolveImpactMaterialProfile('celadon-crackle-holeless')).toBe(celadon);
    expect(matte.family).toBe('matte');
    expect(matte.mutedSpecular).toBe(true);
    expect(resolveImpactMaterialProfile('wood-lacquer')).toBe(matte);
    expect(resolveImpactMaterialProfile('wood-lacquer-holeless')).toBe(matte);
    expect(resolveImpactMaterialProfile('unknown-style')).toBe(facet);

    for (const p of [facet, jelly, pearl, celadon, matte]) {
      expect(Object.isFrozen(p)).toBe(true);
      expect(p.ringScale).toBeLessThanOrEqual(1.66);
      expect(p.chipSizeMin).toBeGreaterThanOrEqual(8);
      expect(p.chipSizeMax).toBeLessThanOrEqual(15);
    }
  });

  it('resolveImpactBatchPlan：单颗完整、过程豆减法无微尘、尾豆双环+5微尘+主星芒', () => {
    const single = resolveImpactBatchPlan(1, true, false);
    expect(single.emitChips).toBe(true);
    expect(single.finisherDoubleRing).toBe(false);

    const mid = resolveImpactBatchPlan(6, false, false);
    expect(mid.emitChips).toBe(false);
    expect(mid.ringDurMs).toBe(110);
    expect(mid.finisherDoubleRing).toBe(false);

    const midSkip = resolveImpactBatchPlan(6, false, true);
    expect(midSkip.emitNeighborEcho).toBe(false);

    const fin = resolveImpactBatchPlan(6, true, false);
    expect(fin.emitChips).toBe(true);
    expect(fin.chipTarget).toBe(5);
    expect(fin.finisherDoubleRing).toBe(true);
    expect(fin.finisherStar).toBe(true);
    expect(fin.ringScaleMul).toBeGreaterThan(single.ringScaleMul);
    expect(fin.ringDurMs).toBeGreaterThan(mid.ringDurMs);
  });
});

describe('WXG-T-1489 · Layer 1 入钉聚光（GPU 去白方块 vs 2D 兜底保兼容）', () => {
  it('gpuVfxActive=true 撤除 impactFlashA 白方块并绘制 55ms 收缩孔环/刀锋高光', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 't1489-l1' });
    const cells = h.game.snapshot.cells.map((c, idx) =>
      idx === 0 ? { ...c, state: 'filled' as const, colorIdx: 1, beadColorIdx: 1, void: false } : c,
    );
    const snap = {
      ...h.game.snapshot,
      cells,
      placeRow: 0,
      placeCol: 0,
      placeProgress: 0.23,
      beadStyle: 'facet-4',
      reduceMotion: false,
      waveProgress: 0,
      ironFused: false,
    };

    const bGpu = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    bGpu.begin();
    drawGrid(bGpu, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, undefined, true);
    const gpuCmds = bGpu.end().commands;
    // GPU 态：无实心圆角白方块，改为 stroke 收缩亮环
    const strokeRings = gpuCmds.filter(
      (c): c is CircleCommand => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith('rgba(255,'),
    );
    expect(strokeRings.length).toBeGreaterThanOrEqual(1);
    const flashRectsGpu = gpuCmds.filter(
      (c): c is RectCommand => c.kind === 'rect' && typeof c.fill === 'string' && c.fill.includes('255,255,255'),
    );
    expect(flashRectsGpu.length).toBe(0);

    // 无孔/釉面豆：左上 45° 刀锋窄高光
    const bGlaze = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    bGlaze.begin();
    drawGrid(bGlaze, { ...snap, beadStyle: 'pearl' }, DEFAULT_PALETTE, DEMO_BEAD_INKS, undefined, true);
    const glazePolys = bGlaze.end().commands.filter(
      (c): c is PolygonCommand => c.kind === 'polygon' && c.fill === withAlpha(BEAD_HIGHLIGHT_HEX, 0.72 * (1 - 0.23 / 0.46)),
    );
    expect(glazePolys.length).toBe(1);

    // > 0.46（>55ms）后不再绘制 Layer 1 反光
    const bLate = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    bLate.begin();
    drawGrid(bLate, { ...snap, placeProgress: 0.65 }, DEFAULT_PALETTE, DEMO_BEAD_INKS, undefined, true);
    const lateRings = bLate.end().commands.filter(
      (c): c is CircleCommand => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith('rgba(255,'),
    );
    expect(lateRings.length).toBe(0);
  });
});

describe('WXG-T-1489 · Shader 斜阳受光、Runner 红线与经典合图预算', () => {
  it('双环 Shader 含斜阳方向权重且守住既有契约', () => {
    const dissolve = readFileSync(RING_DISSOLVE_PATH, 'utf8');
    const lite = readFileSync(RING_LITE_PATH, 'utf8');
    for (const src of [dissolve, lite]) {
      expect(src).toContain('sunDot');
      expect(src).toContain('sunWeight');
      expect(src).toContain('frontR = mix(0.46, 0.94, progress)');
      expect(src).toContain('blendSrc: one');
      expect(src).toContain('blendDst: one_minus_src_alpha');
      expect(src).not.toContain('cc_spriteTexture');
    }
    expect(lite).not.toContain('texture(');
  });

  it('vfx-pool-runner.ts <= 320L、vfx-events.ts <= 500L、flight-end 静默、impact 停用独立 PS', () => {
    const runner = readFileSync(RUNNER_PATH, 'utf8');
    expect(runner.split(/\r?\n/).length).toBeLessThanOrEqual(320);
    expect(readFileSync(EVENTS_PATH, 'utf8').split(/\r?\n/).length).toBeLessThanOrEqual(500);
    expect(runner).toContain("if (ev.kind === 'flight-end') return false;");
    expect(runner).toContain("if (ev.kind === 'iron-finale' || ev.kind === 'impact') return false;");
    expect(runner).toContain('(mp.accentStar && bp.emitChips) || bp.finisherStar');
    expect(runner).not.toMatch(/Math\.random/);
    expect(runner).not.toMatch(/themeId\s*===\s*['"](?:window-sakura|classic)['"]/);
  });

  it('经典 512×256 合图 8 格 4px 全透明且整包 <= 48 KB', () => {
    const png = decodePngRgba(CLASSIC_ATLAS_PATH);
    expect(png.width).toBe(512);
    expect(png.height).toBe(256);
    for (let gy = 0; gy < 2; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        for (let ly = 0; ly < 128; ly++) {
          for (let lx = 0; lx < 128; lx++) {
            if (lx < 4 || lx >= 124 || ly < 4 || ly >= 124) {
              expect(png.rgba[((gy * 128 + ly) * 512 + (gx * 128 + lx)) * 4 + 3]).toBe(0);
            }
          }
        }
      }
    }
    const bytes = bundleSizeExclMeta(CLASSIC_DIR);
    expect(bytes).toBeLessThanOrEqual(48 * 1024);
    expect(bytes).toBeLessThanOrEqual(VFX_THEME_BUNDLE_BUDGET_BYTES.classic);
  });
});

describe('WXG-T-1489 · 吧嗒入槽微沉卡扣与防共振邻珠轻震', () => {
  it('impactDetentDy：硬质沉得更深、0.24..0.40 咬合停顿、软质更浅、边界与 D1 恒 0', () => {
    for (const p of [0, 1, -0.1, 1.2, Number.NaN]) {
      expect(impactDetentDy(p, 'facet-4', false)).toBe(0);
    }
    expect(impactDetentDy(0.30, 'facet-4', true)).toBe(0);
    const facetHoldA = impactDetentDy(0.28, 'facet-4', false);
    const facetHoldB = impactDetentDy(0.38, 'facet-4', false);
    expect(facetHoldA).toBeCloseTo(-1.4, 6);
    expect(facetHoldB).toBeCloseTo(facetHoldA, 6);
    expect(Math.abs(impactDetentDy(0.30, 'celadon-crackle', false))).toBeGreaterThan(
      Math.abs(impactDetentDy(0.30, 'jelly', false)),
    );
    expect(impactDetentDy(0.78, 'facet-4', false)).toBeGreaterThan(0);
    // 硬质珠真 Z 轴内缩（scaleX < 1 && scaleY < 1），软质胶冻保留横向 Q 弹（scaleX > 1 > scaleY）
    const out = { scaleX: 1, scaleY: 1, flashAlpha: 0 };
    for (const hard of ['facet-4', 'matte', 'celadon-crackle']) {
      impactSquashEnvelope(0.22, hard, false, out);
      expect(out.scaleX, `${hard} scaleX < 1`).toBeLessThan(1);
      expect(out.scaleY, `${hard} scaleY < 1`).toBeLessThan(1);
    }
    impactSquashEnvelope(0.22, 'jelly', false, out);
    expect(out.scaleX).toBeGreaterThan(1);
    expect(out.scaleY).toBeLessThan(1);
  });

  it('防共振邻珠轻震：单颗 tier=1、快速连点不抢槽、中批 4 颗零涟漪、大批 tier=2 可晋升', () => {
    const baseSnap = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 't1489-r1' }).game.snapshot;
    // 单颗（n=1）触发 tier=1 轻震；第 2 颗延迟 70ms 起飞（落座时第 1 波仍在 20..130ms 活跃窗）⇒ 不得抢槽
    const fx = new FeedbackFx({ playing: true });
    fx.pushTrayToBoard(0, 2, 2, 1, 0, 1);
    for (let i = 0; i < 7; i++) fx.stepPresentation(0.01, false);
    fx.pushTrayToBoard(1, 0, 0, 1, 0, 1);
    for (let i = 0; i < 12; i++) fx.stepPresentation(0.01, false); // t=190ms，第 1 波 elapsed≈35ms
    const s1 = { ...baseSnap };
    fx.writeSnapshot(s1);
    expect(s1.rippleElapsedMs).toBeGreaterThanOrEqual(0);
    expect(s1.rippleTier).toBe(1);
    expect(s1.rippleCenterRow).toBe(2);
    const prevElapsed = s1.rippleElapsedMs;

    for (let i = 0; i < 5; i++) fx.stepPresentation(0.01, false); // t=240ms，第 2 颗已触底但第 1 波仍活跃
    const s2 = { ...s1 };
    fx.writeSnapshot(s2);
    expect(s2.rippleCenterRow).toBe(2);
    expect(s2.rippleElapsedMs).toBeGreaterThan(prevElapsed);

    // 中批（4 颗）全程零涟漪（防连片果冻抖动）
    const fxMid = new FeedbackFx({ playing: true });
    for (let i = 0; i < 4; i++) fxMid.pushBoardToBoard(i, 0, i, 3, 1, i, 4);
    for (let i = 0; i < Math.ceil((FLIGHT_TRAY_TO_BOARD_MS + 120) / 16); i++) fxMid.stepPresentation(0.016, false);
    const sMid = { ...baseSnap };
    fxMid.writeSnapshot(sMid);
    expect(sMid.rippleElapsedMs).toBe(-1);
    expect(sMid.rippleTier).toBe(0);

    // 大批（>= IMPACT_TIER_BIG_MIN）尾豆可武装 tier=2（9 颗 bezier 错峰 ~190ms + 飞行 160ms ≈ 350ms）
    const fxBig = new FeedbackFx({ playing: true });
    for (let i = 0; i < IMPACT_TIER_BIG_MIN; i++) fxBig.pushBoardToBoard(i, 0, i, 3, 1, i, IMPACT_TIER_BIG_MIN);
    for (let i = 0; i < Math.ceil(390 / 16); i++) fxBig.stepPresentation(0.016, false);
    const sBig = { ...baseSnap };
    fxBig.writeSnapshot(sBig);
    expect(sBig.rippleElapsedMs).toBeGreaterThanOrEqual(0);
    expect(sBig.rippleTier).toBe(2);

    // 轻震曲线参数验证
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_SINGLE_DELAY_MS, false, 1)).toBe(1);
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_SINGLE_DELAY_MS + NEIGHBOR_RIPPLE_SINGLE_MS / 2, false, 1)).toBeCloseTo(
      NEIGHBOR_RIPPLE_SINGLE_SCALE_PEAK,
      6,
    );
    expect(neighborRippleScale(NEIGHBOR_RIPPLE_SINGLE_DELAY_MS + NEIGHBOR_RIPPLE_SINGLE_MS, false, 1)).toBe(1);
  });

  it('4 向正交邻珠与正确槽：对角线不震，错位落座零微沉', () => {
    setBeadTintRuntime({
      getMaskId: (kind) => (kind === 'bead' ? 'mock-bead-mask' : undefined),
      allowTint: () => true,
    });
    try {
      const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 't1489-4way' });
      const cells = h.game.snapshot.cells.map((c) => ({ ...c, state: 'filled' as const, colorIdx: 1, beadColorIdx: 1, void: false }));
      const snap = {
        ...h.game.snapshot,
        cells,
        rippleCenterRow: 2,
        rippleCenterCol: 2,
        rippleElapsedMs: NEIGHBOR_RIPPLE_SINGLE_DELAY_MS + NEIGHBOR_RIPPLE_SINGLE_MS / 2,
        rippleTier: 1,
      };
      const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
      b.begin();
      drawGrid(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, undefined, true);
      const blits = b.end().commands.filter((c) => c.kind === 'blit' && c.textureId === 'mock-bead-mask') as Array<{
        x: number; y: number; w: number; h: number;
      }>;
      const widened = blits.filter((bl) => bl.w > snap.gridCell + 0.01);
      // 中心 (2,2) 4 向正交邻珠最多 4 颗（不含对角线）
      expect(widened.length).toBe(4);
    } finally {
      setBeadTintRuntime(undefined);
    }
  });
});
