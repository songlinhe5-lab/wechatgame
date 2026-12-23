/**
 * 面板 / 好友榜 / 广告发奖与调试装扮协调（协作模块）—— 自 `beads-game.ts`
 * `#region panels-rank-ad`（不含面板动作派发 `_applyPanelAction`，其留宿主）与
 * `#region debug-skin-panel-api` 调试装扮段抽出（Wave C5-R2a · WXG-T-1386，pure-refactor）。
 * 权威状态（面板实例 / 广告账 / 结算时钟 / 调试位）仍留宿主，经 Host 接口惰性回指；
 * 跨协调器（道具域 / 流程域）交互一律经宿主。方法名保留拆分前原样（含 `_` 前缀）。
 */
import {
  canAuthorizeOpenData, type GameServices, type ModalLifecycle, type OpenDataAuthProvider,
  type OpenDataProvider, type RankBoard,
} from '@wxgame/framework';
import { BEADS_AD_PLACEMENTS } from '../../config/ad-placements.js';
import { AUDIO_CLIP_REJECT, AUDIO_CLIP_REVIVE_OK, AUDIO_CLIP_STAR, AUDIO_CLIP_UI_TAP } from '../../config/tuning/audio.js';
import type { GridLayout } from '../../config/tuning/board-camera.js';
import { POWERUP_BUY_DENIED_HINT, type AllPowerupType, type PowerupLevel, type PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, ASSIST_AD_EXHAUSTED_HINT } from '../../config/tuning/gameplay-scoring.js';
import { REVIVE_MAX_PER_LEVEL, reviveBonusFor } from '../../config/tuning/gameplay-timer.js';
import { DESIGN_H } from '../../config/tuning/layout.js';
import { arcRangeOfLevel, isBossLevelId } from '../../config/tuning/menu-wall.js';

import { levelIdOf, type BeadsLevelRaw } from '../../config/levels.js';
import type { BeadGrid } from '../../entities/grid.js';
import { hitClearPanel } from '../../systems/clear-panel.js';
import type { ClearPanel } from '../../systems/clear-panel.js';
import type { FinishPanel } from '../../systems/finish-panel.js';
import type { RankPanel, RankPanelAction, RankPanelView } from '../../systems/rank-panel.js';
import type { GameTimer } from '../../systems/timer.js';
import type {
  PowerupSystem, MisplacedBead, PowerupInputs, PowerupOutcome,
} from '../../systems/powerups.js';
import type { BoardCameraController } from './board-camera-controller.js';
import { DBG_CAP_30 } from '../../config/debug-flags.js';
import type { ControlMap } from './control-map.js';
import type { CrashSnapshotIO } from './crash-snapshot-io.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { GameSettings } from './game-settings.js';
import type { ClearCoinGrant } from '../meta-state.js';
import type { BeadsEvents } from '../beads-game-types.js';
import type { BeadsPhase, ColorCueMode, GameMode } from '../state.js';
import type { ToastTone } from '../../view/toast-view.js';

/** 在飞激励广告种类（与宿主 `_adKind` 联合同形；⛔ 不反向引宿主类型）。 */
export type AdFlowKind = 'revive' | 'staminaRefill' | 'trayExpand' | 'double-coins' | 'bot-assist' | 'powerup';

/** 托管激励日限句柄的结构面（与宿主 `AssistAdHandlers` 同形）。 */
interface AssistAdShape {
  readonly getAdsLeft: () => number;
  readonly consumeAd: () => boolean;
}

