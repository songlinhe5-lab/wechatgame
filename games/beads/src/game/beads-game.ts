/**
 * BeadsGame — 权威玩法状态持有者（WXG-T-420 T9 起渲染腿归壳层/组装层 `ui/play-binding.ts`）：只拥有权威态
 * （网格 / 托盘 / 倒计时 / sprint / 相位机）并广播事件；snapshot 只读投影（L5，Node 可脱视图跑玩法测）。
 * 状态机是唯一裁决（ADR-0007）；供料（S4）v2.0 起关停（`Spawner` 仅文档化死路径保留）。
 * 协作类见 `beads-game/`（⛔ 子切片反引宿主 R-1）；装配体见 `beads-game/wiring/`（WXG-T-1408 F5a）。
 */

import {
  ModalLifecycle,
  SaveManager,
  StateMachine,
  type AudioVoices,
  type DrawCostReading,
  type GameServices,
  type OpenDataAuthProvider,
  type RankBoard,
} from '@wxgame/framework';
import { AUDIO_CLIP_UI_TAP } from '../config/tuning/audio.js';
import type { BeadSizeKind } from '../config/tuning/bead-style.js';
import type { AllPowerupType, PowerupLevel, PowerupLoadout, PowerupType } from '../config/tuning/gameplay-powerups.js';
import { DEFAULT_TUNING, type BeadsTuning } from '../config/tuning/gameplay-scoring.js';
import { ASSIST_AD_DAILY_LIMIT } from '../config/tuning/gameplay-timer.js';
import { BEADS_AUDIO_VOICES } from '../config/audio-voices.js';
import { LEVELS, levelIdentityKeys, validateBeadsLevel, type BeadsLevelRaw } from '../config/levels.js';
import { BeadGrid } from '../entities/grid.js';
import { Tray } from '../entities/tray.js';
import {
  PowerupSystem,
  type PowerupInputs,
} from '../systems/powerups.js';
import { type PowerupLevels } from '../systems/powerup-upgrade.js';
import { FinishPanel, } from '../systems/finish-panel.js';
import { SprintSettlePanel, } from '../systems/sprint-settle.js';
import { type ComboVfxKind } from '../systems/combo-vfx.js';
import { ClearPanel } from '../systems/clear-panel.js';
import type { IdleHintPick, LocateTarget } from '../systems/idle-hint.js';
import { DEFAULT_RUN_FLOW_MODIFIERS, type RunFlowModifiers } from '../systems/flow-modifiers.js';
import { InRunGuideGate, type InRunGuideName } from '../systems/progressive-unlock.js';
import { GameTimer } from '../systems/timer.js';
import { SprintTracker } from '../systems/sprint.js';
import { PausePanel, type PausePanelAction } from '../systems/pause-panel.js';
import {
    RankPanel,
    type RankPanelAction,
    type RankPanelView,
} from '../systems/rank-panel.js';
import { createSnapshot, type BeadsPhase, type BeadsSnapshot, type ColorCueMode, type GameMode } from './state.js';
import { collapseStars, flattenStars, type BeadsSave, type FirstClearRecord } from './save-schema.js';
import type { BeadsPalette } from '../view/palette.js'; // WXG-T-420 T9：只取类型作字段面，渲染绑定已上移
 // `[WXG-T-1116/1119/1120]` 面板与 chip 命中（与绘制同源；T9 门 ⇒ 不经 view）/ 覆层数值降频周期 / 归因位表
// **EP12-S8**：整套皮肤的注册真源（注册序即循环序；`DEFAULT_SKIN_ID` = 默认肤，⛔ 不另写字面量）。
import { DEFAULT_SKIN, DEFAULT_SKIN_ID, skinById } from '../config/skins/registry.js';
import type { TableMatVariant } from '../config/skins/mat-variants.js';
 // `[WXG-T-1191]` 试用珠面合法性校验（同 normalizeSettings 门）
import type { UiDebugState, UiToastState } from '../ui/ui-host.js';
import type { ToastTone } from '../view/toast-view.js';
import type { BeadsEvents, BeadsGameOptions, ClearProgressiveMeta, ReplayCommandArgs, ReplayCommandType } from './beads-game-types.js';
import type { ClearCoinGrant } from './meta-state.js';
import { NO_TUTORIAL_FLAGS, type TutorialFlagKey, type TutorialFlags } from '../systems/tutorial-director.js';
import { BeadConservation } from './beads-game/bead-conservation.js';
import { GameSettings } from './beads-game/game-settings.js';
import { BoardCameraController } from './beads-game/board-camera-controller.js';
import { FeedbackFx } from './beads-game/feedback-fx.js';
import { CrashSnapshotIO } from './beads-game/crash-snapshot-io.js';
import type { CrashSnapshot } from './crash-snapshot.js';
import { InputRouter } from './beads-game/input-router.js';
import { PanelRouter } from './beads-game/panel-router.js';
import { HudRouter } from './beads-game/hud-router.js';
import { BoardTapRouter } from './beads-game/board-tap-router.js';
import { ControlMap, ProgressiveControlMap } from './beads-game/control-map.js';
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
import { RunStatePlay } from './beads-game/run-state-play.js';
import { RunStateProgress } from './beads-game/run-state-progress.js';
import { RunStateSession } from './beads-game/run-state-session.js';

// #region module-types-constants 模块级类型与常量（F5c：ProgressiveControlMap 已并入 `beads-game/control-map.ts`）
import { hapticKindForMaterial } from './beads-game/effects-dispatch.js';
import type { HapticKind } from '@wxgame/framework';
import { applyDragResidual, emitEvent, type SnapshotOpsHost } from './beads-game/snapshot-ops.js';
import { applySettingsAction as opsApplySettingsAction, armDeniedFx, clearComboPresentations as opsClearComboPresentations, clearHint, countAction, giveTrayBead as opsGiveTrayBead, hitGridCellAt, maybeColorCue, openFailModal, pauseForAssistStop as opsPauseForAssistStop, reportCommand, reportPowerupCommand, resetOnboarding as opsResetOnboarding, setClearProgressiveMeta as opsSetClearProgressiveMeta, setFailConfirming, showHint, takeOverFromBot as opsTakeOverFromBot, trayCanExpand, trayDrawRows, trayExpandFree, type PowerupCommandMeta, type RunFlowOpsHost } from './beads-game/run-flow-ops.js';
import { projectSnapshot, type SnapshotSource } from './beads-game/snapshot-projection.js';
import { buildRankPanelOptions, buildSnapshotSource, type RankSnapshotWiringTarget } from './beads-game/wiring/rank-snapshot-wiring.js';
import { buildSolverFxHost, buildGameSettingsHost, buildFeedbackFxHost, buildBoardCameraHost, buildHudRouterHost, buildBoardTapRouterHost, buildControlMapHost, buildPanelRouterHost, type CoreSystemsWiringTarget } from './beads-game/wiring/core-systems-wiring.js';
import { buildInputRouterHost, buildBeadConservationHost, buildPowerupCoordinatorHost, buildCrashSnapshotHost, type InputPowerupCrashWiringTarget } from './beads-game/wiring/input-powerup-crash-wiring.js';
import { buildRunFlowHost, buildPanelsRankAdHost, type FlowPanelsWiringTarget } from './beads-game/wiring/flow-panels-hosts.js';
import { buildBoardInteractionHost, buildStepHintHost, type BoardStepWiringTarget } from './beads-game/wiring/board-step-hosts.js';
import { buildStateMachineHost, buildBootSetupHost, type BootStateWiringTarget } from './beads-game/wiring/boot-state-hosts.js';
import { buildLifecycleHost, buildProgressionHost, type LifecycleProgressionWiringTarget } from './beads-game/wiring/lifecycle-progression-hosts.js';
// F5d：并入 ops 窄接口，使唯一擦除句柄同时满足 22 处操作调用（⛔ 不得新增第二处擦除）。
type BeadsGameWiring = RankSnapshotWiringTarget & CoreSystemsWiringTarget & InputPowerupCrashWiringTarget & FlowPanelsWiringTarget & BoardStepWiringTarget & BootStateWiringTarget & LifecycleProgressionWiringTarget & RunFlowOpsHost & SnapshotOpsHost;

