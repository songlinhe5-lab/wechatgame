import { createRng, createRngFromState } from '@wxgame/framework';
import type { Rng } from '@wxgame/framework';
import {
  ALL_CLEAR_BONUS,
  BASE_LINE_CLEAR_SCORE,
  DEFAULT_MAX_REVIVES,
  MAX_REFRESH_PER_RUN,
  NEAR_BEST_MIN_SCORE,
  REVIVE_RESCUE_BUFFER_ROUNDS,
} from '../config/tuning.js';
import { BoardModel } from './BoardModel.js';
import { getPieceById } from './PieceCatalog.js';
import { PieceGenerator } from './PieceGenerator.js';
import { TUTORIAL_GUIDE_STEPS, TUTORIAL_INITIAL_BOARD, TUTORIAL_INITIAL_TRAY } from './TutorialPreset.js';
import { BOARD_SIZE, LEGACY_SAVE_SCHEMA_VERSION, SAVE_SCHEMA_VERSION, TRAY_SIZE } from './types.js';
import type {
  CellValue,
  GameCoreOptions,
  GameSaveState,
  IGameCore,
  MoveResult,
  PacingPhase,
  PlacementPreview,
  PowerUpResult,
  PowerUpType,
  ReadonlyRunState,
  TraySlot,
} from './types.js';

const DEFAULT_SEED = 'block-blast-v1';

function nonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

export class GameCore implements IGameCore {
  private board: BoardModel = new BoardModel(BOARD_SIZE);
  private readonly generator = new PieceGenerator();
  private rng: Rng;
  private tray: (TraySlot | null)[] = new Array<TraySlot | null>(TRAY_SIZE).fill(null);
  private score = 0;
  private bestScore = 0;
  private runStartBestScore = 0;
  private combo = 0;
  private streakClearRounds = 0;
  private round = 1;
  private movesInCurrentTray = 0;
  private clearedInCurrentTray = false;
  private revivesUsed = 0;
  private maxRevivesPerRun: number;
  private refreshesUsedInRun = 0;
  private rescueBufferPending = 0;
  private isTutorialRun = false;
  private tutorialStep = 0;
  private isGameOver = false;
  private pacingPhase: PacingPhase = 'opening';
  private trayPlaceableMask = 0;
  private readonly runStateView: {
    score: number;
    bestScore: number;
    runStartBestScore: number;
    combo: number;
    streakClearRounds: number;
    round: number;
    revivesUsed: number;
    maxRevivesPerRun: number;
    refreshesUsedInRun: number;
    isGameOver: boolean;
    pacingPhase: PacingPhase;
    isTutorialRun: boolean;
    tutorialStep: number;
  } = {
    score: 0,
    bestScore: 0,
    runStartBestScore: 0,
    combo: 0,
    streakClearRounds: 0,
    round: 1,
    revivesUsed: 0,
    maxRevivesPerRun: 0,
    refreshesUsedInRun: 0,
    isGameOver: false,
    pacingPhase: 'opening',
    isTutorialRun: false,
    tutorialStep: 0,
  };

  constructor(options: GameCoreOptions = {}) {
    this.rng = createRng(options.seed ?? DEFAULT_SEED);
    this.bestScore = Math.max(0, options.bestScore ?? 0);
    this.maxRevivesPerRun = Math.max(0, options.maxRevivesPerRun ?? DEFAULT_MAX_REVIVES);
    this.syncRunStateView();
  }

  startNewGame(seed?: string | number): GameSaveState {
    if (seed !== undefined) {
      this.rng = createRng(seed);
    }
    this.board.reset();
    this.resetRunCounters();
    this.runStartBestScore = this.bestScore;
    this.isTutorialRun = false;
    this.tutorialStep = 0;

    this.dealNextTray(false);
    return this.exportSave();
  }

  startTutorialGame(seed?: string | number): GameSaveState {
    if (seed !== undefined) {
      this.rng = createRng(seed);
    }
    this.resetRunCounters();
    this.board = BoardModel.fromGrid(TUTORIAL_INITIAL_BOARD);
    this.tray = TUTORIAL_INITIAL_TRAY.slice(0, TRAY_SIZE).map((slot) => ({ ...slot }));
    while (this.tray.length < TRAY_SIZE) this.tray.push(null);
    this.runStartBestScore = this.bestScore;
    this.isTutorialRun = true;
    this.tutorialStep = 0;
    this.pacingPhase = 'opening';
    this.refreshPlaceableMask();
    this.isGameOver = this.trayPlaceableMask === 0;
    this.syncRunStateView();
    return this.exportSave();
  }

