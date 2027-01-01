/**
 * `[WXG-T-1406 · Wave F4c]` 手势纯操作片（spec §3.1）：缩放控件设倍 / 滑杆、
 * 棋盘按下 / 按住 / 抬起的 6 态状态机、惯性采样与低倍 tap 智能门。
 *
 * 逐段原样搬迁自 `board-camera-controller.ts`（L487–543、L544–756、L832–902、
 * L993–1004）：`this._x` → `st.x`，跨子片 / 宿主调用一律经 `ops` 回调
 *（⛔ 反引宿主、⛔ 直接 import 兄弟子片）。热路径零分配：只读写预分配态与 scratch。
 */
import type { InputSnapshot, Viewport } from '@wxgame/framework';
import {
  BOARD_TAP_MOVE_THRESHOLD,
  CAMERA_BRAKE_V,
  CAMERA_FLICK_V_MIN,
  PANORAMA_SHOW_DELTA,
  ZOOM_FOCUS_GRID_PX,
  ZOOM_FOCUS_RELEASE_CELLS,
  gridLayoutFor,
  hitGridCell,
  zoomControlLayout,
} from '../../../config/tuning/board-camera.js';
import {
  applyPan,
  applyPinch,
  clampCamera,
  computeFitZoom,
  fitCamera,
  resetCamera,
  resetGesture,
  setCameraZoom,
  zoomFromSliderT,
} from '../../../systems/board-camera.js';
import { countEmptyColorRun } from '../../../systems/placement.js';
import type { BoardCameraOps, BoardCameraState } from './state.js';

/**
 * 缩放控件按下处理；返回 true = 事件已消费（不进棋盘 tap/pan/pinch）。
 * `justUp`（同帧 down+up，WXG-T-170 口径）时 track 只做一次性提交、不进拖拽态。
 */
export function zoomDown(
  st: BoardCameraState,
  ops: BoardCameraOps,
  x: number,
  y: number,
  justUp: boolean,
): boolean {
  const hit = ops.zoomHit(x, y);
  if (!hit) return false;
  // `[WXG-T-1154 · P1-7]` 控件设倍与惯性互斥：清在途 Gliding（⛔ 滑行覆写控件结果）。
  ops.clearGlide();
  if (st.focusActive) ops.snapFocus(); // `[WXG-T-1148 S2]` 控件操作优先取目标
  if (hit === 'reset') {
    resetCamera(st.cam);
    clampCamera(st.cam, ops.host.grid.cols, ops.host.grid.rows);
    ops.changed();
  } else if (hit === 'fit') {
    fitCamera(st.cam, ops.host.grid.cols, ops.host.grid.rows, ops.host.grid.contentColSpan(), ops.host.grid.contentRowSpan(), ops.host.grid);
    ops.changed();
  } else {
    applySlider(st, ops, x);
    st.zoomSliderDrag = !justUp;
  }
  return true;
}

/**
 * DEBUG 直设倍率（`setZoomForDebug`）：与滑杆设出的状态完全同构（同一 `setCameraZoom` +
 * 同一布局重算），越界由 `setCameraZoom` 自带 clamp 兜住。
 */
export function setZoom(st: BoardCameraState, ops: BoardCameraOps, zoom: number): void {
  // `[WXG-T-1154 · P1-7]` 直设倍率同样清在途 Gliding。
  ops.clearGlide();
  setCameraZoom(st.cam, zoom, ops.host.grid.cols, ops.host.grid.rows);
  ops.changed();
}

/**
 * 滑杆拖拽中（按住）：返回 true = 已消费。抬起即退出拖拽态。
 * 与 `boardHeld` 互斥由调用方保证顺序（滑杆优先，同原口径）。
 */
