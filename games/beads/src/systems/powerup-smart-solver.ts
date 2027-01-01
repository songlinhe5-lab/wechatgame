/**
 * powerup-smart-solver.ts — 道具「零碎豆」智能求解器（纯函数、确定性、零 RNG、零 cc/DOM）。
 *
 * 承载：
 *  - A2 ① 抖豆筛「局部筛圈 + 孤豆优先」选珠（`selectLocalIsolatedSieve`）
 *  - 熨贴片锚定窗口 + 对角波前排序（`selectAnchoredWindow`）
 *  - 四级 Pull-In 智能借珠（`findSmartPullInDonor`）：互换双赢 > 合流邻居 > 不拆整团 > 避让保护集
 *  - 扫豆刷换出珠智能落点（`pickSmartEvictLanding`）：直归本色 > 贴靠同色错位簇
 *
 * 边界：只读 `BeadGrid`；不持有状态、不修改盘面；无 `Set`/`Map` spread（ES5 安全）。
 */
import type { BeadGrid } from '../entities/grid.js';
import type { PowerupLevel } from '../config/tuning/gameplay-powerups.js';
import type { AffectedCell, PowerupWindowRect } from './powerups.js';

/** A2 ① 抖豆筛各阶局部筛圈半径（格数）。 */
export const SIEVE_LOCAL_RADIUS_BY_LEVEL: Readonly<Record<PowerupLevel, number>> = Object.freeze({
  1: 4.0,
  2: 4.6,
  3: 5.2,
});

/** 8 邻接方向偏移（静态只读，零分配，与 8-连通团块判定同源）。 */
const D8_R = [-1, -1, -1, 0, 0, 1, 1, 1] as const;
const D8_C = [-1, 0, 1, -1, 1, -1, 0, 1] as const;

export interface SmartDonorResult {
  readonly row: number;
  readonly col: number;
  readonly score: number;
  readonly mutual: boolean;
}

export interface AnchoredWindowResult {
  readonly rect: PowerupWindowRect;
  readonly cells: AffectedCell[];
}

export interface BestWindowAnchorResult extends AnchoredWindowResult {
  readonly anchorRow: number;
  readonly anchorCol: number;
}

export interface LocalSieveResult {
  readonly cells: AffectedCell[];
  readonly radiusCells: number;
  /** 圈内 1 颗孤豆数量（瞄准预览反馈用）。 */
  readonly fragCount: number;
}

export interface BestSieveAnchorResult extends LocalSieveResult {
  readonly anchorRow: number;
  readonly anchorCol: number;
}

/** 优选锚点可视区域（传入时优先在当前视野内寻优，同分取距视野中心最近者）。 */
export interface PreferredAnchorRegion {
  readonly rowMin: number;
  readonly rowMax: number;
  readonly colMin: number;
  readonly colMax: number;
  readonly centerRow: number;
  readonly centerCol: number;
}

/**
 * 计算全盘错位珠的 8-连通同色团块大小（返回 `Int16Array`，长度 `rows * cols`）。
 * 非错位格恒为 0；孤豆（四周无同色错位珠）值为 1。
 */
export function computeMisplacedClusterSizes(grid: BeadGrid): Int16Array {
  const rows = grid.rows;
  const cols = grid.cols;
  const total = rows * cols;
  const sizes = new Int16Array(total);
  const visited = new Uint8Array(total);
  const queueR: number[] = [];
  const queueC: number[] = [];
  const comp: number[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (visited[idx] || !grid.isMisplaced(r, c)) continue;
      const color = grid.cell(r, c)!.beadColorIdx;
      visited[idx] = 1;
      queueR.length = 0;
      queueC.length = 0;
      comp.length = 0;
      queueR.push(r);
      queueC.push(c);
      let head = 0;
      while (head < queueR.length) {
        const cr = queueR[head]!;
        const cc = queueC[head]!;
        head += 1;
        const ci = cr * cols + cc;
        comp.push(ci);
        for (let k = 0; k < 8; k++) {
          const nr = cr + D8_R[k]!;
          const nc = cc + D8_C[k]!;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          const ni = nr * cols + nc;
          if (visited[ni] || !grid.isMisplaced(nr, nc)) continue;
          if (grid.cell(nr, nc)!.beadColorIdx !== color) continue;
          visited[ni] = 1;
          queueR.push(nr);
          queueC.push(nc);
        }
      }
      const sz = comp.length;
      for (let i = 0; i < sz; i++) {
        sizes[comp[i]!] = sz;
      }
    }
  }
  return sizes;
}

