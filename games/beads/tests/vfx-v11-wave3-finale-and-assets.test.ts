/**
 * `[WXG-T-1471]` 光效 v1.1 重做 Wave 3（方案 B + 爽感仪式感）专项单测，覆盖 spec.md §6 S1–S5。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { RenderModelBuilder } from '@wxgame/framework';
import { describe, expect, it } from 'vitest';
import { DESIGN_W, liveDesignHeight } from '../src/config/tuning/layout.js';
import { VFX_THEME_BUNDLE_BUDGET_BYTES } from '../src/config/vfx-theme-manifest.js';
import { drawComboVfx } from '../src/view/play-page/draw-combo-vfx.js';
import type { GridFrameCtx } from '../src/view/play-page/draw-grid/base-helpers.js';
import { drawGridOverlaysFinale } from '../src/view/play-page/draw-grid/overlays-finale.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { DEFAULT_VFX_THEME } from '../src/config/vfx-themes.js';
import {
  createVfxLifecycleState,
  evaluateVfxLifecycle,
  VFX_LC_CAMERA_FADE,
} from '../src/view/vfx-event-coords.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const COMMON_EFFECTS = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-common/effects');
const CLASSIC_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-classic');
const SAKURA_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-sakura');
const RUNNER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');
const LAB_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts');

const PLIST_NAMES = [
  'color-wave.plist',
  'combo-burst.plist',
  'flight-trail.plist',
  'impact.plist',
  'iron-steam.plist',
  'victory-finale.plist',
] as const;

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

function plistReal(xml: string, key: string): number {
  const m = xml.match(new RegExp(`<key>${key}</key>\\s*<real>([^<]+)</real>`));
  expect(m, `missing key ${key}`).toBeTruthy();
  return Number(m![1]);
}

function makeTestSnap(overrides?: Partial<BeadsSnapshot>): BeadsSnapshot {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel()],
    saveKey: 'wxgame.beads.test.v11-wave3',
  });
  return { ...h.game.snapshot, ...overrides };
}

describe('WXG-T-1471 S1 · 公共 Shader 质感升级（去双白激光 + 软化有机环）', () => {
  it('vfx-glaze-sheen.effect 去掉 razor/subRidge 双白激光并具备椭圆柔边与单道宽柔热浪，且无变量重复声明', () => {
    const src = readFileSync(resolve(COMMON_EFFECTS, 'vfx-glaze-sheen.effect'), 'utf8');
    expect(src).not.toMatch(/\brazor\b/);
    expect(src).not.toMatch(/\bsubRidge\b/);
    expect(src).not.toContain('cc_spriteTexture');
    expect(src).toContain('blendSrc: one');
    expect(src).toContain('blendDst: one_minus_src_alpha');
    expect(src).toContain('exp(-pow(d / (bandW * 0.58), 2.0))');
    expect(src).toContain('smoothstep(0.72, 1.06');
    expect(src.match(/\bfloat\s+rgbGain\b/g)?.length).toBe(1);
    expect(src.match(/\bvec3\s+normVertexRgb\b/g)?.length).toBe(1);
  });

  it('drawComboVfx 在 gpuVfxActive=true 下退让 2D comboVfx/comboPulse 重复星星与圆环', () => {
    const snap = makeTestSnap({
      comboVfxKind: 'burst',
      comboVfxProgress: 0.4,
      comboVfxRow: 0,
      comboVfxCol: 0,
      comboPulseProgress: 0.4,
      comboPulseRow: 0,
      comboPulseCol: 0,
      comboPulseTier: 3,
      reduceMotion: false,
    });
    const b2d = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
    b2d.begin();
    drawComboVfx(b2d, snap, DEFAULT_VFX_THEME, false);
    const cmds2d = b2d.end().commands;

    const bGpu = new RenderModelBuilder(DESIGN_W, liveDesignHeight());
    bGpu.begin();
    drawComboVfx(bGpu, snap, DEFAULT_VFX_THEME, true);
    const cmdsGpu = bGpu.end().commands;

    expect(cmds2d.length).toBeGreaterThan(0);
    expect(cmdsGpu.length).toBeLessThan(cmds2d.length);
  });

  it('vfx-ring-dissolve.effect 加宽 ringWidth>=0.18、保留 lutTexture/lutParams 与预乘混合', () => {
    const src = readFileSync(resolve(COMMON_EFFECTS, 'vfx-ring-dissolve.effect'), 'utf8');
    expect(src).toContain('blendSrc: one');
    expect(src).toContain('blendDst: one_minus_src_alpha');
    expect(src).toContain('lutTexture');
    expect(src).toContain('lutParams');
    const m = src.match(/ringParams:\s*\{\s*value:\s*\[[^\],]+,\s*([0-9.]+)/);
    expect(m).toBeTruthy();
    expect(Number(m![1])).toBeGreaterThanOrEqual(0.18);
    expect(src).toContain('0.11 * dissolveStrength');
  });
});

describe('WXG-T-1471 S2 · 双主题合图、LUT 与 12 份 .plist 预乘与预算', () => {
  for (const [label, dir, atlasName, budget] of [
    ['classic', CLASSIC_DIR, 'atlas_classic_512x256.png', VFX_THEME_BUNDLE_BUDGET_BYTES.classic],
    ['window-sakura', SAKURA_DIR, 'atlas_sakura_512x256.png', VFX_THEME_BUNDLE_BUDGET_BYTES['window-sakura']],
  ] as const) {
    it(`${label} 全部 8 格四周 4px 全透明、softGlow 平滑单调、steamPuff 对比度清晰且包体达标`, () => {
      const png = decodePngRgba(resolve(dir, atlasName));
      expect(png.width).toBe(512);
      expect(png.height).toBe(256);

      // 全部 8 格四周 4px 全透明安全边
      for (let gy = 0; gy < 2; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const x0 = gx * 128;
          const y0 = gy * 128;
          for (let ly = 0; ly < 128; ly++) {
            for (let lx = 0; lx < 128; lx++) {
              if (lx < 4 || lx >= 124 || ly < 4 || ly >= 124) {
                const a = png.rgba[((y0 + ly) * png.width + (x0 + lx)) * 4 + 3]!;
                expect(a, `${label} cell (${gx},${gy}) border (${lx},${ly}) alpha=${a}`).toBe(0);
              }
            }
          }
        }
      }

      // softGlow (0,0) 中心向边缘径向衰减，无明显反转同心环
      const centerA = png.rgba[(64 * png.width + 64) * 4 + 3]!;
      const midA = png.rgba[(64 * png.width + 92) * 4 + 3]!;
      const outerA = png.rgba[(64 * png.width + 116) * 4 + 3]!;
      expect(centerA).toBeGreaterThan(midA);
      expect(midA).toBeGreaterThanOrEqual(outerA);

      // steamPuff (0,128) 有效像素充足（>= 25% 面积 alpha >= 64）
      let steamSolid = 0;
      for (let ly = 0; ly < 128; ly++) {
        for (let lx = 0; lx < 128; lx++) {
          if (png.rgba[((128 + ly) * png.width + lx) * 4 + 3]! >= 64) steamSolid++;
        }
      }
      expect(steamSolid / (128 * 128)).toBeGreaterThanOrEqual(0.25);

      // LUT <= 1536B 且整包 <= 预算
      const lutSize = statSync(resolve(dir, 'lut_ramp_64x4.png')).size;
      expect(lutSize).toBeLessThanOrEqual(1536);
      const totalBytes = bundleSizeExclMeta(dir);
      expect(totalBytes, `${label}=${totalBytes}B > ${budget}B`).toBeLessThanOrEqual(budget);
    });

    it(`${label} 全部 6 份 .plist 统一预乘 1/771，iron-steam 膨大上升`, () => {
      for (const name of PLIST_NAMES) {
        const xml = readFileSync(resolve(dir, 'particles', name), 'utf8');
        expect(plistReal(xml, 'blendFuncSource'), `${label}/${name} src`).toBe(1);
        expect(plistReal(xml, 'blendFuncDestination'), `${label}/${name} dst`).toBe(771);
      }
      const steamXml = readFileSync(resolve(dir, 'particles/iron-steam.plist'), 'utf8');
      expect(plistReal(steamXml, 'finishParticleSize')).toBeGreaterThan(plistReal(steamXml, 'startParticleSize'));
      expect(plistReal(steamXml, 'gravityy')).toBeGreaterThan(0);
    });
  }
});

describe('WXG-T-1471 S3 · GPU 编排（零煎蛋零劈弹窗 + 烫豆 3 拍 + 相机淡出豁免）', () => {
  it('vfx-pool-runner.ts <= 320L，过关删除巨型 softGlow 与压弹窗 sheen/rim，烫豆 3 拍与单色齐备完整', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    expect(src.split(/\r?\n/).length).toBeLessThanOrEqual(320);
    expect(src).not.toContain('designW * 0.85');
    expect(src).not.toContain('designH * 0.345');
    expect(src).toContain('Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul');
    expect(src).toContain('cDiam = Math.round(cell * (1.85 + tCap * 0.25))');
    expect(src).toContain('for (let i = 0; i < 6; i++)');
    expect(src).toContain('IRON_POPPER_PAL');
    expect(src).toContain('const compact = ev.tier === 1, waves = compact ? 1 : 2, pieces = compact ? 12 : 36, stars = compact ? 4 : 16, dust = compact ? 4 : 14;');
    expect(src).toContain('Math.round(designW * 0.34), py = Math.round(designH * 0.16)');
    // 过关烫豆去雾蒙版与矩形溢光，拍 4 走预乘 Sprite 池双侧高定礼花炮（避免 Cocos 动态合图与 PS 丢图）；WXG-T-1489 impact 同步停用独立 PS
    expect(src).toContain('if (stg === 1 || stg === 3 || reduceMotion) return false;');
    expect(src).toContain("if (ev.kind === 'iron-finale' || ev.kind === 'impact') return false;");
  });

  it('evaluateVfxLifecycle 在 waveProgress > 0 期间豁免 VFX_LC_CAMERA_FADE', () => {
    const state = createVfxLifecycleState();
    const s1 = makeTestSnap({ waveProgress: 0.4, camZoom: 1.0, gridLeft: 100, gridTop: 900 });
    evaluateVfxLifecycle(state, s1, true, false, false, true);

    const s2 = makeTestSnap({ waveProgress: 0.65, camZoom: 1.25, gridLeft: 60, gridTop: 940 });
    const flagsDuringIron = evaluateVfxLifecycle(state, s2, true, false, false, true);
    expect(flagsDuringIron & VFX_LC_CAMERA_FADE).toBe(0);

    const s3 = makeTestSnap({ waveProgress: 0, camZoom: 1.0, gridLeft: 100, gridTop: 900 });
    const flagsNormal = evaluateVfxLifecycle(state, s3, true, false, false, true);
    expect(flagsNormal & VFX_LC_CAMERA_FADE).toBe(VFX_LC_CAMERA_FADE);
  });
});

describe('WXG-T-1471 S4 · 2D 烫豆 GPU 退让与连击跳分 22px 投影', () => {
  it('Stage 2 在 gpuVfxActive=true 时跳过 2D ironBandQuad 褐色斜条，false 时保留', () => {
    const snap = makeTestSnap({ reduceMotion: false, debugOutlines: false, impactCount: 0 });
    const ctx = {
      boardX0: 100,
      boardY0: 300,
      boardW: 500,
      boardH: 500,
      boardCx: 350,
      boardCy: 550,
      boardScale: 1,
      ironState: {
        active: true,
        stage: 2 as const,
        paperAlpha: 0.32,
        paperDropProgress: 1,
        sweepProgress: 0.5,
        peelProgress: 0,
        sparkleProgress: 0,
      },
      impactRingGold: false,
    } as unknown as GridFrameCtx;

    const bGpu = new RenderModelBuilder(750, 1334);
    bGpu.begin('#F1E8D8');
    drawGridOverlaysFinale(bGpu, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, DEFAULT_VFX_THEME, ctx, true);
    const polyGpu = bGpu.end().commands.filter((c) => c.kind === 'polygon').length;

    const b2d = new RenderModelBuilder(750, 1334);
    b2d.begin('#F1E8D8');
    drawGridOverlaysFinale(b2d, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, DEFAULT_VFX_THEME, ctx, false);
    const poly2d = b2d.end().commands.filter((c) => c.kind === 'polygon').length;

    expect(polyGpu).toBe(0);
    expect(poly2d).toBeGreaterThanOrEqual(3);
  });

  it('drawComboVfx 对 points > 0 发射 2 条 +4250（1px 深影 + 22px 主体）', () => {
    const snap = makeTestSnap({
      comboToastCount: 1,
      comboToastStreaks: [6],
      comboToastTiers: [3],
      comboToastProgress: [0.35],
      comboToastRows: [2],
      comboToastCols: [2],
      comboToastPoints: [4250],
      comboPulseProgress: 0,
    });
    const b = new RenderModelBuilder(750, 1334);
    b.begin('#F1E8D8');
    drawComboVfx(b, snap, DEFAULT_VFX_THEME);
    const ptsCmds = b.end().commands.filter((c) => c.kind === 'text' && c.text === '+4250');
    expect(ptsCmds.length).toBe(2);
    expect((ptsCmds[0] as { y: number }).y).toBeCloseTo((ptsCmds[1] as { y: number }).y - 1, 2);
  });
});

describe('WXG-T-1471 S5 · VfxLab 3×3×3 矩阵接线与规范卫生', () => {
  it('vfx-lab-controller.ts 包含 3 极端豆色循环与 20 颗满批/烫豆过关剧本', () => {
    const src = readFileSync(LAB_PATH, 'utf8');
    expect(src).toContain('EXTREME_BEAD_COLORS');
    expect(src).toContain('#1C1C22');
    expect(src).toContain('#FBFBF8');
    expect(src).toContain('#D9483B');
    expect(src).toContain('SCRIPT_B_BATCH20');
    expect(src).toContain('beadCount: 20');
    expect(src).not.toContain('Math.random');
    expect(src).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
  });
});
