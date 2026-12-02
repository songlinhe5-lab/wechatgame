/**
 * 棋盘相机 · 缩放控件 · 手势（WXG-T-169 / ADR-0015 丁-3 + C-3(a)）。
 *
 * 自 `beads-game.ts` 拆出（BeadsGame 重构 · 协作类 ③）：相机态（唯一真源）、棋盘区
 * tap / 单指平移 / 双指捏合的状态机、缩放控件（1:1 / 适配 / 滑杆）与其拖拽态。
 * 相机每次变化经宿主 `layoutChanged()` 回到 BeadsGame 重算 `_layout` 与 LOD 档
 * （布局与 LOD 仍归 BeadsGame：它们也被渲染 / 命中共用）。
 *
 * `[WXG-T-1148 · TODO-FLOW-03 S1]` 手势层升级为计划 §3.1 的 **6 态状态机**（Idle /
 * PendingTap / Panning / Gliding / Pinching / BrakeSwallow）：双指缩放按设计中点做焦点
 * 补偿、退单指强制切 Panning（绝不回 PendingTap ⇒ 零抬手误点）、带 4 帧采样窗的惯性
 * 滑行与 `CAMERA_BRAKE_V` 刹停吞 tap。旧 `_tapActive/_tapMoved/_pinched` 旗位组合由
 * `_state` 单源推导（对外 getter 语义不变 ⇒ 残差腿 / 调试面板零改动）。
 *
 * 边界：本类**不判定**区外按钮（托盘 / 道具 / 面板）—— 那是输入路由（`_readInput`）的事；
 * 本类只处理「棋盘区 + 缩放控件带」的几何与手势。棋盘 tap 的玩法提交经宿主 `handleTap`。
 *
 * 热路径零分配：屏幕→设计坐标用本类自带的 `_pt` scratch；所有 tap / 手势字段均预分配。
 */
import type { InputSnapshot, Viewport } from '@wxgame/framework';
import {
  BOARD_TAP_MOVE_THRESHOLD,
  CAMERA_BRAKE_V,
  CAMERA_FLICK_V_MIN,
  CAMERA_GLIDE_KEEP,
  CAMERA_GLIDE_V_STOP,
  IDENTITY_CAMERA,
  ZOOM_CONTROLS_VISIBLE,
  ZOOM_FOCUS_GRID_PX,
  ZOOM_FOCUS_MS,
  ZOOM_FOCUS_RELEASE_CELLS,
  ZOOM_FOCUS_TARGET,
  gridLayoutFor,
  hitGridCell,
  zoomControlLayout,
  type BoardCamera,
} from '../../config/tuning.js';
import type { BeadGrid } from '../../entities/grid.js';
import { countEmptyColorRun } from '../../systems/placement.js';
import {
  applyPan,
  applyPinch,
  clampCamera,
  createGesture,
  fitCamera,
  resetCamera,
  resetGesture,
  setCameraZoom,
  zoomAtPoint,
  zoomFromSliderT,
  type Gesture,
} from '../../systems/board-camera.js';

export interface BoardCameraHost {
  /** 当前棋盘（换关 / 冲刺换 stage 会替换，故惰性读）。 */
  readonly grid: BeadGrid;
  /** 当前是否 PLAYING（低倍 tap 聚焦与棋盘 tap 提交只在 PLAYING 生效）。 */
  readonly playing: boolean;
  /**
   * `[WXG-T-1148 S2]` 当前选中色（低倍智能门判据）：优先托盘组色，其次 board 锚色；
   * 无选中 ⇒ −1（智能放行仅在有选中色时生效）。
   */
  selectedColor(): number;
  /** 棋盘 tap 的玩法入口（BeadsGame 的 `_handleTap`：计量 + 路由）。 */
  handleTap(x: number, y: number): void;
  /** 相机变化后：BeadsGame 重算 `_layout` 与 `_beadLod`。 */
  layoutChanged(): void;
}

export type ZoomControlHit = 'reset' | 'fit' | 'track' | null;

/**
 * `[WXG-T-1148]` 手势 6 态（计划 §3.1 状态图逐字对应；Pinching 独立于图面单指链，
 * = 双指在场档）。
 */
