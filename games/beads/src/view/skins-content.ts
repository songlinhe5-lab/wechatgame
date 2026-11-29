/**
 * SkinsContent — 装扮馆弹窗与二次确认弹窗（**WXG-T-363** · 正本 = `design/ux/ux-spec.md` v1.58 §3.8）。
 *
 * 对齐 Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `429:36`「装扮馆」定稿：
 * - 装扮馆主弹窗底板与标题复用关卡详情木牌（`levelDetailPlate` 581×1044 + `drawModalPlate`）；
 * - 二次确认弹窗底板与标题样式复用倒计时结束弹窗木牌（`TIMEOUT_TEXTURES.plate` 549×586 + `TIMEOUT_GEO.title`）；
 * - 装扮馆卡片背景与确认弹窗内容框共用 {@link drawSkinContentFrame}（选关暖木凹槽风 + 四周统一黄边）；
 * - 所有操作按钮共用 {@link drawSkinActionButton}（焦糖橡木 / 暖米浅木立体胶囊 + 程序化黄色 Highlight 态）。
 *
 * ⛔ 不持有状态：数据由调用方每帧传入；版式由传入的 plate 派生（L5 / 热路径零分配）。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import {
    DESIGN_H,
    DESIGN_W,
    LEVEL_DETAIL_GEO,
    LEVEL_DETAIL_TITLE_SHADOW,
    SKINS_CARD_H,
    SKINS_CARD_TOP_INSET,
    SKIN_PRICES_COINS,
    TIMEOUT_GEO,
    TIMEOUT_TEXTURES,
    UI_CONTAINER,
} from '../config/tuning.js';
import { registeredSkins } from '../config/skins/registry.js';
import { drawFilledBead } from './bead-render.js';
import { levelDetailPlate } from './meta-layout.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { drawCloseInset, drawModalPlate, menuBitmapReady } from './meta-widgets.js';
import { type BeadsPalette, withAlpha } from './palette.js';
import type { SettingsBox } from './settings-content.js';
import { UI_FONT, pressOffset } from './ui-theme.js';

/** 标题：`tokens.md §7` 无对应键 ⇒ 承 `SIGNIN_TITLE` 判例维持字面（⛔ 不为此新造令牌）。 */
export const SKINS_TITLE = '装扮馆';

const GEO = LEVEL_DETAIL_GEO;
const BASE_PLATE_Y = DESIGN_H - GEO.plate.yDown - GEO.plate.h;
const TITLE_DY = DESIGN_H - GEO.title.cyDown - BASE_PLATE_Y;
const CLOSE_DY = DESIGN_H - GEO.close.cyDown - BASE_PLATE_Y;

const TIMEOUT_PLAQUE_FX = nineSliceFx(TIMEOUT_GEO.slice.capX, TIMEOUT_GEO.slice.capY);

/** Figma 定稿共享内容框与按钮视觉令牌（模块级常量，零分配）。 */
const WOOD_CONTENT_BG = '#6B3D1B';
const WOOD_CONTENT_BORDER_YELLOW = '#F5C759';
const WOOD_CONTENT_TEXT = '#FDF6E2';
const TEXT_SHADOW_DARK = 'rgba(46, 22, 6, 0.78)';

const BTN_CONFIRM_BG = '#9B5F2B';
const BTN_CONFIRM_HIGHLIGHT = '#F2C28E';
const BTN_CONFIRM_SHADOW = '#42210A';
const BTN_CONFIRM_STROKE = '#47260D';
const BTN_CONFIRM_TEXT = '#FFFDF6';

const BTN_CANCEL_BG = '#E6C9A1';
const BTN_CANCEL_HIGHLIGHT = '#FFF9EB';
const BTN_CANCEL_SHADOW = '#946B3D';
const BTN_CANCEL_STROKE = '#613B1A';
const BTN_CANCEL_TEXT = '#452408';

const BTN_YELLOW_HIGHLIGHT_FILL = '#FFD640';
const BTN_YELLOW_HIGHLIGHT_STROKE = '#FFE880';

/** 卡内节奏（三段布局：名称 / 单行 4 颗放大珠子 / 底部共用操作按钮）。 */
const CARD_PAD = 18;
const CARD_TITLE_H = 36;
const CARD_BTN_H = 56;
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

/** 装扮馆卡区列几何（在 581 宽木牌内左右 2 列陈列）。 */
export const SKIN_CARD_GRID = Object.freeze({ sideInset: 36, colGap: 20, cols: 2 });

/**
 * 二次确认弹窗几何（复用 `TIMEOUT_GEO.plate` 549×586 木牌，底部按钮下移给内容区留足空间）。
 */
