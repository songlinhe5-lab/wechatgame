/**
 * 对局页飞行珠与连击特效绘制域（[WXG-T-1388 · Wave C1-R2] spec §3.2）：自 `view/play-page.ts` **逐字搬出**。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'`；跨域共享纯工具一律走 `./shared.js`。
 * 热路径零分配（scratch 全模块级）、零裸 hex；命令流与 Base 逐字节等价。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { BEAD_SIZE_SMALL } from '../../config/tuning/bead-style.js';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { TRAY_COLS, TRAY_SLOT, trayPreviewFits } from '../../config/tuning/board-tray.js';
import { DESIGN_W, HUD_BAND, PUZZLE_BAND, TRAY_BAND } from '../../config/tuning/layout.js';
import { COMBO_SWEEP_ALPHA_MAX, COMBO_TOAST_OFFSET_Y } from '../../config/tuning/motion-feedback.js';
import { FLIGHT_ARC_DIST_RATIO, FLIGHT_ARC_MAX_PX, FLIGHT_ARC_MIN_PX, FLIGHT_KIND_BOARD_TO_BOARD, FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_KIND_TRAY_TO_BOARD, FLIGHT_POOL_MAX, FLIGHT_TRAIL_ALPHAS, FLIGHT_TRAIL_LAG_STEP, FLIGHT_TRAIL_MIN_DIST_CELLS, FLIGHT_TRAIL_RADIUS_RATIOS, FLIGHT_TRAIL_STEPS, FLOW_FEVER_RIM_PERIOD_MS } from '../../config/tuning/motion-flight.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../config/tuning/visual.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../config/vfx-themes.js';
import {
    comboBurst,
    comboPulseEnvelope,
    comboStarCount,
    comboStarInto,
    comboToastEnvelopeInto,
    comboToastText,
    type ComboStarSample,
    type ComboToastSample,
} from '../../systems/combo-vfx.js';
import { drawFilledBead, type FilledBeadOptions } from '../bead-render.js';
import { menuBitmapReady } from '../meta-widgets.js';
import {
    BEAD_HIGHLIGHT_HEX,
    DEMO_BEAD_INKS,
    endpointOf,
    withAlpha,
    type BeadInks,
} from '../palette.js';
import { flightArcScale, timeFlyPointInto, type TimeFlyPoint } from '../scene-vfx.js';
import {
    boardCenterX,
    boardCenterY,
    celadonRimAlpha,
    comboBoardRect,
    comboBoardRectInto,
    flightTrayLayoutFor,
    FLOW_PLAQUE_GOLD_SLICE,
    FLOW_PLAQUE_WOOD_SLICE,
    hudTimerCy,
    PLAN_D_URGENT_GLOW,
    urgentRimAlpha,
} from './shared.js';

// #region flying-beads 飞行珠顶层绘制
// ────────────────────────────────────────────── TODO-FLOW-04 飞行珠顶层绘制

const flightDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
  targetColorIdx: 0,
  size: BEAD_CELL,
  inks: DEMO_BEAD_INKS,
  styleId: '',
  drawInset: BEAD_DRAW_INSET,
  hideHole: false,
  maskGauge: 'holed',
  dimMix: 0,
  lift: 0,
  liftX: 0,
  scale: 1,
};

function onScreen(x: number, y: number, size: number, height: number): boolean {
  const half = size / 2;
  return x >= -half && x <= DESIGN_W + half && y >= -half && y <= height + half;
}

/**
 * [WXG-T-1149 · TODO-FLOW-04] 三路径飞行珠。只读快照推导几何；盘/托目标在飞行期由
 * `drawGrid` / `drawTray` 隐藏，到达后本函数不再画珠，目标格接 `flightPopProgress` 的 fillPop。
 * 独立容器让 tint blit 落 `BlitLayerUI`（默认通道之后）⇒ 真机上也是顶层，不靠命令序猜层序。
 *
 * `[WXG-T-1169 · 用户 2026-12-04 裁定]` 按目的地拆两路（同函数 `toTray` 过滤）：
 * - `toTray=false`（容器 `flights`，画在 `drawTray` **前**）：tray→board / board→board
 *   ⇒ 托盘面板（后画的 Graphics）恒遮住越区飞行段（真机 graphics > blit 通道序，T-1081 判例）；
 * - `toTray=true`（容器 `flightsTray`，画在 `drawTray` **后**）：board→tray ⇒ 骑在面板上落进坑。
 * `[WXG-T-1182 · P2-A]` toTray 路改为**本路有活跃珠才成对**开容器（预扫见下）⇒ 纯 tray→board
 * 帧省 2 条空容器命令；toGrid 路无容器不变。`beadCellSet` 排除与 S7 存在性断言不破坏；
 * 静态金样帧 `flightCount === 0` 早退 ⇒ `CONTAINER_EXPECT` 不变。
 */
