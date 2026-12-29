import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CLASSIC_MANIFEST,
  DEFAULT_SAKURA_MANIFEST,
  getDefaultVfxThemeManifest,
  resolveActiveVfxThemeId,
  resolveVfxThemePalette,
  validateVfxThemeManifest,
  VFX_ATLAS_QUADRANTS,
  VFX_ATLAS_SIZE_PX,
  VFX_PARTICLE_POOL_CAPS,
  VFX_THEME_BUNDLE_BUDGET_BYTES,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const VFX_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx');
const COMMON_EFFECTS_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-common/effects');

function readText(absPath: string): string {
  return readFileSync(absPath, 'utf8');
}

describe('VfxThemeManifest 契约与旧主题无损回退（M2-0 Scenario 1）', () => {
  it('内置默认清单 classic 与 window-sakura 全部通过校验且满足预算常量', () => {
    const c = validateVfxThemeManifest(DEFAULT_CLASSIC_MANIFEST);
    const s = validateVfxThemeManifest(DEFAULT_SAKURA_MANIFEST);
    expect(c.ok).toBe(true);
    expect(s.ok).toBe(true);
    expect(getDefaultVfxThemeManifest('classic').finaleTemplate).toBe('burst-confetti');
    expect(getDefaultVfxThemeManifest('window-sakura').finaleTemplate).toBe('ambient-rain');
    expect(VFX_ATLAS_SIZE_PX).toBe(256);
    expect(VFX_THEME_BUNDLE_BUDGET_BYTES.classic).toBeLessThanOrEqual(VFX_THEME_BUNDLE_BUDGET_BYTES.hardCap);
    expect(VFX_THEME_BUNDLE_BUDGET_BYTES['window-sakura']).toBeLessThanOrEqual(VFX_THEME_BUNDLE_BUDGET_BYTES.hardCap);
    expect(VFX_PARTICLE_POOL_CAPS).toEqual({ burst: 6, trail: 2, finale: 1 });
  });

  it('2×2 合图四象限互不重叠且完全覆盖 256×256', () => {
    const rects = Object.values(VFX_ATLAS_QUADRANTS);
    expect(rects).toHaveLength(4);
    let area = 0;
    for (const r of rects) {
      expect(r.w).toBe(128);
      expect(r.h).toBe(128);
      expect(r.x + r.w).toBeLessThanOrEqual(VFX_ATLAS_SIZE_PX);
      expect(r.y + r.h).toBeLessThanOrEqual(VFX_ATLAS_SIZE_PX);
      area += r.w * r.h;
    }
    expect(area).toBe(VFX_ATLAS_SIZE_PX * VFX_ATLAS_SIZE_PX);
  });

  it('非法清单能检出缺键、非法 finaleTemplate 与超限 maxParticlesT3', () => {
    const bad1 = validateVfxThemeManifest(null);
    expect(bad1.ok).toBe(false);

    const bad2 = validateVfxThemeManifest({
      ...DEFAULT_CLASSIC_MANIFEST,
      finaleTemplate: 'custom-code',
      presets: {
        ...DEFAULT_CLASSIC_MANIFEST.presets,
        impact: { plistPath: 'particles/impact', quadrant: 'primarySprite', maxParticlesT3: 999 },
      },
    });
    expect(bad2.ok).toBe(false);
    if (!bad2.ok) {
      expect(bad2.errors.some((e) => e.includes('finaleTemplate'))).toBe(true);
      expect(bad2.errors.some((e) => e.includes('presets.impact.maxParticlesT3'))).toBe(true);
    }
  });

  it('旧版 3 套主题 ID（starlight / celadon / neon）与未知值均安全回退为 classic', () => {
    expect(resolveActiveVfxThemeId('window-sakura')).toBe('window-sakura');
    expect(resolveActiveVfxThemeId('classic')).toBe('classic');
    expect(resolveActiveVfxThemeId('starlight')).toBe('classic');
    expect(resolveActiveVfxThemeId('celadon')).toBe('classic');
    expect(resolveActiveVfxThemeId('neon')).toBe('classic');
    expect(resolveActiveVfxThemeId('')).toBe('classic');
    expect(resolveActiveVfxThemeId(undefined)).toBe('classic');
    expect(resolveActiveVfxThemeId(null)).toBe('classic');
  });
});

