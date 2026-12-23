/**
 * G2′ `vfx_solver_restore` — 解环器归位（WXG-T-150 · T-128「动态质感章」落码③）。
 *
 * 规格正本：`art/assets-spec.md` §1.6.2a；毫秒真源：`design/ux/ux-spec.md` §5
 * 「解环器归位 200ms + 120ms/颗、逐颗 80ms 错开」。
 *
 * 三层判据各管一段（与 `scene-vfx.test.ts` 同族）：
 *   ① 包络 = `scene-vfx.ts` 纯函数；
 *   ② 时序 = game 侧队列 —— ⚠️ 本单含**玩法语义变更**（用户 2026-09-17 裁定「甲：
 *      归位延后到相 A 200ms 之后」）⇒ 「同帧零动手 / 到点才动手」是玩法判据，不是观感判据；
 *   ③ 观感 = 命令层（相 A 状态环、T-148 白环的 clamp 几何与点名期退让）。
 */

import { describe, expect, it, vi } from 'vitest';
import { RenderModelBuilder, type DrawCommand, type RectCommand } from '@wxgame/framework';
import {
  BEAD_CELL,
  BEAD_PITCH,
  FILL_POP_MS,
  SOLVER_HINT_MS,
  SOLVER_MAX_CELLS,
  SOLVER_PER_BEAD_MS,
  SOLVER_STAGGER_MS,
  POWERUP_FREE_USES,
  solverSequenceMs,
} from '../src/config/tuning.js';
import { solverBeadProgress, solverHintAlpha } from '../src/view/scene-vfx.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import {
  advancePastSolver,
  createBeadsHarness,
  simpleTestLevel,
  type Harness,
} from './helpers.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import type { BeadsPhase, BeadsSnapshot, GameMode } from '../src/game/state.js';
import {
  SolverFxController,
  recordSolverLand,
  type SolverFxHost,
} from '../src/game/beads-game/solver-fx-queue.js';

/** 暂停面板「继续」按钮中点（同 `in-level-snapshot.test.ts` 判例：走真链退出 PAUSED）。 */
function tapResume(h: Harness): void {
  const b = pausePanelLayout('normal').buttons.find((x) => x.id === 'resume')!;
  h.game.tapDesign((b.rect.xMin + b.rect.xMax) / 2, (b.rect.yMin + b.rect.yMax) / 2);
}

/** 相 A 中点（α 峰值处）与「过门」余量：一律由 tuning 派生，**不写字面毫秒**。 */
const HINT_MID = SOLVER_HINT_MS / 2;
const EPS_MS = 1;
const s = (ms: number): number => ms / 1000;

/** 装配错位局面：满盘就位后做 `swaps` 次异色两两对调 ⇒ 每对 2 颗错位（同 powerups 判据）。 */
function buildMisplaced(h: Harness, swaps: number): { row: number; col: number }[] {
  const grid = h.game.grid;
  const flat: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') flat.push({ row: r, col: c });
    }
  }
  for (const { row, col } of flat) grid.fill(row, col, grid.requiredColor(row, col));
  const used = new Set<number>();
  let done = 0;
  for (let a = 0; a < flat.length && done < swaps; a++) {
    if (used.has(a)) continue;
    for (let b = a + 1; b < flat.length; b++) {
      if (used.has(b)) continue;
      if (
        grid.requiredColor(flat[a]!.row, flat[a]!.col) ===
        grid.requiredColor(flat[b]!.row, flat[b]!.col)
      )
        continue;
      const ba = grid.cell(flat[a]!.row, flat[a]!.col)!.beadColorIdx;
      const bb = grid.cell(flat[b]!.row, flat[b]!.col)!.beadColorIdx;
      grid.setBead(flat[a]!.row, flat[a]!.col, bb);
      grid.setBead(flat[b]!.row, flat[b]!.col, ba);
      used.add(a);
      used.add(b);
      done += 1;
      break;
    }
  }
  const out: { row: number; col: number }[] = [];
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++) if (grid.isMisplaced(r, c)) out.push({ row: r, col: c });
  return out;
}

