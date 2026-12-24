/**
 * SigninContent — 七日签到弹窗内容块（ADR-0032 §4「SigninModal 签到」，UI-32；2026-11-30 Figma 定稿重绘）。
 *
 * 收口 `[WXG-T-1220 §3.2-5]`：**整版走 `drawDialogTemplate`**（`medium` / 2 钮 / 右上叉 /
 * `contentFrame: false` / `clipContent: true`）——木牌底板、标题、右上 ✕、底部「领取｜返回」
 * 钮行与动效全部由模版单源给出（旧 `drawDialogTitle` + 自画九宫格牌 + 稿面 213×60 钮退场）；
 * 本件只剩**内容带**：副标题 + 4/3 两行 7 格 + 提示行。
 * 内容带几何单源 = `config/tuning/signin-panel.ts`（`content` 顶缘相对锚，y 向下），
 * 格 = 装扮馆内容背景框（{@link drawWoodContentFrame}）。
 *
 * ⛔ 不持有状态（L5）：数据由宿主每帧投影；格 / 钮热区由调用方传入的 `MetaLayout` 给出
 * （绘制与命中同引用 §20-4）；内容腿经模块级槽位同帧消费（热路径零分配）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { SIGNIN_REWARDS } from '../config/tuning/menu-meta.js';
import { SHOP_CAT_SCENE_BOXES, UI_CONTAINER } from '../config/tuning/menu-shop-cat.js';
import { ANNOUNCEMENTS_PANEL } from '../config/tuning/menu-textures.js';
import { SIGNIN_GEO } from '../config/tuning/signin-panel.js';

import { COPY_TOKENS } from '../config/copy-tokens.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import type { AnnouncementEntry } from '../config/announcements.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import type { MetaAction, MetaButton, MetaLayout, MetaViewData } from './meta-types.js';
import { label } from './meta-widgets.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import type { BeadsPalette } from './palette.js';
import { formatTime, UI_FONT } from './ui-theme.js';
import {
    BTN_YELLOW_HIGHLIGHT_FILL,
    BTN_YELLOW_HIGHLIGHT_STROKE,
    TEXT_SHADOW_DARK,
    WOOD_CLAIMED_SHADE,
    WOOD_CONTENT_TEXT,
    drawShopCat,
    drawWoodActionButton as drawPrepButton,
    drawWoodContentFrame,
    drawWoodDualTabs,
} from './wood-controls.js';

/** `[WXG-T-1265]` 公告正文暗字色（与每日提示行同源，⛔ 零裸 hex）。 */
const ANN_BODY_INK = WOOD_CONTROL_INK.warmCreamSub;

/** 标题：`tokens.md §7` 无对应键 ⇒ 维持既有字面（⛔ 不为此新造令牌）。 */
export const SIGNIN_TITLE = '七日签到';
/** 底部提示行（稿 `512:36`）。 */
export const SIGNIN_HINT = '每日限领一次 · 断签不清零';

/** `geo` 缺省的恒等几何帧（`scale === 1` ⇒ 各 `frame*` 走恒等腿，零漂移零分配）。 */
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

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
 * 7 格：4 + 3 水平居中，首行顶缘 = 模版 `content` 顶下 `rowTopDown`（缺省 `SIGNIN_GEO.band.rowTopDown`）。
 * `[WXG-T-460]` 守卫保留：格顶须落在标题中线（模版 `titleCenter`）之下，二者不压叠；
 * 格块 + 副标题 + 提示合计 `252 ≤ content.h 256` ⇒ `clipContent` 下零裁切。
 */
export function signinCellLayout(content: SigninBox, rowTopDown: number = SIGNIN_GEO.band.rowTopDown): SigninBox[] {
    const g = SIGNIN_GEO.cell;
    const cells: SigninBox[] = [];
    for (let i = 0; i < SIGNIN_REWARDS.length; i++) {
        const row = i < 4 ? 0 : 1;
        const col = row === 0 ? i : i - 4;
        const perRow = row === 0 ? 4 : 3;
        const rowW = perRow * g.w + (perRow - 1) * g.gapX;
        cells.push({
            x: content.x + (content.w - rowW) / 2 + col * (g.w + g.gapX),
            y: content.y + content.h - rowTopDown - row * (g.h + g.gapY) - g.h,
            w: g.w,
            h: g.h,
        });
    }
    return cells;
}

