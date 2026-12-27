#!/usr/bin/env node
/**
 * 确定性生成 128×128 四方连续无缝灰度 Perlin/Value FBM 噪点 PNG。
 * - 零外部依赖（仅 node:fs / node:path / node:zlib）
 * - 确定性整数哈希梯度（零伪随机全局调用）
 * - 输出 <= 16 KB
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
  const crcInput = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeGrayscalePng(width, height, pixels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const scanlines = Buffer.alloc(height * (1 + width));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width);
    scanlines[rowStart] = 0; // filter type: None
    for (let x = 0; x < width; x++) {
      scanlines[rowStart + 1 + x] = pixels[y * width + x];
    }
  }

  const idat = deflateSync(scanlines, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function generate() {
  const pixels = new Uint8Array(SIZE * SIZE);
  const octaves = [
    { freq: 4, amp: 0.55, seed: 11 },
    { freq: 8, amp: 0.30, seed: 29 },
    { freq: 16, amp: 0.15, seed: 53 },
  ];

  let minV = 1;
  let maxV = 0;
  const raw = new Float32Array(SIZE * SIZE);

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sum = 0;
      for (const oct of octaves) {
        sum +=
          tileableValueNoise((x / SIZE) * oct.freq, (y / SIZE) * oct.freq, oct.freq, oct.seed) *
          oct.amp;
      }
      raw[y * SIZE + x] = sum;
      if (sum < minV) minV = sum;
      if (sum > maxV) maxV = sum;
    }
  }

  const span = Math.max(1e-5, maxV - minV);
  for (let i = 0; i < raw.length; i++) {
    const n = (raw[i] - minV) / span;
    pixels[i] = Math.max(0, Math.min(255, Math.round(n * 255)));
  }

  const png = encodeGrayscalePng(SIZE, SIZE, pixels);
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, png);
  console.log(`Generated ${OUT_PATH} (${png.length} bytes, ${SIZE}x${SIZE})`);
}

generate();
