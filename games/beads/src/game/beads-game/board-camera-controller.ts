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
 * `[WXG-T-1406 · Wave F4c]` 按「状态袋 + 三类纯操作」再切片：可变态全量入
 * `board-camera/state.ts` 的 `BoardCameraState`（仅 `_offscreenArrow*` 组按静态门留本文件），
 * 手势 / 补间 / 离屏搜索分别住 `gesture-ops.ts` / `tween-ops.ts` / `nav-search.ts`，
 * 本类瘦身为薄门面（公共签名 100% 不变，跨片调用经构造期预分配的 `ops` 回调）。
 *
 * 边界：本类**不判定**区外按钮（托盘 / 道具 / 面板）—— 那是输入路由（`_readInput`）的事；
 * 本类只处理「棋盘区 + 缩放控件带」的几何与手势。棋盘 tap 的玩法提交经宿主 `handleTap`。
 *
 * 热路径零分配：屏幕→设计坐标用状态袋自带的 `pt` scratch；所有 tap / 手势字段均预分配。
 */
import type { InputSnapshot, Viewport } from '@wxgame/framework';
import { gridLayoutFor, LOCATE_HINT_RECT, OFFSCREEN_ARROW_INSET, PANORAMA_RECT, ZOOM_CONTROLS_VISIBLE, zoomControlLayout, type BoardCamera } from '../../config/tuning/board-camera.js';
import { TOUCH_MIN } from '../../config/tuning/board-tray.js';
import { DESIGN_W, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal, PUZZLE_BAND } from '../../config/tuning/layout.js';

import type { BeadGrid } from '../../entities/grid.js';
import { clampCamera, fitCamera, resetFitTrayTop, resetGesture } from '../../systems/board-camera.js';
import type { IdleHintPick } from '../../systems/idle-hint.js';
import {
  createBoardCameraState,
  type BoardCameraOps,
  type BoardCameraState,
  type BoardGestureState,
  type CameraTweenKind,
} from './board-camera/state.js';
import {
  boardHeld as gestureBoardHeld,
  endGesture as gestureEndGesture,
  pressBoard as gesturePressBoard,
  releaseTap as gestureReleaseTap,
  setZoom as gestureSetZoom,
  sliderHeld as gestureSliderHeld,
  zoomDown as gestureZoomDown,
} from './board-camera/gesture-ops.js';
import {
  activatePanorama as tweenActivatePanorama,
  clearGlide as tweenClearGlide,
  focusCell as tweenFocusCell,
  snapFinale as tweenSnapFinale,
  snapFocus as tweenSnapFocus,
  startFocus as tweenStartFocus,
  step as tweenStep,
  tweenToFit as tweenTweenToFit,
} from './board-camera/tween-ops.js';
import { refreshNavigation as navRefresh } from './board-camera/nav-search.js';

// `[WXG-T-1406]` 定义随状态袋迁入 `board-camera/state.ts`，re-export ⇒ 对外导入路径不变。
export type { BoardGestureState } from './board-camera/state.js';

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
  /** `[WXG-T-1446]` 选中态停顿是否已过学徒阶梯延时（屏外箭头与 `#11/#6/#10` 同步门控）。 */
  selectedIdleFired(): boolean;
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

export class BoardCameraController {
  /** `[WXG-T-1406]` 状态袋：除 `_offscreenArrow*` 组外的全部可变态（构造期一次性预分配）。 */
  private readonly _st: BoardCameraState = createBoardCameraState();
  /** `[WXG-T-1406]` 跨子片 / 宿主动作回调（构造期装配一次 ⇒ 逐帧路径零新增分配）。 */
  private readonly _ops: BoardCameraOps;

  /** `[WXG-T-1148 S3]` 屏外箭头只读投影值（静态门钉死留宿主，⛔ 不入状态袋）。 */
  private _offscreenArrowVisible = false;
  private _offscreenArrowX = 0;
  private _offscreenArrowY = 0;
  private _offscreenArrowAngle = 0;
  private _offscreenArrowColorIdx = -1;

