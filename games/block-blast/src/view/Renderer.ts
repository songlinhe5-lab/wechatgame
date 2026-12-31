import { getPieceById } from '../core/PieceCatalog.js';
import type { GameSaveState, PlacementPreview, TraySlot } from '../core/types.js';
import type { PointerPoint } from './InputHandler.js';
import type { LayoutMetrics } from './Layout.js';
import { GREYBOX_PALETTE, resolvePieceColor } from './palette.js';
import type { BlockBlastPalette } from './palette.js';

export interface ActiveDragState {
  readonly trayIndex: number;
  readonly visualCenter: PointerPoint;
  readonly preview: PlacementPreview | null;
}

export interface BoardCellRenderItem {
  readonly row: number;
  readonly col: number;
  readonly fill: string;
  readonly isPreviewGhost: boolean;
  readonly isClearHighlight: boolean;
}

export interface TrayRenderItem {
  readonly index: number;
  readonly slot: TraySlot | null;
  readonly hiddenByDrag: boolean;
  readonly fill: string | null;
  readonly rows: number;
  readonly cols: number;
}

export interface BlockBlastRenderModel {
  readonly palette: BlockBlastPalette;
  readonly layout: LayoutMetrics;
  readonly score: number;
  readonly bestScore: number;
  readonly combo: number;
  readonly isGameOver: boolean;
  readonly cells: readonly BoardCellRenderItem[];
  readonly tray: readonly TrayRenderItem[];
  readonly activeDrag: ActiveDragState | null;
}

/**
 * Pure read-only render-model builder (satisfies L5: UI/view holds no game state).
 * Both the browser harness Canvas2D renderer and Cocos view consume this snapshot.
 */
export function buildRenderModel(
  state: GameSaveState,
  layout: LayoutMetrics,
  activeDrag: ActiveDragState | null = null,
  palette: BlockBlastPalette = GREYBOX_PALETTE,
): BlockBlastRenderModel {
  const preview = activeDrag?.preview?.valid ? activeDrag.preview : null;
  const previewSet = new Set<string>();
  const clearRows = new Set<number>();
  const clearCols = new Set<number>();

  if (preview) {
    for (const c of preview.occupiedCells) previewSet.add(`${c.row},${c.col}`);
    for (const r of preview.willClearRows) clearRows.add(r);
    for (const c of preview.willClearCols) clearCols.add(c);
  }

  const cells: BoardCellRenderItem[] = [];
  for (let r = 0; r < state.board.length; r++) {
    const row = state.board[r]!;
    for (let c = 0; c < row.length; c++) {
      const val = row[c]!;
      const isPreviewGhost = previewSet.has(`${r},${c}`);
      const isClearHighlight = clearRows.has(r) || clearCols.has(c);
      const fill = isClearHighlight
        ? palette.clearHighlight
        : val > 0
          ? resolvePieceColor(val, palette)
          : palette.cellEmpty;
      cells.push({
        row: r,
        col: c,
        fill,
        isPreviewGhost,
        isClearHighlight,
      });
    }
  }

  const tray: TrayRenderItem[] = state.tray.map((slot, index) => {
    if (!slot) {
      return { index, slot: null, hiddenByDrag: false, fill: null, rows: 0, cols: 0 };
    }
    const piece = getPieceById(slot.pieceId);
    return {
      index,
      slot,
      hiddenByDrag: activeDrag?.trayIndex === index,
      fill: resolvePieceColor(slot.colorId, palette),
      rows: piece.rows,
      cols: piece.cols,
    };
  });

  return {
    palette,
    layout,
    score: state.score,
    bestScore: state.bestScore,
    combo: state.combo,
    isGameOver: state.isGameOver,
    cells,
    tray,
    activeDrag,
  };
}
