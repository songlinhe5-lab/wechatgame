/**
 * `skins-content` 切片 2/4（[WXG-T-1403 · Wave F3b] spec §3.1）：珠面 / 台面垫 / 光效主题
 * 三类卡片与拥有态 resolver（原宿主 L238–675 搬入，仅排版压缩、零行为/几何/色值变化）。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引、⛔ 严禁反引 `../skins-content.js`；
 * tuning 直连 `../../config/tuning/<subfile>.js`（禁 barrel）。`drawTableMatTrayRaw` /
 * `drawVfxThemeTrayRaw` / `drawFourPreviewBeads` 升格为导出，由宿主注入确认页
 * `ConfirmPageDeps`（确认页内容腿拿到的 `content` 已随 `geo` 换算 ⇒ 必须走 Raw 腿，
 * 包装腿会二次换算，K-186）。
 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { BEAD_STYLE_PRICES_COINS, beadStyleHoleGauge, beadStyleLabel, isHolelessBeadStyle } from '../../config/tuning/bead-style.js';
import { CAMERA_ZOOM_MAX } from '../../config/tuning/board-camera.js';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { SKIN_PRICES_COINS } from '../../config/tuning/menu-meta.js';
import { UI_CONTAINER, VFX_THEME_PRICES_COINS } from '../../config/tuning/menu-shop-cat.js';
import { skinHallStyleIds } from '../../config/bead-styles/registry.js';
import { registeredSkins, type BeadsSkin } from '../../config/skins/registry.js';
import { registeredVfxThemes, type VfxTheme } from '../../config/vfx-themes.js';
import { drawFilledBead } from '../bead-render.js';
import { frameFont, frameLen, frameX, frameY, type ModalFrameGeometry } from '../modal-frame.js';
import { withAlpha } from '../palette.js';
import type { SettingsBox } from '../settings-content.js';
import { starPointsInto } from '../shape-utils.js';
import { UI_FONT, pressOffset } from '../ui-theme.js';
import {
    TEXT_SHADOW_DARK,
    WOOD_CONTENT_TEXT,
    drawTableMatSurface,
    drawWoodActionButton as drawSkinActionButton,
    drawWoodContentFrame as drawSkinContentFrame,
} from '../wood-controls.js';

/** `geo` 缺省的恒等几何帧（同宿主 `IDENTITY_GEO`，`scale === 1` ⇒ 恒等腿零漂移零分配）。 */
const IDENTITY_GEO: ModalFrameGeometry = Object.freeze({ cx: 0, cy: 0, x: 0, y: 0, w: 0, h: 0, scale: 1 });

/** 卡内节奏（三段布局：名称 / 2×2 四颗最大缩放尺寸预览珠 / 底部共用操作按钮）。 */
const CARD_PAD = 14;
const CARD_TITLE_H = 34;
const CARD_BTN_H = 48;
/** 与盘面最大缩放豆径一致（BEAD_CELL 30 × CAMERA_ZOOM_MAX 2.0 = 60 设计 px）。 */
const CARD_BEAD_SIZE = BEAD_CELL * CAMERA_ZOOM_MAX;
/** 2×2 预览网格间距（总宽 138 ≤ 内宽 216.5，总高 134 ≤ 中带 166）。 */
const CARD_BEAD_GAP_X = 18;
const CARD_BEAD_GAP_Y = 14;
/** 台面垫卡托盘高度 / 托盘内默认彩豆尺寸（设计 px）。 */
const TABLE_MAT_CARD_TRAY_H = 128;
const TABLE_MAT_CARD_BEAD = 24;
/**
 * 4 颗高对比固定色槽索引（1-based 查 `LEVELS_DATA.palette`，模块级零分配）：
 * 5 玫红 `#E84C3D` / 7 亮蓝 `#3D7BF5` / 1 奶白 `#FDF6E9` / 10 炭黑 `#33333D`。
 * 规避旧 `[0, 1, 2, 3]` 中 `0` 越下界落兜底炭黑且黄橙奶白明度扎堆的问题。
 */
