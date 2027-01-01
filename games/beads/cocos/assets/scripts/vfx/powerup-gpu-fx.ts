/**
 * 《千面拼豆》四道具 GPU 原生粒子与 Shader 三拍器物化特效切片（Cocos Creator 3.8.8 壳层）。
 * - 熨贴片（热压框 + 釉面扫光 + 手绘水彩蒸汽）
 * - 抖豆筛（轻颤 + 双重固定尺寸极坐标竹金波 + 木花/金箔 3D 翻滚）
 * - 扫豆刷（起刷 + 3 束连续贝塞尔麦穗丝带 + 靶点收束星芒）
 * - 定格沙漏（青瓷硬锁：彗星丝带 + 抵顶固定尺寸 Worley 冰裂环 + 霜纹边框 + 六棱冰晶）
 * - 相对导入无后缀；零伪随机全局调用；零热路径分配；扩散环全部固定尺寸零暴力拉伸。
 */

import {
  resolvePowerupGpuPalette,
  type VfxEmitEvent,
  type VfxPowerupKind,
  type VfxThemeId,
} from '../game/config/vfx-events';
import type { VfxParticlePresetKey } from '../game/config/vfx-theme-manifest';
import type { VfxSlotMatKind, VfxSpriteSlotKey } from './vfx-theme-loader';

export type PowerupMatKind = VfxSlotMatKind;
export type PowerupEasingKind = 'outQuad' | 'outCubic' | 'outExpo' | 'inOutSine';

export interface PowerupFxDecision {
  readonly allowed: boolean;
  readonly emitScale: number;
  readonly useLiteRingShader: boolean;
  readonly skipSecondaryRing: boolean;
}

export interface PowerupGpuSpawnSpec {
  kind: 'impact' | 'flight' | 'overlay';
  matKind: PowerupMatKind;
  useLiteShader: boolean;
  x: number;
  y: number;
  toX: number;
  toY: number;
  baseScale: number;
  endScale: number;
  durationMs: number;
  colorHex: string;
  particles: number;
  widthPx?: number;
  heightPx?: number;
  slot?: VfxSpriteSlotKey;
  delayMs?: number;
  curveLiftPx?: number;
  rotStartDeg?: number;
  rotSpeedDeg?: number;
  flipFreq?: number;
  gravityY?: number;
  easing?: PowerupEasingKind;
  peakAlpha?: number;
}

export interface PowerupGpuFxHost {
  readonly themeId: VfxThemeId;
  readonly reduceMotion: boolean;
  readonly designW: number;
  readonly designH: number;
  readonly rimFlowMuted: boolean;
  readonly allowRimFlow: boolean;
  nextRand(): number;
  markFullscreenOverdraw(): void;
  spawnSlot(spec: PowerupGpuSpawnSpec): boolean;
  spawnRibbonArc(
    sx: number, sy: number, ex: number, ey: number,
    curveLiftPx: number, durationMs: number, colorHex: string,
    segments: number, widthPx: number, delayMs: number,
    peakAlphaMul?: number,
  ): boolean;
  spawnParticlePreset(
    presetKey: VfxParticlePresetKey, x: number, y: number, colorHex: string, emitScale: number,
  ): boolean;
}

const VALID_KINDS: ReadonlySet<string> = new Set<VfxPowerupKind>([
  'windowRestore', 'randomRestore', 'trayRestore', 'hourglass',
]);

export function isVfxPowerupKind(kind: string): kind is VfxPowerupKind {
  return VALID_KINDS.has(kind);
}

const _spawnSpec: PowerupGpuSpawnSpec = {
  kind: 'impact', matKind: 'particle', useLiteShader: false,
  x: 0, y: 0, toX: 0, toY: 0, baseScale: 1, endScale: 1,
  durationMs: 360, colorHex: '#FFFFFF', particles: 0,
};

function emitSpawn(
  host: PowerupGpuFxHost,
  kind: 'impact' | 'flight' | 'overlay',
  matKind: PowerupMatKind,
  useLiteShader: boolean,
  x: number, y: number, toX: number, toY: number,
  baseScale: number, endScale: number,
  durationMs: number, colorHex: string, particles: number,
  widthPx = 0, heightPx = 0, slot?: VfxSpriteSlotKey,
  delayMs = 0, curveLiftPx = 0,
  rotStartDeg = 0, rotSpeedDeg = 0, flipFreq = 0, gravityY = 0,
  easing: PowerupEasingKind = 'outCubic',
  peakAlpha = 1,
): boolean {
  const s = _spawnSpec;
  s.kind = kind; s.matKind = matKind; s.useLiteShader = useLiteShader;
  s.x = x; s.y = y; s.toX = toX; s.toY = toY;
  s.baseScale = baseScale; s.endScale = endScale;
  s.durationMs = durationMs; s.colorHex = colorHex; s.particles = particles;
  s.widthPx = widthPx; s.heightPx = heightPx;
  s.slot = slot; s.delayMs = delayMs; s.curveLiftPx = curveLiftPx;
  s.rotStartDeg = rotStartDeg; s.rotSpeedDeg = rotSpeedDeg;
  s.flipFreq = flipFreq; s.gravityY = gravityY; s.easing = easing;
  s.peakAlpha = peakAlpha;
  return host.spawnSlot(s);
}