describe('多环并发零覆写与 1 DrawCall 门禁（M2-0 Scenario 2）', () => {
  it('vfx-ring-dissolve 与 vfx-ring-lite 均支持顶点色 progress 解码且守住 Shader 红线', () => {
    const dissolve = readText(resolve(COMMON_EFFECTS_DIR, 'vfx-ring-dissolve.effect'));
    const lite = readText(resolve(COMMON_EFFECTS_DIR, 'vfx-ring-lite.effect'));

    for (const src of [dissolve, lite]) {
      expect(src).not.toContain('cc_spriteTexture');
      expect(src).toContain('useVertexProgress');
      expect(src).toContain('1.0 - v_color.a');
    }
    expect(lite).not.toContain('texture(');
  });

  it('vfx-pool-runner 热路径不再逐槽调用 mat.setProperty("ringParams")', () => {
    const runner = readText(resolve(VFX_DIR, 'vfx-pool-runner.ts'));
    expect(runner).not.toMatch(/setProperty\s*\(\s*['"]ringParams['"]/);
  });
});

describe('三模块拆分、ParticleSystem2D 池与工程红线（M2-0 Scenario 3）', () => {
  const files: readonly { name: string; maxLines: number }[] = [
    { name: 'vfx-director.ts', maxLines: 260 },
    { name: 'vfx-theme-loader.ts', maxLines: 280 },
    { name: 'vfx-pool-runner.ts', maxLines: 320 },
  ];

  it('三模块行数严格在上限内且符合 Cocos 壳层规范（无 .js 导入后缀、无裸 wx/tt、无 Math.random）', () => {
    for (const f of files) {
      const src = readText(resolve(VFX_DIR, f.name));
      const lines = src.split(/\r?\n/).length;
      expect(lines, `${f.name} has ${lines} lines`).toBeLessThanOrEqual(f.maxLines);
      expect(src, `${f.name} must not use Math.random`).not.toContain('Math.random');
      expect(src, `${f.name} must not use bare wx.`).not.toMatch(/\bwx\./);
      expect(src, `${f.name} must not use bare tt.`).not.toMatch(/\btt\./);
      expect(src, `${f.name} must not have .js relative imports`).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
    }
  });

  it('vfx-pool-runner 含 ParticleSystem2D 池与 3 套 finaleTemplate 编排器，vfx-theme-loader 含 2×2 象限切片', () => {
    const runner = readText(resolve(VFX_DIR, 'vfx-pool-runner.ts'));
    const loader = readText(resolve(VFX_DIR, 'vfx-theme-loader.ts'));
    expect(runner).toContain('ParticleSystem2D');
    expect(runner).toContain('ambient-rain');
    expect(runner).toContain('radial-bloom');
    expect(loader).toContain('sliceAtlasQuadrants');
    expect(loader).toContain('VFX_ATLAS_QUADRANTS');
    expect(loader).toContain('ParticleAsset');
  });

  it('P1 数据驱动门禁：双主题 JSON 含合法 palette/slot8，且 vfx-pool-runner 零主题 ID 硬编码与零硬编码棋盘中心', () => {
    const bundlesDir = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles');
    for (const dir of ['vfx-classic', 'vfx-sakura']) {
      const parsed = JSON.parse(readText(resolve(bundlesDir, dir, 'theme-manifest.json')));
      const res = validateVfxThemeManifest(parsed);
      expect(res.ok, `${dir}/theme-manifest.json invalid`).toBe(true);
      if (res.ok) {
        expect(res.value.palette).toBeDefined();
        expect(resolveVfxThemePalette(res.value)).toEqual(res.value.palette);
        expect(res.value.presets['victory-finale'].slot8).toBeDefined();
      }
    }

    const { palette: _omitted, ...noPalette } = DEFAULT_SAKURA_MANIFEST;
    expect(resolveVfxThemePalette(noPalette).primaryHex).toBe('#FF9EB8');

    const badPal = validateVfxThemeManifest({
      ...DEFAULT_CLASSIC_MANIFEST,
      palette: { ...DEFAULT_CLASSIC_MANIFEST.palette!, primaryHex: 'not-hex' },
      presets: {
        ...DEFAULT_CLASSIC_MANIFEST.presets,
        impact: { ...DEFAULT_CLASSIC_MANIFEST.presets.impact, slot8: 'badSlot' },
      },
    });
    expect(badPal.ok).toBe(false);
    if (!badPal.ok) {
      expect(badPal.errors.some((e) => e.includes('palette.primaryHex'))).toBe(true);
      expect(badPal.errors.some((e) => e.includes('presets.impact.slot8'))).toBe(true);
    }

    const runner = readText(resolve(VFX_DIR, 'vfx-pool-runner.ts'));
    expect(runner).not.toMatch(/themeId\s*===\s*['"](?:window-sakura|classic)['"]/);
    expect(runner).not.toContain('setPosition(0, 150, 0)');
    expect(runner).not.toContain('setPosition(320,');
  });

  it('P2 健壮性与性能门禁：四道具零硬编码暖金、对象池空闲优先、同主题幂等短路与降档连续计数持久化', () => {
    const powerup = readText(resolve(VFX_DIR, 'powerup-gpu-fx.ts'));
    for (const hex of ['#D98E34', '#E8A848', '#E0B866', '#BD7D40', '#F0B642', '#E59B5E']) {
      expect(powerup, `powerup-gpu-fx.ts still hardcodes ${hex}`).not.toContain(hex);
    }
    const runner = readText(resolve(VFX_DIR, 'vfx-pool-runner.ts'));
    expect(runner).toContain('_pickSlot');
    expect(runner).toContain('!s.active');

    const loader = readText(resolve(VFX_DIR, 'vfx-theme-loader.ts'));
    expect(loader).toContain('_loadedThemeId');
    expect(loader).toContain('this._loadedThemeId === themeId && this._effectsLoaded');

    const director = readText(resolve(VFX_DIR, 'vfx-director.ts'));
    expect(director).toContain('VFX_STREAK_STORAGE_KEY');
    expect(director).toContain('readDowngradeStreak');
    expect(director).toContain('saveDowngradeStreak');
  });
});
