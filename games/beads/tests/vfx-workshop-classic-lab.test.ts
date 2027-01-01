import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CLASSIC_MANIFEST,
  validateVfxThemeManifest,
  VFX_ATLAS_8_HEIGHT_PX,
  VFX_ATLAS_8_SLOTS,
  VFX_ATLAS_8_WIDTH_PX,
  VFX_ATLAS_SIZE_PX,
  VFX_THEME_BUNDLE_BUDGET_BYTES,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const CLASSIC_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-classic');
const COMMON_EFFECTS_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-common/effects');
const VFX_SCRIPTS_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx');

const TARGET_BUNDLE_BUDGET_BYTES = 48 * 1024;
const CAT_PAW_MAX_BYTES = 2560;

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

function measureDirBytesExcludingMeta(dir: string): number {
  let sum = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) sum += measureDirBytesExcludingMeta(full);
    else if (!entry.name.endsWith('.meta')) sum += statSync(full).size;
  }
  return sum;
}

describe('WXG-T-1460 午后工坊 VfxLab 黄金样板契约与静态红线门禁', () => {
  it('D1: 8 格合图、4 格兼容合图、猫爪微章 PNG 头尺寸与包体预算达标', () => {
    const h512 = readPngHeader(resolve(CLASSIC_DIR, 'atlas_classic_512x256.png'));
    expect(h512.width).toBe(VFX_ATLAS_8_WIDTH_PX);
    expect(h512.height).toBe(VFX_ATLAS_8_HEIGHT_PX);

    const h256 = readPngHeader(resolve(CLASSIC_DIR, 'atlas_256.png'));
    expect(h256.width).toBe(VFX_ATLAS_SIZE_PX);
    expect(h256.height).toBe(VFX_ATLAS_SIZE_PX);
    expect(h256.bitDepth).toBe(8);
    expect(h256.colorType).toBe(6);

    const pawPath = resolve(CLASSIC_DIR, 'cat_paw_64.png');
    const hPaw = readPngHeader(pawPath);
    expect(hPaw.width).toBe(64);
    expect(hPaw.height).toBe(64);
    expect(statSync(pawPath).size).toBeLessThanOrEqual(CAT_PAW_MAX_BYTES);

    const totalBytes = measureDirBytesExcludingMeta(CLASSIC_DIR);
    expect(totalBytes).toBeLessThanOrEqual(TARGET_BUNDLE_BUDGET_BYTES);
    expect(totalBytes).toBeLessThanOrEqual(VFX_THEME_BUNDLE_BUDGET_BYTES.classic);
    expect(totalBytes).toBeLessThan(VFX_THEME_BUNDLE_BUDGET_BYTES.hardCap);
  });

  it('vfx-classic/theme-manifest.json 完整声明 8 格与猫爪路径及浅底深金配色', () => {
    const raw = JSON.parse(readFileSync(resolve(CLASSIC_DIR, 'theme-manifest.json'), 'utf8'));
    const check = validateVfxThemeManifest(raw);
    expect(check.ok).toBe(true);
    expect(raw.atlas8Path).toBe(DEFAULT_CLASSIC_MANIFEST.atlas8Path);
    expect(raw.catPawPath).toBe(DEFAULT_CLASSIC_MANIFEST.catPawPath);
    expect(raw.ringProfile.tintHex).toBe('#D99438');
    expect(raw.rimProfile.tintHex).toBe('#D98E34');
    expect(Object.keys(VFX_ATLAS_8_SLOTS)).toHaveLength(8);
  });

  it('5 个公共 Shader 均切换预乘混合（one / one_minus_src_alpha）并含釉面扫光', () => {
    const effects = [
      'vfx-particle-add.effect',
      'vfx-ring-dissolve.effect',
      'vfx-ring-lite.effect',
      'vfx-rim-flow.effect',
      'vfx-glaze-sheen.effect',
    ];
    for (const file of effects) {
      const src = readFileSync(resolve(COMMON_EFFECTS_DIR, file), 'utf8');
      expect(src, `${file} missing premul blendSrc`).toContain('blendSrc: one');
      expect(src, `${file} missing premul blendDst`).toContain('blendDst: one_minus_src_alpha');
      expect(src, `${file} must not reference cc_spriteTexture`).not.toContain('cc_spriteTexture');
    }
  });

  it('运行时 VFX 脚本满足 L4（零 Math.random）、零 .js 相对后缀与零扩散环暴力缩放红线', () => {
    const files = [
      'vfx-theme-loader.ts',
      'vfx-pool-runner.ts',
      'powerup-gpu-fx.ts',
      'vfx-director.ts',
      'vfx-lab-controller.ts',
    ];
    for (const f of files) {
      const src = readFileSync(resolve(VFX_SCRIPTS_DIR, f), 'utf8');
      expect(src, `${f} contains Math.random`).not.toMatch(/\bMath\.random\s*\(/);
      expect(src, `${f} has .js relative import`).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
    }

    const runnerSrc = readFileSync(resolve(VFX_SCRIPTS_DIR, 'vfx-pool-runner.ts'), 'utf8');
    expect(runnerSrc).toContain('VFX_RIBBON_POOL_CAP = 40');
    expect(runnerSrc).toContain('catPaw');
    expect(runnerSrc).toContain('foilRibbon');
    expect(runnerSrc).not.toMatch(/isOverlay\s*\?\s*9\.0/);

    const powerupSrc = readFileSync(resolve(VFX_SCRIPTS_DIR, 'powerup-gpu-fx.ts'), 'utf8');
    expect(powerupSrc).toContain("'ringFrost'");
    expect(powerupSrc).toContain("'rimFrost'");
    expect(powerupSrc).toContain("'softGlow'");
    expect(powerupSrc).toContain('spawnRibbonArc');
    expect(powerupSrc).not.toContain('1.4, 9.6');

    const directorSrc = readFileSync(resolve(VFX_SCRIPTS_DIR, 'vfx-director.ts'), 'utf8');
    expect(directorSrc).toContain('setLegacyAdditiveMode');
    expect(directorSrc).toContain('setCatPawEasterEggEnabled');
    expect(directorSrc).toContain('setBeadStyle');

    const labSrc = readFileSync(resolve(VFX_SCRIPTS_DIR, 'vfx-lab-controller.ts'), 'utf8');
    expect(labSrc).toContain('r: 241, g: 232, b: 216');
    expect(labSrc).toContain('SCRIPT_A_DAILY');
    expect(labSrc).toContain('SCRIPT_B_POWERUPS');
    expect(labSrc).toContain('SCRIPT_C_FINALE');
    expect(labSrc).toContain('setLegacyAdditiveMode');
    expect(labSrc).toContain('setCatPawEasterEggEnabled');
  });
});
