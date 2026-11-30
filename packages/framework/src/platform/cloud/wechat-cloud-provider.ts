/**
 * WeChat CloudBase (`wx.cloud`) provider implementing {@link CloudPort}.
 *
 * Defaults to single-gateway cloud function routing (`gatewayFunction = 'game-gateway'`)
 * to minimize cold starts and stay within the 200k/month combined CloudBase quota.
 * Optional `directDb: true` mode targets `wx.cloud.database()` directly for lightweight prototypes.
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
import type { WxCloudApi } from '../minigame/drivers/wechat.js';

export interface WechatCloudProviderOptions {
  readonly cloud: WxCloudApi;
  readonly envId?: string;
  readonly gatewayFunction?: string;
  readonly directDb?: boolean;
  readonly clock?: () => number;
}

interface GatewayPayloadEnvelope {
  readonly ok?: boolean;
  readonly data?: unknown;
  readonly error?: string;
  readonly code?: string;
  readonly conflict?: boolean;
  readonly revision?: string;
  readonly serverDoc?: CloudDoc<unknown>;
}

const DEFAULT_GATEWAY_FUNCTION = 'game-gateway';

export class WechatCloudBaseProvider implements CloudPort {
  private readonly _cloud: WxCloudApi;
  private readonly _envId?: string;
  private readonly _gatewayFunction: string;
  private readonly _directDb: boolean;
  private readonly _clock: () => number;
  private _initialized = false;

  constructor(options: WechatCloudProviderOptions) {
    this._cloud = options.cloud;
    this._envId = options.envId;
    this._gatewayFunction = options.gatewayFunction ?? DEFAULT_GATEWAY_FUNCTION;
    this._directDb = options.directDb ?? false;
    this._clock = options.clock ?? (() => Date.now());
  }

  isAvailable(): boolean {
    return this._directDb
      ? typeof this._cloud.database === 'function'
      : typeof this._cloud.callFunction === 'function';
  }

  async ensureSession(): Promise<UserSession> {
    if (this._directDb && typeof this._cloud.callFunction !== 'function') {
      return {
        uid: 'wechat-directdb-local',
        channel: 'wechat',
        serverTimeMs: this._clock(),
        isGuest: false,
      };
    }

    const res = await this.invoke<undefined, Partial<UserSession>>('session');
    if (res.ok && res.data && typeof res.data.uid === 'string') {
      return {
        uid: res.data.uid,
        channel: res.data.channel ?? 'wechat',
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
      channel: 'wechat',
      serverTimeMs: this._clock(),
      isGuest: true,
    };
  }

  async getServerTime(): Promise<number | null> {
    if (this._directDb && typeof this._cloud.callFunction !== 'function') {
      return null;
    }
    const res = await this.invoke<undefined, { serverTimeMs?: number }>('time');
    if (res.ok && res.data && typeof res.data.serverTimeMs === 'number') {
      return res.data.serverTimeMs;
    }
    return null;
  }

  async loadDoc<T>(collection: string, key: string): Promise<CloudDoc<T> | null> {
    if (this._directDb) {
      return this._loadDocDirectDb<T>(collection, key);
    }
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
    if (this._directDb) {
      return this._saveDocDirectDb<T>(collection, key, data, opts);
    }
    const env = await this._callGateway('doc.save', {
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
    const payload = (env.data && typeof env.data === 'object'
      ? env.data
      : env) as { revision?: string; conflict?: boolean; serverDoc?: CloudDoc<T> };
    return {
      ok: true,
      revision: payload.revision ?? env.revision,
    };
  }

  async invoke<TReq = unknown, TRes = unknown>(
    action: string,
    payload?: TReq,
  ): Promise<CloudInvokeResult<TRes>> {
    const env = await this._callGateway(action, payload);
    if (!env.ok) {
      return {
        ok: false,
        code: env.code,
        error: env.error ?? 'wechat cloud invoke failed',
      };
    }
    return {
      ok: true,
      data: env.data as TRes,
    };
  }

  async fetchRemoteConfig(): Promise<Readonly<Record<string, unknown>>> {
    if (this._directDb && typeof this._cloud.callFunction !== 'function') {
      return {};
    }
    const res = await this.invoke<undefined, Record<string, unknown>>('config.get');
    if (res.ok && res.data && typeof res.data === 'object') {
      return res.data;
    }
    return {};
  }

  async fetchAnnouncements(): Promise<readonly CloudAnnouncement[]> {
    if (this._directDb && typeof this._cloud.callFunction !== 'function') {
      return [];
    }
    const res = await this.invoke<undefined, readonly CloudAnnouncement[]>('announcements.list');
    return res.ok && Array.isArray(res.data) ? res.data : [];
  }

  private _ensureInit(): void {
    if (this._initialized) return;
    this._initialized = true;
    try {
      this._cloud.init?.({
        ...(this._envId ? { env: this._envId } : {}),
        traceUser: true,
      });
    } catch {
      /* ignore duplicate init errors */
    }
  }

  private async _callGateway(action: string, payload?: unknown): Promise<GatewayPayloadEnvelope> {
    if (typeof this._cloud.callFunction !== 'function') {
      return { ok: false, code: 'UNAVAILABLE', error: 'wx.cloud.callFunction unavailable' };
    }
    this._ensureInit();
    try {
      const response = await this._cloud.callFunction({
        name: this._gatewayFunction,
        data: { action, payload },
      });
      const result = response?.result;
      if (result && typeof result === 'object') {
        const env = result as GatewayPayloadEnvelope;
        return env.ok === undefined ? { ok: true, data: result } : env;
      }
      return { ok: false, error: 'empty gateway response' };
    } catch (err) {
      return {
        ok: false,
        code: 'TRANSPORT_ERROR',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async _loadDocDirectDb<T>(collection: string, key: string): Promise<CloudDoc<T> | null> {
    if (typeof this._cloud.database !== 'function') return null;
    this._ensureInit();
    try {
      const db = this._cloud.database(this._envId ? { env: this._envId } : undefined);
      const res = await db.collection(collection).doc(key).get();
      if (!res?.data || typeof res.data !== 'object') return null;
      const raw = res.data as Record<string, unknown>;
      const data = ('payload' in raw ? raw['payload'] : raw) as T;
      const updatedAt =
        typeof raw['updatedAt'] === 'number' && Number.isFinite(raw['updatedAt'])
          ? (raw['updatedAt'] as number)
          : this._clock();
      const revision = typeof raw['revision'] === 'string' ? (raw['revision'] as string) : undefined;
      return { data, updatedAt, revision };
    } catch {
      return null;
    }
  }

  private async _saveDocDirectDb<T>(
    collection: string,
    key: string,
    data: T,
    opts?: SaveDocOptions,
  ): Promise<SaveDocResult<T>> {
    if (typeof this._cloud.database !== 'function') {
      return { ok: false, error: 'wx.cloud.database unavailable' };
    }
    this._ensureInit();
    try {
      const db = this._cloud.database(this._envId ? { env: this._envId } : undefined);
      const nextRevision = `rev-${this._clock()}`;
      if (opts?.expectedRevision !== undefined) {
        const current = await this._loadDocDirectDb<T>(collection, key);
        if (current?.revision && current.revision !== opts.expectedRevision) {
          return {
            ok: false,
            conflict: true,
            serverDoc: current,
            error: 'revision mismatch',
          };
        }
      }
      await db.collection(collection).doc(key).set({
        data: {
          payload: data,
          updatedAt: this._clock(),
          revision: nextRevision,
        },
      });
      return { ok: true, revision: nextRevision };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
