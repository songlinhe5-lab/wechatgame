/**
 * Shared MiniGamePlatform orchestrator (A1).
 *
 * Wraps any `MiniGameDriver` (WeChat, Douyin, Alipay, etc.) into the unified
 * `Platform` + capability ports contract so upper layers see zero channel code.
 */

import { DefaultAdService } from '../../core/ads/ad-service.js';
import {
  NullAudioBackend,
  type AudioBackend,
  type AudioBackendOptions,
  type AudioVoices,
} from '../../core/audio/audio.js';
import type { PlatformInfo } from '../../core/game/game.js';
import type { HapticKind, ShareOptions } from '../../core/haptics.js';
import type { OpenDataProvider } from '../../core/opendata/provider.js';
import { computeFps, type PerformanceSnapshot } from '../../core/performance/performance.js';
import {
  resolveBuildEnv,
  type AdService,
  type AnalyticsParams,
  type AnalyticsPort,
  type BuildEnv,
  type CloudPort,
  type HostErrorInfo,
  type HostLifecyclePort,
  type PlatformConfig,
  type SocialPort,
} from '../../core/ports/index.js';
import type { Storage } from '../../core/save/storage.js';
import { SynthAudioBackend, type SynthContext } from '../audio-synth.js';
import { createCloudPortFromConfig } from '../cloud/index.js';
import { BasePlatform, type AdServiceHooks, type FrameHandle, type ScreenSize } from '../platform.js';
import { MiniGameBannerAdPort, NoopBannerAdPort, type BannerAdPort } from './banner-ad.js';
import type { MiniGameDriver } from './driver.js';

/**
 * Pick deduplicated subpackage names referenced by `subpackages/<name>/...` in `AudioVoices`.
 */
export function subpackageNamesOf(voices?: AudioVoices): string[] {
  if (!voices) return [];
  const out = new Set<string>();
  for (const v of Object.values(voices)) {
    const m = /^subpackages\/([^/]+)\//.exec(v.assetFile ?? '');
    if (m) out.add(m[1]!);
  }
  return Array.from(out);
}

/** Shared platform implementation for all mini-game channels. */
export class MiniGamePlatform extends BasePlatform {
  readonly info: PlatformInfo;
  override readonly buildEnv: BuildEnv;

  protected readonly _driver: MiniGameDriver;
  protected readonly _config: PlatformConfig;
  private readonly _updateReadyCbs: Array<() => void> = [];
  private readonly _memoryWarningCbs: Array<() => void> = [];
  private _passiveShare: ShareOptions;
  private _lifecycleHooksWired = false;
  private _activeAudioBackend: SynthAudioBackend | null = null;

  constructor(driver: MiniGameDriver, config: PlatformConfig = {}) {
    super();
    this._driver = driver;
    this._config = config;
    this.buildEnv = resolveBuildEnv(config.buildEnv);
    this._passiveShare = config.defaultShare ?? {};

    const metrics = driver.getWindowMetrics();
    this.info = {
      name: 'weapp',
      isMiniGame: true,
      channel: driver.channel,
      capabilities: driver.capabilities,
      rewardedAdConfigured: driver.hasRewardedAdApi(),
      safeAreaTop: metrics.safeAreaTop,
      safeAreaBottom: metrics.safeAreaBottom,
      capsuleBottomDp: metrics.capsuleRect?.bottom ?? null,
      capsuleRectDp: metrics.capsuleRect,
    };

    if (driver.isAvailable) {
      driver.setPreferredFps?.(60);
      driver.showShareMenu?.();
      driver.onPassiveShare?.(() => this._passiveShare);
      this._wireLifecycleHooks();
    }
  }

  private _wireLifecycleHooks(): void {
    if (this._lifecycleHooksWired) return;
    this._lifecycleHooksWired = true;

    this._driver.onUpdateReady?.(() => {
      this.log('info', '[update] ready — firing callbacks');
      const snapshot = this._updateReadyCbs.slice();
      for (let i = 0; i < snapshot.length; i += 1) snapshot[i]!();
    });

    this._driver.onMemoryWarning?.(() => {
      this.log('warn', `[memory] warning — firing ${this._memoryWarningCbs.length} subscriber(s)`);
      const snapshot = this._memoryWarningCbs.slice();
      for (let i = 0; i < snapshot.length; i += 1) snapshot[i]!();
    });
  }