  loadSave(save: GameSaveState): void {
    if (save.version !== SAVE_SCHEMA_VERSION && save.version !== LEGACY_SAVE_SCHEMA_VERSION) {
      throw new Error(`Unsupported save version: ${save.version}`);
    }
    const legacy = save.version === LEGACY_SAVE_SCHEMA_VERSION;
    const opt = save as Partial<GameSaveState>;
    this.board = BoardModel.fromGrid(save.board);
    this.tray = save.tray.slice(0, TRAY_SIZE).map((slot) => (slot ? { ...slot } : null));
    while (this.tray.length < TRAY_SIZE) this.tray.push(null);

    this.score = save.score;
    this.bestScore = Math.max(this.bestScore, save.bestScore);
    this.combo = save.combo;
    this.streakClearRounds = save.streakClearRounds;
    this.round = save.round;
    this.movesInCurrentTray = save.movesInCurrentTray;
    this.clearedInCurrentTray = save.clearedInCurrentTray;
    this.revivesUsed = save.revivesUsed;
    this.maxRevivesPerRun = save.maxRevivesPerRun;
    this.isGameOver = save.isGameOver;
    this.pacingPhase = save.pacingPhase;
    this.rng = createRngFromState(save.rngState);
    this.runStartBestScore = legacy
      ? Math.max(0, save.bestScore)
      : nonNegativeInt(opt.runStartBestScore, Math.max(0, save.bestScore));
    this.refreshesUsedInRun = nonNegativeInt(opt.refreshesUsedInRun, 0);
    this.rescueBufferPending = nonNegativeInt(opt.rescueBufferPending, 0);
    this.isTutorialRun = typeof opt.isTutorialRun === 'boolean' ? opt.isTutorialRun : false;
    this.tutorialStep = nonNegativeInt(opt.tutorialStep, 0);
    this.refreshPlaceableMask();
    this.syncRunStateView();
  }

  exportSave(): GameSaveState {
    return {
      version: SAVE_SCHEMA_VERSION,
      board: this.board.toGrid(),
      tray: this.tray.map((slot) => (slot ? { ...slot } : null)),
      score: this.score,
      bestScore: this.bestScore,
      combo: this.combo,
      streakClearRounds: this.streakClearRounds,
      round: this.round,
      movesInCurrentTray: this.movesInCurrentTray,
      clearedInCurrentTray: this.clearedInCurrentTray,
      revivesUsed: this.revivesUsed,
      maxRevivesPerRun: this.maxRevivesPerRun,
      isGameOver: this.isGameOver,
      pacingPhase: this.pacingPhase,
      rngState: this.rng.state,
      runStartBestScore: this.runStartBestScore,
      refreshesUsedInRun: this.refreshesUsedInRun,
      rescueBufferPending: this.rescueBufferPending,
      isTutorialRun: this.isTutorialRun,
      tutorialStep: this.tutorialStep,
    };
  }

  preview(trayIndex: number, anchorRow: number, anchorCol: number): PlacementPreview {
    const slot = this.tray[trayIndex];
    if (this.isGameOver || !slot) {
      return {
        valid: false,
        anchorRow,
        anchorCol,
        occupiedCells: [],
        willClearRows: [],
        willClearCols: [],
      };
    }
    const piece = getPieceById(slot.pieceId);
    return this.board.previewPlacement(piece, anchorRow, anchorCol);
  }