export const SKIN_CONFIRM_GEO = Object.freeze({
    w: TIMEOUT_GEO.plate.w,
    h: TIMEOUT_GEO.plate.h,
    contentW: 456,
    contentH: 256,
    contentTopInset: 146,
    closeSize: 38,
    closeArm: 10,
    closeInsetX: 38,
    closeInsetY: 38,
    btnW: 216,
    btnH: 76,
    btnGap: 24,
    btnBottom: 42,
    beadSize: 60,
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
 * 状态按钮文案四态（ux v1.58 §3.8）：`穿戴中` / `穿戴` / `解锁 {价}` / `不可购买`。
 */
function statusText(skinId: string, currentSkinId: string): string {
    if (skinId === currentSkinId) return '穿戴中';
    if (_skinOwned(skinId)) return '穿戴';
    const price = SKIN_PRICES_COINS[skinId];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/**
 * 共用带边框内容背景框（装扮馆 4 张卡片 & 二次确认弹窗内容区同源绘制）：
 * 暖木纹凹槽底色 + 四周统一暖黄色边框（已穿戴态略加粗）。
 */
function drawSkinContentFrame(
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
 * 共用按钮绘制（`穿戴中 / 穿戴 / 解锁 XX / 确认购买 / 确认穿戴 / 取消` 同源）：
 * - Normal 态：焦糖橡木（`confirm`）或暖米浅木（`cancel`）立体倒角胶囊；
 * - Highlight 态（`highlighted` 常驻高亮或 `pressed` 按下态）：直接在 Normal 态上程序化叠加暖黄 Highlight 层。
 */
function drawSkinActionButton(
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
 */
export function drawSkinCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    skinIndex: number,
    currentSkinId: string,
    pressed: boolean,
    reduceMotion: boolean,
): void {
    const skin = registeredSkins()[skinIndex];
    if (!skin) return;
    const equipped = skin.id === currentSkinId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    // 共用带黄色边框内容背景框
    drawSkinContentFrame(builder, card.x, card.y + dy, card.w, card.h, equipped);

    // 1. 顶部居中：豆面名称
    builder.text(
        card.x + card.w / 2,
        top - CARD_PAD - CARD_TITLE_H / 2 + dy,
        skin.label,
        {
            fill: WOOD_CONTENT_TEXT,
            font: UI_FONT.body,
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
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

    // 3. 底部共用操作按钮（穿戴中 = Normal + 程序化黄色 Highlight 态）
    drawSkinActionButton(
        builder,
        card.x + CARD_PAD,
        card.y + CARD_PAD + dy,
        card.w - CARD_PAD * 2,
        CARD_BTN_H,
        statusText(skin.id, currentSkinId),
        UI_FONT.label,
        'confirm',
        equipped,
        pressed,
        reduceMotion,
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

    for (const b of layout.buttons) {
        if (b.id !== 'skin-tap') continue;
        drawSkinCard(
            builder,
            b.box,
            b.slot ?? 0,
            data.skinId,
            data.pressed === b,
            data.reduceMotion,
        );
    }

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
 * 画装扮馆二次确认弹窗（`skin-confirm`：复用倒计时结束弹窗木牌与标题样式 + 共用内容框 + 共用按钮）。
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

    // 复用倒计时结束弹窗木牌底板（549×586 九宫格），缺图回退同几何程序化木牌
    if (menuBitmapReady(TIMEOUT_TEXTURES.plaque)) {
        builder.blit(TIMEOUT_TEXTURES.plaque, plate.x, plate.y, plate.w, plate.h, {
            fx: TIMEOUT_PLAQUE_FX,
        });
    } else {
        drawModalPlate(builder, palette, plate);
    }

    const isBuy = mode === 'buy';
    const title = isBuy ? '确认解锁' : '确认穿戴';
    const price = SKIN_PRICES_COINS[skin.id];
    const prompt = isBuy && price !== undefined
        ? `确定消耗 ${price} 豆子解锁该豆面吗？`
        : '确定切换穿戴该豆面吗？';

    // 复用倒计时结束弹窗标题槽位与字效
    builder.text(plate.x + plate.w / 2, plate.y + plate.h - TIMEOUT_GEO.title.cyDown, title, {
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

    // 共用带黄色边框的内容背景框（给下方按钮下移留足空间）
    const innerX = plate.x + (plate.w - SKIN_CONFIRM_GEO.contentW) / 2;
    const innerY = plate.y + plate.h - SKIN_CONFIRM_GEO.contentTopInset - SKIN_CONFIRM_GEO.contentH;
    drawSkinContentFrame(builder, innerX, innerY, SKIN_CONFIRM_GEO.contentW, SKIN_CONFIRM_GEO.contentH);

    // 4 颗并排放大珠子
    drawFourPreviewBeads(
        builder,
        plate.x + plate.w / 2,
        innerY + SKIN_CONFIRM_GEO.contentH * 0.64,
        SKIN_CONFIRM_GEO.beadSize,
        SKIN_CONFIRM_GEO.beadGap,
    );

    // 豆面名称 + 确认提示文案
    builder.text(plate.x + plate.w / 2, innerY + SKIN_CONFIRM_GEO.contentH * 0.30, skin.label, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.body,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(plate.x + plate.w / 2, innerY + SKIN_CONFIRM_GEO.contentH * 0.14, prompt, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.label,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // 底部双按钮（下移至 btnBottom，复用共用按钮绘制 + 程序化黄色 Highlight）
    for (const b of layout.buttons) {
        if (b.id !== 'skin-confirm-cancel' && b.id !== 'skin-confirm-ok') continue;
        const isOk = b.id === 'skin-confirm-ok';
        drawSkinActionButton(
            builder,
            b.box.x,
            b.box.y,
            b.box.w,
            b.box.h,
            isOk ? (isBuy ? '确认购买' : '确认穿戴') : '取消',
            UI_FONT.button,
            isOk ? 'confirm' : 'cancel',
            false,
            data.pressed === b,
            data.reduceMotion,
        );
    }
}
