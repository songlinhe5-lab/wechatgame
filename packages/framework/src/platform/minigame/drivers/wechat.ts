/**
 * WeChat mini-game (`wx`) thin driver (A1).
 */

import type { RawInterstitialAdInstance, RawRewardedAdInstance } from '../../../core/ads/ad-service.js';
import type { CapsuleRect } from '../../../core/game/game.js';
import type { HapticKind, ShareOptions } from '../../../core/haptics.js';
import type {
  AnalyticsParams,
  HostErrorInfo,
  PlatformCapability,
} from '../../../core/ports/index.js';
import { MemoryStorage, type Storage } from '../../../core/save/storage.js';
import type { OpenDataProvider } from '../../../core/opendata/provider.js';
import type { SynthInnerAudio } from '../../audio-synth.js';
import type { FrameHandle } from '../../platform.js';
import {
  WeappOpenDataProviderImpl,
  type WxOpenDataContext,
} from '../weapp-open-data.js';
import type {
  MiniGameDriver,
  RawBannerAdInstance,
  RawBannerAdStyle,
  RawMemoryMetrics,
  RawWindowMetrics,
} from '../driver.js';

export interface WxWindowInfo {
  windowWidth?: number;
  windowHeight?: number;
  pixelRatio?: number;
  screenHeight?: number;
  safeArea?: { top?: number; bottom?: number; height?: number };
}

export interface WxInnerAudioContext {
  src: string;
  loop: boolean;
  volume: number;
  play(): void;
  pause(): void;
  stop(): void;
  destroy(): void;
  onError?(cb: (res: { errMsg?: string; errCode?: number }) => void): void;
}

export interface WxUpdateManager {
  onCheckForUpdate?(cb: (res: { hasUpdate: boolean }) => void): void;
  onUpdateReady?(cb: () => void): void;
  onUpdateFailed?(cb: (res?: { errMsg?: string }) => void): void;
  applyUpdate?(): void;
}

export interface WxRewardedVideoAd {
  load(opts?: { adUnitId?: string }): Promise<unknown>;
  show(): Promise<unknown>;
  onLoad(cb: () => void): void;
  offLoad(cb: () => void): void;
  onError(cb: (res: { errMsg?: string; errCode?: number }) => void): void;
  offError(cb: (res: { errMsg?: string; errCode?: number }) => void): void;
  onClose(cb: (res: { isEnded: boolean }) => void): void;
  offClose(cb: (res: { isEnded: boolean }) => void): void;
  destroy(): void;
}

export interface WxCloudDatabaseCollection {
  doc(id: string): {
    get(): Promise<{ data?: unknown }>;
    set(opts: { data: unknown }): Promise<unknown>;
    update?(opts: { data: unknown }): Promise<unknown>;
  };
}

export interface WxCloudDatabase {
  collection(name: string): WxCloudDatabaseCollection;
}

export interface WxCloudApi {
  init?(opts?: { env?: string; traceUser?: boolean }): void;
  callFunction?(opts: { name: string; data?: unknown }): Promise<{ result?: unknown }>;
  database?(opts?: { env?: string }): WxCloudDatabase;
  uploadFile?(opts: { cloudPath: string; filePath: string }): Promise<{ fileID?: string }>;
  getTempFileURL?(opts: { fileList: string[] }): Promise<{
    fileList?: Array<{ fileID?: string; tempFileURL?: string; status?: number; errMsg?: string }>;
  }>;
}

export interface WxSetUserCloudStorageOptions {
  KVDataList: Array<{ key: string; value: string }>;
  success?: () => void;
  fail?: (err?: { errMsg?: string }) => void;
}

