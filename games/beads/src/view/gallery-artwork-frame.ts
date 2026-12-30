/**
 * `[WXG-T-1492]` 结算 / 展厅作品墙 / 展厅详情 / 纪念海报四端同源手绘镂空 9-slice 橡木相框原语。
 *
 * 视觉层序（全部零 `clip/unclip`、零裸 hex、热路径零分配）：
 *  1. 底层 `drawGalleryMatBackdrop`（定格台面垫底纹，落 `BlitLayerUI`；结算端由全屏 `BackTiles` 天然透出）
 *  2. 框层 `drawHollowGalleryFrame`（`ui_gallery_frame_card.png` 192×192 透明开窗 9-slice，含烘培外投影与内凹影）
 *  3. 作品 `drawBeadFace(..., ironed = true)`（由调用方绘于 `Graphics` 层）
 *  4. 玻璃 `drawMuseumGlassSheen`（三道对角数学裁切反光带 + 细亮内唇 + 可选四角星闪）
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { DEFAULT_SKIN_ID, skinById } from '../config/skins/registry.js';
import { DEFAULT_MAT_VARIANT, tableMatTileTextureId, type TableMatVariant } from '../config/skins/mat-variants.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { frameFont, frameLen, type ModalFrameGeometry } from './modal-frame.js';
import { VFX_WARM_WHITE, withAlpha } from './palette.js';
import { uiTintFxForSkin } from './ui-tint-fx.js';
import { UI_FONT } from './ui-theme.js';

import { GALLERY_REMAKE_COST_COINS } from '../config/tuning/gallery.js';
export { GALLERY_REMAKE_COST_COINS };
/** 192×192 手绘镂空 9-slice 橡木相框切片边距（覆盖 4px 外影 + 23px 木框 + 5px 内凹影）。 */
export const GALLERY_HOLLOW_FRAME_SLICE = nineSliceFx(32, 32);
/** 画框实木边框基准厚度（含 4px 外投影，用于计算内开窗留白）。 */
export const GALLERY_HOLLOW_FRAME_BORDER_PX = 27;

const _bandPts = new Float32Array(12);
const _star8 = new Float32Array(16);
const _matOpts: { alpha: number; fx?: ReturnType<typeof uiTintFxForSkin>['matTile'] } = { alpha: 1 };
const _frameOpts: { fx: ReturnType<typeof nineSliceFx>; alpha: number; back?: boolean } = {
  fx: GALLERY_HOLLOW_FRAME_SLICE,
  alpha: 1,
};

/** 数学裁切一条 45° 斜带（`u = x - y ∈ [uc - w/2, uc + w/2]`）到矩形 `(x0, y0, rw, rh)`，返回顶点数。 */
function clipDiagBand(x0: number, y0: number, rw: number, rh: number, uc: number, bw: number): number {
  const half = bw * 0.5;
  const uLo = uc - half;
  const uHi = uc + half;
  const x1 = x0 + rw;
  const y1 = y0 + rh;
  let n = 0;
  // 按顺时针收集矩形 4 顶点及 4 条边与 uLo / uHi 的交点（最多 6 点组成凸多边形）
  const push = (px: number, py: number): void => {
    if (n >= 6) return;
    if (n > 0) {
      const dx = px - _bandPts[(n - 1) * 2]!;
      const dy = py - _bandPts[(n - 1) * 2 + 1]!;
      if (dx * dx + dy * dy < 0.25) return;
    }
    _bandPts[n * 2] = px;
    _bandPts[n * 2 + 1] = py;
    n += 1;
  };
  const clipEdge = (ax: number, ay: number, bx: number, by: number): void => {
    const ua = ax - ay;
    const ub = bx - by;
    const d = ub - ua;
    const inA = ua >= uLo && ua <= uHi;
    if (inA) push(ax, ay);
    if (Math.abs(d) > 1e-6) {
      const tLo = (uLo - ua) / d;
      const tHi = (uHi - ua) / d;
      const first = tLo <= tHi ? tLo : tHi;
      const second = tLo <= tHi ? tHi : tLo;
      if (first > 0 && first < 1) push(ax + (bx - ax) * first, ay + (by - ay) * first);
      if (second > 0 && second < 1) push(ax + (bx - ax) * second, ay + (by - ay) * second);
    }
  };
  clipEdge(x0, y0, x1, y0);
  clipEdge(x1, y0, x1, y1);
  clipEdge(x1, y1, x0, y1);
  clipEdge(x0, y1, x0, y0);
  return n;
}

function emitStar4(builder: RenderModelBuilder, cx: number, cy: number, outerR: number, rotDeg: number, fill: string): void {
  const innerR = outerR * 0.28;
  const base = (rotDeg * Math.PI) / 180;
  for (let i = 0; i < 4; i += 1) {
    const aO = base + (i * Math.PI) / 2;
    const aI = aO + Math.PI / 4;
    _star8[i * 4] = cx + Math.cos(aO) * outerR;
    _star8[i * 4 + 1] = cy + Math.sin(aO) * outerR;
    _star8[i * 4 + 2] = cx + Math.cos(aI) * innerR;
    _star8[i * 4 + 3] = cy + Math.sin(aI) * innerR;
  }
  builder.polygon(_star8, { fill }, 16);
}

/**
 * 绘制画芯底纹（展厅墙 / 详情 / 海报专用；严格铺在画框透明开窗内，由上方木框盖严边缘）。
 */