export function drawFlights(builder: RenderModelBuilder, snap: BeadsSnapshot, inks: BeadInks, toTray: boolean): void {
  if (snap.flightCount <= 0 || snap.reduceMotion) return;
  const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
  const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
  const lay = flightTrayLayoutFor(rows);
  const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;
  // `[WXG-T-1154 · P0-6]` 容器门不得挂 `socketTintArmActive()`（原门使 `carrier=off`
  // 矢量臂飞行珠留在 `tray` 之下被托盘遮挡）；静态金样帧 `flightCount === 0` 在上方
  // 早退 ⇒ 不产生任何 container/containerEnd 命令，`CONTAINER_EXPECT` 不变。
  // `[WXG-T-1169]` 仅 toTray 路开容器（`flightsTray`，容器子树在默认通道之后 ⇒ 真机也压过
  // 托盘面板）；toGrid 路**不开容器** ⇒ 珠 blit 走默认通道，恒被托盘面板（Graphics）遮住
  //（矢量臂 = 命令序，tint 臂 = 通道序，双臂一致）。
  // `[WXG-T-1182 · P2-A]` 开容器前预扫本路活跃珠（判定与下方循环体过滤 L770/L772 逐字
  // 同口径；标量循环 + break，零分配）；零活跃 ⇒ 整路不发任何命令（含容器对）。
  if (toTray) {
    let active = false;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY && snap.flightProgress[i]! < 1) { active = true; break; }
    }
    if (!active) return;
    builder.beginContainer('flightsTray');
  }
  flightDraft.flight = true; // 模块级共享槽，本函数唯一消费者 ⇒ 置一次即可
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    const kind = snap.flightKinds[i]!;
    if (kind === 0) continue; // 物理槽空洞 ≠ 活跃序列前缀
    // `[WXG-T-1169]` 目的地过滤：本函数只画本路 kind。
    if ((kind === FLIGHT_KIND_BOARD_TO_TRAY) !== toTray) continue;
    const progress = snap.flightProgress[i]!;
    if (progress >= 1) continue; // 已触底 ⇒ 目标格自己画 + fillPop
    const colorIdx = snap.flightColors[i]!;
    let fromX: number;
    let fromY: number;
    let toX: number;
    let toY: number;
    let fromSize: number;
    let toSize: number;
    // 弧线凸向（+1 = 下凸）：盘→盘两格都在珠面，下凸会把珠子压进底槽面板上方
    //（[WXG-T-1169] 后 toGrid 路虽已走面板之下通道，下凸弧仍会穿珠面自身 ⇒ 保持上凸抛物线）。
    let arcSign = 1;

    if (kind === FLIGHT_KIND_BOARD_TO_TRAY) {
      fromX = boardCenterX(snap, snap.flightFromCols[i]!);
      fromY = boardCenterY(snap, snap.flightFromRows[i]!);
      const slot = snap.flightSlots[i]!;
      toX = lay.slotCenterX(slot % TRAY_COLS);
      toY = lay.slotCenterY(Math.floor(slot / TRAY_COLS));
      fromSize = snap.gridCell;
      toSize = TRAY_SLOT;
      if (!onScreen(fromX, fromY, fromSize, builder.height)) {
        // `[BUGFIX 2026-12-05 · 用户报「移动豆子超过20颗时部分豆子直接出现在空槽」]`
        // 屏外起点 ⇒ **钳到屏幕边缘后照常飞入**（旧口径把起点钉死在目标槽 ⇒ 整段
        // 飞行期静止画在槽上，读作「没飞直接变过去」；钳边后轨迹起点可见、无窜入感）。
        const half = fromSize / 2;
        fromX = Math.min(Math.max(fromX, half), DESIGN_W - half);
        fromY = Math.min(Math.max(fromY, half), builder.height - half);
      }
    } else if (kind === FLIGHT_KIND_TRAY_TO_BOARD) {
      const slot = snap.flightSlots[i]!;
      fromX = lay.slotCenterX(slot % TRAY_COLS);
      fromY = lay.slotCenterY(Math.floor(slot / TRAY_COLS));
      toX = boardCenterX(snap, snap.flightToCols[i]!);
      toY = boardCenterY(snap, snap.flightToRows[i]!);
      fromSize = TRAY_SLOT;
      toSize = snap.gridCell;
      // 屏外目标 ⇒ 瞬落。仍发目标珠命令：相机移入后不会留下“目标被隐藏、飞行已跳过”的空洞。
      if (!onScreen(toX, toY, toSize, builder.height)) {
        flightDraft.targetColorIdx = colorIdx;
        flightDraft.size = toSize;
        flightDraft.inks = inks;
        flightDraft.styleId = snap.beadStyle;
        flightDraft.drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
        flightDraft.hideHole = sizeSmall;
        flightDraft.maskGauge = sizeSmall ? 'holeless' : 'holed';
        flightDraft.dimMix = 0;
        flightDraft.lift = 0;
        flightDraft.liftX = 0;
        flightDraft.scale = 1;
        drawFilledBead(builder, toX, toY, colorIdx, flightDraft);
        continue;
      }
    } else if (kind === FLIGHT_KIND_BOARD_TO_BOARD) {
      fromX = boardCenterX(snap, snap.flightFromCols[i]!);
      fromY = boardCenterY(snap, snap.flightFromRows[i]!);
      toX = boardCenterX(snap, snap.flightToCols[i]!);
      toY = boardCenterY(snap, snap.flightToRows[i]!);
      fromSize = snap.gridCell;
      toSize = snap.gridCell;
      arcSign = -1; // [BUGFIX] 盘→盘弧线向上凸（⛔ 下凸穿越底槽区域）
      if (!onScreen(fromX, fromY, fromSize, builder.height)) {
        // `[BUGFIX 2026-12-05]` 屏外起点同盘→托口径：钳到屏幕边缘飞入（旧 22px 头顶
        // 瞬现下落读作「直接出现在空槽」）。
        const half = fromSize / 2;
        fromX = Math.min(Math.max(fromX, half), DESIGN_W - half);
        fromY = Math.min(Math.max(fromY, half), builder.height - half);
      }
    } else {
      continue;
    }

    const eased = 1 - (1 - progress) * (1 - progress);
    const x = fromX + (toX - fromX) * eased;
    const y = fromY + (toY - fromY) * eased;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const arc = Math.max(FLIGHT_ARC_MIN_PX, Math.min(FLIGHT_ARC_MAX_PX, Math.hypot(dx, dy) * FLIGHT_ARC_DIST_RATIO));
    const size = fromSize + (toSize - fromSize) * eased;
    // `[WXG-T-1285 · spec §3.5]` J4-1 高度透视缩放：只乘尺寸（`flightDraft.size`），
    // 抛物线中心 `(x, y + arcSign × sin(πp) × arc)` 逐像素不变 ⇒ 兼容既有飞行几何断言；
    // `reduceMotion` 已在函数头早退 ⇒ 包络恒 1 分支结构性不可达（防御零成本）。
    const arcS = flightArcScale(progress, snap.reduceMotion);
    flightDraft.targetColorIdx = colorIdx;
    flightDraft.size = size * arcS;
    flightDraft.inks = inks;
    flightDraft.styleId = snap.beadStyle;
    flightDraft.drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
    flightDraft.hideHole = sizeSmall;
    flightDraft.maskGauge = sizeSmall ? 'holeless' : 'holed';
    flightDraft.dimMix = 0;
    flightDraft.lift = 0;
    flightDraft.liftX = 0;
    flightDraft.scale = 1;
    // `[WXG-T-1285 · spec §3.5]` J4-1 中长距 3 节零分配微光尾迹（`drawFilledBead` 之前 ⇒
    // 主珠压尾迹之上）：`t = progress − (step + 1) × FLIGHT_TRAIL_LAG_STEP`，同式 eased 弧线
    // 回放；短距（`< FLIGHT_TRAIL_MIN_DIST_CELLS × gridCell`）零尾迹圆点。墨 = 珠色
    // `lit` 端点（⛔ 零裸 hex）；`reduceMotion` 期本函数头部已整路早退 ⇒ 条件恒可满足。
    if (Math.hypot(dx, dy) >= FLIGHT_TRAIL_MIN_DIST_CELLS * snap.gridCell) {
        const trailInk = endpointOf(inks, colorIdx).lit;
        for (let st = 0; st < FLIGHT_TRAIL_STEPS; st++) {
            const t = progress - (st + 1) * FLIGHT_TRAIL_LAG_STEP;
            if (t <= 0) continue;
            const te = 1 - (1 - t) * (1 - t);
            builder.circle(
                fromX + dx * te,
                fromY + dy * te + arcSign * Math.sin(Math.PI * t) * arc,
                size * FLIGHT_TRAIL_RADIUS_RATIOS[st]!,
                { fill: withAlpha(trailInk, FLIGHT_TRAIL_ALPHAS[st]!) },
            );
        }
    }
    drawFilledBead(builder, x, y + arcSign * Math.sin(Math.PI * progress) * arc, colorIdx, flightDraft);
  }
  if (toTray) builder.endContainer();
}
// #endregion
// #region combo-vfx 连击特效与时间飞字
// ────────────────────── S7 combo VFX（score-combo §2.5 · WXG-T-1286 spec §3.4 重做）──────────────────────

