import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, type BlitCommand, type RenderModel } from '@wxgame/framework';
import {
  DEFAULT_TUNING,
  FLIGHT_ARC_MAX_PX,
  FLIGHT_BOARD_TO_BOARD_MS,
  FLIGHT_BOARD_TO_TRAY_MS,
  FLIGHT_KIND_BOARD_TO_BOARD,
  FLIGHT_KIND_BOARD_TO_TRAY,
  FLIGHT_KIND_TRAY_TO_BOARD,
  FLIGHT_PLACE_BEZIER_SPREAD_MS,
  FLIGHT_POOL_MAX,
  FLIGHT_TRAY_TO_BOARD_MS,
  placementFlightDelayMs,
  TRAY_COLS,
  TRAY_SHIFT_MS,
  TRAY_SHIFT_STAGGER_MAX_MS,
  trayLayout,
} from '../src/config/tuning.js';
import { drawTray } from '../src/view/play-page/draw-tray.js';
import { DBG_HIDE_HUD } from '../src/config/debug-flags.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { createSnapshot } from '../src/game/state.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

const FRAME = 1 / 60;

function snapOf(fx: FeedbackFx) {
  const snap = createSnapshot(DEFAULT_TUNING);
  fx.writeSnapshot(snap);
  return snap;
}

/** 复刻生产 update 的两段调用；飞行只允许在第二段推进一次。 */
function stepFx(fx: FeedbackFx, dt: number): void {
  fx.stepLandings(dt);
  fx.stepPresentation(dt, false);
}

function render(snap: ReturnType<typeof createSnapshot>): RenderModel {
  const builder = new RenderModelBuilder(750, 1334);
  builder.begin();
  drawPlayPage(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
  return builder.end();
}

function beadBlits(model: RenderModel): BlitCommand[] {
  return model.commands.filter(
    (c): c is BlitCommand => c.kind === 'blit' && c.textureId === 'tex:bead',
  );
}

function trayPoint(slot: number): { x: number; y: number } {
  // 基础 12 槽 + 1 行虚线预览：与 drawTray/drawFlights 的 rows 同源。
  const lay = trayLayout(2);
  return {
    x: lay.slotCenterX(slot % TRAY_COLS),
    y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)),
  };
}

function boardPoint(snap: ReturnType<typeof createSnapshot>, row: number, col: number): { x: number; y: number } {
  return {
    x: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col,
    y: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row,
  };
}

function emptyHarness(saveKey: string): Harness {
  const h = createBeadsHarness({
    noAssemble: true,
    levels: [simpleTestLevel({ pattern: ['111113', '222223', '111113', '222223', '111113'] })],
    saveKey,
  });
  h.game.goToLevel(0);
  return h;
}

afterEach(() => setBeadTintRuntime(undefined));

