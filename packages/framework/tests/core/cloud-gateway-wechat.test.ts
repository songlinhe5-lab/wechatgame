/**
 * `[WXG-T-1202]` 微信云数据库网关适配器 + 云函数入口全动作单测（spec §6 S1）。
 * 假 `WechatCloudDatabaseLike`（纯 Map 内存件），⛔ 不安装 wx-server-sdk、不触真云环境。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  WechatCloudDbStore,
  type WechatCloudCollectionLike,
  type WechatCloudDatabaseLike,
  type WechatCloudGetResult,
} from '../../../../cloud/gateway/src/stores/wechat-clouddb-store.js';
import {
  createWechatMain,
  createWxSdkMsgSecChecker,
  resolveGatewayRuntimeFlags,
} from '../../../../cloud/gateway/src/wechat-entry.js';
import { handleGatewayRequest } from '../../../../cloud/gateway/src/router.js';
import { GatewayWarmCache, stableJsonHash } from '../../../../cloud/gateway/src/warm-cache.js';
import {
  GATEWAY_MAX_DOC_BYTES,
  type BootSyncResponse,
  type BatchSaveResponse,
} from '../../../../cloud/gateway/src/types.js';
import type {
  GatewayResponse,
  GatewayStore,
  GatewayUser,
  StoredDoc,
  WechatMsgSecChecker,
} from '../../../../cloud/gateway/src/types.js';

/**
 * 严格模拟真实 `wx-server-sdk`（T-Fix-01）：
 * - `doc(id).set({ data })`：入参缺 `data` 外壳 ⇒ 抛错；物理文档 = `{ _id, ...data }`；
 * - `doc(id).get()`：存在 ⇒ `{ data: 单对象 }`，缺文档 ⇒ reject（本 store 因此不走此腿）；
 * - `where(cond).get()`：恒返回 `{ data: 数组 }`，缺匹配 ⇒ `[]` 零抛错。
 */
class FakeCollection implements WechatCloudCollectionLike {
  constructor(private readonly _rows: Map<string, Record<string, unknown>>) {}

  doc(id: string) {
    const rows = this._rows;
    return {
      get: async (): Promise<{ data?: Record<string, unknown> }> => {
        const row = rows.get(id);
        if (!row) {
          return Promise.reject(
            new Error(`document.get:fail document with _id ${id} does not exist`),
          );
        }
        return { data: { ...row } };
      },
      set: async (options: { data: Record<string, unknown> }): Promise<unknown> => {
        if (!options || typeof options !== 'object' || typeof options.data !== 'object' || options.data === null) {
          throw new TypeError('doc.set:fail `data` field is required');
        }
        rows.set(id, { ...options.data, _id: id });
        return { stats: { writes: 1 } };
      },
      update: async (options: { data: Record<string, unknown> }): Promise<unknown> => {
        if (!options || typeof options !== 'object' || typeof options.data !== 'object' || options.data === null) {
          throw new TypeError('doc.update:fail `data` field is required');
        }
        rows.set(id, { ...rows.get(id), ...options.data, _id: id });
        return { stats: { writes: 1 } };
      },
      remove: async (): Promise<unknown> => {
        const existed = rows.delete(id);
        return { stats: { removed: existed ? 1 : 0 } };
      },
    };
  }

  where(cond: Record<string, unknown>) {
    const rows = this._rows;
    return {
      get: async (): Promise<WechatCloudGetResult> => {
        const keys = Object.keys(cond);
        const matched = keys.length === 0
          ? Array.from(rows.values())
          : Array.from(rows.entries()).flatMap(([id, row]) =>
              keys.every((k) => (k === '_id' ? id === cond[k] : row[k] === cond[k]))
                ? [{ ...row }]
                : [],
            );
        return { data: matched };
      },
      add: async (options: { data: Record<string, unknown> }): Promise<unknown> => {
        if (!options || typeof options.data !== 'object' || options.data === null) {
          throw new TypeError('collection.add:fail `data` field is required');
        }
        const id = `auto-${rows.size + 1}`;
        rows.set(id, { ...options.data, _id: id });
        return { _id: id };
      },
    };
  }

  async get(): Promise<WechatCloudGetResult> {
    return { data: Array.from(this._rows.values()).map((r) => ({ ...r })) };
  }
}

function makeFakeDb(): { db: WechatCloudDatabaseLike; table(name: string): Map<string, Record<string, unknown>> } {
  const tables = new Map<string, Map<string, Record<string, unknown>>>();
  return {
    db: {
      collection(name: string): WechatCloudCollectionLike {
        let rows = tables.get(name);
        if (!rows) {
          rows = new Map<string, Record<string, unknown>>();
          tables.set(name, rows);
        }
        return new FakeCollection(rows);
      },
    },
    table: (name: string) => {
      let rows = tables.get(name);
      if (!rows) {
        rows = new Map<string, Record<string, unknown>>();
        tables.set(name, rows);
      }
      return rows;
    },
  };
}

function makeMain(openId: string | null, db: WechatCloudDatabaseLike) {
  return createWechatMain({
    getOpenId: () => openId,
    store: new WechatCloudDbStore(db),
    clock: () => 5_000,
  });
}

