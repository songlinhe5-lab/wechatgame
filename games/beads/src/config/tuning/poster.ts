/**
 * [WXG-T-1187] 成品海报单源：微信分享卡原生 5:4（640×512）几何、品牌文案与静态兜底图。
 * 坐标 = y-up 海报画布空间（`0..640 × 0..512`），⛔ 与对局设计空间（750×1334）混用。
 */

/** 微信 `shareAppMessage` 分享卡原生画幅（5:4）。 */
export const POSTER_W = 640;
export const POSTER_H = 512;
/** 微信 `shareAppMessage.title` 硬上限（字数）。 */
export const POSTER_SHARE_TITLE_MAX = 30;
/** 静态兜底分享配图（仓内正本 `games/beads/share/share-card.jpg`，WXG-T-590；单源从此导出）。 */
export const SHARE_IMAGE_REL = 'share-card.jpg';

export const POSTER_BRAND_TITLE = '千面拼豆';
export const POSTER_TAGLINE = '一组组拼回完整画作';
/** 老档（无首通账）统计首行徽章。 */
export const POSTER_LEGACY_BADGE = '烫熨完工';
/** 作品名缺失时的兜底名。 */
export const POSTER_FALLBACK_NAME = '拼豆作品';

/** 海报版面（y-up，`0..POSTER_W × 0..POSTER_H`）。 */
export const POSTER_GEO = {
  outerFrame: { x: 16, y: 16, w: 608, h: 480 },
  artFrame: { x: 36, y: 56, w: 320, h: 400 },
  /** 珠面留白居中，无孔闭缝烫熨态（`ironed = true`）。 */
  artFace: { x: 52, y: 88, w: 288, h: 336 },
  infoX: 376,
  infoW: 228,
  brandY: 446,
  chapterY: 394,
  nameY: 344,
  starsY: 282,
  statsBox: { x: 376, y: 126, w: 228, h: 124 },
  /** `statsBox` 三行基线（自上而下）。 */
  statsRowY: [222, 186, 150] as const,
  taglineY: 78,
} as const;
