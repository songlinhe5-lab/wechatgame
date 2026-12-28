/**
 * 《千面拼豆》GPU 光效主题资源加载器与 2×2 合图切片器（Cocos Creator 3.8.8 壳层）。
 * - 负责加载 vfx-common 公共 Shader + 主题 Bundle（theme-manifest.json / atlas_256 / 6×.plist）；
 * - 将 256×256 合图零拷贝切分为 4 个共享 Texture2D 的 SpriteFrame（保 1 DrawCall 合批）；
 * - 统一以 ringParams.x = -1.0 初始化扩散环材质，启用顶点色单实例进度，避免多环互相覆写。
 */

import {
  assetManager, Color, EffectAsset, ImageAsset, JsonAsset, Material, Node,
  ParticleAsset, Rect, settings, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec4,
} from 'cc';

import type { VfxThemeId } from '../game/config/vfx-events';
import {
  getDefaultVfxThemeManifest, validateVfxThemeManifest, VFX_ATLAS_QUADRANTS,
  VFX_PARTICLE_PRESET_KEYS, type VfxAtlasQuadrant, type VfxParticlePresetKey,
  type VfxThemeManifest,
} from '../game/config/vfx-theme-manifest';

type AnyObj = Record<string, any>;
export type VfxSlotMatKind = 'ring' | 'rim' | 'particle';

export interface VfxThemeRuntimeAssets {
  manifest: VfxThemeManifest;
  quadrants: Record<VfxAtlasQuadrant, SpriteFrame>;
  ringFrame: SpriteFrame;
  rectFrame: SpriteFrame;
  presets: Partial<Record<VfxParticlePresetKey, ParticleAsset>>;
  matDissolve: Material | null;
  matLite: Material | null;
  matParticle: Material | null;
  matRimFlow: Material | null;
}

const COMMON_EFFECTS: readonly { key: 'dissolve' | 'lite' | 'particle' | 'rim'; path: string }[] = [
  { key: 'dissolve', path: 'effects/vfx-ring-dissolve' },
  { key: 'lite', path: 'effects/vfx-ring-lite' },
  { key: 'particle', path: 'effects/vfx-particle-add' },
  { key: 'rim', path: 'effects/vfx-rim-flow' },
];

function createTexFrame(size: number, data: Uint8Array): SpriteFrame {
  const tex = new Texture2D();
  tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(data);
  const sf = new SpriteFrame(); sf.texture = tex; return sf;
}
function createSoftDotFrame(): SpriteFrame {
  const size = 32, half = 16, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const t = Math.max(0, 1 - Math.hypot((x + 0.5 - half) / half, (y + 0.5 - half) / half));
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(t * t * 255);
  }
  return createTexFrame(size, data);
}
function createHollowRingFrame(): SpriteFrame {
  const size = 64, half = 32, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const band = Math.max(0, 1 - Math.abs(Math.hypot((x + 0.5 - half) / half, (y + 0.5 - half) / half) - 0.8) / 0.14);
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(band * band * 255);
  }
  return createTexFrame(size, data);
}
function createRectBorderFrame(): SpriteFrame {
  const size = 64, half = 32, b = 0.72, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const ax = Math.abs((x + 0.5 - half) / half), ay = Math.abs((y + 0.5 - half) / half);
    const sdf = Math.hypot(Math.max(ax - b, 0), Math.max(ay - b, 0)) + Math.min(Math.max(ax - b, ay - b), 0) - 0.18;
    const band = Math.max(0, 1 - Math.abs(sdf) / 0.09);
    const idx = (y * size + x) * 4;
    data[idx] = data[idx + 1] = data[idx + 2] = 255; data[idx + 3] = Math.round(band * band * 255);
  }
  return createTexFrame(size, data);
}

function sliceAtlasQuadrants(tex: Texture2D, fallback: SpriteFrame): Record<VfxAtlasQuadrant, SpriteFrame> {
  const keys: readonly VfxAtlasQuadrant[] = ['softGlow', 'primarySprite', 'secondarySprite', 'sparkle'];
  const out = {} as Record<VfxAtlasQuadrant, SpriteFrame>;
  for (let i = 0; i < keys.length; i++) {
    const q = keys[i];
    const r = VFX_ATLAS_QUADRANTS[q];
    if (tex.width >= r.x + r.w && tex.height >= r.y + r.h) {
      const sf = new SpriteFrame();
      sf.texture = tex;
      sf.rect = new Rect(r.x, r.y, r.w, r.h);
      sf.originalSize = new Size(r.w, r.h);
      out[q] = sf;
    } else {
      out[q] = fallback;
    }
  }
  return out;
}

