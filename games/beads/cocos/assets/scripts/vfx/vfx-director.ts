/**
 * 《千面拼豆》GPU 原生光效导演组件（Cocos Creator 3.8.8 壳层）。
 * - 相对导入无后缀；平台 API 仅经 globalThis 索引读取；确定性 LCG；定长对象池 8/4/1。
 */

import {
  _decorator, assetManager, Color, Component, director, EffectAsset, gfx,
  ImageAsset, Material, Node, Sprite, SpriteFrame, Texture2D, UITransform, Vec4,
} from 'cc';

import {
  VFX_GOVERNOR_TUNING, VFX_TIER_BUDGETS,
  type VfxEmitEvent, type VfxQualityTier, type VfxThemeId,
} from '../game/config/vfx-events';
import {
  resolveStaticVfxTier, VfxQualityGovernor, type DeviceCapabilityProbe,
} from '../game/systems/vfx-quality-governor';
import {
  dispatchPowerupGpuFx, isVfxPowerupKind,
  type PowerupGpuFxHost, type PowerupGpuSpawnSpec,
} from './powerup-gpu-fx';

const { ccclass } = _decorator;
type AnyObj = Record<string, any>;
type SlotMatKind = 'ring' | 'rim' | 'particle';

export interface VfxDirectorHudStats {
  fps: number; p90Ms: number; drawCalls: number; activeParticles: number;
  poolInUse: number; poolCapacity: number; tier: VfxQualityTier; baseTier: VfxQualityTier;
  themeId: VfxThemeId; prewarmMs: number; prewarmed: boolean;
  downgradedThisLevel: boolean; rimFlowMuted: boolean;
}

interface PooledEffectSlot {
  node: Node; sprite: Sprite; ui: UITransform; active: boolean;
  elapsedMs: number; durationMs: number; startX: number; startY: number;
  endX: number; endY: number; baseScale: number; endScale: number;
  particleCount: number; isFlight: boolean; isOverlay: boolean;
  useLiteShader: boolean; matKind: SlotMatKind;
}

export function mapDesignToVfxLocal(x: number, y: number, designW = 750, designH = 1334, out?: { x: number; y: number }): { x: number; y: number } {
  const lx = x - designW * 0.5, ly = designH * 0.5 - y;
  return out ? ((out.x = lx), (out.y = ly), out) : { x: lx, y: ly };
}

function parseHexColor(hex: string, out: Color): Color {
  const clean = hex && hex.charAt(0) === '#' ? hex.slice(1) : hex;
  if (clean && clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      out.set(r, g, b, 255);
      return out;
    }
  }
  out.set(255, 224, 150, 255);
  return out;
}

function readDeviceProbe(): DeviceCapabilityProbe {
  const wxApi = (globalThis as AnyObj)['wx'];
  let benchmarkLevel = 30, platform = 'web', model = '';
  let pixelRatio = 2, screenWidth = 375, screenHeight = 812;
  let webgl2 = true, maxTextureSize = 4096;
  if (wxApi) {
    const info = typeof wxApi.getDeviceInfo === 'function' ? wxApi.getDeviceInfo() : null;
    if (info) {
      if (typeof info.benchmarkLevel === 'number') benchmarkLevel = info.benchmarkLevel;
      if (typeof info.platform === 'string') platform = info.platform;
      if (typeof info.model === 'string') model = info.model;
    }
    const win = typeof wxApi.getWindowInfo === 'function' ? wxApi.getWindowInfo() : null;
    if (win) {
      if (typeof win.pixelRatio === 'number') pixelRatio = win.pixelRatio;
      if (typeof win.screenWidth === 'number') screenWidth = win.screenWidth;
      if (typeof win.screenHeight === 'number') screenHeight = win.screenHeight;
    }
  }
  const gfxDevice = (director.root as AnyObj | null)?.device;
  if (gfxDevice) {
    const api = gfxDevice.gfxAPI;
    if (typeof api === 'number') webgl2 = api !== (gfx?.API?.WEBGL ?? 6) && api !== (gfx?.API?.GLES2 ?? 1);
    if (typeof gfxDevice.capabilities?.maxTextureSize === 'number') maxTextureSize = gfxDevice.capabilities.maxTextureSize;
  }
  return { benchmarkLevel, platform, model, pixelRatio, screenWidth, screenHeight, webgl2, maxTextureSize };
}

