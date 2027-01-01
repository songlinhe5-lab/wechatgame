/**
 * aiming-controller.ts — 道具两步瞄准引导控制器（A1 选定落点 + 实时预览）。
 *
 * - `windowRestore`：进入瞄准后默认锚在棋盘中心（显示窗口框 + 预计归位颗数），点棋盘格确认。
 * - `randomRestore`：默认锚在棋盘中心（显示 A2 ① 局部筛圈 + 圈内孤豆数），点棋盘格确认。
 * - `trayRestore`：高亮托盘，点托盘任意位置扫回。
 * - `hourglass`：恒 1 键瞬发，不进瞄准态。
 *
 * 顶部取消横幅几何与 view 侧共用 `aimCancelBannerRect(hudDy)`（单源防偏移）。
 */
import { aimCancelBannerRect, aimConfirmCapsuleRect } from '../../../config/tuning/powerup-layout.js';
import { BOARD_TAP_MOVE_THRESHOLD, type GridLayout } from '../../../config/tuning/board-camera.js';
import { trayTopY } from '../../../config/tuning/board-tray.js';
import { PUZZLE_BAND, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal } from '../../../config/tuning/layout.js';
import {
  POWERUP_TRAY_EMPTY_HINT,
  RANDOM_RESTORE_COUNTS,
  WINDOW_RESTORE_DIMS,
  type PowerupType,
} from '../../../config/tuning/gameplay-powerups.js';
import {
  SIEVE_LOCAL_RADIUS_BY_LEVEL,
  computeAnchoredWindowRect,
  findBestSieveAnchor,
  findBestWindowAnchor,
  selectAnchoredWindow,
  selectLocalIsolatedSieve,
  type PreferredAnchorRegion,
} from '../../../systems/powerup-smart-solver.js';
import { hitTrayPanel, hitTraySlot } from '../hit-test.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';

export class PowerupAimingController {
  private _dragging = false;
  private _dragMoved = false;
  private _dragStartX = 0;
  private _dragStartY = 0;
  private _grabRowOff = 0;
  private _grabColOff = 0;
  private _preauth: Partial<Record<PowerupType, 'purchase' | 'ad'>> = {};

  constructor(private readonly _host: PowerupCoordinatorHost) {}

  get active(): '' | PowerupType {
    return this._host.fx.powerupVfx.aimingPowerup;
  }

  armPreauthorized(type: PowerupType, source: 'purchase' | 'ad'): void {
    this._preauth[type] = source;
  }

  hasPreauthorized(type: PowerupType): boolean {
    return this._preauth[type] !== undefined;
  }

  takePreauthorized(type: PowerupType): 'purchase' | 'ad' | null {
    const src = this._preauth[type];
    if (!src) return null;
    delete this._preauth[type];
    return src;
  }

  clearAllPreauthorized(): void {
    this._preauth = {};
  }

  private _visibleRegion(lay: GridLayout, trayRows: number): PreferredAnchorRegion {
    const h = this._host;
    const rows = h.grid.rows;
    const cols = h.grid.cols;
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
    const visYMin = trayTopY(trayRows);
    const visYMax = Math.max(PUZZLE_BAND.yMax, liveDesignHeight() - 160);
    const half = lay.cell * 0.5;
    const colMin = Math.max(0, Math.min(cols - 1, Math.ceil((visXMin - lay.left - half) / lay.pitch)));
    const colMax = Math.max(colMin, Math.min(cols - 1, Math.floor((visXMax - lay.left - half) / lay.pitch)));
    const rowMin = Math.max(0, Math.min(rows - 1, Math.ceil((lay.top - half - visYMax) / lay.pitch)));
    const rowMax = Math.max(rowMin, Math.min(rows - 1, Math.floor((lay.top - half - visYMin) / lay.pitch)));
    const cx = (visXMin + visXMax) * 0.5;
    const cy = (visYMin + visYMax) * 0.5;
    const centerCol = Math.max(0, Math.min(cols - 1, (cx - lay.left - half) / lay.pitch));
    const centerRow = Math.max(0, Math.min(rows - 1, (lay.top - half - cy) / lay.pitch));
    return { rowMin, rowMax, colMin, colMax, centerRow, centerCol };
  }