/** 公共契约类型（`BeadsEvents` + `BeadsGameOptions`）已抽至 `./beads-game-types.ts`；此处再导出保持既有导入路径不变。 */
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
  for (const key in best) { if (Object.prototype.hasOwnProperty.call(best, key)) total += best[key] ?? 0; }
  return total;
}

/** `[WXG-T-1248]` 托管激励日限句柄（壳桥接 `MetaState` 日计数）：`getAdsLeft` 读余量，`consumeAd` 领奖后扣 1。 */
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
  // F5c(WXG-T-1413)：字段袋已容器化——状态住三袋，宿主只编排。
  protected readonly _play: RunStatePlay;
  protected readonly _progress: RunStateProgress;
  protected readonly _session: RunStateSession;
  // F5c(WXG-T-1413)：白盒探针转发——测试直读/写经袋（⛔ 数据不住宿主，断言零改）。
  protected get _blindStreak() { return this._play._blindStreak; }
  protected get _clearApprenticeUnlockLine() { return this._session._clearApprenticeUnlockLine; }
  protected get _clearNextTeaserLine() { return this._session._clearNextTeaserLine; }
  protected get _clearPostcardShareVisible() { return this._session._clearPostcardShareVisible; }
  protected get _clearScorePrevBest() { return this._session._clearScorePrevBest; }
  protected set _clearScorePrevBest(v: number) { this._session._clearScorePrevBest = v; }
  protected get _clearSkinsShortcutVisible() { return this._session._clearSkinsShortcutVisible; }
  protected get _comboBonusMilestoneCount() { return this._play._comboBonusMilestoneCount; }
  protected get _comboBonusSec() { return this._play._comboBonusSec; }
  protected get _comboBonusTimeGivenMask() { return this._play._comboBonusTimeGivenMask; }
  protected get _freezeRemainingSec() { return this._play._freezeRemainingSec; }
  protected get _idleAvoidMask() { return this._play._idleAvoidMask; }
  protected get _idleHintCount() { return this._play._idleHintCount; }
  protected set _idleHintCount(v: number) { this._play._idleHintCount = v; }
  protected get _idleMs() { return this._play._idleMs; }
  protected set _idleMs(v: number) { this._play._idleMs = v; }
  protected get _idleNeedMs() { return this._play._idleNeedMs; }
  protected get _inRunGuidesEnabled() { return this._play._inRunGuidesEnabled; }
  protected get _lastAnyHintMs() { return this._play._lastAnyHintMs; }
  protected set _lastAnyHintMs(v: number) { this._play._lastAnyHintMs = v; }
  protected get _lastValidActionMs() { return this._play._lastValidActionMs; }
  protected get _levelIndex() { return this._play._levelIndex; }
  protected set _levelIndex(v: number) { this._play._levelIndex = v; }
  protected get _locateCooldownMs() { return this._play._locateCooldownMs; }
  protected set _locateCooldownMs(v: number) { this._play._locateCooldownMs = v; }
  protected get _maxPlaceCombo() { return this._play._maxPlaceCombo; }
  protected get _onboardDone() { return this._progress._onboardDone; }
  protected set _onboardDone(v: boolean) { this._progress._onboardDone = v; }
  protected get _openingHintMs() { return this._play._openingHintMs; }
  protected get _placeWindowMax() { return this._play._placeWindowMax; }
  protected get _playingMs() { return this._play._playingMs; }
  protected set _playingMs(v: number) { this._play._playingMs = v; }
  protected get _powerupBarVisible() { return this._play._powerupBarVisible; }
  protected get _retrieveExtendedSincePlace() { return this._play._retrieveExtendedSincePlace; }
  protected get _runClockMs() { return this._play._runClockMs; }
  protected get _runFlowScore() { return this._play._runFlowScore; }
  protected set _runFlowScore(v: number) { this._play._runFlowScore = v; }
  protected get _safeBottom() { return this._play._safeBottom; }
  protected set _safeBottom(v: number) { this._play._safeBottom = v; }
  protected get _safeTop() { return this._play._safeTop; }
  protected set _safeTop(v: number) { this._play._safeTop = v; }
  protected get _starJudgeBonusSec() { return this._progress._starJudgeBonusSec; }
  protected get _urgentVisual() { return this._play._urgentVisual; }
  protected set _urgentVisual(v: boolean) { this._play._urgentVisual = v; }
  protected get _wrongStreak() { return this._play._wrongStreak; }
  private readonly _machine: StateMachine<StateMachineBuilderHost, BeadsPhase>;
  private readonly _bootSetup: BootSetupCoordinator;
  private readonly _lifecycle: LifecycleDebugCoordinator;
  private readonly _progression: ProgressionGuideCoordinator;
  /** F5c：snapshot-ops 窄接口成员（⛔ 外部勿直用，公共面仍走 getter）。 */
  protected readonly _snapshot: BeadsSnapshot;
  /** 快照投影的读访问宿主（WXG-T-420 T6）：构造期一次性装配的 getter 对象，逐帧交 */
  protected readonly _snapshotSource: SnapshotSource;
  private readonly _timer = new GameTimer(300);
  /** `[WXG-T-1081]` 计时起跑闸：**首次有效选中/放置之前不计时**（用户 2026-11-25 令 */
  private _clockArmed = false;
  /** `[WXG-T-1081]` 见 {@link BeadsGameOptions.armClockOnStart}（测试专用，生产恒 false）。 */
  private readonly _armClockOnStart: boolean = false;
  /** S9 pause panel: geometry + hit testing only; never gameplay state. */
  private readonly _panel = new PausePanel();
  /** S6 道具系统（`powerups.md`）。持有**只读镜像**与三计数；清槽仍由 `_tray` */
  private readonly _powerups = new PowerupSystem();
  /** 待确认的豆子购买（`ux-spec §3.7`，§3.6 v1.80 出口）：非 null ⇒ 确认弹窗打开， */
  private _pendingBuy: AllPowerupType | null = null;
  /** `[WXG-T-1222]` 包 3：购买确认弹窗 Q 弹动效时钟（开 `_pendingBuy` 时 open、 */
  private readonly _buyConfirmModal = new ModalLifecycle();
  /** S7 结算·过关面板（WXG-T-063）。`LEVEL_CLEAR` 由它**等按钮**推进 */
  private readonly _clearPanel = new ClearPanel();
  /** 本关结算分（C7，局内不显示；面板与测试读它）。 */
  private _lastSettleScore = 0;
  /** S7 通关画面（FINISH，WXG-T-066）：`ux-spec §3.6` 全屏庆祝 + 星级总览 + 双钮 */
  private readonly _finishPanel = new FinishPanel();
  /** 每关**历史最好**星级（`0` = 未通关），下标 = `levelIndex`；通关画面总览的数据源。 */
  private _starsByLevel: number[] = [];
  /** 关表的**稳定身份轴**只读镜像（ADR-0034 **DEC-3**）：第 i 项 = 第 i 关的存档记账 token， */
  private _levelKeys: readonly string[] = [];
  /** 本局所打档位（§3.7 v1.50）。**选档即定星**：过关星级 = 本值，与剩余时间占比无关。 */
  private _tierThisLevel = 1;
  /** 本局档位（1/2/3）。view / 测试只读。 */
  get tierThisLevel(): number { return this._tierThisLevel; }
  /** 本局是否从容一局（`retryLevel(true)` 且达阈值时开启；普通局 / 换关一律 `false`）。 */
  private _calmMode = false;
  /** 本局是否从容一局（只读：视图据 `snap.calmMode` 切关标后缀与结算提示行）。 */
  get calmMode(): boolean { return this._calmMode; }
  /** 失败面板「从容一局」可选钮的资格门（`WXG-T-1310` 已下掉入口：恒返回 `false`， */
  get calmOfferAvailable(): boolean { return false; }
  /** Read-only horizontal board camera offset in design units (for diagnostics/motion probes). */
  get boardCameraOffsetX(): number { return this._board.camera.offsetX; }
  /** S7 冲刺结算面板（`ux-spec §3.5` **左列**，WXG-T-067）：冲刺归零时复用 `GAME_OVER` */
  private readonly _sprintSettle = new SprintSettlePanel();
  /** 好友榜面板占位（ADR-0035 §5.2 S-3）。theme 在构造期由 palette 派生； */
  private readonly _rankPanel: RankPanel;
  /** 反馈特效时钟（协作类，见 beads-game/feedback-fx.ts）：连击 / 脉冲 / 抬起 / 各反馈计时全归其内。 */
  protected readonly _fx: FeedbackFx;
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
  /** 珠色守恒哨兵（T-244 二十二批）：状态与比对全在协作类里，见 `./beads-game/bead-conservation.ts`。 */
  protected readonly _conservation: BeadConservation;
  /** 首屏引导已完成（老玩家 BOOT 即 true；首次玩家首次落子后置 true）。一置不再重现。 */
  /** **[WXG-T-239 · 2026-10-04 用户裁「先把新手引导留档，实现上先屏蔽掉，后期统一调整」]** */
  private static readonly ONBOARDING_ENABLED = true;
  /** `[WXG-T-1173]` 锁存 1–3 组复用槽（定长 3，只有前 `_idleHintCount` 条有效；越阈值帧写入）。 */
  private readonly _idlePicks: IdleHintPick[] = [
    { row: -1, col: -1, slot: -1, colorIdx: 0 },
    { row: -1, col: -1, slot: -1, colorIdx: 0 },
    { row: -1, col: -1, slot: -1, colorIdx: 0 },
  ];
  /** `[WXG-T-1205]` 定位目标复用槽（`pickActiveLocateTarget` 写入面；零堆分配）。 */
  private readonly _locateScratch: LocateTarget = { kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 };
  /** `[WXG-T-1349 · spec §3.1/§3.4]` 本局心流修饰器（投影源腿）：默认 = 钳位后 */
  private _flowModifiers: RunFlowModifiers = DEFAULT_RUN_FLOW_MODIFIERS;
  /** `[WXG-T-1351]` 局内 6 类首次引导互斥门（确定性 `nowMs` 入参；每局复位）。 */
  private readonly _inRunGuideGate = new InRunGuideGate();
  /** `[WXG-T-1356 · I-3]` 本关冻结占秒累计（判星与速度奖双补偿真源；⛔ 不含 I-5 演出短冻结）。 */
  private _freezeTotalSec = 0;
  /** `[WXG-T-1356 · I-5]` 演出短冻结余秒（暂停连击衰减与倒计时显示；⛔ 不停主钟、不进 `_freezeTotalSec`）。 */
  private _castFreezeRemainingSec = 0;
  /** `[WXG-T-1356 · I-5]` 本关演出短冻结触发计数（上限 `POWERUP_CAST_FREEZE_MAX_PER_LEVEL`）。 */
  private _castFreezeCountThisLevel = 0;
  /** Successful fail-page revives this attempt (reset on full level restart). */
  private _reviveCount = 0;
  /** `[WXG-T-1222]` 包 3：fail 弹窗（时间到，放弃确认共用同一时钟）Q 弹动效生命周期 */
  protected readonly _failModal = new ModalLifecycle();
  protected _grid: BeadGrid = new BeadGrid(['..11..', '.1111.', '111111', '.1111.', '..11..']);
  /** 棋盘相机 + 手势（协作类；ADR-0015 丁-3 相机真源在其内，本类只读 `camera`）。 */
  protected readonly _board: BoardCameraController;
  /** 输入协议（按下/抬起提交门、计量、指针缓存）；控件映射与分派仍在本类，见 beads-game/input-router.ts。 */
  private readonly _input: InputRouter;
  /** 面板相位的点击路由（协作类，见 beads-game/panel-router.ts）。 */
  private readonly _panelRouter: PanelRouter;
  /** UI 控件映射（命中 / 按下态 / 面板选项；协作类，见 beads-game/control-map.ts）。 */
  private readonly _controls: ControlMap;
  /** PLAYING 托盘 / 网格点击的分派（协作类，见 beads-game/board-tap-router.ts）。 */
  private readonly _boardTaps: BoardTapRouter;
  /** PLAYING 相位界面控件（缩放 / 齿轮 / 道具卡 / 展开按钮）的路由（协作类，见 beads-game/hud-router.ts）。 */
  private readonly _hud: HudRouter;
  /** 胶囊底缘深度（设计 px，距屏顶）；HUD 带顶缘 = 设计高 − 本值。仅小游戏宿主取值。 */
  private _capsuleBottom = 0;
  protected _services: GameServices | null = null;
  /** D-03 崩溃恢复档 IO（另键 sidecar，WXG-T-059；与 S8 常规档物理隔离）。协作类见 beads-game/crash-snapshot-io.ts。 */
  private readonly _crashIO: CrashSnapshotIO;
  /** `[WXG-T-1190]` 壳层同步的当日键（非每日局内切 `daily` Tab 的查询 key）。 */
  private _menuDailyDateKey: string | null = null;
  /** **[WXG-T-434] 归位连击（普通模式 · 纯感官）** — MVP 验收线项，`concept §7` / */
  protected _placeStreak = 0;
  /** 归位连击窗口剩余秒（0 = 无活跃 streak）。 */
  protected _placeWindow = 0;
  /** [WXG-T-1286 · spec §3.3] **定长 4 槽待点火连击队列**（构造期预分配，热路径零分配）： */
  private readonly _pendingCombos: { active: boolean; batchId: number; streak: number; tier: number; kind: number; row: number; col: number; beatPoints: number; bonusSec: number }[] =
    Array.from({ length: 4 }, () => ({ active: false, batchId: -1, streak: 0, tier: 0, kind: 0, row: -1, col: -1, beatPoints: 0, bonusSec: 0 }));
  /** S9 设置值镜像 + 音频通道 + 换肤单点（协作类，见 beads-game/game-settings.ts）。 */
  protected readonly _settings: GameSettings;
  /** 道具超限豆子购买闸门（options.onPowerupPurchase；无 shell 时 undefined ⇒ 占位提示）。 */
  private readonly _onPowerupPurchase?: (type: PowerupType) => boolean;
  /** `[WXG-T-1356 · spec §2.4-1]` 库存消耗腿（options.onConsumePowerupInventory；四型通用含沙漏）。 */
  private readonly _onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  /** `[WXG-T-1356]` 沙漏豆子购买腿（options.onHourglassPurchase；100 豆 §3.6 v2.37，不动老三件签名）。 */
  private readonly _onHourglassPurchase?: () => boolean;
  /** `[WXG-T-1361 · B3=A]` 四型库存读数腿（options.getPowerupInventory；注入即库存模式）。 */
  private readonly _getPowerupInventory?: () => Readonly<Record<AllPowerupType, number>>;
  /** 结算发豆（options.onClearCoins；无 shell 时 undefined ⇒ 面板不显示该行）。 */
  private readonly _onClearCoins?: (stars: number, isBoss: boolean, prevStars: number) => ClearCoinGrant | undefined;
  /** `[WXG-T-1428]` Layer A 强引导 4 布尔读写接线（shell 同注入两回调才启用）。 */
  protected readonly _getTutorialFlags: () => TutorialFlags; protected readonly _onTutorialFlag: (flag: TutorialFlagKey, value: boolean) => void;
  protected readonly _tutorialEnabled: boolean;
  /** EP15-S2：托管标记（`PLAYING` 内；⛔ 不是状态机相位）。 */
  protected _assist: 'off' | 'bot' = 'off';
  /** `[WXG-T-1151 · T-Fix-01]` 决策树③可视窗格范围 scratch（spec §3.2-③ / §6-5）： */
  private readonly _smartBounds = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };
  /** F5d：构造唯一擦除句柄（`spec §3.3`），供 22 处操作调用复用。 */
  private readonly _wiring: BeadsGameWiring;
  // #endregion
  // #region constructor 构造函数与装配
  constructor(options: BeadsGameOptions = {}) {
    this._play = new RunStatePlay(options);
    this._progress = new RunStateProgress(options);
    this._session = new RunStateSession();
    this.tuning = options.tuning ?? DEFAULT_TUNING;
    // EP12-S8：默认肤 tokens 直引 DEFAULT_PALETTE ⇒ 不传 options.palette 时渲染逐字节不变。
    this.palette = options.palette ?? DEFAULT_SKIN.tokens;
    // F5a：构造装配体已迁出 `beads-game/wiring/`；唯一一处类型擦除（窄接口交集）。
    const w = this as unknown as BeadsGameWiring;
    this._wiring = w;
    this._rankPanel = new RankPanel(buildRankPanelOptions(w));
    this._levels = options.levels ?? LEVELS;
    this._onPowerupPurchase = options.onPowerupPurchase;
    this._onConsumePowerupInventory = options.onConsumePowerupInventory;
    this._onHourglassPurchase = options.onHourglassPurchase;
    this._getPowerupInventory = options.getPowerupInventory;
    this._onClearCoins = options.onClearCoins;
    this._getTutorialFlags = options.getTutorialFlags ?? (() => NO_TUTORIAL_FLAGS); this._onTutorialFlag = options.onTutorialFlag ?? (() => {});
    this._tutorialEnabled = options.getTutorialFlags !== undefined && options.onTutorialFlag !== undefined;

    this._armClockOnStart = options.armClockOnStart === true;
    this._clockArmed = this._armClockOnStart;
    this.tuning = { ...this.tuning, sprintTime: this._progress._sprintCap };

    this._snapshot = createSnapshot(this.tuning);
    // 协作类的只读宿主视图：getter 惰性读，换关重建 grid/tray 后仍取到最新引用。
    this._snapshotSource = buildSnapshotSource(w, { onboardingEnabled: () => BeadsGame.ONBOARDING_ENABLED });
    this._solverFx = new SolverFxController(buildSolverFxHost(w));
    this._settings = new GameSettings(buildGameSettingsHost(w));
    this._fx = new FeedbackFx(buildFeedbackFxHost(w));
    // `[WXG-T-1428]` ⛔ 构造期不同步 4 布尔（`meta` 到 init 才建，构造期读档恒 false 且钉死 `_flagsSynced`）；
    // 真值由 `stepRun` 的 `needsFlagSync` 首帧同步，`resetRun` 后自动重同步。
    this._board = new BoardCameraController(buildBoardCameraHost(w));
    this._hud = new HudRouter(buildHudRouterHost(w));
    this._boardTaps = new BoardTapRouter(buildBoardTapRouterHost(w));
    this._controls = new ProgressiveControlMap(
      buildControlMapHost(w),
      () => this._session._clearSkinsShortcutVisible,
      () => this._session._clearPostcardShareVisible,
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

  get phase(): BeadsPhase { return this._machine.current; }
  /** 暂停源（`phase==='paused'` 时）：区分玩家齿轮与微信 onHide（D-04 / D-03 hook）。 */
  get pauseIntent(): 'manual' | 'system' | null { return this._progress._pauseIntent; }
  /** **[WXG-T-1230]** 本局最高归位连击峰值（只读；换关/重开/开冲刺经 `_resetPlaceCombo()` 归零；崩溃快照直读）。 */
  get maxPlaceCombo(): number { return this._play._maxPlaceCombo; }
  /** True after a successful fail-page revive this attempt. */
  get revived(): boolean { return this._reviveCount > 0; }
  /** Bonus seconds currently subtracted from remaining when rating stars. */
  get reviveBonusSec(): number { return this._progress._reviveBonusSec; }
  /** True while a fail-page ad is showing (tests settle the Mock). */
  get watchingAd(): boolean { return this._session._watchingAd; }
  get mode(): GameMode { return this._play._mode; }
  get levelIndex(): number { return this._play._levelIndex; }
  /** 续玩位（0-based，存档 `lastPlayedKey` 内存镜像）：`_persistProgress` / `unlockAcrossArc` 推进；与 {@link levelIndex}（载入关）区分。 */
  get lastPlayedIndex(): number { return this._progress._lastPlayedIndex; }
  /** 当前关卡原始数据（WXG-T-420 T9：渲染所需珠色墨水组由组装层按本 getter 解析；构造期即定，热路径零分配）。 */
  get currentLevel(): BeadsLevelRaw { return this._levels[this._play._levelIndex]!; }
  get levelCount(): number { return this._levels.length; }
  /** 最高解锁关（1-based）；无存档 = 1。供 shell 选关屏每帧只读（不分配）。 */
  get maxUnlockedLevel(): number { return this._progress._save ? this._progress._maxUnlockedIndex + 1 : 1; }
  /** 每关历史最好星——**原始引用**（可能稀疏；与 {@link starsByLevel} 稠密拷贝区分；零分配，shell 每帧取用）。 */
  get starsByLevelRaw(): readonly number[] { return this._starsByLevel; }
  /** [WXG-T-1186] 首通纪念账只读引用（零分配）。 */
  get firstClearByUid(): Readonly<Record<string, FirstClearRecord>> { return this._progress._firstClearByUid; }
  firstClearForLevel(index: number): FirstClearRecord | undefined { const k = this._levelKeys[index]; return k ? this._progress._firstClearByUid[k] : undefined; }
  remakeGalleryArtwork(index: number, beadStyle: string, skinId: string, matVariant: TableMatVariant): boolean { const k = this._levelKeys[index], s = this._starsByLevel[index] ?? 0; if (!k || s <= 0) return false; const p = this._progress._firstClearByUid[k], now = Math.max(1, Math.floor(this._progress._clock())); this._progress._firstClearByUid[k] = { elapsedMs: p?.elapsedMs ?? 0, stars: p?.stars ?? s, clearedAtMs: p?.clearedAtMs ?? now, beadStyle, skinId, matVariant, remadeAtMs: now }; this._persistProgress(); return true; }
  settleBestForLevel(index: number): number { const key = this._levelKeys[index]; return key === undefined || key === '' ? 0 : this._progress._settleBestByUid[key] ?? 0; }
  /** `[WXG-T-1291 · spec §3.4]` 单关历史最高连击（内存镜像；未知关 = 0）。 */
  bestComboForLevel(index: number): number { const key = this._levelKeys[index]; return key === undefined || key === '' ? 0 : this._progress._bestComboByUid[key] ?? 0; }
  /** `[WXG-T-1291 · spec §3.4]` 本次结算对比前本关最高分（诊断 / 测试只读）。 */
  get clearScorePrevBest(): number { return this._session._clearScorePrevBest; }
  get stageIndex(): number { return this._progress._stageIndex; }
  /** Current pattern grid (authoritative; read-only usage expected). */
  get grid(): BeadGrid { return this._grid; }
  /** Tray (authoritative; read-only usage expected). */
  get tray(): Tray { return this._play._tray; }
  /** 统一选择锚（input-control §2.1 v2.0）：派生只读，`tray`/`board`/`none` 三值互斥由全部写点维持（换选即转移）。 */
  get selection(): 'tray' | 'board' | 'none' {
    if (this._play._tray.selectedSlot >= 0) return 'tray';
    if (this._play._boardSelected !== null) return 'board';
    return 'none';
  }
  /** board 锚：选中的错位珠格坐标（无 = null）。与快照 `boardSelectedRow/Col` 同真源。 */
  get boardSelected(): { readonly row: number; readonly col: number } | null {
    // 只回起点视图：`cells` 组缓存是内部实现（WXG-T-148 ③），不进公共锚形状。
    const a = this._play._boardSelected;
    return a ? { row: a.row, col: a.col } : null;
  }
  get remaining(): number { return this._timer.remaining; }
  get sprintTracker(): SprintTracker { return this._play._sprint; }
  get sprintBestScore(): number { return this._progress._sprintBestScore; }
  /** Readonly SaveManager access for cloud sync orchestration (null before init). */
  get saveManager(): SaveManager<BeadsSave> | null { return this._progress._save; }
  /** Frozen level identity key axis aligned with `_levels` (ADR-0034). */
  get levelKeys(): readonly string[] { return this._levelKeys; }
  applyMergedSave(doc: BeadsSave): void { this._progression.applyMergedSave(doc); }
  get isNewBest(): boolean { return this._progress._isNewBest; }
  /** S9 panel logic (exposed for tests — layout/hit-testing only). */
  get panel(): PausePanel { return this._panel; }
  /** `[WXG-T-1222]` 包 3：好友榜面板（壳 `syncPhase` 读 `visible` 压顶 `'rank'` 路由）。 */
  get rankPanel(): RankPanel { return this._rankPanel; }
  /** S6 道具系统（暴露给测试；只读用法，写路径仍走 `usePowerup`）。 */
  get powerups(): PowerupSystem { return this._powerups; }
  /** 超限占位轻提示（'' = 无）。视图从快照读，测试从这里读。 */
  get powerupHint(): string { return this._play._powerupHint; }
  /** 待确认购买的道具型（`null` = 弹窗关闭）。测试从这里读。 */
  get pendingPowerupBuy(): AllPowerupType | null { return this._pendingBuy; }
  get bgmMuted(): boolean { return this._settings.values.bgmMuted; }
  /** [WXG-T-1201 · v2.20] 壳层场景切曲入口（主菜单 = 曲1；BOOT 默认曲2 已在 settings 初值）。
   *  转发 `game-settings.switchBgm`（幂等：同 clip 零作用）。 */
  switchBgmClip(clipId: string): void { this._settings.switchBgm(clipId); }
  setFlowModifiers(raw?: Partial<RunFlowModifiers>): void { this._progression.setFlowModifiers(raw); }
  setApprenticeRank(rank: number): void { this._progression.setApprenticeRank(rank); }
  get apprenticeRank(): number { return this._play._apprenticeRank; }
  setPowerupLevels(levels: Partial<Record<AllPowerupType, PowerupLevel>>): void { this._progression.setPowerupLevels(levels); }
  get powerupLevels(): PowerupLevels { return this._play._powerupLevels; }
  setFlowAuraActive(armed: boolean): void { this._progression.setFlowAuraActive(armed); }
  /** 本局灵光是否生效（仅 `normal` 且待激活）。 */
  get flowAuraActive(): boolean { return this._play._mode === 'normal' && this._play._flowAuraArmed; }
  getReplayModifiers(): ReturnType<ProgressionGuideCoordinator['getReplayModifiers']> { return this._progression.getReplayModifiers(); }
  private _refreshApprenticeFlow(): void { this._progression._refreshApprenticeFlow(); }
  applyApprenticeFlowModifiers(rank: number, hasDingXinSeal: boolean, s12HandedOff = rank >= 4): void { this._progression.applyApprenticeFlowModifiers(rank, hasDingXinSeal, s12HandedOff); }
  setInRunGuidesEnabled(enabled: boolean): void { this._progression.setInRunGuidesEnabled(enabled); }
  setHourglassInventoryCount(count: number): void { this._progression.setHourglassInventoryCount(count); }
  get hourglassSlotEnabled(): boolean { return this._play._hourglassSlotEnabled; }
  setHourglassSlotEnabled(enabled: boolean): void { this._progression.setHourglassSlotEnabled(enabled); }
  get activePowerupSlots(): PowerupLoadout { return this._play._activePowerupSlots; }
  setActivePowerupSlots(slots: PowerupLoadout): void { this._progression.setActivePowerupSlots(slots); }
  private _openingTagText(): string { return this._progression._openingTagText(); }
  setSeenGuideMask(mask: number): void { this._progression.setSeenGuideMask(mask); }
  get seenGuideMask(): number { return this._inRunGuideGate.seenGuideMask; }
  get activeInRunGuideId(): number { return this._inRunGuideGate.activeGuideId; }
  tryInRunGuide(id: number | InRunGuideName): boolean { return this._progression.tryInRunGuide(id); }
  dismissInRunGuide(): boolean { return this._progression.dismissInRunGuide(); }
  private _tryShowInRunGuide(id: InRunGuideName | number): void { this._progression._tryShowInRunGuide(id); }
  private _maybeGuideBlockedZeroEmpty(color: number): void { this._progression._maybeGuideBlockedZeroEmpty(color); }
  protected _afterTrayInsert(): void { this._progression._afterTrayInsert(); }
  /** `[WXG-T-1351]` 注入道具栏可见门（默认 `true`；快照与 `HudRouterHost` 唯一真源）。 */
  setPowerupBarVisible(visible: boolean): void { this._play._powerupBarVisible = visible; }
  get sfxMuted(): boolean { return this._settings.values.sfxMuted; }
  /** D1 减弱动效开关（view 经 snapshot 消费，抑制非必要位移/脉冲）。 */
  get reduceMotion(): boolean { return this._settings.values.reduceMotion; }
  /** E2 大字号开关（view 经 snapshot 消费，正文类文本放大）。 */
  get largeText(): boolean { return this._settings.values.largeText; }
  /** 震动开关（§3.8；shell/设置页与面板行回显共读）。 */
  get vibrateOn(): boolean { return this._settings.values.vibrate; }
  /** DEBUG 性能覆层开关（pause-settings v1.6；菜单设置 overlay 与暂停面板同串值共读）。 */
  get debugInfo(): boolean { return this._settings.values.debugInfo; }
  /** 菜单安全区标定线（设置 Debug 开关；view 只读）。 */
  get debugGuides(): boolean { return this._settings.values.debugGuides; }
  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通）。 */
  get debugPlaytest(): boolean { return this._session._debugPlaytest; }
  /** `[WXG-T-434]` E4 幽灵符号开关（§3.8 v1.23 转正，默认关）；对局页经快照 `ghostSymbol` 读。 */
  get ghostSymbol(): boolean { return this._settings.values.ghostSymbol; }
  /** 当前珠子风格 id（EP11-S5）：view 查 registry 的唯一入口（L5），非法值已在 `normalizeSettings` 降级。 */
  get beadStyle(): string { return this._settings.values.beadStyle; }
  /** `[WXG-T-1191 · TODO-MT-05]` 现役珠面（§3.4.1）：试用面优先，否则设置值；盘面/ASMR/快照唯一读点。 */
  get activeBeadStyle(): string {
    return this._play._mode === 'normal' && this._progress._trialBeadStyle !== null
      ? this._progress._trialBeadStyle
      : this._settings.values.beadStyle;
  }
  /** `[WXG-T-1191]` 当前单局试用珠面 id（null = 无试用；纯内存，⛔ 写档）。 */
  get trialBeadStyle(): string | null { return this._progress._trialBeadStyle; }
  setTrialBeadStyle(styleId: string | null): void { this._progression.setTrialBeadStyle(styleId); }
  clearTrialBeadStyle(): void { this._progression.clearTrialBeadStyle(); }
  /** 当前豆径档（EP11-S5 / S9 §2.2 行4 右格；仅网格珠读，托盘珠恒满幅不读本值）。 */
  get beadSize(): BeadSizeKind { return this._settings.values.beadSize; }
  /** `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选开关（默认开）：生效面 = 落子/取回后延迟软预选。 */
  get smartAutoSelect(): boolean { return this._settings.values.smartAutoSelect; }
  /** 当前整套皮肤 id（EP12-S8；shell 菜单回显与暂停面板共用同一 getter ⇒ 两入口恒一致）。 */
  get skinId(): string { return this._settings.values.skinId; }
  /** `[WXG-T-1465]` 台面垫 A/B/C 款型（shell 菜单回显、快照投影与设置面板共用同一 getter）。 */
  get matVariant(): TableMatVariant { return this._settings.values.matVariant; }
  /** `[WXG-T-1357]` 当前光效主题与托盘皮肤 id（shell 回显与 `play-page` 渲染共用）。 */
  get vfxThemeId(): string { return this._settings.values.vfxThemeId; }
  /** BOOT validation failures ('' when the level data is clean). */
  get bootError(): string { return this._session._bootErrors.join('; '); }
  /** The read-only snapshot handed to the renderer (exposed for tests). */
  get snapshot(): Readonly<BeadsSnapshot> { this._syncSnapshot(); return this._snapshot; }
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
  /** 身份账镜像注水（`applyMergedSave` / BOOT 共用）：starsByUid 字面量受 save-schema.test.ts ① 静态门约束 ⇒ 只许住本文件。 */
  private _hydrateLedgerMirrors(save: BeadsSave): void {
    // S8 §2.2 `stars`：**边界换算恰一次**（uid 账 → 下标稠密数组，长度 = `levelKeys`）。
    // 运行时与视图继续吃下标数组（7 处取数位点零改动，ADR-0034 §4.2）⇒ 身份不进热路径。
    this._starsByLevel = flattenStars(save.starsByUid, this._levelKeys);
    // v6 品质分最佳账：归一产物本身就是新对象（稀疏），直接作内存镜像（同星账边界）。
    this._progress._settleBestByUid = save.settleBestByUid;
    this._progress._bestComboByUid = save.bestComboByUid ?? {};
    this._progress._firstClearByUid = save.firstClearByUid;
    this._session._lastReportedRankTotal = settleTotalOf(this._progress._settleBestByUid);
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
  /** S2 route 2 — 道具卡点击原子结算（powerups §2.3）。 */
  usePowerup(type: PowerupType, levelOverride?: PowerupLevel): boolean { return this._powerupCoord.usePowerup(type, levelOverride); }
  usePowerupAnchored(type: PowerupType, row: number, col: number, slot = -1, levelOverride?: PowerupLevel): boolean { return this._powerupCoord.usePowerupAnchored(type, row, col, slot, levelOverride); }
  /** 定格沙漏发动腿。 */
  useHourglass(): boolean { return this._powerupCoord.useHourglass(); }
  /** HUD 点击定格沙漏入口。 */
  requestHourglassFromHud(): boolean { return this._powerupCoord.requestHourglassFromHud(); }
  /** 注入账号级免费耗尽标志。 */
  setPowerupFreeDepleted(flags: Partial<Record<PowerupType, boolean>>): void { this._powerupCoord.setPowerupFreeDepleted(flags); }
  /** 确认购买（豆购）。 */
  confirmPowerupBuy(): boolean { return this._powerupCoord.confirmPowerupBuy(); }
  /** 取消购买。 */
  cancelPowerupBuy(): void { this._powerupCoord.cancelPowerupBuy(); }
  /** 双通道弹窗「看视频」腿。 */
  watchPowerupAd(): boolean { return this._powerupCoord.watchPowerupAd(); }
  /** `[WXG-T-1222]` 包 3：fail 弹窗 Q 弹时钟起跳（体见 `run-flow-ops.ts`；重入由 `ModalLifecycle.open` 兜底）。 */
  protected _openFailModal(): void { openFailModal(this._wiring); }
  /** `[WXG-T-1222]` 包 3：放弃确认开合（开 ⇒ fail 时钟保活起跳；关 ⇒ 仅清标志）。 */
  private _setFailConfirming(yes: boolean): void { setFailConfirming(this._wiring, yes); }
  /** 组装 S6 `PowerupInputs` 的私有转发（真源在协调器）：只服务既有白盒单测，勿删。 */
  private _powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs { return this._powerupCoord.buildInputs(levelOverride, type); }
  // #endregion
  // #region run-flow-actions（域实现见 beads-game/run-flow-coordinator.ts） 局内流程动作
  expandTray(animate = true): boolean { return this._runFlow.expandTray(animate); }
  requestTrayExpand(): boolean { return this._runFlow.requestTrayExpand(); }
  tapDesign(x: number, y: number): boolean { return this._runFlow.tapDesign(x, y); }
  /** 本局玩家点击数（含误点；harness / 调试 / playtest 校时用；结算面板已不展示）。 */
  get tapsThisLevel(): number { return this._input.tapsPlaying; }
  /** 本局**有效动作数**（定星口径）：与 `tools/scripts/beads-bot.ts` 的 `CMDS` 计数器同口径，可直接对表 `pricing.actions`；⛔ 不用 `tapsThisLevel`（含误点）。 */
  get actionsThisLevel(): number { return this._play._actionsPlaying; }
  /** 有效对局毫秒（EP15-S3）：不含暂停 / 后台；录像 `step = round(本值 / fixedDtMs)`。 */
  get elapsedPlayingMs(): number { return this._play._playingMs; }
  /** 当前实例是否为回放影子沙箱（`BeadsGameOptions.replaySandbox`）。 */
  get replaySandboxActive(): boolean { return this._progress._replaySandbox; }
  /** EP15-S2：托管标记（`'bot'` = 机器人在本局实时代打）。 */
  get assist(): 'off' | 'bot' { return this._assist; }
  /** 开关托管（暂停面板 / 壳层驱动）；幂等，⛔ 不发玩法事件。 */
  setAssist(mode: 'off' | 'bot'): void { this._assist = mode === 'bot' ? 'bot' : 'off'; }
  /** `[WXG-T-1248]` 注入托管激励日限句柄（壳层启动时一次性接线；传 `null` 撤回 = 免费开关兼容腿）。 */
  setAssistAdHandlers(handlers: AssistAdHandlers | null): void { this._progress._assistAdHandlers = handlers; }
  /** `[WXG-T-1248]` 今日托管激励余量（快照投影 + 暂停面板副文案真源；未注入句柄 = 满额兼容档）。 */
  get assistAdsLeft(): number { return this._progress._assistAdHandlers ? this._progress._assistAdHandlers.getAdsLeft() : ASSIST_AD_DAILY_LIMIT; }
  /** 玩家接管（GDD §2.6 / bot §8-10）：托管中点到棋盘 / 托盘 / 道具卡 ⇒ 关闭托管（体见 `run-flow-ops.ts`）。 */
  takeOverFromBot(): boolean { return opsTakeOverFromBot(this._wiring); }
  /** EP15-S2：托管停机（卡死 / 触顶）⇒ 自动暂停，与齿轮走同一条暂停路径。 */
  pauseForAssistStop(): void { opsPauseForAssistStop(this._wiring); }
  protected _showHint(text: string, ttlMs = 0, tone: ToastTone = 'info'): void { showHint(this._wiring, text, ttlMs, tone); }
  protected _clearHint(): void { clearHint(this._wiring); }
  /** 计量包：透传 `ok`，为 true 时计一次有效动作（不改任何判定）。 */
  private _countAction(ok: boolean): boolean { return countAction(this._wiring, ok); }
  /** 录制上报（EP15-S3）：公开玩法命令**成功后**的单点透传（无钩子 = 零开销）。 */
  protected _reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void { reportCommand(this._wiring, type, args); }
  /** `[WXG-T-1358 · spec §2.3]` 道具命令上报（体见 `run-flow-ops.ts`；旧录像 `{ powerup }` 形状兼容）。 */
  private _reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel, meta?: PowerupCommandMeta): void { reportPowerupCommand(this._wiring, type, effectiveLevel, meta); }
  /** Debug/dev hook: drop a specific colour into the tray（体见 `run-flow-ops.ts`；v2.0 后唯一 `tray:spawned` 入口，夹具/harness 专用）。 */
  giveTrayBead(colorIdx: number): number { return opsGiveTrayBead(this._wiring, colorIdx); }
  /** `[WXG-T-1153 · TODO-FLOW-06]` 重看首关软引导（体见 `run-flow-ops.ts`：清内存标记 + 有档落盘）。 */
  resetOnboarding(): void { opsResetOnboarding(this._wiring); }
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
  /** **跨章入口授权**（WXG-T-345 · S-4；ADR-0034 §6 S-4 / §6.1 M-15 唯一写入点）：门票只在首次入章放行，证据住进两根既有指针（I7 棘轮）；⛔ 新增布尔位、⛔ 碰星账；幂等，无档/无身份槽只动内存。 */
  unlockAcrossArc(index: number): void {
    // 试玩全开模式（debugAllowed && debugPlaytest）下临时放行全关，绝不推进真实存档进度位。
    if ((this._services?.env?.debugAllowed ?? true) && this._session._debugPlaytest) return;
    if (this._levels.length === 0) return;
    const clamped = Math.max(0, Math.min(index, this._levels.length - 1));
    const key = this._levelKeys[clamped] ?? '';
    if (key === '') return;
    if (clamped <= this._progress._maxUnlockedIndex && clamped === this._progress._lastPlayedIndex) return;
    this._progress._maxUnlockedIndex = Math.max(this._progress._maxUnlockedIndex, clamped);
    this._progress._lastPlayedIndex = clamped;
    const save = this._progress._save;
    if (!save) return;
    const maxKey = this._levelKeys[this._progress._maxUnlockedIndex] ?? '';
    save.patch({
      maxUnlockedKey: maxKey !== '' ? maxKey : save.data.maxUnlockedKey,
      lastPlayedKey: key,
    });
    if (save.save()) this._progress._onSaveWritten?.();
  }
  /** 调试导入（WXG-T-179 · beads-studio）：BOOT 校验通过才追加关表末尾试玩；失败返错串不改关表；产物不入 `design/levels/`。 */
  importLevel(raw: BeadsLevelRaw): string[] {
    const errors = validateBeadsLevel(raw);
    if (errors.length) return errors;
    this._levels = this._levels.concat([raw]); // 一次性操作，非热路径（拷写避免改入参冻结数组）
    // 关表被重新装配 ⇒ 身份镜像同批重建（DEC-3：镜像与 `_levels` 同生命周期，
    // 这是除 BOOT 外唯一的装配点）。草案未过生成器 ⇒ 无 `uid`，该槽取 `''`（不入档）。
    this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));
    this.goToLevel(this._levels.length - 1);
    // EP12-S9 / `[WXG-T-1446]`：草案携 `skin` 引用 id ⇒ 以本地注册表复验并做当次运行态预览（未注册回落默认肤 + 一次性告警）；
    // 不调用 `persist()`，避免调试导入覆盖玩家本地已穿戴的台面垫偏好。
    if (typeof raw.skin === 'string') {
      if (skinById(raw.skin) !== undefined) {
        this._settings.applySkin(raw.skin);
      } else {
        warnUnregisteredSkin(raw.skin);
        this._settings.applySkin(DEFAULT_SKIN_ID);
      }
    }
    return [];
  }
  startSprint(): void { this._runFlow.startSprint(); }
  protected _handleToggleAssist(): void { this._runFlow.handleToggleAssist(); }
  /** 主菜单设置 overlay 复用 S9 开关（ux-spec v1.7 §2；体见 `run-flow-ops.ts`）：只受理 `toggle-*`，与暂停面板同腿。 */
  applySettingsAction(action: PausePanelAction): void { opsApplySettingsAction(this._wiring, action); }
  startNormal(): void { this._runFlow.startNormal(); }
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
  protected _clearHintsForPowerup(): void { this._stepHint._clearHintsForPowerup(); this._board.refreshNavigation(); }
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

  /** `[WXG-T-440]` 注入面板命中委托（壳拿 `UiRoot` 后调一次）：闭包 = syncPhase + hitTest ⇒ 命中与渲染同表；Node 测试不注入仍走 `PanelRouter`。 */
  setPanelPresenter(hit: (phase: BeadsPhase, x: number, y: number) => boolean): void { this._session._panelHit = hit; }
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
  protected _requestPause(intent: 'manual' | 'system'): void { this._panelsRankAd._requestPause(intent); }
  private _hudDy(): number { return this._panelsRankAd._hudDy(); }
  /** 面板动作执行：改世界的钮直接离开 PAUSED→PLAYING（⛔ 不经 GAME_OVER，§8-3）；音频 toggle 只写设置（§8-4）。 */
  private _applyPanelAction(action: PausePanelAction): void {
    this._sfx(AUDIO_CLIP_UI_TAP);
    switch (action) {
      case 'resume':
        this._machine.transition('playing');
        return;
      case 'restart':
        // 重玩本关会重复扣心并丢失当前进度：先走统一二次确认态。
        this._session._confirmAction = 'restart';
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
        this._session._confirmAction = 'menu';
        this._setFailConfirming(true);
        return;
      case 'start-sprint':
        // U1 secondary entry: leave PAUSED straight into a fresh sprint run.
        this._play._mode = 'sprint';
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
  protected _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void { this._settings.sfx(clipId, opts); }
  /** Normal-mode clear → unlock progression (write on key events only). */
  private _persistProgress(): void {
    // 影子沙箱（ADR-0038 DEC-2-2）：结算链在结构上不写档。
    if (this._progress._replaySandbox) return;
    // 试玩全开模式（debugAllowed && debugPlaytest）下不推进真实解锁位、不污染星账/存档。
    if ((this._services?.env?.debugAllowed ?? true) && this._session._debugPlaytest) return;
    const save = this._progress._save;
    if (!save) return;
    const levelCount = this._levels.length;
    // 0-based：过关 ⇒ 下一关（夹到关表末位）。
    const rawNext = Math.min(this._play._levelIndex + 1, levelCount - 1);
    // `[WXG-T-345]` S-4 **跨章推进钳制**（ADR-0034 §6 S-4 / §6.1 M-15）：门票只在章界那一刻
    // 参与解锁位推进 —— 回调不放行 ⇒ 解锁位停在当前关（本章末关），⛔ 越界把下一章首关白送。
    // 星账照写（关卡已通是事实）；「已得入口」的证据只住两根指针 ⇒ 运行期⛔ 回看门票（I7）。
    const blocked =
      rawNext !== this._play._levelIndex &&
      this._progress._canAdvanceAcrossArc !== undefined &&
      !this._progress._canAdvanceAcrossArc(this._play._levelIndex, rawNext);
    const nextIndex = blocked ? this._play._levelIndex : rawNext;
    const nextKey = this._levelKeys[nextIndex] ?? '';
    // 解锁位**只增不减**（I7 棘轮 D）；右值取自身份表，⛔ 数值位置。
    const maxIndex = Math.max(this._progress._maxUnlockedIndex, nextIndex);
    const maxKey = this._levelKeys[maxIndex] ?? '';
    // 无身份槽（`''` = beads-studio 导入草案）不入档、不推进指针：草案未过生成器无 uid，
    // 写空串会把指针打回兜底（降级登记，非发布路径）。
    if (maxKey !== '') this._progress._maxUnlockedIndex = maxIndex;
    if (nextKey !== '') this._progress._lastPlayedIndex = nextIndex;
    // [WXG-T-1153 · TODO-FLOW-06] 普通模式过关兜底退场：`onboarded` 并入本次 patch，
    // 零额外 `save()` 调用（结算帧写档次数不变，守 `save-identity-boot` §8-9 判据）。
    const completeOnboarding = this._play._mode === 'normal' && !this._progress._onboardDone;
    save.patch({
      maxUnlockedKey: maxKey !== '' ? maxKey : save.data.maxUnlockedKey,
      lastPlayedKey: nextKey !== '' ? nextKey : save.data.lastPlayedKey,
      // S8 §2.2 `stars` / §8-2：每关历史最高星（max 在过关记分处取，这里只负责落档）。
      // ADR-0034 **DEC-3** 的第二条边界换算（收拢，每局 ≤1 次）：下标镜像 → 身份账；
      // 无身份槽（`''`，dev 导入草案）不入档。⛔ 不在本路径构造 `levelKeys`（只读镜像）。
      starsByUid: collapseStars(this._starsByLevel, this._levelKeys),
      // v6 品质分最佳账：稀疏镜像的浅拷贝（⛔ 直接把可变态交给存档层 ⇒ 避免别名）。
      settleBestByUid: { ...this._progress._settleBestByUid },
      // `[WXG-T-1291]` 单关历史最高连击账（稀疏镜像浅拷贝；同批 patch / save 落盘）。
      bestComboByUid: { ...this._progress._bestComboByUid },
      // v7 首通账同次 patch / save 落盘（复刷不覆写；⛔ 不增加写盘次数）。
      firstClearByUid: { ...this._progress._firstClearByUid },
      ...(completeOnboarding ? { onboarded: true } : {}),
    });
    if (completeOnboarding) this._progress._onboardDone = true;
    if (save.save()) this._progress._onSaveWritten?.();
  }
  private _onOnboardingDirectFill(placedCount: number): void { this._boardInteraction._onOnboardingDirectFill(placedCount); }
  /** `[WXG-T-1428]` 落档单个强引导标记并同步导演镜像（无接线零副作用）。 */
  protected _markTutorialFlag(flag: TutorialFlagKey, value: boolean): void {
    if (!this._tutorialEnabled) return;
    this._onTutorialFlag(flag, value); this._fx.tutorial.setFlag(flag, value);
  }
  // #endregion
  // #region hit-testing-tray 命中测试与托盘门控
  // ───────────────────────────────────────────────────────────── hit testing

  /** 托盘门控与命中几何（体见 `run-flow-ops.ts`）：⚠ 命中与视图必须共用本式（WXG-T-1082/1291）。 */
  protected _trayCanExpand(): boolean { return trayCanExpand(this._wiring); }
  private _trayExpandFree(): boolean { return trayExpandFree(this._wiring); }
  protected _trayDrawRows(): number { return trayDrawRows(this._wiring); }
  /** `[WXG-T-1089]` 见 {@link InputRouterHost.hitBoardCellAt}：起手域扩展用。 */
  hitBoardCellAt(x: number, y: number): boolean { return this._hitGridCell(x, y) !== null; }
  private _hitGridCell(x: number, y: number): { row: number; col: number } | null { return hitGridCellAt(this._wiring, x, y); }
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
  /** `[WXG-T-945]` 本局实际已用秒（`level-clear` 当刻冻结 = 时钟 total + 续时 − 剩余）；结算面板只读。 */
  private _clearElapsed = 0;
  /** Last normal-mode clear's stars (view convenience). */
  get lastStars(): number { return this._lastStars; }
  /** `[WXG-T-1231]` 本局达成匠人订单的标题（`''` = 未达成，结算木牌零命令）。 */
  get clearArtisanOrderTitle(): string { return this._session._clearArtisanOrderTitle; }
  /** `[WXG-T-1231]` 本局匠人订单是否首次落账（`clearArtisanOrderTitle === ''` 时无意义）。 */
  get clearArtisanOrderFirst(): boolean { return this._session._clearArtisanOrderFirst; }
  /** `[WXG-T-1360]` 写入结算渐进扩展（体见 `run-flow-ops.ts`；仅壳层 progressive 模式 `level-clear` 当刻调用）。 */
  setClearProgressiveMeta(meta: ClearProgressiveMeta): void { opsSetClearProgressiveMeta(this._wiring, meta); }
  /** 本关 C7 结算分（局内不显示；排行/段位与测试读它，§8-2）。 */
  get lastSettleScore(): number { return this._lastSettleScore; }
  /** S7 结算面板逻辑（暴露给测试；只读用法，写路径走两个按钮动作）。 */
  get clearPanel(): ClearPanel { return this._clearPanel; }
  /** S7 通关画面逻辑（暴露给测试；只读用法，写路径走两个按钮动作）。 */
  get finishPanel(): FinishPanel { return this._finishPanel; }
  /** S7 冲刺结算面板逻辑（暴露给测试；只读用法，写路径走两个按钮动作）。 */
  get sprintSettle(): SprintSettlePanel { return this._sprintSettle; }
  /** S7 连击特效状态（暴露给测试；只读）。`null` = 当前无特效。 */
  get comboVfx(): { kind: ComboVfxKind; tier: number; elapsedMs: number } | null { return this._fx.comboVfx; }
  // #endregion
  // #region combo-solver-fx 连击与解环特效
  /** [WXG-T-1286] 排空连击表现池 + 清零连击态（体见 `run-flow-ops.ts`；⛔ 不改封箱夹具期望）。 */
  clearComboPresentations(): void { opsClearComboPresentations(this._wiring); }
  /** G7 轻压起播入口（`assets-spec §1.6.7`；体见 `run-flow-ops.ts`）。 */
  private _armDeniedFx(row: number, col: number): void { armDeniedFx(this._wiring, row, col); }
  /** [T-244 十六批] 某色全珠归位 ⇒ 单色齐备提示（体见 `run-flow-ops.ts`；触发点 `bead:placed`；⛔ 全盘达成不臂）。 */
  private _maybeColorCue(colorIdx: number, row: number, col: number): void { maybeColorCue(this._wiring, colorIdx, row, col); }
  // #endregion
  // #region snapshot-projection 快照投影与事件出口
  /** 每关历史最好星级（`0` = 未通关）—— 通关画面总览的数据源（测试读它）。 */
  get starsByLevel(): readonly number[] {
    // 内部按需写入（稀疏）；对外一律**稠密**（未通关 = 0），与快照同一契约。
    const out: number[] = [];
    for (let i = 0; i < this._levels.length; i++) out.push(this._starsByLevel[i] ?? 0);
    return out;
  }
  protected _syncSnapshot(): void { projectSnapshot(this._snapshot, this._snapshotSource, this.debugInfo); applyDragResidual(this._wiring); }
  /** snapshot-ops 窄接口成员：材质→触觉映射（真源 `effects-dispatch.ts`）。 */
  protected _hapticKindFor(type: string, payload: unknown): HapticKind | undefined { return hapticKindForMaterial(type, this.beadStyle, payload, this._play._mode === 'normal'); }
  /** 事件总线出口 + 触觉映射（WXG-T-403；体已迁 `snapshot-ops.ts::emitEvent`）；另服务 wiring 15 处 `t._emit` 回指，勿删。 */
  protected _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void { emitEvent(this._wiring, type, payload); }

  // #region f5a-wiring-anchor F5c 重算编译期引用锚（WXG-T-1408 / WXG-T-1413 §3.5）
  // 锚永不调用：仅收录「private 且类内零读点、被窄宿主接口引用」成员（TS6133 实测 80 条）；
  // @ts-ignore TS6133 —— 仅编译期锚，无运行时调用（Cocos strict:false 下为无害空操作）
  private static __f5aWiringAnchor(g: BeadsGame): readonly unknown[] {
    return [
      g._clockArmed, g._buyConfirmModal, g._solverFx, g._idlePicks, g._locateScratch, g._flowModifiers, g._freezeTotalSec, g._castFreezeRemainingSec,
      g._castFreezeCountThisLevel, g._panelRouter, g._controls, g._boardTaps, g._hud, g._capsuleBottom, g._crashIO, g._menuDailyDateKey,
      g._pendingCombos, g._onPowerupPurchase, g._onConsumePowerupInventory, g._onHourglassPurchase, g._getPowerupInventory, g._onClearCoins, g._smartBounds, g._refreshApprenticeFlow,
      g._openingTagText, g._tryShowInRunGuide, g._maybeGuideBlockedZeroEmpty, g._hydrateLedgerMirrors, g.locateSelectedTrayTarget, g._hasEmptyOfColor, g._armDirectFillHintForColor, g._triggerTrayFullAlert,
      g._armSmartSelect, g._cancelSmartSelect, g._runSmartSelect, g._powerupInputs, g._countAction, g._reportPowerupCommand, g._reviveAdUsable, g._reviveAvailable,
      g._share, g._setupLevel, g._loadStage, g._armPlaceActionBeat, g._onPlaceBatchLanded, g._breakPlaceCombo, g._stepPlaying, g._resetIdleHint,
      g._resetSelectedIdle, g._unplacedTotal, g._noteWrongTap, g._noteBlindTap, g._cancelSelectionOnVoid, g._recomputeLayout, g._routeTap, g._openRankSettings,
      g._hudDy, g._applyPanelAction, g._openClearPanel, g._stepLevelClear, g._stepFinish, g._isArcFinalIndex, g._finishRowCount, g._finishFirstLevel,
      g._advanceAfterClear, g._startSprintRun, g._resetLevelForArtifact, g._clearReviveBookkeeping, g._onAdDismissed, g._onAdError, g._onAdRewarded, g._placeSelected,
      g._completeStage, g._recordSprintEnd, g._persistProgress, g._onOnboardingDirectFill, g._trayExpandFree, g._clearElapsed, g._armDeniedFx, g._maybeColorCue,
    ];
  }
  // #endregion
}

/** Convenience factory used by the dev harness and tests. */
export function createBeadsGame(options: BeadsGameOptions = {}): BeadsGame {
  return new BeadsGame(options);
}
// #endregion
