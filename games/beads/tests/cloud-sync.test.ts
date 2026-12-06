import { describe, expect, it, vi } from 'vitest';
import {
  EventBus,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  ProviderBackedAdService,
  Viewport,
  AudioScheduler,
  createRng,
  resolveBuildEnv,
  type EventMap,
  type GameServices,
  type Storage,
} from '@wxgame/framework';
import { PrivateHttpBackendProvider } from '../../../packages/framework/src/platform/cloud/index.js';
import { NoopRewardedAdProvider } from '../../../packages/framework/src/platform/rewarded-ad.js';
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import { DEFAULT_SKIN_ID } from '../src/config/skins/registry.js';
import { DEFAULT_BEAD_STYLE_ID } from '../src/config/bead-styles/registry.js';
import { BeadsShell } from '../src/game/beads-shell.js';
import { mergeBeadsMeta, mergeBeadsSave } from '../src/game/cloud-sync.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { MemoryGatewayStore } from '../../../cloud/gateway/src/memory-store.js';
import { handleNodeHttpRpc, type NodeAuthVerifier } from '../../../cloud/gateway/src/adapters/node-http.js';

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

function makeGatewayCloud(store: MemoryGatewayStore, serverClock: () => number): PrivateHttpBackendProvider {
  const auth: NodeAuthVerifier = {
    async exchangeLogin(channel, _code) {
      return {
        uid: 'u-beads-1',
        channel,
        isGuest: false,
        token: 'tok-1',
      };
    },
    async verifyBearerToken(token) {
      return token === 'tok-1'
        ? { uid: 'u-beads-1', channel: 'node', isGuest: false, token }
        : null;
    },
  };

  return new PrivateHttpBackendProvider({
    endpoint: 'https://gateway.local',
    channel: 'node',
    clock: serverClock,
    httpPost: async (url, body, headers) => {
      const path = new URL(url).pathname;
      return handleNodeHttpRpc(
        {
          path,
          headers: headers ?? {},
          body,
        },
        store,
        auth,
        serverClock,
      );
    },
  });
}

