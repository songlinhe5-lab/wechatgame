/**
 * UI 控件映射（从 `BeadsGame` 拆出）：把屏幕点映射为控件 id，供抬起提交门（按下腿）、
 * 面板按下态与面板选项使用。
 *
 * - {@link ControlMap.hitUi}：按相位返回控件 id（缩放 / 齿轮 / 道具卡 / 展开 / 面板钮）；非按钮 ⇒ `''`。
 *   ⚠ 命中序必须与 `HudRouter` / `PanelRouter` 的分派**逐条同序**，几何一律走同一批 `hit*` 函数
 *   （`hit-test.ts`、面板各自 `hitTest`），否则「按下判 A、抬起判 B」= 热区漂移。
 * - {@link ControlMap.pressedButton}：手指按住时落在哪块**可见**面板钮上（按下态，只读、零分配）。
 * - {@link ControlMap.clearPanelOptions}：结算面板文案选项（末关主钮 = 「查看结果」）。
 *
 * 只读：本类不写任何游戏状态（`_pressPoint` 为复用的屏幕→设计坐标暂存，不被保留）。
 */
import type { GameServices } from '@wxgame/framework';
import {
  hitClearPanel,
  type ClearPanel,
  type ClearPanelOptions,
} from '../../systems/clear-panel.js';
import { hitFailPanel, failConfirmLayout } from '../../systems/fail-panel.js';
import { hitFinishPanel, type FinishPanel } from '../../systems/finish-panel.js';
import { hitSprintSettle, type SprintSettlePanel } from '../../systems/sprint-settle.js';
import { pausePanelLayout, rectContains, type PausePanel } from '../../systems/pause-panel.js';
import { hitBuyConfirm, buyConfirmLayout, rectContains as rectContainsBuy } from '../../systems/buy-confirm-panel.js';
import type { PowerupLoadout } from '../../config/tuning/gameplay-powerups.js';
import type { BeadsPhase, GameMode } from '../state.js';
import type { BoardCameraController } from './board-camera-controller.js';
import { hitExpandButton, hitGear, hitLocateHintButton, hitPowerupCard } from './hit-test.js';

/**
 * `[WXG-T-1191]` 2× 领豆 + 回放显隐的模块级冻结查找表（spec §3.3.3：`lastLevel ×
 * showReplay × showDoubleCoins` 8 组合，索引 = last<<2 | replay<<1 | double；
 * 热路径零分配 ⇒ ⛔ 不得每帧 `new` 对象）。
 */
const CLEAR_OPTS_TABLE: readonly ClearPanelOptions[] = Object.freeze(
  [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
    Object.freeze({
      lastLevel: (i & 4) !== 0,
      showReplay: (i & 2) !== 0,
      showDoubleCoins: (i & 1) !== 0,
    }),
  ),
);
/** `[WXG-T-1189]` 禅意完工态（热路径零分配 ⇒ 模块级冻结单例；回放钮随 showReplay 缺省隐藏）。 */
const CLEAR_OPTS_ZEN: ClearPanelOptions = Object.freeze({ lastLevel: false, mode: 'zen' as const });
/** `[WXG-T-1190]` 每日通关态（热路径零分配 ⇒ 模块级冻结单例）。 */
const CLEAR_OPTS_DAILY: ClearPanelOptions = Object.freeze({ lastLevel: false, mode: 'daily' as const });

