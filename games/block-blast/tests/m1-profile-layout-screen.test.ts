import { describe, expect, it, vi } from 'vitest';
import { App, MemoryStorage, NodePlatform, RenderModelBuilder } from '@wxgame/framework';
import type { RenderModel } from '@wxgame/framework';
import {
  BOARD_SIZE, DEFAULT_DRAG_OFFSET_CELLS, DEFAULT_TOP_SAFE_INSET, DESIGN_W, GameCore, LEGACY_RUN_STORAGE_KEY,
  LEGACY_SAVE_SCHEMA_VERSION, PROFILE_STORAGE_KEY, REVIVE_RESCUE_BUFFER_ROUNDS, RUN_STORAGE_KEY,
  TUTORIAL_GUIDE_STEPS, computeLayout, createBlockBlastGame, createDefaultProfile, getPieceById, loadProfile,
  resolveTopSafeInset, saveProfile,
} from '../src/index.js';
import type { BlockBlastGame, BlockBlastGameOptions, GameSaveState, PlayerProfile } from '../src/index.js';

const SCREEN = { width: DESIGN_W, height: 1334, pixelRatio: 1 };

function profileWith(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  return { ...createDefaultProfile(), tutorialCompleted: true, ...overrides };
}

function fullBoard(): number[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => 1));
}

function deadSave(revivesUsed = 0, maxRevivesPerRun = 2): GameSaveState {
  const core = new GameCore({ seed: 'dead-save', bestScore: 500, maxRevivesPerRun });
  core.startNewGame();
  const save = core.exportSave();
  const dot = { pieceId: 'dot_1x1', colorId: 1 };
  return {
    ...save, board: fullBoard(), tray: [dot, dot, dot], score: 120, bestScore: 500, runStartBestScore: 500,
    isGameOver: true, revivesUsed, maxRevivesPerRun, round: 8, pacingPhase: 'rescue',
  };
}

function makeApp(game: BlockBlastGame, seed: string): App {
  return new App({ game, designWidth: DESIGN_W, designHeight: 1334, seed, platform: new NodePlatform(SCREEN) });
}

function bootGame(options: BlockBlastGameOptions = {}): { game: BlockBlastGame; app: App } {
  const game = createBlockBlastGame({ seed: 'screen-seed', fresh: true, ...options });
  const app = makeApp(game, 'screen-seed');
  app.startHostDriven();
  return { game, app };
}

