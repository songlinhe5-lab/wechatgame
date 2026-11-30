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
} as const;

export type BeadsAdPlacement = (typeof BEADS_AD_PLACEMENTS)[keyof typeof BEADS_AD_PLACEMENTS];
