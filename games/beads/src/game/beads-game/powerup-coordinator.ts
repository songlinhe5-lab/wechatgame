/** 道具与解环器协调（Wave C5 · WXG-T-1384）；权威状态留在宿主，禁反引 `../beads-game.js`。 */
import { type GameServices } from '@wxgame/framework';
import { BEADS_AD_PLACEMENTS, isPlacementAdUsable } from '../../config/ad-placements.js';
import { POWERUP_BUY_DENIED_HINT, POWERUP_CAST_FREEZE_MAX_PER_LEVEL, POWERUP_CAST_FREEZE_S, POWERUP_TRAY_EMPTY_HINT, type AllPowerupType, type PowerupLevel, type PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS } from '../../config/tuning/gameplay-scoring.js';
import { PANEL_IN_MS } from '../../config/tuning/menu-clear.js';

import { levelIdOf, type BeadsLevelRaw } from '../../config/levels.js';
import { BeadGrid } from '../../entities/grid.js';
import { Tray } from '../../entities/tray.js';
import {
  PowerupSystem,
  type AffectedCell,
  type MisplacedBead,
  type PowerupInputs,
  type PowerupOutcome,
  type TrayBead,
  type TrayMove,
} from '../../systems/powerups.js';
import { normalizePowerupLevel, type PowerupLevels } from '../../systems/powerup-upgrade.js';
import type { BeadsEvents } from '../beads-game-types.js';
import type { BeadsPhase, GameMode } from '../state.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { BoardAnchor } from './board-tap-router.js';
import type { BeadConservation } from './bead-conservation.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { PowerupCommandMeta } from './run-flow-ops.js';
import { recordSolverLand, type SolverFxQueue } from './solver-fx-queue.js';
import { TutorialScene4Consume } from './powerup/scene4-consume.js';
import { HourglassFlow } from './powerup/hourglass-flow.js';
import { PowerupAimingController } from './powerup/aiming-controller.js';
import { collectMisplacedBeads, computeBrushAnchor, emitPowerupSweepVfx, executeAnchoredPowerup, executePreauthorizedSmartPowerup } from './powerup/smart-exec.js';

/** 主类装配给道具协调器的宿主面（只读字段经 getter 惰性回指，写口与回调单点委派）。 */
export interface PowerupCoordinatorHost {
  // ── 只读状态面（⛔ 本模块不复制状态；换关重建后 getter 仍取到最新引用）──
  readonly mode: GameMode; readonly phase: BeadsPhase; readonly replaySandbox: boolean;
  readonly grid: BeadGrid; readonly tray: Tray; readonly boardSelected: BoardAnchor | null;
  readonly powerups: PowerupSystem; readonly powerupLevels: PowerupLevels;
  readonly levels: readonly BeadsLevelRaw[]; readonly levelIndex: number;
  readonly services: GameServices | null; readonly reduceMotion: boolean;
  readonly powerupAimingEnabled?: boolean;
  readonly fx: FeedbackFx; readonly conservation: BeadConservation;
  readonly pendingBuy: AllPowerupType | null; readonly watchingAd: boolean;
  readonly freezeRemainingSec: number; readonly castFreezeCountThisLevel: number;
  readonly onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  /** `[WXG-T-1428 · T-Fix-02]` 非破坏件读取某型道具库存件数（Scene 4 挂起腿判定「先库存后免费」优先级用，⛔ 不扣减）。 */
  readonly powerupInventoryCount?: (type: AllPowerupType) => number;
  readonly hasPowerupInventoryReader?: boolean;
  readonly onPowerupFreeSpent?: (depleted: Readonly<Record<PowerupType, boolean>>) => void;
  readonly onPowerupPurchase?: (type: PowerupType) => boolean;
  readonly onHourglassPurchase?: () => boolean;
  // ── 写口 / 回调（真源一律在宿主）──
  setPendingBuy(type: AllPowerupType | null): void;
  openBuyConfirmModal(durationMs: number): void; resetBuyConfirmModal(): void;
  setClockArmed(): void; emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  /** 定格沙漏冻结起播：同时复位解冻告警门（原 `_freezeRemainingSec` + `_freezeThawWarned`）。 */
  setFreezeState(durationSec: number): void;
  /** 演出短冻结起播：写 `durationSec` 并把本关计数 +1（`I-5` 上限门由调用方判）。 */
  armCastFreeze(durationSec: number): void;
  /** 激励视频点火（`powerup` 腿）：置在飞广告种类 / 待发道具 / 广告锁，发 `iaa:click` 并请求广告。 */
  startPowerupAd(type: PowerupType, placement: string): void;
  cancelSmartSelect(): void; completeStage(): void; transitionToClear(): void;
  showHint(text: string, ttlMs: number, tone: ToastTone): void; clearHint(): void;
  reportPowerupCommand(type: PowerupType, effectiveLevel?: PowerupLevel, meta?: PowerupCommandMeta): void;
  armSolverFx(cells: readonly { row: number; col: number }[], type?: PowerupType): void;
  armVisualSolverFx?(
    namedCells: readonly { readonly row: number; readonly col: number }[],
    landCells: readonly { readonly row: number; readonly col: number }[],
    landSteps: readonly number[],
    type: 'windowRestore' | 'randomRestore',
    waveImpacts?: readonly { readonly step: number; readonly row: number; readonly col: number; readonly colorIdx: number }[],
  ): void;
  /** 宿主 `usePowerup` / `enter` 即时清零所有提示与倒计时（零同级互引）。 */
  readonly boardLayout?: import('../../config/tuning/board-camera.js').GridLayout; readonly trayDrawRows?: () => number; onClearAllHints?(): void;
  focusBoardCellIfOffscreen?(row: number, col: number): void;
}

