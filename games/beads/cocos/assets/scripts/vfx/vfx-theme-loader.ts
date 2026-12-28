/**
 * 《千面拼豆》GPU 光效主题加载器与 8 格/4 格合图切片器（Cocos 3.8.8 壳层）。
 * 加载 5 个预乘 Shader（含 vfx-glaze-sheen）与 RGB 三通道噪声，构建 7 套材质并支持实时 A/B 切换；
 * 优先加载 512×256 8 格合图与 64×64 猫爪微章，缺省无损回退 256×256 4 象限合图。
 */
import {
  assetManager, Color, EffectAsset, ImageAsset, JsonAsset, Material, Node,
  ParticleAsset, Rect, settings, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec4,
} from 'cc';
import type { VfxThemeId } from '../game/config/vfx-events';
import {
  getDefaultVfxThemeManifest, validateVfxThemeManifest, VFX_ATLAS_8_SLOTS,
  VFX_ATLAS_QUADRANTS, VFX_PARTICLE_PRESET_KEYS, type VfxAtlas8Slot,
  type VfxAtlasQuadrant, type VfxParticlePresetKey, type VfxThemeManifest,
} from '../game/config/vfx-theme-manifest';

type AnyObj = Record<string, any>;
export type VfxSlotMatKind = 'ring' | 'ringFrost' | 'rim' | 'rimFrost' | 'sheen' | 'particle' | 'catPaw';
export type VfxSpriteSlotKey = VfxAtlas8Slot | 'catPaw' | 'white';

export interface VfxThemeRuntimeAssets {
  manifest: VfxThemeManifest;
  quadrants: Record<VfxAtlasQuadrant, SpriteFrame>;
  slots: Record<VfxAtlas8Slot, SpriteFrame>;
  catPawFrame: SpriteFrame | null;
  whiteFrame: SpriteFrame; ringFrame: SpriteFrame; rectFrame: SpriteFrame;
  presets: Partial<Record<VfxParticlePresetKey, ParticleAsset>>;
  matDissolve: Material | null; matRingFrost: Material | null; matLite: Material | null;
  matParticle: Material | null; matCatPaw: Material | null; matRimFlow: Material | null; matRimFrost: Material | null;
  matGlazeSheen: Material | null;
}

const COMMON_EFFECTS: readonly { key: 'dissolve' | 'lite' | 'particle' | 'rim' | 'sheen'; path: string }[] = [
  { key: 'dissolve', path: 'effects/vfx-ring-dissolve' }, { key: 'lite', path: 'effects/vfx-ring-lite' },
  { key: 'particle', path: 'effects/vfx-particle-add' }, { key: 'rim', path: 'effects/vfx-rim-flow' }, { key: 'sheen', path: 'effects/vfx-glaze-sheen' },
];

function makeFrame(size: number, fillFn: (x: number, y: number, h: number) => number): SpriteFrame {
  const half = size * 0.5, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(fillFn(x, y, half) * 255);
  }
  const tex = new Texture2D();
  tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(data);
  const sf = new SpriteFrame(); sf.texture = tex; return sf;
}

function sliceAtlasQuadrants(tex: Texture2D, fallback: SpriteFrame): Record<VfxAtlasQuadrant, SpriteFrame> {
  const keys: readonly VfxAtlasQuadrant[] = ['softGlow', 'primarySprite', 'secondarySprite', 'sparkle'];
  const out = {} as Record<VfxAtlasQuadrant, SpriteFrame>;
  for (let i = 0; i < keys.length; i++) {
    const q = keys[i], r = VFX_ATLAS_QUADRANTS[q];
    if (tex.width >= r.x + r.w && tex.height >= r.y + r.h) {
      const sf = new SpriteFrame(); sf.texture = tex; sf.rect = new Rect(r.x, r.y, r.w, r.h); sf.originalSize = new Size(r.w, r.h);
      out[q] = sf;
    } else { out[q] = fallback; }
  }
  return out;
}

function map4To8Slots(q: Record<VfxAtlasQuadrant, SpriteFrame>): Record<VfxAtlas8Slot, SpriteFrame> {
  return {
    softGlow: q.softGlow, primarySprite: q.primarySprite, secondarySprite: q.secondarySprite, sparkle: q.sparkle,
    steamPuff: q.secondarySprite, ribbonBrush: q.softGlow, frostCrystal: q.sparkle, foilRibbon: q.primarySprite,
  };
}

