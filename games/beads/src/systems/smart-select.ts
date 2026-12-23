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
import { SMART_URGENT_FREE_SLOTS } from '../config/tuning/motion-flight.js';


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

/* [WXG-T-1205] 档① 逐色统计缓存（模块级复写，热路径零堆分配；色号 1..30）。 */
const TRAY_COUNT = new Int16Array(32);
const EMPTY_COUNT = new Int16Array(32);
/** 距 `(lastRow, lastCol)` 切比雪夫距（`0x7FFF` = 该色暂无空格哨兵）。 */
const MIN_DIST = new Int16Array(32);
/** `visibleBounds` 内是否出现过该色空格（未传界 ⇒ 恒 1）。 */
const HAS_VISIBLE = new Uint8Array(32);
/** 该色行主序首个空格的全局命中序（平局裁决：首次命中更早者胜）。 */
const FIRST_SEEN = new Int16Array(32);
const NO_DIST = 0x7fff;

/**
 * 档① 多色交集择优（spec §3.2 优先级序）：> 0 = `c` 胜，< 0 = `best` 胜，0 = 理论不可达
 * （`FIRST_SEEN` 逐色唯一，兜底低位色胜守 L4 确定性）。
 */
function compareTier1(c: number, best: number, urgent: boolean): number {
  const visDelta = HAS_VISIBLE[c]! - HAS_VISIBLE[best]!;
  if (visDelta !== 0) return visDelta;
  const clearC = EMPTY_COUNT[c]! >= TRAY_COUNT[c]! ? 1 : 0;
  const clearBest = EMPTY_COUNT[best]! >= TRAY_COUNT[best]! ? 1 : 0;
  if (clearC !== clearBest) return clearC - clearBest;
  if (urgent) {
    const freedC = Math.min(EMPTY_COUNT[c]!, TRAY_COUNT[c]!);
    const freedBest = Math.min(EMPTY_COUNT[best]!, TRAY_COUNT[best]!);
    if (freedC !== freedBest) return freedC - freedBest;
  }
  if (MIN_DIST[c]! !== MIN_DIST[best]!) return MIN_DIST[best]! - MIN_DIST[c]!;
  if (FIRST_SEEN[c]! !== FIRST_SEEN[best]!) return FIRST_SEEN[best]! - FIRST_SEEN[c]!;
  return best - c;
}

/**
 * Path A · 落子 / 直填清空锚后的 4 级决策树（spec §3.2，WXG-T-1205 升级）：
 *  ① **托盘可落位优先**：托盘持有色 ∩ 盘面同色 `empty` 空格；恰 1 色 ⇒ 该色首槽；
 *     多色 ⇒ 综合择优（视口内 → 可清空整组 → 濒满腾槽数 → 最近切比雪夫 → 行主序首现）；
 *  ② **盘内瀑布直填连招**：托盘无色可落位且盘面仍有空洞 ⇒ 视口内距 `(lastRow, lastCol)`
 *     最近的错位珠（其珠色恰有同色空洞可直填），board 提案（零托盘写入）；
 *  ③ **末组收尾**：托盘全空且全盘错位珠只剩 1 个同色连通组，且组内至少 1 颗落在
 *     `visibleBounds`（若传入）内 ⇒ 组头珠 board 提案；
 *  ④ 其余 ⇒ `null`（保持 none，⛔ 不抢锚）。
 */
export function decideSmartAutoSelectAfterPlace(
  grid: BeadGrid,
  tray: Tray,
  lastRow: number,
  lastCol: number,
  visibleBounds?: { minRow: number; maxRow: number; minCol: number; maxCol: number },
): SmartSelectProposal {
  const b = visibleBounds;
  // 单遍扫格：逐色统计（空格数 / 最近切比雪夫 / 视口内旗 / 行主序首现序）+ 洞色位图。
  TRAY_COUNT.fill(0);
  EMPTY_COUNT.fill(0);
  MIN_DIST.fill(NO_DIST);
  HAS_VISIBLE.fill(0);
  FIRST_SEEN.fill(-1);
  for (let i = 0; i < tray.capacity; i++) {
    const s = tray.slot(i);
    if (s && s.state !== 'free' && s.colorIdx >= 1 && s.colorIdx <= 30) TRAY_COUNT[s.colorIdx]! += 1;
  }
  let emptyColorMask = 0;
  let seen = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void || cell.state !== 'empty') continue;
      const c = cell.colorIdx;
      if (c < 1 || c > 30) continue;
      emptyColorMask |= 1 << c;
      EMPTY_COUNT[c]! += 1;
      const d = Math.max(Math.abs(row - lastRow), Math.abs(col - lastCol));
      if (d < MIN_DIST[c]!) MIN_DIST[c] = d;
      if (
        b === undefined ||
        (row >= b.minRow && row <= b.maxRow && col >= b.minCol && col <= b.maxCol)
      ) {
        HAS_VISIBLE[c] = 1;
      }
      if (FIRST_SEEN[c]! < 0) FIRST_SEEN[c] = seen;
      seen++;
    }
  }
  // ① 交集色择优（恰 1 色与多色同一比较器；唯一色天然胜出）。
  const urgent = tray.freeCount <= SMART_URGENT_FREE_SLOTS;
  let best = -1;
  for (let c = 1; c <= 30; c++) {
    if (TRAY_COUNT[c] === 0 || EMPTY_COUNT[c] === 0) continue;
    if (best < 0 || compareTier1(c, best, urgent) > 0) best = c;
  }
  if (best > 0) {
    const slot = firstTraySlotOfColor(tray, best);
    if (slot >= 0) return { kind: 'tray', slot, colorIdx: best };
  }
  // ② 托盘无色可落位 + 盘面仍有空洞 ⇒ 盘内直填连招：视口内距参照点最近的
  //    错位珠（珠色 ∈ 洞色位图）。严格 `<` ⇒ 并列天然行主序；色号守 1..30（K-055 同源纪律）。
  if (emptyColorMask !== 0) {
    let bestRow = -1;
    let bestCol = -1;
    let bestBead = 0;
    let bestDist = Infinity;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const cell = grid.cell(row, col);
        if (!cell || cell.void || cell.state !== 'filled') continue;
        const bead = cell.beadColorIdx;
        if (
          bead === cell.colorIdx ||
          bead < 1 ||
          bead > 30 ||
          (emptyColorMask & (1 << bead)) === 0
        ) {
          continue;
        }
        if (
          b !== undefined &&
          !(row >= b.minRow && row <= b.maxRow && col >= b.minCol && col <= b.maxCol)
        ) {
          continue;
        }
        const d = Math.max(Math.abs(row - lastRow), Math.abs(col - lastCol));
        if (d < bestDist) {
          bestDist = d;
          bestRow = row;
          bestCol = col;
          bestBead = bead;
        }
      }
    }
    if (bestRow >= 0) return { kind: 'board', row: bestRow, col: bestCol, colorIdx: bestBead };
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