/**
 * 道具（S6）与解环器协调器。方法序与拆分前 `#region powerups-solver` 逐字一致
 * （`_openFailModal` / `_setFailConfirming` 除外，留在 `BeadsGame`）。
 */
export class PowerupCoordinator {
  /** `[WXG-T-1428]` Scene 4 强引导「落地后扣次」状态机。 */
  private readonly _scene4: TutorialScene4Consume;
  /** `[WXG-T-1428]` 定格沙漏发动链。 */
  private readonly _hourglass: HourglassFlow;
  private readonly _aiming: PowerupAimingController;
  constructor(private readonly _host: PowerupCoordinatorHost) {
    this._scene4 = new TutorialScene4Consume(_host); this._hourglass = new HourglassFlow(_host); this._aiming = new PowerupAimingController(_host);
  }
  get aimingActive(): '' | PowerupType { return this._aiming.active; }
  hasPreauthorized(type: PowerupType): boolean { return this._aiming.hasPreauthorized(type); }
  clearAllPreauthorized(): void { this._aiming.clearAllPreauthorized(); }
  cancelAiming(): void { this._aiming.cancel(); }
  hitAimCancelBanner(x: number, y: number, hudDy: number): boolean { return this._aiming.hitCancelBanner(x, y, hudDy); }
  requestAiming(type: PowerupType): boolean { return this._aiming.request(type, this.canAffordDirect(type) || this._aiming.hasPreauthorized(type), () => this.usePowerup(type), (t, r, c, s) => this.usePowerupAnchored(t, r, c, s)); }
  routeAimingTap(x: number, y: number, hudDy: number, trayCap: number, trayRows: number, width: number, hit: (px: number, py: number) => { row: number; col: number } | null): boolean { return this._aiming.routeTap(x, y, hudDy, trayCap, trayRows, width, hit, (t, r, c, s) => this.usePowerupAnchored(t, r, c, s)); }
  beginAimDrag(x: number, y: number, justUp: boolean, lay: import('../../config/tuning/board-camera.js').GridLayout, trayRows: number, hudDy: number, hit: (px: number, py: number) => { row: number; col: number } | null): boolean { return this._aiming.beginDrag(x, y, justUp, lay, trayRows, hudDy, hit, (t, r, c, s) => this.usePowerupAnchored(t, r, c, s)); }
  moveAimDrag(x: number, y: number, lay: import('../../config/tuning/board-camera.js').GridLayout): boolean { return this._aiming.moveDrag(x, y, lay); }
  endAimDrag(): boolean { return this._aiming.endDrag((t, r, c, s) => this.usePowerupAnchored(t, r, c, s)); }
  cancelAimDrag(): void { this._aiming.cancelDrag(); }
  usePowerupAnchored(type: PowerupType, row: number, col: number, slot = -1, lv?: PowerupLevel): boolean {
    const pre = this._aiming.takePreauthorized(type);
    const ok = executeAnchoredPowerup(this._host, type, row, col, slot, lv, pre ?? undefined);
    if (!ok && pre !== null) { this._aiming.armPreauthorized(type, pre); this._aiming.enter(type); this._host.showHint(type === 'randomRestore' ? '当前所选颜色暂无可归位豆子' : '该区域暂无错位豆，请移动框选', 1600, 'warning'); }
    return ok;
  }

  /** `[WXG-T-1428 · T-Fix-02/06]` Scene 4 效果落地提交腿（转调 `_scene4.commit`）；无挂起 ⇒ 零副作用。 */
  commitTutorialScene4Consume(): void {
    this._scene4.commit();
  }

  /** `[WXG-T-1428 · T-Fix-02/06]` 某道具当下经济上可免费/有库存直施（转调 `_scene4.canAfford`，⛔ 不扫盘）。 */
  canAffordDirect(type: AllPowerupType): boolean {
    return this._scene4.canAfford(type);
  }

