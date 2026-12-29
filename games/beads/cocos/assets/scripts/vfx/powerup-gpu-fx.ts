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

/** 熨贴片：Beat 1 暖铜压框 + 闪核 → Beat 2 烤釉斜扫 → Beat 3 水彩热汽缓升 + 四角星芒 */
function dispatchWindowRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('windowRestore', host.themeId);
  const cx = defaultCx(ev, host), cy = defaultCy(ev, host);
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 650);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
  const rw = ev.rectW > 20 ? ev.rectW : 260;
  const rh = ev.rectH > 20 ? ev.rectH : 260;

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, 260, color, 0, Math.max(rw, rh), Math.max(rw, rh));
  }
  let ok = false;
  // Beat 1: 压合白热闪核 + 暖铜压框（1.08 → 1.00 沉实压下）
  ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.9, 1.5, 160, pal.flashHex, Math.max(1, Math.ceil(4 * decision.emitScale)), 110, 110, 'softGlow', 0, 0, 0, 0, 0, 0, 'outExpo') || ok;
  if (!decision.useLiteRingShader && !host.rimFlowMuted) {
    ok = emitSpawn(host, 'impact', 'rim', false, cx, cy, cx, cy, 1.08, 1.0, dur, color, Math.max(1, Math.ceil(6 * decision.emitScale)), rw, rh, undefined, 0, 0, 0, 0, 0, 0, 'outCubic') || ok;
  }
  // Beat 2: 框内精确裁切的陶瓷烤釉斜向热浪扫光
  ok = emitSpawn(host, 'overlay', 'sheen', false, cx, cy, cx, cy, 1.0, 1.0, 360, pal.primaryHex, Math.max(1, Math.ceil(4 * decision.emitScale)), rw, rh, 'white', 90, 0, 0, 0, 0, 0, 'inOutSine') || ok;
  // Beat 3: 多簇手绘水彩 steamPuff 热汽缓升消散 + 四角封边星芒
  const puffCount = Math.max(2, Math.min(6, Math.round(6 * decision.emitScale)));
  for (let i = 0; i < puffCount; i++) {
    const px = cx + (host.nextRand() - 0.5) * rw * 0.82;
    const py = cy + (host.nextRand() - 0.5) * rh * 0.65;
    const driftX = (host.nextRand() - 0.5) * 44;
    const riseY = -(52 + host.nextRand() * 48);
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      px, py, px + driftX, py + riseY,
      0.55, 1.25, 480 + Math.round(host.nextRand() * 140), pal.secondaryHex,
      2, 88, 88, 'steamPuff', 150 + i * 28, 0,
      host.nextRand() * 360, (host.nextRand() - 0.5) * 35, 0, 0, 'outQuad',
    ) || ok;
  }
  ok = host.spawnParticlePreset('iron-steam', cx, cy, pal.secondaryHex, decision.emitScale) || ok;
  const hx = rw * 0.45, hy = rh * 0.45;
  for (let i = 0; i < 4; i++) {
    const ox = i & 1 ? hx : -hx, oy = i & 2 ? hy : -hy;
    ok = emitSpawn(host, 'impact', 'particle', false, cx + ox, cy + oy, cx + ox, cy + oy - 16, 0.4, 1.05, 320, pal.flashHex, 1, 56, 56, 'sparkle', 170 + i * 25, 0, 0, 45, 0, 0, 'outCubic') || ok;
  }
  return ok;
}

