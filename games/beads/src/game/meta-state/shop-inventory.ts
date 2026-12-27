/**
 * ShopInventory — 库存/道具升级/装扮定价/购买与签到兑换域（Wave C2-R2 剥离自 meta-state.ts
 * `#region inventory-powerups` + `#region cosmetics-pricing` + `#region shop-purchases`，不含
 * `buyHeart()`）。纯逻辑、引擎无关；`MetaState` 经 {@link ShopInventoryHost} 单向注入，本模块
 * **严禁 import `../meta-state.js`**、严禁持有 `SaveManager`、严禁同级互引。
 * pure-refactor：逻辑与原实现等价（三件装扮买断同口径，收敛为共享私有腿）。
 */

import { BEAD_STYLE_PRICES_COINS } from '../../config/tuning/bead-style.js';
import {
    ALL_POWERUP_TYPES,
    POWERUP_INV_CAP_PER_TYPE,
    POWERUP_INV_CAP_TOTAL,
    powerupBuyPrice,
    type AllPowerupType,
    type PowerupLevel,
} from '../../config/tuning/gameplay-powerups.js';
import { SIGNIN_REWARDS, SKIN_PRICES_COINS } from '../../config/tuning/menu-meta.js';
import { discountedCosmeticPrice, STAMP_CRAFTSMAN_THRESHOLD, STAMP_DISCOUNT_TICKET_MAX, VFX_THEME_PRICES_COINS } from '../../config/tuning/menu-shop-cat.js';

import {
    consumePowerupItem,
    grantPowerupItem,
    migrateLegacyFreeFlags,
    normalizePowerupInventory,
    totalInventoryCount,
    type PowerupGrantOutcome,
    type PowerupGrantSource,
    type PowerupInventory,
} from '../../systems/powerup-inventory.js';
import {
    defaultPowerupLevels,
    normalizePowerupLevels,
    powerupUpgradeCost as evalPowerupUpgradeCost,
    upgradePowerupLevel,
    type PowerupLevels,
} from '../../systems/powerup-upgrade.js';
import {
    normalizeFlowAuraState,
    settleFlowAuraOnClear as evalFlowAuraClear,
    type FlowAuraSettleInput,
    type FlowAuraSettleOutcome,
    type FlowAuraState,
} from '../../systems/flow-aura.js';
import { DEFAULT_VFX_THEME_ID } from '../../config/vfx-themes.js';
import type { TutorialFlagKey, TutorialFlags } from '../../systems/tutorial-director.js';
import type { BeadsMeta } from '../meta-save-schema.js';

/** One signin cell's payout (§3.14: day 3/5 各 1 心；币数额不冻结). */
export interface SigninReward {
    readonly coins: number;
    readonly hearts: number;
}

export type BuyPowerupInventoryReason = 'ok' | 'invalid' | 'type_cap' | 'total_cap' | 'insufficient_coins';
export interface BuyPowerupInventoryOutcome {
    readonly ok: boolean;
    readonly reason: BuyPowerupInventoryReason;
    readonly price: number;
    readonly coins: number;
    readonly inventory: PowerupInventory;
}

/** 装扮拥有集合的落档键（三件买断/grandfather 共用腿）。 */
type CosmeticPatchKey = 'ownedSkinIds' | 'ownedBeadStyleIds' | 'ownedVfxThemeIds';

/** 最小单向宿主接口（`MetaState` 结构实现）；`addCoins`/`addStamina` 走宿主既有写档腿保序，跨域共享态正本驻宿主。 */
export interface ShopInventoryHost {
    todayKey(): string;
    readonly coins: number;
    setCoins(next: number): void;
    patchSave(patch: Partial<BeadsMeta>): void;
    saveAndNotify(): void;
    emit(type: string, payload: unknown): void;
    /** 宿主存档只读快照（`powerup*` 等落档字段直读，⛔ 不得写）。 */
    saveData(): BeadsMeta;
    addCoins(amount: number): void;
    addStamina(amount: number): void;
    discountTickets(): number;
    setDiscountTickets(next: number): void;
    craftsmanTierGranted(): boolean;
    setCraftsmanTierGranted(next: boolean): void;
    unlockedStampCount(): number;
}

