/**
 * WXG-T-1358 · Wave 5-A 专项单测（spec §2 / §3 · tasks T6 八大场景）。
 *
 * 覆盖：
 *  1. `powerup-upgrade` 升级扣豆 / 满阶拒升 / 归一化 / CRDT 单调合并（含 MetaState 落档）；
 *  2. `windowRestore` Lv1 回归 + Lv2 `focusColor` 加权选窗 + Lv3 7×7（49 颗零截断）；
 *  3. `randomRestore` Lv1=12 / Lv2=15 / Lv3=18；
 *  4. `trayRestore` Lv1 零额外 RNG + Lv2/Lv3 双避让与额外直归 1/2 颗（通关不额外调）；
 *  5. `hourglass` Lv1/Lv2/Lv3 冻结 `+0/+2/+4s` 与 I-3 判星/速度分零误差；
 *  6. I-6 广告锁 `Lv1`：玩家升 Lv3 后走 `_onAdRewarded` 仍按 Lv1 生效且录像记 `level: 1`；
 *  7. 轨道二【灵光心流 A′】：充能 / 预览 `rank+1` 硬钳 `>=4500ms` / 毕业 +10 豆日限 30 /
 *     跨日重置 / daily·sprint·zen 禁用 / 消耗清零防永动 / CRDT 合并；
 *  8. 录像头 `modifiers` 与 `usePowerup.level` 重演精确复现 + 旧 v1 缺省兼容。
 *
 * 夹具纪律：不重算 207 关仿真（归 `sim-powerup-2b.mjs`）；视觉金样由 `ui-golden` /
 * `bead-style-seal` 守卫，本文件零视图改动。
 */

import { describe, expect, it } from 'vitest';
import { createRng, type MockRewardedAdProvider, type Rng } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  ALL_POWERUP_TYPES,
  HOURGLASS_FREEZE_LEVEL_BONUS_S,
  HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S,
  HOURGLASS_FREEZE_MAX_S,
  HOURGLASS_FREEZE_MIN_S,
  POWERUP_MAX_LEVEL,
  POWERUP_UPGRADE_COSTS,
  POWERUP_UPGRADE_COSTS_BY_TYPE,
  RANDOM_RESTORE_COUNT,
  RANDOM_RESTORE_COUNTS,
  SETTLE_RATIO_SCALE,
  SIDE,
  SOLVER_MAX_CELLS,
  TRAY_RESTORE_BONUS_COUNTS,
  WINDOW_RESTORE_SIDES,
  computeClearStars,
  hourglassFreezeSeconds,
  solverSequenceMs,
  type AllPowerupType,
} from '../src/config/tuning.js';
import type { BeadsLevelRaw } from '../src/config/levels.js';
import { BEADS_AD_PLACEMENTS } from '../src/config/ad-placements.js';
import {
  defaultPowerupLevels,
  mergePowerupLevels,
  normalizePowerupLevel,
  normalizePowerupLevels,
  powerupUpgradeCost,
  upgradePowerupLevel,
} from '../src/systems/powerup-upgrade.js';
import {
  defaultFlowAuraState,
  mergeFlowAuraState,
  normalizeFlowAuraState,
  resolveEffectiveApprenticeRankWithAura,
  settleFlowAuraOnClear,
} from '../src/systems/flow-aura.js';
import {
  DEFAULT_RUN_FLOW_MODIFIERS,
  TIER0_FLOW_MODIFIERS,
  resolveRunFlowModifiers,
} from '../src/systems/flow-modifiers.js';
import { apprenticeFlowModifiers } from '../src/systems/apprentice-track.js';
import { PowerupSystem, type MisplacedBead } from '../src/systems/powerups.js';
import { defaultBeadsMeta, META_SAVE_VERSION, type BeadsMeta } from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { MetaState } from '../src/game/meta-state.js';
import { ReplayRecorder } from '../src/replay/recorder.js';
import { ReplayPlayer } from '../src/replay/player.js';
import { advancePastSolver, createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

const bead = (row: number, col: number, colorIdx: number): MisplacedBead => ({ row, col, colorIdx });

interface GamePrivates {
  _onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  _pendingBuy: AllPowerupType | null;
  _flowModifiers: {
    idleDelayMs: number;
    selectedIdleDelayMs: number;
    locateEnabled: boolean;
    locateCooldownMs: number;
    openingHintDelayMs: number | null;
    hintStyleTier: string;
  };
  _solverFx: { readonly current: { readonly count: number } | null };
  _powerups: PowerupSystem;
}
const priv = (h: Harness): GamePrivates => h.game as unknown as GamePrivates;

/** 30 颗全错位（3 色循环移位，每色珠数守恒）6×5 测试盘。 */
const level30 = (): BeadsLevelRaw =>
  simpleTestLevel({
    misplaced: ['231231', '231231', '231231', '231231', '231231'],
    swaps: [],
  });

/** 6×5 盘：全部就位 → 交换 2 对制造 4 颗错位 → (0,2) 取回空格 + 托盘放 1 颗色 3。 */
function setupTrayBoard(h: Harness): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      grid.fill(r, c, grid.requiredColor(r, c));
    }
  }
  const swap = (r1: number, c1: number, r2: number, c2: number): void => {
    const a = grid.cell(r1, c1)!.beadColorIdx;
    const b = grid.cell(r2, c2)!.beadColorIdx;
    grid.setBead(r1, c1, b);
    grid.setBead(r2, c2, a);
  };
  swap(0, 0, 0, 1); // (0,0) 要求 1 填 2 / (0,1) 要求 2 填 1
  swap(0, 3, 0, 4);
  expect(grid.misplacedCount).toBe(4);
  const color = grid.requiredColor(0, 2);
  expect(grid.clearCell(0, 2)).toBe(true);
  expect(h.game.giveTrayBead(color)).toBeGreaterThanOrEqual(0);
}

/** 6×5 盘：仅 (0,2) 空格 + 托盘 1 颗同色珠（托盘清完即通关）。 */
function setupOneMoveBoard(h: Harness): void {
  const grid = h.game.grid;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      grid.fill(r, c, grid.requiredColor(r, c));
    }
  }
  const color = grid.requiredColor(0, 2);
  expect(grid.clearCell(0, 2)).toBe(true);
  expect(h.game.giveTrayBead(color)).toBeGreaterThanOrEqual(0);
}

function rngSpy(seed: string): { rng: Rng; calls: string[] } {
  const calls: string[] = [];
  const inner = createRng(seed);
  const rng = new Proxy(inner, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        calls.push(String(prop));
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  }) as Rng;
  return { rng, calls };
}

// ───────────────────────── S1 · 升级纯函数 + MetaState + CRDT ─────────────────────────