function sliceAtlas8Slots(tex: Texture2D, fallback: SpriteFrame): Record<VfxAtlas8Slot, SpriteFrame> {
  const keys: readonly VfxAtlas8Slot[] = ['softGlow', 'primarySprite', 'secondarySprite', 'sparkle', 'steamPuff', 'ribbonBrush', 'frostCrystal', 'foilRibbon'];
  const out = {} as Record<VfxAtlas8Slot, SpriteFrame>;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], r = VFX_ATLAS_8_SLOTS[k];
    if (tex.width >= r.x + r.w && tex.height >= r.y + r.h) {
      const sf = new SpriteFrame(); sf.texture = tex; sf.rect = new Rect(r.x, r.y, r.w, r.h); sf.originalSize = new Size(r.w, r.h);
      out[k] = sf;
    } else { out[k] = fallback; }
  }
  return out;
}

function isBundleRegistered(bundleName: string): boolean {
  if (assetManager.bundles.get(bundleName)) return true;
  const projectBundles = settings.querySettings('assets', 'projectBundles') as string[] | undefined;
  return Array.isArray(projectBundles) && projectBundles.indexOf(bundleName) >= 0;
}

export class VfxThemeLoader {
  private _softDot: SpriteFrame | null = null;
  private _whiteFrame: SpriteFrame | null = null;
  private _ringFrame: SpriteFrame | null = null; private _rectFrame: SpriteFrame | null = null; private _noiseTex: Texture2D | null = null; private _lutTex: Texture2D | null = null;
  private _effectsLoaded = false;
  private _legacyAdditiveMode = false;
  private readonly _effects: Record<string, EffectAsset | null> = {};
  private _prewarmRoot: Node | null = null;
  private readonly _v4 = new Vec4();
  private _assets: VfxThemeRuntimeAssets | null = null;

  get legacyAdditiveMode(): boolean { return this._legacyAdditiveMode; }
  setLegacyAdditiveMode(enabled: boolean): void {
    this._legacyAdditiveMode = enabled;
    if (this._assets) this._applyLegacyFlagToMaterials(this._assets);
  }

  ensureAssets(themeId: VfxThemeId = 'classic'): VfxThemeRuntimeAssets {
    if (!this._softDot) this._softDot = makeFrame(32, (x, y, h) => { const t = Math.max(0, 1 - Math.hypot((x + 0.5 - h) / h, (y + 0.5 - h) / h)); return t * t; });
    if (!this._whiteFrame) this._whiteFrame = makeFrame(4, () => 1);
    if (!this._ringFrame) this._ringFrame = makeFrame(64, (x, y, h) => { const b = Math.max(0, 1 - Math.abs(Math.hypot((x + 0.5 - h) / h, (y + 0.5 - h) / h) - 0.8) / 0.14); return b * b; });
    if (!this._rectFrame) this._rectFrame = makeFrame(64, (x, y, h) => { const ax = Math.abs((x + 0.5 - h) / h), ay = Math.abs((y + 0.5 - h) / h), s = Math.hypot(Math.max(ax - 0.72, 0), Math.max(ay - 0.72, 0)) + Math.min(Math.max(ax - 0.72, ay - 0.72), 0) - 0.18, b = Math.max(0, 1 - Math.abs(s) / 0.09); return b * b; });
    if (!this._assets) {
      const dot = this._softDot, quads: Record<VfxAtlasQuadrant, SpriteFrame> = { softGlow: dot, primarySprite: dot, secondarySprite: dot, sparkle: dot };
      this._assets = {
        manifest: getDefaultVfxThemeManifest(themeId), quadrants: quads, slots: map4To8Slots(quads),
        catPawFrame: null, whiteFrame: this._whiteFrame, ringFrame: this._ringFrame, rectFrame: this._rectFrame,
        presets: {}, matDissolve: null, matRingFrost: null, matLite: null, matParticle: null, matCatPaw: null, matRimFlow: null, matRimFrost: null, matGlazeSheen: null,
      };
    }
    return this._assets;
  }