function createSoftDotFrame(): SpriteFrame {
  const size = 32, half = size * 0.5, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5 - half) / half, dy = (y + 0.5 - half) / half;
    const t = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(t * t * 255);
  }
  const tex = new Texture2D(); tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 }); tex.uploadData(data);
  const sf = new SpriteFrame(); sf.texture = tex; return sf;
}
function createHollowRingFrame(): SpriteFrame {
  const size = 64, half = size * 0.5, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5 - half) / half, (y + 0.5 - half) / half);
    const band = Math.max(0, 1 - Math.abs(r - 0.8) / 0.14);
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(band * band * 255);
  }
  const tex = new Texture2D(); tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 }); tex.uploadData(data);
  const sf = new SpriteFrame(); sf.texture = tex; return sf;
}
function createRectBorderFrame(): SpriteFrame {
  const size = 64, half = size * 0.5, b = 0.72, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const ax = Math.abs((x + 0.5 - half) / half), ay = Math.abs((y + 0.5 - half) / half);
    const qx = Math.max(ax - b, 0), qy = Math.max(ay - b, 0);
    const sdf = Math.hypot(qx, qy) + Math.min(Math.max(ax - b, ay - b), 0) - 0.18;
    const band = Math.max(0, 1 - Math.abs(sdf) / 0.09);
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(band * band * 255);
  }
  const tex = new Texture2D(); tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 }); tex.uploadData(data);
  const sf = new SpriteFrame(); sf.texture = tex; return sf;
}

const COMMON_EFFECTS: readonly { key: 'dissolve' | 'lite' | 'particle' | 'rim'; path: string; main: boolean; noise: boolean }[] = [
  { key: 'dissolve', path: 'effects/vfx-ring-dissolve', main: true, noise: true },
  { key: 'lite', path: 'effects/vfx-ring-lite', main: false, noise: false },
  { key: 'particle', path: 'effects/vfx-particle-add', main: true, noise: false },
  { key: 'rim', path: 'effects/vfx-rim-flow', main: false, noise: true },
];

@ccclass('BeadsVfxDirector')
export class BeadsVfxDirector extends Component {
  private _governor: VfxQualityGovernor | null = null;
  private _themeId: VfxThemeId = 'classic';
  private _designW = 750; private _designH = 1334;
  private _timeScale = 1; private _paused = false; private _reduceMotion = false;
  private _prewarmed = false; private _prewarmMs = 0;
  private _nowMs = 0; private _activeParticles = 0;
  private _fpsSmoothed = 60; private _rngState = 0x9e3779b9;
  private _boardLayer: Node | null = null; private _overlayLayer: Node | null = null;
  private _prewarmRoot: Node | null = null; private _sharedSpriteFrame: SpriteFrame | null = null;
  private _ringSpriteFrame: SpriteFrame | null = null; private _rectSpriteFrame: SpriteFrame | null = null;
  private _noiseTex: Texture2D | null = null;
  private _matDissolve: Material | null = null; private _matLite: Material | null = null;
  private _matParticle: Material | null = null; private _matRimFlow: Material | null = null;
  private readonly _ringParamsVec = new Vec4(0, 0.14, 0.08, 0.45);
  private readonly _flowParamsVec = new Vec4(0, 0.06, 0.28, 0.9);
  private readonly _impactPool: PooledEffectSlot[] = [];
  private readonly _flightPool: PooledEffectSlot[] = [];
  private readonly _overlayPool: PooledEffectSlot[] = [];
  private _impactCursor = 0; private _flightCursor = 0; private _overlayCursor = 0;
  private _memWarnBound: (() => void) | null = null;
  private readonly _tmpColor = new Color(255, 255, 255, 255);
  private readonly _tmpStart = { x: 0, y: 0 }; private readonly _tmpEnd = { x: 0, y: 0 };
  private _powerupHost: PowerupGpuFxHost | null = null;
  get isReady(): boolean { return this._prewarmed; }
  private readonly _hudStats: VfxDirectorHudStats = {
    fps: 60, p90Ms: 0, drawCalls: 0, activeParticles: 0, poolInUse: 0,
    poolCapacity: VFX_GOVERNOR_TUNING.poolCapImpact + VFX_GOVERNOR_TUNING.poolCapFlight + VFX_GOVERNOR_TUNING.poolCapOverlay,
    tier: 2, baseTier: 2, themeId: 'classic', prewarmMs: 0, prewarmed: false,
    downgradedThisLevel: false, rimFlowMuted: false,
  };

