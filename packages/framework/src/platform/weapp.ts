/**
 * WeChat mini-game platform (A1 refactored over MiniGamePlatform + WechatMiniGameDriver).
 *
 * Preserves all existing public exports (`WeappPlatform`, `WeappStorage`,
 * `WxgRewardedAdProvider`, `isWeapp`, `subpackageNamesOf`) while inheriting
 * capability ports (`createAdService`, `createAnalyticsPort`, `createSocialPort`,
 * `createLifecyclePort`, `createOffscreenCanvas`, `getLaunchQuery`, `loadSubpackage`).
 */

import type {
  RewardedAdCloseEvent,
  RewardedAdPlacement,
  RewardedAdProvider,
} from '../core/ads/rewarded-ad.js';
import type { PlatformConfig } from '../core/ports/index.js';
import type { MockAdOutcome } from './rewarded-ad.js';
import { NoopRewardedAdProvider } from './rewarded-ad.js';
import {
  MiniGamePlatform,
  subpackageNamesOf,
} from './minigame/minigame-platform.js';
import {
  WeappStorage,
  WechatMiniGameDriver,
  getWxGlobal,
  isWeapp,
  type WxApi,
  type WxRewardedVideoAd,
} from './minigame/drivers/wechat.js';
import { WechatCloudExtension } from './minigame/extensions/wechat-cloud-ext.js';

export { WeappStorage, isWeapp, subpackageNamesOf };
export type { MockAdOutcome };

/**
 * Legacy-compatible WeChat rewarded-video Provider (WXG-T-402).
 *
 * Fixed in A1/A2: `adUnitId` is passed to `wx.createRewardedVideoAd({ adUnitId })`
 * at creation time rather than `.load()`, matching the real WeChat API contract.
 */
export class WxgRewardedAdProvider implements RewardedAdProvider {
  private readonly _rewarded: Array<() => void> = [];
  private readonly _closed: Array<(event: RewardedAdCloseEvent) => void> = [];
  private readonly _errors: Array<(error: Error) => void> = [];
  private _ready = false;
  private _showing = false;
  private _destroyed = false;

  private readonly _instance: WxRewardedVideoAd;

  constructor(
    createAd: (opts?: { adUnitId?: string }) => WxRewardedVideoAd,
    adUnitId?: string,
  ) {
    this._instance = createAd(adUnitId ? { adUnitId } : undefined);
    this._instance.onLoad?.(() => {
      /* ready state is driven by load() Promise resolution */
    });
    this._instance.onError?.((res) => {
      const err = new Error(
        `WxRewardedAd: ${res.errMsg ?? 'unknown error'} (code ${res.errCode ?? '?'})`,
      );
      this._emitError(err);
    });
    this._instance.onClose?.(({ isEnded }) => {
      if (this._destroyed) return;
      this._showing = false;
      this._ready = false;
      if (isEnded) {
        for (const cb of this._rewarded) cb();
        for (const cb of this._closed) cb({ reason: 'completed' });
      } else {
        for (const cb of this._closed) cb({ reason: 'skipped' });
      }
    });
  }

  load(placement: RewardedAdPlacement): void {
    if (this._destroyed) return;
    void placement;
    this._instance
      .load()
      .then(() => {
        if (!this._destroyed) this._ready = true;
      })
      .catch((e: unknown) => {
        this._ready = false;
        this._emitError(
          new Error(
            `WxRewardedAd load failed: ${e instanceof Error ? e.message : String(e)}`,
          ),
        );
      });
  }

  isReady(): boolean {
    return this._ready && !this._showing && !this._destroyed;
  }

  show(): void {
    if (this._destroyed || !this._ready || this._showing) {
      this._emitError(new Error('RewardedAd: show rejected'));
      return;
    }
    this._showing = true;
    this._instance.show().catch((e: unknown) => {
      this._showing = false;
      this._ready = false;
      this._emitError(
        new Error(
          `WxRewardedAd show failed: ${e instanceof Error ? e.message : String(e)}`,
        ),
      );
    });
  }

