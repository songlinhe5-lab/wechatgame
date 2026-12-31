import { describe, expect, it, vi } from 'vitest';
import {
  DouyinMiniGameDriver,
  MiniGamePlatform,
  WeappPlatform,
  WechatMiniGameDriver,
  detectPlatform,
  subpackageNamesOf,
} from '../../src/platform/index.js';
import type { WxApi } from '../../src/platform/minigame/drivers/wechat.js';
import type { TtApi } from '../../src/platform/minigame/drivers/douyin.js';
import type { WeappOpenDataProvider } from '../../src/platform/minigame/weapp-open-data.js';
import { FRIEND_INTERACTION_SCOPE } from '../../src/platform/minigame/weapp-open-data.js';

function makeMockWx(): WxApi {
  const store = new Map<string, string>();
  return {
    getStorageSync: (k) => store.get(k) ?? '',
    setStorageSync: (k, v) => {
      store.set(k, v);
    },
    removeStorageSync: (k) => {
      store.delete(k);
    },
    getStorageInfoSync: () => ({ keys: Array.from(store.keys()) }),
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 280, right: 375 }),
    getLaunchOptionsSync: () => ({ query: { studio: 'http://localhost:8787', carrier: 'on' } }),
    createCanvas: () => ({ width: 0, height: 0, getContext: () => null }),
    loadSubpackage: () => ({}),
    createRewardedVideoAd: () => ({
      load: () => Promise.resolve(),
      show: () => Promise.resolve(),
      onLoad: () => {},
      offLoad: () => {},
      onError: () => {},
      offError: () => {},
      onClose: () => {},
      offClose: () => {},
      destroy: () => {},
    }),
    reportEvent: vi.fn(),
    request: ({ success }) => success?.({ data: { ok: true }, statusCode: 200 }),
  };
}