// ── scratch（K-258：槽位与源类型同形，模块级预分配复用；`polygon()` 建令当刻拷贝值语义）──
const comboStarSample: ComboStarSample = { x: 0, y: 0, radius: 0, alpha: 0, rot: 0 };
const comboToastSample: ComboToastSample = { dy: 0, scale: 0, alpha: 0 };
/** `[WXG-T-1291]` 飞钟弧线采样复用槽（零分配）。 */
const timeFlyPoint: TimeFlyPoint = { x: 0, y: 0, alpha: 0 };
/** `[WXG-T-1291]` Lv4 Fever 盘缘温光呼吸参数（900ms / ≤1.5Hz，§3.8）。 */
const FLOW_FEVER_RIM_ALPHA_MID = 0.25;
const FLOW_FEVER_RIM_ALPHA_AMP = 0.09;
const FLOW_FEVER_RIM_ALPHA_STATIC = 0.24;
// `[WXG-T-1362]` 毕业灵光光韵盘缘呼吸参数（2400ms / 0.417Hz ≤ 3Hz §3.8，α ∈ [0.10, 0.22]）。
const FLOW_AURA_RIM_PERIOD_MS = 2400;
const FLOW_AURA_RIM_ALPHA_MID = 0.16;
const FLOW_AURA_RIM_ALPHA_AMP = 0.06;
const FLOW_AURA_RIM_ALPHA_STATIC = 0.14;
/** `[WXG-T-1291]` 暖木铜牌 / 锻金宽匾规格（design px）。 */
const FLOW_TOAST_PLATE_W_LV2 = 236;
const FLOW_TOAST_PLATE_W_LV3 = 272;
const FLOW_TOAST_PLATE_W_LV4 = 316;
const FLOW_TOAST_PLATE_H = 78;
const FLOW_TOAST_POINTS_FONT_SIZE = 20;
/** `[WXG-T-1291]` 暖木飘字光晕叠层 α（Lv3 2 层 / Lv4 3 层 = 0.18 / 0.11 / 0.06）。 */
const FLOW_TOAST_LV3_HALO_ALPHAS = [0.16, 0.09] as const;
const FLOW_TOAST_LV4_HALO_ALPHAS = [0.18, 0.11, 0.06] as const;
/** `[WXG-T-1291]` 飞钟微牌与随行微星规格（design px）；`[WXG-T-1424 · #16]` 微牌 46×26 → 76×42，字号 18 → 28px。 */
const TIME_FLY_PLATE_W = 76;
const TIME_FLY_PLATE_H = 42;
const TIME_FLY_LABEL_FONT = 'bold 28px sans-serif';
/** 菱形星芒 4 顶点 = 8 float。 */
const comboStarVerts: number[] = new Array(8).fill(0);
/** Lv3 45° 斜扫平行四边形 4 顶点 = 8 float。 */
const comboSweepVerts: number[] = new Array(8).fill(0);

/** 飘字横向钳制边距（spec §3.4：x ∈ [90, DESIGN_W − 90]）。 */
const COMBO_TOAST_X_MARGIN = 90;
/** 飘字字号基准（design px；弹入 scale 经字号呈现，`formatTime` 建串判例）。 */
const COMBO_TOAST_FONT_BASE = 34;
/** 四边灯晕单层厚（spec §3.4 T=14）。 */
const COMBO_HALO_W = 14;
/** Lv3 三层灯晕 α（由外向内递减，spec §3.4）。 */
const COMBO_HALO_ALPHAS = [0.20, 0.12, 0.06] as const;

