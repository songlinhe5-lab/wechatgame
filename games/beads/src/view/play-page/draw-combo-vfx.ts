/** 对局页飞行珠与连击特效绘制域（`[WXG-T-1388]`）：R-1 禁反引宿主，热路径零分配、零裸 hex。 */
import { type RenderModelBuilder } from '@wxgame/framework';
import { BEAD_SIZE_SMALL, beadStyleHoleGauge, isHolelessBeadStyle } from '../../config/tuning/bead-style.js';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { TRAY_COLS, TRAY_SLOT, trayPreviewFits } from '../../config/tuning/board-tray.js';
import { DESIGN_W, HUD_BAND, liveVisibleXMaxVal, liveVisibleXMinVal, TRAY_BAND } from '../../config/tuning/layout.js';
import { COMBO_SWEEP_ALPHA_MAX, COMBO_TOAST_OFFSET_Y, SELECT_LIFT_ANGLE, SELECT_LIFT_PX } from '../../config/tuning/motion-feedback.js';
import { FLIGHT_ARC_DIST_RATIO, FLIGHT_ARC_MAX_PX, FLIGHT_ARC_MIN_PX, FLIGHT_KIND_BOARD_TO_BOARD, FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_KIND_TRAY_TO_BOARD, FLIGHT_POOL_MAX, FLOW_FEVER_RIM_PERIOD_MS } from '../../config/tuning/motion-flight.js';
import { solverSequenceMs } from '../../config/tuning/motion-solver.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../config/tuning/visual.js';
import type { BeadsSnapshot } from '../../game/state.js';
import { COMBO_PLAQUE_INK, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { drawCeladonScreenRim } from './powerup/aim-overlay.js';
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
import { drawSieveDishAndEjects } from './powerup/sieve-dish-vfx.js';
import { COMBO_TOAST_MAX_SCALE, comboToastXMargin, drawComboPlaque, drawComboSparks } from './combo/plaque-vfx.js';
import {
    BEAD_HIGHLIGHT_HEX,
    DEMO_BEAD_INKS,
    withAlpha,
    type BeadInks,
} from '../palette.js';
import { flightArcScale, sieveRattleOffsetX, timeFlyPointInto, type TimeFlyPoint } from '../scene-vfx.js';
import {
    boardCenterX,
    boardCenterY,
    celadonRimAlpha,
    comboBoardRect,
    comboBoardRectInto,
    drawLiftShadowOn,
    flightTrayLayoutFor,
    hudTimerCy,
    PLAN_D_URGENT_GLOW,
    urgentRimAlpha,
} from './shared.js';

// #region flying-beads 飞行珠顶层绘制
// ────────────────────────────────────────────── TODO-FLOW-04 飞行珠顶层绘制

const flightDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
  targetColorIdx: 0, size: BEAD_CELL, inks: DEMO_BEAD_INKS, styleId: '', drawInset: BEAD_DRAW_INSET,
  hideHole: false, maskGauge: 'holed', dimMix: 0, lift: 0, liftX: 0, scale: 1,
};

function onScreen(x: number, y: number, size: number, height: number): boolean {
  const half = size / 2;
  return x >= liveVisibleXMinVal() - half && x <= liveVisibleXMaxVal() + half && y >= -half && y <= height + half;
}

