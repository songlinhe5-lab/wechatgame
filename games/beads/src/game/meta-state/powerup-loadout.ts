/**
 * `[2026-12-30]` 4 选 3 携带槽（Loadout）子域控制器（自 `meta-state/shop-inventory.ts` 迁出，
 * 保持 `shop-inventory.ts` 低于 R-7 500 行上限）。
 *
 * 纪律：⛔ 反引宿主 `../meta-state.js`、⛔ 同级互引 `./shop-inventory.js`；
 * tuning 直连 `../../config/tuning/gameplay-powerups.js`（零 barrel）。
 */
import {
    normalizePowerupLoadout,
    swapPowerupSlot,
    swapSlotWithBench,
    type AllPowerupType,
    type PowerupLoadout,
} from '../../config/tuning/gameplay-powerups.js';
import type { BeadsMeta } from '../meta-save-schema.js';

export interface PowerupLoadoutHost {
    patchSave(patch: Partial<BeadsMeta>): void;
    saveAndNotify(): void;
}

export class PowerupLoadoutController {
    private readonly _host: PowerupLoadoutHost;
    private _activePowerupSlots: [AllPowerupType, AllPowerupType, AllPowerupType] = normalizePowerupLoadout(undefined);

    constructor(host: PowerupLoadoutHost) {
        this._host = host;
    }

    syncFromMeta(d: BeadsMeta): void {
        this._activePowerupSlots = normalizePowerupLoadout(d.activePowerupSlots);
    }

    /** 当前上阵的 3 件唯一道具（下标即局内底栏槽位 0..2）。 */
    get activePowerupSlots(): PowerupLoadout {
        return this._activePowerupSlots;
    }

    /** 将 `type` 装入指定槽位（已在其他槽位则对调）；无变化零写档。 */
    setPowerupSlot(slotIndex: 0 | 1 | 2, type: AllPowerupType): PowerupLoadout {
        const next = swapPowerupSlot(this._activePowerupSlots, slotIndex, type);
        if (
            next[0] === this._activePowerupSlots[0] &&
            next[1] === this._activePowerupSlots[1] &&
            next[2] === this._activePowerupSlots[2]
        ) {
            return this._activePowerupSlots;
        }
        this._activePowerupSlots = next;
        this._host.patchSave({ activePowerupSlots: next });
        this._host.saveAndNotify();
        return this._activePowerupSlots;
    }

    /** 一键将指定槽位与当前未上阵的唯一替补互换。 */
    swapPowerupSlotWithBench(slotIndex: 0 | 1 | 2): PowerupLoadout {
        const next = swapSlotWithBench(this._activePowerupSlots, slotIndex);
        this._activePowerupSlots = next;
        this._host.patchSave({ activePowerupSlots: next });
        this._host.saveAndNotify();
        return this._activePowerupSlots;
    }
}
