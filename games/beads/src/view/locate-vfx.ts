/**
 * `[WXG-T-1359 · beads-v4-play-locate-and-guide-ui spec §2.2]` 对局侧表现件（纯绘制）：
 * 主动寻珠独立三拍时间轴的 4 矩形抠窗暗罩 / 飞萤 / 屏外方向徽章 / 残局多点暖晕 /
 * 局内首次引导轻气泡 / 学徒阶暂停能力摘要。零状态、热路径零分配（仅复用模块级
 * `Float32Array(6)` 指针缓冲），颜色一律取 `palette.ts`（⛔ 裸 hex）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W, PUZZLE_BAND, TRAY_BAND } from '../config/tuning/layout.js';
import { LOCATE_ACTIVE_FIREFLY_MAX_MS, LOCATE_ACTIVE_FIREFLY_MIN_MS, LOCATE_CUTOUT_MAX_ALPHA, LOCATE_CUTOUT_SCALE } from '../config/tuning/motion-flight.js';
import { HINT_STYLE_TIER, IDLE_HINT_STYLES, type HintStyleTier } from '../config/tuning/motion-hint.js';
import { MENU_TEXTURES } from '../config/tuning/menu-textures.js';
import { WOOD_CONTROL_INK } from '../config/wood-palette.js';

import { drawGhostSymbol } from './bead-render.js';
import { BEAD_CARD } from '../config/tuning/bead-style.js';
import { menuBitmapReady } from './bitmap-ready.js';
import { VFX_WARM_WHITE, endpointOf, withAlpha, type BeadInks, type BeadsPalette } from './palette.js';
import { UI_FONT } from './ui-theme.js';
import { uiTintFxForSkin } from './ui-tint-fx.js';
import { estimateLabelWidth } from './wood-controls.js';

/**
 * `[WXG-T-1446 · 调试屏蔽开关]` 局内提示效果总开关表（全部默认 `false` 暂时屏蔽，供逐项开启调试优化确认）。
 * 改任一项为 `true` 即可单独打开对应提示效果；不要删逻辑代码。
 */
export const HINT_EFFECT_FLAGS = {
    /** 1. 主动寻珠：4 矩形抠窗暗罩（`locatePulseSource === 1`, 120–780ms） */
    activeCutout: false,
    /** 2. 主动寻珠：飞萤从左侧寻豆钮飞向目标格 */
    activeFirefly: false,
    /** 3. 主动/空闲寻珠：三层夹心收拢环（`hold <= 0 && p > 0`） */
    activeConvergeRing: false,
    /** 4. 寻珠驻留锁框（1.2s 三层同心环定格） */
    holdLockRing: false,
    /** 5. E3 空落点提示：中心钉板空心圆孔呼吸虚影 + 色盲微符号（`kind === 1`） */
    emptyHoleGhost: false,
    /** 6. E3 挡路豆提示：圆弧虚线框 + 格顶双折符 `⌃⌃`（`kind === 2`） */
    blockerCarets: true,
    /** 7. Smart 轻细环（`locatePulseSource === 3`, 320ms 轻闪） */
    smartRing: false,
    /** 8. E5 单色齐备末珠 1.4× 柔光扩环 */
    colorCompleteRing: true,
    /** 9. 闲置提示蓝环（盘面错位珠 / 空格 / 托盘组首槽 3 处） */
    idleHintRing: true,
    /** 10. 挡路槽格角直角框（学徒阶梯延时后弱显：盘面目标色被异色珠占据） */
    trayBlockCueRing: true,
    /** 11. 选中色可落空格目标环（学徒阶梯延时后亮出所有可落空洞，暖金同心圆角方光环） */
    focusTargetRing: true,
} as const;

/**
 * `[WXG-T-1424 · 裁定 B]` 圆形描边环外缘钳位：`builder.circle` 的 `r` 为中线半径，
 * 外缘 = `r + lineWidth / 2` ⇒ 要求外缘 ≤ `gridPitch / 2 − 1`（相邻格留 2px 槽隙）。
 */