/** 宿主接口：控件映射只读的状态面（由 `BeadsGame` 以 getter 接线，热路径零分配）。 */
export interface ControlMapHost {
  readonly phase: BeadsPhase;
  readonly mode: GameMode;
  readonly services: GameServices | null;
  readonly board: BoardCameraController;
  readonly hudDy: number;
  readonly safeTop?: number;
  readonly capsuleBottom?: number;
  readonly trayExpanded: boolean;
  /** 还能再升一档容量（12→24→48，§3.4 v1.83）。 */
  readonly trayCanExpand: boolean;
  /** 失败面板是否还有复活次数。 */
  readonly reviveAvailable: boolean;
  /** `[WXG-T-1270]` 失败面板「从容一局」钮可见门（真源 = `BeadsGame.calmOfferAvailable`）。 */
  readonly calmOfferAvailable: boolean;
  /** `[WXG-T-1191]` 结算 2× 领豆钮可点态（真源 = `BeadsGame.clearDoubleAvailable`）。 */
  readonly clearDoubleAvailable: boolean;
  /** `[WXG-T-1191]` 有可播上一局录像 ⇒ 回放钮进命中（与视图 `clearReplayAvailable` 同门）。 */
  readonly replayAvailable: boolean;
  readonly levelCount: number;
  /** 当前是否为末关（结算面板主钮文案切换）。 */
  readonly isLastLevel: boolean;
  /**
   * 当前是否为**本章末关**（P0-1 · `core-loop §8-8`）：真源 = `arcs.ts::ARCS[].levelRefs`
   * ⇒ `isBossLevelId`；章末 ⇒ 结算主钮为「查看结果」且 FINISH 走本章结算。
   */
  readonly isArcFinalLevel: boolean;
  readonly panel: PausePanel;
  readonly clearPanel: ClearPanel;
  readonly finishPanel: FinishPanel;
  readonly sprintSettle: SprintSettlePanel;
  /** 购买确认弹窗是否打开（模态：打开时只有它自己的钮可点，ux-spec §3.7）。 */
  readonly buyConfirmOpen: boolean;
  /** 购买确认弹窗「看视频」按钮是否可用。 */
  readonly buyConfirmAdUsable: boolean;
  /** `[WXG-T-1222]` 包 3：退出确认态（失败放弃 / 暂停·结算·通关回主菜单共用确认对话框）。 */
  readonly failConfirming: boolean;
  readonly assistAdUsable?: boolean;
  /** `[WXG-T-1376 · B6]` 寻珠钮可见门（与 `HudRouterHost` 同源；缺省按 `true` 兼容独立夹具）。 */
  readonly showLocateHint?: boolean;
  /** `[WXG-T-1361]` 与 `HudRouter` 同源的紧凑 3 槽开关、携带槽与道具栏可见门。 */
  readonly hourglassSlotEnabled: boolean;
  readonly activePowerupSlots?: PowerupLoadout;
  readonly powerupBarVisible: boolean;
}

export class ControlMap {
  /** 按下态的屏幕→设计坐标暂存（复用，不被保留）。 */
  private readonly _pressPoint = { x: 0, y: 0 };

  constructor(private readonly _host: ControlMapHost) {}

