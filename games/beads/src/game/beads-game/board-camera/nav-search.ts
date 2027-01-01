/**
 * `[WXG-T-1406 · Wave F4c]` 导航判定与离屏箭头单遍搜索片（spec §3.1）。
 *
 * 逐段原样搬迁自 `board-camera-controller.ts`（L312–361、L1005–1100、L1101–1122）：
 * 搜索结果只写构造期预分配的 `OffscreenArrowPick` 槽（`mode` + row/col/colorIdx），
 * **宿主据槽调用本地 `_armArrowAt` / `_hideOffscreenArrow`** ⇒ 静态门钉死的
 * `LOCATE_HINT_RECT` 避让两行留在宿主（⛔ 本片不得出现）。扫描零新增分配。
 */
import {
  PANORAMA_SHOW_DELTA,
} from '../../../config/tuning/board-camera.js';
import { DESIGN_W, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal, PUZZLE_BAND } from '../../../config/tuning/layout.js';
import { computeFitZoom } from '../../../systems/board-camera.js';
import type { BoardCameraLayout, BoardCameraOps, BoardCameraState } from './state.js';

/**
 * `[WXG-T-1148 S3]` 每帧快照投影前刷新导航态；只读宿主布局，扫描零新增分配。
 * 全景胶囊按 fit 滞回；箭头仅在放大态、全部目标离屏且非道具使用期时出现。
 */
export function refreshNavigation(st: BoardCameraState, ops: BoardCameraOps): void {
  if (!ops.host.playing) {
    st.navValid = false;
    st.arrowPick.mode = 1; // 宿主收起（原 `_hideOffscreenArrow()`）
    return;
  }
  const powerupBusy = ops.host.isPowerupBusy?.() === true;
  if (powerupBusy) {
    st.navValid = false;
    st.arrowPick.mode = 1;
    const fitBusy = computeFitZoom(ops.host.grid.cols, ops.host.grid.rows, ops.host.grid.contentColSpan(), typeof ops.host.grid.contentRowSpan === 'function' ? ops.host.grid.contentRowSpan() : undefined);
    if (!st.memoryActive) st.panoramaMode = st.cam.zoom > fitBusy + PANORAMA_SHOW_DELTA - 1e-9 ? 1 : 0;
    return;
  }
  const grid = ops.host.grid;
  const ver: number | undefined = grid.version;
  const idleCount = ops.host.idleHintCount();
  const layout = ops.host.layout;
  const sel = ops.host.selectedColor();
  const selFired = ops.host.selectedIdleFired();
  const trayHold = ops.host.trayHoldingCount();
  const visYMin = ops.host.trayTopY ? ops.host.trayTopY() : PUZZLE_BAND.yMin;
  if (
    ver !== undefined &&
    idleCount === 0 &&
    !selFired &&
    st.navValid &&
    st.navGrid === grid &&
    st.navGridVer === ver &&
    st.navZoom === st.cam.zoom &&
    st.navOx === st.cam.offsetX &&
    st.navOy === st.cam.offsetY &&
    st.navSel === sel &&
    st.navTrayHold === trayHold &&
    st.navMemory === st.memoryActive &&
    st.navLayoutLeft === layout.left &&
    st.navLayoutTop === layout.top &&
    st.navLayoutPitch === layout.pitch &&
    st.navVisYMin === visYMin
  ) {
    return;
  }
  const fit = computeFitZoom(grid.cols, grid.rows, grid.contentColSpan(), typeof grid.contentRowSpan === 'function' ? grid.contentRowSpan() : undefined);
  if (!st.memoryActive) {
    st.panoramaMode = st.cam.zoom > fit + PANORAMA_SHOW_DELTA - 1e-9 ? 1 : 0;
  }
  refreshOffscreenArrow(st, ops, fit, visYMin);
  st.navGrid = grid;
  st.navGridVer = ver !== undefined ? ver : -1;
  st.navZoom = st.cam.zoom;
  st.navOx = st.cam.offsetX;
  st.navOy = st.cam.offsetY;
  st.navSel = sel;
  st.navTrayHold = trayHold;
  st.navMemory = st.memoryActive;
  st.navLayoutLeft = layout.left;
  st.navLayoutTop = layout.top;
  st.navLayoutPitch = layout.pitch;
  st.navVisYMin = visYMin;
  st.navValid = ver !== undefined && idleCount === 0 && !selFired;
}