const PREVIEW_COLOR_INDICES: readonly number[] = [5, 7, 1, 10];

/**
 * 拥有态查询（宿主注入：`BeadsShell` → `MetaState.ownsSkin`）。
 * 缺省全 `false` ⇒ 未买断态显示解锁价、⛔ 视图不自言「已拥有」（同位图腿的保守口径）。
 */
let _skinOwned: (skinId: string) => boolean = () => false;
export function setSkinOwnedResolver(fn?: (skinId: string) => boolean): void {
    _skinOwned = fn ?? (() => false);
}

/** `[WXG-T-1331]` 台面垫拥有态查询（独立槽位，不影响 `setSkinOwnedResolver`）。 */
let _tableMatOwned: (skinId: string) => boolean = () => false;
export function setTableMatOwnedResolver(fn?: (skinId: string) => boolean): void {
    _tableMatOwned = fn ?? (() => false);
}

/** `[WXG-T-1357]` 光效托盘拥有态查询（独立槽位，不影响另两槽）。 */
let _vfxThemeOwned: (vfxThemeId: string) => boolean = () => false;
export function setVfxThemeOwnedResolver(fn?: (vfxThemeId: string) => boolean): void {
    _vfxThemeOwned = fn ?? (() => false);
}

/** `[WXG-T-1357]` 光效托盘卡按钮文案四态（同珠面/台面垫口径，价目读 `VFX_THEME_PRICES_COINS`）。 */
function vfxThemeStatusText(theme: VfxTheme, currentVfxThemeId: string): string {
    if (theme.id === currentVfxThemeId) return '穿戴中';
    if (_vfxThemeOwned(theme.id)) return '穿戴';
    const price = VFX_THEME_PRICES_COINS[theme.id];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/** 台面垫卡按钮文案四态（同珠面卡口径，价目读 `SKIN_PRICES_COINS`）。 */
function tableMatStatusText(skin: BeadsSkin, currentSkinId: string): string {
    if (skin.id === currentSkinId) return '穿戴中';
    if (_tableMatOwned(skin.id)) return '穿戴';
    const price = SKIN_PRICES_COINS[skin.id];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/** `[WXG-T-1446]` 台面垫微缩桌面预览（铺满真实质感纹理 + 中央迷你作品 + 底部木托盘剪影；
 * 与隔壁「光效托盘」2×2 托盘明确区隔，零裸 hex）。入参为已按 `geo` 换算后的屏幕坐标与尺寸。 */
export function drawTableMatTrayRaw(
    builder: RenderModelBuilder, x: number, y: number, sw: number, sh: number,
    skin: BeadsSkin, beadStyleId: string, beadSizePx: number, geo: ModalFrameGeometry,
): void {
    const tokens = skin.tokens;
    const cardRadius = frameLen(geo, UI_CONTAINER.radiusCard);
    const clipPad = frameLen(geo, 3);
    const patScale = sh / 360;
    // 1. 桌面基底 + 专属程序化纹理（clip 在预览框内，避免纹理线溢出圆角边界）
    builder.rect(x, y, sw, sh, {
        fill: tokens.background,
        stroke: tokens.panelBorder,
        lineWidth: frameLen(geo, 3),
        radius: cardRadius,
    });
    if (skin.pattern !== 'none') {
        builder.clip(x + clipPad, y + clipPad, Math.max(1, sw - clipPad * 2), Math.max(1, sh - clipPad * 2));
        drawTableMatSurface(builder, skin, x + clipPad, y + clipPad, Math.max(1, sw - clipPad * 2), Math.max(1, sh - clipPad * 2), false, false, patScale);
        builder.unclip();
    }
    // 重描外框确保圆角边框清爽盖住纹理端头
    builder.rect(x, y, sw, sh, {
        stroke: tokens.panelBorder,
        lineWidth: frameLen(geo, 3),
        radius: cardRadius,
    });
    // 2. 中央微缩拼豆板（保留 tokens.slot / slotBorder 契约，让玩家看到珠子坐在这张桌垫上的对比）
    const miniGap = frameLen(geo, 2);
    const miniBead = Math.max(frameLen(geo, 10), Math.min(beadSizePx * 0.72, (sh * 0.44 - miniGap * 2) / 3));
    const boardPad = frameLen(geo, 5);
    const boardW = miniBead * 3 + miniGap * 2 + boardPad * 2;
    const boardH = miniBead * 2 + miniGap + boardPad * 2;
    const boardX = x + (sw - boardW) / 2;
    const boardY = y + sh * 0.34;
    builder.rect(boardX, boardY, boardW, boardH, {
        fill: tokens.slot,
        stroke: tokens.slotBorder,
        lineWidth: frameLen(geo, 1.5),
        radius: frameLen(geo, 8),
    });
    const maskGauge = beadStyleHoleGauge(beadStyleId);
    const hideHole = isHolelessBeadStyle(beadStyleId);
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 3; c += 1) {
            const colorIdx = ((r * 3 + c) % PREVIEW_COLOR_INDICES.length);
            drawFilledBead(
                builder,
                boardX + boardPad + miniBead / 2 + c * (miniBead + miniGap),
                boardY + boardPad + miniBead / 2 + r * (miniBead + miniGap),
                PREVIEW_COLOR_INDICES[colorIdx]!,
                { size: miniBead, styleId: beadStyleId, maskGauge, hideHole },
            );
        }
    }
    // 3. 底部极简木托盘剪影条（锚定“上方是整张桌面，下方是托盘”）
    const trayW = sw * 0.72;
    const trayH = Math.max(frameLen(geo, 10), sh * 0.14);
    const trayX = x + (sw - trayW) / 2;
    const trayY = y + frameLen(geo, 10);
    builder.rect(trayX, trayY, trayW, trayH, {
        fill: tokens.woodFace,
        stroke: tokens.woodEdge,
        lineWidth: frameLen(geo, 1.5),
        radius: frameLen(geo, 6),
    });
}

