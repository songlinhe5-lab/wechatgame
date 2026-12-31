export interface AdConfig {
  readonly rewardedUnitId?: string;
  readonly interstitialUnitId?: string;
  readonly bannerUnitId?: string;
  /** Minimum completed games before first interstitial (spec: skip first 2 games). */
  readonly interstitialMinGames?: number;
  /** Minimum interval in ms between interstitials (spec: > 60s). */
  readonly interstitialCooldownMs?: number;
}

export interface RewardedAdOutcome {
  readonly completed: boolean;
  readonly reason?: 'not_configured' | 'cancelled' | 'error';
}

const DEFAULT_MIN_GAMES = 2;
const DEFAULT_COOLDOWN_MS = 60_000;

/**
 * Thin WeChat IAA ad adapter skeleton (Rewarded Video + Interstitial frequency cap + Banner).
 * Concrete `wx.createRewardedVideoAd` / `createInterstitialAd` / `createBannerAd` bindings
 * plug in during Week 3 once Ad Unit IDs are provisioned.
 */
export class AdAdapter {
  private readonly config: Required<AdConfig>;
  private completedGames = 0;
  private lastInterstitialAtMs = -Infinity;

  constructor(config: AdConfig = {}) {
    this.config = {
      rewardedUnitId: config.rewardedUnitId ?? '',
      interstitialUnitId: config.interstitialUnitId ?? '',
      bannerUnitId: config.bannerUnitId ?? '',
      interstitialMinGames: config.interstitialMinGames ?? DEFAULT_MIN_GAMES,
      interstitialCooldownMs: config.interstitialCooldownMs ?? DEFAULT_COOLDOWN_MS,
    };
  }

  recordGameCompleted(): void {
    this.completedGames += 1;
  }

  canShowInterstitial(nowMs: number = Date.now()): boolean {
    if (this.completedGames <= this.config.interstitialMinGames) return false;
    return nowMs - this.lastInterstitialAtMs > this.config.interstitialCooldownMs;
  }

  async showInterstitial(nowMs: number = Date.now()): Promise<boolean> {
    if (!this.canShowInterstitial(nowMs)) return false;
    if (!this.config.interstitialUnitId) return false;
    this.lastInterstitialAtMs = nowMs;
    return true;
  }

  async showRewardedVideo(): Promise<RewardedAdOutcome> {
    if (!this.config.rewardedUnitId) {
      return { completed: false, reason: 'not_configured' };
    }
    return { completed: true };
  }
}
