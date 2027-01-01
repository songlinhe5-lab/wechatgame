/**
 * 桌垫（Board Mat）纯数据注册表（参考 `beads` 的三层台面垫结构）。
 *
 * 新增或调整桌面主题只需增改本表项，零侵入核心玩法与布局代码。
 * 所有 `#rrggbb` 色值均集中在 `src/config/**`（满足 AGENTS §3 守卫）。
 */

export type BoardMatId = 'deep-sea' | 'celadon-glaze' | 'creamy-wood';

export const DEFAULT_BOARD_MAT_ID: BoardMatId = 'deep-sea';

export const BOARD_MAT_IDS: readonly BoardMatId[] = Object.freeze([
  'deep-sea',
  'celadon-glaze',
  'creamy-wood',
]);

export interface BoardMatSpec {
  readonly id: BoardMatId;
  readonly label: string;
  /** 是否为浅色底面（用于触发亮色方块 1.5px 深框对比度补偿）。 */
  readonly isLightSurface: boolean;
  // Layer 1: 底色与收敛网格底槽
  readonly background: string;
  readonly boardFrame: string;
  readonly boardFrameBorder: string;
  readonly cellEmpty: string;
  readonly cellGridLine: string;
  readonly trayBackground: string;
  readonly trayBorder: string;
  // HUD 与按钮语义色
  readonly textPrimary: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly clearHighlight: string;
  readonly buttonPrimaryFill: string;
  readonly buttonPrimaryText: string;
  readonly buttonSecondaryFill: string;
  readonly buttonSecondaryBorder: string;
  readonly overlayBackdrop: string;
  readonly modalCardFill: string;
  // Layer 2: 四角高定程序化轻装饰色（v1.1 可挂接透明角贴片 ID）
  readonly cornerGlow: string;
  readonly cornerLine: string;
}

const DEEP_SEA_MAT: BoardMatSpec = Object.freeze({
  id: 'deep-sea',
  label: '深海青黛玻璃',
  isLightSurface: false,
  background: '#0B222E',
  boardFrame: '#102E3D',
  boardFrameBorder: '#1E4A5C',
  cellEmpty: '#163B4D',
  cellGridLine: '#0D2533',
  trayBackground: '#0F2A38',
  trayBorder: '#1C4557',
  textPrimary: '#F2FAFF',
  textMuted: '#92B9CC',
  accent: '#39C8FF',
  clearHighlight: '#FFE066',
  buttonPrimaryFill: '#2CE0A4',
  buttonPrimaryText: '#06202B',
  buttonSecondaryFill: '#123644',
  buttonSecondaryBorder: '#2A5F74',
  overlayBackdrop: '#061720',
  modalCardFill: '#0E2C3B',
  cornerGlow: '#1D5A70',
  cornerLine: '#3E8AA3',
});

const CELADON_GLAZE_MAT: BoardMatSpec = Object.freeze({
  id: 'celadon-glaze',
  label: '青瓷素盘',
  isLightSurface: true,
  background: '#E9F0EE',
  boardFrame: '#C5D3CF',
  boardFrameBorder: '#A9BDB7',
  cellEmpty: '#DCE6E3',
  cellGridLine: '#B3C4BF',
  trayBackground: '#D3DFDC',
  trayBorder: '#B1C4BE',
  textPrimary: '#1E302C',
  textMuted: '#4B635E',
  accent: '#1E7FA3',
  clearHighlight: '#F59E0B',
  buttonPrimaryFill: '#2B8A67',
  buttonPrimaryText: '#F4FAF8',
  buttonSecondaryFill: '#DCE6E3',
  buttonSecondaryBorder: '#9DB3AC',
  overlayBackdrop: '#182925',
  modalCardFill: '#EFF5F3',
  cornerGlow: '#9AB8B0',
  cornerLine: '#6E9188',
});

const CREAMY_WOOD_MAT: BoardMatSpec = Object.freeze({
  id: 'creamy-wood',
  label: '奶油原木',
  isLightSurface: true,
  background: '#F4ECDD',
  boardFrame: '#DFCEB4',
  boardFrameBorder: '#C7B08D',
  cellEmpty: '#EFE5D4',
  cellGridLine: '#CEBA9B',
  trayBackground: '#E6D7BF',
  trayBorder: '#CBB695',
  textPrimary: '#3A2B1F',
  textMuted: '#6E5846',
  accent: '#C9523E',
  clearHighlight: '#D97706',
  buttonPrimaryFill: '#C9523E',
  buttonPrimaryText: '#FFFBF5',
  buttonSecondaryFill: '#EFE5D4',
  buttonSecondaryBorder: '#BFA785',
  overlayBackdrop: '#2B1F16',
  modalCardFill: '#FBF5EA',
  cornerGlow: '#D4BC96',
  cornerLine: '#A88C64',
});

export const BOARD_MAT_TABLE: Readonly<Record<BoardMatId, BoardMatSpec>> = Object.freeze({
  'deep-sea': DEEP_SEA_MAT,
  'celadon-glaze': CELADON_GLAZE_MAT,
  'creamy-wood': CREAMY_WOOD_MAT,
});

export function resolveBoardMat(matId?: string): BoardMatSpec {
  if (
    typeof matId === 'string' &&
    matId.length > 0 &&
    Object.prototype.hasOwnProperty.call(BOARD_MAT_TABLE, matId)
  ) {
    return BOARD_MAT_TABLE[matId as BoardMatId];
  }
  return BOARD_MAT_TABLE[DEFAULT_BOARD_MAT_ID];
}

export function nextBoardMatId(current: BoardMatId): BoardMatId {
  const idx = BOARD_MAT_IDS.indexOf(current);
  return BOARD_MAT_IDS[(idx + 1) % BOARD_MAT_IDS.length] ?? DEFAULT_BOARD_MAT_ID;
}
