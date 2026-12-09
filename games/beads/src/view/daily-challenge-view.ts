/**
 * `[WXG-T-1190 · TODO-MT-04]` 每日挑战弹窗**纯视图**（spec §3.5，Q2=A）：只读
 * {@link MetaViewData.daily} 投影，零导航判断、零游戏状态（L5）。色值全走 palette /
 * wood-controls，⛔ 裸 hex/rgba（口径同 `gallery-view.ts` 先例）。
 *
 * `[WXG-T-1220 包 2 · Task 4.1]`（spec `beads-dialog-template-menu §2` 行 10、`§3.2-7`）：
 * 整版切 `drawDialogTemplate`（`tall` / 2 钮 / 右上叉 / `contentFrame: false` /
 * `clipContent: true`）——木牌、标题（暖杏金缺省字色）、✕、底双钮（`216×76` 距 24）与动效
 * 全部由模版单源给出；本件只剩内容带（日期 / 难度 / `224²` 珠面 / 7 日连胜 / 状态 / 提示），
 * 锚相对 `content`（`509×694`）顶缘（单源 {@link DAILY_GEO}）并经 `frameX/frameY/frameLen/
 * frameFont` 同比换算（K-186）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DAILY_GEO, DAILY_STREAK_CYCLE_DAYS, DAILY_STREAK_MILESTONES } from '../config/tuning.js';
import { computeDialogLayout, drawDialogTemplate } from './dialog-template.js';
import type { DialogBox, MutableDialogButtonSpec } from './dialog-template.js';
import type { BeadsPalette } from './palette.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { frameFont, frameLen, type ModalFrameGeometry } from './modal-frame.js';
import { drawBeadFace } from './menu-signage.js';
import { isPressed } from './meta-widgets.js';
import { drawWoodContentFrame, TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
import { UI_FONT } from './ui-theme.js';

/** 弹窗标题（静态文案落位对齐 `GALLERY_TITLE` 先例：视图侧字面量）。 */
export const DAILY_PAGE_TITLE = '每日挑战';

/** 底右钮文案分岔：已通 ⇒「再刷高分」，未通 ⇒「开始挑战」。 */
export function dailyStartLabel(clearedToday: boolean): string {
    return clearedToday ? '再刷高分' : '开始挑战';
}

/** 热路径零分配（同 `signin-content.ts` / `gallery-view.ts` 模具）：内容腿读模块级同帧槽位。 */
let _dailyData: MetaViewData | null = null;
let _dailyPalette: BeadsPalette | null = null;
const _dailyBtns: MutableDialogButtonSpec[] = [
    { label: '今日好友榜', variant: 'cancel', highlighted: false, pressed: false, font: UI_FONT.panelButton },
    { label: '开始挑战', variant: 'confirm', highlighted: false, pressed: false, font: UI_FONT.panelButton },
];