describe('WechatCloudDbStore + createWechatMain (spec §6 S1)', () => {
  it('time action works without login; protected actions return UNAUTHORIZED', async () => {
    const { db } = makeFakeDb();
    const main = makeMain(null, db);

    const time = await main({ action: 'time' });
    expect(time).toEqual({ ok: true, data: { serverTimeMs: 5_000 } });

    const denied = await main({ action: 'doc.load', payload: { collection: 'player_progress', key: 'beads_save' } });
    expect(denied.ok).toBe(false);
    expect(denied.code).toBe('UNAUTHORIZED');
  });

  it('session returns wx:OPENID identity', async () => {
    const { db } = makeFakeDb();
    const main = makeMain('o-42', db);
    const res = await main({ action: 'session' });
    expect(res.ok).toBe(true);
    expect(res.data).toMatchObject({ uid: 'wx:o-42', channel: 'wechat', isGuest: false });
  });

  it('doc.save first write, CAS conflict, blind-overwrite rejection, doc.load roundtrip', async () => {
    const { db, table } = makeFakeDb();
    const main = makeMain('o-1', db);

    const first = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 3 } },
    });
    expect(first.ok).toBe(true);
    expect(first.revision).toBe('1');
    // 物理集合 = saves（player_progress 映射）；文档键 = `${uid}::${key}`；
    // 物理文档字段完整：_id / data / updatedAt / revision 齐全（T-Fix-01 断言）
    expect(table('saves').get('wx:o-1::beads_save')).toEqual({
      _id: 'wx:o-1::beads_save',
      data: { runs: 3 },
      updatedAt: 5_000,
      revision: '1',
    });

    const conflict = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 9 }, expectedRevision: 'rev-stale' },
    });
    expect(conflict.ok).toBe(false);
    expect(conflict.code).toBe('CONFLICT');
    expect(conflict.conflict).toBe(true);
    expect(conflict.serverDoc?.data).toEqual({ runs: 3 });
    // StoredDoc 规范化：⛔ 不泄漏 _id/_openid 物理字段
    expect(Object.keys(conflict.serverDoc ?? {}).sort()).toEqual(['data', 'revision', 'updatedAt']);

    const blind = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 9 } },
    });
    expect(blind.ok).toBe(false);
    expect(blind.code).toBe('CONFLICT');
    expect(blind.error).toBe('expectedRevision required');

    const casOk = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 4 }, expectedRevision: '1' },
    });
    expect(casOk.ok).toBe(true);
    expect(casOk.revision).toBe('2');

    const loaded = (await main({
      action: 'doc.load',
      payload: { collection: 'player_progress', key: 'beads_save' },
    })) as GatewayResponse<{ data: { runs: number }; revision: string }>;
    expect(loaded.ok).toBe(true);
    expect(loaded.data?.data.runs).toBe(4);
    expect(loaded.data?.revision).toBe('2');

    const missing = await main({
      action: 'doc.load',
      payload: { collection: 'player_meta', key: 'nope' },
    });
    expect(missing.ok).toBe(true);
    expect(missing.data).toBeNull();
  });

  it('different players never overwrite each other (docId isolation)', async () => {
    const { db, table } = makeFakeDb();
    const store = new WechatCloudDbStore(db);
    await store.saveDoc('wx:a', 'player_meta', 'beads_meta', { coins: 1 }, undefined, 10);
    await store.saveDoc('wx:b', 'player_meta', 'beads_meta', { coins: 2 }, undefined, 20);
    expect(table('meta').get('wx:a::beads_meta')?.['data']).toEqual({ coins: 1 });
    expect(table('meta').get('wx:b::beads_meta')?.['data']).toEqual({ coins: 2 });
  });

  it('config.get and announcements.list read mapped collections', async () => {
    const { db, table } = makeFakeDb();
    table('config').set('global', { data: { featureX: true } });
    table('announcements').set('a1', { id: 'v1', date: '2026-12-01', title: 'T', body: 'B' });
    table('announcements').set('a2', { id: 'v2', date: '2026-12-02', title: '', body: 'dirty' });
    const main = makeMain('o-1', db);

    const cfg = await main({ action: 'config.get' });
    expect(cfg.ok).toBe(true);
    expect(cfg.data).toEqual({ featureX: true });

    const ann = await main({ action: 'announcements.list' });
    expect(ann.ok).toBe(true);
    expect(ann.data).toEqual([{ id: 'v1', date: '2026-12-01', title: 'T', body: 'B' }]);
  });

  it('empty config/announcements collections degrade to {} / []', async () => {
    const { db } = makeFakeDb();
    const main = makeMain('o-1', db);
    expect(await main({ action: 'config.get' })).toEqual({ ok: true, data: {} });
    expect(await main({ action: 'announcements.list' })).toEqual({ ok: true, data: [] });
  });

  it('ledger.commit: first debit, idempotent replay without double-charge, insufficient rejected', async () => {
    const { db, table } = makeFakeDb();
    const main = makeMain('o-9', db);

    const first = (await main({
      action: 'ledger.commit',
      payload: { idempotencyKey: 'clear-L1', deltaCoins: 20 },
    })) as GatewayResponse<{ coins: number; stamina: number; duplicate?: boolean }>;
    expect(first.ok).toBe(true);
    expect(first.data?.coins).toBe(20);
    expect(first.data?.duplicate).toBeUndefined();
    expect(table('ledger').has('wx:o-9::clear-L1')).toBe(true);
    // 幂等记录物理文档字段完整（T-Fix-01 断言）
    expect(table('ledger').get('wx:o-9::clear-L1')).toEqual({
      _id: 'wx:o-9::clear-L1',
      coins: 20,
      stamina: 8,
      reason: '',
      committedAt: 5_000,
    });
    expect(table('ledger').get('wx:o-9::__balance')).toMatchObject({
      _id: 'wx:o-9::__balance',
      coins: 20,
      stamina: 8,
      updatedAt: 5_000,
    });

    const replay = (await main({
      action: 'ledger.commit',
      payload: { idempotencyKey: 'clear-L1', deltaCoins: 20 },
    })) as GatewayResponse<{ coins: number; stamina: number; duplicate?: boolean }>;
    expect(replay.ok).toBe(true);
    expect(replay.data?.duplicate).toBe(true);
    expect(replay.data?.coins).toBe(20); // 不二次扣款/加款

    const reject = (await main({
      action: 'ledger.commit',
      payload: { idempotencyKey: 'spend-big', deltaCoins: -1000 },
    })) as GatewayResponse<{ coins: number; stamina: number }>;
    expect(reject.ok).toBe(false);
    expect(reject.code).toBe('LEDGER_REJECTED');
    expect(reject.data?.coins).toBe(20); // 余额不变
    expect(table('ledger').has('wx:o-9::spend-big')).toBe(false);

    // 默认新号 stamina=8，扣 8 成功、再扣 1 拒绝
    const spend = (await main({
      action: 'ledger.commit',
      payload: { idempotencyKey: 'stamina-8', deltaStamina: -8 },
    })) as GatewayResponse<{ coins: number; stamina: number }>;
    expect(spend.ok).toBe(true);
    expect(spend.data?.stamina).toBe(0);
    const over = (await main({
      action: 'ledger.commit',
      payload: { idempotencyKey: 'stamina-over', deltaStamina: -1 },
    })) as GatewayResponse<{ stamina: number }>;
    expect(over.ok).toBe(false);
    expect(over.error).toBe('insufficient stamina');
  });

  it('unknown action falls through to UNKNOWN_ACTION', async () => {
    const { db } = makeFakeDb();
    const main = makeMain('o-1', db);
    const res: GatewayResponse = await main({ action: 'nope' });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('UNKNOWN_ACTION');
  });

  it('假件保真自检：doc().get() 缺文档 reject、set 缺 data 外壳抛错、where({_id}) 缺匹配返回 []', async () => {
    const { db } = makeFakeDb();
    const col = db.collection('saves');
    await expect(col.doc('missing').get()).rejects.toThrow(/does not exist/);
    await expect(
      col.doc('x').set({} as { data: Record<string, unknown> }),
    ).rejects.toThrow(/data/);
    const empty = await col.where({ _id: 'missing' }).get();
    expect(empty.data).toEqual([]);
  });
});

