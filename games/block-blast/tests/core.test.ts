import { describe, expect, it } from 'vitest';
import { App, createRng } from '@wxgame/framework';
import {
  BLOCK_STYLE_IDS,
  BOARD_MAT_IDS,
  BOARD_SIZE,
  BoardModel,
  DEFAULT_SKIN_SELECTION,
  GameCore,
  MIN_BANNER_SAFE_GAP,
  PIECE_CATALOG,
  PieceGenerator,
  buildRenderModel,
  computeLayout,
  createBlockBlastGame,
  determinePacingPhase,
  getPieceById,
  hasPlayableOrder,
  hitTestTraySlot,
  pointerToBoardAnchor,
  resolveSkinTheme,
} from '../src/index.js';

describe('PieceCatalog & BoardModel', () => {
  it('contains 19 classic pieces with normalized offsets', () => {
    expect(PIECE_CATALOG.length).toBe(19);
    for (const p of PIECE_CATALOG) {
      expect(p.cells.length).toBeGreaterThan(0);
      expect(Math.min(...p.cells.map((c) => c.row))).toBe(0);
      expect(Math.min(...p.cells.map((c) => c.col))).toBe(0);
    }
  });

  it('previews and clears a completed row without mutating on preview', () => {
    const board = new BoardModel(BOARD_SIZE);
    for (let c = 0; c < BOARD_SIZE - 1; c++) {
      board.set(3, c, 2);
    }
    const dot = getPieceById('dot_1x1');
    const preview = board.previewPlacement(dot, 3, BOARD_SIZE - 1);
    expect(preview.valid).toBe(true);
    expect(preview.willClearRows).toEqual([3]);
    expect(board.get(3, BOARD_SIZE - 1)).toBe(0);

    const outcome = board.place(dot, 3, BOARD_SIZE - 1, 1);
    expect(outcome.clearedRows).toEqual([3]);
    expect(outcome.clearedCells.length).toBe(BOARD_SIZE);
    expect(board.getEmptyCount()).toBe(BOARD_SIZE * BOARD_SIZE);
  });

  it('clears the center 3x3 region for revive', () => {
    const board = new BoardModel(BOARD_SIZE);
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        board.set(r, c, 1);
      }
    }
    const cleared = board.clearCenter3x3();
    expect(cleared.length).toBe(9);
    expect(board.getEmptyCount()).toBe(9);
    expect(board.get(2, 2)).toBe(0);
    expect(board.get(4, 4)).toBe(0);
    expect(board.get(0, 0)).toBe(1);
  });
});

describe('PieceGenerator 4-phase pacing & Safety Net DFS', () => {
  it('routes all 4 pacing phases according to board state', () => {
    expect(
      determinePacingPhase({ round: 1, emptyRatio: 0.9, streakClearRounds: 0, score: 0, bestScore: 0 }),
    ).toBe('opening');
    expect(
      determinePacingPhase({ round: 8, emptyRatio: 0.6, streakClearRounds: 2, score: 100, bestScore: 500 }),
    ).toBe('flow');
    expect(
      determinePacingPhase({ round: 10, emptyRatio: 0.25, streakClearRounds: 0, score: 200, bestScore: 500 }),
    ).toBe('rescue');
    expect(
      determinePacingPhase({ round: 12, emptyRatio: 0.55, streakClearRounds: 0, score: 450, bestScore: 500 }),
    ).toBe('monetize');
  });

  it('guarantees a playable 3-piece tray on a crowded board in rescue phase', () => {
    const board = new BoardModel(BOARD_SIZE);
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if ((r + c) % 3 !== 0) board.set(r, c, 3);
      }
    }
    const gen = new PieceGenerator();
    const rng = createRng('rescue-seed');
    const deal = gen.dealTray(
      board,
      { round: 15, emptyRatio: board.getEmptyRatio(), streakClearRounds: 0, score: 100, bestScore: 500 },
      rng,
    );
    expect(deal.phase).toBe('rescue');
    const pieces = deal.tray.map((s) => getPieceById(s.pieceId));
    expect(hasPlayableOrder(board, pieces)).toBe(true);
  });
});

describe('GameCore lifecycle, power-ups, save/load & headless simulation', () => {
  it('round-trips JSON save state cleanly', () => {
    const core = new GameCore({ seed: 'save-roundtrip' });
    core.startNewGame();
    const save = core.exportSave();
    const restored = new GameCore();
    restored.loadSave(JSON.parse(JSON.stringify(save)));
    expect(restored.exportSave()).toEqual(save);
  });

  it('supports refresh_tray and revive_clear_3x3 power-ups', () => {
    const core = new GameCore({ seed: 'powerup-seed', maxRevivesPerRun: 1 });
    core.startNewGame();
    const refreshed = core.applyPowerUp('refresh_tray');
    expect(refreshed.applied).toBe(true);
    expect(refreshed.nextTray.every((s) => s !== null)).toBe(true);

    // Force a full board to trigger game over, then revive.
    const save = core.exportSave();
    const fullBoard = Array.from({ length: BOARD_SIZE }, () =>
      Array.from({ length: BOARD_SIZE }, () => 1),
    );
    core.loadSave({ ...save, board: fullBoard, isGameOver: true });

    const revived = core.applyPowerUp('revive_clear_3x3');
    expect(revived.applied).toBe(true);
    expect(revived.clearedCells.length).toBe(9);
    expect(revived.isGameOver).toBe(false);
    expect(revived.revivesUsed).toBe(1);
  });

  it('runs 200 headless rounds across multiple seeds without infinite loops', () => {
    const core = new GameCore({ seed: 'stress-200' });
    for (let run = 0; run < 20; run++) {
      core.startNewGame(`stress-run-${run}`);
      let steps = 0;
      while (steps < 30) {
        const state = core.exportSave();
        if (state.isGameOver) break;
        let moved = false;
        for (let i = 0; i < state.tray.length && !moved; i++) {
          const slot = state.tray[i];
          if (!slot) continue;
          for (let r = 0; r < BOARD_SIZE && !moved; r++) {
            for (let c = 0; c < BOARD_SIZE && !moved; c++) {
              if (core.preview(i, r, c).valid) {
                const res = core.placePiece(i, r, c);
                expect(res.accepted).toBe(true);
                moved = true;
              }
            }
          }
        }
        if (!moved) break;
        steps++;
      }
      expect(steps).toBeGreaterThan(0);
    }
  });
});

