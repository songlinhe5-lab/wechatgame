/**
 * `[WXG-T-1332 · P3-C2]` 镇店三花猫「咪豆」核心逻辑（spec §6 三段验收场景）。
 *
 * 覆盖：
 *  - 正常：确定性 3 姿态 FSM（`createRng(seed)`）、每日首摸 +5 豆与 `catPetTotalDays`、
 *    `canPetCatRewardToday` 跨实例回显、`catStyleSet` 切换落盘；
 *  - 边界：`offlineHours >= 24` 门限（对比 23.9）、对局/暂停挂起 `visible=false` 且计时冻结、
 *    会话气泡 ≤1 且全表 ≤12 字、`project()` 连续 20 帧同引用（热路径零分配）；
 *  - 异常：同日二摸返回 0 零加豆零事件零写档、老档/脏档清洗、双方向 CRDT 云合并、
 *    `META_SAVE_VERSION` 恒为 3。
 */

import { describe, it, expect } from 'vitest';
import { createRng, type Storage } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
    SHOP_CAT_BUBBLES,
    SHOP_CAT_BUBBLE_MAX_CHARS,
    SHOP_CAT_DEFAULT_STYLE_SET,
    SHOP_CAT_EVENT_HOLD_SEC,
    SHOP_CAT_IDLE_MAX_SEC,
    SHOP_CAT_IDLE_MIN_SEC,
    SHOP_CAT_MAX_BUBBLES_PER_SESSION,
    SHOP_CAT_PET_REWARD_COINS,
    SHOP_CAT_PRIMARY_POSES,
    SHOP_CAT_STYLE_SETS,
    SHOP_CAT_WAIT_DOOR_HOURS,
    type ShopCatStyleSet,
} from '../src/config/tuning.js';
import { MetaState, ShopCatController, dateKey } from '../src/game/meta-state.js';
import {
    CAT_ACCESSORY_ID_MAX_LEN,
    META_SAVE_VERSION,
    defaultBeadsMeta,
    normalizeBeadsMeta,
} from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';

const DAY_MS = 25 * 60 * 60 * 1000; // > 24h ⇒ 必跨本地日
const META_KEY = 'test.shopcat.meta';

interface WriteLog {
    key: string;
    kind: 'set' | 'remove';
}

function spyStorage(inner: Storage): { storage: Storage; log: WriteLog[] } {
    const log: WriteLog[] = [];
    const storage: Storage = {
        get: (k: string) => inner.get(k),
        set: (k: string, v: string) => {
            log.push({ key: k, kind: 'set' });
            inner.set(k, v);
        },
        remove: (k: string) => {
            log.push({ key: k, kind: 'remove' });
            inner.remove(k);
        },
        keys: () => inner.keys(),
        clear: () => inner.clear(),
    };
    return { storage, log };
}

