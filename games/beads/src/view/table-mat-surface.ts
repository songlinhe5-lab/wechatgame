/**
 * `[WXG-T-1453]` 台面垫程序化桌面质感层与海报画芯/印章辅助原语（从 `wood-controls.ts` 抽离防棘轮）。
 * - 零贴图、零裸 hex、零 `Math.random()`、零 `import 'cc'`、热路径零临时对象/数组分配。
 * - 默认暖纸（`pattern === 'none'`）：`fillBase !== true` 时零图元，海报画芯零印章，金样零漂移。
 * - 一期三款付费垫（`studio-grid` / `sakura-linen` / `celadon-weave`）增加外缘 ≤10% 轻装饰（alpha 0.10–0.24）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import type { BeadsSkin } from '../config/skins/registry.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';
import { withAlpha } from './palette.js';
import { UI_FONT } from './ui-theme.js';

/** 四角 L 型裁切准星 + 左右外缘细刻度标尺（`studio-grid` 专用，严守外缘 ≤10%）。 */
function drawStudioGridEdgeMarks(
    builder: RenderModelBuilder,
    x: number, y: number, w: number, h: number,
    inset: number, s: number, color: string, back: boolean,
): void {
    const xMax = x + w;
    const yMax = y + h;
    const arm = Math.min(18 * s, Math.min(w, h) * 0.08);
    const lw = Math.max(0.8, 1.4 * s);
    for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
            const cx = sx < 0 ? x + inset : xMax - inset;
            const cy = sy < 0 ? y + inset : yMax - inset;
            builder.line(cx, cy, cx - sx * arm, cy, color, lw, undefined, back);
            builder.line(cx, cy, cx, cy - sy * arm, color, lw, undefined, back);
        }
    }
    const tickLen = Math.min(8 * s, w * 0.03);
    const tickLw = Math.max(0.6, 1 * s);
    const safeTop = yMax - inset - arm - 8 * s;
    const safeBot = y + inset + arm + 8 * s;
    if (safeTop > safeBot + 16 * s) {
        for (let i = 1; i <= 4; i += 1) {
            const ty = safeBot + ((safeTop - safeBot) * i) / 5;
            builder.line(x + inset, ty, x + inset + tickLen, ty, color, tickLw, undefined, back);
            builder.line(xMax - inset, ty, xMax - inset - tickLen, ty, color, tickLw, undefined, back);
        }
    }
}

/** 极简 4 瓣几何小樱花（以 `rect(radius: r)` 圆盘绘制，兼容 `RectCommand.back` 恒压珠面下，零分配）。 */
function drawMiniSakura(
    builder: RenderModelBuilder,
    cx: number, cy: number, petalR: number, petalOff: number, stamenR: number,
    petalColor: string, stamenColor: string, back: boolean,
): void {
    const pd = petalR * 2;
    const pOpts = back ? { fill: petalColor, radius: petalR, back: true } : { fill: petalColor, radius: petalR };
    builder.rect(cx + petalOff - petalR, cy - petalR, pd, pd, pOpts);
    builder.rect(cx - petalOff - petalR, cy - petalR, pd, pd, pOpts);
    builder.rect(cx - petalR, cy + petalOff - petalR, pd, pd, pOpts);
    builder.rect(cx - petalR, cy - petalOff - petalR, pd, pd, pOpts);
    const sd = stamenR * 2;
    builder.rect(cx - stamenR, cy - stamenR, sd, sd, back ? { fill: stamenColor, radius: stamenR, back: true } : { fill: stamenColor, radius: stamenR });
}

/** 四角极简中式直角回纹（单折内勾角线，每角 4 条正交线段，严守外缘 ≤10%）。 */
function drawCeladonCornerHuiwen(
    builder: RenderModelBuilder,
    x: number, y: number, w: number, h: number,
    inset: number, s: number, color: string, back: boolean,
): void {
    const xMax = x + w;
    const yMax = y + h;
    const outer = Math.min(22 * s, Math.min(w, h) * 0.09);
    const step = outer * 0.45;
    const inner = outer - step;
    const lw = Math.max(0.8, 1.3 * s);
    for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
            const cx = sx < 0 ? x + inset : xMax - inset;
            const cy = sy < 0 ? y + inset : yMax - inset;
            const ox = cx - sx * outer;
            const oy = cy - sy * outer;
            builder.line(cx, cy, ox, cy, color, lw, undefined, back);
            builder.line(ox, cy, ox, cy - sy * step, color, lw, undefined, back);
            builder.line(cx, cy, cx, oy, color, lw, undefined, back);
            builder.line(cx, oy, cx - sx * inner, oy, color, lw, undefined, back);
        }
    }
}

