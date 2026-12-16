/**
 * `[WXG-T-1173 · beads-idle-hint]` 闲置选珠提示**挑选纯函数**（spec §3.1）。
 *
 * 只在闲置时钟越过阈值的那一帧调用一次，结果由调用方（`BeadsGame`）锁存；
 * 之后每帧只按当前镜头重算「谁在带内」（`snapshot-projection` / 箭头腿），
 * ⛔ 禁止因平移重跑本函数。
 *
 * 候选按档取，凑满 3 色即停、同色只留一组（spec §3.1 逐字）：
 *  ① 托盘可放（托盘持有 且 盘面有同色洞；代表 = 该色组首槽，`row/col = -1`）；
 *  ② 拿开能露洞（错位珠**自身可落**：珠色已有同色洞，或与另一颗错位珠构成双色交换环，
 *     `[WXG-T-1318]` 自落位守卫，`onboarding.ts` Step 0 同判据；托盘 `freeCount === 0`
 *     整档跳过；优先「整组颗数 ≤ 空槽数」，次组更小）；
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
 * `[WXG-T-1318]` 档②交换环掩码：`HINT_SWAP_TARGETS[u]` 的 bit `b` = 存在一颗珠色 `b`
 * 的错位珠坐在目标色 `u` 的格上（仅阈值帧预扫填）。珠色 `b` 坐在目标色 `t` 的格上 ⇒
 * 拿开后可互落 ⇔ `HINT_SWAP_TARGETS[b]` 含 `t`。
 */
const HINT_SWAP_TARGETS = new Uint32Array(32);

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

  // 预扫（行主序、零分配）：洞色位图 + 交换环掩码（[WXG-T-1318] 档②自落位守卫用）。
  let emptyMask = 0;
  HINT_SWAP_TARGETS.fill(0);
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void) continue;
      if (cell.state === 'empty' && cell.colorIdx > 0 && cell.colorIdx <= 30) {
        emptyMask |= 1 << cell.colorIdx;
      }
      if (cell.state === 'filled' && cell.beadColorIdx !== cell.colorIdx) {
        const bead = cell.beadColorIdx;
        if (bead >= 1 && bead <= 30 && cell.colorIdx >= 1 && cell.colorIdx <= 30) {
          HINT_SWAP_TARGETS[cell.colorIdx]! |= 1 << bead;
        }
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
          // 自落位候选（[WXG-T-1318]，`onboarding.ts` Step 0 同判据）：珠色已有同色洞，
          // 或存在双色交换对（对方错位珠珠色 = 本格底色，且对方格底色 = 本珠珠色）。
          if (
            (emptyMask & (1 << bead)) === 0
            && (HINT_SWAP_TARGETS[bead]! & (1 << cell.colorIdx)) === 0
          ) continue;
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

/* ─────────────────────────────────────────────────────────────────────
 * [WXG-T-1205 · beads-flow-hint-core] 定位目标挑选纯函数（spec §3.3）。
 * 两个函数体 ⛔ 不 new 数组 / Set / Map（热路径零分配）；结果写调用方复用的 `out` 槽；
 * 色号只接受 `1..30`（与位图口径一致，`1 << n` 不得回绕）；越界一律写无效值返 false。
 */

/** 定位目标类别：同色空格 / 挡路豆 / 盘面错位珠 / 托盘槽。 */
export type LocateTargetKind = 'empty' | 'blocking' | 'board' | 'tray';

/** 一条定位目标（调用方预分配复用槽；写入前无效态 = `-1/-1/-1/0`）。 */
export interface LocateTarget {
  kind: LocateTargetKind;
  row: number;
  col: number;
  /** 盘面目标为 -1；托盘槽目标带槽下标。 */
  slot: number;
  colorIdx: number;
}

/** 写无效值（`-1/-1/-1/0`）并返 false。 */
function writeInvalidTarget(out: LocateTarget): false {
  out.kind = 'empty';
  out.row = -1;
  out.col = -1;
  out.slot = -1;
  out.colorIdx = 0;
  return false;
}

/**
 * 选中态定位目标（spec §3.3）：`activeColorIdx` 同色
 *  ① 优先「带内」空格（`isPickInBand`）中距 `(bandCx, bandCy)` 平方距离最近者；
 *     全部带外 ⇒ 全体匹配空格中取平方距离最近（严格 `<` ⇒ 并列行主序，K-055 同源纪律）；
 *  ② 0 空格 ⇒ 同度量取最近「挡路豆」（他色珠占据该色格）；
 *  ③ 均无 ⇒ false。
 */
export function pickActiveLocateTarget(
  grid: BeadGrid,
  _tray: Tray,
  activeColorIdx: number,
  bandCx: number,
  bandCy: number,
  layout: GridLayout,
  out: LocateTarget,
): boolean {
  if (activeColorIdx < 1 || activeColorIdx > 30) return writeInvalidTarget(out);
  const blocking = writeNearestOfKind(grid, layout, bandCx, bandCy, activeColorIdx, 'empty', out);
  if (blocking !== null) return blocking;
  const hit = writeNearestOfKind(grid, layout, bandCx, bandCy, activeColorIdx, 'blocking', out);
  return hit !== null ? hit : writeInvalidTarget(out);
}

/**
 * 单趟扫描（零分配）：按 `kind` 匹配格，带内命中优先、档内取距带中心平方距离最近
 * （严格 `<` ⇒ 并列行主序）。命中 ⇒ 写 `out` 返 true；档内无候选 ⇒ 返 null（写面不动）。
 */
function writeNearestOfKind(
  grid: BeadGrid,
  layout: GridLayout,
  bandCx: number,
  bandCy: number,
  activeColorIdx: number,
  kind: 'empty' | 'blocking',
  out: LocateTarget,
): boolean | null {
  let inRow = -1;
  let inCol = -1;
  let inD2 = Infinity;
  let outRow = -1;
  let outCol = -1;
  let outD2 = Infinity;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void) continue;
      if (kind === 'empty') {
        if (cell.state !== 'empty' || cell.colorIdx !== activeColorIdx) continue;
      } else if (
        cell.state !== 'filled' ||
        cell.colorIdx !== activeColorIdx ||
        cell.beadColorIdx === activeColorIdx
      ) {
        continue;
      }
      const dx = layout.colCenterX(col) - bandCx;
      const dy = layout.rowCenterY(row) - bandCy;
      const d2 = dx * dx + dy * dy;
      if (isPickInBand(layout, row, col)) {
        if (d2 < inD2) {
          inD2 = d2;
          inRow = row;
          inCol = col;
        }
      } else if (d2 < outD2) {
        outD2 = d2;
        outRow = row;
        outCol = col;
      }
    }
  }
  const row = inRow >= 0 ? inRow : outRow;
  const col = inRow >= 0 ? inCol : outCol;
  if (row < 0) return null;
  out.kind = kind;
  out.row = row;
  out.col = col;
  out.slot = -1;
  out.colorIdx = activeColorIdx;
  return true;
}

