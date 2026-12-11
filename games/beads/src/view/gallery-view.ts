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
import type { RenderModelBuilder } from '@wxgame/framework';
import { beadStyleLabel, GALLERY_GEO } from '../config/tuning.js';
import { DIALOG_CONTENT_TEXTURES } from '../config/tuning/dialog.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import { skinHallStyleIds as hallStyles } from '../config/bead-styles/registry.js';
import type { FirstClearRecord } from '../game/save-schema.js';
import type { BeadsPalette } from './palette.js';
import { withAlpha } from './palette.js';
import type { MetaButton, MetaLayout, MetaViewData } from './meta-types.js';
import { drawBeadFace } from './menu-signage.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { STAR_LABELS, isPressed } from './meta-widgets.js';
import { drawWoodActionButton, drawWoodContentFrame, TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
import { UI_FONT } from './ui-theme.js';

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
const PILL_LOCKED_BG = withAlpha(WOOD_CONTROL_INK.walnutInset, 0.65);
const PILL_LOCKED_TEXT = withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.6);
const SEAL_FALLBACK_OUTER = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.9);
const SEAL_FALLBACK_INNER = withAlpha(WOOD_CONTROL_INK.dangerText, 0.85);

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

/**
 * 热路径零分配（同 `signin-content.ts` 模具）：内容腿为模块级函数 ⇒ 数据 / 版面经模块级槽位
 * **同帧**消费（⛔ 不持状态，L5）；钮行 = 模块级预分配槽，仅就地写 `pressed`。
 */
