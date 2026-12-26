/**
 * [WXG-T-1187 / WXG-T-1443 版式 D] 成品海报纯视图：只读 `PosterCardModel`，5:4（640×512）微信分享卡版面。
 *
 * 零游戏状态、零 `Math.random()`、零 `#rrggbb`/`rgba()` 字面量（色值全走 `palette.*`
 * 与 `wood-controls.ts` / `WOOD_CONTROL_INK` 令牌）、零 `game/**` 运行时导入（L6）。
 * 对齐 `DS_G04` 现役木牌原生风：
 * - 四角圆木铆钉 + 洞洞板微圆点底纹 + 暖亚麻装裱画芯 + 猫爪火漆章
 * - 右列：品牌标题 + 关名 + 立体三星 + 深胡桃木战绩框 + 真实空心拼豆色板配方条与比例条
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { beadStyleLabel, type BeadSizeKind } from '../config/tuning/bead-style.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { LEVEL_SELECT_TEXTURES } from '../config/tuning/level-select.js';
import { SHOP_CAT_SCENE_BOXES } from '../config/tuning/menu-shop-cat.js';
import { POSTER_BRAND_TITLE, POSTER_FALLBACK_NAME, POSTER_GEO, POSTER_H, POSTER_LEGACY_BADGE, POSTER_TAGLINE, POSTER_W } from '../config/tuning/poster.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';

import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';
import type { BeadsLevelRaw } from '../config/levels.js';
import type { FirstClearRecord } from '../game/save-schema.js';
import { beadColorOf, beadInksFor, withAlpha, type BeadsPalette } from './palette.js';
import type { MetaLayout, MetaViewData, ShopCatViewData } from './meta-types.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { drawBeadFace } from './menu-signage.js';
import { STAR_LABELS, isPressed } from './meta-widgets.js';
import { formatDurationMmSs } from './gallery-view.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT, drawShopCat, drawWoodActionButton, drawWoodContentFrame } from './wood-controls.js';
import { UI_FONT } from './ui-theme.js';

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

const PEGBOARD_DOT_COLOR = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.11);
const GOLD_HAIRLINE = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.5);
const RIVET_SHADOW = withAlpha(WOOD_CONTROL_INK.shadowInk, 0.65);
const RIVET_HIGHLIGHT = withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.85);
const SEAL_FALLBACK_OUTER = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.92);
const SEAL_FALLBACK_INNER = withAlpha(WOOD_CONTROL_INK.dangerText, 0.88);
const BEAD_HOLE_FILL = WOOD_CONTROL_INK.walnutInset;

/** 作品名取轴（与分享文案同一腿）：`name → title → 兜底`。 */
export function posterArtName(level: BeadsLevelRaw): string {
  const raw = (level.name ?? (level as { title?: string }).title ?? POSTER_FALLBACK_NAME).trim();
  return raw !== '' ? raw : POSTER_FALLBACK_NAME;
}

function patternColorIndex(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code >= 49 && code <= 57) return code - 48; // '1'..'9' -> 1..9
  if (code >= 65 && code <= 90) return code - 55; // 'A'..'Z' -> 10..35
  return 0;
}

interface RecipeSwatch {
  readonly color: string;
  readonly count: number;
}

/** 从关卡 `pattern` 统计前 4 种用豆色与颗粒数（体现拼豆配方玩法）。 */
function collectTopBeadSwatches(level: BeadsLevelRaw, maxCount = 4): readonly RecipeSwatch[] {
  const pattern = level.pattern;
  if (!pattern || pattern.length === 0) return [];
  const counts = new Map<number, number>();
  for (let r = 0; r < pattern.length; r += 1) {
    const row = pattern[r]!;
    for (let c = 0; c < row.length; c += 1) {
      const idx = patternColorIndex(row[c]!);
      if (idx > 0) counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
  }
  if (counts.size === 0) return [];
  const inks = beadInksFor(level);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, maxCount);
  return sorted.map(([idx, count]) => ({ color: beadColorOf(inks, idx), count }));
}

function drawRivet(builder: RenderModelBuilder, cx: number, cy: number): void {
  builder.circle(cx, cy - 1, 7, { fill: RIVET_SHADOW });
  builder.circle(cx, cy, 6.5, { fill: WOOD_CONTROL_INK.confirmBot, stroke: WOOD_CONTROL_INK.shadowInk, lineWidth: 1 });
  builder.circle(cx - 2, cy + 2, 2.2, { fill: RIVET_HIGHLIGHT });
}

