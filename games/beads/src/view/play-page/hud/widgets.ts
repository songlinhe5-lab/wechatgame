/**
 * `[2026-12-25]` 顶栏 HUD 子控件纯绘制模块（热路径零分配、零新 hex）：
 * - {@link drawHudAlarmClock}：复古暖金双铃闹钟图标（双脚 + 双铃铛 + 击锤 + 表盘 + 指针 + 中心铜钉）
 * - {@link drawHudProgressBar}：暖木嵌金 12px 立体凹槽完成度进度条（避开左上设置齿轮 + 末端小珠 + 右侧百分比）
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DEFAULT_SKIN_ID, skinById } from '../../../config/skins/registry.js';
import { WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { withAlpha, type BeadsPalette } from '../../palette.js';
import { UI_FONT } from '../../ui-theme.js';
import { uiTintFxForSkin } from '../../ui-tint-fx.js';

export function drawHudAlarmClock(
    builder: RenderModelBuilder,
    icx: number,
    timerCy: number,
    iconR: number,
    ts: number,
    cosA: number,
    sinA: number,
    iconFill: string,
    iconBell: string,
    iconStroke: string,
): void {
    const minLen = iconR * 0.56;
    const hourLen = iconR * 0.42;
    const bellX = iconR * 0.75;
    const bellY = iconR * 0.75;
    const footX = iconR * 0.62;
    const footY = iconR * 0.82;
    const footLen = 4.2 * ts;
    const rx = (lx: number, ly: number): number => icx + lx * cosA - ly * sinA;
    const ry = (lx: number, ly: number): number => timerCy + lx * sinA + ly * cosA;
    builder.line(rx(-footX, -footY), ry(-footX, -footY), rx(-footX - footLen * 0.55, -footY - footLen), ry(-footX - footLen * 0.55, -footY - footLen), iconStroke, 2.4 * ts);
    builder.line(rx(footX, -footY), ry(footX, -footY), rx(footX + footLen * 0.55, -footY - footLen), ry(footX + footLen * 0.55, -footY - footLen), iconStroke, 2.4 * ts);
    builder.circle(rx(-bellX, bellY), ry(-bellX, bellY), 4.8 * ts, { fill: iconBell, stroke: iconStroke, lineWidth: 1.8 * ts });
    builder.circle(rx(bellX, bellY), ry(bellX, bellY), 4.8 * ts, { fill: iconBell, stroke: iconStroke, lineWidth: 1.8 * ts });
    builder.line(rx(0, iconR + 0.5 * ts), ry(0, iconR + 0.5 * ts), rx(0, iconR + 3.8 * ts), ry(0, iconR + 3.8 * ts), iconStroke, 2.2 * ts);
    builder.circle(icx, timerCy, iconR, { fill: iconFill, stroke: iconStroke, lineWidth: 2.4 * ts });
    builder.line(icx, timerCy, icx - sinA * minLen, timerCy + cosA * minLen, iconStroke, 2.4 * ts);
    builder.line(icx, timerCy, icx + cosA * hourLen, timerCy + sinA * hourLen, iconStroke, 2.4 * ts);
    builder.circle(icx, timerCy, 1.8 * ts, { fill: iconStroke });
}

export function drawHudProgressBar(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    infoY: number,
): void {
    const m5Done = Math.min(1, Math.max(0, 1 - snap.remainingUnplaced / Math.max(1, snap.fillableTotal)));
    const isWarmDefault = snap.skinId === undefined || (skinById(snap.skinId)?.id ?? DEFAULT_SKIN_ID) === DEFAULT_SKIN_ID;
    const uiTokens = isWarmDefault ? null : uiTintFxForSkin(snap.skinId).tokens;
    const wellColor = uiTokens ? uiTokens.woodWellTint : WOOD_CONTROL_INK.walnutInset;
    const borderColor = uiTokens ? uiTokens.woodFrameTint : WOOD_CONTROL_INK.walnutInsetBorder;
    const fillColor = uiTokens ? uiTokens.progressFillTint : WOOD_CONTROL_INK.goldAccent;
    const textColor = uiTokens ? uiTokens.tintDarkText : WOOD_CONTROL_INK.cancelText;
    const barX = 116;
    const barW = 518;
    const barH = 12;
    const barY = infoY - 28;
    const barR = barH / 2;
    const inset = 1.5;
    builder.rect(barX, barY - 1.5, barW, barH, {
        fill: withAlpha(wellColor, 0.25),
        radius: barR,
    });
    builder.rect(barX, barY, barW, barH, {
        fill: withAlpha(wellColor, 0.85),
        stroke: borderColor,
        lineWidth: 2,
        radius: barR,
    });
    if (m5Done > 0) {
        const innerMaxW = barW - inset * 2;
        const innerH = barH - inset * 2;
        const fillW = Math.max(innerH, innerMaxW * m5Done);
        const innerY = barY + inset;
        builder.rect(barX + inset, innerY, fillW, innerH, {
            fill: fillColor,
            radius: innerH / 2,
        });
        builder.rect(barX + inset + 2, innerY + innerH - 3.5, Math.max(0, fillW - 4), 2.5, {
            fill: withAlpha(palette.panel, 0.45),
            radius: 1.25,
        });
        if (m5Done < 1) {
            const beadX = barX + inset + fillW - innerH / 2;
            const beadY = barY + barH / 2;
            builder.circle(beadX, beadY, innerH * 0.62, {
                fill: fillColor,
                stroke: borderColor,
                lineWidth: 1.5,
            });
            builder.circle(beadX - 1.2, beadY + 1.5, 2.2, {
                fill: withAlpha(palette.panel, 0.85),
            });
        }
    }
    const pct = Math.round(m5Done * 100);
    builder.text(barX + barW + 12, barY + barH / 2, `${pct}%`, {
        fill: textColor,
        font: UI_FONT.hudSmall,
        align: 'left',
        baseline: 'middle',
    });
}