export function ringFitRadius(desired: number, lineWidth: number, gridPitch: number): number {
    const maxSize = gridPitch - lineWidth - 2;
    const diameter = desired * 2;
    return (maxSize > 0 && diameter > maxSize ? maxSize : diameter) / 2;
}

/** `[WXG-T-1434]` 圆上均布短弧段虚线圆框（零分配；寻珠挡路豆与托盘挡路态共用）。 */
export function drawDashedRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    r: number,
    stroke: string,
    lineWidth: number,
    dashCount: number,
): void {
    if (!(r > 0) || !(dashCount > 0)) return;
    const step = (Math.PI * 2) / dashCount;
    for (let i = 0; i < dashCount; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.58;
        builder.line(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, stroke, lineWidth);
    }
}

/**
 * `[WXG-T-1446 · #10 挡路槽弱提示]` 贴合目标**格角**的 4 个极短 L 形直角框（不圈圆角珠面，
 * 与 `#6/#9/#11` 的圆角方光环形状彻底区隔，表达「底槽归属当前选中色、但上方被异色珠占住」）。
 * 零分配，仅 8 条 `builder.line`。
 */
export function drawSlotCornerBrackets(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    gridPitch: number,
    stroke: string,
    lineWidth: number = 2.0,
): void {
    const half = gridPitch / 2 - 1.2;
    if (half <= 2) return;
    const arm = Math.max(4, Math.min(7.5, gridPitch * 0.24));
    const x0 = cx - half;
    const x1 = cx + half;
    const y0 = cy - half;
    const y1 = cy + half;
    builder.line(x0, y0, x0 + arm, y0, stroke, lineWidth);
    builder.line(x0, y0, x0, y0 + arm, stroke, lineWidth);
    builder.line(x1, y0, x1 - arm, y0, stroke, lineWidth);
    builder.line(x1, y0, x1, y0 + arm, stroke, lineWidth);
    builder.line(x0, y1, x0 + arm, y1, stroke, lineWidth);
    builder.line(x0, y1, x0, y1 - arm, stroke, lineWidth);
    builder.line(x1, y1, x1 - arm, y1, stroke, lineWidth);
    builder.line(x1, y1, x1, y1 - arm, stroke, lineWidth);
}

/** 三角波呼吸（与 `shared.ts::breathe` 同式；本切片独立实现，避免循环依赖）。 */
function ringBreathe(clock: number, period: number, lo: number, hi: number): number {
    const p = (clock % period) / period;
    const tri = p < 0.5 ? p * 2 : 2 - p * 2;
    return lo + (hi - lo) * tri;
}

/**
 * `[WXG-T-1446]` 闲置提示光环（**贴合圆角方珠轮廓**，不用圆形）：
 * - 按 `BEAD_CARD.radius` 描圆角矩形，完全包住珠子外缘、露出完整珠形与中心孔。
 * - 外层柔白光晕（`palette.panel`）+ 亮引导蓝主框（`palette.hintBlue`）+ 同形闪烁外扩脉冲环（≤3Hz，D1 退静态）。
 * - 外扩尺寸按 `gridPitch` 钳位（保留相邻格槽隙，不遮挡邻珠）。
 */
