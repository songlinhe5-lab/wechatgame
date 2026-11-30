/**
 * Platform-agnostic analytics and error reporting port.
 */

import type { AnalyticsParams, AnalyticsPort } from '../../contracts/platform.js';

export type { AnalyticsParams, AnalyticsPort };

/** No-op analytics sink used when host telemetry is absent. */
export class NullAnalyticsPort implements AnalyticsPort {
  track(_event: string, _params?: AnalyticsParams): void {}
  reportError(_error: Error | string, _context?: AnalyticsParams): void {}
  setUserProps(_props: AnalyticsParams): void {}
}
