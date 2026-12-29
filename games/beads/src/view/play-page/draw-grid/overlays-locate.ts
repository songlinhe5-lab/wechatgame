/**
 * 棋盘绘制切片 5/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：格循环后寻珠叠层
 * （原宿主 L1080–1254 逐字搬入）：主动寻珠 4 矩形抠窗暗罩、E1–E3 脉冲/驻留/形状双编码、
 * 圆弧虚线框、寻珠飞萤、E5 单色齐备末珠柔光扩环。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引（仅 `import type` base-helpers 契约类型）、
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { LOCATE_ACTIVE_CUTOUT_END_MS, LOCATE_ACTIVE_CUTOUT_START_MS, LOCATE_CUTOUT_MAX_ALPHA, LOCATE_PULSE_MS } from '../../../config/tuning/motion-flight.js';
import { liveVisibleXMaxVal, liveVisibleXMinVal, PUZZLE_BAND } from '../../../config/tuning/layout.js';
import { DANGER_PULSE_MS } from '../../../config/tuning/motion-hint.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawGhostSymbol } from '../../bead-render.js';
import { VFX_WARM_WHITE, beadColorOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { locatePulseScreenRadius, sandwichRingWidths } from '../../scene-vfx.js';
import { WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import { drawIdleHintRing, drawLocateCutoutOverlay, drawLocateFirefly, HINT_EFFECT_FLAGS, ringFitRadius } from '../../locate-vfx.js';
import type { GridFrameCtx } from './base-helpers.js';

/** `[WXG-T-1350 · E1]` smart 源轻细环闪过窗（320ms，`locatePulseProgress` 归一后 ≤ 320/700）。 */
const LOCATE_SMART_RING_MS = 320;
/** `[WXG-T-1424]` `source=3` smart 细环线宽（设计 px）。 */
const SMART_RING_LINEWIDTH = 1.6;
/** `[WXG-T-1428]` 挡路豆：单色引导蓝圆弧虚线框 + 格顶双折符（600ms ≈1.67Hz ≤ 3Hz；零位移）。 */
const BLOCKER_PULSE_MS = 600;
const BLOCKER_ALPHA_MIN = 0.75;
const BLOCKER_ALPHA_MAX = 1.0;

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

/** `[WXG-T-1428]` 单色圆弧虚线圆框由 `locate-vfx.ts` 统一提供（⛔ 本切片重复实现）。 */

