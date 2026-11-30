/**
 * Cross-platform social, leaderboard, customer-service, and revisit port.
 */

import type { SocialPort } from '../../contracts/platform.js';
import type { ShareOptions } from '../haptics.js';
import type { OpenDataProvider } from '../opendata/provider.js';

export type { SocialPort };

/** No-op social port for Node / unconfigured hosts. */
export class NullSocialPort implements SocialPort {
  readonly openData?: OpenDataProvider;
  share(_opts?: ShareOptions): void {}
  setPassiveShare(_opts: ShareOptions): void {}

  submitRankScore(_board: string, _key: string, _score: number): Promise<boolean> {
    return Promise.resolve(false);
  }

  openCustomerService(): Promise<boolean> {
    return Promise.resolve(false);
  }

  requestSubscribe(_templateIds: readonly string[]): Promise<Readonly<Record<string, boolean>>> {
    return Promise.resolve({});
  }

  checkSidebarAvailable(): Promise<boolean> {
    return Promise.resolve(false);
  }

  navigateToSidebar(): Promise<boolean> {
    return Promise.resolve(false);
  }
}