  selectMaterial(matKind: VfxSlotMatKind, useLite: boolean): Material | null {
    const a = this._assets; if (!a) return null;
    if (matKind === 'ring') return useLite ? a.matLite : a.matDissolve;
    if (matKind === 'ringFrost') return useLite ? a.matLite : (a.matRingFrost ?? a.matDissolve);
    if (matKind === 'rim') return a.matRimFlow;
    if (matKind === 'rimFrost') return a.matRimFrost ?? a.matRimFlow;
    if (matKind === 'catPaw') return a.matCatPaw ?? a.matParticle;
    return matKind === 'sheen' ? (a.matGlazeSheen ?? a.matParticle) : a.matParticle;
  }
  frameForMatKind(matKind: VfxSlotMatKind): SpriteFrame {
    const a = this.ensureAssets();
    if (matKind === 'ring' || matKind === 'ringFrost') return a.ringFrame;
    if (matKind === 'rim' || matKind === 'rimFrost') return a.rectFrame;
    return matKind === 'catPaw' ? (a.catPawFrame ?? a.slots.softGlow) : (matKind === 'sheen' ? a.whiteFrame : a.slots.softGlow);
  }
  frameForSlot(slot?: VfxSpriteSlotKey): SpriteFrame {
    const a = this.ensureAssets();
    if (!slot) return a.slots.softGlow;
    if (slot === 'white') return a.whiteFrame;
    if (slot === 'catPaw') return a.catPawFrame ?? a.slots.softGlow;
    return a.slots[slot] ?? a.slots.softGlow;
  }
  loadTheme(themeId: VfxThemeId, onDone: (assets: VfxThemeRuntimeAssets) => void): void {
    const assets = this.ensureAssets(themeId);
    assets.manifest = getDefaultVfxThemeManifest(themeId); assets.presets = {}; assets.catPawFrame = null; this._lutTex = null;
    this._ensureCommonLoaded(() => {
      this._rebuildMaterials(assets, (this._softDot?.texture as Texture2D | null) ?? null);
      if (!isBundleRegistered(assets.manifest.bundleName)) { onDone(assets); return; }
      assetManager.loadBundle(assets.manifest.bundleName, (err, bundle) => {
        if (err || !bundle) { onDone(assets); return; }
        this._loadThemeBundleContent(bundle, assets, () => onDone(assets));
      });
    });
  }

  mountPrewarm(overlayLayer: Node | null, scheduleHide: (root: Node) => void): void {
    const a = this._assets; if (!overlayLayer || !a) return;
    if (!this._prewarmRoot) {
      this._prewarmRoot = new Node('VfxPrewarm_1x1');
      this._prewarmRoot.layer = overlayLayer.layer; this._prewarmRoot.setPosition(-2000, -2000, 0);
      overlayLayer.addChild(this._prewarmRoot);
    }
    this._mountQuad('PW_Dissolve', a.matDissolve, 0); this._mountQuad('PW_RingFrost', a.matRingFrost, 2);
    this._mountQuad('PW_Lite', a.matLite, 4); this._mountQuad('PW_Particle', a.matParticle, 6);
    this._mountQuad('PW_RimFlow', a.matRimFlow, 8); this._mountQuad('PW_RimFrost', a.matRimFrost, 10);
    this._mountQuad('PW_Sheen', a.matGlazeSheen, 12); this._mountQuad('PW_CatPaw', a.matCatPaw, 14);
    this._prewarmRoot.active = true; scheduleHide(this._prewarmRoot);
  }

  private _mountQuad(name: string, mat: Material | null, offsetX: number): void {
    if (!this._prewarmRoot) return;
    let node = this._prewarmRoot.getChildByName(name);
    if (!node) {
      node = new Node(name); node.layer = this._prewarmRoot.layer; node.setPosition(offsetX, 0, 0);
      node.addComponent(UITransform).setContentSize(1, 1);
      const sp = node.addComponent(Sprite); sp.sizeMode = Sprite.SizeMode.CUSTOM; sp.spriteFrame = this._softDot;
      this._prewarmRoot.addChild(node);
    }
    const sp = node.getComponent(Sprite); if (sp && mat) sp.customMaterial = mat;
  }

