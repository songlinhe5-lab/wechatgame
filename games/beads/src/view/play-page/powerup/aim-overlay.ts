/**
 * aim-overlay.ts — 道具两步瞄准预览层、危机光晕、沙漏冻结进度条与全屏青瓷冰框。
 *
 * 零漂移红线：闲置态（`aimingPowerup === ''`、`hourglassFreezeRemainingSec === 0`、
 * `trayUsed < 0.8 * cap`、`!urgentVisual`）全部早退，产出 **0 条** 绘制命令！
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { TRAY_COLS, trayPreviewFits } from '../../../config/tuning/board-tray.js';
import {
  HOURGLASS_MAX_USES_PER_LEVEL,
  HOURGLASS_THAW_WARN_S,
  WINDOW_RESTORE_DIMS,
  type AllPowerupType,
} from '../../../config/tuning/gameplay-powerups.js';
import { liveVisibleXMaxVal, liveVisibleXMinVal } from '../../../config/tuning/layout.js';
import { aimCancelBannerRect } from '../../../config/tuning/powerup-layout.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import {
  SIEVE_LOCAL_RADIUS_BY_LEVEL,
  computeAnchoredWindowRect,
} from '../../../systems/powerup-smart-solver.js';
import { withAlpha, type BeadsPalette } from '../../palette.js';
import { UI_FONT } from '../../ui-theme.js';
import { boardCenterX, boardCenterY, flightTrayLayoutFor } from '../shared.js';

/** 道具瞄准顶部取消横幅 + 棋盘预览框/筛圈/托盘高亮。 */
export function drawAimOverlay(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
): void {
  const aim = snap.aimingPowerup;
  if (aim === '') return;

  const pulse = snap.reduceMotion ? 1 : 0.72 + 0.28 * Math.sin(snap.pulseClock * 0.008);
  const accent = aim === 'randomRestore'
    ? PLAY_PLAN_D_TOKENS.celadonRim
    : aim === 'trayRestore'
      ? WOOD_CONTROL_INK.amberTabBorder
      : WOOD_CONTROL_INK.goldAccent;

  // 1) 顶部取消横幅（与 AimingController.hitCancelBanner 共用单源几何）
  const ban = aimCancelBannerRect(snap.hudDy);
  const tip = aim === 'trayRestore'
    ? `点托盘扫回 ${snap.aimingCount} 颗 · 点此取消`
    : aim === 'randomRestore'
      ? (snap.aimingFragCount > 0
          ? `点圈内筛 ${snap.aimingCount} 颗(孤${snap.aimingFragCount}) · 点此取消`
          : `点圈内筛出 ${snap.aimingCount} 颗 · 点此取消`)
      : `点框内熨贴 ${snap.aimingCount} 颗 · 点此取消`;
  builder.rect(ban.x, ban.bottom - 3, ban.w, ban.h, {
    fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.30),
    radius: ban.h * 0.5,
  });
  builder.rect(ban.x, ban.bottom, ban.w, ban.h, {
    fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.94),
    stroke: withAlpha(accent, 0.92 * pulse),
    lineWidth: 2.5,
    radius: ban.h * 0.5,
  });
  builder.text(ban.x + ban.w * 0.5, ban.bottom + ban.h * 0.5, tip, {
    fill: WOOD_CONTROL_INK.confirmText,
    font: UI_FONT.cell,
    align: 'center',
    baseline: 'middle',
  });

  // 2) 目标高亮预览
  const cell = snap.gridCell;
  if (aim === 'windowRestore') {
    const lv = snap.powerupLevels.windowRestore ?? 1;
    const dims = WINDOW_RESTORE_DIMS[lv];
    const rect = computeAnchoredWindowRect(
      { rows: snap.gridRows, cols: snap.gridCols } as Parameters<typeof computeAnchoredWindowRect>[0],
      snap.aimingRow,
      snap.aimingCol,
      dims,
    );
    const x0 = boardCenterX(snap, rect.col) - cell * 0.5;
    const x1 = boardCenterX(snap, rect.col + rect.cols - 1) + cell * 0.5;
    const yTop = boardCenterY(snap, rect.row) + cell * 0.5;
    const yBot = boardCenterY(snap, rect.row + rect.rows - 1) - cell * 0.5;
    builder.rect(x0, yBot, x1 - x0, yTop - yBot, {
      fill: withAlpha(accent, 0.14 * pulse),
      stroke: withAlpha(accent, 0.92 * pulse),
      lineWidth: 3.5,
      radius: Math.round(cell * 0.28),
    });
    return;
  }

  if (aim === 'randomRestore') {
    const lv = snap.powerupLevels.randomRestore ?? 1;
    const rCells = SIEVE_LOCAL_RADIUS_BY_LEVEL[lv];
    const cx = boardCenterX(snap, snap.aimingCol);
    const cy = boardCenterY(snap, snap.aimingRow);
    const radius = rCells * cell;
    builder.circle(cx, cy, radius, {
      fill: withAlpha(accent, 0.12 * pulse),
      stroke: withAlpha(accent, 0.92 * pulse),
      lineWidth: 3.5,
    });
    const tickCol = withAlpha(accent, 0.92 * pulse);
    builder.line(cx + radius - 6, cy, cx + radius + 5, cy, tickCol, 2.5);
    builder.line(cx - radius + 6, cy, cx - radius - 5, cy, tickCol, 2.5);
    builder.line(cx, cy + radius - 6, cx, cy + radius + 5, tickCol, 2.5);
    builder.line(cx, cy - radius + 6, cx, cy - radius - 5, tickCol, 2.5);
    builder.circle(cx, cy, Math.max(8, cell * 0.45), {
      stroke: withAlpha(palette.hintBlue, 0.85 * pulse),
      lineWidth: 2,
    });
    return;
  }

  // trayRestore：高亮托盘面板区域
  const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
  const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
  const lay = flightTrayLayoutFor(rows);
  const left = lay.slotCenterX(0) - 42;
  const right = lay.slotCenterX(TRAY_COLS - 1) + 42;
  const top = lay.slotCenterY(0) + 42;
  const bottom = lay.slotCenterY(Math.max(0, rows - 1)) - 42;
  builder.rect(left, bottom, right - left, top - bottom, {
    fill: withAlpha(accent, 0.10 * pulse),
    stroke: withAlpha(accent, 0.94 * pulse),
    lineWidth: 4,
    radius: 22,
  });
}