  onRewarded(cb: () => void): () => void {
    this._rewarded.push(cb);
    return () => this._remove(this._rewarded, cb);
  }

  onClose(cb: (event: RewardedAdCloseEvent) => void): () => void {
    this._closed.push(cb);
    return () => this._remove(this._closed, cb);
  }

  onError(cb: (error: Error) => void): () => void {
    this._errors.push(cb);
    return () => this._remove(this._errors, cb);
  }

  destroy(): void {
    this._destroyed = true;
    this._showing = false;
    this._ready = false;
    this._rewarded.length = 0;
    this._closed.length = 0;
    this._errors.length = 0;
    try {
      this._instance.destroy?.();
    } catch {
      /* ignore */
    }
  }

  private _emitError(error: Error): void {
    for (const cb of this._errors) cb(error);
  }

  private _remove<T>(list: T[], item: T): void {
    const index = list.indexOf(item);
    if (index >= 0) list.splice(index, 1);
  }
}

export type WeappPlatformOptions = { adUnitId?: string } & PlatformConfig;

export class WeappPlatform extends MiniGamePlatform {
  private readonly _wx: WxApi | undefined;
  private readonly _adUnitId?: string;
  private _cloudInitDone = false;

  constructor(
    wx: WxApi | undefined = getWxGlobal(),
    options: WeappPlatformOptions = {},
  ) {
    const mergedConfig: PlatformConfig = {
      ...options,
      ...(options.adUnitId !== undefined && options.defaultAdUnitId === undefined
        ? { defaultAdUnitId: options.adUnitId }
        : {}),
    };
    super(new WechatMiniGameDriver(wx), mergedConfig);
    this._wx = wx;
    this._adUnitId = options.adUnitId ?? options.defaultAdUnitId;
  }

  override createRewardedAdProvider(): RewardedAdProvider {
    const create = this._wx?.createRewardedVideoAd;
    if (typeof create !== 'function') {
      return new NoopRewardedAdProvider();
    }
    // `[WXG-T-1268]` 空位守卫：未配 adUnitId ⇒ 不 eager 建实例。否则组装期即调
    // `wx.createRewardedVideoAd()`（无 id），真机首屏触发库级
    // `onError: no ad unit id` 噪音（2026-12-14 真机 [wxapplib] 日志实证）。
    const adUnitId = this._adUnitId;
    if (typeof adUnitId !== 'string' || adUnitId === '') {
      return new NoopRewardedAdProvider();
    }
    try {
      return new WxgRewardedAdProvider((opts) => create.call(this._wx, opts), adUnitId);
    } catch (e) {
      this.log('warn', `[ad] createRewardedVideoAd 抛错：${e}`);
      return new NoopRewardedAdProvider();
    }
  }

  /**
   * `[WXG-T-1264]` TODO-CLD-06：微信云扩展（云存储 + `msgSecCheck` 内容安全）工厂。
   * 零 L0 契约改动、零 `core/**` 反向引用（ADR-0039 DEC-2）；离线（无 `wx.cloud`）
   * 仍返回实例，全部方法安全降级不抛错。
   */
  createWechatCloudExtension(): WechatCloudExtension {
    const backend = this._config.backend;
    const gatewayFunction =
      backend?.mode === 'wechat-cloud' && backend.gatewayFunction
        ? backend.gatewayFunction
        : 'game-gateway';
    const envId =
      backend?.mode === 'wechat-cloud' ? backend.envId : this._config.cloudEnvId;
    const cloud = this._wx?.cloud;
    if (!this._cloudInitDone && typeof cloud?.init === 'function' && envId) {
      this._cloudInitDone = true;
      try {
        cloud.init({ env: envId, traceUser: true });
      } catch (e) {
        this.log('warn', `[cloud] wx.cloud.init 抛错：${e}`);
      }
    }
    return new WechatCloudExtension(cloud, gatewayFunction);
  }
}
