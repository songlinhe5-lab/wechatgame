/**
 * `[WXG-T-1406 · Wave F4c]` 补间 / 聚焦 / 滑行纯操作片（spec §3.1）。
 *
 * 逐段原样搬迁自 `board-camera-controller.ts`（L362–486、L757–831、L903–992）：
 * `this._x` → `st.x`，宿主动作经 `ops` 回调（⛔ 反引宿主、⛔ 直接 import 兄弟子片）。
 * 补间曲线 / 时长 / 互斥口径逐位等价；`step()` 逐帧路径零新增分配。
 */
import {
  CAMERA_GLIDE_KEEP,
  CAMERA_GLIDE_V_STOP,
  OFFSCREEN_TARGET_MS,
  PANORAMA_MS,
  PANORAMA_RETURN_MS,
  ZOOM_FOCUS_MS,
  ZOOM_FOCUS_TARGET,
  gridLayoutFor,
  hitGridCell,
} from '../../../config/tuning/board-camera.js';
import { DESIGN_W, PUZZLE_BAND } from '../../../config/tuning/layout.js';
import { applyPan, clampCamera, computeFitOffsetX, computeFitOffsetY, computeFitZoom, fitCamera } from '../../../systems/board-camera.js';
import type { BoardCameraOps, BoardCameraState, CameraTweenKind } from './state.js';

/**
 * `[WXG-T-1148]` 宿主每固定步调用（接线 = `BeadsGame.update`，输入段之后）：
 * ① 排空当帧 pan 位移入 4 帧环形缓存；② 推进 Gliding：指数衰减 + `applyPan`
 * 推进，低于 `CAMERA_GLIDE_V_STOP` 收敛回 Idle；非 PLAYING（面板/相位切换）即时清速，
 * 防回 playing 后「无人驾驶起飞」。
 */
export function step(st: BoardCameraState, ops: BoardCameraOps, dt: number): void {
  if (st.state === 'panning' && dt > 0) {
    const h = st.vHead;
    st.vRing[h * 2] = st.panDx;
    st.vRing[h * 2 + 1] = st.panDy;
    st.dtRing[h] = dt;
    st.vHead = (h + 1) & 3;
    if (st.vCount < 4) st.vCount += 1;
  }
  st.panDx = 0;
  st.panDy = 0;
  // `[WXG-T-1148 S2]` 低倍聚焦动画：相机态、独立于手势链，与 Gliding 互斥（聚焦由 tap 提交
  // 触发，此时手指已离屏 ⇒ state = idle），故先于下方 Gliding 早退处理。
  if (st.focusActive) advanceFocus(st, ops, dt);
  // `[WXG-T-1154 · P1-9]` 非 PLAYING：清速护栏保留，但 `returnTtl` **不扣**（暂停期
  // 全景记忆不被倒计时蒸发 ⇒ 回 PLAYING 胶囊仍在「返回」态）。
  if (!ops.host.playing) {
    if (st.state === 'gliding') {
      st.state = 'idle';
      st.glideVx = 0;
      st.glideVy = 0;
    }
    return;
  }
  if (st.memoryActive && st.tweenKind !== 'return' && st.returnTtl > 0) {
    st.returnTtl -= dt;
    if (st.returnTtl <= 0) {
      st.memoryActive = false;
      st.panoramaMode = 0;
    }
  }
  if (st.state !== 'gliding' || dt <= 0) return;
  const k = Math.pow(CAMERA_GLIDE_KEEP, dt);
  st.glideVx *= k;
  st.glideVy *= k;
  if (Math.hypot(st.glideVx, st.glideVy) < CAMERA_GLIDE_V_STOP) {
    st.state = 'idle';
    st.glideVx = 0;
    st.glideVy = 0;
    return;
  }
  // `[WXG-T-1159 · Q1]` 按轴撞墙清零：`applyPan` 后实际位移与预期位移按轴比对（容差同
  // `_startTween` 风格 1e-6），被 `clampCamera` 截断的轴当帧清零滑行速度 ⇒ 贴边后不再
  // 残留「幽灵速度」吞点击（brakeSwallow）；残余模长 < `CAMERA_GLIDE_V_STOP` 当帧转
  // idle。仅偏移实际变化才 `_changed()`（贴边空转帧不触发布局重算）。热路径零分配。
  const ox = st.cam.offsetX;
  const oy = st.cam.offsetY;
  const dx = st.glideVx * dt;
  const dy = st.glideVy * dt;
  applyPan(dx, dy, st.cam, ops.host.grid.cols, ops.host.grid.rows);
  if (st.glideVx !== 0 && Math.abs(st.cam.offsetX - (ox + dx)) > 1e-6) st.glideVx = 0;
  if (st.glideVy !== 0 && Math.abs(st.cam.offsetY - (oy + dy)) > 1e-6) st.glideVy = 0;
  if (Math.hypot(st.glideVx, st.glideVy) < CAMERA_GLIDE_V_STOP) {
    st.state = 'idle';
    st.glideVx = 0;
    st.glideVy = 0;
  }
  if (st.cam.offsetX !== ox || st.cam.offsetY !== oy) ops.changed();
}

