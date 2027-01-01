/**
 * sieve-dish-vfx.ts — 挑色盘（`randomRestore`）实体胡桃木镶金分豆碟 B 演出切片（WXG-T-1519）。
 * 依赖红线：零反引 `draw-combo-vfx.ts`、零裸 hex（走 `SIEVE_DISH_INK` / `WOOD_CONTROL_INK`）、热路径零分配。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { beadStyleHoleGauge, isHolelessBeadStyle } from '../../../config/tuning/bead-style.js';
import { BEAD_CELL } from '../../../config/tuning/board-grid.js';
import { TRAY_COLS, TRAY_SLOT } from '../../../config/tuning/board-tray.js';
import { DIALOG_CONTENT_TEXTURES } from '../../../config/tuning/dialog.js';
import { FLIGHT_KIND_BOARD_TO_BOARD, FLIGHT_POOL_MAX, POWERUP_SIEVE_PAIR_GAP_MS, powerupStaggerDelayMs } from '../../../config/tuning/motion-flight.js';
import { BEAD_DRAW_INSET, BEAD_DRAW_INSET_SMALL } from '../../../config/tuning/visual.js';
import { SIEVE_DISH_INK, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawFilledBead, type FilledBeadOptions } from '../../bead-render.js';
import { menuBitmapReady } from '../../bitmap-ready.js';
import { DEMO_BEAD_INKS, withAlpha, type BeadInks } from '../../palette.js';
import { boardCenterX, boardCenterY, flightTrayLayoutFor } from '../shared.js';

const DISH_BASE_PX = 152;
const DISH_MAX_VISIBLE_BEADS = 24;
const DISH_GOLDEN_ANGLE = 2.3999632;
const DISH_RETRACT_MS = 260;
const dishBlitFx: { rotDeg: number } = { rotDeg: 0 };

const dishBeadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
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
  flight: true,
};

/**
 * 全部绘制封装于独立 `'sieveDish'` 容器（位于 `'tray'` 之后、道具带之前），确保严格命令序：
 *   Layer A 小碟贴图 → Layer B 碟内真实拼豆（随弹射逐颗递减）→ Layer C 入碟/出碟飞行豆（越过木框与金边）。
 */