describe('TODO-FLOW-04 · 定长飞行池', () => {
  it('容量为 32；第 33 颗取回拒绝入池但立即落位，⛔ 不奏落子触底拍（取回零发声）', () => {
    const beats: number[] = [];
    const fx = new FeedbackFx({ playing: true, placeBeat: (rate) => beats.push(rate) });
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      expect(fx.pushBoardToTray(0, i, i, 1, i, FLIGHT_POOL_MAX)).toBe(true);
    }
    expect(fx.pushBoardToTray(1, 0, 0, 2, 0, 1)).toBe(false);
    // `[WXG-T-1154 · P0-3]` 旧口径把取回（`BOARD_TO_TRAY`）也当落子奏 `placeBeat`（误音）；
    // 修正为**负向断言**：取回路径触底（含池满立即落位）恒 0 记落子音。
    expect(beats, '取回飞行不得奏落子触底拍').toHaveLength(0);
    stepFx(fx, (FLIGHT_BOARD_TO_TRAY_MS + 1) / 1000);
    expect(beats, '取回飞行触底同样零发声').toHaveLength(0);
    const snap = snapOf(fx);
    expect(snap.flightCount).toBe(FLIGHT_POOL_MAX);
    expect(snap.flightKinds[0]).toBe(1);
    expect(snap.flightKinds[FLIGHT_POOL_MAX - 1]).toBe(1);
    expect(snap.flightColors[FLIGHT_POOL_MAX - 1]).toBe(1);
  });

  it('I1：池满优先回收已触底回弹槽 ⇒ 新珠入池飞行（⛔ 不再原地落座，2026-12-05 用户报「豆子直接出现在空槽」）', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-i1-pool-full');
    const base = h.game.snapshot;
    const fx = new FeedbackFx({ playing: true });
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      expect(fx.pushBoardToBoard(0, i, 4, i, 1, 0, 1)).toBe(true);
    }
    // 同拍起飞后推进至全部 32 槽刚好触底进入 fillPop 回弹期（第 33 颗应回收回弹槽照常飞行）。
    stepFx(fx, (FLIGHT_BOARD_TO_BOARD_MS + 1) / 1000);
    expect(snapOf(fx).flightCount).toBe(FLIGHT_POOL_MAX);

    fx.pushGroupLand(1, 1, 1);
    // 32 槽全部已触底走 fillPop（回弹期不画飞行珠）⇒ 第 33 颗应回收一格照常飞行。
    expect(fx.pushTrayToBoard(0, 1, 1, 2, 1, 2)).toBe(true);
    const snap = snapOf(fx);
    expect(snap.flightCount).toBe(FLIGHT_POOL_MAX); // 回收一格即刻被新飞行补满
    let flying = false;
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      if (
        snap.flightKinds[i] === FLIGHT_KIND_TRAY_TO_BOARD &&
        snap.flightToRows[i] === 1 &&
        snap.flightToCols[i] === 1 &&
        snap.flightProgress[i]! < 1
      ) flying = true;
    }
    expect(flying, '新珠必须处于在途飞行（⛔ 直接出现在目标槽）').toBe(true);

    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    fx.writeSnapshot(base);
    const blits = beadBlits(render(base));
    expect(blits).toHaveLength(1);
    const from = trayPoint(0);
    expect(blits[0]!.x + blits[0]!.w / 2).toBeCloseTo(from.x, 6);
    expect(blits[0]!.y + blits[0]!.h / 2).toBeCloseTo(from.y, 6);
  });

  it('I1b：池满且全部在途（单帧 >32 极端并发）⇒ 仍原地落座并作废旧队列项', () => {
    const fx = new FeedbackFx({ playing: true });
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
      expect(fx.pushBoardToBoard(0, i, 4, i, 1, i, FLIGHT_POOL_MAX)).toBe(true);
    }
    fx.pushGroupLand(1, 1, 1);
    expect(fx.pushTrayToBoard(0, 1, 1, 2, 1, 2)).toBe(false);
    expect(snapOf(fx).groupLandRows[0], '旧动画不得继续遮住已到达目标').toBe(-1);
  });

  it('C1：槽 0 先回收后，物理槽 1 的活跃飞行仍必须可见', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-c1-hole');
    const base = h.game.snapshot;
    const fx = new FeedbackFx({ playing: true });
    expect(fx.pushBoardToTray(0, 0, 0, 1, 0, 1)).toBe(true);
    stepFx(fx, 0.14);
    expect(fx.pushBoardToTray(0, 1, 1, 2, 0, 1)).toBe(true);
    stepFx(fx, 0.165);
    expect(snapOf(fx).flightCount).toBe(1);

    fx.writeSnapshot(base);
    expect(base.flightCount).toBe(1);
    expect(base.flightKinds[0]).toBe(0);
    expect(base.flightKinds[1]).toBe(FLIGHT_KIND_BOARD_TO_TRAY);
    expect(base.flightProgress[1]).toBeLessThan(1);
    expect(base.reduceMotion).toBe(false);

    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    const blits = beadBlits(render(base));
    expect(blits).toHaveLength(1);
    const from = boardPoint(base, 0, 1);
    const to = trayPoint(1);
    const progress = base.flightProgress[1]!;
    const eased = 1 - (1 - progress) * (1 - progress);
    const arc = Math.max(18, Math.min(FLIGHT_ARC_MAX_PX, Math.hypot(to.x - from.x, to.y - from.y) * 0.18));
    expect(blits[0]!.x + blits[0]!.w / 2).toBeCloseTo(from.x + (to.x - from.x) * eased, 6);
    expect(blits[0]!.y + blits[0]!.h / 2).toBeCloseTo(
      from.y + (to.y - from.y) * eased + Math.sin(Math.PI * eased) * arc,
      6,
    );
  });

  it('三路径独立生命周期，多批并发不互截', () => {
    const fx = new FeedbackFx({ playing: true });
    expect(fx.pushBoardToTray(0, 0, 0, 1, 0, 1)).toBe(true);
    expect(fx.pushTrayToBoard(1, 1, 1, 2, 0, 1)).toBe(true);
    expect(fx.pushBoardToBoard(2, 2, 3, 3, 3, 0, 1)).toBe(true);
    stepFx(fx,0.05);
    const mid = snapOf(fx);
    expect(mid.flightCount).toBe(3);
    expect(mid.flightKinds.slice(0, 3)).toEqual([1, 2, 3]);
    expect(mid.flightProgress[0]).toBeGreaterThan(0);
    expect(mid.flightProgress[1]).toBeGreaterThan(0);
    expect(mid.flightProgress[2]).toBeGreaterThan(0);
    stepFx(fx,1);
    expect(snapOf(fx).flightCount).toBe(0);
  });

  it('三路径时长落在需求区间；轻线性珠帘队列中后段保持 ≥16ms 间距', () => {
    expect(FLIGHT_BOARD_TO_TRAY_MS).toBeGreaterThanOrEqual(200);
    expect(FLIGHT_BOARD_TO_TRAY_MS).toBeLessThanOrEqual(240);
    expect(FLIGHT_TRAY_TO_BOARD_MS).toBeGreaterThanOrEqual(200);
    expect(FLIGHT_TRAY_TO_BOARD_MS).toBeLessThanOrEqual(240);
    expect(FLIGHT_BOARD_TO_BOARD_MS).toBeGreaterThanOrEqual(140);
    expect(FLIGHT_BOARD_TO_BOARD_MS).toBeLessThanOrEqual(180);

    const toTray = new FeedbackFx({ playing: true });
    for (let i = 0; i < 6; i++) toTray.pushBoardToTray(0, i, i, 1, i, 6);
    const delay5 = placementFlightDelayMs(5);
    stepFx(toTray, (FLIGHT_BOARD_TO_TRAY_MS + delay5 - 2) / 1000);
    expect(snapOf(toTray).flightProgress[5]).toBeLessThan(1);
    stepFx(toTray, 4 / 1000);
    expect(snapOf(toTray).flightPopProgress[5]).toBeGreaterThan(0);

    const toBoard = new FeedbackFx({ playing: true });
    for (let i = 0; i < 8; i++) toBoard.pushTrayToBoard(i, 0, i, 1, i, 8);
    const delay7 = placementFlightDelayMs(7);
    stepFx(toBoard, (FLIGHT_TRAY_TO_BOARD_MS + delay7 - 2) / 1000);
    expect(snapOf(toBoard).flightProgress[7]).toBeLessThan(1);
    stepFx(toBoard, 4 / 1000);
    expect(snapOf(toBoard).flightPopProgress[7]).toBeGreaterThan(0);

    // 轻线性珠帘队列特性：前段略疏、中后段保持 ≥16ms 均匀排队，≥20 颗收束至总跨度上限。
    const gap01 = placementFlightDelayMs(1) - placementFlightDelayMs(0);
    const gap9_10 = placementFlightDelayMs(10) - placementFlightDelayMs(9);
    expect(gap01).toBeGreaterThan(gap9_10);
    expect(gap9_10).toBeGreaterThanOrEqual(16);
    expect(placementFlightDelayMs(20)).toBe(FLIGHT_PLACE_BEZIER_SPREAD_MS);
    expect(placementFlightDelayMs(30)).toBe(FLIGHT_PLACE_BEZIER_SPREAD_MS);
  });

  it('盘→盘严格保留 planConsumeOrder → planGroupFill 的逐颗配对', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-pair');
    expect(h.game.grid.fill(0, 0, 2)).toBe(true);
    expect(h.game.grid.fill(0, 1, 2)).toBe(true);
    expect(h.game.selectBoardBead(0, 0)).toBe(true);
    const anchor = h.game.snapshot;
    const fromRows = Array.from(anchor.boardGroupRows.slice(0, anchor.boardGroupCount));
    const fromCols = Array.from(anchor.boardGroupCols.slice(0, anchor.boardGroupCount));
    expect(fromRows).toEqual([0, 0]);
    expect(fromCols).toEqual([0, 1]);

    expect(h.game.tapGridCell(1, 0)).toBe(true);
    const snap = h.game.snapshot;
    expect(snap.flightCount).toBe(2);
    expect(Array.from(snap.flightFromRows.slice(0, 2))).toEqual(fromRows);
    expect(Array.from(snap.flightFromCols.slice(0, 2))).toEqual(fromCols);
    expect(Array.from(snap.flightToRows.slice(0, 2))).toEqual([1, 1]);
    expect(Array.from(snap.flightToCols.slice(0, 2))).toEqual([0, 1]);
  });
});

