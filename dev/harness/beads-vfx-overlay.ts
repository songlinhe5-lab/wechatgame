/**
 * 《千面拼豆》浏览器 Harness 光效覆盖层（与 Cocos `BeadsVfxDirector` + `VfxThemeLoader` + `VfxPoolRunner` + `powerup-gpu-fx` 同源同步实现）。
 * - 复用同一套纯 TS 契约：`vfx-events`、`vfx-theme-manifest`、`vfx-quality-governor`、`powerup-vfx-coords`、`vfx-event-coords`；
 * - 只读加载 `/vfx-assets/vfx-classic/` 与 `/vfx-assets/vfx-sakura/` 的 `theme-manifest.json`、512×256 8 格合图与 `cat_paw_64.png`；
 * - 同步 P0/P1/P2 全部能力：防竞态加载、同主题幂等短路、空闲优先多池、400ms Overdraw 互斥窗、降档 streak 持久化、四道具三拍与全部 8 类事件。
 */

import type { Viewport } from '@wxgame/framework';
import {
  blendFlightColorHex,
  normalizeVfxBeadColorHex,
  resolvePowerupGpuPalette,
  VFX_GOVERNOR_TUNING,
  VFX_TIER_BUDGETS,
  type VfxEmitEvent,
  type VfxPowerupKind,
  type VfxQualityTier,
  type VfxThemeId,
} from '../../games/beads/src/config/vfx-events.js';
import {
  getDefaultVfxThemeManifest,
  resolveActiveVfxThemeId,
  resolveImpactBatchPlan,
  resolveImpactMaterialProfile,
  resolveVfxThemePalette,
  validateVfxThemeManifest,
  VFX_ATLAS_8_SLOTS,
  VFX_ATLAS_QUADRANTS,
  VFX_PARTICLE_POOL_CAPS,
  type VfxAtlas8Slot,
  type VfxAtlasRect,
  type VfxParticlePresetKey,
  type VfxThemeManifest,
} from '../../games/beads/src/config/vfx-theme-manifest.js';
import {
  resolveStaticVfxTier,
  VfxQualityGovernor,
  type DeviceCapabilityProbe,
} from '../../games/beads/src/systems/vfx-quality-governor.js';

type EasingKind = 'outQuad' | 'outCubic' | 'outExpo' | 'inOutSine';
type MatKind = 'ring' | 'ringFrost' | 'rim' | 'rimFrost' | 'sheen' | 'particle' | 'catPaw';
type SpriteSlotKey = VfxAtlas8Slot | 'catPaw' | 'white';

export interface HarnessVfxHudStats {
  fps: number;
  p90Ms: number;
  activeParticles: number;
  poolInUse: number;
  poolCapacity: number;
  ribbonInUse: number;
  ringInUse: number;
  tier: VfxQualityTier;
  baseTier: VfxQualityTier;
  themeId: VfxThemeId;
  prewarmMs: number;
  prewarmed: boolean;
  downgradedThisLevel: boolean;
  rimFlowMuted: boolean;
  catPawEnabled: boolean;
  beadStyle: string;
}

interface QuadSlot {
  active: boolean;
  elapsedMs: number;
  durationMs: number;
  delayMs: number;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  curveLiftPx: number;
  baseScale: number;
  endScale: number;
  w: number;
  h: number;
  rotStartDeg: number;
  rotSpeedDeg: number;
  flipFreq: number;
  gravityY: number;
  easing: EasingKind;
  colorHex: string;
  particles: number;
  peakAlpha: number;
  matKind: MatKind;
  slotKey: SpriteSlotKey;
  useLite: boolean;
}

interface RibbonSlot {
  active: boolean;
  elapsedMs: number;
  durationMs: number;
  delayMs: number;
  x: number;
  y: number;
  len: number;
  width: number;
  angleRad: number;
  colorHex: string;
  peakAlpha: number;
}

interface BurstParticle {
  active: boolean;
  elapsedMs: number;
  durationMs: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravityY: number;
  startSize: number;
  endSize: number;
  rotRad: number;
  spinRad: number;
  colorHex: string;
  slotKey: VfxAtlas8Slot;
}

interface LoadedTheme {
  manifest: VfxThemeManifest;
  atlasImg: HTMLImageElement | null;
  atlasIs8: boolean;
  catPawImg: HTMLImageElement | null;
}

const VFX_ASSET_PREFIX = '/vfx-assets/';
const VFX_STREAK_STORAGE_KEY = 'beads_vfx_downgrade_streak_v1';
const RIBBON_POOL_CAP = 24;
const BURST_PARTICLE_CAP = 128;
const VALID_POWERUPS: ReadonlySet<string> = new Set<VfxPowerupKind>([
  'windowRestore', 'randomRestore', 'trayRestore', 'hourglass',
]);

function readDowngradeStreak(): number {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VFX_STREAK_STORAGE_KEY) : null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function saveDowngradeStreak(streak: number): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VFX_STREAK_STORAGE_KEY, String(Math.max(0, Math.floor(streak))));
    }
  } catch {
    /* noop */
  }
}

