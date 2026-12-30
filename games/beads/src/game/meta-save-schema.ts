/**
 * Persisted Beads meta document — out-of-run economy sidecar（WXG-T-164；真源 systems-index §3.14）。
 * 独立于 run 档（`wxgame.beads.save.v1`）；字段**扁平**以复用 SaveManager 浅合并默认值。
 * 判例：① 降级不抛错（逐字段钳位/回落）；② 只存持久经济，⛔ 不存局中态。
 */

import type { SaveDocument } from '@wxgame/framework';
import { CRAFT_STAMPS, DAILY_PREP_WEEKLY_TARGET } from '../config/tuning/daily-challenge.js';
import { ALL_POWERUP_TYPES, normalizePowerupLoadout, type AllPowerupType, type PowerupLevel } from '../config/tuning/gameplay-powerups.js';
import { SETTLE_SCORE_MAX } from '../config/tuning/gameplay-scoring.js';
import { ASSIST_AD_DAILY_LIMIT, CLEAR_DOUBLE_AD_DAILY_LIMIT, MATERIAL_TRIAL_AD_DAILY_LIMIT } from '../config/tuning/gameplay-timer.js';
import { HEART_AD_DAILY_LIMIT, HEART_AD_GAIN, STAMINA_MAX } from '../config/tuning/menu-meta.js';
import { SHOP_CAT_DEFAULT_STYLE_SET, SHOP_CAT_STYLE_SETS, STAMP_DISCOUNT_TICKET_MAX, type ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';

import {
    defaultPowerupInventory,
    normalizePowerupInventory,
    type PowerupInventory,
    type PowerupWeeklyGrantEntry,
} from '../systems/powerup-inventory.js';
import { defaultPowerupLevels, normalizePowerupLevels, type PowerupLevels } from '../systems/powerup-upgrade.js';
import { normalizeFlowAuraState } from '../systems/flow-aura.js';
import { DEFAULT_FREE_BEAD_STYLE_IDS } from '../config/bead-styles/registry.js';
import { DEFAULT_SKIN_ID } from '../config/skins/registry.js';
import { DEFAULT_VFX_THEME_ID, isRegisteredVfxThemeId } from '../config/vfx-themes.js';

/**
 * 体力可持久化上界（§3.14 **v1.99** 派生式，⛔ 不进 §3 冻结表）：自然恢复永不超过
 * `STAMINA_MAX`，广告加心每日至多 `HEART_AD_DAILY_LIMIT × HEART_AD_GAIN` ⇒ 玩家**合法可达**
 * 的绝对上限 = 二者之和（8 + 5×5 = 33）。旧口径恒钳 `STAMINA_MAX`，v1.99 起会把溢出没收。
 */
const STAMINA_CUR_CEIL = STAMINA_MAX + HEART_AD_DAILY_LIMIT * HEART_AD_GAIN;

export interface BeadsMeta extends SaveDocument {
    version: 3;
    /**
     * 当前体力（心），钳 `[0, STAMINA_MAX + HEART_AD_DAILY_LIMIT × HEART_AD_GAIN]`。
     * §3.14 **v1.99**：广告加心可**突破** `STAMINA_MAX`（上限只限自然恢复）⇒ 上界不再
     * 是 `STAMINA_MAX`，否则溢出会在重启装载时被静默没收。
     */
    staminaCur: number;
    /**
     * 体力恢复锚点（wallClock ms）：当前「未满一档」的计时起点。离线恢复
     * `gained = floor((now − anchor) / STAMINA_REGEN_MIN_MS)`，登录后钳上限（§3.14）。
     * `0` = 尚未初始化（首次 refresh 时由 clock 落定）。
     */
    staminaAnchorMs: number;
    /** 签到币余额（≥0 整数）。获取仅签到 / 通关首通（v1.91 删周榜结算：现无排行榜）；消耗 = 皮肤买断 / 道具超限 / 头像框（后两者见 §3.14）。 */
    coins: number;
    /** 累计签到次数（循环制 MF5：当日格 = `signinClaims % 7`，断签不清零）。 */
    signinClaims: number;
    /** 最近一次签到日期键（`YYYY-M-D` 本地），防同日二领；`''` = 从未签到。 */
    signinLastDate: string;
    /** 当日已购心次数（阶梯价索引；跨天由 `heartBuysDate` 归零）。 */
    heartBuysToday: number;
    /** `heartBuysToday` 所属日期键；与今日不同则计数归零。 */
    heartBuysDate: string;
    /** 当日已看「广告加心」次数（§3.14 v1.80 日限 `HEART_AD_DAILY_LIMIT`）。 */
    heartAdToday: number;
    /** `heartAdToday` 所属日期键；与今日不同则计数归零。 */
    heartAdDate: string;
    /**
     * 当日**复刷发豆**累计（§3.14 v1.81 日上限 `CLEAR_COIN_REPLAY_DAILY_CAP`）。
     * 只累加复刷腿（⛔ 不含首通与签到）；跨天由 `replayCoinsDate` 归零。
     */
    replayCoinsToday: number;
    /** `replayCoinsToday` 所属日期键（`YYYY-M-D` 本地，与签到同口径 dateKey）。 */
    replayCoinsDate: string;
    /**
     * 已买断（或初始拥有）的皮肤 id（§3.7 v1.83 「外观 = 金币买断」；价目 = `SKIN_PRICES_COINS`）。
     *
     * **落档事实而非派生量**（提案 §4.3）：只在「购买成功」与「载入 grandfather」两处增长，
     * ⛔ 不随星数/金币/关表长度漂（旧模型下「解锁」是星数派生量，扩关会被动退回未拥有；买断制天然免疫）。
     * 初值 = `[DEFAULT_SKIN_ID]`，且 normalize **强制默认肤恒在**（⛔ 不回收）。
     */
    ownedSkinIds: string[];
    /**
     * 已买断（或初始拥有）的珠面风格 id（价目 = `BEAD_STYLE_PRICES_COINS`）。
     * 初值 = `[DEFAULT_BEAD_STYLE_ID]`，且 normalize 强制默认珠面恒在。
     */
    ownedBeadStyleIds: string[];
    /**
     * `[WXG-T-419/§3.6 v1.95]` 三件道具账号级永久免费是否已用尽（`true` 永不恢复；引导演示不消耗）；
     * v1→v2 冻结要求升版 + `migrations[1]` 同批注册；老档缺失一律降级 `false`（偏向玩家）。
     */
    powerupFreeUsedWindow: boolean;
    powerupFreeUsedRandom: boolean;
    powerupFreeUsedTray: boolean;
    /**
     * `[WXG-T-1190]` 最近一次每日挑战首通的本地日期键（`YYYY-M-D`）；`''` = 从未参与。
     * 同日复刷不重发豆、不重记账（§3.2 发豆规则）。
     */
    dailyClearedDate: string;
    /** 当前 7 日连胜天数（断签清零；`dailyClearedDate === ''` 时恒 0）。 */
    dailyStreak: number;
    /** 当日最高品质分（钳 `[0, SETTLE_SCORE_MAX]`；跨日由首通重置）。 */
    dailyBestScore: number;
    /**
     * `[WXG-T-1191]` 当日已看「过关 2× 领豆」激励视频次数（§3.11 v2.16 日限
     * `CLEAR_DOUBLE_AD_DAILY_LIMIT`；跨日由 `doubleCoinAdDate` 归零）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**：老档缺省由 `normalizeBeadsMeta` 回落 `0`。
     */
    doubleCoinAdToday: number;
    /** `doubleCoinAdToday` 所属日期键（`YYYY-M-D` 本地）；`''` = 从未参与。 */
    doubleCoinAdDate: string;
    /** `[WXG-T-1191]` 当日已看「高阶材质单局试用」激励视频次数（日限 `MATERIAL_TRIAL_AD_DAILY_LIMIT`）。 */
    materialTrialAdToday: number;
    /** `materialTrialAdToday` 所属日期键。 */
    materialTrialAdDate: string;
    /**
     * `[WXG-T-1248]` 当日已看「暂停页托管启动」激励视频次数（日限 `ASSIST_AD_DAILY_LIMIT`）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**：老档缺省由 `normalizeBeadsMeta` 回落 `0`。
     */
    assistAdToday: number;
    /** `assistAdDate` 所属日期键（`YYYY-M-D` 本地）；`''` = 从未参与。 */
    assistAdDate: string;
    /**
     * `[WXG-T-1265]` 玩家昵称（`wechat.msgSecCheck` 校验后落库的干净值）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**：老档缺省由 `normalizeBeadsMeta` 回落 `''`。
     */
    nickname: string;
    /**
     * `[WXG-T-1231]` 已达成匠人订单的关卡 uid 集（D-5：**只记徽记，⛔ 零发豆 / 零道具**）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**：老档缺省由 `normalizeBeadsMeta` 回落 `[]`；
     * CRDT 云合并走 `unionStringLists` 单调并集（`cloud-sync.ts`，跨设备永不丢失）。
     */
    artisanOrderUids: string[];
    /**
     * `[WXG-T-1332]` 最近一次每日首摸领 5 豆的本地日期键（`YYYY-M-D`）；`''` = 从未摸过。
     * 扁平追加、**不升 `META_SAVE_VERSION`**：老档缺省由 `normalizeBeadsMeta` 回落 `''`。
     */
    catPetRewardDate: string;
    /**
     * `[WXG-T-1332]` 累计每日首摸天数（≥0 整数，独立校验不因跨日清空）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**：老档缺省回落 `0`。
     */
    catPetTotalDays: number;
    /**
     * `[WXG-T-1332]` 镇店三花猫「咪豆」外观双套档（`'style2' | 'style5'`，默认出厂 `'style2'`；
     * 非法值降级回 `'style2'`）。扁平追加、**不升 `META_SAVE_VERSION`**。
     */
    catStyleSet: ShopCatStyleSet;
    /**
     * `[WXG-T-1332]` 咪豆配饰 id（默认 `null`；非字符串或空串降级 `null`，合法值裁剪至 ≤32 字符）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**。
     */
    catAccessoryId: string | null;
    /**
     * `[WXG-T-1333]` 已解锁的手艺印章 id（默认 `[]`，仅收在册 16 枚 id 去重保序）。
     * 扁平追加、**不升 `META_SAVE_VERSION`**。
     */
    unlockedStampIds: string[];
    /** `[WXG-T-1333]` 未读新印章 id（默认 `[]`，仅收 `unlockedStampIds` 子集）。 */
    unreadStampIds: string[];
    /** `[WXG-T-1333]` 累计领取备料周宝箱次数（默认 `0`，≥0 整数）。 */
    weeklyChestClaims: number;
    /** `[WXG-T-1333]` 备料单当前日期键（`YYYY-M-D` 本地）；`''` = 尚未推进。 */
    dailyPrepDate: string;
    /** `[WXG-T-1333]` 备料单当日三槽进度（默认 `[0,0,0]`，每槽 ≥0 整数）。 */
    dailyPrepProgress: [number, number, number];
    /** `[WXG-T-1333]` 备料单当日三槽领取态（默认 `[false,false,false]`）。 */
    dailyPrepClaimed: [boolean, boolean, boolean];
    /** `[WXG-T-1333]` 备料单当日已换任务槽（默认 `-1`，仅认 `-1 | 0 | 1 | 2`）。 */
    dailyPrepSwappedSlot: number;
    /** `[WXG-T-1333]` 备料周宝箱步进（默认 `0`，钳 `[0, 7]`，断签不清零）。 */
    dailyPrepWeeklyStep: number;
    /** `[WXG-T-1333]` 本日已计周宝箱步进的日期键（防同日重复步进）；`''` = 未计。 */
    dailyPrepWeeklyStampedDate: string;
    /**
     * `[WXG-T-1351]` 学徒阶位落档（`0..4`；老档缺省 `undefined`，运行态由
     * `resolveApprenticeRank` 派生且单调不降阶）。扁平追加、**不升 `META_SAVE_VERSION`**。
     */
    apprenticeRank?: 0 | 1 | 2 | 3 | 4;
    /** `[WXG-T-1351]` A00 学徒茶歇是否已发（一次性 +2 心；缺省 `false`）。 */
    teaBreakGranted?: boolean;
    /** `[WXG-T-1351]` 局内引导轻气泡已看位掩码（非负整数，缺省 `0`）。 */
    seenGuideMask?: number;
    /** `[WXG-T-1351]` 回厅单槽通知已看位掩码（非负整数，缺省 `0`）。 */
    seenNoticeMask?: number;
    /** `[WXG-T-1351]` 道具首赠已领位掩码（非负整数，缺省 `0`）。 */
    firstGiftMask?: number;
    /**
     * `[WXG-T-1356]` 道具库存（§3.6 **v2.37**，每型持有件数）。扁平追加、
     * **不升 `META_SAVE_VERSION`**：老档缺省由 `normalizeBeadsMeta` 回落全 0 库存，
     * 首次 `MetaState.migrateLegacyPowerupFreeOnce` 把老三件未耗的永久免费额度
     * 迁移成各 1 件（一次性门 = {@link BeadsMeta.powerupInventoryMigrated}）。
     */
    powerupInventory?: Partial<Record<AllPowerupType, number>>;
    /**
     * `[WXG-T-1356]` 7 日滚动投放账目（周预算门输入）；窗外条目由读侧
     * `pruneWeeklyGrants` 丢弃。CRDT 合并按条目去重 + 裁窗（`cloud-sync.ts`）。
     */
    powerupWeeklyGrants?: PowerupWeeklyGrantEntry[];
    /** `[WXG-T-1356]` 里程碑首赠已领位掩码（bit = 礼档；按位 `|` 只增，Soft Cap 源防重）。 */
    powerupMilestoneGiftMask?: number;
    /** `[WXG-T-1356]` 老档免费额度一次性迁移门（`true` 后永不重跑；CRDT 布尔 `||`）。 */
    powerupInventoryMigrated?: boolean;
    /** `[WXG-T-1357]` 已拥有光效主题 id（仅注册值、去重保序，强制含默认并居首；CRDT 并集）。 */
    ownedVfxThemeIds?: string[];
    /** `[WXG-T-1357]` S12 良工 9 折券余额（钳 `[0, STAMP_DISCOUNT_TICKET_MAX]`；CRDT LWW）。 */
    stampDiscountTickets?: number;
    /** `[WXG-T-1357]` S12 良工阶发券一次性门（幂等；CRDT 布尔 `||`）。 */
    stampCraftsmanTierGranted?: boolean;
    /** `[WXG-T-1358]` 四型道具等级（Lv1–3 升级；扁平追加、不升 `META_SAVE_VERSION`；缺省全 1）。 */
    powerupLevels?: Partial<Record<AllPowerupType, PowerupLevel>>;
    /** `[WXG-T-1358]` 轨道二【灵光心流 A′】：充能 `0 | 1`（满 `2` 自动转 `armed`）。 */
    flowAuraCharge?: number;
    /** `[WXG-T-1358]` 轨道二【灵光心流 A′】：下一普通关待激活。 */
    flowAuraArmed?: boolean;
    /** `[WXG-T-1358]` 灵光毕业赏豆所属日键（`YYYY-MM-DD`，跨日归零）。 */
    flowAuraCoinDate?: string;
    /** `[WXG-T-1358]` 灵光毕业赏豆当日已领（硬顶 `30`）。 */
    flowAuraCoinsToday?: number;
    /** `[WXG-T-1428]` Layer A 强引导 4 布尔（扁平追加、不升版本；老档缺省 false；CRDT `||` 合并）。 */
    trayExpandFirstFreeUsed?: boolean; tutorialTrayExpandDone?: boolean;
    tutorialPowerupDone?: boolean; tutorialHourglassDone?: boolean;
    /** `[2026-12-30 用户拍板 A]` 局内 4 选 3 携带槽（扁平追加、不升版本；老档缺省老三件；CRDT LWW）。 */
    activePowerupSlots?: [AllPowerupType, AllPowerupType, AllPowerupType];
}

/** 昵称最大字符数（`[WXG-T-1265]` spec §3.1；按字符截断，不拆代理对）。 */
export const PLAYER_NICKNAME_MAX_LEN = 16;

/**
 * 昵称清洗（`[WXG-T-1265]` spec §3.1）：非字符串 ⇒ `''`；去除控制字符
 * `[\r\n\t\u0000-\u001f]` 与首尾空白；按**字符数**截断至 ≤ `PLAYER_NICKNAME_MAX_LEN`
 * （`Array.from` 保完整 Unicode / 中文 / emoji，⛔ 不截半个代理对）。
 */
export function sanitizeNickname(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const cleaned = raw.replace(/[\r\n\t\u0000-\u001f]/g, '').trim();
    return Array.from(cleaned).slice(0, PLAYER_NICKNAME_MAX_LEN).join('');
}

/** `[WXG-T-1332]` 咪豆配饰 id 最大字符数（spec §3.2；按字符截断，不拆代理对）。 */
export const CAT_ACCESSORY_ID_MAX_LEN = 32;

/**
 * `[WXG-T-1332]` 咪豆配饰 id 清洗：非字符串 / trim 后为空 ⇒ `null`；
 * 合法值按**字符数**裁剪至 ≤ `CAT_ACCESSORY_ID_MAX_LEN`（`Array.from` 保完整 Unicode）。
 */
export function sanitizeCatAccessoryId(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    return Array.from(trimmed).slice(0, CAT_ACCESSORY_ID_MAX_LEN).join('');
}

/** Meta sidecar storage key（与 run 存档分键）。 */
export const META_SAVE_KEY = 'wxgame.beads.meta.v1';
export const META_SAVE_VERSION = 3;

/**
 * Meta 档迁移链（§3.6 v1.95 冻结：**漏注册 = 整档回落**，最高危）。
 * 单一真源、每级返回 n+1（与 run 档 `BEADS_MIGRATIONS` 同判例形状）。
 * v1→v2：新增三布尔（缺省 `false` = 免费额度未用，偏向玩家；显式补齐 = 自文档，
 * 与 merge-defaults 兜底等价）。
 */
export const META_MIGRATIONS: Readonly<Record<number, (old: Record<string, unknown>) => Record<string, unknown>>> = {
    1: (old) => ({
        ...old,
        powerupFreeUsedWindow: false,
        powerupFreeUsedRandom: false,
        powerupFreeUsedTray: false,
        version: 2,
    }),
    /**
     * v2→v3（`[WXG-T-1190]` 每日挑战）：新增三每日字段（缺省 `'' / 0 / 0` =
     * 从未参与，偏向玩家零污染）。`META_MIGRATIONS[1]` 仍返 `version: 2`（链式逐级）。
     */
    2: (old) => ({
        ...old,
        dailyClearedDate: '',
        dailyStreak: 0,
        dailyBestScore: 0,
        version: 3,
    }),
};

/** 新玩家出厂：体力满、零币、未签到、未购心。 */
export function defaultBeadsMeta(): BeadsMeta {
    return {
        version: META_SAVE_VERSION,
        staminaCur: STAMINA_MAX,
        staminaAnchorMs: 0,
        coins: 0,
        signinClaims: 0,
        signinLastDate: '',
        heartBuysToday: 0,
        heartBuysDate: '',
        heartAdToday: 0,
        heartAdDate: '',
        replayCoinsToday: 0,
        replayCoinsDate: '',
        ownedSkinIds: [DEFAULT_SKIN_ID],
        ownedBeadStyleIds: [...DEFAULT_FREE_BEAD_STYLE_IDS],
        powerupFreeUsedWindow: false,
        powerupFreeUsedRandom: false,
        powerupFreeUsedTray: false,
        dailyClearedDate: '',
        dailyStreak: 0,
        dailyBestScore: 0,
        doubleCoinAdToday: 0,
        doubleCoinAdDate: '',
        materialTrialAdToday: 0,
        materialTrialAdDate: '',
        assistAdToday: 0,
        assistAdDate: '',
        nickname: '',
        artisanOrderUids: [],
        catPetRewardDate: '',
        catPetTotalDays: 0,
        catStyleSet: SHOP_CAT_DEFAULT_STYLE_SET,
        catAccessoryId: null,
        unlockedStampIds: [],
        unreadStampIds: [],
        weeklyChestClaims: 0,
        dailyPrepDate: '',
        dailyPrepProgress: [0, 0, 0],
        dailyPrepClaimed: [false, false, false],
        dailyPrepSwappedSlot: -1,
        dailyPrepWeeklyStep: 0,
        dailyPrepWeeklyStampedDate: '',
        apprenticeRank: undefined,
        teaBreakGranted: false,
        seenGuideMask: 0,
        seenNoticeMask: 0,
        firstGiftMask: 0,
        // `[WXG-T-1356]` 库存 4 字段（v2.37；扁平追加、不升 `META_SAVE_VERSION`）。
        powerupInventory: defaultPowerupInventory(),
        powerupWeeklyGrants: [],
        powerupMilestoneGiftMask: 0,
        powerupInventoryMigrated: false,
        // `[WXG-T-1357]` 光效主题与 S12 良工 9 折券（扁平追加、不升 `META_SAVE_VERSION`）。
        ownedVfxThemeIds: [DEFAULT_VFX_THEME_ID],
        stampDiscountTickets: 0,
        stampCraftsmanTierGranted: false,
        // `[WXG-T-1358]` 2B 道具等级与轨道二【灵光心流 A′】（扁平追加、不升 `META_SAVE_VERSION`）。
        powerupLevels: defaultPowerupLevels(),
        flowAuraCharge: 0,
        flowAuraArmed: false,
        flowAuraCoinDate: '',
        flowAuraCoinsToday: 0,
        trayExpandFirstFreeUsed: false, tutorialTrayExpandDone: false,
        tutorialPowerupDone: false, tutorialHourglassDone: false,
        activePowerupSlots: normalizePowerupLoadout(undefined),
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 非负有限整数，否则 `fallback`（与 save-schema `num` 同判例，另取整）。 */
function int(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.floor(value)
        : fallback;
}

function str(value: unknown, fallback: string): string {
    return typeof value === 'string' ? value : fallback;
}

/** 布尔兜底（非布尔一律 `false` = 「免费额度未用」的安全侧）。 */
function flag(value: unknown): boolean {
    return typeof value === 'boolean' ? value : false;
}

/**
 * `[WXG-T-1231]` 徽记 uid 清洗：非字符串 / trim 后为空 ⇒ 丢弃；按出现序去重保序
 * （老档缺失 / 脏档 `[123, '', '  ', 'L00001', 'L00001']` ⇒ `[]` / `['L00001']`）。
 * 仅在载入时跑（非热路径），⛔ 不得放进 `update` / `buildRenderModel`。
 */
function cleanUidList(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of value) {
        if (typeof v !== 'string') continue;
        const s = v.trim();
        if (s === '' || seen.has(s)) continue;
        seen.add(s);
        out.push(s);
    }
    return out;
}

/**
 * 已拥有皮肤集合：只收非空字符串、去重，并**强制含默认肤**（⛔ 不回收）。
 * 仅在载入时跑（非热路径），⛔ 不得放进 `update` / `buildRenderModel`。
 */
function ownedIds(value: unknown, defaultIds: string | readonly string[]): string[] {
    const list = Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string' && v !== '')
        : [];
    const set = new Set(list);
    if (typeof defaultIds === 'string') {
        set.add(defaultIds);
    } else {
        for (const id of defaultIds) set.add(id);
    }
    return Array.from(set);
}

/**
 * `[WXG-T-1357]` 已拥有光效主题集合：仅收已注册 `VfxThemeId`、按出现序去重保序，
 * 并**强制 `DEFAULT_VFX_THEME_ID` 恒在首位且必在集合**（⛔ 不回收）。
 * 仅在载入时跑（非热路径），⛔ 不得放进 `update` / `buildRenderModel`。
 */
function cleanOwnedVfxThemeIds(value: unknown): string[] {
    const out: string[] = [DEFAULT_VFX_THEME_ID];
    if (!Array.isArray(value)) return out;
    for (const v of value) {
        if (typeof v !== 'string' || !isRegisteredVfxThemeId(v)) continue;
        if (v === DEFAULT_VFX_THEME_ID || out.indexOf(v) >= 0) continue;
        out.push(v);
    }
    return out;
}

/** `[WXG-T-1332]` 咪豆外观双套清洗：仅认 `SHOP_CAT_STYLE_SETS` 枚举值，其余降级默认档。 */
function cleanCatStyleSet(value: unknown): ShopCatStyleSet {
    for (const s of SHOP_CAT_STYLE_SETS) {
        if (value === s) return s;
    }
    return SHOP_CAT_DEFAULT_STYLE_SET;
}

/** `[WXG-T-1333]` 在册 16 枚印章 id 集合（静态单源 `CRAFT_STAMPS`）。 */
const CRAFT_STAMP_IDS: ReadonlySet<string> = new Set(CRAFT_STAMPS.map((s) => s.id));

/** `[WXG-T-1333]` 印章 id 清单清洗：仅收 `allowed` 内字符串、按出现序去重保序。 */
function cleanStampIds(value: unknown, allowed: ReadonlySet<string>): string[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of value) {
        if (typeof v !== 'string' || !allowed.has(v) || seen.has(v)) continue;
        seen.add(v);
        out.push(v);
    }
    return out;
}

/** `[WXG-T-1333]` 三槽进度清洗：非数组/非法项逐槽回落 `0`，负数回落 `0`、小数取整。 */
function cleanProgressTriple(value: unknown): [number, number, number] {
    const arr: unknown[] = Array.isArray(value) ? value : [];
    return [int(arr[0], 0), int(arr[1], 0), int(arr[2], 0)];
}

/** `[WXG-T-1333]` 三槽领取态清洗：非布尔逐槽回落 `false`。 */
function cleanClaimedTriple(value: unknown): [boolean, boolean, boolean] {
    const arr: unknown[] = Array.isArray(value) ? value : [];
    return [flag(arr[0]), flag(arr[1]), flag(arr[2])];
}

/** `[WXG-T-1333]` 当日已换槽：仅认 `-1 | 0 | 1 | 2`，其余降级 `-1`。 */
function cleanSwappedSlot(value: unknown): number {
    return value === 0 || value === 1 || value === 2 ? value : -1;
}

/** `[WXG-T-1351]` 学徒阶位钳位：有限数取整并钳 `[0, 4]`；缺失 / 非数 ⇒ `undefined`（老档语义）。 */
function cleanApprenticeRank(value: unknown): 0 | 1 | 2 | 3 | 4 | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    const clamped = Math.max(0, Math.min(4, Math.floor(value)));
    return clamped as 0 | 1 | 2 | 3 | 4;
}

