/**
 * flight-choreography.ts — 道具珠子交换去重与波浪/顺序飞行编排（纯算法，L2/L3/L4 合规）。
 *
 * 解决痛点：
 *  1. 链式交换（A→B→C）产生多条重复/撞格飞豆 ⇒ `BeadOriginTracker` 只保留每颗珠子的
 *     唯一终态位移 `(fromRow, fromCol) → (toRow, toCol, colorIdx)`。
 *  2. 烫熨窗口此前仅 `'wave'` 原地变色 ⇒ `dispatchIronWaveFlights` 按 4 道对角波浪发射真实
 *     双向交换飞行，互换对共享同一 `delayMs` 同步错车。
 *  3. 抖豆筛三次方扎堆混乱 ⇒ `dispatchSieveOrderedFlights` 按目标序线性错峰发射，每对同步起飞。
 */
import {
  FLIGHT_POOL_MAX,
  POWERUP_IRON_FLIGHT_MS,
  POWERUP_IRON_WAVE_GAP_MS,
  POWERUP_SIEVE_FLIGHT_MS,
  POWERUP_SIEVE_PAIR_GAP_MS,
  POWERUP_STAGGER_MAX_MS,
} from '../../../config/tuning/motion-flight.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { PowerupWindowRect } from '../../../systems/powerups.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';

export interface BeadDisplacement {
  readonly fromRow: number;
  readonly fromCol: number;
  readonly toRow: number;
  readonly toCol: number;
  readonly colorIdx: number;
}

/** 追踪一次批量 Pull-In 中每颗珠子的原始出生格（合并链式交换，确保零重影零撞格）。 */
export class BeadOriginTracker {
  private readonly _rows: number;
  private readonly _cols: number;
  private readonly _origin: Int32Array;

  constructor(grid: BeadGrid) {
    this._rows = grid.rows;
    this._cols = grid.cols;
    const total = this._rows * this._cols;
    this._origin = new Int32Array(total);
    for (let r = 0; r < this._rows; r++) {
      for (let c = 0; c < this._cols; c++) {
        const cell = grid.cell(r, c);
        const idx = r * this._cols + c;
        this._origin[idx] = cell && cell.state === 'filled' ? idx : -1;
      }
    }
  }

  recordSwap(r1: number, c1: number, r2: number, c2: number): void {
    const i1 = r1 * this._cols + c1;
    const i2 = r2 * this._cols + c2;
    const tmp = this._origin[i1]!;
    this._origin[i1] = this._origin[i2]!;
    this._origin[i2] = tmp;
  }

  recordMove(fromR: number, fromC: number, toR: number, toC: number): void {
    const iFrom = fromR * this._cols + fromC;
    const iTo = toR * this._cols + toC;
    this._origin[iTo] = this._origin[iFrom]!;
    this._origin[iFrom] = -1;
  }

  extractDisplacements(grid: BeadGrid): BeadDisplacement[] {
    const out: BeadDisplacement[] = [];
    for (let r = 0; r < this._rows; r++) {
      for (let c = 0; c < this._cols; c++) {
        const dst = r * this._cols + c;
        const src = this._origin[dst]!;
        if (src < 0 || src === dst) continue;
        const cell = grid.cell(r, c);
        if (!cell || cell.state !== 'filled') continue;
        out.push({
          fromRow: Math.floor(src / this._cols),
          fromCol: src % this._cols,
          toRow: r,
          toCol: c,
          colorIdx: cell.beadColorIdx,
        });
      }
    }
    return out;
  }
}

/** 构造双向互换搭档索引表（`partner[i] = j` 表示 `i.from == j.to && i.to == j.from`）。 */
function buildSwapPartners(list: readonly BeadDisplacement[]): Int32Array {
  const n = list.length;
  const partner = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (partner[i]! >= 0) continue;
    const a = list[i]!;
    for (let j = i + 1; j < n; j++) {
      if (partner[j]! >= 0) continue;
      const b = list[j]!;
      if (a.fromRow === b.toRow && a.fromCol === b.toCol && a.toRow === b.fromRow && a.toCol === b.fromCol) {
        partner[i] = j;
        partner[j] = i;
        break;
      }
    }
  }
  return partner;
}

