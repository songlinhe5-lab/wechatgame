/**
 * F5c(WXG-T-1413) · 运行态容器 · RunStateProgress——`beads-game.ts` 字段袋拆出的存档/进度/回调注入态，
 * 纯状态数据（⛔ 方法 / ⛔ 反引宿主 / ⛔ 袋间 runtime 互引）；宿主持袋并编排，
 * 协调器与 wiring 经窄接口（`t._progress.字段`）读写。
 */
import { SAVE_KEY, type BeadsSave, type FirstClearRecord } from '../save-schema.js';
import { DEFAULT_TUNING, validatedSprintTime } from '../../config/tuning/gameplay-scoring.js';
import type { PowerupType } from '../../config/tuning/gameplay-powerups.js';
import type { ArtisanOrderKind } from '../../systems/clear-panel.js';
import type { ClearCoinGrant } from '../meta-state.js';
import type { SaveManager } from '@wxgame/framework';
import type {
  BeadsGameOptions,
  ReplayCommandArgs,
  ReplayCommandType,
} from '../beads-game-types.js';

/** 宿主文件内定义的 `AssistAdHandlers`（⛔ 反引 `beads-game.js` ⇒ 结构等价本地副本，同 wiring 惯例）。 */
interface AssistAdHandlers {
  readonly getAdsLeft: () => number;
  readonly consumeAd: () => boolean;
}

export class RunStateProgress {
  /** 弃局标（EP13-S3）：`showMenu`（暂停次钮回主菜单）置真，新局装配（两装配入口共经 */
  _abandoned = false;

  /** `[WXG-T-1248]` 托管激励日限句柄（壳层注入 `MetaState` 日计数）。`null` = 未注入 */
  _assistAdHandlers: AssistAdHandlers | null = null;

  /** `[WXG-T-1291 · spec §3.4]` 每关历史最高连击账内存镜像（存档 `bestComboByUid`）。 */
  _bestComboByUid: Record<string, number> = {};

  /** 跨章推进闸门（options.canAdvanceAcrossArc；无 shell 时 undefined ⇒ 不设门、行为逐字不变）。 */
  readonly _canAdvanceAcrossArc?: (fromIndex: number, toIndex: number) => boolean;

  /** 新局开局体力闸门（options.canStartRun；无 shell 时 undefined ⇒ 不设门）。 */
  readonly _canStartRun?: () => boolean;

  /** `[WXG-T-1191]` 结算 2× 领豆日限闸门（options.canWatchDoubleCoinAd；§3.11 v2.16，无 shell ⇒ 不设门）。 */
  readonly _canWatchDoubleCoinAd?: () => boolean;

  /** 广告加心是否还可用（options.canWatchStaminaAd；§3.14 v1.99 闸门 = 仅日限，无 shell 时 undefined ⇒ 不设门）。 */
  readonly _canWatchStaminaAd?: () => boolean;

  /** `[WXG-T-1191]` 本次结算是否已 2× 领豆（`level-clear` onEnter 复位；防同局二次翻倍，§3.3.3）。 */
  _clearDoubled = false;

  /** [WXG-T-1186] 墙钟注入；默认 Date.now。 */
  readonly _clock: () => number;

  _dailyDateKey = '';

  /** `[WXG-T-1190 · TODO-MT-04]` 每日挑战：主线游标缓存（同禅意判例）与**开局日期快照** */
  _dailySavedLevelIndex: number | null = null;

  /** `[WXG-T-923]` 本次 FINISH 是否 = 全部开放内容通关（标题分档：全部通关 / 本章通关）。 */
  _finishAllClear = false;

  /** P0-1 本章收尾：FINISH 总览展示到哪一关（0-based，含）。`-1` = 未进本章结算 */
  _finishEndIndex = -1;

  /** `[WXG-T-1321]` FINISH 主钮门票档（进 FINISH 时按 S-4 同闸门判定；快照 + `FinishPanel.setNextArcOpen` 双消费）。 */
  _finishNextArcOpen = false;

