/**
 * [WXG-T-1157] TODO-UX-02 相机惯性 / 刹停 / 低倍放行 / 全景记忆边界单测
 * （spec `beads-ux-02-camera-feel-tests` §6 G / B / Z / M 四组，纯测试补强）。
 *
 * 口径：
 * - 输入一律走 `gframe` 真输入链（K-038）；几何一律从 `gridLayoutFor` 取数（K-085）；
 * - 常量全部 import 自 tuning / board-camera 真源，⛔ 冻结值字面量（spec §3）；
 * - 速度单位 = 设计 px/s：每帧等距位移 `d`（设计 px）⇒ 抬手速度 = `d / STEP_S`
 *   （采样环 = 最近 4 个固定步线性加权，等距时均值恰为 d/dt）；
 * - §7 裁定：Q1（滑行贴边仍吞点击）/ Q2（聚焦补间中点全景记中间视角）= bug 另开单，
 *   本单 ⛔ 为现行为写断言 ⇒ B 组每条带贴边约束前置（按下前一帧 offsetX 仍在变化），
 *   M 组 ⛔ 在 `_focusActive` 时点胶囊；Q3 以代码为准 ⇒ M6 钉住。
 * - helper 与 `camera-phase-gate.test.ts` 同形，本文件自建（⛔ 从其他测试文件 import）。
 */
import { describe, expect, it } from 'vitest';
import {
  createBeadsHarness,
  simpleTestLevel,
  type Harness,
} from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import type { BoardCamera } from '../src/config/tuning.js';
import {
  BEAD_PITCH,
  BOARD_TAP_MOVE_THRESHOLD,
  CAMERA_BRAKE_V,
  CAMERA_FLICK_V_MIN,
  CAMERA_GLIDE_KEEP,
  CAMERA_GLIDE_V_STOP,
  DESIGN_W,
  LEVEL_TIME_MIN,
  PANORAMA_MS,
  PANORAMA_RECT,
  PANORAMA_RETURN_MS,
  PANORAMA_SHOW_DELTA,
  PUZZLE_BAND,
  ZOOM_FOCUS_GRID_PX,
  ZOOM_FOCUS_MS,
  ZOOM_FOCUS_RELEASE_CELLS,
  ZOOM_FOCUS_TARGET,
  gridLayoutFor,
  hitGridCell,
} from '../src/config/tuning.js';
import { MIN_VISIBLE_CELLS, clampCamera, computeFitZoom } from '../src/systems/board-camera.js';

const STEP_S = 1 / 60;
const BC = 22;
const BR = 17;
const ZC = 12;
const ZR = 12;
const bandMid = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
/** 滑行衰减率（每固定步），spec §6 G1：`k = CAMERA_GLIDE_KEEP ** STEP_S`。 */
const K_STEP = Math.pow(CAMERA_GLIDE_KEEP, STEP_S);

/** 一帧完整固定步（与 `camera-phase-gate.test.ts::gframe` 同形；本单 ⛔ 不 import 该文件）。 */
function gframe(
  h: Harness,
  samples: Array<{ id: number; x: number; y: number; phase: 'down' | 'move' | 'up' }>,
): void {
  h.input.beginFrame();
  for (const s of samples) h.input.push({ ...s, time: 0 });
  h.game.update(STEP_S);
  h.input.endFrame(STEP_S);
}

function gscreen(h: Harness, designX: number, designY: number): { x: number; y: number } {
  const s = { x: 0, y: 0 };
  h.services.viewport.designToScreen(s, designX, designY);
  return s;
}

function cameraOf(game: BeadsGame): BoardCamera {
  return (game as unknown as { _board: { camera: BoardCamera } })._board.camera;
}

/** 控制器只读面（私有读取判例，spec §3 授权：`_focusActive/_memoryActive/_memory/_returnTtl`）。 */
function ctrlOf(game: BeadsGame): {
  state: string;
  glideSpeed: number;
  _focusActive: boolean;
  _memoryActive: boolean;
  _memory: { zoom: number; ox: number; oy: number };
  _returnTtl: number;
} {
  return (
    game as unknown as {
      _board: {
        state: string;
        glideSpeed: number;
        _focusActive: boolean;
        _memoryActive: boolean;
        _memory: { zoom: number; ox: number; oy: number };
        _returnTtl: number;
      };
    }
  )._board;
}

function setZoom(game: BeadsGame, z: number): void {
  (game as unknown as { _board: { setZoom(v: number): void } })._board.setZoom(z);
}

/** G / B / M 组夹具：22×17 三色交错大盘（spec §6 夹具行）。 */
function bigLevel(): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    id: 96,
    cols: BC,
    rows: BR,
    time: LEVEL_TIME_MIN,
    pattern: Array.from({ length: BR }, (_, r) =>
      Array.from({ length: BC }, (_, c) => String(((r + c) % 3) + 1)).join(''),
    ),
  });
}

/** Z 组夹具：12×12、首行前 8 格色 1 空区（写法同 `flow-audit-regressions::batchLevel`，本文件自建）。 */
function batchLevel(): ReturnType<typeof simpleTestLevel> {
  const pattern = Array.from({ length: ZR }, (_, r) =>
    r === 0 ? '1'.repeat(8) + '2'.repeat(4) : r % 2 === 1 ? '23'.repeat(6) : '32'.repeat(6),
  );
  return simpleTestLevel({ cols: ZC, rows: ZR, pattern });
}

/** 首行前 `keep` 格留空（色 1 连续空区），其余按 `requiredColor` 预填（`keep` 供 Z3 边界用）。 */
function fillBoardExceptRow0Run(h: Harness, keep = 8): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (r === 0 && c < keep) continue;
      const color = grid.requiredColor(r, c);
      if (color > 0) grid.fill(r, c, color);
    }
  }
}