function defaultCx(ev: VfxEmitEvent, host: PowerupGpuFxHost): number {
  return ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
}

function defaultCy(ev: VfxEmitEvent, host: PowerupGpuFxHost): number {
  return ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.52;
}

/** 熨贴片：按等级跨色相与构型分化（Lv1 素暖铜 40% / Lv2 鎏金双锋 70% / Lv3 鎏金紫漆 X 型双熨+减雾透珠+8 点星芒 100%） */
function dispatchWindowRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('windowRestore', host.themeId);
  const cx = defaultCx(ev, host), cy = defaultCy(ev, host);
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 650);
  const rw = ev.rectW > 20 ? ev.rectW : 260;
  const rh = ev.rectH > 20 ? ev.rectH : 260;
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));
  const color = lv === 1 ? pal.primaryHex : lv === 2 ? '#E5A00D' : '#8E3BB8';

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, 260, color, 0, Math.max(rw, rh), Math.max(rw, rh));
  }
  let ok = false;
  const flashCol = lv === 1 ? pal.flashHex : lv === 2 ? '#FFF5D6' : '#FFF8DC';
  const sheenCol = lv === 1 ? pal.flashHex : lv === 2 ? '#F7CA48' : '#C65AE0';
  const steamCol = lv === 1 ? pal.secondaryHex : lv === 2 ? pal.secondaryHex : '#F3E6FA';
  const ribSegs = decision.useLiteRingShader ? 5 : 6;

  // Beat 1 (0–210ms): 贴合窗口的接触闪 + 压框（1.10 → 1.00 利落压实；降档兜底 ring 保可见）
  ok = emitSpawn(
    host, 'impact', 'particle', false, cx, cy, cx, cy, 0.94, 1.04, lv === 1 ? 210 : 180, flashCol,
    Math.max(1, Math.ceil((lv === 1 ? 3 : lv === 2 ? 4 : 6) * decision.emitScale)),
    rw * 0.94, rh * 0.94, 'softGlow', 0, 0, 0, 0, 0, 0, 'outExpo',
    lv === 1 ? 0.78 : lv === 2 ? 0.78 : 0.85,
  ) || ok;
  if (lv >= 3) {
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.88, 1.02, 195, '#C65AE0', 3, rw * 0.76, rh * 0.76, 'softGlow', 40, 0, 0, 0, 0, 0, 'outExpo', 0.62) || ok;
  }
  if (!decision.useLiteRingShader && !host.rimFlowMuted) {
    const rimDur = lv === 1 ? Math.round(dur * 0.90) : dur;
    ok = emitSpawn(
      host, 'impact', 'rim', false, cx, cy, cx, cy, 1.10, 1.0, rimDur, color,
      Math.max(1, Math.ceil(6 * decision.emitScale)), rw, rh, undefined, 0, 0, 0, 0, 0, 0, 'outExpo',
      lv === 1 ? 0.88 : lv === 2 ? 0.92 : 1.0,
    ) || ok;
    if (lv >= 3) {
      ok = emitSpawn(host, 'impact', 'rim', false, cx, cy, cx, cy, 1.06, 1.0, Math.round(dur * 0.88), '#FFD036', 3, rw * 0.86, rh * 0.86, undefined, 70, 0, 0, 0, 0, 0, 'outExpo', 0.86) || ok;
    }
  } else {
    const fbDiam = Math.round(Math.max(rw, rh) * 1.06);
    ok = emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, Math.round(dur * 0.72), color, 2, fbDiam, fbDiam, undefined, 0, 0, 0, 0, 0, 0, 'outCubic', 0.78) || ok;
  }

  // Beat 2 (150–530ms): 烤釉扫光 + 对角热锋丝带（Lv1 单亮金带 / Lv2 鎏金双股平行 / Lv3 鎏金紫漆 X 型交叉双熨 + 外扩热浪环）
  ok = emitSpawn(
    host, 'overlay', 'sheen', false, cx, cy, cx, cy, 1.0, 1.0, 380, sheenCol,
    Math.max(1, Math.ceil(4 * decision.emitScale)), rw, rh, 'white', 150, 0, 0, 0, 0, 0, 'inOutSine',
    lv === 1 ? 0.80 : lv === 2 ? 0.82 : 0.85,
  ) || ok;
  if (lv === 1) {
    const w1 = Math.max(18, Math.min(24, Math.min(rw, rh) * 0.09));
    ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -14, 300, flashCol, ribSegs, w1, 155, 0.86) || ok;
  } else if (lv === 2) {
    ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -14, 320, '#FFF5D6', ribSegs, 24, 155, 0.86) || ok;
    ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -20, 310, '#E5A00D', ribSegs, 18, 197, 0.86) || ok;
  } else {
    ok = emitSpawn(host, 'overlay', 'sheen', false, cx, cy, cx, cy, 1.0, 1.0, 340, '#FFF8DC', 2, rw, rh, 'white', 245, 0, 0, 0, 0, 0, 'inOutSine', 0.88) || ok;
    ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -14, 320, '#FFF8DC', ribSegs, 30, 155, 0.92) || ok;
    ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -22, 305, '#8E3BB8', ribSegs, 20, 180, 0.88) || ok;
    ok = host.spawnRibbonArc(cx + rw * 0.42, cy - rh * 0.42, cx - rw * 0.42, cy + rh * 0.42, 14, 320, '#FFF8DC', ribSegs, 30, 235, 0.92) || ok;
    ok = host.spawnRibbonArc(cx + rw * 0.42, cy - rh * 0.42, cx - rw * 0.42, cy + rh * 0.42, 22, 305, '#8E3BB8', ribSegs, 20, 260, 0.88) || ok;
    if (!decision.skipSecondaryRing) {
      const waveDiam = Math.round(Math.max(rw, rh) * 1.32);
      const sealDiam = Math.round(Math.min(rw, rh) * 0.92);
      ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1, 1, 360, '#8E3BB8', 3, waveDiam, waveDiam, undefined, 210, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
      ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1, 1, 320, '#FFD036', 2, sealDiam, sealDiam, undefined, 280, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    }
  }

  // Beat 3 (280–680ms): 减雾提锐水彩热汽（确保归位豆子清晰透出）+ 封边星芒
  const basePuffs = lv === 3 ? 8 : lv === 2 ? 6 : 5;
  const puffCount = Math.max(2, Math.min(8, Math.round(basePuffs * decision.emitScale)));
  const puffSz = lv === 3 ? 68 : lv === 2 ? 66 : 64;
  const puffAlpha = lv === 3 ? 0.56 : lv === 2 ? 0.52 : 0.50;
  for (let i = 0; i < puffCount; i++) {
    const px = cx + (host.nextRand() - 0.5) * rw * 0.82;
    const py = cy + (host.nextRand() - 0.5) * rh * 0.65;
    const driftX = (host.nextRand() - 0.5) * 44;
    const riseY = -(52 + host.nextRand() * 48);
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      px, py, px + driftX, py + riseY,
      0.50, 1.12, 460 + Math.round(host.nextRand() * 120), steamCol,
      2, puffSz, puffSz, 'steamPuff', 280 + i * 32, 0,
      host.nextRand() * 360, (host.nextRand() - 0.5) * 35, 0, 0, 'outQuad', puffAlpha,
    ) || ok;
  }
  ok = host.spawnParticlePreset('iron-steam', cx, cy, steamCol, decision.emitScale * (lv === 3 ? 0.68 : lv === 2 ? 0.60 : 0.62)) || ok;
  const hx = rw * 0.45, hy = rh * 0.45;
  const cornerSz = lv === 3 ? 66 : lv === 2 ? 54 : 44;
  const cornerAlpha = lv === 3 ? 1.0 : lv === 2 ? 0.92 : 0.90;
  for (let i = 0; i < 4; i++) {
    const ox = i & 1 ? hx : -hx, oy = i & 2 ? hy : -hy;
    const diagDelay = lv === 2 ? (i === 0 || i === 3 ? 340 : 385) : 340 + i * 28;
    ok = emitSpawn(host, 'impact', 'particle', false, cx + ox, cy + oy, cx + ox, cy + oy - 16, 0.4, 1.05, 320, flashCol, 1, cornerSz, cornerSz, 'sparkle', diagDelay, 0, 0, 45, 0, 0, 'outCubic', cornerAlpha) || ok;
    if (lv >= 3) {
      ok = emitSpawn(host, 'impact', 'particle', false, cx + ox, cy + oy, cx + ox, cy + oy - 16, 0.4, 1.08, 320, '#C65AE0', 1, 48, 48, 'sparkle', diagDelay + 12, 0, 45, -45, 0, 0, 'outCubic', 1.0) || ok;
    }
  }
  if (lv >= 3) {
    const midCoords: readonly [number, number][] = [[0, -hy], [hx, 0], [0, hy], [-hx, 0]];
    for (let i = 0; i < 4; i++) {
      const [mx, my] = midCoords[i]!;
      ok = emitSpawn(host, 'impact', 'particle', false, cx + mx, cy + my, cx + mx, cy + my - 12, 0.4, 1.05, 300, '#FFD036', 1, 42, 42, 'sparkle', 385 + i * 24, 0, 45, 55, 0, 0, 'outCubic', 0.95) || ok;
    }
  }
  return ok;
}

