/**
 * [WXG-T-1187 / WXG-T-1443 版式 D] 成品海报纯视图：只读 `PosterCardModel`，5:4（640×512）微信分享卡版面。
 *
 * 零游戏状态、零 `Math.random()`、零 `#rrggbb`/`rgba()` 字面量（色值全走 `palette.*`
 * 与 `wood-controls.ts` / `WOOD_CONTROL_INK` 令牌）、零 `game/**` 运行时导入（L6）。
 * 对齐 `DS_G04` 现役木牌原生风：
 * - 四角圆木铆钉 + 洞洞板微圆点底纹 + 暖亚麻装裱画芯 + 猫爪火漆章
 * - 右列：品牌标题 + 关名 + 立体三星 + 深胡桃木战绩框 + 真实空心拼豆色板配方条与比例条
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { beadStyleLabel, type BeadSizeKind } from '../config/tuning/bead-style.js';
import { DIALOG_CONTENT_TEXTURES, DIALOG_SCRIM } from '../config/tuning/dialog.js';
import { LEVEL_DETAIL_TEXTURES } from '../config/tuning/level-detail.js';
import { SHOP_CAT_SCENE_BOXES } from '../config/tuning/menu-shop-cat.js';
import { POSTER_BRAND_TITLE, POSTER_FALLBACK_NAME, POSTER_GEO, POSTER_H, POSTER_LEGACY_BADGE, POSTER_TAGLINE, POSTER_W } from '../config/tuning/poster.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';

import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';
import type { BeadsLevelRaw } from '../config/levels.js';
import { colorIndexOfChar } from '../config/bead-charset.js';
import type { FirstClearRecord } from '../game/save-schema.js';
import { beadColorOf, beadInksFor, withAlpha, type BeadsPalette } from './palette.js';
import type { MetaLayout, MetaViewData, ShopCatViewData } from './meta-types.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { drawBeadFace } from './menu-signage.js';
import { STAR_LABELS, isPressed } from './meta-widgets.js';
import { formatDurationMmSs } from './gallery-view.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT, drawShopCat, drawWoodActionButton, drawWoodContentFrame } from './wood-controls.js';
import { UI_FONT, scrimFill } from './ui-theme.js';

/** 海报数据切片（壳层构造，视图只读；材质 = 当前预览/穿戴档，所见即所得）。 */
export interface PosterCardModel {
  readonly level: BeadsLevelRaw;
  /** 1-based 全局关号（馆藏号 `#N`）。 */
  readonly levelSeq: number;
  /** 章节标题，可空。 */
  readonly chapterTitle: string;
  /** 当前预览或穿戴的材质 ID。 */
  readonly beadStyle: string;
  /** 豆径档。 */
  readonly beadSize: string;
  /** 0..3。 */
  readonly stars: number;
  /** ≥0。 */
  readonly bestSettle: number;
  readonly firstClear?: FirstClearRecord;
  readonly colorCount: number;
  readonly beadCount: number;
  readonly tierLabel: string;
  /** `[WXG-T-1334]` 咪豆场景 4（成品明信片右下角静态绘制；缺省 ⇒ 0 新增指令）。 */
  readonly shopCat?: ShopCatViewData;
}

const PEGBOARD_HOLE_COLOR = withAlpha(WOOD_CONTROL_INK.shadowInk, 0.56);
const PEGBOARD_RIM_COLOR = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.14);
const GOLD_HAIRLINE = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.55);
const RIBBON_TAIL_FILL = WOOD_CONTROL_INK.amberTabBot;
const RIBBON_TAIL_STROKE = WOOD_CONTROL_INK.shadowInk;
const OAK_FRAME_OUTER = WOOD_CONTROL_INK.confirmBg;
const OAK_FRAME_INNER = WOOD_CONTROL_INK.confirmBot;
const OAK_FRAME_HI = WOOD_CONTROL_INK.confirmHighlight;
const TWEEZERS_FILL = WOOD_CONTROL_INK.linenBorder;
const TWEEZERS_SHADOW = withAlpha(WOOD_CONTROL_INK.shadowInk, 0.45);
const RIVET_SHADOW = withAlpha(WOOD_CONTROL_INK.shadowInk, 0.65);
const RIVET_HIGHLIGHT = withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.85);
const SEAL_FALLBACK_OUTER = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.92);
const SEAL_FALLBACK_INNER = withAlpha(WOOD_CONTROL_INK.dangerText, 0.88);
const BEAD_HOLE_FILL = WOOD_CONTROL_INK.walnutInset;
const POSTER_SLICE = nineSliceFx(28, 28);
const POSTER_FRAME_SLICE = nineSliceFx(32, 32);
const POSTER_HALO_OUTER = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.24);
const POSTER_HALO_INNER = withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.56);
const _ribbonLeftPts = new Float32Array(10);
const _ribbonRightPts = new Float32Array(10);
const _tweezerTopPts = new Float32Array(8);
const _tweezerBotPts = new Float32Array(8);

