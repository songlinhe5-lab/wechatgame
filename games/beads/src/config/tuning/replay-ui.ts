/**
 * EP15-S4 · 回放页 / 托管徽标几何（`ux/bot-replay-spec.md` §3.2 / §3.3 / §3.4）。
 *
 * ⚠️ 本文件是**呈现几何**，不进 `systems-index §3`；数值逐字取自 UX 规格表。
 * y 轴向上（设计空间 750×1334）。
 *
 * `[WXG-T-1342]` 方案 A：`replayChromeLayout()` 为绘制（`view/replay-page.ts`）与命中
 * （`systems/replay-transport.ts`）的唯一几何真源，按 `hudDy/safeTop/capsuleBottom/safeBottom`
 * 动态适配长屏与安全区；顶部对齐 `drawHud` 的 `gearCx/gearCy` 与 `hudTimerCy` 规则。
 */

import { DESIGN_H, MENU_TOPBAR_X, SAFE_BOTTOM_H, TRAY_BAND } from './layout.js';
import { TOUCH_MIN } from './board.js';
import { MENU_PLACEMENT, TIMER_CAPSULE } from './menu.js';

export interface ReplayRect {
  readonly x: number;
  readonly bottom: number;
  readonly w: number;
  readonly h: number;
}

const rect = (x: number, bottom: number, w: number, h: number): ReplayRect => ({ x, bottom, w, h });

/** `[WXG-T-1342]` 安全区/长屏动态指标（取自影子快照，与 `drawHud` 同口径）。 */
export interface ReplaySafeMetrics {
  readonly hudDy: number;
  readonly safeTop: number;
  readonly capsuleBottom: number;
  readonly safeBottom: number;
}

/** `[WXG-T-1342]` 回放页 chrome 动态布局（单源：绘制与命中同引用）。 */
export interface ReplayChromeLayout {
  readonly exitRect: ReplayRect;
  readonly statusCy: number;
  readonly levelInfoY: number;
  readonly playRect: ReplayRect;
  readonly speedRect: ReplayRect;
  readonly progressHit: ReplayRect;
  readonly progressTrack: ReplayRect;
  readonly timeLabelY: number;
}

/** 顶部/底部 chrome 基准几何（设计 px；与旧版面 x 槽位一致）。 */
const EXIT_SIZE = TOUCH_MIN;
const PLAY_X = 40;
const PLAY_BASE_BOTTOM = 76;
const PLAY_SIZE = 96;
const PROGRESS_X = 160;
const PROGRESS_W = 424;
const PROGRESS_BASE_BOTTOM = 80;
const PROGRESS_H = 88;
const TRACK_BASE_BOTTOM = 120;
const TRACK_H = 8;
const SPEED_X = 600;
const SPEED_W = 112;
const SPEED_BASE_BOTTOM = 80;
const SPEED_H = 88;
const TIME_LABEL_BASE_Y = 96;
const LEVEL_INFO_GAP = 22;

const finiteOrZero = (v: number | undefined): number => (v !== undefined && Number.isFinite(v) ? v : 0);

/** 单条目缓存：同一组安全区指标重复调用零分配（热路径友好）。 */
let _cachedLayout: ReplayChromeLayout | null = null;
let _cachedHudDy = NaN;
let _cachedSafeTop = NaN;
let _cachedCapsuleBottom = NaN;
let _cachedSafeBottom = NaN;

/**
 * `[WXG-T-1342]` 回放页 chrome 动态布局（唯一几何真源）。
 *
 * - 顶部：退出钮中心对齐 `drawHud` 的 `gearCx/gearCy`；状态牌中心对齐 `hudTimerCy`；
 *   关标在状态牌正下方 22px（与 `drawHud` 关标同公式）。
 * - 底部：锚 `POWERUP_BAND`，底缘避开 `Math.max(SAFE_BOTTOM_H, safeBottom)`；`safeBottom > 0`
 *   按 `safeBottom + 8` 抬起，否则落回 `SAFE_BOTTOM_H` 档；传输带顶缘不压 `TRAY_BAND.yMin`。
 */
