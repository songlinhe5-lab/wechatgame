/**
 * aim-overlay.ts — 道具两步瞄准预览层、危机光晕、沙漏冻结进度条与全屏青瓷冰框。
 *
 * 零漂移红线：闲置态（`aimingPowerup === ''`、`hourglassFreezeRemainingSec === 0`、
 * `trayUsed < 0.8 * cap`、`!urgentVisual`）全部早退，产出 **0 条** 绘制命令！
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { TRAY_COLS, trayPreviewFits, trayTopY } from '../../../config/tuning/board-tray.js';
import {
  WINDOW_RESTORE_DIMS,
  HOURGLASS_MAX_USES_PER_LEVEL,
  HOURGLASS_THAW_WARN_S,
  type AllPowerupType,
} from '../../../config/tuning/gameplay-powerups.js';
import { contentRimXMaxVal, contentRimXMinVal, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal } from '../../../config/tuning/layout.js';
import { aimCancelBannerRect, aimConfirmCapsuleRect, trayConfirmCapsuleRect } from '../../../config/tuning/powerup-layout.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { computeAnchoredWindowRect } from '../../../systems/powerup-smart-solver.js';
import { BEAD_HIGHLIGHT_HEX, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { UI_FONT } from '../../ui-theme.js';
import { boardCenterX, boardCenterY, flightTrayLayoutFor } from '../shared.js';
import { drawAimSieveOverlay } from './aim-sieve-overlay.js';

/** 道具瞄准顶部取消横幅 + 棋盘预览框/筛圈/托盘高亮。 */
export function drawAimOverlay(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  inks?: BeadInks,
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
  const trayLv = snap.powerupLevels.trayRestore ?? 1;
  const trayCapVal = snap.aimingTrayCap > 0 ? snap.aimingTrayCap : 24;
  const tip = aim === 'trayRestore'
    ? (snap.aimingTrayHolding > trayCapVal
        ? `扫豆刷 Lv${trayLv}(最多清${trayCapVal}槽) · 点此取消`
        : `扫豆刷 Lv${trayLv}(最多清${trayCapVal}槽) · 点确认扫回 · 点此取消`)
    : aim === 'randomRestore'
      ? `点色块或棋盘切色 · 点确认归位 · 点此取消`
      : `拖框调位 · 点确认熨贴 · 点此取消`;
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
  const unlockedRows = Math.ceil(snap.traySlots.length / TRAY_COLS);
  const trayRows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
  const visYMin = trayTopY(trayRows);
  const drawConfirm = (box: { x0: number; x1: number; yBot: number; yTop: number }, label: string): void => {
    const cap = aimConfirmCapsuleRect(box, snap.hudDy, visYMin);
    builder.rect(cap.x, cap.bottom - 3, cap.w, cap.h, {
      fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.36),
      radius: cap.h * 0.5,
    });
    builder.rect(cap.x, cap.bottom, cap.w, cap.h, {
      fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.96),
      stroke: withAlpha(BEAD_HIGHLIGHT_HEX, 0.95),
      lineWidth: 2.5,
      radius: cap.h * 0.5,
    });
    builder.text(cap.x + cap.w * 0.5, cap.bottom + cap.h * 0.5, label, {
      fill: WOOD_CONTROL_INK.walnutInset,
      font: UI_FONT.cell,
      align: 'center',
      baseline: 'middle',
    });
  };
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
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
    const visYMax = liveDesignHeight() + snap.hudDy - 150;
    const dimFill = withAlpha(WOOD_CONTROL_INK.walnutInset, 0.30);
    if (yTop < visYMax) builder.rect(visXMin, yTop, visXMax - visXMin, visYMax - yTop, { fill: dimFill });
    if (yBot > visYMin) builder.rect(visXMin, visYMin, visXMax - visXMin, yBot - visYMin, { fill: dimFill });
    if (x0 > visXMin) builder.rect(visXMin, Math.max(visYMin, yBot), x0 - visXMin, Math.max(0, Math.min(visYMax, yTop) - Math.max(visYMin, yBot)), { fill: dimFill });
    if (x1 < visXMax) builder.rect(x1, Math.max(visYMin, yBot), visXMax - x1, Math.max(0, Math.min(visYMax, yTop) - Math.max(visYMin, yBot)), { fill: dimFill });
    const rad = Math.round(cell * 0.28);
    builder.rect(x0, yBot, x1 - x0, yTop - yBot, {
      stroke: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.62),
      lineWidth: 6.5,
      radius: rad,
    });
    builder.rect(x0, yBot, x1 - x0, yTop - yBot, {
      fill: withAlpha(BEAD_HIGHLIGHT_HEX, 0.10 * pulse),
      stroke: withAlpha(accent, 0.96 * pulse),
      lineWidth: 4,
      radius: rad,
    });
    const tick = Math.min(18, cell * 0.45);
    const cornerCol = withAlpha(BEAD_HIGHLIGHT_HEX, 0.96 * pulse);
    builder.line(x0, yTop - tick, x0, yTop, cornerCol, 3.5); builder.line(x0, yTop, x0 + tick, yTop, cornerCol, 3.5);
    builder.line(x1, yTop - tick, x1, yTop, cornerCol, 3.5); builder.line(x1, yTop, x1 - tick, yTop, cornerCol, 3.5);
    builder.line(x0, yBot + tick, x0, yBot, cornerCol, 3.5); builder.line(x0, yBot, x0 + tick, yBot, cornerCol, 3.5);
    builder.line(x1, yBot + tick, x1, yBot, cornerCol, 3.5); builder.line(x1, yBot, x1 - tick, yBot, cornerCol, 3.5);
    const mcx = (x0 + x1) * 0.5;
    const mcy = (yBot + yTop) * 0.5;
    const dotCol = withAlpha(BEAD_HIGHLIGHT_HEX, 0.72 * pulse);
    builder.circle(mcx, mcy + 8, 2.5, { fill: dotCol }); builder.circle(mcx, mcy - 8, 2.5, { fill: dotCol });
    builder.circle(mcx + 8, mcy, 2.5, { fill: dotCol }); builder.circle(mcx - 8, mcy, 2.5, { fill: dotCol });
    drawConfirm({ x0, x1, yBot, yTop }, `✓ 熨贴 ${snap.aimingCount} 颗`);
    return;
  }

  if (aim === 'randomRestore') {
    if (inks) drawAimSieveOverlay(builder, snap, palette, inks, trayRows);
    return;
  }

  // trayRestore：高亮托盘面板 + 逐槽预览（选中暖金亮框 / 超上限有珠轻暗罩）+ 托盘上方独立确认胶囊
  const lay = flightTrayLayoutFor(trayRows);
  const left = lay.slotCenterX(0) - 42;
  const right = lay.slotCenterX(TRAY_COLS - 1) + 42;
  const top = lay.slotCenterY(0) + 42;
  const bottom = lay.slotCenterY(Math.max(0, trayRows - 1)) - 42;
  builder.rect(left, bottom, right - left, top - bottom, {
    fill: withAlpha(accent, 0.08 * pulse),
    stroke: withAlpha(accent, 0.94 * pulse),
    lineWidth: 4,
    radius: 22,
  });
  const lo = snap.aimingTrayMaskLo;
  const hi = snap.aimingTrayMaskHi;
  for (let s = 0; s < snap.traySlots.length; s++) {
    const slot = snap.traySlots[s];
    if (!slot || slot.state === 'free') continue;
    const picked = s < 32 ? ((lo >>> s) & 1) !== 0 : (s < 48 ? ((hi >>> (s - 32)) & 1) !== 0 : false);
    const col = s % TRAY_COLS;
    const row = Math.floor(s / TRAY_COLS);
    const sx = lay.slotCenterX(col);
    const sy = lay.slotCenterY(row);
    if (picked) {
      builder.rect(sx - 23, sy - 23, 46, 46, {
        stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.95 * pulse),
        lineWidth: 2.6,
        radius: 10,
      });
    } else {
      builder.rect(sx - 23, sy - 23, 46, 46, {
        fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.45),
        radius: 10,
      });
    }
  }
  const tcap = trayConfirmCapsuleRect(trayRows, snap.hudDy);
  const tLabel = snap.aimingTrayHolding > snap.aimingCount
    ? `✓ 扫回 ${snap.aimingCount}/${snap.aimingTrayHolding} 槽`
    : `✓ 扫清 ${snap.aimingCount} 槽`;
  builder.rect(tcap.x, tcap.bottom - 3, tcap.w, tcap.h, {
    fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.36),
    radius: tcap.h * 0.5,
  });
  builder.rect(tcap.x, tcap.bottom, tcap.w, tcap.h, {
    fill: withAlpha(WOOD_CONTROL_INK.amberTabBorder, 0.96),
    stroke: withAlpha(BEAD_HIGHLIGHT_HEX, 0.95),
    lineWidth: 2.5,
    radius: tcap.h * 0.5,
  });
  builder.text(tcap.x + tcap.w * 0.5, tcap.bottom + tcap.h * 0.5, tLabel, {
    fill: WOOD_CONTROL_INK.walnutInset,
    font: UI_FONT.cell,
    align: 'center',
    baseline: 'middle',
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

const hgGlassTop: number[] = [0, 0, 0, 0, 0, 0];
const hgGlassBot: number[] = [0, 0, 0, 0, 0, 0];
const hgSandTop: number[] = [0, 0, 0, 0, 0, 0];
const hgSandBot: number[] = [0, 0, 0, 0, 0, 0];

/** 定格沙漏激活期间，在顶部倒计时胶囊下方绘制收缩式青瓷冻结条 + 左侧程序化青瓷玻璃微沙漏徽记（末 2s 琥珀解冻预警）。 */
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

  // v17 器物化青瓷玻璃微沙漏徽记（零分配 scratch 多边形，距冻结条 18px 留白防拥挤）
  const hx = capLeft - 18;
  const hy = barY + 3;
  const hw = 9.5;
  const hh = 12;
  hgGlassTop[0] = hx - hw; hgGlassTop[1] = hy + hh;
  hgGlassTop[2] = hx + hw; hgGlassTop[3] = hy + hh;
  hgGlassTop[4] = hx; hgGlassTop[5] = hy;
  hgGlassBot[0] = hx; hgGlassBot[1] = hy;
  hgGlassBot[2] = hx + hw; hgGlassBot[3] = hy - hh;
  hgGlassBot[4] = hx - hw; hgGlassBot[5] = hy - hh;
  builder.polygon(hgGlassTop, { fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.28 * pulse), stroke: withAlpha(barColor, 0.92 * pulse), lineWidth: 1.5 }, 6);
  builder.polygon(hgGlassBot, { fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.24 * pulse), stroke: withAlpha(barColor, 0.92 * pulse), lineWidth: 1.5 }, 6);
  const topH = Math.max(0.15, ratio) * (hh - 2);
  const topW = hw * 0.78 * Math.max(0.15, ratio);
  hgSandTop[0] = hx - topW; hgSandTop[1] = hy + topH;
  hgSandTop[2] = hx + topW; hgSandTop[3] = hy + topH;
  hgSandTop[4] = hx; hgSandTop[5] = hy + 1;
  builder.polygon(hgSandTop, { fill: withAlpha(barColor, 0.88 * pulse) }, 6);
  const botRatio = 1 - ratio;
  if (botRatio > 0.04) {
    const botH = (0.18 + 0.72 * botRatio) * (hh - 2);
    const botW = hw * 0.82 * (0.28 + 0.72 * botRatio);
    hgSandBot[0] = hx; hgSandBot[1] = hy - hh + 2 + botH;
    hgSandBot[2] = hx + botW; hgSandBot[3] = hy - hh + 2;
    hgSandBot[4] = hx - botW; hgSandBot[5] = hy - hh + 2;
    builder.polygon(hgSandBot, { fill: withAlpha(barColor, 0.86 * pulse) }, 6);
  }
  builder.line(hx, hy, hx, hy - hh + 2, withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.58 * pulse), 1.0);
  builder.rect(hx - hw - 2, hy + hh - 1, (hw + 2) * 2, 3.2, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.96), radius: 1.5 });
  builder.rect(hx - hw - 2, hy - hh - 2.2, (hw + 2) * 2, 3.2, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.96), radius: 1.5 });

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

/** 最大内容区四边三阶青瓷冰霜晕（普通态/放大态/宽屏通用，严守 1050 实景内容区边界，不溢进两侧高斯模糊区）。 */
export function drawCeladonScreenRim(builder: RenderModelBuilder, alpha: number): void {
  if (!(alpha > 0)) return;
  const visXMin = contentRimXMinVal();
  const visXMax = contentRimXMaxVal();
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
