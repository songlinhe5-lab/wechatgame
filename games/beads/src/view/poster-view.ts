/**
 * [WXG-T-1187] 成品海报纯视图：只读 `PosterCardModel`，纯矢量 5:4（640×512）离屏版面。
 *
 * 零游戏状态、零 `Math.random()`、零 `#rrggbb`/`rgba()` 字面量（色值全走 `palette.*`
 * 与 `wood-controls.ts` 令牌）、零 `game/**` 运行时导入（L6）。绘制口径与纪念卡同源：
 * 木纹内容框 + `drawBeadFace(..., ironed = true)` 无孔闭缝烫熨态。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { beadStyleLabel, type BeadSizeKind } from '../config/tuning/bead-style.js';
import { SHOP_CAT_SCENE_BOXES } from '../config/tuning/menu-shop-cat.js';
import { POSTER_BRAND_TITLE, POSTER_FALLBACK_NAME, POSTER_GEO, POSTER_H, POSTER_LEGACY_BADGE, POSTER_TAGLINE, POSTER_W } from '../config/tuning/poster.js';

import type { BeadsLevelRaw } from '../config/levels.js';
import type { FirstClearRecord } from '../game/save-schema.js';
import type { BeadsPalette } from './palette.js';
import type { ShopCatViewData } from './meta-types.js';
import { drawBeadFace } from './menu-signage.js';
import { STAR_LABELS } from './meta-widgets.js';
import { formatDurationMmSs } from './gallery-view.js';
import { TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT, drawShopCat, drawWoodContentFrame } from './wood-controls.js';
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

/** 作品名取轴（与分享文案同一腿）：`name → title → 兜底`。 */
export function posterArtName(level: BeadsLevelRaw): string {
  const raw = (level.name ?? (level as { title?: string }).title ?? POSTER_FALLBACK_NAME).trim();
  return raw !== '' ? raw : POSTER_FALLBACK_NAME;
}

/** 纯矢量海报版面（绘制序 = 底色 → 外框 → 画框 → 珠面 → 右侧信息列 → 标语）。 */
export function buildPosterRenderModel(
  builder: RenderModelBuilder,
  model: PosterCardModel,
  palette: BeadsPalette,
): void {
  const g = POSTER_GEO;
  builder.rect(0, 0, POSTER_W, POSTER_H, { fill: palette.background });
  drawWoodContentFrame(builder, g.outerFrame.x, g.outerFrame.y, g.outerFrame.w, g.outerFrame.h, false);
  drawWoodContentFrame(builder, g.artFrame.x, g.artFrame.y, g.artFrame.w, g.artFrame.h, false);
  drawBeadFace(builder, model.level, g.artFace.x, g.artFace.y, g.artFace.w, g.artFace.h, palette,
    undefined, model.beadStyle, model.beadSize as BeadSizeKind, 'center', false, undefined, true);

  // T-Fix-01/02：深棕木底（WOOD_CONTENT_BG #6B3D1B）上禁用低对比暗墨
  // （`palette.text` 1.51:1 / `palette.textDim` 1.84:1），全文本走亮墨令牌；
  // 右列字号收敛保 ≤ infoW 228px 净宽。
  const shadow = { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 };
  builder.text(g.infoX, g.brandY, POSTER_BRAND_TITLE, {
    fill: palette.plateSubInk, font: UI_FONT.plateTitle, align: 'left', baseline: 'middle',
    shadow,
  });
  const chapter = model.chapterTitle.trim();
  builder.text(g.infoX, g.chapterY,
    chapter !== '' ? `${chapter} #${model.levelSeq}` : `#${model.levelSeq}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.levelCellName, align: 'left', baseline: 'middle',
    });
  // 超 7 字截断留 `…`（6 字 + 全角省略号 ≈ 210px ≤ infoW 228px，panelButton bold 30px）。
  const artName = posterArtName(model.level);
  const shownName = artName.length > 7 ? `${artName.slice(0, 6)}…` : artName;
  builder.text(g.infoX, g.nameY, shownName, {
    fill: WOOD_CONTENT_TEXT, font: UI_FONT.panelButton, align: 'left', baseline: 'middle',
    shadow,
  });
  // T-Fix-03：非整数星级（如 2.5）取整钳位，防 `STAR_LABELS[2.5]` 落空。
  const stars = Number.isFinite(model.stars) ? Math.max(0, Math.min(3, Math.floor(model.stars))) : 0;
  builder.text(g.infoX, g.starsY, STAR_LABELS[stars] ?? STAR_LABELS[0]!, {
    fill: WOOD_CONTENT_TEXT, font: UI_FONT.levelCellName, align: 'left', baseline: 'middle',
  });
  drawWoodContentFrame(builder, g.statsBox.x, g.statsBox.y, g.statsBox.w, g.statsBox.h, false);
  const first = model.firstClear;
  const rows = g.statsRowY;
  // T-Fix-03：`elapsedMs` 须为有限正数（`Infinity` 会拼出 `00:00`），否则走老档徽章。
  const hasValidFirst = first !== undefined && Number.isFinite(first.elapsedMs) && first.elapsedMs > 0;
  builder.text(g.statsBox.x + 12, rows[0],
    hasValidFirst ? `首通 ${formatDurationMmSs(first.elapsedMs)}` : POSTER_LEGACY_BADGE, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.cell, align: 'left', baseline: 'middle',
    });
  builder.text(g.statsBox.x + 12, rows[1],
    model.bestSettle > 0 ? `品质 ${model.bestSettle}` : `${beadStyleLabel(model.beadStyle)} · ${model.tierLabel}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.cell, align: 'left', baseline: 'middle',
    });
  builder.text(g.statsBox.x + 12, rows[2],
    `${model.colorCount}色 · ${model.beadCount}豆 · ${model.tierLabel}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.cell, align: 'left', baseline: 'middle',
    });
  // T-Fix-02：标语移入右列（`statsBox` 正下方净空 `x∈[376,604]`，与 `artFrame` 右框 x=356 零交集）。
  builder.text(g.infoX + g.infoW / 2, g.taglineY, POSTER_TAGLINE, {
    fill: palette.plateSubInk, font: UI_FONT.cell, align: 'center', baseline: 'middle',
  });
  // `[WXG-T-1334]` 咪豆场景 4（静态 `timeSec = 0, reduceMotion = true`；缺省 / 不可见 ⇒ 0 新增指令）。
  if (model.shopCat?.visible === true) {
    const cat = SHOP_CAT_SCENE_BOXES.poster;
    drawShopCat(builder, cat, model.shopCat, 0, true);
  }
}
