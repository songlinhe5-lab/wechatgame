/**
 * Douyin Cloud (`tt.createCloud` + `callContainer`) provider implementing {@link CloudPort}.
 *
 * Routes unified actions to `/rpc/<action>` on the hosted CloudRun container.
 * Douyin injects `X-TT-OPENID` automatically inside the managed container runtime.
 */

import type {
  CloudAnnouncement,
  CloudDoc,
  CloudInvokeResult,
  CloudPort,
  SaveDocOptions,
  SaveDocResult,
  UserSession,
} from '../../core/ports/index.js';
import type { TtCloudInstance, TtCreateCloudOptions } from '../minigame/drivers/douyin.js';

export interface DouyinCloudProviderOptions {
  readonly createCloud: (opts: TtCreateCloudOptions) => TtCloudInstance;
  readonly envId: string;
  readonly serviceId: string;
  readonly pathPrefix?: string;
  readonly clock?: () => number;
}

interface GatewayEnvelope {
  readonly ok?: boolean;
  readonly data?: unknown;
  readonly error?: string;
  readonly code?: string;
  readonly conflict?: boolean;
  readonly revision?: string;
  readonly serverDoc?: CloudDoc<unknown>;
}

export class DouyinCloudProvider implements CloudPort {
  private readonly _createCloud: (opts: TtCreateCloudOptions) => TtCloudInstance;
  private readonly _envId: string;
  private readonly _serviceId: string;
  private readonly _pathPrefix: string;
  private readonly _clock: () => number;
  private _instance: TtCloudInstance | null = null;

  constructor(options: DouyinCloudProviderOptions) {
    this._createCloud = options.createCloud;
    this._envId = options.envId;
    this._serviceId = options.serviceId;
    this._pathPrefix = (options.pathPrefix ?? '/rpc').replace(/\/+$/, '');
    this._clock = options.clock ?? (() => Date.now());
  }

  isAvailable(): boolean {
    return (
      typeof this._createCloud === 'function' &&
      this._envId.length > 0 &&
      this._serviceId.length > 0
    );
  }

  /** Expose lazy cloud container handle for sibling Douyin platform extensions. */
  getCloudInstance(): TtCloudInstance | null {
    if (!this.isAvailable()) return null;
    if (this._instance === null) {
      try {
        this._instance = this._createCloud({
          envID: this._envId,
          serviceID: this._serviceId,
        });
      } catch {
        return null;
      }
    }
    return this._instance;
  }

  async ensureSession(): Promise<UserSession> {
    const res = await this.invoke<undefined, Partial<UserSession>>('session');
    if (res.ok && res.data && typeof res.data.uid === 'string') {
      return {
        uid: res.data.uid,
        channel: res.data.channel ?? 'douyin',
        token: res.data.token,
        serverTimeMs:
          typeof res.data.serverTimeMs === 'number' && Number.isFinite(res.data.serverTimeMs)
            ? res.data.serverTimeMs
            : this._clock(),
        isGuest: Boolean(res.data.isGuest),
      };
    }
    return {
      uid: 'local-guest',
      channel: 'douyin',
      serverTimeMs: this._clock(),
      isGuest: true,
    };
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
    const env = await this._call('doc.save', {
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
    const env = await this._call(action, payload);
    if (!env.ok) {
      return {
        ok: false,
        code: env.code,
        error: env.error ?? 'douyin cloud invoke failed',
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

  private async _call(action: string, payload?: unknown): Promise<GatewayEnvelope> {
    const cloud = this.getCloudInstance();
    if (!cloud || typeof cloud.callContainer !== 'function') {
      return { ok: false, code: 'UNAVAILABLE', error: 'tt cloud container unavailable' };
    }

    try {
      const res = await cloud.callContainer({
        path: `${this._pathPrefix}/${action}`,
        method: 'POST',
        header: { 'content-type': 'application/json' },
        data: payload ?? {},
      });
      if (typeof res.statusCode === 'number' && res.statusCode >= 400) {
        const parsed = this._parseBody(res.data);
        return {
          ok: false,
          code: parsed.code ?? `HTTP_${res.statusCode}`,
          conflict: parsed.conflict,
          serverDoc: parsed.serverDoc,
          error: parsed.error ?? res.errMsg ?? `HTTP ${res.statusCode}`,
        };
      }
      return this._parseBody(res.data);
    } catch (err) {
      return {
        ok: false,
        code: 'TRANSPORT_ERROR',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private _parseBody(raw: unknown): GatewayEnvelope {
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw) as unknown;
      } catch {
        return { ok: false, error: 'invalid JSON from container' };
      }
    }
    if (raw && typeof raw === 'object') {
      const env = raw as GatewayEnvelope;
      return env.ok === undefined ? { ok: true, data: raw } : env;
    }
    return { ok: false, error: 'empty container response' };
  }
}
