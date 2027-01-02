/**
 * 《千面拼豆》午后工坊 GPU 光效多池驱动器（Quad + 40 槽贝塞尔丝带 + ParticleSystem2D 池，Cocos 3.8.8）。
 * 极坐标环固定尺寸零暴力放大；丝带池共享 ribbonBrush + matParticle 1 DrawCall；零热路径分配与全局伪随机。
 */
import { Color, Node, ParticleSystem2D, Sprite, SpriteFrame, UITransform, Vec2, Vec4 } from 'cc';
import { blendFlightColorHex, flightArcLiftPx, flightRibbonAgeAlpha, flightRibbonAgeScale, flightRibbonSpatialScale, flightRibbonTaperWidth, flightRibbonWakeDelayMs, normalizeVfxBeadColorHex, resolveFlightBatchPlan, resolveFlightMaterialProfile, VFX_GOVERNOR_TUNING, type VfxEmitEvent } from '../game/config/vfx-events';
import { resolveImpactBatchPlan, resolveImpactMaterialProfile, resolveVfxThemePalette, VFX_PARTICLE_POOL_CAPS, type VfxAtlas8Slot, type VfxFinaleTemplate, type VfxParticlePresetKey } from '../game/config/vfx-theme-manifest'; import { comboTierStage } from '../game/config/wood-palette';
import type { PowerupEasingKind, PowerupGpuSpawnSpec } from './powerup-gpu-fx';
import type { VfxSlotMatKind, VfxSpriteSlotKey, VfxThemeLoader } from './vfx-theme-loader';

export const VFX_RIBBON_POOL_CAP = 40;
const IRON_POPPER_PAL: readonly string[] = ['#E64838', '#E8921C', '#D83A7C', '#1E8BA8', '#2B9E6E', '#F2B233', '#7B4FD6'];

interface QuadSlot { node: Node; sprite: Sprite; ui: UITransform; active: boolean; elapsedMs: number; durationMs: number; delayMs: number; fadeLeftMs: number; fadeDurMs: number; startX: number; startY: number; endX: number; endY: number; curveLiftPx: number; upArcOnly: boolean; baseScale: number; endScale: number; rotStartDeg: number; rotSpeedDeg: number; flipFreq: number; gravityY: number; easing: PowerupEasingKind; particleCount: number; peakAlpha: number; isFlight: boolean; isOverlay: boolean; useLiteShader: boolean; matKind: VfxSlotMatKind; }
interface RibbonSlot { node: Node; sprite: Sprite; ui: UITransform; active: boolean; elapsedMs: number; durationMs: number; delayMs: number; peakAlpha: number; }
interface ParticleSlot { node: Node; ps: ParticleSystem2D; active: boolean; elapsedMs: number; durationMs: number; count: number; followArc: boolean; sx: number; sy: number; ex: number; ey: number; lift: number; delayMs: number; started: boolean; stopped: boolean; }

export function mapDesignToVfxLocal(x: number, y: number, designW = 750, designH = 1334, out?: { x: number; y: number }): { x: number; y: number } {
  const lx = x - designW * 0.5, ly = designH * 0.5 - y; return out ? ((out.x = lx), (out.y = ly), out) : { x: lx, y: ly };
}
function parseHexColor(hex: string, out: Color): Color {
  const c = hex && hex.charAt(0) === '#' ? hex.slice(1) : hex;
  if (c && c.length === 6) { const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16); if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) { out.set(r, g, b, 255); return out; } }
  out.set(217, 148, 56, 255); return out;
}
function evalEasing(kind: PowerupEasingKind, p: number): number {
  const inv = 1 - p;
  return kind === 'outCubic' ? 1 - inv * inv * inv : kind === 'outExpo' ? (p >= 1 ? 1 : 1 - Math.pow(2, -9 * p)) : kind === 'inOutSine' ? 0.5 * (1 - Math.cos(Math.PI * p)) : 1 - inv * inv;
}
export function presetKeyForEvent(kind: VfxEmitEvent['kind']): VfxParticlePresetKey | null {
  return kind === 'impact' ? 'impact' : kind === 'flight-start' ? 'flight-trail' : kind === 'combo' ? 'combo-burst' : kind === 'color-wave' ? 'color-wave' : kind === 'iron-finale' ? 'iron-steam' : kind === 'victory-finale' ? 'victory-finale' : null;
}
function presetSlotFor8Atlas(key: VfxParticlePresetKey, explicit?: VfxAtlas8Slot): VfxAtlas8Slot {
  if (explicit) return explicit;
  return key === 'iron-steam' ? 'steamPuff' : key === 'victory-finale' ? 'foilRibbon' : (key === 'flight-trail' || key === 'combo-burst' || key === 'color-wave') ? 'sparkle' : 'primarySprite';
}

export class VfxPoolRunner {
  private readonly _impactPool: QuadSlot[] = []; private readonly _flightPool: QuadSlot[] = [];
  private readonly _overlayPool: QuadSlot[] = []; private readonly _ribbonPool: RibbonSlot[] = [];
  private readonly _burstPsPool: ParticleSlot[] = []; private readonly _trailPsPool: ParticleSlot[] = []; private readonly _finalePsPool: ParticleSlot[] = [];
  private _impactCur = 0; private _flightCur = 0; private _overlayCur = 0; private _ribbonCur = 0;
  private _burstCur = 0; private _trailCur = 0; private _finaleCur = 0;
  private _activeParticles = 0; private _rimElapsedSec = 0; private _freezeRemSec = 0; private _catPawEnabled = true; private _beadStyle = 'facet-4'; private _lastReduceMotion = false;
  private readonly _tmpColor = new Color(255, 255, 255, 255); private readonly _tmpEndColor = new Color(255, 255, 255, 0);
  private readonly _tmpStart = { x: 0, y: 0 }; private readonly _tmpEnd = { x: 0, y: 0 }; private readonly _tmpBoard = { x: 0, y: 0 };
  private readonly _tmpGravity = new Vec2(0, -160); private readonly _tmpPosVar = new Vec2(12, 12);
  private readonly _flowVec = new Vec4(0, 0.06, 0.36, 0.92);