  placePiece(trayIndex: number, anchorRow: number, anchorCol: number): MoveResult {
    if (this.isGameOver) {
      return this.rejectedMove(trayIndex, 'game_over');
    }
    const slot = this.tray[trayIndex];
    if (!slot) {
      return this.rejectedMove(trayIndex, 'invalid_slot');
    }
    const piece = getPieceById(slot.pieceId);
    if (!this.board.canPlace(piece, anchorRow, anchorCol)) {
      return this.rejectedMove(trayIndex, 'invalid_placement');
    }

    const outcome = this.board.place(piece, anchorRow, anchorCol, slot.colorId);
    this.tray[trayIndex] = null;
    this.movesInCurrentTray += 1;

    const linesCleared = outcome.clearedRows.length + outcome.clearedCols.length;
    if (linesCleared > 0) {
      this.combo += 1;
      this.clearedInCurrentTray = true;
    }

    const allClear =
      linesCleared > 0 && this.board.getEmptyCount() === BOARD_SIZE * BOARD_SIZE;
    const placementScore = outcome.placedCells.length;
    const clearScore =
      linesCleared > 0
        ? linesCleared * BASE_LINE_CLEAR_SCORE * linesCleared * Math.max(1, this.combo)
        : 0;
    const bonusScore = allClear ? ALL_CLEAR_BONUS : 0;
    const scoreDelta = placementScore + clearScore + bonusScore;
    const prevScore = this.score;
    this.score += scoreDelta;
    const brokeRecord =
      prevScore <= this.runStartBestScore &&
      this.score > this.runStartBestScore &&
      this.runStartBestScore >= NEAR_BEST_MIN_SCORE;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

    this.advanceTutorial(trayIndex, piece.id, anchorRow, anchorCol);

    let trayRefilled = false;
    if (this.tray.every((item) => item === null)) {
      if (this.clearedInCurrentTray) {
        this.streakClearRounds += 1;
      } else {
        this.combo = 0;
        this.streakClearRounds = 0;
      }
      this.round += 1;
      this.movesInCurrentTray = 0;
      this.clearedInCurrentTray = false;
      this.dealNextTray(false);
      trayRefilled = true;
    } else {
      this.refreshPlaceableMask();
      this.isGameOver = this.trayPlaceableMask === 0;
    }
    this.syncRunStateView();

    return {
      accepted: true,
      trayIndex,
      placedCells: outcome.placedCells,
      placedColorId: slot.colorId,
      clearedRows: outcome.clearedRows,
      clearedCols: outcome.clearedCols,
      clearedCells: outcome.clearedCells,
      scoreDelta,
      totalScore: this.score,
      bestScore: this.bestScore,
      combo: this.combo,
      streakClearRounds: this.streakClearRounds,
      pacingPhase: this.pacingPhase,
      trayRefilled,
      nextTray: this.tray.map((item) => (item ? { ...item } : null)),
      isGameOver: this.isGameOver,
      allClear,
      brokeRecord,
    };
  }

  applyPowerUp(type: PowerUpType): PowerUpResult {
    if (type === 'revive_clear_3x3') {
      if (!this.isGameOver) {
        return this.rejectedPowerUp(type, 'not_game_over');
      }
      if (this.revivesUsed >= this.maxRevivesPerRun) {
        return this.rejectedPowerUp(type, 'revive_limit_reached');
      }
      const clearedCells = this.board.clearCenter3x3();
      this.revivesUsed += 1;
      this.isGameOver = false;
      this.movesInCurrentTray = 0;
      this.rescueBufferPending = REVIVE_RESCUE_BUFFER_ROUNDS;
      this.dealNextTray(true);
      return {
        applied: true,
        type,
        clearedCells,
        nextTray: this.tray.map((item) => (item ? { ...item } : null)),
        isGameOver: this.isGameOver,
        revivesUsed: this.revivesUsed,
      };
    }

    // refresh_tray: 仅对局中可用，死局禁用，单局有硬上限。
    if (this.isGameOver) {
      return this.rejectedPowerUp(type, 'game_over');
    }
    if (this.refreshesUsedInRun >= MAX_REFRESH_PER_RUN) {
      return this.rejectedPowerUp(type, 'refresh_limit_reached');
    }
    this.refreshesUsedInRun += 1;
    this.movesInCurrentTray = 0;
    this.dealNextTray(true);
    return {
      applied: true,
      type,
      clearedCells: [],
      nextTray: this.tray.map((item) => (item ? { ...item } : null)),
      isGameOver: this.isGameOver,
      revivesUsed: this.revivesUsed,
    };
  }

  getCell(row: number, col: number): CellValue {
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return 0;
    return this.board.get(row, col);
  }

  getTraySlot(index: number): TraySlot | null {
    if (!Number.isInteger(index) || index < 0 || index >= TRAY_SIZE) return null;
    return this.tray[index] ?? null;
  }

