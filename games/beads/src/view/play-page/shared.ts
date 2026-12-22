/**
 * play-page 跨域共享纯工具（[WXG-T-1380 · Wave C1] spec §3.1）。
 *
 * 自 `view/play-page.ts` **逐字搬出**：宿主剩余域（HUD / 托盘 / 连击 / 道具带）与
 * `play-page/draw-grid.ts` 两侧都需要的轻量纯函数、盘缘 α 包络与模块级 scratch。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'` 或 `'./draw-grid.js'`；
 * 方向恒为 `play-page.ts` → `play-page/draw-grid.ts` → 本文件。热路径零分配、零裸 hex。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import {
    BEAD_CELL,
    FLOW_FEVER_RIM_PERIOD_MS,
    HINT_PULSE_MS,
    HINT_STYLE_TIER,
    HOURGLASS_THAW_WARN_S,
    IDLE_HINT_STYLES,
    SELECT_LIFT_ANGLE,
    type HintStyleTier,
} from '../../config/tuning.js';
import type { BeadsSnapshot } from '../../game/state.js';
import { drawLiftBeadShadow, drawStateRing } from '../bead-render.js';
import { type BeadInks, type BeadsPalette } from '../palette.js';
import { PLAY_PLAN_D_TOKENS } from '../../config/wood-palette.js';
export const PLAN_D_URGENT_GLOW = PLAY_PLAN_D_TOKENS.urgentGlow;

/**
 * 三角波呼吸：以 `clock` 为单调时基、`period` 为周期，在 `[lo, hi]` 间往返。
 * 相位起点不影响观感（连续循环），频率与幅度才是规格锁定项（hint 1.67Hz、告急 1Hz）。
 */
export function breathe(clock: number, period: number, lo: number, hi: number): number {
    const p = (clock % period) / period; // 0..1
    const tri = p < 0.5 ? p * 2 : 2 - p * 2; // 0→1→0
    return lo + (hi - lo) * tri;
}

/** GAP-03/04 `hint` 呼吸 α：0.5↔1.0 @600ms；D1 减弱动效 → 静态描边（α=1）。 */
export function hintAlpha(clock: number, reduce: boolean): number {
    return reduce ? 1 : breathe(clock, HINT_PULSE_MS, 0.5, 1);
}

/**
 * [2026-12-20 用户裁定] 闲置提示环（双档实现，默认 `'A'`，一键切 `'B'`）：
 * - 白衬（`palette.panel`）+ 加粗 `palette.hintBlue` 主环 + 柔和呼吸（D1 退静态）。
 * - `'B'` 档额外叠一圈单向淡出外扩脉冲框（≤3Hz，零分配）。
 */
export function drawIdleHintRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    size: number,
    palette: BeadsPalette,
    clock: number,
    reduce: boolean,
    tier: HintStyleTier = HINT_STYLE_TIER,
): void {
    const style = IDLE_HINT_STYLES[tier];
    const b = reduce ? style.alphaStatic : breathe(clock, style.periodMs, style.alphaMin, style.alphaMax);
    const s = size * style.sizeScale;
    drawStateRing(builder, cx, cy, s, palette.panel, style.haloAlphaScale * b, style.haloLineWidth);
    drawStateRing(builder, cx, cy, s, palette.hintBlue, b, style.mainLineWidth);
    if (style.pulseEnabled && !reduce) {
        const p = ((clock % style.pulsePeriodMs) + style.pulsePeriodMs) % style.pulsePeriodMs / style.pulsePeriodMs;
        const ease = 1 - (1 - p) * (1 - p);
        const rs = size * (1.02 + style.pulseExpand * ease);
        const ra = style.pulseAlphaMax * (1 - p);
        drawStateRing(builder, cx, cy, rs, palette.hintBlue, ra, style.pulseLineWidth);
    }
}

