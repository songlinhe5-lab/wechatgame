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
import { aimCancelBannerRect } from '../../../config/tuning/powerup-layout.js';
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
} from '../../../systems/powerup-smart-solver.js';
import { hitTrayPanel, hitTraySlot } from '../hit-test.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';

export class PowerupAimingController {
  constructor(private readonly _host: PowerupCoordinatorHost) {}

  get active(): '' | PowerupType {
    return this._host.fx.powerupVfx.aimingPowerup;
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
    if (type === 'windowRestore') {
      const best = findBestWindowAnchor(h.grid, WINDOW_RESTORE_DIMS[lv], focusColor >= 0 ? focusColor : undefined);
      h.fx.powerupVfx.setAiming('windowRestore', best.anchorRow, best.anchorCol, best.cells.length, 0);
      h.focusBoardCellIfOffscreen?.(best.anchorRow, best.anchorCol);
      return;
    }
    if (type === 'randomRestore') {
      const best = findBestSieveAnchor(h.grid, RANDOM_RESTORE_COUNTS[lv], SIEVE_LOCAL_RADIUS_BY_LEVEL[lv]);
      h.fx.powerupVfx.setAiming('randomRestore', best.anchorRow, best.anchorCol, best.cells.length, best.fragCount);
      h.focusBoardCellIfOffscreen?.(best.anchorRow, best.anchorCol);
      return;
    }
    const row = Math.floor(h.grid.rows * 0.5);
    const col = Math.floor(h.grid.cols * 0.5);
    this.updatePreview(type, row, col);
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
    this._host.fx.powerupVfx.clearAiming();
  }

  hitCancelBanner(x: number, y: number, hudDy: number): boolean {
    if (this.active === '') return false;
    const rect = aimCancelBannerRect(hudDy);
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.bottom && y <= rect.bottom + rect.h;
  }
}