/** 抖豆筛：按等级跨色相与构型分化（Lv1 素竹木 40% / Lv2 鎏金三波共振 70% / Lv3 鎏金紫漆旋风 6 弧+巨波+8 点星爆 100%） */
function dispatchRandomRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const cx = defaultCx(ev, host), cy = defaultCy(ev, host);
  const dur = Math.min(650, ev.durationMs > 0 ? ev.durationMs : 620);
  const rawDiam = ev.radiusPx > 20 ? ev.radiusPx * 2.08 : (ev.radiusPx > 0 ? ev.radiusPx * 92 : 300);
  const ringDiam = Math.max(220, Math.min(host.designW - 24, Math.round(rawDiam)));
  const pal = resolvePowerupGpuPalette('randomRestore', host.themeId);
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));
  const primary = lv === 1 ? pal.primaryHex : lv === 2 ? '#E5A00D' : '#8E3BB8';
  const secondary = lv === 1 ? pal.secondaryHex : lv === 2 ? '#F5C23B' : '#FFD036';
  const flash = lv === 1 ? pal.flashHex : lv === 2 ? '#FFF5CC' : '#FFF8DC';

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, 240, primary, 0, ringDiam, ringDiam);
  }
  let ok = false;
  // Beat 1 (0–210ms): 筛心微光 + 筛缘弧线（Lv1 素竹亮弧 / Lv2 鎏金双弧 / Lv3 6 道紫金旋风弧）
  ok = emitSpawn(
    host, 'impact', 'particle', false, cx, cy, cx, cy, 0.65, 1.15, 130, flash, 2,
    lv === 3 ? 160 : lv === 2 ? 120 : 96, lv === 3 ? 160 : lv === 2 ? 120 : 96,
    'softGlow', 0, 0, 0, 0, 0, 0, 'outQuad', lv === 3 ? 0.94 : lv === 2 ? 0.80 : 0.72,
  ) || ok;
  const rimR = ringDiam * 0.46;
  const rimSegs = decision.useLiteRingShader ? 5 : 6;
  const arcW = lv === 3 ? 28 : lv === 2 ? 22 : 16;
  const arcAlpha = lv === 3 ? 0.94 : lv === 2 ? 0.84 : 0.78;
  ok = host.spawnRibbonArc(cx - rimR, cy, cx + rimR, cy, -rimR * 0.55, 210, primary, rimSegs, arcW, 0, arcAlpha) || ok;
  ok = host.spawnRibbonArc(cx + rimR, cy, cx - rimR, cy, -rimR * 0.55, 210, secondary, rimSegs, arcW, 35, arcAlpha) || ok;
  if (lv >= 3) {
    const diagR = rimR * 0.78;
    ok = host.spawnRibbonArc(cx, cy - rimR, cx, cy + rimR, -rimR * 0.55, 220, flash, rimSegs, arcW, 45, 0.94) || ok;
    ok = host.spawnRibbonArc(cx, cy + rimR, cx, cy - rimR, -rimR * 0.55, 220, primary, rimSegs, arcW, 75, 0.94) || ok;
    ok = host.spawnRibbonArc(cx - diagR, cy - diagR, cx + diagR, cy + diagR, -rimR * 0.45, 220, secondary, rimSegs, 26, 58, 0.92) || ok;
    ok = host.spawnRibbonArc(cx + diagR, cy - diagR, cx - diagR, cy + diagR, rimR * 0.45, 220, flash, rimSegs, 26, 88, 0.92) || ok;
  }

  // Beat 2 (140–520ms): 固定尺寸极坐标共振波
  if (lv === 1) {
    ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.56), primary, Math.max(1, Math.ceil(4 * decision.emitScale)), ringDiam, ringDiam, undefined, 140, 0, 0, 0, 0, 0, 'outCubic', 0.82) || ok;
    if (!decision.useLiteRingShader && !decision.skipSecondaryRing) {
      ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.50), secondary, 2, Math.round(ringDiam * 0.66), Math.round(ringDiam * 0.66), undefined, 205, 0, 0, 0, 0, 0, 'outCubic', 0.68) || ok;
    }
  } else if (lv === 2) {
    const d1 = Math.min(host.designW - 18, Math.round(ringDiam * 1.04));
    ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.72), primary, Math.max(1, Math.ceil(6 * decision.emitScale)), d1, d1, undefined, 140, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    if (!decision.useLiteRingShader && !decision.skipSecondaryRing) {
      ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.68), secondary, 4, Math.round(ringDiam * 0.74), Math.round(ringDiam * 0.74), undefined, 200, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
      ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.56), flash, 2, Math.round(ringDiam * 0.48), Math.round(ringDiam * 0.48), undefined, 260, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    }
  } else {
    const d1 = Math.min(host.designW - 10, Math.round(ringDiam * 1.24));
    ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.78), primary, Math.max(1, Math.ceil(8 * decision.emitScale)), d1, d1, undefined, 140, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    if (!decision.useLiteRingShader && !decision.skipSecondaryRing) {
      ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.70), secondary, 5, Math.round(ringDiam * 0.92), Math.round(ringDiam * 0.92), undefined, 195, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
      ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.58), flash, 3, Math.round(ringDiam * 0.58), Math.round(ringDiam * 0.58), undefined, 250, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    }
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.5, 1.22, 280, flash, 2, 82, 82, 'sparkle', 165, 0, 0, 55, 0, 0, 'outExpo', 1.0) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.5, 1.18, 280, '#C65AE0', 1, 64, 64, 'sparkle', 175, 0, 45, -55, 0, 0, 'outExpo', 1.0) || ok;
  }
  ok = host.spawnParticlePreset('combo-burst', cx, cy, primary, decision.emitScale * (lv === 3 ? 1.25 : lv === 2 ? 0.88 : 0.62)) || ok;

  // Beat 3 (175–620ms): 3D 翻滚木花与金箔/紫金屑
  const baseChips = lv === 3 ? 12 : lv === 2 ? 9 : 5;
  const count = Math.max(2, Math.min(12, Math.round(baseChips * decision.emitScale)));
  const chipAlpha = lv === 3 ? 1.0 : lv === 2 ? 0.90 : 0.78;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + host.nextRand() * 0.45;
    const r0 = ringDiam * 0.34;
    const r1 = ringDiam * (0.48 + host.nextRand() * 0.20);
    const isWood = i % 2 === 0;
    const chipSz = lv === 1 ? 24 : lv === 2 ? 28 : (isWood ? 32 : 38);
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 - 18,
      0.55, 0.95, 420 + Math.round(host.nextRand() * 120),
      isWood ? secondary : primary, 2, chipSz, chipSz,
      isWood ? 'secondarySprite' : 'primarySprite',
      175 + i * 16, 0, host.nextRand() * 360, (host.nextRand() - 0.5) * 260,
      3.5 + host.nextRand() * 2.0, 110, 'outCubic', chipAlpha,
    ) || ok;
  }
  if (lv >= 2) {
    const sparkCount = lv === 3 ? 8 : 4;
    const sparkSz = lv === 3 ? 36 : 32;
    const sparkAlpha = lv === 3 ? 1.0 : 0.92;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + Math.PI * 0.25;
      ok = emitSpawn(host, 'impact', 'particle', false, cx + Math.cos(ang) * rimR, cy + Math.sin(ang) * rimR, cx + Math.cos(ang) * (rimR + 22), cy + Math.sin(ang) * (rimR + 22), 0.45, 1.08, 290, flash, 1, sparkSz, sparkSz, 'sparkle', 215 + i * 20, 0, 45, 65, 0, 0, 'outCubic', sparkAlpha) || ok;
    }
  }
  return ok;
}

