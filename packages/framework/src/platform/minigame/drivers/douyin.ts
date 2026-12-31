/**
 * Douyin / ByteDance mini-game (`tt`) thin driver (A1).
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
import type { SynthInnerAudio } from '../../audio-synth.js';
import type { FrameHandle } from '../../platform.js';
import type { MiniGameDriver, RawMemoryMetrics, RawWindowMetrics } from '../driver.js';
import type { WxInnerAudioContext, WxRewardedVideoAd, WxUpdateManager, WxWindowInfo } from './wechat.js';

export interface TtCloudContainerOptions {
  readonly path: string;
  readonly method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  readonly header?: Readonly<Record<string, string>>;
  readonly data?: unknown;
}

export interface TtCloudContainerResponse {
  readonly statusCode?: number;
  readonly data?: unknown;
  readonly errMsg?: string;
}

export interface TtCloudInstance {
  callContainer(opts: TtCloudContainerOptions): Promise<TtCloudContainerResponse>;
}

export interface TtCreateCloudOptions {
  readonly envID: string;
  readonly serviceID: string;
}

export interface TtApi {
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: string): void;
  removeStorageSync(key: string): void;
  getStorageInfoSync(): { keys?: string[] };
  getSystemInfoSync?(): WxWindowInfo;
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
  createRewardedVideoAd?(opts: { adUnitId: string }): WxRewardedVideoAd;
  createInterstitialAd?(opts: { adUnitId: string }): RawInterstitialAdInstance;
  vibrateShort?(opts?: { type?: 'light' | 'medium' | 'heavy' }): void;
  vibrateLong?(): void;
  shareAppMessage?(opts: { title?: string; imageUrl?: string; query?: string }): void;
  onShareAppMessage?(cb: () => { title?: string; imageUrl?: string; query?: string }): void;
  showShareMenu?(opts?: { withShareTicket?: boolean }): void;
  onMemoryWarning?(cb: () => void): void;
  setPreferredFramesPerSecond?(fps: 30 | 60): void;
  getPerformance?(): { memory?: { usedJSHeapSize?: number; totalJSHeapSize?: number } };
  request?(opts: {
    url: string;
    method?: 'GET' | 'POST';
    data?: unknown;
    header?: Record<string, string>;
    success?(res: { data: unknown; statusCode: number }): void;
    fail?(err: { errMsg?: string }): void;
  }): void;
  getUpdateManager?(): WxUpdateManager;
  getLaunchOptionsSync?(): { query?: Record<string, string> };
  createCanvas?(): unknown;
  reportAnalytics?(eventName: string, data?: Record<string, unknown>): void;
  onError?(cb: (err: string | { message?: string; stack?: string }) => void): void;
  offError?(cb: (err: string | { message?: string; stack?: string }) => void): void;
  checkScene?(opts: { scene: 'sidebar'; success?: (res: { isExist?: boolean }) => void; fail?: () => void }): void;
  navigateToScene?(opts: { scene: 'sidebar'; success?: () => void; fail?: () => void }): void;
  setImRankData?(opts: {
    dataType: number;
    value: string;
    priority?: number;
    zoneId?: string;
    success?: () => void;
    fail?: () => void;
  }): void;
  openCustomerServiceConversation?(opts: { success?: () => void; fail?: () => void }): void;
  requestSubscribeMessage?(opts: {
    tmplIds: string[];
    success?: (res: Record<string, string>) => void;
    fail?: () => void;
  }): void;
  login?(opts: {
    force?: boolean;
    success?: (res: { code?: string; anonymousCode?: string }) => void;
    fail?: (err?: { errMsg?: string }) => void;
  }): void;
  createCloud?(opts: TtCreateCloudOptions): TtCloudInstance;
}

class DouyinStorage implements Storage {
  constructor(private readonly _tt: TtApi) {}

  get(key: string): string | null {
    try {
      const value = this._tt.getStorageSync(key);
      return typeof value === 'string' && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  set(key: string, value: string): void {
    this._tt.setStorageSync(key, value);
  }

  remove(key: string): void {
    try {
      this._tt.removeStorageSync(key);
    } catch {
      /* ignore */
    }
  }

  keys(): string[] {
    try {
      return this._tt.getStorageInfoSync().keys ?? [];
    } catch {
      return [];
    }
  }

  clear(): void {
    for (const key of this.keys()) this.remove(key);
  }
}

export function getTtGlobal(): TtApi | undefined {
  return (globalThis as unknown as { tt?: TtApi }).tt;
}

/** True when running inside the Douyin / ByteDance mini-game runtime. */
export function isDouyin(): boolean {
  const tt = getTtGlobal();
  return !!tt && typeof tt.getStorageSync === 'function';
}