export function drawIdleHintRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    size: number,
    _palette: BeadsPalette,
    clock: number,
    reduce: boolean,
    tier: HintStyleTier = HINT_STYLE_TIER,
    gridPitch: number = size,
): void {
    if (!HINT_EFFECT_FLAGS.idleHintRing) return;
    const style = IDLE_HINT_STYLES[tier];
    const b = reduce ? style.alphaStatic : ringBreathe(clock, style.periodMs, style.alphaMin, style.alphaMax);
    // `[WXG-T-1446]` 严格同心贴合实际珠面轮廓（珠体占格径约 26/30 = 0.867，珠角半径 = beadSize * BEAD_CARD.radius）：
    // 外扩偏移 = strokeW/2 ⇒ 描边内缘 0px 贴紧四边；同心圆角半径 = beadR + offset ⇒ 四角零裁切零悬空。
    const beadSize = size * (26 / 30);
    const beadR = beadSize * BEAD_CARD.radius;
    const glowInk = WOOD_CONTROL_INK.goldAccent;

    // 1. 外层柔白闪烁发光衬 + 主亮暖金轮廓环：
    //    `builder.rect` 描边居中 ⇒ 外缘 = size + lineWidth，故中心线必须扣除 lineWidth，
    //    确保常态下相邻格零重叠（留出 1px 槽隙），仅外扩脉冲允许轻微溢出。
    const mainW = Math.min(style.mainLineWidth, Math.max(1.2, (gridPitch - beadSize) * 0.52));
    const maxMainSize = Math.max(beadSize * 0.96, gridPitch - 1 - mainW);
    const mainSize = Math.min(beadSize + mainW, maxMainSize);
    const mainOffset = (mainSize - beadSize) / 2;
    const mainR = Math.max(1, beadR + mainOffset);
    const mainHalf = mainSize / 2;

    const haloW = Math.min(style.haloLineWidth, mainW + 1.8);
    const maxHaloSize = Math.max(beadSize * 0.94, gridPitch - 1 - haloW);
    const haloSize = Math.min(beadSize + haloW, maxHaloSize);
    const haloOffset = (haloSize - beadSize) / 2;
    const haloR = Math.max(1, beadR + haloOffset);
    const haloHalf = haloSize / 2;

    builder.rect(cx - haloHalf, cy - haloHalf, haloSize, haloSize, {
        stroke: withAlpha(VFX_WARM_WHITE, style.haloAlphaScale * b),
        lineWidth: haloW,
        radius: haloR,
    });
    // 2. 主亮暖金轮廓环（内缘精准吻合圆角方珠外轮廓）
    builder.rect(cx - mainHalf, cy - mainHalf, mainSize, mainSize, {
        stroke: withAlpha(glowInk, b),
        lineWidth: mainW,
        radius: mainR,
    });
    // 3. 同形外扩闪烁脉冲环（暖金单向淡出，允许轻微溢出格界）
    if (style.pulseEnabled && !reduce) {
        const p = (((clock % style.pulsePeriodMs) + style.pulsePeriodMs) % style.pulsePeriodMs) / style.pulsePeriodMs;
        const ease = 1 - (1 - p) * (1 - p);
        const expandMax = Math.max(2.5, size * style.pulseExpand);
        const pSize = Math.min(mainSize + expandMax * ease, Math.max(mainSize, gridPitch + 1.2));
        const pHalf = pSize / 2;
        const pR = Math.max(1, beadR + (pSize - beadSize) / 2);
        builder.rect(cx - pHalf, cy - pHalf, pSize, pSize, {
            stroke: withAlpha(glowInk, style.pulseAlphaMax * (1 - p)),
            lineWidth: style.pulseLineWidth,
            radius: pR,
        });
    }
}

/** 屏外方向徽章外缘指针顶点缓冲（模块级复用 ⇒ 零分配）。 */
const offscreenBadgePointer = new Float32Array(6);

/** 屏外方向徽章圆径（设计 px）与目标色圆点半径。 */
const OFFSCREEN_BADGE_RADIUS = 22;
const OFFSCREEN_BADGE_DOT_RADIUS = 8;
/** `[WXG-T-1424 · #13]` 局内引导泡 9-slice 规格：`play_hint_bubble_9s@2x.png`（444×144，inset 36/24 ⇒ 端帽源 px 72/48）。 */
const GUIDE_BUBBLE_MIN_W = 220;
const GUIDE_BUBBLE_MAX_W = 620;
const GUIDE_BUBBLE_PAD_X = 72;
const GUIDE_BUBBLE_H = 72;
const GUIDE_LINE_OFFSET = 18;

