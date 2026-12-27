/**
 * `[WXG-T-1333 · P3-C3]` 16 枚工坊手艺印章册、每日备料单与运营留存埋点（spec §6 三段验收场景）。
 *
 * 覆盖：
 *  - 正常：16 枚印章表（4 册×4 枚，逐条明细合计 525 豆）与阈值判定、解锁自动发豆 + 克制红点 +
 *    `markStampsRead` 清零、确定性备料 3 任务（互异）、单日 3 条领取 20 豆/条、7 天集满周宝箱
 *    +100 豆并重置步进、`AnalyticsFeature` 8 条留存事件透传；
 *  - 边界/空状态/越界：跨日断签不清零、日换 1 次且换后 3 条仍互异、无广告位 `canSwapTaskAd=false`、
 *    领箱后 CRDT 防旧设备 `7` 回退；
 *  - 异常/不兼容：重复解锁/非法 id、未达标/重复领取、对已完成槽换任务均零副作用，
 *    老档/脏档 `normalizeBeadsMeta` 逐字段降级，`META_SAVE_VERSION` 恒为 3。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  EventBus,
  type EventMap,
  type GameServices,
  type Storage,
} from '@wxgame/framework';
import {
  BEADS_AD_PLACEMENTS,
  isPlacementAdUsable,
  resolveBeadsPlatformConfig,
} from '../src/config/ad-placements.js';
import {
  CRAFT_STAMPS,
  DAILY_PREP_SWAP_AD_DAILY_LIMIT,
  DAILY_PREP_TASK_COUNT,
  DAILY_PREP_TASK_POOL,
  DAILY_PREP_TASK_REWARD_COINS,
  DAILY_PREP_WEEKLY_CHEST_COINS,
  DAILY_PREP_WEEKLY_TARGET,
  type DailyPrepTaskDef,
  type DailyPrepTaskKind,
} from '../src/config/tuning.js';
import {
  buildDailyPrepViewData,
  buildStampsViewData,
  evaluateStampUnlockIds,
  pickDailyPrepTasks,
  type StampEvalFacts,
} from '../src/systems/daily-challenge.js';
import { MetaState, dateKey } from '../src/game/meta-state.js';
import {
  META_SAVE_VERSION,
  defaultBeadsMeta,
  normalizeBeadsMeta,
} from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { AnalyticsFeature } from '../src/features/analytics-feature.js';

const META_KEY = 'test.stamps-prep.meta';
const PLACEMENT = BEADS_AD_PLACEMENTS.dailyPrepSwap;
const ALL_KINDS: readonly DailyPrepTaskKind[] = [
  'clear_level',
  'clear_3star',
  'combo_lv2',
  'place_beads',
  'pet_cat',
  'daily_clear',
  'zen_clear',
  'artisan_order',
];

interface WriteLog {
  readonly key: string;
  readonly kind: 'set' | 'remove';
}

function spyStorage(): { storage: Storage; log: WriteLog[] } {
  const map = new Map<string, string>();
  const log: WriteLog[] = [];
  const storage: Storage = {
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => {
      log.push({ key: k, kind: 'set' });
      map.set(k, v);
    },
    remove: (k: string) => {
      log.push({ key: k, kind: 'remove' });
      map.delete(k);
    },
    clear: () => map.clear(),
    keys: () => Array.from(map.keys()),
  };
  return { storage, log };
}

interface MetaRig {
  readonly meta: MetaState;
  readonly events: { type: string; payload: unknown }[];
  readonly log: WriteLog[];
  readonly storage: Storage;
  /** 归零后的累计写档计数（构造期装载写档不计入）。 */
  writes(): number;
  setDay(dayIndex: number): void;
  today(): string;
}

function metaRig(options?: { storage?: Storage; startDay?: number }): MetaRig {
  const { log } = spyStorage();
  const raw = options?.storage ?? spyStorage().storage;
  const storage: Storage = {
    get: (k: string) => raw.get(k),
    set: (k: string, v: string) => {
      log.push({ key: k, kind: 'set' });
      raw.set(k, v);
    },
    remove: (k: string) => {
      log.push({ key: k, kind: 'remove' });
      raw.remove(k);
    },
    clear: () => raw.clear(),
    keys: () => raw.keys(),
  };
  let dayIndex = options?.startDay ?? 0;
  const clock = (): number => new Date(2026, 11, 18 + dayIndex, 10, 0, 0).getTime();
  const events: { type: string; payload: unknown }[] = [];
  const meta = new MetaState({
    storage,
    clock,
    emit: (type, payload) => events.push({ type, payload }),
    metaKey: META_KEY,
  });
  const baseline = log.length;
  return {
    meta,
    events,
    log,
    storage,
    writes: () => log.length - baseline,
    setDay: (n) => {
      dayIndex = n;
    },
    today: () => dateKey(clock()),
  };
}

function fullFacts(overrides: Partial<StampEvalFacts> = {}): StampEvalFacts {
  return {
    clearedLevels: 10,
    totalStars: 100,
    ownedMatCount: 3,
    ownedBeadStyleCount: 4,
    maxComboTierReached: 3,
    artisanOrderCount: 5,
    hasDailyClear: true,
    catPetTotalDays: 7,
    signinClaims: 7,
    weeklyChestClaims: 1,
    ...overrides,
  };
}

function zeroFacts(overrides: Partial<StampEvalFacts> = {}): StampEvalFacts {
  return {
    clearedLevels: 0,
    totalStars: 0,
    ownedMatCount: 0,
    ownedBeadStyleCount: 0,
    maxComboTierReached: 0,
    artisanOrderCount: 0,
    hasDailyClear: false,
    catPetTotalDays: 0,
    signinClaims: 0,
    weeklyChestClaims: 0,
    ...overrides,
  };
}

/** 找到某日 slot 指定、target 大于 1 的备料任务（用于测试“未完成进度被换槽归零”）。 */
function findDateWithMultiTargetSlot(): { key: string; slot: number; task: DailyPrepTaskDef } {
  for (let day = 18; day <= 31; day += 1) {
    const key = `2026-12-${day}`;
    const tasks = pickDailyPrepTasks(key);
    for (let slot = 0; slot < tasks.length; slot += 1) {
      if (tasks[slot]!.target > 1) return { key, slot, task: tasks[slot]! };
    }
  }
  throw new Error('未找到 target > 1 的备料任务日期');
}

/** 以 `2026-12-DD` 的 DD 反推 rig 的 dayIndex（基准为 18 日）。 */
function dayIndexForKey(key: string): number {
  return Number(key.split('-')[2]) - 18;
}

// ═══════════════════════════════════════════ 正常主路径