  /**
   * 抬起提交门的**按下腿**（WXG-T-295 · `input-control §2.1` v2.13）：该点落在哪颗
   * **按钮类控件**上 ⇒ 返回其 id；落在非按钮（托盘槽 / 棋盘格 / 遮罩空白 / slider 轨）
   * 上 ⇒ 返回 `''`（= 维持按下即提交，本门不管）。
   * ⚠ 命中序必须与 `_routeTap` **逐条同序**，几何一律走同一批 `hit*` helper（⛔ 不写第二套
   * 坐标）；两条腿任一改动必须同步另一条，否则「按下判 A、抬起判 B」= 热区漂移（同
   * `meta-view::hitTestMeta` 头注口径）。只读、零分配（返回值全是常量串或 `''`）。
   */
  hitUi(x: number, y: number): string {
    // 购买确认弹窗模态：其余控件一律让位（`ux-spec §3.7`，与 `_routeTap` 顶部同序）。
    if (this._host.buyConfirmOpen) return hitBuyConfirm(x, y, this._host.buyConfirmAdUsable) ?? '';
    const phase = this._host.phase;
    // 暂停 / 结算 / 通关的退出确认态（模态：只认 confirm 两钮，暂停等面板让位）。
    if (
      this._host.failConfirming
      && (phase === 'paused' || phase === 'level-clear' || phase === 'finish')
    ) {
      if (rectContains(failConfirmLayout().closeRect, x, y)) return 'confirm-close';
      for (const b of failConfirmLayout().buttons) if (rectContains(b.rect, x, y)) return b.id;
      return '';
    }
    if (phase === 'playing') {
      const nav = this._host.board.navigationHit(x, y);
      if (nav) return nav;
      const zc = this._host.board.zoomHit(x, y);
      if (zc === 'track') return ''; // 拖拽控件，按下腿已在本函数上方分流
      if (zc) return zc; // 'reset' | 'fit'
      // `[WXG-T-1206]` 免费「寻珠指路」钮：与 `HudRouter.route` 逐条同序（navigationHit 之后、
      // hitGear 之前）；全模式可用（含禅意），⛔ 不进下方禅意让位段。
      if ((this._host.showLocateHint ?? true) && hitLocateHintButton(x, y)) return 'locateHint';
      if (hitGear(x, y, this._host.hudDy, this._host.safeTop, this._host.capsuleBottom)) return 'gear';
      // `[WXG-T-1189]` 禅意：道具卡 / 扩槽钮按下腿整段让位（与 `HudRouter.route` 同序同门）。
      if (this._host.mode !== 'zen') {
        if (this._host.powerupBarVisible) {
          const card = hitPowerupCard(x, y, this._host.hourglassSlotEnabled, this._host.activePowerupSlots);
          if (card) return card; // 'windowRestore' | 'randomRestore' | 'trayRestore' | 'hourglass'
        }
        if (hitExpandButton(x, y, this._host.trayCanExpand)) return 'expand';
      }
      return ''; // 路由 4 托盘 / 5 网格 = 落子与取回目标，非按钮
    }
    if (phase === 'paused') return this._host.panel.hitTest(x, y, this._host.mode, this._host.assistAdUsable ?? true) ?? '';
    if (phase === 'level-clear') return this._host.clearPanel.hitTest(x, y, this.clearPanelOptions()) ?? '';
    if (phase === 'finish') return this._host.finishPanel.hitTest(x, y) ?? '';
    if (phase === 'game-over') {
      // `[WXG-T-1222]` 包 3：放弃确认态 = 模态子层（右上叉 `'confirm-close'` 按下腿独立报，
      // `hitUi` 腿命中 `closeRect` 走 `hitFailConfirm` 返 `'confirm-no'`）。
      if (this._host.failConfirming) {
        if (rectContains(failConfirmLayout().closeRect, x, y)) return 'confirm-close';
        for (const b of failConfirmLayout().buttons) if (rectContains(b.rect, x, y)) return b.id;
        return '';
      }
      if (this._host.mode === 'sprint') return this._host.sprintSettle.hitTest(x, y) ?? '';
      return hitFailPanel(x, y, this._host.reviveAvailable, this._host.calmOfferAvailable) ?? '';
    }
    return '';
  }

  /** 面板几何/文案选项（末关切「查看结果」；`[WXG-T-1191]` 普通态走 8 组合冻结表）。 */
  clearPanelOptions(): ClearPanelOptions {
    if (this._host.mode === 'zen') return CLEAR_OPTS_ZEN; // [WXG-T-1189] 禅意完工态
    if (this._host.mode === 'daily') return CLEAR_OPTS_DAILY; // [WXG-T-1190] 每日通关态
    const h = this._host;
    const idx =
      ((h.isArcFinalLevel || h.isLastLevel ? 1 : 0) << 2) |
      ((h.replayAvailable ? 1 : 0) << 1) |
      (h.clearDoubleAvailable ? 1 : 0);
    return CLEAR_OPTS_TABLE[idx]!;
  }