  onLoad(): void {
    this._ensureGovernor();
    this._ensureLayersAndPools();
    const wxApi = (globalThis as AnyObj)['wx'];
    if (wxApi && typeof wxApi.onMemoryWarning === 'function') {
      this._memWarnBound = (): void => { this._ensureGovernor().onMemoryWarning(); };
      wxApi.onMemoryWarning(this._memWarnBound);
    }
  }

  onDestroy(): void {
    const wxApi = (globalThis as AnyObj)['wx'];
    if (wxApi && this._memWarnBound && typeof wxApi.offMemoryWarning === 'function') {
      wxApi.offMemoryWarning(this._memWarnBound);
    }
    this._memWarnBound = null;
  }

  private _ensureGovernor(): VfxQualityGovernor {
    if (!this._governor) this._governor = new VfxQualityGovernor(resolveStaticVfxTier(readDeviceProbe(), 'auto', false), false, 0);
    return this._governor;
  }
  private _ensureLayersAndPools(): void {
    if (!this._sharedSpriteFrame) this._sharedSpriteFrame = createSoftDotFrame();
    if (!this._ringSpriteFrame) this._ringSpriteFrame = createHollowRingFrame();
    if (!this._rectSpriteFrame) this._rectSpriteFrame = createRectBorderFrame();
    if (!this._boardLayer) { this._boardLayer = new Node('VfxLayer_Board'); this._boardLayer.layer = this.node.layer; this.node.addChild(this._boardLayer); }
    if (!this._overlayLayer) { this._overlayLayer = new Node('VfxLayer_Overlay'); this._overlayLayer.layer = this.node.layer; this.node.addChild(this._overlayLayer); }
    if (this._impactPool.length === 0) {
      this._createPool(this._boardLayer, this._impactPool, VFX_GOVERNOR_TUNING.poolCapImpact, 'VfxImpact', false, false);
      this._createPool(this._boardLayer, this._flightPool, VFX_GOVERNOR_TUNING.poolCapFlight, 'VfxFlight', true, false);
      this._createPool(this._overlayLayer, this._overlayPool, VFX_GOVERNOR_TUNING.poolCapOverlay, 'VfxOverlay', false, true);
    }
  }

  private _createPool(
    parent: Node, target: PooledEffectSlot[], count: number,
    prefix: string, isFlight: boolean, isOverlay: boolean,
  ): void {
    for (let i = 0; i < count; i++) {
      const node = new Node(`${prefix}_${i}`);
      node.layer = parent.layer;
      node.active = false;
      const ui = node.addComponent(UITransform);
      ui.setContentSize(64, 64);
      const sprite = node.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = this._sharedSpriteFrame;
      parent.addChild(node);
      target.push({
        node, sprite, ui, active: false, elapsedMs: 0, durationMs: 320,
        startX: 0, startY: 0, endX: 0, endY: 0, baseScale: 1, endScale: 2,
        particleCount: 0, isFlight, isOverlay, useLiteShader: false, matKind: 'ring',
      });
    }
  }

  private _initSharedMaterial(effect: EffectAsset | null, tex: Texture2D | null, bindNoise: boolean): Material | null {
    if (!effect) return null;
    const mat = new Material();
    mat.initialize({ effectAsset: effect });
    if (tex) mat.setProperty('mainTexture', tex);
    if (bindNoise && this._noiseTex) mat.setProperty('noiseTexture', this._noiseTex);
    return mat;
  }

  private _mountPrewarmQuad(name: string, mat: Material | null, offsetX: number): void {
    if (!this._prewarmRoot) return;
    let node = this._prewarmRoot.getChildByName(name);
    if (!node) {
      node = new Node(name);
      node.layer = this._prewarmRoot.layer;
      node.setPosition(offsetX, 0, 0);
      node.addComponent(UITransform).setContentSize(1, 1);
      const sp = node.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = this._sharedSpriteFrame;
      this._prewarmRoot.addChild(node);
    }
    const sp = node.getComponent(Sprite);
    if (sp && mat) sp.customMaterial = mat;
  }

