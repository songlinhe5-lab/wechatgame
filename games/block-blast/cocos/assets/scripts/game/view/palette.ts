/**
 * Greybox color palette for Block Blast (sole home for #rrggbb literals under src/).
 * Later skins swap this table without touching core or layout logic.
 */
export interface BlockBlastPalette {
  readonly background: string;
  readonly boardFrame: string;
  readonly cellEmpty: string;
  readonly cellGridLine: string;
  readonly previewShadow: string;
  readonly clearHighlight: string;
  readonly trayBackground: string;
  readonly bannerPlaceholder: string;
  readonly textPrimary: string;
  readonly textMuted: string;
  readonly pieceColors: readonly string[];
}

export const GREYBOX_PALETTE: BlockBlastPalette = {
  background: '#1E2430',
  boardFrame: '#2A3342',
  cellEmpty: '#343F52',
  cellGridLine: '#232B38',
  previewShadow: '#FFFFFF',
  clearHighlight: '#FFE082',
  trayBackground: '#262E3D',
  bannerPlaceholder: '#181D27',
  textPrimary: '#F5F7FA',
  textMuted: '#9AA5B8',
  pieceColors: [
    '#343F52', // 0 = empty fallback
    '#FF6B6B', // 1
    '#FFB84D', // 2
    '#FFD93D', // 3
    '#6BCB77', // 4
    '#4D96FF', // 5
    '#9D7BFF', // 6
    '#FF78C4', // 7
  ],
};

export function resolvePieceColor(colorId: number, palette: BlockBlastPalette = GREYBOX_PALETTE): string {
  return palette.pieceColors[colorId] ?? palette.pieceColors[1]!;
}