/**
 * 全局最优下一步推荐（spec §3.3，供包 2「寻珠指路」钮复用；WXG-T-1205 明确优先级）：
 *  ① 托盘可放（托盘持有且盘面有同色洞；代表 = 该色组首槽，`row/col = -1`）；
 *  ② 盘面已有同色洞可直接填（错位珠珠色 ∈ 洞色位图；行主序首颗，确定性守 L4）；
 *  ③ 拿开能露闭环洞（**仅 `freeCount > 0`**；错位珠底色也被别的错位珠持有，
 *     与 `onboarding.ts` Step 0 同判据；行主序首颗）。
 * `avoidColorMask` 里的颜色能跳则跳；跳后无解才允许复用（与 `pickIdleHints` 同源口径）。
 */
export function pickBestNextHint(
  grid: BeadGrid,
  tray: Tray,
  avoidColorMask: number,
  out: LocateTarget,
): boolean {
  const hit = pickBestNextPass(grid, tray, avoidColorMask, out, true);
  if (hit) return true;
  if (pickBestNextPass(grid, tray, avoidColorMask, out, false)) return true;
  // [T-Fix-01] 两趟均无解 ⇒ 清空复用槽残留（kind 'empty' + -1/-1/-1/0），防调用方读到旧值。
  return writeInvalidTarget(out);
}

function pickBestNextPass(
  grid: BeadGrid,
  tray: Tray,
  avoidColorMask: number,
  out: LocateTarget,
  strictAvoid: boolean,
): boolean {
  const usable = (c: number): boolean =>
    c >= 1 && c <= 30 && !(strictAvoid && (avoidColorMask & (1 << c)) !== 0);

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

  // ① 托盘可放：代表 = 该色组首槽。
  for (let i = 0; i < tray.capacity; i++) {
    const slot = tray.slot(i);
    if (!slot || slot.state === 'free') continue;
    const c = slot.colorIdx;
    if (!usable(c) || (emptyMask & (1 << c)) === 0) continue;
    out.kind = 'tray';
    out.row = -1;
    out.col = -1;
    out.slot = i;
    out.colorIdx = c;
    return true;
  }

  // ②③ 盘面错位珠：行主序首颗候选（确定性；不做「最近」声明 ⇒ 不涉 K-055 重排）。
  // [T-Fix-01] 档② 优先级高于档③：命中档②立即写入 `out` 返回；档③命中**只记标量不早退**
  //（同循环早退会因行主序把靠前的档③误排到档②之前 ⇒ 优先级倒挂），全盘无档②再返回档③。
  const freeCount = tray.freeCount;
  let t3Row = -1;
  let t3Col = -1;
  let t3Color = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.cell(row, col);
      if (!cell || cell.void || cell.state !== 'filled') continue;
      const bead = cell.beadColorIdx;
      if (bead === cell.colorIdx || !usable(bead)) continue;
      if (cell.colorIdx < 1 || cell.colorIdx > 30) continue;
      // ② 盘面已有同色洞可直接填 ⇒ 立即胜出。
      if ((emptyMask & (1 << bead)) !== 0) {
        out.kind = 'board';
        out.row = row;
        out.col = col;
        out.slot = -1;
        out.colorIdx = bead;
        return true;
      }
      // ③ 拿开能露闭环洞（仅托盘有空槽可接）：只记行主序首个，不让位档②。
      if (freeCount > 0 && t3Row < 0 && (misplacedBeadMask & (1 << cell.colorIdx)) !== 0) {
        t3Row = row;
        t3Col = col;
        t3Color = bead;
      }
    }
  }
  if (t3Row >= 0) {
    out.kind = 'board';
    out.row = t3Row;
    out.col = t3Col;
    out.slot = -1;
    out.colorIdx = t3Color;
    return true;
  }
  return false;
}
