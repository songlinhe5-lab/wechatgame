/**
 * Feature contract for beads runtime modules (A3).
 *
 * Isolates telemetry, OTA update notifications, memory pressure handling,
 * and periodic performance sampling from `BeadsShell` gameplay/UI orchestration.
 */

import type { GameServices } from '../../framework/index';

export interface BeadsFeatureContext {
  readonly services: GameServices;
  readonly shrinkBakeCache: () => void;
}
