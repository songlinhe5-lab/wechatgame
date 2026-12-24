/**
 * 棋盘绘制切片 5/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：格循环后寻珠叠层
 * （原宿主 L1080–1254 逐字搬入）：主动寻珠 4 矩形抠窗暗罩、E1–E3 脉冲/驻留/形状双编码、
 * `drawDashedLine`、寻珠飞萤、E5 单色齐备末珠柔光扩环。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引（仅 `import type` base-helpers 契约类型）、
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { LOCATE_ACTIVE_CUTOUT_END_MS, LOCATE_ACTIVE_CUTOUT_START_MS, LOCATE_CUTOUT_MAX_ALPHA, LOCATE_PULSE_MS } from '../../../config/tuning/motion-flight.js';
import { DESIGN_W, PUZZLE_BAND } from '../../../config/tuning/layout.js';
import { DANGER_PULSE_MS } from '../../../config/tuning/motion-hint.js';
import { WOOD_TOAST_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawGhostSymbol } from '../../bead-render.js';
import { beadColorOf, cueInkOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { locatePulseScreenRadius, sandwichRingWidths } from '../../scene-vfx.js';
import { drawLocateCutoutOverlay, drawLocateFirefly } from '../../locate-vfx.js';
import { UI_FONT } from '../../ui-theme.js';
import { estimateLabelWidth } from '../../wood-controls.js';
import type { GridFrameCtx } from './base-helpers.js';

/** `[WXG-T-1350 · E1]` smart 源轻细环闪过窗（320ms，`locatePulseProgress` 归一后 ≤ 320/700）。 */
const LOCATE_SMART_RING_MS = 320;

/**
 * `[WXG-T-1350 · E3]` 折线虚线段（RenderModel 无 dash 描边 ⇒ 沿线按 4 长 / 3 隙切段发 `line`；零分配）。
 */
function drawDashedLine(
    builder: RenderModelBuilder,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: string,
    lineWidth: number,
): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) return;
    const ux = dx / len;
    const uy = dy / len;
    let t = 0;
    while (t < len) {
        const e = Math.min(len, t + 4);
        builder.line(x1 + ux * t, y1 + uy * t, x1 + ux * e, y1 + uy * e, stroke, lineWidth);
        t += 7;
    }
}