/**
 * `[WXG-T-1446 / WXG-T-1453]` 台面垫程序化桌面质感层（零贴图、零裸 hex、热路径零分配）。
 * - 默认暖纸（`pattern === 'none'`）：`fillBase !== true` 时零图元，保证既有金样与 S3 基准零漂移。
 * - 对局 / 回放传 `back: true` ⇒ 全部图元进 `backGraphics`（恒压在珠面之下，双端一致）。
 * - 装扮馆预览卡 / 确认页 / 海报画芯传 `fillBase: true` 与合适 `scale` ⇒ 同一套材质所见即所得。
 */
export function drawTableMatSurface(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number, y: number, w: number, h: number,
    back = false, fillBase = false, scale = 1, radius?: number,
): void {
    const t = skin.tokens;
    if (fillBase) {
        builder.rect(x, y, w, h, {
            fill: t.background,
            ...(radius !== undefined ? { radius } : {}),
            ...(back ? { back: true } : {}),
        });
    }
    const pattern = skin.pattern;
    if (pattern === 'none' || w <= 0 || h <= 0) return;

    const s = Math.max(0.1, scale);
    const xMax = x + w;
    const yMax = y + h;
    const canDecorate = w >= 64 * s && h >= 64 * s;
    const minSide = Math.min(w, h);
    const lw = Math.max(0.5, 1 * s);

    if (pattern === 'studio-grid') {
        const step = 48 * s;
        const gridInk = withAlpha(t.slotDashed, 0.36);
        const majorInk = withAlpha(t.slotBorder, 0.42);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 0; idx <= cols; idx += 1) {
            const gx = x + idx * step;
            builder.line(gx, y, gx, yMax, idx % 4 === 0 ? majorInk : gridInk, lw, undefined, back);
        }
        for (let idx = 0; idx <= rows; idx += 1) {
            const gy = y + idx * step;
            builder.line(x, gy, xMax, gy, idx % 4 === 0 ? majorInk : gridInk, lw, undefined, back);
        }
        const inset = 18 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.48),
                lineWidth: Math.max(0.8, 1.5 * s),
                ...(back ? { back: true } : {}),
            });
        }
        if (canDecorate && inset < minSide * 0.09) {
            drawStudioGridEdgeMarks(builder, x, y, w, h, inset, s, withAlpha(t.slotDashed, 0.22), back);
        }
        return;
    }

    if (pattern === 'sakura-linen') {
        const step = 32 * s;
        const warp = withAlpha(t.panelBorder, 0.42);
        const weft = withAlpha(t.slotDashed, 0.24);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 0; idx <= cols; idx += 1) {
            const gx = x + idx * step;
            builder.line(gx, y, gx, yMax, warp, lw, undefined, back);
        }
        for (let idx = 0; idx <= rows; idx += 1) {
            const gy = y + idx * step;
            builder.line(x, gy, xMax, gy, weft, lw, undefined, back);
        }
        const inset = 20 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.55),
                lineWidth: Math.max(0.8, 1.5 * s),
                ...(back ? { back: true } : {}),
            });
        }
        if (canDecorate && inset + 6 * s <= minSide * 0.1) {
            const inner = inset + 6 * s;
            builder.rect(x + inner, y + inner, w - inner * 2, h - inner * 2, {
                stroke: withAlpha(t.slotDashed, 0.22),
                lineWidth: Math.max(0.6, 1 * s),
                ...(back ? { back: true } : {}),
            });
            const margin = minSide * 0.1;
            const petalR = Math.min(3.2 * s, margin * 0.14);
            const petalOff = petalR * 1.15;
            const stamenR = Math.min(1.4 * s, petalR * 0.45);
            const offX = Math.min(34 * s, w * 0.065);
            const offY = Math.min(34 * s, h * 0.065);
            const petalInk = withAlpha(t.slotDashed, 0.20);
            const stamenInk = withAlpha(t.panelBorder, 0.20);
            drawMiniSakura(builder, x + offX, yMax - offY, petalR, petalOff, stamenR, petalInk, stamenInk, back);
            drawMiniSakura(builder, xMax - offX, y + offY, petalR, petalOff, stamenR, petalInk, stamenInk, back);
        }
        return;
    }

    if (pattern === 'celadon-weave') {
        const band = 44 * s;
        const tint = withAlpha(t.panelBorder, 0.26);
        const lineInk = withAlpha(t.slotBorder, 0.34);
        const rows = Math.ceil((h - 1e-6) / band);
        for (let row = 0; row < rows; row += 1) {
            const gy = y + row * band;
            if (row % 2 === 0) {
                builder.rect(x, gy, w, Math.min(band, yMax - gy), { fill: tint, ...(back ? { back: true } : {}) });
            }
            builder.line(x, gy, xMax, gy, lineInk, lw, undefined, back);
        }
        const inset = 22 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.52),
                lineWidth: Math.max(0.8, 1.5 * s),
                ...(back ? { back: true } : {}),
            });
        }
        if (canDecorate && inset < minSide * 0.09) {
            drawCeladonCornerHuiwen(builder, x, y, w, h, inset, s, withAlpha(t.slotBorder, 0.24), back);
        }
        return;
    }

    if (pattern === 'walnut-plank') {
        const plankW = 125 * s;
        const plankAlt = withAlpha(t.panel, 0.22);
        const seam = withAlpha(t.slotDashed, 0.58);
        const grain = withAlpha(t.slotBorder, 0.26);
        const cols = Math.ceil((w - 1e-6) / plankW);
        for (let col = 0; col < cols; col += 1) {
            const gx = x + col * plankW;
            const pw = Math.min(plankW, xMax - gx);
            if (col % 2 === 0) builder.rect(gx, y, pw, h, { fill: plankAlt, ...(back ? { back: true } : {}) });
            if (col > 0) builder.line(gx, y, gx, yMax, seam, Math.max(0.8, 1.5 * s), undefined, back);
            const g1 = gx + pw * 0.32;
            const g2 = gx + pw * 0.68;
            if (g1 < xMax) builder.line(g1, y, g1, yMax, grain, lw, undefined, back);
            if (g2 < xMax) builder.line(g2, y, g2, yMax, grain, lw, undefined, back);
        }
        return;
    }

    if (pattern === 'winter-fleece') {
        const step = 42 * s;
        const rib = withAlpha(t.slotBorder, 0.34);
        const fleeceLw = Math.max(0.5, 1.2 * s);
        const rows = Math.floor((h - 1e-6) / step);
        const cols = Math.floor((w - 1e-6) / (step * 2));
        for (let row = 0; row <= rows; row += 1) {
            const gy = y + row * step;
            builder.line(x, gy, xMax, gy, rib, fleeceLw, undefined, back);
        }
        for (let col = 0; col <= cols; col += 1) {
            const gx = x + col * step * 2;
            builder.line(gx, y, gx, yMax, withAlpha(t.panel, 0.32), fleeceLw, undefined, back);
        }
        const edge = 16 * s;
        if (w > edge * 3 && h > edge * 3) {
            builder.rect(x + edge, y + edge, w - edge * 2, h - edge * 2, {
                stroke: withAlpha(t.slotDashed, 0.56),
                lineWidth: Math.max(0.8, 2 * s),
                ...(back ? { back: true } : {}),
            });
        }
        return;
    }

    // 'gingham'（格纹棉麻浅垫）：经典双层半透宽带十字交叠，交点自然深一档成真格纹
    const cell = 52 * s;
    const bandFill = withAlpha(t.slotDashed, 0.28);
    const fineLine = withAlpha(t.slotBorder, 0.3);
    const cols = Math.ceil((w - 1e-6) / cell);
    const rows = Math.ceil((h - 1e-6) / cell);
    for (let col = 0; col < cols; col += 1) {
        const gx = x + col * cell;
        if (col % 2 === 0) builder.rect(gx, y, Math.min(cell, xMax - gx), h, { fill: bandFill, ...(back ? { back: true } : {}) });
        builder.line(gx, y, gx, yMax, fineLine, lw, undefined, back);
    }
    for (let row = 0; row < rows; row += 1) {
        const gy = y + row * cell;
        if (row % 2 === 0) builder.rect(x, gy, w, Math.min(cell, yMax - gy), { fill: bandFill, ...(back ? { back: true } : {}) });
        builder.line(x, gy, xMax, gy, fineLine, lw, undefined, back);
    }
}