/** `[WXG-T-1264]` spec §6 S1/S2：`wechat.msgSecCheck` 网关路由 + v2 适配器（fail-closed）。 */

const stubStore = {} as GatewayStore;

function makeSecCheckMain(openId: string | null, checker?: WechatMsgSecChecker) {
  return createWechatMain({
    getOpenId: () => openId,
    store: new WechatCloudDbStore(makeFakeDb().db),
    clock: () => 7_000,
    ...(checker ? { checkWechatContentSecurity: checker } : {}),
  });
}

describe('wechat.msgSecCheck gateway route (spec §6 S1/S2)', () => {
  it('S1 端到端：wx-sdk v2 pass → 网关 {ok,data:{pass:true,suggest,label}}', async () => {
    const sdkCalls: Array<{ openid: string; scene: number; version: number; content: string }> = [];
    const sdk = {
      openapi: {
        security: {
          msgSecCheck: async (opts: { openid: string; scene: number; version: number; content: string }) => {
            sdkCalls.push(opts);
            return { errCode: 0, result: { suggest: 'pass', label: 100 } };
          },
        },
      },
    };
    const main = makeSecCheckMain('o-1', createWxSdkMsgSecChecker(sdk));
    const res = await main({ action: 'wechat.msgSecCheck', payload: { content: '正常拼豆备注' } });
    expect(res).toEqual({ ok: true, data: { pass: true, suggest: 'pass', label: 100 } });
    // v2 协议固定参数 + openId 去 `wx:` 前缀 + scene 默认 2
    expect(sdkCalls).toEqual([{ openid: 'o-1', scene: 2, version: 2, content: '正常拼豆备注' }]);
  });

  it('S1 风控拦截：suggest=risky/label=20001 → pass:false 且透传判定字段', async () => {
    const sdk = {
      openapi: {
        security: {
          msgSecCheck: async () => ({ errCode: 0, result: { suggest: 'risky', label: 20001 } }),
        },
      },
    };
    const main = makeSecCheckMain('o-1', createWxSdkMsgSecChecker(sdk));
    const res = await main({ action: 'wechat.msgSecCheck', payload: { content: '违规样本', scene: 4 } });
    expect(res).toEqual({ ok: true, data: { pass: false, suggest: 'risky', label: 20001 } });
  });

  it('S2(a) 未登录 ⇒ UNAUTHORIZED（鉴权门先于路由）', async () => {
    const main = makeSecCheckMain(null);
    const res = await main({ action: 'wechat.msgSecCheck', payload: { content: 'hi' } });
    expect(res.code).toBe('UNAUTHORIZED');
  });

  it('S2(b) 非微信渠道 ⇒ FORBIDDEN', async () => {
    const douyinUser: GatewayUser = { uid: 'tt:abc', channel: 'douyin', isGuest: false };
    const res = await handleGatewayRequest(
      { action: 'wechat.msgSecCheck', payload: { content: 'hi' } },
      douyinUser,
      stubStore,
      () => 1,
      { checkWechatContentSecurity: async () => ({ pass: true }) },
    );
    expect(res).toEqual({ ok: false, code: 'FORBIDDEN', error: 'wechat channel required' });
  });

  it('S2(c) content 空串/纯空白/超 2500 字/非字符串 ⇒ BAD_REQUEST', async () => {
    const checker: WechatMsgSecChecker = async () => ({ pass: true });
    const main = makeSecCheckMain('o-1', checker);
    for (const content of ['', '   ', '豆'.repeat(2501), 42, null]) {
      const res = await main({ action: 'wechat.msgSecCheck', payload: { content } });
      expect(res.ok).toBe(false);
      expect(res.code).toBe('BAD_REQUEST');
    }
    const noPayload = await main({ action: 'wechat.msgSecCheck' });
    expect(noPayload.code).toBe('BAD_REQUEST');
    // 恰好 2500 字合法
    const edge = await main({ action: 'wechat.msgSecCheck', payload: { content: '豆'.repeat(2500) } });
    expect(edge.ok).toBe(true);
  });

  it('S2(d) scene 0/5/1.5/字符串 ⇒ BAD_REQUEST；1..4 整数合法且透传', async () => {
    const seen: number[] = [];
    const checker: WechatMsgSecChecker = async (input) => {
      seen.push(input.scene);
      return { pass: true };
    };
    const main = makeSecCheckMain('o-1', checker);
    for (const scene of [0, 5, 1.5, '2', NaN]) {
      const res = await main({ action: 'wechat.msgSecCheck', payload: { content: 'hi', scene } });
      expect(res.ok).toBe(false);
      expect(res.code).toBe('BAD_REQUEST');
      expect(res.error).toBe('invalid scene (expected 1..4)');
    }
    for (const scene of [1, 2, 3, 4]) {
      const res = await main({ action: 'wechat.msgSecCheck', payload: { content: 'hi', scene } });
      expect(res.ok).toBe(true);
    }
    expect(seen).toEqual([1, 2, 3, 4]);
  });

  it('S2(e) 未注入 checker ⇒ NOT_CONFIGURED（零副作用）', async () => {
    const main = makeSecCheckMain('o-1');
    const res = await main({ action: 'wechat.msgSecCheck', payload: { content: 'hi' } });
    expect(res).toEqual({
      ok: false,
      code: 'NOT_CONFIGURED',
      error: 'wechat.msgSecCheck checker not configured',
    });
  });

  it('S2 空 openId（uid=`wx:`）⇒ UNAUTHORIZED invalid wechat openid', async () => {
    const res = await handleGatewayRequest(
      { action: 'wechat.msgSecCheck', payload: { content: 'hi' } },
      { uid: 'wx:', channel: 'wechat', isGuest: false },
      stubStore,
      () => 1,
      { checkWechatContentSecurity: async () => ({ pass: true }) },
    );
    expect(res.code).toBe('UNAUTHORIZED');
    expect(res.error).toBe('invalid wechat openid');
  });

  it('S2(f) checker 抛异常 ⇒ SEC_CHECK_FAILED；SDK 能力缺失 ⇒ fail-closed pass:false', async () => {
    const boom: WechatMsgSecChecker = async () => {
      throw new Error('network down');
    };
    const res = await handleGatewayRequest(
      { action: 'wechat.msgSecCheck', payload: { content: 'hi' } },
      { uid: 'wx:o-1', channel: 'wechat', isGuest: false },
      stubStore,
      () => 1,
      { checkWechatContentSecurity: boom },
    );
    expect(res).toEqual({ ok: false, code: 'SEC_CHECK_FAILED', error: 'network down' });

    // 缺失 openapi.security.msgSecCheck：适配器返回 pass:false + error，不抛错
    const checker = createWxSdkMsgSecChecker({});
    await expect(checker({ openId: 'o-1', content: 'hi', scene: 2 })).resolves.toEqual({
      pass: false,
      error: 'openapi.security.msgSecCheck unavailable',
    });
    // 非零 errCode / 缺 result：一律 fail-closed
    const errSdk = createWxSdkMsgSecChecker({
      openapi: { security: { msgSecCheck: async () => ({ errCode: 65400 }) } },
    });
    await expect(errSdk({ openId: 'o-1', content: 'hi', scene: 2 })).resolves.toEqual({ pass: false });
    const noResult = createWxSdkMsgSecChecker({
      openapi: { security: { msgSecCheck: async () => ({}) } },
    });
    await expect(noResult({ openId: 'o-1', content: 'hi', scene: 2 })).resolves.toEqual({ pass: false });
  });
});

