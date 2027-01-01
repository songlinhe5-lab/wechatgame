/**
 * smart-exec.ts — 道具「锚定 + 四级零碎豆 Pull-In + 爆发演出」执行切片。
 *
 * 守卫约束：
 *  - 守 `BeadConservation`（每次交换/换出/直填严格守恒，必过 `mark`/`check`）；
 *  - 严禁动 `locked` / 已就位格；
 *  - 严禁在 `trayRestore` 空托盘时误弹 `POWERUP_BUY_DENIED_HINT`（改为 `POWERUP_TRAY_EMPTY_HINT`）；
 *  - 无 `Math.random()` / 无 `cc`/DOM / 无 `Set`/`Map` spread。
 */
import { levelIdOf } from '../../../config/levels.js';
import { POWERUP_BUY_DENIED_HINT, POWERUP_CAST_FREEZE_MAX_PER_LEVEL, POWERUP_CAST_FREEZE_S, POWERUP_TRAY_EMPTY_HINT, RANDOM_RESTORE_COUNTS, TRAY_RESTORE_BONUS_COUNTS, WINDOW_RESTORE_DIMS, type PowerupLevel, type PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import { PANEL_IN_MS } from '../../../config/tuning/menu-clear.js';
import { FLIGHT_POOL_MAX, POWERUP_BRUSH_EVICT_MS, POWERUP_BRUSH_SWEEP_GAP_MS, POWERUP_BRUSH_SWEEP_MS, POWERUP_SIEVE_FLIGHT_MS, POWERUP_STAGGER_MAX_MS } from '../../../config/tuning/motion-flight.js';
import { SOLVER_HINT_MS } from '../../../config/tuning/motion-solver.js';
import { SIEVE_LOCAL_RADIUS_BY_LEVEL, computeMisplacedClusterSizes, encodeCellKeys, findBestSieveAnchor, findBestWindowAnchor, findSmartPullInDonor, pickSmartEvictLanding, selectAnchoredWindow, selectLocalIsolatedSieve } from '../../../systems/powerup-smart-solver.js';
import { normalizePowerupLevel } from '../../../systems/powerup-upgrade.js';
import type { AffectedCell, MisplacedBead, PowerupWindowRect } from '../../../systems/powerups.js';
import { VFX_EVENT_BUS_TOPIC, createVfxEmitEvent, fillPowerupVfxEvent } from '../../../config/vfx-events.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';
import type { PowerupCommandMeta } from '../run-flow-ops.js';
import { BeadOriginTracker, dispatchIronWaveFlights, dispatchSieveOrderedFlights } from './flight-choreography.js';

const _powerupVfxEvent = createVfxEmitEvent();

/** 统一发射老三件 GPU `powerup-sweep` 事件（热路径零分配，供智能链与旧链共用）。 */
export function emitPowerupSweepVfx(
  host: PowerupCoordinatorHost, type: PowerupType,
  opts: { readonly anchorRow: number; readonly anchorCol: number; readonly beadCount: number; readonly level?: PowerupLevel; readonly windowRect?: PowerupWindowRect; readonly radiusCells?: number; readonly traySpan?: { readonly minSlot: number; readonly maxSlot: number }; readonly targetColSpan?: { readonly minCol: number; readonly maxCol: number } },
): void {
  const r = opts.windowRect; const ts = opts.traySpan; const tcs = opts.targetColSpan; const tier = opts.level ?? 1;
  const ev = type === 'windowRestore'
    ? fillPowerupVfxEvent(_powerupVfxEvent, { powerupKind: 'windowRestore', x: 0, y: 0, rectX: r ? r.col : 0, rectY: r ? r.row : 0, rectW: r ? r.cols : 0, rectH: r ? r.rows : 0, anchorRow: opts.anchorRow, anchorCol: opts.anchorCol, beadCount: opts.beadCount, tier, durationMs: 650 })
    : type === 'randomRestore'
      ? fillPowerupVfxEvent(_powerupVfxEvent, { powerupKind: 'randomRestore', x: 0, y: 0, radiusPx: opts.radiusCells ?? 0, anchorRow: opts.anchorRow, anchorCol: opts.anchorCol, beadCount: opts.beadCount, tier, durationMs: 620 })
      : fillPowerupVfxEvent(_powerupVfxEvent, { powerupKind: 'trayRestore', x: 0, y: 0, toX: 0, toY: 0, rectX: ts ? ts.minSlot : 0, rectW: ts ? Math.max(1, ts.maxSlot - ts.minSlot + 1) : 0, rectY: tcs ? tcs.minCol : 0, rectH: tcs ? Math.max(1, tcs.maxCol - tcs.minCol + 1) : 0, anchorRow: opts.anchorRow, anchorCol: opts.anchorCol, beadCount: opts.beadCount, tier, durationMs: 560 });
  host.services?.events.emit(VFX_EVENT_BUS_TOPIC, ev);
}

/** 收集棋盘上行主序错位珠清单（供 `PowerupCoordinator.misplacedBeads` 复用）。 */
export function collectMisplacedBeads(grid: BeadGrid): MisplacedBead[] {
  const out: MisplacedBead[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      if (!grid.isMisplaced(row, col)) continue;
      out.push({ row, col, colorIdx: grid.cell(row, col)!.beadColorIdx });
    }
  }
  return out;
}

