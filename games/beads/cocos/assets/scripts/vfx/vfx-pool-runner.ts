/**
 * 《千面拼豆》午后工坊 GPU 光效多池驱动器（Quad + 24 槽贝塞尔丝带 + ParticleSystem2D 池，Cocos 3.8.8）。
 * 极坐标环固定尺寸零暴力放大；丝带池共享 ribbonBrush + matParticle 1 DrawCall；零热路径分配与全局伪随机。
 */
import { Color, Node, ParticleSystem2D, Sprite, SpriteFrame, UITransform, Vec2, Vec4 } from 'cc';
import { VFX_GOVERNOR_TUNING, type VfxEmitEvent } from '../game/config/vfx-events';
import { VFX_PARTICLE_POOL_CAPS, type VfxAtlas8Slot, type VfxFinaleTemplate, type VfxParticlePresetKey } from '../game/config/vfx-theme-manifest';
import type { PowerupEasingKind, PowerupGpuSpawnSpec } from './powerup-gpu-fx';
import type { VfxSlotMatKind, VfxSpriteSlotKey, VfxThemeLoader } from './vfx-theme-loader';

export const VFX_RIBBON_POOL_CAP = 24;

interface QuadSlot {
  node: Node; sprite: Sprite; ui: UITransform; active: boolean; elapsedMs: number; durationMs: number; delayMs: number;
  startX: number; startY: number; endX: number; endY: number; curveLiftPx: number; baseScale: number; endScale: number;
  rotStartDeg: number; rotSpeedDeg: number; flipFreq: number; gravityY: number; easing: PowerupEasingKind;
  particleCount: number; isFlight: boolean; isOverlay: boolean; useLiteShader: boolean; matKind: VfxSlotMatKind;
}
interface RibbonSlot { node: Node; sprite: Sprite; ui: UITransform; active: boolean; elapsedMs: number; durationMs: number; delayMs: number; peakAlpha: number; }
interface ParticleSlot { node: Node; ps: ParticleSystem2D; active: boolean; elapsedMs: number; durationMs: number; count: number; }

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
function presetSlotFor8Atlas(key: VfxParticlePresetKey, themeId: string): VfxAtlas8Slot {
  return key === 'iron-steam' ? 'steamPuff' : key === 'victory-finale' ? (themeId === 'window-sakura' ? 'secondarySprite' : 'foilRibbon') : key === 'flight-trail' ? 'secondarySprite' : (key === 'combo-burst' || key === 'color-wave' ? 'sparkle' : 'primarySprite');
}

export class VfxPoolRunner {
  private readonly _impactPool: QuadSlot[] = []; private readonly _flightPool: QuadSlot[] = [];
  private readonly _overlayPool: QuadSlot[] = []; private readonly _ribbonPool: RibbonSlot[] = [];
  private readonly _burstPsPool: ParticleSlot[] = []; private readonly _trailPsPool: ParticleSlot[] = []; private readonly _finalePsPool: ParticleSlot[] = [];
  private _impactCur = 0; private _flightCur = 0; private _overlayCur = 0; private _ribbonCur = 0;
  private _burstCur = 0; private _trailCur = 0; private _finaleCur = 0;
  private _activeParticles = 0; private _rimElapsedSec = 0; private _catPawEnabled = true; private _beadStyle = 'facet-4';
  private readonly _tmpColor = new Color(255, 255, 255, 255); private readonly _tmpEndColor = new Color(255, 255, 255, 0);
  private readonly _tmpStart = { x: 0, y: 0 }; private readonly _tmpEnd = { x: 0, y: 0 };
  private readonly _tmpGravity = new Vec2(0, -160); private readonly _tmpPosVar = new Vec2(12, 12);
  private readonly _flowVec = new Vec4(0, 0.06, 0.36, 0.92);