  /**
   * S2 route 2 — 道具卡点击，一次原子结算（powerups §2.3）。
   * 托盘零读写；仅生效时返回 true，`exhausted` 弹购买确认，`empty`/`invalid` 静默 false。
   */
  usePowerup(type: PowerupType, levelOverride?: PowerupLevel): boolean {
    if (this._host.mode === 'zen') return false; // [WXG-T-1189] 禅意禁用道具（Q2=A 双保险 API 腿）
    if (this._host.phase !== 'playing') return false;
    this._host.cancelSmartSelect(); this._host.onClearAllHints?.(); // [WXG-T-1151 · spec §3.4] 道具使用 ⇒ 清挂起槽与提示
    const pool = this.misplacedBeads();
    // `[WXG-T-1428 · T-Fix-02]` **Scene 4 强引导挂起扣次腿**：命中 `tutorial.scene === 'scene4_stuck_powerup'`
    // 且道具当下可免费/有库存直施 ⇒ 先走 `requestAuthorized` 施放效果（不经库存扣减 / 不写
    // `_freeDepleted`），挂起待 `commitTutorialScene4Consume` 落地时一次性提交；中途强退 ⇒ 永不到达
    // ⇒ 零扣次零落档。未命中 Scene 4 / 经济不可直施 ⇒ 不侵入下方常规腿。本腿早于常规腿置空旧挂起，
    // 防止上一局残留误提交。
    this._scene4.reset();
    if (!this._host.replaySandbox && this._host.fx.tutorial.scene === 'scene4_stuck_powerup') {
      const tutInputs = this.buildInputs(levelOverride, type);
      const tutCastable =
        pool.length > 0 &&
        (type !== 'trayRestore' ||
          ((tutInputs.tray?.length ?? 0) > 0 && (tutInputs.empties?.length ?? 0) > 0));
      const invCount = this._host.powerupInventoryCount?.(type) ?? 0;
      const viaInventory = invCount > 0;
      const freeLeg = !viaInventory && this._host.powerups.freeUses(type) > 0;
      if (tutCastable && (viaInventory || freeLeg)) {
        const tutOutcome = this._host.powerups.requestAuthorized(type, pool, tutInputs);
        if (tutOutcome.kind === 'used') {
          this._scene4.begin(type, viaInventory);
          this.applyPowerupUse(tutOutcome, tutInputs.preferredColors);
          this._host.reportPowerupCommand(type, tutOutcome.effectiveLevel);
          return true;
        }
      }
    }
    // `[WXG-T-1356 · T-Fix-04]` **库存优先腿**（Wave 3-B 壳层接线契约）：已注入
    // `onConsumePowerupInventory` ⇒ 先做零扣减非空检查（空盘 / trayRestore 无归位珠
    // 拒用不扣库存），放行走 `requestAuthorized` 点名生效并发 `source:'inventory'`
    // 埋点；库存拒绝 ⇒ 落入豆购确认（`confirmPowerupBuy` 生效后补发 `source:'purchase'`）。
    // ⛔ 影子重演不进本腿；未注入时原 `_powerups.request` 免费腿逐位不变。
    if (!this._host.replaySandbox && this._host.onConsumePowerupInventory) {
      const inputs = this.buildInputs(levelOverride, type);
      // `[WXG-T-1356 · T-Fix-05]` `castable` 补齐 `empties` 腿：托盘空 / 盘面无空格
      // ⇒ 施放必 no-op ⇒ 拒用且**绝不弹购买确认**（防确认腿静默扣豆）。
      const castable =
        pool.length > 0 &&
        (type !== 'trayRestore' ||
          ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0));
      if (castable && this._host.onConsumePowerupInventory(type) === true) {
        const invOutcome = this._host.powerups.requestAuthorized(type, pool, inputs);
        if (invOutcome.kind === 'used') {
          this.applyPowerupUse(invOutcome, inputs.preferredColors);
          const invLevel = this._host.levels[this._host.levelIndex];
          this._host.emit('powerup_inventory_used', {
            type,
            levelId: invLevel ? levelIdOf(invLevel) : '',
            mode: this._host.mode,
            source: 'inventory',
          });
          this._host.reportPowerupCommand(type, invOutcome.effectiveLevel);
          return true;
        }
      }
      // 库存未放行 / 不可施放（含 trayRestore 空托盘）⇒ 购买确认（exhausted 同款闸门口径）。
      if (!castable || !this._host.powerups.canPurchase(type)) {
        const emptyTray = type === 'trayRestore' && (inputs.tray?.length ?? 0) === 0;
        this._host.showHint(emptyTray ? POWERUP_TRAY_EMPTY_HINT : POWERUP_BUY_DENIED_HINT, emptyTray ? 1600 : 0, 'warning');
        return false;
      }
      this._host.clearHint();
      this._host.setPendingBuy(type);
      this._host.openBuyConfirmModal(this._host.reduceMotion ? 0 : PANEL_IN_MS);
      return false;
    }
    // 影子沙箱（ADR-0038 DEC-2-3）：走「已授权」通道——跳过免费额度门槛、不写
    // `_freeDepleted`、不弹购买确认；仍累计本关使用数（重演内部计数一致）。
    // `[WXG-T-1358 · spec §2.3]` 等级注入统一走 `_powerupInputs(levelOverride, type)`。
    const inputs = this.buildInputs(levelOverride, type);
    const outcome = this._host.replaySandbox
      ? this._host.powerups.requestAuthorized(type, pool, inputs)
      : this._host.powerups.request(type, pool, inputs);
    if (outcome.kind === 'exhausted') {
      // 免费次数用尽 ⇒ **豆子购买**（§3.6 v1.80 唯一出口）：先弹确认（`ux-spec §3.7`），
      // 此刻**零扣豆、零事件**；确定才走 {@link confirmPowerupBuy}。
      if (pool.length === 0 || !this._host.powerups.canPurchase(type)) {
        this._host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      this._host.clearHint();
      this._host.setPendingBuy(type);
      // `[WXG-T-1222]` 包 3：确认弹窗 Q 弹时钟起跳（`reduceMotion` ⇒ 时长 0 直通）。
      this._host.openBuyConfirmModal(this._host.reduceMotion ? 0 : PANEL_IN_MS);
      return false;
    }
    if (outcome.kind !== 'used') return false;
    this.applyPowerupUse(outcome, inputs.preferredColors);
    // 免费腿用掉即落档（§3.6 v1.95「必须入档」；购买腿不经过此路径；影子不落档）。
    if (!this._host.replaySandbox) this._host.onPowerupFreeSpent?.(this._host.powerups.freeDepleted);
    this._host.reportPowerupCommand(type, outcome.effectiveLevel);
    return true;
  }

