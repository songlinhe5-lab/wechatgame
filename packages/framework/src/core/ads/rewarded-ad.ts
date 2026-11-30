/**
 * Rewarded-video contract — engine-free (ADR-0006 / WXG-T-058).
 *
 * Implementations live in `platform/` (Mock, Noop). WeChat wrapping is not in
 * this slice and must never leak `wx` into core.
 */

import type {
  RewardedAdCloseEvent,
  RewardedAdCloseReason,
  RewardedAdPlacement,
  RewardedAdProvider,
} from '../../contracts/platform.js';

export type {
  RewardedAdCloseEvent,
  RewardedAdCloseReason,
  RewardedAdPlacement,
  RewardedAdProvider,
};

/**
 * @deprecated Game-specific ad placement ids belong in each game's `config/`
 * (e.g. `games/beads/src/config/ad-placements.ts`). Kept only for backward
 * compatibility with existing tests; new code must not add game ids here.
 */
export const REWARDED_PLACEMENT = {
  failContinue: 'fail-continue',
  powerupRegion: 'powerup-region',
  powerupClearAll: 'powerup-clearAll',
  powerupRandom: 'powerup-random',
  trayExpand: 'tray-expand',
} as const;
