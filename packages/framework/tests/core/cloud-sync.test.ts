import { describe, expect, it, vi } from 'vitest';
import { SessionService, SyncedSaveStore } from '../../src/core/cloud/index.js';
import {
  NullCloudPort,
  type CloudDoc,
  type CloudPort,
  type SaveDocOptions,
  type SaveDocResult,
  type UserSession,
} from '../../src/core/ports/cloud.js';
import { SaveManager, type SaveDocument } from '../../src/core/save/save-manager.js';
import { MemoryStorage } from '../../src/core/save/storage.js';

interface TestSave extends SaveDocument {
  stars: number;
  coins: number;
  unlocked: string[];
}

function defaults(): TestSave {
  return { version: 1, stars: 0, coins: 0, unlocked: ['default'] };
}

function mergeTestSave(local: Readonly<TestSave>, remote: Readonly<TestSave>): TestSave {
  const set = new Set<string>(local.unlocked);
  for (let i = 0; i < remote.unlocked.length; i += 1) {
    set.add(remote.unlocked[i]!);
  }
  return {
    version: 1,
    stars: Math.max(local.stars, remote.stars),
    coins: Math.max(local.coins, remote.coins),
    unlocked: Array.from(set),
  };
}

class InMemoryCloudPort implements CloudPort {
  available = true;
  serverNow = 10_000;
  docs = new Map<string, CloudDoc<unknown>>();
  failNextSaves = 0;
  sessionCalls = 0;
  saveCalls = 0;
  revSeq = 0;

  isAvailable(): boolean {
    return this.available;
  }

  async ensureSession(): Promise<UserSession> {
    this.sessionCalls += 1;
    return {
      uid: 'u-100',
      channel: 'wechat',
      serverTimeMs: this.serverNow,
      isGuest: false,
    };
  }

  async getServerTime(): Promise<number | null> {
    return this.available ? this.serverNow : null;
  }

  async loadDoc<T>(collection: string, key: string): Promise<CloudDoc<T> | null> {
    const doc = this.docs.get(`${collection}/${key}`);
    return doc ? (doc as CloudDoc<T>) : null;
  }

  async saveDoc<T>(collection: string, key: string, data: T): Promise<boolean> {
    const res = await this.saveDocWithResult(collection, key, data);
    return res.ok;
  }

  async saveDocWithResult<T>(
    collection: string,
    key: string,
    data: T,
    opts?: SaveDocOptions,
  ): Promise<SaveDocResult<T>> {
    this.saveCalls += 1;
    if (this.failNextSaves > 0) {
      this.failNextSaves -= 1;
      return { ok: false, error: 'network timeout' };
    }
    const id = `${collection}/${key}`;
    const existing = this.docs.get(id);
    if (opts?.expectedRevision !== undefined && existing?.revision !== opts.expectedRevision) {
      return {
        ok: false,
        conflict: true,
        serverDoc: existing as CloudDoc<T>,
        error: 'revision conflict',
      };
    }
    this.revSeq += 1;
    const revision = `r${this.revSeq}`;
    this.docs.set(id, { data, updatedAt: this.serverNow, revision });
    return { ok: true, revision };
  }
}

describe('SessionService', () => {
  it('caches session, deduplicates concurrent requests, and calibrates server clock', async () => {
    const cloud = new InMemoryCloudPort();
    cloud.serverNow = 1_005_000;
    let localNow = 1_000_000;
    const service = new SessionService({
      cloud,
      clock: () => localNow,
    });

    const [s1, s2] = await Promise.all([service.ensureSession(), service.ensureSession()]);
    expect(s1.uid).toBe('u-100');
    expect(s2).toBe(s1);
    expect(cloud.sessionCalls).toBe(1);
    expect(service.isCalibrated).toBe(true);
    expect(service.clockOffsetMs).toBe(5_000);
    expect(service.calibratedNow()).toBe(1_005_000);

    localNow = 1_001_000;
    expect(service.calibratedNow()).toBe(1_006_000);

    cloud.serverNow = 1_010_000;
    await service.refreshServerTime();
    expect(service.clockOffsetMs).toBe(9_000);
    expect(service.calibratedNow()).toBe(1_010_000);
  });

  it('falls back to uncalibrated guest session on NullCloudPort', async () => {
    const service = new SessionService({
      cloud: new NullCloudPort(),
      clock: () => 2500,
      fallbackChannel: 'node',
    });
    const session = await service.ensureSession();
    expect(session.isGuest).toBe(true);
    expect(session.channel).toBe('node');
    expect(service.isCalibrated).toBe(false);
    expect(service.clockOffsetMs).toBe(0);
    expect(await service.refreshServerTime()).toBeNull();
  });
});

