/**
 * Beads runtime feature bundle (A3).
 */

import type { GameFeature } from '@wxgame/framework';
import { AnalyticsFeature } from './analytics-feature.js';
import { OtaMemoryFeature } from './ota-memory-feature.js';
import { PerfSampleFeature } from './perf-sample-feature.js';
import type { BeadsFeatureContext } from './types.js';

export type { BeadsFeatureContext } from './types.js';
export { AnalyticsFeature } from './analytics-feature.js';
export { OtaMemoryFeature } from './ota-memory-feature.js';
export { PerfSampleFeature } from './perf-sample-feature.js';

export function createBeadsFeatures(): GameFeature<BeadsFeatureContext>[] {
  return [
    new AnalyticsFeature(),
    new OtaMemoryFeature(),
    new PerfSampleFeature(),
  ];
}
