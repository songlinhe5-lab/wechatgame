import { BOARD_SIZE } from './types.js';
import type { CellValue, GridCoord, PieceDef, PlacementPreview } from './types.js';

export interface PlaceOutcome {
  readonly placedCells: readonly GridCoord[];
  readonly clearedRows: readonly number[];
  readonly clearedCols: readonly number[];
  readonly clearedCells: readonly GridCoord[];
}

export class BoardModel {
  readonly size: number;
  private readonly cells: CellValue[];

  constructor(size: number = BOARD_SIZE, initial?: readonly CellValue[]) {
    this.size = size;
    this.cells = new Array<CellValue>(size * size).fill(0);
    if (initial) {
      if (initial.length !== this.cells.length) {
        throw new Error(`BoardModel expects ${this.cells.length} cells, got ${initial.length}`);
      }
      for (let i = 0; i < initial.length; i++) {
        this.cells[i] = initial[i]!;
      }
    }
  }

  static fromGrid(grid: readonly (readonly CellValue[])[]): BoardModel {
    const size = grid.length;
    const flat: CellValue[] = new Array<CellValue>(size * size).fill(0);
    for (let r = 0; r < size; r++) {
      const row = grid[r];
      if (!row || row.length !== size) {
        throw new Error(`Invalid board row ${r}: expected length ${size}`);
      }
      for (let c = 0; c < size; c++) {
        flat[r * size + c] = row[c]!;
      }
    }
    return new BoardModel(size, flat);
  }

  clone(): BoardModel {
    return new BoardModel(this.size, this.cells);
  }

  reset(): void {
    this.cells.fill(0);
  }

  get(row: number, col: number): CellValue {
    return this.cells[row * this.size + col] ?? 0;
  }

  set(row: number, col: number, value: CellValue): void {
    if (row < 0 || row >= this.size || col < 0 || col >= this.size) return;
    this.cells[row * this.size + col] = value;
  }

  toGrid(): CellValue[][] {
    const rows: CellValue[][] = [];
    for (let r = 0; r < this.size; r++) {
      const start = r * this.size;
      rows.push(this.cells.slice(start, start + this.size));
    }
    return rows;
  }

