/**
 * 《千面拼豆》四道具 GPU 特效设计像素锚定纯函数（引擎无关，零分配原地覆写）。
 * - 直连 `config/tuning/*.js` 子模块，严禁导入 `config/tuning.js` barrel；
 * - 所有输出坐标均为 Y-down 设计像素（`yDown = designH - yUp`），对接 `mapDesignToVfxLocal`。
 */

import { TRAY_COLS, trayPreviewFits } from '../config/tuning/board-tray.js';
import { DESIGN_W } from '../config/tuning/layout.js';
import { powerupCardRects } from '../config/tuning/powerup-layout.js';
import type { VfxEmitEvent } from '../config/vfx-events.js';
import type { BeadsSnapshot } from '../game/state.js';
import { boardCenterX, boardCenterY, flightTrayLayoutFor, hudTimerCy } from './play-page/shared.js';

/**
 * 原地覆写 `ev` 的坐标与像素尺寸字段（格坐标 → Y-down 设计像素），热路径零分配。
 * 若非 `powerup-sweep` 事件则原样返回。
 */
export function resolvePowerupVfxDesignCoords(
  ev: VfxEmitEvent,
  snap: Readonly<BeadsSnapshot>,
  designH: number,
): VfxEmitEvent {
  if (ev.kind !== 'powerup-sweep') return ev;
  const cell = snap.gridCell;
  switch (ev.powerupKind) {
    case 'windowRestore': {
      if (ev.rectW > 0 && ev.rectH > 0) {
        const x0 = boardCenterX(snap, ev.rectX) - cell * 0.5;
        const x1 = boardCenterX(snap, ev.rectX + ev.rectW - 1) + cell * 0.5;
        const yTop = boardCenterY(snap, ev.rectY) + cell * 0.5;
        const yBot = boardCenterY(snap, ev.rectY + ev.rectH - 1) - cell * 0.5;
        ev.x = (x0 + x1) * 0.5;
        ev.y = designH - (yBot + yTop) * 0.5;
        ev.rectW = x1 - x0;
        ev.rectH = yTop - yBot;
      } else {
        ev.x = boardCenterX(snap, ev.anchorCol);
        ev.y = designH - boardCenterY(snap, ev.anchorRow);
      }
      return ev;
    }
    case 'randomRestore': {
      ev.x = boardCenterX(snap, ev.anchorCol);
      ev.y = designH - boardCenterY(snap, ev.anchorRow);
      if (ev.radiusPx > 0 && ev.radiusPx <= 20) {
        ev.radiusPx = ev.radiusPx * cell;
      }
      return ev;
    }
    case 'trayRestore': {
      const unlockedRows = Math.max(1, Math.ceil(snap.traySlots.length / TRAY_COLS));
      const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
      const lay = flightTrayLayoutFor(rows);
      if (ev.rectW > 0) {
        const minSlot = Math.max(0, Math.floor(ev.rectX));
        const maxSlot = Math.max(minSlot, Math.floor(ev.rectX + ev.rectW - 1));
        const r0 = Math.floor(minSlot / TRAY_COLS);
        const r1 = Math.floor(maxSlot / TRAY_COLS);
        const c0 = r1 > r0 ? 0 : (minSlot % TRAY_COLS);
        const c1 = r1 > r0 ? TRAY_COLS - 1 : (maxSlot % TRAY_COLS);
        const leftX = lay.slotCenterX(c0);
        const rightX = lay.slotCenterX(c1);
        const spanYUp = (lay.slotCenterY(r0) + lay.slotCenterY(r1)) * 0.5;
        ev.x = (leftX + rightX) * 0.5;
        ev.y = designH - spanYUp;
        ev.rectX = leftX;
        ev.rectW = Math.max(80, rightX - leftX + lay.pitch * 0.9);
      } else {
        const trayCenterYUp = (lay.slotCenterY(0) + lay.slotCenterY(Math.max(0, rows - 1))) * 0.5;
        ev.x = DESIGN_W * 0.5;
        ev.y = designH - trayCenterYUp;
      }
      if (ev.rectH > 0) {
        const minTargetCol = Math.max(0, Math.floor(ev.rectY));
        const maxTargetCol = Math.min(snap.gridCols - 1, Math.max(minTargetCol, Math.floor(ev.rectY + ev.rectH - 1)));
        ev.rectY = boardCenterX(snap, minTargetCol);
        ev.rectH = Math.max(0, boardCenterX(snap, maxTargetCol) - ev.rectY);
      }
      ev.toX = boardCenterX(snap, ev.anchorCol);
      ev.toY = designH - boardCenterY(snap, ev.anchorRow);
      return ev;
    }
    case 'hourglass': {
      const rects = powerupCardRects(snap.hourglassSlotEnabled);
      const hgIdx = snap.hourglassSlotEnabled ? snap.activePowerupSlots.indexOf('hourglass') : -1;
      const card = (hgIdx >= 0 ? rects[hgIdx] : undefined) ?? rects[rects.length - 1]!;
      ev.x = card.x + card.w * 0.5;
      ev.y = designH - (card.bottom + card.h * 0.5);
      ev.toX = DESIGN_W * 0.5;
      ev.toY = designH - hudTimerCy(snap);
      return ev;
    }
    default:
      return ev;
  }
}
