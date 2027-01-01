import { describe, expect, it } from 'vitest';
import type { Rng } from '@wxgame/framework';
import {
  BOARD_SIZE,
  BoardModel,
  GameCore,
  LEGACY_SAVE_SCHEMA_VERSION,
  MAX_REFRESH_PER_RUN,
  NEAR_BEST_MIN_SCORE,
  OPENING_EMPTY_THRESHOLD,
  PieceGenerator,
  RESCUE_EMPTY_THRESHOLD,
  REVIVE_RESCUE_BUFFER_ROUNDS,
  SAVE_SCHEMA_VERSION,
  TUTORIAL_GUIDE_STEPS,
  TUTORIAL_INITIAL_BOARD,
  TUTORIAL_INITIAL_TRAY,
  determinePacingPhase,
  getPieceById,
} from '../src/index.js';
import type { GameSaveState } from '../src/index.js';

function emptyBoard(): number[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => 0));
}

function fullBoard(): number[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => 1));
}

function fixedRng(boolResult: boolean): Rng {
  const rng: Rng = {
    next: () => 0,
    float: (min) => min,
    int: (min) => min,
    bool: () => boolResult,
    pick: (items) => items[0]!,
    shuffle: (items) => items,
    fork: () => fixedRng(boolResult),
    state: 1,
  };
  return rng;
}

describe('TutorialPreset 17-cell board & guide table', () => {
  it('locks the 8x8 board geometry (17 filled cells) and the fixed first tray', () => {
    expect(TUTORIAL_INITIAL_BOARD.length).toBe(BOARD_SIZE);
    let filled = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      const row = TUTORIAL_INITIAL_BOARD[r]!;
      expect(row.length).toBe(BOARD_SIZE);
      for (let c = 0; c < BOARD_SIZE; c++) {
        let expected = 0;
        if (r === 2 && [0, 1, 5, 6, 7].includes(c)) expected = 4;
        if ((r === 4 || r === 5) && [0, 1, 2, 5, 6, 7].includes(c)) expected = 5;
        expect(row[c]).toBe(expected);
        if (expected > 0) filled += 1;
      }
    }
    expect(filled).toBe(17);
    expect(TUTORIAL_INITIAL_BOARD[2]![2]).toBe(0);
    expect(TUTORIAL_INITIAL_BOARD[4]![3]).toBe(0);
    expect(TUTORIAL_INITIAL_BOARD[5]![4]).toBe(0);

    expect(TUTORIAL_INITIAL_TRAY).toEqual([
      { pieceId: 'bar_1x3', colorId: 4 },
      { pieceId: 'sq_2x2', colorId: 5 },
      { pieceId: 'bar_1x2', colorId: 2 },
    ]);
    expect(TUTORIAL_GUIDE_STEPS).toEqual([
      { trayIndex: 0, pieceId: 'bar_1x3', targetRow: 2, targetCol: 2 },
      { trayIndex: 1, pieceId: 'sq_2x2', targetRow: 4, targetCol: 3 },
    ]);
  });

  it('plays the guided path: +13 then +284 all-clear (297 total) then free +2 (299)', () => {
    const core = new GameCore({ seed: 'tutorial-main' });
    const initial = core.startTutorialGame();
    expect(initial.version).toBe(SAVE_SCHEMA_VERSION);
    expect(initial.runStartBestScore).toBe(0);
    expect(initial.isTutorialRun).toBe(true);
    expect(initial.tutorialStep).toBe(0);
    expect(initial.tray).toEqual(TUTORIAL_INITIAL_TRAY);
    expect(core.getCell(2, 0)).toBe(4);
    expect(core.getCell(4, 2)).toBe(5);
    expect(core.isSlotPlaceable(0)).toBe(true);
    expect(core.isSlotPlaceable(1)).toBe(true);
    expect(core.isSlotPlaceable(2)).toBe(true);

    const step0 = core.placePiece(0, 2, 2);
    expect(step0.accepted).toBe(true);
    expect(step0.clearedRows).toEqual([2]);
    expect(step0.scoreDelta).toBe(13);
    expect(step0.totalScore).toBe(13);
    expect(step0.combo).toBe(1);
    expect(step0.allClear).toBe(false);
    expect(step0.brokeRecord).toBe(false);
    expect(step0.isGameOver).toBe(false);
    expect(core.getRunState().tutorialStep).toBe(1);
    expect(core.getRunState().isTutorialRun).toBe(true);

    const step1 = core.placePiece(1, 4, 3);
    expect(step1.accepted).toBe(true);
    expect(step1.clearedRows).toEqual([4, 5]);
    expect(step1.scoreDelta).toBe(284);
    expect(step1.totalScore).toBe(297);
    expect(step1.combo).toBe(2);
    expect(step1.allClear).toBe(true);
    expect(step1.pacingPhase).toBe('opening');
    expect(core.getRunState().tutorialStep).toBe(TUTORIAL_GUIDE_STEPS.length);
    expect(core.getRunState().isTutorialRun).toBe(true);

    const step2 = core.placePiece(2, 0, 0);
    expect(step2.accepted).toBe(true);
    expect(step2.scoreDelta).toBe(2);
    expect(step2.totalScore).toBe(299);
    expect(step2.trayRefilled).toBe(true);
    const run = core.getRunState();
    expect(run.isTutorialRun).toBe(false);
    expect(run.tutorialStep).toBe(TUTORIAL_GUIDE_STEPS.length);
    expect(run.round).toBe(2);
  });

  it('downgrades immediately when the player deviates from the guide anchor', () => {
    const core = new GameCore({ seed: 'tutorial-deviate' });
    core.startTutorialGame();
    const move = core.placePiece(0, 0, 0);
    expect(move.accepted).toBe(true);
    expect(move.scoreDelta).toBe(3);
    const run = core.getRunState();
    expect(run.isTutorialRun).toBe(false);
    expect(run.tutorialStep).toBe(TUTORIAL_GUIDE_STEPS.length);
    expect(run.isGameOver).toBe(false);
    const next = core.placePiece(1, 4, 3);
    expect(next.accepted).toBe(true);
  });
});

