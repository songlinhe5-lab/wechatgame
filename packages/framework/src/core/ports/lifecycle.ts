/**
 * Host lifecycle port: OTA updates, memory warnings, FPS cap, launch query, and error hooks.
 */

import type { HostErrorInfo, HostLifecyclePort } from '../../contracts/platform.js';

export type { HostErrorInfo, HostLifecyclePort };

const EMPTY_QUERY: Readonly<Record<string, string>> = Object.freeze({});
const NOOP_UNSUB = (): void => {};

/** No-op lifecycle port for hosts without native OTA/memory/error APIs. */
export class NullHostLifecyclePort implements HostLifecyclePort {
  onUpdateReady(_cb: () => void): () => void {
    return NOOP_UNSUB;
  }

  applyUpdate(): void {}

  onMemoryWarning(_cb: () => void): () => void {
    return NOOP_UNSUB;
  }

  setPreferredFps(_fps: 30 | 60): void {}

  getLaunchQuery(): Readonly<Record<string, string>> {
    return EMPTY_QUERY;
  }

  onError(_cb: (err: HostErrorInfo) => void): () => void {
    return NOOP_UNSUB;
  }
}