function mk(saveKey: string): Harness {
  return createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
}

function renderSnap(snap: BeadsSnapshot): readonly DrawCommand[] {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  buildBeadsFrame(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
  return builder.end().commands;
}

/** 该格的描边环命令（`drawStateRing` / 白环都是 stroke-only rect，尺寸 = 格心方形）。 */
function strokesAt(
  cmds: readonly DrawCommand[],
  snap: BeadsSnapshot,
  row: number,
  col: number,
): RectCommand[] {
  const cx = snap.gridLeft + BEAD_CELL / 2 + BEAD_PITCH * col;
  const cy = snap.gridTop - BEAD_CELL / 2 - BEAD_PITCH * row;
  return cmds.filter(
    (c): c is RectCommand =>
      c.kind === 'rect' &&
      c.stroke !== undefined &&
      Math.abs(c.x + c.w / 2 - cx) < 0.01 &&
      Math.abs(c.y + c.h / 2 - cy) < 0.01,
  );
}

const countRects = (cmds: readonly DrawCommand[]): number =>
  cmds.filter((c) => c.kind === 'rect').length;

// ───────────────────────────────────────────── ① 包络（scene-vfx 纯函数）

describe('G2′ 包络（assets-spec §1.6.2a）', () => {
  it('相 A α = 单峰 sin、两端归 0（0 往复 ⇒ 不违 D2），且不越界到相 B', () => {
    expect(solverHintAlpha(0)).toBe(0);
    expect(solverHintAlpha(HINT_MID)).toBeCloseTo(1, 6);
    expect(solverHintAlpha(SOLVER_HINT_MS)).toBe(0);
    expect(solverHintAlpha(SOLVER_HINT_MS + 1)).toBe(0); // 相 B 期恒 0 ⇒ 视图不会拖尾
    let rising = true;
    let prev = 0;
    for (let t = 0; t <= SOLVER_HINT_MS; t += 4) {
      const a = solverHintAlpha(t);
      expect(a).toBeGreaterThanOrEqual(-1e-9);
      expect(a).toBeLessThanOrEqual(1 + 1e-9);
      if (rising && a < prev - 1e-9) rising = false;
      else if (!rising) expect(a).toBeLessThanOrEqual(prev + 1e-9); // 降段单调不增
      prev = a;
    }
    expect(rising).toBe(false); // 确实越过了峰
  });

  it('相 B 逐颗窗口 = [200+80k, +120)，窗口外恒 0、窗口内单调升', () => {
    for (let step = 0; step < SOLVER_MAX_CELLS; step++) {
      const from = SOLVER_HINT_MS + SOLVER_STAGGER_MS * step;
      expect(solverBeadProgress(from, step)).toBe(0); // 到点帧本身仍为 0（未激活哨兵）
      expect(solverBeadProgress(from + EPS_MS, step)).toBeGreaterThan(0);
      expect(solverBeadProgress(from + SOLVER_PER_BEAD_MS, step)).toBe(0); // 走完即归零
      let prev = 0;
      for (let t = from; t <= from + SOLVER_PER_BEAD_MS; t += 8) {
        const p = solverBeadProgress(t, step);
        if (p > 0) expect(p).toBeGreaterThan(prev);
        prev = p;
      }
      // 逐颗之间互不串台：上一颗的窗口里本颗必须为 0。
      expect(solverBeadProgress(from - SOLVER_STAGGER_MS, step)).toBe(0);
    }
  });

  it('总时长单一真源 = `solverSequenceMs`（末颗窗口终点恰等于序列总长）', () => {
    expect(solverSequenceMs(1)).toBe(SOLVER_HINT_MS + FILL_POP_MS);
    expect(solverSequenceMs(SOLVER_MAX_CELLS)).toBe(
      SOLVER_HINT_MS + SOLVER_STAGGER_MS * (SOLVER_MAX_CELLS - 1) + FILL_POP_MS,
    );
    expect(solverSequenceMs(0)).toBe(solverSequenceMs(1)); // 兜底不外溢
    const last = SOLVER_MAX_CELLS - 1;
    const total = solverSequenceMs(SOLVER_MAX_CELLS);
    expect(solverBeadProgress(total, last)).toBe(0);
    expect(solverBeadProgress(total - EPS_MS, last)).toBeGreaterThan(0);
  });
});

// ─────────────────────────── ② game 侧时序（裁定「甲」：先预警 → 后动手）

describe('G2′ 时序 · 相 A 只点名不动手（玩法语义变更）', () => {
  it('同帧：扣次 + 发 `powerup:used`（载荷 = 点名格）但棋盘零写、零 `bead:placed`', () => {
    const h = mk('wxgame.beads.test.g2-arm');
    const misplaced = buildMisplaced(h, 1);
    const before = h.game.grid.misplacedCount;

    expect(h.game.usePowerup('windowRestore')).toBe(true);
    expect(h.game.powerups.freeUses('windowRestore')).toBe(POWERUP_FREE_USES - 1);
    expect(h.last<{ affectedCells: { row: number; col: number }[] }>('powerup:used')!.affectedCells)
      .toEqual(misplaced); // v1.95：windowRestore 点名窗口内全部错位珠（测试盘 = 整盘）
    expect(h.game.grid.misplacedCount).toBe(before); // 棋盘未动
    expect(h.count('bead:placed')).toBe(0);
    expect(h.count('level:cleared')).toBe(0);
    const snap = h.game.snapshot;
    expect(snap.solverCellCount).toBe(misplaced.length);
    expect(snap.solverCellRows[0]).toBe(misplaced[0]!.row);
    expect(snap.solverCellCols[0]).toBe(misplaced[0]!.col);
    expect(snap.solverProgress).toBe(0); // 上弦帧哨兵（与 G1/G3 同族约定）
  });

  it('到点前 0 落子、到点后归位 ⇒ 200ms 门是玩法提交时刻而非观感时长', () => {
    const h = mk('wxgame.beads.test.g2-gate');
    buildMisplaced(h, 1);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.advance(s(SOLVER_HINT_MS - EPS_MS));
    expect(h.count('bead:placed')).toBe(0);
    expect(h.game.grid.misplacedCount).toBe(2);
    h.advance(s(2 * EPS_MS));
    expect(h.count('bead:placed')).toBeGreaterThan(0);
    expect(h.game.grid.misplacedCount).toBe(0);
  });

  it('逐颗错开 80ms：点名多颗时落子事件数随各颗到点单调不减', () => {
    const h = mk('wxgame.beads.test.g2-stagger');
    buildMisplaced(h, 4); // 8 颗错位 < RANDOM_RESTORE_COUNT(12) ⇒ 不足不补点名 8
    expect(h.game.usePowerup('randomRestore')).toBe(true);
    expect(h.game.snapshot.solverCellCount).toBe(8);
    let prev = 0;
    for (let step = 0; step < 8; step++) {
      h.advance(s(SOLVER_STAGGER_MS));
      const now = h.count('bead:placed');
      expect(now).toBeGreaterThanOrEqual(prev);
      prev = now;
    }
    expect(prev).toBeGreaterThan(0);
    expect(prev).toBeLessThanOrEqual(8 * 2); // 每步至多 2 格（交换）
  });

  it('序列末零残留：progress / counts / 三数组全部复位', () => {
    const h = mk('wxgame.beads.test.g2-reset');
    buildMisplaced(h, 1);
    expect(h.game.usePowerup('randomRestore')).toBe(true);
    advancePastSolver(h, 2);
    const snap = h.game.snapshot;
    expect(snap.solverProgress).toBe(0);
    expect(snap.solverCellCount).toBe(0);
    expect(snap.solverLandCount).toBe(0);
    expect(snap.solverCellRows.every((r) => r === -1)).toBe(true);
    expect(snap.solverLandRows.every((r) => r === -1)).toBe(true);
    expect(snap.solverLandSteps.every((v) => v === -1)).toBe(true);
  });

  it('过关判定排在序列末（先看归位动画，再进 G4 庆祝 —— 裁定 1 同族）', () => {
    const h = mk('wxgame.beads.test.g2-clear');
    buildMisplaced(h, 1);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.advance(s(HINT_MID));
    expect(h.game.phase).toBe('playing');
    expect(h.count('level:cleared')).toBe(0);
    advancePastSolver(h);
    expect(h.game.phase).toBe('level-clear');
    expect(h.count('level:cleared')).toBe(1);
  });

  it('预警窗口内局面已变（该珠已被复位）⇒ 相 B 静默跳过，零落子零警告式误写', () => {
    const h = mk('wxgame.beads.test.g2-skip');
    const misplaced = buildMisplaced(h, 1);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.advance(s(HINT_MID));
    // 模拟「玩家自己先动手」：直接把点名珠复位（不发事件、不动其它格）。
    const target = misplaced[0]!;
    h.game.grid.setBead(target.row, target.col, h.game.grid.requiredColor(target.row, target.col));
    const placedBefore = h.count('bead:placed');
    advancePastSolver(h);
    expect(h.count('bead:placed')).toBe(placedBefore);
    expect(h.game.snapshot.solverProgress).toBe(0); // 队列仍按时收尾，不悬挂
  });

  it('PAUSED ⇒ 冻结不作废（道具已扣次，不该因一次暂停丢掉归位）', () => {
    const h = mk('wxgame.beads.test.g2-pause');
    buildMisplaced(h, 1);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.game.onPause(); // → PAUSED
    expect(h.game.phase).toBe('paused');
    h.advance(2);
    expect(h.game.snapshot.solverProgress).toBe(0); // 未推进（首帧哨兵）
    expect(h.count('bead:placed')).toBe(0);
    tapResume(h);
    expect(h.game.phase).toBe('playing');
    advancePastSolver(h);
    expect(h.game.grid.misplacedCount).toBe(0);
    expect(h.count('bead:placed')).toBeGreaterThan(0);
  });

  it('换关 / 重试 ⇒ 在途队列作废（不得拿旧格坐标动新棋盘）', () => {
    const h = mk('wxgame.beads.test.g2-invalidate');
    buildMisplaced(h, 1);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.advance(s(HINT_MID));
    h.game.goToLevel(0); // 重装配（`_setupLevel`）⇒ 新空盘
    const placedBefore = h.count('bead:placed');
    advancePastSolver(h);
    expect(h.count('bead:placed')).toBe(placedBefore);
    expect(h.game.snapshot.solverCellCount).toBe(0);
  });
});

// ─────────────────────────────── ③ 观感（clamp 几何 / 点名期互斥 / D1）

describe('G2′ 观感 · 相 A 状态环（T-148 白环已随 WXG-T-165 真机反馈移除）', () => {
  it('D1 不关停相 A（纯 α 通道）：`reduceMotion` 下状态环照旧在场', () => {
    const h = mk('wxgame.beads.test.g2-d1');
    buildMisplaced(h, 1);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    h.advance(s(HINT_MID));
    const snap = h.game.snapshot;
    const withMotion = renderSnap({ ...snap, reduceMotion: false });
    const without = renderSnap({ ...snap, reduceMotion: true });
    const row = snap.solverCellRows[0]!;
    const col = snap.solverCellCols[0]!;
    expect(strokesAt(without, snap, row, col).filter((c) => c.stroke === DEFAULT_PALETTE.slotBorder))
      .toHaveLength(1);
    expect(countRects(withMotion)).toBe(countRects(without)); // 相 A 期 D1 零增减
  });
});

// ─────────────────────────────── ④ SolverFxController 独立单测（Wave B4a）

function makeSolverHost(opts: {
  phase?: BeadsPhase;
  mode?: GameMode;
  gridComplete?: boolean;
  solveResult?: boolean;
} = {}) {
  const state = {
    phase: (opts.phase ?? 'playing') as BeadsPhase,
    mode: (opts.mode ?? 'normal') as GameMode,
    gridComplete: opts.gridComplete ?? false,
    solveResult: opts.solveResult ?? true,
    calls: [] as { row: number; col: number; step: number }[],
    completeStage: 0,
    transitionToClear: 0,
  };
  const host: SolverFxHost = {
    get phase() { return state.phase; },
    get mode() { return state.mode; },
    solveMisplaced(row, col, _fx, step) {
      state.calls.push({ row, col, step });
      return state.solveResult;
    },
    isGridComplete() { return state.gridComplete; },
    completeStage() { state.completeStage += 1; },
    transitionToClear() { state.transitionToClear += 1; },
  };
  return { state, ctrl: new SolverFxController(host) };
}

describe('SolverFxController 独立单测（Wave B4a · WXG-T-1378）', () => {
  it('arm 空列表早退：不建队列、不激活', () => {
    const { ctrl } = makeSolverHost();
    ctrl.arm([]);
    expect(ctrl.current).toBeNull();
    expect(ctrl.active).toBe(false);
  });

  it('arm 定长缓冲：截断到 SOLVER_MAX_CELLS、未用槽为 -1、kind 仅透传 windowRestore/randomRestore', () => {
    const { ctrl } = makeSolverHost();
    const many = Array.from({ length: SOLVER_MAX_CELLS + 5 }, (_, i) => ({ row: 0, col: i }));
    ctrl.arm(many, 'windowRestore');
    const fx = ctrl.current!;
    expect(fx.count).toBe(SOLVER_MAX_CELLS);
    expect(fx.totalMs).toBe(solverSequenceMs(SOLVER_MAX_CELLS));
    expect(fx.cellRows).toHaveLength(SOLVER_MAX_CELLS);
    expect(fx.cellCols).toHaveLength(SOLVER_MAX_CELLS);
    expect(fx.cellRows[SOLVER_MAX_CELLS - 1]).toBe(0);
    expect(fx.cellCols[SOLVER_MAX_CELLS - 1]).toBe(SOLVER_MAX_CELLS - 1);
    expect(fx.landRows).toHaveLength(SOLVER_MAX_CELLS * 2);
    expect(fx.landRows.every((v) => v === -1)).toBe(true);
    expect(fx.kind).toBe('windowRestore');

    ctrl.arm([{ row: 1, col: 2 }, { row: 3, col: 4 }]);
    expect(ctrl.current!.cellRows[0]).toBe(1);
    expect(ctrl.current!.cellRows[1]).toBe(3);
    expect(ctrl.current!.cellRows[2]).toBe(-1);
    expect(ctrl.current!.cellCols[2]).toBe(-1);
    expect(ctrl.current!.kind).toBeUndefined();

    ctrl.arm([{ row: 0, col: 0 }], 'randomRestore');
    expect(ctrl.current!.kind).toBe('randomRestore');
    ctrl.arm([{ row: 0, col: 0 }], 'trayRestore');
    expect(ctrl.current!.kind).toBeUndefined();
  });

  it('paused 冻结不作废：不推进、仍 active，恢复 playing 后继续推进', () => {
    const { ctrl, state } = makeSolverHost();
    ctrl.arm([{ row: 0, col: 0 }]);
    state.phase = 'paused';
    ctrl.step(1);
    expect(ctrl.active).toBe(true);
    expect(ctrl.current!.elapsedMs).toBe(0);
    expect(state.calls).toHaveLength(0);
    state.phase = 'playing';
    ctrl.step(s(SOLVER_HINT_MS + EPS_MS));
    expect(state.calls).toHaveLength(1);
  });

  it('非 playing 相位作废队列：不动棋盘、不发告警', () => {
    for (const phase of ['boot', 'level-clear', 'game-over', 'finish'] as BeadsPhase[]) {
      const { ctrl, state } = makeSolverHost();
      ctrl.arm([{ row: 0, col: 0 }], 'randomRestore');
      state.phase = phase;
      const warn = vi.spyOn(console, 'warn');
      ctrl.step(10);
      expect(ctrl.active).toBe(false);
      expect(ctrl.current).toBeNull();
      expect(state.calls).toHaveLength(0);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    }
  });

  it('大 dt while 追帧：一帧内按到点顺序执行全部点名格', () => {
    const { ctrl, state } = makeSolverHost();
    ctrl.arm([{ row: 1, col: 2 }, { row: 3, col: 4 }, { row: 5, col: 6 }]);
    ctrl.step(10);
    expect(state.calls).toEqual([
      { row: 1, col: 2, step: 0 },
      { row: 3, col: 4, step: 1 },
      { row: 5, col: 6, step: 2 },
    ]);
    expect(ctrl.active).toBe(false);
  });

  it('solved === 0 ⇒ 序列末 console.warn 原文并保持不作废过关', () => {
    const { ctrl, state } = makeSolverHost({ solveResult: false, gridComplete: true });
    ctrl.arm([{ row: 0, col: 0 }, { row: 1, col: 1 }], 'randomRestore');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    ctrl.step(10);
    expect(warn).toHaveBeenCalledWith('[beads] S6 解环器点名 2 格、实际归位 0 格');
    expect(ctrl.active).toBe(false);
    expect(state.completeStage).toBe(0);
    expect(state.transitionToClear).toBe(0);
    warn.mockRestore();
  });

  it('序列末过关：sprint ⇒ completeStage，normal ⇒ transitionToClear；未完成不触发', () => {
    const sprint = makeSolverHost({ mode: 'sprint', gridComplete: true });
    sprint.ctrl.arm([{ row: 0, col: 0 }]);
    sprint.ctrl.step(10);
    expect(sprint.state.completeStage).toBe(1);
    expect(sprint.state.transitionToClear).toBe(0);

    const normal = makeSolverHost({ mode: 'normal', gridComplete: true });
    normal.ctrl.arm([{ row: 0, col: 0 }]);
    normal.ctrl.step(10);
    expect(normal.state.completeStage).toBe(0);
    expect(normal.state.transitionToClear).toBe(1);

    const notComplete = makeSolverHost({ gridComplete: false });
    notComplete.ctrl.arm([{ row: 0, col: 0 }]);
    notComplete.ctrl.step(10);
    expect(notComplete.state.completeStage).toBe(0);
    expect(notComplete.state.transitionToClear).toBe(0);
    expect(notComplete.ctrl.active).toBe(false);
  });

  it('reset 清空队列，之后 step 无操作', () => {
    const { ctrl, state } = makeSolverHost();
    ctrl.arm([{ row: 0, col: 0 }]);
    expect(ctrl.active).toBe(true);
    ctrl.reset();
    expect(ctrl.current).toBeNull();
    expect(ctrl.active).toBe(false);
    ctrl.step(10);
    expect(state.calls).toHaveLength(0);
  });

  it('定长池复用：连续 arm 与完成后重臂均复用同一槽与 5 数组引用', () => {
    const { ctrl } = makeSolverHost();
    ctrl.arm([{ row: 1, col: 2 }, { row: 3, col: 4 }], 'windowRestore');
    const first = ctrl.current!;
    const refs = [
      first.cellRows,
      first.cellCols,
      first.landRows,
      first.landCols,
      first.landSteps,
    ] as const;
    ctrl.step(10); // 序列完成 ⇒ active=false
    expect(ctrl.active).toBe(false);
    expect(ctrl.current).toBeNull();

    ctrl.arm([{ row: 5, col: 6 }], 'randomRestore');
    const second = ctrl.current!;
    expect(second).toBe(first);
    expect(second.cellRows).toBe(refs[0]);
    expect(second.cellCols).toBe(refs[1]);
    expect(second.landRows).toBe(refs[2]);
    expect(second.landCols).toBe(refs[3]);
    expect(second.landSteps).toBe(refs[4]);
    expect(second.count).toBe(1);
    expect(second.cellRows[0]).toBe(5);
    expect(second.cellCols[0]).toBe(6);
    expect(second.cellRows[1]).toBe(-1);
    expect(second.cellCols[1]).toBe(-1);
    expect(second.kind).toBe('randomRestore');
  });

  it('满容量 + recordSolverLand 后短 arm：尾槽与 land* 残留全归 -1、标量复位', () => {
    const { ctrl } = makeSolverHost();
    const many = Array.from({ length: SOLVER_MAX_CELLS }, (_, i) => ({ row: 1, col: i }));
    ctrl.arm(many, 'windowRestore');
    const fx = ctrl.current!;
    fx.elapsedMs = 123;
    fx.step = 7;
    fx.solved = 3;
    recordSolverLand(fx, 0, 2, 3);
    recordSolverLand(fx, 1, 4, 5);
    recordSolverLand(fx, 2, 6, 7);
    expect(fx.landCount).toBe(3);

    ctrl.arm([{ row: 8, col: 9 }, { row: 10, col: 11 }]);
    expect(ctrl.current).toBe(fx);
    expect(fx.count).toBe(2);
    expect(fx.elapsedMs).toBe(0);
    expect(fx.totalMs).toBe(solverSequenceMs(2));
    expect(fx.step).toBe(0);
    expect(fx.solved).toBe(0);
    expect(fx.landCount).toBe(0);
    expect(fx.kind).toBeUndefined();
    expect(fx.cellRows[0]).toBe(8);
    expect(fx.cellCols[0]).toBe(9);
    expect(fx.cellRows[1]).toBe(10);
    expect(fx.cellCols[1]).toBe(11);
    expect(fx.cellRows.slice(2).every((v) => v === -1)).toBe(true);
    expect(fx.cellCols.slice(2).every((v) => v === -1)).toBe(true);
    expect(fx.landRows.every((v) => v === -1)).toBe(true);
    expect(fx.landCols.every((v) => v === -1)).toBe(true);
    expect(fx.landSteps.every((v) => v === -1)).toBe(true);
  });

  it('arm([]) 早退：不破坏既有 _active 与槽内容', () => {
    const { ctrl } = makeSolverHost();
    ctrl.arm([{ row: 1, col: 2 }, { row: 3, col: 4 }], 'randomRestore');
    const fx = ctrl.current!;
    ctrl.step(s(SOLVER_HINT_MS + EPS_MS));
    const elapsed = fx.elapsedMs;
    const step = fx.step;
    expect(ctrl.active).toBe(true);

    ctrl.arm([]);
    expect(ctrl.active).toBe(true);
    expect(ctrl.current).toBe(fx);
    expect(fx.count).toBe(2);
    expect(fx.elapsedMs).toBe(elapsed);
    expect(fx.step).toBe(step);
    expect(fx.cellRows[0]).toBe(1);
    expect(fx.cellRows[1]).toBe(3);
    expect(fx.cellCols[0]).toBe(2);
    expect(fx.cellCols[1]).toBe(4);
    expect(fx.kind).toBe('randomRestore');
  });

  it('recordSolverLand 写入 land* 并在越界时静默丢弃', () => {
    const { ctrl } = makeSolverHost();
    ctrl.arm([{ row: 0, col: 0 }]);
    const fx = ctrl.current!;
    const cap = fx.landRows.length;
    recordSolverLand(fx, 0, 2, 3);
    recordSolverLand(fx, 1, 4, 5);
    expect(fx.landCount).toBe(2);
    expect(fx.landRows[0]).toBe(2);
    expect(fx.landCols[0]).toBe(3);
    expect(fx.landSteps[0]).toBe(0);
    expect(fx.landRows[1]).toBe(4);
    expect(fx.landCols[1]).toBe(5);
    expect(fx.landSteps[1]).toBe(1);

    for (let i = fx.landCount; i < cap; i++) recordSolverLand(fx, i, 8, 9);
    expect(fx.landCount).toBe(cap);
    expect(fx.landRows[cap - 1]).toBe(8);
    expect(() => recordSolverLand(fx, 99, 7, 7)).not.toThrow();
    expect(fx.landCount).toBe(cap);
    expect(fx.landRows[cap - 1]).toBe(8);
    expect(fx.landRows[cap - 2]).toBe(8);
  });
});