/** 菱形 4 顶点写入 `out`（8 float；纵轴压扁 0.55，中心 `cx/cy`、半径 `r`、旋角 `rot`）。
 *  [T-Fix-02 · 一轮盲审 P1] 标准二维旋转：顶点 = `(±rx, 0)` 与 `(0, ±ry)` 各自整体旋 `rot`
 *  （旧式误把 `rx/ry` 拆到不同轴向 ⇒ `rot = π/4` 时退化为扁平水平矩形，波及微星/双星/星芒）。 */
function diamondVertsInto(out: number[], cx: number, cy: number, r: number, rot: number): void {
    const rx = r;
    const ry = r * 0.55;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    out[0] = cx + rx * c;
    out[1] = cy + rx * s;
    out[2] = cx - ry * s;
    out[3] = cy + ry * c;
    out[4] = cx - rx * c;
    out[5] = cy - rx * s;
    out[6] = cx + ry * s;
    out[7] = cy - ry * c;
}

/** 单枚暖金星芒：暖白芯 + `goldAccent` 金边（fill+stroke 单令；F6：暖橙仅珠子本体）。 */
function drawGoldStar(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    radius: number,
    alpha: number,
    rot: number,
    accent: string = WOOD_CONTROL_INK.goldAccent,
): void {
    if (alpha <= 0 || radius <= 0) return;
    diamondVertsInto(comboStarVerts, cx, cy, radius, rot);
    builder.polygon(comboStarVerts, {
        fill: withAlpha(BEAD_HIGHLIGHT_HEX, alpha),
        stroke: withAlpha(accent, 0.85 * alpha),
        lineWidth: 2,
    });
}

/** 格心 x（design 空间，与棋盘命中/绘制同源公式）。 */
function comboCellCenterX(snap: BeadsSnapshot, col: number): number {
    return snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
}

/** 格心 y（y-up：row 0 最高）。 */
function comboCellCenterY(snap: BeadsSnapshot, row: number): number {
    return snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
}

/**
 * 盘面四边暖金灯晕：外沿 `outset` 处起一条厚 `w` 的条带（四条 rect，角由横带覆盖）。
 * Lv3 三层（`outset` = 层号 × 14，α 由外向内递减）与高档微脉冲单层（α ≤ 0.14）共用。
 */
function drawBoardHalo(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    alpha: number,
    outset: number,
    w: number,
    accent: string = WOOD_CONTROL_INK.goldAccent,
): void {
    if (alpha <= 0) return;
    comboBoardRectInto(snap, comboBoardRect);
    const x0 = comboBoardRect[0]! - outset - w;
    const x1 = comboBoardRect[2]! + outset;
    const yB = comboBoardRect[1]! - outset;
    const yT = comboBoardRect[3]! + outset;
    const fill = withAlpha(accent, alpha);
    builder.rect(x0, yB - w, (x1 - x0) + w, w, { fill }); // 下（板外）
    builder.rect(x0, yT, (x1 - x0) + w, w, { fill }); // 上（板外）
    builder.rect(x0, yB, w, yT - yB, { fill }); // 左
    builder.rect(x1, yB, w, yT - yB, { fill }); // 右
}

/**
 * `[WXG-T-1350 · U1 / T-Fix-03]` 放大态告急「顶部 + 左右」U 型红晕边缘框（不含底边）：
 * 锚屏幕可视盘面带 `PUZZLE_BAND` 内沿三边（`x ∈ [0, DESIGN_W]`、`y ∈ [PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]`），
 * ⛔ 不取 `comboBoardRect` —— 放大态棋盘已滚出视口，按棋盘外沿绘制会整框落出屏外不可见。
 * 外羽化宽带 + 内实体贴边，纯珊瑚红（`PLAN_D_URGENT_GLOW` 既有 token，⛔ 禁金近珠面）。
 * `alpha` = 呼吸值 0.16↔0.34。
 */
function drawUrgentUTopRim(builder: RenderModelBuilder, alpha: number): void {
    if (!(alpha > 0)) return;
    const x0 = 0;
    const x1 = DESIGN_W;
    const yB = PUZZLE_BAND.yMin;
    const yT = PUZZLE_BAND.yMax;
    const bandW = DESIGN_W;
    const bandH = yT - yB;
    const inner = 6;
    const outer = 18;
    const solid = withAlpha(PLAN_D_URGENT_GLOW, alpha);
    const feather = withAlpha(PLAN_D_URGENT_GLOW, alpha * 0.45);
    // 外羽化（宽 18，内沿贴可视带三边）
    builder.rect(x0, yT - outer, bandW, outer, { fill: feather }); // 顶
    builder.rect(x0, yB, outer, bandH, { fill: feather }); // 左
    builder.rect(x1 - outer, yB, outer, bandH, { fill: feather }); // 右
    // 内实体（宽 6，压在外羽化内缘）
    builder.rect(x0, yT - inner, bandW, inner, { fill: solid });
    builder.rect(x0, yB, inner, bandH, { fill: solid });
    builder.rect(x1 - inner, yB, inner, bandH, { fill: solid });
}

/** `[WXG-T-1361 · M2]` 放大态贴 `PUZZLE_BAND` 顶部+左右淡青瓷细框（与 U1 同构，不含底边）。 */
function drawCeladonUTopRim(builder: RenderModelBuilder, alpha: number): void {
    if (!(alpha > 0)) return;
    const x0 = 0;
    const x1 = DESIGN_W;
    const yB = PUZZLE_BAND.yMin;
    const yT = PUZZLE_BAND.yMax;
    const bandW = DESIGN_W;
    const bandH = yT - yB;
    const inner = 4;
    const outer = 8;
    const solid = withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, alpha);
    const feather = withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, alpha * 0.45);
    builder.rect(x0, yT - outer, bandW, outer, { fill: feather });
    builder.rect(x0, yB, outer, bandH, { fill: feather });
    builder.rect(x1 - outer, yB, outer, bandH, { fill: feather });
    builder.rect(x0, yT - inner, bandW, inner, { fill: solid });
    builder.rect(x0, yB, inner, bandH, { fill: solid });
    builder.rect(x1 - inner, yB, inner, bandH, { fill: solid });
}