/**
 * `[WXG-T-1334 · P3-B2]` 工坊日历页签内容带（tall 模版 `content` 顶缘相对锚，y 向下）：
 * 页签副标题 / 7 格首行顶缘 / 提示行（与旧 `medium` 同构，整体下移让出页签带）。
 */
export const SIGNIN_CALENDAR_GEO = Object.freeze({
    subtitleCyDown: 92,
    rowTopDown: 114,
    hintCyDown: 338,
});

/** 每日备料单任务卡几何（设计 px）：3 卡自上而下，右领奖钮 112×88、左换任务钮 88×88。 */
const PREP_CARD_COUNT = 3;
const PREP_CARD_TOP_DOWN = 80;
const PREP_CARD_H = 124;
const PREP_CARD_GAP = 14;
const PREP_CLAIM_W = 112;
const PREP_SWAP_W = 88;
const PREP_BTN_H = 88;
const PREP_RIGHT_INSET = 12;
const PREP_SWAP_LEFT_INSET = 8;
const PREP_CHEST_TOP_DOWN = 500;
const PREP_CHEST_H = 160;
const PREP_CHEST_BTN_W = 168;

/** 备料单任务卡三热区（卡体 / 右领奖钮 / 左换任务钮）。 */
export interface DailyPrepCardBoxes {
    readonly card: SigninBox;
    readonly claimHit: SigninBox;
    readonly swapHit: SigninBox;
}

/** 备料单周宝箱卡两热区（卡体 / 右领奖钮）。 */
export interface DailyPrepChestBoxes {
    readonly chestCard: SigninBox;
    readonly chestHit: SigninBox;
}

/**
 * `[WXG-T-1334 §3.5]` 每日备料单 3 张任务卡几何单源（`content` 顶缘以下 `topDown = 80, h = 124, gap = 14`）。
 * 热区与绘制同读本函数（`meta-layout.ts` 注册热区；绘制腿按同式标量推导，零每帧分配）。
 */
export function dailyPrepCardBoxes(content: SigninBox): DailyPrepCardBoxes[] {
    const boxes: DailyPrepCardBoxes[] = [];
    const top = content.y + content.h;
    for (let i = 0; i < PREP_CARD_COUNT; i += 1) {
        const cardTop = top - PREP_CARD_TOP_DOWN - i * (PREP_CARD_H + PREP_CARD_GAP);
        const card: SigninBox = { x: content.x, y: cardTop - PREP_CARD_H, w: content.w, h: PREP_CARD_H };
        const btnY = card.y + (PREP_CARD_H - PREP_BTN_H) / 2;
        boxes.push({
            card,
            claimHit: { x: card.x + card.w - PREP_RIGHT_INSET - PREP_CLAIM_W, y: btnY, w: PREP_CLAIM_W, h: PREP_BTN_H },
            swapHit: { x: card.x + PREP_SWAP_LEFT_INSET, y: btnY, w: PREP_SWAP_W, h: PREP_BTN_H },
        });
    }
    return boxes;
}

/** `[WXG-T-1334 §3.5]` 每日备料单周宝箱卡几何单源（`topDown = 500, h = 160`，右钮 `168×88`）。 */
export function dailyPrepChestBox(content: SigninBox): DailyPrepChestBoxes {
    const chestCard: SigninBox = {
        x: content.x,
        y: content.y + content.h - PREP_CHEST_TOP_DOWN - PREP_CHEST_H,
        w: content.w,
        h: PREP_CHEST_H,
    };
    return {
        chestCard,
        chestHit: {
            x: chestCard.x + chestCard.w - PREP_RIGHT_INSET - PREP_CHEST_BTN_W,
            y: chestCard.y + (PREP_CHEST_H - PREP_BTN_H) / 2,
            w: PREP_CHEST_BTN_W,
            h: PREP_BTN_H,
        },
    };
}

/**
 * 热路径零分配（`[WXG-T-1220 §3.2-5]`）：内容腿为模块级函数 ⇒ 入参经模块级槽位同帧同步
 * 消费（⛔ 不持状态，L5：只读一帧后即被覆写）；底钮行写**预分配**槽（领取 = confirm / 返回 = cancel）。
 */
let _signinData: MetaViewData | null = null;
let _signinLayout: MetaLayout | null = null;
let _signinCells: readonly SigninBox[] = [];
/** 场景 2 咪豆绘制盒写槽（热路径零分配）。 */
const _signinCatBox = { x: 0, y: 0, w: 0, h: 0 };
const _signinBtns: MutableDialogButtonSpec[] = [
    { label: '领取', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.button },
];

