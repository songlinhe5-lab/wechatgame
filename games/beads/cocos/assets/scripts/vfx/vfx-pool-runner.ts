/**
 * 《千面拼豆》GPU 光效双池驱动器（Sprite Quad 池 + ParticleSystem2D 粒子池，Cocos 3.8.8 壳层）。
 * - 多环扩散采用顶点色 alpha 编码单槽进度（1 - progress），热路径零 uniform 覆写，保 1 DrawCall；
 * - 内置 3 套固定高潮编排模板（burst-confetti / ambient-rain / radial-bloom），由 theme-manifest.json 驱动；
 * - 零伪随机全局调用、零热路径对象分配、相对导入无后缀。
 */

import { Color, Node, ParticleSystem2D, Sprite, SpriteFrame, UITransform, Vec2, Vec4 } from 'cc';

import { VFX_GOVERNOR_TUNING, type VfxEmitEvent } from '../game/config/vfx-events';
import {
  VFX_PARTICLE_POOL_CAPS, type VfxFinaleTemplate, type VfxParticlePresetKey,
} from '../game/config/vfx-theme-manifest';
import type { PowerupGpuSpawnSpec } from './powerup-gpu-fx';
import type { VfxSlotMatKind, VfxThemeLoader } from './vfx-theme-loader';

interface QuadSlot {
  node: Node; sprite: Sprite; ui: UITransform; active: boolean;
  elapsedMs: number; durationMs: number; startX: number; startY: number;
  endX: number; endY: number; baseScale: number; endScale: number;
  particleCount: number; isFlight: boolean; isOverlay: boolean;
  useLiteShader: boolean; matKind: VfxSlotMatKind;
}

interface ParticleSlot {
  node: Node; ps: ParticleSystem2D; active: boolean;
  elapsedMs: number; durationMs: number; count: number;
}

export function mapDesignToVfxLocal(
  x: number, y: number, designW = 750, designH = 1334, out?: { x: number; y: number },
): { x: number; y: number } {
  const lx = x - designW * 0.5, ly = designH * 0.5 - y;
  return out ? ((out.x = lx), (out.y = ly), out) : { x: lx, y: ly };
}

function parseHexColor(hex: string, out: Color): Color {
  const clean = hex && hex.charAt(0) === '#' ? hex.slice(1) : hex;
  if (clean && clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16), g = parseInt(clean.slice(2, 4), 16), b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) { out.set(r, g, b, 255); return out; }
  }
  out.set(255, 224, 150, 255);
  return out;
}

export function presetKeyForEvent(kind: VfxEmitEvent['kind']): VfxParticlePresetKey | null {
  if (kind === 'impact') return 'impact';
  if (kind === 'flight-start') return 'flight-trail';
  if (kind === 'combo') return 'combo-burst';
  if (kind === 'color-wave') return 'color-wave';
  if (kind === 'iron-finale') return 'iron-steam';
  return kind === 'victory-finale' ? 'victory-finale' : null;
}

export class VfxPoolRunner {
  private readonly _impactPool: QuadSlot[] = [];
  private readonly _flightPool: QuadSlot[] = [];
  private readonly _overlayPool: QuadSlot[] = [];
  private readonly _burstPsPool: ParticleSlot[] = [];
  private readonly _trailPsPool: ParticleSlot[] = [];
  private readonly _finalePsPool: ParticleSlot[] = [];
  private _impactCur = 0; private _flightCur = 0; private _overlayCur = 0;
  private _burstCur = 0; private _trailCur = 0; private _finaleCur = 0;
  private _activeParticles = 0; private _rimElapsedSec = 0;
  private readonly _tmpColor = new Color(255, 255, 255, 255);
  private readonly _tmpEndColor = new Color(255, 255, 255, 0);
  private readonly _tmpStart = { x: 0, y: 0 }; private readonly _tmpEnd = { x: 0, y: 0 };
  private readonly _tmpGravity = new Vec2(0, -180); private readonly _tmpPosVar = new Vec2(12, 12);
  private readonly _flowVec = new Vec4(0, 0.06, 0.28, 0.9);

  get activeParticles(): number { return this._activeParticles; }
  get totalCapacity(): number {
    return VFX_GOVERNOR_TUNING.poolCapImpact + VFX_GOVERNOR_TUNING.poolCapFlight
      + VFX_GOVERNOR_TUNING.poolCapOverlay + VFX_PARTICLE_POOL_CAPS.burst
      + VFX_PARTICLE_POOL_CAPS.trail + VFX_PARTICLE_POOL_CAPS.finale;
  }