function makeMockTt(): TtApi {
  const store = new Map<string, string>();
  return {
    getStorageSync: (k) => store.get(k) ?? '',
    setStorageSync: (k, v) => {
      store.set(k, v);
    },
    removeStorageSync: (k) => {
      store.delete(k);
    },
    getStorageInfoSync: () => ({ keys: Array.from(store.keys()) }),
    getSystemInfoSync: () => ({ windowWidth: 412, windowHeight: 915, pixelRatio: 2.5, safeArea: { top: 36, bottom: 880 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 40, bottom: 72 }),
    getLaunchOptionsSync: () => ({ query: { blitdbg: '1' } }),
    createCanvas: () => ({ width: 0, height: 0, getContext: () => null }),
    createRewardedVideoAd: () => ({
      load: () => Promise.resolve(),
      show: () => Promise.resolve(),
      onLoad: () => {},
      offLoad: () => {},
      onError: () => {},
      offError: () => {},
      onClose: () => {},
      offClose: () => {},
      destroy: () => {},
    }),
    reportAnalytics: vi.fn(),
    checkScene: ({ success }) => success?.({ isExist: true }),
    navigateToScene: ({ success }) => success?.(),
    setImRankData: ({ success }) => success?.(),
    request: ({ success }) => success?.({ data: { channel: 'douyin' }, statusCode: 200 }),
  };
}

describe('MiniGame drivers & MiniGamePlatform', () => {
  it('detects WeChat and Douyin channels and honors channelOverride', () => {
    const g = globalThis as unknown as { tt?: TtApi; wx?: WxApi };
    const prevTt = g.tt;
    const prevWx = g.wx;
    try {
      g.tt = makeMockTt();
      const ttPlatform = detectPlatform({ buildEnv: { mode: 'release', debugAllowed: false } });
      expect(ttPlatform.info.channel).toBe('douyin');
      expect(ttPlatform.info.isMiniGame).toBe(true);
      expect(ttPlatform.buildEnv?.debugAllowed).toBe(false);

      const overrideWeb = detectPlatform({ channelOverride: 'web' });
      expect(overrideWeb.info.channel).toBe('web');

      const overrideNode = detectPlatform({ channelOverride: 'node' });
      expect(overrideNode.info.channel).toBe('node');
    } finally {
      g.tt = prevTt;
      g.wx = prevWx;
    }
  });

  it('delegates Douyin capabilities: launch query, httpGet, analytics, sidebar & rank', async () => {
    const tt = makeMockTt();
    const driver = new DouyinMiniGameDriver(tt);
    const platform = new MiniGamePlatform(driver, {
      adUnitIds: { 'fail-continue': 'tt-ad-1' },
      buildEnv: { mode: 'dev', debugAllowed: true },
    });

    expect(platform.info.channel).toBe('douyin');
    expect(platform.info.capabilities?.has('sidebar-revisit')).toBe(true);
    expect(platform.info.capabilities?.has('direct-rank')).toBe(true);
    expect(platform.info.capabilities?.has('open-data-rank')).toBe(false);
    expect(platform.getLaunchQuery()).toEqual({ blitdbg: '1' });
    await expect(platform.httpGet('https://example.com/a')).resolves.toEqual({ channel: 'douyin' });

    const analytics = platform.createAnalyticsPort();
    analytics.track('level:cleared', { stars: 3 });
    expect(tt.reportAnalytics).toHaveBeenCalledWith('level:cleared', { stars: 3 });

    const social = platform.createSocialPort();
    expect(await social.checkSidebarAvailable?.()).toBe(true);
    expect(await social.navigateToSidebar?.()).toBe(true);
    expect(await social.submitRankScore?.('main', 'score', 999)).toBe(true);

    const ads = platform.createAdService();
    expect(ads.isPlacementEnabled('fail-continue')).toBe(true);
    ads.destroy();
  });

  it('wires WeChat open-data provider, sharedCanvas and total-score upload', async () => {
    const sent: unknown[] = [];
    const sharedCanvas = { width: 509, height: 576 };
    const kv: Array<{ key: string; value: string }> = [];
    const wx = makeMockWx();
    wx.getOpenDataContext = () => ({
      postMessage: (message) => sent.push(message),
      canvas: sharedCanvas,
    });
    wx.setUserCloudStorage = ({ KVDataList, success }) => {
      kv.push(...KVDataList);
      success?.();
    };

    const platform = new MiniGamePlatform(new WechatMiniGameDriver(wx));
    expect(platform.info.capabilities?.has('open-data-rank')).toBe(true);

    const social = platform.createSocialPort();
    const provider = social.openData as WeappOpenDataProvider;
    expect(provider.sharedCanvas).toBe(sharedCanvas);

    provider.send({
      type: 'init',
      version: 1,
      theme: {
        bg: '#000000',
        rowBg: '#111111',
        rowBgSelf: '#222222',
        text: '#ffffff',
        accent: '#ffff00',
        avatarSize: 56,
        rowH: 88,
        fontPx: 26,
      },
      board: 'settle-total',
    });
    expect(sent).toHaveLength(1);

    // Official API is one-way: no subdomain → host callbacks.
    const events: unknown[] = [];
    provider.onMessage((event) => events.push(event));
    expect(events).toHaveLength(0);

    await expect(social.submitRankScore!('settle-total', '', 4200)).resolves.toBe(true);
    expect(kv).toEqual([{ key: 'beads_settle_total', value: '4200' }]);

    // Per-level upload is deferred (128-key limit); only the total board writes.
    await expect(social.submitRankScore!('settle', 'L00174', 3900)).resolves.toBe(false);
    expect(kv).toHaveLength(1);

    // Friend-interaction authorization surface (S-5b).
    const authSetting = { [FRIEND_INTERACTION_SCOPE]: true };
    wx.getSetting = ({ success }) => success?.({ authSetting });
    wx.authorize = vi.fn(({ scope, success }) => {
      expect(scope).toBe(FRIEND_INTERACTION_SCOPE);
      success?.();
    });
    wx.openSetting = ({ success }) => success?.({ authSetting });
    await expect(provider.hasAuth!()).resolves.toBe(true);
    await expect(provider.requestAuth!()).resolves.toBe(true);
    await expect(provider.openSettings!()).resolves.toBe(true);

    provider.destroy();
    provider.send({ type: 'rank:refresh', board: 'settle-total' });
    expect(sent).toHaveLength(1);
  });

  it('delegates WeChat driver analytics, request, and lifecycle ports', async () => {
    const wx = makeMockWx();
    const driver = new WechatMiniGameDriver(wx);
    const platform = new MiniGamePlatform(driver, {
      adUnitIds: { 'tray-expand': 'wx-ad-2' },
    });

    expect(platform.info.channel).toBe('wechat');
    expect(platform.info.capabilities?.has('rewarded-ad')).toBe(true);
    expect(platform.info.capabilities?.has('subpackage')).toBe(true);
    expect(platform.getLaunchQuery()).toEqual({ studio: 'http://localhost:8787', carrier: 'on' });
    await expect(platform.httpGet('https://example.com/b')).resolves.toEqual({ ok: true });

    const analytics = platform.createAnalyticsPort();
    analytics.track('powerup:used', { type: 'windowRestore' });
    expect(wx.reportEvent).toHaveBeenCalledWith('powerup:used', { type: 'windowRestore' });

    const lifecycle = platform.createLifecyclePort();
    expect(lifecycle.getLaunchQuery()).toEqual({ studio: 'http://localhost:8787', carrier: 'on' });
  });

  it('wires WeappPlatform rewarded-ad lifecycle and subpackageNamesOf deduplication', async () => {
    let closeCb: ((res: { isEnded: boolean }) => void) | undefined;
    let createOpts: { adUnitId?: string } | undefined;
    const wx = makeMockWx();
    wx.createRewardedVideoAd = (opts) => {
      createOpts = opts;
      return {
        load: () => Promise.resolve(),
        show: () => Promise.resolve(),
        onLoad: () => {},
        offLoad: () => {},
        onError: () => {},
        offError: () => {},
        onClose: (cb) => {
          closeCb = cb;
        },
        offClose: () => {},
        destroy: vi.fn(),
      };
    };

    const weapp = new WeappPlatform(wx, { adUnitId: 'adunit-xyz' });
    const ad = weapp.createRewardedAdProvider();
    expect(createOpts).toEqual({ adUnitId: 'adunit-xyz' });
    expect(ad.isReady()).toBe(false);

    const onError = vi.fn();
    const onRewarded = vi.fn();
    const onClose = vi.fn();
    ad.onError(onError);
    ad.onRewarded(onRewarded);
    ad.onClose(onClose);

    // Calling show() before load completes emits error and does not reward
    ad.show();
    expect(onError).toHaveBeenCalledTimes(1);

    ad.load('fail-continue');
    await Promise.resolve();
    expect(ad.isReady()).toBe(true);

    ad.show();
    closeCb?.({ isEnded: true });
    expect(onRewarded).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith({ reason: 'completed' });
    expect(ad.isReady()).toBe(false);

    ad.destroy();

    expect(
      subpackageNamesOf({
        bgm: { durationMs: 1000, assetFile: 'subpackages/audio/bgm.mp3' },
        sfx: { durationMs: 200, assetFile: 'subpackages/audio/sfx.mp3' },
        vo: { durationMs: 300, assetFile: 'subpackages/voice/hi.mp3' },
      }),
    ).toEqual(['audio', 'voice']);
  });

  it('forwards WeChat InnerAudioContext volume/loop updates after play and defers ctx.src until play', () => {
    const srcWrites: string[] = [];
    let rawSrc = '';
    const ctx = {
      get src() { return rawSrc; },
      set src(v: string) {
        rawSrc = v;
        srcWrites.push(v);
      },
      loop: false,
      volume: 1,
      play: vi.fn(),
      pause: vi.fn(),
      stop: vi.fn(),
      destroy: vi.fn(),
      onError: vi.fn(),
    };
    const wx = makeMockWx();
    wx.createInnerAudioContext = () => ctx;
    const driver = new WechatMiniGameDriver(wx);
    const handle = driver.createInnerAudioContext();
    expect(handle).not.toBeNull();
    handle!.src = 'subpackages/audio/bgm_menu.mp3';
    expect(srcWrites).toEqual([]); // deferred until play() so onError is registered first
    handle!.play();
    expect(srcWrites).toEqual(['subpackages/audio/bgm_menu.mp3']);
    handle!.volume = 0.21;
    handle!.loop = true;
    expect(ctx.volume).toBeCloseTo(0.21, 6);
    expect(ctx.loop).toBe(true);
  });

  it('waits for wx.loadSubpackage(audio) before opening InnerAudioContext and upgrades once ready', async () => {
    let resolveLoad!: (res?: unknown) => void;
    const innerCreated: Array<{ src: string; play: ReturnType<typeof vi.fn> }> = [];
    const wx = makeMockWx();
    wx.createWebAudioContext = () => ({
      currentTime: 0,
      sampleRate: 44100,
      state: 'running',
      destination: { connect: () => {} },
      createGain: () => ({ gain: { value: 1 }, connect: () => {}, disconnect: () => {} }),
      createBuffer: (_c: number, len: number, sr: number) => ({
        length: len,
        sampleRate: sr,
        getChannelData: () => new Float32Array(len),
      }),
      createBufferSource: () => ({
        buffer: null,
        loop: false,
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => {},
      }),
      resume: () => {},
    });
    wx.createInnerAudioContext = () => {
      const ctx = {
        src: '',
        loop: false,
        volume: 1,
        play: vi.fn(),
        pause: vi.fn(),
        stop: vi.fn(),
        destroy: vi.fn(),
        onError: vi.fn(),
      };
      innerCreated.push(ctx);
      return ctx;
    };
    wx.loadSubpackage = ({ success }) => {
      resolveLoad = () => success?.({});
    };

    const platform = new MiniGamePlatform(new WechatMiniGameDriver(wx));
    const backend = platform.createAudioBackend({
      voices: {
        bgm_main: {
          durationMs: 4000,
          loopMs: 4000,
          bus: 'music',
          gain: 0.3,
          assetFile: 'subpackages/audio/bgm_menu.mp3',
          notes: [{ freq: 220, durMs: 1000 }],
        },
      },
    });
    (backend as unknown as { unlock(): void }).unlock();
    backend.play('bgm_main', { volume: 1, loop: true });
    expect(innerCreated).toHaveLength(0);

    resolveLoad();
    await Promise.resolve();
    await Promise.resolve();
    expect(innerCreated).toHaveLength(1);
    expect(innerCreated[0]!.src).toBe('subpackages/audio/bgm_menu.mp3');
    expect(innerCreated[0]!.play).toHaveBeenCalledTimes(1);
  });
});
