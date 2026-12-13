import { describe, expect, it, vi } from 'vitest';
import {
  DouyinCloudExtension,
  DouyinCloudProvider,
  NodePlatform,
  PrivateHttpBackendProvider,
  WeappPlatform,
  WechatCloudBaseProvider,
  WechatCloudExtension,
  createCloudPortFromConfig,
  detectPlatform,
  type TtApi,
  type WxApi,
  type WxCloudApi,
} from '../../src/platform/index.js';
import { NullCloudPort } from '../../src/core/ports/cloud.js';
import { createWechatMain, createWxSdkMsgSecChecker } from '../../../../cloud/gateway/src/wechat-entry.js';
import type { GatewayStore } from '../../../../cloud/gateway/src/types.js';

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

  it('[WXG-T-1264] S3 WeappPlatform.createWechatCloudExtension 离线安全降级', async () => {
    const platform = new WeappPlatform(undefined);
    const ext = platform.createWechatCloudExtension();
    expect(ext).toBeInstanceOf(WechatCloudExtension);
    expect(ext.isAvailable()).toBe(false);
    expect(await ext.uploadFile('avatars/a.png', '/tmp/a.png')).toBeNull();
    expect(await ext.getTempFileURL(['f1'])).toEqual([]);
    expect(await ext.checkContentSecurity('正常文本')).toBe(false);
  });

  it('[WXG-T-1264] S3 在线态：envId 幂等 init、gatewayFunction 解析、云存储与 msgSecCheck 客户端腿', async () => {
    const { cloud, initCalls, fnCalls } = createMockWxWithGateway();
    const wxApi: WxApi = {
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
      cloud,
    };
    const platform = new WeappPlatform(wxApi, {
      backend: { mode: 'wechat-cloud', envId: 'prod-env-1', gatewayFunction: 'custom-gw' },
    });

    const ext1 = platform.createWechatCloudExtension();
    const ext2 = platform.createWechatCloudExtension();
    // 幂等：两次工厂仅触发一次 wx.cloud.init
    expect(initCalls).toEqual([{ env: 'prod-env-1', traceUser: true }]);
    expect(ext2.isAvailable()).toBe(true);

    expect(await ext1.uploadFile('shots/s.png', '/tmp/s.png')).toBe('cloud://env/shots/s.png');
    expect(await ext1.getTempFileURL(['f9'])).toEqual([
      { fileID: 'f9', tempFileURL: 'https://cdn/f9' },
    ]);

    // 客户端 → 云函数 `custom-gw` → 网关响应形状 { ok, data: { pass } }
    expect(await ext1.checkContentSecurity('正常拼豆备注', 2)).toBe(true);
    const secCall = fnCalls.find((c) => c.name === 'custom-gw' && (c.data as { action?: string })?.action === 'wechat.msgSecCheck');
    expect(secCall).toBeDefined();
    expect((secCall?.data as { payload: unknown }).payload).toEqual({ content: '正常拼豆备注', scene: 2 });

    // risky 判定（pass:false）→ 客户端恒安全返回 false
    (cloud as { callFunction?: (o: { name: string; data?: unknown }) => Promise<{ result?: unknown }> }).callFunction = async () => ({
      result: { ok: true, data: { pass: false, suggest: 'risky', label: 20001 } },
    });
    expect(await ext1.checkContentSecurity('违规样本')).toBe(false);
  });

  it('[WXG-T-1264] S3 无 backend 配置 ⇒ gatewayFunction 默认 game-gateway，legacy cloudEnvId 可触发 init', () => {
    const { cloud, initCalls, fnCalls } = createMockWxWithGateway();
    const wxApi: WxApi = {
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
      cloud,
    };
    const platform = new WeappPlatform(wxApi, { cloudEnvId: 'legacy-env' });
    const ext = platform.createWechatCloudExtension();
    expect(initCalls).toEqual([{ env: 'legacy-env', traceUser: true }]);
    void ext.checkContentSecurity('x');
    expect(fnCalls[0]?.name).toBe('game-gateway');
  });

  it('[WXG-T-1264 T-Fix-02] S1 真实网关往返：客户端 ext → callFunction → createWechatMain + createWxSdkMsgSecChecker', async () => {
    // 消除「客户端形状 mock」与「网关协议 mock」各自单独 mock 的漂移盲区：
    // wx.cloud.callFunction 直接委托真实 `createWechatMain`（含真实路由校验链与 v2 适配器）。
    const gatewayHits: Array<{ openid: string; scene: number; version: number; content: string }> = [];
    const sdk = {
      openapi: {
        security: {
          msgSecCheck: async (opts: { openid: string; scene: number; version: 2; content: string }) => {
            gatewayHits.push(opts);
            return opts.content.includes('违规')
              ? { errCode: 0, result: { suggest: 'risky', label: 20001 } }
              : { errCode: 0, result: { suggest: 'pass', label: 100 } };
          },
        },
      },
    };
    const main = createWechatMain({
      getOpenId: () => 'o-e2e',
      // msgSecCheck 路由不触 store：仅走鉴权 + 校验 + checker 链路
      store: {} as GatewayStore,
      clock: () => 9_000,
      checkWechatContentSecurity: createWxSdkMsgSecChecker(sdk),
    });
    const { cloud } = createMockWxWithGateway();
    cloud.callFunction = async ({ data }) => ({
      result: await main((data ?? {}) as { action?: string; payload?: unknown }),
    });
    const wxApi: WxApi = {
      getStorageSync: () => '',
      setStorageSync: () => {},
      removeStorageSync: () => {},
      getStorageInfoSync: () => ({ keys: [] }),
      cloud,
    };
    const platform = new WeappPlatform(wxApi, {
      backend: { mode: 'wechat-cloud', envId: 'e2e-env', gatewayFunction: 'game-gateway' },
    });
    const ext = platform.createWechatCloudExtension();

    // 放行往返：客户端 true，网关收到 v2 固定参数（openid 去 wx: 前缀、scene 透传）
    expect(await ext.checkContentSecurity('正常拼豆备注', 2)).toBe(true);
    expect(gatewayHits).toHaveLength(1);
    expect(gatewayHits[0]).toMatchObject({ openid: 'o-e2e', scene: 2, version: 2, content: '正常拼豆备注' });

    // 风控往返：客户端安全返回 false
    expect(await ext.checkContentSecurity('违规样本')).toBe(false);
    expect(gatewayHits).toHaveLength(2);
    expect(gatewayHits[1]?.scene).toBe(2); // 默认 scene=2 由客户端补位
  });
});
