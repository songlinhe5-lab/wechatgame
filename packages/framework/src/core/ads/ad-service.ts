/**
 * Engine-free atomic ad service implementations (A2).
 * Handles instance pooling, preload, async load-then-show, single-flight lock,
 * audio suspend/resume hooks, and analytics reporting.
 */

import type { AdOutcome, AdService } from '../ports/ad-service.js';
import type { AnalyticsPort } from '../ports/analytics.js';
import type { RewardedAdProvider } from './rewarded-ad.js';

export interface RawRewardedAdError {
  readonly errMsg?: string;
  readonly errCode?: number;
}

export interface RawRewardedAdClose {
  readonly isEnded?: boolean;
}

export interface RawRewardedAdInstance {
  load(): Promise<unknown>;
  show(): Promise<unknown>;
  onLoad?(cb: () => void): void;
  onError?(cb: (res: RawRewardedAdError) => void): void;
  onClose(cb: (res: RawRewardedAdClose) => void): void;
  destroy?(): void;
}

export interface RawInterstitialAdInstance {
  load?(): Promise<unknown>;
  show(): Promise<unknown>;
  onError?(cb: (res: RawRewardedAdError) => void): void;
  onClose?(cb: () => void): void;
  destroy?(): void;
}

export interface DefaultAdServiceOptions {
  readonly resolveAdUnitId: (placement: string) => string | undefined;
  readonly resolveInterstitialAdUnitId?: (placement: string) => string | undefined;
  readonly createRewardedAd: (adUnitId: string) => RawRewardedAdInstance | null;
  readonly createInterstitialAd?: (adUnitId: string) => RawInterstitialAdInstance | null;
  readonly onBeforeShow?: () => void;
  readonly onAfterShow?: () => void;
  readonly analytics?: AnalyticsPort;
}

interface PendingShow {
  resolve: (outcome: AdOutcome) => void;
}

interface PooledRewardedEntry {
  readonly adUnitId: string;
  readonly instance: RawRewardedAdInstance;
  ready: boolean;
  loading: Promise<void> | null;
  pending: PendingShow | null;
}

/**
 * Atomic rewarded & interstitial ad coordinator for mini-game drivers.
 */
export class DefaultAdService implements AdService {
  private readonly _rewardedPool = new Map<string, PooledRewardedEntry>();
  private readonly _interstitialPool = new Map<string, RawInterstitialAdInstance>();
  private _busy = false;
  private _destroyed = false;
  /** `[WXG-T-1202]` 插屏在飞清理钩：`onClose`/`onError`/`destroy()` 任一先到者消费一次。 */
  private _interstitialFinish: (() => void) | null = null;

  constructor(private readonly _opts: DefaultAdServiceOptions) {}

  isPlacementEnabled(placement: string): boolean {
    if (this._destroyed) return false;
    const id = this._opts.resolveAdUnitId(placement);
    return typeof id === 'string' && id.length > 0;
  }

  preload(placement: string): void {
    if (this._destroyed) return;
    const entry = this._ensureEntry(placement);
    if (!entry || entry.ready || entry.loading) return;
    this._opts.analytics?.track('ad_preload', { placement, adUnitId: entry.adUnitId });
    void this._loadEntry(entry).catch(() => {
      /* background preload failures stay silent until user requests show */
    });
  }