export type BoardGestureState =
  | 'idle'
  | 'pendingTap'
  | 'panning'
  | 'gliding'
  | 'pinching'
  | 'brakeSwallow';

export class BoardCameraController {
  private readonly _cam: BoardCamera = { ...IDENTITY_CAMERA };
  private readonly _gesture: Gesture = createGesture();
  /** 屏幕→设计坐标 scratch（⛔ 不外泄；不复用宿主的 `_pointer`）。 */
  private readonly _pt = { x: 0, y: 0 };
  private readonly _tapStart = { x: 0, y: 0 };
  /**
   * `[WXG-T-1148]` 手势唯一真源（取代旧 `_tapActive/_tapMoved/_pinched` 三旗位组合；
   * 对外 getter 从本态推导，残差腿与调试面板接口不变）。
   */
  private _state: BoardGestureState = 'idle';
  /**
   * `[WXG-T-1107]` 越阈首帧是否已把「按下 → 当前」的累计位移补齐（`boardHeld` pan 分支）。
   * 未补齐 ⇒ 本帧吃累计位移（死区补偿）；已补齐 ⇒ 吃每帧增量。`pressBoard` / 进 panning 复位。
   */
  private _panLatched = false;
  /** 手指落在 slider 轨道上 → 拖拽映射 x→zoom（吞掉棋盘 tap/pan/pinch）。 */
  private _zoomSliderDrag = false;
  /**
   * `[WXG-T-1148]` 惯性采样：最近 4 个固定步的 (dx, dy, dt) 环形缓存（预分配
   * Float64Array ⇒ 热路径零分配；4×16.7ms ≈ 67ms，落在计划 60–80ms 采样窗）。
   * `_panDx/_panDy` = 当帧 `boardHeld` 写入、`step(dt)` 排空（零步帧位移合并入下一样本）。
   */
  private readonly _vRing = new Float64Array(8);
  private readonly _dtRing = new Float64Array(4);
  private _vHead = 0;
  private _vCount = 0;
  private _panDx = 0;
  private _panDy = 0;
  /** Gliding 当前速度（设计 px/s，y 向下正 = 与 offsetY 同向）。 */
  private _glideVx = 0;
  private _glideVy = 0;
  /** 抬手解算 scratch（⛔ 不外泄）。 */
  private _flickX = 0;
  private _flickY = 0;
  /** 双指中点 screen→design scratch。 */
  private readonly _pinchMid = { x: 0, y: 0 };
  /**
   * `[WXG-T-1148 S2]` 低倍聚焦动画（相机态，独立于手势态）：`_focusActive` 期间由
   * `step(dt)` 逐帧 ease-out 从 `_focusFrom` 插值到 `_focusTo`（终态 = `zoomAtPoint`
   * 居中点击格后的相机）。新按下/捏合 ⇒ `_snapFocus` 立即取目标（手势优先）。
   */
  private _focusActive = false;
  private _focusT = 0;
  private _focusDur = 0;
  private readonly _focusFrom = { zoom: 1, ox: 0, oy: 0 };
  private readonly _focusTo = { zoom: 1, ox: 0, oy: 0 };
  /**
   * 调试专用逐帧累计（`debugGestureState` 读）：pan 分支跑了多少帧、pan 总位移、
   * 进 drag 态的帧数。预分配常量字段，热路径**零分配**，不影响行为。
   */
  private readonly _dbgPan = { frames: 0, dxSum: 0, movedFrames: 0 };

  constructor(private readonly _host: BoardCameraHost) {}

  /** 相机只读视图（布局 / 命中 / 快照读它；写入只经本类方法）。 */
  get camera(): Readonly<BoardCamera> {
    return this._cam;
  }