  onUpdateReady(callback: () => void): () => void {
    this._updateReadyCbs.push(callback);
    return () => {
      const idx = this._updateReadyCbs.indexOf(callback);
      if (idx >= 0) this._updateReadyCbs.splice(idx, 1);
    };
  }

  applyUpdate(): void {
    try {
      this._driver.applyUpdate?.();
    } catch (e) {
      this.log('warn', `[update] applyUpdate threw: ${e}`);
    }
  }

  onMemoryWarning(callback: () => void): () => void {
    this._memoryWarningCbs.push(callback);
    return () => {
      const idx = this._memoryWarningCbs.indexOf(callback);
      if (idx >= 0) this._memoryWarningCbs.splice(idx, 1);
    };
  }

  httpGet(url: string): Promise<unknown> {
    if (!this._driver.httpGet) {
      return Promise.reject(new Error(`[${this._driver.channel}] httpGet unavailable`));
    }
    return this._driver.httpGet(url);
  }

  httpPost(
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ): Promise<unknown> {
    if (!this._driver.httpPost) {
      return Promise.reject(new Error(`[${this._driver.channel}] httpPost unavailable`));
    }
    return this._driver.httpPost(url, body, headers);
  }

  setPreferredFps(fps: 30 | 60): void {
    this._targetFps = fps;
    this._driver.setPreferredFps?.(fps);
  }

  getPerformance(): PerformanceSnapshot {
    const fps = computeFps(this._frameDeltas);
    const mem = this._driver.getMemoryMetrics?.() ?? null;
    return {
      fps: fps > 0 ? fps : null,
      heapBytesUsed: mem?.usedJSHeapSize ?? null,
      heapBytesTotal: mem?.totalJSHeapSize ?? null,
      clampedFrames: this._loopClampedFrames,
      ticks: this._loopTicks,
      loopTimeSeconds: this._loopTimeSeconds,
      targetFps: this._targetFps,
      frameBudgetMiss: fps > 0 && fps < this._targetFps * 0.9,
    };
  }

  now(): number {
    return this._driver.now();
  }

  createStorage(): Storage {
    return this._config.storage ?? this._driver.createStorage();
  }

  createAudioBackend(options?: AudioBackendOptions): AudioBackend {
    const voices = options?.voices;
    if (!this._driver.isAvailable || !voices || !this._driver.capabilities.has('web-audio')) {
      this.log('warn', `[audio] ${this._driver.channel} 无 WebAudio 或无 voice 表 ⇒ 静音`);
      return new NullAudioBackend();
    }
    const backend = new SynthAudioBackend(
      () => this._driver.createWebAudioContext?.() as SynthContext,
      voices,
      { warn: (message) => this.log('warn', `[audio] ${message}`) },
      (src) => {
        const inner = this._driver.createInnerAudioContext?.() ?? null;
        if (inner) inner.src = src;
        return inner;
      },
    );
    this._activeAudioBackend = backend;

    const subpackages = subpackageNamesOf(voices);
    for (let i = 0; i < subpackages.length; i += 1) {
      const name = subpackages[i]!;
      void this._driver.loadSubpackage?.(name).then((ok) => {
        if (!ok) {
          this.log('warn', `[audio] 分包 \`${name}\` 预载失败 ⇒ BGM 将回退合成路线`);
        }
      });
    }

    this._driver.onFirstGesture?.(() => backend.unlock());
    this._driver.onHide(() => backend.suspend());
    this._driver.onShow(() => backend.resume());
    return backend;
  }

  override createAdService(hooks: AdServiceHooks = {}): AdService {
    const suspendAudio = hooks.suspendAudio ?? (() => this._activeAudioBackend?.suspend());
    const resumeAudio = hooks.resumeAudio ?? (() => this._activeAudioBackend?.resume());

    return new DefaultAdService({
      resolveAdUnitId: (placement) =>
        this._config.adUnitIds?.[placement] ?? this._config.defaultAdUnitId,
      resolveInterstitialAdUnitId: (placement) =>
        this._config.interstitialAdUnitIds?.[placement],
      createRewardedAd: (adUnitId) => this._driver.createRewardedVideoAd?.(adUnitId) ?? null,
      createInterstitialAd: (adUnitId) => this._driver.createInterstitialAd?.(adUnitId) ?? null,
      onBeforeShow: suspendAudio,
      onAfterShow: resumeAudio,
      analytics: hooks.analytics,
    });
  }