/**
 * 连击三档 + 高档续连微脉冲 + 短瞬工艺飘字的**可见部分**（WXG-T-1286 §3.4 重做）：
 *  · Lv1 `particles`：落点 6 枚暖金菱形星芒（`D1` 减半原地淡出）；
 *  · Lv2 `pseudoShake`：整屏 scale 仍由 `drawPlayPage` 头部经框架全局变换通道下发
 *    （`WXG-T-132` 案 B，本函数零变换）；**仅当 `comboVfxRow/Col >= 0 && !D1`** 时叠绘
 *    8 星芒 + 双层暖金细环 —— `row/col = -1`（如 `combo-shake.test.ts::shake-h`）时
 *    本函数对 pseudoShake 保持 **0 命令**，护栏「仅动 comboVfx 字段 ⇒ commands 逐字节
 *    相等」逐字成立；
 *  · Lv3 `burst`：落点 8 星芒 + 盘面四边 3 层柔焦暖琥珀灯晕（D1 减半仍画）+ 45° 暖金
 *    斜扫（!D1，单峰 α ≤ `COMBO_SWEEP_ALPHA_MAX`）——旧 12px 硬条与 `palette.panel`
 *    灰横条就此淘汰；
 *  · 微脉冲（`comboPulseProgress > 0`）：落点单峰光环 + 4 枚微星（tier ≥ 3 加四边微晕
 *    α ≤ 0.14；D1 仅保留落点轻圆）；
 *  · 工艺飘字（`comboToastCount > 0`）：文案真源 `comboToastText`（D6：零分数/零倍率），
 *    坐标钳在可视棋盘带（x ±90、y ∈ [托盘上沿, HUD 下沿]），暖焦糖浅影 + 暖白（Lv1）/
 *    暖金（Lv2+）主体，Lv3 伴 2 枚菱形小星。
 * 红线：全部单次循环单峰包络 ⇒ 无 >3Hz 闪烁来源（`§3.8`）；热路径零分配（星芒/飘字
 * 采样与顶点 scratch 模块级复用）；静态默认帧三段全 0 命令（金样本 / 封箱零漂移）。
 */