/** `[WXG-T-1149]` 三路径飞行珠：只读快照，toTray / fromTray / sieveDish 分路与容器成对门见 `[WXG-T-1169/1182]`。 */
export function drawFlights(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  inks: BeadInks,
  pass: boolean | 'board' | 'fromTray' | 'toTray',
): void {
  const mode = pass === true ? 'toTray' : pass === false ? 'allNonTray' : pass;
  const toTray = mode === 'toTray';
  const drawBoard = mode === 'board' || mode === 'allNonTray';
  const drawFromTray = mode === 'fromTray' || mode === 'allNonTray';
  const sieveFunnelActive = snap.sieveFunnelElapsedMs >= 0
    && snap.sieveFunnelTotalMs > snap.sieveFunnelElapsedMs
    && snap.sieveFunnelCount > 0
    && !snap.reduceMotion;
  const runSieveDish = drawFromTray && sieveFunnelActive;
  if (!runSieveDish && (snap.flightCount <= 0 || snap.reduceMotion)) return;
  const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
  const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
  const lay = flightTrayLayoutFor(rows);
  const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;

  // 若本帧仅有挑色盘分豆碟演出、无其他飞行珠，直接绘制分豆碟并返回
  if (snap.flightCount <= 0 || snap.reduceMotion) {
    if (runSieveDish) drawSieveDishAndEjects(builder, snap, inks, lay, sizeSmall);
    return;
  }
  // 容器层序（`[WXG-T-1169/1182]`）：toTray 进 'flightsTray'，fromTray 进 'flights'（压过 'tray' 木框）；
  // 预扫零活跃跳过普通飞行容器（但仍执行后续独立的 'sieveDish' 容器）。
  let openedContainer = false;
  let skipPoolLoop = false;
  if (toTray) {
    let active = false;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_TRAY && snap.flightProgress[i]! < 1) { active = true; break; }
    if (!active) return;
    builder.beginContainer('flightsTray'); openedContainer = true;
  } else if (mode === 'fromTray') {
    let active = false;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) if (snap.flightKinds[i] === FLIGHT_KIND_TRAY_TO_BOARD && snap.flightProgress[i]! > 0 && snap.flightProgress[i]! < 1) { active = true; break; }
    if (active) { builder.beginContainer('flights'); openedContainer = true; } else skipPoolLoop = true;
  }
  if (!skipPoolLoop) {
  let activeReadable = 0;
  if (!toTray) {
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      const k = snap.flightKinds[i]!;
      const isBumped = k === FLIGHT_KIND_BOARD_TO_BOARD && snap.flightSlots[i] === -2;
      const matchKind = (drawBoard && k === FLIGHT_KIND_BOARD_TO_BOARD && !isBumped && !sieveFunnelActive)
        || (drawFromTray && k === FLIGHT_KIND_TRAY_TO_BOARD && snap.powerupFxKind !== '');
      if (matchKind && snap.flightProgress[i]! > 0 && snap.flightProgress[i]! < 1) activeReadable += 1;
    }
  }
  const showFlightLines = activeReadable <= 8;
  flightDraft.flight = true; // 模块级共享槽，本函数唯一消费者 ⇒ 置一次即可
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    const kind = snap.flightKinds[i]!;
    if (kind === 0) continue; // 物理槽空洞 ≠ 活跃序列前缀
    if (toTray && kind !== FLIGHT_KIND_BOARD_TO_TRAY) continue;
    if (mode === 'fromTray' && kind !== FLIGHT_KIND_TRAY_TO_BOARD) continue;
    if (mode === 'board' && kind !== FLIGHT_KIND_BOARD_TO_BOARD) continue;
    if (mode === 'allNonTray' && kind === FLIGHT_KIND_BOARD_TO_TRAY) continue;
    const progress = snap.flightProgress[i]!;
    if (progress >= 1) continue; // 已触底 ⇒ 目标格自己画 + fillPop
    // 挑色盘实体小碟激活期：主归位飞行豆统一转交 'sieveDish' 容器绘制（压过金边），撞球弹开配角留在 'board' 层
    if (sieveFunnelActive && kind === FLIGHT_KIND_BOARD_TO_BOARD && snap.flightSlots[i] !== -2) continue;
    const colorIdx = snap.flightColors[i]!;
    let fromX: number, fromY: number, toX: number, toY: number;
    let fromSize: number, toSize: number, arcSign = 1;

    if (kind === FLIGHT_KIND_BOARD_TO_TRAY) {
      fromX = boardCenterX(snap, snap.flightFromCols[i]!);
      fromY = boardCenterY(snap, snap.flightFromRows[i]!);
      const slot = snap.flightSlots[i]!;
      toX = lay.slotCenterX(slot % TRAY_COLS);
      toY = lay.slotCenterY(Math.floor(slot / TRAY_COLS));
      fromSize = snap.gridCell;
      toSize = TRAY_SLOT;
      if (!onScreen(fromX, fromY, fromSize, builder.height)) {
        const half = fromSize / 2;
        fromX = Math.min(Math.max(fromX, liveVisibleXMinVal() + half), liveVisibleXMaxVal() - half);
        fromY = Math.min(Math.max(fromY, half), builder.height - half);
      }
    } else if (kind === FLIGHT_KIND_TRAY_TO_BOARD) {
      if (progress <= 0) continue; // 等待起飞期间由 drawTray 在原槽绘制静止珠体
      const slot = snap.flightSlots[i]!;
      fromX = lay.slotCenterX(slot % TRAY_COLS);
      fromY = lay.slotCenterY(Math.floor(slot / TRAY_COLS));
      toX = boardCenterX(snap, snap.flightToCols[i]!);
      toY = boardCenterY(snap, snap.flightToRows[i]!);
      fromSize = TRAY_SLOT;
      toSize = snap.gridCell;
      // 屏外目标 ⇒ 瞬落（仍发目标珠命令）。
      if (!onScreen(toX, toY, toSize, builder.height)) {
        flightDraft.targetColorIdx = colorIdx; flightDraft.size = toSize; flightDraft.inks = inks; flightDraft.styleId = snap.beadStyle;
        flightDraft.drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
        flightDraft.hideHole = isHolelessBeadStyle(snap.beadStyle); flightDraft.maskGauge = beadStyleHoleGauge(snap.beadStyle);
        flightDraft.dimMix = flightDraft.lift = flightDraft.liftX = 0; flightDraft.scale = 1;
        drawFilledBead(builder, toX, toY, colorIdx, flightDraft); continue;
      }
    } else if (kind === FLIGHT_KIND_BOARD_TO_BOARD) {
      fromX = boardCenterX(snap, snap.flightFromCols[i]!);
      fromY = boardCenterY(snap, snap.flightFromRows[i]!);
      toX = boardCenterX(snap, snap.flightToCols[i]!);
      toY = boardCenterY(snap, snap.flightToRows[i]!);
      fromSize = snap.gridCell;
      toSize = snap.gridCell;
      arcSign = 1; // [v1.1] Y-up 坐标系 +Y 真正向上拱，与 TRAY_TO_BOARD 及 GPU upArcOnly 同源
      if (!onScreen(fromX, fromY, fromSize, builder.height)) {
        const half = fromSize / 2;
        fromX = Math.min(Math.max(fromX, liveVisibleXMinVal() + half), liveVisibleXMaxVal() - half);
        fromY = Math.min(Math.max(fromY, half), builder.height - half);
      }
    } else {
      continue;
    }

    const powerupFlight = snap.powerupFxKind !== '';
    const isSwap = kind === FLIGHT_KIND_BOARD_TO_BOARD;
    const isBumpedSecondary = isSwap && snap.flightSlots[i] === -2;
    if (isSwap && progress <= 0) {
      // 挑色盘漏斗旋涡期：待射出目标色豆已由 Chaos Cloud 持有展示，异色被挤配角豆仍留在原格等待撞球弹开。
      if (!isBumpedSecondary && snap.sieveFunnelElapsedMs >= 0 && snap.sieveFunnelCount > 0 && !snap.reduceMotion) continue;
      // 等待波浪起飞期间在原格绘制原色珠体：消除提前变色与空洞，起飞瞬间再沿弧错车。
      flightDraft.targetColorIdx = colorIdx; flightDraft.size = fromSize; flightDraft.inks = inks; flightDraft.styleId = snap.beadStyle;
      flightDraft.drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
      flightDraft.hideHole = isHolelessBeadStyle(snap.beadStyle); flightDraft.maskGauge = beadStyleHoleGauge(snap.beadStyle);
      flightDraft.dimMix = flightDraft.lift = flightDraft.liftX = 0; flightDraft.scale = 1;
      let waitX = fromX;
      if (snap.solverPowerupKind === 'randomRestore' && snap.solverCellCount > 0 && snap.solverProgress > 0 && !snap.reduceMotion) {
        waitX += sieveRattleOffsetX(snap.solverProgress * solverSequenceMs(snap.solverCellCount), i, false);
      }
      drawFilledBead(builder, waitX, fromY, colorIdx, flightDraft);
      continue;
    }
    let hasPartner = false;
    if (isSwap && progress > 0) {
      const fr = snap.flightFromRows[i]!, fc = snap.flightFromCols[i]!, tr = snap.flightToRows[i]!, tc = snap.flightToCols[i]!;
      for (let j = 0; j < FLIGHT_POOL_MAX; j++) {
        if (j === i || snap.flightKinds[j] !== FLIGHT_KIND_BOARD_TO_BOARD) continue;
        if (snap.flightFromRows[j] === tr && snap.flightFromCols[j] === tc && snap.flightToRows[j] === fr && snap.flightToCols[j] === fc) {
          hasPartner = true;
          break;
        }
      }
    }
    const useReadableArc = (isSwap && !isBumpedSecondary) || (kind === FLIGHT_KIND_TRAY_TO_BOARD && powerupFlight);
    const eased = isBumpedSecondary
      ? 1 - Math.pow(1 - progress, 2.4)
      : useReadableArc
        ? (progress < 0.5 ? 2 * progress * progress : 1 - 2 * (1 - progress) * (1 - progress))
        : 1 - (1 - progress) * (1 - progress);
    const dx = toX - fromX, dy = toY - fromY, dist = Math.hypot(dx, dy);
    const drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
    const isPlaceFlight = kind !== FLIGHT_KIND_BOARD_TO_TRAY && !snap.reduceMotion;
    let drawX: number, drawY: number, drawSize: number, drawDimMix = 0;
    if (isBumpedSecondary && progress > 0) {
      // 撞球弹开配角（被挤错位豆）：缩小 0.82x、轻降亮、低快短弧、无拖尾无光环，突出主角归位豆。
      const arcH = Math.max(14, Math.min(28, dist * 0.16));
      const midX = (fromX + toX) * 0.5;
      const midY = (fromY + toY) * 0.5 + arcH;
      const u = 1 - eased;
      drawX = u * u * fromX + 2 * u * eased * midX + eased * eased * toX;
      drawY = u * u * fromY + 2 * u * eased * midY + eased * eased * toY;
      drawSize = fromSize * (0.82 + 0.08 * Math.sin(Math.PI * progress));
      drawDimMix = 0.24;
      const gx = fromX + dx * eased;
      const gy = fromY + dy * eased - 3;
      builder.circle(gx, gy, drawSize * 0.30, { fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.14) });
    } else if (useReadableArc && progress > 0) {
      // 清晰交换/道具飞豆轨道：互换对沿垂直法向分居两侧（主方向高外弧 + 反向低内弧），去粗圆环只留淡细彗尾。
      const isPrimaryPair = isSwap && hasPartner && (
        snap.flightFromRows[i]! < snap.flightToRows[i]!
        || (snap.flightFromRows[i]! === snap.flightToRows[i]! && snap.flightFromCols[i]! < snap.flightToCols[i]!)
      );
      const isReversePartner = isSwap && hasPartner && !isPrimaryPair;
      const arcH = isPrimaryPair
        ? Math.max(30, Math.min(72, dist * 0.32))
        : isReversePartner
          ? Math.max(18, Math.min(44, dist * 0.20))
          : Math.max(26, Math.min(68, dist * 0.30));
      const nx = hasPartner && dist > 1 ? -dy / dist : 0;
      const ny = hasPartner && dist > 1 ? dx / dist : 1;
      const midX = (fromX + toX) * 0.5 + nx * arcH;
      const midY = (fromY + toY) * 0.5 + ny * arcH;
      const u = 1 - eased;
      drawX = u * u * fromX + 2 * u * eased * midX + eased * eased * toX;
      drawY = u * u * fromY + 2 * u * eased * midY + eased * eased * toY;
      const arcSin = Math.sin(Math.PI * eased);
      const baseSize = fromSize + (toSize - fromSize) * eased;
      drawSize = isReversePartner
        ? baseSize * (0.90 + 0.08 * arcSin)
        : isPrimaryPair
          ? baseSize * (1 + 0.16 * arcSin)
          : baseSize * (1 + 0.18 * arcSin);
      const trailAccent = isSwap ? WOOD_CONTROL_INK.goldAccent : WOOD_CONTROL_INK.amberTabBorder;
      // 并发 ≤ 10 颗时仅保留极淡细流光尾（去掉起终点粗圆环）。
      if (showFlightLines) {
        const tailSpan = 0.30, segs = 5;
        let txPrev = 0, tyPrev = 0;
        for (let s = 0; s <= segs; s++) {
          const tp = Math.max(0, progress - tailSpan * (1 - s / segs));
          const te = tp < 0.5 ? 2 * tp * tp : 1 - 2 * (1 - tp) * (1 - tp);
          const tu = 1 - te;
          const tx = tu * tu * fromX + 2 * tu * te * midX + te * te * toX;
          const ty = tu * tu * fromY + 2 * tu * te * midY + te * te * toY;
          if (s > 0) {
            const wFrac = s / segs;
            builder.line(txPrev, tyPrev, tx, ty, s === segs ? WOOD_CONTROL_INK.warmCreamSub : trailAccent, 0.9 + 1.8 * wFrac, 0.14 + 0.42 * wFrac * Math.sin(Math.PI * Math.min(1, progress + 0.08)));
          }
          txPrev = tx; tyPrev = ty;
        }
      }
      const gx = fromX + dx * eased;
      const gy = fromY + dy * eased - 4 - 8 * arcSin;
      builder.circle(gx, gy, drawSize * 0.36, { fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.18 + 0.10 * (1 - arcSin)) });
    } else if (isPlaceFlight) {
      // `[WXG-T-1489]` 二拍“先飞抵抬起位 → 沿 15° 轴直落入槽”，复刻真实抬起收回手感。
      const liftScale = toSize / BEAD_CELL;
      const hoverLift = SELECT_LIFT_PX * liftScale * 1.45;
      const liftTan = Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180);
      const hoverX = toX - hoverLift * liftTan;
      const hoverY = toY + hoverLift;
      if (progress < 0.66) {
        const u1 = progress / 0.66;
        const e1 = 1 - (1 - u1) * (1 - u1);
        const lowArc = Math.max(8, Math.min(18, dist * 0.09));
        drawX = fromX + (hoverX - fromX) * e1;
        drawY = fromY + (hoverY - fromY) * e1 + arcSign * Math.sin(Math.PI * e1) * lowArc;
        drawSize = (fromSize + (toSize - fromSize) * e1) * (1 + 0.06 * Math.sin(Math.PI * e1 * 0.5));
        if (progress >= 0.52) drawLiftShadowOn(builder, toX, toY, colorIdx, inks, toSize, drawInset, hoverLift);
      } else {
        const u2 = (progress - 0.66) / 0.34;
        const dropEased = Math.pow(u2, 2.2);
        const curLift = hoverLift * (1 - dropEased);
        drawX = toX - curLift * liftTan;
        drawY = toY + curLift;
        drawSize = toSize * (1 + 0.06 * (1 - dropEased));
        if (curLift > 0.05) drawLiftShadowOn(builder, toX, toY, colorIdx, inks, toSize, drawInset, curLift);
      }
    } else {
      const arc = Math.max(FLIGHT_ARC_MIN_PX, Math.min(FLIGHT_ARC_MAX_PX, dist * FLIGHT_ARC_DIST_RATIO));
      drawX = fromX + dx * eased;
      drawY = fromY + dy * eased + arcSign * Math.sin(Math.PI * eased) * arc;
      drawSize = (fromSize + (toSize - fromSize) * eased) * flightArcScale(eased, snap.reduceMotion);
    }
    if (
      kind === FLIGHT_KIND_BOARD_TO_BOARD
      && progress === 0
      && snap.solverPowerupKind === 'randomRestore'
      && snap.solverCellCount > 0
      && snap.solverProgress > 0
      && !snap.reduceMotion
    ) {
      drawX += sieveRattleOffsetX(snap.solverProgress * solverSequenceMs(snap.solverCellCount), i, false);
    }
    flightDraft.targetColorIdx = colorIdx; flightDraft.size = drawSize; flightDraft.inks = inks; flightDraft.styleId = snap.beadStyle;
    flightDraft.drawInset = drawInset; flightDraft.hideHole = isHolelessBeadStyle(snap.beadStyle); flightDraft.maskGauge = beadStyleHoleGauge(snap.beadStyle);
    flightDraft.dimMix = drawDimMix; flightDraft.lift = flightDraft.liftX = 0; flightDraft.scale = 1;
    // 大批量并发飞豆时移除多重 Graphics 圆光尾：消除轨迹残影圆点并降低单帧矢量重绘开销。
    drawFilledBead(builder, drawX, drawY, colorIdx, flightDraft);
  }
  } // end if (!skipPoolLoop)
  if (openedContainer) builder.endContainer();
  if (runSieveDish) drawSieveDishAndEjects(builder, snap, inks, lay, sizeSmall);
}
// #endregion
// #region combo-vfx 连击特效与时间飞字
const comboStarSample: ComboStarSample = { x: 0, y: 0, radius: 0, alpha: 0, rot: 0 };
const comboToastSample: ComboToastSample = { dy: 0, scale: 0, alpha: 0 };
const timeFlyPoint: TimeFlyPoint = { x: 0, y: 0, alpha: 0 };
const FLOW_FEVER_RIM_ALPHA_MID = 0.25;
const FLOW_FEVER_RIM_ALPHA_AMP = 0.09;
const FLOW_FEVER_RIM_ALPHA_STATIC = 0.24;
const FLOW_TOAST_POINTS_FONT_SIZE = 22;
// 皇冠占顶缘 ⇒ 主文字基线下移≈ 7dp（@2x +14px）作皇冠正下方视觉居中（§7.1 T_offset）。
const FLOW_TOAST_LV4_TEXT_DROP = 7;
const TIME_FLY_PLATE_W = 76;
const TIME_FLY_PLATE_H = 42;
const TIME_FLY_LABEL_FONT = 'bold 28px sans-serif';
const comboStarVerts: number[] = new Array(8).fill(0);
const comboSweepVerts: number[] = new Array(8).fill(0);
const COMBO_TOAST_FONT_BASE = 34;
const COMBO_HALO_W = 14;
const COMBO_HALO_ALPHAS = [0.20, 0.12, 0.06] as const;