describe('games/beads Cloud Sync & Gateway Integration', () => {
  it('mergeBeadsSave resolves progression monotonically and prefers fresher settings', () => {
    const keys = levelIdentityKeys(LEVELS);
    const local = {
      ...defaultBeadsSave(),
      runs: 4,
      onboarded: true,
      maxUnlockedKey: keys[1]!,
      lastPlayedKey: keys[1]!,
      sprintBestScore: 120,
      sprintBestStage: 2,
      starsByUid: { [keys[0]!]: 2, [keys[1]!]: 1 },
      settleBestByUid: { [keys[0]!]: 1500 },
    };
    const remote = {
      ...defaultBeadsSave(),
      runs: 7,
      onboarded: false,
      maxUnlockedKey: keys[2]!,
      lastPlayedKey: keys[2]!,
      sprintBestScore: 95,
      sprintBestStage: 3,
      starsByUid: { [keys[0]!]: 3, [keys[2]!]: 2 },
      settleBestByUid: { [keys[0]!]: 1200, [keys[2]!]: 2400 },
      settings: { ...defaultBeadsSave().settings, bgmMuted: true },
    };

    const merged = mergeBeadsSave(local, remote, keys, {
      localUpdatedAt: 1000,
      remoteUpdatedAt: 2000,
    });

    expect(merged.runs).toBe(7);
    expect(merged.onboarded).toBe(true);
    expect(merged.maxUnlockedKey).toBe(keys[2]);
    expect(merged.lastPlayedKey).toBe(keys[2]);
    expect(merged.sprintBestScore).toBe(120);
    expect(merged.sprintBestStage).toBe(3);
    expect(merged.starsByUid[keys[0]!]).toBe(3);
    expect(merged.starsByUid[keys[1]!]).toBe(1);
    expect(merged.starsByUid[keys[2]!]).toBe(2);
    expect(merged.settleBestByUid[keys[0]!]).toBe(1500);
    expect(merged.settleBestByUid[keys[2]!]).toBe(2400);
    expect(merged.settings.bgmMuted).toBe(true);
  });

  it('WXG-T-1186 merges first-clear records deterministically and idempotently', () => {
    const keys = levelIdentityKeys(LEVELS);
    const base = defaultBeadsSave();
    const local = {
      ...base,
      firstClearByUid: {
        [keys[0]!]: { elapsedMs: 84320, stars: 2, clearedAtMs: 200 },
        [keys[1]!]: { elapsedMs: 50000, stars: 3, clearedAtMs: 0 },
        [keys[2]!]: { elapsedMs: 50000, stars: 2, clearedAtMs: 300 },
      },
    };
    const remote = {
      ...base,
      firstClearByUid: {
        [keys[0]!]: { elapsedMs: 45000, stars: 3, clearedAtMs: 100 },
        [keys[1]!]: { elapsedMs: 60000, stars: 1, clearedAtMs: 400 },
        [keys[2]!]: { elapsedMs: 50000, stars: 3, clearedAtMs: 300 },
        [keys[3]!]: { elapsedMs: 70000, stars: 1, clearedAtMs: 500 },
      },
    };
    const ab = mergeBeadsSave(local, remote, keys);
    const ba = mergeBeadsSave(remote, local, keys);
    expect(ab.firstClearByUid).toEqual(ba.firstClearByUid);
    expect(ab.firstClearByUid[keys[0]!]).toEqual(remote.firstClearByUid[keys[0]!]);
    expect(ab.firstClearByUid[keys[1]!]).toEqual(remote.firstClearByUid[keys[1]!]);
    expect(ab.firstClearByUid[keys[2]!]).toEqual(remote.firstClearByUid[keys[2]!]);
    expect(ab.firstClearByUid[keys[3]!]).toEqual(remote.firstClearByUid[keys[3]!]);
    expect(mergeBeadsSave(ab, remote, keys).firstClearByUid).toEqual(ab.firstClearByUid);
  });

  it('mergeBeadsMeta unions skins/styles, ORs free powerups, and takes max on same-day counters', () => {
    const local = {
      ...defaultBeadsMeta(),
      coins: 50,
      staminaCur: 6,
      signinClaims: 2,
      signinLastDate: '2026-11-29',
      heartAdToday: 1,
      heartAdDate: '2026-11-30',
      ownedSkinIds: [DEFAULT_SKIN_ID, 'skin-a'],
      ownedBeadStyleIds: [DEFAULT_BEAD_STYLE_ID],
      powerupFreeUsedWindow: true,
    };
    const remote = {
      ...defaultBeadsMeta(),
      coins: 120,
      staminaCur: 8,
      signinClaims: 3,
      signinLastDate: '2026-11-30',
      heartAdToday: 3,
      heartAdDate: '2026-11-30',
      ownedSkinIds: [DEFAULT_SKIN_ID, 'skin-b'],
      ownedBeadStyleIds: [DEFAULT_BEAD_STYLE_ID, 'style-gem'],
      powerupFreeUsedTray: true,
    };

    const merged = mergeBeadsMeta(local, remote, {
      localUpdatedAt: 1000,
      remoteUpdatedAt: 3000,
    });

    expect(merged.coins).toBe(120);
    expect(merged.staminaCur).toBe(8);
    expect(merged.signinClaims).toBe(3);
    expect(merged.signinLastDate).toBe('2026-11-30');
    expect(merged.heartAdToday).toBe(3);
    expect(merged.ownedSkinIds).toEqual([DEFAULT_SKIN_ID, 'skin-a', 'skin-b']);
    expect(merged.ownedBeadStyleIds).toEqual([DEFAULT_BEAD_STYLE_ID, 'style-gem']);
    expect(merged.powerupFreeUsedWindow).toBe(true);
    expect(merged.powerupFreeUsedTray).toBe(true);
  });

  it('mergeBeadsMeta merges daily fields: same-day max, cross-day latest date wins', () => {
    // 同日双端：streak / bestScore 取 max，日期不变。
    const sameDay = mergeBeadsMeta(
      {
        ...defaultBeadsMeta(),
        dailyClearedDate: '2026-12-6',
        dailyStreak: 3,
        dailyBestScore: 1200,
      },
      {
        ...defaultBeadsMeta(),
        dailyClearedDate: '2026-12-6',
        dailyStreak: 4,
        dailyBestScore: 900,
      },
      { localUpdatedAt: 1000, remoteUpdatedAt: 3000 },
    );
    expect(sameDay.dailyClearedDate).toBe('2026-12-6');
    expect(sameDay.dailyStreak).toBe(4);
    expect(sameDay.dailyBestScore).toBe(1200);

    // 跨日：新日期侧整组胜出（旧日期值不混入）。
    const crossDay = mergeBeadsMeta(
      {
        ...defaultBeadsMeta(),
        dailyClearedDate: '2026-12-6',
        dailyStreak: 7,
        dailyBestScore: 4200,
      },
      {
        ...defaultBeadsMeta(),
        dailyClearedDate: '2026-12-7',
        dailyStreak: 1,
        dailyBestScore: 300,
      },
      { localUpdatedAt: 5000, remoteUpdatedAt: 1000 },
    );
    expect(crossDay.dailyClearedDate).toBe('2026-12-7');
    expect(crossDay.dailyStreak).toBe(1);
    expect(crossDay.dailyBestScore).toBe(300);

    // 一侧从未参与（''）：非空日期侧胜出，空侧不清零新数据。
    const oneSided = mergeBeadsMeta(
      { ...defaultBeadsMeta(), dailyClearedDate: '2026-12-7', dailyStreak: 2, dailyBestScore: 500 },
      defaultBeadsMeta(),
      { localUpdatedAt: 0, remoteUpdatedAt: 0 },
    );
    expect(oneSided.dailyClearedDate).toBe('2026-12-7');
    expect(oneSided.dailyStreak).toBe(2);
    expect(oneSided.dailyBestScore).toBe(500);
  });

  it('BeadsShell pulls remote save/meta on boot, calibrates server clock, and flushes local writes to gateway', async () => {
    const store = new MemoryGatewayStore();
    const keys = levelIdentityKeys(LEVELS);
    await store.saveDoc(
      'u-beads-1',
      'player_progress',
      'beads_save',
      {
        ...defaultBeadsSave(),
        runs: 3,
        maxUnlockedKey: keys[2]!,
        lastPlayedKey: keys[2]!,
        starsByUid: { [keys[0]!]: 3, [keys[1]!]: 2 },
      },
      undefined,
      10_000,
    );
    await store.saveDoc(
      'u-beads-1',
      'player_meta',
      'beads_meta',
      {
        ...defaultBeadsMeta(),
        coins: 240,
        ownedSkinIds: [DEFAULT_SKIN_ID, 'remote-skin'],
        powerupFreeUsedRandom: true,
      },
      undefined,
      10_000,
    );

    const localClockMs = 1_000_000;
    const serverClockMs = 1_060_000; // +60s server offset
    const cloud = makeGatewayCloud(store, () => serverClockMs);
    const storage = makeStorage();

    const events = new EventBus<EventMap>();
    const services: GameServices = {
      events,
      input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()),
      storage,
      rng: createRng(42),
      viewport: new Viewport(750, 1334),
      assets: new NullAssetProvider(),
      platform: {
        name: 'node',
        isMiniGame: false,
        channel: 'node',
        safeAreaTop: 0,
        safeAreaBottom: 0,
        capsuleBottomDp: null,
        capsuleRectDp: null,
      },
      env: resolveBuildEnv({ mode: 'dev' }),
      capabilities: {
        ads: new ProviderBackedAdService(new NoopRewardedAdProvider(), false),
        analytics: { track: () => {}, reportError: () => {} },
        cloud,
        social: { share: () => {}, setPassiveShare: () => {} },
        lifecycle: {
          onUpdateReady: () => () => {},
          applyUpdate: () => {},
          onMemoryWarning: () => () => {},
          setPreferredFps: () => {},
          getLaunchQuery: () => ({}),
          onError: () => () => {},
        },
      },
      rewardedAd: new NoopRewardedAdProvider(),
    };

    const shell = new BeadsShell({
      clock: () => localClockMs,
      initialScreen: 'menu',
    });
    shell.init(services);

    await vi.waitFor(() => {
      expect(shell.serverClockOffsetMs).toBe(60_000);
      expect(shell.meta?.coins).toBe(240);
    });

    expect(shell.play.starsByLevelRaw[0]).toBe(3);
    expect(shell.meta?.ownsSkin('remote-skin')).toBe(true);
    expect(shell.play.powerups.freeDepleted.randomRestore).toBe(true);

    // Mutate coins locally -> marks dirty -> onPause flushes to gateway store
    shell.meta?.addCoins(35);
    expect(shell.cloudSync?.metaStore.isDirty).toBe(true);
    shell.onPause();

    await vi.waitFor(async () => {
      const synced = await store.loadDoc<ReturnType<typeof defaultBeadsMeta>>(
        'u-beads-1',
        'player_meta',
        'beads_meta',
      );
      expect(synced?.data.coins).toBe(275);
    });

    // Verify gateway ledger idempotency works end-to-end via CloudPort.invoke
    store.seedAccount('u-beads-1', 275, 8);
    const first = await cloud.invoke<{ idempotencyKey: string; deltaCoins: number }, { coins: number; duplicate?: boolean }>(
      'ledger.commit',
      { idempotencyKey: 'clear-L1-1', deltaCoins: 20 },
    );
    const retry = await cloud.invoke<{ idempotencyKey: string; deltaCoins: number }, { coins: number; duplicate?: boolean }>(
      'ledger.commit',
      { idempotencyKey: 'clear-L1-1', deltaCoins: 20 },
    );
    expect(first.ok).toBe(true);
    expect(first.data?.coins).toBe(295);
    expect(retry.ok).toBe(true);
    expect(retry.data?.coins).toBe(295);
    expect(retry.data?.duplicate).toBe(true);

    shell.dispose();
  });

  it('rejects blind overwrite of existing docs in MemoryGatewayStore and ignores late sync after dispose', async () => {
    const store = new MemoryGatewayStore();
    const firstSave = await store.saveDoc('u-cas', 'player_meta', 'beads_meta', { coins: 50 }, undefined, 1000);
    expect(firstSave.ok).toBe(true);

    // Omitting expectedRevision on an existing document must conflict, not blindly overwrite
    const blindOverwrite = await store.saveDoc('u-cas', 'player_meta', 'beads_meta', { coins: 1 }, undefined, 2000);
    expect(blindOverwrite.ok).toBe(false);
    expect(blindOverwrite.conflict).toBe(true);
    expect(blindOverwrite.serverDoc?.data).toEqual({ coins: 50 });

    // Dispose before async sync completes suppresses remote hydration callbacks
    let releaseBoot!: () => void;
    const bootGate = new Promise<void>((resolve) => {
      releaseBoot = resolve;
    });
    const innerCloud = makeGatewayCloud(store, () => 200_000);
    const delayedCloud: typeof innerCloud = {
      ...innerCloud,
      isAvailable: () => true,
      ensureSession: async () => {
        await bootGate;
        return innerCloud.ensureSession();
      },
      loadDoc: innerCloud.loadDoc.bind(innerCloud),
      saveDoc: innerCloud.saveDoc.bind(innerCloud),
      saveDocWithResult: innerCloud.saveDocWithResult.bind(innerCloud),
      invoke: innerCloud.invoke.bind(innerCloud),
    } as typeof innerCloud;

    const storage = makeStorage();
    const shell = new BeadsShell({ clock: () => 10_000, initialScreen: 'menu' });
    shell.init({
      events: new EventBus<EventMap>(),
      input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()),
      storage,
      rng: createRng(1),
      viewport: new Viewport(750, 1334),
      assets: new NullAssetProvider(),
      platform: {
        name: 'node',
        isMiniGame: false,
        channel: 'node',
        safeAreaTop: 0,
        safeAreaBottom: 0,
        capsuleBottomDp: null,
        capsuleRectDp: null,
      },
      env: resolveBuildEnv({ mode: 'dev' }),
      capabilities: {
        ads: new ProviderBackedAdService(new NoopRewardedAdProvider(), false),
        analytics: { track: () => {}, reportError: () => {} },
        cloud: delayedCloud,
        social: { share: () => {}, setPassiveShare: () => {} },
        lifecycle: {
          onUpdateReady: () => () => {},
          applyUpdate: () => {},
          onMemoryWarning: () => () => {},
          setPreferredFps: () => {},
          getLaunchQuery: () => ({}),
          onError: () => () => {},
        },
      },
      rewardedAd: new NoopRewardedAdProvider(),
    });

    shell.dispose();
    releaseBoot();
    await new Promise((r) => setTimeout(r, 10));
    expect(shell.serverClockOffsetMs).toBe(0);
  });
});