  private _isAnchorVisible(lay: GridLayout, trayRows: number, row: number, col: number): boolean {
    const half = lay.cell * 0.5;
    const cx = lay.left + half + lay.pitch * col;
    const cy = lay.top - half - lay.pitch * row;
    const visYMin = trayTopY(trayRows);
    const visYMax = Math.max(PUZZLE_BAND.yMax, liveDesignHeight() - 160);
    return (
      cx >= liveVisibleXMinVal() + half
      && cx <= liveVisibleXMaxVal() - half
      && cy >= visYMin + half
      && cy <= visYMax - half
    );
  }

  enter(type: PowerupType): void {
    const h = this._host;
    const lv = h.powerupLevels[type];
    const focusColor = lv >= 2
      ? (h.tray.selectedSlot >= 0
          ? h.tray.selectedColor
          : (h.boardSelected ? (h.grid.cell(h.boardSelected.row, h.boardSelected.col)?.beadColorIdx ?? -1) : -1))
      : -1;
    h.cancelSmartSelect();
    h.onClearAllHints?.();
    const lay = h.boardLayout;
    const trayRows = h.trayDrawRows ? h.trayDrawRows() : 2;
    const region = lay ? this._visibleRegion(lay, trayRows) : undefined;
    if (type === 'windowRestore') {
      const best = findBestWindowAnchor(h.grid, WINDOW_RESTORE_DIMS[lv], focusColor >= 0 ? focusColor : undefined, region);
      h.fx.powerupVfx.setAiming('windowRestore', best.anchorRow, best.anchorCol, best.cells.length, 0);
      if (!lay || !this._isAnchorVisible(lay, trayRows, best.anchorRow, best.anchorCol)) {
        h.focusBoardCellIfOffscreen?.(best.anchorRow, best.anchorCol);
      }
      h.onClearAllHints?.();
      return;
    }
    if (type === 'randomRestore') {
      const best = findBestSieveAnchor(h.grid, RANDOM_RESTORE_COUNTS[lv], SIEVE_LOCAL_RADIUS_BY_LEVEL[lv], region);
      h.fx.powerupVfx.setAiming('randomRestore', best.anchorRow, best.anchorCol, best.cells.length, best.fragCount);
      if (!lay || !this._isAnchorVisible(lay, trayRows, best.anchorRow, best.anchorCol)) {
        h.focusBoardCellIfOffscreen?.(best.anchorRow, best.anchorCol);
      }
      h.onClearAllHints?.();
      return;
    }
    const row = Math.floor(h.grid.rows * 0.5);
    const col = Math.floor(h.grid.cols * 0.5);
    this.updatePreview(type, row, col);
    h.onClearAllHints?.();
  }

  request(
    type: PowerupType,
    canAffordDirect: boolean,
    fallbackUse: () => boolean,
    execDirect?: (t: PowerupType, r: number, c: number, slot: number) => boolean,
  ): boolean {
    const h = this._host;
    if (h.mode === 'zen' || h.phase !== 'playing') return false;
    // Scene 4 强引导期：直走 `usePowerup` 的落地后扣次通道，避免进入瞄准态被引导挖洞锁死。
    if (!h.replaySandbox && h.fx.tutorial.scene === 'scene4_stuck_powerup') {
      return fallbackUse();
    }
    if (type === 'trayRestore') {
      if (h.tray.holdingCount === 0) {
        h.showHint(POWERUP_TRAY_EMPTY_HINT, 1600, 'warning');
        return false;
      }
      if (this.active !== '') this.cancel();
      // 决策 2A：扫豆刷属全局托盘救援道具，有库存/免费额时 1 键直发（取消多余二次点托盘）。
      if (canAffordDirect && execDirect) return execDirect('trayRestore', 0, 0, -1);
      return fallbackUse();
    }
    if (this.active === type) {
      this.cancel();
      return true;
    }
    if (canAffordDirect) {
      this.enter(type);
      return true;
    }
    return fallbackUse();
  }

