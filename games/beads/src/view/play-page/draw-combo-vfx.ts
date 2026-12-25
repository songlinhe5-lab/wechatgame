/** 对局页飞行珠与连击特效绘制域（`[WXG-T-1388]`）：R-1 禁反引宿主，热路径零分配、零裸 hex。 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { BEAD_SIZE_SMALL } from '../../config/tuning/bead-style.js';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { TRAY_COLS, TRAY_SLOT, trayPreviewFits } from '../../config/tuning/board-tray.js';
import { DESIGN_W, HUD_BAND, PUZZLE_BAND, TRAY_BAND } from '../../config/tuning/layout.js';
import { COMBO_SPARK_COUNTS, COMBO_SPARK_GOLDEN_ANGLE_DEG, COMBO_SPARK_POOL_MAX, COMBO_SWEEP_ALPHA_MAX, COMBO_TOAST_OFFSET_Y } from '../../config/tuning/motion-feedback.js';
import { FLIGHT_ARC_DIST_RATIO, FLIGHT_ARC_MAX_PX, FLIGHT_ARC_MIN_PX, FLIGHT_KIND_BOARD_TO_BOARD, FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_KIND_TRAY_TO_BOARD, FLIGHT_POOL_MAX, FLIGHT_TRAIL_ALPHAS, FLIGHT_TRAIL_LAG_STEP, FLIGHT_TRAIL_MIN_DIST_CELLS, FLIGHT_TRAIL_RADIUS_RATIOS, FLIGHT_TRAIL_STEPS, FLOW_FEVER_RIM_PERIOD_MS } from '../../config/tuning/motion-flight.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../config/tuning/visual.js';

import type { BeadsSnapshot } from '../../game/state.js';
import { DIALOG_CONTENT_TEXTURES } from '../../config/tuning/dialog.js';
import { COMBO_PLAQUE_INK, PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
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

/** `[WXG-T-1149]` 三路径飞行珠：只读快照，toTray 分路与容器成对门见 `[WXG-T-1169/1182]`。 */
export function drawFlights(builder: RenderModelBuilder, snap: BeadsSnapshot, inks: BeadInks, toTray: boolean): void {
  if (snap.flightCount <= 0 || snap.reduceMotion) return;
  const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
  const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
  const lay = flightTrayLayoutFor(rows);
  const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;
  // 仅 toTray 路开容器，且本路有活跃珠才成对开容器（`[WXG-T-1169/1182]`）。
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
      // 屏外目标 ⇒ 瞬落（仍发目标珠命令）。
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
const comboStarSample: ComboStarSample = { x: 0, y: 0, radius: 0, alpha: 0, rot: 0 };
const comboToastSample: ComboToastSample = { dy: 0, scale: 0, alpha: 0 };
const timeFlyPoint: TimeFlyPoint = { x: 0, y: 0, alpha: 0 };
const FLOW_FEVER_RIM_ALPHA_MID = 0.25;
const FLOW_FEVER_RIM_ALPHA_AMP = 0.09;
const FLOW_FEVER_RIM_ALPHA_STATIC = 0.24;
const FLOW_AURA_RIM_PERIOD_MS = 2400;
const FLOW_AURA_RIM_ALPHA_MID = 0.16;
const FLOW_AURA_RIM_ALPHA_AMP = 0.06;
const FLOW_AURA_RIM_ALPHA_STATIC = 0.14;
const FLOW_TOAST_PLATE_W_LV1 = 200;
const FLOW_TOAST_PLATE_W_LV2 = 236;
const FLOW_TOAST_PLATE_W_LV3 = 272;
const FLOW_TOAST_PLATE_W_LV4 = 316;
const FLOW_TOAST_PLATE_H = 78;
// `[WXG-T-1428 T-Fix-06]` Lv4 熔金皇冠牌面原尺寸（@2x 496×168 ÷2）：位图腿按此等比整张 blit，
// ⛔ 走 9-slice 横拉（旧 316×78 会把顶缘中轴小皇冠拉扁，spec `hint-feedback-art-spec.md §7.1`）。
const FLOW_TOAST_LV4_CROWN_W = 248;
const FLOW_TOAST_LV4_CROWN_H = 84;
// 皇冠占顶缘 ⇒ 主文字基线下移≈ 7dp（@2x +14px）作皇冠正下方视觉居中（§7.1 T_offset）。
const FLOW_TOAST_LV4_TEXT_DROP = 7;
const FLOW_TOAST_POINTS_FONT_SIZE = 20;
const FLOW_TOAST_LV3_HALO_ALPHAS = [0.16, 0.09] as const;
const FLOW_TOAST_LV4_HALO_ALPHAS = [0.18, 0.11, 0.06] as const;
const TIME_FLY_PLATE_W = 76;
const TIME_FLY_PLATE_H = 42;
const TIME_FLY_LABEL_FONT = 'bold 28px sans-serif';
const comboStarVerts: number[] = new Array(8).fill(0);
const comboSweepVerts: number[] = new Array(8).fill(0);
const COMBO_TOAST_X_MARGIN = 90;
const COMBO_TOAST_FONT_BASE = 34;
const COMBO_HALO_W = 14;
const COMBO_HALO_ALPHAS = [0.20, 0.12, 0.06] as const;
/** `[WXG-T-1428]` 四档牌面 9-slice 源端帽、纹理键与火星/皇冠 scratch。 */
const COMBO_PLAQUE_SLICES = [nineSliceFx(56, 40), nineSliceFx(64, 44), nineSliceFx(72, 48), nineSliceFx(88, 64)] as const;
const COMBO_PLAQUE_TEX = [
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood,
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze,
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold,
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten,
] as const;
const COMBO_PLAQUE_W = [FLOW_TOAST_PLATE_W_LV1, FLOW_TOAST_PLATE_W_LV2, FLOW_TOAST_PLATE_W_LV3, FLOW_TOAST_PLATE_W_LV4] as const;
const comboSparkX = new Float32Array(COMBO_SPARK_POOL_MAX);
const comboSparkY = new Float32Array(COMBO_SPARK_POOL_MAX);
const comboCrownVerts = new Float32Array(12);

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

/** `[WXG-T-1350]` 放大态告急 U 型红晕边缘框（锚 PUZZLE_BAND 三边）。 */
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

/** `[WXG-T-1361]` 放大态青瓷细框（与 U1 同构）。 */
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

/** 四档连击牌面（`[WXG-T-1428]`）：位图 9-slice 或高保真程序化降级腿。 */
function drawComboPlaque(
    builder: RenderModelBuilder,
    tier: number,
    tx: number,
    ty: number,
    sc: number,
    a: number,
    rm: boolean,
    p: number,
    haloGlow: string,
): void {
    const idx = tier >= 4 ? 3 : tier === 3 ? 2 : tier === 2 ? 1 : 0;
    const plateW = COMBO_PLAQUE_W[idx]! * sc;
    const plateH = FLOW_TOAST_PLATE_H * sc;
    const plateX = tx - plateW / 2;
    const plateY = ty - plateH / 2 - 6 * sc;
    if (idx === 3) {
        for (let l = FLOW_TOAST_LV4_HALO_ALPHAS.length - 1; l >= 0; l--) {
            const grow = (l + 1) * 9 * sc;
            builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                fill: withAlpha(haloGlow, FLOW_TOAST_LV4_HALO_ALPHAS[l]! * a),
                radius: 16 * sc + grow,
            });
        }
    } else if (idx === 2) {
        for (let l = FLOW_TOAST_LV3_HALO_ALPHAS.length - 1; l >= 0; l--) {
            const grow = (l + 1) * 8 * sc;
            builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                fill: withAlpha(haloGlow, FLOW_TOAST_LV3_HALO_ALPHAS[l]! * a),
                radius: 16 * sc + grow,
            });
        }
    }
    const tex = COMBO_PLAQUE_TEX[idx]!;
    if (menuBitmapReady(tex)) {
        if (idx === 3) {
            // Lv4 皇冠：按原比例 248×84 等比 sc 整张 blit（⛔ 9-slice `fx`），防中轴皇冠横拉变形（T-Fix-06）。
            const cw = FLOW_TOAST_LV4_CROWN_W * sc;
            const ch = FLOW_TOAST_LV4_CROWN_H * sc;
            builder.blit(tex, tx - cw / 2, ty - ch / 2 - 6 * sc, cw, ch, { alpha: a });
        } else {
            builder.blit(tex, plateX, plateY, plateW, plateH, { fx: COMBO_PLAQUE_SLICES[idx]!, alpha: a });
        }
    } else if (idx === 0) {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv1Fill, 0.94 * a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv1Stroke, a),
            lineWidth: 2,
            radius: 16 * sc,
        });
        builder.rect(plateX + 10 * sc, plateY + plateH - 5 * sc, plateW - 20 * sc, 2 * sc, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv1Stroke, 0.35 * a),
            radius: 1,
        });
    } else if (idx === 1) {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv2Fill, 0.95 * a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv2Stroke, a),
            lineWidth: 2.5,
            radius: 16 * sc,
        });
        const rx = 12 * sc;
        const ry = 11 * sc;
        for (let k = 0; k < 4; k++) {
            builder.circle(k % 2 === 0 ? plateX + rx : plateX + plateW - rx, k < 2 ? plateY + ry : plateY + plateH - ry, 4 * sc, {
                fill: withAlpha(COMBO_PLAQUE_INK.lv2Rivet, a),
                stroke: withAlpha(COMBO_PLAQUE_INK.lv2Stroke, a),
                lineWidth: 1.5,
            });
        }
    } else if (idx === 2) {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv3Fill, a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv3Edge, a),
            lineWidth: 2.5,
            radius: 16 * sc,
        });
        builder.rect(plateX + 4 * sc, plateY + 4 * sc, plateW - 8 * sc, plateH - 8 * sc, {
            stroke: withAlpha(COMBO_PLAQUE_INK.lv3Stroke, 0.9 * a),
            lineWidth: 1.5,
            radius: 12 * sc,
        });
        if (!rm) {
            const half = 12 * sc;
            const sx = plateX - half + ((p * 1.2) % 1) * (plateW + 2 * half);
            const yB = plateY + 2 * sc;
            const yT = plateY + plateH - 2 * sc;
            comboSweepVerts[0] = sx - half; comboSweepVerts[1] = yB;
            comboSweepVerts[2] = sx + half; comboSweepVerts[3] = yB;
            comboSweepVerts[4] = sx + half + (yT - yB); comboSweepVerts[5] = yT;
            comboSweepVerts[6] = sx - half + (yT - yB); comboSweepVerts[7] = yT;
            builder.polygon(comboSweepVerts, { fill: withAlpha(COMBO_PLAQUE_INK.lv3Stroke, 0.4 * a) });
        }
    } else {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv4Fill, a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv4Stroke, a),
            lineWidth: 2.5,
            radius: 16 * sc,
        });
        builder.rect(plateX + 5 * sc, plateY + 5 * sc, plateW - 10 * sc, plateH - 10 * sc, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv4Core, 0.65 * a),
            radius: 12 * sc,
        });
        const cw = 18 * sc;
        const ch = 14 * sc;
        const top = plateY + plateH;
        comboCrownVerts[0] = tx - cw; comboCrownVerts[1] = top;
        comboCrownVerts[2] = tx - cw; comboCrownVerts[3] = top + ch;
        comboCrownVerts[4] = tx - cw * 0.45; comboCrownVerts[5] = top + ch * 0.4;
        comboCrownVerts[6] = tx; comboCrownVerts[7] = top + ch * 1.15;
        comboCrownVerts[8] = tx + cw * 0.45; comboCrownVerts[9] = top + ch * 0.4;
        comboCrownVerts[10] = tx + cw; comboCrownVerts[11] = top;
        builder.polygon(comboCrownVerts, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv4Crown, a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv4Stroke, a),
            lineWidth: 1.5,
        }, 6);
        if (!rm) {
            builder.circle(tx, ty, (0.55 + 0.35 * p) * plateW, {
                stroke: withAlpha(COMBO_PLAQUE_INK.lv4Stroke, (1 - p) * 0.6 * a),
                lineWidth: 3,
            });
        }
    }
}

