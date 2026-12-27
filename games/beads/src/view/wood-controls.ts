/**
 * 木面控件单源：装扮馆卡 / 确认弹窗 / 签到格 / 好友榜钮共用的**内容背景框**与**通用按钮**画法。
 *
 * 来源 = Figma「装扮馆」`434:46` 的 `内容背景框 · 9s`（`448:52`）与 `通用按钮 · 9s`（`434:45`）。
 * 位图未注册时的程序化回退（⛔ 不另起一套版式）：同几何、同色、同字。
 * 纯绘制、无状态、零分配（模块级常量）。
 */
import { nineSliceFx, nineSliceGrayFx, type RenderModelBuilder } from '@wxgame/framework';
import { SHOP_CAT_TEXTURES, UI_CONTAINER, type ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';

import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import type { BeadsSkin } from '../config/skins/registry.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import { mixWith, withAlpha } from './palette.js';
import type { ShopCatPose, ShopCatViewData } from './meta-types.js';
import { UI_FONT, pressOffset } from './ui-theme.js';

/** 控件通用几何帧（`scale === 1` ⇒ `frame*` 恒等返回，静息零漂移零分配）。 */
const WOOD_IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

/** 双页签单侧绘制（内部共用；⛔ 不导出）。 */
function drawWoodTabSide(
    builder: RenderModelBuilder,
    box: { x: number; y: number; w: number; h: number },
    label: string,
    active: boolean,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry,
): void {
    const tex = active ? MENU_TEXTURES.btnConfirm9s : MENU_TEXTURES.btnCancel9s;
    if (menuBitmapReady(tex)) {
        drawWoodActionButton(
            builder,
            frameX(geo, box.x),
            frameY(geo, box.y),
            frameLen(geo, box.w),
            frameLen(geo, box.h),
            label,
            frameFont(geo, UI_FONT.button),
            active ? 'confirm' : 'cancel',
            false,
            pressed,
            reduceMotion,
        );
        return;
    }
    const dy = pressOffset(pressed, reduceMotion);
    const x = frameX(geo, box.x);
    const y = frameY(geo, box.y + dy);
    const w = frameLen(geo, box.w);
    const h = frameLen(geo, box.h);
    const radius = frameLen(geo, UI_CONTAINER.radiusChip);
    if (active) {
        builder.rect(x, y, w, h, {
            fill: WOOD_CONTROL_INK.amberTabTop,
            lineWidth: frameLen(geo, 2.5),
            radius,
        });
        builder.rect(x, y, w, h / 2, { fill: WOOD_CONTROL_INK.amberTabBot, radius });
        builder.rect(x, y, w, h, {
            stroke: WOOD_CONTROL_INK.amberTabBorder,
            lineWidth: frameLen(geo, 2.5),
            radius,
        });
    } else {
        builder.rect(x, y, w, h, {
            fill: WOOD_CONTROL_INK.cancelBg,
            stroke: WOOD_CONTROL_INK.cancelStroke,
            lineWidth: frameLen(geo, 2),
            radius,
        });
    }
    builder.text(x + w / 2, y + h / 2, label, {
        fill: active ? WOOD_CONTENT_TEXT : WOOD_CONTROL_INK.cancelText,
        font: frameFont(geo, UI_FONT.button),
        align: 'center',
        baseline: 'middle',
        shadow: active ? { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 } : undefined,
    });
}

/**
 * 通用双页签原语（装扮馆 / 后续签到·展厅共用）：选中侧暖琥珀木质激活态，
 * 未选中侧奶油浅木未激活态；按下态施加 `pressOffset`。全坐标 / 字号走 `frame*`（K-186），
 * 零裸 hex（色值单源 `WOOD_CONTROL_INK`），零状态零分配。
 */
export function drawWoodDualTabs(
    builder: RenderModelBuilder,
    leftBox: { x: number; y: number; w: number; h: number },
    rightBox: { x: number; y: number; w: number; h: number },
    leftLabel: string,
    rightLabel: string,
    activeSide: 'left' | 'right',
    pressedSide: 'left' | 'right' | null,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = WOOD_IDENTITY_GEO,
): void {
    drawWoodTabSide(builder, leftBox, leftLabel, activeSide === 'left', pressedSide === 'left', reduceMotion, geo);
    drawWoodTabSide(builder, rightBox, rightLabel, activeSide === 'right', pressedSide === 'right', reduceMotion, geo);
}

/**
 * `[WXG-T-1357]` 通用三页签原语（装扮馆三页签专用）：复用 {@link drawWoodTabSide}，
 * 全坐标 / 字号走 `frame*`（K-186），零裸 hex，零状态零分配。
 */
export function drawWoodTripleTabs(
    builder: RenderModelBuilder,
    b0: { x: number; y: number; w: number; h: number },
    b1: { x: number; y: number; w: number; h: number },
    b2: { x: number; y: number; w: number; h: number },
    l0: string,
    l1: string,
    l2: string,
    activeIdx: 0 | 1 | 2,
    pressedIdx: 0 | 1 | 2 | null,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = WOOD_IDENTITY_GEO,
): void {
    drawWoodTabSide(builder, b0, l0, activeIdx === 0, pressedIdx === 0, reduceMotion, geo);
    drawWoodTabSide(builder, b1, l1, activeIdx === 1, pressedIdx === 1, reduceMotion, geo);
    drawWoodTabSide(builder, b2, l2, activeIdx === 2, pressedIdx === 2, reduceMotion, geo);
}

/**
 * `[WXG-T-1362]` 通用四页签原语（装扮馆四页签专用）：复用 {@link drawWoodTabSide}，
 * 全坐标 / 字号走 `frame*`（K-186），零裸 hex，零状态零分配。
 */
export function drawWoodQuadTabs(
    builder: RenderModelBuilder,
    b0: { x: number; y: number; w: number; h: number },
    b1: { x: number; y: number; w: number; h: number },
    b2: { x: number; y: number; w: number; h: number },
    b3: { x: number; y: number; w: number; h: number },
    l0: string,
    l1: string,
    l2: string,
    l3: string,
    activeIdx: 0 | 1 | 2 | 3,
    pressedIdx: 0 | 1 | 2 | 3 | null,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = WOOD_IDENTITY_GEO,
): void {
    drawWoodTabSide(builder, b0, l0, activeIdx === 0, pressedIdx === 0, reduceMotion, geo);
    drawWoodTabSide(builder, b1, l1, activeIdx === 1, pressedIdx === 1, reduceMotion, geo);
    drawWoodTabSide(builder, b2, l2, activeIdx === 2, pressedIdx === 2, reduceMotion, geo);
    drawWoodTabSide(builder, b3, l3, activeIdx === 3, pressedIdx === 3, reduceMotion, geo);
}

/** 翻页木质箭头按钮绘制（纹理就绪走新切图，缺图回退 `drawWoodActionButton`）。 */
function drawWoodPagerButton(
    builder: RenderModelBuilder,
    box: { x: number; y: number; w: number; h: number },
    texId: string,
    fallbackGlyph: string,
    pressed: boolean,
    disabled: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry,
): void {
    const activePress = pressed && !disabled;
    if (menuBitmapReady(texId)) {
        const dy = pressOffset(activePress, reduceMotion);
        const x = frameX(geo, box.x);
        const y = frameY(geo, box.y + dy);
        const w = frameLen(geo, box.w);
        const h = frameLen(geo, box.h);
        if (activePress) {
            builder.rect(x - 2, y - 2, w + 4, h + 4, {
                fill: BTN_CONFIRM_HI_GLOW,
                radius: frameLen(geo, 18),
            });
        }
        builder.blit(texId, x, y, w, h, disabled ? { alpha: 0.48 } : undefined);
        return;
    }
    drawWoodActionButton(
        builder,
        frameX(geo, box.x), frameY(geo, box.y),
        frameLen(geo, box.w), frameLen(geo, box.h),
        fallbackGlyph, frameFont(geo, UI_FONT.button), 'cancel', false,
        activePress, reduceMotion, disabled,
    );
}

/**
 * 通用分页器原语：左木质箭头 / `${pageIndex + 1}/${totalPages}` / 右木质箭头，首末页禁翻态。
 * 全坐标 / 字号走 `frame*`（K-186），零裸 hex，零状态零分配。
 */
export function drawWoodPager(
    builder: RenderModelBuilder,
    prevBox: { x: number; y: number; w: number; h: number },
    nextBox: { x: number; y: number; w: number; h: number },
    labelCx: number,
    labelCy: number,
    pageIndex: number,
    totalPages: number,
    pressedSide: 'prev' | 'next' | null,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = WOOD_IDENTITY_GEO,
): void {
    const total = totalPages > 0 ? totalPages : 1;
    const idx = pageIndex < 0 ? 0 : pageIndex > total - 1 ? total - 1 : pageIndex;
    const prevDisabled = idx <= 0;
    const nextDisabled = idx >= total - 1;
    drawWoodPagerButton(
        builder, prevBox, MENU_TEXTURES.btnPagerPrev, '◀',
        pressedSide === 'prev', prevDisabled, reduceMotion, geo,
    );
    drawWoodPagerButton(
        builder, nextBox, MENU_TEXTURES.btnPagerNext, '▶',
        pressedSide === 'next', nextDisabled, reduceMotion, geo,
    );
    builder.text(frameX(geo, labelCx), frameY(geo, labelCy), `${idx + 1}/${total}`, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/** 内容框凹槽底 / 暖黄边（稿 `448:52`）；色值单源 = `config/wood-palette.ts`。 */
export const WOOD_CONTENT_BG = WOOD_CONTROL_INK.contentBg;
export const WOOD_CONTENT_BORDER_YELLOW = WOOD_CONTROL_INK.contentBorder;
/** 内容框内字（奶油白）与深色字影（`contentTextShadow` α0.75；T-Fix-05 起与按钮字影 `confirmTextShadow` 解耦）。 */
export const WOOD_CONTENT_TEXT = WOOD_CONTROL_INK.contentText;
/** 通用按钮圆角（数据驱动收口 = `UI_CONTAINER.radiusWoodAction`，Figma `434:45`）。 */
const BTN_RADIUS = UI_CONTAINER.radiusWoodAction;
const BTN_DROP_SHADOW_CONFIRM = withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.55);
const BTN_DROP_SHADOW_CANCEL = withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.45);
/** 按钮字影（确认钮 Normal 态专用；调此值勿连带内容框投影 = `TEXT_SHADOW_DARK`）。 */
const BTN_TEXT_SHADOW = withAlpha(WOOD_CONTROL_INK.confirmTextShadow, 0.75);
/** 内容框 / 标题文字深投影（`contentTextShadow` α0.75；消费方 = 签到 / 展厅 / 好友榜 / 海报 / 预览页等）。 */
export const TEXT_SHADOW_DARK = withAlpha(WOOD_CONTROL_INK.contentTextShadow, 0.75);
/** 已领 / 已完成格的深色罩（稿 `#2E1606` α0.45，由绘制侧叠 alpha）。 */
export const WOOD_CLAIMED_SHADE = WOOD_CONTROL_INK.claimedShade;

const BTN_CONFIRM_TOP = WOOD_CONTROL_INK.confirmTop;
const BTN_CONFIRM_BG = WOOD_CONTROL_INK.confirmBg;
const BTN_CONFIRM_BOT = WOOD_CONTROL_INK.confirmBot;
const BTN_CONFIRM_HIGHLIGHT = withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.92);
const BTN_CONFIRM_SHADOW = withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.90);
const BTN_CONFIRM_STROKE = WOOD_CONTROL_INK.confirmStroke;
const BTN_CONFIRM_TEXT = WOOD_CONTROL_INK.confirmText;