  ensurePools(boardLayer: Node, overlayLayer: Node, loader: VfxThemeLoader): void {
    if (this._impactPool.length > 0) return;
    const dot = loader.ensureAssets().quadrants.softGlow;
    this._createQuadPool(boardLayer, this._impactPool, VFX_GOVERNOR_TUNING.poolCapImpact, 'VfxImpact', false, false, dot);
    this._createQuadPool(boardLayer, this._flightPool, VFX_GOVERNOR_TUNING.poolCapFlight, 'VfxFlight', true, false, dot);
    this._createQuadPool(overlayLayer, this._overlayPool, VFX_GOVERNOR_TUNING.poolCapOverlay, 'VfxOverlay', false, true, dot);
    this._createPsPool(boardLayer, this._burstPsPool, VFX_PARTICLE_POOL_CAPS.burst, 'VfxPsBurst');
    this._createPsPool(boardLayer, this._trailPsPool, VFX_PARTICLE_POOL_CAPS.trail, 'VfxPsTrail');
    this._createPsPool(overlayLayer, this._finalePsPool, VFX_PARTICLE_POOL_CAPS.finale, 'VfxPsFinale');
  }

  spawnPowerupSlot(spec: PowerupGpuSpawnSpec, designW: number, designH: number, loader: VfxThemeLoader): boolean {
    const kind = spec.kind === 'flight' ? 'flight-start' : spec.kind === 'overlay' ? 'color-wave' : 'impact';
    const slot = this._acquireQuad(kind); if (!slot) return false;
    const sL = mapDesignToVfxLocal(spec.x, spec.y, designW, designH, this._tmpStart);
    const eL = mapDesignToVfxLocal(spec.toX, spec.toY, designW, designH, this._tmpEnd);
    return this._activateQuad(
      slot, sL.x, sL.y, eL.x, eL.y, spec.baseScale, spec.endScale,
      spec.durationMs > 0 ? spec.durationMs : 480, Math.max(0, spec.particles),
      spec.matKind, spec.useLiteShader, spec.colorHex, loader,
    );
  }

  spawnEventQuad(
    ev: VfxEmitEvent, designW: number, designH: number, requested: number,
    emitScale: number, useLite: boolean, rand01: number, loader: VfxThemeLoader,
  ): boolean {
    const slot = this._acquireQuad(ev.kind); if (!slot) return false;
    const sL = mapDesignToVfxLocal(ev.x, ev.y, designW, designH, this._tmpStart);
    const eL = mapDesignToVfxLocal(ev.toX, ev.toY, designW, designH, this._tmpEnd);
    const dur = ev.durationMs > 0 ? ev.durationMs : (ev.kind === 'victory-finale' ? 900 : ev.kind === 'iron-finale' || ev.kind === 'color-wave' ? 600 : ev.kind === 'flight-start' ? 260 : 360);
    const matKind: VfxSlotMatKind = ev.kind === 'impact' || ev.kind === 'color-wave'
      ? 'ring' : ev.kind === 'powerup-sweep' || ev.kind === 'iron-finale' ? 'rim' : 'particle';
    const count = emitScale <= 0 ? 0 : Math.max(1, Math.ceil(requested * emitScale));
    return this._activateQuad(
      slot, sL.x, sL.y, slot.isFlight ? eL.x : sL.x, slot.isFlight ? eL.y : sL.y,
      slot.isOverlay ? 1.5 : 0.7, slot.isOverlay ? 9.0 : 2.2 + rand01 * 0.6,
      dur, count, matKind, useLite, ev.colorHex || loader.ensureAssets().manifest.ringProfile.tintHex, loader,
    );
  }

  spawnParticleBurst(
    ev: VfxEmitEvent, designW: number, designH: number,
    emitScale: number, shortBurst: boolean, loader: VfxThemeLoader,
  ): boolean {
    if (emitScale <= 0) return false;
    const presetKey = presetKeyForEvent(ev.kind); if (!presetKey) return false;
    const slot = this._acquirePs(presetKey); if (!slot) return false;
    const assets = loader.ensureAssets(), spec = assets.manifest.presets[presetKey];
    const count = Math.max(2, Math.ceil(spec.maxParticlesT3 * emitScale * (shortBurst ? 0.45 : 1)));
    const local = mapDesignToVfxLocal(ev.x, ev.y, designW, designH, this._tmpStart);
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.count);

    const ps = slot.ps, pa = assets.presets[presetKey];
    if (pa) { ps.custom = false; ps.file = pa; }
    else { ps.custom = true; this._configureProceduralPs(ps, presetKey, assets.manifest.finaleTemplate, count, shortBurst, ev.colorHex || assets.manifest.ringProfile.tintHex); }
    ps.spriteFrame = assets.quadrants[spec.quadrant];
    if (assets.matParticle && ps.customMaterial !== assets.matParticle) ps.customMaterial = assets.matParticle;
    ps.totalParticles = count; ps.emissionRate = Math.max(4, count * 2.5);

