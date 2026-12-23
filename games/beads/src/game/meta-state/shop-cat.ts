/**
 * ShopCat — 店猫域（Wave C2-R2 剥离自 meta-state.ts 的 `#region shop-cat-fsm` +
 * `#region cat-pet`）。纯逻辑、引擎无关；`MetaState` 经 {@link ShopCatMetaHost}
 * 单向注入日键 / 钱包 / 写档 / 事件，本模块**严禁 import `../meta-state.js`**、
 * 严禁持有 `SaveManager`、严禁与 `meta-state/` 同级互引。pure-refactor：逻辑与原实现逐行等价。
 */

import {
    SHOP_CAT_STYLE_SETS,
    SHOP_CAT_PET_REWARD_COINS,
    SHOP_CAT_PRIMARY_POSES,
    SHOP_CAT_MAX_BUBBLES_PER_SESSION,
    SHOP_CAT_IDLE_MIN_SEC,
    SHOP_CAT_IDLE_MAX_SEC,
    SHOP_CAT_EVENT_HOLD_SEC,
    SHOP_CAT_WAIT_DOOR_HOURS,
    SHOP_CAT_BUBBLES,
    type ShopCatStyleSet,
} from '../../config/tuning.js';
import { sanitizeCatAccessoryId, type BeadsMeta } from '../meta-save-schema.js';
import type { ShopCatPose, ShopCatViewData } from '../../view/meta-types.js';

/** 最小单向宿主接口（`MetaState` 结构实现）；当日键统一经 `todayKey()` 注入。 */
export interface ShopCatMetaHost {
    todayKey(): string;
    readonly coins: number;
    /** 仅更新宿主钱包余额，不写档不发事件（写档与广播由本模块按原顺序编排）。 */
    setCoins(next: number): void;
    patchSave(patch: Partial<BeadsMeta>): void;
    saveAndNotify(): void;
    emit(type: string, payload: unknown): void;
}
// #region cat-pet 店猫互动（WXG-T-1332 · P3-C2）
export class ShopCatMetaController {
    private readonly _host: ShopCatMetaHost;
    // In-memory mirrors（真源 = `BeadsMeta.cat*`；构造期默认值随即被 syncFromMeta 覆盖）。
    private _catPetDate = '';
    private _catPetDays = 0;
    private _catStyleSet: ShopCatStyleSet = 'style2';
    private _catAccessoryId: string | null = null;

    constructor(host: ShopCatMetaHost) {
        this._host = host;
    }

    /** 一次水合（供 `MetaState` 构造期与云档合并 `applyMergedMeta`）。 */
    syncFromMeta(d: BeadsMeta): void {
        this._catPetDate = d.catPetRewardDate;
        this._catPetDays = d.catPetTotalDays;
        this._catStyleSet = d.catStyleSet;
        this._catAccessoryId = d.catAccessoryId;
    }

    /** 今日是否尚未领过咪豆每日首摸 +5 豆；累计天数 ≥0 整数，不因跨日清空。 */
    get canPetCatRewardToday(): boolean { return this._catPetDate !== this._host.todayKey(); }
    get catPetTotalDays(): number { return this._catPetDays; }
    get catStyleSet(): ShopCatStyleSet { return this._catStyleSet; }
    /** 咪豆当前配饰 id（`null` = 不佩戴）。 */
    get catAccessoryId(): string | null { return this._catAccessoryId; }

    /**
     * 每日首摸咪豆奖励：今日未领 ⇒ 首摸日期 = today、累计天数 +1、加 `SHOP_CAT_PET_REWARD_COINS` 豆
     * （一次 patch 原子落档 + `wallet:changed`），派发 `cat:petted`，返回 5；同日二摸 ⇒ 零副作用返回 0。
     */
    claimCatPetReward(): number {
        const today = this._host.todayKey();
        if (this._catPetDate === today) return 0;
        this._catPetDate = today;
        this._catPetDays += 1;
        const coins = this._host.coins + SHOP_CAT_PET_REWARD_COINS;
        this._host.setCoins(coins);
        this._host.patchSave({
            catPetRewardDate: this._catPetDate,
            catPetTotalDays: this._catPetDays,
            coins,
        });
        this._host.saveAndNotify();
        this._host.emit('wallet:changed', { coins });
        this._host.emit('cat:petted', {
            rewardedCoins: SHOP_CAT_PET_REWARD_COINS,
            totalDays: this._catPetDays,
        });
        return SHOP_CAT_PET_REWARD_COINS;
    }

    /** 切换咪豆外观双套档：非法枚举 ⇒ `false` 零副作用；同值 ⇒ `true` 零写档；变更 ⇒ 写档 + `cat:style-changed`。 */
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
        this._host.patchSave({ catStyleSet: this._catStyleSet });
        this._host.saveAndNotify();
        this._host.emit('cat:style-changed', { styleSet: this._catStyleSet });
        return true;
    }

    /** 设置咪豆配饰 id（经 `sanitizeCatAccessoryId` 清洗后写档；与现值相同 ⇒ 零写档）。 */
    setCatAccessoryId(id: string | null): void {
        const clean = sanitizeCatAccessoryId(id);
        if (clean === this._catAccessoryId) return;
        this._catAccessoryId = clean;
        this._host.patchSave({ catAccessoryId: clean });
        this._host.saveAndNotify();
    }
}
// #endregion

// #region shop-cat-fsm 店猫状态机（WXG-T-1332 · P3-C2 纯逻辑 FSM）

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
 * 状态规则（spec §3.3）：冷启动 `offlineHours >= 24` ⇒ `'wait_door'`（仅由 `onPet` 触醒），否则
 * `initialPose ?? 'sunbathe'`；`tick` 仅菜单态推进事件态/气泡/闲置轮换（`SHOP_CAT_PRIMARY_POSES` 确定性切
 * **不同**姿态）；每会话气泡 ≤ `SHOP_CAT_MAX_BUBBLES_PER_SESSION` 次；`project` 就地覆写预分配缓冲槽返回同一引用。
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

    get scenePhase(): ShopCatScenePhase { return this._scenePhase; }
    get pose(): ShopCatPose { return this._pose; }
    get bubblesShownThisSession(): number { return this._bubblesShown; }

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


    /** 投影只读视图（热路径零分配）：就地覆写预分配缓冲槽返回同一引用，字段对齐 `P3-C1` 冻结的 {@link ShopCatViewData}。 */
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

    private _rollIdleSec(): number { return SHOP_CAT_IDLE_MIN_SEC + this._nextUnit() * (SHOP_CAT_IDLE_MAX_SEC - SHOP_CAT_IDLE_MIN_SEC); }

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