export function replayChromeLayout(m?: ReplaySafeMetrics): ReplayChromeLayout {
  const hudDy = finiteOrZero(m?.hudDy);
  const safeTop = finiteOrZero(m?.safeTop);
  const capsuleBottom = finiteOrZero(m?.capsuleBottom);
  const safeBottom = finiteOrZero(m?.safeBottom);
  if (
    _cachedLayout !== null &&
    _cachedHudDy === hudDy &&
    _cachedSafeTop === safeTop &&
    _cachedCapsuleBottom === capsuleBottom &&
    _cachedSafeBottom === safeBottom
  ) {
    return _cachedLayout;
  }

  // 顶部：与 `drawHud` / `hudTimerCy` 逐字同式。
  const gearCx = MENU_TOPBAR_X.settings + TOUCH_MIN / 2;
  const gearCy = DESIGN_H + hudDy - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
  const statusCy = safeTop > 0 || capsuleBottom > 0
    ? DESIGN_H + hudDy + capsuleBottom - (safeTop > 0 ? safeTop : 0) - MENU_PLACEMENT.safeGap - TIMER_CAPSULE.h / 2
    : gearCy;
  const exitRect = rect(gearCx - EXIT_SIZE / 2, gearCy - EXIT_SIZE / 2, EXIT_SIZE, EXIT_SIZE);
  const levelInfoY = statusCy - TIMER_CAPSULE.h / 2 - LEVEL_INFO_GAP;

  // 底部：底缘避开底部安全区（safeBottom > 0 时按 safeBottom + 8 抬起），顶缘不压托盘带。
  const bandFloor = safeBottom > 0 ? Math.max(SAFE_BOTTOM_H, safeBottom + 8) : SAFE_BOTTOM_H;
  const maxLift = TRAY_BAND.yMin - (PLAY_BASE_BOTTOM + PLAY_SIZE);
  const lift = Math.max(0, Math.min(bandFloor - SAFE_BOTTOM_H, maxLift));

  const layout: ReplayChromeLayout = {
    exitRect,
    statusCy,
    levelInfoY,
    playRect: rect(PLAY_X, PLAY_BASE_BOTTOM + lift, PLAY_SIZE, PLAY_SIZE),
    speedRect: rect(SPEED_X, SPEED_BASE_BOTTOM + lift, SPEED_W, SPEED_H),
    progressHit: rect(PROGRESS_X, PROGRESS_BASE_BOTTOM + lift, PROGRESS_W, PROGRESS_H),
    progressTrack: rect(PROGRESS_X, TRACK_BASE_BOTTOM + lift, PROGRESS_W, TRACK_H),
    timeLabelY: TIME_LABEL_BASE_Y + lift,
  };
  _cachedLayout = layout;
  _cachedHudDy = hudDy;
  _cachedSafeTop = safeTop;
  _cachedCapsuleBottom = capsuleBottom;
  _cachedSafeBottom = safeBottom;
  return layout;
}

/** 左上退出钮（88×88，居中对齐 `drawHud` 齿轮位）。 */
export const REPLAY_EXIT_RECT: ReplayRect = replayChromeLayout().exitRect;
/** 播放/暂停 96×96。 */
export const REPLAY_PLAY_RECT: ReplayRect = replayChromeLayout().playRect;
/** 倍速钮 112×88。 */
export const REPLAY_SPEED_RECT: ReplayRect = replayChromeLayout().speedRect;
/** 进度条热区（88 高，点击/拖动定位）。 */
export const REPLAY_PROGRESS_HIT: ReplayRect = replayChromeLayout().progressHit;
/** 进度条视觉细条 8px。 */
export const REPLAY_PROGRESS_TRACK: ReplayRect = replayChromeLayout().progressTrack;

/** 结束条 560×240，x∈[95,655]、y∈[420,660]。 */
export const REPLAY_END_PANEL = rect(95, 420, 560, 240);
export const REPLAY_END_PRIMARY = rect(143, 470, 220, 92);
export const REPLAY_END_SECONDARY = rect(387, 470, 220, 92);

/** `[WXG-T-1424 · #17]` 托管徽标 180×56，x∈[285,465]、y∈[1150,1206]（9-slice 专属底图 ≥28px 字最小内容框；非按钮、零热区）。 */
export const ASSIST_BADGE = rect(285, 1150, 180, 56);

/**
 * `[WXG-T-996]` seek 提交后的静态提示「定位中…」停留时长（`ux §5` 原 `[TODO]`）。
 * **工程保守值 250ms**：与「反馈 ≤400ms」红线同档；真机实测 seek 耗时后再回填。
 * ⚠ 本仓 seek 为同步「从头重演到目标 step」，无法在阻塞期间出帧 ⇒ 提示改为**定长可见**
 * （seek 立即生效，提示覆盖 250ms 窗口；真机若 seek 明显更久，再改分段重演）。
 */
export const REPLAY_SEEK_HINT_MS = 250;

/** `[WXG-T-996]` 回放页转场位移（`ux §5`：进入上移 / 退出下移 12px；时长复用 200/150）。 */
export const REPLAY_FX_SHIFT = 12;
