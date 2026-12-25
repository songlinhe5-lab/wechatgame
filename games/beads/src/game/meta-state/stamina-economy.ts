/**
 * StaminaEconomyController — 局外经济的体力/发豆核心域（Wave C2 剥离自 meta-state.ts）。
 * 纯逻辑、引擎无关；`MetaState` 经 {@link StaminaEconomyHost} 单向注入时钟 / 钱包 / 写档 / 事件，
 * 本模块**严禁 import `../meta-state.js`**、严禁直接持有 `SaveManager`/`MetaState`（保 `cycles = 0`、零 `R-1-child-to-host`）。
 * getter 只读（L5）；每帧变更入口 = {@link refresh}。数值真源 §3.14；pure-refactor：与原实现逐行等价。
 */

import { STAR_MAX } from '../../config/tuning/gameplay-scoring.js';
import { CLEAR_COIN_REPLAY_BOSS, CLEAR_COIN_REPLAY_CAPPED_BOSS, CLEAR_COIN_REPLAY_CAPPED_NORMAL, CLEAR_COIN_REPLAY_DAILY_CAP, CLEAR_COIN_REPLAY_NORMAL, firstClearCoinTable, HEART_AD_DAILY_LIMIT, HEART_AD_GAIN, HEART_PRICE_LADDER, STAMINA_MAX, STAMINA_REGEN_MIN_MS } from '../../config/tuning/menu-meta.js';

import type { BeadsMeta } from '../meta-save-schema.js';

/** 结算发豆结果（§3.14 v1.81）：`reason` 是给玩家看的整句（结算面板直接消费），⛔ 前端不要自拼。 */
export interface ClearCoinGrant {
    /** 实发豆数（0 = 本次不发，仍会给 reason 说明）。 */
    readonly coins: number;
    /** 一句话原因，例如「首通 ★★★ 奖励」「复刷奖励（今日 23/45）」。 */
    readonly reason: string;
    /** 是否因**当日复刷上限**而降档（结算页文案据此加粗/换色）。 */
    readonly capped: boolean;
}

