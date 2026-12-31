import { DEFAULT_DRAG_OFFSET_CELLS } from '../config/tuning.js';
import type { GridCoord, PieceDef } from '../core/types.js';
import type { LayoutMetrics } from './Layout.js';

export { DEFAULT_DRAG_OFFSET_CELLS };

export interface PointerPoint {
  readonly x: number;
  readonly y: number;
}

export interface DragCalculation {
  /** Visual center of the dragged piece (shifted upward to avoid finger occlusion). */
  readonly visualCenter: PointerPoint;
  /** Snapped top-left board anchor coordinate corresponding to the piece. */
  readonly anchor: GridCoord;
}

export function hitTestTraySlot(point: PointerPoint, layout: LayoutMetrics): number {
  for (let i = 0; i < layout.traySlotRects.length; i++) {
    const rect = layout.traySlotRects[i]!;
    if (
      point.x >= rect.x &&
      point.x <= rect.x + rect.width &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.height
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Converts a finger/pointer coordinate into the lifted piece visual center and
 * nearest board grid anchor `(anchorRow, anchorCol)`.
 */
export function pointerToBoardAnchor(
  pointer: PointerPoint,
  piece: PieceDef,
  layout: LayoutMetrics,
  offsetCells: number = DEFAULT_DRAG_OFFSET_CELLS,
): DragCalculation {
  const visualCenter: PointerPoint = {
    x: pointer.x,
    y: pointer.y - offsetCells * layout.cellSize,
  };

  const piecePixelWidth = piece.cols * layout.cellSize;
  const piecePixelHeight = piece.rows * layout.cellSize;
  const topLeftX = visualCenter.x - piecePixelWidth / 2;
  const topLeftY = visualCenter.y - piecePixelHeight / 2;

  const anchorCol = Math.round((topLeftX - layout.boardRect.x) / layout.cellSize);
  const anchorRow = Math.round((topLeftY - layout.boardRect.y) / layout.cellSize);

  return {
    visualCenter,
    anchor: { row: anchorRow, col: anchorCol },
  };
}
