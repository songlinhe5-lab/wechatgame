/**
 * Cloud save, session auth, server time, remote configuration, RPC invoke,
 * and live announcement port. Engine-free and platform-free (L2).
 */

import type {
  CloudAnnouncement,
  CloudDoc,
  CloudInvokeResult,
  CloudPort,
  SaveDocOptions,
  SaveDocResult,
  UserSession,
} from '../../contracts/platform.js';

export type {
  CloudAnnouncement,
  CloudDoc,
  CloudInvokeResult,
  CloudPort,
  SaveDocOptions,
  SaveDocResult,
  UserSession,
};

/** No-op cloud port for offline / local-only hosts. */
export class NullCloudPort implements CloudPort {
  isAvailable(): boolean {
    return false;
  }

  ensureSession(): Promise<UserSession> {
    return Promise.resolve({
      uid: 'local-guest',
      channel: 'unknown',
      serverTimeMs: Date.now(),
      isGuest: true,
    });
  }

  getServerTime(): Promise<number | null> {
    return Promise.resolve(null);
  }

  loadDoc<T>(_collection: string, _key: string): Promise<CloudDoc<T> | null> {
    return Promise.resolve(null);
  }

  saveDoc<T>(_collection: string, _key: string, _data: T): Promise<boolean> {
    return Promise.resolve(false);
  }

  saveDocWithResult<T>(
    _collection: string,
    _key: string,
    _data: T,
    _opts?: SaveDocOptions,
  ): Promise<SaveDocResult<T>> {
    return Promise.resolve({ ok: false, error: 'offline' });
  }

  invoke<TReq = unknown, TRes = unknown>(
    _action: string,
    _payload?: TReq,
  ): Promise<CloudInvokeResult<TRes>> {
    return Promise.resolve({ ok: false, code: 'UNAVAILABLE', error: 'offline' });
  }

  fetchRemoteConfig(): Promise<Readonly<Record<string, unknown>>> {
    return Promise.resolve({});
  }

  fetchAnnouncements(): Promise<readonly CloudAnnouncement[]> {
    return Promise.resolve([]);
  }
}
