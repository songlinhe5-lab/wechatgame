/**
 * Block Blast IAA 双态编排器（零 wx/cc/DOM）。
 * - 冷启动无 adUnitId：换一换/复活每局各免费 1 次、插屏静默跳过、Banner 隐藏零报错；
 * - 正式 IAA：激励单飞 + 插屏前 2 局免打扰与 60s 冷却 + Banner 仅 playing 显示。
 */

import type { GameServices } from '@wxgame/framework';
import {
  BLOCK_BLAST_AD_PLACEMENTS,
  BLOCK_BLAST_INTERSTITIAL_PLACEMENTS,
} from '../config/ad-placements.js';
import {
  INTERSTITIAL_COOLDOWN_MS,
  INTERSTITIAL_MIN_GAMES,
  MAX_REFRESH_PER_RUN,
} from '../config/tuning.js';
import type { PlayerProfile } from './ProfileStore.js';

export type BlockBlastRewardedPlacement =
  (typeof BLOCK_BLAST_AD_PLACEMENTS)[keyof typeof BLOCK_BLAST_AD_PLACEMENTS];

/** 与框架 `BannerAdPort` 结构同构（游戏侧不依赖平台实现）。 */
export interface BannerAdPortLike {
  readonly configured: boolean;
  readonly heightDp: number;
  show(): void;
  hide(): void;
  onResize(cb: (heightDp: number) => void): () => void;
  destroy(): void;
}

export const COLD_START_FREE_REFRESH_PER_RUN = 1;
export const COLD_START_FREE_REVIVES_PER_RUN = 1;

export interface AdCoordinatorOptions {
  readonly services?: GameServices | null;
  readonly onRequestRewardedAd?: (
    placement: BlockBlastRewardedPlacement,
    onGranted: () => void,
    onCancelled?: () => void,
  ) => void;
  readonly bannerAd?: BannerAdPortLike | null;
}

export class AdCoordinator {
  private readonly _services: GameServices | null;
  private readonly _hook: AdCoordinatorOptions['onRequestRewardedAd'];
  private readonly _bannerAd: BannerAdPortLike | null;
  private _unsubResize: (() => void) | null = null;

  constructor(options: AdCoordinatorOptions = {}) {
    this._services = options.services ?? null;
    this._hook = options.onRequestRewardedAd;
    this._bannerAd = options.bannerAd ?? null;
  }

  private _ads() {
    return this._services?.capabilities?.ads ?? null;
  }

  /** 显式钩子或宿主能力声明可用 ⇒ 正式 IAA；否则冷启动降级。 */
  isRewardedConfigured(placement: BlockBlastRewardedPlacement): boolean {
    if (this._hook) return true;
    return this._ads()?.isPlacementEnabled(placement) === true;
  }

  getMaxRefreshesPerRun(): number {
    return this.isRewardedConfigured(BLOCK_BLAST_AD_PLACEMENTS.refreshTray)
      ? MAX_REFRESH_PER_RUN
      : COLD_START_FREE_REFRESH_PER_RUN;
  }

  getMaxRevivesPerRun(coreMax: number): number {
    return this.isRewardedConfigured(BLOCK_BLAST_AD_PLACEMENTS.reviveClear3x3)
      ? coreMax
      : Math.min(coreMax, COLD_START_FREE_REVIVES_PER_RUN);
  }

  /** 仅对宿主声明启用的位预载，避免空 adUnitId 产生宿主噪音。 */
  preloadAll(): void {
    const ads = this._ads();
    if (!ads) return;
    const all = [
      ...Object.values(BLOCK_BLAST_AD_PLACEMENTS),
      ...Object.values(BLOCK_BLAST_INTERSTITIAL_PLACEMENTS),
    ];
    for (let i = 0; i < all.length; i += 1) {
      const p = all[i]!;
      if (ads.isPlacementEnabled(p) === true) ads.preload(p);
    }
  }

  /**
   * 激励请求：钩子透传 > 冷启动同步发奖 > 正式 IAA（仅 rewarded 发奖，
   * 其余状态或 reject 一律取消，绝不挂死 `adPending`）。
   */
  requestRewarded(
    placement: BlockBlastRewardedPlacement,
    onGranted: () => void,
    onCancelled?: () => void,
  ): void {
    if (this._hook) {
      this._hook(placement, onGranted, onCancelled);
      return;
    }
    if (!this.isRewardedConfigured(placement)) {
      onGranted();
      return;
    }
    const ads = this._ads();
    if (!ads) {
      onCancelled?.();
      return;
    }
    let pending: Promise<{ readonly status: string }>;
    try {
      pending = ads.showRewarded(placement);
    } catch {
      onCancelled?.();
      return;
    }
    pending.then(
      (outcome) => (outcome?.status === 'rewarded' ? onGranted() : onCancelled?.()),
      () => onCancelled?.(),
    );
  }

  /** 插屏：前 2 局免打扰 + 60s 冷却（严格 >）。成功则返回 true 并回调持久化时间戳。 */
  maybeShowInterstitial(
    profile: PlayerProfile,
    nowMs: number,
    onShown: (nowMs: number) => void,
  ): Promise<boolean> {
    if (!Number.isFinite(nowMs)) return Promise.resolve(false);
    if (!(profile.completedGames > INTERSTITIAL_MIN_GAMES)) return Promise.resolve(false);
    if (!(nowMs - profile.lastInterstitialAtMs > INTERSTITIAL_COOLDOWN_MS)) {
      return Promise.resolve(false);
    }
    const ads = this._ads();
    if (!ads?.showInterstitial) return Promise.resolve(false);
    let pending: Promise<boolean>;
    try {
      pending = ads.showInterstitial(BLOCK_BLAST_INTERSTITIAL_PLACEMENTS.gameOver);
    } catch {
      return Promise.resolve(false);
    }
    return Promise.resolve(pending).then(
      (shown) => (shown === true ? (onShown(nowMs), true) : false),
      () => false,
    );
  }

  /** 仅 playing 且 Banner 已配置时显示，其余页面隐藏。 */
  syncBannerVisibility(screen: string): void {
    const banner = this._bannerAd;
    if (screen === 'playing' && banner?.configured) banner.show();
    else banner?.hide();
  }

  bindBannerResize(cb: (heightDp: number) => void): void {
    this._unsubResize?.();
    this._unsubResize = this._bannerAd?.onResize(cb) ?? null;
  }

  dispose(): void {
    this._unsubResize?.();
    this._unsubResize = null;
    const banner = this._bannerAd;
    if (!banner) return;
    try {
      banner.hide();
      banner.destroy();
    } catch {
      /* ignore */
    }
  }
}
