/**
 * 玩家可选珠体风格的 id 注册表（WXG-T-420 T2）。
 * 注册序 = 设置循环序；绘制器仍住 view，存档与设置只依赖本文件辨认合法 id。
 *
 * **2026-11-29 池收敛（用户令）**：可选池由 8 款收敛为 4 款
 * `facet-4 / matte / jelly / pearl`。退出池：`lineart-18` / `dual-tone-13` /
 * `handdrawn` / `diagonal-facet`（绘制器保留为池外参考实现与历史契约承载体，
 * 不再进设置循环、存档命中它们按默认档回落）。
 *
 * **WXG-T-1335 P3-C4**：在收敛后的 4 款之后追加器物匠艺 4 款
 * `wood-lacquer / ceramic-glaze / celadon-crackle / amber-beeswax`（共 8 款），
 * 退出池的历史参考实现（`lineart-18` 等）保持池外不变。
 */
import {
  AMBER_BEESWAX_HOLELESS_STYLE_ID,
  AMBER_BEESWAX_STYLE_ID,
  CELADON_CRACKLE_HOLELESS_STYLE_ID,
  CELADON_CRACKLE_STYLE_ID,
  CERAMIC_GLAZE_HOLELESS_STYLE_ID,
  CERAMIC_GLAZE_STYLE_ID,
  FACET4_HOLELESS_STYLE_ID,
  FACET4_STYLE_ID,
  JELLY_HOLELESS_STYLE_ID,
  JELLY_STYLE_ID,
  MATTE_HOLELESS_STYLE_ID,
  MATTE_STYLE_ID,
  PEARL_HOLELESS_STYLE_ID,
  PEARL_STYLE_ID,
  WOOD_LACQUER_HOLELESS_STYLE_ID,
  WOOD_LACQUER_STYLE_ID,
} from '../tuning/bead-style.js';


const STYLE_IDS: readonly string[] = Object.freeze([
  FACET4_STYLE_ID,
  FACET4_HOLELESS_STYLE_ID,
  MATTE_STYLE_ID,
  MATTE_HOLELESS_STYLE_ID,
  JELLY_STYLE_ID,
  JELLY_HOLELESS_STYLE_ID,
  PEARL_STYLE_ID,
  PEARL_HOLELESS_STYLE_ID,
  WOOD_LACQUER_STYLE_ID,
  WOOD_LACQUER_HOLELESS_STYLE_ID,
  CERAMIC_GLAZE_STYLE_ID,
  CERAMIC_GLAZE_HOLELESS_STYLE_ID,
  CELADON_CRACKLE_STYLE_ID,
  CELADON_CRACKLE_HOLELESS_STYLE_ID,
  AMBER_BEESWAX_STYLE_ID,
  AMBER_BEESWAX_HOLELESS_STYLE_ID,
]);
const BY_ID: ReadonlySet<string> = new Set(STYLE_IDS);

/** 装扮馆 4 页 × 2×2 展柜展示的 16 款正式珠面（8 材质 × 带孔/无孔双变体成对排列）。 */
const SKIN_HALL_STYLE_IDS: readonly string[] = STYLE_IDS;

export const DEFAULT_BEAD_STYLE_ID = FACET4_STYLE_ID;

/** 默认免费且强制持有的珠面（经典四棱带孔 + 无孔）。 */
export const DEFAULT_FREE_BEAD_STYLE_IDS: readonly string[] = Object.freeze([
  FACET4_STYLE_ID,
  FACET4_HOLELESS_STYLE_ID,
]);

export function registeredStyleIds(): readonly string[] {
  return STYLE_IDS;
}

export function skinHallStyleIds(): readonly string[] {
  return SKIN_HALL_STYLE_IDS;
}

export function isRegisteredStyleId(id: string): boolean {
  return BY_ID.has(id);
}
