/**
 * `beads` 游戏专属广告位逻辑名（与 `@wxgame/framework` 解耦）。
 * 宿主（微信/抖音等）通过 `PlatformConfig.adUnitIds` 把这些逻辑名映射为真实 adUnitId。
 */
export const BEADS_AD_PLACEMENTS = {
  failContinue: 'fail-continue',
  trayExpand: 'tray-expand',
  staminaRefill: 'stamina-refill',
  powerupWindow: 'powerup-window',
  powerupRandom: 'powerup-random',
  powerupTray: 'powerup-tray',
  /** 过关结算 2× 领豆（§3.11 v2.16 / WXG-T-1191，日上限 `CLEAR_DOUBLE_AD_DAILY_LIMIT`）。 */
  clearDoubleCoins: 'clear-double-coins',
  /** 高阶珠面材质单局免费试用（§3.11 v2.16，日上限 `MATERIAL_TRIAL_AD_DAILY_LIMIT`）。 */
  materialTrial: 'material-trial',
} as const;

export type BeadsAdPlacement = (typeof BEADS_AD_PLACEMENTS)[keyof typeof BEADS_AD_PLACEMENTS];

/** 插屏位（§3.11 v2.16 温和自然断点，受 `INTERSTITIAL_*` 三闸频控）。 */
export const BEADS_INTERSTITIAL_PLACEMENTS = {
  naturalBreak: 'natural-break',
} as const;

export type BeadsInterstitialPlacement =
  (typeof BEADS_INTERSTITIAL_PLACEMENTS)[keyof typeof BEADS_INTERSTITIAL_PLACEMENTS];
