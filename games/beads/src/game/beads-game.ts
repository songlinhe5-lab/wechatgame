/**
 * BeadsGame — the authoritative gameplay state (NOT a framework `Game` any
 * more: since WXG-T-420 T9 the render leg belongs to the shell + assembly
 * layer, so `BeadsShell` is the one that satisfies the framework contract).
 *
 * Architecture in one paragraph: the class owns the *authoritative state*
 * (pattern grid, tray, countdown, sprint tracker, phase
 * machine). Systems (`placement` / `timer` / `sprint`) are pure
 * mechanics that return outcomes; this class applies them and broadcasts the
 * registered events. Subscriptions live in `_subscribe()`, unwound in
 * `dispose()`. WXG-T-420 T9: reading `snapshot` only projects state into the
 * flat read-model — this class no longer draws anything (the `buildBeadsView`
 * binding lives in the assembly layer `ui/play-binding.ts`), which makes
 * "UI holds no game state" true by construction **and** lets Node run gameplay
 * tests without loading the view layer.
 *
 * Freeze discipline (ADR-0007): the state machine is the single arbiter —
 * PAUSED simply stops calling timer/combo-window ticks. The
 * `game:paused` / `game:resumed` events are notifications only.
 *
 * ⛔ Feed (S4 spawner): dead since v2.0 (WXG-T-136, 定时供料关停·案 A) —
 * misplaced beads are the ONLY supply and the tray is a pure buffer
 * (tray-spawner v2.0). The `Spawner` instance survives as a documented dead
 * path (snapshot fields / reset list / zero-cost revival); the main loop no
 * longer ticks it, so `tray:spawned` / `tray:full` are never emitted.
 *
 * ── 模块地图（拆分后的协作类，均在 `beads-game/` 下；BeadsGame 为编排者）──
 *  - `bead-conservation.ts`     珠色守恒哨兵（只报告，不回滚）。
 *  - `game-settings.ts`         设置值 / 音频通道 / 设置动作（持久化一次写入）。
 *  - `board-camera-controller.ts` 棋盘相机、缩放、手势与棋盘 tap 的计量入口。
 *  - `feedback-fx.ts`           反馈特效时钟（连击 / 脉冲 / 抬起 / 各反馈计时）。
 *  - `crash-snapshot-io.ts`     D-03 崩溃快照的写入 / 清档 / 恢复与校验。
 *  - `input-router.ts`          输入协议：每帧读输入、抬起提交门、计量。
 *  - `hud-router.ts`            PLAYING 界面控件分派（缩放 / 齿轮 / 道具卡 / 展开）。
 *  - `panel-router.ts`          面板相位分派（PAUSED / LEVEL_CLEAR / FINISH / GAME_OVER）。
 *  - `board-tap-router.ts`      托盘 / 网格点击分派（选取 / 取回 / 归位 / 直填）。
 *  - `control-map.ts`           控件映射（按下腿命中 / 按下态 / 面板选项，只读）。
 *  - `hit-test.ts`              无状态命中几何（齿轮 / 道具卡 / 展开 / 托盘槽）。
 *  - `effects-dispatch.ts`      效果派发：音频订阅 / 触觉映射 / 广告点火 / 分享透传（无状态）。
 *  - `snapshot-projection.ts`   快照投影：权威态 → `BeadsSnapshot` 原地写回（无状态，`_syncSnapshot` 逐帧委派）。
 *  - `menu-projection.ts`       菜单快照投影（只读投影，无状态）。
 *  - `solver-fx-queue.ts`       解环器表现队列（G2′ 起播 / 逐帧推进 / 落座格登记）。
 *  - `powerup-coordinator.ts`   道具与解环器协调（老三件 + 定格沙漏的双腿闸门 / S6 输入装配 / 相 B 归位）。
 *  - `run-flow-coordinator.ts`  局内流程动作域（开局 / 重开 / 复活 / 加心 / 翻倍 / 跳关 / 托管闸门）。
 *  - `panels-rank-ad-coordinator.ts`  面板·好友榜·广告发奖与调试装扮 API 域。
 *  - `board-interaction-coordinator.ts` 棋盘 / 托盘交互与落子结算域（选珠 / 取回 / 归位 / 直填 / 智能连选 / 寻珠 / 阶段与引导退场）。
 *  - `step-hint-coordinator.ts`    逐帧步进与提示域（PLAYING 心跳 / 闲置提示 / 错盲计数 / 布局折叠 / tap 总线）。
 *  - `state-machine-builder.ts`    相位状态机构建（Wave C5-R2c；`buildBeadsStateMachine(host)`）。
 *  - `boot-setup-coordinator.ts`   启动订阅与关卡装配域（BOOT 路由 / 订阅 / 复位 / 装配 / 连击动作拍）。
 *  - `lifecycle-debug-coordinator.ts` 生命周期与调试域（init / update / 采样 / 调试投影 / 前后台 / dispose）。
 *  - `progression-guide-coordinator.ts` 进度与引导域（云合并注水 / 心流注入 / 局内引导门 / 试用珠面）。
 *  - `wiring/`                   构造装配体（WXG-T-1408 F5a：7 个装配器 + 各自窄宿主接口，⛔ 反引宿主）。
 *  投影之外另有**组装层** `../ui/play-binding.ts`（WXG-T-420 T9）：快照 → `buildBeadsView` 的
 *  绑定在此，`game/` 不再运行时引 `view/`。留在本类：落子持久化（`_persistProgress`）、
 *  命中几何与组合派发、身份账镜像注水（`_hydrateLedgerMirrors`，静态门约束）。
 */

import {
  ModalLifecycle,
  SaveManager,
  StateMachine,
  type AudioVoices,
  type DrawCostReading,
  type GameServices,
  type OpenDataAuthProvider,
  type OpenDataProvider,
  type RankBoard,
} from '@wxgame/framework';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../config/ad-placements.js';
// `[WXG-T-1222]` 包 3：fail / 购买确认弹窗 Q 弹入场时长（与面板族同源）。
import { AUDIO_CLIP_DENIED, AUDIO_CLIP_UI_TAP } from '../config/tuning/audio.js';
import type { BeadSizeKind } from '../config/tuning/bead-style.js';
import { gridLayoutFor, hitGridCell, type GridLayout } from '../config/tuning/board-camera.js';
import { TRAY_BASE_SLOTS, TRAY_COLS, trayLayout, trayPreviewFits } from '../config/tuning/board-tray.js';
import { ASSIST_STOPPED_HINT, ASSIST_STOPPED_HINT_MS, ASSIST_TAKEOVER_HINT, ASSIST_TAKEOVER_HINT_MS, type AllPowerupType, type PowerupLevel, type PowerupType } from '../config/tuning/gameplay-powerups.js';
import { DEFAULT_TUNING, validatedSprintTime, type BeadsTuning } from '../config/tuning/gameplay-scoring.js';
import { ASSIST_AD_DAILY_LIMIT } from '../config/tuning/gameplay-timer.js';
import { DESIGN_W, liveDesignHeight } from '../config/tuning/layout.js';
import { PANEL_IN_MS } from '../config/tuning/menu-clear.js';
import { IDLE_HINT_DELAY_MS } from '../config/tuning/motion-hint.js';


import { BEADS_AUDIO_VOICES } from '../config/audio-voices.js';

import { LEVELS, levelIdentityKeys, validateBeadsLevel, type BeadsLevelRaw } from '../config/levels.js';

import { BeadGrid } from '../entities/grid.js';
import { Tray } from '../entities/tray.js';
import {
  PowerupSystem,
  type PowerupInputs,
} from '../systems/powerups.js';
import { defaultPowerupLevels, type PowerupLevels } from '../systems/powerup-upgrade.js';

import { FinishPanel, } from '../systems/finish-panel.js';
import { SprintSettlePanel, } from '../systems/sprint-settle.js';
import { type ComboVfxKind } from '../systems/combo-vfx.js';
import { ClearPanel, type ArtisanOrderKind, type ClearPanelOptions } from '../systems/clear-panel.js';
import type { IdleHintPick, LocateTarget } from '../systems/idle-hint.js';
import { DEFAULT_RUN_FLOW_MODIFIERS, type RunFlowModifiers } from '../systems/flow-modifiers.js';
import { type ApprenticeRank } from '../systems/apprentice-track.js';
import { InRunGuideGate, type InRunGuideName } from '../systems/progressive-unlock.js';
import { Spawner } from '../systems/spawner.js';
import { GameTimer } from '../systems/timer.js';
import { SprintTracker } from '../systems/sprint.js';
import { PausePanel, type PausePanelAction } from '../systems/pause-panel.js';
import {
    RankPanel,
    type RankPanelAction,
    type RankPanelView,
} from '../systems/rank-panel.js';
import { createSnapshot, type BeadsPhase, type BeadsSnapshot, type ColorCueMode, type GameMode } from './state.js';
import { SAVE_KEY, collapseStars, flattenStars, type BeadsSave, type FirstClearRecord } from './save-schema.js';
import type { BeadsPalette } from '../view/palette.js'; // WXG-T-420 T9：只取类型作字段面，渲染绑定已上移
 // `[WXG-T-1116/1119]` 面板与 chip 命中（与绘制同源；T9 门 ⇒ 不经 view）
 // `[WXG-T-1120]` 覆层数值降频周期
 // `[WXG-T-1119]` 归因位（视图只读同一张表）
// **EP12-S8**：整套皮肤的注册真源（注册序即循环序；`DEFAULT_SKIN_ID` = 默认肤，⛔ 不另写字面量）。
import { DEFAULT_SKIN, DEFAULT_SKIN_ID, skinById } from '../config/skins/registry.js';
 // `[WXG-T-1191]` 试用珠面合法性校验（同 normalizeSettings 门）
import type { UiDebugState, UiToastState } from '../ui/ui-host.js';
import type { ToastTone } from '../view/toast-view.js';
import type { BeadsEvents, BeadsGameOptions, ClearProgressiveMeta, ReplayCommandArgs, ReplayCommandType } from './beads-game-types.js';
import type { ClearCoinGrant } from './meta-state.js';
import { BeadConservation } from './beads-game/bead-conservation.js';
import { GameSettings } from './beads-game/game-settings.js';
import { BoardCameraController } from './beads-game/board-camera-controller.js';
import { MIN_VISIBLE_CELLS } from '../systems/board-camera.js';
import { FeedbackFx } from './beads-game/feedback-fx.js';
import { CrashSnapshotIO } from './beads-game/crash-snapshot-io.js';
import type { CrashSnapshot } from './crash-snapshot.js';
import { InputRouter } from './beads-game/input-router.js';
import { PanelRouter } from './beads-game/panel-router.js';
import { HudRouter } from './beads-game/hud-router.js';
import { BoardTapRouter, type BoardAnchor } from './beads-game/board-tap-router.js';
import { ControlMap } from './beads-game/control-map.js';
import { SolverFxController } from './beads-game/solver-fx-queue.js';
import { PowerupCoordinator } from './beads-game/powerup-coordinator.js';
import { BootSetupCoordinator } from './beads-game/boot-setup-coordinator.js';
import { LifecycleDebugCoordinator } from './beads-game/lifecycle-debug-coordinator.js';
import { ProgressionGuideCoordinator } from './beads-game/progression-guide-coordinator.js';
import { buildBeadsStateMachine, type StateMachineBuilderHost } from './beads-game/state-machine-builder.js';
import { RunFlowCoordinator } from './beads-game/run-flow-coordinator.js';
import { PanelsRankAdCoordinator, type AdFlowKind } from './beads-game/panels-rank-ad-coordinator.js';
import { BoardInteractionCoordinator } from './beads-game/board-interaction-coordinator.js';
import { StepHintCoordinator } from './beads-game/step-hint-coordinator.js';

// #region module-types-constants 模块级类型与常量
/**
 * `[WXG-T-1360]` 渐进结算选项扩展：在 `ControlMap.clearPanelOptions()` 冻结表之上叠加
 * `showSkinsShortcut` / `showPostcardShare`（缓存按基选项引用 + 2 bit 掩码懒建 ⇒ 热路径零分配）。
 * ⛔ 不改 `control-map.ts`（白名单外）：仅于本文件内以子类覆盖公开方法。
 */
class ProgressiveControlMap extends ControlMap {
  private readonly _getSkins: () => boolean;
  private readonly _getPostcard: () => boolean;
  private readonly _cache = new Map<ClearPanelOptions, (ClearPanelOptions | undefined)[]>();

  constructor(
    host: ConstructorParameters<typeof ControlMap>[0],
    getSkins: () => boolean,
    getPostcard: () => boolean,
  ) {
    super(host);
    this._getSkins = getSkins;
    this._getPostcard = getPostcard;
  }

  override clearPanelOptions(): ClearPanelOptions {
    const base = super.clearPanelOptions();
    const mask = (this._getSkins() ? 1 : 0) | (this._getPostcard() ? 2 : 0);
    if (mask === 0) return base;
    let slots = this._cache.get(base);
    if (slots === undefined) {
      slots = [undefined, undefined, undefined, undefined];
      this._cache.set(base, slots);
    }
    let merged = slots[mask];
    if (merged === undefined) {
      merged = Object.freeze({
        lastLevel: base.lastLevel,
        showReplay: base.showReplay,
        mode: base.mode,
        showDoubleCoins: base.showDoubleCoins,
        showSkinsShortcut: (mask & 1) !== 0,
        showPostcardShare: (mask & 2) !== 0,
      });
      slots[mask] = merged;
    }
    return merged;
  }
}
import { hapticKindForMaterial } from './beads-game/effects-dispatch.js';
import { projectSnapshot, type SnapshotSource } from './beads-game/snapshot-projection.js';
import { buildRankPanelOptions, buildSnapshotSource, type RankSnapshotWiringTarget } from './beads-game/wiring/rank-snapshot-wiring.js';
import { buildSolverFxHost, buildGameSettingsHost, buildFeedbackFxHost, buildBoardCameraHost, buildHudRouterHost, buildBoardTapRouterHost, buildControlMapHost, buildPanelRouterHost, type CoreSystemsWiringTarget } from './beads-game/wiring/core-systems-wiring.js';
import { buildInputRouterHost, buildBeadConservationHost, buildPowerupCoordinatorHost, buildCrashSnapshotHost, type InputPowerupCrashWiringTarget } from './beads-game/wiring/input-powerup-crash-wiring.js';
import { buildRunFlowHost, buildPanelsRankAdHost, type FlowPanelsWiringTarget } from './beads-game/wiring/flow-panels-hosts.js';
import { buildBoardInteractionHost, buildStepHintHost, type BoardStepWiringTarget } from './beads-game/wiring/board-step-hosts.js';
import { buildStateMachineHost, buildBootSetupHost, type BootStateWiringTarget } from './beads-game/wiring/boot-state-hosts.js';
import { buildLifecycleHost, buildProgressionHost, type LifecycleProgressionWiringTarget } from './beads-game/wiring/lifecycle-progression-hosts.js';
type BeadsGameWiring = RankSnapshotWiringTarget & CoreSystemsWiringTarget & InputPowerupCrashWiringTarget & FlowPanelsWiringTarget & BoardStepWiringTarget & BootStateWiringTarget & LifecycleProgressionWiringTarget;

/**
 * 公共契约类型（事件表 `BeadsEvents` + 构造选项 `BeadsGameOptions`）已抽至
 * `./beads-game-types.ts`；此处再导出，保持既有导入路径（`beads-shell.ts` 等）不变。
 */
export type { BeadsEvents, BeadsGameOptions };

// **EP12-S9**：未注册 skin 引用的一次性告警门（判例 = `palette.ts` 的 B2 兜底告警族：
// 布尔门先行 ⇒ 命中路径零分配，且不逐条刷噪声）。测试可经 `resetSkinImportWarnings` 复位。
let warnedUnregisteredSkin = false;
function warnUnregisteredSkin(id: string): void {
  if (warnedUnregisteredSkin) return;
  warnedUnregisteredSkin = true;
  console.warn(
    `[beads] importLevel: levelDraft.skin "${id}" 未在皮肤注册表内 ⇒ 不采信（K-064），回落默认肤 ${DEFAULT_SKIN_ID}；本条仅告警一次`,
  );
}
/** **测试专用**：复位皮肤导入一次性告警门（生产不调）。 */
export function resetSkinImportWarnings(): void {
  warnedUnregisteredSkin = false;
}

/** 结算面板选项两档常量（命中/按下态每帧查表 ⇒ ⛔ 不逐次造对象）。 */

/** Σ 各关历史最佳（一期总榜 KV 的唯一来源；未知关 = 0）。 */
function settleTotalOf(best: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const key in best) {
    if (Object.prototype.hasOwnProperty.call(best, key)) total += best[key] ?? 0;
  }
  return total;
}

/**
 * `[WXG-T-1248]` 托管激励日限句柄（壳层把 `MetaState` 的日计数桥接进来）。
 * `getAdsLeft` 供快照投影与门控读余量；`consumeAd` 领奖后扣 1 次（日限竞态耗尽 ⇒ false）。
 */