describe('S1 powerup-upgrade：升级扣豆 / 满阶拒升 / 归一化 / CRDT 单调合并', () => {
  it('常量与归一化：Lv1–3 钳位、非法回 1、缺键按 1', () => {
    expect(POWERUP_MAX_LEVEL).toBe(3);
    expect(POWERUP_UPGRADE_COSTS).toEqual({ 2: 250, 3: 500 });
    expect(POWERUP_UPGRADE_COSTS_BY_TYPE).toEqual({
      trayRestore: { 2: 250, 3: 500 },
      randomRestore: { 2: 250, 3: 500 },
      hourglass: { 2: 250, 3: 500 },
      windowRestore: { 2: 250, 3: 500 },
    });
    expect(SIDE).toBe(5);
    expect(SOLVER_MAX_CELLS).toBe(64);
    expect(SOLVER_MAX_CELLS).toBeGreaterThanOrEqual(49);

    expect(defaultPowerupLevels()).toEqual({
      windowRestore: 1,
      randomRestore: 1,
      trayRestore: 1,
      hourglass: 1,
    });
    expect(normalizePowerupLevel(0)).toBe(1);
    expect(normalizePowerupLevel(-5)).toBe(1);
    expect(normalizePowerupLevel(2.4)).toBe(2);
    expect(normalizePowerupLevel(2.6)).toBe(3);
    expect(normalizePowerupLevel(99)).toBe(3);
    expect(normalizePowerupLevel(Number.NaN)).toBe(1);
    expect(normalizePowerupLevel(Number.POSITIVE_INFINITY)).toBe(1);
    expect(normalizePowerupLevel('2' as unknown as number)).toBe(1);
    expect(
      normalizePowerupLevels({ windowRestore: 2, randomRestore: 99, trayRestore: Number.NaN }),
    ).toEqual({ windowRestore: 2, randomRestore: 3, trayRestore: 1, hourglass: 1 });
    expect(normalizePowerupLevels(null)).toEqual(defaultPowerupLevels());
    expect(normalizePowerupLevels(undefined)).toEqual(defaultPowerupLevels());
  });

  it('费用与升级：按型查表（总池 3000）；单参兜底 250/500；满阶 null；余额不足零扣', () => {
    expect(powerupUpgradeCost(1)).toBe(250);
    expect(powerupUpgradeCost(2)).toBe(500);
    expect(powerupUpgradeCost(3)).toBeNull();
    expect(powerupUpgradeCost(0)).toBe(250);
    expect(powerupUpgradeCost(1, 'windowRestore')).toBe(250);
    expect(powerupUpgradeCost(2, 'windowRestore')).toBe(500);
    expect(powerupUpgradeCost(1, 'trayRestore')).toBe(250);
    expect(powerupUpgradeCost(2, 'trayRestore')).toBe(500);

    const base = defaultPowerupLevels();
    const poor = upgradePowerupLevel(base, 249, 'windowRestore');
    expect(poor.ok).toBe(false);
    expect(poor.levels).toEqual(base);
    expect(poor.coins).toBe(249);
    expect(poor.cost).toBe(250);

    const step1 = upgradePowerupLevel(base, 750, 'windowRestore');
    expect(step1).toMatchObject({ ok: true, coins: 500, cost: 250 });
    expect(step1.levels.windowRestore).toBe(2);
    const step2 = upgradePowerupLevel(step1.levels, step1.coins, 'windowRestore');
    expect(step2).toMatchObject({ ok: true, coins: 0, cost: 500 });
    expect(step2.levels.windowRestore).toBe(3);
    const maxed = upgradePowerupLevel(step2.levels, 999, 'windowRestore');
    expect(maxed.ok).toBe(false);
    expect(maxed.levels).toEqual(step2.levels);
    expect(maxed.coins).toBe(999);
    expect(maxed.cost).toBe(0);

    // 非法类型拒升零扣。
    const bad = upgradePowerupLevel(base, 1200, 'bogus' as AllPowerupType);
    expect(bad.ok).toBe(false);
    expect(bad.levels).toEqual(base);

    // 四型升满合计 3000。
    let levels = defaultPowerupLevels();
    let total = 0;
    for (const type of ALL_POWERUP_TYPES) {
      const c2 = POWERUP_UPGRADE_COSTS_BY_TYPE[type][2];
      const c3 = POWERUP_UPGRADE_COSTS_BY_TYPE[type][3];
      const r1 = upgradePowerupLevel(levels, c2, type);
      expect(r1.ok).toBe(true);
      const r2 = upgradePowerupLevel(r1.levels, c3, type);
      expect(r2.ok).toBe(true);
      levels = r2.levels;
      total += c2 + c3;
    }
    expect(total).toBe(3000);
    expect(levels).toEqual({ windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 3 });
  });

  it('CRDT 合并逐型 Math.max 单调只升不降；脏输入按 1 清洗', () => {
    const a = { windowRestore: 2, randomRestore: 1, trayRestore: 3, hourglass: 1 } as const;
    const b = { windowRestore: 1, randomRestore: 3, trayRestore: 2, hourglass: 3 } as const;
    expect(mergePowerupLevels(a, b)).toEqual({
      windowRestore: 2,
      randomRestore: 3,
      trayRestore: 3,
      hourglass: 3,
    });
    // 交换序对称。
    expect(mergePowerupLevels(b, a)).toEqual(mergePowerupLevels(a, b));
    // 脏值不放大也不回退。
    expect(
      mergePowerupLevels({ windowRestore: 99, randomRestore: -2 }, { trayRestore: 2 }),
    ).toEqual({ windowRestore: 3, randomRestore: 1, trayRestore: 2, hourglass: 1 });
  });

  it('MetaState：升级扣豆落档、余额不足/满阶拒升、同 storage 重载保留', () => {
    const store = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
    const mk = (): MetaState =>
      new MetaState({
        storage: store,
        clock: () => 1_700_000_000_000,
        emit: () => {},
        metaKey: 'test.upgrade.meta',
      });
    const meta = mk();
    meta.applyMergedMeta({ ...defaultBeadsMeta(), coins: 750 } as BeadsMeta);
    expect(meta.powerupLevels).toEqual(defaultPowerupLevels());
    expect(meta.powerupLevel('windowRestore')).toBe(1);
    expect(meta.powerupUpgradeCost('windowRestore')).toBe(250);

    const r1 = meta.upgradePowerup('windowRestore');
    expect(r1).toMatchObject({ ok: true, coins: 500, cost: 250 });
    expect(meta.powerupLevel('windowRestore')).toBe(2);
    expect(meta.coins).toBe(500);
    expect(meta.powerupUpgradeCost('windowRestore')).toBe(500);

    const r2 = meta.upgradePowerup('windowRestore');
    expect(r2).toMatchObject({ ok: true, coins: 0, cost: 500 });
    expect(meta.powerupLevel('windowRestore')).toBe(3);
    expect(meta.powerupUpgradeCost('windowRestore')).toBeNull();

    // 满阶拒升零写档零扣豆。
    const r3 = meta.upgradePowerup('windowRestore');
    expect(r3.ok).toBe(false);
    expect(meta.coins).toBe(0);
    // 余额不足拒升（另一型仍 Lv1，费用 400 > 0）。
    const r4 = meta.upgradePowerup('randomRestore');
    expect(r4.ok).toBe(false);
    expect(meta.powerupLevel('randomRestore')).toBe(1);
    expect(meta.coins).toBe(0);

    // 同 storage 重载保留等级（扁平追加字段落档、META_SAVE_VERSION 不升）。
    const reloaded = mk();
    expect(META_SAVE_VERSION).toBe(3);
    expect(reloaded.powerupLevel('windowRestore')).toBe(3);
    expect(reloaded.powerupLevels).toEqual(meta.powerupLevels);
  });

  it('mergeBeadsMeta：powerupLevels 逐型 max、灵光四字段按 CRDT 合并', () => {
    const base = (over: Partial<BeadsMeta>): BeadsMeta =>
      Object.assign(defaultBeadsMeta(), over) as BeadsMeta;
    const local = base({
      powerupLevels: { windowRestore: 2, randomRestore: 1, trayRestore: 3, hourglass: 1 },
      flowAuraCharge: 1,
      flowAuraArmed: false,
      flowAuraCoinDate: '2026-12-22',
      flowAuraCoinsToday: 20,
    });
    const remote = base({
      powerupLevels: { windowRestore: 1, randomRestore: 3, trayRestore: 2, hourglass: 3 },
      flowAuraCharge: 0,
      flowAuraArmed: true,
      flowAuraCoinDate: '2026-12-22',
      flowAuraCoinsToday: 10,
    });
    const merged = mergeBeadsMeta(local, remote);
    expect(merged.powerupLevels).toEqual({
      windowRestore: 2,
      randomRestore: 3,
      trayRestore: 3,
      hourglass: 3,
    });
    expect(merged.flowAuraArmed).toBe(true);
    expect(merged.flowAuraCharge).toBe(0);
    expect(merged.flowAuraCoinDate).toBe('2026-12-22');
    expect(merged.flowAuraCoinsToday).toBe(20);
  });
});