// ══════════════ `[WXG-T-1267]` WCA-04/05/06：热缓存、boot.sync、doc.batchSave、64 KB 护栏

describe('GatewayWarmCache + stableJsonHash (WXG-T-1267 WCA-06)', () => {
  it('stableJsonHash：键序无关、值敏感、数组序敏感、undefined/循环不抛错', () => {
    expect(stableJsonHash({ a: 1, b: { c: 2, d: 3 } })).toBe(stableJsonHash({ b: { d: 3, c: 2 }, a: 1 }));
    expect(stableJsonHash({ a: 1 })).not.toBe(stableJsonHash({ a: 2 }));
    expect(stableJsonHash([1, 2])).not.toBe(stableJsonHash([2, 1]));
    expect(stableJsonHash(undefined)).toBe(stableJsonHash(null));
    const circular: Record<string, unknown> = { x: 1 };
    circular['self'] = circular;
    expect(() => stableJsonHash(circular)).not.toThrow();
    expect(stableJsonHash(circular)).toBe(stableJsonHash({ x: 1, self: '[Circular]' as never }));
  });

  it('TTL 命中不调 loader、到期刷新、stats 计数正确', async () => {
    const loader = vi.fn(async () => ({ v: 1 }));
    const cache = new GatewayWarmCache({ ttlMs: 1_000, maxEntries: 4 });
    const e1 = await cache.getOrLoad('k', 0, loader);
    expect(loader).toHaveBeenCalledTimes(1);
    const e2 = await cache.getOrLoad('k', 999, loader);
    expect(e2.value).toBe(e1.value); // 命中返回同一缓存条目引用
    expect(loader).toHaveBeenCalledTimes(1);
    const e3 = await cache.getOrLoad('k', 1_000, loader); // 恰好到期 ⇒ 刷新
    expect(loader).toHaveBeenCalledTimes(2);
    expect(e3.fetchedAtMs).toBe(1_000);
    expect(cache.stats).toEqual({ hits: 1, misses: 2, size: 1 });
  });

  it('并发去重：同 key 在途 loader 共享同一 Promise（只调 1 次）', async () => {
    let release!: (v: number) => void;
    const loader = vi.fn(() => new Promise<number>((r) => { release = r; }));
    const cache = new GatewayWarmCache();
    const p1 = cache.getOrLoad('k', 0, loader);
    const p2 = cache.getOrLoad('k', 0, loader);
    expect(loader).toHaveBeenCalledTimes(1);
    release(7);
    const [a, b] = await Promise.all([p1, p2]);
    expect(a).toBe(b);
    expect(a.value).toBe(7);
    expect(cache.stats).toEqual({ hits: 1, misses: 1, size: 1 });
  });

  it('超出 maxEntries 驱逐最旧；invalidate 单键/整容器', async () => {
    const loaded = new Set<string>();
    const loaderFor = (v: number) => async () => { loaded.add(`l${v}`); return v; };
    const cache = new GatewayWarmCache({ ttlMs: 10_000, maxEntries: 2 });
    await cache.getOrLoad('k1', 0, loaderFor(1));
    await cache.getOrLoad('k2', 1, loaderFor(2));
    await cache.getOrLoad('k3', 2, loaderFor(3)); // 驱逐 k1
    expect(cache.stats.size).toBe(2);
    await cache.getOrLoad('k1', 3, loaderFor(4)); // k1 已驱逐 ⇒ 重新 loader
    expect(loaded.size).toBe(4);
    cache.invalidate('k1');
    expect(cache.stats.size).toBe(1);
    cache.invalidate();
    expect(cache.stats.size).toBe(0);
  });
});

