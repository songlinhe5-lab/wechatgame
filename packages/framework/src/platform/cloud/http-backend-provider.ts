/**
 * Private HTTP + JWT backend provider implementing {@link CloudPort}.
 *
 * Works across mini-game hosts (`wx.request` / `tt.request`), browsers, and Node
 * through injected `httpPost` + channel `getLoginCode`, with automatic 401 refresh.
 */

import type {
  CloudAnnouncement,
  CloudDoc,
  CloudInvokeResult,
  CloudPort,
  PlatformChannel,
  SaveDocOptions,
  SaveDocResult,
  UserSession,
} from '../../core/ports/index.js';

export type HttpPostFn = (
  url: string,
  body: unknown,
  headers?: Readonly<Record<string, string>>,
) => Promise<unknown>;

export interface PrivateHttpBackendOptions {
  readonly endpoint: string;
  readonly channel: PlatformChannel;
  readonly httpPost: HttpPostFn;
  readonly getLoginCode?: () => Promise<string | null>;
  readonly headers?: Readonly<Record<string, string>>;
  readonly clock?: () => number;
}

interface RpcEnvelope {
  readonly ok?: boolean;
  readonly data?: unknown;
  readonly error?: string;
  readonly code?: string;
  readonly conflict?: boolean;
  readonly revision?: string;
  readonly serverDoc?: CloudDoc<unknown>;
}

export class PrivateHttpBackendProvider implements CloudPort {
  private readonly _endpoint: string;
  private readonly _channel: PlatformChannel;
  private readonly _httpPost: HttpPostFn;
  private readonly _getLoginCode?: () => Promise<string | null>;
  private readonly _headers: Readonly<Record<string, string>>;
  private readonly _clock: () => number;

  private _token: string | null = null;
  private _session: UserSession | null = null;
  private _sessionInFlight: Promise<UserSession> | null = null;

  constructor(options: PrivateHttpBackendOptions) {
    this._endpoint = options.endpoint.replace(/\/+$/, '');
    this._channel = options.channel;
    this._httpPost = options.httpPost;
    this._getLoginCode = options.getLoginCode;
    this._headers = options.headers ?? {};
    this._clock = options.clock ?? (() => Date.now());
  }

  isAvailable(): boolean {
    return this._endpoint.length > 0 && typeof this._httpPost === 'function';
  }

  ensureSession(): Promise<UserSession> {
    if (this._sessionInFlight !== null) return this._sessionInFlight;

    const task = this._doEnsureSession().finally(() => {
      this._sessionInFlight = null;
    });
    this._sessionInFlight = task;
    return task;
  }

  private async _doEnsureSession(): Promise<UserSession> {
    let code: string | null = null;
    if (this._getLoginCode) {
      try {
        code = await this._getLoginCode();
      } catch {
        code = null;
      }
    }

    const env = await this._postRaw('session', {
      channel: this._channel,
      code,
    });
    if (env.ok && env.data && typeof env.data === 'object') {
      const data = env.data as Partial<UserSession>;
      if (typeof data.uid === 'string') {
        const session: UserSession = {
          uid: data.uid,
          channel: data.channel ?? this._channel,
          token: data.token,
          serverTimeMs:
            typeof data.serverTimeMs === 'number' && Number.isFinite(data.serverTimeMs)
              ? data.serverTimeMs
              : this._clock(),
          isGuest: Boolean(data.isGuest),
        };
        this._token = session.token ?? null;
        this._session = session;
        return session;
      }
    }

    const fallback: UserSession = {
      uid: 'local-guest',
      channel: this._channel,
      serverTimeMs: this._clock(),
      isGuest: true,
    };
    this._session = fallback;
    return fallback;
  }

  async getServerTime(): Promise<number | null> {
    const res = await this.invoke<undefined, { serverTimeMs?: number }>('time');
    return res.ok && res.data && typeof res.data.serverTimeMs === 'number'
      ? res.data.serverTimeMs
      : null;
  }

  async loadDoc<T>(collection: string, key: string): Promise<CloudDoc<T> | null> {
    const res = await this.invoke<{ collection: string; key: string }, CloudDoc<T> | null>(
      'doc.load',
      { collection, key },
    );
    if (!res.ok || !res.data || typeof res.data !== 'object') return null;
    return res.data;
  }

  async saveDoc<T>(collection: string, key: string, data: T): Promise<boolean> {
    const res = await this.saveDocWithResult<T>(collection, key, data);
    return res.ok;
  }

  async saveDocWithResult<T>(
    collection: string,
    key: string,
    data: T,
    opts?: SaveDocOptions,
  ): Promise<SaveDocResult<T>> {
    const env = await this._callAuthenticated('doc.save', {
      collection,
      key,
      data,
      expectedRevision: opts?.expectedRevision,
    });
    if (!env.ok) {
      return {
        ok: false,
        conflict: env.conflict,
        serverDoc: env.serverDoc as CloudDoc<T> | undefined,
        error: env.error,
      };
    }
    const payload = (env.data && typeof env.data === 'object' ? env.data : env) as {
      revision?: string;
    };
    return {
      ok: true,
      revision: payload.revision ?? env.revision,
    };
  }

  async invoke<TReq = unknown, TRes = unknown>(
    action: string,
    payload?: TReq,
  ): Promise<CloudInvokeResult<TRes>> {
    const env = await this._callAuthenticated(action, payload);
    if (!env.ok) {
      return {
        ok: false,
        code: env.code,
        error: env.error ?? 'http backend invoke failed',
      };
    }
    return {
      ok: true,
      data: env.data as TRes,
    };
  }

  async fetchRemoteConfig(): Promise<Readonly<Record<string, unknown>>> {
    const res = await this.invoke<undefined, Record<string, unknown>>('config.get');
    return res.ok && res.data && typeof res.data === 'object' ? res.data : {};
  }

  async fetchAnnouncements(): Promise<readonly CloudAnnouncement[]> {
    const res = await this.invoke<undefined, readonly CloudAnnouncement[]>('announcements.list');
    return res.ok && Array.isArray(res.data) ? res.data : [];
  }

  private async _callAuthenticated(action: string, payload?: unknown): Promise<RpcEnvelope> {
    if (!this._token && action !== 'session') {
      await this.ensureSession();
    }

    const usedToken = this._token;
    let env = await this._postRaw(action, payload);
    if (!env.ok && env.code === 'UNAUTHORIZED' && action !== 'session') {
      if (this._token === usedToken) {
        this._token = null;
        this._session = null;
      }
      await this.ensureSession();
      if (this._session && this._token) {
        env = await this._postRaw(action, payload);
      }
    }
    return env;
  }

  private async _postRaw(action: string, payload?: unknown): Promise<RpcEnvelope> {
    const headers: Record<string, string> = { ...this._headers };
    if (this._token) {
      headers['authorization'] = `Bearer ${this._token}`;
    }

    try {
      const raw = await this._httpPost(`${this._endpoint}/rpc/${action}`, payload ?? {}, headers);
      if (raw && typeof raw === 'object') {
        const env = raw as RpcEnvelope;
        return env.ok === undefined ? { ok: true, data: raw } : env;
      }
      return { ok: false, error: 'empty HTTP RPC response' };
    } catch (err) {
      return {
        ok: false,
        code: 'TRANSPORT_ERROR',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