  /** 调试只读：手势态机与捏合锚距（`debugGestureState` / 残差腿读）。 */
  get state(): BoardGestureState {
    return this._state;
  }
  /** 手指在盘面登记中（滑行无指 ⇒ false；旧 `_tapActive` 同义）。 */
  get tapActive(): boolean {
    return this._state !== 'idle' && this._state !== 'gliding';
  }
  /** 已越阈进入单指平移（旧 `_tapMoved` 同义）。 */
  get tapMoved(): boolean {
    return this._state === 'panning';
  }
  get pinched(): boolean {
    return this._state === 'pinching';
  }
  get pinchDist0(): number {
    return this._gesture.pinchDist0;
  }
  /** `[WXG-T-1148]` 滑行只读（测试 / 调试：速率为 0 ⇔ 无惯性在途）。 */
  get glideSpeed(): number {
    return this._state === 'gliding' ? Math.hypot(this._glideVx, this._glideVy) : 0;
  }
  get dbgPan(): Readonly<{ frames: number; dxSum: number; movedFrames: number }> {
    return this._dbgPan;
  }

  /**
   * 装配复位（换关 / 新局 / 重试 / 冲刺换 stage 共用）：相机回 fit 初始 + 清棋盘 tap 标志。
   * 口径保持原样：**不**清滑杆拖拽态与调试累计；调用方随后自行重算布局（`_layout`）。
   */
  resetForAssembly(): void {
    // `[WXG-T-1056]` 初始 fit 按内容列跨度钉托盘（墨界，口径同缩略 T-1055）；无空边盘与旧口径逐位相同。
    fitCamera(this._cam, this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan());
    resetGesture(this._gesture);
    // `[WXG-T-1148]` 换关/重试不留惯性在途（否则上一局的滑行速度会把新盘拖出 fit 心）。
    this._state = 'idle';
    this._panLatched = false;
    this._glideVx = 0;
    this._glideVy = 0;
    this._vHead = 0;
    this._vCount = 0;
    this._panDx = 0;
    this._panDy = 0;
    this._focusActive = false; // `[WXG-T-1148 S2]` 换关不留聚焦在途
  }

  /** 缩放控件命中（热区各 88×88）：`reset`「1:1」/ `fit` 适配 / `track` slider。
   * `[WXG-T-462]` 控件条整条隐藏（用户裁定）⇒ 命中恒空（⛔ 不留隐形热区吃点击）；
   * 缩放能力保留 = 盘面双指捏合。 */
  zoomHit(x: number, y: number): ZoomControlHit {
    if (!ZOOM_CONTROLS_VISIBLE) return null;
    const zc = zoomControlLayout();
    const inside = (r: { x: number; y: number; w: number; h: number }): boolean =>
      x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (inside(zc.reset)) return 'reset';
    if (inside(zc.fit)) return 'fit';
    if (inside(zc.track)) return 'track';
    return null;
  }

  /**
   * 缩放控件按下处理；返回 true = 事件已消费（不进棋盘 tap/pan/pinch）。
   * `justUp`（同帧 down+up，WXG-T-170 口径）时 track 只做一次性提交、不进拖拽态。
   */
  zoomDown(x: number, y: number, justUp: boolean): boolean {
    const hit = this.zoomHit(x, y);
    if (!hit) return false;
    if (this._focusActive) this._snapFocus(); // `[WXG-T-1148 S2]` 控件操作优先取目标
    if (hit === 'reset') {
      resetCamera(this._cam);
      clampCamera(this._cam, this._host.grid.cols, this._host.grid.rows);
      this._changed();
    } else if (hit === 'fit') {
      fitCamera(this._cam, this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan());
      this._changed();
    } else {
      this._applySlider(x);
      this._zoomSliderDrag = !justUp;
    }
    return true;
  }

  /**
   * DEBUG 直设倍率（`setZoomForDebug`）：与滑杆设出的状态完全同构（同一 `setCameraZoom` +
   * 同一布局重算），越界由 `setCameraZoom` 自带 clamp 兜住。
   */
  setZoom(zoom: number): void {
    setCameraZoom(this._cam, zoom, this._host.grid.cols, this._host.grid.rows);
    this._changed();
  }