/** 计数包装 store：断言热缓存对 DB 读取次数的削减。 */
function countingStore(base: GatewayStore) {
  const counts = { loadDoc: 0, saveDoc: 0, getConfig: 0, listAnnouncements: 0 };
  const store: GatewayStore = {
    loadDoc: async <T>(uid: string, c: string, k: string) => {
      counts.loadDoc += 1;
      return (await base.loadDoc(uid, c, k)) as StoredDoc<T> | null;
    },
    saveDoc: async <T>(uid: string, c: string, k: string, d: T, rev: string | undefined, now: number) => {
      counts.saveDoc += 1;
      return base.saveDoc(uid, c, k, d, rev, now);
    },
    getConfig: async () => { counts.getConfig += 1; return base.getConfig(); },
    listAnnouncements: async () => { counts.listAnnouncements += 1; return base.listAnnouncements(); },
    commitLedger: async (uid, e, now) => base.commitLedger(uid, e, now),
  };
  return { store, counts };
}

describe('boot.sync aggregate route (WXG-T-1267 WCA-04)', () => {
  it('五合一：session + 批量 docs + 热缓存 config/announcements + 指纹；二次冷启 notModified 零下行', async () => {
    const { db, table } = makeFakeDb();
    table('config').set('global', { data: { featureX: true } });
    table('announcements').set('a1', { id: 'v1', date: '2026-12-01', title: 'T', body: 'B' });
    const warm = new GatewayWarmCache({ ttlMs: 120_000 });
    const cs = countingStore(new WechatCloudDbStore(db));
    const main = createWechatMain({
      getOpenId: () => 'o-7',
      store: cs.store,
      clock: () => 5_000,
      warmCache: warm,
    });

    await main({ action: 'doc.save', payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 3 } } });
    await main({ action: 'doc.save', payload: { collection: 'player_meta', key: 'beads_meta', data: { coins: 9 } } });
    cs.counts.loadDoc = 0;

    const boot1 = (await main({
      action: 'boot.sync',
      payload: { docs: [
        { collection: 'player_progress', key: 'beads_save' },
        { collection: 'player_meta', key: 'beads_meta' },
      ] },
    })) as GatewayResponse<BootSyncResponse>;
    expect(boot1.ok).toBe(true);
    const d1 = boot1.data!;
    expect(d1.session).toMatchObject({ uid: 'wx:o-7', channel: 'wechat', serverTimeMs: 5_000, isGuest: false });
    expect(d1.serverTimeMs).toBe(5_000);
    expect(d1.docs['player_progress::beads_save']?.data).toEqual({ runs: 3 });
    expect(d1.docs['player_meta::beads_meta']?.data).toEqual({ coins: 9 });
    expect(d1.docs['player_progress::nope']).toBeUndefined(); // 未请求的键不出现
    expect(d1.config).toEqual({ featureX: true });
    expect(d1.configNotModified).toBe(false);
    expect(d1.configHash).toBe(stableJsonHash({ featureX: true }));
    expect(d1.announcements).toEqual([{ id: 'v1', date: '2026-12-01', title: 'T', body: 'B' }]);
    expect(d1.announcementsNotModified).toBe(false);

    // 二次 + 三次冷启（120s 内、携带上次指纹）⇒ DB 读 config/announcements 恒 1 次、零重复下行
    const boot2 = (await main({
      action: 'boot.sync',
      payload: { docs: [{ collection: 'player_progress', key: 'beads_save' }], configHash: d1.configHash, announcementsHash: d1.announcementsHash },
    })) as GatewayResponse<BootSyncResponse>;
    const d2 = boot2.data!;
    expect(d2.configNotModified).toBe(true);
    expect('config' in d2).toBe(false);
    expect(d2.announcementsNotModified).toBe(true);
    expect('announcements' in d2).toBe(false);
    const boot3 = await main({ action: 'boot.sync', payload: { configHash: d1.configHash, announcementsHash: d1.announcementsHash } });
    expect((boot3.data as BootSyncResponse).configNotModified).toBe(true);
    expect(cs.counts.getConfig).toBe(1);
    expect(cs.counts.listAnnouncements).toBe(1);
    expect(cs.counts.loadDoc).toBe(3); // boot1×2 + boot2×1 + boot3×0（docs 每次真实读，不受热缓存影响）
  });

  it('未登录 ⇒ UNAUTHORIZED；非法 docs/payload ⇒ BAD_REQUEST（零 store 触达）', async () => {
    const { db } = makeFakeDb();
    const cs = countingStore(new WechatCloudDbStore(db));
    const main = createWechatMain({ getOpenId: () => null, store: cs.store, clock: () => 5_000 });
    const denied = await main({ action: 'boot.sync', payload: {} });
    expect(denied.code).toBe('UNAUTHORIZED');

    const auth = createWechatMain({ getOpenId: () => 'o-1', store: cs.store, clock: () => 5_000 });
    const tooMany = await auth({
      action: 'boot.sync',
      payload: { docs: Array.from({ length: 9 }, (_, i) => ({ collection: 'c', key: `k${i}` })) },
    });
    expect(tooMany.code).toBe('BAD_REQUEST');
    const badSpec = await auth({ action: 'boot.sync', payload: { docs: [{ collection: '', key: 'k' }] } });
    expect(badSpec.code).toBe('BAD_REQUEST');
    const badPayload = await auth({ action: 'boot.sync', payload: 'nope' });
    expect(badPayload.code).toBe('BAD_REQUEST');
    expect(cs.counts.loadDoc).toBe(0);
  });
});