  getEmptyCount(): number {
    let empty = 0;
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] === 0) empty++;
    }
    return empty;
  }

  getEmptyRatio(): number {
    return this.getEmptyCount() / this.cells.length;
  }

  canPlace(piece: PieceDef, anchorRow: number, anchorCol: number): boolean {
    if (!Number.isInteger(anchorRow) || !Number.isInteger(anchorCol)) return false;
    for (let i = 0; i < piece.cells.length; i++) {
      const cell = piece.cells[i]!;
      const r = anchorRow + cell.row;
      const c = anchorCol + cell.col;
      if (r < 0 || r >= this.size || c < 0 || c >= this.size) return false;
      if (this.cells[r * this.size + c] !== 0) return false;
    }
    return true;
  }

  previewPlacement(piece: PieceDef, anchorRow: number, anchorCol: number): PlacementPreview {
    if (!this.canPlace(piece, anchorRow, anchorCol)) {
      return {
        valid: false,
        anchorRow,
        anchorCol,
        occupiedCells: [],
        willClearRows: [],
        willClearCols: [],
      };
    }

    const occupiedCells: GridCoord[] = [];
    const addedRowCount = new Array<number>(this.size).fill(0);
    const addedColCount = new Array<number>(this.size).fill(0);

    for (let i = 0; i < piece.cells.length; i++) {
      const cell = piece.cells[i]!;
      const r = anchorRow + cell.row;
      const c = anchorCol + cell.col;
      occupiedCells.push({ row: r, col: c });
      addedRowCount[r] = addedRowCount[r]! + 1;
      addedColCount[c] = addedColCount[c]! + 1;
    }

    const willClearRows: number[] = [];
    for (let r = 0; r < this.size; r++) {
      if (addedRowCount[r] === 0) continue;
      let filled = addedRowCount[r]!;
      const base = r * this.size;
      for (let c = 0; c < this.size; c++) {
        if (this.cells[base + c] !== 0) filled++;
      }
      if (filled === this.size) willClearRows.push(r);
    }

    const willClearCols: number[] = [];
    for (let c = 0; c < this.size; c++) {
      if (addedColCount[c] === 0) continue;
      let filled = addedColCount[c]!;
      for (let r = 0; r < this.size; r++) {
        if (this.cells[r * this.size + c] !== 0) filled++;
      }
      if (filled === this.size) willClearCols.push(c);
    }

    return {
      valid: true,
      anchorRow,
      anchorCol,
      occupiedCells,
      willClearRows,
      willClearCols,
    };
  }

  place(piece: PieceDef, anchorRow: number, anchorCol: number, colorId: number): PlaceOutcome {
    const preview = this.previewPlacement(piece, anchorRow, anchorCol);
    if (!preview.valid) {
      throw new Error(`Illegal placement for piece ${piece.id} at (${anchorRow}, ${anchorCol})`);
    }

    for (let i = 0; i < preview.occupiedCells.length; i++) {
      const { row, col } = preview.occupiedCells[i]!;
      this.cells[row * this.size + col] = colorId;
    }

    const clearedMask = new Uint8Array(this.size * this.size);
    const clearedCells: GridCoord[] = [];

    for (let i = 0; i < preview.willClearRows.length; i++) {
      const r = preview.willClearRows[i]!;
      for (let c = 0; c < this.size; c++) {
        const idx = r * this.size + c;
        if (clearedMask[idx] === 0) {
          clearedMask[idx] = 1;
          clearedCells.push({ row: r, col: c });
        }
        this.cells[idx] = 0;
      }
    }

    for (let i = 0; i < preview.willClearCols.length; i++) {
      const c = preview.willClearCols[i]!;
      for (let r = 0; r < this.size; r++) {
        const idx = r * this.size + c;
        if (clearedMask[idx] === 0) {
          clearedMask[idx] = 1;
          clearedCells.push({ row: r, col: c });
        }
        this.cells[idx] = 0;
      }
    }

    return {
      placedCells: preview.occupiedCells,
      clearedRows: preview.willClearRows,
      clearedCols: preview.willClearCols,
      clearedCells,
    };
  }

  /** Clears a 3x3 region centered on the board (rows 2..4, cols 2..4 on an 8x8 grid). */
  clearCenter3x3(): GridCoord[] {
    const start = Math.max(0, Math.floor((this.size - 3) / 2));
    const end = Math.min(this.size, start + 3);
    const cleared: GridCoord[] = [];
    for (let r = start; r < end; r++) {
      for (let c = start; c < end; c++) {
        const idx = r * this.size + c;
        if (this.cells[idx] !== 0) {
          this.cells[idx] = 0;
          cleared.push({ row: r, col: c });
        }
      }
    }
    return cleared;
  }

  canPlaceAnywhere(piece: PieceDef): boolean {
    const maxRow = this.size - piece.rows;
    const maxCol = this.size - piece.cols;
    for (let r = 0; r <= maxRow; r++) {
      for (let c = 0; c <= maxCol; c++) {
        if (this.canPlace(piece, r, c)) return true;
      }
    }
    return false;
  }

  findPlacements(piece: PieceDef, limit?: number): GridCoord[] {
    const out: GridCoord[] = [];
    const maxRow = this.size - piece.rows;
    const maxCol = this.size - piece.cols;
    for (let r = 0; r <= maxRow; r++) {
      for (let c = 0; c <= maxCol; c++) {
        if (this.canPlace(piece, r, c)) {
          out.push({ row: r, col: c });
          if (limit !== undefined && out.length >= limit) return out;
        }
      }
    }
    return out;
  }

  /** Returns the maximum number of lines cleared by placing `piece` anywhere on the board. */
  bestClearPotential(piece: PieceDef): number {
    let best = 0;
    const maxRow = this.size - piece.rows;
    const maxCol = this.size - piece.cols;
    for (let r = 0; r <= maxRow; r++) {
      for (let c = 0; c <= maxCol; c++) {
        const preview = this.previewPlacement(piece, r, c);
        if (!preview.valid) continue;
        const lines = preview.willClearRows.length + preview.willClearCols.length;
        if (lines > best) best = lines;
      }
    }
    return best;
  }
}
