/** [WXG-T-1186] 展厅几何单源；复用选关木牌 / 3×3 墙，零新资产。yDown 口径同 Figma。 */
import { LEVEL_DETAIL_GEO } from './level-detail.js';
import { LEVEL_SELECT_GEO } from './level-select.js';

export const GALLERY_IRONED_EDGE_RATIO = 1.04;
export const GALLERY_MENU_BTN = { x: 586, w: 140, h: 88 } as const;

export const GALLERY_GEO = {
  plate: LEVEL_DETAIL_GEO.plate,
  title: LEVEL_DETAIL_GEO.title,
  close: LEVEL_DETAIL_GEO.close,
  arcPrev: { x: 122, yDown: 326, w: 88, h: 88 },
  arcNext: { x: 540, yDown: 326, w: 88, h: 88 },
  grid: LEVEL_SELECT_GEO.grid,
  cardStyles: { x: 132, yDown: 736, w: 115, h: 88, pitchX: 127, visualH: 56 },
  cardInfo: { x: 132, yDown: 834, w: 496, h: 176 },
  back: { x: 240, yDown: 1038, w: 280, h: 88 },
} as const;