export interface AssistAdHandlers {
  readonly getAdsLeft: () => number;
  readonly consumeAd: () => boolean;
}
// #endregion

// #region class-fields BeadsGame 字段声明
/** 权威玩法态（WXG-T-420 T9：不再 `implements Game` —— 去掉了 `buildRenderModel` 这条腿， */
export class BeadsGame {
  readonly id = 'beads';
  readonly tuning: BeadsTuning;
  /** UI 令牌实例（渲染链唯一消费面：`buildBeadsView` 逐参传递，下游零改动）。 */
  palette: BeadsPalette;
  /** clip → 合成配方（数值全为**工程占位**，见 `config/audio-voices.ts` 头注）。 */
  readonly audioVoices: AudioVoices = BEADS_AUDIO_VOICES;

  private _levels: readonly BeadsLevelRaw[];
  private readonly _saveKey: string;
  /** 测试专用开关：见 {@link BeadsGameOptions.noBootAssembly}。 */
  private readonly _noBootAssembly: boolean;
  private readonly _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  private readonly _bootSetup: BootSetupCoordinator;
  private readonly _lifecycle: LifecycleDebugCoordinator;
  private readonly _progression: ProgressionGuideCoordinator;
  private readonly _snapshot: BeadsSnapshot;
  /** 快照投影的读访问宿主（WXG-T-420 T6）：构造期一次性装配的 getter 对象，逐帧交 */
  private readonly _snapshotSource: SnapshotSource;
  private readonly _tray = new Tray();
  /** ⛔ 供料死路径（v2.0 定时供料关停，WXG-T-136）：主循环不再 tick 供料（错位珠是 */
  private readonly _spawner = new Spawner(4.0);
  private readonly _timer = new GameTimer(300);
  /** `[WXG-T-1081]` 计时起跑闸：**首次有效选中/放置之前不计时**（用户 2026-11-25 令 */
  private _clockArmed = false;
  /** `[WXG-T-1081]` 见 {@link BeadsGameOptions.armClockOnStart}（测试专用，生产恒 false）。 */
  private readonly _armClockOnStart: boolean = false;
  private readonly _sprint = new SprintTracker();
  /** S9 pause panel: geometry + hit testing only; never gameplay state. */
  private readonly _panel = new PausePanel();
  /** S6 道具系统（`powerups.md`）。持有**只读镜像**与三计数；清槽仍由 `_tray` */
  private readonly _powerups = new PowerupSystem();
  /** 轻提示通道（`§2.6` 占位 / EP15 §8-10 托管接管・停机同通道）：成功使用 / 换关即清。 */
  private _powerupHint = '';
  private _hintTtlMs = 0;
  private _hintTone: ToastTone = 'info';
  private _hintElapsedMs = 0;
  private _hintTotalMs = 0;
  /** 待确认的豆子购买（`ux-spec §3.7`，§3.6 v1.80 出口）：非 null ⇒ 确认弹窗打开， */
  private _pendingBuy: AllPowerupType | null = null;
  /** `[WXG-T-1222]` 包 3：购买确认弹窗 Q 弹动效时钟（开 `_pendingBuy` 时 open、 */
  private readonly _buyConfirmModal = new ModalLifecycle();
  /** S7 结算·过关面板（WXG-T-063）。`LEVEL_CLEAR` 由它**等按钮**推进 */
  private readonly _clearPanel = new ClearPanel();
  /** 本关结算分（C7，局内不显示；面板与测试读它）。 */
  private _lastSettleScore = 0;
  /** `[WXG-T-1291 · spec §3.4]` 本次结算是否刷新本关纪录（首通有分亦标新纪录）。 */
  private _clearIsNewBest = false;
  /** `[WXG-T-1291 · spec §3.4]` 结算对比前本关最高分快照（诊断/测试读）。 */
  private _clearScorePrevBest = 0;
  /** `[WXG-T-1291 · spec §3.4]` 本局「难度 × 选档」综合倍率（结算副行展示）。 */
  private _clearDifficultyMul = 1;
  /** `[WXG-T-1291 · spec §3.4]` 结算面板打开后经过 ms（滚动 / 星屑驱动；换关清零）。 */
  private _clearPanelAgeMs = 0;
  /** 已触发过入场音效的星数（每星一次，ux-spec §5）。 */
  private _clearStarsAnnounced = 0;
  /** S7 通关画面（FINISH，WXG-T-066）：`ux-spec §3.6` 全屏庆祝 + 星级总览 + 双钮 */
  private readonly _finishPanel = new FinishPanel();
  /** 每关**历史最好**星级（`0` = 未通关），下标 = `levelIndex`；通关画面总览的数据源。 */
  private _starsByLevel: number[] = [];
  /** 每关**历史最佳品质分**（C7 结算分，ADR-0035 §3.2.1 ①；Q1 = B 品质分单榜）。 */
  private _settleBestByUid: Record<string, number> = {};
  /** `[WXG-T-1291 · spec §3.4]` 每关历史最高连击账内存镜像（存档 `bestComboByUid`）。 */
  private _bestComboByUid: Record<string, number> = {};
  /** [WXG-T-1186] 首通纪念账镜像；仅首通写一次，BOOT / 云合并时整体装载。 */
  private _firstClearByUid: Record<string, FirstClearRecord> = {};
  /** [WXG-T-1186] 墙钟注入；默认 Date.now。 */
  private readonly _clock: () => number;
  /** 关表的**稳定身份轴**只读镜像（ADR-0034 **DEC-3**）：第 i 项 = 第 i 关的存档记账 token， */
  private _levelKeys: readonly string[] = [];
  /** 本局所打档位（§3.7 v1.50）。**选档即定星**：过关星级 = 本值，与剩余时间占比无关。 */
  private _tierThisLevel = 1;
  /** 本局档位（1/2/3）。view / 测试只读。 */
  get tierThisLevel(): number {
    return this._tierThisLevel;
  }
  /** §3.5/§3.7 v2.23（从容一局，WXG-T-1270）连败记账 + 本局从容标记（**纯内存**， */
  private _failStreakLevelKey = '';
  private _failStreakCount = 0;
  /** 本局是否从容一局（`retryLevel(true)` 且达阈值时开启；普通局 / 换关一律 `false`）。 */
  private _calmMode = false;
  /** 本局是否从容一局（只读：视图据 `snap.calmMode` 切关标后缀与结算提示行）。 */
  get calmMode(): boolean {
    return this._calmMode;
  }
  /** 失败面板「从容一局」可选钮的资格门（`WXG-T-1310` 已下掉入口：恒返回 `false`， */
  get calmOfferAvailable(): boolean {
    return false;
  }
  /** Read-only horizontal board camera offset in design units (for diagnostics/motion probes). */
  get boardCameraOffsetX(): number {
    return this._board.camera.offsetX;
  }
  /** 已触发过入场音效的**关数**（每关一次，逐关 150ms）。 */
  private _finishRowsAnnounced = 0;
  /** P0-1 本章收尾：FINISH 总览展示到哪一关（0-based，含）。`-1` = 未进本章结算 */
  private _finishEndIndex = -1;
  /** `[WXG-T-923]` 通关画面总览首行下标（0-based）；`-1` = 未进章末结算（退回全表口径）。 */
  private _finishStartIndex = -1;
  /** `[WXG-T-923]` 本次 FINISH 是否 = 全部开放内容通关（标题分档：全部通关 / 本章通关）。 */
  private _finishAllClear = false;
  private _finishReturnToClear = false;
  /** S7 冲刺结算面板（`ux-spec §3.5` **左列**，WXG-T-067）：冲刺归零时复用 `GAME_OVER` */
  private readonly _sprintSettle = new SprintSettlePanel();
  /** 好友榜面板占位（ADR-0035 §5.2 S-3）。theme 在构造期由 palette 派生； */
  private readonly _rankPanel: RankPanel;
  private _openDataProvider: OpenDataProvider | null = null;
  private _lastReportedRankTotal = 0;
  /** 反馈特效时钟（协作类，见 beads-game/feedback-fx.ts）：连击 / 脉冲 / 抬起 / 各反馈计时全归其内。 */
  private readonly _fx: FeedbackFx;
  /** G2′ `vfx_solver_restore` 解环器归位队列（WXG-T-150 / `assets-spec §1.6.2a`）。 */
  private readonly _solverFx: SolverFxController;
  /** `[WXG-T-1384]` 道具与解环器协调器（老三件 + 定格沙漏双腿闸门 / S6 输入装配 / 相 B 归位）。 */
  private readonly _powerupCoord: PowerupCoordinator;
  /** `[WXG-T-1386]` 局内流程协调器（Wave C5-R2a）：状态真源仍在本类，host 经 getter 惰性回指。 */
  private readonly _runFlow: RunFlowCoordinator;
  /** `[WXG-T-1386]` 面板 / 好友榜 / 广告发奖 / 调试装扮协调器（Wave C5-R2a）：同上。 */
  private readonly _panelsRankAd: PanelsRankAdCoordinator;
  /** `[WXG-T-1390]` 棋盘 / 托盘交互与落子结算协调器（Wave C5-R2b）：状态真源仍在本类，host 经 getter 惰性回指。 */
  private readonly _boardInteraction: BoardInteractionCoordinator;
  /** `[WXG-T-1390]` 逐帧步进与闲置提示协调器（Wave C5-R2b）：同上。 */
  private readonly _stepHint: StepHintCoordinator;
  /** 庆祝放完后待开的结算面板（避免离场后残留门在别的相位把面板掀开）。 */
  private _clearPanelPending = false;
  /** 珠色守恒哨兵（T-244 二十二批）：状态与比对全在协作类里，见 `./beads-game/bead-conservation.ts`。 */
  private readonly _conservation: BeadConservation;
  /** 首屏引导已完成（老玩家 BOOT 即 true；首次玩家首次落子后置 true）。一置不再重现。 */
  /** **[WXG-T-239 · 2026-10-04 用户裁「先把新手引导留档，实现上先屏蔽掉，后期统一调整」]** */
  private static readonly ONBOARDING_ENABLED = true;

  private _onboardDone = true;
  /** `[WXG-T-1153]` 自主退场计数：本关经托盘成功落子的**组数**（`_setupLevel` 复位）。 */
  private _onboardPlacedGroups = 0;
  /** `[WXG-T-1153]` 自主退场计数：本关经托盘成功落子的**颗数**（`_setupLevel` 复位）。 */
  private _onboardPlacedBeads = 0;
  /** 载体④（ux-spec v1.30 · `forensics/wxg-t-182-g3-derangement-deadlock.md` §3 Q1）： */
  private _trayFullRejected = false;
  /** `[WXG-T-1173]` 闲置选珠提示（spec §3.2）：累加器 ms。飞行 / 扫光 / 烫熨 / 首关引导 */
  private _idleMs = 0;
  /** `[WXG-T-1173]` 下一轮阈值 ms：[WXG-T-1349] 废 20s 退避 ⇒ 永远等于本局 `modifiers.idleDelayMs`
   *（字段保留作默认档/残局档判据与调试读数）。 */
  private _idleNeedMs = IDLE_HINT_DELAY_MS;
  /** `[WXG-T-1173]` 本轮点掉后的避开颜色位图（选中 / 离开 playing 清零；不进存档）。 */
  private _idleAvoidMask = 0;
  /** `[WXG-T-1173]` 锁存组在场数（0 = 无环；锁存期间不再累加）。 */
  private _idleHintCount = 0;
  /** `[WXG-T-1173]` 锁存 1–3 组复用槽（定长 3，只有前 `_idleHintCount` 条有效；越阈值帧写入）。 */
  private readonly _idlePicks: IdleHintPick[] = [
    { row: -1, col: -1, slot: -1, colorIdx: 0 },
    { row: -1, col: -1, slot: -1, colorIdx: 0 },
    { row: -1, col: -1, slot: -1, colorIdx: 0 },
  ];
  /** `[WXG-T-1205 · spec §3.6]` 选中态防卡壳时钟（零分配标量）：累计 ms、单次触发旗、 */
  private _selectedIdleMs = 0;
  private _selectedIdleFired = false;
  private _lastSelectedKey = 0;
  /** `[WXG-T-1205]` 定位目标复用槽（`pickActiveLocateTarget` 写入面；零堆分配）。 */
  private readonly _locateScratch: LocateTarget = { kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 };
  /** `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 寻珠钮冷却剩余 ms（0 = 可点；离开 playing / 换关 / 重试归零）。 */
  private _locateCooldownMs = 0;
  /** `[WXG-T-1349 · spec §3.1/§3.4]` 本局心流修饰器（投影源腿）：默认 = 钳位后 */
  private _flowModifiers: RunFlowModifiers = DEFAULT_RUN_FLOW_MODIFIERS;
  /** `[WXG-T-1349]` 注入的个人原始档（换关按当前模式重解析；未注入 = 默认基线）。 */
  private _flowRaw: Partial<RunFlowModifiers> = {};
  /** `[WXG-T-1351 · spec §2.5 Delta-1]` 确定性运行钟 ms（随 `update(dt)` 累加；新局归零；⛔ 不读挂钟）。 */
  private _runClockMs = 0;
  /** `[WXG-T-1351]` 最近一次有效选中/落子/取回/直填时刻（运行钟 ms）。 */
  private _lastValidActionMs = 0;
  /** `[WXG-T-1351]` 最近一次任意提示发射时刻（主动寻珠/兜底/错点/盲点/开局；运行钟 ms）。 */
  private _lastAnyHintMs = Number.NEGATIVE_INFINITY;
  /** `[WXG-T-1351]` 当前学徒阶位（`0..4`；由壳层经 `applyApprenticeFlowModifiers` 注入）。 */
  private _apprenticeRank: ApprenticeRank = 0;
  /** `[WXG-T-1351]` 局内 6 类首次引导互斥门（确定性 `nowMs` 入参；每局复位）。 */
  private readonly _inRunGuideGate = new InRunGuideGate();
  /** `[WXG-T-1359 · spec §2.4]` 局内 6 类首次引导总开关（默认 `false`；`WXG-T-1360` 开启）。 */
  private _inRunGuidesEnabled = false;
  /** `[WXG-T-1359 · spec §2.4]` 沙漏库存（默认 `0`；供 `WXG-T-1356` 注入）。 */
  private _hourglassInventoryCount = 0;
  /** `[WXG-T-1356 · spec §2.4-2]` 定格沙漏 / 演出短冻结 5 私有态（真源在本类，快照只抄 ⇒ L5； */
  private _freezeRemainingSec = 0;
  /** `[WXG-T-1356 · I-3]` 本关冻结占秒累计（判星与速度奖双补偿真源；⛔ 不含 I-5 演出短冻结）。 */
  private _freezeTotalSec = 0;
  /** `[WXG-T-1356 · I-3]` 解冻预警闩锁（余 `≤HOURGLASS_THAW_WARN_S` 恰发 1 次；每次激活复位）。 */
  private _freezeThawWarned = false;
  /** `[WXG-T-1356 · I-5]` 演出短冻结余秒（暂停连击衰减与倒计时显示；⛔ 不停主钟、不进 `_freezeTotalSec`）。 */
  private _castFreezeRemainingSec = 0;
  /** `[WXG-T-1356 · I-5]` 本关演出短冻结触发计数（上限 `POWERUP_CAST_FREEZE_MAX_PER_LEVEL`）。 */
  private _castFreezeCountThisLevel = 0;
  /** `[WXG-T-1356 · A3=A]` 沙漏槽位兼容门（默认 `false` 保 3 槽金样零漂移；视图消费归 Wave 3-B）。 */
  private _hourglassSlotEnabled = false;
  /** `[WXG-T-1351]` 道具栏可见门（默认 `true`；Wave 2-B 壳层按渐进开启注入）。 */
  private _powerupBarVisible = true;
  /** `[WXG-T-1358 · spec §2.2]` 四型道具等级（账号级；默认全 `1` 保存量单测与金样零漂移）。 */
  private _powerupLevels: PowerupLevels = defaultPowerupLevels();
  /** `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】本局待激活标记（仅 `normal` 生效；默认 `false`）。 */
  private _flowAuraArmed = false;
  /** `[WXG-T-1358 · spec §2.4]` 学徒心流注入态记忆（A′ 刷新修饰器时复用原三参）。 */
  private _hasApprenticeFlow = false;
  private _apprenticeFlowSeal = false;
  private _apprenticeFlowHandedOff = false;
  /** `[WXG-T-1349 · spec §3.6]` 选中态连续错色拒填计数（连 `ERROR_HINT_WRONG_STREAK` 次 ⇒ 当场轻环；有效动作清零）。 */
  private _wrongStreak = 0;
  /** `[WXG-T-1349 · spec §3.6]` 无选中态连续盲点计数（连 `ERROR_HINT_BLIND_STREAK` 次 ⇒ 轻亮 1 颗可动错位珠）。 */
  private _blindStreak = 0;
  /** `[WXG-T-1349 · spec §3.6]` S12 `定心印` 开局提示倒计时 ms（`-1` = 未启用/已撤；首次有效点击即撤）。 */
  private _openingHintMs = -1;
  /** `[WXG-T-1349 · spec §3.4]` 告急视觉闩锁（`+2s` 迟滞防抖：进入 `remaining <= T_vis`、 */
  private _urgentVisual = false;
  /** Why we entered PAUSED (WXG-T-055 D-04). `null` outside PAUSED. */
  private _pauseIntent: 'manual' | 'system' | null = null;
  /** Successful fail-page revives this attempt (reset on full level restart). */
  private _reviveCount = 0;
  /** Seconds of fail-page bonus still attached to the playable clock. */
  private _reviveBonusSec = 0;
  /** 心流 combo 加时实际到账累计（`[WXG-T-1317]`；清色奖秒已删除，本账只记 combo 加时）。 */
  private _starJudgeBonusSec = 0;
  /** True while `rewardedAd.show()` for fail-continue is in flight. */
  private _watchingAd = false;
  /** Fail-panel hint (Noop / rejected show). Cleared on the next overlay action. */
  private _failHint = '';
  /** 退出确认态（失败放弃 / 暂停·结算·通关回主菜单共用确认对话框；离相位必清）。 */
  private _failConfirming = false;
  /** 退出确认态确定后执行的动作：回主菜单 或 暂停重玩本关。 */
  private _confirmAction: 'menu' | 'restart' = 'menu';
  /** `[WXG-T-1222]` 包 3：fail 弹窗（时间到，放弃确认共用同一时钟）Q 弹动效生命周期 */
  private readonly _failModal = new ModalLifecycle();