const BTN_CANCEL_TOP = WOOD_CONTROL_INK.cancelTop;
const BTN_CANCEL_BG = WOOD_CONTROL_INK.cancelBg;
const BTN_CANCEL_BOT = WOOD_CONTROL_INK.cancelBot;
const BTN_CANCEL_HIGHLIGHT = withAlpha(WOOD_CONTROL_INK.cancelHighlight, 0.95);
const BTN_CANCEL_SHADOW = withAlpha(WOOD_CONTROL_INK.cancelShadow, 0.80);
const BTN_CANCEL_STROKE = WOOD_CONTROL_INK.cancelStroke;
const BTN_CANCEL_TEXT = WOOD_CONTROL_INK.cancelText;

const BTN_CONFIRM_HI_TOP = WOOD_CONTROL_INK.confirmHiTop;
const BTN_CONFIRM_HI_MID = WOOD_CONTROL_INK.confirmHiMid;
const BTN_CONFIRM_HI_BOT = WOOD_CONTROL_INK.confirmHiBot;
const BTN_CONFIRM_HI_LIGHT = withAlpha(WOOD_CONTROL_INK.confirmHiLight, 0.95);
const BTN_CONFIRM_HI_SHADOW = withAlpha(WOOD_CONTROL_INK.confirmHiShadow, 0.85);
const BTN_CONFIRM_HI_STROKE = WOOD_CONTROL_INK.confirmHiStroke;
const BTN_CONFIRM_HI_GLOW = withAlpha(WOOD_CONTROL_INK.confirmHiGlow, 0.50);

