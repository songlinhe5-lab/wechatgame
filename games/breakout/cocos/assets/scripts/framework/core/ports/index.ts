/**
 * Capability ports barrel — aggregates optional/replaceable host capabilities.
 */

import type { CapabilityPorts } from '../../contracts/platform';
import { NullAdService } from './ad-service';
import { NullAnalyticsPort } from './analytics';
import { NullCloudPort } from './cloud';
import { NullSocialPort } from './social';
import { NullHostLifecyclePort } from './lifecycle';

export type { CapabilityPorts };
export * from './types';
export * from './ad-service';
export * from './analytics';
export * from './cloud';
export * from './social';
export * from './lifecycle';

/** Create a complete set of safe no-op capabilities. */
export function createNullCapabilities(): CapabilityPorts {
  return {
    ads: new NullAdService(),
    analytics: new NullAnalyticsPort(),
    cloud: new NullCloudPort(),
    social: new NullSocialPort(),
    lifecycle: new NullHostLifecyclePort(),
  };
}
