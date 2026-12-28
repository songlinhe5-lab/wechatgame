/**
 * `[WXG-T-1453]` 台面垫程序化桌面质感层与海报画芯/印章辅助原语（从 `wood-controls.ts` 抽离防棘轮）。
 * - 零贴图、零裸 hex、零 `Math.random()`、零 `import 'cc'`、热路径零临时对象/数组分配。
 * - 默认暖纸（`pattern === 'none'`）：`fillBase !== true` 时零图元，海报画芯零印章，金样零漂移。
 * - 一期三款付费垫（`studio-grid` / `sakura-linen` / `celadon-weave`）增加外缘 ≤10% 轻装饰（alpha 0.10–0.24）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import type { BeadsSkin } from '../config/skins/registry.js';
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
    const lw = Math.max(0.9, 1.5 * s);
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

/** 固定段数纯矢量虚线框（零分配、K-186 缩放命令数恒定，用于浅樱亚麻车缝压边）。 */
function drawDashedRect(
    builder: RenderModelBuilder, x: number, y: number, w: number, h: number,
    segX: number, segY: number, color: string, lw: number, back: boolean,
): void {
    const sx = w / segX;
    const sy = h / segY;
    for (let i = 0; i < segX; i += 1) {
        const x0 = x + i * sx;
        builder.line(x0, y, x0 + sx * 0.58, y, color, lw, undefined, back);
        builder.line(x0, y + h, x0 + sx * 0.58, y + h, color, lw, undefined, back);
    }
    for (let i = 0; i < segY; i += 1) {
        const y0 = y + i * sy;
        builder.line(x, y0, x, y0 + sy * 0.58, color, lw, undefined, back);
        builder.line(x + w, y0, x + w, y0 + sy * 0.58, color, lw, undefined, back);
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
            drawStudioGridEdgeMarks(builder, x, y, w, h, inset, s, withAlpha(skin.uiTint.woodFrameTint, 0.22), back);
        }
        return;
    }

    if (pattern === 'sakura-linen') {
        const step = 32 * s;
        const warp = withAlpha(t.panelBorder, 0.42);
        const weft = withAlpha(t.slotDashed, 0.24);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 0; idx <= cols; idx += 1) builder.line(x + idx * step, y, x + idx * step, yMax, warp, lw, undefined, back);
        for (let idx = 0; idx <= rows; idx += 1) builder.line(x, y + idx * step, xMax, y + idx * step, weft, lw, undefined, back);
        const inset = 20 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.55), lineWidth: Math.max(0.8, 1.5 * s), ...(back ? { back: true } : {}),
            });
        }
        if (canDecorate && inset + 6 * s <= minSide * 0.1) {
            const inner = inset + 6 * s;
            const segX = Math.max(8, Math.round((w - inner * 2) / (26 * s)));
            const segY = Math.max(8, Math.round((h - inner * 2) / (26 * s)));
            drawDashedRect(builder, x + inner, y + inner, w - inner * 2, h - inner * 2, segX, segY,
                withAlpha(skin.uiTint.woodFrameTint, 0.22), Math.max(0.7, 1.1 * s), back);
            const margin = minSide * 0.1;
            const petalR = Math.min(5.8 * s, margin * 0.22);
            const offX = Math.min(42 * s, w * 0.068);
            const offY = Math.min(42 * s, h * 0.068);
            const petalInk = withAlpha(skin.uiTint.woodFrameTint, 0.20);
            const stamenInk = withAlpha(skin.uiTint.woodWellTint, 0.20);
            drawMiniSakura(builder, x + offX, yMax - offY, petalR, petalR * 1.15, Math.min(2.4 * s, petalR * 0.44), petalInk, stamenInk, back);
            drawMiniSakura(builder, xMax - offX, y + offY, petalR, petalR * 1.15, Math.min(2.4 * s, petalR * 0.44), petalInk, stamenInk, back);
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
            if (row % 2 === 0) builder.rect(x, gy, w, Math.min(band, yMax - gy), { fill: tint, ...(back ? { back: true } : {}) });
            builder.line(x, gy, xMax, gy, lineInk, lw, undefined, back);
        }
        const inset = 22 * s;
        if (w > inset * 3 && h > inset * 3) {
            builder.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, {
                stroke: withAlpha(t.slotDashed, 0.52), lineWidth: Math.max(0.8, 1.5 * s), ...(back ? { back: true } : {}),
            });
        }
        if (canDecorate && inset < minSide * 0.09) {
            drawCeladonCornerHuiwen(builder, x, y, w, h, inset, s, withAlpha(skin.uiTint.woodFrameTint, 0.24), back);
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

/** `[WXG-T-1453 / WXG-T-1464]` 海报画芯左下角专属 4 字工坊双线主题方印（避让右下角火漆章）。 */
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
    const ink = skin.uiTint.woodFrameTint;
    builder.rect(sx, sy, stampW, stampH, {
        fill: withAlpha(skin.tokens.panel, 0.92), stroke: withAlpha(ink, 0.78), lineWidth: 1.2, radius: 5,
    });
    builder.rect(sx + 2.5, sy + 2.5, stampW - 5, stampH - 5, {
        stroke: withAlpha(ink, 0.36), lineWidth: 0.8, radius: 3,
    });
    builder.text(sx + stampW / 2, sy + stampH / 2, skin.posterStamp, {
        fill: withAlpha(ink, 0.94), font: UI_FONT.badge, align: 'center', baseline: 'middle',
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

function drawReserveMatPreviewPattern(
    builder: RenderModelBuilder, skin: BeadsSkin,
    ix: number, iy: number, iw: number, ih: number, thinLw: number, medLw: number,
): void {
    const t = skin.tokens;
    if (skin.pattern === 'walnut-plank') {
        const accent = skin.uiTint.woodFrameTint;
        const pw = iw / 4;
        const altFill = withAlpha(t.panel, 0.30);
        const seamInk = withAlpha(accent, 0.42);
        const grainInk = withAlpha(t.slotBorder, 0.48);
        for (let c = 0; c < 4; c += 1) {
            const px = ix + c * pw;
            if (c % 2 === 0) builder.rect(px, iy, pw, ih, { fill: altFill });
            if (c > 0) builder.line(px, iy, px, iy + ih, seamInk, medLw);
            builder.line(px + pw * 0.34, iy, px + pw * 0.34, iy + ih, grainInk, thinLw);
            builder.line(px + pw * 0.68, iy, px + pw * 0.68, iy + ih, grainInk, thinLw);
        }
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(accent, 0.35), lineWidth: thinLw });
    } else if (skin.pattern === 'winter-fleece') {
        const ribInk = withAlpha(t.slotBorder, 0.52);
        const vertInk = withAlpha(t.panel, 0.42);
        for (let r = 1; r < 5; r += 1) builder.line(ix, iy + (ih * r) / 5, ix + iw, iy + (ih * r) / 5, ribInk, medLw);
        for (let c = 1; c < 4; c += 1) builder.line(ix + (iw * c) / 4, iy, ix + (iw * c) / 4, iy + ih, vertInk, thinLw);
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(t.slotDashed, 0.54), lineWidth: medLw });
    } else {
        const cw = iw / 6;
        const ch = ih / 4;
        const bandFill = withAlpha(t.slotDashed, 0.34);
        const lineInk = withAlpha(t.slotBorder, 0.44);
        for (let c = 0; c < 6; c += 1) {
            const gx = ix + c * cw;
            if (c % 2 === 0) builder.rect(gx, iy, cw, ih, { fill: bandFill });
            if (c > 0) builder.line(gx, iy, gx, iy + ih, lineInk, thinLw);
        }
        for (let r = 0; r < 4; r += 1) {
            const gy = iy + r * ch;
            if (r % 2 === 0) builder.rect(ix, gy, iw, ch, { fill: bandFill });
            if (r > 0) builder.line(ix, gy, ix + iw, gy, lineInk, thinLw);
        }
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(t.slotBorder, 0.40), lineWidth: thinLw });
    }
}

