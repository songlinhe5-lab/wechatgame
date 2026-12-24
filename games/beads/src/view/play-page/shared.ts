/**
 * play-page 跨域共享纯工具（[WXG-T-1380 · Wave C1] spec §3.1）。
 *
 * 自 `view/play-page.ts` **逐字搬出**：宿主剩余域（HUD / 托盘 / 连击 / 道具带）与
 * `play-page/draw-grid.ts` 两侧都需要的轻量纯函数、盘缘 α 包络与模块级 scratch。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'` 或 `'./draw-grid.js'`；
 * 方向恒为 `play-page.ts` → `play-page/draw-grid.ts` → 本文件。热路径零分配、零裸 hex。
 */

import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { TOUCH_MIN, trayLayout } from '../../config/tuning/board-tray.js';
import { HOURGLASS_THAW_WARN_S } from '../../config/tuning/gameplay-powerups.js';
import { DESIGN_H } from '../../config/tuning/layout.js';
import { GEAR_HOLE_R, GEAR_HUB_R, GEAR_TEETH, GEAR_TEETH_R0, GEAR_TEETH_R1, GEAR_TEETH_W, TIMER_CAPSULE } from '../../config/tuning/menu-shop-cat.js';
import { MENU_PLACEMENT } from '../../config/tuning/menu-showcase.js';
import { SELECT_LIFT_ANGLE } from '../../config/tuning/motion-feedback.js';
import { FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_POOL_MAX, FLOW_FEVER_RIM_PERIOD_MS } from '../../config/tuning/motion-flight.js';
import { HINT_PULSE_MS, HINT_STYLE_TIER, IDLE_HINT_STYLES, type HintStyleTier } from '../../config/tuning/motion-hint.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { drawLiftBeadShadow, drawStateRing, type FillPopEnvelope } from '../bead-render.js';
import { withAlpha, type BeadInks, type BeadsPalette } from '../palette.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
export const PLAN_D_URGENT_GLOW = PLAY_PLAN_D_TOKENS.urgentGlow;
export const PLAN_D_BRASS_RIVET = PLAY_PLAN_D_TOKENS.brassRivet;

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
 * 提示环外缘按格距钳位（[2026-12-24 用户反馈 #2] 相邻格蓝环不得重叠）：
 * `drawStateRing` 以描边中线画边长为 `size` 的圆角矩形，外缘半径 = `size / 2 + lineWidth / 2`；
 * 要求外缘 ≤ `gridPitch / 2 − 1`（相邻格环间留 2px 槽隙）⇒ 最大 `size = gridPitch − lineWidth − 2`。
 */
export function ringFitSize(desired: number, lineWidth: number, gridPitch: number): number {
    const max = gridPitch - lineWidth - 2;
    return max > 0 && desired > max ? max : desired;
}

/**
 * `[WXG-T-1424 · 裁定 B 全通道环钳位]` 圆形描边环外缘钳位：`builder.circle` 的 `r` 为中线半径，
 * 外缘 = `r + lineWidth / 2` ⇒ 与 `ringFitSize` 同一把尺（外缘 ≤ 格距/2 − 1px，邻格留 2px 槽隙）。
 */
export function ringFitRadius(desired: number, lineWidth: number, gridPitch: number): number {
    return ringFitSize(desired * 2, lineWidth, gridPitch) / 2;
}

/**
 * [2026-12-20 用户裁定] 闲置提示环（双档实现，默认 `'A'`，一键切 `'B'`）：
 * - 白衬（`palette.panel`）+ 加粗 `palette.hintBlue` 主环 + 柔和呼吸（D1 退静态）。
 * - `'B'` 档额外叠一圈单向淡出外扩脉冲框（≤3Hz，零分配）。
 * - [2026-12-24 #2] 主环 / 脉冲环外缘均按 `gridPitch` 钳位（`ringFitSize`），相邻格不再重叠。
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
    gridPitch: number = size,
): void {
    const style = IDLE_HINT_STYLES[tier];
    const b = reduce ? style.alphaStatic : breathe(clock, style.periodMs, style.alphaMin, style.alphaMax);
    const s = ringFitSize(size * style.sizeScale, style.haloLineWidth, gridPitch);
    drawStateRing(builder, cx, cy, s, palette.panel, style.haloAlphaScale * b, style.haloLineWidth);
    drawStateRing(builder, cx, cy, s, palette.hintBlue, b, style.mainLineWidth);
    if (style.pulseEnabled && !reduce) {
        const p = ((clock % style.pulsePeriodMs) + style.pulsePeriodMs) % style.pulsePeriodMs / style.pulsePeriodMs;
        const ease = 1 - (1 - p) * (1 - p);
        const rs = ringFitSize(s + size * style.pulseExpand * ease, style.pulseLineWidth, gridPitch);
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


/** 方案 D 9-slice 实底暖木外框：渐变/双层暖木底 + 顶高光 + 深胡桃描边 + 四角固定黄铜铆钉。 */
export function drawWoodFrame9s(
    builder: RenderModelBuilder,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    strokeWidth: number,
    rivetSize: number,
    rivetInset: number,
    shadowAlpha: number,
): void {
    builder.rect(x, y - 3, w, h, {
        fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, shadowAlpha),
        radius,
    });
    builder.rect(x, y, w, h, {
        fill: WOOD_CONTROL_INK.confirmBg,
        stroke: WOOD_CONTROL_INK.confirmStroke,
        lineWidth: strokeWidth,
        radius,
    });
    builder.rect(x + 14, y + h - 7, Math.max(0, w - 28), 3, {
        fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.55),
        radius: 1.5,
    });
    const r = rivetSize / 2;
    const cxL = x + rivetInset + r;
    const cxR = x + w - rivetInset - r;
    const cyB = y + rivetInset + r;
    const cyT = y + h - rivetInset - r;
    builder.circle(cxL, cyT, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
    builder.circle(cxR, cyT, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
    builder.circle(cxL, cyB, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
    builder.circle(cxR, cyB, r, { fill: PLAN_D_BRASS_RIVET, stroke: WOOD_CONTROL_INK.confirmStroke, lineWidth: 1 });
}

/** 顶部闹钟胶囊垂直中心：小游戏真机有 safeTop/capsuleBottom 时紧贴安全区域 top 下方，静态基线回落齿轮同高。 */
export function hudTimerCy(snap: BeadsSnapshot): number {
    const gearCy = DESIGN_H + snap.hudDy - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
    if (!(snap.safeTop > 0 || snap.capsuleBottom > 0)) return gearCy;
    const screenH = DESIGN_H + snap.hudDy + snap.capsuleBottom;
    const safeTopLimit = screenH - (snap.safeTop > 0 ? snap.safeTop : 0) - MENU_PLACEMENT.safeGap;
    return safeTopLimit - TIMER_CAPSULE.h / 2;
}

/** F7② 8 齿齿轮（accent_purple，Ø48）：hub + 均匀齿线 + 中心孔（程序化，零资产）。
 * ⚙ 导出口径（2026-10-13 顶栏实装）：主菜单左上设置钮共用本函数 ⇒ 两屏齿轮画法单源（入口语义仍不合并，§5.1b 收口 ③）。 */
export function drawGear(builder: RenderModelBuilder, cx: number, cy: number, palette: BeadsPalette): void {
    for (let i = 0; i < GEAR_TEETH; i++) {
        const deg = ((i * 360) / GEAR_TEETH + 22.5) * (Math.PI / 180); // 半齿偏移避免针朝正上
        const cos = Math.cos(deg);
        const sin = Math.sin(deg);
        builder.line(cx + GEAR_TEETH_R0 * cos, cy + GEAR_TEETH_R0 * sin, cx + GEAR_TEETH_R1 * cos, cy + GEAR_TEETH_R1 * sin, palette.accentPurple, GEAR_TEETH_W);
    }
    builder.circle(cx, cy, GEAR_HUB_R, { fill: palette.accentPurple });
    builder.circle(cx, cy, GEAR_HOLE_R, { fill: palette.panel });
}

/** `[WXG-T-1291 · spec §3.5-8]` 3 张暖木铜牌 / 锻金匾 / 新纪录切图的九宫格端点帽（源纹 px）。 */
export const FLOW_PLAQUE_WOOD_SLICE = nineSliceFx(60, 50);
export const FLOW_PLAQUE_GOLD_SLICE = nineSliceFx(70, 53);

/** 视图只缓存布局派生物（⛔ 不持游戏状态）；容量不变时复用同一对象与闭包。 */
let flightTrayRows = -1;
let flightTrayLayout = trayLayout(1);

export function flightTrayLayoutFor(rows: number): typeof flightTrayLayout {
  if (rows !== flightTrayRows) {
    flightTrayRows = rows;
    flightTrayLayout = trayLayout(rows);
  }
  return flightTrayLayout;
}

export function boardCenterX(snap: BeadsSnapshot, col: number): number {
  return snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
}

export function boardCenterY(snap: BeadsSnapshot, row: number): number {
  return snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
}

export function flightIndexForTray(snap: BeadsSnapshot, slot: number): number {
  if (snap.flightCount <= 0) return -1;
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY && snap.flightSlots[i] === slot) return i;
  }
  return -1;
}

export const flightPopScratch: FillPopEnvelope = {
  scale: 1,
  contactAlpha: 0,
  contactWidth: 0,
  shadowAlpha: 0,
  shadowDy: 0,
};
