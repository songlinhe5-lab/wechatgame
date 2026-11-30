/**
 * L2 Gesture Subsystem — engine-free design-space gesture recognizer.
 *
 * Implements {@link GestureRecognizerPort} with:
 *  - Tap & Double-Tap (window + spatial slop check)
 *  - Long-Press (suppresses if moved past drag threshold or pinched)
 *  - Single-finger Drag/Pan with L-infinity threshold and WXG-T-1107 first-frame deadzone latch
 *  - Two-finger Pinch around design-space midpoint (ADR-0015: lifting finger 1 never triggers drag tail)
 *  - Flick/Swipe detection on release with cardinal direction
 */

import type {
  GestureConfig,
  GestureEvent,
  GestureKind,
  GestureListener,
  GestureRecognizerPort,
  InputSnapshot,
  SwipeDirection,
} from '../contracts/gesture.js';
import type { ViewportLike } from '../contracts/primitives.js';

const DEFAULT_DRAG_THRESHOLD = 8;
const DEFAULT_LONG_PRESS_SEC = 0.45;
const DEFAULT_DOUBLE_TAP_INTERVAL_SEC = 0.3;
const DEFAULT_DOUBLE_TAP_SLOP = 24;
const DEFAULT_SWIPE_MIN_DIST = 48;
const DEFAULT_SWIPE_MIN_VELOCITY = 240;

export class GestureRecognizer implements GestureRecognizerPort {
  private readonly _dragThreshold: number;
  private readonly _longPressSec: number;
  private readonly _doubleTapIntervalSec: number;
  private readonly _doubleTapSlop: number;
  private readonly _swipeMinDistance: number;
  private readonly _swipeMinVelocity: number;

  private readonly _listeners: GestureListener[] = [];
  private readonly _events: GestureEvent[] = [];
  private readonly _pt1 = { x: 0, y: 0 };
  private readonly _pt2 = { x: 0, y: 0 };

  private _elapsedSec = 0;
  private _active = false;
  private _dragging = false;
  private _pinching = false;
  private _longPressed = false;
  private _startX = 0;
  private _startY = 0;
  private _curX = 0;
  private _curY = 0;
  private _holdTime = 0;
  private _velX = 0;
  private _velY = 0;

  private _pinchBaseDist = 0;
  private _pinchPrevDist = 0;
  private _pinchScale = 1;

  private _lastTapTimeSec = -Infinity;
  private _lastTapX = 0;
  private _lastTapY = 0;

  constructor(config: GestureConfig = {}) {
    this._dragThreshold = config.dragThreshold ?? DEFAULT_DRAG_THRESHOLD;
    this._longPressSec = config.longPressSec ?? DEFAULT_LONG_PRESS_SEC;
    this._doubleTapIntervalSec = config.doubleTapIntervalSec ?? DEFAULT_DOUBLE_TAP_INTERVAL_SEC;
    this._doubleTapSlop = config.doubleTapSlop ?? DEFAULT_DOUBLE_TAP_SLOP;
    this._swipeMinDistance = config.swipeMinDistance ?? DEFAULT_SWIPE_MIN_DIST;
    this._swipeMinVelocity = config.swipeMinVelocity ?? DEFAULT_SWIPE_MIN_VELOCITY;
  }

  get isDragging(): boolean {
    return this._dragging;
  }

  get isPinching(): boolean {
    return this._pinching;
  }

  on(listener: GestureListener): () => void {
    this._listeners.push(listener);
    return () => {
      const idx = this._listeners.indexOf(listener);
      if (idx >= 0) this._listeners.splice(idx, 1);
    };
  }

  cancel(): void {
    if (!this._active && !this._pinching) return;
    const ev = this._makeEvent('cancel', this._curX, this._curY, 0, 0, this._pinchScale, 1);
    this._resetActive();
    this._dispatch(ev);
  }

  reset(): void {
    this._resetActive();
    this._elapsedSec = 0;
    this._lastTapTimeSec = -Infinity;
    this._lastTapX = 0;
    this._lastTapY = 0;
    this._events.length = 0;
  }