function buildDouyinCaps(tt?: TtApi): ReadonlySet<PlatformCapability> {
  const caps = new Set<PlatformCapability>();
  if (!tt) return caps;
  if (typeof tt.createRewardedVideoAd === 'function') caps.add('rewarded-ad');
  if (typeof tt.createInterstitialAd === 'function') caps.add('interstitial-ad');
  if (typeof tt.shareAppMessage === 'function') caps.add('share');
  if (typeof tt.getUpdateManager === 'function') caps.add('ota-update');
  if (typeof tt.onMemoryWarning === 'function') caps.add('memory-warning');
  if (typeof tt.vibrateShort === 'function' || typeof tt.vibrateLong === 'function') caps.add('haptics');
  if (typeof tt.loadSubpackage === 'function') caps.add('subpackage');
  if (typeof tt.createWebAudioContext === 'function') caps.add('web-audio');
  if (typeof tt.createInnerAudioContext === 'function') caps.add('inner-audio');
  if (typeof tt.checkScene === 'function' && typeof tt.navigateToScene === 'function') {
    caps.add('sidebar-revisit');
  }
  if (typeof tt.setImRankData === 'function') caps.add('direct-rank');
  if (typeof tt.openCustomerServiceConversation === 'function') caps.add('customer-service');
  if (typeof tt.requestSubscribeMessage === 'function') caps.add('subscribe-message');
  if (typeof tt.createCloud === 'function') {
    caps.add('cloud-sync');
    caps.add('cloud-function');
  }
  return caps;
}

export class DouyinMiniGameDriver implements MiniGameDriver {
  readonly channel = 'douyin' as const;
  readonly capabilities: ReadonlySet<PlatformCapability>;
  readonly isAvailable: boolean;

  constructor(private readonly _tt: TtApi | undefined = getTtGlobal()) {
    this.isAvailable = Boolean(_tt);
    this.capabilities = buildDouyinCaps(_tt);
  }

  createStorage(): Storage {
    return this._tt ? new DouyinStorage(this._tt) : new MemoryStorage();
  }