/** 主类装配给本协调器的宿主面（只读经 getter 惰性回指，写口与回调单点委派；真源一律在宿主）。 */
export interface PanelsRankAdCoordinatorHost {
  readonly phase: BeadsPhase; mode: GameMode; levelIndex: number;
  readonly services: GameServices | null; readonly settings: GameSettings;
  readonly fx: FeedbackFx; readonly timer: GameTimer; readonly grid: BeadGrid;
  readonly layout: GridLayout; readonly board: BoardCameraController;
  readonly capsuleBottom: number; readonly lastStars: number; readonly clearIsNewBest: boolean;
  readonly levels: readonly BeadsLevelRaw[]; readonly levelKeys: readonly string[];
  readonly rankPanel: RankPanel; readonly clearPanel: ClearPanel; readonly finishPanel: FinishPanel;
  readonly controls: ControlMap; readonly crashIO: CrashSnapshotIO;
  readonly openDataProvider: OpenDataProvider | null; readonly powerups: PowerupSystem;
  readonly buyConfirmModal: ModalLifecycle; clearCoins: ClearCoinGrant | null;
  readonly assistAdHandlers: AssistAdShape | null;
  readonly onAdRewardedAny?: () => void; readonly onAfterClearAdvance?: () => void;
  readonly onOpenSkinsFromClear?: () => void; readonly onShareClearPostcard?: () => void;
  readonly canAdvanceAcrossArc?: (from: number, to: number) => boolean;
  readonly onStaminaRefill?: () => void;
  readonly onDoubleClearCoins?: (extraCoins: number) => boolean;
  adKind: AdFlowKind | null; pendingAdPowerup: PowerupType | null;
  pendingBuy: AllPowerupType | null; pendingRunStart: (() => boolean) | null;
  watchingAd: boolean; failHint: string; abandoned: boolean; reviveCount: number;
  reviveBonusSec: number; clearDoubled: boolean; pauseIntent: 'manual' | 'system' | null;
  clearPanelPending: boolean; clearStarsAnnounced: number; clearPanelAgeMs: number;
  finishStartIndex: number; finishEndIndex: number; finishAllClear: boolean;
  finishNextArcOpen: boolean; finishRowsAnnounced: number; trialArmedInRun: boolean;
  dailyDateKey: string; zenSavedLevelIndex: number | null; dailySavedLevelIndex: number | null;
  debugFlags: number; debugOutlines: boolean; debugPlaytest: boolean; frameMs: number;
  uiTick: number;
  transitionTo(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish'): void;
  resetMachine(phase: 'playing' | 'paused' | 'level-clear' | 'game-over' | 'finish'): void;
  emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  showHint(text: string, ttlMs?: number, tone?: ToastTone): void;
  sfx(clipId: string): void;
  setupLevel(index: number): void; setupSprintRun(): void; clearTrialBeadStyle(): void;
  setAssist(mode: 'off' | 'bot'): void; armLevelEnterCurtain(): void; expandTray(): boolean;
  panelRoute(phase: BeadsPhase, x: number, y: number): boolean;
  hitGridCell(x: number, y: number): { row: number; col: number } | null;
  powerupMisplacedBeads(): MisplacedBead[];
  powerupAdPlacement(type: PowerupType): string;
  powerupInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs;
  powerupApplyUse(outcome: Extract<PowerupOutcome, { kind: 'used' }>, preferredColors?: readonly number[]): void;
  reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel): void;
}

/** 面板 / 榜单 / 广告 / 调试装扮协调器（方法序与拆分前迁出段逐字一致）。 */
export class PanelsRankAdCoordinator {
  constructor(private readonly _host: PanelsRankAdCoordinatorHost) {}

  /** `[WXG-T-440]` 相位面板的动作派发（= `PanelRouter.route` 的公开面）。 */
  routePanelTap(phase: BeadsPhase, x: number, y: number): boolean {
    // `[WXG-T-1360]` 渐进结算两枚快捷钮（白名单外 `panel-router` 不改，本类前置拦截并回调壳层）。
    if (phase === 'level-clear' && this._host.clearPanel.interactive) {
      const action = hitClearPanel(x, y, this._host.controls.clearPanelOptions());
      if (action === 'open-skins-shortcut' || action === 'share-postcard') {
        this._host.sfx(AUDIO_CLIP_UI_TAP);
        if (action === 'open-skins-shortcut') this._host.onOpenSkinsFromClear?.();
        else this._host.onShareClearPostcard?.();
        return true;
      }
    }
    return this._host.panelRoute(phase, x, y);
  }

  /** `[WXG-T-1222]` 包 3：对局好友榜独立 modal 路由的命中腿（ADR-0035 §5.2 S-3： */
  tapRankPanel(x: number, y: number): boolean {
    if (!this._host.rankPanel.visible) return false;
    const rankAction = this._host.rankPanel.hitTest(x, y);
    if (rankAction) this._host.rankPanel.tap(rankAction);
    else if (this._host.rankPanel.interactive && !this.rankContains(x, y)) this._host.rankPanel.tap('close');
    return true;
  }

