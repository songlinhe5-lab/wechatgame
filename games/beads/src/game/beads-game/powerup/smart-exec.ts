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
import {
  POWERUP_BUY_DENIED_HINT,
  POWERUP_CAST_FREEZE_MAX_PER_LEVEL,
  POWERUP_CAST_FREEZE_S,
  POWERUP_TRAY_EMPTY_HINT,
  RANDOM_RESTORE_COUNTS,
  TRAY_RESTORE_BONUS_COUNTS,
  WINDOW_RESTORE_DIMS,
  type PowerupLevel,
  type PowerupType,
} from '../../../config/tuning/gameplay-powerups.js';
import { PANEL_IN_MS } from '../../../config/tuning/menu-clear.js';
import {
  SIEVE_LOCAL_RADIUS_BY_LEVEL,
  encodeCellKeys,
  findSmartPullInDonor,
  pickSmartEvictLanding,
  selectAnchoredWindow,
  selectLocalIsolatedSieve,
} from '../../../systems/powerup-smart-solver.js';
import { normalizePowerupLevel } from '../../../systems/powerup-upgrade.js';
import type { AffectedCell, MisplacedBead } from '../../../systems/powerups.js';
import {
  VFX_EVENT_BUS_TOPIC,
  createVfxEmitEvent,
  fillPowerupVfxEvent,
} from '../../../config/vfx-events.js';
import type { BeadGrid } from '../../../entities/grid.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';

const _powerupVfxEvent = createVfxEmitEvent();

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

type SpendSource = 'inventory' | 'free' | 'sandbox';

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

/** 计入使用统计 + 免费额度落档 + 库存埋点。 */
function finalizeSpend(
  host: PowerupCoordinatorHost,
  type: PowerupType,
  source: SpendSource,
  level: PowerupLevel,
): void {
  host.powerups.recordExternalUse(type, source === 'free');
  if (source === 'free' && !host.replaySandbox) {
    host.onPowerupFreeSpent?.(host.powerups.freeDepleted);
  } else if (source === 'inventory' && !host.replaySandbox) {
    const lv = host.levels[host.levelIndex];
    host.emit('powerup_inventory_used', {
      type,
      levelId: lv ? levelIdOf(lv) : '',
      mode: host.mode,
      source: 'inventory',
    });
  }
  host.reportPowerupCommand(type, level);
}

/** 对目标格执行一次四级 Pull-In 归位（仅操作错位格 / 空格；守恒自检）。 */
function pullInOne(
  host: PowerupCoordinatorHost,
  targetRow: number,
  targetCol: number,
  protectedKeys: ReadonlySet<number>,
  emitArc: boolean,
  pushFlight: boolean,
  flightOrder: number,
  flightTotal: number,
): boolean {
  const grid = host.grid;
  const targetCell = grid.cell(targetRow, targetCol);
  if (!targetCell || targetCell.state === 'locked') return false;
  if (targetCell.state === 'filled' && !grid.isMisplaced(targetRow, targetCol)) return false;

  const donor = findSmartPullInDonor(grid, targetRow, targetCol, protectedKeys);
  if (!donor) return false;
  const donorBead = grid.cell(donor.row, donor.col)!.beadColorIdx;
  host.conservation.mark();

  if (targetCell.state === 'empty') {
    grid.retrieve(donor.row, donor.col);
    grid.fill(targetRow, targetCol, donorBead);
    host.setClockArmed();
    host.emit('bead:placed', { row: targetRow, col: targetCol, colorIdx: donorBead });
    if (emitArc) host.fx.powerupVfx.pushSwapArc(donor.row, donor.col, targetRow, targetCol, donorBead);
    if (pushFlight) host.fx.pushBoardToBoard(donor.row, donor.col, targetRow, targetCol, donorBead, flightOrder, flightTotal);
    else host.fx.pushGroupLand(targetRow, targetCol, flightOrder);
    host.fx.registerCellImpact(targetRow, targetCol, donorBead);
    host.conservation.check('smart pull-in fill');
    return true;
  }

  const targetBead = targetCell.beadColorIdx;
  grid.setBead(targetRow, targetCol, donorBead);
  grid.setBead(donor.row, donor.col, targetBead);
  host.setClockArmed();
  host.emit('bead:placed', { row: targetRow, col: targetCol, colorIdx: donorBead });
  host.emit('bead:placed', { row: donor.row, col: donor.col, colorIdx: targetBead });
  if (emitArc) host.fx.powerupVfx.pushSwapArc(donor.row, donor.col, targetRow, targetCol, donorBead);
  if (pushFlight) {
    host.fx.pushBoardToBoard(donor.row, donor.col, targetRow, targetCol, donorBead, flightOrder, flightTotal);
  } else {
    host.fx.pushGroupLand(targetRow, targetCol, flightOrder);
    host.fx.pushGroupLand(donor.row, donor.col, flightOrder);
  }
  host.fx.registerCellImpact(targetRow, targetCol, donorBead);
  host.fx.registerCellImpact(donor.row, donor.col, targetBead);
  host.conservation.check('smart pull-in swap');
  return true;
}