/** 道具卡选中态 / 危机救援脉冲光晕（平时 0 条指令，保证金样零漂移）。 */
export function drawPowerupCardCrisisGlow(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  type: AllPowerupType,
  x: number,
  bottom: number,
  w: number,
  h: number,
): void {
  const isAimed = snap.aimingPowerup === type;
  let trayUrgent = false;
  if (type === 'trayRestore' && snap.traySlots.length > 0) {
    let used = 0;
    for (let i = 0; i < snap.traySlots.length; i++) {
      const slot = snap.traySlots[i];
      if (slot && slot.state !== 'free') used += 1;
    }
    trayUrgent = used >= snap.traySlots.length * 0.8;
  }
  const hgRescue =
    type === 'hourglass' &&
    snap.urgentVisual &&
    snap.hourglassFreezeRemainingSec <= 0 &&
    snap.hourglassUsedThisLevel < HOURGLASS_MAX_USES_PER_LEVEL;

  if (!isAimed && !trayUrgent && !hgRescue) return;
  const pulse = snap.reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(snap.pulseClock * 0.009);
  const color = hgRescue
    ? PLAY_PLAN_D_TOKENS.celadonRim
    : trayUrgent && !isAimed
      ? WOOD_CONTROL_INK.amberTabBorder
      : WOOD_CONTROL_INK.goldAccent;
  const pad = isAimed ? 5 : 4;
  builder.rect(x - pad, bottom - pad, w + pad * 2, h + pad * 2, {
    stroke: withAlpha(color, (isAimed ? 0.95 : 0.78) * pulse),
    lineWidth: isAimed ? 4.5 : 3.5,
    radius: 22,
  });
}

/** 定格沙漏激活期间，在顶部倒计时胶囊下方绘制收缩式青瓷冻结条（末 2s 琥珀解冻预警）。 */
export function drawHourglassFreezeBar(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  capLeft: number,
  capBottom: number,
  capW: number,
): void {
  const rem = snap.hourglassFreezeRemainingSec;
  if (!(rem > 0)) return;
  const total = snap.hourglassFreezeTotalSec > 0 ? snap.hourglassFreezeTotalSec : rem;
  const ratio = Math.max(0, Math.min(1, rem / total));
  const thawing = rem <= HOURGLASS_THAW_WARN_S;
  const pulse = thawing && !snap.reduceMotion ? 0.55 + 0.45 * Math.sin(snap.pulseClock * 0.016) : 1;
  const barColor = thawing ? WOOD_CONTROL_INK.amberTabBorder : PLAY_PLAN_D_TOKENS.celadonRim;
  const barH = 8;
  const barY = capBottom - 13;

  builder.rect(capLeft + 4, barY, capW - 8, barH, {
    fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.72),
    radius: barH * 0.5,
  });
  const fillW = Math.max(0, (capW - 10) * ratio);
  if (fillW > 1) {
    builder.rect(capLeft + 5, barY + 1, fillW, barH - 2, {
      fill: withAlpha(barColor, 0.95 * pulse),
      radius: (barH - 2) * 0.5,
    });
  }
  const secText = `定格 ${Math.ceil(rem)}s`;
  builder.text(capLeft + capW * 0.5, barY - 14, secText, {
    fill: withAlpha(barColor, 0.95 * pulse),
    font: UI_FONT.badge,
    align: 'center',
    baseline: 'middle',
  });
}

/** 全屏四边三阶青瓷冰霜晕（普通态与放大态通用，与 `drawUrgentScreenRim` 同构）。 */
export function drawCeladonScreenRim(builder: RenderModelBuilder, alpha: number): void {
  if (!(alpha > 0)) return;
  const visXMin = liveVisibleXMinVal();
  const visXMax = liveVisibleXMaxVal();
  const fullW = visXMax - visXMin;
  const fullH = builder.height;
  const drawBand = (inset: number, thick: number, bandAlpha: number): void => {
    if (thick <= 0 || bandAlpha <= 0) return;
    const fill = withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, bandAlpha);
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
  drawBand(18, 18, alpha * 0.18);
  drawBand(6, 12, alpha * 0.45);
  drawBand(0, 6, alpha);
}