/** 菱形 4 顶点写入 `out`（8 float；ry = 0.55r，整体二维旋转）。 */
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

/** 单枚暖金星芒。 */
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

/** 格心 x。 */
function comboCellCenterX(snap: BeadsSnapshot, col: number): number {
    return snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
}

/** 格心 y。 */
function comboCellCenterY(snap: BeadsSnapshot, row: number): number {
    return snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
}

/** 盘面四边暖金灯晕（四条 rect）。 */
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

/** `[WXG-T-1446]` 倒计时告急全屏四边柔光晕（紧贴 `liveVisibleXMin..liveVisibleXMax × 0..builder.height` 真实屏幕边缘，三阶内羽化且四角不叠亮）。 */
function drawUrgentScreenRim(builder: RenderModelBuilder, alpha: number): void {
    if (!(alpha > 0)) return;
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
    const fullW = visXMax - visXMin;
    const fullH = builder.height;
    const drawBand = (inset: number, thick: number, bandAlpha: number): void => {
        if (thick <= 0 || bandAlpha <= 0) return;
        const fill = withAlpha(PLAN_D_URGENT_GLOW, bandAlpha);
        const sideY = inset + thick;
        const sideH = Math.max(0, fullH - sideY * 2);
        const innerW = Math.max(0, fullW - inset * 2);
        // 顶 / 底通栏
        builder.rect(visXMin + inset, fullH - inset - thick, innerW, thick, { fill });
        builder.rect(visXMin + inset, inset, innerW, thick, { fill });
        // 左 / 右（严格夹在顶底之间，防止四角叠亮出现深色方块）
        if (sideH > 0) {
            builder.rect(visXMin + inset, sideY, thick, sideH, { fill });
            builder.rect(visXMax - inset - thick, sideY, thick, sideH, { fill });
        }
    };
    drawBand(18, 18, alpha * 0.18); // 最内层淡羽化（距边 18..36px）
    drawBand(6, 12, alpha * 0.45); // 中层柔光（距边 6..18px）
    drawBand(0, 6, alpha); // 贴屏边缘主警示线（距边 0..6px）
}