  constructor(private readonly _host: BoardCameraHost) {
    this._ops = {
      host: this._host,
      changed: () => this._changed(),
      hideArrow: () => this._hideOffscreenArrow(),
      zoomHit: (x, y) => this.zoomHit(x, y),
      clearGlide: () => tweenClearGlide(this._st),
      snapFocus: () => tweenSnapFocus(this._st, this._ops),
      startFocus: (x, y) => tweenStartFocus(this._st, this._ops, x, y),
    };
  }

  /** 相机只读视图（布局 / 命中 / 快照读它；写入只经本类方法）。 */
  get camera(): Readonly<BoardCamera> {
    return this._st.cam;
  }

  /** `[WXG-T-1148 S3]` 导航快照只读面（视图不扫描棋盘）。 */
  get panoramaMode(): number {
    // `[WXG-T-1154 · P1-9]` 非 PLAYING（暂停/面板期）⇒ 导航胶囊不露出。
    return this._host.playing ? this._st.panoramaMode : 0;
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
    return this._st.state;
  }
  /** 手指在盘面登记中（滑行无指 ⇒ false；旧 `_tapActive` 同义）。 */
  get tapActive(): boolean {
    return this._st.state !== 'idle' && this._st.state !== 'gliding';
  }
  /** 已越阈进入单指平移（旧 `_tapMoved` 同义）。 */
  get tapMoved(): boolean {
    return this._st.state === 'panning';
  }
  get pinched(): boolean {
    return this._st.state === 'pinching';
  }
  get pinchDist0(): number {
    return this._st.gesture.pinchDist0;
  }
  /** `[WXG-T-1148]` 滑行只读（测试 / 调试：速率为 0 ⇔ 无惯性在途）。 */
  get glideSpeed(): number {
    return this._st.state === 'gliding' ? Math.hypot(this._st.glideVx, this._st.glideVy) : 0;
  }
  get dbgPan(): Readonly<{ frames: number; dxSum: number; movedFrames: number }> {
    return this._st.dbgPan;
  }

  /**
   * `[WXG-T-1406]` 私有字段兼容面：既有回归腿（`camera-feel` / `camera-glide-panorama-fixes` /
   * `flow-audit-regressions` 等）按 `ctrl._xxx` 直读直写控制器实例，存储已迁状态袋 ⇒
   * 以代理访问器保持实例面逐字段等价（读 = 透传，写 = 透传，零行为变化）。
   */
  get _focusActive(): boolean {
    return this._st.focusActive;
  }
  get _tweenKind(): CameraTweenKind {
    return this._st.tweenKind;
  }
  get _focusTo(): { zoom: number; ox: number; oy: number } {
    return this._st.focusTo;
  }
  get _memory(): { zoom: number; ox: number; oy: number } {
    return this._st.memory;
  }
  get _memoryActive(): boolean {
    return this._st.memoryActive;
  }
  set _memoryActive(v: boolean) {
    this._st.memoryActive = v;
  }
  get _panoramaMode(): number {
    return this._st.panoramaMode;
  }
  set _panoramaMode(v: number) {
    this._st.panoramaMode = v;
  }
  get _returnTtl(): number {
    return this._st.returnTtl;
  }
  set _returnTtl(v: number) {
    this._st.returnTtl = v;
  }
  get _zoomSliderDrag(): boolean {
    return this._st.zoomSliderDrag;
  }
  set _zoomSliderDrag(v: boolean) {
    this._st.zoomSliderDrag = v;
  }

