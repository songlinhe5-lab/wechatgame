/**
 * Capability ports barrel — aggregates optional/replaceable host capabilities.
 */

import type { CapabilityPorts } from '../../contracts/platform.js';
import { NullAdService } from './ad-service.js';
import { NullAnalyticsPort } from './analytics.js';
import { NullCloudPort } from './cloud.js';
import { NullSocialPort } from './social.js';
import { NullHostLifecyclePort } from './lifecycle.js';

export type { CapabilityPorts };
export * from './types.js';
export * from './ad-service.js';
export * from './analytics.js';
export * from './cloud.js';
export * from './social.js';
export * from './lifecycle.js';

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
