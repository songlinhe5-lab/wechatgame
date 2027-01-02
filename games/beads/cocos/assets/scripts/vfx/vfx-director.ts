/**
 * 《千面拼豆》GPU 原生光效导演组件（Cocos Creator 3.8.8 薄协调层）。
 * - 拆分加载器（vfx-theme-loader）与多池驱动器（vfx-pool-runner）；
 * - 新增 A/B 对照接口（setLegacyAdditiveMode）、三花店猫微彩蛋开关（setCatPawEasterEggEnabled）与珠面材质透传（setBeadStyle）；
 * - 相对导入无后缀；平台 API 仅经 globalThis 索引读取；确定性 LCG；100% 兼容 PowerupGpuFxHost。
 */

import { _decorator, Component, director, gfx, Node } from 'cc';

import {
  VFX_TIER_BUDGETS, type VfxEmitEvent, type VfxQualityTier, type VfxThemeId,
} from '../game/config/vfx-events';
import { resolveActiveVfxThemeId } from '../game/config/vfx-theme-manifest';
import {
  resolveStaticVfxTier, VfxQualityGovernor, type DeviceCapabilityProbe,
} from '../game/systems/vfx-quality-governor';
import {
  dispatchPowerupGpuFx, isVfxPowerupKind, type PowerupGpuFxHost,
} from './powerup-gpu-fx';
import { mapDesignToVfxLocal, VfxPoolRunner } from './vfx-pool-runner';
import { VfxThemeLoader } from './vfx-theme-loader';

export { mapDesignToVfxLocal };

const { ccclass } = _decorator; type AnyObj = Record<string, any>;
const VFX_STREAK_STORAGE_KEY = 'beads_vfx_downgrade_streak_v1';

export interface VfxDirectorHudStats {
  fps: number; p90Ms: number; drawCalls: number; activeParticles: number;
  poolInUse: number; poolCapacity: number; ribbonInUse: number; ringInUse: number;
  tier: VfxQualityTier; baseTier: VfxQualityTier;
  themeId: VfxThemeId; prewarmMs: number; prewarmed: boolean;
  downgradedThisLevel: boolean; rimFlowMuted: boolean;
  legacyAdditive: boolean; catPawEnabled: boolean; beadStyle: string;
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
function readDowngradeStreak(): number {
  try { const g = globalThis as AnyObj; const raw = typeof g['wx']?.getStorageSync === 'function' ? g['wx'].getStorageSync(VFX_STREAK_STORAGE_KEY) : g['localStorage']?.getItem(VFX_STREAK_STORAGE_KEY); const n = Number(raw); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; } catch { return 0; }
}
function saveDowngradeStreak(streak: number): void {
  try { const g = globalThis as AnyObj; const v = String(Math.max(0, Math.floor(streak))); if (typeof g['wx']?.setStorageSync === 'function') g['wx'].setStorageSync(VFX_STREAK_STORAGE_KEY, v); else g['localStorage']?.setItem(VFX_STREAK_STORAGE_KEY, v); } catch { /* noop */ }
}

@ccclass('BeadsVfxDirector')
export class BeadsVfxDirector extends Component {
  private _governor: VfxQualityGovernor | null = null;
  private readonly _loader = new VfxThemeLoader();
  private readonly _runner = new VfxPoolRunner();
  private _themeId: VfxThemeId = 'classic';
  private _designW = 750; private _designH = 1334; private _contentW = 750;
  private _timeScale = 1; private _paused = false; private _reduceMotion = false;
  private _prewarmed = false; private _prewarmMs = 0;
  private _nowMs = 0; private _fpsSmoothed = 60; private _rngState = 0x9e3779b9;
  private _boardLayer: Node | null = null; private _overlayLayer: Node | null = null;
  private _memWarnBound: (() => void) | null = null;
  private _powerupHost: PowerupGpuFxHost | null = null;
  private readonly _randBound: () => number = () => this._nextRand();

  get isReady(): boolean { return this._prewarmed; }
  get tier(): VfxQualityTier { return this._ensureGovernor().getMetrics(this._nowMs).tier; }
  get legacyAdditiveMode(): boolean { return this._loader.legacyAdditiveMode; }
  get catPawEasterEggEnabled(): boolean { return this._runner.catPawEasterEggEnabled; }
  get beadStyle(): string { return this._runner.beadStyle; }