describe('SyncedSaveStore', () => {
  it('pulls remote doc on boot, merges cleanly, and marks dirty when merged exceeds remote', async () => {
    const storage = new MemoryStorage();
    const mgr = new SaveManager<TestSave>(storage, {
      key: 'test.save',
      version: 1,
      defaults,
    });
    mgr.load();
    mgr.patch({ stars: 12, unlocked: ['default', 'skin-a'] });
    mgr.save();

    const cloud = new InMemoryCloudPort();
    cloud.docs.set('player/save', {
      data: { version: 1, stars: 8, coins: 40, unlocked: ['default', 'skin-b'] } satisfies TestSave,
      updatedAt: 5000,
      revision: 'r-init',
    });

    const onApplied = vi.fn();
    let nowMs = 10_000;
    const store = new SyncedSaveStore<TestSave>({
      storage,
      saveManager: mgr,
      saveKey: 'test.save',
      cloud,
      collection: 'player',
      docKey: 'save',
      resolver: mergeTestSave,
      onRemoteApplied: onApplied,
      clock: () => nowMs,
      debounceMs: 1_000,
      minSyncIntervalMs: 500,
    });

    const pull = await store.pullAndMerge();
    expect(pull.status).toBe('merged');
    expect(pull.changed).toBe(true);
    expect(mgr.data).toEqual({
      version: 1,
      stars: 12,
      coins: 40,
      unlocked: ['default', 'skin-a', 'skin-b'],
    });
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(store.revision).toBe('r-init');
    expect(store.isDirty).toBe(true);

    // Tick debounced sync past debounceMs
    store.tick(1_000);
    await vi.waitFor(() => expect(store.isDirty).toBe(false));
    expect(cloud.docs.get('player/save')?.data).toEqual(mgr.data);
  });

  it('resolves CAS conflict on flush and retries once automatically', async () => {
    const storage = new MemoryStorage();
    const mgr = new SaveManager<TestSave>(storage, {
      key: 'test.cas',
      version: 1,
      defaults,
    });
    mgr.load();
    mgr.patch({ stars: 5, coins: 10, unlocked: ['default'] });
    mgr.save();

    const cloud = new InMemoryCloudPort();
    // Simulate stale client revision r0 while server is already at r1
    cloud.docs.set('player/save', {
      data: { version: 1, stars: 9, coins: 25, unlocked: ['default', 'skin-z'] } satisfies TestSave,
      updatedAt: 8_000,
      revision: 'r1',
    });

    const store = new SyncedSaveStore<TestSave>({
      storage,
      saveManager: mgr,
      saveKey: 'test.cas',
      cloud,
      collection: 'player',
      docKey: 'save',
      resolver: mergeTestSave,
      clock: () => 20_000,
    });

    // Trigger CAS failure by setting expectedRevision via a prior write, then remote mutating
    store.markDirty();
    await store.flush(); // fails once? no: store._revision is undefined initially -> let's test real conflict:
    // Now store has revision r2. Mutate remote behind store's back:
    cloud.docs.set('player/save', {
      data: { version: 1, stars: 15, coins: 50, unlocked: ['default', 'skin-remote'] } satisfies TestSave,
      updatedAt: 9_000,
      revision: 'r-other-device',
    });

    mgr.patch({ coins: 60, unlocked: ['default', 'skin-local'] });
    mgr.save();
    store.markDirty();

    const ok = await store.flush();
    expect(ok).toBe(true);
    expect(store.isDirty).toBe(false);
    expect(mgr.data.stars).toBe(15);
    expect(mgr.data.unlocked).toEqual(['default', 'skin-local', 'skin-remote']);
    expect(cloud.docs.get('player/save')?.data).toEqual(mgr.data);
  });

  it('keeps dirty flag across failures and respects exponential backoff', async () => {
    const storage = new MemoryStorage();
    const mgr = new SaveManager<TestSave>(storage, {
      key: 'test.backoff',
      version: 1,
      defaults,
    });
    mgr.load();
    const cloud = new InMemoryCloudPort();
    cloud.failNextSaves = 1;

    const errors: string[] = [];
    let nowMs = 1_000;
    const store = new SyncedSaveStore<TestSave>({
      storage,
      saveManager: mgr,
      saveKey: 'test.backoff',
      cloud,
      collection: 'player',
      docKey: 'save',
      resolver: mergeTestSave,
      onSyncError: (err) => errors.push(err),
      clock: () => nowMs,
      debounceMs: 100,
      minSyncIntervalMs: 100,
    });

    store.markDirty();
    expect(await store.flush()).toBe(false);
    expect(store.status).toBe('error');
    expect(store.isDirty).toBe(true);
    expect(store.failureCount).toBe(1);
    expect(errors).toEqual(['network timeout']);

    // Inside 2000ms backoff window -> tick does not retry yet
    const callsAfterFail = cloud.saveCalls;
    nowMs += 500;
    store.tick(500);
    expect(cloud.saveCalls).toBe(callsAfterFail);

    // Past 2000ms backoff window -> tick flushes and succeeds
    nowMs += 2_000;
    store.tick(2_000);
    await vi.waitFor(() => expect(store.isDirty).toBe(false));
    expect(store.status).toBe('idle');
    expect(store.failureCount).toBe(0);
  });

  it('ignores object key insertion-order differences when comparing local vs remote docs', async () => {
    interface KeyedSave extends SaveDocument {
      readonly map: Readonly<Record<string, number>>;
    }
    const storage = new MemoryStorage();
    const mgr = new SaveManager<KeyedSave>(storage, {
      key: 'test.keyorder',
      version: 1,
      defaults: () => ({ version: 1, map: { a: 1, b: 2 } }),
    });
    mgr.load();

    const cloud = new InMemoryCloudPort();
    // Remote has exact same key/values in reversed key insertion order
    cloud.docs.set('player/keyorder', {
      data: { map: { b: 2, a: 1 }, version: 1 },
      updatedAt: 5_000,
      revision: 'r-ko-1',
    });

    const store = new SyncedSaveStore<KeyedSave>({
      storage,
      saveManager: mgr,
      saveKey: 'test.keyorder',
      cloud,
      collection: 'player',
      docKey: 'keyorder',
      resolver: (_local, remote) => ({ version: 1, map: { ...remote.map } }),
    });

    const res = await store.pullAndMerge();
    expect(res.status).toBe('merged');
    expect(res.changed).toBe(false);
    expect(store.isDirty).toBe(false);
  });

  it('serializes flush behind an in-flight pullAndMerge so boot pull is never overwritten', async () => {
    const storage = new MemoryStorage();
    const mgr = new SaveManager<TestSave>(storage, {
      key: 'test.race',
      version: 1,
      defaults,
    });
    mgr.load();
    mgr.patch({ stars: 4, unlocked: ['default'] });
    mgr.save();

    let releasePull!: () => void;
    const pullGate = new Promise<void>((resolve) => {
      releasePull = resolve;
    });

    const baseCloud = new InMemoryCloudPort();
    baseCloud.docs.set('player/race', {
      data: { version: 1, stars: 10, coins: 90, unlocked: ['default', 'skin-r'] } satisfies TestSave,
      updatedAt: 9_000,
      revision: 'r-remote-1',
    });

    const raceCloud: CloudPort = {
      isAvailable: () => true,
      async loadDoc<T>(col: string, key: string) {
        await pullGate;
        return baseCloud.loadDoc<T>(col, key);
      },
      saveDoc: (c, k, d) => baseCloud.saveDoc(c, k, d),
      saveDocWithResult: (c, k, d, o) => baseCloud.saveDocWithResult(c, k, d, o),
    };

    const store = new SyncedSaveStore<TestSave>({
      storage,
      saveManager: mgr,
      saveKey: 'test.race',
      cloud: raceCloud,
      collection: 'player',
      docKey: 'race',
      resolver: mergeTestSave,
    });

    const pullPromise = store.pullAndMerge();
    // Simulate quick user mutation + onPause flush before boot pull finishes
    mgr.patch({ coins: 999 });
    mgr.save();
    store.markDirty();
    const flushPromise = store.flush();

    // Release delayed pull response
    releasePull();
    const [pullRes, flushOk] = await Promise.all([pullPromise, flushPromise]);

    expect(pullRes.status).toBe('merged');
    expect(flushOk).toBe(true);
    expect(baseCloud.docs.get('player/race')?.data).toEqual({
      version: 1,
      stars: 10,
      coins: 999,
      unlocked: ['default', 'skin-r'],
    });
  });
});