/** 抖豆筛：Beat 1 轻颤蓄力 → Beat 2 双重固定尺寸极坐标竹金波 → Beat 3 樱木屑+金箔 3D 翻滚落定 */
function dispatchRandomRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('randomRestore', host.themeId);
  const cx = defaultCx(ev, host), cy = defaultCy(ev, host);
  const dur = Math.min(650, ev.durationMs > 0 ? ev.durationMs : 620);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
  const rawDiam = ev.radiusPx > 20 ? ev.radiusPx * 2.4 : (ev.radiusPx > 0 ? ev.radiusPx * 92 : 300);
  const ringDiam = Math.max(220, Math.min(440, Math.round(rawDiam)));

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1, 1, 240, color, 0, ringDiam, ringDiam);
  }
  let ok = false;
  // Beat 1: 轻颤微光蓄力
  ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 0.65, 1.15, 130, pal.flashHex, 2, 110, 110, 'softGlow', 0, 0, 0, 0, 0, 0, 'outQuad') || ok;
  // Beat 2: 双重交错固定尺寸极坐标竹金波（零缩放拉伸发糊）
  ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.72), color, Math.max(1, Math.ceil(6 * decision.emitScale)), ringDiam, ringDiam, undefined, 70, 0, 0, 0, 0, 0, 'outCubic') || ok;
  if (!decision.useLiteRingShader && !decision.skipSecondaryRing) {
    ok = emitSpawn(host, 'impact', 'ring', false, cx, cy, cx, cy, 1.0, 1.0, Math.round(dur * 0.68), pal.secondaryHex, 4, Math.round(ringDiam * 0.78), Math.round(ringDiam * 0.78), undefined, 145, 0, 0, 0, 0, 0, 'outCubic') || ok;
  }
  ok = host.spawnParticlePreset('combo-burst', cx, cy, pal.primaryHex, decision.emitScale) || ok;
  // Beat 3: 确定性抛物跃起 + 3D 翻滚木花与金箔
  const count = Math.max(2, Math.min(8, Math.round(7 * decision.emitScale)));
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + host.nextRand() * 0.45;
    const dist = 54 + host.nextRand() * (ringDiam * 0.34);
    const isWood = i % 2 === 0;
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      cx, cy, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist - 18,
      0.55, 0.95, 420 + Math.round(host.nextRand() * 120),
      isWood ? pal.secondaryHex : pal.primaryHex, 2, 42, 42,
      isWood ? 'secondarySprite' : 'primarySprite',
      130 + i * 16, 0, host.nextRand() * 360, (host.nextRand() - 0.5) * 260,
      3.5 + host.nextRand() * 2.0, 110, 'outCubic',
    ) || ok;
  }
  return ok;
}

/** 扫豆刷：Beat 1 托盘起刷闪光 → Beat 2 三束错峰连续贝塞尔麦穗丝带 → Beat 3 落点收束波与星芒 */
function dispatchTrayRestore(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('trayRestore', host.themeId);
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.78;
  const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : host.designW * 0.5;
  const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : host.designH * 0.45;
  const dur = Math.min(600, ev.durationMs > 0 ? ev.durationMs : 560);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, tx, ty, tx, ty, 1, 1, 220, color, 0, 200, 200);
  }
  let ok = false;
  // Beat 1: 起刷微闪
  ok = emitSpawn(host, 'impact', 'particle', false, sx, sy, sx, sy, 0.6, 1.2, 130, pal.flashHex, 2, 96, 96, 'softGlow', 0, 0, 0, 0, 0, 0, 'outExpo') || ok;
  // Beat 2: 3 束错峰 40ms 的连续贝塞尔麦穗丝带（走 24 槽 RibbonPool）
  const strands = Math.max(1, Math.min(3, Math.round(3 * decision.emitScale)));
  const segs = decision.useLiteRingShader ? 6 : 7;
  for (let i = 0; i < strands; i++) {
    const spread = (i - (strands - 1) * 0.5) * 68;
    const lift = (i - (strands - 1) * 0.5) * 62 + (i === 1 ? -28 : 0);
    ok = host.spawnRibbonArc(
      sx + spread, sy, tx + spread * 0.25, ty,
      lift, Math.round(dur * 0.66), i === 1 ? pal.flashHex : color,
      segs, i === 1 ? 26 : 20, 40 + i * 40,
    ) || ok;
  }
  // Beat 3: 靶点收束极坐标暖金波 + 锐利星芒收尾
  ok = emitSpawn(host, 'impact', 'ring', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, 320, color, Math.max(1, Math.ceil(4 * decision.emitScale)), 220, 220, undefined, 260, 0, 0, 0, 0, 0, 'outCubic') || ok;
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    ok = emitSpawn(host, 'impact', 'particle', false, tx + Math.cos(ang) * 28, ty + Math.sin(ang) * 28, tx + Math.cos(ang) * 64, ty + Math.sin(ang) * 64, 0.4, 1.05, 280, pal.flashHex, 1, 52, 52, 'sparkle', 280 + i * 24, 0, 0, 70, 0, 0, 'outCubic') || ok;
  }
  ok = host.spawnParticlePreset('impact', tx, ty, pal.secondaryHex, decision.emitScale) || ok;
  return ok;
}