  private readonly _hudStats: VfxDirectorHudStats = {
    fps: 60, p90Ms: 0, drawCalls: 0, activeParticles: 0, poolInUse: 0,
    poolCapacity: this._runner.totalCapacity, ribbonInUse: 0, ringInUse: 0,
    tier: 2, baseTier: 2, themeId: 'classic', prewarmMs: 0, prewarmed: false,
    downgradedThisLevel: false, rimFlowMuted: false,
    legacyAdditive: false, catPawEnabled: true, beadStyle: 'facet-4',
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
    this._runner.clearActiveSlots();
    this._loader.dispose();
  }

  prewarmTheme(themeId: VfxThemeId = this._themeId): Promise<void> {
    const startMs = Date.now();
    this._themeId = resolveActiveVfxThemeId(themeId);
    this._ensureLayersAndPools();
    return new Promise<void>((resolve) => {
      this._loader.loadTheme(this._themeId, (_assets, cancelled) => {
        if (!cancelled) {
          this._loader.mountPrewarm(this._overlayLayer, (root) => {
            this.scheduleOnce(() => { if (root && root.isValid) root.active = false; }, 0);
          });
          this._prewarmMs = Math.max(0, Date.now() - startMs);
          this._prewarmed = true;
        }
        resolve();
      }, () => this._runner.clearActiveSlots());
    });
  }

  switchTheme(themeId: VfxThemeId): Promise<void> { return this.prewarmTheme(themeId); }
  setTierOverride(tier: VfxQualityTier | null): void { this._ensureGovernor().setTierOverride(tier); }
  setTimeScale(scale: number): void { this._timeScale = Math.max(0.05, Math.min(2.0, scale)); }
  setDesignSize(w: number, h: number): void { if (w > 0 && w !== this._designW) this._designW = w; if (h > 0 && h !== this._designH) this._designH = h; }
  setContentWidth(w: number): void { if (w > 0 && w !== this._contentW) this._contentW = w; }
  setPaused(paused: boolean): void { this._paused = paused; }
  setReduceMotion(enabled: boolean): void { this._reduceMotion = enabled; this._ensureGovernor().setReduceMotion(enabled); }
  setLegacyAdditiveMode(enabled: boolean): void { this._loader.setLegacyAdditiveMode(enabled); }
  setCatPawEasterEggEnabled(enabled: boolean): void { this._runner.setCatPawEasterEggEnabled(enabled); }
  setBeadStyle(style: string): void { this._runner.setBeadStyle(style); }
  syncHourglassFreeze(remSec: number): void { this._runner.setHourglassFreeze(this._reduceMotion ? 0 : remSec); }
  resetForNewLevel(): void { const g = this._ensureGovernor(); g.resetForNewLevel(); saveDowngradeStreak(g.getMetrics(this._nowMs).historicalDowngradeStreak); this._runner.clearActiveSlots(); }
  fadeOutBoardMediumFx(fadeMs = 70): void { this._runner.fadeOutActive(fadeMs, false); }
  fadeOutForModal(fadeMs = 70): void { this._runner.fadeOutActive(fadeMs, true); }
  stepOnce(dtMs = 16.67): void { this._runner.tick(dtMs * this._timeScale, this._loader); }

  emit(ev: VfxEmitEvent, beadStyle?: string): boolean {
    if (beadStyle) this._runner.setBeadStyle(beadStyle);
    const requested = this._requestedParticleCount(ev);
    const frameDtMs = this._fpsSmoothed > 0 ? 1000 / this._fpsSmoothed : 16.67;
    const gov = this._ensureGovernor();
    const rimMuted = gov.isRimFlowMuted(this._nowMs);
    const decision = gov.decideEmit(ev.kind, this._nowMs, frameDtMs, this._runner.activeParticles, requested);
    if (!decision.allowed) return false;
    if (ev.kind === 'powerup-sweep' && isVfxPowerupKind(ev.powerupKind)) {
      return dispatchPowerupGpuFx(ev, this._ensurePowerupHost(), decision);
    }
    const quadOk = this._runner.spawnEventQuad(
      ev, this._designW, this._designH, requested,
      decision.emitScale, decision.useLiteRingShader, this._randBound, this._loader, this._reduceMotion,
      decision.skipSecondaryRing, rimMuted,
    );
    const shortBurst = VFX_TIER_BUDGETS[gov.getMetrics(this._nowMs).tier].victoryBurstShort;
    const psOk = this._runner.spawnParticleBurst(
      ev, this._designW, this._designH, decision.emitScale, shortBurst, this._loader,
    );
    return quadOk || psOk;
  }

