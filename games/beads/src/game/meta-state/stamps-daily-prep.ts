/**
 * StampsDailyPrep — 印章与每日备料域（Wave C2-R2 剥离自 meta-state.ts `#region stamps-daily-prep`）。
 * 纯逻辑、引擎无关；`MetaState` 经 {@link StampsDailyPrepHost} 单向注入日键 / 钱包 / 写档 / 事件 /
 * S12 折券共享态，本模块**严禁 import `../meta-state.js`**、严禁持有 `SaveManager`、严禁同级互引。
 * pure-refactor：逻辑与原实现逐行等价。
 */

import { CRAFT_STAMPS, DAILY_PREP_TASK_COUNT, DAILY_PREP_WEEKLY_CHEST_COINS, DAILY_PREP_WEEKLY_CHEST_POWERUP, DAILY_PREP_WEEKLY_TARGET, type DailyPrepTaskKind } from '../../config/tuning/daily-challenge.js';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { STAMP_CRAFTSMAN_THRESHOLD, STAMP_DISCOUNT_TICKET_MAX } from '../../config/tuning/menu-shop-cat.js';

import {
    buildDailyPrepViewData,
    buildStampsViewData,
    evaluateStampUnlockIds,
    pickDailyPrepTasks,
    type DailyPrepUnlockFilter,
    type StampEvalFacts,
} from '../../systems/daily-challenge.js';
import type { PowerupGrantOutcome, PowerupGrantSource } from '../../systems/powerup-inventory.js';
import type { DailyPrepViewData, StampsViewData } from '../../view/meta-types.js';
import type { BeadsMeta } from '../meta-save-schema.js';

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

/** 最小单向宿主接口（`MetaState` 结构实现）；S12 折券两字段为 stamps/inventory 共享态，正本驻宿主。 */
export interface StampsDailyPrepHost {
    todayKey(): string;
    readonly coins: number;
    /** 仅更新宿主钱包余额，不写档不发事件（写档与广播由本模块按原顺序编排）。 */
    setCoins(next: number): void;
    patchSave(patch: Partial<BeadsMeta>): void;
    saveAndNotify(): void;
    emit(type: string, payload: unknown): void;
    /** 宿主存档只读快照（`unlockedStampIds` 等落档数组直读，⛔ 不得写）。 */
    saveData(): BeadsMeta;
    discountTickets(): number;
    setDiscountTickets(next: number): void;
    craftsmanTierGranted(): boolean;
    setCraftsmanTierGranted(next: boolean): void;
    grantPowerup(type: AllPowerupType, count: number, source: PowerupGrantSource): PowerupGrantOutcome;
}

// #region stamps-daily-prep 印章与每日备料（WXG-T-1333 · P3-C3）
export class StampsDailyPrepController {
    private readonly _host: StampsDailyPrepHost;
    // In-memory mirrors（真源 = `BeadsMeta.stamp*/dailyPrep*/weeklyChestClaims`；构造期默认值随即被 syncFromMeta 覆盖）。
    private _unlockedStamps: Set<string> = new Set();
    private _unreadStamps: Set<string> = new Set();
    private _weeklyChestClaims = 0;
    private _dailyPrepDate = '';
    private _dailyPrepProgress: [number, number, number] = [0, 0, 0];
    private _dailyPrepClaimed: [boolean, boolean, boolean] = [false, false, false];
    private _dailyPrepSwappedSlot = -1;
    private _dailyPrepWeeklyStep = 0;
    private _dailyPrepWeeklyStampedDate = '';
    /** `[WXG-T-1351]` L09 前暂存的印章判定事实（只记不发；`flushDeferredStamps` 追溯消费）。 */
    private _deferredStampFacts: StampEvalFacts | null = null;
    private _lastWeeklyChestPowerupGrant: { readonly type: AllPowerupType; readonly outcome: PowerupGrantOutcome } | null = null;

    constructor(host: StampsDailyPrepHost) {
        this._host = host;
    }

