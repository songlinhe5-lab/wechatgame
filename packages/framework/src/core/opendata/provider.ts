/**
 * Open-data provider contract — engine-free (ADR-0035 §5.2 S-1).
 *
 * Real host wiring lives in `platform/` (S-2/S-5). Nothing here may import
 * `platform/*` or touch `wx`/DOM (L2).
 */

import type { OpenDataProvider } from '../../contracts/platform.js';
import type { HostToOpenData, OpenDataToHost } from './protocol.js';

export type { OpenDataProvider };

/** Node / web / hosts without an open data domain: accepts everything, delivers nothing. */
export class NoopOpenDataProvider implements OpenDataProvider {
  send(_message: HostToOpenData): void {}

  onMessage(_cb: (event: OpenDataToHost) => void): () => void {
    return () => {};
  }

  destroy(): void {}
}