/** 格循环后寻珠叠层（原宿主 L1080–1254）：暗罩 → E1–E3 脉冲 → 飞萤 → E5 末珠柔光扩环。 */
export function drawGridOverlaysLocate(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    ctx: GridFrameCtx,
    gpuVfxActive = false,
): void {
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠 4 矩形抠窗暗罩（120–780ms；跟随相机实算 lx/ly）。
    if (
        HINT_EFFECT_FLAGS.activeCutout &&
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
        (snap.locatePulseProgress > 0 || snap.locateHoldProgress > 0 || (snap.locatePulseKind === 2 && snap.selectedIdleFired))
    ) {
        const lx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const ly = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        if (lx >= liveVisibleXMinVal() && lx <= liveVisibleXMaxVal() && ly >= PUZZLE_BAND.yMin && ly <= PUZZLE_BAND.yMax) {
            const p = snap.locatePulseProgress;
            const source = snap.locatePulseSource;
            const kind = snap.locatePulseKind;
            const hold = snap.locateHoldProgress;
            if (source === 3) {
                const smartWindow = LOCATE_SMART_RING_MS / LOCATE_PULSE_MS;
                if (HINT_EFFECT_FLAGS.smartRing && p > 0 && p <= smartWindow) {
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
                if (HINT_EFFECT_FLAGS.activeConvergeRing && hold <= 0 && p > 0) {
                    // 收拢环：以起点外缘等比适配进格距（半径与三层线宽同比例 k；外缘 ≤ 格距/2 − 1px）
                    const rStart = locatePulseScreenRadius(snap.gridCell, 0);
                    const fit = fitSandwich(rStart + rawHaloW / 2, snap.gridPitch, snap.gridCell);
                    const k = fit.k;
                    const fitHaloW = fit.haloW;
                    const fitInkW = fit.inkW;
                    const fitMainW = fit.mainW;
                    const wInk = fitMainW + 2 * fitInkW;
                    const wHalo = wInk + 2 * fitHaloW;
                    // `[2026-12-26 轻量收口 #7]` D1 静态可辨：半径冻结在贴格终态（p = 1），避免外圈压邻格。
                    const r = locatePulseScreenRadius(snap.gridCell, snap.reduceMotion ? 1 : p) * k;
                    const pa = snap.reduceMotion ? 1 : Math.sin(p * Math.PI);
                    // E2 三层高反差夹心环：暖纸厚白衬 + 可可深墨分界 + hintBlue 主环（零新增色、禁金）
                    builder.circle(lx, ly, r, { stroke: withAlpha(VFX_WARM_WHITE, pa), lineWidth: wHalo });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.shadowInk, pa), lineWidth: wInk });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: fitMainW });
                }
                // `[WXG-T-1428]` E1 1.2s 驻留锁框：全圆形三层同心环（panel 衬 + shadowInk 分界 + hintBlue 主），外缘按格距等比钳位。
                if (HINT_EFFECT_FLAGS.holdLockRing && ((hold > 0 && kind !== 1) || (kind === 1 && (hold > 0 || p > 0)))) {
                    const fit = fitSandwich(cellHalf + rawHaloTotal / 2, snap.gridPitch, snap.gridCell);
                    const k = fit.k;
                    const wInk = fit.mainW + 2 * fit.inkW;
                    const wHalo = wInk + 2 * fit.haloW;
                    const frameA = snap.reduceMotion || hold > 0 ? 1 : Math.sin(p * Math.PI);
                    const lr = cellHalf * k;
                    builder.circle(lx, ly, lr, { stroke: withAlpha(VFX_WARM_WHITE, frameA), lineWidth: wHalo });
                    builder.circle(lx, ly, lr, { stroke: withAlpha(palette.shadowInk, frameA), lineWidth: wInk });
                    builder.circle(lx, ly, lr, { stroke: withAlpha(palette.hintBlue, frameA), lineWidth: fit.mainW });
                }
                const E3_DENSE_LOD_CELL_PX = 14;
                const e3DenseLod = snap.gridCell < E3_DENSE_LOD_CELL_PX;
                if (kind === 1 && HINT_EFFECT_FLAGS.emptyHoleGhost) {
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
                } else if (kind === 2 && HINT_EFFECT_FLAGS.blockerCarets) {
                    // `[WXG-T-1446]` 挡路豆持续提示：统一复用 `#9/#11` 暖金同心圆角方光环 + 格内顶缘极小单折符 `⌃`
                    //（不压邻格、不遮珠孔；选中态超时后持续闪烁直到点掉/换选）。
                    drawIdleHintRing(builder, lx, ly, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier, snap.gridPitch);
                    if (!e3DenseLod) {
                        const rm = snap.reduceMotion;
                        const cycMs = rm ? 0 : ((snap.pulseClock % BLOCKER_PULSE_MS) + BLOCKER_PULSE_MS) % BLOCKER_PULSE_MS;
                        const pulse = rm ? 1 : 0.5 + 0.5 * Math.sin((cycMs / BLOCKER_PULSE_MS) * Math.PI * 2);
                        const inkA = BLOCKER_ALPHA_MIN + (BLOCKER_ALPHA_MAX - BLOCKER_ALPHA_MIN) * pulse;
                        const ch = snap.gridCell * 0.16;
                        const cy0 = ly + cellHalf * 0.34 + (rm ? 0 : 2.2 * pulse);
                        const caretHalo = withAlpha(VFX_WARM_WHITE, inkA * 0.9);
                        const caretInk = withAlpha(WOOD_CONTROL_INK.goldAccent, inkA);
                        builder.line(lx - ch, cy0, lx, cy0 + ch, caretHalo, 4.4);
                        builder.line(lx, cy0 + ch, lx + ch, cy0, caretHalo, 4.4);
                        builder.line(lx - ch, cy0, lx, cy0 + ch, caretInk, 2.4);
                        builder.line(lx, cy0 + ch, lx + ch, cy0, caretInk, 2.4);
                    }
                }
            }
        }
    }
    // `[WXG-T-1359 · spec §2.2]` 主动寻珠飞萤（独立时间轴 220–320ms；从起点飞向目标）。
    if (
        HINT_EFFECT_FLAGS.activeFirefly &&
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
        HINT_EFFECT_FLAGS.colorCompleteRing &&
        !gpuVfxActive &&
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
