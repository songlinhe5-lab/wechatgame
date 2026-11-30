/**
 * @frozen-contract ADR-0040
 * L0 Core Contracts — pointer input & multi-touch gesture recognizer contracts.
 */

import type { ViewportLike } from './primitives.js';

export type PointerPhase = 'down' | 'move' | 'up' | 'cancel';

export interface PointerSample {
  /** Numeric pointer id; mouse is 0, touches are >= 1. */
  readonly id: number;
  /** Raw screen-space position in CSS pixels. */
  readonly x: number;
  readonly y: number;
  readonly phase: PointerPhase;
  /** Timestamp in milliseconds (monotonic). */
  readonly time: number;
}

/** Per-frame, read-only view of pointer state. */
export interface InputSnapshot {
  readonly isDown: boolean;
  readonly justDown: boolean;
  readonly justUp: boolean;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly holdTime: number;
  readonly isDown2: boolean;
  readonly x2: number;
  readonly y2: number;
  readonly dx2: number;
  readonly dy2: number;
}

export type GestureKind =
  | 'tap'
  | 'double-tap'
  | 'long-press'
  | 'drag-start'
  | 'drag-move'
  | 'drag-end'
  | 'pinch-start'
  | 'pinch-move'
  | 'pinch-end'
  | 'swipe'
  | 'cancel';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export interface GestureEvent {
  readonly kind: GestureKind;
  /** Current position (or pinch midpoint) in design-space units. */
  readonly x: number;
  readonly y: number;
  readonly startX: number;
  readonly startY: number;
  readonly dx: number;
  readonly dy: number;
  readonly totalDx: number;
  readonly totalDy: number;
  /** Cumulative pinch scale factor relative to pinch-start (1 when not pinching). */
  readonly scale: number;
  /** Incremental pinch scale ratio since the previous frame (1 when not pinching). */
  readonly scaleDelta: number;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly direction?: SwipeDirection;
  readonly holdTime: number;
}

export interface GestureConfig {
  readonly dragThreshold?: number;
  readonly longPressSec?: number;
  readonly doubleTapIntervalSec?: number;
  readonly doubleTapSlop?: number;
  readonly swipeMinDistance?: number;
  readonly swipeMinVelocity?: number;
}

export type GestureListener = (event: Readonly<GestureEvent>) => void;

export interface GestureRecognizerPort {
  update(snapshot: InputSnapshot, viewport: ViewportLike, dtSec: number): readonly GestureEvent[];
  on(listener: GestureListener): () => void;
  cancel(): void;
  reset(): void;
  readonly isDragging: boolean;
  readonly isPinching: boolean;
}