/** 作品名取轴（与分享文案同一腿）：`name → title → 兜底`。 */
export function posterArtName(level: BeadsLevelRaw): string {
  const raw = (level.name ?? (level as { title?: string }).title ?? POSTER_FALLBACK_NAME).trim();
  return raw !== '' ? raw : POSTER_FALLBACK_NAME;
}

interface RecipeSwatch {
  readonly color: string;
  readonly count: number;
}

/** 从关卡 `pattern` 统计前 4 种用豆色与颗粒数（用 `forEach` 规避 Cocos 无 `downlevelIteration` 时 `[...map.entries()]` 解出 `×undefined`）。 */
function collectTopBeadSwatches(level: BeadsLevelRaw, maxCount = 4): readonly RecipeSwatch[] {
  const pattern = level.pattern;
  if (!pattern || pattern.length === 0) return [];
  const counts = new Map<number, number>();
  for (let r = 0; r < pattern.length; r += 1) {
    const row = pattern[r]!;
    for (let c = 0; c < row.length; c += 1) {
      const idx = colorIndexOfChar(row[c]!);
      if (typeof idx === 'number' && idx > 0) {
        counts.set(idx, (counts.get(idx) ?? 0) + 1);
      }
    }
  }
  if (counts.size === 0) return [];
  const pairs: Array<{ idx: number; count: number }> = [];
  counts.forEach((count, idx) => {
    pairs.push({ idx, count });
  });
  pairs.sort((a, b) => b.count - a.count);
  const inks = beadInksFor(level);
  const out: RecipeSwatch[] = [];
  const limit = Math.min(maxCount, pairs.length);
  for (let i = 0; i < limit; i += 1) {
    const p = pairs[i]!;
    out.push({ color: beadColorOf(inks, p.idx), count: p.count });
  }
  return out;
}

function drawRivet(builder: RenderModelBuilder, cx: number, cy: number): void {
  builder.circle(cx, cy - 1, 7, { fill: RIVET_SHADOW });
  builder.circle(cx, cy, 6.5, { fill: WOOD_CONTROL_INK.confirmBot, stroke: WOOD_CONTROL_INK.shadowInk, lineWidth: 1 });
  builder.circle(cx - 2, cy + 2, 2.2, { fill: RIVET_HIGHLIGHT });
}

function drawPosterStars(
  builder: RenderModelBuilder,
  x: number,
  cy: number,
  stars: number,
  sw = 26,
  sh = 24,
  gap = 4,
): void {
  const filledReady = menuBitmapReady(LEVEL_DETAIL_TEXTURES.starFilled);
  const emptyReady = menuBitmapReady(LEVEL_DETAIL_TEXTURES.starEmpty);
  if (!filledReady && !emptyReady) {
    builder.text(x, cy, STAR_LABELS[stars] ?? STAR_LABELS[0]!, {
      fill: WOOD_CONTROL_INK.goldAccent, font: UI_FONT.levelCellName, align: 'left', baseline: 'middle',
    });
    return;
  }
  for (let s = 0; s < 3; s += 1) {
    const tex = s < stars ? LEVEL_DETAIL_TEXTURES.starFilled : LEVEL_DETAIL_TEXTURES.starEmpty;
    const sx = x + s * (sw + gap);
    if (menuBitmapReady(tex)) {
      builder.blit(tex, sx, cy - sh / 2, sw, sh);
    } else {
      builder.text(sx + sw / 2, cy, s < stars ? '★' : '☆', {
        fill: s < stars ? WOOD_CONTROL_INK.goldAccent : WOOD_CONTROL_INK.warmCreamSub,
        font: UI_FONT.levelCellName, align: 'center', baseline: 'middle',
      });
    }
  }
}

