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
import { DESIGN_H, DESIGN_W } from '../../config/tuning/layout.js';
import { GEAR_HOLE_R, GEAR_HUB_R, GEAR_TEETH, GEAR_TEETH_R0, GEAR_TEETH_R1, GEAR_TEETH_W, TIMER_CAPSULE } from '../../config/tuning/menu-shop-cat.js';
import { MENU_PLACEMENT } from '../../config/tuning/menu-showcase.js';
import { SELECT_LIFT_ANGLE } from '../../config/tuning/motion-feedback.js';
import { FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_KIND_TRAY_TO_BOARD, FLIGHT_POOL_MAX, FLOW_COMBO_CRIT_BOUNCE_MS, FLOW_COMBO_CRIT_PARTICLE_BASE_RAD, FLOW_COMBO_CRIT_PARTICLE_COUNT, FLOW_COMBO_CRIT_PARTICLE_R0_PX, FLOW_COMBO_CRIT_PARTICLE_R1_PX, FLOW_COMBO_CRIT_PARTICLE_REACH_PX, FLOW_COMBO_CRIT_PARTICLE_SPREAD_DEG, FLOW_COMBO_CRIT_REDUCE_HIGHLIGHT_MS, FLOW_COMBO_CRIT_SCALE_MAX, FLOW_COMBO_CRIT_TOTAL_MS, FLOW_FEVER_RIM_PERIOD_MS } from '../../config/tuning/motion-flight.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { HINT_PULSE_MS } from '../../config/tuning/motion-hint.js';
import { IRON_FRAME_FIT_SCALE } from '../../config/tuning/motion-wave.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { drawLiftBeadShadow, type FillPopEnvelope } from '../bead-render.js';
import { menuBitmapReady } from '../bitmap-ready.js';
import { withAlpha, type BeadInks, type BeadsPalette } from '../palette.js';
import { COMBO_PLAQUE_INK, PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { estimateLabelWidth } from '../wood-controls.js';
export { ringFitRadius, drawIdleHintRing } from '../locate-vfx.js';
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
    frameFill: string = WOOD_CONTROL_INK.confirmBg,
): void {
    builder.rect(x, y - 3, w, h, {
        fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, shadowAlpha),
        radius,
    });
    builder.rect(x, y, w, h, {
        fill: frameFill,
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
export const FLOW_PLAQUE_WOOD_SLICE = nineSliceFx(56, 40);
export const FLOW_PLAQUE_GOLD_SLICE = nineSliceFx(72, 48);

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

/** 托→盘在途且仍在错峰等待起飞（`flightProgress <= 0`）：珠应留在原槽可见，直到刷子扫过才离槽。 */
export function waitingTrayTakeoffFlight(snap: Readonly<BeadsSnapshot>, slot: number): number {
  if (snap.flightCount <= 0 || snap.reduceMotion) return -1;
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    if (
      snap.flightKinds[i] === FLIGHT_KIND_TRAY_TO_BOARD &&
      snap.flightSlots[i] === slot &&
      snap.flightProgress[i]! <= 0
    ) return i;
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

/** `[WXG-T-1291 · spec §3.5-2 / WXG-T-1489]` 暖木心流胶囊几何（236×42，放大字号+严格居中）。 */
const FLOW_CAPSULE_W = 236;
const FLOW_CAPSULE_H = 42;
const FLOW_CAPSULE_GAP = 10;
const FLOW_CAPSULE_BADGE_W = 62;
const FLOW_CAPSULE_BAR_H = 5;
const FLOW_CAPSULE_FONT = 'bold 22px sans-serif';
const FLOW_CAPSULE_BADGE_FONT = 'bold 19px sans-serif';
const FLOW_CAPSULE_FONT_CRIT = 'bold 25px sans-serif';
const FLOW_CAPSULE_BADGE_FONT_CRIT = 'bold 22px sans-serif';
/** `[WXG-T-1424 · #18]` 暴击暖金粒子模块级定长池（`x,y` 交错；⚠ 立即消费，热路径零分配）。 */
const _critParticleXY = new Float32Array(FLOW_COMBO_CRIT_PARTICLE_COUNT * 2);
const CRIT_SPREAD_RAD = (FLOW_COMBO_CRIT_PARTICLE_SPREAD_DEG * Math.PI) / 180;

/**
 * `[WXG-T-1291 · spec §3.5-2]` 暖木心流胶囊：暗胡桃木底 + 锻金描边 + 左侧倍率徽标
 * （×1.5 / ×2.5 / ×4 / ×5）+ 右侧「连击 ×N」+ 底部 5px 实时收缩熔金进度条。
 * `[WXG-T-1424 · #18]` 暴击增量动效：`scale 1.00→1.18→1.00`（180ms 单峰）+ 进度条头
 * ±35° 喷 8 枚暖金粒子（360ms，模块级 `Float32Array` 池零分配）；`reduceMotion` 走静态
 * 瞬跳描边高亮 200ms（不弹跳不喷粒）。`flowComboCritProgress = 0` 时几何与旧版逐字节一致。
 * 仅 `mode === 'normal' && flowComboTier >= 1 && flowComboWindowRatio > 0` 绘制，
 * 其余（静态默认帧 / 冲刺 / 禅意 / 每日）**零图元**；`reduceMotion` 静态无闪动。
 */
export function drawFlowComboCapsule(builder: RenderModelBuilder, snap: BeadsSnapshot, timerCy: number): void {
    if (snap.mode !== 'normal' || snap.flowComboTier < 1 || snap.flowComboWindowRatio <= 0) return;
    const ratio = Math.max(0, Math.min(1, snap.flowComboWindowRatio));
    const critP = snap.flowComboCritProgress > 0 && snap.flowComboCritProgress < 1 ? snap.flowComboCritProgress : 0;
    const critElapsedMs = critP * FLOW_COMBO_CRIT_TOTAL_MS;
    let cs = 1;
    let critFlash = false;
    if (critP > 0) {
        if (snap.reduceMotion) {
            critFlash = critElapsedMs < FLOW_COMBO_CRIT_REDUCE_HIGHLIGHT_MS;
        } else if (critElapsedMs < FLOW_COMBO_CRIT_BOUNCE_MS) {
            cs = 1 + (FLOW_COMBO_CRIT_SCALE_MAX - 1) * Math.sin((Math.PI * critElapsedMs) / FLOW_COMBO_CRIT_BOUNCE_MS);
        }
    }
    const critFont = cs > 1.09;
    const x0 = DESIGN_W / 2 - FLOW_CAPSULE_W / 2;
    // `[WXG-T-1434]` 锚于新版完成度进度条下方（顶缘 = barY − 10，barY = timerCy − h/2 − 22 − 28）。
    const barY = timerCy - TIMER_CAPSULE.h / 2 - 50;
    const y0 = barY - FLOW_CAPSULE_GAP - FLOW_CAPSULE_H;
    const cy0 = y0 + FLOW_CAPSULE_H / 2;
    const w = FLOW_CAPSULE_W * cs;
    const h = FLOW_CAPSULE_H * cs;
    const x = cs === 1 ? x0 : DESIGN_W / 2 - w / 2;
    const y = cs === 1 ? y0 : cy0 - h / 2;
    // 暗胡桃木底 + 锻金描边（`[WXG-T-1291 · spec §3.5-8]` K-253 双腿：Lv1–Lv2 暖木 9-slice /
    // Lv3–Lv4 锻金 9-slice；缺图走程序化暗胡桃木圆角）。
    const capsuleTex = snap.flowComboTier >= 3
        ? DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold
        : DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood;
    const hasBitmap = menuBitmapReady(capsuleTex);
    const onGoldBitmap = snap.flowComboTier >= 3 && hasBitmap;
    if (hasBitmap) {
        builder.blit(capsuleTex, x, y, w, h, {
            fx: snap.flowComboTier >= 3 ? FLOW_PLAQUE_GOLD_SLICE : FLOW_PLAQUE_WOOD_SLICE,
        });
    } else {
        builder.rect(x, y, w, h, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.94),
            stroke: WOOD_CONTROL_INK.goldAccent,
            lineWidth: 2,
            radius: h / 2,
        });
    }
    const textCy = y + 9 * cs + (h - 9 * cs) * 0.5;
    // 左侧倍率徽标（×1.5 / ×2.5 / ×4 / ×5；金底走深咖高对比字色，避免被位图压底发虚）。
    const badgeX = x + 10 * cs;
    const badgeH = 24 * cs;
    const badgeY = textCy - badgeH / 2;
    builder.rect(badgeX, badgeY, FLOW_CAPSULE_BADGE_W * cs, badgeH, {
        fill: WOOD_CONTROL_INK.confirmBg,
        stroke: WOOD_CONTROL_INK.amberTabBorder,
        lineWidth: 1.5,
        radius: badgeH / 2,
    });
    const mult = snap.flowComboMultiplier;
    const multLabel = mult >= 5 ? '×5' : mult >= 4 ? '×4' : mult >= 2.5 ? '×2.5' : '×1.5';
    builder.text(badgeX + (FLOW_CAPSULE_BADGE_W * cs) / 2, textCy, multLabel, {
        fill: onGoldBitmap ? COMBO_PLAQUE_INK.lv3Text : WOOD_CONTROL_INK.goldAccent,
        font: critFont ? FLOW_CAPSULE_BADGE_FONT_CRIT : FLOW_CAPSULE_BADGE_FONT,
        align: 'center',
        baseline: 'middle',
    });
    // 右侧「连击 ×N」：在右半区严格水平 + 垂直居中，金底切深咖高对比字色。
    const rightCx = x + (10 + FLOW_CAPSULE_BADGE_W + 6) * cs + (w - (26 + FLOW_CAPSULE_BADGE_W) * cs) * 0.5;
    builder.text(rightCx, textCy, `连击 ×${snap.flowComboStreak}`, {
        fill: onGoldBitmap ? COMBO_PLAQUE_INK.lv3Text : WOOD_CONTROL_INK.contentText,
        font: critFont ? FLOW_CAPSULE_FONT_CRIT : FLOW_CAPSULE_FONT,
        align: 'center',
        baseline: 'middle',
    });
    // 底部 5px 实时收缩熔金进度条（reduceMotion 静态同终值）。
    const trackW = w - 20 * cs;
    const trackX = x + 10 * cs;
    const trackY = y + 4 * cs;
    const barH = FLOW_CAPSULE_BAR_H * cs;
    builder.rect(trackX, trackY, trackW, barH, {
        fill: withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.45),
        radius: barH / 2,
    });
    const fillW = trackW * ratio;
    if (fillW > 0) {
        builder.rect(trackX, trackY, fillW, barH, {
            fill: WOOD_CONTROL_INK.goldAccent,
            radius: barH / 2,
        });
    }
    if (critFlash) {
        // reduceMotion 静态瞬跳高亮：零位移零缩放，只叠外描边 200ms。
        builder.rect(x, y, w, h, {
            stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.9),
            lineWidth: 3,
            radius: h / 2,
        });
    } else if (critP > 0 && !snap.reduceMotion) {
        // 进度条头沿 ±35° 扇形喷 8 枚暖金粒子（360ms ease-out；池写后立即消费 ⇒ 零分配）。
        const ease = 1 - (1 - critP) * (1 - critP);
        const headX = trackX + fillW;
        const headY = trackY + barH / 2;
        for (let i = 0; i < FLOW_COMBO_CRIT_PARTICLE_COUNT; i += 1) {
            const f = (i / (FLOW_COMBO_CRIT_PARTICLE_COUNT - 1)) * 2 - 1;
            const ang = FLOW_COMBO_CRIT_PARTICLE_BASE_RAD + f * CRIT_SPREAD_RAD;
            const dist = FLOW_COMBO_CRIT_PARTICLE_REACH_PX * ((i & 1) === 0 ? 1 : 0.72) * ease;
            _critParticleXY[i * 2] = headX + Math.cos(ang) * dist;
            _critParticleXY[i * 2 + 1] = headY + Math.sin(ang) * dist;
        }
        const a = 1 - critP;
        const pr = FLOW_COMBO_CRIT_PARTICLE_R0_PX + (FLOW_COMBO_CRIT_PARTICLE_R1_PX - FLOW_COMBO_CRIT_PARTICLE_R0_PX) * critP;
        for (let i = 0; i < FLOW_COMBO_CRIT_PARTICLE_COUNT; i += 1) {
            builder.circle(_critParticleXY[i * 2]!, _critParticleXY[i * 2 + 1]!, pr, {
                fill: withAlpha(i % 3 === 0 ? WOOD_CONTROL_INK.contentText : WOOD_CONTROL_INK.goldAccent, a),
            });
        }
    }
}

