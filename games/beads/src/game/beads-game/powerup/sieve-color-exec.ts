/**
 * sieve-color-exec.ts — 挑色盘（`randomRestore`）A+C 全盘按色收孤豆执行切片。
 *
 * 规则：
 *  - 阶段 A：优先从盘面错位处拉回该色豆（孤豆/孤立目标位优先，经 `BeadOriginTracker` 合并链式位移）；
 *  - 阶段 B：仅当盘面错位该色豆不足且托盘存有该色豆时，顺手从托盘补取同色豆填补正位置
 *    （被异色占住时先 `pickSmartEvictLanding` 找非目标空格换出，严格守 `BeadConservation`）；
 *  - 落定后先武装正位置珠面 45° 光栅，再隔 `SIEVE_RASTER_POST_GAP_MS` 释放整色齐整 `colorWave`。
 *
 * 零循环依赖：由 `smart-exec.ts` 注入 `authorize / finalize / emitSweep`。
 */
import {
  POWERUP_BUY_DENIED_HINT,
  RANDOM_RESTORE_COUNTS,
  type PowerupLevel,
} from '../../../config/tuning/gameplay-powerups.js';
import { PANEL_IN_MS } from '../../../config/tuning/menu-clear.js';
import {
  FLIGHT_POOL_MAX,
  POWERUP_BRUSH_EVICT_MS,
  POWERUP_SIEVE_FLIGHT_MS,
  POWERUP_SIEVE_PAIR_GAP_MS,
  POWERUP_STAGGER_MAX_MS,
} from '../../../config/tuning/motion-flight.js';
import { SOLVER_HINT_MS } from '../../../config/tuning/motion-solver.js';
import {
  countTrayColors,
  isColorFullyRestored,
  planColorSieveTargets,
  rankSieveColors,
} from '../../../systems/powerup-color-sieve.js';
import {
  encodeCellKeys,
  findSmartPullInDonor,
  pickSmartEvictLanding,
} from '../../../systems/powerup-smart-solver.js';
import type { AffectedCell } from '../../../systems/powerups.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';
import { BeadOriginTracker, dispatchSieveOrderedFlights } from './flight-choreography.js';

export type SieveSpendSource = 'inventory' | 'free' | 'sandbox' | 'purchase' | 'ad';

export interface ColorSieveExecDeps {
  authorizeDirect(host: PowerupCoordinatorHost, type: 'randomRestore'): SieveSpendSource | null;
  finalizeSpend(
    host: PowerupCoordinatorHost,
    type: 'randomRestore',
    source: SieveSpendSource,
    level: PowerupLevel,
    anchorRow: number,
    anchorCol: number,
    anchorSlot: number,
  ): void;
  emitSweepVfx(
    host: PowerupCoordinatorHost,
    type: 'randomRestore',
    opts: {
      readonly anchorRow: number;
      readonly anchorCol: number;
      readonly beadCount: number;
      readonly level?: PowerupLevel;
      readonly radiusCells?: number;
    },
  ): void;
}

/** 从托盘找最靠右持有 `colorIdx` 的槽位（逆序取槽减少位移）。 */
function findRightmostTraySlot(host: PowerupCoordinatorHost, colorIdx: number): number {
  const tray = host.tray;
  for (let slot = tray.capacity - 1; slot >= 0; slot--) {
    const s = tray.slot(slot);
    if (s && s.state !== 'free' && s.colorIdx === colorIdx) return slot;
  }
  return -1;
}

