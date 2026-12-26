/**
 * `[WXG-T-1186]` 展厅纯视图：只读 MetaViewData，零导航判断、零游戏状态。
 *
 * `[WXG-T-1220 包 2 · Task 4.1]`（spec `beads-dialog-template-menu §2` 行 8/9、`§3.2-7`）：
 * 总览页与纪念卡页**整版切 `drawDialogTemplate`**（`tall` / 分别 1 与 3 钮 / 右上叉 /
 * `contentFrame: false` / `clipContent: true`）——木牌底板、标题（暖杏金缺省字色）、✕、
 * 底部钮行与 Q 弹动效全部由模版单源给出，旧 `drawDialogPlate` / `drawDialogTitle` /
 * `drawDialogClose` / `drawDialogActionButton` 直调退场（Scenario 1 零残留）。
 * 本件只剩**内容带**：读数两行 + `‹ ›` 翻页 + 3×3 墙 / 副标题 + 珠面 + 提示 + 4 材质 pill +
 * 信息框。锚全部相对模版 `content`（`509×694`）顶缘（单源 {@link GALLERY_GEO}），落笔前经
 * `frameX/frameY/frameLen/frameFont` 同比换算（K-186）；格 / pill 热区直读宿主传入的
 * `MetaLayout`（与 `hitTestMeta` 同引用，§20-4）。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';
import { LEVEL_DETAIL_TEXTURES } from '../config/tuning/level-detail.js';
import { LEVEL_SELECT_TEXTURES } from '../config/tuning/level-select.js';
import { beadStyleLabel } from '../config/tuning/bead-style.js';
import { TOUCH_MIN } from '../config/tuning/board-tray.js';
import { GALLERY_GEO } from '../config/tuning/gallery.js';
import { MENU_SIGNIN_DOT_R } from '../config/tuning/layout.js';
import { SHOP_CAT_SCENE_BOXES, UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';

import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK, WOOD_TOAST_INK } from '../config/wood-palette.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import { skinHallStyleIds as hallStyles } from '../config/bead-styles/registry.js';
import type { FirstClearRecord } from '../game/save-schema.js';
import type { BeadsPalette } from './palette.js';
import { withAlpha } from './palette.js';
import type { Box, GalleryModalTab, MetaButton, MetaLayout, MetaViewData } from './meta-types.js';
import { drawBeadFace } from './menu-signage.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { STAR_LABELS, isPressed } from './meta-widgets.js';
import { drawShopCat, drawWoodContentFrame, estimateLabelWidth, TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
import { UI_FONT } from './ui-theme.js';
import { drawApprenticeStudyLeg, drawL09StampsTransitionBubble } from './progressive-ui.js';
export const GALLERY_TITLE = '拼豆展厅';
export const GALLERY_CARD_TITLE = '完成纪念卡';

// ── [WXG-T-1246] 暖木内容区色（单源 = `config/wood-palette.ts`；模块级预派生 ⇒ 热路径零分配）。
const LINEN_BG = WOOD_CONTROL_INK.linenBg;
const LINEN_BORDER = WOOD_CONTROL_INK.linenBorder;
const WALNUT_INSET = WOOD_CONTROL_INK.walnutInset;
const WALNUT_INSET_BORDER = WOOD_CONTROL_INK.walnutInsetBorder;
const GOLD_ACCENT = WOOD_CONTROL_INK.goldAccent;
const WARM_CREAM_SUB = WOOD_CONTROL_INK.warmCreamSub;
const EMPTY_CELL_TEXT = withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.65);
const EMPTY_SLOT_STROKE = withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.5);
const TRAY_BG_SLICE = nineSliceFx(36, 36);
const FRAME_CARD_SLICE = nineSliceFx(32, 32);
const STAMP_CARD_SLICE = nineSliceFx(28, 28);
const PILL_SLICE = nineSliceFx(24, 16);
const CERT_PANEL_SLICE = nineSliceFx(28, 28);
const SEAL_FALLBACK_OUTER = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.9);
const SEAL_FALLBACK_INNER = withAlpha(WOOD_CONTROL_INK.dangerText, 0.85);
const FRAME_HALO_OUTER = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.24);
const FRAME_HALO_INNER = withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.52);
const GOLD_DIVIDER_FILL = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.42);
const SCROLL_TRACK_FILL = withAlpha(WOOD_CONTROL_INK.walnutInset, 0.55);
const SCROLL_THUMB_FILL = withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.78);

/** 古铜金挂锁矢量图标（对齐定稿 G03：高对比亮金锁身 + 暗木锁孔，替代暗灰位图）。 */
function drawGoldPadlock(builder: RenderModelBuilder, cx: number, cy: number, size: number): void {
  const bw = size * 0.82;
  const bh = size * 0.62;
  const bx = cx - bw / 2;
  const by = cy - bh * 0.68;
  // 锁梁（上半圆拱）
  const shackleR = bw * 0.3;
  const shackleCy = by + bh - size * 0.02;
  builder.circle(cx, shackleCy, shackleR, { stroke: WOOD_CONTROL_INK.goldAccent, lineWidth: size * 0.14 });
  // 锁体
  builder.rect(bx, by, bw, bh, {
    fill: WOOD_CONTROL_INK.goldAccent,
    stroke: WOOD_CONTROL_INK.cancelText,
    lineWidth: Math.max(1, size * 0.05),
    radius: size * 0.12,
  });
  // 锁孔
  builder.circle(cx, by + bh * 0.58, size * 0.095, { fill: WOOD_CONTROL_INK.cancelText });
  builder.rect(cx - size * 0.05, by + bh * 0.26, size * 0.1, bh * 0.32, {
    fill: WOOD_CONTROL_INK.cancelText,
    radius: size * 0.03,
  });
}
const SQ_BTN_SHADOW = withAlpha(WOOD_CONTROL_INK.shadowInk, 0.5);
const SQ_BTN_DIS_FILL = withAlpha(WOOD_CONTROL_INK.linenBorder, 0.82);
const SQ_BTN_DIS_INNER = withAlpha(WOOD_CONTROL_INK.linenBg, 0.52);
const SQ_BTN_DIS_STROKE = withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.85);
const SQ_ARROW_DIS_INK = withAlpha(WOOD_CONTROL_INK.cancelText, 0.52);
const TAB_DARK_RIM = withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.65);
const STAR_ICON_W = 24;
const STAR_ICON_H = 22.5;
const STAR_ICON_GAP = 4;
const COMPACT_ARROW_VIS = 54;

const _chevPts = new Float32Array(12);

