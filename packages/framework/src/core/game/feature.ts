/**
 * Pluggable feature registry — keeps live-ops, telemetry, OTA, and debug tools decoupled from core logic.
 */

import type { GameFeature } from '../../contracts/primitives.js';

export type { GameFeature };

/** Manages lifecycle of registered features in deterministic registration order. */
export class FeatureRegistry<TCtx> {
  private readonly _features: GameFeature<TCtx>[] = [];
  private _initialized = false;

  register(feature: GameFeature<TCtx>): this {
    this._features.push(feature);
    return this;
  }

  initAll(ctx: TCtx): void {
    if (this._initialized) return;
    this._initialized = true;
    for (let i = 0; i < this._features.length; i += 1) {
      this._features[i]!.init(ctx);
    }
  }

  updateAll(dt: number): void {
    if (!this._initialized) return;
    for (let i = 0; i < this._features.length; i += 1) {
      this._features[i]!.update?.(dt);
    }
  }

  disposeAll(): void {
    for (let i = this._features.length - 1; i >= 0; i -= 1) {
      this._features[i]!.dispose?.();
    }
    this._initialized = false;
  }

  get size(): number {
    return this._features.length;
  }
}
