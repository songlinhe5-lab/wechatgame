/** 局内流程协调（Wave C5-R2a · WXG-T-1386）：开局 / 重开 / 跳关 / 复活 / 加心 / 翻倍 / 分享 / 托管闸门；
 * 权威状态留宿主（`RunFlowCoordinatorHost` getter 回指）；事件载荷 / RNG 序 / 广告时序逐行等价。 */
import { type GameServices } from '@wxgame/framework';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../config/ad-placements.js';
import { TRAY_BASE_SLOTS, TRAY_COLS, trayDisplayRowsForCapacity, trayTopY } from '../../config/tuning/board-tray.js';
import { setLiveTrayTop } from '../../config/tuning/layout.js';
import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, ASSIST_AD_EXHAUSTED_HINT } from '../../config/tuning/gameplay-scoring.js';
import { REVIVE_MAX_PER_LEVEL } from '../../config/tuning/gameplay-timer.js';
import { calmSecondsFor } from '../../config/tuning/gameplay.js';

import { levelIdOf, type BeadsLevelRaw } from '../../config/levels.js';
import type { Tray } from '../../entities/tray.js';
import type { GameTimer } from '../../systems/timer.js';
import type { ClearPanel } from '../../systems/clear-panel.js';
import type { FinishPanel } from '../../systems/finish-panel.js';
import type { SprintSettlePanel } from '../../systems/sprint-settle.js';
import type { CrashSnapshotIO } from './crash-snapshot-io.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { GameSettings } from './game-settings.js';
import type { InputRouter } from './input-router.js';
import { fireShare, requestRewardedAd } from './effects-dispatch.js';
import type { ClearCoinGrant } from '../meta-state.js';
import type { BeadsEvents, ReplayCommandArgs, ReplayCommandType } from '../beads-game-types.js';
import type { BeadsPhase, GameMode } from '../state.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { TutorialFlagKey } from '../../systems/tutorial-director.js';

/** 在飞激励广告种类（与宿主 `_adKind` 联合同形；⛔ 不反向引宿主类型）。 */
export type FlowAdKind = 'revive' | 'staminaRefill' | 'trayExpand' | 'double-coins' | 'bot-assist' | 'powerup';