/**
 * `[WXG-T-1463]` 装扮馆台面垫纯矢量同源样本原语（零 `clip`/`unclip`/`blit`、零裸 hex、零分配）。
 * - 复用 `drawStudioGridEdgeMarks` / `drawMiniSakura` / `drawCeladonCornerHuiwen`，确保装扮馆预览卡
 *   与对局桌面、双端海报视觉语言同源（所见即所得）。
 * - 全部纹样严格绘制在内缩安全区内，固定循环次数满足 K-186 同比缩放；`w <= 0 || h <= 0` 安全早退。
 */
export function drawTableMatPreviewSwatch(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number, y: number, w: number, h: number,
    cardRadius: number, borderW: number,
    thinLw: number, medLw: number,
    shadowOff: number, innerRadius: number,
): void {
    if (w <= 0 || h <= 0) return;
    const t = skin.tokens;

    // 1. 柔和底影 + 桌垫实体基底 + 顶缘微光边
    builder.rect(x, y - shadowOff, w, h, {
        fill: withAlpha(skin.uiTint.woodWellTint, 0.16),
        radius: cardRadius,
    });
    builder.rect(x, y, w, h, {
        fill: t.background,
        stroke: t.panelBorder,
        lineWidth: borderW,
        radius: cardRadius,
    });
    const hiPad = Math.min(w, h) * 0.12;
    builder.line(x + hiPad, y + h - borderW, x + w - hiPad, y + h - borderW, withAlpha(t.panel, 0.72), thinLw);

    // 2. 内缩安全区：全部纹样落在 [ix, ix+iw] × [iy, iy+ih] 内，不越圆角边框且无需 clip
    const padX = w * 0.075;
    const padY = h * 0.105;
    const ix = x + padX;
    const iy = y + padY;
    const iw = w - padX * 2;
    const ih = h - padY * 2;
    const minSide = Math.min(iw, ih);
    const swatchScale = Math.max(0.05, minSide / 220);
    const pattern = skin.pattern;

    if (pattern === 'none') {
        // 暖纸本色：与局内纯净素雅暖纸同源（双细内框 + 四边极淡手工纸压痕，无多余书角折线/纸纤维）
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(t.slotDashed, 0.42), lineWidth: thinLw, radius: innerRadius });
        const in2 = minSide * 0.07;
        const r2 = Math.max(thinLw * 2, innerRadius - in2);
        builder.rect(ix + in2, iy + in2, iw - in2 * 2, ih - in2 * 2, {
            stroke: withAlpha(t.panel, 0.72), lineWidth: thinLw, radius: r2,
        });
        const rim = in2 * 0.5;
        const pressR = Math.min(innerRadius, minSide * 0.4);
        const edgeHi = withAlpha(t.panel, 0.65);
        const edgeLo = withAlpha(t.slotBorder, 0.24);
        builder.line(ix + pressR, iy + ih - rim, ix + iw - pressR, iy + ih - rim, edgeHi, thinLw);
        builder.line(ix + pressR, iy + rim, ix + iw - pressR, iy + rim, edgeLo, thinLw);
        builder.line(ix + rim, iy + pressR, ix + rim, iy + ih - pressR, edgeHi, thinLw);
        builder.line(ix + iw - rim, iy + pressR, ix + iw - rim, iy + ih - pressR, edgeLo, thinLw);
    } else if (pattern === 'studio-grid') {
        // 微蓝冷紫：6×4 工作室细网格 + 实线内框 + 复用 drawStudioGridEdgeMarks（四角准星与左右细刻度）
        const cols = 6;
        const rows = 4;
        const gridInk = withAlpha(t.slotDashed, 0.44);
        const majorInk = withAlpha(t.slotBorder, 0.54);
        for (let c = 1; c < cols; c += 1) {
            const gx = ix + (iw * c) / cols;
            builder.line(gx, iy, gx, iy + ih, c === 3 ? majorInk : gridInk, c === 3 ? medLw : thinLw);
        }
        for (let r = 1; r < rows; r += 1) {
            const gy = iy + (ih * r) / rows;
            builder.line(ix, gy, ix + iw, gy, r === 2 ? majorInk : gridInk, r === 2 ? medLw : thinLw);
        }
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(t.slotDashed, 0.52), lineWidth: medLw });
        drawStudioGridEdgeMarks(builder, ix, iy, iw, ih, 0, swatchScale, withAlpha(skin.uiTint.woodFrameTint, 0.48), false);
    } else if (pattern === 'sakura-linen') {
        // 浅樱亚麻：经纬亚麻织纹 + 虚线车缝内框 + 复用 drawMiniSakura（左上/右下 2 朵 4 瓣小樱花）
        const warpInk = withAlpha(t.panelBorder, 0.52);
        const weftInk = withAlpha(t.slotDashed, 0.34);
        for (let c = 1; c < 8; c += 1) builder.line(ix + (iw * c) / 8, iy, ix + (iw * c) / 8, iy + ih, warpInk, thinLw);
        for (let r = 1; r < 5; r += 1) builder.line(ix, iy + (ih * r) / 5, ix + iw, iy + (ih * r) / 5, weftInk, thinLw);
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(t.slotDashed, 0.56), lineWidth: medLw });
        const in2 = minSide * 0.065;
        drawDashedRect(builder, ix + in2, iy + in2, iw - in2 * 2, ih - in2 * 2, 10, 6, withAlpha(skin.uiTint.woodFrameTint, 0.40), thinLw, false);
        const petalR = minSide * 0.072;
        const petalInk = withAlpha(skin.uiTint.woodFrameTint, 0.44);
        const stamenInk = withAlpha(skin.uiTint.woodWellTint, 0.54);
        drawMiniSakura(builder, ix + iw * 0.16, iy + ih * 0.78, petalR, petalR * 1.15, petalR * 0.45, petalInk, stamenInk, false);
        drawMiniSakura(builder, ix + iw * 0.84, iy + ih * 0.22, petalR, petalR * 1.15, petalR * 0.45, petalInk, stamenInk, false);
    } else if (pattern === 'celadon-weave') {
        // 青瓷素布：交替青瓷素色横带与细横线 + 实线内框 + 复用 drawCeladonCornerHuiwen（四角中式直角回纹）
        const bands = 5;
        const bandH = ih / bands;
        const bandFill = withAlpha(t.panelBorder, 0.36);
        const weaveLine = withAlpha(t.slotBorder, 0.46);
        for (let r = 0; r < bands; r += 1) {
            const by = iy + r * bandH;
            if (r % 2 === 0) builder.rect(ix, by, iw, bandH, { fill: bandFill });
            if (r > 0) builder.line(ix, by, ix + iw, by, weaveLine, thinLw);
        }
        builder.rect(ix, iy, iw, ih, { stroke: withAlpha(t.slotDashed, 0.52), lineWidth: thinLw });
        drawCeladonCornerHuiwen(builder, ix, iy, iw, ih, 0, swatchScale, withAlpha(skin.uiTint.woodFrameTint, 0.52), false);
    } else {
        drawReserveMatPreviewPattern(builder, skin, ix, iy, iw, ih, thinLw, medLw);
    }

    // 3. 重描外框确保圆角边框利落收边
    builder.rect(x, y, w, h, { stroke: t.panelBorder, lineWidth: borderW, radius: cardRadius });
}
