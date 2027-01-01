import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { App, NodePlatform, RenderModelBuilder, createRng } from '@wxgame/framework';
import type { AdOutcome, AdService, RenderModel, ShareOptions, SocialPort } from '@wxgame/framework';
import {
  BOARD_SIZE, COLD_START_FREE_REFRESH_PER_RUN, COLD_START_FREE_REVIVES_PER_RUN, DEFAULT_BANNER_HEIGHT,
  DEFAULT_BLOCK_BLAST_SHARE, DEFAULT_DRAG_OFFSET_CELLS, DESIGN_W, GameCore, JuiceSystem,
  MIN_BANNER_SAFE_GAP, PROFILE_STORAGE_KEY, RUN_STORAGE_KEY, createBlockBlastGame, createDefaultProfile,
  getPieceById, loadProfile, resolveBlockBlastBannerUnitId, resolveBlockBlastPlatformConfig,
} from '../src/index.js';
import type { BannerAdPortLike, BlockBlastGame, BlockBlastGameOptions, GameSaveState, LayoutMetrics, PlayerProfile, RawBlockBlastPlatformConfig } from '../src/index.js';
const SCREEN = { width: DESIGN_W, height: 1334, pixelRatio: 1 };
const flush = async (): Promise<void> => { for (let i = 0; i < 4; i++) await Promise.resolve(); };
const profileWith = (o: Partial<PlayerProfile> = {}): PlayerProfile => ({ ...createDefaultProfile(), tutorialCompleted: true, ...o });
function deadSave(revivesUsed = 0, maxRevivesPerRun = 2): GameSaveState {
  const core = new GameCore({ seed: 'm3-dead', bestScore: 500, maxRevivesPerRun });
  core.startNewGame();
  const dot = { pieceId: 'dot_1x1', colorId: 1 };
  const board = Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => 1));
  return {
    ...core.exportSave(), board, tray: [dot, dot, dot], score: 120, bestScore: 500, runStartBestScore: 500,
    isGameOver: true, revivesUsed, maxRevivesPerRun, round: 8, pacingPhase: 'rescue',
  };
}
function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}
class FakeAds implements AdService {
  preloaded: string[] = [];
  rewarded: string[] = [];
  interstitialCalls: string[] = [];
  interstitialResult = true;
  queue: Array<() => Promise<AdOutcome>> = [];
  constructor(readonly enabled: boolean) {}
  isPlacementEnabled(_p: string): boolean { return this.enabled; }
  preload(p: string): void { this.preloaded.push(p); }
  showRewarded(p: string): Promise<AdOutcome> {
    this.rewarded.push(p);
    const next = this.queue.shift();
    return next ? next() : Promise.resolve({ status: 'skipped' });
  }
  showInterstitial(p: string): Promise<boolean> { this.interstitialCalls.push(p); return Promise.resolve(this.interstitialResult); }
  destroy(): void {}
}
class TestPlatform extends NodePlatform {
  socialShares: ShareOptions[] = [];
  passiveShares: ShareOptions[] = [];
  constructor(public ads: FakeAds | null = null, private readonly wallMs = 100000, screen = SCREEN) { super(screen); }
  override wallClock(): number { return this.wallMs; }
  override createAdService(): AdService { return this.ads ?? super.createAdService(); }
  override createSocialPort(): SocialPort {
    return {
      share: (o) => { this.socialShares.push(o ?? {}); }, setPassiveShare: (o) => { this.passiveShares.push(o); },
      submitRankScore: () => Promise.resolve(false), openCustomerService: () => Promise.resolve(false),
      requestSubscribe: () => Promise.resolve({}), checkSidebarAvailable: () => Promise.resolve(false),
      navigateToSidebar: () => Promise.resolve(false),
    };
  }
}
class FakeBanner implements BannerAdPortLike {
  shows = 0; hides = 0; destroyed = 0;
  private cbs: Array<(h: number) => void> = [];
  constructor(readonly configured: boolean) {}
  get heightDp(): number { return 0; }
  show(): void { this.shows++; }
  hide(): void { this.hides++; }
  onResize(cb: (h: number) => void): () => void {
    this.cbs.push(cb);
    return () => { const i = this.cbs.indexOf(cb); if (i >= 0) this.cbs.splice(i, 1); };
  }
  emit(h: number): void { for (const cb of this.cbs.slice()) cb(h); }
  destroy(): void { this.destroyed++; this.cbs.length = 0; }
}
function boot(opts: {
  platform?: TestPlatform; game?: BlockBlastGameOptions; profile?: PlayerProfile;
  run?: GameSaveState; fresh?: boolean;
} = {}): { game: BlockBlastGame; app: App; platform: TestPlatform } {
  const platform = opts.platform ?? new TestPlatform();
  const game = createBlockBlastGame({ seed: 'm3-seed', fresh: opts.fresh ?? false, ...opts.game });
  const app = new App({ game, designWidth: DESIGN_W, designHeight: 1334, seed: 'm3-seed', platform });
  if (opts.profile) app.services.storage.set(PROFILE_STORAGE_KEY, JSON.stringify(opts.profile));
  if (opts.run) app.services.storage.set(RUN_STORAGE_KEY, JSON.stringify(opts.run));
  app.startHostDriven();
  return { game, app, platform };
}
function renderTexts(game: BlockBlastGame): string[] {
  const builder = new RenderModelBuilder(DESIGN_W, 1334);
  game.buildRenderModel(builder);
  const model: RenderModel = builder.end();
  const texts: string[] = [];
  for (const cmd of model.commands) if (cmd.kind === 'text') texts.push(cmd.text);
  return texts;
}
function tap(app: App, x: number, y: number, t = 0): void {
  app.input.push({ id: 1, x, y, phase: 'down', time: t });
  app.tick(1 / 60);
  app.input.push({ id: 1, x, y, phase: 'up', time: t + 16 });
  app.tick(1 / 60);
}
describe('M3 cold-start dual-free degradation (A1)', () => {
  it('caps refresh at 1 free/run, shows zero ad errors, skips interstitial and hides banner', () => {
    const ads = new FakeAds(false);
    const banner = new FakeBanner(false);
    const { game, app } = boot({ platform: new TestPlatform(ads), game: { startInPlaying: true, bannerAd: banner }, fresh: true });
    expect(ads.preloaded).toEqual([]);
    expect(banner.hides).toBeGreaterThan(0);
    expect(banner.shows).toBe(0);
    expect(renderTexts(game)).toContain('换一换(首局免费)');
    game.refreshTray();
    expect(game.snapshot.refreshesUsedInRun).toBe(1);
    expect(renderTexts(game)).toContain('换一换(0)');
    expect(renderTexts(game).join('|')).not.toContain('广告未完成');
    game.refreshTray();
    expect(game.snapshot.refreshesUsedInRun).toBe(1);
    game.restartRun();
    expect(renderTexts(game)).toContain('换一换(免费)');
    game.refreshTray();
    expect(game.snapshot.refreshesUsedInRun).toBe(1);
    expect(renderTexts(game)).toContain('换一换(0)');
    expect(ads.rewarded).toEqual([]);
    expect(ads.preloaded).toEqual([]);
    expect(banner.shows).toBe(0);
    expect(COLD_START_FREE_REFRESH_PER_RUN).toBe(1);
    app.dispose();
  });
  it('allows one free revive per run then goes straight to gameover on the next death', () => {
    const ads = new FakeAds(false);
    const first = boot({ platform: new TestPlatform(ads), game: { startInPlaying: true }, profile: profileWith(), run: deadSave(0, 2) });
    expect(first.game.activeScreen).toBe('revive');
    expect(renderTexts(first.game)).toContain('免费清空 3×3 复活');
    expect(first.game.revive()).toBe(true);
    expect(first.game.activeScreen).toBe('playing');
    expect(first.game.snapshot.revivesUsed).toBe(1);
    expect(ads.rewarded).toEqual([]);
    expect(renderTexts(first.game).join('|')).not.toContain('广告未完成');
    first.app.dispose();

    const second = boot({ platform: new TestPlatform(ads), game: { startInPlaying: true }, profile: profileWith(), run: deadSave(1, 2) });
    expect(second.game.activeScreen).toBe('gameover');
    expect(second.game.revive()).toBe(false);
    expect(COLD_START_FREE_REVIVES_PER_RUN).toBe(1);
    second.app.dispose();
  });
});
describe('M3 formal IAA rewarded outcomes & single-flight lock', () => {
  it('grants only on rewarded; all failure statuses and rejections unlock with tip and no usage', async () => {
    const ads = new FakeAds(true);
    const banner = new FakeBanner(true);
    const { game, app } = boot({
      platform: new TestPlatform(ads), game: { startInPlaying: true, bannerAd: banner },
      profile: profileWith({ freeRefreshUsed: true }),
    });
    expect(renderTexts(game)).toContain('换一换(3)');
    expect(ads.preloaded).toContain('refresh_tray');
    const first = deferred<AdOutcome>();
    ads.queue.push(() => first.promise);
    game.refreshTray();
    game.refreshTray();
    expect(ads.rewarded).toEqual(['refresh_tray']);
    expect(game.snapshot.refreshesUsedInRun).toBe(0);
    first.resolve({ status: 'skipped' });
    await flush();
    expect(renderTexts(game)).toContain('广告未完成，请稍后再试');
    expect(game.snapshot.refreshesUsedInRun).toBe(0);

    const failures: Array<() => Promise<AdOutcome>> = [
      () => Promise.reject(new Error('reject')), () => Promise.resolve({ status: 'error', message: 'boom' }),
      () => Promise.resolve({ status: 'unavailable', reason: 'none' }), () => Promise.resolve({ status: 'busy' }),
    ];
    for (const fail of failures) {
      ads.queue.push(fail);
      game.refreshTray();
      await flush();
      expect(game.snapshot.refreshesUsedInRun).toBe(0);
      expect(renderTexts(game)).toContain('广告未完成，请稍后再试');
    }
    ads.queue.push(() => Promise.resolve({ status: 'rewarded' }));
    game.refreshTray();
    await flush();
    expect(game.snapshot.refreshesUsedInRun).toBe(1);
    expect(renderTexts(game)).toContain('换一换(2)');
    app.dispose();
  });
  it('pauses revive countdown during pending, resets to 3s on error/reject and revives on rewarded', async () => {
    const ads = new FakeAds(true);
    const { game, app } = boot({ platform: new TestPlatform(ads), game: { startInPlaying: true }, profile: profileWith(), run: deadSave(0, 2) });
    expect(game.activeScreen).toBe('revive');
    expect(renderTexts(game)).toContain('清空 3×3 复活 (2)');
    const pending = deferred<AdOutcome>();
    ads.queue.push(() => pending.promise);
    expect(game.revive()).toBe(true);
    expect(ads.rewarded).toEqual(['revive_clear_3x3']);
    for (let i = 0; i < 400; i++) app.tick(1 / 60);
    expect(game.activeScreen).toBe('revive');
    expect(renderTexts(game)).toContain('广告加载中…');
    pending.resolve({ status: 'error', message: 'fail' });
    await flush();
    app.tick(1 / 60);
    expect(renderTexts(game)).toContain('复活倒计时 3 秒');
    expect(renderTexts(game)).toContain('广告未完成，请稍后再试');
    expect(game.snapshot.revivesUsed).toBe(0);

    ads.queue.push(() => Promise.reject(new Error('reject')));
    expect(game.revive()).toBe(true);
    await flush();
    app.tick(1 / 60);
    expect(game.activeScreen).toBe('revive');
    expect(game.snapshot.revivesUsed).toBe(0);
    expect(renderTexts(game)).toContain('复活倒计时 3 秒');

    ads.queue.push(() => Promise.resolve({ status: 'rewarded' }));
    expect(game.revive()).toBe(true);
    await flush();
    expect(game.activeScreen).toBe('playing');
    expect(game.snapshot.revivesUsed).toBe(1);
    app.dispose();
  });
});
describe('M3 interstitial frequency cap & persistence', () => {
  async function runToGameOver(completedGames: number, lastMs: number, result = true) {
    const ads = new FakeAds(true);
    ads.interstitialResult = result;
    const ctx = boot({
      platform: new TestPlatform(ads, 100000), game: { startInPlaying: true },
      profile: profileWith({ completedGames, lastInterstitialAtMs: lastMs }), run: deadSave(0, 2),
    });
    for (let i = 0; i < 330; i++) ctx.app.tick(1 / 60);
    await flush();
    return { ...ctx, ads };
  }
  it('skips the first two completed games and shows from the third only past the 60s cooldown', async () => {
    const second = await runToGameOver(1, 0);
    expect(second.game.activeScreen).toBe('gameover');
    expect(second.ads.interstitialCalls).toEqual([]);
    expect(loadProfile(second.app.services.storage).completedGames).toBe(2);
    second.app.dispose();

    const third = await runToGameOver(2, 0);
    expect(third.ads.interstitialCalls).toEqual(['gameover_interstitial']);
    expect(loadProfile(third.app.services.storage).lastInterstitialAtMs).toBe(100000);
    third.app.dispose();

    const exact = await runToGameOver(5, 40000);
    expect(exact.ads.interstitialCalls).toEqual([]);
    expect(loadProfile(exact.app.services.storage).lastInterstitialAtMs).toBe(40000);
    exact.app.dispose();

    const past = await runToGameOver(5, 39999);
    expect(past.ads.interstitialCalls).toEqual(['gameover_interstitial']);
    expect(loadProfile(past.app.services.storage).lastInterstitialAtMs).toBe(100000);
    past.app.dispose();

    const refused = await runToGameOver(5, 0, false);
    expect(refused.ads.interstitialCalls).toEqual(['gameover_interstitial']);
    expect(loadProfile(refused.app.services.storage).lastInterstitialAtMs).toBe(0);
    refused.app.dispose();
  });
});
describe('M3 banner visibility & onResize dynamic safe area', () => {
  it('shows only on playing, recalculates layout from heightDp and keeps default 100px otherwise', () => {
    const banner = new FakeBanner(true);
    const platform = new TestPlatform(null, 100000, { width: 375, height: 667, pixelRatio: 2 });
    const { game, app } = boot({ platform, game: { bannerAd: banner }, fresh: true });
    const layoutOf = (): LayoutMetrics => (game as unknown as { layout: LayoutMetrics }).layout;
    expect(game.activeScreen).toBe('title');
    expect(banner.shows).toBe(0);
    expect(banner.hides).toBeGreaterThan(0);
    game.enterPlay();
    expect(banner.shows).toBe(1);
    banner.emit(60);
    expect(layoutOf().bannerRect.height).toBe(Math.round(60 * (DESIGN_W / 375)));
    expect(layoutOf().bannerSafeGap).toBeGreaterThanOrEqual(MIN_BANNER_SAFE_GAP);
    banner.emit(0);
    expect(layoutOf().bannerRect.height).toBe(DEFAULT_BANNER_HEIGHT);
    expect(layoutOf().bannerSafeGap).toBeGreaterThanOrEqual(MIN_BANNER_SAFE_GAP);
    banner.emit(-30);
    expect(layoutOf().bannerRect.height).toBe(DEFAULT_BANNER_HEIGHT);
    app.dispose();
    expect(banner.destroyed).toBeGreaterThan(0);
  });
  it('hides on revive/gameover and shows again after restart', () => {
    const banner = new FakeBanner(true);
    const { game, app } = boot({
      platform: new TestPlatform(new FakeAds(false)), game: { startInPlaying: true, bannerAd: banner },
      profile: profileWith(), run: deadSave(0, 2),
    });
    expect(game.activeScreen).toBe('revive');
    expect(banner.shows).toBe(0);
    expect(banner.hides).toBeGreaterThan(0);
    for (let i = 0; i < 330; i++) app.tick(1 / 60);
    expect(game.activeScreen).toBe('gameover');
    expect(banner.shows).toBe(0);
    tap(app, 375, 754);
    expect(game.activeScreen).toBe('playing');
    expect(banner.shows).toBe(1);
    app.dispose();
  });
});
describe('M3 platform config whitelist & active/passive share', () => {
  it('filters whitelist keys, trims strings, drops dirty/prototype keys and resolves banner id', () => {
    const raw = JSON.parse(
      '{"__proto__":{"adUnitIds":{"refresh_tray":"evil"}},"adUnitIds":{"refresh_tray":" ad-r ","revive_clear_3x3":"   ","evil":"x","constructor":"bad"},"interstitialAdUnitIds":{"gameover_interstitial":" ad-i ","unknown":"ad"},"bannerAdUnitId":"  ad-b  ","buildEnv":{"mode":"release","debugAllowed":false,"extra":true},"cloudEnvId":"nope"}',
    ) as RawBlockBlastPlatformConfig;
    const config = resolveBlockBlastPlatformConfig(raw, DEFAULT_BLOCK_BLAST_SHARE);
    expect(config.adUnitIds).toEqual({ refresh_tray: 'ad-r' });
    expect(config.interstitialAdUnitIds).toEqual({ gameover_interstitial: 'ad-i' });
    expect(config.buildEnv).toEqual({ mode: 'release', debugAllowed: false });
    expect(config.defaultShare).toEqual({ title: DEFAULT_BLOCK_BLAST_SHARE.title });
    expect(Object.keys(config).sort()).toEqual(['adUnitIds', 'buildEnv', 'defaultShare', 'interstitialAdUnitIds']);
    expect(({} as Record<string, unknown>).adUnitIds).toBeUndefined();
    expect(resolveBlockBlastPlatformConfig(null)).toEqual({});
    expect(resolveBlockBlastPlatformConfig({ adUnitIds: 'bad' } as unknown as RawBlockBlastPlatformConfig)).toEqual({});

    expect(resolveBlockBlastBannerUnitId(raw)).toBe('ad-b');
    expect(resolveBlockBlastBannerUnitId({ bannerAdUnitId: '   ' })).toBeUndefined();
    expect(resolveBlockBlastBannerUnitId({ bannerAdUnitId: '' })).toBeUndefined();
    expect(resolveBlockBlastBannerUnitId({ bannerAdUnitId: 42 as unknown as string })).toBeUndefined();
    expect(resolveBlockBlastBannerUnitId(Object.create({ bannerAdUnitId: 'inherited' }) as RawBlockBlastPlatformConfig)).toBeUndefined();
  });
  it('registers passive share, refreshes it on new record and falls back from services.share to social.share', () => {
    const platform = new TestPlatform();
    const { game, app } = boot({ platform, game: { fresh: true }, fresh: true });
    expect(platform.passiveShares[0]).toEqual(DEFAULT_BLOCK_BLAST_SHARE);
    game.enterPlay();
    const layout = (game as unknown as { layout: LayoutMetrics }).layout;
    const cs = layout.cellSize;
    const piece = getPieceById('bar_1x3');
    const slot = layout.traySlotRects[0]!;
    const dropX = layout.boardRect.x + (2 + piece.cols / 2) * cs;
    const dropY = layout.boardRect.y + (2 + piece.rows / 2) * cs + DEFAULT_DRAG_OFFSET_CELLS * cs;
    app.input.push({ id: 1, x: slot.x + slot.width / 2, y: slot.y + slot.height / 2, phase: 'down', time: 0 });
    app.tick(1 / 60);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 16 });
    app.tick(1 / 60);
    app.input.push({ id: 1, x: dropX, y: dropY, phase: 'up', time: 32 });
    app.tick(1 / 60);
    expect(game.snapshot.score).toBeGreaterThan(0);
    const passive = platform.passiveShares[platform.passiveShares.length - 1]!;
    expect(passive.title).toContain(String(game.snapshot.score));
    expect(passive.title).not.toBe(DEFAULT_BLOCK_BLAST_SHARE.title);
    app.dispose();

    const fallback = boot({
      platform: new TestPlatform(new FakeAds(false)), game: { startInPlaying: true },
      profile: profileWith({ bestScore: 500 }), run: deadSave(2, 2),
    });
    expect(fallback.game.activeScreen).toBe('gameover');
    tap(fallback.app, 375, 675);
    expect(fallback.platform.socialShares.length).toBe(1);
    expect(fallback.platform.socialShares[0]?.title).toContain('120');
    fallback.app.dispose();

    const primary = boot({
      platform: new TestPlatform(new FakeAds(false)), game: { startInPlaying: true },
      profile: profileWith({ bestScore: 500 }), run: deadSave(2, 2),
    });
    const shared: ShareOptions[] = [];
    (primary.app.services as { share?: (o?: ShareOptions) => void }).share = (o) => { shared.push(o ?? {}); };
    tap(primary.app, 375, 675);
    expect(shared.length).toBe(1);
    expect(primary.platform.socialShares).toEqual([]);
    primary.app.dispose();
  });
});
describe('M3 M2 P2 polish & platform cleanup', () => {
  it('shows 完美清盘 +200, triggers onTrayDeal after refresh/revive, and removes platform dir', () => {
    const juice = new JuiceSystem(createRng('m3-juice'));
    juice.onAllClear({ x: 0, y: 0, width: 400, height: 400 });
    expect(juice.getPopupCount()).toBe(1);
    expect(juice.getPopupText(0)).toBe('完美清盘 +200');

    const cold = boot({
      platform: new TestPlatform(new FakeAds(false)), game: { startInPlaying: true }, fresh: true,
    });
    for (let i = 0; i < 45; i++) cold.app.tick(1 / 60);
    const gameJuice = (cold.game as unknown as { juice: JuiceSystem }).juice;
    expect(gameJuice.getTrayEntryScale(0)).toBe(1);
    cold.game.refreshTray();
    expect(gameJuice.getTrayEntryScale(0)).toBeLessThan(1);
    cold.app.dispose();

    const reviveCtx = boot({
      platform: new TestPlatform(new FakeAds(false)), game: { startInPlaying: true },
      profile: profileWith(), run: deadSave(0, 2),
    });
    for (let i = 0; i < 45; i++) reviveCtx.app.tick(1 / 60);
    const reviveJuice = (reviveCtx.game as unknown as { juice: JuiceSystem }).juice;
    expect(reviveJuice.getTrayEntryScale(0)).toBe(1);
    expect(reviveCtx.game.revive()).toBe(true);
    expect(reviveJuice.getTrayEntryScale(0)).toBeLessThan(1);
    reviveCtx.app.dispose();

    expect(existsSync(fileURLToPath(new URL('../platform', import.meta.url)))).toBe(false);
  });
});