describe('Greybox View Layout, InputHandler & RenderModel', () => {
  it('enforces >= 40px Banner safe gap and upward drag offset', () => {
    const layout = computeLayout(750, 1334);
    expect(layout.bannerSafeGap).toBeGreaterThanOrEqual(MIN_BANNER_SAFE_GAP);
    expect(layout.traySlotRects.length).toBe(3);

    const slot0 = layout.traySlotRects[0]!;
    expect(hitTestTraySlot({ x: slot0.x + 10, y: slot0.y + 10 }, layout)).toBe(0);

    const dot = getPieceById('dot_1x1');
    const finger = {
      x: layout.boardRect.x + layout.cellSize * 2.5,
      y: layout.boardRect.y + layout.cellSize * 4.5,
    };
    const drag = pointerToBoardAnchor(finger, dot, layout);
    expect(drag.visualCenter.y).toBeLessThan(finger.y - layout.cellSize);

    const core = new GameCore({ seed: 'view-seed' });
    const state = core.startNewGame();
    const vm = buildRenderModel(state, layout);
    expect(vm.cells.length).toBe(BOARD_SIZE * BOARD_SIZE);
    expect(vm.tray.length).toBe(3);
  });

  it('boots createBlockBlastGame via @wxgame/framework App across title & playing screens', () => {
    const game = createBlockBlastGame({ seed: 'game-contract-seed', fresh: true });
    const app = new App({
      game,
      designWidth: 750,
      designHeight: 1334,
      seed: 'game-contract-seed',
    });
    let renderedCmds = 0;
    app.onRender = (model) => {
      renderedCmds = model.commands.length;
    };

    app.startHostDriven();
    app.tick(1 / 60);

    expect(game.activeScreen).toBe('title');
    expect(renderedCmds).toBeGreaterThan(20);

    game.enterPlay();
    app.tick(1 / 60);

    expect(game.activeScreen).toBe('playing');
    expect(renderedCmds).toBeGreaterThan(64);
    expect(game.snapshot.tray.filter((s) => s !== null).length).toBe(3);
    expect(app.services.storage.get('block-blast:run:v1')).toBeTruthy();
    expect(app.services.storage.get('block-blast:save:v1')).toBeNull();

    game.refreshTray();
    expect(game.snapshot.tray.filter((s) => s !== null).length).toBe(3);
    app.dispose();
  });
});

describe('Dual-Axis Haute-Couture Skin System (Board Mat × Block Style)', () => {
  it('resolves all 3x3 mat × block combinations and blocks prototype-chain keys', () => {
    expect(BOARD_MAT_IDS).toEqual(['deep-sea', 'celadon-glaze', 'creamy-wood']);
    expect(BLOCK_STYLE_IDS).toEqual(['jelly', 'celadon', 'wood']);

    for (const matId of BOARD_MAT_IDS) {
      for (const styleId of BLOCK_STYLE_IDS) {
        const theme = resolveSkinTheme(matId, styleId);
        expect(theme.mat.id).toBe(matId);
        expect(theme.blockStyle.id).toBe(styleId);
        expect(theme.palette.pieceColors.length).toBe(8);
      }
    }

    const fallback = resolveSkinTheme('__proto__', 'constructor');
    expect(fallback.mat.id).toBe(DEFAULT_SKIN_SELECTION.matId);
    expect(fallback.blockStyle.id).toBe(DEFAULT_SKIN_SELECTION.blockStyleId);
  });

  it('cycles mat and block styles and persists selection in block-blast:skin:v1', () => {
    const adCalls: string[] = [];
    const game = createBlockBlastGame({
      seed: 'skin-persist-seed',
      fresh: true,
      onRequestRewardedAd: (placement, onGranted) => {
        adCalls.push(placement);
        onGranted();
      },
    });
    const app = new App({
      game,
      designWidth: 750,
      designHeight: 1334,
      seed: 'skin-persist-seed',
    });
    app.startHostDriven();

    expect(game.skinSelection).toEqual(DEFAULT_SKIN_SELECTION);
    expect(game.cycleBoardMat()).toBe('celadon-glaze');
    expect(game.cycleBlockStyle()).toBe('celadon');
    expect(app.services.storage.get('block-blast:skin:v1')).toBe(
      JSON.stringify({ matId: 'celadon-glaze', blockStyleId: 'celadon' }),
    );

    // 账号首局免费换一换不触发激励视频；消耗后第二次才走激励。
    game.enterPlay();
    game.refreshTray();
    expect(adCalls).toEqual([]);
    game.refreshTray();
    expect(adCalls).toEqual(['refresh_tray']);
    app.dispose();
  });
});