/** 内容腿：日期 + 难度 → 今日作品预览 → 7 日连胜槽 → 状态行 → 提示行。 */
function drawDailyContentLeg(builder: RenderModelBuilder, content: DialogBox, geo: ModalFrameGeometry): void {
    const data = _dailyData as MetaViewData;
    const pal = _dailyPalette as BeadsPalette;
    const g = DAILY_GEO;
    const daily = data.daily;
    if (daily === undefined || daily === null) return;
    const cx = content.x + content.w / 2;
    const top = content.y + content.h;
    // 日期行 + 难度行（槽位对齐 gallery 两行读数；文案由壳层投影，视图零推导）。
    builder.text(cx, top - frameLen(geo, g.band.dateCyDown), daily.dateLabel, {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
    builder.text(cx, top - frameLen(geo, g.band.difficultyCyDown), `难度：${daily.difficultyLabel}`, {
        fill: pal.text, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
    });
    // 今日作品预览（珠面居中；画法同展厅缩略腿，⛔ 视图自查关表）。
    const size = frameLen(geo, g.band.artSize);
    if (daily.level !== undefined) {
        drawBeadFace(builder, daily.level, cx - size / 2, top - frameLen(geo, g.band.artTopDown) - size,
            size, size, pal, undefined, data.beadStyle, data.beadSize, 'center', false, undefined, true);
    }
    // 7 日连胜槽（第 3 / 7 格带加赠标；`day ≤ cycleDay` ⇒ 已达高亮，同展厅黄框口径）。
    const cell = g.streakCell;
    const cellW = frameLen(geo, cell.w);
    const cellH = frameLen(geo, cell.h);
    const pitchX = cellW + frameLen(geo, cell.gapX);
    const rowTop = top - frameLen(geo, g.band.streakTopDown);
    const rowW = pitchX * DAILY_STREAK_CYCLE_DAYS - frameLen(geo, cell.gapX);
    const rowX = cx - rowW / 2;
    for (let i = 0; i < DAILY_STREAK_CYCLE_DAYS; i += 1) {
        const day = i + 1;
        const reached = day <= daily.cycleDay;
        const x = rowX + i * pitchX;
        const y = rowTop - cellH;
        drawWoodContentFrame(builder, x, y, cellW, cellH, reached);
        let bonus = 0;
        for (let k = 0; k < DAILY_STREAK_MILESTONES.length; k += 1) {
            const ms = DAILY_STREAK_MILESTONES[k]!;
            if (ms.day === day) bonus += ms.bonusCoins;
        }
        builder.text(x + cellW / 2, rowTop - frameLen(geo, cell.dayDrop), `${day}`, {
            fill: reached ? WOOD_CONTENT_TEXT : pal.textDim,
            font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
        });
        if (bonus > 0) {
            builder.text(x + cellW / 2, y + frameLen(geo, cell.bonusRise), `+${bonus}`, {
                fill: reached ? pal.plateSubInk : pal.textDim,
                font: frameFont(geo, UI_FONT.badge), align: 'center', baseline: 'middle',
            });
        }
    }
    // 状态行：已通 ⇒「今日已完成 · 连胜N天」；未通 ⇒ 进度提示。
    const statusText = daily.clearedToday
        ? `今日已完成 · 连胜${daily.streak}天`
        : daily.streak > 0 ? `今日未挑战 · 连胜${daily.streak}天` : '今日未挑战 · 首通领豆';
    builder.text(cx, top - frameLen(geo, g.band.statusCyDown), statusText, {
        fill: pal.text, font: frameFont(geo, UI_FONT.labelBold), align: 'center', baseline: 'middle',
    });
    // 提示行：已通 ⇒ 当日最高分冲榜；未通 ⇒ 里程碑加赠（读常量，⛔ 字面数值）。
    let hint = '';
    if (daily.clearedToday) {
        hint = `今日最高 ${daily.bestScore} 分 · 再刷可冲榜`;
    } else {
        hint = '连胜加赠：';
        for (let k = 0; k < DAILY_STREAK_MILESTONES.length; k += 1) {
            const ms = DAILY_STREAK_MILESTONES[k]!;
            hint += (k === 0 ? '' : ' · ') + `第${ms.day}天 +${ms.bonusCoins}豆`;
        }
    }
    builder.text(cx, top - frameLen(geo, g.band.hintCyDown), hint, {
        fill: pal.textDim, font: frameFont(geo, UI_FONT.cell), align: 'center', baseline: 'middle',
    });
}

export function drawDailyChallengePage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    _layout: MetaLayout,
): void {
    const daily = data.daily;
    _dailyData = data;
    _dailyPalette = palette;
    // 底双钮文案 / 按下态与 `dailyLayout` 热区同 id 同源（§20-4）；无投影 ⇒ 右钮回退「开始挑战」。
    _dailyBtns[1]!.label = dailyStartLabel(daily?.clearedToday === true);
    _dailyBtns[0]!.pressed = isPressed(data, 'daily-open-rank');
    _dailyBtns[1]!.pressed = isPressed(data, 'daily-start');
    drawDialogTemplate(builder, palette, computeDialogLayout('tall', 2, true), {
        titleKey: 'dailyChallenge',
        title: DAILY_PAGE_TITLE,
        closePressed: isPressed(data, 'close-daily'),
        buttons: _dailyBtns,
        // 连胜槽 / 珠面各自成框 ⇒ 不叠整块内容框（spec §2 行 10 `contentFrame: false`）。
        contentFrame: false,
        clipContent: true,
        modalState: data.modalState,
        progress: data.modalProgress,
        reduceMotion: data.reduceMotion,
    }, drawDailyContentLeg);
}
