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
 *  投影之外另有**组装层** `../ui/play-binding.ts`（WXG-T-420 T9）：快照 → `buildBeadsView` 的
 *  绑定在此，`game/` 不再运行时引 `view/`。
 *  留在本类：状态机（`_buildStateMachine`）、托盘锚归位裁决（`_placeSelected`）、
 *  解环器表现（`_armSolverFx` / `_stepSolverFx`）、
 *  BOOT / 订阅 / 装配（`_boot` / `_subscribe` / `_setupLevel`）。
 */

import {
  ModalLifecycle,
  SaveManager,
  StateMachine,
  canAuthorizeOpenData,
  type AudioVoices,
  type DrawCostReading,
  type GameServices,
  type OpenDataAuthProvider,
  type OpenDataProvider,
  type RankBoard,
} from '@wxgame/framework';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../config/ad-placements.js';
// `[WXG-T-1222]` 包 3：fail / 购买确认弹窗 Q 弹入场时长（与面板族同源）。
import { PANEL_IN_MS } from '../config/tuning.js';

import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, ASSIST_AD_DAILY_LIMIT, ASSIST_AD_EXHAUSTED_HINT, ASSIST_STOPPED_HINT, ASSIST_STOPPED_HINT_MS, ASSIST_TAKEOVER_HINT, ASSIST_TAKEOVER_HINT_MS, AUDIO_CLIP_BGM_EASY, AUDIO_CLIP_BGM_HARD, AUDIO_CLIP_CLEAR, AUDIO_CLIP_COLOR_COMPLETE, AUDIO_CLIP_DENIED, AUDIO_CLIP_IRON_STEAM, AUDIO_CLIP_PLACE, AUDIO_CLIP_REJECT, AUDIO_CLIP_REVIVE_OK, AUDIO_CLIP_STAR, AUDIO_CLIP_TIMEUP, AUDIO_CLIP_TRAY_LAND, AUDIO_CLIP_UI_TAP, AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL, AUDIO_TRAY_LAND_FIRST_RATE, AUDIO_TRAY_LAND_LAST_RATE, AUDIO_TRAY_LAND_MIN_INTERVAL, DEFAULT_TUNING, DESIGN_H, DESIGN_W, ERROR_HINT_BLIND_STREAK, ERROR_HINT_WRONG_STREAK, FLOW_COMBO_BONUS_SEC_LV3, FLOW_COMBO_BONUS_SEC_LV4, FLOW_COMBO_MILESTONE_BONUS_SEC, FLOW_COMBO_MILESTONE_STEP, FLOW_COMBO_RETRIEVE_EXTEND_RATIO, FLOW_COMBO_TIERS, HOURGLASS_THAW_WARN_S, IDLE_HINT_DELAY_MS, IMPACT_TIER_BIG_MIN, IRON_STAGE1_MS, LOCATE_HINT_RECT, PANORAMA_SHOW_DELTA, POWERUP_BUY_DENIED_HINT, POWERUP_CAST_FREEZE_MAX_PER_LEVEL, POWERUP_CAST_FREEZE_S, PUZZLE_BAND, REVIVE_MAX_PER_LEVEL, SELECT_LIFT_MS, SMART_AUTO_SELECT_DELAY_MS, SMART_URGENT_FREE_SLOTS, SOLVER_HINT_MS, SOLVER_MAX_CELLS, SOLVER_STAGGER_MS, STAGE_BONUS_TIME, TRAY_BASE_SLOTS, TRAY_COLS, URGENT_VISUAL_HYSTERESIS_S, visualUrgentThresholdSec, trayLayout, arcRangeOfLevel, bgmClipForTier, calmSecondsFor, clockTierMultiplier, computeClearStars, computeFlowBeatPoints, computeNormalLevelScore, flowComboMultiplierForTier, flowComboTierForStreak, flowComboWindowForTier, gridLayoutFor, hourglassFreezeSeconds, hitGridCell, isBossLevelId, levelDifficultyMultiplier, liveDesignHeight, menuAnchors, nextBeadLod, nextTierFor, normalSettleScore, placeCadenceForBatch, placeVolumeForRate, reviveBonusFor, solverSequenceMs, stageParamsFor, tierSecondsFor, trayPreviewFits, type AllPowerupType, type BeadSizeKind, type BeadsTuning, type GridLayout, type PowerupLevel, type PowerupType, validatedSprintTime } from '../config/tuning.js';
import { BEADS_AUDIO_VOICES } from '../config/audio-voices.js';
import { difficultyOf } from './difficulty.js';
import {
  LEVELS,
  buildStagePattern,
  decoyColorIndices,
  levelIdOf,
  levelIdentityKeys,
  validateBeadsLevel,
  type BeadsLevelRaw,
} from '../config/levels.js';
import { applyMisplacedToGrid } from './misplaced-assembler.js';
import { collectMisplacedGroup } from '../entities/grid.js';
import {
  decideSmartAutoSelectAfterPlace,
  decideSmartAutoSelectAfterRetrieve,
} from '../systems/smart-select.js';
import { BeadGrid } from '../entities/grid.js';
import { Tray } from '../entities/tray.js';
import {
  PowerupSystem,
  type AffectedCell,
  type MisplacedBead,
  type PowerupInputs,
  type PowerupOutcome,
  type TrayBead,
  type TrayMove,
} from '../systems/powerups.js';
import {
  defaultPowerupLevels,
  normalizePowerupLevel,
  normalizePowerupLevels,
  type PowerupLevels,
} from '../systems/powerup-upgrade.js';
import { resolveEffectiveApprenticeRankWithAura } from '../systems/flow-aura.js';
import { hitBuyConfirm } from '../systems/buy-confirm-panel.js';
import { FinishPanel, } from '../systems/finish-panel.js';
import { SprintSettlePanel, } from '../systems/sprint-settle.js';
import { comboVfxSpec, type ComboVfxKind } from '../systems/combo-vfx.js';
import {
  ClearPanel,
  artisanOrderForLevel,
  evaluateArtisanOrder,
  hitClearPanel,
  type ArtisanOrderKind,
  type ClearPanelOptions,
} from '../systems/clear-panel.js';
import { judgeRetrieve } from '../systems/retrieve.js';
import { judgePlacement, planGroupFill } from '../systems/placement.js';
import { isAutonomousOnboardingComplete } from '../systems/onboarding.js';
import { isPickInBand, pickActiveLocateTarget, pickBestNextHint, pickIdleHints, type IdleHintPick, type LocateTarget } from '../systems/idle-hint.js';
import { planConsumeOrder } from '../systems/consume-order.js';
import {
  DEFAULT_RUN_FLOW_MODIFIERS,
  canTriggerErrorHint,
  isVoidTapBeyondGuardBand,
  resolveRunFlowModifiers,
  type RunFlowModifiers,
} from '../systems/flow-modifiers.js';
import { apprenticeFlowModifiers, type ApprenticeRank } from '../systems/apprentice-track.js';
import { InRunGuideGate, type InRunGuideName } from '../systems/progressive-unlock.js';
import { Spawner } from '../systems/spawner.js';
import { computeFitZoom } from '../systems/board-camera.js';
import { GameTimer } from '../systems/timer.js';
import { SprintTracker } from '../systems/sprint.js';
import { PausePanel, type PausePanelAction } from '../systems/pause-panel.js';
import {
    RankPanel,
    rankTheme,
    type RankPanelAction,
    type RankPanelView,
} from '../systems/rank-panel.js';
import {
  PHASE_TRANSITIONS,
  createSnapshot,
  type BeadsPhase,
  type BeadsSnapshot,
  type ColorCueMode,
  type GameMode,
} from './state.js';
import {
  BEADS_MIGRATIONS,
  SAVE_KEY,
  SAVE_VERSION,
  bootLevel,
  collapseStars,
  defaultBeadsSave,
  flattenStars,
  normalizeBeadsSave,
  preserveCorruptBackup,
  toBeadsSavePatch,
  type BeadsSave,
  type FirstClearRecord,
} from './save-schema.js';
import type { BeadsPalette } from '../view/palette.js'; // WXG-T-420 T9：只取类型作字段面，渲染绑定已上移
import { dbgChipAt, perfPanelHit } from '../config/perf-panel.js'; // `[WXG-T-1116/1119]` 面板与 chip 命中（与绘制同源；T9 门 ⇒ 不经 view）
import { PERF_UI_REFRESH_FRAMES } from '../config/perf-panel.js'; // `[WXG-T-1120]` 覆层数值降频周期
import { DBG_CAP_30, DBG_CHIP_BITS } from '../config/debug-flags.js'; // `[WXG-T-1119]` 归因位（视图只读同一张表）
// **EP12-S8**：整套皮肤的注册真源（注册序即循环序；`DEFAULT_SKIN_ID` = 默认肤，⛔ 不另写字面量）。
import { DEFAULT_SKIN, DEFAULT_SKIN_ID, skinById } from '../config/skins/registry.js';
import { isRegisteredStyleId } from '../config/bead-styles/registry.js'; // `[WXG-T-1191]` 试用珠面合法性校验（同 normalizeSettings 门）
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
import { hitTrayPanel, hitTraySlot } from './beads-game/hit-test.js';
import {
  attachAudioCues,
  fireShare,
  hapticKindForMaterial,
  requestRewardedAd,
} from './beads-game/effects-dispatch.js';
import {
  applyMaterialAudioRate,
  applyMaterialVolume,
  hapticForBatchImpact,
  resolveBeadMaterialFeedback,
} from '../config/bead-material-feedback.js';
import { projectSnapshot, type SnapshotSource } from './beads-game/snapshot-projection.js';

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

/**
 * G2′ `vfx_solver_restore` 队列槽（WXG-T-150 / `assets-spec §1.6.2a`）。
 *
 * 命名成单独类型（而非内联）是为了给相 B 的执行入口 `_solveMisplaced` 一个
 * **可空**形参：`null` = 手动路径（走 G1 单槽门），非空 = 解环器路径（进队列）。
 */
interface SolverFxQueue {
  /** 序列内已推进的毫秒。 */
  elapsedMs: number;
  /** `solverSequenceMs(count)` ⇒ 快照标量的分母（单一真源在 tuning）。 */
  totalMs: number;
  /** 点名颗数（= `cellRows` 有效长度）。 */
  count: number;
  /** 下一颗待执行的序号（`while` 追帧用）。 */
  step: number;
  /** 实际归位成功的颗数（序列末过关判定与零归位警告用）。 */
  solved: number;
  readonly cellRows: number[];
  readonly cellCols: number[];
  landCount: number;
  readonly landRows: number[];
  readonly landCols: number[];
  readonly landSteps: number[];
  /** `[WXG-T-1290 · spec §3.4]` 点名道具种（`_armSolverFx` 传入；`randomRestore` 驱动筛豆微晃）。 */
  kind?: 'windowRestore' | 'randomRestore';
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
/**
 * 权威玩法态（WXG-T-420 T9：不再 `implements Game` —— 去掉了 `buildRenderModel` 这条腿，
 * 框架 `Game` 契约由 `BeadsShell` 承担；`createBeadsGame` 因此**不再可直接 drop-in** 给
 * `App`，须经壳或自行接上 `ui/play-binding.ts` 的渲染腿）。
 */
export class BeadsGame {
  readonly id = 'beads';
  readonly tuning: BeadsTuning;
  /**
   * UI 令牌实例（渲染链唯一消费面：`buildBeadsView` 逐参传递，下游零改动）。
   * **EP12-S8**：不再是构造期常量——换肤 = **换引用**（arch.md D2：`this.palette =
   * skin.tokens`，⛔ 禁 `Object.assign` 全局突变），下一帧生效、零过渡。
   * 初值 = `options.palette ?? DEFAULT_SKIN.tokens`（默认肤 tokens 直引
   * `DEFAULT_PALETTE` ⇒ 不传时渲染逐字节不变，T-267 mvp A1）。
   */
  palette: BeadsPalette;
  /**
   * clip → 合成配方（数值全为**工程占位**，见 `config/audio-voices.ts` 头注）。
   * App 把它转交给 `Platform.createAudioBackend()`，框架不持有玩法音色库（ADR-0013）。
   */
  readonly audioVoices: AudioVoices = BEADS_AUDIO_VOICES;

  private _levels: readonly BeadsLevelRaw[];
  private readonly _saveKey: string;
  /** 测试专用开关：见 {@link BeadsGameOptions.noBootAssembly}。 */
  private readonly _noBootAssembly: boolean;
  private readonly _machine: StateMachine<BeadsGame, BeadsPhase>;
  private readonly _snapshot: BeadsSnapshot;
  /**
   * 快照投影的读访问宿主（WXG-T-420 T6）：构造期一次性装配的 getter 对象，逐帧交
   * `projectSnapshot` 只读 ⇒ 既授予私有读访问又不公开成员，且宿主本身零分配。
   */
  private readonly _snapshotSource: SnapshotSource;
  private readonly _tray = new Tray();
  /**
   * ⛔ 供料死路径（v2.0 定时供料关停，WXG-T-136）：主循环不再 tick 供料（错位珠是
   * 唯一供给，tray-spawner v2.0 §2.2）。实例保留仅为：① 重置/续时清单的字段保留
   * （timer-gameover v1.3 §2.4 第 2 项注记）；② 崩溃快照 `spawnAcc` / `spawnInterval`
   * / `spawnFullReported` 的往返一致性；③ 供料复活零成本重启。
   */
  private readonly _spawner = new Spawner(4.0);
  private readonly _timer = new GameTimer(300);
  /**
   * `[WXG-T-1081]` 计时起跑闸：**首次有效选中/放置之前不计时**（用户 2026-11-25 令
   * 「游戏未有任何点击变化时候，倒计时不要开始计时」）。
   *
   * 旧口径 = 进关即起跑（`GameTimer.tick` 每帧无条件递减，T-1071 曾据此钉过一条「进关即走」的
   * 回归门）；用户实机体验后裁定改为**等玩家动第一下**。置位点 = 选中生效处（棋盘 `board:selected`
   * / 托盘 `tray:selected`）——那是所有清除/放置/交换路径的共同前置，一处收口即覆盖全部操作。
   * 开局（`startLevel` / `sprint` 重置）回 false。
   */
  private _clockArmed = false;
  /** `[WXG-T-1081]` 见 {@link BeadsGameOptions.armClockOnStart}（测试专用，生产恒 false）。 */
  private readonly _armClockOnStart: boolean = false;
  private readonly _sprint = new SprintTracker();
  /** S9 pause panel: geometry + hit testing only; never gameplay state. */
  private readonly _panel = new PausePanel();
  /**
   * S6 道具系统（`powerups.md`）。持有**只读镜像**与三计数；清槽仍由 `_tray`
   * 执行（§2.4），网格与时钟零接触（§2.2 明确边界）。
   */
  private readonly _powerups = new PowerupSystem();
  /**
   * 轻提示通道（`§2.6` 占位 / EP15 §8-10 托管接管・停机同通道）：成功使用 / 换关即清。
   * `_hintTtlMs` > 0 = 限时提示（到期自动清），0 = 常驻到下一个清点（旧道具提示口径）。
   */
  private _powerupHint = '';
  private _hintTtlMs = 0;
  private _hintTone: ToastTone = 'info';
  private _hintElapsedMs = 0;
  private _hintTotalMs = 0;
  /**
   * 待确认的豆子购买（`ux-spec §3.7`，§3.6 v1.80 出口）：非 null ⇒ 确认弹窗打开，
   * 期间**全控件不响应**（模态）；确定才扣豆，取消/板外/换关/重试即清。
   */
  private _pendingBuy: AllPowerupType | null = null;
  /**
   * `[WXG-T-1222]` 包 3：购买确认弹窗 Q 弹动效时钟（开 `_pendingBuy` 时 open、
   * 确认 / 取消 / 换关 reset；`reduceMotion` ⇒ 时长 0 直通）。表现层，不随相位冻结。
   */
  private readonly _buyConfirmModal = new ModalLifecycle();
  /**
   * S7 结算·过关面板（WXG-T-063）。`LEVEL_CLEAR` 由它**等按钮**推进
   * （`ux-spec §4` 流转表），取代此前的「1.4s 自动进下一关」占位。
   */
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
  /**
   * S7 通关画面（FINISH，WXG-T-066）：`ux-spec §3.6` 全屏庆祝 + 星级总览 + 双钮
   * （去冲刺 / 重玩第 1 关）。进入条件与出口见 `core-loop §4` 与判据 `§8-8`。
   */
  private readonly _finishPanel = new FinishPanel();
  /**
   * 每关**历史最好**星级（`0` = 未通关），下标 = `levelIndex`；通关画面总览的数据源。
   * **权威在存档**（S8 GDD §2.2 的 `stars`，WXG-T-071 落码）：BOOT 装载、过关时随
   * `_persistProgress()` 写回；本字段是内存**镜像**（与 `_sprintBestScore` 同判例）。
   */
  private _starsByLevel: number[] = [];
  /**
   * 每关**历史最佳品质分**（C7 结算分，ADR-0035 §3.2.1 ①；Q1 = B 品质分单榜）。
   * 权威在存档 `settleBestByUid`，本字段是内存镜像（同 `_starsByLevel` 判例）：
   * BOOT 装载、通关帧取 `max(旧, 新)`、随 `_persistProgress()` 写回。
   * 键 = 关卡稳定身份 token（同一根 `_levelKeys` 轴）；稀疏 ⇒ 无条目 = 未通关。
   */
  private _settleBestByUid: Record<string, number> = {};
  /** `[WXG-T-1291 · spec §3.4]` 每关历史最高连击账内存镜像（存档 `bestComboByUid`）。 */
  private _bestComboByUid: Record<string, number> = {};
  /** [WXG-T-1186] 首通纪念账镜像；仅首通写一次，BOOT / 云合并时整体装载。 */
  private _firstClearByUid: Record<string, FirstClearRecord> = {};
  /** [WXG-T-1186] 墙钟注入；默认 Date.now。 */
  private readonly _clock: () => number;
  /**
   * 关表的**稳定身份轴**只读镜像（ADR-0034 **DEC-3**）：第 i 项 = 第 i 关的存档记账 token，
   * 与 `_levels` 同生命周期。星账的 uid↔index 换算只发生在**既有两个边界点**
   * （BOOT 读档展平 / `_persistProgress` 收拢），各恰一次；本镜像**只在关表装配处**构造
   * （下方 BOOT 与 `importLevel` 两处）。⛔ 视图 / 结算 / 每帧路径不得再构造——那会
   * 重新开出一条「按存档长度反推关身份」的第二条读取路径（`save-progress v1.3 §8-22-④` 静态臂）。
   * L5：它是关表的派生只读镜像，**不是游戏状态**；无身份槽取 `''`（dev 导入草案，不入档）。
   */
  private _levelKeys: readonly string[] = [];
  /**
   * 本局所打档位（§3.7 v1.50）。**选档即定星**：过关星级 = 本值，与剩余时间占比无关。
   * 由 `_setupLevel` 按双条件闸门推导（(a) 本关前一档已过 ∧ (b) 上一关同档已过，首关豁免 (b)）。
   * 冲刺模式不走关卡档位 ⇒ 本值不影响 sprint 结算（sprint 无星）。
   */
  private _tierThisLevel = 1;
  /** 本局档位（1/2/3）。view / 测试只读。 */
  get tierThisLevel(): number {
    return this._tierThisLevel;
  }
  /**
   * §3.5/§3.7 v2.23（从容一局，WXG-T-1270）连败记账 + 本局从容标记（**纯内存**，
   * ⛔ 不入长期存档 `save-schema.ts`，也不入回放镜像）。记账仅普通模式、非回放沙箱
   * 进 `game-over` 时更新（`game-over` onEnter）；过关（`level-clear`）清零；
   * `_setupLevel` 装配换关（key 不同）清零、同关重试保留。
   */
  private _failStreakLevelKey = '';
  private _failStreakCount = 0;
  /** 本局是否从容一局（`retryLevel(true)` 且达阈值时开启；普通局 / 换关一律 `false`）。 */
  private _calmMode = false;
  /** 本局是否从容一局（只读：视图据 `snap.calmMode` 切关标后缀与结算提示行）。 */
  get calmMode(): boolean {
    return this._calmMode;
  }
  /**
   * 失败面板「从容一局」可选钮的资格门（`WXG-T-1310` 已下掉入口：恒返回 `false`，
   * 时间到无广告时仅留「重玩本关 / 回主菜单」）。
   */
  get calmOfferAvailable(): boolean {
    return false;
  }
  /** Read-only horizontal board camera offset in design units (for diagnostics/motion probes). */
  get boardCameraOffsetX(): number {
    return this._board.camera.offsetX;
  }
  /** 已触发过入场音效的**关数**（每关一次，逐关 150ms）。 */
  private _finishRowsAnnounced = 0;
  /**
   * P0-1 本章收尾：FINISH 总览展示到哪一关（0-based，含）。`-1` = 未进本章结算
   * ⇒ 退回全表长度（旧口径）。章界真源 = `arcs.ts::ARCS[].levelRefs` ⇒ `isBossLevelId`。
   */
  private _finishEndIndex = -1;
  /** `[WXG-T-923]` 通关画面总览首行下标（0-based）；`-1` = 未进章末结算（退回全表口径）。 */
  private _finishStartIndex = -1;
  /** `[WXG-T-923]` 本次 FINISH 是否 = 全部开放内容通关（标题分档：全部通关 / 本章通关）。 */
  private _finishAllClear = false;
  private _finishReturnToClear = false;
  /**
   * S7 冲刺结算面板（`ux-spec §3.5` **左列**，WXG-T-067）：冲刺归零时复用 `GAME_OVER`
   * 相位展示「单局 / 最高梯位 / 最高连击」+ 双钮（再来一局 / 返回关卡），且**不出现**
   * 续时主钮（§3.5 明文）。
   */
  private readonly _sprintSettle = new SprintSettlePanel();
  /**
   * 好友榜面板占位（ADR-0035 §5.2 S-3）。theme 在构造期由 palette 派生；
   * 宿主 Provider 由 `init(services)` attach。
   */
  private readonly _rankPanel: RankPanel;
  private _openDataProvider: OpenDataProvider | null = null;
  private _lastReportedRankTotal = 0;
  /** 反馈特效时钟（协作类，见 beads-game/feedback-fx.ts）：连击 / 脉冲 / 抬起 / 各反馈计时全归其内。 */
  private readonly _fx: FeedbackFx;
  /**
   * G2′ `vfx_solver_restore` 解环器归位队列（WXG-T-150 / `assets-spec §1.6.2a`）。
   *
   * ⚠️ **与 `_placeFx` / `_sweepElapsedMs` 不同类**：本槽的推进**会改棋盘**（相 B 到点才真
   * 正 `_solveMisplaced`）⇒ 它是玩法提交时序的一部分，必须走 `playing` 相位守卫，
   * **不能**放进 `_update` 尾部的「表现层不冻结」那一串。用户 2026-09-17 裁定「甲：
   * 归位延后到相 A 200ms 之后」⇒ `powerup:used` 只点名，`bead:placed` / 过关判定
   * 都推到各自到点的那一帧。
   *
   * 数组定长预分配（`SOLVER_MAX_CELLS` / ×2），逐帧只写值（热路径零分配）。
   */
  private _solverFx: SolverFxQueue | null = null;
  /** 庆祝放完后待开的结算面板（避免离场后残留门在别的相位把面板掀开）。 */
  private _clearPanelPending = false;
  /** 珠色守恒哨兵（T-244 二十二批）：状态与比对全在协作类里，见 `./beads-game/bead-conservation.ts`。 */
  private readonly _conservation: BeadConservation;
  /** 首屏引导已完成（老玩家 BOOT 即 true；首次玩家首次落子后置 true）。一置不再重现。 */
  /**
   * **[WXG-T-239 · 2026-10-04 用户裁「先把新手引导留档，实现上先屏蔽掉，后期统一调整」]**
   * ~~GAP-03/04 首屏引导总开关 —— 当前 = `false`（屏蔽显示，设计与规格全部留档）~~
   * ⇒ **[WXG-T-1153 · TODO-FLOW-06 恢复 = `true`]**：引导按「首关 15 秒零文字 3 步软引导」
   * 重做后重新开启（正本 = `production/specs/beads-flow-06-onboarding/spec.md`）。
   *
   * ## 恢复后的口径（WXG-T-1153 逐条核销上方历史注记）
   * - 触发门收窄：**首关**（`levelIndex === 0 && levels[0]?.id === 1`）+ 普通模式 PLAYING
   *   + `!_onboardDone`（见 `snapshot-projection.ts` 激活公式）⇒ 测试关（id 90/91）零受扰。
   * - 退场门改写：首次**盘内直填**（`onDirectFillCompleted`）或自主落子累计
   *   `≥ 3 组且 ≥ 6 颗`（`isAutonomousOnboardingComplete`）或普通模式过关
   *   `_persistProgress` 兜底 ⇒ 才写 `onboarded: true`；旧「首次单颗落子即置位」腿已移除。
   * - 旧缺陷「无存档默认 `true` 不引导」**按本单契约保留**（`save = null` 单测路径零拦断，
   *   spec §3）；重看演示走引擎 API `resetOnboarding()`（设置弹窗入口 = 后续单）。
   */
  private static readonly ONBOARDING_ENABLED = true;

  private _onboardDone = true;
  /** `[WXG-T-1153]` 自主退场计数：本关经托盘成功落子的**组数**（`_setupLevel` 复位）。 */
  private _onboardPlacedGroups = 0;
  /** `[WXG-T-1153]` 自主退场计数：本关经托盘成功落子的**颗数**（`_setupLevel` 复位）。 */
  private _onboardPlacedBeads = 0;
  /**
   * 载体④（ux-spec v1.30 · `forensics/wxg-t-182-g3-derangement-deadlock.md` §3 Q1）：
   * 托盘**已满**且选中态点洞被色拒 ⇒ 置真，由快照投影把 `hint` 指回该色可直填的错位格。
   * 复位 = 本类托盘落子成功（`_placeSelected` 的 `placed` 分支）；显示另受
   * `tray.freeCount === 0` 每帧重算 ⇒ 托盘一有空位自动撤。⛔ 不走 wrong-fx 腿（其时长
   * `WRONG_FX_MS = 200` 不足以完成「发现」），也不新增计时器 / 时长值。
   */
  private _trayFullRejected = false;
  /**
   * `[WXG-T-1173]` 闲置选珠提示（spec §3.2）：累加器 ms。飞行 / 扫光 / 烫熨 / 首关引导
   * 进行中只冻结不归零；离开 playing 或出现选中全清。
   */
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
  /**
   * `[WXG-T-1205 · spec §3.6]` 选中态防卡壳时钟（零分配标量）：累计 ms、单次触发旗、
   * 选中键（无选中 `0`；托盘选中 = 色号；盘面选中 = `(1<<16)|(row<<8)|col`）。
   * 离开 playing / 选中结束（成功落子/取回锚清空的第一帧）一律归零。
   */
  private _selectedIdleMs = 0;
  private _selectedIdleFired = false;
  private _lastSelectedKey = 0;
  /** `[WXG-T-1205]` 定位目标复用槽（`pickActiveLocateTarget` 写入面；零堆分配）。 */
  private readonly _locateScratch: LocateTarget = { kind: 'empty', row: -1, col: -1, slot: -1, colorIdx: 0 };
  /** `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 寻珠钮冷却剩余 ms（0 = 可点；离开 playing / 换关 / 重试归零）。 */
  private _locateCooldownMs = 0;
  /**
   * `[WXG-T-1349 · spec §3.1/§3.4]` 本局心流修饰器（投影源腿）：默认 = 钳位后
   * `DEFAULT_RUN_FLOW_MODIFIERS`（`locateEnabled:false` 保金样零漂移）；{@link setFlowModifiers}
   * 注入个人档（学徒阶 / S12 `定心印`）后按 `FLOW_MODE_POLICY` 逐模式收口，⛔ 越过硬地板。
   */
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
  /**
   * `[WXG-T-1356 · spec §2.4-2]` 定格沙漏 / 演出短冻结 5 私有态（真源在本类，快照只抄 ⇒ L5；
   * 复位统一走 `_resetPowerups` 共享重建入口，判例 K-幂等门闩）。
   */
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
  /**
   * `[WXG-T-1358 · spec §2.2]` 四型道具等级（账号级；默认全 `1` 保存量单测与金样零漂移）。
   * 由壳层经 {@link setPowerupLevels} 注入；局内 `_resetPowerups` ⛔ 不重置本表。
   */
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
  /**
   * `[WXG-T-1349 · spec §3.4]` 告急视觉闩锁（`+2s` 迟滞防抖：进入 `remaining <= T_vis`、
   * 退出 `remaining > T_vis + 2` ⇒ 加时不跳档闪烁）。真源在本类，投影只抄 ⇒ L5；
   * BGM 退让联动与 `urgentSprint` 消费面归 SubTask 3.2。
   */
  private _urgentVisual = false;
  /**
   * Why we entered PAUSED (WXG-T-055 D-04). `null` outside PAUSED.
   * Gear → `'manual'`; WeChat `onHide` → `'system'`. Both stay on the
   * panel until 继续 — `onResume` (foreground) never exits PAUSED.
   */
  private _pauseIntent: 'manual' | 'system' | null = null;
  /** Successful fail-page revives this attempt (reset on full level restart). */
  private _reviveCount = 0;
  /** Seconds of fail-page bonus still attached to the playable clock. */
  private _reviveBonusSec = 0;
  /**
   * 心流 combo 加时实际到账累计（`[WXG-T-1317]`；清色奖秒已删除，本账只记 combo 加时）。
   * D-4 口径 = **只加倒计时、不动判星** ⇒ 结算 elapsed / `computeClearStars` 的 total
   * 同步加回本值，判星与「无加时局」恒等（Boss 关同口径计账）。每关/冲刺局清零。
   */
  private _starJudgeBonusSec = 0;
  /** True while `rewardedAd.show()` for fail-continue is in flight. */
  private _watchingAd = false;
  /** Fail-panel hint (Noop / rejected show). Cleared on the next overlay action. */
  private _failHint = '';
  /** 退出确认态（失败放弃 / 暂停·结算·通关回主菜单共用确认对话框；离相位必清）。 */
  private _failConfirming = false;
  /** 退出确认态确定后执行的动作：回主菜单 或 暂停重玩本关。 */
  private _confirmAction: 'menu' | 'restart' = 'menu';
  /**
   * `[WXG-T-1222]` 包 3：fail 弹窗（时间到，放弃确认共用同一时钟）Q 弹动效生命周期
   * （进非冲刺 `game-over` 或切 `failConfirming` 时 open、离相位 reset；
   * `reduceMotion` ⇒ 时长 0 直通）。表现层，不随相位冻结。
   */
  private readonly _failModal = new ModalLifecycle();

  private _grid: BeadGrid = new BeadGrid(['..11..', '.1111.', '111111', '.1111.', '..11..']);
  /** 棋盘相机 + 手势（协作类；ADR-0015 丁-3 相机真源在其内，本类只读 `camera`）。 */
  private readonly _board: BoardCameraController;
  /** 输入协议（按下/抬起提交门、计量、指针缓存）；控件映射与分派仍在本类，见 beads-game/input-router.ts。 */
  private readonly _input: InputRouter;
  /** 面板相位的点击路由（协作类，见 beads-game/panel-router.ts）。 */
  private readonly _panelRouter: PanelRouter;
  /**
   * `[WXG-T-440 / ADR-0033 边界②]` 面板命中委托（壳在 `init` 后注入 = `UiRoot` 栈顶 presenter）。
   * 未注入（Node 侧直调 `tapDesign` 的用例）⇒ 回落自带 {@link _panelRouter}，行为逐字不变。
   */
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
  /**
   * 解锁位 / 续玩位的 **0-based 下标镜像**（S-2b / DEC-7）：身份 token 只住档内，
   * 运行时一律吃下标（视图契约 L5 零改动）。两值只由两处写：BOOT 归一、
   * `_persistProgress` 推进（后者只增不减，I7 棘轮）。
   */
  private _maxUnlockedIndex = 0;
  private _lastPlayedIndex = 0;
  /** D-03 崩溃恢复档 IO（另键 sidecar，WXG-T-059；与 S8 常规档物理隔离）。协作类见 beads-game/crash-snapshot-io.ts。 */
  private readonly _crashIO: CrashSnapshotIO;

  private _mode: GameMode = 'normal';
  /**
   * `[WXG-T-1189 · TODO-MT-03]` 主线游标保护：进入禅意前缓存普通关 `levelIndex`，
   * `exitToMenu()` 退出禅意时还原（`goToLevel` / `_startSprintRun` / `restartRun` 清空）。
   */
  private _zenSavedLevelIndex: number | null = null;
  /**
   * `[WXG-T-1190 · TODO-MT-04]` 每日挑战：主线游标缓存（同禅意判例）与**开局日期快照**
   * （跨午夜仍按开局键入账，spec §6 Scenario 5）。`exitToMenu()` 还原并清空。
   */
  private _dailySavedLevelIndex: number | null = null;
  private _dailyDateKey = '';
  /** `[WXG-T-1190]` 壳层同步的当日键（非每日局内切 `daily` Tab 的查询 key）。 */
  private _menuDailyDateKey: string | null = null;
  /**
   * **[WXG-T-434] 归位连击（普通模式 · 纯感官）** — MVP 验收线项，`concept §7` /
   * changelog v1.23「MVP 追加归位连击（纯感官 streak，零 HUD 数字）」。
   *
   * 与冲刺连击**共用阈值、不共用计分**：窗口 `COMBO_WINDOW_S` 与档位
   * `COMBO_STREAK_TIERS`（§3.10 C2/C3）经 {@link tierForStreak} 复用 ⇒ **零新常量**；
   * ⛔ 但不算分、不乘倍率、不上 HUD（`play-page` 的 `×M COMBO n` 恒为冲刺专属）。
   * 表现走既有三档特效（`comboVfxSpec`）+ 既有 combo 音（`effects-dispatch` 监听
   * `combo:up` / `combo:break`）。普通模式 `combo:up.multiplier` 恒发 1。
   */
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
  /**
   * [WXG-T-1286 · spec §3.3] **定长 4 槽待点火连击队列**（构造期预分配，热路径零分配）：
   * 动作拍判定后若本批有飞行在途 ⇒ 写入本队列，待 `onPlaceBatchLanded(batchId, row, col)`
   * 末珠**真实触底帧**同拍引爆（点击第 0 帧不再抢跑，spec §1 ①）。
   * `kind`：1 = tierUp（升档 VFX + `combo:up`）、2 = milestone（Lv3 `+3` 同 tierUp + 飘字）、
   * 3 = pulse（高档续连微脉冲 + 飘字，不发 `combo:up`）、4 = toastOnly（仅飘字）。
   * `_breakPlaceCombo` / `_resetPlaceCombo` 全槽作废（断连 / 换关绝不迟发过时连击）。
   */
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
  /**
   * **[WXG-T-1230] 本局（普通关）最高归位连击峰值** — 结算木牌连击小字与 `level:cleared`
   * `maxCombo` 钩子的真源。`_armPlaceCombo` 推进后只增不减；`_breakPlaceCombo` 断连**不清**
   *（峰值属整局），仅 `_resetPlaceCombo()`（换关/重开/开冲刺）归零；续时（revive）同局保留。
   */
  private _maxPlaceCombo = 0;
  /**
   * 帧序号（`update()` 每次 ++）。归位连击用它做**同帧只响一次**的守卫：
   * 一帧内连升 3 档对听觉无意义，却会各占一个 `AudioScheduler` 名额（`maxPerFrame` = 6）
   * ⇒ 把同帧的 `sfx_panel_in` 挤出预算（A05-18 判据实测）。
   */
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
  /**
   * `[WXG-T-1116]` 性能面板展开态（运行时内存态，⛔ 不入 settings 存档）：
   * **默认收起**，点面板矩形切换。重开 debugInfo / 重启游戏都回到收起。
   */
  private _debugExpanded = false;
  /**
   * `[WXG-T-1119]` 性能归因开关位掩码（`config/debug-flags.ts`；⛔ 不入存档）。
   * 只由覆层 chip 点击翻转；`debugInfo` 关掉即清零并复位帧率上限。
   */
  private _debugFlags = 0;
  /** `[WXG-T-1116]` 上一帧 `debugState` 投影的分段 / 探针行在场标记（tap 命中矩形同源用）。 */
  private _dbgSegmented = false;
  private _dbgProbed = false;
  /**
   * `[WXG-T-1120]` 覆层数值降频投影的帧计数（见 `debugState` 与 `PERF_UI_REFRESH_FRAMES`）。
   * ⛔ 不入存档、不参与玩法；覆层关时不推进。
   */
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
  /**
   * 跨章推进闸门（options.canAdvanceAcrossArc；无 shell 时 undefined ⇒ 不设门、行为逐字不变）。
   * S-4：只在**章界那一刻**参与解锁位推进（I7 棘轮），⛔ 参与门票归约本体。
   */
  private readonly _canAdvanceAcrossArc?: (fromIndex: number, toIndex: number) => boolean;
  /** `[WXG-T-1321]` FINISH 主钮门票档（进 FINISH 时按 S-4 同闸门判定；快照 + `FinishPanel.setNextArcOpen` 双消费）。 */
  private _finishNextArcOpen = false;
  /**
   * 皮肤买断拥有态（options.ownsSkin；WXG-T-363）：无 shell 时 `undefined` ⇒ **不设门**，
   * 穿/循腿行为逐字回到注入前。受理单点仍在 `GameSettings`（本类只负引用转交）。
   */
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
  /**
   * `[WXG-T-1248]` 托管激励日限句柄（壳层注入 `MetaState` 日计数）。`null` = 未注入
   * （独立 `BeadsGame` 单测实例 / 旧宿主）⇒ 点托管保留免费开关兼容腿。
   */
  private _assistAdHandlers: AssistAdHandlers | null = null;
  /** `[WXG-T-1191]` 本次结算是否已 2× 领豆（`level-clear` onEnter 复位；防同局二次翻倍，§3.3.3）。 */
  private _clearDoubled = false;
  /** `[WXG-T-1191]` 单局试用珠面 id（纯内存体验态，⛔ 写档 / ⛔ 写 settings，§3.4.1）。 */
  private _trialBeadStyle: string | null = null;
  /** `[WXG-T-1191]` 试用是否已随本局进入 `playing`（离局腿据此回退；菜单刚设未进局 ⇒ 不清，§3.4.1）。 */
  private _trialArmedInRun = false;
  /**
   * 弃局标（EP13-S3）：`showMenu`（暂停次钮回主菜单）置真，新局装配（两装配入口共经
   * {@link _clearReviveBookkeeping}）清假。广告发奖是**广播**，续时腿只认机器状态；
   * 无此标 ⇒ 「上局失败 → 回菜单 → 看体力广告」会被拉回旧失败盘白得加时。
   */
  private _abandoned = false;
  /** 0 心被拒时挂起的 run-start 续体（广告加心后重放 retry/restart）。 */
  private _pendingRunStart: (() => boolean) | null = null;
  /** BOOT validation errors — non-empty means the game refuses PLAYING. */
  private _bootErrors: string[] = [];

  /** 手指按住处的面板钮 id（无 ⇒ null）；每帧由 {@link _pressedButtonNow} 刷新。 */
  private _pressedButton: string | null = null;
  /**
   * 统一选择锚 · board 侧（input-control §2.1 v2.0，Epic T-133 E2）。`null` = 无
   * board 锚。与托盘的 `selected` 槽位态（S4）**三值互斥**：`selection ∈ {tray,
   * board, none}` 至多一侧非空——建立一侧时必须清除另一侧（换选即转移，不叠选）。
   * 生命周期 = PLAYING 局内态：`_setupLevel` / `_loadStage` 重置；不在崩溃快照里
   * （恢复后锚 = tray-or-none，与 traySelected 同批管理，E5 扩错位珠色时再议）。
   */
  /**
   * board 锚：起点 + 错位珠组的**消费序**缓存（拾取时一次算好）。
   * 【WXG-T-157 用户裁定】组 = 8 向两步（切比雪夫 ≤2）**同色**错位珠（原 WXG-T-148 ③
   * 「8 邻接 flood fill 不限色不限距」作废）；规则 2 直填后**组保持**（逐颗续填）：
   * 被填珠移出 `order`，锚珠被填 ⇒ 头珠（`row/col`）静默转移到剩余序首（快照坐标下一帧跟随）。
   * 【用户裁定 2026-09-20 · 选豆点固定】`anchorRow/anchorCol` = **拾取那一下的坐标**，
   * 填珠/收纳全程不改——它是消费序的 BFS 根，序本身只在拾取时算一次；`row/col` 只是展示用
   * 「当前头珠」，可随转移漂移，**不参与**排序。
   * 【WXG-T-186 用户裁定】`order` = `planConsumeOrder` 剥皮序（沿组连通的图上距离 ⇒
   * 不吃割点 ⇒ 同层押后引路珠），**直填与取回落槽共用同一份序**；推翻 v2.4（WXG-T-183）
   * 的「距选豆点切比雪夫」几何口径。
   */
  private _boardSelected: BoardAnchor | null = null;

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选软切入剩余毫秒（0 = 无在途）。
   * 落子 / 取回收齐清空锚时由 `_armSmartSelect` 挂起 `SMART_AUTO_SELECT_DELAY_MS`，
   * `update()` 排空后跑 4 级决策树（计划 §3.2-1）。纯标量，⛔ 不建对象（热路径零分配）。
   */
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
  /**
   * `[WXG-T-1151 · T-Fix-01]` 决策树③可视窗格范围 scratch（spec §3.2-③ / §6-5）：
   * 构造期一次性建好，调用时只改字段，⛔ 热路径零分配。
   */
  private readonly _smartBounds = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };
  // #endregion

  // #region constructor 构造函数与装配
  constructor(options: BeadsGameOptions = {}) {
    this._clock = options.clock ?? (() => Date.now());
    this.tuning = options.tuning ?? DEFAULT_TUNING;
    // EP12-S8：默认肤 tokens 直引 DEFAULT_PALETTE ⇒ 不传 options.palette 时渲染逐字节不变。
    this.palette = options.palette ?? DEFAULT_SKIN.tokens;
    this._rankPanel = new RankPanel({
      theme: rankTheme(this.palette),
      openSettings: () => {
        void this._openRankSettings();
      },
      // `[WXG-T-1190]` 注入每日能力 ⇒ 总榜/今日挑战双 Tab（key = 当日键，弹窗/结算共用）。
      // `[T-Fix-03]` 每日局内优先开局快照 `_dailyDateKey`（跨午夜不变），局外回落壳层同步键。
      dailyDateKey: () =>
        this._dailyDateKey !== '' ? this._dailyDateKey : (this._menuDailyDateKey ?? ''),
    });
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
    const self = this;
    // 快照投影宿主（WXG-T-420 T6）：逐字段 getter 回指 `self._X`，构造一次、逐帧只读不建。
    // `hudDy` / `onboardingEnabled` 分别桥接方法 `self._hudDy()` 与静态 `BeadsGame.ONBOARDING_ENABLED`。
    this._snapshotSource = {
      get machine() { return self._machine; },
      // `[WXG-T-1206 · beads-flow-hint-ui §3.3]` 寻珠钮冷却剩余 ms（投影归一 0..1）。
      get locateHintCooldownMs() { return self._locateCooldownMs; },
      // `[WXG-T-1349 · spec §3.4]` 流改器寻珠腿 + 告急闩锁 + 提示强度档（只读投影源）。
      get flowLocateEnabled() { return self._flowModifiers.locateEnabled; },
      get flowLocateCooldownMs() { return self._flowModifiers.locateCooldownMs; },
      // `[WXG-T-1351]` Wave 2-B 视图只读投影源（学徒阶 / 当前局内引导位 / 道具栏可见门）。
      get apprenticeRank() { return self._apprenticeRank; },
      get activeInRunGuideId() { return self._inRunGuideGate.activeGuideId; },
      get powerupBarVisible() { return self._powerupBarVisible; },
      get urgentVisual() { return self._urgentVisual; },
      get hintStyleTier() {
        // `[T-Fix-04 · spec §3.4]` 个人档为 `'B'` 或 **告急 / 濒满槽 / 残局** 任一命中 ⇒ 动态升 `'B'`；
        // 残局口径同 `remainingUnplaced`（`grid.misplacedCount + tray.holdingCount`）。标量比较零分配。
        const unplaced = self._unplacedTotal();
        return self._flowModifiers.hintStyleTier === 'B'
          || self._urgentVisual
          || self._tray.freeCount <= SMART_URGENT_FREE_SLOTS
          || (unplaced > 0 && unplaced <= self._flowModifiers.idleEndgameMaxUnplaced)
          ? 'B'
          : 'A';
      },
      get mode() { return self._mode; },
      // §3.5/§3.7 v2.23（从容一局，WXG-T-1270）：本局从容标 + 失败面板资格门（只读投影源）。
      get calmMode() { return self._calmMode; },
      // `[WXG-T-1230]` 归位连击峰值（只读投影源；panel 片按模式收口后写 `clearMaxCombo`）。
      get maxPlaceCombo() { return self._maxPlaceCombo; },
      // `[WXG-T-1315]` 连击奖励总加时（只读投影源；panel 片按模式收口后写 `clearComboBonusSec`）。
      get comboBonusSec() { return self._comboBonusSec; },
      get calmOfferAvailable() { return self.calmOfferAvailable; },
      get assist() { return self._assist; },
      // `[WXG-T-1248]` 托管激励日限余量（getter 惰性读，句柄注入后即生效）。
      get assistAdsLeft() { return self.assistAdsLeft; },
      get assistAdUsable() { return isPlacementAdUsable(self._services, BEADS_AD_PLACEMENTS.botAssist); },
      get replayAvailable() { return self._isReplayAvailable?.() ?? false; },
      get lastSettleScore() { return self._lastSettleScore; }, // [WXG-T-1190] daily 品质分投影源
      // `[WXG-T-1291 · spec §3.4]` 普通关心流四阶连击（mode 收口投影源；非 normal 中性值）。
      get flowComboStreak() { return self._mode === 'normal' ? self._placeStreak : 0; },
      get flowComboTier() {
        return self._mode === 'normal' ? flowComboTierForStreak(self._placeStreak) : 0;
      },
      get flowComboMultiplier() {
        return self._mode === 'normal' ? flowComboMultiplierForTier(flowComboTierForStreak(self._placeStreak)) : 1;
      },
      get flowComboWindowRatio() {
        return self._mode === 'normal' && self._placeWindowMax > 0
          ? Math.max(0, Math.min(1, self._placeWindow / self._placeWindowMax))
          : 0;
      },
      get clearIsNewBest() { return self._clearIsNewBest; },
      get clearDifficultyMul() { return self._clearDifficultyMul; },
      get clearPanelAgeMs() { return self._clearPanelAgeMs; },
      get reviveAdUsable() { return self._reviveAdUsable(); },
      get levelIndex() { return self._levelIndex; },
      get levels() { return self._levels; },
      get stageIndex() { return self._stageIndex; },
      get starsByLevel() { return self._starsByLevel; },
      // `[WXG-T-1320]` 每关历史最好得分（通关画面得分列投影源；读存档 getter 直透）。
      settleBestForLevel(index: number) { return self.settleBestForLevel(index); },
      get finishNextArcOpen() { return self._finishNextArcOpen; }, // [WXG-T-1321] FINISH 主钮门票档
      get timer() { return self._timer; },
      get grid() { return self._grid; },
      get layout() { return self._layout; },
      get board() { return self._board; },
      get tray() { return self._tray; },
      get trayCanExpand() { return self._trayCanExpand(); },
      get trayExpandFree() { return self._trayExpandFree(); },
      get powerups() { return self._powerups; },
      get powerupAdUsable() {
        return isPlacementAdUsable(self._services, BEADS_AD_PLACEMENTS.powerupWindow)
          || isPlacementAdUsable(self._services, BEADS_AD_PLACEMENTS.powerupRandom)
          || isPlacementAdUsable(self._services, BEADS_AD_PLACEMENTS.powerupTray);
      },
      get powerupHint() { return self._powerupHint; },
      get pendingBuy() { return self._pendingBuy; },
      get buyConfirmAdUsable() { return self._buyConfirmAdUsable(); },
      get powerupBalance() { return self._getPowerupBalance?.() ?? 0; },
      get powerupInventory() { return self._getPowerupInventory?.() ?? null; },
      get powerupInventoryMode() { return self._getPowerupInventory !== undefined; },
      // `[WXG-T-1362]` 四型道具等级只读投影源（真源 = 本类 `_powerupLevels`）。
      get powerupLevels() { return self._powerupLevels; },
      get clearPanel() { return self._clearPanel; },
      get finishPanel() { return self._finishPanel; },
      get sprintSettle() { return self._sprintSettle; },
      get sprint() { return self._sprint; },
      get panel() { return self._panel; },
      get settings() { return self._settings; },
      get fx() { return self._fx; },
      get input() { return self._input; },
      get solverFx() { return self._solverFx; },
      get boardSelected() { return self._boardSelected; },
      get clearCoins() { return self._clearCoins; },
      // `[WXG-T-1191]` 2× 领豆钮与试用珠面投影源（真源 getter 回指本类，⛔ 第二份状态）。
      get clearDoubleAvailable() { return self.clearDoubleAvailable; },
      get clearDoubled() { return self._clearDoubled; },
      get activeBeadStyle() { return self.activeBeadStyle; },
      get clearElapsed() { return self._clearElapsed; },
      // `[WXG-T-1231]` 匠人订单结算态投影源（真源字段回指本类，⛔ 第二份状态）。
      get clearArtisanOrderTitle() { return self._clearArtisanOrderTitle; },
      get clearArtisanOrderFirst() { return self._clearArtisanOrderFirst; },
      get clearApprenticeUnlockLine() { return self._clearApprenticeUnlockLine; },
      get clearNextTeaserLine() { return self._clearNextTeaserLine; },
      get clearSkinsShortcutVisible() { return self._clearSkinsShortcutVisible; },
      get clearPostcardShareVisible() { return self._clearPostcardShareVisible; },
      get lastStars() { return self._lastStars; },
      get pressedButton() { return self._pressedButton; },
      get sprintBestScore() { return self._sprintBestScore; },
      get isNewBest() { return self._isNewBest; },
      get debugOutlines() { return self._debugOutlines; },
      get debugPlaytest() { return self._debugPlaytest; },
      // `[WXG-T-1119]` 双保险：即使 `_debugFlags` 因故残留，覆层关掉时快照也恒 0（release 零分支）。
      get debugFlags() { return self._settings.values.debugInfo ? self._debugFlags : 0; },
      get frameMs() { return self._frameMs; },
      get hudDy() { return self._hudDy(); },
      get safeTop() { return self._safeTop; },
      get capsuleBottom() { return self._capsuleBottom; },
      get safeBottom() { return self._safeBottom; },
      get bootErrors() { return self._bootErrors; },
      get reviveCount() { return self._reviveCount; },
      get watchingAd() { return self._watchingAd; },
      get failHint() { return self._failHint; },
      get failConfirming() { return self._failConfirming; },
      get beadLod() { return self._beadLod; },
      get onboardDone() { return self._onboardDone; },
      // `[WXG-T-1153 · TODO-FLOW-06]` 首关触发门：严格限定第 1 关（生产 `id === 1`），
      // 使 `simpleTestLevel()`（id 90/91）等测试关默认零受扰。
      get onboardingLevelEligible() { return self._levelIndex === 0 && (self._levels[0]?.id === 1); },
      get trayFullRejected() { return self._trayFullRejected; },
      // `[WXG-T-1173]` 闲置提示锁存只读面（持有在本类；投影逐帧只抄「在带」结果）。
      get idleHintCount() { return self._idleHintCount; },
      get idleHintPicks() { return self._idlePicks; },
      get onboardingEnabled() { return BeadsGame.ONBOARDING_ENABLED; },
      get finishLevelCount() { return self._finishRowCount(); },
      // `[WXG-T-923]` 通关画面范围分档：首行关号 + 是否全部通关（标题/总览口径同源）。
      get finishFirstLevel() { return self._finishFirstLevel(); },
      get finishAllClear() { return self._finishAllClear; },
      get isArcFinalLevel() { return self._isArcFinalIndex(self._levelIndex); },
      // `[WXG-T-432]` 好友榜面板只读视图（投影入口落 `snapshot-projection`）。
      get rankPanel() { return self._rankPanel; },
      // `[WXG-T-1222]` 包 3：fail / 购买确认 Q 弹时钟（模版动效相位投影源）。
      get failModal() { return self._failModal; },
      get buyConfirmModal() { return self._buyConfirmModal; },
      // `[WXG-T-1356 · spec §2.4-6]` 沙漏 / 演出短冻结只读投影源（真源在本类；视图消费归 Wave 3-B）。
      get hourglassFreezeRemainingSec() { return self._freezeRemainingSec; },
      get hourglassFreezeTotalSec() { return self._freezeTotalSec; },
      get hourglassUsedThisLevel() { return self._powerups.hourglassUsedThisLevel; },
      get hourglassSlotEnabled() { return self._hourglassSlotEnabled; },
      get castFreezeActive() { return self._castFreezeRemainingSec > 0; },
      // `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】只读投影源（daily/sprint/zen 恒 false 收口）。
      get flowAuraActive() { return self._mode === 'normal' && self._flowAuraArmed; },
      get flowAuraGraduated() { return self._mode === 'normal' && self._flowAuraArmed && self._apprenticeRank >= 4; },
    };
    this._settings = new GameSettings({
      get save() { return self._save; },
      get services() { return self._services; },
      applyPalette(tokens) { self.palette = tokens; },
      emitVibrate(on) { self._emit('settings:vibrate', { on }); },
      // `[WXG-T-363]` 买断门：拥有态只经本口子读 shell 的 `MetaState`（⛔ 本类不存副本）。
      ownsSkin: this._ownsSkin,
      ownsVfxTheme: this._ownsVfxTheme,
      onSaveWritten: this._onSaveWritten,
    });
    this._fx = new FeedbackFx({
      get playing() { return self._machine.current === 'playing'; },
      get reduceMotion() { return self._settings.values.reduceMotion; },
      // [WXG-T-1147 · TODO-FLOW-02] 触底拍：声跟真实触底帧（五声音阶变调 + 0.035 抽稀地板），
      // 触觉跟节拍（首拍 / 每 2 颗 / 末拍 light）。
      // `[WXG-T-1154 · P0-3]` 末珠拍 `minInterval: 0` 强制放行 ⇒ 末音严格卡在末珠触底帧。
      // `[WXG-T-1167 · TODO-AV-04]` 实时读 `beadStyle`：倍频/音量按材质表调制（同局切换
      // 下一拍即生效）；触觉改由 `hapticForBatchImpact` 按批规模阶梯升格（大批末拍 `medium`，
      // ⛔ 绝不 `heavy`）与材质步幅驱动（`facet-4` 小/中批 ⇒ 逐字等价旧 `vibrate` 节拍，S4①）。
      // ⛔ 禁对象 spread 构造 opts（check:es5spread）。
      placeBeat(rate, _vibrate, lastInBatch, order, batchSize) {
        const profile = resolveBeadMaterialFeedback(self._settings.values.beadStyle);
        // [WXG-T-1194 · v2.17] 高音等响度微减益：随 rate 升高 volume 单调不增
        // （`placeVolumeForRate(finalRate)`），材质音量乘子叠乘后经 `applyMaterialVolume` 钳位。
        // [WXG-T-1286 · v2.24] 大批末拍叠 `AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL`（1.12）重音，
        // 经 `applyMaterialVolume` 钳 `[0.5, 1.0]` 防爆音；抽稀地板改自适应
        // `placeCadenceForBatch(batchSize).minIntervalSec`（末拍仍 `0` 强制放行）。
        const finalRate = applyMaterialAudioRate(rate, profile.place.rateMul);
        const size = batchSize ?? 1;
        const lastAccent =
          lastInBatch === true && size >= IMPACT_TIER_BIG_MIN ? AUDIO_PLACE_BIG_LAST_BEAT_VOL_MUL : 1;
        self._sfx(AUDIO_CLIP_PLACE, {
          rate: finalRate,
          minInterval: lastInBatch ? 0 : placeCadenceForBatch(size).minIntervalSec,
          volume: applyMaterialVolume(
            profile.place.volumeMul * placeVolumeForRate(finalRate) * lastAccent,
          ),
        });
        const kind = hapticForBatchImpact(order ?? 0, lastInBatch === true, batchSize ?? 1, profile);
        if (kind !== null) self._emit('haptic:trigger', { kind });
      },
      // [WXG-T-1165 · TODO-AV-02] 单色齐备引爆帧：专属 `sfx_color_complete`（Fmaj9 马林巴，
      // ⛔ 不再复用 `combo_t3`）+ medium 触觉。
      colorCueClimax() {
        self._sfx(AUDIO_CLIP_COLOR_COMPLETE);
        self._emit('haptic:trigger', { kind: 'medium' });
      },
      // [WXG-T-1164 · TODO-AV-01] 烫熨三段落点：段1 起播 = 相机复位补间；段2 起点 = 热烫音；
      // 段2 终点/快进 = "叮" + success 震动。
      // [WXG-T-1165 · TODO-AV-02] 热烫音转正 = 专用 `sfx_iron_steam` 原速（旧借
      // `sfx_dissolve@0.65` 在 200ms 上限下仅 ≈308ms 提前断尾，已撤）。
      onWaveBegin() {
        self._board.tweenToFit(IRON_STAGE1_MS);
      },
      onIronSteam() {
        self._sfx(AUDIO_CLIP_IRON_STEAM);
      },
      onIronDing() {
        self._sfx(AUDIO_CLIP_CLEAR);
        self._emit('haptic:trigger', { kind: 'success' });
      },
      // [WXG-T-1286 · spec §3.3] 末珠真实触底帧引爆待点火动作拍连击（与触底拍/冲击环同帧）。
      onPlaceBatchLanded(batchId, row, col) {
        self._onPlaceBatchLanded(batchId, row, col);
      },
      // `[WXG-T-1290 · spec §3.3]` 取回触槽拍 `sfx_tray_land`（与落子音阶 `placeBeat` 硬隔离，
      // ⛔ 不碰音阶基准）。首颗 `AUDIO_TRAY_LAND_FIRST_RATE`（0.98）允许 40ms 地板限流，
      // 末颗 `AUDIO_TRAY_LAND_LAST_RATE`（1.04）透传 `minInterval: 0` 强放行卡末珠触底帧。
      // ⛔ 禁对象 spread 构造 opts（check:es5spread）。
      trayLandBeat(lastInBatch) {
        const profile = resolveBeadMaterialFeedback(self._settings.values.beadStyle);
        self._sfx(AUDIO_CLIP_TRAY_LAND, {
          rate: applyMaterialAudioRate(
            lastInBatch ? AUDIO_TRAY_LAND_LAST_RATE : AUDIO_TRAY_LAND_FIRST_RATE,
            profile.place.rateMul,
          ),
          volume: applyMaterialVolume(profile.place.volumeMul),
          minInterval: lastInBatch ? 0 : AUDIO_TRAY_LAND_MIN_INTERVAL,
        });
      },
      // `[WXG-T-1291 · spec §3.5-7]` 飞钟到达闹钟帧：广播到达事件（effects-dispatch 派发真采样 + light 触觉）。
      onTimeBonusFlyArrived() {
        self._emit('timer:bonus-arrived', {});
      },
    });
    this._board = new BoardCameraController({
      get grid() { return self._grid; },
      get layout() { return self._layout; },
      get reduceMotion() { return self._settings.values.reduceMotion; },
      get playing() { return self._machine.current === 'playing'; },
      selectedColor() {
        // `[WXG-T-1148 S2]` 低倍智能门读当前选中色：优先托盘组色，其次 board 锚色。⛔ 与路由侧选色取同一判据。
        if (self._tray.selectedSlot >= 0) return self._tray.selectedColor;
        const a = self._boardSelected;
        return a ? a.color : -1;
      },
      handleTap(x, y) { self._input.handleTap(x, y); },
      layoutChanged() { self._recomputeLayout(); },
      // [WXG-T-1173 · spec §3.6] 箭头腿直读锁存 picks（快照只写在带那几颗）。
      idleHintCount() { return self._idleHintCount; },
      idleHintPick(i) { return self._idlePicks[i]!; },
      // `[WXG-T-1349 · spec §3.4]` 残局统一口径：全盘未归位需计入托盘持豆。
      trayHoldingCount() { return self._tray.holdingCount; },
    });
    this._hud = new HudRouter({
      get board() { return self._board; },
      get hudDy() { return self._hudDy(); },
      get mode() { return self._mode; }, // [WXG-T-1189] 禅意跳过道具卡/扩槽钮命中
      get trayExpanded() { return self._tray.expanded; },
      // [WXG-T-1189] 禅意锁 12 槽 / 未配扩槽广告位 ⇒ 扩槽钮不可见/不可点（Q2=A 双保险触摸腿）。
      get trayCanExpand() { return self._trayCanExpand(); },
      sfx(clipId: string) { self._sfx(clipId); },
      pauseManual() { self._requestPause('manual'); },
      takeOverFromBot() { return self.takeOverFromBot(); },
      usePowerup(type: PowerupType) { self.usePowerup(type); },
      requestExpand() { self.requestTrayExpand(); },
      // `[WXG-T-1206]` 免费「寻珠指路」：托管接管已在 route 内先行判定。
      triggerLocateHint() { return self.triggerLocateHint(); },
      // `[WXG-T-1349 · spec §3.5]` 钮可见门直读快照常驻面（同帧 `_syncSnapshot` 已投影；
      // 默认 `false` ⇒ 分支不可达）。⛔ 不在路由内重跑投影。
      get showLocateHint() { return self._snapshot.showLocateHint; },
      // `[WXG-T-1359 · spec §2.5/§3.1]` 道具栏可见门（真源 = `_powerupBarVisible`；隐藏期道具卡零误触）。
      get powerupBarVisible() { return self._powerupBarVisible; },
      get hourglassSlotEnabled() { return self._hourglassSlotEnabled; },
      requestHourglassFromHud() { self.requestHourglassFromHud(); },
    });
    this._boardTaps = new BoardTapRouter({
      get grid() { return self._grid; },
      get tray() { return self._tray; },
      get boardSelected() { return self._boardSelected; },
      setBoardSelected(anchor: BoardAnchor | null) { self._boardSelected = anchor; },
      get fx() { return self._fx; },
      get mode() { return self._mode; },
      emit(type, payload) { self._emit(type, payload); },
      checkConservation(op: string) { self._conservation.check(op); },
      completeStage() { self._completeStage(); },
      requestLevelClear() { self._machine.transition('level-clear'); },
      countAction(ok: boolean) { return self._countAction(ok); },
      reportCommand(type, args) { self._reportCommand(type, args); },
      placeSelected(row: number, col: number) { return self._placeSelected(row, col); },
      selectTraySlot(slot: number) { return self.selectTraySlot(slot); },
      selectBoardBead(row: number, col: number) { return self.selectBoardBead(row, col); },
      retrieveSelectedGroup() { return self.retrieveSelectedGroup(); },
      // [WXG-T-1205 · spec §3.5] 已选中托盘槽再点 ⇒ 雷达定位（零玩法写入/计量/录制）。
      locateSelectedTrayTarget() { self.locateSelectedTrayTarget(); },
      markConsumed() { self._consumedTap = true; },
      armDenied(row: number, col: number) { self._armDeniedFx(row, col); },
      armSmartSelect(path: number, refRow: number, refCol: number, color: number) {
        self._armSmartSelect(path, refRow, refCol, color);
      },
      hasEmptyOfColor(color: number) { return self._hasEmptyOfColor(color); },
      armDirectFillHintForColor(color: number, row: number, col: number) {
        self._armDirectFillHintForColor(color, row, col);
      },
      triggerTrayFullAlert() { self._triggerTrayFullAlert(); },
      // `[WXG-T-1349 · spec §3.6]` 出错/盲点轻提示计数腿 + 点 `void` 空白取消选中（宿主侧唯一实现）。
      noteWrongTap() { self._noteWrongTap(); },
      noteBlindTap() { self._noteBlindTap(); },
      cancelSelectionOnVoid(tapX?: number, tapY?: number) { return self._cancelSelectionOnVoid(tapX, tapY); },
      // `[WXG-T-1153 · TODO-FLOW-06]` 盘内直填退场门（直填 = 首次「体验盘内整片直填」完成）。
      // [WXG-T-1286 · spec §3.3] 同批回传动作拍锚点（末落格坐标 + 是否有飞行在途）。
      onDirectFillCompleted(placedCount: number, lastRow?: number, lastCol?: number, pushedFlight?: boolean) {
        if (placedCount > 0) self._lastValidActionMs = self._runClockMs; // `[WXG-T-1351]` 盘内直填有效操作刷新
        if (placedCount > 0) self._castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效操作即止短冻结
        self._onOnboardingDirectFill(placedCount);
        if (placedCount > 0 && self._mode === 'normal' && lastRow !== undefined && lastCol !== undefined) {
          self._armPlaceActionBeat(lastRow, lastCol, self._fx.activeBatchId, pushedFlight === true, placedCount, true);
        }
      },
    });
    this._controls = new ProgressiveControlMap({
      get phase() { return self._machine.current; },
      get mode() { return self._mode; },
      get services() { return self._services; },
      get board() { return self._board; },
      get hudDy() { return self._hudDy(); },
      get trayExpanded() { return self._tray.expanded; },
      // [WXG-T-1189] 同 HudRouter 口径：禅意或未配广告位下扩槽钮热区与显隐一并失效。
      get trayCanExpand() { return self._trayCanExpand(); },
      get reviveAvailable() { return self._reviveAvailable(); },
      // §3.5 v2.23（从容一局，WXG-T-1270）：失败面板「从容一局」钮命中门（与视图同源）。
      get calmOfferAvailable() { return self.calmOfferAvailable; },
      // `[WXG-T-1191]` 结算 2× 钮与回放钮的命中门（与视图 `clearReplayAvailable` 同口径，冻结表索引位）。
      get clearDoubleAvailable() { return self.clearDoubleAvailable; },
      get replayAvailable() { return self._isReplayAvailable?.() ?? false; },
      get levelCount() { return self._levels.length; },
      get isLastLevel() { return self._levelIndex >= self._levels.length - 1; },
      get isArcFinalLevel() { return self._isArcFinalIndex(self._levelIndex); },
      // `[WXG-T-923]` 命中已不依赖布局（按钮固定几何）⇒ 本层不再需要 finish 范围字段。
      get panel() { return self._panel; },
      get clearPanel() { return self._clearPanel; },
      get finishPanel() { return self._finishPanel; },
      get sprintSettle() { return self._sprintSettle; },
      get buyConfirmOpen() { return self._pendingBuy !== null; },
      get buyConfirmAdUsable() { return self._buyConfirmAdUsable(); },
      get hourglassSlotEnabled() { return self._hourglassSlotEnabled; },
      get powerupBarVisible() { return self._powerupBarVisible; },
      // `[WXG-T-1222]` 包 3：放弃确认态（hitUi / pressedButton 走 hitFailConfirm 含右上叉）。
      get failConfirming() { return self._failConfirming; },
      get assistAdUsable() { return isPlacementAdUsable(self._services, BEADS_AD_PLACEMENTS.botAssist); },
      get showLocateHint() { return self._snapshot.showLocateHint; },
    }, () => self._clearSkinsShortcutVisible, () => self._clearPostcardShareVisible);
    this._panelRouter = new PanelRouter({
      get mode() { return self._mode; },
      get reviveAvailable() { return self._reviveAvailable(); },
      // §3.5 v2.23（从容一局，WXG-T-1270）：失败面板透传资格门 + calm-retry 路由入口。
      get calmOfferAvailable() { return self.calmOfferAvailable; },
      retryLevelCalm() { self.retryLevel(true); },
      get failConfirming() { return self._failConfirming; },
      get assistAdUsable() { return isPlacementAdUsable(self._services, BEADS_AD_PLACEMENTS.botAssist); },
      get levelCount() { return self._levels.length; },
      // `[WXG-T-923]` 命中已不依赖布局（按钮固定几何）⇒ 本层不再需要 finish 范围字段。
      get panel() { return self._panel; },
      get clearPanel() { return self._clearPanel; },
      get finishPanel() { return self._finishPanel; },
      get sprintSettle() { return self._sprintSettle; },
      clearPanelOptions() { return self._controls.clearPanelOptions(); },
      sfx(clipId: string) { self._sfx(clipId); },
      startNormal() { self.startNormal(); },
      retryLevel() { self.retryLevel(); },
      requestRevive() { self.requestRevive(); },
      requestDoubleCoins() { self.requestDoubleCoins(); }, // [WXG-T-1191] 结算「▶ 2× 领豆」：不关面板
      advanceAfterClear() { self._advanceAfterClear(); },
      startSprintRun() { self._startSprintRun(); },
      restartRun() { self.restartRun(); },
      openMenu() { self._onMenuRequest?.(); }, // core-loop v2.3：go-menu 同通道（pause-settings §2.2 判例）
      confirmExit() {
        if (self._confirmAction === 'restart') self._resetLevelForArtifact();
        else self._onMenuRequest?.();
      },
      closeFinish() { return self.closeFinish(); },
      enterNextArc() { return self.enterNextArc(); }, // [WXG-T-1321] FINISH 主钮「进入下一章」
      openReplay() { self._onReplayRequest?.(); }, // EP15-S4：结算「回放」钮 → 壳层回放页
      applyPanelAction(action: PausePanelAction) { self._applyPanelAction(action); },
      share() { self._share(); },
      openLevelRank() { self.openLevelRank(); },
      openDailyRank() { self.openDailyRank(); },
      setFailConfirming(yes: boolean) { self._setFailConfirming(yes); },
    });
    this._input = new InputRouter({
      get phase() { return self._machine.current; },
      get services() { return self._services; },
      get board() { return self._board; },
      // `[WXG-T-1154 · P1-11]` 购买确认弹窗在屏 ⇒ `navigationHit` 让位（⛔ 弹窗钮与
      // 底部导航条带重叠时误触切走关卡）。
      get buyConfirmOpen() { return self._pendingBuy !== null; },
      hitUiControl(x: number, y: number) { return self._controls.hitUi(x, y); },
      // `[WXG-T-1089]` 起手域扩展：带外命中盘面格也算棋盘腿（抬起提交 + 可拖动）。
      hitBoardCellAt(x: number, y: number) { return self.hitBoardCellAt(x, y); },
      dispatchTap(x: number, y: number) { self._routeTap(x, y); },
    });
    this._conservation = new BeadConservation({
      get grid() { return self._grid; },
      get tray() { return self._tray; },
    });
    this._crashIO = new CrashSnapshotIO({
      get phase() { return self._machine.current; },
      get levels() { return self._levels; },
      get grid() { return self._grid; },
      get tray() { return self._tray; },
      get sprint() { return self._sprint; },
      get timer() { return self._timer; },
      get spawner() { return self._spawner; },
      get powerups() { return self._powerups; },
      get mode() { return self._mode; },
      set mode(v: GameMode) { self._mode = v; },
      // §3.5/§3.7 v2.23（从容一局，WXG-T-1270）：崩溃快照保真（capture 写 / apply 置 `setupLevel` 后写回）。
      get calmMode() { return self._calmMode; },
      set calmMode(v: boolean) { self._calmMode = v; },
      // `[WXG-T-1230]` 连击峰值崩溃保值：capture 读 / apply 置 `setupLevel` 后写回（同 `calmMode` 判例）。
      get maxPlaceCombo() { return self._maxPlaceCombo; },
      set maxPlaceCombo(v: number) { self._maxPlaceCombo = v; },
      // `[WXG-T-1294 · spec §3.5 P2-2]` 心流落珠分崩溃保值：capture 读 / apply 置 `setupLevel` 后写回。
      get runFlowScore() { return self._runFlowScore; },
      set runFlowScore(v: number) { self._runFlowScore = v; },
      get levelIndex() { return self._levelIndex; },
      set levelIndex(v: number) { self._levelIndex = v; },
      get pauseIntent() { return self._pauseIntent; },
      set pauseIntent(v: 'manual' | 'system' | null) { self._pauseIntent = v; },
      get reviveCount() { return self._reviveCount; },
      set reviveCount(v: number) { self._reviveCount = v; },
      get reviveBonusSec() { return self._reviveBonusSec; },
      set reviveBonusSec(v: number) { self._reviveBonusSec = v; },
      get isNewBest() { return self._isNewBest; },
      set isNewBest(v: boolean) { self._isNewBest = v; },
      loadStage(stageIndex: number) { self._loadStage(stageIndex); },
      setupLevel(index: number) { self._setupLevel(index); },
      resetToPaused() { self._machine.reset('paused'); },
    });
    this._machine = this._buildStateMachine();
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

  /** Hydrate local save and memory mirrors from a merged cloud save document. */
  applyMergedSave(doc: BeadsSave): void {
    const save = this._save;
    if (!save || this._levels.length === 0) return;
    const normalized = normalizeBeadsSave(doc, this._levels.length, this._levelKeys);
    save.patch(toBeadsSavePatch(normalized.save, normalized.staleKeys));
    save.save();
    this._sprintBestScore = normalized.save.sprintBestScore;
    this._sprintBestStage = normalized.save.sprintBestStage;
    this._starsByLevel = flattenStars(normalized.save.starsByUid, this._levelKeys);
    this._settleBestByUid = normalized.save.settleBestByUid;
    this._bestComboByUid = normalized.save.bestComboByUid ?? {};
    this._firstClearByUid = normalized.save.firstClearByUid;
    this._lastReportedRankTotal = settleTotalOf(this._settleBestByUid);
    this._maxUnlockedIndex = normalized.maxUnlockedIndex;
    this._lastPlayedIndex = normalized.lastPlayedIndex;
    this._onboardDone = normalized.save.onboarded;
    this._settings.load(normalized.save.settings);
  }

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

  /**
   * `[WXG-T-1349 · spec §3.1]` 注入本局心流修饰器的**唯一公开面**（学徒阶 / S12 `定心印` 的
   * 数据源归 `WXG-T-1351`，本单只提供注入口）：原始档存 `_flowRaw` 后一律经
   * `resolveRunFlowModifiers` 按当前模式收口（每日/冲刺 → 0 阶固定基准，⛔ 个人满配）。
   * 换关 / 重试经 `_setupLevel` 用同一原始档按新模式重解析。`raw` 省略 ⇒ 回默认基线。
   */
  setFlowModifiers(raw?: Partial<RunFlowModifiers>): void {
    this._flowRaw = raw ?? {};
    this._flowModifiers = resolveRunFlowModifiers(this._mode, this._flowRaw);
    // 中盘/残局阈值随钳位档归位（`_idleNeedMs` = 默认档读数，废 20s 退避后恒等于本局档）。
    this._idleNeedMs = this._flowModifiers.idleDelayMs;
  }

  /** `[WXG-T-1351]` 注入学徒阶（钳 `0..4`；供错点双闸门冷却与快照投影）。 */
  setApprenticeRank(rank: number): void {
    this._apprenticeRank = (Number.isFinite(rank) ? Math.max(0, Math.min(4, Math.trunc(rank))) : 0) as ApprenticeRank;
  }

  get apprenticeRank(): number {
    return this._apprenticeRank;
  }

  /**
   * `[WXG-T-1358 · spec §2.2]` 注入四型道具等级（清洗归一：非法/越界回 `1`，钳 `[1, 3]`）。
   * 账号级状态，⛔ 不经 `_resetPowerups` 重置。
   */
  setPowerupLevels(levels: Partial<Record<AllPowerupType, PowerupLevel>>): void {
    this._powerupLevels = normalizePowerupLevels(levels);
  }

  get powerupLevels(): PowerupLevels {
    return this._powerupLevels;
  }

  /**
   * `[WXG-T-1358 · spec §2.4]` 注入轨道二【灵光心流 A′】待激活态（仅 `normal` 生效；
   * 未毕业临时 `rank + 1`、毕业呈现 `graduated` 光韵标记）。切换即按 A′ 重算本局
   * 心流修饰器（若已注入学徒档），并同步快照只读投影。
   */
  setFlowAuraActive(armed: boolean): void {
    const next = armed === true;
    if (this._flowAuraArmed === next) return;
    this._flowAuraArmed = next;
    if (this._hasApprenticeFlow) this._refreshApprenticeFlow();
  }

  /** `[WXG-T-1358 · spec §2.4]` 本局灵光是否生效（仅 `normal` 且待激活）。 */
  get flowAuraActive(): boolean {
    return this._mode === 'normal' && this._flowAuraArmed;
  }

  /**
   * `[WXG-T-1358 · spec §2.5]` 录像头修饰器快照：全默认 ⇒ `null`（旧录像不写 `modifiers`，
   * 保既有 `replay-*` 测试零破坏）。不 import `replay/**`（ADR-0038 分层），返回结构型。
   */
  getReplayModifiers(): {
    readonly powerupLevels: PowerupLevels;
    readonly flowAuraActive: boolean;
    readonly apprenticeRank: number;
  } | null {
    const lv = this._powerupLevels;
    const auraActive = this._mode === 'normal' && this._flowAuraArmed;
    const allDefault =
      lv.windowRestore === 1 &&
      lv.randomRestore === 1 &&
      lv.trayRestore === 1 &&
      lv.hourglass === 1;
    if (allDefault && !auraActive && this._apprenticeRank === 0) return null;
    return {
      powerupLevels: lv,
      flowAuraActive: auraActive,
      apprenticeRank: this._apprenticeRank,
    };
  }

  /** `[WXG-T-1358 · spec §2.4]` 按 A′ 有效阶位重算学徒心流修饰器（⛔ 绝不提前交棒定心印）。 */
  private _refreshApprenticeFlow(): void {
    const resolved = resolveEffectiveApprenticeRankWithAura(this._mode, this._apprenticeRank, this._flowAuraArmed);
    this.setFlowModifiers(
      apprenticeFlowModifiers(resolved.effectiveRank, this._apprenticeFlowSeal, this._apprenticeFlowHandedOff),
    );
  }

  /**
   * `[WXG-T-1351 · spec §2.1]` 学徒阶 + S12 `定心印` → 心流修饰器并直喂本局（`setApprenticeRank`
   * + `setFlowModifiers`；每日/冲刺由 `resolveRunFlowModifiers` 模式策略固定 0 阶）。
   * `[WXG-T-1358 · spec §2.4]` 叠加轨道二 A′：`s12HandedOff` 只认真实阶位，预览 `rank + 1` 绝不提前交棒。
   */
  applyApprenticeFlowModifiers(rank: number, hasDingXinSeal: boolean, s12HandedOff = rank >= 4): void {
    this.setApprenticeRank(rank);
    this._hasApprenticeFlow = true;
    this._apprenticeFlowSeal = hasDingXinSeal === true;
    this._apprenticeFlowHandedOff = s12HandedOff === true;
    this._refreshApprenticeFlow();
    // `[WXG-T-1359 · spec §2.4]` rank >= 1 且正在普通关新局 ⇒ 武装 1.5s 开局轻飘暖木小标
    // （切关新局另由 `_setupLevel` 武装）。
    if ((this._apprenticeRank >= 1 || this._flowAuraArmed) && this._mode === 'normal' && this._machine.current === 'playing') {
      this._fx.armOpeningTag(this._openingTagText());
    }
  }

  /**
   * `[WXG-T-1359 · spec §2.4]` 局内 6 类首次引导总开关（**默认 `false`** 保既有单测与
   * `ui-golden` 零漂移；`WXG-T-1360` 在 `progressiveUnlock: true` 时开启）。关闭 ⇒ 撤当前泡。
   */
  setInRunGuidesEnabled(enabled: boolean): void {
    this._inRunGuidesEnabled = enabled === true;
    if (!this._inRunGuidesEnabled) this._inRunGuideGate.dismiss();
  }

  /** `[WXG-T-1359 · spec §2.4]` 沙漏库存注入（默认 `0`；供 `WXG-T-1356` 接库存）。 */
  setHourglassInventoryCount(count: number): void {
    this._hourglassInventoryCount = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  }

  /**
   * `[WXG-T-1356 · spec §2.4-2 A3=A]` 沙漏槽位兼容门（**默认 `false`** ⇒ 4 槽视图不接线，
   * `ui-golden` 3 槽零漂移；Wave 3-B 壳层按渐进解锁开启）。
   */
  get hourglassSlotEnabled(): boolean {
    return this._hourglassSlotEnabled;
  }

  setHourglassSlotEnabled(enabled: boolean): void {
    this._hourglassSlotEnabled = enabled === true;
  }

  /** `[WXG-T-1359 · spec §2.4]` 学徒阶开局轻飘暖木小标文案（按阶给能力名；无阶 ⇒ ''）。
   *  `[WXG-T-1362 · spec §2.3-3]` 普通关且灵光激活时优先展示灵光短句（未毕业 / 毕业两档）。 */
  private _openingTagText(): string {
    if (this._mode === 'normal' && this._flowAuraArmed) {
      return this._apprenticeRank < 4 ? '灵光心流 · 手感升阶' : '灵光心流 · 赏豆加持';
    }
    switch (this._apprenticeRank) {
      case 1:
        return '学徒 1 阶 · 残局提示已生效';
      case 2:
        return '学徒 2 阶 · 寻珠指路已开启';
      case 3:
        return '学徒 3 阶 · 中盘提示升级';
      case 4:
        return '学徒 4 阶 · 满配能力生效';
      default:
        return '';
    }
  }

  /** `[WXG-T-1351]` 同步账号已见引导位掩码（读档 / 云合并后注入）。 */
  setSeenGuideMask(mask: number): void {
    this._inRunGuideGate.setSeenGuideMask(mask);
  }

  get seenGuideMask(): number {
    return this._inRunGuideGate.seenGuideMask;
  }

  /** `[WXG-T-1351]` 当前同屏局内引导位索引（`-1` = 无；供快照投影）。 */
  get activeInRunGuideId(): number {
    return this._inRunGuideGate.activeGuideId;
  }

  /**
   * `[WXG-T-1351]` 尝试触发一条局内首次引导（确定性运行钟 `_runClockMs` 入参）：
   * 通过互斥/节流/幂等门 ⇒ 置位 `seenGuideMask` 并广播 `in_run_guide`，返回 `true`。
   */
  tryInRunGuide(id: number | InRunGuideName): boolean {
    if (!this._inRunGuideGate.tryTrigger(id, this._runClockMs)) return false;
    this._emit('in_run_guide', {
      guideId: this._inRunGuideGate.activeGuideId,
      level: this._inRunGuideGate.activeLevel ?? 'normal',
      mode: this._mode,
    });
    return true;
  }

  /** 结束当前同屏局内引导（无在屏 ⇒ `false`）。 */
  dismissInRunGuide(): boolean {
    return this._inRunGuideGate.dismiss();
  }

  /**
   * `[WXG-T-1359 · spec §2.4]` 6 类真实玩法事件 → 首次引导统一入口：仅总开关开且
   * `mode === 'normal'` 时走 `InRunGuideGate`（互斥/节流/幂等仍由门管）。
   */
  private _tryShowInRunGuide(id: InRunGuideName | number): void {
    if (!this._inRunGuidesEnabled || this._mode !== 'normal') return;
    this.tryInRunGuide(id);
  }

  /** `[WXG-T-1359 · spec §2.4]` 选中珠色在盘面 0 空格 ⇒ 命中挡路豆提示事件。 */
  private _maybeGuideBlockedZeroEmpty(color: number): void {
    if (color <= 0) return;
    if (this._hasEmptyOfColor(color)) return;
    this._tryShowInRunGuide('blocked_zero_empty');
  }

  /** `[WXG-T-1359 · spec §2.4]` 托盘入珠后 2 类引导：同色 ≥2 普通 / 空槽 ≤2 急救。 */
  private _afterTrayInsert(): void {
    if (!this._inRunGuidesEnabled || this._mode !== 'normal') return;
    if (this._hasTraySameColorPair()) this._tryShowInRunGuide('tray_batch_pair');
    if (this._tray.freeCount <= 2) this._tryShowInRunGuide('tray_near_full');
  }

  /** `[WXG-T-1359 · spec §2.4]` 托盘是否已有任一同色 ≥2 颗（O(槽²) 扫描零分配）。 */
  private _hasTraySameColorPair(): boolean {
    const cap = this._tray.capacity;
    for (let i = 0; i < cap; i++) {
      const a = this._tray.slot(i);
      if (!a || a.state === 'free' || a.colorIdx <= 0) continue;
      for (let j = i + 1; j < cap; j++) {
        const b = this._tray.slot(j);
        if (!b || b.state === 'free') continue;
        if (b.colorIdx === a.colorIdx) return true;
      }
    }
    return false;
  }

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

  /**
   * `[WXG-T-1191]` 设置单局试用珠面（spec §3.4.1：非空时校验 `isRegisteredStyleId`，
   * 非法忽略；`null` = 清空）。写入口仅 shell 的 material-trial 发奖腿。
   */
  setTrialBeadStyle(styleId: string | null): void {
    if (styleId === null) {
      this._trialBeadStyle = null;
      return;
    }
    if (!isRegisteredStyleId(styleId)) return; // 非法 id ⇒ 忽略（同 normalizeSettings 降级门）
    this._trialBeadStyle = styleId;
  }

  /** `[WXG-T-1191]` 清空单局试用珠面（本局结束/离局自动回退腿，§3.4.1）。 */
  clearTrialBeadStyle(): void {
    this._trialBeadStyle = null;
  }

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

  // #region lifecycle-loop 生命周期与主循环
  // ─────────────────────────────────────────────────────────────── lifecycle

  init(services: GameServices): void {
    this._services = services;
    // `[WXG-T-295 续]` 对局 HUD 顶部避让：与主菜单 `menuAnchors` 同一套接口值/换算，
    // 只在小游戏宿主启用（harness / node 无刘海与胶囊 ⇒ 全部 0，旧版面逐字节不变）。
    const plat = services.platform;
    if (plat.isMiniGame) {
      const vp = services.viewport;
      const anchors = menuAnchors({
        safeTopDp: plat.safeAreaTop,
        capsuleBottomDp: plat.capsuleBottomDp,
        safeBottomDp: plat.safeAreaBottom,
        windowWidthDp: vp.fit.screenWidth,
        designHeight: vp.designHeight,
      });
      this._safeTop = anchors.st;
      this._capsuleBottom = anchors.H - anchors.btTopY;
      this._safeBottom = anchors.sb;
    }
    // ⛔ 供料死路径（WXG-T-136）：`_spawner.tick` 已摘除，游戏级 Rng 缓存随之移除；
    // S6 `random` 直接 attach 注入 Rng（铁律 L4；§8-4 有架构守卫）。供料复活时
    // 恢复 tick 调用即可（直接用 `services.rng`，无需重建字段）。
    // S6 的 `random` 只能抽自注入的 Rng（铁律 L4；§8-4 有架构守卫）。
    this._powerups.attach(services.rng);
    // 好友榜（ADR-0035 S-3/S-5）：宿主有能力才订阅；Node / web / 旧宿主传 null ⇒ 打开落 unsupported。
    this._openDataProvider = services.openData ?? null;
    this._rankPanel.attach(this._openDataProvider);

    // Preserve an unreadable document before SaveManager discards it — best effort.
    // 影子沙箱（ADR-0038 DEC-2-1）：拿到的是**影子私有内存 storage**（不传真实键、
    // 不共享真实 storage）⇒ 读写不出实例；`_persistProgress` 另有短路（DEC-2-2）。
    preserveCorruptBackup(services.storage, this._saveKey);

    this._save = new SaveManager<BeadsSave>(services.storage, {
      key: this._saveKey,
      version: SAVE_VERSION,
      defaults: defaultBeadsSave,
      // v1→v2（WXG-T-088 可访问性开关）：只升版本号，新字段交由 normalizeSettings
      // 逐字段降级——不注册则 SaveManager 会把旧档判为待迁移而重置丢进度。
      // v4→v5（ADR-0034 **DEC-4**）同一判例形状：**只做版本标记**，⛔ 不在迁移里做 uid
      // 换算（`Migration` 签名拿不到关表轴），真正的对位换算住 `normalizeBeadsSave`。
      // **S-7 改严**：链 = `BEADS_MIGRATIONS`（单一真源，每级返回 n+1）；此前四条都返回
      // `SAVE_VERSION` ⇒ 一条跳到底、后续迁移被静默跳过（ADR §6 S-7 / M-13）。
      migrations: BEADS_MIGRATIONS,
    });

    // D-03：崩溃恢复档是**另键** sidecar（提案 §5 方案 A）——S8 的键 / version /
    // `normalizeBeadsSave` 零改动，`save-schema.ts` 一字未动。
    // 影子沙箱只拿到内存 storage ⇒ 读写不出实例（DEC-2 零副作用清单）。
    this._crashIO.attach(services.storage);

    // BOOT static validation of every level: broken data must fail at boot,
    // never mid-run (core-loop §2.1 — no entering PLAYING with bad data).
    this._bootErrors = [];
    for (const level of this._levels) {
      for (const error of validateBeadsLevel(level)) {
        this._bootErrors.push(error);
      }
    }

    // ADR-0034 **DEC-3** 的轴装配点（两处之一，另一处 = `importLevel`）：身份镜像与
    // `this._levels` 同生命周期，此处**恰构造一次**；读档与写档两个边界均只读它。
    this._levelKeys = Object.freeze(levelIdentityKeys(this._levels));

    const loaded = this._save.load();
    const normalized = normalizeBeadsSave(loaded.data, this._levels.length, this._levelKeys);
    // `toBeadsSavePatch`：框架 `patch` 浅合并不删键 ⇒ 旧位置型数组需显式置 undefined 才能
    // 从档里物理消失（DEC-1「⛔ 双轨并存」的执行腿；写档频次不变，仍只下一次）。
    this._save.patch(toBeadsSavePatch(normalized.save, normalized.staleKeys));
    if (normalized.changed || loaded.wasReset) this._save.save();

    this._sprintBestScore = normalized.save.sprintBestScore;
    this._sprintBestStage = normalized.save.sprintBestStage;
    // S8 §2.2 `stars`：**边界换算恰一次**（uid 账 → 下标稠密数组，长度 = `levelKeys`）。
    // 运行时与视图继续吃下标数组（7 处取数位点零改动，ADR-0034 §4.2）⇒ 身份不进热路径。
    this._starsByLevel = flattenStars(normalized.save.starsByUid, this._levelKeys);
    // v6 品质分最佳账：归一产物本身就是新对象（稀疏），直接作内存镜像（同星账边界）。
    this._settleBestByUid = normalized.save.settleBestByUid;
    this._bestComboByUid = normalized.save.bestComboByUid ?? {};
    this._firstClearByUid = normalized.save.firstClearByUid;
    this._lastReportedRankTotal = settleTotalOf(this._settleBestByUid);
    // 两根进度指针的身份 → 下标镜像（S-2b：这是**唯一**换算处，DEC-3）。
    this._maxUnlockedIndex = normalized.maxUnlockedIndex;
    this._lastPlayedIndex = normalized.lastPlayedIndex;
    // 十个设置值整对象装载（非法值已由 `normalizeSettings` 逐字段降级为默认）；
    // 同批换皮肤 tokens 引用、按 bgm 静音态启停背景乐。
    this._settings.load(normalized.save.settings);

    this._subscribe();
    this._boot();
  }

  update(dt: number): void {
    if (!this._services) return;
    this._frameSeq += 1;
    // `[WXG-T-1351]` 确定性运行钟（随 update 累加；⛔ Date.now()）。
    this._runClockMs += Math.max(0, dt) * 1000;
    // ── 输入段（相位无关，WXG-T-100 / BD-34）────────────────────────────────
    // `InputRouter.handleTap` 的相位路由表已写全四相位（`input-control §2.3 状态门禁`：
    // PAUSED 仅暂停面板按钮；LEVEL_CLEAR / GAME_OVER / FINISH 仅各自面板按钮；
    // BOOT 全部忽略），此前唯一缺口是 `InputRouter.readFrame()` 只被 `_stepPlaying()` 调用
    // ⇒ 面板四相位收不到真链点击、面板按钮沦为空壳（真人永久卡死在暂停面板）。
    // 读输入必须**先于** `machine.update()`：帧内序为
    //   输入（段内序：状态指令 → 玩法事件）→ 连击窗 → 供料 → 计时
    // （`core-loop §2.2.2` / `pause-settings §6`）；放到 `machine.update()` 之后
    // 会把输入挤到计时之后，破坏该序。热路径零分配：`InputRouter.readFrame` 只写复用指针。
    this._input.readFrame();
    this._pressedButton = this._controls.pressedButton();
    this._machine.update(dt);
    // `[WXG-T-1148]` 相机手势步进（惯性滑行 Gliding 推进 + pan 速度采样排空）：紧随输入段，
    // 与非 playing 相位自守（面板期间清速，防回 playing 后无人驾驶起飞）。
    this._board.step(dt);
    // G2′ 相 B 到点动手：**先于**面板与表现层步进，因为本步会写棋盘并可能达成过关
    // （`cleared-priority`，core-loop §2.2.2 ⇒ 完成判定排在同一帧的事件之后）。
    this._stepSolverFx(dt);
    this._fx.stepLandings(dt); // [T-244] 组落座 + 托盘进珠：表现层（非 PLAYING 作废）
    // Panel animation is presentation, not gameplay: it keeps running while the
    // world is frozen so the enter/exit ramp never stalls (ux-spec §5).
    this._panel.update(dt * 1000);
    this._clearPanel.update(dt * 1000); // 结算面板同理：退出淡出要在离开 LEVEL_CLEAR 后跑完
    this._finishPanel.update(dt * 1000); // 通关画面同理
    this._sprintSettle.update(dt * 1000); // 冲刺结算面板同理
    this._rankPanel.update(dt * 1000); // 好友榜面板：表现层，不随相位冻结
    this._failModal.update(dt * 1000); // `[WXG-T-1222]` 包 3：fail 弹窗 Q 弹时钟（表现层）
    this._buyConfirmModal.update(dt * 1000); // `[WXG-T-1222]` 包 3：购买确认 Q 弹时钟（表现层）
    this._fx.stepPresentation(dt, this._solverFx !== null); // 连击 / 脉冲 / 抬起 / 反馈计时（表现层，不冻结）
    // `[WXG-T-994]` 轻提示 TTL（表现层，不冻结；0 = 常驻提示，等待既有清点）。
    if (this._powerupHint !== '') {
      this._hintElapsedMs += dt * 1000;
    }
    if (this._hintTtlMs > 0) {
      this._hintTtlMs = Math.max(0, this._hintTtlMs - dt * 1000);
      if (this._hintTtlMs === 0) {
        this._powerupHint = '';
        this._hintElapsedMs = 0;
        this._hintTotalMs = 0;
      }
    }
    // `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选延迟腿：待本批飞行/落座收尾后软切入；
    // 离开 playing ⇒ 立即清空挂起槽（spec §3.4 取消护栏）。
    if (this._smartMs > 0) {
      if (this._machine.current !== 'playing') this._cancelSmartSelect();
      else {
        this._smartMs -= dt * 1000;
        if (this._smartMs <= 0) this._runSmartSelect();
      }
    }
    // `[WXG-T-1173]` 离开 playing（暂停 / 面板 / 过关 / 失败）⇒ 闲置提示全清（spec §3.2：
    // 环清、累加器归零、间隔回 10 秒、避开位图清零）。守卫先行 ⇒ 稳态帧零开销。
    if (this._machine.current !== 'playing') {
      if (this._idleHintCount > 0 || this._idleMs > 0 || this._idleAvoidMask !== 0) {
        this._resetIdleHint();
      }
      // [WXG-T-1205 · spec §3.6] 离开 playing ⇒ 选中停顿态一并归零（定位脉冲由
      // `FeedbackFx.stepPresentation` 的 `!playing` 腿自清）。
      if (this._lastSelectedKey !== 0 || this._selectedIdleFired || this._selectedIdleMs > 0) {
        this._resetSelectedIdle(true); // [T-Fix-02] 连键一并清（下局新锚重新计时）
      }
      // [WXG-T-1206 · beads-flow-hint-ui §3.2] 离开 playing ⇒ 寻珠冷却归零。
      this._locateCooldownMs = 0;
      // [WXG-T-1349] 离开 playing ⇒ 告急视觉闩锁归位（下局重新进档）。
      // [T-Fix-02 · spec §3.5] 同腿恢复 BGM 常态音量（暂停/过关/失败/退菜单均经此，幂等零开销）。
      this._urgentVisual = false;
      this._settings.setBgmDuck(false);
    }
  }

  /**
   * 性能采样（UI-24）：**渲染帧间隔**（壁钟 ms）EMA（α=0.1 ≈ 十帧平滑）。
   *
   * `[WXG-T-1108]` 旧口径吃 `update(dt)` 的入参 —— 那是**固定步长**恒 1/60，折算恒 16.7 ms
   * ⇒ 覆层 fps 恒显示 60，拖动期真掉帧根本读不出来（K-225 的「帧间隔」这一列在真机上
   * 一直是假的）。现口径由宿主在 `buildRenderModel` 里按壁钟差值喂（每个渲染 tick 一次，
   * 脏帧门只拦 `onRender`、拦不到那里）。开关关时首行早退 ⇒ 零开销。
   *
   * 关→开从 0 重起步（`setDebugInfo` 置 0）；> 250 ms 的档视为后台/挂起不采样
   * （同 `FixedStepLoop.maxFrameTime` 口径，避免回前台时把 EMA 拉爆）。
   */
  sampleDrawFrame(frameMs: number): void {
    if (!this._settings.values.debugInfo || !(frameMs > 0) || frameMs > 250) return;
    this._frameMs = this._frameMs === 0 ? frameMs : this._frameMs * 0.9 + frameMs * 0.1;
  }

  /**
   * `[WXG-T-1122]` 拖动窗口逐帧成本读取（供壳累积拖动期均值，抬手后钉在覆层三行上）。
   *
   * 两处与 `debugState` 同一口径：① 覆层关 ⇒ 返回 `null` 且**一个字段都不读**
   * （`readDrawCost()` 会打开 App 的逐帧计时分支，见 `debugState` 的告警）；
   * ② 未接线宿主 ⇒ `null`，调用方据此跳过累积（面板照旧不画那几行）。
   */
  readCostForDrag(): DrawCostReading | null {
    if (!this._settings.values.debugInfo) return null;
    return this._services?.readDrawCost?.() ?? null;
  }

  /**
   * 调试层数据投影（UI-25 / UI-50）：文案与开关的**唯一出处**，由 `UiRoot` 的宿主
   * 实现逐帧调用（旧的 `drawDebugLayer` 直调已在 UI-50 退役）。写入调用方对象并返回，
   * 热路径零分配。
   */
  debugState(out: UiDebugState, onMenu = false): UiDebugState {
    const s = this._snapshot;
    out.enabled = this._settings.values.debugInfo;
    // `[WXG-T-1120]` 数值段**降频**投影（覆层自身 5.7ms 的根因，见 `PERF_UI_REFRESH_FRAMES`）：
    // 覆层关 ⇒ 每帧都清 0（必须立刻归零，不能等窗口）；覆层开 ⇒ 每 N 帧才采纳一次 EMA。
    // 窗口内复用同一批数字 ⇒ 覆层拼出的字符串逐字不变 ⇒ 池化 label 脏门全命中（0 次重排）。
    const refresh = out.enabled && this._uiTick++ % PERF_UI_REFRESH_FRAMES === 0;
    if (refresh) {
      out.frameMs = this._frameMs;
      // `[WXG-T-1110]` 绘制成本由 App 在 `onRender` 里量（游戏量不到宿主几何重建那段）；
      // 读的是**上一渲染帧**的 EMA —— 覆层晚一帧不影响判定，但能直接分开「帧变慢」
      // 与「我们画得慢」。未接线 / 首帧前 ⇒ drawMs = 0，覆层不出这一行。
      // ⚠ **必须只在覆层开着时才读**：`readDrawCost()` 会打开 App 的逐帧计时/计数分支，
      //   release 路径读一次就关不回去了（关掉的腿走下面的清零分支，一个字段都不读）。
      const cost = this._services?.readDrawCost?.();
      out.drawMs = cost ? cost.drawMs : 0;
      out.paintCalls = cost ? cost.paintCalls : 0;
      out.commands = cost ? cost.commands : 0;
      // `[WXG-T-1111]` 逐字段拷进复用对象（零分配）；宿主未回投时清成全 0。
      const b = out.breakdown;
      const src = cost?.breakdown;
      b.vectorMs = src ? src.vectorMs : 0;
      b.blitMs = src ? src.blitMs : 0;
      b.textMs = src ? src.textMs : 0;
      b.scopeMs = src ? src.scopeMs : 0;
      b.vectorCalls = src ? src.vectorCalls : 0;
      b.blitCalls = src ? src.blitCalls : 0;
      b.textCalls = src ? src.textCalls : 0;
      // `[WXG-T-1113]` tick 段 / 引擎渲染段 EMA（未接线 / 未量过时为 0，覆层不画探针行）。
      out.tickMs = cost ? cost.tickMs : 0;
      out.engineDrawMs = cost ? cost.engineDrawMs : 0;
      // `[WXG-T-1114]` 帧间空档 EMA（GPU/present 反压 / 调度推迟的指纹）。
      out.idleMs = cost ? cost.idleMs : 0;
    } else if (!out.enabled) {
      out.frameMs = 0;
      out.drawMs = 0;
      out.paintCalls = 0;
      out.commands = 0;
      out.tickMs = 0;
      out.engineDrawMs = 0;
      out.idleMs = 0;
      const b = out.breakdown;
      b.vectorMs = 0; b.blitMs = 0; b.textMs = 0; b.scopeMs = 0;
      b.vectorCalls = 0; b.blitCalls = 0; b.textCalls = 0;
    }
    out.phase = onMenu ? 'menu' : s.phase;
    out.level = onMenu ? '' : s.mode === 'sprint' ? '冲刺' : s.mode === 'zen' ? `禅L${s.levelIndex + 1}` : `L${s.levelIndex + 1}`;
    // [WXG-T-1101] 权威盘面珠数：数变 ⇒ 查逻辑/守恒；数不变但视觉缺珠 ⇒ 查渲染/宿主载体（K-095/K-216）。
    out.detail = onMenu ? '' : `pitch ${s.gridPitch.toFixed(1)} · LOD ${s.beadLodLayers} · beads ${this._grid.filledCount}`;
    // `[WXG-T-1116]` 展开态随帧投影；tap 命中矩形要与绘制同行数 ⇒ 顺带记下行是否存在标记。
    out.expanded = this._debugExpanded;
    // `[WXG-T-1119]` 归因 chip 的选中态（chip 行随 `expanded` 一起出现；关覆层时清零）。
    out.debugFlags = out.enabled ? this._debugFlags : 0;
    this._dbgSegmented = out.enabled && out.drawMs > 0
      && out.breakdown.vectorMs + out.breakdown.blitMs + out.breakdown.textMs + out.breakdown.scopeMs > 0;
    this._dbgProbed = out.enabled && (out.tickMs > 0 || out.engineDrawMs > 0);
    return out;
  }

  /**
   * 通用悬浮提示投影（`UiRoot` 置顶容器消费）：写入调用方复用写槽，零分配。
   */
  toastState(out: UiToastState): UiToastState {
    out.text = this._powerupHint;
    out.tone = this._hintTone;
    out.largeText = this._settings.values.largeText;
    if (this._powerupHint === '') {
      out.alpha = 0;
      out.dy = 0;
      return out;
    }
    const reduce = this._settings.values.reduceMotion;
    const enterT = this._hintElapsedMs >= 180 ? 1 : this._hintElapsedMs / 180;
    const exitT = this._hintTotalMs > 0 && this._hintTtlMs < 220 ? Math.max(0, this._hintTtlMs / 220) : 1;
    out.alpha = enterT < exitT ? enterT : exitT;
    out.dy = reduce ? 0 : -6 * (1 - enterT) * (1 - enterT);
    return out;
  }

  /**
   * `[WXG-T-1116]` 调试面板点击：开关关 ⇒ 不判定（返回 false，零开销）；面板矩形内
   * ⇒ 切换展开/收起并**吞掉**本次点击（调用方不得再派发）。命中矩形与绘制同源
   * （`perfPanelHit`，行数公式同一出处）⇒ 「画在哪、点哪生效」永不脱节。
   */
  tapDebugPanel(x: number, y: number): boolean {
    if (!this._settings.values.debugInfo) return false;
    const designH = liveDesignHeight();
    if (!perfPanelHit(x, y, designH, this._dbgSegmented, this._dbgProbed, this._debugExpanded)) return false;
    // `[WXG-T-1119]` 展开态最下一行是 4 个归因 chip：命中即翻转该位并吞掉点击（面板保持展开）。
    if (this._debugExpanded) {
        const chip = dbgChipAt(x, y, designH, this._dbgSegmented, this._dbgProbed);
        if (chip >= 0) return this.toggleDebugFlag(DBG_CHIP_BITS[chip]!);
    }
    this._debugExpanded = !this._debugExpanded;
    return true;
  }

  /**
   * App moved to the background (WeChat `onHide`). PLAYING → PAUSED as a
   * system pause; already-PAUSED (manual gear) stays put — no re-enter,
   * no second `game:paused`. D-03 crash snapshot will hook this path and
   * must still run when already paused (see `design/proposals/in-level-snapshot.md`).
   */
  onPause(): void {
    this._requestPause('system');
    // D-03（WXG-T-059）：写崩溃快照。**必须在 `_requestPause` 之后**——那时 phase 已是
    // PAUSED、倒计时已冻结；而「手动暂停后再 onHide」时 `_requestPause` 会早退，
    // 写盘仍必须执行（提案 §3：已 PAUSED 的 hide 也要覆盖写）。
    this._crashIO.write();
  }

  /**
   * 壳层冷启查询：是否存在有效局内崩溃快照（不装配、不改态；坏档/过期自动清）。
   */
  peekCrashSnapshot(): CrashSnapshot | null {
    return this._crashIO.peek();
  }

  /**
   * 壳层确认「继续上一局」：从崩溃快照装配局内态（不重复扣心）。
   * `autoPlay = true` 时直接进入 `'playing'`（不再二次弹出暂停弹窗）；缺省 `false` 停在 `'paused'`。
   */
  restoreCrashSnapshot(autoPlay = false): boolean {
    const ok = this._crashIO.restore();
    if (ok && autoPlay && this._machine.current === 'paused') {
      this._machine.reset('playing');
    }
    return ok;
  }

  /**
   * 壳层选择「放弃残局」：清除崩溃快照。
   */
  discardCrashSnapshot(): void {
    this._crashIO.clear();
  }

  /**
   * App returned to the foreground (WeChat `onShow`).
   *
   * Pause-settings §6: panel buttons are the **only** exit from PAUSED.
   * Both system hide and manual gear therefore stay on the pause panel
   * until the player taps 继续. `App` still calls `loop.reset()` then
   * this hook — we do not split that framework wiring.
   */
  onResume(): void {
    // State-machine no-op by design (WXG-T-055 D-04).
  }

  dispose(): void {
    for (const unsub of this._unsubs) unsub();
    this._unsubs.length = 0;
    this._rankPanel.detach();
    this._openDataProvider = null;
    this._save?.flush();
    this._services = null;
  }
  // #endregion

  // #region board-tray-actions 棋盘与托盘操作
  // ────────────────────────────────────────────────────────── player commands

  /**
   * Select a tray slot (S2 route 4a). **v2.2 组选（tray-spawner §2.1 裁定②）**：
   * 点任一 holding 珠 = 同色全组选中（发 `tray:selected {slot,colorIdx,count}`，
   * 锚置 tray）；再点已选组任一颗 = **整组静默取消**（零事件，锚回 none）。
   * v2.0：成功组选即建立 tray 锚并**清除 board 锚**（互斥换选，input-control §2.1）。
   */
  selectTraySlot(slot: number, soft = false): boolean {
    if (this._machine.current !== 'playing') return false;
    const prevSlot = this._tray.selectedSlot;
    const result = this._tray.select(slot);
    if (result === 'invalid') return false;
    // `[WXG-T-1351]` 有效选中刷新有效操作时间戳（错点双闸门冷却）；系统软选不计玩家动作。
    if (!soft) this._lastValidActionMs = this._runClockMs;
    if (!soft) this._castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效选槽即止短冻结
    // [WXG-T-1151 · spec §3.4] 手动选槽 ⇒ 立即清空智能续选挂起槽（软选腿自身不清）。
    if (!soft) this._cancelSmartSelect();
    // [WXG-T-240] 同色再点 = **幂等保持选中**：零事件、锚不动（「再点击能取消」是错误行为）。
    // 口径与 `selectBoardBead` 的「同一颗幂等（§8-6）」同构。
    if (result === 'unchanged') {
      if (!soft) this._reportCommand('selectTraySlot', { slot });
      return this._countAction(true);
    }
    if (result === 'deselected') {
      if (!soft) this._reportCommand('selectTraySlot', { slot });
      return this._countAction(true); // 兜底：select 已不再产生该值
    }
    // `[WXG-T-1294 · spec §3.3]` 换选前旧锚取消缓落：盘面/托盘旧选中各自按其当前抬起量起播。
    const prevLift = this._fx.liftElapsedMs;
    if (!this._settings.values.reduceMotion) {
      const prevBoard = this._boardSelected;
      if (prevBoard !== null && prevLift > 0) {
        this._fx.armDeselectDrop(1, prevBoard.row, prevBoard.col, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
      if (prevSlot >= 0 && prevSlot !== slot && prevLift > 0) {
        this._fx.armDeselectDrop(2, prevSlot, -1, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
    }
    this._boardSelected = null; // 互斥换选：tray 锚建立 ⇒ board 锚清除（零事件）
    const color = this._tray.slot(slot)!.colorIdx;
    this._fx.resetLift(); // §5：托盘选中同样走斜坡（与板锚共用一个时钟）
    this._emit('tray:selected', { slot, colorIdx: color, count: this._tray.selectedCount });
    // [WXG-T-1151 DEC-2] 软预选腿：锚与事件照发（视觉/声音齐拍），⛔ 不计玩家动作、不进录制。
    if (soft) return true;
    // `[WXG-T-1359 · spec §2.4]` 有效选槽 ⇒ 消隐定位三拍与当前引导泡；0 空格 ⇒ 挡路豆引导。
    this._fx.dismissLocateSpotlight();
    this.dismissInRunGuide();
    this._maybeGuideBlockedZeroEmpty(color);
    this._reportCommand('selectTraySlot', { slot });
    return this._countAction(true);
  }

  /**
   * `[WXG-T-1205 · spec §3.5]` 已选中托盘槽再次轻点 ⇒ 零按钮雷达定位（触摸路由 4a′ 手势腿）。
   * 零网格/托盘写入、不增动作计数、不上报录制命令（低层 `selectTraySlot` 幂等保持，
   * bot/replay 不受影响）。命中目标：脉冲 → 放大且带外才推镜头 → UI tap 音 → 停顿重计。
   */
  private locateSelectedTrayTarget(): void {
    if (this._machine.current !== 'playing' || this._tray.selectedSlot < 0) return;
    const color = this._tray.slot(this._tray.selectedSlot)!.colorIdx;
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (!pickActiveLocateTarget(this._grid, this._tray, color, bandCx, bandCy, this._layout, this._locateScratch)) {
      return;
    }
    const t = this._locateScratch;
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠飞萤起点 = 已选托盘槽心（设计坐标）。
    const lay = trayLayout(this._trayDrawRows(), this.tuning.width);
    const originX = lay.slotCenterX(this._tray.selectedSlot % TRAY_COLS);
    const originY = lay.slotCenterY(Math.floor(this._tray.selectedSlot / TRAY_COLS));
    // `[WXG-T-1349 · spec §3.4/§3.5]` 主动定位腿 source=1，`kind` 按目标类型（1=空格 2=挡路豆）。
    this._armLocateHint(t.row, t.col, color, 1, t.kind === 'empty' ? 1 : 2, originX, originY);
    // 放大态且目标带外 ⇒ 相机平滑聚焦（fit 档 / 目标在带内不推镜头，防视角抢动）。
    const fit = computeFitZoom(this._grid.cols, this._grid.rows, this._grid.contentColSpan());
    if (this._board.camera.zoom > fit + PANORAMA_SHOW_DELTA && !isPickInBand(this._layout, t.row, t.col)) {
      this._board.focusCell(t.row, t.col);
    }
    this._sfx(AUDIO_CLIP_UI_TAP);
    // 玩家已主动定位 ⇒ 选中停顿重新计时（含触发旗复位，4.5s 后可再次兜底）。
    this._selectedIdleMs = 0;
    this._selectedIdleFired = false;
  }

  /**
   * `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 免费「寻珠指路」钮（4s 短冷却，纯定位/软选，
   * **绝不代落珠**）：零网格/托盘写入、不消耗道具/豆子、不上报录制指令（软选腿同
   * `selectTraySlot` / `selectBoardBead` 既有判例，bot/replay 不受影响）。
   * 执行门：非 playing / `grid.isComplete()` / 冷却期 / 烫熨演出期 ⇒ `false`（零副作用）。
   * 优先级（复用包 1 决策器）：
   *  ① 已有选中（托盘锚色 / 盘面锚珠色）⇒ `pickActiveLocateTarget`（空格或挡路豆）；
   *  ② 无选中（或 ① 未命中）⇒ `pickBestNextHint`：`tray` 提案 = 软选组首槽后指向该色
   *     空格；`board` 提案 = 软选该错位珠。
   * 成功 ⇒ 进入冷却 + UI tap 音 + 选中停顿重计；无解 ⇒ `false`（不进冷却）。
   */
  triggerLocateHint(): boolean {
    if (this._machine.current !== 'playing' || this._grid.isComplete()) return false;
    if (this._locateCooldownMs > 0 || this._fx.waveActive) return false;
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    const activeColor =
      this._tray.selectedSlot >= 0
        ? this._tray.selectedColor
        : this._boardSelected
          ? this._boardSelected.color
          : 0;
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠飞萤起点：已选托盘槽心 > 已选盘面珠心 >
    // 寻珠指路胶囊中心（无选中直接点按钮 ⇒ 从按钮起飞）。
    let originX = LOCATE_HINT_RECT.x + LOCATE_HINT_RECT.w / 2;
    let originY = LOCATE_HINT_RECT.y + LOCATE_HINT_RECT.h / 2;
    if (this._tray.selectedSlot >= 0) {
      const lay = trayLayout(this._trayDrawRows(), this.tuning.width);
      originX = lay.slotCenterX(this._tray.selectedSlot % TRAY_COLS);
      originY = lay.slotCenterY(Math.floor(this._tray.selectedSlot / TRAY_COLS));
    } else if (this._boardSelected !== null) {
      originX = this._layout.colCenterX(this._boardSelected.col);
      originY = this._layout.rowCenterY(this._boardSelected.row);
    }
    let done = false;
    if (activeColor > 0 && pickActiveLocateTarget(this._grid, this._tray, activeColor, bandCx, bandCy, this._layout, this._locateScratch)) {
      const t = this._locateScratch;
      const blocking = t.kind !== 'empty';
      // `[WXG-T-1349 · spec §6]` 挡路豆 + 托盘满槽 ⇒ 取回无路，绕行回落全局最优下一步（指可直清组）。
      if (blocking && this._tray.freeCount === 0) {
        done = this._hintBestNext(1, originX, originY);
      } else {
        this._armLocateHint(t.row, t.col, activeColor, 1, blocking ? 2 : 1, originX, originY);
        this._focusLocateCellIfZoomedOut(t.row, t.col);
        done = true;
      }
    } else {
      // ② 无选中（或 ① 未命中）⇒ 全局最优下一步（`[WXG-T-1349]` 传 `layout` + 带心⇒ 视口内优先）。
      done = this._hintBestNext(1, originX, originY);
    }
    if (!done) return false; // 无解：不进冷却（零副作用）
    // `[WXG-T-1349 · spec §3.4]` 冷却写值与投影分母同读流改器（钳位后 >= 4500）⇒ 归一恒 ≤1。
    this._locateCooldownMs = this._flowModifiers.locateCooldownMs;
    this._sfx(AUDIO_CLIP_UI_TAP);
    this._selectedIdleMs = 0;
    this._selectedIdleFired = false;
    return true;
  }

  /**
   * `[WXG-T-1206]` 定位目标的相机聚焦门（与 `locateSelectedTrayTarget` 同口径）：
   * 放大态（> fit + `PANORAMA_SHOW_DELTA`）且目标带外 ⇒ `focusCell` 平滑居中；
   * fit 档 / 目标在带内不推镜头（防视角抢动）。
   */
  private _focusLocateCellIfZoomedOut(row: number, col: number): void {
    const fit = computeFitZoom(this._grid.cols, this._grid.rows, this._grid.contentColSpan());
    if (this._board.camera.zoom > fit + PANORAMA_SHOW_DELTA && !isPickInBand(this._layout, row, col)) {
      this._board.focusCell(row, col);
    }
  }

  /**
   * v2.0 选错位珠命令（S2 route 5a 的公开形态，Epic T-133 E2；与 `selectTraySlot`
   * / `retrieveBead` 同判例——测试与 harness 不伪造触摸）。仅 `filled(错位)` 可选中
   * （判定直接用 grid 派生谓词 `isMisplaced`，不在路由层复制逻辑）；同颗再点
   * **保持低层幂等**（§8-6 双击零新事件，bot/replay 与既有 API 单测不受影响；
   * [WXG-T-1151 2C] 取回减税三分支落在**触摸路由层** `BoardTapRouter.routeGridCell`，
   * ⛔ 不污染本命令语义）。换选别的错位珠即转移锚。成功时清除托盘选中
   * （互斥，静默零事件）并广播 `board:selected {row, col, colorIdx}`
   * （systems-index §4；`colorIdx` = 珠色 `beadColorIdx`，与 `tray:selected` 的
   * 「珠色」语义对称）。
   *
   * @param soft [WXG-T-1151 DEC-2] 软预选腿（智能续选内部调用）：锚与事件照发，
   *   ⛔ 不计玩家动作、不进录制。
   * @returns true only when the anchor was established (or already on this bead).
   */
  selectBoardBead(row: number, col: number, soft = false): boolean {
    if (this._machine.current !== 'playing') return false;
    if (!this._grid.isMisplaced(row, col)) return false;
    if (!soft) this._lastValidActionMs = this._runClockMs; // `[WXG-T-1351]` 有效选中刷新（软选不计）
    if (!soft) this._castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效选珠即止短冻结
    // [WXG-T-1151 · spec §3.4] 手动选珠 ⇒ 立即清空智能续选挂起槽（软选腿自身不清）。
    if (!soft) this._cancelSmartSelect();
    const prev = this._boardSelected;
    if (prev && prev.row === row && prev.col === col) {
      // §8-6 同颗幂等：零事件、锚不动（2C 触摸三分支在 `routeGridCell`，不经本分支出口）。
      if (!soft) this._reportCommand('selectBoardBead', { row, col }); // 幂等：不重发
      return this._countAction(true);
    }
    // WXG-T-148 ③ → 【WXG-T-157 裁定改写】：组 = 8 向两步（切比雪夫 ≤2）**同色**错位珠
    // （collectMisplacedGroup 内部筛色）；组色 = 锚珠色（规则 2 直填的对应色基准）。
    // 【WXG-T-186】组成员随即转成剥皮消费序（含锚，锚恒在序首）——直填与取回落槽共用。
    const cells = collectMisplacedGroup(this._grid, row, col);
    // [WXG-T-236 · 用户 2026-10-03 裁定「甲」] **已完全抬起的组内换锚不再重播斜坡**。
    //
    // 缺陷（用户报「已抬起的珠子点击还会走一遍抬起动画」）：抬起量是**一个全局时钟**
    // （`_liftElapsedMs` / `SELECT_LIFT_MS`）=> 整组共用一个 `liftProgress`；原写法在此**无条件**
    // 归零 => 点组内**另一颗已抬起**的珠时，整组**掉回地面再抬起一遍** => 观感是「闪了一下」。
    //
    // 判据（两条同时成立才**不**复位）：(1) 组**已完全抬起**（时钟到位）；
    // (2) 新锚**仍属当前已抬起的组**（`cells` 含旧锚）=> 只是换锚，视觉高度不变 => 不该重播。
    // ⛔ 越界不静默：新锚不在旧组内（换组）或组未抬完（时钟未到位）=> 仍旧复位（= 原行为）。
    const stillRaised =
      this._fx.liftElapsedMs >= SELECT_LIFT_MS
      && prev !== null
      && cells.some((c) => c.row === prev.row && c.col === prev.col);
    // `[WXG-T-1294 · spec §3.3]` 盘面锚取消/换选（未伴随取回/直填消费）⇒ 旧锚按当前抬起量缓落。
    const liftRatio = Math.min(1, this._fx.liftElapsedMs / SELECT_LIFT_MS);
    if (!stillRaised && prev !== null && liftRatio > 0 && !this._settings.values.reduceMotion) {
      this._fx.armDeselectDrop(1, prev.row, prev.col, liftRatio);
    }
    this._clearTraySelection(); // 互斥换选：board 锚建立 => tray 锚清除
    if (!stillRaised) this._fx.resetLift(); // §5：新锚建起 => 抬起斜坡重来（组内珠一同从底面抬起来）
    const order = planConsumeOrder(this._grid, row, col, cells);
    this._boardSelected = {
      row,
      col,
      anchorRow: row, // 选豆点 = 拾取那一下的坐标，此后恒定（用户裁定 2026-09-20）
      anchorCol: col,
      color: this._grid.cell(row, col)!.beadColorIdx,
      order,
    };
    this._emit('board:selected', {
      row,
      col,
      colorIdx: this._grid.cell(row, col)!.beadColorIdx,
      count: cells.length,
      // [WXG-T-1188] 已抬起组内换锚 ⇒ 视觉不重播斜坡（WXG-T-236），选音同步不重播（用户 12-06 裁定）。
      reanchor: stillRaised,
    });
    if (soft) return true; // [WXG-T-1151 DEC-2] 软预选腿：不计动作、不进录制
    // `[WXG-T-1359 · spec §2.4]` 有效选珠 ⇒ 消隐定位三拍与当前引导泡；0 空格 ⇒ 挡路豆引导。
    this._fx.dismissLocateSpotlight();
    this.dismissInRunGuide();
    this._maybeGuideBlockedZeroEmpty(this._boardSelected.color);
    this._reportCommand('selectBoardBead', { row, col });
    return this._countAction(true);
  }

  /**
   * 静默清除托盘选中（锚互斥的 S4 侧半边，input-control §2.1「换选即转移」）。
   * **v2.2 组选改写**：清除的是整个 `selected` 组（旧版单槽直写随 Tray.deselectAll
   * 收拢）。`selected → holding` 零事件；S6 镜像无反向通知需求不变。
   */
  private _clearTraySelection(): void {
    const prevSlot = this._tray.selectedSlot;
    if (prevSlot >= 0 && !this._settings.values.reduceMotion) {
      const liftRatio = Math.min(1, this._fx.liftElapsedMs / SELECT_LIFT_MS);
      if (liftRatio > 0) this._fx.armDeselectDrop(2, prevSlot, -1, liftRatio);
    }
    this._tray.deselectAll();
  }

  // ────────────────────────────────────────────────── 珠色守恒哨兵（T-244 二十二批）

  /**
   * **手动体检**（公开）：拿「盘 + 托」实际每色数与**图案每色目标**（另加夹具凭空量）比对。
   * 抓盘场景专用：抓到一张怪盘时在控制台敲
   * `__beads.game.checkBeadConservation()` ⇒ 红 = **数据面**被写坏（某色多/少），
   * 绿 = 数对得上 ⇒ 问题在渲染层，不用再来一轮守恒排查。
   * 命令级哨兵只管「一次搬运内不增不减」，本函数管「整张盘对不对得起图案」。
   */
  checkBeadConservation(op = '手动体检'): boolean {
    return this._conservation.audit(op);
  }

  /**
   * Attempt to place the currently selected bead at (row, col) — the S2 → S3
   * route as a public command so tests and the harness never fake touch events.
   * v2.0：与真链路由 5b 共用 `_routeGridEmpty`——「无托盘选中」的前置缺口轻提示
   * （BD-16，§8-7）在路由层统一表达，旁路与真链同口径。
   * @returns true only when the placement was accepted.
   */
  tapGridCell(row: number, col: number): boolean {
    if (this._machine.current !== 'playing') return false;
    // 计量在 `_routeGridEmpty` 里做（真链 `_routeTap` 直调该函数、不经本入口），
    // 在此再计一次会双计。
    return this._boardTaps.routeGridEmpty(row, col);
  }

  /**
   * v2.0 取回命令（Epic T-133 E1）— the S2 route 4b → S3/S4 pair-write as a
   * public command. Takes the explicit misplaced cell `(row, col)`. **v2.4
   * (WXG-T-204 用户裁定，推翻 WXG-T-168) 落槽 = 自动归类**：珠落到同色块尾 /
   * 最左可用空格（`insertGrouped`），玩家点击的空槽仅作 4b 触发、不参与定位。
   *
   * On success: grid `filled(错位)` → `empty` + 入槽 in the same call
   * stack, then `tray:stored {slot, colorIdx, fromRow, fromCol}` — `slot` =
   * 实际落位. Every refusal branch is ZERO-EVENT (满槽禁取珠 §3.13; locked/就位
   * taps get their 极轻反馈 from the S2/view layer, never from here).
   *
   * @returns true only when the retrieval was stored.
   */
  retrieveBead(row: number, col: number, flightOrder = 0, flightCount = 1): boolean {
    if (this._machine.current !== 'playing') return false;
    this._conservation.mark(); // [T-244 二十二批] 哨兵入口（盘→托）
    const verdict = judgeRetrieve(this._grid, this._tray, row, col);
    if (verdict.outcome === 'stored') {
      // `[WXG-T-1359 · spec §2.4]` 取回有效操作 ⇒ 消隐定位三拍与当前局内引导泡。
      this._fx.dismissLocateSpotlight();
      this.dismissInRunGuide();
      // [WXG-T-1149] insertGrouped 可能把既有珠右移；先重映射旧飞行，再登记新目标。
      this._fx.shiftTrayFlightTargets(verdict.slot, 1);
      // [T-244 九批] 旧托盘队列保留作快照/单测兼容；Task 4 的可见飞行另走定长池。
      this._fx.pushTrayLand(verdict.slot);
      this._fx.pushBoardToTray(row, col, verdict.slot, verdict.colorIdx, flightOrder, flightCount);
      this._clockArmed = true; // [WXG-T-1084] 取回生效（盘面减少 = 走了一步）⇒ 起跑
      // `[WXG-T-1286 · spec §3.3 Q1=A]` 盘→托取回在**活跃连击期**内续窗：首颗（单颗取回
      // 与整组取回 `flightOrder === 0`；整组只续一次）且普通模式有活跃 streak ⇒
      // `_placeWindow = min(当前档满窗, _placeWindow + 当前档满窗 × 0.4)`；同一落子间隙
      // 仅续 1 次（`_retrieveExtendedSincePlace`），下次有效落子复位续窗权。零增 streak、零发事件。
      if (
        flightOrder === 0 &&
        this._mode === 'normal' &&
        this._placeStreak > 0 &&
        this._placeWindow > 0 &&
        !this._retrieveExtendedSincePlace
      ) {
        const fullWindow = flowComboWindowForTier(flowComboTierForStreak(this._placeStreak));
        this._placeWindow = Math.min(
          fullWindow,
          this._placeWindow + fullWindow * FLOW_COMBO_RETRIEVE_EXTEND_RATIO,
        );
        this._retrieveExtendedSincePlace = true;
      }
      this._emit('tray:stored', {
        slot: verdict.slot,
        colorIdx: verdict.colorIdx,
        fromRow: verdict.fromRow,
        fromCol: verdict.fromCol,
      });
      this._conservation.check('取回落槽 retrieve'); // 珠离格必入槽，一处漏写即报
      // `[WXG-T-1359 · spec §2.4]` 托盘入珠后首次场景引导（同色 ≥2 / 空槽 ≤2）。
      this._afterTrayInsert();
      return true;
    }
    // All refusals are silent by design; only impossible coordinates log.
    if (verdict.reason === 'out-of-bounds') {
      console.warn(`[beads] retrieve out of bounds (${row},${col}) — ignored`);
    }
    return false;
  }

  /**
   * 整组取回（WXG-T-148 裁定③④；**v2.4 WXG-T-204 落槽回退自动归类**）：把 board
   * 锚的错位珠组**一次**收进托盘，落位 = `insertGrouped` 逐颗自动归类（同色成块、
   * 紧凑无洞），点击空槽仅作 4b 触发、不参与定位（推翻 WXG-T-168 点槽定落位）。
   *
   * **容量口径（WXG-T-204）**：可收数 `count = min(组大小, tray.freeCount)` ——
   * 有多少空槽收多少颗；所收 = 组珠**消费序的前 `count` 颗**（【WXG-T-186】序 =
   * 拾取时算好的 `planConsumeOrder` 剥皮序，与直填共用）。收满 ⇒ 锚清；未收满 ⇒
   * 余珠留 board、**锚改指剩余首颗**（可续点，锚变更不发事件）。`freeCount = 0`
   * ⇒ 拒绝（零事件零状态写，满槽禁取珠 §3.13 的组化推广）。
   *
   * 逐颗复用 `retrieveBead`（judgeRetrieve 逐颗原子 + 逐颗 `tray:stored`）。
   *
   * @returns 至少收进 1 颗即 true。
   */
  retrieveSelectedGroup(): boolean {
    if (this._machine.current !== 'playing') return false;
    const anchor = this._boardSelected;
    if (!anchor) return false;
    if (this._tray.freeCount === 0) return false; // 满槽：无任何空槽
    // EP15-S3：录像 `slot` = 调用时首个空槽（重演侧 `applyBotCommand` 同口径校验）。
    const slot = this._tray.firstFree();
    // 消费序已在拾取那一下算好（`anchor.order` 剥皮序，与直填共用）⇒ 逐颗从消费序首部归类收进。
    const ordered = anchor.order;
    const count = Math.min(ordered.length, this._tray.freeCount);
    for (let i = 0; i < count; i++) {
      const c = ordered[i]!;
      if (!this.retrieveBead(c.row, c.col, i, count)) break; // 保守中断（理论不可达：freeCount 已足）
    }
    // [T-Fix-02 · spec §3.6] 成功取回（≥1 颗入槽）⇒ 选中停顿态复位（整组清锚 /
    // 部分收纳改指余首两条腿都算新操作；resetKey = false，锚键变化腿自会重计时）。
    this._resetSelectedIdle();
    if (count >= ordered.length) {
      this._boardSelected = null; // 整组离格 ⇒ 锚失效
      // [WXG-T-1151 · TODO-FLOW-05 DEC-2 路径 B] 黄金连招挂起（spec §3.4）：本次取回
      // **新露空格底色位图** + 首格底色 ⇒ 延迟到入槽飞行收尾软预选托盘同色。
      let exposedMask = 0;
      for (let i = 0; i < ordered.length; i++) {
        const c = ordered[i]!;
        const cell = this._grid.cell(c.row, c.col);
        if (cell && cell.state === 'empty' && cell.colorIdx > 0) exposedMask |= 1 << cell.colorIdx;
      }
      const hole = ordered[0]!;
      const holeCell = this._grid.cell(hole.row, hole.col);
      this._armSmartSelect(2, hole.row, hole.col, holeCell ? holeCell.colorIdx : -1, exposedMask);
    } else {
      // 部分收纳：剩余珠仍在格上 ⇒ 头珠改指剩余序首（消费序下颗 = 下一个该揭的珠）；
      // 选豆点 anchorRow/Col 恒不变（用户裁定 2026-09-20）。
      const rest = ordered.slice(count);
      const head = rest[0]!;
      this._boardSelected = {
        row: head.row,
        col: head.col,
        anchorRow: anchor.anchorRow,
        anchorCol: anchor.anchorCol,
        color: anchor.color,
        order: rest,
      };
    }
    this._lastValidActionMs = this._runClockMs; // `[WXG-T-1351]` 有效取回刷新
    this._castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效取回即止短冻结
    this._reportCommand('retrieveSelectedGroup', { slot });
    return this._countAction(true);
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 盘面是否存在该色 `empty` 空格
   * （= 直填可行域，与快照 `emptyColorMask` 同判据源；纯扫格零分配，仅点击帧调用）。
   */
  private _hasEmptyOfColor(color: number): boolean {
    for (let row = 0; row < this._grid.rows; row++) {
      for (let col = 0; col < this._grid.cols; col++) {
        const cell = this._grid.cell(row, col)!;
        if (cell.state === 'empty' && !cell.void && cell.colorIdx === color) return true;
      }
    }
    return false;
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 闪烁引导**最近同色空格**直填（spec §3.3）：
   * 单遍扫格取距被点锚格切比雪夫最近（并列行主序）的该色 `empty` 格，交
   * `FeedbackFx.armDirectFillHint` 起 `DIRECT_FILL_FLASH_MS` 定时；零状态写、零事件。
   */
  private _armDirectFillHintForColor(color: number, fromRow: number, fromCol: number): void {
    let bestRow = -1;
    let bestCol = -1;
    let bestDist = Infinity;
    for (let row = 0; row < this._grid.rows; row++) {
      for (let col = 0; col < this._grid.cols; col++) {
        const cell = this._grid.cell(row, col)!;
        if (cell.state !== 'empty' || cell.void || cell.colorIdx !== color) continue;
        const d = Math.max(Math.abs(row - fromRow), Math.abs(col - fromCol));
        if (d < bestDist) {
          bestDist = d;
          bestRow = row;
          bestCol = col;
        }
      }
    }
    if (bestRow >= 0) this._fx.armDirectFillHint(bestRow, bestCol);
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C/2A]` 满槽告警闭环（spec §3.3 / §6-4）：
   * FX 呼吸描边计时（`TRAY_FULL_ALERT_MS`）+ `tray:full` 事件（A05-14 恰 1 次
   * `sfx_tray_full`）；**零状态写**，锚保留可续点。
   */
  private _triggerTrayFullAlert(): void {
    this._fx.armTrayFullAlert();
    this._emit('tray:full', {});
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 挂起智能续选软切入（计划 §3.2-1）。
   *
   * 三道门任一命中即**不挂**：设置关 / 非 playing 相位 / 单色齐备光带在臂（让位门）。
   * ⛔ 绝不代执行不可逆写入——本函数只挂**预选**（锚 + 事件），落子/取回仍由玩家点击触发。
   */
  private _armSmartSelect(path: number, refRow: number, refCol: number, color: number, mask = 0): void {
    if (!this._settings.values.smartAutoSelect) return;
    if (this._machine.current !== 'playing') return;
    this._smartPath = path;
    this._smartRefRow = refRow;
    this._smartRefCol = refCol;
    this._smartColor = color;
    this._smartMask = mask;
    this._smartMs = SMART_AUTO_SELECT_DELAY_MS;
  }

  /** 清空智能续选挂起槽（手动换选 / 道具 / 换关 / 离 playing ⇒ 立即作废，spec §3.4 取消护栏）。 */
  private _cancelSmartSelect(): void {
    this._smartMs = 0;
    this._smartPath = 0;
    this._smartColor = -1;
    this._smartMask = 0;
  }

  /**
   * `[WXG-T-1151 · T-Fix-01]` 把当前可视设计矩形（x: `0..tuning.width`；
   * y: `PUZZLE_BAND.yMin..yMax`）按 `hitGridCell` 同款无缝网格口径换算成格范围，
   * 写入 `_smartBounds` scratch 返回（⛔ 零分配）。`_layout` 已折叠相机
   * （left/top 含 pan、pitch 含 zoom，丁-3「布局即相机」），无需再读 zoom/offset。
   * 整盘越出视口时夹后得到 `min > max` 空区间 ⇒ 树③天然不触发。
   */
  private _computeSmartBounds(): { minRow: number; maxRow: number; minCol: number; maxCol: number } {
    const lay = this._layout;
    const b = this._smartBounds;
    b.minCol = Math.max(0, Math.floor((0 - lay.left) / lay.pitch));
    b.maxCol = Math.min(lay.cols - 1, Math.floor((this.tuning.width - lay.left) / lay.pitch));
    b.minRow = Math.max(0, Math.floor((lay.top - PUZZLE_BAND.yMax) / lay.pitch));
    b.maxRow = Math.min(lay.rows - 1, Math.floor((lay.top - PUZZLE_BAND.yMin) / lay.pitch));
    return b;
  }

  /**
   * 智能续选排空腿（`update` 每帧至多一次；到点即消费，无论成败）。
   * 执行门（spec §3.4）：倒计时归零 + `!fx.hasActiveFlights && !fx.isColorWaveActive
   * && phase==='playing' && !grid.isComplete() && settings.smartAutoSelect && assist!=='bot'
   * && 无当前锚（boardSelected===null && tray.selectedSlot<0）`。
   * 光带 / 飞行未收尾 ⇒ 保持挂起延后重试（100ms 后再查）。
   */
  private _runSmartSelect(): void {
    const path = this._smartPath;
    if (path === 0) { this._smartMs = 0; return; }
    if (this._fx.hasActiveFlights || this._fx.isColorWaveActive) {
      // 飞行 / 光带未收尾 ⇒ ⛔ 不闪切抢焦点：**保持挂起延后重试**（100ms 后再查，
      // 收尾即软切；计划 §3.2-1「光带期间禁止预选」的落地口径 = 让位等待，非永久作废）。
      this._smartMs = 100;
      return;
    }
    // 以下一律**消费挂起槽**（无论成败）；先取快照标量再清空。
    const color = this._smartColor;
    const mask = this._smartMask;
    const refRow = this._smartRefRow;
    const refCol = this._smartRefCol;
    this._cancelSmartSelect();
    if (!this._settings.values.smartAutoSelect) return;
    if (this._machine.current !== 'playing') return; // 过关/面板期间禁用门
    if (this._assist === 'bot') return; // 托管不代打（spec §3.4 执行门）
    if (this._grid.isComplete()) return; // 已过关 ⇒ 交过关流程
    // 玩家已 0 成本互斥换选（或同色残余锚仍在）⇒ 软预选让位，⛔ 不得抢锚。
    if (this._boardSelected !== null || this._tray.selectedSlot >= 0) return;
    // 提案 = 纯函数决策器（spec §3.2；Path B 严格连招，⛔ 不回落 Path A 树）。
    // Path A 传可视窗格范围（T-Fix-01）：树③软提示仅在残组至少 1 颗落在视口内才触发。
    const proposal = path === 2
      ? decideSmartAutoSelectAfterRetrieve(this._tray, mask, color)
      : decideSmartAutoSelectAfterPlace(this._grid, this._tray, refRow, refCol, this._computeSmartBounds());
    if (proposal === null) return; // 树④ 无确定下家 ⇒ 锚回 none（本已 none，零动作）
    if (proposal.kind === 'tray') {
      this.selectTraySlot(proposal.slot, true);
      // [WXG-T-1205 · spec §3.6] 续选切色防失焦：命中同色空格 ⇒ 顺手挂 1 次定位脉冲
      //（纯表现，不推镜头、不发声、不写存档）。
      const bandCx = DESIGN_W / 2;
      const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
      if (
        pickActiveLocateTarget(this._grid, this._tray, proposal.colorIdx, bandCx, bandCy, this._layout, this._locateScratch)
        && this._locateScratch.kind === 'empty'
      ) {
        this._armLocateHint(this._locateScratch.row, this._locateScratch.col, proposal.colorIdx, 3, 1);
      }
    } else {
      this.selectBoardBead(proposal.row, proposal.col, true);
      // [WXG-T-1205 · spec §3.6] board 提案 ⇒ 直接指向该错位珠（防切色失焦同判例）。
      this._armLocateHint(proposal.row, proposal.col, proposal.colorIdx, 3, 3);
    }
  }
  // #endregion

  // #region powerups-solver 道具与解环器
  /**
   * S2 route 2 — 道具卡点击，一次原子结算（powerups §2.3）。
  /**
   * v1.22 解环器（§3.6，用户 2026-09-16 裁定）：「**点名归 S6、动手归 S3**」。
   * S6 只从**当下**的错位珠清单里点名本次要归位的格（`affectedCells`），真正的
   * grid 归位由本方法经 grid 既有写原语（`retrieve` / `fill` / `setBead`）执行 ——
   * 沿用旧版「S6 不写、调用方动手」的分层，只是作用对象从**托盘槽**换成**棋盘格**。
   *
   * 归位规则（§3.6）：错位珠直移入「其珠色对应的 empty 目标格」；若该目标格被
   * 另一颗错位珠占据 ⇒ **两格交换**（`setBead` 双向写，`_misplacedCount` 自洽）。
   * 托盘零读写（tray-spawner v2.0 §2.2 纯缓冲）。
   *
   * @returns 仅当效果真的生效时为 true；`exhausted` 另置占位轻提示（§2.6），
   *          `empty` / `invalid` 为零事件零扣次的静默出口。
   */
  usePowerup(type: PowerupType, levelOverride?: PowerupLevel): boolean {
    if (this._mode === 'zen') return false; // [WXG-T-1189] 禅意禁用道具（Q2=A 双保险 API 腿）
    if (this._machine.current !== 'playing') return false;
    this._cancelSmartSelect(); // [WXG-T-1151 · spec §3.4] 道具使用 ⇒ 立即清空挂起槽
    const pool = this._misplacedBeads();
    // `[WXG-T-1356 · T-Fix-04]` **库存优先腿**（Wave 3-B 壳层接线契约）：已注入
    // `onConsumePowerupInventory` ⇒ 先做零扣减非空检查（空盘 / trayRestore 无归位珠
    // 拒用不扣库存），放行走 `requestAuthorized` 点名生效并发 `source:'inventory'`
    // 埋点；库存拒绝 ⇒ 落入豆购确认（`confirmPowerupBuy` 生效后补发 `source:'purchase'`）。
    // ⛔ 影子重演不进本腿；未注入时原 `_powerups.request` 免费腿逐位不变。
    if (!this._replaySandbox && this._onConsumePowerupInventory) {
      const inputs = this._powerupInputs(levelOverride, type);
      // `[WXG-T-1356 · T-Fix-05]` `castable` 补齐 `empties` 腿：托盘空 / 盘面无空格
      // ⇒ 施放必 no-op ⇒ 拒用且**绝不弹购买确认**（防确认腿静默扣豆）。
      const castable =
        pool.length > 0 &&
        (type !== 'trayRestore' ||
          ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0));
      if (castable && this._onConsumePowerupInventory(type) === true) {
        const invOutcome = this._powerups.requestAuthorized(type, pool, inputs);
        if (invOutcome.kind === 'used') {
          this._applyPowerupUse(invOutcome, inputs.preferredColors);
          const invLevel = this._levels[this._levelIndex];
          this._emit('powerup_inventory_used', {
            type,
            levelId: invLevel ? levelIdOf(invLevel) : '',
            mode: this._mode,
            source: 'inventory',
          });
          this._reportPowerupCommand(type, invOutcome.effectiveLevel);
          return true;
        }
      }
      // 库存未放行 / 不可施放（含 trayRestore 空托盘）⇒ 购买确认（exhausted 同款闸门口径）。
      if (!castable || !this._powerups.canPurchase(type)) {
        this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      this._clearHint();
      this._pendingBuy = type;
      this._buyConfirmModal.open(this._settings.values.reduceMotion ? 0 : PANEL_IN_MS);
      return false;
    }
    // 影子沙箱（ADR-0038 DEC-2-3）：走「已授权」通道——跳过免费额度门槛、不写
    // `_freeDepleted`、不弹购买确认；仍累计本关使用数（重演内部计数一致）。
    // `[WXG-T-1358 · spec §2.3]` 等级注入统一走 `_powerupInputs(levelOverride, type)`。
    const inputs = this._powerupInputs(levelOverride, type);
    const outcome = this._replaySandbox
      ? this._powerups.requestAuthorized(type, pool, inputs)
      : this._powerups.request(type, pool, inputs);
    if (outcome.kind === 'exhausted') {
      // 免费次数用尽 ⇒ **豆子购买**（§3.6 v1.80 唯一出口）：先弹确认（`ux-spec §3.7`），
      // 此刻**零扣豆、零事件**；确定才走 {@link confirmPowerupBuy}。
      if (pool.length === 0 || !this._powerups.canPurchase(type)) {
        this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      this._clearHint();
      this._pendingBuy = type;
      // `[WXG-T-1222]` 包 3：确认弹窗 Q 弹时钟起跳（`reduceMotion` ⇒ 时长 0 直通）。
      this._buyConfirmModal.open(this._settings.values.reduceMotion ? 0 : PANEL_IN_MS);
      return false;
    }
    if (outcome.kind !== 'used') return false;
    this._applyPowerupUse(outcome, inputs.preferredColors);
    // 免费腿用掉即落档（§3.6 v1.95「必须入档」；购买腿不经过此路径；影子不落档）。
    if (!this._replaySandbox) this._onPowerupFreeSpent?.(this._powerups.freeDepleted);
    this._reportPowerupCommand(type, outcome.effectiveLevel);
    return true;
  }

  /**
   * `[WXG-T-1356 · spec §2.4-2]` **定格沙漏**发动腿（I-3）：冻结主钟
   * `hourglassFreezeSeconds(level.time)` 秒——冻结期倒计时不减（保命不判负），
   * 占秒计入 `_freezeTotalSec` 供结算判星 / 速度奖双补偿（同真实总耗时零误差）。
   * 禅意禁用（Q2=A 道具同口径）；本关次数 `HOURGLASS_MAX_USES_PER_LEVEL`；
   * 在途冻结重入直接拒。消耗优先 = 库存腿 → 豆购腿（100 豆 §3.6 v2.37）；
   * 影子重演（ADR-0038）跳过两条 shell 腿只记账 + 冻结（同 `requestAuthorized` 判例）。
   */
  useHourglass(): boolean {
    if (this._mode === 'zen') return false;
    if (this._machine.current !== 'playing') return false;
    if (this._freezeRemainingSec > 0) return false;
    if (!this._powerups.canUseHourglass(this._mode)) return false;
    const level = this._levels[this._levelIndex];
    if (!level) return false;
    let source: 'inventory' | 'purchase' = 'inventory';
    if (!this._replaySandbox) {
      if (this._onConsumePowerupInventory?.('hourglass') !== true) {
        if (this._onHourglassPurchase?.() !== true) {
          return false; // 两腿均未放行 ⇒ 零记账零事件（同购买闸门口径，豆不足可重试）
        }
        source = 'purchase';
      }
    }
    this._activateHourglass(level, source);
    return true;
  }

  /**
   * `[WXG-T-1361 · B2=A]` **HUD 点击定格沙漏入口**：库存优先直用；库存未放行则打开
   * 统一 100 豆购买确认窗（零扣豆、零事件，防误触；`buyConfirmAdUsable` 对沙漏恒 `false`）。
   * 保留 {@link useHourglass} 既有直调 API 行为一字不动。
   */
  requestHourglassFromHud(): boolean {
    if (this._mode === 'zen') return false;
    if (this._machine.current !== 'playing') return false;
    if (this._freezeRemainingSec > 0) return false;
    if (!this._powerups.canUseHourglass(this._mode)) return false;
    const level = this._levels[this._levelIndex];
    if (!level) return false;
    if (this._replaySandbox) {
      this._activateHourglass(level, 'inventory');
      return true;
    }
    if (this._onConsumePowerupInventory?.('hourglass') === true) {
      this._activateHourglass(level, 'inventory');
      return true;
    }
    this._pendingBuy = 'hourglass';
    this._buyConfirmModal.open(this._settings.values.reduceMotion ? 0 : PANEL_IN_MS);
    return true;
  }

  private _activateHourglass(level: BeadsLevelRaw, source: 'inventory' | 'purchase'): void {
    this._powerups.recordHourglassUse(); // 调用前均已过 canUseHourglass 同判据闸门
    this._cancelSmartSelect(); // 老三件同口径：道具生效 ⇒ 清挂起软选槽
    this._clearHint();
    const duration = hourglassFreezeSeconds(level.time, this._powerupLevels.hourglass);
    this._freezeRemainingSec = duration;
    this._freezeThawWarned = false;
    this._emit('hourglass:activated', { durationSec: duration, remainingSec: duration, source });
    this._emit('powerup_inventory_used', {
      type: 'hourglass',
      levelId: levelIdOf(level),
      mode: this._mode,
      source,
    });
  }

  private _buyConfirmAdUsable(): boolean {
    if (this._pendingBuy === null || this._pendingBuy === 'hourglass') return false;
    return isPlacementAdUsable(this._services, this._powerupAdPlacement(this._pendingBuy));
  }

  /**
   * 注入账号级免费额度耗尽标志（§3.6 v1.95；shell 在 meta 载档后调用一次）。
   * 透传 {@link PowerupSystem.setFreeDepleted}（仅收布尔字段，缺省不动）。
   */
  setPowerupFreeDepleted(flags: Partial<Record<PowerupType, boolean>>): void {
    this._powerups.setFreeDepleted(flags);
  }

  /**
   * 确认购买（弹窗「豆子购买」）：扣豆**一次** + 生效**一次** + 关窗。
   * 棋盘已无错位珠 / 未接扣款腿 ⇒ 关窗 + 轻提示（v1.95 删除「达上限」路径）；
   * **豆子不足 ⇒ 轻提示、零扣款、面板不关闭**（`powerups-v2 §2.6` / §8-20(c)：可改选看视频）。
   */
  confirmPowerupBuy(): boolean {
    if (this._mode === 'zen') return false; // [WXG-T-1189] 禅意禁用道具购买（Q2=A）
    const type = this._pendingBuy;
    if (!type || this._machine.current !== 'playing') {
      this.cancelPowerupBuy();
      return false;
    }
    if (type === 'hourglass') {
      const level = this._levels[this._levelIndex];
      if (!level || this._freezeRemainingSec > 0 || !this._powerups.canUseHourglass(this._mode) || !this._onHourglassPurchase) {
        this.cancelPowerupBuy();
        this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      if (!this._onHourglassPurchase()) {
        // 余额不足 ⇒ 不关窗 + 轻提示。
        this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      this._pendingBuy = null;
      this._buyConfirmModal.reset();
      this._activateHourglass(level, 'purchase');
      return true;
    }
    const pool = this._misplacedBeads();
    // `[WXG-T-1356 · T-Fix-05]` 扣豆前先验 `castable`（与 {@link usePowerup} 库存优先腿
    // 同口径）：trayRestore 托盘空 / 无落点 ⇒ 关窗零扣豆拒用，⛔ 静默扣豆 no-op。
    const inputs = this._powerupInputs(undefined, type);
    const castable =
      pool.length > 0 &&
      (type !== 'trayRestore' ||
        ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0));
    if (!castable || !this._powerups.canPurchase(type) || !this._onPowerupPurchase) {
      this.cancelPowerupBuy();
      this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    if (!this._onPowerupPurchase(type)) {
      // `[WXG-T-1262]` 余额不足 ⇒ ⛔ 不关窗（双通道出口仍在，玩家可改点「看视频」）。
      this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    this._pendingBuy = null;
    this._buyConfirmModal.reset(); // `[WXG-T-1222]` 包 3：确认腿关窗即硬复位 Q 弹时钟
    // `[WXG-T-1356 · T-Fix-05]` 复用扣豆前的 `inputs`（同帧快照，⛔ 二次扫描）。
    const outcome = this._powerups.purchase(type, pool, inputs);
    if (outcome.kind !== 'used') return false;
    this._applyPowerupUse(outcome, inputs.preferredColors);
    // `[WXG-T-1356 · T-Fix-04]` 壳层已接库存能力 ⇒ 豆购生效同发埋点（与沙漏同 schema）。
    if (this._onConsumePowerupInventory && !this._replaySandbox) {
      const buyLevel = this._levels[this._levelIndex];
      this._emit('powerup_inventory_used', {
        type,
        levelId: buyLevel ? levelIdOf(buyLevel) : '',
        mode: this._mode,
        source: 'purchase',
      });
    }
    this._reportPowerupCommand(type, outcome.effectiveLevel); // 录像只认「已生效」意图（购买腿同口径）
    return true;
  }

  /** 取消购买（弹窗右上叉 / 点板外）：零副作用关窗。 */
  cancelPowerupBuy(): void {
    this._pendingBuy = null;
    this._buyConfirmModal.reset(); // `[WXG-T-1222]` 包 3：Q 弹时钟随关窗硬复位
  }

  /**
   * 双通道弹窗「看视频」腿（`powerups-v2 §2.6`，无每日次数上限）：
   * 仅 `onRewarded` 生效道具（不扣豆、不写 `_freeDepleted`）；`onDismissed` / `onError`
   * 不发奖，保留弹窗以便改走豆子购买或重试。
   */
  watchPowerupAd(): boolean {
    if (this._mode === 'zen') return false;
    const type = this._pendingBuy;
    if (!type || type === 'hourglass' || this._machine.current !== 'playing') return false;
    if (this._watchingAd) return false;
    const pool = this._misplacedBeads();
    if (pool.length === 0 || !this._powerups.canPurchase(type)) {
      this.cancelPowerupBuy();
      this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    const services = this._services;
    if (!services) return false;
    const placement = this._powerupAdPlacement(type);
    if (!isPlacementAdUsable(services, placement)) {
      this._showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      return false;
    }
    this._adKind = 'powerup';
    this._pendingAdPowerup = type;
    this._watchingAd = true;
    this._emit('iaa:click', { placement });
    requestRewardedAd(services, placement, {
      onRewarded: () => this._onAdRewarded(),
      onDismissed: () => this._onAdDismissed(),
      onError: () => this._onAdError(),
    });
    return true;
  }

  private _powerupAdPlacement(type: PowerupType): string {
    if (type === 'windowRestore') return BEADS_AD_PLACEMENTS.powerupWindow;
    if (type === 'randomRestore') return BEADS_AD_PLACEMENTS.powerupRandom;
    return BEADS_AD_PLACEMENTS.powerupTray;
  }

  /**
   * `[WXG-T-1222]` 包 3：fail 弹窗 Q 弹时钟起跳（`reduceMotion` ⇒ 时长 0 直通）。
   * 重入（已开 / opening）由 `ModalLifecycle.open` 自身 no-op 兜底。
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
   * 道具**生效腿**（免费与购买共用，唯一点名落地处）。
   *
   * G2′（用户 2026-09-17 裁定「甲」）：本帧**只点名不动手** —— 相 A 200ms 闪环期间棋盘保持原样，
   * `bead:placed` 与过关判定全部推到相 B 各自到点的那一帧（`_stepSolverFx`）。
   * 事件载荷 = 点名格（§1.6.2a「affectedCells = 预警高亮的格」）+ `trayRestore` 的
   * `traySlots`（§2.4 托盘清空信号）；音频派发（S6）零变化。
   *
   * ⚠ v1.95 分流（WXG-T-431）：`trayRestore` **同帧动手**（`_execTrayPlan`）——
   * `powerups-v2 §2.2.5` 伪代码无相 A/相 B，且 plan 与动手同帧 ⇒ 盘面/托盘状态
   * 与 plan 完全一致（零重算、零重消费 Rng）；另两件照旧走 G2′ 队列。
   */
  private _applyPowerupUse(
    outcome: Extract<PowerupOutcome, { kind: 'used' }>,
    preferredColors?: readonly number[],
  ): void {
    this._clearHint();
    // `[WXG-T-1358 · spec §2.3]` 仅 outcome 显式带等级时写入 `effectiveLevel`（旧形状不变）。
    const payload: {
      type: string;
      affectedCells: readonly { row: number; col: number }[];
      traySlots?: readonly number[];
      effectiveLevel?: PowerupLevel;
    } = { type: outcome.type, affectedCells: outcome.affectedCells };
    if (outcome.traySlots) payload.traySlots = outcome.traySlots;
    if (outcome.effectiveLevel !== undefined) payload.effectiveLevel = outcome.effectiveLevel;
    this._emit('powerup:used', payload);
    this._fx.startSweep(); // G3 扫光（表现层，不影响裁决）：与 §1.6.2a 解环器归位同帧启动
    // `[WXG-T-1290 · spec §3.4]` 同帧起三道具专属手作演出（包 C；表现层，⛔ 不影响玩法裁决）。
    if (outcome.type === 'windowRestore') {
      this._fx.startPowerupFx(outcome.type, outcome.windowRect ? { ironRect: outcome.windowRect } : undefined);
    } else if (outcome.type === 'trayRestore') {
      const slots = outcome.traySlots;
      const cells = outcome.affectedCells;
      let slotSum = 0;
      if (slots) for (let i = 0; i < slots.length; i++) slotSum += slots[i]!;
      let rowSum = 0;
      let colSum = 0;
      for (let i = 0; i < cells.length; i++) {
        rowSum += cells[i]!.row;
        colSum += cells[i]!.col;
      }
      const cn = cells.length > 0 ? cells.length : 1;
      this._fx.startPowerupFx(outcome.type, {
        brushFromSlot: slots && slots.length > 0 ? Math.round(slotSum / slots.length) : -1,
        brushToRow: Math.round(rowSum / cn),
        brushToCol: Math.round(colSum / cn),
      });
    } else {
      this._fx.startPowerupFx(outcome.type);
    }
    // `[WXG-T-1358 · T-Fix-02]` `_execTrayPlan` 返回本批是否触发通关/过 stage：冲刺模式
    // 同步切入下一 Stage 会装入全新未完成棋盘，不能再用 `!this._grid.isComplete()` 判通关。
    const trayCompleted = outcome.trayPlan ? this._execTrayPlan(outcome.trayPlan) : false;
    if (!outcome.trayPlan) this._armSolverFx(outcome.affectedCells, outcome.type);
    // `[WXG-T-1358 · spec §2.2]` 扫豆刷 Lv2/Lv3 额外直归（⛔ 不塞入 `_execTrayPlan` 破坏守恒）：
    // 归位批同步完结后再从最新错位珠点名，交既有 G2′ 队列落地；Lv1 零额外调用 / 零 RNG。
    if (
      !trayCompleted &&
      this._machine.current === 'playing' &&
      outcome.trayBonusCount !== undefined &&
      outcome.trayBonusCount > 0 &&
      !this._grid.isComplete()
    ) {
      const bonusCells = this._powerups.selectTrayBonusCells(
        this._misplacedBeads(),
        outcome.trayBonusCount,
        preferredColors,
      );
      this._armSolverFx(bonusCells, 'trayRestore');
    }
    // `[WXG-T-1356 · spec §2.4-2 I-5]` 演出短冻结：扫豆刷 / 窗口刷生效同帧 ⇒ 0.8s 演出窗
    // （暂停连击衰减与倒计时显示；⛔ 不停主钟、不进 `_freezeTotalSec` ⇒ 无需判星补偿）；
    // 每关上限 `POWERUP_CAST_FREEZE_MAX_PER_LEVEL`，任何有效手动操作即止（五刷新点）。
    if (
      (outcome.type === 'trayRestore' || outcome.type === 'windowRestore')
      && this._castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL
    ) {
      this._castFreezeRemainingSec = POWERUP_CAST_FREEZE_S;
      this._castFreezeCountThisLevel += 1;
    }
  }

  /**
   * `trayRestore` 动手腿（v1.95，§2.2.5）：按 plan **同帧**执行托盘→盘归位。
   * plan 即真相（request 与动手同帧 ⇒ 不重算、不重消费 Rng，§2.2.5-⑥ 次数不破）。
   * 托盘写入真方 = S4（经 `Tray` 写原语清槽，S6 保持只读）；**倒序执行** ——
   * `takeBead` 左移补位会前移右侧槽号（v2.2 归类不变式），倒序清则 plan 槽号恒有效。
   * 每颗一份 `bead:placed`（**带来源 slot**，托盘路径必带）+ 组落座队列
   * （与手动放珠同视觉通道，`step` = 槽序 ⇒ 逐颗错开的「扫过」观感）。
   */
  private _execTrayPlan(plan: readonly TrayMove[]): boolean {
    // [WXG-T-1166 · TODO-AV-03] trayRestore 归位批前开批（`plan.length > 0` 一次；plan 与动手
    // 同帧、理论必落 ≥1 颗，防御 `continue` 全灭为不可达面）。
    if (plan.length > 0) this._fx.beginPlaceBatch();
    for (let i = plan.length - 1; i >= 0; i--) {
      const m = plan[i]!;
      this._conservation.mark(); // 哨兵入口（托→盘）
      const slot = this._tray.slot(m.slot);
      const bead = slot && slot.state !== 'free' ? slot.colorIdx : 0;
      if (!bead) continue; // 防御：plan 与动手同帧，理论不可达
      const target = this._grid.cell(m.targetRow, m.targetCol)!;
      if (target.state === 'empty') {
        if (!this._grid.fill(m.targetRow, m.targetCol, bead)) continue;
      } else if (m.evictRow >= 0) {
        // 换出：被占珠落 evict 空格（fill），托盘珠进目标格（setBead 改珠色）。
        const evicted = target.beadColorIdx;
        if (!this._grid.fill(m.evictRow, m.evictCol, evicted)) continue;
        this._grid.setBead(m.targetRow, m.targetCol, bead);
      } else {
        continue; // 防御：被占且无 evict 位（plan 时已保证不发生）
      }
      if (this._tray.takeBead(m.slot)) this._fx.shiftTrayFlightTargets(m.slot, -1);
      // `[WXG-T-1084]` **真正落下一步**的统一生效点（空位填 / 换出两支都经过）⇒ 起跑。
      this._clockArmed = true;
      // [WXG-T-1147] 先 push 后 emit：批量抑制门（`attachAudioCues` 读 `fx.groupLanding`）
      // 在发事件时必须已见队列 ⇒ 本批发声改由触底拍接管。事件序逐颗不变。
      this._fx.pushGroupLand(m.targetRow, m.targetCol, i);
      this._fx.pushTrayToBoard(m.slot, m.targetRow, m.targetCol, bead, plan.length - 1 - i, plan.length);
      this._emit('bead:placed', { row: m.targetRow, col: m.targetCol, colorIdx: bead, slot: m.slot });
      this._conservation.check('trayRestore 归位');
    }
    // 同帧可能达成零错位 ⇒ cleared-priority（与 _stepSolverFx 序列末同判例）。
    const completed = this._grid.isComplete();
    if (completed) {
      if (this._mode === 'sprint') this._completeStage();
      else this._machine.transition('level-clear');
    }
    return completed;
  }

  /**
   * 当下棋盘上的错位珠清单（**行主序**）—— S6 请求那一刻的唯一输入。
   * v1.22 用它替换旧「托盘只读镜像」：S6 因此无状态、零双真源（连带消解 E3
   * 移交的 `noteSpawned` 失真 —— 供料关停后主循环恒不喂 `tray:spawned`）。
   */
  private _misplacedBeads(): MisplacedBead[] {
    const out: MisplacedBead[] = [];
    for (let row = 0; row < this._grid.rows; row++) {
      for (let col = 0; col < this._grid.cols; col++) {
        if (!this._grid.isMisplaced(row, col)) continue;
        out.push({ row, col, colorIdx: this._grid.cell(row, col)!.beadColorIdx });
      }
    }
    return out;
  }

  /**
   * 组装 S6 的 `PowerupInputs`（v1.95，WXG-T-431）：
   *  - `dims`：盘面尺寸（`windowRestore` 算最密集 6×6 贴边收缩窗口）；
   *  - `tray` / `empties`：`trayRestore` 的托盘珠清单与盘面空格。
   *
   * **归宿格 = 按色「消费式」分配**（同色第 k 颗 ⇒ 行主序第 k 个候选格，一格只准一颗）：
   * `systems/powerups.ts:planTray` 头注写明的前置「目标格互不重复**由调用方保证**」就是本函数
   * 的职责。旧实现每颗都取「行主序首格」⇒ 同色 N 颗指向同一格，倒序执行时前一颗被 `setBead`
   * 反复覆盖、被逐出的正是刚放下的那颗托盘珠 ⇒ `traySlots.length < t`、`ΔM < 0`（判据
   * §8-33(b) / §8-34(a) / §8-26(a) 全红，2026-10-28 QA 登记的 P1）。无候选格的珠**不进清单**
   * ⇒ 留槽（§6 X-4「该珠 skipped」，结构上不可达，仅镜像漂移/改关时才出现）。
   * 托盘珠口径 = `state !== 'free'`（含 `selected`，与 `Tray.holdingCount` 同定义）：旧实现只收
   * `holding` ⇒ 组选期间（点过托盘同色块、尚未落子）点扫豆刷会**整次无效果**。
   * 锁定 / 已就位格永不是候选（守恒 ⇒ 有珠在托盘就有格缺珠）。全部**读取期**构造，
   * S6 仍无状态（不持镜像）。
   */
  private _powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs {
    const grid = this._grid;
    // `[WXG-T-1356 · spec §2.4-2]` 老三件提质基准：当前选中色（托盘组选锚优先，次选盘面锚）；
    // 未选中 = `-1` ⇒ 不注入 `preferredEmpties`，走旧抽取路径（rng 消费序逐位等价）。
    const selColor =
      this._tray.selectedSlot >= 0
        ? this._tray.selectedColor
        : this._boardSelected !== null
          ? this._boardSelected.color
          : -1;
    // `[WXG-T-1358 · spec §2.2]` 道具生效等级：显式覆盖（I-6 广告锁 `1`）> 玩家当前等级；
    // 未传且未注入 ⇒ `1`（旧路径逐位等价）。
    const effectiveLevel: PowerupLevel =
      levelOverride !== undefined
        ? normalizePowerupLevel(levelOverride)
        : type !== undefined
          ? this._powerupLevels[type]
          : 1;
    // 单次行主序扫描：按色收集候选格（下标 = colorIdx）+ 全量空格清单 + 错位珠按色计数。
    const byColor: AffectedCell[][] = [];
    const empties: AffectedCell[] = [];
    const emptyReqs: number[] = [];
    const preferredEmpties: AffectedCell[] = [];
    const misCount: number[] = [];
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const cell = grid.cell(row, col)!;
        // ⚠ `CellState` = `'empty' | 'filled' | 'locked'`（`entities/grid.ts:27`）——本行原写
        // `cell.state === 'void' || …`，那边界值不存在 ⇒ TS2367 卡住 typecheck / cocos:check /
        // harness:build 三门（2026-10-28，WXG-T-477 代改，见台账）。`locked` 已是唯一「不可填」态。
        if (cell.state === 'locked') continue;
        const req = grid.requiredColor(row, col);
        const misplaced = cell.state === 'filled' && grid.isMisplaced(row, col);
        if (cell.state === 'empty') {
          empties.push({ row, col });
          emptyReqs.push(req);
          // `trayRestore` 换出落点偏好：避开当前选中色归宿格（取回后可即时落座）。
          if (selColor >= 0 && req !== selColor) preferredEmpties.push({ row, col });
        }
        // `[WXG-T-1356 · T-Fix-03]` 错位珠按**实际珠色**计数（与 `drawRandomPreferred`
        // 按 `colorIdx` 匹配的契约同源）；⛔ 目标色 `req`（错位珠的珠色≠目标色）。
        if (misplaced && cell.beadColorIdx >= 0) misCount[cell.beadColorIdx] = (misCount[cell.beadColorIdx] ?? 0) + 1;
        if (cell.state === 'empty' || misplaced) (byColor[req] ??= []).push({ row, col });
      }
    }
    const tray: TrayBead[] = [];
    // `randomRestore` 优先色：托盘全部持色（含无归宿留槽珠）+ 盘面最稀缺错位色。
    const preferredColors: number[] = [];
    // `[WXG-T-1358 · spec §2.2]` 双避让：托盘原有持色（含无归宿留槽珠）。
    const heldColors: number[] = [];
    for (let slot = 0; slot < this._tray.capacity; slot++) {
      const s = this._tray.slot(slot);
      if (!s || s.state === 'free') continue;
      if (preferredColors.indexOf(s.colorIdx) < 0) preferredColors.push(s.colorIdx);
      if (heldColors.indexOf(s.colorIdx) < 0) heldColors.push(s.colorIdx);
      const next = byColor[s.colorIdx]?.shift();
      if (!next) continue; // 无归宿 ⇒ 不进清单 ⇒ 留槽（§6 X-4）
      tray.push({ colorIdx: s.colorIdx, slot, targetRow: next.row, targetCol: next.col });
    }
    // 次级换出池：在避开选中色的基础上再避开托盘原有持色目标格（Lv2/Lv3 才注入）。
    const preferredEmptiesSecondary: AffectedCell[] = [];
    for (let i = 0; i < empties.length; i++) {
      const req = emptyReqs[i]!;
      if (selColor >= 0 && req === selColor) continue;
      if (heldColors.indexOf(req) >= 0) continue;
      preferredEmptiesSecondary.push(empties[i]!);
    }
    // 最稀缺错位色：错位数最少者，平票取色号小；无错位珠 ⇒ 不追加。
    let rarest = -1;
    for (let c = 0; c < misCount.length; c++) {
      const n = misCount[c] ?? 0;
      if (n > 0 && (rarest < 0 || n < (misCount[rarest] ?? 0))) rarest = c;
    }
    if (rarest >= 0 && preferredColors.indexOf(rarest) < 0) preferredColors.push(rarest);
    const inputs: {
      dims: { rows: number; cols: number };
      tray: TrayBead[];
      empties: AffectedCell[];
      preferredColors?: number[];
      preferredEmpties?: AffectedCell[];
      preferredEmptiesSecondary?: AffectedCell[];
      level?: PowerupLevel;
      focusColor?: number;
    } = {
      dims: { rows: grid.rows, cols: grid.cols },
      tray,
      empties,
    };
    // 未命中偏好集 ⇒ 不注入（字段缺省 = 旧路径，保既有 seed 断言逐位等价）。
    if (preferredColors.length > 0) inputs.preferredColors = preferredColors;
    if (selColor >= 0 && preferredEmpties.length > 0) inputs.preferredEmpties = preferredEmpties;
    if (effectiveLevel >= 2) {
      if (selColor >= 0) inputs.focusColor = selColor;
      if (preferredEmptiesSecondary.length > 0) inputs.preferredEmptiesSecondary = preferredEmptiesSecondary;
    }
    // `[WXG-T-1358 · spec §2.3]` 仅显式 override 或玩家等级 > 1 时写 `level`；
    // 默认 Lv1 保持旧对象形状（outcome 不带 `effectiveLevel`，录像不写 `level`）。
    if (levelOverride !== undefined || effectiveLevel > 1) inputs.level = effectiveLevel;
    return inputs;
  }

  /**
   * 把 `(row, col)` 上的错位珠**归位**：移到「珠色对应的目标格」。
   *  - 目标格为 empty ⇒ `retrieve` + `fill`（同一调用栈，与取回→归位同源）；
   *  - 目标格被另一颗错位珠占据 ⇒ 两格 `setBead` 交换（就位珠 / locked 永不可触）。
   *
   * 落座动画的两条路（§1.6.1 vs §1.6.2a）：
   *  - **手动 / 非 G2′ 调用**（`fx = null`）⇒ 走 `FeedbackFx.armPlace`，受 120ms 连点重启门约束；
   *  - **解环器相 B**（传 `fx`）⇒ **不碰** `FeedbackFx.armPlace`，只往队列的 `land*` 槽里记录
   *    「哪一格在第 `step` 颗落座」⇒ 视图按逐颗 80ms 错开自行取包络（每颗一份完整
   *    120ms，不受手动连点门拑制）。交换场景两格**共享同一 `step`**（一步两格同时落）。
   *
   * @returns 是否真的归位（false = 该格不是错位珠 / 无合法目标格）。相 B 里玩家已在
   *          预警窗口内自行取走该珠 ⇒ false，静默跳过（不警告、不扣次、不回放动画）。
   */
  private _solveMisplaced(
    row: number,
    col: number,
    fx: SolverFxQueue | null = null,
    step = 0,
  ): boolean {
    if (!this._grid.isMisplaced(row, col)) return false;
    this._conservation.mark(); // [T-244 二十二批] 哨兵入口（盘→盘，相 B 逐颗驱动时同样过）
    const bead = this._grid.cell(row, col)!.beadColorIdx;

    // 1) 首选：珠色的 empty 目标格。2) 退而：被另一颗错位珠占据的同色目标格 ⇒ 交换。
    let target: { row: number; col: number } | null = null;
    let swapWith: { row: number; col: number } | null = null;
    for (let r = 0; r < this._grid.rows; r++) {
      for (let c = 0; c < this._grid.cols; c++) {
        if (r === row && c === col) continue;
        const other = this._grid.cell(r, c)!;
        if (other.colorIdx !== bead) continue;
        if (other.state === 'empty') {
          if (!target) target = { row: r, col: c };
        } else if (this._grid.isMisplaced(r, c) && !swapWith) {
          swapWith = { row: r, col: c };
        }
      }
    }

    if (target) {
      this._grid.retrieve(row, col);
      this._grid.fill(target.row, target.col, bead);
      // 解环器路径**不带 slot**（§4 事件表：`bead:placed.slot` 改可选）。
      this._emit('bead:placed', { row: target.row, col: target.col, colorIdx: bead });
      this._noteSolverLand(fx, step, target.row, target.col);
      // `[WXG-T-1290 · spec §3.4]` 归位格补轻冲击环（tier 0，80ms 错峰落座手感；不撞 armPlace 门）。
      this._fx.registerCellImpact(target.row, target.col, bead);
      this._conservation.check('解环归位 solve');
      return true;
    }
    if (swapWith) {
      const otherBead = this._grid.cell(swapWith.row, swapWith.col)!.beadColorIdx;
      this._grid.setBead(row, col, otherBead);
      this._grid.setBead(swapWith.row, swapWith.col, bead);
      this._clockArmed = true; // [WXG-T-1084] 交换生效 ⇒ 起跑
      this._emit('bead:placed', { row, col, colorIdx: otherBead });
      this._emit('bead:placed', { row: swapWith.row, col: swapWith.col, colorIdx: bead });
      // 手动路径：两颗交换仅**首颗**得落座动画（120ms 门拑掉第二颗）——§1.6.1「单颗」口径，
      // 方注已登记。相 B（有 `fx`）不走门，两格共享 `step` ⇒ 同时落座。
      this._noteSolverLand(fx, step, row, col);
      this._noteSolverLand(fx, step, swapWith.row, swapWith.col);
      // `[WXG-T-1290 · spec §3.4]` 交换两格各补轻冲击环（tier 0）。
      this._fx.registerCellImpact(row, col, otherBead);
      this._fx.registerCellImpact(swapWith.row, swapWith.col, bead);
      this._conservation.check('解环交换 solve');
      return true;
    }
    return false;
  }

  /**
   * 相 B 落座格登记（G2′）：`fx` 为空（手动 / 其他调用方）时退回 G1 单槽通道。
   * 定长数组越界 = 静默丢弃（上界已由 `SOLVER_MAX_CELLS × 2` 保证，不每帧抛错）。
   */
  private _noteSolverLand(
    fx: SolverFxQueue | null,
    step: number,
    row: number,
    col: number,
  ): void {
    if (!fx) {
      this._fx.armPlace(row, col); // G1 落座回弹（表现层，不影响裁决）
      return;
    }
    const i = fx.landCount;
    if (i >= fx.landRows.length) return;
    fx.landRows[i] = row;
    fx.landCols[i] = col;
    fx.landSteps[i] = step;
    fx.landCount = i + 1;
  }
  // #endregion

  // #region run-flow-actions 局内流程动作
  /**
   * 升一档托盘容量（12 → 24 → 48，§3.4 v1.83）。**纯机制**：不发广告、不判相位，
   * 供广告发奖 / 崩溃恢复 / 测试直调。顶档后再调 ⇒ `false`。
   */
  expandTray(animate = true): boolean {
    if (this._mode === 'zen') return false; // [WXG-T-1189] 禅意锁 12 槽（Q2=A 双保险 API 腿）
    const prevRows = Math.ceil(this._tray.capacity / TRAY_COLS);
    if (!this._tray.expand()) return false;
    // `[WXG-T-1294 · spec §3.3]` 抽屉展开：非恢复直调且非 reduceMotion 时起播 220ms 展开
    //（`CrashSnapshotIO.apply()` 走 `tray.expand()` 旧路径，不触发动画）。
    if (animate && !this._settings.values.reduceMotion) this._fx.armTrayExpand(prevRows);
    this._emit('tray:expanded', {});
    this._reportCommand('expandTray', {});
    return true;
  }

  /**
   * `btn_expand` 的完整语义（§3.4 v1.83）：本关内**每升一档看一次激励视频**，
   * 顶档（48）后按钮消失 ⇒ 本方法不再可达。
   *
   * 降级口径（用户 2026-12-15 令「广告不能用时点击限免按钮直接开 24 槽，时间不动」）：
   * 无广告位宿主下首档 12 → 24 由 `btn_expand` 限免直开（不拉广告、不改计时）；
   * 24 → 48 仍按广告位门控。广告失败/跳过仍不发奖。
   * @returns 是否受理（顶档 / 已在飞广告 / 非 playing ⇒ false，按钮侧应已不可见）。
   */
  requestTrayExpand(): boolean {
    if (this._mode === 'zen') return false; // [WXG-T-1189] 禅意零广告扩槽（Q2=A）
    if (!this._tray.canExpand) return false;
    if (this._watchingAd) return false;
    const services = this._services;
    if (!services) return this.expandTray(); // 无宿主服务时（纯逻辑单测）直发
    // 试玩全开模式（debugAllowed && debugPlaytest）下点击扩容直接升档，方便无广告位时实测 12/24/48 槽。
    const debugAllowed = services.env?.debugAllowed ?? true;
    if (debugAllowed && this._debugPlaytest) {
      return this.expandTray();
    }
    if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.trayExpand)) {
      // 无广告位：首档 12 → 24 限免直开（24 槽为难度基准；不拉广告、不动计时）。
      if (this._tray.capacity === TRAY_BASE_SLOTS) return this.expandTray();
      this._showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      return false;
    }
    this._adKind = 'trayExpand';
    this._watchingAd = true;
    this._emit('iaa:click', { placement: BEADS_AD_PLACEMENTS.trayExpand }); // [WXG-T-1191] 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.trayExpand, {
      onRewarded: () => this._onAdRewarded(),
      onDismissed: () => this._onAdDismissed(),
      onError: () => this._onAdError(),
    });
    return true;
  }

  /**
   * Debug/dev hook: route a design-space tap through the real S2 priority
   * router (gear → 道具卡 → btn_expand → tray → grid). Lets tests and the harness
   * exercise routing without faking platform pointer events.
   * @returns true only when the tap was consumed (never == "something changed").
   */
  tapDesign(x: number, y: number): boolean {
    const before = this._machine.current;
    this._input.handleTap(x, y);
    return this._machine.current !== before || this._consumedTap;
  }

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

  /**
   * Retry after game over: normal → same level fresh; sprint → new run.
   * `[WXG-T-226]` 也作结算面板「重玩」腿（phase `level-clear` 入口，用户 2026-12-02 裁 A：
   * 同走 `_gateRunStart` 再扣 1 心）。
   *
   * **§3.5/§3.7 v2.23（从容一局，WXG-T-1270）**：`calmMode = true` 且 `calmOfferAvailable`
   * （同普通关连败 ≥ `CALM_MODE_FAIL_STREAK`）⇒ 以从容一局重启（本局 1★ 时钟 ×1.20、
   * 星级硬封顶 1★）。未达资格**静默退回普通局**（⛔ 外部不可强开）；普通局 / 换关一律
   * `_calmMode = false`。0 心走广告加心续体路径时从容意图保留：gate 回调透传 `calmMode`，
   * 续体重放仍经 `calmMode && calmOfferAvailable` 重验。
   */
  /**
   * `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场起播（`reduceMotion` 跳过；供 `BeadsShell`
   * 三入口与 `retryLevel()` / 下一关装配后调用；`init()` 与裸 `goToLevel()` 不触发）。
   */
  armLevelEnterCurtain(): void {
    if (!this._settings.values.reduceMotion) this._fx.armLevelEnterCurtain();
  }

  retryLevel(calmMode = false): boolean {
    if (this._machine.current !== 'game-over' && this._machine.current !== 'level-clear') return false;
    // §3.14：普通局重开 = 新局开局，扣 1 心；0 心 → 看广告加心再重试（冲刺消耗不冻结，不设门）。
    // gate 回调透传 `calmMode`（续体不丢从容意图）；回调执行仍经 `calmMode && calmOfferAvailable` 重验。
    if (this._mode === 'normal' && !this._gateRunStart(() => this.retryLevel(calmMode))) return false;
    const useCalm = calmMode && this.calmOfferAvailable;
    this._watchingAd = false;
    this._failHint = '';
    // [WXG-T-1191] 重玩本关 = 本局结束 ⇒ 单局试用回退（§3.4.1；⛔ 动 settings/存档）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    this._sprintSettle.close(); // 冲刺结算淡出由 `update()` 跑完（与其余面板同判例）
    if (this._mode !== 'zen' && this._mode !== 'daily') this._crashIO.clear(); // D-03：重开本局 ⇒ 旧快照失效；[WXG-T-1189/1190] 禅意/每日不清普通关残局
    if (this._mode === 'sprint') {
      this._calmMode = false; // 冲刺恒非从容局（§3.5 隔离）
      this._setupSprintRun();
    } else {
      this._setupLevel(this._levelIndex); // 装配内已按普通局置 `_calmMode = false`
      if (useCalm) {
        // 从容一局覆写（§3.5 v2.23）：档位钉 1★、时钟 = `calmSecondsFor`（`_debugPlaytest`
        // 5× 倍率叠在其上，口径同 `baseSec` 腿）。连败记账已由装配（同关 key）保留。
        this._calmMode = true;
        this._tierThisLevel = 1;
        const calmLevel = this._levels[this._levelIndex]!;
        const debugAllowed = this._services?.env?.debugAllowed ?? true;
        const calmSec = calmSecondsFor(calmLevel.time, calmLevel.starTierK);
        this._timer.reset(debugAllowed && this._debugPlaytest ? Math.max(300, calmSec * 5) : calmSec);
      }
    }
    this._machine.transition('playing');
    this.armLevelEnterCurtain();
    return true;
  }

  /**
   * 回主菜单 = **弃本局**（EP13-S3）：置弃局标 ⇒ 在途/后续广告发奖不得复活旧棋盘。
   * 下次新局装配（`goToLevel`/retry/restart）自动清除。
   */
  abandonRun(): void {
    this._abandoned = true;
  }

  /**
   * `[WXG-T-452]` 回主菜单的**完整**弃局腿：弃局标 + **先收面板链**。
   *
   * 只置弃局标不够 —— `showMenu()` 切完 nav 栈后 `play.phase` 仍 `'paused'`，而
   * `buildRenderModel` 每帧 `syncPhase(play.phase)` 按「paused ⇒ pause 面板」做幂等对账，
   * 会把暂停面板**重新压回菜单栈顶** ⇒ 主菜单上残留暂停弹窗（真机 2026-10-27 实拍）。
   *
   * `reset('playing')` 复用 `playing.onEnter` 的面板关闭腿（`_panel.close()` /
   * `game:resumed` / `PANEL_OUT` 音效，与「继续」同口径，不另写第二份关闭序）；
   * 回菜单后 `play.update` 不跑 ⇒ 玩法冻结；下次 `goToLevel` 照常 `reset('playing')` 装配新局。
   */
  exitToMenu(): void {
    // [WXG-T-1191] 回主菜单 = 离局 ⇒ 单局试用回退（§3.4.1；仅已进过本局的试用受扰）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    if (this._mode === 'zen') {
      this._mode = 'normal';
      if (this._zenSavedLevelIndex !== null) this._levelIndex = this._zenSavedLevelIndex;
      this._zenSavedLevelIndex = null;
    } else if (this._mode === 'daily') {
      this._mode = 'normal';
      if (this._dailySavedLevelIndex !== null) this._levelIndex = this._dailySavedLevelIndex;
      this._dailySavedLevelIndex = null;
      this._dailyDateKey = '';
    }
    this._machine.reset('playing');
    this._abandoned = true;
  }

  /**
   * Fail-page 续时: load + show the fail-continue placement. Stays in
   * GAME_OVER until `onRewarded`. Sprint / cap / in-flight show → no-op.
   */
  /** 激励入口可用态（WXG-T-470 · X-07 选 B）：宿主已配置真广告位。未声明语义的平台（web/node/harness）`?? true` 保旧演示语义。 */
  private _reviveAdUsable(): boolean {
    // WXG-T-470 X-07「无广告位 ⇒ 只出重试钮」的真机生效版（WXG-T-1268）：
    // 旧实现只查 API 存在（真机恒 true），未配位时复活钮仍显示 ⇒ 假入口。
    return isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.failContinue);
  }

  /** 复活钮显隐真源：次数未用 && 广告位可用——无广告位 ⇒ 只出「重试」（无「点不出广告」的假入口）。 */
  private _reviveAvailable(): boolean {
    return this._reviveCount < REVIVE_MAX_PER_LEVEL && this._reviveAdUsable();
  }

  requestRevive(): boolean {
    if (this._machine.current !== 'game-over') return false;
    if (this._mode !== 'normal') return false;
    if (this._reviveCount >= REVIVE_MAX_PER_LEVEL) return false;
    if (this._watchingAd) return false;
    const services = this._services;
    if (!services) return false;
    if (
      services.platform.isMiniGame &&
      services.capabilities?.ads &&
      !services.capabilities.ads.isPlacementEnabled(BEADS_AD_PLACEMENTS.failContinue)
    ) {
      this._failHint = '即将开放';
      return false;
    }
    this._failHint = '';
    this._adKind = 'revive';
    this._watchingAd = true;
    this._emit('iaa:click', {
      placement: BEADS_AD_PLACEMENTS.failContinue,
      levelId: levelIdOf(this._levels[this._levelIndex]!),
    }); // [WXG-T-1191] 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.failContinue, {
      onRewarded: () => this._onAdRewarded(),
      onDismissed: () => this._onAdDismissed(),
      onError: () => this._onAdError(),
    });
    if (this._watchingAd) return true;
    if (this._machine.current !== 'game-over') return true;
    this._failHint = '即将开放';
    return false;
  }

  /**
   * `[WXG-T-1191 · TODO-MT-05]` 结算「▶ 2× 领豆」钮显隐/可点**单源真值**（spec §3.3.1）：
   * 普通局 + 结算相位 + 本次实发豆且未触复刷封顶 + 本局未翻倍 + 日限余量
   * （`_canWatchDoubleCoinAd`，无 shell ⇒ 不设门）+ 宿主有真激励位（无位 ⇒ 不露假入口，
   * 同 `fail-continue` / `tray-expand` 判例）。视图 / 命中 / 事件三门禁共用本 getter。
   */
  get clearDoubleAvailable(): boolean {
    if (this._mode !== 'normal') return false;
    if (this._machine.current !== 'level-clear') return false;
    const grant = this._clearCoins;
    if (!grant || grant.coins <= 0 || grant.capped) return false;
    if (this._clearDoubled) return false;
    if (this._canWatchDoubleCoinAd && !this._canWatchDoubleCoinAd()) return false;
    // 位级守卫收拢（WXG-T-1268）：2× 用**自己的位**（clear-double-coins）查配置，
    // ⛔ 不再借 `_reviveAdUsable`（那是 fail-continue 的位）。
    if (!isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.clearDoubleCoins)) return false;
    return true;
  }

  /**
   * `[WXG-T-1191]` 结算「▶ 2× 领豆」：拉 `clear-double-coins` 激励视频（⛔ 不关结算面板）；
   * 发奖路由见 {@link _onAdRewarded} 的 `double-coins` 腿。未受理 ⇒ false（钮此时应已不可见）。
   */
  requestDoubleCoins(): boolean {
    if (!this.clearDoubleAvailable) return false;
    if (this._watchingAd) return false;
    const services = this._services;
    if (!services || !this._onDoubleClearCoins) return false;
    const grant = this._clearCoins!;
    this._adKind = 'double-coins';
    this._watchingAd = true;
    this._emit('iaa:click', {
      placement: BEADS_AD_PLACEMENTS.clearDoubleCoins,
      levelId: levelIdOf(this._levels[this._levelIndex]!),
      coins: grant.coins,
    });
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.clearDoubleCoins, {
      onRewarded: () => this._onAdRewarded(),
      onDismissed: () => this._onAdDismissed(),
      onError: () => this._onAdError(),
    });
    return true;
  }

  /**
   * 新局开局体力闸门（§3.14）。无 shell（`_canStartRun` 未注入）→ 恒放行（独立 BeadsGame
   * 后向兼容）；扣心成功 → 放行；0 心被拒 → 触发广告加心激励位（{@link _requestStaminaRefill}），
   * 本次调用返回 false（停在原面板，广告发奖后经挂起续体重放）。
   */
  private _gateRunStart(proceed: () => boolean): boolean {
    if (!this._canStartRun) return true;
    if (this._canStartRun()) return true;
    this._requestStaminaRefill(proceed);
    return false;
  }

  /**
   * 0 心重试的广告加心位（§3.11 第二 live 位）：加载 `stamina-refill` 位并挂起 run-start
   * 续体；发奖路由见 {@link _onAdRewarded}（加心 → 重放 retry/restart，此时闸门扣 1 心成功）。
   * 无广告位 / 无 shell 加心回调 → 无副作用（被拒即停在面板，可再点或等自然恢复）。
   */
  private _requestStaminaRefill(proceed: () => boolean): void {
    if (this._watchingAd) return;
    const services = this._services;
    if (!services || !this._onStaminaRefill) return;
    // §3.14 v1.99 闸门 = 仅日限：不可加心时不拉广告（避免「看完啥也没有」）。
    if (this._canWatchStaminaAd && !this._canWatchStaminaAd()) return;
    if (
      services.platform.isMiniGame &&
      services.capabilities?.ads &&
      !services.capabilities.ads.isPlacementEnabled(BEADS_AD_PLACEMENTS.staminaRefill)
    ) {
      return;
    }
    this._failHint = '';
    this._adKind = 'staminaRefill';
    this._pendingRunStart = proceed;
    this._watchingAd = true;
    this._emit('iaa:click', { placement: BEADS_AD_PLACEMENTS.staminaRefill }); // [WXG-T-1191] 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.staminaRefill, {
      onRewarded: () => this._onAdRewarded(),
      onDismissed: () => this._onAdDismissed(),
      onError: () => this._onAdError(),
    });
  }

  /** From the FINISH screen: close finish overlay and return to the underlying clear panel. */
  closeFinish(): boolean {
    if (this._machine.current !== 'finish') return false;
    this._finishReturnToClear = true;
    this._finishPanel.close();
    this._machine.transition('level-clear');
    return true;
  }

  /**
   * `[WXG-T-1321]` FINISH 主钮「进入下一章」（门票达成档，ux-spec §3.6 方案甲）：直达下一章首关。
   * 语义同过关面板「下一关」推进腿（不扣心、进门帘），⛔ 不走 `_gateRunStart`（那是重玩腿）。
   */
  enterNextArc(): boolean {
    if (this._machine.current !== 'finish' || !this._finishNextArcOpen) return false;
    const next = this._levelIndex + 1;
    if (next >= this._levels.length) return false;
    // [WXG-T-1191] 进下一章 = 离本局 ⇒ 单局试用回退（§3.4.1，先清再装配防续臂）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    this._finishPanel.close();
    this._clearPanel.close();
    this._levelIndex = next;
    this._setupLevel(next);
    this._machine.transition('playing');
    this.armLevelEnterCurtain();
    this._onAfterClearAdvance?.(); // 进章自然断点（shell 评估，§3.5.3，与推进腿同律）
    return true;
  }

  /** From the FINISH screen: replay the whole normal campaign from level 1. */
  restartRun(): boolean {
    if (this._machine.current !== 'finish') return false;
    // §3.14：整轮重玩 = 新局开局，扣 1 心；0 心 → 看广告加心再重试。
    if (!this._gateRunStart(() => this.restartRun())) return false;
    // [WXG-T-1191] 整轮重玩 = 离局 ⇒ 单局试用回退（§3.4.1）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    this._mode = 'normal';
    this._zenSavedLevelIndex = null; // [WXG-T-1189] 整轮重玩 ⇒ 禅意游标缓存作废
    this._dailySavedLevelIndex = null; // [WXG-T-1190] 整轮重玩 ⇒ 每日游标缓存作废
    this._dailyDateKey = '';
    this._crashIO.clear(); // D-03：整轮重玩 ⇒ 旧快照失效
    this._finishPanel.close(); // 淡出由 `update()` 跑完（与结算面板同判例）
    this._levelIndex = 0; // P0-1：重玩本章 ⇒ 回第 1 关（`_setupLevel` 不移动游标）
    this._setupLevel(0);
    this._machine.transition('playing');
    return true;
  }

  /**
   * 分享按钮点击（WXG-T-405）：透传给效果派发模块（`effects-dispatch.ts::fireShare`）。
   * 宿主无分享能力（Node/harness）静默 noop、分享抛错吞掉、卡片内容注释均随迁移住该模块。
   */
  private _share(): void {
    // [WXG-T-1187] 壳层注入 ⇒ 动态海报管线；缺省仍走静态 `fireShare`（独立单测 100% 兼容）。
    if (this._onShareRequest) {
      this._onShareRequest();
      return;
    }
    if (!this._services) return;
    fireShare(this._services);
  }

  /** Level jump for level-select UI / harness / tests (normal mode). */
  goToLevel(index: number): void {
    // [WXG-T-1191 · T-Fix-01] 局内直跳 = 离本局 ⇒ 单局试用回退（spec Q2=A，防无限白嫖）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    this._mode = 'normal';
    this._zenSavedLevelIndex = null; // [WXG-T-1189] 主线装配 ⇒ 禅意游标缓存作废
    this._dailySavedLevelIndex = null; // [WXG-T-1190] 主线装配 ⇒ 每日游标缓存作废
    this._dailyDateKey = '';
    const clamped = Math.max(0, Math.min(index, this._levels.length - 1));
    this._levelIndex = clamped;
    this._crashIO.clear(); // D-03：跳关 ⇒ 旧快照失效
    this._setupLevel(clamped);
    this._machine.reset('playing');
  }

  /**
   * `[WXG-T-1189 · TODO-MT-03]` 以「禅意无倒计时」模式装配指定关（免体力、
   * 零存档/星/豆/榜单/崩溃快照/回放/LV-04 校准样本污染）。进禅意前缓存主线游标，
   * `exitToMenu()` 还原（spec §3.1）。⛔ 不清 `_crashIO`（普通关残局归普通关）。
   */
  startZenLevel(index: number): void {
    const idx = Number.isFinite(index) ? Math.floor(index) : 0;
    const clamped = Math.max(0, Math.min(idx, this._levels.length - 1));
    if (this._mode !== 'zen') this._zenSavedLevelIndex = this._levelIndex;
    this._mode = 'zen';
    this._levelIndex = clamped;
    this._setupLevel(clamped);
    this._machine.reset('playing');
  }

  /** 开局日期快照（跨午夜通关仍按开局键入账，spec §6 Scenario 5）；非每日局 ⇒ `''`。 */
  get dailyDateKey(): string {
    return this._dailyDateKey;
  }

  /** `[WXG-T-1190]` 壳层菜单投影同步当日键（热路径零分配 ⇒ 只在菜单开/跨日时调用）。 */
  syncDailyDateKey(key: string): void {
    this._menuDailyDateKey = key;
  }

  /**
   * `[WXG-T-1190 · TODO-MT-04]` 以「每日同图挑战」模式装配指定关（免体力、
   * 公平 1★ 标准时钟、零主线星/首通/品质分/解锁/存档/崩溃快照/回放/LV-04 污染）。
   * 进每日前缓存主线游标，`exitToMenu()` 还原；`dateKeyStr` = 壳层当日键（开局冻结）。
   * ⛔ 不清 `_crashIO`（普通关残局归普通关）。
   */
  startDailyLevel(index: number, dateKeyStr: string): void {
    const idx = Number.isFinite(index) ? Math.floor(index) : 0;
    const clamped = Math.max(0, Math.min(idx, this._levels.length - 1));
    if (this._mode !== 'daily') this._dailySavedLevelIndex = this._levelIndex;
    this._mode = 'daily';
    this._dailyDateKey = dateKeyStr;
    this._levelIndex = clamped;
    this._setupLevel(clamped);
    this._machine.reset('playing');
  }

  /**
   * **回放影子上下文**（EP15-S3 / ADR-0038 DEC-2-6）：只在 `replaySandbox` 实例上
   * 生效；在**内存镜像**写入 `starsBefore`（三档时钟）并登记本局「已续时」标。
   * 必须在目标关 `goToLevel` **之前**调用（`_setupLevel` 按镜像算档位）。
   * ⛔ 写档、⛔ 影响真实账号星账。
   */
  applyReplayContext(ctx: { levelIndex: number; starsBefore: number; revived: boolean }): boolean {
    if (!this._replaySandbox) return false;
    const index = Math.max(0, Math.min(Math.floor(ctx.levelIndex), this._levels.length - 1));
    const stars = Number.isFinite(ctx.starsBefore) ? Math.max(0, Math.floor(ctx.starsBefore)) : 0;
    while (this._starsByLevel.length < this._levels.length) this._starsByLevel.push(0);
    this._starsByLevel[index] = stars;
    this._replayRevived = ctx.revived === true;
    return true;
  }

  /**
   * **影子续时注入**（EP15-S3 / DEC-3 的 `revive` 系统时间线事件）：复刻
   * `_continueFromReward` 的加时语义，但**不经广告 / 不写任何外部状态**。
   * 只在 `replaySandbox` 且当前 `game-over` 时生效。
   */
  applySandboxRevive(bonusSec: number): boolean {
    if (!this._replaySandbox) return false;
    if (this._machine.current !== 'game-over') return false;
    if (!Number.isFinite(bonusSec) || bonusSec <= 0) return false;
    const cap = Math.max(this._timer.total, bonusSec);
    this._timer.addTime(bonusSec, cap);
    this._reviveBonusSec += bonusSec;
    this._reviveCount = 1; // `revived` 布尔口径（多本次数只影响广告入口，影子无广告）
    this._failHint = '';
    this._machine.transition('playing');
    return true;
  }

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

  /** Enter a fresh sprint run (endless ladder). */
  startSprint(): void {
    this._mode = 'sprint';
    this._crashIO.clear(); // D-03：开新冲刺 run ⇒ 旧快照失效
    this._setupSprintRun();
    this._machine.reset('playing');
  }

  /**
   * `[WXG-T-1248]` 托管开关统一入口（暂停面板活路由 + 设置 overlay 既有通道共用）：
   * - 托管中 ⇒ 免费关闭（不扣次，spec §3.4）；
   * - 未注入日限句柄 ⇒ 免费开启（独立 `BeadsGame` 单测 / 旧宿主兼容档）；
   * - 注入句柄：余 0 ⇒ 轻提示「今日托管次数已用完」拒拉广告；有余 ⇒ 拉 `bot-assist`
   *   激励视频，领奖腿（`_onAdRewarded`）扣次 + 开托管 + 自动恢复 `PLAYING`。
   */
  private _handleToggleAssist(): void {
    if (this._assist === 'bot') {
      this.setAssist('off');
      return;
    }
    const handlers = this._assistAdHandlers;
    if (handlers === null) {
      this.setAssist('bot'); // 未注入句柄：保留免费开关兼容档
      return;
    }
    if (handlers.getAdsLeft() <= 0) {
      this._showHint(ASSIST_AD_EXHAUSTED_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      return;
    }
    const services = this._services;
    if (!services || this._watchingAd) return;
    if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.botAssist)) return;
    this._adKind = 'bot-assist';
    this._watchingAd = true;
    this._emit('iaa:click', { placement: BEADS_AD_PLACEMENTS.botAssist }); // 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.botAssist, {
      onRewarded: () => this._onAdRewarded(),
      onDismissed: () => this._onAdDismissed(),
      onError: () => this._onAdError(),
    });
  }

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

  /** Leave sprint back to the normal campaign at the current level. */
  startNormal(): void {
    this._mode = 'normal';
    this._sprintSettle.close(); // 「返回关卡」出口：面板退场（§3.5 左列副钮）
    this.goToLevel(this._levelIndex);
  }
  // #endregion

  // #region state-machine 状态机构建
  // ─────────────────────────────────────────────────────────────── internals

  private readonly _unsubs: (() => void)[] = [];

  private _buildStateMachine(): StateMachine<BeadsGame, BeadsPhase> {
    const machine = new StateMachine<BeadsGame, BeadsPhase>(this, 'boot', {
      transitions: PHASE_TRANSITIONS,
    });

    machine
      .addState('boot', {})
      .addState('playing', {
        onEnter: (game, from) => {
          // [WXG-T-1171 · AV-05] 「面板出」抽屉音退出播放（K-053：`sfx_panel_out` clip 表项
          // 保留不删）：恢复 / 下一关 / 重试 / 续时 / 重玩 / 去冲刺 的出场动效照常（A05-18 作废）。
          if (from === 'paused') {
            game._pauseIntent = null;
            game._panel.close();
            game._emit('game:resumed', {});
          }
          // 离开结算面板两出口（下一关 / 去冲刺）都经本状态 ⇒ 在此收起面板，
          // 淡出由 `update()` 的 `_clearPanel.update()` 跑完（与 S9 面板同判例）。
          if (from === 'level-clear') {
            game._clearPanel.close();
            // 离场即弃庆祝门与波浪（否则残留 pending 可能在别的相位掀开面板）。
            game._fx.cancelWave();
            game._clearPanelPending = false;
          }
          // `[WXG-T-1004]` 离开面板相位（retry / restore / 下一关 / 恢复等全部入口）必清退出确认态，
          // 否则确认弹窗残留到下一局（失败放弃 / 暂停·结算·通关回主菜单共用同一确认态）。
          game._failConfirming = false;
          game._failModal.reset(); // `[WXG-T-1222]` 包 3：离相位硬复位 fail Q 弹时钟
        },
        onUpdate: (game, dt) => {
          game._stepPlaying(dt);
        },
      })
      .addState('paused', {
        onEnter: (game) => {
          game._failConfirming = false;
          game._failModal.reset();
          game._panel.open();
          // [WXG-T-1171 · AV-05] 面板入场抽屉音退出播放（开关视觉与 `game:paused` 照常）。
          game._emit('game:paused', {});
        },
      })
      .addState('level-clear', {
        onEnter: (game) => {
          game._failConfirming = false;
          game._failModal.reset();
          if (game._finishReturnToClear) {
            game._finishReturnToClear = false;
            return;
          }
          // `[WXG-T-1154 · P1-6]` 末珠同帧齐色 ⇒ 作废单色让位门：`combo_t3` 和弦与
          // medium 触觉不得泄漏到通关面板期（引爆通道让位给 G4 过关波浪）。
          game._fx.clearColorWavePending();
          game._clearDoubled = false; // [WXG-T-1191] 2× 领豆防重刷标志随每次结算复位（§3.3.3，含 zen/daily 腿）
          // §3.5 v2.23（从容一局，WXG-T-1270）：过关清零连败记账（§3 冻结口径，不限模式）。
          game._failStreakCount = 0;
          game._failStreakLevelKey = '';
          // `[WXG-T-1189 · TODO-MT-03]` 禅意过关独占分支（spec §3.1 Q2/Q3=A）：完整走
          // 1400ms 烫熨演出 + 面板，但⛔ 发豆 / 写星 / 首通 / 品质分 / 解锁 / 写档 /
          // 榜单 / 清崩溃快照 / `level:cleared`（LV-04 样本与 analytics 零污染）。
          if (game._mode === 'zen') {
            game._clearElapsed = Math.max(0, game.elapsedPlayingMs / 1000);
            game._lastStars = 0;
            game._clearCoins = null;
            game._clearIsNewBest = false;
            game._clearScorePrevBest = 0;
            game._clearDifficultyMul = 1;
            game._clearPanelAgeMs = 0;
            game._tray.deselectAll();
            game._boardSelected = null;
            game._clearStarsAnnounced = 0;
            game._fx.startWave();
            game._clearPanelPending = true;
            // `[WXG-T-1335 P3-C4]` 禅意通关轻量回调（⛔ 回放沙箱不触；spec §3.4 零发豆/零写档）。
            if (!game._replaySandbox) game._onZenClear?.();
            return;
          }
          // `[WXG-T-1190 · TODO-MT-04]` 每日通关独占分支（spec §3.4 Q1=A）：tier=1 公平
          // 时钟算星与品质分 ⇒ `onDailyClear` 落账（壳层内当日新高才单键上报好友榜）；
          // 走 1400ms 烫熨 + 「每日通关」三钮面板。⛔ 主线星/首通/品质分/解锁/写档、
          // ⛔ `level:cleared`（LV-04/analytics 零污染）、不清崩溃快照。
          if (game._mode === 'daily') {
            const dLevel = game._levels[game._levelIndex]!;
            const dRemaining = game._timer.remaining;
            // `[WXG-T-1356 · T-Fix-01]` 每日榜同口径 I-3 双补偿：沙漏在每日模式放行
            //（⛔ 仅禅意禁用）⇒ 判星入参回拨 Σ占秒，elapsed 补回真实流逝（防白赚 +12..24s）。
            const dJudgeRemaining = Math.max(0, dRemaining - game._freezeTotalSec);
            game._clearElapsed = Math.max(0, game._timer.total + game._reviveBonusSec - dRemaining + game._freezeTotalSec);
            const dClear = computeClearStars(
              dJudgeRemaining,
              game._timer.total,
              dLevel.time,
              1,
              game.revived,
              dLevel.starTierK,
            );
            game._lastStars = dClear.stars;
            game._lastSettleScore = normalSettleScore(
              dClear.stars,
              dClear.ratio,
              game._powerups.usedCount,
              game._tray.expanded,
            );
            game._clearIsNewBest = false;
            game._clearScorePrevBest = 0;
            game._clearDifficultyMul = 1;
            game._clearPanelAgeMs = 0;
            game._clearCoins = game._onDailyClear?.(game._dailyDateKey, game._lastSettleScore, dClear.stars) ?? null;
            game._tray.deselectAll();
            game._boardSelected = null;
            game._clearStarsAnnounced = 0;
            game._fx.startWave();
            game._clearPanelPending = true;
            return;
          }
          const level = game._levels[game._levelIndex]!;
          const levelId = levelIdOf(level);
          const remaining = game._timer.remaining;
          // `[WXG-T-1356 · I-3]` 冻结局双补偿：主钟少走了 `_freezeTotalSec` 秒 ⇒ 判星入参
          // 回拨 `judgeRemaining = remaining - freeze`，elapsed 与 ratio 同时回到「同真实
          // 总耗时无冻结局」的等价输入（星级误差 === 0，速度奖 ratio 同源零误差）；
          // `_clearElapsed` 同式回补真实用时。
          const judgeRemaining = Math.max(0, remaining - game._freezeTotalSec);
          // `[WXG-T-945]` 实际用时 = 本局时钟 + 续时加时 − 剩余（当刻冻结）。
          // ⛔ 不用 `level.time − remaining`：2★/3★ 档的本局时钟是 `level.time × 0.85 / 0.70`，
          // 旧式会把面板「用时 / 再快N秒」一起算大（续时局还会漏掉加时）。
          // `[WXG-T-1317]` 心流 combo 加时同口径补偿（D-4：只加倒计时不动判星
          // ⇒ elapsed / 判星 total 同步加回 `_starJudgeBonusSec`，与「无加时局」恒等；
          // Boss 关同口径补偿，消除旧 Boss 不补偿导致的判星放宽）。
          // `[WXG-T-1356 · T-Fix-01]` elapsed 用**未钳位的 remaining** 补 +Σ占秒（保命态
          // `remaining < freeze` 时 `judgeRemaining` 被钳 0 ⇒ 旧式少算真实用时，污染匠人 speed-master）。
          game._clearElapsed = Math.max(0, game._timer.total + game._reviveBonusSec + game._starJudgeBonusSec - remaining + game._freezeTotalSec);
          const { ratio, stars } = computeClearStars(
            judgeRemaining,
            game._timer.total + game._starJudgeBonusSec,
            level.time,
            game._tierThisLevel,
            game.revived,
            level.starTierK, // §3.7 v1.86 单关三档系数（如 boss 关 3★ 必须开 48 槽）
            game._calmMode, // §3.7 v2.23（WXG-T-1270）：从容一局星级硬封顶 1★
          );
          // §3.14 v1.90：`prevStars` 必须在**写星之前**取（下面写星是 `Math.max`，写后就恒 ≥1）。
          const li = game._levelIndex;
          const prevStars = game._starsByLevel[li] ?? 0;
          // `[WXG-T-1231]` 匠人订单被动判定（D-5：只记徽记，⛔ 零发豆）：普通关、非回放沙箱、
          // 进场前已 3★（此刻 `prevStars` 仍为写星前历史星）才判；从容/续时准入门在
          // `evaluateArtisanOrder` 内。判定上下文为**一次性结算量**（非热路径，允许分配）。
          let artisanKind: ArtisanOrderKind | undefined;
          let artisanFirst = false;
          if (game._mode === 'normal' && !game._replaySandbox && prevStars >= 3) {
            const order = artisanOrderForLevel(levelId, level.time, level.starTierK, game._grid.fillableTotal);
            const orderMet = evaluateArtisanOrder(order, {
              mode: game._mode,
              prevStars,
              calmMode: game._calmMode,
              revived: game.revived,
              powerupsUsed: game._powerups.usedCount, // `[WXG-T-1356]` `usedCount` 已含沙漏 ⇒ no-powerup 判定覆盖四型
              trayExpanded: game._tray.expanded,
              clearElapsed: game._clearElapsed,
              maxPlaceCombo: game._maxPlaceCombo,
            });
            if (orderMet) {
              artisanKind = order.kind;
              artisanFirst = game._onArtisanOrderComplete?.(levelId, order.kind) ?? false;
              game._clearArtisanOrderTitle = order.title;
              game._clearArtisanOrderFirst = artisanFirst;
            }
          }
          game._lastStars = stars;
          // 结算发豆：首通/升星按档累进（每档各发一次）/ 复刷走日上限（经济全在 shell+meta，本类只透传）。
          game._clearCoins = game._onClearCoins?.(stars, isBossLevelId(level.id), prevStars) ?? null;
          // `[WXG-T-1191 · TODO-MT-05]` 2× 领豆曝光：钮可见当刻发 1 次 offer（漏斗分母，§3.5）。
          if (game.clearDoubleAvailable) {
            game._emit('iaa:offer', {
              placement: BEADS_AD_PLACEMENTS.clearDoubleCoins,
              levelId,
              coins: game._clearCoins?.coins ?? 0,
            });
          }
          // 通关画面总览：取**历史最好**（重玩不降级，与 `maxUnlockedLevel` 同语义）。
          game._starsByLevel[li] = Math.max(game._starsByLevel[li] ?? 0, stars);
          // `[WXG-T-1291 · v2.26]` 普通关新版 C7「关卡工坊分」：连击落珠分 + 速度奖 +
          // 技艺无瑕奖，乘难度系数 × 进场选档乘区（从容一局另有 0.5 系数）。
          const levelIsBoss = isBossLevelId(level.id);
          const levelTierValue = difficultyOf(level).tier;
          game._lastSettleScore = computeNormalLevelScore({
            runPoints: game._runFlowScore,
            stars,
            ratio,
            powerupsUsed: game._powerups.usedCount,
            expandUsed: game._tray.expanded,
            levelTier: levelTierValue,
            isBoss: levelIsBoss,
            entryTier: game._tierThisLevel,
            calmMode: game._calmMode,
          });
          game._clearDifficultyMul =
            levelDifficultyMultiplier(levelTierValue, levelIsBoss) * clockTierMultiplier(game._tierThisLevel);
          game._clearPanelAgeMs = 0;
          // 每关历史最佳（max 在过关记分处取，⛔ 在存档层；同星账 §8-2 判例）。
          // 无身份槽（`''` = dev 导入草案）不入账，⛔ 不发明 token。
          const settleKey = game._levelKeys[li] ?? '';
          const clearPrevBest = settleKey !== '' ? game._settleBestByUid[settleKey] ?? 0 : 0;
          game._clearScorePrevBest = clearPrevBest;
          game._clearIsNewBest = game._lastSettleScore > clearPrevBest;
          if (
            settleKey !== '' &&
            prevStars === 0 &&
            !game._replaySandbox &&
            game._firstClearByUid[settleKey] === undefined
          ) {
            game._firstClearByUid[settleKey] = {
              elapsedMs: Math.max(0, Math.round(game.elapsedPlayingMs)),
              stars,
              clearedAtMs: Math.max(0, Math.floor(game._clock())),
            };
          }
          if (settleKey !== '') {
            const prevBest = clearPrevBest;
            if (game._lastSettleScore > prevBest) {
              game._settleBestByUid[settleKey] = game._lastSettleScore;
              // 一期只上总榜（ADR-0035 §5.2，2026-12-01）：总分变化才写 1 个 KV。
              const total = settleTotalOf(game._settleBestByUid);
              if (total > 0 && total !== game._lastReportedRankTotal) {
                game._lastReportedRankTotal = total;
                void game._services?.capabilities?.social?.submitRankScore?.(
                  'settle-total',
                  '',
                  total,
                );
              }
            }
            const prevComboBest = game._bestComboByUid[settleKey] ?? 0;
            if (game._maxPlaceCombo > prevComboBest) {
              game._bestComboByUid[settleKey] = game._maxPlaceCombo;
            }
          }
          // `[WXG-T-1180]` t_act 样本通道：只增不改既有键；`elapsedPlayingMs` 比 `T−remaining`
          // 更权威（不含暂停/后台）；`firstClear` 用写星前的 `prevStars`（§3.14 同口径）。
          const clearedPayload: BeadsEvents['level:cleared'] = {
            levelId,
            remaining,
            ratio,
            stars,
            elapsedMs: game.elapsedPlayingMs,
            taps: game.tapsThisLevel,
            actions: game.actionsThisLevel,
            timeTotal: level.time,
            firstClear: prevStars === 0,
            // `[WXG-T-1230]` 只读钩子（只增不改既有键）：峰值 + 档位（心流四阶，与结算小字同源）。
            maxCombo: game._maxPlaceCombo,
            maxComboTier: flowComboTierForStreak(game._maxPlaceCombo),
          };
          // `[WXG-T-1231]` 印章册订阅钩子（WXG-T-1236）：仅达成时携带，未达成零键（零破坏既有监听）。
          if (artisanKind !== undefined) {
            clearedPayload.artisanOrderKind = artisanKind;
            clearedPayload.artisanOrderFirstComplete = artisanFirst;
          }
          game._emit('level:cleared', clearedPayload);
          game._persistProgress();
          game._crashIO.clear(); // D-03（提案 §3）：过关即删，避免残局覆盖下次启动
          // 结算面板开：`ux-spec §4` 要求 LEVEL_CLEAR **等按钮**（下一关 / 去冲刺）。
          game._clearStarsAnnounced = 0;
          // 裁定 1（T-128）+ [WXG-T-1164]：面板**延迟 `CLEAR_PANEL_DELAY_MS`（= `IRON_FINALE_MS`）开**
          // —— 3 段式烫熨演出先行放完再落遮罩。D1 不再直开面板：走 400ms 退化窗
          //（静态暖光晕 + 均匀去缝，随时可点击跳过 ⇒ 无「空等」惩罚）。
          // 进相当帧清选区/锚 ⇒ Focus Dim 与状态环即刻消隐（段1 判据，ux-spec §5）。
          game._tray.deselectAll();
          game._boardSelected = null;
          game._fx.startWave();
          game._clearPanelPending = true;
        },
        onUpdate: (game, dt) => {
          game._stepLevelClear(dt);
        },
      })
      .addState('game-over', {
        onEnter: (game) => {
          game._failConfirming = false;
          // `[WXG-T-1190]` 每日超时独占分支（spec §3.4）：只播 `sfx_timeup` + warning 触觉，
          // ⛔ `level:failed`（LV-04 截尾样本零污染）、不清崩溃快照（普通关残局归普通关）。
          if (game._mode === 'daily') {
            game._sfx(AUDIO_CLIP_TIMEUP);
            game._emit('haptic:trigger', { kind: 'warning' });
            return;
          }
          const levelId = game._mode === 'sprint' ? 'sprint' : levelIdOf(game._levels[game._levelIndex]!);
          // §3.5 v2.23（从容一局连败记账，WXG-T-1270）：仅普通模式、非回放沙箱；同关递增、异关重置。
          // `currentKey` = `levelIdOf`（关表稳定身份，与 `_levelKeys` 镜像同源；纯内存不入存档）。
          if (game._mode === 'normal' && !game._replaySandbox) {
            if (game._failStreakLevelKey === levelId) game._failStreakCount += 1;
            else {
              game._failStreakLevelKey = levelId;
              game._failStreakCount = 1;
            }
          }
          // `[WXG-T-1180]` 失败 = 截尾样本（校准要用）；sprint 无常规关表 ⇒ timeTotal 回 0。
          game._emit('level:failed', {
            levelId,
            elapsedMs: game.elapsedPlayingMs,
            taps: game.tapsThisLevel,
            actions: game.actionsThisLevel,
            timeTotal: game._levels[game._levelIndex]?.time ?? 0,
          });
          // `[WXG-T-1349 · spec §3.5]` 失败归因埋点（与 `level:failed` 同 choke point）：
          // 现行唯一转相入口 = 计时归零 ⇒ `timeout`（弃局/回菜单腿不走本态，不入本漏斗）。
          // 字段均扁平基元，经 `AnalyticsFeature` 透传 `AnalyticsPort`。
          game._emit('level_fail_reason', {
            reason: 'timeout',
            mode: game._mode,
            levelId,
            remainingUnplaced: game._unplacedTotal(),
            trayHolding: game._tray.holdingCount,
            trayFull: game._tray.freeCount === 0,
          });
          if (game._mode === 'sprint') {
            game._recordSprintEnd(); // 先结算（NEW BEST 与写盘），再开面板（§8-11 的显示依据）
            game._sprintSettle.open();
          }
          // `[WXG-T-1222]` 包 3：普通局失败 ⇒ fail 弹窗 Q 弹时钟起跳（daily 早退无弹窗；
          // `reduceMotion` ⇒ 时长 0 直通，见 `_openFailModal`）。
          if (game._mode === 'normal') game._openFailModal();
          game._crashIO.clear(); // D-03（提案 §3）：失败即删
          // [WXG-T-1171 · AV-05] 失败面板抽屉音退出播放（面板/结算流程逐字不动）。
        },
      })
      .addState('finish', {
        onEnter: (game) => {
          game._failConfirming = false;
          game._failModal.reset();
          game._finishRowsAnnounced = 0;
          // [WXG-T-1164] 离开 `level-clear` 即弃烫熨通道（含 `ironFused` 定型位）⇒
          // 通关画面盘底回到常规态（金样 finish 帧零漂移；旧契约波浪在此早已归零）。
          game._fx.cancelWave();
          game._finishPanel.open();
          // [WXG-T-1171 · AV-05] 通关画面抽屉音退出播放（逐关星"叮"在 `_stepFinish` 照常）。
        },
        onUpdate: (game, dt) => {
          game._stepFinish(dt);
        },
      });

    return machine;
  }
  // #endregion

  // #region boot-setup 启动订阅与关卡装配
  /**
   * BOOT routing (S1 §8-1, no menu): first launch → level 1; otherwise resume
   * the **last-played pointer** (already resolved to a 0-based index at the save
   * boundary). Invalid level data keeps the game in BOOT forever.
   */
  private _boot(): void {
    if (this._bootErrors.length > 0) {
      console.warn(`[beads] level validation failed — refusing PLAYING:\n  ${this._bootErrors.join('\n  ')}`);
      return;
    }
    const save = this._save;
    const target = save ? bootLevel(save.data, this._lastPlayedIndex) : 1;

    this._levelIndex = Math.max(0, Math.min(target - 1, this._levels.length - 1));
    this._setupLevel(this._levelIndex);

    // GAP-03 首屏引导（ux-spec §6.3）+ **BD-32（T-097）**：判定改显式 `onboarded`
    // 标记 —— `runs` 每次 BOOT 自增，作真源会在「首玩落子前杀进程」时永久失引导
    // （BOOT#1 runs 0→1 落盘 ⇒ BOOT#2 判老玩家）。v2 存量档的迁移在
    // `normalizeBeadsSave`（runs>0 一次性判 true），此处只信字段。
    this._onboardDone = save ? save.data.onboarded : true;

    if (save) {
      save.patch({ runs: save.data.runs + 1 });
      save.save();
    }

    // D-03（提案 §4）：校验通过的崩溃档优先——装配局内态并**停在 PAUSED**。
    // 校验失败/缺失 → `read()` 已清掉坏档，走常规新局 PLAYING。
    if (this._crashIO.restore()) return;

    this._machine.reset('playing');
  }

  /** Event subscription assembly — the only place that touches the bus (§5). */
  private _subscribe(): void {
    const services = this._services;
    if (!services) return;
    const bus = services.events;

    this._unsubs.push(
      // Architecture §2 note ①: the needed-colour projection consumes placed
      // beads — a data flow piggybacking on the notification, no S3→S4 call.
      bus.on('bead:placed', (payload) => {
        // `[T-Fix-03 · spec §3.4/§3.5]` 单色齐备烫环与落子同坐标（`bead:placed` 是全库唯一
        // 「由缺变齐」的边 ⇒ 齐色那一帧的触发珠即代表格），供 Wave 1-B 只读消费。
        const p = payload as { colorIdx: number; row: number; col: number };
        this._tray.consumeNeeded(p.colorIdx);
        this._maybeColorCue(p.colorIdx, p.row, p.col);
      }),
      // Cross-mode injection defence (score-combo §6): level:cleared is a
      // normal-mode-only event; hearing it during sprint means someone
      // injected it — ignore + warn (the state machine never acts on it).
      bus.on('level:cleared', () => {
        if (this._mode === 'sprint') {
          console.warn('[beads] level:cleared received in sprint mode — ignored (cross-mode defence)');
        }
      }),
    );

    const ad = services.rewardedAd;
    this._unsubs.push(
      ad.onRewarded(() => this._onAdRewarded()),
      ad.onClose((event) => {
        // A05-20：未看完（`reason !== 'completed'`）⇒ 温和否定音，受**同一** 0.5s
        // 限流（连点主钮不产生 >2 次/秒）。已发奖路径上 `_watchingAd` 已先被
        // `onRewarded` 清掉 ⇒ 不会与 `sfx_revive_ok` 同时发。
        if (this._watchingAd && event?.reason !== 'completed') this._sfx(AUDIO_CLIP_REJECT);
        this._watchingAd = false;
      }),
      ad.onError(() => {
        this._onAdError();
      }),
    );

    // ── 音频派发（WXG-T-096 / BD-05）：整块迁至 `effects-dispatch.ts::attachAudioCues`
    // （T5 效果派发协作模块）。注册序、clip 映射、限流口径与 tray:full 死路径注释逐条随迁；
    // 返回的 unsub 并入 `_unsubs`，`dispose()` 统一解绑。调用点仍在数据投影订阅之后
    // ⇒「同一 bead:placed 上投影先于发声」的既有先后不变。
    this._unsubs.push(
      // [WXG-T-1166 · TODO-AV-03] 第四参 = 普通模式门：`combo:break(timeout)` 音效静默。
      // [WXG-T-1167 · TODO-AV-04] 第五参 = 实时材质门：物理接触双音按 `beadStyle` 调制。
      // [WXG-T-1189] 门口径改 `!== 'sprint'` ⇒ 禅意局保留普通关 ASMR 五声音阶与材质触觉。
      ...attachAudioCues(
        bus,
        (clipId, opts) => this._sfx(clipId, opts),
        () => this._fx.groupLanding,
        () => this._mode !== 'sprint',
        () => this.activeBeadStyle, // [WXG-T-1191] 试用面生效时 ASMR 材质随体验态（无试用 ⇒ 恒等旧值）
      ),
    );
  }

  /** Load a normal level: fresh grid/tray/rhythm/timer (S5 §2.4 reset list). */
  /**
   * S6 复位（§3.5 整关重置第 5 项 + §2.5）：三计数回 `POWERUP_FREE_USES`、镜像
   * 随托盘一并清空、容量回基线，并丢掉超限占位提示。
   */
  private _resetPowerups(): void {
    this._powerups.reset();
    // `[WXG-T-1356 · spec §2.4-2]` 换关 / 重试 / 冲刺换 stage 一律清沙漏与演出冻结 5 态
    // （共享重建入口复位，同 `PowerupSystem.reset` 判例；⛔ 不进 `_hourglassSlotEnabled` 账号门）。
    this._freezeRemainingSec = 0;
    this._freezeTotalSec = 0;
    this._freezeThawWarned = false;
    this._castFreezeRemainingSec = 0;
    this._castFreezeCountThisLevel = 0;
    this._clearHint();
    this._pendingBuy = null; // 换关 / 重试 / 新局一律关掉购买确认（ux-spec §3.7 闸门）
    this._buyConfirmModal.reset(); // `[WXG-T-1222]` 包 3：Q 弹时钟随关窗硬复位
  }

  private _setupLevel(index: number): void {
    const level = this._levels[index];
    if (!level) throw new Error(`Beads: no level at index ${index}`);
    // §3.5 v2.23（从容一局，WXG-T-1270）：装配即普通局（从容覆写只发生在 `retryLevel(useCalm)` 腿）；
    // 连败记账随换关清零、同关重试保留（key 真源 = `levelIdOf`，与 `game-over` 记账同源）。
    this._calmMode = false;
    if (levelIdOf(level) !== this._failStreakLevelKey) {
      this._failStreakLevelKey = '';
      this._failStreakCount = 0;
    }
    // [WXG-T-1201 · v2.20] 场景 BGM 调度（bgm-remake spec §2 v0.3，`bgmClipForTier` 冻结映射）：
    // 普通关 = 按结构难度 tier 切曲（boss 关强制曲3）；禅意 = 曲2 温和垫底；每日 = 同 tier 口径。
    // 同 clip 零作用（幂等不跳针 A05-22）；无 services（Node 单测/harness 合成档）只记不播。
    this._settings.switchBgm(
      this._mode === 'zen'
        ? AUDIO_CLIP_BGM_EASY
        : isBossLevelId(this._levelIndex + 1)
          ? AUDIO_CLIP_BGM_HARD
          : bgmClipForTier(difficultyOf(level).tier),
    );
    this._finishEndIndex = -1; // 装配新关 ⇒ 总览口径退回全表，直到下次章末结算
    this._input.resetTapCount(); // 换关/重试/新局共用复位点（同 F3 甲裁「装配即复位」）
    this._resetPlaceCombo(); // [WXG-T-434] 换关/重试/新局 ⇒ 归位连击清零（不跨局携带）
    this._clearArtisanOrderTitle = ''; // [WXG-T-1231] 换关/重试 ⇒ 匠人订单结算态随局复位
    this._clearArtisanOrderFirst = false;
    this._clearApprenticeUnlockLine = ''; // [WXG-T-1360] 渐进结算扩展随局复位
    this._clearNextTeaserLine = '';
    this._clearSkinsShortcutVisible = false;
    this._clearPostcardShareVisible = false;
    this._resetIdleHint(); // [WXG-T-1173] 换关/重试/新局 ⇒ 闲置提示全清（复位点同上）
    this._resetSelectedIdle(true); // [T-Fix-02 · spec §3.6] 换关 ⇒ 选中停顿态连键一并清
    this._locateCooldownMs = 0; // [WXG-T-1206] 换关/重试 ⇒ 寻珠冷却归零
    this._urgentVisual = false; // [WXG-T-1349] 换关/重试 ⇒ 告急视觉闩锁归零
    this._settings.setBgmDuck(false); // [T-Fix-02] 同曲早退的换关/重试也须恢复 BGM 常态音量
    // `[WXG-T-1349 · spec §3.1]` 换关按当前模式重解析修饰器（`_mode` 在本函数所有调用点
    // 之前已置好）；`定心印` 开局腿随局重算（未注入印记档 = `-1` 关闭）。
    // `[WXG-T-1358 · T-Fix-01]` 已注入学徒档须按当前模式重算 A′ 有效阶位（跨模式切回普通关
    // 不得沿用旧 `_flowRaw` 丢失 `rank + 1` 预览）。
    if (this._hasApprenticeFlow) this._refreshApprenticeFlow();
    else this.setFlowModifiers(this._flowRaw);
    this._openingHintMs = this._flowModifiers.openingHintDelayMs ?? -1;
    // `[WXG-T-1351]` 新局复位确定性运行钟 / 有效操作与任意提示时间戳 / 局内引导门。
    this._runClockMs = 0;
    this._lastValidActionMs = 0;
    this._lastAnyHintMs = Number.NEGATIVE_INFINITY;
    this._inRunGuideGate.resetRun(0);
    this._actionsPlaying = 0;
    this._playingMs = 0; // EP15-S3：录像时间轴随新局归零
    this._assist = 'off'; // EP15-S2：托管不跨局（通关 / 失败 / 重试都归位）
    this._grid = new BeadGrid(level.pattern);
    // `[WXG-T-1359 · spec §2.4]` 新局首次进入 ≥30×30 大盘 ⇒ 双指缩放/拖动首次引导。
    if (this._grid.rows >= 30 || this._grid.cols >= 30) {
      this._tryShowInRunGuide('large_board_zoom');
    }
    // v2.0 BOOT 装配（levels-spec v1.2 §2.1 / v1.3 §2.2，WXG-T-139 装配器）：
    // 初盘真源二选一——`level.misplaced`（全错位初盘，直读）优先，否则 `swaps`
    // 两两交换。装配发生在玩法状态机接管之前（bead-grid §2.1），绕过 retrieve/place
    // 边合法；重试经本函数重装配 = 恢复初始错位（timer-gameover v1.3 重置清单）。
    // 合法性已由 BOOT validateBeadsLevel 静态校验。
    if (!this._noBootAssembly) {
      applyMisplacedToGrid(this._grid, level.pattern, level.swaps, level.misplaced);
    }
    // WXG-T-172 · F3 甲裁：本行 = 复位点①（换关 / 新局 / 重试 / 跳关共用）。复位档 =
    // fit 初始（[WXG-T-262] 小盘 fit > 1 = 整盘放大档，旧「与恒等逐位相同」口径已推翻）；
    // 回菜单 / 后台隐藏当帧不复位，由下次装配复位（ADR-0015 §3.4）。
    this._board.resetForAssembly();
    this._input.cancelPress(); // 抬起提交门不得跨装配存活（在途按压到新盘上会指向不存在的控件）
    this._layout = gridLayoutFor(this._grid.cols, this._grid.rows, this._board.camera);
    this._lastLayoutZoom = this._board.camera.zoom;
    // ADR-0017 甲案：布局变（= 珠屏幕径变）即重算 LOD 档，带滞回（阈值附近不跳变闪烁）。
    this._beadLod = nextBeadLod(this._layout.cell, this._beadLod);
    this._boardSelected = null; // 换关 ⇒ 旧 board 锚指向的格已不存在
    this._cancelSmartSelect(); // [WXG-T-1151 · spec §3.4] 换关 / 重试 ⇒ 作废挂起软切入
    this._solverFx = null; // 换关 / 重试 ⇒ 作废在途的 G2′ 队列
    this._fx.resetForLevel();
    // `[WXG-T-1359 · spec §2.4/§3.1]` 学徒阶（rank >= 1）普通关新局 ⇒ 武装 1.5s 开局轻飘暖木小标。
    // `[WXG-T-1362 · spec §2.3-3]` 灵光激活普通关同样武装（灵光文案优先于学徒阶文案）。
    if (this._mode === 'normal' && (this._apprenticeRank >= 1 || this._flowAuraArmed)) {
      this._fx.armOpeningTag(this._openingTagText());
    }
    this._tray.reset();
    this._resetPowerups();
    this._tray.initNeeded(this._grid.neededColorCounts());
    this._spawner.reset();
    this._spawner.interval = 4.0; // ⛔ 死路径缺省（供料关停，关卡字段已删）
    this._spawner.setDecoys(decoyColorIndices(level));
    // §3.7 v1.78 三档时钟：关卡 `time` = **1★ 档时钟**；本局档 = 本关历史最高 +1（封顶 3★，
    // 单条件闸门 R5），时钟按档缩放。**必须在写 `_starsByLevel` 之前算**（否则刚通的星会当场推高本局档）。
    // `[WXG-T-1190]` 每日局公平时钟：全员恒 1★ 档（`1.00× level.time`），⛔ 不吃主线星级。
    this._tierThisLevel = this._mode === 'daily' ? 1 : nextTierFor(this._starsByLevel[index] ?? 0);
    const baseSec = tierSecondsFor(level.time, this._tierThisLevel, level.starTierK);
    const debugAllowed = this._services?.env?.debugAllowed ?? true;
    const clockSec = debugAllowed && this._debugPlaytest ? Math.max(300, baseSec * 5) : baseSec;
    this._timer.reset(clockSec);
    this._clockArmed = this._armClockOnStart;
    this._sprint.reset();
    this._stageIndex = 0;
    this._starJudgeBonusSec = 0;
    this._isNewBest = false;
    // [WXG-T-1153 · TODO-FLOW-06] 自主退场计数随开/切关复位（引导只数**本关**归位）。
    this._onboardPlacedGroups = 0;
    this._onboardPlacedBeads = 0;
    this._clearReviveBookkeeping();
    // `[WXG-T-1191]` 试用入局臂（spec §3.4.1）：进普通关且有试用面 ⇒ 标记「本局已进 playing」，
    // 之后离局腿才据此回退（菜单看完试用尚未进局 ⇒ 不受离局误清）。zen/daily/sprint 不激活。
    this._trialArmedInRun = this._mode === 'normal' && this._trialBeadStyle !== null;
    // EP15-S3 影子上下文（DEC-2-6）：仅内存镜像，⛔ 写档 / ⛔ 影响真实账号星账。
    if (this._replaySandbox && this._replayRevived) this._reviveCount = 1;
    // [T-244 二十二批] 装配即算守恒基准并体检一次（图案每色目标 vs 初盘每色实数）。
    // `noAssemble` 夹具盘故意不装配（全盘 empty）⇒ 只算基准不体检，避免假红。
    this._conservation.resetBaseline(!this._noBootAssembly);
  }

  /** Fresh sprint run: stage 0 + full countdown. */
  private _setupSprintRun(): void {
    this._calmMode = false; // §3.5 v2.23：冲刺恒非从容局（`startSprintRun` / 冲刺重开共用复位点）
    this._resetPlaceCombo(); // `[WXG-T-1230]` 开冲刺 = 离普通局 ⇒ 归位连击与峰值一并清零（`_startSprintRun` / 冲刺重开共用复位点，防跨模式残留）
    this._clearArtisanOrderTitle = ''; // [WXG-T-1231] 开冲刺 = 离普通局 ⇒ 匠人订单结算态一并清零
    this._clearArtisanOrderFirst = false;
    this._clearApprenticeUnlockLine = '';
    this._clearNextTeaserLine = '';
    this._clearSkinsShortcutVisible = false;
    this._clearPostcardShareVisible = false;
    // `[T-Fix-01 · spec §3.1 / §6 I-1]` 开冲刺 = 离普通局 ⇒ 心流修饰器按 `sprint` 重解析
    // （`FLOW_MODE_POLICY` 恒 `TIER0`），⛔ 继承普通关个人满配（寻珠/定心印/加速闲置）；
    // 告急闩锁、BGM 退让、寻珠冷却、闲置与选中停顿一并随局复位（复位点与 `_setupLevel` 同式）。
    this._urgentVisual = false;
    this._locateCooldownMs = 0;
    this._resetIdleHint();
    this._resetSelectedIdle(true);
    if (this._hasApprenticeFlow) this._refreshApprenticeFlow();
    else this.setFlowModifiers(this._flowRaw);
    this._openingHintMs = this._flowModifiers.openingHintDelayMs ?? -1;
    // `[WXG-T-1351]` 新局复位确定性运行钟 / 有效操作与任意提示时间戳 / 局内引导门。
    this._runClockMs = 0;
    this._lastValidActionMs = 0;
    this._lastAnyHintMs = Number.NEGATIVE_INFINITY;
    this._inRunGuideGate.resetRun(0);
    this._sprint.reset();
    this._settings.switchBgm(AUDIO_CLIP_BGM_HARD); // [WXG-T-1201 · v2.20] 冲刺 = 曲3 凝神推进（spec §2）
    this._settings.setBgmDuck(false); // [T-Fix-02] 曲未变（重开同一冲刺曲）时恢复常态音量；已变曲 = 幂等早退
    this._sprintCap = this.tuning.sprintTime;
    this._starJudgeBonusSec = 0;
    this._isNewBest = false;
    this._loadStage(0);
    this._timer.reset(this._sprintCap);
    this._clockArmed = this._armClockOnStart;
    this._clearReviveBookkeeping();
    this._emit('sprint:stage', { stageIndex: 0, nextParams: stageParamsFor(0) });
  }

  /** Load sprint stage `n`: pool pattern + C6 params (streak untouched, C8). */
  private _loadStage(n: number): void {
    this._input.resetTapCount(); // 冲刺换 stage = 换关语义 ⇒ 计量同步归零
    this._actionsPlaying = 0;
    const { pattern } = buildStagePattern(n);
    this._grid = new BeadGrid(pattern);
    // WXG-T-172 · F3 甲裁：本行 = 复位点②（冲刺换 stage）。与 _setupLevel 那处合计 2 点，
    // 不变式 = 装配即复位；fit 按新棋盘尺寸重算（ADR-0015 §3.4）。
    this._board.resetForAssembly();
    this._input.cancelPress(); // 抬起提交门不得跨装配存活（在途按压到新盘上会指向不存在的控件）
    this._layout = gridLayoutFor(this._grid.cols, this._grid.rows, this._board.camera);
    this._lastLayoutZoom = this._board.camera.zoom;
    // ADR-0017 甲案：布局变（= 珠屏幕径变）即重算 LOD 档，带滞回（阈值附近不跳变闪烁）。
    this._beadLod = nextBeadLod(this._layout.cell, this._beadLod);
    this._boardSelected = null; // 换 stage ⇒ 旧 board 锚指向的格已不存在
    this._tray.reset();
    this._resetPowerups(); // 冲刺换 stage = 换关语义，三计数一并复位（§2.5）
    this._tray.initNeeded(this._grid.neededColorCounts());
    this._spawner.reset();
    this._spawner.interval = stageParamsFor(n).interval;
    this._spawner.setDecoys([]);
    this._stageIndex = n;
    // [T-244 二十二批] 换 stage ⇒ 棋盘已换且故意是空盘 ⇒ 只重算基准，不体检。
    this._conservation.resetBaseline(false);
    // `[WXG-T-1154 · P0-3/P0-4]` 冲刺换 stage = 换关语义 ⇒ 清在途飞行/触底拍/音阶窗，
    // 上一关残留飞行不得渗进新关（与 `_setupLevel` 那处合计 2 点，复位点判例同 F3 甲）。
    this._fx.resetForLevel();
  }

  /**
   * **[WXG-T-1286 · spec §3.3 / WXG-T-1317 计数改造] 归位连击动作拍：
   * 一批有效落子（含托盘批量落子与盘内直填）= `+placedCount`（逐颗正确归位珠计数，不再按批 `+1`）。**
   *
   * 第 0 帧只**判定动作拍类型**并写入待点火队列（或无飞行退化时当帧点火），
   * 连击特效 / 工艺飘字 / `combo:up` 严格在**末珠真实触底帧**同步点火（K-052：触底时刻属玩法时序）。
   * 纯感官：⛔ 不算分、不乘倍率、⛔ 不上 HUD（`combo:up.multiplier` 恒发 1，D6）；
   * 峰值 `_maxPlaceCombo` 第 0 帧即得真实值（`level:cleared` / `clearMaxCombo` / 崩溃快照直读）。
   * 仅普通模式（冲刺按颗计分零改动，走 `_sprint.onPlaced()` 原腿）。
   */
  private _armPlaceActionBeat(
    row: number,
    col: number,
    batchId: number,
    pushedFlight: boolean,
    placedCount: number,
    isDirectFill: boolean,
  ): void {
    if (this._mode !== 'normal') return;
    const nextStreak = this._placeStreak + Math.max(0, placedCount);
    const tier = flowComboTierForStreak(nextStreak);
    // `[WXG-T-1359 · spec §2.4]` 单局连击首次达到 Lv2（streak >= 32）⇒ 心流首次引导。
    if (tier >= 2 && this._placeTier < 2) this._tryShowInRunGuide('flow_combo_lv2');
    const windowS = flowComboWindowForTier(tier);
    this._placeStreak = nextStreak;
    this._placeWindow = windowS;
    this._placeWindowMax = windowS;
    this._retrieveExtendedSincePlace = false;
    // `[WXG-T-1230]` 峰值只增不减（断连 / 清 streak 都不动它，见 `_breakPlaceCombo`）。
    if (this._placeStreak > this._maxPlaceCombo) this._maxPlaceCombo = this._placeStreak;
    // `[WXG-T-1291 · spec §3.4]` 心流落珠分累计（直填 ×1.2 精准加成）。
    const beatPoints = computeFlowBeatPoints(placedCount, tier, isDirectFill);
    this._runFlowScore += beatPoints;
    // `[WXG-T-1291 · spec §3.4 / WXG-T-1317 计数与判星口径]` 仅高阶奖励时间：
    // Lv3 首达 +4s / Lv4 首达 +6s / Lv4 后每 +15 颗里程碑 +3s（每关封顶 6 次）；
    // 按 D-4 累计实际到账（普通 + Boss 关同口径补偿判星）；清色奖秒已删除。
    let bonusSec = 0;
    if (tier === 3 && (this._comboBonusTimeGivenMask & 1) === 0) {
      this._comboBonusTimeGivenMask |= 1;
      bonusSec += FLOW_COMBO_BONUS_SEC_LV3;
    }
    if (tier === 4 && (this._comboBonusTimeGivenMask & 2) === 0) {
      this._comboBonusTimeGivenMask |= 2;
      bonusSec += FLOW_COMBO_BONUS_SEC_LV4;
    }
    if (
      nextStreak > FLOW_COMBO_TIERS[3]! &&
      (nextStreak - FLOW_COMBO_TIERS[3]!) % FLOW_COMBO_MILESTONE_STEP === 0 &&
      this._comboBonusMilestoneCount < 6
    ) {
      this._comboBonusMilestoneCount += 1;
      bonusSec += FLOW_COMBO_MILESTONE_BONUS_SEC;
    }
    if (bonusSec > 0) {
      const before = this._timer.remaining;
      const after = this._timer.addTime(bonusSec, this._timer.total);
      // `[WXG-T-1315]` 结算汇总只认实际到账；`[WXG-T-1317]` D-4 判星补偿同样只认实际到账。
      this._comboBonusSec += after - before;
      this._starJudgeBonusSec += after - before;
    }
    // 判定动作拍类型（Q1=A）：升档 > 四阶后每 +5 拍里程碑 > 高档续连脉冲 > Lv1 仅飘字 > streak 1/2 不入队。
    let kind = 0;
    if (tier > this._placeTier) {
      this._placeTier = tier;
      kind = 1; // tierUp
    } else if (
      nextStreak > FLOW_COMBO_TIERS[3]! &&
      (nextStreak - FLOW_COMBO_TIERS[3]!) % FLOW_COMBO_MILESTONE_STEP === 0
    ) {
      kind = 2; // milestone（每 Lv4 后 +5 拍）
    } else if (tier >= 2) {
      kind = 3; // pulse（Lv2..Lv4 续连微光 + 飘字，不重发 combo:up）
    } else if (tier === 1) {
      kind = 4; // toastOnly（如 `×3` 仅弹飘字）
    }
    if (kind <= 0 || this._machine.current !== 'playing') return;
    if (pushedFlight) {
      // 写入待点火队列（末珠触底帧引爆）：空槽优先；满槽（理论上单帧多批并发才可能）
      // 覆写 0 号槽（保守最旧，K-249 判例同型）。
      let slot = this._pendingCombos[0]!;
      for (let i = 0; i < this._pendingCombos.length; i++) {
        const s = this._pendingCombos[i]!;
        if (!s.active) {
          slot = s;
          break;
        }
      }
      slot.active = true;
      slot.batchId = batchId;
      slot.streak = this._placeStreak;
      slot.tier = tier;
      slot.kind = kind;
      slot.row = row;
      slot.col = col;
      slot.beatPoints = beatPoints;
      slot.bonusSec = bonusSec;
    } else {
      // 池满退化无飞行（`pushedFlight === false`）⇒ 当帧立即点火。
      this._fireComboBeat(kind, this._placeStreak, tier, row, col, beatPoints, bonusSec);
    }
  }

  /**
   * **[WXG-T-1286 · spec §3.3] 触底帧点火**（`onPlaceBatchLanded` / 无飞行退化共调）：
   * 必调工艺飘字（`[WXG-T-1291]` 带本拍跳分）；tierUp / milestone 加四档 VFX + 同帧防重的
   * `combo:up`；pulse 只弹微脉冲；`[WXG-T-1291]` 高阶加时同帧飞钟 + `timer:bonus`。
   */
  private _fireComboBeat(
    kind: number,
    streak: number,
    tier: number,
    row: number,
    col: number,
    beatPoints: number,
    bonusSec: number,
  ): void {
    this._fx.armComboToast(streak, tier, row, col, beatPoints);
    if (kind === 1 || kind === 2) {
      const spec = comboVfxSpec(tier);
      if (spec) this._fx.armCombo(spec, row, col);
      // 同帧只响一次（`_placeUpFrame` 判例沿用：A05-18 同帧音频预算）。
      if (this._placeUpFrame !== this._frameSeq) {
        this._placeUpFrame = this._frameSeq;
        this._emit('combo:up', { streak, multiplier: 1, tier });
      }
    } else if (kind === 3) {
      this._fx.armComboPulse(tier, row, col);
    }
    // kind === 4：仅飘字（toastOnly）。
    if (bonusSec > 0) {
      this._fx.armTimeBonusFly(bonusSec, 1, row, col);
      this._emit('timer:bonus', {
        seconds: bonusSec,
        reason: 'combo-bonus',
        colorIdx: 0,
        remaining: Math.ceil(this._timer.remaining - 1e-9),
      });
    }
  }

  /**
   * **[WXG-T-1286 · spec §3.3] 末珠真实触底帧引爆**（`FeedbackFxHost.onPlaceBatchLanded`）：
   * 按 `batchId` 配对取出待点火槽并作废；非 `playing`（过关 / 失败 / 换关同帧竞态）直接丢弃
   * ⛔ 不补发过时连击。
   */
  private _onPlaceBatchLanded(batchId: number, row: number, col: number): void {
    for (let i = 0; i < this._pendingCombos.length; i++) {
      const slot = this._pendingCombos[i]!;
      if (!slot.active || slot.batchId !== batchId) continue;
      slot.active = false;
      if (this._machine.current !== 'playing') continue;
      this._fireComboBeat(slot.kind, slot.streak, slot.tier, row, col, slot.beatPoints, slot.bonusSec);
    }
  }

  /**
   * **[WXG-T-434] 归位连击断连**：`wrong` = 错色落子 / `timeout` = 超窗。
   * 无活跃 streak ⇒ 零动作零事件（与冲刺 `SprintTracker._break` 同门）。
   */
  private _breakPlaceCombo(reason: 'wrong' | 'timeout'): void {
    const live = this._placeStreak > 0;
    this._placeStreak = 0;
    this._placeWindow = 0;
    this._placeWindowMax = 0;
    this._retrieveExtendedSincePlace = false;
    this._placeTier = 0;
    // [WXG-T-1286 · spec §3.3] 断连 ⇒ 待点火队列全槽作废（绝不迟发过时连击）。
    for (let i = 0; i < this._pendingCombos.length; i++) this._pendingCombos[i]!.active = false;
    if (live) this._emit('combo:break', { reason });
  }

  /**
   * **[WXG-T-434] 归位连击清零**（换关 / 重开 / 新局）：⛔ 不发 `combo:break`
   * —— 重开不是「断连」，发事件会让提示音每次换关响一次。
   */
  private _resetPlaceCombo(): void {
    this._placeStreak = 0;
    this._placeWindow = 0;
    this._placeWindowMax = 0;
    this._retrieveExtendedSincePlace = false;
    this._placeTier = 0;
    // [WXG-T-1286 · spec §3.3] 换关 ⇒ 待点火队列全槽作废（旧盘连击不得渗入新盘）。
    for (let i = 0; i < this._pendingCombos.length; i++) this._pendingCombos[i]!.active = false;
    // `[WXG-T-1230]` 峰值属**单局**：换关 / 重开 / 开冲刺整体归零（断连不清，唯此处清）。
    this._maxPlaceCombo = 0;
    // `[WXG-T-1291 · spec §3.4]` 换关/重试清零：局内流分、加时防重账、结算展示态。
    this._runFlowScore = 0;
    this._comboBonusTimeGivenMask = 0;
    this._comboBonusMilestoneCount = 0;
    this._comboBonusSec = 0;
    this._clearIsNewBest = false;
    this._clearScorePrevBest = 0;
    this._clearDifficultyMul = 1;
    this._clearPanelAgeMs = 0;
  }
  // #endregion

  // #region step-loops-hints 逐帧推进与提示
  /** One PLAYING frame: combo window → countdown (input is read in `update()`). The feed segment is dead (v2.0). */
  private _stepPlaying(dt: number): void {
    // 输入段已在 `update()` 头部落下（相位无关，WXG-T-100 / BD-34）。此守卫保留
    // 原语义——「读输入后若已离开 PLAYING（放置/阶段完成可在输入段内切相位：
    // cleared-priority / C8 stage-first）⇒ 本帧不再跑供料 / 连击窗 / 倒计时」。
    // 上提后该语义由**调用点**结构性地保证：`InputRouter.readFrame()` 若切走相位，
    // `machine.update()` 会直接派发新相位的 `onUpdate` ⇒ 本函数根本不会被调用。
    // 保留显式守卫作为该语义的锚点，并防未来新增调用点（如直接从别处驱动）时静默破约。
    if (this._machine.current !== 'playing') return;

    // EP15-S3：有效对局时间轴（不含暂停 / 后台）。录像 `step` 的唯一时基；
    // 命令在输入段（本函数之前）落 stamp ⇒ 与重演「注事件 → 步进」同序。
    this._playingMs += Math.max(0, dt) * 1000;

    // `[WXG-T-1356 · spec §2.4-2]` 冻结腿（标量零分配）：I-3 沙漏冻结从主钟占秒
    // 并累加 `_freezeTotalSec`（保命不判负；结算双补偿真源 = Σ 占秒，逐帧拆分保
    // 同真实总耗时局输入恒等）；I-5 演出短冻结只停连击衰减与倒计时显示
    //（⛔ 不停主钟、⛔ 不进 `_freezeTotalSec` ⇒ 无需判星补偿）。
    const stepDt = Math.max(0, dt);
    let clockDt = stepDt;
    // `[WXG-T-1356 · T-Fix-02]` 冻结腿与主钟腿同闸 `_clockArmed`（首次有效操作前不推进
    // 时钟，WXG-T-1081）：未起跑时发沙漏 ⇒ ⛔ 提前空耗并白记 `_freezeTotalSec`。
    if (this._clockArmed && this._freezeRemainingSec > 0) {
      const held = Math.min(stepDt, this._freezeRemainingSec);
      this._freezeRemainingSec -= held;
      this._freezeTotalSec += held;
      clockDt -= held;
      if (this._freezeRemainingSec <= HOURGLASS_THAW_WARN_S && !this._freezeThawWarned) {
        this._freezeThawWarned = true;
        this._emit('hourglass:thaw-warn', { remainingSec: this._freezeRemainingSec });
      }
    }
    let comboDt = stepDt;
    if (this._castFreezeRemainingSec > 0) {
      const castHeld = Math.min(stepDt, this._castFreezeRemainingSec);
      this._castFreezeRemainingSec -= castHeld;
      comboDt = stepDt - castHeld;
    }

    // Combo window (sprint only): placement already reset the window this
    // frame, so a same-frame placement never times out (score-combo §6).
    if (this._mode === 'sprint') {
      const broke = this._sprint.windowTick(comboDt);
      if (broke) this._emit('combo:break', { reason: broke });
    } else if (this._placeStreak > 0) {
      // [WXG-T-434] 归位连击窗口（普通模式）：同 `COMBO_WINDOW_S`、同「同帧落子先重置窗口」
      // 判例 ⇒ 同帧落子永不会被本帧 tick 判超时。超窗 = `timeout` 断连。
      this._placeWindow = Math.max(0, this._placeWindow - comboDt);
      if (this._placeWindow <= 0) this._breakPlaceCombo('timeout');
    }

    // `[WXG-T-1173]` 闲置选珠提示时钟（spec §3.2）：只在无选中且无冻结源时累加。
    this._stepIdleHint(dt);

    // `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 寻珠钮冷却步进（仅 playing 递减；ms 标量零分配）。
    if (this._locateCooldownMs > 0) {
      this._locateCooldownMs = Math.max(0, this._locateCooldownMs - Math.max(0, dt) * 1000);
    }

    // `[WXG-T-1349 · spec §3.4]` 告急视觉迟滞防抖（仅 playing；阈值 = clamp(round(total*0.10),
    // 10, 20)：进入 `remaining <= T_vis`、退出 `remaining > T_vis + 2` ⇒ 加时跳档不闪烁）。
    // 标量比较零分配；BGM 退让/收官音阶联动腿归 SubTask 3.2。
    if (this._machine.current === 'playing') {
      if (this._mode === 'zen') {
        // `[T-Fix-02 · spec §3.4/§3.5]` 禅意局无倒计时（永不误入告急档）⇒ 闩锁与 BGM 退让恒关，
        // ⛔ 读 `_timer.remaining` 进迟滞判据（会污染 `hint_triggered.urgent`）。
        this._urgentVisual = false;
        this._settings.setBgmDuck(false);
      } else {
        const urgentVisT = visualUrgentThresholdSec(this._timer.total);
        if (this._urgentVisual) {
          if (this._timer.remaining > urgentVisT + URGENT_VISUAL_HYSTERESIS_S) this._urgentVisual = false;
        } else if (this._timer.remaining <= urgentVisT) {
          this._urgentVisual = true;
          // `[WXG-T-1359 · spec §2.4]` 首次倒计时告急且持有沙漏库存 ⇒ 沙漏急救引导。
          if (this._hourglassInventoryCount > 0) this._tryShowInRunGuide('urgent_with_hourglass');
        }
        // `[WXG-T-1349 · spec §3.5]` 告急声景联动：`setBgmDuck` 幂等（翻档才重放），
        // 收官音阶 `+1` 档由全盘未归位数幂等标量赋值（非每帧新建）。
        this._settings.setBgmDuck(this._urgentVisual);
        this._fx.setEndgameAudio(this._unplacedTotal());
      }
    }

    // `[WXG-T-1349 · spec §3.6]` S12 `定心印` 开局提示倒计时（`-1` = 未启用/已撤；
    // 首次有效落点腿 `_settleIdleTap` 即撤）。到点轻亮一次可动错位珠，⛔ 不软选抢锚。
    if (this._openingHintMs > 0) {
      this._openingHintMs -= Math.max(0, dt) * 1000;
      if (this._openingHintMs <= 0) {
        this._openingHintMs = -1;
        this._lightMisplaced(2);
      }
    }

    // ⛔ 供料段（v2.0 定时供料关停，WXG-T-136 / 用户 2026-09-16 裁定案 A）：
    // 错位珠是珠子唯一供给，托盘为纯解谜缓冲（tray-spawner v2.0 §2.2 全节作废、
    // core-loop §2.2.2「供料段恒空」）⇒ PLAYING 心跳里本段**恒空**。`tray:spawned`
    // 与 `tray:full` 随之零发射（systems-index v1.22 §4 作废标注）。死路径保留：
    // `Spawner` 类 / `Tray.spawnInto` / `giveTrayBead()` 调试钩子与快照字段不动，
    // 供料复活（需走 tray-spawner §6 变更 + 主理人确认）时恢复本段即可。
    // S6 `noteSpawned` 镜像（§2.4）同步失去主循环喂入口，仅为死路径/快照恢复保留。

    // `[WXG-T-1081]` 首次有效操作前**不推进时钟**（用户令）。未起跑时连 `timer:tick` 都不发，
    // 避免 HUD 出现「秒数在跳但没动棋子」的错觉。
    // `[WXG-T-1189]` 禅意局永不推进倒计时（零 `timer:tick` / `timer:urgent` / 超时失败）。
    if (this._mode !== 'zen' && this._clockArmed) {
      const tick = this._timer.tick(clockDt);
      if (tick.displayTick !== null) this._emit('timer:tick', { remaining: tick.displayTick });
      if (tick.urgent !== null) this._emit('timer:urgent', { remaining: tick.urgent });
      if (tick.expired) {
        this._machine.transition('game-over');
      }
    }
  }

  /**
   * `[WXG-T-1173]` 闲置提示时钟步进（spec §3.2；只在 playing 被调）。
   * 选中（含智能续选）⇒ 全清回本局 `modifiers.idleDelayMs` 档；飞行/扫光/烫熨/首关引导 ⇒ 冻结不归零；
   * 锁存期不再累加；越阈值帧调一次 `pickIdleHints` 并锁存（⛔ 平移不重跑）。
   * `[WXG-T-1205 · spec §3.6]` 选中态新增防卡壳兜底（单次定位脉冲，不推镜头/
   * 不发声）；无选中残局少量错位珠首轮加速。
   * `[WXG-T-1349 · spec §3.1/§3.6]` 三项阈值与残局判据一律改读本局心流修饰器（钳位后生效）；
   * 残局口径统一 = 盘面错位 + 托盘持豆；**废除 20s 退避**（点空只并色避开，不再改档）。
   * `[WXG-T-1319 修订]` 取消两级渐强：默认档到点直接出强档蓝环（α 0.85）。
   */
  private _stepIdleHint(dt: number): void {
    if (this._boardSelected !== null || this._tray.selectedSlot >= 0) {
      // 出现选中：只在有现场时清（稳态帧零开销）。
      if (this._idleHintCount > 0 || this._idleMs > 0 || this._idleAvoidMask !== 0) {
        this._resetIdleHint();
      }
      // [WXG-T-1205 · spec §3.6] 选中键变化 ⇒ 重新计时（换选 / 新锚 / 软预选都算新操作）。
      const traySel = this._tray.selectedSlot >= 0;
      const key = traySel
        ? this._tray.selectedColor
        : (1 << 16) | (this._boardSelected!.row << 8) | this._boardSelected!.col;
      if (key !== this._lastSelectedKey) {
        this._lastSelectedKey = key;
        this._resetSelectedIdle(); // [WXG-T-1349 · spec §3.6] 新操作 ⇒ 错连/盲点计数一并清零
      }
      if (
        this._fx.hasActiveFlights
        || this._fx.isColorWaveActive
        || this._fx.waveActive
        || this._isOnboardingActive()
      ) {
        return; // 冻结：累加器原样保留（同无选中判例），结束后接着加。
      }
      if (this._selectedIdleFired) return; // 单次兜底：脉冲后保持静止，不反复骚扰。
      this._selectedIdleMs += Math.max(0, dt) * 1000;
      if (this._selectedIdleMs < this._flowModifiers.selectedIdleDelayMs) return;
      const color = traySel ? this._tray.selectedColor : this._boardSelected!.color;
      const bandCx = DESIGN_W / 2;
      const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
      if (pickActiveLocateTarget(this._grid, this._tray, color, bandCx, bandCy, this._layout, this._locateScratch)) {
        const t = this._locateScratch;
        // `[WXG-T-1349 · spec §3.4]` 兜底腿 source=2（idle），kind 按目标类型（1=空格 2=挡路豆）。
        // 不推镜头、不发声、不写存档。
        this._armLocateHint(t.row, t.col, color, 2, t.kind === 'empty' ? 1 : 2);
      }
      // 无论是否命中：本轮只尝试一次（无目标时避免逐帧重扫）。
      this._selectedIdleFired = true;
      this._selectedIdleMs = 0;
      return;
    }
    // [WXG-T-1205 · spec §3.6] 选中态离场（成功落子/取回锚清空的第一帧）⇒ 归零。
    if (this._lastSelectedKey !== 0 || this._selectedIdleFired || this._selectedIdleMs > 0) {
      this._resetSelectedIdle(true); // [T-Fix-02] 锚已不在 ⇒ 连键一并清
    }
    if (
      this._fx.hasActiveFlights
      || this._fx.isColorWaveActive
      || this._fx.waveActive
      || this._isOnboardingActive()
    ) {
      return; // 冻结：累加器与锁存组原样保留，结束后接着加。
    }
    if (this._idleHintCount > 0) return; // 锁存期间不再累加，等本轮被点掉。
    this._idleMs += Math.max(0, dt) * 1000;
    // `[WXG-T-1349 · spec §3.6]` 残局加速改读修饰器（默认 6 颗 / 3.5s，0 阶 4 颗 / 8s），
    // 口径 = 盘面错位 + 托盘持豆；废退避后点空不再改档 ⇒ 加速仍生效。
    const mods = this._flowModifiers;
    const unplaced = this._unplacedTotal();
    const need =
      unplaced > 0 && unplaced <= mods.idleEndgameMaxUnplaced
        ? mods.idleEndgameDelayMs
        : this._idleNeedMs;
    if (this._idleMs < need) return;
    // 越过当前间隔帧：调一次并锁存；无可提示组 ⇒ 累加器归零按间隔重试（不逐帧连成组）。
    this._idleHintCount = pickIdleHints(this._grid, this._tray, this._idleAvoidMask, this._idlePicks);
    if (this._idleHintCount > 0) this._lastAnyHintMs = this._runClockMs; // `[WXG-T-1351]` 兜底弹环刷新
    this._idleMs = 0;
  }

  /** `[WXG-T-1173]` 全清（spec §3.2 离开 playing / 出现选中）：环清、累加归零、间隔回本局默认档、避开位图清零。 */
  private _resetIdleHint(): void {
    this._idleHintCount = 0;
    this._idleMs = 0;
    this._idleNeedMs = this._flowModifiers.idleDelayMs;
    this._idleAvoidMask = 0;
  }

  /**
   * `[WXG-T-1205 · T-Fix-02 · spec §3.6]` 选中停顿态复位：成功落子 / 取回 / 直填 ⇒
   * 计时与单次旗归零——同色残余锚保留（键不变）时也**重新计时**，防「刚落子 0.3s
   * 误弹脉冲」与「已触发过一次 ⇒ 残余组永久失去 4.5s 兜底」。
   * `resetKey` = 换关 / 离开 playing ⇒ 连选中键一并清（下个新锚必走「新操作」腿）。
   */
  private _resetSelectedIdle(resetKey = false): void {
    this._selectedIdleMs = 0;
    this._selectedIdleFired = false;
    // `[WXG-T-1349 · spec §3.6]` 有效选中/落子/取回 ⇒ 错连与盲点计数一并清零（废退避后的计数腿）。
    this._wrongStreak = 0;
    this._blindStreak = 0;
    if (resetKey) this._lastSelectedKey = 0;
  }

  /**
   * `[WXG-T-1173]` 盘面格 / 托盘点击后的分档（spec §3.3；只认这两类落点，
   * 全景 / 箭头 / 顶栏 / 平移不进）。点后有选中 ⇒ 全清回默认档；没选中 ⇒
   * 本轮颜色并入避开位图（锁存在时才并；读环后再清）。
   * `[WXG-T-1349 · spec §3.6]` **废除 20s 退避**：下一轮仍走本局 `idleDelayMs` 档。
   */
  private _settleIdleTap(): void {
    // `[WXG-T-1349 · spec §3.4/§3.6]` 有效落点操作 ⇒ 清定位驻留段；`定心印` 开局提示首点即撤。
    // `[WXG-T-1359 · T-Fix-01]` 定位三拍/引导泡的消隐已前移至 `_routeTap` 派发之前（避免当帧
    // 清掉本次操作新触发的引导泡 / 新武装的主动寻珠三拍）；本函数只留驻留段与提示结算。
    this._fx.clearLocateHold();
    if (this._openingHintMs >= 0) this._openingHintMs = -1;
    if (this._boardSelected !== null || this._tray.selectedSlot >= 0) {
      this._resetIdleHint();
      return;
    }
    for (let i = 0; i < this._idleHintCount; i++) {
      const c = this._idlePicks[i]!.colorIdx;
      if (c >= 1 && c <= 30) this._idleAvoidMask |= 1 << c;
    }
    this._idleHintCount = 0;
    this._idleMs = 0;
    this._idleNeedMs = this._flowModifiers.idleDelayMs;
  }

  /**
   * `[WXG-T-1349 · spec §3.4/§3.5/§3.6]` 定位脉冲唯一出口：登记表现（三源分级 + 目标类型）
   * 并广播 `hint_triggered` 埋点（扁平基元字段经 `AnalyticsFeature` 透传）。
   * `source` 1=主动寻珠 2=兜底/轻提示 3=智能续选；`kind` 1=空格 2=挡路豆 3=错位珠。
   */
  private _armLocateHint(
    row: number,
    col: number,
    colorIdx: number,
    source: 1 | 2 | 3,
    kind: 1 | 2 | 3,
    originX = 0,
    originY = 0,
  ): void {
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠（source=1）追加飞萤起点；其余源零改动。
    this._fx.armLocatePulse(row, col, colorIdx, source, kind, originX, originY);
    this._lastAnyHintMs = this._runClockMs; // `[WXG-T-1351]` 任意提示发射刷新
    this._emit('hint_triggered', {
      source,
      kind,
      mode: this._mode,
      levelId: this._levels[this._levelIndex]?.id ?? 0,
      remainingUnplaced: this._unplacedTotal(),
      urgent: this._urgentVisual,
    });
  }

  /** `[WXG-T-1349 · spec §3.4]` 残局统一口径：全盘未归位 = 盘面错位 + 托盘持豆。 */
  private _unplacedTotal(): number {
    return this._grid.misplacedCount + this._tray.holdingCount;
  }

  /** `[WXG-T-1349]` 当前锚色（托盘组色优先，其次盘面锚珠色；无锚 = 0）。 */
  private _anchorColor(): number {
    if (this._tray.selectedSlot >= 0) return this._tray.selectedColor;
    const a = this._boardSelected;
    return a ? a.color : 0;
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 选中态错色拒填计数：连 `ERROR_HINT_WRONG_STREAK` 次 ⇒ 当场
   * 轻环 1 个同色最近空格（0 空格标挡路豆；挡路且满槽无路 ⇒ 绕行指托盘可直清组）。
   * ⛔ 不推镜头、不发声、零状态写（废 20s 退避后的直给轻提示）。
   */
  private _noteWrongTap(): void {
    this._blindStreak = 0;
    this._wrongStreak += 1;
    if (this._wrongStreak < ERROR_HINT_WRONG_STREAK) return;
    this._wrongStreak = 0;
    // `[WXG-T-1351 · spec §2.5 Delta-1]` 双闸门冷却未过 ⇒ 只留常规错位轻抖、不弹 `'idle'` 环。
    // 每日 / 冲刺模式屏蔽学徒阶（恒 0 阶，竞技公平）。
    const effectiveRank = this._mode === 'daily' || this._mode === 'sprint' ? 0 : this._apprenticeRank;
    if (
      !canTriggerErrorHint(
        this._runClockMs,
        this._lastValidActionMs,
        this._lastAnyHintMs,
        effectiveRank,
        this._flowModifiers.locateCooldownMs,
      )
    ) {
      return;
    }
    const color = this._anchorColor();
    if (color <= 0) return;
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (pickActiveLocateTarget(this._grid, this._tray, color, bandCx, bandCy, this._layout, this._locateScratch)) {
      const kind = this._locateScratch.kind === 'empty' ? 1 : 2;
      const row = this._locateScratch.row;
      const col = this._locateScratch.col;
      // 挡路豆 + 满槽 ⇒ 取回无路，先试全局最优下一步（spec §6：绕行指托盘可直清组）。
      if (kind === 2 && this._tray.freeCount === 0 && this._hintBestNext(2)) return;
      this._armLocateHint(row, col, color, 2, kind);
      return;
    }
    this._hintBestNext(2);
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 无选中态盲点计数：连 `ERROR_HINT_BLIND_STREAK` 次点已就位珠 /
   * 无锚空格 ⇒ 当场轻亮 1 颗可动错位珠（计数互相互斥：错色拒填腿清盲点计数）。
   */
  private _noteBlindTap(): void {
    this._wrongStreak = 0;
    this._blindStreak += 1;
    if (this._blindStreak < ERROR_HINT_BLIND_STREAK) return;
    this._blindStreak = 0;
    // `[WXG-T-1351 · spec §2.5 Delta-1]` 双闸门冷却未过 ⇒ 不弹环。
    const effectiveRank = this._mode === 'daily' || this._mode === 'sprint' ? 0 : this._apprenticeRank;
    if (
      !canTriggerErrorHint(
        this._runClockMs,
        this._lastValidActionMs,
        this._lastAnyHintMs,
        effectiveRank,
        this._flowModifiers.locateCooldownMs,
      )
    ) {
      return;
    }
    this._lightMisplaced(2);
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 轻亮 1 颗**可动**错位珠（盲点计数腿 / S12 `定心印` 开局腿）：
   * 只用 `pickBestNextHint` 的盘面提案；托盘提案与无盘面提案一律静默（⛔ 轻提示不代软选、不抢锚）。
   */
  private _lightMisplaced(source: 2 | 3): void {
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (!pickBestNextHint(this._grid, this._tray, 0, this._locateScratch, this._layout, bandCx, bandCy)) return;
    if (this._locateScratch.kind !== 'board') return;
    this._armLocateHint(this._locateScratch.row, this._locateScratch.col, this._locateScratch.colorIdx, source, 3);
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 全局最优下一步（满槽绕行 / 主动寻珠 ② 档共用出口）：
   * 盘面提案 ⇒ 轻亮可动错位珠（`source=1` 才软选该珠，兜底腿 ⛔ 不抢锚）；
   * 托盘提案 ⇒ 先软选组首槽（不计动作 / 不进录像）再指该色空格（挡路豆不代指）。
   */
  private _hintBestNext(source: 1 | 2 | 3, originX = 0, originY = 0): boolean {
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (!pickBestNextHint(this._grid, this._tray, 0, this._locateScratch, this._layout, bandCx, bandCy)) return false;
    const t = this._locateScratch;
    const kind = t.kind;
    const row = t.row;
    const col = t.col;
    const color = t.colorIdx;
    if (kind === 'board') {
      if (source === 1) this.selectBoardBead(row, col, true); // 软选：不计动作、不进录像
      this._armLocateHint(row, col, color, source, 3, originX, originY);
      if (source === 1) this._focusLocateCellIfZoomedOut(row, col);
      return true;
    }
    if (kind !== 'tray') return false;
    this.selectTraySlot(t.slot, true); // 软选：不计动作、不进录像
    // 组首槽只指「托盘 → 盘面该色空格」这一步：命中空格才挂脉冲（挡路豆不代指）。
    if (
      !pickActiveLocateTarget(this._grid, this._tray, color, bandCx, bandCy, this._layout, this._locateScratch)
      || this._locateScratch.kind !== 'empty'
    ) {
      return false;
    }
    this._armLocateHint(this._locateScratch.row, this._locateScratch.col, color, source, 1, originX, originY);
    if (source === 1) this._focusLocateCellIfZoomedOut(this._locateScratch.row, this._locateScratch.col);
    return true;
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 点 `PUZZLE_BAND` 内 `void` 空白底面 ⇒ **静默取消选中**：
   * 旧锚按当前抬起量起 `DESELECT_DROP_MS`（110ms）缓落，零事件 / 零音效 / 零动作计量。
   * @returns false = 无锚（本次不算有效操作，调用方续走既有口径）
   */
  private _cancelSelectionOnVoid(tapX?: number, tapY?: number): boolean {
    // `[WXG-T-1351 · spec §2.5 Delta-2]` 收到坐标时先校验异形边缘保护带：带内静默吸收、绝不误卸锚珠。
    // `[T-Fix-05]` 带内命中直接安全吸收（含无锚：不计盲点、不播错音）。
    if (
      tapX !== undefined
      && tapY !== undefined
      && !isVoidTapBeyondGuardBand(tapX, tapY, this._grid, this._layout)
    ) {
      return true;
    }
    const prevSlot = this._tray.selectedSlot;
    const prevBoard = this._boardSelected;
    if (prevSlot < 0 && prevBoard === null) return false;
    const prevLift = this._fx.liftElapsedMs;
    if (!this._settings.values.reduceMotion && prevLift > 0) {
      if (prevBoard !== null) {
        this._fx.armDeselectDrop(1, prevBoard.row, prevBoard.col, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
      if (prevSlot >= 0) {
        this._fx.armDeselectDrop(2, prevSlot, -1, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
    }
    this._tray.deselectAll();
    this._boardSelected = null;
    this._resetIdleHint();
    this._resetSelectedIdle(true);
    return true;
  }

  /** `[WXG-T-1173]` 首关引导是否占画面（与 `snapshot-projection` 的 `s.onboarding` 激活门同式）。 */
  private _isOnboardingActive(): boolean {
    return BeadsGame.ONBOARDING_ENABLED
      && this._levelIndex === 0 && (this._levels[0]?.id === 1)
      && this._mode === 'normal'
      && !this._onboardDone;
  }

  /** Fold `_board.camera` into the grid layout (丁-3). Only called while a gesture is
   *  active — steady frames allocate nothing. ponytail: transient per-frame
   *  layout object during an active pinch/drag; pool-mutate it if profiling says so. */
  private _recomputeLayout(): void {
    // `[WXG-T-1359 · spec §2.1]` 拖动/缩放手势起步 ⇒ 主动寻珠三拍即刻消隐（聚焦缓动只平移
    // 不改 zoom，不误清）；稳态零开销。
    const zoom = this._board.camera.zoom;
    const zoomChanged = zoom !== this._lastLayoutZoom;
    this._lastLayoutZoom = zoom;
    if (this._board.tapMoved || this._board.pinched || zoomChanged) {
      this._fx.dismissLocateSpotlight();
      this.dismissInRunGuide();
    }
    this._layout = gridLayoutFor(this._grid.cols, this._grid.rows, this._board.camera);
    // ADR-0017 甲案：布局变（= 珠屏幕径变）即重算 LOD 档，带滞回（阈值附近不跳变闪烁）。
    this._beadLod = nextBeadLod(this._layout.cell, this._beadLod);
  }

  private _routeTap(x: number, y: number): void {
    this._consumedTap = false;
    // `[WXG-T-1116]` 调试面板 = 恒置顶层 UI（`UI_DEBUG_SCOPE` 容器画在一切路由之上）：
    // tap 最前判定，命中即切换展开并吞掉——不漏给榜面 / 购买弹窗 / HUD / 棋盘。
    if (this.tapDebugPanel(x, y)) {
      this._consumedTap = true;
      return;
    }
    // 好友榜面板 = 模态（ADR-0035 §5.2 S-3）：可见期吞掉一切其它点击，只派发面板按钮。
    if (this._rankPanel.visible) {
      this._consumedTap = true;
      const rankAction = this._rankPanel.hitTest(x, y);
      if (rankAction) this._rankPanel.tap(rankAction);
      return;
    }
    // 双通道道具弹窗 = **模态**（`ux-spec §3.7` / `powerups-v2 §2.6`）：开窗期间其余控件全部不响应，
    // 看视频 / 豆子购买 / 右上叉取消，点板外零副作用关窗。
    if (this._pendingBuy) {
      this._consumedTap = true;
      const adUsable = this._buyConfirmAdUsable();
      const act = hitBuyConfirm(x, y, adUsable);
      if (act === 'buy-ad') this.watchPowerupAd();
      else if (act === 'buy-confirm') this.confirmPowerupBuy();
      else this.cancelPowerupBuy();
      return;
    }
    // S2 route 0–3（HUD 控件：缩放 / 齿轮 / 道具卡 / 展开按钮）—— 见 `HudRouter`。
    // 三态：放行（pass）⇒ 继续相位分派；消费（consumed）⇒ 计入 `_consumedTap`；吞掉（swallowed）⇒ 不计消费、不进任何分支。
    const hud = this._hud.route(this._machine.current, x, y);
    if (hud !== 'pass') {
      this._consumedTap = hud === 'consumed';
      return;
    }
    switch (this._machine.current) {
      case 'playing': {
        // `[WXG-T-1359 · T-Fix-01]` 派发前先清上一轮残留引导泡与主动寻珠暗罩（覆盖托盘/盘面/
        // PUZZLE_BAND 空白点击）；随后本次操作新触发的引导 / 新武装三拍不被当帧误清。
        this._fx.dismissLocateSpotlight();
        this.dismissInRunGuide();
        // EP15-S2 玩家接管（bot §8-10）：托管中点棋盘 / 托盘 ⇒ 取消托管并**吞掉**本次点击
        // （零玩法事件、零动作计数）。道具卡 / 展开钮的接管在 `HudRouter`（同样吞点击）。
        if (this._assist === 'bot') {
          const takeoverSlot = hitTraySlot(x, y, this._tray.capacity, this.tuning.width, this._trayDrawRows());
          if (takeoverSlot >= 0 || this._hitGridCell(x, y)) {
            this.takeOverFromBot();
            this._consumedTap = true;
            return;
          }
        }
        // 4. Tray band (`TRAY_HIT_SIZE`² hit area = 60²，§3.8 v1.57 公式化；旧字面 62) — v2.0 内部分支
        //    4a holding / 4b 空槽，见 `_routeTraySlot`（带级次序不变）。
        const slot = hitTraySlot(x, y, this._tray.capacity, this.tuning.width, this._trayDrawRows());
        if (slot >= 0) {
          this._boardTaps.routeTraySlot(slot);
          this._settleIdleTap(); // [WXG-T-1173] 托盘落点结算（spec §3.3）。
          return;
        }
        // [WXG-T-1151 · TODO-FLOW-05 DEC-1 2A] 托盘面板**空白背景**等价 4b 空槽触发：
        // board 锚激活 + 点面板矩形内未命中任何槽 ⇒ 直接走取回链（免「精准点 30px 空槽」
        // 双重操作税）。holding 槽仍走上方 4a 互斥换选（`hitTraySlot` 先手，⛔ 不截胡）；
        // 锚 ∈ {tray, none} 时本分支不进（空白背景不新增托盘选组/取消语义，YAGNI）。
        if (
          this._boardSelected !== null
          && hitTrayPanel(x, y, this._trayDrawRows(), this.tuning.width)
        ) {
          // [WXG-T-1151 · spec §3.3] 2A 出口：有空槽 ⇒ 取回（4b 同链，`insertGrouped` 自动
          // 归类不读 slot）；满槽 ⇒ 告警闭环（零 `tray:stored` + 呼吸描边 + `sfx_tray_full`）。
          // 面板空白 tap 恒被消费（等价 4b 槽 tap）。
          if (this._tray.freeCount > 0) this.retrieveSelectedGroup();
          else this._triggerTrayFullAlert();
          this._settleIdleTap(); // [WXG-T-1173] 托盘面板落点同托盘结算。
          this._consumedTap = true;
          return;
        }
        // 5. Grid cell (66² hit area, nearest cell centre wins) — v2.0 内部分支
        //    5a 错位珠 / 5b 空格 / 5c locked・就位，见 `_routeGridCell`。
        const cell = this._hitGridCell(x, y);
        if (cell) {
          this._boardTaps.routeGridCell(cell.row, cell.col, x, y);
          this._settleIdleTap(); // [WXG-T-1173] 盘面格落点结算（盘外空白不进 ⇒ 不结束本轮）。
        } else if (y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax) {
          // `[T-Fix-05 · spec §3.6]` 命中格外的 `PUZZLE_BAND` 空白底面（无 `.` 格的矩形盘、
          // 小/中盘四周带内空白）同口径静默取消选中：仅清锚 + 110ms 缓落，
          // ⛔ 不走 `_settleIdleTap` / 盲点计量 / 拒填告警（无锚时 `_cancelSelectionOnVoid` 自然 false）。
          this._cancelSelectionOnVoid(x, y);
        }
        return;
      }
      case 'level-clear': {
        // [WXG-T-1164] 烫熨演出期（面板未开）：任意点击 = 快进尝试，**直接 return**，
        // ⛔ 绝不穿透 `ClearPanel` 按钮热区（S2 防穿透判据）。300ms 解锁点前 = 忽略。
        if (this._clearPanelPending) {
          if (this._fx.skipWave()) {
            this._board.snapFinale(); // 相机补间在途 ⇒ 即刻吸附 fit 目标
            this._clearPanelPending = false;
            this._openClearPanel();
            if (!this._settings.values.reduceMotion) this._fx.startConfetti();
            // [WXG-T-1171 · AV-05] 快进开门的抽屉音退出播放（防穿透 `_consumedTap` 语义不变）。
            this._consumedTap = true;
          } else {
            this._consumedTap = false; // 段1 未锁 ⇒ 演出继续（不跳、不穿透）
          }
          return;
        }
        const phase = this._machine.current;
        this._consumedTap = this._panelHit ? this._panelHit(phase, x, y) : this.routePanelTap(phase, x, y);
        return;
      }
      case 'game-over':
      case 'finish':
      case 'paused': {
        // 面板相位（PAUSED / GAME_OVER / FINISH）：面板外点击零响应。
        // `[WXG-T-440]` 命中已搬上路由栈：壳注入 `_panelHit`（= `UiRoot` 栈顶 presenter）时走它，
        // 未注入（Node 侧直调）回落 `PanelRouter` ⇒ 生产走栈、测试零改动。
        const phase = this._machine.current;
        this._consumedTap = this._panelHit ? this._panelHit(phase, x, y) : this.routePanelTap(phase, x, y);
        return;
      }
      default:
        return; // boot: taps ignored (panel answers are PAUSED-only)
    }
  }
  // #endregion

  // #region panels-rank-ad 面板榜单与广告奖励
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

  /**
   * `[WXG-T-440]` 相位面板的动作派发（= `PanelRouter.route` 的公开面）。
   * 路由 presenter 只拿得到面板名，动作本体仍在本类 ⇒ 由壳把「面板名 → 相位」映好后回调本方法。
   */
  routePanelTap(phase: BeadsPhase, x: number, y: number): boolean {
    // `[WXG-T-1360]` 渐进结算两枚快捷钮（白名单外 `panel-router` 不改，本类前置拦截并回调壳层）。
    if (phase === 'level-clear' && this._clearPanel.interactive) {
      const action = hitClearPanel(x, y, this._controls.clearPanelOptions());
      if (action === 'open-skins-shortcut' || action === 'share-postcard') {
        this._sfx(AUDIO_CLIP_UI_TAP);
        if (action === 'open-skins-shortcut') this._onOpenSkinsFromClear?.();
        else this._onShareClearPostcard?.();
        return true;
      }
    }
    return this._panelRouter.route(phase, x, y);
  }

  /**
   * `[WXG-T-1222]` 包 3：对局好友榜独立 modal 路由的命中腿（ADR-0035 §5.2 S-3：
   * 可见期吞掉一切点击、只派发面板按钮；与 `_routeTap` 的模态块同几何同语义）。
   */
  tapRankPanel(x: number, y: number): boolean {
    if (!this._rankPanel.visible) return false;
    const rankAction = this._rankPanel.hitTest(x, y);
    if (rankAction) this._rankPanel.tap(rankAction);
    else if (this._rankPanel.interactive && !this.rankContains(x, y)) this._rankPanel.tap('close');
    return true;
  }

  // ─────────────────────────────────────── 好友榜（ADR-0035 §5.2 S-3）

  /** 打开榜单面板（`settle-total` = 菜单总榜；`settle` = 结算面板上下文榜）。 */
  openRank(board: RankBoard, key: string): void {
    const provider = this._openDataProvider;
    if (provider && canAuthorizeOpenData(provider)) {
      void this._openRankWithAuth(board, key, provider);
      return;
    }
    this._rankPanel.open(board, key);
  }

  private async _openRankWithAuth(
    board: RankBoard,
    key: string,
    provider: OpenDataAuthProvider,
  ): Promise<void> {
    let granted = true;
    try {
      granted = provider.hasAuth ? await provider.hasAuth() : true;
    } catch {
      granted = false;
    }
    if (!granted && provider.requestAuth) {
      try {
        granted = await provider.requestAuth();
      } catch {
        granted = false;
      }
    }
    this._rankPanel.open(board, key, !granted);
  }

  /** 「去设置开启」：回到系统设置，授权后重开当前榜。 */
  private async _openRankSettings(): Promise<void> {
    const provider = this._openDataProvider;
    if (!provider || !canAuthorizeOpenData(provider) || !provider.openSettings) return;
    let granted = false;
    try {
      granted = await provider.openSettings();
    } catch {
      granted = false;
    }
    // `[WXG-T-1190]` 重开保留当前榜 key（`daily` 榜 = 当日日期键，⛔ 丢 key 变空过滤）。
    if (granted) this._rankPanel.open(this._rankPanel.board, this._rankPanel.key);
  }

  /** 结算面板「好友这关榜」：当前关的稳定身份 token 作 key。 */
  openLevelRank(): void {
    this._rankPanel.open('settle', this._levelKeys[this._levelIndex] ?? '');
  }

  /**
   * `[WXG-T-1190]` 每日结算「好友榜」：`daily` 榜 + 开局日期快照作 key。
   * `[T-Fix-01]` 盲审返工：必须走 {@link openRank} 完整授权闸门
   * （⛔ 直调 `_rankPanel.open` 跳 `scope.WxFriendInteraction` 弹授权、画布宿主误落空画布）。
   */
  openDailyRank(): void {
    this.openRank('daily', this._dailyDateKey);
  }

  closeRank(): void {
    this._rankPanel.close();
  }

  get rankOpen(): boolean {
    return this._rankPanel.visible;
  }

  /** `[WXG-T-442]` 面板是否**接受点击**（退场期 = false：可见但已不收货）。 */
  get rankInteractive(): boolean {
    return this._rankPanel.interactive;
  }

  /** `[WXG-T-442]` 面板静态边界命中（退场期余震判定，⛔ 与命中动作无关）。 */
  rankContains(x: number, y: number): boolean {
    return this._rankPanel.contains(x, y);
  }

  /** 只读视图（复用对象，零分配）。 */
  rankView(): RankPanelView {
    return this._rankPanel.view();
  }

  /** 菜单腿推进（dt 秒）。 */
  updateRank(dt: number): void {
    this._rankPanel.update(dt * 1000);
  }

  hitRank(x: number, y: number): RankPanelAction | null {
    return this._rankPanel.hitTest(x, y);
  }

  tapRank(action: RankPanelAction): void {
    this._rankPanel.tap(action);
  }

  /**
   * Enter PAUSED from PLAYING with a recorded intent. Idempotent while
   * already paused (no re-enter, no second notification).
   */
  private _requestPause(intent: 'manual' | 'system'): void {
    if (this._machine.current !== 'playing') return;
    this._pauseIntent = intent;
    this._machine.transition('paused');
  }

  /**
   * HUD 带逐机上移量 = 实际设计高 − 1334 基准（`[WXG-T-280]` 宽恒定版式：高屏多出量全落顶部）。
   * 渲染（`snap.hudDy`）与齿轮热区同读本值 ⇒ 图与热区同源；静态档/无 viewport ⇒ 0。
   */
  private _hudDy(): number {
    const h = this._services?.viewport?.designHeight ?? DESIGN_H;
    const extra = h > DESIGN_H ? h - DESIGN_H : 0;
    // 胶囊底缘是「吞点击」硬约束：HUD 带顶缘压到其下方（仅小游戏宿主；其余档 0 = 旧行为）。
    return extra - this._capsuleBottom;
  }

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

  /**
   * `[WXG-T-1291 · spec §3.5-7]` 结算面板揭晓单点（自然开门 / 跳过演出共用）：
   * 面板 `open()` 后若刷新本关纪录（普通关 `clearIsNewBest`）同帧广播 `clear:new-best`
   * （`effects-dispatch` 派发 `sfx_new_best` + `success` 触觉）。
   */
  private _openClearPanel(): void {
    this._clearPanel.open();
    if (this._clearIsNewBest) this._emit('clear:new-best', {});
  }

  /**
   * 结算面板每帧：只在**星级入场**时各触发一次音效（ux-spec §5「每星叮上行」）。
   * 面板自身的入/出动画在 `update()` 里跑（表示层不停表，与 S9 面板同判例）。
   */
  private _stepLevelClear(dt: number): void {
    // G4 波浪推进 + 结算面板延迟门（裁定 1）。本相位内不存在 PAUSED，故照常推进；
    // `ClearPanel.update()` 在 `_shown = false` 时早退 ⇒ 星级计时不会在延迟期攒成一次爆发。
    this._fx.stepWave(dt);
    if (
      this._clearPanelPending &&
      !this._fx.waveActive &&
      this._machine.current === 'level-clear'
    ) {
      this._clearPanelPending = false;
      this._openClearPanel();
      // G6 彩带与面板入场同帧启动；[WXG-T-1164] D1 = 整条关停（ux-spec §5 退化行）。
      if (!this._settings.values.reduceMotion) this._fx.startConfetti();
      // [WXG-T-1171 · AV-05] 结算面板自然开门的抽屉音退出播放（星"叮"循环在下方照常）。
    }
    const shown = this._clearPanel.starsShown(this._lastStars);
    while (this._clearStarsAnnounced < shown) {
      this._clearStarsAnnounced++;
      this._sfx(AUDIO_CLIP_STAR);
    }
    if (this._clearPanel.visible) {
      this._clearPanelAgeMs += Math.max(0, dt) * 1000;
    }
  }

  /**
   * 通关画面每帧：只在**逐关入场**时各触发一次音效（与结算面板「每星叮上行」同判例）。
   * 面板自身的入 / 出动画在 `update()` 里跑（表示层不停表）。
   */
  private _stepFinish(_dt: number): void {
    const shown = this._finishPanel.rowsShown(this._finishRowCount());
    while (this._finishRowsAnnounced < shown) {
      this._finishRowsAnnounced++;
      this._sfx(AUDIO_CLIP_STAR);
    }
  }

  /**
   * 是否**本章末关**（P0-1 · `core-loop §8-8`）。
   * 真源 = `arcs.ts::ARCS[].levelRefs` 派生的 `isBossLevelId`（1-based 关号）；
   * ⛔ 不新建第二套 boss 真源、⛔ 不把第一章关数写进常量（K-161 / K-151）。
   */
  private _isArcFinalIndex(index: number): boolean {
    return isBossLevelId(index + 1);
  }

  /** FINISH 总览关数：本章结算用本章长度；`-1`（未进本章结算）退回全表长度。 */
  private _finishRowCount(): number {
    return this._finishEndIndex >= 0 ? this._finishEndIndex - this._finishStartIndex + 1 : this._levels.length;
  }

  /** `[WXG-T-923]` 总览首行关号（1-based）：章末 = 本章首关；全部通关/未结算 = 1。 */
  private _finishFirstLevel(): number {
    return this._finishStartIndex >= 0 ? this._finishStartIndex + 1 : 1;
  }

  /**
   * 结算面板「下一关 / 查看结果」：**本章末关**或全局末关 → FINISH，否则推进到下一关。
   * `ux-spec §4` 流转表 = `LEVEL_CLEAR → 下一关 / 去冲刺*(U1) → 玩法·n+1 / 玩法·冲刺`
   * ——面板**等按钮**，此前的「1.4s 自动推进」占位已随本面板删除。
   *
   * MVP 期间章末不跨章 ⇒ 第一章 L9 即本切片的收尾关；跨章推进留后续批次。
   */
  private _advanceAfterClear(): void {
    if (this._machine.current !== 'level-clear') return;
    // [WXG-T-1191] 下一关/查看结果 = 本局结束 ⇒ 单局试用回退（§3.4.1，先清再装配防续臂）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    if (this._levelIndex >= this._levels.length - 1 || this._isArcFinalIndex(this._levelIndex)) {
      // `[WXG-T-923]` 通关画面**范围分档**（用户 2026-11-12 裁「按范围分档」）：
      // - 全部开放内容通关（= 关表末关）⇒ 标题「全部通关」，总览 = 全部关（首行 1）；
      // - 其余章末 ⇒ 标题「本章通关」，总览 = 本章区间（章界真源 = `ARCS.levelRefs`）。
      // 例：L9 ⇒ 9 行「本章通关」；L10 ⇒ 10 行「全部通关」。
      const allClear = this._levelIndex >= this._levels.length - 1;
      const range = allClear ? undefined : arcRangeOfLevel(this._levelIndex + 1);
      this._finishStartIndex = allClear || range === undefined ? 0 : range[0] - 1;
      this._finishEndIndex = allClear ? this._levels.length - 1 : this._levelIndex;
      this._finishAllClear = allClear;
      // `[WXG-T-1321]` FINISH 主钮门票档（ux-spec §3.6 方案甲）：下一章存在且 S-4 闸门放行
      //（= 上一章全通关且累计星达标，`menu-projection.canAdvanceAcrossArc` 同判据）⇒ 主钮
      // 「进入下一章」；否则「去选关」。门票只在进 FINISH 这一刻判（I7 同律，运行期不回看）。
      const hasNextLevel = this._levelIndex + 1 < this._levels.length;
      this._finishNextArcOpen = hasNextLevel
        && (this._canAdvanceAcrossArc === undefined
          || this._canAdvanceAcrossArc(this._levelIndex, this._levelIndex + 1));
      this._finishPanel.setNextArcOpen(this._finishNextArcOpen);
      // 方案 A：通关画面叠加在过关弹窗之上，保留 `_clearPanel` 不关（关闭通关画面即退回过关弹窗）。
      this._machine.transition('finish');
      this._onAfterClearAdvance?.(); // [WXG-T-1191] 通关腿自然断点（shell 评估，非阻断，§3.5.3）
      return;
    }
    this._levelIndex++;
    this._setupLevel(this._levelIndex);
    this._machine.transition('playing');
    this.armLevelEnterCurtain();
    this._onAfterClearAdvance?.(); // [WXG-T-1191] 推进腿自然断点（先切态后评估，⛔ 阻断流转）
  }

  /** 结算面板「▶ 去冲刺」（U1 三处入口之第二处）：直接开一局新冲刺。 */
  private _startSprintRun(): void {
    // [WXG-T-1191] 开冲刺 = 离普通局 ⇒ 单局试用回退（试用只活普通局，§3.4.1）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    this._mode = 'sprint';
    this._zenSavedLevelIndex = null; // [WXG-T-1189] 开冲刺 ⇒ 禅意游标缓存作废
    this._dailySavedLevelIndex = null; // [WXG-T-1190] 开冲刺 ⇒ 每日游标缓存作废
    this._dailyDateKey = '';
    this._clearPanel.close();
    this._finishPanel.close(); // 两个面板都可能发起冲刺（结算页 / 通关画面，U1 三处之其二）
    this._crashIO.clear();
    this._setupSprintRun();
    this._machine.reset('playing');
  }

  /**
   * 「重玩本关」/「重新冲刺」= 整关重置五项 (§3.5: 倒计时回满 / 图案清空但
   * locked 不动 / 托盘清空 / 扩展重置 / 道具免费次数回 POWERUP_FREE_USES).
   * Sprint also drops the combo state (P1 frozen 2026-09-12).
   */
  private _resetLevelForArtifact(): void {
    // [WXG-T-1191 · T-Fix-01] 暂停重开/重玩本关 = 新开一局 ⇒ 单局试用回退（spec Q2=A，须在装配前清，防 _setupLevel 重新置臂）。
    if (this._trialArmedInRun) {
      this.clearTrialBeadStyle();
      this._trialArmedInRun = false;
    }
    if (this._mode !== 'zen' && this._mode !== 'daily') this._crashIO.clear(); // D-03：重玩本关 ⇒ 旧快照失效；[WXG-T-1189/1190] 禅意/每日不清普通关残局
    if (this._mode === 'sprint') {
      this._setupSprintRun();
    } else {
      this._setupLevel(this._levelIndex);
    }
    this._machine.transition('playing');
  }

  private _clearReviveBookkeeping(): void {
    this._reviveCount = 0;
    this._reviveBonusSec = 0;
    this._watchingAd = false;
    this._failHint = '';
    this._adKind = null;
    this._pendingAdPowerup = null;
    this._pendingRunStart = null;
    this._abandoned = false; // 新局装配 = 重新入局（弃局标只活到下一次装配）
  }

  /** `[WXG-T-1191]` 在飞广告种类 → 漏斗位点 id（`iaa:*` payload 的 placement 单一映射源）。 */
  private _adPlacementFor(kind: NonNullable<BeadsGame['_adKind']>): string {
    if (kind === 'revive') return BEADS_AD_PLACEMENTS.failContinue;
    if (kind === 'staminaRefill') return BEADS_AD_PLACEMENTS.staminaRefill;
    if (kind === 'trayExpand') return BEADS_AD_PLACEMENTS.trayExpand;
    if (kind === 'bot-assist') return BEADS_AD_PLACEMENTS.botAssist;
    if (kind === 'powerup') return this._powerupAdPlacement(this._pendingAdPowerup ?? 'windowRestore');
    return BEADS_AD_PLACEMENTS.clearDoubleCoins;
  }

  private _onAdDismissed(): void {
    const kind = this._adKind;
    const placement = kind !== null ? this._adPlacementFor(kind) : null;
    if (this._watchingAd) this._sfx(AUDIO_CLIP_REJECT);
    this._watchingAd = false;
    this._adKind = null;
    this._pendingAdPowerup = null;
    this._pendingRunStart = null;
    // [WXG-T-1191] 未看完关闭：不发奖、不置翻倍、按钮保留可重试（§3.3.3）；漏斗记 dismissed。
    if (placement !== null) this._emit('iaa:dismissed', { placement });
  }

  private _onAdError(): void {
    const kind = this._adKind;
    const placement = kind !== null ? this._adPlacementFor(kind) : null;
    const wasRevive = kind === 'revive';
    this._watchingAd = false;
    this._adKind = null;
    this._pendingAdPowerup = null;
    this._pendingRunStart = null;
    if (wasRevive && this._machine.current === 'game-over') {
      this._failHint = '即将开放';
    }
    if (placement !== null) {
      this._emit('iaa:error', { placement });
      // [WXG-T-1202 · TODO-AD-01] 局内激励失败统一友好轻提示（四激励位共用本收口；skipped 不弹）。
      this._showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
    }
  }

  /**
   * 广告发奖分发：按在飞种类路由到托盘扩容 / 续时（revive）/ 广告加心（staminaRefill）/
   * `[WXG-T-1191]` 结算 2× 领豆（double-coins）。四腿统一记 `iaa:rewarded` + 通知
   * `onAdRewardedAny`（插屏冷却重置，§3.11 v2.16 协同注）。
   */
  private _onAdRewarded(): void {
    this._watchingAd = false;
    const kind = this._adKind;
    if (kind === 'powerup') {
      const type = this._pendingAdPowerup;
      this._adKind = null;
      this._pendingAdPowerup = null;
      this._pendingBuy = null;
      this._buyConfirmModal.reset();
      if (!type || this._abandoned || this._machine.current !== 'playing' || this._mode === 'zen') return;
      const pool = this._misplacedBeads();
      if (pool.length === 0 || !this._powerups.canPurchase(type)) {
        this._showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return;
      }
      // `[WXG-T-1358 · spec §2.3 I-6]` 广告发奖强制 `levelOverride = 1`（广告锁 Lv1）。
      const inputs = this._powerupInputs(1, type);
      const outcome = this._powerups.purchase(type, pool, inputs);
      if (outcome.kind !== 'used') return;
      this._emit('iaa:rewarded', { placement: this._powerupAdPlacement(type) });
      this._onAdRewardedAny?.();
      this._applyPowerupUse(outcome, inputs.preferredColors);
      this._reportPowerupCommand(type, outcome.effectiveLevel);
      return;
    }
    if (kind === 'trayExpand') {
      this._adKind = null;
      this._emit('iaa:rewarded', { placement: BEADS_AD_PLACEMENTS.trayExpand });
      this._onAdRewardedAny?.();
      this.expandTray();
      return;
    }
    if (kind === 'staminaRefill') {
      this._adKind = null;
      const proceed = this._pendingRunStart;
      this._pendingRunStart = null;
      this._emit('iaa:rewarded', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
      this._onAdRewardedAny?.();
      this._onStaminaRefill?.(); // shell: meta.grantAdHearts() → +HEART_AD_GAIN（§3.14 v1.80）
      // 加心后重放被拒的 run-start：+3 ≥ START_COST(1) ⇒ 扣心必成功，不会再次被拒。
      proceed?.();
      return;
    }
    if (kind === 'bot-assist') {
      // `[WXG-T-1248]` 托管启动领奖腿：扣 1 次日限 → 记 iaa:rewarded → 重置插屏冷却
      // → 开托管 → 自动恢复 PLAYING（暂停面板随 playing.onEnter 收口，与「继续」同口径）。
      // 日限竞态耗尽（consumeAd=false）⇒ 不开托管、轻提示（与 2× 领豆静默不发同判例）。
      this._adKind = null;
      const consumed = this._assistAdHandlers?.consumeAd() ?? true;
      this._emit('iaa:rewarded', { placement: BEADS_AD_PLACEMENTS.botAssist });
      this._onAdRewardedAny?.();
      if (consumed) {
        this.setAssist('bot');
        if (this._machine.current === 'paused') this._machine.transition('playing');
      } else {
        this._showHint(ASSIST_AD_EXHAUSTED_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      }
      return;
    }
    if (kind === 'double-coins') {
      this._adKind = null;
      const grant = this._clearCoins;
      // 发奖时仍须满足全部门禁（面板可能已被推进/复刷封顶态变化）；`grantDoubleClearCoins`
      // 返回 false（日限竞态耗尽）⇒ 静默不发，按钮随 `clearDoubleAvailable` 退场（§3.3.3）。
      if (
        this._machine.current === 'level-clear' &&
        !this._clearDoubled &&
        grant &&
        grant.coins > 0 &&
        !grant.capped &&
        this._onDoubleClearCoins?.(grant.coins)
      ) {
        const extra = grant.coins;
        this._clearDoubled = true;
        this._clearCoins = { ...grant, coins: grant.coins + extra }; // 面板显翻倍后总额（⛔ 动 _replayCoins）
        this._sfx(AUDIO_CLIP_REVIVE_OK);
        this._onAdRewardedAny?.();
        this._emit('iaa:rewarded', {
          placement: BEADS_AD_PLACEMENTS.clearDoubleCoins,
          levelId: levelIdOf(this._levels[this._levelIndex]!),
          coins: extra,
        });
      }
      return;
    }
    this._adKind = null;
    if (kind === 'revive') {
      this._emit('iaa:rewarded', {
        placement: BEADS_AD_PLACEMENTS.failContinue,
        levelId: levelIdOf(this._levels[this._levelIndex]!),
      });
      this._onAdRewardedAny?.();
    }
    this._continueFromReward();
  }

  /**
   * Same-run continue: add bonus seconds, keep grid/tray/spawner, enter PLAYING.
   * No-op unless we are still on the ordinary GAME_OVER overlay.
   */
  private _continueFromReward(): void {
    // 弃局后（已回主菜单）任何广告发奖不得复活旧棋盘（EP13-S3 串道反例：菜单侧看体力广告
    // 会广播到这里，旧 `game-over` 机器状态仍在 ⇒ 不加此守卫即白得 REVIVE_BONUS_SEC）。
    if (this._abandoned) return;
    if (this._machine.current !== 'game-over') return;
    if (this._mode !== 'normal') return;
    if (this._reviveCount >= REVIVE_MAX_PER_LEVEL) return;
    const bonus = reviveBonusFor(this._timer.total);
    const cap = Math.max(this._timer.total, bonus);
    this._timer.addTime(bonus, cap);
    this._reviveBonusSec += bonus;
    this._reviveCount += 1;
    this._failHint = '';
    // A05-19：只在**真加时**的那一帧发奖励音（零加时 ⇒ 零 `sfx_revive_ok`）。
    this._sfx(AUDIO_CLIP_REVIVE_OK);
    this._machine.transition('playing');
  }
  // #endregion

  // #region place-persist-onboarding 落子结算与引导落盘
  /**
   * The S2 → S3 route: place the selected bead group, then handle every outcome.
   * v2.0 E2：归位前置「锚 = tray」由调用方（`_routeGridEmpty`）保证；本方法收窄为
   * 纯裁决应用——原 `slot<0` 轻提示分支已迁到路由层（`_routeGridEmpty` 方法头注），
   * 这里只保留旁路防御（无选中零事件拒绝，不再提示）。
   *
   * **v2.1 组批量填充（bead-grid §2.3 路径 B 第 3 步，WXG-T-158 裁定③④）**：
   * 被点格匹配 ⇒ 从被点格起 8 向 BFS、不限步数，沿「`empty` 且底色 = 组色」的
   * 连通空格蔓延，至多填 `min(组珠数, 连通格数)` 格（被点格必最先填，其余按 BFS
   * 距层就近）；每格一份逐颗 `bead:placed`（同调用栈串行发完，每颗携各自来源槽
   * = 组块尾部倒序取珠，保持归类紧凑不变式）。**部分填充（裁定③）**：珠不够 ⇒
   * 点到珠为止；珠有余 ⇒ 剩余珠保持 `selected`（锚不变可续点）；组清空 ⇒ 锚自然
   * 回 none。不匹配/不可填目标 = 既有 rejected/ignored 单格口径不变（整组留托盘）。
   */
  private _placeSelected(row: number, col: number): boolean {
    const slotHead = this._tray.selectedSlot;
    if (slotHead < 0) return false; // 防御：无锚不该到达（路由层已拦截并提示）
    this._conservation.mark(); // [T-244 二十二批] 哨兵入口（托→盘）
    const colorIdx = this._tray.selectedColor;
    const groupSize = this._tray.selectedCount;
    const verdict = judgePlacement(this._grid, row, col, colorIdx, slotHead);

    switch (verdict.outcome) {
      case 'placed': {
        // `[WXG-T-1359 · spec §2.4]` 有效落子 ⇒ 消隐定位三拍与当前引导泡（零吞输入）。
        this._fx.dismissLocateSpotlight();
        this.dismissInRunGuide();
        // [WXG-T-1166 · TODO-AV-03] 落子批前开批（本分支 `judgePlacement` 已写入被点格 ⇒
        // 必落 ≥1 颗；rejected/ignored 分支不经此处，⛔ 被拒不误推进音阶基准）。
        this._fx.beginPlaceBatch();
        // 填充序：被点格最先，其余 = planGroupFill（BFS 距层，至多组珠数 −1）。
        const cells: { row: number; col: number }[] = [
          { row: verdict.row, col: verdict.col },
        ];
        if (groupSize > 1) {
          const rest = planGroupFill(
            this._grid,
            verdict.row,
            verdict.col,
            colorIdx,
            groupSize - 1,
          );
          for (let i = 0; i < rest.length; i++) cells.push(rest[i]!);
        }
        // [WXG-T-1153 · TODO-FLOW-06] 本批实际落格数（自主退场门计数口径）。
        let placedCount = 0;
        // [WXG-T-1286 · spec §3.3] 动作拍锚点：整批结束只判一次（末落格 + 是否有飞行在途）。
        let lastRow = -1;
        let lastCol = -1;
        let pushedAnyFlight = false;
        // [WXG-T-1291 · spec §3.4] 过关结算须在动作拍记账之后（末拍落珠分/加时进本局分）。
        let levelCleared = false;
        for (let i = 0; i < cells.length; i++) {
          const c = cells[i]!;
          // 逐颗：从组块尾部取珠（块尾离格 ⇒ 紧凑不变式保持）。
          const slot = this._tray.selectedLastSlot;
          if (slot < 0) break; // 防御：珠与格严格配对，理论不可达
          // 首格 = 被点格，已由 `judgePlacement` 写入；后续 BFS 格在此落子。
          if (i > 0 && !this._grid.fill(c.row, c.col, colorIdx)) break; // 防御：格已被占
          if (this._tray.takeBead(slot)) this._fx.shiftTrayFlightTargets(slot, -1);
          // [WXG-T-1147 · TODO-FLOW-02] 先 push 后 emit：`bead:placed` 总线即时声的批量抑制门
          // 读得到已建队列 ⇒ 本批发声改由触底拍接管（事件序逐颗不变）。
          // [T-244 修正 · 2026-10-04 用户报「没有错峰落子/没有下压/顺序不由近及远」]
          // 病灶：本循环每颗调 `FeedbackFx.armPlace`（**G1 单槽**）⟹ 逐颗互相覆盖，只有**最后一颗**
          // 有落座动画 ⟹ 组批量时：无错峰、无下压、顺序无从谈起（**首版挂错了路径**——
          // 只挂了 board 锚直填 `_tryDirectFillFromBoard`，而游戏主流程是本托盘锚路径）。
          // 修法：走 `_groupLandFx` 队列（step = 与**点击落珠位置**的距离）。
          //
          // [T-244 修正三批 · 2026-10-04 用户裁定「**所有落珠的空格**都播动画，延迟按与点击位置的
          // 距离决定，由近及远」] ⟹ **取消「组批量才播」的限制**：单颗（`groupSize === 1`）也走队列。
          // ⛔ 单颗时只有环 0 ⟹ 偏移 0 ⟹ 立即起播（与原 G1 单槽同帧起播等价，**无额外延迟**），
          //   观感连续性不断；`placeProgress` 不再被 arm（G1 单槽仅保留给 `_placeSelected` 之外的
          //   单格路径，如解环器相 A），故直喂 snapshot 的既有测试仍零感知。
          // [T-244 修正三批] 取消「组批量才播」限制：单颗也走队列；单颗 = 序号 0 ⟹ 零延迟起播。
          // `placeProgress` 不再被 arm（G1 单槽仅留给解环器相 A）⟹ 直喂 snapshot 的测试零感知。
          // [T-244 修正四批 · 用户裁「乙」] step = **落珠序号**（`i` = 填充序）⟹ 每颗都错峰（蛇形）。
          // ⛔ 撤销修正二批的「环号 + 同环同时」：用户明确改口径为**按落珠顺序**逐颗延迟。
          // 「由近及远」仍成立 —— `planGroupFill` 的填充序本身 = 被点格 + BFS 由近及远。
          this._fx.pushGroupLand(c.row, c.col, i);
          if (this._fx.pushTrayToBoard(slot, c.row, c.col, colorIdx, i, cells.length)) {
            pushedAnyFlight = true;
          }
          lastRow = c.row;
          lastCol = c.col;
          this._emit('bead:placed', { row: c.row, col: c.col, colorIdx, slot });
          placedCount++;

          if (this._mode === 'sprint') {
            const score = this._sprint.onPlaced();
            if (score.tierUp !== null) {
              // §2.5 特效三档随倍率档触发；派生项：重叠时只播**最高档**。
              const spec = comboVfxSpec(score.tierUp);
              if (spec) this._fx.armCombo(spec, c.row, c.col);
              this._emit('combo:up', {
                streak: score.streak,
                multiplier: score.multiplier,
                tier: score.tierUp,
              });
            }
            // Stage full → immediate switch (≤1 frame), bonus time applied
            // BEFORE this frame's timer tick (C8: stage first).
            if (this._grid.isComplete()) {
              this._completeStage(); // ⚠️ 换关会重置托盘 ⇒ 必须终止本批剩余格
              break;
            }
          } else if (this._grid.isComplete()) {
            // Cleared-priority: the same frame can never also judge a failure —
            // the machine leaves PLAYING before the timer ticks again (S1 §8-5).
            // `[WXG-T-1291 · spec §3.4]` 先记完成并在批尾动作拍记账后转相，避免末拍落珠分漏结算。
            levelCleared = true;
            break; // 过关已判 ⇒ 不再续填（同帧口径与单珠版一致）
          }
        }
        // [WXG-T-1286 · spec §3.3] 整批结束判一次动作拍（替代旧逐颗 `_armPlaceCombo` +
        // `_flushPlaceCombo`）：待末珠触底帧引爆；池满退化（无飞行）当帧立即点火。
        // `[WXG-T-1291 · spec §3.4]` 必须早于 `level-clear` 转相（结算读 `_runFlowScore` / D-4 账）。
        if (placedCount > 0 && this._mode === 'normal') {
          this._armPlaceActionBeat(lastRow, lastCol, this._fx.activeBatchId, pushedAnyFlight, placedCount, false);
        }
        if (levelCleared) this._machine.transition('level-clear');
        // [WXG-T-1153 · TODO-FLOW-06] 自主落子退场门（替代旧「首次单颗落子即写 onboarded」腿）：
        // 本组有实际落格 ⇒ 组数 +1、颗数 +placedCount；双门（≥3 组且 ≥6 颗）同满才落盘。
        // 计数不受首关触发门约束（老玩家在任何关自主玩够即视为已会，退场防反复写档）。
        if (placedCount > 0 && !this._onboardDone && this._mode === 'normal') {
          this._onboardPlacedGroups += 1;
          this._onboardPlacedBeads += placedCount;
          if (isAutonomousOnboardingComplete(this._onboardPlacedGroups, this._onboardPlacedBeads)) {
            this._completeOnboarding();
          }
        }
        // 载体④：落子成功 ⇒ 逃生路已走通，闩锁复位。
        this._trayFullRejected = false;
        // [T-Fix-02 · spec §3.6] 成功落子 ⇒ 选中停顿态复位（同色残余锚键不变、
        // 重新计时 4.5s；已触发过的旗复位 ⇒ 残余组不丢兜底）。
        this._resetSelectedIdle();
        // [WXG-T-1151 · TODO-FLOW-05 DEC-2 路径 A] 本批清空托盘组锚（无同色残余）⇒
        // 挂起软预选（决策树②③④，参照点 = 本批末颗落子格）。组未清 ⇒ 树①「同色残余
        // 保持」天然成立（锚还在，`_runSmartSelect` 首行即弃）。
        if (this._tray.selectedSlot < 0 && cells.length > 0) {
          const last = cells[cells.length - 1]!;
          this._armSmartSelect(1, last.row, last.col, -1);
        }
        // `[WXG-T-1291 · spec §3.4]` 动作拍已在本批落子后、转相前记账（见上）。
        this._lastValidActionMs = this._runClockMs; // `[WXG-T-1351]` 有效落子刷新
        this._castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效落子即止短冻结
        this._conservation.check('托盘落子 place'); // 每填一格必少一珠，混色重排写坏即报
        return true;
      }
      case 'rejected': {
        if (verdict.reason === 'invalid-color') {
          console.warn(
            `[beads] invalid colorIdx ${verdict.colorIdx} at (${verdict.row},${verdict.col}) — rejected`,
          );
        }
        this._emit('bead:rejected', {
          row: verdict.row,
          col: verdict.col,
          colorIdx: verdict.colorIdx,
        });
        // GAP-04 `wrong` 态：仅颜色不匹配（mismatch）触发拖动+danger 描边；
        // `invalid-color`（越界编程错）只 console.warn，不给玩家反馈。
        if (verdict.reason === 'mismatch') {
          this._fx.armWrong(verdict.row, verdict.col);
          // `[WXG-T-1349 · spec §3.6]` 选中态错色拒填计数（连 2 次 ⇒ 当场轻环，废 20s 退避）。
          this._noteWrongTap();
          // 载体④：满槽 + 色拒 ⇒ 闩锁置真（投影据此把 hint 指回可直填格）。
          if (this._tray.freeCount === 0) this._trayFullRejected = true;
        }
        if (this._mode === 'sprint') {
          const reason = this._sprint.onRejected();
          this._emit('combo:break', { reason });
        } else {
          // [WXG-T-434] 普通模式：错色落子 = 立即断连（与冲刺 `wrong` 同语义）。
          // `ignored` 分支（占用 / 锁定）**不断连** —— 那是无效点击而非失误。
          this._breakPlaceCombo('wrong');
        }
        return false;
      }
      case 'ignored': {
        // Locked/occupied are silent (zero events, zero noise); only truly
        // invalid coordinates deserve a warning (bead-grid §6).
        if (verdict.reason === 'out-of-bounds') {
          console.warn(`[beads] placement out of bounds (${verdict.row},${verdict.col}) — ignored`);
        }
        // G7（WXG-T-152 / §1.6.7）：触发口径 = 裁决 `ignored` 且 reason ∈
        // {occupied, locked} ⇒ 极轻非惩罚反馈（仍零事件，只起表现层计时槽）。
        // out-of-bounds / no-color 不触发；真链 5c 与同格 250ms 门天然去重。
        if (verdict.reason === 'occupied' || verdict.reason === 'locked') {
          this._armDeniedFx(verdict.row, verdict.col);
        }
        return false;
      }
      default:
        return false;
    }
  }

  /** Stage completed: score bonus + time bonus (C8: before the frame's timer tick). */
  private _completeStage(): void {
    const advance = this._sprint.onStageComplete();
    this._timer.addTime(STAGE_BONUS_TIME, this._sprintCap);
    this._loadStage(advance.stageIndex);
    this._emit('sprint:stage', {
      stageIndex: advance.stageIndex,
      nextParams: advance.nextParams,
    });
  }

  /** Sprint run over: persist records and broadcast the settlement. */
  private _recordSprintEnd(): void {
    const score = this._sprint.score;
    const bestStage = this._sprint.bestStage;
    this._isNewBest = score > this._sprintBestScore;
    const save = this._save;
    if (save && this._isNewBest) {
      save.patch({
        sprintBestScore: score,
        sprintBestStage: Math.max(this._sprintBestStage, bestStage),
      });
      if (save.save()) this._onSaveWritten?.();
      this._sprintBestScore = score;
      this._sprintBestStage = Math.max(this._sprintBestStage, bestStage);
    }
    // settleScore: for a sprint run the leaderboard value IS the run score.
    this._emit('sprint:ended', { score, bestStage, settleScore: score });
  }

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

  /**
   * `[WXG-T-1153 · TODO-FLOW-06]` 引导退场统一落点：置内存标记 + 显式落盘（BD-32 判例：
   * patch 只置 dirty，杀进程 flush 前丢写 ⇒ 低频一次性直接 `save()`）。幂等：调用方已守
   * `!_onboardDone`，后续落子零 S8 写（守 §8-11「放置不触存档」）。
   */
  private _completeOnboarding(): void {
    this._onboardDone = true;
    this._save?.patch({ onboarded: true });
    if (this._save?.save()) this._onSaveWritten?.();
  }

  /**
   * `[WXG-T-1153 · TODO-FLOW-06]` 盘内直填退场门（`BoardTapRouterHost.onDirectFillCompleted`
   * 接线）：首次盘内直填落地（`placedCount > 0`）即完成引导 —— 三步闭环的「体验直填」达成。
   */
  private _onOnboardingDirectFill(placedCount: number): void {
    // [T-Fix-02 · spec §3.6] 直填落盘（BoardTapRouterHost.onDirectFillCompleted 回调）
    // = 一次成功玩家操作 ⇒ 选中停顿态复位（与落子/取回同判例）。
    if (placedCount > 0) this._resetSelectedIdle();
    if (placedCount > 0 && !this._onboardDone && this._mode === 'normal') this._completeOnboarding();
  }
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

  // #region debug-skin-panel-api 调试开关与装扮接口
  /**
   * DEBUG 缩放设定（dev/harness / Console）：直接设相机倍率，**跳过滑杆交互**。
   *
   * 用途：把「格间白线是否随缩放相位出现」从肉眼判断变成**可复现的实测**——headless
   * 截图无法点滑杆，而白线是**分数设备像素**现象（同 `zoom × dpr × 窗口宽` 的相位函数），
   * 必须能按指定倍率出图才谈得上量化。
   *
   * 与 `setDebugOutlines` 同型：**不持久化、不参与玩法、无副作用**（复用同一条
   * `setCameraZoom` + `_recomputeLayout` 路径 ⇒ 与滑杆设出的状态**完全同构**）。
   * ⛔ 越界值由 `setCameraZoom` 自带 clamp 兜住（`CAMERA_ZOOM_MIN 0.2 … MAX 2.0`）。
   *
   * 用法：`__beads.game.setZoomForDebug(1.37)` 或 harness `?game=beads&zoom=1.37`。
   */
  setZoomForDebug(zoom: number): void {
    this._board.setZoom(zoom);
  }

  /**
   * DEBUG 开关（dev/harness / Console）：开则绘制腿（`ui/play-binding.ts` → 视图）每帧在盘面叠画虚线——
   * 底图 tile 轮廓（品红，固定 `BEAD_PITCH`）与珠/槽轮廓（青，缩放 `gridCell`）。甲案后真实底图
   * `drawTargetTile` 已随相机缩放，品红框因此是「若 tile 仍不缩放会怎样」的**诊断参照**、非当前实画尺寸；
   * 与青色缩放轮廓的宽度差即曾致相邻重叠/不居中的可视化。不持久化、不参与玩法；关即零开销（view 跳过）。
   * 用法：`__beads.game.setDebugOutlines(true)` 或 harness `?game=beads&dbg=outline`。
   */
  setDebugOutlines(on: boolean): void {
    this._debugOutlines = on;
  }

  /**
   * [T-244 十八批] 切**单色齐备提示**的表达档（用户裁「几种方案都实现出来对比」）：
   * `jump` 逐列跳 / `pulse` 亮一档 / `lock` 常驻环 / `off` 全关（对照）。
   * 只换渲染通道，**不动触发时机与参与集**（`_maybeColorCue`）⇒ 四档看到的是同一件事。
   * 不持久化、不参与玩法。用法：harness `?game=beads&cue=pulse` 或 `__beads.game.setColorCueMode('lock')`。
   */
  setColorCueMode(mode: ColorCueMode): void {
    this._fx.setCue(mode);
  }

  /**
   * DEBUG 性能覆层开关（pause-settings v1.6 §2.2）：开则 view 在主循环之上叠画
   * fps / 帧耗时 / 相位 / 格距·LOD 只读诊断面板。与 `setDebugOutlines` 同走
   * snapshot 暴露，唯一差别是经 `settings.debugInfo` **持久化**（真机 QA 无
   * console / query 可用，需跨重启保留）。用法：暂停面板行 4「性能信息」或
   * `__beads.game.setDebugInfo(true)` / harness `?dbg=info`。
   */
  setDebugInfo(on: boolean): void {
    if (this._settings.values.debugInfo === on) return;
    this._frameMs = 0; // 重开时从首帧实测值重新起步，不读旧 EMA
    this._uiTick = 0; // `[WXG-T-1120]` 重开 ⇒ 下一次投影立刻刷新读数（不等降频窗口）
    // `[WXG-T-1119]` 关覆层 ⇒ 归因开关一并清零 + 帧率上限复位（否则限帧 30 会留在正式玩法里）。
    this._debugFlags = 0;
    this._services?.setPreferredFps?.(60);
    this._settings.setDebugInfo(on);
  }

  /**
   * `[WXG-T-1119]` 翻转一个性能归因位（覆层 chip 点击的唯一入口）。
   *
   * 覆层没开 ⇒ 早退 `false`（调用方照常派发 tap）；翻转成功 ⇒ `true`，调用方须**吞掉**本次点击。
   * `DBG_CAP_30` 是唯一有副作用的位：直接调平台 `setPreferredFps`（关掉回 60），
   * 用于验证「稳定 30fps 这条腿」能把「空」压掉多少。⛔ 不碰渲染管线、不持久化。
   */
  toggleDebugFlag(bit: number): boolean {
    if (!this._settings.values.debugInfo) return false;
    this._debugFlags ^= bit;
    this._services?.setPreferredFps?.((this._debugFlags & DBG_CAP_30) !== 0 ? 30 : 60);
    return true;
  }

  /**
   * 菜单安全区标定线 / 按钮命中框 / 选关格珠面区域框。与 `setDebugInfo` 一样即写档，缺字段旧档降级 false。
   *
   * `[WXG-T-1053]` **盘面珠面虚线（`_debugOutlines`）跟随本开关**：用户令「游戏中的珠面 debug
   * 虚线需要跟 debug 开关可以关闭」——旧口径它只认 `setDebugOutlines` / harness `?dbg=outline`，
   * 设置面板这行「Debug 开/关」关不掉它。赋值必须放在 early-return **之前**：guides 已是目标值时
   * 也要把虚线拨到同一档（harness 缺省 = `guides:false + outlines:true`，否则那次点击会被整体跳过）。
   */
  setDebugGuides(on: boolean): void {
    this._debugOutlines = on;
    if (this._settings.values.debugGuides === on) return;
    this._settings.setDebugGuides(on);
  }

  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通）。 */
  setDebugPlaytest(on: boolean): void {
    this._debugPlaytest = on;
  }

  /**
   * 装扮馆点卡 = **定向穿档**（WXG-T-363 · `ux-spec` v1.25 §3.8）：与暂停面板的 `cycle-skin`
   * 共用同一个 `GameSettings` 受理点（两入口状态恒一致），买断门也在彼处（options.ownsSkin）。
   * 本方法 ⛔ 判拥有态（买断闭环归 shell，它才持有 `MetaState`）；生效 = 下一帧、零过渡（§3.3 口径）。
   */
  wearSkin(skinId: string): void {
    this._settings.wearSkin(skinId);
  }

  /** 装扮馆定向穿戴珠面风格（生效 = 下一帧、零过渡）。 */
  wearBeadStyle(styleId: string): void {
    this._settings.wearBeadStyle(styleId);
  }

  /** `[WXG-T-1357]` 装扮馆定向穿戴光效主题（买断门在 `GameSettings`，生效 = 下一帧、零过渡）。 */
  wearVfxTheme(id: string): void {
    this._settings.wearVfxTheme(id);
  }

  /**
   * 调试只读口（`BeadsBootstrap` 在 `__WXG_TOUCH_DEBUG` 下暴露给探针 / 真机调试 Console）。
   *
   * 为何公开：**必须走游戏自己的命中函数与当前布局**。探针若自己重推格心/命中公式，
   * 就与真源共用了同一个错（判例 K-042），得出的「zoom≠1 命中正确」只是自证。
   * 两个方法都**无副作用**（不写状态、不发事件），且仅在调试开关下被调用。
   */
  debugHitCell(x: number, y: number): { row: number; col: number } | null {
    return this._hitGridCell(x, y);
  }

  /** 格心的设计坐标——由**当前布局**（已烘入相机）给出，与渲染层同源。 */
  debugCellCenter(row: number, col: number): { x: number; y: number } | null {
    if (row < 0 || col < 0 || row >= this._grid.rows || col >= this._grid.cols) return null;
    return { x: this._layout.colCenterX(col), y: this._layout.rowCenterY(row) };
  }

  /**
   * `[WXG-T-1109]` 是否处于**单指平移**态（越阈后、抬起前）。给宿主的运动节奏取样器判窗口用：
   * 只有这个窗口里「画面跟不上手指」才是要定性的那件事。零分配、只读两个布尔。
   */
  get dragging(): boolean {
    return this._board.tapActive && this._board.tapMoved;
  }

  /** `[WXG-T-1163]` 是否处于抬手惯性滑行态（零分配只读）。 */
  get gliding(): boolean {
    return this._board.glideSpeed > 0;
  }

  /**
   * 调试只读：**拖拽/捏合链上的闸位与相机当前值**（WXG-T-167 真机反馈「能缩放不能拖动」复现用）。
   * 不写不测；仅供 [B] 探针与真机 Console 定位「哪一步没走通」，避免靠猜（K-036）。
   */
  debugGestureState(): Record<string, number | boolean> {
    const s = this._services ? this._services.input.snapshot : null;
    return {
      tapActive: this._board.tapActive,
      tapMoved: this._board.tapMoved,
      pinched: this._board.pinched,
      isDown: !!s && s.isDown,
      isDown2: !!s && s.isDown2,
      // 拖拽位移的直接源头：pan 用 snap.dx/scale。dx 恒 0 ⇒ 断在输入层；dx 非 0 而
      // offsetX 仍 0 ⇒ 断在 `InputRouter.readFrame` 分支或 clamp（K-036：不拿猜测当定位）。
      snapX: s ? s.x : 0,
      snapY: s ? s.y : 0,
      dx: s ? s.dx : 0,
      dy: s ? s.dy : 0,
      // 逐帧累计量：避开「在固定步之外读 snapshot」的时窗假象（dx 可能已归零）。
      panFrames: this._board.dbgPan.frames,
      panDxSum: this._board.dbgPan.dxSum,
      panMovedFrames: this._board.dbgPan.movedFrames,
      zoom: this._board.camera.zoom,
      offsetX: this._board.camera.offsetX,
      offsetY: this._board.camera.offsetY,
      pinchDist0: this._board.pinchDist0,
    };
  }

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
   * G2′ 起播（`assets-spec §1.6.2a`）：`usePowerup` 只点名，本方法建队列。
   * 数组**一次性定长**分配（`SOLVER_MAX_CELLS` / ×2）⇒ 逐帧只写值。
   * 非每帧路径（道具点击帧）⇒ 允许分配。
   */
  private _armSolverFx(
    cells: readonly { row: number; col: number }[],
    type?: PowerupType,
  ): void {
    const n = cells.length < SOLVER_MAX_CELLS ? cells.length : SOLVER_MAX_CELLS;
    if (n === 0) return; // `empty`/`invalid` 已由调用方早退；防御性不建空序列
    const cellRows = new Array<number>(SOLVER_MAX_CELLS).fill(-1);
    const cellCols = new Array<number>(SOLVER_MAX_CELLS).fill(-1);
    for (let i = 0; i < n; i++) {
      cellRows[i] = cells[i]!.row;
      cellCols[i] = cells[i]!.col;
    }
    this._solverFx = {
      elapsedMs: 0,
      totalMs: solverSequenceMs(n),
      count: n,
      step: 0,
      solved: 0,
      cellRows,
      cellCols,
      landCount: 0,
      landRows: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
      landCols: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
      landSteps: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
      // `[WXG-T-1290 · spec §3.4]` 点名道具种（仅 windowRestore / randomRestore 经本队列；其余 undefined）。
      kind: type === 'windowRestore' || type === 'randomRestore' ? type : undefined,
    };
  }

  /**
   * G2′ 推进（相 A → 相 B）。**不是表现层步进**（与 `FeedbackFx.stepPresentation` / `FeedbackFx.stepPresentation` 的
   * 「不被 PAUSED 冻结」判例相反）：
   *  - `paused` ⇒ **冻结不作废**（道具已扣次，不该因一次暂停丢掉归位）；
   *  - 其他非 `playing` 相位（过关 / 失败 / 面板）⇒ 作废队列，不再动棋盘；
   *  - 逐颗执行按到点时刻 `SOLVER_HINT_MS + SOLVER_STAGGER_MS × step`，`while` 追帧
   *    （大 dt / 后台回前的多帧补齐 ⇒ 不会漏执行）；
   *  - 过关判定排在**序列末**（整条落座动画放完才进 G4 庆祝，裁定 1 同族）。
   */
  private _stepSolverFx(dt: number): void {
    const fx = this._solverFx;
    if (!fx) return;
    const phase = this._machine.current;
    if (phase === 'paused') return;
    if (phase !== 'playing') {
      this._solverFx = null;
      return;
    }
    fx.elapsedMs += Math.max(0, dt) * 1000;
    while (fx.step < fx.count) {
      if (fx.elapsedMs < SOLVER_HINT_MS + SOLVER_STAGGER_MS * fx.step) break;
      // 预警窗口内玩家可能已自行取走该珠 ⇒ 静默跳过（不警告、不补动画）。
      if (this._solveMisplaced(fx.cellRows[fx.step]!, fx.cellCols[fx.step]!, fx, fx.step)) {
        fx.solved++;
      }
      fx.step++;
    }
    if (fx.elapsedMs < fx.totalMs) return;
    this._solverFx = null;
    if (fx.solved === 0) {
      // 点名却无一可归位（几何上不应发生，除非玩家刚好全取走）⇒ 记警告供回归排查。
      console.warn(`[beads] S6 解环器点名 ${fx.count} 格、实际归位 0 格`);
      return;
    }
    // 归位后可能达成零错位 ⇒ cleared-priority（core-loop §2.2.2）。
    if (this._grid.isComplete()) {
      if (this._mode === 'sprint') this._completeStage();
      else this._machine.transition('level-clear');
    }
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
}

/** Convenience factory used by the dev harness and tests. */
export function createBeadsGame(options: BeadsGameOptions = {}): BeadsGame {
  return new BeadsGame(options);
}
// #endregion