  private _loadCommonAssets(bundle: AnyObj, done: () => void): void {
    const loaded: Record<string, EffectAsset | null> = {};
    let pending = COMMON_EFFECTS.length + 1;
    const tick = (): void => {
      if (--pending > 0) return;
      const baseTex = this._sharedSpriteFrame?.texture as Texture2D | null;
      if (!this._matDissolve) this._matDissolve = this._initSharedMaterial(loaded['dissolve'] ?? null, baseTex, true);
      if (!this._matLite) this._matLite = this._initSharedMaterial(loaded['lite'] ?? null, null, false);
      if (!this._matParticle) this._matParticle = this._initSharedMaterial(loaded['particle'] ?? null, baseTex, false);
      if (!this._matRimFlow) this._matRimFlow = this._initSharedMaterial(loaded['rim'] ?? null, null, true);
      done();
    };
    bundle.load('textures/noise_perlin_128', Texture2D, (err: unknown, asset: Texture2D) => {
      if (!err && asset) this._noiseTex = asset;
      tick();
    });
    for (let i = 0; i < COMMON_EFFECTS.length; i++) {
      const def = COMMON_EFFECTS[i];
      bundle.load(def.path, EffectAsset, (err: unknown, asset: EffectAsset) => {
        if (!err && asset) loaded[def.key] = asset;
        tick();
      });
    }
  }

  private _nextRand(): number {
    let x = this._rngState;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this._rngState = x >>> 0;
    return this._rngState / 4294967296;
  }

  prewarmTheme(themeId: VfxThemeId = this._themeId): Promise<void> {
    const startMs = Date.now();
    this._themeId = themeId;
    this._ensureLayersAndPools();
    return new Promise<void>((resolve) => {
      const finalize = (): void => {
        if (!this._prewarmRoot && this._overlayLayer) {
          this._prewarmRoot = new Node('VfxPrewarm_1x1');
          this._prewarmRoot.layer = this._overlayLayer.layer;
          this._prewarmRoot.setPosition(-2000, -2000, 0);
          this._overlayLayer.addChild(this._prewarmRoot);
        }
        this._mountPrewarmQuad('PW_Dissolve', this._matDissolve, 0);
        this._mountPrewarmQuad('PW_Lite', this._matLite, 2);
        this._mountPrewarmQuad('PW_Particle', this._matParticle, 4);
        this._mountPrewarmQuad('PW_RimFlow', this._matRimFlow, 6);
        if (this._prewarmRoot) {
          this._prewarmRoot.active = true;
          this.scheduleOnce(() => {
            if (this._prewarmRoot && this._prewarmRoot.isValid) this._prewarmRoot.active = false;
          }, 0);
        }
        this._prewarmMs = Math.max(0, Date.now() - startMs);
        this._prewarmed = true;
        resolve();
      };
      // 仅加载已存在的公共 Shader bundle（vfx-classic / vfx-sakura 主题合图尚未建仓，跳过以免 404 红错）。
      assetManager.loadBundle('vfx-common', (commonErr, commonBundle) => {
        if (commonErr || !commonBundle) { finalize(); return; }
        this._loadCommonAssets(commonBundle, finalize);
      });
    });
  }

  switchTheme(themeId: VfxThemeId): Promise<void> { return this.prewarmTheme(themeId); }
  setTierOverride(tier: VfxQualityTier | null): void { this._ensureGovernor().setTierOverride(tier); }
  setTimeScale(scale: number): void { this._timeScale = Math.max(0.05, Math.min(2.0, scale)); }
  setPaused(paused: boolean): void { this._paused = paused; }
  setReduceMotion(enabled: boolean): void { this._reduceMotion = enabled; this._ensureGovernor().setReduceMotion(enabled); }
  stepOnce(dtMs = 16.67): void { this._tickPools(dtMs * this._timeScale); }