function hexToColor(hex: string): Color {
  const c = hex && hex.charAt(0) === '#' ? hex.slice(1) : hex;
  if (c && c.length === 6) {
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return new Color(r, g, b, 255);
  }
  return new Color(255, 224, 150, 255);
}

function isBundleRegistered(bundleName: string): boolean {
  if (assetManager.bundles.get(bundleName)) return true;
  const projectBundles = settings.querySettings('assets', 'projectBundles') as string[] | undefined;
  return Array.isArray(projectBundles) && projectBundles.indexOf(bundleName) >= 0;
}

export class VfxThemeLoader {
  private _softDot: SpriteFrame | null = null;
  private _ringFrame: SpriteFrame | null = null;
  private _rectFrame: SpriteFrame | null = null;
  private _noiseTex: Texture2D | null = null;
  private _effectsLoaded = false;
  private readonly _effects: Record<string, EffectAsset | null> = {};
  private _prewarmRoot: Node | null = null;
  private readonly _ringVec = new Vec4(-1, 0.14, 0.08, 0.45);
  private readonly _rimVec = new Vec4(0, 0.06, 0.28, 0.9);
  private _assets: VfxThemeRuntimeAssets | null = null;

  ensureAssets(themeId: VfxThemeId = 'classic'): VfxThemeRuntimeAssets {
    if (!this._softDot) this._softDot = createSoftDotFrame();
    if (!this._ringFrame) this._ringFrame = createHollowRingFrame();
    if (!this._rectFrame) this._rectFrame = createRectBorderFrame();
    if (!this._assets) {
      const dot = this._softDot;
      this._assets = {
        manifest: getDefaultVfxThemeManifest(themeId),
        quadrants: { softGlow: dot, primarySprite: dot, secondarySprite: dot, sparkle: dot },
        ringFrame: this._ringFrame,
        rectFrame: this._rectFrame,
        presets: {},
        matDissolve: null, matLite: null, matParticle: null, matRimFlow: null,
      };
    }
    return this._assets;
  }

  selectMaterial(matKind: VfxSlotMatKind, useLite: boolean): Material | null {
    const a = this._assets;
    if (!a) return null;
    if (matKind === 'ring') return useLite ? a.matLite : a.matDissolve;
    return matKind === 'rim' ? a.matRimFlow : a.matParticle;
  }

  frameForMatKind(matKind: VfxSlotMatKind): SpriteFrame {
    const a = this.ensureAssets();
    if (matKind === 'ring') return a.ringFrame;
    if (matKind === 'rim') return a.rectFrame;
    return a.quadrants.softGlow;
  }

  loadTheme(themeId: VfxThemeId, onDone: (assets: VfxThemeRuntimeAssets) => void): void {
    const assets = this.ensureAssets(themeId);
    assets.manifest = getDefaultVfxThemeManifest(themeId);
    assets.presets = {};
    this._ensureCommonLoaded(() => {
      this._rebuildMaterials(assets, (this._softDot?.texture as Texture2D | null) ?? null);
      const bundleName = assets.manifest.bundleName;
      if (!isBundleRegistered(bundleName)) { onDone(assets); return; }
      assetManager.loadBundle(bundleName, (err, bundle) => {
        if (err || !bundle) { onDone(assets); return; }
        this._loadThemeBundleContent(bundle, assets, () => onDone(assets));
      });
    });
  }