describe('[WXG-T-1333] 正常主路径 · 16 枚印章 + 每日备料单 + 周宝箱 + 埋点', () => {
  it('CRAFT_STAMPS 严格 16 枚（四册各 4 枚、id 唯一、20–50 豆、逐条明细合计 525 豆）', () => {
    expect(CRAFT_STAMPS).toHaveLength(16);
    expect(CRAFT_STAMPS.map((s) => s.id)).toEqual([
      'first_clear',
      'arc_master_1',
      'star_collector_30',
      'star_collector_100',
      'first_mat',
      'mat_collector_3',
      'bead_collector_2',
      'bead_collector_4',
      'combo_lv3',
      'artisan_first',
      'artisan_5',
      'daily_first',
      'cat_first_pet',
      'cat_friend_7',
      'signin_week',
      'prep_chest_1',
    ]);
    const ids = new Set(CRAFT_STAMPS.map((s) => s.id));
    expect(ids.size).toBe(16);
    const byCategory: Record<string, number> = { progress: 0, collection: 0, craft: 0, companion: 0 };
    let total = 0;
    for (const stamp of CRAFT_STAMPS) {
      expect(stamp.title.trim()).not.toBe('');
      expect(stamp.desc.trim()).not.toBe('');
      expect(stamp.rewardCoins).toBeGreaterThanOrEqual(20);
      expect(stamp.rewardCoins).toBeLessThanOrEqual(50);
      byCategory[stamp.category] += 1;
      total += stamp.rewardCoins;
    }
    expect(byCategory).toEqual({ progress: 4, collection: 4, craft: 4, companion: 4 });
    // 逐条明细合计 = 525 豆（spec §3.2 逐条奖励为准；汇总「515」为规划笔误，已在回报登记）。
    expect(total).toBe(525);
  });

  it('DAILY_PREP_TASK_POOL 8 条顺手任务（互异、20 豆/条、零付费/广告任务）与常量口径', () => {
    expect(DAILY_PREP_TASK_COUNT).toBe(3);
    expect(DAILY_PREP_TASK_REWARD_COINS).toBe(20);
    expect(DAILY_PREP_WEEKLY_TARGET).toBe(7);
    expect(DAILY_PREP_WEEKLY_CHEST_COINS).toBe(100);
    expect(DAILY_PREP_SWAP_AD_DAILY_LIMIT).toBe(1);

    expect(DAILY_PREP_TASK_POOL).toHaveLength(8);
    const ids = new Set(DAILY_PREP_TASK_POOL.map((t) => t.id));
    expect(ids.size).toBe(8);
    expect(Array.from(new Set(DAILY_PREP_TASK_POOL.map((t) => t.kind))).sort()).toEqual(
      Array.from(ALL_KINDS).sort(),
    );
    for (const task of DAILY_PREP_TASK_POOL) {
      expect(task.rewardCoins).toBe(20);
      expect(task.target).toBeGreaterThan(0);
      expect(task.title.trim()).not.toBe('');
      // ⛔ 禁止消费道具/看广告类任务
      expect(task.title).not.toContain('广告');
      expect(task.title).not.toContain('道具');
      expect(task.id).not.toContain('ad');
    }
    expect(DAILY_PREP_TASK_POOL.map((t) => t.id)).toEqual([
      'prep_clear_2',
      'prep_3star_1',
      'prep_combo_lv2',
      'prep_place_80',
      'prep_pet_cat',
      'prep_daily_1',
      'prep_zen_1',
      'prep_artisan_1',
    ]);
    const place = DAILY_PREP_TASK_POOL.find((t) => t.id === 'prep_place_80')!;
    expect(place.kind).toBe('place_beads');
    expect(place.target).toBe(80);
  });

  it('广告位注册 daily-prep-swap 并经 isPlacementAdUsable 位级守卫（D-9）', () => {
    expect(PLACEMENT).toBe('daily-prep-swap');
    expect(resolveBeadsPlatformConfig({ adUnitIds: { 'daily-prep-swap': ' adunit-prep ' } }).adUnitIds).toEqual({
      'daily-prep-swap': 'adunit-prep',
    });
    // 非小游戏/能力未声明 ⇒ 放行（Node/Web 演示语义）
    expect(isPlacementAdUsable(null, PLACEMENT)).toBe(true);
    expect(isPlacementAdUsable(undefined, PLACEMENT)).toBe(true);
    // 宿主显式声明无激励 API ⇒ 不可用
    expect(isPlacementAdUsable({ rewardedAdAvailable: false } as GameServices, PLACEMENT)).toBe(false);
    // 真小游戏宿主按位查询（空 adUnitId ⇒ false；有值 ⇒ true）
    const makeServices = (enabled: boolean): GameServices =>
      ({
        platform: { isMiniGame: true },
        capabilities: { ads: { isPlacementEnabled: () => enabled } },
      }) as unknown as GameServices;
    expect(isPlacementAdUsable(makeServices(false), PLACEMENT)).toBe(false);
    expect(isPlacementAdUsable(makeServices(true), PLACEMENT)).toBe(true);
  });

  it('evaluateStampUnlockIds 逐条阈值边界、按 CRAFT_STAMPS 顺序返回且不重复已解锁', () => {
    expect(evaluateStampUnlockIds(zeroFacts(), new Set())).toEqual([]);
    // 每枚阈值 at / just-below
    expect(evaluateStampUnlockIds(fullFacts(), new Set())).toEqual(CRAFT_STAMPS.map((s) => s.id));

    const one = (overrides: Partial<StampEvalFacts>): string[] =>
      evaluateStampUnlockIds(zeroFacts(overrides), new Set());
    expect(one({ clearedLevels: 1 })).toEqual(['first_clear']);
    expect(one({ clearedLevels: 10 })).toEqual(['first_clear', 'arc_master_1']);
    expect(one({ totalStars: 29 })).toEqual([]);
    expect(one({ totalStars: 30 })).toEqual(['star_collector_30']);
    expect(one({ totalStars: 100 })).toEqual(['star_collector_30', 'star_collector_100']);
    expect(one({ ownedMatCount: 1 })).toEqual([]);
    expect(one({ ownedMatCount: 2 })).toEqual(['first_mat']);
    expect(one({ ownedMatCount: 3 })).toEqual(['first_mat', 'mat_collector_3']);
    expect(one({ ownedBeadStyleCount: 2 })).toEqual(['bead_collector_2']);
    expect(one({ ownedBeadStyleCount: 4 })).toEqual(['bead_collector_2', 'bead_collector_4']);
    expect(one({ maxComboTierReached: 2 })).toEqual([]);
    expect(one({ maxComboTierReached: 3 })).toEqual(['combo_lv3']);
    expect(one({ artisanOrderCount: 1 })).toEqual(['artisan_first']);
    expect(one({ artisanOrderCount: 5 })).toEqual(['artisan_first', 'artisan_5']);
    expect(one({ hasDailyClear: true })).toEqual(['daily_first']);
    expect(one({ catPetTotalDays: 1 })).toEqual(['cat_first_pet']);
    expect(one({ catPetTotalDays: 7 })).toEqual(['cat_first_pet', 'cat_friend_7']);
    expect(one({ signinClaims: 7 })).toEqual(['signin_week']);
    expect(one({ weeklyChestClaims: 1 })).toEqual(['prep_chest_1']);

    // 已解锁过滤：返回尚未解锁的新达成且仍按 CRAFT_STAMPS 顺序
    const already = new Set(['first_clear', 'artisan_5']);
    const next = evaluateStampUnlockIds(fullFacts(), already);
    expect(next).toHaveLength(14);
    expect(next).not.toContain('first_clear');
    expect(next).not.toContain('artisan_5');
    expect(next[0]).toBe('arc_master_1');
    // 脏事实（NaN / 负数）不误触发
    expect(evaluateStampUnlockIds(zeroFacts({ clearedLevels: Number.NaN, totalStars: -10 }), new Set())).toEqual([]);
  });

  it('pickDailyPrepTasks 确定性抽 3 条互异任务（日期归一化等价、换槽 0/1/2 取第 4 条互异）', () => {
    for (let day = 18; day <= 28; day += 1) {
      const key = `2026-12-${day}`;
      const tasks = pickDailyPrepTasks(key);
      expect(tasks).toHaveLength(3);
      expect(new Set(tasks.map((t) => t.id)).size).toBe(3);
      for (const task of tasks) expect(DAILY_PREP_TASK_POOL).toContain(task);
      expect(pickDailyPrepTasks(key)).toEqual(tasks);
    }
    // 补零归一化等价：2026-12-6 ≡ 2026-12-06
    expect(pickDailyPrepTasks('2026-12-6')).toEqual(pickDailyPrepTasks('2026-12-06'));
    // 非法日期不抛错且确定
    expect(pickDailyPrepTasks('dirty-date')).toEqual(pickDailyPrepTasks('dirty-date'));

    const key = '2026-12-18';
    const base = pickDailyPrepTasks(key);
    for (const slot of [0, 1, 2] as const) {
      const swapped = pickDailyPrepTasks(key, slot);
      expect(new Set(swapped.map((t) => t.id)).size).toBe(3);
      for (let i = 0; i < 3; i += 1) {
        if (i === slot) {
          expect(swapped[i]!.id).not.toBe(base[i]!.id);
          expect(base.map((t) => t.id)).not.toContain(swapped[i]!.id);
        } else {
          expect(swapped[i]).toBe(base[i]);
        }
      }
      expect(pickDailyPrepTasks(key, slot)).toEqual(swapped);
    }
    // 非法槽号视作未换
    expect(pickDailyPrepTasks(key, 3)).toEqual(base);
    expect(pickDailyPrepTasks(key, -2)).toEqual(base);
    expect(pickDailyPrepTasks(key, 1.5)).toEqual(base);
  });

  it('buildStampsViewData / buildDailyPrepViewData 只读投影严格对齐冻结契约', () => {
    const emptyView = buildStampsViewData(new Set(), new Set());
    expect(emptyView.items).toHaveLength(16);
    expect(emptyView.unlockedCount).toBe(0);
    expect(emptyView.totalCount).toBe(16);
    expect(emptyView.hasUnread).toBe(false);
    for (let i = 0; i < CRAFT_STAMPS.length; i += 1) {
      const def = CRAFT_STAMPS[i]!;
      const item = emptyView.items[i]!;
      expect(item.id).toBe(def.id);
      expect(item.category).toBe(def.category);
      expect(item.title).toBe(def.title);
      expect(item.desc).toBe(def.desc);
      expect(item.rewardCoins).toBe(def.rewardCoins);
      expect(item.unlocked).toBe(false);
      expect(item.isNew).toBe(false);
    }

    const unlocked = new Set(CRAFT_STAMPS.map((s) => s.id));
    const unread = new Set(['first_clear', 'prep_chest_1']);
    const fullView = buildStampsViewData(unlocked, unread);
    expect(fullView.unlockedCount).toBe(16);
    expect(fullView.hasUnread).toBe(true);
    expect(fullView.items.filter((it) => it.isNew).map((it) => it.id)).toEqual(['first_clear', 'prep_chest_1']);
    // unread 里未解锁的脏 id 不点亮 isNew
    const partial = buildStampsViewData(new Set(['first_clear']), new Set(['first_clear', 'arc_master_1']));
    expect(partial.hasUnread).toBe(true);
    expect(partial.items.find((it) => it.id === 'arc_master_1')!.isNew).toBe(false);
    const ghost = buildStampsViewData(new Set(), new Set(['first_clear']));
    expect(ghost.hasUnread).toBe(false);
    expect(ghost.items.every((it) => !it.isNew)).toBe(true);

    // 每日备料项目投影
    const today = '2026-12-18';
    const defs = pickDailyPrepTasks(today);
    const fresh = buildDailyPrepViewData(today, [0, 0, 0], [false, false, false], -1, 0, true);
    expect(fresh.dateKey).toBe(today);
    expect(fresh.tasks).toEqual(
      defs.map((d) => ({
        id: d.id,
        title: d.title,
        progress: 0,
        target: d.target,
        rewardCoins: 20,
        claimed: false,
        completed: false,
      })),
    );
    expect(fresh.weeklyChestStep).toBe(0);
    expect(fresh.weeklyChestTarget).toBe(7);
    expect(fresh.weeklyChestClaimable).toBe(false);
    expect(fresh.canSwapTaskAd).toBe(true);

    // 无广告位 / 已换槽 / 全部完成 ⇒ canSwapTaskAd=false
    expect(buildDailyPrepViewData(today, [0, 0, 0], [false, false, false], -1, 0, false).canSwapTaskAd).toBe(false);
    expect(buildDailyPrepViewData(today, [0, 0, 0], [false, false, false], 0, 0, true).canSwapTaskAd).toBe(false);
    expect(
      buildDailyPrepViewData(
        today,
        [defs[0]!.target, defs[1]!.target, defs[2]!.target],
        [false, false, false],
        -1,
        0,
        true,
      ).canSwapTaskAd,
    ).toBe(false);
    expect(
      buildDailyPrepViewData(today, [0, 0, 0], [true, true, true], -1, 0, true).canSwapTaskAd,
    ).toBe(false);
    // 步进达 7 ⇒ weeklyChestClaimable=true
    const ready = buildDailyPrepViewData(
      today,
      [defs[0]!.target, 0, 0],
      [false, true, false],
      -1,
      7,
      true,
    );
    expect(ready.weeklyChestStep).toBe(7);
    expect(ready.weeklyChestClaimable).toBe(true);
    expect(ready.tasks[0]!.completed).toBe(true);
    expect(ready.tasks[0]!.claimed).toBe(false);
    expect(ready.tasks[1]!.completed).toBe(false);
    expect(ready.tasks[1]!.claimed).toBe(true);
    expect(ready.canSwapTaskAd).toBe(true);
    // 换槽投影取第 4 条
    const swappedView = buildDailyPrepViewData(today, [0, 0, 0], [false, false, false], 1, 0, true);
    expect(swappedView.tasks.map((t) => t.id)).toEqual(pickDailyPrepTasks(today, 1).map((t) => t.id));
  });

  it('MetaState: 依次达成 16 枚印章，unlockStamps 自动发豆 525 + 红点 + markStampsRead 清零', () => {
    const r = metaRig();
    const facts = fullFacts();
    const ids = evaluateStampUnlockIds(facts, new Set());
    expect(ids).toHaveLength(16);

    const res = r.meta.unlockStamps(ids);
    expect(res.newlyUnlocked).toEqual(ids);
    expect(res.rewardCoins).toBe(525);
    expect(r.meta.coins).toBe(525);
    expect(r.meta.unlockedStampIds).toEqual(ids);
    expect(r.meta.hasUnreadStamps).toBe(true);
    expect(r.writes()).toBe(1);

    // 事件：wallet:changed 一次 + 逐枚 stamp:unlocked（含 stampId/category/rewardCoins）
    expect(r.events[0]).toEqual({ type: 'wallet:changed', payload: { coins: 525 } });
    const stampEvents = r.events.filter((e) => e.type === 'stamp:unlocked');
    expect(stampEvents).toHaveLength(16);
    for (let i = 0; i < CRAFT_STAMPS.length; i += 1) {
      const def = CRAFT_STAMPS[i]!;
      expect(stampEvents[i]!.payload).toEqual({
        stampId: def.id,
        category: def.category,
        rewardCoins: def.rewardCoins,
      });
    }
    expect(r.meta.saveManager.data.unlockedStampIds).toEqual(ids);
    expect(r.meta.saveManager.data.unreadStampIds).toEqual(ids);

    const view = r.meta.getStampsViewData();
    expect(view.unlockedCount).toBe(16);
    expect(view.totalCount).toBe(16);
    expect(view.hasUnread).toBe(true);
    expect(view.items.filter((it) => it.isNew)).toHaveLength(16);

    const before = r.events.length;
    const writesBefore = r.writes();
    r.meta.markStampsRead();
    expect(r.meta.hasUnreadStamps).toBe(false);
    expect(r.writes() - writesBefore).toBe(1);
    expect(r.events.length).toBe(before);
    const readView = r.meta.getStampsViewData();
    expect(readView.hasUnread).toBe(false);
    expect(readView.items.every((it) => !it.isNew)).toBe(true);
    // 幂等：非空才清空，已读后再调零写档
    const writesAfterRead = r.writes();
    r.meta.markStampsRead();
    expect(r.writes()).toBe(writesAfterRead);

    // 新进度只补发新印章的豆（解锁流程与 evaluateStampUnlockIds 联动）
    const r2 = metaRig();
    const first = r2.meta.unlockStamps(evaluateStampUnlockIds(zeroFacts({ clearedLevels: 1 }), new Set()));
    expect(first.newlyUnlocked).toEqual(['first_clear']);
    expect(first.rewardCoins).toBe(20);
    expect(r2.meta.coins).toBe(20);
    const second = r2.meta.unlockStamps(
      evaluateStampUnlockIds(
        { ...zeroFacts(), clearedLevels: 1, totalStars: 30 },
        new Set(r2.meta.unlockedStampIds),
      ),
    );
    expect(second.newlyUnlocked).toEqual(['star_collector_30']);
    expect(second.rewardCoins).toBe(40);
    expect(r2.meta.coins).toBe(60);
    expect(r2.meta.unlockedStampIds).toEqual(['first_clear', 'star_collector_30']);
  });

  it('MetaState: 每日备料 3 任务连续 7 天 → 领 20 豆/条 + 周宝箱 +100 豆并重置步进', () => {
    const r = metaRig();
    const expectedTotal = 7 * 3 * DAILY_PREP_TASK_REWARD_COINS;
    let coins = 0;

    for (let day = 0; day < 7; day += 1) {
      r.setDay(day);
      const today = r.today();
      const view = r.meta.getDailyPrepViewData(true);
      expect(view.dateKey).toBe(today);
      expect(view.weeklyChestStep).toBe(day);
      expect(view.weeklyChestClaimable).toBe(false);
      expect(view.canSwapTaskAd).toBe(true);
      const expectedTasks = pickDailyPrepTasks(today, -1);
      expect(view.tasks.map((t) => t.id)).toEqual(expectedTasks.map((t) => t.id));

      // 3 条任务逐条推进至 target
      for (let slot = 0; slot < DAILY_PREP_TASK_COUNT; slot += 1) {
        const task = expectedTasks[slot]!;
        expect(r.meta.recordDailyPrepEvent(task.kind, task.target)).toBe(true);
      }
      const completedView = r.meta.getDailyPrepViewData(true);
      expect(completedView.tasks.every((t) => t.completed)).toBe(true);
      expect(completedView.weeklyChestStep).toBe(day + 1);
      // 同日重复推进不重复计步且钳在 target
      const progressBefore = completedView.tasks.map((t) => t.progress);
      expect(r.meta.recordDailyPrepEvent(expectedTasks[0]!.kind, 1)).toBe(false);
      expect(r.meta.getDailyPrepViewData(true).tasks.map((t) => t.progress)).toEqual(progressBefore);
      expect(r.meta.getDailyPrepViewData(true).weeklyChestStep).toBe(day + 1);

      // 逐槽领取 20 豆 + 事件
      for (let slot = 0; slot < DAILY_PREP_TASK_COUNT; slot += 1) {
        const task = expectedTasks[slot]!;
        const evBefore = r.events.length;
        expect(r.meta.claimDailyPrepTask(slot)).toBe(20);
        coins += 20;
        expect(r.meta.coins).toBe(coins);
        expect(r.events.slice(evBefore)).toEqual([
          { type: 'wallet:changed', payload: { coins } },
          {
            type: 'daily_prep:claimed',
            payload: { dateKey: today, taskId: task.id, slot, rewardCoins: 20 },
          },
        ]);
        // 重复领取返回 0 零副作用
        const writes = r.writes();
        const evs = r.events.length;
        expect(r.meta.claimDailyPrepTask(slot)).toBe(0);
        expect(r.meta.coins).toBe(coins);
        expect(r.writes()).toBe(writes);
        expect(r.events.length).toBe(evs);
      }
      const claimedView = r.meta.getDailyPrepViewData(true);
      expect(claimedView.tasks.every((t) => t.claimed && t.completed)).toBe(true);
      expect(claimedView.canSwapTaskAd).toBe(false);
    }

    // 7 天集满 ⇒ 周宝箱可领
    const chestView = r.meta.getDailyPrepViewData(true);
    expect(chestView.weeklyChestStep).toBe(7);
    expect(chestView.weeklyChestTarget).toBe(7);
    expect(chestView.weeklyChestClaimable).toBe(true);
    expect(r.events.filter((e) => e.type === 'daily_prep:weekly_chest')).toHaveLength(0);

    const evBeforeChest = r.events.length;
    expect(r.meta.claimDailyPrepWeeklyChest()).toBe(100);
    coins += 100;
    expect(r.meta.coins).toBe(expectedTotal + 100);
    expect(r.meta.coins).toBe(coins);
    expect(r.events.slice(evBeforeChest)).toEqual([
      { type: 'wallet:changed', payload: { coins } },
      {
        type: 'daily_prep:weekly_chest',
        payload: {
          rewardCoins: 100,
          totalClaims: 1,
          powerupGrant: expect.objectContaining({
            type: 'randomRestore',
            outcome: expect.objectContaining({ added: 1, convertedCoins: 0, blockedByBudget: false }),
          }),
        },
      },
    ]);
    expect(r.meta.powerupInventory.randomRestore).toBe(1);
    const resetView = r.meta.getDailyPrepViewData(true);
    expect(resetView.weeklyChestStep).toBe(0);
    expect(resetView.weeklyChestClaimable).toBe(false);
    expect(r.meta.saveManager.data.weeklyChestClaims).toBe(1);

    // 重复领箱返回 0 零副作用
    const writes = r.writes();
    const evs = r.events.length;
    expect(r.meta.claimDailyPrepWeeklyChest()).toBe(0);
    expect(r.meta.coins).toBe(coins);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);

    // 领箱事实可驱动 prep_chest_1 印章（+40 豆）
    const stampIds = evaluateStampUnlockIds(
      zeroFacts({ weeklyChestClaims: r.meta.saveManager.data.weeklyChestClaims }),
      new Set(),
    );
    expect(stampIds).toEqual(['prep_chest_1']);
    const unlocked = r.meta.unlockStamps(stampIds);
    expect(unlocked.rewardCoins).toBe(40);
    expect(r.meta.coins).toBe(coins + 40);
  });

  it('AnalyticsFeature 复用 iaaParams 透传 8 条留存事件（零 undefined 泄漏、dispose 退订）', () => {
    const events = new EventBus<EventMap>();
    const track = vi.fn();
    const services = {
      events,
      capabilities: {
        analytics: { track, reportError: vi.fn() },
      },
    } as unknown as GameServices;
    const feature = new AnalyticsFeature();
    feature.init({ services, shrinkBakeCache: () => {} });

    const samples: Array<{ type: string; payload: Record<string, unknown> }> = [
      { type: 'cat:petted', payload: { rewardedCoins: 5, totalDays: 2 } },
      { type: 'cat:style-changed', payload: { styleSet: 'style5' } },
      { type: 'stamp:unlocked', payload: { stampId: 'first_clear', category: 'progress', rewardCoins: 20 } },
      {
        type: 'daily_prep:claimed',
        payload: { dateKey: '2026-12-18', taskId: 'prep_clear_2', slot: 0, rewardCoins: 20 },
      },
      { type: 'daily_prep:weekly_chest', payload: { rewardCoins: 100, totalClaims: 1 } },
      {
        type: 'daily_prep:swapped',
        payload: { dateKey: '2026-12-18', slot: 0, newTaskId: 'prep_pet_cat', dropped: undefined },
      },
      { type: 'signin:claimed', payload: { day: 0, coins: 10, hearts: 0 } },
      { type: 'wallet:changed', payload: { coins: 120 } },
    ];
    for (const s of samples) events.emit(s.type, s.payload);

    expect(track).toHaveBeenCalledTimes(8);
    for (const s of samples) {
      const expected: Record<string, string | number | boolean> = {};
      for (const key of Object.keys(s.payload)) {
        const value = s.payload[key];
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          expected[key] = value;
        }
      }
      expect(track).toHaveBeenCalledWith(s.type, expected);
    }
    // 所有参数零 undefined
    for (const call of track.mock.calls) {
      const params = call[1] as Record<string, unknown>;
      for (const v of Object.values(params)) expect(v).not.toBeUndefined();
    }

    feature.dispose();
    events.emit('wallet:changed', { coins: 999 });
    expect(track).toHaveBeenCalledTimes(8);
  });

  it('MetaState 事件接入 EventBus 后经 AnalyticsFeature 透传（集成正向对照）', () => {
    const events = new EventBus<EventMap>();
    const track = vi.fn();
    const services = {
      events,
      capabilities: { analytics: { track, reportError: vi.fn() } },
    } as unknown as GameServices;
    new AnalyticsFeature().init({ services, shrinkBakeCache: () => {} });

    const { storage } = spyStorage();
    const meta = new MetaState({
      storage,
      clock: () => new Date(2026, 11, 18, 10, 0, 0).getTime(),
      emit: (type, payload) => events.emit(type, payload),
      metaKey: META_KEY,
    });
    meta.unlockStamps(['first_clear']);
    expect(track).toHaveBeenCalledWith('wallet:changed', { coins: 20 });
    expect(track).toHaveBeenCalledWith('stamp:unlocked', {
      stampId: 'first_clear',
      category: 'progress',
      rewardCoins: 20,
    });
  });
});

