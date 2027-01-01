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
import { SIEVE_MAX_VISIBLE_SWATCHES, aimCancelBannerRect, aimConfirmCapsuleRect, sieveDockLayout, trayConfirmCapsuleRect } from '../../../config/tuning/powerup-layout.js';
import { BOARD_TAP_MOVE_THRESHOLD, type GridLayout } from '../../../config/tuning/board-camera.js';
import { trayTopY } from '../../../config/tuning/board-tray.js';
import { PUZZLE_BAND, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal } from '../../../config/tuning/layout.js';
import {
  POWERUP_TRAY_EMPTY_HINT,
  RANDOM_RESTORE_COUNTS,
  TRAY_RESTORE_SLOT_CAPS,
  WINDOW_RESTORE_DIMS,
  type PowerupType,
} from '../../../config/tuning/gameplay-powerups.js';
import {
  computeAnchoredWindowRect,
  findBestWindowAnchor,
  selectAnchoredWindow,
  type PreferredAnchorRegion,
} from '../../../systems/powerup-smart-solver.js';
import {
  SIEVE_MAX_CANDIDATE_COLORS,
  countTrayColors,
  planColorSieveTargets,
  rankSieveColors,
  selectTraySweepSlots,
  type SieveColorCandidate,
} from '../../../systems/powerup-color-sieve.js';
import { hitTraySlot } from '../hit-test.js';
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
      const ranked = rankSieveColors(h.grid, RANDOM_RESTORE_COUNTS[lv], countTrayColors(h.tray));
      if (ranked.length === 0) {
        h.showHint('当前盘面已无错位豆', 1600, 'warning');
        return;
      }
      const picked = ranked[0]!;
      this._applySieveSelection(ranked, picked.colorIdx);
      if (!lay || !this._isAnchorVisible(lay, trayRows, picked.anchorRow, picked.anchorCol)) {
        h.focusBoardCellIfOffscreen?.(picked.anchorRow, picked.anchorCol);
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
    _execDirect?: (t: PowerupType, r: number, c: number, slot: number) => boolean,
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
      if (this.active === 'trayRestore') {
        this.cancel();
        return true;
      }
      if (canAffordDirect) {
        this.enter('trayRestore');
        return true;
      }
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

  private _applySieveSelection(ranked: readonly SieveColorCandidate[], selectedColor: number): void {
    const h = this._host;
    const lv = h.powerupLevels.randomRestore;
    let picked = ranked[0]!;
    for (let i = 0; i < ranked.length; i++) {
      if (ranked[i]!.colorIdx === selectedColor) { picked = ranked[i]!; break; }
    }
    const plan = planColorSieveTargets(h.grid, picked.colorIdx, RANDOM_RESTORE_COUNTS[lv]);
    const colorIds: number[] = [];
    let finishMask = 0;
    const limit = Math.min(SIEVE_MAX_CANDIDATE_COLORS, ranked.length);
    for (let i = 0; i < limit; i++) {
      const c = ranked[i]!;
      colorIds.push(c.colorIdx);
      if (c.canFinishColor && c.colorIdx >= 0 && c.colorIdx < 31) finishMask |= (1 << c.colorIdx);
    }
    // 若选中色不在前 8 个可见色钮中，置换进最后一个可见槽确保高亮可见。
    const visIdx = colorIds.indexOf(picked.colorIdx);
    if (visIdx >= SIEVE_MAX_VISIBLE_SWATCHES) {
      const lastVis = SIEVE_MAX_VISIBLE_SWATCHES - 1;
      const tmp = colorIds[lastVis]!;
      colorIds[lastVis] = picked.colorIdx;
      colorIds[visIdx] = tmp;
    }
    h.fx.powerupVfx.setAimingColorSieve(
      picked.colorIdx,
      picked.anchorRow,
      picked.anchorCol,
      picked.achievableCount,
      picked.unplacedTargetCount,
      plan.fragCount,
      picked.canFinishColor,
      colorIds,
      finishMask,
    );
  }

  private _selectSieveColor(colorIdx: number): boolean {
    if (colorIdx <= 0) return false;
    const h = this._host;
    const lv = h.powerupLevels.randomRestore;
    const ranked = rankSieveColors(h.grid, RANDOM_RESTORE_COUNTS[lv], countTrayColors(h.tray));
    for (let i = 0; i < ranked.length; i++) {
      if (ranked[i]!.colorIdx === colorIdx) {
        this._applySieveSelection(ranked, colorIdx);
        return true;
      }
    }
    return false;
  }

  private _previewBoxDesign(type: 'windowRestore', lay: GridLayout): { x0: number; x1: number; yBot: number; yTop: number } {
    const h = this._host;
    const lv = h.powerupLevels[type];
    const rect = computeAnchoredWindowRect(h.grid, h.fx.powerupVfx.aimingRow, h.fx.powerupVfx.aimingCol, WINDOW_RESTORE_DIMS[lv]);
    return {
      x0: lay.left + lay.pitch * rect.col,
      x1: lay.left + lay.pitch * (rect.col + rect.cols - 1) + lay.cell,
      yTop: lay.top - lay.pitch * rect.row,
      yBot: lay.top - lay.pitch * (rect.row + rect.rows - 1) - lay.cell,
    };
  }

  hitConfirmCapsule(x: number, y: number, lay: GridLayout | undefined, trayRows: number, hudDy: number): boolean {
    const act = this.active;
    if (act === 'randomRestore') {
      const dock = sieveDockLayout(this._host.fx.powerupVfx.aimingColorCount, trayRows, hudDy);
      const r = dock.confirmRect;
      return x >= r.x && x <= r.x + r.w && y >= r.bottom && y <= r.bottom + r.h;
    }
    if (act === 'trayRestore') {
      const r = trayConfirmCapsuleRect(trayRows, hudDy);
      return x >= r.x && x <= r.x + r.w && y >= r.bottom && y <= r.bottom + r.h;
    }
    if (!lay || act !== 'windowRestore') return false;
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
    // 挑色盘（randomRestore）放行棋盘平移/缩放，避免拖拽误切色或误触发。
    if (act !== 'windowRestore') return false;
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
    if (act !== 'windowRestore') {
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
    if (!moved && act === 'windowRestore') {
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
    if (act === 'randomRestore') {
      const pv = this._host.fx.powerupVfx;
      const dock = sieveDockLayout(pv.aimingColorCount, trayRows, hudDy);
      const cf = dock.confirmRect;
      if (x >= cf.x && x <= cf.x + cf.w && y >= cf.bottom && y <= cf.bottom + cf.h) {
        execAnchored('randomRestore', pv.aimingRow, pv.aimingCol, pv.aimingColorIdx);
        return true;
      }
      for (let i = 0; i < dock.swatches.length; i++) {
        const sw = dock.swatches[i]!;
        const dx = x - sw.cx;
        const dy = y - sw.cy;
        if (dx * dx + dy * dy <= (sw.r + 6) * (sw.r + 6)) {
          const cIdx = pv.aimingColors[sw.idx] ?? -1;
          if (cIdx > 0) this._selectSieveColor(cIdx);
          return true;
        }
      }
      const ts = hitTraySlot(x, y, trayCap, width, trayRows);
      if (ts >= 0) {
        const s = this._host.tray.slot(ts);
        if (s && s.state !== 'free' && s.colorIdx > 0) this._selectSieveColor(s.colorIdx);
        return true;
      }
      const cell = hitGridCell(x, y);
      if (cell) {
        const gc = this._host.grid.cell(cell.row, cell.col);
        if (gc && !gc.void) {
          if (!this._selectSieveColor(gc.colorIdx) && gc.state === 'filled' && gc.beadColorIdx > 0) {
            this._selectSieveColor(gc.beadColorIdx);
          }
        }
        return true;
      }
      // 其余空白区点击不误取消，等待玩家明确点顶部取消横幅或底部确认胶囊。
      return true;
    }
    if (act === 'windowRestore' && this.hitConfirmCapsule(x, y, this._host.boardLayout, trayRows, hudDy)) {
      execAnchored(act, this._host.fx.powerupVfx.aimingRow, this._host.fx.powerupVfx.aimingCol, -1);
      return true;
    }
    if (act === 'trayRestore') {
      const r = trayConfirmCapsuleRect(trayRows, hudDy);
      if (x >= r.x && x <= r.x + r.w && y >= r.bottom && y <= r.bottom + r.h) {
        execAnchored('trayRestore', 0, 0, -1);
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

  private _isCellInCurrentPreview(type: 'windowRestore', row: number, col: number): boolean {
    const h = this._host;
    const aimR = h.fx.powerupVfx.aimingRow;
    const aimC = h.fx.powerupVfx.aimingCol;
    const lv = h.powerupLevels[type];
    const rect = computeAnchoredWindowRect(h.grid, aimR, aimC, WINDOW_RESTORE_DIMS[lv]);
    return row >= rect.row && row < rect.row + rect.rows && col >= rect.col && col < rect.col + rect.cols;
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
      const ranked = rankSieveColors(h.grid, RANDOM_RESTORE_COUNTS[lv], countTrayColors(h.tray));
      if (ranked.length === 0) return;
      const cur = h.fx.powerupVfx.aimingColorIdx;
      const targetColor = ranked.some((it) => it.colorIdx === cur) ? cur : ranked[0]!.colorIdx;
      this._applySieveSelection(ranked, targetColor);
      return;
    }
    const sel = selectTraySweepSlots(h.grid, h.tray, TRAY_RESTORE_SLOT_CAPS[lv]);
    let emptyCount = 0;
    for (let gr = 0; gr < h.grid.rows; gr++) {
      for (let gc = 0; gc < h.grid.cols; gc++) {
        const cell = h.grid.cell(gr, gc);
        if (cell && !cell.void && cell.state === 'empty') emptyCount += 1;
      }
    }
    const previewSlots = sel.slots.length > emptyCount ? sel.slots.slice(0, emptyCount) : sel.slots;
    h.fx.powerupVfx.setAimingTraySweep(previewSlots, sel.holdingTotal, sel.cap);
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