  _finishReturnToClear = false;

  /** 已触发过入场音效的**关数**（每关一次，逐关 150ms）。 */
  _finishRowsAnnounced = 0;

  /** `[WXG-T-923]` 通关画面总览首行下标（0-based）；`-1` = 未进章末结算（退回全表口径）。 */
  _finishStartIndex = -1;

  /** [WXG-T-1186] 首通纪念账镜像；仅首通写一次，BOOT / 云合并时整体装载。 */
  _firstClearByUid: Record<string, FirstClearRecord> = {};

  /** `[WXG-T-1262]` 余额读数腿（options.getPowerupBalance；无 shell 时 undefined ⇒ 0）。 */
  readonly _getPowerupBalance?: () => number;

  _isNewBest = false;

  /** EP15-S4：回放入口可用判定 / 点击回调（壳层注入；游戏侧零录像真源）。 */
  readonly _isReplayAvailable?: () => boolean;

  _lastPlayedIndex = 0;

  /** 解锁位 / 续玩位的 **0-based 下标镜像**（S-2b / DEC-7）：身份 token 只住档内， */
  _maxUnlockedIndex = 0;

  /** 测试专用开关：见 {@link BeadsGameOptions.noBootAssembly}。 */
  readonly _noBootAssembly: boolean;

  /** `[WXG-T-1191]` 任意激励看完发奖通知（options.onAdRewardedAny；shell → 插屏频控 `recordRewardedAd`，§3.11 v2.16 协同注）。 */
  readonly _onAdRewardedAny?: () => void;

  /** `[WXG-T-1191]` 结算推进腿后的自然断点通知（options.onAfterClearAdvance；shell 侧插屏评估，非阻断）。 */
  readonly _onAfterClearAdvance?: () => void;

  /** `[WXG-T-1231]` 匠人徽记落账回调（shell 转 `MetaState.recordArtisanOrder`；返回 true = 首通）。 */
  readonly _onArtisanOrderComplete?: (levelId: string, kind: ArtisanOrderKind) => boolean;

  /** 录制钩子（options.onCommandApplied；无 = 不上报）。 */
  readonly _onCommandApplied?: (type: ReplayCommandType, args: ReplayCommandArgs, elapsedMs: number) => void;

  /** `[WXG-T-1190]` 每日首通/复刷回调（shell 落账 + 高分上报；返回奖励行供面板显示）。 */
  readonly _onDailyClear?: (dateKey: string, settleScore: number, stars: number) => ClearCoinGrant | null | undefined;

  /** `[WXG-T-1191]` 结算 2× 发豆回调（options.onDoubleClearCoins；shell → `MetaState.grantDoubleClearCoins`，返回是否受理）。 */
  readonly _onDoubleClearCoins?: (extraCoins: number) => boolean;

  /** 暂停面板「回主菜单」回调（options.onMenuRequest；无 shell 时 undefined）。 */
  readonly _onMenuRequest?: () => void;

  /** `[WXG-T-1360]` 结算「去装扮」快捷钮回调（options.onOpenSkinsFromClear）。 */
  readonly _onOpenSkinsFromClear?: () => void;

  /** 免费腿用掉即落档（options.onPowerupFreeSpent；无 shell 时 undefined ⇒ 不落档）。 */
  readonly _onPowerupFreeSpent?: (depleted: Readonly<Record<PowerupType, boolean>>) => void;

  readonly _onReplayRequest?: () => void;

  readonly _onSaveWritten?: () => void;

  /** `[WXG-T-1360]` 结算「寄明信片」分享钮回调（options.onShareClearPostcard）。 */
  readonly _onShareClearPostcard?: () => void;

  /** [WXG-T-1187] 通关页「炫耀」回调（options.onShareRequest；无 shell 时 undefined ⇒ 走 fireShare）。 */
  readonly _onShareRequest?: () => void;

  /** 广告加心发奖回调（options.onStaminaRefill；无 shell 时 undefined）。 */
  readonly _onStaminaRefill?: () => void;

