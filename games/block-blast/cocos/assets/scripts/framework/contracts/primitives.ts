/**
 * @frozen-contract ADR-0040
 * L0 Core Contracts — foundational domain & utility interfaces.
 * Zero runtime logic, zero platform/engine dependencies.
 */

export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  /** All keys this storage owns, used for namespaced cleanup/telemetry. */
  keys(): string[];
  clear(): void;
}

/** A save document must expose a numeric schema version. */
export interface SaveDocument {
  version: number;
}

export interface Rng {
  /** Raw uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  float(min: number, max: number): number;
  /** Uniform integer in [min, max] (inclusive). */
  int(min: number, max: number): number;
  /** True with probability `p` (default 0.5). */
  bool(p?: number): boolean;
  /** Uniform pick from a non-empty array. Throws on empty input. */
  pick<T>(items: readonly T[]): T;
  /** Fisher-Yates shuffle, in place. Returns the same array for chaining. */
  shuffle<T>(items: T[]): T[];
  /** Derive an independent, deterministically-seeded child generator. */
  fork(salt?: string | number): Rng;
  /** Serialisable state so saves can persist the exact stream position. */
  readonly state: number;
}

export type EventMap = Record<string, unknown>;
export type EventHandler<T> = (payload: T) => void;

/** Tactile-feedback kind. Maps to the narrowest shape each host can produce. */
export type HapticKind =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'selection'
  | 'success'
  | 'warning'
  | 'error';

/** Content a game wants to share. */
export interface ShareOptions {
  readonly title?: string;
  readonly imageUrl?: string;
  readonly query?: string;
}

/** Screen-space rectangle in logical px (dp), origin = top-left, y down. */
export interface CapsuleRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface FitResult {
  /** Uniform scale factor from design units to screen pixels. */
  readonly scale: number;
  /** Screen-pixel offset of the design rect's bottom-left corner. */
  readonly offsetX: number;
  readonly offsetY: number;
  /** Size of the design rect on screen, in pixels. */
  readonly viewWidth: number;
  readonly viewHeight: number;
  /** Total screen size the viewport was fitted to. */
  readonly screenWidth: number;
  readonly screenHeight: number;
}

export interface ViewportLike {
  readonly designWidth: number;
  readonly designHeight: number;
  readonly fit: FitResult;
  screenToDesign(
    out: { x: number; y: number },
    screenX: number,
    screenY: number,
  ): { x: number; y: number };
}

export interface GameFeature<TCtx> {
  readonly id: string;
  init(ctx: TCtx): void;
  update?(dt: number): void;
  dispose?(): void;
}