// #region inventory-powerups 库存与道具升级（WXG-T-1356 / 1358）
export class ShopInventoryController {
    private readonly _host: ShopInventoryHost;
    // In-memory mirrors（真源 = `BeadsMeta.owned*/powerupLevels/flowAura*/artisanOrderUids/signin*`）。
    private _ownedSkins: Set<string> = new Set();
    private _ownedBeadStyles: Set<string> = new Set();
    private _ownedVfxThemes: Set<string> = new Set();
    private _artisanOrderUids: Set<string> = new Set();
    private _powerupLevels: PowerupLevels = defaultPowerupLevels();
    private _flowAuraCharge: 0 | 1 = 0;
    private _flowAuraArmed = false;
    private _flowAuraCoinDate = '';
    private _flowAuraCoinsToday = 0;
    private _claims = 0;
    private _lastDate = '';

    constructor(host: ShopInventoryHost) {
        this._host = host;
    }

    /** 一次水合（供 `MetaState` 构造期与云档合并 `applyMergedMeta`）。 */
    syncFromMeta(d: BeadsMeta): void {
        this._ownedSkins = new Set(d.ownedSkinIds);
        this._ownedBeadStyles = new Set(d.ownedBeadStyleIds);
        this._ownedVfxThemes = new Set(d.ownedVfxThemeIds ?? [DEFAULT_VFX_THEME_ID]);
        this._artisanOrderUids = new Set(d.artisanOrderUids);
        this._powerupLevels = normalizePowerupLevels(d.powerupLevels);
        const aura = normalizeFlowAuraState({ charge: d.flowAuraCharge, armed: d.flowAuraArmed, coinDate: d.flowAuraCoinDate, coinsToday: d.flowAuraCoinsToday });
        this._flowAuraCharge = aura.charge;
        this._flowAuraArmed = aura.armed;
        this._flowAuraCoinDate = aura.coinDate;
        this._flowAuraCoinsToday = aura.coinsToday;
        this._claims = d.signinClaims;
        this._lastDate = d.signinLastDate;
    }

    /** 该皮肤是否已拥有（只看落档集合，⛔ 不查星数等派生量，提案 §4.3）。 */
    ownsSkin(id: string): boolean { return this._ownedSkins.has(id); }

    /**
     * 三件道具的账号级免费额度耗尽标志（§3.6 v1.95；只读快照）。
     * shell 用它注入 `BeadsGame.setPowerupFreeDepleted`（启动一次）。
     */
    get powerupFreeUsed(): { window: boolean; random: boolean; tray: boolean } {
        const d = this._host.saveData();
        return { window: d.powerupFreeUsedWindow, random: d.powerupFreeUsedRandom, tray: d.powerupFreeUsedTray };
    }

    /**
     * 落档三布尔（§3.6 v1.95「必须入档」）：免费腿用掉即写（shell 经
     * `onPowerupFreeSpent` 转交）。零变化时零写档（幂等省 IO）。
     */
    setPowerupFreeUsed(flags: { window?: boolean; random?: boolean; tray?: boolean }): void {
        const patch: Partial<BeadsMeta> = {};
        if (flags.window !== undefined) patch.powerupFreeUsedWindow = flags.window;
        if (flags.random !== undefined) patch.powerupFreeUsedRandom = flags.random;
        if (flags.tray !== undefined) patch.powerupFreeUsedTray = flags.tray;
        if (Object.keys(patch).length === 0) return;
        this._host.patchSave(patch);
        this._host.saveAndNotify();
    }