/** `[WXG-T-1356]` 周账清洗：仅收集法型 / 非空日键 / 正件数条目，豆估值钳非负整数。 */
function cleanWeeklyGrants(value: unknown): PowerupWeeklyGrantEntry[] {
    if (!Array.isArray(value)) return [];
    const out: PowerupWeeklyGrantEntry[] = [];
    for (const e of value) {
        if (!isRecord(e)) continue;
        const type = e['type'];
        if (typeof type !== 'string' || !(ALL_POWERUP_TYPES as readonly string[]).includes(type)) continue;
        const date = str(e['dateKey'], '');
        if (date === '') continue;
        const count = int(e['count'], 0);
        if (count <= 0) continue;
        out.push({ dateKey: date, type: type as AllPowerupType, count, coinValue: int(e['coinValue'], 0) });
    }
    return out;
}

/** `[WXG-T-1356]` 库存逐型对账（载入时 `changed` 用）：非对象 / 任一键不等 ⇒ 需回写。 */
function sameInventory(raw: unknown, next: PowerupInventory): boolean {
    if (!isRecord(raw)) return false;
    return (
        raw['windowRestore'] === next.windowRestore &&
        raw['randomRestore'] === next.randomRestore &&
        raw['trayRestore'] === next.trayRestore &&
        raw['hourglass'] === next.hourglass
    );
}