  /**
   * 按下态命中（EP12-S4 续办 · screens.md 控件矩阵「按下」列）：手指**按住**时落在哪块**可见**
   * 面板的哪颗钮上（无 ⇒ `null`）。与各面板 `hitTest` **同一几何**，但按 `visible` 而非相位/
   * `interactive` 判。**WXG-T-295 时基翻版注**：面板钮改「抬起才提交」⇒ 按下态的语义变为
   * **按住期间亮、抬起提交那帧即灭**（旧「按下即提交 ⇒ 淡出期内续亮到淡完」的承载理由随之时基
   * 消解：切相位与起淡出同帧发生在手指已离开的抬起帧）。只读、零分配。
   */
  pressedButton(): string | null {
    const services = this._host.services;
    if (!services || !services.input.snapshot.isDown) return null;
    const snap = services.input.snapshot;
    services.viewport.screenToDesign(this._pressPoint, snap.x, snap.y);
    const x = this._pressPoint.x;
    const y = this._pressPoint.y;
    // `[WXG-T-1222]` 包 3：购买确认模态（与 `hitUi` 同序）——右上叉独立报 `'buy-close'`，
    // 双钮报各自 id；其余落点零按下态。
    if (this._host.buyConfirmOpen) {
      const layout = buyConfirmLayout(this._host.buyConfirmAdUsable);
      if (rectContainsBuy(layout.closeRect, x, y)) return 'buy-close';
      for (const b of layout.buttons) if (rectContainsBuy(b.rect, x, y)) return b.id;
      return null;
    }
    // 暂停 / 结算 / 通关的退出确认态优先于下层相位面板（同 hitUi）。
    if (
      this._host.failConfirming
      && (this._host.phase === 'paused' || this._host.phase === 'level-clear' || this._host.phase === 'finish')
    ) {
      if (rectContains(failConfirmLayout().closeRect, x, y)) return 'confirm-close';
      for (const b of failConfirmLayout().buttons) if (rectContains(b.rect, x, y)) return b.id;
      return null;
    }
    if (this._host.finishPanel.visible) return hitFinishPanel(x, y);
    if (this._host.clearPanel.visible) return hitClearPanel(x, y, this.clearPanelOptions());
    if (this._host.sprintSettle.visible) return hitSprintSettle(x, y);
    if (this._host.panel.visible) {
      // `[WXG-T-1222]` 包 3：暂停右上叉按下态独立报 `'pause-close'`
      // （防按下 ✕ 时误亮「继续」钮；`hitUi` 腿仍走 `panel.hitTest` 返 `'resume'`）。
      if (rectContains(pausePanelLayout(this._host.mode, this._host.assistAdUsable ?? true).closeRect, x, y)) return 'pause-close';
      for (const b of pausePanelLayout(this._host.mode, this._host.assistAdUsable ?? true).buttons) if (rectContains(b.rect, x, y)) return b.id;
      return null;
    }
    if (this._host.phase === 'game-over' && this._host.mode !== 'sprint') {
      // `[WXG-T-1222]` 包 3：放弃确认态走 hitFailConfirm（含右上叉 `'confirm-close'`）。
      if (this._host.failConfirming) {
        if (rectContains(failConfirmLayout().closeRect, x, y)) return 'confirm-close';
        for (const b of failConfirmLayout().buttons) if (rectContains(b.rect, x, y)) return b.id;
        return null;
      }
      return hitFailPanel(x, y, this._host.reviveAvailable, this._host.calmOfferAvailable);
    }
    return null;
  }
}

/**
 * `[WXG-T-1360]` 渐进结算选项扩展：在 `ControlMap.clearPanelOptions()` 冻结表之上叠加
 * `showSkinsShortcut` / `showPostcardShare`（缓存按基选项引用 + 2 bit 掩码懒建 ⇒ 热路径零分配）。
 * F5c（WXG-T-1413）自宿主 `beads-game.ts` 并入本文件（避免同级新文件 runtime 引父类破 R-1）。
 */
export class ProgressiveControlMap extends ControlMap {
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
