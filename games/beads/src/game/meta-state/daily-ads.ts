/**
 * DailyAds — 每日挑战与 IAA 日配额域（Wave C2-R2 剥离自 meta-state.ts `#region daily-ads`）。
 * 纯逻辑、引擎无关；`MetaState` 经 {@link DailyAdsHost} 单向注入日键 / 钱包 / 写档 / 事件，
 * 本模块**严禁 import `../meta-state.js`**、严禁持有 `SaveManager`、严禁同级互引。
 * pure-refactor：逻辑与原实现逐行等价。
 */

import { DAILY_STREAK_CYCLE_DAYS, DAILY_STREAK_POWERUP_DROPS } from '../../config/tuning/daily-challenge.js';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { ASSIST_AD_DAILY_LIMIT, CLEAR_DOUBLE_AD_DAILY_LIMIT, MATERIAL_TRIAL_AD_DAILY_LIMIT } from '../../config/tuning/gameplay-timer.js';

import {
    computeDailyClearProgress,
    effectiveDailyStreak,
    type DailyClearOutcome,
} from '../../systems/daily-challenge.js';
import type { PowerupGrantOutcome, PowerupGrantSource } from '../../systems/powerup-inventory.js';
import type { BeadsMeta } from '../meta-save-schema.js';

export type DailyClearRecordResult = DailyClearOutcome & {
    readonly powerupGrant?: { readonly type: AllPowerupType; readonly outcome: PowerupGrantOutcome };
};

/** 最小单向宿主接口（`MetaState` 结构实现）；当日键统一经 `todayKey()` 注入。 */
export interface DailyAdsHost {
    todayKey(): string;
    readonly coins: number;
    /** 仅更新宿主钱包余额，不写档不发事件（写档与广播由本模块按原顺序编排）。 */
    setCoins(next: number): void;
    patchSave(patch: Partial<BeadsMeta>): void;
    saveAndNotify(): void;
    emit(type: string, payload: unknown): void;
    grantPowerup(type: AllPowerupType, count: number, source: PowerupGrantSource): PowerupGrantOutcome;
}

// #region daily-ads 每日挑战与广告配额（WXG-T-1190 / 1191 / 1248）
export class DailyAdsController {
    private readonly _host: DailyAdsHost;
    // In-memory mirrors（真源 = `BeadsMeta.daily*/doubleCoinAd*/materialTrialAd*/assistAd*`）。
    private _dailyDate = '';
    private _dailyStreak = 0;
    private _dailyBest = 0;
    private _doubleCoinAds = 0;
    private _doubleCoinDate = '';
    private _trialAds = 0;
    private _trialDate = '';
    private _assistAds = 0;
    private _assistDate = '';

    constructor(host: DailyAdsHost) {
        this._host = host;
    }

    /** 一次水合（供 `MetaState` 构造期与云档合并 `applyMergedMeta`）。 */
    syncFromMeta(d: BeadsMeta): void {
        this._dailyDate = d.dailyClearedDate;
        this._dailyStreak = d.dailyStreak;
        this._dailyBest = d.dailyBestScore;
        this._doubleCoinAds = d.doubleCoinAdToday;
        this._doubleCoinDate = d.doubleCoinAdDate;
        this._trialAds = d.materialTrialAdToday;
        this._trialDate = d.materialTrialAdDate;
        this._assistAds = d.assistAdToday;
        this._assistDate = d.assistAdDate;
    }

    /** 本地日历日键（与签到同口径 `YYYY-M-D`）。 */
    get todayDateKey(): string { return this._host.todayKey(); }
    /** 最近一次每日首通的日期键；`''` = 从未参与。 */
    get dailyClearedDate(): string { return this._dailyDate; }
    /** 今日是否已完成每日首通（主菜单红点判据取反）。 */
    get dailyClearedToday(): boolean { return this._dailyDate !== '' && this._dailyDate === this.todayDateKey; }
    /** 截至今日仍有效的连胜天数（断签 ⇒ 0，`effectiveDailyStreak` 投影）。 */
    get dailyStreak(): number { return effectiveDailyStreak(this._dailyDate, this._dailyStreak, this.todayDateKey); }
    /** 当前有效连胜在 7 日周期中的日序（无有效连胜 ⇒ 0）。 */
    get dailyCycleDay(): number {
        const s = this.dailyStreak;
        return s > 0 ? ((s - 1) % DAILY_STREAK_CYCLE_DAYS) + 1 : 0;
    }
    /** 当日最高品质分（非当日 ⇒ 0）。 */
    get dailyBestScoreToday(): number { return this._dailyDate === this.todayDateKey ? this._dailyBest : 0; }

