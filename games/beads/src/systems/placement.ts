/**
 * Placement — the S3 adjudication for one bead placement request
 * (bead-grid §2.3 路径 B · 归位, v2.0).
 *
 * Pure function: no events, no I/O. The caller (BeadsGame) applies the verdict
 * and broadcasts `bead:placed` / `bead:rejected` / nothing.
 *
 * Rules (v2.0):
 *   1. target not `empty` (locked/filled/void) → ignore — zero events, zero
 *      feedback noise (core-loop §6);
 *   2. colour invalid (0 or > BEAD_COLOR_MAX) → defensive reject + warn (§6);
 *   3. colour mismatch → reject, bead stays in the tray (A4: no penalty) —
 *      only the tray path can reach this (the solver is match-by-construction);
 *   4. match → fill: the cell becomes `filled(就位)` (terminal, bead == 底色).
 *
 * v1.22 payload change: `slot` is now OPTIONAL — required for the tray path
 * (the bead leaves that slot), absent for the solver path (S6 → S3 write, the
 * bead never came from the tray). Consumers must not assume it is always set.
 *
 * v2.1 (WXG-T-158 裁定③④): the tray path became a GROUP placement — a match
 * on the tapped cell may fill more 同色连通空格 in the same call stack (see
 * {@link planGroupFill}); `bead:placed` is emitted once per filled cell, so
 * "一次归位多发事件" is by design, not a defect (bead-grid §8-11). This
 * adjudicator still judges the TAPPED cell only; the batch lives in the caller.
 */

import { BEAD_COLOR_MAX } from '../config/tuning/board-grid.js';

import type { BeadGrid } from '../entities/grid.js';

export type PlacementOutcome = 'placed' | 'rejected' | 'ignored';

export type PlacementVerdict =
  | { outcome: 'placed'; row: number; col: number; colorIdx: number; slot?: number }
  | {
      outcome: 'rejected';
      row: number;
      col: number;
      colorIdx: number;
      reason: 'mismatch' | 'invalid-color';
    }
  | {
      outcome: 'ignored';
      row: number;
      col: number;
      colorIdx: number;
      reason: 'out-of-bounds' | 'occupied' | 'locked' | 'no-color';
    };

export function judgePlacement(
  grid: BeadGrid,
  row: number,
  col: number,
  colorIdx: number,
  slot?: number,
): PlacementVerdict {
  const cell = grid.cell(row, col);

  // (row,col) out of bounds or off-grid → ignore + warn (caller logs).
  if (!cell) {
    return { outcome: 'ignored', row, col, colorIdx, reason: 'out-of-bounds' };
  }

  // Non-empty targets are silently ignored (locked keeps its own reason for logs).
  if (cell.state === 'locked') {
    return { outcome: 'ignored', row, col, colorIdx, reason: 'locked' };
  }
  if (cell.state === 'filled') {
    return { outcome: 'ignored', row, col, colorIdx, reason: 'occupied' };
  }

  // Defensive colour range (bead-grid §6): 0 or > BEAD_COLOR_MAX → reject + warn.
  if (!Number.isInteger(colorIdx) || colorIdx < 1 || colorIdx > BEAD_COLOR_MAX) {
    return { outcome: 'rejected', row, col, colorIdx, reason: 'invalid-color' };
  }

  if (cell.colorIdx !== colorIdx) {
    return { outcome: 'rejected', row, col, colorIdx, reason: 'mismatch' };
  }

  // Match → fill (bead == 底色 ⇒ 就位, terminal). `fill` re-checks emptiness;
  // serialization means the second same-frame request on the same cell lands
  // in the ignore branch.
  if (!grid.fill(row, col, colorIdx)) {
    return { outcome: 'ignored', row, col, colorIdx, reason: 'occupied' };
  }
  // `slot` only rides along on the tray path (solver path passes undefined).
  return slot === undefined
    ? { outcome: 'placed', row, col, colorIdx }
    : { outcome: 'placed', row, col, colorIdx, slot };
}

/** 邻域固定序 = 4 向正交优先（上/左/右/下）、4 向对角兜底（左上/右上/左下/右下）。 */
const DR = new Int8Array([-1, 0, 0, 1, -1, -1, 1, 1]);
const DC = new Int8Array([0, -1, 1, 0, -1, 1, -1, 1]);

// ── 模块级 scratch（按需扩容）：visitStamp 访问标记 + FIFO bfsQueue + 层内排序缓冲 ──────────
let visitStamp = new Int32Array(0);
let stampCap = 0;
let stampCounter = 0;
let bfsQueue = new Int32Array(0);
let layerKeys = new Int32Array(0);

