/**
 * `[2026-12-30]` 每日挑战圆钮与程序化图标（零新资产 / 零新 hex）。
 *
 * 用户令「优化每日挑战按钮样式」：每日钮原为侧钮族唯一的「长方厚木 + 文字」件，与其余 6 枚
 * `btnCircle` 圆底 + 单色深棕线性图标不统一 ⇒ 改同款圆底，圆内画透明镂空的「日历框 + 双装订环 + 实心五角星」。
 * 与签到 `iconCalendar`（日历 + 对勾）同族区分：居中实心星标 = 「今日挑战」语义。
 * 色值只引 `BeadsPalette`（`plateTitleInk` / `danger` / `panel` / `cardPressed` / `panelBorder` / `shadowInk`）；
 * 星形顶点走模块级复用缓冲（热路径零分配）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { MENU_SIGNIN_DOT_R, MENU_TOPBAR_VISUAL_D } from '../config/tuning/layout.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';
import type { Box, MetaViewData } from './meta-types.js';
import { isPressed, menuBitmapReady, pressDy } from './meta-widgets.js';
import { type BeadsPalette } from './palette.js';

const STAR_POINTS = 5;
const _starPts = new Float32Array(STAR_POINTS * 4);

/** 以 (cx, cy) 为中心、直径 d 的圆钮框内绘制单色深棕镂空日历星标（设计系 y-up）。 */
export function drawDailyIcon(
    builder: RenderModelBuilder,
    palette: BeadsPalette,
    cx: number,
    cy: number,
    d: number,
): void {
    const ink = palette.plateTitleInk;
    const pw = d * 0.5;
    const ph = d * 0.48;
    const px = cx - pw / 2;
    const py = cy - ph / 2 - d * 0.03;
    // 镂空圆角日历框（透明底直接透出 btnCircle 木纹圆盘，对齐 ui_icon_calendar@2x 风格）。
    builder.rect(px, py, pw, ph, { stroke: ink, lineWidth: 4.5, radius: 5.5 });
    // 顶缘双装订环。
    const ringY = py + ph;
    const ringW = 5.2;
    const ringH = 11.5;
    builder.rect(cx - pw * 0.26 - ringW / 2, ringY - ringH / 2, ringW, ringH, { fill: ink, radius: 2.6 });
    builder.rect(cx + pw * 0.26 - ringW / 2, ringY - ringH / 2, ringW, ringH, { fill: ink, radius: 2.6 });
    // 居中实心五角星（复用顶点缓冲，热路径零分配）。
    const starCy = py + ph * 0.48;
    const ro = pw * 0.3;
    const ri = ro * 0.46;
    for (let k = 0; k < STAR_POINTS * 2; k += 1) {
        const a = Math.PI / 2 + (k * Math.PI) / STAR_POINTS;
        const rr = (k & 1) === 0 ? ro : ri;
        _starPts[k * 2] = cx + Math.cos(a) * rr;
        _starPts[k * 2 + 1] = starCy + Math.sin(a) * rr;
    }
    builder.polygon(_starPts, { fill: ink }, STAR_POINTS * 4);
}

/** 主界面每日挑战圆钮（与 `drawTopbar` / 展厅圆钮同构：圆底 + 图标 + 按下遮罩 + 未完成红点）。 */
export function drawDailyMenuButton(
    builder: RenderModelBuilder,
    data: MetaViewData,
    palette: BeadsPalette,
    box: Box,
): void {
    const dailyPressed = isPressed(data, 'open-daily');
    const dcx = box.x + box.w / 2;
    const dcy = box.y + box.h / 2 + pressDy(data, dailyPressed);
    const dr = MENU_TOPBAR_VISUAL_D / 2;
    if (menuBitmapReady(MENU_TEXTURES.btnCircle)) {
        builder.blit(MENU_TEXTURES.btnCircle, dcx - dr, dcy - dr, MENU_TOPBAR_VISUAL_D, MENU_TOPBAR_VISUAL_D);
        if (dailyPressed) builder.circle(dcx, dcy, dr * 0.92, { fill: palette.shadowInk, alpha: 0.14 });
    } else {
        builder.circle(dcx, dcy, dr, {
            fill: dailyPressed ? palette.cardPressed : palette.panel,
            stroke: palette.panelBorder,
            lineWidth: 2,
        });
    }
    drawDailyIcon(builder, palette, dcx, dcy, MENU_TOPBAR_VISUAL_D);
    // 未完成当日 ⇒ 右上小红点（画法与落点对齐签到圆钮红点：`palette.danger` + `MENU_SIGNIN_DOT_R`，零新色）。
    // `daily` 缺省（无 meta 宿主）⇒ 恒视为未完成（红点常驻，点击仍可由壳层放行弹窗）。
    if (data.daily === undefined || data.daily === null || !data.daily.clearedToday) {
        builder.circle(dcx + dr * 0.72, dcy + dr * 0.72, MENU_SIGNIN_DOT_R, {
            fill: palette.danger,
            stroke: palette.panel,
            lineWidth: 2,
        });
    }
}