  async showRewarded(placement: string): Promise<AdOutcome> {
    if (this._destroyed) {
      return { status: 'unavailable', reason: 'destroyed' };
    }
    const adUnitId = this._opts.resolveAdUnitId(placement);
    if (!adUnitId) {
      return { status: 'unavailable', reason: 'unconfigured' };
    }
    if (this._busy) {
      return { status: 'busy' };
    }
    const entry = this._getOrCreateByUnitId(adUnitId);
    if (!entry) {
      return { status: 'unavailable', reason: 'api-missing' };
    }

    this._busy = true;
    this._opts.onBeforeShow?.();
    this._opts.analytics?.track('ad_show', { placement, adUnitId });

    try {
      if (!entry.ready) {
        await this._loadEntry(entry);
      }
      const outcome = await this._presentEntry(entry);
      if (outcome.status === 'rewarded') {
        this._opts.analytics?.track('ad_complete', { placement, adUnitId });
      } else if (outcome.status === 'skipped') {
        this._opts.analytics?.track('ad_skip', { placement, adUnitId });
      } else if (outcome.status === 'error') {
        this._opts.analytics?.track('ad_error', {
          placement,
          adUnitId,
          message: outcome.message,
          ...(outcome.code !== undefined ? { code: outcome.code } : {}),
        });
      }
      return outcome;
    } catch (err) {
      const normalized = normalizeAdError(err);
      this._opts.analytics?.track('ad_error', {
        placement,
        adUnitId,
        message: normalized.message,
        ...(normalized.code !== undefined ? { code: normalized.code } : {}),
      });
      return normalized;
    } finally {
      entry.pending = null;
      entry.ready = false;
      this._busy = false;
      this._opts.onAfterShow?.();
      if (!this._destroyed) {
        void this._loadEntry(entry).catch(() => {
          /* silent re-warm */
        });
      }
    }
  }

  async showInterstitial(placement: string): Promise<boolean> {
    if (this._destroyed || this._busy) return false;
    const adUnitId = this._opts.resolveInterstitialAdUnitId?.(placement);
    if (!adUnitId || !this._opts.createInterstitialAd) return false;
    let ad = this._interstitialPool.get(adUnitId);
    if (!ad) {
      const created = this._opts.createInterstitialAd(adUnitId);
      if (!created) return false;
      ad = created;
      this._interstitialPool.set(adUnitId, ad);
      // `[WXG-T-1202]` 建池时一次性绑定：close/error ⇒ 释放当次在飞互斥（无在飞时 no-op）。
      ad.onClose?.(() => this._releaseInterstitial());
      ad.onError?.(() => this._releaseInterstitial());
    }

    this._busy = true;
    this._opts.onBeforeShow?.();
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      this._interstitialFinish = null;
      this._busy = false;
      this._opts.onAfterShow?.();
    };
    const hasClose = typeof ad.onClose === 'function';
    if (hasClose) this._interstitialFinish = finish;

    try {
      await ad.load?.();
      await ad.show();
      this._opts.analytics?.track('interstitial_show', { placement, adUnitId });
      if (!hasClose) finish(); // 无 onClose 事件源 ⇒ show 结束即恢复（兼容既有假件）
      return true;
    } catch {
      finish();
      return false;
    }
  }

  private _releaseInterstitial(): void {
    const finish = this._interstitialFinish;
    this._interstitialFinish = null;
    finish?.();
  }

  destroy(): void {
    this._destroyed = true;
    // 在飞插屏兜底释放：destroy 也计「先到者」，`onAfterShow` 幂等恰 1 次。
    this._releaseInterstitial();
    this._busy = false;
    for (const entry of Array.from(this._rewardedPool.values())) {
      if (entry.pending) {
        entry.pending.resolve({ status: 'error', message: 'ad service destroyed' });
        entry.pending = null;
      }
      try {
        entry.instance.destroy?.();
      } catch {
        /* ignore */
      }
    }
    this._rewardedPool.clear();
    for (const ad of Array.from(this._interstitialPool.values())) {
      try {
        ad.destroy?.();
      } catch {
        /* ignore */
      }
    }
    this._interstitialPool.clear();
  }

  private _ensureEntry(placement: string): PooledRewardedEntry | null {
    const adUnitId = this._opts.resolveAdUnitId(placement);
    if (!adUnitId) return null;
    return this._getOrCreateByUnitId(adUnitId);
  }

  private _getOrCreateByUnitId(adUnitId: string): PooledRewardedEntry | null {
    const existing = this._rewardedPool.get(adUnitId);
    if (existing) return existing;
    const instance = this._opts.createRewardedAd(adUnitId);
    if (!instance) return null;

    const entry: PooledRewardedEntry = {
      adUnitId,
      instance,
      ready: false,
      loading: null,
      pending: null,
    };

    instance.onLoad?.(() => {
      entry.ready = true;
    });

    instance.onClose((res) => {
      entry.ready = false;
      const pending = entry.pending;
      if (!pending) return;
      entry.pending = null;
      pending.resolve(res?.isEnded === true ? { status: 'rewarded' } : { status: 'skipped' });
    });

    instance.onError?.((res) => {
      entry.ready = false;
      const pending = entry.pending;
      if (!pending) return;
      entry.pending = null;
      pending.resolve({
        status: 'error',
        ...(res?.errCode !== undefined ? { code: res.errCode } : {}),
        message: res?.errMsg ?? 'ad error',
      });
    });

    this._rewardedPool.set(adUnitId, entry);
    return entry;
  }

  private _loadEntry(entry: PooledRewardedEntry): Promise<void> {
    if (entry.loading) return entry.loading;
    const p = Promise.resolve(entry.instance.load())
      .then(() => {
        entry.ready = true;
      })
      .catch((err: unknown) => {
        entry.ready = false;
        throw err;
      })
      .finally(() => {
        entry.loading = null;
      });
    entry.loading = p;
    return p;
  }

  private async _presentEntry(entry: PooledRewardedEntry): Promise<AdOutcome> {
    return new Promise<AdOutcome>((resolve) => {
      entry.pending = { resolve };
      const attemptShow = async (): Promise<void> => {
        try {
          await entry.instance.show();
        } catch {
          // Show rejected (expired/unready): reload once and retry show.
          await this._loadEntry(entry);
          await entry.instance.show();
        }
      };
      attemptShow().catch((err: unknown) => {
        const pending = entry.pending;
        if (!pending) return;
        entry.pending = null;
        pending.resolve(normalizeAdError(err));
      });
    });
  }
}