/**
 * `[WXG-T-1154 · P1-7]` 清在途 Gliding（补间/控件设倍入口统一调用）：
 * ⛔ 惯性滑行与补间/设倍双通道同帧写相机 ⇒ 后到者静默覆写前者。
 */
export function clearGlide(st: BoardCameraState): void {
  if (st.state !== 'gliding') return;
  st.state = 'idle';
  st.glideVx = 0;
  st.glideVy = 0;
}

/**
 * `[WXG-T-1148 S2]` 起聚焦：按目标倍率 `ZOOM_FOCUS_TARGET` 求「点击格居中到可视盘面带中心
 * `(DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2)`」的相机偏移（`clampCamera` 夹取）
 * 入 `focusTo`，再回卷 `cam` 到起点，交 `step(dt)` 逐帧插值。
 * `[WXG-T-1154 · P1-7]` 旧 `zoomAtPoint` 只把点击点**原位放大**（格留在手指处、不居中）
 * ⇒ 换为带中心居中腿（计划 §3.1「低倍 tap 聚焦」本意）。
 */
export function startFocus(st: BoardCameraState, ops: BoardCameraOps, x: number, y: number): void {
  const cols = ops.host.grid.cols;
  const rows = ops.host.grid.rows;
  const from = st.focusFrom;
  from.zoom = st.cam.zoom;
  from.ox = st.cam.offsetX;
  from.oy = st.cam.offsetY;
  const layout = gridLayoutFor(cols, rows, st.cam);
  const cell = hitGridCell(layout, st.cam.zoom, x, y);
  const col = cell ? cell.col : Math.floor(cols / 2);
  const row = cell ? cell.row : Math.floor(rows / 2);
  const fresh = gridLayoutFor(cols, rows, { zoom: ZOOM_FOCUS_TARGET, offsetX: 0, offsetY: 0 });
  const cam = st.cam;
  cam.zoom = ZOOM_FOCUS_TARGET;
  cam.offsetX = DESIGN_W / 2 - fresh.colCenterX(col);
  cam.offsetY = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - fresh.rowCenterY(row);
  clampCamera(cam, cols, rows);
  const to = st.focusTo;
  to.zoom = cam.zoom;
  to.ox = cam.offsetX;
  to.oy = cam.offsetY;
  st.cam.zoom = from.zoom;
  st.cam.offsetX = from.ox;
  st.cam.offsetY = from.oy;
  startTween(st, ops, 'focus', ZOOM_FOCUS_MS / 1000);
}

/** `[WXG-T-1148 S3]` 通用相机补间入口；保留 S2 字段名以兼容既有回归。 */
function startTween(st: BoardCameraState, ops: BoardCameraOps, kind: Exclude<CameraTweenKind, null>, dur: number): void {
  // `[WXG-T-1154 · P1-7]` 补间与惯性互斥：起补间即清在途 Gliding（⛔ 双通道同帧写相机）。
  clearGlide(st);
  const from = st.focusFrom;
  from.zoom = st.cam.zoom;
  from.ox = st.cam.offsetX;
  from.oy = st.cam.offsetY;
  st.tweenKind = kind;
  st.focusT = 0;
  st.focusDur = dur;
  st.focusActive = !ops.host.reduceMotion;
  if (ops.host.reduceMotion) snapFocus(st, ops);
  else ops.changed();
}

