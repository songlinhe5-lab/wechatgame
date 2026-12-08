/** [WXG-T-1186] 展厅纯视图：只读 MetaViewData，零导航判断、零游戏状态。 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { beadStyleLabel, DESIGN_H, GALLERY_GEO, LEVEL_DETAIL_TEXTURES } from '../config/tuning.js';
import type { DialogTitleKey } from '../config/tuning/dialog.js';
import { skinHallStyleIds as hallStyles } from '../config/bead-styles/registry.js';
import type { FirstClearRecord } from '../game/save-schema.js';
import type { BeadsPalette } from './palette.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { levelDetailPlate } from './meta-layout.js';
import { drawBeadFace } from './menu-signage.js';
import { STAR_LABELS, isPressed } from './meta-widgets.js';
// `[WXG-T-1208]` 包 B：底板 / 标题 / 叉 / 返回·纪念卡钮切 `DialogShell` 唯一入口（翻页钮属内容区不迁）。
import { drawDialogActionButton, drawDialogClose, drawDialogPlate, drawDialogTitle } from './dialog-shell.js';
import { drawWoodActionButton, drawWoodContentFrame, TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
import { UI_FONT } from './ui-theme.js';

export const GALLERY_TITLE = '拼豆展厅';
export const GALLERY_CARD_TITLE = '完成纪念卡';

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

function closeButton(builder: RenderModelBuilder, data: MetaViewData, palette: BeadsPalette, shift: number, card: boolean): void {
  const c = GALLERY_GEO.close;
  drawDialogClose(builder, palette, c.cx, DESIGN_H - c.cyDown + shift,
    isPressed(data, card ? 'close-gallery-card' : 'close-gallery'));
}

/** 总览页单钮「返回」（[WXG-T-1187] 纪念卡改双钮后不再复用本函数）。 */
function backButton(builder: RenderModelBuilder, data: MetaViewData, shift: number): void {
  const b = GALLERY_GEO.back;
  drawDialogActionButton(builder, b.x, DESIGN_H - b.yDown - b.h + shift, b.w, b.h,
    '返回', UI_FONT.panelButton, 'cancel', false, isPressed(data, 'close-gallery'), data.reduceMotion);
}

function title(builder: RenderModelBuilder, palette: BeadsPalette, plateY: number, titleKey: DialogTitleKey, text: string): void {
  const t = GALLERY_GEO.title;
  // `[WXG-T-1208 · D1]` 投影由 `TEXT_SHADOW_DARK (2,−2,blur2)` 改外壳统一投影（已登记）。
  drawDialogTitle(builder, palette, t.cx, plateY + (DESIGN_H - t.cyDown - (DESIGN_H - GALLERY_GEO.plate.yDown - GALLERY_GEO.plate.h)), titleKey, text, palette.plateSubInk);
}

