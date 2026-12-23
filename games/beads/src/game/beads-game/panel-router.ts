/**
 * 面板相位的点击路由（PAUSED / LEVEL_CLEAR / FINISH / GAME_OVER），从 `BeadsGame._routeTap` 拆出。
 *
 * 职责：命中**本相位可见面板**的按钮 ⇒ 发出对应动作（走各动作既有入口）；返回是否消费本次点击。
 * 边界：面板外点击零响应、零副作用（`input-control §2.3` 「面板相位仅面板按钮」）；
 * 动作本体（重开、推进、暂停面板动作等）仍在 `BeadsGame`，经 {@link PanelRouterHost} 注入。
 *
 * ⚠ 音效口径与拆分前逐字一致：冲刺结算 / 结算面板 / 完成面板 / 失败面板由本类先播 `UI_TAP`；
 * PAUSED 的面板动作由 `BeadsGame._applyPanelAction` 自行播放（本类不重复播）。
 */
import { AUDIO_CLIP_UI_TAP } from '../../config/tuning/audio.js';

import { hitFailConfirm, hitFailPanel } from '../../systems/fail-panel.js';
import type { ClearPanel, ClearPanelAction, ClearPanelOptions } from '../../systems/clear-panel.js';
import type { FinishPanel, FinishPanelAction } from '../../systems/finish-panel.js';
import type { PausePanel, PausePanelAction } from '../../systems/pause-panel.js';
import type { SprintSettlePanel, SprintSettleAction } from '../../systems/sprint-settle.js';
import type { BeadsPhase, GameMode } from '../state.js';

/** 宿主接口：面板路由需要的面板对象与动作入口（由 `BeadsGame` 以 getter / 方法接线）。 */
export interface PanelRouterHost {
  readonly mode: GameMode;
  /** 失败面板是否还有复活次数（`_reviveCount < REVIVE_MAX_PER_LEVEL`）。 */
  readonly reviveAvailable: boolean;
  /** `[WXG-T-1270]` 失败面板是否出「从容一局」钮（连败 ≥2 门，真源 = `BeadsGame.calmOfferAvailable`）。 */
  readonly calmOfferAvailable: boolean;
  /** 退出确认态（失败放弃 / 暂停·结算·通关回主菜单共用 confirm dialog）。 */
  readonly failConfirming: boolean;
  readonly assistAdUsable?: boolean;
  readonly levelCount: number;
  readonly panel: PausePanel;
  readonly clearPanel: ClearPanel;
  readonly finishPanel: FinishPanel;
  readonly sprintSettle: SprintSettlePanel;
  clearPanelOptions(): ClearPanelOptions;
  sfx(clipId: string): void;
  startNormal(): void;
  retryLevel(): void;
  /** `[WXG-T-1270]` 「从容一局」重开（时钟 ×1.20 钳 1200、星级封顶 1★；见 `BeadsGame.retryLevel`）。 */
  retryLevelCalm(): void;
  requestRevive(): void;
  advanceAfterClear(): void;
  startSprintRun(): void;
  restartRun(): void;
  openMenu(): void;
  confirmExit?(): void;
  closeFinish(): boolean;
  /** `[WXG-T-1321]` FINISH 主钮「进入下一章」（门票达成档；见 `BeadsGame.enterNextArc`）。 */
  enterNextArc(): boolean;
  /** EP15-S4：结算面板「回放」钮（壳层接管：进入回放页 / 无录像时零事件）。 */
  openReplay(): void;
  applyPanelAction(action: PausePanelAction): void;
  /** 炫耀：调平台层 share（WXG-T-405），宿主无 share 能力时静默 noop。 */
  share(): void;
  /** 结算面板「好友这关榜」上下文入口（`[WXG-T-432]`；ADR-0035 §5.2 S-3）。 */
  openLevelRank(): void;
  /** `[WXG-T-1190]` 每日结算「好友榜」：开今日挑战榜（`daily` + 开局日期键）。 */
  openDailyRank(): void;
  /** `[WXG-T-1191]` 结算「▶ 2× 领豆」：拉激励视频，不关面板（见 `BeadsGame.requestDoubleCoins`）。 */
  requestDoubleCoins(): void;
  /** Fail 弹窗 dismiss ✕：进入放弃确认态（叠 confirm dialog）。 */
  setFailConfirming(yes: boolean): void;
}

export class PanelRouter {
  constructor(private readonly _host: PanelRouterHost) { }

