import { BOARD_SIZE } from './types.js';
import type { CellValue, TraySlot } from './types.js';

export interface TutorialGuideStep {
  readonly trayIndex: number;
  readonly pieceId: string;
  readonly targetRow: number;
  readonly targetCol: number;
}

function buildInitialBoard(): readonly (readonly CellValue[])[] {
  const rows: (readonly CellValue[])[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row: CellValue[] = new Array<CellValue>(BOARD_SIZE).fill(0);
    if (r === 2) {
      row[0] = 4;
      row[1] = 4;
      row[5] = 4;
      row[6] = 4;
      row[7] = 4;
    } else if (r === 4 || r === 5) {
      row[0] = 5;
      row[1] = 5;
      row[2] = 5;
      row[5] = 5;
      row[6] = 5;
      row[7] = 5;
    }
    rows.push(Object.freeze(row));
  }
  return Object.freeze(rows);
}

/**
 * 经数学验证的唯一首局引导预置盘面（8×8，共 17 格）：
 * - row 2 cols [0,1,5,6,7] = 4，留精确 1×3 缺口 (2,2)..(2,4)
 * - row 4 & 5 cols [0,1,2,5,6,7] = 5，留精确 2×2 缺口 (4,3)..(5,4)
 */
export const TUTORIAL_INITIAL_BOARD: readonly (readonly CellValue[])[] = buildInitialBoard();

export const TUTORIAL_INITIAL_TRAY: readonly TraySlot[] = Object.freeze([
  Object.freeze({ pieceId: 'bar_1x3', colorId: 4 }),
  Object.freeze({ pieceId: 'sq_2x2', colorId: 5 }),
  Object.freeze({ pieceId: 'bar_1x2', colorId: 2 }),
]);

export const TUTORIAL_GUIDE_STEPS: readonly TutorialGuideStep[] = Object.freeze([
  Object.freeze({ trayIndex: 0, pieceId: 'bar_1x3', targetRow: 2, targetCol: 2 }),
  Object.freeze({ trayIndex: 1, pieceId: 'sq_2x2', targetRow: 4, targetCol: 3 }),
]);
