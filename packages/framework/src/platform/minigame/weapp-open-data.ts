/**
 * WeChat open-data provider (ADR-0035 §5.2 S-5a).
 *
 * Official API is one-way: the host pushes to the subdomain via
 * `OpenDataContext.postMessage`; the host cannot receive subdomain messages.
 * `onMessage` is therefore a no-op here — `OpenDataToHost` only serves the
 * Mock/harness path.
 */

import type { HostToOpenData, OpenDataToHost } from '../../contracts/platform.js';
import type { OpenDataProvider } from '../../core/opendata/provider.js';

/** Raw `wx.getOpenDataContext()` surface (only the fields we consume). */
export interface WxOpenDataContext {
  postMessage(message: unknown): void;
  /** Shared canvas drawn by the subdomain; the host turns it into a texture. */
  readonly canvas?: unknown;
}

/** Provider plus the shared canvas handle (structural extension, not an L0 contract). */
export interface WeappOpenDataProvider extends OpenDataProvider {
  readonly sharedCanvas: unknown | null;
}

export class WeappOpenDataProviderImpl implements WeappOpenDataProvider {
  readonly sharedCanvas: unknown | null;
  private _destroyed = false;

  constructor(private readonly _context: WxOpenDataContext | null) {
    this.sharedCanvas = _context?.canvas ?? null;
  }

  send(message: HostToOpenData): void {
    if (this._destroyed) return;
    try {
      this._context?.postMessage(message);
    } catch {
      /* host errors must never break the game loop */
    }
  }

  onMessage(_cb: (event: OpenDataToHost) => void): () => void {
    // No reverse channel in WeChat; keep the provider contract shape for callers.
    return () => {};
  }

  destroy(): void {
    this._destroyed = true;
  }
}
