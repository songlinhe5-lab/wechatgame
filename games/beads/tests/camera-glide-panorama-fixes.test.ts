/**
 * [WXG-T-1159] 相机惯性贴边停滑（Q1）与补间中途全景记忆（Q2）修复单测
 * （spec `beads-camera-glide-panorama-fixes` §6，严格 TDD：Q1-1/Q1-2/Q1-3/Q2-1/Q2-2
 * 在 Base Commit 源码上必红，改源码后转绿，K-089）。
 *
 * 口径：
 * - 输入一律走 `gframe` 真输入链（K-038）；几何一律从 `gridLayoutFor` / `computeFitZoom`
 *   真源取数（K-085）；常量全部 import，⛔ 冻结值字面量；
 * - 私有字段（`_focusActive/_tweenKind/_focusTo/_memoryActive/_memory/_offscreenArrowVisible/
 *   _panoramaMode`）仅**只读断言**（spec §3 授权），⛔ 写私有字段造状态
 *   （`_settings.values.reduceMotion` 写入沿用 `board-camera.test.ts` L1386 既有先例，
 *   属设置面而非控制器状态伪造）；
 * - helper 与 `camera-feel.test.ts` 同形，本文件自建（⛔ 改 helpers.ts 或既有测试文件）；
 * - **Q1-4 缺口（用户 2026-12-03 裁定：跳过并登记）**：spec §6 Q1-4 前提「某轴
 *   `minOff === maxOff`」在 `clampCamera` 现行公式下数学不可达——X 余量
 *   `= DESIGN_W − 2·minVis(z) + b.w(z)` 在 `z∈[0.2,2]`、任意盘幅下恒 ≥ 300px，
 *   Y 余量恒 ≥ 884px（退化居中分支 = 死代码）。本文件以「前提不可达」数值守卫例
 *   （Q1-4 编号保留）替代原场景，详情记入 checklist §3 与回传报告，留待规划端修订 spec。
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
  BEAD_GAP,
  BEAD_PITCH,
  BOARD_TAP_MOVE_THRESHOLD,
  CAMERA_BRAKE_V,
  CAMERA_GLIDE_V_STOP,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  DESIGN_W,
  LEVEL_TIME_MIN,
  PANORAMA_MS,
  PANORAMA_RECT,
  PANORAMA_SHOW_DELTA,
  PUZZLE_BAND,
  ZOOM_FOCUS_GRID_PX,
  ZOOM_FOCUS_TARGET,
  gridLayoutFor,
  liveDesignHeight,
} from '../src/config/tuning.js';
import {
  MIN_VISIBLE_CELLS,
  clampCamera,
  computeFitOffsetY,
  computeFitZoom,
} from '../src/systems/board-camera.js';

const STEP_S = 1 / 60;
const BC = 22;
const BR = 17;
const bandMid = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;

/** 一帧完整固定步（与 `camera-feel.test.ts::gframe` 同形）。 */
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

/** 控制器只读视图（spec §3 授权私有读取；返回**活引用**，字段逐帧可读）。 */
interface CtrlView {
  state: string;
  glideSpeed: number;
  offscreenArrowX: number;
  offscreenArrowY: number;
  _focusActive: boolean;
  _tweenKind: string | null;
  _focusTo: { zoom: number; ox: number; oy: number };
  _memoryActive: boolean;
  _memory: { zoom: number; ox: number; oy: number };
  _offscreenArrowVisible: boolean;
  _panoramaMode: number;
}
function ctrlOf(game: BeadsGame): CtrlView {
  return (game as unknown as { _board: CtrlView })._board;
}

function setZoom(game: BeadsGame, z: number): void {
  (game as unknown as { _board: { setZoom(v: number): void } })._board.setZoom(z);
}

/** 22×17 三色交错大盘（同 `camera-feel::bigLevel` 口径，本文件自建）。 */
function bigLevel(): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    id: 98,
    cols: BC,
    rows: BR,
    time: LEVEL_TIME_MIN,
    pattern: Array.from({ length: BR }, (_, r) =>
      Array.from({ length: BC }, (_, c) => String(((r + c) % 3) + 1)).join(''),
    ),
  });
}

