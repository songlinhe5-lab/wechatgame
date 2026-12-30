/**
 * `[WXG-T-1453 / WXG-T-1465 / WXG-T-1472]` 台面垫 V2.1 两层无框桌面质感层、缩微预览与海报画芯辅助原语。
 * - 默认暖纸（`pattern === 'none'`）：位图未就绪时零图元，海报画芯零印章，金样零漂移。
 * - 一期三款付费垫（`sakura-linen` 樱窗日光 / `cool-violet` 晴空泡泡 / `celadon-cloth` 林间晴光）：
 *   - Layer 1：高白微暗无缝底纹通铺（`128×128` PNG，走 `uiTintFxForSkin(skin.id).matTile` 乘法染色，`alpha = 1.0`，`back: true`）；
 *   - Layer 2：4 枚真实可见区定制水彩贴片（`tl` / `tr` 避让微信胶囊 / `wl` / `wr` 腰带两翼，缺图走柔和无框水彩团降级）。
 * - 零裸 hex、零 `Math.random()`、零 `import 'cc'`、热路径零循环内对象/数组分配。
 */
import type { BlitFx, RenderModelBuilder } from '@wxgame/framework';
import {
    DEFAULT_MAT_VARIANT,
    matVariantSpec,
    TABLE_MAT_TEXTURES,
    tableMatTileTextureId,
    type MatDecorAnchor,
    type TableMatVariant,
} from '../config/skins/mat-variants.js';
import type { BeadsSkin } from '../config/skins/registry.js';
import { CAPSULE_AVOID, DESIGN_H, PUZZLE_BAND } from '../config/tuning/layout.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { withAlpha } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { uiTintFxForSkin } from './ui-tint-fx.js';

const TILE_BASE_SIZE = 128;

/** V2.2 真实可见区四角自适应夹逼参数（`750×1334` y-up；底角适配紧凑 3 槽道具栏两侧 `159px` 空白袋）。 */
const CORNER_TOP_W = { min: 300, max: 350, ratio: 0.42 } as const;
const BOTTOM_CORNER_W = { min: 184, max: 224, ratio: 0.28 } as const;
const TOP_RIGHT_AVOID_PAD = 12;
const TOP_LEFT_PUZZLE_PAD = 20;

/** 模块级复用写槽（热路径零分配，K-258 全字段覆写）。 */
const _cornerBox = { cx: 0, cy: 0, cw: 0, ch: 0 };
const _tileBlitBackOpts: { alpha: number; back: boolean; fx?: BlitFx } = { alpha: 1.0, back: true };
const _tileBlitUiOpts: { alpha: number; fx?: BlitFx } = { alpha: 1.0 };
const _topGlowBlitOpts = { alpha: 0.28, back: true };
const _cornerBlitBackOpts = { alpha: 1.0, back: true };
const _cornerBlitUiOpts = { alpha: 1.0 };

/**
 * 计算 V2.2 真实可见区四角（`tl`/`tr`/`bl`/`br`）的宽高与左下角设计坐标（Cocos Y 轴向上），写入 `_cornerBox`。
 * - `tl`：贴左上，底缘安全钳制 `≥ PUZZLE_BAND.yMax - 20`；
 * - `tr`：贴右上肩部，主动避让微信胶囊（`CAPSULE_AVOID.yMin = 1214`）；
 * - `bl` / `br`：贴真实视口左下 / 右下底角，宽 `clamp(minSide * 0.28, 184, 224)`、高 `round(cw * 1.12)`。
 */
function writeCornerBox(
    anchor: MatDecorAnchor,
    x: number, y: number, w: number, h: number,
    fullViewport: boolean,
): { readonly cx: number; readonly cy: number; readonly cw: number; readonly ch: number } {
    const minSide = Math.min(w, h);
    if (anchor === 'bl' || anchor === 'br') {
        const cw = fullViewport
            ? Math.max(BOTTOM_CORNER_W.min, Math.min(BOTTOM_CORNER_W.max, Math.round(minSide * BOTTOM_CORNER_W.ratio)))
            : Math.max(24, Math.round(w * 0.30));
        const ch = Math.round(cw * 1.12);
        _cornerBox.cx = anchor === 'bl' ? x : (x + w) - cw;
        _cornerBox.cy = Math.round(y);
        _cornerBox.cw = cw;
        _cornerBox.ch = ch;
        return _cornerBox;
    }
    const cw = fullViewport
        ? Math.max(CORNER_TOP_W.min, Math.min(CORNER_TOP_W.max, Math.round(minSide * CORNER_TOP_W.ratio)))
        : Math.max(32, Math.round(w * 0.36));
    const ch = Math.round(cw * 0.75);
    const yTopFull = y + h;
    if (anchor === 'tl') {
        let cy = yTopFull - ch;
        if (fullViewport) {
            const minCy = PUZZLE_BAND.yMax - TOP_LEFT_PUZZLE_PAD;
            if (cy < minCy) cy = minCy;
        }
        _cornerBox.cx = x;
        _cornerBox.cy = Math.round(cy);
    } else {
        const yTop = fullViewport
            ? yTopFull - (DESIGN_H - CAPSULE_AVOID.yMin) + TOP_RIGHT_AVOID_PAD
            : yTopFull;
        _cornerBox.cx = (x + w) - cw;
        _cornerBox.cy = Math.round(yTop - ch);
    }
    _cornerBox.cw = cw;
    _cornerBox.ch = ch;
    return _cornerBox;
}

