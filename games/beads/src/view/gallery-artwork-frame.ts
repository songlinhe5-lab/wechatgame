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
import { DEFAULT_MAT_VARIANT, matVariantSpec, tableMatTileTextureId, type TableMatVariant } from '../config/skins/mat-variants.js';
import { baseBeadStyleId } from '../config/tuning/bead-style.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { frameFont, frameLen, type ModalFrameGeometry } from './modal-frame.js';
import { VFX_WARM_WHITE, withAlpha, type BeadsPalette } from './palette.js';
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
const _matCornerOpts: { alpha: number } = { alpha: 0.46 };
const _frameOpts: { fx: ReturnType<typeof nineSliceFx>; alpha: number; back?: boolean } = {
  fx: GALLERY_HOLLOW_FRAME_SLICE,
  alpha: 1,
};

/** 烫豆表面工艺配置（8 款正式珠面各有区分度，不含 `-holeless` 后缀）。 */
export interface IronedFinishProfile {
  readonly weaveInkA: number;
  readonly weaveHiA: number;
  readonly bevelHiA: number;
  readonly bevelDarkA: number;
  readonly sheenMode: 'none' | 'matte' | 'gloss' | 'pearl' | 'satin' | 'porcelain' | 'crackle' | 'honey';
}

const IRONED_FINISH_PROFILES: Readonly<Record<string, IronedFinishProfile>> = Object.freeze({
  'facet-4': Object.freeze({ weaveInkA: 0.14, weaveHiA: 0.14, bevelHiA: 0.32, bevelDarkA: 0.28, sheenMode: 'none' }),
  matte: Object.freeze({ weaveInkA: 0.10, weaveHiA: 0.08, bevelHiA: 0.22, bevelDarkA: 0.22, sheenMode: 'matte' }),
  jelly: Object.freeze({ weaveInkA: 0.06, weaveHiA: 0.12, bevelHiA: 0.38, bevelDarkA: 0.24, sheenMode: 'gloss' }),
  pearl: Object.freeze({ weaveInkA: 0.08, weaveHiA: 0.16, bevelHiA: 0.40, bevelDarkA: 0.22, sheenMode: 'pearl' }),
  'wood-lacquer': Object.freeze({ weaveInkA: 0.16, weaveHiA: 0.10, bevelHiA: 0.30, bevelDarkA: 0.28, sheenMode: 'satin' }),
  'ceramic-glaze': Object.freeze({ weaveInkA: 0.06, weaveHiA: 0.10, bevelHiA: 0.44, bevelDarkA: 0.30, sheenMode: 'porcelain' }),
  'celadon-crackle': Object.freeze({ weaveInkA: 0.10, weaveHiA: 0.12, bevelHiA: 0.32, bevelDarkA: 0.24, sheenMode: 'crackle' }),
  'amber-beeswax': Object.freeze({ weaveInkA: 0.08, weaveHiA: 0.14, bevelHiA: 0.36, bevelDarkA: 0.24, sheenMode: 'honey' }),
});

/** 根据材质 id（兼容 `-holeless`）解析烫后表面工艺。 */
export function ironedFinishForStyle(styleId: string | undefined): IronedFinishProfile {
  const key = styleId ? baseBeadStyleId(styleId) : 'facet-4';
  return IRONED_FINISH_PROFILES[key] ?? IRONED_FINISH_PROFILES['facet-4']!;
}

/**
 * 四端同源烫豆单格绘制原语（只用 `rect` / `line`，零 `circle`、零裸 hex、零分配）：
 * 实色熔平 → 跨格三线铁氟龙布纹 → 材质差异化工艺高光/冰裂/缎面 → 剪影边缘 3D 塑胶倒角。
 */
