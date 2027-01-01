/**
 * 非道具类 7 种玩法 GPU 光效事件坐标换算（`WXG-T-1459` M3 · 纯函数、零分配、零 cc 依赖）。
 *
 * 将逻辑层传入的棋盘格坐标 `(anchorRow, anchorCol)` 与盘面包围盒原地换算为
 * Cocos `BeadsVfxDirector` 消费的 **Y-down** 设计像素（`yDown = designH - yUp`）。
 * `powerup-sweep` 留空透传（由道具坐标锚定链独立处理，零冲突）。
 */
import type { VfxEmitEvent } from '../config/vfx-events.js';
import { TRAY_COLS, trayPreviewFits } from '../config/tuning/board-tray.js';
import { DESIGN_W, liveVisibleXMaxVal, liveVisibleXMinVal } from '../config/tuning/layout.js';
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
    if (ev.kind === 'impact') {
      const cells = snap.cells;
      const ar = ev.anchorRow;
      const ac = ev.anchorCol;
      let ci = ev.colorIdx;
      if (ci <= 0 && ar >= 0 && ar < rows && ac >= 0 && ac < cols) {
        const selfCell = cells[ar * cols + ac];
        if (selfCell && !selfCell.void) ci = selfCell.beadColorIdx || selfCell.colorIdx;
      }
      if (ci > 0 && (!ev.colorHex || ev.colorHex.toUpperCase() === BEAD_HIGHLIGHT_HEX)) {
        const level = LEVELS_DATA.levels[snap.levelIndex];
        const inks = level ? beadInksFor(level) : DEMO_BEAD_INKS;
        if (ci <= inks.hexes.length) ev.colorHex = beadColorOf(inks, ci);
      }
      if (ev.neighborMask === 0 && ar >= 0 && ar < rows && ac >= 0 && ac < cols && ci > 0) {
        let mask = 0;
        const u = ar > 0 ? cells[(ar - 1) * cols + ac] : undefined;
        if (u && !u.void && u.state !== 'empty' && (u.beadColorIdx || u.colorIdx) === ci) mask |= 1;
        const ri = ac + 1 < cols ? cells[ar * cols + (ac + 1)] : undefined;
        if (ri && !ri.void && ri.state !== 'empty' && (ri.beadColorIdx || ri.colorIdx) === ci) mask |= 2;
        const d = ar + 1 < rows ? cells[(ar + 1) * cols + ac] : undefined;
        if (d && !d.void && d.state !== 'empty' && (d.beadColorIdx || d.colorIdx) === ci) mask |= 4;
        const l = ac > 0 ? cells[ar * cols + (ac - 1)] : undefined;
        if (l && !l.void && l.state !== 'empty' && (l.beadColorIdx || l.colorIdx) === ci) mask |= 8;
        ev.neighborMask = mask;
      }
    }
    return ev;
  }

  if (ev.kind === 'color-wave') {
    const waveColorIdx = ev.colorIdx > 0 ? ev.colorIdx : ev.tier;
    if (waveColorIdx > 0 && (!ev.colorHex || ev.colorHex.toUpperCase() === BEAD_HIGHLIGHT_HEX)) {
      const level = LEVELS_DATA.levels[snap.levelIndex];
      const inks = level ? beadInksFor(level) : DEMO_BEAD_INKS;
      if (waveColorIdx <= inks.hexes.length) {
        ev.colorHex = beadColorOf(inks, waveColorIdx);
      }
    }
    if (ev.anchorCol >= 0 && ev.anchorRow >= 0) {
      ev.x = cellCenterX(snap, ev.anchorCol);
      ev.y = cellCenterYDown(snap, ev.anchorRow, designH);
      return ev;
    }
    let sumX = 0;
    let sumY = 0;
    let cnt = 0;
    const cells = snap.cells;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = cells[r * cols + c];
        if (cell && !cell.void && cell.colorIdx === ev.tier) {
          sumX += cellCenterX(snap, c);
          sumY += cellCenterYDown(snap, r, designH);
          cnt++;
        }
      }
    }
    ev.x = cnt > 0 ? sumX / cnt : boardCx;
    ev.y = cnt > 0 ? sumY / cnt : boardCyDown;
    return ev;
  }

  // iron-finale / victory-finale：盘面中心与包围盒
  ev.x = boardCx;
  ev.y = boardCyDown;
  return ev;
}

function isInVfxViewport(
  x: number,
  y: number,
  visMin: number,
  visMax: number,
  designH: number,
  half: number,
): boolean {
  return x >= visMin - half && x <= visMax + half && y >= -half && y <= designH + half;
}

/**
 * 屏外裁剪/退化（与 `drawFlights` `onScreen` 同源；原地钳位、零分配）。
 * 返回 `false` 表示调用方应跳过该事件的 GPU 发射。
 */
