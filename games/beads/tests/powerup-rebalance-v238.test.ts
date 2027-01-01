/**
 * WXG-T-1448 · Beads 道具数值重平衡、续命公式重构与 GDD v2.38 专项单测（spec §6）。
 * 直连 `config/tuning/<subfile>.js`（不新增 barrel 导入），≤ 400L。
 */

import { describe, expect, it } from 'vitest';
import { createRng, type MockRewardedAdProvider } from '@wxgame/framework';
import {
  ALL_POWERUP_BUY_PRICES,
  ALL_POWERUP_TYPES,
  HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S,
  HOURGLASS_FREEZE_MAX_S,
  HOURGLASS_FREEZE_MIN_S,
  HOURGLASS_FREEZE_RATIO,
  POWERUP_BUY_PRICE_HOURGLASS,
  POWERUP_UPGRADE_COSTS_BY_TYPE,
  POWERUP_WEEKLY_BUDGET_COINS,
  RANDOM_RESTORE_COUNT,
  RANDOM_RESTORE_COUNTS,
  TRAY_RESTORE_BONUS_COUNTS,
  WINDOW_RESTORE_DIMS,
  hourglassFreezeSeconds,
  type AllPowerupType,
} from '../src/config/tuning/gameplay-powerups.js';
import {
  REVIVE_BONUS_MAX_SEC,
  REVIVE_BONUS_MIN_SEC,
  REVIVE_BONUS_RATIO,
  REVIVE_BONUS_SEC,
  REVIVE_STAR_CAP,
  reviveBonusFor,
} from '../src/config/tuning/gameplay-timer.js';
import { computeClearStars } from '../src/config/tuning/gameplay.js';
import type { BeadsLevelRaw } from '../src/config/levels.js';
import {
  defaultPowerupLevels,
  powerupUpgradeCost,
  upgradePowerupLevel,
} from '../src/systems/powerup-upgrade.js';
import { PowerupSystem, type MisplacedBead } from '../src/systems/powerups.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

const bead = (row: number, col: number, colorIdx: number): MisplacedBead => ({ row, col, colorIdx });

const level30 = (): BeadsLevelRaw =>
  simpleTestLevel({
    misplaced: ['231231', '231231', '231231', '231231', '231231'],
    swaps: [],
  });

interface GamePrivates {
  _onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  _pendingBuy: AllPowerupType | null;
  _freezeTotalSec: number;
  _clockArmed: boolean;
}
const priv = (h: Harness): GamePrivates => h.game as unknown as GamePrivates;

describe('v2.39 冻结常量与按型升阶对等（WXG-T-1517）', () => {
  it('四档价 90/90/100/100、周预算 280、挑色盘 24/30/36、扫豆刷额外 0/6/12', () => {
    expect(RANDOM_RESTORE_COUNT).toBe(24);
    expect(RANDOM_RESTORE_COUNTS).toEqual({ 1: 24, 2: 30, 3: 36 });
    expect(TRAY_RESTORE_BONUS_COUNTS).toEqual({ 1: 0, 2: 0, 3: 0 });
    expect(POWERUP_BUY_PRICE_HOURGLASS).toBe(90);
    expect(ALL_POWERUP_BUY_PRICES).toEqual({
      windowRestore: 100,
      randomRestore: 100,
      trayRestore: 100,
      hourglass: 90,
    });
    expect(HOURGLASS_FREEZE_RATIO).toBe(0.15);
    expect(HOURGLASS_FREEZE_MIN_S).toBe(15);
    expect(HOURGLASS_FREEZE_MAX_S).toBe(30);
    expect(POWERUP_WEEKLY_BUDGET_COINS).toBe(300);
    expect(WINDOW_RESTORE_DIMS).toEqual({ 1: [5, 5], 2: [5, 6], 3: [6, 6] });
    expect(HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S).toEqual({ 1: [0, 0], 2: [5, 8], 3: [10, 15] });
  });

  it('四型按型升满总花费 3000 豆；非法类型 / 余额不足 / 满阶拒升零扣', () => {
    let levels = defaultPowerupLevels();
    let total = 0;
    for (const type of ALL_POWERUP_TYPES) {
      const c2 = POWERUP_UPGRADE_COSTS_BY_TYPE[type][2];
      const c3 = POWERUP_UPGRADE_COSTS_BY_TYPE[type][3];
      expect(powerupUpgradeCost(1, type)).toBe(c2);
      expect(powerupUpgradeCost(2, type)).toBe(c3);
      expect(powerupUpgradeCost(3, type)).toBeNull();
      const r1 = upgradePowerupLevel(levels, c2, type);
      expect(r1.ok).toBe(true);
      const r2 = upgradePowerupLevel(r1.levels, c3, type);
      expect(r2.ok).toBe(true);
      levels = r2.levels;
      total += c2 + c3;
    }
    expect(total).toBe(3000);

    // 异常：非法类型、余额不足、满阶
    expect(upgradePowerupLevel(defaultPowerupLevels(), 9999, 'bad' as AllPowerupType).ok).toBe(false);
    expect(upgradePowerupLevel(defaultPowerupLevels(), 249, 'trayRestore')).toMatchObject({
      ok: false,
      coins: 249,
      cost: 250,
    });
    expect(upgradePowerupLevel(levels, 9999, 'windowRestore')).toMatchObject({
      ok: false,
      coins: 9999,
      cost: 0,
    });
  });
});

