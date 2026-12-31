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
  return host.spawnSlot(s);
}

function defaultCx(ev: VfxEmitEvent, host: PowerupGpuFxHost): number {
  return ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
}

function defaultCy(ev: VfxEmitEvent, host: PowerupGpuFxHost): number {
  return ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.52;
}

/** 熨贴片：按等级分化（Lv1 基础暖铜熨斗 / Lv2 鎏金双锋 / Lv3 大师 X 型交叉正反复熨+烤釉收官环+8 点星芒） */
function dispatchWindowRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('windowRestore', host.themeId);
  const cx = defaultCx(ev, host), cy = defaultCy(ev, host);
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 650);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
  const rw = ev.rectW > 20 ? ev.rectW : 260;
  const rh = ev.rectH > 20 ? ev.rectH : 260;
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, 260, color, 0, Math.max(rw, rh), Math.max(rw, rh));
  }
  let ok = false;
  // Beat 1 (0–180ms): 贴合窗口的暖光接触闪 + 暖铜压框（1.10 → 1.00 利落压实）
  ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.94, 1.04, 180, pal.flashHex, Math.max(1, Math.ceil(4 * decision.emitScale)), rw * 0.94, rh * 0.94, 'softGlow', 0, 0, 0, 0, 0, 0, 'outExpo') || ok;
  if (lv >= 3) {
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.88, 1.02, 190, pal.primaryHex, 2, rw * 0.72, rh * 0.72, 'softGlow', 45, 0, 0, 0, 0, 0, 'outExpo') || ok;
  }
  if (!decision.useLiteRingShader && !host.rimFlowMuted) {
    ok = emitSpawn(host, 'impact', 'rim', false, cx, cy, cx, cy, 1.10, 1.0, dur, color, Math.max(1, Math.ceil(6 * decision.emitScale)), rw, rh, undefined, 0, 0, 0, 0, 0, 0, 'outExpo') || ok;
  }
  // Beat 2 (150–530ms): 烤釉斜向热浪扫光 + 对角热锋丝带（Lv2 双股 / Lv3 X 型交叉正反双熨+烤釉收官环）
  ok = emitSpawn(host, 'overlay', 'sheen', false, cx, cy, cx, cy, 1.0, 1.0, 380, pal.primaryHex, Math.max(1, Math.ceil(4 * decision.emitScale)), rw, rh, 'white', 150, 0, 0, 0, 0, 0, 'inOutSine') || ok;
  const ribSegs = decision.useLiteRingShader ? 5 : 6;
  const ribW = Math.max(18, Math.min(30, Math.min(rw, rh) * 0.11));
  ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -14, 320, pal.flashHex, ribSegs, ribW, 155, 0.72) || ok;
  if (lv === 2) {
    ok = host.spawnRibbonArc(cx - rw * 0.42, cy - rh * 0.42, cx + rw * 0.42, cy + rh * 0.42, -20, 310, color, ribSegs, Math.round(ribW * 0.78), 197, 0.78) || ok;
  } else if (lv >= 3) {
    ok = host.spawnRibbonArc(cx + rw * 0.42, cy - rh * 0.42, cx - rw * 0.42, cy + rh * 0.42, 14, 310, pal.flashHex, ribSegs, ribW, 245, 0.86) || ok;
    ok = emitSpawn(host, 'overlay', 'sheen', false, cx, cy, cx, cy, 1.0, 1.0, 340, pal.flashHex, 2, rw, rh, 'white', 255, 0, 0, 0, 0, 0, 'inOutSine') || ok;
    if (!decision.skipSecondaryRing) {
      const sealDiam = Math.round(Math.min(rw, rh) * 0.92);
      ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1, 1, 320, color, 2, sealDiam, sealDiam, undefined, 280, 0, 0, 0, 0, 0, 'outCubic') || ok;
    }
  }
  // Beat 3 (280–680ms): 压后水彩热汽缓升 + 封边星芒（Lv1 44px / Lv2 56px 错拍 / Lv3 64px+四边铆钉星）
  const basePuffs = lv === 3 ? 8 : lv === 2 ? 7 : 5;
  const puffCount = Math.max(2, Math.min(8, Math.round(basePuffs * decision.emitScale)));
  for (let i = 0; i < puffCount; i++) {
    const px = cx + (host.nextRand() - 0.5) * rw * 0.82;
    const py = cy + (host.nextRand() - 0.5) * rh * 0.65;
    const driftX = (host.nextRand() - 0.5) * 44;
    const riseY = -(52 + host.nextRand() * 48);
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      px, py, px + driftX, py + riseY,
      0.55, 1.25, 480 + Math.round(host.nextRand() * 140), pal.secondaryHex,
      2, 88, 88, 'steamPuff', 280 + i * 32, 0,
      host.nextRand() * 360, (host.nextRand() - 0.5) * 35, 0, 0, 'outQuad',
    ) || ok;
  }
  ok = host.spawnParticlePreset('iron-steam', cx, cy, pal.secondaryHex, decision.emitScale * (lv === 3 ? 1.2 : lv === 2 ? 1.08 : 1.0)) || ok;
  const hx = rw * 0.45, hy = rh * 0.45;
  const cornerSz = lv === 3 ? 64 : lv === 2 ? 56 : 44;
  for (let i = 0; i < 4; i++) {
    const ox = i & 1 ? hx : -hx, oy = i & 2 ? hy : -hy;
    const diagDelay = lv === 2 ? (i === 0 || i === 3 ? 340 : 385) : 340 + i * 28;
    ok = emitSpawn(host, 'impact', 'particle', false, cx + ox, cy + oy, cx + ox, cy + oy - 16, 0.4, 1.05, 320, pal.flashHex, 1, cornerSz, cornerSz, 'sparkle', diagDelay, 0, 0, 45, 0, 0, 'outCubic') || ok;
  }
  if (lv >= 3) {
    const midCoords: readonly [number, number][] = [[0, -hy], [hx, 0], [0, hy], [-hx, 0]];
    for (let i = 0; i < 4; i++) {
      const [mx, my] = midCoords[i]!;
      ok = emitSpawn(host, 'impact', 'particle', false, cx + mx, cy + my, cx + mx, cy + my - 12, 0.4, 1.0, 290, pal.flashHex, 1, 38, 38, 'sparkle', 385 + i * 24, 0, 45, 55, 0, 0, 'outCubic') || ok;
    }
  }
  return ok;
}