  /**
   * 面板相位点击。命中 ⇒ 派发并返回 `true`；未命中 / 非面板相位 ⇒ `false`（零副作用）。
   */
  route(phase: BeadsPhase, x: number, y: number): boolean {
    const h = this._host;
    // 暂停 / 通关面板的「回主菜单」统一走二次确认态（模态：只响应 confirm 按钮）；过关结算「回主界面」直回不弹确认。
    if (
      h.failConfirming
      && (phase === 'paused' || phase === 'level-clear' || phase === 'finish')
    ) {
      return this._routeConfirmTap(x, y);
    }
    switch (phase) {
      case 'game-over': {
        if (h.mode === 'sprint') {
          // `ux-spec §3.5` 左列冲刺结算：只认两个按钮（再来一局 / 返回关卡）。
          const settle: SprintSettleAction | null = h.sprintSettle.hitTest(x, y);
          if (!settle) return false;
          h.sfx(AUDIO_CLIP_UI_TAP);
          if (settle === 'back') h.startNormal();
          else h.retryLevel();
          return true;
        }
        // Fail 弹窗放弃确认态（模态：confirm dialog 叠在 Fail 之上，只响应 confirm 按钮）。
        if (h.failConfirming) return this._routeConfirmTap(x, y);
        const action = hitFailPanel(x, y, h.reviveAvailable, h.calmOfferAvailable);
        if (action === 'revive') {
          h.sfx(AUDIO_CLIP_UI_TAP);
          h.requestRevive();
          return true;
        }
        if (action === 'calm-retry') {
          h.sfx(AUDIO_CLIP_UI_TAP);
          h.retryLevelCalm();
          return true;
        }
        if (action === 'retry') {
          h.sfx(AUDIO_CLIP_UI_TAP);
          h.retryLevel();
          return true;
        }
        if (action === 'menu') {
          h.sfx(AUDIO_CLIP_UI_TAP);
          h.openMenu();
          return true;
        }
        if (action === 'dismiss') {
          h.sfx(AUDIO_CLIP_UI_TAP);
          h.openMenu();
          return true;
        }
        return false;
      }
      case 'level-clear': {
        // S7 结算面板：只认自己的两个按钮（面板外点击无命中 ⇒ 不推进）。
        // `[WXG-T-947]` 冲刺入口已从面板退场 ⇒ 不再有 `sprint` 分支（`startSprintRun` 仍归通关画面）。
        const action: ClearPanelAction | null = h.clearPanel.hitTest(x, y, h.clearPanelOptions());
        if (!action) return false;
        h.sfx(AUDIO_CLIP_UI_TAP);
        // `[WXG-T-1189 · TODO-MT-03]` 禅意完工三钮（Q3=A）：再拼一次 = 免体力 retryLevel、
        // 分享 = 复走 MT-02 动态海报管线、回展厅 = openMenu（壳层无缝回展厅）；replay 不可达。
        if (h.mode === 'zen') {
          if (action === 'next') h.retryLevel();
          else if (action === 'retry') h.share();
          else if (action === 'menu') h.openMenu();
          return true;
        }
        // `[WXG-T-1190 · TODO-MT-04]` 每日三钮（Q1=A）：好友榜 / 冲高分（免体力 retry）/ 回主界面。
        if (h.mode === 'daily') {
          if (action === 'next') h.openDailyRank();
          else if (action === 'retry') h.retryLevel();
          else if (action === 'menu') h.openMenu();
          return true;
        }
        if (action === 'next') h.advanceAfterClear();
        else if (action === 'retry') h.retryLevel();
        else if (action === 'replay') h.openReplay();
        else if (action === 'double-coins') h.requestDoubleCoins();
        else if (action === 'menu') h.openMenu();
        return true;
      }
      case 'finish': {
        // `ux-spec §4` 矩阵行 `FINISH | 进入下一章（门票开）/ 去选关 + 炫耀一下`（WXG-T-1321）；面板外点击零响应。
        const action: FinishPanelAction | null = h.finishPanel.hitTest(x, y);
        if (!action) return false;
        h.sfx(AUDIO_CLIP_UI_TAP);
        if (action === 'close') h.closeFinish();
        else if (action === 'next-arc') h.enterNextArc(); // [WXG-T-1321] 门票达成档直达下一章首关
        else if (action === 'replay') h.restartRun();
        else if (action === 'menu') h.setFailConfirming(true);
        else if (action === 'share') h.share();
        else h.startSprintRun();
        return true;
      }
      case 'paused': {
        // PAUSED 只答复面板按钮 —— 遮罩吞掉其余一切（pause-settings §2.2 + §8-1）。
        const action = h.panel.hitTest(x, y, h.mode, h.assistAdUsable ?? true);
        if (!action) return false;
        h.applyPanelAction(action);
        return true;
      }
      default:
        return false;
    }
  }

  /** 退出确认态（取消 / 确定放弃）的共用路由；未命中两钮 ⇒ false（吞掉板外点击）。 */
  private _routeConfirmTap(x: number, y: number): boolean {
    const h = this._host;
    const confirmAct = hitFailConfirm(x, y);
    if (confirmAct === 'confirm-yes') {
      h.sfx(AUDIO_CLIP_UI_TAP);
      if (h.confirmExit) h.confirmExit();
      else h.openMenu();
      h.setFailConfirming(false);
      return true;
    }
    if (confirmAct === 'confirm-no') {
      h.sfx(AUDIO_CLIP_UI_TAP);
      h.setFailConfirming(false);
      return true;
    }
    return false;
  }
}
