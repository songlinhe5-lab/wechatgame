/**
 * Bounded circular breadcrumb trail for root-cause context on errors/exports.
 */

import { RingBuffer } from './ring-buffer.js';
import type { Breadcrumb } from './types.js';

export interface BreadcrumbTrackerOptions {
  readonly capacity?: number;
  readonly clock?: () => number;
}

export class BreadcrumbTracker {
  private readonly _buffer: RingBuffer<Breadcrumb>;
  private readonly _clock: () => number;

  constructor(options: BreadcrumbTrackerOptions = {}) {
    this._buffer = new RingBuffer<Breadcrumb>(options.capacity ?? 80);
    this._clock = options.clock ?? ((): number => Date.now());
  }

  record(category: string, message: string, data?: Readonly<Record<string, unknown>>): void {
    this._buffer.push({
      ts: this._clock(),
      category,
      message,
      ...(data !== undefined ? { data } : {}),
    });
  }

  snapshot(limit?: number): Breadcrumb[] {
    return this._buffer.toArray(limit);
  }

  clear(): void {
    this._buffer.clear();
  }
}