/** `[WXG-T-1453]` 海报画芯左下角专属 4 字印章（避让右下角火漆章 `memorialSeal`）。 */
export function drawTableMatPosterStamp(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number, y: number, w: number, h: number, scale: number,
): void {
    if (skin.posterStamp === '' || w < 120 || h < 120) return;
    const pad = Math.max(6, Math.round(10 * scale));
    const stampW = Math.round(Math.max(76, 136 * scale));
    const stampH = Math.round(Math.max(24, 42 * scale));
    const sx = x + pad;
    const sy = y + pad;
    builder.rect(sx, sy, stampW, stampH, {
        fill: withAlpha(skin.tokens.panel, 0.88),
        stroke: withAlpha(skin.tokens.slotDashed, 0.78),
        lineWidth: 1,
        radius: 5,
    });
    builder.text(sx + stampW / 2, sy + stampH / 2, skin.posterStamp, {
        fill: WOOD_CONTROL_INK.linenText,
        font: UI_FONT.badge,
        align: 'center',
        baseline: 'middle',
    });
}

/** `[WXG-T-1453]` 双端海报画芯统一绘制原语（默认暖纸零图元零印章；付费垫裁切画芯 + 左下角印章）。 */
export function drawTableMatPosterMat(
    builder: RenderModelBuilder,
    skin: BeadsSkin | undefined,
    x: number, y: number, w: number, h: number, scale: number, radius?: number,
): void {
    if (skin === undefined || skin.pattern === 'none') return;
    builder.clip(x, y, w, h);
    drawTableMatSurface(builder, skin, x, y, w, h, false, true, scale, radius);
    builder.unclip();
    if (skin.posterStamp !== '') drawTableMatPosterStamp(builder, skin, x, y, w, h, scale);
}