// `[WXG-T-1350 · U1]` 告急珊瑚红盘缘呼吸包络（α 0.16↔0.34；D1 静态 0.25）。
export const URGENT_RIM_ALPHA_MID = 0.25;
export const URGENT_RIM_ALPHA_AMP = 0.09;
export const URGENT_RIM_ALPHA_STATIC = 0.25;
// `[WXG-T-1361 · M2]` 暖木青瓷冻结盘缘 α：常规恒定 0.28（不呼吸）；解冻前 2s 轻闪 2 下（1Hz, 0.16..0.44）；reduceMotion 恒定 0.28。
export const CELADON_RIM_ALPHA_STATIC = 0.28;
export const CELADON_RIM_WARN_MID = 0.30;
export const CELADON_RIM_WARN_AMP = 0.14;

export function celadonRimAlpha(snap: BeadsSnapshot): number {
    const rem = snap.hourglassFreezeRemainingSec;
    if (snap.reduceMotion || rem <= 0 || rem > HOURGLASS_THAW_WARN_S) return CELADON_RIM_ALPHA_STATIC;
    return CELADON_RIM_WARN_MID + CELADON_RIM_WARN_AMP * Math.sin(rem * Math.PI * 2);
}
/**
 * `[WXG-T-1350 · U1]` 告急珊瑚红盘缘呼吸 α（0.16↔0.34；D1 静态常亮 0.25）。
 * `drawGrid`（非放大态双层宽光晕）与 `drawComboVfx`（放大态 U 型框）共用同一公式。
 */
export function urgentRimAlpha(snap: BeadsSnapshot): number {
    if (snap.reduceMotion) return URGENT_RIM_ALPHA_STATIC;
    return URGENT_RIM_ALPHA_MID + URGENT_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_FEVER_RIM_PERIOD_MS) * Math.PI * 2);
}

/** 盘面矩形 [x0, yBottom, x1, yTop]（y-up）。 */
export const comboBoardRect: number[] = new Array(4).fill(0);

/** 盘面矩形写入 `out`（[x0, yBottom, x1, yTop]，y-up；由快照网格几何推导）。 */
export function comboBoardRectInto(snap: BeadsSnapshot, out: number[]): void {
    out[0] = snap.gridLeft;
    out[1] = snap.gridTop - snap.gridPitch * (snap.gridRows - 1) - snap.gridCell;
    out[2] = snap.gridLeft + snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    out[3] = snap.gridTop;
}

/** G2′ 相 B：本格的落座序号（`-1` = 不在本序列的落座格里）。同样线性扫（≤6）。 */
export function solverLandStep(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.solverLandCount; k++) {
        if (snap.solverLandRows[k] === row && snap.solverLandCols[k] === col) {
            return snap.solverLandSteps[k]!;
        }
    }
    return -1;
}

/**
 * **抬起等比因子的唯一算式**（盘面 `drawGrid` / 托盘 `drawTray` 共用，T-244 十三批 ③④）。
 *
 * 理据（`bead-visual-style-spec §11.6` 追记）：`SELECT_LIFT_PX` / `WAVE_LIFT_PX` 是**静息档**
 * （`gridCell = BEAD_CELL`）基准值，而珠体边长、B0 底图、分离影全是比例制 ⇒ 抬起量不缩就会与
 * 影脱钩（fit 档实测间隙占格径比例翻倍 = “小豆抬得更高、影离得更远”）。算式沿用 `bead-render.ts`
 * 内缩的同形归一：`基准值 × outer / BEAD_CELL`（先乘后除 ⇒ **恒等档逐位不变**：`6 × 30 / 30 = 6`
 * 精确，不破 seal/复现类判据）。
 *
 * ⚠ **十三批曾把它一并发给托盘，用户 2026-10-06 裁定收回**（「盘面放大缩小，不能影响托盘的珠子的 zoom」）：
 * 托盘槽不随棋盘变尺（`TRAY_SLOT` 恒 30）⇒ 乘本因子只会让托盘抬起与**自己的槽**脱钩
 * （fit 档抬得更少、放大档最多 `6 × CAMERA_ZOOM_MAX`），而托盘珠体/影基准从未变过。
 * ⇒ `drawTray` 不再乘本因子（抬起恒 `SELECT_LIFT_PX`）；盘面仍乘。托盘与盘面**依旧同源**的部分不变：
 * 同缓动曲线 · 同时钟 · 同影函数（`drawLiftShadowOn`）· 同影墨口径 · 同斜上角。
 */
export function selectLiftScale(snap: BeadsSnapshot): number {
    return snap.gridCell / BEAD_CELL;
}

