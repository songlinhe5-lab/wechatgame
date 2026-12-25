/**
 * DialogShell — 弹窗外壳五件套**唯一入口门面**（`WXG-T-1207`；spec `beads-dialog-shell-kit §3.2`）。
 *
 * 本包只立契约与入口，**不改任何弹窗的绘制调用点**（切换归包 B `WXG-T-1208` / 包 C `WXG-T-1209`）；
 * 验收 = 金样本 11 态 sha 零漂移。
 *
 * 五件 = ① 底板+阴影 `drawDialogPlate` ② 关闭叉 `drawDialogClose`
 *        ③ 确认/取消按钮 `drawDialogActionButton` ④ 标题 `drawDialogTitle`
 *        ⑤ 进出场 = re-export 框架既有单源换算器（⛔ 不新增函数，K-186）。
 *
 * ⚠ 迁移期落点 = `src/view/`（`ui-architecture-beads.md §4/§7`；⛔ 不提前建 `src/ui/kit/`）。
 */
import type { BlitFx, RenderModelBuilder } from '@wxgame/framework';
import { MENU_TEXTURES, UI_PRESS_SINK } from '../config/tuning/menu-textures.js';
import { UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';
import { LEVEL_DETAIL_TITLE_SHADOW } from '../config/tuning/level-detail.js';
import { DIALOG_CLOSE, DIALOG_TITLE_TEXTURES, DIALOG_TITLE_BOX } from '../config/tuning/dialog.js';
import type { DialogTitleKey } from '../config/tuning/dialog.js';
import type { BeadsPalette } from './palette.js';
import { withAlpha } from './palette.js';
import { drawPaperPanel, UI_FONT } from './ui-theme.js';
import { drawCloseInset } from './meta-widgets.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { drawWoodActionButton, estimateLabelWidth } from './wood-controls.js';
import { frameLen, frameFont } from './modal-frame.js';
import type { ModalFrameGeometry } from './modal-frame.js';

/**
 * ① 底板 + 阴影：位图腿保留烘焙阴影（⛔ 不叠第二层投影）；缺图腿统一纸面板。
 * 几何取**数参**（⇒ 零分配、免 `Box` / `PanelRect` 形态歧义）：既可直传 `Box` 的
 * `plate.x/y/w/h`，也可直传 `PanelRect` 的 `xMin/yMin/宽/高`；⛔ 调用方不得为凑 `Box`
 * 而在热路径构造临时对象（零分配红线）。
 *
 * 传入的 `(x, y, w, h)` 必须是**最终绘制框**（已有 `geo` 传 `geo.x/y/w/h`；`PanelRect` 传
 * `r.xMin / r.yMin / r.xMax - r.xMin / r.yMax - r.yMin`）；入口内部**不再**做 `frame*` 换算。
 *
 * ⚠ 与既有 `drawModalPlate` 的**已知差异**（登记，非本包漂移）：`drawModalPlate` 缺图腿是
 * 「纯色圆角 rect、无投影无描边」，本入口缺图腿是「纸面板：柔投影 + 1px 描边」。差异**仅在
 * 位图未注册的宿主/环境**出现；harness 与真机位图已注册 ⇒ 金样本不受影响（真机记 `[R]`）。
 */
export function drawDialogPlate(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  x: number,
  y: number,
  w: number,
  h: number,
  textureId?: string,
  fx?: BlitFx,
): void {
  if (textureId !== undefined && menuBitmapReady(textureId)) {
    // 位图阴影已烘在图里 ⇒ blit 后立即收口，⛔ 不得再发任何投影图元（双投影缺陷防线）。
    // `[WXG-T-1217]` `fx`（九宫格）仅在有图腿传 6 参；缺省 5 参调用逐字节不变。
    if (fx !== undefined) builder.blit(textureId, x, y, w, h, { fx });
    else builder.blit(textureId, x, y, w, h);
    return;
  }
  drawPaperPanel(builder, x, y, w, h, palette, UI_CONTAINER.radiusPanel, UI_CONTAINER.shadowAlphaPanel);
}

/** 对话框关闭叉位图四边阴影留白（设计 px；与母版 108×108 @2x = 88×88 钮体 + 四边 10px @2x 同源）。 */
const DIALOG_CLOSE_SHADOW_PAD = 5;

/**
 * ② 关闭叉：单一入口（视觉 44² / 臂 11，判例 WXG-T-1097）。
 * 位图就绪 ⇒ 渲染 `MENU_TEXTURES.btnDialogClose` 单张厚木叉钮 + 程序化按下叠层；
 * 缺图 / resolver 抛错 ⇒ 转发 `drawCloseInset`（零行为差）。
 * ⛔ 本入口不发/不改热区（`DIALOG_CLOSE.hitMin` 仅作契约登记，热区由调用方命中几何单源保证，§20-4）。
 */
export function drawDialogClose(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  cx: number,
  cy: number,
  pressed: boolean,
  geo?: ModalFrameGeometry,
): void {
  // `[WXG-T-1217]` `geo` 省略或 `scale === 1` ⇒ `frameLen` 恒等，命令流逐字节不变（K-186）；
  // 缩放期视觉方框与臂长同比，⛔ 不得只缩底板不缩叉。
  const visual = geo !== undefined ? frameLen(geo, DIALOG_CLOSE.visual) : DIALOG_CLOSE.visual;
  if (safeBitmapReady(MENU_TEXTURES.btnDialogClose)) {
    const pad = geo !== undefined ? frameLen(geo, DIALOG_CLOSE_SHADOW_PAD) : DIALOG_CLOSE_SHADOW_PAD;
    const dy = pressed ? -(geo !== undefined ? frameLen(geo, UI_PRESS_SINK) : UI_PRESS_SINK) : 0;
    const size = visual + pad * 2;
    builder.blit(MENU_TEXTURES.btnDialogClose, cx - size / 2, cy + dy - size / 2, size, size);
    if (pressed) {
      builder.rect(cx - visual / 2 + 1, cy + dy - visual / 2 + 1, visual - 2, visual - 2, {
        fill: palette.shadowInk,
        alpha: 0.16,
        radius: Math.round(visual * 0.24),
      });
    }
    return;
  }
  const arm = geo !== undefined ? frameLen(geo, DIALOG_CLOSE.arm) : DIALOG_CLOSE.arm;
  drawCloseInset(builder, palette, cx, cy, visual, visual, arm, pressed);
}

/** `[WXG-T-1217]` 弹窗标题统一字色 = 暖杏金（用户 2026-12-09 拍板③；色值单源 = palette）。 */
export function dialogTitleFill(palette: BeadsPalette): string {
  return palette.clearTitleInk;
}

/**
 * `[2026-12-26 · 位置方案 A + 样式方案 2]` 关卡详情 / 选关同源**副标题深棕胶囊铭牌**：
 * 复用主菜单橱窗木牌语言（`platePill` + `plateSubInk`，对比度 ≥4.6:1），消除冷蓝裸字与硬编码 hex。
 * 随 `geo` 同比缩放，热路径零分配。
 */
export function drawDialogSubtitlePill(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  cx: number,
  cy: number,
  text: string,
  font: string,
  largeText = false,
  geo?: ModalFrameGeometry,
): void {
  const pillHBase = largeText ? 48 : 42;
  const padXBase = 28;
  const rawW = estimateLabelWidth(text, font) + padXBase * 2;
  const pillWBase = rawW < 164 ? 164 : rawW > 460 ? 460 : Math.round(rawW);
  const w = geo !== undefined ? frameLen(geo, pillWBase) : pillWBase;
  const h = geo !== undefined ? frameLen(geo, pillHBase) : pillHBase;
  const lw = geo !== undefined ? frameLen(geo, 1.5) : 1.5;
  builder.rect(cx - w / 2, cy - h / 2, w, h, {
    fill: palette.platePill,
    stroke: withAlpha(palette.woodEdge, 0.65),
    lineWidth: lw,
    radius: h / 2,
  });
  builder.text(cx, cy, text, {
    fill: palette.plateSubInk,
    font: geo !== undefined ? frameFont(geo, font) : font,
    align: 'center',
    baseline: 'middle',
  });
}

/**
 * ③ 确认 / 取消按钮：木面族单源转发（`drawWoodActionButton` 同参同序，零行为差）。
 * `disabled`（`[WXG-T-1222 后续]` 末位可选）= 不可用态 ⇒ 入口顶掉金面走弱化浅面（§8-⑧）。
 * `leadingIcon` / `leadingIconSize`（`[WXG-T-1246]` 透传可选前置图标槽；缺省 `undefined` ⇒ 逐字节零影响）。
 * `ui-widgets.ts::drawButton`（四 tone）保留给内容区自定义钮，⛔ 不删不改。
 */
export function drawDialogActionButton(
  builder: RenderModelBuilder,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  font: string,
  variant: 'confirm' | 'cancel',
  highlighted: boolean,
  pressed: boolean,
  reduceMotion: boolean,
  disabled = false,
  leadingIcon?: string,
  leadingIconSize?: number,
): void {
  drawWoodActionButton(builder, x, y, w, h, text, font, variant, highlighted, pressed, reduceMotion, disabled, leadingIcon, leadingIconSize);
}

/**
 * ④ 标题：纹理字体腿（包 D `WXG-T-1210` 资产到位后才可达，**per-key 查表**）/
 * 缺图腿统一 `UI_FONT.detailTitle` + `LEVEL_DETAIL_TITLE_SHADOW`。
 *
 * - 投影色与 α 由外壳统一（`palette.plateTitleInk` + `LEVEL_DETAIL_TITLE_SHADOW.alpha`）；
 *   **字色 `fill` 由调用方传**（保留各弹窗既有 palette 键，⛔ 不新造键、不改色）。
 * - `offsetY` 取负 = 稿面 y 向下、视图 y 向上（与 `meta-level-detail-page.ts::TITLE_SHADOW_DY`
 *   同源，⛔ 不另立常量）。
 * - `geo` 省略 = 静止态（`scale === 1` 恒等，`frameFont` 返原引用，零分配，K-186）。
 * - `titleKey` 越界（两表均得 `undefined`）⇒ 落缺图腿，⛔ 不抛错。
 */
export function drawDialogTitle(
  builder: RenderModelBuilder,
  palette: BeadsPalette,
  cx: number,
  cy: number,
  titleKey: DialogTitleKey,
  text: string,
  fill: string,
  geo?: ModalFrameGeometry,
): void {
  const id = DIALOG_TITLE_TEXTURES[titleKey];
  const box = DIALOG_TITLE_BOX[titleKey];
  if (id !== undefined && id !== '' && box !== undefined && box.w > 0 && box.h > 0 && safeBitmapReady(id)) {
    const w = geo !== undefined ? frameLen(geo, box.w) : box.w;
    const h = geo !== undefined ? frameLen(geo, box.h) : box.h;
    builder.blit(id, cx - w / 2, cy - h / 2, w, h);
    return;
  }
  builder.text(cx, cy, text, {
    fill,
    font: geo !== undefined ? frameFont(geo, UI_FONT.detailTitle) : UI_FONT.detailTitle,
    align: 'center',
    baseline: 'middle',
    shadow: {
      color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha),
      offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx,
      // 稿面 y 向下、视图 y 向上 ⇒ 取负（与 TITLE_SHADOW_DY 同源）。
      offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown,
      blur: LEVEL_DETAIL_TITLE_SHADOW.blur,
    },
  });
}

/** 位图可用性查询（标题纹理腿专用）：宿主 resolver 可能抛错 ⇒ 吞掉落缺图腿，⛔ 不得让异常冒泡进 `buildRenderModel`（spec §6 Scenario 6-④）。 */
function safeBitmapReady(id: string): boolean {
  try {
    return menuBitmapReady(id);
  } catch {
    return false;
  }
}

/** ⑤ 进出场：不新增函数，仅 re-export 框架既有单源换算器（K-186：`scale === 1` 返原引用）。 */
export { modalFrameLayout, frameX, frameY, frameLen, frameFont } from './modal-frame.js';
export type { ModalFrameGeometry, ModalPanelBounds } from './modal-frame.js';