/** 计算扫豆刷演出起终点质心（纯辅助，零分配）。 */
export function computeBrushAnchor(
  slots: readonly number[] | undefined,
  cells: readonly { readonly row: number; readonly col: number }[],
): { brushFromSlot: number; brushToRow: number; brushToCol: number } {
  let slotSum = 0;
  if (slots) for (let i = 0; i < slots.length; i++) slotSum += slots[i]!;
  let rowSum = 0;
  let colSum = 0;
  for (let i = 0; i < cells.length; i++) {
    rowSum += cells[i]!.row;
    colSum += cells[i]!.col;
  }
  const cn = cells.length > 0 ? cells.length : 1;
  return {
    brushFromSlot: slots && slots.length > 0 ? Math.round(slotSum / slots.length) : -1,
    brushToRow: Math.round(rowSum / cn),
    brushToCol: Math.round(colSum / cn),
  };
}

type SpendSource = 'inventory' | 'free' | 'sandbox' | 'purchase' | 'ad';

/** 扣减闸门：库存优先 → 账号免费 →（沙箱免扣）。无法直施则返回 null（调用方决定是否弹窗）。 */
function tryAuthorizeDirect(host: PowerupCoordinatorHost, type: PowerupType): SpendSource | null {
  if (host.replaySandbox) return 'sandbox';
  if (host.onConsumePowerupInventory) {
    if (host.onConsumePowerupInventory(type) === true) return 'inventory';
    return null;
  }
  if (host.powerups.freeUses(type) > 0) return 'free';
  return null;
}

/** 计入使用统计 + 免费额度落档 + 库存/购豆埋点。 */
function finalizeSpend(
  host: PowerupCoordinatorHost, type: PowerupType, source: SpendSource, level: PowerupLevel,
  anchorRow: number, anchorCol: number, anchorSlot = -1,
): void {
  if (source === 'purchase' || source === 'ad') host.powerups.recordExternalPurchase(type);
  else host.powerups.recordExternalUse(type, source === 'free');
  if (source === 'free' && !host.replaySandbox) {
    host.onPowerupFreeSpent?.(host.powerups.freeDepleted);
  } else if ((source === 'inventory' || (source === 'purchase' && host.onConsumePowerupInventory)) && !host.replaySandbox) {
    const lv = host.levels[host.levelIndex];
    host.emit('powerup_inventory_used', {
      type, levelId: lv ? levelIdOf(lv) : '', mode: host.mode, source: source === 'purchase' ? 'purchase' : 'inventory',
    });
  }
  const meta: PowerupCommandMeta = anchorSlot >= 0
    ? { smart: 1, anchorRow, anchorCol, anchorSlot }
    : { smart: 1, anchorRow, anchorCol };
  host.reportPowerupCommand(type, level, meta);
}

