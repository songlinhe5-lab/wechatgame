/**
 * OTA update & memory pressure feature (A3):
 * routes lifecycle callbacks into strongly-typed `FrameworkSystemEvents`
 * and shrinks the bead bake LRU cache on memory warning.
 */

import type { EventBus, FrameworkSystemEvents, GameFeature } from '../../framework/index';
import type { BeadsFeatureContext } from './types';

export class OtaMemoryFeature implements GameFeature<BeadsFeatureContext> {
  readonly id = 'ota-memory';
  private readonly _unsubs: Array<() => void> = [];
  private _memoryWarningCount = 0;

  init(ctx: BeadsFeatureContext): void {
    const sysBus = ctx.services.events as unknown as EventBus<FrameworkSystemEvents>;
    const lifecycle = ctx.services.capabilities?.lifecycle;

    const onUpdateReady = lifecycle?.onUpdateReady ?? ctx.services.onUpdateReady;
    if (onUpdateReady) {
      const off = onUpdateReady(() => {
        sysBus.emit('system:update-ready', null);
      });
      if (typeof off === 'function') this._unsubs.push(off);
    }

    const onMemoryWarning = lifecycle?.onMemoryWarning ?? ctx.services.onMemoryWarning;
    if (onMemoryWarning) {
      const off = onMemoryWarning(() => {
        this._memoryWarningCount += 1;
        ctx.shrinkBakeCache();
        sysBus.emit('system:memory-warning', { count: this._memoryWarningCount });
      });
      if (typeof off === 'function') this._unsubs.push(off);
    }
  }

  dispose(): void {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]!();
    }
    this._unsubs.length = 0;
    this._memoryWarningCount = 0;
  }
}