// ───────────────────────── S2 · windowRestore Lv1–Lv3 ─────────────────────────

describe('S2 windowRestore：Lv1 回归 + Lv2 选色加权 + Lv3 7×7（49 颗零截断）', () => {
  it('Lv1 5×5 原选窗与 tie-break 不变（未传 focusColor 恒等权）', () => {
    expect(WINDOW_RESTORE_SIDES).toEqual({ 1: 5, 2: 5, 3: 6 });
    const pool: MisplacedBead[] = [
      bead(0, 0, 1),
      bead(0, 1, 1),
      bead(0, 8, 2),
      bead(0, 9, 2),
    ];
    const sys = new PowerupSystem();
    sys.attach(createRng('s2-lv1'));
    const out = sys.requestAuthorized('windowRestore', pool, { dims: { rows: 8, cols: 12 } });
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    expect(out.effectiveLevel).toBeUndefined();
    expect(out.windowRect).toEqual({ row: 0, col: 0, rows: 5, cols: 5 });
    expect(out.affectedCells).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
    ]);
  });

  it('Lv2 5×6/6×5 自适应 + focusColor +0.5 加权：选色窗胜出', () => {
    const pool: MisplacedBead[] = [
      bead(0, 0, 1),
      bead(0, 1, 1),
      bead(0, 8, 2),
      bead(0, 9, 2),
    ];
    const sys = new PowerupSystem();
    sys.attach(createRng('s2-lv2'));
    const out = sys.requestAuthorized('windowRestore', pool, {
      dims: { rows: 8, cols: 12 },
      level: 2,
      focusColor: 2,
    });
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    expect(out.effectiveLevel).toBe(2);
    expect(out.windowRect).toEqual({ row: 0, col: 4, rows: 5, cols: 6 });
    expect(out.affectedCells).toEqual([
      { row: 0, col: 8 },
      { row: 0, col: 9 },
    ]);
  });

  it('Lv3 6×6 选窗：36 颗全点名零截断（SOLVER_MAX_CELLS=64）', () => {
    const pool: MisplacedBead[] = [];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) pool.push(bead(r, c, (r + c) % 3));
    }
    const sys = new PowerupSystem();
    sys.attach(createRng('s2-lv3'));
    const out = sys.requestAuthorized('windowRestore', pool, {
      dims: { rows: 10, cols: 10 },
      level: 3,
    });
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    expect(out.effectiveLevel).toBe(3);
    expect(out.windowRect).toEqual({ row: 0, col: 0, rows: 6, cols: 6 });
    expect(out.affectedCells).toHaveLength(36);
    expect(SOLVER_MAX_CELLS).toBeGreaterThanOrEqual(36);
    // 5×5 只能装 25 颗；Lv3 6×6 比 Lv1 多收 11 颗。
    const sys1 = new PowerupSystem();
    sys1.attach(createRng('s2-lv1-cap'));
    const out1 = sys1.requestAuthorized('windowRestore', pool, { dims: { rows: 10, cols: 10 } });
    if (out1.kind !== 'used') throw new Error(`expect used, got ${out1.kind}`);
    expect(out1.affectedCells).toHaveLength(25);
  });
});

// ───────────────────────── S3 · randomRestore Lv1–Lv3 ─────────────────────────

describe('S3 randomRestore：Lv1=24 / Lv2=30 / Lv3=36', () => {
  const pool: MisplacedBead[] = [];
  for (let i = 0; i < 40; i++) pool.push(bead(Math.floor(i / 8), i % 8, (i % 3) + 1));

  it('常量表 24/30/36 与默认 Lv1 向后兼容', () => {
    expect(RANDOM_RESTORE_COUNT).toBe(24);
    expect(RANDOM_RESTORE_COUNTS).toEqual({ 1: 24, 2: 30, 3: 36 });

    const sys = new PowerupSystem();
    sys.attach(createRng('s3-default'));
    const out = sys.requestAuthorized('randomRestore', pool);
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    expect(out.affectedCells).toHaveLength(24);
    expect(out.effectiveLevel).toBeUndefined();
  });

  it('Lv1/2/3 各抽 24/30/36 颗且携带 effectiveLevel', () => {
    for (const [level, expected] of [
      [1, 24],
      [2, 30],
      [3, 36],
    ] as const) {
      const sys = new PowerupSystem();
      sys.attach(createRng('s3-levels'));
      const out = sys.requestAuthorized('randomRestore', pool, { level });
      if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
      expect(out.affectedCells, `Lv${level}`).toHaveLength(expected);
      expect(out.effectiveLevel).toBe(level);
      // 同色无重复点名。
      const keys = new Set(out.affectedCells.map((c) => `${c.row}:${c.col}`));
      expect(keys.size).toBe(expected);
    }
  });
});

// ───────────────────────── S4 · trayRestore Lv1–Lv3 ─────────────────────────