function drawTableMatTray(
    builder: RenderModelBuilder, cx: number, cy: number, w: number, h: number,
    skin: BeadsSkin, beadStyleId: string, beadSize: number, geo: ModalFrameGeometry,
): void {
    const sw = frameLen(geo, w);
    const sh = frameLen(geo, h);
    drawTableMatTrayRaw(builder, frameX(geo, cx) - sw / 2, frameY(geo, cy) - sh / 2, sw, sh,
        skin, beadStyleId, frameLen(geo, beadSize), geo);
}

/** 画一张台面垫卡（与珠面卡同卡槽几何：名称 + 低饱和色板托盘 + 底部状态钮）。 */
export function drawTableMatCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    skinIndex: number,
    currentSkinId: string,
    beadStyleId: string,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const skin = registeredSkins()[skinIndex];
    if (!skin) return;
    const equipped = skin.id === currentSkinId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    drawSkinContentFrame(builder, frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h), equipped);

    builder.text(frameX(geo, card.x + card.w / 2), frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy), skin.label, {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.body), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    const midTop = top - CARD_PAD - CARD_TITLE_H;
    const midBottom = card.y + CARD_PAD + CARD_BTN_H;
    const trayW = card.w - CARD_PAD * 2;
    const trayH = Math.min(TABLE_MAT_CARD_TRAY_H, midTop - midBottom - 8);
    drawTableMatTray(builder, card.x + card.w / 2, (midTop + midBottom) / 2 + dy, trayW, trayH,
        skin, beadStyleId, TABLE_MAT_CARD_BEAD, geo);

    drawSkinActionButton(builder, frameX(geo, card.x + CARD_PAD), frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2), frameLen(geo, CARD_BTN_H),
        tableMatStatusText(skin, currentSkinId), frameFont(geo, UI_FONT.label),
        'confirm', equipped, pressed, reduceMotion);
}

