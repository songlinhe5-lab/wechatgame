#!/usr/bin/env node
/**
 * 确定性生成一期双主题 GPU 光效分包资产（M2-1 vfx-classic + M2-2 vfx-sakura）。
 * - 零外部依赖（仅 node:fs / node:path / node:zlib）；零伪随机全局调用；
 * - 生成 256×256 RGBA8888 2×2 合图（Q0 softGlow / Q1 primarySprite / Q2 secondarySprite / Q3 sparkle）；
 * - 生成 theme-manifest.json 与 6 份无内嵌纹理数据的 Cocos 3.8.8 .plist 粒子预设；
 * - 严格守住包体预算：vfx-classic ≤ 35 KB，vfx-sakura ≤ 50 KB。
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BUNDLES_DIR = resolve(__dirname, '../../games/beads/cocos/assets/bundles');
const ATLAS_SIZE = 256;
const QUAD_SIZE = 128;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4); lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4); crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const stride = width * 4;
  const scanlines = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const outRow = y * (1 + stride);
    scanlines[outRow] = 1; // PNG Sub filter for compact smooth gradients
    const srcRow = y * stride;
    for (let x = 0; x < stride; x++) {
      const cur = rgba[srcRow + x];
      const left = x >= 4 ? rgba[srcRow + x - 4] : 0;
      scanlines[outRow + 1 + x] = (cur - left) & 0xff;
    }
  }
  const idat = deflateSync(scanlines, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function paintQuadrant(rgba, qx, qy, shaderFn) {
  const margin = 2;
  for (let ly = 0; ly < QUAD_SIZE; ly++) {
    for (let lx = 0; lx < QUAD_SIZE; lx++) {
      const idx = ((qy + ly) * ATLAS_SIZE + (qx + lx)) * 4;
      if (lx < margin || ly < margin || lx >= QUAD_SIZE - margin || ly >= QUAD_SIZE - margin) {
        rgba[idx] = rgba[idx + 1] = rgba[idx + 2] = rgba[idx + 3] = 0;
        continue;
      }
      const u = ((lx + 0.5) / QUAD_SIZE) * 2 - 1;
      const v = ((ly + 0.5) / QUAD_SIZE) * 2 - 1;
      const [r, g, b, a] = shaderFn(u, v);
      const aByte = Math.round(clamp(a, 0, 1) * 255);
      if (aByte === 0) {
        rgba[idx] = rgba[idx + 1] = rgba[idx + 2] = rgba[idx + 3] = 0;
      } else {
        rgba[idx] = Math.round(clamp(r, 0, 1) * 255);
        rgba[idx + 1] = Math.round(clamp(g, 0, 1) * 255);
        rgba[idx + 2] = Math.round(clamp(b, 0, 1) * 255);
        rgba[idx + 3] = aByte;
      }
    }
  }
}

function buildClassicAtlas() {
  const rgba = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4);
  // Q0: 暖琥珀柔光核
  paintQuadrant(rgba, 0, 0, (u, v) => {
    const r = Math.hypot(u, v);
    const core = Math.pow(clamp(1 - r, 0, 1), 2.2);
    const halo = Math.pow(clamp(1 - r * 0.95, 0, 1), 4.0) * 0.45;
    return [1.0, lerp(0.84, 0.97, core), lerp(0.48, 0.85, core), clamp(core + halo, 0, 1)];
  });
  // Q1: 温润切角琥珀碎粒
  paintQuadrant(rgba, 128, 0, (u, v) => {
    const c = Math.cos(0.45), s = Math.sin(0.45);
    const rx = u * c - v * s, ry = u * s + v * c;
    const d = Math.max(Math.abs(rx) / 0.62, Math.abs(ry) / 0.48, (Math.abs(rx) + Math.abs(ry)) / 0.86);
    const mask = 1 - smoothstep(0.82, 0.96, d);
    const spec = Math.exp(-((rx + 0.16) ** 2 + (ry + 0.14) ** 2) * 14) * 0.45;
    return [clamp(0.98 + spec, 0, 1), clamp(0.76 + spec * 0.8, 0, 1), clamp(0.36 + spec * 0.9, 0, 1), mask];
  });
  // Q2: 细长原木金屑/礼花纸片
  paintQuadrant(rgba, 0, 128, (u, v) => {
    const rx = u * 0.86 - v * 0.5, ry = u * 0.5 + v * 0.86;
    const d = Math.hypot(rx / 0.72, ry / 0.24);
    const mask = 1 - smoothstep(0.78, 0.98, d);
    const sheen = 0.5 + 0.5 * clamp(1 - Math.abs(ry) * 4, 0, 1);
    return [1.0, lerp(0.82, 0.94, sheen), lerp(0.54, 0.78, sheen), mask];
  });
  // Q3: 暖金四角星芒
  paintQuadrant(rgba, 128, 128, (u, v) => {
    const ax = Math.abs(u), ay = Math.abs(v);
    const ray = Math.exp(-Math.min(ax * 9 + ay * 1.4, ay * 9 + ax * 1.4));
    const center = Math.exp(-(u * u + v * v) * 16);
    const a = clamp((ray * 0.85 + center) * (1 - smoothstep(0.72, 0.96, Math.hypot(u, v))), 0, 1);
    return [1.0, 0.95, 0.76, a];
  });
  return encodeRgbaPng(ATLAS_SIZE, ATLAS_SIZE, rgba);
}

function sakuraPetalShape(u, v, tiltX) {
  const x = u / tiltX;
  const y = -v; // y > 0 为花瓣宽大的顶部，y < 0 为收窄的花蒂底部
  // 典型樱花瓣：底部尖收，上部饱满圆润，顶部正中带明显柔和 V 型缺口
  const halfW = 0.56 * smoothstep(-0.78, 0.25, y) * (1 - 0.35 * smoothstep(0.35, 0.85, y));
  const topY = 0.72 - 0.28 * Math.exp(-x * x * 18) - 0.32 * (x * x);
  const botY = -0.74 + 0.55 * Math.abs(x);
  const inX = 1 - smoothstep(halfW - 0.05, halfW + 0.03, Math.abs(x));
  const inTop = 1 - smoothstep(topY - 0.05, topY + 0.04, y);
  const inBot = smoothstep(botY - 0.05, botY + 0.04, y);
  const mask = clamp(inX * inTop * inBot, 0, 1);
  const grad = smoothstep(-0.7, 0.65, y);
  const vein = Math.exp(-Math.abs(x) * 14) * 0.09 * (1 - grad * 0.4);
  const r = 1.0;
  const g = clamp(lerp(0.93, 0.64, grad) + vein, 0, 1);
  const b = clamp(lerp(0.96, 0.77, grad) + vein * 0.8, 0, 1);
  return [r, g, b, mask];
}

function buildSakuraAtlas() {
  const rgba = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4);
  // Q0: 柔粉水彩花雾核
  paintQuadrant(rgba, 0, 0, (u, v) => {
    const r = Math.hypot(u, v);
    const soft = Math.pow(clamp(1 - r, 0, 1), 1.9);
    return [1.0, lerp(0.68, 0.93, soft), lerp(0.80, 0.96, soft), soft];
  });
  // Q1: 舒展樱花瓣（姿态 A）
  paintQuadrant(rgba, 128, 0, (u, v) => {
    const c = Math.cos(-0.28), s = Math.sin(-0.28);
    return sakuraPetalShape(u * c - v * s, u * s + v * c, 1.0);
  });
  // Q2: 侧翻樱花瓣（姿态 B，透视压扁 + 弯弧）
  paintQuadrant(rgba, 0, 128, (u, v) => {
    const c = Math.cos(0.55), s = Math.sin(0.55);
    const rx = u * c - v * s, ry = u * s + v * c;
    return sakuraPetalShape(rx + ry * ry * 0.18, ry, 0.62);
  });
  // Q3: 淡粉白花蕊微星
  paintQuadrant(rgba, 128, 128, (u, v) => {
    const ax = Math.abs(u), ay = Math.abs(v);
    const diag = Math.abs(ax - ay);
    const star = Math.exp(-Math.min(ax * 10 + ay * 1.6, ay * 10 + ax * 1.6)) * 0.75 + Math.exp(-(diag * 7 + (ax + ay) * 2.2)) * 0.45;
    const core = Math.exp(-(u * u + v * v) * 18);
    const a = clamp((star + core) * (1 - smoothstep(0.7, 0.96, Math.hypot(u, v))), 0, 1);
    return [1.0, 0.89, 0.94, a];
  });
  return encodeRgbaPng(ATLAS_SIZE, ATLAS_SIZE, rgba);
}

function buildPlist(cfg) {
  const entries = [
    ['angle', cfg.angle],
    ['angleVariance', cfg.angleVariance],
    ['blendFuncDestination', cfg.blendDst ?? 1],
    ['blendFuncSource', cfg.blendSrc ?? 770],
    ['duration', cfg.duration],
    ['emissionRate', cfg.emissionRate],
    ['emitterType', 0],
    ['finishColorAlpha', 0],
    ['finishColorBlue', cfg.endRgb[2]],
    ['finishColorGreen', cfg.endRgb[1]],
    ['finishColorRed', cfg.endRgb[0]],
    ['finishParticleSize', cfg.endSize],
    ['finishParticleSizeVariance', cfg.endSizeVar ?? 2],
    ['gravityx', cfg.gx],
    ['gravityy', cfg.gy],
    ['maxParticles', cfg.maxParticles],
    ['particleLifespan', cfg.life],
    ['particleLifespanVariance', cfg.lifeVar],
    ['rotationEnd', cfg.endSpin ?? 0],
    ['rotationEndVariance', cfg.endSpinVar ?? 90],
    ['rotationStart', cfg.startSpin ?? 0],
    ['rotationStartVariance', cfg.startSpinVar ?? 90],
    ['sourcePositionVariancex', cfg.posVarX],
    ['sourcePositionVariancey', cfg.posVarY],
    ['speed', cfg.speed],
    ['speedVariance', cfg.speedVar],
    ['startColorAlpha', cfg.startAlpha ?? 1],
    ['startColorBlue', cfg.startRgb[2]],
    ['startColorGreen', cfg.startRgb[1]],
    ['startColorRed', cfg.startRgb[0]],
    ['startParticleSize', cfg.startSize],
    ['startParticleSizeVariance', cfg.startSizeVar ?? 4],
  ];
  const body = entries.map(([k, v]) => `  <key>${k}</key><real>${v}</real>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n${body}\n</dict>\n</plist>\n`;
}

const CLASSIC_MANIFEST = {
  schemaVersion: 1,
  themeId: 'classic',
  bundleName: 'vfx-classic',
  atlasPath: 'atlas_256',
  finaleTemplate: 'burst-confetti',
  ringProfile: { tintHex: '#FFD480', ringWidth: 0.13, softness: 0.08, dissolveStrength: 0.38 },
  rimProfile: { tintHex: '#FFCC70', secondaryHex: '#FFF1D0', flowSpeed: 0.42, bandWidth: 0.055 },
  presets: {
    impact: { plistPath: 'particles/impact', quadrant: 'primarySprite', maxParticlesT3: 18 },
    'flight-trail': { plistPath: 'particles/flight-trail', quadrant: 'sparkle', maxParticlesT3: 12 },
    'combo-burst': { plistPath: 'particles/combo-burst', quadrant: 'sparkle', maxParticlesT3: 28 },
    'color-wave': { plistPath: 'particles/color-wave', quadrant: 'softGlow', maxParticlesT3: 24 },
    'iron-steam': { plistPath: 'particles/iron-steam', quadrant: 'secondarySprite', maxParticlesT3: 32 },
    'victory-finale': { plistPath: 'particles/victory-finale', quadrant: 'primarySprite', maxParticlesT3: 64 },
  },
};

const SAKURA_MANIFEST = {
  schemaVersion: 1,
  themeId: 'window-sakura',
  bundleName: 'vfx-sakura',
  atlasPath: 'atlas_256',
  finaleTemplate: 'ambient-rain',
  ringProfile: { tintHex: '#FF9EB8', ringWidth: 0.16, softness: 0.11, dissolveStrength: 0.58 },
  rimProfile: { tintHex: '#FF8FAB', secondaryHex: '#FFE3EC', flowSpeed: 0.28, bandWidth: 0.065 },
  presets: {
    impact: { plistPath: 'particles/impact', quadrant: 'primarySprite', maxParticlesT3: 22 },
    'flight-trail': { plistPath: 'particles/flight-trail', quadrant: 'secondarySprite', maxParticlesT3: 14 },
    'combo-burst': { plistPath: 'particles/combo-burst', quadrant: 'primarySprite', maxParticlesT3: 32 },
    'color-wave': { plistPath: 'particles/color-wave', quadrant: 'softGlow', maxParticlesT3: 28 },
    'iron-steam': { plistPath: 'particles/iron-steam', quadrant: 'sparkle', maxParticlesT3: 32 },
    'victory-finale': { plistPath: 'particles/victory-finale', quadrant: 'secondarySprite', maxParticlesT3: 72 },
  },
};

const CLASSIC_PLISTS = {
  impact: { angle: 90, angleVariance: 180, duration: 0.12, emissionRate: 150, gx: 0, gy: -180, maxParticles: 18, life: 0.34, lifeVar: 0.1, posVarX: 10, posVarY: 10, speed: 145, speedVar: 45, startSize: 18, endSize: 5, startRgb: [1, 0.84, 0.5], endRgb: [1, 0.94, 0.78] },
  'flight-trail': { angle: 270, angleVariance: 45, duration: 0.22, emissionRate: 55, gx: 0, gy: -40, maxParticles: 12, life: 0.28, lifeVar: 0.08, posVarX: 6, posVarY: 6, speed: 42, speedVar: 18, startSize: 13, endSize: 3, startRgb: [1, 0.9, 0.65], endRgb: [1, 0.96, 0.85] },
  'combo-burst': { angle: 90, angleVariance: 180, duration: 0.16, emissionRate: 175, gx: 0, gy: -160, maxParticles: 28, life: 0.45, lifeVar: 0.14, posVarX: 22, posVarY: 22, speed: 185, speedVar: 55, startSize: 20, endSize: 6, startRgb: [1, 0.82, 0.44], endRgb: [1, 0.95, 0.8] },
  'color-wave': { angle: 90, angleVariance: 180, duration: 0.25, emissionRate: 96, gx: 0, gy: -40, maxParticles: 24, life: 0.55, lifeVar: 0.15, posVarX: 40, posVarY: 40, speed: 120, speedVar: 40, startSize: 26, endSize: 10, startRgb: [1, 0.92, 0.72], endRgb: [1, 0.98, 0.9] },
  'iron-steam': { angle: 90, angleVariance: 50, duration: 0.42, emissionRate: 76, gx: 0, gy: 60, maxParticles: 32, life: 0.52, lifeVar: 0.15, posVarX: 120, posVarY: 24, speed: 95, speedVar: 35, startSize: 22, endSize: 8, startRgb: [1, 0.93, 0.8], endRgb: [1, 0.98, 0.92] },
  'victory-finale': { angle: 90, angleVariance: 55, duration: 0.8, emissionRate: 80, gx: 0, gy: -240, maxParticles: 64, life: 1.05, lifeVar: 0.25, posVarX: 90, posVarY: 16, speed: 295, speedVar: 70, startSize: 22, endSize: 8, startSpinVar: 140, endSpinVar: 180, startRgb: [1, 0.84, 0.48], endRgb: [1, 0.96, 0.82] },
};

const SAKURA_PLISTS = {
  impact: { angle: 90, angleVariance: 180, duration: 0.14, emissionRate: 155, gx: -38, gy: -65, maxParticles: 22, life: 0.55, lifeVar: 0.16, posVarX: 12, posVarY: 12, speed: 125, speedVar: 42, startSize: 22, endSize: 10, startSpinVar: 180, endSpinVar: 240, startRgb: [1, 0.65, 0.76], endRgb: [1, 0.89, 0.94] },
  'flight-trail': { angle: 255, angleVariance: 40, duration: 0.24, emissionRate: 58, gx: -32, gy: -55, maxParticles: 14, life: 0.46, lifeVar: 0.12, posVarX: 8, posVarY: 8, speed: 52, speedVar: 20, startSize: 16, endSize: 7, startSpinVar: 180, endSpinVar: 240, startRgb: [1, 0.74, 0.84], endRgb: [1, 0.93, 0.96] },
  'combo-burst': { angle: 90, angleVariance: 180, duration: 0.18, emissionRate: 180, gx: -44, gy: -62, maxParticles: 32, life: 0.68, lifeVar: 0.18, posVarX: 28, posVarY: 28, speed: 155, speedVar: 55, startSize: 24, endSize: 11, startSpinVar: 180, endSpinVar: 240, startRgb: [1, 0.62, 0.74], endRgb: [1, 0.9, 0.95] },
  'color-wave': { angle: 90, angleVariance: 180, duration: 0.28, emissionRate: 100, gx: -28, gy: -45, maxParticles: 28, life: 0.65, lifeVar: 0.18, posVarX: 48, posVarY: 48, speed: 110, speedVar: 38, startSize: 28, endSize: 12, startSpinVar: 150, endSpinVar: 200, startRgb: [1, 0.7, 0.81], endRgb: [1, 0.94, 0.97] },
  'iron-steam': { angle: 85, angleVariance: 55, duration: 0.45, emissionRate: 72, gx: -24, gy: 40, maxParticles: 32, life: 0.62, lifeVar: 0.16, posVarX: 130, posVarY: 26, speed: 88, speedVar: 32, startSize: 20, endSize: 8, startSpinVar: 160, endSpinVar: 220, startRgb: [1, 0.8, 0.88], endRgb: [1, 0.96, 0.98] },
  'victory-finale': { angle: 250, angleVariance: 28, duration: 1.1, emissionRate: 66, gx: -38, gy: -65, maxParticles: 72, life: 1.45, lifeVar: 0.35, posVarX: 340, posVarY: 24, speed: 95, speedVar: 38, startSize: 24, endSize: 12, startSpinVar: 180, endSpinVar: 240, startRgb: [1, 0.66, 0.78], endRgb: [1, 0.92, 0.96] },
};

function writeThemeBundle(bundleName, atlasBuf, manifest, plists) {
  const dir = resolve(BUNDLES_DIR, bundleName);
  const pDir = resolve(dir, 'particles');
  mkdirSync(pDir, { recursive: true });
  let total = 0;

  const atlasPath = resolve(dir, 'atlas_256.png');
  writeFileSync(atlasPath, atlasBuf);
  total += atlasBuf.length;

  const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(resolve(dir, 'theme-manifest.json'), manifestJson, 'utf8');
  total += Buffer.byteLength(manifestJson, 'utf8');

  for (const [name, cfg] of Object.entries(plists)) {
    const xml = buildPlist(cfg);
    writeFileSync(resolve(pDir, `${name}.plist`), xml, 'utf8');
    total += Buffer.byteLength(xml, 'utf8');
  }
  console.log(`Generated ${bundleName}: ${total} bytes (${(total / 1024).toFixed(2)} KB, atlas=${atlasBuf.length} B)`);
}

writeThemeBundle('vfx-classic', buildClassicAtlas(), CLASSIC_MANIFEST, CLASSIC_PLISTS);
writeThemeBundle('vfx-sakura', buildSakuraAtlas(), SAKURA_MANIFEST, SAKURA_PLISTS);
