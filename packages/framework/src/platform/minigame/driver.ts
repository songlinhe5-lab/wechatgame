/**
 * Mini-game host driver contract (A1).
 *
 * Isolates raw mini-game SDK differences (wx / tt / my / ks / qg) into thin,
 * single-purpose drivers while sharing ad/audio/lifecycle/analytics orchestration
 * in `MiniGamePlatform`.
 */

import type { RawInterstitialAdInstance, RawRewardedAdInstance } from '../../core/ads/ad-service.js';
import type { CapsuleRect } from '../../core/game/game.js';
import type { HapticKind, ShareOptions } from '../../core/haptics.js';
import type {
  AnalyticsParams,
  HostErrorInfo,
  PlatformCapability,
  PlatformChannel,
} from '../../core/ports/index.js';
import type { Storage } from '../../core/save/storage.js';
import type { OpenDataProvider } from '../../core/opendata/provider.js';
import type { SynthInnerAudio } from '../audio-synth.js';
import type { FrameHandle } from '../platform.js';

export interface RawWindowMetrics {
  readonly windowWidth: number;
  readonly windowHeight: number;
  readonly pixelRatio: number;
  readonly safeAreaTop: number;
  readonly safeAreaBottom: number;
  readonly capsuleRect: CapsuleRect | null;
}

export interface RawMemoryMetrics {
  readonly usedJSHeapSize?: number;
  readonly totalJSHeapSize?: number;
}

export interface RawBannerAdStyle {
  left: number;
  top: number;
  width: number;
  height?: number;
}

export interface RawBannerAdResizeEvent {
  readonly width?: number;
  readonly height?: number;
}

export interface RawBannerAdInstance {
  style?: { left?: number; top?: number; width?: number; height?: number };
  show(): Promise<unknown> | void;
  hide(): void;
  destroy?(): void;
  onResize?(cb: (res: RawBannerAdResizeEvent) => void): void;
  offResize?(cb: (res: RawBannerAdResizeEvent) => void): void;
  onError?(cb: (err: { errMsg?: string; errCode?: number }) => void): void;
  offError?(cb: (err: { errMsg?: string; errCode?: number }) => void): void;
}

export interface MiniGameDriver {
  readonly channel: PlatformChannel;
  readonly capabilities: ReadonlySet<PlatformCapability>;
  readonly isAvailable: boolean;

  createStorage(): Storage;
  getWindowMetrics(): RawWindowMetrics;
  now(): number;
  requestFrame(callback: (dtMs: number) => void, onSampleDt?: (dtSec: number) => void): FrameHandle;
  getMemoryMetrics?(): RawMemoryMetrics | null;
  setPreferredFps?(fps: 30 | 60): void;

  createWebAudioContext?(): unknown;
  createInnerAudioContext?(): SynthInnerAudio | null;
  onFirstGesture?(cb: () => void): void;
  loadSubpackage?(name: string): Promise<boolean>;

  hasRewardedAdApi(): boolean;
  createRewardedVideoAd?(adUnitId: string): RawRewardedAdInstance | null;
  createInterstitialAd?(adUnitId: string): RawInterstitialAdInstance | null;
  createBannerAd?(adUnitId: string, style: RawBannerAdStyle): RawBannerAdInstance | null;

  share?(opts: ShareOptions): void;
  onPassiveShare?(cb: () => ShareOptions): void;
  showShareMenu?(): void;
  submitRankScore?(board: string, key: string, score: number): Promise<boolean>;
  createOpenDataProvider?(): OpenDataProvider | undefined;
  openCustomerService?(): Promise<boolean>;
  requestSubscribe?(templateIds: readonly string[]): Promise<Readonly<Record<string, boolean>>>;
  checkSidebarAvailable?(): Promise<boolean>;
  navigateToSidebar?(): Promise<boolean>;

  reportEvent?(event: string, params?: AnalyticsParams): void;
  onError?(cb: (err: HostErrorInfo) => void): () => void;
  onHide(cb: () => void): () => void;
  onShow(cb: () => void): () => void;
  onUpdateReady?(cb: () => void): () => void;
  applyUpdate?(): void;
  onMemoryWarning?(cb: () => void): () => void;
  getLaunchQuery(): Readonly<Record<string, string>>;

  httpGet?(url: string): Promise<unknown>;
  httpPost?(
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ): Promise<unknown>;
  createOffscreenCanvas?(width: number, height: number): unknown | null;
  haptic?(kind: HapticKind): void;
  login?(): Promise<string | null>;
  getRawHostApi?(): unknown;
}