/** 展厅圆角方形木翻页钮（对齐最新定稿 G01/G02：禁用态暖棕木可见，可用态象牙白木，几何箭头零字体偏移）。 */
function drawGallerySquareArrow(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  dir: 'left' | 'right',
  enabled: boolean,
  pressed: boolean,
  reduceMotion: boolean | undefined,
  geo: ModalFrameGeometry,
): void {
  const dy = pressed && enabled && reduceMotion !== true ? frameLen(geo, -1.5) : 0;
  const size = frameLen(geo, COMPACT_ARROW_VIS);
  const x = cx - size / 2;
  const y = cy - size / 2 + dy;
  const acy = cy + dy;
  const r = frameLen(geo, 12);
  builder.rect(x, y - frameLen(geo, 2.5), size, size, { fill: SQ_BTN_SHADOW, radius: r });
  builder.rect(x, y, size, size, {
    fill: enabled ? WOOD_CONTROL_INK.cancelBot : SQ_BTN_DIS_FILL,
    stroke: enabled ? WOOD_CONTROL_INK.cancelStroke : SQ_BTN_DIS_STROKE,
    lineWidth: frameLen(geo, 2),
    radius: r,
  });
  const inset = frameLen(geo, 3);
  builder.rect(x + inset, y + inset + frameLen(geo, 1), size - inset * 2, size - inset * 2 - frameLen(geo, 1), {
    fill: enabled ? WOOD_CONTROL_INK.cancelTop : SQ_BTN_DIS_INNER,
    radius: Math.max(0, r - inset),
  });
  // 6 顶点粗折线箭头（几何严格居中于 (cx, acy)，消除 Unicode `‹/›` 基线偏低问题）。
  const h = frameLen(geo, 10.5);
  const w = frameLen(geo, 7);
  const t = frameLen(geo, 4.2);
  const s = dir === 'left' ? -1 : 1;
  _chevPts[0] = cx + s * (-w * 0.65);     _chevPts[1] = acy + h;
  _chevPts[2] = cx + s * (w * 0.85);      _chevPts[3] = acy;
  _chevPts[4] = cx + s * (-w * 0.65);     _chevPts[5] = acy - h;
  _chevPts[6] = cx + s * (-w * 0.65 - t); _chevPts[7] = acy - h;
  _chevPts[8] = cx + s * (w * 0.85 - t);  _chevPts[9] = acy;
  _chevPts[10] = cx + s * (-w * 0.65 - t); _chevPts[11] = acy + h;
  builder.polygon(_chevPts, {
    fill: enabled ? WOOD_CONTROL_INK.cancelText : SQ_ARROW_DIS_INK,
  }, 12);
}

/** `[WXG-T-1446]` 展厅专属圆角木牌双页签（对齐最新定稿 G01/G02）：激活态浅橡木金底 + 深棕字，未激活态暗胡桃木底 + 奶油字。 */
function drawGalleryDualTabs(
  builder: RenderModelBuilder,
  left: Box,
  right: Box,
  leftLabel: string,
  rightLabel: string,
  active: 'left' | 'right',
  pressed: 'left' | 'right' | null,
  reduceMotion: boolean | undefined,
  geo: ModalFrameGeometry,
): void {
  const radius = frameLen(geo, 12);
  for (let sideIdx = 0; sideIdx < 2; sideIdx += 1) {
    const isLeft = sideIdx === 0;
    const box = isLeft ? left : right;
    const isActive = (isLeft ? 'left' : 'right') === active;
    const isDown = (isLeft ? 'left' : 'right') === pressed;
    const dy = isDown && reduceMotion !== true ? frameLen(geo, -2) : 0;
    const x = frameX(geo, box.x);
    const y = frameY(geo, box.y) + dy;
    const w = frameLen(geo, box.w);
    const h = frameLen(geo, box.h);
    if (isActive) {
      // 外层暖金柔和光晕（只描边，避免 Cocos 同容器遮盖位图）。
      const glow = frameLen(geo, 2.5);
      builder.rect(x - glow, y - glow, w + glow * 2, h + glow * 2, {
        stroke: FRAME_HALO_OUTER,
        lineWidth: frameLen(geo, 3.5),
        radius: radius + glow,
      });
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s, x, y, w, h, { fx: STAMP_CARD_SLICE });
      } else {
        builder.rect(x, y, w, h, {
          fill: WOOD_CONTROL_INK.amberTabTop,
          radius,
        });
      }
      builder.rect(x, y, w, h, {
        stroke: WOOD_CONTROL_INK.amberTabBorder,
        lineWidth: frameLen(geo, 2),
        radius,
      });
      builder.text(x + w / 2, y + h / 2, isLeft ? leftLabel : rightLabel, {
        fill: WOOD_CONTROL_INK.cancelText,
        font: frameFont(geo, UI_FONT.panelButton),
        align: 'center',
        baseline: 'middle',
      });
    } else {
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, x, y, w, h, { fx: STAMP_CARD_SLICE });
      } else {
        builder.rect(x, y, w, h, {
          fill: WALNUT_INSET,
          radius,
        });
      }
      builder.rect(x, y, w, h, {
        stroke: TAB_DARK_RIM,
        lineWidth: frameLen(geo, 1.5),
        radius,
      });
      builder.text(x + w / 2, y + h / 2, isLeft ? leftLabel : rightLabel, {
        fill: WARM_CREAM_SUB,
        font: frameFont(geo, UI_FONT.panelButton),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      });
    }
  }
}