function newStorage(): Storage {
    return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

interface MetaRig {
    meta: MetaState;
    events: { type: string; payload: unknown }[];
    log: WriteLog[];
    storage: Storage;
    advance(ms: number): void;
    now(): number;
}

function metaRig(startMs = new Date(2026, 11, 18, 10, 0, 0).getTime(), store?: Storage): MetaRig {
    let now = startMs;
    const events: { type: string; payload: unknown }[] = [];
    const { storage, log } = spyStorage(store ?? newStorage());
    const meta = new MetaState({
        storage,
        clock: () => now,
        emit: (type, payload) => events.push({ type, payload }),
        metaKey: META_KEY,
    });
    return {
        meta,
        events,
        log,
        storage,
        advance: (ms) => {
            now += ms;
        },
        now: () => now,
    };
}

/** 同 seed 确定性 `rng: () => number` 注入。 */
function seededRng(seed: string): () => number {
    const rng = createRng(seed);
    return () => rng.next();
}

// ═════════════════════════════ Scenario 正常主路径

describe('[WXG-T-1332] 正常主路径 · 确定性 3 姿态 FSM + 首摸 +5 豆 + 双套切换', () => {
    it('同 seed 两控制器逐拍全等且覆盖 SHOP_CAT_PRIMARY_POSES（3 姿态），切换后姿态必不同', () => {
        const a = new ShopCatController({ rng: seededRng('midou-1332') });
        const b = new ShopCatController({ rng: seededRng('midou-1332') });
        const metaA = { canPetRewardToday: true, accessoryId: null };
        const metaB = { canPetRewardToday: true, accessoryId: null };
        const seen = new Set<string>();
        let transitions = 0;

        expect(a.pose).toBe('sunbathe');
        expect(a.pose).toBe(b.pose);
        seen.add(a.pose);

        for (let i = 0; i < 600; i++) {
            const prev = a.pose;
            a.tick(0.25);
            b.tick(0.25);
            expect(a.pose, `第 ${i} 拍姿态分歧`).toBe(b.pose);
            expect(a.project(metaA)).toEqual(b.project(metaB));
            if (a.pose !== prev) {
                transitions += 1;
                expect(a.pose, '闲置轮换必须切至不同姿态').not.toBe(prev);
                expect(SHOP_CAT_PRIMARY_POSES).toContain(a.pose);
                seen.add(a.pose);
            }
        }
        // 阳性对照（K-060）：150s 内确有多轮切换，且 3 个核心姿态全被覆盖
        expect(transitions).toBeGreaterThanOrEqual(3);
        expect(Array.from(seen).sort()).toEqual(Array.from(SHOP_CAT_PRIMARY_POSES).sort());
        expect(seen.size).toBe(3);
    });

    it('脚本化 rng：闲置间隔 ∈ [5, 10] 秒、到期按确定性序列切换且不重复当前姿态', () => {
        expect(SHOP_CAT_IDLE_MIN_SEC).toBe(5);
        expect(SHOP_CAT_IDLE_MAX_SEC).toBe(10);
        // 抽值序：构造时长(0) → 选姿(0)→时长(0) → 选姿(0.5)→时长(0) → 选姿(0.5)→时长(0)
        const queue = [0, 0, 0, 0.5, 0, 0.5, 0];
        let i = 0;
        const ctrl = new ShopCatController({ rng: () => queue[i++] ?? 0 });

        expect(ctrl.pose).toBe('sunbathe');
        ctrl.tick(4.9);
        expect(ctrl.pose, '5s 未到不切换').toBe('sunbathe');
        ctrl.tick(0.1);
        expect(ctrl.pose).toBe('nap');
        ctrl.tick(4.9);
        expect(ctrl.pose).toBe('nap');
        ctrl.tick(0.1);
        expect(ctrl.pose).toBe('pounce_bead');
        ctrl.tick(4.9);
        expect(ctrl.pose).toBe('pounce_bead');
        ctrl.tick(0.1);
        expect(ctrl.pose).toBe('nap');

        // rng 脏值安全钳制进 [0, 1)：
        //  · >= 1 ⇒ 钳至 0.999999999 ⇒ idle ≈ 9.999999995s（贴近上限 10s）
        //  · NaN / <= 0 ⇒ 钳至 0 ⇒ idle = 5s（贴近下限 5s）
        for (const bad of [1, 2]) {
            const c = new ShopCatController({ rng: () => bad });
            c.tick(4.9);
            expect(c.pose, `rng=${String(bad)} 不得在 5s 前切换`).toBe('sunbathe');
            c.tick(4.9); // 累计 9.8s < 10s 上限
            expect(c.pose, `rng=${String(bad)} 不得越过 10s 上限提前切换`).toBe('sunbathe');
            c.tick(0.2); // 累计 10.0s ≥ 钳制上限
            expect(SHOP_CAT_PRIMARY_POSES).toContain(c.pose);
            expect(c.pose).not.toBe('sunbathe');
        }
        for (const bad of [Number.NaN, -0.5]) {
            const c = new ShopCatController({ rng: () => bad });
            c.tick(4.9);
            expect(c.pose, `rng=${String(bad)} 不得在 5s 前切换`).toBe('sunbathe');
            c.tick(0.1); // 累计 5.0s
            expect(SHOP_CAT_PRIMARY_POSES).toContain(c.pose);
            expect(c.pose).not.toBe('sunbathe');
        }
    });

    it('首摸 +5 豆、catPetTotalDays=1、canPetCatRewardToday=false 且重实例化回显；双套切换落盘保留', () => {
        const store = newStorage();
        const r = metaRig(undefined, store);
        expect(SHOP_CAT_PET_REWARD_COINS).toBe(5);
        expect(r.meta.canPetCatRewardToday).toBe(true);
        expect(r.meta.catPetTotalDays).toBe(0);
        expect(r.meta.catStyleSet).toBe('style2');
        expect(r.meta.catStyleSet).toBe(SHOP_CAT_DEFAULT_STYLE_SET);
        expect(r.meta.catAccessoryId).toBeNull();
        expect(r.meta.coins).toBe(0);

        const writesBefore = r.log.length;
        expect(r.meta.claimCatPetReward()).toBe(5);
        expect(r.meta.coins).toBe(5);
        expect(r.meta.catPetTotalDays).toBe(1);
        expect(r.meta.canPetCatRewardToday).toBe(false);
        expect(r.log.length - writesBefore, '首摸一次原子落档').toBe(1);
        expect(r.events.map((e) => e.type)).toEqual(['wallet:changed', 'cat:petted']);
        expect(r.events[0]!.payload).toEqual({ coins: 5 });
        expect(r.events[1]!.payload).toEqual({ rewardedCoins: 5, totalDays: 1 });

        // 双套切换（style5 落盘 + 事件；非法值与同值幂等见异常场景）
        expect(SHOP_CAT_STYLE_SETS).toContain('style5');
        expect(r.meta.setCatStyleSet('style5')).toBe(true);
        expect(r.meta.catStyleSet).toBe('style5');
        expect(r.events[r.events.length - 1]).toEqual({
            type: 'cat:style-changed',
            payload: { styleSet: 'style5' },
        });

        // 杀进程重实例化：同 storage 读回四字段与钱包
        const r2 = metaRig(r.now(), store);
        expect(r2.meta.coins).toBe(5);
        expect(r2.meta.canPetCatRewardToday).toBe(false);
        expect(r2.meta.catPetTotalDays).toBe(1);
        expect(r2.meta.catStyleSet).toBe('style5');
        expect(r2.meta.catAccessoryId).toBeNull();
    });
});

// ═════════════════════════════ Scenario 边界 / 空状态 / 越界输入

describe('[WXG-T-1332] 边界 · 24h 归来、对局挂起、会话气泡 ≤1 与 project 零分配', () => {
    it('offlineHours=24 ⇒ wait_door（对比 23.9 ⇒ sunbathe）；wait_door 仅由摸猫唤醒', () => {
        expect(SHOP_CAT_WAIT_DOOR_HOURS).toBe(24);
        expect(new ShopCatController({ rng: () => 0, offlineHours: 24 }).pose).toBe('wait_door');
        expect(new ShopCatController({ rng: () => 0, offlineHours: 23.9 }).pose).toBe('sunbathe');
        expect(new ShopCatController({ rng: () => 0, initialPose: 'nap' }).pose).toBe('nap');

        const waiting = new ShopCatController({ rng: () => 0, offlineHours: 30 });
        waiting.tick(120);
        expect(waiting.pose, 'wait_door 不参与闲置轮换').toBe('wait_door');

        const meta = { canPetRewardToday: false, accessoryId: null };
        waiting.onPet(0); // 被摸醒（今日已领 ⇒ rewardedCoins=0）
        expect(waiting.pose).toBe('sunbathe');
        expect(waiting.bubblesShownThisSession).toBe(1);
        expect(waiting.project(meta).bubbleText).toBe(SHOP_CAT_BUBBLES.waitDoor);
    });

    it('对局/暂停挂起：play/pause 下 visible=false 且 tick 不推进事件/气泡/闲置计时', () => {
        const meta = { canPetRewardToday: true, accessoryId: null };

        const ev = new ShopCatController({ rng: () => 0 });
        ev.notifyEvent('celebrate');
        expect(ev.project(meta).visible).toBe(true);
        expect(ev.project(meta).pose).toBe('celebrate');
        ev.setScenePhase('play');
        expect(ev.project(meta).visible).toBe(false);
        ev.tick(SHOP_CAT_EVENT_HOLD_SEC * 4);
        expect(ev.pose, '对局态事件计时冻结').toBe('celebrate');
        ev.setScenePhase('pause');
        expect(ev.project(meta).visible).toBe(false);
        ev.tick(SHOP_CAT_EVENT_HOLD_SEC * 4);
        expect(ev.pose, '暂停态事件计时冻结').toBe('celebrate');
        ev.setScenePhase('menu');
        expect(ev.project(meta).visible).toBe(true);
        ev.tick(SHOP_CAT_EVENT_HOLD_SEC + 0.01);
        expect(ev.pose).toBe('sunbathe');

        const pet = new ShopCatController({ rng: () => 0 });
        pet.onPet(5); // pounce_bead（2.5s）+ petReward 气泡（2.5s）
        pet.setScenePhase('play');
        pet.tick(3);
        expect(pet.pose).toBe('pounce_bead');
        expect(pet.project(meta).bubbleText).toBe(SHOP_CAT_BUBBLES.petReward);
        pet.setScenePhase('menu');
        pet.tick(SHOP_CAT_EVENT_HOLD_SEC - 0.1);
        expect(pet.pose).toBe('pounce_bead');
        expect(pet.project(meta).bubbleText).toBe(SHOP_CAT_BUBBLES.petReward);
        pet.tick(0.2);
        expect(pet.pose).toBe('sunbathe');
        expect(pet.project(meta).bubbleText).toBeNull();

        // tick 非正数 / 非有限 / 闲置计时挂起核对
        const idle = new ShopCatController({ rng: () => 0 }); // idle = 5s
        idle.setScenePhase('play');
        idle.tick(10);
        idle.setScenePhase('menu');
        idle.tick(0);
        idle.tick(-3);
        idle.tick(Number.NaN);
        expect(idle.pose).toBe('sunbathe');
        idle.tick(4.9);
        expect(idle.pose).toBe('sunbathe');
        idle.tick(0.1);
        expect(idle.pose).not.toBe('sunbathe');
    });

    it('连续摸猫 3 次：会话气泡恰 1 次、全表短句 ≤ 12 字、倒计时到期归 null 且此后不再冒泡', () => {
        expect(SHOP_CAT_MAX_BUBBLES_PER_SESSION).toBe(1);
        expect(SHOP_CAT_BUBBLE_MAX_CHARS).toBe(12);
        for (const text of Object.values(SHOP_CAT_BUBBLES)) {
            expect(Array.from(text).length, `短句超长：${text}`).toBeLessThanOrEqual(12);
            expect(Array.from(text).length).toBeLessThanOrEqual(SHOP_CAT_BUBBLE_MAX_CHARS);
        }

        const meta = { canPetRewardToday: true, accessoryId: null };
        const c = new ShopCatController({ rng: () => 0 });
        c.onPet(5);
        expect(c.bubblesShownThisSession).toBe(1);
        expect(c.project(meta).bubbleText).toBe(SHOP_CAT_BUBBLES.petReward);
        c.onPet(5);
        c.onPet(0);
        expect(c.bubblesShownThisSession, '会话气泡 ≤ 1').toBe(1);
        expect(c.project(meta).bubbleText).toBe(SHOP_CAT_BUBBLES.petReward);
        c.tick(SHOP_CAT_EVENT_HOLD_SEC + 0.1);
        expect(c.project(meta).bubbleText, '气泡到期终态归 null').toBeNull();
        c.onPet(0);
        expect(c.bubblesShownThisSession).toBe(1);
        expect(c.project(meta).bubbleText, '本会话此后不再冒任何气泡').toBeNull();

        // 非首摸（rewardedCoins=0）且非 wait_door ⇒ petGreeting
        const greet = new ShopCatController({ rng: () => 0 });
        greet.onPet(0);
        expect(greet.bubblesShownThisSession).toBe(1);
        expect(greet.project({ canPetRewardToday: false, accessoryId: null }).bubbleText).toBe(
            SHOP_CAT_BUBBLES.petGreeting,
        );

        // notifyEvent 只切姿态不冒气泡；到期回落 sunbathe
        const notified = new ShopCatController({ rng: () => 0 });
        notified.notifyEvent('new-work');
        expect(notified.pose).toBe('tilt_inspect');
        expect(notified.project(meta).bubbleText).toBeNull();
        notified.tick(SHOP_CAT_EVENT_HOLD_SEC - 0.1);
        expect(notified.pose).toBe('tilt_inspect');
        notified.tick(0.2);
        expect(notified.pose).toBe('sunbathe');
        notified.notifyEvent('celebrate');
        expect(notified.pose).toBe('celebrate');
        notified.tick(SHOP_CAT_EVENT_HOLD_SEC + 0.01);
        expect(notified.pose).toBe('sunbathe');
        expect(notified.bubblesShownThisSession).toBe(0);
    });

    it('project() 连续 20 帧返回同一对象引用且字段随状态更新（热路径零分配）', () => {
        const c = new ShopCatController({ rng: () => 0 });
        const meta = { canPetRewardToday: true, accessoryId: 'scarf-winter' };
        const first = c.project(meta);
        expect(first).toEqual({
            visible: true,
            pose: 'sunbathe',
            frameIndex: 0,
            accessoryId: 'scarf-winter',
            bubbleText: null,
            canPetRewardToday: true,
        });
        expect(Object.keys(first).sort()).toEqual([
            'accessoryId',
            'bubbleText',
            'canPetRewardToday',
            'frameIndex',
            'pose',
            'styleSet', // 2026-12-18 P3-C4：project({ styleSet? }) 就地写入 ⇒ 键恒在（值可为 undefined）
            'visible',
        ]);

        c.onPet(5);
        let last = first;
        for (let i = 0; i < 20; i++) {
            const v = c.project({
                canPetRewardToday: i % 2 === 0,
                accessoryId: i % 2 === 0 ? 'scarf-winter' : null,
            });
            expect(v, `第 ${i} 帧必须复用同一缓冲引用`).toBe(first);
            last = v;
        }
        expect(last).toBe(first);
        // 第 19 帧（奇数）最后一次写入的字段
        expect(first.visible).toBe(true);
        expect(first.pose).toBe('pounce_bead');
        expect(first.frameIndex).toBe(0);
        expect(first.accessoryId).toBeNull();
        expect(first.bubbleText).toBe(SHOP_CAT_BUBBLES.petReward);
        expect(first.canPetRewardToday).toBe(false);
    });
});

// ═════════════════════════════ Scenario 异常 / 不兼容状态

describe('[WXG-T-1332] 异常 · 同日二摸、老档/脏档清洗、双方向 CRDT 合并与版本守卫', () => {
    it('同日二摸返回 0、零加豆、零事件、零写档；跨日重置且累计天数不丢', () => {
        const r = metaRig();
        expect(r.meta.claimCatPetReward()).toBe(5);
        const coinsAfter = r.meta.coins;
        const writesAfter = r.log.length;
        const eventsAfter = r.events.length;

        expect(r.meta.claimCatPetReward()).toBe(0);
        expect(r.meta.coins).toBe(coinsAfter);
        expect(r.meta.catPetTotalDays).toBe(1);
        expect(r.meta.canPetCatRewardToday).toBe(false);
        expect(r.log.length, '零写档').toBe(writesAfter);
        expect(r.events.length, '零 wallet:changed / cat:petted 新事件').toBe(eventsAfter);

        // 阳性对照（K-060）：跨日后恢复可领、累计天数 +1、豆数增量恰 +5
        r.advance(DAY_MS);
        expect(r.meta.canPetCatRewardToday).toBe(true);
        expect(r.meta.catPetTotalDays, '跨日不自动清零累计天数').toBe(1);
        expect(r.meta.claimCatPetReward()).toBe(5);
        expect(r.meta.coins).toBe(coinsAfter + 5);
        expect(r.meta.catPetTotalDays).toBe(2);
        expect(r.events.slice(eventsAfter).map((e) => e.type)).toEqual(['wallet:changed', 'cat:petted']);
    });

    it('setCatStyleSet：非法枚举返 false 零副作用；同值幂等零写档零事件；合法变更写档', () => {
        const r = metaRig();
        const w0 = r.log.length;
        expect(r.meta.setCatStyleSet('style5')).toBe(true);
        expect(r.meta.catStyleSet).toBe('style5');
        expect(r.log.length - w0).toBe(1);
        expect(r.events[r.events.length - 1]).toEqual({
            type: 'cat:style-changed',
            payload: { styleSet: 'style5' },
        });

        const w1 = r.log.length;
        const e1 = r.events.length;
        expect(r.meta.setCatStyleSet('style5'), '相同值幂等返 true').toBe(true);
        expect(r.log.length, '幂等零写档').toBe(w1);
        expect(r.events.length, '幂等零事件').toBe(e1);

        for (const bad of ['style9', '', null, 42] as unknown[]) {
            expect(r.meta.setCatStyleSet(bad as ShopCatStyleSet)).toBe(false);
            expect(r.meta.catStyleSet).toBe('style5');
        }
        expect(r.log.length).toBe(w1);
        expect(r.events.length).toBe(e1);

        expect(r.meta.setCatStyleSet('style2')).toBe(true);
        expect(r.meta.catStyleSet).toBe('style2');
    });

    it('setCatAccessoryId：清洗裁剪 ≤32 字符、空/非字符串回 null、幂等零写档', () => {
        const r = metaRig();
        expect(r.meta.catAccessoryId).toBeNull();
        const w0 = r.log.length;
        r.meta.setCatAccessoryId('   ');
        r.meta.setCatAccessoryId(null);
        r.meta.setCatAccessoryId(42 as unknown as string);
        expect(r.meta.catAccessoryId).toBeNull();
        expect(r.log.length, '清洗后仍为 null ⇒ 零写档').toBe(w0);

        r.meta.setCatAccessoryId('  scarf-winter  ');
        expect(r.meta.catAccessoryId).toBe('scarf-winter');
        expect(r.log.length - w0).toBe(1);
        const w1 = r.log.length;
        r.meta.setCatAccessoryId('scarf-winter');
        expect(r.log.length).toBe(w1);

        const long = 'a'.repeat(CAT_ACCESSORY_ID_MAX_LEN + 10);
        r.meta.setCatAccessoryId(long);
        expect(Array.from(r.meta.catAccessoryId ?? '').length).toBe(CAT_ACCESSORY_ID_MAX_LEN);
        expect(r.meta.catAccessoryId).toBe('a'.repeat(32));
    });

    it('META_SAVE_VERSION 保持 3（不升版）', () => {
        expect(META_SAVE_VERSION).toBe(3);
        expect(defaultBeadsMeta().version).toBe(3);
    });

    it('缺失 4 字段的老档：回落默认值、changed=true 且不丢其他字段；完好档 changed=false', () => {
        const fresh = defaultBeadsMeta();
        expect(normalizeBeadsMeta(fresh).changed, '完好档零回写').toBe(false);

        const legacy = { ...fresh } as unknown as Record<string, unknown>;
        legacy['coins'] = 77;
        legacy['signinClaims'] = 4;
        legacy['nickname'] = '小豆';
        delete legacy['catPetRewardDate'];
        delete legacy['catPetTotalDays'];
        delete legacy['catStyleSet'];
        delete legacy['catAccessoryId'];

        const norm = normalizeBeadsMeta(legacy);
        expect(norm.changed, '缺字段须回写').toBe(true);
        expect(norm.meta.version).toBe(3);
        expect(norm.meta.catPetRewardDate).toBe('');
        expect(norm.meta.catPetTotalDays).toBe(0);
        expect(norm.meta.catStyleSet).toBe('style2');
        expect(norm.meta.catAccessoryId).toBeNull();
        // 不丢任何既有字段
        expect(norm.meta.coins).toBe(77);
        expect(norm.meta.signinClaims).toBe(4);
        expect(norm.meta.nickname).toBe('小豆');
        expect(norm.meta.ownedSkinIds).toEqual(fresh.ownedSkinIds);
        expect(norm.meta.ownedBeadStyleIds).toEqual(fresh.ownedBeadStyleIds);
        expect(norm.meta.dailyClearedDate).toBe(fresh.dailyClearedDate);
        expect(norm.meta.artisanOrderUids).toEqual(fresh.artisanOrderUids);
    });

    it('脏档清洗：非法 catStyleSet/负数天数/非字符串配饰/非法日期逐字段降级', () => {
        const dirty = {
            ...defaultBeadsMeta(),
            catPetRewardDate: 123,
            catPetTotalDays: -5,
            catStyleSet: 'style9',
            catAccessoryId: ['not-string'],
        } as unknown as Record<string, unknown>;
        const norm = normalizeBeadsMeta(dirty);
        expect(norm.changed).toBe(true);
        expect(norm.meta.catPetRewardDate).toBe('');
        expect(norm.meta.catPetTotalDays).toBe(0);
        expect(norm.meta.catStyleSet).toBe('style2');
        expect(norm.meta.catAccessoryId).toBeNull();

        // 合法值通过 + 小数取整 + 空白配饰降级 null
        const mixed = normalizeBeadsMeta({
            ...defaultBeadsMeta(),
            catPetRewardDate: '2026-12-18',
            catPetTotalDays: 3.9,
            catStyleSet: 'style5',
            catAccessoryId: '   ',
        });
        expect(mixed.meta.catPetRewardDate).toBe('2026-12-18');
        expect(mixed.meta.catPetTotalDays).toBe(3);
        expect(mixed.meta.catStyleSet).toBe('style5');
        expect(mixed.meta.catAccessoryId).toBeNull();
        expect(mixed.changed).toBe(true); // 3.9→3 与其余缺省变化均须回写

        // 超长配饰按字符裁剪至 32
        const trimmed = normalizeBeadsMeta({
            ...defaultBeadsMeta(),
            catAccessoryId: 'b'.repeat(40),
        });
        expect(trimmed.meta.catAccessoryId).toBe('b'.repeat(32));
        expect(trimmed.changed).toBe(true);
    });

    it('mergeBeadsMeta 双方向 CRDT：较新日期胜出、totalDays 取 max、styleSet/accessory LWW', () => {
        const base = defaultBeadsMeta();
        const local = {
            ...base,
            catPetRewardDate: '2026-12-17',
            catPetTotalDays: 9,
            catStyleSet: 'style2' as const,
            catAccessoryId: 'scarf-local',
        };
        const remote = {
            ...base,
            catPetRewardDate: '2026-12-18',
            catPetTotalDays: 4,
            catStyleSet: 'style5' as const,
            catAccessoryId: 'scarf-remote',
        };

        // remote 较新 ⇒ 日期较新（remote）/ 天数 max=9 / 风格与配饰取 remote
        const rFresher = mergeBeadsMeta(local, remote, { localUpdatedAt: 100, remoteUpdatedAt: 200 });
        expect(rFresher.catPetRewardDate).toBe('2026-12-18');
        expect(rFresher.catPetTotalDays).toBe(9);
        expect(rFresher.catStyleSet).toBe('style5');
        expect(rFresher.catAccessoryId).toBe('scarf-remote');

        // local 较新 ⇒ 日期仍取较新 remote / 天数仍 max / 风格与配饰取 local
        const lFresher = mergeBeadsMeta(local, remote, { localUpdatedAt: 300, remoteUpdatedAt: 200 });
        expect(lFresher.catPetRewardDate).toBe('2026-12-18');
        expect(lFresher.catPetTotalDays).toBe(9);
        expect(lFresher.catStyleSet).toBe('style2');
        expect(lFresher.catAccessoryId).toBe('scarf-local');

        // 反向日期：local 日期更新时不依赖 fresher，仍取较新日期
        const out = mergeBeadsMeta(
            { ...local, catPetRewardDate: '2026-12-19' },
            remote,
            { localUpdatedAt: 100, remoteUpdatedAt: 200 },
        );
        expect(out.catPetRewardDate).toBe('2026-12-19');
        expect(out.catPetTotalDays).toBe(9);
        expect(out.catStyleSet).toBe('style5');

        // 空侧不清零另一侧日期；一侧从未领过也不污染 max
        const oneSided = mergeBeadsMeta(
            { ...base, catPetRewardDate: '', catPetTotalDays: 0 },
            { ...base, catPetRewardDate: '2026-12-18', catPetTotalDays: 2 },
            { localUpdatedAt: 500, remoteUpdatedAt: 100 },
        );
        expect(oneSided.catPetRewardDate).toBe('2026-12-18');
        expect(oneSided.catPetTotalDays).toBe(2);
    });

    it('applyMergedMeta 将 4 字段装载进 MetaState 镜像（今日已领后摸猫返 0）', () => {
        const r = metaRig();
        r.meta.applyMergedMeta({
            ...defaultBeadsMeta(),
            coins: 88,
            catPetRewardDate: dateKey(r.now()),
            catPetTotalDays: 6,
            catStyleSet: 'style5',
            catAccessoryId: 'bell',
        });
        expect(r.meta.coins).toBe(88);
        expect(r.meta.canPetCatRewardToday).toBe(false);
        expect(r.meta.catPetTotalDays).toBe(6);
        expect(r.meta.catStyleSet).toBe('style5');
        expect(r.meta.catAccessoryId).toBe('bell');
        expect(r.meta.claimCatPetReward()).toBe(0);
    });
});