/** 统计全盘当前 1 颗孤豆总数（`clusterSize === 1`）。 */
export function countIsolatedFragments(grid: BeadGrid): number {
  const sizes = computeMisplacedClusterSizes(grid);
  let count = 0;
  for (let i = 0; i < sizes.length; i++) {
    if (sizes[i] === 1) count += 1;
  }
  return count;
}

/** 按锚点与期望尺寸计算贴边钳位后的窗口矩形（盘面更小时收缩至盘面）。 */
export function computeAnchoredWindowRect(
  grid: BeadGrid,
  anchorRow: number,
  anchorCol: number,
  winDim: readonly [number, number],
): PowerupWindowRect {
  const rows = grid.rows;
  const cols = grid.cols;
  const winRows = Math.min(rows, Math.max(1, winDim[0]));
  const winCols = Math.min(cols, Math.max(1, winDim[1]));
  const top = Math.max(0, Math.min(rows - winRows, Math.round(anchorRow - (winRows - 1) * 0.5)));
  const left = Math.max(0, Math.min(cols - winCols, Math.round(anchorCol - (winCols - 1) * 0.5)));
  return { row: top, col: left, rows: winRows, cols: winCols };
}

function collectWindowCells(grid: BeadGrid, rect: PowerupWindowRect): AffectedCell[] {
  const cells: AffectedCell[] = [];
  const rEnd = rect.row + rect.rows;
  const cEnd = rect.col + rect.cols;
  for (let r = rect.row; r < rEnd; r++) {
    for (let c = rect.col; c < cEnd; c++) {
      if (grid.isMisplaced(r, c)) cells.push({ row: r, col: c });
    }
  }
  cells.sort((a, b) => {
    const wa = a.row + a.col;
    const wb = b.row + b.col;
    if (wa !== wb) return wa - wb;
    if (a.row !== b.row) return a.row - b.row;
    return a.col - b.col;
  });
  return cells;
}

/**
 * 熨贴片锚定窗口选珠：窗口内所有错位珠按对角波前 `(r + c)` 升序排列（行主序破平）。
 * 非方窗（如 Lv2 `6×7`）自动比较横/竖两种朝向，取错位珠更多者（平票保原朝向）。
 */
export function selectAnchoredWindow(
  grid: BeadGrid,
  anchorRow: number,
  anchorCol: number,
  winDim: readonly [number, number],
): AnchoredWindowResult {
  const rectA = computeAnchoredWindowRect(grid, anchorRow, anchorCol, winDim);
  const cellsA = collectWindowCells(grid, rectA);
  if (winDim[0] !== winDim[1]) {
    const rectB = computeAnchoredWindowRect(grid, anchorRow, anchorCol, [winDim[1], winDim[0]]);
    const cellsB = collectWindowCells(grid, rectB);
    if (cellsB.length > cellsA.length) return { rect: rectB, cells: cellsB };
  }
  return { rect: rectA, cells: cellsA };
}

/**
 * 熨贴片最优锚点搜索（确定性、零 RNG）：扫全盘找错位珠最密集窗口（非方窗扫横/竖双朝向）；
 * 传入 `preferredRegion` 时先搜当前可视区（平票取距视野中心最近），可视区 0 错位才回退全盘。
 */