/** `[WXG-T-1357]` 菱形微星写槽（4 角星 = 8 顶点 = 16 浮点，模块级复用零分配）。 */
const VFX_SPARK_POINTS: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
/** `[WXG-T-1447]` 樱花椭圆瓣写槽（8 顶点 = 16 浮点，模块级复用零分配）。 */
const VFX_PETAL_POINTS: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const VFX_PETAL_VERTS = 8;

function writeVfxPetalInto(out: number[], cx: number, cy: number, rx: number, ry: number, angleRad: number): void {
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    for (let i = 0; i < VFX_PETAL_VERTS; i += 1) {
        const theta = (i * Math.PI * 2) / VFX_PETAL_VERTS;
        const lx = Math.cos(theta) * rx;
        const ly = Math.sin(theta) * ry;
        out[i * 2] = cx + lx * cosA - ly * sinA;
        out[i * 2 + 1] = cy + lx * sinA + ly * cosA;
    }
}

/**
 * `[WXG-T-1357]` 程序化双层迷你光效托盘预览（0 PNG）：出彩外框 + 哑光素底内槽 +
 * 2×2 深墨细槽环（`alpha 0.28`）+ 2 颗默认预览彩豆 + 右上角按 `impactStyle` 绘制主题微标。
 * 入参为已按 `geo` 换算后的屏幕坐标与尺寸（热路径零分配，零裸 hex）。
 */
export function drawVfxThemeTrayRaw(
    builder: RenderModelBuilder, x: number, y: number, sw: number, sh: number,
    theme: VfxTheme, beadStyleId: string, beadSizePx: number, geo: ModalFrameGeometry,
): void {
    const pad = frameLen(geo, 10);
    const gap = frameLen(geo, 6);
    const innerX = x + pad;
    const innerY = y + pad;
    const innerW = sw - pad * 2;
    const innerH = sh - pad * 2;
    builder.rect(x, y, sw, sh, {
        fill: theme.trayOuterFrame, stroke: theme.trayOuterBorder,
        lineWidth: frameLen(geo, 3), radius: frameLen(geo, UI_CONTAINER.radiusCard),
    });
    builder.rect(innerX, innerY, innerW, innerH, {
        fill: theme.trayInnerWell, stroke: theme.trayOuterBorder,
        lineWidth: frameLen(geo, 2), radius: frameLen(geo, 12),
    });
    const cellW = (innerW - gap) / 2;
    const cellH = (innerH - gap) / 2;
    const ringR = Math.min(cellW, cellH) * 0.34;
    const ringStroke = withAlpha(theme.traySlotRing, 0.28);
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
            const cellX = innerX + c * (cellW + gap);
            const cellY = innerY + (1 - r) * (cellH + gap);
            builder.circle(cellX + cellW / 2, cellY + cellH / 2, ringR, {
                stroke: ringStroke,
                lineWidth: frameLen(geo, 1.5),
            });
            if ((r === 0 && c === 0) || (r === 1 && c === 1)) {
                drawFilledBead(builder, cellX + cellW / 2, cellY + cellH / 2,
                    r === 0 ? PREVIEW_COLOR_INDICES[0]! : PREVIEW_COLOR_INDICES[1]!, {
                        size: beadSizePx,
                        styleId: beadStyleId,
                        maskGauge: beadStyleHoleGauge(beadStyleId),
                        hideHole: isHolelessBeadStyle(beadStyleId),
                    });
            }
        }
    }
    const sparkR = Math.max(frameLen(geo, 5), Math.min(sw, sh) * 0.09);
    const sx = x + sw - pad - sparkR;
    const sy = y + sh - pad - sparkR;
    if (theme.impactStyle === 'amber-bloom') {
        builder.circle(sx, sy, sparkR, { fill: withAlpha(theme.vfxGlow, 0.55) });
        builder.circle(sx, sy, sparkR * 0.52, { fill: theme.vfxAccent });
    } else if (theme.impactStyle === 'sakura-petal') {
        writeVfxPetalInto(VFX_PETAL_POINTS, sx, sy, sparkR * 1.05, sparkR * 0.58, 0.65);
        builder.polygon(VFX_PETAL_POINTS, { fill: theme.vfxAccent }, 16);
    } else if (theme.impactStyle === 'water-ripple') {
        builder.circle(sx, sy, sparkR, {
            stroke: withAlpha(theme.vfxAccent, 0.85),
            lineWidth: Math.max(1, frameLen(geo, 1.5)),
        });
        builder.circle(sx, sy, sparkR * 0.54, {
            stroke: withAlpha(theme.vfxGlow, 0.9),
            lineWidth: Math.max(1, frameLen(geo, 1.5)),
        });
    } else {
        starPointsInto(VFX_SPARK_POINTS, sx, sy, sparkR, 4, 45);
        builder.polygon(VFX_SPARK_POINTS, { fill: theme.vfxAccent }, 16);
    }
}