/** 主类装配给流程协调器的宿主面（只读经 getter 惰性回指，写口与回调单点委派；真源一律在宿主）。 */
export interface RunFlowCoordinatorHost {
  readonly phase: BeadsPhase; readonly tray: Tray; readonly input: InputRouter;
  readonly fx: FeedbackFx; readonly settings: GameSettings; readonly timer: GameTimer;
  readonly crashIO: CrashSnapshotIO; readonly sprintSettle: SprintSettlePanel;
  readonly clearPanel: ClearPanel; readonly finishPanel: FinishPanel;
  readonly services: GameServices | null; readonly levels: readonly BeadsLevelRaw[];
  readonly starsByLevel: number[];
  readonly consumedTap: boolean; readonly replaySandbox: boolean;
  readonly assist: 'off' | 'bot'; readonly assistAdHandlers: AssistAdShape | null;
  readonly clearCoins: ClearCoinGrant | null; readonly clearDoubled: boolean;
  readonly calmOfferAvailable: boolean;
  /** `[WXG-T-1428]` Layer A 强引导是否启用（直接 `new BeadsGame` 单测为假 ⇒ 首免门与标记零影响）。 */
  readonly tutorialEnabled?: boolean;
  markTutorialFlag?(flag: TutorialFlagKey, value: boolean): void;
  readonly canStartRun?: () => boolean; readonly onStaminaRefill?: () => void;
  readonly canWatchStaminaAd?: () => boolean; readonly canWatchDoubleCoinAd?: () => boolean;
  readonly onDoubleClearCoins?: (extraCoins: number) => boolean;
  readonly onShareRequest?: () => void; readonly onAfterClearAdvance?: () => void;
  mode: GameMode; levelIndex: number; watchingAd: boolean; adKind: FlowAdKind | null;
  failHint: string; pendingRunStart: (() => boolean) | null; reviveCount: number;
  reviveBonusSec: number; calmMode: boolean; tierThisLevel: number; replayRevived: boolean;
  dailyDateKey: string; menuDailyDateKey: string | null; zenSavedLevelIndex: number | null;
  dailySavedLevelIndex: number | null; abandoned: boolean; trialArmedInRun: boolean;
  finishReturnToClear: boolean; finishNextArcOpen: boolean; debugPlaytest: boolean;
  transitionTo(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish'): void;
  resetMachine(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish'): void;
  emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void;
  showHint(text: string, ttlMs?: number, tone?: ToastTone): void;
  setupLevel(index: number): void; setupSprintRun(): void; clearTrialBeadStyle(): void;
  setAssist(mode: 'off' | 'bot'): void;
  onAdRewarded(): void; onAdDismissed(): void; onAdError(): void;
}

/** 托管激励日限句柄的结构面（与宿主 `AssistAdHandlers` 同形）。 */
interface AssistAdShape {
  readonly getAdsLeft: () => number;
  readonly consumeAd: () => boolean;
}

/** 局内流程协调器。方法序与拆分前 `#region run-flow-actions` 迁出段逐字一致。 */
export class RunFlowCoordinator {
  constructor(private readonly _host: RunFlowCoordinatorHost) {}

  /**
   * 升一档托盘容量（12 → 24 → 48，§3.4 v1.83）。**纯机制**：不发广告、不判相位，
   * 供广告发奖 / 崩溃恢复 / 测试直调。顶档后再调 ⇒ `false`。
   */
  expandTray(animate = true): boolean {
    if (this._host.mode === 'zen') return false; // [WXG-T-1189] 禅意锁 12 槽（Q2=A 双保险 API 腿）
    const prevRows = Math.ceil(this._host.tray.capacity / TRAY_COLS);
    const firstTier = this._host.tray.capacity === TRAY_BASE_SLOTS;
    if (!this._host.tray.expand()) return false;
    setLiveTrayTop(trayTopY(trayDisplayRowsForCapacity(this._host.tray.capacity, this._host.tray.canExpand)));
    // `[WXG-T-1428 · spec §3.1]` 首档首次限免：记「已使用首免」+「教程扩槽已完成」两枚持久化布尔（幂等）。
    if (firstTier && this._host.tutorialEnabled === true) {
      this._host.markTutorialFlag?.('trayExpandFirstFreeUsed', true);
      this._host.markTutorialFlag?.('tutorialTrayExpandDone', true);
    }
    // `[WXG-T-1294 · spec §3.3]` 抽屉展开：非恢复直调且非 reduceMotion 时起播 220ms 展开
    //（`CrashSnapshotIO.apply()` 走 `tray.expand()` 旧路径，不触发动画）。
    if (animate && !this._host.settings.values.reduceMotion) this._host.fx.armTrayExpand(prevRows);
    this._host.emit('tray:expanded', {});
    this._host.reportCommand('expandTray', {});
    return true;
  }

  /**
   * `btn_expand` 完整语义（§3.4 v1.83）：每升一档看一次激励视频（24→48）；首档 12→24 在无广告位或
   * Scene 3 首免未用时直开（不拉广告、不改计时）；广告失败/跳过不发奖。
   */
  requestTrayExpand(): boolean {
    if (this._host.mode === 'zen') return false; // [WXG-T-1189] 禅意零广告扩槽（Q2=A）
    if (!this._host.tray.canExpand) return false;
    if (this._host.watchingAd) return false;
    const services = this._host.services;
    if (!services) return this.expandTray(); // 无宿主服务时（纯逻辑单测）直发
    // 试玩全开模式（debugAllowed && debugPlaytest）下点击扩容直接升档，方便无广告位时实测 12/24/48 槽。
    const debugAllowed = services.env?.debugAllowed ?? true;
    if (debugAllowed && this._host.debugPlaytest) {
      return this.expandTray();
    }
    // `[WXG-T-1428 · spec §3.1]` Scene 3 首次限免门：`!trayExpandFirstFreeUsed` 时无论是否挂着
    // 激励广告位，均强制直显「首次限免」并跳过广告直触扩槽（首档 12 → 24）。
    if (
      this._host.tutorialEnabled === true
      && this._host.tray.capacity === TRAY_BASE_SLOTS
      && !this._host.fx.tutorial.trayExpandFirstFreeUsed
    ) {
      return this.expandTray();
    }
    if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.trayExpand)) {
      // 无广告位：首档 12 → 24 限免直开（24 槽为难度基准；不拉广告、不动计时）。
      if (this._host.tray.capacity === TRAY_BASE_SLOTS) return this.expandTray();
      this._host.showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      return false;
    }
    this._host.adKind = 'trayExpand';
    this._host.watchingAd = true;
    this._host.emit('iaa:click', { placement: BEADS_AD_PLACEMENTS.trayExpand }); // [WXG-T-1191] 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.trayExpand, {
      onRewarded: () => this._host.onAdRewarded(),
      onDismissed: () => this._host.onAdDismissed(),
      onError: () => this._host.onAdError(),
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
    const before = this._host.phase;
    this._host.input.handleTap(x, y);
    return this._host.phase !== before || this._host.consumedTap;
  }