/** 扫豆刷锚定执行：托盘空明确提示 + 换出珠智能落点 + 延迟飞弧 + 尾扫奖励。 */
function executeTrayAnchored(
  host: PowerupCoordinatorHost,
  anchorSlot: number,
  level: PowerupLevel,
): boolean {
  const grid = host.grid;
  const tray = host.tray;
  const empties: AffectedCell[] = [];
  const byColor: AffectedCell[][] = [];
  let misplacedCount = 0;

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (cell.state === 'locked') continue;
      const req = grid.requiredColor(r, c);
      const mis = cell.state === 'filled' && grid.isMisplaced(r, c);
      if (mis) misplacedCount += 1;
      if (cell.state === 'empty') empties.push({ row: r, col: c });
      if (cell.state === 'empty' || mis) (byColor[req] ??= []).push({ row: r, col: c });
    }
  }
  if (tray.holdingCount <= 0 || empties.length <= 0) {
    host.showHint(POWERUP_TRAY_EMPTY_HINT, 1600, 'warning');
    return false;
  }
  if (misplacedCount === 0 && empties.length === 0) return false;

  const source = tryAuthorizeDirect(host, 'trayRestore');
  if (!source) {
    if (!host.powerups.canPurchase('trayRestore')) {
      host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    host.clearHint();
    host.setPendingBuy('trayRestore');
    host.openBuyConfirmModal(host.reduceMotion ? 0 : PANEL_IN_MS);
    return false;
  }

  interface PlanItem { slot: number; color: number; targetRow: number; targetCol: number; evictRow: number; evictCol: number; }
  const plan: PlanItem[] = [];
  const freeEmpties = empties.slice();
  const usedTargets = new Set<number>();
  const takeEmptyIdx = (r: number, c: number): number => {
    for (let i = 0; i < freeEmpties.length; i++) {
      if (freeEmpties[i]!.row === r && freeEmpties[i]!.col === c) return i;
    }
    return -1;
  };

  for (let slot = 0; slot < tray.capacity; slot++) {
    const s = tray.slot(slot);
    if (!s || s.state === 'free') continue;
    const cands = byColor[s.colorIdx];
    let picked: AffectedCell | null = null;
    while (cands && cands.length > 0) {
      const next = cands.shift()!;
      const k = next.row * 1024 + next.col;
      if (!usedTargets.has(k)) { picked = next; usedTargets.add(k); break; }
    }
    if (!picked) continue;
    const cell = grid.cell(picked.row, picked.col)!;
    let evictRow = -1;
    let evictCol = -1;
    if (cell.state === 'empty') {
      const ei = takeEmptyIdx(picked.row, picked.col);
      if (ei >= 0) freeEmpties.splice(ei, 1);
    } else {
      const evict = pickSmartEvictLanding(grid, freeEmpties, cell.beadColorIdx);
      if (!evict) continue;
      const ei = takeEmptyIdx(evict.row, evict.col);
      if (ei >= 0) freeEmpties.splice(ei, 1);
      evictRow = evict.row;
      evictCol = evict.col;
    }
    plan.push({ slot, color: s.colorIdx, targetRow: picked.row, targetCol: picked.col, evictRow, evictCol });
  }
  if (plan.length === 0) {
    host.showHint(POWERUP_TRAY_EMPTY_HINT, 1600, 'warning');
    return false;
  }

  host.clearHint();
  host.fx.powerupVfx.clearSwapArcs();
  host.fx.beginPlaceBatch();
  const affected: AffectedCell[] = [];
  const traySlots: number[] = [];
  let rowSum = 0;
  let colSum = 0;
  const totalFlights = plan.length;
  for (let i = plan.length - 1; i >= 0; i--) {
    const m = plan[i]!;
    host.conservation.mark();
    const target = grid.cell(m.targetRow, m.targetCol)!;
    const order = plan.length - 1 - i;
    if (target.state === 'empty') {
      if (!grid.fill(m.targetRow, m.targetCol, m.color)) continue;
    } else if (m.evictRow >= 0) {
      const evicted = target.beadColorIdx;
      if (!grid.fill(m.evictRow, m.evictCol, evicted)) continue;
      grid.setBead(m.targetRow, m.targetCol, m.color);
      host.fx.pushBoardToBoard(m.targetRow, m.targetCol, m.evictRow, m.evictCol, evicted, Math.min(totalFlights + 2, order + 2), totalFlights + 3);
      host.fx.powerupVfx.pushSwapArc(m.targetRow, m.targetCol, m.evictRow, m.evictCol, evicted);
    } else {
      continue;
    }
    if (tray.takeBead(m.slot)) host.fx.shiftTrayFlightTargets(m.slot, -1);
    host.setClockArmed();
    host.fx.pushGroupLand(m.targetRow, m.targetCol, i);
    host.fx.pushTrayToBoard(m.slot, m.targetRow, m.targetCol, m.color, order, totalFlights);
    host.emit('bead:placed', { row: m.targetRow, col: m.targetCol, colorIdx: m.color, slot: m.slot });
    host.conservation.check('trayRestore smart');
    affected.push({ row: m.targetRow, col: m.targetCol });
    traySlots.push(m.slot);
    rowSum += m.targetRow;
    colSum += m.targetCol;
  }

  const moved = affected.length;
  let bonusFixed = 0;
  const bonusBudget = TRAY_RESTORE_BONUS_COUNTS[level] ?? 0;
  if (bonusBudget > 0 && !grid.isComplete()) {
    for (let k = 0; k < bonusBudget; k++) {
      let picked: AffectedCell | null = null;
      for (let r = 0; r < grid.rows && !picked; r++) {
        for (let c = 0; c < grid.cols; c++) {
          if (grid.isMisplaced(r, c)) { picked = { row: r, col: c }; break; }
        }
      }
      if (!picked) break;
      if (pullInOne(host, picked.row, picked.col, new Set<number>(), true, false, k, bonusBudget)) bonusFixed += 1;
    }
  }

  const toRow = moved > 0 ? Math.round(rowSum / moved) : 0;
  const toCol = moved > 0 ? Math.round(colSum / moved) : 0;
  host.emit('powerup:used', { type: 'trayRestore', affectedCells: affected, traySlots, effectiveLevel: level });
  host.fx.startSweep();
  host.fx.startPowerupFx('trayRestore', { brushFromSlot: anchorSlot >= 0 ? anchorSlot : (traySlots[0] ?? 0), brushToRow: toRow, brushToCol: toCol });
  host.services?.events.emit(
    VFX_EVENT_BUS_TOPIC,
    fillPowerupVfxEvent(_powerupVfxEvent, {
      powerupKind: 'trayRestore',
      x: 0,
      y: 0,
      toX: 0,
      toY: 0,
      anchorRow: toRow,
      anchorCol: toCol,
      beadCount: moved + bonusFixed,
      durationMs: 560,
    }),
  );
  const label = bonusFixed > 0 ? `扫回 ${moved}+${bonusFixed} 颗` : `扫回 ${moved} 颗`;
  host.fx.powerupVfx.startPlaque(label, 'trayRestore');
  if (host.castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL) {
    host.armCastFreeze(POWERUP_CAST_FREEZE_S);
  }
  finalizeSpend(host, 'trayRestore', source, level);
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
): boolean {
  if (host.mode === 'zen' || host.phase !== 'playing') return false;
  host.cancelSmartSelect();
  host.fx.powerupVfx.clearAiming();
  const level: PowerupLevel = levelOverride !== undefined
    ? normalizePowerupLevel(levelOverride)
    : host.powerupLevels[type];

  if (type === 'trayRestore') {
    return executeTrayAnchored(host, anchorSlot, level);
  }

  const isWindow = type === 'windowRestore';
  const radius = SIEVE_LOCAL_RADIUS_BY_LEVEL[level];
  const sel = isWindow
    ? selectAnchoredWindow(host.grid, anchorRow, anchorCol, WINDOW_RESTORE_DIMS[level])
    : selectLocalIsolatedSieve(host.grid, anchorRow, anchorCol, RANDOM_RESTORE_COUNTS[level], radius);
  const targets = sel.cells;
  if (targets.length === 0) return false;

  const source = tryAuthorizeDirect(host, type);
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
  let fixed = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]!;
    if (!host.grid.isMisplaced(t.row, t.col)) continue;
    if (pullInOne(host, t.row, t.col, protectedKeys, true, !isWindow, i, targets.length)) {
      fixed += 1;
    }
  }

  host.emit('powerup:used', { type, affectedCells: targets, effectiveLevel: level });
  host.fx.startSweep();
  if (isWindow && 'rect' in sel) {
    host.fx.startPowerupFx('windowRestore', { ironRect: sel.rect });
    host.fx.powerupVfx.startPlaque(`归位 ${fixed} 颗`, 'windowRestore');
    host.services?.events.emit(
      VFX_EVENT_BUS_TOPIC,
      fillPowerupVfxEvent(_powerupVfxEvent, {
        powerupKind: 'windowRestore',
        x: 0,
        y: 0,
        rectX: sel.rect.col,
        rectY: sel.rect.row,
        rectW: sel.rect.cols,
        rectH: sel.rect.rows,
        anchorRow,
        anchorCol,
        beadCount: fixed,
        durationMs: 650,
      }),
    );
    if (host.castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL) {
      host.armCastFreeze(POWERUP_CAST_FREEZE_S);
    }
  } else {
    host.fx.powerupVfx.setSievePreview(anchorRow, anchorCol, radius);
    host.fx.startPowerupFx('randomRestore');
    host.fx.powerupVfx.startPlaque(`筛出 ${fixed} 颗`, 'randomRestore');
    host.services?.events.emit(
      VFX_EVENT_BUS_TOPIC,
      fillPowerupVfxEvent(_powerupVfxEvent, {
        powerupKind: 'randomRestore',
        x: 0,
        y: 0,
        radiusPx: radius,
        anchorRow,
        anchorCol,
        beadCount: fixed,
        durationMs: 620,
      }),
    );
  }
  finalizeSpend(host, type, source, level);
  if (host.grid.isComplete()) {
    if (host.mode === 'sprint') host.completeStage();
    else host.transitionToClear();
  }
  return fixed > 0;
}
