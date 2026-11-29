/**
 * SkinsContent — 装扮馆弹窗与二次确认弹窗（**WXG-T-363** · 正本 = `design/ux/ux-spec.md` v1.57 §3.8）。
 *
 * 2026-11-29 改版：
 * - 底板与标题复用关卡详情木牌（`levelDetailPlate` 581×1044 + `drawModalPlate` + `LEVEL_DETAIL_GEO.title`），
 *   右上角凹槽 `✕` 关闭（`close-skins`）及牌外遮罩关闭（`dismiss-skins`）。
 * - 左右 2 列豆面卡片：顶部豆面名称、中间单行并排 4 颗不同颜色的放大珠子（复用 `drawFilledBead`）、
 *   底部操作按钮（`穿戴中` / `穿戴` / `解锁 {价}` / `不可购买`）。
 * - 点击未穿戴卡片弹出二次确认对话框（`skin-confirm`）：解锁购买确认 / 切换穿戴确认。
 *
 * ⛔ 不持有状态：数据由调用方每帧传入；版式由传入的 plate 派生（L5 / 热路径零分配）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import {
    DESIGN_H,
    DESIGN_W,
    LEVEL_DETAIL_GEO,
    LEVEL_DETAIL_TITLE_SHADOW,
    SKINS_CARD_H,
    SKINS_CARD_TOP_INSET,
    SKIN_PRICES_COINS,
    UI_CONTAINER,
} from '../config/tuning.js';
import { registeredSkins } from '../config/skins/registry.js';
import { drawFilledBead } from './bead-render.js';
import { levelDetailPlate } from './meta-layout.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { drawCloseInset, drawModalPlate } from './meta-widgets.js';
import { type BeadsPalette, withAlpha } from './palette.js';
import type { SettingsBox } from './settings-content.js';
import { UI_FONT, pressOffset } from './ui-theme.js';
import { drawButton } from './ui-widgets.js';

/** 标题：`tokens.md §7` 无对应键 ⇒ 承 `SIGNIN_TITLE` 判例维持字面（⛔ 不为此新造令牌）。 */
export const SKINS_TITLE = '装扮馆';

const GEO = LEVEL_DETAIL_GEO;
const BASE_PLATE_Y = DESIGN_H - GEO.plate.yDown - GEO.plate.h;
const TITLE_DY = DESIGN_H - GEO.title.cyDown - BASE_PLATE_Y;
const CLOSE_DY = DESIGN_H - GEO.close.cyDown - BASE_PLATE_Y;

/** 卡内节奏（三段布局：名称 / 单行 4 颗放大珠子 / 底部操作按钮）。 */
const CARD_PAD = 18;
const CARD_TITLE_H = 36;
const CARD_BTN_H = 52;
const CARD_BEAD_SIZE = 44;
const CARD_BEAD_GAP = 6;
/** 4 颗不同颜色的固定色槽索引（红 / 黄 / 蓝 / 绿，模块级零分配）。 */
const PREVIEW_COLOR_INDICES: readonly number[] = [0, 1, 2, 3];

/**
 * 拥有态查询（宿主注入：`BeadsShell` → `MetaState.ownsSkin`）。
 * 缺省全 `false` ⇒ 未买断态显示解锁价、⛔ 视图不自言「已拥有」（同位图腿的保守口径）。
 */
let _skinOwned: (skinId: string) => boolean = () => false;
export function setSkinOwnedResolver(fn?: (skinId: string) => boolean): void {
    _skinOwned = fn ?? (() => false);
}

/**
 * 装扮馆卡区列几何（在 581 宽木牌内左右 2 列陈列）。
 */
export const SKIN_CARD_GRID = Object.freeze({ sideInset: 36, colGap: 20, cols: 2 });

/**
 * 二次确认弹窗几何（居中小型木牌，叠在 `skins` 之上）。
 */
export const SKIN_CONFIRM_GEO = Object.freeze({
    w: 520,
    h: 480,
    pad: 28,
    titleH: 64,
    closeSize: 38,
    closeArm: 10,
    closeInsetX: 44,
    closeInsetY: 42,
    btnW: 206,
    btnH: 72,
    btnGap: 24,
    btnBottom: 30,
    beadSize: 64,
    beadGap: 14,
});

/** 二次确认弹窗居中木牌外框（设计空间 y-up）。 */
export function skinConfirmPlate(): SettingsBox {
    return {
        x: (DESIGN_W - SKIN_CONFIRM_GEO.w) / 2,
        y: (DESIGN_H - SKIN_CONFIRM_GEO.h) / 2,
        w: SKIN_CONFIRM_GEO.w,
        h: SKIN_CONFIRM_GEO.h,
    };
}

/**
 * 卡区版式：**列几何单源 = `SKIN_CARD_GRID`**，卡高 / 卡顶缘住 `tuning.ts`；
 * 槽序 = `registeredSkins()` **注册序**（⛔ 页面另排序，判例 = S9 §8-15）。
 */