  private _grid: BeadGrid = new BeadGrid(['..11..', '.1111.', '111111', '.1111.', '..11..']);
  /** 棋盘相机 + 手势（协作类；ADR-0015 丁-3 相机真源在其内，本类只读 `camera`）。 */
  private readonly _board: BoardCameraController;
  /** 输入协议（按下/抬起提交门、计量、指针缓存）；控件映射与分派仍在本类，见 beads-game/input-router.ts。 */
  private readonly _input: InputRouter;
  /** 面板相位的点击路由（协作类，见 beads-game/panel-router.ts）。 */
  private readonly _panelRouter: PanelRouter;
  /** `[WXG-T-440 / ADR-0033 边界②]` 面板命中委托（壳在 `init` 后注入 = `UiRoot` 栈顶 presenter）。 */
  private _panelHit: ((phase: BeadsPhase, x: number, y: number) => boolean) | null = null;
  /** UI 控件映射（命中 / 按下态 / 面板选项；协作类，见 beads-game/control-map.ts）。 */
  private readonly _controls: ControlMap;
  /** PLAYING 托盘 / 网格点击的分派（协作类，见 beads-game/board-tap-router.ts）。 */
  private readonly _boardTaps: BoardTapRouter;
  /** PLAYING 相位界面控件（缩放 / 齿轮 / 道具卡 / 展开按钮）的路由（协作类，见 beads-game/hud-router.ts）。 */
  private readonly _hud: HudRouter;
  /** `[WXG-T-295 续]` 顶部安全区深度（设计 px，距屏顶）；仅小游戏宿主取值，其余 0。 */
  private _safeTop = 0;
  /** 胶囊底缘深度（设计 px，距屏顶）；HUD 带顶缘 = 设计高 − 本值。仅小游戏宿主取值。 */
  private _capsuleBottom = 0;
  /** 底部安全区深度（设计 px，距屏底）；仅小游戏宿主取值。 */
  private _safeBottom = 0;
  private _layout: GridLayout = gridLayoutFor(6, 5);
  /** `[WXG-T-1359 · spec §2.1]` 上一次布局倍率（手势缩放起步判别；聚焦缓动不改 zoom 不误触）。 */
  private _lastLayoutZoom = 1;

  private _services: GameServices | null = null;
  private _save: SaveManager<BeadsSave> | null = null;
  /** 解锁位 / 续玩位的 **0-based 下标镜像**（S-2b / DEC-7）：身份 token 只住档内， */
  private _maxUnlockedIndex = 0;
  private _lastPlayedIndex = 0;
  /** D-03 崩溃恢复档 IO（另键 sidecar，WXG-T-059；与 S8 常规档物理隔离）。协作类见 beads-game/crash-snapshot-io.ts。 */
  private readonly _crashIO: CrashSnapshotIO;

  private _mode: GameMode = 'normal';
  /** `[WXG-T-1189 · TODO-MT-03]` 主线游标保护：进入禅意前缓存普通关 `levelIndex`， */
  private _zenSavedLevelIndex: number | null = null;
  /** `[WXG-T-1190 · TODO-MT-04]` 每日挑战：主线游标缓存（同禅意判例）与**开局日期快照** */
  private _dailySavedLevelIndex: number | null = null;
  private _dailyDateKey = '';
  /** `[WXG-T-1190]` 壳层同步的当日键（非每日局内切 `daily` Tab 的查询 key）。 */
  private _menuDailyDateKey: string | null = null;
  /** **[WXG-T-434] 归位连击（普通模式 · 纯感官）** — MVP 验收线项，`concept §7` / */
  private _placeStreak = 0;
  /** 归位连击窗口剩余秒（0 = 无活跃 streak）。 */
  private _placeWindow = 0;
  /** `[WXG-T-1291 · spec §3.4]` 当前档满窗（心流胶囊进度条分母；断连/换关归零）。 */
  private _placeWindowMax = 0;
  /** `[WXG-T-1291 · spec §3.4]` 本轮落子间隙是否已续过 1 次窗（有效落子复位 false）。 */
  private _retrieveExtendedSincePlace = false;
  /** `[WXG-T-1291 · spec §3.4]` 局内动作拍落珠分累计（换关/重试清零）。 */
  private _runFlowScore = 0;
  /** `[WXG-T-1291 · spec §3.4]` 高阶加时防重位图（bit0 = Lv3 首达 / bit1 = Lv4 首达）。 */
  private _comboBonusTimeGivenMask = 0;
  /** `[WXG-T-1291 · spec §3.4]` Lv4 里程碑加时已发次数（每关上限 6）。 */
  private _comboBonusMilestoneCount = 0;
  /** `[WXG-T-1315]` 本局连击奖励实际到账总加时秒数（`after − before` 累计；换关/重试清零；结算只读）。 */
  private _comboBonusSec = 0;
  /** 归位连击当前档位（0 = 无）；只在**升档**那一颗触发特效（与冲刺 `tierUp` 同门）。 */
  private _placeTier = 0;
  /** [WXG-T-1286 · spec §3.3] **定长 4 槽待点火连击队列**（构造期预分配，热路径零分配）： */
  private readonly _pendingCombos: {
    active: boolean;
    batchId: number;
    streak: number;
    tier: number;
    kind: number;
    row: number;
    col: number;
    beatPoints: number;
    bonusSec: number;
  }[] = Array.from({ length: 4 }, () => ({
    active: false,
    batchId: -1,
    streak: 0,
    tier: 0,
    kind: 0,
    row: -1,
    col: -1,
    beatPoints: 0,
    bonusSec: 0,
  }));
  /** **[WXG-T-1230] 本局（普通关）最高归位连击峰值** — 结算木牌连击小字与 `level:cleared` */
  private _maxPlaceCombo = 0;
  /** 帧序号（`update()` 每次 ++）。归位连击用它做**同帧只响一次**的守卫： */
  private _frameSeq = 0;
  /** 上一次真正发出 `combo:up` 的帧序号（-1 = 从未）。 */
  private _placeUpFrame = -1;
  private _levelIndex = 0;
  private _stageIndex = 0;
  /** Validated sprint run length = also the stage-bonus cap (C1 + §8-7). */
  private _sprintCap = DEFAULT_TUNING.sprintTime;
  private _sprintBestScore = 0;
  private _sprintBestStage = 0;
  private _isNewBest = false;
  /** S9 设置值镜像 + 音频通道 + 换肤单点（协作类，见 beads-game/game-settings.ts）。 */
  private readonly _settings: GameSettings;
  /** DEBUG 虚线轮廓开关（不持久化；仅 dev/harness 与 Console 临时开，走 snapshot 暴露给 view）。 */
  private _debugOutlines = false;
  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通；仅运行时，不写存档）。 */
  private _debugPlaytest = false;
  /** DEBUG：帧耗时 EMA（ms，α=0.1）；覆层关闭不更新、恒 0，view 派生 fps。 */
  private _frameMs = 0;
  /** `[WXG-T-1116]` 性能面板展开态（运行时内存态，⛔ 不入 settings 存档）： */
  private _debugExpanded = false;
  /** `[WXG-T-1119]` 性能归因开关位掩码（`config/debug-flags.ts`；⛔ 不入存档）。 */
  private _debugFlags = 0;
  /** `[WXG-T-1116]` 上一帧 `debugState` 投影的分段 / 探针行在场标记（tap 命中矩形同源用）。 */
  private _dbgSegmented = false;
  private _dbgProbed = false;
  /** `[WXG-T-1120]` 覆层数值降频投影的帧计数（见 `debugState` 与 `PERF_UI_REFRESH_FRAMES`）。 */
  private _uiTick = 0;
  /** 暂停面板「回主菜单」回调（options.onMenuRequest；无 shell 时 undefined）。 */
  private readonly _onMenuRequest?: () => void;
  /** [WXG-T-1187] 通关页「炫耀」回调（options.onShareRequest；无 shell 时 undefined ⇒ 走 fireShare）。 */
  private readonly _onShareRequest?: () => void;
  /** 新局开局体力闸门（options.canStartRun；无 shell 时 undefined ⇒ 不设门）。 */
  private readonly _canStartRun?: () => boolean;
  /** 广告加心发奖回调（options.onStaminaRefill；无 shell 时 undefined）。 */
  private readonly _onStaminaRefill?: () => void;
  /** 广告加心是否还可用（options.canWatchStaminaAd；§3.14 v1.99 闸门 = 仅日限，无 shell 时 undefined ⇒ 不设门）。 */
  private readonly _canWatchStaminaAd?: () => boolean;
  /** `[WXG-T-1191]` 结算 2× 领豆日限闸门（options.canWatchDoubleCoinAd；§3.11 v2.16，无 shell ⇒ 不设门）。 */
  private readonly _canWatchDoubleCoinAd?: () => boolean;
  /** `[WXG-T-1191]` 结算 2× 发豆回调（options.onDoubleClearCoins；shell → `MetaState.grantDoubleClearCoins`，返回是否受理）。 */
  private readonly _onDoubleClearCoins?: (extraCoins: number) => boolean;
  /** `[WXG-T-1191]` 任意激励看完发奖通知（options.onAdRewardedAny；shell → 插屏频控 `recordRewardedAd`，§3.11 v2.16 协同注）。 */
  private readonly _onAdRewardedAny?: () => void;
  /** `[WXG-T-1191]` 结算推进腿后的自然断点通知（options.onAfterClearAdvance；shell 侧插屏评估，非阻断）。 */
  private readonly _onAfterClearAdvance?: () => void;
  /** 道具超限豆子购买闸门（options.onPowerupPurchase；无 shell 时 undefined ⇒ 占位提示）。 */
  private readonly _onPowerupPurchase?: (type: PowerupType) => boolean;
  /** `[WXG-T-1356 · spec §2.4-1]` 库存消耗腿（options.onConsumePowerupInventory；四型通用含沙漏）。 */
  private readonly _onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  /** `[WXG-T-1356]` 沙漏豆子购买腿（options.onHourglassPurchase；100 豆 §3.6 v2.37，不动老三件签名）。 */
  private readonly _onHourglassPurchase?: () => boolean;
  /** `[WXG-T-1262]` 余额读数腿（options.getPowerupBalance；无 shell 时 undefined ⇒ 0）。 */
  private readonly _getPowerupBalance?: () => number;
  /** `[WXG-T-1361 · B3=A]` 四型库存读数腿（options.getPowerupInventory；注入即库存模式）。 */
  private readonly _getPowerupInventory?: () => Readonly<Record<AllPowerupType, number>>;
  /** 免费腿用掉即落档（options.onPowerupFreeSpent；无 shell 时 undefined ⇒ 不落档）。 */
  private readonly _onPowerupFreeSpent?: (depleted: Readonly<Record<PowerupType, boolean>>) => void;
  /** 结算发豆（options.onClearCoins；无 shell 时 undefined ⇒ 面板不显示该行）。 */
  private readonly _onClearCoins?: (stars: number, isBoss: boolean, prevStars: number) => ClearCoinGrant | undefined;
  /** `[WXG-T-1190]` 每日首通/复刷回调（shell 落账 + 高分上报；返回奖励行供面板显示）。 */
  private readonly _onDailyClear?: (dateKey: string, settleScore: number, stars: number) => ClearCoinGrant | null | undefined;
  /** `[WXG-T-1335 P3-C4]` 禅意通关轻量回调（仅 zen 非回放沙箱触发；壳层推进备料单/印章，⛔ 不发豆不写档）。 */
  private readonly _onZenClear?: () => void;
  /** `[WXG-T-1231]` 匠人徽记落账回调（shell 转 `MetaState.recordArtisanOrder`；返回 true = 首通）。 */
  private readonly _onArtisanOrderComplete?: (levelId: string, kind: ArtisanOrderKind) => boolean;
  /** `[WXG-T-1360]` 结算「去装扮」快捷钮回调（options.onOpenSkinsFromClear）。 */
  private readonly _onOpenSkinsFromClear?: () => void;
  /** `[WXG-T-1360]` 结算「寄明信片」分享钮回调（options.onShareClearPostcard）。 */
  private readonly _onShareClearPostcard?: () => void;
  /** 跨章推进闸门（options.canAdvanceAcrossArc；无 shell 时 undefined ⇒ 不设门、行为逐字不变）。 */
  private readonly _canAdvanceAcrossArc?: (fromIndex: number, toIndex: number) => boolean;
  /** `[WXG-T-1321]` FINISH 主钮门票档（进 FINISH 时按 S-4 同闸门判定；快照 + `FinishPanel.setNextArcOpen` 双消费）。 */
  private _finishNextArcOpen = false;
  /** 皮肤买断拥有态（options.ownsSkin；WXG-T-363）：无 shell 时 `undefined` ⇒ **不设门**， */
  private readonly _ownsSkin?: (skinId: string) => boolean;
  /** `[WXG-T-1357]` 光效主题买断拥有态（options.ownsVfxTheme；无 shell 时 undefined ⇒ 不设门）。 */
  private readonly _ownsVfxTheme?: (vfxThemeId: string) => boolean;
  private readonly _onSaveWritten?: () => void;
  /** 回放影子沙箱（options.replaySandbox；缺省 false）。见 `beads-game-types.ts`。 */
  private readonly _replaySandbox: boolean;
  /** 录制钩子（options.onCommandApplied；无 = 不上报）。 */
  private readonly _onCommandApplied?: (type: ReplayCommandType, args: ReplayCommandArgs, elapsedMs: number) => void;
  /** EP15-S4：回放入口可用判定 / 点击回调（壳层注入；游戏侧零录像真源）。 */
  private readonly _isReplayAvailable?: () => boolean;
  private readonly _onReplayRequest?: () => void;
  /** 有效对局毫秒（不含暂停；本轮 = 录像 `step` 的唯一时间轴）。 */
  private _playingMs = 0;
  /** 影子上下文：本局是否「已续时」（`applyReplayContext` 注入，`_setupLevel` 消费一次）。 */
  private _replayRevived = false;
  /** EP15-S2：托管标记（`PLAYING` 内；⛔ 不是状态机相位）。 */
  private _assist: 'off' | 'bot' = 'off';
  /** 在飞广告种类：区分续时（revive）/ 广告加心（staminaRefill）/ 托盘扩容（trayExpand）/ 2× 领豆（double-coins）/ `[WXG-T-1248]` 托管启动（bot-assist）/ 道具补充（powerup）的发奖路由。 */
  private _adKind: 'revive' | 'staminaRefill' | 'trayExpand' | 'double-coins' | 'bot-assist' | 'powerup' | null = null;
  /** 在飞道具激励视频对应的道具类型（`powerups-v2 §2.6` 双通道）。 */
  private _pendingAdPowerup: PowerupType | null = null;
  /** `[WXG-T-1248]` 托管激励日限句柄（壳层注入 `MetaState` 日计数）。`null` = 未注入 */
  private _assistAdHandlers: AssistAdHandlers | null = null;
  /** `[WXG-T-1191]` 本次结算是否已 2× 领豆（`level-clear` onEnter 复位；防同局二次翻倍，§3.3.3）。 */
  private _clearDoubled = false;
  /** `[WXG-T-1191]` 单局试用珠面 id（纯内存体验态，⛔ 写档 / ⛔ 写 settings，§3.4.1）。 */
  private _trialBeadStyle: string | null = null;
  /** `[WXG-T-1191]` 试用是否已随本局进入 `playing`（离局腿据此回退；菜单刚设未进局 ⇒ 不清，§3.4.1）。 */
  private _trialArmedInRun = false;
  /** 弃局标（EP13-S3）：`showMenu`（暂停次钮回主菜单）置真，新局装配（两装配入口共经 */
  private _abandoned = false;
  /** 0 心被拒时挂起的 run-start 续体（广告加心后重放 retry/restart）。 */
  private _pendingRunStart: (() => boolean) | null = null;
  /** BOOT validation errors — non-empty means the game refuses PLAYING. */
  private _bootErrors: string[] = [];

