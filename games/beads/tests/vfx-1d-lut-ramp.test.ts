import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CLASSIC_MANIFEST,
  DEFAULT_SAKURA_MANIFEST,
  VFX_LUT_HEIGHT_PX,
  VFX_LUT_WIDTH_PX,
  validateVfxThemeManifest,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const CLASSIC_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-classic');
const SAKURA_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-sakura');
const COMMON_EFFECTS_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-common/effects');
const VFX_LOADER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts');

function readPngHeader(filePath: string): { width: number; height: number; bitDepth: number; colorType: number } {
  const buf = readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

describe('WXG-T-1462 1D LUT 渐变色带契约与静态门禁', () => {
  it('双主题 lut_ramp_64x4.png 满足 64×4 8-bit RGBA、超小体积且字节内容区分主题', () => {
    const cPath = resolve(CLASSIC_DIR, 'lut_ramp_64x4.png');
    const sPath = resolve(SAKURA_DIR, 'lut_ramp_64x4.png');

    for (const p of [cPath, sPath]) {
      const h = readPngHeader(p);
      expect(h.width).toBe(VFX_LUT_WIDTH_PX);
      expect(h.height).toBe(VFX_LUT_HEIGHT_PX);
      expect(h.bitDepth).toBe(8);
      expect(h.colorType).toBe(6);
      expect(statSync(p).size).toBeLessThanOrEqual(1536);
    }

    const cBuf = readFileSync(cPath);
    const sBuf = readFileSync(sPath);
    expect(cBuf.equals(sBuf)).toBe(false);
  });

  it('双主题清单与 theme-manifest.json 均完整声明 lutRampPath', () => {
    expect(DEFAULT_CLASSIC_MANIFEST.lutRampPath).toBe('lut_ramp_64x4');
    expect(DEFAULT_SAKURA_MANIFEST.lutRampPath).toBe('lut_ramp_64x4');

    for (const dir of [CLASSIC_DIR, SAKURA_DIR]) {
      const raw = JSON.parse(readFileSync(resolve(dir, 'theme-manifest.json'), 'utf8'));
      const check = validateVfxThemeManifest(raw);
      expect(check.ok).toBe(true);
      expect(raw.lutRampPath).toBe('lut_ramp_64x4');
    }
  });

  it('vfx-ring-dissolve 与 vfx-rim-flow 均接入 lutTexture/lutParams 且保持预乘混合与加载器行数守线', () => {
    for (const effFile of ['vfx-ring-dissolve.effect', 'vfx-rim-flow.effect']) {
      const src = readFileSync(resolve(COMMON_EFFECTS_DIR, effFile), 'utf8');
      expect(src).toContain('lutTexture');
      expect(src).toContain('lutParams');
      expect(src).toContain('blendSrc: one');
      expect(src).toContain('blendDst: one_minus_src_alpha');
      expect(src).not.toContain('cc_spriteTexture');
    }

    const loaderSrc = readFileSync(VFX_LOADER_PATH, 'utf8');
    expect(loaderSrc).toContain('lutRampPath');
    expect(loaderSrc).toContain('_applyLutToMaterials');
    expect(loaderSrc).toContain("setProperty('lutTexture'");
    expect(loaderSrc).toContain("setProperty('lutParams'");
    expect(loaderSrc.split(/\r?\n/).length).toBeLessThanOrEqual(280);
  });
});
