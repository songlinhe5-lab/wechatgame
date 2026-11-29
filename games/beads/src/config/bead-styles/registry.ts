/**
 * 玩家可选珠体风格的 id 注册表（WXG-T-420 T2）。
 * 注册序 = 设置循环序；绘制器仍住 view，存档与设置只依赖本文件辨认合法 id。
 */
import {
  DIAGONAL_FACET_STYLE_ID,
  DUAL13_STYLE_ID,
  FACET4_STYLE_ID,
  HANDDRAWN_STYLE_ID,
  JELLY_STYLE_ID,
  LINEART18_STYLE_ID,
  MATTE_STYLE_ID,
  PEARL_STYLE_ID,
} from '../tuning.js';

const STYLE_IDS: readonly string[] = Object.freeze([
  FACET4_STYLE_ID,
  LINEART18_STYLE_ID,
  DUAL13_STYLE_ID,
  HANDDRAWN_STYLE_ID,
  DIAGONAL_FACET_STYLE_ID,
  MATTE_STYLE_ID,
  JELLY_STYLE_ID,
  PEARL_STYLE_ID,
]);
const BY_ID: ReadonlySet<string> = new Set(STYLE_IDS);

/** 装扮馆 2×2 展柜展示的 4 款正式珠面（对齐 Figma 定稿）。 */
const SKIN_HALL_STYLE_IDS: readonly string[] = Object.freeze([
  FACET4_STYLE_ID,
  MATTE_STYLE_ID,
  JELLY_STYLE_ID,
  PEARL_STYLE_ID,
]);

export const DEFAULT_BEAD_STYLE_ID = FACET4_STYLE_ID;

export function registeredStyleIds(): readonly string[] {
  return STYLE_IDS;
}

export function skinHallStyleIds(): readonly string[] {
  return SKIN_HALL_STYLE_IDS;
}

export function isRegisteredStyleId(id: string): boolean {
  return BY_ID.has(id);
}
