/**
 * WXG-T-1449 · Beads 背包经济轻循环专项单测（spec §6）。
 * 覆盖：每日挑战 Day 3/7 连胜投放、备料周宝箱投放、7 日周预算 220/240、超预算拦截不阻断发豆、
 * 同日复刷幂等、满仓折 20 豆、`buyPowerupToInventory` 原子防误买（单型3/总8/余额不足/非法 type）。
 */

import { describe, expect, it } from 'vitest';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  DAILY_PREP_WEEKLY_CHEST_COINS,
  DAILY_PREP_WEEKLY_CHEST_POWERUP,
  DAILY_STREAK_POWERUP_DROPS,
} from '../src/config/tuning/daily-challenge.js';
import {
  POWERUP_INV_CAP_PER_TYPE,
  POWERUP_INV_CAP_TOTAL,
  POWERUP_OVERFLOW_CONVERT_COINS,
  POWERUP_WEEKLY_BUDGET_COINS,
  powerupBuyPrice,
  type AllPowerupType,
} from '../src/config/tuning/gameplay-powerups.js';
import { defaultBeadsMeta, type BeadsMeta } from '../src/game/meta-save-schema.js';
import { MetaState } from '../src/game/meta-state.js';
import { totalInventoryCount, weeklyBudgetUsed } from '../src/systems/powerup-inventory.js';

const dayMs = (y: number, m: number, d: number): number => new Date(y, m - 1, d, 12, 0, 0).getTime();

function createMeta(initialClockMs = dayMs(2026, 12, 21), metaKey = 'test.inv.loop'): {
  meta: MetaState;
  events: Array<{ type: string; payload: unknown }>;
  setClock: (ms: number) => void;
} {
  let now = initialClockMs;
  const events: Array<{ type: string; payload: unknown }> = [];
  const storage = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
  const meta = new MetaState({
    storage,
    clock: () => now,
    emit: (type, payload) => events.push({ type, payload }),
    metaKey,
  });
  return { meta, events, setClock: (ms) => { now = ms; } };
}

describe('WXG-T-1449 免费投放映射与周经济闭环', () => {
  it('投放真源表与周预算 290 <= 300 一致', () => {
    expect(DAILY_STREAK_POWERUP_DROPS).toEqual({ 3: 'trayRestore', 7: 'hourglass' });
    expect(DAILY_PREP_WEEKLY_CHEST_POWERUP).toBe('randomRestore');
    const sum =
      powerupBuyPrice(DAILY_STREAK_POWERUP_DROPS[3]!) +
      powerupBuyPrice(DAILY_STREAK_POWERUP_DROPS[7]!) +
      powerupBuyPrice(DAILY_PREP_WEEKLY_CHEST_POWERUP);
    expect(sum).toBe(290);
    expect(sum).toBeLessThanOrEqual(POWERUP_WEEKLY_BUDGET_COINS);
  });

  it('正常主路径：Day 3 + Day 7 + 周宝箱累计耗 290<=300，随后囤货购买不占免费预算', () => {
    const { meta, events, setClock } = createMeta(dayMs(2026, 12, 21), 'test.inv.loop.normal');
    // 预置连胜 2 天（昨日通关）→ 今日首通即第 3 天
    meta.applyMergedMeta({
      ...defaultBeadsMeta(),
      coins: 400,
      dailyClearedDate: '2026-12-20',
      dailyStreak: 2,
      dailyPrepWeeklyStep: 7,
    } as BeadsMeta);

    const d3 = meta.recordDailyClear('2026-12-21', 500);
    expect(d3.firstClearToday).toBe(true);
    expect(d3.cycleDay).toBe(3);
    expect(d3.powerupGrant?.type).toBe('trayRestore');
    expect(d3.powerupGrant?.outcome.added).toBe(1);
    expect(meta.powerupInventory.trayRestore).toBe(1);

    // 推进至 Day 7（同 7 日滚动窗内：2026-12-25）
    setClock(dayMs(2026, 12, 25));
    meta.applyMergedMeta({
      ...meta.saveManager.data,
      dailyClearedDate: '2026-12-24',
      dailyStreak: 6,
      dailyPrepWeeklyStep: 7,
    } as BeadsMeta);
    const d7 = meta.recordDailyClear('2026-12-25', 600);
    expect(d7.cycleDay).toBe(7);
    expect(d7.powerupGrant?.type).toBe('hourglass');
    expect(d7.powerupGrant?.outcome.added).toBe(1);
    expect(meta.powerupInventory.hourglass).toBe(1);

    // 领备料周宝箱：返 100 豆 + 附赠 randomRestore ×1
    const chestCoins = meta.claimDailyPrepWeeklyChest();
    expect(chestCoins).toBe(DAILY_PREP_WEEKLY_CHEST_COINS);
    expect(meta.powerupInventory.randomRestore).toBe(1);
    expect(meta.lastWeeklyChestPowerupGrant?.type).toBe('randomRestore');
    expect(meta.lastWeeklyChestPowerupGrant?.outcome.added).toBe(1);
    const chestEv = events.find((e) => e.type === 'daily_prep:weekly_chest');
    expect(chestEv).toBeDefined();

    // 7 日周预算累计 = 100 + 90 + 100 = 290 <= 300
    const used = weeklyBudgetUsed(meta.saveManager.data.powerupWeeklyGrants ?? [], '2026-12-25');
    expect(used).toBe(290);

    // 囤货购买 windowRestore（100 豆）：不占免费预算
    const coinsBeforeBuy = meta.coins;
    const buy = meta.buyPowerupToInventory('windowRestore');
    expect(buy.ok).toBe(true);
    expect(buy.reason).toBe('ok');
    expect(buy.price).toBe(100);
    expect(buy.coins).toBe(coinsBeforeBuy - 100);
    expect(meta.powerupInventory.windowRestore).toBe(1);
    expect(weeklyBudgetUsed(meta.saveManager.data.powerupWeeklyGrants ?? [], '2026-12-25')).toBe(290);
  });
});