/**
 * `[WXG-T-1428 · spec §3.2]` Scene 5 时钟下方紧凑轻标（心流奖励 / 连击加时 +Xs，停 1100ms；原地合并）。
 * 只读 `timerBonusKind/Seconds/Progress`；非激活/越界零图元（默认帧零漂移）；reduceMotion 静态满 α。
 */
export function drawTimerBonusLabel(builder: RenderModelBuilder, snap: BeadsSnapshot, timerCy: number): void {
    const kind = snap.timerBonusKind;
    const p = snap.timerBonusProgress;
    const sec = Math.round(snap.timerBonusSeconds);
    if (kind <= 0 || p <= 0 || !(sec > 0)) return;
    const a = snap.reduceMotion ? 1 : p > 0.85 ? (1 - p) / 0.15 : 1;
    const label = `${kind === 2 ? '连击加时' : '心流奖励'} +${sec}s`;
    const font = 'bold 20px sans-serif';
    const w = estimateLabelWidth(label, font) + 28;
    const h = 28;
    const cx = DESIGN_W / 2;
    // `[WXG-T-1434]` 心流胶囊活跃时避让至其下方，非活跃时锚于进度条下方，两者零叠压。
    const barY = timerCy - TIMER_CAPSULE.h / 2 - 50;
    const flowActive = snap.mode === 'normal' && snap.flowComboTier >= 1 && snap.flowComboWindowRatio > 0;
    const cy = flowActive
        ? barY - FLOW_CAPSULE_GAP - FLOW_CAPSULE_H - 22
        : barY - 24;
    builder.rect(cx - w / 2, cy - h / 2, w, h, {
        fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.92 * a),
        stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, a),
        lineWidth: 1.5,
        radius: h / 2,
    });
    builder.text(cx, cy, label, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, a), font, align: 'center', baseline: 'middle' });
}

