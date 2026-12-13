/**
 * `[WXG-T-1267]` WCA-07：云配额预算机械回归门禁 + WCA-02/04/05/06 边界与降级全覆盖。
 *
 * 纯内存假 `CloudPort`（直连 `MemoryGatewayStore` + `handleGatewayRequest`），
 * `calls` 数组 = 每一次真实云函数往返（预取/预提交缓冲命中不入账）。
 * ⛔ 不触 wx / 网络 / 真机。
 */

import { describe, expect, it, vi, afterEach } from 'vitest';
import { SaveManager, type CloudPort, type Storage } from '@wxgame/framework';
import { MemoryGatewayStore } from '../../../cloud/gateway/src/memory-store.js';
import { handleGatewayRequest } from '../../../cloud/gateway/src/router.js';
import { GatewayWarmCache } from '../../../cloud/gateway/src/warm-cache.js';
import type { GatewayStore, GatewayUser } from '../../../cloud/gateway/src/types.js';
import {
  BeadsCloudSyncController,
  CLOUD_LIVEOPS_CACHE_KEY,
  DEFAULT_CLOUD_DEBOUNCE_MS,
  DEFAULT_CLOUD_MAX_CALLS_PER_SESSION,
  DEFAULT_CLOUD_MIN_INTERVAL_MS,
  parseCloudSyncPolicy,
  stableContentHash,
} from '../src/game/cloud-sync.js';
import { SAVE_KEY, defaultBeadsSave, type BeadsSave } from '../src/game/save-schema.js';
import { META_SAVE_KEY, defaultBeadsMeta, type BeadsMeta } from '../src/game/meta-save-schema.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => {
      map.set(k, v);
    },
    remove: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    keys: () => Array.from(map.keys()),
  };
}

interface RigOpts {
  readonly store: GatewayStore;
  readonly clock: () => number;
  readonly storage: Storage;
  readonly warmCache?: GatewayWarmCache;
  readonly oldGateway?: boolean;
  readonly hangBatchSave?: boolean;
  /** `[T-Fix-02]` `doc.batchSave` 超时后才 reject 的迟到失败（ms）。 */
  readonly lateRejectBatchSaveMs?: number;
  /** `[T-Fix-03]` 篡改网关 batchSave 响应 results（空表 / 缺槽位）。 */
  readonly mutateBatchSaveResults?: (results: unknown[]) => unknown[];
  /** `[T-Fix-03]` 仅含必选方法的底层 `CloudPort`（无 `invoke` / `saveDocWithResult`）。 */
  readonly minimalCloud?: boolean;
  readonly maxCallsPerSession?: number;
  readonly flushTimeoutMs?: number;
  readonly onQuotaGuardTriggered?: (info: {
    readonly sessionCalls: number;
    readonly limit: number;
    readonly mode: 'full' | 'readonly' | 'disabled';
  }) => void;
}

const USER: GatewayUser = { uid: 'u-1', channel: 'wechat', isGuest: false };

