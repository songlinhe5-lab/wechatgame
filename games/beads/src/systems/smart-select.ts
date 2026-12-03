/**
 * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选**纯函数决策器**（spec §3.2）。
 *
 * 引擎无关、零游戏状态：Path A（落子/直填清空锚后的 4 级决策树）与 Path B
 * （取回露洞黄金连招）只读 `grid` / `tray` 当下事实，返回**提案**（proposal），
 * 由 `BeadsGame` 执行腿做软选（`selectTraySlot(slot, true)` / `selectBoardBead(row, col, true)`）。
 *
 * 热路径纪律：颜色判定走**位掩码扫描**（bit = colorIdx），⛔ 无 map/filter/集合分配
 * （③ 复用既有 `collectMisplacedGroup`——事件帧一次调用，非每帧）。
 */
import { collectMisplacedGroup, type BeadGrid } from '../entities/grid.js';
import type { Tray } from '../entities/tray.js';

/** 软预选提案：托盘槽 / 盘面组头珠 / 无下家（null = 树④保持 none）。 */
export type SmartSelectProposal =
  | { readonly kind: 'tray'; readonly slot: number; readonly colorIdx: number }
  | { readonly kind: 'board'; readonly row: number; readonly col: number; readonly colorIdx: number }
  | null;

/** 托盘持有色位图（bit = colorIdx；纯扫描零分配）。 */
function trayColorBits(tray: Tray): number {
  let bits = 0;
  for (let i = 0; i < tray.capacity; i++) {
    const s = tray.slot(i);
    if (s && s.state !== 'free') bits |= 1 << s.colorIdx;
  }
  return bits;
}

/** 该色在托盘的**首槽**（行主序第一个持该色的槽）；无 ⇒ -1。 */
function firstTraySlotOfColor(tray: Tray, colorIdx: number): number {
  for (let i = 0; i < tray.capacity; i++) {
    const s = tray.slot(i);
    if (s && s.state !== 'free' && s.colorIdx === colorIdx) return i;
  }
  return -1;
}

/** 位图里唯一 / 最低置位色的 colorIdx（前置：bits !== 0）。 */
function lowestColorBit(bits: number): number {
  let b = bits;
  let idx = 0;
  while ((b & 1) === 0) {
    b >>>= 1;
    idx++;
  }
  return idx;
}

/**
 * Path A · 落子 / 直填清空锚后的 4 级决策树（spec §3.2）：
 *  ① 托盘持有色 ∩ 盘面同色 `empty` 空格 **恰 1 色** ⇒ 该色托盘首槽；
 *  ② **多色** ⇒ 距 `(lastRow, lastCol)` 最近 `empty` 空格（切比雪夫，并列行主序）所属色首槽；
 *  ③ 托盘全空且全盘错位珠**只剩 1 个同色连通组**（`collectMisplacedGroup` 覆盖全部
 *     `misplacedCount`），且组内至少 1 颗落在 `visibleBounds`（若传入）内 ⇒ 组头珠 board 提案；
 *  ④ 其余 ⇒ `null`（保持 none，⛔ 不抢锚）。
 */
export function decideSmartAutoSelectAfterPlace(
  grid: BeadGrid,
  tray: Tray,
  lastRow: number,
  lastCol: number,
  visibleBounds?: { minRow: number; maxRow: number; minCol: number; maxCol: number },
): SmartSelectProposal {
  const trayBits = trayColorBits(tray);
  if (trayBits !== 0) {
    // ①② 单遍扫格：交集色位图 + 距参照点最近交集空格（严格 `<` ⇒ 并列天然行主序）。
    let hitBits = 0;
    let bestColor = -1;
    let bestDist = Infinity;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const cell = grid.cell(row, col);
        if (!cell || cell.state !== 'empty' || cell.void || cell.colorIdx <= 0) continue;
        const bit = 1 << cell.colorIdx;
        if ((trayBits & bit) === 0) continue;
        hitBits |= bit;
        const d = Math.max(Math.abs(row - lastRow), Math.abs(col - lastCol));
        if (d < bestDist) {
          bestDist = d;
          bestColor = cell.colorIdx;
        }
      }
    }
    if (hitBits !== 0) {
      // 恰 1 色 ⇒ 该色；多色 ⇒ 最近空格所属色（②）。
      const color = (hitBits & (hitBits - 1)) === 0 ? lowestColorBit(hitBits) : bestColor;
      const slot = firstTraySlotOfColor(tray, color);
      if (slot >= 0) return { kind: 'tray', slot, colorIdx: color };
    }
  }
  // ③ 托盘全空 + 全盘仅剩 1 组同色错位 ⇒ 组头珠（可见域门：组内至少 1 颗在界内）。
  if (tray.holdingCount === 0 && grid.misplacedCount > 0) {
    let headRow = -1;
    let headCol = -1;
    for (let row = 0; row < grid.rows && headRow < 0; row++) {
      for (let col = 0; col < grid.cols; col++) {
        if (grid.isMisplaced(row, col)) {
          headRow = row;
          headCol = col;
          break;
        }
      }
    }
    if (headRow >= 0) {
      const group = collectMisplacedGroup(grid, headRow, headCol);
      if (group.length === grid.misplacedCount) {
        let visible = visibleBounds === undefined;
        for (let i = 0; !visible && i < group.length; i++) {
          const g = group[i]!;
          visible =
            g.row >= visibleBounds!.minRow &&
            g.row <= visibleBounds!.maxRow &&
            g.col >= visibleBounds!.minCol &&
            g.col <= visibleBounds!.maxCol;
        }
        if (visible) {
          const head = group[0]!;
          const cell = grid.cell(head.row, head.col)!;
          return { kind: 'board', row: head.row, col: head.col, colorIdx: cell.beadColorIdx };
        }
      }
    }
  }
  // ④ 无确定下家。
  return null;
}

/**
 * Path B · 取回露洞黄金连招（spec §3.2）：新露出空格底色位图 `exposedColorsMask`
 * ∩ 托盘持有色 ≠ 0 ⇒ 优先 `preferredColorIdx`（若命中托盘色），否则命中集合最低 bit 色，
 * 返回该色托盘首槽；否则严格 `null`。
 */
export function decideSmartAutoSelectAfterRetrieve(
  tray: Tray,
  exposedColorsMask: number,
  preferredColorIdx: number,
): SmartSelectProposal {
  const hit = exposedColorsMask & trayColorBits(tray);
  if (hit === 0) return null;
  const preferredBit = preferredColorIdx >= 0 ? 1 << preferredColorIdx : 0;
  const color = (hit & preferredBit) !== 0 ? preferredColorIdx : lowestColorBit(hit);
  const slot = firstTraySlotOfColor(tray, color);
  return slot >= 0 ? { kind: 'tray', slot, colorIdx: color } : null;
}