  /**
   * 滑杆拖拽中（按住）：返回 true = 已消费。抬起即退出拖拽态。
   * 与 `boardHeld` 互斥由调用方保证顺序（滑杆优先，同原口径）。
   */
  sliderHeld(snap: InputSnapshot, vp: Viewport): boolean {
    if (!this._zoomSliderDrag || !snap.isDown) return false;
    vp.screenToDesign(this._pt, snap.x, snap.y);
    this._applySlider(this._pt.x);
    if (snap.justUp) this._zoomSliderDrag = false;
    return true;
  }

  /**
   * 棋盘区按下（调用方已判定 PLAYING + 落在 PUZZLE_BAND）：登记 tap 态，不提交；
   * 同帧已抬起（即时 tap）⇒ 当场提交。
   *
   * `[WXG-T-1148]` 滑行中的按下 = **刹停护栏**（计划 §3.1）：速度模长 > `CAMERA_BRAKE_V`
   * ⇒ 立即清零速度并进 BrakeSwallow（后续抬手若未拖出阈值 ⇒ 吞 tap，零误选/零 wrong）；
   * ≤ 本值 ⇒ 只停滑，回到正常 PendingTap。
   */
  pressBoard(x: number, y: number, justUp: boolean): void {
    // `[WXG-T-1148 S2]` 聚焦动画中新按下 ⇒ 立即取目标，手势优先接管（计划 §3.1）。
    if (this._focusActive) this._snapFocus();
    if (this._state === 'gliding') {
      const sp = Math.hypot(this._glideVx, this._glideVy);
      this._glideVx = 0;
      this._glideVy = 0;
      this._state = sp > CAMERA_BRAKE_V ? 'brakeSwallow' : 'idle';
    }
    this._state = this._state === 'brakeSwallow' ? 'brakeSwallow' : 'pendingTap';
    this._panLatched = false;
    this._vHead = 0;
    this._vCount = 0;
    this._panDx = 0;
    this._panDy = 0;
    this._tapStart.x = x;
    this._tapStart.y = y;
    // WXG-T-170 / F1：同一固定步内 down+up = 即时 tap，当场提交。
    // 同帧抬起时 `InputRouter.readFrame` 会提前 return，不走抬起收尾（releaseTap → endGesture），
    // 所以收尾必须在此完成；否则登记态悬挂，之后托盘上的拖拽会被当成棋盘平移。
    // `[WXG-T-1148]` BrakeSwallow 同帧 down+up ⇒ 不提交（releaseTap 只认 pendingTap）。
    if (justUp) {
      if (this._state === 'pendingTap') this._commitTap(x, y);
      this.endGesture();
    }
  }
  
