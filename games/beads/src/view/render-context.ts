/**
 * Explicit rendering runtime context for beads view layer (A4).
 *
 * Centralizes injected visual resolvers (bitmaps, skin ownership, tint/bake runtimes,
 * and live design height) while remaining compatible with legacy module setters.
 */

import { liveDesignHeight as defaultLiveDesignHeight } from '../config/tuning/layout.js';

import {
  getBeadBakeRuntime as defaultGetBeadBakeRuntime,
  getBeadTintRuntime as defaultGetBeadTintRuntime,
  type BeadBakeRuntime,
  type BeadTintRuntime,
} from './bead-render.js';
import { menuBitmapReady } from './bitmap-ready.js';

export interface BeadsRenderContext {
  isMenuBitmapReady(textureId: string): boolean;
  isSkinOwned(skinId: string): boolean;
  getBeadTintRuntime(): BeadTintRuntime | undefined;
  getBeadBakeRuntime(): BeadBakeRuntime | undefined;
  liveDesignHeight(): number;
}

export interface BeadsRenderContextOverrides {
  isMenuBitmapReady?: (textureId: string) => boolean;
  isSkinOwned?: (skinId: string) => boolean;
  getBeadTintRuntime?: () => BeadTintRuntime | undefined;
  getBeadBakeRuntime?: () => BeadBakeRuntime | undefined;
  liveDesignHeight?: () => number;
}

/**
 * Create a `BeadsRenderContext` defaulting to the module-level resolvers
 * so existing callers remain backward-compatible.
 */
export function createBeadsRenderContext(overrides: BeadsRenderContextOverrides = {}): BeadsRenderContext {
  return {
    isMenuBitmapReady: overrides.isMenuBitmapReady ?? menuBitmapReady,
    isSkinOwned: overrides.isSkinOwned ?? (() => false),
    getBeadTintRuntime: overrides.getBeadTintRuntime ?? defaultGetBeadTintRuntime,
    getBeadBakeRuntime: overrides.getBeadBakeRuntime ?? defaultGetBeadBakeRuntime,
    liveDesignHeight: overrides.liveDesignHeight ?? defaultLiveDesignHeight,
  };
}