/** 执行挑色盘 A+C 全盘按色归位（盘面优先，不足时顺补托盘同色豆）。 */
export function executeColorSieve(
  host: PowerupCoordinatorHost,
  preferredColorIdx: number,
  level: PowerupLevel,
  deps: ColorSieveExecDeps,
  preauthorizedSource?: 'purchase' | 'ad',
): boolean {
  const grid = host.grid;
  const tray = host.tray;
  const quota = RANDOM_RESTORE_COUNTS[level];
  const trayCounts = countTrayColors(tray);

  let colorIdx = preferredColorIdx;
  if (colorIdx <= 0) {
    const ranked = rankSieveColors(grid, quota, trayCounts);
    if (ranked.length === 0) return false;
    colorIdx = ranked[0]!.colorIdx;
  }

  const plan = planColorSieveTargets(grid, colorIdx, quota);
  const targets = plan.targets;
  if (targets.length === 0) return false;

  // 先确认确实存在至少 1 颗可补源（盘面错位同色或托盘同色），防止空扣费。
  let boardHasColor = false;
  for (let r = 0; r < grid.rows && !boardHasColor; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (grid.isMisplaced(r, c) && grid.cell(r, c)!.beadColorIdx === colorIdx) {
        boardHasColor = true;
        break;
      }
    }
  }
  const trayHasColor = (trayCounts[colorIdx] ?? 0) > 0;
  if (!boardHasColor && !trayHasColor) return false;

  const source: SieveSpendSource | null = preauthorizedSource ?? deps.authorizeDirect(host, 'randomRestore');
  if (!source) {
    if (!host.powerups.canPurchase('randomRestore')) {
      host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    host.clearHint();
    host.setPendingBuy('randomRestore');
    host.openBuyConfirmModal(host.reduceMotion ? 0 : PANEL_IN_MS);
    return false;
  }

  host.clearHint();
  host.fx.powerupVfx.clearSwapArcs();
  host.fx.beginPlaceBatch();
  const protectedKeys = encodeCellKeys(targets);
  const baseDelayMs = host.reduceMotion ? 0 : SOLVER_HINT_MS;
  const tracker = new BeadOriginTracker(grid);

  const restoredTargets: AffectedCell[] = [];
  const emittedPlacements: Array<{ row: number; col: number; colorIdx: number }> = [];
  const trayFallbackTargets: AffectedCell[] = [];

  // 阶段 A：优先从盘面错位处拉回该色豆。
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]!;
    const cell = grid.cell(t.row, t.col);
    if (!cell || cell.state === 'locked') continue;
    if (cell.state === 'filled' && cell.beadColorIdx === colorIdx) continue;
    const donor = findSmartPullInDonor(grid, t.row, t.col, protectedKeys);
    if (!donor) {
      trayFallbackTargets.push(t);
      continue;
    }
    const donorBead = grid.cell(donor.row, donor.col)!.beadColorIdx;
    host.conservation.mark();
    if (cell.state === 'empty') {
      grid.retrieve(donor.row, donor.col);
      grid.fill(t.row, t.col, donorBead);
      tracker.recordMove(donor.row, donor.col, t.row, t.col);
      host.setClockArmed();
      host.fx.powerupVfx.pushSwapArc(donor.row, donor.col, t.row, t.col, donorBead);
      emittedPlacements.push({ row: t.row, col: t.col, colorIdx: donorBead });
    } else {
      const targetBead = cell.beadColorIdx;
      grid.setBead(t.row, t.col, donorBead);
      grid.setBead(donor.row, donor.col, targetBead);
      tracker.recordSwap(donor.row, donor.col, t.row, t.col);
      host.setClockArmed();
      host.fx.powerupVfx.pushSwapArc(donor.row, donor.col, t.row, t.col, donorBead);
      emittedPlacements.push({ row: t.row, col: t.col, colorIdx: donorBead });
      emittedPlacements.push({ row: donor.row, col: donor.col, colorIdx: targetBead });
    }
    host.conservation.check('color sieve pull-in');
    restoredTargets.push({ row: t.row, col: t.col });
  }

  // 阶段 B：盘面错位该色豆不足时，顺手从托盘补取同色豆填补正位置。
  interface TrayFillFlight {
    slot: number;
    toRow: number;
    toCol: number;
    evictRow: number;
    evictCol: number;
    evicted: number;
  }
  const trayFlights: TrayFillFlight[] = [];
  if (trayFallbackTargets.length > 0 && findRightmostTraySlot(host, colorIdx) >= 0) {
    const freeEmpties: AffectedCell[] = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c)!;
        if (cell.void || cell.state !== 'empty') continue;
        if (protectedKeys.has(r * 1024 + c)) continue;
        freeEmpties.push({ row: r, col: c });
      }
    }
    const takeEmptyIdx = (r: number, c: number): number => {
      for (let i = 0; i < freeEmpties.length; i++) {
        if (freeEmpties[i]!.row === r && freeEmpties[i]!.col === c) return i;
      }
      return -1;
    };
    for (let i = 0; i < trayFallbackTargets.length; i++) {
      const t = trayFallbackTargets[i]!;
      const cell = grid.cell(t.row, t.col);
      if (!cell || cell.state === 'locked') continue;
      if (cell.state === 'filled' && cell.beadColorIdx === colorIdx) continue;
      const slot = findRightmostTraySlot(host, colorIdx);
      if (slot < 0) break;
      host.conservation.mark();
      if (cell.state === 'empty') {
        if (!grid.fill(t.row, t.col, colorIdx)) continue;
        if (tray.takeBead(slot)) host.fx.shiftTrayFlightTargets(slot, -1);
        host.setClockArmed();
        host.conservation.check('color sieve tray fill');
        trayFlights.push({ slot, toRow: t.row, toCol: t.col, evictRow: -1, evictCol: -1, evicted: 0 });
        emittedPlacements.push({ row: t.row, col: t.col, colorIdx });
        restoredTargets.push({ row: t.row, col: t.col });
      } else {
        const evicted = cell.beadColorIdx;
        const evict = pickSmartEvictLanding(grid, freeEmpties, evicted);
        if (!evict) continue;
        const ei = takeEmptyIdx(evict.row, evict.col);
        if (ei >= 0) freeEmpties.splice(ei, 1);
        if (!grid.fill(evict.row, evict.col, evicted)) continue;
        grid.setBead(t.row, t.col, colorIdx);
        if (tray.takeBead(slot)) host.fx.shiftTrayFlightTargets(slot, -1);
        host.setClockArmed();
        host.conservation.check('color sieve tray swap-fill');
        trayFlights.push({ slot, toRow: t.row, toCol: t.col, evictRow: evict.row, evictCol: evict.col, evicted });
        emittedPlacements.push({ row: t.row, col: t.col, colorIdx });
        emittedPlacements.push({ row: evict.row, col: evict.col, colorIdx: evicted });
        restoredTargets.push({ row: t.row, col: t.col });
      }
    }
  }

  const fixed = restoredTargets.length;
  if (fixed === 0) return false;

  // 飞行编排：先盘面错位珠帘，再托盘顺补飞珠（腾坑短跳先行）。
  const displacements = tracker.extractDisplacements(grid);
  let pushed = dispatchSieveOrderedFlights(host, displacements, protectedKeys, baseDelayMs);
  for (let i = 0; i < trayFlights.length && pushed < FLIGHT_POOL_MAX; i++) {
    const tf = trayFlights[i]!;
    if (tf.evictRow >= 0) {
      host.fx.pushBoardToBoard(
        tf.toRow, tf.toCol, tf.evictRow, tf.evictCol, tf.evicted,
        pushed, Math.max(1, fixed), 0, true, POWERUP_BRUSH_EVICT_MS, baseDelayMs + i * 24,
      );
      pushed += 1;
    }
  }
  const trayDelayBase = baseDelayMs + Math.min(POWERUP_STAGGER_MAX_MS, Math.max(0, displacements.length) * 18);
  for (let i = 0; i < trayFlights.length && pushed < FLIGHT_POOL_MAX; i++) {
    const tf = trayFlights[i]!;
    const delayMs = trayDelayBase + Math.min(POWERUP_STAGGER_MAX_MS, i * POWERUP_SIEVE_PAIR_GAP_MS);
    if (host.fx.pushTrayToBoard(tf.slot, tf.toRow, tf.toCol, colorIdx, i, trayFlights.length, 0, POWERUP_SIEVE_FLIGHT_MS, delayMs)) {
      pushed += 1;
    }
  }

  // 武装正位置珠面 45° 光栅（必须在 emit('bead:placed') 之前，确保整色齐整波被光栅+180ms 间隔拦住）。
  host.fx.powerupVfx.armSieveRaster(restoredTargets, colorIdx, host.reduceMotion);

  // 飞行入池后再发 bead:placed（避免 t=0 抢播单发音效，同时让系统自动排队整色齐整波）。
  for (let i = 0; i < emittedPlacements.length; i++) {
    host.emit('bead:placed', emittedPlacements[i]!);
  }

  if (host.armVisualSolverFx) {
    const landCells: AffectedCell[] = [];
    const landSteps: number[] = [];
    for (let i = 0; i < fixed; i++) {
      landCells.push(restoredTargets[i]!);
      landSteps.push(2);
    }
    host.armVisualSolverFx(restoredTargets, landCells, landSteps, 'randomRestore');
  }

  // 质心锚点（供 GPU VFX 与统计记录）。
  let rowSum = 0;
  let colSum = 0;
  for (let i = 0; i < fixed; i++) {
    rowSum += restoredTargets[i]!.row;
    colSum += restoredTargets[i]!.col;
  }
  const anchorRow = Math.round(rowSum / fixed);
  const anchorCol = Math.round(colSum / fixed);
  const colorFinished = isColorFullyRestored(grid, colorIdx);

  host.emit('powerup:used', { type: 'randomRestore', affectedCells: restoredTargets, effectiveLevel: level });
  host.fx.startSweep();
  host.fx.powerupVfx.setSievePreview(anchorRow, anchorCol, 0);
  host.fx.startPowerupFx('randomRestore');
  host.fx.powerupVfx.startPlaque(
    colorFinished ? `挑色盘 · 整色齐整 ${fixed} 颗` : `挑色盘 · 归位 ${fixed} 颗`,
    'randomRestore',
  );
  deps.emitSweepVfx(host, 'randomRestore', { anchorRow, anchorCol, beadCount: fixed, level, radiusCells: 0 });
  deps.finalizeSpend(host, 'randomRestore', source, level, anchorRow, anchorCol, colorIdx);
  if (grid.isComplete()) {
    if (host.mode === 'sprint') host.completeStage();
    else host.transitionToClear();
  }
  return true;
}