  /** 手指按住处的面板钮 id（无 ⇒ null）；每帧由 {@link _pressedButtonNow} 刷新。 */
  private _pressedButton: string | null = null;
  /** 统一选择锚 · board 侧（input-control §2.1 v2.0，Epic T-133 E2）。`null` = 无 */
  /** board 锚：起点 + 错位珠组的**消费序**缓存（拾取时一次算好）。 */
  private _boardSelected: BoardAnchor | null = null;

  /** `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选软切入剩余毫秒（0 = 无在途）。 */
  private _smartMs = 0;
  /** 软切入路径：0 = 无；1 = 路径 A（落子清空锚）；2 = 路径 B（取回收齐，黄金连招优先）。 */
  private _smartPath = 0;
  /** 路径 B 的露洞底色 `C_hole`（-1 = 无）；路径 A 不用。 */
  private _smartColor = -1;
  /** 刚落子坐标（决策树②「多色取距刚落子最近空格」的参照点）。 */
  private _smartRefRow = -1;
  private _smartRefCol = -1;
  /** 路径 B 的本次取回**新露空格底色位图**（bit = colorIdx；spec §3.4 黄金连招入参）。 */
  private _smartMask = 0;
  /** `[WXG-T-1151 · T-Fix-01]` 决策树③可视窗格范围 scratch（spec §3.2-③ / §6-5）： */
  private readonly _smartBounds = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };
  // #endregion

  // #region constructor 构造函数与装配
  constructor(options: BeadsGameOptions = {}) {
    this._clock = options.clock ?? (() => Date.now());
    this.tuning = options.tuning ?? DEFAULT_TUNING;
    // EP12-S8：默认肤 tokens 直引 DEFAULT_PALETTE ⇒ 不传 options.palette 时渲染逐字节不变。
    this.palette = options.palette ?? DEFAULT_SKIN.tokens;
    // F5a：构造装配体已迁出 `beads-game/wiring/`；唯一一处类型擦除（窄接口交集）。
    const w = this as unknown as BeadsGameWiring;
    this._rankPanel = new RankPanel(buildRankPanelOptions(w));
    this._saveKey = options.saveKey ?? SAVE_KEY;
    this._levels = options.levels ?? LEVELS;
    this._noBootAssembly = options.noBootAssembly ?? false;
    this._onMenuRequest = options.onMenuRequest;
    this._onShareRequest = options.onShareRequest;
    this._canStartRun = options.canStartRun;
    this._onStaminaRefill = options.onStaminaRefill;
    this._canWatchStaminaAd = options.canWatchStaminaAd;
    this._canWatchDoubleCoinAd = options.canWatchDoubleCoinAd;
    this._onDoubleClearCoins = options.onDoubleClearCoins;
    this._onAdRewardedAny = options.onAdRewardedAny;
    this._onAfterClearAdvance = options.onAfterClearAdvance;
    this._onPowerupPurchase = options.onPowerupPurchase;
    this._onConsumePowerupInventory = options.onConsumePowerupInventory;
    this._onHourglassPurchase = options.onHourglassPurchase;
    this._getPowerupBalance = options.getPowerupBalance;
    this._getPowerupInventory = options.getPowerupInventory;
    this._hourglassSlotEnabled = options.hourglassSlotEnabled === true;
    this._onPowerupFreeSpent = options.onPowerupFreeSpent;
    this._onClearCoins = options.onClearCoins;
    this._onDailyClear = options.onDailyClear;
    this._onZenClear = options.onZenClear;
    this._onArtisanOrderComplete = options.onArtisanOrderComplete;
    this._onOpenSkinsFromClear = options.onOpenSkinsFromClear;
    this._onShareClearPostcard = options.onShareClearPostcard;
    this._canAdvanceAcrossArc = options.canAdvanceAcrossArc;
    this._ownsSkin = options.ownsSkin;
    this._ownsVfxTheme = options.ownsVfxTheme;
    this._onSaveWritten = options.onSaveWritten;
    this._replaySandbox = options.replaySandbox ?? false;
    this._onCommandApplied = options.onCommandApplied;
    this._isReplayAvailable = options.isReplayAvailable;
    this._onReplayRequest = options.onReplayRequest;

    this._armClockOnStart = options.armClockOnStart === true;
    this._clockArmed = this._armClockOnStart;
    this._sprintCap = validatedSprintTime(options.sprintTime);
    if (options.sprintTime !== undefined && this._sprintCap !== options.sprintTime) {
      // C1: out-of-range override rejected, fall back to the frozen default.
      console.warn(
        `[beads] sprintTime ${options.sprintTime} outside [90, 120] — using ${this._sprintCap}`,
      );
    }
    this.tuning = { ...this.tuning, sprintTime: this._sprintCap };

    this._snapshot = createSnapshot(this.tuning);
    // 协作类的只读宿主视图：getter 惰性读，换关重建 grid/tray 后仍取到最新引用。
    this._snapshotSource = buildSnapshotSource(w, { onboardingEnabled: () => BeadsGame.ONBOARDING_ENABLED });
    this._solverFx = new SolverFxController(buildSolverFxHost(w));
    this._settings = new GameSettings(buildGameSettingsHost(w));
    this._fx = new FeedbackFx(buildFeedbackFxHost(w));
    this._board = new BoardCameraController(buildBoardCameraHost(w));
    this._hud = new HudRouter(buildHudRouterHost(w));
    this._boardTaps = new BoardTapRouter(buildBoardTapRouterHost(w));
    this._controls = new ProgressiveControlMap(
      buildControlMapHost(w),
      () => this._clearSkinsShortcutVisible,
      () => this._clearPostcardShareVisible,
    );
    this._panelRouter = new PanelRouter(buildPanelRouterHost(w));
    this._input = new InputRouter(buildInputRouterHost(w));
    this._conservation = new BeadConservation(buildBeadConservationHost(w));
    this._powerupCoord = new PowerupCoordinator(buildPowerupCoordinatorHost(w));
    this._crashIO = new CrashSnapshotIO(buildCrashSnapshotHost(w));
    this._runFlow = new RunFlowCoordinator(buildRunFlowHost(w));
    this._panelsRankAd = new PanelsRankAdCoordinator(buildPanelsRankAdHost(w));
    this._boardInteraction = new BoardInteractionCoordinator(buildBoardInteractionHost(w));
    this._stepHint = new StepHintCoordinator(
      buildStepHintHost(w, { onboardingEnabled: () => BeadsGame.ONBOARDING_ENABLED }),
    );
    this._machine = buildBeadsStateMachine(buildStateMachineHost(w));
    this._bootSetup = new BootSetupCoordinator(buildBootSetupHost(w));
    this._lifecycle = new LifecycleDebugCoordinator(buildLifecycleHost(w));
    this._progression = new ProgressionGuideCoordinator(buildProgressionHost(w));
  }
  // #endregion

  // #region public-progress-api 只读查询与进度接口
  // ─────────────────────────────────────────────────────────────── public API

  get phase(): BeadsPhase {
    return this._machine.current;
  }

  /**
   * Pause source while `phase === 'paused'`, else `null`.
   * Distinguishes player gear from WeChat `onHide` (D-04 / D-03 hook).
   */
  get pauseIntent(): 'manual' | 'system' | null {
    return this._pauseIntent;
  }

  /**
   * **[WXG-T-1230]** 本局（普通关）最高归位连击峰值（只读）。断连不清零、续时保留；
   * 换关 / 重开 / 开冲刺经 `_resetPlaceCombo()` 归零。崩溃快照保值经宿主接线直读本字段。
   */
  get maxPlaceCombo(): number {
    return this._maxPlaceCombo;
  }

  /** True after a successful fail-page revive this attempt. */
  get revived(): boolean {
    return this._reviveCount > 0;
  }

  /** Bonus seconds currently subtracted from remaining when rating stars. */
  get reviveBonusSec(): number {
    return this._reviveBonusSec;
  }

  /** True while a fail-page ad is showing (tests settle the Mock). */
  get watchingAd(): boolean {
    return this._watchingAd;
  }

  get mode(): GameMode {
    return this._mode;
  }

  get levelIndex(): number {
    return this._levelIndex;
  }

  /**
   * 续玩位（0-based，存档 `lastPlayedKey` 的内存镜像）：过关 `_persistProgress` /
   * 跨章 `unlockAcrossArc` 推进，开机装配源（`_boot`）。与 {@link levelIndex}（**载入关**，
   * `goToLevel` 才动）区分——回放旧关 / 禅意每日游标漂移只影响后者。
   * 主钮「开始游戏」消费本指针（真机反馈 2026-12-14：过关回菜单直推新解锁关）。
   */
  get lastPlayedIndex(): number {
    return this._lastPlayedIndex;
  }

  /**
   * 当前关卡原始数据（WXG-T-420 T9：渲染门面所需的珠色墨水组由**组装层**按本 getter
   * 解析 ⇒ Game 只出数据，不再知道「怎么画」）。构造期即定（`_levels` 非空），热路径零分配。
   */
  get currentLevel(): BeadsLevelRaw {
    return this._levels[this._levelIndex]!;
  }

  get levelCount(): number {
    return this._levels.length;
  }

  /** 最高解锁关（1-based）；无存档 = 1。供 shell 选关屏每帧只读（不分配）。 */
  get maxUnlockedLevel(): number {
    return this._save ? this._maxUnlockedIndex + 1 : 1;
  }

  /**
   * 每关历史最好星——**原始引用**（可能稀疏，视图按 `?? 0` 取）。
   * 与 {@link starsByLevel}（稠密拷贝、供结算/测试）区分：本 getter **零分配**，
   * 供 shell `_metaViewData` 每帧取用（热路径零分配）。
   */
  get starsByLevelRaw(): readonly number[] {
    return this._starsByLevel;
  }

  /** [WXG-T-1186] 首通纪念账只读引用（零分配）。 */
  get firstClearByUid(): Readonly<Record<string, FirstClearRecord>> {
    return this._firstClearByUid;
  }

  firstClearForLevel(index: number): FirstClearRecord | undefined {
    const key = this._levelKeys[index];
    return key === undefined || key === '' ? undefined : this._firstClearByUid[key];
  }

  settleBestForLevel(index: number): number {
    const key = this._levelKeys[index];
    return key === undefined || key === '' ? 0 : this._settleBestByUid[key] ?? 0;
  }

  /** `[WXG-T-1291 · spec §3.4]` 单关历史最高连击（内存镜像；未知关 = 0）。 */
  bestComboForLevel(index: number): number {
    const key = this._levelKeys[index];
    return key === undefined || key === '' ? 0 : this._bestComboByUid[key] ?? 0;
  }

  /** `[WXG-T-1291 · spec §3.4]` 本次结算对比前本关最高分（诊断 / 测试只读）。 */
  get clearScorePrevBest(): number {
    return this._clearScorePrevBest;
  }

  get stageIndex(): number {
    return this._stageIndex;
  }

  /** Current pattern grid (authoritative; read-only usage expected). */
  get grid(): BeadGrid {
    return this._grid;
  }

  /** Tray (authoritative; read-only usage expected). */
  get tray(): Tray {
    return this._tray;
  }

  /**
   * 统一选择锚（input-control §2.1 v2.0）——派生只读，三值互斥不变式由本类所有
   * 写点共同维持：`tray` = 托盘有 `selected` 槽；`board` = `_boardSelected` 非空；
   * 两侧写点互为清除（换选即转移）。测试 / harness / E6 快照消费。
   */
  get selection(): 'tray' | 'board' | 'none' {
    if (this._tray.selectedSlot >= 0) return 'tray';
    if (this._boardSelected !== null) return 'board';
    return 'none';
  }

  /** board 锚：选中的错位珠格坐标（无 = null）。与快照 `boardSelectedRow/Col` 同真源。 */
  get boardSelected(): { readonly row: number; readonly col: number } | null {
    // 只回起点视图：`cells` 组缓存是内部实现（WXG-T-148 ③），不进公共锚形状。
    const a = this._boardSelected;
    return a ? { row: a.row, col: a.col } : null;
  }

  get remaining(): number {
    return this._timer.remaining;
  }

  get sprintTracker(): SprintTracker {
    return this._sprint;
  }

  get sprintBestScore(): number {
    return this._sprintBestScore;
  }

  /** Readonly SaveManager access for cloud sync orchestration (null before init). */
  get saveManager(): SaveManager<BeadsSave> | null {
    return this._save;
  }

  /** Frozen level identity key axis aligned with `_levels` (ADR-0034). */
  get levelKeys(): readonly string[] {
    return this._levelKeys;
  }

  applyMergedSave(doc: BeadsSave): void { this._progression.applyMergedSave(doc); }

  get isNewBest(): boolean {
    return this._isNewBest;
  }

  /** S9 panel logic (exposed for tests — layout/hit-testing only). */
  get panel(): PausePanel {
    return this._panel;
  }

  /** `[WXG-T-1222]` 包 3：好友榜面板（壳 `syncPhase` 读 `visible` 压顶 `'rank'` 路由）。 */
  get rankPanel(): RankPanel {
    return this._rankPanel;
  }

  /** S6 道具系统（暴露给测试；只读用法，写路径仍走 `usePowerup`）。 */
  get powerups(): PowerupSystem {
    return this._powerups;
  }

  /** 超限占位轻提示（'' = 无）。视图从快照读，测试从这里读。 */
  get powerupHint(): string {
    return this._powerupHint;
  }

  /** 待确认购买的道具型（`null` = 弹窗关闭）。测试从这里读。 */
  get pendingPowerupBuy(): AllPowerupType | null {
    return this._pendingBuy;
  }

  get bgmMuted(): boolean {
    return this._settings.values.bgmMuted;
  }

  /** [WXG-T-1201 · v2.20] 壳层场景切曲入口（主菜单 = 曲1；BOOT 默认曲2 已在 settings 初值）。
   *  转发 `game-settings.switchBgm`（幂等：同 clip 零作用）。 */
  switchBgmClip(clipId: string): void {
    this._settings.switchBgm(clipId);
  }

  setFlowModifiers(raw?: Partial<RunFlowModifiers>): void { this._progression.setFlowModifiers(raw); }

  setApprenticeRank(rank: number): void { this._progression.setApprenticeRank(rank); }

  get apprenticeRank(): number {
    return this._apprenticeRank;
  }

  setPowerupLevels(levels: Partial<Record<AllPowerupType, PowerupLevel>>): void { this._progression.setPowerupLevels(levels); }

  get powerupLevels(): PowerupLevels {
    return this._powerupLevels;
  }

  setFlowAuraActive(armed: boolean): void { this._progression.setFlowAuraActive(armed); }

  /** `[WXG-T-1358 · spec §2.4]` 本局灵光是否生效（仅 `normal` 且待激活）。 */
  get flowAuraActive(): boolean {
    return this._mode === 'normal' && this._flowAuraArmed;
  }

  getReplayModifiers(): ReturnType<ProgressionGuideCoordinator['getReplayModifiers']> { return this._progression.getReplayModifiers(); }

  private _refreshApprenticeFlow(): void { this._progression._refreshApprenticeFlow(); }

  applyApprenticeFlowModifiers(rank: number, hasDingXinSeal: boolean, s12HandedOff = rank >= 4): void { this._progression.applyApprenticeFlowModifiers(rank, hasDingXinSeal, s12HandedOff); }

  setInRunGuidesEnabled(enabled: boolean): void { this._progression.setInRunGuidesEnabled(enabled); }

  setHourglassInventoryCount(count: number): void { this._progression.setHourglassInventoryCount(count); }

  /**
   * `[WXG-T-1356 · spec §2.4-2 A3=A]` 沙漏槽位兼容门（**默认 `false`** ⇒ 4 槽视图不接线，
   * `ui-golden` 3 槽零漂移；Wave 3-B 壳层按渐进解锁开启）。
   */
  get hourglassSlotEnabled(): boolean {
    return this._hourglassSlotEnabled;
  }

  setHourglassSlotEnabled(enabled: boolean): void { this._progression.setHourglassSlotEnabled(enabled); }

  /** `[WXG-T-1359 · spec §2.4]` 学徒阶开局轻飘暖木小标文案（按阶给能力名；无阶 ⇒ ''）。
   *  `[WXG-T-1362 · spec §2.3-3]` 普通关且灵光激活时优先展示灵光短句（未毕业 / 毕业两档）。 */
  private _openingTagText(): string { return this._progression._openingTagText(); }

  setSeenGuideMask(mask: number): void { this._progression.setSeenGuideMask(mask); }

  get seenGuideMask(): number {
    return this._inRunGuideGate.seenGuideMask;
  }

  /** `[WXG-T-1351]` 当前同屏局内引导位索引（`-1` = 无；供快照投影）。 */
  get activeInRunGuideId(): number {
    return this._inRunGuideGate.activeGuideId;
  }

  tryInRunGuide(id: number | InRunGuideName): boolean { return this._progression.tryInRunGuide(id); }

  dismissInRunGuide(): boolean { return this._progression.dismissInRunGuide(); }

  private _tryShowInRunGuide(id: InRunGuideName | number): void { this._progression._tryShowInRunGuide(id); }

  private _maybeGuideBlockedZeroEmpty(color: number): void { this._progression._maybeGuideBlockedZeroEmpty(color); }

  private _afterTrayInsert(): void { this._progression._afterTrayInsert(); }

  /** `[WXG-T-1351]` 注入道具栏可见门（默认 `true`；快照与 `HudRouterHost` 唯一真源）。 */
  setPowerupBarVisible(visible: boolean): void {
    this._powerupBarVisible = visible;
  }

  get sfxMuted(): boolean {
    return this._settings.values.sfxMuted;
  }

  /** D1 减弱动效开关（view 经 snapshot 消费，抑制非必要位移/脉冲）。 */
  get reduceMotion(): boolean {
    return this._settings.values.reduceMotion;
  }

  /** E2 大字号开关（view 经 snapshot 消费，正文类文本放大）。 */
  get largeText(): boolean {
    return this._settings.values.largeText;
  }

  /** 震动开关（§3.8；shell/设置页与面板行回显共读）。 */
  get vibrateOn(): boolean {
    return this._settings.values.vibrate;
  }

  /** DEBUG 性能覆层开关（pause-settings v1.6；菜单设置 overlay 与暂停面板同串值共读）。 */
  get debugInfo(): boolean {
    return this._settings.values.debugInfo;
  }

  /** 菜单安全区标定线（设置 Debug 开关；view 只读）。 */
  get debugGuides(): boolean {
    return this._settings.values.debugGuides;
  }

  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通）。 */
  get debugPlaytest(): boolean {
    return this._debugPlaytest;
  }

  /**
   * `[WXG-T-434]` E4 幽灵符号开关（`systems-index §3.8` v1.23 转正，默认关）。
   * 对局页经快照 `ghostSymbol`（menu 片）读它决定空槽是否叠目标色符号。
   */
  get ghostSymbol(): boolean {
    return this._settings.values.ghostSymbol;
  }

  /**
   * 当前珠子风格 id（EP11-S5 / S9 §2.2 行4 左格）。**view 查 registry 的唯一入口**（L5：
   * 渲染层不持有游戏状态，只读本值），未经渲染侧兵，非法值已在 `normalizeSettings` 降级。
   */
  get beadStyle(): string {
    return this._settings.values.beadStyle;
  }

  /**
   * `[WXG-T-1191 · TODO-MT-05]` 现役珠面（spec §3.4.1）：普通局存在单局试用 ⇒ 试用面，
   * 否则设置值。盘面视觉 / ASMR 材质 / 快照 `beadStyle` 投影的**唯一读点**（L5：视图只读）。
   */
  get activeBeadStyle(): string {
    return this._mode === 'normal' && this._trialBeadStyle !== null
      ? this._trialBeadStyle
      : this._settings.values.beadStyle;
  }

  /** `[WXG-T-1191]` 当前单局试用珠面 id（null = 无试用；纯内存，⛔ 写档）。 */
  get trialBeadStyle(): string | null {
    return this._trialBeadStyle;
  }

  setTrialBeadStyle(styleId: string | null): void { this._progression.setTrialBeadStyle(styleId); }

  clearTrialBeadStyle(): void { this._progression.clearTrialBeadStyle(); }

  /** 当前豆径档（EP11-S5 / S9 §2.2 行4 右格；仅网格珠读，托盘珠恒满幅不读本值）。 */
  get beadSize(): BeadSizeKind {
    return this._settings.values.beadSize;
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选开关（默认开；设置弹窗可关）。
   * 生效面 = 落子/取回清空锚后的延迟软预选（`_armSmartSelect` / `_runSmartSelect`）。
   */
  get smartAutoSelect(): boolean {
    return this._settings.values.smartAutoSelect;
  }

  /** 当前整套皮肤 id（EP12-S8；shell 菜单回显与暂停面板共用同一 getter ⇒ 两入口恒一致）。 */
  get skinId(): string {
    return this._settings.values.skinId;
  }

  /** `[WXG-T-1357]` 当前光效主题与托盘皮肤 id（shell 回显与 `play-page` 渲染共用）。 */
  get vfxThemeId(): string {
    return this._settings.values.vfxThemeId;
  }

  /** BOOT validation failures ('' when the level data is clean). */
  get bootError(): string {
    return this._bootErrors.join('; ');
  }

  /** The read-only snapshot handed to the renderer (exposed for tests). */
  get snapshot(): Readonly<BeadsSnapshot> {
    this._syncSnapshot();
    return this._snapshot;
  }
  // #endregion

  // #region lifecycle-loop 生命周期与主循环（域实现见 `beads-game/lifecycle-debug-coordinator.ts`，Wave C5-R2c）
  init(services: GameServices): void {
    this._lifecycle.initPre(services);
    // ADR-0034 **DEC-3** 的轴装配点（两处之一，另一处 = `importLevel`）：身份镜像与
    // `this._levels` 同生命周期，此处**恰构造一次**；读档与写档两个边界均只读它。
    this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));
    this._lifecycle.initLoad();
  }

  update(dt: number): void { this._lifecycle.update(dt); }
  sampleDrawFrame(frameMs: number): void { this._lifecycle.sampleDrawFrame(frameMs); }
  readCostForDrag(): DrawCostReading | null { return this._lifecycle.readCostForDrag(); }
  debugState(out: UiDebugState, onMenu = false): UiDebugState { return this._lifecycle.debugState(out, onMenu); }
  toastState(out: UiToastState): UiToastState { return this._lifecycle.toastState(out); }
  tapDebugPanel(x: number, y: number): boolean { return this._lifecycle.tapDebugPanel(x, y); }
  onPause(): void { this._lifecycle.onPause(); }
  peekCrashSnapshot(): CrashSnapshot | null { return this._lifecycle.peekCrashSnapshot(); }
  restoreCrashSnapshot(autoPlay = false): boolean { return this._lifecycle.restoreCrashSnapshot(autoPlay); }
  discardCrashSnapshot(): void { this._lifecycle.discardCrashSnapshot(); }
  onResume(): void { /* 状态机按设计空操作（WXG-T-055 D-04），保留壳层钩子。 */ }
  dispose(): void { this._lifecycle.dispose(); }

  /**
   * 身份账镜像注水（`applyMergedSave` / BOOT 读档共用）。starsByUid 字面量受
   * save-schema.test.ts ① 静态门约束 ⇒ 这五行只许住本文件（Wave C5-R2c）。
   */
  private _hydrateLedgerMirrors(save: BeadsSave): void {
    // S8 §2.2 `stars`：**边界换算恰一次**（uid 账 → 下标稠密数组，长度 = `levelKeys`）。
    // 运行时与视图继续吃下标数组（7 处取数位点零改动，ADR-0034 §4.2）⇒ 身份不进热路径。
    this._starsByLevel = flattenStars(save.starsByUid, this._levelKeys);
    // v6 品质分最佳账：归一产物本身就是新对象（稀疏），直接作内存镜像（同星账边界）。
    this._settleBestByUid = save.settleBestByUid;
    this._bestComboByUid = save.bestComboByUid ?? {};
    this._firstClearByUid = save.firstClearByUid;
    this._lastReportedRankTotal = settleTotalOf(this._settleBestByUid);
  }
  // #endregion

  // #region board-tray-actions 棋盘与托盘操作（域实现见 `beads-game/board-interaction-coordinator.ts`，Wave C5-R2b）
  selectTraySlot(slot: number, soft = false): boolean { return this._boardInteraction.selectTraySlot(slot, soft); }
  private locateSelectedTrayTarget(): void { this._boardInteraction.locateSelectedTrayTarget(); }
  triggerLocateHint(): boolean { return this._boardInteraction.triggerLocateHint(); }
  selectBoardBead(row: number, col: number, soft = false): boolean { return this._boardInteraction.selectBoardBead(row, col, soft); }
  checkBeadConservation(op = '手动体检'): boolean { return this._boardInteraction.checkBeadConservation(op); }
  tapGridCell(row: number, col: number): boolean { return this._boardInteraction.tapGridCell(row, col); }
  retrieveBead(row: number, col: number, flightOrder = 0, flightCount = 1): boolean { return this._boardInteraction.retrieveBead(row, col, flightOrder, flightCount); }
  retrieveSelectedGroup(): boolean { return this._boardInteraction.retrieveSelectedGroup(); }
  private _hasEmptyOfColor(color: number): boolean { return this._boardInteraction._hasEmptyOfColor(color); }
  private _armDirectFillHintForColor(color: number, fromRow: number, fromCol: number): void { this._boardInteraction._armDirectFillHintForColor(color, fromRow, fromCol); }
  private _triggerTrayFullAlert(): void { this._boardInteraction._triggerTrayFullAlert(); }
  private _armSmartSelect(path: number, refRow: number, refCol: number, color: number, mask = 0): void { this._boardInteraction._armSmartSelect(path, refRow, refCol, color, mask); }
  private _cancelSmartSelect(): void { this._boardInteraction._cancelSmartSelect(); }
  private _runSmartSelect(): void { this._boardInteraction._runSmartSelect(); }
  // #endregion

  // #region powerups-solver 道具与解环器（域实现见 `beads-game/powerup-coordinator.ts`）
  /**
   * S2 route 2 — 道具卡点击，一次原子结算（powerups §2.3；库存优先 → 豆购确认 → 免费腿）。
   * 域实现见 `beads-game/powerup-coordinator.ts`（WXG-T-1384）。
   */
  usePowerup(type: PowerupType, levelOverride?: PowerupLevel): boolean {
    return this._powerupCoord.usePowerup(type, levelOverride);
  }

  /**
   * `[WXG-T-1356 · spec §2.4-2]` **定格沙漏**发动腿（I-3）：冻结主钟、消耗优先库存腿 →
   * 豆购腿；禅意禁用、本关次数与在途冻结重入均在协调器内判。
   */
  useHourglass(): boolean {
    return this._powerupCoord.useHourglass();
  }

  /**
   * `[WXG-T-1361 · B2=A]` **HUD 点击定格沙漏入口**：库存优先直用；库存未放行则打开统一
   * 100 豆购买确认窗（零扣豆、零事件，防误触）。
   */
  requestHourglassFromHud(): boolean {
    return this._powerupCoord.requestHourglassFromHud();
  }

  /**
   * 注入账号级免费额度耗尽标志（§3.6 v1.95；shell 在 meta 载档后调用一次）。
   * 透传 {@link PowerupSystem.setFreeDepleted}（仅收布尔字段，缺省不动）。
   */
  setPowerupFreeDepleted(flags: Partial<Record<PowerupType, boolean>>): void {
    this._powerupCoord.setPowerupFreeDepleted(flags);
  }

  /**
   * 确认购买（弹窗「豆子购买」）：扣豆**一次** + 生效**一次** + 关窗；
   * 豆子不足 ⇒ 轻提示、零扣款、面板不关闭（`powerups-v2 §2.6` / §8-20(c)）。
   */
  confirmPowerupBuy(): boolean {
    return this._powerupCoord.confirmPowerupBuy();
  }

  /** 取消购买（弹窗右上叉 / 点板外）：零副作用关窗。 */
  cancelPowerupBuy(): void {
    this._powerupCoord.cancelPowerupBuy();
  }

  /**
   * 双通道弹窗「看视频」腿（`powerups-v2 §2.6`，无每日次数上限）：
   * 仅 `onRewarded` 生效道具（不扣豆、不写 `_freeDepleted`）；`onDismissed` / `onError`
   * 不发奖，保留弹窗以便改走豆子购买或重试。
   */
  watchPowerupAd(): boolean {
    return this._powerupCoord.watchPowerupAd();
  }

  /**
   * `[WXG-T-1222]` 包 3：fail 弹窗 Q 弹时钟起跳（`reduceMotion` ⇒ 时长 0 直通）。
   * 重入（已开 / opening）由 `ModalLifecycle.open` 自身 no-op 兜底。
   * ⚠ 失败弹窗不属道具域（`WXG-T-1384` 边界），故留在本类。
   */
  private _openFailModal(): void {
    this._failModal.open(this._settings.values.reduceMotion ? 0 : PANEL_IN_MS);
  }

  /** `[WXG-T-1222]` 包 3：放弃确认开合（开 ⇒ fail 时钟保活起跳；关 ⇒ 仅清标志）。 */
  private _setFailConfirming(yes: boolean): void {
    this._failConfirming = yes;
    if (yes) this._openFailModal();
    else this._confirmAction = 'menu';
  }

  /**
   * 组装 S6 的 `PowerupInputs`（真源在协调器 {@link PowerupCoordinator.buildInputs}）：
   * 本私有转发**只服务既有白盒单测**（`tests/powerup-inventory-and-hourglass.test.ts`
   * 直调 `priv(h)._powerupInputs()`），⛔ 不再另持状态、勿删。
   */
  private _powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs {
    return this._powerupCoord.buildInputs(levelOverride, type);
  }
  // #endregion

  // #region run-flow-actions（域实现见 beads-game/run-flow-coordinator.ts） 局内流程动作
  expandTray(animate = true): boolean { return this._runFlow.expandTray(animate); }
  requestTrayExpand(): boolean { return this._runFlow.requestTrayExpand(); }
  tapDesign(x: number, y: number): boolean { return this._runFlow.tapDesign(x, y); }
  /** True when the last `InputRouter.handleTap` route consumed the tap without a phase change. */
  private _consumedTap = false;

  /**
   * zoom 自适应 LOD 当前态（true = 珠屏幕径低于阈值 ⇒ 走降层集）。
   * 状态住 game 侧而非视图：滞回要有上一帧，而 L5 视图不持状态（工程铁律 L5）。
   */
  private _beadLod = false;

  /** 本局玩家点击数（含误点；harness / 调试 / playtest 校时用；结算面板已不展示）。 */
  get tapsThisLevel(): number {
    return this._input.tapsPlaying;
  }

  /**
   * 本局**有效动作数**（定星口径）：四个公开玩法命令任一返回 true 就计一。
   *
   * 与 `tapsThisLevel` 的区别：后者是输入计数（含误点与只触到轻提示的无效点），
   * 本者是「真的改变了世界」的动作数 ⇒ **与 `tools/scripts/beads-bot.ts` 的 `CMDS`
   * 计数器逐字同口径**（连「幂等重选同一个锚」也同口径，因为 bot 那边也是按返回 true 计），
   * 所以可直接与关卡真源 `pricing.actions` 对表定星。
   *
   * ⚠ 不能用 `tapsThisLevel` 定星：触屏上手滑一下就会掉星（含误点）。
   */
  get actionsThisLevel(): number {
    return this._actionsPlaying;
  }

  /** 有效对局毫秒（EP15-S3）：不含暂停 / 后台；录像 `step = round(本值 / fixedDtMs)`。 */
  get elapsedPlayingMs(): number {
    return this._playingMs;
  }

  /** 当前实例是否为回放影子沙箱（`BeadsGameOptions.replaySandbox`）。 */
  get replaySandboxActive(): boolean {
    return this._replaySandbox;
  }

  /** EP15-S2：托管标记（`'bot'` = 机器人在本局实时代打）。 */
  get assist(): 'off' | 'bot' {
    return this._assist;
  }

  /** 开关托管（暂停面板 / 壳层驱动）；幂等，⛔ 不发玩法事件。 */
  setAssist(mode: 'off' | 'bot'): void {
    this._assist = mode === 'bot' ? 'bot' : 'off';
  }

  /** `[WXG-T-1248]` 注入托管激励日限句柄（壳层启动时一次性接线；传 `null` 撤回 = 免费开关兼容腿）。 */
  setAssistAdHandlers(handlers: AssistAdHandlers | null): void {
    this._assistAdHandlers = handlers;
  }

  /** `[WXG-T-1248]` 今日托管激励余量（快照投影 + 暂停面板副文案真源；未注入句柄 = 满额兼容档）。 */
  get assistAdsLeft(): number {
    return this._assistAdHandlers ? this._assistAdHandlers.getAdsLeft() : ASSIST_AD_DAILY_LIMIT;
  }

  /**
   * 玩家接管（GDD §2.6 / bot §8-10）：托管中点到棋盘 / 托盘 / 道具卡 ⇒ 关闭托管，
   * 调用方（点击路由）吞掉该次点击。返回 `true` = 本拍确实发生了接管。
   */
  takeOverFromBot(): boolean {
    if (this._assist !== 'bot') return false;
    this._assist = 'off';
    // `[WXG-T-994]` ux §3.4/§5：接管 = 一次性文字轻提示（≤400ms），无音效、无震动。
    this._showHint(ASSIST_TAKEOVER_HINT, ASSIST_TAKEOVER_HINT_MS);
    return true;
  }

  /** EP15-S2：托管停机（卡死 / 触顶）⇒ 自动暂停，与齿轮走同一条暂停路径。 */
  pauseForAssistStop(): void {
    // `[WXG-T-994]` GDD §2.4：停机必须「有轻提示」（同无效落点通道）。
    this._showHint(ASSIST_STOPPED_HINT, ASSIST_STOPPED_HINT_MS);
    this._requestPause('system');
  }

  private _showHint(text: string, ttlMs = 0, tone: ToastTone = 'info'): void {
    this._powerupHint = text;
    this._hintTtlMs = ttlMs;
    this._hintTone = tone;
    this._hintElapsedMs = 0;
    this._hintTotalMs = ttlMs;
  }

  private _clearHint(): void {
    this._powerupHint = '';
    this._hintTtlMs = 0;
    this._hintTone = 'info';
    this._hintElapsedMs = 0;
    this._hintTotalMs = 0;
  }

  private _actionsPlaying = 0;

  /** 计量包：透传 `ok`，为 true 时计一次有效动作（不改任何判定）。 */
  private _countAction(ok: boolean): boolean {
    if (ok) this._actionsPlaying++;
    return ok;
  }

  /** 录制上报（EP15-S3）：公开玩法命令**成功后**的单点透传（无钩子 = 零开销）。 */
  private _reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void {
    this._onCommandApplied?.(type, args, this._playingMs);
  }

  /**
   * `[WXG-T-1358 · spec §2.3]` 道具命令上报：`effectiveLevel` 有值（显式 override 或玩家等级 > 1）
   * 时写 `level`（广告锁可辨），否则保持旧 `{ powerup }` 形状（旧录像逐字节兼容）。
   */
  private _reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel): void {
    const args: Record<string, number | string> = { powerup: type };
    if (effectiveLevel !== undefined) args.level = effectiveLevel;
    this._reportCommand('usePowerup', args);
  }

  /**
   * Debug/dev hook: drop a specific colour into the tray (S4 path).
   *
   * ⛔ v2.0 供料关停后这是**唯一**还广播 `tray:spawned` 的入口（测试 / harness
   * 夹具专用，非玩法触发源；tray-spawner v2.0 §4 死路径保留口径）。供料复活时
   * 主循环供料段恢复，本钩子语义自动并入。
   * **v2.2 裁定①**：落位改走 `insertGrouped` 自动归类——夹具构造的托盘与玩法
   * 实况同一不变式（同色连续块紧凑排列），不会造出违反归类的测试态。
   */
  giveTrayBead(colorIdx: number): number {
    const slot = this._tray.insertGrouped(colorIdx);
    if (slot < 0) return -1;
    this._fx.shiftTrayFlightTargets(slot, 1);
    // [T-244 二十二批] 本钩子按定义就是「凭空造珠」⇒ 计入体检基准（_invExtra），
    // 否则夹具与 harness 控制台注入会造成假红。玩法命令里的凭空珠仍会报（它不走这里）。
    this._conservation.noteExtra(colorIdx);
    this._emit('tray:spawned', { slot, colorIdx });
    // `[WXG-T-1359 · spec §2.4]` 夹具/调试入珠同口径触发托盘类首次引导。
    this._afterTrayInsert();
    return slot;
  }

  /**
   * `[WXG-T-1153 · TODO-FLOW-06]` 重看首关软引导（引擎 API，设置弹窗入口 = 后续单）：
   * 清内存退场标记 + 自主计数，有档则落盘 `onboarded: false`；`save = null` 只清内存、
   * 零抛错（且无档时引导本就不开启 —— `_onboardDone` 初值 `true`，spec §3）。
   */
  resetOnboarding(): void {
    this._onboardDone = false;
    this._onboardPlacedGroups = 0;
    this._onboardPlacedBeads = 0;
    if (this._save) {
      this._save.patch({ onboarded: false });
      if (this._save.save()) this._onSaveWritten?.();
    }
    this._syncSnapshot();
  }

  armLevelEnterCurtain(): void { this._runFlow.armLevelEnterCurtain(); }
  retryLevel(calmMode = false): boolean { return this._runFlow.retryLevel(calmMode); }
  abandonRun(): void { this._runFlow.abandonRun(); }
  exitToMenu(): void { this._runFlow.exitToMenu(); }
  private _reviveAdUsable(): boolean { return this._runFlow.reviveAdUsable(); }
  private _reviveAvailable(): boolean { return this._runFlow.reviveAvailable(); }
  requestRevive(): boolean { return this._runFlow.requestRevive(); }
  get clearDoubleAvailable(): boolean { return this._runFlow.clearDoubleAvailable; }
  requestDoubleCoins(): boolean { return this._runFlow.requestDoubleCoins(); }
  _gateRunStart(proceed: () => boolean): boolean { return this._runFlow.gateRunStart(proceed); }
  _requestStaminaRefill(proceed: () => boolean): void { this._runFlow.requestStaminaRefill(proceed); }
  closeFinish(): boolean { return this._runFlow.closeFinish(); }
  enterNextArc(): boolean { return this._runFlow.enterNextArc(); }
  restartRun(): boolean { return this._runFlow.restartRun(); }
  private _share(): void { this._runFlow.share(); }
  goToLevel(index: number): void { this._runFlow.goToLevel(index); }
  startZenLevel(index: number): void { this._runFlow.startZenLevel(index); }
  get dailyDateKey(): string { return this._runFlow.dailyDateKey; }
  syncDailyDateKey(key: string): void { this._runFlow.syncDailyDateKey(key); }
  startDailyLevel(index: number, dateKeyStr: string): void { this._runFlow.startDailyLevel(index, dateKeyStr); }
  applyReplayContext(ctx: { levelIndex: number; starsBefore: number; revived: boolean }): boolean { return this._runFlow.applyReplayContext(ctx); }
  applySandboxRevive(bonusSec: number): boolean { return this._runFlow.applySandboxRevive(bonusSec); }

  /**
   * **跨章入口授权**（WXG-T-345 · S-4；ADR-0034 §6 S-4 行 / §6.1 M-15 的唯一写入点）。
   *
   * 门票只在**首次进入该章那一刻**作为放行依据（shell 在 `pick-level` 章首格上算）；
   * 放行即把**既有两根进度指针**推到该关 —— 此后「已得入口」的证据就住在这两根指针里：
   * 后续章内解锁继续走“线性过一开一”，**不回看门票**（I7 棘轮：⛔ 因内容变更回收入口）。
   * ⛔ 新增布尔位、⛔ 碰星账（星是通关事实，归 `_persistProgress` 的收拢腿）。
   *
   * 幂等：目标已在解锁位内且恰为续玩点 ⇒ 不重复写档。无存档（未 `init` 的独立 play）⇒ 只动内存镜像。
   * 无身份槽（`''` = dev 导入草案，未过生成器）⇒ 不推指针（与 `_persistProgress` 同判据）。
   */
  unlockAcrossArc(index: number): void {
    // 试玩全开模式（debugAllowed && debugPlaytest）下临时放行全关，绝不推进真实存档进度位。
    if ((this._services?.env?.debugAllowed ?? true) && this._debugPlaytest) return;
    if (this._levels.length === 0) return;
    const clamped = Math.max(0, Math.min(index, this._levels.length - 1));
    const key = this._levelKeys[clamped] ?? '';
    if (key === '') return;
    if (clamped <= this._maxUnlockedIndex && clamped === this._lastPlayedIndex) return;
    this._maxUnlockedIndex = Math.max(this._maxUnlockedIndex, clamped);
    this._lastPlayedIndex = clamped;
    const save = this._save;
    if (!save) return;
    const maxKey = this._levelKeys[this._maxUnlockedIndex] ?? '';
    save.patch({
      maxUnlockedKey: maxKey !== '' ? maxKey : save.data.maxUnlockedKey,
      lastPlayedKey: key,
    });
    if (save.save()) this._onSaveWritten?.();
  }

  /**
   * 调试导入（WXG-T-179 · beads-studio）：将一关**已通过 BOOT 校验**的外部关卡
   * 追加到关表末尾并跳进去试玩。校验失败 ⇒ 返回错误串且**不改关表**（不伪造可玩态）。
   * 注：这是宿主侧调试通道，产物不入 `design/levels/`（入关走 `levels:sync`）。
   */
  importLevel(raw: BeadsLevelRaw): string[] {
    const errors = validateBeadsLevel(raw);
    if (errors.length) return errors;
    this._levels = this._levels.concat([raw]); // 一次性操作，非热路径（拷写避免改入参冻结数组）
    // 关表被重新装配 ⇒ 身份镜像同批重建（DEC-3：镜像与 `_levels` 同生命周期，
    // 这是除 BOOT 外唯一的装配点）。草案未过生成器 ⇒ 无 `uid`，该槽取 `''`（不入档）。
    this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));
    this.goToLevel(this._levels.length - 1);
    // EP12-S9（裁定②）：草案携 `skin`（**引用 id，不传数据本体**）⇒ 导入成功后应用。
    // ⛔ 以**本地注册表**复验，不信任自报值（K-064「谎报值不采信」判例形状）：
    // 已注册 ⇒ 应用；未注册 ⇒ **不拒收关卡本体**，回落默认肤 + 一次性告警。
    // 缺 `skin` 字段的旧草案 ⇒ 零影响（settings.skinId 原样保留）。
    if (typeof raw.skin === 'string') {
      if (skinById(raw.skin) !== undefined) {
        this._settings.applySkin(raw.skin);
      } else {
        warnUnregisteredSkin(raw.skin);
        this._settings.applySkin(DEFAULT_SKIN_ID);
      }
      this._settings.persist();
    }
    return [];
  }

  startSprint(): void { this._runFlow.startSprint(); }
  private _handleToggleAssist(): void { this._runFlow.handleToggleAssist(); }

  /**
   * 主菜单设置 overlay 复用 S9 开关（ux-spec v1.7 §2「设置 = overlay、复用 S9
   * 面板内容」，WXG-T-164 批0）：只受理 `toggle-*` 动作，相位无关（局外设置），
   * 与暂停面板共用同一批私有 setter ⇒ 两入口状态恒一致。非 toggle 动作零作用。
   */
  applySettingsAction(action: PausePanelAction): void {
    switch (action) {
      case 'toggle-debug-info':
        this.setDebugInfo(!this._settings.values.debugInfo);
        return;
      case 'toggle-debug-guides':
        this.setDebugGuides(!this._settings.values.debugGuides);
        return;
      case 'toggle-debug-playtest':
        this.setDebugPlaytest(!this._debugPlaytest);
        return;
      case 'toggle-assist':
        // EP15-S2：托管开关（`[WXG-T-1248]` 起 = 广告门统一入口 `_handleToggleAssist`，
        // 与暂停面板活路由同腿；未注入句柄的独立实例保留免费开关兼容档）。
        this._handleToggleAssist();
        return;
      default:
        this._settings.apply(action);
        return;
    }
  }

  startNormal(): void { this._runFlow.startNormal(); }
  // #endregion

  // #region state-machine 状态机构建（域实现见 `beads-game/state-machine-builder.ts`，Wave C5-R2c）
  private readonly _unsubs: (() => void)[] = [];
  // #endregion

  // #region boot-setup 启动订阅与关卡装配（域实现见 `beads-game/boot-setup-coordinator.ts`，Wave C5-R2c）
  private _setupLevel(index: number): void { this._bootSetup._setupLevel(index); }
  private _setupSprintRun(): void { this._bootSetup._setupSprintRun(); }
  private _loadStage(n: number): void { this._bootSetup._loadStage(n); }
  private _armPlaceActionBeat(row: number, col: number, batchId: number, pushedFlight: boolean, placedCount: number, isDirectFill: boolean): void { this._bootSetup._armPlaceActionBeat(row, col, batchId, pushedFlight, placedCount, isDirectFill); }
  private _onPlaceBatchLanded(batchId: number, row: number, col: number): void { this._bootSetup._onPlaceBatchLanded(batchId, row, col); }
  private _breakPlaceCombo(reason: 'wrong' | 'timeout'): void { this._bootSetup._breakPlaceCombo(reason); }
  // #endregion

  // #region step-loops-hints 逐帧推进与提示（域实现见 `beads-game/step-hint-coordinator.ts`，Wave C5-R2b）
  private _stepPlaying(dt: number): void { this._stepHint._stepPlaying(dt); }
  private _resetIdleHint(): void { this._stepHint._resetIdleHint(); }
  private _resetSelectedIdle(resetKey = false): void { this._stepHint._resetSelectedIdle(resetKey); }
  private _unplacedTotal(): number { return this._stepHint._unplacedTotal(); }
  private _noteWrongTap(): void { this._stepHint._noteWrongTap(); }
  private _noteBlindTap(): void { this._stepHint._noteBlindTap(); }
  private _cancelSelectionOnVoid(tapX?: number, tapY?: number): boolean { return this._stepHint._cancelSelectionOnVoid(tapX, tapY); }
  private _recomputeLayout(): void { this._stepHint._recomputeLayout(); }
  private _routeTap(x: number, y: number): void { this._stepHint._routeTap(x, y); }
  // #endregion

  // #region panels-rank-ad 面板榜单与广告奖励（域实现见 beads-game/panels-rank-ad-coordinator.ts）
  // ─────────────────────────────────────── 相位面板（ADR-0033 边界② / WXG-T-440）

  /**
   * `[WXG-T-440]` 注入面板命中委托（壳在拿到 `UiRoot` 后调一次）。
   *
   * 生产壳注入的闭包 = 「先 `syncPhase` 对账，再 `UiRoot.hitTest`」⇒ 命中与渲染出自**同一张路由表**。
   * ⛔ Node 侧测试不注入 ⇒ 仍是自带 `PanelRouter`（169 处 `tapDesign` 用例零改动）。
   */
  setPanelPresenter(hit: (phase: BeadsPhase, x: number, y: number) => boolean): void {
    this._panelHit = hit;
  }

  routePanelTap(phase: BeadsPhase, x: number, y: number): boolean { return this._panelsRankAd.routePanelTap(phase, x, y); }
  tapRankPanel(x: number, y: number): boolean { return this._panelsRankAd.tapRankPanel(x, y); }
  openRank(board: RankBoard, key: string): void { this._panelsRankAd.openRank(board, key); }
  async _openRankWithAuth(board: RankBoard, key: string, provider: OpenDataAuthProvider): Promise<void> { await this._panelsRankAd._openRankWithAuth(board, key, provider); }
  private async _openRankSettings(): Promise<void> { await this._panelsRankAd._openRankSettings(); }
  openLevelRank(): void { this._panelsRankAd.openLevelRank(); }
  openDailyRank(): void { this._panelsRankAd.openDailyRank(); }
  closeRank(): void { this._panelsRankAd.closeRank(); }
  get rankOpen(): boolean { return this._panelsRankAd.rankOpen; }
  get rankInteractive(): boolean { return this._panelsRankAd.rankInteractive; }
  rankContains(x: number, y: number): boolean { return this._panelsRankAd.rankContains(x, y); }
  rankView(): RankPanelView { return this._panelsRankAd.rankView(); }
  updateRank(dt: number): void { this._panelsRankAd.updateRank(dt); }
  hitRank(x: number, y: number): RankPanelAction | null { return this._panelsRankAd.hitRank(x, y); }
  tapRank(action: RankPanelAction): void { this._panelsRankAd.tapRank(action); }
  private _requestPause(intent: 'manual' | 'system'): void { this._panelsRankAd._requestPause(intent); }
  private _hudDy(): number { return this._panelsRankAd._hudDy(); }

  /**
   * Execute a resolved panel action. Buttons that change the world leave PAUSED
   * (→ PLAYING directly, never through GAME_OVER, §8-3); the audio toggles only
   * write the setting (§8-4) and leave the phase untouched.
   */
  private _applyPanelAction(action: PausePanelAction): void {
    this._sfx(AUDIO_CLIP_UI_TAP);
    switch (action) {
      case 'resume':
        this._machine.transition('playing');
        return;
      case 'restart':
        // 重玩本关会重复扣心并丢失当前进度：先走统一二次确认态。
        this._confirmAction = 'restart';
        this._setFailConfirming(true);
        return;
      // 设置类动作：只写设置 + 经 snapshot 回显（不切相位、不推计时；toggle-vibrate 的真机
      // vibrateShort 属平台适配层，批0 不接）。与主菜单设置 overlay 共用 `GameSettings.apply`。
      case 'toggle-bgm':
      case 'toggle-sfx':
      case 'toggle-reduce-motion':
      case 'toggle-large-text':
      case 'toggle-vibrate':
      case 'toggle-ghost-symbol':
      case 'toggle-smart-auto-select': // [WXG-T-1151 · T-Fix-01] 设置弹窗「智能续选」开关转发
      case 'cycle-bead-style':
      case 'cycle-bead-size':
      case 'cycle-skin':
        this._settings.apply(action);
        return;
      case 'toggle-debug-info':
        // pause-settings v1.6 §2.2：只写设置 + 经 snapshot 回显（不切相位），真机 QA 无 console 时的性能诊断入口。
        this.setDebugInfo(!this._settings.values.debugInfo);
        return;
      case 'toggle-assist':
        // `[WXG-T-1248]` 暂停面板托管行活路由（此前落 default 零响应；广告门统走 `_handleToggleAssist`）。
        this._handleToggleAssist();
        return;
      case 'go-menu':
        // 回主菜单：先进入统一二次确认态，确认后才上报意图切屏（本局棋盘不保留）。
        this._confirmAction = 'menu';
        this._setFailConfirming(true);
        return;
      case 'start-sprint':
        // U1 secondary entry: leave PAUSED straight into a fresh sprint run.
        this._mode = 'sprint';
        this._setupSprintRun();
        this._machine.reset('playing');
        return;
      default:
        return;
    }
  }

  private _openClearPanel(): void { this._panelsRankAd._openClearPanel(); }
  private _stepLevelClear(dt: number): void { this._panelsRankAd._stepLevelClear(dt); }
  private _stepFinish(dt: number): void { this._panelsRankAd._stepFinish(dt); }
  private _isArcFinalIndex(index: number): boolean { return this._panelsRankAd._isArcFinalIndex(index); }
  private _finishRowCount(): number { return this._panelsRankAd._finishRowCount(); }
  private _finishFirstLevel(): number { return this._panelsRankAd._finishFirstLevel(); }
  private _advanceAfterClear(): void { this._panelsRankAd._advanceAfterClear(); }
  private _startSprintRun(): void { this._panelsRankAd._startSprintRun(); }
  private _resetLevelForArtifact(): void { this._panelsRankAd._resetLevelForArtifact(); }
  private _clearReviveBookkeeping(): void { this._panelsRankAd._clearReviveBookkeeping(); }
  _adPlacementFor(kind: AdFlowKind): string { return this._panelsRankAd._adPlacementFor(kind); }
  private _onAdDismissed(): void { this._panelsRankAd._onAdDismissed(); }
  private _onAdError(): void { this._panelsRankAd._onAdError(); }
  private _onAdRewarded(): void { this._panelsRankAd._onAdRewarded(); }
  _continueFromReward(): void { this._panelsRankAd._continueFromReward(); }
  // #endregion

  // #region place-persist-onboarding 落子结算与引导落盘（落子/阶段/冲刺/引导域实现见 `beads-game/board-interaction-coordinator.ts`，Wave C5-R2b）
  private _placeSelected(row: number, col: number): boolean { return this._boardInteraction._placeSelected(row, col); }
  private _completeStage(): void { this._boardInteraction._completeStage(); }
  private _recordSprintEnd(): void { this._boardInteraction._recordSprintEnd(); }

  // ──────────────────────────────────────────────── S9 settings & audio channels

  /** 音频请求门（实现与限流分档见 `GameSettings.sfx`；[WXG-T-1147] opts = 触底拍地板/变调透传；[WXG-T-1167] +volume）。 */
  private _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void {
    this._settings.sfx(clipId, opts);
  }

  /** Normal-mode clear → unlock progression (write on key events only). */
  private _persistProgress(): void {
    // 影子沙箱（ADR-0038 DEC-2-2）：结算链在结构上不写档。
    if (this._replaySandbox) return;
    // 试玩全开模式（debugAllowed && debugPlaytest）下不推进真实解锁位、不污染星账/存档。
    if ((this._services?.env?.debugAllowed ?? true) && this._debugPlaytest) return;
    const save = this._save;
    if (!save) return;
    const levelCount = this._levels.length;
    // 0-based：过关 ⇒ 下一关（夹到关表末位）。
    const rawNext = Math.min(this._levelIndex + 1, levelCount - 1);
    // `[WXG-T-345]` S-4 **跨章推进钳制**（ADR-0034 §6 S-4 / §6.1 M-15）：门票只在章界那一刻
    // 参与解锁位推进 —— 回调不放行 ⇒ 解锁位停在当前关（本章末关），⛔ 越界把下一章首关白送。
    // 星账照写（关卡已通是事实）；「已得入口」的证据只住两根指针 ⇒ 运行期⛔ 回看门票（I7）。
    const blocked =
      rawNext !== this._levelIndex &&
      this._canAdvanceAcrossArc !== undefined &&
      !this._canAdvanceAcrossArc(this._levelIndex, rawNext);
    const nextIndex = blocked ? this._levelIndex : rawNext;
    const nextKey = this._levelKeys[nextIndex] ?? '';
    // 解锁位**只增不减**（I7 棘轮 D）；右值取自身份表，⛔ 数值位置。
    const maxIndex = Math.max(this._maxUnlockedIndex, nextIndex);
    const maxKey = this._levelKeys[maxIndex] ?? '';
    // 无身份槽（`''` = beads-studio 导入草案）不入档、不推进指针：草案未过生成器无 uid，
    // 写空串会把指针打回兜底（降级登记，非发布路径）。
    if (maxKey !== '') this._maxUnlockedIndex = maxIndex;
    if (nextKey !== '') this._lastPlayedIndex = nextIndex;
    // [WXG-T-1153 · TODO-FLOW-06] 普通模式过关兜底退场：`onboarded` 并入本次 patch，
    // 零额外 `save()` 调用（结算帧写档次数不变，守 `save-identity-boot` §8-9 判据）。
    const completeOnboarding = this._mode === 'normal' && !this._onboardDone;
    save.patch({
      maxUnlockedKey: maxKey !== '' ? maxKey : save.data.maxUnlockedKey,
      lastPlayedKey: nextKey !== '' ? nextKey : save.data.lastPlayedKey,
      // S8 §2.2 `stars` / §8-2：每关历史最高星（max 在过关记分处取，这里只负责落档）。
      // ADR-0034 **DEC-3** 的第二条边界换算（收拢，每局 ≤1 次）：下标镜像 → 身份账；
      // 无身份槽（`''`，dev 导入草案）不入档。⛔ 不在本路径构造 `levelKeys`（只读镜像）。
      starsByUid: collapseStars(this._starsByLevel, this._levelKeys),
      // v6 品质分最佳账：稀疏镜像的浅拷贝（⛔ 直接把可变态交给存档层 ⇒ 避免别名）。
      settleBestByUid: { ...this._settleBestByUid },
      // `[WXG-T-1291]` 单关历史最高连击账（稀疏镜像浅拷贝；同批 patch / save 落盘）。
      bestComboByUid: { ...this._bestComboByUid },
      // v7 首通账同次 patch / save 落盘（复刷不覆写；⛔ 不增加写盘次数）。
      firstClearByUid: { ...this._firstClearByUid },
      ...(completeOnboarding ? { onboarded: true } : {}),
    });
    if (completeOnboarding) this._onboardDone = true;
    if (save.save()) this._onSaveWritten?.();
  }

  private _onOnboardingDirectFill(placedCount: number): void { this._boardInteraction._onOnboardingDirectFill(placedCount); }
  // #endregion

  // #region hit-testing-tray 命中测试与托盘门控
  // ───────────────────────────────────────────────────────────── hit testing

  /** Nearest grid cell within the camera-scaled hit area (ties → smaller row).
   *  Delegates to `tuning::hitGridCell` so gameplay and the layout⇄hit regression
   *  test share one implementation (WXG-T-169 / ADR-0015). */
  /**
   * `[WXG-T-1082]` 托盘**绘制行数**（含「预览虚线行」）—— 与 `drawTray` 同一口径。
   * 槽位随面板底板排布后，行数会位移槽心 ⇒ 命中 / 视图 / 测试必须共用本式，⛔ 不得各自推导。
   */
  /**
   * `[WXG-T-1291 · spec §3.1]` 托盘可扩槽**单源门控**（禅意模式锁 12 槽；无广告位时首档 12 → 24 限免可点，
   * 24 → 48 仍仅在广告位可用时出现）：
   * 视图 `drawTray`、命中 `hitTraySlot`、`snapshotSource.trayCanExpand`、HudRouter / ControlMap 热区
   * 一律走本方法，根治 `rows=1` 渲染 vs `rows=2` 命中错位 48px 的 P1 缺陷。
   */
  private _trayCanExpand(): boolean {
    if (this._mode === 'zen' || !this._tray.canExpand) return false;
    if (this._debugPlaytest || isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.trayExpand)) {
      return true;
    }
    // 无广告位：仅首档 12 → 24 保留限免入口；24 → 48 仍按广告位门控隐藏。
    return this._tray.capacity === TRAY_BASE_SLOTS;
  }

  /** 限免扩槽态（无广告位且处于首档 12 → 24）：`drawExpandButton` 据此换「限免」文案/▶ 图标。 */
  private _trayExpandFree(): boolean {
    return this._mode !== 'zen'
      && this._tray.canExpand
      && this._tray.capacity === TRAY_BASE_SLOTS
      && !isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.trayExpand);
  }

  private _trayDrawRows(): number {
    const unlocked = Math.ceil(this._tray.capacity / TRAY_COLS);
    return unlocked + (this._trayCanExpand() && trayPreviewFits(unlocked) ? 1 : 0);
  }

  /** `[WXG-T-1089]` 见 {@link InputRouterHost.hitBoardCellAt}：起手域扩展用。 */
  hitBoardCellAt(x: number, y: number): boolean {
    return this._hitGridCell(x, y) !== null;
  }

  private _hitGridCell(x: number, y: number): { row: number; col: number } | null {
    // `[WXG-T-1087 · 用户 2026-11-26 令]`「点到**不覆盖在珠面上的**控件区域，事件要透传到珠面」
    // ⇒ 拦截范围按**控件实际遮挡的矩形**判，⛔ 不是按整条带封死（上版夹 `y < PUZZLE_BAND.yMin`
    // 把面板**左右两侧**的空白也一起封了，而那里能看见下面的珠面，点上去应当透传）。
    // 当前只拦「托盘面板矩形」：白瓷面板在视觉上遮住它覆盖的那片盘面 ⇒ 该片不该再被点中；
    // 面板之外（含左右空白、面板与道具卡之间）一律透传，命中照常落盘面格。
    // ⚠ 道具卡 / HUD 面板同理，但它们各自已有独立命中链且互不重叠，本单不动。
    const lay = trayLayout(this._trayDrawRows(), this.tuning.width);
    if (
      x >= lay.panelX && x <= lay.panelX + lay.panelW &&
      y >= lay.panelBottom && y <= lay.panelBottom + lay.panelH
    ) {
      return null;
    }
    return hitGridCell(this._layout, this._board.camera.zoom, x, y);
  }
  // #endregion

  // #region debug-skin-panel-api 调试开关与装扮接口（域实现见 beads-game/panels-rank-ad-coordinator.ts）
  setZoomForDebug(zoom: number): void { this._panelsRankAd.setZoomForDebug(zoom); }
  setDebugOutlines(on: boolean): void { this._panelsRankAd.setDebugOutlines(on); }
  setColorCueMode(mode: ColorCueMode): void { this._panelsRankAd.setColorCueMode(mode); }
  setDebugInfo(on: boolean): void { this._panelsRankAd.setDebugInfo(on); }
  toggleDebugFlag(bit: number): boolean { return this._panelsRankAd.toggleDebugFlag(bit); }
  setDebugGuides(on: boolean): void { this._panelsRankAd.setDebugGuides(on); }
  setDebugPlaytest(on: boolean): void { this._panelsRankAd.setDebugPlaytest(on); }
  wearSkin(skinId: string): void { this._panelsRankAd.wearSkin(skinId); }
  wearBeadStyle(styleId: string): void { this._panelsRankAd.wearBeadStyle(styleId); }
  wearVfxTheme(id: string): void { this._panelsRankAd.wearVfxTheme(id); }
  debugHitCell(x: number, y: number): { row: number; col: number } | null { return this._panelsRankAd.debugHitCell(x, y); }
  debugCellCenter(row: number, col: number): { x: number; y: number } | null { return this._panelsRankAd.debugCellCenter(row, col); }
  get dragging(): boolean { return this._panelsRankAd.dragging; }
  get gliding(): boolean { return this._panelsRankAd.gliding; }
  debugGestureState(): Record<string, number | boolean> { return this._panelsRankAd.debugGestureState(); }

  // ─────────────────────────────────────────────────────────────── snapshot

  private _lastStars = 0;
  /** 本局结算发豆结果（§3.14 v1.81）；`null` ⇒ 面板不画该行。每局 `level-clear` 重算。 */
  private _clearCoins: ClearCoinGrant | null = null;
  /**
   * `[WXG-T-945]` 本局实际已用秒数（`level-clear` 当刻冻结）。
   * = 本局时钟（`timer.total`，含 2★/3★ 档缩放）+ 续时加时 − 剩余；结算面板只读它。
   */
  private _clearElapsed = 0;
  /**
   * `[WXG-T-1231]` 本局（普通关）匠人订单结算态：达成时为订单标题，否则 `''`
   * （快照 `clearArtisanOrderTitle` 的真源；`_setupLevel` / `_setupSprintRun` 复位）。
   */
  private _clearArtisanOrderTitle = '';
  /** `[WXG-T-1231]` 本局匠人订单是否**首次**落账（`true` ⇒ 结算印「匠人订单达成」，复达印「匠人徽记」）。 */
  private _clearArtisanOrderFirst = false;
  /** `[WXG-T-1360]` 渐进结算扩展（壳层 `setClearProgressiveMeta` 写入；`_setupLevel` / `_setupSprintRun` 复位）。 */
  private _clearApprenticeUnlockLine = '';
  private _clearNextTeaserLine = '';
  private _clearSkinsShortcutVisible = false;
  private _clearPostcardShareVisible = false;

  /** Last normal-mode clear's stars (view convenience). */
  get lastStars(): number {
    return this._lastStars;
  }

  /** `[WXG-T-1231]` 本局达成匠人订单的标题（`''` = 未达成，结算木牌零命令）。 */
  get clearArtisanOrderTitle(): string {
    return this._clearArtisanOrderTitle;
  }

  /** `[WXG-T-1231]` 本局匠人订单是否首次落账（`clearArtisanOrderTitle === ''` 时无意义）。 */
  get clearArtisanOrderFirst(): boolean {
    return this._clearArtisanOrderFirst;
  }

  /**
   * `[WXG-T-1360]` 写入结算渐进扩展（学徒文案 / 下关预告 / 两枚快捷钮显隐）。
   * 仅壳层在 progressive 模式 `level-clear` 当刻调用；非 progressive 不调 ⇒ 字段保持中性零命令。
   */
  setClearProgressiveMeta(meta: ClearProgressiveMeta): void {
    this._clearApprenticeUnlockLine = meta.apprenticeUnlockLine;
    this._clearNextTeaserLine = meta.nextTeaserLine;
    this._clearSkinsShortcutVisible = meta.skinsShortcutVisible === true;
    this._clearPostcardShareVisible = meta.postcardShareVisible === true;
  }

  /** 本关 C7 结算分（局内不显示；排行/段位与测试读它，§8-2）。 */
  get lastSettleScore(): number {
    return this._lastSettleScore;
  }

  /** S7 结算面板逻辑（暴露给测试；只读用法，写路径走两个按钮动作）。 */
  get clearPanel(): ClearPanel {
    return this._clearPanel;
  }

  /** S7 通关画面逻辑（暴露给测试；只读用法，写路径走两个按钮动作）。 */
  get finishPanel(): FinishPanel {
    return this._finishPanel;
  }

  /** S7 冲刺结算面板逻辑（暴露给测试；只读用法，写路径走两个按钮动作）。 */
  get sprintSettle(): SprintSettlePanel {
    return this._sprintSettle;
  }

  /** S7 连击特效状态（暴露给测试；只读）。`null` = 当前无特效。 */
  get comboVfx(): { kind: ComboVfxKind; tier: number; elapsedMs: number } | null {
    return this._fx.comboVfx;
  }
  // #endregion

  // #region combo-solver-fx 连击与解环特效
  /**
   * [WXG-T-1286 · 用户授权随迁] 排空本单新增连击表现池（工艺飘字 + 续连微脉冲）——
   * 封箱夹具静态帧回归零漂移前提，见 `FeedbackFx.clearComboPresentations` 头注。
   * `[WXG-T-1291 · K-253 随迁]` 心流胶囊 / Fever 盘缘随 `_placeStreak` 与窗口常驻（Lv4 窗
   * 1.5s > 封箱 0.55s 固定预算），静态帧排空一并清零连击态；不动峰值 `_maxPlaceCombo`
   * 与已到账加时账（⛔ 不改封箱夹具/期望 sha/kinds/total）。
   */
  clearComboPresentations(): void {
    this._placeStreak = 0;
    this._placeWindow = 0;
    this._placeWindowMax = 0;
    this._retrieveExtendedSincePlace = false;
    this._placeTier = 0;
    this._fx.clearComboPresentations();
  }

  /**
   * G7 轻压起播入口（`assets-spec §1.6.7`）：void（谜面外形格）/ 越界在此守卫；门内不放音。
   */
  private _armDeniedFx(row: number, col: number): void {
    const cell = this._grid.cell(row, col);
    if (!cell || cell.void) return; // §1.6.7 非触发集：越界 / `.` 外形格
    if (this._fx.armDenied(row, col)) this._sfx(AUDIO_CLIP_DENIED);
  }

  /**
   * [T-244 十六批] 某色的**全部珠子各归其位** ⇒ 发一条单色齐备提示（十八批 = 三档表达同一个时机、
   * 同一参与集，只换渲染通道：`jump` 逐列跳 / `pulse` 亮一档 / `lock` 常驻环）。
   *
   * 判据（单向即充分）：每个**底色为 C** 的可填格都已填着 C 珠。
   * 充分性 = 关卡不变式「C 珠总数 == 底色 C 的格数」（`validateBeadsLevel` 静态校验）
   * ⇒ 全格填对 ⇒ 不存在歪在他格或留在托盘的 C 珠。锁定/镂空格底色恒 0 ⇒ 天然不参与。
   *
   * 触发点 = `bead:placed`（放置是全库唯一能让某色「由缺变齐」的边，且各条放置路径——
   * 单颗 / 组填 / 盘内移动 / 解环器——都已汇流到这条事件）⇒ 无需逐帧轮询。
   * 代价 O(rows×cols) 落在**输入路径**（非每帧热路径），单循环零分配。
   *
   * 单调性 ⇒ 每色至多触发一次：就位珠是终态（`retrieve` 拒绝 ⇒ 齐了不会再缺）。
   * [T-244 十八批] `_colorLockMask` 不是「防重触发」位图（单调性已保证），而是 `lock` 档的
   * **常驻表达**载体（齐了就得一直看得出来）。
   *
   * ⛔ 全盘达成时不臂：那一帧 `level-clear` 的 G4 全场波浪已在放（本色珠是其子集）
   *   ⇒ 同一格同帧两条同形语言会互相覆写（`view-model` 里 G4 优先级在前）。
   *   （锁定位图仍不置 ⇒ 全盘那一帧已无需单色信号。与 G4 同判例。）
   */
  private _maybeColorCue(colorIdx: number, row: number, col: number): void {
    if (colorIdx <= 0 || this._grid.isComplete()) return;
    const grid = this._grid;
    for (let i = 0; i < grid.rows; i++) {
      for (let j = 0; j < grid.cols; j++) {
        const cell = grid.cell(i, j);
        if (!cell || cell.void || cell.colorIdx !== colorIdx) continue;
        if (cell.state !== 'filled' || cell.beadColorIdx !== colorIdx) return; // 本格还缺 ⇒ 未齐
      }
    }
    // `[WXG-T-1317]` 清色奖秒（普通公式腿与 Boss 恒 8s）已删除 ⇒ 清齐仅保留视觉锁色表达；
    // 加时唯一来源 = 心流 combo 高阶奖励（见 `_armPlaceActionBeat`）。
    this._fx.markColorAligned(colorIdx);
    // `[T-Fix-03 · spec §3.5]` 同帧挂单色齐备深红烫环（代表格 = 本次落子格；坐标无效 ⇒
    // `FeedbackFx` 不起播）。全盘收官已在上方 `isComplete()` 早退 ⇒ 不与其他全场语言叠加。
    this._fx.armColorCompleteRing(row, col, colorIdx);
  }
  // #endregion

  // #region snapshot-projection 快照投影与事件出口
  /** 每关历史最好星级（`0` = 未通关）—— 通关画面总览的数据源（测试读它）。 */
  get starsByLevel(): readonly number[] {
    // 内部按需写入（稀疏）；对外一律**稠密**（未通关 = 0），与快照同一契约。
    const out: number[] = [];
    for (let i = 0; i < this._levels.length; i++) out.push(this._starsByLevel[i] ?? 0);
    return out;
  }

  private _syncSnapshot(): void {
    // `[WXG-T-1130]` `[slotdbg]` 日志跟着 `debugInfo` 走 ⇒ 生产档快照投影零 console 写入。
    projectSnapshot(this._snapshot, this._snapshotSource, this.debugInfo);
    this._applyDragResidual();  // [WXG-T-1081] post-project：只覆写 snapshot 可写字段
  }

  /**
   * [WXG-T-1081] 拖拽期间零固定步帧的呈现残差。
   *
   * 固定步率 60 Hz，宿主可达 120 Hz；每两渲染帧之间可能没有固定步（WXG-T-1076
   * 探针已实测出 0 步帧），相机 offsetX/Y 只在 `game.update → applyPan` 里推进，
   * 于是「一帧不动、下一帧走两倍」——帧耗时稳定但看着卡。
   *
   * 本方法在 `projectSnapshot` 之后，把 `InputManager.snapshot.dx/dy`（已推入但
   * 尚未被任何固定步消费的屏幕像素差）折算到设计坐标，叠加到 snapshot 的
   * `gridLeft/gridTop`（渲染器实际读的字段），使画面与手指同步。下一次固定步的
   * `applyPan → _recomputeLayout → projectSnapshot` 覆写回权威值，残差自动归零。
   * ⛔ 不 mutate `_cam`（L5：渲染不持游戏状态）；`GridLayout.left/top` 是 readonly，
   * 残差也只能打在 snapshot 上。
   *
   * 非拖拽 / 抬手帧直接早退 ⇒ snapshot 保持权威值，不留残影。
   */
  private _applyDragResidual(): void {
    if (!this._services) return;  // init 前安全
    if (!this._board.tapActive || !this._board.tapMoved) return;  // 非拖拽
    const s = this._services.input.snapshot;
    if (!s || (s.dx === 0 && s.dy === 0)) return;  // 无残差
    // screen dx/dy → design：/ scale、y 翻向（与 boardHeld 的 applyPan 同口径）
    const scale = this._services.viewport.fit.scale || 1;
    const snap = this._snapshot;
    snap.gridLeft += s.dx / scale;
    snap.gridTop += -s.dy / scale;
    // `[WXG-T-1091 · 用户 2026-11-26]` 残差叠加必须**再夹一次边界**：本方法跑在
    // `projectSnapshot` 之后、绕过 `clampCamera` ⇒ 拖动跟手的那几帧会把盘面推出「至少 4 格可见」
    // 的区间（用户实测「左右拖动/缩放时没有保住 4 格」）。这里按同一口径把 `gridLeft/gridTop`
    // 夹回可见区间：与 `clampCamera` 的 `MIN_VISIBLE_CELLS × pitch` 同源（`gridPitch` 已含 zoom）。
    const minVis = MIN_VISIBLE_CELLS * snap.gridPitch;
    const bw = snap.gridCols * snap.gridPitch;
    const bh = snap.gridRows * snap.gridPitch;
    const xLo = minVis - bw;
    const xHi = DESIGN_W - minVis;
    if (xLo <= xHi) snap.gridLeft = Math.min(xHi, Math.max(xLo, snap.gridLeft));
    // `[WXG-T-1105]` 纵向窗口同 `clampCamera`：**整屏高**（`liveDesignHeight()`），上下边各留 4 格。
    const yLo = minVis;
    const yHi = liveDesignHeight() - minVis + bh;
    if (yLo <= yHi) snap.gridTop = Math.min(yHi, Math.max(yLo, snap.gridTop));
  }

  /**
   * 事件总线出口 + 触觉映射（WXG-T-403）。
   *
   * 特定事件自动衍生一条 `haptic:trigger` 意图，由 shell 订阅 gated by
   * `vibrateOn` 再调 `services.haptic?.()`。kind 映射表：
   * - bead:placed → light（轻触放珠）
   * - bead:rejected → heavy（碰撞反弹）
   * - combo:up → medium（连击递进）
   * - combo:break → heavy（连击断裂）
   * - level:cleared → success（过关）
   * - level:failed → warning（失败）
   * - powerup:used → medium（道具触发）
   *
   * haptic:trigger / settings:* / meta:* / game:* / timer:* / tray:* /
   * sprint:* → 不衍生（要么是元事件要么是已经过细或已被消费过的事件）。
   */
  private _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void {
    if (!this._services) return;
    const bus = this._services.events as unknown as {
      emit: (type: string, payload: unknown) => void;
    };
    bus.emit(type as string, payload);
    // 衍生 haptic —— 防 haptic:trigger 自身递归（映射表迁至 effects-dispatch.ts::hapticKindFor）
    if (type === 'haptic:trigger') return;
    // [WXG-T-1166 · TODO-AV-03] 普通模式停顿超时 = 中性回落 ⇒ 跳过 `heavy` 震动派生
    //（总线 `combo:break` 事件已在上方照常 emit，`place-combo.test.ts` 契约零改动）。
    if (
      type === 'combo:break' &&
      this._mode !== 'sprint' && // [WXG-T-1189] 禅意同普通：停顿断连静默（去震门）
      (payload as { reason?: string }).reason === 'timeout'
    ) {
      return;
    }
    // `[WXG-T-1154 · P0-4]` 批量落子进行中：`bead:placed` 帧 0 重复震动改由触底拍统一
    // 按「首拍 / 每 2 颗 / 末拍」节奏触发 light（⛔ 帧 0 抢跑 ⇒ 首拍提前 ~140ms）。
    if (type === 'bead:placed' && this._fx.groupLanding) return;
    const kind = hapticKindForMaterial(
      type as string,
      this._settings.values.beadStyle,
      payload,
      this._mode === 'normal',
    );
    if (kind !== undefined) {
      bus.emit('haptic:trigger', { kind });
    }
  }

  // #region f5a-wiring-anchor F5a 编译期引用锚（WXG-T-1408）
  // 锚永不调用：构造装配体迁出 `beads-game/wiring/` 后，仅被窄宿主接口引用的私有成员
  // 类内读点归零 ⇒ noUnusedLocals 误报；本锚补编译期读点，纯属性 / 函数引用零副作用
  //（⛔ 不执行任何方法体）。下一行抑制本锚自身的「私有静态成员本类零调用」告警。
  // @ts-ignore TS6133 —— 仅编译期锚，无运行时调用（Cocos strict:false 下该抑制为无害空操作）
  private static __f5aWiringAnchor(g: BeadsGame): readonly unknown[] {
    return [
      g._abandoned, g._adKind, g._advanceAfterClear, g._applyPanelAction, g._apprenticeFlowHandedOff, g._apprenticeFlowSeal, g._armDeniedFx, g._armDirectFillHintForColor,
      g._armPlaceActionBeat, g._armSmartSelect, g._beadLod, g._blindStreak, g._boardTaps, g._breakPlaceCombo, g._buyConfirmModal, g._canStartRun,
      g._canWatchDoubleCoinAd, g._canWatchStaminaAd, g._cancelSelectionOnVoid, g._cancelSmartSelect, g._capsuleBottom, g._castFreezeCountThisLevel, g._castFreezeRemainingSec, g._clearApprenticeUnlockLine,
      g._clearCoins, g._clearDifficultyMul, g._clearDoubled, g._clearElapsed, g._clearHint, g._clearIsNewBest, g._clearNextTeaserLine, g._clearPanelAgeMs,
      g._clearPanelPending, g._clearReviveBookkeeping, g._clearStarsAnnounced, g._clock, g._clockArmed, g._comboBonusMilestoneCount, g._comboBonusSec, g._comboBonusTimeGivenMask,
      g._completeStage, g._confirmAction, g._consumedTap, g._controls, g._countAction, g._crashIO, g._dailyDateKey, g._dailySavedLevelIndex,
      g._dbgProbed, g._dbgSegmented, g._debugExpanded, g._debugFlags, g._debugOutlines, g._failConfirming, g._failHint, g._failStreakCount,
      g._failStreakLevelKey, g._finishAllClear, g._finishEndIndex, g._finishFirstLevel, g._finishNextArcOpen, g._finishReturnToClear, g._finishRowCount, g._finishRowsAnnounced,
      g._finishStartIndex, g._flowModifiers, g._flowRaw, g._frameMs, g._frameSeq, g._freezeRemainingSec, g._freezeThawWarned, g._freezeTotalSec,
      g._getPowerupBalance, g._getPowerupInventory, g._hasApprenticeFlow, g._hasEmptyOfColor, g._hintElapsedMs, g._hintTone, g._hintTotalMs, g._hintTtlMs,
      g._hourglassInventoryCount, g._hud, g._hudDy, g._hydrateLedgerMirrors, g._idleAvoidMask, g._idleHintCount, g._idleMs, g._idleNeedMs,
      g._idlePicks, g._inRunGuidesEnabled, g._isArcFinalIndex, g._isReplayAvailable, g._lastAnyHintMs, g._lastLayoutZoom, g._lastReportedRankTotal, g._lastSelectedKey,
      g._lastValidActionMs, g._loadStage, g._locateCooldownMs, g._locateScratch, g._maybeColorCue, g._maybeGuideBlockedZeroEmpty, g._menuDailyDateKey, g._noBootAssembly,
      g._noteBlindTap, g._noteWrongTap, g._onAdDismissed, g._onAdError, g._onAdRewarded, g._onAdRewardedAny, g._onAfterClearAdvance, g._onArtisanOrderComplete,
      g._onClearCoins, g._onConsumePowerupInventory, g._onDailyClear, g._onDoubleClearCoins, g._onHourglassPurchase, g._onMenuRequest, g._onOnboardingDirectFill, g._onOpenSkinsFromClear,
      g._onPlaceBatchLanded, g._onPowerupFreeSpent, g._onPowerupPurchase, g._onReplayRequest, g._onShareClearPostcard, g._onShareRequest, g._onStaminaRefill, g._onZenClear,
      g._onboardPlacedBeads, g._onboardPlacedGroups, g._openClearPanel, g._openDataProvider, g._openRankSettings, g._openingHintMs, g._openingTagText, g._ownsSkin,
      g._ownsVfxTheme, g._panelHit, g._panelRouter, g._pendingAdPowerup, g._pendingCombos, g._pendingRunStart, g._persistProgress, g._placeSelected,
      g._placeStreak, g._placeTier, g._placeUpFrame, g._placeWindow, g._placeWindowMax, g._powerupBarVisible, g._powerupInputs, g._pressedButton,
      g._recomputeLayout, g._recordSprintEnd, g._refreshApprenticeFlow, g._replayRevived, g._reportPowerupCommand, g._resetIdleHint, g._resetLevelForArtifact, g._resetSelectedIdle,
      g._retrieveExtendedSincePlace, g._reviveAdUsable, g._reviveAvailable, g._routeTap, g._runClockMs, g._runFlowScore, g._runSmartSelect, g._safeBottom,
      g._safeTop, g._saveKey, g._selectedIdleFired, g._selectedIdleMs, g._setupLevel, g._share, g._smartBounds, g._smartColor,
      g._smartMask, g._smartMs, g._smartPath, g._smartRefCol, g._smartRefRow, g._solverFx, g._spawner, g._sprintBestStage,
      g._starJudgeBonusSec, g._startSprintRun, g._stepFinish, g._stepLevelClear, g._stepPlaying, g._trayExpandFree, g._trayFullRejected, g._trialArmedInRun,
      g._triggerTrayFullAlert, g._tryShowInRunGuide, g._uiTick, g._unplacedTotal, g._unsubs, g._urgentVisual, g._wrongStreak, g._zenSavedLevelIndex,
      g.actionsThisLevel, g.activeBeadStyle, g.assistAdsLeft, g.calmOfferAvailable, g.cancelPowerupBuy, g.clearDoubleAvailable, g.clearTrialBeadStyle, g.closeFinish,
      g.confirmPowerupBuy, g.dismissInRunGuide, g.elapsedPlayingMs, g.enterNextArc, g.hitBoardCellAt, g.locateSelectedTrayTarget, g.openDailyRank, g.openLevelRank,
      g.palette, g.requestDoubleCoins, g.requestHourglassFromHud, g.requestRevive, g.requestTrayExpand, g.restartRun, g.retrieveSelectedGroup, g.retryLevel,
      g.revived, g.routePanelTap, g.selectBoardBead, g.selectTraySlot, g.setAssist, g.settleBestForLevel, g.startNormal, g.takeOverFromBot,
      g.tapDebugPanel, g.tapsThisLevel, g.toggleDebugFlag, g.triggerLocateHint, g.usePowerup, g.watchPowerupAd,
    ];
  }
  // #endregion
}

/** Convenience factory used by the dev harness and tests. */
export function createBeadsGame(options: BeadsGameOptions = {}): BeadsGame {
  return new BeadsGame(options);
}
// #endregion

