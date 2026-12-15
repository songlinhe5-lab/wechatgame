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
import { ANNOUNCEMENTS_PANEL, SIGNIN_GEO, SIGNIN_REWARDS, UI_CONTAINER } from '../config/tuning.js';
import { COPY_TOKENS } from '../config/copy-tokens.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import type { AnnouncementEntry } from '../config/announcements.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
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
    drawWoodContentFrame,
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