export function sliderHeld(
  st: BoardCameraState,
  ops: BoardCameraOps,
  snap: InputSnapshot,
  vp: Viewport,
): boolean {
  // `[WXG-T-1156]` 非 PLAYING 滑杆拖拽旁路（input-control 第 124 行）：拖拽态即止，
  // ⛔ 不再施加倍率（面板弹出前按住滑杆 ⇒ 面板下倍率冻结）。
  if (!ops.host.playing) {
    st.zoomSliderDrag = false;
    return false;
  }
  if (!st.zoomSliderDrag || !snap.isDown) return false;
  vp.screenToDesign(st.pt, snap.x, snap.y);
  applySlider(st, ops, st.pt.x);
  if (snap.justUp) st.zoomSliderDrag = false;
  return true;
}

/** slider x（设计空间）→ zoom：轨道线性映射绝对档 `[CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]`（§3.3 v1.59）。 */
function applySlider(st: BoardCameraState, ops: BoardCameraOps, x: number): void {
  const track = zoomControlLayout().track;
  setCameraZoom(
    st.cam,
    zoomFromSliderT((x - track.x) / track.w),
    ops.host.grid.cols,
    ops.host.grid.rows,
  );
  ops.changed();
}

/**
 * 棋盘区按下（调用方已判定 PLAYING + 落在 PUZZLE_BAND）：登记 tap 态，不提交；
 * 同帧已抬起（即时 tap）⇒ 当场提交。
 *
 * `[WXG-T-1148]` 滑行中的按下 = **刹停护栏**（计划 §3.1）：速度模长 > `CAMERA_BRAKE_V`
 * ⇒ 立即清零速度并进 BrakeSwallow（后续抬手若未拖出阈值 ⇒ 吞 tap，零误选/零 wrong）；
 * ≤ 本值 ⇒ 只停滑，回到正常 PendingTap。
 */
export function pressBoard(
  st: BoardCameraState,
  ops: BoardCameraOps,
  x: number,
  y: number,
  justUp: boolean,
): void {
  // `[WXG-T-1148 S2]` 聚焦动画中新按下 ⇒ 立即取目标，手势优先接管（计划 §3.1）。
  if (st.focusActive) ops.snapFocus();
  if (st.state === 'gliding') {
    const sp = Math.hypot(st.glideVx, st.glideVy);
    st.glideVx = 0;
    st.glideVy = 0;
    st.state = sp > CAMERA_BRAKE_V ? 'brakeSwallow' : 'idle';
  }
  st.state = st.state === 'brakeSwallow' ? 'brakeSwallow' : 'pendingTap';
  st.panLatched = false;
  st.vHead = 0;
  st.vCount = 0;
  st.panDx = 0;
  st.panDy = 0;
  st.tapStart.x = x;
  st.tapStart.y = y;
  // WXG-T-170 / F1：同一固定步内 down+up = 即时 tap，当场提交。
  // 同帧抬起时 `InputRouter.readFrame` 会提前 return，不走抬起收尾（releaseTap → endGesture），
  // 所以收尾必须在此完成；否则登记态悬挂，之后托盘上的拖拽会被当成棋盘平移。
  // `[WXG-T-1148]` BrakeSwallow 同帧 down+up ⇒ 不提交（releaseTap 只认 pendingTap）。
  if (justUp) {
    if (st.state === 'pendingTap') commitTap(st, ops, x, y);
    endGesture(st, ops.host.reduceMotion);
  }
}

/**
 * 棋盘手势按住腿（`[WXG-T-1148]` 态机版）：双指 = Pinching（设计中点焦点缩放）；
 * 捏合退单指 ⇒ **强制 Panning 重锚**（绝不回 PendingTap）；单指越阈 = Panning；
 * pendingTap/brakeSwallow 未越阈 = 等待抬起定 tap / 定吞。返回 true = 本帧已消费。
 */