export function drawSieveDishAndEjects(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  inks: BeadInks,
  lay: ReturnType<typeof flightTrayLayoutFor>,
  sizeSmall: boolean,
): void {
  const t = snap.sieveFunnelElapsedMs;
  const count = snap.sieveFunnelCount;
  const totalMs = snap.sieveFunnelTotalMs;
  if (t < 0 || t >= totalMs || count <= 0 || snap.reduceMotion) return;
  const hubCol = snap.sieveFunnelHubCol;
  const hubRow = snap.sieveFunnelHubRow;
  if (hubCol < 0 || hubRow < 0) return;
  const colorIdx = snap.sieveFunnelColorIdx;
  if (colorIdx <= 0) return;

  const hubX = boardCenterX(snap, hubCol);
  const hubY = boardCenterY(snap, hubRow);
  const gatherMs = snap.sieveFunnelGatherMs;
  const churnEndMs = snap.sieveFunnelChurnEndMs;
  const lastLaunchOffset = count > 1
    ? powerupStaggerDelayMs(count - 1, count, POWERUP_SIEVE_PAIR_GAP_MS, 1850)
    : 0;
  const retractStartMs = churnEndMs + lastLaunchOffset + 40;

  let launchedCount = 0;
  let sinceLastLaunchMs = 9999;
  if (t >= churnEndMs) {
    for (let k = 0; k < count; k++) {
      const dtLaunch = t - (churnEndMs + powerupStaggerDelayMs(k, count, POWERUP_SIEVE_PAIR_GAP_MS, 1850));
      if (dtLaunch >= 0) {
        launchedCount += 1;
        if (dtLaunch < sinceLastLaunchMs) sinceLastLaunchMs = dtLaunch;
      }
    }
  }

  let dishScale = 1;
  let dishAlpha = 1;
  let dishOx = hubX;
  let dishOy = hubY;
  let dishRotDeg = 0;
  let swirlRad = 0;
  let swirlJostle = 0;
  if (t < 180) {
    const u = Math.max(0, Math.min(1, t / 180));
    dishScale = u < 0.7 ? 1.16 - 0.20 * (u / 0.7) : 0.96 + 0.04 * ((u - 0.7) / 0.3);
    dishAlpha = Math.min(1, u * 1.8);
    dishOy = hubY + (1 - u) * 14;
    dishRotDeg = (1 - u) * -4;
  } else if (t < gatherMs) {
    dishScale = 1.0 + 0.022 * Math.abs(Math.sin(t * 0.032));
    dishRotDeg = Math.sin(t * 0.015) * 1.8;
  } else if (t < churnEndMs) {
    const u = Math.max(0, Math.min(1, (t - gatherMs) / Math.max(1, churnEndMs - gatherMs)));
    const env = Math.sin(Math.PI * u);
    dishOx = hubX + Math.cos(u * Math.PI * 4) * 4.5 * env;
    dishOy = hubY + Math.sin(u * Math.PI * 4) * 3.2 * env;
    dishRotDeg = Math.sin(u * Math.PI * 4) * 5.5 * env;
    dishScale = 1.02 + 0.02 * env;
    swirlRad = 0.55 * Math.sin(u * Math.PI * 2);
    swirlJostle = 1.6 * env;
  } else if (t < retractStartMs) {
    const recoil = sinceLastLaunchMs < 110 ? 0.024 * Math.sin((sinceLastLaunchMs / 110) * Math.PI) : 0;
    dishScale = 1.0 + recoil;
    dishOy = hubY - recoil * 60;
    dishRotDeg = Math.sin(t * 0.01) * 1.0;
  } else if (t < retractStartMs + DISH_RETRACT_MS) {
    const u = Math.max(0, Math.min(1, (t - retractStartMs) / DISH_RETRACT_MS));
    const e = u * u;
    dishScale = 1.0 + 0.08 * Math.sin(u * Math.PI * 0.6) - 0.18 * e;
    dishAlpha = Math.max(0, 1 - e);
    dishOy = hubY + 12 * e;
    dishRotDeg = u * 4;
  } else {
    dishAlpha = 0;
  }

  const dishSize = DISH_BASE_PX * dishScale;
  const bowlR = dishSize * 0.275;
  const dishBeadSize = Math.max(11, Math.min(20, snap.gridCell * 0.64)) * dishScale;
  const drawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
  const visibleCap = Math.min(count, DISH_MAX_VISIBLE_BEADS);
  const moveSpan = Math.max(120, gatherMs - 110);

  builder.beginContainer('sieveDish');

  // Layer A · 胡桃木镶金分豆碟（先提交 ⇒ 碟内豆与起飞豆严格压在其上方）
  if (dishAlpha > 0.015) {
    if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.sieveSortingDish)) {
      dishBlitFx.rotDeg = dishRotDeg;
      builder.blit(
        DIALOG_CONTENT_TEXTURES.sieveSortingDish,
        dishOx - dishSize * 0.5,
        dishOy - dishSize * 0.5,
        dishSize,
        dishSize,
        { alpha: dishAlpha, fx: dishBlitFx },
      );
    } else {
      const rOuter = dishSize * 0.44;
      builder.circle(dishOx, dishOy, rOuter, { fill: withAlpha(SIEVE_DISH_INK.outerWood, dishAlpha) });
      builder.circle(dishOx, dishOy, rOuter * 0.86, { stroke: withAlpha(SIEVE_DISH_INK.goldRim, dishAlpha), lineWidth: 5 });
      builder.circle(dishOx, dishOy, rOuter * 0.78, { fill: withAlpha(SIEVE_DISH_INK.innerWell, dishAlpha) });
    }
  }

  dishBeadDraft.targetColorIdx = colorIdx;
  dishBeadDraft.inks = inks;
  dishBeadDraft.styleId = snap.beadStyle;
  dishBeadDraft.drawInset = drawInset;
  dishBeadDraft.hideHole = isHolelessBeadStyle(snap.beadStyle);
  dishBeadDraft.maskGauge = beadStyleHoleGauge(snap.beadStyle);
  dishBeadDraft.dimMix = 0;
  dishBeadDraft.lift = 0;
  dishBeadDraft.liftX = 0;
  dishBeadDraft.scale = 1;
  dishBeadDraft.flight = true;

  // Layer B · 碟内真实拼豆（随发射真实递减）
  if (dishAlpha > 0.05) {
    if (t < gatherMs) {
      for (let k = 0; k < count; k++) {
        const stagger = (k % 6) * 22;
        const rawP = (t - stagger) / moveSpan;
        if (rawP < 1) continue;
        const slotIdx = k % visibleCap;
        const ang = slotIdx * DISH_GOLDEN_ANGLE + swirlRad;
        const rad = Math.sqrt((slotIdx + 0.5) / visibleCap) * bowlR;
        const settleMs = (rawP - 1) * moveSpan;
        const pop = settleMs < 90 ? 0.88 + 0.16 * Math.sin((settleMs / 90) * Math.PI) : 1;
        dishBeadDraft.size = dishBeadSize * pop;
        drawFilledBead(builder, dishOx + Math.cos(ang) * rad, dishOy + Math.sin(ang) * rad, colorIdx, dishBeadDraft);
      }
    } else {
      const remaining = Math.max(0, count - launchedCount);
      const showN = Math.min(remaining, DISH_MAX_VISIBLE_BEADS);
      dishBeadDraft.size = dishBeadSize;
      for (let idx = 0; idx < showN; idx++) {
        const ang = idx * DISH_GOLDEN_ANGLE + swirlRad;
        const rad = Math.sqrt((idx + 0.5) / visibleCap) * bowlR;
        const jx = swirlJostle > 0 ? Math.sin(t * 0.028 + idx * 2.1) * swirlJostle : 0;
        const jy = swirlJostle > 0 ? Math.cos(t * 0.024 + idx * 1.7) * swirlJostle : 0;
        drawFilledBead(builder, dishOx + Math.cos(ang) * rad + jx, dishOy + Math.sin(ang) * rad + jy, colorIdx, dishBeadDraft);
      }
    }
  }

  // Layer C1 · Phase 1 入碟飞行豆（包含从托盘越过木框吸起的同色豆）
  if (t < gatherMs) {
    for (let k = 0; k < count; k++) {
      const kind = snap.sieveFunnelSrcKind[k] ?? 0;
      const a = snap.sieveFunnelSrcA[k] ?? -1;
      const b = snap.sieveFunnelSrcB[k] ?? 0;
      if (a < 0) continue;
      const stagger = (k % 6) * 22;
      const rawP = (t - stagger) / moveSpan;
      if (rawP >= 1) continue;
      const sx = kind === 1 ? lay.slotCenterX(a % TRAY_COLS) : boardCenterX(snap, b);
      const sy = kind === 1 ? lay.slotCenterY(Math.floor(a / TRAY_COLS)) : boardCenterY(snap, a);
      const startSize = kind === 1 ? TRAY_SLOT : snap.gridCell;
      if (rawP <= 0) {
        dishBeadDraft.size = startSize;
        drawFilledBead(builder, sx, sy, colorIdx, dishBeadDraft);
        continue;
      }
      const slotIdx = k % visibleCap;
      const ang = slotIdx * DISH_GOLDEN_ANGLE + swirlRad;
      const rad = Math.sqrt((slotIdx + 0.5) / visibleCap) * bowlR;
      const tx = dishOx + Math.cos(ang) * rad;
      const ty = dishOy + Math.sin(ang) * rad;
      const e = rawP < 0.5 ? 2 * rawP * rawP : 1 - 2 * (1 - rawP) * (1 - rawP);
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.hypot(dx, dy);
      const arcH = Math.max(22, Math.min(58, dist * 0.25));
      const midX = (sx + tx) * 0.5;
      const midY = (sy + ty) * 0.5 + arcH;
      const u = 1 - e;
      const px = u * u * sx + 2 * u * e * midX + e * e * tx;
      const py = u * u * sy + 2 * u * e * midY + e * e * ty;
      const te = Math.max(0, e - 0.16);
      const tu = 1 - te;
      const tailX = tu * tu * sx + 2 * tu * te * midX + te * te * tx;
      const tailY = tu * tu * sy + 2 * tu * te * midY + te * te * ty;
      builder.line(tailX, tailY, px, py, WOOD_CONTROL_INK.goldAccent, 1.4, 0.34 * Math.sin(Math.PI * rawP));
      dishBeadDraft.size = (startSize + (dishBeadSize - startSize) * e) * (1 + 0.10 * Math.sin(Math.PI * rawP));
      drawFilledBead(builder, px, py, colorIdx, dishBeadDraft);
    }
  }

  // Layer C2 · Phase 3 出碟归位主飞行豆（压过香槟金碟边飞往盘面，并在 76% 处撞飞异色豆）
  if (t >= churnEndMs && snap.flightCount > 0) {
    let activeEjects = 0;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      if (snap.flightKinds[i] === FLIGHT_KIND_BOARD_TO_BOARD && snap.flightSlots[i] !== -2
        && snap.flightProgress[i]! > 0 && snap.flightProgress[i]! < 1) {
        activeEjects += 1;
      }
    }
    const showLines = activeEjects <= 8;
    const rimClearR = dishSize * 0.44;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      if (snap.flightKinds[i] !== FLIGHT_KIND_BOARD_TO_BOARD) continue;
      if (snap.flightSlots[i] === -2) continue;
      const progress = snap.flightProgress[i]!;
      if (progress <= 0 || progress >= 1) continue;
      const cIdx = snap.flightColors[i]!;
      const toX = boardCenterX(snap, snap.flightToCols[i]!);
      const toY = boardCenterY(snap, snap.flightToRows[i]!);
      const rawDx = toX - dishOx;
      const rawDy = toY - dishOy;
      const rawDist = Math.hypot(rawDx, rawDy);
      const dirX = rawDist > 1 ? rawDx / rawDist : 0;
      const dirY = rawDist > 1 ? rawDy / rawDist : 1;
      const lipOff = bowlR * 0.30;
      const fromX = dishOx + dirX * lipOff;
      const fromY = dishOy + dirY * lipOff;
      const toSize = snap.gridCell;
      const dx = toX - fromX;
      const dy = toY - fromY;
      const dist = Math.hypot(dx, dy);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - 2 * (1 - progress) * (1 - progress);
      const arcH = Math.max(28, Math.min(72, dist * 0.30));
      const midX = (fromX + toX) * 0.5;
      const midY = (fromY + toY) * 0.5 + arcH;
      const u = 1 - eased;
      const drawX = u * u * fromX + 2 * u * eased * midX + eased * eased * toX;
      const drawY = u * u * fromY + 2 * u * eased * midY + eased * eased * toY;
      const arcSin = Math.sin(Math.PI * eased);
      const drawSize = (dishBeadSize + (toSize - dishBeadSize) * eased) * (1 + 0.18 * arcSin);

      if (showLines) {
        const tailSpan = 0.28;
        const segs = 5;
        let txPrev = 0;
        let tyPrev = 0;
        for (let s = 0; s <= segs; s++) {
          const tp = Math.max(0, progress - tailSpan * (1 - s / segs));
          const te = tp < 0.5 ? 2 * tp * tp : 1 - 2 * (1 - tp) * (1 - tp);
          const tu = 1 - te;
          const lx = tu * tu * fromX + 2 * tu * te * midX + te * te * toX;
          const ly = tu * tu * fromY + 2 * tu * te * midY + te * te * toY;
          if (s > 0) {
            const wFrac = s / segs;
            builder.line(
              txPrev, tyPrev, lx, ly,
              s === segs ? WOOD_CONTROL_INK.warmCreamSub : WOOD_CONTROL_INK.goldAccent,
              0.9 + 1.6 * wFrac,
              0.12 + 0.36 * wFrac * Math.sin(Math.PI * Math.min(1, progress + 0.08)),
            );
          }
          txPrev = lx;
          tyPrev = ly;
        }
      }

      const gx = fromX + dx * eased;
      const gy = fromY + dy * eased - 4 - 8 * arcSin;
      if (Math.hypot(gx - dishOx, gy - dishOy) > rimClearR) {
        builder.circle(gx, gy, drawSize * 0.34, {
          fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.16 + 0.08 * (1 - arcSin)),
        });
      }

      dishBeadDraft.targetColorIdx = cIdx;
      dishBeadDraft.size = drawSize;
      drawFilledBead(builder, drawX, drawY, cIdx, dishBeadDraft);
    }
  }

  builder.endContainer();
}