export function findBestWindowAnchor(
  grid: BeadGrid, winDim: readonly [number, number], focusColor?: number, preferredRegion?: PreferredAnchorRegion,
): BestWindowAnchorResult {
  const rows = grid.rows, cols = grid.cols, [dh, dw] = winDim;
  const shapes: readonly (readonly [number, number])[] = dh === dw ? [[dh, dw]] : [[dh, dw], [dw, dh]];
  const weighted = typeof focusColor === 'number' && focusColor >= 0;
  let bestRect: PowerupWindowRect = computeAnchoredWindowRect(grid, Math.floor(rows * 0.5), Math.floor(cols * 0.5), winDim);
  const scan = (useRegion: boolean): number => {
    let bestScore = -1, bestDist2 = Infinity;
    for (let si = 0; si < shapes.length; si++) {
      const sh = Math.min(rows, Math.max(1, shapes[si]![0])), sw = Math.min(cols, Math.max(1, shapes[si]![1]));
      for (let r0 = 0; r0 + sh <= rows; r0++) {
        const cr = r0 + (sh - 1) * 0.5;
        if (useRegion && preferredRegion && (cr < preferredRegion.rowMin || cr > preferredRegion.rowMax)) continue;
        for (let c0 = 0; c0 + sw <= cols; c0++) {
          const cc = c0 + (sw - 1) * 0.5;
          if (useRegion && preferredRegion && (cc < preferredRegion.colMin || cc > preferredRegion.colMax)) continue;
          let score = 0;
          for (let r = r0; r < r0 + sh; r++) for (let c = c0; c < c0 + sw; c++) {
            if (grid.isMisplaced(r, c)) score += !weighted ? 1 : grid.cell(r, c)!.beadColorIdx === focusColor ? 3 : 2;
          }
          const d2 = preferredRegion ? (cr - preferredRegion.centerRow) ** 2 + (cc - preferredRegion.centerCol) ** 2 : Infinity;
          if (score > bestScore || (preferredRegion && score === bestScore && d2 < bestDist2 - 1e-9)) {
            bestScore = score; bestDist2 = d2; bestRect = { row: r0, col: c0, rows: sh, cols: sw };
          }
        }
      }
    }
    return bestScore;
  };
  if (!preferredRegion || scan(true) <= 0) scan(false);
  const anchorRow = Math.floor(bestRect.row + (bestRect.rows - 1) * 0.5), anchorCol = Math.floor(bestRect.col + (bestRect.cols - 1) * 0.5);
  return { anchorRow, anchorCol, rect: bestRect, cells: collectWindowCells(grid, bestRect) };
}

export function findBestSieveAnchor(
  grid: BeadGrid, count: number, radiusCells: number, preferredRegion?: PreferredAnchorRegion,
): BestSieveAnchorResult {
  const rows = grid.rows, cols = grid.cols, sizes = computeMisplacedClusterSizes(grid), r2 = radiusCells * radiusCells;
  const misR: number[] = [], misC: number[] = [], misFrag: number[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!grid.isMisplaced(r, c)) continue;
    misR.push(r); misC.push(c); misFrag.push(sizes[r * cols + c] === 1 ? 1 : 0);
  }
  let bestR = Math.floor(rows * 0.5), bestC = Math.floor(cols * 0.5);
  const scan = (useRegion: boolean): number => {
    let bestScore = -1, bestDist2 = Infinity;
    for (let i = 0; i < misR.length; i++) {
      const ar = misR[i]!, ac = misC[i]!;
      if (useRegion && preferredRegion && (ar < preferredRegion.rowMin || ar > preferredRegion.rowMax || ac < preferredRegion.colMin || ac > preferredRegion.colMax)) continue;
      let score = 0;
      for (let j = 0; j < misR.length; j++) {
        const dr = misR[j]! - ar, dc = misC[j]! - ac;
        if (dr * dr + dc * dc <= r2) score += misFrag[j]! ? 11 : 1;
      }
      const d2 = preferredRegion ? (ar - preferredRegion.centerRow) ** 2 + (ac - preferredRegion.centerCol) ** 2 : Infinity;
      if (score > bestScore || (preferredRegion && score === bestScore && d2 < bestDist2 - 1e-9)) {
        bestScore = score; bestDist2 = d2; bestR = ar; bestC = ac;
      }
    }
    return bestScore;
  };
  if (!preferredRegion || scan(true) <= 0) scan(false);
  const res = selectLocalIsolatedSieve(grid, bestR, bestC, count, radiusCells);
  return { anchorRow: bestR, anchorCol: bestC, cells: res.cells, radiusCells: res.radiusCells, fragCount: res.fragCount };
}