export function boardHeld(
  st: BoardCameraState,
  ops: BoardCameraOps,
  snap: InputSnapshot,
  vp: Viewport,
): boolean {
  // `[WXG-T-1156]` 非 PLAYING 相机旁路（input-control 第 124 行 / §2.3）：进行中手势在
  // 相位离开 PLAYING 的首帧即取消（`cancelGesture`，不转 gliding）。本门必须是**第一条
  // 语句**（先于 `!snap.isDown` 早退）⇒ 抬手帧也过门，`pendingTap` 不留活口到 releaseTap。
  // `gliding` 无指在场，保持现状由 `step` 的既有护栏清速（P7b）。
  if (!ops.host.playing) {
    if (
      st.state === 'pendingTap' ||
      st.state === 'panning' ||
      st.state === 'pinching' ||
      st.state === 'brakeSwallow'
    ) {
      cancelGesture(st);
    }
    return false;
  }
  const gs = st.state;
  if (gs === 'idle' || gs === 'gliding' || !snap.isDown) return false;
  if (snap.isDown2) {
    st.state = 'pinching';
    // `[WXG-T-1154 · P1-7]` 进捏合清惯性采样环：旧单指拖拽速度不得在抬手后复活。
    st.vHead = 0;
    st.vCount = 0;
    st.panDx = 0;
    st.panDy = 0;
    // 双指设计中点（screen → design，同一 vp 腿与命中同源）：焦点补偿的锚（计划 §3.1）。
    vp.screenToDesign(st.pinchMid, (snap.x + snap.x2) / 2, (snap.y + snap.y2) / 2);
    if (
      applyPinch(
        snap,
        st.cam,
        st.gesture,
        ops.host.grid.cols,
        ops.host.grid.rows,
        st.pinchMid.x,
        st.pinchMid.y,
      )
    ) {
      ops.changed();
      // `[WXG-T-1154 · P1-7]` 手动放大越阈 ⇒ 作废全景记忆（胶囊回「全景」态，
      // ⛔ 按钮长期卡在「返回」；`_changed` → `refreshNavigation` 按 zoom 重导）。
      if (
        st.memoryActive &&
        st.cam.zoom >
          computeFitZoom(ops.host.grid.cols, ops.host.grid.rows, ops.host.grid.contentColSpan(), ops.host.grid.contentRowSpan()) +
            PANORAMA_SHOW_DELTA -
            1e-9
      ) {
        st.memoryActive = false;
        st.returnTtl = 0;
      }
    }
    return true;
  }
  vp.screenToDesign(st.pt, snap.x, snap.y);
  if (gs === 'pinching') {
    // `[WXG-T-1148]` 退单指防抖：任意一指先抬 ⇒ 强制切 Panning 并重设单指锚点
    //（本帧零位移，后续每帧吃增量）；绝不退回 PendingTap ⇒ 零抬手误点、零视角跳跃。
    st.state = 'panning';
    st.panLatched = true; // 新锚 = 当前点，无死区可补
    st.tapStart.x = st.pt.x;
    st.tapStart.y = st.pt.y;
    // `[WXG-T-1154 · P1-7]` 捏合后重锚单指：清手势缓存（旧双指基线不得混入新单指）
    // 与惯性采样环（旧捏合期位移不得进抬手速度）。
    resetGesture(st.gesture);
    st.vHead = 0;
    st.vCount = 0;
    st.panDx = 0;
    st.panDy = 0;
    return true;
  }
  if (gs === 'panning') {
    // 单指拖拽 → 平移相机（screen dx/dy → design：/ scale、y 翻向）。本块同时消费
    // **当帧越阈**的 pendingTap/brakeSwallow（下方阈值腿落入，WXG-T-1107 同帧入账口径）。
    const scale = vp.fit.scale || 1;
    const latched = st.panLatched;
    st.panLatched = true;
    const dxDesign = latched ? snap.dx / scale : st.pt.x - st.tapStart.x;
    const dyDesign = latched ? -snap.dy / scale : st.pt.y - st.tapStart.y;
    st.dbgPan.frames += 1;
    st.dbgPan.dxSum += dxDesign;
    // 惯性采样：当帧位移存 scratch，由宿主 `step(dt)` 入环形缓存（零步帧合并）。
    st.panDx = dxDesign;
    st.panDy = dyDesign;
    applyPan(dxDesign, dyDesign, st.cam, ops.host.grid.cols, ops.host.grid.rows);
    ops.changed();
    return true;
  }
  // pendingTap / brakeSwallow：越阈判定（L∞ = max(|dx|,|dy|)，WXG-T-171 / F2 与
  // GDD `input-control §2.1` v2.5 字面对齐）。越阈 ⇒ **同帧**落入上方 panning 块吃累计
  // 位移（1107 锚）；brakeSwallow 未越阈即抬手 ⇒ 静默回 Idle，吞 tap。
  const moved = Math.max(
    Math.abs(st.pt.x - st.tapStart.x),
    Math.abs(st.pt.y - st.tapStart.y),
  );
  if (moved < BOARD_TAP_MOVE_THRESHOLD) {
    st.dbgPan.movedFrames += 1;
    return true;
  }
  st.state = 'panning';
  st.panLatched = true;
  const dxDesign = st.pt.x - st.tapStart.x;
  const dyDesign = st.pt.y - st.tapStart.y;
  st.dbgPan.frames += 1;
  st.dbgPan.dxSum += dxDesign;
  st.panDx = dxDesign;
  st.panDy = dyDesign;
  applyPan(dxDesign, dyDesign, st.cam, ops.host.grid.cols, ops.host.grid.rows);
  ops.changed();
  return true;
}

