/**
 * 非道具类 7 种玩法 GPU 光效事件坐标换算（`WXG-T-1459` M3 · 纯函数、零分配、零 cc 依赖）。
 *
 * 将逻辑层传入的棋盘格坐标 `(anchorRow, anchorCol)` 与盘面包围盒原地换算为
 * Cocos `BeadsVfxDirector` 消费的 **Y-down** 设计像素（`yDown = designH - yUp`）。
 * `powerup-sweep` 留空透传（由道具坐标锚定链独立处理，零冲突）。
 */
import type { VfxEmitEvent } from '../config/vfx-events.js';
import { TRAY_COLS, trayPreviewFits } from '../config/tuning/board-tray.js';
import { DESIGN_W } from '../config/tuning/layout.js';
import { LEVELS_DATA } from '../config/data-facade.js';
import type { BeadsSnapshot } from '../game/state.js';
import { BEAD_HIGHLIGHT_HEX, beadColorOf, beadInksFor, DEMO_BEAD_INKS } from './palette.js';
import { flightTrayLayoutFor } from './play-page/shared.js';

function cellCenterX(snap: Readonly<BeadsSnapshot>, col: number): number {
  return snap.gridLeft + snap.gridCell * 0.5 + snap.gridPitch * col;
}

function cellCenterYDown(snap: Readonly<BeadsSnapshot>, row: number, designH: number): number {
  const yUp = snap.gridTop - snap.gridCell * 0.5 - snap.gridPitch * row;
  return designH - yUp;
}

/**
 * 原地覆写 `ev` 的设计像素坐标并返回同一引用（热路径零分配）。
 */
export function resolveGameplayVfxDesignCoords(
  ev: VfxEmitEvent,
  snap: Readonly<BeadsSnapshot>,
  designH: number,
): VfxEmitEvent {
  if (ev.kind === 'powerup-sweep') return ev;

  const cols = Math.max(1, snap.gridCols);
  const rows = Math.max(1, snap.gridRows);
  const boardW = snap.gridPitch * (cols - 1) + snap.gridCell;
  const boardH = snap.gridPitch * (rows - 1) + snap.gridCell;
  const boardX0 = snap.gridLeft;
  const boardYDownTop = designH - snap.gridTop;
  const boardCx = boardX0 + boardW * 0.5;
  const boardCyDown = boardYDownTop + boardH * 0.5;

  ev.cellSize = snap.gridCell > 0 ? snap.gridCell : 44;

  if (ev.kind === 'flight-start') {
    const dstX = ev.anchorCol >= 0 ? cellCenterX(snap, ev.anchorCol) : boardCx;
    const dstY = ev.anchorRow >= 0 ? cellCenterYDown(snap, ev.anchorRow, designH) : boardCyDown;
    let srcX = DESIGN_W * 0.5;
    let srcY = designH * 0.78;
    if (ev.stage === 2 && ev.rectX >= 0 && ev.rectY >= 0) {
      srcX = cellCenterX(snap, ev.rectX);
      srcY = cellCenterYDown(snap, ev.rectY, designH);
    } else if (ev.stage === 1 && ev.rectX >= 0) {
      const unlockedRows = Math.max(1, Math.ceil((snap.traySlots?.length || TRAY_COLS) / TRAY_COLS));
      const rows = unlockedRows + (snap.trayCanExpand && trayPreviewFits(unlockedRows) ? 1 : 0);
      const lay = flightTrayLayoutFor(rows);
      const safeSlot = Math.max(0, Math.floor(ev.rectX));
      const slotRow = Math.min(Math.max(0, rows - 1), Math.floor(safeSlot / TRAY_COLS));
      srcX = lay.slotCenterX(safeSlot % TRAY_COLS);
      srcY = designH - lay.slotCenterY(slotRow);
    }
    if (ev.colorIdx > 0 && (!ev.colorHex || ev.colorHex.toUpperCase() === BEAD_HIGHLIGHT_HEX)) {
      const level = LEVELS_DATA.levels[snap.levelIndex];
      const inks = level ? beadInksFor(level) : DEMO_BEAD_INKS;
      ev.colorHex = beadColorOf(inks, ev.colorIdx);
    }
    ev.x = srcX;
    ev.y = srcY;
    ev.toX = dstX;
    ev.toY = dstY;
    ev.rectX = boardX0;
    ev.rectY = boardYDownTop;
    ev.rectW = boardW;
    ev.rectH = boardH;
    return ev;
  }

  ev.rectX = boardX0;
  ev.rectY = boardYDownTop;
  ev.rectW = boardW;
  ev.rectH = boardH;

  if (ev.kind === 'impact' || ev.kind === 'flight-end' || ev.kind === 'combo') {
    ev.x = ev.anchorCol >= 0 ? cellCenterX(snap, ev.anchorCol) : boardCx;
    ev.y = ev.anchorRow >= 0 ? cellCenterYDown(snap, ev.anchorRow, designH) : boardCyDown;
    return ev;
  }

  // color-wave / iron-finale / victory-finale：盘面中心与包围盒
  ev.x = boardCx;
  ev.y = boardCyDown;
  return ev;
}