  /**
   * 棋盘手势按住腿（`[WXG-T-1148]` 态机版）：双指 = Pinching（设计中点焦点缩放）；
   * 捏合退单指 ⇒ **强制 Panning 重锚**（绝不回 PendingTap）；单指越阈 = Panning；
   * pendingTap/brakeSwallow 未越阈 = 等待抬起定 tap / 定吞。返回 true = 本帧已消费。
   */
  boardHeld(snap: InputSnapshot, vp: Viewport): boolean {
    const st = this._state;
    if (st === 'idle' || st === 'gliding' || !snap.isDown) return false;
    if (snap.isDown2) {
      this._state = 'pinching';
      // 双指设计中点（screen → design，同一 vp 腿与命中同源）：焦点补偿的锚（计划 §3.1）。
      vp.screenToDesign(this._pinchMid, (snap.x + snap.x2) / 2, (snap.y + snap.y2) / 2);
      if (
        applyPinch(
          snap,
          this._cam,
          this._gesture,
          this._host.grid.cols,
          this._host.grid.rows,
          this._pinchMid.x,
          this._pinchMid.y,
        )
      ) {
        this._changed();
      }
      return true;
    }
    vp.screenToDesign(this._pt, snap.x, snap.y);
    if (st === 'pinching') {
      // `[WXG-T-1148]` 退单指防抖：任意一指先抬 ⇒ 强制切 Panning 并重设单指锚点
      //（本帧零位移，后续每帧吃增量）；绝不退回 PendingTap ⇒ 零抬手误点、零视角跳跃。
      this._state = 'panning';
      this._panLatched = true; // 新锚 = 当前点，无死区可补
      this._tapStart.x = this._pt.x;
      this._tapStart.y = this._pt.y;
      return true;
    }
    if (st === 'panning') {
      // 单指拖拽 → 平移相机（screen dx/dy → design：/ scale、y 翻向）。本块同时消费
      // **当帧越阈**的 pendingTap/brakeSwallow（下方阈值腿落入，WXG-T-1107 同帧入账口径）。
      const scale = vp.fit.scale || 1;
      const latched = this._panLatched;
      this._panLatched = true;
      const dxDesign = latched ? snap.dx / scale : this._pt.x - this._tapStart.x;
      const dyDesign = latched ? -snap.dy / scale : this._pt.y - this._tapStart.y;
      this._dbgPan.frames += 1;
      this._dbgPan.dxSum += dxDesign;
      // 惯性采样：当帧位移存 scratch，由宿主 `step(dt)` 入环形缓存（零步帧合并）。
      this._panDx = dxDesign;
      this._panDy = dyDesign;
      applyPan(dxDesign, dyDesign, this._cam, this._host.grid.cols, this._host.grid.rows);
      this._changed();
      return true;
    }
    // pendingTap / brakeSwallow：越阈判定（L∞ = max(|dx|,|dy|)，WXG-T-171 / F2 与
    // GDD `input-control §2.1` v2.5 字面对齐）。越阈 ⇒ **同帧**落入上方 panning 块吃累计
    // 位移（1107 锚）；brakeSwallow 未越阈即抬手 ⇒ 静默回 Idle，吞 tap。
    const moved = Math.max(
      Math.abs(this._pt.x - this._tapStart.x),
      Math.abs(this._pt.y - this._tapStart.y),
    );
    if (moved < BOARD_TAP_MOVE_THRESHOLD) {
      this._dbgPan.movedFrames += 1;
      return true;
    }
    this._state = 'panning';
    this._panLatched = true;
    const dxDesign = this._pt.x - this._tapStart.x;
    const dyDesign = this._pt.y - this._tapStart.y;
    this._dbgPan.frames += 1;
    this._dbgPan.dxSum += dxDesign;
    this._panDx = dxDesign;
    this._panDy = dyDesign;
    applyPan(dxDesign, dyDesign, this._cam, this._host.grid.cols, this._host.grid.rows);
    this._changed();
    return true;
  }
  
  /**
   * 抬起时的棋盘 tap 提交：pendingTap 才在抬起点提交。
   * `[WXG-T-1148]` panning/pinching/brakeSwallow 均不提交（旧口径「_tapMoved/_pinched 负判」
   * 换为态机正判，BrakeSwallow 吞 tap 在此结构性成立）。
   * ⚠ 调用方顺序固定为 `releaseTap → 区外按钮抬起门 → endGesture`（原口径）。
   */
  releaseTap(snap: InputSnapshot, vp: Viewport): void {
    if (this._state === 'pendingTap') {
      vp.screenToDesign(this._pt, snap.x, snap.y);
      this._commitTap(this._pt.x, this._pt.y);
    }
  }
  
  /**
   * 抬起收尾（手指全部离场）：清 tap / 捏合 / 滑杆拖拽态、调试累计与捏合锚。
   * `[WXG-T-1148]` Panning 抬手时解算 4 帧加权抬手速度：≥ `CAMERA_FLICK_V_MIN`
   * ⇒ 转 Gliding（惯性在途，由 `step(dt)` 推进）；否则直回 Idle。
   */
  endGesture(): void {
    let gliding = false;
    if (this._state === 'panning') {
      gliding = this._flickVelocity() >= CAMERA_FLICK_V_MIN;
    }
    this._state = gliding ? 'gliding' : 'idle';
    if (gliding) {
      // 抬手速度 scratch → 滑行速度（⛔ 漏赋值 ⇒ step 首帧 0 速即收敛，WXG-T-1148）。
      this._glideVx = this._flickX;
      this._glideVy = this._flickY;
    } else {
      this._glideVx = 0;
      this._glideVy = 0;
    }
    this._panLatched = false;
    this._zoomSliderDrag = false;
    this._dbgPan.frames = 0;
    this._dbgPan.dxSum = 0;
    this._dbgPan.movedFrames = 0;
    this._vHead = 0;
    this._vCount = 0;
    this._panDx = 0;
    this._panDy = 0;
    resetGesture(this._gesture);
  }
  
