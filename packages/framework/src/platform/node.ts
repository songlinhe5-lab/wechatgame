/**
 * Node platform — used by unit tests, CI and the headless verification scripts.
 *
 * The clock is *manual* by default: `requestFrame` records the callback and
 * `pump(dtMs)` drives it. That makes any timing-dependent code deterministic in
 * tests instead of flaky.
 */

import { MemoryStorage, type Storage } from '../core/save/storage.js';
import { ProviderBackedAdService } from '../core/ads/ad-service.js';
import {
  NullAudioBackend,
  type AudioBackend,
  type AudioBackendOptions,
} from '../core/audio/audio.js';
import type { PlatformInfo } from '../core/game/game.js';
import {
  resolveBuildEnv,
  type AdService,
  type BuildEnv,
  type CloudPort,
  type PlatformConfig,
} from '../core/ports/index.js';
import { BasePlatform, type AdServiceHooks, type FrameHandle, type LogLevel, type ScreenSize } from './platform.js';
import { createCloudPortFromConfig } from './cloud/index.js';
import { MockRewardedAdProvider } from './rewarded-ad.js';

export class NodePlatform extends BasePlatform {
  readonly info: PlatformInfo = {
    name: 'node',
    isMiniGame: false,
    channel: 'node',
    capabilities: new Set(),
    safeAreaTop: 0,
    safeAreaBottom: 0,
    capsuleBottomDp: null,
    capsuleRectDp: null,
  };
  override readonly buildEnv: BuildEnv = resolveBuildEnv({ mode: 'dev' });

  private _pending: ((dtMs: number) => void) | null = null;
  private _lastFrameTime = 0;
  private _virtualTime = 0;

  constructor(
    private readonly _screen: ScreenSize = { width: 1280, height: 720, pixelRatio: 1 },
    private readonly _config: PlatformConfig = {},
  ) {
    super();
    this.buildEnv = resolveBuildEnv(_config.buildEnv);
  }

  now(): number {
    return this._virtualTime;
  }

  /** Advance the manual clock and run the pending frame callback. */
  pump(dtMs: number): boolean {
    this._virtualTime += dtMs;
    const cb = this._pending;
    this._pending = null;
    if (!cb) return false;
    cb(dtMs);
    return true;
  }

  /** True when a frame callback is waiting to run. */
  get hasPendingFrame(): boolean {
    return this._pending !== null;
  }

  createStorage(): Storage {
    return new MemoryStorage();
  }

  override createCloudPort(): CloudPort {
    return createCloudPortFromConfig(this._config, {
      channel: 'node',
      httpPost: (url, body, headers) => this.httpPost(url, body, headers),
      clock: () => this.wallClock(),
    });
  }

  /**
   * Node 永远静音：voice 表被**接受并忽略**。单测依赖 `NullAudioBackend.played`
   * 断言派发，不得触碰真时钟 / 真 `AudioContext`（ADR-0013）。
   */
  createAudioBackend(_options?: AudioBackendOptions): AudioBackend {
    return new NullAudioBackend();
  }

  override createRewardedAdProvider() {
    return new MockRewardedAdProvider(null);
  }

  override createAdService(_hooks?: AdServiceHooks): AdService {
    return new ProviderBackedAdService(this.createRewardedAdProvider(), false);
  }

  getScreenSize(): ScreenSize {
    return this._screen;
  }

  requestFrame(callback: (dtMs: number) => void): FrameHandle {
    this._pending = callback;
    if (this._lastFrameTime === 0) this._lastFrameTime = this._virtualTime;
    return {
      cancel: () => {
        if (this._pending === callback) this._pending = null;
      },
    };
  }

  /** Silent in tests — the CI output stays readable. */
  override log(_level: LogLevel, _message: string, ..._args: unknown[]): void { }

  httpGet(url: string): Promise<unknown> {
    const g = globalThis as unknown as { fetch?: (u: string | URL, init?: unknown) => Promise<{ json(): Promise<unknown> }> };
    if (typeof g.fetch !== 'function') {
      return Promise.reject(new Error('[platform] fetch unavailable (Node <18 without global fetch)'));
    }
    return g.fetch(url).then((r) => r.json());
  }

  httpPost(
    url: string,
    body: unknown,
    headers: Readonly<Record<string, string>> = {},
  ): Promise<unknown> {
    const g = globalThis as unknown as {
      fetch?: (
        u: string | URL,
        init?: { method?: string; headers?: Record<string, string>; body?: string },
      ) => Promise<{ json(): Promise<unknown> }>;
    };
    if (typeof g.fetch !== 'function') {
      return Promise.reject(new Error('[platform] fetch unavailable (Node <18 without global fetch)'));
    }
    return g
      .fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      })
      .then((r) => (typeof r.json === 'function' ? r.json() : null));
  }

  setPreferredFps(_fps: 30 | 60): void { /* noop */ }

  getPerformance(): { fps: number | null; heapBytesUsed: number | null; heapBytesTotal: number | null; clampedFrames: number; ticks: number; loopTimeSeconds: number; targetFps: 30 | 60; frameBudgetMiss: boolean } {
    return {
      fps: null,
      heapBytesUsed: null,
      heapBytesTotal: null,
      clampedFrames: this._loopClampedFrames,
      ticks: this._loopTicks,
      loopTimeSeconds: this._loopTimeSeconds,
      targetFps: this._targetFps,
      frameBudgetMiss: false,
    };
  }
}
