/**
 * MetaState — 局外经济宿主（Pure, engine-free）。
 * 子域控制器驻 `meta-state/*.ts`；本宿主保留 `SaveManager` 唯一落盘出口、钱包、S12 折券共享态与公开兼容面。
 */

import { SaveManager, type Storage } from '@wxgame/framework';
import {
    dateKey,
    StaminaEconomyController,
    type ClearCoinGrant,
    type StaminaEconomyHost,
} from './meta-state/stamina-economy.js';
import { ShopCatMetaController, type ShopCatMetaHost } from './meta-state/shop-cat.js';
import { StampsDailyPrepController, type StampsDailyPrepHost } from './meta-state/stamps-daily-prep.js';
import { DailyAdsController, type DailyAdsHost, type DailyClearRecordResult } from './meta-state/daily-ads.js';
import { ShopInventoryController, type BuyPowerupInventoryOutcome, type ShopInventoryHost, type SigninReward } from './meta-state/shop-inventory.js';
import { PowerupLoadoutController } from './meta-state/powerup-loadout.js';
import {
    META_MIGRATIONS,
    META_SAVE_KEY,
    META_SAVE_VERSION,
    defaultBeadsMeta,
    normalizeBeadsMeta,
    sanitizeNickname,
    type BeadsMeta,
} from './meta-save-schema.js';
import type { DailyPrepTaskKind } from '../config/tuning/daily-challenge.js';
import type { AllPowerupType, PowerupLevel, PowerupLoadout } from '../config/tuning/gameplay-powerups.js';
import type { ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';

import type {
    DailyPrepUnlockFilter,
    StampEvalFacts,
} from '../systems/daily-challenge.js';
import type {
    PowerupGrantOutcome,
    PowerupGrantSource,
    PowerupInventory,
} from '../systems/powerup-inventory.js';
import type { PowerupLevels } from '../systems/powerup-upgrade.js';
import type {
    FlowAuraSettleInput,
    FlowAuraSettleOutcome,
    FlowAuraState,
} from '../systems/flow-aura.js';
import type { DailyPrepViewData, StampsViewData } from '../view/meta-types.js';
import type { ApprenticeRank } from '../systems/apprentice-track.js';
import type { TutorialFlagKey, TutorialFlags } from '../systems/tutorial-director.js';

// ── Wave C2-R2 公开兼容面（原导出路径不变）──
export { ShopCatController, type ShopCatControllerOptions, type ShopCatScenePhase } from './meta-state/shop-cat.js';
export { dateKey, type ClearCoinGrant } from './meta-state/stamina-economy.js';
export type { BuyPowerupInventoryOutcome, BuyPowerupInventoryReason, SigninReward } from './meta-state/shop-inventory.js';
export type { DailyClearRecordResult } from './meta-state/daily-ads.js';

// #region types-constants 类型与常量
/** Loose emit hook — the shell wires it to the framework EventBus. */
export type MetaEmit = (type: string, payload: unknown) => void;

export interface MetaStateOptions {
    readonly storage: Storage;
    /** wallClock ms source (host-injected; `() => Date.now()` in production). */
    readonly clock: () => number;
    /** Optional event sink (`stamina:changed` / `wallet:changed` / `signin:claimed`). */
    readonly emit?: MetaEmit;
    /** Overridable so tests get isolated storage. */
    readonly metaKey?: string;
    /** Optional hook invoked after meta mutations persist locally (used for cloud sync). */
    readonly onSaveWritten?: () => void;
}
// #endregion

// #region state-core 核心字段与构造
export class MetaState {
    private readonly _save: SaveManager<BeadsMeta>;
    private readonly _clock: () => number;
    private readonly _emit: MetaEmit;
    private readonly _onSaveWritten?: () => void;
    /** Wave C2：体力/购心/广告加心/茶歇/结算发豆经济域（单向协作，见 `meta-state/stamina-economy.ts`）。 */
    private readonly _stamina: StaminaEconomyController;
    /** Wave C2-R2：店猫互动 / 印章备料 / 每日广告 / 库存装扮购买四域控制器（单向协作，见 `meta-state/*.ts`）。 */
    private readonly _cat: ShopCatMetaController;
    private readonly _stamps: StampsDailyPrepController;
    private readonly _ads: DailyAdsController;
    private readonly _inventory: ShopInventoryController;
    private readonly _loadout: PowerupLoadoutController;

    // In-memory mirrors of the persisted doc (fast reads; written through on change).
    private _coins: number;
    /** `[WXG-T-1265]` 玩家昵称镜像（真源 = `BeadsMeta.nickname`，已清洗值）。 */
    private _nickname: string;
    /** `[WXG-T-1357]` S12 良工 9 折券余额与一次性发券门（真源 = `BeadsMeta.stamp*`；stamps/inventory 跨域共享态，正本驻此）。 */
    private _stampDiscountTickets: number;
    private _stampCraftsmanTierGranted: boolean;
    /** `[WXG-T-1360]` 学徒阶位 / 引导已见位掩码 / 通知已见位掩码镜像（真源 = `BeadsMeta`）。 */
    private _apprenticeRank: ApprenticeRank | undefined;
    private _seenGuideMask: number;
    private _seenNoticeMask: number;

    constructor(options: MetaStateOptions) {
        this._clock = options.clock;
        this._emit = options.emit ?? ((): void => { });
        this._onSaveWritten = options.onSaveWritten;
        this._save = new SaveManager<BeadsMeta>(options.storage, {
            key: options.metaKey ?? META_SAVE_KEY,
            version: META_SAVE_VERSION,
            defaults: defaultBeadsMeta,
            // §3.6 v1.95：v1→v2 三布尔（漏注册 = 整档回落，最高危——`META_MIGRATIONS`
            // 单一真源；`powerups.test.ts` §8-23 镜像断言守卫）。
            migrations: META_MIGRATIONS,
        });
        const loaded = this._save.load();
        const norm = normalizeBeadsMeta(loaded.data);
        this._save.patch(norm.meta);
        if (norm.changed || loaded.wasReset) this._save.save();

        const d = this._save.data;
        this._coins = d.coins;
        this._nickname = d.nickname;
        this._stampDiscountTickets = d.stampDiscountTickets ?? 0;
        this._stampCraftsmanTierGranted = d.stampCraftsmanTierGranted ?? false;
        this._apprenticeRank = d.apprenticeRank;
        this._seenGuideMask = d.seenGuideMask ?? 0;
        this._seenNoticeMask = d.seenNoticeMask ?? 0;
        // Wave C2：体力经济域单向装配（host 注入时钟 / 钱包读写 / 落盘 / 事件）；首次装载 anchor=0 以当前时刻起步，避免把「出厂到现在」误算成离线恢复。
        const self = this;
        const staminaHost: StaminaEconomyHost = {
            clock: () => self._clock(),
            get coins(): number { return self._coins; },
            setCoins: (next: number): void => { self._coins = next; },
            patchSave: (patch: Partial<BeadsMeta>): void => { self._save.patch(patch); },
            saveAndNotify: (): void => { self._saveAndNotify(); },
            emit: (type: string, payload: unknown): void => { self._emit(type, payload); },
        };
        this._stamina = new StaminaEconomyController(staminaHost);
        // Wave C2-R2：其余 4 域共用一个宿主适配器（结构类型同时满足 4 个 Host 接口）；
        // 当日键统一经 `todayKey()` 注入（`MetaState` 内部直接调既有 `dateKey`）。
        const shared: ShopCatMetaHost & StampsDailyPrepHost & DailyAdsHost & ShopInventoryHost = {
            todayKey: (): string => dateKey(self._clock()),
            get coins(): number { return self._coins; },
            setCoins: (next: number): void => { self._coins = next; },
            patchSave: (patch: Partial<BeadsMeta>): void => { self._save.patch(patch); },
            saveAndNotify: (): void => { self._saveAndNotify(); },
            emit: (type: string, payload: unknown): void => { self._emit(type, payload); },
            saveData: (): BeadsMeta => self._save.data,
            addCoins: (amount: number): void => { self.addCoins(amount); },
            addStamina: (amount: number): void => { self.addStamina(amount); },
            discountTickets: (): number => self._stampDiscountTickets,
            setDiscountTickets: (next: number): void => { self._stampDiscountTickets = next; },
            craftsmanTierGranted: (): boolean => self._stampCraftsmanTierGranted,
            setCraftsmanTierGranted: (next: boolean): void => { self._stampCraftsmanTierGranted = next; },
            unlockedStampCount: (): number => self._stamps.unlockedStampCount,
            grantPowerup: (type, count, source): PowerupGrantOutcome => self._inventory.grantPowerup(type, count, source),
        };
        this._cat = new ShopCatMetaController(shared);
        this._stamps = new StampsDailyPrepController(shared);
        this._ads = new DailyAdsController(shared);
        this._inventory = new ShopInventoryController(shared);
        this._loadout = new PowerupLoadoutController(shared);
        this._stamina.syncFromMeta(d, true);
        this._cat.syncFromMeta(d);
        this._stamps.syncFromMeta(d);
        this._ads.syncFromMeta(d);
        this._inventory.syncFromMeta(d);
        this._loadout.syncFromMeta(d);
    }

    get saveManager(): SaveManager<BeadsMeta> {
        return this._save;
    }

    /** Hydrate local save and in-memory mirrors from a merged cloud meta document. */
    applyMergedMeta(doc: BeadsMeta): void {
        const norm = normalizeBeadsMeta(doc);
        this._save.patch(norm.meta);
        this._save.save();
        const d = this._save.data;
        this._coins = d.coins;
        this._nickname = d.nickname;
        this._stampDiscountTickets = d.stampDiscountTickets ?? 0;
        this._stampCraftsmanTierGranted = d.stampCraftsmanTierGranted ?? false;
        this._apprenticeRank = d.apprenticeRank;
        this._seenGuideMask = d.seenGuideMask ?? 0;
        this._seenNoticeMask = d.seenNoticeMask ?? 0;
        this._stamina.syncFromMeta(d);
        this._cat.syncFromMeta(d);
        this._stamps.syncFromMeta(d);
        this._ads.syncFromMeta(d);
        this._inventory.syncFromMeta(d);
        this._loadout.syncFromMeta(d);
        this._emit('wallet:changed', { coins: this._coins });
        this._emit('stamina:changed', { cur: this.stamina, max: this.staminaMax });
    }
    // #endregion

    // #region stamina-wallet 体力钱包与签到（读侧薄转发）
    get stamina(): number { return this._stamina.stamina; }
    get staminaMax(): number { return this._stamina.staminaMax; }

    /** Wave C2 白盒兼容探针：转发 {@link _stamina} 锚点（正本已迁出；公开仅为兼容既有 `meta._anchor` 断言，UI 不得依赖）。 */
    get _anchor(): number { return this._stamina.anchor; }

    get coins(): number { return this._coins; }

    /** `[WXG-T-1265]` 当前玩家昵称（已清洗落库值；未设置 ⇒ `''`）。 */
    get nickname(): string { return this._nickname; }

    /**
     * `[WXG-T-1265]` 设置昵称（经 `sanitizeNickname` 归一后写盘并触发云同步脏标）。
     * 与当前值相同 ⇒ 零写档，直接返回现值；返回最终保存值。
     */
    setNickname(raw: string): string {
        const clean = sanitizeNickname(raw);
        if (clean === this._nickname) return this._nickname;
        this._nickname = clean;
        this._save.patch({ nickname: clean });
        this._saveAndNotify();
        return this._nickname;
    }

    /** 当日签到格索引（循环制 `claims % 7`；委派 {@link _inventory}）。 */
    get signinDay(): number { return this._inventory.signinDay; }
    /** 今日是否尚未签到（委派 {@link _inventory}）。 */
    get canClaim(): boolean { return this._inventory.canClaim; }
    /** 今日可领（或已领的当前格）奖励——供签到页展示（委派 {@link _inventory}）。 */
    get signinReward(): SigninReward { return this._inventory.signinReward; }

    /** 下一颗心的阶梯价（委派 {@link _stamina}；不写档，只读）。 */
    get heartPrice(): number { return this._stamina.heartPrice; }
    get canBuyHeart(): boolean { return this._stamina.canBuyHeart; }
    /** 今日还剩几次「广告加心」（委派 {@link _stamina}）。 */
    get heartAdsLeft(): number { return this._stamina.heartAdsLeft; }
    /** 今日广告加心是否还可用（§3.14 v1.99：只看日限；委派 {@link _stamina}）。 */
    get canWatchHeartAd(): boolean { return this._stamina.canWatchHeartAd; }
    /** 距下次自然恢复 1 颗心的剩余毫秒（委派 {@link _stamina}）。 */
    get nextHeartMs(): number { return this._stamina.nextHeartMs; }
    // #endregion

    // #region inventory-powerups 库存与道具升级（委派 {@link _inventory}，判据注释见正本）
    ownsSkin(id: string): boolean { return this._inventory.ownsSkin(id); }
    /** 三件道具的账号级免费额度耗尽标志（§3.6 v1.95；只读快照）。 */
    get powerupFreeUsed(): { window: boolean; random: boolean; tray: boolean } { return this._inventory.powerupFreeUsed; }
    setPowerupFreeUsed(flags: { window?: boolean; random?: boolean; tray?: boolean }): void { this._inventory.setPowerupFreeUsed(flags); }
    /** `[WXG-T-1428 · spec §3.1]` Layer A 强引导 4 布尔读写（shell → BeadsGame 接线腿）。 */
    get tutorialFlags(): TutorialFlags { return this._inventory.tutorialFlags; }
    setTutorialFlag(flag: TutorialFlagKey, value: boolean): void { this._inventory.setTutorialFlag(flag, value); }
    get powerupInventory(): PowerupInventory { return this._inventory.powerupInventory; }
    grantPowerup(type: AllPowerupType, count: number, source: PowerupGrantSource): PowerupGrantOutcome { return this._inventory.grantPowerup(type, count, source); }
    consumePowerup(type: AllPowerupType): boolean { return this._inventory.consumePowerup(type); }
    buyPowerupToInventory(type: AllPowerupType): BuyPowerupInventoryOutcome { return this._inventory.buyPowerupToInventory(type); }
    get powerupLevels(): PowerupLevels { return this._inventory.powerupLevels; }
    powerupLevel(type: AllPowerupType): PowerupLevel { return this._inventory.powerupLevel(type); }
    powerupUpgradeCost(type: AllPowerupType): number | null { return this._inventory.powerupUpgradeCost(type); }
    upgradePowerup(type: AllPowerupType): { ok: boolean; levels: PowerupLevels; coins: number; cost: number } { return this._inventory.upgradePowerup(type); }
    get activePowerupSlots(): PowerupLoadout { return this._loadout.activePowerupSlots; }
    setPowerupSlot(slotIndex: 0 | 1 | 2, type: AllPowerupType): PowerupLoadout { return this._loadout.setPowerupSlot(slotIndex, type); }
    swapPowerupSlotWithBench(slotIndex: 0 | 1 | 2): PowerupLoadout { return this._loadout.swapPowerupSlotWithBench(slotIndex); }
    get flowAuraState(): FlowAuraState { return this._inventory.flowAuraState; }
    settleFlowAuraOnClear(input: FlowAuraSettleInput): FlowAuraSettleOutcome { return this._inventory.settleFlowAuraOnClear(input); }
    claimMilestonePowerupGift(bit: number, type: AllPowerupType): boolean { return this._inventory.claimMilestonePowerupGift(bit, type); }
    migrateLegacyPowerupFreeOnce(): void { this._inventory.migrateLegacyPowerupFreeOnce(); }
    // #endregion

    // #region cosmetics-pricing 装扮定价与印花券（委派 {@link _inventory}；未在册价 ⇒ `null` 供 UI 分态）
    skinPrice(id: string): number | null { return this._inventory.skinPrice(id); }
    ownsBeadStyle(id: string): boolean { return this._inventory.ownsBeadStyle(id); }
    beadStylePrice(id: string): number | null { return this._inventory.beadStylePrice(id); }
    ownsVfxTheme(id: string): boolean { return this._inventory.ownsVfxTheme(id); }
    vfxThemePrice(id: string): number | null { return this._inventory.vfxThemePrice(id); }
    /** `[WXG-T-1357]` S12 良工 9 折券余额 / 一次性发券门（只读，正本驻本宿主）。 */
    get stampDiscountTickets(): number { return this._stampDiscountTickets; }
    get stampCraftsmanTierGranted(): boolean { return this._stampCraftsmanTierGranted; }
    hasArtisanOrder(uid: string): boolean { return this._inventory.hasArtisanOrder(uid); }
    get artisanOrderUids(): readonly string[] { return this._inventory.artisanOrderUids; }
    /** 匠人徽记落账（幂等）。⛔ **D-5 铁律：严禁在此增加 `coins` 或任何道具额度**——只给印章与徽记。 */
    recordArtisanOrder(uid: string): boolean { return this._inventory.recordArtisanOrder(uid); }
    // #endregion

    // #region daily-ads 每日挑战与广告配额（委派 {@link _ads}，日限/发奖腿注释见正本）
    /** 本地日历日键（与签到同口径 `YYYY-M-D`）。 */
    get todayDateKey(): string { return this._ads.todayDateKey; }
    get dailyClearedDate(): string { return this._ads.dailyClearedDate; }
    /** 今日是否已完成每日首通（主菜单红点判据取反）。 */
    get dailyClearedToday(): boolean { return this._ads.dailyClearedToday; }
    /** 截至今日仍有效的连胜天数（断签 ⇒ 0）。 */
    get dailyStreak(): number { return this._ads.dailyStreak; }
    get dailyCycleDay(): number { return this._ads.dailyCycleDay; }
    /** 当日最高品质分（非当日 ⇒ 0）。 */
    get dailyBestScoreToday(): number { return this._ads.dailyBestScoreToday; }
    /** 每日首通/复刷记账（spec §3.3）：落盘三字段 + 加豆 + `wallet:changed` + 云脏标。 */
    recordDailyClear(dayKey: string, score: number): DailyClearRecordResult { return this._ads.recordDailyClear(dayKey, score); }
    get doubleCoinAdsLeft(): number { return this._ads.doubleCoinAdsLeft; }
    get canWatchDoubleCoinAd(): boolean { return this._ads.canWatchDoubleCoinAd; }
    /** 2× 领豆发奖腿（§3.11 v2.16 Q1=A）：扣次与加豆同一次 patch 原子写入；任一校验失败零副作用。 */
    grantDoubleClearCoins(extraCoins: number): boolean { return this._ads.grantDoubleClearCoins(extraCoins); }
    get materialTrialAdsLeft(): number { return this._ads.materialTrialAdsLeft; }
    get canWatchMaterialTrialAd(): boolean { return this._ads.canWatchMaterialTrialAd; }
    /** 试用发奖腿（§3.11 v2.16 Q2=A）：只扣计数，不落玩法体验态。 */
    consumeMaterialTrialAd(): boolean { return this._ads.consumeMaterialTrialAd(); }
    get assistAdsLeft(): number { return this._ads.assistAdsLeft; }
    get canWatchAssistAd(): boolean { return this._ads.canWatchAssistAd; }
    /** `[WXG-T-1248]` 托管发奖腿：跨日归零 + 日限校验，通过则扣次写盘（只扣计数）。 */
    consumeAssistAd(): boolean { return this._ads.consumeAssistAd(); }
    // #endregion

    // #region cat-pet 店猫互动（委派 {@link _cat}，判据注释见正本）
    get canPetCatRewardToday(): boolean { return this._cat.canPetCatRewardToday; }
    get catPetTotalDays(): number { return this._cat.catPetTotalDays; }
    get catStyleSet(): ShopCatStyleSet { return this._cat.catStyleSet; }
    /** 咪豆当前配饰 id（`null` = 不佩戴）。 */
    get catAccessoryId(): string | null { return this._cat.catAccessoryId; }
    /** 每日首摸咪豆奖励：未领 ⇒ 原子落档 + 两事件返回 5；同日二摸零副作用返回 0。 */
    claimCatPetReward(): number { return this._cat.claimCatPetReward(); }
    setCatStyleSet(style: ShopCatStyleSet): boolean { return this._cat.setCatStyleSet(style); }
    setCatAccessoryId(id: string | null): void { this._cat.setCatAccessoryId(id); }
    // #endregion

    // #region stamps-daily-prep 印章与每日备料（委派 {@link _stamps}，判据注释见正本）
    get unlockedStampIds(): readonly string[] { return this._stamps.unlockedStampIds; }
    /** 是否有未读新印章（克制红点判据）。 */
    get hasUnreadStamps(): boolean { return this._stamps.hasUnreadStamps; }
    unlockStamps(ids: readonly string[]): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } { return this._stamps.unlockStamps(ids); }
    /** `[WXG-T-1351]` L09 印章门控评估：L09 前只记事实；已开 ⇒ 追溯冲刷返回解锁结果。 */
    evaluateStampsWithGate(facts: StampEvalFacts, stampsUnlocked: boolean): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } { return this._stamps.evaluateStampsWithGate(facts, stampsUnlocked); }
    /** `[WXG-T-1351]` 开启 L09 当刻一次性追溯解锁发豆（消费暂存判定事实）。 */
    flushDeferredStamps(facts?: StampEvalFacts): readonly string[] { return this._stamps.flushDeferredStamps(facts); }
    markStampsRead(): void { this._stamps.markStampsRead(); }
    getStampsViewData(): StampsViewData { return this._stamps.getStampsViewData(); }
    /** 记录一次备料任务事件（跨日自动重置；返回本次是否推进进度或计步）。 */
    recordDailyPrepEvent(kind: DailyPrepTaskKind, delta = 1): boolean { return this._stamps.recordDailyPrepEvent(kind, delta); }
    claimDailyPrepTask(slot: number): number { return this._stamps.claimDailyPrepTask(slot); }
    get lastWeeklyChestPowerupGrant(): { readonly type: AllPowerupType; readonly outcome: PowerupGrantOutcome } | null { return this._stamps.lastWeeklyChestPowerupGrant; }
    claimDailyPrepWeeklyChest(): number { return this._stamps.claimDailyPrepWeeklyChest(); }
    /** 看广告换任务（日限 1 次）：可换 ⇒ 落档 + `daily_prep:swapped`。 */
    swapDailyPrepTask(slot: number): boolean { return this._stamps.swapDailyPrepTask(slot); }
    getDailyPrepViewData(canSwapAdUsable: boolean, filter?: DailyPrepUnlockFilter): DailyPrepViewData { return this._stamps.getDailyPrepViewData(canSwapAdUsable, filter); }
    // #endregion

    // #region mutation-economy 体力金币变更与众数
    /** 体力自然恢复推进（委派 {@link _stamina}；shell `update()` 每帧调用）。 */
    refresh(): void { this._stamina.refresh(); }
    /** 扣心（新局开局/重试由 shell 调用；委派 {@link _stamina}）。 */
    spendStamina(cost: number): boolean { return this._stamina.spendStamina(cost); }
    /** 加心（签到等来源，溢出即弃；v1.99 守卫见 stamina-economy。委派 {@link _stamina}）。 */
    addStamina(amount: number): void { this._stamina.addStamina(amount); }
    /** 激励视频加心（§3.14 v1.99，可破上限；委派 {@link _stamina}）。 */
    grantAdHearts(): boolean { return this._stamina.grantAdHearts(); }
    /**
     * @deprecated §3.14 v1.80：`回满` 口径已废，加心统一走 {@link grantAdHearts}。
     * 保留仅为测试与他处旧调用不炸，**UI 不得接**（委派 {@link _stamina}）。
     */
    refillStamina(): void { this._stamina.refillStamina(); }

    addCoins(amount: number): void {
        if (amount <= 0) return;
        this._coins += amount;
        this._persistWallet();
    }

    /** 开局扣心判定（2026-12-25 起全关恒扣；委派 {@link _stamina}）。 */
    shouldChargeStartStamina(levelIndex: number): boolean { return this._stamina.shouldChargeStartStamina(levelIndex); }
    /** A00 学徒茶歇（一次性 +2 心；委派 {@link _stamina}）。 */
    tryGrantApprenticeTeaBreak(inArc0: boolean): boolean { return this._stamina.tryGrantApprenticeTeaBreak(inArc0); }

    // ───────────────────────────── progressive meta mirrors (WXG-T-1360)

    /** `[WXG-T-1360]` 已落档学徒阶位（`undefined` = 尚未结算过）。 */
    get apprenticeRank(): ApprenticeRank | undefined { return this._apprenticeRank; }

    /** `[WXG-T-1360]` 落档学徒阶位（非法值忽略；同值零写档）。 */
    setApprenticeRank(rank: ApprenticeRank): void {
        if (rank !== 0 && rank !== 1 && rank !== 2 && rank !== 3 && rank !== 4) return;
        if (this._apprenticeRank === rank) return;
        this._apprenticeRank = rank;
        this._save.patch({ apprenticeRank: rank });
        this._saveAndNotify();
    }

    /** `[WXG-T-1360]` 局内首次引导已见位掩码（真源 = `BeadsMeta.seenGuideMask`）。 */
    get seenGuideMask(): number { return this._seenGuideMask; }

    /** `[WXG-T-1360]` 写盘 `seenGuideMask`（非有限值忽略；同值零写档）。 */
    setSeenGuideMask(mask: number): void {
        if (!Number.isFinite(mask)) return;
        const clean = Math.max(0, Math.floor(mask));
        if (clean === this._seenGuideMask) return;
        this._seenGuideMask = clean;
        this._save.patch({ seenGuideMask: clean });
        this._saveAndNotify();
    }

    /** `[WXG-T-1360]` 回厅全局通知已见位掩码（真源 = `BeadsMeta.seenNoticeMask`）。 */
    get seenNoticeMask(): number { return this._seenNoticeMask; }

    /** `[WXG-T-1360]` 写盘 `seenNoticeMask`（非有限值忽略；同值零写档）。 */
    setSeenNoticeMask(mask: number): void {
        if (!Number.isFinite(mask)) return;
        const clean = Math.max(0, Math.floor(mask));
        if (clean === this._seenNoticeMask) return;
        this._seenNoticeMask = clean;
        this._save.patch({ seenNoticeMask: clean });
        this._saveAndNotify();
    }

    /**
     * 结算按星发豆（§3.14 v1.81「通关首通」获取源落码；委派 {@link _stamina}）：首通/升星每档各发
     * 一次、累计发放且不计入日上限；复刷未超上限全额、已超降为安慰奖（⛔ 不清零）。
     */
    grantClearCoins(stars: number, isBoss: boolean, prevStars: number, arcIndex?: number): ClearCoinGrant {
        return this._stamina.grantClearCoins(stars, isBoss, prevStars, arcIndex);
    }

    /** 扣豆（§3.14 v1.80 豆子出口之一 = 道具超限购买）。足额则扣、写档、发事件；不足 false。 */
    spendCoins(amount: number): boolean {
        if (amount <= 0) return true;
        if (this._coins < amount) return false;
        this._coins -= amount;
        this._persistWallet();
        return true;
    }
    // #endregion

    // #region shop-purchases 购买与签到兑换（委派 {@link _inventory}；`buyHeart` 委派 {@link _stamina}）
    /** 买断皮肤（§3.7 v1.83「外观 = 金币买断」；提案 §11-3 判据；原子扣款 + 入档）。 */
    buySkin(id: string, useDiscountTicket = false): boolean { return this._inventory.buySkin(id, useDiscountTicket); }
    /** grandfather（提案 §4.3）：已选中的装扮计入已拥有（幂等零写档；⛔ 不补扣不降级）。 */
    ensureSkinOwnership(id: string): void { this._inventory.ensureSkinOwnership(id); }
    buyBeadStyle(id: string, useDiscountTicket = false): boolean { return this._inventory.buyBeadStyle(id, useDiscountTicket); }
    ensureBeadStyleOwnership(id: string): void { this._inventory.ensureBeadStyleOwnership(id); }
    buyVfxTheme(id: string, useDiscountTicket = false): boolean { return this._inventory.buyVfxTheme(id, useDiscountTicket); }
    ensureVfxThemeOwnership(id: string): void { this._inventory.ensureVfxThemeOwnership(id); }
    /** `[WXG-T-1357]` S12 良工 9 折券发放（幂等）：印章 ≥ 8 且门未置位 ⇒ 置位 + 余额 +1 原子写盘。 */
    ensureCraftsmanDiscountTicket(): boolean { return this._inventory.ensureCraftsmanDiscountTicket(); }
    /** 领取今日签到（循环制）：已领 → null；否则发币（+ 第 3/5 天各 1 心，溢出即弃）+ `signin:claimed`。 */
    claimSignin(): SigninReward | null { return this._inventory.claimSignin(); }

    /**
     * 买心（钱包 A 包阶梯价）。满心或余额不足 → false；否则扣币加心、推进当日计数。
     *
     * @deprecated §3.14 v1.80（WXG-T-351）：豆子买心**下线**（改纯广告加心），加心统一走
     * {@link grantAdHearts}。保留为**内部 API**：仅单测与他处旧调用不炸，**UI 不得接**
     * （同 {@link refillStamina} 的处置；阶梯价 `HEART_PRICE_LADDER` 保留不删）。
     */
    buyHeart(): boolean { return this._stamina.buyHeart(); }
    // #endregion

    // #region persistence-sync 持久化落盘
    /** Persist any pending write (shell dispose). */
    dispose(): void {
        this._save.flush();
    }

    // ───────────────────────────────────────────────────────────── internals

    private _saveAndNotify(): void {
        if (this._save.save()) {
            this._onSaveWritten?.();
        }
    }

    private _persistWallet(): void {
        this._save.patch({ coins: this._coins });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
    }
    // #endregion
}
// #endregion