  /**
   * `[WXG-T-1148]` 宿主每固定步调用（接线 = `BeadsGame.update`，输入段之后）：
   * ① 排空当帧 pan 位移入 4 帧环形缓存；② 推进 Gliding：指数衰减 + `applyPan`
   * 推进，低于 `CAMERA_GLIDE_V_STOP` 收敛回 Idle；非 PLAYING（面板/相位切换）即时清速，
   * 防回 playing 后「无人驾驶起飞」。
   */
  step(dt: number): void {
    if (this._state === 'panning' && dt > 0) {
      const h = this._vHead;
      this._vRing[h * 2] = this._panDx;
      this._vRing[h * 2 + 1] = this._panDy;
      this._dtRing[h] = dt;
      this._vHead = (h + 1) & 3;
      if (this._vCount < 4) this._vCount += 1;
    }
    this._panDx = 0;
    this._panDy = 0;
    // `[WXG-T-1148 S2]` 低倍聚焦动画：相机态、独立于手势链，与 Gliding 互斥（聚焦由 tap 提交
    // 触发，此时手指已离屏 ⇒ state = idle），故先于下方 Gliding 早退处理。
    if (this._focusActive) this._advanceFocus(dt);
    if (this._state !== 'gliding' || dt <= 0) return;
    if (!this._host.playing) {
      this._state = 'idle';
      this._glideVx = 0;
      this._glideVy = 0;
      return;
    }
    const k = Math.pow(CAMERA_GLIDE_KEEP, dt);
    this._glideVx *= k;
    this._glideVy *= k;
    if (Math.hypot(this._glideVx, this._glideVy) < CAMERA_GLIDE_V_STOP) {
      this._state = 'idle';
      this._glideVx = 0;
      this._glideVy = 0;
      return;
    }
    applyPan(this._glideVx * dt, this._glideVy * dt, this._cam, this._host.grid.cols, this._host.grid.rows);
    this._changed();
  }
  
  /**
   * 环形缓存解算抬手速度（线性权重，越新越重）：v = Σw·dx / Σw·dt。结果写
   * `_flickX/_flickY` scratch（⛔ 不返对象），返回速度模长（设计 px/s）。
   */
  private _flickVelocity(): number {
    let sx = 0;
    let sy = 0;
    let st = 0;
    const n = this._vCount;
    for (let i = 0; i < n; i++) {
      const idx = (this._vHead - n + i) & 3; // 旧 → 新
      const w = i + 1;
      sx += this._vRing[idx * 2] * w;
      sy += this._vRing[idx * 2 + 1] * w;
      st += this._dtRing[idx] * w;
    }
    if (st <= 0) {
      this._flickX = 0;
      this._flickY = 0;
      return 0;
    }
    this._flickX = sx / st;
    this._flickY = sy / st;
    return Math.hypot(this._flickX, this._flickY);
  }

  /**
   * 棋盘区 tap 提交口。`[WXG-T-1148 S2]` 低倍智能门（计划 §3.1）：屏幕格径
   * `layout.pitch < ZOOM_FOCUS_GRID_PX`（PLAYING）下——① 已选中色且被点格属 ≥
   * `ZOOM_FOCUS_RELEASE_CELLS` 连通同色空区 ⇒ 智能放行交宿主 `handleTap`（照常落子）；
   * ② 否则起 220ms ease-out 聚焦动画至 `ZOOM_FOCUS_TARGET` 并居中点击格（相机态、
   * 零玩法指令，不占 `_tapsPlaying`）。非低倍 ⇒ 直交宿主。
   */
  private _commitTap(x: number, y: number): void {
    if (this._host.playing && this._lowZoomGate(x, y)) return;
    this._host.handleTap(x, y);
  }

