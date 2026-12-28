import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../..');
const readText = (rel: string): string => readFileSync(resolve(ROOT, rel), 'utf8');

describe('Scenario 4: GPU VFX foundation static gates', () => {
  it('enables particle-2d in engine.json while keeping spine disabled', () => {
    const json = JSON.parse(readText('games/beads/cocos/settings/v2/packages/engine.json'));
    const cfg = json.modules.configs.defaultConfig;
    expect(cfg.cache['particle-2d']._value).toBe(true);
    expect(cfg.includeModules).toContain('particle-2d');
    expect(cfg.cache.spine._value).toBe(false);
    expect(cfg.cache['spine-3.8']._value).toBe(false);
    expect(cfg.cache['spine-4.2']._value).toBe(false);
  });

  it('validates all 4 common shaders have zero cc_spriteTexture and lite ring has zero texture()', () => {
    const effects = [
      { path: 'games/beads/cocos/assets/bundles/vfx-common/effects/vfx-particle-add.effect', needsSampler: true },
      { path: 'games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-dissolve.effect', needsSampler: true },
      { path: 'games/beads/cocos/assets/bundles/vfx-common/effects/vfx-ring-lite.effect', needsSampler: false },
      { path: 'games/beads/cocos/assets/bundles/vfx-common/effects/vfx-rim-flow.effect', needsSampler: true },
    ];

    for (const item of effects) {
      const src = readText(item.path);
      expect(src).toContain('CCEffect %{');
      expect(src).toContain('CCProgram vs %{');
      expect(src).toContain('CCProgram fs %{');
      expect(src).not.toContain('cc_spriteTexture');
      if (item.needsSampler) {
        expect(src).toMatch(/uniform\s+sampler2D\s+/);
      } else {
        const fsBody = src.split('CCProgram fs %{')[1] ?? '';
        expect(fsBody).not.toMatch(/\btexture\s*\(/);
      }
    }
  });

  it('validates noise_perlin_128.png is a valid 128x128 PNG <= 16 KB', () => {
    const fullPath = resolve(
      ROOT,
      'games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png',
    );
    const stat = statSync(fullPath);
    expect(stat.size).toBeGreaterThan(0);
    expect(stat.size).toBeLessThanOrEqual(16 * 1024);

    const buf = readFileSync(fullPath);
    expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
    expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(buf.readUInt32BE(16)).toBe(128);
    expect(buf.readUInt32BE(20)).toBe(128);
  });

  it('enforces L2/L3/L4 isolation and Cocos shell import/platform rules', () => {
    const srcFiles = [
      'games/beads/src/config/vfx-events.ts',
      'games/beads/src/systems/vfx-quality-governor.ts',
    ];
    for (const rel of srcFiles) {
      const src = readText(rel);
      expect(src).not.toMatch(/from\s+['"]cc['"]/);
      expect(src).not.toMatch(/\bMath\.random\s*\(/);
      expect(src).not.toMatch(/\bwx\./);
      expect(src).not.toMatch(/\bwindow\./);
      expect(src).not.toMatch(/\bdocument\./);
    }

    const noiseScript = readText('tools/scripts/gen-vfx-noise.mjs');
    expect(noiseScript).not.toMatch(/\bMath\.random\s*\(/);

    const shellFiles = [
      'games/beads/cocos/assets/scripts/vfx/vfx-director.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts',
      'games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts',
    ];
    for (const rel of shellFiles) {
      const src = readText(rel);
      expect(src).not.toMatch(/\bMath\.random\s*\(/);
      expect(src).not.toMatch(/(?<!\.)\bwx\./);
      expect(src).not.toMatch(/(?<!\.)\btt\./);
      expect(src).not.toMatch(/from\s+['"]\.\.?\/[^'"]+\.js['"]/);
    }

    const directorBundleSrc = [
      readText('games/beads/cocos/assets/scripts/vfx/vfx-director.ts'),
      readText('games/beads/cocos/assets/scripts/vfx/vfx-theme-loader.ts'),
      readText('games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts'),
    ].join('\n');
    expect(directorBundleSrc).toContain('effects/vfx-ring-dissolve');
    expect(directorBundleSrc).toContain('effects/vfx-ring-lite');
    expect(directorBundleSrc).toContain('effects/vfx-particle-add');
    expect(directorBundleSrc).toContain('effects/vfx-rim-flow');
    expect(directorBundleSrc).toContain('textures/noise_perlin_128');
    expect(directorBundleSrc).toContain('slot.useLiteShader');
    expect(directorBundleSrc).not.toContain('gfxAPI !== 2');
    expect(directorBundleSrc).toContain('WEBGL');
    expect(directorBundleSrc).toContain('GLES2');

    const labSrc = readText('games/beads/cocos/assets/scripts/vfx/vfx-lab-controller.ts');
    expect(labSrc).toContain('convertToNodeSpaceAR');
  });
});