describe('PieceGenerator pacing fixes & flow double-clear preference', () => {
  it('keeps fresh runs out of monetize and gates ratio by NEAR_BEST_MIN_SCORE', () => {
    const base = { round: 3, emptyRatio: 0.9, streakClearRounds: 0, score: 200 };
    // 局内 bestScore 暴涨不得触发 monetize（runStartBestScore 已锁定为 0）
    expect(determinePacingPhase({ ...base, bestScore: 5000, runStartBestScore: 0 })).toBe('opening');
    // runStartBestScore 低于 NEAR_BEST_MIN_SCORE 时比例分支不触发
    expect(determinePacingPhase({ ...base, round: 4, score: 299, bestScore: 299, runStartBestScore: 299 }))
      .toBe('opening');
    // 历史最高分 ≥ 门槛且达 85% 触发 monetize
    expect(determinePacingPhase({ ...base, round: 4, score: 425, bestScore: 500, runStartBestScore: 500 }))
      .toBe('monetize');
    // 轮次阈值触发 monetize
    expect(determinePacingPhase({ ...base, round: 22, score: 10, bestScore: 0 })).toBe('monetize');
    expect(NEAR_BEST_MIN_SCORE).toBeGreaterThan(0);
  });

  it('prioritizes rescueBufferPending over monetize', () => {
    const base = {
      round: 25,
      emptyRatio: 0.9,
      streakClearRounds: 5,
      score: 1000,
      bestScore: 500,
      runStartBestScore: 500,
    };
    expect(determinePacingPhase({ ...base, rescueBufferPending: 1 })).toBe('rescue');
    expect(determinePacingPhase({ ...base, rescueBufferPending: 0 })).toBe('monetize');
  });

  it('prefers double-clear helper in flow phase by FLOW_DOUBLE_CLEAR_PROB', () => {
    const board = new BoardModel(BOARD_SIZE);
    for (let c = 0; c < BOARD_SIZE - 1; c++) {
      board.set(0, c, 1);
      board.set(1, c, 1);
    }
    for (let c = 0; c < BOARD_SIZE; c++) {
      board.set(6, c, 1);
      board.set(7, c, 1);
    }
    const ctx = {
      round: 10,
      emptyRatio: board.getEmptyRatio(),
      streakClearRounds: 2,
      score: 100,
      bestScore: 0,
      runStartBestScore: 0,
    };
    expect(ctx.emptyRatio).toBeGreaterThanOrEqual(RESCUE_EMPTY_THRESHOLD);
    expect(ctx.emptyRatio).toBeLessThanOrEqual(OPENING_EMPTY_THRESHOLD);

    const gen = new PieceGenerator();
    const doubleDeal = gen.dealTray(board, ctx, fixedRng(true));
    expect(doubleDeal.phase).toBe('flow');
    const doublePiece = getPieceById(doubleDeal.tray[0]!.pieceId);
    expect(board.bestClearPotential(doublePiece)).toBeGreaterThanOrEqual(2);

    const singleDeal = gen.dealTray(board, ctx, fixedRng(false));
    expect(singleDeal.phase).toBe('flow');
    const singlePiece = getPieceById(singleDeal.tray[0]!.pieceId);
    expect(board.bestClearPotential(singlePiece)).toBe(1);
  });
});

