/**
 * SigninContent — 七日签到弹窗内容块（ADR-0032 §4「SigninModal 签到」，UI-32；2026-11-30 Figma 定稿重绘）。
 *
 * 收口：**木牌底板 / 标题文案 / 7 格版式 / 格绘制 / 底部两钮**。几何单源 = `config/tuning/signin-panel.ts`
 * （牌内相对锚，y 向下）；木牌 = 时间到同款短背景框（`TIMEOUT_TEXTURES.plaque` 同一件）。
 * 格 = 装扮馆内容背景框（{@link drawWoodContentFrame}）；钮 = 装扮馆通用按钮（{@link drawWoodActionButton}）。
 *
 * ⛔ 不持有状态（L5）：数据由宿主每帧投影；版式由调用方传入的 plate 派生。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import {
    LEVEL_DETAIL_TITLE_SHADOW,
    SIGNIN_GEO,
    SIGNIN_REWARDS,
    SIGNIN_TEXTURES,
    UI_CONTAINER,
} from '../config/tuning.js';
import { menuBitmapReady } from './bitmap-ready.js';
import type { MetaButton, MetaViewData } from './meta-types.js';
import { label } from './meta-widgets.js';
import { withAlpha, type BeadsPalette } from './palette.js';
import { UI_FONT, drawPaperPanel } from './ui-theme.js';
import {
    BTN_YELLOW_HIGHLIGHT_FILL,
    BTN_YELLOW_HIGHLIGHT_STROKE,
    TEXT_SHADOW_DARK,
    WOOD_CLAIMED_SHADE,
    WOOD_CONTENT_TEXT,
    drawWoodActionButton,
    drawWoodContentFrame,
} from './wood-controls.js';

/** 标题：`tokens.md §7` 无对应键 ⇒ 维持既有字面（⛔ 不为此新造令牌）。 */
export const SIGNIN_TITLE = '七日签到';
/** 底部提示行（稿 `512:36`）。 */
export const SIGNIN_HINT = '每日限领一次 · 断签不清零';

const PLAQUE_FX = nineSliceFx(SIGNIN_GEO.slice.capX, SIGNIN_GEO.slice.capY);