/** 抖豆筛：按等级分化（Lv1 双弧+双波 / Lv2 三波共振+4 闪星 / Lv3 四段旋筛+大主星+12 精微屑） */
function dispatchRandomRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('randomRestore', host.themeId);
  const cx = defaultCx(ev, host), cy = defaultCy(ev, host);
  const dur = Math.min(650, ev.durationMs > 0 ? ev.durationMs : 620);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
  const rawDiam = ev.radiusPx > 20 ? ev.radiusPx * 2.08 : (ev.radiusPx > 0 ? ev.radiusPx * 92 : 300);
  const ringDiam = Math.max(220, Math.min(host.designW - 24, Math.round(rawDiam)));
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, 240, color, 0, ringDiam, ringDiam);
  }
  let ok = false;
  // Beat 1 (0–210ms): 轻颤微光 + 竹金筛缘弧线抖动蓄力（Lv3 四段十字旋筛蓄力）
  ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.65, 1.15, 130, pal.flashHex, 2, 110, 110, 'softGlow', 0, 0, 0, 0, 0, 0, 'outQuad') || ok;
  const rimR = ringDiam * 0.46;
  const rimSegs = decision.useLiteRingShader ? 5 : 6;
  const arcW = lv === 3 ? 22 : lv === 2 ? 19 : 16;
  ok = host.spawnRibbonArc(cx - rimR, cy, cx + rimR, cy, -rimR * 0.55, 210, color, rimSegs, arcW, 0, 0.76) || ok;
  ok = host.spawnRibbonArc(cx + rimR, cy, cx - rimR, cy, -rimR * 0.55, 210, pal.secondaryHex, rimSegs, arcW, 35, 0.76) || ok;
  if (lv >= 3) {
    ok = host.spawnRibbonArc(cx, cy - rimR, cx, cy + rimR, -rimR * 0.55, 210, pal.flashHex, rimSegs, arcW, 52, 0.80) || ok;
    ok = host.spawnRibbonArc(cx, cy + rimR, cx, cy - rimR, -rimR * 0.55, 210, color, rimSegs, arcW, 84, 0.80) || ok;
  }
  // Beat 2 (140–520ms): 固定尺寸极坐标竹金共振波（Lv2/Lv3 追加第三层细金内环）
  ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.72), color, Math.max(1, Math.ceil(6 * decision.emitScale)), ringDiam, ringDiam, undefined, 140, 0, 0, 0, 0, 0, 'outCubic') || ok;
  if (!decision.useLiteRingShader && !decision.skipSecondaryRing) {
    ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.68), pal.secondaryHex, 4, Math.round(ringDiam * 0.70), Math.round(ringDiam * 0.70), undefined, 205, 0, 0, 0, 0, 0, 'outCubic') || ok;
    if (lv >= 2) {
      ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.54), pal.flashHex, 2, Math.round(ringDiam * 0.46), Math.round(ringDiam * 0.46), undefined, 265, 0, 0, 0, 0, 0, 'outCubic') || ok;
    }
  }
  if (lv >= 3) {
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.5, 1.15, 260, pal.flashHex, 1, 54, 54, 'sparkle', 165, 0, 45, 55, 0, 0, 'outExpo') || ok;
  }
  ok = host.spawnParticlePreset('combo-burst', cx, cy, pal.primaryHex, decision.emitScale * (lv === 3 ? 0.95 : lv === 2 ? 0.85 : 0.72)) || ok;
  // Beat 3 (175–620ms): 收精至 26–32px 的精致微距 3D 翻滚木花与金箔
  const baseChips = lv === 3 ? 12 : lv === 2 ? 9 : 6;
  const count = Math.max(2, Math.min(12, Math.round(baseChips * decision.emitScale)));
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + host.nextRand() * 0.45;
    const r0 = ringDiam * 0.34;
    const r1 = ringDiam * (0.48 + host.nextRand() * 0.20);
    const isWood = i % 2 === 0;
    const chipSz = isWood ? 26 : (lv === 3 ? 32 : 28);
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 - 18,
      0.55, 0.95, 420 + Math.round(host.nextRand() * 120),
      isWood ? pal.secondaryHex : pal.primaryHex, 2, chipSz, chipSz,
      isWood ? 'secondarySprite' : 'primarySprite',
      175 + i * 16, 0, host.nextRand() * 360, (host.nextRand() - 0.5) * 260,
      3.5 + host.nextRand() * 2.0, 110, 'outCubic',
    ) || ok;
  }
  if (lv >= 2) {
    const sparkSz = lv === 3 ? 30 : 24;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      ok = emitSpawn(host, 'impact', 'particle', false, cx + Math.cos(ang) * rimR, cy + Math.sin(ang) * rimR, cx + Math.cos(ang) * (rimR + 18), cy + Math.sin(ang) * (rimR + 18), 0.45, 1.05, 280, pal.flashHex, 1, sparkSz, sparkSz, 'sparkle', 220 + i * 26, 0, 45, 65, 0, 0, 'outCubic') || ok;
    }
  }
  return ok;
}

