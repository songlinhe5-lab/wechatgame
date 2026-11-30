/**
 * Periodic performance snapshot sampler (A3).
 * Emits strongly-typed `system:perf-sample` events every 600 fixed steps.
 */

import type { EventBus, FrameworkSystemEvents, GameFeature } from '../../framework/index';
import type { BeadsFeatureContext } from './types';

const PERF_SAMPLE_INTERVAL_STEPS = 600;

export class PerfSampleFeature implements GameFeature<BeadsFeatureContext> {
  readonly id = 'perf-sample';
  private _ctx: BeadsFeatureContext | null = null;
  private _counter = 0;

  init(ctx: BeadsFeatureContext): void {
    this._ctx = ctx;
    this._counter = 0;
  }

  update(_dt: number): void {
    const ctx = this._ctx;
    if (!ctx) return;
    if (this._counter++ < PERF_SAMPLE_INTERVAL_STEPS) return;
    this._counter = 0;
    const snap = ctx.services.getPerformance?.();
    if (!snap) return;
    const sysBus = ctx.services.events as unknown as EventBus<FrameworkSystemEvents>;
    sysBus.emit('system:perf-sample', snap);
  }

  dispose(): void {
    this._ctx = null;
    this._counter = 0;
  }
}