  // ─────────────────────────────────────── 好友榜（ADR-0035 §5.2 S-3）

  /** 打开榜单面板（`settle-total` = 菜单总榜；`settle` = 结算面板上下文榜）。 */
  openRank(board: RankBoard, key: string): void {
    const provider = this._host.openDataProvider;
    if (provider && canAuthorizeOpenData(provider)) {
      void this._openRankWithAuth(board, key, provider);
      return;
    }
    this._host.rankPanel.open(board, key);
  }

  async _openRankWithAuth(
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
    this._host.rankPanel.open(board, key, !granted);
  }

  /** 「去设置开启」：回到系统设置，授权后重开当前榜。 */
  async _openRankSettings(): Promise<void> {
    const provider = this._host.openDataProvider;
    if (!provider || !canAuthorizeOpenData(provider) || !provider.openSettings) return;
    let granted = false;
    try {
      granted = await provider.openSettings();
    } catch {
      granted = false;
    }
    // `[WXG-T-1190]` 重开保留当前榜 key（`daily` 榜 = 当日日期键，⛔ 丢 key 变空过滤）。
    if (granted) this._host.rankPanel.open(this._host.rankPanel.board, this._host.rankPanel.key);
  }

  /** 结算面板「好友这关榜」：当前关的稳定身份 token 作 key。 */
  openLevelRank(): void {
    this._host.rankPanel.open('settle', this._host.levelKeys[this._host.levelIndex] ?? '');
  }

  /** `[WXG-T-1190]` 每日结算「好友榜」：`daily` 榜 + 开局日期快照作 key。 */
  openDailyRank(): void {
    this.openRank('daily', this._host.dailyDateKey);
  }

  closeRank(): void {
    this._host.rankPanel.close();
  }

  get rankOpen(): boolean {
    return this._host.rankPanel.visible;
  }

  /** `[WXG-T-442]` 面板是否**接受点击**（退场期 = false：可见但已不收货）。 */
  get rankInteractive(): boolean {
    return this._host.rankPanel.interactive;
  }

  /** `[WXG-T-442]` 面板静态边界命中（退场期余震判定，⛔ 与命中动作无关）。 */
  rankContains(x: number, y: number): boolean {
    return this._host.rankPanel.contains(x, y);
  }

  /** 只读视图（复用对象，零分配）。 */
  rankView(): RankPanelView {
    return this._host.rankPanel.view();
  }

  /** 菜单腿推进（dt 秒）。 */
  updateRank(dt: number): void {
    this._host.rankPanel.update(dt * 1000);
  }

  hitRank(x: number, y: number): RankPanelAction | null {
    return this._host.rankPanel.hitTest(x, y);
  }

  tapRank(action: RankPanelAction): void {
    this._host.rankPanel.tap(action);
  }

  /** Enter PAUSED from PLAYING with a recorded intent. Idempotent while */
  _requestPause(intent: 'manual' | 'system'): void {
    if (this._host.phase !== 'playing') return;
    this._host.pauseIntent = intent;
    this._host.transitionTo('paused');
  }

  /** HUD 带逐机上移量 = 实际设计高 − 1334 基准（`[WXG-T-280]` 宽恒定版式：高屏多出量全落顶部）。 */
  _hudDy(): number {
    const h = this._host.services?.viewport?.designHeight ?? DESIGN_H;
    const extra = h > DESIGN_H ? h - DESIGN_H : 0;
    // 胶囊底缘是「吞点击」硬约束：HUD 带顶缘压到其下方（仅小游戏宿主；其余档 0 = 旧行为）。
    return extra - this._host.capsuleBottom;
  }

  /** `[WXG-T-1291 · spec §3.5-7]` 结算面板揭晓单点（自然开门 / 跳过演出共用）： */
  _openClearPanel(): void {
    this._host.clearPanel.open();
    if (this._host.clearIsNewBest) this._host.emit('clear:new-best', {});
  }