interface PullInResult {
  readonly row: number; readonly col: number; readonly donorRow: number; readonly donorCol: number;
  readonly donorBead: number; readonly targetBead: number; readonly swapped: boolean;
}

/** 对目标格执行一次四级 Pull-In 归位（仅操作错位格/空格；守恒自检）。 */
function pullInOne(
  host: PowerupCoordinatorHost, targetRow: number, targetCol: number, protectedKeys: ReadonlySet<number>,
  emitArc: boolean, mode: 'flight' | 'wave' | 'bonus', flightOrder: number, flightTotal: number,
  baseDelayMs = 0, emitImpact = false, tracker?: BeadOriginTracker | null,
): PullInResult | null {
  const grid = host.grid;
  const targetCell = grid.cell(targetRow, targetCol);
  if (!targetCell || targetCell.state === 'locked') return null;
  if (targetCell.state === 'filled' && !grid.isMisplaced(targetRow, targetCol)) return null;
  const donor = findSmartPullInDonor(grid, targetRow, targetCol, protectedKeys);
  if (!donor) return null;
  const donorBead = grid.cell(donor.row, donor.col)!.beadColorIdx;
  host.conservation.mark();
  if (targetCell.state === 'empty') {
    grid.retrieve(donor.row, donor.col); grid.fill(targetRow, targetCol, donorBead); tracker?.recordMove(donor.row, donor.col, targetRow, targetCol);
    host.setClockArmed();
    if (emitArc) host.fx.powerupVfx.pushSwapArc(donor.row, donor.col, targetRow, targetCol, donorBead);
    if (mode === 'flight' && !tracker) {
      host.fx.pushBoardToBoard(donor.row, donor.col, targetRow, targetCol, donorBead, flightOrder, flightTotal, 0, false, POWERUP_SIEVE_FLIGHT_MS, baseDelayMs + Math.min(POWERUP_STAGGER_MAX_MS, flightOrder * 42));
      host.emit('bead:placed', { row: targetRow, col: targetCol, colorIdx: donorBead });
    } else if (mode === 'bonus') { host.fx.pushGroupLand(targetRow, targetCol, flightOrder); host.emit('bead:placed', { row: targetRow, col: targetCol, colorIdx: donorBead }); if (emitImpact) host.fx.registerCellImpact(targetRow, targetCol, donorBead); }
    host.conservation.check('smart pull-in fill');
    return { row: targetRow, col: targetCol, donorRow: donor.row, donorCol: donor.col, donorBead, targetBead: 0, swapped: false };
  }
  const targetBead = targetCell.beadColorIdx;
  grid.setBead(targetRow, targetCol, donorBead); grid.setBead(donor.row, donor.col, targetBead); tracker?.recordSwap(donor.row, donor.col, targetRow, targetCol);
  host.setClockArmed();
  if (emitArc) host.fx.powerupVfx.pushSwapArc(donor.row, donor.col, targetRow, targetCol, donorBead);
  if (mode === 'flight' && !tracker) {
    host.fx.pushBoardToBoard(donor.row, donor.col, targetRow, targetCol, donorBead, flightOrder, flightTotal, 0, false, POWERUP_SIEVE_FLIGHT_MS, baseDelayMs + Math.min(POWERUP_STAGGER_MAX_MS, flightOrder * 42));
    host.emit('bead:placed', { row: targetRow, col: targetCol, colorIdx: donorBead }); host.emit('bead:placed', { row: donor.row, col: donor.col, colorIdx: targetBead });
  } else if (mode === 'bonus') { host.fx.pushGroupLand(targetRow, targetCol, flightOrder); host.fx.pushGroupLand(donor.row, donor.col, flightOrder); host.emit('bead:placed', { row: targetRow, col: targetCol, colorIdx: donorBead }); host.emit('bead:placed', { row: donor.row, col: donor.col, colorIdx: targetBead }); if (emitImpact) host.fx.registerCellImpact(targetRow, targetCol, donorBead); }
  host.conservation.check('smart pull-in swap');
  return { row: targetRow, col: targetCol, donorRow: donor.row, donorCol: donor.col, donorBead, targetBead, swapped: true };
}