    const isRain = presetKey === 'victory-finale' && assets.manifest.finaleTemplate === 'ambient-rain';
    slot.node.setPosition(isRain ? 0 : local.x, isRain ? designH * 0.46 : local.y, 0);
    slot.node.active = true; ps.resetSystem();
    slot.active = true; slot.elapsedMs = 0;
    slot.durationMs = presetKey === 'victory-finale' ? (shortBurst ? 700 : 1400) : 650;
    slot.count = count; this._activeParticles += count;
    return true;
  }

  tick(dtMs: number, loader: VfxThemeLoader): void {
    this._tickQuadArray(this._impactPool, dtMs);
    this._tickQuadArray(this._flightPool, dtMs);
    this._tickQuadArray(this._overlayPool, dtMs);
    this._tickPsArray(this._burstPsPool, dtMs);
    this._tickPsArray(this._trailPsPool, dtMs);
    this._tickPsArray(this._finalePsPool, dtMs);
    const rimMat = loader.selectMaterial('rim', false);
    if (rimMat && this._hasActiveRim()) {
      const rp = loader.ensureAssets().manifest.rimProfile;
      this._rimElapsedSec += dtMs * 0.001;
      this._flowVec.set(this._rimElapsedSec, rp.bandWidth, rp.flowSpeed, 0.9);
      rimMat.setProperty('flowParams', this._flowVec);
    }
  }

  countInUse(): number {
    let n = 0;
    const qPools = [this._impactPool, this._flightPool, this._overlayPool];
    for (let p = 0; p < qPools.length; p++) for (let i = 0; i < qPools[p].length; i++) if (qPools[p][i]?.active) n++;
    const psPools = [this._burstPsPool, this._trailPsPool, this._finalePsPool];
    for (let p = 0; p < psPools.length; p++) for (let i = 0; i < psPools[p].length; i++) if (psPools[p][i]?.active) n++;
    return n;
  }

  private _createQuadPool(
    parent: Node, target: QuadSlot[], count: number, prefix: string,
    isFlight: boolean, isOverlay: boolean, defaultFrame: SpriteFrame,
  ): void {
    for (let i = 0; i < count; i++) {
      const node = new Node(`${prefix}_${i}`); node.layer = parent.layer; node.active = false;
      const ui = node.addComponent(UITransform); ui.setContentSize(64, 64);
      const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.spriteFrame = defaultFrame;
      parent.addChild(node);
      target.push({
        node, sprite, ui, active: false, elapsedMs: 0, durationMs: 320, startX: 0, startY: 0,
        endX: 0, endY: 0, baseScale: 1, endScale: 2, particleCount: 0, isFlight, isOverlay, useLiteShader: false, matKind: 'ring',
      });
    }
  }

  private _createPsPool(parent: Node, target: ParticleSlot[], count: number, prefix: string): void {
    for (let i = 0; i < count; i++) {
      const node = new Node(`${prefix}_${i}`); node.layer = parent.layer; node.active = false;
      const ps = node.addComponent(ParticleSystem2D);
      ps.playOnLoad = false; ps.autoRemoveOnFinish = false; ps.custom = true;
      ps.positionType = ParticleSystem2D.PositionType.FREE;
      parent.addChild(node);
      target.push({ node, ps, active: false, elapsedMs: 0, durationMs: 600, count: 0 });
    }
  }

  private _activateQuad(
    slot: QuadSlot, sx: number, sy: number, ex: number, ey: number,
    baseScale: number, endScale: number, durationMs: number, count: number,
    matKind: VfxSlotMatKind, useLite: boolean, colorHex: string, loader: VfxThemeLoader,
  ): boolean {
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);
    slot.active = true; slot.elapsedMs = 0; slot.durationMs = durationMs;
    slot.startX = sx; slot.startY = sy; slot.endX = ex; slot.endY = ey;
    slot.baseScale = baseScale; slot.endScale = endScale;
    slot.particleCount = count; slot.useLiteShader = useLite; slot.matKind = matKind;
    const sf = loader.frameForMatKind(matKind);
    if (slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
    const mat = loader.selectMaterial(matKind, useLite);
    if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
    this._activeParticles += count;
    slot.sprite.color = parseHexColor(colorHex, this._tmpColor);
    slot.node.setPosition(sx, sy, 0); slot.node.setScale(baseScale, baseScale, 1); slot.node.active = true;
    return true;
  }

  private _configureProceduralPs(
    ps: ParticleSystem2D, presetKey: VfxParticlePresetKey, template: VfxFinaleTemplate,
    count: number, shortBurst: boolean, colorHex: string,
  ): void {
    const startCol = parseHexColor(colorHex, this._tmpColor);
    this._tmpEndColor.set(startCol.r, startCol.g, startCol.b, 0);
    ps.startColor = startCol; ps.endColor = this._tmpEndColor;
    ps.duration = presetKey === 'victory-finale' ? (shortBurst ? 0.35 : 0.9) : 0.18;
    ps.life = presetKey === 'victory-finale' ? 1.05 : 0.42; ps.lifeVar = 0.15;
    ps.startSize = presetKey === 'flight-trail' ? 14 : 22; ps.endSize = 6; ps.totalParticles = count;
    if (presetKey === 'victory-finale' && template === 'ambient-rain') {
      this._tmpGravity.set(-42, -75); this._tmpPosVar.set(340, 24);
      ps.angle = 250; ps.angleVar = 28; ps.speed = 95; ps.speedVar = 40;
      ps.startSpin = 0; ps.startSpinVar = 180; ps.endSpin = 160; ps.endSpinVar = 120;
    } else if (presetKey === 'victory-finale' && template === 'radial-bloom') {
      this._tmpGravity.set(0, -15); this._tmpPosVar.set(20, 20);
      ps.angle = 90; ps.angleVar = 180; ps.speed = 180; ps.speedVar = 60;
    } else {
      this._tmpGravity.set(0, -210); this._tmpPosVar.set(16, 16);
      ps.angle = 90; ps.angleVar = presetKey === 'victory-finale' ? 55 : 180;
      ps.speed = presetKey === 'victory-finale' ? 280 : 140; ps.speedVar = 50;
    }
    ps.gravity = this._tmpGravity; ps.posVar = this._tmpPosVar;
  }

  private _tickQuadArray(pool: QuadSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i]; if (!slot || !slot.active) continue;
      slot.elapsedMs += dtMs;
      const p = slot.elapsedMs / slot.durationMs;
      if (p >= 1) {
        slot.active = false; slot.node.active = false;
        this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);
        slot.particleCount = 0; continue;
      }
      const ease = 1 - (1 - p) * (1 - p);
      slot.node.setPosition(slot.startX + (slot.endX - slot.startX) * ease, slot.startY + (slot.endY - slot.startY) * ease, 0);
      const sc = slot.baseScale + (slot.endScale - slot.baseScale) * ease;
      slot.node.setScale(sc, sc, 1);
      // 顶点色 alpha 编码单环 progress（1 - p），零每帧 uniform 覆写
      const c = slot.sprite.color;
      this._tmpColor.set(c.r, c.g, c.b, Math.max(1, Math.min(255, Math.round((1 - p) * 255))));
      slot.sprite.color = this._tmpColor;
    }
  }

  private _tickPsArray(pool: ParticleSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i]; if (!slot || !slot.active) continue;
      slot.elapsedMs += dtMs;
      if (slot.elapsedMs >= slot.durationMs) {
        slot.ps.stopSystem(); slot.active = false; slot.node.active = false;
        this._activeParticles = Math.max(0, this._activeParticles - slot.count); slot.count = 0;
      }
    }
  }

  private _hasActiveRim(): boolean {
    for (let i = 0; i < this._impactPool.length; i++) if (this._impactPool[i]?.active && this._impactPool[i].matKind === 'rim') return true;
    for (let i = 0; i < this._overlayPool.length; i++) if (this._overlayPool[i]?.active && this._overlayPool[i].matKind === 'rim') return true;
    return false;
  }

  private _acquireQuad(kind: VfxEmitEvent['kind']): QuadSlot | null {
    if (kind === 'flight-start' || kind === 'flight-end') {
      const slot = this._flightPool[this._flightCur]; this._flightCur = (this._flightCur + 1) % this._flightPool.length; return slot ?? null;
    }
    if (kind === 'color-wave' || kind === 'iron-finale' || kind === 'victory-finale') {
      const slot = this._overlayPool[this._overlayCur]; this._overlayCur = (this._overlayCur + 1) % this._overlayPool.length; return slot ?? null;
    }
    const slot = this._impactPool[this._impactCur]; this._impactCur = (this._impactCur + 1) % this._impactPool.length; return slot ?? null;
  }

  private _acquirePs(key: VfxParticlePresetKey): ParticleSlot | null {
    if (key === 'flight-trail') {
      const s = this._trailPsPool[this._trailCur]; this._trailCur = (this._trailCur + 1) % this._trailPsPool.length; return s ?? null;
    }
    if (key === 'victory-finale') {
      const s = this._finalePsPool[this._finaleCur]; this._finaleCur = (this._finaleCur + 1) % this._finalePsPool.length; return s ?? null;
    }
    const s = this._burstPsPool[this._burstCur]; this._burstCur = (this._burstCur + 1) % this._burstPsPool.length; return s ?? null;
  }
}