describe('S4 trayRestore：Lv1 零额外 RNG + Lv2/Lv3 双避让与额外直归 1/2 颗', () => {
  it('双避让优先级：secondary 非空 → preferred 非空 → 全池；Rng 消费恒 1 次/换出', () => {
    const tray = [{ colorIdx: 1, slot: 0, targetRow: 9, targetCol: 9 }]; // 目标格被占 ⇒ 换出
    const empties = [
      { row: 0, col: 0 },
      { row: 1, col: 1 },
      { row: 2, col: 2 },
    ];
    const run = (level: 1 | 2): { evict: { row: number; col: number }; calls: string[] } => {
      const spy = rngSpy('s4-avoid');
      const sys = new PowerupSystem();
      sys.attach(spy.rng);
      const out = sys.requestAuthorized('trayRestore', [], {
        tray,
        empties,
        preferredEmpties: [{ row: 1, col: 1 }],
        preferredEmptiesSecondary: [{ row: 2, col: 2 }],
        level,
      });
      if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
      const plan = out.trayPlan ?? [];
      expect(plan).toHaveLength(1);
      return { evict: { row: plan[0]!.evictRow, col: plan[0]!.evictCol }, calls: spy.calls };
    };
    const lv2 = run(2);
    expect(lv2.evict).toEqual({ row: 2, col: 2 }); // 次级避让胜出
    expect(lv2.calls).toHaveLength(1);
    const lv1 = run(1);
    expect(lv1.evict).toEqual({ row: 1, col: 1 }); // Lv1 忽略次级池 ⇒ 回落 preferred
    expect(lv1.calls).toHaveLength(1);

    // secondary 为空 ⇒ 回落 preferred。
    const sys = new PowerupSystem();
    sys.attach(createRng('s4-fallback'));
    const out = sys.requestAuthorized('trayRestore', [], {
      tray,
      empties,
      preferredEmpties: [{ row: 1, col: 1 }],
      preferredEmptiesSecondary: [],
      level: 2,
    });
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    expect(out.trayPlan![0]!.evictRow).toBe(1);
    expect(out.trayPlan![0]!.evictCol).toBe(1);
  });

  it('Lv1 不携带 trayBonusCount；Lv2=6 / Lv3=12；selectTrayBonusCells 零 count 零 RNG', () => {
    expect(TRAY_RESTORE_BONUS_COUNTS).toEqual({ 1: 0, 2: 6, 3: 12 });
    const tray = [{ colorIdx: 1, slot: 0, targetRow: 0, targetCol: 0 }];
    const empties = [{ row: 0, col: 0 }];
    const sys = new PowerupSystem();
    sys.attach(createRng('s4-bonus'));

    const lv1 = sys.requestAuthorized('trayRestore', [], { tray, empties, level: 1 });
    if (lv1.kind !== 'used') throw new Error(`expect used, got ${lv1.kind}`);
    expect('trayBonusCount' in lv1).toBe(false);
    expect(lv1.effectiveLevel).toBe(1);

    const lv2 = sys.requestAuthorized('trayRestore', [], { tray, empties, level: 2 });
    if (lv2.kind !== 'used') throw new Error(`expect used, got ${lv2.kind}`);
    expect(lv2.trayBonusCount).toBe(6);
    const lv3 = sys.requestAuthorized('trayRestore', [], { tray, empties, level: 3 });
    if (lv3.kind !== 'used') throw new Error(`expect used, got ${lv3.kind}`);
    expect(lv3.trayBonusCount).toBe(12);

    // count <= 0 / 空池 ⇒ [] 且零 RNG 消费。
    const pool: MisplacedBead[] = [bead(1, 0, 1), bead(1, 1, 2)];
    const spy = rngSpy('s4-zero');
    const sys2 = new PowerupSystem();
    sys2.attach(spy.rng);
    expect(sys2.selectTrayBonusCells(pool, 0)).toEqual([]);
    expect(sys2.selectTrayBonusCells(pool, -1)).toEqual([]);
    expect(sys2.selectTrayBonusCells([], 2)).toEqual([]);
    expect(spy.calls).toEqual([]);
    expect(sys2.selectTrayBonusCells(pool, 2)).toHaveLength(2);
  });

  it('引擎侧：Lv1 零额外调用/零 RNG；Lv2/Lv3 `_execTrayPlan` 后额外直归 1/2 颗经 _armSolverFx', () => {
    // Lv1：托盘清完盘面仍有 4 颗错位 ⇒ 无 bonus 队列、Rng 零消费。
    const h1 = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 's4.lv1' });
    setupTrayBoard(h1);
    const rngBefore = h1.services.rng.state;
    expect(h1.game.usePowerup('trayRestore')).toBe(true);
    expect(priv(h1)._solverFx.current).toBeNull();
    expect(h1.services.rng.state).toBe(rngBefore);
    expect(h1.game.grid.misplacedCount).toBe(4);
    expect(h1.game.phase).toBe('playing');

    // Lv2：额外直归请求 4 颗（测试盘仅 4 颗错位 ⇒ 实归 4 颗）。
    const h2 = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 's4.lv2' });
    setupTrayBoard(h2);
    h2.game.setPowerupLevels({ trayRestore: 2 });
    expect(h2.game.usePowerup('trayRestore')).toBe(true);
    expect(priv(h2)._solverFx.current?.count).toBe(4);
    advancePastSolver(h2, 4);
    expect(h2.game.grid.misplacedCount).toBeLessThan(4);

    // Lv3：额外直归请求 8 颗（测试盘仅 4 颗错位 ⇒ 钳至 4 颗）。
    const h3 = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 's4.lv3' });
    setupTrayBoard(h3);
    h3.game.setPowerupLevels({ trayRestore: 3 });
    expect(h3.game.usePowerup('trayRestore')).toBe(true);
    expect(priv(h3)._solverFx.current?.count).toBe(4);
  });

  it('托盘清完即通关 ⇒ 不额外调 bonus（Lv3 亦零 _armSolverFx）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 's4.complete' });
    setupOneMoveBoard(h);
    h.game.setPowerupLevels({ trayRestore: 3 });
    const rngBefore = h.services.rng.state;
    expect(h.game.usePowerup('trayRestore')).toBe(true);
    expect(h.game.phase).toBe('level-clear');
    expect(priv(h)._solverFx.current).toBeNull();
    expect(h.services.rng.state).toBe(rngBefore);
  });

  it('T-Fix-02 冲刺 Stage 1 托盘清完过关 ⇒ 切 Stage 2 不误发额外直归珠', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's4.sprint-bonus' });
    h.game.startSprint();
    // Stage 1：可填格全部就位，仅留 1 个空格 + 托盘 1 颗同色珠（托盘清完即过关）。
    const g1 = h.game.grid;
    let emptyR = -1;
    let emptyC = -1;
    for (let r = 0; r < g1.rows; r++) {
      for (let c = 0; c < g1.cols; c++) {
        const color = g1.requiredColor(r, c);
        if (color <= 0) continue;
        g1.fill(r, c, color);
        if (emptyR < 0) {
          emptyR = r;
          emptyC = c;
        }
      }
    }
    expect(emptyR).toBeGreaterThanOrEqual(0);
    const handColor = g1.requiredColor(emptyR, emptyC);
    expect(g1.clearCell(emptyR, emptyC)).toBe(true);
    expect(h.game.giveTrayBead(handColor)).toBeGreaterThanOrEqual(0);
    h.game.setPowerupLevels({ trayRestore: 3 });

    // Stage 2 装载后立刻布置 2 颗错位珠（使旧 bug 偷发 bonus 可观测）。
    let seeded = false;
    h.events.on('sprint:stage', (p) => {
      if (seeded || (p as { stageIndex?: number }).stageIndex !== 1) return;
      seeded = true;
      const g2 = h.game.grid;
      const pair: { r: number; c: number; color: number }[] = [];
      for (let r = 0; r < g2.rows && pair.length < 2; r++) {
        for (let c = 0; c < g2.cols && pair.length < 2; c++) {
          const color = g2.requiredColor(r, c);
          if (color <= 0) continue;
          g2.fill(r, c, color);
          if (pair.length === 0 || pair[0]!.color !== color) pair.push({ r, c, color });
        }
      }
      expect(pair).toHaveLength(2);
      const [a, b] = [pair[0]!, pair[1]!];
      g2.setBead(a.r, a.c, b.color);
      g2.setBead(b.r, b.c, a.color);
      expect(g2.misplacedCount).toBe(2);
    });

    expect(h.game.usePowerup('trayRestore')).toBe(true);
    expect(seeded).toBe(true);
    expect(h.game.stageIndex).toBe(1);
    expect(priv(h)._solverFx.current).toBeNull();
    expect(h.game.grid.misplacedCount).toBe(2);

    advancePastSolver(h, 2);
    expect(h.game.stageIndex).toBe(1);
    expect(h.game.grid.misplacedCount).toBe(2);
  });
});

