import { describe, expect, it, vi } from 'vitest';
import {
  AudioScheduler,
  EventBus,
  FeatureRegistry,
  InputManager,
  NullAssetProvider,
  NullAudioBackend,
  NullCloudPort,
  ProviderBackedAdService,
  RenderModelBuilder,
  Viewport,
  createRng,
  resolveBuildEnv,
  type EventMap,
  type GameServices,
  type HostLifecyclePort,
  type PerformanceSnapshot,
  type Storage,
} from '@wxgame/framework';
import { NoopRewardedAdProvider } from '../../../packages/framework/src/platform/rewarded-ad.js';
import { BEAD_SIZE_DEFAULT, DESIGN_H, WALL_ROWS, liveDesignHeight, setLiveDesignHeight } from '../src/config/tuning.js';
import { createBeadsFeatures, type BeadsFeatureContext } from '../src/features/index.js';
import { createBeadsGame } from '../src/game/beads-game.js';
import { hitTestMeta, levelDetailPlate, metaLayout, overlayPlate, settingsScrollLimit, settingsViewport } from '../src/view/meta-layout.js';
import { DEFAULT_PALETTE } from '../src/view/palette.js';
import { drawSettingsContent, settingsContentButtons, type SettingsContentData } from '../src/view/settings-content.js';

function makeStorage(): Storage {
  const storageMap = new Map<string, string>();
  return {
    get: (k: string) => storageMap.get(k) ?? null,
    set: (k: string, v: string) => { storageMap.set(k, v); },
    remove: (k: string) => { storageMap.delete(k); },
    clear: () => { storageMap.clear(); },
    keys: () => Array.from(storageMap.keys()),
  };
}

function makeServices(overrides: Partial<GameServices> = {}): GameServices {
  const rewardedAd = overrides.rewardedAd ?? new NoopRewardedAdProvider();
  const events = new EventBus<EventMap>();
  const lifecycle: HostLifecyclePort = {
    onUpdateReady: () => () => {},
    applyUpdate: () => {},
    onMemoryWarning: () => () => {},
    setPreferredFps: () => {},
    getLaunchQuery: () => ({}),
    onError: () => () => {},
  };

  return {
    viewport: new Viewport(750, DESIGN_H),
    input: new InputManager(),
    audio: new AudioScheduler(new NullAudioBackend()),
    events,
    assets: new NullAssetProvider(),
    storage: makeStorage(),
    rng: createRng(1),
    clock: () => 0,
    env: resolveBuildEnv({ mode: 'release', debugAllowed: false }),
    platform: {
      name: 'node',
      isMiniGame: false,
      channel: 'node',
      rewardedAdConfigured: false,
      safeAreaTop: 0,
      safeAreaBottom: 0,
      capsuleBottomDp: null,
      capsuleRectDp: null,
    },
    rewardedAd,
    capabilities: {
      ads: new ProviderBackedAdService(rewardedAd),
      analytics: { track: vi.fn(), reportError: vi.fn() },
      cloud: new NullCloudPort(),
      social: { share: () => {}, setPassiveShare: () => {}, submitRankScore: async () => false },
      lifecycle,
    },
    haptic: () => {},
    share: () => {},
    ...overrides,
  };
}