/** `[WXG-T-1446]` 绘制 3 枚立体金/空星位图（统一切换至双宿主全量注册的 `LEVEL_DETAIL_TEXTURES`，彻底告别淡白 `☆` 缺图）。 */
function drawGalleryStarRow(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  stars: number,
  geo: ModalFrameGeometry,
  sizeScale = 1,
): void {
  const filledReady = menuBitmapReady(LEVEL_DETAIL_TEXTURES.starFilled);
  const emptyReady = menuBitmapReady(LEVEL_DETAIL_TEXTURES.starEmpty);
  if (!filledReady && !emptyReady) {
    builder.text(cx, cy, STAR_LABELS[stars] ?? STAR_LABELS[0]!, {
      fill: GOLD_ACCENT,
      font: frameFont(geo, UI_FONT.labelBold),
      align: 'center',
      baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
    return;
  }
  const sw = frameLen(geo, STAR_ICON_W * sizeScale);
  const sh = frameLen(geo, STAR_ICON_H * sizeScale);
  const gap = frameLen(geo, STAR_ICON_GAP * sizeScale);
  const startX = cx - (sw * 3 + gap * 2) / 2;
  const y = cy - sh / 2;
  for (let s = 0; s < 3; s += 1) {
    const tex = s < stars ? LEVEL_DETAIL_TEXTURES.starFilled : LEVEL_DETAIL_TEXTURES.starEmpty;
    const x = startX + s * (sw + gap);
    if (menuBitmapReady(tex)) {
      builder.blit(tex, x, y, sw, sh);
    } else {
      builder.text(x + sw / 2, cy, s < stars ? '★' : '☆', {
        fill: s < stars ? GOLD_ACCENT : EMPTY_CELL_TEXT,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'center',
        baseline: 'middle',
      });
    }
  }
}

export function formatDurationMmSs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '00:00';
  const total = Math.round(ms / 1000);
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatDateYmd(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** `[WXG-T-1334 §3.6]` 双页签态作品墙整体下移量（页签带 8+56+4 = 68；`wallTopDown = 104+68 = 172`，底缘 `741 ≤ 794` 零裁切）。 */
export const GALLERY_TAB_OFFSET = 68;
/** 印章册每页枚数（2 列 × 4 行）。 */
export const STAMPS_PAGE_SIZE = 8;
const STAMPS_GRID_TOP_DOWN = 132;
const STAMPS_COL_GAP = 14;
const STAMPS_ROW_GAP = 12;
const STAMPS_CARD_W = 247.5;
const STAMPS_CARD_H = 122;
const STAMPS_BAR_TOP_DOWN = 76;
const STAMPS_BAR_H = 46;
const STAMPS_BAR_INSET_X = 0;
const STAMPS_PAGER_RISE = 28;
const STAMPS_PAGER_GAP = 56;
const STAMPS_SEAL_X = 46;
const STAMPS_SEAL_R = 30;
const STAMPS_TEXT_X = 88;
const STAMPS_TITLE_CY = 32;
const STAMPS_DESC_CY = 64;
const STAMPS_REWARD_CY = 98;
const STAMPS_NEW_DOT_INSET = 14;

/** 印章册总页数（至少 1 页）。 */
export function stampsTotalPages(totalCount: number): number {
  if (!(totalCount > 0)) return 1;
  return Math.max(1, Math.ceil(totalCount / STAMPS_PAGE_SIZE));
}

function clampStampsPage(page: number, totalPages: number): number {
  const total = totalPages > 0 ? totalPages : 1;
  const n = Number.isFinite(page) ? Math.floor(page) : 0;
  return n < 0 ? 0 : n > total - 1 ? total - 1 : n;
}

/**
 * `[WXG-T-1334 §3.6]` 印章册当页卡盒单源（2×4 卡 `247.5×122`，`gridTopDown = 132, colGap = 14, rowGap = 12`）。
 * 页码先钳到 `[0, totalPages-1]`，只返回当页实际枚数（无幽灵卡）；绘制腿按同式标量推导，零每帧分配。
 */
export function stampsCardBoxes(content: Box, page: number, totalCount: number): Box[] {
  const p = clampStampsPage(page, stampsTotalPages(totalCount));
  const offset = p * STAMPS_PAGE_SIZE;
  const count = Math.max(0, Math.min(STAMPS_PAGE_SIZE, totalCount - offset));
  const top = content.y + content.h;
  const boxes: Box[] = [];
  for (let i = 0; i < count; i += 1) {
    const row = (i / 2) | 0;
    const col = i % 2;
    boxes.push({
      x: content.x + col * (STAMPS_CARD_W + STAMPS_COL_GAP),
      y: top - STAMPS_GRID_TOP_DOWN - row * (STAMPS_CARD_H + STAMPS_ROW_GAP) - STAMPS_CARD_H,
      w: STAMPS_CARD_W,
      h: STAMPS_CARD_H,
    });
  }
  return boxes;
}

/** `[WXG-T-1334 §3.6]` 印章册底部分页器盒（`y = content.y + 28`，`88²` 热区，标签居中于两钮之间）。 */
export function stampsPagerBoxes(content: Box): {
  readonly prev: Box;
  readonly next: Box;
  readonly labelCx: number;
  readonly labelCy: number;
} {
  const cx = content.x + content.w / 2;
  const y = content.y + STAMPS_PAGER_RISE;
  const size = TOUCH_MIN;
  return {
    prev: { x: cx - STAMPS_PAGER_GAP - size, y, w: size, h: size },
    next: { x: cx + STAMPS_PAGER_GAP, y, w: size, h: size },
    labelCx: cx,
    labelCy: y + size / 2,
  };
}

/**
 * 热路径零分配（同 `signin-content.ts` 模具）：内容腿为模块级函数 ⇒ 数据 / 版面经模块级槽位
 * **同帧**消费（⛔ 不持状态，L5）；钮行 = 模块级预分配槽，仅就地写 `pressed`。
 */
let _galleryData: MetaViewData | null = null;
let _galleryLayout: readonly MetaButton[] = [];
let _galleryPalette: BeadsPalette | null = null;
let _galleryDualTab: GalleryModalTab | null = null;
/** 场景 3 空态咪豆绘制盒写槽（热路径零分配）。 */
const _galleryCatBox = { x: 0, y: 0, w: 0, h: 0 };
const _cardBtns: MutableDialogButtonSpec[] = [
  { label: '禅意重拼', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '分享海报', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];

/**
 * 作品墙内容腿：顶栏凹槽条（双行读数）→ `‹ ›` 翻页 → 3×3 收藏墙（格与翻页均读 `layout.buttons` 同引用）。
 * `tabOffset` = 双页签下移量（兼容门传 0）；`showCat` 仅在双页签 `'wall'` 页且零收藏时画场景 3 咪豆。
 */
function drawGalleryWallLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry, tabOffset: number, showCat: boolean): void {
  const data = _galleryData as MetaViewData;
  const pal = _galleryPalette as BeadsPalette;
  const g = GALLERY_GEO;
  const c = g.cell;
  const cx = content.x + content.w / 2;
  const top = content.y + content.h;
  // [WXG-T-1446] 顶栏简洁暗胡桃木横条 + 中央内凹铭牌（去四角铆钉避免贴撞 `< / >` 钮，对齐定稿 G01）。
  const bar = g.band.topBar;
  const barH = frameLen(geo, bar.h);
  const barW = frameLen(geo, bar.w);
  const headerH = barH + frameLen(geo, 8);
  const headerY = top - frameLen(geo, bar.topDown + tabOffset) - barH - frameLen(geo, 4);
  const headerR = frameLen(geo, 16);
  builder.rect(content.x, headerY, content.w, headerH, {
    fill: WOOD_CONTROL_INK.contentBg,
    stroke: WALNUT_INSET_BORDER,
    lineWidth: frameLen(geo, 1.5),
    radius: headerR,
  });
  const panelY = top - frameLen(geo, bar.topDown + tabOffset) - barH;
  builder.rect(cx - barW / 2, panelY, barW, barH, {
    fill: WALNUT_INSET,
    stroke: WALNUT_INSET_BORDER,
    lineWidth: frameLen(geo, 1.5),
    radius: frameLen(geo, bar.radius),
  });
  const statCy = top - frameLen(geo, bar.statCyDown + tabOffset);
  const leftStat = `收藏 ${data.galleryTotalCleared ?? 0}/${data.galleryTotalLevels ?? 0}`;
  const rightStat = `${data.galleryTotalStars ?? 0}/${data.galleryMaxStars ?? 0}`;
  const statFont = frameFont(geo, UI_FONT.labelBold);
  if (menuBitmapReady(LEVEL_DETAIL_TEXTURES.starFilled)) {
    const sw = frameLen(geo, 22);
    const sh = frameLen(geo, 21);
    const gap = frameLen(geo, 9);
    const lw = estimateLabelWidth(leftStat, statFont);
    const rw = estimateLabelWidth(rightStat, statFont);
    const totalW = lw + gap + sw + gap + rw;
    const startX = cx - totalW / 2;
    builder.text(startX, statCy, leftStat, {
      fill: WOOD_CONTENT_TEXT, font: statFont, align: 'left', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
    builder.blit(LEVEL_DETAIL_TEXTURES.starFilled, startX + lw + gap, statCy - sh / 2, sw, sh);
    builder.text(startX + lw + gap + sw + gap, statCy, rightStat, {
      fill: WOOD_CONTENT_TEXT, font: statFont, align: 'left', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
  } else {
    builder.text(cx, statCy, `${leftStat}  ★ ${rightStat}`, {
      fill: WOOD_CONTENT_TEXT, font: statFont, align: 'center', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
  }
  // T-Fix-01：当前大关标题行同时渲染章内收藏比；[WXG-T-1246] 改 `goldAccent` 高对比。
  builder.text(cx, top - frameLen(geo, bar.arcCyDown + tabOffset),
    `${data.galleryArcTitle ?? ''} · ${data.galleryArcCleared ?? 0}/${data.galleryArcTotal ?? 0}`, {
      fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
  const slots = data.gallerySlots;
  const levels = data.galleryLevels;
  // `[WXG-T-1446 · DS_G01]` 3×3 展墙木托盘：与顶栏/双页签严格左右齐平（`content.x / content.w`），四边对称留白 18px。
  const wallTopY = top - frameLen(geo, g.band.wallTopDown + tabOffset);
  const wallH = frameLen(geo, g.wall.pitchY * 2 + g.wall.cellH);
  const trayPadTop = frameLen(geo, 18);
  const trayPadBot = frameLen(geo, 18);
  if (menuBitmapReady(LEVEL_SELECT_TEXTURES.tray)) {
    builder.blit(
      LEVEL_SELECT_TEXTURES.tray,
      content.x,
      wallTopY - wallH - trayPadBot,
      content.w,
      wallH + trayPadTop + trayPadBot,
      { fx: TRAY_BG_SLICE },
    );
  }
  for (let i = 0; i < _galleryLayout.length; i += 1) {
    const button = _galleryLayout[i]!;
    const b = button.box;
    const x = frameX(geo, b.x);
    const y = frameY(geo, b.y);
    const w = frameLen(geo, b.w);
    const h = frameLen(geo, b.h);
    if (button.id === 'gallery-prev-arc' || button.id === 'gallery-next-arc') {
      const prev = button.id === 'gallery-prev-arc';
      const disabled = prev ? (data.galleryArcIndex ?? 0) <= 0 : (data.galleryArcIndex ?? 0) >= (data.galleryArcCount ?? 1) - 1;
      // 热区保持 88×88；视觉上居中绘制圆角方形木翻页钮（对齐最新定稿 G01）。
      drawGallerySquareArrow(builder, x + w / 2, y + h / 2, prev ? 'left' : 'right', !disabled,
        isPressed(data, button.id), data.reduceMotion, geo);
      continue;
    }
    if (button.id !== 'gallery-pick') continue;
    const slot = button.slot ?? 0;
    const levelIdx = slots?.[slot] ?? -1;
    const level = levelIdx >= 0 ? levels?.[slot] : undefined;
    const cleared = levelIdx >= 0 && (data.starsByLevel[levelIdx] ?? 0) > 0;
    // [WXG-T-1446 · DS_G01] 已收藏与未收藏共享同一正方格框单源（148×148 居中于 154 宽格，底部 30px 专属星带）。
    const fw = w - frameLen(geo, 6);
    const fh = Math.min(fw, h - frameLen(geo, 30));
    const fx = x + (w - fw) / 2;
    const fy = y + h - fh;
    if (level !== undefined && cleared) {
      const artInset = frameLen(geo, 18);
      const matX = fx + artInset;
      const matY = fy + artInset;
      const matW = fw - artInset * 2;
      const matH = fh - artInset * 2;
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryFrameCard)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.galleryFrameCard, fx, fy, fw, fh, { fx: FRAME_CARD_SLICE });
      } else {
        drawWoodContentFrame(builder, fx, fy, fw, fh, false);
        builder.rect(fx + frameLen(geo, 8), fy + frameLen(geo, 8), fw - frameLen(geo, 16), fh - frameLen(geo, 16), {
          fill: LINEN_BG,
          stroke: LINEN_BORDER,
          lineWidth: frameLen(geo, 1),
          radius: frameLen(geo, c.matRadius),
        });
      }
      drawBeadFace(builder, level, matX, matY, matW, matH, pal,
        undefined, data.beadStyle, data.beadSize, 'center', false, undefined, true);
      drawGalleryStarRow(builder, x + w / 2, fy - frameLen(geo, 16), data.starsByLevel[levelIdx] ?? 0, geo, 1.16);
    } else {
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.gallerySlotEmpty)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.gallerySlotEmpty, fx, fy, fw, fh, { fx: STAMP_CARD_SLICE });
      } else {
        builder.rect(fx, fy, fw, fh, {
          fill: WALNUT_INSET,
          stroke: WALNUT_INSET_BORDER,
          lineWidth: frameLen(geo, c.emptyStroke),
          radius: frameLen(geo, c.emptyRadius),
        });
        const dashIn = frameLen(geo, c.emptyInset);
        builder.rect(fx + dashIn, fy + dashIn, fw - dashIn * 2, fh - dashIn * 2, {
          stroke: EMPTY_SLOT_STROKE,
          lineWidth: frameLen(geo, c.emptyStroke),
          radius: frameLen(geo, c.emptyRadius),
        });
      }
      builder.text(fx + fw / 2, fy + fh / 2, level === undefined ? '' : '未收藏', {
        fill: EMPTY_CELL_TEXT, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
      });
    }
  }
  if (showCat && (data.galleryTotalCleared ?? 0) === 0) {
    // 场景 3（spec §3.4）：`content` 右下角 `144×144`，设计坐标取自单源 `content` 再经 `geo` 同比缩放。
    const dc = computeDialogLayout('tall', 0, true).content;
    const spec = SHOP_CAT_SCENE_BOXES.galleryEmpty;
    _galleryCatBox.x = dc.x + dc.w - spec.insetRight - spec.w;
    _galleryCatBox.y = dc.y + spec.insetBottom;
    _galleryCatBox.w = spec.w;
    _galleryCatBox.h = spec.h;
    drawShopCat(builder, _galleryCatBox, data.shopCat, data.shopCatTimeSec ?? 0, data.reduceMotion, geo);
  }
}

/** 兼容入口：缺省投影（旧展厅墙，零偏移零咪豆）；双页签态走 {@link drawGalleryDualLeg}。 */
function drawGalleryContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  drawGalleryWallLeg(builder, content, geo, 0, false);
}

/** 双页签顶部「作品墙｜手艺印章」+ 未读红点（`data.stamps.hasUnread`，半径 `MENU_SIGNIN_DOT_R`）。 */
function drawGalleryTabs(builder: RenderModelBuilder, active: GalleryModalTab, geo: ModalFrameGeometry): void {
  const data = _galleryData as MetaViewData;
  const pal = _galleryPalette as BeadsPalette;
  let left: MetaButton | undefined;
  let right: MetaButton | undefined;
  let pressedSide: 'left' | 'right' | null = null;
  for (let i = 0; i < _galleryLayout.length; i += 1) {
    const b = _galleryLayout[i]!;
    if (b.id === 'gallery-tab-wall') {
      left = b;
      if (data.pressed === b) pressedSide = 'left';
    } else if (b.id === 'gallery-tab-stamps') {
      right = b;
      if (data.pressed === b) pressedSide = 'right';
    }
  }
  if (left === undefined || right === undefined) return;
  // `[WXG-T-1360 / WXG-T-1446]` 右页签归属：`'apprentice'` ⇒ 工坊研习；缺省 `'stamps'` ⇒ 手艺印章。
  const apprenticeTab = data.galleryRightTab === 'apprentice';
  drawGalleryDualTabs(builder, left.box, right.box, '作品墙', apprenticeTab ? '工坊研习' : '手艺印章', active === 'stamps' ? 'right' : 'left', pressedSide, data.reduceMotion, geo);
  if (!apprenticeTab && data.stamps?.hasUnread === true) {
    builder.circle(
      frameX(geo, right.box.x + right.box.w - MENU_SIGNIN_DOT_R - 2),
      frameY(geo, right.box.y + right.box.h - MENU_SIGNIN_DOT_R - 2),
      frameLen(geo, MENU_SIGNIN_DOT_R),
      { fill: pal.danger, stroke: pal.panel, lineWidth: frameLen(geo, 2) },
    );
  }
}

/**
 * 印章册内容腿（`'stamps'` 页）：汇总条 → 2×4 印章卡（当页实际枚数）→ 底部分页器。
 * 全部设计坐标由 `computeDialogLayout('tall', 0, true).content` 与布局缓存钮盒推导，
 * ⛔ 每帧不生成盒数组；色值只引 `WOOD_CONTROL_INK` / `palette`（零裸 hex）。
 */
function drawStampsLeg(builder: RenderModelBuilder, geo: ModalFrameGeometry): void {
  const data = _galleryData as MetaViewData;
  const pal = _galleryPalette as BeadsPalette;
  const dc = computeDialogLayout('tall', 0, true).content;
  const top = dc.y + dc.h;
  const stamps = data.stamps;
  const totalCount = stamps?.totalCount ?? 16;
  const unlocked = stamps?.unlockedCount ?? 0;
  const totalPages = stampsTotalPages(totalCount);
  const page = clampStampsPage(data.stampsPage ?? 0, totalPages);
  const barX = frameX(geo, dc.x + STAMPS_BAR_INSET_X);
  const barW = frameLen(geo, dc.w - STAMPS_BAR_INSET_X * 2);
  const barH = frameLen(geo, STAMPS_BAR_H);
  const barY = frameY(geo, top - STAMPS_BAR_TOP_DOWN - STAMPS_BAR_H);
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, barX, barY, barW, barH, { fx: STAMP_CARD_SLICE });
  } else {
    builder.rect(barX, barY, barW, barH, {
      fill: WALNUT_INSET,
      stroke: WALNUT_INSET_BORDER,
      lineWidth: frameLen(geo, 1.5),
      radius: frameLen(geo, UI_CONTAINER.radiusChip),
    });
  }
  // `[WXG-T-1446]` 保持测试精确双空格串 `手艺印章  已收集 ${unlocked}/${totalCount}`；有头衔时左右分排防重叠。
  const badge = data.apprenticeSummaryBadge ?? '';
  const summaryCy = frameY(geo, top - STAMPS_BAR_TOP_DOWN - STAMPS_BAR_H / 2);
  if (badge !== '') {
    builder.text(
      frameX(geo, dc.x + STAMPS_BAR_INSET_X + 28),
      summaryCy,
      `手艺印章  已收集 ${unlocked}/${totalCount}`,
      {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.cell), align: 'left', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      },
    );
    builder.text(
      frameX(geo, dc.x + dc.w - STAMPS_BAR_INSET_X - 28),
      summaryCy,
      `当前头衔：${badge}`,
      {
        fill: GOLD_ACCENT,
        font: frameFont(geo, UI_FONT.cell),
        align: 'right',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      },
    );
  } else {
    builder.text(
      frameX(geo, dc.x + dc.w / 2),
      summaryCy,
      `手艺印章  已收集 ${unlocked}/${totalCount}`,
      {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      },
    );
  }
  const items = stamps?.items ?? [];
  const offset = page * STAMPS_PAGE_SIZE;
  for (let i = 0; i < STAMPS_PAGE_SIZE; i += 1) {
    const item = items[offset + i];
    if (item === undefined) break;
    const row = (i / 2) | 0;
    const col = i % 2;
    const cardX = dc.x + col * (STAMPS_CARD_W + STAMPS_COL_GAP);
    const cardTop = top - STAMPS_GRID_TOP_DOWN - row * (STAMPS_CARD_H + STAMPS_ROW_GAP);
    const cardY = cardTop - STAMPS_CARD_H;
    const cardBgTex = item.unlocked ? DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s : DIALOG_CONTENT_TEXTURES.stampCardLocked9s;
    const cardBgReady = menuBitmapReady(cardBgTex);
    if (cardBgReady) {
      builder.blit(cardBgTex, frameX(geo, cardX), frameY(geo, cardY), frameLen(geo, STAMPS_CARD_W), frameLen(geo, STAMPS_CARD_H), { fx: STAMP_CARD_SLICE });
    } else {
      drawWoodContentFrame(builder, frameX(geo, cardX), frameY(geo, cardY), frameLen(geo, STAMPS_CARD_W), frameLen(geo, STAMPS_CARD_H), false);
    }
    const sealCx = frameX(geo, cardX + STAMPS_SEAL_X);
    const sealCy = frameY(geo, cardTop - STAMPS_CARD_H / 2);
    const sealR = frameLen(geo, STAMPS_SEAL_R);
    if (item.unlocked) {
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampSealUnlocked)) {
        const sSize = sealR * 2.08;
        builder.blit(DIALOG_CONTENT_TEXTURES.stampSealUnlocked, sealCx - sSize / 2, sealCy - sSize / 2, sSize, sSize);
      } else {
        builder.circle(sealCx, sealCy, sealR, { fill: SEAL_FALLBACK_OUTER });
        builder.circle(sealCx, sealCy, frameLen(geo, STAMPS_SEAL_R * 0.72), { fill: WALNUT_INSET });
        builder.circle(sealCx, sealCy, frameLen(geo, STAMPS_SEAL_R * 0.5), { fill: SEAL_FALLBACK_INNER });
      }
    } else if (menuBitmapReady(MENU_TEXTURES.lock)) {
      // 同容器 Cocos 渲染下 `Graphics` 盖 `BlitLayerUI` ⇒ 锁位图就绪时外圈只画描边，⛔ 不填实底！
      builder.circle(sealCx, sealCy, sealR, {
        stroke: WALNUT_INSET_BORDER,
        lineWidth: frameLen(geo, 2),
      });
      const lw = frameLen(geo, 26);
      const lh = frameLen(geo, 29);
      builder.blit(MENU_TEXTURES.lock, sealCx - lw / 2, sealCy - lh / 2, lw, lh);
    } else {
      builder.circle(sealCx, sealCy, sealR, {
        fill: WALNUT_INSET,
        stroke: WALNUT_INSET_BORDER,
        lineWidth: frameLen(geo, 2),
      });
    }
    const textX = frameX(geo, cardX + STAMPS_TEXT_X);
    const onLightOak = item.unlocked && cardBgReady;
    builder.text(textX, frameY(geo, cardTop - STAMPS_TITLE_CY), item.title, {
      fill: item.unlocked ? (onLightOak ? WOOD_CONTROL_INK.linenText : WOOD_CONTENT_TEXT) : EMPTY_CELL_TEXT,
      font: frameFont(geo, UI_FONT.labelBold),
      align: 'left',
      baseline: 'middle',
      ...(onLightOak ? {} : { shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 } }),
    });
    builder.text(textX, frameY(geo, cardTop - STAMPS_DESC_CY), item.desc, {
      fill: item.unlocked ? (onLightOak ? WOOD_CONTROL_INK.contentBg : WARM_CREAM_SUB) : EMPTY_CELL_TEXT,
      font: frameFont(geo, UI_FONT.cell),
      align: 'left',
      baseline: 'middle',
    });
    builder.text(textX, frameY(geo, cardTop - STAMPS_REWARD_CY), `+${item.rewardCoins}豆`, {
      fill: item.unlocked ? (onLightOak ? WOOD_CONTROL_INK.amberTabBot : GOLD_ACCENT) : EMPTY_CELL_TEXT,
      font: frameFont(geo, UI_FONT.cell),
      align: 'left',
      baseline: 'middle',
    });
    if (item.isNew) {
      builder.circle(
        frameX(geo, cardX + STAMPS_CARD_W - STAMPS_NEW_DOT_INSET),
        frameY(geo, cardTop - STAMPS_NEW_DOT_INSET),
        frameLen(geo, MENU_SIGNIN_DOT_R),
        { fill: pal.danger, stroke: pal.panel, lineWidth: frameLen(geo, 2) },
      );
    }
  }
  if (totalPages > 1) {
    let pagerPrev: MetaButton | undefined;
    let pagerNext: MetaButton | undefined;
    let pressedPager: 'prev' | 'next' | null = null;
    for (let i = 0; i < _galleryLayout.length; i += 1) {
      const b = _galleryLayout[i]!;
      if (b.id === 'stamps-page-prev') {
        pagerPrev = b;
        if (data.pressed === b) pressedPager = 'prev';
      } else if (b.id === 'stamps-page-next') {
        pagerNext = b;
        if (data.pressed === b) pressedPager = 'next';
      }
    }
    if (pagerPrev !== undefined && pagerNext !== undefined) {
      // `[WXG-T-1446]` 保持 88×88 热区；视觉上居中绘制圆角方形木分页钮，贴合最新定稿 G02 `‹ 1 / 2 ›`。
      const prevPx = frameX(geo, pagerPrev.box.x + pagerPrev.box.w / 2);
      const prevPy = frameY(geo, pagerPrev.box.y + pagerPrev.box.h / 2);
      drawGallerySquareArrow(builder, prevPx, prevPy, 'left', page > 0, pressedPager === 'prev', data.reduceMotion, geo);
      const nextPx = frameX(geo, pagerNext.box.x + pagerNext.box.w / 2);
      const nextPy = frameY(geo, pagerNext.box.y + pagerNext.box.h / 2);
      drawGallerySquareArrow(builder, nextPx, nextPy, 'right', page < totalPages - 1, pressedPager === 'next', data.reduceMotion, geo);
      builder.text(
        frameX(geo, (pagerPrev.box.x + pagerPrev.box.w + pagerNext.box.x) / 2),
        frameY(geo, pagerPrev.box.y + pagerPrev.box.h / 2),
        `${page + 1}/${totalPages}`,
        {
          fill: WOOD_CONTENT_TEXT,
          font: frameFont(geo, UI_FONT.panelButton),
          align: 'center',
          baseline: 'middle',
          shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
        },
      );
    }
  }
  // `[WXG-T-1360]` L09 首次开启印章页签的过渡气泡（仅壳层投影为 true 时绘制）。
  if (data.showL09StampsTransitionBubble === true) {
    drawL09StampsTransitionBubble(builder, geo, pal);
  }
}