/** 单行超宽时末尾省略号截断（仅超长文案帧调用；正常 ≤16 字零调用）。 */
function fitGuideLine(text: string, font: string, maxW: number): string {
    if (estimateLabelWidth(text, font) <= maxW) return text;
    let end = text.length;
    while (end > 1 && estimateLabelWidth(text.slice(0, end) + '…', font) > maxW) end--;
    return text.slice(0, end) + '…';
}

/** 局内首次引导 6 条短句（`IN_RUN_GUIDE_IDS` `0..5` 逐位对应；≤16 字、温润无店猫元素）。 */
const IN_RUN_GUIDE_COPY: readonly string[] = Object.freeze([
    '连点同色槽，一口气批量归位！',
    '双指缩放/拖动，细看大图更轻松',
    '托盘满啦，先移开这颗腾个洞',
    '手速连成心流，高阶还会奖时间！',
    '冻住时间救急，不影响3★',
    '一键清槽救急，不影响3★',
]);

/**
 * `[WXG-T-1359 · spec §2.2]` 主动寻珠 4 矩形抠窗暗罩：仅在 `PUZZLE_BAND` 内用 4 块
 * `builder.rect` 围出透明抠窗（边长 = `cellPx × LOCATE_CUTOUT_SCALE`，跟相机实算目标点），
 * 暗罩 α 上限钳 `LOCATE_CUTOUT_MAX_ALPHA`（0.15）。
 */
export function drawLocateCutoutOverlay(
    builder: RenderModelBuilder,
    targetX: number,
    targetY: number,
    cellPx: number,
    alpha: number,
    palette: BeadsPalette,
): void {
    if (!(cellPx > 0) || !(alpha > 0)) return;
    const a = Math.min(LOCATE_CUTOUT_MAX_ALPHA, alpha);
    if (a <= 0) return;
    const half = (cellPx * LOCATE_CUTOUT_SCALE) / 2;
    const cutL = Math.max(0, Math.min(DESIGN_W, targetX - half));
    const cutR = Math.max(0, Math.min(DESIGN_W, targetX + half));
    const cutB = Math.max(PUZZLE_BAND.yMin, Math.min(PUZZLE_BAND.yMax, targetY - half));
    const cutT = Math.max(PUZZLE_BAND.yMin, Math.min(PUZZLE_BAND.yMax, targetY + half));
    const bandH = PUZZLE_BAND.yMax - PUZZLE_BAND.yMin;
    const fill = withAlpha(palette.shadowInk, a);
    if (cutL > 0) builder.rect(0, PUZZLE_BAND.yMin, cutL, bandH, { fill });
    if (cutR < DESIGN_W) builder.rect(cutR, PUZZLE_BAND.yMin, DESIGN_W - cutR, bandH, { fill });
    if (cutT < PUZZLE_BAND.yMax) {
        builder.rect(cutL, cutT, cutR - cutL, PUZZLE_BAND.yMax - cutT, { fill });
    }
    if (cutB > PUZZLE_BAND.yMin) {
        builder.rect(cutL, PUZZLE_BAND.yMin, cutR - cutL, cutB - PUZZLE_BAND.yMin, { fill });
    }
    // `[2026-12-26 轻量收口 #4]` 1.30× 抠窗洞口叠 2px 引导蓝细框（与三层夹心环统一 hintBlue 语义，不混暖金）。
    builder.rect(cutL, cutB, cutR - cutL, cutT - cutB, {
        stroke: withAlpha(palette.hintBlue, Math.min(1, a * 4)),
        lineWidth: 2,
        radius: 8,
    });
}

/**
 * `[WXG-T-1359 · spec §2.2]` 主动寻珠飞萤：5 颗等距渐小暖白尾点（`palette.panel` 主体 +
 * `palette.hintBlue` 外晕）沿二次贝塞尔短弧从起点飞向目标。飞行时长 = `clamp(dist / 2.0,
 * 220, 320)` ms；`reduceMotion` 直接早退（D1 全静退）。零数组/对象分配（只发 builder 命令）。
 */