  get activeParticles(): number { return this._activeParticles; }
  get catPawEasterEggEnabled(): boolean { return this._catPawEnabled; }
  get beadStyle(): string { return this._beadStyle; }
  setCatPawEasterEggEnabled(enabled: boolean): void { this._catPawEnabled = enabled; }
  setBeadStyle(style: string): void { if (style) this._beadStyle = style.endsWith('-holeless') ? style.slice(0, -9) : style; } setHourglassFreeze(remSec: number): void { this._freezeRemSec = remSec > 0 ? remSec : 0; }
  get totalCapacity(): number { return Math.max(64, VFX_GOVERNOR_TUNING.poolCapImpact * 8) + Math.max(8, VFX_GOVERNOR_TUNING.poolCapFlight * 2) + Math.max(24, VFX_GOVERNOR_TUNING.poolCapOverlay * 24) + VFX_RIBBON_POOL_CAP + VFX_PARTICLE_POOL_CAPS.burst + VFX_PARTICLE_POOL_CAPS.trail + VFX_PARTICLE_POOL_CAPS.finale; }
  ensurePools(boardLayer: Node, overlayLayer: Node, loader: VfxThemeLoader): void {
    if (this._impactPool.length > 0) return;
    const dot = loader.ensureAssets().slots.softGlow, ribSf = loader.frameForSlot('ribbonBrush');
    this._createQuadPool(boardLayer, this._impactPool, Math.max(64, VFX_GOVERNOR_TUNING.poolCapImpact * 8), 'VfxImpact', false, false, dot);
    this._createQuadPool(boardLayer, this._flightPool, Math.max(8, VFX_GOVERNOR_TUNING.poolCapFlight * 2), 'VfxFlight', true, false, dot);
    this._createQuadPool(overlayLayer, this._overlayPool, Math.max(24, VFX_GOVERNOR_TUNING.poolCapOverlay * 24), 'VfxOverlay', false, true, dot);
    for (let i = 0; i < VFX_RIBBON_POOL_CAP; i++) {
      const node = new Node(`VfxRibbon_${i}`); node.layer = boardLayer.layer; node.active = false;
      const ui = node.addComponent(UITransform); ui.setContentSize(40, 16);
      const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.spriteFrame = ribSf;
      boardLayer.addChild(node);
      this._ribbonPool.push({ node, sprite, ui, active: false, elapsedMs: 0, durationMs: 200, delayMs: 0, peakAlpha: 220 });
    }
    this._createPsPool(boardLayer, this._burstPsPool, VFX_PARTICLE_POOL_CAPS.burst, 'VfxPsBurst');
    this._createPsPool(boardLayer, this._trailPsPool, VFX_PARTICLE_POOL_CAPS.trail, 'VfxPsTrail');
    this._createPsPool(overlayLayer, this._finalePsPool, VFX_PARTICLE_POOL_CAPS.finale, 'VfxPsFinale');
  }
  spawnRibbonArc(sx: number, sy: number, ex: number, ey: number, curveLiftPx: number, durationMs: number, colorHex: string, segments: number, widthPx: number, delayMs: number, designW: number, designH: number, loader: VfxThemeLoader, matWidthMul = 1, peakAlphaMul = 0.72, segDurRatio = 0.56, delaySpanRatio = 0.44, upArcOnly = false): boolean {
    if (this._ribbonPool.length === 0 || segments <= 0) return false;
    const sL = mapDesignToVfxLocal(sx, sy, designW, designH, this._tmpStart), eL = mapDesignToVfxLocal(ex, ey, designW, designH, this._tmpEnd);
    const dx = eL.x - sL.x, dy = eL.y - sL.y, len = Math.hypot(dx, dy) || 1;
    const cx = upArcOnly ? (sL.x + eL.x) * 0.5 : (sL.x + eL.x) * 0.5 + (-dy / len) * curveLiftPx;
    const cy = upArcOnly ? (sL.y + eL.y) * 0.5 + curveLiftPx : (sL.y + eL.y) * 0.5 + (dx / len) * curveLiftPx;
    const segCount = Math.max(4, Math.min(8, Math.round(segments))), segDur = upArcOnly ? Math.max(120, Math.min(280, Math.round(durationMs * segDurRatio))) : Math.max(110, Math.round(durationMs * segDurRatio));
    const mat = loader.selectMaterial('particle', false), sf = loader.frameForSlot('ribbonBrush'), col = parseHexColor(colorHex, this._tmpColor);
    let spawned = false;
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount, t1 = (i + 1) / segCount, tm = (t0 + t1) * 0.5, u0 = 1 - t0, u1 = 1 - t1, um = 1 - tm;
      const x0 = u0 * u0 * sL.x + 2 * u0 * t0 * cx + t0 * t0 * eL.x, y0 = u0 * u0 * sL.y + 2 * u0 * t0 * cy + t0 * t0 * eL.y;
      const x1 = u1 * u1 * sL.x + 2 * u1 * t1 * cx + t1 * t1 * eL.x, y1 = u1 * u1 * sL.y + 2 * u1 * t1 * cy + t1 * t1 * eL.y;
      const xm = um * um * sL.x + 2 * um * tm * cx + tm * tm * eL.x, ym = um * um * sL.y + 2 * um * tm * cy + tm * tm * eL.y;
      const ri = this._pickSlot(this._ribbonPool, this._ribbonCur); this._ribbonCur = (ri + 1) % this._ribbonPool.length;
      const slot = this._ribbonPool[ri]; if (!slot) continue;
      const segW = Math.max(4, upArcOnly ? widthPx * matWidthMul * flightRibbonSpatialScale(tm) : flightRibbonTaperWidth(widthPx, tm, matWidthMul));
      slot.active = true; slot.elapsedMs = 0; slot.durationMs = segDur; slot.delayMs = Math.max(0, delayMs + (upArcOnly ? flightRibbonWakeDelayMs(t0, durationMs) : Math.round(t0 * durationMs * delaySpanRatio)));
      slot.peakAlpha = Math.round(255 * Math.min(0.86, peakAlphaMul) * (0.52 + 0.48 * tm)); slot.ui.setContentSize(Math.max(18, Math.hypot(x1 - x0, y1 - y0) * 1.48), segW);
      if (slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
      if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
      slot.sprite.color = col; slot.node.setPosition(xm, ym, 0); slot.node.angle = Math.atan2(y1 - y0, x1 - x0) * (180 / Math.PI);
      slot.node.setScale(1, 1, 1); slot.node.active = slot.delayMs <= 0; spawned = true;
    }
    return spawned;
  }
  spawnPowerupSlot(spec: PowerupGpuSpawnSpec, designW: number, designH: number, loader: VfxThemeLoader): boolean {
    if (spec.matKind === 'rimFrost' && (spec.delayMs ?? 0) <= 325) for (let i = 0; i < this._overlayPool.length; i++) { const o = this._overlayPool[i]; if (o?.active && o.matKind === 'rimFrost') { o.active = false; o.fadeLeftMs = 0; o.fadeDurMs = 0; o.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - o.particleCount); o.particleCount = 0; } } const slot = this._acquireQuad(spec.kind === 'flight' ? 'flight-start' : spec.kind === 'overlay' ? 'color-wave' : 'impact');
    if (!slot) return false;
    const sL = mapDesignToVfxLocal(spec.x, spec.y, designW, designH, this._tmpStart), eL = mapDesignToVfxLocal(spec.toX, spec.toY, designW, designH, this._tmpEnd);
    return this._activateQuad(slot, sL.x, sL.y, eL.x, eL.y, spec.baseScale, spec.endScale, spec.durationMs > 0 ? spec.durationMs : 480, Math.max(0, spec.particles), spec.matKind, spec.useLiteShader, spec.colorHex, loader, spec.widthPx ?? 0, spec.heightPx ?? 0, spec.delayMs ?? 0, spec.curveLiftPx ?? 0, spec.slot, spec.rotStartDeg ?? 0, spec.rotSpeedDeg ?? 0, spec.flipFreq ?? 0, spec.gravityY ?? 0, spec.easing ?? 'outCubic', false, spec.peakAlpha ?? 1);
  }
  spawnEventQuad(ev: VfxEmitEvent, designW: number, designH: number, requested: number, emitScale: number, useLite: boolean, randFn: () => number, loader: VfxThemeLoader, reduceMotion = false, skipSecondaryRing = false, rimFlowMuted = false): boolean {
    const manifest = loader.ensureAssets().manifest, pal = resolveVfxThemePalette(manifest), count = emitScale <= 0 ? 0 : Math.max(1, Math.ceil(requested * emitScale));
    const sL = mapDesignToVfxLocal(ev.x, ev.y, designW, designH, this._tmpStart), eL = mapDesignToVfxLocal(ev.toX, ev.toY, designW, designH, this._tmpEnd);
    const hasRect = ev.rectW > 20 && ev.rectH > 20, bw = hasRect ? ev.rectW : 500, bh = hasRect ? ev.rectH : 500, cell = ev.cellSize > 16 ? ev.cellSize : 56, st = this._beadStyle;
    const bL = hasRect ? mapDesignToVfxLocal(ev.rectX + bw * 0.5, ev.rectY + bh * 0.5, designW, designH, this._tmpBoard) : ((this._tmpBoard.x = 0), (this._tmpBoard.y = Math.round(designH * 0.112)), this._tmpBoard);
    const emit = (k: VfxEmitEvent['kind'], sx: number, sy: number, ex: number, ey: number, bS: number, eS: number, dur: number, cnt: number, mk: VfxSlotMatKind, lite: boolean, col: string, w = 0, h = 0, del = 0, lift = 0, sk?: VfxSpriteSlotKey, r0 = 0, rS = 0, fl = 0, gy = 0, ea: PowerupEasingKind = 'outCubic', upArcOnly = false, peakA = 1): boolean => { const sl = this._acquireQuad(k); return sl ? this._activateQuad(sl, sx, sy, ex, ey, bS, eS, dur, cnt, mk, lite, col, loader, w, h, del, lift, sk, r0, rS, fl, gy, ea, upArcOnly, peakA) : false; };
    const q = emit;
    this._lastReduceMotion = reduceMotion;
    if (ev.kind === 'flight-start') {
      if (reduceMotion) return false;
      const dx = ev.toX - ev.x, dy = ev.toY - ev.y, lift = flightArcLiftPx(dx, dy), dur = ev.durationMs > 0 ? ev.durationMs : 155, del = Math.max(0, ev.delayMs);
      const batch = resolveFlightBatchPlan(ev.flightOrder, Math.max(1, ev.beadCount), Math.hypot(dx, dy), ev.stage === 2), mp = resolveFlightMaterialProfile(st);
      const rc = blendFlightColorHex(ev.colorHex, pal.accentHex, mp.beadWeight), bw0 = Math.min(52, Math.max(24, cell * 0.72)) * batch.ribbonWidthMul;
      const trailSlot: VfxSpriteSlotKey = manifest.presets['flight-trail'].slot8 ?? 'sparkle';
      let ok = batch.ribbonSegs > 0 && this.spawnRibbonArc(ev.x, ev.y, ev.toX, ev.toY, lift, dur, rc, useLite ? Math.min(4, batch.ribbonSegs) : batch.ribbonSegs, bw0, del, designW, designH, loader, mp.widthMul, Math.min(0.86, 0.80 * mp.alphaMul), 0.72, 0.30, true);
      if (batch.emitLaunchFlash) ok = q('flight-start', sL.x, sL.y, sL.x, sL.y, 0.50, 1.35, 100, 1, 'particle', false, pal.flashHex, cell * 1.45 * mp.flashScale, cell * 1.45 * mp.flashScale, del, 0, 'softGlow', 0, 0, 0, 0, 'outExpo') || ok;
      if (batch.emitLaunchFlash || batch.emitTrailParticles) ok = q('flight-start', sL.x, sL.y, eL.x, eL.y, 0.85, 1.12, dur, 1, 'particle', false, pal.flashHex, cell * 1.05 * mp.flashScale, cell * 1.05 * mp.flashScale, del, lift, 'softGlow', 0, 0, 0, 0, 'outQuad', true, 0.62) || ok;
      for (let i = 0; i < batch.dustCount; i++) {
        const tm = 0.15 + randFn() * 0.48, um = 1 - tm, cx = (sL.x + eL.x) * 0.5, cy = (sL.y + eL.y) * 0.5 + lift, ds = 13 + randFn() * 5;
        const mx = um * um * sL.x + 2 * um * tm * cx + tm * tm * eL.x + (randFn() - 0.5) * 24, my = um * um * sL.y + 2 * um * tm * cy + tm * tm * eL.y + (randFn() - 0.5) * 24;
        ok = q('impact', mx, my, mx + (randFn() - 0.5) * 18, my + 10 + randFn() * 14, 0.85, 0.35, 280 + Math.round(randFn() * 65), 0, 'particle', false, rc, ds, ds, del + flightRibbonWakeDelayMs(tm, dur), 0, i % 2 === 0 ? 'sparkle' : trailSlot, randFn() * 360, (randFn() - 0.5) * 90, 0, 0, 'outQuad', false, 0.50 + randFn() * 0.22) || ok;
      }
      return ok;
    }
    if (ev.kind === 'flight-end') return false;
    if (ev.kind === 'impact') {
      const mp = resolveImpactMaterialProfile(st), bp = resolveImpactBatchPlan(ev.beadCount, ev.stage !== 0 || ev.beadCount <= 1, skipSecondaryRing);
      const bc = normalizeVfxBeadColorHex(ev.colorHex, pal.accentHex);
      if (reduceMotion) return false;
      // v10：全部落珠去掉外扩圆形光圈，仅保留珠体压弹/下沉卡位与细腻触底光效。
      let ok = false;
      if (false && bp.finisherDoubleRing) ok = false;
      if (mp.causticAlpha > 0) ok = q('impact', sL.x, sL.y, sL.x, sL.y, 0.72, 1.08, mp.causticDurMs, 0, 'particle', false, bc, cell * mp.causticScale, cell * mp.causticScale, 26, 0, 'softGlow', 0, 0, 0, 0, 'outCubic', false, mp.causticAlpha) || ok;
      if ((mp.accentStar && bp.emitChips) || bp.finisherStar) ok = q('impact', sL.x - cell * 0.24, sL.y + cell * 0.24, sL.x - cell * 0.24, sL.y + cell * 0.24, 0.45, bp.finisherStar ? 1.24 : 1.0, bp.finisherStar ? 185 : 90, 0, 'particle', false, pal.flashHex, cell * (bp.finisherStar ? 0.84 : 0.48), cell * (bp.finisherStar ? 0.84 : 0.48), 26, 0, 'sparkle', 45, bp.finisherStar ? 42 : 0, 0, 0, 'outExpo', false, mp.mutedSpecular ? 0.45 : 0.94) || ok;
      if (bp.emitNeighborEcho && ev.neighborMask > 0) { const half = cell * 0.52; for (let b = 0; b < 4; b++) if ((ev.neighborMask & (1 << b)) !== 0) { const ox = b === 1 ? half : b === 3 ? -half : 0, oy = b === 0 ? half : b === 2 ? -half : 0; ok = q('impact', sL.x + ox, sL.y + oy, sL.x + ox, sL.y + oy, 0.72, 1.08, 120, 0, 'particle', false, b % 2 === 0 ? pal.accentHex : bc, cell * 0.68, Math.max(5, cell * 0.17), 26, 0, 'ribbonBrush', b % 2 === 0 ? 0 : 90, 0, 0, 0, 'outExpo', false, 0.96) || ok; } }
      if (bp.emitChips) { const isSak = manifest.finaleTemplate === 'ambient-rain', chips = bp.chipTarget > 0 ? bp.chipTarget : Math.max(2, Math.min(5, Math.round((mp.chipCountBase + (ev.tier > 0 ? 1 : 0)) * emitScale))); for (let i = 0; i < chips; i++) { const ang = (i / chips) * Math.PI * 2 + randFn() * 0.55, r0 = cell * 0.44, dist = cell * (0.96 + randFn() * 0.34) * mp.chipSpeedMul, sz = i === 0 ? mp.chipSizeMax : mp.chipSizeMin + randFn() * Math.max(2, (mp.chipSizeMax - mp.chipSizeMin) * 0.55), sk: VfxSpriteSlotKey = mp.useFrostRing && i === 0 ? 'frostCrystal' : mp.pinpointSparkle && i < 2 ? 'sparkle' : i % 2 === 0 ? 'primarySprite' : 'secondarySprite', ch = sk === 'frostCrystal' ? '#9FD8CE' : sk === 'sparkle' ? pal.flashHex : (i % 2 === 0 ? bc : pal.accentHex); ok = q('impact', sL.x + Math.cos(ang) * r0, sL.y + Math.sin(ang) * r0, sL.x + Math.cos(ang) * dist, sL.y + Math.sin(ang) * dist, 1.0, 0.58, mp.chipDurMs + (isSak ? 40 : 0) + Math.round(randFn() * 25), 1, 'particle', false, ch, isSak && sk === 'primarySprite' ? sz + 3 : sz, isSak && sk === 'primarySprite' ? sz + 3 : sz, 26, (i % 2 === 0 ? 1 : -1) * cell * 0.14, sk, randFn() * 360, (randFn() - 0.5) * 240, isSak || sk === 'primarySprite' ? 3.0 : 0, mp.chipGravity, 'outExpo', false, mp.mutedSpecular ? 0.78 : 0.98) || ok; } }
      return ok;
    }
    if (ev.kind === 'combo') {
      const tier = Math.max(1, ev.tier), tIdx = Math.min(5, tier), stg = comboTierStage(tier), cDiam = Math.round(cell * (tIdx >= 5 ? 4.25 : tIdx === 4 ? 3.85 : tIdx === 3 ? 2.95 : tIdx === 2 ? 2.25 : 1.65)), rDur = tIdx >= 5 ? 500 : tIdx === 4 ? 460 : tIdx === 3 ? 360 : tIdx === 2 ? 280 : 220;
      let ok = q('impact', sL.x, sL.y, sL.x, sL.y, 1, 1, rDur, count, 'ring', useLite, stg.ring, cDiam, cDiam, 0, 0, undefined, 0, 0, 0, 0, 'outCubic', false, tIdx >= 4 ? 1.0 : tIdx === 3 ? 0.94 : tIdx === 2 ? 0.80 : 0.56);
      if (!reduceMotion && tier >= 2 && !skipSecondaryRing) ok = q('impact', sL.x, sL.y, sL.x, sL.y, 1, 1, tIdx >= 4 ? 380 : 270, 1, 'ring', useLite, stg.core, Math.round(cDiam * (tIdx >= 4 ? 0.69 : 0.72)), Math.round(cDiam * (tIdx >= 4 ? 0.69 : 0.72)), tIdx >= 4 ? 44 : 40, 0, undefined, 0, 0, 0, 0, 'outCubic', false, tIdx >= 4 ? 0.98 : tIdx === 3 ? 0.88 : 0.74) || ok; if (!reduceMotion) { if (tIdx >= 3) ok = q('impact', sL.x, sL.y, sL.x, sL.y, 0.78, 1.18, tIdx >= 4 ? 360 : 240, 0, 'particle', false, stg.halo, cell * (tIdx >= 5 ? 2.65 : tIdx === 4 ? 2.40 : 1.65), cell * (tIdx >= 5 ? 2.65 : tIdx === 4 ? 2.40 : 1.65), 0, 0, 'softGlow', 0, 0, 0, 0, 'outQuad', false, tIdx >= 4 ? 0.76 : 0.52) || ok; ok = q('impact', sL.x - cell * 0.22, sL.y + cell * 0.22, sL.x - cell * 0.22, sL.y + cell * 0.22, 0.45, 1.22, tIdx >= 4 ? 290 : 200, 0, 'particle', false, stg.core, cell * (tIdx >= 5 ? 1.48 : tIdx === 4 ? 1.35 : tIdx === 3 ? 0.94 : tIdx === 2 ? 0.72 : 0.52), cell * (tIdx >= 5 ? 1.48 : tIdx === 4 ? 1.35 : tIdx === 3 ? 0.94 : tIdx === 2 ? 0.72 : 0.52), 16, 0, 'sparkle', 45, 42, 0, 0, 'outExpo', false, tIdx >= 4 ? 1.0 : tIdx === 3 ? 0.96 : tIdx === 2 ? 0.90 : 0.78) || ok; if (tIdx >= 2) { const mN = tIdx >= 5 ? 5 : tIdx === 4 ? 4 : tIdx === 3 ? 3 : 2; for (let i = 0; i < mN; i++) { const ang = 0.85 + i * 0.58, r1 = (tIdx >= 4 ? 44 : 32) + i * 8, sz = (tIdx >= 4 ? 22 : 16) + (i % 2) * 5; ok = q('impact', sL.x, sL.y, sL.x + Math.cos(ang) * r1 * (i % 2 === 0 ? 1 : -1), sL.y + Math.sin(ang) * r1, 0.88, 0.35, tIdx >= 4 ? 360 : 260, 0, 'particle', false, i % 2 === 0 ? stg.text : stg.ring, sz, sz, 18 + i * 22, 0, 'sparkle', i * 35, 72, 0, 0, 'outQuad', false, tIdx >= 4 ? 0.96 : 0.82) || ok; } } }
      if (tier >= 4 && this._catPawEnabled && !reduceMotion) { const px = Math.max(-designW * 0.40, Math.min(designW * 0.40, sL.x + (sL.x > designW * 0.16 ? -78 : 78))), py = Math.max(-designH * 0.34, Math.min(designH * 0.32, sL.y + 12)); ok = q('color-wave', px, py, px, py + 10, 0.72, 1.12, 380, 1, 'catPaw', false, '#FFFFFF', 80, 80, 40, 0, 'catPaw', -14, 18) || ok; } return ok; }
    if (ev.kind === 'color-wave') {
      const cw = normalizeVfxBeadColorHex(ev.colorHex, pal.primaryHex); let ok = false;
      if (!reduceMotion) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.25, d = 85 + (i % 2) * 36; ok = q('impact', sL.x, sL.y, sL.x + Math.cos(a) * d, sL.y + Math.sin(a) * d, 0.55, 1.05, 320, 1, 'particle', false, cw, 36, 36, 40 + i * 24, 0, 'sparkle', i * 30, 120, 0, 0, 'outCubic', false, 0.85) || ok; }
      return ok;
    }
    if (ev.kind === 'iron-finale') {
      const stg = ev.stage; if (stg === 1 || stg === 3 || reduceMotion) return false;
      let ok = false;
      if (stg === 2) {
        for (let i = 0; i < 8; i++) { const u = i / 7, sx = -94 * Math.cos(Math.PI * 2.5 * u), sy = bL.y + 118 - 236 * u, dir = i % 2 === 0 ? -1 : 1, del = 80 + Math.round(u * 860); ok = q('iron-finale', sx + dir * 24, sy - 6, sx + dir * 56, sy + 52, 0.55, 1.35, 420, 1, 'particle', false, '#FFF3D9', 42, 42, del, dir * 14, 'steamPuff', i * 40, dir * 32, 0, -24, 'outCubic', false, 0.34 + (i % 3) * 0.05) || ok; }
        for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6, sx = -94 * Math.cos(Math.PI * 2.5 * u), sy = bL.y + 118 - 236 * u; ok = q('impact', sx, sy, sx + (i % 2 === 0 ? -28 : 28), sy + 28, 0.45, 1.15, 290, 0, 'particle', false, '#F2B233', 26, 26, 110 + i * 140, 0, 'sparkle', i * 50, 120, 0, 0, 'outCubic', false, 0.68) || ok; }
        return ok;
      }
      const compact = ev.tier === 1, waves = compact ? 1 : 2, pieces = compact ? 12 : 36, stars = compact ? 4 : 16, dust = compact ? 4 : 14;
      const ribSlot: VfxSpriteSlotKey = manifest.presets['victory-finale'].slot8 ?? 'foilRibbon', edgeX = Math.round(designW * 0.44), baseY = Math.round(-designH * 0.05);
      for (let wv = 0; wv < waves; wv++) for (let side = 0; side < 2; side++) {
        const left = side === 0, lx = left ? designW * 0.05 : designW * 0.95, tx = left ? designW * (0.28 + wv * 0.08) : designW * (0.72 - wv * 0.08);
        ok = this.spawnRibbonArc(lx, designH * (0.55 - wv * 0.04), tx, designH * (0.19 - wv * 0.03), 42, 230, IRON_POPPER_PAL[(wv * 2 + side) % IRON_POPPER_PAL.length]!, 6, 15, wv * 220 + side * 45, designW, designH, loader, 1, 0.96, 0.64, 0.42, true) || ok;
        if (wv === 0) ok = q('iron-finale', left ? -edgeX : edgeX, baseY + 12, left ? -edgeX : edgeX, baseY + 12, 0.48, 1.42, 210, 1, 'particle', false, IRON_POPPER_PAL[5]!, 104, 104, side * 45, 0, 'softGlow', 0, 0, 0, 0, 'outExpo', false, 0.94) || ok;
      }
      for (let i = 0; i < pieces; i++) {
        const left = i % 2 === 0, wave2 = !compact && i >= 18, dir = left ? 1 : -1, sx = left ? -edgeX : edgeX, sy = baseY + (i % 5) * 26;
        const dx = dir * (56 + (i % 6) * 32 + randFn() * 32), dy = (wave2 ? 335 : 255) + (i % 5) * 58 + randFn() * 52;
        const sk: VfxSpriteSlotKey = i % 3 === 0 ? ribSlot : i % 3 === 1 ? 'primarySprite' : 'sparkle', sz = sk === ribSlot ? 58 : sk === 'primarySprite' ? 44 : 34;
        ok = q('impact', sx, sy, sx + dx, sy + dy, 0.72, 1.04, compact ? 560 : 920 + (i % 5) * 48, 1, 'particle', false, IRON_POPPER_PAL[i % IRON_POPPER_PAL.length]!, sz, sz, (wave2 ? 210 : 0) + Math.floor((i % 18) / 2) * 18, dir * (56 + (i % 3) * 20), sk, randFn() * 360, dir * (170 + (i % 3) * 55), sk === ribSlot ? 4.4 : 3.2, 230, 'outCubic', false, 0.98) || ok;
      }
      for (let k = 0; k < stars; k++) {
        const ang = (k / stars) * Math.PI * 2 + 0.2, sx = Math.cos(ang) * designW * (0.31 + (k % 3) * 0.05), sy = bL.y + Math.sin(ang) * designH * (0.20 + (k % 2) * 0.05), sz = k % 3 === 0 ? 52 : k % 3 === 1 ? 38 : 26;
        ok = q('iron-finale', sx, sy, sx, sy + 24, 0.36, 1.18, compact ? 440 : 520 + (k % 3) * 110, 1, 'particle', false, IRON_POPPER_PAL[(k * 2 + 1) % IRON_POPPER_PAL.length]!, sz, sz, 40 + (k * 38) % 600, 0, 'sparkle', k * 35, (k % 2 === 0 ? 1 : -1) * 105, 0, 0, 'outCubic', false, 0.96) || ok;
      }
      for (let d = 0; d < dust; d++) {
        const dx = ((d * 0.618) % 1 - 0.5) * designW * 0.84, dy = bL.y + ((d * 0.381) % 1 - 0.5) * designH * 0.42, sz = 18 + (d % 3) * 5;
        ok = q('impact', dx, dy, dx + (d % 2 === 0 ? 18 : -18), dy + 45 + (d % 4) * 13, 0.65, 0.95, 680 + (d % 4) * 75, 0, 'particle', false, d % 2 === 0 ? '#F2B233' : '#FFF3D9', sz, sz, 160 + d * 42, 0, d % 2 === 0 ? 'softGlow' : 'sparkle', d * 28, 45, 0, -18, 'inOutSine', false, 0.72 + (d % 3) * 0.06) || ok;
      }
      return ok;
    }
    if (ev.kind === 'victory-finale') {
      const edgeX = Math.round(designW * 0.40), baseY = Math.round(-designH * 0.02), ribSlot: VfxSpriteSlotKey = manifest.presets['victory-finale'].slot8 ?? 'foilRibbon'; let ok = false;
      if (!reduceMotion) { for (let i = 0; i < Math.max(8, Math.min(16, Math.round(16 * emitScale))); i++) { const left = i % 2 === 0, sx = left ? -edgeX : edgeX, sy = baseY + randFn() * (designH * 0.28), sk: VfxSpriteSlotKey = i % 3 === 0 ? ribSlot : i % 3 === 1 ? 'primarySprite' : 'sparkle', sz = i % 3 === 0 ? 64 : i % 3 === 1 ? 52 : 46; ok = q('impact', sx, sy, sx + (left ? 1 : -1) * (70 + randFn() * 95), sy + 185 + randFn() * 165, 0.78, 1.12, 1180 + Math.round(randFn() * 380), 2, 'particle', false, i % 3 === 0 ? pal.accentHex : i % 3 === 2 ? pal.flashHex : manifest.rimProfile.tintHex, sz, sz, 90 + i * 26, left ? 75 : -75, sk, randFn() * 360, (randFn() - 0.5) * 210, 3.2 + randFn() * 2.4, 220, 'outCubic', false, 0.95) || ok; } for (let i = 0; i < 6; i++) { const tx = (i - 2.5) * designW * 0.13, ty = designH * (0.32 + (i % 2) * 0.08); ok = q('impact', tx, ty, tx, ty + 28, 0.45, 1.18, 580, 1, 'particle', false, i % 2 === 0 ? pal.flashHex : pal.accentHex, 44, 44, 120 + i * 65, 0, 'sparkle', i * 30, 85, 0, 0, 'outCubic', false, 0.92) || ok; } }
      if (this._catPawEnabled && !reduceMotion) { const px = Math.round(designW * 0.34), py = Math.round(designH * 0.16); ok = q('victory-finale', px, py, px, py + 12, 0.7, 1.08, 460, 1, 'catPaw', false, '#FFFFFF', 74, 74, 240, 0, 'catPaw', -12, 14) || ok; }
      return ok;
    }
    return q(ev.kind, sL.x, sL.y, sL.x, sL.y, 0.7, 1.15, 240, count, 'particle', useLite, ev.colorHex || manifest.ringProfile.tintHex, 56, 56, 0, 0, 'softGlow');
  }
  spawnParticleBurst(ev: VfxEmitEvent, designW: number, designH: number, emitScale: number, shortBurst: boolean, loader: VfxThemeLoader): boolean {
    if (ev.kind === 'iron-finale' || ev.kind === 'impact') return false;
    if (ev.kind === 'flight-start') { if (this._lastReduceMotion) return false; const batch = resolveFlightBatchPlan(ev.flightOrder, Math.max(1, ev.beadCount), Math.hypot(ev.toX - ev.x, ev.toY - ev.y), ev.stage === 2); if (!batch.emitTrailParticles) return false; const pal = resolveVfxThemePalette(loader.ensureAssets().manifest), mp = resolveFlightMaterialProfile(this._beadStyle); return this.spawnParticlePreset('flight-trail', ev.x, ev.y, blendFlightColorHex(ev.colorHex, pal.accentHex, mp.beadWeight), emitScale, designW, designH, shortBurst, loader, ev.toX, ev.toY, flightArcLiftPx(ev.toX - ev.x, ev.toY - ev.y), ev.durationMs > 0 ? ev.durationMs : 155, Math.max(0, ev.delayMs)); }
    const k = presetKeyForEvent(ev.kind); return k ? this.spawnParticlePreset(k, ev.x, ev.y, ev.colorHex, emitScale, designW, designH, shortBurst, loader) : false;
  }
  spawnParticlePreset(presetKey: VfxParticlePresetKey, x: number, y: number, colorHex: string, emitScale: number, designW: number, designH: number, shortBurst: boolean, loader: VfxThemeLoader, arcToX?: number, arcToY?: number, arcLiftPx = 0, arcDurMs = 155, delayMs = 0): boolean {
    if (emitScale <= 0) return false;
    const slot = this._acquirePs(presetKey); if (!slot) return false;
    const assets = loader.ensureAssets(), spec = assets.manifest.presets[presetKey], count = Math.max(2, Math.ceil(spec.maxParticlesT3 * emitScale * (shortBurst ? 0.45 : 1)));
    const local = mapDesignToVfxLocal(x, y, designW, designH, this._tmpStart);
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.count);
    const ps = slot.ps, pa = assets.presets[presetKey];
    if (pa && presetKey !== 'victory-finale') { ps.custom = false; ps.file = pa; }
    else { ps.custom = true; this._configureProceduralPs(ps, presetKey, assets.manifest.finaleTemplate, count, shortBurst, colorHex || assets.manifest.ringProfile.tintHex); }
    ps.spriteFrame = loader.frameForSlot(assets.manifest.atlas8Path ? presetSlotFor8Atlas(presetKey, spec.slot8) : spec.quadrant);
    if (assets.matParticle && ps.customMaterial !== assets.matParticle) ps.customMaterial = assets.matParticle;
    const topFinale = presetKey === 'victory-finale' && assets.manifest.finaleTemplate !== 'radial-bloom' /* ambient-rain & celebration-burst */, followArc = arcToX !== undefined && arcToY !== undefined;
    ps.positionType = ParticleSystem2D.PositionType?.FREE ?? 0; ps.totalParticles = count; ps.emissionRate = followArc ? Math.max(40, Math.round(count / Math.max(0.08, arcDurMs * 0.001))) : Math.max(4, count * 2.2);
    slot.followArc = followArc; slot.sx = local.x; slot.sy = local.y; slot.lift = arcLiftPx; slot.delayMs = Math.max(0, delayMs);
    if (followArc) { const eL = mapDesignToVfxLocal(arcToX, arcToY, designW, designH, this._tmpEnd); slot.ex = eL.x; slot.ey = eL.y; }
    slot.node.setPosition(topFinale ? 0 : local.x, topFinale ? designH * 0.36 : local.y, 0);
    slot.active = true; slot.elapsedMs = 0; slot.count = count; slot.durationMs = followArc ? arcDurMs : presetKey === 'victory-finale' ? (shortBurst ? 720 : 1350) : 650;
    slot.started = slot.delayMs <= 0; slot.stopped = false; slot.node.active = slot.started; if (slot.started) ps.resetSystem();
    this._activeParticles += count; return true;
  }
  tick(dtMs: number, loader: VfxThemeLoader): void {
    this._tickQuadArray(this._impactPool, dtMs); this._tickQuadArray(this._flightPool, dtMs); this._tickQuadArray(this._overlayPool, dtMs);
    for (let i = 0; i < this._ribbonPool.length; i++) {
      const s = this._ribbonPool[i]; if (!s || !s.active) continue;
      if (s.delayMs > 0) { s.delayMs -= dtMs; if (s.delayMs > 0) continue; s.node.active = true; }
      s.elapsedMs += dtMs; const p = s.elapsedMs / s.durationMs;
      if (p >= 1) { s.active = false; s.node.active = false; continue; }
      const c = s.sprite.color; s.node.setScale(1, flightRibbonAgeScale(p), 1);
      this._tmpColor.set(c.r, c.g, c.b, Math.max(1, Math.min(255, Math.round(flightRibbonAgeAlpha(p) * s.peakAlpha)))); s.sprite.color = this._tmpColor;
    }
    this._tickPsArray(this._burstPsPool, dtMs); this._tickPsArray(this._trailPsPool, dtMs); this._tickPsArray(this._finalePsPool, dtMs);
    const hasRim = this._hasActiveMat('rim'), hasFrost = this._hasActiveMat('rimFrost');
    if (hasRim || hasFrost) {
      const rp = loader.ensureAssets().manifest.rimProfile; this._rimElapsedSec += dtMs * 0.001;
      if (hasRim) { const m = loader.selectMaterial('rim', false); if (m) { this._flowVec.set(this._rimElapsedSec, rp.bandWidth, rp.flowSpeed, 0.92); m.setProperty('flowParams', this._flowVec); } }
      if (hasFrost) { const m = loader.selectMaterial('rimFrost', false); if (m) { this._flowVec.set(this._rimElapsedSec, rp.bandWidth, rp.flowSpeed * 0.85, 0.94); m.setProperty('flowParams', this._flowVec); } }
    }
  }
  fadeOutActive(fadeMs = 70, includeAllModal = false): void {
    const dur = Math.max(40, Math.min(80, Math.round(fadeMs)));
    const fq = (pool: QuadSlot[]): void => { for (let i = 0; i < pool.length; i++) { const s = pool[i]; if (!s || !s.active || (!includeAllModal && (s.isFlight || s.durationMs < 300))) continue; if (s.delayMs > 0) { s.active = false; s.fadeLeftMs = 0; s.fadeDurMs = 0; if (s.node.isValid) s.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - s.particleCount); s.particleCount = 0; } else { s.fadeDurMs = dur; s.fadeLeftMs = s.fadeLeftMs > 0 ? Math.min(s.fadeLeftMs, dur) : dur; } } };
    fq(this._impactPool); fq(this._overlayPool); if (!includeAllModal) return; fq(this._flightPool);
    for (let i = 0; i < this._ribbonPool.length; i++) { const r = this._ribbonPool[i]; if (!r || !r.active) continue; if (r.delayMs > 0) { r.active = false; if (r.node.isValid) r.node.active = false; } else r.durationMs = Math.min(r.durationMs, r.elapsedMs + dur); }
    const fp = (pool: ParticleSlot[]): void => { for (let i = 0; i < pool.length; i++) { const s = pool[i]; if (!s || !s.active) continue; if (!s.started) { s.active = false; s.followArc = false; s.started = false; s.stopped = false; s.delayMs = 0; if (s.node.isValid) s.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - s.count); s.count = 0; continue; } if (!s.stopped) { s.stopped = true; if (s.ps.isValid) s.ps.stopSystem(); } const ae = s.followArc ? s.elapsedMs - s.delayMs : s.elapsedMs; s.durationMs = Math.min(s.durationMs, s.followArc ? ae + dur - 240 : ae + dur); } };
    fp(this._burstPsPool); fp(this._trailPsPool); fp(this._finalePsPool);
  }
  clearActiveSlots(): void {
    const clrQ = (pool: QuadSlot[]): void => { for (let i = 0; i < pool.length; i++) { const s = pool[i]; if (!s) continue; s.active = false; s.fadeLeftMs = 0; s.fadeDurMs = 0; s.particleCount = 0; s.peakAlpha = 1; s.upArcOnly = false; if (s.node.isValid) s.node.active = false; if (s.sprite.isValid) { s.sprite.customMaterial = null; s.sprite.spriteFrame = null; } } };
    const clrP = (pool: ParticleSlot[]): void => { for (let i = 0; i < pool.length; i++) { const s = pool[i]; if (!s) continue; if (s.active && s.ps.isValid) s.ps.stopSystem(); s.active = false; s.count = 0; s.followArc = false; s.started = false; s.stopped = false; s.delayMs = 0; if (s.node.isValid) s.node.active = false; if (s.ps.isValid) s.ps.customMaterial = null; } };
    clrQ(this._impactPool); clrQ(this._flightPool); clrQ(this._overlayPool);
    for (let i = 0; i < this._ribbonPool.length; i++) { const r = this._ribbonPool[i]; if (!r) continue; r.active = false; if (r.node.isValid) r.node.active = false; if (r.sprite.isValid) { r.sprite.customMaterial = null; r.sprite.spriteFrame = null; } }
    clrP(this._burstPsPool); clrP(this._trailPsPool); clrP(this._finalePsPool); this._activeParticles = 0; this._freezeRemSec = 0;
  }
  getRibbonInUse(): number { let n = 0; for (let i = 0; i < this._ribbonPool.length; i++) if (this._ribbonPool[i]?.active) n++; return n; }
  getRingInUse(): number { let n = 0; for (let i = 0; i < this._impactPool.length; i++) { const s = this._impactPool[i]; if (s?.active && (s.matKind === 'ring' || s.matKind === 'ringFrost')) n++; } for (let i = 0; i < this._overlayPool.length; i++) { const s = this._overlayPool[i]; if (s?.active && (s.matKind === 'ring' || s.matKind === 'ringFrost')) n++; } return n; }
  countInUse(): number { const c = (arr: readonly { active: boolean }[]): number => { let k = 0; for (let i = 0; i < arr.length; i++) if (arr[i]?.active) k++; return k; }; return this.getRibbonInUse() + c(this._impactPool) + c(this._flightPool) + c(this._overlayPool) + c(this._burstPsPool) + c(this._trailPsPool) + c(this._finalePsPool); }
  private _createQuadPool(parent: Node, target: QuadSlot[], count: number, prefix: string, isFlight: boolean, isOverlay: boolean, defaultFrame: SpriteFrame): void {
    for (let i = 0; i < count; i++) { const node = new Node(`${prefix}_${i}`); node.layer = parent.layer; node.active = false; const ui = node.addComponent(UITransform); ui.setContentSize(64, 64); const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.spriteFrame = defaultFrame; parent.addChild(node); target.push({ node, sprite, ui, active: false, elapsedMs: 0, durationMs: 320, delayMs: 0, fadeLeftMs: 0, fadeDurMs: 0, startX: 0, startY: 0, endX: 0, endY: 0, curveLiftPx: 0, upArcOnly: false, baseScale: 1, endScale: 1, rotStartDeg: 0, rotSpeedDeg: 0, flipFreq: 0, gravityY: 0, easing: 'outCubic', particleCount: 0, peakAlpha: 1, isFlight, isOverlay, useLiteShader: false, matKind: 'ring' }); }
  }
  private _createPsPool(parent: Node, target: ParticleSlot[], count: number, prefix: string): void {
    for (let i = 0; i < count; i++) { const node = new Node(`${prefix}_${i}`); node.layer = parent.layer; node.active = false; const ps = node.addComponent(ParticleSystem2D); ps.playOnLoad = false; ps.autoRemoveOnFinish = false; ps.custom = true; ps.positionType = ParticleSystem2D.PositionType.FREE; parent.addChild(node); target.push({ node, ps, active: false, elapsedMs: 0, durationMs: 600, count: 0, followArc: false, sx: 0, sy: 0, ex: 0, ey: 0, lift: 0, delayMs: 0, started: false, stopped: false }); }
  }
  private _activateQuad(slot: QuadSlot, sx: number, sy: number, ex: number, ey: number, baseScale: number, endScale: number, durationMs: number, count: number, matKind: VfxSlotMatKind, useLite: boolean, colorHex: string, loader: VfxThemeLoader, widthPx = 0, heightPx = 0, delayMs = 0, curveLiftPx = 0, slotKey?: VfxSpriteSlotKey, rotStartDeg = 0, rotSpeedDeg = 0, flipFreq = 0, gravityY = 0, easing: PowerupEasingKind = 'outCubic', upArcOnly = false, peakAlpha = 1): boolean {
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);
    const fixedRing = matKind === 'ring' || matKind === 'ringFrost';
    slot.active = true; slot.elapsedMs = 0; slot.durationMs = durationMs; slot.delayMs = delayMs > 0 ? delayMs : 0; slot.fadeLeftMs = 0; slot.fadeDurMs = 0;
    slot.startX = sx; slot.startY = sy; slot.endX = ex; slot.endY = ey; slot.curveLiftPx = curveLiftPx; slot.upArcOnly = upArcOnly; slot.baseScale = fixedRing ? 1 : baseScale; slot.endScale = fixedRing ? 1 : endScale;
    slot.rotStartDeg = rotStartDeg; slot.rotSpeedDeg = rotSpeedDeg; slot.flipFreq = flipFreq; slot.gravityY = gravityY; slot.easing = easing; slot.particleCount = count; slot.peakAlpha = peakAlpha; slot.useLiteShader = useLite; slot.matKind = matKind;
    slot.ui.setContentSize(widthPx > 0 ? widthPx : 64, heightPx > 0 ? heightPx : 64);
    const sf = slotKey ? loader.frameForSlot(slotKey) : loader.frameForMatKind(matKind), mat = loader.selectMaterial(matKind, useLite);
    if (slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
    if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
    this._activeParticles += count; const initCol = parseHexColor(colorHex, this._tmpColor);
    if (matKind === 'sheen') { const k = Math.max(0.01, Math.min(1, peakAlpha)); initCol.set(Math.round(initCol.r * k), Math.round(initCol.g * k), Math.round(initCol.b * k), 255); }
    else initCol.a = Math.max(1, Math.min(255, Math.round(255 * peakAlpha)));
    slot.sprite.color = initCol; slot.node.setPosition(sx, sy, 0); slot.node.angle = rotStartDeg; slot.node.setScale(slot.baseScale, slot.baseScale, 1); slot.node.active = slot.delayMs <= 0; return true;
  }
  private _configureProceduralPs(ps: ParticleSystem2D, presetKey: VfxParticlePresetKey, template: VfxFinaleTemplate, count: number, shortBurst: boolean, colorHex: string): void {
    const startCol = parseHexColor(colorHex, this._tmpColor); this._tmpEndColor.set(startCol.r, startCol.g, startCol.b, 0);
    ps.startColor = startCol; ps.endColor = this._tmpEndColor; ps.totalParticles = count;
    ps.duration = presetKey === 'victory-finale' ? (shortBurst ? 0.4 : 0.95) : 0.18; ps.life = presetKey === 'victory-finale' ? 1.15 : 0.42; ps.lifeVar = 0.18;
    ps.startSize = presetKey === 'flight-trail' ? 14 : presetKey === 'victory-finale' ? 24 : 20; ps.endSize = presetKey === 'victory-finale' ? 12 : 6;
    if (presetKey === 'victory-finale' && template !== 'radial-bloom') { this._tmpGravity.set(0, -68); this._tmpPosVar.set(310, 24); ps.angle = 265; ps.angleVar = 22; ps.speed = 65; ps.speedVar = 30; ps.startSpin = 0; ps.startSpinVar = 180; ps.endSpin = 140; ps.endSpinVar = 90; }
    else if (presetKey === 'victory-finale' && template === 'radial-bloom') { this._tmpGravity.set(0, -15); this._tmpPosVar.set(20, 20); ps.angle = 90; ps.angleVar = 180; ps.speed = 160; ps.speedVar = 50; }
    else { this._tmpGravity.set(0, -180); this._tmpPosVar.set(16, 16); ps.angle = 90; ps.angleVar = 180; ps.speed = 130; ps.speedVar = 45; }
    ps.gravity = this._tmpGravity; ps.posVar = this._tmpPosVar;
  }
  private _tickQuadArray(pool: QuadSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i]; if (!slot || !slot.active) continue;
      if (slot.delayMs > 0) { slot.delayMs -= dtMs; if (slot.delayMs > 0) continue; slot.node.active = true; }
      slot.elapsedMs += dtMs; if (slot.matKind === 'rimFrost' && this._freezeRemSec > 0 && slot.elapsedMs > 350 && slot.fadeDurMs === 0) slot.elapsedMs = 350; const p = slot.elapsedMs / slot.durationMs;
      let fadeMul = 1; if (slot.fadeDurMs > 0) { slot.fadeLeftMs -= dtMs; if (slot.fadeLeftMs <= 0) { slot.active = false; slot.fadeLeftMs = 0; slot.fadeDurMs = 0; slot.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount); slot.particleCount = 0; continue; } fadeMul = slot.fadeLeftMs / slot.fadeDurMs; }
      if (p >= 1) { slot.active = false; slot.fadeLeftMs = 0; slot.fadeDurMs = 0; slot.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount); slot.particleCount = 0; continue; }
      const ease = evalEasing(slot.easing, p), dx = slot.endX - slot.startX, dy = slot.endY - slot.startY; let px = slot.startX + dx * ease, py = slot.startY + dy * ease;
      if (slot.curveLiftPx !== 0) { const len = Math.hypot(dx, dy) || 1, u = 1 - ease, cx = slot.upArcOnly ? (slot.startX + slot.endX) * 0.5 : (slot.startX + slot.endX) * 0.5 + (-dy / len) * slot.curveLiftPx, cy = slot.upArcOnly ? (slot.startY + slot.endY) * 0.5 + slot.curveLiftPx : (slot.startY + slot.endY) * 0.5 + (dx / len) * slot.curveLiftPx; px = u * u * slot.startX + 2 * u * ease * cx + ease * ease * slot.endX; py = u * u * slot.startY + 2 * u * ease * cy + ease * ease * slot.endY; }
      if (slot.gravityY !== 0) py -= slot.gravityY * p * p;
      slot.node.setPosition(px, py, 0); if (slot.rotSpeedDeg !== 0) slot.node.angle = slot.rotStartDeg + slot.rotSpeedDeg * (slot.elapsedMs * 0.001);
      const sc = slot.baseScale + (slot.endScale - slot.baseScale) * ease, c = slot.sprite.color, lin = slot.matKind === 'ring' || slot.matKind === 'ringFrost';
      slot.node.setScale(sc, slot.flipFreq > 0 ? sc * Math.max(0.2, Math.abs(Math.cos(p * slot.flipFreq * Math.PI))) : sc, 1);
      const rimEnv = slot.matKind === 'rimFrost' ? (slot.elapsedMs < 350 ? Math.sin((slot.elapsedMs / 350) * Math.PI * 0.5) : this._freezeRemSec > 0 ? (this._freezeRemSec <= 2 ? 0.52 + 0.48 * Math.sin(this._rimElapsedSec * 11.0) : 0.68 + 0.32 * Math.sin(this._rimElapsedSec * 4.2)) : Math.pow(1 - Math.min(1, (slot.elapsedMs - 350) / Math.max(1, slot.durationMs - 350)), 2)) : -1, aVal = slot.matKind === 'sheen' ? Math.round((1 - p) * 255) : rimEnv >= 0 ? Math.round(rimEnv * 255 * slot.peakAlpha * fadeMul) : Math.round((lin ? (1 - p) : Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5) * (1 - p * p)) * 255 * slot.peakAlpha * fadeMul);
      this._tmpColor.set(c.r, c.g, c.b, Math.max(1, Math.min(255, aVal))); slot.sprite.color = this._tmpColor;
    }
  }
  private _tickPsArray(pool: ParticleSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i]; if (!s || !s.active) continue; s.elapsedMs += dtMs;
      if (!s.started) { if (s.elapsedMs < s.delayMs) continue; s.started = true; s.node.active = true; s.ps.resetSystem(); }
      const ae = s.elapsedMs - s.delayMs;
      if (s.followArc) {
        const p = Math.min(1, ae / Math.max(1, s.durationMs)), e = 1 - (1 - p) * (1 - p), u = 1 - e, cx = (s.sx + s.ex) * 0.5, cy = (s.sy + s.ey) * 0.5 + s.lift;
        s.node.setPosition(u * u * s.sx + 2 * u * e * cx + e * e * s.ex, u * u * s.sy + 2 * u * e * cy + e * e * s.ey, 0);
        if (ae >= s.durationMs * 0.72 && !s.stopped) { s.stopped = true; s.ps.stopSystem(); }
        if (ae >= s.durationMs + 240) { s.active = false; s.followArc = false; s.started = false; s.stopped = false; s.delayMs = 0; s.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - s.count); s.count = 0; }
      } else if (ae >= s.durationMs) { s.ps.stopSystem(); s.active = false; s.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - s.count); s.count = 0; }
    }
  }
  private _hasActiveMat(kind: VfxSlotMatKind): boolean { for (let i = 0; i < this._impactPool.length; i++) if (this._impactPool[i]?.active && this._impactPool[i].matKind === kind) return true; for (let i = 0; i < this._overlayPool.length; i++) if (this._overlayPool[i]?.active && this._overlayPool[i].matKind === kind) return true; return false; }
  private _pickSlot<T extends { active: boolean }>(pool: readonly T[], start: number): number { for (let i = 0, len = pool.length; i < len; i++) { const idx = (start + i) % len; const s = pool[idx]; if (s && !s.active) return idx; } return start % pool.length; }
  private _acquireQuad(kind: VfxEmitEvent['kind']): QuadSlot | null { const isF = kind === 'flight-start' || kind === 'flight-end', isO = kind === 'color-wave' || kind === 'iron-finale' || kind === 'victory-finale'; if (isF) { const i = this._pickSlot(this._flightPool, this._flightCur); this._flightCur = (i + 1) % this._flightPool.length; return this._flightPool[i] ?? null; } if (isO) { const i = this._pickSlot(this._overlayPool, this._overlayCur); this._overlayCur = (i + 1) % this._overlayPool.length; return this._overlayPool[i] ?? null; } const i = this._pickSlot(this._impactPool, this._impactCur); this._impactCur = (i + 1) % this._impactPool.length; return this._impactPool[i] ?? null; }
  private _acquirePs(key: VfxParticlePresetKey): ParticleSlot | null { if (key === 'flight-trail') { const i = this._pickSlot(this._trailPsPool, this._trailCur); this._trailCur = (i + 1) % this._trailPsPool.length; return this._trailPsPool[i] ?? null; } if (key === 'victory-finale') { const i = this._pickSlot(this._finalePsPool, this._finaleCur); this._finaleCur = (i + 1) % this._finalePsPool.length; return this._finalePsPool[i] ?? null; } const i = this._pickSlot(this._burstPsPool, this._burstCur); this._burstCur = (i + 1) % this._burstPsPool.length; return this._burstPsPool[i] ?? null; }
}