    /** 一次水合（供 `MetaState` 构造期与云档合并 `applyMergedMeta`）。 */
    syncFromMeta(d: BeadsMeta): void {
        this._unlockedStamps = new Set(d.unlockedStampIds);
        this._unreadStamps = new Set(d.unreadStampIds);
        this._weeklyChestClaims = d.weeklyChestClaims;
        this._dailyPrepDate = d.dailyPrepDate;
        this._dailyPrepProgress = [d.dailyPrepProgress[0], d.dailyPrepProgress[1], d.dailyPrepProgress[2]];
        this._dailyPrepClaimed = [d.dailyPrepClaimed[0], d.dailyPrepClaimed[1], d.dailyPrepClaimed[2]];
        this._dailyPrepSwappedSlot = d.dailyPrepSwappedSlot;
        this._dailyPrepWeeklyStep = d.dailyPrepWeeklyStep;
        this._dailyPrepWeeklyStampedDate = d.dailyPrepWeeklyStampedDate;
    }

    /** 已解锁的手艺印章 id（只读引用，真源 = `BeadsMeta.unlockedStampIds`）。 */
    get unlockedStampIds(): readonly string[] { return this._host.saveData().unlockedStampIds; }
    /** 是否有未读新印章（克制红点判据）。 */
    get hasUnreadStamps(): boolean { return this._unreadStamps.size > 0; }
    /** 已解锁印章数（供宿主接线 S12 折券跨域判据）。 */
    get unlockedStampCount(): number { return this._unlockedStamps.size; }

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
        let tickets = this._host.discountTickets();
        if (!this._host.craftsmanTierGranted() && this._unlockedStamps.size >= STAMP_CRAFTSMAN_THRESHOLD) {
            this._host.setCraftsmanTierGranted(true);
            tickets = Math.min(STAMP_DISCOUNT_TICKET_MAX, tickets + 1);
            this._host.setDiscountTickets(tickets);
            grantTicket = true;
        }
        const coins = this._host.coins + rewardCoins;
        this._host.setCoins(coins);
        this._host.patchSave({
            coins,
            unlockedStampIds: Array.from(this._unlockedStamps),
            unreadStampIds: Array.from(this._unreadStamps),
            ...(grantTicket ? { stampCraftsmanTierGranted: true, stampDiscountTickets: tickets } : {}),
        });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins });
        for (let i = 0; i < defs.length; i += 1) {
            const def = defs[i]!;
            this._host.emit('stamp:unlocked', { stampId: def.id, category: def.category, rewardCoins: def.rewardCoins });
        }
        return { newlyUnlocked, rewardCoins };
    }

    /**
     * `[WXG-T-1351]` L09 印章门控评估（壳层可替代 `evaluateStampUnlockIds + unlockStamps`）：
     * - `stampsUnlocked === false`（L09 前）⇒ 只记事实、不发豆、不标已解锁，返回空结果；
     * - `stampsUnlocked === true`（L09 已开）⇒ 立即追溯 `flushDeferredStamps(facts)` 并返回解锁结果。
     * 缺省 / 旧调用路径仍走 `unlockStamps`，现网行为零变化。
     */
    evaluateStampsWithGate(facts: StampEvalFacts, stampsUnlocked: boolean): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } {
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

    private _flushStamps(facts: StampEvalFacts): { readonly newlyUnlocked: readonly string[]; readonly rewardCoins: number } {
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
        this._host.patchSave({ unreadStampIds: [] });
        this._host.saveAndNotify();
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
        const today = this._host.todayKey();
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
        const p = this._dailyPrepProgress;
        const c = this._dailyPrepClaimed;
        this._host.patchSave({
            dailyPrepDate: this._dailyPrepDate,
            dailyPrepProgress: [p[0], p[1], p[2]],
            dailyPrepClaimed: [c[0], c[1], c[2]],
            dailyPrepSwappedSlot: this._dailyPrepSwappedSlot,
            dailyPrepWeeklyStep: this._dailyPrepWeeklyStep,
            dailyPrepWeeklyStampedDate: this._dailyPrepWeeklyStampedDate,
        });
        this._host.saveAndNotify();
        return advanced || stamped;
    }

    /**
     * 领取一条已达标的备料任务奖励：`slot ∈ [0..2]`、已达标且未领 ⇒ 发 20 豆、
     * 置 `claimed[slot]=true`、发 `wallet:changed` 与 `daily_prep:claimed`
     * `{ dateKey, taskId, slot, rewardCoins }`，返回 20；否则返回 `0` 零副作用。
     */
    claimDailyPrepTask(slot: number): number {
        if (!Number.isInteger(slot) || slot < 0 || slot >= DAILY_PREP_TASK_COUNT) return 0;
        const today = this._host.todayKey();
        if (this._dailyPrepDate !== today) return 0;
        const tasks = pickDailyPrepTasks(today, this._dailyPrepSwappedSlot);
        const task = tasks[slot]!;
        if (this._dailyPrepClaimed[slot] === true) return 0;
        if (this._dailyPrepProgress[slot]! < task.target) return 0;
        const reward = task.rewardCoins;
        this._dailyPrepClaimed[slot] = true;
        const coins = this._host.coins + reward;
        this._host.setCoins(coins);
        const c = this._dailyPrepClaimed;
        this._host.patchSave({ coins, dailyPrepClaimed: [c[0], c[1], c[2]] });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins });
        this._host.emit('daily_prep:claimed', { dateKey: today, taskId: task.id, slot, rewardCoins: reward });
        return reward;
    }

    /** 最近一次备料周宝箱道具投放结果（供壳层当帧弹 Toast）。 */
    get lastWeeklyChestPowerupGrant(): { readonly type: AllPowerupType; readonly outcome: PowerupGrantOutcome } | null {
        return this._lastWeeklyChestPowerupGrant;
    }

    /**
     * 领取备料周宝箱：`weeklyStep >= 7` ⇒ 发 100 豆 + `daily_drop` 附赠挑色盘 ×1、步进归零、
     * `weeklyChestClaims += 1`、发 `wallet:changed` 与 `daily_prep:weekly_chest`，返回 100；
     * 否则返回 `0` 零副作用。
     */
    claimDailyPrepWeeklyChest(): number {
        if (this._dailyPrepWeeklyStep < DAILY_PREP_WEEKLY_TARGET) return 0;
        const reward = DAILY_PREP_WEEKLY_CHEST_COINS;
        const coins = this._host.coins + reward;
        this._host.setCoins(coins);
        this._dailyPrepWeeklyStep = 0;
        this._weeklyChestClaims += 1;
        this._host.patchSave({
            coins,
            dailyPrepWeeklyStep: this._dailyPrepWeeklyStep,
            weeklyChestClaims: this._weeklyChestClaims,
        });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins });
        const dropType = DAILY_PREP_WEEKLY_CHEST_POWERUP;
        const grantOutcome = this._host.grantPowerup(dropType, 1, 'daily_drop');
        const powerupGrant = { type: dropType, outcome: grantOutcome };
        this._lastWeeklyChestPowerupGrant = powerupGrant;
        this._host.emit('daily_prep:weekly_chest', { rewardCoins: reward, totalClaims: this._weeklyChestClaims, powerupGrant });
        return reward;
    }

    /**
     * 看广告换任务（日限 1 次）：当日未换（`swappedSlot === -1`）且该槽未完成未领
     * ⇒ 置 `swappedSlot = slot`、`progress[slot] = 0`、`claimed[slot] = false`、
     * 发 `daily_prep:swapped` `{ dateKey, slot, newTaskId }`，返回 `true`；否则 `false`。
     */
    swapDailyPrepTask(slot: number): boolean {
        if (!Number.isInteger(slot) || slot < 0 || slot >= DAILY_PREP_TASK_COUNT) return false;
        const today = this._host.todayKey();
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
        this._host.patchSave({
            dailyPrepDate: this._dailyPrepDate,
            dailyPrepProgress: [progress[0], progress[1], progress[2]],
            dailyPrepClaimed: [claimed[0], claimed[1], claimed[2]],
            dailyPrepSwappedSlot: swappedSlot,
        });
        this._host.saveAndNotify();
        this._host.emit('daily_prep:swapped', { dateKey: today, slot, newTaskId: newTask.id });
        return true;
    }

    /** 每日备料单只读视图投影（`P3-C1` 冻结 `DailyPrepViewData`）；跨日只读投影当日空态。 */
    getDailyPrepViewData(canSwapAdUsable: boolean, filter?: DailyPrepUnlockFilter): DailyPrepViewData {
        const today = this._host.todayKey();
        if (this._dailyPrepDate !== today) {
            return buildDailyPrepViewData(today, ZERO_PREP_PROGRESS, ZERO_PREP_CLAIMED, -1, this._dailyPrepWeeklyStep, canSwapAdUsable, filter);
        }
        return buildDailyPrepViewData(
            today, this._dailyPrepProgress, this._dailyPrepClaimed,
            this._dailyPrepSwappedSlot, this._dailyPrepWeeklyStep, canSwapAdUsable, filter,
        );
    }
}
// #endregion