export function drawLocateFirefly(
    builder: RenderModelBuilder,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    elapsedMs: number,
    palette: BeadsPalette,
    reduceMotion: boolean,
): void {
    if (reduceMotion || !(elapsedMs > 0)) return;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    const duration = Math.min(
        LOCATE_ACTIVE_FIREFLY_MAX_MS,
        Math.max(LOCATE_ACTIVE_FIREFLY_MIN_MS, dist / 2.0),
    );
    if (elapsedMs >= duration) return;
    const p = elapsedMs / duration;
    // 短弧控制点：中点沿垂直方向拱起（零分配标量）。
    const arc = Math.min(90, dist * 0.22);
    const inv = dist > 0 ? 1 / dist : 0;
    const nx = -dy * inv;
    const ny = dx * inv;
    const ctrlX = (fromX + toX) / 2 + nx * arc;
    const ctrlY = (fromY + toY) / 2 + ny * arc;
    const TAIL = 5;
    const lag = 0.09;
    for (let k = 0; k < TAIL; k++) {
        const t = p - k * lag;
        if (t <= 0) continue;
        const u = 1 - t;
        const x = u * u * fromX + 2 * u * t * ctrlX + t * t * toX;
        const y = u * u * fromY + 2 * u * t * ctrlY + t * t * toY;
        const weight = 1 - k / TAIL;
        const r = 2 + 3.2 * weight;
        const alpha = 0.22 + 0.62 * weight * weight;
        builder.circle(x, y, r + 2.2, {
            stroke: withAlpha(palette.hintBlue, alpha * 0.55),
            lineWidth: 2,
        });
        builder.circle(x, y, r, { fill: withAlpha(VFX_WARM_WHITE, alpha) });
    }
}

/**
 * `[WXG-T-1359/1446]` 屏外方向指针徽章：暖金大箭头（显著突出圆缘 18px，一眼辨识方向）
 * + 暖纸圆徽章 + 描边目标色珠点（浅色珠也清晰）+ 可选色盲符号。
 * 复用静态 `Float32Array(6)`，热路径零分配。
 */
export function drawOffscreenDirectionBadge(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    angle: number,
    colorIdx: number,
    ghostSymbol: boolean,
    palette: BeadsPalette,
    inks: BeadInks,
    reduceMotion: boolean,
): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pts = offscreenBadgePointer;
    const tipDist = 41;
    const baseDist = 14;
    const wing = 14;
    const rimInk = WOOD_CONTROL_INK.walnutInsetBorder;
    const goldInk = WOOD_CONTROL_INK.goldAccent;

    // 1. 底部投影（箭头 + 圆体）
    pts[0] = x + tipDist * cos;
    pts[1] = y - 3 + tipDist * sin;
    pts[2] = x + baseDist * cos - wing * sin;
    pts[3] = y - 3 + baseDist * sin + wing * cos;
    pts[4] = x + baseDist * cos + wing * sin;
    pts[5] = y - 3 + baseDist * sin - wing * cos;
    builder.polygon(pts, { fill: withAlpha(palette.shadowInk, 0.28) }, 6);
    builder.circle(x, y - 3, OFFSCREEN_BADGE_RADIUS, {
        fill: withAlpha(palette.shadowInk, 0.28),
    });

    // 2. 暖金主方向箭头（突出圆缘 19px，胡桃棕描边保证浅底/深底高对比）
    pts[0] = x + tipDist * cos;
    pts[1] = y + tipDist * sin;
    pts[2] = x + baseDist * cos - wing * sin;
    pts[3] = y + baseDist * sin + wing * cos;
    pts[4] = x + baseDist * cos + wing * sin;
    pts[5] = y + baseDist * sin - wing * cos;
    builder.polygon(pts, {
        fill: goldInk,
        stroke: rimInk,
        lineWidth: 2.4,
    }, 6);

    // 3. 暖纸圆徽章本体 + 胡桃棕外框
    builder.circle(x, y, OFFSCREEN_BADGE_RADIUS, {
        fill: VFX_WARM_WHITE,
        stroke: rimInk,
        lineWidth: 2.4,
    });
    if (!reduceMotion) {
        builder.circle(x, y, OFFSCREEN_BADGE_RADIUS - 3.2, {
            stroke: withAlpha(goldInk, 0.55),
            lineWidth: 2,
        });
    }

    // 4. 目标色圆点（带深色细描边，黄/白浅色珠也清晰）
    builder.circle(x, y, OFFSCREEN_BADGE_DOT_RADIUS + 1.5, {
        fill: endpointOf(inks, colorIdx).lit,
        stroke: withAlpha(rimInk, 0.65),
        lineWidth: 1.5,
    });
    if (ghostSymbol && colorIdx > 0) {
        drawGhostSymbol(builder, x, y, OFFSCREEN_BADGE_RADIUS + 2, colorIdx, inks);
    }
}