/** 定格沙漏（青瓷语义硬锁）：Beat 1 彗星丝带+碎晶 → Beat 2 固定尺寸全屏 Worley 冰裂环 → Beat 3 霜纹边框+冰晶悬停 */
function dispatchHourglass(
  ev: VfxEmitEvent, host: PowerupGpuFxHost, decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('hourglass', host.themeId);
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.82;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.88;
  const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : host.designW * 0.5;
  const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : 120;
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 680);

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ringFrost', true, tx, ty, tx, ty, 1, 1, 260, pal.primaryHex, 0, 320, 320);
  }
  host.markFullscreenOverdraw();
  let ok = false;
  // Beat 1: 青瓷弯弧彗星丝带（RibbonPool）+ 沿途青瓷六棱冰晶
  const segs = decision.useLiteRingShader ? 6 : 8;
  ok = host.spawnRibbonArc(sx, sy, tx, ty, -110, Math.round(dur * 0.44), pal.primaryHex, segs, 24, 0) || ok;
  for (let i = 0; i < 4; i++) {
    const t = 0.25 + i * 0.2;
    const fx = sx + (tx - sx) * t + (host.nextRand() - 0.5) * 36;
    const fy = sy + (ty - sy) * t + (host.nextRand() - 0.5) * 36;
    ok = emitSpawn(host, 'impact', 'particle', false, fx, fy, fx + (host.nextRand() - 0.5) * 28, fy + 26, 0.5, 0.9, 440, '#9FD8CE', 2, 46, 46, 'frostCrystal', Math.round(t * 200), 0, host.nextRand() * 180, (host.nextRand() - 0.5) * 90, 0, 0, 'outQuad') || ok;
  }
  // Beat 2: 抵顶星核 + 固定尺寸全屏青瓷 Worley 冰裂扩散环（760×760 固定尺寸，零暴力缩放）
  ok = emitSpawn(host, 'impact', 'particle', false, tx, ty, tx, ty, 0.6, 1.3, 220, '#EFFAF7', 2, 110, 110, 'sparkle', 230, 0, 0, 45, 0, 0, 'outExpo') || ok;
  ok = emitSpawn(host, 'overlay', 'ringFrost', decision.useLiteRingShader, tx, ty, tx, ty, 1.0, 1.0, dur, pal.primaryHex, Math.max(1, Math.ceil(10 * decision.emitScale)), 760, 760, undefined, 240, 0, 0, 0, 0, 0, 'outCubic') || ok;
  // Beat 3: 屏幕边缘青瓷霜纹流光框 + 悬停漂浮六棱冰晶
  if (!decision.useLiteRingShader && host.allowRimFlow) {
    ok = emitSpawn(host, 'overlay', 'rimFrost', false, host.designW * 0.5, host.designH * 0.5, host.designW * 0.5, host.designH * 0.5, 1.0, 1.0, 900, pal.primaryHex, 4, host.designW - 24, host.designH - 24, undefined, 320, 0, 0, 0, 0, 0, 'inOutSine') || ok;
  }
  ok = host.spawnParticlePreset('color-wave', tx, ty, pal.primaryHex, decision.emitScale) || ok;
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