/** `[WXG-T-1148 S2/S3]` 相机补间逐帧推进：ease-out quad 插值 zoom + offset，终帧钉目标。 */
function advanceFocus(st: BoardCameraState, ops: BoardCameraOps, dt: number): void {
  if (dt <= 0) return;
  // [WXG-T-1164] `'finale'` 例外：过关演出在 `level-clear`（非 playing）相位仍需逐帧推进。
  if (!ops.host.playing && st.tweenKind !== 'finale') {
    snapFocus(st, ops); // 非 PLAYING（面板/相位切换）不跑动画 ⇒ 直接取目标
    return;
  }
  st.focusT += dt;
  const p = st.focusT >= st.focusDur ? 1 : st.focusT / st.focusDur;
  const e = 1 - (1 - p) * (1 - p); // ease-out
  const from = st.focusFrom;
  const to = st.focusTo;
  st.cam.zoom = from.zoom + (to.zoom - from.zoom) * e;
  st.cam.offsetX = from.ox + (to.ox - from.ox) * e;
  st.cam.offsetY = from.oy + (to.oy - from.oy) * e;
  clampCamera(st.cam, ops.host.grid.cols, ops.host.grid.rows);
  ops.changed();
  if (p >= 1) {
    st.focusActive = false;
    finishTween(st);
  }
}

/** `[WXG-T-1148 S2/S3]` 取目标：相机直接到位并停动画（手势/控件介入或非 PLAYING）。 */
export function snapFocus(st: BoardCameraState, ops: BoardCameraOps): void {
  const to = st.focusTo;
  st.cam.zoom = to.zoom;
  st.cam.offsetX = to.ox;
  st.cam.offsetY = to.oy;
  clampCamera(st.cam, ops.host.grid.cols, ops.host.grid.rows);
  st.focusActive = false;
  finishTween(st);
  ops.changed();
}

/** `[WXG-T-1148 S3]` 补间收尾：返回完成才清记忆；其余种类只清标记。 */
function finishTween(st: BoardCameraState): void {
  if (st.tweenKind === 'return') {
    st.memoryActive = false;
    st.returnTtl = 0;
    st.panoramaMode = 0;
  }
  st.tweenKind = null;
}

/** `[WXG-T-1148 S3]` 胶囊动作：进入全景 / 返回记忆点。 */
export function activatePanorama(st: BoardCameraState, ops: BoardCameraOps): boolean {
  if (!ops.host.playing) return false;
  if (st.panoramaMode === 2 && st.memoryActive) {
    const to = st.focusTo;
    to.zoom = st.memory.zoom;
    to.ox = st.memory.ox;
    to.oy = st.memory.oy;
    startTween(st, ops, 'return', PANORAMA_MS / 1000);
    return true;
  }
  if (st.panoramaMode !== 1) return false;
  const m = st.memory;
  // `[WXG-T-1159 · Q2]` 补间（focus/target）中途点「全景」：记忆 = `focusTo`（补间终点、
  // 已 clamp）而非半路插值态；⛔ `_snapFocus()` ⇒ 全景补间仍从当前 `cam` 平滑缩回 fit
  // （零瞬跳），返回时精确落回目标视角。静止/其他态照旧抄 `cam`。
  if (st.focusActive && (st.tweenKind === 'focus' || st.tweenKind === 'target')) {
    const ft = st.focusTo;
    m.zoom = ft.zoom;
    m.ox = ft.ox;
    m.oy = ft.oy;
  } else {
    m.zoom = st.cam.zoom;
    m.ox = st.cam.offsetX;
    m.oy = st.cam.offsetY;
  }
  st.memoryActive = true;
  st.panoramaMode = 2;
  st.returnTtl = PANORAMA_RETURN_MS / 1000;
  const to = st.focusTo;
  to.zoom = computeFitZoom(ops.host.grid.cols, ops.host.grid.rows, ops.host.grid.contentColSpan(), ops.host.grid.contentRowSpan());
  to.ox = computeFitOffsetX(ops.host.grid.cols, to.zoom, ops.host.grid);
  to.oy = computeFitOffsetY(ops.host.grid.rows, to.zoom, ops.host.grid);
  startTween(st, ops, 'panorama', PANORAMA_MS / 1000);
  return true;
}

