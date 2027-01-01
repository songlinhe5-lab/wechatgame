export const BOARD_SIZE = 8;
export const TRAY_SIZE = 3;
export const SAVE_SCHEMA_VERSION = 2;
export const LEGACY_SAVE_SCHEMA_VERSION = 1;

/** 0 = empty cell; 1..7 = color index mapped by view/palette.ts. */
export type CellValue = number;

export interface GridCoord {
  readonly row: number;
  readonly col: number;
}

export type PieceTier = 'small' | 'medium' | 'large' | 'awkward';

export type PacingPhase = 'opening' | 'flow' | 'rescue' | 'monetize';

export type PowerUpType = 'revive_clear_3x3' | 'refresh_tray';

export interface PieceDef {
  readonly id: string;
  readonly tier: PieceTier;
  readonly colorId: number;
  /** Normalized relative cell offsets with min(row) === 0 and min(col) === 0. */
  readonly cells: readonly GridCoord[];
  readonly rows: number;
  readonly cols: number;
}

export interface TraySlot {
  readonly pieceId: string;
  readonly colorId: number;
}

export interface PlacementPreview {
  readonly valid: boolean;
  readonly anchorRow: number;
  readonly anchorCol: number;
  readonly occupiedCells: readonly GridCoord[];
  readonly willClearRows: readonly number[];
  readonly willClearCols: readonly number[];
}

export interface MoveResult {
  readonly accepted: boolean;
  readonly reason?: 'invalid_slot' | 'invalid_placement' | 'game_over';
  readonly trayIndex: number;
  readonly placedCells: readonly GridCoord[];
  readonly placedColorId: number;
  readonly clearedRows: readonly number[];
  readonly clearedCols: readonly number[];
  readonly clearedCells: readonly GridCoord[];
  readonly scoreDelta: number;
  readonly totalScore: number;
  readonly bestScore: number;
  readonly combo: number;
  readonly streakClearRounds: number;
  readonly pacingPhase: PacingPhase;
  readonly trayRefilled: boolean;
  readonly nextTray: readonly (TraySlot | null)[];
  readonly isGameOver: boolean;
  readonly allClear: boolean;
  readonly brokeRecord: boolean;
}

export interface PowerUpResult {
  readonly applied: boolean;
  readonly type: PowerUpType;
  readonly reason?:
    | 'revive_limit_reached'
    | 'not_game_over'
    | 'game_over'
    | 'refresh_limit_reached';
  readonly clearedCells: readonly GridCoord[];
  readonly nextTray: readonly (TraySlot | null)[];
  readonly isGameOver: boolean;
  readonly revivesUsed: number;
}

export interface GameSaveState {
  readonly version: number;
  readonly board: readonly (readonly CellValue[])[];
  readonly tray: readonly (TraySlot | null)[];
  readonly score: number;
  readonly bestScore: number;
  readonly combo: number;
  readonly streakClearRounds: number;
  readonly round: number;
  readonly movesInCurrentTray: number;
  readonly clearedInCurrentTray: boolean;
  readonly revivesUsed: number;
  readonly maxRevivesPerRun: number;
  readonly isGameOver: boolean;
  readonly pacingPhase: PacingPhase;
  readonly rngState: number;
  readonly runStartBestScore: number;
  readonly refreshesUsedInRun: number;
  readonly rescueBufferPending: number;
  readonly isTutorialRun: boolean;
  readonly tutorialStep: number;
}

export interface ReadonlyRunState {
  readonly score: number;
  readonly bestScore: number;
  readonly runStartBestScore: number;
  readonly combo: number;
  readonly streakClearRounds: number;
  readonly round: number;
  readonly revivesUsed: number;
  readonly maxRevivesPerRun: number;
  readonly refreshesUsedInRun: number;
  readonly isGameOver: boolean;
  readonly pacingPhase: PacingPhase;
  readonly isTutorialRun: boolean;
  readonly tutorialStep: number;
}

export interface GameCoreOptions {
  readonly seed?: string | number;
  readonly bestScore?: number;
  readonly maxRevivesPerRun?: number;
}

export interface IGameCore {
  startNewGame(seed?: string | number): GameSaveState;
  startTutorialGame(seed?: string | number): GameSaveState;
  loadSave(save: GameSaveState): void;
  exportSave(): GameSaveState;
  preview(trayIndex: number, anchorRow: number, anchorCol: number): PlacementPreview;
  placePiece(trayIndex: number, anchorRow: number, anchorCol: number): MoveResult;
  applyPowerUp(type: PowerUpType): PowerUpResult;
  getCell(row: number, col: number): CellValue;
  getTraySlot(index: number): TraySlot | null;
  isSlotPlaceable(index: number): boolean;
  getRunState(): ReadonlyRunState;
  syncBestScore(bestScore: number): void;
}