/** 双页签顶部「工坊日历｜每日备料单」（复用布局缓存的页签盒，按下态按对象身份区分）。 */
function drawSigninTabs(builder: RenderModelBuilder, active: 'left' | 'right', geo: ModalFrameGeometry): void {
    const data = _signinData as MetaViewData;
    const layout = _signinLayout as MetaLayout;
    let left: MetaButton | undefined;
    let right: MetaButton | undefined;
    let pressedSide: 'left' | 'right' | null = null;
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const b = layout.buttons[i]!;
        if (b.id === 'signin-tab-calendar') {
            left = b;
            if (data.pressed === b) pressedSide = 'left';
        } else if (b.id === 'signin-tab-prep') {
            right = b;
            if (data.pressed === b) pressedSide = 'right';
        }
    }
    if (left !== undefined && right !== undefined) {
        drawWoodDualTabs(builder, left.box, right.box, '工坊日历', '每日备料单', active, pressedSide, data.reduceMotion, geo);
    }
}

/** 场景 2 咪豆：双页签 tall 内容框右下角（设计坐标从单源 `content` 推导，再经 `geo` 同比缩放）。 */
function drawSigninCat(builder: RenderModelBuilder, dc: SigninBox, geo: ModalFrameGeometry): void {
    const data = _signinData as MetaViewData;
    const spec = SHOP_CAT_SCENE_BOXES.signin;
    _signinCatBox.x = dc.x + dc.w - spec.insetRight - spec.w;
    _signinCatBox.y = dc.y + spec.insetBottom;
    _signinCatBox.w = spec.w;
    _signinCatBox.h = spec.h;
    drawShopCat(builder, _signinCatBox, data.shopCat, data.shopCatTimeSec ?? 0, data.reduceMotion, geo);
}

/** 热区表查：`id` + 可选 `slot`（零分配手写循环）。 */
function findPrepButton(layout: MetaLayout, id: MetaAction, slot = -1): MetaButton | undefined {
    for (let i = 0; i < layout.buttons.length; i += 1) {
        const b = layout.buttons[i]!;
        if (b.id === id && (slot < 0 || b.slot === slot)) return b;
    }
    return undefined;
}