  isSlotPlaceable(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= TRAY_SIZE) return false;
    return (this.trayPlaceableMask & (1 << index)) !== 0;
  }

  getRunState(): ReadonlyRunState {
    return this.runStateView;
  }

  syncBestScore(bestScore: number): void {
    this.bestScore = Math.max(this.bestScore, Math.max(0, Math.floor(bestScore)));
    this.syncRunStateView();
  }

  private resetRunCounters(): void {
    this.score = 0;
    this.combo = 0;
    this.streakClearRounds = 0;
    this.round = 1;
    this.movesInCurrentTray = 0;
    this.clearedInCurrentTray = false;
    this.revivesUsed = 0;
    this.refreshesUsedInRun = 0;
    this.rescueBufferPending = 0;
    this.isGameOver = false;
    this.pacingPhase = 'opening';
  }

  private advanceTutorial(
    trayIndex: number,
    pieceId: string,
    anchorRow: number,
    anchorCol: number,
  ): void {
    if (!this.isTutorialRun) return;
    const step = TUTORIAL_GUIDE_STEPS[this.tutorialStep];
    if (
      step &&
      step.trayIndex === trayIndex &&
      step.pieceId === pieceId &&
      step.targetRow === anchorRow &&
      step.targetCol === anchorCol
    ) {
      this.tutorialStep += 1;
      return;
    }
    this.isTutorialRun = false;
    this.tutorialStep = TUTORIAL_GUIDE_STEPS.length;
  }

  private dealNextTray(forceSafetyNet: boolean): void {
    const deal = this.generator.dealTray(
      this.board,
      {
        round: this.round,
        emptyRatio: this.board.getEmptyRatio(),
        streakClearRounds: this.streakClearRounds,
        score: this.score,
        bestScore: this.bestScore,
        runStartBestScore: this.runStartBestScore,
        rescueBufferPending: this.rescueBufferPending,
      },
      this.rng,
      forceSafetyNet,
    );
    this.pacingPhase = deal.phase;
    this.tray = deal.tray.map((slot) => ({ ...slot }));
    while (this.tray.length < TRAY_SIZE) this.tray.push(null);
    if (!forceSafetyNet && this.rescueBufferPending > 0) {
      this.rescueBufferPending -= 1;
    }
    this.refreshPlaceableMask();
    this.isGameOver = this.trayPlaceableMask === 0;
    this.syncRunStateView();
  }

  private refreshPlaceableMask(): void {
    let mask = 0;
    for (let i = 0; i < TRAY_SIZE; i++) {
      const slot = this.tray[i];
      if (!slot) continue;
      if (this.board.canPlaceAnywhere(getPieceById(slot.pieceId))) {
        mask |= 1 << i;
      }
    }
    this.trayPlaceableMask = mask;
  }

  private syncRunStateView(): void {
    const view = this.runStateView;
    view.score = this.score;
    view.bestScore = this.bestScore;
    view.runStartBestScore = this.runStartBestScore;
    view.combo = this.combo;
    view.streakClearRounds = this.streakClearRounds;
    view.round = this.round;
    view.revivesUsed = this.revivesUsed;
    view.maxRevivesPerRun = this.maxRevivesPerRun;
    view.refreshesUsedInRun = this.refreshesUsedInRun;
    view.isGameOver = this.isGameOver;
    view.pacingPhase = this.pacingPhase;
    view.isTutorialRun = this.isTutorialRun;
    view.tutorialStep = this.tutorialStep;
  }

  private rejectedMove(
    trayIndex: number,
    reason: 'invalid_slot' | 'invalid_placement' | 'game_over',
  ): MoveResult {
    return {
      accepted: false,
      reason,
      trayIndex,
      placedCells: [],
      placedColorId: 0,
      clearedRows: [],
      clearedCols: [],
      clearedCells: [],
      scoreDelta: 0,
      totalScore: this.score,
      bestScore: this.bestScore,
      combo: this.combo,
      streakClearRounds: this.streakClearRounds,
      pacingPhase: this.pacingPhase,
      trayRefilled: false,
      nextTray: this.tray.map((item) => (item ? { ...item } : null)),
      isGameOver: this.isGameOver,
      allClear: false,
      brokeRecord: false,
    };
  }

  private rejectedPowerUp(
    type: PowerUpType,
    reason: 'revive_limit_reached' | 'not_game_over' | 'game_over' | 'refresh_limit_reached',
  ): PowerUpResult {
    return {
      applied: false,
      type,
      reason,
      clearedCells: [],
      nextTray: this.tray.map((item) => (item ? { ...item } : null)),
      isGameOver: this.isGameOver,
      revivesUsed: this.revivesUsed,
    };
  }
}