  /**
   * 重开本关（`game-over` / `level-clear` 入口；普通局经 `gateRunStart` 扣 1 心）。
   * `calmMode && calmOfferAvailable` ⇒ 从容一局（1★ 时钟 ×1.20、星级封顶 1★）；未见资格静默退回普通局。
   */
  /**
   * `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场起播（`reduceMotion` 跳过；供 `BeadsShell`
   * 三入口与 `retryLevel()` / 下一关装配后调用；`init()` 与裸 `goToLevel()` 不触发）。
   */
  armLevelEnterCurtain(): void {
    if (!this._host.settings.values.reduceMotion) this._host.fx.armLevelEnterCurtain();
  }

  retryLevel(calmMode = false): boolean {
    if (this._host.phase !== 'game-over' && this._host.phase !== 'level-clear') return false;
    // §3.14：普通局重开 = 新局开局，扣 1 心；0 心 → 看广告加心再重试（冲刺消耗不冻结，不设门）。
    // gate 回调透传 `calmMode`（续体不丢从容意图）；回调执行仍经 `calmMode && calmOfferAvailable` 重验。
    if (this._host.mode === 'normal' && !this.gateRunStart(() => this.retryLevel(calmMode))) return false;
    const useCalm = calmMode && this._host.calmOfferAvailable;
    this._host.watchingAd = false;
    this._host.failHint = '';
    // [WXG-T-1191] 重玩本关 = 本局结束 ⇒ 单局试用回退（§3.4.1；⛔ 动 settings/存档）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    this._host.sprintSettle.close(); // 冲刺结算淡出由 `update()` 跑完（与其余面板同判例）
    if (this._host.mode !== 'zen' && this._host.mode !== 'daily') this._host.crashIO.clear(); // D-03：重开本局 ⇒ 旧快照失效；[WXG-T-1189/1190] 禅意/每日不清普通关残局
    if (this._host.mode === 'sprint') {
      this._host.calmMode = false; // 冲刺恒非从容局（§3.5 隔离）
      this._host.setupSprintRun();
    } else {
      this._host.setupLevel(this._host.levelIndex); // 装配内已按普通局置 `_calmMode = false`
      if (useCalm) {
        // 从容一局覆写（§3.5 v2.23）：档位钉 1★、时钟 = `calmSecondsFor`（`_debugPlaytest`
        // 5× 倍率叠在其上，口径同 `baseSec` 腿）。连败记账已由装配（同关 key）保留。
        this._host.calmMode = true;
        this._host.tierThisLevel = 1;
        const calmLevel = this._host.levels[this._host.levelIndex]!;
        const debugAllowed = this._host.services?.env?.debugAllowed ?? true;
        const calmSec = calmSecondsFor(calmLevel.time, calmLevel.starTierK);
        this._host.timer.reset(debugAllowed && this._host.debugPlaytest ? Math.max(300, calmSec * 5) : calmSec);
      }
    }
    this._host.transitionTo('playing');
    this.armLevelEnterCurtain();
    return true;
  }