/** 缺图降级 Layer 1：无外框极淡通铺底纹（不画边框、虚线框、准星或回纹）。 */
function drawFallbackTileLayer(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number, y: number, w: number, h: number,
    s: number, back: boolean,
): void {
    const t = skin.tokens;
    const xMax = x + w;
    const yMax = y + h;
    const lw = Math.max(0.5, 0.9 * s);
    if (skin.pattern === 'studio-grid') {
        const step = 48 * s;
        const gridInk = withAlpha(t.slotDashed, 0.18);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 1; idx <= cols; idx += 1) {
            const gx = x + idx * step;
            builder.line(gx, y, gx, yMax, gridInk, lw, undefined, back);
        }
        for (let idx = 1; idx <= rows; idx += 1) {
            const gy = y + idx * step;
            builder.line(x, gy, xMax, gy, gridInk, lw, undefined, back);
        }
        return;
    }
    if (skin.pattern === 'sakura-linen') {
        const step = 36 * s;
        const warp = withAlpha(t.panelBorder, 0.20);
        const weft = withAlpha(t.slotDashed, 0.14);
        const cols = Math.floor((w - 1e-6) / step);
        const rows = Math.floor((h - 1e-6) / step);
        for (let idx = 1; idx <= cols; idx += 1) builder.line(x + idx * step, y, x + idx * step, yMax, warp, lw, undefined, back);
        for (let idx = 1; idx <= rows; idx += 1) builder.line(x, y + idx * step, xMax, y + idx * step, weft, lw, undefined, back);
        return;
    }
    // celadon-weave
    const band = 48 * s;
    const tint = withAlpha(t.panelBorder, 0.14);
    const lineInk = withAlpha(t.slotBorder, 0.16);
    const rows = Math.ceil((h - 1e-6) / band);
    const bandOpts = back ? { fill: tint, back: true } : { fill: tint };
    for (let row = 0; row < rows; row += 1) {
        const gy = y + row * band;
        if (row % 2 === 0) builder.rect(x, gy, w, Math.min(band, yMax - gy), bandOpts);
        if (row > 0) builder.line(x, gy, xMax, gy, lineInk, lw, undefined, back);
    }
}

/**
 * `[WXG-T-1446 / WXG-T-1453 / WXG-T-1472]` 台面垫桌面质感层（两层无框 + V2.1 4 槽真实可见区）。
 * - 默认暖纸（`pattern === 'none'`）：`fillBase !== true` 且底纹未就绪时零图元，金样零漂移。
 * - 一期三款付费垫：Layer 1 高白底纹走 `mulTintFx(skin.tokens.background)`（`alpha = 1.0`）；
 *   Layer 2 发射 4 枚 `tl`/`tr`/`wl`/`wr`（全部 `back: true`）。
 * - 二期预留款保持原程序化绘制以兼容爷爷条款。
 */