/**
 * A2 ① 抖豆筛「局部筛圈 + 孤豆优先」确定性选珠。
 * 排序优先级：圈内优先 → 团块尺寸升序（孤豆优先）→ 距锚点距离升序 → 行主序。
 */
export function selectLocalIsolatedSieve(
  grid: BeadGrid,
  anchorRow: number,
  anchorCol: number,
  count: number,
  radiusCells: number,
): LocalSieveResult {
  const rows = grid.rows;
  const cols = grid.cols;
  const sizes = computeMisplacedClusterSizes(grid);
  const r2 = radiusCells * radiusCells;

  interface Candidate {
    row: number;
    col: number;
    inRadius: number;
    clusterSize: number;
    distSq: number;
  }
  const cands: Candidate[] = [];
  let fragCount = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!grid.isMisplaced(r, c)) continue;
      const dr = r - anchorRow;
      const dc = c - anchorCol;
      const distSq = dr * dr + dc * dc;
      const inRadius = distSq <= r2 ? 1 : 0;
      const sz = sizes[r * cols + c]!;
      if (inRadius && sz === 1) fragCount += 1;
      cands.push({ row: r, col: c, inRadius, clusterSize: sz, distSq });
    }
  }

  cands.sort((a, b) => {
    if (a.inRadius !== b.inRadius) return b.inRadius - a.inRadius;
    if (a.clusterSize !== b.clusterSize) return a.clusterSize - b.clusterSize;
    if (a.distSq !== b.distSq) return a.distSq - b.distSq;
    if (a.row !== b.row) return a.row - b.row;
    return a.col - b.col;
  });

  const limit = Math.max(0, Math.min(count, cands.length));
  const cells: AffectedCell[] = [];
  for (let i = 0; i < limit; i++) {
    const item = cands[i]!;
    cells.push({ row: item.row, col: item.col });
  }
  return { cells, radiusCells, fragCount };
}

/** 统计 `(r, c)` 八邻接中珠色等于 `color` 的错位珠数（排除可选格）。 */
function countMisplacedNeighborsOfColor(
  grid: BeadGrid,
  r: number,
  c: number,
  color: number,
  excludeR: number,
  excludeC: number,
): number {
  let n = 0;
  for (let k = 0; k < 8; k++) {
    const nr = r + D8_R[k]!;
    const nc = c + D8_C[k]!;
    if (nr < 0 || nr >= grid.rows || nc < 0 || nc >= grid.cols) continue;
    if (nr === excludeR && nc === excludeC) continue;
    if (!grid.isMisplaced(nr, nc)) continue;
    if (grid.cell(nr, nc)!.beadColorIdx === color) n += 1;
  }
  return n;
}

/**
 * 统计若移走 `(r, c)`（色 `reqColor`），其八邻接中有多少颗同色错位珠会变成无邻孤豆。
 */
function countWouldStrandNeighbors(
  grid: BeadGrid,
  r: number,
  c: number,
  reqColor: number,
  excludeR: number,
  excludeC: number,
): number {
  let stranded = 0;
  for (let k = 0; k < 8; k++) {
    const nr = r + D8_R[k]!;
    const nc = c + D8_C[k]!;
    if (nr < 0 || nr >= grid.rows || nc < 0 || nc >= grid.cols) continue;
    if (nr === excludeR && nc === excludeC) continue;
    if (!grid.isMisplaced(nr, nc) || grid.cell(nr, nc)!.beadColorIdx !== reqColor) continue;
    if (countMisplacedNeighborsOfColor(grid, nr, nc, reqColor, r, c) === 0) {
      stranded += 1;
    }
  }
  return stranded;
}