function drawVfxThemeTray(
    builder: RenderModelBuilder, cx: number, cy: number, w: number, h: number,
    theme: VfxTheme, beadStyleId: string, beadSize: number, geo: ModalFrameGeometry,
): void {
    const sw = frameLen(geo, w);
    const sh = frameLen(geo, h);
    drawVfxThemeTrayRaw(builder, frameX(geo, cx) - sw / 2, frameY(geo, cy) - sh / 2, sw, sh,
        theme, beadStyleId, frameLen(geo, beadSize), geo);
}

/** `[WXG-T-1357]` 画一张光效托盘卡（与台面垫卡同卡槽几何：名称 + 程序化迷你托盘 + 底部状态钮）。 */
export function drawVfxThemeCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    themeIndex: number,
    currentVfxThemeId: string,
    beadStyleId: string,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const theme = registeredVfxThemes()[themeIndex];
    if (!theme) return;
    const equipped = theme.id === currentVfxThemeId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    drawSkinContentFrame(builder, frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h), equipped);

    builder.text(frameX(geo, card.x + card.w / 2), frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy), theme.label, {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.body), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    const midTop = top - CARD_PAD - CARD_TITLE_H;
    const midBottom = card.y + CARD_PAD + CARD_BTN_H;
    const trayW = card.w - CARD_PAD * 2;
    const trayH = Math.min(TABLE_MAT_CARD_TRAY_H, midTop - midBottom - 8);
    drawVfxThemeTray(builder, card.x + card.w / 2, (midTop + midBottom) / 2 + dy, trayW, trayH,
        theme, beadStyleId, TABLE_MAT_CARD_BEAD, geo);

    drawSkinActionButton(builder, frameX(geo, card.x + CARD_PAD), frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2), frameLen(geo, CARD_BTN_H),
        vfxThemeStatusText(theme, currentVfxThemeId), frameFont(geo, UI_FONT.label),
        'confirm', equipped, pressed, reduceMotion);
}

/**
 * 状态按钮文案四态（ux v1.58 §3.8）：`穿戴中` / `穿戴` / `解锁 {价}` / `不可购买`。
 */
function statusText(styleId: string, currentStyleId: string): string {
    if (styleId === currentStyleId) return '穿戴中';
    if (_skinOwned(styleId)) return '穿戴';
    const price = BEAD_STYLE_PRICES_COINS[styleId];
    return price === undefined ? '不可购买' : `解锁 ${price}`;
}

/**
 * 在 `(cx, cy)` 水平居中绘制单行并排 4 颗不同颜色、同豆面风格的放大珠子。
 */
export function drawFourPreviewBeads(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    beadSize: number,
    beadGap: number,
    styleId: string,
): void {
    const totalW = PREVIEW_COLOR_INDICES.length * beadSize + (PREVIEW_COLOR_INDICES.length - 1) * beadGap;
    const startX = cx - totalW / 2 + beadSize / 2;
    for (let i = 0; i < PREVIEW_COLOR_INDICES.length; i++) {
        drawFilledBead(builder, startX + i * (beadSize + beadGap), cy, PREVIEW_COLOR_INDICES[i]!, {
            size: beadSize,
            styleId,
            maskGauge: beadStyleHoleGauge(styleId),
            hideHole: isHolelessBeadStyle(styleId),
        });
    }
}