  update(
    snapshot: InputSnapshot,
    viewport: ViewportLike,
    dtSec: number,
  ): readonly GestureEvent[] {
    this._events.length = 0;
    if (Number.isFinite(dtSec) && dtSec > 0) {
      this._elapsedSec += dtSec;
    }

    if (snapshot.justDown) {
      viewport.screenToDesign(this._pt1, snapshot.x, snapshot.y);
      this._active = true;
      this._dragging = false;
      this._pinching = false;
      this._longPressed = false;
      this._startX = this._pt1.x;
      this._startY = this._pt1.y;
      this._curX = this._pt1.x;
      this._curY = this._pt1.y;
      this._holdTime = 0;
      this._velX = 0;
      this._velY = 0;

      // Instant same-frame press + release counts as an immediate tap.
      if (snapshot.justUp) {
        this._emitTapAt(this._curX, this._curY, snapshot.holdTime);
        this._resetActive();
        return this._events;
      }
    }

    if (!this._active && !this._pinching) {
      return this._events;
    }

    // Two-finger pinch handling takes precedence over drag/tap.
    if (snapshot.isDown && snapshot.isDown2) {
      viewport.screenToDesign(this._pt1, snapshot.x, snapshot.y);
      viewport.screenToDesign(this._pt2, snapshot.x2, snapshot.y2);
      const midX = (this._pt1.x + this._pt2.x) * 0.5;
      const midY = (this._pt1.y + this._pt2.y) * 0.5;
      const dist = Math.hypot(this._pt2.x - this._pt1.x, this._pt2.y - this._pt1.y);

      if (!this._pinching) {
        if (this._dragging) {
          this._emit(
            this._makeEvent('drag-end', this._curX, this._curY, 0, 0, 1, 1),
          );
          this._dragging = false;
        }
        this._pinching = true;
        this._pinchBaseDist = dist > 0.001 ? dist : 1;
        this._pinchPrevDist = this._pinchBaseDist;
        this._pinchScale = 1;
        this._curX = midX;
        this._curY = midY;
        this._emit(this._makeEvent('pinch-start', midX, midY, 0, 0, 1, 1));
      } else {
        const nextScale = dist > 0.001 ? dist / this._pinchBaseDist : this._pinchScale;
        const scaleDelta = this._pinchPrevDist > 0.001 && dist > 0.001
          ? dist / this._pinchPrevDist
          : 1;
        const dx = midX - this._curX;
        const dy = midY - this._curY;
        this._pinchPrevDist = dist > 0.001 ? dist : this._pinchPrevDist;
        this._pinchScale = nextScale;
        this._curX = midX;
        this._curY = midY;
        if (Math.abs(scaleDelta - 1) > 1e-4 || Math.abs(dx) > 1e-4 || Math.abs(dy) > 1e-4) {
          this._emit(this._makeEvent('pinch-move', midX, midY, dx, dy, nextScale, scaleDelta));
        }
      }
      return this._events;
    }

    if (this._pinching) {
      this._emit(this._makeEvent('pinch-end', this._curX, this._curY, 0, 0, this._pinchScale, 1));
      // Do not promote remaining finger into drag after pinch ends (ADR-0015).
      this._resetActive();
      return this._events;
    }

    if (snapshot.isDown) {
      viewport.screenToDesign(this._pt1, snapshot.x, snapshot.y);
      this._holdTime = snapshot.holdTime;
      const stepDx = this._pt1.x - this._curX;
      const stepDy = this._pt1.y - this._curY;
      const safeDt = dtSec > 0 ? dtSec : 1 / 60;

      if (!this._dragging) {
        const moved = Math.max(
          Math.abs(this._pt1.x - this._startX),
          Math.abs(this._pt1.y - this._startY),
        );
        if (moved >= this._dragThreshold) {
          this._dragging = true;
          // Compensate first-frame deadzone loss (WXG-T-1107).
          const totalDx = this._pt1.x - this._startX;
          const totalDy = this._pt1.y - this._startY;
          this._curX = this._pt1.x;
          this._curY = this._pt1.y;
          this._velX = totalDx / safeDt;
          this._velY = totalDy / safeDt;
          this._emit(this._makeEvent('drag-start', this._curX, this._curY, totalDx, totalDy, 1, 1));
          return this._events;
        }

        if (!this._longPressed && this._holdTime >= this._longPressSec) {
          this._longPressed = true;
          this._emit(this._makeEvent('long-press', this._curX, this._curY, 0, 0, 1, 1));
        }
      } else {
        this._curX = this._pt1.x;
        this._curY = this._pt1.y;
        if (Math.abs(stepDx) > 1e-4 || Math.abs(stepDy) > 1e-4) {
          this._velX = stepDx / safeDt;
          this._velY = stepDy / safeDt;
          this._emit(this._makeEvent('drag-move', this._curX, this._curY, stepDx, stepDy, 1, 1));
        }
      }
      return this._events;
    }

    if (snapshot.justUp) {
      viewport.screenToDesign(this._pt1, snapshot.x, snapshot.y);
      const releaseDx = this._pt1.x - this._curX;
      const releaseDy = this._pt1.y - this._curY;
      this._curX = this._pt1.x;
      this._curY = this._pt1.y;
      this._holdTime = snapshot.holdTime;

      if (this._dragging) {
        this._emit(this._makeEvent('drag-end', this._curX, this._curY, releaseDx, releaseDy, 1, 1));
        this._maybeEmitSwipe();
      } else if (!this._longPressed) {
        this._emitTapAt(this._curX, this._curY, this._holdTime);
      }
      this._resetActive();
    }

    return this._events;
  }

