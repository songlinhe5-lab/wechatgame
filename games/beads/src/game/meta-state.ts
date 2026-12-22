/**
 * MetaState — the out-of-run economy (WXG-T-164 批0). Pure, engine-free logic:
 * stamina regen, 7-day signin cycle, coin wallet, heart purchase. Owns the meta
 * sidecar save (`meta-save-schema.ts`) and nothing else.
 *
 * Frozen source: systems-index v1.28 §3.14 (宽容包 B + 钱包 A 包). Semantics
 * 裁定 (WXG-T-164)：
 *  - 扣心时机 = 新局开局 / 重试（PAUSED 恢复与菜单在途续进不重复扣）——扣心本身由
 *    shell 在路由到玩法时调用 {@link spendStamina}，本模块只管余额与恢复；
 *  - 签到 = 循环制（`claims % 7`），断签不清零，`signinLastDate` 防同日二领；
 *  - 签到心溢出即弃（{@link addStamina} 钳上限）；买心不允许溢出（满心不可买）；
 *  - §3.14 **v1.99**：**广告加心**（{@link grantAdHearts}）**可突破 `STAMINA_MAX`**（上限只限
 *    自然恢复、溢出归玩家）⇒ 本模块余额上界 = `STAMINA_MAX + HEART_AD_DAILY_LIMIT × HEART_AD_GAIN`。
 *
 * **L5 discipline**: every getter is read-only (fields + injected clock, no
 * writes). {@link refresh} is the one mutator and is called from the shell's
 * `update()` (the sim step), never from `buildRenderModel`.
 *
 * The wall clock is **injected** (`clock`): `GameServices.platform` exposes only
 * `PlatformInfo` (no wallClock), so the host hands the shell `() => Date.now()`
 * and tests hand a fake clock — framework stays untouched (零改动).
 */

import { SaveManager, type Storage } from '@wxgame/framework';
import {
    BEAD_STYLE_PRICES_COINS,
    CLEAR_COIN_REPLAY_BOSS,
    CLEAR_COIN_REPLAY_CAPPED_BOSS,
    CLEAR_COIN_REPLAY_CAPPED_NORMAL,
    CLEAR_COIN_REPLAY_DAILY_CAP,
    CLEAR_COIN_REPLAY_NORMAL,
    CLEAR_DOUBLE_AD_DAILY_LIMIT,
    MATERIAL_TRIAL_AD_DAILY_LIMIT,
    ASSIST_AD_DAILY_LIMIT,
    DAILY_STREAK_CYCLE_DAYS,
    HEART_AD_DAILY_LIMIT,
    HEART_AD_GAIN,
    HEART_PRICE_LADDER,
    SIGNIN_REWARDS,
    SKIN_PRICES_COINS,
    VFX_THEME_PRICES_COINS,
    STAMP_CRAFTSMAN_THRESHOLD,
    STAMP_DISCOUNT_TICKET_MAX,
    discountedCosmeticPrice,
    STAMINA_MAX,
    STAMINA_REGEN_MIN_MS,
    STAR_MAX,
    SHOP_CAT_STYLE_SETS,
    SHOP_CAT_PET_REWARD_COINS,
    SHOP_CAT_PRIMARY_POSES,
    SHOP_CAT_MAX_BUBBLES_PER_SESSION,
    SHOP_CAT_IDLE_MIN_SEC,
    SHOP_CAT_IDLE_MAX_SEC,
    SHOP_CAT_EVENT_HOLD_SEC,
    SHOP_CAT_WAIT_DOOR_HOURS,
    SHOP_CAT_BUBBLES,
    CRAFT_STAMPS,
    DAILY_PREP_TASK_COUNT,
    DAILY_PREP_WEEKLY_TARGET,
    DAILY_PREP_WEEKLY_CHEST_COINS,
    firstClearCoinTable,
    type AllPowerupType,
    type PowerupLevel,
    type ShopCatStyleSet,
    type DailyPrepTaskKind,
} from '../config/tuning.js';
import {
    buildDailyPrepViewData,
    buildStampsViewData,
    computeDailyClearProgress,
    effectiveDailyStreak,
    evaluateStampUnlockIds,
    pickDailyPrepTasks,
    type DailyClearOutcome,
    type DailyPrepUnlockFilter,
    type StampEvalFacts,
} from '../systems/daily-challenge.js';
import {
    consumePowerupItem,
    grantPowerupItem,
    migrateLegacyFreeFlags,
    normalizePowerupInventory,
    type PowerupGrantOutcome,
    type PowerupGrantSource,
    type PowerupInventory,
} from '../systems/powerup-inventory.js';
import {
    normalizePowerupLevels,
    powerupUpgradeCost as evalPowerupUpgradeCost,
    upgradePowerupLevel,
    type PowerupLevels,
} from '../systems/powerup-upgrade.js';
import {
    normalizeFlowAuraState,
    settleFlowAuraOnClear as evalFlowAuraClear,
    type FlowAuraSettleInput,
    type FlowAuraSettleOutcome,
    type FlowAuraState,
} from '../systems/flow-aura.js';
import {
    META_MIGRATIONS,
    META_SAVE_KEY,
    META_SAVE_VERSION,
    defaultBeadsMeta,
    normalizeBeadsMeta,
    sanitizeCatAccessoryId,
    sanitizeNickname,
    type BeadsMeta,
} from './meta-save-schema.js';
import type {
    DailyPrepViewData,
    ShopCatPose,
    ShopCatViewData,
    StampsViewData,
} from '../view/meta-types.js';
import type { ApprenticeRank } from '../systems/apprentice-track.js';
import { DEFAULT_VFX_THEME_ID } from '../config/vfx-themes.js';

/** Loose emit hook — the shell wires it to the framework EventBus. */
// #region types-constants 类型与常量
export type MetaEmit = (type: string, payload: unknown) => void;

/**
 * 结算发豆结果（§3.14 v1.81）。
 *
 * `reason` 是**给玩家看的整句**（结算面板星级下方那一行直接消费）——
 * ⛔ 前端不要自己拼「为什么多 / 为什么少」，否则文案会与上限口径漂开。
 */
export interface ClearCoinGrant {
    /** 实发豆数（0 = 本次不发，仍会给 reason 说明）。 */
    readonly coins: number;
    /** 一句话原因，例如「首通 ★★★ 奖励」「复刷奖励（今日 23/45）」。 */
    readonly reason: string;
    /** 是否因**当日复刷上限**而降档（结算页文案据此加粗/换色）。 */
    readonly capped: boolean;
}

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

/** One signin cell's payout (§3.14: day 3/5 各 1 心；币数额不冻结). */
export interface SigninReward {
    readonly coins: number;
    readonly hearts: number;
}