describe('WXG-T-1449 边界与异常防御', () => {
  it('同日复刷 Day 3 零道具投放、零写周账', () => {
    const { meta } = createMeta(dayMs(2026, 12, 21), 'test.inv.loop.replay');
    meta.applyMergedMeta({
      ...defaultBeadsMeta(),
      dailyClearedDate: '2026-12-20',
      dailyStreak: 2,
    } as BeadsMeta);
    const first = meta.recordDailyClear('2026-12-21', 300);
    expect(first.powerupGrant?.outcome.added).toBe(1);
    const grantsCount = (meta.saveManager.data.powerupWeeklyGrants ?? []).length;

    const second = meta.recordDailyClear('2026-12-21', 800);
    expect(second.firstClearToday).toBe(false);
    expect(second.powerupGrant).toBeUndefined();
    expect(meta.powerupInventory.trayRestore).toBe(1);
    expect((meta.saveManager.data.powerupWeeklyGrants ?? []).length).toBe(grantsCount);
  });

  it('免费投放遇单型 3/3 或总量 8/8 时溢出折 20 豆入账', () => {
    const { meta } = createMeta(dayMs(2026, 12, 21), 'test.inv.loop.overflow');
    meta.applyMergedMeta({
      ...defaultBeadsMeta(),
      coins: 100,
      dailyClearedDate: '2026-12-20',
      dailyStreak: 2,
      powerupInventory: { windowRestore: 0, randomRestore: 0, trayRestore: 3, hourglass: 0 },
    } as BeadsMeta);
    const res = meta.recordDailyClear('2026-12-21', 500);
    expect(res.powerupGrant?.outcome.added).toBe(0);
    expect(res.powerupGrant?.outcome.convertedCoins).toBe(POWERUP_OVERFLOW_CONVERT_COINS);
    expect(meta.powerupInventory.trayRestore).toBe(3);
    expect(meta.coins).toBe(100 + res.totalCoins + POWERUP_OVERFLOW_CONVERT_COINS);
  });

  it('超周预算（220+60>240）时 blockedByBudget: true，零入库零折豆但原发豆不受阻断', () => {
    const { meta } = createMeta(dayMs(2026, 12, 21), 'test.inv.loop.budget');
    meta.applyMergedMeta({
      ...defaultBeadsMeta(),
      coins: 50,
      dailyClearedDate: '2026-12-20',
      dailyStreak: 2,
      powerupWeeklyGrants: [
        { dateKey: '2026-12-19', type: 'windowRestore', count: 1, coinValue: 150 },
        { dateKey: '2026-12-20', type: 'trayRestore', count: 1, coinValue: 70 },
      ],
    } as BeadsMeta);
    const res = meta.recordDailyClear('2026-12-21', 500);
    expect(res.totalCoins).toBeGreaterThan(0);
    expect(res.powerupGrant?.outcome.blockedByBudget).toBe(true);
    expect(res.powerupGrant?.outcome.added).toBe(0);
    expect(res.powerupGrant?.outcome.convertedCoins).toBe(0);
    expect(meta.powerupInventory.trayRestore).toBe(0);
    expect(meta.coins).toBe(50 + res.totalCoins);
  });

  it('buyPowerupToInventory：非法/单型3/总8/余额不足均 ok:false 零扣豆零折20豆', () => {
    const { meta, events } = createMeta(dayMs(2026, 12, 21), 'test.inv.loop.buy.guard');
    meta.applyMergedMeta({
      ...defaultBeadsMeta(),
      coins: 500,
      powerupInventory: { windowRestore: 3, randomRestore: 3, trayRestore: 1, hourglass: 0 },
    } as BeadsMeta);
    events.length = 0;

    expect(meta.buyPowerupToInventory('bogus' as AllPowerupType)).toMatchObject({ ok: false, reason: 'invalid', coins: 500 });
    expect(meta.buyPowerupToInventory('windowRestore')).toMatchObject({ ok: false, reason: 'type_cap', coins: 500 });
    expect(meta.powerupInventory.windowRestore).toBe(POWERUP_INV_CAP_PER_TYPE);

    // 再补 1 件达总上限 8/8 → 任何型购买均被 total_cap 拦截
    expect(meta.buyPowerupToInventory('trayRestore').ok).toBe(true);
    expect(totalInventoryCount(meta.powerupInventory)).toBe(POWERUP_INV_CAP_TOTAL);
    const coinsAtCap = meta.coins;
    expect(meta.buyPowerupToInventory('hourglass')).toMatchObject({ ok: false, reason: 'total_cap', coins: coinsAtCap });

    // 余额不足拦截
    meta.applyMergedMeta({
      ...defaultBeadsMeta(),
      coins: 10,
      powerupInventory: { windowRestore: 0, randomRestore: 0, trayRestore: 0, hourglass: 0 },
    } as BeadsMeta);
    expect(meta.buyPowerupToInventory('hourglass')).toMatchObject({ ok: false, reason: 'insufficient_coins', coins: 10 });
  });
});