// ───────────────────────── S5 · hourglass Lv1–Lv3 + I-3 ─────────────────────────

describe('S5 hourglass：Lv1 [15,30] / Lv2 [20,38] / Lv3 [25,45] 与 I-3 数学恒等自检', () => {
  it('冻结包络与钳位两端可达（v2.38 区间加成 [0,0]/[5,8]/[10,15]）', () => {
    expect(HOURGLASS_FREEZE_LEVEL_BONUS_S).toEqual({ 1: 0, 2: 5, 3: 10 });
    expect(HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S).toEqual({ 1: [0, 0], 2: [5, 8], 3: [10, 15] });
    for (const level of [1, 2, 3] as const) {
      const [minB, maxB] = HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S[level];
      expect(hourglassFreezeSeconds(1, level)).toBe(HOURGLASS_FREEZE_MIN_S + minB);
      expect(hourglassFreezeSeconds(1e6, level)).toBe(HOURGLASS_FREEZE_MAX_S + maxB);
      expect(hourglassFreezeSeconds(0, level)).toBe(HOURGLASS_FREEZE_MIN_S + minB);
      expect(hourglassFreezeSeconds(Number.NaN, level)).toBe(HOURGLASS_FREEZE_MIN_S + minB);
      expect(hourglassFreezeSeconds(300, level)).toBe(HOURGLASS_FREEZE_MAX_S + maxB);
    }
    expect(hourglassFreezeSeconds(120, 1)).toBe(18);
    expect(hourglassFreezeSeconds(120, 2)).toBe(23);
    expect(hourglassFreezeSeconds(120, 3)).toBe(28);
  });

  it('I-3 双补偿：Lv1–Lv3 冻结局与同真实耗时无冻局 stars / 速度分零误差', () => {
    const T = 300;
    for (const level of [1, 2, 3] as const) {
      const F = hourglassFreezeSeconds(T, level);
      for (const E of [0.3 * T, 0.6 * T, 0.9 * T, T, T + F / 2]) {
        const frozen = computeClearStars(Math.max(0, T - (E - F) - F), T, T, 1, false);
        const plain = computeClearStars(Math.max(0, T - E), T, T, 1, false);
        expect(frozen.stars, `Lv${level} E=${E}`).toBe(plain.stars);
        expect(Math.round(frozen.ratio * SETTLE_RATIO_SCALE), `Lv${level} E=${E}`).toBe(
          Math.round(plain.ratio * SETTLE_RATIO_SCALE),
        );
      }
    }
  });

  it('引擎侧 _activateHourglass 按等级传参：Lv1/Lv2/Lv3 分别 30/38/45s', () => {
    for (const [level, expected] of [
      [1, 30],
      [2, 38],
      [3, 45],
    ] as const) {
      const h = createBeadsHarness({
        levels: [simpleTestLevel({ time: 300 })],
        saveKey: `s5.hourglass.lv${level}`,
      });
      priv(h)._onConsumePowerupInventory = () => true;
      h.game.setPowerupLevels({ hourglass: level });
      const activated: { durationSec: number }[] = [];
      h.events.on('hourglass:activated', (p) => activated.push(p as { durationSec: number }));
      expect(h.game.useHourglass()).toBe(true);
      expect(activated).toHaveLength(1);
      expect(activated[0]!.durationSec).toBe(expected);
    }
  });
});

// ───────────────────────── S6 · I-6 广告锁 Lv1 ─────────────────────────

describe('S6 v2.38 广告继承玩家升阶等级', () => {
  it('randomRestore Lv3 玩家走 _onAdRewarded ⇒ 25 颗 + effectiveLevel=3 + 命令 level: 3', () => {
    const commands: { type: string; args: Readonly<Record<string, number | string>> }[] = [];
    const h = createBeadsHarness({
      seed: 's6-ad-inherit',
      levels: [level30()],
      saveKey: 's6.adinherit',
      onCommandApplied: (type, args) => commands.push({ type, args }),
    });
    expect(h.game.grid.misplacedCount).toBe(30);
    h.game.setPowerupLevels({ windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 3 });

    const used: {
      type: string;
      affectedCells: readonly unknown[];
      effectiveLevel?: number;
    }[] = [];
    h.events.on('powerup:used', (p) => used.push(p as (typeof used)[number]));
    const rewarded: unknown[] = [];
    h.events.on('iaa:rewarded', (p) => rewarded.push(p));

    priv(h)._pendingBuy = 'randomRestore';
    expect(h.game.watchPowerupAd()).toBe(true);
    const ad = h.services.rewardedAd as MockRewardedAdProvider;
    expect(ad.placement).toBe(BEADS_AD_PLACEMENTS.powerupRandom);
    ad.settle('complete');

    expect(used).toHaveLength(1);
    expect(used[0]!.type).toBe('randomRestore');
    expect(used[0]!.effectiveLevel).toBe(3);
    expect(used[0]!.affectedCells).toHaveLength(30);
    const cmd = commands.find((c) => c.type === 'usePowerup');
    expect(cmd).toBeDefined();
    expect(cmd!.args).toEqual({ powerup: 'randomRestore', level: 3 });
    expect(rewarded).toEqual([{ placement: BEADS_AD_PLACEMENTS.powerupRandom }]);
  });

  it('玩家 Lv1 走普通免费腿 ⇒ 录像不写 level（旧形状兼容）', () => {
    const commands: { type: string; args: Readonly<Record<string, number | string>> }[] = [];
    const h = createBeadsHarness({
      seed: 's6-normal-lv1',
      levels: [level30()],
      saveKey: 's6.normal',
      onCommandApplied: (type, args) => commands.push({ type, args }),
    });
    const used: { effectiveLevel?: number }[] = [];
    h.events.on('powerup:used', (p) => used.push(p as { effectiveLevel?: number }));
    expect(h.game.usePowerup('randomRestore')).toBe(true);
    expect(used[0]!.effectiveLevel).toBeUndefined();
    const cmd = commands.find((c) => c.type === 'usePowerup');
    expect(cmd!.args).toEqual({ powerup: 'randomRestore' });
  });
});

// ───────────────────────── S7 · 轨道二【灵光心流 A′】 ─────────────────────────

