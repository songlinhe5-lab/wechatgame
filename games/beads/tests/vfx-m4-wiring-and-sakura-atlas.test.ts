import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SAKURA_MANIFEST,
  validateVfxThemeManifest,
  VFX_ATLAS_8_HEIGHT_PX,
  VFX_ATLAS_8_WIDTH_PX,
  VFX_THEME_BUNDLE_BUDGET_BYTES,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const SAKURA_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-sakura');
const VFX_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx');
const BOOTSTRAP_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/BeadsBootstrap.ts');
const SAKURA_GEN_SCRIPT = resolve(REPO_ROOT, 'tools/scripts/gen-vfx-sakura-atlas8.py');

function readPngSize(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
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

describe('WXG-T-1461 M4 收尾：iron-finale 三拍、主局冷启与珠面透传、樱花 8 格合图', () => {
  it('vfx-sakura 升级 512×256 8 格预乘合图且整包严格 ≤ 50 KB', () => {
    const atlasPath = resolve(SAKURA_DIR, 'atlas_sakura_512x256.png');
    const size = readPngSize(atlasPath);
    expect(size.width).toBe(VFX_ATLAS_8_WIDTH_PX);
    expect(size.height).toBe(VFX_ATLAS_8_HEIGHT_PX);

    const raw = JSON.parse(readFileSync(resolve(SAKURA_DIR, 'theme-manifest.json'), 'utf8'));
    const check = validateVfxThemeManifest(raw);
    expect(check.ok).toBe(true);
    expect(raw.atlas8Path).toBe('atlas_sakura_512x256');
    expect(DEFAULT_SAKURA_MANIFEST.atlas8Path).toBe('atlas_sakura_512x256');

    const totalBytes = measureDirBytesExcludingMeta(SAKURA_DIR);
    expect(totalBytes).toBeLessThanOrEqual(VFX_THEME_BUNDLE_BUDGET_BYTES['window-sakura']);
    expect(totalBytes).toBeLessThan(VFX_THEME_BUNDLE_BUDGET_BYTES.hardCap);

    const genSrc = readFileSync(SAKURA_GEN_SCRIPT, 'utf8');
    expect(genSrc).not.toMatch(/\brandom\./);
  });

  it('vfx-pool-runner 实现 iron-finale stage 1/2/3 分拍、无孔珠面规范化与双主题 8 格映射且 ≤ 320 行', () => {
    const src = readFileSync(resolve(VFX_DIR, 'vfx-pool-runner.ts'), 'utf8');
    const lines = src.split(/\r?\n/).length;
    expect(lines).toBeLessThanOrEqual(320);

    expect(src).toContain('stg === 1');
    expect(src).toContain('stg === 2');
    expect(src).toContain('stg === 3');
    expect(src).toContain("ev.kind === 'iron-finale' && (ev.stage === 1 || ev.stage === 3)");
    expect(src).toContain("style.endsWith('-holeless')");
    expect(src).toContain('assets.manifest.atlas8Path ? presetSlotFor8Atlas');
  });

  it('BeadsBootstrap 冷启按已存 vfxThemeId 预热并向导演透传 snap?.beadStyle', () => {
    const src = readFileSync(BOOTSTRAP_PATH, 'utf8');
    expect(src).not.toContain("d.prewarmTheme('classic')");
    expect(src).toContain('d.prewarmTheme(initialTheme)');
    expect(src).toContain('d.emit(ev, snap?.beadStyle)');
    expect(src).toContain('d.setBeadStyle(snap.beadStyle)');
  });
});
