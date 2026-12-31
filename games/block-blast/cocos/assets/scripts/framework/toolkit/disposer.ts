/**
 * L1 Toolkit — deterministic lifecycle disposer for event unsubscribes & cleanups.
 */

export type DisposerFn = () => void;

export class EventDisposer {
  private readonly _fns: DisposerFn[] = [];

  get size(): number {
    return this._fns.length;
  }

  /** Register an unsubscribe / cleanup callback and return it for convenience. */
  add(fn: DisposerFn): DisposerFn {
    this._fns.push(fn);
    return fn;
  }

  /** Run all registered cleanups in reverse (LIFO) order and clear the list. */
  disposeAll(): void {
    for (let i = this._fns.length - 1; i >= 0; i -= 1) {
      const fn = this._fns[i]!;
      fn();
    }
    this._fns.length = 0;
  }
}
