/**
 * 快照分片 · 片二 · 面板族（暂停 / 购买确认 / 结算 / 通关 / 冲刺结算 / 失败横幅）。
 * WXG-T-1375：按 `PANEL_SHARD_FIELDS` 自 `game/state.ts` 拆出；子片零互引。
 */

import type { ModalPhase } from '@wxgame/framework';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { ASSIST_AD_DAILY_LIMIT } from '../../config/tuning/gameplay-timer.js';

import type { BeadsLevelRaw } from '../../config/data-contract.js';
import { CLOSED_RANK_VIEW, type RankPanelView } from '../../systems/rank-panel.js';

export interface PanelSnapshotFields {
  /** S9 pause panel: visible / progress (0→1 entering, 1→0 leaving) / interactive. */
  panelVisible: boolean;
  panelProgress: number;
  panelInteractive: boolean;
  /** `[WXG-T-1222]` 暂停面板开合相位（默认 `'closed'`）。 */
  panelModalState: ModalPhase;

  /** Banner text for the current phase ('' when none). */
  banner: string;
  subBanner: string;

  /** BOOT validation failure — the game refuses to enter PLAYING. */
  bootError: string;

  /** Ordinary GAME_OVER: the fail overlay may still offer a revive. */
  reviveAvailable: boolean;
  /** `[WXG-T-1270]` 失败面板「从容一局」资格门（真源 = `BeadsGame.calmOfferAvailable`）。 */
  calmOfferAvailable: boolean;
  /** True after a successful fail-page revive this attempt. */
  revived: boolean;
  /** True while a fail-page ad `show()` is in flight. */
  watchingAd: boolean;
  /** `[WXG-T-1248]` 今日托管激励余量（未注入句柄 = `ASSIST_AD_DAILY_LIMIT`）。 */
  assistAdsLeft: number;
  /** 托管广告位是否可用（未配位 / 无激励 API ⇒ false）。 */
  assistAdUsable: boolean;
  /** One-shot copy under the fail panel (e.g. Noop 「即将开放」). */
  failHint: string;
  /** True when the exit confirm dialog is showing. */
  failConfirming: boolean;
  /** Whether the normal-mode fail overlay is active (game-side projection, L5). */
  failOverlayActive: boolean;
  /** `[WXG-T-1222]` fail 弹窗开合相位 + 进度（默认 `'closed'` / `0`）。 */
  failModalState: ModalPhase;
  failProgress: number;

  /** 道具购买确认弹窗：**>0 = 打开**（值为单价）；`0` = 关闭（只读）。 */
  buyConfirmPrice: number;
  /** 购买确认弹窗当前道具类型（`''` = 关闭）。 */
  buyConfirmType: '' | AllPowerupType;
  /** `[WXG-T-1262]` 购买确认弹窗余额读数（`MetaState.coins` 投影，关闭 = 0）。 */
  buyConfirmBalance: number;
  /** 购买确认弹窗「看视频」入口是否可用（无激励 API ⇒ false）。 */
  buyConfirmAdUsable: boolean;
  /** `[WXG-T-1222]` 购买确认弹窗开合相位 + 进度（默认 `'closed'` / `0`）。 */
  buyConfirmModalState: ModalPhase;
  buyConfirmProgress: number;

  /** S7 结算·过关面板可见性（静态卡，无入/出进度补间）。 */
  clearPanelVisible: boolean;
  /** `[WXG-T-1222]` 过关面板开合相位 + 进度（默认 `'closed'` / `0`）。 */
  clearPanelModalState: ModalPhase;
  clearPanelProgress: number;
  /** 本关星级 1..3；已入场星数；最新入场星弹跳缩放（稳定 = 1）。 */
  clearStars: number;
  clearStarsShown: number;
  clearStarPopScale: number;
  /** `[WXG-T-945]` 本局实际已用秒数（时钟 + 加时 − 剩余，`level-clear` 冻结）。 */
  clearElapsed: number;
  /**
   * `[WXG-T-1291]` 结算面板分投影：`clearScore` 总分 / `clearIsNewBest` 新纪录（仅 normal）/
   * `clearDifficultyMul` 倍率 / `clearPanelAgeMs` 面板年龄 ms。
   */
  clearScore: number;
  clearIsNewBest: boolean;
  clearDifficultyMul: number;
  clearPanelAgeMs: number;
  /** `[WXG-T-1230]` 本局最高归位连击峰值（仅 PANEL 片，守 D6；非 normal 恒 0）。 */
  clearMaxCombo: number;
  /** `[WXG-T-1315]` 本局到账连击加时秒数（仅 PANEL 片；非 normal 恒 0）。 */
  clearComboBonusSec: number;
  /** `[WXG-T-1231]` 匠人订单标题（`''` = 未达成；仅 PANEL 片）与是否首次落账。 */
  clearArtisanOrderTitle: string;
  clearArtisanOrderFirst: boolean;
  /** 结算发豆：到手豆数 / 是否日上限降档。 */
  clearCoins: number;
  clearCoinsCapped: boolean;
  /** `[WXG-T-1191]` 结算 2× 领豆钮可点态 / 是否已翻倍。 */
  clearDoubleAvailable: boolean;
  clearDoubled: boolean;
  /** 末关 ⇒ 主钮文案「查看结果」。 */
  clearLastLevel: boolean;
  /** `[WXG-T-1360]` 渐进结算两行文案 + 两枚快捷钮（去装扮 / 寄明信片）显隐。 */
  clearApprenticeUnlockLine: string;
  clearNextTeaserLine: string;
  clearSkinsShortcutVisible: boolean;
  clearPostcardShareVisible: boolean;

