/**
 * powerup-color-sieve.ts — 挑色盘（`randomRestore`）A+C 全盘按色收孤豆纯算法（L2/L3/L4，零 RNG）。
 *
 * 规则：
 *  - 默认选中「全盘孤豆（8-连通错位簇 size <= 2）最多」的一种未完成颜色；
 *  - 确定性破平：canFinishColor 优先 → unplacedTargetCount 升序 → colorIdx 升序；
 *  - 目标格排序：孤豆占坑/孤立目标位优先 → 对角序 `(r + c)` → 行主序；
 *  - 盘面错位该色豆不足时，计入托盘同色豆（`achievableCount = min(quota, unplaced, board + tray)`）。
 *
 * 边界：只读 `BeadGrid` 与 `Tray`；不修改盘面；无 `Set`/`Map` spread（ES5 安全）。
 */
import type { BeadGrid } from '../entities/grid.js';
import type { Tray } from '../entities/tray.js';
import type { AffectedCell } from './powerups.js';
import { computeMisplacedClusterSizes } from './powerup-smart-solver.js';

const D4_R = [-1, 1, 0, 0] as const;
const D4_C = [0, 0, -1, 1] as const;

export const SIEVE_MAX_CANDIDATE_COLORS = 16;

export interface SieveColorCandidate {
  readonly colorIdx: number;
  readonly isolatedCount: number;
  readonly unplacedTargetCount: number;
  readonly boardSourceCount: number;
  readonly traySourceCount: number;
  readonly achievableCount: number;
  readonly canFinishColor: boolean;
  readonly anchorRow: number;
  readonly anchorCol: number;
}

export interface ColorSieveTargetPlan {
  readonly targets: AffectedCell[];
  readonly fragCount: number;
}

/** 统计托盘当前各色颗数（只读，不修改托盘）。 */
export function countTrayColors(tray: Tray): Record<number, number> {
  const counts: Record<number, number> = {};
  for (let i = 0; i < tray.capacity; i++) {
    const s = tray.slot(i);
    if (!s || s.state === 'free' || s.colorIdx <= 0) continue;
    counts[s.colorIdx] = (counts[s.colorIdx] ?? 0) + 1;
  }
  return counts;
}

/** 统计某格 4 邻域内「同目标色且尚未就位」的邻格数（越小越孤立）。 */
function unplacedSameTargetNeighbors(grid: BeadGrid, r: number, c: number, colorIdx: number): number {
  let count = 0;
  for (let k = 0; k < 4; k++) {
    const nr = r + D4_R[k]!;
    const nc = c + D4_C[k]!;
    const n = grid.cell(nr, nc);
    if (!n || n.void || n.state === 'locked' || n.colorIdx !== colorIdx) continue;
    if (n.state === 'empty' || n.beadColorIdx !== colorIdx) count += 1;
  }
  return count;
}

/**
 * 扫描全盘未完成颜色并按「全盘孤豆最多」确定性排序。
 * 第 0 项即默认自动选中的推荐色。
 */