export function skinCardBoxes(plate: SettingsBox): SettingsBox[] {
    const cols = SKIN_CARD_GRID.cols;
    const rowW = plate.w - SKIN_CARD_GRID.sideInset * 2;
    const colW = (rowW - SKIN_CARD_GRID.colGap * (cols - 1)) / cols;
    const top = plate.y + plate.h - SKINS_CARD_TOP_INSET;
    const n = registeredSkins().length;
    const cards: SettingsBox[] = [];
    for (let i = 0; i < n; i++) {
        const row = (i / cols) | 0;
        const col = i % cols;
        cards.push({
            x: plate.x + SKIN_CARD_GRID.sideInset + col * (colW + SKIN_CARD_GRID.colGap),
            y: top - SKINS_CARD_H - row * (SKINS_CARD_H + SKIN_CARD_GRID.colGap),
            w: colW,
            h: SKINS_CARD_H,
        });
    }
    return cards;
}

/**
 * 状态按钮文案四态（ux v1.57 §3.8）：`穿戴中` / `穿戴` / `解锁 {价}` / `不可购买`。
 * 走**文案通道** ⇒ ⛔ 红点、⛔ 新提示位（全局唯一提示位仍 = 签到 `MENU_SIGNIN_DOT_R`）。
 */
function statusText(skinId: string, currentSkinId: string): string {
    if (skinId === currentSkinId) return '穿戴中';
    if (_skinOwned(skinId)) return '穿戴';
    const price = SKIN_PRICES_COINS[skinId];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/**
 * 在 `(cx, cy)` 水平居中绘制单行并排 4 颗不同颜色、同豆面风格的放大珠子。
 */
function drawFourPreviewBeads(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    beadSize: number,
    beadGap: number,
): void {
    const totalW = PREVIEW_COLOR_INDICES.length * beadSize + (PREVIEW_COLOR_INDICES.length - 1) * beadGap;
    const startX = cx - totalW / 2 + beadSize / 2;
    for (let i = 0; i < PREVIEW_COLOR_INDICES.length; i++) {
        drawFilledBead(
            builder,
            startX + i * (beadSize + beadGap),
            cy,
            PREVIEW_COLOR_INDICES[i]!,
            { size: beadSize },
        );
    }
}

/**
 * 画一张皮肤卡（`card` 来自 {@link skinCardBoxes}，与热区同一盒子）。
 * 位置参数而非 spec 对象 = 每帧零分配（`ui-widgets::drawButton` 同口径）。
 */
export function drawSkinCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    skinIndex: number,
    currentSkinId: string,
    pressed: boolean,
    reduceMotion: boolean,
    palette: BeadsPalette,
): void {
    const skin = registeredSkins()[skinIndex];
    if (!skin) return;
    const tokens = skin.tokens;
    const equipped = skin.id === currentSkinId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    // 卡底 = 该肤纸面（`panel`）；已穿戴态用暖金描边高亮，未穿戴态用常规边框。
    builder.rect(card.x, card.y + dy, card.w, card.h, {
        fill: tokens.panel,
        stroke: equipped ? palette.plateSubInk : palette.panelBorder,
        lineWidth: equipped ? 4 : UI_CONTAINER.strokePanel,
        radius: UI_CONTAINER.radiusCard,
    });

    // 1. 顶部居中：豆面名称
    builder.text(
        card.x + card.w / 2,
        top - CARD_PAD - CARD_TITLE_H / 2 + dy,
        skin.label,
        {
            fill: tokens.text,
            font: UI_FONT.body,
            align: 'center',
            baseline: 'middle',
        },
    );

    // 2. 中间居中：单行并排 4 颗不同颜色的放大珠子
    const midTop = top - CARD_PAD - CARD_TITLE_H;
    const midBottom = card.y + CARD_PAD + CARD_BTN_H;
    drawFourPreviewBeads(
        builder,
        card.x + card.w / 2,
        (midTop + midBottom) / 2 + dy,
        CARD_BEAD_SIZE,
        CARD_BEAD_GAP,
    );

    // 3. 底部操作按钮（穿戴中 / 穿戴 / 解锁 价）
    drawButton(
        builder,
        tokens,
        card.x + CARD_PAD,
        card.y + CARD_PAD + dy,
        card.w - CARD_PAD * 2,
        CARD_BTN_H,
        'wood',
        UI_CONTAINER.radiusChip,
        statusText(skin.id, currentSkinId),
        UI_FONT.label,
        pressed,
    );
}

/**
 * 画装扮馆主弹窗（复用关卡详情木牌底板、标题槽与右上凹槽 `✕`）。
 */
