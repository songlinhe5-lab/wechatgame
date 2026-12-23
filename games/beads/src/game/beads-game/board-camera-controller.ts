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
  DESIGN_W,
  IDENTITY_CAMERA,
  LOCATE_HINT_RECT,
  OFFSCREEN_ARROW_INSET,
  OFFSCREEN_ENDGAME_MAX_MISPLACED,
  OFFSCREEN_TARGET_MS,
  PANORAMA_MS,
  PANORAMA_RECT,
  PANORAMA_RETURN_MS,
  PANORAMA_SHOW_DELTA,
  PUZZLE_BAND,
  TOUCH_MIN,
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
// [WXG-T-1173 · spec §3.6] 箭头腿与投影共用同一在带判据（⛔ 不得改成整屏高）。
import { isPickInBand, type IdleHintPick } from '../../systems/idle-hint.js';
import {
  applyPan,
  applyPinch,
  clampCamera,
  createGesture,
  fitCamera,
  resetCamera,
  resetGesture,
  setCameraZoom,
  zoomFromSliderT,
  computeFitZoom,
  type Gesture,
} from '../../systems/board-camera.js';

export interface BoardCameraHost {
  /** 当前棋盘（换关 / 冲刺换 stage 会替换，故惰性读）。 */
  readonly grid: BeadGrid;
  /** 当前是否 PLAYING（低倍 tap 聚焦与棋盘 tap 提交只在 PLAYING 生效）。 */
  readonly playing: boolean;
  /** 当前相机布局（与渲染/命中同源，导航扫描零新增分配）。 */
  readonly layout: ReturnType<typeof gridLayoutFor>;
  /** D1 减弱动效：S3 导航动画瞬时到位。 */
  readonly reduceMotion: boolean;
  /**
   * `[WXG-T-1148 S2]` 当前选中色（低倍智能门判据）：优先托盘组色，其次 board 锚色；
   * 无选中 ⇒ −1（智能放行仅在有选中色时生效）。
   */
  selectedColor(): number;
  /**
   * [WXG-T-1173 · spec §3.6] 已锁存的闲置提示组数（0 = 无）。箭头腿需原始 picks：
   * 快照只写**在带** pick，带外那几颗只能从 `BeadsGame` 直接读。
   */
  idleHintCount(): number;
  /** 第 `i` 条闲置 pick（复用槽的引用，⛔ 不得持有 / 改写）；`slot >= 0` ⇒ 托盘组。 */
  idleHintPick(i: number): IdleHintPick;
  /** `[WXG-T-1349 · spec §3.4]` 托盘持豆数（残局统一口径 `grid.misplacedCount + trayHoldingCount`）。 */
  trayHoldingCount(): number;
  /** 棋盘 tap 的玩法入口（BeadsGame 的 `_handleTap`：计量 + 路由）。 */
  handleTap(x: number, y: number): void;
  /** 相机变化后：BeadsGame 重算 `_layout` 与 `_beadLod`。 */
  layoutChanged(): void;
}

