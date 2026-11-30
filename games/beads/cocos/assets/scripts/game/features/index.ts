/**
 * Beads runtime feature bundle (A3).
 */

import type { GameFeature } from '../../framework/index';
import { AnalyticsFeature } from './analytics-feature';
import { OtaMemoryFeature } from './ota-memory-feature';
import { PerfSampleFeature } from './perf-sample-feature';
import type { BeadsFeatureContext } from './types';

export type { BeadsFeatureContext } from './types';
export { AnalyticsFeature } from './analytics-feature';
export { OtaMemoryFeature } from './ota-memory-feature';
export { PerfSampleFeature } from './perf-sample-feature';

export function createBeadsFeatures(): GameFeature<BeadsFeatureContext>[] {
  return [
    new AnalyticsFeature(),
    new OtaMemoryFeature(),
    new PerfSampleFeature(),
  ];
}
