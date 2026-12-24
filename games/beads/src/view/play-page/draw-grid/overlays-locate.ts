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
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawGhostSymbol } from '../../bead-render.js';
import { beadColorOf, cueInkOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { locatePulseScreenRadius, sandwichRingWidths } from '../../scene-vfx.js';
import { drawLocateCutoutOverlay, drawLocateFirefly } from '../../locate-vfx.js';
import { ringFitRadius } from '../shared.js';
import type { GridFrameCtx } from './base-helpers.js';

/** `[WXG-T-1350 · E1]` smart 源轻细环闪过窗（320ms，`locatePulseProgress` 归一后 ≤ 320/700）。 */
const LOCATE_SMART_RING_MS = 320;
/** `[WXG-T-1424 · 裁定 B]` `source=0` 旧兼容单环 / `source=3` smart 细环线宽（设计 px）。 */
const SOURCE0_RING_LINEWIDTH = 2.5;
const SMART_RING_LINEWIDTH = 1.6;
/** `[WXG-T-1424 · D1=B]` 挡路豆纯动效 5 帧周期（600ms ≈ 1.67Hz ≤ 3Hz）与帧界（ms）。 */
const BLOCKER_PULSE_MS = 600;
const BLOCKER_F1_END_MS = 140;
const BLOCKER_F2_END_MS = 280;
const BLOCKER_F3_END_MS = 440;
/** `[WXG-T-1424 · D1=B]` 轻抬位移（px）/ 投影扩量 / 光迹与双折符几何（设计 px）。 */
const BLOCKER_LIFT_F1_PX = 4;
const BLOCKER_LIFT_F2_PX = 10;
const BLOCKER_TRAIL_LEN_PX = 16;
const BLOCKER_CARET_STEP_PX = 7;
const BLOCKER_CARET_ALPHA_MIN = 0.45;
const BLOCKER_CARET_ALPHA_MAX = 0.9;

/** 夹心环等比适配出参（模块级复用 ⇒ 热路径零分配）。 */
interface SandwichFit {
    k: number;
    haloW: number;
    inkW: number;
    mainW: number;
}
const _sandwichFit: SandwichFit = { k: 1, haloW: 0, inkW: 0, mainW: 0 };

/**
 * `[WXG-T-1424 · 裁定 B 全通道环钳位]` E2 三层夹心环 / 驻留锁框的等比适配：
 * 外缘（`desiredOuter`）越 `gridPitch/2 − 1px`（与 `ringFitSize` 同一把尺）时，
 * 半径/边长与三层线宽按同一比例 `k` 等比缩小 ⇒ 三层比例与收拢动画保留、绝不越格。
 */
function fitSandwich(desiredOuter: number, gridPitch: number, gridCell: number): SandwichFit {
    const sw = sandwichRingWidths(gridCell);
    const maxOuter = gridPitch / 2 - 1;
    const k = maxOuter > 0 && desiredOuter > maxOuter ? maxOuter / desiredOuter : 1;
    _sandwichFit.k = k;
    _sandwichFit.haloW = sw.haloW * k;
    _sandwichFit.inkW = sw.inkW * k;
    _sandwichFit.mainW = sw.mainW * k;
    return _sandwichFit;
}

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
                // `[WXG-T-1424 · 裁定 B]` 旧单环兼容：外缘按格距钳位（`ringFitRadius`）。
                if (p > 0) {
                    // ease-out 收拢（1.15 → 0.56 格）；整条曲线按起点外缘等比缩进格距（`[WXG-T-1424 · 裁定 B]`），
                    // 既守外缘 ≤ 格距/2 − 1px 又保留单调收拢（不逐帧截顶压成定值）。
                    const cell = snap.gridCell;
                    const rawStart = cell * 1.15;
                    const raw = snap.reduceMotion
                        ? cell * 0.58
                        : cell * (1.15 - 0.59 * (1 - (1 - p) * (1 - p)));
                    const fitStart = ringFitRadius(rawStart, SOURCE0_RING_LINEWIDTH, snap.gridPitch);
                    const k = fitStart < rawStart ? fitStart / rawStart : 1;
                    const pr = raw * k;
                    const pa = snap.reduceMotion ? 0.9 : 0.9 * Math.sin(p * Math.PI); // 单峰非往复
                    builder.circle(lx, ly, pr, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: SOURCE0_RING_LINEWIDTH });
                }
            } else if (source === 3) {
                const smartWindow = LOCATE_SMART_RING_MS / LOCATE_PULSE_MS;
                if (p > 0 && p <= smartWindow) {
                    const sr = ringFitRadius(
                        locatePulseScreenRadius(snap.gridCell, p),
                        SMART_RING_LINEWIDTH,
                        snap.gridPitch,
                    );
                    const sa = snap.reduceMotion ? 0.7 : 0.7 * Math.sin((p / smartWindow) * Math.PI);
                    builder.circle(lx, ly, sr, { stroke: withAlpha(palette.hintBlue, sa), lineWidth: SMART_RING_LINEWIDTH });
                }
            } else {
                // E2 夹心环基础线宽（模块级出参 ⇒ 立即取标量）；`[WXG-T-1424 · 裁定 B]` 全通道外缘按格距钳位。
                const sw = sandwichRingWidths(snap.gridCell);
                const rawHaloW = sw.haloW;
                const rawInkW = sw.inkW;
                const rawMainW = sw.mainW;
                const rawHaloTotal = rawMainW + 2 * rawInkW + 2 * rawHaloW;
                const cellHalf = snap.gridCell / 2;
                if (hold <= 0 && p > 0) {
                    // 收拢环：以起点外缘等比适配进格距（半径与三层线宽同比例 k；外缘 ≤ 格距/2 − 1px）
                    const rStart = locatePulseScreenRadius(snap.gridCell, 0);
                    const fit = fitSandwich(rStart + rawHaloW / 2, snap.gridPitch, snap.gridCell);
                    const k = fit.k;
                    const fitHaloW = fit.haloW;
                    const fitInkW = fit.inkW;
                    const fitMainW = fit.mainW;
                    const wInk = fitMainW + 2 * fitInkW;
                    const wHalo = wInk + 2 * fitHaloW;
                    const r = locatePulseScreenRadius(snap.gridCell, p) * k;
                    const pa = snap.reduceMotion ? 1 : Math.sin(p * Math.PI);
                    // E2 三层高反差夹心环：暖纸厚白衬 + 可可深墨分界 + hintBlue 主环（零新增色、禁金）
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.panel, pa), lineWidth: wHalo });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.shadowInk, pa), lineWidth: wInk });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: fitMainW });
                }
                // E1 1.2s 驻留锁框（kind=1 由 E3 实线圆角框承担，避免叠画）：D1 静态双层锁框（panel 衬 + hintBlue 主）。
                if ((hold > 0 && kind !== 1) || (kind === 1 && (hold > 0 || p > 0))) {
                    const fit = fitSandwich(cellHalf + rawHaloTotal / 2, snap.gridPitch, snap.gridCell);
                    const k = fit.k;
                    const fitHaloW = fit.haloW;
                    const fitInkW = fit.inkW;
                    const fitMainW = fit.mainW;
                    const wInk = fitMainW + 2 * fitInkW;
                    const wHalo = wInk + 2 * fitHaloW;
                    const frameSize = snap.gridCell * k;
                    const half = frameSize / 2;
                    const squareR = snap.gridCell * 0.18 * k;
                    const frameA = snap.reduceMotion || hold > 0 ? 1 : Math.sin(p * Math.PI);
                    builder.rect(lx - half, ly - half, frameSize, frameSize, {
                        stroke: withAlpha(palette.panel, frameA),
                        lineWidth: wHalo,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, frameSize, frameSize, {
                        stroke: withAlpha(palette.shadowInk, frameA),
                        lineWidth: wInk,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, frameSize, frameSize, {
                        stroke: withAlpha(palette.hintBlue, frameA),
                        lineWidth: fitMainW,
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
                        lineWidth: rawInkW,
                    });
                    if (snap.ghostSymbol && !e3DenseLod) {
                        drawGhostSymbol(builder, lx, ly, snap.gridCell, snap.locatePulseColorIdx, inks);
                    }
                } else if (kind === 2) {
                    // `[WXG-T-1424 · D1=B]` 挡路豆纯动效（零文字、零深胡桃胶囊）：5 帧 600ms 循环（≈1.67Hz ≤ 3Hz）——
                    // 帧1 轻抬 + 投影扩；帧2 再抬 + 四角虚线折角亮起；帧3 暖纸白光迹上引；帧4 格顶双折符 `⌃⌃` 轻闪；
                    // `reduceMotion` 走静态帧 5（折角 + 静态双折符，零位移零脉冲）。色只取 hintBlue/shadowInk/panel/cueInkOf。
                    const arm = snap.gridCell * 0.34;
                    const dashW = 3;
                    const backW = dashW + 2 * 2;
                    const cueInk = cueInkOf(inks, snap.locatePulseColorIdx);
                    const rm = snap.reduceMotion;
                    const cycMs = rm ? 0 : ((snap.pulseClock % BLOCKER_PULSE_MS) + BLOCKER_PULSE_MS) % BLOCKER_PULSE_MS;
                    const frame1 = !rm && cycMs < BLOCKER_F1_END_MS;
                    const frame3 = !rm && cycMs >= BLOCKER_F2_END_MS && cycMs < BLOCKER_F3_END_MS;
                    const frame4 = !rm && cycMs >= BLOCKER_F3_END_MS;
                    // 投影（帧 1/2 随轻抬扩 2px；帧 3+ 保持抬升终值）
                    const liftPx = rm
                        ? BLOCKER_LIFT_F2_PX
                        : frame1
                            ? (BLOCKER_LIFT_F1_PX * cycMs) / BLOCKER_F1_END_MS
                            : BLOCKER_LIFT_F2_PX;
                    builder.rect(lx - cellHalf + 3, ly - cellHalf - 4, snap.gridCell - 6, 4 + liftPx * 0.12, {
                        fill: withAlpha(palette.shadowInk, frame1 ? 0.24 : 0.3),
                        radius: 3,
                    });
                    // 帧 2–4（及静态帧）：四角折角（shadowInk 底衬 + 目标色虚线）
                    if (rm || !frame1) {
                        for (let sxn = -1; sxn <= 1; sxn += 2) {
                            for (let syn = -1; syn <= 1; syn += 2) {
                                const px = lx + sxn * cellHalf;
                                const py = ly + syn * cellHalf;
                                builder.line(px, py, px - sxn * arm, py, withAlpha(palette.shadowInk, 0.9), backW);
                                builder.line(px, py, px, py - syn * arm, withAlpha(palette.shadowInk, 0.9), backW);
                                drawDashedLine(builder, px, py, px - sxn * arm, py, cueInk, dashW);
                                drawDashedLine(builder, px, py, px, py - syn * arm, cueInk, dashW);
                            }
                        }
                    }
                    // 帧 3：暖纸白短弧光迹自格内向上轻引（指向移出方向）
                    if (frame3) {
                        const t = (cycMs - BLOCKER_F2_END_MS) / (BLOCKER_F3_END_MS - BLOCKER_F2_END_MS);
                        const env = Math.sin(Math.PI * t);
                        const y0 = ly + cellHalf * 0.25;
                        const y1 = ly + cellHalf + BLOCKER_TRAIL_LEN_PX;
                        const midY = (y0 + y1) / 2;
                        const arcX = lx + 5;
                        builder.line(lx, y0, arcX, midY, withAlpha(palette.panel, 0.78 * env), 2.5);
                        builder.line(arcX, midY, lx, y1, withAlpha(palette.panel, 0.55 * env), 2);
                    }
                    // 帧 4：格顶双折光符 `⌃⌃` 轻闪（α 0.45→0.90）；静态帧保留静态双折符（<14px 密盘 LOD 跳过）
                    if ((rm || frame4) && !e3DenseLod) {
                        const caretA = rm
                            ? BLOCKER_CARET_ALPHA_MAX
                            : BLOCKER_CARET_ALPHA_MIN
                                + (BLOCKER_CARET_ALPHA_MAX - BLOCKER_CARET_ALPHA_MIN)
                                    * ((cycMs - BLOCKER_F3_END_MS) / (BLOCKER_PULSE_MS - BLOCKER_F3_END_MS));
                        const ch = snap.gridCell * 0.2;
                        const caretInk = withAlpha(palette.panel, caretA);
                        const caretBaseY = ly + cellHalf + 4;
                        for (let n = 0; n < 2; n++) {
                            const cy0 = caretBaseY + n * BLOCKER_CARET_STEP_PX;
                            builder.line(lx - ch, cy0, lx, cy0 + ch, caretInk, 2.5);
                            builder.line(lx, cy0 + ch, lx + ch, cy0, caretInk, 2.5);
                        }
                    }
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