export type ZoomControlHit = 'reset' | 'fit' | 'track' | null;
export type CameraNavigationHit = 'panorama' | 'offscreen-target' | null;
/** [WXG-T-1164] 新增 `'finale'`：过关段1 全景复位补间（唯一允许在非 playing 相位推进的种类）。 */
type CameraTweenKind = 'focus' | 'panorama' | 'return' | 'target' | 'finale' | null;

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
   * `step(dt)` 逐帧 ease-out 从 `_focusFrom` 插值到 `_focusTo`（终态 = 点击格居中到
   * `PUZZLE_BAND` 带中心的相机，`WXG-T-1154 · P1-7`）。新按下/捏合 ⇒ `_snapFocus`
   * 立即取目标（手势优先）。
   */
  private _focusActive = false;
  private _focusT = 0;
  private _focusDur = 0;
  private readonly _focusFrom = { zoom: 1, ox: 0, oy: 0 };
  private readonly _focusTo = { zoom: 1, ox: 0, oy: 0 };
  /** `[WXG-T-1148 S3]` 同一补间通道承载 focus/panorama/return/target，字段名保留兼容 S2 测试。 */
  private _tweenKind: CameraTweenKind = null;
  /** `[WXG-T-1148 S3]` 全景导航态与返回记忆。 */
  private _panoramaMode = 0;
  private _memoryActive = false;
  private _returnTtl = 0;
  private readonly _memory = { zoom: 1, ox: 0, oy: 0 };
  /** `[WXG-T-1148 S3]` 屏外箭头只读投影值。 */
  private _offscreenArrowVisible = false;
  private _offscreenArrowX = 0;
  private _offscreenArrowY = 0;
  private _offscreenArrowAngle = 0;
  private _offscreenArrowColorIdx = -1;
  private _targetRow = -1;
  private _targetCol = -1;
  /**
   * `[WXG-T-1396]` 导航输入标量脏键缓存（11 项标量 + 有效性位，热路径零分配）：
   * 棋盘版本 / 相机 / 选中色 / 托盘持豆 / 全景记忆 / 布局全等且无闲置提示 ⇒ O(1) 早退。
   */
  private _navValid = false;
  private _navGrid: BeadGrid | null = null;
  private _navGridVer = -1;
  private _navZoom = NaN;
  private _navOx = NaN;
  private _navOy = NaN;
  private _navSel = -999;
  private _navTrayHold = -1;
  private _navMemory = false;
  private _navLayoutLeft = NaN;
  private _navLayoutTop = NaN;
  private _navLayoutPitch = NaN;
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

  /** `[WXG-T-1148 S3]` 导航快照只读面（视图不扫描棋盘）。 */
  get panoramaMode(): number {
    // `[WXG-T-1154 · P1-9]` 非 PLAYING（暂停/面板期）⇒ 导航胶囊不露出。
    return this._host.playing ? this._panoramaMode : 0;
  }
  get offscreenArrowVisible(): boolean {
    return this._offscreenArrowVisible;
  }
  get offscreenArrowX(): number {
    return this._offscreenArrowX;
  }
  get offscreenArrowY(): number {
    return this._offscreenArrowY;
  }
  get offscreenArrowAngle(): number {
    return this._offscreenArrowAngle;
  }
  get offscreenArrowColorIdx(): number {
    return this._offscreenArrowColorIdx;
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
    this._tweenKind = null;
    this._panoramaMode = 0;
    this._memoryActive = false;
    this._returnTtl = 0;
    this._hideOffscreenArrow();
    this._navValid = false;
    this._navGrid = null;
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

  /** `[WXG-T-1148 S3]` 导航按钮命中；胶囊与箭头均先于棋盘起手域识别。 */
  navigationHit(x: number, y: number): CameraNavigationHit {
    if (this._host.playing && this._panoramaMode !== 0) {
      const r = PANORAMA_RECT;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return 'panorama';
    }
    if (this._host.playing && this._offscreenArrowVisible) {
      const half = TOUCH_MIN / 2;
      if (Math.abs(x - this._offscreenArrowX) <= half && Math.abs(y - this._offscreenArrowY) <= half) {
        return 'offscreen-target';
      }
    }
    return null;
  }

  /**
   * `[WXG-T-1148 S3]` 每帧快照投影前刷新导航态；只读宿主布局，扫描零新增分配。
   * 全景胶囊按 fit 滞回；箭头仅在放大态、全部目标离屏时出现。
   */
  refreshNavigation(): void {
    if (!this._host.playing) {
      this._navValid = false;
      this._hideOffscreenArrow();
      return;
    }
    const grid = this._host.grid;
    const ver: number | undefined = grid.version;
    const idleCount = this._host.idleHintCount();
    const layout = this._host.layout;
    const sel = this._host.selectedColor();
    const trayHold = this._host.trayHoldingCount();
    if (
      ver !== undefined &&
      idleCount === 0 &&
      this._navValid &&
      this._navGrid === grid &&
      this._navGridVer === ver &&
      this._navZoom === this._cam.zoom &&
      this._navOx === this._cam.offsetX &&
      this._navOy === this._cam.offsetY &&
      this._navSel === sel &&
      this._navTrayHold === trayHold &&
      this._navMemory === this._memoryActive &&
      this._navLayoutLeft === layout.left &&
      this._navLayoutTop === layout.top &&
      this._navLayoutPitch === layout.pitch
    ) {
      return;
    }
    const fit = computeFitZoom(grid.cols, grid.rows, grid.contentColSpan());
    if (!this._memoryActive) {
      this._panoramaMode = this._cam.zoom > fit + PANORAMA_SHOW_DELTA - 1e-9 ? 1 : 0;
    }
    this._refreshOffscreenArrow(fit);
    this._navGrid = grid;
    this._navGridVer = ver !== undefined ? ver : -1;
    this._navZoom = this._cam.zoom;
    this._navOx = this._cam.offsetX;
    this._navOy = this._cam.offsetY;
    this._navSel = sel;
    this._navTrayHold = trayHold;
    this._navMemory = this._memoryActive;
    this._navLayoutLeft = layout.left;
    this._navLayoutTop = layout.top;
    this._navLayoutPitch = layout.pitch;
    this._navValid = ver !== undefined && idleCount === 0;
  }

  /** `[WXG-T-1148 S3]` 胶囊动作：进入全景 / 返回记忆点。 */
  activatePanorama(): boolean {
    if (!this._host.playing) return false;
    if (this._panoramaMode === 2 && this._memoryActive) {
      const to = this._focusTo;
      to.zoom = this._memory.zoom;
      to.ox = this._memory.ox;
      to.oy = this._memory.oy;
      this._startTween('return', PANORAMA_MS / 1000);
      return true;
    }
    if (this._panoramaMode !== 1) return false;
    const m = this._memory;
    // `[WXG-T-1159 · Q2]` 补间（focus/target）中途点「全景」：记忆 = `_focusTo`（补间终点、
    // 已 clamp）而非半路插值态；⛔ `_snapFocus()` ⇒ 全景补间仍从当前 `_cam` 平滑缩回 fit
    // （零瞬跳），返回时精确落回目标视角。静止/其他态照旧抄 `_cam`。
    if (this._focusActive && (this._tweenKind === 'focus' || this._tweenKind === 'target')) {
      const ft = this._focusTo;
      m.zoom = ft.zoom;
      m.ox = ft.ox;
      m.oy = ft.oy;
    } else {
      m.zoom = this._cam.zoom;
      m.ox = this._cam.offsetX;
      m.oy = this._cam.offsetY;
    }
    this._memoryActive = true;
    this._panoramaMode = 2;
    this._returnTtl = PANORAMA_RETURN_MS / 1000;
    const to = this._focusTo;
    to.zoom = computeFitZoom(this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan());
    to.ox = 0;
    to.oy = 0;
    this._startTween('panorama', PANORAMA_MS / 1000);
    return true;
  }

  /**
   * `[WXG-T-1164 · TODO-AV-01]` 段1 全景复位：相机平滑补间回 `fitZoom` 居中（`offsetX/Y = 0`）。
   *
   * 与导航三标记互斥（finale 接管相机 ⇒ 清全景记忆 / 屏外箭头 / 在途滑行，⛔ 双通道同帧写）；
   * 目标经 `clampCamera` 夹紧（与 `_startFocus` 同构借 `_focusFrom` scratch，零分配）。
   * D1（`reduceMotion`）或 `durationMs <= 0` ⇒ 瞬时到位（`_snapFocus`，S3 判据「0ms 复位」）。
   */
  tweenToFit(durationMs: number): void {
    this._clearGlide();
    this._hideOffscreenArrow();
    this._memoryActive = false;
    this._returnTtl = 0;
    this._panoramaMode = 0;
    const cols = this._host.grid.cols;
    const rows = this._host.grid.rows;
    const from = this._focusFrom;
    from.zoom = this._cam.zoom;
    from.ox = this._cam.offsetX;
    from.oy = this._cam.offsetY;
    const cam = this._cam;
    cam.zoom = computeFitZoom(cols, rows, this._host.grid.contentColSpan());
    cam.offsetX = 0;
    cam.offsetY = 0;
    clampCamera(cam, cols, rows);
    const to = this._focusTo;
    to.zoom = cam.zoom;
    to.ox = cam.offsetX;
    to.oy = cam.offsetY;
    cam.zoom = from.zoom;
    cam.offsetX = from.ox;
    cam.offsetY = from.oy;
    if (this._host.reduceMotion || durationMs <= 0) {
      this._snapFocus();
      return;
    }
    this._startTween('finale', durationMs / 1000);
  }

  /** `[WXG-T-1164]` 快进吸附：finale 补间在途 ⇒ 相机即刻钉到 fit 目标（其余种类不干预）。 */
  snapFinale(): void {
    if (this._focusActive && this._tweenKind === 'finale') this._snapFocus();
  }

  /** `[WXG-T-1148 S3]` 点击屏外箭头：平移使最近目标居中（复用 {@link focusCell}）。 */
  centerOffscreenTarget(): boolean {
    if (!this._host.playing || !this._offscreenArrowVisible || this._targetRow < 0 || this._targetCol < 0) {
      return false;
    }
    return this.focusCell(this._targetRow, this._targetCol);
  }

  /**
   * `[WXG-T-1205 · spec §3.4]` 通用平滑聚焦原语：把 `(row, col)` 格心居中到可视盘面带中心。
   * 复用既有预夹取 `_focusFrom / _focusTo` scratch 补间（`clampCamera` 夹取 +
   * `_startTween('target', …)`；`reduceMotion` 时 `_startTween` 内部直接 `_snapFocus()`）。
   * 仅写相机、零玩法指令；越界 / 非 PLAYING ⇒ false。
   */
  focusCell(row: number, col: number): boolean {
    if (!this._host.playing) return false;
    const grid = this._host.grid;
    if (row < 0 || row >= grid.rows || col < 0 || col >= grid.cols) return false;
    const layout = this._host.layout;
    // `[WXG-T-1159 · Q2]` 目标位预夹取（与 `_startFocus` 同构、借 `_focusFrom` scratch
    // 暂存当前相机，零分配）：先在 `_cam` 上算居中目标并 `clampCamera`，抄入 `_focusTo`
    // 后还原 ⇒ 补间中途点「全景」记忆到的始终是合法目标视角。
    const from = this._focusFrom;
    from.zoom = this._cam.zoom;
    from.ox = this._cam.offsetX;
    from.oy = this._cam.offsetY;
    const cam = this._cam;
    cam.offsetX = cam.offsetX + (DESIGN_W / 2 - layout.colCenterX(col));
    // `[WXG-T-1154 · P1-8]` 居中基准 = 可视盘面带中心（⛔ 整屏高会把目标推到 HUD/托盘带）。
    cam.offsetY = cam.offsetY + ((PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - layout.rowCenterY(row));
    clampCamera(cam, grid.cols, grid.rows);
    const to = this._focusTo;
    to.zoom = cam.zoom;
    to.ox = cam.offsetX;
    to.oy = cam.offsetY;
    cam.zoom = from.zoom;
    cam.offsetX = from.ox;
    cam.offsetY = from.oy;
    this._startTween('target', OFFSCREEN_TARGET_MS / 1000);
    return true;
  }

  /**
   * 缩放控件按下处理；返回 true = 事件已消费（不进棋盘 tap/pan/pinch）。
   * `justUp`（同帧 down+up，WXG-T-170 口径）时 track 只做一次性提交、不进拖拽态。
   */
  zoomDown(x: number, y: number, justUp: boolean): boolean {
    const hit = this.zoomHit(x, y);
    if (!hit) return false;
    // `[WXG-T-1154 · P1-7]` 控件设倍与惯性互斥：清在途 Gliding（⛔ 滑行覆写控件结果）。
    this._clearGlide();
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
    // `[WXG-T-1154 · P1-7]` 直设倍率同样清在途 Gliding。
    this._clearGlide();
    setCameraZoom(this._cam, zoom, this._host.grid.cols, this._host.grid.rows);
    this._changed();
  }

  /**
   * 滑杆拖拽中（按住）：返回 true = 已消费。抬起即退出拖拽态。
   * 与 `boardHeld` 互斥由调用方保证顺序（滑杆优先，同原口径）。
   */
  sliderHeld(snap: InputSnapshot, vp: Viewport): boolean {
    // `[WXG-T-1156]` 非 PLAYING 滑杆拖拽旁路（input-control 第 124 行）：拖拽态即止，
    // ⛔ 不再施加倍率（面板弹出前按住滑杆 ⇒ 面板下倍率冻结）。
    if (!this._host.playing) {
      this._zoomSliderDrag = false;
      return false;
    }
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
    // `[WXG-T-1156]` 非 PLAYING 相机旁路（input-control 第 124 行 / §2.3）：进行中手势在
    // 相位离开 PLAYING 的首帧即取消（`_cancelGesture`，不转 gliding）。本门必须是**第一条
    // 语句**（先于 `!snap.isDown` 早退）⇒ 抬手帧也过门，`pendingTap` 不留活口到 releaseTap。
    // `gliding` 无指在场，保持现状由 `step` 的既有护栏清速（P7b）。
    if (!this._host.playing) {
      if (
        this._state === 'pendingTap' ||
        this._state === 'panning' ||
        this._state === 'pinching' ||
        this._state === 'brakeSwallow'
      ) {
        this._cancelGesture();
      }
      return false;
    }
    const st = this._state;
    if (st === 'idle' || st === 'gliding' || !snap.isDown) return false;
    if (snap.isDown2) {
      this._state = 'pinching';
      // `[WXG-T-1154 · P1-7]` 进捏合清惯性采样环：旧单指拖拽速度不得在抬手后复活。
      this._vHead = 0;
      this._vCount = 0;
      this._panDx = 0;
      this._panDy = 0;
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
        // `[WXG-T-1154 · P1-7]` 手动放大越阈 ⇒ 作废全景记忆（胶囊回「全景」态，
        // ⛔ 按钮长期卡在「返回」；`_changed` → `refreshNavigation` 按 zoom 重导）。
        if (
          this._memoryActive &&
          this._cam.zoom >
            computeFitZoom(this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan()) +
              PANORAMA_SHOW_DELTA -
              1e-9
        ) {
          this._memoryActive = false;
          this._returnTtl = 0;
        }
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
      // `[WXG-T-1154 · P1-7]` 捏合后重锚单指：清手势缓存（旧双指基线不得混入新单指）
      // 与惯性采样环（旧捏合期位移不得进抬手速度）。
      resetGesture(this._gesture);
      this._vHead = 0;
      this._vCount = 0;
      this._panDx = 0;
      this._panDy = 0;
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
    // `[WXG-T-1156]` 提交条件加相位门（input-control 第 124 行）：与 `boardHeld` 首条语句
    // 互为防御腿（调用顺序变化时仍不漏）⇒ 非 PLAYING 抬手绝不提交跨相位点击。
    if (this._state === 'pendingTap' && this._host.playing) {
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
   * `[WXG-T-1156]` 跨相位手势取消（input-control 第 124 行相机旁路的执行体）：把在途
   * 手势直接归 Idle 并清采样环 / 锚距 / 滑行速度。⛔ 不走 `endGesture`——它会按抬手
   * 速度把 panning 转成 gliding（惯性在途 ⇒ 面板下相机仍会漂）。热路径零分配。
   */
  private _cancelGesture(): void {
    this._state = 'idle';
    this._panLatched = false;
    resetGesture(this._gesture);
    this._vHead = 0;
    this._vCount = 0;
    this._panDx = 0;
    this._panDy = 0;
    this._glideVx = 0;
    this._glideVy = 0;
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
    // `[WXG-T-1154 · P1-9]` 非 PLAYING：清速护栏保留，但 `_returnTtl` **不扣**（暂停期
    // 全景记忆不被倒计时蒸发 ⇒ 回 PLAYING 胶囊仍在「返回」态）。
    if (!this._host.playing) {
      if (this._state === 'gliding') {
        this._state = 'idle';
        this._glideVx = 0;
        this._glideVy = 0;
      }
      return;
    }
    if (this._memoryActive && this._tweenKind !== 'return' && this._returnTtl > 0) {
      this._returnTtl -= dt;
      if (this._returnTtl <= 0) {
        this._memoryActive = false;
        this._panoramaMode = 0;
      }
    }
    if (this._state !== 'gliding' || dt <= 0) return;
    const k = Math.pow(CAMERA_GLIDE_KEEP, dt);
    this._glideVx *= k;
    this._glideVy *= k;
    if (Math.hypot(this._glideVx, this._glideVy) < CAMERA_GLIDE_V_STOP) {
      this._state = 'idle';
      this._glideVx = 0;
      this._glideVy = 0;
      return;
    }
    // `[WXG-T-1159 · Q1]` 按轴撞墙清零：`applyPan` 后实际位移与预期位移按轴比对（容差同
    // `_startTween` 风格 1e-6），被 `clampCamera` 截断的轴当帧清零滑行速度 ⇒ 贴边后不再
    // 残留「幽灵速度」吞点击（brakeSwallow）；残余模长 < `CAMERA_GLIDE_V_STOP` 当帧转
    // idle。仅偏移实际变化才 `_changed()`（贴边空转帧不触发布局重算）。热路径零分配。
    const ox = this._cam.offsetX;
    const oy = this._cam.offsetY;
    const dx = this._glideVx * dt;
    const dy = this._glideVy * dt;
    applyPan(dx, dy, this._cam, this._host.grid.cols, this._host.grid.rows);
    if (this._glideVx !== 0 && Math.abs(this._cam.offsetX - (ox + dx)) > 1e-6) this._glideVx = 0;
    if (this._glideVy !== 0 && Math.abs(this._cam.offsetY - (oy + dy)) > 1e-6) this._glideVy = 0;
    if (Math.hypot(this._glideVx, this._glideVy) < CAMERA_GLIDE_V_STOP) {
      this._state = 'idle';
      this._glideVx = 0;
      this._glideVy = 0;
    }
    if (this._cam.offsetX !== ox || this._cam.offsetY !== oy) this._changed();
  }
  
  /**
   * `[WXG-T-1154 · P1-7]` 清在途 Gliding（补间/控件设倍入口统一调用）：
   * ⛔ 惯性滑行与补间/设倍双通道同帧写相机 ⇒ 后到者静默覆写前者。
   */
  private _clearGlide(): void {
    if (this._state !== 'gliding') return;
    this._state = 'idle';
    this._glideVx = 0;
    this._glideVy = 0;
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
    // `[WXG-T-1148 S3]` 盘面远区点击立即取消返回记忆（相机导航优先于低倍聚焦门）。
    if (this._memoryActive && this._tweenKind !== 'return') {
      this._memoryActive = false;
      this._returnTtl = 0;
      this._panoramaMode = 0;
    }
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
   * `[WXG-T-1148 S2]` 起聚焦：按目标倍率 `ZOOM_FOCUS_TARGET` 求「点击格居中到可视盘面带中心
   * `(DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2)`」的相机偏移（`clampCamera` 夹取）
   * 入 `_focusTo`，再回卷 `_cam` 到起点，交 `step(dt)` 逐帧插值。
   * `[WXG-T-1154 · P1-7]` 旧 `zoomAtPoint` 只把点击点**原位放大**（格留在手指处、不居中）
   * ⇒ 换为带中心居中腿（计划 §3.1「低倍 tap 聚焦」本意）。
   */
  private _startFocus(x: number, y: number): void {
    const cols = this._host.grid.cols;
    const rows = this._host.grid.rows;
    const from = this._focusFrom;
    from.zoom = this._cam.zoom;
    from.ox = this._cam.offsetX;
    from.oy = this._cam.offsetY;
    const layout = gridLayoutFor(cols, rows, this._cam);
    const cell = hitGridCell(layout, this._cam.zoom, x, y);
    const col = cell ? cell.col : Math.floor(cols / 2);
    const row = cell ? cell.row : Math.floor(rows / 2);
    const fresh = gridLayoutFor(cols, rows, { zoom: ZOOM_FOCUS_TARGET, offsetX: 0, offsetY: 0 });
    const cam = this._cam;
    cam.zoom = ZOOM_FOCUS_TARGET;
    cam.offsetX = DESIGN_W / 2 - fresh.colCenterX(col);
    cam.offsetY = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2 - fresh.rowCenterY(row);
    clampCamera(cam, cols, rows);
    const to = this._focusTo;
    to.zoom = cam.zoom;
    to.ox = cam.offsetX;
    to.oy = cam.offsetY;
    this._cam.zoom = from.zoom;
    this._cam.offsetX = from.ox;
    this._cam.offsetY = from.oy;
    this._startTween('focus', ZOOM_FOCUS_MS / 1000);
  }

  /** `[WXG-T-1148 S3]` 通用相机补间入口；保留 S2 字段名以兼容既有回归。 */
  private _startTween(kind: Exclude<CameraTweenKind, null>, dur: number): void {
    // `[WXG-T-1154 · P1-7]` 补间与惯性互斥：起补间即清在途 Gliding（⛔ 双通道同帧写相机）。
    this._clearGlide();
    const from = this._focusFrom;
    from.zoom = this._cam.zoom;
    from.ox = this._cam.offsetX;
    from.oy = this._cam.offsetY;
    this._tweenKind = kind;
    this._focusT = 0;
    this._focusDur = dur;
    this._focusActive = !this._host.reduceMotion;
    if (this._host.reduceMotion) this._snapFocus();
    else this._changed();
  }

  /** `[WXG-T-1148 S2/S3]` 相机补间逐帧推进：ease-out quad 插值 zoom + offset，终帧钉目标。 */
  private _advanceFocus(dt: number): void {
    if (dt <= 0) return;
    // [WXG-T-1164] `'finale'` 例外：过关演出在 `level-clear`（非 playing）相位仍需逐帧推进。
    if (!this._host.playing && this._tweenKind !== 'finale') {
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
    if (p >= 1) {
      this._focusActive = false;
      this._finishTween();
    }
  }

  /** `[WXG-T-1148 S2/S3]` 取目标：相机直接到位并停动画（手势/控件介入或非 PLAYING）。 */
  private _snapFocus(): void {
    const to = this._focusTo;
    this._cam.zoom = to.zoom;
    this._cam.offsetX = to.ox;
    this._cam.offsetY = to.oy;
    clampCamera(this._cam, this._host.grid.cols, this._host.grid.rows);
    this._focusActive = false;
    this._finishTween();
    this._changed();
  }

  /** `[WXG-T-1148 S3]` 补间收尾：返回完成才清记忆；其余种类只清标记。 */
  private _finishTween(): void {
    if (this._tweenKind === 'return') {
      this._memoryActive = false;
      this._returnTtl = 0;
      this._panoramaMode = 0;
    }
    this._tweenKind = null;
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

  /** `[WXG-T-1148 S3]` 扫描箭头目标：有选中色找同色空格；无选中时先看闲置锁存组（§3.6），否则仅终局少量错位珠。 */
  private _refreshOffscreenArrow(fit: number): void {
    this._hideOffscreenArrow();
    if (this._cam.zoom <= fit + PANORAMA_SHOW_DELTA) return;
    const grid = this._host.grid;
    const selected = this._host.selectedColor();
    const layout = this._host.layout;
    // [WXG-T-1173 · spec §3.6] 无选中新增一腿：闲置组已锁存且**每一组代表珠都不在带**
    // ⇒ 沿用插边公式指向离带中心最近的那一颗（旧逻辑此时直接早退）。
    if (selected < 0) {
      const idle = this._idleArrowPick(layout);
      if (idle >= 0) {
        const p = this._host.idleHintPick(idle);
        this._armArrowAt(layout, p.row, p.col, p.colorIdx);
        return;
      }
    }
    // `[WXG-T-1349 · spec §3.4]` 残局统一口径：全盘未归位 = 盘面错位 + 托盘持豆
    //（旧口径只数盘面 ⇒ 托盘满豆时残局不判）。
    const endgame =
      selected < 0 && grid.misplacedCount + this._host.trayHoldingCount() <= OFFSCREEN_ENDGAME_MAX_MISPLACED;
    if (selected < 0 && !endgame) return;
    // `[WXG-T-1154 · P1-8]` 可见性与锚框一律按**可视盘面带** `PUZZLE_BAND`（旧版用整屏高
    // `liveDesignHeight()` ⇒ 落在 HUD / 托盘带的格被误判「在屏」，箭头该亮不亮）。
    const bandYMin = PUZZLE_BAND.yMin;
    const bandYMax = PUZZLE_BAND.yMax;
    const cx = DESIGN_W / 2;
    const cy = (bandYMin + bandYMax) / 2;
    let nearest = Infinity;
    let nearestRow = -1;
    let nearestCol = -1;
    let nearestColor = -1;
    let foundEmpty = false;
    // `[WXG-T-1396]` 单遍合并：挡路豆（`[WXG-T-1205 · spec §3.4]`）与空格同一循环扫描。
    // ⛔ 带内挡路豆只置位不早退：屏外若仍有同色空格，空格优先级更高（照常指向空格）。
    let blockerInBand = false;
    let nearestBlocker = Infinity;
    let nearestBlockerRow = -1;
    let nearestBlockerCol = -1;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const cell = grid.cell(row, col);
        if (!cell || cell.void) continue;
        let color = -1;
        if (selected >= 0) {
          if (cell.state !== 'empty' || cell.colorIdx !== selected) {
            if (cell.state === 'filled' && cell.colorIdx === selected && cell.beadColorIdx !== selected) {
              const bx = layout.colCenterX(col);
              const by = layout.rowCenterY(row);
              if (bx >= 0 && bx <= DESIGN_W && by >= bandYMin && by <= bandYMax) {
                blockerInBand = true;
                continue;
              }
              const bdx = bx - cx;
              const bdy = by - cy;
              const bd2 = bdx * bdx + bdy * bdy;
              if (bd2 < nearestBlocker) {
                nearestBlocker = bd2;
                nearestBlockerRow = row;
                nearestBlockerCol = col;
              }
            }
            continue;
          }
          color = selected;
          foundEmpty = true;
        } else {
          if (cell.state !== 'filled' || cell.beadColorIdx === cell.colorIdx) continue;
          color = cell.beadColorIdx;
        }
        const x = layout.colCenterX(col);
        const y = layout.rowCenterY(row);
        if (x >= 0 && x <= DESIGN_W && y >= bandYMin && y <= bandYMax) return; // 带内目标在场 ⇒ 箭头不亮，早退
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < nearest) {
          nearest = d2;
          nearestRow = row;
          nearestCol = col;
          nearestColor = color;
        }
      }
    }
    // 单遍收口：空格（或 `selected < 0` 终局错位珠）优先；否则选中色无空格且无带内挡路豆时
    // 才指向最近挡路豆（颜色用 `selected`）。
    if ((foundEmpty || selected < 0) && nearestRow >= 0) {
      this._armArrowAt(layout, nearestRow, nearestCol, nearestColor);
    } else if (selected >= 0 && !foundEmpty && !blockerInBand && nearestBlockerRow >= 0) {
      this._armArrowAt(layout, nearestBlockerRow, nearestBlockerCol, selected);
    }
  }

  /**
   * [WXG-T-1173 · spec §3.6] 闲置箭头候选：返回**离带中心最近**的代表珠下标，无则 −1。
   * 门槛是「全部组都在带外」：任一组代表珠在带（或托盘组在屏）⇒ 本腿不亮（静环已指路）。
   */
  private _idleArrowPick(layout: ReturnType<typeof gridLayoutFor>): number {
    const n = this._host.idleHintCount();
    if (n === 0) return -1;
    const cx = DESIGN_W / 2;
    const cy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i++) {
      const p = this._host.idleHintPick(i);
      if (p.slot >= 0 || isPickInBand(layout, p.row, p.col)) return -1;
      const dx = layout.colCenterX(p.col) - cx;
      const dy = layout.rowCenterY(p.row) - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  /** 箭头落位：格心 → 带内缩边界的插边点（与全景胶囊重叠则上移避让）。 */
  private _armArrowAt(
    layout: ReturnType<typeof gridLayoutFor>,
    row: number,
    col: number,
    colorIdx: number,
  ): void {
    const bandYMin = PUZZLE_BAND.yMin;
    const bandYMax = PUZZLE_BAND.yMax;
    const cx = DESIGN_W / 2;
    const cy = (bandYMin + bandYMax) / 2;
    const tx = layout.colCenterX(col);
    const ty = layout.rowCenterY(row);
    const dx = tx - cx;
    const dy = ty - cy;
    const sx =
      dx === 0 ? Infinity : (dx > 0 ? DESIGN_W - OFFSCREEN_ARROW_INSET - cx : OFFSCREEN_ARROW_INSET - cx) / dx;
    const sy =
      dy === 0 ? Infinity : (dy > 0 ? bandYMax - OFFSCREEN_ARROW_INSET - cy : bandYMin + OFFSCREEN_ARROW_INSET - cy) / dy;
    const s = Math.min(sx, sy);
    this._offscreenArrowVisible = true;
    this._offscreenArrowX = cx + dx * s;
    this._offscreenArrowY = cy + dy * s;
    // `[WXG-T-1154 · P1-8]` 落点与全景胶囊重叠 ⇒ 上移 `h + 12` 避让（Y 向上设计坐标）。
    const pr = PANORAMA_RECT;
    if (
      this._offscreenArrowX >= pr.x &&
      this._offscreenArrowX <= pr.x + pr.w &&
      this._offscreenArrowY >= pr.y &&
      this._offscreenArrowY <= pr.y + pr.h
    ) {
      this._offscreenArrowY += pr.h + 12;
    }
    // `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 落点与左侧「寻珠指路」胶囊重叠 ⇒ 同口径上移避让。
    const lr = LOCATE_HINT_RECT;
    if (
      this._offscreenArrowX >= lr.x &&
      this._offscreenArrowX <= lr.x + lr.w &&
      this._offscreenArrowY >= lr.y &&
      this._offscreenArrowY <= lr.y + lr.h
    ) {
      this._offscreenArrowY += lr.h + 12;
    }
    this._offscreenArrowAngle = Math.atan2(dy, dx);
    this._offscreenArrowColorIdx = colorIdx;
    this._targetRow = row;
    this._targetCol = col;
  }

  private _hideOffscreenArrow(): void {
    this._offscreenArrowVisible = false;
    this._offscreenArrowX = 0;
    this._offscreenArrowY = 0;
    this._offscreenArrowAngle = 0;
    this._offscreenArrowColorIdx = -1;
    this._targetRow = -1;
    this._targetCol = -1;
  }

  private _changed(): void {
    this._host.layoutChanged();
    // 设置倍率/手势可在快照投影前发生（测试直设与真实输入同源）⇒ 同步刷新按钮可见性。
    this.refreshNavigation();
  }
}
