/**
 * Open-data provider contract — engine-free (ADR-0035 §5.2 S-1).
 *
 * Real host wiring lives in `platform/` (S-2/S-5). Nothing here may import
 * `platform/*` or touch `wx`/DOM (L2).
 */

import type { OpenDataProvider } from '../../contracts/platform.js';
import type { HostToOpenData, OpenDataToHost } from './protocol.js';

export type { OpenDataProvider };

/** Structural extension: hosts that expose the subdomain canvas for texturing. */
export interface OpenDataCanvasProvider extends OpenDataProvider {
  readonly sharedCanvas?: unknown | null;
}

/** True when the provider carries a usable `sharedCanvas` (weapp real host). */
export function isCanvasBackedOpenData(
  provider: OpenDataProvider | null | undefined,
): provider is OpenDataCanvasProvider {
  return provider != null && (provider as OpenDataCanvasProvider).sharedCanvas != null;
}

/** Optional auth surface (not part of the frozen L0 contract). */
export interface OpenDataAuthProvider extends OpenDataProvider {
  hasAuth?(): Promise<boolean>;
  requestAuth?(): Promise<boolean>;
  openSettings?(): Promise<boolean>;
}

/** True when the host can drive the friend-interaction authorization flow. */
export function canAuthorizeOpenData(
  provider: OpenDataProvider | null | undefined,
): provider is OpenDataAuthProvider {
  return provider != null && typeof (provider as OpenDataAuthProvider).requestAuth === 'function';
}

/** Node / web / hosts without an open data domain: accepts everything, delivers nothing. */
export class NoopOpenDataProvider implements OpenDataProvider {
  send(_message: HostToOpenData): void {}

  onMessage(_cb: (event: OpenDataToHost) => void): () => void {
    return () => {};
  }

  destroy(): void {}
}