/**
 * **抬起分离影的唯一调用口径**（盘面 `drawGrid` / 托盘 `drawTray` 共用）。
 *
 * [T-244 十二批 · 2026-10-04 用户报「盘面阴影 OK，但托盘的珠子阴影还是不行」]
 * 两处曾各写一遍 `drawLiftBeadShadow` 的 **9 个同类型位置参数**，托盘那份把
 * `TRAY_SLOT`(30) 填进了第 4 槽位（`colorIdx`）⇒ `endpointOf` 越出 12 色板 ⇒ 影墨
 * 落进 **`FALLBACK_ENDPOINTS` 炭黑**（且控制台只响一次）⇒ 托盘读作「一块黑」而盘面读作「珠色影」。
 * ⇒ 收拢到本函数：影墨跟珠色、`liftX` 算一次、`lift <= 0` 早退（静息帧零图元 ⇒ 封箱基线不变）。
 *
 * ⚠ **合并的是口径，不是参数值**：两处的 `size` / `drawInset` 仍按各自的档传（盘面 `snap.gridCell`
 * 随 zoom 等比；托盘 `TRAY_SLOT` 恒 30）；**`lift` 自十三批起逐字同源**（同 `SELECT_LIFT_PX` ×
 * 同 `selectLiftScale`）⇒ 参 `tuning.SELECT_LIFT_PX` 注。
 */
export function drawLiftShadowOn(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    /** ⛔ **珠色**的 colorIdx（不是格/槽尺寸！本批事故就在这一个槽位）。 */
    colorIdx: number,
    inks: BeadInks,
    /** 格/槽尺寸（与同帧 `drawFilledBead` 的 `size` 逐字同参）。 */
    size: number,
    /** 珠体内缩（与同帧 `drawFilledBead` 的 `drawInset` 逐字同参）。 */
    drawInset: number,
    lift: number,
): void {
    if (lift <= 0) return;
    drawLiftBeadShadow(
        builder, cx, cy, colorIdx, inks, size, drawInset, lift,
        // [WXG-T-242] 影必须**同吃** `liftX`（珠斜上 15° ⇒ 影与珠同列；此前两处各算一遍）。
        -lift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180),
    );
}

/** 半平面 `x − y ≥ c`（`ge = false` 取 `≤`）裁剪凸多边形，写 `out` 返回顶点数（Sutherland–Hodgman）。 */
export function clipXmY(src: number[], n: number, out: number[], c: number, ge: boolean): number {
    let m = 0;
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = src[i * 2]!;
        const ay = src[i * 2 + 1]!;
        const bxp = src[j * 2]!;
        const byp = src[j * 2 + 1]!;
        const da = ax - ay - c;
        const db = bxp - byp - c;
        const ina = ge ? da >= 0 : da <= 0;
        const inb = ge ? db >= 0 : db <= 0;
        if (ina) {
            out[m * 2] = ax;
            out[m * 2 + 1] = ay;
            m++;
        }
        if (ina !== inb) {
            // 符号相异 ⇒ `da − db ≠ 0`，无除零。
            const t = da / (da - db);
            out[m * 2] = ax + (bxp - ax) * t;
            out[m * 2 + 1] = ay + (byp - ay) * t;
            m++;
        }
    }
    return m;
}

const ironBandRect: number[] = new Array(8).fill(0);
const ironBandMid: number[] = new Array(20).fill(0);
export const ironBandOut: number[] = new Array(20).fill(0);

/** 盘面矩形 ∩ 45° 光带 `u ∈ [uc, uc + bandW]`（`u = x − y`）：顶点写 `ironBandOut`，返回顶点数。 */
export function ironBandQuad(x0: number, y0: number, w: number, h: number, uc: number, bandW: number): number {
    const r = ironBandRect;
    r[0] = x0;
    r[1] = y0;
    r[2] = x0 + w;
    r[3] = y0;
    r[4] = x0 + w;
    r[5] = y0 + h;
    r[6] = x0;
    r[7] = y0 + h;
    const n1 = clipXmY(r, 4, ironBandMid, uc, true);
    return clipXmY(ironBandMid, n1, ironBandOut, uc + bandW, false);
}