const BTN_CANCEL_HI_TOP = WOOD_CONTROL_INK.cancelHiTop;
const BTN_CANCEL_HI_MID = WOOD_CONTROL_INK.cancelHiMid;
const BTN_CANCEL_HI_BOT = WOOD_CONTROL_INK.cancelHiBot;
const BTN_CANCEL_HI_LIGHT = withAlpha(WOOD_CONTROL_INK.cancelHiLight, 0.95);
const BTN_CANCEL_HI_SHADOW = withAlpha(WOOD_CONTROL_INK.cancelHiShadow, 0.85);
const BTN_CANCEL_HI_STROKE = WOOD_CONTROL_INK.cancelHiStroke;
const BTN_CANCEL_HI_GLOW = withAlpha(WOOD_CONTROL_INK.cancelHiGlow, 0.45);

/** 黄色 Highlight 叠加层（今日格 / 穿戴中 / 按下态共用）。 */
export const BTN_YELLOW_HIGHLIGHT_FILL = WOOD_CONTROL_INK.yellowFill;
export const BTN_YELLOW_HIGHLIGHT_STROKE = WOOD_CONTROL_INK.yellowStroke;

/** 通用按钮九宫格端帽（热路径零分配预构）。 */
const WOOD_BTN_NINE_SLICE = nineSliceFx(48, 36);
const WOOD_BTN_NINE_SLICE_GRAY = nineSliceGrayFx(48, 36, 1);
/** 按钮本体圆角（实测 456×160 @2x 源图 = 16dp）与台面中心相对逻辑框中心的 y-up 偏移（避开底部 8dp 阴影 + 5dp 厚度）。 */
const BTN_BODY_RADIUS = 16;
const BTN_DECK_CENTER_DY = 4.5;

const BTN_CONFIRM_DISABLED_TOP = WOOD_CONTROL_INK.confirmDisabledTop;
const BTN_CONFIRM_DISABLED_BG = WOOD_CONTROL_INK.confirmDisabledBg;
const BTN_CONFIRM_DISABLED_BOT = WOOD_CONTROL_INK.confirmDisabledBot;
const BTN_CONFIRM_DISABLED_HIGHLIGHT = withAlpha(WOOD_CONTROL_INK.confirmDisabledHighlight, 0.92);
const BTN_CONFIRM_DISABLED_SHADOW = withAlpha(WOOD_CONTROL_INK.confirmDisabledShadow, 0.90);
const BTN_CONFIRM_DISABLED_STROKE = WOOD_CONTROL_INK.confirmDisabledStroke;
const BTN_CONFIRM_DISABLED_TEXT = WOOD_CONTROL_INK.confirmDisabledText;
const BTN_CONFIRM_DISABLED_TEXT_SHADOW = withAlpha(WOOD_CONTROL_INK.confirmDisabledTextShadow, 0.65);

const BTN_CANCEL_DISABLED_TOP = WOOD_CONTROL_INK.cancelDisabledTop;
const BTN_CANCEL_DISABLED_BG = WOOD_CONTROL_INK.cancelDisabledBg;
const BTN_CANCEL_DISABLED_BOT = WOOD_CONTROL_INK.cancelDisabledBot;
const BTN_CANCEL_DISABLED_HIGHLIGHT = withAlpha(WOOD_CONTROL_INK.cancelDisabledHighlight, 0.95);
const BTN_CANCEL_DISABLED_SHADOW = withAlpha(WOOD_CONTROL_INK.cancelDisabledShadow, 0.80);
const BTN_CANCEL_DISABLED_STROKE = WOOD_CONTROL_INK.cancelDisabledStroke;
const BTN_CANCEL_DISABLED_TEXT = WOOD_CONTROL_INK.cancelDisabledText;

/** [WXG-T-1246] 前置图标缺省边长（调用方显式传 `leadingIconSize` 时不生效；设计 px）。 */
export const LEADING_ICON_DEFAULT_SIZE = 28;
/** [T-Fix-02] 前置图标与文字的中缝比例（随 `iconSize` 同比派生 ⇒ K-186 补间同轴缩放；
 * `8 / 28` = 设计稿 28px 图标配 8px 缝）。 */
const LEADING_ICON_GAP_RATIO = 8 / 28;

/**
 * [T-Fix-02] 命令级无测宽 ⇒ 按字符类估宽：CJK/全角 `1.0×px`、ASCII 字母/数字 `0.58×px`、
 * 空格 `0.32×px`，其余符号按全角兜底（估宽只用于前置图标的避让锚 ⇒ 偏保守无碍）。
 * 零分配：纯 `charCodeAt` 遍历 + 手写 `px` 字号解析（⛔ 无正则 / 无子串 / 无临时集合；
 * 仅前置图标就绪时每按钮至多调用一次）。
 */