function inRect(r: number, c: number, rect: PowerupWindowRect): boolean {
  return r >= rect.row && r < rect.row + rect.rows && c >= rect.col && c < rect.col + rect.cols;
}

/** 熨贴片：4 道对角波浪发射真实交换飞行；互换对共享同一 `delayMs` 同步错车。 */
export function dispatchIronWaveFlights(
  host: PowerupCoordinatorHost,
  displacements: readonly BeadDisplacement[],
  rect: PowerupWindowRect,
  baseDelayMs: number,
): number {
  const n = displacements.length;
  if (n === 0) return 0;
  const partner = buildSwapPartners(displacements);
  let minD = 1e9;
  let maxD = -1e9;
  for (let i = 0; i < n; i++) {
    const d = displacements[i]!.toRow + displacements[i]!.toCol;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  }
  const span = Math.max(1, maxD - minD + 1);
  const visited = new Uint8Array(n);
  let pushed = 0;
  for (let i = 0; i < n && pushed < FLIGHT_POOL_MAX; i++) {
    if (visited[i]) continue;
    const a = displacements[i]!;
    const j = partner[i]!;
    visited[i] = 1;
    const diagA = a.toRow + a.toCol;
    const diagB = j >= 0 ? displacements[j]!.toRow + displacements[j]!.toCol : diagA;
    const band = Math.min(3, Math.floor(((Math.min(diagA, diagB)) - minD) * 4 / span));
    const micro = (pushed % 4) * 6;
    const delayMs = baseDelayMs + band * POWERUP_IRON_WAVE_GAP_MS + micro;
    const aIn = inRect(a.toRow, a.toCol, rect);
    if (host.fx.pushBoardToBoard(
      a.fromRow, a.fromCol, a.toRow, a.toCol, a.colorIdx,
      pushed, n, 0, !aIn, POWERUP_IRON_FLIGHT_MS, delayMs,
    )) pushed += 1;
    if (j >= 0 && pushed < FLIGHT_POOL_MAX) {
      visited[j] = 1;
      const b = displacements[j]!;
      const bIn = inRect(b.toRow, b.toCol, rect);
      if (host.fx.pushBoardToBoard(
        b.fromRow, b.fromCol, b.toRow, b.toCol, b.colorIdx,
        pushed, n, 0, !bIn, POWERUP_IRON_FLIGHT_MS, delayMs,
      )) pushed += 1;
    }
  }
  return pushed;
}

/** 抖豆筛：按目标序线性错峰发射，互换对共享同一 `delayMs` 清晰同步交换。 */
export function dispatchSieveOrderedFlights(
  host: PowerupCoordinatorHost,
  displacements: readonly BeadDisplacement[],
  targetKeys: ReadonlySet<number>,
  baseDelayMs: number,
): number {
  const n = displacements.length;
  if (n === 0) return 0;
  const partner = buildSwapPartners(displacements);
  const visited = new Uint8Array(n);
  let pushed = 0;
  let pairIdx = 0;
  for (let i = 0; i < n && pushed < FLIGHT_POOL_MAX; i++) {
    if (visited[i]) continue;
    const a = displacements[i]!;
    const j = partner[i]!;
    visited[i] = 1;
    const delayMs = baseDelayMs + Math.min(POWERUP_STAGGER_MAX_MS, pairIdx * POWERUP_SIEVE_PAIR_GAP_MS);
    pairIdx += 1;
    const aIn = targetKeys.has(a.toRow * 1024 + a.toCol);
    if (host.fx.pushBoardToBoard(
      a.fromRow, a.fromCol, a.toRow, a.toCol, a.colorIdx,
      pushed, n, 0, !aIn, POWERUP_SIEVE_FLIGHT_MS, delayMs,
    )) pushed += 1;
    if (j >= 0 && pushed < FLIGHT_POOL_MAX) {
      visited[j] = 1;
      const b = displacements[j]!;
      const bIn = targetKeys.has(b.toRow * 1024 + b.toCol);
      if (host.fx.pushBoardToBoard(
        b.fromRow, b.fromCol, b.toRow, b.toCol, b.colorIdx,
        pushed, n, 0, !bIn, POWERUP_SIEVE_FLIGHT_MS, delayMs,
      )) pushed += 1;
    }
  }
  return pushed;
}