function makeRig(opts: RigOpts) {
  const calls: string[] = [];
  const cloud: CloudPort = {
    isAvailable: () => true,
    ensureSession: async () => {
      calls.push('session');
      return { uid: USER.uid, channel: 'wechat', serverTimeMs: opts.clock(), isGuest: false };
    },
    loadDoc: async <T>(c: string, k: string) => {
      calls.push('doc.load');
      const d = await opts.store.loadDoc<T>(USER.uid, c, k);
      return d ?? null;
    },
    saveDoc: async <T>(c: string, k: string, d: T) => {
      calls.push('doc.save');
      const r = await opts.store.saveDoc(USER.uid, c, k, d, undefined, opts.clock());
      return r.ok;
    },
    saveDocWithResult: async <T>(
      c: string,
      k: string,
      d: T,
      o?: { readonly expectedRevision?: string },
    ) => {
      calls.push('doc.save');
      return opts.store.saveDoc(USER.uid, c, k, d, o?.expectedRevision, opts.clock());
    },
    invoke: async <TReq, TRes>(action: string, payload?: TReq) => {
      calls.push(action);
      if (opts.oldGateway === true) {
        return { ok: false, code: 'UNKNOWN_ACTION' };
      }
      if (opts.hangBatchSave === true && action === 'doc.batchSave') {
        return new Promise<{ ok: boolean; data?: TRes }>(() => undefined);
      }
      if (opts.lateRejectBatchSaveMs !== undefined && action === 'doc.batchSave') {
        return new Promise<{ ok: boolean; data?: TRes }>((_resolve, reject) => {
          setTimeout(() => reject(new Error('late network failure')), opts.lateRejectBatchSaveMs);
        });
      }
      const res = await handleGatewayRequest(
        { action, payload },
        USER,
        opts.store,
        opts.clock,
        opts.warmCache ? { warmCache: opts.warmCache } : undefined,
      );
      if (
        action === 'doc.batchSave' &&
        opts.mutateBatchSaveResults !== undefined &&
        res.ok &&
        res.data !== undefined
      ) {
        const d = res.data as { results?: unknown[] };
        return { ok: true, data: { results: opts.mutateBatchSaveResults(d.results ?? []) } as TRes };
      }
      return res.ok
        ? { ok: true, data: res.data as TRes }
        : { ok: false, code: res.code, error: res.error };
    },
    fetchRemoteConfig: async () => {
      calls.push('config.get');
      return opts.store.getConfig();
    },
    fetchAnnouncements: async () => {
      calls.push('announcements.list');
      return opts.store.listAnnouncements();
    },
  };
  // `[T-Fix-03]` 最小能力面：仅必选方法（无 invoke / saveDocWithResult / liveops 腿）
  const effectiveCloud: CloudPort =
    opts.minimalCloud === true
      ? {
          isAvailable: cloud.isAvailable,
          ensureSession: () => cloud.ensureSession!(),
          loadDoc: <T>(c: string, k: string) => cloud.loadDoc!<T>(c, k),
          saveDoc: <T>(c: string, k: string, d: T) => cloud.saveDoc!<T>(c, k, d),
        }
      : cloud;

  const levelKeys = levelIdentityKeys(LEVELS);
  const progressSave = new SaveManager<BeadsSave>(opts.storage, {
    key: SAVE_KEY,
    version: 7,
    defaults: () => defaultBeadsSave(),
  });
  const metaSave = new SaveManager<BeadsMeta>(opts.storage, {
    key: META_SAVE_KEY,
    version: 3,
    defaults: () => defaultBeadsMeta(),
  });
  const ctrl = new BeadsCloudSyncController({
    cloud: effectiveCloud,
    storage: opts.storage,
    clock: opts.clock,
    progressSave,
    levelKeys,
    metaSave,
    onProgressApplied: () => undefined,
    onMetaApplied: () => undefined,
    ...(opts.maxCallsPerSession !== undefined ? { maxCallsPerSession: opts.maxCallsPerSession } : {}),
    ...(opts.flushTimeoutMs !== undefined ? { flushTimeoutMs: opts.flushTimeoutMs } : {}),
    ...(opts.onQuotaGuardTriggered ? { onQuotaGuardTriggered: opts.onQuotaGuardTriggered } : {}),
  });
  return { ctrl, calls, progressSave, metaSave };
}