/**
 * 抬起时的棋盘 tap 提交：pendingTap 才在抬起点提交。
 * `[WXG-T-1148]` panning/pinching/brakeSwallow 均不提交（旧口径「_tapMoved/_pinched 负判」
 * 换为态机正判，BrakeSwallow 吞 tap 在此结构性成立）。
 * ⚠ 调用方顺序固定为 `releaseTap → 区外按钮抬起门 → endGesture`（原口径）。
 */
export function releaseTap(
  st: BoardCameraState,
  ops: BoardCameraOps,
  snap: InputSnapshot,
  vp: Viewport,
): void {
  // `[WXG-T-1156]` 提交条件加相位门（input-control 第 124 行）：与 `boardHeld` 首条语句
  // 互为防御腿（调用顺序变化时仍不漏）⇒ 非 PLAYING 抬手绝不提交跨相位点击。
  if (st.state === 'pendingTap' && ops.host.playing) {
    vp.screenToDesign(st.pt, snap.x, snap.y);
    commitTap(st, ops, st.pt.x, st.pt.y);
  }
}

/**
 * 抬起收尾（手指全部离场）：清 tap / 捏合 / 滑杆拖拽态、调试累计与捏合锚。
 * `[WXG-T-1148]` Panning 抬手时解算 4 帧加权抬手速度：≥ `CAMERA_FLICK_V_MIN`
 * ⇒ 转 Gliding（惯性在途，由 `step(dt)` 推进）；否则直回 Idle。
 * `reduceMotion` ⇒ 惯性与位移归零，直接清速回 idle。
 */
export function endGesture(st: BoardCameraState, reduceMotion = false): void {
  let gliding = false;
  if (st.state === 'panning') {
    gliding = !reduceMotion && flickVelocity(st) >= CAMERA_FLICK_V_MIN;
  }
  st.state = gliding ? 'gliding' : 'idle';
  if (gliding) {
    // 抬手速度 scratch → 滑行速度（⛔ 漏赋值 ⇒ step 首帧 0 速即收敛，WXG-T-1148）。
    st.glideVx = st.flickX;
    st.glideVy = st.flickY;
  } else {
    st.glideVx = 0;
    st.glideVy = 0;
  }
  st.panLatched = false;
  st.zoomSliderDrag = false;
  st.dbgPan.frames = 0;
  st.dbgPan.dxSum = 0;
  st.dbgPan.movedFrames = 0;
  st.vHead = 0;
  st.vCount = 0;
  st.panDx = 0;
  st.panDy = 0;
  resetGesture(st.gesture);
}