/** 扫豆刷：按等级分化（Lv1 基础竹木刷 / Lv2 精工金边刷+二段回锋 / Lv3 大师流金双锋+刷尖定音环） */
function dispatchTrayRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('trayRestore', host.themeId);
  const deepStroke = host.themeId === 'window-sakura' ? '#D95C86' : '#B86928';
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.78;
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, sx, sy, sx, sy, 1, 1, 200, color, 0, 160, 160);
  }
  let ok = false;
  const spanHalf = ev.rectW > 10 ? ev.rectW * 0.5 : 170;
  const leftX = sx - spanHalf;
  const rightX = sx + spanHalf;
  const segs = decision.useLiteRingShader ? 6 : 8;
  const widthMul = lv === 3 ? 1.28 : lv === 2 ? 1.16 : 1.0;
  const moteCount = lv === 3 ? 9 : lv === 2 ? 7 : 5;
  const presetScale = lv === 3 ? 0.72 : lv === 2 ? 0.64 : 0.55;
  const gustRiseBase = lv === 3 ? 178 : lv === 2 ? 160 : 142;
  const gustAlpha = lv === 3 ? 0.70 : lv === 2 ? 0.64 : 0.56;

  // Beat 1 (0–245ms): 三层横扫起铲+右端上挑收锋（Lv1 基线 / Lv2 加实+双星+回锋 / Lv3 双锋复刷+暖金底晕+刷尖定音环）
  ok = host.spawnRibbonArc(leftX - 18, sy + 6, rightX + 34, sy - 44, -22, 240, pal.flashHex, segs, Math.round(46 * widthMul), 0, 0.94) || ok;
  ok = host.spawnRibbonArc(leftX - 12, sy + 10, rightX + 26, sy - 34, -26, 235, color, segs, Math.round(54 * widthMul), 14, 0.88) || ok;
  ok = host.spawnRibbonArc(leftX - 4, sy + 14, rightX + 18, sy - 24, -20, 220, deepStroke, segs, Math.round(22 * widthMul), 28, 0.82) || ok;
  if (lv >= 3) {
    ok = host.spawnRibbonArc(leftX - 24, sy - 4, rightX + 44, sy - 58, -24, 230, pal.flashHex, segs, 36, 32, 0.92) || ok;
    ok = emitSpawn(host, 'impact', 'particle', false, sx, sy, sx, sy, 0.85, 1.15, 210, pal.flashHex, 1, 156, 72, 'softGlow', 20, 0, 0, 0, 0, 0, 'outExpo') || ok;
  }
  for (let i = 0; i < moteCount; i++) {
    const u = i / Math.max(1, moteCount - 1);
    const mx = leftX + (rightX - leftX) * u;
    const sz = i % 2 === 0 ? (lv === 3 ? 18 : 16) : 12;
    const rotVel = lv === 3 ? (i % 2 === 0 ? 220 : -220) : (i % 2 === 0 ? 1 : -1) * 140;
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      mx, sy, mx + 26 + (lv >= 2 ? (i % 2 === 0 ? 8 : -6) : 0), sy - (58 + (lv - 1) * 10),
      0.95, 0.4, 225 + (lv - 1) * 15, i % 2 === 0 ? deepStroke : pal.flashHex, 1, sz, sz,
      i % 2 === 0 ? 'primarySprite' : 'sparkle', 14 + i * Math.max(16, 26 - (lv - 1) * 4), 12,
      30 + i * 32, rotVel, 0, 0, 'outQuad',
    ) || ok;
  }
  // 右端刷尖收锋星芒（Lv1 单星 / Lv2 错拍双星 / Lv3 大主星+双星+刷尖紧凑定音环）
  const tipSz = lv === 3 ? 34 : lv === 2 ? 28 : 24;
  ok = emitSpawn(host, 'impact', 'particle', false, rightX + 24, sy - 38, rightX + 32, sy - 48, 0.55, 1.15, 190, pal.flashHex, 1, tipSz, tipSz, 'sparkle', lv >= 2 ? 145 : 150, 0, 45, 65, 0, 0, 'outExpo') || ok;
  if (lv >= 2) {
    ok = emitSpawn(host, 'impact', 'particle', false, rightX + 4, sy - 54, rightX + 12, sy - 64, 0.45, 1.05, 185, pal.flashHex, 1, lv === 3 ? 22 : 20, lv === 3 ? 22 : 20, 'sparkle', 185, 0, 0, -55, 0, 0, 'outExpo') || ok;
  }
  if (lv >= 3 && !decision.skipSecondaryRing) {
    ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, rightX + 24, sy - 38, rightX + 24, sy - 38, 1, 1, 240, color, 1, 120, 120, undefined, 145, 0, 0, 0, 0, 0, 'outCubic') || ok;
  }
  // Lv2/Lv3 二段回锋（呼应 Lv2 +4 / Lv3 +8 额外尾扫豆）
  if (lv === 2) {
    ok = host.spawnRibbonArc(sx + spanHalf * 0.1, sy - 6, rightX + 46, sy - 118, -18, 215, pal.flashHex, decision.useLiteRingShader ? 5 : 6, 34, 120, 0.84) || ok;
  } else if (lv >= 3) {
    ok = host.spawnRibbonArc(sx + spanHalf * 0.05, sy - 6, rightX + 54, sy - 142, -22, 230, pal.flashHex, segs, 38, 115, 0.90) || ok;
    ok = host.spawnRibbonArc(sx + spanHalf * 0.12, sy - 4, rightX + 44, sy - 128, -16, 215, color, decision.useLiteRingShader ? 5 : 6, 26, 138, 0.82) || ok;
  }
  ok = host.spawnParticlePreset('impact', sx, sy, pal.secondaryHex, decision.emitScale * presetScale) || ok;
  // Beat 2 (42–290ms): 贴着托盘上沿向上扬起即散开的短风弧（不指盘面质心/花茎）
  const breezeCount = decision.useLiteRingShader ? 2 : 3;
  const startXs = breezeCount === 2
    ? [leftX + spanHalf * 0.3, rightX - spanHalf * 0.3]
    : [leftX + spanHalf * 0.25, sx, rightX - spanHalf * 0.25];
  for (let i = 0; i < startXs.length; i++) {
    const bx = startXs[i]!;
    const mid = (startXs.length - 1) * 0.5;
    const d = i - mid;
    const col = i % 2 === 0 ? color : pal.secondaryHex;
    const w = Math.abs(d) < 0.1 ? Math.round(24 * widthMul) : Math.round(18 * widthMul);
    const rise = gustRiseBase + (i % 2) * 14;
    ok = host.spawnRibbonArc(
      bx, sy - 8, bx + 34 + d * 22, sy - rise,
      24, 230, col, decision.useLiteRingShader ? 5 : 6, w, 42 + i * 32, gustAlpha,
    ) || ok;
  }
  return ok;
}