  private _ensureCommonLoaded(done: () => void): void {
    if (this._effectsLoaded) { done(); return; }
    assetManager.loadBundle('vfx-common', (err, bundle) => {
      if (err || !bundle) { done(); return; }
      let pending = COMMON_EFFECTS.length + 1;
      const tick = (): void => { if (--pending <= 0) { this._effectsLoaded = true; done(); } };
      bundle.load('textures/noise_perlin_128', ImageAsset, (nErr: unknown, img: ImageAsset) => {
        if (!nErr && img) { const t = new Texture2D(); t.image = img; this._noiseTex = t; tick(); return; }
        bundle.load('textures/noise_perlin_128', Texture2D, (tErr: unknown, tex: Texture2D) => { if (!tErr && tex) this._noiseTex = tex; tick(); });
      });
      for (let i = 0; i < COMMON_EFFECTS.length; i++) {
        const def = COMMON_EFFECTS[i];
        bundle.load(def.path, EffectAsset, (eErr: unknown, eff: EffectAsset) => { if (!eErr && eff) this._effects[def.key] = eff; tick(); });
      }
    });
  }

  private _loadThemeBundleContent(bundle: AnyObj, assets: VfxThemeRuntimeAssets, done: () => void): void {
    bundle.load('theme-manifest', JsonAsset, (mErr: unknown, jsonAsset: JsonAsset) => {
      if (!mErr && jsonAsset && jsonAsset.json) { const check = validateVfxThemeManifest(jsonAsset.json); if (check.ok) assets.manifest = check.value; }
      const p8 = assets.manifest.atlas8Path, pPaw = assets.manifest.catPawPath, pLut = assets.manifest.lutRampPath;
      let pending = 1 + (pPaw ? 1 : 0) + (pLut ? 1 : 0) + VFX_PARTICLE_PRESET_KEYS.length;
      const tick = (): void => { if (--pending <= 0) done(); };
      const load4 = (): void => {
        bundle.load(assets.manifest.atlasPath, ImageAsset, (aErr: unknown, img: ImageAsset) => {
          if (!aErr && img && this._softDot) {
            const tex = new Texture2D(); tex.image = img;
            assets.quadrants = sliceAtlasQuadrants(tex, this._softDot); assets.slots = map4To8Slots(assets.quadrants);
            this._rebuildMaterials(assets, tex);
          }
          tick();
        });
      };
      if (p8) {
        bundle.load(p8, ImageAsset, (e8: unknown, img8: ImageAsset) => {
          if (!e8 && img8 && this._softDot && img8.width >= 512 && img8.height >= 256) {
            const tex = new Texture2D(); tex.image = img8;
            assets.slots = sliceAtlas8Slots(tex, this._softDot);
            assets.quadrants = { softGlow: assets.slots.softGlow, primarySprite: assets.slots.primarySprite, secondarySprite: assets.slots.secondarySprite, sparkle: assets.slots.sparkle };
            this._rebuildMaterials(assets, tex); tick();
          } else { load4(); }
        });
      } else { load4(); }
      if (pPaw) {
        bundle.load(pPaw, ImageAsset, (pe: unknown, pImg: ImageAsset) => {
          if (!pe && pImg) {
            const t = new Texture2D(); t.image = pImg; const sf = new SpriteFrame(); sf.texture = t; assets.catPawFrame = sf;
            const eff = this._effects['particle'];
            if (eff) { const pm = new Material(); pm.initialize({ effectAsset: eff }); pm.setProperty('mainTexture', t); pm.setProperty('tintColor', Color.WHITE); assets.matCatPaw = pm; this._applyLegacyFlagToMaterials(assets); }
          }
          tick();
        });
      }
      if (pLut) bundle.load(pLut, ImageAsset, (le: unknown, lImg: ImageAsset) => { if (!le && lImg) { const lt = new Texture2D(); lt.image = lImg; this._lutTex = lt; this._applyLutToMaterials(assets); } tick(); });
      for (let i = 0; i < VFX_PARTICLE_PRESET_KEYS.length; i++) {
        const key = VFX_PARTICLE_PRESET_KEYS[i];
        bundle.load(assets.manifest.presets[key].plistPath, ParticleAsset, (pErr: unknown, pa: ParticleAsset) => { if (!pErr && pa) assets.presets[key] = pa; tick(); });
      }
    });
  }