    /**
     * `[WXG-T-1428 · spec §3.1]` Layer A 强引导 4 布尔（只读快照；老档缺失一律 `false`）。
     * shell 在开局注入 `BeadsGameOptions.getTutorialFlags`；无写入的键回落 false。
     */
    get tutorialFlags(): TutorialFlags {
        const d = this._host.saveData();
        return {
            trayExpandFirstFreeUsed: d.trayExpandFirstFreeUsed === true,
            tutorialTrayExpandDone: d.tutorialTrayExpandDone === true,
            tutorialPowerupDone: d.tutorialPowerupDone === true,
            tutorialHourglassDone: d.tutorialHourglassDone === true,
        };
    }

    /**
     * `[WXG-T-1428 · spec §3.1]` 落档单个强引导标记（整场完成后调用；零变化零写档）。
     * shell 经 `BeadsGameOptions.onTutorialFlag` 转交。
     */
    setTutorialFlag(flag: TutorialFlagKey, value: boolean): void {
        const d = this._host.saveData();
        if (d[flag] === value) return;
        const patch: Partial<BeadsMeta> = {};
        patch[flag] = value;
        this._host.patchSave(patch);
        this._host.saveAndNotify();
    }

    // ─────────────────── [WXG-T-1356 · spec §2.4-7] 道具库存（§3.6 v2.37）

    /** 当前库存（只读；档缺/脏值经归一化回落中性全 0，⚠ 不反映周账窗口裁剪）。 */
    get powerupInventory(): PowerupInventory {
        return normalizePowerupInventory(this._host.saveData().powerupInventory);
    }

    /**
     * 投放 `count` 件（§2.2 全量裁定：Soft Cap 绕上限绕预算 / `daily_drop` 先过
     * 7 日周预算门再受 3/8 上限 / 溢出固定 20 豆/件折豆入账）。库存 + 周账 +
     * 折豆入账**一次写档**；日期基准 = 本地日键 `todayKey()`。
     */
    grantPowerup(type: AllPowerupType, count: number, source: PowerupGrantSource): PowerupGrantOutcome {
        const today = this._host.todayKey();
        const outcome = grantPowerupItem(this.powerupInventory, this._host.saveData().powerupWeeklyGrants ?? [], type, count, source, today);
        const patch: Partial<BeadsMeta> = {
            powerupInventory: outcome.inventory,
            powerupWeeklyGrants: outcome.weeklyGrants.slice(),
        };
        if (outcome.convertedCoins > 0) {
            const coins = this._host.coins + outcome.convertedCoins;
            this._host.setCoins(coins);
            patch.coins = coins;
        }
        this._host.patchSave(patch);
        this._host.saveAndNotify();
        if (outcome.convertedCoins > 0) this._host.emit('wallet:changed', { coins: this._host.coins });
        return outcome;
    }

    /** 消费一件（库存化道具使用）：余量 0 ⇒ `false` 零副作用（拒用不扣判例）。 */
    consumePowerup(type: AllPowerupType): boolean {
        const res = consumePowerupItem(this.powerupInventory, type);
        if (!res.ok) return false;
        this._host.patchSave({ powerupInventory: res.inventory });
        this._host.saveAndNotify();
        return true;
    }

