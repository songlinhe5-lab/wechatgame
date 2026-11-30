import { describe, expect, it, vi } from 'vitest';
import {
  DouyinCloudExtension,
  DouyinCloudProvider,
  NodePlatform,
  PrivateHttpBackendProvider,
  WechatCloudBaseProvider,
  WechatCloudExtension,
  createCloudPortFromConfig,
  detectPlatform,
  type TtApi,
  type WxApi,
  type WxCloudApi,
} from '../../src/platform/index.js';
import { NullCloudPort } from '../../src/core/ports/cloud.js';

function createMockWxWithGateway() {
  const initCalls: Array<{ env?: string; traceUser?: boolean }> = [];
  const fnCalls: Array<{ name: string; data?: unknown }> = [];
  const store = new Map<string, { payload: unknown; updatedAt: number; revision: string }>();

  const cloud: WxCloudApi = {
    init(opts) {
      if (opts) initCalls.push(opts);
    },
    async callFunction({ name, data }) {
      fnCalls.push({ name, data });
      const req = (data ?? {}) as { action?: string; payload?: Record<string, unknown> };
      if (req.action === 'session') {
        return {
          result: {
            ok: true,
            data: { uid: 'wx:open-1', channel: 'wechat', serverTimeMs: 55_000, isGuest: false },
          },
        };
      }
      if (req.action === 'time') {
        return { result: { ok: true, data: { serverTimeMs: 56_000 } } };
      }
      if (req.action === 'doc.save') {
        const p = req.payload!;
        const id = `${p['collection']}/${p['key']}`;
        const cur = store.get(id);
        if (p['expectedRevision'] && cur?.revision !== p['expectedRevision']) {
          return { result: { ok: false, conflict: true, serverDoc: { data: cur?.payload, updatedAt: 56_000, revision: cur?.revision } } };
        }
        store.set(id, { payload: p['data'], updatedAt: 56_000, revision: 'rev-wx-1' });
        return { result: { ok: true, data: { revision: 'rev-wx-1' } } };
      }
      if (req.action === 'doc.load') {
        const p = req.payload!;
        const cur = store.get(`${p['collection']}/${p['key']}`);
        return {
          result: {
            ok: true,
            data: cur ? { data: cur.payload, updatedAt: cur.updatedAt, revision: cur.revision } : null,
          },
        };
      }
      if (req.action === 'wechat.msgSecCheck') {
        return { result: { ok: true, data: { pass: true } } };
      }
      return { result: { ok: true, data: { okAction: req.action } } };
    },
    database() {
      return {
        collection(col) {
          return {
            doc(key) {
              const id = `${col}/${key}`;
              return {
                async get() {
                  const found = store.get(id);
                  return { data: found };
                },
                async set({ data }) {
                  store.set(id, data as { payload: unknown; updatedAt: number; revision: string });
                  return { _id: id };
                },
              };
            },
          };
        },
      };
    },
    async uploadFile({ cloudPath }) {
      return { fileID: `cloud://env/${cloudPath}` };
    },
    async getTempFileURL({ fileList }) {
      return {
        fileList: fileList.map((fileID) => ({ fileID, tempFileURL: `https://cdn/${fileID}` })),
      };
    },
  };

  return { cloud, initCalls, fnCalls };
}