export function estimateLabelWidth(text: string, font: string): number {
    const px = parseFontPxSize(font);
    let w = 0;
    for (let i = 0; i < text.length; i += 1) {
        const c = text.charCodeAt(i);
        if (c === 32) {
            w += 0.32 * px;
        } else if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
            w += 0.58 * px;
        } else {
            w += px;
        }
    }
    return w;
}

/** 手写解析 `"<num>px …"` 字号（零分配；无 `px` 或非法 ⇒ `1`，宽度按比例系数退化仍单调）。 */
function parseFontPxSize(font: string): number {
    const pxAt = font.indexOf('px');
    if (pxAt < 1) return 1;
    const end = pxAt - 1;
    let dot = -1;
    let start = end;
    while (start >= 0) {
        const c = font.charCodeAt(start);
        if (c >= 48 && c <= 57) {
            start -= 1;
        } else if (c === 46 && dot < 0) {
            dot = start;
            start -= 1;
        } else {
            break;
        }
    }
    start += 1;
    if (start > end) return 1;
    const intEnd = dot < 0 ? end + 1 : dot;
    let size = 0;
    for (let i = start; i < intEnd; i += 1) size = size * 10 + (font.charCodeAt(i) - 48);
    if (dot >= 0) {
        let frac = 0;
        let scale = 0.1;
        for (let i = dot + 1; i <= end; i += 1) {
            frac += (font.charCodeAt(i) - 48) * scale;
            scale *= 0.1;
        }
        size += frac;
    }
    return size > 0 ? size : 1;
}

/**
 * 共用带边框内容背景框（装扮馆 4 张卡片 & 二次确认弹窗内容区 & 签到格同源绘制）：
 * 暖木纹凹槽底色 + 四周统一暖黄色边框（已穿戴态略加粗）。
 */
export function drawWoodContentFrame(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    w: number,
    h: number,
    equippedHighlight = false,
): void {
    if (menuBitmapReady(MENU_TEXTURES.contentBox9s)) {
        builder.blit(MENU_TEXTURES.contentBox9s, x, y, w, h, { fx: nineSliceFx(48, 48) });
        if (equippedHighlight) {
            builder.rect(x, y, w, h, {
                stroke: WOOD_CONTENT_BORDER_YELLOW,
                lineWidth: 4,
                radius: UI_CONTAINER.radiusCard,
            });
        }
        return;
    }
    builder.rect(x, y, w, h, {
        fill: WOOD_CONTENT_BG,
        stroke: WOOD_CONTENT_BORDER_YELLOW,
        lineWidth: equippedHighlight ? 4 : 3,
        radius: UI_CONTAINER.radiusCard,
    });
}

/** 纵向渐变分段数（平滑过渡，消除大高度按钮三段色带断层）。 */
const BTN_GRAD_STEPS = 12;

function drawSmoothVerticalGradient(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    topColor: string,
    midColor: string,
    botColor: string,
): void {
    const stripH = h / BTN_GRAD_STEPS;
    for (let i = 0; i < BTN_GRAD_STEPS; i += 1) {
        const t = (i + 0.5) / BTN_GRAD_STEPS;
        const fill = t < 0.5 ? mixWith(topColor, midColor, t * 2) : mixWith(midColor, botColor, (t - 0.5) * 2);
        const stripY = y + h - (i + 1) * stripH;
        const midY = stripY + stripH * 0.5;
        const dy = Math.min(midY - y, y + h - midY);
        let dx = 0;
        if (r > 0 && dy < r) {
            const cd = r - dy;
            dx = Math.max(0, r - Math.sqrt(Math.max(0, r * r - cd * cd)));
        }
        const sw = w - 2 * dx;
        if (sw > 0) {
            builder.rect(x + dx, stripY, sw, stripH + 0.6, { fill, radius: 0 });
        }
    }
}

/**
 * 共用按钮绘制（`穿戴中 / 穿戴 / 解锁 XX / 确认购买 / 确认穿戴 / 取消 / 领取 / 返回 / 去设置开启` 同源）：
 * - Normal 态：焦糖橡木（`confirm`）或暖米浅木（`cancel`）外投影 + 三段纵向木纹渐变 + 描边胶囊；
 * - Highlight 态（`highlighted` 常驻高亮或 `pressed` 按下态）：切换专用高亮渐变组
 *   （`confirmHi*` / `cancelHi*`，含金色外发光与按钮字影取消），非在 Normal 上叠黄罩；
 * - **`disabled` 不可用态**（`[WXG-T-1222 后续 · §8-⑧]`）：顶掉 `variant: 'confirm'` 的金面与一切 hi 腿
 *   ⇒ 一律走浅面（cancel）Normal；零新色。§8-⑧ 的「禁用 = 弱化档」由本入口单点兜住，
 *   调用方 ⛔ 不必再按可用与否改 `variant`（缺省 `false` ⇒ 既有调用逐字节不变）。
 * - **`leadingIcon` 可选前置图标**（`[WXG-T-1246]`，spec `beads-dialog-content-menu §2`；T-Fix-02 重排）：
 *   缺省 `undefined` ⇒ 逐字节零影响；仅当传入且 `menuBitmapReady(leadingIcon)` 为真时，
 *   「图标 + iconGap + 文字」**整组在按钮内居中**（T-Fix-02：文字锚 = `cx + (iconSize + iconGap) / 2`，
 *   图标左缘 = `cx − 总宽 / 2`，文字左缘与图标右缘恒留 `iconGap` ⇒ 多字文案不再压图标；
 *   组宽溢出按钮时图标钉在 `x + iconGap` 防越左缘）。`iconGap = iconSize × 8/28` 随图标同比
 *   缩放（K-186）；文字宽由 {@link estimateLabelWidth} 零分配估出（命令级无测宽）。
 *   `leadingIconSize` 已由调用方经 `frameLen` 缩放（K-186），本入口直用绘制值。
 */