/** 内容腿（模版 `content` 盒内）：副标题 → 7 格 → 提示行；锚取已换算盒，长度/字号过 `frame*`。 */
function drawSigninContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _signinData as MetaViewData;
    const cx = content.x + content.w / 2;
    const top = content.y + content.h;

    builder.text(cx, top - frameLen(geo, SIGNIN_GEO.band.subtitleCyDown), signinSubtitle(data.signinDay, data.canClaim), {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    drawSigninContent(builder, _signinCells, data.signinDay, data.canClaim, geo);

    builder.text(cx, top - frameLen(geo, SIGNIN_GEO.band.hintCyDown), SIGNIN_HINT, {
        fill: WOOD_CONTROL_INK.warmCreamSub,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/** 每日备料单卡内排版锚（相对卡顶缘 y 向下，设计 px）。 */
const PREP_TITLE_CY = 28;
const PREP_BAR_CY = 66;
const PREP_BAR_H = 16;
const PREP_BOTTOM_CY = 100;
const PREP_CARD_PAD = 20;
const PREP_SWAP_PAD = 104;
const PREP_RIGHT_GAP = 12;
const PREP_CHEST_TITLE_CY = 34;
const PREP_CHEST_DOT_CY = 82;
const PREP_CHEST_DOT_R = 10;
const PREP_CHEST_STEP_CY = 124;
const PREP_CHEST_PAD_X = 20;
const PREP_CHEST_BTN_GAP = 16;

/**
 * 工坊日历内容腿（双页签 tall / 1 钮）：页签 → 副标题 → 7 格 → 提示行 → 场景 2 咪豆。
 * 设计坐标统一取自 `computeDialogLayout('tall', 1, true).content`，落笔前全经 `frame*`（K-186）。
 */
function drawSigninCalendarLeg(builder: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _signinData as MetaViewData;
    const dc = computeDialogLayout('tall', 1, true).content;
    drawSigninTabs(builder, 'left', geo);
    const cx = frameX(geo, dc.x + dc.w / 2);
    const top = dc.y + dc.h;
    builder.text(cx, frameY(geo, top - SIGNIN_CALENDAR_GEO.subtitleCyDown), signinSubtitle(data.signinDay, data.canClaim), {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    drawSigninContent(builder, _signinCells, data.signinDay, data.canClaim, geo);
    builder.text(cx, frameY(geo, top - SIGNIN_CALENDAR_GEO.hintCyDown), SIGNIN_HINT, {
        fill: WOOD_CONTROL_INK.warmCreamSub,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    drawSigninCat(builder, dc, geo);
}

/**
 * 每日备料单内容腿（双页签 tall / 0 钮）：页签 → 3 张任务卡（标题 / 进度条 / 奖励与进度 / 条件换任务钮 / 领奖钮）→ 周宝箱卡 → 场景 2 咪豆。
 * 全部设计坐标由单源 `content` 与布局缓存的钮盒推导，⛔ 每帧不生成盒数组；色值只引 `WOOD_CONTROL_INK`（零裸 hex）。
 */
function drawDailyPrepContentLeg(builder: RenderModelBuilder, _content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _signinData as MetaViewData;
    const layout = _signinLayout as MetaLayout;
    const dc = computeDialogLayout('tall', 0, true).content;
    drawSigninTabs(builder, 'right', geo);
    const prep = data.dailyPrep;
    if (prep === undefined) {
        drawSigninCat(builder, dc, geo);
        return;
    }
    const top = dc.y + dc.h;
    const contentX = frameX(geo, dc.x);
    const contentW = frameLen(geo, dc.w);
    for (let i = 0; i < PREP_CARD_COUNT; i += 1) {
        const cardTop = top - PREP_CARD_TOP_DOWN - i * (PREP_CARD_H + PREP_CARD_GAP);
        const cardY = cardTop - PREP_CARD_H;
        const task = prep.tasks[i];
        const claimBtn = findPrepButton(layout, 'daily-prep-claim', i);
        const swapBtn = findPrepButton(layout, 'daily-prep-swap', i);
        drawWoodContentFrame(builder, contentX, frameY(geo, cardY), contentW, frameLen(geo, PREP_CARD_H), false);
        if (task === undefined) continue;
        const showSwap = swapBtn !== undefined && prep.canSwapTaskAd === true && !task.claimed && !task.completed;
        const leftPad = showSwap ? PREP_SWAP_PAD : PREP_CARD_PAD;
        const rightX = claimBtn !== undefined ? claimBtn.box.x - PREP_RIGHT_GAP : dc.x + dc.w - PREP_CARD_PAD;
        const textX = frameX(geo, dc.x + leftPad);
        builder.text(textX, frameY(geo, cardTop - PREP_TITLE_CY), task.title, {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.labelBold),
            align: 'left',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
        });
        const barX = frameX(geo, dc.x + leftPad);
        const barW = frameLen(geo, Math.max(0, rightX - (dc.x + leftPad)));
        const barH = frameLen(geo, PREP_BAR_H);
        const barY = frameY(geo, cardTop - PREP_BAR_CY - PREP_BAR_H / 2);
        builder.rect(barX, barY, barW, barH, {
            fill: WOOD_CONTROL_INK.walnutInset,
            stroke: WOOD_CONTROL_INK.walnutInsetBorder,
            lineWidth: frameLen(geo, 1.5),
            radius: frameLen(geo, UI_CONTAINER.radiusChip),
        });
        const ratio = task.target > 0 ? Math.max(0, Math.min(1, task.progress / task.target)) : 0;
        if (ratio > 0 && barW > 0) {
            builder.rect(barX, barY, barW * ratio, barH, {
                fill: WOOD_CONTROL_INK.goldAccent,
                radius: frameLen(geo, UI_CONTAINER.radiusChip),
            });
        }
        builder.text(textX, frameY(geo, cardTop - PREP_BOTTOM_CY), `+${task.rewardCoins}豆`, {
            fill: WOOD_CONTROL_INK.goldAccent,
            font: frameFont(geo, UI_FONT.cell),
            align: 'left',
            baseline: 'middle',
        });
        builder.text(frameX(geo, rightX), frameY(geo, cardTop - PREP_BOTTOM_CY), `${task.progress}/${task.target}`, {
            fill: WOOD_CONTROL_INK.warmCreamSub,
            font: frameFont(geo, UI_FONT.cell),
            align: 'right',
            baseline: 'middle',
        });
        if (showSwap && swapBtn !== undefined) {
            drawPrepButton(
                builder,
                frameX(geo, swapBtn.box.x),
                frameY(geo, swapBtn.box.y),
                frameLen(geo, swapBtn.box.w),
                frameLen(geo, swapBtn.box.h),
                '换',
                frameFont(geo, UI_FONT.label),
                'cancel',
                false,
                data.pressed === swapBtn,
                data.reduceMotion,
                false,
            );
        }
        if (claimBtn !== undefined) {
            const btnLabel = task.claimed ? '已领' : task.completed ? '领取' : '进行中';
            drawPrepButton(
                builder,
                frameX(geo, claimBtn.box.x),
                frameY(geo, claimBtn.box.y),
                frameLen(geo, claimBtn.box.w),
                frameLen(geo, claimBtn.box.h),
                btnLabel,
                frameFont(geo, UI_FONT.label),
                'confirm',
                task.completed && !task.claimed,
                data.pressed === claimBtn,
                data.reduceMotion,
                !task.completed || task.claimed,
            );
        }
    }
    const chestTop = top - PREP_CHEST_TOP_DOWN;
    const chestY = chestTop - PREP_CHEST_H;
    drawWoodContentFrame(builder, contentX, frameY(geo, chestY), contentW, frameLen(geo, PREP_CHEST_H), false);
    const chestBtn = findPrepButton(layout, 'daily-prep-chest');
    builder.text(frameX(geo, dc.x + PREP_CHEST_PAD_X), frameY(geo, chestTop - PREP_CHEST_TITLE_CY), '周宝箱', {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.labelBold),
        align: 'left',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
    const chestRightX = chestBtn !== undefined ? chestBtn.box.x - PREP_CHEST_BTN_GAP : dc.x + dc.w - PREP_CHEST_PAD_X;
    const dotLeft = dc.x + PREP_CHEST_PAD_X;
    const target = prep.weeklyChestTarget > 0 ? prep.weeklyChestTarget : 7;
    const step = prep.weeklyChestStep;
    const dotCy = chestTop - PREP_CHEST_DOT_CY;
    const span = chestRightX - dotLeft;
    for (let i = 0; i < target; i += 1) {
        const dotCx = target > 1
            ? dotLeft + PREP_CHEST_DOT_R + (span - PREP_CHEST_DOT_R * 2) * (i / (target - 1))
            : dotLeft + span / 2;
        const lit = i < step;
        builder.circle(
            frameX(geo, dotCx),
            frameY(geo, dotCy),
            frameLen(geo, PREP_CHEST_DOT_R),
            lit
                ? { fill: WOOD_CONTROL_INK.goldAccent }
                : { fill: WOOD_CONTROL_INK.walnutInset, stroke: WOOD_CONTROL_INK.walnutInsetBorder, lineWidth: frameLen(geo, 2) },
        );
    }
    builder.text(frameX(geo, (dotLeft + chestRightX) / 2), frameY(geo, chestTop - PREP_CHEST_STEP_CY), `${step}/${target}`, {
        fill: WOOD_CONTROL_INK.warmCreamSub,
        font: frameFont(geo, UI_FONT.cell),
        align: 'center',
        baseline: 'middle',
    });
    if (chestBtn !== undefined) {
        const remaining = Math.max(0, target - step);
        const chestLabel = prep.weeklyChestClaimable ? '领取100豆' : `差${remaining}天`;
        drawPrepButton(
            builder,
            frameX(geo, chestBtn.box.x),
            frameY(geo, chestBtn.box.y),
            frameLen(geo, chestBtn.box.w),
            frameLen(geo, chestBtn.box.h),
            chestLabel,
            frameFont(geo, UI_FONT.label),
            'confirm',
            prep.weeklyChestClaimable,
            data.pressed === chestBtn,
            data.reduceMotion,
            !prep.weeklyChestClaimable,
        );
    }
    drawSigninCat(builder, dc, geo);
}

/**
 * 整页绘制：`medium` 模版（牌 / 标题 / ✕ / 两钮由外壳单源）+ 内容带。
 * 指令顺序即层序（后画在上）；⛔ 不做导航判断，按钮 id 由 layout 给出。
 * `[WXG-T-1334 §3.5]` 向后兼容门：未传 `signinTab` 且未传 `dailyPrep` ⇒ 逐字走既有 `medium` 单页；
 * 双页签态（`'calendar'` / `'daily-prep'`）均用 `tall` 模版保持页签零跳动。
 */
export function drawSigninPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const dual = data.signinTab !== undefined || data.dailyPrep !== undefined;
    if (!dual) {
        // 钮文案仍读 `label()` 单源（`claim` 随 `canClaim` 切「领取 / 已领取」），按下态与热区同 id。
        _signinBtns[0]!.label = label('claim', data);
        _signinBtns[0]!.pressed = data.pressed?.id === 'claim';
        _signinData = data;
        _signinCells = layout.signinCells;
        drawDialogTemplate(builder, palette, computeDialogLayout('medium', 1, true), {
            titleKey: 'signin',
            title: SIGNIN_TITLE,
            closePressed: data.pressed?.id === 'close-signin',
            buttons: _signinBtns,
            // 格自身即木框（`drawWoodContentFrame`）⇒ 不再叠整块内容框（spec §3.2-5）。
            contentFrame: false,
            clipContent: true,
            modalState: data.modalState,
            progress: data.modalProgress,
            reduceMotion: data.reduceMotion,
        }, drawSigninContentLeg);
        return;
    }
    _signinData = data;
    _signinLayout = layout;
    if (data.signinTab === 'daily-prep') {
        _signinCells = [];
        drawDialogTemplate(builder, palette, computeDialogLayout('tall', 0, true), {
            titleKey: 'signin',
            title: SIGNIN_TITLE,
            closePressed: data.pressed?.id === 'close-signin',
            contentFrame: false,
            clipContent: true,
            modalState: data.modalState,
            progress: data.modalProgress,
            reduceMotion: data.reduceMotion,
        }, drawDailyPrepContentLeg);
        return;
    }
    _signinBtns[0]!.label = label('claim', data);
    _signinBtns[0]!.pressed = data.pressed?.id === 'claim';
    _signinCells = layout.signinCells;
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 1, true), {
        titleKey: 'signin',
        title: SIGNIN_TITLE,
        closePressed: data.pressed?.id === 'close-signin',
        buttons: _signinBtns,
        contentFrame: false,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawSigninCalendarLeg);
}

/**
 * 格绘制：已领 = 木框 + 深色罩 + ✓；今日 = 黄色高亮（α0.24 叠层 + 亮线描边）；未领 = 奖励。
 * 每格：「第N天」（顶）+ ◆金币（中）+ ❤心（有则画，下）；已领只画 ✓。
 * `[WXG-T-1220 §3.2-5]` `cells` 为**静止态设计坐标**；传入动效帧 `geo` ⇒ 落笔前全点经
 * `frame*` 同比换算（K-186）；缺省恒等帧 ⇒ 命令流与旧实现逐字一致。
 */
export function drawSigninContent(
    builder: RenderModelBuilder,
    cells: readonly SigninBox[],
    signinDay: number,
    canClaim: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const t = SIGNIN_GEO.cellText;
    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i]!;
        const reward = SIGNIN_REWARDS[i]!;
        const claimed = i < signinDay || (i === signinDay && !canClaim);
        const today = i === signinDay;
        const cx = cell.x + cell.w / 2;
        const top = cell.y + cell.h;
        const x = frameX(geo, cell.x);
        const y = frameY(geo, cell.y);
        const w = frameLen(geo, cell.w);
        const h = frameLen(geo, cell.h);

        drawWoodContentFrame(builder, x, y, w, h, today);
        // `[T-Fix-04]` 描边粗细 / 圆角同样过 `frameLen`（K-186：缩放帧不得漏裸常量）。
        if (today) {
            builder.rect(x, y, w, h, {
                fill: BTN_YELLOW_HIGHLIGHT_FILL,
                alpha: 0.24,
                stroke: BTN_YELLOW_HIGHLIGHT_STROKE,
                lineWidth: frameLen(geo, 2.5),
                radius: frameLen(geo, UI_CONTAINER.radiusCard),
            });
        }
        if (claimed) {
            builder.rect(x, y, w, h, {
                fill: WOOD_CLAIMED_SHADE,
                alpha: 0.45,
                radius: frameLen(geo, UI_CONTAINER.radiusCard),
            });
        }

        builder.text(frameX(geo, cx), frameY(geo, top - t.dayCyDown), `第${i + 1}天`, {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        if (claimed) {
            builder.text(frameX(geo, cx), frameY(geo, top - t.coinCyDown), '✓', {
                fill: WOOD_CONTENT_TEXT,
                font: frameFont(geo, UI_FONT.panelTitle),
                align: 'center',
                baseline: 'middle',
                shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
            });
            continue;
        }
        builder.text(frameX(geo, cx), frameY(geo, top - t.coinCyDown), `◆${reward.coins}`, {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.label),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        if (reward.hearts > 0) {
            builder.text(frameX(geo, cx), frameY(geo, top - t.heartCyDown), `❤${reward.hearts}`, {
                fill: WOOD_CONTENT_TEXT,
                font: frameFont(geo, UI_FONT.cell),
                align: 'center',
                baseline: 'middle',
                shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
            });
        }
    }
}

// ───────────────────────────── `[WXG-T-1265]` 公告弹窗 / 通用提示弹窗（统一模版腿）

/** 公告弹窗标题（= 主菜单入口令牌，单源 `copy-tokens.btn_announcements_label`）。 */
export const ANNOUNCEMENTS_TITLE = COPY_TOKENS.btn_announcements_label;
/** 单钮「知道了」文案（沿用体力不足弹窗既有字面，⛔ 不为此新造令牌）。 */
const KNOWN_LABEL = '知道了';
/** 公告空表回落提示（spec §3.4）。 */
const ANNOUNCEMENTS_EMPTY = '暂无公告';
/** 通用提示弹窗标题缺省回落（spec §3.4 `data.noticeAlertTitle ?? '提示'`）。 */
const NOTICE_ALERT_FALLBACK_TITLE = '提示';

/**
 * 热路径零分配（同签到腿）：内容腿为模块级函数 ⇒ 公告数组经模块级槽位同帧消费；
 * 底钮行写**预分配**槽（单钮「知道了」= cancel 弱化档，与体力不足同族）。
 */
let _annList: readonly AnnouncementEntry[] = [];
const _annBtns: MutableDialogButtonSpec[] = [
    { label: KNOWN_LABEL, variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button },
];
let _noticeData: MetaViewData | null = null;
const _noticeBtns: MutableDialogButtonSpec[] = [
    { label: KNOWN_LABEL, variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button },
];

/**
 * 公告内容腿（tall 模版 `content` 盒内）：≤`maxRows` 条卡片自上而下排布，每条 = 木框 + 标题行（含日期）+ 正文；
 * 空表 ⇒ 单行居中「暂无公告」。
 * `[T-Fix-01]`（K-186）：`content` 盒已由模版 `frame*` 完成整版缩放（`_contentGeoBuf`），
 * 本腿 ⛔ 严禁再对其字段套 `frameX / frameLen`（二次缩放 = `scale²`）；只未缩放设计常量
 * （`rowGap / maxRowH / UI_FONT.*`）过 `frameLen / frameFont`。
 * 行高 = `min((content.h - gap*(n-1)) / n, maxRowH)`（少条不撑满整窗；⛔ 每帧分配，只算标量）。
 */
function drawAnnouncementsContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const cx = content.x + content.w / 2;
    const top = content.y + content.h;
    const list = _annList;
    const n = Math.min(list.length, ANNOUNCEMENTS_PANEL.maxRows);
    if (n === 0) {
        builder.text(cx, content.y + content.h / 2, ANNOUNCEMENTS_EMPTY, {
            fill: ANN_BODY_INK,
            font: frameFont(geo, UI_FONT.label),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        return;
    }
    const gap = frameLen(geo, ANNOUNCEMENTS_PANEL.rowGap);
    const maxRowH = frameLen(geo, ANNOUNCEMENTS_PANEL.maxRowH);
    const rowH = Math.min((content.h - gap * (n - 1)) / n, maxRowH);
    const inner = rowH - gap; // 标题行 + 正文两行留白
    const titleDown = gap + inner * 0.34;
    const bodyDown = gap + inner * 0.78;
    for (let i = 0; i < n; i++) {
        const e = list[i]!;
        const rowTop = top - i * (rowH + gap);
        const rowBottom = rowTop - rowH;
        drawWoodContentFrame(builder, content.x, rowBottom, content.w, rowH, false);
        // `[T-Fix-01]` 日期与标题同行呈现（`YYYY-MM-DD` 上屏纯文本，⛔ 另起行压正文带）。
        builder.text(cx, rowTop - titleDown, `${e.title} · ${e.date}`, {
            fill: WOOD_CONTENT_TEXT,
            font: frameFont(geo, UI_FONT.labelBold),
            align: 'center',
            baseline: 'middle',
            shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
        });
        builder.text(cx, rowTop - bodyDown, e.body, {
            fill: ANN_BODY_INK,
            font: frameFont(geo, UI_FONT.cell),
            align: 'center',
            baseline: 'middle',
        });
    }
}

/**
 * 公告弹窗整页（`announcements`）：`tall` 模版（牌 / 标题 / ✕ / 底单钮由外壳单源）+ 内容带。
 * 「知道了」钮与 ✕ 同动作 `close-announcements` ⇒ 按下态按 `layout.buttons` 对象身份区分（⛔ 幽灵热区）。
 */
export function drawAnnouncementsPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    _annList = data.announcements ?? [];
    const okBtn = layout.buttons[0];
    const closeBtn = layout.buttons[1];
    _annBtns[0]!.pressed = okBtn !== undefined && data.pressed === okBtn;
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 1, true), {
        titleKey: 'announcements',
        title: ANNOUNCEMENTS_TITLE,
        closePressed: closeBtn !== undefined && data.pressed === closeBtn,
        buttons: _annBtns,
        contentFrame: false,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawAnnouncementsContentLeg);
}

/** 通用提示内容腿（short 模版 `content` 盒内）：正文居中（壳层一次性写入 `noticeAlertMessage`）。 */
function drawNoticeContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const d = _noticeData as MetaViewData;
    const msg = d.noticeAlertMessage !== undefined && d.noticeAlertMessage !== '' ? d.noticeAlertMessage : '';
    builder.text(content.x + content.w / 2, content.y + content.h / 2, msg, {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/**
 * 通用提示弹窗整页（`notice-alert`）：`short` 模版 + 居中正文字段。
 * 标题 `data.noticeAlertTitle ?? '提示'`；「知道了」/ ✕ 同动作 `close-notice-alert`（对象身份区分按下态）。
 */
export function drawNoticeAlertPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    _noticeData = data;
    const okBtn = layout.buttons[0];
    const closeBtn = layout.buttons[1];
    _noticeBtns[0]!.pressed = okBtn !== undefined && data.pressed === okBtn;
    drawDialogTemplate(builder, palette, computeDialogLayout('short', 1, true), {
        titleKey: 'noticeAlert',
        title: data.noticeAlertTitle !== undefined && data.noticeAlertTitle !== '' ? data.noticeAlertTitle : NOTICE_ALERT_FALLBACK_TITLE,
        closePressed: closeBtn !== undefined && data.pressed === closeBtn,
        buttons: _noticeBtns,
        contentFrame: false,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawNoticeContentLeg);
}

// ───────────────────────────── `[2026-12-15]` 残局续玩确认弹窗（B 类双钮）

let _resumeData: MetaViewData | null = null;
const _resumeBtns: MutableDialogButtonSpec[] = [
    { label: '放弃', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button },
    { label: '继续上一局', variant: 'confirm', highlighted: true, pressed: false, font: UI_FONT.button },
];

function drawResumeContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const d = _resumeData as MetaViewData;
    const cx = content.x + content.w / 2;
    const cy = content.y + content.h / 2;
    const modeLabel = d.resumeIsSprint
        ? '冲刺模式'
        : (d.resumeLevelName !== undefined && d.resumeLevelName !== '' ? d.resumeLevelName : '上一局');
    const timeStr = d.resumeRemainingSec !== undefined ? `（剩余 ${formatTime(d.resumeRemainingSec)}）` : '';
    builder.text(cx, cy + frameLen(geo, 30), '检测到未完成的对局，是否继续？', {
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.label),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(cx, cy - frameLen(geo, 16), `${modeLabel}${timeStr}`, {
        fill: ANN_BODY_INK,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
    builder.text(cx, cy - frameLen(geo, 58), '继续无需重复消耗体力；放弃将清除残局', {
        fill: ANN_BODY_INK,
        font: frameFont(geo, UI_FONT.cell),
        align: 'center',
        baseline: 'middle',
    });
}

/**
 * 残局续玩确认弹窗整页（`resume-confirm`）：`medium` 模版 / B 类双钮（无 ✕、禁遮罩关闭）。
 */
export function drawResumeConfirmPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    _resumeData = data;
    const cancelBtn = layout.buttons[0];
    const okBtn = layout.buttons[1];
    _resumeBtns[0]!.pressed = cancelBtn !== undefined && data.pressed === cancelBtn;
    _resumeBtns[1]!.pressed = okBtn !== undefined && data.pressed === okBtn;
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', 2, false), {
        titleKey: 'resumeConfirm',
        title: '继续游戏',
        buttons: _resumeBtns,
        contentFrame: true,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawResumeContentLeg);
}