export function drawGalleryPage(
  builder: RenderModelBuilder,
  data: MetaViewData,
  palette: BeadsPalette,
  layout: MetaLayout,
): void {
  const plate = levelDetailPlate();
  const shift = plate.y - (DESIGN_H - GALLERY_GEO.plate.yDown - GALLERY_GEO.plate.h);
  drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h, LEVEL_DETAIL_TEXTURES.plaque);
  title(builder, palette, plate.y, 'gallery', GALLERY_TITLE);
  builder.text(380, DESIGN_H - 331 + shift,
    `收藏 ${data.galleryTotalCleared ?? 0}/${data.galleryTotalLevels ?? 0}  ★ ${data.galleryTotalStars ?? 0}/${data.galleryMaxStars ?? 0}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
  // T-Fix-01：当前大关标题行同时渲染章内收藏比（格式与全库进度 `x/y` 同风格，零新色）。
  builder.text(380, DESIGN_H - 382 + shift,
    `${data.galleryArcTitle ?? ''} ${data.galleryArcCleared ?? 0}/${data.galleryArcTotal ?? 0}`, {
      fill: palette.text, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
    });
  for (const button of layout.buttons) {
    if (button.id === 'gallery-prev-arc' || button.id === 'gallery-next-arc') {
      const prev = button.id === 'gallery-prev-arc';
      const disabled = prev ? (data.galleryArcIndex ?? 0) <= 0 : (data.galleryArcIndex ?? 0) >= (data.galleryArcCount ?? 1) - 1;
      drawWoodActionButton(builder, button.box.x, button.box.y, button.box.w, button.box.h,
        prev ? '‹' : '›', UI_FONT.panelTitle, 'cancel', !disabled,
        isPressed(data, button.id), data.reduceMotion);
    }
  }
  const slots = data.gallerySlots;
  const levels = data.galleryLevels;
  for (const button of layout.buttons) {
    if (button.id !== 'gallery-pick') continue;
    const slot = button.slot ?? 0;
    const levelIdx = slots?.[slot] ?? -1;
    const level = levelIdx >= 0 ? levels?.[slot] : undefined;
    const cleared = levelIdx >= 0 && (data.starsByLevel[levelIdx] ?? 0) > 0;
    const b = button.box;
    drawWoodContentFrame(builder, b.x, b.y, b.w, b.h, false);
    if (level !== undefined && cleared) {
      drawBeadFace(builder, level, b.x + 8, b.y + 45, b.w - 16, b.h - 82, palette,
        undefined, data.beadStyle, data.beadSize, 'center', false, undefined, true);
      builder.text(b.x + b.w / 2, b.y + 27, STAR_LABELS[data.starsByLevel[levelIdx] ?? 0] ?? STAR_LABELS[0]!, {
        fill: palette.plateSubInk, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
      });
    } else {
      builder.text(b.x + b.w / 2, b.y + b.h / 2, level === undefined ? '' : '未收藏', {
        fill: palette.textDim, font: UI_FONT.label, align: 'center', baseline: 'middle',
      });
    }
  }
  backButton(builder, data, shift);
  closeButton(builder, data, palette, shift, false);
}

export function drawGalleryCardPage(
  builder: RenderModelBuilder,
  data: MetaViewData,
  palette: BeadsPalette,
  layout: MetaLayout,
): void {
  const plate = levelDetailPlate();
  const shift = plate.y - (DESIGN_H - GALLERY_GEO.plate.yDown - GALLERY_GEO.plate.h);
  drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h, LEVEL_DETAIL_TEXTURES.plaque);
  title(builder, palette, plate.y, 'memorialCard', GALLERY_CARD_TITLE);
  const idx = data.galleryCardLevelIndex ?? -1;
  const seq = data.galleryCardSeq ?? idx + 1;
  const level = data.galleryCardLevel;
  // T-Fix-05 ③：副标题含作品名（`level.name` 存在时）。
  const subtitle = level?.name !== undefined
    ? `${data.galleryCardChapterTitle ?? ''} · ${level.name} #${seq}`
    : `${data.galleryCardChapterTitle ?? ''} · #${seq}`;
  builder.text(380, DESIGN_H - 350 + shift, subtitle, {
      fill: palette.text, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
    });
  if (level !== undefined) {
    // T-Fix-05 ①：作品底缘上移至 yDown 690（原 714），给下方红字提示让出净空。
    drawBeadFace(builder, level, 240, DESIGN_H - 690 + shift, 270, 270, palette,
      undefined, data.galleryPreviewStyle ?? data.beadStyle, data.beadSize, 'center', false, undefined, true);
  }
  const styles = hallStyles();
  const owned = data.galleryOwnedStyles;
  for (const button of layout.buttons) {
    if (button.id !== 'gallery-select-style') continue;
    const slot = button.slot ?? 0;
    const styleId = styles[slot] ?? '';
    const has = owned?.[slot] === true;
    const selected = styleId === data.galleryPreviewStyle;
    const b = button.box;
    const visualY = b.y + (b.h - GALLERY_GEO.cardStyles.visualH) / 2;
    drawWoodContentFrame(builder, b.x, visualY, b.w, GALLERY_GEO.cardStyles.visualH, selected);
    builder.text(b.x + b.w / 2, visualY + GALLERY_GEO.cardStyles.visualH / 2,
      `${beadStyleLabel(styleId)}${has ? '' : ' · 锁'}`, {
        fill: has ? WOOD_CONTENT_TEXT : palette.textDim,
        font: UI_FONT.cell, align: 'center', baseline: 'middle',
      });
  }
  const info = GALLERY_GEO.cardInfo;
  drawWoodContentFrame(builder, info.x, DESIGN_H - info.yDown - info.h + shift, info.w, info.h, false);
  const first: FirstClearRecord | undefined = data.galleryCardFirstClear;
  const iy = DESIGN_H - info.yDown - info.h + shift;
  // T-Fix-05 ②：`clearedAtMs === 0` ⇒ `formatDateYmd` 为空串，不拼末尾孤立分隔符。
  const firstDate = first ? formatDateYmd(first.clearedAtMs) : '';
  builder.text(info.x + 24, iy + info.h - 38,
    first ? `首通 ${formatDurationMmSs(first.elapsedMs)}${firstDate !== '' ? ` · ${firstDate}` : ''}` : '早期版本通关', {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.labelBold, align: 'left', baseline: 'middle',
    });
  builder.text(info.x + 24, iy + info.h - 82,
    `${STAR_LABELS[data.galleryCardBestStars ?? 0] ?? STAR_LABELS[0]!}  品质 ${data.galleryCardBestSettle ?? 0}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.label, align: 'left', baseline: 'middle',
    });
  builder.text(info.x + 24, iy + 34,
    `${data.galleryCardColorCount ?? 0} 色 · ${data.galleryCardBeadCount ?? 0} 豆 · ${data.galleryCardTierLabel ?? ''}`, {
      fill: WOOD_CONTENT_TEXT, font: UI_FONT.label, align: 'left', baseline: 'middle',
    });
  if (data.galleryLockedHint) {
    // T-Fix-05 ①：红字提示下移至 yDown 720，居中于作品底 690 与材质条视觉顶 752 之间（零重叠）。
    builder.text(380, DESIGN_H - 720 + shift, data.galleryLockedHint, {
      fill: palette.danger, font: UI_FONT.cell, align: 'center', baseline: 'middle',
    });
  } else if (data.galleryShareHint) {
    // [WXG-T-1187][T-Fix-03] 分享海报状态提示：同 yDown 720 槽位（与锁提示互斥）。
    // `palette.text`（非 `WOOD_CONTENT_TEXT`）：矢量回退态纸白底（palette.panel）上奶油白仅 1.06:1，暗墨高对比双态可读。
    builder.text(380, DESIGN_H - 720 + shift, data.galleryShareHint, {
      fill: palette.text, font: UI_FONT.cell, align: 'center', baseline: 'middle',
    });
  }
  // [WXG-T-1187] 纪念卡底部对称钮组（几何同源 GALLERY_GEO）。
  // [WXG-T-1189 · TODO-MT-03] 三钮：返回 / 禅意重拼 / 分享海报（Q1=A 单入口）。
  const back = GALLERY_GEO.cardBack;
  drawDialogActionButton(builder, back.x, DESIGN_H - back.yDown - back.h + shift, back.w, back.h,
    '返回', UI_FONT.panelButton, 'cancel', false, isPressed(data, 'close-gallery-card'), data.reduceMotion);
  const zen = GALLERY_GEO.cardZen;
  drawDialogActionButton(builder, zen.x, DESIGN_H - zen.yDown - zen.h + shift, zen.w, zen.h,
    '禅意重拼', UI_FONT.panelButton, 'confirm', false, isPressed(data, 'gallery-start-zen'), data.reduceMotion);
  const share = GALLERY_GEO.cardShare;
  drawDialogActionButton(builder, share.x, DESIGN_H - share.yDown - share.h + shift, share.w, share.h,
    '分享海报', UI_FONT.panelButton, 'confirm', false, isPressed(data, 'gallery-share-poster'), data.reduceMotion);
  closeButton(builder, data, palette, shift, true);
}