  /**
   * 装配复位（换关 / 新局 / 重试 / 冲刺换 stage 共用）：相机回 fit 初始 + 清棋盘 tap 标志。
   * 口径保持原样：**不**清滑杆拖拽态与调试累计；调用方随后自行重算布局（`_layout`）。
   */
  resetForAssembly(): void {
    const st = this._st;
    // `[WXG-T-1056]` 初始 fit 按内容列跨度钉托盘（墨界，口径同缩略 T-1055）；无空边盘与旧口径逐位相同。
    resetFitTrayTop(); fitCamera(st.cam, this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan(), this._host.grid.contentRowSpan(), this._host.grid);
    resetGesture(st.gesture);
    // `[WXG-T-1148]` 换关/重试不留惯性在途（否则上一局的滑行速度会把新盘拖出 fit 心）。
    st.state = 'idle';
    st.panLatched = false;
    st.glideVx = 0;
    st.glideVy = 0;
    st.vHead = 0;
    st.vCount = 0;
    st.panDx = 0;
    st.panDy = 0;
    st.focusActive = false; // `[WXG-T-1148 S2]` 换关不留聚焦在途
    st.tweenKind = null;
    st.panoramaMode = 0;
    st.memoryActive = false;
    st.returnTtl = 0;
    this._hideOffscreenArrow();
    st.navValid = false;
    st.navGrid = null;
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
    if (this._host.playing && this._st.panoramaMode !== 0) {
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
   * `[WXG-T-1148 S3]` 每帧快照投影前刷新导航态（判定主体在 `nav-search.ts`）；
   * 本片只写 `arrowPick` 槽，本宿主据槽执行本地收起 / 落位（静态门：`_armArrowAt` 留本文件）。
   */
  refreshNavigation(): void {
    navRefresh(this._st, this._ops);
    const p = this._st.arrowPick;
    if (p.mode === 0) return; // 缓存命中 / 未重扫 ⇒ 箭头维持现状
    const mode = p.mode;
    p.mode = 0;
    this._hideOffscreenArrow();
    if (mode === 2) this._armArrowAt(this._host.layout, p.row, p.col, p.colorIdx);
  }

  /** `[WXG-T-1148 S3]` 胶囊动作：进入全景 / 返回记忆点（主体 = `tween-ops.ts`）。 */
  activatePanorama(): boolean {
    return tweenActivatePanorama(this._st, this._ops);
  }

  /** `[WXG-T-1164 · TODO-AV-01]` 段1 全景复位：相机平滑补间回 fit 居中（主体 = `tween-ops.ts`）。 */
  tweenToFit(durationMs: number): void {
    tweenTweenToFit(this._st, this._ops, durationMs);
  }

  /** `[WXG-T-1164]` 快进吸附：finale 补间在途 ⇒ 相机即刻钉到 fit 目标（其余种类不干预）。 */
  snapFinale(): void {
    tweenSnapFinale(this._st, this._ops);
  }

  /** `[WXG-T-1148 S3]` 点击屏外箭头：平移使最近目标居中（复用 {@link focusCell}）。 */
  centerOffscreenTarget(): boolean {
    if (
      !this._host.playing ||
      !this._offscreenArrowVisible ||
      this._st.targetRow < 0 ||
      this._st.targetCol < 0
    ) {
      return false;
    }
    return this.focusCell(this._st.targetRow, this._st.targetCol);
  }

  /** `[WXG-T-1205 · spec §3.4]` 通用平滑聚焦原语（主体 = `tween-ops.ts`）。 */
  focusCell(row: number, col: number): boolean {
    return tweenFocusCell(this._st, this._ops, row, col);
  }

  /** 缩放控件按下处理（主体 = `gesture-ops.ts`）；返回 true = 事件已消费。 */
  zoomDown(x: number, y: number, justUp: boolean): boolean {
    return gestureZoomDown(this._st, this._ops, x, y, justUp);
  }

  /** DEBUG 直设倍率（`setZoomForDebug`，主体 = `gesture-ops.ts`）。 */
  setZoom(zoom: number): void {
    gestureSetZoom(this._st, this._ops, zoom);
  }

  /** 滑杆拖拽中（按住，主体 = `gesture-ops.ts`）：返回 true = 已消费。 */
  sliderHeld(snap: InputSnapshot, vp: Viewport): boolean {
    return gestureSliderHeld(this._st, this._ops, snap, vp);
  }

  /** 棋盘区按下（主体 = `gesture-ops.ts`）：登记 tap 态，同帧抬起 ⇒ 当场提交。 */
  pressBoard(x: number, y: number, justUp: boolean): void {
    gesturePressBoard(this._st, this._ops, x, y, justUp);
  }

  /** 棋盘手势按住腿（`[WXG-T-1148]` 态机版，主体 = `gesture-ops.ts`）。 */
  boardHeld(snap: InputSnapshot, vp: Viewport): boolean {
    return gestureBoardHeld(this._st, this._ops, snap, vp);
  }

  /** 抬起时的棋盘 tap 提交（主体 = `gesture-ops.ts`）。 */
  releaseTap(snap: InputSnapshot, vp: Viewport): void {
    gestureReleaseTap(this._st, this._ops, snap, vp);
  }

  /** 抬起收尾（后端 = `gesture-ops.ts`）。 */
  endGesture(): void {
    gestureEndGesture(this._st, this._host.reduceMotion);
  }

  /** `[WXG-T-1148]` 宿主每固定步调用（接线 = `BeadsGame.update`，主体 = `tween-ops.ts`）。 */
  step(dt: number): void {
    tweenStep(this._st, this._ops, dt);
  }

  /** 箭头落位：格心 → 实际可见屏边缘插边点（远离屏幕中央；与胶囊重叠则上移避让）。 */
  private _armArrowAt(
    layout: ReturnType<typeof gridLayoutFor>,
    row: number,
    col: number,
    colorIdx: number,
  ): void {
    const screenH = liveDesignHeight();
    // `[WXG-T-1446]` 箭头贴靠真实屏幕可视边缘（底留 home 指示条净空，顶留 HUD 净空），
    // 不再用偏居画面中部的 `PUZZLE_BAND`（560..1120）当落点边界。
    const edgeBottom = 88;
    const edgeTop = Math.max(PUZZLE_BAND.yMax, screenH - 180);
    const edgeInsetX = Math.max(OFFSCREEN_ARROW_INSET, 44);
    const cx = DESIGN_W / 2;
    const cy = (edgeBottom + edgeTop) / 2;
    const tx = layout.colCenterX(col);
    const ty = layout.rowCenterY(row);
    const dx = tx - cx;
    const dy = ty - cy;
    const visXMin = liveVisibleXMinVal();
    const visXMax = liveVisibleXMaxVal();
    const sx =
      dx === 0 ? Infinity : (dx > 0 ? visXMax - edgeInsetX - cx : visXMin + edgeInsetX - cx) / dx;
    const sy =
      dy === 0 ? Infinity : (dy > 0 ? edgeTop - cy : edgeBottom - cy) / dy;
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
    this._st.targetRow = row;
    this._st.targetCol = col;
  }

  private _hideOffscreenArrow(): void {
    this._offscreenArrowVisible = false;
    this._offscreenArrowX = 0;
    this._offscreenArrowY = 0;
    this._offscreenArrowAngle = 0;
    this._offscreenArrowColorIdx = -1;
    this._st.targetRow = -1;
    this._st.targetCol = -1;
  }

  private _changed(): void {
    // `[WXG-T-1446]` 无论平移、缩放、滑杆、惯性或补间，统一按真实非 void 珠面包围盒再夹取一次，
    // 确保上下左右在任意倍率下都至少保留 `MIN_VISIBLE_CELLS`（2）行/列真实珠子可见。
    const g = this._host.grid;
    clampCamera(this._st.cam, g.cols, g.rows, g);
    this._host.layoutChanged();
    // 设置倍率/手势可在快照投影前发生（测试直设与真实输入同源）⇒ 同步刷新按钮可见性。
    this.refreshNavigation();
  }
}