/**
 * `[WXG-T-1156]` 跨相位手势取消（input-control 第 124 行相机旁路的执行体）：把在途
 * 手势直接归 Idle 并清采样环 / 锚距 / 滑行速度。⛔ 不走 `endGesture`——它会按抬手
 * 速度把 panning 转成 gliding（惯性在途 ⇒ 面板下相机仍会漂）。热路径零分配。
 */
export function cancelGesture(st: BoardCameraState): void {
  st.state = 'idle';
  st.panLatched = false;
  resetGesture(st.gesture);
  st.vHead = 0;
  st.vCount = 0;
  st.panDx = 0;
  st.panDy = 0;
  st.glideVx = 0;
  st.glideVy = 0;
}

/**
 * 环形缓存解算抬手速度（线性权重，越新越重）：v = Σw·dx / Σw·dt。结果写
 * `flickX/flickY` scratch（⛔ 不返对象），返回速度模长（设计 px/s）。
 */
function flickVelocity(st: BoardCameraState): number {
  let sx = 0;
  let sy = 0;
  let sumT = 0;
  const n = st.vCount;
  for (let i = 0; i < n; i++) {
    const idx = (st.vHead - n + i) & 3; // 旧 → 新
    const w = i + 1;
    sx += st.vRing[idx * 2] * w;
    sy += st.vRing[idx * 2 + 1] * w;
    sumT += st.dtRing[idx] * w;
  }
  if (sumT <= 0) {
    st.flickX = 0;
    st.flickY = 0;
    return 0;
  }
  st.flickX = sx / sumT;
  st.flickY = sy / sumT;
  return Math.hypot(st.flickX, st.flickY);
}

/**
 * 棋盘区 tap 提交口。`[WXG-T-1148 S2]` 低倍智能门（计划 §3.1）：屏幕格径
 * `layout.pitch < ZOOM_FOCUS_GRID_PX`（PLAYING）下——① 已选中色且被点格属 ≥
 * `ZOOM_FOCUS_RELEASE_CELLS` 连通同色空区 ⇒ 智能放行交宿主 `handleTap`（照常落子）；
 * ② 否则起 220ms ease-out 聚焦动画至 `ZOOM_FOCUS_TARGET` 并居中点击格（相机态、
 * 零玩法指令，不占 `_tapsPlaying`）。非低倍 ⇒ 直交宿主。
 */
function commitTap(st: BoardCameraState, ops: BoardCameraOps, x: number, y: number): void {
  // `[WXG-T-1148 S3]` 盘面远区点击立即取消返回记忆（相机导航优先于低倍聚焦门）。
  if (st.memoryActive && st.tweenKind !== 'return') {
    st.memoryActive = false;
    st.returnTtl = 0;
    st.panoramaMode = 0;
  }
  if (ops.host.playing && lowZoomGate(st, ops, x, y)) return;
  ops.host.handleTap(x, y);
}

/**
 * `[WXG-T-1148 S2]` 低倍 tap 智能门：返回 true = 已起聚焦（本次 tap 被相机吞掉）；
 * false = 交宿主照常路由。智能放行判据与 `planGroupFill` 同源（`countEmptyColorRun`）。
 */
function lowZoomGate(st: BoardCameraState, ops: BoardCameraOps, x: number, y: number): boolean {
  if (ops.host.isAiming?.()) return false;
  const cols = ops.host.grid.cols;
  const rows = ops.host.grid.rows;
  const layout = gridLayoutFor(cols, rows, st.cam);
  if (layout.pitch >= ZOOM_FOCUS_GRID_PX) return false; // 非低倍（格径足够大）⇒ 直放行
  const cell = hitGridCell(layout, st.cam.zoom, x, y);
  if (cell) {
    const sel = ops.host.selectedColor();
    if (
      sel >= 0 &&
      countEmptyColorRun(ops.host.grid, cell.row, cell.col, sel, ZOOM_FOCUS_RELEASE_CELLS) >=
        ZOOM_FOCUS_RELEASE_CELLS
    ) {
      return false; // 智能放行：整片可落，无误触风险
    }
  }
  ops.startFocus(x, y);
  return true;
}
