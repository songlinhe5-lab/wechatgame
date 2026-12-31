import { createRng, createRngFromState } from '@wxgame/framework';
import type { Rng } from '@wxgame/framework';
import { BASE_LINE_CLEAR_SCORE, DEFAULT_MAX_REVIVES } from '../config/tuning.js';
import { BoardModel } from './BoardModel.js';
import { getPieceById } from './PieceCatalog.js';
import { PieceGenerator } from './PieceGenerator.js';
import { BOARD_SIZE, SAVE_SCHEMA_VERSION, TRAY_SIZE } from './types.js';
import type {
  GameCoreOptions,
  GameSaveState,
  IGameCore,
  MoveResult,
  PacingPhase,
  PlacementPreview,
  PowerUpResult,
  PowerUpType,
  TraySlot,
} from './types.js';

const DEFAULT_SEED = 'block-blast-v1';

export class GameCore implements IGameCore {
  private board: BoardModel = new BoardModel(BOARD_SIZE);
  private readonly generator = new PieceGenerator();
  private rng: Rng;
  private tray: (TraySlot | null)[] = new Array<TraySlot | null>(TRAY_SIZE).fill(null);
  private score = 0;
  private bestScore = 0;
  private combo = 0;
  private streakClearRounds = 0;
  private round = 1;
  private movesInCurrentTray = 0;
  private clearedInCurrentTray = false;
  private revivesUsed = 0;
  private maxRevivesPerRun: number;
  private isGameOver = false;
  private pacingPhase: PacingPhase = 'opening';

  constructor(options: GameCoreOptions = {}) {
    this.rng = createRng(options.seed ?? DEFAULT_SEED);
    this.bestScore = Math.max(0, options.bestScore ?? 0);
    this.maxRevivesPerRun = Math.max(0, options.maxRevivesPerRun ?? DEFAULT_MAX_REVIVES);
  }

  startNewGame(seed?: string | number): GameSaveState {
    if (seed !== undefined) {
      this.rng = createRng(seed);
    }
    this.board.reset();
    this.score = 0;
    this.combo = 0;
    this.streakClearRounds = 0;
    this.round = 1;
    this.movesInCurrentTray = 0;
    this.clearedInCurrentTray = false;
    this.revivesUsed = 0;
    this.isGameOver = false;

    this.dealNextTray(false);
    return this.exportSave();
  }

  loadSave(save: GameSaveState): void {
    if (save.version !== SAVE_SCHEMA_VERSION) {
      throw new Error(`Unsupported save version: ${save.version}`);
    }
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

    const placementScore = outcome.placedCells.length;
    const clearScore =
      linesCleared > 0
        ? linesCleared * BASE_LINE_CLEAR_SCORE * linesCleared * Math.max(1, this.combo)
        : 0;
    const scoreDelta = placementScore + clearScore;
    this.score += scoreDelta;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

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
      this.isGameOver = !this.hasAnyValidMove();
    }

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
    };
  }

  applyPowerUp(type: PowerUpType): PowerUpResult {
    if (type === 'revive_clear_3x3') {
      if (!this.isGameOver) {
        return {
          applied: false,
          type,
          reason: 'not_game_over',
          clearedCells: [],
          nextTray: this.tray.map((item) => (item ? { ...item } : null)),
          isGameOver: this.isGameOver,
          revivesUsed: this.revivesUsed,
        };
      }
      if (this.revivesUsed >= this.maxRevivesPerRun) {
        return {
          applied: false,
          type,
          reason: 'revive_limit_reached',
          clearedCells: [],
          nextTray: this.tray.map((item) => (item ? { ...item } : null)),
          isGameOver: this.isGameOver,
          revivesUsed: this.revivesUsed,
        };
      }
      const clearedCells = this.board.clearCenter3x3();
      this.revivesUsed += 1;
      this.isGameOver = false;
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

    // refresh_tray: replace tray with guaranteed playable pieces.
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

  private dealNextTray(forceSafetyNet: boolean): void {
    const deal = this.generator.dealTray(
      this.board,
      {
        round: this.round,
        emptyRatio: this.board.getEmptyRatio(),
        streakClearRounds: this.streakClearRounds,
        score: this.score,
        bestScore: this.bestScore,
      },
      this.rng,
      forceSafetyNet,
    );
    this.pacingPhase = deal.phase;
    this.tray = deal.tray.map((slot) => ({ ...slot }));
    this.isGameOver = !this.hasAnyValidMove();
  }

  private hasAnyValidMove(): boolean {
    for (let i = 0; i < this.tray.length; i++) {
      const slot = this.tray[i];
      if (!slot) continue;
      const piece = getPieceById(slot.pieceId);
      if (this.board.canPlaceAnywhere(piece)) return true;
    }
    return false;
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
    };
  }
}