export function drawWoodActionButton(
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
    const by = y + pressOffset(pressed && !disabled, reduceMotion);
    // [WXG-T-1246 / T-Fix-02] 前置图标就绪判定（与按钮自身位图腿无关；未就绪 ⇒ shift=0 逐字节等价）。
    // 图标 + 缝 + 文字整组居中：图标左缘 = `cx − (iconSize + iconGap + textW) / 2`，组宽溢出按钮
    // 时 `Math.max` 钉在 `x + iconGap` 防越左缘；`iconGap` 随 `iconSize` 同比派生（K-186）。
    const iconSize = leadingIconSize ?? LEADING_ICON_DEFAULT_SIZE;
    const iconGap = iconSize * LEADING_ICON_GAP_RATIO;
    const iconReady = leadingIcon !== undefined && menuBitmapReady(leadingIcon);
    const iconShift = iconReady ? (iconSize + iconGap) / 2 : 0;
    let iconLeft = 0;
    if (iconReady) {
        const totalW = iconSize + iconGap + estimateLabelWidth(text, font);
        iconLeft = Math.max(x + iconGap, x + w / 2 - totalW / 2);
    }
    // `disabled` 走各自灰度态（confirm/cancel 均去饱和，⛔ 不吃高亮外发光）。
    const isCancel = variant === 'cancel';
    const isHi = !disabled && (highlighted || pressed);
    const r = h < BTN_RADIUS * 2 ? h / 2 : BTN_RADIUS;
    const innerR = r > 2 ? r - 2 : 0;

    const topGrad = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_TOP : BTN_CONFIRM_DISABLED_TOP)
        : isHi ? (isCancel ? BTN_CANCEL_HI_TOP : BTN_CONFIRM_HI_TOP) : (isCancel ? BTN_CANCEL_TOP : BTN_CONFIRM_TOP);
    const midGrad = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_BG : BTN_CONFIRM_DISABLED_BG)
        : isHi ? (isCancel ? BTN_CANCEL_HI_MID : BTN_CONFIRM_HI_MID) : (isCancel ? BTN_CANCEL_BG : BTN_CONFIRM_BG);
    const botGrad = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_BOT : BTN_CONFIRM_DISABLED_BOT)
        : isHi ? (isCancel ? BTN_CANCEL_HI_BOT : BTN_CONFIRM_HI_BOT) : (isCancel ? BTN_CANCEL_BOT : BTN_CONFIRM_BOT);
    const topLight = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_HIGHLIGHT : BTN_CONFIRM_DISABLED_HIGHLIGHT)
        : isHi ? (isCancel ? BTN_CANCEL_HI_LIGHT : BTN_CONFIRM_HI_LIGHT) : (isCancel ? BTN_CANCEL_HIGHLIGHT : BTN_CONFIRM_HIGHLIGHT);
    const botShadow = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_SHADOW : BTN_CONFIRM_DISABLED_SHADOW)
        : isHi ? (isCancel ? BTN_CANCEL_HI_SHADOW : BTN_CONFIRM_HI_SHADOW) : (isCancel ? BTN_CANCEL_SHADOW : BTN_CONFIRM_SHADOW);
    const stroke = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_STROKE : BTN_CONFIRM_DISABLED_STROKE)
        : isHi ? (isCancel ? BTN_CANCEL_HI_STROKE : BTN_CONFIRM_HI_STROKE) : (isCancel ? BTN_CANCEL_STROKE : BTN_CONFIRM_STROKE);
    const txtColor = disabled
        ? (isCancel ? BTN_CANCEL_DISABLED_TEXT : BTN_CONFIRM_DISABLED_TEXT)
        : (isCancel || isHi ? BTN_CANCEL_TEXT : BTN_CONFIRM_TEXT);
    const txtShadow = disabled
        ? (isCancel ? undefined : { color: BTN_CONFIRM_DISABLED_TEXT_SHADOW, offsetX: 0, offsetY: -2, blur: 2 })
        : (isCancel || isHi ? undefined : { color: BTN_TEXT_SHADOW, offsetX: 0, offsetY: -2, blur: 2 });

    const tex = isCancel ? MENU_TEXTURES.btnCancel9s : MENU_TEXTURES.btnConfirm9s;
    if (menuBitmapReady(tex)) {
        // 434:36/39 = 456×160（220×72 @2x 含阴影留白）；按钮本体位于 (x+2, by+6, w-4, h-4)，r=16。
        const bx = x + 2;
        const byBody = by + 6;
        const bw = w - 4;
        const bh = h - 4;
        if (isHi) {
            builder.rect(bx - 2, byBody - 2, bw + 4, bh + 4, {
                fill: isCancel ? BTN_CANCEL_HI_GLOW : BTN_CONFIRM_HI_GLOW,
                radius: BTN_BODY_RADIUS + 2,
            });
        }
        builder.blit(tex, x - 2, by - 2, w + 4, h + 4, {
            fx: disabled ? WOOD_BTN_NINE_SLICE_GRAY : WOOD_BTN_NINE_SLICE,
        });
        if (isHi) {
            builder.rect(bx + 2, byBody + 2, bw - 4, bh - 4, {
                fill: withAlpha(BTN_YELLOW_HIGHLIGHT_FILL, 0.25),
                radius: BTN_BODY_RADIUS - 2,
            });
            builder.rect(bx - 1, byBody - 1, bw + 2, bh + 2, {
                stroke: isCancel ? BTN_CANCEL_HI_STROKE : BTN_CONFIRM_HI_STROKE,
                lineWidth: 2,
                radius: BTN_BODY_RADIUS + 1,
            });
        }
        const deckCy = by + h / 2 + BTN_DECK_CENTER_DY;
        if (leadingIcon !== undefined && iconShift > 0) {
            builder.blit(leadingIcon, iconLeft, deckCy - iconSize / 2, iconSize, iconSize);
        }
        builder.text(x + w / 2 + iconShift, deckCy, text, {
            fill: txtColor,
            font,
            align: 'center',
            baseline: 'middle',
            shadow: txtShadow,
        });
        return;
    }

    // 1. 外阴影（Normal 底影 / Highlight 金色外发光）
    if (isHi) {
        builder.rect(x - 2, by - 2, w + 4, h + 4, {
            fill: isCancel ? BTN_CANCEL_HI_GLOW : BTN_CONFIRM_HI_GLOW,
            alpha: 0.45,
            radius: r + 2,
        });
    } else {
        builder.rect(x, by - 4, w, h, {
            fill: isCancel ? BTN_DROP_SHADOW_CANCEL : BTN_DROP_SHADOW_CONFIRM,
            radius: r,
        });
    }

    // 2. 顶高光 + 三段纵向木纹渐变 + 底倒角 + 描边（对齐 Figma 434:45 通用按钮·9s）：
    // 设计空间 **y-up**（`rect` 的 y = 下缘，y 越大越靠上）⇒ 主体必须「上亮下暗」＝
    // topGrad → midGrad → botGrad 自顶向下，顶高光只露上缘 5px、底倒角只露底缘 5px。
    // 用户 2026-12-09 令「渐变上下颠倒」= 修 5eab1292 把带序按 y-down 排导致的反向（判据 =
    // Figma 9s-bg 三段渐变端值 上 #F5E3C2 → 下 #D1AD7D）。
    builder.rect(x, by, w, h, { fill: topLight, radius: r });
    if (h > 10) {
        const bodyH = h - 10;
        builder.rect(x, by, w, h - 5, { fill: botShadow, radius: r });
        builder.rect(x, by + 5, w, bodyH, { fill: topGrad, radius: innerR });
        drawSmoothVerticalGradient(builder, x, by + 5, w, bodyH, innerR, topGrad, midGrad, botGrad);
    }
    builder.rect(x, by, w, h, {
        stroke,
        lineWidth: isHi ? 2.5 : 2,
        radius: r,
    });

    // 3. 按钮文字
    if (leadingIcon !== undefined && iconShift > 0) {
        builder.blit(leadingIcon, iconLeft, by + h / 2 - iconSize / 2, iconSize, iconSize);
    }
    builder.text(x + w / 2 + iconShift, by + h / 2, text, {
        fill: txtColor,
        font,
        align: 'center',
        baseline: 'middle',
        shadow: txtShadow,
    });
}