/** 扫豆刷锚定执行：托盘空明确提示 + 预剔除全量目标格防倒序碰撞 + 智能换出落点 + 尾扫奖励。 */
function executeTrayAnchored(host: PowerupCoordinatorHost, anchorSlot: number, level: PowerupLevel, preauthorizedSource?: 'purchase' | 'ad'): boolean {
  const grid = host.grid; const tray = host.tray;
  const empties: AffectedCell[] = []; const emptyByColor: AffectedCell[][] = [];
  const misplacedByColor: AffectedCell[][] = []; const byColor: AffectedCell[][] = [];
  let misplacedCount = 0;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (cell.state === 'locked') continue;
      const req = grid.requiredColor(r, c);
      const mis = cell.state === 'filled' && grid.isMisplaced(r, c);
      if (mis) misplacedCount += 1;
      if (cell.state === 'empty') { const pt = { row: r, col: c }; empties.push(pt); (emptyByColor[req] ??= []).push(pt); }
      else if (mis) (misplacedByColor[req] ??= []).push({ row: r, col: c });
    }
  }
  // 空位优先：同色有空槽时绝不挤占错位珠，杜绝多余换出动画。
  const colorLen = Math.max(emptyByColor.length, misplacedByColor.length);
  for (let colIdx = 0; colIdx < colorLen; colIdx++) {
    const eList = emptyByColor[colIdx]; const mList = misplacedByColor[colIdx];
    if (!eList && !mList) continue;
    const merged: AffectedCell[] = [];
    if (eList) for (let j = 0; j < eList.length; j++) merged.push(eList[j]!);
    if (mList) for (let j = 0; j < mList.length; j++) merged.push(mList[j]!);
    byColor[colIdx] = merged;
  }
  if (tray.holdingCount <= 0 || empties.length <= 0) { host.showHint(POWERUP_TRAY_EMPTY_HINT, 1600, 'warning'); return false; }
  if (misplacedCount === 0 && empties.length === 0) return false;
  // 第一阶段：先为全部托盘持珠分配互不重复的目标格并锁定 targetKeys，再过滤换出空格池。
  interface DraftAssign { slot: number; color: number; targetRow: number; targetCol: number; }
  const assigned: DraftAssign[] = []; const usedTargets = new Set<number>();
  for (let slot = 0; slot < tray.capacity; slot++) {
    const s = tray.slot(slot);
    if (!s || s.state === 'free') continue;
    const cands = byColor[s.colorIdx];
    let picked: AffectedCell | null = null;
    while (cands && cands.length > 0) {
      const next = cands.shift()!; const k = next.row * 1024 + next.col;
      if (!usedTargets.has(k)) { picked = next; usedTargets.add(k); break; }
    }
    if (picked) assigned.push({ slot, color: s.colorIdx, targetRow: picked.row, targetCol: picked.col });
  }
  if (assigned.length === 0) { host.showHint(POWERUP_TRAY_EMPTY_HINT, 1600, 'warning'); return false; }
  const source: SpendSource | null = preauthorizedSource ?? tryAuthorizeDirect(host, 'trayRestore');
  if (!source) {
    if (!host.powerups.canPurchase('trayRestore')) { host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning'); return false; }
    host.clearHint(); host.setPendingBuy('trayRestore'); host.openBuyConfirmModal(host.reduceMotion ? 0 : PANEL_IN_MS); return false;
  }
  interface PlanItem { slot: number; color: number; targetRow: number; targetCol: number; evictRow: number; evictCol: number; }
  const plan: PlanItem[] = []; const freeEmpties: AffectedCell[] = [];
  for (let i = 0; i < empties.length; i++) { const e = empties[i]!; if (!usedTargets.has(e.row * 1024 + e.col)) freeEmpties.push(e); }
  const takeEmptyIdx = (r: number, c: number): number => { for (let i = 0; i < freeEmpties.length; i++) if (freeEmpties[i]!.row === r && freeEmpties[i]!.col === c) return i; return -1; };
  for (let i = 0; i < assigned.length; i++) {
    const a = assigned[i]!; const cell = grid.cell(a.targetRow, a.targetCol)!;
    let evictRow = -1; let evictCol = -1;
    if (cell.state !== 'empty') {
      const evict = pickSmartEvictLanding(grid, freeEmpties, cell.beadColorIdx);
      if (!evict) continue;
      const ei = takeEmptyIdx(evict.row, evict.col);
      if (ei >= 0) freeEmpties.splice(ei, 1);
      evictRow = evict.row; evictCol = evict.col;
    }
    plan.push({ slot: a.slot, color: a.color, targetRow: a.targetRow, targetCol: a.targetCol, evictRow, evictCol });
  }
  if (plan.length === 0) { host.showHint(POWERUP_TRAY_EMPTY_HINT, 1600, 'warning'); return false; }

  host.clearHint();
  host.fx.powerupVfx.clearSwapArcs();
  host.fx.beginPlaceBatch();
  const affected: AffectedCell[] = [];
  const traySlots: number[] = [];
  const executed: Array<{
    slot: number; color: number; targetRow: number; targetCol: number;
    evictRow: number; evictCol: number; evicted: number;
  }> = [];
  let rowSum = 0;
  let colSum = 0;
  let minSlot = Number.POSITIVE_INFINITY;
  let maxSlot = -1;
  for (let i = plan.length - 1; i >= 0; i--) {
    const m = plan[i]!;
    host.conservation.mark();
    const target = grid.cell(m.targetRow, m.targetCol)!;
    let evicted = 0;
    if (target.state === 'empty') {
      if (!grid.fill(m.targetRow, m.targetCol, m.color)) continue;
    } else if (m.evictRow >= 0) {
      evicted = target.beadColorIdx;
      if (!grid.fill(m.evictRow, m.evictCol, evicted)) continue;
      grid.setBead(m.targetRow, m.targetCol, m.color);
    } else {
      continue;
    }
    if (tray.takeBead(m.slot)) host.fx.shiftTrayFlightTargets(m.slot, -1);
    host.setClockArmed();
    host.conservation.check('trayRestore smart');
    affected.push({ row: m.targetRow, col: m.targetCol });
    traySlots.push(m.slot);
    if (m.slot < minSlot) minSlot = m.slot;
    if (m.slot > maxSlot) maxSlot = m.slot;
    executed.push({
      slot: m.slot, color: m.color, targetRow: m.targetRow, targetCol: m.targetCol,
      evictRow: m.evictRow, evictCol: m.evictCol, evicted,
    });
    rowSum += m.targetRow;
    colSum += m.targetCol;
  }
  // 因果双拍发射：倒序原子改写后反转成左→右顺扫序；①被挤错位珠先静音跳出腾坑 ②托盘珠顺扫入槽。
  executed.reverse();
  let evictCount = 0;
  for (let i = 0; i < executed.length; i++) if (executed[i]!.evictRow >= 0) evictCount += 1;
  let evIdx = 0;
  for (let i = 0; i < executed.length; i++) {
    const ex = executed[i]!;
    if (ex.evictRow >= 0) {
      host.fx.pushBoardToBoard(ex.targetRow, ex.targetCol, ex.evictRow, ex.evictCol, ex.evicted, evIdx, evictCount, 0, true, POWERUP_BRUSH_EVICT_MS, evIdx * 28);
      host.fx.powerupVfx.pushSwapArc(ex.targetRow, ex.targetCol, ex.evictRow, ex.evictCol, ex.evicted);
      evIdx += 1;
    }
  }
  const sweepBaseDelayMs = evictCount > 0 ? 130 : 25;
  for (let i = 0; i < executed.length; i++) {
    const ex = executed[i]!;
    const delayMs = sweepBaseDelayMs + Math.min(POWERUP_STAGGER_MAX_MS, i * POWERUP_BRUSH_SWEEP_GAP_MS);
    host.fx.pushTrayToBoard(ex.slot, ex.targetRow, ex.targetCol, ex.color, i, executed.length, 0, POWERUP_BRUSH_SWEEP_MS, delayMs);
    host.emit('bead:placed', { row: ex.targetRow, col: ex.targetCol, colorIdx: ex.color, slot: ex.slot });
  }

  const moved = affected.length;
  let bonusFixed = 0;
  const bonusBudget = TRAY_RESTORE_BONUS_COUNTS[level] ?? 0;
  const bonusDelayMs = sweepBaseDelayMs + Math.min(POWERUP_STAGGER_MAX_MS, executed.length * POWERUP_BRUSH_SWEEP_GAP_MS) + (executed.length > 0 ? 90 : 0);
  if (bonusBudget > 0 && !grid.isComplete()) {
    for (let k = 0; k < bonusBudget; k++) {
      const sizes = computeMisplacedClusterSizes(grid);
      let picked: AffectedCell | null = null;
      let pickedSize = 1e9;
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          if (!grid.isMisplaced(r, c)) continue;
          const sz = sizes[r * grid.cols + c] || 1;
          if (sz < pickedSize) { pickedSize = sz; picked = { row: r, col: c }; if (sz === 1) break; }
        }
        if (pickedSize === 1) break;
      }
      if (!picked) break;
      const bMode = evictCount + executed.length + bonusFixed < FLIGHT_POOL_MAX ? 'flight' : 'bonus';
      if (pullInOne(host, picked.row, picked.col, new Set<number>(), true, bMode, bonusFixed, bonusBudget, bMode === 'flight' ? bonusDelayMs : 0, bonusFixed < 4)) {
        bonusFixed += 1;
        let dup = false;
        for (let ai = 0; ai < affected.length; ai++) {
          if (affected[ai]!.row === picked.row && affected[ai]!.col === picked.col) { dup = true; break; }
        }
        if (!dup) affected.push({ row: picked.row, col: picked.col });
      }
    }
  }

  let toRow = 0; let toCol = 0;
  let minTargetCol = Number.POSITIVE_INFINITY; let maxTargetCol = -1;
  if (executed.length > 0) {
    const avgR = rowSum / executed.length; const avgC = colSum / executed.length;
    let bestD2 = Number.POSITIVE_INFINITY;
    for (let i = 0; i < executed.length; i++) {
      const ex = executed[i]!;
      if (ex.targetCol < minTargetCol) minTargetCol = ex.targetCol;
      if (ex.targetCol > maxTargetCol) maxTargetCol = ex.targetCol;
      const dr = ex.targetRow - avgR; const dc = ex.targetCol - avgC;
      const d2 = dr * dr + dc * dc;
      if (d2 < bestD2) { bestD2 = d2; toRow = ex.targetRow; toCol = ex.targetCol; }
    }
  }
  host.emit('powerup:used', { type: 'trayRestore', affectedCells: affected, traySlots, effectiveLevel: level });
  host.fx.startSweep();
  host.fx.startPowerupFx('trayRestore', { brushFromSlot: anchorSlot >= 0 ? anchorSlot : (traySlots[0] ?? 0), brushToRow: toRow, brushToCol: toCol });
  emitPowerupSweepVfx(host, 'trayRestore', {
    anchorRow: toRow, anchorCol: toCol, beadCount: moved + bonusFixed, level,
    traySpan: maxSlot >= 0 ? { minSlot, maxSlot } : undefined,
    targetColSpan: maxTargetCol >= 0 ? { minCol: minTargetCol, maxCol: maxTargetCol } : undefined,
  });
  const label = bonusFixed > 0 ? `扫回 ${moved}+${bonusFixed} 颗` : `扫回 ${moved} 颗`;
  host.fx.powerupVfx.startPlaque(label, 'trayRestore');
  if (host.castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL) {
    host.armCastFreeze(POWERUP_CAST_FREEZE_S);
  }
  finalizeSpend(host, 'trayRestore', source, level, toRow, toCol, anchorSlot);
  if (grid.isComplete()) {
    if (host.mode === 'sprint') host.completeStage();
    else host.transitionToClear();
  }
  return moved > 0;
}

