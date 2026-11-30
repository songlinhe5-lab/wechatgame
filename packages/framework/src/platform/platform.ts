/**
 * Platform abstraction.
 *
 * Everything that differs between *browser*, *WeChat mini-game* and *Node
 * (tests)* lives behind this interface: clocks, storage, frame callbacks,
 * audio backend, screen metrics and lifecycle events. The core and the game
 * logic depend only on this interface, so 95% of the codebase is testable in
 * Node with no DOM and no `wx` global.
 *
 * See docs/architecture/architecture.md → "platform layer".
 */

import type { HapticKind, ShareOptions } from '../core/haptics.js';
import type { Storage } from '../core/save/storage.js';
import type { AudioBackend, AudioBackendOptions } from '../core/audio/audio.js';
import type { AssetProvider, PlatformInfo } from '../core/game/game.js';
import { NullAssetProvider } from '../core/game/game.js';
import type { RewardedAdProvider } from '../core/ads/rewarded-ad.js';
import { NoopRewardedAdProvider } from './rewarded-ad.js';
import type { OpenDataProvider } from '../core/opendata/provider.js';
import { NoopOpenDataProvider } from '../core/opendata/provider.js';
import {
  NullAdService,
  NullAnalyticsPort,
  NullCloudPort,
  NullHostLifecyclePort,
  NullSocialPort,
  type AdService,
  type AnalyticsPort,
  type BuildEnv,
  type CloudPort,
  type HostLifecyclePort,
  type SocialPort,
} from '../core/ports/index.js';
import type {
  AdServiceHooks,
  FrameHandle,
  LogLevel,
  Platform,
  ScreenSize,
} from '../contracts/platform.js';

/**
 * Re-export core/L0 types so consumers importing from the platform barrel still see them.
 */
export type {
  AdServiceHooks,
  FrameHandle,
  HapticKind,
  LogLevel,
  Platform,
  ScreenSize,
  ShareOptions,
};

/** Shared plumbing for concrete platforms. */
export abstract class BasePlatform implements Platform {
  abstract readonly info: PlatformInfo;
  readonly buildEnv?: BuildEnv;
  private readonly _assetProvider = new NullAssetProvider();

  /** Sliding window of recent frame deltas (seconds) — shared for FPS rolling avg. */
  protected readonly _frameDeltas: number[] = [];
  protected readonly _fpsWindowMax = 60;
  protected _targetFps: 30 | 60 = 60;

  /** Called by requestFrame impls each render frame — feeds FPS rolling window. */
  protected _recordFrame(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    this._frameDeltas.push(deltaSeconds);
    if (this._frameDeltas.length > this._fpsWindowMax) {
      this._frameDeltas.shift();
    }
  }

  /** Cached loop counters — pushed by App after each advance(). */
  protected _loopTicks = 0;
  protected _loopTimeSeconds = 0;
  protected _loopClampedFrames = 0;

  _feedLoopStats(ticks: number, timeSeconds: number, clampedFrames: number): void {
    this._loopTicks = ticks;
    this._loopTimeSeconds = timeSeconds;
    this._loopClampedFrames = clampedFrames;
  }

  abstract now(): number;
  abstract createStorage(): Storage;
  abstract createAudioBackend(options?: AudioBackendOptions): AudioBackend;
  abstract getScreenSize(): ScreenSize;
  abstract requestFrame(callback: (dtMs: number) => void): FrameHandle;

  wallClock(): number {
    return Date.now();
  }

  /** Override to supply textures/atlases. Default is empty. */
  createAssetProvider(): AssetProvider {
    return this._assetProvider;
  }

  /** Default: never awards. Concrete hosts override with Mock or a weapp wrapper. */
  createRewardedAdProvider(): RewardedAdProvider {
    return new NoopRewardedAdProvider();
  }

  /** Default: accepts messages and delivers nothing (S-5 wires the real weapp host). */
  createOpenDataProvider(): OpenDataProvider {
    return new NoopOpenDataProvider();
  }

  createAdService(_hooks?: AdServiceHooks): AdService {
    return new NullAdService();
  }

  createAnalyticsPort(): AnalyticsPort {
    return new NullAnalyticsPort();
  }

  createCloudPort(): CloudPort {
    return new NullCloudPort();
  }

  createSocialPort(): SocialPort {
    return new NullSocialPort();
  }

  createLifecyclePort(): HostLifecyclePort {
    return new NullHostLifecyclePort();
  }

  getLaunchQuery(): Readonly<Record<string, string>> {
    return {};
  }

  createOffscreenCanvas(_width: number, _height: number): unknown | null {
    return null;
  }

  loadSubpackage(_name: string): Promise<boolean> {
    return Promise.resolve(false);
  }

  onHide(_callback: () => void): () => void {
    return () => { };
  }

  onShow(_callback: () => void): () => void {
    return () => { };
  }

  log(level: LogLevel, message: string, ...args: unknown[]): void {
    const prefix = `[${this.info.name}]`;
    switch (level) {
      case 'error':
        console.error(prefix, message, ...args);
        break;
      case 'warn':
        console.warn(prefix, message, ...args);
        break;
      case 'debug':
        // Keep debug quiet in production; adapters can override.
        break;
      default:
        console.log(prefix, message, ...args);
    }
  }
}
