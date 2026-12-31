/**
 * Strongly-typed framework system events emitted on the shared EventBus.
 */

import type { PerformanceSnapshot } from '../performance/performance';
import type { HostErrorInfo } from '../ports/lifecycle';

export interface FrameworkSystemEvents extends Record<string, unknown> {
  'system:update-ready': null;
  'system:memory-warning': { readonly count: number };
  'system:perf-sample': PerformanceSnapshot;
  'system:error': HostErrorInfo;
}