/** 锚定道具统一执行入口（`windowRestore` / `randomRestore` / `trayRestore`）。 */
export function executeAnchoredPowerup(
  host: PowerupCoordinatorHost,
  type: PowerupType,
  anchorRow: number,
  anchorCol: number,
  anchorSlot = -1,
  levelOverride?: PowerupLevel,
  preauthorizedSource?: 'purchase' | 'ad',
): boolean {
  if (host.mode === 'zen' || host.phase !== 'playing') return false;
  host.cancelSmartSelect();
  host.onClearAllHints?.();
  host.fx.powerupVfx.clearAiming();
  const level: PowerupLevel = levelOverride !== undefined
    ? normalizePowerupLevel(levelOverride)
    : host.powerupLevels[type];

  if (type === 'trayRestore') {
    return executeTrayAnchored(host, anchorSlot, level, preauthorizedSource);
  }

  const isWindow = type === 'windowRestore';
  const radius = SIEVE_LOCAL_RADIUS_BY_LEVEL[level];
  const sel = isWindow
    ? selectAnchoredWindow(host.grid, anchorRow, anchorCol, WINDOW_RESTORE_DIMS[level])
    : selectLocalIsolatedSieve(host.grid, anchorRow, anchorCol, RANDOM_RESTORE_COUNTS[level], radius);
  const targets = sel.cells;
  if (targets.length === 0) return false;

  const source: SpendSource | null = preauthorizedSource ?? tryAuthorizeDirect(host, type);
  if (!source) {
    if (!host.powerups.canPurchase(type)) {
      host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    host.clearHint();
    host.setPendingBuy(type);
    host.openBuyConfirmModal(host.reduceMotion ? 0 : PANEL_IN_MS);
    return false;
  }

  host.clearHint();
  host.fx.powerupVfx.clearSwapArcs();
  host.fx.beginPlaceBatch();
  const protectedKeys = encodeCellKeys(targets);
  const baseDelayMs = host.reduceMotion ? 0 : SOLVER_HINT_MS;
  const tracker = new BeadOriginTracker(host.grid);
  const fixedRes: PullInResult[] = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]!;
    if (!host.grid.isMisplaced(t.row, t.col)) continue;
    const res = pullInOne(host, t.row, t.col, protectedKeys, true, 'flight', fixedRes.length, targets.length, baseDelayMs, false, tracker);
    if (res) fixedRes.push(res);
  }
  const fixed = fixedRes.length;
  const displacements = tracker.extractDisplacements(host.grid);
  if (isWindow && 'rect' in sel) dispatchIronWaveFlights(host, displacements, sel.rect, baseDelayMs);
  else dispatchSieveOrderedFlights(host, displacements, protectedKeys, baseDelayMs);
  // 飞行入池后再发 bead:placed（此时 isBatchLanding=true，避免 t=0 抢播单发 sfx_place）。
  for (let i = 0; i < fixed; i++) {
    const r = fixedRes[i]!;
    host.emit('bead:placed', { row: r.row, col: r.col, colorIdx: r.donorBead });
    if (r.swapped) host.emit('bead:placed', { row: r.donorRow, col: r.donorCol, colorIdx: r.targetBead });
  }
  if (fixed > 0 && isWindow) {
    if (host.armVisualSolverFx) {
      const landCells: AffectedCell[] = []; const landSteps: number[] = [];
      let minD = 1e9; let maxD = -1e9;
      for (let i = 0; i < fixed; i++) { const d = fixedRes[i]!.row + fixedRes[i]!.col; if (d < minD) minD = d; if (d > maxD) maxD = d; }
      const span = Math.max(1, maxD - minD + 1);
      const bandSeen = [false, false, false, false];
      const waveImpacts: { step: number; row: number; col: number; colorIdx: number }[] = [];
      for (let i = 0; i < fixed; i++) {
        const r = fixedRes[i]!;
        const band = Math.min(3, Math.floor(((r.row + r.col) - minD) * 4 / span));
        landCells.push({ row: r.row, col: r.col }); landSteps.push(band);
        if (!host.reduceMotion && !bandSeen[band]) { bandSeen[band] = true; waveImpacts.push({ step: band, row: r.row, col: r.col, colorIdx: r.donorBead }); }
      }
      host.armVisualSolverFx(targets, landCells, landSteps, 'windowRestore', waveImpacts);
    }
  } else if (fixed > 0 && host.armVisualSolverFx) {
    const landCells: AffectedCell[] = []; const landSteps: number[] = [];
    for (let i = 0; i < fixed; i++) { landCells.push({ row: fixedRes[i]!.row, col: fixedRes[i]!.col }); landSteps.push(2); }
    host.armVisualSolverFx(targets, landCells, landSteps, 'randomRestore');
  }

  host.emit('powerup:used', { type, affectedCells: targets, effectiveLevel: level });
  host.fx.startSweep();
  if (isWindow && 'rect' in sel) {
    host.fx.startPowerupFx('windowRestore', { ironRect: sel.rect });
    host.fx.powerupVfx.startPlaque(`归位 ${fixed} 颗`, 'windowRestore');
    emitPowerupSweepVfx(host, 'windowRestore', { anchorRow, anchorCol, beadCount: fixed, level, windowRect: sel.rect });
    if (host.castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL) {
      host.armCastFreeze(POWERUP_CAST_FREEZE_S);
    }
  } else {
    host.fx.powerupVfx.setSievePreview(anchorRow, anchorCol, radius);
    host.fx.startPowerupFx('randomRestore');
    host.fx.powerupVfx.startPlaque(`筛出 ${fixed} 颗`, 'randomRestore');
    emitPowerupSweepVfx(host, 'randomRestore', { anchorRow, anchorCol, beadCount: fixed, level, radiusCells: radius });
  }
  finalizeSpend(host, type, source, level, anchorRow, anchorCol, -1);
  if (host.grid.isComplete()) {
    if (host.mode === 'sprint') host.completeStage();
    else host.transitionToClear();
  }
  return fixed > 0;
}

