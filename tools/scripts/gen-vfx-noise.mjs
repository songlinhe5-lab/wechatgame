#!/usr/bin/env node
/**
 * 确定性生成 128×128 四方连续无缝三通道工坊噪声纹理 PNG（`noise_perlin_128.png`）。
 * - R 通道：3 倍频无缝 fBM Value/Perlin 噪声（水彩溶解环、暖雾蒸汽、盘缘流光）
 * - G 通道：无缝 Worley / Voronoi 冰裂纹噪声（定格沙漏青瓷霜裂、釉面微折光）
 * - B 通道：中高频柔和棉纸纤维肌理（暖米浅底晕染微纸纹）
 * - 零外部依赖（仅 node:fs / node:path / node:zlib）；零全局非确定性随机；严格 ≤ 16 KB。
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(
  __dirname,
  '../../games/beads/cocos/assets/bundles/vfx-common/textures/noise_perlin_128.png',
);

const SIZE = 128;
const MAX_BYTES = 16 * 1024;

function hash2i(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function tileableValueNoise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const v00 = hash2i(x0, y0, period, seed);
  const v10 = hash2i(x0 + 1, y0, period, seed);
  const v01 = hash2i(x0, y0 + 1, period, seed);
  const v11 = hash2i(x0 + 1, y0 + 1, period, seed);
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

/** 四方连续 Worley 细胞边裂纹（F2 - F1 反相 ⇒ 亮线为精细冰裂纹，暗区为晶面）。 */
function tileableWorleyCrackle(u, v, cells, seed) {
  const gx = u * cells;
  const gy = v * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let f1 = 99;
  let f2 = 99;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + 0.15 + 0.7 * hash2i(cx, cy, cells, seed);
      const py = cy + 0.15 + 0.7 * hash2i(cx, cy, cells, seed + 101);
      const d = Math.hypot(gx - px, gy - py);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  const edge = Math.max(0, Math.min(1, (f2 - f1) * 2.2));
  return 1 - Math.pow(edge, 0.55);
}

function normalizeToBytes(raw, quantShift) {
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] < minV) minV = raw[i];
    if (raw[i] > maxV) maxV = raw[i];
  }
  const span = Math.max(1e-5, maxV - minV);
  const out = new Uint8Array(raw.length);
  const step = 1 << quantShift;
  for (let i = 0; i < raw.length; i++) {
    const q = Math.round(((raw[i] - minV) / span) * (255 / step)) * step;
    out[i] = Math.max(0, Math.min(255, q));
  }
  return out;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function encodeRgbPng(width, height, rCh, gCh, bCh) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3;
  const raw = new Uint8Array(height * stride);
  for (let i = 0; i < width * height; i++) {
    raw[i * 3] = rCh[i];
    raw[i * 3 + 1] = gCh[i];
    raw[i * 3 + 2] = bCh[i];
  }

  const scanlines = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const outRow = y * (1 + stride);
    scanlines[outRow] = 4; // Paeth filter for compact smooth noise
    const curRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[curRow + x];
      const a = x >= 3 ? raw[curRow + x - 3] : 0;
      const b = y > 0 ? raw[prevRow + x] : 0;
      const c = x >= 3 && y > 0 ? raw[prevRow + x - 3] : 0;
      scanlines[outRow + 1 + x] = (val - paethPredictor(a, b, c)) & 0xff;
    }
  }
  const idat = deflateSync(scanlines, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function generate() {
  const n = SIZE * SIZE;
  const rRaw = new Float32Array(n);
  const gRaw = new Float32Array(n);
  const bRaw = new Float32Array(n);

  const rOcts = [
    { freq: 4, amp: 0.52, seed: 11 },
    { freq: 8, amp: 0.31, seed: 29 },
    { freq: 16, amp: 0.17, seed: 53 },
  ];
  const bOcts = [
    { freq: 12, amp: 0.55, seed: 71 },
    { freq: 24, amp: 0.45, seed: 97 },
  ];

  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE;
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const idx = y * SIZE + x;

      let rs = 0;
      for (const o of rOcts) rs += tileableValueNoise(u * o.freq, v * o.freq, o.freq, o.seed) * o.amp;
      rRaw[idx] = rs;

      // G 通道：双尺度冰裂纹叠加（主裂纹 6×6 + 细裂纹 12×12）
      const c1 = tileableWorleyCrackle(u, v, 6, 131);
      const c2 = tileableWorleyCrackle(u, v, 12, 173);
      gRaw[idx] = Math.min(1, c1 * 0.78 + c2 * 0.35);

      // B 通道：棉纸纤维柔和颗粒（略带横向编织感）
      let bs = 0;
      for (const o of bOcts) bs += tileableValueNoise(u * o.freq, v * o.freq * 0.75, o.freq, o.seed) * o.amp;
      bRaw[idx] = bs;
    }
  }

  // 自适应轻量化步阶，严格守住 <= 16 KB 静态门禁且肉眼零色带
  let png = null;
  for (let shift = 2; shift <= 5; shift++) {
    const rCh = normalizeToBytes(rRaw, shift);
    const gCh = normalizeToBytes(gRaw, shift);
    const bCh = normalizeToBytes(bRaw, Math.min(5, shift + 1));
    const candidate = encodeRgbPng(SIZE, SIZE, rCh, gCh, bCh);
    png = candidate;
    if (candidate.length <= MAX_BYTES) {
      console.log(`Generated ${OUT_PATH} (${candidate.length} bytes, ${SIZE}x${SIZE} RGB, quantShift=${shift})`);
      break;
    }
  }
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, png);
  if (png.length > MAX_BYTES) {
    throw new Error(`Noise PNG too large: ${png.length} > ${MAX_BYTES}`);
  }
}

generate();
