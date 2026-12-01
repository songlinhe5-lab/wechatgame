/**
 * WeChat open-data provider (ADR-0035 §5.2 S-5a).
 *
 * Official API is one-way: the host pushes to the subdomain via
 * `OpenDataContext.postMessage`; the host cannot receive subdomain messages.
 * `onMessage` is therefore a no-op here — `OpenDataToHost` only serves the
 * Mock/harness path.
 */

import type { HostToOpenData, OpenDataToHost } from '../../contracts/platform.js';
import type { OpenDataAuthProvider, OpenDataProvider } from '../../core/opendata/provider.js';

/** Raw `wx.getOpenDataContext()` surface (only the fields we consume). */
export interface WxOpenDataContext {
  postMessage(message: unknown): void;
  /** Shared canvas drawn by the subdomain; the host turns it into a texture. */
  readonly canvas?: unknown;
}

/** Raw wx auth surface used by the friend-interaction flow. */
export interface WxOpenDataAuthApi {
  getSetting?(opts: {
    success?: (res: { authSetting?: Record<string, boolean> }) => void;
    fail?: () => void;
  }): void;
  authorize?(opts: { scope: string; success?: () => void; fail?: () => void }): void;
  openSetting?(opts: {
    success?: (res: { authSetting?: Record<string, boolean> }) => void;
    fail?: () => void;
  }): void;
}

/** WeChat scope for the relationship chain ("关系链"). */
export const FRIEND_INTERACTION_SCOPE = 'scope.WxFriendInteraction';

/** Provider plus the shared canvas handle (structural extension, not an L0 contract). */
export interface WeappOpenDataProvider extends OpenDataProvider, OpenDataAuthProvider {
  readonly sharedCanvas: unknown | null;
}

export class WeappOpenDataProviderImpl implements WeappOpenDataProvider {
  readonly sharedCanvas: unknown | null;
  private _destroyed = false;

  constructor(
    private readonly _context: WxOpenDataContext | null,
    private readonly _auth: WxOpenDataAuthApi | null = null,
  ) {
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

  hasAuth(): Promise<boolean> {
    return this._readAuth();
  }

  requestAuth(): Promise<boolean> {
    const authorize = this._auth?.authorize;
    if (typeof authorize !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        authorize.call(this._auth, {
          scope: FRIEND_INTERACTION_SCOPE,
          success: () => resolve(true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  openSettings(): Promise<boolean> {
    const open = this._auth?.openSetting;
    if (typeof open !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        open.call(this._auth, {
          success: (res) => resolve(res.authSetting?.[FRIEND_INTERACTION_SCOPE] === true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  private _readAuth(): Promise<boolean> {
    const get = this._auth?.getSetting;
    if (typeof get !== 'function') return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      try {
        get.call(this._auth, {
          success: (res) => resolve(res.authSetting?.[FRIEND_INTERACTION_SCOPE] === true),
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  destroy(): void {
    this._destroyed = true;
  }
}