const feelHarness = (
  key: string,
  level: ReturnType<typeof simpleTestLevel>,
): Harness =>
  createBeadsHarness({
    noAssemble: true,
    levels: [level],
    saveKey: `wxgame.beads.test.${key}`,
  });

/**
 * 盘面中心起手拖动（不抬手，spec tasks 1.1）：down 于盘心 ⇒ 次帧位移越
 * `BOARD_TAP_MOVE_THRESHOLD` 进 panning ⇒ 再 `frames` 帧每帧设计位移 `dDesign`
 * （经 `gscreen` 换屏幕坐标）。越阈帧 + `frames`≥4 帧等距 ⇒ 采样环（容量 4）
 * 全为等距帧 ⇒ 抬手速度 = `dDesign / STEP_S`。
 * `(dx, dy)` = 设计系单位方向（屏幕向下 = 设计 y 减小 ⇒ dy 传 -1）。
 * 返回最后手指所在**设计**坐标（B 组「原地点按」复用）。
 */
function flingAt(
  h: Harness,
  dDesign: number,
  frames: number,
  dx: number,
  dy: number,
): { x: number; y: number } {
  let ax = DESIGN_W / 2;
  let ay = bandMid;
  let s = gscreen(h, ax, ay);
  gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'down' }]);
  // 越阈首帧（此帧位移会入采样环，但被后续 ≥4 帧等距样本挤出窗外的仅旧样本）。
  ax += (BOARD_TAP_MOVE_THRESHOLD + 1) * dx;
  ay += (BOARD_TAP_MOVE_THRESHOLD + 1) * dy;
  s = gscreen(h, ax, ay);
  gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'move' }]);
  for (let i = 1; i <= frames; i++) {
    ax += dDesign * dx;
    ay += dDesign * dy;
    s = gscreen(h, ax, ay);
    gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'move' }]);
  }
  return { x: ax, y: ay };
}

/** 胶囊真链点击（K-038）：先刷新导航态（`snapshot` 投影 → `refreshNavigation`），再中心 down/up。 */
function capsuleTap(h: Harness): void {
  void h.game.snapshot;
  const c = gscreen(h, PANORAMA_RECT.x + PANORAMA_RECT.w / 2, PANORAMA_RECT.y + PANORAMA_RECT.h / 2);
  gframe(h, [{ id: 1, x: c.x, y: c.y, phase: 'down' }]);
  gframe(h, [{ id: 1, x: c.x, y: c.y, phase: 'up' }]);
}

/** 补间到位帧数（spec tasks 4.1：`ceil(ms/1000/STEP_S) + 2`）。 */
const tweenFrames = (ms: number): number => Math.ceil(ms / 1000 / STEP_S) + 2;

/** 推进到滑行收敛（state=idle 且速度归 0），上限 200 帧；消除甩后惯性对后续读数的污染。 */
function settle(h: Harness): void {
  const gl = ctrlOf(h.game);
  let f = 0;
  while (gl.state === 'gliding') {
    f += 1;
    expect(f, '滑行收敛上限 200 帧').toBeLessThanOrEqual(200);
    gframe(h, []);
  }
}

/** 从 `gridLayoutFor` 当前相机取格心屏幕坐标并点击（K-085 + K-038）。 */
function tapCell(h: Harness, row: number, col: number): void {
  const layout = gridLayoutFor(h.game.grid.cols, h.game.grid.rows, cameraOf(h.game));
  const p = gscreen(h, layout.colCenterX(col), layout.rowCenterY(row));
  gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
  gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
}

// ────────────────────────────── B 组 · 刹停吞点击 ──────────────────────────────

/** B 组甩出速度 = `CAMERA_BRAKE_V × STEP_S × 3`（v=180 > BRAKE_V，位移小不贴边，spec tasks 3.1）。 */
const BRAKE_FLING_D = CAMERA_BRAKE_V * STEP_S * 3;

/** 滑行中推进到 `glideSpeed ≤ CAMERA_BRAKE_V`（上限 120 帧，超限 fail）；返回按下前落点屏幕坐标。 */
function glideUntilBrakeWindow(h: Harness, end: { x: number; y: number }): { x: number; y: number } {
  const gl = ctrlOf(h.game);
  const c = cameraOf(h.game);
  expect(gl.state, '前置：抬手后进 gliding').toBe('gliding');
  let oxPrev2 = c.offsetX;
  let oxPrev1 = c.offsetX;
  let f = 0;
  while (gl.glideSpeed > CAMERA_BRAKE_V) {
    f += 1;
    expect(f, '推进帧数上限 120（超限 = 衰减律异常）').toBeLessThanOrEqual(120);
    oxPrev2 = oxPrev1;
    oxPrev1 = c.offsetX;
    gframe(h, []);
  }
  // 贴边约束（Q1 防御）：按下前一帧 offsetX 相对上上帧仍在变化 ⇒ 未落入「贴边仍吞点击」区。
  expect(c.offsetX, '贴边约束：按下前一帧 offsetX 仍在变化（未贴边）').not.toBe(oxPrev2);
  return gscreen(h, end.x, end.y);
}

/**
 * [T-Fix-04] B2–B5 按下前贴边约束（Q1 防御，与 `glideUntilBrakeWindow` 同口径）：
 * 抬手帧后推进一个滑行步（v≈360·k≈347 仍在 BRAKE_V 阈上），断言 offsetX 相对上一帧
 * 严格变化 ⇒ 相机未贴边，按下发生在「仍在滑行」区。
 */
function glideStepNotClamped(h: Harness): void {
  const c = cameraOf(h.game);
  const oxPrev = c.offsetX;
  gframe(h, []);
  expect(c.offsetX, '贴边约束：按下前一帧 offsetX 仍在变化（未贴边）').not.toBe(oxPrev);
}