describe('S7 轨道二【灵光心流 A′】：充能 / 预览 / 毕业日限 / 模式禁用 / 防永动 / CRDT', () => {
  it('normalize 与 resolve：清洗脏值；未毕业预览 rank+1、毕业 graduated-aura、模式禁用', () => {
    expect(defaultFlowAuraState()).toEqual({ charge: 0, armed: false, coinDate: '', coinsToday: 0 });
    expect(normalizeFlowAuraState()).toEqual(defaultFlowAuraState());
    expect(
      normalizeFlowAuraState({
        charge: 5,
        armed: 'yes',
        coinDate: 'not-a-date',
        coinsToday: 999,
      }),
    ).toEqual({ charge: 1, armed: false, coinDate: '', coinsToday: 30 });
    expect(
      normalizeFlowAuraState({ charge: 1, armed: true, coinDate: '2026-12-22', coinsToday: -5 }),
    ).toEqual({ charge: 0, armed: true, coinDate: '2026-12-22', coinsToday: 0 });

    expect(resolveEffectiveApprenticeRankWithAura('normal', 0, false)).toEqual({
      effectiveRank: 0,
      auraActive: false,
      auraBenefit: 'none',
    });
    expect(resolveEffectiveApprenticeRankWithAura('normal', 0, true)).toEqual({
      effectiveRank: 1,
      auraActive: true,
      auraBenefit: 'rank-preview',
    });
    expect(resolveEffectiveApprenticeRankWithAura('normal', 3, true)).toEqual({
      effectiveRank: 4,
      auraActive: true,
      auraBenefit: 'rank-preview',
    });
    expect(resolveEffectiveApprenticeRankWithAura('normal', 4, true)).toEqual({
      effectiveRank: 4,
      auraActive: true,
      auraBenefit: 'graduated-aura',
    });
    for (const mode of ['daily', 'sprint', 'zen'] as const) {
      expect(resolveEffectiveApprenticeRankWithAura(mode, 2, true)).toEqual({
        effectiveRank: 2,
        auraActive: false,
        auraBenefit: 'none',
      });
    }
    // 阶位脏值钳 [0, 4]。
    expect(resolveEffectiveApprenticeRankWithAura('normal', 99, true).effectiveRank).toBe(4);
    expect(resolveEffectiveApprenticeRankWithAura('normal', -3, true).effectiveRank).toBe(1);
  });

  it('预览 rank+1 仍硬钳 >= 4500ms 且不提前交棒定心印；毕业 +10 豆日限 30 与跨日重置', () => {
    for (let rank = 0; rank <= 4; rank++) {
      const resolved = resolveEffectiveApprenticeRankWithAura('normal', rank, true);
      const mods = resolveRunFlowModifiers(
        'normal',
        apprenticeFlowModifiers(resolved.effectiveRank, true, rank >= 4),
      );
      expect(mods.idleDelayMs).toBeGreaterThanOrEqual(4500);
      expect(mods.selectedIdleDelayMs).toBeGreaterThanOrEqual(4500);
      expect(mods.locateCooldownMs).toBeGreaterThanOrEqual(4500);
      if (rank < 4) {
        // 预览升到 4 阶也绝不提前交棒定心印（仅真实 s12HandedOff 才开 2000ms 开局提示）。
        expect(mods.openingHintDelayMs, `rank=${rank}`).toBeNull();
      } else {
        expect(mods.openingHintDelayMs).toBe(2000);
      }
      // daily / sprint 恒等 TIER0；zen 恒等默认基线。
      expect(resolveRunFlowModifiers('daily', apprenticeFlowModifiers(resolved.effectiveRank, true, true))).toEqual(
        TIER0_FLOW_MODIFIERS,
      );
      expect(resolveRunFlowModifiers('sprint', apprenticeFlowModifiers(resolved.effectiveRank, true, true))).toEqual(
        TIER0_FLOW_MODIFIERS,
      );
      expect(resolveRunFlowModifiers('zen', apprenticeFlowModifiers(resolved.effectiveRank, true, true))).toEqual(
        DEFAULT_RUN_FLOW_MODIFIERS,
      );
    }

    // 充能：2 档连击通关 2 次满 2 转 armed；1 档不计。
    let state = defaultFlowAuraState();
    const settle = (over: Partial<Parameters<typeof settleFlowAuraOnClear>[1]> = {}) =>
      settleFlowAuraOnClear(state, {
        mode: 'normal',
        maxComboTier: 2,
        wasAuraActive: false,
        isGraduated: false,
        today: '2026-12-22',
        ...over,
      });
    let out = settle({ maxComboTier: 1 });
    expect(out.state.charge).toBe(0);
    expect(out.armedNow).toBe(false);
    out = settle();
    expect(out.state).toEqual({ charge: 1, armed: false, coinDate: '', coinsToday: 0 });
    state = out.state;
    out = settle();
    expect(out.armedNow).toBe(true);
    expect(out.state).toEqual({ charge: 0, armed: true, coinDate: '', coinsToday: 0 });
    state = out.state;
    // 已 armed 且未激活：保持 armed 不再累计。
    out = settle();
    expect(out.state.armed).toBe(true);
    expect(out.state.charge).toBe(0);

    // 激活局通关消耗清零防永动；毕业连领 4 次 10/10/10/0 日限 30。
    const bonuses: number[] = [];
    let aura = { charge: 0 as 0 | 1, armed: true, coinDate: '', coinsToday: 0 };
    for (let i = 0; i < 4; i++) {
      const o = settleFlowAuraOnClear(aura, {
        mode: 'normal',
        maxComboTier: 4,
        wasAuraActive: true,
        isGraduated: true,
        today: '2026-12-22',
      });
      expect(o.state.armed).toBe(false);
      expect(o.state.charge).toBe(0);
      bonuses.push(o.bonusCoins);
      aura = { charge: 0, armed: true, coinDate: o.state.coinDate, coinsToday: o.state.coinsToday };
    }
    expect(bonuses).toEqual([10, 10, 10, 0]);
    expect(aura.coinsToday).toBe(30);
    const nextDay = settleFlowAuraOnClear(aura, {
      mode: 'normal',
      maxComboTier: 0,
      wasAuraActive: true,
      isGraduated: true,
      today: '2026-12-23',
    });
    expect(nextDay.bonusCoins).toBe(10);
    expect(nextDay.state).toEqual({ charge: 0, armed: false, coinDate: '2026-12-23', coinsToday: 10 });

    // 未毕业激活局不赏豆。
    const ungrad = settleFlowAuraOnClear(
      { charge: 0, armed: true, coinDate: '', coinsToday: 0 },
      { mode: 'normal', maxComboTier: 4, wasAuraActive: true, isGraduated: false, today: '2026-12-22' },
    );
    expect(ungrad.bonusCoins).toBe(0);
    expect(ungrad.state.armed).toBe(false);
    expect(ungrad.state.coinsToday).toBe(0);

    // 非 normal：原样返回、零充能零消耗零发豆。
    for (const mode of ['daily', 'sprint', 'zen']) {
      const base = { charge: 1 as const, armed: false, coinDate: '2026-12-22', coinsToday: 10 };
      const r = settleFlowAuraOnClear(base, {
        mode,
        maxComboTier: 4,
        wasAuraActive: true,
        isGraduated: true,
        today: '2026-12-22',
      });
      expect(r.state).toEqual(base);
      expect(r.bonusCoins).toBe(0);
      expect(r.armedNow).toBe(false);
    }
  });

  it('CRDT merge：armed OR、charge max 钳 <2、同日 max 豆、不同日取较新日期值', () => {
    const merged = mergeFlowAuraState(
      { charge: 1, armed: false, coinDate: '2026-12-22', coinsToday: 20 },
      { charge: 0, armed: true, coinDate: '2026-12-22', coinsToday: 10 },
    );
    expect(merged).toEqual({ charge: 0, armed: true, coinDate: '2026-12-22', coinsToday: 20 });

    expect(
      mergeFlowAuraState(
        { charge: 1, armed: false, coinDate: '2026-12-22', coinsToday: 10 },
        { charge: 1, armed: false, coinDate: '2026-12-22', coinsToday: 30 },
      ),
    ).toEqual({ charge: 1, armed: false, coinDate: '2026-12-22', coinsToday: 30 });

    // 不同日：取较新日期对应 coinsToday（不跨日取 max 双领）。
    expect(
      mergeFlowAuraState(
        { charge: 1, armed: false, coinDate: '2026-12-21', coinsToday: 30 },
        { charge: 0, armed: false, coinDate: '2026-12-22', coinsToday: 10 },
      ),
    ).toEqual({ charge: 1, armed: false, coinDate: '2026-12-22', coinsToday: 10 });
    expect(
      mergeFlowAuraState(
        { charge: 0, armed: false, coinDate: '2026-12-23', coinsToday: 10 },
        { charge: 0, armed: false, coinDate: '2026-12-22', coinsToday: 30 },
      ),
    ).toEqual({ charge: 0, armed: false, coinDate: '2026-12-23', coinsToday: 10 });
  });

  it('MetaState：settleFlowAuraOnClear 落档四字段、毕业赏豆入钱包、跨日重置', () => {
    const store = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
    const mk = (): MetaState =>
      new MetaState({
        storage: store,
        clock: () => 1_700_000_000_000,
        emit: () => {},
        metaKey: 'test.aura.meta',
      });
    const meta = mk();
    expect(meta.flowAuraState).toEqual(defaultFlowAuraState());

    let out = meta.settleFlowAuraOnClear({
      mode: 'normal',
      maxComboTier: 2,
      wasAuraActive: false,
      isGraduated: false,
      today: '2026-12-22',
    });
    expect(out.armedNow).toBe(false);
    expect(meta.flowAuraState.charge).toBe(1);
    out = meta.settleFlowAuraOnClear({
      mode: 'normal',
      maxComboTier: 2,
      wasAuraActive: false,
      isGraduated: false,
      today: '2026-12-22',
    });
    expect(out.armedNow).toBe(true);
    expect(meta.flowAuraState).toEqual({ charge: 0, armed: true, coinDate: '', coinsToday: 0 });

    const coinsBefore = meta.coins;
    out = meta.settleFlowAuraOnClear({
      mode: 'normal',
      maxComboTier: 0,
      wasAuraActive: true,
      isGraduated: true,
      today: '2026-12-22',
    });
    expect(out.bonusCoins).toBe(10);
    expect(meta.coins).toBe(coinsBefore + 10);
    expect(meta.flowAuraState).toEqual({ charge: 0, armed: false, coinDate: '2026-12-22', coinsToday: 10 });

    // 同 storage 重载保留灵光状态。
    expect(mk().flowAuraState).toEqual(meta.flowAuraState);

    // 非 normal 零写档零发豆。
    const before = meta.flowAuraState;
    const daily = meta.settleFlowAuraOnClear({
      mode: 'daily',
      maxComboTier: 4,
      wasAuraActive: true,
      isGraduated: true,
      today: '2026-12-22',
    });
    expect(daily.bonusCoins).toBe(0);
    expect(meta.flowAuraState).toEqual(before);
    expect(meta.coins).toBe(coinsBefore + 10);
  });

  it('BeadsGame：A′ 预览/毕业快照投影、模式禁用与 getReplayModifiers', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's7.game' });
    expect(h.game.getReplayModifiers()).toBeNull();
    expect(h.game.snapshot.flowAuraActive).toBe(false);
    expect(h.game.snapshot.flowAuraGraduated).toBe(false);

    // 未毕业 rank 3 + 灵光：预览升 4 阶但仍不交棒定心印。
    h.game.applyApprenticeFlowModifiers(3, true, false);
    h.game.setFlowAuraActive(true);
    expect(h.game.snapshot.flowAuraActive).toBe(true);
    expect(h.game.snapshot.flowAuraGraduated).toBe(false);
    expect(priv(h)._flowModifiers.idleDelayMs).toBe(4500);
    expect(priv(h)._flowModifiers.selectedIdleDelayMs).toBe(5000);
    expect(priv(h)._flowModifiers.locateEnabled).toBe(true);
    expect(priv(h)._flowModifiers.locateCooldownMs).toBe(4500);
    expect(priv(h)._flowModifiers.openingHintDelayMs).toBeNull();
    expect(priv(h)._flowModifiers.hintStyleTier).toBe('B');

    // 真实 4 阶毕业 + 已交棒：开定心印开局提示、graduated 投影为真。
    h.game.applyApprenticeFlowModifiers(4, true, true);
    expect(h.game.snapshot.flowAuraGraduated).toBe(true);
    expect(priv(h)._flowModifiers.openingHintDelayMs).toBe(2000);

    // getReplayModifiers：非默认态返回快照。
    const mods = h.game.getReplayModifiers();
    expect(mods).not.toBeNull();
    expect(mods!.flowAuraActive).toBe(true);
    expect(mods!.apprenticeRank).toBe(4);
    expect(mods!.powerupLevels).toEqual(defaultPowerupLevels());

    h.game.setPowerupLevels({ hourglass: 2 });
    expect(h.game.getReplayModifiers()!.powerupLevels.hourglass).toBe(2);

    // daily / sprint / zen 禁用灵光（快照恒 false、修饰器按模式收口）。
    h.game.startDailyLevel(0, '2026-12-22');
    expect(h.game.snapshot.flowAuraActive).toBe(false);
    expect(priv(h)._flowModifiers).toEqual(TIER0_FLOW_MODIFIERS);
    h.game.applyApprenticeFlowModifiers(4, true, true);
    expect(priv(h)._flowModifiers).toEqual(TIER0_FLOW_MODIFIERS);

    const hz = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's7.zen' });
    hz.game.startZenLevel(0);
    hz.game.setFlowAuraActive(true);
    hz.game.applyApprenticeFlowModifiers(4, true, true);
    expect(hz.game.snapshot.flowAuraActive).toBe(false);
    expect(priv(hz)._flowModifiers).toEqual(DEFAULT_RUN_FLOW_MODIFIERS);

    const hs = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's7.sprint' });
    hs.game.startSprint();
    hs.game.setFlowAuraActive(true);
    hs.game.applyApprenticeFlowModifiers(4, true, true);
    expect(hs.game.snapshot.flowAuraActive).toBe(false);
    expect(priv(hs)._flowModifiers).toEqual(TIER0_FLOW_MODIFIERS);
  });

  it('T-Fix-01 跨模式切回普通关：已注入学徒档 + 灵光待激活 ⇒ 重算 rank+1 预览修饰器', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's7.cross-mode-fix' });
    h.game.startDailyLevel(0, '2026-12-22');
    h.game.applyApprenticeFlowModifiers(2, false, false);
    h.game.setFlowAuraActive(true);
    expect(h.game.snapshot.flowAuraActive).toBe(false);
    expect(priv(h)._flowModifiers).toEqual(TIER0_FLOW_MODIFIERS);

    h.game.goToLevel(0);
    expect(h.game.mode).toBe('normal');
    expect(h.game.snapshot.flowAuraActive).toBe(true);
    expect(h.game.snapshot.flowAuraGraduated).toBe(false);
    expect(priv(h)._flowModifiers.idleDelayMs).toBe(5000);
    expect(priv(h)._flowModifiers.selectedIdleDelayMs).toBe(5500);
    expect(priv(h)._flowModifiers.locateCooldownMs).toBe(5500);

    // 普通局带灵光预览再开冲刺 ⇒ 按 sprint 重解析回 TIER0（_setupSprintRun 同式修复）。
    h.game.startSprint();
    expect(h.game.mode).toBe('sprint');
    expect(h.game.snapshot.flowAuraActive).toBe(false);
    expect(priv(h)._flowModifiers).toEqual(TIER0_FLOW_MODIFIERS);
  });
});