  private _emitTapAt(x: number, y: number, holdTime: number): void {
    this._emit({
      kind: 'tap',
      x,
      y,
      startX: this._startX,
      startY: this._startY,
      dx: 0,
      dy: 0,
      totalDx: x - this._startX,
      totalDy: y - this._startY,
      scale: 1,
      scaleDelta: 1,
      velocityX: 0,
      velocityY: 0,
      holdTime,
    });

    const dtSinceLast = this._elapsedSec - this._lastTapTimeSec;
    const dist = Math.hypot(x - this._lastTapX, y - this._lastTapY);
    if (dtSinceLast <= this._doubleTapIntervalSec && dist <= this._doubleTapSlop) {
      this._emit({
        kind: 'double-tap',
        x,
        y,
        startX: this._startX,
        startY: this._startY,
        dx: 0,
        dy: 0,
        totalDx: 0,
        totalDy: 0,
        scale: 1,
        scaleDelta: 1,
        velocityX: 0,
        velocityY: 0,
        holdTime,
      });
      this._lastTapTimeSec = -Infinity;
    } else {
      this._lastTapTimeSec = this._elapsedSec;
      this._lastTapX = x;
      this._lastTapY = y;
    }
  }

  private _maybeEmitSwipe(): void {
    const totalDx = this._curX - this._startX;
    const totalDy = this._curY - this._startY;
    const dist = Math.hypot(totalDx, totalDy);
    const speed = Math.hypot(this._velX, this._velY);
    if (dist < this._swipeMinDistance || speed < this._swipeMinVelocity) return;

    const direction: SwipeDirection =
      Math.abs(totalDx) >= Math.abs(totalDy)
        ? totalDx >= 0
          ? 'right'
          : 'left'
        : totalDy >= 0
          ? 'up'
          : 'down';

    this._emit(this._makeEvent('swipe', this._curX, this._curY, 0, 0, 1, 1, direction));
  }

  private _makeEvent(
    kind: GestureKind,
    x: number,
    y: number,
    dx: number,
    dy: number,
    scale: number,
    scaleDelta: number,
    direction?: SwipeDirection,
  ): GestureEvent {
    return {
      kind,
      x,
      y,
      startX: this._startX,
      startY: this._startY,
      dx,
      dy,
      totalDx: x - this._startX,
      totalDy: y - this._startY,
      scale,
      scaleDelta,
      velocityX: this._velX,
      velocityY: this._velY,
      ...(direction !== undefined ? { direction } : {}),
      holdTime: this._holdTime,
    };
  }

  private _emit(event: GestureEvent): void {
    this._events.push(event);
    this._dispatch(event);
  }

  private _dispatch(event: GestureEvent): void {
    for (let i = 0; i < this._listeners.length; i += 1) {
      this._listeners[i]!(event);
    }
  }

  private _resetActive(): void {
    this._active = false;
    this._dragging = false;
    this._pinching = false;
    this._longPressed = false;
    this._holdTime = 0;
    this._velX = 0;
    this._velY = 0;
    this._pinchBaseDist = 0;
    this._pinchPrevDist = 0;
    this._pinchScale = 1;
  }
}
