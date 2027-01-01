import { hourglassFreezeSeconds } from '../../../config/tuning/gameplay-powerups.js';
import { PANEL_IN_MS } from '../../../config/tuning/menu-clear.js';
import { levelIdOf, type BeadsLevelRaw } from '../../../config/levels.js';
import {
  VFX_EVENT_BUS_TOPIC,
  createVfxEmitEvent,
  fillPowerupVfxEvent,
} from '../../../config/vfx-events.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';

const _hgVfxEvent = createVfxEmitEvent();

/**
 * `[WXG-T-1428 · T-Fix-06]` 定格沙漏发动链切片（自 `powerup-coordinator.ts` 抽离）。
 *
 * 守 `R-7-size-ratchet` 只减不增；置于 `game/beads-game/powerup/` 子目录避免新增同级
 * runtime 互引触发 `R-1-slice-isolation`（依 `solver-fx-queue.ts` 切片先例；⛔ 反向 runtime
 * import，仅 `type` 引宿主面）。宿主 `PowerupCoordinator` 构造期装配并保留
 * `useHourglass` / `requestHourglassFromHud` 公共门面转调本切片；`confirmPowerupBuy` 豆购腿
 * 直调 `activate`。逐行等价搬移：冻结账、双腿闸门、事件载荷形状零变化。
 */
export class HourglassFlow {
  constructor(private readonly _host: PowerupCoordinatorHost) {}

  /**
   * `[WXG-T-1356 · spec §2.4-2]` **定格沙漏**发动腿（I-3）：冻结主钟
   * `hourglassFreezeSeconds(level.time)` 秒——冻结期倒计时不减（保命不判负），
   * 占秒计入 `_freezeTotalSec` 供结算判星 / 速度奖双补偿（同真实总耗时零误差）。
   * 禅意禁用（Q2=A 道具同口径）；本关次数 `HOURGLASS_MAX_USES_PER_LEVEL`；
   * 在途冻结重入直接拒。消耗优先 = 库存腿 → 豆购腿（100 豆 §3.6 v2.37）；
   * 影子重演（ADR-0038）跳过两条 shell 腿只记账 + 冻结（同 `requestAuthorized` 判例）。
   */
  use(): boolean {
    if (this._host.mode === 'zen') return false;
    if (this._host.phase !== 'playing') return false;
    if (this._host.freezeRemainingSec > 0) return false;
    if (!this._host.powerups.canUseHourglass(this._host.mode)) return false;
    const level = this._host.levels[this._host.levelIndex];
    if (!level) return false;
    let source: 'inventory' | 'purchase' = 'inventory';
    if (!this._host.replaySandbox) {
      if (this._host.onConsumePowerupInventory?.('hourglass') !== true) {
        if (this._host.onHourglassPurchase?.() !== true) {
          return false; // 两腿均未放行 ⇒ 零记账零事件（同购买闸门口径，豆不足可重试）
        }
        source = 'purchase';
      }
    }
    this.activate(level, source);
    return true;
  }

  /**
   * `[WXG-T-1361 · B2=A]` **HUD 点击定格沙漏入口**：库存优先直用；库存未放行则打开
   * 统一 100 豆购买确认窗（零扣豆、零事件，防误触；`buyConfirmAdUsable` 对沙漏恒 `false`）。
   * 保留 {@link HourglassFlow.use} 既有直调 API 行为一字不动。
   */
  requestFromHud(): boolean {
    if (this._host.mode === 'zen') return false;
    if (this._host.phase !== 'playing') return false;
    if (this._host.freezeRemainingSec > 0) return false;
    if (!this._host.powerups.canUseHourglass(this._host.mode)) return false;
    const level = this._host.levels[this._host.levelIndex];
    if (!level) return false;
    if (this._host.replaySandbox) {
      this.activate(level, 'inventory');
      return true;
    }
    if (this._host.onConsumePowerupInventory?.('hourglass') === true) {
      this.activate(level, 'inventory');
      return true;
    }
    this._host.setPendingBuy('hourglass');
    this._host.openBuyConfirmModal(this._host.reduceMotion ? 0 : PANEL_IN_MS);
    return true;
  }

  /** 沙漏生效原子腿：记账 + 清挂起软选 + 起冻结 + 双埋点（三入口共用，同帧快照）。 */
  activate(level: BeadsLevelRaw, source: 'inventory' | 'purchase'): void {
    this._host.powerups.recordHourglassUse(); // 调用前均已过 canUseHourglass 同判据闸门
    this._host.cancelSmartSelect(); // 老三件同口径：道具生效 ⇒ 清挂起软选槽
    this._host.onClearAllHints?.();
    this._host.clearHint();
    const duration = hourglassFreezeSeconds(level.time, this._host.powerupLevels.hourglass);
    this._host.setFreezeState(duration);
    this._host.fx.powerupVfx.startHourglassFx();
    this._host.fx.powerupVfx.startPlaque(`冻结 +${duration}s`, 'hourglass');
    this._host.services?.events.emit(
      VFX_EVENT_BUS_TOPIC,
      fillPowerupVfxEvent(_hgVfxEvent, {
        powerupKind: 'hourglass',
        x: 0,
        y: 0,
        toX: 0,
        toY: 0,
        freezeSec: duration,
        tier: this._host.powerupLevels.hourglass,
        durationMs: 680,
      }),
    );
    this._host.emit('hourglass:activated', { durationSec: duration, remainingSec: duration, source });
    this._host.emit('powerup_inventory_used', {
      type: 'hourglass',
      levelId: levelIdOf(level),
      mode: this._host.mode,
      source,
    });
  }
}