/** Local calendar-day key (`YYYY-M-D`) — 防同日二领用本地日，非 UTC。 */
export function dateKey(ms: number): string {
    const d = new Date(ms);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** 最小单向宿主接口（`MetaState` 结构实现）：经此读时钟 / 读写钱包 / 落盘 / 广播事件，⛔ 不反向依赖宿主类型。 */
export interface StaminaEconomyHost {
    clock(): number;
    readonly coins: number;
    /** 仅更新宿主钱包余额，不写档不发事件（写档与广播由本模块按原顺序编排）。 */
    setCoins(next: number): void;
    patchSave(patch: Partial<BeadsMeta>): void;
    saveAndNotify(): void;
    emit(type: string, payload: unknown): void;
}

// #region stamina-economy-controller 体力/发豆控制器
export class StaminaEconomyController {
    private readonly _host: StaminaEconomyHost;

    // In-memory mirrors of the persisted stamina / clear-coin doc (真源 = BeadsMeta)；构造期默认值随即被 syncFromMeta 覆盖。
    private _cur = STAMINA_MAX;
    private _anchor = 0;
    private _heartBuys = 0;
    private _heartDate = '';
    private _heartAds = 0;
    private _heartAdDate = '';
    /** 当日复刷已发豆（§3.14 v1.81 日上限；跨 `_replayDate` 归零）。 */
    private _replayCoins = 0;
    private _replayDate = '';
    /** `[WXG-T-1351]` A00 学徒茶歇是否已发（真源 = `BeadsMeta.teaBreakGranted`）。 */
    private _teaBreakGranted = false;

    constructor(host: StaminaEconomyHost) {
        this._host = host;
    }

    /**
     * 一次水合（供 `MetaState` 构造期与云档合并 `applyMergedMeta`）；锚点口径与原实现逐行等价：
     * `initAnchorIfZero=true`（构造期）仅 `=== 0` 起步（负值沿用）；`false`（云合并）`<= 0` 起步
     * （等价原 `d.staminaAnchorMs > 0 ? x : clock()`）。
     */
    syncFromMeta(d: BeadsMeta, initAnchorIfZero = false): void {
        this._cur = d.staminaCur;
        this._anchor = d.staminaAnchorMs;
        if (initAnchorIfZero) {
            if (this._anchor === 0) this._anchor = this._host.clock();
        } else if (this._anchor <= 0) {
            this._anchor = this._host.clock();
        }
        this._heartBuys = d.heartBuysToday;
        this._heartDate = d.heartBuysDate;
        this._heartAds = d.heartAdToday;
        this._heartAdDate = d.heartAdDate;
        this._replayCoins = d.replayCoinsToday;
        this._replayDate = d.replayCoinsDate;
        this._teaBreakGranted = d.teaBreakGranted ?? false;
    }

    // ───────────────────────────────────────────────────────────── read-only

    get stamina(): number {
        return this._cur;
    }

    get staminaMax(): number {
        return STAMINA_MAX;
    }

    /** 恢复锚点只读探针（等价原 MetaState._anchor；供宿主白盒兼容）。 */
    get anchor(): number {
        return this._anchor;
    }

    /** 下一颗心的阶梯价（按当日已购次数；不写档，只读计算）。 */
    get heartPrice(): number {
        const buys = this._heartDate === dateKey(this._host.clock()) ? this._heartBuys : 0;
        return HEART_PRICE_LADDER[Math.min(buys, HEART_PRICE_LADDER.length - 1)]!;
    }

    get canBuyHeart(): boolean {
        return this._cur < STAMINA_MAX && this._host.coins >= this.heartPrice;
    }

    /** 今日还剩几次「广告加心」（§3.14 v1.80 日限；只读，供 UI 置灰）。 */
    get heartAdsLeft(): number {
        const used = this._heartAdDate === dateKey(this._host.clock()) ? this._heartAds : 0;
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
        const elapsed = Math.max(0, this._host.clock() - this._anchor);
        return Math.max(0, STAMINA_REGEN_MIN_MS - (elapsed % STAMINA_REGEN_MIN_MS));
    }

    // ───────────────────────────────────────────────────────────── mutation

    /**
     * Advance offline/idle stamina regen from the wall clock (§3.14: `gained = floor(Δt / REGEN)`，
     * 钳上限）。Idempotent + allocation-free；仅真实整数增益才写档。
     */
    refresh(): void {
        const now = this._host.clock();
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
     * 加心（签到等其它来源）：溢出即弃（cap 已满 ⇒ 该次赠心无效果）。v1.99 守卫：`_cur` 可因广告
     * 加心突破上限（如 11/8）⇒ ⛔ 不能再无条件 `Math.min(MAX, cur+amount)`；破上限加心走 {@link grantAdHearts}。
     */
    addStamina(amount: number): void {
        if (amount <= 0) return;
        if (this._cur < STAMINA_MAX) this._cur = Math.min(STAMINA_MAX, this._cur + amount);
        this._anchor = this._host.clock();
        this._persistStamina();
    }

    /**
     * 激励视频加心（§3.14 **v1.99**，取代「回满」）：一次 `HEART_AD_GAIN` 颗，**⛔ 不钳 `STAMINA_MAX`**
     * —— 上限只约束自然恢复，看广告加心允许突破（6/8 ⇒ 11/8，溢出归玩家）；满心也可看。**锚点不动**。
     * 唯一拒绝判据 = 日限用尽 ⇒ 零副作用返回 false。
     */
    grantAdHearts(): boolean {
        this.refresh();
        const today = dateKey(this._host.clock());
        if (this._heartAdDate !== today) {
            this._heartAds = 0;
            this._heartAdDate = today;
        }
        if (this._heartAds >= HEART_AD_DAILY_LIMIT) return false;
        this._heartAds += 1;
        // §3.14 **v1.99**：可突破 `STAMINA_MAX`（上限只限自然恢复）⇒ 不再 `Math.min` 钳制、
        // 不再「满心即拒」。溢出保留给玩家（旧口径「溢出即弃」已废）。
        this._cur = this._cur + HEART_AD_GAIN;
        this._host.patchSave({
            staminaCur: this._cur,
            staminaAnchorMs: this._anchor,
            heartAdToday: this._heartAds,
            heartAdDate: this._heartAdDate,
        });
        this._host.saveAndNotify();
        this._host.emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
        return true;
    }

    /**
     * @deprecated §3.14 v1.80：`回满` 口径已废，加心统一走 {@link grantAdHearts}。
     * 保留仅为测试与他处旧调用不炸，**UI 不得接**（同 `buyHeart()` 的处置）。
     */
    refillStamina(): void {
        this._cur = STAMINA_MAX;
        this._anchor = this._host.clock();
        this._persistStamina();
    }

    /**
     * `[2026-12-25]` 用户真机令：取消 L01–L03 新手体力免扣，**所有关开局一律扣 1 心**
     * （§3.14 扣心时机 = 新局开局；放弃/失败回主界面即可见心 −1）。纯判定、零副作用。
     */
    shouldChargeStartStamina(_levelIndex: number): boolean {
        return true;
    }

    /**
     * `[WXG-T-1351]` A00 学徒茶歇：仅当 `inArc0 && !teaBreakGranted && stamina <= 5` 时一次性赠
     * **+2 心**（允许软溢出至 `STAMINA_CUR_CEIL`，不吞恢复锚点），置 `teaBreakGranted` 落盘并发
     * `stamina:changed`；其余 `false` 零副作用。
     */
    tryGrantApprenticeTeaBreak(inArc0: boolean): boolean {
        // 先结算离线自然恢复：离线期间已回满 >5 时不得误耗一次性茶歇并倒写覆盖。
        this.refresh();
        if (!inArc0 || this._teaBreakGranted || this._cur > 5) return false;
        const ceil = STAMINA_MAX + HEART_AD_DAILY_LIMIT * HEART_AD_GAIN;
        this._cur = Math.min(ceil, this._cur + 2);
        this._teaBreakGranted = true;
        this._host.patchSave({
            staminaCur: this._cur,
            staminaAnchorMs: this._anchor,
            teaBreakGranted: true,
        });
        this._host.saveAndNotify();
        this._host.emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
        return true;
    }

    /**
     * 买心（钱包 A 包阶梯价）。满心或余额不足 → false；否则扣币加心、推进当日计数。
     * @deprecated §3.14 v1.80：豆子买心下线（改纯广告加心）；保留仅供单测与旧调用不炸，UI 不得接。
     */
    buyHeart(): boolean {
        const now = this._host.clock();
        const today = dateKey(now);
        if (this._heartDate !== today) {
            this._heartBuys = 0;
            this._heartDate = today;
        }
        this.refresh();
        if (this._cur >= STAMINA_MAX) return false;
        const price = HEART_PRICE_LADDER[Math.min(this._heartBuys, HEART_PRICE_LADDER.length - 1)]!;
        const coins = this._host.coins;
        if (coins < price) return false;
        const nextCoins = coins - price;
        this._host.setCoins(nextCoins);
        this._heartBuys += 1;
        this._cur += 1; // 上面已保证 < MAX ⇒ 不溢出
        this._host.patchSave({
            coins: nextCoins,
            heartBuysToday: this._heartBuys,
            heartBuysDate: this._heartDate,
            staminaCur: this._cur,
            staminaAnchorMs: this._anchor,
        });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins: nextCoins });
        this._host.emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
        return true;
    }

    /**
     * 结算按星发豆（§3.14 v1.81；用户 2026-10-26 拍板）。首通/升星腿：每档各发一次、累计发放
     * （直接 3★ 与「先 1★ 再 3★」总额相同，⛔ 不计入日上限）；复刷腿未超上限走
     * {@link CLEAR_COIN_REPLAY_NORMAL}/{@link CLEAR_COIN_REPLAY_BOSS}，已超降为安慰奖（⛔ 不清零）。
     */
    grantClearCoins(stars: number, isBoss: boolean, prevStars: number, arcIndex?: number): ClearCoinGrant {
        const star = Math.max(1, Math.min(STAR_MAX, Math.floor(stars)));
        const prev = Math.max(0, Math.min(STAR_MAX, Math.floor(prevStars)));
        // 首通腿：每档各发一次（用户 2026-10-26）⇒「1★ 首通、之后 3★」与「直接 3★」总额相同。前 3 章梯次走 firstClearCoinTable。
        if (star > prev) {
            const table = firstClearCoinTable(arcIndex, isBoss);
            const cum = (n: number): number => {
                let sum = 0;
                for (let i = 0; i < n; i += 1) sum += table[i] ?? 0;
                return sum;
            };
            const coins = cum(star) - cum(prev);
            if (coins > 0) {
                const nextCoins = this._host.coins + coins;
                this._host.setCoins(nextCoins);
                this._host.patchSave({ coins: nextCoins });
                this._host.saveAndNotify();
                this._host.emit('wallet:changed', { coins: nextCoins });
            }
            const solid = (n: number): string => '★'.repeat(n) + '☆'.repeat(STAR_MAX - n);
            const lower = prev === 0 ? star - 1 : star - prev;
            const reason = prev === 0
                ? `首通 ${solid(star)} 奖励${lower > 0 ? `（含 ${lower} 档低星）` : ''}`
                : `${solid(prev)} → ${solid(star)} 补发 ${lower} 档`;
            return { coins, reason, capped: false };
        }
        const today = dateKey(this._host.clock());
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
        const nextCoins = this._host.coins + coins;
        this._host.setCoins(nextCoins);
        this._host.patchSave({
            coins: nextCoins,
            replayCoinsToday: this._replayCoins,
            replayCoinsDate: this._replayDate,
        });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins: nextCoins });
        const reason = capped
            ? `今日复刷奖励已达 ${CLEAR_COIN_REPLAY_DAILY_CAP}，仅发安慰奖`
            : `复刷奖励（今日 ${Math.min(this._replayCoins, CLEAR_COIN_REPLAY_DAILY_CAP)}/${CLEAR_COIN_REPLAY_DAILY_CAP}）`;
        return { coins, reason, capped };
    }

    // ───────────────────────────────────────────────────────────── internals

    private _persistStamina(): void {
        this._host.patchSave({ staminaCur: this._cur, staminaAnchorMs: this._anchor });
        this._host.saveAndNotify();
        this._host.emit('stamina:changed', { cur: this._cur, max: STAMINA_MAX });
    }
}
// #endregion
