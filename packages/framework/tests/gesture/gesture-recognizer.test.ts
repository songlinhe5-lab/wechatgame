import { describe, expect, it, vi } from 'vitest';
import {
  GestureRecognizer,
  InputManager,
  type GestureEvent,
} from '../../src/gesture/index.js';
import { Viewport } from '../../src/render/index.js';

function screenPoint(viewport: Viewport, dx: number, dy: number): { x: number; y: number } {
  const out = { x: 0, y: 0 };
  viewport.designToScreen(out, dx, dy);
  return out;
}

describe('GestureRecognizer', () => {
  it('detects normal taps and instant same-frame down+up taps', () => {
    const vp = new Viewport(750, 1334);
    vp.resize(750, 1334);
    const input = new InputManager();
    const recognizer = new GestureRecognizer();
    const seen: GestureEvent[] = [];
    recognizer.on((ev) => seen.push(ev));

    // Normal press -> hold -> release within dragThreshold
    const p = screenPoint(vp, 200, 400);
    input.beginFrame();
    input.push({ id: 1, x: p.x, y: p.y, phase: 'down', time: 100 });
    expect(recognizer.update(input.snapshot, vp, 1 / 60)).toEqual([]);
    input.endFrame(1 / 60);

    input.beginFrame();
    input.push({ id: 1, x: p.x + 2, y: p.y + 3, phase: 'up', time: 140 });
    const events = recognizer.update(input.snapshot, vp, 1 / 60);
    input.endFrame(1 / 60);

    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('tap');
    expect(events[0]?.x).toBeCloseTo(202);
    expect(events[0]?.y).toBeCloseTo(397);

    // Same-frame instant press + release
    input.beginFrame();
    input.push({ id: 2, x: p.x, y: p.y, phase: 'down', time: 600 });
    input.push({ id: 2, x: p.x, y: p.y, phase: 'up', time: 605 });
    const instant = recognizer.update(input.snapshot, vp, 0.6);
    input.endFrame(0.6);
    expect(instant.map((e) => e.kind)).toEqual(['tap']);
    expect(seen.length).toBe(2);
  });

  it('detects double-tap within interval and slop, and ignores taps far apart', () => {
    const vp = new Viewport(750, 1334);
    vp.resize(750, 1334);
    const input = new InputManager();
    const recognizer = new GestureRecognizer({ doubleTapIntervalSec: 0.35, doubleTapSlop: 20 });
    const p = screenPoint(vp, 300, 500);

    // First instant tap at t=0.1s
    input.beginFrame();
    input.push({ id: 1, x: p.x, y: p.y, phase: 'down', time: 100 });
    input.push({ id: 1, x: p.x, y: p.y, phase: 'up', time: 110 });
    expect(recognizer.update(input.snapshot, vp, 0.1).map((e) => e.kind)).toEqual(['tap']);
    input.endFrame(0.1);

    // Second tap 0.2s later and 10px away -> emits tap + double-tap
    input.beginFrame();
    input.push({ id: 2, x: p.x + 10, y: p.y, phase: 'down', time: 300 });
    input.push({ id: 2, x: p.x + 10, y: p.y, phase: 'up', time: 310 });
    expect(recognizer.update(input.snapshot, vp, 0.2).map((e) => e.kind)).toEqual([
      'tap',
      'double-tap',
    ]);
    input.endFrame(0.2);

    // Third tap close in time does not chain a second double-tap
    input.beginFrame();
    input.push({ id: 3, x: p.x + 10, y: p.y, phase: 'down', time: 400 });
    input.push({ id: 3, x: p.x + 10, y: p.y, phase: 'up', time: 410 });
    expect(recognizer.update(input.snapshot, vp, 0.1).map((e) => e.kind)).toEqual(['tap']);
    input.endFrame(0.1);
  });

  it('emits long-press once after threshold and suppresses tap on release', () => {
    const vp = new Viewport(750, 1334);
    vp.resize(750, 1334);
    const input = new InputManager();
    const recognizer = new GestureRecognizer({ longPressSec: 0.4 });
    const p = screenPoint(vp, 150, 250);

    input.beginFrame();
    input.push({ id: 1, x: p.x, y: p.y, phase: 'down', time: 0 });
    expect(recognizer.update(input.snapshot, vp, 0)).toEqual([]);
    input.endFrame(0.25);

    input.beginFrame();
    expect(recognizer.update(input.snapshot, vp, 0.25)).toEqual([]);
    input.endFrame(0.2);

    input.beginFrame();
    const lp = recognizer.update(input.snapshot, vp, 0.2);
    expect(lp.map((e) => e.kind)).toEqual(['long-press']);
    input.endFrame(0.2);

    input.beginFrame();
    input.push({ id: 1, x: p.x, y: p.y, phase: 'up', time: 700 });
    expect(recognizer.update(input.snapshot, vp, 0.05)).toEqual([]);
    input.endFrame(0.05);
  });

  it('compensates deadzone on drag-start and detects swipe direction on quick release', () => {
    const vp = new Viewport(750, 1334);
    vp.resize(750, 1334);
    const input = new InputManager();
    const recognizer = new GestureRecognizer({
      dragThreshold: 8,
      swipeMinDistance: 40,
      swipeMinVelocity: 200,
    });
    const start = screenPoint(vp, 100, 300);

    input.beginFrame();
    input.push({ id: 1, x: start.x, y: start.y, phase: 'down', time: 0 });
    recognizer.update(input.snapshot, vp, 1 / 60);
    input.endFrame(1 / 60);

    // Move +12 screen X (12 design X) -> crosses 8 threshold with full deadzone latch
    input.beginFrame();
    input.push({ id: 1, x: start.x + 12, y: start.y, phase: 'move', time: 16 });
    const startEvents = recognizer.update(input.snapshot, vp, 0.02);
    input.endFrame(0.02);
    expect(startEvents.map((e) => e.kind)).toEqual(['drag-start']);
    expect(startEvents[0]?.dx).toBeCloseTo(12);
    expect(recognizer.isDragging).toBe(true);

    // Quick flick +60 screen X in 0.02s -> drag-move, then release -> drag-end + swipe('right')
    input.beginFrame();
    input.push({ id: 1, x: start.x + 72, y: start.y, phase: 'move', time: 32 });
    const moveEvents = recognizer.update(input.snapshot, vp, 0.02);
    input.endFrame(0.02);
    expect(moveEvents[0]?.kind).toBe('drag-move');
    expect(moveEvents[0]?.dx).toBeCloseTo(60);

    input.beginFrame();
    input.push({ id: 1, x: start.x + 72, y: start.y, phase: 'up', time: 40 });
    const endEvents = recognizer.update(input.snapshot, vp, 0.01);
    input.endFrame(0.01);
    expect(endEvents.map((e) => e.kind)).toEqual(['drag-end', 'swipe']);
    expect(endEvents[1]?.direction).toBe('right');
    expect(recognizer.isDragging).toBe(false);
  });

  it('tracks two-finger pinch without turning remaining finger into drag after finger 1 lifts', () => {
    const vp = new Viewport(750, 1334);
    vp.resize(750, 1334);
    const input = new InputManager();
    const recognizer = new GestureRecognizer();
    const f1 = screenPoint(vp, 200, 500);
    const f2 = screenPoint(vp, 300, 500);

    input.beginFrame();
    input.push({ id: 1, x: f1.x, y: f1.y, phase: 'down', time: 0 });
    input.push({ id: 2, x: f2.x, y: f2.y, phase: 'down', time: 0 });
    const pinchStart = recognizer.update(input.snapshot, vp, 1 / 60);
    input.endFrame(1 / 60);
    expect(pinchStart.map((e) => e.kind)).toEqual(['pinch-start']);
    expect(pinchStart[0]?.x).toBeCloseTo(250);
    expect(recognizer.isPinching).toBe(true);

    // Spread fingers from distance 100 -> 200 (2x scale)
    input.beginFrame();
    input.push({ id: 1, x: f1.x - 50, y: f1.y, phase: 'move', time: 16 });
    input.push({ id: 2, x: f2.x + 50, y: f2.y, phase: 'move', time: 16 });
    const pinchMove = recognizer.update(input.snapshot, vp, 1 / 60);
    input.endFrame(1 / 60);
    expect(pinchMove.map((e) => e.kind)).toEqual(['pinch-move']);
    expect(pinchMove[0]?.scale).toBeCloseTo(2);
    expect(pinchMove[0]?.scaleDelta).toBeCloseTo(2);

    // Finger 1 lifts while finger 2 stays down -> emits pinch-end and ignores finger 2
    input.beginFrame();
    input.push({ id: 1, x: f1.x - 50, y: f1.y, phase: 'up', time: 32 });
    const pinchEnd = recognizer.update(input.snapshot, vp, 1 / 60);
    input.endFrame(1 / 60);
    expect(pinchEnd.map((e) => e.kind)).toEqual(['pinch-end']);
    expect(recognizer.isPinching).toBe(false);

    // Moving finger 2 afterward produces zero spurious drag events
    input.beginFrame();
    input.push({ id: 2, x: f2.x + 120, y: f2.y, phase: 'move', time: 48 });
    expect(recognizer.update(input.snapshot, vp, 1 / 60)).toEqual([]);
    input.endFrame(1 / 60);

    // Cancel fires cleanly if active
    const unsub = vi.fn();
    recognizer.on(unsub);
    input.beginFrame();
    input.push({ id: 3, x: f1.x, y: f1.y, phase: 'down', time: 100 });
    recognizer.update(input.snapshot, vp, 1 / 60);
    input.endFrame(1 / 60);
    recognizer.cancel();
    expect(unsub).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'cancel' }));
  });
});