  private _rebuildMaterials(assets: VfxThemeRuntimeAssets, mainTex: Texture2D | null): void {
    const rp = assets.manifest.ringProfile, rim = assets.manifest.rimProfile;
    const mk = (key: string, tex: Texture2D | null, noise: boolean): Material | null => {
      const eff = this._effects[key]; if (!eff) return null;
      const mat = new Material(); mat.initialize({ effectAsset: eff });
      if (tex) mat.setProperty('mainTexture', tex);
      if (noise && this._noiseTex) mat.setProperty('noiseTexture', this._noiseTex);
      mat.setProperty('tintColor', Color.WHITE); return mat;
    };
    assets.matDissolve = mk('dissolve', mainTex, true); assets.matRingFrost = mk('dissolve', mainTex, true);
    assets.matLite = mk('lite', null, false); assets.matParticle = mk('particle', mainTex, false);
    const pawTex = (assets.catPawFrame?.texture as Texture2D | null) ?? null; if (pawTex) assets.matCatPaw = mk('particle', pawTex, false);
    assets.matRimFlow = mk('rim', null, true); assets.matRimFrost = mk('rim', null, true); assets.matGlazeSheen = mk('sheen', null, true);
    if (assets.matDissolve) { this._v4.set(-1, rp.ringWidth, rp.softness, rp.dissolveStrength); assets.matDissolve.setProperty('ringParams', this._v4); }
    if (assets.matRingFrost) { this._v4.set(-1, rp.ringWidth, rp.softness, 0.62); assets.matRingFrost.setProperty('ringParams', this._v4); }
    if (assets.matRimFlow) { this._v4.set(0, rim.bandWidth, rim.flowSpeed, 0.92); assets.matRimFlow.setProperty('flowParams', this._v4); assets.matRimFlow.setProperty('secondaryColor', Color.WHITE); }
    if (assets.matRimFrost) { this._v4.set(0, rim.bandWidth, rim.flowSpeed * 0.85, 0.94); assets.matRimFrost.setProperty('flowParams', this._v4); assets.matRimFrost.setProperty('secondaryColor', Color.WHITE); }
    if (assets.matGlazeSheen) { this._v4.set(0.58, 0.22, 0.06, 0.82); assets.matGlazeSheen.setProperty('styleParams', this._v4); }
    this._applyLegacyFlagToMaterials(assets);
  }

  private _applyLegacyFlagToMaterials(assets: VfxThemeRuntimeAssets): void {
    const leg = this._legacyAdditiveMode ? 1.0 : 0.0, rp = assets.manifest.ringProfile;
    const setV = (m: Material | null, p: string, x: number, y: number, z: number, w: number): void => { if (m) { this._v4.set(x, y, z, w); m.setProperty(p, this._v4); } };
    setV(assets.matParticle, 'glowParams', 1.08, 0.36, 0.04, leg); setV(assets.matCatPaw, 'glowParams', 1.04, 0.24, 0.02, leg);
    setV(assets.matDissolve, 'styleParams', 0.0, 0.42, 0.18, leg); setV(assets.matRingFrost, 'styleParams', 1.0, 0.48, 0.16, leg);
    setV(assets.matLite, 'ringParams', -1, rp.ringWidth, rp.softness, leg);
    setV(assets.matRimFlow, 'styleParams', 0.0, 0.08, 0.35, leg); setV(assets.matRimFrost, 'styleParams', 1.0, 0.08, 0.42, leg);
    setV(assets.matGlazeSheen, 'sheenParams', -1.0, 0.24, 0.72, leg); this._applyLutToMaterials(assets);
  }
  private _applyLutToMaterials(assets: VfxThemeRuntimeAssets): void {
    const on = this._lutTex ? 1.0 : 0.0, lt = this._lutTex;
    const b = (m: Material | null, r0: number, r1: number, s: number): void => { if (!m) return; if (lt) m.setProperty('lutTexture', lt); this._v4.set(on, r0, r1, s); m.setProperty('lutParams', this._v4); };
    b(assets.matDissolve, 0.125, 0.375, 0.85); b(assets.matRingFrost, 0.125, 0.375, 0.88); b(assets.matRimFlow, 0.625, 0.375, 0.82); b(assets.matRimFrost, 0.625, 0.375, 0.85);
  }
}