// ─────────── [WXG-T-1334 · P3-B2] 镇店三花猫「咪豆」纯绘制原语（spec §3.3）

const CAT_PERIOD_BREATHE = 1.2;
const CAT_AMP_BREATHE = 0.025;
const CAT_PERIOD_REST = 1.6;
const CAT_AMP_REST = 0.02;
const CAT_PERIOD_POUNCE = 0.7;
const CAT_AMP_POUNCE = 0.05;
/** 扑豆 Q 弹挤压的横向补偿系数（纵向 +amp 时横向 −amp×本值）。 */
const CAT_POUNCE_SQUASH_X = 0.6;
const CAT_BUBBLE_STROKE_W = 2.5;
const CAT_BUBBLE_ARROW_HALF_W = 11;
const CAT_BUBBLE_ARROW_H = 13;
const CAT_PAW_BUBBLE_SLICE = nineSliceFx(80, 48);
const CAT_BUBBLE_TEXT_SHADOW = Object.freeze({
    color: WOOD_CONTROL_INK.contentTextShadow,
    offsetX: 1,
    offsetY: -1,
    blur: 2,
});
const _catBubbleArrowPts = new Float32Array(6);
const CAT_TAU = Math.PI * 2;

/**
 * 姿态 → 6 键纹理映射（消费全部 6 键，`check:assets` 零死登记；`styleSet` 缺省 `'style2'`）。
 */
export function shopCatTextureId(styleSet: ShopCatStyleSet | undefined, pose: ShopCatPose): string {
    const style5 = styleSet === 'style5';
    if (pose === 'nap' || pose === 'tilt_inspect') {
        return style5 ? SHOP_CAT_TEXTURES.style5Nap : SHOP_CAT_TEXTURES.style2Nap;
    }
    if (pose === 'pounce_bead' || pose === 'celebrate') {
        return style5 ? SHOP_CAT_TEXTURES.style5Pounce : SHOP_CAT_TEXTURES.style2Pounce;
    }
    return style5 ? SHOP_CAT_TEXTURES.style5Sunbathe : SHOP_CAT_TEXTURES.style2Sunbathe;
}

/** 气泡文案非空且非纯空白（零分配扫描）。 */
function hasVisibleBubbleText(text: string | null): text is string {
    if (text === null || text.length === 0) return false;
    for (let i = 0; i < text.length; i += 1) {
        if (text.charCodeAt(i) > 32) return true;
    }
    return false;
}

/**
 * 咪豆绘制原语（4 场景共用）：1:1 底居中（`side = min(w,h)` 不横拉）+ 程序化呼吸/挤压微动效
 * （`reduceMotion` 静止；确定性 `Math.sin`，⛔ `Math.random()`）+ 可选气泡。全坐标/宽高/字号走
 * `frame*`（K-186），零裸 hex，零动态分配；不可见或纹理未就绪 ⇒ 返 `false` 零绘制命令零空框。
 */