/** Local calendar-day key (`YYYY-M-D`) — 防同日二领用本地日，非 UTC。 */
export function dateKey(ms: number): string {
    const d = new Date(ms);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** `[WXG-T-1333]` 在册印章静态查找（非法 id ⇒ `null`）。 */
function findCraftStamp(id: string) {
    for (let i = 0; i < CRAFT_STAMPS.length; i += 1) {
        const def = CRAFT_STAMPS[i]!;
        if (def.id === id) return def;
    }
    return null;
}

/** 跨日只读投影复用的空态三槽常量（零分配）。 */
const ZERO_PREP_PROGRESS: readonly [number, number, number] = [0, 0, 0];
const ZERO_PREP_CLAIMED: readonly [boolean, boolean, boolean] = [false, false, false];
// #endregion

// #region state-core 核心字段与构造
export class MetaState {
    private readonly _save: SaveManager<BeadsMeta>;
    private readonly _clock: () => number;
    private readonly _emit: MetaEmit;
    private readonly _onSaveWritten?: () => void;

    // In-memory mirrors of the persisted doc (fast reads; written through on change).
    private _cur: number;
    private _anchor: number;
    private _coins: number;
    private _claims: number;
    private _lastDate: string;
    private _heartBuys: number;
    private _heartDate: string;
    private _heartAds: number;
    private _heartAdDate: string;
    /** 当日复刷已发豆（§3.14 v1.81 日上限；跨 `_replayDate` 归零）。 */
    private _replayCoins: number;
    private _replayDate: string;
    /** `[WXG-T-1190]` 每日挑战三字段镜像（真源 = `BeadsMeta.daily*`）。 */
    private _dailyDate: string;
    private _dailyStreak: number;
    private _dailyBest: number;
    /** `[WXG-T-1191]` 两组 IAA 日计数镜像（真源 = `BeadsMeta.doubleCoinAd*` / `materialTrialAd*`）。 */
    private _doubleCoinAds: number;
    private _doubleCoinDate: string;
    private _trialAds: number;
    private _trialDate: string;
    /** `[WXG-T-1248]` 托管激励日计数镜像（真源 = `BeadsMeta.assistAd*`）。 */
    private _assistAds: number;
    private _assistDate: string;
    /** `[WXG-T-1265]` 玩家昵称镜像（真源 = `BeadsMeta.nickname`，已清洗值）。 */
    private _nickname: string;
    /** 已买断/初始拥有的皮肤（落档集合，§3.7 v1.83；真源 = `BeadsMeta.ownedSkinIds`）。 */
    private _ownedSkins: Set<string>;
    /** 已买断/初始拥有的珠面风格（真源 = `BeadsMeta.ownedBeadStyleIds`）。 */
    private _ownedBeadStyles: Set<string>;
    /** `[WXG-T-1357]` 已买断/初始拥有的光效主题（真源 = `BeadsMeta.ownedVfxThemeIds`）。 */
    private _ownedVfxThemes: Set<string>;
    /** `[WXG-T-1357]` S12 良工 9 折券余额与一次性发券门（真源 = `BeadsMeta.stamp*`）。 */
    private _stampDiscountTickets: number;
    private _stampCraftsmanTierGranted: boolean;
    /** `[WXG-T-1231]` 已达成匠人订单的关卡 uid（真源 = `BeadsMeta.artisanOrderUids`；D-5 零发豆）。 */
    private _artisanOrderUids: Set<string>;
    /** `[WXG-T-1332]` 咪豆 4 字段镜像（真源 = `BeadsMeta.cat*`）。 */
    private _catPetDate: string;
    private _catPetDays: number;
    private _catStyleSet: ShopCatStyleSet;
    private _catAccessoryId: string | null;
    /** `[WXG-T-1333]` 印章集合镜像（真源 = `BeadsMeta.unlockedStampIds` / `unreadStampIds`）。 */
    private _unlockedStamps: Set<string>;
    private _unreadStamps: Set<string>;
    /** `[WXG-T-1333]` 备料单字段镜像（真源 = `BeadsMeta.dailyPrep*` / `weeklyChestClaims`）。 */
    private _weeklyChestClaims: number;
    private _dailyPrepDate: string;
    private _dailyPrepProgress: [number, number, number];
    private _dailyPrepClaimed: [boolean, boolean, boolean];
    private _dailyPrepSwappedSlot: number;
    private _dailyPrepWeeklyStep: number;
    private _dailyPrepWeeklyStampedDate: string;
    /** `[WXG-T-1351]` A00 学徒茶歇是否已发（真源 = `BeadsMeta.teaBreakGranted`）。 */
    private _teaBreakGranted: boolean;
    /** `[WXG-T-1351]` L09 前暂存的印章判定事实（只记不发；`flushDeferredStamps` 追溯消费）。 */
    private _deferredStampFacts: StampEvalFacts | null = null;
    /** `[WXG-T-1358]` 四型道具等级镜像（真源 = `BeadsMeta.powerupLevels`；缺省全 1）。 */
    private _powerupLevels: PowerupLevels;
    /** `[WXG-T-1358]` 轨道二【灵光心流 A′】四字段镜像（真源 = `BeadsMeta.flowAura*`）。 */
    private _flowAuraCharge: 0 | 1;
    private _flowAuraArmed: boolean;
    private _flowAuraCoinDate: string;
    private _flowAuraCoinsToday: number;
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
        this._cur = d.staminaCur;
        this._anchor = d.staminaAnchorMs;
        this._coins = d.coins;
        this._claims = d.signinClaims;
        this._lastDate = d.signinLastDate;
        this._heartBuys = d.heartBuysToday;
        this._heartDate = d.heartBuysDate;
        this._heartAds = d.heartAdToday;
        this._heartAdDate = d.heartAdDate;
        this._replayCoins = d.replayCoinsToday;
        this._replayDate = d.replayCoinsDate;
        this._dailyDate = d.dailyClearedDate;
        this._dailyStreak = d.dailyStreak;
        this._dailyBest = d.dailyBestScore;
        this._doubleCoinAds = d.doubleCoinAdToday;
        this._doubleCoinDate = d.doubleCoinAdDate;
        this._trialAds = d.materialTrialAdToday;
        this._trialDate = d.materialTrialAdDate;
        this._assistAds = d.assistAdToday;
        this._assistDate = d.assistAdDate;
        this._nickname = d.nickname;
        this._ownedSkins = new Set(d.ownedSkinIds);
        this._ownedBeadStyles = new Set(d.ownedBeadStyleIds);
        this._ownedVfxThemes = new Set(d.ownedVfxThemeIds ?? [DEFAULT_VFX_THEME_ID]);
        this._stampDiscountTickets = d.stampDiscountTickets ?? 0;
        this._stampCraftsmanTierGranted = d.stampCraftsmanTierGranted ?? false;
        this._artisanOrderUids = new Set(d.artisanOrderUids);
        this._catPetDate = d.catPetRewardDate;
        this._catPetDays = d.catPetTotalDays;
        this._catStyleSet = d.catStyleSet;
        this._catAccessoryId = d.catAccessoryId;
        this._unlockedStamps = new Set(d.unlockedStampIds);
        this._unreadStamps = new Set(d.unreadStampIds);
        this._weeklyChestClaims = d.weeklyChestClaims;
        this._dailyPrepDate = d.dailyPrepDate;
        this._dailyPrepProgress = [d.dailyPrepProgress[0], d.dailyPrepProgress[1], d.dailyPrepProgress[2]];
        this._dailyPrepClaimed = [d.dailyPrepClaimed[0], d.dailyPrepClaimed[1], d.dailyPrepClaimed[2]];
        this._dailyPrepSwappedSlot = d.dailyPrepSwappedSlot;
        this._dailyPrepWeeklyStep = d.dailyPrepWeeklyStep;
        this._dailyPrepWeeklyStampedDate = d.dailyPrepWeeklyStampedDate;
        this._teaBreakGranted = d.teaBreakGranted ?? false;
        this._apprenticeRank = d.apprenticeRank;
        this._seenGuideMask = d.seenGuideMask ?? 0;
        this._seenNoticeMask = d.seenNoticeMask ?? 0;
        this._powerupLevels = normalizePowerupLevels(d.powerupLevels);
        const auraInit = normalizeFlowAuraState({
            charge: d.flowAuraCharge,
            armed: d.flowAuraArmed,
            coinDate: d.flowAuraCoinDate,
            coinsToday: d.flowAuraCoinsToday,
        });
        this._flowAuraCharge = auraInit.charge;
        this._flowAuraArmed = auraInit.armed;
        this._flowAuraCoinDate = auraInit.coinDate;
        this._flowAuraCoinsToday = auraInit.coinsToday;
        // 首次装载（anchor=0）以当前时刻起步，避免把「出厂到现在」误算成离线恢复。
        if (this._anchor === 0) this._anchor = this._clock();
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
        this._cur = d.staminaCur;
        this._anchor = d.staminaAnchorMs > 0 ? d.staminaAnchorMs : this._clock();
        this._coins = d.coins;
        this._claims = d.signinClaims;
        this._lastDate = d.signinLastDate;
        this._heartBuys = d.heartBuysToday;
        this._heartDate = d.heartBuysDate;
        this._heartAds = d.heartAdToday;
        this._heartAdDate = d.heartAdDate;
        this._replayCoins = d.replayCoinsToday;
        this._replayDate = d.replayCoinsDate;
        this._dailyDate = d.dailyClearedDate;
        this._dailyStreak = d.dailyStreak;
        this._dailyBest = d.dailyBestScore;
        this._doubleCoinAds = d.doubleCoinAdToday;
        this._doubleCoinDate = d.doubleCoinAdDate;
        this._trialAds = d.materialTrialAdToday;
        this._trialDate = d.materialTrialAdDate;
        this._assistAds = d.assistAdToday;
        this._assistDate = d.assistAdDate;
        this._nickname = d.nickname;
        this._ownedSkins = new Set(d.ownedSkinIds);
        this._ownedBeadStyles = new Set(d.ownedBeadStyleIds);
        this._ownedVfxThemes = new Set(d.ownedVfxThemeIds ?? [DEFAULT_VFX_THEME_ID]);
        this._stampDiscountTickets = d.stampDiscountTickets ?? 0;
        this._stampCraftsmanTierGranted = d.stampCraftsmanTierGranted ?? false;
        this._artisanOrderUids = new Set(d.artisanOrderUids);
        this._catPetDate = d.catPetRewardDate;
        this._catPetDays = d.catPetTotalDays;
        this._catStyleSet = d.catStyleSet;
        this._catAccessoryId = d.catAccessoryId;
        this._unlockedStamps = new Set(d.unlockedStampIds);
        this._unreadStamps = new Set(d.unreadStampIds);
        this._weeklyChestClaims = d.weeklyChestClaims;
        this._dailyPrepDate = d.dailyPrepDate;
        this._dailyPrepProgress = [d.dailyPrepProgress[0], d.dailyPrepProgress[1], d.dailyPrepProgress[2]];
        this._dailyPrepClaimed = [d.dailyPrepClaimed[0], d.dailyPrepClaimed[1], d.dailyPrepClaimed[2]];
        this._dailyPrepSwappedSlot = d.dailyPrepSwappedSlot;
        this._dailyPrepWeeklyStep = d.dailyPrepWeeklyStep;
        this._dailyPrepWeeklyStampedDate = d.dailyPrepWeeklyStampedDate;
        this._teaBreakGranted = d.teaBreakGranted ?? false;
        this._apprenticeRank = d.apprenticeRank;
        this._seenGuideMask = d.seenGuideMask ?? 0;
        this._seenNoticeMask = d.seenNoticeMask ?? 0;
        this._powerupLevels = normalizePowerupLevels(d.powerupLevels);
        const auraMerged = normalizeFlowAuraState({
            charge: d.flowAuraCharge,
            armed: d.flowAuraArmed,
            coinDate: d.flowAuraCoinDate,
            coinsToday: d.flowAuraCoinsToday,
        });
        this._flowAuraCharge = auraMerged.charge;
        this._flowAuraArmed = auraMerged.armed;
        this._flowAuraCoinDate = auraMerged.coinDate;
        this._flowAuraCoinsToday = auraMerged.coinsToday;
        this._emit('wallet:changed', { coins: this._coins });
        this._emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
    }
    // #endregion

    // #region stamina-wallet 体力钱包与签到
    // ───────────────────────────────────────────────────────────── read-only

    get stamina(): number {
        return this._cur;
    }

    get staminaMax(): number {
        return STAMINA_MAX;
    }

    get coins(): number {
        return this._coins;
    }

    /** `[WXG-T-1265]` 当前玩家昵称（已清洗落库值；未设置 ⇒ `''`）。 */
    get nickname(): string {
        return this._nickname;
    }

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

    /** 当日签到格索引（循环制 `claims % 7`）。 */
    get signinDay(): number {
        return this._claims % SIGNIN_REWARDS.length;
    }

    /** 今日是否尚未签到。 */
    get canClaim(): boolean {
        return dateKey(this._clock()) !== this._lastDate;
    }

    /** 今日可领（或已领的当前格）奖励——供签到页展示。 */
    get signinReward(): SigninReward {
        return SIGNIN_REWARDS[this.signinDay]!;
    }

    /** 下一颗心的阶梯价（按当日已购次数；不写档，只读计算）。 */
    get heartPrice(): number {
        const buys = this._heartDate === dateKey(this._clock()) ? this._heartBuys : 0;
        return HEART_PRICE_LADDER[Math.min(buys, HEART_PRICE_LADDER.length - 1)]!;
    }

    get canBuyHeart(): boolean {
        return this._cur < STAMINA_MAX && this._coins >= this.heartPrice;
    }

    /** 今日还剩几次「广告加心」（§3.14 v1.80 日限；只读，供 UI 置灰）。 */
    get heartAdsLeft(): number {
        const used = this._heartAdDate === dateKey(this._clock()) ? this._heartAds : 0;
        return Math.max(0, HEART_AD_DAILY_LIMIT - used);
    }

    /** 今日广告加心是否还可用（§3.14 **v1.99**：**只看日限** —— 满心也可看、加心可突破上限）。 */
    get canWatchHeartAd(): boolean {
        // §3.14 **v1.99**（用户 2026-11-07 裁定）：上限只约束**自然恢复**，看广告加心可突破上限
        // ⇒ 去掉旧 `_cur < STAMINA_MAX` 拦截（旧口径「满心不计次」同步作废），唯一约束 = 日限。
        return this.heartAdsLeft > 0;
    }

    /** 距离下次自然恢复 1 颗心的剩余毫秒数（已满 STAMINA_MAX ⇒ 0）。 */
    get nextHeartMs(): number {
        if (this._cur >= STAMINA_MAX) return 0;
        const elapsed = Math.max(0, this._clock() - this._anchor);
        return Math.max(0, STAMINA_REGEN_MIN_MS - (elapsed % STAMINA_REGEN_MIN_MS));
    }
    // #endregion

    // #region inventory-powerups 库存与道具升级
    /** 该皮肤是否已拥有（只看落档集合，⛔ 不查星数等派生量，提案 §4.3）。 */
    ownsSkin(id: string): boolean {
        return this._ownedSkins.has(id);
    }

    /**
     * 三件道具的账号级免费额度耗尽标志（§3.6 v1.95；只读快照）。
     * shell 用它注入 `BeadsGame.setPowerupFreeDepleted`（启动一次）。
     */
    get powerupFreeUsed(): { window: boolean; random: boolean; tray: boolean } {
        const d = this._save.data;
        return {
            window: d.powerupFreeUsedWindow,
            random: d.powerupFreeUsedRandom,
            tray: d.powerupFreeUsedTray,
        };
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
        this._save.patch(patch);
        this._saveAndNotify();
    }

    // ─────────────────── [WXG-T-1356 · spec §2.4-7] 道具库存（§3.6 v2.37）

    /** 当前库存（只读；档缺/脏值经归一化回落中性全 0，⚠ 不反映周账窗口裁剪）。 */
    get powerupInventory(): PowerupInventory {
        return normalizePowerupInventory(this._save.data.powerupInventory);
    }

    /**
     * 投放 `count` 件（§2.2 全量裁定：Soft Cap 绕上限绕预算 / `daily_drop` 先过
     * 7 日周预算门再受 3/8 上限 / 溢出固定 20 豆/件折豆入账）。库存 + 周账 +
     * 折豆入账**一次写档**；日期基准 = 本地日键 `dateKey(clock())`。
     */
    grantPowerup(type: AllPowerupType, count: number, source: PowerupGrantSource): PowerupGrantOutcome {
        const today = dateKey(this._clock());
        const outcome = grantPowerupItem(
            this.powerupInventory,
            this._save.data.powerupWeeklyGrants ?? [],
            type, count, source, today,
        );
        const patch: Partial<BeadsMeta> = {
            powerupInventory: outcome.inventory,
            powerupWeeklyGrants: outcome.weeklyGrants.slice(),
        };
        if (outcome.convertedCoins > 0) {
            this._coins += outcome.convertedCoins;
            patch.coins = this._coins;
        }
        this._save.patch(patch);
        this._saveAndNotify();
        if (outcome.convertedCoins > 0) this._emit('wallet:changed', { coins: this._coins });
        return outcome;
    }

    /** 消费一件（库存化道具使用）：余量 0 ⇒ `false` 零副作用（拒用不扣判例）。 */
    consumePowerup(type: AllPowerupType): boolean {
        const res = consumePowerupItem(this.powerupInventory, type);
        if (!res.ok) return false;
        this._save.patch({ powerupInventory: res.inventory });
        this._saveAndNotify();
        return true;
    }

    // ─────────────────── [WXG-T-1358 · spec §2.2] 道具 Lv1–Lv3 升级

    /** 四型道具等级（只读；真源 = `BeadsMeta.powerupLevels`，缺省全 1）。 */
    get powerupLevels(): PowerupLevels {
        return this._powerupLevels;
    }

    /** 某型道具当前等级（1..3）。 */
    powerupLevel(type: AllPowerupType): PowerupLevel {
        return this._powerupLevels[type];
    }

    /** 某型从当前阶升下一阶的豆耗（满阶 ⇒ `null`）。 */
    powerupUpgradeCost(type: AllPowerupType): number | null {
        return evalPowerupUpgradeCost(this._powerupLevels[type]);
    }

    /**
     * 豆子升阶（Lv1→2 = 400，Lv2→3 = 800）：余额不足 / 满阶 ⇒ `{ ok: false }`
     * 零写档零扣豆；成功 ⇒ 等级 + 扣豆一次写档并广播 `wallet:changed`。
     */
    upgradePowerup(type: AllPowerupType): { ok: boolean; levels: PowerupLevels; coins: number; cost: number } {
        const res = upgradePowerupLevel(this._powerupLevels, this._coins, type);
        if (!res.ok) {
            return { ok: false, levels: this._powerupLevels, coins: this._coins, cost: res.cost };
        }
        this._powerupLevels = res.levels;
        this._coins = res.coins;
        this._save.patch({ powerupLevels: res.levels, coins: res.coins });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        return { ok: true, levels: res.levels, coins: res.coins, cost: res.cost };
    }

    // ─────────────────── [WXG-T-1358 · spec §2.4] 轨道二【灵光心流 A′】

    /** 当前灵光心流状态（只读快照；真源 = `BeadsMeta.flowAura*`）。 */
    get flowAuraState(): FlowAuraState {
        return {
            charge: this._flowAuraCharge,
            armed: this._flowAuraArmed,
            coinDate: this._flowAuraCoinDate,
            coinsToday: this._flowAuraCoinsToday,
        };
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
            this._coins += outcome.bonusCoins;
            patch.coins = this._coins;
        }
        this._save.patch(patch);
        this._saveAndNotify();
        if (outcome.bonusCoins > 0) this._emit('wallet:changed', { coins: this._coins });
        return outcome;
    }

    /**
     * 里程碑首赠（Soft Cap 源）：掩码 bit 已置 ⇒ `false` 零发放（跨设备/重启防重）；
     * 否则经 {@link grantPowerup} 全量入库 1 件并把 bit 并进掩码落档。
     */
    claimMilestonePowerupGift(bit: number, type: AllPowerupType): boolean {
        if (!Number.isInteger(bit) || bit < 0 || bit > 30) return false;
        const mask = this._save.data.powerupMilestoneGiftMask ?? 0;
        if (mask & (1 << bit)) return false;
        this.grantPowerup(type, 1, 'milestone_first_gift');
        this._save.patch({ powerupMilestoneGiftMask: mask | (1 << bit) });
        this._saveAndNotify();
        return true;
    }

    /**
     * 老档永久免费额度一次性迁移（§2.2）：`powerupInventoryMigrated` 门已置 ⇒
     * no-op；否则把「未消耗免费额度且库存 0」的老三件各补 1 件，置门落档（幂等）。
     */
    migrateLegacyPowerupFreeOnce(): void {
        if (this._save.data.powerupInventoryMigrated === true) return;
        const migrated = migrateLegacyFreeFlags(this.powerupInventory, this.powerupFreeUsed);
        this._save.patch({ powerupInventory: migrated, powerupInventoryMigrated: true });
        this._saveAndNotify();
    }
    // #endregion

    // #region cosmetics-pricing 装扮定价与印花券
    /** 该皮肤的可买价（`SKIN_PRICES_COINS` 未在册 ⇒ `null` = 不可购买，供 UI 分态）。 */
    skinPrice(id: string): number | null {
        const price = SKIN_PRICES_COINS[id];
        return price === undefined ? null : price;
    }

    /** 是否已拥有该珠面风格。 */
    ownsBeadStyle(id: string): boolean {
        return this._ownedBeadStyles.has(id);
    }

    /** 该珠面风格的可买价（`BEAD_STYLE_PRICES_COINS` 未在册 ⇒ `null` = 不可购买）。 */
    beadStylePrice(id: string): number | null {
        const price = BEAD_STYLE_PRICES_COINS[id];
        return price === undefined ? null : price;
    }

    /** `[WXG-T-1357]` 是否已拥有该光效主题（只看落档集合）。 */
    ownsVfxTheme(id: string): boolean {
        return this._ownedVfxThemes.has(id);
    }

    /** `[WXG-T-1357]` 该光效主题的可买价（`VFX_THEME_PRICES_COINS` 未在册 ⇒ `null` = 不可购买）。 */
    vfxThemePrice(id: string): number | null {
        const price = VFX_THEME_PRICES_COINS[id];
        return price === undefined ? null : price;
    }

    /** `[WXG-T-1357]` S12 良工 9 折券余额（只读）。 */
    get stampDiscountTickets(): number {
        return this._stampDiscountTickets;
    }

    /** `[WXG-T-1357]` S12 良工阶发券一次性门是否已置位（只读）。 */
    get stampCraftsmanTierGranted(): boolean {
        return this._stampCraftsmanTierGranted;
    }

    // ─────────────────────────────── artisan orders（WXG-T-1231 · D-5 只记徽记零发豆）

    /** 该关的匠人徽记是否已记（详情木牌「已达成」态的读数）。 */
    hasArtisanOrder(uid: string): boolean {
        return this._artisanOrderUids.has(uid);
    }

    /** 已达成匠人订单的关卡 uid（真源 = `BeadsMeta.artisanOrderUids`，每帧只读引用）。 */
    get artisanOrderUids(): readonly string[] {
        return this._save.data.artisanOrderUids;
    }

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
        this._save.patch({ artisanOrderUids: Array.from(this._artisanOrderUids) });
        this._saveAndNotify();
        return true;
    }
    // #endregion

    // #region daily-ads 每日挑战与广告配额
    // ────────────────────────────────────────── daily challenge read-only (WXG-T-1190)

    /** 本地日历日键（与签到同口径 `YYYY-M-D`）。 */
    get todayDateKey(): string {
        return dateKey(this._clock());
    }

    /** 最近一次每日首通的日期键；`''` = 从未参与。 */
    get dailyClearedDate(): string {
        return this._dailyDate;
    }

    /** 今日是否已完成每日首通（主菜单红点判据取反）。 */
    get dailyClearedToday(): boolean {
        return this._dailyDate !== '' && this._dailyDate === this.todayDateKey;
    }

    /** 截至今日仍有效的连胜天数（断签 ⇒ 0，`effectiveDailyStreak` 投影）。 */
    get dailyStreak(): number {
        return effectiveDailyStreak(this._dailyDate, this._dailyStreak, this.todayDateKey);
    }

    /** 当前有效连胜在 7 日周期中的日序（无有效连胜 ⇒ 0）。 */
    get dailyCycleDay(): number {
        const s = this.dailyStreak;
        return s > 0 ? ((s - 1) % DAILY_STREAK_CYCLE_DAYS) + 1 : 0;
    }

    /** 当日最高品质分（非当日 ⇒ 0）。 */
    get dailyBestScoreToday(): number {
        return this._dailyDate === this.todayDateKey ? this._dailyBest : 0;
    }

    /**
     * 每日首通/复刷记账（spec §3.3）：`computeDailyClearProgress` 定连胜与发豆，
     * 落盘三字段 + 加豆 + `wallet:changed` + 云脏标（`onSaveWritten`）。
     * 同日复刷 ⇒ `totalCoins = 0`、仅可能刷新 `bestScore`。
     */
    recordDailyClear(dayKey: string, score: number): DailyClearOutcome {
        const outcome = computeDailyClearProgress(
            { clearedDate: this._dailyDate, streak: this._dailyStreak, bestScore: this._dailyBest },
            dayKey,
            score,
        );
        this._dailyDate = outcome.clearedDate;
        this._dailyStreak = outcome.streak;
        this._dailyBest = outcome.bestScore;
        if (outcome.totalCoins > 0) this._coins += outcome.totalCoins;
        this._save.patch({
            dailyClearedDate: this._dailyDate,
            dailyStreak: this._dailyStreak,
            dailyBestScore: this._dailyBest,
            coins: this._coins,
        });
        this._saveAndNotify();
        if (outcome.totalCoins > 0) this._emit('wallet:changed', { coins: this._coins });
        return outcome;
    }

    // ───────────────────────────── positive IAA daily counters (WXG-T-1191)

    /** 今日还剩几次「过关 2× 领豆」激励视频（§3.11 v2.16 日限；只读，供 UI 置灰）。 */
    get doubleCoinAdsLeft(): number {
        const used = this._doubleCoinDate === dateKey(this._clock()) ? this._doubleCoinAds : 0;
        return Math.max(0, CLEAR_DOUBLE_AD_DAILY_LIMIT - used);
    }

    /** 今日 2× 领豆激励是否还可看（只看日限；广告能力/面板态由调用方侧判定）。 */
    get canWatchDoubleCoinAd(): boolean {
        return this.doubleCoinAdsLeft > 0;
    }

    /**
     * 2× 领豆发奖腿（§3.11 v2.16 Q1=A）：跨日归零 + 日限 + `extraCoins > 0` 三重校验，
     * 通过则**扣次与加豆同一次 patch 原子写入** + `wallet:changed`。
     *
     * ⛔ **严禁触碰 `_replayCoins`**（§3.14 协同注：2× 额外豆不计复刷日上限）。
     * 任一校验失败 ⇒ 零副作用返回 false。
     */
    grantDoubleClearCoins(extraCoins: number): boolean {
        if (!Number.isFinite(extraCoins) || extraCoins <= 0) return false;
        const today = dateKey(this._clock());
        if (this._doubleCoinDate !== today) {
            this._doubleCoinAds = 0;
            this._doubleCoinDate = today;
        }
        if (this._doubleCoinAds >= CLEAR_DOUBLE_AD_DAILY_LIMIT) return false;
        this._doubleCoinAds += 1;
        this._coins += extraCoins;
        this._save.patch({
            coins: this._coins,
            doubleCoinAdToday: this._doubleCoinAds,
            doubleCoinAdDate: this._doubleCoinDate,
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        return true;
    }

    /** 今日还剩几次「高阶材质单局试用」激励视频（§3.11 v2.16 日限；只读）。 */
    get materialTrialAdsLeft(): number {
        const used = this._trialDate === dateKey(this._clock()) ? this._trialAds : 0;
        return Math.max(0, MATERIAL_TRIAL_AD_DAILY_LIMIT - used);
    }

    /** 今日材质试用激励是否还可看（只看日限）。 */
    get canWatchMaterialTrialAd(): boolean {
        return this.materialTrialAdsLeft > 0;
    }

    /**
     * 试用发奖腿（§3.11 v2.16 Q2=A）：跨日归零 + 日限校验，通过则扣次写盘。
     * **只扣计数**——授予的是玩法侧纯内存体验态，⛔ 不落任何存档字段。
     */
    consumeMaterialTrialAd(): boolean {
        const today = dateKey(this._clock());
        if (this._trialDate !== today) {
            this._trialAds = 0;
            this._trialDate = today;
        }
        if (this._trialAds >= MATERIAL_TRIAL_AD_DAILY_LIMIT) return false;
        this._trialAds += 1;
        this._save.patch({
            materialTrialAdToday: this._trialAds,
            materialTrialAdDate: this._trialDate,
        });
        this._saveAndNotify();
        return true;
    }

    /** `[WXG-T-1248]` 今日还剩几次「暂停页托管启动」激励视频（日限；只读）。 */
    get assistAdsLeft(): number {
        const used = this._assistDate === dateKey(this._clock()) ? this._assistAds : 0;
        return Math.max(0, ASSIST_AD_DAILY_LIMIT - used);
    }

    /** 今日托管激励是否还可看（只看日限）。 */
    get canWatchAssistAd(): boolean {
        return this.assistAdsLeft > 0;
    }

    /** `[WXG-T-1248]` 托管发奖腿：跨日归零 + 日限校验，通过则扣次写盘（只扣计数）。 */
    consumeAssistAd(): boolean {
        const today = dateKey(this._clock());
        if (this._assistDate !== today) {
            this._assistAds = 0;
            this._assistDate = today;
        }
        if (this._assistAds >= ASSIST_AD_DAILY_LIMIT) return false;
        this._assistAds += 1;
        this._save.patch({
            assistAdToday: this._assistAds,
            assistAdDate: this._assistDate,
        });
        this._saveAndNotify();
        return true;
    }
    // #endregion

    // #region cat-pet 店猫互动
    // ───────────────────────────── shop cat「咪豆」 (WXG-T-1332 · P3-C2)

    /** 今日是否尚未领过咪豆每日首摸 +5 豆（`catPetRewardDate` 与今日本地日键比对）。 */
    get canPetCatRewardToday(): boolean {
        return this._catPetDate !== dateKey(this._clock());
    }

    /** 累计每日首摸天数（≥0 整数，不因跨日清空）。 */
    get catPetTotalDays(): number {
        return this._catPetDays;
    }

    /** 咪豆当前外观双套档。 */
    get catStyleSet(): ShopCatStyleSet {
        return this._catStyleSet;
    }

    /** 咪豆当前配饰 id（`null` = 不佩戴）。 */
    get catAccessoryId(): string | null {
        return this._catAccessoryId;
    }

    /**
     * 每日首摸咪豆奖励：今日未领 ⇒ 首摸日期 = today、累计天数 +1、加 `SHOP_CAT_PET_REWARD_COINS` 豆
     * （一次 patch 原子落档 + `wallet:changed`），派发 `cat:petted` `{ rewardedCoins, totalDays }`，返回 5；
     * 同日二摸 ⇒ **零改档、零加豆、零事件**，返回 0。
     */
    claimCatPetReward(): number {
        const today = dateKey(this._clock());
        if (this._catPetDate === today) return 0;
        this._catPetDate = today;
        this._catPetDays += 1;
        this._coins += SHOP_CAT_PET_REWARD_COINS;
        this._save.patch({
            catPetRewardDate: this._catPetDate,
            catPetTotalDays: this._catPetDays,
            coins: this._coins,
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        this._emit('cat:petted', {
            rewardedCoins: SHOP_CAT_PET_REWARD_COINS,
            totalDays: this._catPetDays,
        });
        return SHOP_CAT_PET_REWARD_COINS;
    }

    /**
     * 切换咪豆外观双套档：非法枚举 ⇒ `false` 零副作用；与现值相同 ⇒ `true` 零写档；
     * 合法变更 ⇒ 写档并派发 `cat:style-changed`，返回 `true`。
     */
    setCatStyleSet(style: ShopCatStyleSet): boolean {
        let valid = false;
        for (const s of SHOP_CAT_STYLE_SETS) {
            if (style === s) {
                valid = true;
                break;
            }
        }
        if (!valid) return false;
        if (this._catStyleSet === style) return true;
        this._catStyleSet = style;
        this._save.patch({ catStyleSet: this._catStyleSet });
        this._saveAndNotify();
        this._emit('cat:style-changed', { styleSet: this._catStyleSet });
        return true;
    }

    /** 设置咪豆配饰 id（经 `sanitizeCatAccessoryId` 清洗后写档；与现值相同 ⇒ 零写档）。 */
    setCatAccessoryId(id: string | null): void {
        const clean = sanitizeCatAccessoryId(id);
        if (clean === this._catAccessoryId) return;
        this._catAccessoryId = clean;
        this._save.patch({ catAccessoryId: clean });
        this._saveAndNotify();
    }
    // #endregion

    // #region stamps-daily-prep 印章与每日备料
    // ───────────────────────────── craft stamps & daily prep (WXG-T-1333 · P3-C3)

    /** 已解锁的手艺印章 id（只读引用，真源 = `BeadsMeta.unlockedStampIds`）。 */
    get unlockedStampIds(): readonly string[] {
        return this._save.data.unlockedStampIds;
    }

    /** 是否有未读新印章（克制红点判据）。 */
    get hasUnreadStamps(): boolean {
        return this._unreadStamps.size > 0;
    }

    /**
     * 批量解锁手艺印章：过滤非法 / 已拥有 id；有新增则原子累加 `rewardCoins` 加豆入账、
     * 写入 `unlockedStampIds`/`unreadStampIds`、发 `wallet:changed` 与逐枚
     * `stamp:unlocked` `{ stampId, category, rewardCoins }`。
     * 无新增（重复 / 非法 id）⇒ `{ newlyUnlocked: [], rewardCoins: 0 }` 且零加豆零写档零事件。
     */
    unlockStamps(ids: readonly string[]): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } {
        if (!Array.isArray(ids)) return { newlyUnlocked: [], rewardCoins: 0 };
        const newlyUnlocked: string[] = [];
        const defs: (typeof CRAFT_STAMPS)[number][] = [];
        let rewardCoins = 0;
        for (let i = 0; i < ids.length; i += 1) {
            const id = ids[i];
            if (typeof id !== 'string' || this._unlockedStamps.has(id)) continue;
            const def = findCraftStamp(id);
            if (!def) continue;
            this._unlockedStamps.add(id);
            this._unreadStamps.add(id);
            newlyUnlocked.push(id);
            defs.push(def);
            rewardCoins += def.rewardCoins;
        }
        if (newlyUnlocked.length === 0) return { newlyUnlocked: [], rewardCoins: 0 };
        // `[WXG-T-1357]` S12 良工阶：第 8 枚及以后发 1 张装扮 9 折券，与解锁写盘**同一次 patch**
        // 原子落盘（避免既有单测 `writes() === 1` 回归）。
        let grantTicket = false;
        if (!this._stampCraftsmanTierGranted && this._unlockedStamps.size >= STAMP_CRAFTSMAN_THRESHOLD) {
            this._stampCraftsmanTierGranted = true;
            this._stampDiscountTickets = Math.min(STAMP_DISCOUNT_TICKET_MAX, this._stampDiscountTickets + 1);
            grantTicket = true;
        }
        this._coins += rewardCoins;
        this._save.patch({
            coins: this._coins,
            unlockedStampIds: Array.from(this._unlockedStamps),
            unreadStampIds: Array.from(this._unreadStamps),
            ...(grantTicket
                ? {
                    stampCraftsmanTierGranted: true,
                    stampDiscountTickets: this._stampDiscountTickets,
                }
                : {}),
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        for (let i = 0; i < defs.length; i += 1) {
            const def = defs[i]!;
            this._emit('stamp:unlocked', {
                stampId: def.id,
                category: def.category,
                rewardCoins: def.rewardCoins,
            });
        }
        return { newlyUnlocked, rewardCoins };
    }

    /**
     * `[WXG-T-1351]` L09 印章门控评估（壳层可替代 `evaluateStampUnlockIds + unlockStamps`）：
     * - `stampsUnlocked === false`（L09 前）⇒ 只记事实、不发豆、不标已解锁，返回空结果；
     * - `stampsUnlocked === true`（L09 已开）⇒ 立即追溯 `flushDeferredStamps(facts)` 并返回解锁结果。
     * 缺省 / 旧调用路径仍走 `unlockStamps`，现网行为零变化。
     */
    evaluateStampsWithGate(
        facts: StampEvalFacts,
        stampsUnlocked: boolean,
    ): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } {
        if (!stampsUnlocked) {
            this._deferredStampFacts = facts;
            return { newlyUnlocked: [], rewardCoins: 0 };
        }
        return this._flushStamps(facts);
    }

    /**
     * `[WXG-T-1351]` 开启 L09 当刻一次性追溯解锁发豆：消费暂存的判定事实（`facts` 缺省用
     * 门控期间最后记录的事实），返回新解锁 id 列表供回厅通知入队。已解锁项不重复发豆。
     */
    flushDeferredStamps(facts?: StampEvalFacts): readonly string[] {
        const source = facts ?? this._deferredStampFacts;
        if (!source) return [];
        return this._flushStamps(source).newlyUnlocked;
    }

    private _flushStamps(
        facts: StampEvalFacts,
    ): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } {
        this._deferredStampFacts = null;
        const ids = evaluateStampUnlockIds(facts, new Set(this._unlockedStamps));
        if (ids.length === 0) return { newlyUnlocked: [], rewardCoins: 0 };
        const res = this.unlockStamps(ids);
        return { newlyUnlocked: res.newlyUnlocked, rewardCoins: res.rewardCoins };
    }

    /** 标记全部新印章已读：非空才清空 `unreadStampIds` 并写档（零写档幂等）。 */
    markStampsRead(): void {
        if (this._unreadStamps.size === 0) return;
        this._unreadStamps.clear();
        this._save.patch({ unreadStampIds: [] });
        this._saveAndNotify();
    }

    /** 手艺印章只读视图投影（`P3-C1` 冻结 `StampsViewData`）。 */
    getStampsViewData(): StampsViewData {
        return buildStampsViewData(this._unlockedStamps, this._unreadStamps);
    }

    /**
     * 记录一次备料任务事件：跨日自动重置当日进度/领取/换槽并写入 `dailyPrepDate = today`
     * （保留 `dailyPrepWeeklyStep` 断签不清零）；命中今日匹配槽推进并钳至 `target`；
     * 三槽均达标且当日未计步 ⇒ 周宝箱步进 +1（钳 7）并记 `dailyPrepWeeklyStampedDate`。
     * 返回本次是否推进进度或计步；未命中/已满/非法 delta ⇒ `false`（同日零写档）。
     */
    recordDailyPrepEvent(kind: DailyPrepTaskKind, delta = 1): boolean {
        if (!Number.isFinite(delta) || delta <= 0) return false;
        const today = this.todayDateKey;
        let dayReset = false;
        if (this._dailyPrepDate !== today) {
            this._dailyPrepDate = today;
            this._dailyPrepProgress = [0, 0, 0];
            this._dailyPrepClaimed = [false, false, false];
            this._dailyPrepSwappedSlot = -1;
            dayReset = true;
        }
        const tasks = pickDailyPrepTasks(today, this._dailyPrepSwappedSlot);
        let advanced = false;
        const step = Math.floor(delta);
        for (let slot = 0; slot < DAILY_PREP_TASK_COUNT; slot += 1) {
            const task = tasks[slot]!;
            if (task.kind !== kind) continue;
            const before = this._dailyPrepProgress[slot]!;
            const next = Math.min(task.target, before + step);
            if (next > before) {
                this._dailyPrepProgress[slot] = next;
                advanced = true;
            }
            break;
        }
        let allDone = true;
        for (let slot = 0; slot < DAILY_PREP_TASK_COUNT; slot += 1) {
            if (this._dailyPrepProgress[slot]! < tasks[slot]!.target) {
                allDone = false;
                break;
            }
        }
        let stamped = false;
        if (allDone && this._dailyPrepWeeklyStampedDate !== today) {
            this._dailyPrepWeeklyStep = Math.min(DAILY_PREP_WEEKLY_TARGET, this._dailyPrepWeeklyStep + 1);
            this._dailyPrepWeeklyStampedDate = today;
            stamped = true;
        }
        if (!dayReset && !advanced && !stamped) return false;
        this._save.patch({
            dailyPrepDate: this._dailyPrepDate,
            dailyPrepProgress: [
                this._dailyPrepProgress[0],
                this._dailyPrepProgress[1],
                this._dailyPrepProgress[2],
            ],
            dailyPrepClaimed: [
                this._dailyPrepClaimed[0],
                this._dailyPrepClaimed[1],
                this._dailyPrepClaimed[2],
            ],
            dailyPrepSwappedSlot: this._dailyPrepSwappedSlot,
            dailyPrepWeeklyStep: this._dailyPrepWeeklyStep,
            dailyPrepWeeklyStampedDate: this._dailyPrepWeeklyStampedDate,
        });
        this._saveAndNotify();
        return advanced || stamped;
    }

    /**
     * 领取一条已达标的备料任务奖励：`slot ∈ [0..2]`、已达标且未领 ⇒ 发 20 豆、
     * 置 `claimed[slot]=true`、发 `wallet:changed` 与 `daily_prep:claimed`
     * `{ dateKey, taskId, slot, rewardCoins }`，返回 20；否则返回 `0` 零副作用。
     */
    claimDailyPrepTask(slot: number): number {
        if (!Number.isInteger(slot) || slot < 0 || slot >= DAILY_PREP_TASK_COUNT) return 0;
        const today = this.todayDateKey;
        if (this._dailyPrepDate !== today) return 0;
        const tasks = pickDailyPrepTasks(today, this._dailyPrepSwappedSlot);
        const task = tasks[slot]!;
        if (this._dailyPrepClaimed[slot] === true) return 0;
        if (this._dailyPrepProgress[slot]! < task.target) return 0;
        const reward = task.rewardCoins;
        this._dailyPrepClaimed[slot] = true;
        this._coins += reward;
        this._save.patch({
            coins: this._coins,
            dailyPrepClaimed: [
                this._dailyPrepClaimed[0],
                this._dailyPrepClaimed[1],
                this._dailyPrepClaimed[2],
            ],
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        this._emit('daily_prep:claimed', {
            dateKey: today,
            taskId: task.id,
            slot,
            rewardCoins: reward,
        });
        return reward;
    }

    /**
     * 领取备料周宝箱：`weeklyStep >= 7` ⇒ 发 100 豆、步进归零、`weeklyChestClaims += 1`、
     * 发 `wallet:changed` 与 `daily_prep:weekly_chest` `{ rewardCoins, totalClaims }`，返回 100；
     * 否则返回 `0` 零副作用。
     */
    claimDailyPrepWeeklyChest(): number {
        if (this._dailyPrepWeeklyStep < DAILY_PREP_WEEKLY_TARGET) return 0;
        const reward = DAILY_PREP_WEEKLY_CHEST_COINS;
        this._coins += reward;
        this._dailyPrepWeeklyStep = 0;
        this._weeklyChestClaims += 1;
        this._save.patch({
            coins: this._coins,
            dailyPrepWeeklyStep: this._dailyPrepWeeklyStep,
            weeklyChestClaims: this._weeklyChestClaims,
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        this._emit('daily_prep:weekly_chest', {
            rewardCoins: reward,
            totalClaims: this._weeklyChestClaims,
        });
        return reward;
    }

    /**
     * 看广告换任务（日限 1 次）：当日未换（`swappedSlot === -1`）且该槽未完成未领
     * ⇒ 置 `swappedSlot = slot`、`progress[slot] = 0`、`claimed[slot] = false`、
     * 发 `daily_prep:swapped` `{ dateKey, slot, newTaskId }`，返回 `true`；否则 `false`。
     */
    swapDailyPrepTask(slot: number): boolean {
        if (!Number.isInteger(slot) || slot < 0 || slot >= DAILY_PREP_TASK_COUNT) return false;
        const today = this.todayDateKey;
        let progress: [number, number, number];
        let claimed: [boolean, boolean, boolean];
        let swappedSlot: number;
        if (this._dailyPrepDate !== today) {
            progress = [0, 0, 0];
            claimed = [false, false, false];
            swappedSlot = -1;
        } else {
            progress = [this._dailyPrepProgress[0], this._dailyPrepProgress[1], this._dailyPrepProgress[2]];
            claimed = [this._dailyPrepClaimed[0], this._dailyPrepClaimed[1], this._dailyPrepClaimed[2]];
            swappedSlot = this._dailyPrepSwappedSlot;
        }
        if (swappedSlot !== -1) return false;
        const currentTasks = pickDailyPrepTasks(today, swappedSlot);
        const current = currentTasks[slot]!;
        if (progress[slot]! >= current.target || claimed[slot] === true) return false;
        const newTasks = pickDailyPrepTasks(today, slot);
        const newTask = newTasks[slot]!;
        progress[slot] = 0;
        claimed[slot] = false;
        swappedSlot = slot;
        this._dailyPrepDate = today;
        this._dailyPrepProgress = progress;
        this._dailyPrepClaimed = claimed;
        this._dailyPrepSwappedSlot = swappedSlot;
        this._save.patch({
            dailyPrepDate: this._dailyPrepDate,
            dailyPrepProgress: [progress[0], progress[1], progress[2]],
            dailyPrepClaimed: [claimed[0], claimed[1], claimed[2]],
            dailyPrepSwappedSlot: swappedSlot,
        });
        this._saveAndNotify();
        this._emit('daily_prep:swapped', { dateKey: today, slot, newTaskId: newTask.id });
        return true;
    }

    /** 每日备料单只读视图投影（`P3-C1` 冻结 `DailyPrepViewData`）；跨日只读投影当日空态。 */
    getDailyPrepViewData(canSwapAdUsable: boolean, filter?: DailyPrepUnlockFilter): DailyPrepViewData {
        const today = this.todayDateKey;
        if (this._dailyPrepDate !== today) {
            return buildDailyPrepViewData(
                today,
                ZERO_PREP_PROGRESS,
                ZERO_PREP_CLAIMED,
                -1,
                this._dailyPrepWeeklyStep,
                canSwapAdUsable,
                filter,
            );
        }
        return buildDailyPrepViewData(
            today,
            this._dailyPrepProgress,
            this._dailyPrepClaimed,
            this._dailyPrepSwappedSlot,
            this._dailyPrepWeeklyStep,
            canSwapAdUsable,
            filter,
        );
    }
    // #endregion

    // #region mutation-economy 体力金币变更与众数
    // ───────────────────────────────────────────────────────────── mutation

    /**
     * Advance offline/idle stamina regen from the wall clock (§3.14:
     * `gained = floor(Δt / REGEN)`，钳上限）。Idempotent + allocation-free; safe to
     * call every frame from the shell's `update()`. Only a real integer gain writes.
     */
    refresh(): void {
        const now = this._clock();
        if (this._cur >= STAMINA_MAX) {
            // 满体力：锚点跟随 now（不累积），不写档（clamp 已保证下次装载不会溢出）。
            this._anchor = now;
            return;
        }
        const elapsed = now - this._anchor;
        if (elapsed < STAMINA_REGEN_MIN_MS) return;
        const gained = Math.floor(elapsed / STAMINA_REGEN_MIN_MS);
        this._anchor += gained * STAMINA_REGEN_MIN_MS;
        const next = Math.min(STAMINA_MAX, this._cur + gained);
        if (next === this._cur) return;
        this._cur = next;
        if (this._cur >= STAMINA_MAX) this._anchor = now;
        this._persistStamina();
    }

    /** 扣心（新局开局/重试由 shell 调用）。足额则扣、写档、发事件；不足返回 false。 */
    spendStamina(cost: number): boolean {
        this.refresh();
        if (cost <= 0) return true;
        if (this._cur < cost) return false;
        this._cur -= cost;
        this._persistStamina();
        return true;
    }

    /**
     * 加心（**签到**等其它来源的赠送）：**溢出即弃**（§3.14，cap 已满 ⇒ 该次赠心无效果）。
     *
     * ⚠ **v1.99 修为守卫**：`_cur` 现可因广告加心**突破** `STAMINA_MAX`（如 11/8）⇒ 这里⛔ 不能再
     * 无条件写 `Math.min(MAX, cur + amount)`（那会把 11 心砍回 8 = 反向扣心）。走广告加心请用
     * {@link grantAdHearts}（可突破上限）。
     */
    addStamina(amount: number): void {
        if (amount <= 0) return;
        if (this._cur < STAMINA_MAX) this._cur = Math.min(STAMINA_MAX, this._cur + amount);
        this._anchor = this._clock();
        this._persistStamina();
    }

    /**
     * 激励视频加心（§3.14 **v1.99** 第二 live 位；**取代「回满」**）：一次 `HEART_AD_GAIN` 颗，
     * **⛔ 不钳 `STAMINA_MAX`** —— 上限只约束**自然恢复**，「看广告加心」**允许突破上限**
     * （6/8 ⇒ 11/8，溢出归玩家；旧「溢出即弃」已废）。**满心也可看**（旧「满心即拒」作废）。
     * **锚点不动**（奖励不吃掉已累积的恢复进度）。
     * 唯一拒绝判据 = **日限用尽** ⇒ 零副作用返回 false（调用方据此不扣次、不写档、不拉广告）。
     */
    grantAdHearts(): boolean {
        this.refresh();
        const today = dateKey(this._clock());
        if (this._heartAdDate !== today) {
            this._heartAds = 0;
            this._heartAdDate = today;
        }
        if (this._heartAds >= HEART_AD_DAILY_LIMIT) return false;
        this._heartAds += 1;
        // §3.14 **v1.99**：可突破 `STAMINA_MAX`（上限只限自然恢复）⇒ 不再 `Math.min` 钳制、
        // 不再「满心即拒」。溢出保留给玩家（旧口径「溢出即弃」已废）。
        this._cur = this._cur + HEART_AD_GAIN;
        this._save.patch({
            staminaCur: this._cur,
            staminaAnchorMs: this._anchor,
            heartAdToday: this._heartAds,
            heartAdDate: this._heartAdDate,
        });
        this._saveAndNotify();
        this._emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
        return true;
    }

    /**
     * @deprecated §3.14 v1.80：`回满` 口径已废，加心统一走 {@link grantAdHearts}。
     * 保留仅为测试与他处旧调用不炸，**UI 不得接**（同 `buyHeart()` 的处置）。
     */
    refillStamina(): void {
        this._cur = STAMINA_MAX;
        this._anchor = this._clock();
        this._persistStamina();
    }

    addCoins(amount: number): void {
        if (amount <= 0) return;
        this._coins += amount;
        this._persistWallet();
    }

    /**
     * `[WXG-T-1351]` 新手体力护航：普通关 `levelIndex < 3`（L01–L03）返 `false`（免扣体力），
     * 其余返回 `true`。纯判定、零副作用。
     */
    shouldChargeStartStamina(levelIndex: number): boolean {
        return levelIndex >= 3;
    }

    /**
     * `[WXG-T-1351]` A00 学徒茶歇：仅当 `inArc0 && !teaBreakGranted && stamina <= 5` 时
     * 一次性赠 **+2 心**（允许软溢出至 `STAMINA_CUR_CEIL`，不吞恢复锚点），置
     * `teaBreakGranted = true` 落盘并发 `stamina:changed`；其余返回 `false` 零副作用。
     */
    tryGrantApprenticeTeaBreak(inArc0: boolean): boolean {
        // 先结算离线自然恢复：离线期间已回满 >5 时不得误耗一次性茶歇并倒写覆盖。
        this.refresh();
        if (!inArc0 || this._teaBreakGranted || this._cur > 5) return false;
        const ceil = STAMINA_MAX + HEART_AD_DAILY_LIMIT * HEART_AD_GAIN;
        this._cur = Math.min(ceil, this._cur + 2);
        this._teaBreakGranted = true;
        this._save.patch({
            staminaCur: this._cur,
            staminaAnchorMs: this._anchor,
            teaBreakGranted: true,
        });
        this._saveAndNotify();
        this._emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
        return true;
    }

    // ───────────────────────────── progressive meta mirrors (WXG-T-1360)

    /** `[WXG-T-1360]` 已落档学徒阶位（`undefined` = 尚未结算过）。 */
    get apprenticeRank(): ApprenticeRank | undefined {
        return this._apprenticeRank;
    }

    /** `[WXG-T-1360]` 落档学徒阶位（非法值忽略；同值零写档）。 */
    setApprenticeRank(rank: ApprenticeRank): void {
        if (rank !== 0 && rank !== 1 && rank !== 2 && rank !== 3 && rank !== 4) return;
        if (this._apprenticeRank === rank) return;
        this._apprenticeRank = rank;
        this._save.patch({ apprenticeRank: rank });
        this._saveAndNotify();
    }

    /** `[WXG-T-1360]` 局内首次引导已见位掩码（真源 = `BeadsMeta.seenGuideMask`）。 */
    get seenGuideMask(): number {
        return this._seenGuideMask;
    }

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
    get seenNoticeMask(): number {
        return this._seenNoticeMask;
    }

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
     * 结算按星发豆（§3.14 v1.81「通关首通」获取源落码；用户 2026-10-26 拍板）。
     *
     * 三档口径（每档当场可测）：
     * - **首通/升星**（`prevStars` = 写星**之前**该关的历史最高星，由调用方在 `Math.max` 前取）⇒
     *   **每档各发一次、累计发放**（用户 2026-10-26：「每个星级首通的奖励只会发放一次」）：
     *   直接 3★ 首通 = ★☆☆ 20 + ★★☆ 30 + ★★★ 40 = **90**（Boss 40+60+80 = 180），
     *   而「先 1★ 再升 3★」= 20 + 70 = 90 —— 两条路径**总额相同**，⛔ 不存在「第一次手生就永久少拿」；
     * - **复刷未超日上限** ⇒ 普通 {@link CLEAR_COIN_REPLAY_NORMAL} / Boss {@link CLEAR_COIN_REPLAY_BOSS}；
     * - **复刷已超上限** ⇒ 降为 1 / 2（⛔ **不清零**，用户拍板「柔和，非硬顶」），且 `reason` 必须写明已达上限。
     *
     * ⛔ 首通腿**不计入**日上限（上限只约束复刷）；跨天归零与签到同口径（{@link dateKey}）。
     */
    grantClearCoins(stars: number, isBoss: boolean, prevStars: number, arcIndex?: number): ClearCoinGrant {
        const star = Math.max(1, Math.min(STAR_MAX, Math.floor(stars)));
        const prev = Math.max(0, Math.min(STAR_MAX, Math.floor(prevStars)));
        // 首通腿：**每档各发一次**（用户 2026-10-26）⇒ 直接 3★ 首通 = ★☆☆+★★☆+★★★ 三档一起发。
        // 已到过的档不再发；没到过的档逐档补 ⇒ 「1★ 首通、之后 3★」与「直接 3★」总额相同（都是累计 90）。
        // `[WXG-T-1351]` 前 3 章梯次首通豆：按 `arcIndex` 取 `firstClearCoinTable`（A03+ / 未传回退正篇表）。
        if (star > prev) {
            const table = firstClearCoinTable(arcIndex, isBoss);
            const cum = (n: number): number => {
                let sum = 0;
                for (let i = 0; i < n; i += 1) sum += table[i] ?? 0;
                return sum;
            };
            const coins = cum(star) - cum(prev);
            if (coins > 0) {
                this._coins += coins;
                this._persistWallet();
            }
            const solid = (n: number): string => '★'.repeat(n) + '☆'.repeat(STAR_MAX - n);
            const lower = prev === 0 ? star - 1 : star - prev;
            const reason = prev === 0
                ? `首通 ${solid(star)} 奖励${lower > 0 ? `（含 ${lower} 档低星）` : ''}`
                : `${solid(prev)} → ${solid(star)} 补发 ${lower} 档`;
            return { coins, reason, capped: false };
        }
        const today = dateKey(this._clock());
        if (this._replayDate !== today) {
            this._replayCoins = 0;
            this._replayDate = today;
        }
        const capped = this._replayCoins >= CLEAR_COIN_REPLAY_DAILY_CAP;
        const coins = capped
            ? (isBoss ? CLEAR_COIN_REPLAY_CAPPED_BOSS : CLEAR_COIN_REPLAY_CAPPED_NORMAL)
            : (isBoss ? CLEAR_COIN_REPLAY_BOSS : CLEAR_COIN_REPLAY_NORMAL);
        // 超限后不再累加（当日读数封在 cap，⛔ 不让「48/45」这种自相矛盾的数字上屏）。
        if (!capped) this._replayCoins += coins;
        this._coins += coins;
        this._persistClearCoins();
        const reason = capped
            ? `今日复刷奖励已达 ${CLEAR_COIN_REPLAY_DAILY_CAP}，仅发安慰奖`
            : `复刷奖励（今日 ${Math.min(this._replayCoins, CLEAR_COIN_REPLAY_DAILY_CAP)}/${CLEAR_COIN_REPLAY_DAILY_CAP}）`;
        return { coins, reason, capped };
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

    // #region shop-purchases 购买与签到兑换
    /**
     * 买断皮肤（§3.7 v1.83「外观 = 金币买断」；提案 §11-3 判据）。
     *
     * 三种结果（全部当场可测）：
     * - 已拥有 ⇒ **true 且零扣款**（幂等：反复点同一枚不重复扣，§11-3）；
     * - 价目未在册（新肤忘加 `SKIN_PRICES_COINS`）⇒ **false**，⛔ 不是 0 价白送；
     * - 余额不足 ⇒ **false 且零扣款零入档**。
     *
     * 成功：扣款 + 入档 **同一次 patch** 写入（原子，不出现「钱扣了皮肤没到手」的中间态）。
     */
    buySkin(id: string, useDiscountTicket = false): boolean {
        if (this._ownedSkins.has(id)) return true;
        const price = this.skinPrice(id);
        if (price === null) return false;
        const consumeTicket = useDiscountTicket && this._stampDiscountTickets > 0;
        const netPrice = discountedCosmeticPrice(price, consumeTicket);
        if (this._coins < netPrice) return false;
        this._coins -= netPrice;
        this._ownedSkins.add(id);
        if (consumeTicket) {
            this._stampDiscountTickets -= 1;
            this._save.patch({
                coins: this._coins,
                ownedSkinIds: Array.from(this._ownedSkins),
                stampDiscountTickets: this._stampDiscountTickets,
            });
        } else {
            this._save.patch({ coins: this._coins, ownedSkinIds: Array.from(this._ownedSkins) });
        }
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        return true;
    }

    /**
     * grandfather（提案 §4.3）：改判前「皮肤免费循环」时代已选中的皮肤计入已拥有 ⇒
     * ⛔ 不补扣、⛔ 不降级、⛔ 不强制换回默认肤。幂等（已在集合内 ⇒ 零写档）。
     *
     * 调用方只应在启动时传 `settings.skinId`（存档层已保证它要么已注册、要么已回落默认肤）。
     */
    ensureSkinOwnership(id: string): void {
        if (id === '' || this._ownedSkins.has(id)) return;
        this._ownedSkins.add(id);
        this._save.patch({ ownedSkinIds: Array.from(this._ownedSkins) });
        this._saveAndNotify();
    }

    /** 买断珠面风格（与 {@link buySkin} 同口径：原子扣款 + 入档；可选 9 折券）。 */
    buyBeadStyle(id: string, useDiscountTicket = false): boolean {
        if (this._ownedBeadStyles.has(id)) return true;
        const price = this.beadStylePrice(id);
        if (price === null) return false;
        const consumeTicket = useDiscountTicket && this._stampDiscountTickets > 0;
        const netPrice = discountedCosmeticPrice(price, consumeTicket);
        if (this._coins < netPrice) return false;
        this._coins -= netPrice;
        this._ownedBeadStyles.add(id);
        if (consumeTicket) {
            this._stampDiscountTickets -= 1;
            this._save.patch({
                coins: this._coins,
                ownedBeadStyleIds: Array.from(this._ownedBeadStyles),
                stampDiscountTickets: this._stampDiscountTickets,
            });
        } else {
            this._save.patch({ coins: this._coins, ownedBeadStyleIds: Array.from(this._ownedBeadStyles) });
        }
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        return true;
    }

    /** 启动期 grandfather 已选中的珠面风格。 */
    ensureBeadStyleOwnership(id: string): void {
        if (id === '' || this._ownedBeadStyles.has(id)) return;
        this._ownedBeadStyles.add(id);
        this._save.patch({ ownedBeadStyleIds: Array.from(this._ownedBeadStyles) });
        this._saveAndNotify();
    }

    /**
     * `[WXG-T-1357]` 买断光效主题（与 {@link buySkin} 同口径）：已拥有 ⇒ true 零写盘；
     * 价目未在册 ⇒ false；余额不足 ⇒ false 零扣豆零扣券；成功扣豆（可选扣 1 张 9 折券）
     * + 入拥有集 **同一次 patch** 原子写入。
     */
    buyVfxTheme(id: string, useDiscountTicket = false): boolean {
        if (this._ownedVfxThemes.has(id)) return true;
        const price = this.vfxThemePrice(id);
        if (price === null) return false;
        const consumeTicket = useDiscountTicket && this._stampDiscountTickets > 0;
        const netPrice = discountedCosmeticPrice(price, consumeTicket);
        if (this._coins < netPrice) return false;
        this._coins -= netPrice;
        this._ownedVfxThemes.add(id);
        if (consumeTicket) {
            this._stampDiscountTickets -= 1;
            this._save.patch({
                coins: this._coins,
                ownedVfxThemeIds: Array.from(this._ownedVfxThemes),
                stampDiscountTickets: this._stampDiscountTickets,
            });
        } else {
            this._save.patch({ coins: this._coins, ownedVfxThemeIds: Array.from(this._ownedVfxThemes) });
        }
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        return true;
    }

    /** `[WXG-T-1357]` 启动期 grandfather 已选中的光效主题（空串 / 已拥有零写盘）。 */
    ensureVfxThemeOwnership(id: string): void {
        if (id === '' || this._ownedVfxThemes.has(id)) return;
        this._ownedVfxThemes.add(id);
        this._save.patch({ ownedVfxThemeIds: Array.from(this._ownedVfxThemes) });
        this._saveAndNotify();
    }

    /**
     * `[WXG-T-1357]` S12 良工 9 折券发放（幂等）：累计解锁印章 ≥ `STAMP_CRAFTSMAN_THRESHOLD (8)`
     * 且 `stampCraftsmanTierGranted` 未置位 ⇒ 置位 + 余额 +1（钐 `STAMP_DISCOUNT_TICKET_MAX`）
     * 同一次 patch 原子写盘并返回 `true`；否则零写盘返回 `false`。
     * 启动期与 `onMetaApplied` 后各补评一次，兼容老档已 ≥8 章。
     */
    ensureCraftsmanDiscountTicket(): boolean {
        if (this._stampCraftsmanTierGranted || this._unlockedStamps.size < STAMP_CRAFTSMAN_THRESHOLD) {
            return false;
        }
        this._stampCraftsmanTierGranted = true;
        this._stampDiscountTickets = Math.min(STAMP_DISCOUNT_TICKET_MAX, this._stampDiscountTickets + 1);
        this._save.patch({
            stampCraftsmanTierGranted: true,
            stampDiscountTickets: this._stampDiscountTickets,
        });
        this._saveAndNotify();
        return true;
    }

    /**
     * 领取今日签到（循环制）。已领 → null；否则发币（+ 第 3/5 天各 1 心，溢出即弃），
     * 推进 `claims`、记 `signinLastDate`，发 `signin:claimed`。返回当格奖励。
     */
    claimSignin(): SigninReward | null {
        const today = dateKey(this._clock());
        if (this._lastDate === today) return null;
        const day = this.signinDay;
        const reward = SIGNIN_REWARDS[day]!;
        this._claims += 1;
        this._lastDate = today;
        this._save.patch({ signinClaims: this._claims, signinLastDate: this._lastDate });
        this.addCoins(reward.coins); // 写档 + wallet:changed
        if (reward.hearts > 0) this.addStamina(reward.hearts); // 写档 + stamina:changed
        this._saveAndNotify();
        this._emit('signin:claimed', { day, coins: reward.coins, hearts: reward.hearts });
        return reward;
    }

    /**
     * 买心（钱包 A 包阶梯价）。满心或余额不足 → false；否则扣币加心、推进当日计数。
     *
     * @deprecated §3.14 v1.80（WXG-T-351）：豆子买心**下线**（改纯广告加心），加心统一走
     * {@link grantAdHearts}。保留为**内部 API**：仅单测与他处旧调用不炸，**UI 不得接**
     * （同 {@link refillStamina} 的处置；阶梯价 `HEART_PRICE_LADDER` 保留不删）。
     */
    buyHeart(): boolean {
        const now = this._clock();
        const today = dateKey(now);
        if (this._heartDate !== today) {
            this._heartBuys = 0;
            this._heartDate = today;
        }
        this.refresh();
        if (this._cur >= STAMINA_MAX) return false;
        const price = HEART_PRICE_LADDER[Math.min(this._heartBuys, HEART_PRICE_LADDER.length - 1)]!;
        if (this._coins < price) return false;
        this._coins -= price;
        this._heartBuys += 1;
        this._cur += 1; // 上面已保证 < MAX ⇒ 不溢出
        this._save.patch({
            coins: this._coins,
            heartBuysToday: this._heartBuys,
            heartBuysDate: this._heartDate,
            staminaCur: this._cur,
            staminaAnchorMs: this._anchor,
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
        this._emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
        return true;
    }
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

    private _persistStamina(): void {
        this._save.patch({ staminaCur: this._cur, staminaAnchorMs: this._anchor });
        this._saveAndNotify();
        this._emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
    }

    private _persistWallet(): void {
        this._save.patch({ coins: this._coins });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
    }

    /** 复刷腿的写档（多带两枚日计次字段；`spendCoins` 仍走 {@link _persistWallet}）。 */
    private _persistClearCoins(): void {
        this._save.patch({
            coins: this._coins,
            replayCoinsToday: this._replayCoins,
            replayCoinsDate: this._replayDate,
        });
        this._saveAndNotify();
        this._emit('wallet:changed', { coins: this._coins });
    }
}
// #endregion

// #region shop-cat-fsm 店猫状态机
// ────────────────────────── [WXG-T-1332 · P3-C2] 镇店三花猫「咪豆」纯逻辑 FSM

/** 咪豆所在场景阶段（`'play'` / `'pause'` 时挂起，`project()` 恒 `visible: false`）。 */
export type ShopCatScenePhase = 'menu' | 'play' | 'pause';

export interface ShopCatControllerOptions {
    /** 确定性随机源（训练/测试用 `() => createRng(seed).next()`；禁用 `Math.random()`）。 */
    readonly rng: () => number;
    /** 非 `wait_door` 时的初始姿态（缺省 `'sunbathe'`）。 */
    readonly initialPose?: ShopCatPose;
    /** 离线时长（小时）；冷启动仅判一次，`>= SHOP_CAT_WAIT_DOOR_HOURS` ⇒ 首态 `'wait_door'`。 */
    readonly offlineHours?: number;
}

interface MutableShopCatView {
    visible: boolean;
    pose: ShopCatPose;
    frameIndex: number;
    accessoryId: string | null;
    bubbleText: string | null;
    canPetRewardToday: boolean;
    styleSet?: ShopCatStyleSet;
}

/**
 * `[WXG-T-1332]` 咪豆纯逻辑 FSM（引擎无关；确定性 `rng` 注入；对局零节点挂起；热路径零分配）。
 *
 * 状态规则（spec §3.3）：
 * - 冷启动 `offlineHours >= 24` ⇒ `'wait_door'`（仅由 `onPet` 触醒），否则 `initialPose ?? 'sunbathe'`；
 * - `tick` 仅 `scenePhase === 'menu'` 且 `dtSec > 0` 推进：事件态到期回 `'sunbathe'`、
 *   气泡倒计时到期置 `null`、闲置计时（`idleSec ∈ [5, 10]`）到期从 `SHOP_CAT_PRIMARY_POSES`
 *   确定性切至**不同**姿态；
 * - 每会话气泡 ≤ `SHOP_CAT_MAX_BUBBLES_PER_SESSION` 次且文案 ≤ 12 字；
 * - `project(meta)` 就地覆写实例内预分配缓冲槽并返回同一只读引用。
 */
export class ShopCatController {
    private readonly _rng: () => number;
    private readonly _view: MutableShopCatView;
    private _scenePhase: ShopCatScenePhase = 'menu';
    private _pose: ShopCatPose;
    private _bubblesShown = 0;
    private _bubbleText: string | null = null;
    private _bubbleRemainingSec = 0;
    private _eventRemainingSec = 0;
    private _idleRemainingSec: number;

    constructor(options: ShopCatControllerOptions) {
        this._rng = options.rng;
        const offlineHours = options.offlineHours ?? 0;
        this._pose =
            offlineHours >= SHOP_CAT_WAIT_DOOR_HOURS
                ? 'wait_door'
                : (options.initialPose ?? 'sunbathe');
        this._idleRemainingSec = this._rollIdleSec();
        this._view = {
            visible: true,
            pose: this._pose,
            frameIndex: 0,
            accessoryId: null,
            bubbleText: null,
            canPetRewardToday: true,
        };
    }

    get scenePhase(): ShopCatScenePhase {
        return this._scenePhase;
    }

    get pose(): ShopCatPose {
        return this._pose;
    }

    get bubblesShownThisSession(): number {
        return this._bubblesShown;
    }

    /** 切换场景阶段：`'play'` / `'pause'` 期间 `tick` 不推进且 `project().visible === false`。 */
    setScenePhase(phase: ShopCatScenePhase): void {
        this._scenePhase = phase;
    }

    /** 推进计时（仅菜单态且 `dtSec > 0` 生效；对局/暂停态整体挂起）。 */
    tick(dtSec: number): void {
        if (this._scenePhase !== 'menu') return;
        if (!Number.isFinite(dtSec) || dtSec <= 0) return;

        // 气泡倒计时：到期置 null（会话频控计数不回退）。
        if (this._bubbleText !== null) {
            this._bubbleRemainingSec -= dtSec;
            if (this._bubbleRemainingSec <= 0) {
                this._bubbleText = null;
                this._bubbleRemainingSec = 0;
            }
        }

        // 临时事件态（tilt_inspect / celebrate / pounce_bead）：维持期内不推进闲置轮换。
        if (this._eventRemainingSec > 0) {
            this._eventRemainingSec -= dtSec;
            if (this._eventRemainingSec > 0) return;
            this._eventRemainingSec = 0;
            this._pose = 'sunbathe';
            this._idleRemainingSec = this._rollIdleSec();
            return;
        }

        // 门口等你：仅由摸猫唤醒，不参与闲置轮换。
        if (this._pose === 'wait_door') return;

        // 闲置轮换：到期确定性切至不同姿态，并重抽下一次间隔。
        this._idleRemainingSec -= dtSec;
        if (this._idleRemainingSec > 0) return;
        this._pose = this._pickNextIdlePose();
        this._idleRemainingSec = this._rollIdleSec();
    }

    /**
     * 摸猫：`'wait_door'` 被摸醒转 `'sunbathe'`，其余转 `'pounce_bead'`（事件态维持 `SHOP_CAT_EVENT_HOLD_SEC`）；
     * 若本会话气泡次数未达上限，冒 1 次气泡（`rewardedCoins > 0` 优先 `petReward`，否则 `waitDoor` / `petGreeting`）。
     * 本会话此后不再冒任何气泡。
     */
    onPet(rewardedCoins: number): void {
        const wasWaitDoor = this._pose === 'wait_door';
        if (wasWaitDoor) {
            this._pose = 'sunbathe';
            this._eventRemainingSec = 0;
        } else {
            this._pose = 'pounce_bead';
            this._eventRemainingSec = SHOP_CAT_EVENT_HOLD_SEC;
        }
        if (this._bubblesShown < SHOP_CAT_MAX_BUBBLES_PER_SESSION) {
            this._bubbleText =
                rewardedCoins > 0
                    ? SHOP_CAT_BUBBLES.petReward
                    : wasWaitDoor
                        ? SHOP_CAT_BUBBLES.waitDoor
                        : SHOP_CAT_BUBBLES.petGreeting;
            this._bubbleRemainingSec = SHOP_CAT_EVENT_HOLD_SEC;
            this._bubblesShown += 1;
        }
    }

    /** 外部事件通知：`'new-work'` ⇒ `'tilt_inspect'`，`'celebrate'` ⇒ `'celebrate'`，均维持 `SHOP_CAT_EVENT_HOLD_SEC`。 */
    notifyEvent(kind: 'new-work' | 'celebrate'): void {
        this._pose = kind === 'new-work' ? 'tilt_inspect' : 'celebrate';
        this._eventRemainingSec = SHOP_CAT_EVENT_HOLD_SEC;
    }

    /**
     * 投影只读视图（热路径零分配）：就地覆写预分配缓冲槽并直接返回同一引用，
     * 字段严格对齐 `P3-C1` 冻结的 {@link ShopCatViewData}。
     */
    project(meta: { readonly canPetRewardToday: boolean; readonly accessoryId: string | null; readonly styleSet?: ShopCatStyleSet }): ShopCatViewData {
        const v = this._view;
        v.visible = this._scenePhase === 'menu';
        v.pose = this._pose;
        v.frameIndex = 0;
        v.accessoryId = meta.accessoryId;
        v.bubbleText = this._bubbleText;
        v.canPetRewardToday = meta.canPetRewardToday;
        v.styleSet = meta.styleSet;
        return v;
    }

    /** 取 `[0, 1)` 均匀值（脏 rng 输出安全钳制，零分配）。 */
    private _nextUnit(): number {
        const t = this._rng();
        if (!Number.isFinite(t) || t <= 0) return 0;
        if (t >= 1) return 0.999999999;
        return t;
    }

    private _rollIdleSec(): number {
        return SHOP_CAT_IDLE_MIN_SEC + this._nextUnit() * (SHOP_CAT_IDLE_MAX_SEC - SHOP_CAT_IDLE_MIN_SEC);
    }

    /** 从 `SHOP_CAT_PRIMARY_POSES` 确定性选取一个与当前姿态不同的下一姿态（零分配）。 */
    private _pickNextIdlePose(): ShopCatPose {
        const poses: readonly ShopCatPose[] = SHOP_CAT_PRIMARY_POSES;
        const n = poses.length;
        const r = this._nextUnit();
        const curIdx = poses.indexOf(this._pose);
        if (curIdx < 0) {
            const idx = Math.floor(r * n);
            return poses[Math.min(n - 1, idx)]!;
        }
        const slice = n - 1;
        let offset = Math.floor(r * slice);
        if (offset >= slice) offset = slice - 1;
        const idx = offset >= curIdx ? offset + 1 : offset;
        return poses[idx]!;
    }
}
// #endregion