/** 扫豆刷：按等级跨色相与构型分化（Lv1 素竹木 40% / Lv2 鎏金高对比长回锋 70% / Lv3 鎏金紫漆双锋+贴盘双环+冲天紫金弧 100%） */
function dispatchTrayRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.78;
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));
  const sakura = host.themeId === 'window-sakura';
  const flash = lv === 1 ? '#EFE0C8' : lv === 2 ? '#FFF2B2' : '#FFF8DC';
  const mainCol = lv === 1 ? '#C5A27C' : lv === 2 ? '#E5A00D' : '#FFD036';
  const deepStroke = sakura ? '#D95C86' : lv === 1 ? '#B28A62' : lv === 2 ? '#B56808' : '#8E3BB8';

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, sx, sy, sx, sy, 1, 1, 200, mainCol, 0, 160, 160);
  }
  let ok = false;
  const spanHalf = ev.rectW > 10 ? ev.rectW * 0.5 : 170;
  const leftX = sx - spanHalf;
  const rightX = sx + spanHalf;
  const segs = decision.useLiteRingShader ? 6 : 8;
  const moteCount = lv === 3 ? 10 : lv === 2 ? 7 : 4;
  const presetScale = lv === 3 ? 1.05 : lv === 2 ? 0.78 : 0.36;
  const gustRiseBase = lv === 3 ? 215 : lv === 2 ? 175 : 98;
  const gustAlpha = lv === 3 ? 0.86 : lv === 2 ? 0.78 : 0.34;

  // Beat 1: 横扫起铲+右端上挑收锋（保留 240, 0 契约；Lv2/Lv3 显著延长并加深对比）
  const wA = lv === 3 ? 66 : lv === 2 ? 54 : 22;
  const wB = lv === 3 ? 76 : lv === 2 ? 64 : 26;
  const wC = lv === 3 ? 34 : lv === 2 ? 28 : 12;
  const dA = lv === 3 ? 310 : lv === 2 ? 290 : 240;
  const dB = lv === 3 ? 300 : lv === 2 ? 285 : 225;
  const dC = lv === 3 ? 285 : lv === 2 ? 265 : 215;
  ok = host.spawnRibbonArc(leftX - 18, sy + 6, rightX + 30, sy - 42, -22, dA, flash, segs, wA, 0, lv === 3 ? 0.96 : lv === 2 ? 0.94 : 0.46) || ok;
  ok = host.spawnRibbonArc(leftX - 12, sy + 10, rightX + 22, sy - 32, -26, dB, mainCol, segs, wB, 14, lv === 3 ? 0.94 : lv === 2 ? 0.92 : 0.44) || ok;
  ok = host.spawnRibbonArc(leftX - 4, sy + 14, rightX + 14, sy - 22, -20, dC, deepStroke, segs, wC, 28, lv === 3 ? 0.92 : lv === 2 ? 0.86 : 0.42) || ok;
  if (lv >= 3) {
    ok = host.spawnRibbonArc(leftX - 24, sy - 6, rightX + 36, sy - 56, -24, 310, '#FFF8DC', segs, 48, 30, 0.96) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, sx, sy, sx, sy, 0.85, 1.18, 260, '#FFF8DC', 2, 220, 94, 'softGlow', 18, 0, 0, 0, 0, 0, 'outExpo', 0.86) || ok;
    if (!decision.useLiteRingShader && !host.rimFlowMuted) {
      ok = emitSpawn(host, 'impact', 'rim', false, sx, sy, sx, sy, 1.04, 1.0, 340, '#8E3BB8', 3, spanHalf * 2 + 24, 86, undefined, 10, 0, 0, 0, 0, 0, 'outExpo', 0.88) || ok;
    }
  }

  for (let i = 0; i < moteCount; i++) {
    const u = i / Math.max(1, moteCount - 1);
    const mx = leftX + (rightX - leftX) * u;
    const sz = lv === 1 ? 11 : lv === 2 ? 17 : (i % 2 === 0 ? 22 : 18);
    const rotVel = lv === 3 ? (i % 2 === 0 ? 220 : -220) : (i % 2 === 0 ? 1 : -1) * 140;
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      mx, sy, mx + 26 + (lv >= 2 ? (i % 2 === 0 ? 8 : -6) : 0), sy - (58 + (lv - 1) * 16),
      0.95, 0.4, 240 + (lv - 1) * 24, i % 2 === 0 ? deepStroke : (lv === 3 ? '#FFD036' : flash), 1, sz, sz,
      i % 2 === 0 ? 'primarySprite' : 'sparkle', 14 + i * Math.max(15, 26 - (lv - 1) * 4), 12,
      30 + i * 32, rotVel, 0, 0, 'outQuad', lv === 3 ? 0.96 : lv === 2 ? 0.90 : 0.50,
    ) || ok;
  }

  // 右端刷尖收锋星芒（收回托盘右端最后一颗豆子上方，避免脱槽悬空）
  const tipX = rightX - 8;
  const tipY = sy - 18;
  const tipSz = lv === 3 ? 50 : lv === 2 ? 38 : 16;
  const tipAlpha = lv === 3 ? 1.0 : lv === 2 ? 0.96 : 0.50;
  ok = emitSpawn(host, 'impact', 'particle', false, tipX, tipY, tipX + 6, tipY - 10, 0.55, 1.18, 220, flash, 1, tipSz, tipSz, 'sparkle', lv >= 2 ? 145 : 150, 0, 0, 65, 0, 0, 'outExpo', tipAlpha) || ok;
  if (lv === 2) {
    ok = emitSpawn(host, 'impact', 'particle', false, tipX - 18, tipY - 22, tipX - 12, tipY - 32, 0.45, 1.10, 220, '#FFE066', 1, 26, 26, 'sparkle', 180, 0, 45, -55, 0, 0, 'outExpo', 0.96) || ok;
  } else if (lv >= 3) {
    ok = emitSpawn(host, 'impact', 'particle', false, tipX, tipY, tipX + 6, tipY - 10, 0.5, 1.18, 220, '#C65AE0', 1, 38, 38, 'sparkle', 155, 0, 45, -65, 0, 0, 'outExpo', 1.0) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, tipX - 18, tipY - 24, tipX - 12, tipY - 34, 0.45, 1.10, 215, '#FFD036', 1, 30, 30, 'sparkle', 185, 0, 0, -55, 0, 0, 'outExpo', 0.96) || ok;
    if (!decision.skipSecondaryRing) {
      ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, tipX, tipY, tipX, tipY, 1, 1, 280, '#8E3BB8', 2, 168, 168, undefined, 140, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
      ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, tipX, tipY, tipX, tipY, 1, 1, 245, '#FFD036', 1, 118, 118, undefined, 175, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    }
  }

  // Lv2/Lv3 高对比二段冲天回锋（延长至 350–360ms 并加承色深轮廓，1× 原速一眼跃向盘面）
  if (lv === 2) {
    ok = host.spawnRibbonArc(sx + spanHalf * 0.08, sy - 6, rightX + 26, sy - 220, -24, 350, '#C87A08', segs, 46, 110, 0.94) || ok;
    ok = host.spawnRibbonArc(sx + spanHalf * 0.14, sy - 4, rightX + 18, sy - 200, -18, 340, '#FFE066', decision.useLiteRingShader ? 5 : 6, 24, 132, 0.92) || ok;
  } else if (lv >= 3) {
    ok = host.spawnRibbonArc(sx + spanHalf * 0.04, sy - 6, rightX + 34, sy - 290, -28, 360, '#8E3BB8', segs, 48, 108, 0.96) || ok;
    ok = host.spawnRibbonArc(sx + spanHalf * 0.12, sy - 4, rightX + 24, sy - 265, -20, 350, '#FFD036', segs, 32, 132, 0.94) || ok;
  }
  ok = host.spawnParticlePreset('impact', sx, sy, mainCol, decision.emitScale * presetScale) || ok;

  // Beat 2: 贴着托盘上沿向上扬起的短风弧
  const breezeCount = decision.useLiteRingShader ? 2 : 3;
  const startXs = breezeCount === 2
    ? [leftX + spanHalf * 0.3, rightX - spanHalf * 0.3]
    : [leftX + spanHalf * 0.25, sx, rightX - spanHalf * 0.25];
  const gustCenterW = lv === 3 ? 32 : lv === 2 ? 26 : 12;
  const gustSideW = lv === 3 ? 24 : lv === 2 ? 20 : 9;
  for (let i = 0; i < startXs.length; i++) {
    const bx = startXs[i]!;
    const mid = (startXs.length - 1) * 0.5;
    const d = i - mid;
    const col = i % 2 === 0 ? (lv === 3 ? '#8E3BB8' : lv === 2 ? '#D98F0B' : mainCol) : (lv === 2 ? '#FFE066' : flash);
    const w = Math.abs(d) < 0.1 ? gustCenterW : gustSideW;
    const rise = gustRiseBase + (i % 2) * 14;
    ok = host.spawnRibbonArc(
      bx, sy - 8, bx + 34 + d * 22, sy - rise,
      24, lv === 1 ? 210 : 280, col, decision.useLiteRingShader ? 5 : 6, w, 42 + i * 32, gustAlpha,
    ) || ok;
  }
  return ok;
}