  /**
   * `[WXG-T-1148 S2]` 低倍 tap 智能门：返回 true = 已起聚焦（本次 tap 被相机吞掉）；
   * false = 交宿主照常路由。智能放行判据与 `planGroupFill` 同源（`countEmptyColorRun`）。
   */
  private _lowZoomGate(x: number, y: number): boolean {
    const cols = this._host.grid.cols;
    const rows = this._host.grid.rows;
    const layout = gridLayoutFor(cols, rows, this._cam);
    if (layout.pitch >= ZOOM_FOCUS_GRID_PX) return false; // 非低倍（格径足够大）⇒ 直放行
    const cell = hitGridCell(layout, this._cam.zoom, x, y);
    if (cell) {
      const sel = this._host.selectedColor();
      if (
        sel >= 0 &&
        countEmptyColorRun(this._host.grid, cell.row, cell.col, sel, ZOOM_FOCUS_RELEASE_CELLS) >=
          ZOOM_FOCUS_RELEASE_CELLS
      ) {
        return false; // 智能放行：整片可落，无误触风险
      }
    }
    this._startFocus(x, y);
    return true;
  }

  /**
   * `[WXG-T-1148 S2]` 起聚焦：先拿 `zoomAtPoint`（居中点击格 + 夹取）算终态入 `_focusTo`，
   * 再回卷 `_cam` 到起点，交 `step(dt)` 逐帧插值（真值与硬切腿逐字一致，仅多了动画）。
   */
  private _startFocus(x: number, y: number): void {
    const cols = this._host.grid.cols;
    const rows = this._host.grid.rows;
    const from = this._focusFrom;
    from.zoom = this._cam.zoom;
    from.ox = this._cam.offsetX;
    from.oy = this._cam.offsetY;
    zoomAtPoint(this._cam, x, y, ZOOM_FOCUS_TARGET, cols, rows);
    const to = this._focusTo;
    to.zoom = this._cam.zoom;
    to.ox = this._cam.offsetX;
    to.oy = this._cam.offsetY;
    this._cam.zoom = from.zoom;
    this._cam.offsetX = from.ox;
    this._cam.offsetY = from.oy;
    this._focusT = 0;
    this._focusDur = ZOOM_FOCUS_MS / 1000;
    this._focusActive = true;
    this._changed();
  }

  /** `[WXG-T-1148 S2]` 聚焦逐帧推进（`step(dt)` 调）：ease-out quad 插值 zoom + offset，终帧钉目标。 */
  private _advanceFocus(dt: number): void {
    if (dt <= 0) return;
    if (!this._host.playing) {
      this._snapFocus(); // 非 PLAYING（面板/相位切换）不跑动画 ⇒ 直接取目标
      return;
    }
    this._focusT += dt;
    const p = this._focusT >= this._focusDur ? 1 : this._focusT / this._focusDur;
    const e = 1 - (1 - p) * (1 - p); // ease-out
    const from = this._focusFrom;
    const to = this._focusTo;
    this._cam.zoom = from.zoom + (to.zoom - from.zoom) * e;
    this._cam.offsetX = from.ox + (to.ox - from.ox) * e;
    this._cam.offsetY = from.oy + (to.oy - from.oy) * e;
    clampCamera(this._cam, this._host.grid.cols, this._host.grid.rows);
    this._changed();
    if (p >= 1) this._focusActive = false;
  }

  /** `[WXG-T-1148 S2]` 取目标：相机直接到位并停动画（手势/控件介入或非 PLAYING）。 */
  private _snapFocus(): void {
    const to = this._focusTo;
    this._cam.zoom = to.zoom;
    this._cam.offsetX = to.ox;
    this._cam.offsetY = to.oy;
    clampCamera(this._cam, this._host.grid.cols, this._host.grid.rows);
    this._focusActive = false;
    this._changed();
  }

  /** slider x（设计空间）→ zoom：轨道线性映射绝对档 `[CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX]`（§3.3 v1.59）。 */
  private _applySlider(x: number): void {
    const track = zoomControlLayout().track;
    setCameraZoom(
      this._cam,
      zoomFromSliderT((x - track.x) / track.w),
      this._host.grid.cols,
      this._host.grid.rows,
    );
    this._changed();
  }

  private _changed(): void {
    this._host.layoutChanged();
  }
}