  private _previewBoxDesign(type: 'windowRestore' | 'randomRestore', lay: GridLayout): { x0: number; x1: number; yBot: number; yTop: number } {
    const h = this._host;
    const lv = h.powerupLevels[type];
    const half = lay.cell * 0.5;
    if (type === 'windowRestore') {
      const rect = computeAnchoredWindowRect(h.grid, h.fx.powerupVfx.aimingRow, h.fx.powerupVfx.aimingCol, WINDOW_RESTORE_DIMS[lv]);
      return {
        x0: lay.left + lay.pitch * rect.col,
        x1: lay.left + lay.pitch * (rect.col + rect.cols - 1) + lay.cell,
        yTop: lay.top - lay.pitch * rect.row,
        yBot: lay.top - lay.pitch * (rect.row + rect.rows - 1) - lay.cell,
      };
    }
    const cx = lay.left + half + lay.pitch * h.fx.powerupVfx.aimingCol;
    const cy = lay.top - half - lay.pitch * h.fx.powerupVfx.aimingRow;
    const radius = SIEVE_LOCAL_RADIUS_BY_LEVEL[lv] * lay.cell;
    return { x0: cx - radius, x1: cx + radius, yBot: cy - radius, yTop: cy + radius };
  }

  hitConfirmCapsule(x: number, y: number, lay: GridLayout | undefined, trayRows: number, hudDy: number): boolean {
    const act = this.active;
    if (!lay || (act !== 'windowRestore' && act !== 'randomRestore')) return false;
    const box = this._previewBoxDesign(act, lay);
    const rect = aimConfirmCapsuleRect(box, hudDy, trayTopY(trayRows));
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.bottom && y <= rect.bottom + rect.h;
  }

  beginDrag(
    x: number,
    y: number,
    justUp: boolean,
    lay: GridLayout,
    trayRows: number,
    hudDy: number,
    hitGridCell: (px: number, py: number) => { row: number; col: number } | null,
    execAnchored: (type: PowerupType, r: number, c: number, slot: number) => boolean,
  ): boolean {
    const act = this.active;
    if (act !== 'windowRestore' && act !== 'randomRestore') return false;
    if (this.hitCancelBanner(x, y, hudDy) || this.hitConfirmCapsule(x, y, lay, trayRows, hudDy)) return false;
    const cell = hitGridCell(x, y);
    if (!cell || !this._isCellInCurrentPreview(act, cell.row, cell.col)) return false;
    this._dragging = true;
    this._dragMoved = false;
    this._dragStartX = x;
    this._dragStartY = y;
    this._grabRowOff = this._host.fx.powerupVfx.aimingRow - cell.row;
    this._grabColOff = this._host.fx.powerupVfx.aimingCol - cell.col;
    if (justUp) this.endDrag(execAnchored);
    return true;
  }

  moveDrag(x: number, y: number, lay: GridLayout): boolean {
    if (!this._dragging) return false;
    const act = this.active;
    if (act !== 'windowRestore' && act !== 'randomRestore') {
      this.cancelDrag();
      return false;
    }
    if (!this._dragMoved && Math.max(Math.abs(x - this._dragStartX), Math.abs(y - this._dragStartY)) >= BOARD_TAP_MOVE_THRESHOLD) {
      this._dragMoved = true;
    }
    if (!this._dragMoved) return true;
    const half = lay.cell * 0.5;
    const h = this._host;
    const rawR = Math.round((lay.top - half - y) / lay.pitch) + this._grabRowOff;
    const rawC = Math.round((x - lay.left - half) / lay.pitch) + this._grabColOff;
    const r = Math.max(0, Math.min(h.grid.rows - 1, rawR));
    const c = Math.max(0, Math.min(h.grid.cols - 1, rawC));
    if (r !== h.fx.powerupVfx.aimingRow || c !== h.fx.powerupVfx.aimingCol) {
      this.updatePreview(act, r, c);
    }
    return true;
  }

  endDrag(execAnchored: (type: PowerupType, r: number, c: number, slot: number) => boolean): boolean {
    if (!this._dragging) return false;
    const moved = this._dragMoved;
    this._dragging = false;
    this._dragMoved = false;
    const act = this.active;
    if (!moved && (act === 'windowRestore' || act === 'randomRestore')) {
      execAnchored(act, this._host.fx.powerupVfx.aimingRow, this._host.fx.powerupVfx.aimingCol, -1);
    }
    return true;
  }