// ═══════════════════════════════════════════ 边界 / 空状态 / 越界输入

describe('[WXG-T-1333] 边界 · 跨日断签不清零 · 日换 1 次 · CRDT 防回退', () => {
  it('跨日（含断签 3 天）仅重置当日进度/领取/换槽，周宝箱步进保留', () => {
    const r = metaRig();
    // 第 0 天：换槽 + 完成 3 条并领取，步进 +1
    const day0 = r.today();
    expect(r.meta.swapDailyPrepTask(1)).toBe(true);
    const tasks0 = pickDailyPrepTasks(day0, 1);
    for (let slot = 0; slot < 3; slot += 1) {
      expect(r.meta.recordDailyPrepEvent(tasks0[slot]!.kind, tasks0[slot]!.target)).toBe(true);
      expect(r.meta.claimDailyPrepTask(slot)).toBe(20);
    }
    expect(r.meta.getDailyPrepViewData(true).weeklyChestStep).toBe(1);
    expect(r.meta.saveManager.data.dailyPrepDate).toBe(day0);
    expect(r.meta.saveManager.data.dailyPrepSwappedSlot).toBe(1);

    // 断签跳到 4 天后：只读投影即为新一天空态，步进保留、读操作零写档
    r.setDay(4);
    const day4 = r.today();
    expect(day4).not.toBe(day0);
    const writes = r.writes();
    const evs = r.events.length;
    const view = r.meta.getDailyPrepViewData(true);
    expect(view.dateKey).toBe(day4);
    expect(view.tasks.map((t) => t.id)).toEqual(pickDailyPrepTasks(day4, -1).map((t) => t.id));
    expect(view.tasks.every((t) => t.progress === 0 && !t.claimed && !t.completed)).toBe(true);
    expect(view.weeklyChestStep).toBe(1);
    expect(view.canSwapTaskAd).toBe(true);
    expect(r.writes(), '只读投影零写档').toBe(writes);
    expect(r.events.length, '只读投影零事件').toBe(evs);

    // 新一天未记录前领旧达标槽 ⇒ 0 且零副作用（不写档不事件）
    expect(r.meta.claimDailyPrepTask(0)).toBe(0);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);

    // 新一天记录首个事件：写入 dailyPrepDate=today，不覆盖旧周步进
    const tasks4 = pickDailyPrepTasks(day4, -1);
    expect(r.meta.recordDailyPrepEvent(tasks4[0]!.kind, tasks4[0]!.target)).toBe(true);
    expect(r.meta.saveManager.data.dailyPrepDate).toBe(day4);
    expect(r.meta.saveManager.data.dailyPrepSwappedSlot).toBe(-1);
    expect(r.meta.saveManager.data.dailyPrepProgress).toEqual([tasks4[0]!.target, 0, 0]);
    expect(r.meta.saveManager.data.dailyPrepClaimed).toEqual([false, false, false]);
    expect(r.meta.saveManager.data.dailyPrepWeeklyStep).toBe(1);

    // 补齐第 4 天 3 条 ⇒ 步进继续 +1（断签不清零口径）
    expect(r.meta.recordDailyPrepEvent(tasks4[1]!.kind, tasks4[1]!.target)).toBe(true);
    expect(r.meta.recordDailyPrepEvent(tasks4[2]!.kind, tasks4[2]!.target)).toBe(true);
    expect(r.meta.getDailyPrepViewData(true).weeklyChestStep).toBe(2);
  });

  it('换任务日限 1 次且换后 3 条仍互异；无广告位 canSwapTaskAd=false', () => {
    const r = metaRig();
    const today = r.today();
    const base = pickDailyPrepTasks(today, -1);
    expect(r.meta.getDailyPrepViewData(true).canSwapTaskAd).toBe(true);
    expect(r.meta.getDailyPrepViewData(false).canSwapTaskAd).toBe(false);

    const evBefore = r.events.length;
    expect(r.meta.swapDailyPrepTask(0)).toBe(true);
    const swapped = pickDailyPrepTasks(today, 0);
    expect(new Set(swapped.map((t) => t.id)).size).toBe(3);
    expect(swapped[0]!.id).not.toBe(base[0]!.id);
    expect(swapped[1]).toBe(base[1]);
    expect(swapped[2]).toBe(base[2]);
    expect(r.events.slice(evBefore)).toEqual([
      { type: 'daily_prep:swapped', payload: { dateKey: today, slot: 0, newTaskId: swapped[0]!.id } },
    ]);
    const view = r.meta.getDailyPrepViewData(true);
    expect(view.tasks.map((t) => t.id)).toEqual(swapped.map((t) => t.id));
    expect(view.canSwapTaskAd).toBe(false);
    expect(r.meta.saveManager.data.dailyPrepSwappedSlot).toBe(0);

    // 同日第二次换（其它槽/同槽）⇒ false 零写档零事件
    const writes = r.writes();
    const evs = r.events.length;
    expect(r.meta.swapDailyPrepTask(1)).toBe(false);
    expect(r.meta.swapDailyPrepTask(0)).toBe(false);
    expect(r.meta.swapDailyPrepTask(3)).toBe(false);
    expect(r.meta.swapDailyPrepTask(-1)).toBe(false);
    expect(r.meta.swapDailyPrepTask(1.5)).toBe(false);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);

    // 跨日后换槽额度恢复
    r.setDay(1);
    expect(r.meta.getDailyPrepViewData(true).canSwapTaskAd).toBe(true);
    expect(r.meta.swapDailyPrepTask(2)).toBe(true);
    expect(r.meta.getDailyPrepViewData(true).tasks.map((t) => t.id)).toEqual(
      pickDailyPrepTasks(r.today(), 2).map((t) => t.id),
    );
  });

  it('对已完成/已领槽调用换任务 ⇒ false 零副作用；对未完成槽换任务则进度归零', () => {
    const found = findDateWithMultiTargetSlot();
    const r = metaRig({ startDay: dayIndexForKey(found.key) });
    const key = r.today();
    expect(key).toBe(found.key);
    const tasks = pickDailyPrepTasks(key, -1);

    // 先推进该多目标槽 1 点（未完成），再换该槽 ⇒ 进度归零换新任务
    expect(r.meta.recordDailyPrepEvent(found.task.kind, 1)).toBe(true);
    expect(r.meta.getDailyPrepViewData(true).tasks[found.slot]!.progress).toBe(1);
    const beforeId = tasks[found.slot]!.id;
    expect(r.meta.swapDailyPrepTask(found.slot)).toBe(true);
    const afterSwap = r.meta.getDailyPrepViewData(true);
    expect(afterSwap.tasks[found.slot]!.progress).toBe(0);
    expect(afterSwap.tasks[found.slot]!.id).not.toBe(beforeId);
    expect(afterSwap.tasks[found.slot]!.claimed).toBe(false);

    // 另起一天：完成某槽后该槽不可换；其他槽可换但保留已完成槽进度
    const r2 = metaRig();
    const day = r2.today();
    const base = pickDailyPrepTasks(day, -1);
    expect(r2.meta.recordDailyPrepEvent(base[0]!.kind, base[0]!.target)).toBe(true);
    const writes = r2.writes();
    const evs = r2.events.length;
    expect(r2.meta.swapDailyPrepTask(0)).toBe(false);
    expect(r2.writes()).toBe(writes);
    expect(r2.events.length).toBe(evs);
    expect(r2.meta.swapDailyPrepTask(1)).toBe(true);
    const after = r2.meta.getDailyPrepViewData(true);
    expect(after.tasks[0]!.completed).toBe(true);
    expect(after.tasks[0]!.progress).toBe(base[0]!.target);
    expect(after.tasks[1]!.progress).toBe(0);
  });

  it('换任务前该槽已领 ⇒ false；未达标领奖、周宝箱未满、非法槽号均 0/false 零副作用', () => {
    const r = metaRig();
    const today = r.today();
    const tasks = pickDailyPrepTasks(today, -1);

    // 未达标领任务 ⇒ 0
    let writes = r.writes();
    let evs = r.events.length;
    let coins = r.meta.coins;
    expect(r.meta.claimDailyPrepTask(0)).toBe(0);
    expect(r.meta.claimDailyPrepTask(-1)).toBe(0);
    expect(r.meta.claimDailyPrepTask(3)).toBe(0);
    expect(r.meta.claimDailyPrepTask(1.5)).toBe(0);
    expect(r.meta.claimDailyPrepWeeklyChest()).toBe(0);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);
    expect(r.meta.coins).toBe(coins);

    // 完成并领取槽 0 后，即使进度达标也不能再换该槽
    expect(r.meta.recordDailyPrepEvent(tasks[0]!.kind, tasks[0]!.target)).toBe(true);
    expect(r.meta.claimDailyPrepTask(0)).toBe(20);
    coins = r.meta.coins;
    writes = r.writes();
    evs = r.events.length;
    expect(r.meta.swapDailyPrepTask(0)).toBe(false);
    expect(r.meta.claimDailyPrepTask(0)).toBe(0);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);
    expect(r.meta.coins).toBe(coins);

    // delta 非法 / 未命中任务类型（同日）⇒ false 零写档零事件
    const progressBefore = r.meta.saveManager.data.dailyPrepProgress.slice();
    writes = r.writes();
    evs = r.events.length;
    expect(r.meta.recordDailyPrepEvent(tasks[1]!.kind, 0)).toBe(false);
    expect(r.meta.recordDailyPrepEvent(tasks[1]!.kind, -1)).toBe(false);
    expect(r.meta.recordDailyPrepEvent(tasks[1]!.kind, Number.NaN)).toBe(false);
    const unmatched = ALL_KINDS.find((k) => k !== tasks[0]!.kind && k !== tasks[1]!.kind && k !== tasks[2]!.kind)!;
    expect(r.meta.recordDailyPrepEvent(unmatched, 1)).toBe(false);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);
    expect(r.meta.saveManager.data.dailyPrepProgress).toEqual(progressBefore);
  });

  it('CRDT: 领完周宝箱归 0 后与未领旧端（step=7）合并，防旧设备回退覆写', () => {
    const base = defaultBeadsMeta();
    const claimed = {
      ...base,
      weeklyChestClaims: 1,
      dailyPrepWeeklyStep: 0,
      dailyPrepWeeklyStampedDate: '2026-12-18',
      dailyPrepDate: '2026-12-18',
    };
    const stale = {
      ...base,
      weeklyChestClaims: 0,
      dailyPrepWeeklyStep: 7,
      dailyPrepWeeklyStampedDate: '2026-12-17',
      dailyPrepDate: '2026-12-17',
      dailyPrepProgress: [9, 9, 9] as [number, number, number],
      dailyPrepClaimed: [true, true, true] as [boolean, boolean, boolean],
    };
    // 旧端更新时间更晚也必须保持已领侧归 0，不被旧设备 7 覆写
    const m1 = mergeBeadsMeta(claimed, stale, { localUpdatedAt: 1000, remoteUpdatedAt: 5000 });
    expect(m1.weeklyChestClaims).toBe(1);
    expect(m1.dailyPrepWeeklyStep).toBe(0);
    const m2 = mergeBeadsMeta(stale, claimed, { localUpdatedAt: 5000, remoteUpdatedAt: 1000 });
    expect(m2.weeklyChestClaims).toBe(1);
    expect(m2.dailyPrepWeeklyStep).toBe(0);

    // 领取次数相等 ⇒ 步进取 max；周计步日期取较新
    const a = { ...base, weeklyChestClaims: 2, dailyPrepWeeklyStep: 3, dailyPrepWeeklyStampedDate: '2026-12-17' };
    const b = { ...base, weeklyChestClaims: 2, dailyPrepWeeklyStep: 5, dailyPrepWeeklyStampedDate: '2026-12-18' };
    const m3 = mergeBeadsMeta(a, b, { localUpdatedAt: 100, remoteUpdatedAt: 200 });
    expect(m3.weeklyChestClaims).toBe(2);
    expect(m3.dailyPrepWeeklyStep).toBe(5);
    expect(m3.dailyPrepWeeklyStampedDate).toBe('2026-12-18');
    const m4 = mergeBeadsMeta(b, a, { localUpdatedAt: 100, remoteUpdatedAt: 200 });
    expect(m4.dailyPrepWeeklyStampedDate).toBe('2026-12-18');
    expect(m4.dailyPrepWeeklyStep).toBe(5);
  });

  it('CRDT: 印章并集/LWW 过滤，备料同日逐槽合并与跨日取较新日期侧', () => {
    const base = defaultBeadsMeta();
    const local = {
      ...base,
      unlockedStampIds: ['first_clear', 'arc_master_1'],
      unreadStampIds: ['first_clear'],
      dailyPrepDate: '2026-12-18',
      dailyPrepProgress: [1, 0, 2] as [number, number, number],
      dailyPrepClaimed: [false, true, false] as [boolean, boolean, boolean],
      dailyPrepSwappedSlot: 0,
    };
    const remote = {
      ...base,
      unlockedStampIds: ['arc_master_1', 'combo_lv3'],
      unreadStampIds: ['combo_lv3', 'ghost_stamp'],
      dailyPrepDate: '2026-12-18',
      dailyPrepProgress: [2, 0, 1] as [number, number, number],
      dailyPrepClaimed: [true, false, false] as [boolean, boolean, boolean],
      dailyPrepSwappedSlot: 2,
    };
    const localFresh = mergeBeadsMeta(local, remote, { localUpdatedAt: 2000, remoteUpdatedAt: 1000 });
    expect(localFresh.unlockedStampIds).toEqual(['first_clear', 'arc_master_1', 'combo_lv3']);
    expect(localFresh.unreadStampIds).toEqual(['first_clear']);
    expect(localFresh.dailyPrepProgress).toEqual([2, 0, 2]);
    expect(localFresh.dailyPrepClaimed).toEqual([true, true, false]);
    expect(localFresh.dailyPrepSwappedSlot).toBe(0);

    const remoteFresh = mergeBeadsMeta(local, remote, { localUpdatedAt: 1000, remoteUpdatedAt: 2000 });
    // 远端未读 LWW 胜出，但未解锁的脏 id 被过滤掉
    expect(remoteFresh.unreadStampIds).toEqual(['combo_lv3']);
    expect(remoteFresh.dailyPrepSwappedSlot).toBe(2);

    // 仅一侧非 -1 ⇒ 取非 -1，不随较新侧丢失
    const localNoSwap = { ...local, dailyPrepSwappedSlot: -1 };
    const remoteNoSwap = { ...remote, dailyPrepSwappedSlot: -1 };
    expect(
      mergeBeadsMeta(localNoSwap, remote, { localUpdatedAt: 5000, remoteUpdatedAt: 1000 }).dailyPrepSwappedSlot,
    ).toBe(2);
    expect(
      mergeBeadsMeta(local, remoteNoSwap, { localUpdatedAt: 1000, remoteUpdatedAt: 5000 }).dailyPrepSwappedSlot,
    ).toBe(0);
    expect(
      mergeBeadsMeta(localNoSwap, remoteNoSwap, { localUpdatedAt: 1000, remoteUpdatedAt: 5000 }).dailyPrepSwappedSlot,
    ).toBe(-1);

    // 跨日取较新日期侧（不混入旧日数据）
    const oldDay = {
      ...base,
      dailyPrepDate: '2026-12-17',
      dailyPrepProgress: [9, 9, 9] as [number, number, number],
      dailyPrepClaimed: [true, true, true] as [boolean, boolean, boolean],
      dailyPrepSwappedSlot: 2,
    };
    const newDay = {
      ...base,
      dailyPrepDate: '2026-12-18',
      dailyPrepProgress: [1, 0, 0] as [number, number, number],
      dailyPrepClaimed: [false, false, false] as [boolean, boolean, boolean],
      dailyPrepSwappedSlot: -1,
    };
    const merged = mergeBeadsMeta(oldDay, newDay, { localUpdatedAt: 2000, remoteUpdatedAt: 1000 });
    expect(merged.dailyPrepDate).toBe('2026-12-18');
    expect(merged.dailyPrepProgress).toEqual([1, 0, 0]);
    expect(merged.dailyPrepClaimed).toEqual([false, false, false]);
    expect(merged.dailyPrepSwappedSlot).toBe(-1);
    const merged2 = mergeBeadsMeta(newDay, oldDay, { localUpdatedAt: 1000, remoteUpdatedAt: 2000 });
    expect(merged2.dailyPrepDate).toBe('2026-12-18');
    expect(merged2.dailyPrepProgress).toEqual([1, 0, 0]);
  });
});

