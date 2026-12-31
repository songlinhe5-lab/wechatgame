/**
 * F5c（WXG-T-1413）局内流程操作体：自宿主 `beads-game.ts` 逐行迁出方法体
 * （hint / 托管 / fail 弹窗 / 计量 / 托盘门控 / 命中 / 清色 / 结算元信息 /
 * `applySettingsAction` / `giveTrayBead` / `resetOnboarding`）。宿主只留转发。
 * 窄结构接口 `RunFlowOpsHost` ⇒ ⛔ 反引宿主（R-1）；直连 config/tuning 叶子。
 */
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../config/ad-placements.js';
// `[WXG-T-1222]` 包 3：fail 弹窗 Q 弹入场时长（与面板族同源）。
import { AUDIO_CLIP_DENIED } from '../../config/tuning/audio.js';
import { hitGridCell } from '../../config/tuning/board-camera.js';
import { TRAY_BASE_SLOTS, TRAY_COLS, trayLayout, trayPreviewFits } from '../../config/tuning/board-tray.js';
import { ASSIST_STOPPED_HINT, ASSIST_STOPPED_HINT_MS, ASSIST_TAKEOVER_HINT, ASSIST_TAKEOVER_HINT_MS, type PowerupType, type PowerupLevel } from '../../config/tuning/gameplay-powerups.js';
import { PANEL_IN_MS } from '../../config/tuning/menu-clear.js';
import { toastTtlMs } from '../../config/tuning/motion-feedback.js';
import type { PausePanelAction } from '../../systems/pause-panel.js';
import type { GameSettings } from './game-settings.js';
import type { BeadConservation } from './bead-conservation.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { BoardCameraController } from './board-camera-controller.js';
import type { ModalLifecycle, GameServices } from '@wxgame/framework';
import type { BeadGrid } from '../../entities/grid.js';
import type { BeadsEvents, ClearProgressiveMeta, ReplayCommandArgs, ReplayCommandType } from '../beads-game-types.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { RunStatePlay } from './run-state-play.js';
import type { RunStateProgress } from './run-state-progress.js';
import type { RunStateSession } from './run-state-session.js';

/** 宿主经结构满足的窄接口（成员真源在 `BeadsGame`，此处只声明读写点）。 */
export interface RunFlowOpsHost {
  readonly _play: RunStatePlay;
  readonly _progress: RunStateProgress;
  readonly _session: RunStateSession;
  readonly _settings: GameSettings;
  readonly _grid: BeadGrid;
  readonly _fx: FeedbackFx;
  readonly _board: BoardCameraController;
  readonly _conservation: BeadConservation;
  readonly _failModal: ModalLifecycle;
  _assist: 'off' | 'bot';
  /** `[WXG-T-1428]` Layer A 强引导是否启用（首免扩槽门用；直接 `new BeadsGame` 单测为假）。 */
  readonly _tutorialEnabled?: boolean;
  _placeStreak: number;
  _placeWindow: number;
  _services: GameServices | null;
  readonly tuning: { readonly width: number };
  _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _syncSnapshot(): void;
  _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void;
  _afterTrayInsert(): void;
  _handleToggleAssist(): void;
  _requestPause(intent: 'manual' | 'system'): void;
  setDebugInfo(on: boolean): void;
  setDebugGuides(on: boolean): void;
  setDebugPlaytest(on: boolean): void;
}

// ── 轻提示（原宿主 `_showHint` / `_clearHint`）───────────────────────────
export function showHint(g: RunFlowOpsHost, text: string, ttlMs = 0, tone: ToastTone = 'info'): void {
  // `[WXG-T-1424 · D3=A]` 缺省时长（0）改由字数 × tone 公式决定（显式传入仍以调用方为准）。
  const ttl = ttlMs > 0 ? ttlMs : toastTtlMs(text, tone);
  // `[WXG-T-1428]` 同文案同 tone 连发 ⇒ 原地刷新 TTL 续命（保留 elapsed，不重播进场）。
  if (g._play._powerupHint === text && g._play._hintTone === tone) {
    g._play._hintTtlMs = ttl;
    g._play._hintTotalMs = ttl;
    return;
  }
  g._play._powerupHint = text;
  g._play._hintTtlMs = ttl;
  g._play._hintTone = tone;
  g._play._hintElapsedMs = 0;
  g._play._hintTotalMs = ttl;
}

export function clearHint(g: RunFlowOpsHost): void {
  g._play._powerupHint = '';
  g._play._hintTtlMs = 0;
  g._play._hintTone = 'info';
  g._play._hintElapsedMs = 0;
  g._play._hintTotalMs = 0;
}