/** 5:4 成品纪念海报（`DS_G04` 现役木牌原生风：洞洞板底 + 装裱画芯 + 火漆章 + 真实拼豆色板配方）。 */
export function buildPosterRenderModel(
  builder: RenderModelBuilder,
  model: PosterCardModel,
  palette: BeadsPalette,
): void {
  const g = POSTER_GEO;
  builder.rect(0, 0, POSTER_W, POSTER_H, { fill: WOOD_CONTROL_INK.walnutInset });
  drawWoodContentFrame(builder, g.outerFrame.x, g.outerFrame.y, g.outerFrame.w, g.outerFrame.h, false);
  // 外框内细金线与四角圆木铆钉
  builder.rect(g.outerFrame.x + 8, g.outerFrame.y + 8, g.outerFrame.w - 16, g.outerFrame.h - 16, {
    stroke: GOLD_HAIRLINE, lineWidth: 1, radius: 12,
  });
  drawRivet(builder, g.outerFrame.x + 18, g.outerFrame.y + 18);
  drawRivet(builder, g.outerFrame.x + g.outerFrame.w - 18, g.outerFrame.y + 18);
  drawRivet(builder, g.outerFrame.x + 18, g.outerFrame.y + g.outerFrame.h - 18);
  drawRivet(builder, g.outerFrame.x + g.outerFrame.w - 18, g.outerFrame.y + g.outerFrame.h - 18);

  // 洞洞板微圆点底纹（体现拼豆底板玩法）
  for (let y = g.outerFrame.y + 34; y < g.outerFrame.y + g.outerFrame.h - 24; y += 28) {
    for (let x = g.outerFrame.x + 34; x < g.outerFrame.x + g.outerFrame.w - 24; x += 28) {
      builder.circle(x, y, 2, { fill: PEGBOARD_HOLE_COLOR });
    }
  }

  // 左侧博物馆装裱画框 + 暖亚麻画芯 + 闭缝烫熨豆画
  const af = g.artFrame;
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryFrameCard)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.galleryFrameCard, af.x, af.y, af.w, af.h);
  } else {
    drawWoodContentFrame(builder, af.x, af.y, af.w, af.h, false);
    builder.rect(af.x + 10, af.y + 10, af.w - 20, af.h - 20, {
      fill: WOOD_CONTROL_INK.linenBg,
      stroke: WOOD_CONTROL_INK.linenBorder,
      lineWidth: 1.5,
      radius: 10,
    });
  }
  drawBeadFace(builder, model.level, g.artFace.x, g.artFace.y, g.artFace.w, g.artFace.h, palette,
    undefined, model.beadStyle, model.beadSize as BeadSizeKind, 'center', false, undefined, true);

  // 左下角猫爪火漆章（DS_G04 仪式感徽记）
  const sealX = af.x + af.w - 46;
  const sealY = af.y - 6;
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.memorialSeal)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.memorialSeal, sealX, sealY, 54, 68);
  } else {
    builder.circle(sealX + 27, sealY + 30, 22, { fill: SEAL_FALLBACK_OUTER });
    builder.circle(sealX + 27, sealY + 30, 15, { fill: WOOD_CONTROL_INK.walnutInset });
    builder.circle(sealX + 27, sealY + 30, 10, { fill: SEAL_FALLBACK_INNER });
  }

  // 右列品牌与作品信息（亮墨高对比令牌）
  const shadow = { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 };
  builder.text(g.infoX, g.brandY, POSTER_BRAND_TITLE, {
    fill: WOOD_CONTROL_INK.goldAccent, font: UI_FONT.plateTitle, align: 'left', baseline: 'middle',
    shadow,
  });
  const chapter = model.chapterTitle.trim();
  builder.text(g.infoX, g.chapterY,
    chapter !== '' ? `${chapter} #${model.levelSeq}` : `#${model.levelSeq}`, {
      fill: WOOD_CONTROL_INK.warmCreamSub, font: UI_FONT.levelCellName, align: 'left', baseline: 'middle',
    });
  const artName = posterArtName(model.level);
  const shownName = artName.length > 7 ? `${artName.slice(0, 6)}…` : artName;
  builder.text(g.infoX, g.nameY, shownName, {
    fill: WOOD_CONTENT_TEXT, font: UI_FONT.panelButton, align: 'left', baseline: 'middle',
    shadow,
  });
  const stars = Number.isFinite(model.stars) ? Math.max(0, Math.min(3, Math.floor(model.stars))) : 0;
  drawPosterStars(builder, g.infoX, g.starsY, stars);

  // 深胡桃木战绩证书框
  const sb = g.statsBox;
  builder.rect(sb.x, sb.y, sb.w, sb.h, {
    fill: WOOD_CONTROL_INK.walnutInset,
    stroke: WOOD_CONTROL_INK.linenBorder,
    lineWidth: 1.5,
    radius: 12,
  });
  builder.rect(sb.x + 5, sb.y + 5, sb.w - 10, sb.h - 10, {
    stroke: GOLD_HAIRLINE,
    lineWidth: 1,
    radius: 8,
  });
  const first = model.firstClear;
  const rows = g.statsRowY;
  const hasValidFirst = first !== undefined && Number.isFinite(first.elapsedMs) && first.elapsedMs > 0;
  builder.text(sb.x + 12, rows[0],
    hasValidFirst ? `首通 ${formatDurationMmSs(first.elapsedMs)}` : POSTER_LEGACY_BADGE, {
      fill: WOOD_CONTROL_INK.goldAccent, font: UI_FONT.cell, align: 'left', baseline: 'middle',
    });
  builder.text(sb.x + 12, rows[1],
    model.bestSettle > 0 ? `品质 ${model.bestSettle}` : `${beadStyleLabel(model.beadStyle)} · ${model.tierLabel}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.cell, align: 'left', baseline: 'middle',
    });
  builder.text(sb.x + 12, rows[2],
    `${model.colorCount}色 · ${model.beadCount}豆 · ${model.tierLabel}`, {
      fill: WOOD_CONTROL_INK.warmCreamSub, font: UI_FONT.cell, align: 'left', baseline: 'middle',
    });

  // 右列底标语（锚 g.taglineY 与 T-Fix-01/02 高对比令牌 plateSubInk 对齐）
  builder.text(g.infoX + g.infoW / 2, g.taglineY, POSTER_TAGLINE, {
    fill: palette.plateSubInk, font: UI_FONT.cell, align: 'center', baseline: 'middle',
  });

  // 本关空心拼豆色板配方条 + 比例进度条（DS_G04 核心玩法展示，位于标语正下方）
  const swatches = collectTopBeadSwatches(model.level, 4);
  if (swatches.length > 0) {
    const stripY = 44;
    const stepX = sb.w / swatches.length;
    let total = 0;
    for (let i = 0; i < swatches.length; i += 1) total += swatches[i]!.count;
    for (let i = 0; i < swatches.length; i += 1) {
      const sw = swatches[i]!;
      const bx = sb.x + 12 + i * stepX;
      builder.circle(bx, stripY + 10, 7.5, { fill: sw.color, stroke: WOOD_CONTROL_INK.shadowInk, lineWidth: 1 });
      builder.circle(bx, stripY + 10, 2.8, { fill: BEAD_HOLE_FILL });
      builder.text(bx + 10, stripY + 10, `×${sw.count}`, {
        fill: WOOD_CONTROL_INK.warmCreamSub, font: UI_FONT.cell, align: 'left', baseline: 'middle',
      });
    }
    const barW = sb.w - 16;
    let curX = sb.x + 8;
    const barY = stripY - 4;
    for (let i = 0; i < swatches.length; i += 1) {
      const sw = swatches[i]!;
      const segW = Math.max(4, (sw.count / Math.max(1, total)) * barW);
      builder.rect(curX, barY, segW, 5, { fill: sw.color, radius: 2 });
      curX += segW;
    }
  }

  // `[WXG-T-1334]` 咪豆场景 4（静态 `timeSec = 0, reduceMotion = true`；缺省 / 不可见 ⇒ 0 新增指令）。
  if (model.shopCat?.visible === true) {
    const cat = SHOP_CAT_SCENE_BOXES.poster;
    drawShopCat(builder, cat, model.shopCat, 0, true);
  }
}

/**
 * `[WXG-T-1446 · DS_G04]` 全屏竖版收藏海报预览确认弹层（`670×1040`）：
 * - 先在暗调工坊幕布上完整展示竖版海报（铆钉橡木框 / 洞洞板圆点 / 品牌匾 / 336² 装裱豆画 + 火漆章 /
 *   标题三星品质丝带 / 3 张战绩卡 / 四角钉亚麻配方卡与比例条 / 底部标语）
 * - 再由玩家点击底部「返回」或「确认分享」决定是否真正派发 5:4 微信分享卡（`buildPosterRenderModel`）。
 */
export function drawPosterPreviewPage(
  builder: RenderModelBuilder,
  data: MetaViewData,
  palette: BeadsPalette,
  layout: MetaLayout,
): void {
  const posterW = 670;
  const posterH = 1040;
  const px = Math.round((DESIGN_W - posterW) / 2);
  const btnAreaTop = 264;
  const availH = liveDesignHeight() - btnAreaTop - 24;
  const py = btnAreaTop + Math.max(0, Math.floor((availH - posterH) / 2));
  const pTop = py + posterH;
  const cx = px + posterW / 2;
  const shadow = { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 3 };

  // 1. 对话框通用遮罩（`DIALOG_SCRIM` 深蓝灰 0.5），仅铺海报外侧四边避开海报内部（防 Cocos `BlitLayerUI < Graphics` 遮盖画框/星星/火漆章）
  const scrimColor = scrimFill(DIALOG_SCRIM.rgb, DIALOG_SCRIM.alpha.normal);
  const fullH = liveDesignHeight();
  // 上条 / 下条
  if (fullH > pTop) {
    builder.rect(0, pTop, DESIGN_W, fullH - pTop, { fill: scrimColor });
  }
  if (py > 0) {
    builder.rect(0, 0, DESIGN_W, py, { fill: scrimColor });
  }
  // 左条 / 右条
  if (px > 0) {
    builder.rect(0, py, px, posterH, { fill: scrimColor });
  }
  const rightX = px + posterW;
  if (DESIGN_W > rightX) {
    builder.rect(rightX, py, DESIGN_W - rightX, posterH, { fill: scrimColor });
  }

  // 2. 竖版海报深胡桃洞洞板底（优先 `stampCardLocked9s` 位图，避免 Cocos 同容器 Graphics 实底盖住内部 blit）
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, px, py, posterW, posterH, { fx: POSTER_SLICE });
  } else {
    builder.rect(px, py, posterW, posterH, {
      fill: WOOD_CONTROL_INK.walnutInset,
      radius: 20,
    });
  }
  // 洞洞板深孔阵列（真实暗孔 + 底部微反光，匹配定稿 G04）
  for (let y = py + 94; y < pTop - 36; y += 32) {
    for (let x = px + 36; x < px + posterW - 32; x += 32) {
      if (x > px + 148 && x < px + posterW - 148 && y > py + 430 && y < pTop - 150) continue;
      builder.circle(x, y - 1, 3.6, { fill: PEGBOARD_RIM_COLOR });
      builder.circle(x, y, 3.4, { fill: PEGBOARD_HOLE_COLOR });
    }
  }
  // 厚实橡木立体外边框（只描边，零实底遮挡）+ 四角黄铜大铆钉
  builder.rect(px + 2, py + 2, posterW - 4, posterH - 4, {
    stroke: OAK_FRAME_OUTER,
    lineWidth: 16,
    radius: 20,
  });
  builder.rect(px + 10, py + 10, posterW - 20, posterH - 20, {
    stroke: OAK_FRAME_INNER,
    lineWidth: 3,
    radius: 14,
  });
  builder.rect(px + 1, py + 1, posterW - 2, posterH - 2, {
    stroke: OAK_FRAME_HI,
    lineWidth: 1.5,
    radius: 20,
  });
  drawRivet(builder, px + 18, py + 18);
  drawRivet(builder, px + posterW - 18, py + 18);
  drawRivet(builder, px + 18, pTop - 18);
  drawRivet(builder, px + posterW - 18, pTop - 18);
  // 顶沿 3 点柔和射灯高光
  builder.rect(cx - 190, pTop - 12, 64, 5, { fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.55), radius: 2.5 });
  builder.rect(cx - 32, pTop - 12, 64, 5, { fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.65), radius: 2.5 });
  builder.rect(cx + 126, pTop - 12, 64, 5, { fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.55), radius: 2.5 });

  // 4. 顶部浅橡木钉牌品牌头（对齐最新定稿 G04：`stampCardUnlocked9s` + 深棕标题字）
  const headerW = 468;
  const headerH = 98;
  const headerX = cx - headerW / 2;
  const headerY = pTop - 32 - headerH;
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s, headerX, headerY, headerW, headerH, { fx: POSTER_SLICE });
  } else {
    builder.rect(headerX, headerY, headerW, headerH, { fill: WOOD_CONTROL_INK.linenBg, radius: 16 });
  }
  builder.rect(headerX, headerY, headerW, headerH, {
    stroke: GOLD_HAIRLINE,
    lineWidth: 1.5,
    radius: 16,
  });
  builder.text(cx, headerY + 62, POSTER_BRAND_TITLE, {
    fill: WOOD_CONTROL_INK.cancelText,
    font: UI_FONT.plateTitle,
    align: 'center',
    baseline: 'middle',
  });
  builder.text(cx, headerY + 26, '手作拼豆工坊 · 完成纪念海报', {
    fill: WOOD_CONTROL_INK.linenText,
    font: UI_FONT.cell,
    align: 'center',
    baseline: 'middle',
  });

  // 5. 中央 336×336 博物馆装裱画框 + 暖金描边光晕 + 266×266 闭缝豆画 + 78×98 火漆章
  const frameSize = 336;
  const fx = cx - frameSize / 2;
  const fy = headerY - 26 - frameSize;
  builder.rect(fx - 10, fy - 10, frameSize + 20, frameSize + 20, {
    stroke: POSTER_HALO_OUTER,
    lineWidth: 6,
    radius: 20,
  });
  builder.rect(fx - 4, fy - 4, frameSize + 8, frameSize + 8, {
    stroke: POSTER_HALO_INNER,
    lineWidth: 2.5,
    radius: 14,
  });
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryFrameCard)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.galleryFrameCard, fx, fy, frameSize, frameSize, { fx: POSTER_FRAME_SLICE });
  } else {
    drawWoodContentFrame(builder, fx, fy, frameSize, frameSize, false);
    builder.rect(fx + 14, fy + 14, frameSize - 28, frameSize - 28, {
      fill: WOOD_CONTROL_INK.linenBg,
      stroke: WOOD_CONTROL_INK.linenBorder,
      lineWidth: 1.5,
      radius: 10,
    });
  }
  const level = data.galleryCardLevel;
  const beadSize = 266;
  if (level !== undefined) {
    drawBeadFace(builder, level, cx - beadSize / 2, fy + (frameSize - beadSize) / 2, beadSize, beadSize, palette,
      undefined, data.galleryPreviewStyle ?? data.beadStyle, data.beadSize as BeadSizeKind, 'center', false, undefined, true);
  }
  const sealW = 78;
  const sealH = 98;
  const sealX = fx + frameSize - 42;
  const sealY = fy - 12;
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.memorialSeal)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.memorialSeal, sealX, sealY, sealW, sealH);
  } else {
    builder.circle(sealX + sealW / 2, sealY + sealH / 2, 30, { fill: SEAL_FALLBACK_OUTER });
    builder.circle(sealX + sealW / 2, sealY + sealH / 2, 21, { fill: WOOD_CONTROL_INK.walnutInset });
    builder.circle(sealX + sealW / 2, sealY + sealH / 2, 14, { fill: SEAL_FALLBACK_INNER });
  }

  // 6. 关名标题 + 3 枚大号立体星（48×45）+ 浅橡木金品质丝带
  const chapter = (data.galleryCardChapterTitle ?? '').trim();
  const artName = level !== undefined ? posterArtName(level) : POSTER_FALLBACK_NAME;
  const titleLine = chapter !== '' ? `${chapter} · ${artName} #${data.galleryCardSeq ?? 0}` : `${artName} #${data.galleryCardSeq ?? 0}`;
  const titleY = fy - 34;
  builder.text(cx, titleY, titleLine, {
    fill: WOOD_CONTENT_TEXT,
    font: UI_FONT.panelButton,
    align: 'center',
    baseline: 'middle',
    shadow,
  });
  const starsY = titleY - 48;
  const stars = Number.isFinite(data.galleryCardBestStars) ? Math.max(0, Math.min(3, Math.floor(data.galleryCardBestStars ?? 0))) : 0;
  const starW = 48;
  const starH = 45;
  const starGap = 12;
  const starsStartX = cx - (starW * 3 + starGap * 2) / 2;
  drawPosterStars(builder, starsStartX, starsY, stars, starW, starH, starGap);

  const ribbonW = 296;
  const ribbonH = 44;
  const ribbonX = cx - ribbonW / 2;
  const ribbonY = starsY - 30 - ribbonH;
  // 燕尾金缎带双翼（匹配定稿 G04 `品质评级 XX 分` 折角燕尾旗）
  const tailW = 42;
  const tailDrop = 6;
  const tailNotch = 16;
  _ribbonLeftPts[0] = ribbonX + 10; _ribbonLeftPts[1] = ribbonY + ribbonH - tailDrop;
  _ribbonLeftPts[2] = ribbonX - tailW; _ribbonLeftPts[3] = ribbonY + ribbonH - tailDrop;
  _ribbonLeftPts[4] = ribbonX - tailW + tailNotch; _ribbonLeftPts[5] = ribbonY + (ribbonH - tailDrop) / 2;
  _ribbonLeftPts[6] = ribbonX - tailW; _ribbonLeftPts[7] = ribbonY - tailDrop + 4;
  _ribbonLeftPts[8] = ribbonX + 10; _ribbonLeftPts[9] = ribbonY - tailDrop + 4;
  builder.polygon(_ribbonLeftPts, { fill: RIBBON_TAIL_FILL, stroke: RIBBON_TAIL_STROKE, lineWidth: 1 }, 10);
  _ribbonRightPts[0] = ribbonX + ribbonW - 10; _ribbonRightPts[1] = ribbonY + ribbonH - tailDrop;
  _ribbonRightPts[2] = ribbonX + ribbonW + tailW; _ribbonRightPts[3] = ribbonY + ribbonH - tailDrop;
  _ribbonRightPts[4] = ribbonX + ribbonW + tailW - tailNotch; _ribbonRightPts[5] = ribbonY + (ribbonH - tailDrop) / 2;
  _ribbonRightPts[6] = ribbonX + ribbonW + tailW; _ribbonRightPts[7] = ribbonY - tailDrop + 4;
  _ribbonRightPts[8] = ribbonX + ribbonW - 10; _ribbonRightPts[9] = ribbonY - tailDrop + 4;
  builder.polygon(_ribbonRightPts, { fill: RIBBON_TAIL_FILL, stroke: RIBBON_TAIL_STROKE, lineWidth: 1 }, 10);
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s, ribbonX, ribbonY, ribbonW, ribbonH, { fx: POSTER_SLICE });
  } else {
    builder.rect(ribbonX, ribbonY, ribbonW, ribbonH, {
      fill: WOOD_CONTROL_INK.amberTabTop,
      radius: 8,
    });
  }
  builder.rect(ribbonX, ribbonY, ribbonW, ribbonH, {
    stroke: WOOD_CONTROL_INK.amberTabBorder,
    lineWidth: 1.5,
    radius: 8,
  });
  const bestSettle = data.galleryCardBestSettle ?? 0;
  builder.text(cx, ribbonY + ribbonH / 2, bestSettle > 0 ? `品质评级 ${bestSettle} 分` : beadStyleLabel(data.galleryPreviewStyle ?? data.beadStyle), {
    fill: WOOD_CONTROL_INK.cancelText,
    font: UI_FONT.panelButton,
    align: 'center',
    baseline: 'middle',
  });

  // 7. 3 张双金线花角深胡桃木战绩卡（对齐定稿 G04：迷你金图标 + 大号金色数值在上、说明在下）
  const first = data.galleryCardFirstClear;
  const hasValidFirst = first !== undefined && Number.isFinite(first.elapsedMs) && first.elapsedMs > 0;
  const statGap = 14;
  const statW = (posterW - 88 - statGap * 2) / 3;
  const statH = 88;
  const statY = ribbonY - 22 - statH;
  const statLabels = ['首通用时', '亲手熨烫', '本关配色'] as const;
  const statValues = [
    hasValidFirst ? formatDurationMmSs(first.elapsedMs) : '早期通关',
    `${data.galleryCardBeadCount ?? 0}颗`,
    `${data.galleryCardColorCount ?? 0}色 · ${data.galleryCardTierLabel ?? ''}`,
  ] as const;
  const statTexReady = menuBitmapReady(DIALOG_CONTENT_TEXTURES.galleryCertPanel9s);
  for (let i = 0; i < 3; i += 1) {
    const sx = px + 44 + i * (statW + statGap);
    if (statTexReady) {
      builder.blit(DIALOG_CONTENT_TEXTURES.galleryCertPanel9s, sx, statY, statW, statH, { fx: POSTER_SLICE });
    } else if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardLocked9s)) {
      builder.blit(DIALOG_CONTENT_TEXTURES.stampCardLocked9s, sx, statY, statW, statH, { fx: POSTER_SLICE });
    }
    if (!statTexReady) {
      builder.rect(sx, statY, statW, statH, {
        stroke: GOLD_HAIRLINE,
        lineWidth: 1.5,
        radius: 10,
      });
    }
    // 迷你金色几何图标 + 数值居中组合
    const iconX = sx + 28;
    const valY = statY + 58;
    if (i === 0) {
      // 秒表
      builder.circle(iconX, valY, 10, { stroke: WOOD_CONTROL_INK.goldAccent, lineWidth: 2 });
      builder.rect(iconX - 3, valY + 10, 6, 3, { fill: WOOD_CONTROL_INK.goldAccent, radius: 1 });
      builder.rect(iconX - 1, valY, 2, 6, { fill: WOOD_CONTROL_INK.goldAccent });
      builder.rect(iconX, valY - 1, 5, 2, { fill: WOOD_CONTROL_INK.goldAccent });
    } else if (i === 1) {
      // 立体空心金豆
      builder.circle(iconX, valY, 10, { fill: WOOD_CONTROL_INK.goldAccent });
      builder.circle(iconX, valY, 4, { fill: WOOD_CONTROL_INK.walnutInset });
    } else {
      // 配色三圆点
      builder.circle(iconX - 4, valY + 3, 4.5, { fill: WOOD_CONTROL_INK.goldAccent });
      builder.circle(iconX + 5, valY + 2, 4, { fill: WOOD_CONTROL_INK.confirmHighlight });
      builder.circle(iconX, valY - 5, 4, { fill: WOOD_CONTROL_INK.dangerText });
    }
    builder.text(sx + statW / 2 + 12, valY, statValues[i]!, {
      fill: WOOD_CONTROL_INK.goldAccent,
      font: UI_FONT.labelBold,
      align: 'center',
      baseline: 'middle',
      shadow,
    });
    builder.text(sx + statW / 2, statY + 26, statLabels[i]!, {
      fill: WOOD_CONTROL_INK.warmCreamSub,
      font: UI_FONT.cell,
      align: 'center',
      baseline: 'middle',
    });
  }

  // 8. 四角钉米白亚麻「本关拼豆配方」卡（大号空心豆珠左 + ×数量右 横排 + 厚描边四色比例条）
  const recipeX = px + 44;
  const recipeW = posterW - 88;
  const recipeH = 140;
  const recipeY = statY - 18 - recipeH;
  builder.rect(recipeX, recipeY, recipeW, recipeH, {
    fill: WOOD_CONTROL_INK.linenBg,
    stroke: WOOD_CONTROL_INK.linenBorder,
    lineWidth: 2,
    radius: 12,
  });
  drawRivet(builder, recipeX + 16, recipeY + 16);
  drawRivet(builder, recipeX + recipeW - 16, recipeY + 16);
  drawRivet(builder, recipeX + 16, recipeY + recipeH - 16);
  drawRivet(builder, recipeX + recipeW - 16, recipeY + recipeH - 16);
  builder.text(cx, recipeY + recipeH - 26, '本关拼豆配方', {
    fill: WOOD_CONTROL_INK.linenText,
    font: UI_FONT.labelBold,
    align: 'center',
    baseline: 'middle',
  });
  const swatches = level !== undefined ? collectTopBeadSwatches(level, 4) : [];
  if (swatches.length > 0) {
    let total = 0;
    for (let i = 0; i < swatches.length; i += 1) total += swatches[i]!.count;
    const stepX = (recipeW - 64) / swatches.length;
    const beadCy = recipeY + 72;
    for (let i = 0; i < swatches.length; i += 1) {
      const sw = swatches[i]!;
      const cellCx = recipeX + 32 + stepX * i + stepX / 2;
      const bx = cellCx - 26;
      // 立体空心拼豆（外影 + 珠体 + 中心孔 + 顶部微高光）
      builder.circle(bx, beadCy - 2, 18, { fill: withAlpha(WOOD_CONTROL_INK.shadowInk, 0.25) });
      builder.circle(bx, beadCy, 18, { fill: sw.color, stroke: WOOD_CONTROL_INK.linenBorder, lineWidth: 1.5 });
      builder.circle(bx, beadCy, 6.5, { fill: WOOD_CONTROL_INK.linenBg, stroke: WOOD_CONTROL_INK.linenBorder, lineWidth: 1 });
      builder.circle(bx - 6, beadCy + 7, 3.2, { fill: withAlpha(WOOD_CONTROL_INK.cancelTop, 0.65) });
      builder.text(bx + 26, beadCy, `×${sw.count}`, {
        fill: WOOD_CONTROL_INK.linenText,
        font: UI_FONT.labelBold,
        align: 'left',
        baseline: 'middle',
      });
    }
    const barW = recipeW - 88;
    const barY = recipeY + 18;
    builder.rect(recipeX + 44, barY - 2, barW, 16, {
      stroke: WOOD_CONTROL_INK.linenBorder,
      lineWidth: 1.5,
      radius: 6,
    });
    let curX = recipeX + 44;
    for (let i = 0; i < swatches.length; i += 1) {
      const sw = swatches[i]!;
      const segW = Math.max(8, (sw.count / Math.max(1, total)) * barW);
      builder.rect(curX, barY, segW, 12, { fill: sw.color, radius: 4 });
      curX += segW;
    }
  }

  // 8b. 底部工坊摆饰：竹镊子 + 散落本关拼豆（匹配定稿 G04 手作温度）
  const tagW = posterW - 88;
  const tagH = 54;
  const tagX = cx - tagW / 2;
  const tagY = py + 20;
  const shelfY = tagY + tagH + 16;
  // 竹镊子剪影（左下）
  _tweezerTopPts[0] = px + 26; _tweezerTopPts[1] = shelfY + 6;
  _tweezerTopPts[2] = px + 224; _tweezerTopPts[3] = shelfY + 26;
  _tweezerTopPts[4] = px + 224; _tweezerTopPts[5] = shelfY + 21;
  _tweezerTopPts[6] = px + 26; _tweezerTopPts[7] = shelfY - 4;
  _tweezerBotPts[0] = px + 26; _tweezerBotPts[1] = shelfY + 4;
  _tweezerBotPts[2] = px + 224; _tweezerBotPts[3] = shelfY + 10;
  _tweezerBotPts[4] = px + 224; _tweezerBotPts[5] = shelfY + 5;
  _tweezerBotPts[6] = px + 26; _tweezerBotPts[7] = shelfY - 6;
  builder.polygon(_tweezerTopPts, { fill: TWEEZERS_FILL, stroke: TWEEZERS_SHADOW, lineWidth: 1 }, 8);
  builder.polygon(_tweezerBotPts, { fill: WOOD_CONTROL_INK.linenBorder, stroke: TWEEZERS_SHADOW, lineWidth: 1 }, 8);
  // 散落拼豆（右下 + 左上点缀）
  if (swatches.length > 0) {
    const decoCoords: ReadonlyArray<readonly [number, number, number]> = [
      [px + 68, shelfY + 28, 0],
      [px + 102, shelfY + 34, 1],
      [px + posterW - 156, shelfY + 16, 2],
      [px + posterW - 122, shelfY + 24, 3 % swatches.length],
      [px + posterW - 86, shelfY + 14, 0],
      [px + posterW - 58, shelfY + 28, 1 % swatches.length],
    ];
    for (let i = 0; i < decoCoords.length; i += 1) {
      const [dx, dy, si] = decoCoords[i]!;
      const col = swatches[si]?.color ?? WOOD_CONTROL_INK.goldAccent;
      builder.circle(dx, dy - 2, 11, { fill: TWEEZERS_SHADOW });
      builder.circle(dx, dy, 11, { fill: col, stroke: WOOD_CONTROL_INK.linenBorder, lineWidth: 1 });
      builder.circle(dx, dy, 4, { fill: WOOD_CONTROL_INK.walnutInset });
    }
  }

  // 9. 底部浅橡木钉牌标语条（对齐定稿 G04）
  if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s)) {
    builder.blit(DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s, tagX, tagY, tagW, tagH, { fx: POSTER_SLICE });
  } else {
    builder.rect(tagX, tagY, tagW, tagH, { fill: WOOD_CONTROL_INK.linenBg, radius: 12 });
  }
  builder.rect(tagX, tagY, tagW, tagH, { stroke: GOLD_HAIRLINE, lineWidth: 1, radius: 12 });
  builder.text(cx, tagY + tagH / 2, '每一颗豆子，都拼出一段好时光', {
    fill: WOOD_CONTROL_INK.cancelText,
    font: UI_FONT.labelBold,
    align: 'center',
    baseline: 'middle',
  });

  // 10. 底部通用对话框木质按钮（`highlighted: false` 避免黄光实底盖住 `btnCancel9s / btnConfirm9s` 位图！）
  for (let i = 0; i < layout.buttons.length; i += 1) {
    const btn = layout.buttons[i]!;
    if (btn.id === 'gallery-poster-cancel') {
      drawWoodActionButton(builder, btn.box.x, btn.box.y, btn.box.w, btn.box.h, '返回', UI_FONT.panelButton, 'cancel', false, isPressed(data, btn.id), data.reduceMotion);
    } else if (btn.id === 'gallery-poster-confirm') {
      drawWoodActionButton(builder, btn.box.x, btn.box.y, btn.box.w, btn.box.h, '确认分享', UI_FONT.panelButton, 'confirm', false, isPressed(data, btn.id), data.reduceMotion);
    }
  }
}
