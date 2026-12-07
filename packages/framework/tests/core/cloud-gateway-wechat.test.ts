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

class FakeCollection implements WechatCloudCollectionLike {
  constructor(private readonly _rows: Map<string, Record<string, unknown>>) {}

  doc(id: string) {
    const rows = this._rows;
    return {
      get: async (): Promise<WechatCloudGetResult> => {
        const row = rows.get(id);
        return { data: row ? [row] : [] };
      },
      set: async (data: Record<string, unknown>): Promise<unknown> => {
        rows.set(id, { ...data });
        return { stats: { writes: 1 } };
      },
      update: async (data: Record<string, unknown>): Promise<unknown> => {
        rows.set(id, { ...rows.get(id), ...data });
        return { stats: { writes: 1 } };
      },
    };
  }

  where(cond: Record<string, unknown>) {
    const rows = this._rows;
    return {
      get: async (): Promise<WechatCloudGetResult> => {
        const all = Array.from(rows.values());
        const keys = Object.keys(cond);
        const matched = keys.length === 0 ? all : all.filter((row) =>
          keys.every((k) => row[k] === cond[k]),
        );
        return { data: matched.map((r) => ({ ...r })) };
      },
      add: async (data: Record<string, unknown>): Promise<unknown> => {
        const id = `auto-${rows.size + 1}`;
        rows.set(id, { ...data });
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
    // 物理集合 = saves（player_progress 映射），文档键 = `${uid}::${key}`
    expect(table('saves').get('wx:o-1::beads_save')).toMatchObject({ revision: '1' });

    const conflict = await main({
      action: 'doc.save',
      payload: { collection: 'player_progress', key: 'beads_save', data: { runs: 9 }, expectedRevision: 'rev-stale' },
    });
    expect(conflict.ok).toBe(false);
    expect(conflict.code).toBe('CONFLICT');
    expect(conflict.conflict).toBe(true);
    expect(conflict.serverDoc?.data).toEqual({ runs: 3 });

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
    expect(table('meta').get('wx:a::beads_meta')?.data).toEqual({ coins: 1 });
    expect(table('meta').get('wx:b::beads_meta')?.data).toEqual({ coins: 2 });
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
});