/**
 * `[WXG-T-1164 · TODO-AV-01]` 段1 全景复位：相机平滑补间回 `fitZoom` 居中（`offsetX/Y = 0`）。
 *
 * 与导航三标记互斥（finale 接管相机 ⇒ 清全景记忆 / 屏外箭头 / 在途滑行，⛔ 双通道同帧写）；
 * 目标经 `clampCamera` 夹紧（与 `startFocus` 同构借 `focusFrom` scratch，零分配）。
 * D1（`reduceMotion`）或 `durationMs <= 0` ⇒ 瞬时到位（`snapFocus`，S3 判据「0ms 复位」）。
 */
export function tweenToFit(st: BoardCameraState, ops: BoardCameraOps, durationMs: number): void {
  clearGlide(st);
  ops.hideArrow();
  st.memoryActive = false;
  st.returnTtl = 0;
  st.panoramaMode = 0;
  const cols = ops.host.grid.cols;
  const rows = ops.host.grid.rows;
  const from = st.focusFrom;
  from.zoom = st.cam.zoom;
  from.ox = st.cam.offsetX;
  from.oy = st.cam.offsetY;
  const cam = st.cam;
  fitCamera(cam, cols, rows, ops.host.grid.contentColSpan(), ops.host.grid.contentRowSpan(), ops.host.grid);
  clampCamera(cam, cols, rows, ops.host.grid);
  const to = st.focusTo;
  to.zoom = cam.zoom;
  to.ox = cam.offsetX;
  to.oy = cam.offsetY;
  cam.zoom = from.zoom;
  cam.offsetX = from.ox;
  cam.offsetY = from.oy;
  if (ops.host.reduceMotion || durationMs <= 0) {
    snapFocus(st, ops);
    return;
  }
  startTween(st, ops, 'finale', durationMs / 1000);
}

/** `[WXG-T-1164]` 快进吸附：finale 补间在途 ⇒ 相机即刻钉到 fit 目标（其余种类不干预）。 */
export function snapFinale(st: BoardCameraState, ops: BoardCameraOps): void {
  if (st.focusActive && st.tweenKind === 'finale') snapFocus(st, ops);
}

/**
 * `[WXG-T-1205 · spec §3.4]` 通用平滑聚焦原语：把 `(row, col)` 格心居中到可视盘面带中心。
 * 复用既有预夹取 `focusFrom / focusTo` scratch 补间（`clampCamera` 夹取 +
 * `startTween('target', …)`；`reduceMotion` 时 `startTween` 内部直接 `snapFocus()`）。
 * 仅写相机、零玩法指令；越界 / 非 PLAYING ⇒ false。
 */
export function focusCell(
  st: BoardCameraState,
  ops: BoardCameraOps,
  row: number,
  col: number,
): boolean {
  if (!ops.host.playing) return false;
  const grid = ops.host.grid;
  if (row < 0 || row >= grid.rows || col < 0 || col >= grid.cols) return false;
  const layout = ops.host.layout;
  // `[WXG-T-1159 · Q2]` 目标位预夹取（与 `startFocus` 同构、借 `focusFrom` scratch
  // 暂存当前相机，零分配）：先在 `cam` 上算居中目标并 `clampCamera`，抄入 `focusTo`
  // 后还原 ⇒ 补间中途点「全景」记忆到的始终是合法目标视角。
  const from = st.focusFrom;
  from.zoom = st.cam.zoom;
  from.ox = st.cam.offsetX;
  from.oy = st.cam.offsetY;
  const cam = st.cam;
  cam.offsetX = cam.offsetX + (DESIGN_W / 2 - layout.colCenterX(col));
  // `[WXG-T-1154 · P1-8]` 居中基准 = 可视盘面带中心（⛔ 整屏高会把目标推到 HUD/托盘带）。
  cam.offsetY = cam.offsetY + ((PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - layout.rowCenterY(row));
  clampCamera(cam, grid.cols, grid.rows);
  const to = st.focusTo;
  to.zoom = cam.zoom;
  to.ox = cam.offsetX;
  to.oy = cam.offsetY;
  cam.zoom = from.zoom;
  cam.offsetX = from.ox;
  cam.offsetY = from.oy;
  startTween(st, ops, 'target', OFFSCREEN_TARGET_MS / 1000);
  return true;
}