describe('[WXG-T-1157] B 刹停吞点击', () => {
  it('B1 阈值下方照常落子：滑行衰减到 ≤ BRAKE_V 后原地点按 ⇒ pendingTap（非 brakeSwallow）、抬手 taps+1、滑行归 0', () => {
    const h = feelHarness('t1157-b1', bigLevel());
    const gl = ctrlOf(h.game);
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    const p = glideUntilBrakeWindow(h, end);
    const taps0 = h.game.tapsThisLevel;
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    expect(gl.state, '速度 ≤ BRAKE_V ⇒ 只停滑回 pendingTap（非 brakeSwallow）').toBe('pendingTap');
    expect(gl.glideSpeed, '按下即清零滑行速度').toBe(0);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '抬手照常提交 ⇒ taps +1').toBe(taps0 + 1);
  });

  it('B2 阈值上方吞点击（对照）：glideSpeed > BRAKE_V 时原地点按 ⇒ brakeSwallow，抬手 taps 与 board:selected 零增量', () => {
    const h = feelHarness('t1157-b2', bigLevel());
    const gl = ctrlOf(h.game);
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state).toBe('gliding');
    glideStepNotClamped(h); // [T-Fix-04] 按下前未贴边断言
    expect(gl.glideSpeed, '前置：速度仍在 BRAKE_V 阈上').toBeGreaterThan(CAMERA_BRAKE_V);
    const taps0 = h.game.tapsThisLevel;
    const ev0 = h.count('board:selected');
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'down' }]);
    expect(gl.state, '速度 > BRAKE_V ⇒ brakeSwallow').toBe('brakeSwallow');
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '吞 tap：taps 零增量').toBe(taps0);
    expect(h.count('board:selected'), '吞 tap：board:selected 零增量').toBe(ev0);
  });

  it('B3 刹停后拖动：brakeSwallow 后越阈移动 ⇒ panning 且相机跟随；停住慢速抬手 ⇒ idle、零点击', () => {
    const h = feelHarness('t1157-b3', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state).toBe('gliding');
    glideStepNotClamped(h); // [T-Fix-04] 按下前未贴边断言
    expect(gl.glideSpeed, '前置：阈上速度').toBeGreaterThan(CAMERA_BRAKE_V);
    const taps0 = h.game.tapsThisLevel;
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'down' }]);
    expect(gl.state, '前置：brakeSwallow').toBe('brakeSwallow');
    const ox0 = c.offsetX;
    // 越阈拖动（累计 ≥ BOARD_TAP_MOVE_THRESHOLD）。
    let ax = end.x;
    for (let i = 1; i <= 3; i++) {
      ax += BOARD_TAP_MOVE_THRESHOLD;
      const q = gscreen(h, ax, end.y);
      gframe(h, [{ id: 1, x: q.x, y: q.y, phase: 'move' }]);
    }
    expect(gl.state, 'brakeSwallow 越阈 ⇒ 转 panning').toBe('panning');
    expect(c.offsetX, '相机跟随平移').not.toBe(ox0);
    // 停住 4 帧（零位移样本刷空速度窗）再抬手 ⇒ idle、零点击。
    const qEnd = gscreen(h, ax, end.y);
    for (let i = 0; i < 4; i++) gframe(h, [{ id: 1, x: qEnd.x, y: qEnd.y, phase: 'move' }]);
    gframe(h, [{ id: 1, x: qEnd.x, y: qEnd.y, phase: 'up' }]);
    expect(gl.state, '慢速抬手 ⇒ idle').toBe('idle');
    expect(h.game.tapsThisLevel, '拖动 + brakeSwallow 全程零点击').toBe(taps0);
  });

  it('B4 刹停后双指：brakeSwallow 后次指落下张开 ⇒ pinching、zoom 变化；次指抬 ⇒ panning；主指抬 ⇒ 零点击', () => {
    const h = feelHarness('t1157-b4', bigLevel());
    const gl = ctrlOf(h.game);
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state).toBe('gliding');
    glideStepNotClamped(h); // [T-Fix-04] 按下前未贴边断言
    expect(gl.glideSpeed, '前置：阈上速度').toBeGreaterThan(CAMERA_BRAKE_V);
    const taps0 = h.game.tapsThisLevel;
    const ev0 = h.count('board:selected');
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'down' }]);
    expect(gl.state, '前置：brakeSwallow').toBe('brakeSwallow');
    // 次指落下（盘内偏上点）并张开。
    const s2 = gscreen(h, end.x, end.y + 120);
    gframe(h, [
      { id: 1, x: e.x, y: e.y, phase: 'move' },
      { id: 2, x: s2.x, y: s2.y, phase: 'down' },
    ]);
    expect(gl.state, '次指在场 ⇒ pinching').toBe('pinching');
    const z0 = cameraOf(h.game).zoom;
    const s2b = gscreen(h, end.x, end.y + 220);
    gframe(h, [
      { id: 1, x: e.x, y: e.y, phase: 'move' },
      { id: 2, x: s2b.x, y: s2b.y, phase: 'move' },
    ]);
    expect(cameraOf(h.game).zoom, '张开 ⇒ zoom 变化').not.toBe(z0);
    gframe(h, [{ id: 2, x: s2b.x, y: s2b.y, phase: 'up' }]);
    expect(gl.state, '次指先抬 ⇒ 强制 panning（不退 pendingTap）').toBe('panning');
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '主指抬零点击').toBe(taps0);
    expect(h.count('board:selected'), 'board:selected 零增量').toBe(ev0);
  });

  it('B5 刹停同帧按下抬起：glideSpeed > BRAKE_V 时同一固定步 down+up ⇒ 零点击、idle、速度归 0，之后相机不再移动', () => {
    const h = feelHarness('t1157-b5', bigLevel());
    const gl = ctrlOf(h.game);
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state).toBe('gliding');
    glideStepNotClamped(h); // [T-Fix-04] 按下前未贴边断言
    expect(gl.glideSpeed, '前置：阈上速度').toBeGreaterThan(CAMERA_BRAKE_V);
    const taps0 = h.game.tapsThisLevel;
    gframe(h, [
      { id: 1, x: e.x, y: e.y, phase: 'down' },
      { id: 1, x: e.x, y: e.y, phase: 'up' },
    ]);
    expect(h.game.tapsThisLevel, '同帧 down+up 吞 tap ⇒ 零点击').toBe(taps0);
    expect(gl.state, '收尾回 idle').toBe('idle');
    expect(gl.glideSpeed, '滑行速度归 0').toBe(0);
    const frozen = { ...cameraOf(h.game) };
    gframe(h, []);
    gframe(h, []);
    expect(cameraOf(h.game), '之后相机不再移动').toEqual(frozen);
  });
});