/**
 * Q2-2 夹具：22×17，色 1 目标空格全部集中在**左下角**（rows 15–16 × cols 0–2 共 6 格），
 * 其余 2/3 交错（三色下限满足校验）。`noAssemble` 下全盘 empty ⇒ 选中色 1 的全部目标
 * 即该角块；zoom 1.5 时角块行心 y ≥ 1177 > `PUZZLE_BAND.yMax` ⇒ 全部离带。
 */
function cornerLevel(): ReturnType<typeof simpleTestLevel> {
  return simpleTestLevel({
    id: 99,
    cols: BC,
    rows: BR,
    time: LEVEL_TIME_MIN,
    pattern: Array.from({ length: BR }, (_, r) =>
      Array.from({ length: BC }, (_, c) =>
        r >= BR - 2 && c <= 2 ? '1' : (r + c) % 2 === 0 ? '2' : '3',
      ).join(''),
    ),
  });
}

const fixHarness = (key: string, level: ReturnType<typeof simpleTestLevel>): Harness =>
  createBeadsHarness({
    noAssemble: true,
    levels: [level],
    saveKey: `wxgame.beads.test.${key}`,
  });

/**
 * 盘面中心起手快甩（同 `camera-feel::flingAt`）：down 于盘心 ⇒ 越阈帧 + `frames` 帧
 * 每帧设计位移 `dDesign` ⇒ 采样环全为等距帧 ⇒ 抬手速度 = `dDesign / STEP_S`。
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

/** Q1-3 专用：越阈帧后每帧**分轴**位移（X 高速 / Y 中低速），抬手速度 = (stepX, stepY)/STEP_S。 */
function flingXY(h: Harness, stepX: number, stepY: number, frames: number): { x: number; y: number } {
  let ax = DESIGN_W / 2;
  let ay = bandMid;
  let s = gscreen(h, ax, ay);
  gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'down' }]);
  ax += BOARD_TAP_MOVE_THRESHOLD + 1;
  ay += BOARD_TAP_MOVE_THRESHOLD + 1;
  s = gscreen(h, ax, ay);
  gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'move' }]);
  for (let i = 1; i <= frames; i++) {
    ax += stepX;
    ay += stepY;
    s = gscreen(h, ax, ay);
    gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'move' }]);
  }
  return { x: ax, y: ay };
}

/** 胶囊真链点击（K-038，同 `camera-feel::capsuleTap`）；down/up 分帧版供「当帧读数」用例。 */
function capsuleDown(h: Harness): void {
  void h.game.snapshot;
  const c = gscreen(h, PANORAMA_RECT.x + PANORAMA_RECT.w / 2, PANORAMA_RECT.y + PANORAMA_RECT.h / 2);
  gframe(h, [{ id: 1, x: c.x, y: c.y, phase: 'down' }]);
}
function capsuleUp(h: Harness): void {
  const c = gscreen(h, PANORAMA_RECT.x + PANORAMA_RECT.w / 2, PANORAMA_RECT.y + PANORAMA_RECT.h / 2);
  gframe(h, [{ id: 1, x: c.x, y: c.y, phase: 'up' }]);
}
function capsuleTap(h: Harness): void {
  capsuleDown(h);
  capsuleUp(h);
}

/** 屏外箭头真链点击（位置 = 控制器只读投影值，⛔ 另推几何，K-085）。 */
function arrowTap(h: Harness): void {
  void h.game.snapshot;
  const gl = ctrlOf(h.game);
  expect(gl._offscreenArrowVisible, '前置：箭头在场').toBe(true);
  const p = gscreen(h, gl.offscreenArrowX, gl.offscreenArrowY);
  gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
  gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
}

/** 从 `gridLayoutFor` 当前相机取格心屏幕坐标并点击（K-085 + K-038）。 */
function tapCell(h: Harness, row: number, col: number): void {
  const layout = gridLayoutFor(h.game.grid.cols, h.game.grid.rows, cameraOf(h.game));
  const p = gscreen(h, layout.colCenterX(col), layout.rowCenterY(row));
  gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'down' }]);
  gframe(h, [{ id: 1, x: p.x, y: p.y, phase: 'up' }]);
}