let _galleryData: MetaViewData | null = null;
let _galleryLayout: readonly MetaButton[] = [];
let _galleryPalette: BeadsPalette | null = null;
const _cardBtns: MutableDialogButtonSpec[] = [
  { label: '禅意重拼', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
  { label: '分享海报', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];

/** 内容腿：顶栏凹槽条（双行读数）→ `‹ ›` 翻页 → 3×3 收藏墙（格与翻页均读 `layout.buttons` 同引用）。 */
function drawGalleryContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
  const data = _galleryData as MetaViewData;
  const pal = _galleryPalette as BeadsPalette;
  const g = GALLERY_GEO;
  const c = g.cell;
  const cx = content.x + content.w / 2;
  const top = content.y + content.h;
  // [WXG-T-1246] 顶栏凹槽条：`walnutInset` 底 + 柔描边，双行居中夹在 `‹ ›` 热区之间（spec §3.3-1）。
  const bar = g.band.topBar;
  const barW = frameLen(geo, bar.w);
  const barH = frameLen(geo, bar.h);
  builder.rect(cx - barW / 2, top - frameLen(geo, bar.topDown) - barH, barW, barH, {
    fill: WALNUT_INSET,
    stroke: WALNUT_INSET_BORDER,
    lineWidth: frameLen(geo, bar.lineWidth),
    radius: frameLen(geo, bar.radius),
  });
  builder.text(cx, top - frameLen(geo, bar.statCyDown),
    `收藏 ${data.galleryTotalCleared ?? 0}/${data.galleryTotalLevels ?? 0}  ★ ${data.galleryTotalStars ?? 0}/${data.galleryMaxStars ?? 0}`, {
      fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
  // T-Fix-01：当前大关标题行同时渲染章内收藏比；[WXG-T-1246] 改 `goldAccent` 高对比（彻底替代暗木上低对比 `pal.text`）。
  builder.text(cx, top - frameLen(geo, bar.arcCyDown),
    `${data.galleryArcTitle ?? ''} ${data.galleryArcCleared ?? 0}/${data.galleryArcTotal ?? 0}`, {
      fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
      shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
  const slots = data.gallerySlots;
  const levels = data.galleryLevels;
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
      drawWoodActionButton(builder, x, y, w, h, prev ? '‹' : '›', frameFont(geo, UI_FONT.panelTitle), 'cancel', !disabled,
        isPressed(data, button.id), data.reduceMotion);
      continue;
    }
    if (button.id !== 'gallery-pick') continue;
    const slot = button.slot ?? 0;
    const levelIdx = slots?.[slot] ?? -1;
    const level = levelIdx >= 0 ? levels?.[slot] : undefined;
    const cleared = levelIdx >= 0 && (data.starsByLevel[levelIdx] ?? 0) > 0;
    if (level !== undefined && cleared) {
      // [WXG-T-1246] 已收藏格：木框 + 上部暖亚麻展陈内衬 + 珠面居内衬居中 + 底部暖金星（spec §3.3-1）。
      drawWoodContentFrame(builder, x, y, w, h, false);
      const matX = x + frameLen(geo, c.padX);
      const matY = y + frameLen(geo, c.padBottom);
      const matW = w - frameLen(geo, c.padX * 2);
      const matH = h - frameLen(geo, c.padBottom + c.padTop);
      builder.rect(matX, matY, matW, matH, {
        fill: LINEN_BG,
        stroke: LINEN_BORDER,
        lineWidth: frameLen(geo, 1),
        radius: frameLen(geo, c.matRadius),
      });
      drawBeadFace(builder, level, matX, matY, matW, matH, pal,
        undefined, data.beadStyle, data.beadSize, 'center', false, undefined, true);
      builder.text(x + w / 2, y + frameLen(geo, c.starRise), STAR_LABELS[data.starsByLevel[levelIdx] ?? 0] ?? STAR_LABELS[0]!, {
        fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
      });
    } else {
      // [WXG-T-1246] 未收藏格：暗胡桃木凹槽底 + 内缩柔描边槽 + 居中「未收藏」（奶油字 α0.65）。
      builder.rect(x, y, w, h, {
        fill: WALNUT_INSET,
        stroke: WALNUT_INSET_BORDER,
        lineWidth: frameLen(geo, c.emptyStroke),
        radius: frameLen(geo, c.emptyRadius),
      });
      const inset = frameLen(geo, c.emptyInset);
      builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
        stroke: EMPTY_SLOT_STROKE,
        lineWidth: frameLen(geo, c.emptyStroke),
        radius: frameLen(geo, c.emptyRadius),
      });
      builder.text(x + w / 2, y + h / 2, level === undefined ? '' : '未收藏', {
        fill: EMPTY_CELL_TEXT, font: frameFont(geo, UI_FONT.label), align: 'center', baseline: 'middle',
      });
    }
  }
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
  builder.text(cx, top - frameLen(geo, g.cardBand.subtitleCyDown), subtitle, {
    fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
    shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
  });
  // [WXG-T-1246] 珠面装裱画框：`286²` 木框 + 内缩 8px 暖亚麻画芯，拼豆成品如挂画居中呈现（spec §3.3-2）。
  const band = g.cardBand;
  const frameSize = frameLen(geo, band.frameSize);
  const frameL = cx - frameSize / 2;
  const frameB = top - frameLen(geo, band.frameTopDown) - frameSize;
  drawWoodContentFrame(builder, frameL, frameB, frameSize, frameSize, false);
  const matInset = frameLen(geo, band.frameInset);
  builder.rect(frameL + matInset, frameB + matInset, frameSize - matInset * 2, frameSize - matInset * 2, {
    fill: LINEN_BG,
    radius: frameLen(geo, band.frameRadius),
  });
  const bead = frameLen(geo, band.beadSize);
  if (level !== undefined) {
    drawBeadFace(builder, level, cx - bead / 2, top - frameLen(geo, band.beadTopDown) - bead,
      bead, bead, pal, undefined, data.galleryPreviewStyle ?? data.beadStyle, data.beadSize, 'center', false, undefined, true);
  }
  const styles = hallStyles();
  const owned = data.galleryOwnedStyles;
  const st = g.cardStyles;
  for (let i = 0; i < _galleryLayout.length; i += 1) {
    const button = _galleryLayout[i]!;
    if (button.id !== 'gallery-select-style') continue;
    const slot = button.slot ?? 0;
    const styleId = styles[slot] ?? '';
    const has = owned?.[slot] === true;
    const selected = styleId === data.galleryPreviewStyle;
    const b = button.box;
    const x = frameX(geo, b.x);
    const w = frameLen(geo, b.w);
    const visualH = frameLen(geo, st.visualH);
    const visualY = frameY(geo, b.y + (b.h - st.visualH) / 2);
    const pillRadius = frameLen(geo, st.visualRadius);
    // [WXG-T-1246] 材质胶囊木质三档（spec §3.3-2）：选中 = 琥珀底 + 暖金描边；未选已拥有 = 胡桃凹槽；未解锁 = 凹槽弱化档。
    if (selected) {
      builder.rect(x, visualY, w, visualH, {
        fill: WOOD_CONTROL_INK.amberTabTop,
        stroke: WOOD_CONTROL_INK.amberTabBorder,
        lineWidth: frameLen(geo, 2.5),
        radius: pillRadius,
      });
    } else if (has) {
      builder.rect(x, visualY, w, visualH, {
        fill: WALNUT_INSET,
        stroke: WALNUT_INSET_BORDER,
        lineWidth: frameLen(geo, 1.5),
        radius: pillRadius,
      });
    } else {
      builder.rect(x, visualY, w, visualH, {
        fill: PILL_LOCKED_BG,
        stroke: EMPTY_SLOT_STROKE,
        lineWidth: frameLen(geo, 1),
        radius: pillRadius,
      });
    }
    builder.text(x + w / 2, visualY + visualH / 2, `${beadStyleLabel(styleId)}${has ? '' : ' · 锁'}`, {
      fill: selected || has ? WOOD_CONTENT_TEXT : PILL_LOCKED_TEXT,
      font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
    });
  }
  const info = g.cardInfo;
  const infoW = frameLen(geo, info.w);
  const infoH = frameLen(geo, info.h);
  const infoX = cx - infoW / 2;
  const infoY = top - frameLen(geo, band.infoTopDown) - infoH;
  drawWoodContentFrame(builder, infoX, infoY, infoW, infoH, false);
  const first: FirstClearRecord | undefined = data.galleryCardFirstClear;
  const textX = infoX + frameLen(geo, info.padX);
  // T-Fix-05 ②：`clearedAtMs === 0` ⇒ `formatDateYmd` 为空串，不拼末尾孤立分隔符。
  const firstDate = first ? formatDateYmd(first.clearedAtMs) : '';
  builder.text(textX, infoY + infoH - frameLen(geo, info.firstClearDrop),
    first ? `首通 ${formatDurationMmSs(first.elapsedMs)}${firstDate !== '' ? ` · ${firstDate}` : ''}` : '早期版本通关', {
      fill: GOLD_ACCENT, font: frameFont(geo, UI_FONT.labelBold), align: 'left', baseline: 'middle',
    });
  builder.text(textX, infoY + infoH - frameLen(geo, info.qualityDrop),
    `${STAR_LABELS[data.galleryCardBestStars ?? 0] ?? STAR_LABELS[0]!}  品质 ${data.galleryCardBestSettle ?? 0}`, {
      fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.label), align: 'left', baseline: 'middle',
    });
  builder.text(textX, infoY + frameLen(geo, info.summaryRise),
    `${data.galleryCardColorCount ?? 0} 色 · ${data.galleryCardBeadCount ?? 0} 豆 · ${data.galleryCardTierLabel ?? ''}`, {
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
  _galleryData = data;
  _galleryLayout = layout.buttons;
  _galleryPalette = palette;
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
  }, drawGalleryContentLeg);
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