  update(dt: number): void {
    const rawMs = dt * 1000;
    this._nowMs += rawMs;
    if (rawMs > 0) this._fpsSmoothed = this._fpsSmoothed * 0.9 + Math.min(120, 1000 / rawMs) * 0.1;
    this._ensureGovernor().recordFrameMs(rawMs);
    if (!this._paused) this._runner.tick(rawMs * this._timeScale, this._loader);
  }

  getHudStats(): VfxDirectorHudStats {
    const m = this._ensureGovernor().getMetrics(this._nowMs);
    const h = this._hudStats;
    h.fps = Math.round(this._fpsSmoothed);
    h.p90Ms = Math.round(m.p90Ms * 10) / 10;
    h.drawCalls = (director.root?.pipeline?.profiler as AnyObj | undefined)?.drawcall
      ?? (director.root?.device as AnyObj | undefined)?.numDrawCalls ?? 0;
    h.activeParticles = Math.min(this._runner.activeParticles, VFX_TIER_BUDGETS[m.tier].maxActiveParticles);
    h.poolInUse = this._runner.countInUse();
    h.poolCapacity = this._runner.totalCapacity;
    h.ribbonInUse = this._runner.getRibbonInUse();
    h.ringInUse = this._runner.getRingInUse();
    h.tier = m.tier; h.baseTier = m.baseTier;
    h.themeId = this._themeId; h.prewarmMs = this._prewarmMs; h.prewarmed = this._prewarmed;
    h.downgradedThisLevel = m.downgradedThisLevel; h.rimFlowMuted = m.rimFlowMuted;
    h.legacyAdditive = this._loader.legacyAdditiveMode;
    h.catPawEnabled = this._runner.catPawEasterEggEnabled;
    h.beadStyle = this._runner.beadStyle;
    return h;
  }

  private _ensureGovernor(): VfxQualityGovernor {
    if (!this._governor) { const streak = readDowngradeStreak(); const p = readDeviceProbe(); p.historicalDowngradeStreak = streak; this._governor = new VfxQualityGovernor(resolveStaticVfxTier(p, 'auto', false), false, streak); }
    return this._governor;
  }
  private _ensureLayersAndPools(): void {
    if (!this._boardLayer) { this._boardLayer = new Node('VfxLayer_Board'); this._boardLayer.layer = this.node.layer; this.node.addChild(this._boardLayer); }
    if (!this._overlayLayer) { this._overlayLayer = new Node('VfxLayer_Overlay'); this._overlayLayer.layer = this.node.layer; this.node.addChild(this._overlayLayer); }
    this._runner.ensurePools(this._boardLayer, this._overlayLayer, this._loader);
  }

  private _ensurePowerupHost(): PowerupGpuFxHost {
    if (!this._powerupHost) {
      const self = this;
      this._powerupHost = {
        get themeId() { return self._themeId; },
        get reduceMotion() { return self._reduceMotion; },
        get designW() { return self._designW; },
        get designH() { return self._designH; },
        get contentW() { return self._contentW > 0 ? self._contentW : self._designW; },
        get rimFlowMuted() { return self._ensureGovernor().isRimFlowMuted(self._nowMs); },
        get allowRimFlow() { return VFX_TIER_BUDGETS[self.tier].allowRimFlow && !self._reduceMotion; },
        nextRand: () => self._nextRand(),
        markFullscreenOverdraw: () => self._ensureGovernor().markFullscreenOverdraw(self._nowMs),
        spawnSlot: (spec) => self._runner.spawnPowerupSlot(spec, self._designW, self._designH, self._loader),
        spawnRibbonArc: (sx, sy, ex, ey, lift, dur, col, segs, w, delay, peakAlphaMul) =>
          self._runner.spawnRibbonArc(sx, sy, ex, ey, lift, dur, col, segs, w, delay, self._designW, self._designH, self._loader, 1, peakAlphaMul ?? 0.72),
        spawnParticlePreset: (presetKey, x, y, colorHex, emitScale) => {
          const shortBurst = VFX_TIER_BUDGETS[self._ensureGovernor().getMetrics(self._nowMs).tier].victoryBurstShort;
          return self._runner.spawnParticlePreset(presetKey, x, y, colorHex, emitScale, self._designW, self._designH, shortBurst, self._loader);
        },
      };
    }
    return this._powerupHost;
  }

  private _nextRand(): number {
    let x = this._rngState;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this._rngState = x >>> 0;
    return this._rngState / 4294967296;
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