/** 推进到滑行收敛（state=idle，上限 200 帧），消除甩后惯性对后续读数的污染。 */
function settle(h: Harness): void {
  const gl = ctrlOf(h.game);
  let f = 0;
  while (gl.state === 'gliding') {
    f += 1;
    expect(f, '滑行收敛上限 200 帧').toBeLessThanOrEqual(200);
    gframe(h, []);
  }
}

const tweenFrames = (ms: number): number => Math.ceil(ms / 1000 / STEP_S) + 2;

/** 当前相机与补间目标的偏移距（px）。 */
function offsetDist(c: BoardCamera, to: { ox: number; oy: number }): number {
  return Math.hypot(c.offsetX - to.ox, c.offsetY - to.oy);
}

/**
 * 推进滑行直到该轴位移**逐位不再变化**（= 撞边后的第一个静止帧，上限 200 帧）。
 * 修复后：撞边当帧即已清零该轴（视残余速度归 idle 或只留另一轴）；
 * Base 源码：贴边后仍保持 gliding 直至速度自然衰减 ⇒ 退出时断言即可见差异。
 */
function glideUntilAxisStops(h: Harness, axis: 'x' | 'y'): void {
  const c = cameraOf(h.game);
  let prev = axis === 'x' ? c.offsetX : c.offsetY;
  let f = 0;
  for (;;) {
    gframe(h, []);
    const now = axis === 'x' ? c.offsetX : c.offsetY;
    if (now === prev) return;
    prev = now;
    f += 1;
    expect(f, '撞边推进上限 200 帧').toBeLessThanOrEqual(200);
  }
}

// ───────────────────────────── Q1 · 贴边当帧停滑 ─────────────────────────────