// ────────────────────────────── Z 组 · 低倍智能门 ──────────────────────────────

describe('[WXG-T-1157] Z 低倍智能门', () => {
  it('Z1 格径边界：pitch = ZOOM_FOCUS_GRID_PX 时点击交宿主（taps+1、不起聚焦）；再低 1% 起聚焦（taps 零增量）', () => {
    // 边界腿：pitch 恰 = 22 ⇒ gate `pitch >= 22` 放行。
    const h = feelHarness('t1157-z1-edge', batchLevel());
    fillBoardExceptRow0Run(h);
    const gl = ctrlOf(h.game);
    setZoom(h.game, ZOOM_FOCUS_GRID_PX / BEAD_PITCH);
    const layout = gridLayoutFor(ZC, ZR, cameraOf(h.game));
    expect(layout.pitch, '前置：格径恰为阈值').toBeCloseTo(ZOOM_FOCUS_GRID_PX, 9);
    const taps0 = h.game.tapsThisLevel;
    tapCell(h, 0, 0);
    expect(gl._focusActive, '边界格径 ⇒ 不起聚焦').toBe(false);
    expect(h.game.tapsThisLevel, '点击交宿主 ⇒ taps +1').toBe(taps0 + 1);
    // 低 1% 腿：pitch < 22 ⇒ 无选中色起聚焦。
    const h2 = feelHarness('t1157-z1-lo', batchLevel());
    fillBoardExceptRow0Run(h2);
    const gl2 = ctrlOf(h2.game);
    setZoom(h2.game, (ZOOM_FOCUS_GRID_PX / BEAD_PITCH) * 0.99);
    expect(
      gridLayoutFor(ZC, ZR, cameraOf(h2.game)).pitch,
      '前置：格径低于阈值',
    ).toBeLessThan(ZOOM_FOCUS_GRID_PX);
    const taps1 = h2.game.tapsThisLevel;
    tapCell(h2, 0, 0);
    expect(gl2._focusActive, '低倍无选中色 ⇒ 起聚焦').toBe(true);
    expect(h2.game.tapsThisLevel, '聚焦吞 tap ⇒ taps 零增量').toBe(taps1);
  });

  it('Z2 智能放行整链落子：选中色 1、格径 16、点首行第 4 格（8 格同色空区）⇒ 落子、taps+1、不起聚焦', () => {
    const h = feelHarness('t1157-z2', batchLevel());
    fillBoardExceptRow0Run(h);
    const gl = ctrlOf(h.game);
    const slot = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(slot), '前置：选中色 1').toBe(true);
    setZoom(h.game, 0.5);
    expect(gridLayoutFor(ZC, ZR, cameraOf(h.game)).pitch, '前置：格径 16 < 22').toBeLessThan(
      ZOOM_FOCUS_GRID_PX,
    );
    const taps0 = h.game.tapsThisLevel;
    tapCell(h, 0, 3);
    expect(gl._focusActive, '≥4 连通同色空区 ⇒ 智能放行不起聚焦').toBe(false);
    expect(h.game.grid.cell(0, 3)?.state, '该格落子 filled').toBe('filled');
    expect(h.game.tapsThisLevel, '放行 ⇒ taps +1').toBe(taps0 + 1);
  });

  it('Z3 连通数边界：空区恰剩 RELEASE_CELLS−1 ⇒ 聚焦零落子；恰剩 RELEASE_CELLS ⇒ 放行落子', () => {
    // 下界腿：run = 3 < 4 ⇒ 聚焦。
    const h = feelHarness('t1157-z3-below', batchLevel());
    fillBoardExceptRow0Run(h, ZOOM_FOCUS_RELEASE_CELLS - 1);
    const gl = ctrlOf(h.game);
    const slot = h.game.giveTrayBead(1);
    h.game.selectTraySlot(slot);
    setZoom(h.game, 0.5);
    const taps0 = h.game.tapsThisLevel;
    tapCell(h, 0, 0);
    expect(gl._focusActive, '空区 < RELEASE_CELLS ⇒ 起聚焦').toBe(true);
    expect(h.game.grid.cell(0, 0)?.state, '零落子').not.toBe('filled');
    expect(h.game.tapsThisLevel, '聚焦吞 tap ⇒ 零增量').toBe(taps0);
    // 上界腿：run = 4 ⇒ 放行落子。
    const h2 = feelHarness('t1157-z3-at', batchLevel());
    fillBoardExceptRow0Run(h2, ZOOM_FOCUS_RELEASE_CELLS);
    const gl2 = ctrlOf(h2.game);
    const slot2 = h2.game.giveTrayBead(1);
    h2.game.selectTraySlot(slot2);
    setZoom(h2.game, 0.5);
    tapCell(h2, 0, 0);
    expect(gl2._focusActive, '空区 = RELEASE_CELLS ⇒ 放行不起聚焦').toBe(false);
    expect(h2.game.grid.cell(0, 0)?.state, '放行落子').toBe('filled');
  });

  it('Z4 未选中颜色：低倍点 8 格空区 ⇒ 起聚焦，taps 与 board:selected 零增量', () => {
    const h = feelHarness('t1157-z4', batchLevel());
    fillBoardExceptRow0Run(h);
    const gl = ctrlOf(h.game);
    setZoom(h.game, 0.5);
    const taps0 = h.game.tapsThisLevel;
    const ev0 = h.count('board:selected');
    tapCell(h, 0, 0);
    expect(gl._focusActive, '无选中色低倍 ⇒ 起聚焦').toBe(true);
    expect(h.game.tapsThisLevel).toBe(taps0);
    expect(h.count('board:selected')).toBe(ev0);
  });

  it('Z5 盘角聚焦夹取：低倍点右下角 ⇒ 补间后 zoom≈TARGET、行列可见格数≥MIN_VISIBLE_CELLS、clampCamera 逐位不变、该格中心在屏内', () => {
    const h = feelHarness('t1157-z5', batchLevel());
    fillBoardExceptRow0Run(h);
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    setZoom(h.game, 0.5);
    tapCell(h, ZR - 1, ZC - 1);
    expect(gl._focusActive, '前置：起聚焦').toBe(true);
    for (let i = 0; i < tweenFrames(ZOOM_FOCUS_MS); i++) gframe(h, []);
    expect(gl._focusActive, '补间结束').toBe(false);
    expect(c.zoom, 'zoom 到 TARGET').toBeCloseTo(ZOOM_FOCUS_TARGET, 6);
    const layout = gridLayoutFor(ZC, ZR, c);
    // [T-Fix-03] 旧式 visCols/visRows 只取决于 zoom（与落点无关）⇒ 等于重复验 zoom 上限。
    // 仿 UX-01 visCells：盘面屏幕界（left/right/top/bottom）分别与屏幕 [0, DESIGN_W]、
    // [PUZZLE_BAND.yMin, yMax] 求交再除 pitch ⇒ 检验夹到盘角后**实际**可见格数。
    const right = layout.left + ZC * layout.pitch;
    const visCols = (Math.min(right, DESIGN_W) - Math.max(layout.left, 0)) / layout.pitch;
    const visRows =
      (Math.min(layout.top, PUZZLE_BAND.yMax) - Math.max(layout.bottom, PUZZLE_BAND.yMin)) /
      layout.pitch;
    expect(visCols, '列可见格数 ≥ MIN_VISIBLE_CELLS').toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    expect(visRows, '行可见格数 ≥ MIN_VISIBLE_CELLS').toBeGreaterThanOrEqual(MIN_VISIBLE_CELLS - 1e-6);
    const before = { ...c };
    clampCamera(c, ZC, ZR);
    expect(c, '结果再 clampCamera 逐位不变').toEqual(before);
    const cx = layout.colCenterX(ZC - 1);
    const cy = layout.rowCenterY(ZR - 1);
    expect(cx, '角格中心 X 在屏内').toBeGreaterThanOrEqual(0);
    expect(cx).toBeLessThanOrEqual(DESIGN_W);
    expect(cy, '角格中心 Y 在带内').toBeGreaterThanOrEqual(PUZZLE_BAND.yMin);
    expect(cy).toBeLessThanOrEqual(PUZZLE_BAND.yMax);
  });

  it('Z6 带内未命中格：低倍点带内盘外空白 ⇒ 起聚焦，补间终点以中心格为目标（钉住现行为）', () => {
    const h = feelHarness('t1157-z6', batchLevel());
    fillBoardExceptRow0Run(h);
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    setZoom(h.game, 0.5);
    // 带内、盘外空白（格径 16 时盘面窄，取带内远区 x）。
    const blank = { x: DESIGN_W - 20, y: bandMid };
    const layout = gridLayoutFor(ZC, ZR, c);
    expect(hitGridCell(layout, c.zoom, blank.x, blank.y), '前置：落点不在任何格内').toBeNull();
    expect(blank.y >= PUZZLE_BAND.yMin && blank.y <= PUZZLE_BAND.yMax, '前置：落点在带内').toBe(true);
    const p = gscreen(h, blank.x, blank.y);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    expect(gl._focusActive, '带内未命中 ⇒ 起聚焦').toBe(true);
    for (let i = 0; i < tweenFrames(ZOOM_FOCUS_MS); i++) gframe(h, []);
    const midRow = Math.floor(ZR / 2);
    const midCol = Math.floor(ZC / 2);
    const done = gridLayoutFor(ZC, ZR, c);
    expect(done.colCenterX(midCol), '补间终点把中心格 X 拉到带心').toBeCloseTo(DESIGN_W / 2, 3);
    expect(done.rowCenterY(midRow), '补间终点把中心格 Y 拉到带心').toBeCloseTo(bandMid, 3);
  });
});