export function drawShopCat(
    builder: RenderModelBuilder,
    box: { x: number; y: number; w: number; h: number },
    cat: ShopCatViewData | undefined,
    timeSec: number,
    reduceMotion: boolean,
    geo?: ModalFrameGeometry,
    bubbleBox?: { x: number; y: number; w: number; h: number },
): boolean {
    if (cat === undefined || !cat.visible) return false;
    const texId = shopCatTextureId(cat.styleSet, cat.pose);
    if (!menuBitmapReady(texId)) return false;
    const g = geo ?? WOOD_IDENTITY_GEO;

    let sx = 1;
    let sy = 1;
    if (!reduceMotion) {
        let period = CAT_PERIOD_BREATHE;
        let amp = CAT_AMP_BREATHE;
        let squash = false;
        if (cat.pose === 'nap' || cat.pose === 'tilt_inspect') {
            period = CAT_PERIOD_REST;
            amp = CAT_AMP_REST;
        } else if (cat.pose === 'pounce_bead' || cat.pose === 'celebrate') {
            period = CAT_PERIOD_POUNCE;
            amp = CAT_AMP_POUNCE;
            squash = true;
        }
        const wave = Math.sin((timeSec / period) * CAT_TAU);
        sy = 1 + amp * wave;
        sx = squash ? 1 - amp * CAT_POUNCE_SQUASH_X * wave : sy;
    }

    const side = Math.min(box.w, box.h);
    const cx = frameX(g, box.x + box.w / 2);
    const bottom = frameY(g, box.y);
    const dw = frameLen(g, side * sx);
    const dh = frameLen(g, side * sy);
    builder.blit(texId, cx - dw / 2, bottom, dw, dh);

    if (bubbleBox !== undefined && hasVisibleBubbleText(cat.bubbleText)) {
        const bx = frameX(g, bubbleBox.x);
        const by = frameY(g, bubbleBox.y);
        const bw = frameLen(g, bubbleBox.w);
        const bh = frameLen(g, bubbleBox.h);
        const lw = frameLen(g, CAT_BUBBLE_STROKE_W);
        // `[2026-12-26]` 气泡指向尾针：由 bubbleBox 朝向咪豆本体 `box` 中心（先画以遮住接缝）。
        const catCx = frameX(g, box.x + box.w / 2);
        const catCy = frameY(g, box.y + box.h / 2);
        const bCx = bx + bw / 2;
        const bCy = by + bh / 2;
        const dx = catCx - bCx;
        const dy = catCy - bCy;
        const ahw = frameLen(g, CAT_BUBBLE_ARROW_HALF_W);
        const ah = frameLen(g, CAT_BUBBLE_ARROW_H);
        const tuck = frameLen(g, 2);
        if (Math.abs(dy) >= Math.abs(dx)) {
            const tipX = Math.max(bx + bh * 0.45, Math.min(bx + bw - bh * 0.45, catCx));
            if (dy <= 0) {
                // 气泡在咪豆上方 ⇒ 尾针朝下指
                _catBubbleArrowPts[0] = tipX - ahw; _catBubbleArrowPts[1] = by + tuck;
                _catBubbleArrowPts[2] = tipX + ahw; _catBubbleArrowPts[3] = by + tuck;
                _catBubbleArrowPts[4] = tipX; _catBubbleArrowPts[5] = by - ah;
            } else {
                _catBubbleArrowPts[0] = tipX - ahw; _catBubbleArrowPts[1] = by + bh - tuck;
                _catBubbleArrowPts[2] = tipX + ahw; _catBubbleArrowPts[3] = by + bh - tuck;
                _catBubbleArrowPts[4] = tipX; _catBubbleArrowPts[5] = by + bh + ah;
            }
        } else {
            const tipY = Math.max(by + bh * 0.35, Math.min(by + bh * 0.65, catCy));
            if (dx < 0) {
                _catBubbleArrowPts[0] = bx + tuck; _catBubbleArrowPts[1] = tipY - ahw;
                _catBubbleArrowPts[2] = bx + tuck; _catBubbleArrowPts[3] = tipY + ahw;
                _catBubbleArrowPts[4] = bx - ah; _catBubbleArrowPts[5] = tipY;
            } else {
                _catBubbleArrowPts[0] = bx + bw - tuck; _catBubbleArrowPts[1] = tipY - ahw;
                _catBubbleArrowPts[2] = bx + bw - tuck; _catBubbleArrowPts[3] = tipY + ahw;
                _catBubbleArrowPts[4] = bx + bw + ah; _catBubbleArrowPts[5] = tipY;
            }
        }
        builder.polygon(_catBubbleArrowPts, {
            fill: WOOD_CONTROL_INK.walnutInset,
            stroke: WOOD_CONTROL_INK.goldAccent,
            lineWidth: lw,
        }, 6);
        if (menuBitmapReady(MENU_TEXTURES.catPawBubble9s)) {
            builder.blit(MENU_TEXTURES.catPawBubble9s, bx, by, bw, bh, { fx: CAT_PAW_BUBBLE_SLICE });
        } else {
            builder.rect(bx, by, bw, bh, {
                fill: WOOD_CONTROL_INK.walnutInset,
                stroke: WOOD_CONTROL_INK.goldAccent,
                lineWidth: lw,
                radius: frameLen(g, Math.min(24, bubbleBox.h / 2)),
            });
        }
        builder.text(bx + bw / 2, by + bh / 2, cat.bubbleText, {
            fill: WOOD_CONTROL_INK.contentText,
            font: frameFont(g, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
            shadow: CAT_BUBBLE_TEXT_SHADOW,
        });
    }
    return true;
}

/**
 * `[WXG-T-1446]` 台面垫程序化桌面质感层（零贴图、零裸 hex、热路径零分配）。
 * - 默认暖纸（`pattern === 'none'`）：`fillBase !== true` 时零图元，保证既有金样与 S3 基准零漂移。
 * - 对局 / 回放传 `back: true` ⇒ 全部 `rect`/`line` 进 `backGraphics`（恒压在珠面之下，双端一致）。
 * - 装扮馆预览卡 / 确认页 / 海报画芯传 `fillBase: true` 与合适 `scale` ⇒ 同一套材质所见即所得。
 */
export function drawTableMatSurface(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number,
    y: number,
    w: number,
    h: number,
    back = false,
    fillBase = false,
    scale = 1,
    radius?: number,
): void {
    const t = skin.tokens;
    if (fillBase) {
        builder.rect(x, y, w, h, {
            fill: t.background,
            ...(radius !== undefined ? { radius } : {}),
            ...(back ? { back: true } : {}),
        });
    }
    const pattern = skin.pattern;
    if (pattern === 'none' || w <= 0 || h <= 0) return;

    const s = Math.max(0.1, scale);
    const xMax = x + w;
    const yMax = y + h;

    if (pattern === 'studio-grid') {
        const step = 48 * s;
        const gridInk = withAlpha(t.slotDashed, 0.36);
        const majorInk = withAlpha(t.slotBorder, 0.42);
        const lw = Math.max(0.5, 1 * s);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 0; idx <= cols; idx += 1) {
            const gx = x + idx * step;
            builder.line(gx, y, gx, yMax, idx % 4 === 0 ? majorInk : gridInk, lw, undefined, back);
        }
        for (let idx = 0; idx <= rows; idx += 1) {
            const gy = y + idx * step;
            builder.line(x, gy, xMax, gy, idx % 4 === 0 ? majorInk : gridInk, lw, undefined, back);
        }
        const inset = 18 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.48),
                lineWidth: Math.max(0.8, 1.5 * s),
                ...(back ? { back: true } : {}),
            });
        }
        return;
    }

    if (pattern === 'sakura-linen') {
        const step = 32 * s;
        const warp = withAlpha(t.panelBorder, 0.42);
        const weft = withAlpha(t.slotDashed, 0.24);
        const lw = Math.max(0.5, 1 * s);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 0; idx <= cols; idx += 1) {
            const gx = x + idx * step;
            builder.line(gx, y, gx, yMax, warp, lw, undefined, back);
        }
        for (let idx = 0; idx <= rows; idx += 1) {
            const gy = y + idx * step;
            builder.line(x, gy, xMax, gy, weft, lw, undefined, back);
        }
        const inset = 20 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.55),
                lineWidth: Math.max(0.8, 1.5 * s),
                ...(back ? { back: true } : {}),
            });
        }
        return;
    }

    if (pattern === 'celadon-weave') {
        const band = 44 * s;
        const tint = withAlpha(t.panelBorder, 0.26);
        const lineInk = withAlpha(t.slotBorder, 0.34);
        const lw = Math.max(0.5, 1 * s);
        const rows = Math.ceil((h - 1e-6) / band);
        for (let row = 0; row < rows; row += 1) {
            const gy = y + row * band;
            if (row % 2 === 0) {
                const bh = Math.min(band, yMax - gy);
                builder.rect(x, gy, w, bh, { fill: tint, ...(back ? { back: true } : {}) });
            }
            builder.line(x, gy, xMax, gy, lineInk, lw, undefined, back);
        }
        const inset = 22 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.52),
                lineWidth: Math.max(0.8, 1.5 * s),
                ...(back ? { back: true } : {}),
            });
        }
        return;
    }

    if (pattern === 'walnut-plank') {
        const plankW = 125 * s;
        const plankAlt = withAlpha(t.panel, 0.22);
        const seam = withAlpha(t.slotDashed, 0.58);
        const grain = withAlpha(t.slotBorder, 0.26);
        const lw = Math.max(0.8, 1.5 * s);
        const cols = Math.ceil((w - 1e-6) / plankW);
        for (let col = 0; col < cols; col += 1) {
            const gx = x + col * plankW;
            const pw = Math.min(plankW, xMax - gx);
            if (col % 2 === 0) {
                builder.rect(gx, y, pw, h, { fill: plankAlt, ...(back ? { back: true } : {}) });
            }
            if (col > 0) {
                builder.line(gx, y, gx, yMax, seam, lw, undefined, back);
            }
            const g1 = gx + pw * 0.32;
            const g2 = gx + pw * 0.68;
            if (g1 < xMax) builder.line(g1, y, g1, yMax, grain, Math.max(0.5, 1 * s), undefined, back);
            if (g2 < xMax) builder.line(g2, y, g2, yMax, grain, Math.max(0.5, 1 * s), undefined, back);
        }
        return;
    }

    if (pattern === 'winter-fleece') {
        const step = 42 * s;
        const rib = withAlpha(t.slotBorder, 0.34);
        const lw = Math.max(0.5, 1.2 * s);
        const rows = Math.floor((h - 1e-6) / step);
        const cols = Math.floor((w - 1e-6) / (step * 2));
        for (let row = 0; row <= rows; row += 1) {
            const gy = y + row * step;
            builder.line(x, gy, xMax, gy, rib, lw, undefined, back);
        }
        for (let col = 0; col <= cols; col += 1) {
            const gx = x + col * step * 2;
            builder.line(gx, y, gx, yMax, withAlpha(t.panel, 0.32), lw, undefined, back);
        }
        const edge = 16 * s;
        if (w > edge * 3 && h > edge * 3) {
            builder.rect(x + edge, y + edge, w - edge * 2, h - edge * 2, {
                stroke: withAlpha(t.slotDashed, 0.56),
                lineWidth: Math.max(0.8, 2 * s),
                ...(back ? { back: true } : {}),
            });
        }
        return;
    }

    // 'gingham'（格纹棉麻浅垫）：经典双层半透宽带十字交叠，交点自然深一档成真格纹
    const cell = 52 * s;
    const bandFill = withAlpha(t.slotDashed, 0.28);
    const fineLine = withAlpha(t.slotBorder, 0.3);
    const lw = Math.max(0.5, 1 * s);
    const cols = Math.ceil((w - 1e-6) / cell);
    const rows = Math.ceil((h - 1e-6) / cell);
    for (let col = 0; col < cols; col += 1) {
        const gx = x + col * cell;
        if (col % 2 === 0) {
            builder.rect(gx, y, Math.min(cell, xMax - gx), h, {
                fill: bandFill,
                ...(back ? { back: true } : {}),
            });
        }
        builder.line(gx, y, gx, yMax, fineLine, lw, undefined, back);
    }
    for (let row = 0; row < rows; row += 1) {
        const gy = y + row * cell;
        if (row % 2 === 0) {
            builder.rect(x, gy, w, Math.min(cell, yMax - gy), {
                fill: bandFill,
                ...(back ? { back: true } : {}),
            });
        }
        builder.line(x, gy, xMax, gy, fineLine, lw, undefined, back);
    }
}

