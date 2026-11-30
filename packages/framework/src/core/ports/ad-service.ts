/**
 * High-level atomic ad service port — hides platform-specific load/show/retry/audio/lock details.
 */

import type { AdOutcome, AdService } from '../../contracts/platform.js';

export type { AdOutcome, AdService };

/** Safe default when no ad SDK is configured or running in headless/Node environments. */
export class NullAdService implements AdService {
  isPlacementEnabled(_placement: string): boolean {
    return false;
  }

  preload(_placement: string): void {}

  showRewarded(_placement: string): Promise<AdOutcome> {
    return Promise.resolve({ status: 'unavailable', reason: 'no-ad-service' });
  }

  showInterstitial(_placement: string): Promise<boolean> {
    return Promise.resolve(false);
  }

  destroy(): void {}
}