  getWindowMetrics(): RawWindowMetrics {
    const tt = this._tt;
    if (!tt) {
      return {
        windowWidth: 1280,
        windowHeight: 720,
        pixelRatio: 1,
        safeAreaTop: 0,
        safeAreaBottom: 0,
        capsuleRect: null,
      };
    }
    const info = tt.getSystemInfoSync?.() ?? {};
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
      capsuleRect: this._readCapsuleRect(tt),
    };
  }

  private _readCapsuleRect(tt: TtApi): CapsuleRect | null {
    const rect = tt.getMenuButtonBoundingClientRect?.();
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
    const mem = this._tt?.getPerformance?.()?.memory;
    if (!mem) return null;
    return {
      usedJSHeapSize: mem.usedJSHeapSize,
      totalJSHeapSize: mem.totalJSHeapSize,
    };
  }

  setPreferredFps(fps: 30 | 60): void {
    const set = this._tt?.setPreferredFramesPerSecond;
    if (typeof set === 'function') {
      try {
        set(fps);
      } catch {
        /* ignore */
      }
    }
  }

  createWebAudioContext(): unknown {
    const tt = this._tt;
    if (!tt || typeof tt.createWebAudioContext !== 'function') return null;
    return tt.createWebAudioContext();
  }

  createInnerAudioContext(): SynthInnerAudio | null {
    const ctx = this._tt?.createInnerAudioContext?.();
    if (!ctx) return null;
    let prepared = false;
    let src = '';
    let loop = false;
    let volume = 1;
    const handle: SynthInnerAudio = {
      get src(): string {
        return src;
      },
      set src(v: string) {
        src = v;
        if (prepared) ctx.src = v;
      },
      get loop(): boolean {
        return loop;
      },
      set loop(v: boolean) {
        loop = v;
        ctx.loop = v;
      },
      get volume(): number {
        return volume;
      },
      set volume(v: number) {
        volume = v;
        ctx.volume = v;
      },
      play: () => {
        if (!prepared) {
          ctx.src = src;
          prepared = true;
        }
        ctx.loop = loop;
        ctx.volume = volume;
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
    const tt = this._tt;
    if (!tt?.onTouchStart) return;
    const unlock = (): void => {
      cb();
      tt.offTouchStart?.(unlock);
    };
    tt.onTouchStart(unlock);
  }

  loadSubpackage(name: string): Promise<boolean> {
    const load = this._tt?.loadSubpackage;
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
    return typeof this._tt?.createRewardedVideoAd === 'function';
  }

  createRewardedVideoAd(adUnitId: string): RawRewardedAdInstance | null {
    const create = this._tt?.createRewardedVideoAd;
    if (typeof create !== 'function') return null;
    const ad = create.call(this._tt, { adUnitId });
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
    const create = this._tt?.createInterstitialAd;
    if (typeof create !== 'function') return null;
    return create.call(this._tt, { adUnitId });
  }

  share(opts: ShareOptions): void {
    const fn = this._tt?.shareAppMessage;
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
    const onShare = this._tt?.onShareAppMessage;
    if (typeof onShare !== 'function') return;
    try {
      onShare(() => cb());
    } catch {
      /* ignore */
    }
  }

  showShareMenu(): void {
    const showMenu = this._tt?.showShareMenu;
    if (typeof showMenu !== 'function') return;
    try {
      showMenu({ withShareTicket: true });
    } catch {
      /* ignore */
    }
  }

  submitRankScore(board: string, _key: string, score: number): Promise<boolean> {
    const submit = this._tt?.setImRankData;
    if (typeof submit !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        submit({
          dataType: 0,
          value: String(Math.floor(score)),
          zoneId: board || 'default',
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  checkSidebarAvailable(): Promise<boolean> {
    const check = this._tt?.checkScene;
    if (typeof check !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        check({
          scene: 'sidebar',
          success: (res) => resolve(Boolean(res?.isExist)),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  navigateToSidebar(): Promise<boolean> {
    const nav = this._tt?.navigateToScene;
    if (typeof nav !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        nav({
          scene: 'sidebar',
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  openCustomerService(): Promise<boolean> {
    const open = this._tt?.openCustomerServiceConversation;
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
    const req = this._tt?.requestSubscribeMessage;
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
    const fn = this._tt?.reportAnalytics;
    if (typeof fn !== 'function') return;
    try {
      fn(event, params ? { ...params } : {});
    } catch {
      /* ignore */
    }
  }

  onError(cb: (err: HostErrorInfo) => void): () => void {
    const tt = this._tt;
    if (!tt || typeof tt.onError !== 'function') return () => {};
    const handler = (err: string | { message?: string; stack?: string }): void => {
      if (typeof err === 'string') cb({ message: err });
      else cb({ message: err?.message ?? 'unknown tt error', stack: err?.stack });
    };
    tt.onError(handler);
    return () => tt.offError?.(handler);
  }

  onHide(cb: () => void): () => void {
    this._tt?.onHide?.(cb);
    return () => this._tt?.offHide?.(cb);
  }

  onShow(cb: () => void): () => void {
    this._tt?.onShow?.(cb);
    return () => this._tt?.offShow?.(cb);
  }

  onUpdateReady(cb: () => void): () => void {
    const um = this._tt?.getUpdateManager?.();
    if (!um || typeof um.onUpdateReady !== 'function') return () => {};
    um.onUpdateReady(cb);
    return () => {};
  }

  applyUpdate(): void {
    const um = this._tt?.getUpdateManager?.();
    if (um && typeof um.applyUpdate === 'function') {
      um.applyUpdate();
    }
  }

  onMemoryWarning(cb: () => void): () => void {
    const onMem = this._tt?.onMemoryWarning;
    if (typeof onMem !== 'function') return () => {};
    onMem(cb);
    return () => {};
  }

  getLaunchQuery(): Readonly<Record<string, string>> {
    try {
      const query = this._tt?.getLaunchOptionsSync?.()?.query;
      return query ? { ...query } : {};
    } catch {
      return {};
    }
  }

  httpGet(url: string): Promise<unknown> {
    const req = this._tt?.request;
    if (typeof req !== 'function') {
      return Promise.reject(new Error('[douyin] tt.request unavailable'));
    }
    return new Promise<unknown>((resolve, reject) => {
      req({
        url,
        method: 'GET',
        success: (res) => resolve(res.data),
        fail: (err) => reject(new Error(err.errMsg ?? `tt.request failed for ${url}`)),
      });
    });
  }

  httpPost(
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ): Promise<unknown> {
    const req = this._tt?.request;
    if (typeof req !== 'function') {
      return Promise.reject(new Error('[douyin] tt.request unavailable'));
    }
    return new Promise<unknown>((resolve, reject) => {
      req({
        url,
        method: 'POST',
        data: body,
        header: { 'content-type': 'application/json', ...(headers ?? {}) },
        success: (res) => resolve(res.data),
        fail: (err) => reject(new Error(err.errMsg ?? `tt.request POST failed for ${url}`)),
      });
    });
  }

  createOffscreenCanvas(_width: number, _height: number): unknown | null {
    const create = this._tt?.createCanvas;
    if (typeof create !== 'function') return null;
    try {
      return create();
    } catch {
      return null;
    }
  }

  haptic(kind: HapticKind): void {
    const tt = this._tt;
    if (!tt) return;
    if (kind === 'light' || kind === 'medium' || kind === 'heavy') {
      if (typeof tt.vibrateShort === 'function') {
        try {
          tt.vibrateShort({ type: kind });
        } catch {
          /* ignore */
        }
      }
    } else if (typeof tt.vibrateLong === 'function') {
      try {
        tt.vibrateLong();
      } catch {
        /* ignore */
      }
    }
  }

  login(): Promise<string | null> {
    const fn = this._tt?.login;
    if (typeof fn !== 'function') return Promise.resolve(null);
    return new Promise<string | null>((resolve) => {
      try {
        fn({
          force: false,
          success: (res) => resolve(typeof res?.code === 'string' ? res.code : null),
          fail: () => resolve(null),
        });
      } catch {
        resolve(null);
      }
    });
  }

  getRawHostApi(): unknown {
    return this._tt;
  }
}