/** 计数包装 store（断言热缓存对 DB 读取次数的削减）。 */
function countingStore(base: GatewayStore) {
  const counts = { getConfig: 0, listAnnouncements: 0 };
  const store: GatewayStore = {
    loadDoc: async <T>(uid: string, c: string, k: string) => {
      return (await base.loadDoc<T>(uid, c, k)) as { data: T; updatedAt: number; revision: string } | null;
    },
    saveDoc: async <T>(uid: string, c: string, k: string, d: T, rev: string | undefined, now: number) =>
      base.saveDoc(uid, c, k, d, rev, now),
    getConfig: async () => {
      counts.getConfig += 1;
      return base.getConfig();
    },
    listAnnouncements: async () => {
      counts.listAnnouncements += 1;
      return base.listAnnouncements();
    },
    commitLedger: async (uid, e, now) => base.commitLedger(uid, e, now),
  };
  return { store, counts };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('WCA-02 · parseCloudSyncPolicy / stableContentHash / 本地缓存预热', () => {
  it('mode 仅认三值（脏/缺失 ⇒ full fail-open）；数值逐项钳制并走 defaults 链', () => {
    expect(parseCloudSyncPolicy({}).mode).toBe('full');
    expect(parseCloudSyncPolicy({ cloudSync: { mode: 'bogus' } }).mode).toBe('full');
    expect(parseCloudSyncPolicy({ cloudSync: 'nope' }).mode).toBe('full');
    expect(parseCloudSyncPolicy({ cloudSync: { mode: 'disabled' } }).mode).toBe('disabled');
    expect(parseCloudSyncPolicy({ cloudSync: { mode: 'readonly' } }).mode).toBe('readonly');

    expect(parseCloudSyncPolicy({ cloudSync: { debounceMs: 1 } }).debounceMs).toBe(5_000);
    expect(parseCloudSyncPolicy({ cloudSync: { debounceMs: 1e9 } }).debounceMs).toBe(300_000);
    expect(parseCloudSyncPolicy({ cloudSync: { debounceMs: 'x' } }, { debounceMs: 42_000 }).debounceMs).toBe(42_000);
    expect(parseCloudSyncPolicy({ cloudSync: { minSyncIntervalMs: 1 } }).minSyncIntervalMs).toBe(3_000);
    expect(parseCloudSyncPolicy({ cloudSync: { maxCallsPerSession: 1 } }).maxCallsPerSession).toBe(4);
    expect(parseCloudSyncPolicy({}, { maxCallsPerSession: 999 }).maxCallsPerSession).toBe(500);

    expect(parseCloudSyncPolicy({}).debounceMs).toBe(DEFAULT_CLOUD_DEBOUNCE_MS);
    expect(parseCloudSyncPolicy({}).minSyncIntervalMs).toBe(DEFAULT_CLOUD_MIN_INTERVAL_MS);
    expect(parseCloudSyncPolicy({}).maxCallsPerSession).toBe(DEFAULT_CLOUD_MAX_CALLS_PER_SESSION);
  });

  it('stableContentHash：键序无关、值敏感、数组序敏感、循环不抛错', () => {
    expect(stableContentHash({ a: 1, b: { x: 1, y: 2 } })).toBe(stableContentHash({ b: { y: 2, x: 1 }, a: 1 }));
    expect(stableContentHash([1, 2])).not.toBe(stableContentHash([2, 1]));
    expect(stableContentHash({ a: 1 })).not.toBe(stableContentHash({ a: 2 }));
    const circular: Record<string, unknown> = {};
    circular['self'] = circular;
    expect(() => stableContentHash(circular)).not.toThrow();
  });

  it('构造期从 CLOUD_LIVEOPS_CACHE_KEY 恢复 config + 预计算 policy；脏 JSON 容错不抛错', () => {
    const storage = makeStorage();
    storage.set(
      CLOUD_LIVEOPS_CACHE_KEY,
      JSON.stringify({ config: { cloudSync: { mode: 'disabled' } }, configHash: 'h1' }),
    );
    const rig = makeRig({ store: new MemoryGatewayStore(), clock: () => 1, storage });
    expect(rig.ctrl.policy.mode).toBe('disabled');
    expect(rig.ctrl.remoteConfig).toEqual({ cloudSync: { mode: 'disabled' } });

    storage.set(CLOUD_LIVEOPS_CACHE_KEY, '{oops');
    const rig2 = makeRig({ store: new MemoryGatewayStore(), clock: () => 1, storage });
    expect(rig2.ctrl.policy.mode).toBe('full');
    expect(rig2.ctrl.remoteConfig).toEqual({});
  });
});

describe('WCA-04 · Scenario 1 — boot.sync 五合一 + 热容器缓存命中', () => {
  it('冷启仅 1 次 boot.sync；config/公告/双档全生效；120s 内三次冷启 DB 读 config/announcements 恒 1 且零重复下行', async () => {
    const store = new MemoryGatewayStore();
    store.setConfig({ hintEnabled: true, cloudSync: { debounceMs: 5_000 } });
    store.setAnnouncements([{ id: 'v2', date: '2026-12-05', title: 'R', body: 'b' }]);
    const cs = countingStore(store);
    const warm = new GatewayWarmCache({ ttlMs: 120_000 });
    let nowMs = 1_000_000;
    const clock = () => nowMs;
    const storage = makeStorage();

    const r1 = makeRig({ store: cs.store, clock, storage, warmCache: warm });
    await r1.ctrl.syncOnBoot();
    expect(r1.calls).toEqual(['boot.sync']); // 1 次云函数完成全部五件事
    expect(r1.ctrl.remoteConfig).toEqual({ hintEnabled: true, cloudSync: { debounceMs: 5_000 } });
    expect(r1.ctrl.remoteAnnouncements).toEqual([{ id: 'v2', date: '2026-12-05', title: 'R', body: 'b' }]);
    expect(r1.ctrl.policy.debounceMs).toBe(5_000);
    expect(r1.ctrl.sessionCallCount).toBe(1);

    // 第 2/3 次冷启（携带上次指纹、120s 内）⇒ 热缓存命中，DB 读恒 1 次
    nowMs = 1_060_000;
    const r2 = makeRig({ store: cs.store, clock, storage, warmCache: warm });
    await r2.ctrl.syncOnBoot();
    expect(r2.calls).toEqual(['boot.sync']);
    expect(r2.ctrl.remoteConfig).toEqual({ hintEnabled: true, cloudSync: { debounceMs: 5_000 } }); // notModified ⇒ 本地缓存沿用
    nowMs = 1_100_000;
    const r3 = makeRig({ store: cs.store, clock, storage, warmCache: warm });
    await r3.ctrl.syncOnBoot();
    expect(cs.counts.getConfig).toBe(1);
    expect(cs.counts.listAnnouncements).toBe(1);
  });

  it('并发防重入：同控制器并发 syncOnBoot 只发 1 次 boot.sync', async () => {
    const rig = makeRig({ store: new MemoryGatewayStore(), clock: () => 1, storage: makeStorage() });
    await Promise.all([rig.ctrl.syncOnBoot(), rig.ctrl.syncOnBoot()]);
    expect(rig.calls.filter((c) => c === 'boot.sync')).toHaveLength(1);
  });
});

describe('WCA-05 · Scenario 2 — doc.batchSave 打包写 + 差异跳过 + 单侧 CAS 冲突', () => {
  it('(a) 双档同脏 ⇒ 1 次 batchSave；(b) 无实质变更 ⇒ 0 调用清脏；(c) 单侧冲突 ⇒ 局部合并仅重传 1 次 doc.save', async () => {
    const store = new MemoryGatewayStore();
    let nowMs = 1_000_000;
    const rig = makeRig({ store, clock: () => nowMs, storage: makeStorage() });
    await rig.ctrl.syncOnBoot();
    expect(rig.calls).toEqual(['boot.sync']);

    // (a)
    rig.progressSave.patch({ runs: 5 });
    rig.progressSave.save();
    rig.ctrl.markProgressDirty();
    rig.metaSave.patch({ coins: 120 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(true);
    expect(rig.calls.slice(1)).toEqual(['doc.batchSave']);
    expect((await store.loadDoc(USER.uid, 'player_progress', 'beads_save'))?.data).toMatchObject({ runs: 5 });
    expect((await store.loadDoc(USER.uid, 'player_meta', 'beads_meta'))?.data).toMatchObject({ coins: 120 });

    // (b) 内容无实质变化再标脏 ⇒ 差异哈希命中，0 云调用即清脏
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(true);
    expect(rig.ctrl.metaStore.isDirty).toBe(false);
    expect(rig.calls).toHaveLength(2);

    // (c) meta 远端被另一台设备升版 ⇒ CAS 冲突，仅 meta 合并重传 1 次 doc.save
    rig.metaSave.patch({ coins: 200 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    const curMeta = await store.loadDoc(USER.uid, 'player_meta', 'beads_meta');
    await store.saveDoc(
      USER.uid,
      'player_meta',
      'beads_meta',
      { ...(curMeta as { data: Record<string, unknown> }).data, coins: 999 },
      curMeta!.revision,
      nowMs,
    );
    expect(await rig.ctrl.flushNow()).toBe(true);
    expect(rig.calls.slice(2)).toEqual(['doc.batchSave', 'doc.save']);
    expect(rig.ctrl.metaStore.isDirty).toBe(false);
    // progress 未被重复上传（远端仍为 runs:5、rev 不变）
    const pd = await store.loadDoc(USER.uid, 'player_progress', 'beads_save');
    expect(pd?.data).toMatchObject({ runs: 5 });
    expect(pd?.revision).toBe(rig.ctrl.progressStore.revision);
  });
});

describe('WCA-06 · Scenario 3 — 64 KB 拒写与老网关 UNKNOWN_ACTION 回退', () => {
  it('超 64 KB 文档 ⇒ 网关拒写零落库，flushNow false 且 dirty 保留', async () => {
    const store = new MemoryGatewayStore();
    const rig = makeRig({ store, clock: () => 1_000, storage: makeStorage() });
    await rig.ctrl.syncOnBoot();
    rig.metaSave.patch({ nickname: 'x'.repeat(70_000) });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(false);
    expect(rig.calls).toEqual(['boot.sync', 'doc.batchSave']);
    expect(rig.ctrl.metaStore.isDirty).toBe(true);
    expect(await store.loadDoc(USER.uid, 'player_meta', 'beads_meta')).toBeNull();
  });

  it('老网关（boot.sync/doc.batchSave 均 UNKNOWN_ACTION）⇒ 冷启回退旧 5 次接口、写回回退逐个 doc.save，零抛错', async () => {
    const store = new MemoryGatewayStore();
    const rig = makeRig({ store, clock: () => 1_000, storage: makeStorage(), oldGateway: true });
    await rig.ctrl.syncOnBoot();
    expect(rig.calls[0]).toBe('boot.sync');
    expect(rig.calls.filter((c) => c === 'doc.load')).toHaveLength(2);
    expect(rig.calls.filter((c) => c === 'config.get')).toHaveLength(1);
    expect(rig.calls.filter((c) => c === 'announcements.list')).toHaveLength(1);
    expect(rig.calls.filter((c) => c === 'session')).toHaveLength(1);

    rig.metaSave.patch({ coins: 50 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(true);
    expect(rig.calls).toContain('doc.batchSave');
    expect(rig.calls.filter((c) => c === 'doc.save')).toHaveLength(1);
    expect((await store.loadDoc(USER.uid, 'player_meta', 'beads_meta'))?.data).toMatchObject({ coins: 50 });
  });
});

describe('WCA-02 · Scenario 4 — 远端熔断开关与单会话配额护栏', () => {
  it('readonly / disabled ⇒ 写档拦截 0 云调用、dirty 保留、读腿不受影响', async () => {
    for (const mode of ['readonly', 'disabled'] as const) {
      const store = new MemoryGatewayStore();
      store.setConfig({ cloudSync: { mode } });
      const rig = makeRig({ store, clock: () => 1_000, storage: makeStorage() });
      await rig.ctrl.syncOnBoot();
      expect(rig.ctrl.policy.mode).toBe(mode);
      rig.metaSave.patch({ coins: 30 });
      rig.metaSave.save();
      rig.ctrl.markMetaDirty();
      expect(await rig.ctrl.flushNow()).toBe(false);
      rig.ctrl.tick(60_000);
      expect(rig.calls).toEqual(['boot.sync']); // 无任何写调用
      expect(rig.ctrl.metaStore.isDirty).toBe(true); // dirty 本地保留不丢
    }
  });

  it('maxCallsPerSession=4 ⇒ 达上限后拦截后续云调用，仅触发 1 次 onQuotaGuardTriggered', async () => {
    const guard = vi.fn();
    const store = new MemoryGatewayStore();
    const rig = makeRig({
      store,
      clock: () => 1_000,
      storage: makeStorage(),
      maxCallsPerSession: 4,
      onQuotaGuardTriggered: guard,
    });
    await rig.ctrl.syncOnBoot(); // 1 次
    for (let i = 0; i < 10; i += 1) {
      rig.metaSave.patch({ coins: 100 + i });
      rig.metaSave.save();
      rig.ctrl.markMetaDirty();
      await rig.ctrl.flushNow();
    }
    expect(rig.calls.filter((c) => c === 'doc.batchSave')).toHaveLength(3); // 1 boot + 3 flush = 4 封顶
    expect(guard).toHaveBeenCalledTimes(1);
    expect(rig.ctrl.quotaGuardHit).toBe(true);
    expect(rig.ctrl.sessionCallCount).toBe(4);
    // 超限后 tick 不再触发
    const before = rig.calls.length;
    rig.ctrl.tick(60_000);
    expect(rig.calls).toHaveLength(before);
  });

  it('flushTimeoutMs=50 且请求永不返回 ⇒ 确定性 resolve false、零残留定时器、dirty 保留', async () => {
    vi.useFakeTimers();
    const store = new MemoryGatewayStore();
    const rig = makeRig({
      store,
      clock: () => 1_000,
      storage: makeStorage(),
      hangBatchSave: true,
      flushTimeoutMs: 50,
    });
    await rig.ctrl.syncOnBoot();
    rig.metaSave.patch({ coins: 77 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    const p = rig.ctrl.flushNow();
    await vi.advanceTimersByTimeAsync(60);
    expect(await p).toBe(false);
    expect(vi.getTimerCount()).toBe(0); // finally 必 clearTimeout
    expect(rig.ctrl.metaStore.isDirty).toBe(true);
  });
});

describe('WCA-07 · Scenario 5 — 典型一日玩家流程配额机械回归门禁', () => {
  it('2 次冷启 + 10 分钟空闲 + 3 局结算 + 1 次换肤 + 1 次空刷 + 1 次 onPause ⇒ 总云函数调用 ≤ 8', async () => {
    const store = new MemoryGatewayStore();
    let nowMs = 1_000_000;
    const clock = () => nowMs;
    const storage = makeStorage();

    const r1 = makeRig({ store, clock, storage });
    await r1.ctrl.syncOnBoot();
    const boot1Calls = r1.calls.length;
    expect(boot1Calls).toBeLessThanOrEqual(1); // 每次冷启 ≤ 1 次云函数

    // 10 分钟空闲帧（无脏 ⇒ 0 调用）
    for (let i = 0; i < 600; i += 1) {
      nowMs += 1_000;
      r1.ctrl.tick(1_000);
    }
    expect(r1.calls.length).toBe(boot1Calls); // 空闲 = 0 次

    // 3 局游玩结算（每局双档变化 + flushNow）
    for (let round = 0; round < 3; round += 1) {
      r1.progressSave.patch({ runs: round + 1 });
      r1.progressSave.save();
      r1.ctrl.markProgressDirty();
      r1.metaSave.patch({ coins: 50 * (round + 1) });
      r1.metaSave.save();
      r1.ctrl.markMetaDirty();
      expect(await r1.ctrl.flushNow()).toBe(true);
    }

    // 1 次换肤
    r1.metaSave.patch({ ownedSkinIds: ['skin-a'] });
    r1.metaSave.save();
    r1.ctrl.markMetaDirty();
    expect(await r1.ctrl.flushNow()).toBe(true);

    // 1 次无改动空刷 ⇒ 0 调用
    const beforeNoop = r1.calls.length;
    r1.ctrl.markMetaDirty();
    expect(await r1.ctrl.flushNow()).toBe(true);
    expect(r1.calls.length).toBe(beforeNoop); // 无改动 flushNow = 0 次

    // 1 次切后台 onPause flush（不脏 ⇒ 0 调用）
    expect(await r1.ctrl.flushNow()).toBe(true);
    expect(r1.calls.length).toBe(beforeNoop);

    // 第二次冷启动（新控制器、同 storage：指纹沿用）
    const r2 = makeRig({ store, clock, storage });
    await r2.ctrl.syncOnBoot();
    expect(r2.calls.filter((c) => c === 'boot.sync')).toHaveLength(1);

    const total = r1.calls.length + r2.calls.length;
    expect(total).toBeLessThanOrEqual(8);
    // 明细：1 boot + 4 batchSave + 1 boot = 6
    expect(r1.calls.filter((c) => c === 'doc.batchSave')).toHaveLength(4);
    expect(r2.calls.filter((c) => c === 'doc.save')).toHaveLength(0);
  });
});

describe('T-Fix-01..03 · 盲审返工回归', () => {
  it('① boot 在途时 flushNow 等待冷启落定并被 readonly 熔断拦截（0 写调用）；tick 达上限触发护栏恰 1 次', async () => {
    // (a) `_doFlush` 入口等待 `_bootInFlight`：切后台抢跑写档不得绕过本次冷启的熔断开关
    const store = new MemoryGatewayStore();
    store.setConfig({ cloudSync: { mode: 'readonly' } });
    const rig = makeRig({ store, clock: () => 1_000, storage: makeStorage() });
    const bootP = rig.ctrl.syncOnBoot(); // 不 await：boot.sync 在途
    rig.metaSave.patch({ coins: 42 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    const flushP = rig.ctrl.flushNow();
    await bootP;
    expect(await flushP).toBe(false);
    expect(rig.calls).toEqual(['boot.sync']); // 0 写调用（修复前会抢发 doc.batchSave）
    expect(rig.ctrl.metaStore.isDirty).toBe(true);

    // (b) `tick()` 达单会话上限同样上报护栏（修复前仅 flushNow 路径触发）
    const guard = vi.fn();
    const rig2 = makeRig({
      store: new MemoryGatewayStore(),
      clock: () => 1_000,
      storage: makeStorage(),
      oldGateway: true, // 旧 5 接口冷启 = 6 次调用，直接顶满钳制后的下限 4
      maxCallsPerSession: 4,
      onQuotaGuardTriggered: guard,
    });
    await rig2.ctrl.syncOnBoot();
    expect(rig2.ctrl.sessionCallCount).toBeGreaterThanOrEqual(4);
    rig2.metaSave.patch({ coins: 7 });
    rig2.metaSave.save();
    rig2.ctrl.markMetaDirty();
    const before = rig2.calls.length;
    rig2.ctrl.tick(60_000);
    rig2.ctrl.tick(60_000);
    rig2.ctrl.tick(60_000);
    expect(guard).toHaveBeenCalledTimes(1);
    expect(rig2.ctrl.quotaGuardHit).toBe(true);
    expect(rig2.calls).toHaveLength(before); // 超限后零新增云调用
  });

  it('② batchSave 超时后迟到 reject ⇒ 无 UnhandledPromiseRejection、零残留定时器', async () => {
    vi.useFakeTimers();
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    try {
      const rig = makeRig({
        store: new MemoryGatewayStore(),
        clock: () => 1_000,
        storage: makeStorage(),
        lateRejectBatchSaveMs: 500,
        flushTimeoutMs: 50,
      });
      await rig.ctrl.syncOnBoot();
      rig.metaSave.patch({ coins: 9 });
      rig.metaSave.save();
      rig.ctrl.markMetaDirty();
      const p = rig.ctrl.flushNow();
      await vi.advanceTimersByTimeAsync(60); // 超时 ⇒ resolve null ⇒ false
      expect(await p).toBe(false);
      await vi.advanceTimersByTimeAsync(1_000); // 迟到 reject 抵达（修复前冒泡未处理拒绝）
      await vi.advanceTimersByTimeAsync(10); // 冲刷微任务与事件投递
      expect(onUnhandled).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      expect(rig.ctrl.metaStore.isDirty).toBe(true);
    } finally {
      process.off('unhandledRejection', onUnhandled);
      vi.useRealTimers();
    }
  });

  it('③ batchSave 空 results / 缺槽位 ⇒ flushNow false 并进退避，退避期内 tick 不重打', async () => {
    let nowMs = 1_000_000;
    const clock = () => nowMs;

    // (a) `results: []` 畸形响应 ⇒ false + 指数退避（首次 2s），退避/防抖未满不重打
    const store = new MemoryGatewayStore();
    store.setConfig({ cloudSync: { debounceMs: 5_000, minSyncIntervalMs: 3_000 } });
    const rig = makeRig({
      store,
      clock,
      storage: makeStorage(),
      mutateBatchSaveResults: () => [],
    });
    await rig.ctrl.syncOnBoot();
    rig.metaSave.patch({ coins: 21 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(false);
    expect(rig.calls).toEqual(['boot.sync', 'doc.batchSave']);
    expect(rig.ctrl.metaStore.isDirty).toBe(true);
    rig.ctrl.tick(1_000); // 退避 2000→1000
    rig.ctrl.tick(1_000); // 退避 1000→0
    expect(rig.calls).toHaveLength(2); // 退避期内 0 重打
    nowMs += 10_000; // 满足 minSyncInterval
    rig.ctrl.tick(3_000); // 防抖 5000→2000
    rig.ctrl.tick(2_000); // 防抖 2000→0
    expect(rig.calls).toHaveLength(2); // 防抖未满仍不重打
    rig.ctrl.tick(1_000); // 全部满足 ⇒ 触发重打
    await new Promise((r) => setTimeout(r, 0));
    expect(rig.calls.filter((c) => c === 'doc.batchSave')).toHaveLength(2);

    // (b) 部分失败：results 缺 meta 槽位 ⇒ false，meta 保脏、progress 正常落账
    const store2 = new MemoryGatewayStore();
    store2.setConfig({ cloudSync: { debounceMs: 5_000, minSyncIntervalMs: 3_000 } });
    const rig2 = makeRig({
      store: store2,
      clock,
      storage: makeStorage(),
      mutateBatchSaveResults: (rs) =>
        rs.filter((x) => (x as { collection?: string }).collection !== 'player_meta'),
    });
    await rig2.ctrl.syncOnBoot();
    rig2.progressSave.patch({ runs: 3 });
    rig2.progressSave.save();
    rig2.ctrl.markProgressDirty();
    rig2.metaSave.patch({ coins: 8 });
    rig2.metaSave.save();
    rig2.ctrl.markMetaDirty();
    expect(await rig2.ctrl.flushNow()).toBe(false);
    expect(rig2.calls).toEqual(['boot.sync', 'doc.batchSave']);
    expect(rig2.ctrl.progressStore.isDirty).toBe(false); // progress 槽位 ok:true 已落账
    expect(rig2.ctrl.metaStore.isDirty).toBe(true); // meta 缺结果 ⇒ 保脏待重传
    expect((await store2.loadDoc(USER.uid, 'player_progress', 'beads_save'))?.data).toMatchObject({
      runs: 3,
    });
  });

  it('④ 仅含必选 saveDoc 的 CloudPort：实传 1 次后无变更再标脏 ⇒ 差异跳过经预提交缓冲 0 云调用', async () => {
    const store = new MemoryGatewayStore();
    const rig = makeRig({ store, clock: () => 1_000, storage: makeStorage(), minimalCloud: true });
    await rig.ctrl.syncOnBoot(); // 无 invoke ⇒ 旧接口回退：session + 双 doc.load
    expect(rig.calls).toEqual(['session', 'doc.load', 'doc.load']);

    rig.metaSave.patch({ coins: 60 });
    rig.metaSave.save();
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(true);
    expect(rig.calls.filter((c) => c === 'doc.save')).toHaveLength(1);
    expect((await store.loadDoc(USER.uid, 'player_meta', 'beads_meta'))?.data).toMatchObject({
      coins: 60,
    });

    // 无实质变更再标脏 ⇒ 差异哈希命中：预提交结果被 scoped.saveDoc 消费
    //（修复前会穿透发网并泄漏 _pushResults 脏键）
    rig.ctrl.markMetaDirty();
    expect(await rig.ctrl.flushNow()).toBe(true);
    expect(rig.ctrl.metaStore.isDirty).toBe(false);
    expect(rig.calls).toHaveLength(4); // 0 新增云调用
  });
});