/** 格循环后寻珠叠层（原宿主 L1080–1254）：暗罩 → E1–E3 脉冲 → 飞萤 → E5 末珠柔光扩环。 */
export function drawGridOverlaysLocate(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    ctx: GridFrameCtx,
): void {
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠 4 矩形抠窗暗罩（120–780ms；跟随相机实算 lx/ly）。
    if (
        snap.locatePulseSource === 1 &&
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        snap.locateActiveElapsedMs >= LOCATE_ACTIVE_CUTOUT_START_MS &&
        snap.locateActiveElapsedMs < LOCATE_ACTIVE_CUTOUT_END_MS
    ) {
        const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        const ct =
            (snap.locateActiveElapsedMs - LOCATE_ACTIVE_CUTOUT_START_MS)
            / (LOCATE_ACTIVE_CUTOUT_END_MS - LOCATE_ACTIVE_CUTOUT_START_MS);
        const alpha = snap.reduceMotion ? 0.10 : LOCATE_CUTOUT_MAX_ALPHA * Math.sin(ct * Math.PI);
        drawLocateCutoutOverlay(builder, cx, cy, snap.gridCell, alpha, palette);
    }
    // `[WXG-T-1350 · E1–E3]` 寻珠定位脉冲（格循环**外**一次性 O(1)）：
    //  · `source=0`（旧调用不可标源）：保留旧单环行为（`WXG-T-1206` 兼容）；
    //  · `source=3`（smart）：仅 320ms 轻细环闪过（无驻留无字）；
    //  · `source=1|2`（active/idle）：E2 三层夹心收拢环 + `locateHoldProgress>0` 的 1.2s 驻留锁框 + E3 形状双编码；
    //  · 常态 `progress=0` 且 `hold=0` ⇒ 零新增图元（金样默认帧零漂移）。
    if (
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        (snap.locatePulseProgress > 0 || snap.locateHoldProgress > 0)
    ) {
        const lx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const ly = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        if (lx >= 0 && lx <= DESIGN_W && ly >= PUZZLE_BAND.yMin && ly <= PUZZLE_BAND.yMax) {
            const p = snap.locatePulseProgress;
            const source = snap.locatePulseSource;
            const kind = snap.locatePulseKind;
            const hold = snap.locateHoldProgress;
            if (source === 0) {
                if (p > 0) {
                    const pr = snap.reduceMotion
                        ? snap.gridCell * 0.58
                        : snap.gridCell * (1.15 - 0.59 * (1 - (1 - p) * (1 - p))); // ease-out 收拢（1.15 → 0.56 格）
                    const pa = snap.reduceMotion ? 0.9 : 0.9 * Math.sin(p * Math.PI); // 单峰非往复
                    builder.circle(lx, ly, pr, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: 2.5 });
                }
            } else if (source === 3) {
                const smartWindow = LOCATE_SMART_RING_MS / LOCATE_PULSE_MS;
                if (p > 0 && p <= smartWindow) {
                    const sr = locatePulseScreenRadius(snap.gridCell, p);
                    const sa = snap.reduceMotion ? 0.7 : 0.7 * Math.sin((p / smartWindow) * Math.PI);
                    builder.circle(lx, ly, sr, { stroke: withAlpha(palette.hintBlue, sa), lineWidth: 1.6 });
                }
            } else {
                // E2 双钳位夹心环线宽（模块级出参 ⇒ 立即取标量）
                const sw = sandwichRingWidths(snap.gridCell);
                const haloW = sw.haloW;
                const inkW = sw.inkW;
                const mainW = sw.mainW;
                const wInk = mainW + 2 * inkW;
                const wHalo = wInk + 2 * haloW;
                const half = snap.gridCell / 2;
                const squareR = snap.gridCell * 0.18;
                if (hold <= 0 && p > 0) {
                    // E2 三层高反差夹心环：暖纸厚白衬 + 可可深墨分界 + hintBlue 主环（零新增色、禁金）
                    const r = locatePulseScreenRadius(snap.gridCell, p);
                    const pa = snap.reduceMotion ? 1 : Math.sin(p * Math.PI);
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.panel, pa), lineWidth: wHalo });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.shadowInk, pa), lineWidth: wInk });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: mainW });
                }
                // E1 1.2s 驻留锁框（kind=1 由 E3 实线圆角框承担，避免叠画）：D1 静态双层锁框（panel 衬 + hintBlue 主）。
                if ((hold > 0 && kind !== 1) || (kind === 1 && (hold > 0 || p > 0))) {
                    const frameA = snap.reduceMotion || hold > 0 ? 1 : Math.sin(p * Math.PI);
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.panel, frameA),
                        lineWidth: wHalo,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.shadowInk, frameA),
                        lineWidth: wInk,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.hintBlue, frameA),
                        lineWidth: mainW,
                        radius: squareR,
                    });
                }
                const E3_DENSE_LOD_CELL_PX = 14;
                const e3DenseLod = snap.gridCell < E3_DENSE_LOD_CELL_PX;
                if (kind === 1) {
                    // E3 空落点：中心钉板空心圆珠孔呼吸虚影（α 0.24↔0.42，D1 静态 0.33）+ 色盲微型符号（<14px 跳过微符号）
                    const breathe = snap.reduceMotion ? 0 : Math.sin((snap.pulseClock / DANGER_PULSE_MS) * Math.PI * 2);
                    const holeA = snap.reduceMotion ? 0.33 : 0.33 + 0.09 * breathe;
                    builder.circle(lx, ly, snap.gridCell * 0.16, {
                        stroke: withAlpha(palette.shadowInk, holeA),
                        lineWidth: inkW,
                    });
                    if (snap.ghostSymbol && !e3DenseLod) {
                        drawGhostSymbol(builder, lx, ly, snap.gridCell, snap.locatePulseColorIdx, inks);
                    }
                } else if (kind === 2) {
                    // E3 挡路豆：+2px shadowInk 深可可底衬 + 3px 目标色虚线四角折线 + 格心轻移出上折符（<14px 跳过）+ 轻字
                    const arm = snap.gridCell * 0.34;
                    const dashW = 3;
                    const backW = dashW + 2 * 2;
                    const cueInk = cueInkOf(inks, snap.locatePulseColorIdx);
                    for (let sxn = -1; sxn <= 1; sxn += 2) {
                        for (let syn = -1; syn <= 1; syn += 2) {
                            const px = lx + sxn * half;
                            const py = ly + syn * half;
                            builder.line(px, py, px - sxn * arm, py, withAlpha(palette.shadowInk, 0.9), backW);
                            builder.line(px, py, px, py - syn * arm, withAlpha(palette.shadowInk, 0.9), backW);
                            drawDashedLine(builder, px, py, px - sxn * arm, py, cueInk, dashW);
                            drawDashedLine(builder, px, py, px, py - syn * arm, cueInk, dashW);
                        }
                    }
                    // 格心轻移出上折符（^，α 0.45；<14px 密盘 LOD 跳过）
                    if (!e3DenseLod) {
                        const ch = snap.gridCell * 0.24;
                        const upInk = withAlpha(palette.panel, 0.45);
                        builder.line(lx - ch, ly - ch * 0.3, lx, ly + ch * 0.7, upInk, 2.5);
                        builder.line(lx, ly + ch * 0.7, lx + ch, ly - ch * 0.3, upInk, 2.5);
                    }
                    // 深胡桃木胶囊「先移开露洞」：与全局 Toast 同族 `WOOD_TOAST_INK`（奶白字压深胡桃 ≈12.5:1），
                    // 不再用裸暖纸白字随棋盘底色浮动（米白底仅 1.15:1）；胶囊落在格底下方 2px，不盖格内折线。
                    const hintLabel = '先移开露洞';
                    const hintFont = UI_FONT.hudSmall;
                    const pillH = 40;
                    const pillW = estimateLabelWidth(hintLabel, hintFont) + 32;
                    const pillCy = ly - snap.gridCell / 2 - 2 - pillH / 2;
                    const pillX = lx - pillW / 2;
                    const pillY = pillCy - pillH / 2;
                    builder.rect(pillX, pillY - 2, pillW, pillH, {
                        fill: withAlpha(WOOD_TOAST_INK.shadow, 0.4),
                        radius: pillH / 2,
                    });
                    builder.rect(pillX, pillY, pillW, pillH, {
                        fill: withAlpha(WOOD_TOAST_INK.bgMid, 0.95),
                        stroke: withAlpha(palette.panel, 0.85),
                        lineWidth: 2,
                        radius: pillH / 2,
                    });
                    builder.text(lx, pillCy, hintLabel, {
                        fill: WOOD_TOAST_INK.text,
                        font: hintFont,
                        align: 'center',
                        baseline: 'middle',
                        shadow: {
                            color: withAlpha(WOOD_TOAST_INK.textShadow, 0.75),
                            offsetX: 0,
                            offsetY: -2,
                            blur: 2,
                        },
                    });
                }
            }
        }
    }
    // `[WXG-T-1359 · spec §2.2]` 主动寻珠飞萤（独立时间轴 220–320ms；从起点飞向目标）。
    if (
        snap.locatePulseSource === 1 &&
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        snap.locateActiveElapsedMs > 0
    ) {
        const fx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const fy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        drawLocateFirefly(
            builder,
            snap.locateFireflyOriginX,
            snap.locateFireflyOriginY,
            fx,
            fy,
            snap.locateActiveElapsedMs,
            palette,
            snap.reduceMotion,
        );
    }
    // `[WXG-T-1350 · E5]` 单色齐备末珠 1.4× 珠色柔光扩环（与过关烫熨互斥；静态 progress=0 零图元）。
    if (
        !ctx.ironOn &&
        snap.colorCompleteRingProgress > 0 &&
        snap.colorCompleteRingRow >= 0 &&
        snap.colorCompleteRingCol >= 0
    ) {
        const ccx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.colorCompleteRingCol;
        const ccy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.colorCompleteRingRow;
        const cp = snap.colorCompleteRingProgress;
        const cr = snap.gridCell * (0.7 + 0.7 * cp); // 终值 1.4× 格径
        const ca = snap.reduceMotion ? 0.8 : 0.85 * Math.sin(cp * Math.PI);
        builder.circle(ccx, ccy, cr, {
            stroke: withAlpha(beadColorOf(inks, snap.colorCompleteRingColorIdx), ca),
            lineWidth: 3,
        });
    }
}