/** 四档火星粒子池（`[WXG-T-1428]`）：36 槽 Float32Array + 黄金角确定性轨迹。 */
function drawComboSparks(
    builder: RenderModelBuilder,
    tx: number,
    ty: number,
    tier: number,
    p: number,
    a: number,
    sc: number,
    accent: string,
    rm: boolean,
): void {
    if (rm || p <= 0 || p >= 1) return;
    const idx = tier >= 4 ? 3 : tier === 3 ? 2 : tier === 2 ? 1 : 0;
    const count = COMBO_SPARK_COUNTS[idx]!;
    const ease = 1 - (1 - p) * (1 - p);
    const golden = (COMBO_SPARK_GOLDEN_ANGLE_DEG * Math.PI) / 180;
    for (let i = 0; i < count; i++) {
        const ang = i * golden + idx * 0.7;
        const reach = (52 + (i % 4) * 18) * sc * ease;
        comboSparkX[i] = tx + Math.cos(ang) * reach;
        comboSparkY[i] = ty + Math.sin(ang) * reach * 0.72;
        const r = (3.4 - 1.6 * p) * (i % 2 === 0 ? 1 : 0.65) * sc;
        if (r > 0.4) {
            builder.circle(comboSparkX[i]!, comboSparkY[i]!, r, {
                fill: withAlpha(i % 4 === 0 ? COMBO_PLAQUE_INK.lv4Crown : accent, a * (1 - p) * (i % 3 === 0 ? 1 : 0.78)),
            });
        }
    }
}