/**
 * 在 `(cx, cy)` 居中绘制 2×2 四颗高对比、同豆面风格的最大缩放预览珠（Cocos Y 轴向上）。
 */
export function drawFourPreviewBeads2x2(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    beadSize: number,
    gapX: number,
    gapY: number,
    styleId: string,
): void {
    const dx = (beadSize + gapX) / 2;
    const dy = (beadSize + gapY) / 2;
    const maskGauge = beadStyleHoleGauge(styleId);
    const hideHole = isHolelessBeadStyle(styleId);
    for (let i = 0; i < PREVIEW_COLOR_INDICES.length; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = cx + (col === 0 ? -dx : dx);
        const y = cy + (row === 0 ? dy : -dy);
        drawFilledBead(builder, x, y, PREVIEW_COLOR_INDICES[i]!, {
            size: beadSize,
            styleId,
            maskGauge,
            hideHole,
        });
    }
}

/**
 * 画一张珠面卡（`card` 来自 `skinCardBoxes`，与热区同一盒子）。
 * `[WXG-T-1220]` `card` 为**静止态设计坐标**；传入动效帧 `geo` ⇒ 落笔前全点经 `frame*`
 * 同比换算（K-186）；缺省恒等帧 ⇒ 命令流与旧实现逐字一致。
 */
export function drawSkinCard(
    builder: RenderModelBuilder,
    card: SettingsBox,
    styleIndex: number,
    currentStyleId: string,
    pressed: boolean,
    reduceMotion: boolean,
    geo: ModalFrameGeometry = IDENTITY_GEO,
): void {
    const styleId = skinHallStyleIds()[styleIndex];
    if (!styleId) return;
    const equipped = styleId === currentStyleId;
    const dy = pressOffset(pressed, reduceMotion);
    const top = card.y + card.h;

    // 共用带黄色边框内容背景框
    drawSkinContentFrame(builder, frameX(geo, card.x), frameY(geo, card.y + dy),
        frameLen(geo, card.w), frameLen(geo, card.h), equipped);

    // 1. 顶部居中：珠面名称
    builder.text(frameX(geo, card.x + card.w / 2), frameY(geo, top - CARD_PAD - CARD_TITLE_H / 2 + dy), beadStyleLabel(styleId), {
        fill: WOOD_CONTENT_TEXT, font: frameFont(geo, UI_FONT.body), align: 'center', baseline: 'middle',
        shadow: { color: TEXT_SHADOW_DARK, offsetX: 0, offsetY: -2, blur: 2 },
    });

    // 2. 中间居中：2×2 四颗高对比最大缩放尺寸（60px）预览珠
    const midTop = top - CARD_PAD - CARD_TITLE_H;
    const midBottom = card.y + CARD_PAD + CARD_BTN_H;
    drawFourPreviewBeads2x2(builder, frameX(geo, card.x + card.w / 2), frameY(geo, (midTop + midBottom) / 2 + dy),
        frameLen(geo, CARD_BEAD_SIZE), frameLen(geo, CARD_BEAD_GAP_X), frameLen(geo, CARD_BEAD_GAP_Y), styleId);

    // 3. 底部共用操作按钮（穿戴中 = Normal + 程序化黄色 Highlight 态）
    drawSkinActionButton(builder, frameX(geo, card.x + CARD_PAD), frameY(geo, card.y + CARD_PAD + dy),
        frameLen(geo, card.w - CARD_PAD * 2), frameLen(geo, CARD_BTN_H),
        statusText(styleId, currentStyleId), frameFont(geo, UI_FONT.label),
        'confirm', equipped, pressed, reduceMotion);
}