/** 定格沙漏（青瓷语义硬锁）：按等级分化（Lv1 单彗星 / Lv2 双股缠绕 / Lv3 三股极光+三重冰裂共振） */
function dispatchHourglass(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('hourglass', host.themeId);
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.82;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.88;
  const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : host.designW * 0.5;
  const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : 120;
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 680);
  const lv = Math.max(1, Math.min(3, Math.round(ev.tier || 1)));

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ringFrost', true, tx, ty, tx, ty, 1, 1, 260, pal.primaryHex, 0, 320, 320);
  }
  host.markFullscreenOverdraw();
  let ok = false;
  // Beat 1: 青瓷弯弧彗星丝带（Lv1 单股 / Lv2 双股缠绕 / Lv3 三股极光）+ 沿途六棱冰晶
  const segs = decision.useLiteRingShader ? 6 : 8;
  const cometW = lv === 3 ? 30 : lv === 2 ? 28 : 24;
  ok = host.spawnRibbonArc(sx, sy, tx, ty, -110, Math.round(dur * 0.44), pal.primaryHex, segs, cometW, 0) || ok;
  if (lv >= 2) {
    ok = host.spawnRibbonArc(sx, sy, tx, ty, -70, Math.round(dur * 0.44), pal.secondaryHex, segs, 16, 28, 0.78) || ok;
  }
  if (lv >= 3) {
    ok = host.spawnRibbonArc(sx, sy, tx, ty, -140, Math.round(dur * 0.44), '#EFFAF7', segs, 14, 48, 0.88) || ok;
  }
  const trailCount = lv === 3 ? 8 : lv === 2 ? 6 : 4;
  for (let i = 0; i < trailCount; i++) {
    const t = 0.2 + (i / Math.max(1, trailCount - 1)) * 0.65;
    const fx = sx + (tx - sx) * t + (host.nextRand() - 0.5) * 36;
    const fy = sy + (ty - sy) * t + (host.nextRand() - 0.5) * 36;
    const cSz = lv === 3 ? 36 + (i % 3) * 5 : 44;
    ok = emitSpawn(host, 'impact', 'particle', false, fx, fy, fx + (host.nextRand() - 0.5) * 28, fy + 26, 0.5, 0.9, 440, '#9FD8CE', 2, cSz, cSz, 'frostCrystal', Math.round(t * 200), 0, host.nextRand() * 180, (host.nextRand() - 0.5) * 90, 0, 0, 'outQuad') || ok;
  }
  // Beat 2a: 抵顶星核（Lv2/Lv3 双星核）+ 顶环青瓷 Worley 冰裂扩散环（固定尺寸 620×620）
  ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.6, 1.3, 220, '#EFFAF7', 2, 110, 110, 'sparkle', 230, 0, 0, 45, 0, 0, 'outExpo') || ok;
  if (lv >= 2) {
    ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.5, 1.15, 210, '#9FD8CE', 1, 84, 84, 'sparkle', 265, 0, 45, -55, 0, 0, 'outExpo') || ok;
  }
  ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, dur, pal.primaryHex, Math.max(1, Math.ceil(10 * decision.emitScale)), 620, 620, undefined, 240, 0, 0, 0, 0, 0, 'outCubic') || ok;
  if (lv >= 3 && !decision.skipSecondaryRing) {
    ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, 380, '#EFFAF7', 3, 260, 260, undefined, 260, 0, 0, 0, 0, 0, 'outCubic') || ok;
  }
  // Beat 2b: 全盘覆盖固定尺寸青瓷冰霜波（确保横扫整块棋盘与托盘）
  const fullDiam = Math.round(Math.max(host.designW * 1.48, host.designH * 0.96));
  ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, host.designW * 0.5, host.designH * 0.46, host.designW * 0.5, host.designH * 0.46, 1.0, 1.0, Math.max(620, dur), pal.secondaryHex, Math.max(1, Math.ceil(6 * decision.emitScale)), fullDiam, fullDiam, undefined, 285, 0, 0, 0, 0, 0, 'outCubic') || ok;
  // Beat 3: 屏幕边缘青瓷霜纹流光框（Lv1 900ms / Lv2 1100ms / Lv3 1300ms）+ 盘面缓漂六棱冰晶
  const rimDur = lv === 3 ? 1300 : lv === 2 ? 1100 : 900;
  if (!decision.useLiteRingShader && host.allowRimFlow) {
    ok = emitSpawn(host, 'overlay', 'rimFrost', false, host.designW * 0.5, host.designH * 0.5, host.designW * 0.5, host.designH * 0.5, 1.0, 1.0, rimDur, pal.primaryHex, 4, host.designW - 24, host.designH - 24, undefined, 320, 0, 0, 0, 0, 0, 'inOutSine') || ok;
  }
  const crystalPts: readonly [number, number][] = [
    [0.16, 0.28], [0.84, 0.28], [0.16, 0.68], [0.84, 0.68],
    [0.12, 0.48], [0.88, 0.48], [0.50, 0.22], [0.50, 0.74],
  ];
  const crystalCount = lv === 3 ? 8 : lv === 2 ? 6 : 4;
  for (let i = 0; i < crystalCount; i++) {
    const [fx, fy] = crystalPts[i]!;
    const cx = host.designW * fx;
    const cy = host.designH * fy;
    const sz = lv === 3 ? 38 + (i % 3) * 7 : 46;
    ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx + (i & 1 ? -14 : 14), cy + 28, 0.55, 0.95, lv === 3 ? 640 : 560, '#9FD8CE', 1, sz, sz, 'frostCrystal', 340 + i * 35, 0, i * 45, (i & 1 ? -1 : 1) * 55, 0, 0, 'inOutSine') || ok;
  }
  ok = host.spawnParticlePreset('color-wave', tx, ty, pal.primaryHex, decision.emitScale * (lv === 3 ? 1.2 : lv === 2 ? 1.08 : 1.0)) || ok;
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