/** `[WXG-T-1356]` 周账逐条对账（同长同序同字段才免回写）。 */
function sameGrants(raw: unknown, next: readonly PowerupWeeklyGrantEntry[]): boolean {
    if (!Array.isArray(raw) || raw.length !== next.length) return false;
    for (let i = 0; i < next.length; i += 1) {
        const e = raw[i];
        const n = next[i]!;
        if (!isRecord(e)) return false;
        if (e['dateKey'] !== n.dateKey || e['type'] !== n.type || e['count'] !== n.count || e['coinValue'] !== n.coinValue) {
            return false;
        }
    }
    return true;
}

/** `[WXG-T-1358]` 道具等级逐型对账（载入时 `changed` 用）：非对象 / 任一键不等 ⇒ 需回写。 */
function samePowerupLevels(raw: unknown, next: PowerupLevels): boolean {
    if (!isRecord(raw)) return false;
    return (
        raw['windowRestore'] === next.windowRestore &&
        raw['randomRestore'] === next.randomRestore &&
        raw['trayRestore'] === next.trayRestore &&
        raw['hourglass'] === next.hourglass
    );
}

/** 基本值元组逐位比较（用于三槽数组的 `changed` 对账）。 */
function sameTuple(raw: unknown, next: readonly (string | number | boolean)[]): boolean {
    if (!Array.isArray(raw) || raw.length !== next.length) return false;
    for (let i = 0; i < next.length; i += 1) {
        if ((raw as unknown[])[i] !== next[i]) return false;
    }
    return true;
}

