/**
 * Fixed-capacity circular buffer with zero reallocation on `push()`.
 * Used for blackbox logs, breadcrumbs, and bounded memory telemetry sinks.
 */
export class RingBuffer<T> {
  private readonly _slots: Array<T | undefined>;
  private _head = 0;
  private _size = 0;
  private _dropped = 0;

  constructor(readonly capacity: number) {
    if (capacity < 1 || !Number.isFinite(capacity)) {
      throw new Error(`RingBuffer capacity must be >= 1 (got ${capacity})`);
    }
    this._slots = new Array<T | undefined>(capacity);
  }

  get size(): number {
    return this._size;
  }

  /** Total items overwritten since construction or last `clear()`. */
  get droppedCount(): number {
    return this._dropped;
  }

  push(item: T): void {
    this._slots[this._head] = item;
    this._head = (this._head + 1) % this.capacity;
    if (this._size < this.capacity) {
      this._size += 1;
    } else {
      this._dropped += 1;
    }
  }

  /** Snapshot stored items from oldest to newest (or last `limit` items). */
  toArray(limit?: number): T[] {
    if (this._size === 0) return [];
    const count = limit !== undefined && limit >= 0 ? Math.min(limit, this._size) : this._size;
    const out = new Array<T>(count);
    const startOffset = this._size - count;
    const oldest = (this._head - this._size + this.capacity) % this.capacity;
    for (let i = 0; i < count; i += 1) {
      const idx = (oldest + startOffset + i) % this.capacity;
      out[i] = this._slots[idx] as T;
    }
    return out;
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      this._slots[i] = undefined;
    }
    this._head = 0;
    this._size = 0;
    this._dropped = 0;
  }
}