export interface IronMountFrameRect { x: number; y: number; w: number; h: number; cx: number; cy: number; inset: number; }
/** 计算成品展厅木框包围盒（Y-up）：按实际缩放后的非 void 豆面精确包围盒 + 比例画芯留白与厚实木框宽，严钳于进度条与托盘间。 */
export function computeIronMountFrame(
    snap: BeadsSnapshot, boardScale: number, trayTopY: number, hudBottomY: number, out: IronMountFrameRect, stage = 4,
): IronMountFrameRect {
    const rows = snap.gridRows, cols = snap.gridCols, pitch = snap.gridPitch, cell = snap.gridCell;
    const bCx = snap.gridLeft + (pitch * (cols - 1) + cell) * 0.5;
    const bCy = snap.gridTop - (pitch * (rows - 1) + cell) * 0.5;
    let rMin = rows, rMax = -1, cMin = cols, cMax = -1;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        if (!snap.cells[i * cols + j]!.void) { if (i < rMin) rMin = i; if (i > rMax) rMax = i; if (j < cMin) cMin = j; if (j > cMax) cMax = j; }
    }
    if (rMax < rMin) { rMin = 0; rMax = rows - 1; cMin = 0; cMax = cols - 1; }
    const fitS = stage === 4 ? Math.max(IRON_FRAME_FIT_SCALE, boardScale) : IRON_FRAME_FIT_SCALE;
    const artX0 = bCx + (snap.gridLeft + pitch * cMin - bCx) * fitS, artX1 = bCx + (snap.gridLeft + pitch * cMax + cell - bCx) * fitS;
    const artY0 = bCy + (snap.gridTop - pitch * rMax - cell - bCy) * fitS, artY1 = bCy + (snap.gridTop - pitch * rMin - bCy) * fitS;
    const minArt = Math.max(120, Math.min(artX1 - artX0, artY1 - artY0));
    const ins = Math.max(22, Math.min(30, Math.round(minArt * 0.085)));
    const matX = Math.max(22, Math.min(34, Math.round(minArt * 0.10))), matTop = Math.max(20, Math.min(32, Math.round(minArt * 0.09))), matBot = Math.max(36, Math.min(48, Math.round(minArt * 0.13)));
    const x0 = Math.max(24, artX0 - matX - ins), x1 = Math.min(DESIGN_W - 24, artX1 + matX + ins);
    const y0 = Math.max(trayTopY + 8, artY0 - matBot - ins), y1 = Math.min(hudBottomY - 8, artY1 + matTop + ins);
    const w = Math.max(160, x1 - x0), h = Math.max(160, y1 - y0);
    out.x = x0; out.y = y0; out.w = w; out.h = h; out.cx = x0 + w * 0.5; out.cy = y0 + h * 0.5; out.inset = ins;
    return out;
}