export function rankSieveColors(
  grid: BeadGrid,
  quota: number,
  trayColorCounts?: Readonly<Record<number, number>>,
): SieveColorCandidate[] {
  const cap = Math.max(0, quota);
  if (cap === 0) return [];
  const rows = grid.rows;
  const cols = grid.cols;
  const clusterSizes = computeMisplacedClusterSizes(grid);

  const isolated = new Map<number, number>();
  const unplaced = new Map<number, number>();
  const boardSrc = new Map<number, number>();
  const bestAnchorScore = new Map<number, number>();
  const anchorR = new Map<number, number>();
  const anchorC = new Map<number, number>();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid.cell(r, c);
      if (!cell || cell.void || cell.state === 'locked') continue;
      const req = cell.colorIdx;
      const isEmpty = cell.state === 'empty';
      const isMis = cell.state === 'filled' && cell.beadColorIdx !== req;
      if (isEmpty || isMis) {
        unplaced.set(req, (unplaced.get(req) ?? 0) + 1);
        const nb = unplacedSameTargetNeighbors(grid, r, c, req);
        const cSize = isMis ? (clusterSizes[r * cols + c] ?? 0) : 0;
        const isoTarget = nb <= 1 ? 1 : 0;
        const score = (cSize > 0 && cSize <= 2 ? 4 : 0) + (isoTarget ? 2 : 0) + (4 - nb);
        const prev = bestAnchorScore.get(req) ?? -1;
        if (score > prev) {
          bestAnchorScore.set(req, score);
          anchorR.set(req, r);
          anchorC.set(req, c);
        }
      }
      if (isMis && cell.beadColorIdx > 0) {
        const bCol = cell.beadColorIdx;
        boardSrc.set(bCol, (boardSrc.get(bCol) ?? 0) + 1);
        const cSize = clusterSizes[r * cols + c] ?? 0;
        if (cSize > 0 && cSize <= 2) {
          isolated.set(bCol, (isolated.get(bCol) ?? 0) + 1);
        }
      }
    }
  }

  const out: SieveColorCandidate[] = [];
  unplaced.forEach((unplacedCount, colorIdx) => {
    const bCount = boardSrc.get(colorIdx) ?? 0;
    const tCount = trayColorCounts ? (trayColorCounts[colorIdx] ?? 0) : 0;
    const achievable = Math.min(cap, unplacedCount, bCount + tCount);
    if (achievable <= 0) return;
    out.push({
      colorIdx,
      isolatedCount: isolated.get(colorIdx) ?? 0,
      unplacedTargetCount: unplacedCount,
      boardSourceCount: bCount,
      traySourceCount: tCount,
      achievableCount: achievable,
      canFinishColor: achievable === unplacedCount,
      anchorRow: anchorR.get(colorIdx) ?? 0,
      anchorCol: anchorC.get(colorIdx) ?? 0,
    });
  });

  out.sort((a, b) => {
    if (b.isolatedCount !== a.isolatedCount) return b.isolatedCount - a.isolatedCount;
    if (a.canFinishColor !== b.canFinishColor) return a.canFinishColor ? -1 : 1;
    if (a.unplacedTargetCount !== b.unplacedTargetCount) return a.unplacedTargetCount - b.unplacedTargetCount;
    return a.colorIdx - b.colorIdx;
  });
  return out;
}

/**
 * 为指定颜色挑选最多 `quota` 个待归位正位置目标格（孤豆占坑与孤立目标位优先）。
 */
export function planColorSieveTargets(
  grid: BeadGrid,
  colorIdx: number,
  quota: number,
): ColorSieveTargetPlan {
  const cap = Math.max(0, quota);
  if (colorIdx <= 0 || cap === 0) return { targets: [], fragCount: 0 };
  const rows = grid.rows;
  const cols = grid.cols;
  const clusterSizes = computeMisplacedClusterSizes(grid);

  interface ScoredCell {
    row: number;
    col: number;
    isFragOccupant: boolean;
    isoTarget: boolean;
    nb: number;
    diag: number;
  }
  const list: ScoredCell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid.cell(r, c);
      if (!cell || cell.void || cell.state === 'locked' || cell.colorIdx !== colorIdx) continue;
      const isEmpty = cell.state === 'empty';
      const isMis = cell.state === 'filled' && cell.beadColorIdx !== colorIdx;
      if (!isEmpty && !isMis) continue;
      const cSize = isMis ? (clusterSizes[r * cols + c] ?? 0) : 0;
      const nb = unplacedSameTargetNeighbors(grid, r, c, colorIdx);
      list.push({
        row: r,
        col: c,
        isFragOccupant: cSize > 0 && cSize <= 2,
        isoTarget: nb <= 1,
        nb,
        diag: r + c,
      });
    }
  }

  list.sort((a, b) => {
    if (a.isFragOccupant !== b.isFragOccupant) return a.isFragOccupant ? -1 : 1;
    if (a.isoTarget !== b.isoTarget) return a.isoTarget ? -1 : 1;
    if (a.nb !== b.nb) return a.nb - b.nb;
    if (a.diag !== b.diag) return a.diag - b.diag;
    if (a.row !== b.row) return a.row - b.row;
    return a.col - b.col;
  });

  const n = Math.min(cap, list.length);
  const targets: AffectedCell[] = [];
  let fragCount = 0;
  for (let i = 0; i < n; i++) {
    const it = list[i]!;
    if (it.isFragOccupant || it.isoTarget) fragCount += 1;
    targets.push({ row: it.row, col: it.col });
  }
  return { targets, fragCount };
}

/** 判定某颜色在当前盘面是否已 100% 全部归位（不含 void）。 */
export function isColorFullyRestored(grid: BeadGrid, colorIdx: number): boolean {
  if (colorIdx <= 0) return false;
  let seen = false;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c);
      if (!cell || cell.void || cell.colorIdx !== colorIdx) continue;
      seen = true;
      if (cell.state === 'empty') return false;
      if (cell.state === 'filled' && cell.beadColorIdx !== colorIdx) return false;
    }
  }
  return seen;
}