/** 连击特效：盘缘优先级栈 + 三档主特效 + 续连微脉冲 + 四档飘字牌面/火星池。 */
export function drawComboVfx(builder: RenderModelBuilder, snap: BeadsSnapshot, theme: VfxTheme = DEFAULT_VFX_THEME): void {
    const rm = snap.reduceMotion;
    const starAccent = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxAccent;
    const haloGlow = theme.isClassic ? WOOD_CONTROL_INK.goldAccent : theme.vfxGlow;
    const m2RimOn = snap.hourglassFreezeRemainingSec > 0;
    const urgentRimOn = !m2RimOn && snap.urgentVisual;
    const feverRimOn = !m2RimOn && !urgentRimOn && snap.flowComboTier >= 4 && snap.flowComboWindowRatio > 0;
    const burstRimAllowed = !m2RimOn && !urgentRimOn && !feverRimOn;
    const burstRimOn = snap.comboVfxKind === 'burst' && snap.comboVfxProgress > 0;
    const auraRimOn = burstRimAllowed && !burstRimOn && snap.flowAuraGraduated;
    if (m2RimOn && snap.panoramaMode !== 0) {
        drawCeladonUTopRim(builder, celadonRimAlpha(snap));
    } else if (urgentRimOn && snap.panoramaMode !== 0) {
        drawUrgentUTopRim(builder, urgentRimAlpha(snap));
    }
    if (feverRimOn) {
        const feverAlpha = rm
            ? FLOW_FEVER_RIM_ALPHA_STATIC
            : FLOW_FEVER_RIM_ALPHA_MID
              + FLOW_FEVER_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_FEVER_RIM_PERIOD_MS) * Math.PI * 2);
        drawBoardHalo(builder, snap, feverAlpha, 0, COMBO_HALO_W, haloGlow);
        drawBoardHalo(builder, snap, feverAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
    }
    if (auraRimOn) {
        const auraAlpha = rm
            ? FLOW_AURA_RIM_ALPHA_STATIC
            : FLOW_AURA_RIM_ALPHA_MID
              + FLOW_AURA_RIM_ALPHA_AMP * Math.sin((snap.phaseElapsed * 1000 / FLOW_AURA_RIM_PERIOD_MS) * Math.PI * 2);
        drawBoardHalo(builder, snap, auraAlpha, 0, COMBO_HALO_W, haloGlow);
        drawBoardHalo(builder, snap, auraAlpha * 0.6, COMBO_HALO_W + 2, COMBO_HALO_W, haloGlow);
    }
    if (snap.comboVfxKind && snap.comboVfxProgress > 0) {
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
            const tx = Math.min(DESIGN_W - COMBO_TOAST_X_MARGIN, Math.max(COMBO_TOAST_X_MARGIN, ax));
            const ty = Math.min(yHi, Math.max(yLo, ay + COMBO_TOAST_OFFSET_Y + comboToastSample.dy));
            const sc = Math.min(1, comboToastSample.scale > 0 ? comboToastSample.scale : 0);
            const points = snap.comboToastPoints[i] ?? 0;
            if (sc > 0) {
                drawComboPlaque(builder, tier, tx, ty, sc, a, rm, snap.comboToastProgress[i]!, haloGlow);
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

/** `[WXG-T-1291]` 通用 `+Xs` 飞钟通道（`reduceMotion` 原地淡出）。 */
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