export function drawComboVfx(builder: RenderModelBuilder, snap: BeadsSnapshot, theme: VfxTheme = DEFAULT_VFX_THEME): void {
    const rm = snap.reduceMotion;
    // `[WXG-T-1357 · spec §2.6]` 非默认主题染色（经典态直传既有 `goldAccent` ⇒ 逐字节零漂移）；
    // ⛔ 盘缘优先级栈（M2 > U1 > Lv4 > Lv3）不变：主题色只进已让位后的灯晕与星芒。
    const starAccent = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const haloGlow = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxGlow;
    // ⓪ 盘缘唯一优先级栈（`WXG-T-1350 · U1 / T-Fix-04`）：M2 预留 > U1 告 急珊瑚红 > Lv4 Fever 熔金 > Lv3 Burst 灯晕 > 毕业灵光光韵
    //（单通道互斥，低级让位盘缘、保留顶栏胶囊与星芒；五级显式标量，M2/告急/Fever/Burst 任一命中均屏蔽低级）。
    const m2RimOn = snap.hourglassFreezeRemainingSec > 0;
    const urgentRimOn = !m2RimOn && snap.urgentVisual;
    const feverRimOn = !m2RimOn && !urgentRimOn && snap.flowComboTier >= 4 && snap.flowComboWindowRatio > 0;
    const burstRimAllowed = !m2RimOn && !urgentRimOn && !feverRimOn;
    const burstRimOn = snap.comboVfxKind === 'burst' && snap.comboVfxProgress > 0;
    const auraRimOn = burstRimAllowed && !burstRimOn && snap.flowAuraGraduated;
    // 非放大态的 M2/U1 双层宽光晕已在 `drawGrid`（`drawBoardOutline` 之前）发出；
    // 这里只负责放大态贴 `PUZZLE_BAND` 三边的 U 型边缘框。
    if (m2RimOn && snap.panoramaMode !== 0) {
        drawCeladonUTopRim(builder, celadonRimAlpha(snap));
    } else if (urgentRimOn && snap.panoramaMode !== 0) {
        drawUrgentUTopRim(builder, urgentRimAlpha(snap));
    }
    // ⓪ `[WXG-T-1291 · spec §3.5-3]` Lv4 Fever 盘缘常驻流动熔金温光：900ms 呼吸（1.11Hz ≤ 1.5Hz，
    // 守 §3.8），α ∈ [0.16, 0.34]；reduceMotion 恒定 0.24 静止框；静态默认帧零图元。U1 命中让位。
    if (feverRimOn) {
        const feverAlpha = rm
            ? FLOW_FEVER_RIM_ALPHA_STATIC
            : FLOW_FEVER_RIM_ALPHA_MID
              + FLOW_FEVER_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_FEVER_RIM_PERIOD_MS) * Math.PI * 2);
        drawBoardHalo(builder, snap, feverAlpha, 0, COMBO_HALO_W, haloGlow);
        drawBoardHalo(builder, snap, feverAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
    }
    // ⓪ `[WXG-T-1362 · spec §2.3-1]` 毕业灵光光韵（第 5 位）：2400ms 柔呼吸（0.417Hz ≤ 3Hz §3.8，
    // α ∈ [0.10, 0.22]），reduceMotion 静态 0.14；未毕业或高优先级命中时零额外命令。
    if (auraRimOn) {
        const auraAlpha = rm
            ? FLOW_AURA_RIM_ALPHA_STATIC
            : FLOW_AURA_RIM_ALPHA_MID
              + FLOW_AURA_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_AURA_RIM_PERIOD_MS) * Math.PI * 2);
        drawBoardHalo(builder, snap, auraAlpha, 0, COMBO_HALO_W, haloGlow);
        drawBoardHalo(builder, snap, auraAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
    }
    // ① 三档主特效（同帧互斥单档；kind 空或未播 ⇒ 0 命令）。
    if (snap.comboVfxKind && snap.comboVfxProgress > 0) {
        const p = snap.comboVfxProgress;
        const anchored = snap.comboVfxRow >= 0 && snap.comboVfxCol >= 0;
        if (snap.comboVfxKind === 'particles' && anchored) {
            // Lv1：常态随 p 由内向外放射；D1 = p 0 采样位（原地）+ 减半淡出。
            const cx = comboCellCenterX(snap, snap.comboVfxCol);
            const cy = comboCellCenterY(snap, snap.comboVfxRow);
            const count = comboStarCount(1);
            const amul = rm ? 0.5 : 1;
            const fade = 1 - p;
            for (let i = 0; i < count; i++) {
                comboStarInto(i, count, rm ? 0 : p, comboStarSample);
                drawGoldStar(
                    builder,
                    cx + comboStarSample.x,
                    cy + comboStarSample.y,
                    comboStarSample.radius,
                    amul * fade,
                    comboStarSample.rot,
                    starAccent,
                );
            }
        } else if (snap.comboVfxKind === 'pseudoShake' && anchored && !rm) {
            // Lv2 叠绘（护栏：row/col = -1 或 D1 时不进本分支 ⇒ 0 命令，shake-h 逐字节不变）。
            const cx = comboCellCenterX(snap, snap.comboVfxCol);
            const cy = comboCellCenterY(snap, snap.comboVfxRow);
            const count = comboStarCount(2);
            for (let i = 0; i < count; i++) {
                comboStarInto(i, count, p, comboStarSample);
                drawGoldStar(
                    builder,
                    cx + comboStarSample.x,
                    cy + comboStarSample.y,
                    comboStarSample.radius,
                    comboStarSample.alpha,
                    comboStarSample.rot,
                    starAccent,
                );
            }
            // 双层暖金细环：半径随 p 扩张，α 单峰（0 → 峰 → 0）。
            const bump = p <= 0.5 ? p * 2 : (1 - p) * 2;
            builder.circle(cx, cy, (0.7 + 0.5 * p) * snap.gridCell, {
                stroke: withAlpha(starAccent, 0.4 * bump),
                lineWidth: 2,
            });
            builder.circle(cx, cy, (1.05 + 0.5 * p) * snap.gridCell, {
                stroke: withAlpha(starAccent, 0.24 * bump),
                lineWidth: 2,
            });
        } else if (snap.comboVfxKind === 'burst') {
            // Lv3：星芒 / 灯晕 / 斜扫三件套；D1 灯晕减半仍画，星芒与斜扫关停（无形变）。
            const burst = comboBurst(p);
            if (burstRimAllowed) {
                for (let layer = COMBO_HALO_ALPHAS.length - 1; layer >= 0; layer--) { // 外→内
                    drawBoardHalo(
                        builder,
                        snap,
                        COMBO_HALO_ALPHAS[layer]! * burst.radial * (rm ? 0.5 : 1),
                        layer * COMBO_HALO_W,
                        COMBO_HALO_W,
                        haloGlow,
                    );
                }
            }
            if (anchored && !rm) {
                const cx = comboCellCenterX(snap, snap.comboVfxCol);
                const cy = comboCellCenterY(snap, snap.comboVfxRow);
                const count = comboStarCount(3);
                for (let i = 0; i < count; i++) {
                    comboStarInto(i, count, p, comboStarSample);
                    drawGoldStar(
                        builder,
                        cx + comboStarSample.x,
                        cy + comboStarSample.y,
                        comboStarSample.radius,
                        comboStarSample.alpha,
                        comboStarSample.rot,
                        starAccent,
                    );
                }
            }
            if (!rm) {
                // 45° 暖金珠面斜扫：G3 `sweepQuad` 同族平行四边形（边斜率 1 = 45°），
                // 带自左向右扫过盘面、y 向贴板不越界；α 单峰 ≤ COMBO_SWEEP_ALPHA_MAX。
                const glow = 1 - Math.abs(burst.wave - 0.5) * 2; // 中段最亮
                comboBoardRectInto(snap, comboBoardRect);
                const half = 48; // 带半宽（x 向）⇒ 全带宽 96，与旧波浪带同量级
                const yB = comboBoardRect[1]!;
                const yT = comboBoardRect[3]!;
                const cx = comboBoardRect[0]! - half + burst.wave * ((comboBoardRect[2]! - comboBoardRect[0]!) + 2 * half);
                const rise = yT - yB;
                comboSweepVerts[0] = cx - half;
                comboSweepVerts[1] = yB;
                comboSweepVerts[2] = cx + half;
                comboSweepVerts[3] = yB;
                comboSweepVerts[4] = cx + half + rise;
                comboSweepVerts[5] = yT;
                comboSweepVerts[6] = cx - half + rise;
                comboSweepVerts[7] = yT;
                builder.polygon(comboSweepVerts, {
                    fill: withAlpha(haloGlow, COMBO_SWEEP_ALPHA_MAX * glow),
                });
            }
        }
    }
    // ② 高档续连微脉冲（升档外的续拍轻光；D1 仅保留落点轻圆）。
    if (snap.comboPulseProgress > 0) {
        const pe = comboPulseEnvelope(snap.comboPulseProgress, rm);
        const anchored = snap.comboPulseRow >= 0 && snap.comboPulseCol >= 0;
        if (anchored) {
            const cx = comboCellCenterX(snap, snap.comboPulseCol);
            const cy = comboCellCenterY(snap, snap.comboPulseRow);
            builder.circle(cx, cy, (0.55 + 0.45 * snap.comboPulseProgress) * snap.gridCell, {
                stroke: withAlpha(starAccent, 0.35 * pe),
                lineWidth: 2,
            });
            if (!rm) {
                // 4 枚微星：四象限固定偏移（星距 = 0.62·cell）。
                const d = snap.gridCell * 0.62 * 0.7071;
                const r = snap.gridCell * 0.14;
                drawGoldStar(builder, cx + d, cy + d, r, pe, Math.PI / 4, starAccent);
                drawGoldStar(builder, cx - d, cy + d, r, pe, Math.PI / 4, starAccent);
                drawGoldStar(builder, cx + d, cy - d, r, pe, Math.PI / 4, starAccent);
                drawGoldStar(builder, cx - d, cy - d, r, pe, Math.PI / 4, starAccent);
            }
        }
        if (snap.comboPulseTier >= 3 && !rm && burstRimAllowed) {
            drawBoardHalo(builder, snap, 0.14 * pe, 0, COMBO_HALO_W, haloGlow);
        }
    }
    // ③ 短瞬暖木飘字（`[WXG-T-1291 · spec §3.5-4]` 四阶升级：Lv1 暖金浮字 / Lv2 胡桃木铜牌 /
    //    Lv3 锻金压花牌 + 2 层柔光晕 / Lv4 熔金宽匾 + 3 层柔光晕 0.18/0.11/0.06；均带 `+points`）。
    //    文案真源仍 `comboToastText`（D6：零分数/零倍率），坐标钳在可视棋盘带内。
    if (snap.comboToastCount > 0) {
        const yLo = TRAY_BAND.yMax + COMBO_TOAST_OFFSET_Y;
        const yHi = HUD_BAND.yMin - COMBO_TOAST_OFFSET_Y;
        for (let i = 0; i < snap.comboToastCount; i++) {
            const tier = snap.comboToastTiers[i]!;
            const label = comboToastText(snap.comboToastStreaks[i]!, tier);
            if (!label) continue;
            comboToastEnvelopeInto(snap.comboToastProgress[i]!, tier, rm, comboToastSample);
            const a = comboToastSample.alpha;
            if (a <= 0) continue;
            // 锚 = 落格上方；row/col 越界防御（理论不可达 -1）回退盘面中心。
            const trow = snap.comboToastRows[i]!;
            const tcol = snap.comboToastCols[i]!;
            const ax = tcol >= 0
                ? comboCellCenterX(snap, tcol)
                : comboCellCenterX(snap, (snap.gridCols - 1) / 2);
            const ay = trow >= 0
                ? comboCellCenterY(snap, trow)
                : comboCellCenterY(snap, (snap.gridRows - 1) / 2);
            const tx = Math.min(DESIGN_W - COMBO_TOAST_X_MARGIN, Math.max(COMBO_TOAST_X_MARGIN, ax));
            const ty = Math.min(yHi, Math.max(yLo, ay + COMBO_TOAST_OFFSET_Y + comboToastSample.dy));
            const sc = Math.min(1, comboToastSample.scale > 0 ? comboToastSample.scale : 0);
            const points = snap.comboToastPoints[i] ?? 0;
            // ② 牌底与柔光晕（Lv2..Lv4）：零 blur 叠层 rect；reduceMotion 仍静态保留牌面。
            if (tier >= 2 && sc > 0) {
                const plateW = (tier >= 4 ? FLOW_TOAST_PLATE_W_LV4 : tier === 3 ? FLOW_TOAST_PLATE_W_LV3 : FLOW_TOAST_PLATE_W_LV2) * sc;
                const plateH = FLOW_TOAST_PLATE_H * sc;
                const plateX = tx - plateW / 2;
                const plateY = ty - plateH / 2 - 6 * sc;
                if (tier >= 4) {
                    for (let l = FLOW_TOAST_LV4_HALO_ALPHAS.length - 1; l >= 0; l--) {
                        const grow = (l + 1) * 9 * sc;
                        builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                            fill: withAlpha(haloGlow, FLOW_TOAST_LV4_HALO_ALPHAS[l]! * a),
                            radius: 16 * sc + grow,
                        });
                    }
                } else if (tier === 3) {
                    for (let l = FLOW_TOAST_LV3_HALO_ALPHAS.length - 1; l >= 0; l--) {
                        const grow = (l + 1) * 8 * sc;
                        builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                            fill: withAlpha(haloGlow, FLOW_TOAST_LV3_HALO_ALPHAS[l]! * a),
                            radius: 16 * sc + grow,
                        });
                    }
                }
                const plateTex = tier >= 3
                    ? DIALOG_CONTENT_TEXTURES.comboPlaqueGold
                    : DIALOG_CONTENT_TEXTURES.comboPlaqueWood;
                const plateReady = menuBitmapReady(plateTex);
                if (plateReady) {
                    builder.blit(plateTex, plateX, plateY, plateW, plateH, {
                        fx: tier >= 3 ? FLOW_PLAQUE_GOLD_SLICE : FLOW_PLAQUE_WOOD_SLICE,
                        alpha: a,
                    });
                } else {
                    builder.rect(plateX, plateY, plateW, plateH, {
                        fill: withAlpha(tier >= 4 ? WOOD_CONTROL_INK.amberTabTop : WOOD_CONTROL_INK.walnutInset, 0.94 * a),
                        stroke: withAlpha(
                            tier >= 3 ? WOOD_CONTROL_INK.goldAccent : WOOD_CONTROL_INK.amberTabBorder,
                            a,
                        ),
                        lineWidth: tier >= 2 ? 2.5 : 2,
                        radius: 16 * sc,
                    });
                    if (tier === 3) {
                        // 锻金压花牌内压边（静态浮雕感，零模糊）。
                        builder.rect(plateX + 4 * sc, plateY + 4 * sc, plateW - 8 * sc, plateH - 8 * sc, {
                            stroke: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.45 * a),
                            lineWidth: 1,
                            radius: 12 * sc,
                        });
                    }
                }
            }
            // ③ 暖焦糖浅影（y−1）+ 暖金主体。
            const font = 'bold ' + Math.max(8, Math.round(COMBO_TOAST_FONT_BASE * comboToastSample.scale)) + 'px sans-serif';
            builder.text(tx, ty - 1, label, {
                fill: withAlpha(WOOD_CONTROL_INK.confirmTop, 0.55 * a),
                font,
                align: 'center',
                baseline: 'middle',
            });
            builder.text(tx, ty, label, {
                fill: withAlpha(WOOD_CONTROL_INK.goldAccent, a),
                font,
                align: 'center',
                baseline: 'middle',
            });
            // ④ 本拍跳分 `+points`（小号暖金，下行居中；points ≤ 0 不绘）。
            if (points > 0) {
                const ptsFont = 'bold ' + Math.max(8, Math.round(FLOW_TOAST_POINTS_FONT_SIZE * comboToastSample.scale)) + 'px sans-serif';
                builder.text(tx, ty - 26 * sc, `+${points}`, {
                    fill: withAlpha(WOOD_CONTROL_INK.confirmText, a),
                    font: ptsFont,
                    align: 'center',
                    baseline: 'middle',
                });
            }
            // ⑤ 微星拖尾（reduceMotion 全退化 ⇒ 零星屑）。
            if (!rm && sc > 0) {
                const sr = 7 * sc;
                if (tier === 2) {
                    // Lv2 铜牌 4 枚微星。
                    drawGoldStar(builder, tx - 92 * sc, ty + 8 * sc, sr * 0.8, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx + 92 * sc, ty + 8 * sc, sr * 0.8, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx - 70 * sc, ty - 34 * sc, sr * 0.7, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx + 70 * sc, ty - 34 * sc, sr * 0.7, a, Math.PI / 4, starAccent);
                } else if (tier === 3) {
                    // Lv3 拖尾 3 枚微星。
                    drawGoldStar(builder, tx - 70 * sc, ty - 30 * sc, sr, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx - 88 * sc, ty - 42 * sc, sr * 0.8, a, Math.PI / 4, starAccent);
                    drawGoldStar(builder, tx + 70 * sc, ty - 30 * sc, sr * 0.9, a, Math.PI / 4, starAccent);
                } else if (tier >= 4) {
                    // Lv4 弧线流金星尾（5 枚沿弧线渐小）。
                    for (let k = 0; k < 5; k++) {
                        const u = (k + 1) / 5;
                        const sx = tx - 110 * sc - u * 70 * sc;
                        const sy = ty - 18 * sc - u * 32 * sc + u * u * 26 * sc;
                        drawGoldStar(builder, sx, sy, sr * (1 - 0.12 * k), a * (1 - 0.12 * k), Math.PI / 4 + u * 0.6, starAccent);
                    }
                    drawGoldStar(builder, tx + 118 * sc, ty - 8 * sc, sr, a, Math.PI / 4, starAccent);
                }
            }
        }
    }
}