// ── 托管（EP15-S2 / [WXG-T-1248]）───────────────────────────────────────
/** 玩家接管（GDD §2.6 / bot §8-10）：托管中点击 ⇒ 关闭托管并吞掉该拍。 */
export function takeOverFromBot(g: RunFlowOpsHost): boolean {
  if (g._assist !== 'bot') return false;
  g._assist = 'off';
  // `[WXG-T-994]` ux §3.4/§5：接管 = 一次性文字轻提示（≤400ms），无音效、无震动。
  showHint(g, ASSIST_TAKEOVER_HINT, ASSIST_TAKEOVER_HINT_MS);
  return true;
}

/** EP15-S2：托管停机（卡死 / 触顶）⇒ 自动暂停，与齿轮走同一条暂停路径。 */
export function pauseForAssistStop(g: RunFlowOpsHost): void {
  // `[WXG-T-994]` GDD §2.4：停机必须「有轻提示」（同无效落点通道）。
  showHint(g, ASSIST_STOPPED_HINT, ASSIST_STOPPED_HINT_MS);
  g._requestPause('system');
}

// ── fail 弹窗 / 放弃确认（[WXG-T-1222] 包 3）────────────────────────────
/** Q 弹时钟起跳（`reduceMotion` ⇒ 时长 0 直通）；重入由 `ModalLifecycle.open` 兜底。 */
export function openFailModal(g: RunFlowOpsHost): void {
  g._failModal.open(g._settings.values.reduceMotion ? 0 : PANEL_IN_MS);
}

/** 放弃确认开合（开 ⇒ fail 时钟保活起跳；关 ⇒ 仅清标志）。 */
export function setFailConfirming(g: RunFlowOpsHost, yes: boolean): void {
  g._session._failConfirming = yes;
  if (yes) openFailModal(g);
  else g._session._confirmAction = 'menu';
}

// ── 计量与录制上报（EP15-S3）───────────────────────────────────────────
/** 计量包：透传 `ok`，为 true 时计一次有效动作（不改任何判定）。 */
export function countAction(g: RunFlowOpsHost, ok: boolean): boolean {
  if (ok) g._play._actionsPlaying++;
  return ok;
}

/** 录制上报：公开玩法命令**成功后**的单点透传（无钩子 = 零开销）。 */
export function reportCommand(g: RunFlowOpsHost, type: ReplayCommandType, args: ReplayCommandArgs): void {
  g._progress._onCommandApplied?.(type, args, g._play._playingMs);
}

export interface PowerupCommandMeta {
  readonly smart?: 1;
  readonly anchorRow?: number;
  readonly anchorCol?: number;
  readonly anchorSlot?: number;
}

/**
 * `[WXG-T-1358 · spec §2.3]` 道具命令上报：`effectiveLevel` 有值（显式 override 或玩家等级 > 1）
 * 时写 `level`（广告锁可辨）；`meta` 存在时补写智能锚点（零 spread，旧录像逐字节兼容）。
 */
export function reportPowerupCommand(
  g: RunFlowOpsHost,
  type: PowerupType,
  effectiveLevel?: PowerupLevel,
  meta?: PowerupCommandMeta,
): void {
  const args: Record<string, number | string> = { powerup: type };
  if (effectiveLevel !== undefined) args.level = effectiveLevel;
  if (meta) {
    if (meta.smart !== undefined) args.smart = meta.smart;
    if (meta.anchorRow !== undefined) args.anchorRow = meta.anchorRow;
    if (meta.anchorCol !== undefined) args.anchorCol = meta.anchorCol;
    if (meta.anchorSlot !== undefined) args.anchorSlot = meta.anchorSlot;
  }
  reportCommand(g, 'usePowerup', args);
}

// ── 调试入珠 / 引导重看 ────────────────────────────────────────────────
/**
 * Debug/dev hook: drop a specific colour into the tray (S4 path).
 *
 * ⛔ v2.0 供料关停后这是**唯一**还广播 `tray:spawned` 的入口（测试 / harness
 * 夹具专用，非玩法触发源；tray-spawner v2.0 §4 死路径保留口径）。
 * **v2.2 裁定①**：落位改走 `insertGrouped` 自动归类——夹具构造的托盘与玩法
 * 实况同一不变式（同色连续块紧凑排列），不会造出违反归类的测试态。
 */