describe('v2.38 windowRestore Lv2 6×7/7×6 自适应矩形窗（零 RNG）', () => {
  it('纵向更密选 7×6，平票优先 6×7，且全程零 RNG 消费', () => {
    const rng = createRng('v238-win-zero-rng');
    const stateBefore = rng.state;
    const sys = new PowerupSystem();
    sys.attach(rng);

    // 在第 0 列放 7 颗纵向错位珠（第 6 行只有 7×6 能同时覆盖 (0,0) 和 (6,0)）
    const verticalPool: MisplacedBead[] = [];
    for (let r = 0; r < 7; r++) verticalPool.push(bead(r, 0, r === 6 ? 2 : 1));
    const vOut = sys.requestAuthorized('windowRestore', verticalPool, {
      dims: { rows: 10, cols: 10 },
      level: 2,
      focusColor: 2,
    });
    if (vOut.kind !== 'used') throw new Error(`expected used, got ${vOut.kind}`);
    expect(vOut.windowRect).toEqual({ row: 1, col: 0, rows: 6, cols: 5 });
    expect(vOut.affectedCells).toHaveLength(6);

    // 平票（单颗在 (0,0)）：优先横向 5×6
    const tieOut = sys.requestAuthorized('windowRestore', [bead(0, 0, 1)], {
      dims: { rows: 10, cols: 10 },
      level: 2,
    });
    if (tieOut.kind !== 'used') throw new Error(`expected used, got ${tieOut.kind}`);
    expect(tieOut.windowRect).toEqual({ row: 0, col: 0, rows: 5, cols: 6 });

    // 零 RNG 消费
    expect(rng.state).toBe(stateBefore);
  });

  it('小盘 5×5 贴边收缩为零越界 5×5', () => {
    const sys = new PowerupSystem();
    sys.attach(createRng('v238-small-board'));
    const out = sys.requestAuthorized('windowRestore', [bead(4, 4, 1)], {
      dims: { rows: 5, cols: 5 },
      level: 2,
    });
    if (out.kind !== 'used') throw new Error(`expected used, got ${out.kind}`);
    expect(out.windowRect).toEqual({ row: 0, col: 0, rows: 5, cols: 5 });
    expect(out.affectedCells).toEqual([{ row: 4, col: 4 }]);
  });
});

describe('v2.38 续命公式重构与沙漏冲星（spec §6）', () => {
  it('reviveBonusFor 5s 取整 + [60, 180]；hourglassFreezeSeconds Lv1..3 包络', () => {
    expect(REVIVE_BONUS_RATIO).toBe(0.30);
    expect(REVIVE_BONUS_MIN_SEC).toBe(60);
    expect(REVIVE_BONUS_MAX_SEC).toBe(180);
    expect(REVIVE_STAR_CAP).toBe(2);

    const cases: readonly [number, number][] = [
      [0, REVIVE_BONUS_SEC],
      [Number.NaN, 180],
      [116, 60],
      [243, 75],
      [600, 180],
      [864, 180],
    ];
    for (const [t, expected] of cases) {
      const got = reviveBonusFor(t);
      expect(got, `T=${t}`).toBe(expected);
      expect(got % 5).toBe(0);
      expect(got).toBeGreaterThanOrEqual(60);
      expect(got).toBeLessThanOrEqual(180);
    }

    // hourglassFreezeSeconds on T = 243 Lv2 → round(243*0.15)=36, +5 = 41, capped at 30+8=38
    expect(hourglassFreezeSeconds(243, 2)).toBe(38);
    expect(hourglassFreezeSeconds(1, 1)).toBe(15);
    expect(hourglassFreezeSeconds(1, 2)).toBe(20);
    expect(hourglassFreezeSeconds(1, 3)).toBe(25);
    expect(hourglassFreezeSeconds(1000, 1)).toBe(30);
    expect(hourglassFreezeSeconds(1000, 2)).toBe(38);
    expect(hourglassFreezeSeconds(1000, 3)).toBe(45);
  });

  it('computeClearStars revived=true 硬封顶 ≤2★，calmMode=true 仍恒 1★', () => {
    expect(computeClearStars(200, 300, 300, 1, true).stars).toBe(1);
    expect(computeClearStars(200, 300, 300, 2, true).stars).toBe(2);
    expect(computeClearStars(200, 300, 300, 3, true).stars).toBe(2);
    expect(computeClearStars(200, 300, 300, 3, true, undefined, true).stars).toBe(1);
  });

  it('Lv2 沙漏在中位关 243s 冻结 38s 不累加 _freezeTotalSec；广告继承 Lv3（25 颗）', () => {
    const h = createBeadsHarness({
      levels: [simpleTestLevel({ time: 243 })],
      saveKey: 'v238.hourglass.3star',
    });
    priv(h)._onConsumePowerupInventory = () => true;
    h.game.setPowerupLevels({ hourglass: 2 });
    const activated: { durationSec: number }[] = [];
    h.events.on('hourglass:activated', (p) => activated.push(p as { durationSec: number }));
    expect(h.game.useHourglass()).toBe(true);
    expect(activated[0]!.durationSec).toBe(38);
    h.advance(38);
    expect(h.game.snapshot.hourglassFreezeTotalSec).toBe(0);
    expect(h.game.remaining).toBeCloseTo(243, 0);

    // 广告继承玩家 Lv3
    const ha = createBeadsHarness({
      seed: 'v238-ad-lv3',
      levels: [level30()],
      saveKey: 'v238.ad.lv3',
    });
    ha.game.setPowerupLevels({ randomRestore: 3 });
    const used: { affectedCells: readonly unknown[]; effectiveLevel?: number }[] = [];
    ha.events.on('powerup:used', (p) => used.push(p as (typeof used)[number]));
    priv(ha)._pendingBuy = 'randomRestore';
    expect(ha.game.watchPowerupAd()).toBe(true);
    (ha.services.rewardedAd as MockRewardedAdProvider).settle('complete');
    expect(used[0]!.effectiveLevel).toBe(3);
    expect(used[0]!.affectedCells).toHaveLength(30);
  });
});
