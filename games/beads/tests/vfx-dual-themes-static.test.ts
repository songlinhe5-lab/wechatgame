import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  validateVfxThemeManifest,
  VFX_ATLAS_SIZE_PX,
  VFX_PARTICLE_PRESET_KEYS,
  VFX_THEME_BUNDLE_BUDGET_BYTES,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const BUNDLES_ROOT = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles');
const GEN_SCRIPT = resolve(REPO_ROOT, 'tools/scripts/gen-vfx-theme-assets.mjs');

const REQUIRED_PLIST_KEYS = [
  'maxParticles',
  'duration',
  'emissionRate',
  'particleLifespan',
  'startParticleSize',
  'finishParticleSize',
  'startColorRed',
  'startColorGreen',
  'startColorBlue',
  'startColorAlpha',
  'finishColorRed',
  'finishColorGreen',
  'finishColorBlue',
  'finishColorAlpha',
  'emitterType',
] as const;

function measureBundleBytes(dir: string): number {
  let sum = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      sum += measureBundleBytes(full);
    } else if (!entry.name.endsWith('.meta')) {
      sum += statSync(full).size;
    }
  }
  return sum;
}

function assertValidRgba256Png(filePath: string): void {
  const buf = readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  expect(buf.readUInt32BE(16)).toBe(VFX_ATLAS_SIZE_PX);
  expect(buf.readUInt32BE(20)).toBe(VFX_ATLAS_SIZE_PX);
  expect(buf[24]).toBe(8); // 8-bit
  expect(buf[25]).toBe(6); // RGBA8888
}

describe('M2-1 / M2-2 双主题 GPU 光效分包静态门禁（WXG-T-1457）', () => {
  it('确定性资产生成脚本零 Math.random() 调用', () => {
    const src = readFileSync(GEN_SCRIPT, 'utf8');
    expect(src).not.toMatch(/\bMath\.random\s*\(/);
  });

  it('vfx-classic 与 vfx-sakura 分包清单、256×256 合图、6 份 .plist 与包体预算全绿', () => {
    const themes = [
      {
        bundle: 'vfx-classic',
        themeId: 'classic',
        finaleTemplate: 'burst-confetti',
        budgetBytes: VFX_THEME_BUNDLE_BUDGET_BYTES.classic,
      },
      {
        bundle: 'vfx-sakura',
        themeId: 'window-sakura',
        finaleTemplate: 'ambient-rain',
        budgetBytes: VFX_THEME_BUNDLE_BUDGET_BYTES['window-sakura'],
      },
    ] as const;

    for (const t of themes) {
      const dir = resolve(BUNDLES_ROOT, t.bundle);
      const manifestRaw = JSON.parse(readFileSync(resolve(dir, 'theme-manifest.json'), 'utf8'));
      const res = validateVfxThemeManifest(manifestRaw);
      expect(res.ok, `${t.bundle} manifest invalid`).toBe(true);
      if (res.ok) {
        expect(res.value.themeId).toBe(t.themeId);
        expect(res.value.bundleName).toBe(t.bundle);
        expect(res.value.finaleTemplate).toBe(t.finaleTemplate);
      }

      assertValidRgba256Png(resolve(dir, 'atlas_256.png'));

      for (const key of VFX_PARTICLE_PRESET_KEYS) {
        const plistXml = readFileSync(resolve(dir, `particles/${key}.plist`), 'utf8');
        expect(plistXml).toContain('<plist version="1.0">');
        expect(plistXml).not.toContain('textureImageData');
        for (const k of REQUIRED_PLIST_KEYS) {
          expect(plistXml, `${t.bundle}/${key}.plist missing ${k}`).toContain(`<key>${k}</key>`);
        }
      }

      const bytes = measureBundleBytes(dir);
      expect(bytes, `${t.bundle} size ${bytes} B exceeds budget ${t.budgetBytes} B`).toBeLessThanOrEqual(t.budgetBytes);
      expect(bytes).toBeLessThanOrEqual(VFX_THEME_BUNDLE_BUDGET_BYTES.hardCap);
    }
  });
});