/** 逐位比较（只在载入对账时用）：形状不同、长度不同或任一位不等 ⇒ 需要回写。 */
function sameIds(raw: unknown, next: readonly string[]): boolean {
    return (
        Array.isArray(raw) &&
        raw.length === next.length &&
        next.every((v, i) => (raw as unknown[])[i] === v)
    );
}

export interface MetaNormalizeResult {
    readonly meta: BeadsMeta;
    /** True when anything was repaired — the caller should write back. */
    readonly changed: boolean;
}

/**
 * Repair a loaded meta document into a valid one (degrade, never throw).
 * `staminaAnchorMs` 允许任意有限数（含 0 = 未初始化），负/NaN 降级为 0。
 */
export function normalizeBeadsMeta(raw: unknown): MetaNormalizeResult {
    const fallback = defaultBeadsMeta();
    if (!isRecord(raw)) return { meta: fallback, changed: true };

    const anchor =
        typeof raw['staminaAnchorMs'] === 'number' && Number.isFinite(raw['staminaAnchorMs'] as number)
            ? (raw['staminaAnchorMs'] as number)
            : 0;

    // `[WXG-T-1190]` 每日三字段：空日期强制清零 streak/bestScore（脏档不自洽降级），
    // 品质分钳 [0, SETTLE_SCORE_MAX]。
    const dailyClearedDate = str(raw['dailyClearedDate'], '');
    const dailyStreak = dailyClearedDate === '' ? 0 : int(raw['dailyStreak'], 0);
    const dailyBestScore =
        dailyClearedDate === '' ? 0 : Math.min(SETTLE_SCORE_MAX, int(raw['dailyBestScore'], 0));

    // `[WXG-T-1191]` 两组 IAA 日计数：钳 [0, 对应日限]（跨日归零由 MetaState 读取侧处理）。
    const doubleCoinAdToday = Math.min(CLEAR_DOUBLE_AD_DAILY_LIMIT, int(raw['doubleCoinAdToday'], 0));
    const doubleCoinAdDate = str(raw['doubleCoinAdDate'], '');
    const materialTrialAdToday = Math.min(MATERIAL_TRIAL_AD_DAILY_LIMIT, int(raw['materialTrialAdToday'], 0));
    const materialTrialAdDate = str(raw['materialTrialAdDate'], '');
    // `[WXG-T-1248]` 托管日计数：钳 [0, ASSIST_AD_DAILY_LIMIT]（跨日归零由 MetaState 读取侧处理）。
    const assistAdToday = Math.min(ASSIST_AD_DAILY_LIMIT, int(raw['assistAdToday'], 0));
    const assistAdDate = str(raw['assistAdDate'], '');

    // `[WXG-T-1333]` 印章与备料单 9 字段：老档缺失回落默认；脏值逐字段降级清洗。
    const unlockedStampIds = cleanStampIds(raw['unlockedStampIds'], CRAFT_STAMP_IDS);
    const unlockedStampSet = new Set(unlockedStampIds);
    const unreadStampIds = cleanStampIds(raw['unreadStampIds'], unlockedStampSet);
    const weeklyChestClaims = int(raw['weeklyChestClaims'], 0);
    const dailyPrepDate = str(raw['dailyPrepDate'], '');
    const dailyPrepProgress = cleanProgressTriple(raw['dailyPrepProgress']);
    const dailyPrepClaimed = cleanClaimedTriple(raw['dailyPrepClaimed']);
    const dailyPrepSwappedSlot = cleanSwappedSlot(raw['dailyPrepSwappedSlot']);
    const dailyPrepWeeklyStep = Math.min(DAILY_PREP_WEEKLY_TARGET, int(raw['dailyPrepWeeklyStep'], 0));
    const dailyPrepWeeklyStampedDate = str(raw['dailyPrepWeeklyStampedDate'], '');

    // `[WXG-T-1351]` 学徒 / 引导 5 可选字段：老档缺失回落默认，脏值逐字段钳位。
    const apprenticeRank = cleanApprenticeRank(raw['apprenticeRank']);
    const teaBreakGranted = flag(raw['teaBreakGranted']);
    const seenGuideMask = int(raw['seenGuideMask'], 0);
    const seenNoticeMask = int(raw['seenNoticeMask'], 0);
    const firstGiftMask = int(raw['firstGiftMask'], 0);

    // `[WXG-T-1356]` 库存 4 字段（v2.37；老档缺省回落中性：全 0 库 / 空账 / 无礼 / 未迁移）。
    const powerupInventory = normalizePowerupInventory(
        isRecord(raw['powerupInventory'])
            ? (raw['powerupInventory'] as Partial<Record<AllPowerupType, number>>)
            : undefined,
    );
    const powerupWeeklyGrants = cleanWeeklyGrants(raw['powerupWeeklyGrants']);

    // `[WXG-T-1357]` 光效主题 3 字段：老档缺失回落默认，脏值逐字段降级清洗。
    const ownedVfxThemeIds = cleanOwnedVfxThemeIds(raw['ownedVfxThemeIds']);
    const stampDiscountTickets = Math.min(STAMP_DISCOUNT_TICKET_MAX, int(raw['stampDiscountTickets'], 0));
    const stampCraftsmanTierGranted = flag(raw['stampCraftsmanTierGranted']);

    // `[WXG-T-1358]` 2B 道具等级与灵光心流 5 字段：老档缺失回落默认，脏值逐字段清洗。
    const powerupLevels = normalizePowerupLevels(
        isRecord(raw['powerupLevels'])
            ? (raw['powerupLevels'] as Partial<Record<AllPowerupType, unknown>>)
            : undefined,
    );
    const flowAura = normalizeFlowAuraState({
        charge: raw['flowAuraCharge'],
        armed: raw['flowAuraArmed'],
        coinDate: raw['flowAuraCoinDate'],
        coinsToday: raw['flowAuraCoinsToday'],
    });

    const meta: BeadsMeta = {
        version: META_SAVE_VERSION,
        // §3.14 v1.99：广告加心可突破上限 ⇒ 装载上界 = 上限 + 单日理论最大加心量
        // （自然恢复永不超过 `STAMINA_MAX`，故 8 + 5×5 = 33 是玩家合法可达的绝对上限）。
        staminaCur: Math.max(0, Math.min(STAMINA_CUR_CEIL, int(raw['staminaCur'], STAMINA_MAX))),
        staminaAnchorMs: anchor,
        coins: int(raw['coins'], 0),
        signinClaims: int(raw['signinClaims'], 0),
        signinLastDate: str(raw['signinLastDate'], ''),
        heartBuysToday: int(raw['heartBuysToday'], 0),
        heartBuysDate: str(raw['heartBuysDate'], ''),
        heartAdToday: int(raw['heartAdToday'], 0),
        heartAdDate: str(raw['heartAdDate'], ''),
        replayCoinsToday: int(raw['replayCoinsToday'], 0),
        replayCoinsDate: str(raw['replayCoinsDate'], ''),
        ownedSkinIds: ownedIds(raw['ownedSkinIds'], DEFAULT_SKIN_ID),
        ownedBeadStyleIds: ownedIds(raw['ownedBeadStyleIds'], DEFAULT_FREE_BEAD_STYLE_IDS),
        powerupFreeUsedWindow: flag(raw['powerupFreeUsedWindow']),
        powerupFreeUsedRandom: flag(raw['powerupFreeUsedRandom']),
        powerupFreeUsedTray: flag(raw['powerupFreeUsedTray']),
        dailyClearedDate,
        dailyStreak,
        dailyBestScore,
        doubleCoinAdToday,
        doubleCoinAdDate,
        materialTrialAdToday,
        materialTrialAdDate,
        assistAdToday,
        assistAdDate,
        // `[WXG-T-1265]` 老档缺省 / 非字符串 / 含控制符 / 超长一律经清洗器安全修复。
        nickname: sanitizeNickname(raw['nickname']),
        // `[WXG-T-1231]` 徽记清单：老档缺失回落 `[]`，脏项清洗去重（不丢其他字段）。
        artisanOrderUids: cleanUidList(raw['artisanOrderUids']),
        // `[WXG-T-1332]` 咪豆 4 字段：老档缺失 / 脏值安全回落默认，不丢任何既有存档字段。
        catPetRewardDate: str(raw['catPetRewardDate'], ''),
        catPetTotalDays: int(raw['catPetTotalDays'], 0),
        catStyleSet: cleanCatStyleSet(raw['catStyleSet']),
        catAccessoryId: sanitizeCatAccessoryId(raw['catAccessoryId']),
        // `[WXG-T-1333]` 印章与备料单 9 字段（老档缺失回落默认，不丢既有字段）。
        unlockedStampIds,
        unreadStampIds,
        weeklyChestClaims,
        dailyPrepDate,
        dailyPrepProgress,
        dailyPrepClaimed,
        dailyPrepSwappedSlot,
        dailyPrepWeeklyStep,
        dailyPrepWeeklyStampedDate,
        // `[WXG-T-1351]` 学徒 / 引导 5 可选字段（不升 `META_SAVE_VERSION`）。
        apprenticeRank,
        teaBreakGranted,
        seenGuideMask,
        seenNoticeMask,
        firstGiftMask,
        // `[WXG-T-1356]` 库存 4 字段（不升 `META_SAVE_VERSION`）。
        powerupInventory,
        powerupWeeklyGrants,
        powerupMilestoneGiftMask: int(raw['powerupMilestoneGiftMask'], 0),
        powerupInventoryMigrated: flag(raw['powerupInventoryMigrated']),
        // `[WXG-T-1357]` 光效主题 3 字段（不升 `META_SAVE_VERSION`）。
        ownedVfxThemeIds,
        stampDiscountTickets,
        stampCraftsmanTierGranted,
        // `[WXG-T-1358]` 2B 道具等级与灵光心流 5 字段（不升 `META_SAVE_VERSION`）。
        powerupLevels,
        flowAuraCharge: flowAura.charge,
        flowAuraArmed: flowAura.armed,
        flowAuraCoinDate: flowAura.coinDate,
        flowAuraCoinsToday: flowAura.coinsToday,
        // `[WXG-T-1428]` Layer A 强引导 4 布尔（老档缺失/脏值一律 false）。
        trayExpandFirstFreeUsed: flag(raw['trayExpandFirstFreeUsed']), tutorialTrayExpandDone: flag(raw['tutorialTrayExpandDone']),
        tutorialPowerupDone: flag(raw['tutorialPowerupDone']), tutorialHourglassDone: flag(raw['tutorialHourglassDone']),
        // `[2026-12-30 用户拍板 A]` 4 选 3 携带槽（老档缺失/脏值回落老三件）。
        activePowerupSlots: normalizePowerupLoadout(raw['activePowerupSlots']),
    };

    const changed =
        raw['staminaCur'] !== meta.staminaCur ||
        raw['staminaAnchorMs'] !== meta.staminaAnchorMs ||
        raw['coins'] !== meta.coins ||
        raw['signinClaims'] !== meta.signinClaims ||
        raw['signinLastDate'] !== meta.signinLastDate ||
        raw['heartBuysToday'] !== meta.heartBuysToday ||
        raw['heartBuysDate'] !== meta.heartBuysDate ||
        raw['heartAdToday'] !== meta.heartAdToday ||
        raw['heartAdDate'] !== meta.heartAdDate ||
        raw['replayCoinsToday'] !== meta.replayCoinsToday ||
        raw['replayCoinsDate'] !== meta.replayCoinsDate ||
        !sameIds(raw['ownedSkinIds'], meta.ownedSkinIds) ||
        !sameIds(raw['ownedBeadStyleIds'], meta.ownedBeadStyleIds) ||
        raw['powerupFreeUsedWindow'] !== meta.powerupFreeUsedWindow ||
        raw['powerupFreeUsedRandom'] !== meta.powerupFreeUsedRandom ||
        raw['powerupFreeUsedTray'] !== meta.powerupFreeUsedTray ||
        raw['dailyClearedDate'] !== meta.dailyClearedDate ||
        raw['dailyStreak'] !== meta.dailyStreak ||
        raw['dailyBestScore'] !== meta.dailyBestScore ||
        raw['doubleCoinAdToday'] !== meta.doubleCoinAdToday ||
        raw['doubleCoinAdDate'] !== meta.doubleCoinAdDate ||
        raw['materialTrialAdToday'] !== meta.materialTrialAdToday ||
        raw['materialTrialAdDate'] !== meta.materialTrialAdDate ||
        raw['assistAdToday'] !== meta.assistAdToday ||
        raw['assistAdDate'] !== meta.assistAdDate ||
        raw['nickname'] !== meta.nickname ||
        !sameIds(raw['artisanOrderUids'], meta.artisanOrderUids) ||
        raw['catPetRewardDate'] !== meta.catPetRewardDate ||
        raw['catPetTotalDays'] !== meta.catPetTotalDays ||
        raw['catStyleSet'] !== meta.catStyleSet ||
        raw['catAccessoryId'] !== meta.catAccessoryId ||
        !sameIds(raw['unlockedStampIds'], meta.unlockedStampIds) ||
        !sameIds(raw['unreadStampIds'], meta.unreadStampIds) ||
        raw['weeklyChestClaims'] !== meta.weeklyChestClaims ||
        raw['dailyPrepDate'] !== meta.dailyPrepDate ||
        !sameTuple(raw['dailyPrepProgress'], meta.dailyPrepProgress) ||
        !sameTuple(raw['dailyPrepClaimed'], meta.dailyPrepClaimed) ||
        raw['dailyPrepSwappedSlot'] !== meta.dailyPrepSwappedSlot ||
        raw['dailyPrepWeeklyStep'] !== meta.dailyPrepWeeklyStep ||
        raw['dailyPrepWeeklyStampedDate'] !== meta.dailyPrepWeeklyStampedDate ||
        raw['apprenticeRank'] !== meta.apprenticeRank ||
        raw['teaBreakGranted'] !== meta.teaBreakGranted ||
        raw['seenGuideMask'] !== meta.seenGuideMask ||
        raw['seenNoticeMask'] !== meta.seenNoticeMask ||
        raw['firstGiftMask'] !== meta.firstGiftMask ||
        // `[WXG-T-1356]` 库存 4 字段对账（老档缺省 ⇒ 首次回写落中性默认）。
        !sameInventory(raw['powerupInventory'], powerupInventory) ||
        !sameGrants(raw['powerupWeeklyGrants'], powerupWeeklyGrants) ||
        raw['powerupMilestoneGiftMask'] !== meta.powerupMilestoneGiftMask ||
        raw['powerupInventoryMigrated'] !== meta.powerupInventoryMigrated ||
        // `[WXG-T-1357]` 光效主题 3 字段对账（老档缺省 ⇒ 首次回写落中性默认）。
        !sameIds(raw['ownedVfxThemeIds'], ownedVfxThemeIds) ||
        raw['stampDiscountTickets'] !== meta.stampDiscountTickets ||
        raw['stampCraftsmanTierGranted'] !== meta.stampCraftsmanTierGranted ||
        // `[WXG-T-1358]` 2B 道具等级与灵光心流 5 字段对账（老档缺省 ⇒ 首次回写落中性默认）。
        !samePowerupLevels(raw['powerupLevels'], powerupLevels) ||
        raw['flowAuraCharge'] !== meta.flowAuraCharge ||
        raw['flowAuraArmed'] !== meta.flowAuraArmed ||
        raw['flowAuraCoinDate'] !== meta.flowAuraCoinDate ||
        raw['flowAuraCoinsToday'] !== meta.flowAuraCoinsToday ||
        // `[WXG-T-1428]` Layer A 强引导 4 布尔对账。
        raw['trayExpandFirstFreeUsed'] !== meta.trayExpandFirstFreeUsed || raw['tutorialTrayExpandDone'] !== meta.tutorialTrayExpandDone ||
        raw['tutorialPowerupDone'] !== meta.tutorialPowerupDone || raw['tutorialHourglassDone'] !== meta.tutorialHourglassDone ||
        !sameTuple(raw['activePowerupSlots'], meta.activePowerupSlots ?? []);

    return { meta, changed };
}