// ═══════════════════════════════════════════ 异常 / 不兼容状态

describe('[WXG-T-1333] 异常/不兼容 · 重复解锁 · 老档脏档降级', () => {
  it('重复解锁/非法 id 返回 0 且零加豆零写档零事件', () => {
    const r = metaRig();
    const writes = r.writes();
    const evs = r.events.length;
    const invalid = r.meta.unlockStamps(['bogus', '', 123 as unknown as string]);
    expect(invalid).toEqual({ newlyUnlocked: [], rewardCoins: 0 });
    expect(r.meta.coins).toBe(0);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);

    // 单次调用内重复 id 去重
    const dedup = r.meta.unlockStamps(['first_clear', 'first_clear', 'bogus']);
    expect(dedup).toEqual({ newlyUnlocked: ['first_clear'], rewardCoins: 20 });
    expect(r.meta.coins).toBe(20);
    expect(r.meta.unlockedStampIds).toEqual(['first_clear']);

    // 再次解锁同一枚 ⇒ 0 零副作用
    const w2 = r.writes();
    const e2 = r.events.length;
    expect(r.meta.unlockStamps(['first_clear', 'nope'])).toEqual({ newlyUnlocked: [], rewardCoins: 0 });
    expect(r.meta.coins).toBe(20);
    expect(r.writes()).toBe(w2);
    expect(r.events.length).toBe(e2);
  });

  it('META_SAVE_VERSION 保持 3；缺失 9 字段老档补齐默认且不丢既有字段', () => {
    expect(META_SAVE_VERSION).toBe(3);
    const fresh = defaultBeadsMeta();
    expect(fresh.version).toBe(3);
    expect(normalizeBeadsMeta(fresh).changed).toBe(false);

    const legacy = { ...fresh } as unknown as Record<string, unknown>;
    legacy['coins'] = 77;
    legacy['signinClaims'] = 4;
    legacy['nickname'] = '小豆';
    legacy['artisanOrderUids'] = ['L00001'];
    legacy['catPetTotalDays'] = 2;
    for (const key of [
      'unlockedStampIds',
      'unreadStampIds',
      'weeklyChestClaims',
      'dailyPrepDate',
      'dailyPrepProgress',
      'dailyPrepClaimed',
      'dailyPrepSwappedSlot',
      'dailyPrepWeeklyStep',
      'dailyPrepWeeklyStampedDate',
    ]) {
      delete legacy[key];
    }
    const norm = normalizeBeadsMeta(legacy);
    expect(norm.changed, '缺 9 字段须回写').toBe(true);
    expect(norm.meta.version).toBe(3);
    expect(norm.meta.unlockedStampIds).toEqual([]);
    expect(norm.meta.unreadStampIds).toEqual([]);
    expect(norm.meta.weeklyChestClaims).toBe(0);
    expect(norm.meta.dailyPrepDate).toBe('');
    expect(norm.meta.dailyPrepProgress).toEqual([0, 0, 0]);
    expect(norm.meta.dailyPrepClaimed).toEqual([false, false, false]);
    expect(norm.meta.dailyPrepSwappedSlot).toBe(-1);
    expect(norm.meta.dailyPrepWeeklyStep).toBe(0);
    expect(norm.meta.dailyPrepWeeklyStampedDate).toBe('');
    // 既有字段零丢失
    expect(norm.meta.coins).toBe(77);
    expect(norm.meta.signinClaims).toBe(4);
    expect(norm.meta.nickname).toBe('小豆');
    expect(norm.meta.artisanOrderUids).toEqual(['L00001']);
    expect(norm.meta.catPetTotalDays).toBe(2);
    expect(norm.meta.catStyleSet).toBe(fresh.catStyleSet);
    expect(norm.meta.catAccessoryId).toBe(fresh.catAccessoryId);
  });

  it('脏档逐字段降级修复（负进度/越界槽号/非法印章/超上限步进）', () => {
    const dirty = {
      ...defaultBeadsMeta(),
      unlockedStampIds: [123, '', 'first_clear', 'first_clear', 'bogus', 'arc_master_1'],
      unreadStampIds: ['first_clear', 'arc_master_1', 'not_unlocked', 42],
      weeklyChestClaims: -5,
      dailyPrepDate: 123,
      dailyPrepProgress: [-1, 2.9, 'x'],
      dailyPrepClaimed: [true, 'yes', 0],
      dailyPrepSwappedSlot: 5,
      dailyPrepWeeklyStep: 99,
      dailyPrepWeeklyStampedDate: 7,
    } as unknown as Record<string, unknown>;
    const norm = normalizeBeadsMeta(dirty);
    expect(norm.changed).toBe(true);
    expect(norm.meta.unlockedStampIds).toEqual(['first_clear', 'arc_master_1']);
    expect(norm.meta.unreadStampIds).toEqual(['first_clear', 'arc_master_1']);
    expect(norm.meta.weeklyChestClaims).toBe(0);
    expect(norm.meta.dailyPrepDate).toBe('');
    expect(norm.meta.dailyPrepProgress).toEqual([0, 2, 0]);
    expect(norm.meta.dailyPrepClaimed).toEqual([true, false, false]);
    expect(norm.meta.dailyPrepSwappedSlot).toBe(-1);
    expect(norm.meta.dailyPrepWeeklyStep).toBe(7);
    expect(norm.meta.dailyPrepWeeklyStampedDate).toBe('');

    // 合法值通过（小数取整、槽 2 合法、步进钳 7、未读仅收已解锁子集）
    const mixed = normalizeBeadsMeta({
      ...defaultBeadsMeta(),
      unlockedStampIds: ['prep_chest_1', 'first_clear'],
      unreadStampIds: ['prep_chest_1', 'arc_master_1'],
      weeklyChestClaims: 3.9,
      dailyPrepDate: '2026-12-18',
      dailyPrepProgress: [3.9, 0, 80],
      dailyPrepClaimed: [true, true, false],
      dailyPrepSwappedSlot: 2,
      dailyPrepWeeklyStep: 7,
      dailyPrepWeeklyStampedDate: '2026-12-18',
    });
    expect(mixed.meta.unlockedStampIds).toEqual(['prep_chest_1', 'first_clear']);
    expect(mixed.meta.unreadStampIds).toEqual(['prep_chest_1']);
    expect(mixed.meta.weeklyChestClaims).toBe(3);
    expect(mixed.meta.dailyPrepDate).toBe('2026-12-18');
    expect(mixed.meta.dailyPrepProgress).toEqual([3, 0, 80]);
    expect(mixed.meta.dailyPrepClaimed).toEqual([true, true, false]);
    expect(mixed.meta.dailyPrepSwappedSlot).toBe(2);
    expect(mixed.meta.dailyPrepWeeklyStep).toBe(7);
    expect(mixed.meta.dailyPrepWeeklyStampedDate).toBe('2026-12-18');
  });

  it('老档/脏档经 MetaState 装载降级并持久化，重实例化回显；applyMergedMeta 同步 9 字段', () => {
    const { storage, log } = spyStorage();
    const legacy = { ...defaultBeadsMeta() } as unknown as Record<string, unknown>;
    legacy['coins'] = 33;
    delete legacy['unlockedStampIds'];
    delete legacy['dailyPrepProgress'];
    storage.set(META_KEY, JSON.stringify(legacy));

    const r = metaRig({ storage });
    expect(r.meta.coins).toBe(33);
    expect(r.meta.unlockedStampIds).toEqual([]);
    expect(r.meta.hasUnreadStamps).toBe(false);
    expect(r.meta.getDailyPrepViewData(true).tasks.every((t) => t.progress === 0 && !t.claimed)).toBe(true);
    expect(log.length).toBeGreaterThan(0);

    // 写入有效状态后重实例化回显（含红点未读与备料进度）
    const r2 = metaRig();
    r2.meta.unlockStamps(['first_clear', 'daily_first']);
    const today = r2.today();
    const tasks = pickDailyPrepTasks(today, -1);
    expect(r2.meta.recordDailyPrepEvent(tasks[0]!.kind, 1)).toBe(true);
    const reloaded = new MetaState({
      storage: r2.storage,
      clock: () => new Date(2026, 11, 18, 10, 0, 0).getTime(),
      metaKey: META_KEY,
    });
    expect(reloaded.unlockedStampIds).toEqual(['first_clear', 'daily_first']);
    expect(reloaded.hasUnreadStamps).toBe(true);
    expect(reloaded.getDailyPrepViewData(true).tasks[0]!.progress).toBe(1);

    // applyMergedMeta 同步印章与备料单全部字段
    const r3 = metaRig();
    const now = r3.today();
    const mergedDoc = {
      ...defaultBeadsMeta(),
      coins: 88,
      unlockedStampIds: ['first_clear'],
      unreadStampIds: ['first_clear'],
      weeklyChestClaims: 1,
      dailyPrepDate: now,
      dailyPrepProgress: [2, 1, 0] as [number, number, number],
      dailyPrepClaimed: [false, true, false] as [boolean, boolean, boolean],
      dailyPrepSwappedSlot: 1,
      dailyPrepWeeklyStep: 4,
      dailyPrepWeeklyStampedDate: now,
    };
    r3.meta.applyMergedMeta(mergedDoc);
    expect(r3.meta.coins).toBe(88);
    expect(r3.meta.unlockedStampIds).toEqual(['first_clear']);
    expect(r3.meta.hasUnreadStamps).toBe(true);
    const view = r3.meta.getDailyPrepViewData(true);
    expect(view.dateKey).toBe(now);
    expect(view.weeklyChestStep).toBe(4);
    expect(view.tasks[1]!.claimed).toBe(true);
    expect(view.tasks[0]!.progress).toBe(2);
    expect(view.canSwapTaskAd).toBe(false);
  });

  it('缺省空态：新档无印章无红点、备料单无任务进度、空槽越界操作零副作用', () => {
    const r = metaRig();
    const stamps = r.meta.getStampsViewData();
    expect(stamps.unlockedCount).toBe(0);
    expect(stamps.hasUnread).toBe(false);
    expect(r.meta.unlockedStampIds).toEqual([]);
    expect(stamps.items).toHaveLength(16);

    const prep = r.meta.getDailyPrepViewData(true);
    expect(prep.tasks).toHaveLength(3);
    expect(prep.tasks.every((t) => t.progress === 0 && !t.completed && !t.claimed)).toBe(true);
    expect(prep.weeklyChestStep).toBe(0);
    expect(prep.weeklyChestClaimable).toBe(false);
    expect(prep.canSwapTaskAd).toBe(true);

    const writes = r.writes();
    const evs = r.events.length;
    expect(r.meta.claimDailyPrepTask(99)).toBe(0);
    expect(r.meta.swapDailyPrepTask(-99)).toBe(false);
    expect(r.meta.claimDailyPrepWeeklyChest()).toBe(0);
    expect(r.writes()).toBe(writes);
    expect(r.events.length).toBe(evs);
  });
});