  private _ensurePowerupHost(): PowerupGpuFxHost {
    if (!this._powerupHost) {
      const self = this;
      this._powerupHost = {
        get themeId() { return self._themeId; }, get reduceMotion() { return self._reduceMotion; },
        get designW() { return self._designW; }, get designH() { return self._designH; },
        nextRand: () => self._nextRand(),
        markFullscreenOverdraw: () => self._ensureGovernor().markFullscreenOverdraw(self._nowMs),
        spawnSlot: (spec) => self._spawnPowerupSlot(spec),
      };
    }
    return this._powerupHost;
  }
  private _frameForMatKind(matKind: SlotMatKind): SpriteFrame | null {
    if (matKind === 'ring') return this._ringSpriteFrame ?? this._sharedSpriteFrame;
    if (matKind === 'rim') return this._rectSpriteFrame ?? this._sharedSpriteFrame;
    return this._sharedSpriteFrame;
  }
  private _spawnPowerupSlot(spec: PowerupGpuSpawnSpec): boolean {
    const slot = this._acquireSlot(spec.kind === 'flight' ? 'flight-start' : spec.kind === 'overlay' ? 'color-wave' : 'impact');
    if (!slot) return false;
    const sL = mapDesignToVfxLocal(spec.x, spec.y, this._designW, this._designH, this._tmpStart);
    const eL = mapDesignToVfxLocal(spec.toX, spec.toY, this._designW, this._designH, this._tmpEnd);
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);
    slot.active = true; slot.elapsedMs = 0; slot.durationMs = spec.durationMs > 0 ? spec.durationMs : 480;
    slot.startX = sL.x; slot.startY = sL.y; slot.endX = eL.x; slot.endY = eL.y;
    slot.baseScale = spec.baseScale; slot.endScale = spec.endScale;
    slot.particleCount = Math.max(0, spec.particles); slot.useLiteShader = spec.useLiteShader; slot.matKind = spec.matKind;
    const sf = this._frameForMatKind(slot.matKind); if (sf && slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
    const mat = this._selectMaterial(slot.matKind, slot.useLiteShader);
    if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
    this._activeParticles += slot.particleCount; slot.sprite.color = parseHexColor(spec.colorHex, this._tmpColor);
    slot.node.setPosition(slot.startX, slot.startY, 0); slot.node.setScale(slot.baseScale, slot.baseScale, 1); slot.node.active = true;
    return true;
  }

  private _selectMaterial(matKind: SlotMatKind, useLite: boolean): Material | null {
    if (matKind === 'ring') return useLite ? this._matLite : this._matDissolve;
    return matKind === 'rim' ? this._matRimFlow : this._matParticle;
  }

  emit(ev: VfxEmitEvent): boolean {
    const requested = this._requestedParticleCount(ev);
    const frameDtMs = this._fpsSmoothed > 0 ? 1000 / this._fpsSmoothed : 16.67;
    const decision = this._ensureGovernor().decideEmit(ev.kind, this._nowMs, frameDtMs, this._activeParticles, requested);
    if (!decision.allowed) return false;
    if (ev.kind === 'powerup-sweep' && isVfxPowerupKind(ev.powerupKind)) {
      return dispatchPowerupGpuFx(ev, this._ensurePowerupHost(), decision);
    }
    const slot = this._acquireSlot(ev.kind);
    if (!slot) return false;

    const startLocal = mapDesignToVfxLocal(ev.x, ev.y, this._designW, this._designH, this._tmpStart);
    const endLocal = mapDesignToVfxLocal(ev.toX, ev.toY, this._designW, this._designH, this._tmpEnd);
    if (slot.active) this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);

    slot.active = true; slot.elapsedMs = 0;
    slot.durationMs = ev.durationMs > 0 ? ev.durationMs : this._defaultDurationMs(ev.kind);
    slot.startX = startLocal.x; slot.startY = startLocal.y;
    slot.endX = slot.isFlight ? endLocal.x : startLocal.x;
    slot.endY = slot.isFlight ? endLocal.y : startLocal.y;
    slot.baseScale = slot.isOverlay ? 1.5 : 0.7;
    slot.endScale = slot.isOverlay ? 9.0 : 2.2 + this._nextRand() * 0.6;
    slot.particleCount = decision.emitScale <= 0 ? 0 : Math.max(1, Math.ceil(requested * decision.emitScale));
    slot.useLiteShader = decision.useLiteRingShader;
    slot.matKind = ev.kind === 'impact' || ev.kind === 'color-wave'
      ? 'ring'
      : ev.kind === 'powerup-sweep' || ev.kind === 'iron-finale' ? 'rim' : 'particle';
    const sf = this._frameForMatKind(slot.matKind); if (sf && slot.sprite.spriteFrame !== sf) slot.sprite.spriteFrame = sf;
    const mat = this._selectMaterial(slot.matKind, slot.useLiteShader);
    if (mat && slot.sprite.customMaterial !== mat) slot.sprite.customMaterial = mat;
    this._activeParticles += slot.particleCount;

    slot.sprite.color = parseHexColor(ev.colorHex || (this._themeId === 'window-sakura' ? '#FF9EB8' : '#FFD480'), this._tmpColor);
    slot.node.setPosition(slot.startX, slot.startY, 0);
    slot.node.setScale(slot.baseScale, slot.baseScale, 1);
    slot.node.active = true;
    return true;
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