/** `[WXG-T-1489]` 高连击（Fever）极柔贴屏外缘暖阳晕：取代硬矩形大框，不切割花朵剪影与进度条。 */
function drawFeverScreenVignette(builder: RenderModelBuilder, alpha: number, accent: string): void {
    if (!(alpha > 0)) return;
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
    const fullW = visXMax - visXMin;
    const fullH = builder.height;
    const drawBand = (inset: number, thick: number, bandAlpha: number): void => {
        if (thick <= 0 || bandAlpha <= 0) return;
        const fill = withAlpha(accent, bandAlpha);
        const sideY = inset + thick;
        const sideH = Math.max(0, fullH - sideY * 2);
        const innerW = Math.max(0, fullW - inset * 2);
        builder.rect(visXMin + inset, fullH - inset - thick, innerW, thick, { fill });
        builder.rect(visXMin + inset, inset, innerW, thick, { fill });
        if (sideH > 0) {
            builder.rect(visXMin + inset, sideY, thick, sideH, { fill });
            builder.rect(visXMax - inset - thick, sideY, thick, sideH, { fill });
        }
    };
    drawBand(24, 18, alpha * 0.14);
    drawBand(10, 14, alpha * 0.32);
    drawBand(0, 10, alpha * 0.58);
}

/** 连击特效：盘缘优先级栈 + 三档主特效 + 续连微脉冲 + 四档飘字牌面/火星池。 */
export function drawComboVfx(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    theme: VfxTheme = DEFAULT_VFX_THEME,
    gpuVfxActive = false,
): void {
    const rm = snap.reduceMotion;
    const starAccent = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const haloGlow = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxGlow;
    const m2RimOn = snap.hourglassFreezeRemainingSec > 0;
    const urgentRimOn = !m2RimOn && snap.urgentVisual;
    const feverRimOn = !m2RimOn && !urgentRimOn && snap.flowComboTier >= 4 && snap.flowComboWindowRatio > 0;
    const burstRimAllowed = !m2RimOn && !urgentRimOn && !feverRimOn;
    if (m2RimOn) {
        drawCeladonScreenRim(builder, celadonRimAlpha(snap));
    } else if (urgentRimOn) {
        // `[2026-12-26 选 A]` 普通态与放大态统一走全屏四边三阶柔光晕（取代旧锯齿多边形红框）。
        drawUrgentScreenRim(builder, urgentRimAlpha(snap));
    }
    if (feverRimOn) {
        const feverAlpha = rm
            ? FLOW_FEVER_RIM_ALPHA_STATIC
            : FLOW_FEVER_RIM_ALPHA_MID
              + FLOW_FEVER_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_FEVER_RIM_PERIOD_MS) * Math.PI * 2);
        if (gpuVfxActive) {
            drawFeverScreenVignette(builder, feverAlpha * 0.65, haloGlow);
        } else {
            drawBoardHalo(builder, snap, feverAlpha, 0, COMBO_HALO_W, haloGlow);
            drawBoardHalo(builder, snap, feverAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
        }
    }
    // `[WXG-T-1512]` 已移除毕业灵光（flowAuraGraduated）常驻盘面双层矩形光框；结算 +10 豆逻辑保持不变。
    if (!gpuVfxActive && snap.comboVfxKind && snap.comboVfxProgress > 0) {
        const p = snap.comboVfxProgress;
        const anchored = snap.comboVfxRow >= 0 && snap.comboVfxCol >= 0;
        if (snap.comboVfxKind === 'particles' && anchored) {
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
            const burst = comboBurst(p);
            if (burstRimAllowed && !gpuVfxActive) {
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
            if (!rm && !gpuVfxActive) {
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
    if (!gpuVfxActive && snap.comboPulseProgress > 0) {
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
            const trow = snap.comboToastRows[i]!;
            const tcol = snap.comboToastCols[i]!;
            const ax = tcol >= 0
                ? comboCellCenterX(snap, tcol)
                : comboCellCenterX(snap, (snap.gridCols - 1) / 2);
            const ay = trow >= 0
                ? comboCellCenterY(snap, trow)
                : comboCellCenterY(snap, (snap.gridRows - 1) / 2);
            const marginX = comboToastXMargin(tier);
            const tx = Math.min(DESIGN_W - marginX, Math.max(marginX, ax));
            const toastOffY = gpuVfxActive ? COMBO_TOAST_OFFSET_Y + 46 : COMBO_TOAST_OFFSET_Y;
            const rawTy = gpuVfxActive && ay + toastOffY + 24 > HUD_BAND.yMin - 24
                ? ay - toastOffY - comboToastSample.dy * 0.35
                : ay + toastOffY + comboToastSample.dy;
            const ty = Math.min(yHi, Math.max(yLo, rawTy));
            const sc = Math.min(COMBO_TOAST_MAX_SCALE, Math.max(0, comboToastSample.scale));
            const points = snap.comboToastPoints[i] ?? 0;
            if (gpuVfxActive) {
                // `[WXG-T-1489 · 方案 A]` GPU 生产态改为无框立体描边飘字，去掉盘中厚重雕花大牌遮挡。
                if (sc > 0) {
                    drawComboSparks(builder, tx, ty, tier, snap.comboToastProgress[i]!, a * 0.85, sc * 0.72, starAccent, rm);
                }
                const basePx = tier >= 4 ? 38 : tier === 3 ? 35 : tier === 2 ? 32 : 28;
                const font = 'bold ' + Math.max(10, Math.round(basePx * sc)) + 'px sans-serif';
                const outline = withAlpha(COMBO_PLAQUE_INK.lv2Fill, 0.88 * a);
                const mainFill = tier >= 4
                    ? COMBO_PLAQUE_INK.lv4Stroke
                    : tier === 3
                        ? COMBO_PLAQUE_INK.lv3Fill
                        : tier === 2
                            ? COMBO_PLAQUE_INK.lv3Stroke
                            : COMBO_PLAQUE_INK.lv1Text;
                builder.text(tx, ty - 3, label, { fill: withAlpha(WOOD_CONTROL_INK.confirmTop, 0.55 * a), font, align: 'center', baseline: 'middle' });
                builder.text(tx - 2, ty, label, { fill: outline, font, align: 'center', baseline: 'middle' });
                builder.text(tx + 2, ty, label, { fill: outline, font, align: 'center', baseline: 'middle' });
                builder.text(tx, ty - 2, label, { fill: outline, font, align: 'center', baseline: 'middle' });
                builder.text(tx, ty + 2, label, { fill: outline, font, align: 'center', baseline: 'middle' });
                builder.text(tx, ty, label, { fill: withAlpha(mainFill, a), font, align: 'center', baseline: 'middle' });
                if (points > 0) {
                    const py = ty - 32 * sc;
                    const ptsFont = 'bold ' + Math.max(9, Math.round(22 * sc)) + 'px sans-serif';
                    const ptsOut = withAlpha(COMBO_PLAQUE_INK.lv2Fill, 0.85 * a);
                    builder.text(tx - 1.5, py, `+${points}`, { fill: ptsOut, font: ptsFont, align: 'center', baseline: 'middle' });
                    builder.text(tx + 1.5, py, `+${points}`, { fill: ptsOut, font: ptsFont, align: 'center', baseline: 'middle' });
                    builder.text(tx, py - 1.5, `+${points}`, { fill: ptsOut, font: ptsFont, align: 'center', baseline: 'middle' });
                    builder.text(tx, py + 1.5, `+${points}`, { fill: ptsOut, font: ptsFont, align: 'center', baseline: 'middle' });
                    builder.text(tx, py, `+${points}`, { fill: withAlpha(COMBO_PLAQUE_INK.lv1Text, a), font: ptsFont, align: 'center', baseline: 'middle' });
                }
            } else {
                if (sc > 0) {
                    drawComboPlaque(builder, tier, tx, ty, sc, a, rm, snap.comboToastProgress[i]!, haloGlow, false);
                    drawComboSparks(builder, tx, ty, tier, snap.comboToastProgress[i]!, a, sc, starAccent, rm);
                }
                const font = 'bold ' + Math.max(8, Math.round(COMBO_TOAST_FONT_BASE * comboToastSample.scale)) + 'px sans-serif';
                // `[WXG-T-1428 T-Fix-06/07]` Lv4 皇冠占顶缘 ⇒ 主文字下移 7dp 避让（其余档零偏移；y-up 下减 y 才是下移）。
                const lv4Drop = tier >= 4 ? FLOW_TOAST_LV4_TEXT_DROP * sc : 0;
                const textInk = tier >= 4
                    ? COMBO_PLAQUE_INK.lv4Text
                    : tier === 3
                        ? COMBO_PLAQUE_INK.lv3Text
                        : tier === 2
                            ? COMBO_PLAQUE_INK.lv2Text
                            : COMBO_PLAQUE_INK.lv1Text;
                builder.text(tx, ty - 1 - lv4Drop, label, {
                    fill: withAlpha(tier === 3 ? COMBO_PLAQUE_INK.lv3Edge : WOOD_CONTROL_INK.confirmTop, 0.55 * a),
                    font,
                    align: 'center',
                    baseline: 'middle',
                });
                builder.text(tx, ty - lv4Drop, label, { fill: withAlpha(textInk, a), font, align: 'center', baseline: 'middle' });
                if (points > 0) {
                    const ptsFont = 'bold ' + Math.max(8, Math.round(FLOW_TOAST_POINTS_FONT_SIZE * comboToastSample.scale)) + 'px sans-serif';
                    builder.text(tx, ty - 26 * sc - 1, `+${points}`, {
                        fill: withAlpha(WOOD_CONTROL_INK.confirmTop, 0.55 * a),
                        font: ptsFont,
                        align: 'center',
                        baseline: 'middle',
                    });
                    builder.text(tx, ty - 26 * sc, `+${points}`, {
                        fill: withAlpha(tier === 3 ? COMBO_PLAQUE_INK.lv3Text : WOOD_CONTROL_INK.confirmText, a),
                        font: ptsFont,
                        align: 'center',
                        baseline: 'middle',
                    });
                }
            }
        }
    }
}

/** `[WXG-T-1291]` 通用 `+Xs` 飞钟通道（`reduceMotion` 原地淡出）。 */
export function drawTimeBonusFlies(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    theme: VfxTheme = DEFAULT_VFX_THEME,
): void {
    if (snap.timeFlyCount <= 0) return;
    const targetX = DESIGN_W / 2;
    const targetY = hudTimerCy(snap);
    const rm = snap.reduceMotion;
    const accentHex = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const ringHex = theme.isClassic ? WOOD_CONTROL_INK.amberTabBorder : theme.vfxGlow;
    for (let i = 0; i < snap.timeFlyCount; i++) {
        const sec = snap.timeFlySeconds[i]!;
        if (!(sec > 0)) continue;
        const reason = snap.timeFlyReason[i]!;
        const row = snap.timeFlyRows[i]!;
        const col = snap.timeFlyCols[i]!;
        if (row < 0 || col < 0) continue;
        const x0 = comboCellCenterX(snap, col);
        const startX = snap.comboToastCount > 0 ? Math.min(DESIGN_W - 60, x0 + 46) : x0;
        const y0 = comboCellCenterY(snap, row);
        const p = snap.timeFlyProgress[i]!;
        let px = startX;
        let py = y0 + 34;
        let alpha = 1;
        if (rm) {
            alpha = Math.max(0, 1 - p);
        } else {
            timeFlyPointInto(p, startX, y0, targetX, targetY, timeFlyPoint);
            px = timeFlyPoint.x;
            py = timeFlyPoint.y;
            alpha = timeFlyPoint.alpha;
        }
        if (alpha <= 0) continue;
        const plateX = px - TIME_FLY_PLATE_W / 2;
        const plateY = py - TIME_FLY_PLATE_H / 2;
        if (reason === 1) {
            builder.rect(plateX - 2, plateY - 2, TIME_FLY_PLATE_W + 4, TIME_FLY_PLATE_H + 4, {
                stroke: withAlpha(ringHex, alpha),
                lineWidth: 2,
                radius: TIME_FLY_PLATE_H / 2 + 2,
            });
        }
        builder.rect(plateX, plateY, TIME_FLY_PLATE_W, TIME_FLY_PLATE_H, {
            fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.9 * alpha),
            stroke: withAlpha(accentHex, alpha),
            lineWidth: 1.5,
            radius: TIME_FLY_PLATE_H / 2,
        });
        builder.text(px, py, `+${Math.round(sec)}s`, {
            fill: withAlpha(accentHex, alpha),
            font: TIME_FLY_LABEL_FONT,
            align: 'center',
            baseline: 'middle',
        });
        if (!rm) {
            const ang = p * Math.PI * 2 + i * 1.3;
            const off = 18;
            drawGoldStar(builder, px + Math.cos(ang) * off, py + Math.sin(ang) * off, 4.5, alpha, Math.PI / 4 + ang, accentHex);
            drawGoldStar(builder, px - Math.cos(ang) * off, py - Math.sin(ang) * off, 3.5, alpha * 0.8, Math.PI / 4 - ang, ringHex);
        }
    }
}
// #endregion