function normalizeAdError(err: unknown): { status: 'error'; code?: number; message: string } {
  if (err && typeof err === 'object') {
    const rec = err as { message?: unknown; errMsg?: unknown; errCode?: unknown; code?: unknown };
    const code =
      typeof rec.errCode === 'number'
        ? rec.errCode
        : typeof rec.code === 'number'
          ? rec.code
          : undefined;
    const message =
      typeof rec.message === 'string'
        ? rec.message
        : typeof rec.errMsg === 'string'
          ? rec.errMsg
          : String(err);
    return code !== undefined ? { status: 'error', code, message } : { status: 'error', message };
  }
  return { status: 'error', message: String(err) };
}

/**
 * Wraps a legacy `RewardedAdProvider` (e.g. Web/Node MockRewardedAdProvider)
 * into the atomic `AdService` contract.
 */
export class ProviderBackedAdService implements AdService {
  private _busy = false;

  constructor(
    private readonly _provider: RewardedAdProvider,
    private readonly _enabled: boolean = true,
  ) {}

  isPlacementEnabled(_placement: string): boolean {
    return this._enabled;
  }

  preload(placement: string): void {
    if (!this._enabled) return;
    this._provider.load(placement);
  }

  showRewarded(placement: string): Promise<AdOutcome> {
    if (!this._enabled) {
      return Promise.resolve({ status: 'unavailable', reason: 'disabled' });
    }
    if (this._busy) {
      return Promise.resolve({ status: 'busy' });
    }
    this._busy = true;
    return new Promise<AdOutcome>((resolve) => {
      let settled = false;
      const done = (outcome: AdOutcome): void => {
        if (settled) return;
        settled = true;
        unsubClose();
        unsubErr();
        this._busy = false;
        resolve(outcome);
      };
      const unsubClose = this._provider.onClose((ev) => {
        done(ev.reason === 'completed' ? { status: 'rewarded' } : { status: 'skipped' });
      });
      const unsubErr = this._provider.onError((err) => {
        done({ status: 'error', message: err.message });
      });
      if (!this._provider.isReady()) {
        this._provider.load(placement);
      }
      this._provider.show();
    });
  }

  destroy(): void {
    this._provider.destroy();
  }
}
