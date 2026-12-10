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
import { SIGNIN_GEO, SIGNIN_REWARDS, UI_CONTAINER } from '../config/tuning.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { label } from './meta-widgets.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from './modal-frame.js';
import type { BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import {
    BTN_YELLOW_HIGHLIGHT_FILL,
    BTN_YELLOW_HIGHLIGHT_STROKE,
    TEXT_SHADOW_DARK,
    WOOD_CLAIMED_SHADE,
    WOOD_CONTENT_TEXT,
    drawWoodContentFrame,
} from './wood-controls.js';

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
 * 7 格：4 + 3 水平居中，首行顶缘 = 模版 `content` 顶下 `band.rowTopDown`（几何见 {@link SIGNIN_GEO}）。
 * `[WXG-T-460]` 守卫保留：格顶须落在标题中线（模版 `titleCenter`）之下，二者不压叠；
 * 格块 + 副标题 + 提示合计 `252 ≤ content.h 256` ⇒ `clipContent` 下零裁切。
 */
export function signinCellLayout(content: SigninBox): SigninBox[] {
    const g = SIGNIN_GEO.cell;
    const cells: SigninBox[] = [];
    for (let i = 0; i < SIGNIN_REWARDS.length; i++) {
        const row = i < 4 ? 0 : 1;
        const col = row === 0 ? i : i - 4;
        const perRow = row === 0 ? 4 : 3;
        const rowW = perRow * g.w + (perRow - 1) * g.gapX;
        cells.push({
            x: content.x + (content.w - rowW) / 2 + col * (g.w + g.gapX),
            y: content.y + content.h - SIGNIN_GEO.band.rowTopDown - row * (g.h + g.gapY) - g.h,
            w: g.w,
            h: g.h,
        });
    }
    return cells;
}

/**
 * 热路径零分配（`[WXG-T-1220 §3.2-5]`）：内容腿为模块级函数 ⇒ 入参经模块级槽位同帧同步
 * 消费（⛔ 不持状态，L5：只读一帧后即被覆写）；底钮行写**预分配**槽（领取 = confirm / 返回 = cancel）。
 */
let _signinData: MetaViewData | null = null;
let _signinCells: readonly SigninBox[] = [];
const _signinBtns: MutableDialogButtonSpec[] = [
    { label: '领取', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.button },
    { label: '关闭', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.button },
];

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
        fill: WOOD_CONTENT_TEXT,
        font: frameFont(geo, UI_FONT.plateSub),
        align: 'center',
        baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });
}

/**
 * 整页绘制：`medium` 模版（牌 / 标题 / ✕ / 两钮由外壳单源）+ 内容带。
 * 指令顺序即层序（后画在上）；⛔ 不做导航判断，按钮 id 由 layout 给出。
 */
export function drawSigninPage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    // 钮文案仍读 `label()` 单源（`claim` 随 `canClaim` 切「领取 / 已领取」），按下态与热区同 id。
    _signinBtns[0]!.label = label('claim', data);
    _signinBtns[0]!.pressed = data.pressed?.id === 'claim';
    _signinBtns[1]!.pressed = data.pressed?.id === 'back';
    _signinData = data;
    _signinCells = layout.signinCells;
    drawDialogTemplate(builder, palette, computeDialogLayout('medium', 2, true), {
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