  /** `[WXG-T-1335 P3-C4]` 禅意通关轻量回调（仅 zen 非回放沙箱触发；壳层推进备料单/印章，⛔ 不发豆不写档）。 */
  readonly _onZenClear?: () => void;

  _onboardDone = true;

  /** `[WXG-T-1153]` 自主退场计数：本关经托盘成功落子的**颗数**（`_setupLevel` 复位）。 */
  _onboardPlacedBeads = 0;

  /** `[WXG-T-1153]` 自主退场计数：本关经托盘成功落子的**组数**（`_setupLevel` 复位）。 */
  _onboardPlacedGroups = 0;

  /** 皮肤买断拥有态（options.ownsSkin；WXG-T-363）：无 shell 时 `undefined` ⇒ **不设门**， */
  readonly _ownsSkin?: (skinId: string) => boolean;

  /** `[WXG-T-1357]` 光效主题买断拥有态（options.ownsVfxTheme；无 shell 时 undefined ⇒ 不设门）。 */
  readonly _ownsVfxTheme?: (vfxThemeId: string) => boolean;

  /** Why we entered PAUSED (WXG-T-055 D-04). `null` outside PAUSED. */
  _pauseIntent: 'manual' | 'system' | null = null;

  /** 0 心被拒时挂起的 run-start 续体（广告加心后重放 retry/restart）。 */
  _pendingRunStart: (() => boolean) | null = null;

  /** 影子上下文：本局是否「已续时」（`applyReplayContext` 注入，`_setupLevel` 消费一次）。 */
  _replayRevived = false;

  /** 回放影子沙箱（options.replaySandbox；缺省 false）。见 `beads-game-types.ts`。 */
  readonly _replaySandbox: boolean;

  /** Seconds of fail-page bonus still attached to the playable clock. */
  _reviveBonusSec = 0;

  _save: SaveManager<BeadsSave> | null = null;

  readonly _saveKey: string;

  /** 每关**历史最佳品质分**（C7 结算分，ADR-0035 §3.2.1 ①；Q1 = B 品质分单榜）。 */
  _settleBestByUid: Record<string, number> = {};

  _sprintBestScore = 0;

  _sprintBestStage = 0;

  /** Validated sprint run length = also the stage-bonus cap (C1 + §8-7). */
  _sprintCap = DEFAULT_TUNING.sprintTime;

  _stageIndex = 0;

  /** 心流 combo 加时实际到账累计（`[WXG-T-1317]`；清色奖秒已删除，本账只记 combo 加时）。 */
  _starJudgeBonusSec = 0;

  /** `[WXG-T-1191]` 试用是否已随本局进入 `playing`（离局腿据此回退；菜单刚设未进局 ⇒ 不清，§3.4.1）。 */
  _trialArmedInRun = false;

  /** `[WXG-T-1191]` 单局试用珠面 id（纯内存体验态，⛔ 写档 / ⛔ 写 settings，§3.4.1）。 */
  _trialBeadStyle: string | null = null;

  /** `[WXG-T-1189 · TODO-MT-03]` 主线游标保护：进入禅意前缓存普通关 `levelIndex`， */
  _zenSavedLevelIndex: number | null = null;
  constructor(options: BeadsGameOptions = {}) {
    this._clock = options.clock ?? (() => Date.now());
    this._saveKey = options.saveKey ?? SAVE_KEY;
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
    this._getPowerupBalance = options.getPowerupBalance;
    this._onPowerupFreeSpent = options.onPowerupFreeSpent;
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
    this._sprintCap = validatedSprintTime(options.sprintTime);
    if (options.sprintTime !== undefined && this._sprintCap !== options.sprintTime) {
      // C1: out-of-range override rejected, fall back to the frozen default.
      console.warn(
        `[beads] sprintTime ${options.sprintTime} outside [90, 120] — using ${this._sprintCap}`,
      );
    }
  }
}
