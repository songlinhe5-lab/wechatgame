/**
 * `[WXG-T-1406 · Wave F4c]` 棋盘相机状态袋 + 跨切片操作契约（spec §3.1）。
 *
 * 原 `board-camera-controller.ts` 内联私有可变字段（除 `_offscreenArrow*` 组——静态门
 * 钉死留宿主）的唯一容器；4 子片仅 `import type` 本文件（`createBoardCameraState`
 * 只由宿主 runtime 导入），跨子片 / 宿主调用一律走构造期一次性预分配的
 * `BoardCameraOps` 回调 ⇒ 逐帧路径零新增分配。
 */
import type { BeadGrid } from '../../../entities/grid.js';
import type { IdleHintPick } from '../../../systems/idle-hint.js';
import { createGesture, type Gesture } from '../../../systems/board-camera.js';
import {
  IDENTITY_CAMERA,
  type BoardCamera,
  type gridLayoutFor,
} from '../../../config/tuning/board-camera.js';

/**
 * `[WXG-T-1148]` 手势 6 态（计划 §3.1 状态图逐字对应；Pinching 独立于图面单指链，
 * = 双指在场档）。定义随状态袋迁入本文件，宿主 re-export ⇒ 对外导入路径不变。
 */
export type BoardGestureState =
  | 'idle'
  | 'pendingTap'
  | 'panning'
  | 'gliding'
  | 'pinching'
  | 'brakeSwallow';

/** `[WXG-T-1148 S3]` 同一补间通道承载 focus/panorama/return/target；`'finale'` = `[WXG-T-1164]` 过关段1 复位补间（唯一允许在非 playing 相位推进的种类）。 */
export type CameraTweenKind = 'focus' | 'panorama' | 'return' | 'target' | 'finale' | null;

/** `gridLayoutFor` 返回的布局（与宿主 `BoardCameraHost.layout` 同源同型）。 */
export type BoardCameraLayout = ReturnType<typeof gridLayoutFor>;

/**
 * `[WXG-T-1148 S3]` 离屏箭头单遍搜索的输出槽（构造期一次性预分配）：
 * nav-search 只写槽，宿主据槽调用本地 `_armArrowAt` / `_hideOffscreenArrow`。
 */
export interface OffscreenArrowPick {
  /** 本帧判定：0 = 未重扫（缓存命中，槽无效）；1 = 收起；2 = 落位（row/col/colorIdx 有效）。 */
  mode: 0 | 1 | 2;
  row: number; col: number; colorIdx: number;
}

/**
 * 宿主只读输入面的结构化视图（宿主 `BoardCameraHost` 结构兼容直接传入；
 * ⛔ 子片不得反引宿主文件取类型，故在本文件按同一成员面声明）。
 */
export interface BoardCameraHostRef {
  readonly grid: BeadGrid;
  readonly playing: boolean;
  readonly layout: BoardCameraLayout;
  readonly reduceMotion: boolean;
  selectedColor(): number;
  selectedIdleFired(): boolean;
  idleHintCount(): number;
  idleHintPick(i: number): IdleHintPick;
  trayHoldingCount(): number;
  isAiming?(): boolean;
  trayTopY?(): number;
  isPowerupBusy?(): boolean;
  handleTap(x: number, y: number): void;
}