/**
 * `[WXG-T-1359 · spec §2.2]` 残局多点提示（`idleHintCount > 1`）柔和暖纸亮晕：
 * `back: true`（珠面之前）圆角亮晕，绝不做全盘暗罩；呼吸 ≤ 0.83Hz，D1 静态。
 */
export function drawEndgameMultiGlow(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    cellPx: number,
    _palette: BeadsPalette,
    pulseClock: number,
    reduceMotion: boolean,
): void {
    if (!(cellPx > 0)) return;
    const breathe = reduceMotion
        ? 1
        : 0.78 + 0.22 * (0.5 + 0.5 * Math.sin((pulseClock / 1200) * Math.PI * 2));
    const outer = cellPx * 1.5;
    const inner = cellPx * 1.0;
    builder.rect(cx - outer / 2, cy - outer / 2, outer, outer, {
        fill: withAlpha(VFX_WARM_WHITE, 0.16 * breathe),
        radius: outer * 0.5,
        back: true,
    });
    builder.rect(cx - inner / 2, cy - inner / 2, inner, inner, {
        fill: withAlpha(VFX_WARM_WHITE, 0.26 * breathe),
        radius: inner * 0.5,
        back: true,
    });
}

/**
 * `[WXG-T-1359 · spec §2.2]` 局内首次引导轻气泡：在盘面与托盘之间的安全区绘暖木柔光
 * 气泡（`palette.woodFace` 木体 + 柔光外晕 + 暖纸字），文案按 `IN_RUN_GUIDE_IDS` `0..5`
 * 映射（≤16 字）；`guideId < 0` 或越界 ⇒ 零图元。
 */