  /** 结算面板每帧：只在**星级入场**时各触发一次音效（ux-spec §5「每星叮上行」）。 */
  _stepLevelClear(dt: number): void {
    // G4 波浪推进 + 结算面板延迟门（裁定 1）。本相位内不存在 PAUSED，故照常推进；
    // `ClearPanel.update()` 在 `_shown = false` 时早退 ⇒ 星级计时不会在延迟期攒成一次爆发。
    this._host.fx.stepWave(dt);
    if (
      this._host.clearPanelPending &&
      !this._host.fx.waveActive &&
      this._host.phase === 'level-clear'
    ) {
      this._host.clearPanelPending = false;
      this._openClearPanel();
      // G6 彩带与面板入场同帧启动；[WXG-T-1164] D1 = 整条关停（ux-spec §5 退化行）。
      if (!this._host.settings.values.reduceMotion) this._host.fx.startConfetti();
      // [WXG-T-1171 · AV-05] 结算面板自然开门的抽屉音退出播放（星"叮"循环在下方照常）。
    }
    const shown = this._host.clearPanel.starsShown(this._host.lastStars);
    while (this._host.clearStarsAnnounced < shown) {
      this._host.clearStarsAnnounced++;
      this._host.sfx(AUDIO_CLIP_STAR);
    }
    if (this._host.clearPanel.visible) {
      this._host.clearPanelAgeMs += Math.max(0, dt) * 1000;
    }
  }

  /** 通关画面每帧：只在**逐关入场**时各触发一次音效（与结算面板「每星叮上行」同判例）。 */
  _stepFinish(_dt: number): void {
    const shown = this._host.finishPanel.rowsShown(this._finishRowCount());
    while (this._host.finishRowsAnnounced < shown) {
      this._host.finishRowsAnnounced++;
      this._host.sfx(AUDIO_CLIP_STAR);
    }
  }

  /** 是否**本章末关**（P0-1 · `core-loop §8-8`）。 */
  _isArcFinalIndex(index: number): boolean {
    return isBossLevelId(index + 1);
  }

  /** FINISH 总览关数：本章结算用本章长度；`-1`（未进本章结算）退回全表长度。 */
  _finishRowCount(): number {
    return this._host.finishEndIndex >= 0 ? this._host.finishEndIndex - this._host.finishStartIndex + 1 : this._host.levels.length;
  }

  /** `[WXG-T-923]` 总览首行关号（1-based）：章末 = 本章首关；全部通关/未结算 = 1。 */
  _finishFirstLevel(): number {
    return this._host.finishStartIndex >= 0 ? this._host.finishStartIndex + 1 : 1;
  }