/** 相机 / 手势 / 补间 / 聚焦 / 滑杆 / 全景 / 导航缓存 / 调试累计的全部可变态（宿主 `_offscreenArrow*` 除外）。 */
export interface BoardCameraState {
  /** 相机（唯一真源；写入只经子片 / 宿主方法）。 */
  cam: BoardCamera;
  /** 捏合基线缓存（`createGesture` 预分配，逐帧复用）。 */
  gesture: Gesture;
  /** 屏幕→设计坐标 scratch（⛔ 不外泄；不复用宿主的 `_pointer`）。 */
  pt: { x: number; y: number };
  tapStart: { x: number; y: number };
  /** `[WXG-T-1148]` 手势唯一真源（取代旧三旗位组合；对外 getter 从本态推导）。 */
  state: BoardGestureState;
  /** `[WXG-T-1107]` 越阈首帧是否已把「按下 → 当前」累计位移补齐（`boardHeld` pan 分支）。 */
  panLatched: boolean;
  /** 手指落在 slider 轨道上 → 拖拽映射 x→zoom（吞掉棋盘 tap/pan/pinch）。 */
  zoomSliderDrag: boolean;
  /**
   * `[WXG-T-1148]` 惯性采样：最近 4 个固定步的 (dx, dy) / dt 环形缓存（预分配
   * Float64Array ⇒ 热路径零分配）。`panDx/panDy` = 当帧 `boardHeld` 写入、`step(dt)` 排空。
   */
  vRing: Float64Array;
  dtRing: Float64Array;
  vHead: number;
  vCount: number;
  panDx: number;
  panDy: number;
  /** Gliding 当前速度（设计 px/s，y 向下正 = 与 offsetY 同向）+ 抬手解算 scratch（⛔ 不外泄）。 */
  glideVx: number;
  glideVy: number;
  flickX: number;
  flickY: number;
  /** 双指中点 screen→design scratch。 */
  pinchMid: { x: number; y: number };
  /** `[WXG-T-1148 S2]` 低倍聚焦动画（相机态，独立于手势态）：`focusActive` 期间由 `step(dt)`
   * 逐帧 ease-out 从 `focusFrom` 插值到 `focusTo`；新按下/捏合 ⇒ 立即取目标（手势优先）。
   * 字段名保留兼容 S2 测试（宿主 `_focusActive` 代理面）。 */
  focusActive: boolean;
  focusT: number;
  focusDur: number;
  focusFrom: { zoom: number; ox: number; oy: number };
  focusTo: { zoom: number; ox: number; oy: number };
  /** `[WXG-T-1148 S3]` 补间种类（同一通道承载 focus/panorama/return/target/finale）。 */
  tweenKind: CameraTweenKind;
  /** `[WXG-T-1148 S3]` 全景导航态与返回记忆。 */
  panoramaMode: number;
  memoryActive: boolean;
  returnTtl: number;
  memory: { zoom: number; ox: number; oy: number };
  /** 箭头当前指向的格（`_armArrowAt` 宿主落位时写；`centerOffscreenTarget` 读）。 */
  targetRow: number; targetCol: number;
  /**
   * `[WXG-T-1396]` 导航输入标量脏键缓存（11 项标量 + 有效性位，热路径零分配）：
   * 棋盘版本 / 相机 / 选中色 / 托盘持豆 / 全景记忆 / 布局全等且无闲置提示 ⇒ O(1) 早退。
   */
  navValid: boolean;
  navGrid: BeadGrid | null;
  navGridVer: number;
  navZoom: number; navOx: number; navOy: number;
  navSel: number; navTrayHold: number; navMemory: boolean;
  navLayoutLeft: number; navLayoutTop: number; navLayoutPitch: number; navVisYMin: number;
  /** 调试专用逐帧累计（`debugGestureState` 读）：预分配常量字段，热路径零分配。 */
  dbgPan: { frames: number; dxSum: number; movedFrames: number };
  /** 离屏箭头输出槽（构造期预分配，⛔ 逐帧重建）。 */
  arrowPick: OffscreenArrowPick;
}

/** 构造期一次性创建（宿主字段初始化器调用；所有 scratch / 环 / 槽均在此预分配）。 */
export function createBoardCameraState(): BoardCameraState {
  return {
    cam: { ...IDENTITY_CAMERA },
    gesture: createGesture(),
    pt: { x: 0, y: 0 },
    tapStart: { x: 0, y: 0 },
    state: 'idle',
    panLatched: false,
    zoomSliderDrag: false,
    vRing: new Float64Array(8),
    dtRing: new Float64Array(4),
    vHead: 0,
    vCount: 0,
    panDx: 0,
    panDy: 0,
    glideVx: 0,
    glideVy: 0,
    flickX: 0,
    flickY: 0,
    pinchMid: { x: 0, y: 0 },
    focusActive: false,
    focusT: 0,
    focusDur: 0,
    focusFrom: { zoom: 1, ox: 0, oy: 0 },
    focusTo: { zoom: 1, ox: 0, oy: 0 },
    tweenKind: null,
    panoramaMode: 0,
    memoryActive: false,
    returnTtl: 0,
    memory: { zoom: 1, ox: 0, oy: 0 },
    targetRow: -1,
    targetCol: -1,
    navValid: false,
    navGrid: null,
    navGridVer: -1,
    navZoom: NaN,
    navOx: NaN,
    navOy: NaN,
    navSel: -999,
    navTrayHold: -1,
    navMemory: false,
    navLayoutLeft: NaN,
    navLayoutTop: NaN,
    navLayoutPitch: NaN,
    navVisYMin: NaN,
    dbgPan: { frames: 0, dxSum: 0, movedFrames: 0 },
    arrowPick: { mode: 0, row: -1, col: -1, colorIdx: -1 },
  };
}

/**
 * 跨切片 / 宿主回调（宿主构造期一次性装配；子片间互调一律经本接口，
 * ⛔ 不得直接 import 兄弟子片）。
 */
export interface BoardCameraOps {
  /** 宿主输入面（惰性读，换关 / 换 stage 后自动取新棋盘）。 */
  readonly host: BoardCameraHostRef;
  /** 宿主 `_changed`：layoutChanged + refreshNavigation。 */
  changed(): void;
  /** 宿主 `_hideOffscreenArrow`。 */
  hideArrow(): void;
  /** 宿主 `zoomHit`（控件条热区，与宿主公共签名同构）。 */
  zoomHit(x: number, y: number): 'reset' | 'fit' | 'track' | null;
  /** tween-ops：清在途 Gliding（⛔ 惯性滑行与补间/设倍双通道同帧写相机）。 */
  clearGlide(): void;
  /** tween-ops：聚焦/补间立即取目标（手势 / 控件优先）。 */
  snapFocus(): void;
  /** tween-ops：起低倍 tap 聚焦补间。 */
  startFocus(x: number, y: number): void;
}