  /**
   * 回主菜单 = **弃本局**（EP13-S3）：置弃局标 ⇒ 在途/后续广告发奖不得复活旧棋盘。
   * 下次新局装配（`goToLevel`/retry/restart）自动清除。
   */
  abandonRun(): void {
    this._host.abandoned = true;
  }

  /**
   * `[WXG-T-452]` 回主菜单完整弃局腿：弃局标 + `reset('playing')` 先收面板链（防 `syncPhase` 把暂停面板压回栈顶）；
   * 回菜单后 `play.update` 不跑；下次 `goToLevel` 照常 `reset('playing')` 装配新局。
   */
  exitToMenu(): void {
    // [WXG-T-1191] 回主菜单 = 离局 ⇒ 单局试用回退（§3.4.1；仅已进过本局的试用受扰）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    if (this._host.mode === 'zen') {
      this._host.mode = 'normal';
      if (this._host.zenSavedLevelIndex !== null) this._host.levelIndex = this._host.zenSavedLevelIndex;
      this._host.zenSavedLevelIndex = null;
    } else if (this._host.mode === 'daily') {
      this._host.mode = 'normal';
      if (this._host.dailySavedLevelIndex !== null) this._host.levelIndex = this._host.dailySavedLevelIndex;
      this._host.dailySavedLevelIndex = null;
      this._host.dailyDateKey = '';
    }
    this._host.resetMachine('playing');
    this._host.abandoned = true;
  }

  /**
   * Fail-page 续时: load + show the fail-continue placement. Stays in
   * GAME_OVER until `onRewarded`. Sprint / cap / in-flight show → no-op.
   */
  /** 激励入口可用态（WXG-T-470 · X-07 选 B）：宿主已配置真广告位。未声明语义的平台（web/node/harness）`?? true` 保旧演示语义。 */
  reviveAdUsable(): boolean {
    // WXG-T-470 X-07「无广告位 ⇒ 只出重试钮」的真机生效版（WXG-T-1268）：
    // 旧实现只查 API 存在（真机恒 true），未配位时复活钮仍显示 ⇒ 假入口。
    return isPlacementAdUsable(this._host.services, BEADS_AD_PLACEMENTS.failContinue);
  }

  /** 复活钮显隐真源：次数未用 && 广告位可用——无广告位 ⇒ 只出「重试」（无「点不出广告」的假入口）。 */
  reviveAvailable(): boolean {
    return this._host.reviveCount < REVIVE_MAX_PER_LEVEL && this.reviveAdUsable();
  }

  requestRevive(): boolean {
    if (this._host.phase !== 'game-over') return false;
    if (this._host.mode !== 'normal') return false;
    if (this._host.reviveCount >= REVIVE_MAX_PER_LEVEL) return false;
    if (this._host.watchingAd) return false;
    const services = this._host.services;
    if (!services) return false;
    if (
      services.platform.isMiniGame &&
      services.capabilities?.ads &&
      !services.capabilities.ads.isPlacementEnabled(BEADS_AD_PLACEMENTS.failContinue)
    ) {
      this._host.failHint = '即将开放';
      return false;
    }
    this._host.failHint = '';
    this._host.adKind = 'revive';
    this._host.watchingAd = true;
    this._host.emit('iaa:click', {
      placement: BEADS_AD_PLACEMENTS.failContinue,
      levelId: levelIdOf(this._host.levels[this._host.levelIndex]!),
    }); // [WXG-T-1191] 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.failContinue, {
      onRewarded: () => this._host.onAdRewarded(),
      onDismissed: () => this._host.onAdDismissed(),
      onError: () => this._host.onAdError(),
    });
    if (this._host.watchingAd) return true;
    if (this._host.phase !== 'game-over') return true;
    this._host.failHint = '即将开放';
    return false;
  }

  /**
   * `[WXG-T-1191 · TODO-MT-05]` 结算「▶ 2× 领豆」钮显隐/可点**单源真值**（spec §3.3.1）：
   * 普通局 + 结算相位 + 本次实发豆且未触复刷封顶 + 本局未翻倍 + 日限余量
   * （`_canWatchDoubleCoinAd`，无 shell ⇒ 不设门）+ 宿主有真激励位（无位 ⇒ 不露假入口，
   * 同 `fail-continue` / `tray-expand` 判例）。视图 / 命中 / 事件三门禁共用本 getter。
   */
  get clearDoubleAvailable(): boolean {
    if (this._host.mode !== 'normal') return false;
    if (this._host.phase !== 'level-clear') return false;
    const grant = this._host.clearCoins;
    if (!grant || grant.coins <= 0 || grant.capped) return false;
    if (this._host.clearDoubled) return false;
    if (this._host.canWatchDoubleCoinAd && !this._host.canWatchDoubleCoinAd()) return false;
    // 位级守卫收拢（WXG-T-1268）：2× 用**自己的位**（clear-double-coins）查配置，
    // ⛔ 不再借 `_reviveAdUsable`（那是 fail-continue 的位）。
    if (!isPlacementAdUsable(this._host.services, BEADS_AD_PLACEMENTS.clearDoubleCoins)) return false;
    return true;
  }

  /**
   * `[WXG-T-1191]` 结算「▶ 2× 领豆」：拉 `clear-double-coins` 激励视频（⛔ 不关结算面板）；
   * 发奖路由见 {@link _onAdRewarded} 的 `double-coins` 腿。未受理 ⇒ false（钮此时应已不可见）。
   */
  requestDoubleCoins(): boolean {
    if (!this.clearDoubleAvailable) return false;
    if (this._host.watchingAd) return false;
    const services = this._host.services;
    if (!services || !this._host.onDoubleClearCoins) return false;
    const grant = this._host.clearCoins!;
    this._host.adKind = 'double-coins';
    this._host.watchingAd = true;
    this._host.emit('iaa:click', {
      placement: BEADS_AD_PLACEMENTS.clearDoubleCoins,
      levelId: levelIdOf(this._host.levels[this._host.levelIndex]!),
      coins: grant.coins,
    });
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.clearDoubleCoins, {
      onRewarded: () => this._host.onAdRewarded(),
      onDismissed: () => this._host.onAdDismissed(),
      onError: () => this._host.onAdError(),
    });
    return true;
  }

  /**
   * 新局开局体力闸门（§3.14）。无 shell（`_canStartRun` 未注入）→ 恒放行（独立 BeadsGame
   * 后向兼容）；扣心成功 → 放行；0 心被拒 → 触发广告加心激励位（{@link _requestStaminaRefill}），
   * 本次调用返回 false（停在原面板，广告发奖后经挂起续体重放）。
   */
  gateRunStart(proceed: () => boolean): boolean {
    if (!this._host.canStartRun) return true;
    if (this._host.canStartRun()) return true;
    this.requestStaminaRefill(proceed);
    return false;
  }

  /**
   * 0 心重试的广告加心位（§3.11 第二 live 位）：加载 `stamina-refill` 位并挂起 run-start
   * 续体；发奖路由见 {@link _onAdRewarded}（加心 → 重放 retry/restart，此时闸门扣 1 心成功）。
   * 无广告位 / 无 shell 加心回调 → 无副作用（被拒即停在面板，可再点或等自然恢复）。
   */
  requestStaminaRefill(proceed: () => boolean): void {
    if (this._host.watchingAd) return;
    const services = this._host.services;
    if (!services || !this._host.onStaminaRefill) return;
    // §3.14 v1.99 闸门 = 仅日限：不可加心时不拉广告（避免「看完啥也没有」）。
    if (this._host.canWatchStaminaAd && !this._host.canWatchStaminaAd()) return;
    if (
      services.platform.isMiniGame &&
      services.capabilities?.ads &&
      !services.capabilities.ads.isPlacementEnabled(BEADS_AD_PLACEMENTS.staminaRefill)
    ) {
      return;
    }
    this._host.failHint = '';
    this._host.adKind = 'staminaRefill';
    this._host.pendingRunStart = proceed;
    this._host.watchingAd = true;
    this._host.emit('iaa:click', { placement: BEADS_AD_PLACEMENTS.staminaRefill }); // [WXG-T-1191] 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.staminaRefill, {
      onRewarded: () => this._host.onAdRewarded(),
      onDismissed: () => this._host.onAdDismissed(),
      onError: () => this._host.onAdError(),
    });
  }

  /** From the FINISH screen: close finish overlay and return to the underlying clear panel. */
  closeFinish(): boolean {
    if (this._host.phase !== 'finish') return false;
    this._host.finishReturnToClear = true;
    this._host.finishPanel.close();
    this._host.transitionTo('level-clear');
    return true;
  }

  /**
   * `[WXG-T-1321]` FINISH 主钮「进入下一章」（门票达成档，ux-spec §3.6 方案甲）：直达下一章首关。
   * 语义同过关面板「下一关」推进腿（不扣心、进门帘），⛔ 不走 `_gateRunStart`（那是重玩腿）。
   */
  enterNextArc(): boolean {
    if (this._host.phase !== 'finish' || !this._host.finishNextArcOpen) return false;
    const next = this._host.levelIndex + 1;
    if (next >= this._host.levels.length) return false;
    // [WXG-T-1191] 进下一章 = 离本局 ⇒ 单局试用回退（§3.4.1，先清再装配防续臂）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    this._host.finishPanel.close();
    this._host.clearPanel.close();
    this._host.levelIndex = next;
    this._host.setupLevel(next);
    this._host.transitionTo('playing');
    this.armLevelEnterCurtain();
    this._host.onAfterClearAdvance?.(); // 进章自然断点（shell 评估，§3.5.3，与推进腿同律）
    return true;
  }

  /** From the FINISH screen: replay the whole normal campaign from level 1. */
  restartRun(): boolean {
    if (this._host.phase !== 'finish') return false;
    // §3.14：整轮重玩 = 新局开局，扣 1 心；0 心 → 看广告加心再重试。
    if (!this.gateRunStart(() => this.restartRun())) return false;
    // [WXG-T-1191] 整轮重玩 = 离局 ⇒ 单局试用回退（§3.4.1）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    this._host.mode = 'normal';
    this._host.zenSavedLevelIndex = null; // [WXG-T-1189] 整轮重玩 ⇒ 禅意游标缓存作废
    this._host.dailySavedLevelIndex = null; // [WXG-T-1190] 整轮重玩 ⇒ 每日游标缓存作废
    this._host.dailyDateKey = '';
    this._host.crashIO.clear(); // D-03：整轮重玩 ⇒ 旧快照失效
    this._host.finishPanel.close(); // 淡出由 `update()` 跑完（与结算面板同判例）
    this._host.levelIndex = 0; // P0-1：重玩本章 ⇒ 回第 1 关（`_setupLevel` 不移动游标）
    this._host.setupLevel(0);
    this._host.transitionTo('playing');
    return true;
  }

  /**
   * 分享按钮点击（WXG-T-405）：透传给效果派发模块（`effects-dispatch.ts::fireShare`）。
   * 宿主无分享能力（Node/harness）静默 noop、分享抛错吞掉、卡片内容注释均随迁移住该模块。
   */
  share(): void {
    // [WXG-T-1187] 壳层注入 ⇒ 动态海报管线；缺省仍走静态 `fireShare`（独立单测 100% 兼容）。
    if (this._host.onShareRequest) {
      this._host.onShareRequest();
      return;
    }
    if (!this._host.services) return;
    fireShare(this._host.services);
  }

  /** Level jump for level-select UI / harness / tests (normal mode). */
  goToLevel(index: number): void {
    // [WXG-T-1191 · T-Fix-01] 局内直跳 = 离本局 ⇒ 单局试用回退（spec Q2=A，防无限白嫖）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    this._host.mode = 'normal';
    this._host.zenSavedLevelIndex = null; // [WXG-T-1189] 主线装配 ⇒ 禅意游标缓存作废
    this._host.dailySavedLevelIndex = null; // [WXG-T-1190] 主线装配 ⇒ 每日游标缓存作废
    this._host.dailyDateKey = '';
    const clamped = Math.max(0, Math.min(index, this._host.levels.length - 1));
    this._host.levelIndex = clamped;
    this._host.crashIO.clear(); // D-03：跳关 ⇒ 旧快照失效
    this._host.setupLevel(clamped);
    this._host.resetMachine('playing');
  }

  /**
   * `[WXG-T-1189 · TODO-MT-03]` 以「禅意无倒计时」模式装配指定关（免体力、
   * 零存档/星/豆/榜单/崩溃快照/回放/LV-04 校准样本污染）。进禅意前缓存主线游标，
   * `exitToMenu()` 还原（spec §3.1）。⛔ 不清 `_crashIO`（普通关残局归普通关）。
   */
  startZenLevel(index: number): void {
    const idx = Number.isFinite(index) ? Math.floor(index) : 0;
    const clamped = Math.max(0, Math.min(idx, this._host.levels.length - 1));
    if (this._host.mode !== 'zen') this._host.zenSavedLevelIndex = this._host.levelIndex;
    this._host.mode = 'zen';
    this._host.levelIndex = clamped;
    this._host.setupLevel(clamped);
    this._host.resetMachine('playing');
  }

  /** 开局日期快照（跨午夜通关仍按开局键入账，spec §6 Scenario 5）；非每日局 ⇒ `''`。 */
  get dailyDateKey(): string {
    return this._host.dailyDateKey;
  }

  /** `[WXG-T-1190]` 壳层菜单投影同步当日键（热路径零分配 ⇒ 只在菜单开/跨日时调用）。 */
  syncDailyDateKey(key: string): void {
    this._host.menuDailyDateKey = key;
  }

  /**
   * `[WXG-T-1190 · TODO-MT-04]` 以「每日同图挑战」模式装配指定关（免体力、
   * 公平 1★ 标准时钟、零主线星/首通/品质分/解锁/存档/崩溃快照/回放/LV-04 污染）。
   * 进每日前缓存主线游标，`exitToMenu()` 还原；`dateKeyStr` = 壳层当日键（开局冻结）。
   * ⛔ 不清 `_crashIO`（普通关残局归普通关）。
   */
  startDailyLevel(index: number, dateKeyStr: string): void {
    const idx = Number.isFinite(index) ? Math.floor(index) : 0;
    const clamped = Math.max(0, Math.min(idx, this._host.levels.length - 1));
    if (this._host.mode !== 'daily') this._host.dailySavedLevelIndex = this._host.levelIndex;
    this._host.mode = 'daily';
    this._host.dailyDateKey = dateKeyStr;
    this._host.levelIndex = clamped;
    this._host.setupLevel(clamped);
    this._host.resetMachine('playing');
  }

  /**
   * **回放影子上下文**（EP15-S3 / ADR-0038 DEC-2-6）：只在 `replaySandbox` 实例上
   * 生效；在**内存镜像**写入 `starsBefore`（三档时钟）并登记本局「已续时」标。
   * 必须在目标关 `goToLevel` **之前**调用（`_setupLevel` 按镜像算档位）。
   * ⛔ 写档、⛔ 影响真实账号星账。
   */
  applyReplayContext(ctx: { levelIndex: number; starsBefore: number; revived: boolean }): boolean {
    if (!this._host.replaySandbox) return false;
    const index = Math.max(0, Math.min(Math.floor(ctx.levelIndex), this._host.levels.length - 1));
    const stars = Number.isFinite(ctx.starsBefore) ? Math.max(0, Math.floor(ctx.starsBefore)) : 0;
    while (this._host.starsByLevel.length < this._host.levels.length) this._host.starsByLevel.push(0);
    this._host.starsByLevel[index] = stars;
    this._host.replayRevived = ctx.revived === true;
    return true;
  }

  /**
   * **影子续时注入**（EP15-S3 / DEC-3 的 `revive` 系统时间线事件）：复刻
   * `_continueFromReward` 的加时语义，但**不经广告 / 不写任何外部状态**。
   * 只在 `replaySandbox` 且当前 `game-over` 时生效。
   */
  applySandboxRevive(bonusSec: number): boolean {
    if (!this._host.replaySandbox) return false;
    if (this._host.phase !== 'game-over') return false;
    if (!Number.isFinite(bonusSec) || bonusSec <= 0) return false;
    const cap = Math.max(this._host.timer.total, bonusSec);
    this._host.timer.addTime(bonusSec, cap);
    this._host.reviveBonusSec += bonusSec;
    this._host.reviveCount = 1; // `revived` 布尔口径（多本次数只影响广告入口，影子无广告）
    this._host.failHint = '';
    this._host.transitionTo('playing');
    return true;
  }

  /** Enter a fresh sprint run (endless ladder). */
  startSprint(): void {
    this._host.mode = 'sprint';
    this._host.crashIO.clear(); // D-03：开新冲刺 run ⇒ 旧快照失效
    this._host.setupSprintRun();
    this._host.resetMachine('playing');
  }

  /**
   * `[WXG-T-1248]` 托管开关统一入口（暂停面板活路由 + 设置 overlay 既有通道共用）：
   * - 托管中 ⇒ 免费关闭（不扣次，spec §3.4）；
   * - 未注入日限句柄 ⇒ 免费开启（独立 `BeadsGame` 单测 / 旧宿主兼容档）；
   * - 注入句柄：余 0 ⇒ 轻提示「今日托管次数已用完」拒拉广告；有余 ⇒ 拉 `bot-assist`
   *   激励视频，领奖腿（`_onAdRewarded`）扣次 + 开托管 + 自动恢复 `PLAYING`。
   */
  handleToggleAssist(): void {
    if (this._host.assist === 'bot') {
      this._host.setAssist('off');
      return;
    }
    const handlers = this._host.assistAdHandlers;
    if (handlers === null) {
      this._host.setAssist('bot'); // 未注入句柄：保留免费开关兼容档
      return;
    }
    if (handlers.getAdsLeft() <= 0) {
      this._host.showHint(ASSIST_AD_EXHAUSTED_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      return;
    }
    const services = this._host.services;
    if (!services || this._host.watchingAd) return;
    if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.botAssist)) return;
    this._host.adKind = 'bot-assist';
    this._host.watchingAd = true;
    this._host.emit('iaa:click', { placement: BEADS_AD_PLACEMENTS.botAssist }); // 漏斗
    requestRewardedAd(services, BEADS_AD_PLACEMENTS.botAssist, {
      onRewarded: () => this._host.onAdRewarded(),
      onDismissed: () => this._host.onAdDismissed(),
      onError: () => this._host.onAdError(),
    });
  }

  /** Leave sprint back to the normal campaign at the current level. */
  startNormal(): void {
    this._host.mode = 'normal';
    this._host.sprintSettle.close(); // 「返回关卡」出口：面板退场（§3.5 左列副钮）
    this.goToLevel(this._host.levelIndex);
  }
}