describe('TODO-FLOW-04 · 首帧隐藏、落座与屏外退化', () => {
  it('数据第 0 帧即提交；目标隐藏，飞行珠从托盘飞向盘面；事件载荷不变', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-frame0');
    const row = 1;
    const col = 1;
    const color = h.game.grid.requiredColor(row, col);
    const slot = h.game.giveTrayBead(color);
    expect(slot).toBeGreaterThanOrEqual(0);
    expect(h.game.selectTraySlot(slot)).toBe(true);
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });

    expect(h.game.tapGridCell(row, col)).toBe(true);
    const snap = h.game.snapshot;
    expect(snap.cells[row * snap.gridCols + col]?.state).toBe('filled');
    expect(snap.flightCount).toBe(1);
    expect(snap.flightKinds[0]).toBe(2);
    expect(snap.flightProgress[0]).toBe(0);
    expect(h.last('bead:placed')).toEqual({ row, col, colorIdx: color, slot });

    const blits = beadBlits(render(snap));
    expect(blits).toHaveLength(1);
    const from = trayPoint(slot);
    expect(blits[0]!.x + blits[0]!.w / 2).toBeCloseTo(from.x, 6);
    expect(blits[0]!.y + blits[0]!.h / 2).toBeCloseTo(from.y, 6);
  });

  it('C2：生产 update 在 LEVEL_CLEAR 每帧只推进飞行一次', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-c2-single-step');
    for (let row = 0; row < h.game.grid.rows; row++) {
      for (let col = 0; col < h.game.grid.cols; col++) {
        if (row === 0 && col === 0) continue;
        expect(h.game.grid.fill(row, col, h.game.grid.requiredColor(row, col))).toBe(true);
      }
    }
    const slot = h.game.giveTrayBead(h.game.grid.requiredColor(0, 0));
    expect(h.game.selectTraySlot(slot)).toBe(true);
    expect(h.game.tapGridCell(0, 0)).toBe(true);
    expect(h.game.snapshot.phase).toBe('level-clear');
    expect(h.game.snapshot.flightCount).toBe(1);

    h.advance(0.075);
    // 时长断言：5 帧 ×16.7ms ≈ 83ms ⇒ 单步进度 ≈0.54。旧双推进缺陷下 4–5 帧量化都会
    // 得到 ≥0.87 甚至已触底，0.6 上界对量化不敏感，稳判「每帧只推进一次」。
    const progress = h.game.snapshot.flightProgress[0]!;
    expect(progress, '飞行必须已推进').toBeGreaterThan(0);
    expect(progress, '83ms 只允许单步进度（≈0.54），不得双倍速').toBeLessThan(0.6);
    h.advance(FLIGHT_TRAY_TO_BOARD_MS / 1000);
    expect(h.game.snapshot.flightPopProgress[0], '随后仍应在正常时刻进入 fillPop').toBeGreaterThan(0);
  });

  it('到达后恢复目标并接 fillPop；pop 窗口内不再画飞行珠', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-arrival');
    const slot = h.game.giveTrayBead(h.game.grid.requiredColor(1, 1));
    h.game.selectTraySlot(slot);
    h.game.tapGridCell(1, 1);
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    h.advance((FLIGHT_TRAY_TO_BOARD_MS + 20) / 1000);
    const snap = h.game.snapshot;
    expect(snap.flightProgress[0]).toBe(1);
    expect(snap.flightPopProgress[0]).toBeGreaterThan(0);
    const blits = beadBlits(render(snap));
    expect(blits).toHaveLength(1);
    const to = boardPoint(snap, 1, 1);
    expect(blits[0]!.x + blits[0]!.w / 2).toBeCloseTo(to.x, 6);
    expect(blits[0]!.y + blits[0]!.h / 2).toBeCloseTo(to.y, 6);
  });

  it('reduceMotion：不画弧线，目标原地出现', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-reduce');
    h.game.applySettingsAction('toggle-reduce-motion');
    const slot = h.game.giveTrayBead(h.game.grid.requiredColor(1, 1));
    h.game.selectTraySlot(slot);
    h.game.tapGridCell(1, 1);
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    const snap = h.game.snapshot;
    const blits = beadBlits(render(snap));
    expect(blits).toHaveLength(1);
    const to = boardPoint(snap, 1, 1);
    expect(blits[0]!.x + blits[0]!.w / 2).toBeCloseTo(to.x, 6);
    expect(blits[0]!.y + blits[0]!.h / 2).toBeCloseTo(to.y, 6);
  });

  it('屏外退化：盘→托 / 盘→盘屏外起点钳到屏幕边缘飞入；托→盘屏外目标直接落座', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-offscreen');
    const base = h.game.snapshot;
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });

    const toTray = {
      ...base,
      flightCount: 1,
      flightKinds: [1, ...base.flightKinds.slice(1)],
      flightFromRows: [999, ...base.flightFromRows.slice(1)],
      flightFromCols: [999, ...base.flightFromCols.slice(1)],
      flightToRows: [-1, ...base.flightToRows.slice(1)],
      flightToCols: [-1, ...base.flightToCols.slice(1)],
      flightSlots: [0, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0.5, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    const tray = trayPoint(0);
    // `[BUGFIX 2026-12-05]` 屏外起点 ⇒ 钳到屏幕边缘飞入（⛔ 不再静止画在目标槽）。
    const half = base.gridCell / 2;
    const rawFrom = boardPoint(toTray, 999, 999);
    const clampedX = Math.min(Math.max(rawFrom.x, half), 750 - half);
    const clampedY = Math.min(Math.max(rawFrom.y, half), 1334 - half);
    const eased = 1 - (1 - 0.5) * (1 - 0.5);
    const arcTray = Math.max(18, Math.min(FLIGHT_ARC_MAX_PX, Math.hypot(tray.x - clampedX, tray.y - clampedY) * 0.18));
    const toTrayBlit = beadBlits(render(toTray))[0]!;
    expect(toTrayBlit.x + toTrayBlit.w / 2).toBeCloseTo(clampedX + (tray.x - clampedX) * eased, 6);
    expect(toTrayBlit.y + toTrayBlit.h / 2).toBeCloseTo(
      clampedY + (tray.y - clampedY) * eased + Math.sin(Math.PI * eased) * arcTray,
      6,
    );

    const toBoard = {
      ...base,
      flightCount: 1,
      flightKinds: [3, ...base.flightKinds.slice(1)],
      flightFromRows: [999, ...base.flightFromRows.slice(1)],
      flightFromCols: [999, ...base.flightFromCols.slice(1)],
      flightToRows: [1, ...base.flightToRows.slice(1)],
      flightToCols: [1, ...base.flightToCols.slice(1)],
      flightSlots: [-1, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    // 盘→盘屏外起点（progress=0）⇒ 钳位后的屏幕边缘起点（旧 22px 头顶瞬现下落作废）。
    const rawB = boardPoint(toBoard, 999, 999);
    const bX = Math.min(Math.max(rawB.x, half), 750 - half);
    const bY = Math.min(Math.max(rawB.y, half), 1334 - half);
    const toBoardBlit = beadBlits(render(toBoard))[0]!;
    expect(toBoardBlit.x + toBoardBlit.w / 2).toBeCloseTo(bX, 6);
    expect(toBoardBlit.y + toBoardBlit.h / 2).toBeCloseTo(bY, 6);

    const offTarget = {
      ...base,
      flightCount: 1,
      flightKinds: [2, ...base.flightKinds.slice(1)],
      flightFromRows: [-1, ...base.flightFromRows.slice(1)],
      flightFromCols: [-1, ...base.flightFromCols.slice(1)],
      flightToRows: [999, ...base.flightToRows.slice(1)],
      flightToCols: [999, ...base.flightToCols.slice(1)],
      flightSlots: [0, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0.5, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    const offBlits = beadBlits(render(offTarget));
    expect(offBlits).toHaveLength(1);
    const offTargetPoint = boardPoint(offTarget, 999, 999);
    expect(offBlits[0]!.x + offBlits[0]!.w / 2).toBeCloseTo(offTargetPoint.x, 6);
    expect(offBlits[0]!.y + offBlits[0]!.h / 2).toBeCloseTo(offTargetPoint.y, 6);

    const nearOffTarget = {
      ...offTarget,
      flightToRows: [20, ...offTarget.flightToRows.slice(1)],
      flightToCols: [1, ...offTarget.flightToCols.slice(1)],
    };
    const panned = {
      ...nearOffTarget,
      gridTop: nearOffTarget.gridTop + 20 * nearOffTarget.gridPitch,
    };
    const pannedBlits = beadBlits(render(panned));
    expect(pannedBlits, '相机移入后不得出现目标空洞').toHaveLength(1);
    const cx = pannedBlits[0]!.x + pannedBlits[0]!.w / 2;
    const cy = pannedBlits[0]!.y + pannedBlits[0]!.h / 2;
    expect(cx).toBeGreaterThanOrEqual(0);
    expect(cx).toBeLessThanOrEqual(750);
    expect(cy).toBeGreaterThanOrEqual(0);
    expect(cy).toBeLessThanOrEqual(1334);
  });

  it('盘→盘微弧 = clamp(dist×0.18,18,64) 且上凸（⛔ 下凸压进底槽）', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-arc');
    const base = h.game.snapshot;
    const snap = {
      ...base,
      flightCount: 1,
      flightKinds: [3, ...base.flightKinds.slice(1)],
      flightFromRows: [0, ...base.flightFromRows.slice(1)],
      flightFromCols: [0, ...base.flightFromCols.slice(1)],
      flightToRows: [0, ...base.flightToRows.slice(1)],
      flightToCols: [5, ...base.flightToCols.slice(1)],
      flightSlots: [-1, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0.5, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    const blit = beadBlits(render(snap))[0]!;
    const from = boardPoint(snap, 0, 0);
    const to = boardPoint(snap, 0, 5);
    const expectedArc = Math.max(18, Math.min(FLIGHT_ARC_MAX_PX, Math.hypot(to.x - from.x, to.y - from.y) * 0.18));
    const eased = 1 - (1 - 0.5) * (1 - 0.5);
    expect(blit.x + blit.w / 2).toBeCloseTo(from.x + (to.x - from.x) * eased, 6);
    // [v1.1] Y-up 坐标系 +Y 为真正向上拱，与 TRAY_TO_BOARD 及 GPU upArcOnly 同源；
    // 弧高跟主轴 eased 同步收口（避免末段错位），上限由 `FLIGHT_ARC_MAX_PX` 统一收拢。
    expect(blit.y + blit.h / 2).toBeCloseTo(from.y + (to.y - from.y) * eased + Math.sin(Math.PI * eased) * expectedArc, 6);
  });

  it('I4：取走其他珠导致托盘压缩时，在途盘→托目标随身份重映射', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-i4-tray-compact');
    expect(h.game.giveTrayBead(1)).toBe(0);
    expect(h.game.grid.fill(0, 0, 2)).toBe(true);
    expect(h.game.retrieveBead(0, 0)).toBe(true);
    const before = h.game.snapshot;
    const flightIdx = before.flightKinds.findIndex((kind) => kind === FLIGHT_KIND_BOARD_TO_TRAY);
    expect(flightIdx).toBeGreaterThanOrEqual(0);
    expect(before.flightSlots[flightIdx]).toBe(1);

    expect(h.game.selectTraySlot(0)).toBe(true);
    expect(h.game.tapGridCell(0, 1)).toBe(true);
    const after = h.game.snapshot;
    const remappedIdx = after.flightKinds.findIndex((kind) => kind === FLIGHT_KIND_BOARD_TO_TRAY);
    expect(remappedIdx).toBeGreaterThanOrEqual(0);
    expect(after.flightSlots[remappedIdx], '原槽 1 的珠压缩到槽 0，飞行不得再绑旧槽').toBe(0);
    expect(after.traySlots[0]).toMatchObject({ state: 'holding', colorIdx: 2 });
  });

  it('M1：DBG_HIDE_HUD 不隐藏已承诺飞行', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-m1-hide-hud');
    const base = h.game.snapshot;
    const snap = {
      ...base,
      debugFlags: DBG_HIDE_HUD,
      flightCount: 1,
      flightKinds: [FLIGHT_KIND_BOARD_TO_BOARD, ...base.flightKinds.slice(1)],
      flightFromRows: [0, ...base.flightFromRows.slice(1)],
      flightFromCols: [0, ...base.flightFromCols.slice(1)],
      flightToRows: [1, ...base.flightToRows.slice(1)],
      flightToCols: [1, ...base.flightToCols.slice(1)],
      flightSlots: [-1, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0.5, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    expect(beadBlits(render(snap))).toHaveLength(1);
  });

  it('M2：无 tint 时活跃飞行走矢量圆，且命令位于托盘之前', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-m2-vector');
    const base = h.game.snapshot;
    const snap = {
      ...base,
      flightCount: 1,
      flightKinds: [FLIGHT_KIND_BOARD_TO_BOARD, ...base.flightKinds.slice(1)],
      flightFromRows: [0, ...base.flightFromRows.slice(1)],
      flightFromCols: [0, ...base.flightFromCols.slice(1)],
      flightToRows: [1, ...base.flightToRows.slice(1)],
      flightToCols: [1, ...base.flightToCols.slice(1)],
      flightSlots: [-1, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    const model = render(snap);
    expect(model.commands.some((c) => c.kind === 'blit' && c.textureId === 'tex:bead')).toBe(false);
    const trayStart = model.commands.findIndex((c) => c.kind === 'container' && c.id === 'tray');
    expect(trayStart).toBeGreaterThanOrEqual(0);
    const trayEnd = model.commands.findIndex((c, i) => i > trayStart && c.kind === 'containerEnd');
    expect(trayEnd).toBeGreaterThan(trayStart);
    const from = boardPoint(snap, 0, 0);
    // [WXG-T-1169 · 用户 2026-12-04 裁定] 飞入珠面格（board→board / tray→board）的飞行珠
    // 必须画在**托盘之前**（越过托盘区被面板遮住，⛔ 不得骑在底槽上）。
    expect(
      model.commands.slice(0, trayStart).some(
        (c) => c.kind === 'circle' && Math.abs(c.x - from.x) < 1e-6 && Math.abs(c.y - from.y) < 1e-6,
      ),
      '飞行珠的矢量圆必须出现在托盘容器之前（托盘面板遮住越区段）',
    ).toBe(true);
  });

  // [WXG-T-1169 · T-Fix-01] 用户裁定后半句「珠子飞进托盘的槽，需要在托盘上面」的层序守卫：
  // 盲审变异 B（toTray 路 `drawFlights(..., true)` 挪到 `drawTray` 前）曾在全量门禁下零红
  // （S7/ux03 只断言 `flightsTray` 容器**存在性**，存在性 ≠ 层序）。本守卫双臂钉死：
  // 矢量臂 = `flightsTray` 容器起始索引 > `trayEnd` 且飞行圆在其子树内；
  // tint 臂 = 在途珠 blit（`fx.flight === 1`）落在 `flightsTray` 子树内（容器子树整体在
  // 托盘之后 ⇒ 真机 BlitLayerUI 压过面板，P0-6 语义）。
  it('M3：board→tray 飞行珠的 flightsTray 容器必须位于托盘容器之后（矢量臂 + tint 臂）', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-m3-tray-above');
    const base = h.game.snapshot;
    const snap = {
      ...base,
      flightCount: 1,
      flightKinds: [FLIGHT_KIND_BOARD_TO_TRAY, ...base.flightKinds.slice(1)],
      flightFromRows: [1, ...base.flightFromRows.slice(1)],
      flightFromCols: [1, ...base.flightFromCols.slice(1)],
      flightToRows: [0, ...base.flightToRows.slice(1)],
      flightToCols: [0, ...base.flightToCols.slice(1)],
      flightSlots: [0, ...base.flightSlots.slice(1)],
      flightColors: [1, ...base.flightColors.slice(1)],
      flightProgress: [0, ...base.flightProgress.slice(1)],
      flightPopProgress: [0, ...base.flightPopProgress.slice(1)],
    };
    // 容器界口径同 M2（trayEnd = tray 起始后的首个 containerEnd）。
    const bounds = (m: RenderModel) => {
      const trayStart = m.commands.findIndex((c) => c.kind === 'container' && c.id === 'tray');
      expect(trayStart).toBeGreaterThanOrEqual(0);
      const trayEnd = m.commands.findIndex((c, i) => i > trayStart && c.kind === 'containerEnd');
      expect(trayEnd).toBeGreaterThan(trayStart);
      const flightsStart = m.commands.findIndex((c) => c.kind === 'container' && c.id === 'flightsTray');
      expect(flightsStart, 'toTray 路必须开 flightsTray 容器').toBeGreaterThanOrEqual(0);
      const flightsEnd = m.commands.findIndex((c, i) => i > flightsStart && c.kind === 'containerEnd');
      expect(flightsEnd).toBeGreaterThan(flightsStart);
      return { trayEnd, flightsStart, flightsEnd };
    };

    // ── 矢量臂（无 tint）──
    const model = render(snap);
    const b = bounds(model);
    expect(b.flightsStart, 'flightsTray 容器必须整体开在托盘容器结束之后（飞进托盘的槽在托盘上面）')
      .toBeGreaterThan(b.trayEnd);
    const from = boardPoint(snap, 1, 1); // progress=0 ⇒ eased=0、sin(0)=0 ⇒ 珠心 = 起点盘格心
    expect(
      model.commands.slice(b.flightsStart + 1, b.flightsEnd).some(
        (c) => c.kind === 'circle' && Math.abs(c.x - from.x) < 1e-6 && Math.abs(c.y - from.y) < 1e-6,
      ),
      'board→tray 飞行珠的矢量圆必须落在 flightsTray 子树内',
    ).toBe(true);

    // ── tint 臂 ──
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    const modelT = render(snap);
    const bt = bounds(modelT);
    const flightBlit = modelT.commands.findIndex(
      (c) => c.kind === 'blit' && c.fx?.flight === 1,
    );
    expect(flightBlit, 'tint 臂在途珠必须打 fx.flight 标记').toBeGreaterThanOrEqual(0);
    expect(flightBlit, '在途珠 blit 必须落在 flightsTray 子树内（真机压过托盘面板）')
      .toBeGreaterThan(bt.flightsStart);
    expect(flightBlit).toBeLessThan(bt.flightsEnd);
    expect(flightBlit, '在途珠 blit 索引必须晚于托盘容器结束').toBeGreaterThan(bt.trayEnd);
  });

  it('空池 + fitZoom + 未选中默认帧零新增珠图元', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-empty');
    const snap = h.game.snapshot;
    expect(snap.flightCount).toBe(0);
    expect(snap.flightKinds.every((v) => v === 0)).toBe(true);
    setBeadTintRuntime({ getMaskId: (kind) => (kind === 'bead' ? 'tex:bead' : undefined) });
    expect(beadBlits(render(snap))).toHaveLength(0);
  });
});

describe('TODO-FLOW-04 · 触底门', () => {
  for (const cue of ['pulse', 'jump'] as const) {
    it(`${cue} colorCue 等末珠触底；level-clear wave 等末珠触底；离开 PLAYING 不清末珠`, () => {
      let climax = 0;
      const beats: number[] = [];
      const fx = new FeedbackFx({
        playing: false,
        placeBeat: (rate) => beats.push(rate),
        colorCueClimax: () => climax++,
      });
      fx.setCue(cue);
      fx.pushTrayToBoard(0, 0, 0, 1, 0, 1);
      fx.markColorAligned(1);
      fx.startWave();
      fx.stepPresentation(FRAME, false);
      expect(climax).toBe(0);
      expect(fx.waveActive).toBe(true);
      expect(snapOf(fx).waveProgress).toBe(0);

      stepFx(fx,(FLIGHT_TRAY_TO_BOARD_MS + 1) / 1000);
      expect(beats).toHaveLength(1);
      fx.stepPresentation(FRAME, false);
      expect(climax).toBe(1);
      fx.stepWave(FRAME);
      expect(snapOf(fx).waveProgress).toBeGreaterThan(0);
    });
  }

  it('离开 PLAYING 只清旧兼容队列，不清已承诺飞行', () => {
    const fx = new FeedbackFx({ playing: false });
    fx.pushGroupLand(0, 0, 0);
    fx.pushTrayToBoard(0, 0, 0, 1, 0, 1);
    fx.stepPresentation(FRAME, false);
    const snap = snapOf(fx);
    expect(snap.groupLandCount).toBe(0);
    expect(snap.flightCount).toBe(1);
  });

  it('旧 groupLand 兼容队列不拖延新飞行的真实触底门', () => {
    let climax = 0;
    const fx = new FeedbackFx({ playing: true, colorCueClimax: () => climax++ });
    fx.setCue('pulse');
    fx.pushGroupLand(0, 0, 0);
    fx.pushTrayToBoard(0, 0, 0, 1, 0, 1);
    fx.markColorAligned(1);
    stepFx(fx,(FLIGHT_TRAY_TO_BOARD_MS + 1) / 1000);
    fx.stepPresentation(FRAME, false);
    expect(climax).toBe(1);
  });

  it('盘→托事件载荷逐字不变，飞行登记不改玩法事件', () => {
    const h = emptyHarness('wxgame.beads.test.flow04-event');
    expect(h.game.grid.fill(0, 0, 2)).toBe(true);
    expect(h.game.retrieveBead(0, 0)).toBe(true);
    expect(h.last('tray:stored')).toEqual({ slot: 0, colorIdx: 2, fromRow: 0, fromCol: 0 });
    expect(h.game.snapshot.flightKinds[0]).toBe(1);
  });

  it('WXG-T-1516 托盘滑行与跨行跳槽补位：合并连删起点、跨行产出上拱弧、到时归零且 reduceMotion 零滑行', () => {
    const fx = new FeedbackFx({ playing: true });
    fx.shiftTrayFlightTargets(10, -1);
    fx.shiftTrayFlightTargets(10, -1);
    const s0 = snapOf(fx);
    expect(s0.trayShiftActive).toBe(true);
    // 连删两次 10 号槽 ⇒ 现 10 号槽合并起点为 12（跨行 1 → 0）
    expect(s0.trayShiftFrom[10]).toBe(12);

    const drawSnap = { ...s0, reduceMotion: false, traySlots: Array.from({ length: 24 }, (_, i) => ({ state: i === 10 ? 'holding' as const : 'free' as const, colorIdx: i === 10 ? 2 : 0 })) };
    drawSnap.trayShiftProgress = s0.trayShiftProgress.slice();
    drawSnap.trayShiftProgress[10] = 0.5;
    const b = new RenderModelBuilder(750, 1334);
    b.begin();
    drawTray(b, drawSnap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    const model = b.end();
    const cmds = model.commands;
    const lay = trayLayout(2);
    const e = 1 - Math.pow(0.5, 3);
    const linearY = lay.slotCenterY(1) + (lay.slotCenterY(0) - lay.slotCenterY(1)) * e;
    const hopBead = cmds.find((c) => c.kind === 'polygon' || c.kind === 'circle');
    expect(hopBead).toBeDefined();
    // 跨行跳槽珠体至少存在位于线性插值之上的图元（+sin(πe)*24px）
    const verts = model.vertices;
    let hasHopAbove = cmds.some((c) => c.kind === 'circle' && c.y > linearY + 4);
    if (!hasHopAbove) {
      for (const c of cmds) {
        if (c.kind !== 'polygon') continue;
        for (let k = 0; k < c.count; k++) {
          if ((verts[c.offset + k * 2 + 1] ?? 0) > linearY + 4) { hasHopAbove = true; break; }
        }
        if (hasHopAbove) break;
      }
    }
    expect(hasHopAbove).toBe(true);

    stepFx(fx, (TRAY_SHIFT_MS + TRAY_SHIFT_STAGGER_MAX_MS + 20) / 1000);
    expect(snapOf(fx).trayShiftActive).toBe(false);

    const rmFx = new FeedbackFx({ playing: true, reduceMotion: true });
    rmFx.shiftTrayFlightTargets(0, -1);
    expect(snapOf(rmFx).trayShiftActive).toBe(false);
  });
});
