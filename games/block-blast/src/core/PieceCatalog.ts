import type { GridCoord, PieceDef, PieceTier } from './types.js';

interface RawPieceSpec {
  readonly id: string;
  readonly tier: PieceTier;
  readonly colorId: number;
  readonly coords: readonly (readonly [number, number])[];
}

function buildPiece(spec: RawPieceSpec): PieceDef {
  const cells: GridCoord[] = spec.coords.map(([row, col]) => ({ row, col }));
  let maxRow = 0;
  let maxCol = 0;
  for (const c of cells) {
    if (c.row > maxRow) maxRow = c.row;
    if (c.col > maxCol) maxCol = c.col;
  }
  return {
    id: spec.id,
    tier: spec.tier,
    colorId: spec.colorId,
    cells,
    rows: maxRow + 1,
    cols: maxCol + 1,
  };
}

/**
 * Standard 19-piece Block Blast catalog grouped into 4 pacing tiers.
 * Colors are logical palette indices (1..7); actual hex codes live in view/palette.ts.
 */
const RAW_PIECES: readonly RawPieceSpec[] = [
  // small (easy fillers / rescue helpers)
  { id: 'dot_1x1', tier: 'small', colorId: 1, coords: [[0, 0]] },
  { id: 'bar_1x2', tier: 'small', colorId: 2, coords: [[0, 0], [0, 1]] },
  { id: 'bar_2x1', tier: 'small', colorId: 2, coords: [[0, 0], [1, 0]] },
  { id: 'corner_2x2_a', tier: 'small', colorId: 3, coords: [[0, 0], [1, 0], [1, 1]] },
  { id: 'corner_2x2_b', tier: 'small', colorId: 3, coords: [[0, 0], [0, 1], [1, 0]] },

  // medium (versatile line builders)
  { id: 'bar_1x3', tier: 'medium', colorId: 4, coords: [[0, 0], [0, 1], [0, 2]] },
  { id: 'bar_3x1', tier: 'medium', colorId: 4, coords: [[0, 0], [1, 0], [2, 0]] },
  { id: 'sq_2x2', tier: 'medium', colorId: 5, coords: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { id: 'bar_1x4', tier: 'medium', colorId: 6, coords: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { id: 'bar_4x1', tier: 'medium', colorId: 6, coords: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: 'rect_2x3', tier: 'medium', colorId: 7, coords: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { id: 'rect_3x2', tier: 'medium', colorId: 7, coords: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]] },

  // large (high-impact opening / pressure pieces)
  { id: 'bar_1x5', tier: 'large', colorId: 1, coords: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  { id: 'bar_5x1', tier: 'large', colorId: 1, coords: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
  {
    id: 'sq_3x3',
    tier: 'large',
    colorId: 5,
    coords: [
      [0, 0], [0, 1], [0, 2],
      [1, 0], [1, 1], [1, 2],
      [2, 0], [2, 1], [2, 2],
    ],
  },

  // awkward (L / T / Z pressure shapes)
  { id: 'L_3x3_a', tier: 'awkward', colorId: 3, coords: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { id: 'L_3x3_b', tier: 'awkward', colorId: 3, coords: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  { id: 'T_2x3', tier: 'awkward', colorId: 4, coords: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { id: 'Z_2x3', tier: 'awkward', colorId: 6, coords: [[0, 0], [0, 1], [1, 1], [1, 2]] },
];

export const PIECE_CATALOG: readonly PieceDef[] = RAW_PIECES.map(buildPiece);

const PIECE_BY_ID: ReadonlyMap<string, PieceDef> = new Map(
  PIECE_CATALOG.map((piece) => [piece.id, piece]),
);

const PIECES_BY_TIER: Readonly<Record<PieceTier, readonly PieceDef[]>> = {
  small: PIECE_CATALOG.filter((p) => p.tier === 'small'),
  medium: PIECE_CATALOG.filter((p) => p.tier === 'medium'),
  large: PIECE_CATALOG.filter((p) => p.tier === 'large'),
  awkward: PIECE_CATALOG.filter((p) => p.tier === 'awkward'),
};

export function getPieceById(id: string): PieceDef {
  const found = PIECE_BY_ID.get(id);
  if (!found) {
    throw new Error(`Unknown piece id: ${id}`);
  }
  return found;
}

export function getPiecesByTier(tier: PieceTier): readonly PieceDef[] {
  return PIECES_BY_TIER[tier];
}
