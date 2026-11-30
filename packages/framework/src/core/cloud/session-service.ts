/**
 * Session management and server-clock calibration over {@link CloudPort}.
 * Engine-free and platform-free (L2).
 */

import type { CloudPort, PlatformChannel, UserSession } from '../ports/index.js';

export interface SessionServiceOptions {
  readonly cloud: CloudPort;
  /** Local wall clock ms (`() => Date.now()` in production). */
  readonly clock?: () => number;
  readonly fallbackChannel?: PlatformChannel;
}

/**
 * Caches the active cloud {@link UserSession}, deduplicates concurrent auth requests,
 * and tracks `clockOffsetMs = serverTimeMs - localNow()` for anti-tamper timers.
 */
export class SessionService {
  private readonly _cloud: CloudPort;
  private readonly _clock: () => number;
  private readonly _fallbackChannel: PlatformChannel;

  private _session: UserSession | null = null;
  private _inFlight: Promise<UserSession> | null = null;
  private _clockOffsetMs = 0;
  private _calibrated = false;

  constructor(options: SessionServiceOptions) {
    this._cloud = options.cloud;
    this._clock = options.clock ?? (() => Date.now());
    this._fallbackChannel = options.fallbackChannel ?? 'unknown';
  }

  get session(): UserSession | null {
    return this._session;
  }

  get clockOffsetMs(): number {
    return this._clockOffsetMs;
  }

  get isCalibrated(): boolean {
    return this._calibrated;
  }

  /** Local wall clock shifted by the most recent server calibration offset. */
  calibratedNow(): number {
    return this._clock() + this._clockOffsetMs;
  }

  /** Clear cached session and calibration offset (e.g. on re-auth). */
  reset(): void {
    this._session = null;
    this._inFlight = null;
    this._clockOffsetMs = 0;
    this._calibrated = false;
  }

  /** Resolve or reuse the user session; falls back to an offline guest session on failure. */
  ensureSession(forceRefresh = false): Promise<UserSession> {
    if (!forceRefresh && this._session !== null) {
      return Promise.resolve(this._session);
    }
    if (!forceRefresh && this._inFlight !== null) {
      return this._inFlight;
    }

    const request = this._resolveSession()
      .then((session) => {
        this._session = session;
        this._inFlight = null;
        return session;
      })
      .catch(() => {
        const guest = this._guestSession();
        this._session = guest;
        this._inFlight = null;
        return guest;
      });

    this._inFlight = request;
    return request;
  }

  /** Pull fresh server time and update `clockOffsetMs`; returns `null` when unavailable. */
  async refreshServerTime(): Promise<number | null> {
    if (!this._cloud.isAvailable()) return null;

    let serverTimeMs: number | null = null;
    try {
      if (typeof this._cloud.getServerTime === 'function') {
        serverTimeMs = await this._cloud.getServerTime();
      } else {
        const session = await this.ensureSession(this._session === null);
        serverTimeMs = session.serverTimeMs;
      }
    } catch {
      return null;
    }

    if (typeof serverTimeMs === 'number' && Number.isFinite(serverTimeMs) && serverTimeMs > 0) {
      this._clockOffsetMs = Math.round(serverTimeMs - this._clock());
      this._calibrated = true;
      return serverTimeMs;
    }
    return null;
  }

  private async _resolveSession(): Promise<UserSession> {
    if (!this._cloud.isAvailable() || typeof this._cloud.ensureSession !== 'function') {
      return this._guestSession();
    }

    const session = await this._cloud.ensureSession();
    if (
      typeof session.serverTimeMs === 'number' &&
      Number.isFinite(session.serverTimeMs) &&
      session.serverTimeMs > 0
    ) {
      this._clockOffsetMs = Math.round(session.serverTimeMs - this._clock());
      this._calibrated = true;
    }
    return session;
  }

  private _guestSession(): UserSession {
    return {
      uid: 'local-guest',
      channel: this._fallbackChannel,
      serverTimeMs: this._clock(),
      isGuest: true,
    };
  }
}