describe('[WXG-T-1159] Q1 惯性贴边停滑', () => {
  it('Q1-1 单轴快甩撞边当帧停滑：+X 80px×4 抬手推进至 offsetX 触达右边界 ⇒ idle、glideSpeed=0，紧接短按该色空格照常落子；−Y 撞底边同理', () => {
    const h = fixHarness('t1159-q11', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const end = flingAt(h, 80, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state, '前置：快甩抬手 ⇒ gliding').toBe('gliding');
    glideUntilAxisStops(h, 'x');
    expect(gl.state, '撞边当帧已归 idle（Base：仍 gliding ⇒ 红）').toBe('idle');
    expect(gl.glideSpeed, '滑行速度归 0').toBe(0);
    // 紧接：选中色 1，短按盘面可见的该色空格 ⇒ 不被 brakeSwallow 吞。
    const slot = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(slot), '前置：选中色 1').toBe(true);
    const layout = gridLayoutFor(BC, BR, c);
    let tr = -1;
    let tc = -1;
    for (let r = 0; r < BR && tr < 0; r++) {
      for (let col = 0; col < BC && tr < 0; col++) {
        if (h.game.grid.requiredColor(r, col) !== 1) continue;
        const x = layout.colCenterX(col);
        const y = layout.rowCenterY(r);
        if (x >= 0 && x <= DESIGN_W && y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax) {
          tr = r;
          tc = col;
        }
      }
    }
    expect(tr, '前置：贴边视角下存在可见的色 1 空格').toBeGreaterThanOrEqual(0);
    const taps0 = h.game.tapsThisLevel;
    const lp = gscreen(h, layout.colCenterX(tc), layout.rowCenterY(tr));
    gframe(h, [{ id: 1, x: lp.x, y: lp.y, phase: 'down' }]);
    expect(gl.state, '停滑后短按 ⇒ pendingTap（Base：brakeSwallow ⇒ 红）').toBe('pendingTap');
    gframe(h, [{ id: 1, x: lp.x, y: lp.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '抬手照常提交 ⇒ taps +1').toBe(taps0 + 1);
    expect(h.game.grid.cell(tr, tc)?.state, '成功落子').toBe('filled');
    // −Y 腿：向底边快甩，撞边当帧同样 idle、速度归 0。
    const h2 = fixHarness('t1159-q11y', bigLevel());
    const gl2 = ctrlOf(h2.game);
    const endV = flingAt(h2, 80, 4, 0, -1);
    const ev = gscreen(h2, endV.x, endV.y);
    gframe(h2, [{ id: 1, x: ev.x, y: ev.y, phase: 'up' }]);
    expect(gl2.state, '前置：向下快甩 ⇒ gliding').toBe('gliding');
    glideUntilAxisStops(h2, 'y');
    expect(gl2.state, '−Y 撞底边当帧 idle（Base：gliding ⇒ 红）').toBe('idle');
    expect(gl2.glideSpeed, '−Y 速度归 0').toBe(0);
  });

  it('Q1-2 已贴边再同向快甩：抬手同帧即归 idle、glideSpeed=0、offsetX 逐位不变；下一帧短按正常响应', () => {
    const h = fixHarness('t1159-q12', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    // 先把相机推到 +X clamp 上限并静止。
    const end1 = flingAt(h, 80, 4, 1, 0);
    const e1 = gscreen(h, end1.x, end1.y);
    gframe(h, [{ id: 1, x: e1.x, y: e1.y, phase: 'up' }]);
    settle(h);
    const oxEdge = c.offsetX;
    expect(oxEdge, '前置：相机已贴 +X 边（offsetX > 0）').toBeGreaterThan(0);
    // 再沿 +X 快甩 4 帧并抬手。
    const end2 = flingAt(h, 80, 4, 1, 0);
    const e2 = gscreen(h, end2.x, end2.y);
    gframe(h, [{ id: 1, x: e2.x, y: e2.y, phase: 'up' }]);
    expect(gl.state, '抬手同帧即 idle（Base：gliding ⇒ 红）').toBe('idle');
    expect(gl.glideSpeed, '无幽灵速度').toBe(0);
    expect(c.offsetX, 'offsetX 逐位不变').toBe(oxEdge);
    // 下一帧短按盘面正常响应。
    const taps0 = h.game.tapsThisLevel;
    gframe(h, [{ id: 1, x: e2.x, y: e2.y, phase: 'down' }]);
    expect(gl.state, '短按 ⇒ pendingTap').toBe('pendingTap');
    gframe(h, [{ id: 1, x: e2.x, y: e2.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '抬手提交（未被吞）').toBe(taps0 + 1);
  });

  it('Q1-3 斜向快甩贴单边（X 贴边、Y 未贴边）：X 撞边当帧清零、Y 继续滑行、glideSpeed ≤ BRAKE_V；原地点按 ⇒ pendingTap 非 brakeSwallow', () => {
    const h = fixHarness('t1159-q13', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    // 先贴 +X 边（距右界 0 < 30px），Y 回中位余量。
    const end1 = flingAt(h, 80, 4, 1, 0);
    const e1 = gscreen(h, end1.x, end1.y);
    gframe(h, [{ id: 1, x: e1.x, y: e1.y, phase: 'up' }]);
    settle(h);
    const oxEdge = c.offsetX;
    const oy0 = c.offsetY;
    // 斜向快甩：X=30px/帧（1800 px/s ≥ 1800）、Y=1.6px/帧（96 px/s，抬手后落 (V_STOP, BRAKE_V]）。
    const end2 = flingXY(h, 30, 1.6, 4);
    const e2 = gscreen(h, end2.x, end2.y);
    gframe(h, [{ id: 1, x: e2.x, y: e2.y, phase: 'up' }]);
    expect(gl.state, '前置：抬手后仍 gliding（Y 残余）').toBe('gliding');
    expect(gl.glideSpeed, '抬手帧 glideSpeed ≤ BRAKE_V（Base：含虚高 X 分量 ≫ BRAKE_V ⇒ 红）').toBeLessThanOrEqual(
      CAMERA_BRAKE_V,
    );
    expect(gl.glideSpeed, 'Y 残余仍在 V_STOP 阈上').toBeGreaterThan(CAMERA_GLIDE_V_STOP);
    expect(c.offsetX, 'X 撞边当帧清零：offsetX 逐位不变').toBe(oxEdge);
    const oy1 = c.offsetY;
    expect(oy1, 'Y 未贴边：抬手帧 offsetY 已推进').not.toBe(oy0);
    gframe(h, []);
    expect(c.offsetY, '下一帧 offsetY 继续推进').not.toBe(oy1);
    expect(gl.state, '仍 gliding（Y 单轴）').toBe('gliding');
    expect(gl.glideSpeed, '下一帧仍 ≤ BRAKE_V').toBeLessThanOrEqual(CAMERA_BRAKE_V);
    // 原地点按 ⇒ pendingTap（Base：幽灵速度吞成 brakeSwallow ⇒ 红）。
    const taps0 = h.game.tapsThisLevel;
    gframe(h, [{ id: 1, x: e2.x, y: e2.y, phase: 'down' }]);
    expect(gl.state, '原地点按 ⇒ pendingTap 非 brakeSwallow').toBe('pendingTap');
    gframe(h, [{ id: 1, x: e2.x, y: e2.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '抬手正常提交').toBe(taps0 + 1);
  });

  it('Q1-4 前提不可达·缺口守卫：clampCamera 公式下任意盘幅/倍率两轴滑行余量恒 > 0（minOff===maxOff 不可构造，用户裁定跳过原场景并登记）', () => {
    // 数值守卫（非原场景）：X 余量 = DESIGN_W − 2·minVis(z) + b.w(z,n)；
    // Y 余量 = liveDesignHeight − 2·minVis(z) + b.h(z,n)；z∈[CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]、
    // n∈[1,32] 全域扫描 ⇒ 余量下界 > 0 ⇒ spec §6 Q1-4「无可拖余量轴」夹具不存在。
    const H = liveDesignHeight();
    let minX = Infinity;
    let minY = Infinity;
    const steps = Math.round((CAMERA_ZOOM_MAX - CAMERA_ZOOM_MIN) / 0.01);
    for (let i = 0; i <= steps; i++) {
      const z = CAMERA_ZOOM_MIN + i * 0.01;
      const minVis = MIN_VISIBLE_CELLS * BEAD_PITCH * z;
      for (let n = 1; n <= 32; n++) {
        const b = (n * BEAD_PITCH - BEAD_GAP) * z;
        minX = Math.min(minX, DESIGN_W - 2 * minVis + b);
        minY = Math.min(minY, H - 2 * minVis + b);
      }
    }
    expect(minX, 'X 轴余量全域下界 > 0 ⇒ minOffX===maxOffX 不可构造').toBeGreaterThan(0);
    expect(minY, 'Y 轴余量全域下界 > 0 ⇒ minOffY===maxOffY 不可构造').toBeGreaterThan(0);
  });

  it('Q1-5 未贴边正常滑行与刹停回归对照：BRAKE_FLING_D 快甩不贴边 ⇒ gliding 推进；速度 > BRAKE_V 时原地点按仍正常 brakeSwallow（零误伤）', () => {
    const h = fixHarness('t1159-q15', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const d = CAMERA_BRAKE_V * STEP_S * 3; // v₀ = 360 > BRAKE_V，总滑行 ≈ 170px << 右边界余量
    const end = flingAt(h, d, 4, 1, 0);
    const e = gscreen(h, end.x, end.y);
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(gl.state, '前置：抬手 ⇒ gliding').toBe('gliding');
    const oxPrev = c.offsetX;
    gframe(h, []);
    expect(c.offsetX, '未贴边：offsetX 仍在推进').not.toBe(oxPrev);
    expect(gl.glideSpeed, '速度仍在 BRAKE_V 阈上').toBeGreaterThan(CAMERA_BRAKE_V);
    const taps0 = h.game.tapsThisLevel;
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'down' }]);
    expect(gl.state, '阈上按下 ⇒ 照常 brakeSwallow（Base 同绿 = 零误伤对照）').toBe('brakeSwallow');
    gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
    expect(h.game.tapsThisLevel, '吞 tap：taps 零增量').toBe(taps0);
  });
});

// ─────────────────────── Q2 · 补间中途全景记忆 ───────────────────────

describe('[WXG-T-1159] Q2 补间中途全景记忆', () => {
  it('Q2-1 低倍聚焦补间中途点全景：记忆 = 聚焦目标（非半路态）、零瞬跳、全景到 fit、返回精确到位', () => {
    const h = fixHarness('t1159-q21', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const fit = computeFitZoom(BC, BR, h.game.grid.contentColSpan());
    setZoom(h.game, 0.5);
    expect(gridLayoutFor(BC, BR, c).pitch, '前置：低倍（pitch < ZOOM_FOCUS_GRID_PX）').toBeLessThan(
      ZOOM_FOCUS_GRID_PX,
    );
    tapCell(h, 3, 5);
    expect(gl._focusActive, '前置：聚焦补间已起').toBe(true);
    expect(gl._tweenKind, '前置：kind = focus').toBe('focus');
    const expectedTo = { ...gl._focusTo };
    expect(expectedTo.zoom, '前置：补间目标 = ZOOM_FOCUS_TARGET').toBeCloseTo(ZOOM_FOCUS_TARGET, 9);
    // 推进至补间中途：已越过全景胶囊阈、仍明显低于聚焦目标。
    let f = 0;
    while (c.zoom <= fit + PANORAMA_SHOW_DELTA) {
      f += 1;
      expect(f, '中途推进上限 40 帧').toBeLessThanOrEqual(40);
      gframe(h, []);
    }
    expect(c.zoom, '前置：中途仍 < 目标 − 0.05').toBeLessThan(ZOOM_FOCUS_TARGET - 0.05);
    expect(gl._panoramaMode, '前置：胶囊在场（mode 1）').toBe(1);
    capsuleDown(h);
    const midZoom = c.zoom; // down 帧后读数（聚焦补间在 down 帧仍推进 1 步）
    capsuleUp(h); // up 帧：activatePanorama 提交 + 全景首步
    expect(gl._memoryActive, 'THEN-1：记忆在场').toBe(true);
    const m = gl._memory;
    expect(m.zoom, '记忆 zoom = 聚焦目标（Base：记半路 midZoom ⇒ 红）').toBeCloseTo(expectedTo.zoom, 6);
    expect(m.ox, '记忆 ox = 聚焦目标').toBeCloseTo(expectedTo.ox, 6);
    expect(m.oy, '记忆 oy = 聚焦目标').toBeCloseTo(expectedTo.oy, 6);
    expect(c.zoom, 'THEN-2 零瞬跳：提交帧不跳升至聚焦目标').toBeLessThanOrEqual(midZoom + 1e-6);
    expect(c.zoom, '提交帧不低于 fit').toBeGreaterThanOrEqual(fit - 1e-6);
    gframe(h, []);
    expect(c.zoom, '全景第 1 步仍 ≤ midZoom（自当前态平滑缩回）').toBeLessThanOrEqual(midZoom + 1e-6);
    // THEN-3：全景到位 ⇒ fit。
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(c.zoom, '全景到位 fit').toBeCloseTo(fit, 6);
    expect(c.offsetX, '全景到位 offsetX=0').toBeCloseTo(0, 6);
    expect(c.offsetY, '全景到位 offsetY').toBeCloseTo(computeFitOffsetY(BR, fit, h.game.grid), 6);
    // THEN-4：返回 ⇒ 精确落到 expectedTo。
    capsuleTap(h);
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(c.zoom, '返回到聚焦目标倍率（Base：回到半路态 ⇒ 红）').toBeCloseTo(expectedTo.zoom, 6);
    expect(c.offsetX, '返回到聚焦目标 ox').toBeCloseTo(expectedTo.ox, 6);
    expect(c.offsetY, '返回到聚焦目标 oy').toBeCloseTo(expectedTo.oy, 6);
    expect(gl._memoryActive, '返回完成 ⇒ 记忆清空').toBe(false);
  });

  it('Q2-2 屏外箭头 target 补间中途点全景：记忆 = clamp 后目标位、零瞬跳、返回精确到位', () => {
    const h = fixHarness('t1159-q22', cornerLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const fit = computeFitZoom(BC, BR, h.game.grid.contentColSpan());
    setZoom(h.game, 1.5); // 1.5 > fit + PANORAMA_SHOW_DELTA
    const slot = h.game.giveTrayBead(1);
    expect(h.game.selectTraySlot(slot), '前置：选中色 1').toBe(true);
    void h.game.snapshot;
    expect(gl._offscreenArrowVisible, '前置：左下角块全部离带 ⇒ 箭头在场').toBe(true);
    arrowTap(h);
    expect(gl._tweenKind, '前置：target 补间已起').toBe('target');
    expect(gl._focusActive, '前置：补间在途').toBe(true);
    const expectedTo = { ...gl._focusTo };
    // [WXG-T-1159 §3.2] 修复后 _focusTo 写入的目标位已预夹取：再跑 clampCamera 逐位不变。
    const probe: BoardCamera = { zoom: expectedTo.zoom, offsetX: expectedTo.ox, offsetY: expectedTo.oy };
    clampCamera(probe, BC, BR);
    expect(probe.zoom, '前置：expectedTo 已满足 clampCamera').toBe(expectedTo.zoom);
    expect(probe.offsetX).toBe(expectedTo.ox);
    expect(probe.offsetY).toBe(expectedTo.oy);
    for (let i = 0; i < 4; i++) gframe(h, []);
    expect(offsetDist(c, expectedTo), '前置：补间中途 dist 仍 > 20px').toBeGreaterThan(20);
    capsuleDown(h);
    const midOff = { ox: c.offsetX, oy: c.offsetY };
    capsuleUp(h);
    const m = gl._memory;
    expect(m.zoom, 'THEN-1：记忆 = 补间目标（Base：记半路 midOff ⇒ 红）').toBeCloseTo(expectedTo.zoom, 6);
    expect(m.ox, '记忆 ox = clamp 后目标位（Base：半路 ⇒ 红）').toBeCloseTo(expectedTo.ox, 6);
    expect(m.oy, '记忆 oy = clamp 后目标位（Base：半路 ⇒ 红）').toBeCloseTo(expectedTo.oy, 6);
    // THEN-2 零瞬跳：提交帧与全景首帧偏移位于 midOff 与 0 之间（未先瞬跳到 expectedTo）。
    expect(c.offsetX, '提交帧 offsetX ∈ [midOff, 0]').toBeLessThanOrEqual(Math.max(midOff.ox, 0) + 1e-6);
    expect(c.offsetX).toBeGreaterThanOrEqual(Math.min(midOff.ox, 0) - 1e-6);
    expect(c.offsetY).toBeLessThanOrEqual(Math.max(midOff.oy, 0) + 1e-6);
    expect(c.offsetY).toBeGreaterThanOrEqual(Math.min(midOff.oy, 0) - 1e-6);
    gframe(h, []);
    expect(Math.abs(c.offsetX), '全景首帧 |offsetX| 单调缩向 0').toBeLessThanOrEqual(Math.abs(midOff.ox) + 1e-6);
    expect(Math.abs(c.offsetY), '全景首帧 |offsetY| 单调缩向 0').toBeLessThanOrEqual(Math.abs(midOff.oy) + 1e-6);
    // THEN-3：全景到位 → 返回 ⇒ 精确落到 expectedTo。
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(c.zoom, '全景到位 fit').toBeCloseTo(fit, 6);
    capsuleTap(h);
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(c.zoom, '返回到目标倍率').toBeCloseTo(expectedTo.zoom, 6);
    expect(c.offsetX, '返回到目标位 X（Base：回到半路 ⇒ 红）').toBeCloseTo(expectedTo.ox, 6);
    expect(c.offsetY, '返回到目标位 Y').toBeCloseTo(expectedTo.oy, 6);
    expect(gl._memoryActive, '返回完成 ⇒ 记忆清空').toBe(false);
  });

  it('Q2-3 零回归对照：静止态全景记忆当前相机、全景补间中再点平滑折返（M5）、reduceMotion 瞬时到位', () => {
    // ① 静止放大态。
    const h = fixHarness('t1159-q23a', bigLevel());
    const gl = ctrlOf(h.game);
    const c = cameraOf(h.game);
    const fit = computeFitZoom(BC, BR, h.game.grid.contentColSpan());
    const z0 = fit + PANORAMA_SHOW_DELTA + 0.3;
    setZoom(h.game, z0);
    expect(gl._focusActive, '前置：静止态（无补间）').toBe(false);
    capsuleTap(h);
    expect(gl._memory.zoom, '① 静止态：记忆 = 当前 _cam').toBeCloseTo(z0, 9);
    expect(gl._memory.ox, '① 记忆 ox = 当前 0').toBe(0);
    expect(gl._memory.oy, '① 记忆 oy = 当前 0').toBe(0);
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h, []);
    expect(c.zoom, '① 全景到位 fit').toBeCloseTo(fit, 6);
    // ② 全景补间中途再点 ⇒ 'return' 平滑折返原记忆点（M5 保护）。
    const h2 = fixHarness('t1159-q23b', bigLevel());
    const gl2 = ctrlOf(h2.game);
    setZoom(h2.game, z0);
    void h2.game.snapshot;
    capsuleTap(h2); // 进全景（补间开始）
    expect(ctrlOf(h2.game)._tweenKind, '前置：panorama 补间在途').toBe('panorama');
    gframe(h2, []); // 补间首步未完
    void h2.game.snapshot;
    capsuleTap(h2); // 中途再点 ⇒ 起 return
    for (let i = 0; i < tweenFrames(PANORAMA_MS); i++) gframe(h2, []);
    expect(cameraOf(h2.game).zoom, '② 折返到记忆点').toBeCloseTo(z0, 6);
    expect(gl2._memoryActive, '② 返回完成 ⇒ 记忆清空').toBe(false);
    // ③ reduceMotion：聚焦瞬时到位 → 全景瞬时到位（记忆 = 聚焦目标）→ 返回瞬时到位。
    const h3 = fixHarness('t1159-q23c', bigLevel());
    const gl3 = ctrlOf(h3.game);
    const c3 = cameraOf(h3.game);
    (h3.game as unknown as { _settings: { values: { reduceMotion: boolean } } })._settings.values.reduceMotion = true;
    setZoom(h3.game, 0.5);
    tapCell(h3, 3, 5);
    expect(c3.zoom, '③ reduceMotion：聚焦瞬时到位').toBeCloseTo(ZOOM_FOCUS_TARGET, 6);
    const tgt = { zoom: c3.zoom, ox: c3.offsetX, oy: c3.offsetY };
    void h3.game.snapshot;
    expect(gl3._panoramaMode, '前置：到位后胶囊在场').toBe(1);
    capsuleTap(h3);
    expect(c3.zoom, '③ 全景瞬时到 fit').toBeCloseTo(fit, 6);
    expect(gl3._memory.zoom, '③ 记忆 = 聚焦目标（瞬时到位的当前态）').toBeCloseTo(tgt.zoom, 6);
    expect(gl3._memory.ox).toBeCloseTo(tgt.ox, 6);
    expect(gl3._memory.oy).toBeCloseTo(tgt.oy, 6);
    capsuleTap(h3);
    expect(c3.zoom, '③ 返回瞬时到位').toBeCloseTo(tgt.zoom, 6);
    expect(c3.offsetX, '③ 返回到位 ox').toBeCloseTo(tgt.ox, 6);
    expect(c3.offsetY, '③ 返回到位 oy').toBeCloseTo(tgt.oy, 6);
    expect(gl3._memoryActive, '③ 返回完成 ⇒ 记忆清空').toBe(false);
  });
});
