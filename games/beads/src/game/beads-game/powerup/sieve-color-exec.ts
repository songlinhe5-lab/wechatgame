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
  powerupStaggerDelayMs,
} from '../../../config/tuning/motion-flight.js';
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
import { BeadOriginTracker } from './flight-choreography.js';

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

  // 飞行编排（v9 收束混沌云 + 顺序吐出 + 76% 撞球弹开）：
  // ① 收集：只把目标色散豆吸进中央混沌云（异色挡路豆原地留守）；
  // ② 翻滚：云团沸腾 360ms；
  // ③ 顺序吐出：从上到下/从左到右逐颗飞入正位；落点原有异色豆在 76% 进度时缩至 0.82x 低快静音弹开。
  const displacements = tracker.extractDisplacements(grid);
  const funnelSources: { kind: 0 | 1; a: number; b: number }[] = [];
  const ejectTargets: AffectedCell[] = [];
  const bumpByTargetKey = new Map<number, { fromRow: number; fromCol: number; toRow: number; toCol: number; colorIdx: number }>();
  let rowSum = 0;
  let colSum = 0;
  for (let i = 0; i < displacements.length; i++) {
    const d = displacements[i]!;
    const dstKey = d.toRow * 1024 + d.toCol;
    const srcKey = d.fromRow * 1024 + d.fromCol;
    if (protectedKeys.has(dstKey)) {
      funnelSources.push({ kind: 0, a: d.fromRow, b: d.fromCol });
      ejectTargets.push({ row: d.toRow, col: d.toCol });
      rowSum += d.toRow;
      colSum += d.toCol;
    } else if (protectedKeys.has(srcKey)) {
      bumpByTargetKey.set(srcKey, { fromRow: d.fromRow, fromCol: d.fromCol, toRow: d.toRow, toCol: d.toCol, colorIdx: d.colorIdx });
    }
  }
  for (let i = 0; i < trayFlights.length; i++) {
    const tf = trayFlights[i]!;
    funnelSources.push({ kind: 1, a: tf.slot, b: 0 });
    ejectTargets.push({ row: tf.toRow, col: tf.toCol });
    rowSum += tf.toRow;
    colSum += tf.toCol;
    if (tf.evictRow >= 0) {
      bumpByTargetKey.set(tf.toRow * 1024 + tf.toCol, {
        fromRow: tf.toRow, fromCol: tf.toCol, toRow: tf.evictRow, toCol: tf.evictCol, colorIdx: tf.evicted,
      });
    }
  }
  ejectTargets.sort((a, b) => (a.row - b.row) || (a.col - b.col));
  const totalEject = ejectTargets.length;
  const rawHubRow = totalEject > 0 ? Math.round(rowSum / totalEject) : Math.floor(grid.rows * 0.5);
  const rawHubCol = totalEject > 0 ? Math.round(colSum / totalEject) : Math.floor(grid.cols * 0.5);
  const anchorRow = Math.max(Math.floor(grid.rows * 0.25), Math.min(Math.floor(grid.rows * 0.72), rawHubRow));
  const anchorCol = Math.max(Math.floor(grid.cols * 0.25), Math.min(Math.floor(grid.cols * 0.75), rawHubCol));

  const CHURN_END_MS = 1000;
  const EJECT_FLIGHT_MS = POWERUP_SIEVE_FLIGHT_MS;
  const ejectStartMs = host.reduceMotion ? 0 : CHURN_END_MS;
  let pushed = 0;
  for (let k = 0; k < totalEject && pushed < FLIGHT_POOL_MAX; k++) {
    const t = ejectTargets[k]!;
    const offsetMs = powerupStaggerDelayMs(k, totalEject, POWERUP_SIEVE_PAIR_GAP_MS, 1850);
    if (host.fx.pushBoardToBoard(
      anchorRow, anchorCol, t.row, t.col, colorIdx,
      k, totalEject, 0, false, EJECT_FLIGHT_MS, ejectStartMs + offsetMs,
    )) {
      pushed += 1;
    }
  }
  const bumpOffsetMs = Math.round(EJECT_FLIGHT_MS * 0.76);
  for (let k = 0; k < totalEject && pushed < FLIGHT_POOL_MAX; k++) {
    const t = ejectTargets[k]!;
    const bump = bumpByTargetKey.get(t.row * 1024 + t.col);
    if (!bump) continue;
    const offsetMs = powerupStaggerDelayMs(k, totalEject, POWERUP_SIEVE_PAIR_GAP_MS, 1850);
    if (host.fx.pushBoardToBoard(
      bump.fromRow, bump.fromCol, bump.toRow, bump.toCol, bump.colorIdx,
      k, totalEject, 0, true, POWERUP_BRUSH_EVICT_MS, ejectStartMs + offsetMs + bumpOffsetMs,
    )) {
      pushed += 1;
    }
  }
  const lastEjectOffset = totalEject > 1
    ? powerupStaggerDelayMs(totalEject - 1, totalEject, POWERUP_SIEVE_PAIR_GAP_MS, 1850)
    : 0;
  // v15 实体挑色小碟：容器生命周期覆盖至最后一颗弹射豆落地（零切换跳变），空碟自身在最后一颗离开后 40ms 即起抬收走。
  const funnelTotalMs = CHURN_END_MS + lastEjectOffset + EJECT_FLIGHT_MS + 40;
  if (trayFlights.length > 0) host.fx.powerupVfx.deferTrayShift(620);
  host.fx.powerupVfx.armSieveFunnel(anchorRow, anchorCol, colorIdx, funnelSources, funnelTotalMs, host.reduceMotion);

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

  const colorFinished = isColorFullyRestored(grid, colorIdx);

  host.emit('powerup:used', { type: 'randomRestore', affectedCells: restoredTargets, effectiveLevel: level });
  host.fx.startSweep();
  host.fx.powerupVfx.setSievePreview(anchorRow, anchorCol, 3.8);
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