export function drawTableMatSurface(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number, y: number, w: number, h: number,
    back = false, fillBase = false, scale = 1, radius?: number,
    variant: TableMatVariant = DEFAULT_MAT_VARIANT,
): void {
    const t = skin.tokens;
    if (fillBase) {
        builder.rect(x, y, w, h, {
            fill: t.background,
            ...(radius !== undefined ? { radius } : {}),
            ...(back ? { back: true } : {}),
        });
    }
    if (w <= 0 || h <= 0) return;
    const pattern = skin.pattern;
    if (pattern === 'none') {
        const warmTile = tableMatTileTextureId(skin.id);
        if (warmTile !== null && menuBitmapReady(warmTile)) {
            const tileSize = Math.max(32, Math.round(TILE_BASE_SIZE * Math.max(0.1, scale)));
            const cols = Math.ceil((w - 1e-6) / tileSize);
            const rows = Math.ceil((h - 1e-6) / tileSize);
            const tileOpts = back ? _tileBlitBackOpts : _tileBlitUiOpts;
            tileOpts.alpha = 0.72;
            tileOpts.fx = undefined;
            for (let row = 0; row < rows; row += 1) {
                const ty = y + row * tileSize;
                for (let col = 0; col < cols; col += 1) {
                    builder.blit(warmTile, x + col * tileSize, ty, tileSize, tileSize, tileOpts);
                }
            }
        }
        return;
    }

    const s = Math.max(0.1, scale);
    const xMax = x + w;
    const yMax = y + h;
    const lw = Math.max(0.5, 1 * s);

    // 一期三款付费台面垫：V2.1 两层无框（高白底纹乘染 + 4 槽真实可见区）
    const spec = matVariantSpec(skin.id, variant);
    if (spec !== null) {
        const uiFx = uiTintFxForSkin(skin.id);
        if (menuBitmapReady(spec.tileId)) {
            const tileSize = Math.max(32, Math.round(TILE_BASE_SIZE * s));
            const cols = Math.ceil((w - 1e-6) / tileSize);
            const rows = Math.ceil((h - 1e-6) / tileSize);
            const tileOpts = back ? _tileBlitBackOpts : _tileBlitUiOpts;
            tileOpts.alpha = 1.0;
            tileOpts.fx = uiFx.matTile;
            for (let row = 0; row < rows; row += 1) {
                const ty = y + row * tileSize;
                for (let col = 0; col < cols; col += 1) {
                    builder.blit(spec.tileId, x + col * tileSize, ty, tileSize, tileSize, tileOpts);
                }
            }
        } else {
            drawFallbackTileLayer(builder, skin, x, y, w, h, s, back);
        }

        const fullViewport = back && w >= 600 && h >= 800;
        if (fullViewport && menuBitmapReady(TABLE_MAT_TEXTURES.ambientLightSoft)) {
            const glowW = Math.round(w * 0.72);
            const glowH = Math.round(h * 0.21);
            _topGlowBlitOpts.alpha = skin.id === 'cool-violet' ? 0.22 : skin.id === 'celadon-cloth' ? 0.34 : 0.30;
            builder.blit(
                TABLE_MAT_TEXTURES.ambientLightSoft,
                x - Math.round(w * 0.06),
                y + h - glowH,
                glowW,
                glowH,
                _topGlowBlitOpts,
            );
        }
        const cornerOpts = back ? _cornerBlitBackOpts : _cornerBlitUiOpts;
        for (let i = 0; i < spec.corners.length; i += 1) {
            const slot = spec.corners[i]!;
            if (!menuBitmapReady(slot.textureId)) continue;
            const box = writeCornerBox(slot.anchor, x, y, w, h, fullViewport);
            cornerOpts.alpha = slot.alpha;
            builder.blit(slot.textureId, box.cx, box.cy, box.cw, box.ch, cornerOpts);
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

    // 'gingham'（格纹棉麻浅垫）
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

/** `[WXG-T-1453 / WXG-T-1465]` 双端海报画芯统一绘制原语（默认暖纸零图元零印章；付费垫裁切画芯 + 左下角印章）。 */
export function drawTableMatPosterMat(
    builder: RenderModelBuilder,
    skin: BeadsSkin | undefined,
    x: number, y: number, w: number, h: number, scale: number, radius?: number,
    variant: TableMatVariant = DEFAULT_MAT_VARIANT,
): void {
    if (skin === undefined || skin.pattern === 'none') return;
    const spec = matVariantSpec(skin.id, variant);
    const hasReadyBitmap = spec !== null && (
        menuBitmapReady(spec.tileId) || spec.corners.some((c) => menuBitmapReady(c.textureId))
    );
    builder.clip(x, y, w, h);
    drawTableMatSurface(builder, skin, x, y, w, h, false, !hasReadyBitmap, scale, radius, variant);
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

/** 缩微桌面实景预览原语（零 clip/unclip、零裸 hex、零分配）。 */
export function drawTableMatPreviewSwatch(
    builder: RenderModelBuilder,
    skin: BeadsSkin,
    x: number, y: number, w: number, h: number,
    cardRadius: number, borderW: number,
    thinLw: number, medLw: number,
    shadowOff: number, _innerRadius: number,
    variant: TableMatVariant = DEFAULT_MAT_VARIANT,
): void {
    if (w <= 0 || h <= 0) return;
    const t = skin.tokens;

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

    const padX = Math.max(borderW, cardRadius * 0.35);
    const padY = Math.max(borderW, cardRadius * 0.35);
    const ix = x + padX;
    const iy = y + padY;
    const iw = w - padX * 2;
    const ih = h - padY * 2;
    if (iw <= 0 || ih <= 0) return;

    const tileId = tableMatTileTextureId(skin.id, variant);
    if (tileId !== null) {
        const uiFx = uiTintFxForSkin(skin.id);
        const isPaid = skin.id !== 'warm-paper';
        if (menuBitmapReady(tileId)) {
            const cw = iw / 2;
            _tileBlitUiOpts.alpha = isPaid ? 1.0 : 0.92;
            _tileBlitUiOpts.fx = isPaid ? uiFx.matTile : undefined;
            builder.blit(tileId, ix, iy, cw, ih, _tileBlitUiOpts);
            builder.blit(tileId, ix + cw, iy, cw, ih, _tileBlitUiOpts);
        }
        if (isPaid) {
            // 主题实景角饰（优先贴绘真实微缩 tl + br 对角景，内缩安全区零 clip；缺图回落柔和圆点）
            const spec = matVariantSpec(skin.id, variant);
            const tlId = spec?.corners[0]?.textureId;
            if (tlId !== undefined && menuBitmapReady(tlId)) {
                const cw = Math.max(16, Math.round(iw * 0.48));
                const ch = Math.max(12, Math.min(Math.round(cw * 0.75), Math.round(ih * 0.68)));
                _cornerBlitUiOpts.alpha = 0.92;
                builder.blit(tlId, ix + 2, iy + ih - ch - 2, cw, ch, _cornerBlitUiOpts);
            } else {
                const iconSize = Math.max(12, Math.round(Math.min(iw, ih) * 0.32));
                const ax = ix + Math.round(iw * 0.08);
                const ay = iy + ih - iconSize - Math.round(ih * 0.08);
                const r = iconSize * 0.42;
                builder.circle(ax + r, ay + r, r, { fill: withAlpha(uiFx.tokens.progressFillTint, 0.34) });
            }
            const brId = spec?.corners[3]?.textureId;
            if (brId !== undefined && menuBitmapReady(brId)) {
                const bw = Math.max(14, Math.round(iw * 0.30));
                const bh = Math.max(14, Math.min(Math.round(bw * 1.12), Math.round(ih * 0.58)));
                _cornerBlitUiOpts.alpha = 0.92;
                builder.blit(brId, ix + iw - bw - 2, iy + 2, bw, bh, _cornerBlitUiOpts);
            }
            // 底部迷你木框/托盘/进度条缩影
            const barW = Math.round(iw * 0.72);
            const barH = Math.max(8, Math.round(ih * 0.20));
            const bx = Math.round(ix + (iw - barW) * 0.5);
            const by = Math.round(iy + ih * 0.12);
            builder.rect(bx, by, barW, barH, { fill: uiFx.tokens.woodFrameTint, radius: barH * 0.35 });
            const wellH = Math.max(4, barH - 4);
            builder.rect(bx + 3, by + 2, barW - 6, wellH, { fill: uiFx.tokens.woodWellTint, radius: wellH * 0.4 });
            const fillW = Math.max(wellH, Math.round((barW - 8) * 0.62));
            builder.rect(bx + 4, by + 2.5, fillW, Math.max(3, wellH - 1), {
                fill: uiFx.tokens.progressFillTint,
                radius: Math.max(1.5, (wellH - 1) * 0.5),
            });
            // 右上微动呼吸角标（圆点 + 高光）
            const br = Math.max(4, Math.round(Math.min(iw, ih) * 0.08));
            const bcx = ix + iw - br - 4;
            const bcy = iy + ih - br - 4;
            builder.circle(bcx, bcy, br, {
                fill: uiFx.tokens.btnConfirmTint,
                stroke: withAlpha(t.panel, 0.9),
                lineWidth: 1,
            });
            builder.circle(bcx - br * 0.25, bcy + br * 0.25, Math.max(1.2, br * 0.28), {
                fill: uiFx.tokens.progressFillTint,
            });
        }
        return;
    }

    if (skin.pattern === 'none') return;

    drawReserveMatPreviewPattern(builder, skin, ix, iy, iw, ih, thinLw, medLw);
    builder.rect(x, y, w, h, { stroke: t.panelBorder, lineWidth: borderW, radius: cardRadius });
}