    /**
     * 每日首通/复刷记账（spec §3.3）：`computeDailyClearProgress` 定连胜与发豆，
     * 落盘三字段 + 加豆 + `wallet:changed` + 云脏标（`onSaveWritten`）。
     * 同日复刷 ⇒ `totalCoins = 0`、仅可能刷新 `bestScore`。
     */
    recordDailyClear(dayKey: string, score: number): DailyClearRecordResult {
        const outcome = computeDailyClearProgress(
            { clearedDate: this._dailyDate, streak: this._dailyStreak, bestScore: this._dailyBest },
            dayKey,
            score,
        );
        this._dailyDate = outcome.clearedDate;
        this._dailyStreak = outcome.streak;
        this._dailyBest = outcome.bestScore;
        let coins = this._host.coins;
        if (outcome.totalCoins > 0) {
            coins += outcome.totalCoins;
            this._host.setCoins(coins);
        }
        this._host.patchSave({
            dailyClearedDate: this._dailyDate,
            dailyStreak: this._dailyStreak,
            dailyBestScore: this._dailyBest,
            coins,
        });
        this._host.saveAndNotify();
        if (outcome.totalCoins > 0) this._host.emit('wallet:changed', { coins });
        if (outcome.firstClearToday) {
            const dropType = DAILY_STREAK_POWERUP_DROPS[outcome.cycleDay];
            if (dropType) {
                const grantOutcome = this._host.grantPowerup(dropType, 1, 'daily_drop');
                return { ...outcome, powerupGrant: { type: dropType, outcome: grantOutcome } };
            }
        }
        return outcome;
    }

    /** 今日还剩几次「过关 2× 领豆」激励视频（§3.11 v2.16 日限；只读，供 UI 置灰）。 */
    get doubleCoinAdsLeft(): number {
        const used = this._doubleCoinDate === this._host.todayKey() ? this._doubleCoinAds : 0;
        return Math.max(0, CLEAR_DOUBLE_AD_DAILY_LIMIT - used);
    }
    /** 今日 2× 领豆激励是否还可看（只看日限；广告能力/面板态由调用方侧判定）。 */
    get canWatchDoubleCoinAd(): boolean { return this.doubleCoinAdsLeft > 0; }

    /**
     * 2× 领豆发奖腿（§3.11 v2.16 Q1=A）：跨日归零 + 日限 + `extraCoins > 0` 三重校验，
     * 通过则**扣次与加豆同一次 patch 原子写入** + `wallet:changed`。
     * ⛔ **严禁触碰复刷日上限**（§3.14 协同注：2× 额外豆不计复刷日上限）；任一校验失败 ⇒ 零副作用返回 false。
     */
    grantDoubleClearCoins(extraCoins: number): boolean {
        if (!Number.isFinite(extraCoins) || extraCoins <= 0) return false;
        const today = this._host.todayKey();
        if (this._doubleCoinDate !== today) {
            this._doubleCoinAds = 0;
            this._doubleCoinDate = today;
        }
        if (this._doubleCoinAds >= CLEAR_DOUBLE_AD_DAILY_LIMIT) return false;
        this._doubleCoinAds += 1;
        const coins = this._host.coins + extraCoins;
        this._host.setCoins(coins);
        this._host.patchSave({
            coins,
            doubleCoinAdToday: this._doubleCoinAds,
            doubleCoinAdDate: this._doubleCoinDate,
        });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins });
        return true;
    }

    /** 今日还剩几次「高阶材质单局试用」激励视频（§3.11 v2.16 日限；只读）。 */
    get materialTrialAdsLeft(): number {
        const used = this._trialDate === this._host.todayKey() ? this._trialAds : 0;
        return Math.max(0, MATERIAL_TRIAL_AD_DAILY_LIMIT - used);
    }
    /** 今日材质试用激励是否还可看（只看日限）。 */
    get canWatchMaterialTrialAd(): boolean { return this.materialTrialAdsLeft > 0; }

    /**
     * 试用发奖腿（§3.11 v2.16 Q2=A）：跨日归零 + 日限校验，通过则扣次写盘。
     * **只扣计数**——授予的是玩法侧纯内存体验态，⛔ 不落任何存档字段。
     */
    consumeMaterialTrialAd(): boolean {
        const today = this._host.todayKey();
        if (this._trialDate !== today) {
            this._trialAds = 0;
            this._trialDate = today;
        }
        if (this._trialAds >= MATERIAL_TRIAL_AD_DAILY_LIMIT) return false;
        this._trialAds += 1;
        this._host.patchSave({
            materialTrialAdToday: this._trialAds,
            materialTrialAdDate: this._trialDate,
        });
        this._host.saveAndNotify();
        return true;
    }

    /** `[WXG-T-1248]` 今日还剩几次「暂停页托管启动」激励视频（日限；只读）。 */
    get assistAdsLeft(): number {
        const used = this._assistDate === this._host.todayKey() ? this._assistAds : 0;
        return Math.max(0, ASSIST_AD_DAILY_LIMIT - used);
    }
    /** 今日托管激励是否还可看（只看日限）。 */
    get canWatchAssistAd(): boolean { return this.assistAdsLeft > 0; }

    /** `[WXG-T-1248]` 托管发奖腿：跨日归零 + 日限校验，通过则扣次写盘（只扣计数）。 */
    consumeAssistAd(): boolean {
        const today = this._host.todayKey();
        if (this._assistDate !== today) {
            this._assistAds = 0;
            this._assistDate = today;
        }
        if (this._assistAds >= ASSIST_AD_DAILY_LIMIT) return false;
        this._assistAds += 1;
        this._host.patchSave({
            assistAdToday: this._assistAds,
            assistAdDate: this._assistDate,
        });
        this._host.saveAndNotify();
        return true;
    }
}
// #endregion