/** 定格沙漏（严格冷色系锁定）：按等级分化（Lv1 素淡青瓷 40% / Lv2 翡翠碧青双彗星 70% / Lv3 深渊冰蓝+极光冰白三彗星三重冰裂 100%） */
function dispatchHourglass(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.82;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.88;
  const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : host.designW * 0.5;
  const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : 120;
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 680);
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));
  const primary = lv === 1 ? '#8EC5B9' : lv === 2 ? '#22B5A0' : '#1E88E5';
  const secondary = lv === 1 ? '#A7D8CE' : lv === 2 ? '#55D6C8' : '#29B6F6';
  const iceWhite = lv === 1 ? '#DFF4F0' : lv === 2 ? '#E6FBF8' : '#F2FEFF';

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ringFrost', true, tx, ty, tx, ty, 1, 1, 260, primary, 0, 320, 320);
  }
  host.markFullscreenOverdraw();
  let ok = false;
  // Beat 1: 冷色彗星丝带 + 沿途六棱冰晶
  const segs = decision.useLiteRingShader ? 6 : 8;
  const cometW = lv === 3 ? 34 : lv === 2 ? 26 : 14;
  ok = host.spawnRibbonArc(sx, sy, tx, ty, -110, Math.round(dur * 0.44), primary, segs, cometW, 0, lv === 3 ? 0.94 : lv === 2 ? 0.85 : 0.52) || ok;
  if (lv >= 2) {
    ok = host.spawnRibbonArc(sx, sy, tx, ty, -70, Math.round(dur * 0.44), secondary, segs, lv === 3 ? 24 : 18, 28, lv === 3 ? 0.90 : 0.82) || ok;
  }
  if (lv >= 3) {
    ok = host.spawnRibbonArc(sx, sy, tx, ty, -142, Math.round(dur * 0.44), iceWhite, segs, 18, 48, 0.94) || ok;
  }
  const trailCount = lv === 3 ? 8 : lv === 2 ? 6 : 3;
  const trailAlpha = lv === 3 ? 0.96 : lv === 2 ? 0.84 : 0.50;
  for (let i = 0; i < trailCount; i++) {
    const t = 0.2 + (i / Math.max(1, trailCount - 1)) * 0.65;
    const fx = sx + (tx - sx) * t + (host.nextRand() - 0.5) * 36;
    const fy = sy + (ty - sy) * t + (host.nextRand() - 0.5) * 36;
    const cSz = lv === 1 ? 26 : lv === 2 ? 42 : 44 + (i % 3) * 5;
    const cCol = lv === 3 && i % 2 === 1 ? iceWhite : secondary;
    ok = emitSpawn(host, 'impact', 'particle', false, fx, fy, fx + (host.nextRand() - 0.5) * 28, fy + 26, 0.5, 0.92, 440, cCol, 2, cSz, cSz, 'frostCrystal', Math.round(t * 200), 0, host.nextRand() * 180, (host.nextRand() - 0.5) * 90, 0, 0, 'outQuad', trailAlpha) || ok;
  }

  // Beat 2a: 抵顶星核（Lv1 单小星 / Lv2 碧青双星 / Lv3 8 点极光冰白巨星爆+柔晕）+ 顶环 Worley 冰裂扩散环
  if (lv === 1) {
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.6, 1.15, 210, iceWhite, 1, 64, 64, 'sparkle', 230, 0, 0, 35, 0, 0, 'outExpo', 0.55) || ok;
    ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, 420, primary, Math.max(1, Math.ceil(5 * decision.emitScale)), 440, 440, undefined, 240, 0, 0, 0, 0, 0, 'outCubic', 0.65) || ok;
  } else if (lv === 2) {
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.6, 1.25, 220, iceWhite, 2, 108, 108, 'sparkle', 230, 0, 0, 45, 0, 0, 'outExpo', 0.92) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.5, 1.15, 210, secondary, 1, 80, 80, 'sparkle', 265, 0, 45, -55, 0, 0, 'outExpo', 0.92) || ok;
    ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, dur, primary, Math.max(1, Math.ceil(10 * decision.emitScale)), 620, 620, undefined, 240, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
  } else {
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.7, 1.2, 260, secondary, 2, 180, 180, 'softGlow', 225, 0, 0, 0, 0, 0, 'outExpo', 0.85) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.6, 1.32, 240, iceWhite, 2, 148, 148, 'sparkle', 230, 0, 0, 45, 0, 0, 'outExpo', 1.0) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.5, 1.24, 240, secondary, 2, 114, 114, 'sparkle', 248, 0, 45, -55, 0, 0, 'outExpo', 1.0) || ok;
    ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, dur, primary, Math.max(1, Math.ceil(12 * decision.emitScale)), 700, 700, undefined, 240, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    if (!decision.skipSecondaryRing) {
      ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, 420, iceWhite, 4, 320, 320, undefined, 258, 0, 0, 0, 0, 0, 'outCubic', 1.0) || ok;
    }
  }

  // Beat 2b: 全盘覆盖固定尺寸冷色冰霜波（确保横扫整块棋盘与托盘）
  const baseFullDiam = Math.round(Math.max(host.designW * 1.48, host.designH * 0.96));
  const fullDiam = lv === 3 ? Math.round(baseFullDiam * 1.08) : baseFullDiam;
  const fullDur = lv === 1 ? 420 : lv === 2 ? Math.max(620, dur) : 740;
  ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, host.designW * 0.5, host.designH * 0.46, host.designW * 0.5, host.designH * 0.46, 1.0, 1.0, fullDur, secondary, Math.max(1, Math.ceil((lv === 1 ? 4 : 6) * decision.emitScale)), fullDiam, fullDiam, undefined, 285, 0, 0, 0, 0, 0, 'outCubic', lv === 1 ? 0.52 : 1.0) || ok;

  // Beat 3: 屏幕边缘霜纹流光框 + 盘面缓漂六棱冰晶
  const rimDur = lv === 3 ? 1350 : lv === 2 ? 1100 : 720;
  if (!decision.useLiteRingShader && host.allowRimFlow) {
    ok = emitSpawn(host, 'overlay', 'rimFrost', false, host.designW * 0.5, host.designH * 0.5, host.designW * 0.5, host.designH * 0.5, 1.0, 1.0, rimDur, primary, 4, host.designW - 24, host.designH - 24, undefined, 320, 0, 0, 0, 0, 0, 'inOutSine', lv === 1 ? 0.44 : lv === 2 ? 0.82 : 1.0) || ok;
    if (lv >= 3) {
      ok = emitSpawn(host, 'overlay', 'rimFrost', false, host.designW * 0.5, host.designH * 0.5, host.designW * 0.5, host.designH * 0.5, 0.96, 0.96, 1100, iceWhite, 2, host.designW - 56, host.designH - 56, undefined, 360, 0, 0, 0, 0, 0, 'inOutSine', 0.72) || ok;
    }
  }
  const crystalPts: readonly [number, number][] = [
    [0.16, 0.28], [0.84, 0.28], [0.16, 0.68], [0.84, 0.68],
    [0.12, 0.48], [0.88, 0.48], [0.50, 0.22], [0.50, 0.74],
  ];
  const crystalCount = lv === 3 ? 8 : lv === 2 ? 6 : 4;
  const crystalAlpha = lv === 3 ? 0.96 : lv === 2 ? 0.86 : 0.50;
  for (let i = 0; i < crystalCount; i++) {
    const [fx, fy] = crystalPts[i]!;
    const cx = host.designW * fx;
    const cy = host.designH * fy;
    const sz = lv === 1 ? 28 : lv === 2 ? 46 : 50 + (i % 3) * 7;
    const cCol = lv === 3 && i % 2 === 1 ? iceWhite : secondary;
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx + (i & 1 ? -14 : 14), cy + 28, 0.55, 0.98, lv === 3 ? 660 : lv === 2 ? 560 : 420, cCol, 1, sz, sz, 'frostCrystal', 340 + i * 35, 0, i * 45, (i & 1 ? -1 : 1) * 55, 0, 0, 'inOutSine', crystalAlpha) || ok;
  }
  ok = host.spawnParticlePreset('color-wave', tx, ty, primary, decision.emitScale * (lv === 3 ? 1.35 : lv === 2 ? 1.05 : 0.55)) || ok;
  return ok;
}

/** 统一分发四道具 GPU 三拍器物化爆发效果（零分配、零抛错）。 */
export function dispatchPowerupGpuFx(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  if (!decision.allowed || !isVfxPowerupKind(ev.powerupKind)) return false;
  switch (ev.powerupKind) {
    case 'windowRestore': return dispatchWindowRestore(ev, host, decision);
    case 'randomRestore': return dispatchRandomRestore(ev, host, decision);
    case 'trayRestore': return dispatchTrayRestore(ev, host, decision);
    case 'hourglass': return dispatchHourglass(ev, host, decision);
  }
}