/**
 * `[WXG-T-1291 · spec §3.5-5]` 通用 `+Xs` 飞钟通道：遍历 `snap.timeFlyCount`，自起格中心沿
 * `timeFlyPointInto` 上弧飞向闹钟胶囊中心，绘暖金圆角微牌 `+Xs`（`reason === 1` 叠琥珀金外环
 * 区分高阶连击加时）与 2 枚随行微星；`reduceMotion` 在起格上方原地淡出（无星屑/无位移弧）。
 * 静态默认帧 `timeFlyCount = 0` ⇒ 零图元零漂移。
 */
export function drawTimeBonusFlies(builder: RenderModelBuilder, snap: BeadsSnapshot): void {
    if (snap.timeFlyCount <= 0) return;
    const targetX = DESIGN_W / 2;
    const targetY = hudTimerCy(snap);
    const rm = snap.reduceMotion;
    for (let i = 0; i < snap.timeFlyCount; i++) {
        const sec = snap.timeFlySeconds[i]!;
        if (!(sec > 0)) continue;
        const reason = snap.timeFlyReason[i]!;
        const row = snap.timeFlyRows[i]!;
        const col = snap.timeFlyCols[i]!;
        if (row < 0 || col < 0) continue;
        const x0 = comboCellCenterX(snap, col);
        const y0 = comboCellCenterY(snap, row);
        const p = snap.timeFlyProgress[i]!;
        let px = x0;
        let py = y0 + 34;
        let alpha = 1;
        if (rm) {
            alpha = Math.max(0, 1 - p);
        } else {
            timeFlyPointInto(p, x0, y0, targetX, targetY, timeFlyPoint);
            px = timeFlyPoint.x;
            py = timeFlyPoint.y;
            alpha = timeFlyPoint.alpha;
        }
        if (alpha <= 0) continue;
        const plateX = px - TIME_FLY_PLATE_W / 2;
        const plateY = py - TIME_FLY_PLATE_H / 2;
        if (reason === 1) {
            builder.rect(plateX - 2, plateY - 2, TIME_FLY_PLATE_W + 4, TIME_FLY_PLATE_H + 4, {
                stroke: withAlpha(WOOD_CONTROL_INK.amberTabBorder, alpha),
                lineWidth: 2,
                radius: TIME_FLY_PLATE_H / 2 + 2,
            });
        }
        builder.rect(plateX, plateY, TIME_FLY_PLATE_W, TIME_FLY_PLATE_H, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.9 * alpha),
            stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, alpha),
            lineWidth: 1.5,
            radius: TIME_FLY_PLATE_H / 2,
        });
        builder.text(px, py, `+${Math.round(sec)}s`, {
            fill: withAlpha(WOOD_CONTROL_INK.goldAccent, alpha),
            font: TIME_FLY_LABEL_FONT,
            align: 'center',
            baseline: 'middle',
        });
        if (!rm) {
            const ang = p * Math.PI * 2 + i * 1.3;
            const off = 18;
            drawGoldStar(builder, px + Math.cos(ang) * off, py + Math.sin(ang) * off, 4.5, alpha, Math.PI / 4 + ang);
            drawGoldStar(builder, px - Math.cos(ang) * off, py - Math.sin(ang) * off, 3.5, alpha * 0.8, Math.PI / 4 - ang);
        }
    }
}
// #endregion
