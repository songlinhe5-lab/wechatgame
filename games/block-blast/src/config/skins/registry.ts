/**
 * 双维高定换肤组合注册表：`BoardMatSpec` × `BlockStyleProfile` → 统一渲染主题包。
 */

import type { BlockBlastPalette } from '../../view/palette.js';
import {
  BOARD_MAT_IDS,
  DEFAULT_BOARD_MAT_ID,
  nextBoardMatId,
  resolveBoardMat,
} from './board-mats.js';
import type { BoardMatId, BoardMatSpec } from './board-mats.js';
import {
  BLOCK_STYLE_IDS,
  DEFAULT_BLOCK_STYLE_ID,
  nextBlockStyleId,
  resolveBlockStyle,
} from './block-styles.js';
import type { BlockStyleId, BlockStyleProfile } from './block-styles.js';

export {
  BOARD_MAT_IDS,
  DEFAULT_BOARD_MAT_ID,
  nextBoardMatId,
  resolveBoardMat,
  BLOCK_STYLE_IDS,
  DEFAULT_BLOCK_STYLE_ID,
  nextBlockStyleId,
  resolveBlockStyle,
};
export type { BoardMatId, BoardMatSpec, BlockStyleId, BlockStyleProfile };

export interface SkinSelection {
  readonly matId: BoardMatId;
  readonly blockStyleId: BlockStyleId;
}

export interface ResolvedSkinTheme {
  readonly mat: BoardMatSpec;
  readonly blockStyle: BlockStyleProfile;
  readonly palette: BlockBlastPalette;
}

export const DEFAULT_SKIN_SELECTION: SkinSelection = Object.freeze({
  matId: DEFAULT_BOARD_MAT_ID,
  blockStyleId: DEFAULT_BLOCK_STYLE_ID,
});

/**
 * 将「桌垫 + 方块材质」合成完整的 `ResolvedSkinTheme`（零硬编码分支）。
 */
export function resolveSkinTheme(matId?: string, blockStyleId?: string): ResolvedSkinTheme {
  const mat = resolveBoardMat(matId);
  const blockStyle = resolveBlockStyle(blockStyleId);

  const palette: BlockBlastPalette = Object.freeze({
    background: mat.background,
    boardFrame: mat.boardFrame,
    cellEmpty: mat.cellEmpty,
    cellGridLine: mat.cellGridLine,
    previewShadow: blockStyle.topHighlightColor,
    clearHighlight: mat.clearHighlight,
    trayBackground: mat.trayBackground,
    bannerPlaceholder: mat.background,
    textPrimary: mat.textPrimary,
    textMuted: mat.textMuted,
    pieceColors: blockStyle.pieceColors,
  });

  return { mat, blockStyle, palette };
}