  /** S7 通关画面（FINISH）：可见性 + 入/出进度 + 可点 + 开合相位（默认 `'closed'`）。 */
  finishPanelVisible: boolean;
  finishPanelProgress: number;
  finishPanelInteractive: boolean;
  finishPanelModalState: ModalPhase;
  /** 每关历史最好星级（权威在存档；`0` = 未通关）。 */
  finishStars: number[];
  /** `[WXG-T-1320]` 每关历史最好得分（与 `finishStars` 同序同长，只读存档投影）。 */
  finishScores: number[];
  /** 已入场总览关数（`0..finishStars.length`，逐关 150ms）。 */
  finishRowsShown: number;
  /** `[WXG-T-923]` 总览首行关号（1-based）。 */
  finishFirstLevel: number;
  /** `[WXG-T-923]` 本次 FINISH 是否全部开放内容通关。 */
  finishAllClear: boolean;
  /** `[WXG-T-1321]` 下一章门票是否已开（主钮分流）。 */
  finishNextArcOpen: boolean;
  /** 最新入场行弹跳缩放（稳定 = 1）。 */
  finishRowPopScale: number;
  /** S7 作品陈列条关卡本体（只读引用，与 `finishStars` 同序同长）。 */
  finishLevels: readonly BeadsLevelRaw[];
  /** **按下态**（EP12-S4）：被按住的面板钮 id（无 ⇒ `null`）。 */
  pressedButton: string | null;

  /** S7 冲刺结算面板：可见性 / 入出进度 / 可点 / 开合相位（默认 `'closed'`）。 */
  sprintSettleVisible: boolean;
  sprintSettleProgress: number;
  sprintSettleInteractive: boolean;
  sprintSettleModalState: ModalPhase;
  /** 本局最远梯位（0-based）与最高连击（区别历史最佳 `sprintBestScore`）。 */
  sprintRunBestStage: number;
  sprintRunBestStreak: number;

  /** 好友榜面板只读视图（ADR-0035 §5.2 S-3；可选，缺省关档）。 */
  rankPanel?: RankPanelView;
}

/** Build the panel shard's initial values (same object shape as the flattened snapshot). */
export function createPanelShard(): PanelSnapshotFields {
  return {
    panelVisible: false,
    panelProgress: 0,
    panelInteractive: false,
    panelModalState: 'closed',
    buyConfirmPrice: 0,
    buyConfirmType: '',
    buyConfirmBalance: 0,
    buyConfirmAdUsable: true,
    buyConfirmModalState: 'closed',
    buyConfirmProgress: 0,
    clearPanelVisible: false,
    clearPanelModalState: 'closed',
    clearPanelProgress: 0,
    clearStars: 0,
    clearStarsShown: 0,
    clearStarPopScale: 1,
    clearElapsed: 0,
    clearScore: 0,
    clearIsNewBest: false,
    clearDifficultyMul: 1,
    clearPanelAgeMs: 0,
    clearMaxCombo: 0,
    clearComboBonusSec: 0,
    clearArtisanOrderTitle: '',
    clearArtisanOrderFirst: false,
    clearCoins: 0,
    clearCoinsCapped: false,
    clearDoubleAvailable: false,
    clearDoubled: false,
    clearLastLevel: false,
    clearApprenticeUnlockLine: '',
    clearNextTeaserLine: '',
    clearSkinsShortcutVisible: false,
    clearPostcardShareVisible: false,
    finishPanelVisible: false,
    finishPanelProgress: 0,
    finishPanelInteractive: false,
    finishPanelModalState: 'closed',
    finishStars: [],
    finishScores: [],
    finishRowsShown: 0,
    finishFirstLevel: 1,
    finishAllClear: false,
    finishNextArcOpen: false,
    finishRowPopScale: 1,
    finishLevels: [],
    pressedButton: null,
    sprintSettleVisible: false,
    sprintSettleProgress: 0,
    sprintSettleInteractive: false,
    sprintSettleModalState: 'closed',
    sprintRunBestStage: 0,
    sprintRunBestStreak: 0,
    banner: '',
    subBanner: '',
    bootError: '',
    reviveAvailable: false,
    calmOfferAvailable: false,
    revived: false,
    watchingAd: false,
    assistAdsLeft: ASSIST_AD_DAILY_LIMIT,
    assistAdUsable: true,
    failHint: '',
    failConfirming: false,
    failOverlayActive: false,
    failModalState: 'closed',
    failProgress: 0,
    // 好友榜只读视图 = 面板侧数据 ⇒ 关档初值随本片预分配。
    rankPanel: CLOSED_RANK_VIEW,
  };
}