export interface SigninBox {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

/** 副标题：`第 N / 7 天 · 今日可领|今日已领`（N = 今日序号，1 起）。 */
export function signinSubtitle(signinDay: number, canClaim: boolean): string {
    const day = Math.min(signinDay + 1, SIGNIN_REWARDS.length);
    return `第 ${day} / ${SIGNIN_REWARDS.length} 天 · ${canClaim ? '今日可领' : '今日已领'}`;
}

/**
 * 7 格：4 + 3 居中，第一行顶缘 = 木牌顶下 `cell.rowTopDown`（几何见 {@link SIGNIN_GEO}）。
 * `[WXG-T-460]` 守卫保留：格顶须落在标题基线（木牌顶下 `title.cyDown`）之下，二者不压叠。
 */
export function signinCellLayout(plate: SigninBox): SigninBox[] {
    const g = SIGNIN_GEO.cell;
    const cells: SigninBox[] = [];
    for (let i = 0; i < SIGNIN_REWARDS.length; i++) {
        const row = i < 4 ? 0 : 1;
        const col = row === 0 ? i : i - 4;
        const perRow = row === 0 ? 4 : 3;
        const rowW = perRow * g.w + (perRow - 1) * g.gapX;
        cells.push({
            x: plate.x + (plate.w - rowW) / 2 + col * (g.w + g.gapX),
            y: plate.y + plate.h - g.rowTopDown - row * (g.h + g.gapY) - g.h,
            w: g.w,
            h: g.h,
        });
    }
    return cells;
}

/** 底部两钮的**绘制**框（热区由 meta-layout 按 `TOUCH_MIN` 另给，视觉钮居中于热区内）。 */
export function signinButtonBox(plate: SigninBox, index: 0 | 1): SigninBox {
    const g = SIGNIN_GEO.btn;
    const total = g.w * 2 + g.gap;
    const left = plate.x + (plate.w - total) / 2;
    return {
        x: left + index * (g.w + g.gap),
        y: plate.y + plate.h - g.yDown - g.h,
        w: g.w,
        h: g.h,
    };
}

/**
 * 整页绘制：木牌 → 标题 → 副标题 → 7 格 → 提示 → 领取 / 返回。
 * 指令顺序即层序（后画在上）；⛔ 不做导航判断，按钮 id 由 layout 给出。
 */
export function drawSigninPage(
    builder: RenderModelBuilder,
    plate: SigninBox,
    cells: readonly SigninBox[],
    buttons: readonly MetaButton[],
    data: MetaViewData,
    palette: BeadsPalette,
): void {
    const cx = plate.x + plate.w / 2;
    if (menuBitmapReady(SIGNIN_TEXTURES.plaque)) {
        builder.blit(SIGNIN_TEXTURES.plaque, plate.x, plate.y, plate.w, plate.h, { fx: PLAQUE_FX });
    } else {
        drawPaperPanel(builder, plate.x, plate.y, plate.w, plate.h, palette, SIGNIN_GEO.plate.radius, UI_CONTAINER.shadowAlphaPanel);
    }

    // 标题：与时间到 / 关卡详情同一木牌标题参数（ExtraBold 64 + 投影）。
    builder.text(cx, plate.y + plate.h - SIGNIN_GEO.title.cyDown, SIGNIN_TITLE, {
        fill: palette.woodText,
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
    builder.text(cx, plate.y + plate.h - SIGNIN_GEO.subtitle.cyDown, signinSubtitle(data.signinDay, data.canClaim), {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.plateSub,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    drawSigninContent(builder, cells, data.signinDay, data.canClaim);

    builder.text(cx, plate.y + plate.h - SIGNIN_GEO.hint.cyDown, SIGNIN_HINT, {
        fill: WOOD_CONTENT_TEXT,
        font: UI_FONT.plateSub,
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    for (const b of buttons) {
        // 视觉钮取 {@link signinButtonBox}（60 高）；`b.box` 是 TOUCH_MIN 热区，只管命中。
        const pressed = data.pressed?.id === b.id;
        const v = signinButtonBox(plate, b.id === 'claim' ? 0 : 1);
        drawWoodActionButton(
            builder,
            v.x,
            v.y,
            v.w,
            v.h,
            label(b.id, data),
            UI_FONT.button,
            b.id === 'claim' ? 'confirm' : 'cancel',
            false,
            pressed,
            data.reduceMotion,
        );
    }
}

/**
 * 格绘制：已领 = 木框 + 深色罩 + ✓；今日 = 黄色高亮（α0.24 叠层 + 亮线描边）；未领 = 奖励。
 * 每格：「第N天」（顶）+ ◆金币（中）+ ❤心（有则画，下）；已领只画 ✓。
 */
export function drawSigninContent(
    builder: RenderModelBuilder,
    cells: readonly SigninBox[],
    signinDay: number,
    canClaim: boolean,
): void {
    const t = SIGNIN_GEO.cellText;
    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i]!;
        const reward = SIGNIN_REWARDS[i]!;
        const claimed = i < signinDay || (i === signinDay && !canClaim);
        const today = i === signinDay;
        const cx = cell.x + cell.w / 2;
        const top = cell.y + cell.h;

        drawWoodContentFrame(builder, cell.x, cell.y, cell.w, cell.h, today);
        if (today) {
            builder.rect(cell.x, cell.y, cell.w, cell.h, {
                fill: BTN_YELLOW_HIGHLIGHT_FILL,
                alpha: 0.24,
                stroke: BTN_YELLOW_HIGHLIGHT_STROKE,
                lineWidth: 2.5,
                radius: UI_CONTAINER.radiusCard,
            });
        }
        if (claimed) {
            builder.rect(cell.x, cell.y, cell.w, cell.h, {
                fill: WOOD_CLAIMED_SHADE,
                alpha: 0.45,
                radius: UI_CONTAINER.radiusCard,
            });
        }

        builder.text(cx, top - t.dayCyDown, `第${i + 1}天`, {
            fill: WOOD_CONTENT_TEXT,
            font: UI_FONT.cell,
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        if (claimed) {
            builder.text(cx, top - t.coinCyDown, '✓', {
                fill: WOOD_CONTENT_TEXT,
                font: UI_FONT.panelTitle,
                align: 'center',
                baseline: 'middle',
                shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
            });
            continue;
        }
        builder.text(cx, top - t.coinCyDown, `◆${reward.coins}`, {
            fill: WOOD_CONTENT_TEXT,
            font: UI_FONT.label,
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        if (reward.hearts > 0) {
            builder.text(cx, top - t.heartCyDown, `❤${reward.hearts}`, {
                fill: WOOD_CONTENT_TEXT,
                font: UI_FONT.cell,
                align: 'center',
                baseline: 'middle',
                shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
            });
        }
    }
}