describe('doc.batchSave + 64 KB guard (WXG-T-1267 WCA-05/06)', () => {
  it('混合结果：成功项新 revision、CAS 冲突项带 serverDoc、按原序汇总', async () => {
    const { db } = makeFakeDb();
    const main = makeMain('o-2', db);
    const p = await main({ action: 'doc.save', payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 1 } } });
    const m = await main({ action: 'doc.save', payload: { collection: 'player_meta', key: 'beads_meta', data: { coins: 1 } } });
    expect(p.ok && m.ok).toBe(true);

    const res = (await main({
      action: 'doc.batchSave',
      payload: { items: [
        { collection: 'player_progress', key: 'beads_save', data: { runs: 2 }, expectedRevision: p.revision },
        { collection: 'player_meta', key: 'beads_meta', data: { coins: 2 }, expectedRevision: 'rev-stale' },
      ] },
    })) as GatewayResponse<BatchSaveResponse>;
    expect(res.ok).toBe(true);
    const results = res.data!.results;
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ collection: 'player_progress', key: 'beads_save', ok: true });
    expect(typeof results[0]!.revision).toBe('string');
    expect(results[1]).toMatchObject({ collection: 'player_meta', key: 'beads_meta', ok: false, conflict: true });
    expect(results[1]!.serverDoc?.data).toEqual({ coins: 1 });
  });

  it('整批预检：任一项 > 64 KB ⇒ 整批 PAYLOAD_TOO_LARGE 零半写入；恰 64 KB 放行', async () => {
    const { db, table } = makeFakeDb();
    const main = makeMain('o-3', db);
    const big = { blob: 'x'.repeat(GATEWAY_MAX_DOC_BYTES) }; // 序列化后必超
    const res = await main({
      action: 'doc.batchSave',
      payload: { items: [
        { collection: 'player_progress', key: 'beads_save', data: { runs: 1 } },
        { collection: 'player_meta', key: 'beads_meta', data: big },
      ] },
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.error).toBe('document exceeds 64KB limit');
    expect(table('saves').has('wx:o-3::beads_save')).toBe(false); // 小项也未写入 ⇒ 零半写入

    // 恰好 65_536 字节（{"d":"…"} = 6 + 65_528 + 2）⇒ 合法放行
    const edge = await main({
      action: 'doc.batchSave',
      payload: { items: [{ collection: 'player_progress', key: 'beads_save', data: { d: 'x'.repeat(65_528) } }] },
    });
    expect(edge.ok).toBe(true);
  });

  it('items 空数组 / 超 8 条 / 缺 data ⇒ BAD_REQUEST；未登录 ⇒ UNAUTHORIZED', async () => {
    const { db } = makeFakeDb();
    const main = makeMain('o-4', db);
    expect((await main({ action: 'doc.batchSave', payload: { items: [] } })).code).toBe('BAD_REQUEST');
    expect((await main({
      action: 'doc.batchSave',
      payload: { items: Array.from({ length: 9 }, () => ({ collection: 'c', key: 'k', data: 1 })) },
    })).code).toBe('BAD_REQUEST');
    expect((await main({
      action: 'doc.batchSave',
      payload: { items: [{ collection: 'c', key: 'k' }] },
    })).code).toBe('BAD_REQUEST');
    expect((await main({ action: 'doc.batchSave' })).code).toBe('BAD_REQUEST');
    const anon = createWechatMain({ getOpenId: () => null, store: new WechatCloudDbStore(db), clock: () => 1 });
    expect((await anon({ action: 'doc.batchSave', payload: { items: [{ collection: 'c', key: 'k', data: 1 }] } })).code).toBe('UNAUTHORIZED');
  });

  it('doc.save：> 64 KB 拒写零落库；恰 64 KB 放行', async () => {
    const { db, table } = makeFakeDb();
    const main = makeMain('o-5', db);
    const over = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { d: 'x'.repeat(65_529) } },
    });
    expect(over.ok).toBe(false);
    expect(over.code).toBe('PAYLOAD_TOO_LARGE');
    expect(table('saves').size).toBe(0);
    const edge = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { d: 'x'.repeat(65_528) } },
    });
    expect(edge.ok).toBe(true);
  });

  it('config.get / announcements.list 注入 warmCache 后二次调用零 DB 读；未注入直调', async () => {
    const { db, table } = makeFakeDb();
    table('config').set('global', { data: { a: 1 } });
    table('announcements').set('x', { id: 'v', date: '2026-12-01', title: 'T', body: 'B' });
    const cs = countingStore(new WechatCloudDbStore(db));
    const main = createWechatMain({ getOpenId: () => 'o-6', store: cs.store, clock: () => 5_000, warmCache: new GatewayWarmCache({ ttlMs: 120_000 }) });
    await main({ action: 'config.get' });
    await main({ action: 'config.get' });
    await main({ action: 'announcements.list' });
    await main({ action: 'announcements.list' });
    expect(cs.counts.getConfig).toBe(1);
    expect(cs.counts.listAnnouncements).toBe(1);

    const cs2 = countingStore(new WechatCloudDbStore(db));
    const plain = createWechatMain({ getOpenId: () => 'o-6', store: cs2.store, clock: () => 5_000 });
    await plain({ action: 'config.get' });
    await plain({ action: 'config.get' });
    expect(cs2.counts.getConfig).toBe(2);
  });
});

