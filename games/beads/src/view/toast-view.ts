/**
 * ToastView — 通用悬浮提示组件（Figma `通用提示 · Toast 规范` `791:94` 落码）。
 *
 * 暖木作坊风深胡桃木胶囊 + 语义角标（info / warning / success / error）+ 非阻塞全局置顶。
 * 纯绘制、无状态、零分配（估宽复用 `estimateLabelWidth`）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W } from '../config/tuning/layout.js';

import { WOOD_TOAST_INK } from '../config/wood-palette.js';
import { withAlpha } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { estimateLabelWidth } from './wood-controls.js';

export type ToastTone = 'info' | 'warning' | 'success' | 'error';

/** 通用提示默认悬浮中心 Y（y-up 设计 px；避让底部 68px 安全区与 48..200px 道具带）。 */
export const TOAST_CENTER_Y = 236;
export const TOAST_PILL_H = 56;
export const TOAST_PILL_RADIUS = 28;
export const TOAST_MIN_W = 200;
export const TOAST_MAX_W = 670;
const TOAST_PAD_LEFT = 20;
const TOAST_PAD_RIGHT = 24;
const TOAST_BADGE_R = 14;
const TOAST_BADGE_GAP = 12;
const TOAST_FONT = 'bold 28px sans-serif';
const TOAST_GLYPH_FONT = 'bold 18px sans-serif';

function borderColorFor(tone: ToastTone): string {
    if (tone === 'success') return WOOD_TOAST_INK.borderSuccess;
    if (tone === 'error') return WOOD_TOAST_INK.borderError;
    return WOOD_TOAST_INK.borderDefault;
}

function badgeBgFor(tone: ToastTone): string {
    switch (tone) {
        case 'warning': return WOOD_TOAST_INK.badgeWarningBg;
        case 'success': return WOOD_TOAST_INK.badgeSuccessBg;
        case 'error': return WOOD_TOAST_INK.badgeErrorBg;
        default: return WOOD_TOAST_INK.badgeInfoBg;
    }
}

function badgeGlyphFor(tone: ToastTone): string {
    switch (tone) {
        case 'warning': return '!';
        case 'success': return '✓';
        case 'error': return '×';
        default: return 'i';
    }
}

function badgeGlyphColorFor(tone: ToastTone): string {
    return tone === 'success' || tone === 'error'
        ? WOOD_TOAST_INK.badgeLightGlyph
        : WOOD_TOAST_INK.badgeDarkGlyph;
}

/**
 * 绘制通用悬浮提示胶囊。
 * @param alpha 整体透明度 `[0, 1]`（淡入淡出由宿主状态机驱动）
 * @param dy 竖向位移（y-up 设计 px，入场微上浮）
 */
export function drawToast(
    builder: RenderModelBuilder,
    text: string,
    tone: ToastTone,
    alpha: number,
    dy: number,
    largeText: boolean,
): void {
    if (!text || alpha <= 0.01) return;
    const a = alpha > 1 ? 1 : alpha;
    const font = largeText ? UI_FONT.bodyLarge : TOAST_FONT;
    const pillH = largeText ? 64 : TOAST_PILL_H;
    const radius = pillH / 2;
    const badgeD = TOAST_BADGE_R * 2;
    const maxTextW = TOAST_MAX_W - (TOAST_PAD_LEFT + badgeD + TOAST_BADGE_GAP + TOAST_PAD_RIGHT);
    let drawText = text;
    let textW = estimateLabelWidth(drawText, font);
    // `[2026-12-26 轻量收口 #5]` 超宽单行省略号截断（对齐 hint-feedback-ux-spec §3）。
    if (textW > maxTextW) {
        let end = drawText.length;
        while (end > 1 && estimateLabelWidth(drawText.slice(0, end) + '…', font) > maxTextW) end--;
        drawText = drawText.slice(0, end) + '…';
        textW = estimateLabelWidth(drawText, font);
    }
    const rawW = TOAST_PAD_LEFT + badgeD + TOAST_BADGE_GAP + textW + TOAST_PAD_RIGHT;
    const pillW = rawW < TOAST_MIN_W ? TOAST_MIN_W : rawW > TOAST_MAX_W ? TOAST_MAX_W : Math.round(rawW);

    const x = Math.round((DESIGN_W - pillW) / 2);
    const cy = TOAST_CENTER_Y + dy;
    const y = Math.round(cy - pillH / 2);

    // 1. 外投影
    builder.rect(x, y - 4, pillW, pillH, {
        fill: withAlpha(WOOD_TOAST_INK.shadow, 0.45 * a),
        radius,
    });

    // 2. 深胡桃木胶囊底 + 语义暖金/状态描边
    builder.rect(x, y, pillW, pillH, {
        fill: withAlpha(WOOD_TOAST_INK.bgMid, 0.96 * a),
        stroke: withAlpha(borderColorFor(tone), 0.85 * a),
        lineWidth: 2,
        radius,
    });

    // 3. 顶部微高光条（暖木作坊风立体倒角）
    builder.rect(x + radius * 0.6, y + pillH - 4, pillW - radius * 1.2, 2, {
        fill: withAlpha(WOOD_TOAST_INK.highlightTop, 0.28 * a),
        radius: 1,
    });

    // 4. 语义圆标（! / i / ✓ / ×）
    const badgeCx = x + TOAST_PAD_LEFT + TOAST_BADGE_R;
    builder.circle(badgeCx, cy, TOAST_BADGE_R, {
        fill: withAlpha(badgeBgFor(tone), a),
    });
    builder.text(badgeCx, cy, badgeGlyphFor(tone), {
        fill: withAlpha(badgeGlyphColorFor(tone), a),
        font: TOAST_GLYPH_FONT,
        align: 'center',
        baseline: 'middle',
    });

    // 5. 文案（含深棕字影）
    const textCx = x + TOAST_PAD_LEFT + badgeD + TOAST_BADGE_GAP + textW / 2;
    builder.text(textCx, cy - 2, drawText, {
        fill: withAlpha(WOOD_TOAST_INK.textShadow, 0.75 * a),
        font,
        align: 'center',
        baseline: 'middle',
    });
    builder.text(textCx, cy, drawText, {
        fill: withAlpha(WOOD_TOAST_INK.text, a),
        font,
        align: 'center',
        baseline: 'middle',
    });
}