export function giveTrayBead(g: RunFlowOpsHost, colorIdx: number): number {
  const slot = g._play._tray.insertGrouped(colorIdx);
  if (slot < 0) return -1;
  g._fx.shiftTrayFlightTargets(slot, 1);
  // [T-244 二十二批] 本钩子按定义就是「凭空造珠」⇒ 计入体检基准（_invExtra），
  // 否则夹具与 harness 控制台注入会造成假红。玩法命令里的凭空珠仍会报（它不走这里）。
  g._conservation.noteExtra(colorIdx);
  g._emit('tray:spawned', { slot, colorIdx });
  // `[WXG-T-1359 · spec §2.4]` 夹具/调试入珠同口径触发托盘类首次引导。
  g._afterTrayInsert();
  return slot;
}

/**
 * `[WXG-T-1153 · TODO-FLOW-06]` 重看首关软引导：清内存退场标记 + 自主计数，
 * 有档则落盘 `onboarded: false`；`save = null` 只清内存、零抛错。
 */
export function resetOnboarding(g: RunFlowOpsHost): void {
  g._progress._onboardDone = false;
  g._progress._onboardPlacedGroups = 0;
  g._progress._onboardPlacedBeads = 0;
  if (g._progress._save) {
    g._progress._save.patch({ onboarded: false });
    if (g._progress._save.save()) g._progress._onSaveWritten?.();
  }
  g._syncSnapshot();
}

// ── 托盘门控与命中（原宿主 hit-testing-tray 区）────────────────────────
/**
 * `[WXG-T-1291 · spec §3.1]` 托盘可扩槽**单源门控**（禅意锁 12 槽；无广告位时
 * 首档 12 → 24 限免可点）：视图 / 命中 / 快照 / HudRouter / ControlMap 一律走本式。
 */
export function trayCanExpand(g: RunFlowOpsHost): boolean {
  if (g._play._mode === 'zen' || !g._play._tray.canExpand) return false;
  if (g._session._debugPlaytest || isPlacementAdUsable(g._services, BEADS_AD_PLACEMENTS.trayExpand)) {
    return true;
  }
  // 无广告位：仅首档 12 → 24 保留限免入口；24 → 48 仍按广告位门控隐藏。
  return g._play._tray.capacity === TRAY_BASE_SLOTS;
}

/** 限免扩槽态（无广告位且处于首档 12 → 24）：`drawExpandButton` 据此换「限免」文案/▶ 图标。 */
export function trayExpandFree(g: RunFlowOpsHost): boolean {
  if (g._play._mode === 'zen' || !g._play._tray.canExpand || g._play._tray.capacity !== TRAY_BASE_SLOTS) {
    return false;
  }
  // `[WXG-T-1428 · spec §3.1]` 首次限免门：未用过首免时无视广告位直显「首次限免」。
  if (g._tutorialEnabled === true && !g._fx.tutorial.trayExpandFirstFreeUsed) return true;
  return !isPlacementAdUsable(g._services, BEADS_AD_PLACEMENTS.trayExpand);
}

/** `[WXG-T-1082]` 托盘**绘制行数**（含「预览虚线行」）—— 与 `drawTray` 同一口径。 */
export function trayDrawRows(g: RunFlowOpsHost): number {
  const unlocked = Math.ceil(g._play._tray.capacity / TRAY_COLS);
  return unlocked + (trayCanExpand(g) && trayPreviewFits(unlocked) ? 1 : 0);
}

/**
 * 最近网格格命中（原宿主 `_hitGridCell`；`[WXG-T-1087 · 用户 2026-11-26 令]`）：
 * 拦截范围按**控件实际遮挡的矩形**判（当前只拦「托盘面板矩形」），面板之外
 * （含左右空白）一律透传命中盘面格。委托 `tuning::hitGridCell` ⇒ 玩法与回归测试同源。
 */
export function hitGridCellAt(
  g: RunFlowOpsHost, x: number, y: number,
): { row: number; col: number } | null {
  const lay = trayLayout(trayDrawRows(g), g.tuning.width);
  if (
    x >= lay.panelX && x <= lay.panelX + lay.panelW &&
    y >= lay.panelBottom && y <= lay.panelBottom + lay.panelH
  ) {
    return null;
  }
  return hitGridCell(g._play._layout, g._board.camera.zoom, x, y);
}

// ── 连击 / 特效（原宿主 combo-solver-fx 区）────────────────────────────
/**
 * [WXG-T-1286 · 用户授权随迁] 排空连击表现池 + `[WXG-T-1291 · K-253 随迁]` 清零连击态；
 * 不动峰值 `_maxPlaceCombo` 与已到账加时账（⛔ 不改封箱夹具/期望 sha/kinds/total）。
 */
