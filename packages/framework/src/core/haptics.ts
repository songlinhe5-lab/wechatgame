/**
 * Host-feedback intent types (pure domain, no platform knowledge).
 *
 * These describe **what** a game wants (e.g. a "success" haptic, a share
 * card with a title) — adapters in `platform/` map them to **how** each
 * host produces them (`wx.vibrateShort`, `navigator.vibrate`, `wx.shareAppMessage`…).
 *
 * Rule: core → platform is the only allowed direction; platform → core
 * types (like `HapticKind`, `ShareOptions`) live here so that game code
 * and GameServices stay in the inner layer.
 */

export type { HapticKind, ShareOptions } from '../contracts/primitives.js';