describe('Phase 1 architecture & features', () => {
  it('wires AnalyticsFeature, OtaMemoryFeature, and PerfSampleFeature via FeatureRegistry', () => {
    const callbacks: { update?: () => void; memory?: () => void } = {};
    const track = vi.fn();
    const shrinkBakeCache = vi.fn();
    let perfCalls = 0;
    const samplePerf: PerformanceSnapshot = {
      fps: 60,
      heapBytesUsed: 1024,
      heapBytesTotal: 2048,
      clampedFrames: 0,
      ticks: 601,
      loopTimeSeconds: 10,
      targetFps: 60,
      frameBudgetMiss: false,
    };

    const services = makeServices({
      capabilities: {
        ads: new ProviderBackedAdService(new NoopRewardedAdProvider()),
        analytics: { track, reportError: vi.fn() },
        cloud: new NullCloudPort(),
        social: { share: () => {}, setPassiveShare: () => {}, submitRankScore: async () => false },
        lifecycle: {
          onUpdateReady: (cb) => { callbacks.update = cb; return () => { delete callbacks.update; }; },
          applyUpdate: () => {},
          onMemoryWarning: (cb) => { callbacks.memory = cb; return () => { delete callbacks.memory; }; },
          setPreferredFps: () => {},
          getLaunchQuery: () => ({}),
          onError: () => () => {},
        },
      },
      getPerformance: () => {
        perfCalls += 1;
        return samplePerf;
      },
    });

    const onUpdateReadyEvt = vi.fn();
    const onMemWarnEvt = vi.fn();
    const onPerfEvt = vi.fn();
    services.events.on('system:update-ready', onUpdateReadyEvt);
    services.events.on('system:memory-warning', onMemWarnEvt);
    services.events.on('system:perf-sample', onPerfEvt);

    const registry = new FeatureRegistry<BeadsFeatureContext>();
    for (const f of createBeadsFeatures()) registry.register(f);
    registry.initAll({ services, shrinkBakeCache });

    // `[WXG-T-1180]` emit 侧保留旧形状 ⇒ 验 LV-04 新字段兜底（0/false）。
    services.events.emit('level:cleared', { levelId: '1', stars: 3, remaining: 40 });
    expect(track).toHaveBeenCalledWith('level:cleared', {
      levelId: '1', stars: 3, remaining: 40,
      elapsedMs: 0, taps: 0, actions: 0, timeTotal: 0, firstClear: false,
    });

    callbacks.update?.();
    expect(onUpdateReadyEvt).toHaveBeenCalledWith(null);

    callbacks.memory?.();
    expect(shrinkBakeCache).toHaveBeenCalledTimes(1);
    expect(onMemWarnEvt).toHaveBeenCalledWith({ count: 1 });

    for (let i = 0; i <= 600; i += 1) registry.updateAll(1 / 60);
    expect(perfCalls).toBe(1);
    expect(onPerfEvt).toHaveBeenCalledWith(samplePerf);

    registry.disposeAll();
    expect(callbacks.update).toBeUndefined();
    expect(callbacks.memory).toBeUndefined();
  });

  it('hides debug settings items when debugAllowed is false', () => {
    const plate = levelDetailPlate();
    const full = settingsContentButtons(plate, true);
    const releaseOnly = settingsContentButtons(plate, false);

    expect(full.some((b) => b.id === 'toggle-debug-info' || b.id === 'toggle-debug-guides')).toBe(true);
    expect(releaseOnly.some((b) => b.id === 'toggle-debug-info' || b.id === 'toggle-debug-guides')).toBe(false);
    expect(releaseOnly.length).toBe(full.length - 3); // [WXG-T-1136] DEBUG_ACTIONS = info / guides / playtest 三项

    const releaseLayout = metaLayout('settings', WALL_ROWS, undefined, false);
    expect(releaseLayout.buttons.some((b) => b.id === 'toggle-debug-info' || b.id === 'toggle-debug-guides')).toBe(false);

    const dbgBtn = full.find((b) => b.id === 'toggle-debug-guides')!;
    const hitInRelease = hitTestMeta(
      'settings',
      dbgBtn.box.x + dbgBtn.box.w - 30,
      dbgBtn.box.y + dbgBtn.box.h / 2,
      undefined,
      0,
      false,
    );
    expect(hitInRelease?.id).not.toBe('toggle-debug-guides');

    const builder = new RenderModelBuilder(750, DESIGN_H);
    const data: SettingsContentData = {
      bgmMuted: false,
      sfxMuted: false,
      reduceMotion: false,
      largeText: false,
      vibrate: true,
      debugInfo: false,
      debugGuides: false,
      debugAllowed: false,
      beadStyle: 'facet4',
      beadSize: BEAD_SIZE_DEFAULT,
      skinId: 'default',
    };
    builder.begin();
    drawSettingsContent(builder, data, DEFAULT_PALETTE, full);
    const model = builder.end();
    const renderedTexts: string[] = [];
    for (const cmd of model.commands) {
      if (cmd.kind === 'text') renderedTexts.push(cmd.text);
    }
    expect(renderedTexts).not.toContain('性能信息');
    expect(renderedTexts).not.toContain('Debug');
  });

  it('does not grant free tray expansion when rewarded ad errors out', () => {
    const services = makeServices({ rewardedAd: new NoopRewardedAdProvider() });
    const game = createBeadsGame();
    game.init(services);

    expect(game.snapshot.trayExpanded).toBe(false);
    expect(game.snapshot.traySlots.length).toBe(12);
    game.requestTrayExpand();
    expect(game.snapshot.trayExpanded).toBe(false);
    expect(game.snapshot.traySlots.length).toBe(12);
    game.dispose();
  });

  it('invalidates cached meta-layout geometry when liveDesignHeight changes', () => {
    const prev = liveDesignHeight();
    try {
      setLiveDesignHeight(DESIGN_H);
      const plateSmall = levelDetailPlate();
      const overlaySmall = overlayPlate();
      const vpSmall = settingsViewport();
      const scrollSmall = settingsScrollLimit(true);

      setLiveDesignHeight(1620);
      const plateTall = levelDetailPlate();
      const overlayTall = overlayPlate();
      const vpTall = settingsViewport();
      const scrollTall = settingsScrollLimit(true);

      expect(plateTall).not.toBe(plateSmall);
      expect(plateTall.y).toBeGreaterThan(plateSmall.y);
      expect(overlayTall.y).toBeGreaterThan(overlaySmall.y);
      expect(vpTall.y).toBeGreaterThan(vpSmall.y);
      expect(scrollTall).toBe(scrollSmall);
    } finally {
      setLiveDesignHeight(prev);
    }
  });
});