  /** `[WXG-T-1356 · spec §2.4-2]` 定格沙漏发动腿（I-3）→ 转调 `powerup/hourglass-flow.ts::use`。 */
  useHourglass(): boolean {
    return this._hourglass.use();
  }

  /** `[WXG-T-1361 · B2=A]` HUD 点击定格沙漏入口 → 转调 `powerup/hourglass-flow.ts::requestFromHud`。 */
  requestHourglassFromHud(): boolean { return this._hourglass.requestFromHud(); }
  buyConfirmAdUsable(): boolean { const p = this._host.pendingBuy; return p !== null && p !== 'hourglass' && isPlacementAdUsable(this._host.services, this.powerupAdPlacement(p)); }

  /**
   * 注入账号级免费额度耗尽标志（§3.6 v1.95；shell 在 meta 载档后调用一次）。
   * 透传 {@link PowerupSystem.setFreeDepleted}（仅收布尔字段，缺省不动）。
   */
  setPowerupFreeDepleted(flags: Partial<Record<PowerupType, boolean>>): void {
    this._host.powerups.setFreeDepleted(flags);
  }

  /**
   * 确认购买（弹窗「豆子购买」）：扣豆**一次** + 生效**一次** + 关窗。
   * 棋盘已无错位珠 / 未接扣款腿 ⇒ 关窗 + 轻提示（v1.95 删除「达上限」路径）；
   * **豆子不足 ⇒ 轻提示、零扣款、面板不关闭**（`powerups-v2 §2.6` / §8-20(c)：可改选看视频）。
   */
  confirmPowerupBuy(): boolean {
    if (this._host.mode === 'zen') return false; // [WXG-T-1189] 禅意禁用道具购买（Q2=A）
    const type = this._host.pendingBuy;
    if (!type || this._host.phase !== 'playing') {
      this.cancelPowerupBuy();
      return false;
    }
    if (type === 'hourglass') {
      const level = this._host.levels[this._host.levelIndex];
      if (!level || this._host.freezeRemainingSec > 0 || !this._host.powerups.canUseHourglass(this._host.mode) || !this._host.onHourglassPurchase) {
        this.cancelPowerupBuy();
        this._host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      if (!this._host.onHourglassPurchase()) {
        // 余额不足 ⇒ 不关窗 + 轻提示。
        this._host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
        return false;
      }
      this._host.setPendingBuy(null);
      this._host.resetBuyConfirmModal();
      this._hourglass.activate(level, 'purchase');
      return true;
    }
    const pool = this.misplacedBeads();
    // `[WXG-T-1356 · T-Fix-05]` 扣豆前先验 `castable`（与 {@link usePowerup} 库存优先腿
    // 同口径）：trayRestore 托盘空 / 无落点 ⇒ 关窗零扣豆拒用，⛔ 静默扣豆 no-op。
    const inputs = this.buildInputs(undefined, type);
    const castable =
      pool.length > 0 &&
      (type !== 'trayRestore' ||
        ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0));
    if (!castable || !this._host.powerups.canPurchase(type) || !this._host.onPowerupPurchase) {
      this.cancelPowerupBuy();
      this._host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    if (!this._host.onPowerupPurchase(type)) {
      // `[WXG-T-1262]` 余额不足 ⇒ ⛔ 不关窗（双通道出口仍在，玩家可改点「看视频」）。
      this._host.showHint(POWERUP_BUY_DENIED_HINT, 0, 'warning');
      return false;
    }
    this._host.setPendingBuy(null); this._host.resetBuyConfirmModal();
    if (this._host.powerupAimingEnabled) {
      if (type === 'trayRestore') return executePreauthorizedSmartPowerup(this._host, type, 'purchase');
      this._aiming.armPreauthorized(type, 'purchase'); this._aiming.enter(type); return true;
    }
    // `[WXG-T-1356 · T-Fix-05]` 复用扣豆前的 `inputs`（同帧快照，⛔ 二次扫描）。
    const outcome = this._host.powerups.purchase(type, pool, inputs);
    if (outcome.kind !== 'used') return false;
    this.applyPowerupUse(outcome, inputs.preferredColors);
    // `[WXG-T-1356 · T-Fix-04]` 壳层已接库存能力 ⇒ 豆购生效同发埋点（与沙漏同 schema）。
    if (this._host.onConsumePowerupInventory && !this._host.replaySandbox) {
      const buyLevel = this._host.levels[this._host.levelIndex];
      this._host.emit('powerup_inventory_used', {
        type,
        levelId: buyLevel ? levelIdOf(buyLevel) : '',
        mode: this._host.mode,
        source: 'purchase',
      });
    }
    this._host.reportPowerupCommand(type, outcome.effectiveLevel); // 录像只认「已生效」意图（购买腿同口径）
    return true;
  }

  /** 取消购买（弹窗右上叉 / 点板外）：零副作用关窗。 */
  cancelPowerupBuy(): void {
    this._host.setPendingBuy(null);
    this._host.resetBuyConfirmModal(); // `[WXG-T-1222]` 包 3：Q 弹时钟随关窗硬复位
  }

  private _isCastable(type: PowerupType, pool: readonly MisplacedBead[], inputs: PowerupInputs): boolean {
    return pool.length > 0 && (type !== 'trayRestore' || ((inputs.tray?.length ?? 0) > 0 && (inputs.empties?.length ?? 0) > 0));
  }

  private _showDeniedHint(type: PowerupType, inputs: PowerupInputs): void {
    const emptyTray = type === 'trayRestore' && (inputs.tray?.length ?? 0) === 0;
    this._host.showHint(emptyTray ? POWERUP_TRAY_EMPTY_HINT : POWERUP_BUY_DENIED_HINT, emptyTray ? 1600 : 0, 'warning');
  }

  /**
   * 双通道弹窗「看视频」腿（`powerups-v2 §2.6`，无每日次数上限）：
   * 仅 `onRewarded` 生效道具；`onDismissed`/`onError` 不发奖并保留弹窗。
   */
  watchPowerupAd(): boolean {
    if (this._host.mode === 'zen') return false;
    const type = this._host.pendingBuy;
    if (!type || type === 'hourglass' || this._host.phase !== 'playing' || this._host.watchingAd) return false;
    const pool = this.misplacedBeads(), inputs = this.buildInputs(undefined, type);
    if (!this._isCastable(type, pool, inputs) || !this._host.powerups.canPurchase(type)) {
      this.cancelPowerupBuy();
      this._showDeniedHint(type, inputs);
      return false;
    }
    const services = this._host.services;
    if (!services) return false;
    const placement = this.powerupAdPlacement(type);
    if (!isPlacementAdUsable(services, placement)) {
      this._host.showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
      return false;
    }
    this._host.startPowerupAd(type, placement);
    return true;
  }

  /** 激励视频看完发奖腿：决策 1A 下直通最优锚点智能执行 + GPU 光效 + 浮牌；旧轨保持逐位兼容。 */
  execRewardedAdPowerup(type: PowerupType): boolean {
    const pool = this.misplacedBeads(), inputs = this.buildInputs(undefined, type);
    if (!this._isCastable(type, pool, inputs) || !this._host.powerups.canPurchase(type)) {
      this._showDeniedHint(type, inputs);
      return false;
    }
    if (this._host.powerupAimingEnabled) {
      if (type === 'trayRestore') return executePreauthorizedSmartPowerup(this._host, type, 'ad');
      this._aiming.armPreauthorized(type, 'ad'); this._aiming.enter(type); return true;
    }
    const outcome = this._host.powerups.purchase(type, pool, inputs);
    if (outcome.kind !== 'used') return false;
    this.applyPowerupUse(outcome, inputs.preferredColors);
    this._host.reportPowerupCommand(type, outcome.effectiveLevel);
    return true;
  }

  powerupAdPlacement(type: PowerupType): string {
    if (type === 'windowRestore') return BEADS_AD_PLACEMENTS.powerupWindow;
    if (type === 'randomRestore') return BEADS_AD_PLACEMENTS.powerupRandom;
    return BEADS_AD_PLACEMENTS.powerupTray;
  }

  /**
   * 道具**生效腿**（免费与购买共用，唯一点名落地处）。
   *
   * G2′（用户 2026-09-17 裁定「甲」）：本帧**只点名不动手** —— 相 A 200ms 闪环期间棋盘保持原样，
   * `bead:placed` 与过关判定全部推到相 B 各自到点的那一帧（`SolverFxController.step`）。
   * 事件载荷 = 点名格（§1.6.2a「affectedCells = 预警高亮的格」）+ `trayRestore` 的
   * `traySlots`（§2.4 托盘清空信号）；音频派发（S6）零变化。
   *
   * ⚠ v1.95 分流（WXG-T-431）：`trayRestore` **同帧动手**（`_execTrayPlan`）——
   * `powerups-v2 §2.2.5` 伪代码无相 A/相 B，且 plan 与动手同帧 ⇒ 盘面/托盘状态
   * 与 plan 完全一致（零重算、零重消费 Rng）；另两件照旧走 G2′ 队列。
   */
  applyPowerupUse(
    outcome: Extract<PowerupOutcome, { kind: 'used' }>,
    preferredColors?: readonly number[],
  ): void {
    this._host.clearHint();
    // `[WXG-T-1358 · spec §2.3]` 仅 outcome 显式带等级时写入 `effectiveLevel`（旧形状不变）。
    const payload: {
      type: string;
      affectedCells: readonly { row: number; col: number }[];
      traySlots?: readonly number[];
      effectiveLevel?: PowerupLevel;
    } = { type: outcome.type, affectedCells: outcome.affectedCells };
    if (outcome.traySlots) payload.traySlots = outcome.traySlots;
    if (outcome.effectiveLevel !== undefined) payload.effectiveLevel = outcome.effectiveLevel;
    this._host.emit('powerup:used', payload);
    this._host.fx.startSweep(); // G3 扫光（表现层，不影响裁决）：与 §1.6.2a 解环器归位同帧启动
    const anchor = computeBrushAnchor(outcome.traySlots, outcome.affectedCells);
    const wr = outcome.windowRect;
    this._host.fx.startPowerupFx(
      outcome.type,
      outcome.type === 'windowRestore' ? (wr ? { ironRect: wr } : undefined) : outcome.type === 'trayRestore' ? anchor : undefined,
    );
    let traySpan: { minSlot: number; maxSlot: number } | undefined;
    if (outcome.type === 'trayRestore' && outcome.traySlots && outcome.traySlots.length > 0) {
      let minSlot = outcome.traySlots[0]!;
      let maxSlot = outcome.traySlots[0]!;
      for (let i = 1; i < outcome.traySlots.length; i++) {
        const s = outcome.traySlots[i]!;
        if (s < minSlot) minSlot = s;
        if (s > maxSlot) maxSlot = s;
      }
      traySpan = { minSlot, maxSlot };
    }
    emitPowerupSweepVfx(this._host, outcome.type, {
      anchorRow: outcome.type === 'windowRestore' && wr ? Math.floor(wr.row + wr.rows * 0.5) : anchor.brushToRow,
      anchorCol: outcome.type === 'windowRestore' && wr ? Math.floor(wr.col + wr.cols * 0.5) : anchor.brushToCol,
      beadCount: outcome.affectedCells.length,
      level: outcome.effectiveLevel ?? this._host.powerupLevels[outcome.type],
      windowRect: wr,
      traySpan,
    });
    // `[WXG-T-1358 · T-Fix-02]` `_execTrayPlan` 返回本批是否触发通关/过 stage：冲刺模式
    // 同步切入下一 Stage 会装入全新未完成棋盘，不能再用 `!this._grid.isComplete()` 判通关。
    const trayCompleted = outcome.trayPlan ? this.execTrayPlan(outcome.trayPlan) : false;
    if (!outcome.trayPlan) this._host.armSolverFx(outcome.affectedCells, outcome.type);
    // `[WXG-T-1358 · spec §2.2]` 扫豆刷 Lv2/Lv3 额外直归（⛔ 不塞入 `_execTrayPlan` 破坏守恒）：
    // 归位批同步完结后再从最新错位珠点名，交既有 G2′ 队列落地；Lv1 零额外调用 / 零 RNG。
    if (
      !trayCompleted &&
      this._host.phase === 'playing' &&
      outcome.trayBonusCount !== undefined &&
      outcome.trayBonusCount > 0 &&
      !this._host.grid.isComplete()
    ) {
      const bonusCells = this._host.powerups.selectTrayBonusCells(
        this.misplacedBeads(),
        outcome.trayBonusCount,
        preferredColors,
      );
      this._host.armSolverFx(bonusCells, 'trayRestore');
    }
    // `[WXG-T-1356 · spec §2.4-2 I-5]` 演出短冻结：扫豆刷 / 窗口刷生效同帧 ⇒ 0.8s 演出窗
    // （暂停连击衰减与倒计时显示；⛔ 不停主钟、不进 `_freezeTotalSec` ⇒ 无需判星补偿）；
    // 每关上限 `POWERUP_CAST_FREEZE_MAX_PER_LEVEL`，任何有效手动操作即止（五刷新点）。
    if (
      (outcome.type === 'trayRestore' || outcome.type === 'windowRestore')
      && this._host.castFreezeCountThisLevel < POWERUP_CAST_FREEZE_MAX_PER_LEVEL
    ) {
      this._host.armCastFreeze(POWERUP_CAST_FREEZE_S);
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
  execTrayPlan(plan: readonly TrayMove[]): boolean {
    // [WXG-T-1166 · TODO-AV-03] trayRestore 归位批前开批（`plan.length > 0` 一次；plan 与动手
    // 同帧、理论必落 ≥1 颗，防御 `continue` 全灭为不可达面）。
    if (plan.length > 0) {
      this._host.fx.powerupVfx.clearSwapArcs();
      this._host.fx.beginPlaceBatch();
    }
    const executed: Array<{
      slot: number; color: number; targetRow: number; targetCol: number;
      evictRow: number; evictCol: number; evicted: number;
    }> = [];
    for (let i = plan.length - 1; i >= 0; i--) {
      const m = plan[i]!;
      this._host.conservation.mark(); // 哨兵入口（托→盘）
      const slot = this._host.tray.slot(m.slot);
      const bead = slot && slot.state !== 'free' ? slot.colorIdx : 0;
      if (!bead) continue; // 防御：plan 与动手同帧，理论不可达
      const target = this._host.grid.cell(m.targetRow, m.targetCol)!;
      let evicted = 0;
      if (target.state === 'empty') {
        if (!this._host.grid.fill(m.targetRow, m.targetCol, bead)) continue;
      } else if (m.evictRow >= 0) {
        // 换出：被占珠落 evict 空格（fill），托盘珠进目标格（setBead 改珠色）。
        evicted = target.beadColorIdx;
        if (!this._host.grid.fill(m.evictRow, m.evictCol, evicted)) continue;
        this._host.grid.setBead(m.targetRow, m.targetCol, bead);
      } else {
        continue; // 防御：被占且无 evict 位（plan 时已保证不发生）
      }
      if (this._host.tray.takeBead(m.slot)) this._host.fx.shiftTrayFlightTargets(m.slot, -1);
      // `[WXG-T-1084]` **真正落下一步**的统一生效点（空位填 / 换出两支都经过）⇒ 起跑。
      this._host.setClockArmed();
      // [WXG-T-1147] 先 push 后 emit：批量抑制门（`attachAudioCues` 读 `fx.groupLanding`）
      // 在发事件时必须已见队列 ⇒ 本批发声改由触底拍接管。事件序逐颗不变。
      this._host.fx.pushGroupLand(m.targetRow, m.targetCol, i);
      executed.push({
        slot: m.slot, color: bead, targetRow: m.targetRow, targetCol: m.targetCol,
        evictRow: m.evictRow, evictCol: m.evictCol, evicted,
      });
      this._host.emit('bead:placed', { row: m.targetRow, col: m.targetCol, colorIdx: bead, slot: m.slot });
      this._host.conservation.check('trayRestore 归位');
    }
    // 因果双拍发射（`[WXG-T-1489]`）：①被挤错位珠先静音跳出腾坑 ②托盘珠左→右顺扫入槽。
    executed.reverse();
    let evictCount = 0;
    for (let i = 0; i < executed.length; i++) if (executed[i]!.evictRow >= 0) evictCount += 1;
    let evIdx = 0;
    for (let i = 0; i < executed.length; i++) {
      const ex = executed[i]!;
      if (ex.evictRow >= 0) {
        this._host.fx.pushBoardToBoard(ex.targetRow, ex.targetCol, ex.evictRow, ex.evictCol, ex.evicted, evIdx, evictCount, 0, true, 135);
        this._host.fx.powerupVfx.pushSwapArc(ex.targetRow, ex.targetCol, ex.evictRow, ex.evictCol, ex.evicted);
        evIdx += 1;
      }
    }
    const sweepBaseDelayMs = evictCount > 0 ? 75 : 20;
    for (let i = 0; i < executed.length; i++) {
      const ex = executed[i]!;
      this._host.fx.pushTrayToBoard(ex.slot, ex.targetRow, ex.targetCol, ex.color, i, executed.length, sweepBaseDelayMs);
    }
    // 同帧可能达成零错位 ⇒ cleared-priority（与 SolverFxController.step 序列末同判例）。
    const completed = this._host.grid.isComplete();
    if (completed) {
      if (this._host.mode === 'sprint') this._host.completeStage();
      else this._host.transitionToClear();
    }
    return completed;
  }

  /**
   * 当下棋盘上的错位珠清单（**行主序**）—— S6 请求那一刻的唯一输入。
   * v1.22 用它替换旧「托盘只读镜像」：S6 因此无状态、零双真源（连带消解 E3
   * 移交的 `noteSpawned` 失真 —— 供料关停后主循环恒不喂 `tray:spawned`）。
   */
  misplacedBeads(): MisplacedBead[] { return collectMisplacedBeads(this._host.grid); }

  /**
   * 组装 S6 的 `PowerupInputs`（按色消费式分配；锁定/就位格排除；读取期构造无状态）。
   */
  buildInputs(levelOverride?: PowerupLevel, type?: AllPowerupType): PowerupInputs {
    const grid = this._host.grid;
    // `[WXG-T-1356 · spec §2.4-2]` 老三件提质基准：当前选中色（托盘组选锚优先，次选盘面锚）；
    // 未选中 = `-1` ⇒ 不注入 `preferredEmpties`，走旧抽取路径（rng 消费序逐位等价）。
    const selColor =
      this._host.tray.selectedSlot >= 0
        ? this._host.tray.selectedColor
        : this._host.boardSelected !== null
          ? this._host.boardSelected.color
          : -1;
    // `[WXG-T-1358 · spec §2.2]` 道具生效等级：显式覆盖（I-6 广告锁 `1`）> 玩家当前等级；
    // 未传且未注入 ⇒ `1`（旧路径逐位等价）。
    const effectiveLevel: PowerupLevel =
      levelOverride !== undefined
        ? normalizePowerupLevel(levelOverride)
        : type !== undefined
          ? this._host.powerupLevels[type]
          : 1;
    // 单次行主序扫描：空位优先，按色分离收集 emptyByColor 与 misplacedByColor（同色有空槽绝不挤占错位珠）。
    const emptyByColor: AffectedCell[][] = [];
    const misplacedByColor: AffectedCell[][] = [];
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
          const pt = { row, col };
          empties.push(pt);
          emptyReqs.push(req);
          // `trayRestore` 换出落点偏好：避开当前选中色归宿格（取回后可即时落座）。
          if (selColor >= 0 && req !== selColor) preferredEmpties.push(pt);
          (emptyByColor[req] ??= []).push(pt);
        } else if (misplaced) {
          // `[WXG-T-1356 · T-Fix-03]` 错位珠按**实际珠色**计数（与 `drawRandomPreferred`
          // 按 `colorIdx` 匹配的契约同源）；⛔ 目标色 `req`（错位珠的珠色≠目标色）。
          if (cell.beadColorIdx >= 0) misCount[cell.beadColorIdx] = (misCount[cell.beadColorIdx] ?? 0) + 1;
          (misplacedByColor[req] ??= []).push({ row, col });
        }
      }
    }
    const colorLen = Math.max(emptyByColor.length, misplacedByColor.length);
    for (let c = 0; c < colorLen; c++) {
      const eList = emptyByColor[c];
      const mList = misplacedByColor[c];
      if (!eList && !mList) continue;
      const merged: AffectedCell[] = [];
      if (eList) for (let j = 0; j < eList.length; j++) merged.push(eList[j]!);
      if (mList) for (let j = 0; j < mList.length; j++) merged.push(mList[j]!);
      byColor[c] = merged;
    }
    const tray: TrayBead[] = [];
    // `randomRestore` 优先色：托盘全部持色（含无归宿留槽珠）+ 盘面最稀缺错位色。
    const preferredColors: number[] = [];
    // `[WXG-T-1358 · spec §2.2]` 双避让：托盘原有持色（含无归宿留槽珠）。
    const heldColors: number[] = [];
    for (let slot = 0; slot < this._host.tray.capacity; slot++) {
      const s = this._host.tray.slot(slot);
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
    // 可变构造面（⛔ 不直接用 `PowerupInputs`：其字段 `readonly`，无法逐字段补写）。
    const inputs: {
      dims: { rows: number; cols: number }; tray: TrayBead[]; empties: AffectedCell[];
      preferredColors?: number[]; preferredEmpties?: AffectedCell[];
      preferredEmptiesSecondary?: AffectedCell[]; level?: PowerupLevel; focusColor?: number;
    } = { dims: { rows: grid.rows, cols: grid.cols }, tray, empties };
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
  solveMisplaced(
    row: number,
    col: number,
    fx: SolverFxQueue | null = null,
    step = 0,
  ): boolean {
    if (!this._host.grid.isMisplaced(row, col)) return false;
    this._host.conservation.mark(); // [T-244 二十二批] 哨兵入口（盘→盘，相 B 逐颗驱动时同样过）
    const bead = this._host.grid.cell(row, col)!.beadColorIdx;
    // 1) 首选：珠色的 empty 目标格。2) 退而：被另一颗错位珠占据的同色目标格 ⇒ 交换。
    let target: { row: number; col: number } | null = null;
    let swapWith: { row: number; col: number } | null = null;
    for (let r = 0; r < this._host.grid.rows; r++) {
      for (let c = 0; c < this._host.grid.cols; c++) {
        if (r === row && c === col) continue;
        const other = this._host.grid.cell(r, c)!;
        if (other.colorIdx !== bead) continue;
        if (other.state === 'empty') {
          if (!target) target = { row: r, col: c };
        } else if (this._host.grid.isMisplaced(r, c) && !swapWith) {
          swapWith = { row: r, col: c };
        }
      }
    }

    if (target) {
      this._host.grid.retrieve(row, col);
      this._host.grid.fill(target.row, target.col, bead);
      // 解环器路径**不带 slot**（§4 事件表：`bead:placed.slot` 改可选）。
      this._host.emit('bead:placed', { row: target.row, col: target.col, colorIdx: bead });
      this.noteSolverLand(fx, step, target.row, target.col);
      // `[WXG-T-1290 · spec §3.4]` 归位格补轻冲击环（tier 0，80ms 错峰落座手感；不撞 armPlace 门）。
      this._host.fx.registerCellImpact(target.row, target.col, bead);
      this._host.conservation.check('解环归位 solve');
      return true;
    }
    if (swapWith) {
      const otherBead = this._host.grid.cell(swapWith.row, swapWith.col)!.beadColorIdx;
      this._host.grid.setBead(row, col, otherBead);
      this._host.grid.setBead(swapWith.row, swapWith.col, bead);
      this._host.setClockArmed(); // [WXG-T-1084] 交换生效 ⇒ 起跑
      this._host.emit('bead:placed', { row, col, colorIdx: otherBead });
      this._host.emit('bead:placed', { row: swapWith.row, col: swapWith.col, colorIdx: bead });
      // 手动路径：两颗交换仅**首颗**得落座动画（120ms 门拑掉第二颗）——§1.6.1「单颗」口径，
      // 方注已登记。相 B（有 `fx`）不走门，两格共享 `step` ⇒ 同时落座。
      this.noteSolverLand(fx, step, row, col);
      this.noteSolverLand(fx, step, swapWith.row, swapWith.col);
      // `[WXG-T-1290 · spec §3.4]` 交换两格各补轻冲击环（tier 0）。
      this._host.fx.registerCellImpact(row, col, otherBead);
      this._host.fx.registerCellImpact(swapWith.row, swapWith.col, bead);
      this._host.conservation.check('解环交换 solve');
      return true;
    }
    return false;
  }

  /**
   * 相 B 落座格登记（G2′）：`fx` 为空（手动 / 其他调用方）时退回 G1 单槽通道。
   * 定长数组越界 = 静默丢弃（上界已由 `SOLVER_MAX_CELLS × 2` 保证，不每帧抛错）。
   */
  noteSolverLand(
    fx: SolverFxQueue | null,
    step: number,
    row: number,
    col: number,
  ): void {
    if (!fx) {
      this._host.fx.armPlace(row, col); // G1 落座回弹（表现层，不影响裁决）
      return;
    }
    recordSolverLand(fx, step, row, col);
  }
}