// ══════════════ [WXG-T-1366] 方案 B：doc.erase（env flag 门） + 方案 C：进度单调性硬校验

describe('doc.erase gateway route (WXG-T-1366 B)', () => {
  it('缺省关闭（env flag 未配）：返回 FORBIDDEN，文档不动', async () => {
    const { db, table } = makeFakeDb();
    const closed = makeMain('o-e0', db);
    const saved = await closed({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 1 } },
    });
    expect(saved.ok).toBe(true);
    const res = await closed({
      action: 'doc.erase',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(res).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(table('saves').has('wx:o-e0::beads_save')).toBe(true);
  });

  it('flag 开启：擦除现有多文档幂等 + 白名单外集合拒绝 + 未鉴权拒绝', async () => {
    const { db, table } = makeFakeDb();
    const target = createWechatMain({
      getOpenId: () => 'o-e1',
      store: new WechatCloudDbStore(db),
      clock: () => 5_000,
      allowDocErase: true,
    });
    const anon = createWechatMain({
      getOpenId: () => null,
      store: new WechatCloudDbStore(db),
      clock: () => 5_000,
      allowDocErase: true,
    });
    await target({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 9 } },
    });
    await target({
      action: 'doc.save',
      payload: { collection: 'player_meta', key: 'beads_meta', data: { coins: 88 } },
    });

    const unauthorized = await anon({
      action: 'doc.erase',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(unauthorized).toMatchObject({ ok: false, code: 'UNAUTHORIZED' });

    const forbiddenCol = await target({
      action: 'doc.erase',
      payload: { collection: 'config', key: 'global' },
    });
    expect(forbiddenCol).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    const first = await target({
      action: 'doc.erase',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(first).toEqual({ ok: true, data: { erased: true } });
    expect(table('saves').has('wx:o-e1::beads_save')).toBe(false);

    const repeat = await target({
      action: 'doc.erase',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(repeat).toEqual({ ok: true, data: { erased: false } });

    const meta = await target({
      action: 'doc.erase',
      payload: { collection: 'player_meta', key: 'beads_meta' },
    });
    expect(meta).toEqual({ ok: true, data: { erased: true } });
    expect(table('meta').size).toBe(0);
  });

  it('MemoryGatewayStore 支持 eraseDoc；未实现 eraseDoc 的 store 返回 NOT_CONFIGURED', async () => {
    const { MemoryGatewayStore } = await import('../../../../cloud/gateway/src/memory-store.js');
    const store = new MemoryGatewayStore();
    await store.saveDoc('u-1', 'player_progress', 'beads_save', { runs: 2 }, undefined, 1);
    const ext = { allowDocErase: true };
    const erased = await handleGatewayRequest(
      { action: 'doc.erase', payload: { collection: 'player_progress', key: 'beads_save' } },
      { uid: 'u-1', channel: 'node', isGuest: false },
      store,
      () => 1,
      ext,
    );
    expect(erased).toEqual({ ok: true, data: { erased: true } });

    const noErase = {} as GatewayStore;
    const res = await handleGatewayRequest(
      { action: 'doc.erase', payload: { collection: 'player_progress', key: 'beads_save' } },
      { uid: 'u-1', channel: 'node', isGuest: false },
      noErase,
      () => 1,
      ext,
    );
    expect(res).toMatchObject({ ok: false, code: 'NOT_CONFIGURED' });
  });
});

describe('doc.reset gateway route (player reset)', () => {
  it('无需 env flag：已鉴权用户可擦除自己的进度/元数据文档（幂等）；白名单外与未鉴权拒绝', async () => {
    const { db, table } = makeFakeDb();
    const target = makeMain('o-r1', db); // 默认 allowDocErase=false + progressGuard=true
    const anon = makeMain(null, db);
    await target({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 9 } },
    });
    await target({
      action: 'doc.save',
      payload: { collection: 'player_meta', key: 'beads_meta', data: { coins: 88 } },
    });

    const unauthorized = await anon({
      action: 'doc.reset',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(unauthorized).toMatchObject({ ok: false, code: 'UNAUTHORIZED' });

    const forbiddenCol = await target({
      action: 'doc.reset',
      payload: { collection: 'config', key: 'global' },
    });
    expect(forbiddenCol).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    const first = await target({
      action: 'doc.reset',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(first).toEqual({ ok: true, data: { erased: true } });
    expect(table('saves').has('wx:o-r1::beads_save')).toBe(false);

    const repeat = await target({
      action: 'doc.reset',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(repeat).toEqual({ ok: true, data: { erased: false } });

    const meta = await target({
      action: 'doc.reset',
      payload: { collection: 'player_meta', key: 'beads_meta' },
    });
    expect(meta).toEqual({ ok: true, data: { erased: true } });
    expect(table('meta').size).toBe(0);
  });
});

describe('progress monotonic guard (WXG-T-1366 C)', () => {
  const progressed = {
    runs: 12,
    onboarded: true,
    starsByUid: { L00001: 3, L00002: 2 },
    settleBestByUid: { L00001: 1800 },
  };
  const empty = {
    runs: 0,
    onboarded: false,
    starsByUid: { L00001: 0, L00002: 0 },
    settleBestByUid: {},
  };

  function makeGuarded(openId: string | null, db: WechatCloudDatabaseLike, progressGuard = true) {
    return createWechatMain({
      getOpenId: () => openId,
      store: new WechatCloudDbStore(db),
      clock: () => 5_000,
      progressGuard,
    });
  }

  it('prod 守卫开：doc.save「有进度 → 无进度」拒绝 PROGRESS_REGRESSION，原档不变', async () => {
    const { db, table } = makeFakeDb();
    const main = makeGuarded('o-g1', db);
    const first = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: progressed },
    });
    expect(first.ok).toBe(true);
    const before = table('saves').get('wx:o-g1::beads_save');

    const wipe = await main({
      action: 'doc.save',
      payload: {
        collection: 'player_progress',
        key: 'beads_save',
        data: empty,
        expectedRevision: first.revision,
      },
    });
    expect(wipe).toMatchObject({ ok: false, code: 'PROGRESS_REGRESSION' });
    expect(table('saves').get('wx:o-g1::beads_save')).toEqual(before);

    // 有进度 → 有进度：正常保存（CAS 走通）
    const progressedNext = { ...progressed, runs: 13, starsByUid: { L00001: 3, L00002: 3 } };
    const ok = await main({
      action: 'doc.save',
      payload: {
        collection: 'player_progress',
        key: 'beads_save',
        data: progressedNext,
        expectedRevision: first.revision,
      },
    });
    expect(ok.ok).toBe(true);
  });

  it('prod 守卫开：doc.batchSave 命中 wipe ⇒ 整批拒绝零半写入（meta 也不写）', async () => {
    const { db, table } = makeFakeDb();
    const main = makeGuarded('o-g2', db);
    const first = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: progressed },
    });
    const res = await main({
      action: 'doc.batchSave',
      payload: {
        items: [
          {
            collection: 'player_progress',
            key: 'beads_save',
            data: empty,
            expectedRevision: first.revision,
          },
          { collection: 'player_meta', key: 'beads_meta', data: { coins: 0 } },
        ],
      },
    });
    expect(res).toMatchObject({ ok: false, code: 'PROGRESS_REGRESSION' });
    expect(table('saves').get('wx:o-g2::beads_save')?.data).toEqual(progressed);
    expect(table('meta').has('wx:o-g2::beads_meta')).toBe(false);
  });

  it('无进度 → 无进度不拦；守卫关闭（dev）允许清零；erase 不受守卫限制', async () => {
    const { db } = makeFakeDb();
    const main = makeGuarded('o-g3', db);
    const fresh1 = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: empty },
    });
    expect(fresh1.ok).toBe(true);
    const fresh2 = await main({
      action: 'doc.save',
      payload: {
        collection: 'player_progress',
        key: 'beads_save',
        data: { ...empty, runs: 1 },
        expectedRevision: fresh1.revision,
      },
    });
    expect(fresh2.ok).toBe(true);

    const dev = makeGuarded('o-g4', db, false);
    const seeded = await dev({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: progressed },
    });
    expect(seeded.ok).toBe(true);
    const wipe = await dev({
      action: 'doc.save',
      payload: {
        collection: 'player_progress',
        key: 'beads_save',
        data: empty,
        expectedRevision: seeded.revision,
      },
    });
    expect(wipe.ok).toBe(true);

    const eraser = createWechatMain({
      getOpenId: () => 'o-g5',
      store: new WechatCloudDbStore(db),
      clock: () => 5_000,
      progressGuard: true,
      allowDocErase: true,
    });
    await eraser({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: progressed },
    });
    const erased = await eraser({
      action: 'doc.erase',
      payload: { collection: 'player_progress', key: 'beads_save' },
    });
    expect(erased).toEqual({ ok: true, data: { erased: true } });
    const freshAfterErase = await eraser({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: empty },
    });
    expect(freshAfterErase.ok).toBe(true);
  });
});