function drawPosterStars(builder: RenderModelBuilder, x: number, cy: number, stars: number): void {
  const filledReady = menuBitmapReady(LEVEL_SELECT_TEXTURES.starFilled);
  const emptyReady = menuBitmapReady(LEVEL_SELECT_TEXTURES.starEmpty);
  if (!filledReady && !emptyReady) {
    builder.text(x, cy, STAR_LABELS[stars] ?? STAR_LABELS[0]!, {
      fill: WOOD_CONTROL_INK.goldAccent, font: UI_FONT.levelCellName, align: 'left', baseline: 'middle',
    });
    return;
  }
  const sw = 26;
  const sh = 24;
  const gap = 4;
  for (let s = 0; s < 3; s += 1) {
    const tex = s < stars ? LEVEL_SELECT_TEXTURES.starFilled : LEVEL_SELECT_TEXTURES.starEmpty;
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
      builder.circle(x, y, 2, { fill: PEGBOARD_DOT_COLOR });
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
 * `[WXG-T-1445]` 全屏海报预览确认弹层：先在暗调工坊幕布上居中展示完整 5:4 成品海报（1:1 清晰像素），
 * 再由玩家点击底部「返回」或「确认分享」决定是否真正触发分享派发。
 */
export function drawPosterPreviewPage(
  builder: RenderModelBuilder,
  data: MetaViewData,
  palette: BeadsPalette,
  layout: MetaLayout,
): void {
  const dx = Math.round((DESIGN_W - POSTER_W) / 2);
  const dy = 410;
  // 全屏暗调聚焦幕布
  builder.rect(0, 0, DESIGN_W, liveDesignHeight(), { fill: withAlpha(WOOD_CONTROL_INK.shadowInk, 0.78) });
  // 标题引导语
  builder.text(DESIGN_W / 2, dy + POSTER_H + 54, '分享海报预览', {
    fill: WOOD_CONTROL_INK.goldAccent,
    font: UI_FONT.plateTitle,
    align: 'center',
    baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 4 },
  });
  builder.text(DESIGN_W / 2, dy + POSTER_H + 14, '确认画面后点击下方「确认分享」发送给好友', {
    fill: WOOD_CONTROL_INK.warmCreamSub,
    font: UI_FONT.cell,
    align: 'center',
    baseline: 'middle',
  });
  const level = data.galleryCardLevel;
  if (level !== undefined) {
    const offsetBuilder = new Proxy(builder, {
      get(target, prop, receiver) {
        if (prop === 'rect') {
          return (x: number, y: number, w: number, h: number, opts?: unknown) =>
            (target.rect as (...a: unknown[]) => unknown)(x + dx, y + dy, w, h, opts);
        }
        if (prop === 'circle') {
          return (cx: number, cy: number, r: number, opts?: unknown) =>
            (target.circle as (...a: unknown[]) => unknown)(cx + dx, cy + dy, r, opts);
        }
        if (prop === 'text') {
          return (x: number, y: number, text: string, opts?: unknown) =>
            (target.text as (...a: unknown[]) => unknown)(x + dx, y + dy, text, opts);
        }
        if (prop === 'blit') {
          return (id: string, x: number, y: number, w: number, h: number, opts?: unknown) =>
            (target.blit as (...a: unknown[]) => unknown)(id, x + dx, y + dy, w, h, opts);
        }
        return Reflect.get(target, prop, receiver);
      },
    }) as RenderModelBuilder;
    buildPosterRenderModel(offsetBuilder, {
      level,
      levelSeq: data.galleryCardSeq ?? 0,
      chapterTitle: data.galleryCardChapterTitle ?? '',
      beadStyle: data.galleryPreviewStyle ?? data.beadStyle,
      beadSize: data.beadSize,
      stars: data.galleryCardBestStars ?? 0,
      bestSettle: data.galleryCardBestSettle ?? 0,
      firstClear: data.galleryCardFirstClear,
      colorCount: data.galleryCardColorCount ?? 0,
      beadCount: data.galleryCardBeadCount ?? 0,
      tierLabel: data.galleryCardTierLabel ?? '',
      shopCat: data.shopCat,
    }, palette);
  }
  for (let i = 0; i < layout.buttons.length; i += 1) {
    const btn = layout.buttons[i]!;
    if (btn.id === 'gallery-poster-cancel') {
      drawWoodActionButton(builder, btn.box.x, btn.box.y, btn.box.w, btn.box.h, '返回', UI_FONT.panelButton, 'cancel', true, isPressed(data, btn.id), data.reduceMotion);
    } else if (btn.id === 'gallery-poster-confirm') {
      drawWoodActionButton(builder, btn.box.x, btn.box.y, btn.box.w, btn.box.h, '确认分享', UI_FONT.panelButton, 'confirm', true, isPressed(data, btn.id), data.reduceMotion);
    }
  }
}