  /** Thin banner port; hosts without an ad unit id or banner API degrade to Noop. */
  createBannerAdPort(adUnitId?: string): BannerAdPort {
    const id = typeof adUnitId === 'string' ? adUnitId.trim() : '';
    if (!id || typeof this._driver.createBannerAd !== 'function') {
      return new NoopBannerAdPort();
    }
    return new MiniGameBannerAdPort(this._driver, id);
  }

  override createAnalyticsPort(): AnalyticsPort {
    return {
      track: (event: string, params?: AnalyticsParams) => {
        this._driver.reportEvent?.(event, params);
      },
      reportError: (error: Error | string, context?: AnalyticsParams) => {
        const msg = error instanceof Error ? error.message : error;
        this._driver.reportEvent?.('app_error', {
          message: msg.slice(0, 120),
          ...(context ?? {}),
        });
      },
    };
  }

  override createCloudPort(): CloudPort {
    return createCloudPortFromConfig(this._config, {
      channel: this._driver.channel,
      rawHostApi: this._driver.getRawHostApi?.(),
      login: this._driver.login ? () => this._driver.login!() : undefined,
      httpPost: this._driver.httpPost
        ? (url, body, headers) => this._driver.httpPost!(url, body, headers)
        : undefined,
      clock: () => this.wallClock(),
    });
  }

  /** Driver-provided open-data bridge; hosts without one degrade to Noop. */
  override createOpenDataProvider(): OpenDataProvider {
    return this._driver.createOpenDataProvider?.() ?? super.createOpenDataProvider();
  }

  override createSocialPort(): SocialPort {
    const openData = this.createOpenDataProvider();
    return {
      share: (opts?: ShareOptions) => this.share(opts),
      setPassiveShare: (opts: ShareOptions) => {
        this._passiveShare = opts;
      },
      openData,
      submitRankScore: (board: string, key: string, score: number) =>
        this._driver.submitRankScore?.(board, key, score) ?? Promise.resolve(false),
      openCustomerService: () =>
        this._driver.openCustomerService?.() ?? Promise.resolve(false),
      requestSubscribe: (templateIds: readonly string[]) =>
        this._driver.requestSubscribe?.(templateIds) ?? Promise.resolve({}),
      checkSidebarAvailable: () =>
        this._driver.checkSidebarAvailable?.() ?? Promise.resolve(false),
      navigateToSidebar: () =>
        this._driver.navigateToSidebar?.() ?? Promise.resolve(false),
    };
  }

  override createLifecyclePort(): HostLifecyclePort {
    return {
      onUpdateReady: (cb: () => void) => this.onUpdateReady(cb),
      applyUpdate: () => this.applyUpdate(),
      onMemoryWarning: (cb: () => void) => this.onMemoryWarning(cb),
      setPreferredFps: (fps: 30 | 60) => this.setPreferredFps(fps),
      getLaunchQuery: () => this.getLaunchQuery(),
      onError: (cb: (err: HostErrorInfo) => void) =>
        this._driver.onError?.(cb) ?? (() => {}),
    };
  }

  override getLaunchQuery(): Readonly<Record<string, string>> {
    return this._driver.getLaunchQuery();
  }

  override createOffscreenCanvas(width: number, height: number): unknown | null {
    return this._driver.createOffscreenCanvas?.(width, height) ?? null;
  }

  override loadSubpackage(name: string): Promise<boolean> {
    return this._driver.loadSubpackage?.(name) ?? Promise.resolve(false);
  }

  haptic(kind: HapticKind): void {
    this._driver.haptic?.(kind);
  }

  share(opts: ShareOptions = {}): void {
    this._driver.share?.(opts);
  }

  getScreenSize(): ScreenSize {
    const m = this._driver.getWindowMetrics();
    return {
      width: m.windowWidth,
      height: m.windowHeight,
      pixelRatio: m.pixelRatio,
    };
  }

  requestFrame(callback: (dtMs: number) => void): FrameHandle {
    return this._driver.requestFrame(callback, (dtSec) => this._recordFrame(dtSec));
  }

  override onHide(callback: () => void): () => void {
    return this._driver.onHide(callback);
  }

  override onShow(callback: () => void): () => void {
    return this._driver.onShow(callback);
  }
}