  /** 结算面板「下一关 / 查看结果」：**本章末关**或全局末关 → FINISH，否则推进到下一关。 */
  _advanceAfterClear(): void {
    if (this._host.phase !== 'level-clear') return;
    // [WXG-T-1191] 下一关/查看结果 = 本局结束 ⇒ 单局试用回退（§3.4.1，先清再装配防续臂）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    if (this._host.levelIndex >= this._host.levels.length - 1 || this._isArcFinalIndex(this._host.levelIndex)) {
      // `[WXG-T-923]` 通关画面**范围分档**（用户 2026-11-12 裁「按范围分档」）：
      // - 全部开放内容通关（= 关表末关）⇒ 标题「全部通关」，总览 = 全部关（首行 1）；
      // - 其余章末 ⇒ 标题「本章通关」，总览 = 本章区间（章界真源 = `ARCS.levelRefs`）。
      // 例：L9 ⇒ 9 行「本章通关」；L10 ⇒ 10 行「全部通关」。
      const allClear = this._host.levelIndex >= this._host.levels.length - 1;
      const range = allClear ? undefined : arcRangeOfLevel(this._host.levelIndex + 1);
      this._host.finishStartIndex = allClear || range === undefined ? 0 : range[0] - 1;
      this._host.finishEndIndex = allClear ? this._host.levels.length - 1 : this._host.levelIndex;
      this._host.finishAllClear = allClear;
      // `[WXG-T-1321]` FINISH 主钮门票档（ux-spec §3.6 方案甲）：下一章存在且 S-4 闸门放行
      //（= 上一章全通关且累计星达标，`menu-projection.canAdvanceAcrossArc` 同判据）⇒ 主钮
      // 「进入下一章」；否则「去选关」。门票只在进 FINISH 这一刻判（I7 同律，运行期不回看）。
      const hasNextLevel = this._host.levelIndex + 1 < this._host.levels.length;
      this._host.finishNextArcOpen = hasNextLevel
        && (this._host.canAdvanceAcrossArc === undefined
          || this._host.canAdvanceAcrossArc(this._host.levelIndex, this._host.levelIndex + 1));
      this._host.finishPanel.setNextArcOpen(this._host.finishNextArcOpen);
      // 方案 A：通关画面叠加在过关弹窗之上，保留 `_clearPanel` 不关（关闭通关画面即退回过关弹窗）。
      this._host.transitionTo('finish');
      this._host.onAfterClearAdvance?.(); // [WXG-T-1191] 通关腿自然断点（shell 评估，非阻断，§3.5.3）
      return;
    }
    this._host.levelIndex++;
    this._host.setupLevel(this._host.levelIndex);
    this._host.transitionTo('playing');
    this._host.armLevelEnterCurtain();
    this._host.onAfterClearAdvance?.(); // [WXG-T-1191] 推进腿自然断点（先切态后评估，⛔ 阻断流转）
  }

  /** 结算面板「▶ 去冲刺」（U1 三处入口之第二处）：直接开一局新冲刺。 */
  _startSprintRun(): void {
    // [WXG-T-1191] 开冲刺 = 离普通局 ⇒ 单局试用回退（试用只活普通局，§3.4.1）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    this._host.mode = 'sprint';
    this._host.zenSavedLevelIndex = null; // [WXG-T-1189] 开冲刺 ⇒ 禅意游标缓存作废
    this._host.dailySavedLevelIndex = null; // [WXG-T-1190] 开冲刺 ⇒ 每日游标缓存作废
    this._host.dailyDateKey = '';
    this._host.clearPanel.close();
    this._host.finishPanel.close(); // 两个面板都可能发起冲刺（结算页 / 通关画面，U1 三处之其二）
    this._host.crashIO.clear();
    this._host.setupSprintRun();
    this._host.resetMachine('playing');
  }

  /** 「重玩本关」/「重新冲刺」= 整关重置五项 (§3.5: 倒计时回满 / 图案清空但 */
  _resetLevelForArtifact(): void {
    // [WXG-T-1191 · T-Fix-01] 暂停重开/重玩本关 = 新开一局 ⇒ 单局试用回退（spec Q2=A，须在装配前清，防 _setupLevel 重新置臂）。
    if (this._host.trialArmedInRun) {
      this._host.clearTrialBeadStyle();
      this._host.trialArmedInRun = false;
    }
    if (this._host.mode !== 'zen' && this._host.mode !== 'daily') this._host.crashIO.clear(); // D-03：重玩本关 ⇒ 旧快照失效；[WXG-T-1189/1190] 禅意/每日不清普通关残局
    if (this._host.mode === 'sprint') {
      this._host.setupSprintRun();
    } else {
      this._host.setupLevel(this._host.levelIndex);
    }
    this._host.transitionTo('playing');
  }

  _clearReviveBookkeeping(): void {
    this._host.reviveCount = 0;
    this._host.reviveBonusSec = 0;
    this._host.watchingAd = false;
    this._host.failHint = '';
    this._host.adKind = null;
    this._host.pendingAdPowerup = null;
    this._host.pendingRunStart = null;
    this._host.abandoned = false; // 新局装配 = 重新入局（弃局标只活到下一次装配）
  }

  /** `[WXG-T-1191]` 在飞广告种类 → 漏斗位点 id（`iaa:*` payload 的 placement 单一映射源）。 */
  _adPlacementFor(kind: AdFlowKind): string {
    if (kind === 'revive') return BEADS_AD_PLACEMENTS.failContinue;
    if (kind === 'staminaRefill') return BEADS_AD_PLACEMENTS.staminaRefill;
    if (kind === 'trayExpand') return BEADS_AD_PLACEMENTS.trayExpand;
    if (kind === 'bot-assist') return BEADS_AD_PLACEMENTS.botAssist;
    if (kind === 'powerup') return this._host.powerupAdPlacement(this._host.pendingAdPowerup ?? 'windowRestore');
    return BEADS_AD_PLACEMENTS.clearDoubleCoins;
  }

  _onAdDismissed(): void {
    const kind = this._host.adKind;
    const placement = kind !== null ? this._adPlacementFor(kind) : null;
    if (this._host.watchingAd) this._host.sfx(AUDIO_CLIP_REJECT);
    this._host.watchingAd = false;
    this._host.adKind = null;
    this._host.pendingAdPowerup = null;
    this._host.pendingRunStart = null;
    // [WXG-T-1191] 未看完关闭：不发奖、不置翻倍、按钮保留可重试（§3.3.3）；漏斗记 dismissed。
    if (placement !== null) this._host.emit('iaa:dismissed', { placement });
  }

  _onAdError(): void {
    const kind = this._host.adKind;
    const placement = kind !== null ? this._adPlacementFor(kind) : null;
    const wasRevive = kind === 'revive';
    this._host.watchingAd = false;
    this._host.adKind = null;
    this._host.pendingAdPowerup = null;
    this._host.pendingRunStart = null;
    if (wasRevive && this._host.phase === 'game-over') {
      this._host.failHint = '即将开放';
    }
    if (placement !== null) {
      this._host.emit('iaa:error', { placement });
      // [WXG-T-1202 · TODO-AD-01] 局内激励失败统一友好轻提示（四激励位共用本收口；skipped 不弹）。
      this._host.showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
    }
  }

  /** 广告发奖分发：按在飞种类路由到托盘扩容 / 续时（revive）/ 广告加心（staminaRefill）/ */
  _onAdRewarded(): void {
    this._host.watchingAd = false;
    const kind = this._host.adKind;
    if (kind === 'powerup') {
      const type = this._host.pendingAdPowerup;
      this._host.adKind = null;
      this._host.pendingAdPowerup = null;
      this._host.pendingBuy = null;
      this._host.buyConfirmModal.reset();
      if (!type || this._host.abandoned || this._host.phase !== 'playing' || this._host.mode === 'zen') return;
      const pool = this._host.powerupMisplacedBeads();
      if (pool.length === 0 || !this._host.powerups.canPurchase(type)) {
        this._host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return;
      }
      // `[WXG-T-1358 · spec §2.3 I-6]` 广告发奖强制 `levelOverride = 1`（广告锁 Lv1）。
      const inputs = this._host.powerupInputs(1, type);
      const outcome = this._host.powerups.purchase(type, pool, inputs);
      if (outcome.kind !== 'used') return;
      this._host.emit('iaa:rewarded', { placement: this._host.powerupAdPlacement(type) });
      this._host.onAdRewardedAny?.();
      this._host.powerupApplyUse(outcome, inputs.preferredColors);
      this._host.reportPowerupCommand(type, outcome.effectiveLevel);
      return;
    }
    if (kind === 'trayExpand') {
      this._host.adKind = null;
      this._host.emit('iaa:rewarded', { placement: BEADS_AD_PLACEMENTS.trayExpand });
      this._host.onAdRewardedAny?.();
      this._host.expandTray();
      return;
    }
    if (kind === 'staminaRefill') {
      this._host.adKind = null;
      const proceed = this._host.pendingRunStart;
      this._host.pendingRunStart = null;
      this._host.emit('iaa:rewarded', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
      this._host.onAdRewardedAny?.();
      this._host.onStaminaRefill?.(); // shell: meta.grantAdHearts() → +HEART_AD_GAIN（§3.14 v1.80）
      // 加心后重放被拒的 run-start：+3 ≥ START_COST(1) ⇒ 扣心必成功，不会再次被拒。
      proceed?.();
      return;
    }
    if (kind === 'bot-assist') {
      // `[WXG-T-1248]` 托管启动领奖腿：扣 1 次日限 → 记 iaa:rewarded → 重置插屏冷却
      // → 开托管 → 自动恢复 PLAYING（暂停面板随 playing.onEnter 收口，与「继续」同口径）。
      // 日限竞态耗尽（consumeAd=false）⇒ 不开托管、轻提示（与 2× 领豆静默不发同判例）。
      this._host.adKind = null;
      const consumed = this._host.assistAdHandlers?.consumeAd() ?? true;
      this._host.emit('iaa:rewarded', { placement: BEADS_AD_PLACEMENTS.botAssist });
      this._host.onAdRewardedAny?.();
      if (consumed) {
        this._host.setAssist('bot');
        if (this._host.phase === 'paused') this._host.transitionTo('playing');
      } else {
        this._host.showHint(ASSIST_AD_EXHAUSTED_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      }
      return;
    }
    if (kind === 'double-coins') {
      this._host.adKind = null;
      const grant = this._host.clearCoins;
      // 发奖时仍须满足全部门禁（面板可能已被推进/复刷封顶态变化）；`grantDoubleClearCoins`
      // 返回 false（日限竞态耗尽）⇒ 静默不发，按钮随 `clearDoubleAvailable` 退场（§3.3.3）。
      if (
        this._host.phase === 'level-clear' &&
        !this._host.clearDoubled &&
        grant &&
        grant.coins > 0 &&
        !grant.capped &&
        this._host.onDoubleClearCoins?.(grant.coins)
      ) {
        const extra = grant.coins;
        this._host.clearDoubled = true;
        this._host.clearCoins = { ...grant, coins: grant.coins + extra }; // 面板显翻倍后总额（⛔ 动 _replayCoins）
        this._host.sfx(AUDIO_CLIP_REVIVE_OK);
        this._host.onAdRewardedAny?.();
        this._host.emit('iaa:rewarded', {
          placement: BEADS_AD_PLACEMENTS.clearDoubleCoins,
          levelId: levelIdOf(this._host.levels[this._host.levelIndex]!),
          coins: extra,
        });
      }
      return;
    }
    this._host.adKind = null;
    if (kind === 'revive') {
      this._host.emit('iaa:rewarded', {
        placement: BEADS_AD_PLACEMENTS.failContinue,
        levelId: levelIdOf(this._host.levels[this._host.levelIndex]!),
      });
      this._host.onAdRewardedAny?.();
    }
    this._continueFromReward();
  }

  /** Same-run continue: add bonus seconds, keep grid/tray/spawner, enter PLAYING. */
  _continueFromReward(): void {
    // 弃局后（已回主菜单）任何广告发奖不得复活旧棋盘（EP13-S3 串道反例：菜单侧看体力广告
    // 会广播到这里，旧 `game-over` 机器状态仍在 ⇒ 不加此守卫即白得 REVIVE_BONUS_SEC）。
    if (this._host.abandoned) return;
    if (this._host.phase !== 'game-over') return;
    if (this._host.mode !== 'normal') return;
    if (this._host.reviveCount >= REVIVE_MAX_PER_LEVEL) return;
    const bonus = reviveBonusFor(this._host.timer.total);
    const cap = Math.max(this._host.timer.total, bonus);
    this._host.timer.addTime(bonus, cap);
    this._host.reviveBonusSec += bonus;
    this._host.reviveCount += 1;
    this._host.failHint = '';
    // A05-19：只在**真加时**的那一帧发奖励音（零加时 ⇒ 零 `sfx_revive_ok`）。
    this._host.sfx(AUDIO_CLIP_REVIVE_OK);
    this._host.transitionTo('playing');
  }

  /** DEBUG 缩放设定（dev/harness / Console）：直接设相机倍率，**跳过滑杆交互**。 */
  setZoomForDebug(zoom: number): void {
    this._host.board.setZoom(zoom);
  }

  /** DEBUG 开关（dev/harness / Console）：开则绘制腿（`ui/play-binding.ts` → 视图）每帧在盘面叠画虚线—— */
  setDebugOutlines(on: boolean): void {
    this._host.debugOutlines = on;
  }

  /** [T-244 十八批] 切**单色齐备提示**的表达档（用户裁「几种方案都实现出来对比」）： */
  setColorCueMode(mode: ColorCueMode): void {
    this._host.fx.setCue(mode);
  }

  /** DEBUG 性能覆层开关（pause-settings v1.6 §2.2）：开则 view 在主循环之上叠画 */
  setDebugInfo(on: boolean): void {
    if (this._host.settings.values.debugInfo === on) return;
    this._host.frameMs = 0; // 重开时从首帧实测值重新起步，不读旧 EMA
    this._host.uiTick = 0; // `[WXG-T-1120]` 重开 ⇒ 下一次投影立刻刷新读数（不等降频窗口）
    // `[WXG-T-1119]` 关覆层 ⇒ 归因开关一并清零 + 帧率上限复位（否则限帧 30 会留在正式玩法里）。
    this._host.debugFlags = 0;
    this._host.services?.setPreferredFps?.(60);
    this._host.settings.setDebugInfo(on);
  }

  /** `[WXG-T-1119]` 翻转一个性能归因位（覆层 chip 点击的唯一入口）。 */
  toggleDebugFlag(bit: number): boolean {
    if (!this._host.settings.values.debugInfo) return false;
    this._host.debugFlags ^= bit;
    this._host.services?.setPreferredFps?.((this._host.debugFlags & DBG_CAP_30) !== 0 ? 30 : 60);
    return true;
  }

  /** 菜单安全区标定线 / 按钮命中框 / 选关格珠面区域框。与 `setDebugInfo` 一样即写档，缺字段旧档降级 false。 */
  setDebugGuides(on: boolean): void {
    this._host.debugOutlines = on;
    if (this._host.settings.values.debugGuides === on) return;
    this._host.settings.setDebugGuides(on);
  }

  /** 试玩全开开关（全关卡解锁 + 5× 宽时间 + 无限体力 + 扩展底槽直通）。 */
  setDebugPlaytest(on: boolean): void {
    this._host.debugPlaytest = on;
  }

  /** 装扮馆点卡 = **定向穿档**（WXG-T-363 · `ux-spec` v1.25 §3.8）：与暂停面板的 `设置面板循环档` */
  wearSkin(skinId: string): void {
    this._host.settings.wearSkin(skinId);
  }

  /** 装扮馆定向穿戴珠面风格（生效 = 下一帧、零过渡）。 */
  wearBeadStyle(styleId: string): void {
    this._host.settings.wearBeadStyle(styleId);
  }

  /** `[WXG-T-1357]` 装扮馆定向穿戴光效主题（买断门在 `GameSettings`，生效 = 下一帧、零过渡）。 */
  wearVfxTheme(id: string): void {
    this._host.settings.wearVfxTheme(id);
  }

  /** 调试只读口（`BeadsBootstrap` 在 `__WXG_TOUCH_DEBUG` 下暴露给探针 / 真机调试 Console）。 */
  debugHitCell(x: number, y: number): { row: number; col: number } | null {
    return this._host.hitGridCell(x, y);
  }

  /** 格心的设计坐标——由**当前布局**（已烘入相机）给出，与渲染层同源。 */
  debugCellCenter(row: number, col: number): { x: number; y: number } | null {
    if (row < 0 || col < 0 || row >= this._host.grid.rows || col >= this._host.grid.cols) return null;
    return { x: this._host.layout.colCenterX(col), y: this._host.layout.rowCenterY(row) };
  }

  /** `[WXG-T-1109]` 是否处于**单指平移**态（越阈后、抬起前）。给宿主的运动节奏取样器判窗口用： */
  get dragging(): boolean {
    return this._host.board.tapActive && this._host.board.tapMoved;
  }

  /** `[WXG-T-1163]` 是否处于抬手惯性滑行态（零分配只读）。 */
  get gliding(): boolean {
    return this._host.board.glideSpeed > 0;
  }

  /** 调试只读：**拖拽/捏合链上的闸位与相机当前值**（WXG-T-167 真机反馈「能缩放不能拖动」复现用）。 */
  debugGestureState(): Record<string, number | boolean> {
    const s = this._host.services ? this._host.services.input.snapshot : null;
    return {
      tapActive: this._host.board.tapActive,
      tapMoved: this._host.board.tapMoved,
      pinched: this._host.board.pinched,
      isDown: !!s && s.isDown,
      isDown2: !!s && s.isDown2,
      // 拖拽位移的直接源头：pan 用 snap.dx/scale。dx 恒 0 ⇒ 断在输入层；dx 非 0 而
      // offsetX 仍 0 ⇒ 断在 `InputRouter.readFrame` 分支或 clamp（K-036：不拿猜测当定位）。
      snapX: s ? s.x : 0,
      snapY: s ? s.y : 0,
      dx: s ? s.dx : 0,
      dy: s ? s.dy : 0,
      // 逐帧累计量：避开「在固定步之外读 snapshot」的时窗假象（dx 可能已归零）。
      panFrames: this._host.board.dbgPan.frames,
      panDxSum: this._host.board.dbgPan.dxSum,
      panMovedFrames: this._host.board.dbgPan.movedFrames,
      zoom: this._host.board.camera.zoom,
      offsetX: this._host.board.camera.offsetX,
      offsetY: this._host.board.camera.offsetY,
      pinchDist0: this._host.board.pinchDist0,
    };
  }
}
