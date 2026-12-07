/**
 * `[WXG-T-1202]` 微信云数据库网关适配器 + 云函数入口全动作单测（spec §6 S1）。
 * 假 `WechatCloudDatabaseLike`（纯 Map 内存件），⛔ 不安装 wx-server-sdk、不触真云环境。
 */

import { describe, expect, it } from 'vitest';
import {
  WechatCloudDbStore,
  type WechatCloudCollectionLike,
  type WechatCloudDatabaseLike,
  type WechatCloudGetResult,
} from '../../../../cloud/gateway/src/stores/wechat-clouddb-store.js';
import { createWechatMain } from '../../../../cloud/gateway/src/wechat-entry.js';
import type { GatewayResponse } from '../../../../cloud/gateway/src/types.js';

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