/**
 * v2.1 组批量填充规划（bead-grid §2.3 路径 B 第 3 步，WXG-T-158 用户裁定③④）：
 * 被点格匹配并已填入（`judgePlacement` placed）后，从被点格起 **8 向分层 BFS、不限
 * 步数**（区别于盘侧组选 T-157 的 ≤2 收窄），沿「`empty` 且底色 = 组色」的连通
 * 空格逐层蔓延，至多再报 `beadCount` 格。
 * 排序规则：① 4 向正交优先、4 向对角兜底；② 同层按距被点格欧氏距离平方升序
 * （正交 1 严格先于对角 2，等距按行主序）。
 * 调用时被点格已 `filled` ⇒ 它不再入选，仅作为 BFS 源不参与计数。
 * 输入路径调用（一次点击一次）⇒ 模块级 `visitStamp` + `bfsQueue` + `layerKeys` 复用。
 */
export function planGroupFill(
  grid: BeadGrid,
  fromRow: number,
  fromCol: number,
  colorIdx: number,
  beadCount: number,
): { row: number; col: number }[] {
  const out: { row: number; col: number }[] = [];
  if (beadCount <= 0) return out;
  const rows = grid.rows;
  const cols = grid.cols;
  if (rows <= 0 || cols <= 0) return out;
  if (fromRow < 0 || fromRow >= rows || fromCol < 0 || fromCol >= cols) return out;
  const size = rows * cols;
  if (stampCap < size) {
    visitStamp = new Int32Array(size);
    bfsQueue = new Int32Array(size);
    layerKeys = new Int32Array(size);
    stampCap = size;
    stampCounter = 0;
  }
  stampCounter++;
  if (stampCounter >= 0x7fffffff) {
    visitStamp.fill(0);
    stampCounter = 1;
  }
  const stamp = stampCounter;
  const source = fromRow * cols + fromCol;
  visitStamp[source] = stamp;
  let head = 0;
  let tail = 0;
  bfsQueue[tail++] = source;
  while (head < tail && out.length < beadCount) {
    const layerEnd = tail;
    let layerLen = 0;
    while (head < layerEnd) {
      const cur = bfsQueue[head++]!;
      const cr = (cur / cols) | 0;
      const cc = cur % cols;
      for (let d = 0; d < 8; d++) {
        const r = cr + DR[d]!;
        const c = cc + DC[d]!;
        if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
        const key = r * cols + c;
        if (visitStamp[key] === stamp) continue;
        visitStamp[key] = stamp;
        const cell = grid.cell(r, c);
        if (!cell || cell.state !== 'empty' || cell.colorIdx !== colorIdx) continue;
        layerKeys[layerLen++] = key;
      }
    }
    if (layerLen === 0) break;
    // 同层插入排序：按距被点格欧氏距离平方升序，等距按行主序（key 升序）。
    for (let i = 1; i < layerLen; i++) {
      const key = layerKeys[i]!;
      const r = (key / cols) | 0;
      const c = key % cols;
      const dr = r - fromRow;
      const dc = c - fromCol;
      const dist2 = dr * dr + dc * dc;
      let j = i - 1;
      while (j >= 0) {
        const prevKey = layerKeys[j]!;
        const pr = (prevKey / cols) | 0;
        const pc = prevKey % cols;
        const pdr = pr - fromRow;
        const pdc = pc - fromCol;
        const prevDist2 = pdr * pdr + pdc * pdc;
        if (prevDist2 < dist2 || (prevDist2 === dist2 && prevKey <= key)) break;
        layerKeys[j + 1] = prevKey;
        j--;
      }
      layerKeys[j + 1] = key;
    }
    for (let i = 0; i < layerLen && out.length < beadCount; i++) {
      const key = layerKeys[i]!;
      const r = (key / cols) | 0;
      const c = key % cols;
      out.push({ row: r, col: c });
      bfsQueue[tail++] = key;
    }
  }
  return out;
}

/**
 * 低倍智能放行判据（WXG-T-1148 · TODO-FLOW-03 S2，行为正本 `input-control §2.1`）：
 * 从被点格起 8 向连通「`empty` 且底色 = `colorIdx`」的空区**总格数**（含被点格本身），
 * 至多数到 `cap`（早退）。与 `planGroupFill` 同 BFS / 同 8 邻域序 ⇒ 复用不另写 flood fill。
 * 差异：本函数被点格**未填**，故先自计 1 再以其为源扩 `cap−1` 格（`planGroupFill` 不校验源态）。
 * 冷路径（一次点击一次）⇒ 允许分配。
 */
export function countEmptyColorRun(
  grid: BeadGrid,
  row: number,
  col: number,
  colorIdx: number,
  cap: number,
): number {
  if (cap <= 0) return 0;
  const cell = grid.cell(row, col);
  if (!cell || cell.void || cell.state !== 'empty' || cell.colorIdx !== colorIdx) return 0;
  return 1 + planGroupFill(grid, row, col, colorIdx, cap - 1).length;
}
