/**
 * `[WXG-T-1468]` v1.1 真机录屏 4 项视觉拔高专项单测（覆盖 spec.md §6 S1–S3）。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CLASSIC_MANIFEST,
  DEFAULT_SAKURA_MANIFEST,
  VFX_THEME_BUNDLE_BUDGET_BYTES,
} from '../src/config/vfx-theme-manifest.js';

const REPO_ROOT = resolve(__dirname, '../../..');
const CLASSIC_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-classic');
const SAKURA_DIR = resolve(REPO_ROOT, 'games/beads/cocos/assets/bundles/vfx-sakura');
const CLASSIC_ATLAS = resolve(CLASSIC_DIR, 'atlas_classic_512x256.png');
const SAKURA_ATLAS = resolve(SAKURA_DIR, 'atlas_sakura_512x256.png');
const RUNNER_PATH = resolve(REPO_ROOT, 'games/beads/cocos/assets/scripts/vfx/vfx-pool-runner.ts');

interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePngRgba(filePath: string): DecodedPng {
  const buf = readFileSync(filePath);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  let bitDepth = 0;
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
      bitDepth = data[8]!;
      colorType = data[9]!;
    } else if (type === 'PLTE') {
      plte = new Uint8Array(data);
    } else if (type === 'tRNS') {
      trns = new Uint8Array(data);
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  expect(bitDepth).toBe(8);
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
  if (colorType === 6) {
    rgba.set(scan);
  } else if (colorType === 3 && plte) {
    for (let i = 0; i < width * height; i++) {
      const idx = scan[i]!;
      rgba[i * 4] = plte[idx * 3]!;
      rgba[i * 4 + 1] = plte[idx * 3 + 1]!;
      rgba[i * 4 + 2] = plte[idx * 3 + 2]!;
      rgba[i * 4 + 3] = trns && idx < trns.length ? trns[idx]! : 255;
    }
  } else {
    throw new Error(`Unsupported PNG colorType=${colorType}`);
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

describe('WXG-T-1468 S1 · 双主题 ribbonBrush 像素厚度、4px 安全边与包体预算', () => {
  for (const [label, atlasPath, dir, budget] of [
    ['classic', CLASSIC_ATLAS, CLASSIC_DIR, VFX_THEME_BUNDLE_BUDGET_BYTES.classic],
    ['window-sakura', SAKURA_ATLAS, SAKURA_DIR, VFX_THEME_BUNDLE_BUDGET_BYTES['window-sakura']],
  ] as const) {
    it(`${label} 512×256 ribbonBrush 有效厚度 [48%, 68%]、四周 4px 全透明且整包在预算内`, () => {
      const png = decodePngRgba(atlasPath);
      expect(png.width).toBe(512);
      expect(png.height).toBe(256);

      const x0 = 128;
      const y0 = 128;
      const cell = 128;
      let solid = 0;
      for (let ly = 0; ly < cell; ly++) {
        const a = png.rgba[((y0 + ly) * png.width + (x0 + 64)) * 4 + 3]!;
        if (a >= 64) solid++;
      }
      const ratio = solid / cell;
      expect(ratio, `${label} solid=${solid}/${cell} (${(ratio * 100).toFixed(1)}%)`).toBeGreaterThanOrEqual(0.48);
      expect(ratio, `${label} solid=${solid}/${cell} (${(ratio * 100).toFixed(1)}%)`).toBeLessThanOrEqual(0.68);

      // 四周 4px 全透明安全边
      for (let ly = 0; ly < cell; ly++) {
        for (let lx = 0; lx < cell; lx++) {
          if (lx < 4 || lx >= cell - 4 || ly < 4 || ly >= cell - 4) {
            const a = png.rgba[((y0 + ly) * png.width + (x0 + lx)) * 4 + 3]!;
            expect(a, `${label} non-transparent border at (${lx},${ly})`).toBe(0);
          }
        }
      }

      const totalBytes = bundleSizeExclMeta(dir);
      expect(totalBytes, `${label} bundle=${totalBytes}B > ${budget}B`).toBeLessThanOrEqual(budget);
    });
  }
});

describe('WXG-T-1468 S2 · Classic 飞豆颗粒切至 sparkle（纯数据驱动）', () => {
  it('Classic manifest 与默认清单 flight-trail.slot8 为 sparkle，Sakura 仍为 secondarySprite', () => {
    const classicJson = JSON.parse(readFileSync(resolve(CLASSIC_DIR, 'theme-manifest.json'), 'utf8'));
    const sakuraJson = JSON.parse(readFileSync(resolve(SAKURA_DIR, 'theme-manifest.json'), 'utf8'));
    expect(classicJson.presets['flight-trail'].slot8).toBe('sparkle');
    expect(DEFAULT_CLASSIC_MANIFEST.presets['flight-trail'].slot8).toBe('sparkle');
    expect(sakuraJson.presets['flight-trail'].slot8).toBe('secondarySprite');
    expect(DEFAULT_SAKURA_MANIFEST.presets['flight-trail'].slot8).toBe('secondarySprite');
  });
});

describe('WXG-T-1468 S3 · combo 环避让、impact 柔化与首帧 alpha 修复', () => {
  it('vfx-pool-runner.ts <= 320L 且包含全部 4 项视觉拔高与 P2 卫生修复', () => {
    const src = readFileSync(RUNNER_PATH, 'utf8');
    const lines = src.split(/\r?\n/).length;
    expect(lines).toBeLessThanOrEqual(320);

    expect(src).toContain("Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul");
    expect(src).toContain("manifest.presets['flight-trail'].slot8 ?? 'sparkle'");
    expect(src).toContain("i % 2 === 0 ? 'sparkle' : trailSlot");
    expect(src).toContain('cDiam = Math.round(cell * (1.85 + tCap * 0.25))');
    expect(src).toContain("210, count, 'ring', useLite, manifest.ringProfile.tintHex, cDiam, cDiam, 0, 0, undefined, 0, 0, 0, 0, 'outCubic', false, Math.min(0.92, 0.64 + tier * 0.07)");
    expect(src).toContain("if (ev.kind === 'flight-end') return false;");
    expect(src).toContain("if (ev.kind === 'iron-finale' || ev.kind === 'impact') return false;");
    expect(src).toContain('resolveImpactMaterialProfile(st)');
    expect(src).toContain('Math.max(1, Math.min(255, Math.round(255 * peakAlpha)))');
    expect(src).toContain('s.peakAlpha = 1; s.upArcOnly = false;');
    expect(src).not.toContain('Math.random');
    expect(src).not.toMatch(/themeId\s*===\s*['"](?:window-sakura|classic)['"]/);
  });
});
