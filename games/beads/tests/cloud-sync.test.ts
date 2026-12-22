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
import {
  mergeBeadsMeta,
  mergeBeadsSave,
  normalizeRemoteAnnouncements,
  resolveEffectiveAnnouncements,
} from '../src/game/cloud-sync.js';
import { resolveBeadsPlatformConfig } from '../src/config/ad-placements.js';
import { ANNOUNCEMENTS } from '../src/config/announcements.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { MemoryGatewayStore } from '../../../cloud/gateway/src/memory-store.js';
import { handleNodeHttpRpc, type NodeAuthVerifier } from '../../../cloud/gateway/src/adapters/node-http.js';
import type { GatewayExtensions } from '../../../cloud/gateway/src/types.js';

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

function makeGatewayCloud(
  store: MemoryGatewayStore,
  serverClock: () => number,
  extensions?: GatewayExtensions,
): PrivateHttpBackendProvider {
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
        extensions,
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

// ══════════════ [WXG-T-1202] 宿主配置解析（S2）+ 远端公告/开关消费口（S3）

describe('resolveBeadsPlatformConfig (spec §6 S2)', () => {
  const share = { title: '分享标题', imageUrl: 'share-card.jpg' };

  it('maps full valid config: backend trim + 8 rewarded + 1 interstitial whitelist', () => {
    const rewarded: Record<string, string> = {};
    for (const p of Object.values({
      failContinue: 'fail-continue',
      trayExpand: 'tray-expand',
      staminaRefill: 'stamina-refill',
      powerupWindow: 'powerup-window',
      powerupRandom: 'powerup-random',
      powerupTray: 'powerup-tray',
      clearDoubleCoins: 'clear-double-coins',
      materialTrial: 'material-trial',
    })) {
      rewarded[p] = `adunit-${p}`;
    }
    const cfg = resolveBeadsPlatformConfig(
      {
        cloudEnvId: '  env-prod  ',
        cloudGatewayFunction: '   ',
        adUnitIds: rewarded,
        interstitialAdUnitIds: { 'natural-break': ' adunit-i ' },
      },
      share,
    );
    expect(cfg.backend).toEqual({ mode: 'wechat-cloud', envId: 'env-prod', gatewayFunction: 'game-gateway' });
    expect(Object.keys(cfg.adUnitIds ?? {})).toHaveLength(8);
    expect(cfg.adUnitIds?.['tray-expand']).toBe('adunit-tray-expand');
    expect(cfg.interstitialAdUnitIds).toEqual({ 'natural-break': 'adunit-i' });
    expect(cfg.defaultShare).toEqual(share);
  });

  it('explicit gatewayFunction kept; unknown placement keys / empty values / prototype-chain keys ignored', () => {
    const dirty = JSON.parse(
      '{"__proto__":{"polluted":1},"constructor":"c","fail-continue":"adunit-ok","bogus":"adunit-x","tray-expand":"   "}',
    );
    const cfg = resolveBeadsPlatformConfig({
      cloudEnvId: 'e',
      cloudGatewayFunction: 'gw-custom',
      adUnitIds: dirty,
      interstitialAdUnitIds: { 'natural-break': '' },
    });
    expect(cfg.backend?.gatewayFunction).toBe('gw-custom');
    expect(cfg.adUnitIds).toEqual({ 'fail-continue': 'adunit-ok' });
    expect(cfg.interstitialAdUnitIds).toBeUndefined();
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('empty / dirty / missing input degrades to defaultShare-only, zero throw', () => {
    expect(resolveBeadsPlatformConfig(undefined, share)).toEqual({ defaultShare: share });
    expect(resolveBeadsPlatformConfig(null)).toEqual({});
    expect(resolveBeadsPlatformConfig('garbage' as never, share)).toEqual({ defaultShare: share });
    expect(resolveBeadsPlatformConfig({ cloudEnvId: '  ', adUnitIds: { 'fail-continue': '' } })).toEqual({});
    expect(resolveBeadsPlatformConfig({ adUnitIds: ['not-a-map'] as never })).toEqual({});
  });

  it('[WXG-T-1365] buildEnv 白名单透传：release/debug 档判据；脏值忽略', () => {
    expect(resolveBeadsPlatformConfig({ buildEnv: { mode: 'release', debugAllowed: false } }).buildEnv).toEqual({
      mode: 'release',
      debugAllowed: false,
    });
    expect(resolveBeadsPlatformConfig({ buildEnv: { mode: 'dev', debugAllowed: true } }).buildEnv).toEqual({
      mode: 'dev',
      debugAllowed: true,
    });
    expect(resolveBeadsPlatformConfig({ buildEnv: { mode: 'bogus', debugAllowed: 'yes' } as never })).toEqual({});
    expect(resolveBeadsPlatformConfig({ buildEnv: ['release'] as never })).toEqual({});
  });
});

describe('remote announcements / remote config consumption (spec §6 S3)', () => {
  it('normalizeRemoteAnnouncements filters dirty entries, keeps order', () => {
    const raw = [
      { id: 'a', date: '2026-12-01', title: 'A', body: 'ok' },
      { id: '', date: '2026-12-02', title: 'B', body: 'no id' },
      { id: 'c', date: '2026-12-02', title: 'C' },
      { id: 'd', date: '2026-12-03', title: 'D', body: 42 },
      null,
      'string',
      { id: 'e', date: '2026-12-04', title: 'E', body: 'kept' },
    ];
    expect(normalizeRemoteAnnouncements(raw)).toEqual([
      { id: 'a', date: '2026-12-01', title: 'A', body: 'ok' },
      { id: 'e', date: '2026-12-04', title: 'E', body: 'kept' },
    ]);
    expect(normalizeRemoteAnnouncements(undefined)).toEqual([]);
    expect(normalizeRemoteAnnouncements({})).toEqual([]);
    // 保序不排序（远端乱序 ⇒ 原序保留）
    const unordered = normalizeRemoteAnnouncements([
      { id: 'new', date: '2026-12-07', title: 'N', body: 'b' },
      { id: 'old', date: '2026-12-01', title: 'O', body: 'b' },
    ]);
    expect(unordered.map((x) => x.id)).toEqual(['new', 'old']);
  });

  it('resolveEffectiveAnnouncements: remote non-empty wins, empty falls back to local', () => {
    const remote = [{ id: 'r', date: '2026-12-05', title: 'R', body: 'b' }];
    expect(resolveEffectiveAnnouncements(remote)).toBe(remote);
    expect(resolveEffectiveAnnouncements([])).toBe(ANNOUNCEMENTS);
    const local = [{ id: 'l', date: '2026-12-01', title: 'L', body: 'b' }];
    expect(resolveEffectiveAnnouncements([], local)).toBe(local);
  });

  it('shell boot: remote announcements/config override local; fetch failure never blocks save sync', async () => {
    const store = new MemoryGatewayStore();
    store.setAnnouncements([
      { id: 'v2', date: '2026-12-05', title: '远端公告', body: '远端正文' },
      { id: 'bad', date: '', title: '脏', body: '应被过滤' },
    ]);
    store.setConfig({ hintEnabled: true });
    const serverClockMs = 1_060_000;
    const cloud = makeGatewayCloud(store, () => serverClockMs);
    const storage = makeStorage();
    const events = new EventBus<EventMap>();
    const services: GameServices = {
      events,
      input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()),
      storage,
      rng: createRng(7),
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
    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init(services);

    await vi.waitFor(() => {
      expect(shell.announcements).toEqual([
        { id: 'v2', date: '2026-12-05', title: '远端公告', body: '远端正文' },
      ]);
      expect(shell.remoteConfig).toEqual({ hintEnabled: true });
    });
    // 数据消费口已通、UI 不渲染（Out of Scope）⇒ 本地空表被远端覆盖即可
    expect(shell.cloudSync?.remoteAnnouncements).toHaveLength(1);
    shell.dispose();
  });

  it('fetchAnnouncements/fetchRemoteConfig throwing ⇒ silent fallback, save pull + clock offset intact', async () => {
    const store = new MemoryGatewayStore();
    const keys = levelIdentityKeys(LEVELS);
    await store.saveDoc(
      'u-beads-1',
      'player_progress',
      'beads_save',
      { ...defaultBeadsSave(), runs: 5, maxUnlockedKey: keys[1]!, starsByUid: { [keys[0]!]: 3 } },
      undefined,
      10_000,
    );
    const inner = makeGatewayCloud(store, () => 1_060_000);
    const brokenCloud = {
      ...inner,
      isAvailable: () => true,
      ensureSession: inner.ensureSession?.bind(inner),
      getServerTime: inner.getServerTime?.bind(inner),
      loadDoc: inner.loadDoc.bind(inner),
      saveDoc: inner.saveDoc.bind(inner),
      saveDocWithResult: inner.saveDocWithResult?.bind(inner),
      invoke: inner.invoke?.bind(inner),
      fetchAnnouncements: async () => {
        throw new Error('offline');
      },
      fetchRemoteConfig: async () => {
        throw new Error('offline');
      },
    } as unknown as typeof inner;

    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init({
      events: new EventBus<EventMap>(),
      input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()),
      storage: makeStorage(),
      rng: createRng(8),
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
        cloud: brokenCloud,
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

    await vi.waitFor(() => {
      // 存档腿与钟差校准零阻断
      expect(shell.serverClockOffsetMs).toBe(60_000);
      expect(shell.play.starsByLevelRaw[0]).toBe(3);
    });
    expect(shell.announcements).toEqual(ANNOUNCEMENTS); // 静默回退本地表
    expect(shell.remoteConfig).toEqual({});
    shell.dispose();
  });
});

// ══════════════ [WXG-T-1365] 真机清档 debug 腿（方案 A：零网关 + doc.batchSave 写回默认空档）

describe('debug reset save (WXG-T-1365)', () => {
  function makeServices(
    storage: Storage,
    env: ReturnType<typeof resolveBuildEnv> = resolveBuildEnv({ mode: 'dev' }),
    cloud?: PrivateHttpBackendProvider,
  ): GameServices {
    return {
      events: new EventBus<EventMap>(),
      input: new InputManager(),
      audio: new AudioScheduler(new NullAudioBackend()),
      storage,
      rng: createRng(1365),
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
      env,
      ...(cloud
        ? {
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
          }
        : {}),
      rewardedAd: new NoopRewardedAdProvider(),
    };
  }

  it('debugAllowed：云端写回默认空档（CAS）+ 本地存档键清零 + 停同步', async () => {
    const keys = levelIdentityKeys(LEVELS);
    const store = new MemoryGatewayStore();
    await store.saveDoc(
      'u-beads-1',
      'player_progress',
      'beads_save',
      { ...defaultBeadsSave(), runs: 12, starsByUid: { [keys[0]!]: 3 }, maxUnlockedKey: keys[1]! },
      undefined,
      1000,
    );
    await store.saveDoc(
      'u-beads-1',
      'player_meta',
      'beads_meta',
      { ...defaultBeadsMeta(), coins: 777, staminaCur: 1 },
      undefined,
      1000,
    );
    const cloud = makeGatewayCloud(store, () => 1_060_000);
    const storage = makeStorage();
    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init(makeServices(storage, resolveBuildEnv({ mode: 'dev', debugAllowed: true }), cloud));
    await vi.waitFor(() => {
      expect(shell.meta?.coins).toBe(777);
      expect(shell.play.starsByLevelRaw[0]).toBe(3);
    });
    expect(shell.cloudSync?.progressStore.revision).toBeDefined();

    // 本地几类键齐备（存档 / 同步标记 / 崩溃快照 / 备份）
    storage.set('wxgame.beads.save.v1', '{"legacy":1}');
    storage.set('wxgame.beads.save.v1.bak', 'dead');
    storage.set('wxgame.beads.save.v1.__sync', '{"revision":"r"}');
    storage.set('wxgame.beads.meta.v1', '{"legacy":1}');
    storage.set('wxgame.beads.meta.v1.__sync', '{"revision":"r"}');
    storage.set('wxgame.beads.crash.v1', 'crash');

    const handle = (globalThis as { __resetSave?: () => Promise<{ ok: boolean; cloud: boolean; cleared: readonly string[] }> })
      .__resetSave;
    expect(typeof handle).toBe('function');
    const result = await handle!();
    expect(result.ok).toBe(true);
    expect(result.cloud).toBe(true);
    for (const key of result.cleared) expect(storage.get(key)).toBeNull();
    expect(shell.cloudSync).toBeNull();

    const progressDoc = await store.loadDoc<ReturnType<typeof defaultBeadsSave>>(
      'u-beads-1',
      'player_progress',
      'beads_save',
    );
    const metaDoc = await store.loadDoc<ReturnType<typeof defaultBeadsMeta>>(
      'u-beads-1',
      'player_meta',
      'beads_meta',
    );
    expect(progressDoc?.data.runs).toBe(0);
    expect(progressDoc?.data.starsByUid[keys[0]!] ?? 0).toBe(0);
    expect(progressDoc?.data.maxUnlockedKey).toBe(keys[0]);
    expect(metaDoc?.data.coins).toBe(defaultBeadsMeta().coins);
    expect(metaDoc?.data.staminaCur).toBe(defaultBeadsMeta().staminaCur);

    shell.dispose();
    expect((globalThis as { __resetSave?: unknown }).__resetSave).toBeUndefined();
  });

  it('守卫：release（debugAllowed=false）零挂载 __resetSave', () => {
    const storage = makeStorage();
    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init(makeServices(storage, resolveBuildEnv({ mode: 'release', debugAllowed: false })));
    expect((globalThis as { __resetSave?: unknown }).__resetSave).toBeUndefined();
    expect(shell.cloudSync).toBeNull();
    shell.dispose();
  });

  it('方案 B：网关开 doc.erase（env flag 门）⇒ 真·擦除两文档（非写回空档）', async () => {
    const keys = levelIdentityKeys(LEVELS);
    const store = new MemoryGatewayStore();
    await store.saveDoc(
      'u-beads-1',
      'player_progress',
      'beads_save',
      { ...defaultBeadsSave(), runs: 12, starsByUid: { [keys[0]!]: 3 }, maxUnlockedKey: keys[1]! },
      undefined,
      1000,
    );
    await store.saveDoc(
      'u-beads-1',
      'player_meta',
      'beads_meta',
      { ...defaultBeadsMeta(), coins: 777 },
      undefined,
      1000,
    );
    const cloud = makeGatewayCloud(store, () => 1_060_000, { allowDocErase: true, progressGuard: true });
    const storage = makeStorage();
    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init(makeServices(storage, resolveBuildEnv({ mode: 'dev', debugAllowed: true }), cloud));
    await vi.waitFor(() => {
      expect(shell.meta?.coins).toBe(777);
      expect(shell.play.starsByLevelRaw[0]).toBe(3);
    });
    const handle = (globalThis as { __resetSave?: () => Promise<{ ok: boolean; cloud: boolean; cleared: readonly string[] }> })
      .__resetSave;
    const result = await handle!();
    expect(result.ok).toBe(true);
    expect(result.cloud).toBe(true);
    // 真·无云档（loadDoc 返回 null），而非写回默认空档
    expect(await store.loadDoc('u-beads-1', 'player_progress', 'beads_save')).toBeNull();
    expect(await store.loadDoc('u-beads-1', 'player_meta', 'beads_meta')).toBeNull();
    for (const key of result.cleared) expect(storage.get(key)).toBeNull();
    expect(shell.cloudSync).toBeNull();
    shell.dispose();
  });

  it('方案 C 联动：生产守卫开 + erase 关 ⇒ 回退写回被拒，返回 ok:false 且不动本地', async () => {
    const keys = levelIdentityKeys(LEVELS);
    const store = new MemoryGatewayStore();
    await store.saveDoc(
      'u-beads-1',
      'player_progress',
      'beads_save',
      { ...defaultBeadsSave(), runs: 12, starsByUid: { [keys[0]!]: 3 } },
      undefined,
      1000,
    );
    // erase 未开（FORBIDDEN）⇒ 回退 batchSave 空档；progressGuard=true ⇒ 整批 PROGRESS_REGRESSION
    const cloud = makeGatewayCloud(store, () => 1_060_000, { allowDocErase: false, progressGuard: true });
    const storage = makeStorage();
    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init(makeServices(storage, resolveBuildEnv({ mode: 'dev', debugAllowed: true }), cloud));
    await vi.waitFor(() => {
      expect(shell.play.starsByLevelRaw[0]).toBe(3);
    });
    storage.set('wxgame.beads.save.v1.__sync', '{"revision":"r"}');
    const handle = (globalThis as { __resetSave?: () => Promise<{ ok: boolean; cloud: boolean; cleared: readonly string[] }> })
      .__resetSave;
    const result = await handle!();
    expect(result.ok).toBe(false);
    expect(result.cloud).toBe(true);
    expect(storage.get('wxgame.beads.save.v1.__sync')).toBe('{"revision":"r"}');
    expect(await store.loadDoc('u-beads-1', 'player_progress', 'beads_save')).not.toBeNull();
    shell.dispose();
  });

  it('云端写回失败 ⇒ 返回 ok:false 且不动本地存档', async () => {
    const store = new MemoryGatewayStore();
    await store.saveDoc('u-beads-1', 'player_progress', 'beads_save', { ...defaultBeadsSave(), runs: 5 }, undefined, 1000);
    const inner = makeGatewayCloud(store, () => 1_060_000);
    const failingCloud = {
      ...inner,
      isAvailable: () => true,
      ensureSession: inner.ensureSession.bind(inner),
      loadDoc: inner.loadDoc.bind(inner),
      saveDoc: inner.saveDoc.bind(inner),
      saveDocWithResult: inner.saveDocWithResult.bind(inner),
      invoke: async (action: string, payload?: unknown) => {
        if (action === 'doc.batchSave') return { ok: false, code: 'SAVE_FAILED', error: 'boom' };
        return inner.invoke(action, payload as never);
      },
    } as typeof inner;
    const storage = makeStorage();
    const shell = new BeadsShell({ clock: () => 1_000_000, initialScreen: 'menu' });
    shell.init(makeServices(storage, resolveBuildEnv({ mode: 'dev', debugAllowed: true }), failingCloud));
    await vi.waitFor(() => {
      expect(shell.play.starsByLevelRaw.length).toBeGreaterThan(0);
      expect(shell.cloudSync?.progressStore.revision).toBeDefined();
    });
    storage.set('wxgame.beads.save.v1.__sync', '{"revision":"r"}');
    const handle = (globalThis as { __resetSave?: () => Promise<{ ok: boolean; cloud: boolean; cleared: readonly string[] }> })
      .__resetSave;
    const result = await handle!();
    expect(result.ok).toBe(false);
    expect(result.cloud).toBe(true);
    expect(storage.get('wxgame.beads.save.v1.__sync')).toBe('{"revision":"r"}');
    shell.dispose();
  });
});