export function clearComboPresentations(g: RunFlowOpsHost): void {
  g._placeStreak = 0;
  g._placeWindow = 0;
  g._play._placeWindowMax = 0;
  g._play._retrieveExtendedSincePlace = false;
  g._play._placeTier = 0;
  g._fx.clearComboPresentations();
}

/** G7 轻压起播入口（`assets-spec §1.6.7`）：void（谜面外形格）/ 越界在此守卫；门内不放音。 */
export function armDeniedFx(g: RunFlowOpsHost, row: number, col: number): void {
  const cell = g._grid.cell(row, col);
  if (!cell || cell.void) return; // §1.6.7 非触发集：越界 / `.` 外形格
  if (g._fx.armDenied(row, col)) g._sfx(AUDIO_CLIP_DENIED);
}

/**
 * [T-244 十六批] 某色的**全部珠子各归其位** ⇒ 发一条单色齐备提示（十八批 = 三档
 * 同一时机、同一参与集，只换渲染通道）。判据（单向即充分）：每个**底色为 C** 的
 * 可填格都已填着 C 珠（关卡不变式 `validateBeadsLevel` 静态校验 ⇒ 充分性）。
 * 触发点 = `bead:placed`（放置是全库唯一让某色「由缺变齐」的边）。代价 O(rows×cols)
 * 落在输入路径（非每帧热路径），单循环零分配；单调性 ⇒ 每色至多触发一次。
 * ⛔ 全盘达成时不臂（那一帧 `level-clear` 的 G4 全场波浪已在放，同格同帧互覆）。
 */
export function maybeColorCue(g: RunFlowOpsHost, colorIdx: number, row: number, col: number): void {
  if (colorIdx <= 0 || g._grid.isComplete()) return;
  const grid = g._grid;
  for (let i = 0; i < grid.rows; i++) {
    for (let j = 0; j < grid.cols; j++) {
      const cell = grid.cell(i, j);
      if (!cell || cell.void || cell.colorIdx !== colorIdx) continue;
      if (cell.state !== 'filled' || cell.beadColorIdx !== colorIdx) return; // 本格还缺 ⇒ 未齐
    }
  }
  // `[WXG-T-1317]` 清色奖秒（普通公式腿与 Boss 恒 8s）已删除 ⇒ 清齐仅保留视觉锁色表达；
  // 加时唯一来源 = 心流 combo 高阶奖励（见 `_armPlaceActionBeat`）。
  g._fx.markColorAligned(colorIdx);
  // `[T-Fix-03 · spec §3.5]` 同帧挂单色齐备深红烫环（代表格 = 本次落子格；坐标无效 ⇒
  // `FeedbackFx` 不起播）。全盘收官已在上方 `isComplete()` 早退 ⇒ 不与其他全场语言叠加。
  g._fx.armColorCompleteRing(row, col, colorIdx);
}

// ── 结算渐进元信息（[WXG-T-1360]）──────────────────────────────────────
/** 写入结算渐进扩展（学徒文案 / 下关预告 / 两枚快捷钮显隐）；仅壳层 progressive 时调用。 */
export function setClearProgressiveMeta(g: RunFlowOpsHost, meta: ClearProgressiveMeta): void {
  g._session._clearApprenticeUnlockLine = meta.apprenticeUnlockLine;
  g._session._clearNextTeaserLine = meta.nextTeaserLine;
  g._session._clearSkinsShortcutVisible = meta.skinsShortcutVisible === true;
  g._session._clearPostcardShareVisible = meta.postcardShareVisible === true;
}

// ── 设置动作分派（原宿主 applySettingsAction；无 cycle-* 静态门串，可迁）──
/**
 * 主菜单设置 overlay 复用 S9 开关（ux-spec v1.7 §2）：只受理 `toggle-*` 动作，
 * 相位无关，与暂停面板共用同一批 setter ⇒ 两入口状态恒一致。非 toggle 零作用。
 */
export function applySettingsAction(g: RunFlowOpsHost, action: PausePanelAction): void {
  switch (action) {
    case 'toggle-debug-info':
      g.setDebugInfo(!g._settings.values.debugInfo);
      return;
    case 'toggle-debug-guides':
      g.setDebugGuides(!g._settings.values.debugGuides);
      return;
    case 'toggle-debug-playtest':
      g.setDebugPlaytest(!g._session._debugPlaytest);
      return;
    case 'toggle-assist':
      // EP15-S2：托管开关（`[WXG-T-1248]` 起 = 广告门统一入口 `_handleToggleAssist`，
      // 与暂停面板活路由同腿；未注入句柄的独立实例保留免费开关兼容档）。
      g._handleToggleAssist();
      return;
    default:
      g._settings.apply(action);
      return;
  }
}