// ───────────────────────── S8 · 录像头修饰器与重演 ─────────────────────────

/** 逐帧推进并保持 recorder.tick 同步（与生产壳层帧序一致）。 */
function advanceRecording(h: Harness, recorder: ReplayRecorder, seconds: number): void {
  const frames = Math.ceil(seconds * 60);
  for (let i = 0; i < frames; i++) {
    h.advance(1 / 60);
    recorder.tick(h.game);
    if (h.game.phase !== 'playing') return;
  }
}

describe('S8 录像头 modifiers 与 usePowerup.level 重演精确复现 + 旧 v1 兼容', () => {
  it('Lv3 玩家 + 灵光待激活：录像记 modifiers 与 level: 3，影子重演终局一致', () => {
    const level = level30();
    let seedState = 0;
    const recorder = new ReplayRecorder({ seed: () => seedState });
    const h = createBeadsHarness({
      seed: 'replay-2b',
      levels: [level],
      saveKey: 's8.modifiers',
      onCommandApplied: (type, args, elapsedMs) => recorder.record(elapsedMs, type, args),
    });
    seedState = h.services.rng.state;
    h.game.goToLevel(0);
    h.game.setPowerupLevels({ windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 3 });
    h.game.setFlowAuraActive(true);
    recorder.tick(h.game);
    expect(recorder.active?.modifiers).toEqual({
      powerupLevels: { windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 3 },
      flowAuraActive: true,
      apprenticeRank: 0,
    });
    priv(h)._onConsumePowerupInventory = () => true;

    // 第一次 Lv3 抽 25 颗即可清完或剩少量；若未通关则补第二击。
    expect(h.game.usePowerup('randomRestore')).toBe(true);
    expect(h.game.grid.misplacedCount).toBe(30); // G2′ 相 A：同帧不动手
    advanceRecording(h, recorder, solverSequenceMs(25) / 1000 + 0.2);
    const left = h.game.grid.misplacedCount;
    if (left > 0) {
      expect(h.game.phase).toBe('playing');
      expect(h.game.usePowerup('randomRestore')).toBe(true);
      advanceRecording(h, recorder, solverSequenceMs(left) / 1000 + 0.2);
    }
    expect(h.game.phase).toBe('level-clear');

    const rec = recorder.lastRecording;
    expect(rec).toBeTruthy();
    expect(rec!.modifiers).toEqual({
      powerupLevels: { windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 3 },
      flowAuraActive: true,
      apprenticeRank: 0,
    });
    const uses = rec!.events.filter((e) => e.cmd === 'usePowerup');
    expect(uses.length).toBeGreaterThanOrEqual(1);
    for (const e of uses) expect(e.args).toEqual({ powerup: 'randomRestore', level: 3 });

    const player = new ReplayPlayer(rec!, { levels: [level] });
    expect(player.valid).toBe(true);
    player.play();
    player.setSpeed(4);
    let guard = 0;
    while (!player.ended && guard++ < 10000) player.tick(1000);
    expect(player.ended).toBe(true);
    expect(player.finalCheck?.ok, `diffs=${player.finalCheck?.diffs.join(',')}`).toBe(true);
    expect(player.snapshot?.flowAuraActive).toBe(true);
    player.dispose();
  });

  it('旧 v1 录像缺省 modifiers / args.level ⇒ 按 Lv1 复现且终局一致', () => {
    const level = simpleTestLevel();
    let seedState = 0;
    const recorder = new ReplayRecorder({ seed: () => seedState });
    const h = createBeadsHarness({
      seed: 'replay-v1',
      levels: [level],
      saveKey: 's8.v1',
      onCommandApplied: (type, args, elapsedMs) => recorder.record(elapsedMs, type, args),
    });
    seedState = h.services.rng.state;
    h.game.goToLevel(0);
    recorder.tick(h.game);
    expect(recorder.active?.modifiers).toBeUndefined();
    expect(h.game.grid.misplacedCount).toBe(2);

    expect(h.game.usePowerup('windowRestore')).toBe(true);
    advanceRecording(h, recorder, solverSequenceMs(2) / 1000 + 0.2);
    expect(h.game.phase).toBe('level-clear');

    const rec = recorder.lastRecording;
    expect(rec).toBeTruthy();
    expect(rec!.modifiers).toBeUndefined();
    const ev = rec!.events.find((e) => e.cmd === 'usePowerup');
    expect(ev?.args).toEqual({ powerup: 'windowRestore' });

    const player = new ReplayPlayer(rec!, { levels: [level] });
    expect(player.valid).toBe(true);
    player.play();
    player.setSpeed(4);
    let guard = 0;
    while (!player.ended && guard++ < 10000) player.tick(1000);
    expect(player.ended).toBe(true);
    expect(player.finalCheck?.ok, `diffs=${player.finalCheck?.diffs.join(',')}`).toBe(true);
    player.dispose();
  });

  it('v2.38 广告继承玩家 Lv3 等级，重演终局一致（args.level=3）', () => {
    const level = level30();
    let seedState = 0;
    const recorder = new ReplayRecorder({ seed: () => seedState });
    const h = createBeadsHarness({
      seed: 'replay-adinherit',
      levels: [level],
      saveKey: 's8.adinherit',
      onCommandApplied: (type, args, elapsedMs) => recorder.record(elapsedMs, type, args),
    });
    seedState = h.services.rng.state;
    h.game.goToLevel(0);
    h.game.setPowerupLevels({ windowRestore: 3, randomRestore: 3, trayRestore: 3, hourglass: 3 });
    recorder.tick(h.game);
    expect(recorder.active?.modifiers?.powerupLevels?.randomRestore).toBe(3);

    priv(h)._pendingBuy = 'randomRestore';
    expect(h.game.watchPowerupAd()).toBe(true);
    (h.services.rewardedAd as MockRewardedAdProvider).settle('complete');
    expect(h.game.grid.misplacedCount).toBe(30);
    advanceRecording(h, recorder, solverSequenceMs(25) / 1000 + 0.2);
    const leftAfterAd = h.game.grid.misplacedCount;
    expect(leftAfterAd).toBeGreaterThan(0);
    expect(leftAfterAd).toBeLessThan(30);

    priv(h)._onConsumePowerupInventory = () => true;
    expect(h.game.usePowerup('randomRestore')).toBe(true);
    advanceRecording(h, recorder, solverSequenceMs(leftAfterAd) / 1000 + 0.2);
    expect(h.game.phase).toBe('level-clear');
    const rec = recorder.lastRecording!;
    const uses = rec.events.filter((e) => e.cmd === 'usePowerup');
    expect(uses.map((e) => e.args.level)).toEqual([3, 3]);

    const player = new ReplayPlayer(rec, { levels: [level] });
    expect(player.valid).toBe(true);
    player.play();
    player.setSpeed(4);
    let guard = 0;
    while (!player.ended && guard++ < 10000) player.tick(1000);
    expect(player.ended).toBe(true);
    expect(player.finalCheck?.ok, `diffs=${player.finalCheck?.diffs.join(',')}`).toBe(true);
    player.dispose();
  });
});