  get activeParticles(): number { return this._activeParticles; }
  get catPawEasterEggEnabled(): boolean { return this._catPawEnabled; }
  get beadStyle(): string { return this._beadStyle; }
  setCatPawEasterEggEnabled(enabled: boolean): void { this._catPawEnabled = enabled; }
  setBeadStyle(style: string): void { if (style) this._beadStyle = style.endsWith('-holeless') ? style.slice(0, -9) : style; }
  get totalCapacity(): number {
    return Math.max(24, VFX_GOVERNOR_TUNING.poolCapImpact * 3) + Math.max(8, VFX_GOVERNOR_TUNING.poolCapFlight * 2) + Math.max(8, VFX_GOVERNOR_TUNING.poolCapOverlay * 8)
      + VFX_RIBBON_POOL_CAP + VFX_PARTICLE_POOL_CAPS.burst + VFX_PARTICLE_POOL_CAPS.trail + VFX_PARTICLE_POOL_CAPS.finale;
  }
  ensurePools(boardLayer: Node, overlayLayer: Node, loader: VfxThemeLoader): void {
    if (this._impactPool.length > 0) return;
    const dot = loader.ensureAssets().slots.softGlow, ribSf = loader.frameForSlot('ribbonBrush');
    this._createQuadPool(boardLayer, this._impactPool, Math.max(24, VFX_GOVERNOR_TUNING.poolCapImpact * 3), 'VfxImpact', false, false, dot);
    this._createQuadPool(boardLayer, this._flightPool, Math.max(8, VFX_GOVERNOR_TUNING.poolCapFlight * 2), 'VfxFlight', true, false, dot);
    this._createQuadPool(overlayLayer, this._overlayPool, Math.max(8, VFX_GOVERNOR_TUNING.poolCapOverlay * 8), 'VfxOverlay', false, true, dot);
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
  spawnRibbonArc(sx: number, sy: number, ex: number, ey: number, curveLiftPx: number, durationMs: number, colorHex: string, segments: number, widthPx: number, delayMs: number, designW: number, designH: number, loader: VfxThemeLoader): boolean {
    if (this._ribbonPool.length === 0 || segments <= 0) return false;
    const sL = mapDesignToVfxLocal(sx, sy, designW, designH, this._tmpStart), eL = mapDesignToVfxLocal(ex, ey, designW, designH, this._tmpEnd);
    const dx = eL.x - sL.x, dy = eL.y - sL.y, len = Math.hypot(dx, dy) || 1;
    const cx = (sL.x + eL.x) * 0.5 + (-dy / len) * curveLiftPx, cy = (sL.y + eL.y) * 0.5 + (dx / len) * curveLiftPx;
    const segCount = Math.max(4, Math.min(8, Math.round(segments))), segDur = Math.max(120, Math.round(durationMs * 0.56));
    const mat = loader.selectMaterial('particle', false), sf = loader.frameForSlot('ribbonBrush'), col = parseHexColor(colorHex, this._tmpColor);
    let spawned = false;
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount, t1 = (i + 1) / segCount, tm = (t0 + t1) * 0.5, u0 = 1 - t0, u1 = 1 - t1, um = 1 - tm;
      const x0 = u0 * u0 * sL.x + 2 * u0 * t0 * cx + t0 * t0 * eL.x, y0 = u0 * u0 * sL.y + 2 * u0 * t0 * cy + t0 * t0 * eL.y;
      const x1 = u1 * u1 * sL.x + 2 * u1 * t1 * cx + t1 * t1 * eL.x, y1 = u1 * u1 * sL.y + 2 * u1 * t1 * cy + t1 * t1 * eL.y;
      const xm = um * um * sL.x + 2 * um * tm * cx + tm * tm * eL.x, ym = um * um * sL.y + 2 * um * tm * cy + tm * tm * eL.y;
      const slot = this._ribbonPool[this._ribbonCur]; this._ribbonCur = (this._ribbonCur + 1) % this._ribbonPool.length;
      if (!slot) continue;
      const taper = 0.34 + 0.66 * Math.sin(Math.PI * (0.15 + 0.75 * tm));
      slot.active = true; slot.elapsedMs = 0; slot.durationMs = segDur; slot.delayMs = Math.max(0, delayMs + Math.round(t0 * durationMs * 0.44));
      slot.peakAlpha = Math.round(235 * (0.55 + 0.45 * taper)); slot.ui.setContentSize(Math.max(18, Math.hypot(x1 - x0, y1 - y0) * 1.48), Math.max(6, widthPx * taper));
      if (slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
      if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
      slot.sprite.color = col; slot.node.setPosition(xm, ym, 0); slot.node.angle = Math.atan2(y1 - y0, x1 - x0) * (180 / Math.PI);
      slot.node.setScale(1, 1, 1); slot.node.active = slot.delayMs <= 0; spawned = true;
    }
    return spawned;
  }
  spawnPowerupSlot(spec: PowerupGpuSpawnSpec, designW: number, designH: number, loader: VfxThemeLoader): boolean {
    const slot = this._acquireQuad(spec.kind === 'flight' ? 'flight-start' : spec.kind === 'overlay' ? 'color-wave' : 'impact');
    if (!slot) return false;
    const sL = mapDesignToVfxLocal(spec.x, spec.y, designW, designH, this._tmpStart), eL = mapDesignToVfxLocal(spec.toX, spec.toY, designW, designH, this._tmpEnd);
    return this._activateQuad(slot, sL.x, sL.y, eL.x, eL.y, spec.baseScale, spec.endScale, spec.durationMs > 0 ? spec.durationMs : 480, Math.max(0, spec.particles), spec.matKind, spec.useLiteShader, spec.colorHex, loader, spec.widthPx ?? 0, spec.heightPx ?? 0, spec.delayMs ?? 0, spec.curveLiftPx ?? 0, spec.slot, spec.rotStartDeg ?? 0, spec.rotSpeedDeg ?? 0, spec.flipFreq ?? 0, spec.gravityY ?? 0, spec.easing ?? 'outCubic');
  }
  spawnEventQuad(ev: VfxEmitEvent, designW: number, designH: number, requested: number, emitScale: number, useLite: boolean, randFn: () => number, loader: VfxThemeLoader, reduceMotion = false): boolean {
    const manifest = loader.ensureAssets().manifest, count = emitScale <= 0 ? 0 : Math.max(1, Math.ceil(requested * emitScale));
    const sL = mapDesignToVfxLocal(ev.x, ev.y, designW, designH, this._tmpStart), eL = mapDesignToVfxLocal(ev.toX, ev.toY, designW, designH, this._tmpEnd);
    const bw = ev.rectW > 20 ? ev.rectW : 500, bh = ev.rectH > 20 ? ev.rectH : 500, cell = ev.cellSize > 16 ? ev.cellSize : 56, st = this._beadStyle;
    const q = (k: VfxEmitEvent['kind'], sx: number, sy: number, ex: number, ey: number, bS: number, eS: number, dur: number, cnt: number, mk: VfxSlotMatKind, lite: boolean, col: string, w = 0, h = 0, del = 0, lift = 0, sk?: VfxSpriteSlotKey, r0 = 0, rS = 0, fl = 0, gy = 0, ea: PowerupEasingKind = 'outCubic'): boolean => {
      const sl = this._acquireQuad(k); return sl ? this._activateQuad(sl, sx, sy, ex, ey, bS, eS, dur, cnt, mk, lite, col, loader, w, h, del, lift, sk, r0, rS, fl, gy, ea) : false;
    };
    if (ev.kind === 'flight-start') {
      if (reduceMotion) return false;
      const rc = st === 'jelly' ? '#FFFDF6' : st === 'celadon-crackle' ? '#9FD8CE' : (ev.colorHex || '#E5A62E');
      const ok = this.spawnRibbonArc(ev.x, ev.y, ev.toX, ev.toY, -38, 240, rc, useLite ? 4 : 6, 12, 0, designW, designH, loader);
      if (st === 'pearl') q('flight-start', sL.x, sL.y, eL.x, eL.y, 0.45, 0.9, 230, 1, 'particle', false, '#FFF9EE', 34, 34, 0, -38, 'sparkle', 0, 120, 0, 0, 'outQuad');
      return ok;
    }
    if (ev.kind === 'impact') {
      const diam = Math.round(cell * (st === 'jelly' ? 3.0 : 2.65)), col = st === 'celadon-crackle' ? '#6CC6B5' : (ev.colorHex || manifest.ringProfile.tintHex);
      if (reduceMotion) return q('impact', sL.x, sL.y, sL.x, sL.y, 1, 1, 220, 0, 'ring', true, col, diam, diam);
      let ok = q('impact', sL.x, sL.y, sL.x, sL.y, 0.55, st === 'jelly' ? 1.25 : 1.05, 95, 1, 'particle', false, st === 'jelly' ? '#FFFFFF' : '#FFF7E6', cell * 1.4, cell * 1.4, 0, 0, 'softGlow', 0, 0, 0, 0, 'outExpo');
      ok = q('impact', sL.x, sL.y, sL.x, sL.y, 1, 1, 260, Math.min(4, count), st === 'celadon-crackle' ? 'ringFrost' : 'ring', useLite, col, diam, diam, 15) || ok;
      const chips = Math.max(2, Math.min(5, Math.round((3 + ev.tier) * emitScale)));
      for (let i = 0; i < chips; i++) {
        const ang = (i / chips) * Math.PI * 2 + randFn() * 0.6, dist = cell * (0.65 + randFn() * (st === 'jelly' ? 1.05 : 0.78));
        const sk: VfxSpriteSlotKey = st === 'pearl' && i < 2 ? 'sparkle' : st === 'celadon-crackle' && i === 0 ? 'frostCrystal' : i % 2 === 0 ? 'primarySprite' : 'secondarySprite';
        const ch = sk === 'frostCrystal' ? '#9FD8CE' : sk === 'sparkle' ? '#FFF8E6' : (i % 2 === 0 ? '#F0B642' : '#BD7D40');
        ok = q('impact', sL.x, sL.y, sL.x + Math.cos(ang) * dist, sL.y + Math.sin(ang) * dist, 0.55, 0.95, 310 + Math.round(randFn() * 90), 1, 'particle', false, ch, 30, 30, 28 + i * 14, 0, sk, randFn() * 360, (randFn() - 0.5) * 260, sk === 'primarySprite' ? 3.5 : 0, 85) || ok;
      }
      return ok;
    }
    if (ev.kind === 'combo') {
      const tier = Math.max(1, ev.tier); let ok = q('impact', sL.x, sL.y, sL.x, sL.y, 1, 1, 360, count, 'ring', useLite, '#D99438', 240, 240);
      if (!reduceMotion && tier >= 3) {
        ok = q('color-wave', 0, 150, 0, 150, 1, 1, 380, 2, 'sheen', false, '#E5A62E', bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
        if (!useLite) ok = q('color-wave', 0, 150, 0, 150, 1, 1, 640, 2, 'rim', false, manifest.rimProfile.tintHex, bw + 12, bh + 12, 20, 0, undefined, 0, 0, 0, 0, 'inOutSine') || ok;
      }
      if (tier >= 4 && this._catPawEnabled && !reduceMotion) ok = q('color-wave', sL.x + 82, sL.y + 82, sL.x + 82, sL.y + 92, 0.72, 1.06, 300, 1, 'catPaw', false, '#FFFFFF', 64, 64, 40, 0, 'catPaw', -14, 18) || ok;
      return ok;
    }
    if (ev.kind === 'color-wave') {
      const ok = q('color-wave', 0, 150, 0, 150, 1, 1, 420, 3, 'sheen', false, ev.colorHex || '#E5A62E', bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine');
      return q('color-wave', sL.x, sL.y, sL.x, sL.y, 1, 1, 520, count, 'ring', useLite, ev.colorHex || manifest.ringProfile.tintHex, 460, 460, 80) || ok;
    }
    if (ev.kind === 'iron-finale') {
      const stg = ev.stage, cy = sL.y || 150, cx = sL.x || 0, rimCol = manifest.rimProfile.tintHex;
      const emitSteam = (d0: number, step: number): boolean => {
        let hit = false;
        if (!reduceMotion) for (let i = 0; i < Math.max(4, Math.min(9, Math.round(8 * emitScale))); i++) {
          const px = cx + (randFn() - 0.5) * bw * 0.84, py = cy + (randFn() - 0.5) * bh * 0.58;
          hit = q('impact', px, py, px + (randFn() - 0.5) * 56, py + 95 + randFn() * 65, 0.72, 1.48, 720, 2, 'particle', false, i % 2 === 0 ? '#DFC8A6' : '#F2E5CE', 116, 116, d0 + i * step, 0, 'steamPuff', randFn() * 360, (randFn() - 0.5) * 32, 0, 0, 'outQuad') || hit;
        }
        return hit;
      };
      if (stg === 1) { const s = q('iron-finale', cx, cy, cx, cy, 1, 1, 680, 3, 'sheen', false, rimCol, bw, bh, 40, 0, 'white', 0, 0, 0, 0, 'inOutSine'); return (!useLite && !reduceMotion && q('iron-finale', cx, cy, cx, cy, 1, 1, 640, 2, 'rim', false, rimCol, bw + 12, bh + 12, 0, 0, undefined, 0, 0, 0, 0, 'inOutSine')) || s; }
      if (stg === 2) return emitSteam(0, 48) || q('iron-finale', cx, cy, cx, cy, 0.85, 1.05, 520, 2, 'particle', false, '#EFE0C6', bw * 0.72, bh * 0.56, 0, 0, 'softGlow', 0, 0, 0, 0, 'inOutSine');
      if (stg === 3) {
        let ok = q('iron-finale', cx, cy, cx, cy, 1, 1, 420, 3, 'sheen', false, '#FFF7E6', bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine');
        if (!reduceMotion) for (let i = 0; i < 4; i++) ok = q('impact', cx + (i % 2 === 0 ? -1 : 1) * bw * 0.36, cy + (i < 2 ? 1 : -1) * bh * 0.34, cx + (i % 2 === 0 ? -1 : 1) * bw * 0.36, cy + (i < 2 ? 1 : -1) * bh * 0.34 + 14, 0.45, 1.15, 360, 1, 'particle', false, '#FFF8E6', 44, 44, i * 45, 0, 'sparkle', i * 25, 90, 0, 0, 'outCubic') || ok;
        return ok;
      }
      const r0 = !useLite && q('iron-finale', cx, cy, cx, cy, 1.04, 1.0, 760, 3, 'rim', false, '#C87628', bw + 8, bh + 8, 0, 0, undefined, 0, 0, 0, 0, 'outCubic');
      const s1 = q('iron-finale', cx, cy, cx, cy, 1, 1, 680, 4, 'sheen', false, rimCol, bw, bh, 50, 0, 'white', 0, 0, 0, 0, 'inOutSine'), s2 = q('iron-finale', cx, cy, cx, cy, 1, 1, 440, 3, 'sheen', false, '#FFF4DC', bw, bh, 720, 0, 'white', 0, 0, 0, 0, 'inOutSine');
      return emitSteam(100, 52) || s2 || s1 || r0;
    }
    if (ev.kind === 'victory-finale') {
      let ok = !reduceMotion && q('victory-finale', 0, 360, 0, 320, 1, 1.12, 1280, 2, 'particle', false, '#E5A62E', 640, 460, 0, 0, 'softGlow', 0, 0, 0, 0, 'inOutSine');
      if (!useLite) ok = q('victory-finale', 0, 150, 0, 150, 1.03, 1.0, 1240, 4, 'rim', false, '#D99438', bw + 20, bh + 20, 40, 0, undefined, 0, 0, 0, 0, 'inOutSine') || ok;
      ok = q('victory-finale', 0, 150, 0, 150, 1, 1, 640, 4, 'sheen', false, '#E5A62E', bw + 16, bh + 16, 90, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok; ok = q('victory-finale', 0, 150, 0, 150, 1, 1, 520, 3, 'sheen', false, '#FFF8E4', bw + 16, bh + 16, 420, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
      if (!reduceMotion) for (let i = 0; i < Math.max(6, Math.min(14, Math.round(14 * emitScale))); i++) { const left = i % 2 === 0, sx = left ? -320 : 320, sy = -40 + randFn() * 200, isRib = i % 3 !== 0; ok = q('impact', sx, sy, sx + (left ? 1 : -1) * (150 + randFn() * 230), sy + 210 + randFn() * 170, 0.78, 1.12, 1080 + Math.round(randFn() * 340), 2, 'particle', false, isRib ? '#F0B642' : '#D98E34', isRib ? 58 : 40, isRib ? 58 : 40, 140 + i * 28, left ? 85 : -85, isRib ? 'foilRibbon' : 'primarySprite', randFn() * 360, (randFn() - 0.5) * 210, 3.2 + randFn() * 2.4, 240) || ok; }
      if (this._catPawEnabled && !reduceMotion) ok = q('victory-finale', 210, -52, 210, -40, 0.7, 1.08, 460, 1, 'catPaw', false, '#FFFFFF', 74, 74, 240, 0, 'catPaw', -12, 14) || ok;
      return ok;
    }
    return q(ev.kind, sL.x, sL.y, sL.x, sL.y, 0.7, 1.15, 240, count, 'particle', useLite, ev.colorHex || manifest.ringProfile.tintHex, 56, 56, 0, 0, 'softGlow');
  }
  spawnParticleBurst(ev: VfxEmitEvent, designW: number, designH: number, emitScale: number, shortBurst: boolean, loader: VfxThemeLoader): boolean {
    if (ev.kind === 'iron-finale' && (ev.stage === 1 || ev.stage === 3)) return false;
    const k = presetKeyForEvent(ev.kind);
    return k ? this.spawnParticlePreset(k, ev.x, ev.y, ev.colorHex, emitScale, designW, designH, shortBurst, loader) : false;
  }
  spawnParticlePreset(presetKey: VfxParticlePresetKey, x: number, y: number, colorHex: string, emitScale: number, designW: number, designH: number, shortBurst: boolean, loader: VfxThemeLoader): boolean {
    if (emitScale <= 0) return false;
    const slot = this._acquirePs(presetKey); if (!slot) return false;
    const assets = loader.ensureAssets(), spec = assets.manifest.presets[presetKey];
    const count = Math.max(2, Math.ceil(spec.maxParticlesT3 * emitScale * (shortBurst ? 0.45 : 1)));
    const local = mapDesignToVfxLocal(x, y, designW, designH, this._tmpStart);
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.count);
    const ps = slot.ps, pa = assets.presets[presetKey];
    if (pa && presetKey !== 'victory-finale') { ps.custom = false; ps.file = pa; }
    else { ps.custom = true; this._configureProceduralPs(ps, presetKey, assets.manifest.finaleTemplate, count, shortBurst, colorHex || assets.manifest.ringProfile.tintHex); }
    ps.spriteFrame = loader.frameForSlot(assets.manifest.atlas8Path ? presetSlotFor8Atlas(presetKey, assets.manifest.themeId) : spec.quadrant);
    if (assets.matParticle && ps.customMaterial !== assets.matParticle) ps.customMaterial = assets.matParticle;
    ps.totalParticles = count; ps.emissionRate = Math.max(4, count * 2.2);
    const isRain = presetKey === 'victory-finale' && (assets.manifest.finaleTemplate === 'ambient-rain' || assets.manifest.themeId === 'classic');
    slot.node.setPosition(isRain ? 0 : local.x, isRain ? designH * 0.34 : local.y, 0);
    slot.node.active = true; ps.resetSystem(); slot.active = true; slot.elapsedMs = 0;
    slot.durationMs = presetKey === 'victory-finale' ? (shortBurst ? 720 : 1350) : 650; slot.count = count; this._activeParticles += count; return true;
  }
  tick(dtMs: number, loader: VfxThemeLoader): void {
    this._tickQuadArray(this._impactPool, dtMs); this._tickQuadArray(this._flightPool, dtMs); this._tickQuadArray(this._overlayPool, dtMs);
    for (let i = 0; i < this._ribbonPool.length; i++) {
      const s = this._ribbonPool[i]; if (!s || !s.active) continue;
      if (s.delayMs > 0) { s.delayMs -= dtMs; if (s.delayMs > 0) continue; s.node.active = true; }
      s.elapsedMs += dtMs; const p = s.elapsedMs / s.durationMs;
      if (p >= 1) { s.active = false; s.node.active = false; continue; }
      const env = Math.sin(Math.PI * p), c = s.sprite.color; s.node.setScale(1, 0.45 + 0.55 * env, 1);
      this._tmpColor.set(c.r, c.g, c.b, Math.max(1, Math.min(255, Math.round(env * s.peakAlpha)))); s.sprite.color = this._tmpColor;
    }
    this._tickPsArray(this._burstPsPool, dtMs); this._tickPsArray(this._trailPsPool, dtMs); this._tickPsArray(this._finalePsPool, dtMs);
    const hasRim = this._hasActiveMat('rim'), hasFrost = this._hasActiveMat('rimFrost');
    if (hasRim || hasFrost) {
      const rp = loader.ensureAssets().manifest.rimProfile; this._rimElapsedSec += dtMs * 0.001;
      if (hasRim) { const m = loader.selectMaterial('rim', false); if (m) { this._flowVec.set(this._rimElapsedSec, rp.bandWidth, rp.flowSpeed, 0.92); m.setProperty('flowParams', this._flowVec); } }
      if (hasFrost) { const m = loader.selectMaterial('rimFrost', false); if (m) { this._flowVec.set(this._rimElapsedSec, rp.bandWidth, rp.flowSpeed * 0.85, 0.94); m.setProperty('flowParams', this._flowVec); } }
    }
  }
  getRibbonInUse(): number { let n = 0; for (let i = 0; i < this._ribbonPool.length; i++) if (this._ribbonPool[i]?.active) n++; return n; }
  getRingInUse(): number {
    let n = 0; const pools = [this._impactPool, this._overlayPool];
    for (let p = 0; p < pools.length; p++) for (let i = 0; i < pools[p].length; i++) { const s = pools[p][i]; if (s?.active && (s.matKind === 'ring' || s.matKind === 'ringFrost')) n++; }
    return n;
  }
  countInUse(): number {
    let n = this.getRibbonInUse();
    const qs = [this._impactPool, this._flightPool, this._overlayPool], ps = [this._burstPsPool, this._trailPsPool, this._finalePsPool];
    for (let p = 0; p < qs.length; p++) for (let i = 0; i < qs[p].length; i++) if (qs[p][i]?.active) n++;
    for (let p = 0; p < ps.length; p++) for (let i = 0; i < ps[p].length; i++) if (ps[p][i]?.active) n++;
    return n;
  }
  private _createQuadPool(parent: Node, target: QuadSlot[], count: number, prefix: string, isFlight: boolean, isOverlay: boolean, defaultFrame: SpriteFrame): void {
    for (let i = 0; i < count; i++) {
      const node = new Node(`${prefix}_${i}`); node.layer = parent.layer; node.active = false;
      const ui = node.addComponent(UITransform); ui.setContentSize(64, 64);
      const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.spriteFrame = defaultFrame; parent.addChild(node);
      target.push({ node, sprite, ui, active: false, elapsedMs: 0, durationMs: 320, delayMs: 0, startX: 0, startY: 0, endX: 0, endY: 0, curveLiftPx: 0, baseScale: 1, endScale: 1, rotStartDeg: 0, rotSpeedDeg: 0, flipFreq: 0, gravityY: 0, easing: 'outCubic', particleCount: 0, isFlight, isOverlay, useLiteShader: false, matKind: 'ring' });
    }
  }
  private _createPsPool(parent: Node, target: ParticleSlot[], count: number, prefix: string): void {
    for (let i = 0; i < count; i++) {
      const node = new Node(`${prefix}_${i}`); node.layer = parent.layer; node.active = false;
      const ps = node.addComponent(ParticleSystem2D); ps.playOnLoad = false; ps.autoRemoveOnFinish = false; ps.custom = true; ps.positionType = ParticleSystem2D.PositionType.FREE;
      parent.addChild(node); target.push({ node, ps, active: false, elapsedMs: 0, durationMs: 600, count: 0 });
    }
  }
  private _activateQuad(slot: QuadSlot, sx: number, sy: number, ex: number, ey: number, baseScale: number, endScale: number, durationMs: number, count: number, matKind: VfxSlotMatKind, useLite: boolean, colorHex: string, loader: VfxThemeLoader, widthPx = 0, heightPx = 0, delayMs = 0, curveLiftPx = 0, slotKey?: VfxSpriteSlotKey, rotStartDeg = 0, rotSpeedDeg = 0, flipFreq = 0, gravityY = 0, easing: PowerupEasingKind = 'outCubic'): boolean {
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);
    const fixedRing = matKind === 'ring' || matKind === 'ringFrost';
    slot.active = true; slot.elapsedMs = 0; slot.durationMs = durationMs; slot.delayMs = delayMs > 0 ? delayMs : 0;
    slot.startX = sx; slot.startY = sy; slot.endX = ex; slot.endY = ey; slot.curveLiftPx = curveLiftPx; slot.baseScale = fixedRing ? 1 : baseScale; slot.endScale = fixedRing ? 1 : endScale;
    slot.rotStartDeg = rotStartDeg; slot.rotSpeedDeg = rotSpeedDeg; slot.flipFreq = flipFreq; slot.gravityY = gravityY; slot.easing = easing; slot.particleCount = count; slot.useLiteShader = useLite; slot.matKind = matKind;
    slot.ui.setContentSize(widthPx > 0 ? widthPx : 64, heightPx > 0 ? heightPx : 64);
    const sf = slotKey ? loader.frameForSlot(slotKey) : loader.frameForMatKind(matKind), mat = loader.selectMaterial(matKind, useLite);
    if (slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
    if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
    this._activeParticles += count; slot.sprite.color = parseHexColor(colorHex, this._tmpColor); slot.node.setPosition(sx, sy, 0); slot.node.angle = rotStartDeg; slot.node.setScale(slot.baseScale, slot.baseScale, 1); slot.node.active = slot.delayMs <= 0; return true;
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
      slot.elapsedMs += dtMs; const p = slot.elapsedMs / slot.durationMs;
      if (p >= 1) { slot.active = false; slot.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount); slot.particleCount = 0; continue; }
      const ease = evalEasing(slot.easing, p), dx = slot.endX - slot.startX, dy = slot.endY - slot.startY; let px = slot.startX + dx * ease, py = slot.startY + dy * ease;
      if (slot.curveLiftPx !== 0) { const len = Math.hypot(dx, dy) || 1, u = 1 - ease, cx = (slot.startX + slot.endX) * 0.5 + (-dy / len) * slot.curveLiftPx, cy = (slot.startY + slot.endY) * 0.5 + (dx / len) * slot.curveLiftPx; px = u * u * slot.startX + 2 * u * ease * cx + ease * ease * slot.endX; py = u * u * slot.startY + 2 * u * ease * cy + ease * ease * slot.endY; }
      if (slot.gravityY !== 0) py -= slot.gravityY * p * p;
      slot.node.setPosition(px, py, 0); if (slot.rotSpeedDeg !== 0) slot.node.angle = slot.rotStartDeg + slot.rotSpeedDeg * (slot.elapsedMs * 0.001);
      const sc = slot.baseScale + (slot.endScale - slot.baseScale) * ease, c = slot.sprite.color, lin = slot.matKind === 'ring' || slot.matKind === 'ringFrost' || slot.matKind === 'sheen';
      slot.node.setScale(sc, slot.flipFreq > 0 ? sc * Math.max(0.2, Math.abs(Math.cos(p * slot.flipFreq * Math.PI))) : sc, 1);
      this._tmpColor.set(c.r, c.g, c.b, Math.max(1, Math.min(255, Math.round((lin ? (1 - p) : Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5) * (1 - p * p)) * 255)))); slot.sprite.color = this._tmpColor;
    }
  }
  private _tickPsArray(pool: ParticleSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) { const s = pool[i]; if (!s || !s.active) continue; s.elapsedMs += dtMs; if (s.elapsedMs >= s.durationMs) { s.ps.stopSystem(); s.active = false; s.node.active = false; this._activeParticles = Math.max(0, this._activeParticles - s.count); s.count = 0; } }
  }
  private _hasActiveMat(kind: VfxSlotMatKind): boolean {
    for (let i = 0; i < this._impactPool.length; i++) if (this._impactPool[i]?.active && this._impactPool[i].matKind === kind) return true;
    for (let i = 0; i < this._overlayPool.length; i++) if (this._overlayPool[i]?.active && this._overlayPool[i].matKind === kind) return true;
    return false;
  }
  private _acquireQuad(kind: VfxEmitEvent['kind']): QuadSlot | null {
    if (kind === 'flight-start' || kind === 'flight-end') { const s = this._flightPool[this._flightCur]; this._flightCur = (this._flightCur + 1) % this._flightPool.length; return s ?? null; }
    if (kind === 'color-wave' || kind === 'iron-finale' || kind === 'victory-finale') { const s = this._overlayPool[this._overlayCur]; this._overlayCur = (this._overlayCur + 1) % this._overlayPool.length; return s ?? null; }
    const s = this._impactPool[this._impactCur]; this._impactCur = (this._impactCur + 1) % this._impactPool.length; return s ?? null;
  }
  private _acquirePs(key: VfxParticlePresetKey): ParticleSlot | null {
    if (key === 'flight-trail') { const s = this._trailPsPool[this._trailCur]; this._trailCur = (this._trailCur + 1) % this._trailPsPool.length; return s ?? null; }
    if (key === 'victory-finale') { const s = this._finalePsPool[this._finaleCur]; this._finaleCur = (this._finaleCur + 1) % this._finalePsPool.length; return s ?? null; }
    const s = this._burstPsPool[this._burstCur]; this._burstCur = (this._burstCur + 1) % this._burstPsPool.length; return s ?? null;
  }
}