function evalEasing(kind: EasingKind, p: number): number {
  const inv = 1 - p;
  if (kind === 'outCubic') return 1 - inv * inv * inv;
  if (kind === 'outExpo') return p >= 1 ? 1 : 1 - Math.pow(2, -9 * p);
  if (kind === 'inOutSine') return 0.5 * (1 - Math.cos(Math.PI * p));
  return 1 - inv * inv;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function drawSheenBand(
  ctx: CanvasRenderingContext2D,
  hw: number, hh: number, w: number, h: number,
  x1: number, y1: number,
  centerNorm: number, halfWidthNorm: number,
  color: string, alpha: number,
  composite: GlobalCompositeOperation,
): void {
  if (alpha <= 0.004 || halfWidthNorm <= 0) return;
  const a = centerNorm - halfWidthNorm;
  const b = centerNorm + halfWidthNorm;
  if (b <= 0 || a >= 1) return;
  const c0 = Math.max(0, Math.min(1, a));
  const cm = Math.max(0, Math.min(1, centerNorm));
  const c1 = Math.max(0, Math.min(1, b));
  const grad = ctx.createLinearGradient(-hw, -hh, -hw + x1, -hh + y1);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  if (c0 > 0) grad.addColorStop(c0, 'rgba(255,255,255,0)');
  grad.addColorStop(cm, color);
  if (c1 < 1) grad.addColorStop(c1, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.globalCompositeOperation = composite;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = grad;
  ctx.fillRect(-hw, -hh, w, h);
  ctx.restore();
}

function presetKeyForEvent(kind: VfxEmitEvent['kind']): VfxParticlePresetKey | null {
  if (kind === 'impact') return 'impact';
  if (kind === 'flight-start') return 'flight-trail';
  if (kind === 'combo') return 'combo-burst';
  if (kind === 'color-wave') return 'color-wave';
  if (kind === 'iron-finale') return 'iron-steam';
  if (kind === 'victory-finale') return 'victory-finale';
  return null;
}

function presetSlotFor8Atlas(key: VfxParticlePresetKey, explicit?: VfxAtlas8Slot): VfxAtlas8Slot {
  if (explicit) return explicit;
  if (key === 'iron-steam') return 'steamPuff';
  if (key === 'victory-finale') return 'foilRibbon';
  if (key === 'flight-trail') return 'secondarySprite';
  return key === 'combo-burst' || key === 'color-wave' ? 'sparkle' : 'primarySprite';
}

function map4To8SlotRect(slot: VfxAtlas8Slot): VfxAtlasRect {
  if (slot === 'steamPuff') return VFX_ATLAS_QUADRANTS.secondarySprite;
  if (slot === 'ribbonBrush') return VFX_ATLAS_QUADRANTS.softGlow;
  if (slot === 'frostCrystal') return VFX_ATLAS_QUADRANTS.sparkle;
  if (slot === 'foilRibbon') return VFX_ATLAS_QUADRANTS.primarySprite;
  return VFX_ATLAS_QUADRANTS[slot];
}

function loadImgSafe(url: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function createBrowserProbe(streak: number): DeviceCapabilityProbe {
  const w = typeof window !== 'undefined' ? window : null;
  return {
    benchmarkLevel: 40,
    platform: 'web',
    model: 'harness',
    pixelRatio: Math.min(w?.devicePixelRatio || 1, 2),
    screenWidth: w?.innerWidth || 750,
    screenHeight: w?.innerHeight || 1334,
    webgl2: true,
    maxTextureSize: 4096,
    historicalDowngradeStreak: streak,
  };
}

function makeQuadSlot(): QuadSlot {
  return {
    active: false, elapsedMs: 0, durationMs: 320, delayMs: 0,
    sx: 0, sy: 0, ex: 0, ey: 0, curveLiftPx: 0,
    baseScale: 1, endScale: 1, w: 64, h: 64,
    rotStartDeg: 0, rotSpeedDeg: 0, flipFreq: 0, gravityY: 0,
    easing: 'outCubic', colorHex: '#FFFFFF', particles: 0, peakAlpha: 1,
    matKind: 'particle', slotKey: 'softGlow', useLite: false,
  };
}

export class BeadsHarnessVfxOverlay {
  private readonly _governor: VfxQualityGovernor;
  private readonly _impactPool: QuadSlot[] = [];
  private readonly _flightPool: QuadSlot[] = [];
  private readonly _overlayPool: QuadSlot[] = [];
  private readonly _ribbonPool: RibbonSlot[] = [];
  private readonly _burstPool: BurstParticle[] = [];
  private readonly _tintCache = new Map<string, HTMLCanvasElement>();

  private _impactCur = 0;
  private _flightCur = 0;
  private _overlayCur = 0;
  private _ribbonCur = 0;
  private _burstCur = 0;

  private _themeId: VfxThemeId = 'classic';
  private _loadedThemeId: VfxThemeId | null = null;
  private _loadSeq = 0;
  private _theme: LoadedTheme = {
    manifest: getDefaultVfxThemeManifest('classic'),
    atlasImg: null,
    atlasIs8: false,
    catPawImg: null,
  };

  private _designW = 750;
  private _designH = 1334;
  private _reduceMotion = false;
  private _catPawEnabled = true;
  private _beadStyle = 'facet-4';
  private _prewarmed = false;
  private _prewarmMs = 0;
  private _nowMs = 0;
  private _rimElapsedSec = 0;
  private _fpsSmoothed = 60;
  private _activeParticles = 0;
  private _rngState = 0x9e3779b9;

  constructor(initialTierOverride: VfxQualityTier | null = null) {
    const streak = readDowngradeStreak();
    const initialTier = resolveStaticVfxTier(createBrowserProbe(streak), 'auto', false);
    this._governor = new VfxQualityGovernor(initialTier, false, streak);
    if (initialTierOverride !== null) this._governor.setTierOverride(initialTierOverride);

    const impCap = Math.max(24, VFX_GOVERNOR_TUNING.poolCapImpact * 3);
    const fltCap = Math.max(8, VFX_GOVERNOR_TUNING.poolCapFlight * 2);
    const ovlCap = Math.max(8, VFX_GOVERNOR_TUNING.poolCapOverlay * 8);
    for (let i = 0; i < impCap; i++) this._impactPool.push(makeQuadSlot());
    for (let i = 0; i < fltCap; i++) this._flightPool.push(makeQuadSlot());
    for (let i = 0; i < ovlCap; i++) this._overlayPool.push(makeQuadSlot());
    for (let i = 0; i < RIBBON_POOL_CAP; i++) {
      this._ribbonPool.push({
        active: false, elapsedMs: 0, durationMs: 200, delayMs: 0,
        x: 0, y: 0, len: 40, width: 16, angleRad: 0, colorHex: '#FFFFFF', peakAlpha: 220,
      });
    }
    for (let i = 0; i < BURST_PARTICLE_CAP; i++) {
      this._burstPool.push({
        active: false, elapsedMs: 0, durationMs: 420,
        x: 0, y: 0, vx: 0, vy: 0, gravityY: 180,
        startSize: 20, endSize: 6, rotRad: 0, spinRad: 0,
        colorHex: '#FFFFFF', slotKey: 'primarySprite',
      });
    }
  }

  get isReady(): boolean { return this._prewarmed; }
  get tier(): VfxQualityTier { return this._governor.getMetrics(this._nowMs).tier; }
  get isActive(): boolean { return this._prewarmed && this.tier > 0; }
  get catPawEasterEggEnabled(): boolean { return this._catPawEnabled; }
  get beadStyle(): string { return this._beadStyle; }

  setDesignSize(w: number, h: number): void {
    if (w > 0) this._designW = w;
    if (h > 0) this._designH = h;
  }

  setReduceMotion(enabled: boolean): void {
    this._reduceMotion = enabled;
    this._governor.setReduceMotion(enabled);
  }

  setTierOverride(tier: VfxQualityTier | null): void {
    this._governor.setTierOverride(tier);
  }

  setCatPawEasterEggEnabled(enabled: boolean): void {
    this._catPawEnabled = enabled;
  }

  setBeadStyle(style: string): void {
    if (style) this._beadStyle = style.endsWith('-holeless') ? style.slice(0, -9) : style;
  }

  resetForNewLevel(): void {
    this._governor.resetForNewLevel();
    saveDowngradeStreak(this._governor.getMetrics(this._nowMs).historicalDowngradeStreak);
    this.clearActiveSlots();
  }

  clearActiveSlots(): void {
    for (const s of this._impactPool) { s.active = false; s.particles = 0; }
    for (const s of this._flightPool) { s.active = false; s.particles = 0; }
    for (const s of this._overlayPool) { s.active = false; s.particles = 0; }
    for (const r of this._ribbonPool) { r.active = false; }
    for (const p of this._burstPool) { p.active = false; }
    this._activeParticles = 0;
  }

  async prewarmTheme(themeId: VfxThemeId = this._themeId): Promise<void> {
    const resolved = resolveActiveVfxThemeId(themeId);
    this._themeId = resolved;
    if (this._loadedThemeId === resolved && this._prewarmed) return;
    const seq = ++this._loadSeq;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let manifest = getDefaultVfxThemeManifest(resolved);
    const baseUrl = `${VFX_ASSET_PREFIX}${manifest.bundleName}/`;

    if (typeof fetch === 'function') {
      try {
        const res = await fetch(`${baseUrl}theme-manifest.json`, { cache: 'no-store' });
        if (res.ok) {
          const json: unknown = await res.json();
          const check = validateVfxThemeManifest(json);
          if (check.ok) manifest = check.value;
        }
      } catch {
        /* smoke / offline fallback uses default manifest */
      }
    }
    if (seq !== this._loadSeq) return;

    let atlasImg: HTMLImageElement | null = null;
    let atlasIs8 = false;
    if (manifest.atlas8Path) {
      const img8 = await loadImgSafe(`${baseUrl}${manifest.atlas8Path}.png`);
      if (img8 && img8.naturalWidth >= 512 && img8.naturalHeight >= 256) {
        atlasImg = img8;
        atlasIs8 = true;
      }
    }
    if (!atlasImg) {
      atlasImg = await loadImgSafe(`${baseUrl}${manifest.atlasPath}.png`);
    }
    const catPawImg = manifest.catPawPath ? await loadImgSafe(`${baseUrl}${manifest.catPawPath}.png`) : null;
    if (seq !== this._loadSeq) return;

    this.clearActiveSlots();
    this._tintCache.clear();
    this._theme = { manifest, atlasImg, atlasIs8, catPawImg };
    this._loadedThemeId = resolved;
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._prewarmMs = Math.max(0, t1 - t0);
    this._prewarmed = true;
  }

  switchTheme(themeId: VfxThemeId): Promise<void> {
    return this.prewarmTheme(themeId);
  }

  emit(ev: VfxEmitEvent, beadStyle?: string): boolean {
    if (beadStyle) this.setBeadStyle(beadStyle);
    const requested = this._requestedParticleCount(ev);
    const frameDtMs = this._fpsSmoothed > 0 ? 1000 / this._fpsSmoothed : 16.67;
    const rimMuted = this._governor.isRimFlowMuted(this._nowMs);
    const decision = this._governor.decideEmit(ev.kind, this._nowMs, frameDtMs, this._activeParticles, requested);
    if (!decision.allowed) return false;

    if (ev.kind === 'powerup-sweep' && VALID_POWERUPS.has(ev.powerupKind)) {
      return this._dispatchPowerup(ev, decision, rimMuted);
    }
    const quadOk = this._spawnEventQuad(ev, requested, decision.emitScale, decision.useLiteRingShader, decision.skipSecondaryRing, rimMuted);
    const shortBurst = VFX_TIER_BUDGETS[this.tier].victoryBurstShort;
    const psOk = !(ev.kind === 'impact' || ev.kind === 'flight-end' || (ev.kind === 'iron-finale' && (ev.stage === 1 || ev.stage === 3)))
      && this._spawnParticleBurst(ev, decision.emitScale, shortBurst);
    return quadOk || psOk;
  }

  tick(dtMs: number): void {
    this._nowMs += dtMs;
    if (dtMs > 0) this._fpsSmoothed = this._fpsSmoothed * 0.9 + Math.min(120, 1000 / dtMs) * 0.1;
    this._governor.recordFrameMs(dtMs);
    this._tickQuads(this._impactPool, dtMs);
    this._tickQuads(this._flightPool, dtMs);
    this._tickQuads(this._overlayPool, dtMs);
    for (let i = 0; i < this._ribbonPool.length; i++) {
      const r = this._ribbonPool[i]!;
      if (!r.active) continue;
      if (r.delayMs > 0) { r.delayMs -= dtMs; continue; }
      r.elapsedMs += dtMs;
      if (r.elapsedMs >= r.durationMs) r.active = false;
    }
    for (let i = 0; i < this._burstPool.length; i++) {
      const p = this._burstPool[i]!;
      if (!p.active) continue;
      p.elapsedMs += dtMs;
      if (p.elapsedMs >= p.durationMs) {
        p.active = false;
        this._activeParticles = Math.max(0, this._activeParticles - 1);
      }
    }
    this._rimElapsedSec += dtMs * 0.001;
  }

  render(ctx: CanvasRenderingContext2D, viewport: Viewport, dpr: number): void {
    if (!this._prewarmed || this.countInUse() === 0) return;
    const f = viewport.fit;
    ctx.save();
    ctx.setTransform(f.scale * dpr, 0, 0, f.scale * dpr, f.offsetX * dpr, f.offsetY * dpr);
    ctx.beginPath();
    ctx.rect(0, 0, this._designW, this._designH);
    ctx.clip();

    this._renderQuads(ctx, this._flightPool);
    this._renderRibbons(ctx);
    this._renderQuads(ctx, this._impactPool);
    this._renderBurstParticles(ctx);
    this._renderQuads(ctx, this._overlayPool);
    ctx.restore();
  }

  getHudStats(): HarnessVfxHudStats {
    const m = this._governor.getMetrics(this._nowMs);
    const cap = this._impactPool.length + this._flightPool.length + this._overlayPool.length
      + this._ribbonPool.length + VFX_PARTICLE_POOL_CAPS.burst + VFX_PARTICLE_POOL_CAPS.trail + VFX_PARTICLE_POOL_CAPS.finale;
    return {
      fps: Math.round(this._fpsSmoothed),
      p90Ms: Math.round(m.p90Ms * 10) / 10,
      activeParticles: Math.min(this._activeParticles, VFX_TIER_BUDGETS[m.tier].maxActiveParticles),
      poolInUse: this.countInUse(),
      poolCapacity: cap,
      ribbonInUse: this._countActive(this._ribbonPool),
      ringInUse: this._countRings(),
      tier: m.tier,
      baseTier: m.baseTier,
      themeId: this._themeId,
      prewarmMs: Math.round(this._prewarmMs * 10) / 10,
      prewarmed: this._prewarmed,
      downgradedThisLevel: m.downgradedThisLevel,
      rimFlowMuted: m.rimFlowMuted,
      catPawEnabled: this._catPawEnabled,
      beadStyle: this._beadStyle,
    };
  }

  private _nextRand(): number {
    let x = this._rngState;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this._rngState = x >>> 0;
    return this._rngState / 4294967296;
  }

  private _pickSlot<T extends { active: boolean }>(pool: readonly T[], start: number): number {
    for (let i = 0, len = pool.length; i < len; i++) {
      const idx = (start + i) % len;
      if (!pool[idx]!.active) return idx;
    }
    return start % pool.length;
  }

  private _acquireQuad(kind: 'impact' | 'flight' | 'overlay'): QuadSlot {
    if (kind === 'flight') {
      const i = this._pickSlot(this._flightPool, this._flightCur);
      this._flightCur = (i + 1) % this._flightPool.length;
      return this._flightPool[i]!;
    }
    if (kind === 'overlay') {
      const i = this._pickSlot(this._overlayPool, this._overlayCur);
      this._overlayCur = (i + 1) % this._overlayPool.length;
      return this._overlayPool[i]!;
    }
    const i = this._pickSlot(this._impactPool, this._impactCur);
    this._impactCur = (i + 1) % this._impactPool.length;
    return this._impactPool[i]!;
  }

  private _spawnQuad(
    poolKind: 'impact' | 'flight' | 'overlay',
    sx: number, sy: number, ex: number, ey: number,
    baseScale: number, endScale: number, durationMs: number, particles: number,
    matKind: MatKind, useLite: boolean, colorHex: string,
    w = 64, h = 64, delayMs = 0, curveLiftPx = 0, slotKey: SpriteSlotKey = 'softGlow',
    rotStartDeg = 0, rotSpeedDeg = 0, flipFreq = 0, gravityY = 0, easing: EasingKind = 'outCubic', peakAlpha = 1,
  ): boolean {
    const slot = this._acquireQuad(poolKind);
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.particles);
    const fixedRing = matKind === 'ring' || matKind === 'ringFrost';
    slot.active = true; slot.elapsedMs = 0; slot.durationMs = Math.max(60, durationMs); slot.delayMs = Math.max(0, delayMs);
    slot.sx = sx; slot.sy = sy; slot.ex = ex; slot.ey = ey; slot.curveLiftPx = curveLiftPx;
    slot.baseScale = fixedRing ? 1 : baseScale; slot.endScale = fixedRing ? 1 : endScale;
    slot.w = w > 0 ? w : 64; slot.h = h > 0 ? h : 64;
    slot.rotStartDeg = rotStartDeg; slot.rotSpeedDeg = rotSpeedDeg; slot.flipFreq = flipFreq; slot.gravityY = gravityY;
    slot.easing = easing; slot.colorHex = colorHex; slot.particles = Math.max(0, particles); slot.peakAlpha = peakAlpha;
    slot.matKind = matKind; slot.slotKey = slotKey; slot.useLite = useLite;
    this._activeParticles += slot.particles;
    return true;
  }

  private _spawnRibbonArc(
    sx: number, sy: number, ex: number, ey: number,
    curveLiftPx: number, durationMs: number, colorHex: string,
    segments: number, widthPx: number, delayMs: number,
  ): boolean {
    if (segments <= 0) return false;
    const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy) || 1;
    // Cocos Y-up normal (-dy, dx) → Canvas Y-down normal (dy, -dx) preserves curve direction
    const cx = (sx + ex) * 0.5 + (dy / len) * curveLiftPx;
    const cy = (sy + ey) * 0.5 + (-dx / len) * curveLiftPx;
    const segCount = Math.max(4, Math.min(8, Math.round(segments)));
    const segDur = Math.max(120, Math.round(durationMs * 0.56));
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount, t1 = (i + 1) / segCount, tm = (t0 + t1) * 0.5;
      const u0 = 1 - t0, u1 = 1 - t1, um = 1 - tm;
      const x0 = u0 * u0 * sx + 2 * u0 * t0 * cx + t0 * t0 * ex;
      const y0 = u0 * u0 * sy + 2 * u0 * t0 * cy + t0 * t0 * ey;
      const x1 = u1 * u1 * sx + 2 * u1 * t1 * cx + t1 * t1 * ex;
      const y1 = u1 * u1 * sy + 2 * u1 * t1 * cy + t1 * t1 * ey;
      const xm = um * um * sx + 2 * um * tm * cx + tm * tm * ex;
      const ym = um * um * sy + 2 * um * tm * cy + tm * tm * ey;
      const ri = this._pickSlot(this._ribbonPool, this._ribbonCur);
      this._ribbonCur = (ri + 1) % this._ribbonPool.length;
      const s = this._ribbonPool[ri]!;
      const taper = 0.34 + 0.66 * Math.sin(Math.PI * (0.15 + 0.75 * tm));
      s.active = true; s.elapsedMs = 0; s.durationMs = segDur;
      s.delayMs = Math.max(0, delayMs + Math.round(t0 * durationMs * 0.44));
      s.x = xm; s.y = ym; s.len = Math.max(18, Math.hypot(x1 - x0, y1 - y0) * 1.48);
      s.width = Math.max(6, widthPx * taper);
      s.angleRad = Math.atan2(y1 - y0, x1 - x0);
      s.colorHex = colorHex; s.peakAlpha = Math.round(235 * (0.55 + 0.45 * taper));
    }
    return true;
  }

  private _spawnParticleBurst(ev: VfxEmitEvent, emitScale: number, shortBurst: boolean): boolean {
    const key = presetKeyForEvent(ev.kind);
    return key ? this._spawnParticlePreset(key, ev.x, ev.y, ev.colorHex, emitScale, shortBurst) : false;
  }

  private _spawnParticlePreset(
    presetKey: VfxParticlePresetKey, x: number, y: number, colorHex: string, emitScale: number, shortBurst: boolean,
  ): boolean {
    if (emitScale <= 0) return false;
    const manifest = this._theme.manifest;
    const spec = manifest.presets[presetKey];
    const count = Math.max(2, Math.min(36, Math.ceil(spec.maxParticlesT3 * emitScale * (shortBurst ? 0.45 : 0.95))));
    const slotKey = presetSlotFor8Atlas(presetKey, spec.slot8);
    const col = colorHex && colorHex !== '#FFFFFF' ? colorHex : manifest.ringProfile.tintHex;
    const isRain = presetKey === 'victory-finale' && manifest.finaleTemplate === 'ambient-rain';
    for (let i = 0; i < count; i++) {
      const idx = this._pickSlot(this._burstPool, this._burstCur);
      this._burstCur = (idx + 1) % this._burstPool.length;
      const p = this._burstPool[idx]!;
      if (p.active) this._activeParticles = Math.max(0, this._activeParticles - 1);
      p.active = true; p.elapsedMs = 0; p.colorHex = col; p.slotKey = slotKey;
      if (isRain) {
        p.x = this._designW * (0.08 + this._nextRand() * 0.84);
        p.y = this._designH * (0.1 + this._nextRand() * 0.14);
        p.vx = (this._nextRand() - 0.5) * 42;
        p.vy = 55 + this._nextRand() * 48;
        p.gravityY = 68;
        p.durationMs = shortBurst ? 680 : 1180;
        p.startSize = 24; p.endSize = 12;
      } else if (presetKey === 'victory-finale') {
        const ang = this._nextRand() * Math.PI * 2;
        const spd = 95 + this._nextRand() * 110;
        p.x = x || this._designW * 0.5; p.y = y || this._designH * 0.38;
        p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd - 60;
        p.gravityY = 120;
        p.durationMs = shortBurst ? 650 : 1100;
        p.startSize = 22; p.endSize = 10;
      } else {
        const ang = this._nextRand() * Math.PI * 2;
        const spd = 75 + this._nextRand() * 95;
        p.x = x + (this._nextRand() - 0.5) * 24; p.y = y + (this._nextRand() - 0.5) * 24;
        p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd - 45;
        p.gravityY = 180;
        p.durationMs = 360 + Math.round(this._nextRand() * 180);
        p.startSize = presetKey === 'flight-trail' ? 14 : 20; p.endSize = 6;
      }
      p.rotRad = this._nextRand() * Math.PI * 2;
      p.spinRad = (this._nextRand() - 0.5) * 4.5;
      this._activeParticles += 1;
    }
    return true;
  }

  private _spawnEventQuad(
    ev: VfxEmitEvent, requested: number, emitScale: number, useLite: boolean, skipSecondaryRing: boolean, rimMuted: boolean,
  ): boolean {
    const manifest = this._theme.manifest;
    const pal = resolveVfxThemePalette(manifest);
    const count = emitScale <= 0 ? 0 : Math.max(1, Math.ceil(requested * emitScale));
    const hasRect = ev.rectW > 20 && ev.rectH > 20;
    const bw = hasRect ? ev.rectW : 500, bh = hasRect ? ev.rectH : 500;
    const bx = hasRect ? ev.rectX + bw * 0.5 : this._designW * 0.5;
    const by = hasRect ? ev.rectY + bh * 0.5 : Math.round(this._designH * 0.388);
    const cell = ev.cellSize > 16 ? ev.cellSize : 56;
    const st = this._beadStyle;

    if (ev.kind === 'flight-start') {
      if (this._reduceMotion) return false;
      const rc = st === 'jelly' ? '#FFFDF6' : st === 'celadon-crackle' ? '#9FD8CE' : (ev.colorHex || pal.primaryHex);
      const ok = this._spawnRibbonArc(ev.x, ev.y, ev.toX, ev.toY, -38, 240, rc, useLite ? 4 : 6, 12, 0);
      if (st === 'pearl') this._spawnQuad('flight', ev.x, ev.y, ev.toX, ev.toY, 0.45, 0.9, 230, 1, 'particle', false, pal.flashHex, 34, 34, 0, -38, 'sparkle', 0, 120, 0, 0, 'outQuad');
      return ok;
    }
    if (ev.kind === 'flight-end') return false;
    if (ev.kind === 'impact') {
      const mp = resolveImpactMaterialProfile(st);
      const bp = resolveImpactBatchPlan(ev.beadCount, ev.stage !== 0 || ev.beadCount <= 1, skipSecondaryRing);
      const bc = normalizeVfxBeadColorHex(ev.colorHex, pal.accentHex);
      const rc = mp.useFrostRing ? '#6CC6B5' : blendFlightColorHex(bc, manifest.ringProfile.tintHex, 0.55);
      const diam = Math.round(cell * mp.ringScale * bp.ringScaleMul);
      const rDur = bp.ringDurMs || mp.ringDurMs;
      const rMk: MatKind = mp.useFrostRing ? 'ringFrost' : 'ring';
      if (this._reduceMotion) return this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 1, 1, 150, 0, 'ring', true, bc, diam, diam, 0, 0, 'softGlow', 0, 0, 0, 0, 'outCubic', 0.55);
      let ok = this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 1, 1, rDur, 1, rMk, useLite, rc, diam, diam, 0, 0, 'softGlow', 0, 0, 0, 0, 'outCubic', mp.ringPeakAlpha * bp.ringAlphaMul);
      if (bp.finisherDoubleRing) {
        const d2 = Math.round(diam * 0.86);
        ok = this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 1, 1, rDur + 10, 1, rMk, useLite, pal.accentHex, d2, d2, 32, 0, 'softGlow', 0, 0, 0, 0, 'outCubic', mp.ringPeakAlpha * 0.88) || ok;
      }
      if (mp.causticAlpha > 0) {
        ok = this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 0.72, 1.08, mp.causticDurMs, 0, 'particle', false, bc, cell * mp.causticScale, cell * mp.causticScale, 0, 0, 'softGlow', 0, 0, 0, 0, 'outCubic', mp.causticAlpha) || ok;
      }
      if ((mp.accentStar && bp.emitChips) || bp.finisherStar) {
        const starSz = cell * (bp.finisherStar ? 0.82 : 0.62);
        ok = this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 0.45, bp.finisherStar ? 1.18 : 1.02, bp.finisherStar ? 155 : 100, 0, 'particle', false, pal.flashHex, starSz, starSz, 0, 0, 'sparkle', 45, 0, 0, 0, 'outExpo', mp.mutedSpecular ? 0.45 : 0.94) || ok;
      }
      if (bp.emitNeighborEcho && ev.neighborMask > 0) {
        const half = cell * 0.52;
        for (let b = 0; b < 4; b++) {
          if ((ev.neighborMask & (1 << b)) === 0) continue;
          const ox = b === 1 ? half : b === 3 ? -half : 0;
          const oy = b === 0 ? -half : b === 2 ? half : 0;
          ok = this._spawnQuad('impact', ev.x + ox, ev.y + oy, ev.x + ox, ev.y + oy, 0.72, 1.08, 120, 0, 'particle', false, b % 2 === 0 ? pal.accentHex : bc, cell * 0.68, Math.max(7, cell * 0.24), 0, 0, 'ribbonBrush', b % 2 === 0 ? 0 : 90, 0, 0, 0, 'outExpo', 0.96) || ok;
        }
      }
      if (bp.emitChips) {
        const isSak = manifest.finaleTemplate === 'ambient-rain';
        const chips = bp.chipTarget > 0 ? bp.chipTarget : Math.max(2, Math.min(5, Math.round((mp.chipCountBase + (ev.tier > 0 ? 1 : 0)) * emitScale)));
        for (let i = 0; i < chips; i++) {
          const ang = (i / chips) * Math.PI * 2 + this._nextRand() * 0.55;
          const r0 = cell * 0.42;
          const dist = cell * (0.94 + this._nextRand() * 0.34) * mp.chipSpeedMul;
          const sz = mp.chipSizeMin + this._nextRand() * (mp.chipSizeMax - mp.chipSizeMin);
          const sk: SpriteSlotKey = mp.useFrostRing && i === 0 ? 'frostCrystal' : mp.pinpointSparkle && i < 2 ? 'sparkle' : i % 2 === 0 ? 'primarySprite' : 'secondarySprite';
          const ch = sk === 'frostCrystal' ? '#9FD8CE' : sk === 'sparkle' ? pal.flashHex : (i % 2 === 0 ? bc : pal.accentHex);
          const chipSz = isSak && sk === 'primarySprite' ? sz + 3 : sz;
          ok = this._spawnQuad('impact', ev.x + Math.cos(ang) * r0, ev.y + Math.sin(ang) * r0, ev.x + Math.cos(ang) * dist, ev.y + Math.sin(ang) * dist, 1.0, 0.58, mp.chipDurMs + (isSak ? 40 : 0) + Math.round(this._nextRand() * 25), 1, 'particle', false, ch, chipSz, chipSz, 0, 0, sk, this._nextRand() * 360, (this._nextRand() - 0.5) * 240, isSak || sk === 'primarySprite' ? 3.0 : 0, -mp.chipGravity, 'outExpo', mp.mutedSpecular ? 0.78 : 0.98) || ok;
        }
      }
      return ok;
    }
    if (ev.kind === 'combo') {
      const tier = Math.max(1, ev.tier);
      let ok = this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 1, 1, 360, count, 'ring', useLite, manifest.ringProfile.tintHex, 240, 240);
      if (!this._reduceMotion && tier >= 3) {
        ok = this._spawnQuad('overlay', bx, by, bx, by, 1, 1, 380, 2, 'sheen', false, pal.primaryHex, bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
        if (!useLite && !rimMuted) ok = this._spawnQuad('overlay', bx, by, bx, by, 1, 1, 640, 2, 'rim', false, manifest.rimProfile.tintHex, bw + 12, bh + 12, 20, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
      }
      if (tier >= 4 && this._catPawEnabled && !this._reduceMotion) {
        ok = this._spawnQuad('overlay', ev.x + 82, ev.y - 82, ev.x + 82, ev.y - 92, 0.72, 1.06, 300, 1, 'catPaw', false, '#FFFFFF', 64, 64, 40, 0, 'catPaw', -14, 18) || ok;
      }
      return ok;
    }
    if (ev.kind === 'color-wave') {
      const ok = this._spawnQuad('overlay', bx, by, bx, by, 1, 1, 420, 3, 'sheen', false, ev.colorHex || pal.primaryHex, bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine');
      return this._spawnQuad('overlay', ev.x, ev.y, ev.x, ev.y, 1, 1, 520, count, 'ring', useLite, ev.colorHex || manifest.ringProfile.tintHex, 460, 460, 80) || ok;
    }
    if (ev.kind === 'iron-finale') {
      const stg = ev.stage, hasPt = ev.x !== 0 || ev.y !== 0, cx = hasPt ? ev.x : bx, cy = hasPt ? ev.y : by, rimCol = manifest.rimProfile.tintHex;
      const emitSteam = (d0: number, step: number): boolean => {
        let hit = false;
        if (!this._reduceMotion) {
          for (let i = 0; i < Math.max(4, Math.min(9, Math.round(8 * emitScale))); i++) {
            const px = cx + (this._nextRand() - 0.5) * bw * 0.84;
            const py = cy + (this._nextRand() - 0.5) * bh * 0.58;
            hit = this._spawnQuad('impact', px, py, px + (this._nextRand() - 0.5) * 56, py - (95 + this._nextRand() * 65), 0.72, 1.48, 720, 2, 'particle', false, i % 2 === 0 ? pal.steamA : pal.steamB, 116, 116, d0 + i * step, 0, 'steamPuff', this._nextRand() * 360, (this._nextRand() - 0.5) * 32, 0, 0, 'outQuad') || hit;
          }
        }
        return hit;
      };
      if (stg === 1) {
        const s = this._spawnQuad('overlay', cx, cy, cx, cy, 1, 1, 680, 3, 'sheen', false, rimCol, bw, bh, 40, 0, 'white', 0, 0, 0, 0, 'inOutSine');
        return (!useLite && !rimMuted && !this._reduceMotion && this._spawnQuad('overlay', cx, cy, cx, cy, 1, 1, 640, 2, 'rim', false, rimCol, bw + 12, bh + 12, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine')) || s;
      }
      if (stg === 2) return emitSteam(0, 48) || this._spawnQuad('overlay', cx, cy, cx, cy, 0.85, 1.05, 520, 2, 'particle', false, pal.steamB, bw * 0.72, bh * 0.56, 0, 0, 'softGlow', 0, 0, 0, 0, 'inOutSine');
      if (stg === 3) {
        let ok = this._spawnQuad('overlay', cx, cy, cx, cy, 1, 1, 420, 3, 'sheen', false, pal.flashHex, bw, bh, 0, 0, 'white', 0, 0, 0, 0, 'inOutSine');
        if (!this._reduceMotion) {
          for (let i = 0; i < 4; i++) {
            const ox = (i % 2 === 0 ? -1 : 1) * bw * 0.36, oy = (i < 2 ? -1 : 1) * bh * 0.34;
            ok = this._spawnQuad('impact', cx + ox, cy + oy, cx + ox, cy + oy - 14, 0.45, 1.15, 360, 1, 'particle', false, pal.flashHex, 44, 44, i * 45, 0, 'sparkle', i * 25, 90, 0, 0, 'outCubic') || ok;
          }
        }
        return ok;
      }
      const r0 = !useLite && !rimMuted && this._spawnQuad('overlay', cx, cy, cx, cy, 1.04, 1.0, 760, 3, 'rim', false, pal.rimWarmHex, bw + 8, bh + 8, 0, 0, 'white', 0, 0, 0, 0, 'outCubic');
      const s1 = this._spawnQuad('overlay', cx, cy, cx, cy, 1, 1, 680, 4, 'sheen', false, rimCol, bw, bh, 50, 0, 'white', 0, 0, 0, 0, 'inOutSine');
      const s2 = this._spawnQuad('overlay', cx, cy, cx, cy, 1, 1, 440, 3, 'sheen', false, pal.flashHex, bw, bh, 720, 0, 'white', 0, 0, 0, 0, 'inOutSine');
      return emitSteam(100, 52) || s2 || s1 || r0;
    }
    if (ev.kind === 'victory-finale') {
      const topY = Math.round(this._designH * 0.23), edgeL = Math.round(this._designW * 0.073), edgeR = Math.round(this._designW * 0.927), baseY = Math.round(this._designH * 0.53);
      let ok = !this._reduceMotion && this._spawnQuad('overlay', this._designW * 0.5, topY, this._designW * 0.5, Math.round(this._designH * 0.26), 1, 1.12, 1280, 2, 'particle', false, pal.primaryHex, Math.round(this._designW * 0.85), Math.round(this._designH * 0.345), 0, 0, 'softGlow', 0, 0, 0, 0, 'inOutSine');
      if (!useLite && !rimMuted) ok = this._spawnQuad('overlay', bx, by, bx, by, 1.03, 1.0, 1240, 4, 'rim', false, manifest.ringProfile.tintHex, bw + 20, bh + 20, 40, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
      ok = this._spawnQuad('overlay', bx, by, bx, by, 1, 1, 640, 4, 'sheen', false, pal.primaryHex, bw + 16, bh + 16, 90, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
      ok = this._spawnQuad('overlay', bx, by, bx, by, 1, 1, 520, 3, 'sheen', false, pal.flashHex, bw + 16, bh + 16, 420, 0, 'white', 0, 0, 0, 0, 'inOutSine') || ok;
      const ribSlot: SpriteSlotKey = manifest.presets['victory-finale'].slot8 ?? 'foilRibbon';
      if (!this._reduceMotion) {
        for (let i = 0; i < Math.max(6, Math.min(14, Math.round(14 * emitScale))); i++) {
          const left = i % 2 === 0, sx = left ? edgeL : edgeR, sy = baseY - this._nextRand() * (this._designH * 0.15), isRib = i % 3 !== 0;
          ok = this._spawnQuad('impact', sx, sy, sx + (left ? 1 : -1) * (150 + this._nextRand() * 230), sy - (210 + this._nextRand() * 170), 0.78, 1.12, 1080 + Math.round(this._nextRand() * 340), 2, 'particle', false, isRib ? pal.accentHex : manifest.rimProfile.tintHex, isRib ? 58 : 40, isRib ? 58 : 40, 140 + i * 28, left ? 85 : -85, isRib ? ribSlot : 'primarySprite', this._nextRand() * 360, (this._nextRand() - 0.5) * 210, 3.2 + this._nextRand() * 2.4, 240) || ok;
        }
      }
      if (this._catPawEnabled && !this._reduceMotion) {
        const px = Math.round(bx + bw * 0.42), py = Math.round(by + bh * 0.4);
        ok = this._spawnQuad('overlay', px, py, px, py - 12, 0.7, 1.08, 460, 1, 'catPaw', false, '#FFFFFF', 74, 74, 240, 0, 'catPaw', -12, 14) || ok;
      }
      return ok;
    }
    return this._spawnQuad('impact', ev.x, ev.y, ev.x, ev.y, 0.7, 1.15, 240, count, 'particle', useLite, ev.colorHex || manifest.ringProfile.tintHex, 56, 56, 0, 0, 'softGlow');
  }

  private _dispatchPowerup(
    ev: VfxEmitEvent,
    decision: { emitScale: number; useLiteRingShader: boolean; skipSecondaryRing: boolean },
    rimMuted: boolean,
  ): boolean {
    const kind = ev.powerupKind as VfxPowerupKind;
    const pal = resolvePowerupGpuPalette(kind, this._themeId);
    const shortBurst = VFX_TIER_BUDGETS[this.tier].victoryBurstShort;
    const allowRim = VFX_TIER_BUDGETS[this.tier].allowRimFlow && !this._reduceMotion;
    const cx = ev.x !== 0 || ev.y !== 0 ? ev.x : this._designW * 0.5;
    const cy = ev.x !== 0 || ev.y !== 0 ? ev.y : this._designH * 0.52;

    if (kind === 'windowRestore') {
      const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 650);
      const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
      const rw = ev.rectW > 20 ? ev.rectW : 260, rh = ev.rectH > 20 ? ev.rectH : 260;
      if (this._reduceMotion) return this._spawnQuad('impact', cx, cy, cx, cy, 1, 1, 260, 0, 'ring', true, color, Math.max(rw, rh), Math.max(rw, rh));
      this._spawnQuad('impact', cx, cy, cx, cy, 0.9, 1.5, 160, Math.max(1, Math.ceil(4 * decision.emitScale)), 'particle', false, pal.flashHex, 110, 110, 0, 0, 'softGlow', 0, 0, 0, 0, 'outExpo');
      if (!decision.useLiteRingShader && !rimMuted) this._spawnQuad('impact', cx, cy, cx, cy, 1.08, 1.0, dur, Math.max(1, Math.ceil(6 * decision.emitScale)), 'rim', false, color, rw, rh, 0, 0, 'white', 0, 0, 0, 0, 'outCubic');
      this._spawnQuad('overlay', cx, cy, cx, cy, 1, 1, 360, Math.max(1, Math.ceil(4 * decision.emitScale)), 'sheen', false, pal.primaryHex, rw, rh, 90, 0, 'white', 0, 0, 0, 0, 'inOutSine');
      const puffs = Math.max(2, Math.min(6, Math.round(6 * decision.emitScale)));
      for (let i = 0; i < puffs; i++) {
        const px = cx + (this._nextRand() - 0.5) * rw * 0.82, py = cy + (this._nextRand() - 0.5) * rh * 0.65;
        this._spawnQuad('impact', px, py, px + (this._nextRand() - 0.5) * 44, py - (52 + this._nextRand() * 48), 0.55, 1.25, 480 + Math.round(this._nextRand() * 140), 2, 'particle', false, pal.secondaryHex, 88, 88, 150 + i * 28, 0, 'steamPuff', this._nextRand() * 360, (this._nextRand() - 0.5) * 35, 0, 0, 'outQuad');
      }
      this._spawnParticlePreset('iron-steam', cx, cy, pal.secondaryHex, decision.emitScale, shortBurst);
      const hx = rw * 0.45, hy = rh * 0.45;
      for (let i = 0; i < 4; i++) {
        const ox = i & 1 ? hx : -hx, oy = i & 2 ? hy : -hy;
        this._spawnQuad('impact', cx + ox, cy + oy, cx + ox, cy + oy - 16, 0.4, 1.05, 320, 1, 'particle', false, pal.flashHex, 56, 56, 170 + i * 25, 0, 'sparkle', 0, 45, 0, 0, 'outCubic');
      }
      return true;
    }

    if (kind === 'randomRestore') {
      const dur = Math.min(650, ev.durationMs > 0 ? ev.durationMs : 620);
      const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
      const rawDiam = ev.radiusPx > 20 ? ev.radiusPx * 2.4 : (ev.radiusPx > 0 ? ev.radiusPx * 92 : 300);
      const ringDiam = Math.max(220, Math.min(440, Math.round(rawDiam)));
      if (this._reduceMotion) return this._spawnQuad('impact', cx, cy, cx, cy, 1, 1, 240, 0, 'ring', true, color, ringDiam, ringDiam);
      this._spawnQuad('impact', cx, cy, cx, cy, 0.65, 1.15, 130, 2, 'particle', false, pal.flashHex, 110, 110, 0, 0, 'softGlow', 0, 0, 0, 0, 'outQuad');
      this._spawnQuad('impact', cx, cy, cx, cy, 1, 1, Math.round(dur * 0.72), Math.max(1, Math.ceil(6 * decision.emitScale)), 'ring', decision.useLiteRingShader, color, ringDiam, ringDiam, 70);
      if (!decision.useLiteRingShader && !decision.skipSecondaryRing) this._spawnQuad('impact', cx, cy, cx, cy, 1, 1, Math.round(dur * 0.68), 4, 'ring', false, pal.secondaryHex, Math.round(ringDiam * 0.78), Math.round(ringDiam * 0.78), 145);
      this._spawnParticlePreset('combo-burst', cx, cy, pal.primaryHex, decision.emitScale, shortBurst);
      const count = Math.max(2, Math.min(8, Math.round(7 * decision.emitScale)));
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + this._nextRand() * 0.45, dist = 54 + this._nextRand() * (ringDiam * 0.34), isWood = i % 2 === 0;
        this._spawnQuad('impact', cx, cy, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist - 18, 0.55, 0.95, 420 + Math.round(this._nextRand() * 120), 2, 'particle', false, isWood ? pal.secondaryHex : pal.primaryHex, 42, 42, 130 + i * 16, 0, isWood ? 'secondarySprite' : 'primarySprite', this._nextRand() * 360, (this._nextRand() - 0.5) * 260, 3.5 + this._nextRand() * 2.0, 110);
      }
      return true;
    }

    if (kind === 'trayRestore') {
      const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : this._designW * 0.5;
      const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : this._designH * 0.78;
      const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : this._designW * 0.5;
      const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : this._designH * 0.45;
      const dur = Math.min(600, ev.durationMs > 0 ? ev.durationMs : 560);
      const color = ev.colorHex && ev.colorHex !== '#FFFFFF' ? ev.colorHex : pal.primaryHex;
      if (this._reduceMotion) return this._spawnQuad('impact', tx, ty, tx, ty, 1, 1, 220, 0, 'ring', true, color, 200, 200);
      this._spawnQuad('impact', sx, sy, sx, sy, 0.6, 1.2, 130, 2, 'particle', false, pal.flashHex, 96, 96, 0, 0, 'softGlow', 0, 0, 0, 0, 'outExpo');
      const strands = Math.max(1, Math.min(3, Math.round(3 * decision.emitScale))), segs = decision.useLiteRingShader ? 6 : 7;
      for (let i = 0; i < strands; i++) {
        const spread = (i - (strands - 1) * 0.5) * 68, lift = (i - (strands - 1) * 0.5) * 62 + (i === 1 ? -28 : 0);
        this._spawnRibbonArc(sx + spread, sy, tx + spread * 0.25, ty, lift, Math.round(dur * 0.66), i === 1 ? pal.flashHex : color, segs, i === 1 ? 26 : 20, 40 + i * 40);
      }
      this._spawnQuad('impact', tx, ty, tx, ty, 1, 1, 320, Math.max(1, Math.ceil(4 * decision.emitScale)), 'ring', decision.useLiteRingShader, color, 220, 220, 260);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        this._spawnQuad('impact', tx + Math.cos(ang) * 28, ty + Math.sin(ang) * 28, tx + Math.cos(ang) * 64, ty + Math.sin(ang) * 64, 0.4, 1.05, 280, 1, 'particle', false, pal.flashHex, 52, 52, 280 + i * 24, 0, 'sparkle', 0, 70);
      }
      this._spawnParticlePreset('impact', tx, ty, pal.secondaryHex, decision.emitScale, shortBurst);
      return true;
    }

    // hourglass (青瓷语义硬锁)
    const sx = ev.x !== 0 || ev.y !== 0 ? ev.x : this._designW * 0.82;
    const sy = ev.x !== 0 || ev.y !== 0 ? ev.y : this._designH * 0.88;
    const tx = ev.toX !== 0 || ev.toY !== 0 ? ev.toX : this._designW * 0.5;
    const ty = ev.toX !== 0 || ev.toY !== 0 ? ev.toY : 120;
    const dur = Math.min(680, ev.durationMs > 0 ? ev.durationMs : 680);
    if (this._reduceMotion) return this._spawnQuad('impact', tx, ty, tx, ty, 1, 1, 260, 0, 'ringFrost', true, pal.primaryHex, 320, 320);
    this._governor.markFullscreenOverdraw(this._nowMs);
    this._spawnRibbonArc(sx, sy, tx, ty, -110, Math.round(dur * 0.44), pal.primaryHex, decision.useLiteRingShader ? 6 : 8, 24, 0);
    for (let i = 0; i < 4; i++) {
      const t = 0.25 + i * 0.2, fx = sx + (tx - sx) * t + (this._nextRand() - 0.5) * 36, fy = sy + (ty - sy) * t + (this._nextRand() - 0.5) * 36;
      this._spawnQuad('impact', fx, fy, fx + (this._nextRand() - 0.5) * 28, fy + 26, 0.5, 0.9, 440, 2, 'particle', false, '#9FD8CE', 46, 46, Math.round(t * 200), 0, 'frostCrystal', this._nextRand() * 180, (this._nextRand() - 0.5) * 90, 0, 0, 'outQuad');
    }
    this._spawnQuad('impact', tx, ty, tx, ty, 0.6, 1.3, 220, 2, 'particle', false, '#EFFAF7', 110, 110, 230, 0, 'sparkle', 0, 45, 0, 0, 'outExpo');
    this._spawnQuad('overlay', tx, ty, tx, ty, 1, 1, dur, Math.max(1, Math.ceil(10 * decision.emitScale)), 'ringFrost', decision.useLiteRingShader, pal.primaryHex, 760, 760, 240);
    if (!decision.useLiteRingShader && allowRim) {
      this._spawnQuad('overlay', this._designW * 0.5, this._designH * 0.5, this._designW * 0.5, this._designH * 0.5, 1, 1, 900, 4, 'rimFrost', false, pal.primaryHex, this._designW - 24, this._designH - 24, 320, 0, 'white', 0, 0, 0, 0, 'inOutSine');
    }
    this._spawnParticlePreset('color-wave', tx, ty, pal.primaryHex, decision.emitScale, shortBurst);
    return true;
  }

  private _tickQuads(pool: QuadSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i]!;
      if (!s.active) continue;
      if (s.delayMs > 0) { s.delayMs -= dtMs; continue; }
      s.elapsedMs += dtMs;
      if (s.elapsedMs >= s.durationMs) {
        s.active = false;
        this._activeParticles = Math.max(0, this._activeParticles - s.particles);
        s.particles = 0;
      }
    }
  }

  private _renderQuads(ctx: CanvasRenderingContext2D, pool: QuadSlot[]): void {
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i]!;
      if (!s.active || s.delayMs > 0) continue;
      const p = Math.min(1, s.elapsedMs / s.durationMs);
      const ease = evalEasing(s.easing, p);
      const dx = s.ex - s.sx, dy = s.ey - s.sy;
      let px = s.sx + dx * ease, py = s.sy + dy * ease;
      if (s.curveLiftPx !== 0) {
        const len = Math.hypot(dx, dy) || 1, u = 1 - ease;
        const cx = (s.sx + s.ex) * 0.5 + (dy / len) * s.curveLiftPx;
        const cy = (s.sy + s.ey) * 0.5 + (-dx / len) * s.curveLiftPx;
        px = u * u * s.sx + 2 * u * ease * cx + ease * ease * s.ex;
        py = u * u * s.sy + 2 * u * ease * cy + ease * ease * s.ey;
      }
      if (s.gravityY !== 0) py += s.gravityY * p * p;

      const sc = s.baseScale + (s.endScale - s.baseScale) * ease;
      const scY = s.flipFreq > 0 ? sc * Math.max(0.2, Math.abs(Math.cos(p * s.flipFreq * Math.PI))) : sc;
      const lin = s.matKind === 'ring' || s.matKind === 'ringFrost' || s.matKind === 'sheen';
      const alpha = Math.max(0, Math.min(1, (lin ? (1 - p) : Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5) * (1 - p * p)) * s.peakAlpha));

      ctx.save();
      ctx.translate(px, py);
      if (s.rotStartDeg !== 0 || s.rotSpeedDeg !== 0) {
        ctx.rotate((s.rotStartDeg + s.rotSpeedDeg * (s.elapsedMs * 0.001)) * (Math.PI / 180));
      }
      ctx.scale(sc, scY);
      ctx.globalAlpha = alpha;

      if (s.matKind === 'ring' || s.matKind === 'ringFrost') {
        const isFrost = s.matKind === 'ringFrost';
        const maxR = Math.min(s.w, s.h) * 0.5;
        // Match Cocos vfx-ring-dissolve.effect: frontR = mix(0.46, 0.94, p) + afternoon sun directional dual tone
        const frontR = maxR * (0.46 + 0.48 * p);
        const lw = Math.max(2.0, maxR * Math.max(0.02, 0.14 * (1 - 0.35 * p)));
        const ringAlpha = smoothstep(0, 0.08, p) * (1 - smoothstep(0.55, 1.0, p)) * s.peakAlpha;
        const seed = i * 1.37 + (isFrost ? 3.1 : 0.7);
        const segs = s.useLite ? 32 : 48;
        const jitterAmp = s.useLite ? 0 : maxR * (isFrost ? 0.042 : 0.026) * (0.55 + 0.45 * p);
        const traceRing = (radBase: number, jitterScale: number) => {
          ctx.beginPath();
          for (let k = 0; k <= segs; k++) {
            const ang = (k / segs) * Math.PI * 2;
            let jr = 0;
            if (jitterAmp > 0) {
              const n1 = Math.sin(ang * 5 + seed) * 0.45 + Math.cos(ang * 11 - seed * 1.7) * 0.35 + Math.sin(ang * 19 + p * 3.5) * 0.2;
              const frostSpike = isFrost ? (Math.abs(Math.sin(ang * 9 + seed)) - 0.5) * 0.85 : 0;
              jr = (n1 + frostSpike) * jitterAmp * jitterScale;
            }
            const rr = Math.max(2, radBase + jr);
            const rx = Math.cos(ang) * rr;
            const ry = Math.sin(ang) * rr;
            if (k === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.closePath();
        };
        // Directional gradient matching afternoon 3pm sun (top-left cream highlight -> bottom-right warm shade)
        const sunGrad = ctx.createLinearGradient(-frontR, -frontR, frontR, frontR);
        sunGrad.addColorStop(0, isFrost ? 'rgba(232,248,244,0.92)' : 'rgba(255,244,210,0.90)');
        sunGrad.addColorStop(0.45, s.colorHex);
        sunGrad.addColorStop(1, isFrost ? '#3A7D72' : '#7A4B23');
        ctx.globalAlpha = ringAlpha * 0.92;
        ctx.strokeStyle = sunGrad;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        traceRing(frontR, 1.0);
        ctx.stroke();
        // Top-left inner luminous filament arc (balanced to Cocos premul output)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = ringAlpha * 0.46;
        ctx.strokeStyle = isFrost ? '#E8F8F4' : '#FFF4D8';
        ctx.lineWidth = Math.max(1.1, lw * 0.24);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, frontR * 0.96), Math.PI * 0.78, Math.PI * 1.72);
        ctx.stroke();
        if (isFrost && !s.useLite) {
          ctx.globalAlpha = ringAlpha * 0.62;
          ctx.lineWidth = Math.max(1.2, lw * 0.18);
          ctx.beginPath();
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2 + seed * 0.4;
            const r0 = frontR * 0.84;
            const r1 = frontR * (1.06 + 0.08 * Math.sin(k * 2.7 + seed));
            ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
            ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
          }
          ctx.stroke();
        }
        ctx.restore();
      } else if (s.matKind === 'rim' || s.matKind === 'rimFrost') {
        const hw = s.w * 0.5, hh = s.h * 0.5, rad = Math.min(28, Math.min(hw, hh) * 0.16);
        const phase = (this._rimElapsedSec * (s.matKind === 'rimFrost' ? 0.3 : 0.36)) % 1;
        const gx = Math.cos(phase * Math.PI * 2) * hw, gy = Math.sin(phase * Math.PI * 2) * hh;
        const grad = ctx.createLinearGradient(-gx, -gy, gx, gy);
        grad.addColorStop(0, s.colorHex);
        grad.addColorStop(0.5, s.matKind === 'rimFrost' ? '#EFFAF7' : this._theme.manifest.rimProfile.secondaryHex);
        grad.addColorStop(1, s.colorHex);
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(4, Math.min(12, Math.min(s.w, s.h) * 0.025));
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, s.w, s.h, rad);
        ctx.stroke();
      } else if (s.matKind === 'sheen') {
        // Match Cocos vfx-glaze-sheen.effect: linear p, sin(PI*p) envelope, u = uv.x + uv.y * 0.72
        const hw = s.w * 0.5, hh = s.h * 0.5;
        ctx.beginPath();
        ctx.rect(-hw, -hh, s.w, s.h);
        ctx.clip();
        const env = Math.sin(Math.PI * p);
        const bandW = 0.24;
        const centerU = -bandW * 1.1 + (1.72 + bandW * 2.2) * p;
        const nx = 1 / s.w, ny = 0.72 / s.h, denom = nx * nx + ny * ny;
        const x1 = (1.72 * nx) / denom, y1 = (1.72 * ny) / denom;
        const cNorm = centerU / 1.72;
        const bwNorm = bandW / 1.72;
        // 1) Broad warm tint band
        drawSheenBand(ctx, hw, hh, s.w, s.h, x1, y1, cNorm, bwNorm * 1.15, s.colorHex, env * 0.38, 'source-over');
        // 2) Razor-sharp bright cream specular core
        drawSheenBand(ctx, hw, hh, s.w, s.h, x1, y1, cNorm, bwNorm * 0.24, '#FFFBF0', env * 0.78, 'lighter');
        // 3) Offset secondary ridge
        drawSheenBand(ctx, hw, hh, s.w, s.h, x1, y1, (centerU - bandW * 0.42) / 1.72, bwNorm * 0.14, '#FFFBF0', env * 0.42, 'lighter');
      } else if (s.matKind === 'catPaw' && this._theme.catPawImg) {
        ctx.drawImage(this._theme.catPawImg, -s.w * 0.5, -s.h * 0.5, s.w, s.h);
      } else {
        if (s.slotKey === 'sparkle' || s.slotKey === 'frostCrystal') {
          ctx.globalCompositeOperation = 'lighter';
        } else if (s.slotKey === 'softGlow') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.max(s.w, s.h) >= 300 ? alpha * 0.14 : alpha * 0.85;
        }
        this._drawAtlasSprite(ctx, s.slotKey, s.colorHex, s.w, s.h);
      }
      ctx.restore();
    }
  }

  private _renderRibbons(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this._ribbonPool.length; i++) {
      const r = this._ribbonPool[i]!;
      if (!r.active || r.delayMs > 0) continue;
      const p = Math.min(1, r.elapsedMs / r.durationMs);
      const env = Math.sin(Math.PI * p);
      const baseAlpha = Math.max(0, Math.min(1, env * (r.peakAlpha / 255)));
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angleRad);
      ctx.scale(1, 0.48 + 0.52 * env);
      // Base tinted ribbon stroke
      ctx.globalAlpha = baseAlpha * 0.9;
      this._drawAtlasSprite(ctx, 'ribbonBrush', r.colorHex, r.len * 1.06, r.width * 1.15);
      // Additive luminous core matching Cocos vfx-particle-add
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = baseAlpha * 0.72;
      this._drawAtlasSprite(ctx, 'ribbonBrush', '#FFFBF0', r.len * 0.96, r.width * 0.56);
      ctx.restore();
    }
  }

  private _renderBurstParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this._burstPool.length; i++) {
      const p = this._burstPool[i]!;
      if (!p.active) continue;
      const t = Math.min(1, p.elapsedMs / p.durationMs);
      const sec = p.elapsedMs * 0.001;
      const px = p.x + p.vx * sec;
      const py = p.y + p.vy * sec + 0.5 * p.gravityY * sec * sec;
      const size = p.startSize + (p.endSize - p.startSize) * t;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rotRad + p.spinRad * sec);
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (p.slotKey === 'sparkle' || p.slotKey === 'frostCrystal') {
        ctx.globalCompositeOperation = 'lighter';
      }
      this._drawAtlasSprite(ctx, p.slotKey, p.colorHex, size, size);
      ctx.restore();
    }
  }

  private _drawAtlasSprite(
    ctx: CanvasRenderingContext2D, slotKey: SpriteSlotKey, colorHex: string, w: number, h: number,
  ): void {
    const img = this._theme.atlasImg;
    if (img && slotKey !== 'white' && slotKey !== 'catPaw') {
      const tinted = this._getTintedSlice(img, slotKey, colorHex);
      if (tinted) {
        ctx.drawImage(tinted, -w * 0.5, -h * 0.5, w, h);
        return;
      }
    }
    const r = Math.min(w, h) * 0.5;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, colorHex);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private _getTintedSlice(img: HTMLImageElement, slotKey: VfxAtlas8Slot, colorHex: string): HTMLCanvasElement | null {
    const key = `${this._themeId}|${slotKey}|${colorHex}`;
    const hit = this._tintCache.get(key);
    if (hit) return hit;
    if (typeof document === 'undefined') return null;
    const rect = this._theme.atlasIs8 ? VFX_ATLAS_8_SLOTS[slotKey] : map4To8SlotRect(slotKey);
    const c = document.createElement('canvas');
    c.width = rect.w;
    c.height = rect.h;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
    if (colorHex && colorHex.toUpperCase() !== '#FFFFFF') {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = colorHex;
      g.globalAlpha = 0.72;
      g.fillRect(0, 0, rect.w, rect.h);
    }
    if (this._tintCache.size > 96) this._tintCache.clear();
    this._tintCache.set(key, c);
    return c;
  }

  private _countActive(arr: readonly { active: boolean }[]): number {
    let n = 0;
    for (let i = 0; i < arr.length; i++) if (arr[i]!.active) n++;
    return n;
  }

  private _countRings(): number {
    let n = 0;
    for (const s of this._impactPool) if (s.active && (s.matKind === 'ring' || s.matKind === 'ringFrost')) n++;
    for (const s of this._overlayPool) if (s.active && (s.matKind === 'ring' || s.matKind === 'ringFrost')) n++;
    return n;
  }

  countInUse(): number {
    return this._countActive(this._impactPool) + this._countActive(this._flightPool)
      + this._countActive(this._overlayPool) + this._countActive(this._ribbonPool)
      + this._countActive(this._burstPool);
  }

  private _requestedParticleCount(ev: VfxEmitEvent): number {
    if (ev.kind === 'victory-finale') return 48;
    if (ev.kind === 'iron-finale') return 32;
    if (ev.kind === 'color-wave') return 24;
    if (ev.kind === 'combo') return 14 + Math.max(0, ev.tier) * 4;
    if (ev.kind === 'powerup-sweep') return 16;
    if (ev.kind === 'impact') return 8 + Math.max(0, ev.tier) * 4;
    return 4;
  }
}
