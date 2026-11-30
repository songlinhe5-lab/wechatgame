import { describe, expect, it, vi } from 'vitest';
import { CONTRACTS_API_VERSION } from '../../src/contracts/index.js';
import { CooldownTimer, EventDisposer, createRng } from '../../src/toolkit/index.js';
import { App } from '../../src/runtime/index.js';

describe('L0 Contracts & L1 Toolkit Subpath Exports', () => {
  it('exposes frozen contract version and pure toolkit utilities', () => {
    expect(CONTRACTS_API_VERSION).toBe('1.0.0');
    expect(typeof App).toBe('function');

    const rng = createRng('seed-1');
    expect(rng.int(1, 10)).toBeGreaterThanOrEqual(1);

    const timer = new CooldownTimer(1.5);
    expect(timer.isReady).toBe(true);
    expect(timer.trigger()).toBe(true);
    expect(timer.isReady).toBe(false);
    expect(timer.trigger()).toBe(false);
    timer.tick(1.0);
    expect(timer.remaining).toBeCloseTo(0.5);
    timer.tick(0.5);
    expect(timer.isReady).toBe(true);
    timer.trigger();
    timer.reset();
    expect(timer.isReady).toBe(true);

    const log: number[] = [];
    const disposer = new EventDisposer();
    disposer.add(() => log.push(1));
    disposer.add(() => log.push(2));
    const spy = vi.fn(() => log.push(3));
    disposer.add(spy);
    expect(disposer.size).toBe(3);

    disposer.disposeAll();
    expect(log).toEqual([3, 2, 1]);
    expect(disposer.size).toBe(0);
    disposer.disposeAll();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