/** 双页签内容腿：页签 → 印章册或作品墙（整体下移 `GALLERY_TAB_OFFSET` + 空态场景 3 咪豆）。 */
function drawGalleryDualLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  const tab: GalleryModalTab = _galleryDualTab === 'stamps' ? 'stamps' : 'wall';
  drawGalleryTabs(builder, tab, geo);
  if (tab === 'stamps') {
    const data = _galleryData as MetaViewData;
    // `[WXG-T-1360]` 右页签归属工坊研习且投影非空 ⇒ 走学徒研习腿（否则原印章册腿）。
    if (data.galleryRightTab === 'apprentice' && data.apprenticeStudy !== undefined && data.apprenticeStudy !== null) {
      drawApprenticeStudyLeg(builder, geo, data.apprenticeStudy, _galleryPalette as BeadsPalette);
      return;
    }
    drawStampsLeg(builder, geo);
    return;
  }
  drawGalleryWallLeg(builder, content, geo, GALLERY_TAB_OFFSET, true);
}

/** 纪念卡内容腿：副标题 → 珠面 → 提示 → 4 材质 pill → 信息框（三行读数）。 */
function drawCardContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  const data = _galleryData as MetaViewData;
  const pal = _galleryPalette as BeadsPalette;
  const g = GALLERY_GEO;
  const cx = content.x + content.w / 2;
  const top = content.y + content.h;
  const idx = data.galleryCardLevelIndex ?? -1;
  const seq = data.galleryCardSeq ?? idx + 1;
  const level = data.galleryCardLevel;
  // T-Fix-05 ③：副标题含作品名（`level.name` 存在时）。
  const subtitle = level?.name !== undefined
    ? `${data.galleryCardChapterTitle ?? ''} · ${level.name} #${seq}`
    : `${data.galleryCardChapterTitle ?? ''} · #${seq}`;
  // `[WXG-T-1446 · 版式 D]` 统一深棕胶囊副标题铭牌（高 34 完整落于内容带顶内，距下方画框光晕留足 10px）。
  const pillH = frameLen(geo, 34);
  const pillW = frameLen(geo, Math.max(210, Math.min(content.w - 32, subtitle.length * 20 + 52)));
  const pillCy = top - frameLen(geo, g.cardBand.subtitleCyDown);
  builder.rect(cx - pillW / 2, pillCy - pillH / 2, pillW, pillH, {
    fill: WALNUT_INSET,
    stroke: WOOD_CONTROL_INK.linenBorder,
    lineWidth: frameLen(geo, 1.5),
    radius: pillH / 2,
  });
  builder.text(cx, pillCy, subtitle, {
    fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
  });
  // [WXG-T-1446 · DS_G03] 双层暖金描边光晕（只描边不填实底，防 Cocos 遮挡位图画框）+ 246² 装裱画框 + 194² 豆画。
  const band = g.cardBand;
  const frameSize = frameLen(geo, band.frameSize);
  const frameL = cx - frameSize / 2;
  const frameB = top - frameLen(geo, band.frameTopDown) - frameSize;
  const haloOut = frameLen(geo, 8);
  const haloIn = frameLen(geo, 3.5);
  builder.rect(frameL - haloOut, frameB - haloOut, frameSize + haloOut * 2, frameSize + haloOut * 2, {
    stroke: FRAME_HALO_OUTER,
    lineWidth: frameLen(geo, 5),
    radius: frameLen(geo, 16),
  });
  builder.rect(frameL - haloIn, frameB - haloIn, frameSize + haloIn * 2, frameSize + haloIn * 2, {
    stroke: FRAME_HALO_INNER,
    lineWidth: frameLen(geo, 2.5),
    radius: frameLen(geo, 12),
  });
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryFrameCard)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.galleryFrameCard, frameL, frameB, frameSize, frameSize, { fx: FRAME_CARD_SLICE });
  } else {
    drawWoodContentFrame(builder, frameL, frameB, frameSize, frameSize, false);
    const matInset = frameLen(geo, band.frameInset);
    builder.rect(frameL + matInset, frameB + matInset, frameSize - matInset * 2, frameSize - matInset * 2, {
      fill: LINEN_BG,
      radius: frameLen(geo, band.frameRadius),
    });
  }
  const bead = frameLen(geo, band.beadSize);
  if (level !== undefined) {
    drawBeadFace(builder, level, cx - bead / 2, top - frameLen(geo, band.beadTopDown) - bead,
      bead, bead, pal, undefined, data.galleryPreviewStyle ?? data.beadStyle, data.beadSize, 'center', false, undefined, true);
  }
  // `[WXG-T-1446]` 单行横滑材质胶囊（509px 可视 2.5 颗，支持左右拖动查看全部 8 款材质）。
  const styles = hallStyles();
  const owned = data.galleryOwnedStyles;
  const st = g.cardStyles;
  const scrollX = Math.max(0, data.galleryStyleScrollX ?? 0);
  const stripY = top - frameLen(geo, band.stylesTopDown + st.h);
  // `[WXG-T-1446]` 外层 `drawDialogTemplate(clipContent: true)` 已按 `content.x / content.w` 裁切；
  // 禁在此嵌套第二次 `builder.clip/unclip`（Cocos `UiScopeTree` 同容器每帧只支持一次裁切，嵌套会触发
  // 全局 `clipHost` 回退且被内层 `unclip` 错杀外层 `_scopedClip`，导致胶囊/证书/星章全沉底遮挡）。
  for (let i = 0; i < _galleryLayout.length; i += 1) {
    const button = _galleryLayout[i]!;
    if (button.id !== 'gallery-select-style') continue;
    const slot = button.slot ?? 0;
    const styleId = styles[slot] ?? '';
    const has = owned?.[slot] === true;
    const selected = styleId === data.galleryPreviewStyle;
    const b = button.box;
    const x = frameX(geo, b.x - scrollX);
    const w = frameLen(geo, b.w);
    const visualH = frameLen(geo, st.visualH);
    const visualY = frameY(geo, b.y + (b.h - st.visualH) / 2);
    if (x + w < content.x - frameLen(geo, 16) || x > content.x + content.w + frameLen(geo, 16)) continue;
    const pillRadius = visualH / 2;
    if (selected) {
      // 外层暖金柔和光晕 + 略缩内描边（彻底消除 `radius === h/2` 时的左右尖角！）
      const glow = frameLen(geo, 2.5);
      builder.rect(x - glow, visualY - glow, w + glow * 2, visualH + glow * 2, {
        stroke: FRAME_HALO_OUTER,
        lineWidth: frameLen(geo, 4),
        radius: pillRadius + glow,
      });
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryPillActive9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.galleryPillActive9s, x, visualY, w, visualH, { fx: PILL_SLICE });
      } else {
        builder.rect(x, visualY, w, visualH, {
          fill: WOOD_CONTROL_INK.amberTabTop,
          radius: pillRadius,
        });
      }
      builder.rect(x + frameLen(geo, 0.5), visualY + frameLen(geo, 0.5), w - frameLen(geo, 1), visualH - frameLen(geo, 1), {
        stroke: WOOD_CONTROL_INK.amberTabBorder,
        lineWidth: frameLen(geo, 1.5),
        radius: (visualH - frameLen(geo, 1)) / 2,
      });
    } else if (has) {
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryPillOwned9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.galleryPillOwned9s, x, visualY, w, visualH, { fx: PILL_SLICE });
      } else if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s, x, visualY, w, visualH, { fx: STAMP_CARD_SLICE });
      } else {
        builder.rect(x, visualY, w, visualH, {
          fill: WALNUT_INSET,
          stroke: WALNUT_INSET_BORDER,
          lineWidth: frameLen(geo, 1.5),
          radius: pillRadius,
        });
      }
      builder.rect(x + frameLen(geo, 0.5), visualY + frameLen(geo, 0.5), w - frameLen(geo, 1), visualH - frameLen(geo, 1), {
        stroke: WALNUT_INSET_BORDER,
        lineWidth: frameLen(geo, 1),
        radius: (visualH - frameLen(geo, 1)) / 2,
      });
    } else {
      if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryPillDark9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.galleryPillDark9s, x, visualY, w, visualH, { fx: PILL_SLICE });
      } else if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
        builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, x, visualY, w, visualH, { fx: STAMP_CARD_SLICE });
      } else {
        builder.rect(x, visualY, w, visualH, {
          fill: WOOD_TOAST_INK.bgMid,
          radius: pillRadius,
        });
      }
      builder.rect(x + frameLen(geo, 0.5), visualY + frameLen(geo, 0.5), w - frameLen(geo, 1), visualH - frameLen(geo, 1), {
        stroke: TAB_DARK_RIM,
        lineWidth: frameLen(geo, 1),
        radius: (visualH - frameLen(geo, 1)) / 2,
      });
    }
    const label = beadStyleLabel(styleId);
    if (!has) {
      const lockSize = frameLen(geo, 22);
      builder.text(x + (w - lockSize) / 2 - frameLen(geo, 2), visualY + visualH / 2, label, {
        fill: WARM_CREAM_SUB,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      });
      drawGoldPadlock(builder, x + w - frameLen(geo, 26), visualY + visualH / 2, lockSize);
    } else {
      builder.text(x + w / 2, visualY + visualH / 2, label, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      });
    }
  }
  // 细巧横滑指示条（提示玩家可左右拖动浏览全部 8 款材质）。
  const totalStyleW = styles.length > 0 ? (styles.length - 1) * st.pitchX + st.w : 0;
  if (totalStyleW > 509) {
    const trackW = frameLen(geo, 148);
    const trackH = frameLen(geo, 4);
    const trackX = cx - trackW / 2;
    const trackY = stripY + frameLen(geo, 6);
    const maxScroll = Math.max(1, totalStyleW - 509);
    const ratio = Math.max(0.2, Math.min(0.65, 509 / totalStyleW));
    const thumbW = trackW * ratio;
    const progress = Math.max(0, Math.min(1, scrollX / maxScroll));
    builder.rect(trackX, trackY, trackW, trackH, { fill: SCROLL_TRACK_FILL, radius: trackH / 2 });
    builder.rect(trackX + (trackW - thumbW) * progress, trackY, thumbW, trackH, { fill: SCROLL_THUMB_FILL, radius: trackH / 2 });
  }
  // `[WXG-T-1446 · DS_G03]` 双金线深胡桃木证书框：优先走 `galleryCertPanel9s`（自带双金花角，零重复矢量框）。
  const info = g.cardInfo;
  const infoW = frameLen(geo, info.w);
  const infoH = frameLen(geo, info.h);
  const infoX = cx - infoW / 2;
  const infoY = top - frameLen(geo, band.infoTopDown) - infoH;
  const certReady = menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryCertPanel9s);
  if (certReady) {
    builder.blit(DIALOG_CONTENT_TEXTURES.galleryCertPanel9s, infoX, infoY, infoW, infoH, { fx: CERT_PANEL_SLICE });
  } else if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, infoX, infoY, infoW, infoH, { fx: STAMP_CARD_SLICE });
  } else {
    builder.rect(infoX, infoY, infoW, infoH, {
      fill: WALNUT_INSET,
      stroke: WOOD_CONTROL_INK.linenBorder,
      lineWidth: frameLen(geo, 2),
      radius: frameLen(geo, 16),
    });
  }
  if (!certReady) {
    const lineInset = frameLen(geo, 8);
    builder.rect(infoX + lineInset, infoY + lineInset, infoW - lineInset * 2, infoH - lineInset * 2, {
      stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.45),
      lineWidth: frameLen(geo, 1),
      radius: frameLen(geo, 10),
    });
  }
  // 细金横分隔线（与正文左对齐，右端止于大号火漆章左侧 20px）。
  const textX = infoX + frameLen(geo, info.padX);
  builder.rect(textX, infoY + frameLen(geo, 62), infoW - frameLen(geo, info.padX + 134), frameLen(geo, 1.5), {
    fill: GOLD_DIVIDER_FILL,
  });
  const first: FirstClearRecord | undefined = data.galleryCardFirstClear;
  // T-Fix-05 ②：`clearedAtMs === 0` ⇒ `formatDateYmd` 为空串，不拼末尾孤立分隔符。
  const firstDate = first ? formatDateYmd(first.clearedAtMs) : '';
  builder.text(textX, infoY + infoH - frameLen(geo, info.firstClearDrop),
    first ? `首通 ${formatDurationMmSs(first.elapsedMs)}${firstDate !== '' ? ` · ${firstDate}` : ''}` : '早期版本通关', {
      fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.labelBold), align: 'left', baseline: 'middle',
    });
  // 大号三星（`1.55×` ≈ 37×35，居中于 `textX + 62`）+ 右侧对齐 `品质` 读数。
  drawGalleryStarRow(builder, textX + frameLen(geo, 62), infoY + infoH - frameLen(geo, info.qualityDrop), data.galleryCardBestStars ?? 0, geo, 1.55);
  builder.text(textX + frameLen(geo, 146), infoY + infoH - frameLen(geo, info.qualityDrop),
    `品质 ${data.galleryCardBestSettle ?? 0}`, {
      fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.labelBold), align: 'left', baseline: 'middle',
    });
  builder.text(textX, infoY + frameLen(geo, info.summaryRise),
    `${data.galleryCardColorCount ?? 0}色 · ${data.galleryCardBeadCount ?? 0}豆 · 难度：${data.galleryCardTierLabel ?? ''}`, {
      fill: WARM_CREAM_SUB, font: frameFont(geo, UI_FONT.label), align: 'left', baseline: 'middle',
    });
  // [WXG-T-1246] 右下角火漆纪念章：位图腿 blit / 缺图腿程序化暖金·深红双环圆章（K-253 双腿，spec §3.3-2）。
  const seal = g.cardSeal;
  const sealW = frameLen(geo, seal.w);
  const sealH = frameLen(geo, seal.h);
  const sealX = infoX + infoW - frameLen(geo, seal.insetRight) - sealW;
  const sealY = infoY + frameLen(geo, seal.insetBottom);
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.memorialSeal)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.memorialSeal, sealX, sealY, sealW, sealH);
  } else {
    const sealR = frameLen(geo, seal.fallbackRadius);
    const sealCx = sealX + sealW / 2;
    const sealCy = sealY + sealH / 2;
    builder.circle(sealCx, sealCy, sealR, { fill: SEAL_FALLBACK_OUTER });
    builder.circle(sealCx, sealCy, sealR * 0.72, { fill: WALNUT_INSET });
    builder.circle(sealCx, sealCy, sealR * 0.5, { fill: SEAL_FALLBACK_INNER });
  }
  const hint = data.galleryLockedHint !== '' && data.galleryLockedHint !== undefined
    ? data.galleryLockedHint
    : data.galleryShareHint !== '' && data.galleryShareHint !== undefined ? data.galleryShareHint : '';
  if (hint !== '') {
    // T-Fix-05 ① / `[WXG-T-1187][T-Fix-03]`：锁提示与分享状态提示互斥占同一槽，
    // 居中于珠面底缘与 pill 视觉顶缘之间（零重叠，见 `GALLERY_GEO.cardBand`）。
    // 字色：锁 = `palette.danger`；分享 = `palette.text`（非 `WOOD_CONTENT_TEXT`：矢量回退态
    // 纸白底上奶油白仅 1.06:1，暗墨高对比双态可读）。
    builder.text(cx, top - frameLen(geo, g.cardBand.hintCyDown), hint, {
      fill: hint === data.galleryLockedHint ? pal.danger : pal.text,
      font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
    });
  }
}