// ──────────────────────────── M 组 · 全景 / 返回记忆 ────────────────────────────

describe('[WXG-T-1157] M 全景记忆', () => {
  /** 进入全景并等补间结束（⛔ 在聚焦补间中点胶囊，Q2）。返回 fit 倍率。 */
  function enterPanorama(h: Harness): number {
    const fit = computeFitZoom(h.game.grid.cols, h.game.grid.rows, h.game.grid.contentColSpan());
    setZoom(h.game, fit + PANORAMA_SHOW_DELTA + 0.3);
    void h.game.snapshot;
    // [T-Fix-02] `state` 是手势状态机（无 'focus' 值）⇒ 旧断言恒真；改读 `_focusActive` 真守 Q2 前置。
    expect(ctrlOf(h.game)._focusActive, '前置：非聚焦补间（可点胶囊）').toBe(false);
    capsuleTap(h);
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    return fit;
  }

  /**
   * 双指张开到目标倍率。⚠ down 帧在 `pressBoard` 提前 return（不走 boardHeld）⇒
   * 需「move 帧定 pinchDist0 基线」+「再一 move 帧施张」两帧，单 move 帧只定锚不改倍率。
   */
  function pinchSpread(h: Harness, factor: number): void {
    const p1 = gscreen(h, DESIGN_W / 2 - 60, bandMid);
    const p2 = gscreen(h, DESIGN_W / 2 + 60, bandMid);
    gframe(h, [
      { id: 1, x: p1.x, y: p1.y, phase: 'down' },
      { id: 2, x: p2.x, y: p2.y, phase: 'down' },
    ]);
    // 基线帧（同距 ⇒ 定 pinchDist0，不改 zoom）。
    gframe(h, [
      { id: 1, x: p1.x, y: p1.y, phase: 'move' },
      { id: 2, x: p2.x, y: p2.y, phase: 'move' },
    ]);
    // 施张帧。
    const q2 = gscreen(h, DESIGN_W / 2 + 60 * factor, bandMid);
    gframe(h, [
      { id: 1, x: p1.x, y: p1.y, phase: 'move' },
      { id: 2, x: q2.x, y: q2.y, phase: 'move' },
    ]);
    gframe(h, [{ id: 2, x: q2.x, y: q2.y, phase: 'up' }]);
    gframe(h, [{ id: 1, x: p1.x, y: p1.y, phase: 'up' }]);
    settle(h);
  }

  it('M1 捏合放大作废记忆：全景后张开越 fit+DELTA ⇒ 记忆清空、模式=1；对照=未越阈 ⇒ 模式保持 2', () => {
    // 主腿：张开到明显越阈。
    const h = feelHarness('t1157-m1', bigLevel());
    const gl = ctrlOf(h.game);
    const fit = enterPanorama(h);
    expect(h.game.snapshot.panoramaMode, '前置：已进入全景（模式 2）').toBe(2);
    pinchSpread(h, 1.4);
    expect(cameraOf(h.game).zoom, '前置：张开后越阈').toBeGreaterThan(fit + PANORAMA_SHOW_DELTA);
    expect(gl._memoryActive, '放大越阈 ⇒ 作废记忆').toBe(false);
    expect(h.game.snapshot.panoramaMode, '刷新后模式=1（全景入口）').toBe(1);
    // 对照腿：张开幅度小，zoom 仍 ≤ 阈 ⇒ 记忆保留、模式保持 2。
    const h2 = feelHarness('t1157-m1-ctrl', bigLevel());
    enterPanorama(h2);
    expect(h2.game.snapshot.panoramaMode, '前置：模式 2').toBe(2);
    pinchSpread(h2, 1.02);
    expect(cameraOf(h2.game).zoom, '前置：张开后仍未越阈').toBeLessThanOrEqual(
      fit + PANORAMA_SHOW_DELTA,
    );
    expect(h2.game.snapshot.panoramaMode, '对照：未越阈 ⇒ 模式保持 2').toBe(2);
  });

  it('M2 倒计时边界：进入全景后第 N−2 帧仍模式 2、第 N+1 帧模式 0（激活帧计入，N=ceil(RETURN_MS/STEP)）', () => {
    const h = feelHarness('t1157-m2', bigLevel());
    // 单次进入全景（⛔ 二次点胶囊会命中返回分支而非重进）。
    const fit = computeFitZoom(h.game.grid.cols, h.game.grid.rows, h.game.grid.contentColSpan());
    setZoom(h.game, fit + PANORAMA_SHOW_DELTA + 0.3);
    void h.game.snapshot;
    capsuleTap(h);
    expect(h.game.snapshot.panoramaMode, '刚进入 ⇒ 模式 2').toBe(2);
    const N = Math.ceil(PANORAMA_RETURN_MS / 1000 / STEP_S);
    for (let i = 1; i <= N - 2; i++) gframe(h, []);
    expect(h.game.snapshot.panoramaMode, `第 N−2=${N - 2} 帧仍模式 2`).toBe(2);
    for (let i = 1; i <= 3; i++) gframe(h, []);
    expect(h.game.snapshot.panoramaMode, `第 N+1=${N + 1} 帧倒计时耗尽 ⇒ 模式 0`).toBe(0);
  });

  it('M3 返回补间中按下盘面：相机直接到记忆点、记忆清空、刷新模式=1；补间内相邻两帧 _returnTtl 相等', () => {
    const h = feelHarness('t1157-m3', bigLevel());
    const gl = ctrlOf(h.game);
    const fit = enterPanorama(h);
    const memZoom = fit + PANORAMA_SHOW_DELTA + 0.3;
    const mem = { ...gl._memory };
    expect(gl._memoryActive, '前置：记忆在场').toBe(true);
    // 点胶囊返回 ⇒ 'return' 补间。
    void h.game.snapshot;
    capsuleTap(h);
    expect(gl.state, '前置：进入返回补间（glide 已清）').not.toBe('gliding');
    gframe(h, []);
    const ttl1 = gl._returnTtl;
    gframe(h, []);
    const ttl2 = gl._returnTtl;
    expect(ttl2, '返回补间进行中倒计时不扣').toBe(ttl1);
    // 补间未完时按下盘面 ⇒ _snapFocus 取目标（记忆点），记忆清空。
    const p = gscreen(h, DESIGN_W / 2, bandMid);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
    expect(gl._memoryActive, '按下盘面 ⇒ 记忆清空').toBe(false);
    const c = cameraOf(h.game);
    expect(c.zoom, '相机直接到记忆点倍率').toBeCloseTo(mem.zoom, 6);
    gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
    void h.game.snapshot;
    expect(h.game.snapshot.panoramaMode, '刷新后模式=1（仍在阈上）').toBe(1);
    expect(memZoom, '（哨兵：记忆倍率确在阈上）').toBeGreaterThan(fit + PANORAMA_SHOW_DELTA);
  });

  it('M4 记忆只有一份：全景→返回→平移→再全景→返回 ⇒ 第二次返回落新视角，非第一次记忆点', () => {
    const h = feelHarness('t1157-m4', bigLevel());
    enterPanorama(h);
    void h.game.snapshot;
    capsuleTap(h); // 返回
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(ctrlOf(h.game)._memoryActive, '第一次返回后记忆清空').toBe(false);
    // 平移到新视角（拖动越阈，抬手后先待滑行收敛再读数）。
    const end = flingAt(h, 30, 3, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    settle(h);
    const oxNew = cameraOf(h.game).offsetX;
    expect(oxNew, '前置：平移后 offsetX 变化').not.toBe(0);
    // 再进全景（记新视角）→ 返回。
    void h.game.snapshot;
    expect(h.game.snapshot.panoramaMode, '前置：再进全景入口亮').toBe(1);
    capsuleTap(h);
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    void h.game.snapshot;
    capsuleTap(h);
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(cameraOf(h.game).offsetX, '第二次返回落在新视角').toBeCloseTo(oxNew, 3);
  });

  it('M5 全景补间中再点胶囊：起返回补间，结束时相机=记忆点、记忆清空', () => {
    const h = feelHarness('t1157-m5', bigLevel());
    const gl = ctrlOf(h.game);
    const fit = computeFitZoom(h.game.grid.cols, h.game.grid.rows, h.game.grid.contentColSpan());
    setZoom(h.game, fit + PANORAMA_SHOW_DELTA + 0.3);
    void h.game.snapshot;
    capsuleTap(h); // 进全景（补间开始，<PANORAMA_MS 未完）
    expect(gl._memoryActive, '前置：进全景记忆在场').toBe(true);
    gframe(h, []); // 补间未完
    void h.game.snapshot;
    capsuleTap(h); // 补间中再点 ⇒ 起返回补间
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(gl._memoryActive, '返回补间结束 ⇒ 记忆清空').toBe(false);
    expect(cameraOf(h.game).zoom, '相机=记忆点倍率').toBeCloseTo(fit + PANORAMA_SHOW_DELTA + 0.3, 6);
  });

  it('M6 任何盘面点击都取消、拖动不取消（Q3 钉住）：模式 2 下拖动越阈抬手仍 2；点击紧邻中心格即离开 2', () => {
    const h = feelHarness('t1157-m6', bigLevel());
    enterPanorama(h);
    expect(h.game.snapshot.panoramaMode, '前置：模式 2').toBe(2);
    // 单指拖动越阈后抬手 ⇒ 不提交点击 ⇒ 记忆保留、模式仍 2（先待滑行收敛）。
    const end = flingAt(h, 12, 2, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    settle(h);
    expect(h.game.snapshot.panoramaMode, '拖动不取消 ⇒ 模式仍 2').toBe(2);
    // 点击紧邻原视角中心的格 ⇒ _commitTap 取消记忆 ⇒ 离开 2。
    tapCell(h, Math.floor(BR / 2), Math.floor(BC / 2));
    expect(h.game.snapshot.panoramaMode, '任何盘面点击都取消 ⇒ 离开模式 2').not.toBe(2);
  });
});


// ───────────────────────────────── G 组 · 惯性衰减 ─────────────────────────────────

describe('[WXG-T-1157] G 惯性衰减', () => {
  it('G1 衰减律：抬手帧后 v₀ 起，每帧 glideSpeed / 上一帧 = CAMERA_GLIDE_KEEP ** STEP_S', () => {
    const h = feelHarness('t1157-g1', bigLevel());
    const gl = ctrlOf(h.game);
    // [T-Fix-01] ⛔ 旧快甩 d=80（v₀≈4800）滑行早期即撞 clamp ⇒ 钉住 Q1「贴边仍滑行」。
    // 改用 BRAKE_FLING_D（v₀=360）：不等式 总滑行距离 ≈ v₀ / ln(1/KEEP)
    // = 360 / ln(1/0.12) ≈ 170 设计 px < 抬手时 +X 方向剩余 clamp 余量（maxOffX−offsetX ≈ 570 px）
    // ⇒ 全程不贴边（G2 逐帧 offsetX 变化断言兜底）。
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state, '前置：快甩抬手 ⇒ gliding').toBe('gliding');
    const v0 = gl.glideSpeed;
    expect(v0, '前置：滑行速度在场（⛔ 空转）').toBeGreaterThan(CAMERA_GLIDE_V_STOP);
    let prev = v0;
    for (let i = 1; i <= 5; i++) {
      gframe(h, []);
      expect(gl.state, `第 ${i} 帧仍 gliding`).toBe('gliding');
      expect(gl.glideSpeed / prev, `第 ${i} 帧衰减比 = k`).toBeCloseTo(K_STEP, 9);
      prev = gl.glideSpeed;
    }
  });

  it('G2 收敛帧：n* 由循环求（v₀·k^n < V_STOP），n*−1 帧仍 gliding 且逐帧 offsetX 变化（未贴边）、n* 帧 idle 且速度归 0，之后相机逐位不变', () => {
    const h = feelHarness('t1157-g2', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    // [T-Fix-01] 与 G1 同口径不贴边甩速（不等式见 G1 注释）：总滑行距离
    // v₀ / ln(1/KEEP) = 360 / ln(1/0.12) ≈ 170 设计 px < 抬手时 +X 剩余 clamp 余量（≈570 px）。
    const end = flingAt(h, BRAKE_FLING_D, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state).toBe('gliding');
    const v0 = gl.glideSpeed;
    // n* = 使 v₀·k^n < CAMERA_GLIDE_V_STOP 的最小 n（⛔ 写死帧数）。
    let nStar = 0;
    let v = v0;
    while (v >= CAMERA_GLIDE_V_STOP) {
      v *= K_STEP;
      nStar += 1;
    }
    // [T-Fix-01] 抬手帧 → n*−1 帧逐帧断言 offsetX 相对上一帧严格变化 ⇒ 相机始终在动（未贴边），
    // 「仍 gliding」不再可能钉住 Q1（贴边静止仍滑行）现行为。
    let prevX = c.offsetX;
    for (let i = 1; i < nStar; i++) {
      gframe(h, []);
      expect(c.offsetX, `第 ${i} 帧（< n*=${nStar}）offsetX 相对上一帧变化（未贴边）`).not.toBe(prevX);
      prevX = c.offsetX;
      expect(gl.state, `第 ${i} 帧（< n*=${nStar}）仍 gliding`).toBe('gliding');
    }
    gframe(h, []);
    expect(gl.state, `第 n*=${nStar} 帧收敛回 idle`).toBe('idle');
    expect(gl.glideSpeed, '收敛帧速度归 0').toBe(0);
    const frozen = { ...cameraOf(h.game) };
    gframe(h, []);
    gframe(h, []);
    expect(cameraOf(h.game), '收敛后两帧相机逐位不变').toEqual(frozen);
  });

  it('G3 滑行速度阈值两侧：d=V_MIN·STEP_S×1.25 抬手 ⇒ gliding；×0.75 ⇒ idle 且抬手后相机零自造位移', () => {
    // 高于阈值腿：v = 100 ≥ 80 ⇒ gliding。
    const h = feelHarness('t1157-g3-hi', bigLevel());
    const gl = ctrlOf(h.game);
    const endHi = flingAt(h, CAMERA_FLICK_V_MIN * STEP_S * 1.25, 4, 1, 0);
    const eHi = gscreen(h, endHi.x, endHi.y);
    expect(gl.state, '前置：越阈后已进 panning').toBe('panning');
    gframe(h, [{ id: 1, x: eHi.x, y: eHi.y, phase: 'up' }]);
    expect(gl.state, '抬手速度 ≥ FLICK_V_MIN ⇒ gliding').toBe('gliding');
    // 低于阈值腿：v = 60 < 80 ⇒ 直回 idle，抬手后相机不再自移。
    const h2 = feelHarness('t1157-g3-lo', bigLevel());
    const gl2 = ctrlOf(h2.game);
    const endLo = flingAt(h2, CAMERA_FLICK_V_MIN * STEP_S * 0.75, 4, 1, 0);
    const eLo = gscreen(h2, endLo.x, endLo.y);
    expect(gl2.state, '前置：已进 panning').toBe('panning');
    gframe(h2, [{ id: 1, x: eLo.x, y: eLo.y, phase: 'up' }]);
    expect(gl2.state, '抬手速度 < FLICK_V_MIN ⇒ 直回 idle').toBe('idle');
    const frozen = { ...cameraOf(h2.game) };
    gframe(h2, []);
    gframe(h2, []);
    expect(cameraOf(h2.game), 'idle 后相机零自造位移').toEqual(frozen);
  });

  it('G4 甩后停住再抬：快速拖动 4 帧后停住 4 帧（仍按住）抬手 ⇒ idle、不滑行', () => {
    const h = feelHarness('t1157-g4', bigLevel());
    const gl = ctrlOf(h.game);
    const end = flingAt(h, 80, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    expect(gl.state, '前置：快速拖动中 = panning').toBe('panning');
    for (let i = 0; i < 4; i++) {
      gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'move' }]); // 停住不动（零位移样本入环）
    }
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state, '停住后抬手速度 = 0 ⇒ idle 不滑行').toBe('idle');
    expect(gl.glideSpeed).toBe(0);
  });

  it('G5 竖直与斜向方向：向下 / 右下快甩，滑行期 offsetY（及 offsetX）逐帧变化符号与拖动期相同、无反向', () => {
    // 竖直腿。
    const h = feelHarness('t1157-g5-v', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const oyBefore = c.offsetY;
    const endV = flingAt(h, CAMERA_FLICK_V_MIN * STEP_S * 1.25, 4, 0, -1); // 设计向下
    const e = gscreen(h, endV.x, endV.y);
    const oyDrag0 = c.offsetY;
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state, '前置：向下快甩进 gliding').toBe('gliding');
    const signY = Math.sign(oyDrag0 - oyBefore);
    expect(signY, '前置：拖动期 offsetY 有明确方向').not.toBe(0);
    let prevY = c.offsetY;
    for (let i = 1; i <= 6; i++) {
      gframe(h, []);
      const d = c.offsetY - prevY;
      expect(Math.sign(d), `滑行第 ${i} 帧 offsetY 变化符号同向（无反向）`).toBe(signY);
      prevY = c.offsetY;
    }
    // 斜向腿（右下）。
    const h2 = feelHarness('t1157-g5-d', bigLevel());
    const gl2 = ctrlOf(h2.game);
    const c2 = cameraOf(h2.game);
    const oxBefore = c2.offsetX;
    const oyBefore2 = c2.offsetY;
    const endD = flingAt(h2, CAMERA_FLICK_V_MIN * STEP_S * 1.25, 4, 1, -1);
    const e2 = gscreen(h2, endD.x, endD.y);
    const ox0 = c2.offsetX;
    const oy0 = c2.offsetY;
    gframe(h2, [{ id: 1, x: e2.x, y: e2.y, phase: 'up' }]);
    expect(gl2.state, '前置：斜向快甩进 gliding').toBe('gliding');
    const sx = Math.sign(ox0 - oxBefore);
    const sy = Math.sign(oy0 - oyBefore2);
    expect(sx, '前置：斜向拖动 X 有方向').not.toBe(0);
    expect(sy, '前置：斜向拖动 Y 有方向').not.toBe(0);
    let pX = c2.offsetX;
    let pY = c2.offsetY;
    for (let i = 1; i <= 6; i++) {
      gframe(h2, []);
      expect(Math.sign(c2.offsetX - pX), `滑行第 ${i} 帧 offsetX 同向`).toBe(sx);
      expect(Math.sign(c2.offsetY - pY), `滑行第 ${i} 帧 offsetY 同向`).toBe(sy);
      pX = c2.offsetX;
      pY = c2.offsetY;
    }
  });
});