export interface WxApi {
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: string): void;
  removeStorageSync(key: string): void;
  getStorageInfoSync(): { keys?: string[] };
  getSystemInfoSync?(): WxWindowInfo;
  getWindowInfo?(): WxWindowInfo;
  getMenuButtonBoundingClientRect?(): { top?: number; bottom?: number; left?: number; right?: number };
  onHide?(cb: () => void): void;
  offHide?(cb: () => void): void;
  onShow?(cb: () => void): void;
  offShow?(cb: () => void): void;
  onTouchStart?(cb: (ev?: unknown) => void): void;
  offTouchStart?(cb: (ev?: unknown) => void): void;
  createWebAudioContext?(): unknown;
  createInnerAudioContext?(): WxInnerAudioContext;
  loadSubpackage?(opts: { name: string; success?: (res?: unknown) => void; fail?: (res?: unknown) => void }): unknown;
  createRewardedVideoAd?(opts?: { adUnitId?: string }): WxRewardedVideoAd;
  createInterstitialAd?(opts?: { adUnitId?: string }): RawInterstitialAdInstance;
  createBannerAd?(opts: { adUnitId: string; style: RawBannerAdStyle }): RawBannerAdInstance;
  vibrateShort?(opts?: { type?: 'light' | 'medium' | 'heavy' }): void;
  vibrateLong?(): void;
  shareAppMessage?(opts: { title?: string; imageUrl?: string; query?: string }): void;
  onShareAppMessage?(cb: () => { title?: string; imageUrl?: string; query?: string }): void;
  showShareMenu?(opts?: { withShareTicket?: boolean; menus?: string[] }): void;
  onMemoryWarning?(cb: () => void): void;
  setPreferredFramesPerSecond?(fps: 30 | 60): void;
  getPerformance?(): {
    memory?: { usedJSHeapSize?: number; totalJSHeapSize?: number; jsHeapSizeLimit?: number };
    now?(): number;
  };
  request?(opts: {
    url: string;
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    data?: unknown;
    header?: Record<string, string>;
    success?(res: { data: unknown; statusCode: number; header?: Record<string, string> }): void;
    fail?(err: { errMsg?: string; statusCode?: number }): void;
  }): void;
  getUpdateManager?(): WxUpdateManager;
  getLaunchOptionsSync?(): { query?: Record<string, string> };
  createCanvas?(): unknown;
  getOpenDataContext?(): WxOpenDataContext;
  setUserCloudStorage?(opts: WxSetUserCloudStorageOptions): void;
  getSetting?(opts: {
    success?: (res: { authSetting?: Record<string, boolean> }) => void;
    fail?: () => void;
  }): void;
  authorize?(opts: { scope: string; success?: () => void; fail?: () => void }): void;
  openSetting?(opts: {
    success?: (res: { authSetting?: Record<string, boolean> }) => void;
    fail?: () => void;
  }): void;
  reportEvent?(eventId: string, data?: Record<string, unknown>): void;
  onError?(cb: (err: string | { message?: string; stack?: string }) => void): void;
  offError?(cb: (err: string | { message?: string; stack?: string }) => void): void;
  onUnhandledRejection?(cb: (res: { reason?: unknown }) => void): void;
  openCustomerServiceConversation?(opts: {
    success?: () => void;
    fail?: () => void;
  }): void;
  requestSubscribeMessage?(opts: {
    tmplIds: string[];
    success?: (res: Record<string, string>) => void;
    fail?: () => void;
  }): void;
  login?(opts: {
    success?: (res: { code?: string }) => void;
    fail?: (err?: { errMsg?: string }) => void;
  }): void;
  cloud?: WxCloudApi;
}

/** Storage backed by `wx.*StorageSync`. Never throws on quota errors when wrapped by JsonStorage. */
export class WeappStorage implements Storage {
  constructor(private readonly _wx: WxApi) {}