  mountPrewarm(overlayLayer: Node | null, scheduleHide: (root: Node) => void): void {
    const a = this._assets;
    if (!overlayLayer || !a) return;
    if (!this._prewarmRoot) {
      this._prewarmRoot = new Node('VfxPrewarm_1x1');
      this._prewarmRoot.layer = overlayLayer.layer;
      this._prewarmRoot.setPosition(-2000, -2000, 0);
      overlayLayer.addChild(this._prewarmRoot);
    }
    this._mountQuad('PW_Dissolve', a.matDissolve, 0);
    this._mountQuad('PW_Lite', a.matLite, 2);
    this._mountQuad('PW_Particle', a.matParticle, 4);
    this._mountQuad('PW_RimFlow', a.matRimFlow, 6);
    this._prewarmRoot.active = true;
    scheduleHide(this._prewarmRoot);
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
      bundle.load('textures/noise_perlin_128', Texture2D, (nErr: unknown, tex: Texture2D) => {
        if (!nErr && tex) this._noiseTex = tex;
        tick();
      });
      for (let i = 0; i < COMMON_EFFECTS.length; i++) {
        const def = COMMON_EFFECTS[i];
        bundle.load(def.path, EffectAsset, (eErr: unknown, eff: EffectAsset) => {
          if (!eErr && eff) this._effects[def.key] = eff;
          tick();
        });
      }
    });
  }

  private _loadThemeBundleContent(bundle: AnyObj, assets: VfxThemeRuntimeAssets, done: () => void): void {
    bundle.load('theme-manifest', JsonAsset, (mErr: unknown, jsonAsset: JsonAsset) => {
      if (!mErr && jsonAsset && jsonAsset.json) {
        const check = validateVfxThemeManifest(jsonAsset.json);
        if (check.ok) assets.manifest = check.value;
      }
      let pending = 1 + VFX_PARTICLE_PRESET_KEYS.length;
      const tick = (): void => { if (--pending <= 0) done(); };
      bundle.load(assets.manifest.atlasPath, ImageAsset, (aErr: unknown, img: ImageAsset) => {
        if (!aErr && img && this._softDot) {
          const tex = new Texture2D(); tex.image = img;
          assets.quadrants = sliceAtlasQuadrants(tex, this._softDot);
          this._rebuildMaterials(assets, tex);
        }
        tick();
      });
      for (let i = 0; i < VFX_PARTICLE_PRESET_KEYS.length; i++) {
        const key = VFX_PARTICLE_PRESET_KEYS[i];
        const path = assets.manifest.presets[key].plistPath;
        bundle.load(path, ParticleAsset, (pErr: unknown, pa: ParticleAsset) => {
          if (!pErr && pa) assets.presets[key] = pa;
          tick();
        });
      }
    });
  }

  private _rebuildMaterials(assets: VfxThemeRuntimeAssets, mainTex: Texture2D | null): void {
    const rp = assets.manifest.ringProfile, rim = assets.manifest.rimProfile;
    const initMat = (key: string, tex: Texture2D | null, noise: boolean): Material | null => {
      const eff = this._effects[key]; if (!eff) return null;
      const mat = new Material(); mat.initialize({ effectAsset: eff });
      if (tex) mat.setProperty('mainTexture', tex);
      if (noise && this._noiseTex) mat.setProperty('noiseTexture', this._noiseTex);
      return mat;
    };
    assets.matDissolve = initMat('dissolve', mainTex, true);
    assets.matLite = initMat('lite', null, false);
    assets.matParticle = initMat('particle', mainTex, false);
    assets.matRimFlow = initMat('rim', null, true);
    if (assets.matDissolve) {
      this._ringVec.set(-1, rp.ringWidth, rp.softness, rp.dissolveStrength);
      assets.matDissolve.setProperty('ringParams', this._ringVec);
      assets.matDissolve.setProperty('tintColor', hexToColor(rp.tintHex));
    }
    if (assets.matLite) {
      this._ringVec.set(-1, rp.ringWidth, rp.softness, 1.0);
      assets.matLite.setProperty('ringParams', this._ringVec);
      assets.matLite.setProperty('tintColor', hexToColor(rp.tintHex));
    }
    if (assets.matRimFlow) {
      this._rimVec.set(0, rim.bandWidth, rim.flowSpeed, 0.9);
      assets.matRimFlow.setProperty('flowParams', this._rimVec);
      assets.matRimFlow.setProperty('tintColor', hexToColor(rim.tintHex));
      assets.matRimFlow.setProperty('secondaryColor', hexToColor(rim.secondaryHex));
    }
  }
}