    /** 局外囤货原子购买（先验非法/单型3/总8/余额不足，失败零扣零写，通过一次写盘）。 */
    buyPowerupToInventory(type: AllPowerupType): BuyPowerupInventoryOutcome {
        const inv = this.powerupInventory, coins = this._host.coins;
        if (!(ALL_POWERUP_TYPES as readonly string[]).includes(type)) return { ok: false, reason: 'invalid', price: 0, coins, inventory: inv };
        const price = powerupBuyPrice(type);
        if (inv[type] >= POWERUP_INV_CAP_PER_TYPE) return { ok: false, reason: 'type_cap', price, coins, inventory: inv };
        if (totalInventoryCount(inv) >= POWERUP_INV_CAP_TOTAL) return { ok: false, reason: 'total_cap', price, coins, inventory: inv };
        if (coins < price) return { ok: false, reason: 'insufficient_coins', price, coins, inventory: inv };
        const granted = grantPowerupItem(inv, this._host.saveData().powerupWeeklyGrants ?? [], type, 1, 'shop_buy', this._host.todayKey());
        const nextCoins = coins - price;
        this._host.setCoins(nextCoins);
        this._host.patchSave({ coins: nextCoins, powerupInventory: granted.inventory });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins: nextCoins });
        return { ok: true, reason: 'ok', price, coins: nextCoins, inventory: granted.inventory };
    }

    // ─────────────────── [WXG-T-1358 · spec §2.2] 道具 Lv1–Lv3 升级

    /** 四型道具等级（只读；真源 = `BeadsMeta.powerupLevels`，缺省全 1）。 */
    get powerupLevels(): PowerupLevels { return this._powerupLevels; }
    /** 某型道具当前等级（1..3）。 */
    powerupLevel(type: AllPowerupType): PowerupLevel { return this._powerupLevels[type]; }
    /** 某型从当前阶升下一阶的豆耗（满阶 ⇒ `null`）。 */
    powerupUpgradeCost(type: AllPowerupType): number | null { return evalPowerupUpgradeCost(this._powerupLevels[type], type); }

    /**
     * 豆子升阶（按型查表，四型合计 3,200 豆）：余额不足 / 满阶 ⇒ `{ ok: false }`
     * 零写档零扣豆；成功 ⇒ 等级 + 扣豆一次写档并广播 `wallet:changed`。
     */
    upgradePowerup(type: AllPowerupType): { ok: boolean; levels: PowerupLevels; coins: number; cost: number } {
        const res = upgradePowerupLevel(this._powerupLevels, this._host.coins, type);
        if (!res.ok) {
            return { ok: false, levels: this._powerupLevels, coins: this._host.coins, cost: res.cost };
        }
        this._powerupLevels = res.levels;
        this._host.setCoins(res.coins);
        this._host.patchSave({ powerupLevels: res.levels, coins: res.coins });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins: res.coins });
        return { ok: true, levels: res.levels, coins: res.coins, cost: res.cost };
    }

    // ─────────────────── [WXG-T-1358 · spec §2.4] 轨道二【灵光心流 A′】

    /** 当前灵光心流状态（只读快照；真源 = `BeadsMeta.flowAura*`）。 */
    get flowAuraState(): FlowAuraState {
        return { charge: this._flowAuraCharge, armed: this._flowAuraArmed, coinDate: this._flowAuraCoinDate, coinsToday: this._flowAuraCoinsToday };
    }

    /**
     * 普通关通关结算灵光状态（状态机 `settleFlowAuraOnClear`）：落档四字段；
     * 毕业赏豆 `bonusCoins > 0` 时与 `coins` 原子一次写档并广播 `wallet:changed`；
     * 无变化（非 normal / 零充能零消耗）⇒ 零写档。
     */
    settleFlowAuraOnClear(input: FlowAuraSettleInput): FlowAuraSettleOutcome {
        const outcome = evalFlowAuraClear(this.flowAuraState, input);
        const next = outcome.state;
        const changed =
            next.charge !== this._flowAuraCharge ||
            next.armed !== this._flowAuraArmed ||
            next.coinDate !== this._flowAuraCoinDate ||
            next.coinsToday !== this._flowAuraCoinsToday;
        if (!changed && outcome.bonusCoins <= 0) return outcome;
        this._flowAuraCharge = next.charge;
        this._flowAuraArmed = next.armed;
        this._flowAuraCoinDate = next.coinDate;
        this._flowAuraCoinsToday = next.coinsToday;
        const patch: Partial<BeadsMeta> = {
            flowAuraCharge: next.charge,
            flowAuraArmed: next.armed,
            flowAuraCoinDate: next.coinDate,
            flowAuraCoinsToday: next.coinsToday,
        };
        if (outcome.bonusCoins > 0) {
            const coins = this._host.coins + outcome.bonusCoins;
            this._host.setCoins(coins);
            patch.coins = coins;
        }
        this._host.patchSave(patch);
        this._host.saveAndNotify();
        if (outcome.bonusCoins > 0) this._host.emit('wallet:changed', { coins: this._host.coins });
        return outcome;
    }

    /**
     * 里程碑首赠（Soft Cap 源）：掩码 bit 已置 ⇒ `false` 零发放（跨设备/重启防重）；
     * 否则经 {@link grantPowerup} 全量入库 1 件并把 bit 并进掩码落档。
     */
    claimMilestonePowerupGift(bit: number, type: AllPowerupType): boolean {
        if (!Number.isInteger(bit) || bit < 0 || bit > 30) return false;
        const mask = this._host.saveData().powerupMilestoneGiftMask ?? 0;
        if (mask & (1 << bit)) return false;
        this.grantPowerup(type, 1, 'milestone_first_gift');
        this._host.patchSave({ powerupMilestoneGiftMask: mask | (1 << bit) });
        this._host.saveAndNotify();
        return true;
    }

    /**
     * 老档永久免费额度一次性迁移（§2.2）：`powerupInventoryMigrated` 门已置 ⇒
     * no-op；否则把「未消耗免费额度且库存 0」的老三件各补 1 件，置门落档（幂等）。
     */
    migrateLegacyPowerupFreeOnce(): void {
        if (this._host.saveData().powerupInventoryMigrated === true) return;
        const migrated = migrateLegacyFreeFlags(this.powerupInventory, this.powerupFreeUsed);
        this._host.patchSave({ powerupInventory: migrated, powerupInventoryMigrated: true });
        this._host.saveAndNotify();
    }

    // ─────────────────── [WXG-T-1357] 装扮定价（§3.7 v1.83 金币买断）

    /** 该皮肤的可买价（`SKIN_PRICES_COINS` 未在册 ⇒ `null` = 不可购买，供 UI 分态）。 */
    skinPrice(id: string): number | null {
        const price = SKIN_PRICES_COINS[id];
        return price === undefined ? null : price;
    }
    /** 是否已拥有该珠面风格。 */
    ownsBeadStyle(id: string): boolean { return this._ownedBeadStyles.has(id); }
    /** 该珠面风格的可买价（`BEAD_STYLE_PRICES_COINS` 未在册 ⇒ `null` = 不可购买）。 */
    beadStylePrice(id: string): number | null {
        const price = BEAD_STYLE_PRICES_COINS[id];
        return price === undefined ? null : price;
    }
    /** `[WXG-T-1357]` 是否已拥有该光效主题（只看落档集合）。 */
    ownsVfxTheme(id: string): boolean { return this._ownedVfxThemes.has(id); }
    /** `[WXG-T-1357]` 该光效主题的可买价（`VFX_THEME_PRICES_COINS` 未在册 ⇒ `null` = 不可购买）。 */
    vfxThemePrice(id: string): number | null {
        const price = VFX_THEME_PRICES_COINS[id];
        return price === undefined ? null : price;
    }

    // ─────────────────────────────── artisan orders（WXG-T-1231 · D-5 只记徽记零发豆）

    /** 该关的匠人徽记是否已记（详情木牌「已达成」态的读数）。 */
    hasArtisanOrder(uid: string): boolean { return this._artisanOrderUids.has(uid); }
    /** 已达成匠人订单的关卡 uid（真源 = `BeadsMeta.artisanOrderUids`，每帧只读引用）。 */
    get artisanOrderUids(): readonly string[] { return this._host.saveData().artisanOrderUids; }

    /**
     * 匠人徽记落账（幂等）：空白 `uid` / 已记录 ⇒ `false` 且**零写档**；
     * 首次达成 ⇒ 入集合 + 写盘 + 触发云同步钩子，返回 `true`（= 首通，结算木牌文案据此分档）。
     * ⛔ **D-5 铁律：严禁在此增加 `coins` 或任何道具额度**——只给印章与徽记。
     */
    recordArtisanOrder(uid: string): boolean {
        const key = uid.trim();
        if (key === '') return false;
        if (this._artisanOrderUids.has(key)) return false;
        this._artisanOrderUids.add(key);
        this._host.patchSave({ artisanOrderUids: Array.from(this._artisanOrderUids) });
        this._host.saveAndNotify();
        return true;
    }

    // ─────────────────── [WXG-T-1357] S12 良工 9 折券跨域发放

    /**
     * `[WXG-T-1357]` S12 良工 9 折券发放（幂等）：累计解锁印章 ≥ `STAMP_CRAFTSMAN_THRESHOLD (8)`
     * 且 `stampCraftsmanTierGranted` 未置位 ⇒ 置位 + 余额 +1（钳 `STAMP_DISCOUNT_TICKET_MAX`）
     * 同一次 patch 原子写盘并返回 `true`；否则零写盘返回 `false`。
     * 启动期与 `onMetaApplied` 后各补评一次，兼容老档已 ≥8 章。
     */
    ensureCraftsmanDiscountTicket(): boolean {
        if (this._host.craftsmanTierGranted() || this._host.unlockedStampCount() < STAMP_CRAFTSMAN_THRESHOLD) {
            return false;
        }
        this._host.setCraftsmanTierGranted(true);
        const tickets = Math.min(STAMP_DISCOUNT_TICKET_MAX, this._host.discountTickets() + 1);
        this._host.setDiscountTickets(tickets);
        this._host.patchSave({ stampCraftsmanTierGranted: true, stampDiscountTickets: tickets });
        this._host.saveAndNotify();
        return true;
    }

    // ─────────────────── 装扮买断与 grandfather（§3.7 v1.83；提案 §11-3 判据）

    /**
     * 买断装扮三件共享腿（皮肤/珠面风格/光效主题同口径）：已拥有 ⇒ **true 且零扣款**
     * （幂等，§11-3）；价目未在册 ⇒ **false**（⛔ 不是 0 价白送）；余额不足 ⇒ **false
     * 零扣款零入档**。成功：扣款 + 入档（+ 可选扣 1 张 9 折券）**同一次 patch** 原子写入
     * （不出现「钱扣了装扮没到手」的中间态）+ `wallet:changed`。
     */
    private _buyCosmetic(id: string, price: number | null, owned: Set<string>, patchKey: CosmeticPatchKey, useDiscountTicket: boolean): boolean {
        if (owned.has(id)) return true;
        if (price === null) return false;
        const tickets = this._host.discountTickets();
        const consumeTicket = useDiscountTicket && tickets > 0;
        const netPrice = discountedCosmeticPrice(price, consumeTicket);
        const coins = this._host.coins;
        if (coins < netPrice) return false;
        const nextCoins = coins - netPrice;
        owned.add(id);
        this._host.setCoins(nextCoins);
        const ids = Array.from(owned);
        const patch: Partial<BeadsMeta> = patchKey === 'ownedSkinIds'
            ? { coins: nextCoins, ownedSkinIds: ids }
            : patchKey === 'ownedBeadStyleIds'
                ? { coins: nextCoins, ownedBeadStyleIds: ids }
                : { coins: nextCoins, ownedVfxThemeIds: ids };
        if (consumeTicket) {
            const nextTickets = tickets - 1;
            this._host.setDiscountTickets(nextTickets);
            patch.stampDiscountTickets = nextTickets;
        }
        this._host.patchSave(patch);
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins: nextCoins });
        return true;
    }

    /** 启动期 grandfather 已选中的装扮（提案 §4.3）：⛔ 不补扣、⛔ 不降级、⛔ 不强制换回默认；幂等零写档。 */
    private _ensureCosmeticOwnership(id: string, owned: Set<string>, patchKey: CosmeticPatchKey): void {
        if (id === '' || owned.has(id)) return;
        owned.add(id);
        const ids = Array.from(owned);
        const patch: Partial<BeadsMeta> = patchKey === 'ownedSkinIds'
            ? { ownedSkinIds: ids }
            : patchKey === 'ownedBeadStyleIds'
                ? { ownedBeadStyleIds: ids }
                : { ownedVfxThemeIds: ids };
        this._host.patchSave(patch);
        this._host.saveAndNotify();
    }

    /** 买断皮肤（§3.7 v1.83「外观 = 金币买断」；提案 §11-3 判据，口径见 {@link _buyCosmetic}）。 */
    buySkin(id: string, useDiscountTicket = false): boolean {
        return this._buyCosmetic(id, this.skinPrice(id), this._ownedSkins, 'ownedSkinIds', useDiscountTicket);
    }

    /**
     * grandfather（提案 §4.3）：改判前「皮肤免费循环」时代已选中的皮肤计入已拥有。
     * 调用方只应在启动时传 `settings.skinId`（存档层已保证它要么已注册、要么已回落默认肤）。
     */
    ensureSkinOwnership(id: string): void {
        this._ensureCosmeticOwnership(id, this._ownedSkins, 'ownedSkinIds');
    }

    /** 买断珠面风格（与 {@link buySkin} 同口径：原子扣款 + 入档；可选 9 折券）。 */
    buyBeadStyle(id: string, useDiscountTicket = false): boolean {
        return this._buyCosmetic(id, this.beadStylePrice(id), this._ownedBeadStyles, 'ownedBeadStyleIds', useDiscountTicket);
    }

    /** 启动期 grandfather 已选中的珠面风格。 */
    ensureBeadStyleOwnership(id: string): void {
        this._ensureCosmeticOwnership(id, this._ownedBeadStyles, 'ownedBeadStyleIds');
    }

    /** `[WXG-T-1357]` 买断光效主题（与 {@link buySkin} 同口径，见 {@link _buyCosmetic}）。 */
    buyVfxTheme(id: string, useDiscountTicket = false): boolean {
        return this._buyCosmetic(id, this.vfxThemePrice(id), this._ownedVfxThemes, 'ownedVfxThemeIds', useDiscountTicket);
    }

    /** `[WXG-T-1357]` 启动期 grandfather 已选中的光效主题（空串 / 已拥有零写盘）。 */
    ensureVfxThemeOwnership(id: string): void {
        this._ensureCosmeticOwnership(id, this._ownedVfxThemes, 'ownedVfxThemeIds');
    }

    // ─────────────────── 签到兑换（§3.14 循环制）

    /** 当日签到格索引（循环制 `claims % 7`）。 */
    get signinDay(): number { return this._claims % SIGNIN_REWARDS.length; }
    /** 今日是否尚未签到。 */
    get canClaim(): boolean { return this._host.todayKey() !== this._lastDate; }
    /** 今日可领（或已领的当前格）奖励——供签到页展示。 */
    get signinReward(): SigninReward { return SIGNIN_REWARDS[this.signinDay]!; }

    /**
     * 领取今日签到（循环制）。已领 → null；否则发币（+ 第 3/5 天各 1 心，溢出即弃），
     * 推进 `claims`、记 `signinLastDate`，发 `signin:claimed`。返回当格奖励。
     */
    claimSignin(): SigninReward | null {
        const today = this._host.todayKey();
        if (this._lastDate === today) return null;
        const day = this.signinDay;
        const reward = SIGNIN_REWARDS[day]!;
        this._claims += 1;
        this._lastDate = today;
        this._host.patchSave({ signinClaims: this._claims, signinLastDate: this._lastDate });
        this._host.addCoins(reward.coins); // 写档 + wallet:changed
        if (reward.hearts > 0) this._host.addStamina(reward.hearts); // 写档 + stamina:changed
        this._host.saveAndNotify();
        this._host.emit('signin:claimed', { day, coins: reward.coins, hearts: reward.hearts });
        return reward;
    }
}
// #endregion
