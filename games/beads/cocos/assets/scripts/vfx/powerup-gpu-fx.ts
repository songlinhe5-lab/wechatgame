/**
 * 《千面拼豆》四道具 GPU 原生粒子与 Shader 爆发特效切片（Cocos Creator 3.8.8 壳层）。
 * - 相对导入无后缀；无裸平台全局对象与随机全局调用；
 * - 无主贴图宏引用；局内零实例化（仅复用导演预热定长槽池）。
 */

import {
  resolvePowerupGpuPalette,
  type VfxEmitEvent,
  type VfxPowerupKind,
  type VfxThemeId,
} from '../game/config/vfx-events';

export type PowerupMatKind = 'ring' | 'rim' | 'particle';

export interface PowerupFxDecision {
  readonly allowed: boolean;
  readonly emitScale: number;
  readonly useLiteRingShader: boolean;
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
}

export interface PowerupGpuFxHost {
  readonly themeId: VfxThemeId;
  readonly reduceMotion: boolean;
  readonly designW: number;
  readonly designH: number;
  nextRand(): number;
  markFullscreenOverdraw(): void;
  spawnSlot(spec: PowerupGpuSpawnSpec): boolean;
}

const VALID_KINDS: ReadonlySet<string> = new Set<VfxPowerupKind>([
  'windowRestore',
  'randomRestore',
  'trayRestore',
  'hourglass',
]);

export function isVfxPowerupKind(kind: string): kind is VfxPowerupKind {
  return VALID_KINDS.has(kind);
}

const _spawnSpec: PowerupGpuSpawnSpec = {
  kind: 'impact',
  matKind: 'particle',
  useLiteShader: false,
  x: 0,
  y: 0,
  toX: 0,
  toY: 0,
  baseScale: 1,
  endScale: 2,
  durationMs: 360,
  colorHex: '#FFFFFF',
  particles: 0,
};

function emitSpawn(
  host: PowerupGpuFxHost,
  kind: 'impact' | 'flight' | 'overlay',
  matKind: PowerupMatKind,
  useLiteShader: boolean,
  x: number,
  y: number,
  toX: number,
  toY: number,
  baseScale: number,
  endScale: number,
  durationMs: number,
  colorHex: string,
  particles: number,
): boolean {
  const s = _spawnSpec;
  s.kind = kind;
  s.matKind = matKind;
  s.useLiteShader = useLiteShader;
  s.x = x;
  s.y = y;
  s.toX = toX;
  s.toY = toY;
  s.baseScale = baseScale;
  s.endScale = endScale;
  s.durationMs = durationMs;
  s.colorHex = colorHex;
  s.particles = particles;
  return host.spawnSlot(s);
}

function defaultCx(ev: VfxEmitEvent, host: PowerupGpuFxHost): number {
  return ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
}

function defaultCy(ev: VfxEmitEvent, host: PowerupGpuFxHost): number {
  return ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.52;
}

function dispatchWindowRestore(
  ev: VfxEmitEvent,
  host: PowerupGpuFxHost,
  decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('windowRestore', host.themeId);
  const cx = defaultCx(ev, host);
  const cy = defaultCy(ev, host);
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 650);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1.4, 1.8, 260, color, 0);
  }
  let ok = false;
  // 白热冲压闪光
  ok = emitSpawn(host, 'impact', 'particle', false, cx, cy, cx, cy, 1.8, 3.6, Math.round(dur * 0.42), pal.flashHex, Math.max(1, Math.ceil(6 * decision.emitScale))) || ok;
  // 热浪边框（vfx-rim-flow）
  if (!decision.useLiteRingShader) {
    ok = emitSpawn(host, 'impact', 'rim', false, cx, cy, cx, cy, 2.2, 4.4, dur, color, Math.max(1, Math.ceil(8 * decision.emitScale))) || ok;
  }
  // 蒸汽 / 樱瓣迸发
  const burstCount = Math.max(1, Math.round(2 * decision.emitScale));
  for (let i = 0; i < burstCount; i++) {
    const ox = (host.nextRand() - 0.5) * 140;
    const oy = (host.nextRand() - 0.5) * 90;
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      cx + ox, cy + oy, cx + ox, cy + oy - 120,
      0.7, 2.0, Math.round(dur * 0.85), pal.secondaryHex,
      Math.max(1, Math.ceil(5 * decision.emitScale)),
    ) || ok;
  }
  return ok;
}