  get(key: string): string | null {
    try {
      const value = this._wx.getStorageSync(key);
      return typeof value === 'string' && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  set(key: string, value: string): void {
    this._wx.setStorageSync(key, value);
  }

  remove(key: string): void {
    try {
      this._wx.removeStorageSync(key);
    } catch {
      /* ignore */
    }
  }

  keys(): string[] {
    try {
      return this._wx.getStorageInfoSync().keys ?? [];
    } catch {
      return [];
    }
  }

  clear(): void {
    for (const key of this.keys()) this.remove(key);
  }
}

export function getWxGlobal(): WxApi | undefined {
  return (globalThis as unknown as { wx?: WxApi }).wx;
}

/** True when running inside the WeChat mini-game runtime. */
export function isWeapp(): boolean {
  const wx = getWxGlobal();
  return !!wx && typeof wx.getStorageSync === 'function';
}

function buildWechatCaps(wx?: WxApi): ReadonlySet<PlatformCapability> {
  const caps = new Set<PlatformCapability>();
  if (!wx) return caps;
  if (typeof wx.createRewardedVideoAd === 'function') caps.add('rewarded-ad');
  if (typeof wx.createInterstitialAd === 'function') caps.add('interstitial-ad');
  if (typeof wx.createBannerAd === 'function') caps.add('banner-ad');
  if (typeof wx.shareAppMessage === 'function') caps.add('share');
  if (typeof wx.getUpdateManager === 'function') caps.add('ota-update');
  if (typeof wx.onMemoryWarning === 'function') caps.add('memory-warning');
  if (typeof wx.vibrateShort === 'function' || typeof wx.vibrateLong === 'function') caps.add('haptics');
  if (typeof wx.loadSubpackage === 'function') caps.add('subpackage');
  if (typeof wx.createWebAudioContext === 'function') caps.add('web-audio');
  if (typeof wx.createInnerAudioContext === 'function') caps.add('inner-audio');
  if (typeof wx.getOpenDataContext === 'function') caps.add('open-data-rank');
  if (typeof wx.openCustomerServiceConversation === 'function') caps.add('customer-service');
  if (typeof wx.requestSubscribeMessage === 'function') caps.add('subscribe-message');
  if (wx.cloud) {
    caps.add('cloud-sync');
    if (typeof wx.cloud.callFunction === 'function') caps.add('cloud-function');
    if (typeof wx.cloud.uploadFile === 'function') caps.add('cloud-storage');
  }
  return caps;
}

export class WechatMiniGameDriver implements MiniGameDriver {
  readonly channel = 'wechat' as const;
  readonly capabilities: ReadonlySet<PlatformCapability>;
  readonly isAvailable: boolean;

  constructor(private readonly _wx: WxApi | undefined = getWxGlobal()) {
    this.isAvailable = Boolean(_wx);
    this.capabilities = buildWechatCaps(_wx);
  }

  createStorage(): Storage {
    return this._wx ? new WeappStorage(this._wx) : new MemoryStorage();
  }

  getWindowMetrics(): RawWindowMetrics {
    const wx = this._wx;
    if (!wx) {
      return {
        windowWidth: 1280,
        windowHeight: 720,
        pixelRatio: 1,
        safeAreaTop: 0,
        safeAreaBottom: 0,
        capsuleRect: null,
      };
    }
    const info = wx.getWindowInfo?.() ?? wx.getSystemInfoSync?.() ?? {};
    const windowWidth = info.windowWidth ?? 1280;
    const windowHeight = info.windowHeight ?? 720;
    const pixelRatio = info.pixelRatio ?? 1;
    const safe = info.safeArea;
    const safeAreaTop = safe?.top ?? 0;
    const safeBaseH = info.windowHeight ?? info.screenHeight ?? 0;
    const safeAreaBottom = safe ? Math.max(0, safeBaseH - (safe.bottom ?? safeBaseH)) : 0;

    return {
      windowWidth,
      windowHeight,
      pixelRatio,
      safeAreaTop,
      safeAreaBottom,
      capsuleRect: this._readCapsuleRect(wx),
    };
  }

  private _readCapsuleRect(wx: WxApi): CapsuleRect | null {
    const rect = wx.getMenuButtonBoundingClientRect?.();
    if (!rect) return null;
    const { left, top, right, bottom } = rect;
    const finite = (v: number | undefined): v is number =>
      typeof v === 'number' && Number.isFinite(v);
    if (!finite(left) || !finite(top) || !finite(right) || !finite(bottom)) return null;
    if (left < 0 || top < 0 || right <= left || bottom <= top) return null;
    return { left, top, right, bottom };
  }

  now(): number {
    const perf = (globalThis as unknown as { performance?: { now(): number } }).performance;
    return perf ? perf.now() : Date.now();
  }

  requestFrame(callback: (dtMs: number) => void, onSampleDt?: (dtSec: number) => void): FrameHandle {
    const g = globalThis as unknown as {
      requestAnimationFrame?: (cb: (t: number) => void) => number;
      cancelAnimationFrame?: (handle: number) => void;
    };
    if (!g.requestAnimationFrame) {
      const id = setTimeout(() => callback(16.6), 16) as unknown as number;
      return { cancel: () => clearTimeout(id as unknown as ReturnType<typeof setTimeout>) };
    }
    let last = this.now();
    const id = g.requestAnimationFrame((t: number) => {
      const now = t || this.now();
      const dt = now - last;
      last = now;
      onSampleDt?.(dt / 1000);
      callback(dt);
    });
    return { cancel: () => g.cancelAnimationFrame?.(id) };
  }

  getMemoryMetrics(): RawMemoryMetrics | null {
    const mem = this._wx?.getPerformance?.()?.memory;
    if (!mem) return null;
    return {
      usedJSHeapSize: mem.usedJSHeapSize,
      totalJSHeapSize: mem.totalJSHeapSize,
    };
  }

  setPreferredFps(fps: 30 | 60): void {
    const set = this._wx?.setPreferredFramesPerSecond;
    if (typeof set === 'function') {
      try {
        set(fps);
      } catch {
        /* ignore */
      }
    }
  }

  createWebAudioContext(): unknown {
    const wx = this._wx;
    if (!wx || typeof wx.createWebAudioContext !== 'function') return null;
    return wx.createWebAudioContext();
  }

  createInnerAudioContext(): SynthInnerAudio | null {
    const ctx = this._wx?.createInnerAudioContext?.();
    if (!ctx) return null;
    let prepared = false;
    const handle: SynthInnerAudio = {
      src: '',
      loop: false,
      volume: 1,
      play: () => {
        if (!prepared) {
          ctx.src = handle.src;
          prepared = true;
        }
        ctx.loop = handle.loop;
        ctx.volume = handle.volume;
        ctx.play();
      },
      onError: (cb) => {
        ctx.onError?.((res) => cb(`errCode=${res?.errCode ?? '?'} ${res?.errMsg ?? 'unknown'}`));
      },
      pause: () => ctx.pause(),
      stop: () => ctx.stop(),
      destroy: () => ctx.destroy(),
    };
    return handle;
  }

  onFirstGesture(cb: () => void): void {
    const wx = this._wx;
    if (!wx?.onTouchStart) return;
    const unlock = (): void => {
      cb();
      wx.offTouchStart?.(unlock);
    };
    wx.onTouchStart(unlock);
  }

  loadSubpackage(name: string): Promise<boolean> {
    const load = this._wx?.loadSubpackage;
    if (typeof load !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        load({
          name,
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  hasRewardedAdApi(): boolean {
    return typeof this._wx?.createRewardedVideoAd === 'function';
  }

  createRewardedVideoAd(adUnitId: string): RawRewardedAdInstance | null {
    const create = this._wx?.createRewardedVideoAd;
    if (typeof create !== 'function') return null;
    const ad = create.call(this._wx, { adUnitId });
    return {
      load: () => ad.load(),
      show: () => ad.show(),
      onLoad: (cb) => ad.onLoad?.(cb),
      onError: (cb) => ad.onError?.(cb),
      onClose: (cb) => ad.onClose?.(cb),
      destroy: () => ad.destroy?.(),
    };
  }

  createInterstitialAd(adUnitId: string): RawInterstitialAdInstance | null {
    const create = this._wx?.createInterstitialAd;
    if (typeof create !== 'function') return null;
    return create.call(this._wx, { adUnitId });
  }

  createBannerAd(adUnitId: string, style: RawBannerAdStyle): RawBannerAdInstance | null {
    const create = this._wx?.createBannerAd;
    if (typeof create !== 'function') return null;
    if (typeof adUnitId !== 'string' || adUnitId.trim().length === 0) return null;
    try {
      return create.call(this._wx, { adUnitId, style });
    } catch {
      return null;
    }
  }

  share(opts: ShareOptions): void {
    const fn = this._wx?.shareAppMessage;
    if (typeof fn !== 'function') return;
    const args: { title?: string; imageUrl?: string; query?: string } = {};
    if (opts.title) args.title = opts.title;
    if (opts.imageUrl) args.imageUrl = opts.imageUrl;
    if (opts.query) args.query = opts.query;
    try {
      fn(args);
    } catch {
      /* ignore */
    }
  }

  onPassiveShare(cb: () => ShareOptions): void {
    const onShare = this._wx?.onShareAppMessage;
    if (typeof onShare !== 'function') return;
    try {
      onShare(() => cb());
    } catch {
      /* ignore */
    }
  }

  showShareMenu(): void {
    const showMenu = this._wx?.showShareMenu;
    if (typeof showMenu !== 'function') return;
    try {
      showMenu({ withShareTicket: true, menus: ['shareAppMessage'] });
    } catch {
      /* ignore */
    }
  }

  openCustomerService(): Promise<boolean> {
    const open = this._wx?.openCustomerServiceConversation;
    if (typeof open !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        open({ success: () => resolve(true), fail: () => resolve(false) });
      } catch {
        resolve(false);
      }
    });
  }

  requestSubscribe(templateIds: readonly string[]): Promise<Readonly<Record<string, boolean>>> {
    const req = this._wx?.requestSubscribeMessage;
    if (typeof req !== 'function' || templateIds.length === 0) return Promise.resolve({});
    return new Promise((resolve) => {
      try {
        req({
          tmplIds: templateIds.slice(),
          success: (res) => {
            const out: Record<string, boolean> = {};
            for (let i = 0; i < templateIds.length; i += 1) {
              const id = templateIds[i]!;
              out[id] = res?.[id] === 'accept';
            }
            resolve(out);
          },
          fail: () => resolve({}),
        });
      } catch {
        resolve({});
      }
    });
  }

  reportEvent(event: string, params?: AnalyticsParams): void {
    const fn = this._wx?.reportEvent;
    if (typeof fn !== 'function') return;
    try {
      fn(event, params ? { ...params } : {});
    } catch {
      /* ignore */
    }
  }

  onError(cb: (err: HostErrorInfo) => void): () => void {
    const wx = this._wx;
    if (!wx) return () => {};
    const unsubs: Array<() => void> = [];
    if (typeof wx.onError === 'function') {
      const handler = (err: string | { message?: string; stack?: string }): void => {
        if (typeof err === 'string') cb({ message: err });
        else cb({ message: err?.message ?? 'unknown wx error', stack: err?.stack });
      };
      wx.onError(handler);
      unsubs.push(() => wx.offError?.(handler));
    }
    if (typeof wx.onUnhandledRejection === 'function') {
      wx.onUnhandledRejection((res) => {
        const reason = res?.reason;
        if (reason instanceof Error) cb({ message: reason.message, stack: reason.stack });
        else cb({ message: String(reason ?? 'unhandled rejection') });
      });
    }
    return () => {
      for (let i = 0; i < unsubs.length; i += 1) unsubs[i]!();
    };
  }

  onHide(cb: () => void): () => void {
    this._wx?.onHide?.(cb);
    return () => this._wx?.offHide?.(cb);
  }

  onShow(cb: () => void): () => void {
    this._wx?.onShow?.(cb);
    return () => this._wx?.offShow?.(cb);
  }

  onUpdateReady(cb: () => void): () => void {
    const um = this._wx?.getUpdateManager?.();
    if (!um || typeof um.onUpdateReady !== 'function') return () => {};
    um.onUpdateReady(cb);
    return () => {};
  }

  applyUpdate(): void {
    const um = this._wx?.getUpdateManager?.();
    if (um && typeof um.applyUpdate === 'function') {
      um.applyUpdate();
    }
  }

  onMemoryWarning(cb: () => void): () => void {
    const onMem = this._wx?.onMemoryWarning;
    if (typeof onMem !== 'function') return () => {};
    onMem(cb);
    return () => {};
  }

  getLaunchQuery(): Readonly<Record<string, string>> {
    try {
      const query = this._wx?.getLaunchOptionsSync?.()?.query;
      return query ? { ...query } : {};
    } catch {
      return {};
    }
  }

  httpGet(url: string): Promise<unknown> {
    const req = this._wx?.request;
    if (typeof req !== 'function') {
      return Promise.reject(new Error('[weapp] wx.request unavailable'));
    }
    return new Promise<unknown>((resolve, reject) => {
      req({
        url,
        method: 'GET',
        success: (res) => resolve(res.data),
        fail: (err) => reject(new Error(err.errMsg ?? `wx.request failed for ${url}`)),
      });
    });
  }

  httpPost(
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ): Promise<unknown> {
    const req = this._wx?.request;
    if (typeof req !== 'function') {
      return Promise.reject(new Error('[weapp] wx.request unavailable'));
    }
    return new Promise<unknown>((resolve, reject) => {
      req({
        url,
        method: 'POST',
        data: body,
        header: { 'content-type': 'application/json', ...(headers ?? {}) },
        success: (res) => resolve(res.data),
        fail: (err) => reject(new Error(err.errMsg ?? `wx.request POST failed for ${url}`)),
      });
    });
  }

  createOffscreenCanvas(_width: number, _height: number): unknown | null {
    const create = this._wx?.createCanvas;
    if (typeof create !== 'function') return null;
    try {
      return create();
    } catch {
      return null;
    }
  }

  /** Real open-data bridge; `undefined` means the host has no open-data domain. */
  createOpenDataProvider(): OpenDataProvider | undefined {
    const wx = this._wx;
    const create = wx?.getOpenDataContext;
    if (!wx || typeof create !== 'function') return undefined;
    try {
      return new WeappOpenDataProviderImpl(create.call(wx), wx);
    } catch {
      return undefined;
    }
  }

  /**
   * Score upload (ADR-0035 §5.2): `settle-total` keeps one total KV; `daily`
   * (WXG-T-1190) writes a single dated KV `beads_daily_score = "<dateKey>:<score>"`
   * so the subdomain can filter by day (natural cross-day reset). One KV each
   * keeps us far below WeChat's 128-key / 1KB limits.
   */
  submitRankScore(board: string, key: string, score: number): Promise<boolean> {
    const set = this._wx?.setUserCloudStorage;
    if (typeof set !== 'function') return Promise.resolve(false);
    let item: { key: string; value: string } | null = null;
    if (board === 'settle-total') {
      const total = Number.isFinite(score) && score > 0 ? Math.round(score) : 0;
      item = { key: 'beads_settle_total', value: String(total) };
    } else if (board === 'daily') {
      if (
        typeof key !== 'string' ||
        key === '' ||
        key.indexOf(':') >= 0 ||
        !Number.isFinite(score) ||
        score < 0
      ) {
        return Promise.resolve(false);
      }
      item = { key: 'beads_daily_score', value: `${key}:${Math.round(score)}` };
    }
    if (item === null) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        set.call(this._wx, {
          KVDataList: [item],
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  haptic(kind: HapticKind): void {
    const wx = this._wx;
    if (!wx) return;
    if (kind === 'light' || kind === 'medium' || kind === 'heavy') {
      if (typeof wx.vibrateShort === 'function') {
        try {
          wx.vibrateShort({ type: kind });
        } catch {
          /* ignore */
        }
      }
    } else if (typeof wx.vibrateLong === 'function') {
      try {
        wx.vibrateLong();
      } catch {
        /* ignore */
      }
    }
  }

  login(): Promise<string | null> {
    const fn = this._wx?.login;
    if (typeof fn !== 'function') return Promise.resolve(null);
    return new Promise<string | null>((resolve) => {
      try {
        fn({
          success: (res) => resolve(typeof res?.code === 'string' ? res.code : null),
          fail: () => resolve(null),
        });
      } catch {
        resolve(null);
      }
    });
  }

  getRawHostApi(): unknown {
    return this._wx;
  }
}
