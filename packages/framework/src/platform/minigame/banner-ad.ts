/**
 * Thin BannerAdPort (A1) — zero L0 contract changes. Hosts without an ad unit
 * id or banner API degrade to `NoopBannerAdPort` (never calls createBannerAd).
 */

import type { MiniGameDriver, RawBannerAdInstance, RawBannerAdResizeEvent } from './driver.js';

export interface BannerAdPort {
  readonly configured: boolean;
  readonly heightDp: number;
  show(): void;
  hide(): void;
  onResize(cb: (heightDp: number) => void): () => void;
  destroy(): void;
}

export class NoopBannerAdPort implements BannerAdPort {
  readonly configured = false;
  readonly heightDp = 0;
  show(): void {}
  hide(): void {}
  onResize(_cb: (heightDp: number) => void): () => void {
    return () => {};
  }
  destroy(): void {}
}

const DEFAULT_BANNER_HEIGHT_DP = 100;

type AdError = { errMsg?: string; errCode?: number };

function safe(fn: () => void): void {
  try {
    fn();
  } catch {
    /* ignore host errors */
  }
}

export class MiniGameBannerAdPort implements BannerAdPort {
  readonly configured: boolean;
  private readonly _driver: MiniGameDriver;
  private _ad: RawBannerAdInstance | null = null;
  private _heightDp = 0;
  private readonly _cbs: Array<(heightDp: number) => void> = [];
  private _resizeHandler: ((res: RawBannerAdResizeEvent) => void) | null = null;
  private _errorHandler: ((err: AdError) => void) | null = null;

  constructor(driver: MiniGameDriver, adUnitId?: string) {
    this._driver = driver;
    const id = typeof adUnitId === 'string' ? adUnitId.trim() : '';
    const create = driver.createBannerAd;
    if (!id || typeof create !== 'function') {
      this.configured = false;
      return;
    }
    const metrics = driver.getWindowMetrics();
    let ad: RawBannerAdInstance | null = null;
    safe(() => {
      ad = create.call(driver, id, {
        left: 0,
        width: metrics.windowWidth,
        top: Math.max(0, metrics.windowHeight - DEFAULT_BANNER_HEIGHT_DP),
      });
    });
    if (!ad) {
      this.configured = false;
      return;
    }
    this._ad = ad;
    this.configured = true;
    this._resizeHandler = (res: RawBannerAdResizeEvent) => this._handleResize(res);
    this._errorHandler = () => {};
    safe(() => (ad as RawBannerAdInstance).onResize?.(this._resizeHandler!));
    safe(() => (ad as RawBannerAdInstance).onError?.(this._errorHandler!));
  }

  get heightDp(): number {
    return this._heightDp;
  }

  private _handleResize(res: RawBannerAdResizeEvent): void {
    const h = res?.height;
    if (typeof h !== 'number' || !Number.isFinite(h) || h <= 0) return;
    this._heightDp = h;
    if (this._ad?.style) {
      const metrics = this._driver.getWindowMetrics();
      this._ad.style.top = Math.max(0, metrics.windowHeight - h);
    }
    const snapshot = this._cbs.slice();
    for (let i = 0; i < snapshot.length; i += 1) snapshot[i]!(h);
  }

  show(): void {
    safe(() => {
      const out = this._ad?.show();
      if (out && typeof (out as Promise<unknown>).catch === 'function') {
        (out as Promise<unknown>).catch(() => {});
      }
    });
  }

  hide(): void {
    safe(() => this._ad?.hide());
  }

  onResize(cb: (heightDp: number) => void): () => void {
    this._cbs.push(cb);
    return () => {
      const idx = this._cbs.indexOf(cb);
      if (idx >= 0) this._cbs.splice(idx, 1);
    };
  }

  destroy(): void {
    const ad = this._ad;
    this._cbs.length = 0;
    if (this._resizeHandler) safe(() => ad?.offResize?.(this._resizeHandler!));
    if (this._errorHandler) safe(() => ad?.offError?.(this._errorHandler!));
    this._resizeHandler = null;
    this._errorHandler = null;
    if (ad) {
      safe(() => ad.hide());
      safe(() => ad.destroy?.());
    }
    this._ad = null;
  }
}