describe('resolveGatewayRuntimeFlags (WXG-T-1366)', () => {
  it('缺省：erase 关、progressGuard 开；env 显式配值才切换', () => {
    expect(resolveGatewayRuntimeFlags({})).toEqual({ allowDocErase: false, progressGuard: true });
    expect(resolveGatewayRuntimeFlags({ GATEWAY_ALLOW_DOC_ERASE: '1' })).toEqual({
      allowDocErase: true,
      progressGuard: true,
    });
    expect(resolveGatewayRuntimeFlags({ GATEWAY_ALLOW_DOC_ERASE: 'true' })).toEqual({
      allowDocErase: true,
      progressGuard: true,
    });
    expect(resolveGatewayRuntimeFlags({ GATEWAY_ALLOW_DOC_ERASE: '0' })).toEqual({
      allowDocErase: false,
      progressGuard: true,
    });
    expect(resolveGatewayRuntimeFlags({ GATEWAY_PROGRESS_GUARD: '0' })).toEqual({
      allowDocErase: false,
      progressGuard: false,
    });
    expect(resolveGatewayRuntimeFlags({ GATEWAY_PROGRESS_GUARD: 'false' })).toEqual({
      allowDocErase: false,
      progressGuard: false,
    });
    expect(resolveGatewayRuntimeFlags({ GATEWAY_PROGRESS_GUARD: '1' })).toEqual({
      allowDocErase: false,
      progressGuard: true,
    });
  });
});