export function drawIronedBeadCell(
  builder: RenderModelBuilder,
  x0: number,
  y0: number,
  size: number,
  baseHex: string,
  fuseP: number,
  row: number,
  col: number,
  topVoid: boolean,
  botVoid: boolean,
  leftVoid: boolean,
  rightVoid: boolean,
  palette: BeadsPalette,
  styleId: string | undefined,
): void {
  const profile = ironedFinishForStyle(styleId);
  const meltFlatA = fuseP >= 1 ? 1 : 0.96 * fuseP;
  if (meltFlatA > 0.005) {
    builder.rect(x0, y0, size, size, {
      fill: fuseP >= 1 ? baseHex : withAlpha(baseHex, meltFlatA),
      radius: 0,
    });
  }
  if (fuseP > 0.20 && size >= 5) {
    const weaveK = fuseP >= 1 ? 1 : (fuseP - 0.20) / 0.80;
    const weaveInk = withAlpha(palette.shadowInk, profile.weaveInkA * weaveK);
    const weaveHi = withAlpha(VFX_WARM_WHITE, profile.weaveHiA * weaveK);
    const s1 = size * 0.18;
    const s2 = size * 0.50;
    const s3 = size * 0.82;
    const lw = Math.max(0.65, Math.min(1.15, size * 0.04));
    builder.line(x0, y0 + s1, x0 + size, y0 + s1, weaveInk, lw);
    builder.line(x0, y0 + s2, x0 + size, y0 + s2, weaveHi, lw);
    builder.line(x0, y0 + s3, x0 + size, y0 + s3, weaveInk, lw);
    builder.line(x0 + s1, y0, x0 + s1, y0 + size, weaveHi, lw);
    builder.line(x0 + s2, y0, x0 + s2, y0 + size, weaveInk, lw);
    builder.line(x0 + s3, y0, x0 + s3, y0 + size, weaveHi, lw);
  }
  if (fuseP > 0.30 && size >= 5 && profile.sheenMode !== 'none') {
    const sk = fuseP >= 1 ? 1 : (fuseP - 0.30) / 0.70;
    const lw = Math.max(0.7, Math.min(1.3, size * 0.055));
    if (profile.sheenMode === 'matte') {
      builder.rect(x0 + size * 0.10, y0 + size * 0.10, size * 0.80, size * 0.80, {
        fill: withAlpha(palette.shadowInk, 0.06 * sk),
        radius: 0,
      });
    } else if (profile.sheenMode === 'gloss') {
      const gl = Math.max(1.2, size * 0.22);
      builder.rect(x0 + size * 0.12, y0 + size * 0.66, gl, gl * 0.72, {
        fill: withAlpha(VFX_WARM_WHITE, 0.34 * sk),
        radius: 0,
      });
      builder.line(x0 + size * 0.14, y0 + size * 0.84, x0 + size * 0.56, y0 + size * 0.84, withAlpha(VFX_WARM_WHITE, 0.28 * sk), lw);
    } else if (profile.sheenMode === 'pearl') {
      builder.rect(x0 + size * 0.14, y0 + size * 0.58, size * 0.42, size * 0.22, {
        fill: withAlpha(VFX_WARM_WHITE, 0.20 * sk),
        radius: 0,
      });
      builder.rect(x0 + size * 0.20, y0 + size * 0.64, size * 0.22, size * 0.10, {
        fill: withAlpha(VFX_WARM_WHITE, 0.34 * sk),
        radius: 0,
      });
    } else if (profile.sheenMode === 'satin') {
      builder.rect(x0, y0 + size * 0.42, size, Math.max(1.2, size * 0.18), {
        fill: withAlpha(palette.woodSheen, 0.24 * sk),
        radius: 0,
      });
    } else if (profile.sheenMode === 'porcelain') {
      builder.line(x0 + size * 0.10, y0 + size * 0.80, x0 + size * 0.88, y0 + size * 0.80, withAlpha(VFX_WARM_WHITE, 0.42 * sk), lw * 1.15);
      builder.rect(x0 + size * 0.16, y0 + size * 0.68, size * 0.30, Math.max(1, size * 0.08), {
        fill: withAlpha(VFX_WARM_WHITE, 0.24 * sk),
        radius: 0,
      });
    } else if (profile.sheenMode === 'crackle') {
      const crackInk = withAlpha(VFX_WARM_WHITE, 0.28 * sk);
      if (((row + col) & 1) === 0) {
        builder.line(x0 + size * 0.12, y0 + size * 0.18, x0 + size * 0.82, y0 + size * 0.84, crackInk, lw);
      } else {
        builder.line(x0 + size * 0.16, y0 + size * 0.82, x0 + size * 0.84, y0 + size * 0.20, crackInk, lw);
      }
    } else if (profile.sheenMode === 'honey') {
      builder.rect(x0 + size * 0.36, y0 + size * 0.10, size * 0.54, size * 0.34, {
        fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.22 * sk),
        radius: 0,
      });
      builder.rect(x0 + size * 0.10, y0 + size * 0.68, size * 0.24, size * 0.18, {
        fill: withAlpha(VFX_WARM_WHITE, 0.30 * sk),
        radius: 0,
      });
    }
  }
  if (fuseP > 0.35 && (topVoid || botVoid || leftVoid || rightVoid)) {
    const rimK = fuseP >= 1 ? 1 : (fuseP - 0.35) / 0.65;
    const rimT = Math.max(1.5, size * 0.13);
    if (topVoid) {
      builder.rect(x0, y0 + size - rimT, size, rimT, {
        fill: withAlpha(VFX_WARM_WHITE, profile.bevelHiA * rimK),
        radius: 0,
      });
    }
    if (leftVoid) {
      builder.rect(x0, y0, rimT * 0.85, size, {
        fill: withAlpha(VFX_WARM_WHITE, profile.bevelHiA * 0.75 * rimK),
        radius: 0,
      });
    }
    if (botVoid) {
      builder.rect(x0, y0, size, rimT * 1.05, {
        fill: withAlpha(palette.shadowInk, profile.bevelDarkA * rimK),
        radius: 0,
      });
    }
    if (rightVoid) {
      builder.rect(x0 + size - rimT * 0.85, y0, rimT * 0.85, size, {
        fill: withAlpha(palette.shadowInk, profile.bevelDarkA * 0.72 * rimK),
        radius: 0,
      });
    }
  }
}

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
  showCorners = true,
): void {
  const skin = skinById(skinId ?? DEFAULT_SKIN_ID) ?? skinById(DEFAULT_SKIN_ID)!;
  const isPaid = skin.id !== DEFAULT_SKIN_ID;
  const tileId = tableMatTileTextureId(skin.id, matVariant ?? DEFAULT_MAT_VARIANT);
  if (tileId !== null && menuBitmapReady(tileId)) {
    _matOpts.alpha = isPaid ? 1 : 0.96;
    _matOpts.fx = isPaid ? uiTintFxForSkin(skin.id).matTile : undefined;
    builder.blit(tileId, mx, my, mw, mh, _matOpts);
  } else {
    builder.rect(mx, my, mw, mh, {
      fill: isPaid ? skin.tokens.background : WOOD_CONTROL_INK.linenBg,
      radius: 4,
    });
  }
  if (!isPaid || !showCorners || mw <= 16 || mh <= 16) return;
  const spec = matVariantSpec(skin.id, matVariant ?? DEFAULT_MAT_VARIANT);
  if (spec === null) return;
  const tlId = spec.corners[0]?.textureId;
  if (tlId !== undefined && menuBitmapReady(tlId)) {
    const cw = Math.max(16, Math.round(mw * 0.42));
    const ch = Math.min(Math.round(cw * 0.75), Math.round(mh * 0.46));
    _matCornerOpts.alpha = 0.48;
    builder.blit(tlId, mx, my + mh - ch, cw, ch, _matCornerOpts);
  }
  const brId = spec.corners[3]?.textureId;
  if (brId !== undefined && menuBitmapReady(brId)) {
    const cw = Math.max(14, Math.round(mw * 0.30));
    const ch = Math.min(Math.round(cw * 1.12), Math.round(mh * 0.46));
    _matCornerOpts.alpha = 0.44;
    builder.blit(brId, mx + mw - cw, my, cw, ch, _matCornerOpts);
  }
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