export function drawSkinsPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const plate = levelDetailPlate();
    drawModalPlate(builder, palette, plate);

    // 顶部木牌匾标题「装扮馆」
    builder.text(plate.x + (GEO.title.cx - GEO.plate.x), plate.y + TITLE_DY, SKINS_TITLE, {
        fill: palette.plateSubInk,
        font: UI_FONT.detailTitle,
        align: 'center',
        baseline: 'middle',
        shadow: {
            color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha),
            offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx,
            offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown,
            blur: LEVEL_DETAIL_TITLE_SHADOW.blur,
        },
    });

    // 左右 2 列豆面卡片
    for (const b of layout.buttons) {
        if (b.id !== 'skin-tap') continue;
        drawSkinCard(
            builder,
            b.box,
            b.slot ?? 0,
            data.skinId,
            data.pressed === b,
            data.reduceMotion,
            palette,
        );
    }

    // 右上角凹槽 ✕ 关闭按钮
    const cl = GEO.close;
    drawCloseInset(
        builder,
        palette,
        plate.x + (cl.cx - GEO.plate.x),
        plate.y + CLOSE_DY,
        cl.w,
        cl.h,
        cl.arm,
        data.pressed?.id === 'close-skins',
    );
}

/**
 * 画装扮馆二次确认弹窗（`skin-confirm`：购买解锁确认 / 切换穿戴确认）。
 */
export function drawSkinConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const skin = registeredSkins()[data.skinConfirmIndex ?? -1];
    if (!skin) return;
    const mode = data.skinConfirmMode ?? 'equip';
    const plate = skinConfirmPlate();
    drawModalPlate(builder, palette, plate);

    const isBuy = mode === 'buy';
    const title = isBuy ? '确认解锁' : '确认穿戴';
    const price = SKIN_PRICES_COINS[skin.id];
    const prompt = isBuy && price !== undefined
        ? `确定消耗 ${price} 豆子解锁该豆面吗？`
        : '确定切换穿戴该豆面吗？';

    // 顶部标题
    builder.text(plate.x + plate.w / 2, plate.y + plate.h - SKIN_CONFIRM_GEO.titleH / 2 - 12, title, {
        fill: palette.plateSubInk,
        font: UI_FONT.title,
        align: 'center',
        baseline: 'middle',
        shadow: {
            color: withAlpha(palette.plateTitleInk, LEVEL_DETAIL_TITLE_SHADOW.alpha),
            offsetX: LEVEL_DETAIL_TITLE_SHADOW.dx,
            offsetY: -LEVEL_DETAIL_TITLE_SHADOW.dyDown,
            blur: LEVEL_DETAIL_TITLE_SHADOW.blur,
        },
    });

    // 右上角 ✕
    drawCloseInset(
        builder,
        palette,
        plate.x + plate.w - SKIN_CONFIRM_GEO.closeInsetX,
        plate.y + plate.h - SKIN_CONFIRM_GEO.closeInsetY,
        SKIN_CONFIRM_GEO.closeSize,
        SKIN_CONFIRM_GEO.closeSize,
        SKIN_CONFIRM_GEO.closeArm,
        data.pressed?.id === 'close-skin-confirm',
    );

    // 中间浅米色内容框
    const innerX = plate.x + SKIN_CONFIRM_GEO.pad;
    const innerY = plate.y + SKIN_CONFIRM_GEO.btnBottom + SKIN_CONFIRM_GEO.btnH + 22;
    const innerW = plate.w - SKIN_CONFIRM_GEO.pad * 2;
    const innerH = plate.y + plate.h - SKIN_CONFIRM_GEO.titleH - 28 - innerY;
    builder.rect(innerX, innerY, innerW, innerH, {
        fill: skin.tokens.panel,
        stroke: palette.panelBorder,
        lineWidth: UI_CONTAINER.strokePanel,
        radius: UI_CONTAINER.radiusCard,
    });

    // 4 颗并排放大珠子
    drawFourPreviewBeads(
        builder,
        plate.x + plate.w / 2,
        innerY + innerH * 0.64,
        SKIN_CONFIRM_GEO.beadSize,
        SKIN_CONFIRM_GEO.beadGap,
    );

    // 豆面名称 + 确认提示文案
    builder.text(plate.x + plate.w / 2, innerY + innerH * 0.30, skin.label, {
        fill: skin.tokens.text,
        font: UI_FONT.body,
        align: 'center',
        baseline: 'middle',
    });
    builder.text(plate.x + plate.w / 2, innerY + innerH * 0.14, prompt, {
        fill: skin.tokens.text,
        font: UI_FONT.label,
        align: 'center',
        baseline: 'middle',
    });

    // 底部双按钮：取消 / 确认购买（或确认穿戴）
    for (const b of layout.buttons) {
        if (b.id !== 'skin-confirm-cancel' && b.id !== 'skin-confirm-ok') continue;
        const pressed = data.pressed === b;
        const dy = pressOffset(pressed, data.reduceMotion);
        const isOk = b.id === 'skin-confirm-ok';
        drawButton(
            builder,
            palette,
            b.box.x,
            b.box.y + dy,
            b.box.w,
            b.box.h,
            isOk ? 'wood' : 'paper',
            UI_CONTAINER.radiusChip,
            isOk ? (isBuy ? '确认购买' : '确认穿戴') : '取消',
            UI_FONT.button,
            pressed,
        );
    }
}
