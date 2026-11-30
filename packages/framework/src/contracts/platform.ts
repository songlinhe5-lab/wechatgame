/**
 * @frozen-contract ADR-0040
 * L0 Core Contracts — platform channels, capability ports, and host configuration.
 */

import type { CapsuleRect, ShareOptions, Storage } from './primitives.js';

export type PlatformChannel =
  | 'wechat'
  | 'douyin'
  | 'alipay'
  | 'kuaishou'
  | 'qq'
  | 'huawei'
  | 'web'
  | 'node'
  | 'unknown';

export type PlatformCapability =
  | 'rewarded-ad'
  | 'interstitial-ad'
  | 'banner-ad'
  | 'custom-ad'
  | 'share'
  | 'open-data-rank'
  | 'direct-rank'
  | 'sidebar-revisit'
  | 'game-recorder'
  | 'game-club'
  | 'customer-service'
  | 'subscribe-message'
  | 'shortcut'
  | 'ota-update'
  | 'memory-warning'
  | 'haptics'
  | 'cloud-sync'
  | 'cloud-function'
  | 'cloud-storage'
  | 'subpackage'
  | 'web-audio'
  | 'inner-audio';

export type BuildMode = 'dev' | 'staging' | 'release';

export interface BuildEnv {
  readonly mode: BuildMode;
  readonly version?: string;
  readonly debugAllowed: boolean;
}

export type BackendMode = 'local' | 'wechat-cloud' | 'douyin-cloud' | 'http';

export interface BackendConfig {
  readonly mode: BackendMode;
  readonly envId?: string;
  readonly serviceId?: string;
  readonly gatewayFunction?: string;
  readonly endpoint?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly directDb?: boolean;
}

export interface PlatformConfig {
  readonly buildEnv?: Partial<BuildEnv>;
  readonly channelOverride?: PlatformChannel;
  readonly adUnitIds?: Readonly<Record<string, string>>;
  readonly defaultAdUnitId?: string;
  readonly interstitialAdUnitIds?: Readonly<Record<string, string>>;
  readonly defaultShare?: ShareOptions;
  readonly cloudEnvId?: string;
  readonly backend?: BackendConfig;
  readonly storage?: Storage;
}

export interface PlatformInfo {
  readonly name: 'web' | 'weapp' | 'node' | 'unknown';
  readonly isMiniGame: boolean;
  readonly channel?: PlatformChannel;
  readonly capabilities?: ReadonlySet<PlatformCapability>;
  readonly safeAreaTop: number;
  readonly safeAreaBottom: number;
  readonly capsuleBottomDp: number | null;
  readonly capsuleRectDp: CapsuleRect | null;
  readonly rewardedAdConfigured?: boolean;
}

export type RankBoard = 'settle' | 'settle-total' | 'sprint';

export interface OpenDataTheme {
  readonly bg: string;
  readonly rowBg: string;
  readonly rowBgSelf: string;
  readonly text: string;
  readonly accent: string;
  readonly avatarSize: number;
  readonly rowH: number;
  readonly fontPx: number;
}

export type HostToOpenData =
  | {
      readonly type: 'init';
      readonly version: number;
      readonly theme: OpenDataTheme;
      readonly board: RankBoard;
    }
  | {
      readonly type: 'rank:query';
      readonly board: RankBoard;
      readonly key: string;
      readonly order: 'asc' | 'desc';
      readonly limit: number;
    }
  | { readonly type: 'rank:refresh'; readonly board: RankBoard }
  | {
      readonly type: 'render:resize';
      readonly width: number;
      readonly height: number;
      readonly dpr: number;
    }
  | { readonly type: 'render:visible'; readonly visible: boolean };

export type RankErrorCode = 'no-auth' | 'empty' | 'api-missing' | 'fail';

export type OpenDataToHost =
  | { readonly type: 'ready'; readonly version: number }
  | { readonly type: 'rank:ready'; readonly board: RankBoard; readonly count: number }
  | { readonly type: 'rank:error'; readonly board: RankBoard; readonly code: RankErrorCode };

