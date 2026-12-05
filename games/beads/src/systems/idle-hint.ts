/**
 * `[WXG-T-1173 · beads-idle-hint]` 闲置选珠提示**挑选纯函数**（spec §3.1）。
 *
 * 只在闲置时钟越过阈值的那一帧调用一次，结果由调用方（`BeadsGame`）锁存；
 * 之后每帧只按当前镜头重算「谁在带内」（`snapshot-projection` / 箭头腿），
 * ⛔ 禁止因平移重跑本函数。
 *
 * 候选按档取，凑满 3 色即停、同色只留一组（spec §3.1 逐字）：
 *  ① 托盘可放（托盘持有 且 盘面有同色洞；代表 = 该色组首槽，`row/col = -1`）；
 *  ② 拿开能露洞（错位珠底色也被别的错位珠持有，`onboarding.ts` Step 0 闭环候选
 *     同一判据；托盘 `freeCount === 0` 整档跳过；优先「整组颗数 ≤ 空槽数」，次组更小）；
 *  ③ 盘上同色洞可直接填（错位珠颜色已在洞色位图；代表珠规则同 ②）。
 *
 * 代表珠（②③档）= 组内格心离带中心 `(DESIGN_W/2, (yMin+yMax)/2)` 最近的一颗
 * （距离平方、平局行主序）。⛔ 不得把 `collectMisplacedGroup` 返回数组第 0 颗当
 * 「最近」——它是行主序（K-055）。
 *
 * 热路径纪律：写入调用方复用的 `out` 槽；色统计走模块级 `Int16Array(32)`；
 * 本函数体内 ⛔ 不 new 数组 / Set / Map（`collectMisplacedGroup` 是既有入口，
 * 仅阈值帧每候选色调一次，ponytail: 升级路径 = 需要时再给它加 out 参数）。
 * 色号只接受 `1..30`（与现有位图一致，`1 << n` 不得回绕）；越界一律忽略。
 */
import { collectMisplacedGroup, type BeadGrid } from '../entities/grid.js';
import type { Tray } from '../entities/tray.js';
import {
  DESIGN_W,
  IDLE_HINT_MAX_COLORS,
  PUZZLE_BAND,
  gridLayoutFor,
  type GridLayout,
} from '../config/tuning.js';

/** 一条提示：盘面珠（`slot = -1`，带 `row/col`）或托盘代表（`row/col = -1`，带 `slot`）。 */
export interface IdleHintPick {
  row: number;
  col: number;
  /** 托盘槽下标；盘面珠为 -1。 */
  slot: number;
  colorIdx: number;
}

/** 档②择优用的色颗数缓存：各珠色（1..30）「行主序首组」的连通组颗数（`-1` = 本帧未算；仅阈值帧填）。 */
const TIER2_GROUP_SIZE = new Int16Array(32);

/**
 * 选定 1–3 组写入 `out`（长度 `IDLE_HINT_MAX_COLORS` 的复用槽），返回写入个数 `0..3`。
 * `avoidColorMask` 里的颜色能跳则跳；跳后不足 1 组才允许复用（spec §3.1）。
 */
export function pickIdleHints(
  grid: BeadGrid,
  tray: Tray,
  avoidColorMask: number,
  out: IdleHintPick[],
): number {
  let n = pickPass(grid, tray, avoidColorMask, out, true);
  if (n === 0) n = pickPass(grid, tray, avoidColorMask, out, false);
  return n;
}