/** `[WXG-T-1148 S3]` 扫描箭头目标：有选中色找同色空格；无选中时先看闲置锁存组（§3.6），否则仅终局少量错位珠。 */
function refreshOffscreenArrow(st: BoardCameraState, ops: BoardCameraOps, fit: number, bandYMin: number): void {
  const pick = st.arrowPick;
  pick.mode = 1; // 原口径首行 `_hideOffscreenArrow()` ⇒ 先判收起，命中再升级为落位
  if (st.cam.zoom <= fit + PANORAMA_SHOW_DELTA) return;
  const grid = ops.host.grid;
  const selected = ops.host.selectedColor();
  const layout = ops.host.layout;
  const bandYMax = Math.max(PUZZLE_BAND.yMax, liveDesignHeight() - 160);
  const visXMin = liveVisibleXMinVal();
  const visXMax = liveVisibleXMaxVal();
  // `[WXG-T-1446 · 方案 A]` 屏外箭头全面对齐学徒阶梯延时：
  // · 未选中态：仅走 `idleArrowPick`（`#9` 延时触发且全部候选都在带外时指路），废除残局零延时直亮；
  // · 选中态：门控 `selectedIdleFired()`（与 `#11/#6/#10` 同周期，不再选中瞬间秒指路）。
  if (selected < 0) {
    const idle = idleArrowPick(st, ops, layout, visXMin, visXMax, bandYMin, bandYMax);
    if (idle >= 0) {
      const p = ops.host.idleHintPick(idle);
      pick.mode = 2;
      pick.row = p.row;
      pick.col = p.col;
      pick.colorIdx = p.colorIdx;
    }
    return;
  }
  if (!ops.host.selectedIdleFired()) return;
  const cx = DESIGN_W / 2;
  const cy = (bandYMin + bandYMax) / 2;
  let nearest = Infinity;
  let nearestRow = -1;
  let nearestCol = -1;
  let nearestColor = -1;
  let foundEmpty = false;
  // `[WXG-T-1396]` 单遍合并：挡路豆（`[WXG-T-1205 · spec §3.4]`）与空格同一循环扫描。
  // ⛔ 带内挡路豆只置位不早退：屏外若仍有同色空格，空格优先级更高（照常指向空格）。
  let blockerInBand = false;
  let nearestBlocker = Infinity;
  let nearestBlockerRow = -1;
  let nearestBlockerCol = -1;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void) continue;
      let color = -1;
      if (selected >= 0) {
        if (cell.state !== 'empty' || cell.colorIdx !== selected) {
          if (cell.state === 'filled' && cell.colorIdx === selected && cell.beadColorIdx !== selected) {
            const bx = layout.colCenterX(col);
            const by = layout.rowCenterY(row);
            if (bx >= visXMin && bx <= visXMax && by >= bandYMin && by <= bandYMax) {
              blockerInBand = true;
              continue;
            }
            const bdx = bx - cx;
            const bdy = by - cy;
            const bd2 = bdx * bdx + bdy * bdy;
            if (bd2 < nearestBlocker) {
              nearestBlocker = bd2;
              nearestBlockerRow = row;
              nearestBlockerCol = col;
            }
          }
          continue;
        }
        color = selected;
        foundEmpty = true;
      } else {
        if (cell.state !== 'filled' || cell.beadColorIdx === cell.colorIdx) continue;
        color = cell.beadColorIdx;
      }
      const x = layout.colCenterX(col);
      const y = layout.rowCenterY(row);
      if (x >= visXMin && x <= visXMax && y >= bandYMin && y <= bandYMax) return; // 带内目标在场 ⇒ 箭头不亮，早退
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearest) {
        nearest = d2;
        nearestRow = row;
        nearestCol = col;
        nearestColor = color;
      }
    }
  }
  // 单遍收口：空格（或 `selected < 0` 终局错位珠）优先；否则选中色无空格且无带内挡路豆时
  // 才指向最近挡路豆（颜色用 `selected`）。
  if ((foundEmpty || selected < 0) && nearestRow >= 0) {
    pick.mode = 2;
    pick.row = nearestRow;
    pick.col = nearestCol;
    pick.colorIdx = nearestColor;
  } else if (selected >= 0 && !foundEmpty && !blockerInBand && nearestBlockerRow >= 0) {
    pick.mode = 2;
    pick.row = nearestBlockerRow;
    pick.col = nearestBlockerCol;
    pick.colorIdx = selected;
  }
}

/**
 * [WXG-T-1173 · spec §3.6] 闲置箭头候选：返回**离带中心最近**的代表珠下标，无则 −1。
 * 门槛是「全部组都在带外」：任一组代表珠在带（或托盘组在屏）⇒ 本腿不亮（静环已指路）。
 */
function idleArrowPick(
  _st: BoardCameraState,
  ops: BoardCameraOps,
  layout: BoardCameraLayout,
  visXMin: number,
  visXMax: number,
  bandYMin: number,
  bandYMax: number,
): number {
  const n = ops.host.idleHintCount();
  if (n === 0) return -1;
  const cx = DESIGN_W / 2;
  const cy = (bandYMin + bandYMax) / 2;
  let best = -1;
  let bestD2 = Infinity;
  for (let i = 0; i < n; i++) {
    const p = ops.host.idleHintPick(i);
    if (p.slot >= 0) return -1;
    const px = layout.colCenterX(p.col);
    const py = layout.rowCenterY(p.row);
    if (px >= visXMin && px <= visXMax && py >= bandYMin && py <= bandYMax) return -1;
    const dx = px - cx;
    const dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}