export function drawGalleryMatBackdrop(
  builder: RenderModelBuilder,
  skinId: string | undefined,
  matVariant: TableMatVariant | undefined,
  mx: number,
  my: number,
  mw: number,
  mh: number,
): void {
  const skin = skinById(skinId ?? DEFAULT_SKIN_ID) ?? skinById(DEFAULT_SKIN_ID)!;
  const isPaid = skin.id !== DEFAULT_SKIN_ID;
  const tileId = tableMatTileTextureId(skin.id, matVariant ?? DEFAULT_MAT_VARIANT);
  if (tileId !== null && menuBitmapReady(tileId)) {
    _matOpts.alpha = isPaid ? 1 : 0.96;
    _matOpts.fx = isPaid ? uiTintFxForSkin(skin.id).matTile : undefined;
    builder.blit(tileId, mx, my, mw, mh, _matOpts);
    return;
  }
  builder.rect(mx, my, mw, mh, {
    fill: isPaid ? skin.tokens.background : WOOD_CONTROL_INK.linenBg,
    radius: 4,
  });
}

/**
 * 绘制手绘镂空 9-slice 橡木相框（结算 `back = true` 落 `BackBlitLayer`，展厅/海报 `back = false` 落 `BlitLayerUI`）。
 */
export function drawHollowGalleryFrame(
  builder: RenderModelBuilder,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
  alpha = 1,
  back = false,
): void {
  if (alpha <= 0.01) return;
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryFrameCard)) {
    _frameOpts.fx = GALLERY_HOLLOW_FRAME_SLICE;
    _frameOpts.alpha = alpha;
    if (back) _frameOpts.back = true;
    else delete _frameOpts.back;
    builder.blit(DIALOG_CONTENT_TEXTURES.galleryFrameCard, fx, fy, fw, fh, _frameOpts);
    return;
  }
  // 仅纯 Node 无图单测兜底（真机位图就绪永不走此腿）
  builder.rect(fx, fy, fw, fh, {
    stroke: withAlpha(WOOD_CONTROL_INK.confirmBg, alpha),
    lineWidth: 6,
    radius: 6,
    ...(back ? { back: true } : {}),
  });
}

/**
 * 绘制博物馆影箱玻璃斜反光（严裁在画芯 `(gx, gy, gw, gh)` 内，零 `clip/unclip`）。
 */
export function drawMuseumGlassSheen(
  builder: RenderModelBuilder,
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  alpha: number,
  drift = 8,
  includeStar = false,
  starPhase = 0,
): void {
  if (alpha <= 0.01 || gw <= 8 || gh <= 8) return;
  builder.rect(gx, gy, gw, gh, { fill: withAlpha(VFX_WARM_WHITE, 0.04 * alpha), radius: 2 });
  const uMid = gx + gw * 0.5 - (gy + gh * 0.5);
  const minD = Math.min(gw, gh);
  const uc1 = uMid - gw * 0.28 + drift;
  const bw1 = minD * 0.22;
  const n1 = clipDiagBand(gx, gy, gw, gh, uc1, bw1);
  if (n1 > 2) builder.polygon(_bandPts, { fill: withAlpha(VFX_WARM_WHITE, 0.14 * alpha) }, n1 * 2);
  const bw2 = minD * 0.065;
  const n2 = clipDiagBand(gx, gy, gw, gh, uc1 + bw1 + minD * 0.055, bw2);
  if (n2 > 2) builder.polygon(_bandPts, { fill: withAlpha(VFX_WARM_WHITE, 0.24 * alpha) }, n2 * 2);
  const n3 = clipDiagBand(gx, gy, gw, gh, uMid + gw * 0.32 + drift * 0.6, minD * 0.10);
  if (n3 > 2) builder.polygon(_bandPts, { fill: withAlpha(VFX_WARM_WHITE, 0.10 * alpha) }, n3 * 2);
  builder.rect(gx + 0.8, gy + 0.8, gw - 1.6, gh - 1.6, {
    stroke: withAlpha(VFX_WARM_WHITE, 0.28 * alpha),
    lineWidth: 1.2,
    radius: 2,
  });
  if (includeStar) {
    const r = 8 + 2.2 * Math.sin(starPhase * Math.PI * 2);
    emitStar4(builder, gx + Math.min(20, gw * 0.14), gy + gh - Math.min(20, gh * 0.14), r, 15, withAlpha(VFX_WARM_WHITE, 0.52 * alpha));
  }
}

/** 展厅详情页右上紧凑「重制 30豆」胶囊钮（热区由 `galleryCardLayout` 提供）。 */
export function drawGalleryRemakePill(
  builder: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  cost: number,
  canRemake: boolean,
  coins: number,
  pressed: boolean,
  reduceMotion: boolean | undefined,
  geo: ModalFrameGeometry,
): void {
  const ready = canRemake && coins >= cost;
  const dy = pressed && ready && reduceMotion !== true ? frameLen(geo, -1.5) : 0;
  const r = h * 0.5;
  builder.rect(x, y + dy - frameLen(geo, 2), w, h, {
    fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, ready ? 0.35 : 0.2),
    radius: r,
  });
  builder.rect(x, y + dy, w, h, {
    fill: ready ? WOOD_CONTROL_INK.amberTabTop : WOOD_CONTROL_INK.walnutInset,
    stroke: ready ? WOOD_CONTROL_INK.amberTabBorder : WOOD_CONTROL_INK.walnutInsetBorder,
    lineWidth: frameLen(geo, 1.6),
    radius: r,
  });
  builder.text(x + w * 0.5, y + dy + h * 0.5, `重制 ${cost}豆`, {
    fill: ready ? WOOD_CONTROL_INK.cancelText : WOOD_CONTROL_INK.warmCreamSub,
    font: frameFont(geo, UI_FONT.cell),
    align: 'center',
    baseline: 'middle',
  });
}