  private _defaultDurationMs(kind: VfxEmitEvent['kind']): number {
    if (kind === 'victory-finale') return 900;
    if (kind === 'iron-finale' || kind === 'color-wave') return 600;
    return kind === 'flight-start' ? 260 : 360;
  }

  private _acquireSlot(kind: VfxEmitEvent['kind']): PooledEffectSlot | null {
    if (kind === 'flight-start' || kind === 'flight-end') {
      const slot = this._flightPool[this._flightCursor];
      this._flightCursor = (this._flightCursor + 1) % this._flightPool.length;
      return slot ?? null;
    }
    if (kind === 'color-wave' || kind === 'iron-finale' || kind === 'victory-finale') {
      const slot = this._overlayPool[this._overlayCursor];
      this._overlayCursor = (this._overlayCursor + 1) % this._overlayPool.length;
      return slot ?? null;
    }
    const slot = this._impactPool[this._impactCursor];
    this._impactCursor = (this._impactCursor + 1) % this._impactPool.length;
    return slot ?? null;
  }

  update(dt: number): void {
    const rawMs = dt * 1000;
    this._nowMs += rawMs;
    if (rawMs > 0) this._fpsSmoothed = this._fpsSmoothed * 0.9 + Math.min(120, 1000 / rawMs) * 0.1;
    this._ensureGovernor().recordFrameMs(rawMs);
    if (!this._paused) this._tickPools(rawMs * this._timeScale);
  }

  private _tickPools(dtMs: number): void {
    this._tickPoolArray(this._impactPool, dtMs);
    this._tickPoolArray(this._flightPool, dtMs);
    this._tickPoolArray(this._overlayPool, dtMs);
  }

  private _tickPoolArray(pool: PooledEffectSlot[], dtMs: number): void {
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i];
      if (!slot || !slot.active) continue;
      slot.elapsedMs += dtMs;
      const p = slot.elapsedMs / slot.durationMs;
      if (p >= 1) {
        slot.active = false; slot.node.active = false;
        this._activeParticles = Math.max(0, this._activeParticles - slot.particleCount);
        slot.particleCount = 0;
        continue;
      }
      const ease = 1 - (1 - p) * (1 - p);
      slot.node.setPosition(slot.startX + (slot.endX - slot.startX) * ease, slot.startY + (slot.endY - slot.startY) * ease, 0);
      const sc = slot.baseScale + (slot.endScale - slot.baseScale) * ease;
      slot.node.setScale(sc, sc, 1);
      const c = slot.sprite.color;
      this._tmpColor.set(c.r, c.g, c.b, Math.round((1 - p) * 255));
      slot.sprite.color = this._tmpColor;
      const mat = this._selectMaterial(slot.matKind, slot.useLiteShader);
      if (mat && slot.matKind === 'ring') { this._ringParamsVec.x = p; this._ringParamsVec.w = slot.useLiteShader ? 1.0 : 0.45; mat.setProperty('ringParams', this._ringParamsVec); }
      else if (mat && slot.matKind === 'rim') { this._flowParamsVec.x = slot.elapsedMs * 0.001; mat.setProperty('flowParams', this._flowParamsVec); }
    }
  }

  getHudStats(): VfxDirectorHudStats {
    const m = this._ensureGovernor().getMetrics(this._nowMs);
    let inUse = 0;
    for (let i = 0; i < this._impactPool.length; i++) if (this._impactPool[i]?.active) inUse++;
    for (let i = 0; i < this._flightPool.length; i++) if (this._flightPool[i]?.active) inUse++;
    for (let i = 0; i < this._overlayPool.length; i++) if (this._overlayPool[i]?.active) inUse++;
    const h = this._hudStats;
    h.fps = Math.round(this._fpsSmoothed);
    h.p90Ms = Math.round(m.p90Ms * 10) / 10;
    h.drawCalls = (director.root?.pipeline?.profiler as AnyObj | undefined)?.drawcall ?? (director.root?.device as AnyObj | undefined)?.numDrawCalls ?? 0;
    h.activeParticles = Math.min(this._activeParticles, VFX_TIER_BUDGETS[m.tier].maxActiveParticles);
    h.poolInUse = inUse; h.tier = m.tier; h.baseTier = m.baseTier;
    h.themeId = this._themeId; h.prewarmMs = this._prewarmMs; h.prewarmed = this._prewarmed;
    h.downgradedThisLevel = m.downgradedThisLevel; h.rimFlowMuted = m.rimFlowMuted;
    return h;
  }
}