/**
 * 决策 1A · 已完成付费/激励视频授权后的统一智能执行入口：
 * 自动锁定最优收益锚点（最密窗 / 最多孤豆圈 / 全托盘）并直通 Smart Pull-In + GPU 光效 + 结算浮牌。
 */
export function executePreauthorizedSmartPowerup(
  host: PowerupCoordinatorHost,
  type: PowerupType,
  spendSource: 'purchase' | 'ad',
  levelOverride?: PowerupLevel,
): boolean {
  const level: PowerupLevel = levelOverride !== undefined
    ? normalizePowerupLevel(levelOverride)
    : host.powerupLevels[type];
  if (type === 'trayRestore') {
    return executeAnchoredPowerup(host, 'trayRestore', 0, 0, -1, level, spendSource);
  }
  if (type === 'windowRestore') {
    const focusColor = level >= 2
      ? (host.tray.selectedSlot >= 0
          ? host.tray.selectedColor
          : (host.boardSelected ? (host.grid.cell(host.boardSelected.row, host.boardSelected.col)?.beadColorIdx ?? -1) : -1))
      : -1;
    const best = findBestWindowAnchor(host.grid, WINDOW_RESTORE_DIMS[level], focusColor >= 0 ? focusColor : undefined);
    return executeAnchoredPowerup(host, 'windowRestore', best.anchorRow, best.anchorCol, -1, level, spendSource);
  }
  const best = findBestSieveAnchor(host.grid, RANDOM_RESTORE_COUNTS[level], SIEVE_LOCAL_RADIUS_BY_LEVEL[level]);
  return executeAnchoredPowerup(host, 'randomRestore', best.anchorRow, best.anchorCol, -1, level, spendSource);
}