export interface OpenDataProvider {
  send(message: HostToOpenData): void;
  onMessage(cb: (event: OpenDataToHost) => void): () => void;
  destroy(): void;
}

export type AdOutcome =
  | { readonly status: 'rewarded' }
  | { readonly status: 'skipped' }
  | { readonly status: 'unavailable'; readonly reason: string }
  | { readonly status: 'busy' }
  | { readonly status: 'error'; readonly code?: number; readonly message: string };

export interface AdService {
  isPlacementEnabled(placement: string): boolean;
  preload(placement: string): void;
  showRewarded(placement: string): Promise<AdOutcome>;
  showInterstitial?(placement: string): Promise<boolean>;
  destroy(): void;
}

export type AnalyticsParams = Readonly<Record<string, string | number | boolean>>;

export interface AnalyticsPort {
  track(event: string, params?: AnalyticsParams): void;
  reportError(error: Error | string, context?: AnalyticsParams): void;
  setUserProps?(props: AnalyticsParams): void;
}

export interface CloudDoc<T = unknown> {
  readonly data: T;
  readonly updatedAt: number;
  readonly revision?: string;
}

export interface CloudAnnouncement {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly body: string;
}

export interface UserSession {
  readonly uid: string;
  readonly channel: PlatformChannel;
  readonly token?: string;
  readonly serverTimeMs: number;
  readonly isGuest: boolean;
}

export interface SaveDocOptions {
  readonly expectedRevision?: string;
}

export interface SaveDocResult<T = unknown> {
  readonly ok: boolean;
  readonly revision?: string;
  readonly conflict?: boolean;
  readonly serverDoc?: CloudDoc<T>;
  readonly error?: string;
}

export interface CloudInvokeResult<TRes = unknown> {
  readonly ok: boolean;
  readonly data?: TRes;
  readonly error?: string;
  readonly code?: string;
}

export interface CloudPort {
  isAvailable(): boolean;
  ensureSession?(): Promise<UserSession>;
  getServerTime?(): Promise<number | null>;
  loadDoc<T>(collection: string, key: string): Promise<CloudDoc<T> | null>;
  saveDoc<T>(collection: string, key: string, data: T): Promise<boolean>;
  saveDocWithResult?<T>(
    collection: string,
    key: string,
    data: T,
    opts?: SaveDocOptions,
  ): Promise<SaveDocResult<T>>;
  invoke?<TReq = unknown, TRes = unknown>(
    action: string,
    payload?: TReq,
  ): Promise<CloudInvokeResult<TRes>>;
  fetchRemoteConfig?(): Promise<Readonly<Record<string, unknown>>>;
  fetchAnnouncements?(): Promise<readonly CloudAnnouncement[]>;
}

export interface HostErrorInfo {
  readonly message: string;
  readonly stack?: string;
}

export interface HostLifecyclePort {
  onUpdateReady(cb: () => void): () => void;
  applyUpdate(): void;
  onMemoryWarning(cb: () => void): () => void;
  setPreferredFps(fps: 30 | 60): void;
  getLaunchQuery(): Readonly<Record<string, string>>;
  onError(cb: (err: HostErrorInfo) => void): () => void;
}

export interface SocialPort {
  share(opts?: ShareOptions): void;
  setPassiveShare?(opts: ShareOptions): void;
  readonly openData?: OpenDataProvider;
  submitRankScore?(board: string, key: string, score: number): Promise<boolean>;
  openCustomerService?(): Promise<boolean>;
  requestSubscribe?(templateIds: readonly string[]): Promise<Readonly<Record<string, boolean>>>;
  checkSidebarAvailable?(): Promise<boolean>;
  navigateToSidebar?(): Promise<boolean>;
}

export interface CapabilityPorts {
  readonly ads: AdService;
  readonly analytics: AnalyticsPort;
  readonly cloud: CloudPort;
  readonly social: SocialPort;
  readonly lifecycle: HostLifecyclePort;
}