function pickPass(
  grid: BeadGrid,
  tray: Tray,
  avoidColorMask: number,
  out: IdleHintPick[],
  strictAvoid: boolean,
): number {
  const max = Math.min(IDLE_HINT_MAX_COLORS, out.length);
  let n = 0;
  let usedMask = 0;

  // 预扫（行主序、零分配）：洞色位图 + 错位珠色位图。
  let emptyMask = 0;
  let misplacedBeadMask = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void) continue;
      if (cell.state === 'empty' && cell.colorIdx > 0 && cell.colorIdx <= 30) {
        emptyMask |= 1 << cell.colorIdx;
      }
      if (cell.state === 'filled' && cell.beadColorIdx !== cell.colorIdx) {
        const bead = cell.beadColorIdx;
        if (bead >= 1 && bead <= 30) misplacedBeadMask |= 1 << bead;
      }
    }
  }
  const usable = (c: number): boolean =>
    c >= 1 && c <= 30 && (usedMask & (1 << c)) === 0
    && !(strictAvoid && (avoidColorMask & (1 << c)) !== 0);

  // ── 档①：托盘可放。代表 = 该色组首槽（紧凑不变式 ⇒ 色块首现槽）。
  for (let i = 0; i < tray.capacity && n < max; i++) {
    const slot = tray.slot(i);
    if (!slot || slot.state === 'free') continue;
    const c = slot.colorIdx;
    if (!usable(c) || (emptyMask & (1 << c)) === 0) continue;
    usedMask |= 1 << c;
    const pick = out[n]!;
    pick.row = -1;
    pick.col = -1;
    pick.slot = i;
    pick.colorIdx = c;
    n++;
  }

  // ── 档②③：盘面错位组。带中心（默认帧布局，格心带内外由投影逐帧按镜头重算）。
  const bandCx = DESIGN_W / 2;
  const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
  const freeCount = tray.freeCount;

  // 档②（拿开露洞）：跨色择优 = 优先整组 ≤ 空槽数、次组更小、再行主序首格。
  // 同色只留一组 ⇒ 每色只在行主序首候选格成组一次（颗数进模块级缓存）；
  // 逐轮择优至凑满 / 无候选。ponytail: 阈值帧 O(colors × cells)，profiling 说要再收一趟单遍。
  if (freeCount > 0) {
    TIER2_GROUP_SIZE.fill(-1);
    while (n < max) {
      let bestRow = -1;
      let bestCol = -1;
      let bestColor = 0;
      let bestFits = false;
      let bestCount = 0;
      for (let row = 0; row < grid.rows; row++) {
        for (let col = 0; col < grid.cols; col++) {
          const cell = grid.cell(row, col);
          if (!cell || cell.void || cell.state !== 'filled') continue;
          const bead = cell.beadColorIdx;
          if (bead === cell.colorIdx || !usable(bead)) continue;
          if (cell.colorIdx < 1 || cell.colorIdx > 30) continue;
          // 闭环候选 = 底色也被别的错位珠持有（`onboarding.ts` Step 0 同判据）。
          if ((misplacedBeadMask & (1 << cell.colorIdx)) === 0) continue;
          if ((TIER2_GROUP_SIZE[bead] ?? -1) < 0) {
            TIER2_GROUP_SIZE[bead] = collectMisplacedGroup(grid, row, col).length;
          }
          const count = TIER2_GROUP_SIZE[bead]!;
          const fits = count <= freeCount;
          if (
            bestRow < 0
            || (fits && !bestFits)
            || (fits === bestFits && count < bestCount)
          ) {
            bestRow = row;
            bestCol = col;
            bestColor = bead;
            bestFits = fits;
            bestCount = count;
          }
        }
      }
      if (bestRow < 0) break;
      writeBoardPick(grid, out, n++, bestRow, bestCol, bestColor, bandCx, bandCy);
      usedMask |= 1 << bestColor;
    }
  }

  // 档③（盘上已有同色洞、可直接填）：行主序首颗候选色，代表珠规则同档②。
  for (let row = 0; row < grid.rows && n < max; row++) {
    for (let col = 0; col < grid.cols && n < max; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void || cell.state !== 'filled') continue;
      const bead = cell.beadColorIdx;
      if (bead === cell.colorIdx || !usable(bead)) continue;
      if ((emptyMask & (1 << bead)) === 0) continue;
      writeBoardPick(grid, out, n, row, col, bead, bandCx, bandCy);
      usedMask |= 1 << bead;
      n++;
    }
  }
  return n;
}

/**
 * 格心「在带」判据（spec §3.6 逐字）：x 在 `0..DESIGN_W` 且 y 在 `PUZZLE_BAND`。
 * 投影逐帧写环与箭头腿共用同一式（⛔ 不得改成整屏高；TRAY/HUD 带天然不算在带）。
 */
export function isPickInBand(layout: GridLayout, row: number, col: number): boolean {
  const cx = layout.colCenterX(col);
  const cy = layout.rowCenterY(row);
  return cx >= 0 && cx <= DESIGN_W && cy >= PUZZLE_BAND.yMin && cy <= PUZZLE_BAND.yMax;
}

/**
 * 写一条盘面 pick：代表珠 = 组内格心离带中心最近者（距离平方、平局行主序，K-055）。
 * 组成员来自 `collectMisplacedGroup`（已按行主序排序 ⇒ 严格 `<` 自然保留平局首颗）。
 */
function writeBoardPick(
  grid: BeadGrid,
  out: IdleHintPick[],
  at: number,
  row: number,
  col: number,
  colorIdx: number,
  bandCx: number,
  bandCy: number,
): void {
  const layout = gridLayoutFor(grid.cols, grid.rows);
  const group = collectMisplacedGroup(grid, row, col);
  let repRow = row;
  let repCol = col;
  let bestD = Infinity;
  for (let i = 0; i < group.length; i++) {
    const m = group[i]!;
    const dx = layout.colCenterX(m.col) - bandCx;
    const dy = layout.rowCenterY(m.row) - bandCy;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      repRow = m.row;
      repCol = m.col;
    }
  }
  const pick = out[at]!;
  pick.row = repRow;
  pick.col = repCol;
  pick.slot = -1;
  pick.colorIdx = colorIdx;
}