describe('Platform Cloud Providers & Extensions', () => {
  it('WechatCloudBaseProvider runs gateway RPCs and directDb fallback', async () => {
    const { cloud, initCalls, fnCalls } = createMockWxWithGateway();
    const provider = new WechatCloudBaseProvider({
      cloud,
      envId: 'prod-env',
      gatewayFunction: 'custom-gw',
    });

    expect(provider.isAvailable()).toBe(true);
    const session = await provider.ensureSession();
    expect(session.uid).toBe('wx:open-1');
    expect(await provider.getServerTime()).toBe(56_000);
    expect(initCalls).toEqual([{ env: 'prod-env', traceUser: true }]);
    expect(fnCalls[0]?.name).toBe('custom-gw');

    const saveRes = await provider.saveDocWithResult('player', 'save', { score: 42 });
    expect(saveRes).toEqual({ ok: true, revision: 'rev-wx-1' });
    const loaded = await provider.loadDoc<{ score: number }>('player', 'save');
    expect(loaded?.data.score).toBe(42);

    // Direct DB mode works without callFunction
    const direct = new WechatCloudBaseProvider({
      cloud,
      envId: 'prod-env',
      directDb: true,
      clock: () => 99_000,
    });
    expect(await direct.saveDoc('player', 'direct', { level: 3 })).toBe(true);
    const directLoaded = await direct.loadDoc<{ level: number }>('player', 'direct');
    expect(directLoaded?.data.level).toBe(3);

    // Independent WechatCloudExtension handles storage & content moderation
    const ext = new WechatCloudExtension(cloud, 'custom-gw');
    expect(ext.isAvailable()).toBe(true);
    expect(await ext.uploadFile('avatars/a.png', '/tmp/a.png')).toBe('cloud://env/avatars/a.png');
    expect(await ext.getTempFileURL(['f1'])).toEqual([{ fileID: 'f1', tempFileURL: 'https://cdn/f1' }]);
    expect(await ext.checkContentSecurity('hello')).toBe(true);
  });

  it('DouyinCloudProvider & DouyinCloudExtension route through callContainer', async () => {
    const calls: Array<{ path: string; data: unknown }> = [];
    const instance = {
      async callContainer(opts: { path: string; data?: unknown }) {
        calls.push({ path: opts.path, data: opts.data });
        if (opts.path === '/rpc/session') {
          return {
            statusCode: 200,
            data: { ok: true, data: { uid: 'tt:abc', channel: 'douyin', serverTimeMs: 77_000, isGuest: false } },
          };
        }
        if (opts.path === '/rpc/doc.save') {
          return { statusCode: 200, data: { ok: true, data: { revision: 'tt-r1' } } };
        }
        if (opts.path === '/rpc/douyin.antidirt') {
          return { statusCode: 200, data: { ok: true, data: { pass: true } } };
        }
        if (opts.path === '/rpc/douyin.sidebarVerify') {
          return { statusCode: 200, data: { ok: true, data: { eligible: true } } };
        }
        return { statusCode: 200, data: { ok: true, data: null } };
      },
    };

    const ttApi: TtApi = {
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
      createCloud: () => instance,
    };

    const port = createCloudPortFromConfig(
      {
        backend: { mode: 'douyin-cloud', envId: 'dy-env', serviceId: 'dy-svc' },
      },
      { channel: 'douyin', rawHostApi: ttApi },
    );

    expect(port).toBeInstanceOf(DouyinCloudProvider);
    expect(port.isAvailable()).toBe(true);
    const session = await port.ensureSession!();
    expect(session.uid).toBe('tt:abc');
    expect(await port.saveDocWithResult!('meta', 'main', { coins: 10 })).toEqual({
      ok: true,
      revision: 'tt-r1',
    });

    const ext = new DouyinCloudExtension(instance);
    expect(await ext.checkContentSecurity('clean')).toBe(true);
    expect(await ext.verifySidebarReward({ scene: '021036' })).toBe(true);
    expect(calls.map((c) => c.path)).toEqual([
      '/rpc/session',
      '/rpc/doc.save',
      '/rpc/douyin.antidirt',
      '/rpc/douyin.sidebarVerify',
    ]);
  });

  it('PrivateHttpBackendProvider exchanges login code for JWT and auto-refreshes on 401', async () => {
    let tokenSeq = 0;
    let expireNext = false;
    const postSpy = vi.fn(
      async (url: string, body: unknown, headers?: Readonly<Record<string, string>>) => {
        if (url.endsWith('/rpc/session')) {
          tokenSeq += 1;
          return {
            ok: true,
            data: {
              uid: 'http:u1',
              channel: 'node',
              token: `jwt-${tokenSeq}`,
              serverTimeMs: 88_000,
              isGuest: false,
            },
          };
        }
        if (url.endsWith('/rpc/doc.load')) {
          if (expireNext) {
            expireNext = false;
            return { ok: false, code: 'UNAUTHORIZED', error: 'token expired' };
          }
          expect(headers?.['authorization']).toBe(`Bearer jwt-${tokenSeq}`);
          return {
            ok: true,
            data: { data: { coins: 99 }, updatedAt: 88_000, revision: 'h1' },
          };
        }
        return { ok: true, data: body };
      },
    );

    const httpCloud = new PrivateHttpBackendProvider({
      endpoint: 'https://game.example.com/',
      channel: 'node',
      httpPost: postSpy,
      getLoginCode: async () => 'code-xyz',
      headers: { 'x-game': 'beads' },
    });

    const session = await httpCloud.ensureSession();
    expect(session.token).toBe('jwt-1');

    expireNext = true;
    const doc = await httpCloud.loadDoc<{ coins: number }>('player', 'meta');
    expect(doc?.data.coins).toBe(99);
    // Called session -> doc.load (401) -> session (refresh) -> doc.load (retry)
    expect(postSpy).toHaveBeenCalledTimes(4);
  });

  it('detectPlatform and NodePlatform wire createCloudPort from BackendConfig or default NullCloudPort', () => {
    const offline = new NodePlatform();
    expect(offline.createCloudPort()).toBeInstanceOf(NullCloudPort);

    const { cloud } = createMockWxWithGateway();
    const wxApi: WxApi = {
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
      cloud,
    };

    // Legacy cloudEnvId works seamlessly on WeChat
    const portFromLegacy = createCloudPortFromConfig(
      { cloudEnvId: 'legacy-env' },
      { channel: 'wechat', rawHostApi: wxApi },
    );
    expect(portFromLegacy).toBeInstanceOf(WechatCloudBaseProvider);

    const nodeHttp = detectPlatform({
      channelOverride: 'node',
      backend: { mode: 'http', endpoint: 'https://api.test' },
    });
    expect(nodeHttp.createCloudPort?.()).toBeInstanceOf(PrivateHttpBackendProvider);
  });

  it('coalesces concurrent session refreshes when multiple RPCs hit 401 simultaneously', async () => {
    let sessionCalls = 0;
    const httpCloud = new PrivateHttpBackendProvider({
      endpoint: 'https://game.example.com',
      channel: 'node',
      httpPost: async (url, _body, headers) => {
        if (url.endsWith('/rpc/session')) {
          sessionCalls += 1;
          await Promise.resolve();
          return {
            ok: true,
            data: { uid: 'http:u2', channel: 'node', token: `tok-${sessionCalls}`, serverTimeMs: 1_000, isGuest: false },
          };
        }
        if (headers?.['authorization'] === 'Bearer tok-1') {
          return { ok: false, code: 'UNAUTHORIZED', error: 'expired' };
        }
        return {
          ok: true,
          data: { data: { value: 7 }, updatedAt: 1_000, revision: 'rev-1' },
        };
      },
    });

    await httpCloud.ensureSession();
    expect(sessionCalls).toBe(1);

    // Concurrent calls hit tok-1 -> 401 -> coalesce onto a single tok-2 refresh
    const [a, b] = await Promise.all([
      httpCloud.loadDoc<{ value: number }>('c', 'k1'),
      httpCloud.loadDoc<{ value: number }>('c', 'k2'),
    ]);
    expect(a?.data.value).toBe(7);
    expect(b?.data.value).toBe(7);
    expect(sessionCalls).toBe(2);
  });
});
