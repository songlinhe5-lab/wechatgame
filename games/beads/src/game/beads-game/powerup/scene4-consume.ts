import { type AllPowerupType, type PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import { levelIdOf } from '../../../config/levels.js';
import type { PowerupCoordinatorHost } from '../powerup-coordinator.js';

/**
 * `[WXG-T-1428 · T-Fix-06]` Scene 4 强引导「效果落地后再扣次」状态机。
 *
 * 从 `powerup-coordinator.ts` 抽离为独立切片（守 `R-7-size-ratchet` 只减不增；置于
 * `game/beads-game/powerup/` 子目录避免新增同级 runtime 互引触发 `R-1-slice-isolation`，
 * 依 `solver-fx-queue.ts` 切片先例；⛔ 反向 runtime import，仅 `type` 引宿主面）。宿主
 * `PowerupCoordinator` 构造期装配：`usePowerup` 施放效果成功时 `begin` 挂起扣次，
 * `TutorialDirector` 在 `step === 2` 观测到 `powerupFxActive / hasActiveFlights / placeFxBusy`
 * 全部结束后经 `commitTutorialScene4Consume` 调 `commit` 一次性提交（默认先库存后账号首用免费额度）；
 * 中途强退 ⇒ 永不到达 `commit` ⇒ 零扣次零落档。
 */
export class TutorialScene4Consume {
  /** 施放效果后挂起的待提交扣次（`null` = 无挂起）。 */
  private _pending: { type: PowerupType; viaInventory: boolean } | null = null;

  constructor(private readonly _host: PowerupCoordinatorHost) {}

  /** 每局 `usePowerup` 入口先置空，防上一局残留误提交。 */
  reset(): void {
    this._pending = null;
  }

  /** 施放效果成功 ⇒ 挂起待提交扣次（`viaInventory` = 走库存件，否则走账号首用免费额度）。 */
  begin(type: PowerupType, viaInventory: boolean): void {
    this._pending = { type, viaInventory };
  }

  /**
   * 某道具当下**经济上**是否可直接施放（账号首用免费额度或用库存件，⛔ 不会触发 `buyConfirmModal`
   * 致暗区死锁）；仅两次标量读（`freeUses` / 库存计数），⛔ 不扫盘。几何可施（盘面有错位珠 /
   * `trayRestore` 有落点）由调用方 `TutorialDirector::_pickCastablePowerup` 另判。
   */
  canAfford(type: AllPowerupType): boolean {
    if (type === 'hourglass') return false; // Scene 4 只点名老三件；沙漏另有 Scene 4B
    // 生产库存化模式（注入了库存读口）：以真实库存为准，避免旧账号免费标在迁移后仍返 true 误入瞄准态。
    if (this._host.hasPowerupInventoryReader) {
      return (this._host.powerupInventoryCount?.(type) ?? 0) > 0;
    }
    if (this._host.powerups.freeUses(type) > 0) return true;
    return (this._host.powerupInventoryCount?.(type) ?? 0) > 0;
  }

  /** 效果落地提交腿：无挂起 ⇒ 零副作用。 */
  commit(): void {
    const pending = this._pending;
    if (!pending) return;
    this._pending = null;
    if (pending.viaInventory) {
      this._host.onConsumePowerupInventory?.(pending.type);
      const level = this._host.levels[this._host.levelIndex];
      this._host.emit('powerup_inventory_used', {
        type: pending.type,
        levelId: level ? levelIdOf(level) : '',
        mode: this._host.mode,
        source: 'inventory',
      });
    } else {
      this._host.powerups.setFreeDepleted({ [pending.type]: true });
      this._host.onPowerupFreeSpent?.(this._host.powerups.freeDepleted);
    }
  }
}