/**
 * 四级 Pull-In 智能借珠（V2，8-连通与团块口径一致）：为目标格 `(targetRow, targetCol)`
 * 寻找持有所需色 `reqColor` 的最佳错位供珠格（`donor`）。
 * 评分：
 *  - `+1000` 互换双赢（若目标原为错位珠且换去供珠格刚好就位）
 *  - 非互换且换出珠 `m8 > 0`：`+150 + m8 * 30`（并入既有同色簇，不造新孤豆）
 *  - 非互换且换出珠 `m8 === 0`：`-180`（避免把目标错位珠丢进孤立位）
 *  - 供珠格本身是孤豆（`s8 === 0`）：`+80`（顺带消掉既有孤豆）
 *  - 供珠格有同色邻（`s8 > 0`）：`-stranded * 140 - s8 * 5`（防拆成新孤豆 / 少拆整团）
 *  - `-60` 供珠格在 `protectedKeys` 内（`row * 1024 + col`）
 */
export function findSmartPullInDonor(
  grid: BeadGrid,
  targetRow: number,
  targetCol: number,
  protectedKeys?: ReadonlySet<number>,
): SmartDonorResult | null {
  const targetCell = grid.cell(targetRow, targetCol);
  if (!targetCell || targetCell.state === 'locked') return null;
  const reqColor = grid.requiredColor(targetRow, targetCol);
  if (reqColor <= 0) return null;
  if (targetCell.state === 'filled' && targetCell.beadColorIdx === reqColor) return null;
  const targetBead = targetCell.state === 'filled' ? targetCell.beadColorIdx : 0;

  let best: SmartDonorResult | null = null;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (r === targetRow && c === targetCol) continue;
      if (!grid.isMisplaced(r, c)) continue;
      const donorCell = grid.cell(r, c)!;
      if (donorCell.beadColorIdx !== reqColor) continue;

      let score = 0;
      let mutual = false;
      if (targetBead > 0) {
        if (grid.requiredColor(r, c) === targetBead) {
          score += 1000;
          mutual = true;
        } else {
          const m8 = countMisplacedNeighborsOfColor(grid, r, c, targetBead, targetRow, targetCol);
          score += m8 > 0 ? 150 + m8 * 30 : -180;
        }
      }
      const s8 = countMisplacedNeighborsOfColor(grid, r, c, reqColor, targetRow, targetCol);
      if (s8 === 0) {
        score += 80;
      } else {
        const stranded = countWouldStrandNeighbors(grid, r, c, reqColor, targetRow, targetCol);
        score -= stranded * 140 + s8 * 5;
      }
      if (protectedKeys && protectedKeys.has(r * 1024 + c)) {
        score -= 60;
      }

      if (!best || score > best.score || (score === best.score && (r < best.row || (r === best.row && c < best.col)))) {
        best = { row: r, col: c, score, mutual };
      }
    }
  }
  return best;
}

/**
 * 扫豆刷换出珠智能落点：在合法空格候选 `landings` 中挑选最不易制造碎豆的落点。
 *  - `+500` 该空格底色恰等于被换出珠色（一步双归位！）
 *  - `+35 / 邻` 四邻接中同色错位珠数（贴靠同色错位簇）
 *  - 破平：行主序
 */
export function pickSmartEvictLanding(
  grid: BeadGrid,
  landings: readonly AffectedCell[],
  evictedColor: number,
): AffectedCell | null {
  if (landings.length === 0) return null;
  let bestCell: AffectedCell | null = null;
  let bestScore = -1e9;
  for (let i = 0; i < landings.length; i++) {
    const cand = landings[i]!;
    const cell = grid.cell(cand.row, cand.col);
    if (!cell || cell.state !== 'empty') continue;
    let score = 0;
    if (grid.requiredColor(cand.row, cand.col) === evictedColor) {
      score += 500;
    } else {
      score += countMisplacedNeighborsOfColor(grid, cand.row, cand.col, evictedColor, -1, -1) * 35;
    }
    if (!bestCell || score > bestScore || (score === bestScore && (cand.row < bestCell.row || (cand.row === bestCell.row && cand.col < bestCell.col)))) {
      bestScore = score;
      bestCell = cand;
    }
  }
  return bestCell;
}

/** 把 `AffectedCell[]` 编码为保护键集合（`row * 1024 + col`）。 */
export function encodeCellKeys(cells: readonly AffectedCell[]): Set<number> {
  const keys = new Set<number>();
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]!;
    keys.add(c.row * 1024 + c.col);
  }
  return keys;
}
