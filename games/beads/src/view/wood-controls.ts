/**
 * 木面控件单源：装扮馆卡 / 确认弹窗 / 签到格 / 好友榜钮共用的**内容背景框**与**通用按钮**画法。
 *
 * 来源 = Figma「装扮馆」`434:46` 的 `内容背景框 · 9s`（`448:52`）与 `通用按钮 · 9s`（`434:45`）。
 * 位图未注册时的程序化回退（⛔ 不另起一套版式）：同几何、同色、同字。
 * 纯绘制、无状态、零分配（模块级常量）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { UI_CONTAINER } from '../config/tuning.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { withAlpha } from './palette.js';
import { pressOffset } from './ui-theme.js';

/** 内容框凹槽底 / 暖黄边（稿 `448:52`）；色值单源 = `config/wood-palette.ts`。 */
export const WOOD_CONTENT_BG = WOOD_CONTROL_INK.contentBg;
export const WOOD_CONTENT_BORDER_YELLOW = WOOD_CONTROL_INK.contentBorder;
/** 内容框内字（奶油白）与深色字影（墨 α0.78）。 */
export const WOOD_CONTENT_TEXT = WOOD_CONTROL_INK.contentText;
export const TEXT_SHADOW_DARK = withAlpha(WOOD_CONTROL_INK.shadowInk, 0.78);
/** 已领 / 已完成格的深色罩（稿 `#2E1606` α0.45，由绘制侧叠 alpha）。 */
export const WOOD_CLAIMED_SHADE = WOOD_CONTROL_INK.claimedShade;

const BTN_CONFIRM_BG = WOOD_CONTROL_INK.confirmBg;
const BTN_CONFIRM_HIGHLIGHT = WOOD_CONTROL_INK.confirmHighlight;
const BTN_CONFIRM_SHADOW = WOOD_CONTROL_INK.confirmShadow;
const BTN_CONFIRM_STROKE = WOOD_CONTROL_INK.confirmStroke;
const BTN_CONFIRM_TEXT = WOOD_CONTROL_INK.confirmText;

const BTN_CANCEL_BG = WOOD_CONTROL_INK.cancelBg;
const BTN_CANCEL_HIGHLIGHT = WOOD_CONTROL_INK.cancelHighlight;
const BTN_CANCEL_SHADOW = WOOD_CONTROL_INK.cancelShadow;
const BTN_CANCEL_STROKE = WOOD_CONTROL_INK.cancelStroke;
const BTN_CANCEL_TEXT = WOOD_CONTROL_INK.cancelText;

/** 黄色 Highlight 叠加层（今日格 / 穿戴中 / 按下态共用）。 */
export const BTN_YELLOW_HIGHLIGHT_FILL = WOOD_CONTROL_INK.yellowFill;
export const BTN_YELLOW_HIGHLIGHT_STROKE = WOOD_CONTROL_INK.yellowStroke;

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
    builder.rect(x, y, w, h, {
        fill: WOOD_CONTENT_BG,
        stroke: WOOD_CONTENT_BORDER_YELLOW,
        lineWidth: equippedHighlight ? 4 : 3,
        radius: UI_CONTAINER.radiusCard,
    });
}

/**
 * 共用按钮绘制（`穿戴中 / 穿戴 / 解锁 XX / 确认购买 / 确认穿戴 / 取消 / 领取 / 返回 / 去设置开启` 同源）：
 * - Normal 态：焦糖橡木（`confirm`）或暖米浅木（`cancel`）立体倒角胶囊；
 * - Highlight 态（`highlighted` 常驻高亮或 `pressed` 按下态）：直接在 Normal 态上程序化叠加暖黄 Highlight 层。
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
): void {
    const by = y + pressOffset(pressed, reduceMotion);
    const isCancel = variant === 'cancel';
    const bg = isCancel ? BTN_CANCEL_BG : BTN_CONFIRM_BG;
    const stroke = isCancel ? BTN_CANCEL_STROKE : BTN_CONFIRM_STROKE;
    const topLight = isCancel ? BTN_CANCEL_HIGHLIGHT : BTN_CONFIRM_HIGHLIGHT;
    const botShadow = isCancel ? BTN_CANCEL_SHADOW : BTN_CONFIRM_SHADOW;
    const txtColor = isCancel ? BTN_CANCEL_TEXT : BTN_CONFIRM_TEXT;

    // 1. Normal 态立体木胶囊底座
    builder.rect(x, by, w, h, {
        fill: bg,
        stroke,
        lineWidth: 2,
        radius: UI_CONTAINER.radiusChip,
    });
    // 顶缘受光高光 & 底缘承重暗线
    builder.rect(x + 6, by + h - 6, w - 12, 3, { fill: topLight, alpha: 0.75, radius: 2 });
    builder.rect(x + 6, by + 3, w - 12, 4, { fill: botShadow, alpha: 0.70, radius: 2 });

    // 2. 程序化黄色 Highlight 叠加态（穿戴中常驻高亮 / 按下反馈共用）
    if (highlighted || pressed) {
        builder.rect(x, by, w, h, {
            fill: BTN_YELLOW_HIGHLIGHT_FILL,
            alpha: highlighted ? 0.38 : 0.24,
            stroke: BTN_YELLOW_HIGHLIGHT_STROKE,
            lineWidth: 2.5,
            radius: UI_CONTAINER.radiusChip,
        });
    }

    // 3. 按钮文字
    builder.text(x + w / 2, by + h / 2, text, {
        fill: txtColor,
        font,
        align: 'center',
        baseline: 'middle',
        shadow: isCancel ? undefined : { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 1 },
    });
}