function bootSeeded(
  options: BlockBlastGameOptions, profile?: PlayerProfile, run?: { key: string; value: unknown },
): { game: BlockBlastGame; app: App } {
  const game = createBlockBlastGame({ seed: 'seeded-seed', fresh: false, ...options });
  const app = makeApp(game, 'seeded-seed');
  if (profile) app.services.storage.set(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  if (run) app.services.storage.set(run.key, JSON.stringify(run.value));
  app.startHostDriven();
  return { game, app };
}

function renderGame(game: BlockBlastGame): RenderModel {
  const builder = new RenderModelBuilder(DESIGN_W, 1334);
  game.buildRenderModel(builder);
  return builder.end();
}

function textsOf(model: RenderModel): string[] {
  const texts: string[] = [];
  for (const cmd of model.commands) {
    if (cmd.kind === 'text') texts.push(cmd.text);
  }
  return texts;
}

function skinLabels(texts: readonly string[]): string[] {
  return texts.filter(
    (t) => t.startsWith('桌垫：') || t.startsWith('方块：') || t.startsWith('垫·') || t.startsWith('块·'),
  );
}

function hasLatin(texts: readonly string[]): boolean {
  return texts.some((t) => /[A-Za-z]/.test(t));
}

function tap(app: App, x: number, y: number, t = 0): void {
  app.input.push({ id: 1, x, y, phase: 'down', time: t });
  app.tick(1 / 60);
  app.input.push({ id: 1, x, y, phase: 'up', time: t + 16 });
  app.tick(1 / 60);
}

function dragPiece(app: App, slotIdx: number, pieceId: string, targetRow: number, targetCol: number): void {
  const layout = computeLayout(DESIGN_W, 1334);
  const cs = layout.cellSize;
  const piece = getPieceById(pieceId);
  const slot = layout.traySlotRects[slotIdx]!;
  const fromX = slot.x + slot.width / 2;
  const fromY = slot.y + slot.height / 2;
  const dropX = layout.boardRect.x + (targetCol + piece.cols / 2) * cs;
  const dropY = layout.boardRect.y + (targetRow + piece.rows / 2) * cs + DEFAULT_DRAG_OFFSET_CELLS * cs;
  app.input.push({ id: 1, x: fromX, y: fromY, phase: 'down', time: 0 });
  app.tick(1 / 60);
  app.input.push({ id: 1, x: dropX, y: dropY, phase: 'move', time: 16 });
  app.tick(1 / 60);
  app.input.push({ id: 1, x: dropX, y: dropY, phase: 'up', time: 32 });
  app.tick(1 / 60);
}

describe('ProfileStore account-level persistence', () => {
  it('exports the fixed storage keys and creates a clean default profile', () => {
    expect(PROFILE_STORAGE_KEY).toBe('block-blast:profile:v1');
    expect(RUN_STORAGE_KEY).toBe('block-blast:run:v1');
    expect(LEGACY_RUN_STORAGE_KEY).toBe('block-blast:save:v1');
    expect(createDefaultProfile()).toEqual({
      version: 1, bestScore: 0, tutorialCompleted: false, freeRefreshUsed: false, muted: false,
      reducedMotion: false, completedGames: 0, lastInterstitialAtMs: 0,
    });
  });

  it('sanitizes corrupt JSON, missing fields and negative values without throwing', () => {
    const storage = new MemoryStorage();
    const corrupt = ['{not-json', '[]'];
    expect(loadProfile(storage)).toEqual(createDefaultProfile());
    for (const raw of corrupt) {
      storage.set(PROFILE_STORAGE_KEY, raw);
      expect(loadProfile(storage)).toEqual(createDefaultProfile());
    }
    storage.set(PROFILE_STORAGE_KEY, JSON.stringify({
      bestScore: -50, tutorialCompleted: 'yes', freeRefreshUsed: true, completedGames: -3, lastInterstitialAtMs: 'soon',
    }));
    const sanitized = loadProfile(storage);
    expect(sanitized.bestScore).toBe(0);
    expect(sanitized.tutorialCompleted).toBe(false);
    expect(sanitized.freeRefreshUsed).toBe(true);
    expect(sanitized.completedGames).toBe(0);
    expect(sanitized.lastInterstitialAtMs).toBe(0);
    const good = profileWith({ bestScore: 321, completedGames: 7, muted: true });
    saveProfile(storage, good);
    expect(loadProfile(storage)).toEqual(good);
  });
});

describe('resolveTopSafeInset (K-124 interface first)', () => {
  it('trusts the capsule value even when smaller than DEFAULT_TOP_SAFE_INSET', () => {
    expect(resolveTopSafeInset(98, null, 393)).toBe(Math.round(98 * (DESIGN_W / 393)) + 12);
    expect(resolveTopSafeInset(98, 30, 393)).toBe(Math.round(98 * (DESIGN_W / 393)) + 12);
    const small = resolveTopSafeInset(20, null, 375);
    expect(small).toBe(Math.round(20 * (DESIGN_W / 375)) + 12);
    expect(small).toBeLessThan(DEFAULT_TOP_SAFE_INSET);
  });

  it('falls back to safeAreaTop then DEFAULT_TOP_SAFE_INSET only when interfaces are invalid', () => {
    expect(resolveTopSafeInset(null, 30, 375)).toBe(Math.round(30 * (DESIGN_W / 375)) + 12);
    expect(resolveTopSafeInset(0, 30, 375)).toBe(Math.round(30 * (DESIGN_W / 375)) + 12);
    expect(resolveTopSafeInset(null, null, 375)).toBe(DEFAULT_TOP_SAFE_INSET);
    expect(resolveTopSafeInset(undefined, undefined, 375)).toBe(DEFAULT_TOP_SAFE_INSET);
    expect(resolveTopSafeInset(30, 30, 0)).toBe(DEFAULT_TOP_SAFE_INSET);
    expect(resolveTopSafeInset(30, 30, -10)).toBe(DEFAULT_TOP_SAFE_INSET);
  });
});

describe('BlockBlastGame release UI across 4 screens', () => {
  it('renders title & playing with zero skin pills, zero English and zero exportSave in render', () => {
    const { game, app } = bootGame();
    expect(game.activeScreen).toBe('title');
    let texts = textsOf(renderGame(game));
    expect(texts.join('|')).toContain('巧拼方块消除');
    expect(skinLabels(texts)).toEqual([]);
    expect(hasLatin(texts)).toBe(false);
    game.enterPlay();
    expect(game.activeScreen).toBe('playing');
    const spy = vi.spyOn(GameCore.prototype, 'exportSave');
    const model = renderGame(game);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(model.commands.length).toBeGreaterThan(64);
    texts = textsOf(model);
    expect(skinLabels(texts)).toEqual([]);
    expect(hasLatin(texts)).toBe(false);
    expect(texts).toContain('换一换(首局免费)');
    expect(texts).toContain('重开');
    expect(app.services.storage.get(RUN_STORAGE_KEY)).toBeTruthy();
    expect(app.services.storage.get(LEGACY_RUN_STORAGE_KEY)).toBeNull();
    app.dispose();
  });

  it('shows debug skin pills only when showDebugSkinControls is enabled', () => {
    const { game, app } = bootGame({ showDebugSkinControls: true });
    let texts = textsOf(renderGame(game));
    expect(texts).toContain('桌垫：深海青黛玻璃');
    expect(texts).toContain('方块：清透果冻');
    game.enterPlay();
    texts = textsOf(renderGame(game));
    expect(texts).toContain('垫·深海');
    expect(texts).toContain('块·清透');
    app.dispose();
  });

  it('drives the first-run tutorial through drag input and persists tutorialCompleted', () => {
    const { game, app } = bootGame({ seed: 'tutorial-screen' });
    expect(game.snapshot.isTutorialRun).toBe(true);
    game.enterPlay();
    expect(game.activeScreen).toBe('playing');
    dragPiece(app, 0, 'bar_1x3', 2, 2);
    let run = game.snapshot;
    expect(run.score).toBe(13);
    expect(run.tutorialStep).toBe(1);
    expect(run.isTutorialRun).toBe(true);
    expect(loadProfile(app.services.storage).tutorialCompleted).toBe(false);
    dragPiece(app, 1, 'sq_2x2', 4, 3);
    run = game.snapshot;
    expect(run.score).toBe(297);
    expect(run.tutorialStep).toBe(TUTORIAL_GUIDE_STEPS.length);
    const profile = loadProfile(app.services.storage);
    expect(profile.tutorialCompleted).toBe(true);
    expect(profile.bestScore).toBe(297);
    app.dispose();
  });

  it('consumes freeRefreshUsed once then routes refresh_tray through the rewarded ad hook', () => {
    const ads: string[] = [];
    const { game, app } = bootGame({
      seed: 'free-refresh',
      onRequestRewardedAd: (placement, onGranted) => {
        ads.push(placement);
        onGranted();
      },
    });
    game.enterPlay();
    expect(loadProfile(app.services.storage).freeRefreshUsed).toBe(false);
    game.refreshTray();
    expect(loadProfile(app.services.storage).freeRefreshUsed).toBe(true);
    expect(ads).toEqual([]);
    game.refreshTray();
    expect(ads).toEqual(['refresh_tray']);
    expect(game.snapshot.refreshesUsedInRun).toBe(2);
    app.dispose();
  });

  it('locks refresh_tray during ad pending, ignores re-entrant calls, and unlocks on cancel with tip', () => {
    const ads: string[] = [];
    let grant: (() => void) | undefined;
    let cancel: (() => void) | undefined;
    const { game, app } = bootSeeded(
      {
        seed: 'refresh-ad',
        onRequestRewardedAd: (placement, onGranted, onCancelled) => {
          ads.push(placement);
          grant = onGranted;
          cancel = onCancelled;
        },
      },
      profileWith({ freeRefreshUsed: true }),
    );
    game.enterPlay();
    expect(textsOf(renderGame(game))).toContain('换一换(3)');
    game.refreshTray();
    expect(ads).toEqual(['refresh_tray']);
    game.refreshTray();
    game.refreshTray();
    expect(ads).toEqual(['refresh_tray']);
    expect(game.snapshot.refreshesUsedInRun).toBe(0);
    cancel?.();
    app.tick(1 / 60);
    expect(textsOf(renderGame(game))).toContain('广告未完成，请稍后再试');
    game.refreshTray();
    expect(ads).toEqual(['refresh_tray', 'refresh_tray']);
    grant?.();
    expect(game.snapshot.refreshesUsedInRun).toBe(1);
    expect(textsOf(renderGame(game))).toContain('换一换(2)');
    app.dispose();
  });

  it('restores muted state on init, syncs mute toggle to audio, and injects profile.bestScore', () => {
    const { game, app } = bootSeeded({}, profileWith({ bestScore: 500, muted: true }));
    expect(app.services.audio.muted).toBe(true);
    expect(game.snapshot.runStartBestScore).toBe(500);
    expect(game.snapshot.isTutorialRun).toBe(false);
    expect(game.activeScreen).toBe('title');
    // 标题页静音按钮中心 (662, 119)
    app.input.push({ id: 1, x: 662, y: 119, phase: 'down', time: 0 });
    app.tick(1 / 60);
    expect(app.services.audio.muted).toBe(false);
    expect(loadProfile(app.services.storage).muted).toBe(false);
    app.input.push({ id: 1, x: 662, y: 119, phase: 'up', time: 16 });
    app.tick(1 / 60);
    app.input.push({ id: 1, x: 662, y: 119, phase: 'down', time: 32 });
    app.tick(1 / 60);
    expect(app.services.audio.muted).toBe(true);
    expect(loadProfile(app.services.storage).muted).toBe(true);
    app.dispose();
  });

  it('backfills profile from a legacy v1 run save and skips the first-run tutorial', () => {
    const fresh = new GameCore({ seed: 'legacy-run' }).startNewGame();
    const v1 = {
      version: LEGACY_SAVE_SCHEMA_VERSION, board: fresh.board, tray: fresh.tray, score: 250, bestScore: 600,
      combo: 0, streakClearRounds: 0, round: 4, movesInCurrentTray: 0, clearedInCurrentTray: false,
      revivesUsed: 0, maxRevivesPerRun: 2, isGameOver: false, pacingPhase: 'opening', rngState: fresh.rngState,
    };
    const { game, app } = bootSeeded({}, createDefaultProfile(), { key: LEGACY_RUN_STORAGE_KEY, value: v1 });
    const profile = loadProfile(app.services.storage);
    expect(profile.tutorialCompleted).toBe(true);
    expect(profile.bestScore).toBe(600);
    expect(game.snapshot.bestScore).toBe(600);
    app.dispose();
  });

  it('enters revive screen, resets countdown on ad cancel, and revives into the rescue buffer', () => {
    const ads: string[] = [];
    let grant: (() => void) | undefined;
    let cancel: (() => void) | undefined;
    const { game, app } = bootSeeded(
      {
        startInPlaying: true,
        onRequestRewardedAd: (placement, onGranted, onCancelled) => {
          ads.push(placement);
          grant = onGranted;
          cancel = onCancelled;
        },
      },
      profileWith({ bestScore: 500 }),
      { key: RUN_STORAGE_KEY, value: deadSave() },
    );
    expect(game.activeScreen).toBe('revive');
    let texts = textsOf(renderGame(game));
    expect(texts).toContain('复活机会');
    expect(texts).toContain('复活倒计时 5 秒');
    expect(hasLatin(texts)).toBe(false);
    expect(game.revive()).toBe(true);
    expect(ads).toEqual(['revive_clear_3x3']);
    expect(game.snapshot.revivesUsed).toBe(0);
    // Countdown is paused while adPending (even past the initial 5 s window)
    for (let i = 0; i < 400; i++) app.tick(1 / 60);
    expect(game.activeScreen).toBe('revive');
    texts = textsOf(renderGame(game));
    expect(texts).toContain('广告加载中…');
    expect(game.snapshot.revivesUsed).toBe(0);
    cancel?.();
    app.tick(1 / 60);
    texts = textsOf(renderGame(game));
    expect(texts).toContain('复活倒计时 3 秒');
    expect(game.snapshot.revivesUsed).toBe(0);
    expect(game.revive()).toBe(true);
    grant?.();
    expect(game.activeScreen).toBe('playing');
    const after = game.snapshot;
    expect(after.revivesUsed).toBe(1);
    expect(after.rescueBufferPending).toBe(REVIVE_RESCUE_BUFFER_ROUNDS);
    expect(after.pacingPhase).toBe('rescue');
    app.dispose();
  });

  it('counts revive countdown down to gameover and increments completedGames once', () => {
    const { game, app } = bootSeeded({ startInPlaying: true }, profileWith(), {
      key: RUN_STORAGE_KEY,
      value: deadSave(),
    });
    expect(game.activeScreen).toBe('revive');
    for (let i = 0; i < 330; i++) app.tick(1 / 60);
    expect(game.activeScreen).toBe('gameover');
    const profile = loadProfile(app.services.storage);
    expect(profile.completedGames).toBe(1);
    expect(profile.bestScore).toBeGreaterThanOrEqual(500);
    app.tick(1 / 60);
    expect(loadProfile(app.services.storage).completedGames).toBe(1);
    app.dispose();
  });

  it('renders gameover with share/restart buttons wired to services.share and restartRun', () => {
    const game = createBlockBlastGame({ seed: 'gameover-flow', fresh: false, startInPlaying: true });
    const app = makeApp(game, 'gameover-flow');
    app.services.storage.set(PROFILE_STORAGE_KEY, JSON.stringify(profileWith({ bestScore: 500 })));
    app.services.storage.set(RUN_STORAGE_KEY, JSON.stringify(deadSave(2, 2)));
    const shareSpy = vi.fn();
    (app.services as { share?: (opts?: unknown) => void }).share = shareSpy;
    app.startHostDriven();
    expect(game.activeScreen).toBe('gameover');
    const texts = textsOf(renderGame(game));
    expect(texts).toContain('本局结束');
    expect(texts).toContain('分享战绩');
    expect(texts).toContain('再来一局');
    expect(hasLatin(texts)).toBe(false);
    expect(loadProfile(app.services.storage).completedGames).toBe(0);
    // 分享战绩按钮（cardY=477, shareBtn y=643..707）
    tap(app, 375, 675, 0);
    expect(shareSpy).toHaveBeenCalledTimes(1);
    // 再来一局按钮（restartBtn y=725..783）
    tap(app, 375, 754, 32);
    expect(game.activeScreen).toBe('playing');
    app.dispose();
  });
});
