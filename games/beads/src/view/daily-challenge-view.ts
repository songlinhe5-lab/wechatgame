/**
 * `[WXG-T-1190 · TODO-MT-04]` 每日挑战弹窗**纯视图**（spec §3.5，Q2=A）：只读
 * {@link MetaViewData.daily} 投影，零导航判断、零游戏状态（L5）；几何单源 {@link DAILY_GEO}
 * （木牌 / 标题 / ✕ 复用关卡详情）。色值全走 palette / wood-controls，⛔ 裸 hex/rgba
 * （口径同 `gallery-view.ts` 先例）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DAILY_GEO, DAILY_STREAK_CYCLE_DAYS, DAILY_STREAK_MILESTONES, DESIGN_H, LEVEL_DETAIL_TEXTURES } from '../config/tuning.js';
import type { BeadsPalette } from './palette.js';
import type { MetaLayout, MetaViewData } from './meta-types.js';
import { levelDetailPlate } from './meta-layout.js';
import { drawBeadFace } from './menu-signage.js';
import { isPressed } from './meta-widgets.js';
// `[WXG-T-1208]` 包 B：底板 / 标题 / 叉 / 底双钮切 `DialogShell` 唯一入口（内容区行不迁）。
import { drawDialogActionButton, drawDialogClose, drawDialogPlate, drawDialogTitle } from './dialog-shell.js';
import { drawWoodContentFrame, TEXT_SHADOW_DARK, WOOD_CONTENT_TEXT } from './wood-controls.js';
import { UI_FONT } from './ui-theme.js';

/** 弹窗标题（静态文案落位对齐 `GALLERY_TITLE` 先例：视图侧字面量）。 */
export const DAILY_PAGE_TITLE = '每日挑战';

/** 底右钮文案分岔：已通 ⇒「再刷高分」，未通 ⇒「开始挑战」。 */
export function dailyStartLabel(clearedToday: boolean): string {
    return clearedToday ? '再刷高分' : '开始挑战';
}

export function drawDailyChallengePage(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    layout: MetaLayout,
): void {
    const plate = levelDetailPlate();
    const shift = plate.y - (DESIGN_H - DAILY_GEO.plate.yDown - DAILY_GEO.plate.h);
    drawDialogPlate(builder, palette, plate.x, plate.y, plate.w, plate.h, LEVEL_DETAIL_TEXTURES.plaque);
    // 标题（`title` 同关卡详情木牌槽；`[WXG-T-1208 · D2]` 投影由 `TEXT_SHADOW_DARK (2,−2,blur2)`
    // 改外壳统一投影，已登记）。
    const t = DAILY_GEO.title;
    drawDialogTitle(builder, palette, t.cx, plate.y + (DESIGN_H - t.cyDown - (DESIGN_H - DAILY_GEO.plate.yDown - DAILY_GEO.plate.h)),
      'dailyChallenge', DAILY_PAGE_TITLE, palette.plateSubInk);
    // ✕ 角钮恒画（`daily` 缺省 = 无 meta 宿主时也要能关弹窗）。
    const c = DAILY_GEO.close;
    drawDialogClose(builder, palette, c.cx, DESIGN_H - c.cyDown + shift,
        isPressed(data, 'close-daily'));
    const daily = data.daily;
    if (daily === undefined || daily === null) return;
    // 日期行 + 难度行（槽位对齐 gallery 两行读数 `DESIGN_H - 331 / -382`；文案由壳层投影，视图零推导）。
    builder.text(DAILY_GEO.art.cx, DESIGN_H - 331 + shift, daily.dateLabel, {
        fill: WOOD_CONTENT_TEXT, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 1, offsetY: -1, blur: 2 },
    });
    builder.text(DAILY_GEO.art.cx, DESIGN_H - 382 + shift, `难度：${daily.difficultyLabel}`, {
        fill: palette.text, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
    });
    // 今日作品预览（珠面居中；画法同展厅缩略腿，⛔ 视图自查关表）。
    const art = DAILY_GEO.art;
    if (daily.level !== undefined) {
        drawBeadFace(builder, daily.level, art.cx - art.size / 2, DESIGN_H - art.yDown + shift,
            art.size, art.size, palette, undefined, data.beadStyle, data.beadSize, 'center', false, undefined, true);
    }
    // 7 日连胜槽（第 3 / 7 格带加赠标；`day ≤ cycleDay` ⇒ 已达高亮，同展厅黄框口径）。
    const row = DAILY_GEO.streakRow;
    for (let i = 0; i < DAILY_STREAK_CYCLE_DAYS; i += 1) {
        const day = i + 1;
        const reached = day <= daily.cycleDay;
        const x = row.x + i * (row.cellW + row.gapX);
        const y = DESIGN_H - row.yDown - row.cellH + shift;
        drawWoodContentFrame(builder, x, y, row.cellW, row.cellH, reached);
        let bonus = 0;
        for (let k = 0; k < DAILY_STREAK_MILESTONES.length; k += 1) {
            const ms = DAILY_STREAK_MILESTONES[k]!;
            if (ms.day === day) bonus += ms.bonusCoins;
        }
        builder.text(x + row.cellW / 2, y + row.cellH - 16, `${day}`, {
            fill: reached ? WOOD_CONTENT_TEXT : palette.textDim,
            font: UI_FONT.cell, align: 'center', baseline: 'middle',
        });
        if (bonus > 0) {
            builder.text(x + row.cellW / 2, y + 14, `+${bonus}`, {
                fill: reached ? palette.plateSubInk : palette.textDim,
                font: UI_FONT.badge, align: 'center', baseline: 'middle',
            });
        }
    }
    // 状态行：已通 ⇒「今日已完成 · 连胜N天」；未通 ⇒ 进度提示。
    const statusText = daily.clearedToday
        ? `今日已完成 · 连胜${daily.streak}天`
        : daily.streak > 0 ? `今日未挑战 · 连胜${daily.streak}天` : '今日未挑战 · 首通领豆';
    builder.text(DAILY_GEO.art.cx, DESIGN_H - DAILY_GEO.statusYDown + shift, statusText, {
        fill: palette.text, font: UI_FONT.labelBold, align: 'center', baseline: 'middle',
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
    builder.text(DAILY_GEO.art.cx, DESIGN_H - DAILY_GEO.hintYDown + shift, hint, {
        fill: palette.textDim, font: UI_FONT.cell, align: 'center', baseline: 'middle',
    });
    // 底双钮（热区与绘制同读 `dailyLayout` 缓存表 ⇒ §20-4 同源）。
    for (const button of layout.buttons) {
        if (button.id === 'daily-open-rank') {
            drawDialogActionButton(builder, button.box.x, button.box.y, button.box.w, button.box.h,
                '今日好友榜', UI_FONT.panelButton, 'cancel', false, isPressed(data, 'daily-open-rank'), data.reduceMotion);
        } else if (button.id === 'daily-start') {
            drawDialogActionButton(builder, button.box.x, button.box.y, button.box.w, button.box.h,
                dailyStartLabel(daily.clearedToday), UI_FONT.panelButton, 'confirm', false, isPressed(data, 'daily-start'), data.reduceMotion);
        }
    }
}