export function drawGalleryPage(
  builder: RenderModelBuilder,
  data: MetaViewData,
  palette: BeadsPalette,
  layout: MetaLayout,
): void {
  const dual = data.galleryTab !== undefined || data.stamps !== undefined;
  _galleryData = data;
  _galleryLayout = layout.buttons;
  _galleryPalette = palette;
  _galleryDualTab = dual ? (data.galleryTab === 'stamps' ? 'stamps' : 'wall') : null;
  drawDialogTemplate(builder, palette, computeDialogLayout('tall', 0, true), {
    titleKey: 'gallery',
    title: GALLERY_TITLE,
    closePressed: isPressed(data, 'close-gallery'),
    // 墙格自身即木框 ⇒ 不叠整块内容框（spec §2 行 8 `contentFrame: false`）。
    contentFrame: false,
    clipContent: true,
    modalState: data.modalState,
    progress: data.modalProgress,
    reduceMotion: data.reduceMotion,
  }, dual ? drawGalleryDualLeg : drawGalleryContentLeg);
}

export function drawGalleryCardPage(
  builder: RenderModelBuilder,
  data: MetaViewData,
  palette: BeadsPalette,
  layout: MetaLayout,
): void {
  _galleryData = data;
  _galleryLayout = layout.buttons;
  _galleryPalette = palette;
  _cardBtns[0]!.pressed = isPressed(data, 'gallery-start-zen');
  _cardBtns[1]!.pressed = isPressed(data, 'gallery-share-poster');
  drawDialogTemplate(builder, palette, computeDialogLayout('tall', 2, true), {
    titleKey: 'memorialCard',
    title: GALLERY_CARD_TITLE,
    closePressed: isPressed(data, 'close-gallery-card'),
    buttons: _cardBtns,
    contentFrame: false,
    clipContent: true,
    modalState: data.modalState,
    progress: data.modalProgress,
    reduceMotion: data.reduceMotion,
  }, drawCardContentLeg);
}