function dispatchRandomRestore(
  ev: VfxEmitEvent,
  host: PowerupGpuFxHost,
  decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('randomRestore', host.themeId);
  const cx = defaultCx(ev, host);
  const cy = defaultCy(ev, host);
  const dur = Math.min(650, ev.durationMs > 0 ? ev.durationMs : 620);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, cx, cy, cx, cy, 1.2, 1.5, 240, color, 0);
  }
  let ok = false;
  // 局部筛圈扩散波（T3/T2 用溶解环，T1/T0 切零采样 lite 环；兼容格半径与设计像素半径）
  const scaleBase = ev.radiusPx > 20 ? ev.radiusPx / 48 : ev.radiusPx * 1.1;
  const endScale = ev.radiusPx > 0 ? Math.max(2.6, Math.min(6.0, scaleBase)) : 3.8;
  ok = emitSpawn(
    host, 'impact', 'ring', decision.useLiteRingShader,
    cx, cy, cx, cy, 0.9, endScale, dur, color,
    Math.max(1, Math.ceil(8 * decision.emitScale)),
  ) || ok;
  // 确定性 LCG 星爆微粒
  const count = Math.max(1, Math.round(3 * decision.emitScale));
  for (let i = 0; i < count; i++) {
    const ang = host.nextRand() * Math.PI * 2;
    const dist = 56 + host.nextRand() * 96;
    ok = emitSpawn(
      host, 'impact', 'particle', false,
      cx, cy, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist,
      0.55, 1.85, Math.round(dur * 0.78), i % 2 === 0 ? pal.secondaryHex : pal.flashHex,
      Math.max(1, Math.ceil(4 * decision.emitScale)),
    ) || ok;
  }
  return ok;
}

function dispatchTrayRestore(
  ev: VfxEmitEvent,
  host: PowerupGpuFxHost,
  decision: PowerupFxDecision,
): boolean {
  const pal = resolvePowerupGpuPalette('trayRestore', host.themeId);
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.5;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.78;
  const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : host.designW * 0.5;
  const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : host.designH * 0.45;
  const dur = Math.min(600, ev.durationMs > 0 ? ev.durationMs : 560);
  const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, tx, ty, tx, ty, 1.0, 1.4, 220, color, 0);
  }
  let ok = false;
  // 托盘 → 盘面扇形流光拖尾
  const strands = Math.max(1, Math.min(3, Math.round(3 * decision.emitScale)));
  for (let i = 0; i < strands; i++) {
    const spread = (i - (strands - 1) * 0.5) * 64;
    ok = emitSpawn(
      host, 'flight', 'particle', false,
      sx + spread, sy, tx + spread * 0.25, ty,
      0.85, 1.35, dur, i === 1 ? pal.flashHex : color,
      Math.max(1, Math.ceil(5 * decision.emitScale)),
    ) || ok;
  }
  // 落点收束光斑
  ok = emitSpawn(
    host, 'impact', 'particle', false,
    tx, ty, tx, ty, 1.1, 2.8, Math.round(dur * 0.8), pal.secondaryHex,
    Math.max(1, Math.ceil(6 * decision.emitScale)),
  ) || ok;
  return ok;
}

function dispatchHourglass(
  ev: VfxEmitEvent,
  host: PowerupGpuFxHost,
  decision: PowerupFxDecision,
): boolean {
  // 方案 1 硬锁：任何主题下均锁定青瓷语义色
  const pal = resolvePowerupGpuPalette('hourglass', host.themeId);
  const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : host.designW * 0.82;
  const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : host.designH * 0.88;
  const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : host.designW * 0.5;
  const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : 120;
  const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 680);

  if (host.reduceMotion) {
    return emitSpawn(host, 'impact', 'ring', true, tx, ty, tx, ty, 1.2, 1.6, 260, pal.primaryHex, 0);
  }
  host.markFullscreenOverdraw();
  let ok = false;
  // 跨屏青瓷彗星拖尾
  ok = emitSpawn(
    host, 'flight', 'particle', false,
    sx, sy, tx, ty, 1.1, 1.6, Math.round(dur * 0.52), pal.primaryHex,
    Math.max(1, Math.ceil(8 * decision.emitScale)),
  ) || ok;
  // 自顶栏爆开的全屏青瓷径向冰霜波
  ok = emitSpawn(
    host, 'overlay', 'ring', decision.useLiteRingShader,
    tx, ty, tx, ty, 1.4, 9.6, dur, pal.primaryHex,
    Math.max(1, Math.ceil(12 * decision.emitScale)),
  ) || ok;
  return ok;
}

/** 统一分发四道具 GPU 爆发效果（零分配、零抛错）。 */
export function dispatchPowerupGpuFx(
  ev: VfxEmitEvent,
  host: PowerupGpuFxHost,
  decision: PowerupFxDecision,
): boolean {
  if (!decision.allowed || !isVfxPowerupKind(ev.powerupKind)) return false;
  switch (ev.powerupKind) {
    case 'windowRestore':
      return dispatchWindowRestore(ev, host, decision);
    case 'randomRestore':
      return dispatchRandomRestore(ev, host, decision);
    case 'trayRestore':
      return dispatchTrayRestore(ev, host, decision);
    case 'hourglass':
      return dispatchHourglass(ev, host, decision);
  }
}