describe('GameCore power-up guards, revive buffer & read-only accessors', () => {
  it('rejects refresh_tray on game over and at MAX_REFRESH_PER_RUN', () => {
    const core = new GameCore({ seed: 'refresh-guard', maxRevivesPerRun: 1 });
    core.startNewGame();
    for (let i = 0; i < MAX_REFRESH_PER_RUN; i++) {
      const ok = core.applyPowerUp('refresh_tray');
      expect(ok.applied).toBe(true);
      expect(core.getRunState().refreshesUsedInRun).toBe(i + 1);
    }
    const over = core.applyPowerUp('refresh_tray');
    expect(over.applied).toBe(false);
    expect(over.reason).toBe('refresh_limit_reached');

    const save = core.exportSave();
    core.loadSave({ ...save, board: fullBoard(), isGameOver: true });
    const dead = core.applyPowerUp('refresh_tray');
    expect(dead.applied).toBe(false);
    expect(dead.reason).toBe('game_over');
  });

  it('guards revive boundaries and consumes the rescue buffer on the next natural deal', () => {
    const core = new GameCore({ seed: 'revive-guard', maxRevivesPerRun: 1 });
    core.startNewGame();
    const notDead = core.applyPowerUp('revive_clear_3x3');
    expect(notDead.applied).toBe(false);
    expect(notDead.reason).toBe('not_game_over');

    const save = core.exportSave();
    core.loadSave({ ...save, board: fullBoard(), isGameOver: true });
    const revived = core.applyPowerUp('revive_clear_3x3');
    expect(revived.applied).toBe(true);
    expect(revived.clearedCells.length).toBe(9);
    expect(revived.isGameOver).toBe(false);
    expect(core.getRunState().pacingPhase).toBe('rescue');
    expect(core.exportSave().rescueBufferPending).toBe(REVIVE_RESCUE_BUFFER_ROUNDS);

    // Exhausted revive quota rejects a second revive.
    const deadAgain = core.exportSave();
    core.loadSave({ ...deadAgain, board: fullBoard(), isGameOver: true });
    const limited = core.applyPowerUp('revive_clear_3x3');
    expect(limited.applied).toBe(false);
    expect(limited.reason).toBe('revive_limit_reached');

    // Next natural deal consumes rescueBufferPending and stays in rescue (even at 85%+ best).
    core.loadSave({
      ...core.exportSave(),
      board: emptyBoard(),
      tray: [
        { pieceId: 'dot_1x1', colorId: 1 },
        { pieceId: 'dot_1x1', colorId: 1 },
        { pieceId: 'dot_1x1', colorId: 1 },
      ],
      isGameOver: false,
      rescueBufferPending: 1,
      round: 6,
      combo: 0,
      streakClearRounds: 0,
      score: 1000,
      runStartBestScore: 500,
    });
    expect(core.placePiece(0, 0, 0).accepted).toBe(true);
    expect(core.placePiece(1, 0, 1).accepted).toBe(true);
    const third = core.placePiece(2, 0, 2);
    expect(third.accepted).toBe(true);
    expect(third.trayRefilled).toBe(true);
    expect(third.pacingPhase).toBe('rescue');
    expect(core.exportSave().rescueBufferPending).toBe(0);
  });

  it('migrates v1 saves losslessly to v2 and rejects unknown versions', () => {
    const core = new GameCore({ seed: 'legacy-source' });
    core.startNewGame();
    const v2 = core.exportSave();
    const v1 = {
      version: LEGACY_SAVE_SCHEMA_VERSION,
      board: v2.board,
      tray: v2.tray,
      score: v2.score,
      bestScore: v2.bestScore,
      combo: v2.combo,
      streakClearRounds: v2.streakClearRounds,
      round: v2.round,
      movesInCurrentTray: v2.movesInCurrentTray,
      clearedInCurrentTray: v2.clearedInCurrentTray,
      revivesUsed: v2.revivesUsed,
      maxRevivesPerRun: v2.maxRevivesPerRun,
      isGameOver: v2.isGameOver,
      pacingPhase: v2.pacingPhase,
      rngState: v2.rngState,
    };
    const restored = new GameCore();
    restored.loadSave(v1 as unknown as GameSaveState);
    const migrated = restored.exportSave();
    expect(migrated.version).toBe(SAVE_SCHEMA_VERSION);
    expect(migrated.board).toEqual(v2.board);
    expect(migrated.tray).toEqual(v2.tray);
    expect(migrated.score).toBe(v2.score);
    expect(migrated.rngState).toBe(v2.rngState);
    expect(migrated.runStartBestScore).toBe(v2.bestScore);
    expect(migrated.refreshesUsedInRun).toBe(0);
    expect(migrated.rescueBufferPending).toBe(0);
    expect(migrated.isTutorialRun).toBe(false);
    expect(migrated.tutorialStep).toBe(0);

    expect(() => restored.loadSave({ ...v2, version: 99 })).toThrow();
  });

  it('flags brokeRecord once past runStartBestScore with NEAR_BEST_MIN_SCORE gate', () => {
    const core = new GameCore({ seed: 'record-seed', bestScore: 300 });
    core.startNewGame();
    expect(core.getRunState().runStartBestScore).toBe(300);
    const save = core.exportSave();
    const rowBoard = emptyBoard();
    for (let c = 0; c < BOARD_SIZE - 1; c++) rowBoard[0]![c] = 1;
    rowBoard[7]![7] = 1;
    const tray = [
      { pieceId: 'dot_1x1', colorId: 1 },
      { pieceId: 'bar_1x2', colorId: 2 },
      { pieceId: 'dot_1x1', colorId: 1 },
    ];
    core.loadSave({
      ...save,
      board: rowBoard,
      score: 295,
      runStartBestScore: 300,
      combo: 0,
      clearedInCurrentTray: false,
      tray,
      isGameOver: false,
    });
    const first = core.placePiece(0, 0, 7);
    expect(first.scoreDelta).toBe(11);
    expect(first.totalScore).toBe(306);
    expect(first.brokeRecord).toBe(true);
    const second = core.placePiece(1, 1, 0);
    expect(second.brokeRecord).toBe(false);

    const low = new GameCore({ seed: 'record-low', bestScore: 100 });
    low.startNewGame();
    const lowSave = low.exportSave();
    low.loadSave({
      ...lowSave,
      board: rowBoard,
      score: 95,
      runStartBestScore: 100,
      combo: 0,
      clearedInCurrentTray: false,
      tray,
      isGameOver: false,
    });
    const lowMove = low.placePiece(0, 0, 7);
    expect(lowMove.totalScore).toBeGreaterThan(100);
    expect(lowMove.brokeRecord).toBe(false);
  });

  it('exposes shared zero-copy read-only accessors with bounds guards', () => {
    const core = new GameCore({ seed: 'accessor-seed' });
    core.startNewGame();
    expect(core.getRunState()).toBe(core.getRunState());
    expect(core.getCell(-1, 0)).toBe(0);
    expect(core.getCell(0, 8)).toBe(0);
    expect(core.getCell(8, 8)).toBe(0);
    expect(core.getCell(0, 0)).toBe(core.exportSave().board[0]![0]);
    expect(core.getTraySlot(-1)).toBeNull();
    expect(core.getTraySlot(3)).toBeNull();
    expect(core.getTraySlot(1.5)).toBeNull();
    expect(core.isSlotPlaceable(-1)).toBe(false);
    expect(core.isSlotPlaceable(3)).toBe(false);
    expect(core.getTraySlot(0)).toEqual(core.exportSave().tray[0]);

    const save = core.exportSave();
    core.loadSave({ ...save, board: fullBoard(), isGameOver: true });
    expect(core.isSlotPlaceable(0)).toBe(false);
    expect(core.isSlotPlaceable(1)).toBe(false);
    expect(core.isSlotPlaceable(2)).toBe(false);
  });
});