export function drawInRunGuideBubble(
    builder: RenderModelBuilder,
    guideId: number,
    palette: BeadsPalette,
    reduceMotion: boolean,
    skinId?: string,
): void {
    if (!Number.isInteger(guideId) || guideId < 0 || guideId >= IN_RUN_GUIDE_COPY.length) return;
    const text = IN_RUN_GUIDE_COPY[guideId]!;
    const font = UI_FONT.body; // ≥28px 字号地板（E1）
    const textW = estimateLabelWidth(text, font);
    // `[WXG-T-1424 · #13]` 动态宽 = clamp(内容宽 + 左右留白 36×2, MIN 220, MAX 620)。
    const rawW = textW + GUIDE_BUBBLE_PAD_X;
    const bw = rawW < GUIDE_BUBBLE_MIN_W ? GUIDE_BUBBLE_MIN_W : rawW > GUIDE_BUBBLE_MAX_W ? GUIDE_BUBBLE_MAX_W : rawW;
    const bh = GUIDE_BUBBLE_H;
    const bx = (DESIGN_W - bw) / 2;
    const by = TRAY_BAND.yMax + 18;
    const cx = DESIGN_W / 2;
    const cy = by + bh / 2;
    if (!reduceMotion) {
        builder.rect(bx - 6, by - 6, bw + 12, bh + 12, {
            fill: withAlpha(palette.woodSheen, 0.18),
            radius: (bh + 12) / 2,
        });
    }
    builder.rect(bx, by - 3, bw, bh, {
        fill: withAlpha(palette.shadowInk, 0.28),
        radius: bh / 2,
    });
    // 超 MAX_W 时最多 2 行（行高 1.25 折 gap），仍超则省略号截断（9-slice 内容带仍居中）。
    const maxTextW = GUIDE_BUBBLE_MAX_W - GUIDE_BUBBLE_PAD_X;
    const wrap = rawW > GUIDE_BUBBLE_MAX_W && textW > maxTextW;
    if (menuBitmapReady(MENU_TEXTURES.hintBubble9s)) {
        const uiFx = uiTintFxForSkin(skinId);
        builder.blit(MENU_TEXTURES.hintBubble9s, bx, by, bw, bh, { fx: uiFx.hintBubble });
        if (wrap) {
            const half = Math.ceil(text.length / 2);
            const line1 = fitGuideLine(text.slice(0, half), font, maxTextW);
            const line2 = fitGuideLine(text.slice(half), font, maxTextW);
            builder.text(cx, cy + GUIDE_LINE_OFFSET, line1, {
                fill: uiFx.tokens.tintDarkText,
                font,
                align: 'center',
                baseline: 'middle',
            });
            builder.text(cx, cy - GUIDE_LINE_OFFSET, line2, {
                fill: uiFx.tokens.tintDarkText,
                font,
                align: 'center',
                baseline: 'middle',
            });
        } else {
            builder.text(cx, cy, text, {
                fill: uiFx.tokens.tintDarkText,
                font,
                align: 'center',
                baseline: 'middle',
            });
        }
        return;
    }
    // 程序化降级腿（Cocos 缺 `.meta` / 纹理未就绪）：同几何暖木圆角泡 + 暖纸字（`[2026-12-26 轻量收口 #6]` 与位图腿共享折行与截断）。
    builder.rect(bx, by, bw, bh, {
        fill: palette.woodFace,
        stroke: palette.woodEdge,
        lineWidth: 2,
        radius: bh / 2,
    });
    builder.rect(bx + 18, by + bh - 7, bw - 36, 3, {
        fill: withAlpha(palette.woodSheen, 0.55),
        radius: 1.5,
    });
    if (wrap) {
        const half = Math.ceil(text.length / 2);
        builder.text(cx, cy + GUIDE_LINE_OFFSET + 1, fitGuideLine(text.slice(0, half), font, maxTextW), {
            fill: palette.woodText,
            font,
            align: 'center',
            baseline: 'middle',
        });
        builder.text(cx, cy - GUIDE_LINE_OFFSET + 1, fitGuideLine(text.slice(half), font, maxTextW), {
            fill: palette.woodText,
            font,
            align: 'center',
            baseline: 'middle',
        });
    } else {
        builder.text(cx, cy + 1, text, {
            fill: palette.woodText,
            font,
            align: 'center',
            baseline: 'middle',
        });
    }
}

/**
 * `[WXG-T-1359 · spec §2.2]` 学徒阶暂停面板能力摘要（1 行细字；`rank <= 0` ⇒ `''`，
 * `> 4` 钳 4 阶）。`[2026-12-26 轻量收口 #2]` 秒数对齐 `apprentice-track.ts` 现值。
 */
export function apprenticePauseAbilitySummary(rank: number): string {
    if (!Number.isFinite(rank) || rank <= 0) return '';
    const r = Math.min(4, Math.trunc(rank));
    switch (r) {
        case 1:
            return '残局提示：≤6 颗 10s 标漏珠';
        case 2:
            return '寻珠指路：CD 7s + 三拍定位';
        case 3:
            return '中盘兜底 5s · 寻珠 CD 5.5s';
        default:
            return '局势洞察：中盘 4.5s · 寻珠 CD 4.5s';
    }
}