export function clipGameplayVfxToViewport(
  ev: VfxEmitEvent,
  snap: Readonly<BeadsSnapshot>,
  designH: number,
): boolean {
  const visMin = liveVisibleXMinVal();
  const visMax = liveVisibleXMaxVal();
  const cell = ev.cellSize > 0 ? ev.cellSize : snap.gridCell;
  const half = Math.max(16, cell) * 0.5;

  if (ev.kind === 'flight-start') {
    if (ev.stage === 1) {
      return isInVfxViewport(ev.toX, ev.toY, visMin, visMax, designH, half);
    }
    if (ev.stage === 2) {
      const srcOk = isInVfxViewport(ev.x, ev.y, visMin, visMax, designH, half);
      const dstOk = isInVfxViewport(ev.toX, ev.toY, visMin, visMax, designH, half);
      if (!srcOk && !dstOk) return false;
      if (!srcOk) {
        const minX = visMin + half;
        const maxX = Math.max(minX, visMax - half);
        const minY = half;
        const maxY = Math.max(minY, designH - half);
        ev.x = Math.min(maxX, Math.max(minX, ev.x));
        ev.y = Math.min(maxY, Math.max(minY, ev.y));
      }
      return true;
    }
    return true;
  }

  if (ev.kind === 'impact' || ev.kind === 'flight-end') {
    return isInVfxViewport(ev.x, ev.y, visMin, visMax, designH, half);
  }
  return true;
}

export const VFX_LC_NONE = 0;
export const VFX_LC_RESET_LEVEL = 1;
export const VFX_LC_CAMERA_FADE = 2;
export const VFX_LC_MODAL_FADE = 4;
export const VFX_LC_MODAL_BLOCKED = 8;

export interface VfxLifecycleState {
  wasInPlay: boolean;
  hasLevel: boolean;
  mode: string;
  levelIndex: number;
  levelId: string;
  wasTerminal: boolean;
  modalOpen: boolean;
  hasCamera: boolean;
  camZoom: number;
  gridLeft: number;
  gridTop: number;
}

export function createVfxLifecycleState(): VfxLifecycleState {
  return {
    wasInPlay: false,
    hasLevel: false,
    mode: '',
    levelIndex: -1,
    levelId: '',
    wasTerminal: false,
    modalOpen: false,
    hasCamera: false,
    camZoom: 1,
    gridLeft: 0,
    gridTop: 0,
  };
}

export function isPlayModalOpen(
  snap: Readonly<BeadsSnapshot>,
  metaOverlayOpen: boolean,
): boolean {
  return (
    metaOverlayOpen
    || snap.panelVisible
    || snap.finishPanelVisible
    || snap.sprintSettleVisible
    || snap.failOverlayActive
    || snap.buyConfirmModalState !== 'closed'
    || snap.rankPanel?.visible === true
  );
}

/**
 * 逐帧生命周期评估（零分配、纯布尔入参，严守架构 §20-3）。
 */
export function evaluateVfxLifecycle(
  state: VfxLifecycleState,
  snap: Readonly<BeadsSnapshot> | null,
  inPlay: boolean,
  metaOverlayOpen: boolean,
  isTerminal: boolean,
  isPlaying: boolean,
): number {
  let flags = VFX_LC_NONE;
  if (!inPlay || !snap) {
    if (state.wasInPlay) flags |= VFX_LC_RESET_LEVEL;
    state.wasInPlay = false;
    state.hasLevel = false;
    state.hasCamera = false;
    state.wasTerminal = false;
    state.modalOpen = false;
    return flags;
  }

  const levelChanged = state.hasLevel && (
    snap.mode !== state.mode
    || snap.levelIndex !== state.levelIndex
    || snap.levelId !== state.levelId
  );
  const restarted = state.wasTerminal && isPlaying;
  if (levelChanged || restarted) {
    flags |= VFX_LC_RESET_LEVEL;
    state.hasCamera = false;
  }

  const modal = isPlayModalOpen(snap, metaOverlayOpen);
  if (modal) {
    flags |= VFX_LC_MODAL_BLOCKED;
    if (!state.modalOpen && (flags & VFX_LC_RESET_LEVEL) === 0) {
      flags |= VFX_LC_MODAL_FADE;
    }
  }

  if (
    (flags & VFX_LC_RESET_LEVEL) === 0
    && !modal
    && state.hasCamera
    && !(snap.waveProgress > 0)
    && snap.powerupFxKind === ''
    && !(snap.hourglassFxProgress > 0 && snap.hourglassFxProgress < 1)
  ) {
    if (
      Math.abs(snap.camZoom - state.camZoom) > 0.002
      || Math.abs(snap.gridLeft - state.gridLeft) > 1.5
      || Math.abs(snap.gridTop - state.gridTop) > 1.5
    ) {
      flags |= VFX_LC_CAMERA_FADE;
    }
  }

  state.wasInPlay = true;
  state.hasLevel = true;
  state.mode = snap.mode;
  state.levelIndex = snap.levelIndex;
  state.levelId = snap.levelId;
  state.wasTerminal = isTerminal;
  state.modalOpen = modal;
  state.hasCamera = true;
  state.camZoom = snap.camZoom;
  state.gridLeft = snap.gridLeft;
  state.gridTop = snap.gridTop;
  return flags;
}