  cancelDrag(): void {
    this._dragging = false;
    this._dragMoved = false;
  }

  routeTap(
    x: number,
    y: number,
    hudDy: number,
    trayCap: number,
    trayRows: number,
    width: number,
    hitGridCell: (px: number, py: number) => { row: number; col: number } | null,
    execAnchored: (type: PowerupType, r: number, c: number, slot: number) => boolean,
  ): boolean {
    const act = this.active;
    if (act === '') return false;
    if (this.hitCancelBanner(x, y, hudDy)) {
      this.cancel();
      return true;
    }
    if ((act === 'windowRestore' || act === 'randomRestore') && this.hitConfirmCapsule(x, y, this._host.boardLayout, trayRows, hudDy)) {
      execAnchored(act, this._host.fx.powerupVfx.aimingRow, this._host.fx.powerupVfx.aimingCol, -1);
      return true;
    }
    if (act === 'trayRestore') {
      const ts = hitTraySlot(x, y, trayCap, width, trayRows);
      if (ts >= 0 || hitTrayPanel(x, y, trayRows, width)) {
        execAnchored('trayRestore', 0, 0, ts);
      } else {
        this.cancel();
      }
      return true;
    }
    const cell = hitGridCell(x, y);
    if (!cell) {
      this.cancel();
      return true;
    }
    if (this._isCellInCurrentPreview(act, cell.row, cell.col)) {
      execAnchored(act, this._host.fx.powerupVfx.aimingRow, this._host.fx.powerupVfx.aimingCol, -1);
    } else {
      this.updatePreview(act, cell.row, cell.col);
    }
    return true;
  }

  private _isCellInCurrentPreview(type: 'windowRestore' | 'randomRestore', row: number, col: number): boolean {
    const h = this._host;
    const aimR = h.fx.powerupVfx.aimingRow;
    const aimC = h.fx.powerupVfx.aimingCol;
    const lv = h.powerupLevels[type];
    if (type === 'windowRestore') {
      const rect = computeAnchoredWindowRect(h.grid, aimR, aimC, WINDOW_RESTORE_DIMS[lv]);
      return row >= rect.row && row < rect.row + rect.rows && col >= rect.col && col < rect.col + rect.cols;
    }
    const r = SIEVE_LOCAL_RADIUS_BY_LEVEL[lv];
    const dr = row - aimR;
    const dc = col - aimC;
    return dr * dr + dc * dc <= r * r;
  }

  updatePreview(type: PowerupType, row: number, col: number): void {
    const h = this._host;
    const lv = h.powerupLevels[type];
    const r = Math.max(0, Math.min(h.grid.rows - 1, row));
    const c = Math.max(0, Math.min(h.grid.cols - 1, col));
    if (type === 'windowRestore') {
      const res = selectAnchoredWindow(h.grid, r, c, WINDOW_RESTORE_DIMS[lv]);
      h.fx.powerupVfx.setAiming(type, r, c, res.cells.length, 0);
      return;
    }
    if (type === 'randomRestore') {
      const radius = SIEVE_LOCAL_RADIUS_BY_LEVEL[lv];
      const count = RANDOM_RESTORE_COUNTS[lv];
      const res = selectLocalIsolatedSieve(h.grid, r, c, count, radius);
      h.fx.powerupVfx.setAiming(type, r, c, res.cells.length, res.fragCount);
      return;
    }
    const trayCount = h.tray.holdingCount;
    h.fx.powerupVfx.setAiming('trayRestore', 0, 0, trayCount, 0);
  }

  cancel(): void {
    const act = this.active;
    this.cancelDrag();
    this._host.fx.powerupVfx.clearAiming();
    if (act !== '' && this.hasPreauthorized(act)) {
      this._host.showHint('道具已就绪，点击可重新框选', 1800, 'info');
    }
  }

  hitCancelBanner(x: number, y: number, hudDy: number): boolean {
    if (this.active === '') return false;
    const rect = aimCancelBannerRect(hudDy);
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.bottom && y <= rect.bottom + rect.h;
  }
}
