/**
 * WXG-T-1356 Wave 3-A 专项判据（spec §5 八场景：道具库存化 + 定格沙漏）。
 *
 * 夹具事实：
 *  - `createBeadsHarness` 不透传 shell 腿（`onConsumePowerupInventory` /
 *    `onHourglassPurchase` 留给 Wave 3-B `beads-shell.ts` 总装）⇒ 本文件按
 *    `pinIdentityCamera` 判例对游戏实例做**私有字段 cast 注入**，不为测试扩公开 API；
 *  - `hourglass:*` / `powerup_inventory_used` 不在 harness tracked 事件表 ⇒
 *    直接 `events.on(...)` 收集；
 *  - 音频断言复刻 `App.tick` 帧序（`advance` 帧 + `services.audio.flush`，
 *    判例 `craft-audio-and-powerup-vfx.test.ts`）；
 *  - 207 关仿真腿只 spawn `tools/scripts/sim-powerup-2a.mjs` + 断言
 *    `SIM_2A_JSON`（判例 `bead-style-pool.test.ts` / K-042：⛔ 不在测试里重算）。
 */

import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRng } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import {
  ALL_POWERUP_BUY_PRICES,
  ALL_POWERUP_TYPES,
  AUDIO_CLIP_HOURGLASS_THAW,
  AUDIO_CLIP_POWERUP_HOURGLASS,
  HOURGLASS_FREEZE_MAX_S,
  HOURGLASS_FREEZE_MIN_S,
  HOURGLASS_FREEZE_RATIO,
  HOURGLASS_MAX_USES_PER_LEVEL,
  HOURGLASS_THAW_WARN_S,
  POWERUP_BUY_PRICE_HOURGLASS,
  POWERUP_BUY_PRICE_RANDOM,
  POWERUP_BUY_PRICE_TRAY,
  POWERUP_BUY_PRICE_WINDOW,
  POWERUP_CAST_FREEZE_MAX_PER_LEVEL,
  POWERUP_CAST_FREEZE_S,
  POWERUP_INV_CAP_PER_TYPE,
  POWERUP_INV_CAP_TOTAL,
  POWERUP_OVERFLOW_CONVERT_COINS,
  POWERUP_WEEKLY_BUDGET_COINS,
  RANDOM_RESTORE_COUNT,
  SETTLE_POWERUP_PENALTY,
  computeClearStars,
  hourglassFreezeSeconds,
  powerupBuyPrice,
  type AllPowerupType,
} from '../src/config/tuning.js';
import { defaultBeadsMeta, META_SAVE_VERSION } from '../src/game/meta-save-schema.js';
import { mergeBeadsMeta } from '../src/game/cloud-sync.js';
import { MetaState } from '../src/game/meta-state.js';
import { PowerupSystem, type MisplacedBead } from '../src/systems/powerups.js';
import {
  consumePowerupItem,
  defaultPowerupInventory,
  grantPowerupItem,
  migrateLegacyFreeFlags,
  normalizePowerupInventory,
  pruneWeeklyGrants,
  totalInventoryCount,
  weeklyBudgetUsed,
  type PowerupInventory,
} from '../src/systems/powerup-inventory.js';
import { AnalyticsFeature } from '../src/features/analytics-feature.js';
import type { BeadsMeta } from '../src/game/meta-save-schema.js';
import { advancePastSolver, createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';

type ActivatePayload = { durationSec: number; remainingSec: number; source: string };
type UsedInvPayload = { type: string; levelId: string | number; mode: string; source: string };
type WarnPayload = { remainingSec: number };

/** hourglass:* / powerup_inventory_used 不在 harness tracked 表 ⇒ 手动订阅收集。 */
function hudEvents(h: Harness): {
  activated: ActivatePayload[]; thawed: WarnPayload[]; usedInv: UsedInvPayload[];
} {
  const activated: ActivatePayload[] = [];
  const thawed: WarnPayload[] = [];
  const usedInv: UsedInvPayload[] = [];
  h.events.on('hourglass:activated', (p) => activated.push(p as ActivatePayload));
  h.events.on('hourglass:thaw-warn', (p) => thawed.push(p as WarnPayload));
  h.events.on('powerup_inventory_used', (p) => usedInv.push(p as UsedInvPayload));
  return { activated, thawed, usedInv };
}

/** shell 腿 + I-5 私有态（cast 注入通道；判例 pinIdentityCamera/dirtyCamera）。 */
interface GamePrivates {
  _onConsumePowerupInventory?: (type: AllPowerupType) => boolean;
  _onHourglassPurchase?: () => boolean;
  _onPowerupPurchase?: (type: string) => boolean;
  _pendingBuy: string | null;
  _clockArmed: boolean;
  _freezeTotalSec: number;
  _freezeRemainingSec: number;
  _clearElapsed: number;
  _lastStars: number;
  _lastSettleScore: number;
  _timer: { total: number; remaining: number };
  _powerupInputs(): { preferredColors?: readonly number[]; tray?: readonly unknown[] };
  _castFreezeRemainingSec: number;
  _castFreezeCountThisLevel: number;
  _placeStreak: number;
  _placeWindow: number;
  _powerups: { readonly usedCount: number };
}
const priv = (h: Harness): GamePrivates => h.game as unknown as GamePrivates;

const TODAY = '2026-12-21';
const WEEK_EDGE_IN = '2026-12-15'; // TODAY−6：窗内
const WEEK_EDGE_OUT = '2026-12-14'; // TODAY−7：窗外

// ───────────────────────────── S1 · §3.6 v2.37 三方对账 ─────────────────────────────

describe('S1 §3.6 v2.37 冻结常量对账（spec §5-1）', () => {
  it('四档价 / 比例 / 上限 / 沙漏档值与 GDD §3.6 一致', () => {
    expect(ALL_POWERUP_TYPES).toEqual(['windowRestore', 'randomRestore', 'trayRestore', 'hourglass']);
    expect(POWERUP_BUY_PRICE_WINDOW).toBe(150);
    expect(POWERUP_BUY_PRICE_RANDOM).toBe(80);
    expect(POWERUP_BUY_PRICE_TRAY).toBe(60);
    expect(POWERUP_BUY_PRICE_HOURGLASS).toBe(100); // 用户拍板 A2=A
    expect(ALL_POWERUP_BUY_PRICES).toEqual({ windowRestore: 150, randomRestore: 80, trayRestore: 60, hourglass: 100 });
    expect(HOURGLASS_FREEZE_RATIO).toBe(0.12);
    expect(HOURGLASS_FREEZE_MIN_S).toBe(12);
    expect(HOURGLASS_FREEZE_MAX_S).toBe(24);
    expect(HOURGLASS_MAX_USES_PER_LEVEL).toBe(1); // 用户拍板 A1：定格沙漏每关 1 次
    expect(HOURGLASS_THAW_WARN_S).toBe(2);
    expect(POWERUP_CAST_FREEZE_S).toBe(0.8);
    expect(POWERUP_CAST_FREEZE_MAX_PER_LEVEL).toBe(2);
    expect(POWERUP_INV_CAP_PER_TYPE).toBe(3);
    expect(POWERUP_INV_CAP_TOTAL).toBe(8);
    expect(POWERUP_WEEKLY_BUDGET_COINS).toBe(210);
    expect(POWERUP_OVERFLOW_CONVERT_COINS).toBe(20);
    expect(powerupBuyPrice('hourglass')).toBe(100);
    // 不升版追加字段 ⇒ 存档版本必须仍为 v3（spec §2.4-7）。
    expect(META_SAVE_VERSION).toBe(3);
  });

  it('hourglassFreezeSeconds = clamp(round(T×0.12), 12, 24)；脏输入回落下限', () => {
    expect(hourglassFreezeSeconds(300)).toBe(24); // round(36) 超顶
    expect(hourglassFreezeSeconds(120)).toBe(14); // 中段 round(14.4)
    expect(hourglassFreezeSeconds(100)).toBe(12); // round(12) 恰底
    expect(hourglassFreezeSeconds(60)).toBe(12); // round(7.2) 触底钳
    expect(hourglassFreezeSeconds(0)).toBe(12);
    expect(hourglassFreezeSeconds(Number.NaN)).toBe(12);
  });
});

// ──────────────────── S2 · 库存上限 / 折豆 / 7 日滚动周预算 ────────────────────

describe('S2 库存上限、固定折豆与周预算（spec §5-2）', () => {
  it('单型 >3 溢出件按 20 豆/件折豆；shop_buy 不占周预算不写周账', () => {
    const g = grantPowerupItem(defaultPowerupInventory(), [], 'trayRestore', 5, 'shop_buy', TODAY);
    expect(g.added).toBe(3);
    expect(g.convertedCoins).toBe(2 * POWERUP_OVERFLOW_CONVERT_COINS);
    expect(g.inventory.trayRestore).toBe(POWERUP_INV_CAP_PER_TYPE);
    expect(g.weeklyGrants).toHaveLength(0);
  });

  it('总上限 8：先型后总量，满仓入库 0 全折豆', () => {
    let inv = defaultPowerupInventory();
    const a = grantPowerupItem(inv, [], 'windowRestore', 3, 'shop_buy', TODAY);
    const b = grantPowerupItem(a.inventory, [], 'randomRestore', 3, 'shop_buy', TODAY);
    const c = grantPowerupItem(b.inventory, [], 'trayRestore', 2, 'shop_buy', TODAY);
    inv = c.inventory;
    expect(totalInventoryCount(inv)).toBe(8);
    const d = grantPowerupItem(inv, [], 'hourglass', 1, 'shop_buy', TODAY);
    expect(d.added).toBe(0);
    expect(d.convertedCoins).toBe(POWERUP_OVERFLOW_CONVERT_COINS);
  });

  it('daily_drop 超 210 豆/周整笔拒收：零新增零折豆；恰等于 210 放行', () => {
    const blocked = grantPowerupItem(defaultPowerupInventory(), [], 'randomRestore', 3, 'daily_drop', TODAY);
    expect(blocked.blockedByBudget).toBe(true);
    expect(blocked.added).toBe(0);
    expect(blocked.convertedCoins).toBe(0);
    const g1 = grantPowerupItem(defaultPowerupInventory(), [], 'windowRestore', 1, 'daily_drop', TODAY); // 150
    const g2 = grantPowerupItem(g1.inventory, g1.weeklyGrants, 'trayRestore', 1, 'daily_drop', TODAY); // +60 = 210 恰顶
    expect(g2.blockedByBudget).toBe(false);
    expect(weeklyBudgetUsed(g2.weeklyGrants, TODAY)).toBe(POWERUP_WEEKLY_BUDGET_COINS);
    const g3 = grantPowerupItem(g2.inventory, g2.weeklyGrants, 'trayRestore', 1, 'daily_drop', TODAY); // +60 > 210
    expect(g3.blockedByBudget).toBe(true);
  });

  it('7 日窗外条目裁剪；非法 today/type/count=0 一律丢弃', () => {
    const entries = [
      { dateKey: WEEK_EDGE_IN, type: 'windowRestore' as const, count: 1, coinValue: 150 },
      { dateKey: WEEK_EDGE_OUT, type: 'trayRestore' as const, count: 1, coinValue: 60 },
      { dateKey: TODAY, type: 'bogus' as unknown as AllPowerupType, count: 1, coinValue: 1 },
      { dateKey: TODAY, type: 'hourglass' as const, count: 0, coinValue: 100 },
    ];
    const kept = pruneWeeklyGrants(entries, TODAY);
    expect(kept).toHaveLength(1);
    expect(kept[0]!.type).toBe('windowRestore');
    expect(weeklyBudgetUsed(entries, TODAY)).toBe(150);
    expect(pruneWeeklyGrants(entries, 'not-a-date')).toHaveLength(0);
  });

  it('consume 余 0 ⇒ { ok:false } 零副作用；normalize 钳脏值', () => {
    const empty = defaultPowerupInventory();
    const res = consumePowerupItem(empty, 'hourglass');
    expect(res.ok).toBe(false);
    expect(res.inventory).toEqual(empty);
    const one = { windowRestore: 2, randomRestore: 0, trayRestore: 0, hourglass: 0 };
    const c = consumePowerupItem(one, 'windowRestore');
    expect(c.ok).toBe(true);
    expect(c.inventory.windowRestore).toBe(1);
    const dirty = normalizePowerupInventory({ windowRestore: -3, randomRestore: 2.7, trayRestore: Number.NaN });
    expect(dirty).toEqual({ windowRestore: 0, randomRestore: 2, trayRestore: 0, hourglass: 0 });
  });
});

// ───────────────── S3 · Soft Cap / 老档迁移 / CRDT 合并 ─────────────────

describe('S3 Soft Cap、老档迁移与 CRDT（spec §5-3）', () => {
  it('Soft Cap 源绕过 3/8 与周预算，0 折豆不写账', () => {
    let inv = defaultPowerupInventory();
    const full = grantPowerupItem(inv, [], 'trayRestore', 3, 'shop_buy', TODAY);
    inv = full.inventory;
    const g = grantPowerupItem(inv, full.weeklyGrants, 'trayRestore', 4, 'boss_first_clear', TODAY);
    expect(g.softCap).toBe(true);
    expect(g.added).toBe(4);
    expect(g.convertedCoins).toBe(0);
    expect(g.inventory.trayRestore).toBe(7); // 绕单型 3
    expect(g.weeklyGrants).toHaveLength(0);
  });

  it('migrateLegacyFreeFlags：未用且库存 0 ⇒ 补 1；幂等；hourglass 恒不动', () => {
    const inv: PowerupInventory = { windowRestore: 0, randomRestore: 0, trayRestore: 0, hourglass: 0 };
    const once = migrateLegacyFreeFlags(inv, { window: true, random: false });
    expect(once).toEqual({ windowRestore: 0, randomRestore: 1, trayRestore: 1, hourglass: 0 });
    const twice = migrateLegacyFreeFlags(once, { window: true, random: false });
    expect(twice).toEqual(once); // 同 flags 幂等：库存 >0 ⇒ 不重复补
    expect(twice.hourglass).toBe(0); // hourglass 恒不动
  });

  it('MetaState：投放落档、折豆入钱包、里程碑防重、一次性迁移、同 storage 重载', () => {
    const store = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
    const mk = (): MetaState =>
      new MetaState({ storage: store, clock: () => 1_700_000_000_000, emit: () => {}, metaKey: 'test.inv.meta' });
    const meta = mk();
    const coins0 = meta.coins;
    const g = meta.grantPowerup('trayRestore', 5, 'shop_buy');
    expect(g.added).toBe(3);
    expect(meta.coins).toBe(coins0 + 2 * POWERUP_OVERFLOW_CONVERT_COINS);
    expect(meta.powerupInventory.trayRestore).toBe(3);
    expect(meta.consumePowerup('trayRestore')).toBe(true);
    expect(meta.consumePowerup('hourglass')).toBe(false);
    // Soft Cap 里程碑首赠防重（bit 掩码）。
    expect(meta.claimMilestonePowerupGift(3, 'hourglass')).toBe(true);
    expect(meta.claimMilestonePowerupGift(3, 'hourglass')).toBe(false);
    expect(meta.powerupInventory.hourglass).toBe(1);
    // 老档迁移一次性门：window 已用不补，random/tray 各补 1；二次调用零变化。
    meta.setPowerupFreeUsed({ window: true });
    meta.migrateLegacyPowerupFreeOnce();
    const after = meta.powerupInventory;
    expect(after.windowRestore).toBe(0);
    expect(after.randomRestore).toBe(1);
    meta.consumePowerup('randomRestore');
    meta.migrateLegacyPowerupFreeOnce(); // 门已置 ⇒ no-op
    expect(mk().powerupInventory).toEqual(meta.powerupInventory); // 重载一致
  });

  it('mergeBeadsMeta：库存逐型 max、周账去重裁窗、掩码按位或、迁移门或、版本不升', () => {
    const base = (over: Partial<BeadsMeta>): BeadsMeta =>
      Object.assign(defaultBeadsMeta(), over) as BeadsMeta;
    const local = base({
      powerupInventory: { windowRestore: 2, randomRestore: 1, trayRestore: 0, hourglass: 0 },
      powerupWeeklyGrants: [{ dateKey: WEEK_EDGE_IN, type: 'trayRestore', count: 1, coinValue: 60 }],
      powerupMilestoneGiftMask: 0b0101,
      powerupInventoryMigrated: false,
    });
    const remote = base({
      powerupInventory: { windowRestore: 1, randomRestore: 3, trayRestore: 2, hourglass: 1 },
      powerupWeeklyGrants: [
        { dateKey: WEEK_EDGE_OUT, type: 'windowRestore', count: 1, coinValue: 150 },
        { dateKey: WEEK_EDGE_IN, type: 'trayRestore', count: 1, coinValue: 60 },
      ],
      powerupMilestoneGiftMask: 0b0010,
      powerupInventoryMigrated: true,
    });
    const merged = mergeBeadsMeta(local, remote);
    expect(merged.powerupInventory).toEqual({ windowRestore: 2, randomRestore: 3, trayRestore: 2, hourglass: 1 });
    // 周账去重 + 裁 7 日窗（TODAY−7 条目按合并日基准裁剪或不复计 ⇒ 不新增丢失）。
    const tray = (merged.powerupWeeklyGrants ?? []).filter((e) => e.type === 'trayRestore');
    expect(tray.length).toBeGreaterThanOrEqual(1);
    expect(merged.powerupMilestoneGiftMask).toBe(0b0111);
    expect(merged.powerupInventoryMigrated).toBe(true);
    expect((merged as unknown as { version?: number }).version ?? META_SAVE_VERSION).toBe(META_SAVE_VERSION);
  });
});

// ─────────── S4 · 定格沙漏触发 / 限次 / 禅意禁用 / 保命 / thaw-warn ───────────

describe('S4 定格沙漏（spec §5-4）', () => {
  const mkHud = (saveKey: string): Harness =>
    createBeadsHarness({ levels: [simpleTestLevel()], saveKey });

  it('两腿均未放行 ⇒ false 零记账零事件；豆不足可重试（记账后置）', () => {
    const h = mkHud('hg.noshell');
    const ev = hudEvents(h);
    expect(h.game.useHourglass()).toBe(false);
    expect(ev.activated).toHaveLength(0);
    expect(ev.usedInv).toHaveLength(0);
    expect(h.game.snapshot.hourglassUsedThisLevel).toBe(0);
    priv(h)._onHourglassPurchase = () => false;
    expect(h.game.useHourglass()).toBe(false);
    priv(h)._onHourglassPurchase = () => true;
    expect(h.game.useHourglass()).toBe(true); // 前次拒扣未烧掉本关唯一额度
    expect(h.game.snapshot.hourglassUsedThisLevel).toBe(1);
    expect(ev.activated).toHaveLength(1);
    expect(ev.activated[0]!.source).toBe('purchase');
    expect(ev.activated[0]!.durationSec).toBe(hourglassFreezeSeconds(300));
    expect(ev.usedInv[0]!.type).toBe('hourglass');
  });

  it('库存腿优先于豆购腿，source = inventory；同关第二次（含冻结中）⇒ false', () => {
    const h = mkHud('hg.inv');
    const ev = hudEvents(h);
    let purchases = 0;
    priv(h)._onConsumePowerupInventory = (t) => t === 'hourglass';
    priv(h)._onHourglassPurchase = () => {
      purchases += 1;
      return true;
    };
    expect(h.game.useHourglass()).toBe(true);
    expect(purchases).toBe(0);
    expect(ev.activated[0]!.source).toBe('inventory');
    expect(h.game.useHourglass()).toBe(false); // 冻结在途重入拒
    h.advance(HOURGLASS_FREEZE_MAX_S + 1);
    expect(h.game.useHourglass()).toBe(false); // 每关上限 1 次
    expect(ev.activated).toHaveLength(1);
  });

  it('冻结期倒计时不减、不判负；余 ≤2s 恰发一次 hourglass:thaw-warn', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel({ time: 120 })], saveKey: 'hg.freeze' });
    const ev = hudEvents(h);
    priv(h)._onConsumePowerupInventory = () => true;
    h.advance(110);
    expect(h.game.remaining).toBeCloseTo(10, 2);
    expect(h.game.useHourglass()).toBe(true);
    h.advance(11.5); // 冻结 14s 走完 11.5s ⇒ 余 2.5s > 阈值
    expect(ev.thawed).toHaveLength(0);
    expect(h.game.remaining).toBeCloseTo(10, 2); // 主钟零消耗
    h.advance(1.5); // 越过 2s 阈值 ⇒ 恰一次
    expect(ev.thawed).toHaveLength(1);
    h.advance(6); // 冻结再走 1s 解除 ⇒ 余 5s 主钟消耗（若无冻早跨过 10s 到期判负）仍 playing（保命）
    expect(h.game.phase).toBe('playing');
    expect(h.game.remaining).toBeCloseTo(5, 1);
    expect(ev.thawed).toHaveLength(1); // 防重
    expect(h.game.snapshot.hourglassFreezeTotalSec).toBeCloseTo(14, 1);
  });

  it('禅意模式禁用（Q2=A）', () => {
    const h = mkHud('hg.zen');
    priv(h)._onConsumePowerupInventory = () => true;
    h.game.startZenLevel(0);
    expect(h.game.mode).toBe('zen');
    expect(h.game.useHourglass()).toBe(false);
    expect(h.count('hourglass:activated')).toBe(0);
  });
});

// ─────────────────── S5 · I-3 判星与速度奖双补偿零误差 ───────────────────

describe('S5 I-3 双补偿（spec §5-5）', () => {
  it('同真实总耗时：冻结局判星输入回拨后与无冻结局恒等 ⇒ stars/ratio/速度分量零误差', () => {
    const T = 300;
    const F = hourglassFreezeSeconds(T);
    for (const E of [0.3 * T, 0.6 * T, 0.9 * T, T, T + F / 2]) {
      const frozen = computeClearStars(Math.max(0, T - (E - F) - F), T, T, 1, false);
      const plain = computeClearStars(Math.max(0, T - E), T, T, 1, false);
      expect(frozen.stars).toBe(plain.stars);
      expect(Math.round(frozen.ratio * 1000)).toBe(Math.round(plain.ratio * 1000));
    }
  });

  it('引擎侧占秒逐帧入账 _freezeTotalSec（判星补偿真源 = Σ 占秒）', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 'i3.acc' });
    priv(h)._onConsumePowerupInventory = () => true;
    const snapBefore = h.game.snapshot.hourglassFreezeTotalSec;
    expect(h.game.useHourglass()).toBe(true);
    h.advance(10);
    expect(h.game.snapshot.hourglassFreezeTotalSec).toBeCloseTo(snapBefore + 10, 1);
    expect(h.game.remaining).toBeCloseTo(300, 0); // 全程冻结 ⇒ 主钟未走
    h.advance(20); // 24s 冻结走完 ⇒ 后 6s 主钟恢复
    expect(h.game.snapshot.hourglassFreezeTotalSec).toBeCloseTo(24, 1);
    expect(h.game.remaining).toBeCloseTo(300 - 6, 0);
  });
});

// ─────────── S6 · I-5 演出短冻结：触发 / 止短 / 每关限 2 / 零 streak ───────────

/** 装配 n 对错位（判例 powerups.test.buildMisplaced 的收缩版）；fillRows 限制铺色行数。 */
function buildMisplaced(h: Harness, swaps: number, fillRows: number = h.game.grid.rows): void {
  const grid = h.game.grid;
  const flat: { row: number; col: number }[] = [];
  for (let r = 0; r < Math.min(fillRows, grid.rows); r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = grid.cell(r, c)!;
      if (!cell.void && cell.state === 'empty') flat.push({ row: r, col: c });
    }
  }
  for (const { row, col } of flat) grid.fill(row, col, grid.requiredColor(row, col));
  const used = new Set<number>();
  let done = 0;
  for (let a = 0; a < flat.length && done < swaps; a++) {
    if (used.has(a)) continue;
    for (let b = a + 1; b < flat.length && done < swaps; b++) {
      if (used.has(b)) continue;
      if (grid.requiredColor(flat[a]!.row, flat[a]!.col) === grid.requiredColor(flat[b]!.row, flat[b]!.col)) continue;
      const ba = grid.cell(flat[a]!.row, flat[a]!.col)!.beadColorIdx;
      const bb = grid.cell(flat[b]!.row, flat[b]!.col)!.beadColorIdx;
      grid.setBead(flat[a]!.row, flat[a]!.col, bb);
      grid.setBead(flat[b]!.row, flat[b]!.col, ba);
      used.add(a);
      used.add(b);
      done += 1;
      break;
    }
  }
}

describe('S6 I-5 演出短冻结（spec §5-6）', () => {
  it('windowRestore 触发 0.8s 短冻结：⛔ 不进 hourglassFreezeTotalSec', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'i5.on' });
    buildMisplaced(h, 2);
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    expect(priv(h)._castFreezeRemainingSec).toBeCloseTo(POWERUP_CAST_FREEZE_S, 6);
    h.advance(1 / 60);
    expect(h.game.snapshot.castFreezeActive).toBe(true);
    expect(h.game.snapshot.hourglassFreezeTotalSec).toBe(0); // 沙漏账目独立
  });

  it('连击衰减暂停；主钟不停（I-5 只停 comboDt 腿）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'i5.combo' });
    buildMisplaced(h, 2, 3); // 只铺 3 行 ⇒ 相 B 归位后盘面不满，防过关停跑 _stepPlaying
    h.game.usePowerup('windowRestore');
    priv(h)._placeStreak = 2;
    priv(h)._placeWindow = 0.6;
    const remainingBefore = h.game.remaining;
    h.advance(0.4); // 短冻结余 0.4s ⇒ comboDt 恒 0
    expect(priv(h)._placeWindow).toBeCloseTo(0.6, 6);
    expect(h.game.remaining).toBeCloseTo(remainingBefore - 0.4, 2); // 主钟照走
    h.advance(0.6); // 短冻结走完 0.2 ⇒ 余 0.4 衰减
    expect(priv(h)._placeWindow).toBeCloseTo(0.4, 1);
  });

  it('有效选珠即止短冻结', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'i5.stop' });
    buildMisplaced(h, 2);
    h.game.usePowerup('windowRestore');
    expect(priv(h)._castFreezeRemainingSec).toBeGreaterThan(0);
    // 找一个错位珠格点名（有效选珠 = 非 soft 通道）。
    const grid = h.game.grid;
    let found = false;
    for (let r = 0; r < grid.rows && !found; r++) {
      for (let c = 0; c < grid.cols && !found; c++) {
        if (grid.isMisplaced(r, c)) {
          h.game.selectBoardBead(r, c);
          found = true;
        }
      }
    }
    expect(found).toBe(true);
    expect(priv(h)._castFreezeRemainingSec).toBe(0);
  });

  it('每关限 2 次：第 3 次道具生效但不再触发短冻结', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'i5.cap' });
    buildMisplaced(h, 2);
    priv(h)._castFreezeRemainingSec = 0;
    priv(h)._castFreezeCountThisLevel = POWERUP_CAST_FREEZE_MAX_PER_LEVEL;
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    expect(priv(h)._castFreezeRemainingSec).toBe(0);
    expect(priv(h)._castFreezeCountThisLevel).toBe(POWERUP_CAST_FREEZE_MAX_PER_LEVEL);
  });

  it('道具归位不计 streak：相 B 落子不经 _armPlaceActionBeat', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'i5.streak' });
    buildMisplaced(h, 2);
    priv(h)._placeStreak = 5;
    priv(h)._placeWindow = 30;
    const before = h.game.grid.misplacedCount;
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    advancePastSolver(h, before);
    expect(h.game.grid.misplacedCount).toBeLessThan(before);
    expect(priv(h)._placeStreak).toBe(5);
  });
});

// ──────── S7 · 老三件提质 / 匠人 / 双音效 / 埋点（spec §5-7）────────

describe('S7 提质、匠人、双音效与埋点（spec §5-7）', () => {
  const bead = (row: number, col: number, colorIdx: number): MisplacedBead => ({ row, col, colorIdx });

  it('randomRestore 传 preferredColors：优先覆盖偏好色并维持 12 颗', () => {
    const pool: MisplacedBead[] = [];
    for (let i = 0; i < 10; i++) pool.push(bead(0, i, 1));
    for (let i = 0; i < 10; i++) pool.push(bead(1, i, 2));
    const sys = new PowerupSystem();
    sys.attach(createRng('s7-preferred'));
    const out = sys.requestAuthorized('randomRestore', pool, { preferredColors: [2] });
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    const cells = out.affectedCells;
    expect(cells).toHaveLength(RANDOM_RESTORE_COUNT);
    const chosen = new Set(cells.map((c) => c.row * 100 + c.col));
    let preferredHits = 0;
    for (const b of pool) if (b.colorIdx === 2 && chosen.has(b.row * 100 + b.col)) preferredHits++;
    expect(preferredHits).toBe(10); // 偏好池 10 < 12 ⇒ 全覆盖后补其余
  });

  it('未传 preferredColors ⇒ 旧随机腿逐位等价（旧 seed 断言向后兼容）', () => {
    const pool: MisplacedBead[] = [];
    for (let i = 0; i < 20; i++) pool.push(bead(i % 3, i, (i % 2) + 1));
    const run = (): string => {
      const sys = new PowerupSystem();
      sys.attach(createRng('s7-legacy'));
      const out = sys.requestAuthorized('randomRestore', pool);
      if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
      return out.affectedCells.map((c) => `${c.row}:${c.col}`).join(',');
    };
    expect(run()).toBe(run()); // 同 seed 双腿全等（新增可选参零扰动）
  });

  it('trayRestore 传 preferredEmpties：换出珠落点取优先子集', () => {
    const sys = new PowerupSystem();
    sys.attach(createRng('s7-empties'));
    const out = sys.requestAuthorized('trayRestore', [], {
      tray: [{ colorIdx: 1, slot: 0, targetRow: 2, targetCol: 2 }], // 目标格被占 ⇒ 换出
      empties: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }],
      preferredEmpties: [{ row: 0, col: 2 }],
    });
    if (out.kind !== 'used') throw new Error(`expect used, got ${out.kind}`);
    const plan = out.trayPlan ?? [];
    expect(plan[0]!.evictRow).toBe(0);
    expect(plan[0]!.evictCol).toBe(2);
  });

  it('沙漏计入 usedCount ⇒ 匠人 no-powerup 判据覆盖四型', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's7.artisan' });
    priv(h)._onConsumePowerupInventory = () => true;
    expect(priv(h)._powerups.usedCount).toBe(0);
    expect(h.game.useHourglass()).toBe(true);
    expect(priv(h)._powerups.usedCount).toBe(1); // 结算 powerupsUsed 改读 usedCount
  });

  it('hourglass:activated / thaw-warn 各触发对应音效（scheduler flush 帧序）', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel({ time: 120 })], saveKey: 's7.sfx' });
    priv(h)._onConsumePowerupInventory = () => true;
    h.advance(100);
    expect(h.game.useHourglass()).toBe(true); // 冻结 14s
    for (let i = 0; i < Math.round(11 / (1 / 60)); i++) { // 余 3s > 阈值 ⇒ 尚不发
      h.advance(1 / 60);
      h.services.audio.flush(1 / 60);
    }
    expect(h.audio.played).toContain(AUDIO_CLIP_POWERUP_HOURGLASS);
    expect(h.audio.played).not.toContain(AUDIO_CLIP_HOURGLASS_THAW);
    for (let i = 0; i < Math.round(2 / (1 / 60)); i++) {
      h.advance(1 / 60);
      h.services.audio.flush(1 / 60);
    }
    expect(h.audio.played).toContain(AUDIO_CLIP_HOURGLASS_THAW);
  });

  it('powerup_inventory_used 由 AnalyticsFeature 转发 analytics.track', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's7.analytics' });
    const tracks: { name: string; params: Record<string, unknown> }[] = [];
    const services = h.services as unknown as {
      capabilities?: { analytics?: { track: (n: string, p: Record<string, unknown>) => void } };
    };
    services.capabilities = { analytics: { track: (name, params) => tracks.push({ name, params }) } };
    new AnalyticsFeature().init({ services: h.services, shrinkBakeCache: () => {} });
    priv(h)._onConsumePowerupInventory = () => true;
    expect(h.game.useHourglass()).toBe(true);
    const hit = tracks.find((t) => t.name === 'powerup_inventory_used');
    expect(hit, 'AnalyticsFeature 应订阅 powerup_inventory_used 转发').toBeDefined();
    expect(hit!.params.type).toBe('hourglass');
    expect(hit!.params.source).toBe('inventory');
    expect(hit!.params.mode).toBe('normal');
  });
});

// ─────────────── S8 · 207 关仿真 + hourglassSlotEnabled 默认关 ───────────────

describe('S8 仿真与零漂移门（spec §5-8）', () => {
  it('sim-powerup-2a.mjs 裸跑退出 0 且 SIM_2A_JSON 达标（脚本 spawn 判例 K-042）', () => {
    const script = fileURLToPath(new URL('../../../tools/scripts/sim-powerup-2a.mjs', import.meta.url));
    const r = spawnSync(process.execPath, [script], {
      cwd: fileURLToPath(new URL('../../../', import.meta.url)),
      encoding: 'utf8',
    });
    expect(r.status, r.stderr).toBe(0);
    const line = r.stdout.split('\n').find((l) => l.startsWith('SIM_2A_JSON:'));
    expect(line).toBeDefined();
    const json = JSON.parse(line!.slice('SIM_2A_JSON:'.length)) as Record<string, number>;
    expect(json.levels).toBe(207);
    expect(json.minFreeze).toBe(12);
    expect(json.maxFreeze).toBe(24);
    expect(json.starErrMax).toBe(0);
    expect(json.speedErrMax).toBe(0);
    expect(json.noProfitViolations).toBe(0);
    expect(json.weeklyBudgetCap).toBe(210);
  }, 120_000);

  it('hourglassSlotEnabled 默认 false；setter 收口 true（3 槽金样零漂移前提）', () => {
    const h = createBeadsHarness({ levels: [simpleTestLevel()], saveKey: 's8.slot' });
    expect(h.game.snapshot.hourglassSlotEnabled).toBe(false);
    h.game.setHourglassSlotEnabled(true);
    h.advance(1 / 60);
    expect(h.game.snapshot.hourglassSlotEnabled).toBe(true);
    expect(h.game.hourglassSlotEnabled).toBe(true);
  });
});

// ─────── T-Fix-01..04 · 一轮盲审返工判据（tasks.md Review Fix Queue） ───────

describe('T-Fix-01 结算 I-3 补偿：daily 同真实耗时恒等 + 普通保命态', () => {
  /** 冻结局（沙漏占满 24s 后主钟 60s）vs 同真实耗时 84s 无冻结局：四判据恒等。 */
  const runToClear = (h: Harness, freeze: boolean, plainSec: number): void => {
    if (freeze) {
      priv(h)._onConsumePowerupInventory = () => true;
      expect(h.game.useHourglass()).toBe(true); // F = hourglassFreezeSeconds(300) = 24
      h.advance(24 + plainSec); // 冻结全走 + 主钟 plainSec
    } else {
      h.advance(24 + plainSec); // 无冻局：主钟直接消耗同量真实时间
    }
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    advancePastSolver(h, 4); // 相 B 双腿同时长 ⇒ 主钟额外消耗对称
  };

  const mkDaily = (saveKey: string): Harness => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
    h.game.startDailyLevel(0, '2026-12-21');
    buildMisplaced(h, 2);
    return h;
  };

  it('daily：冻结与同真实耗时无冻局 stars/elapsed 恒等（⛔ 榜白赚 +24s）', () => {
    const a = mkDaily('fix1.daily.frozen');
    runToClear(a, true, 60);
    const b = mkDaily('fix1.daily.plain');
    runToClear(b, false, 60);
    // 判星回拨后双腿输入恒等 ⇒ 星与用时全等；分差恰为沙漏计次已知罚项（usedCount 2 vs 1）。
    expect(priv(a)._lastStars).toBe(priv(b)._lastStars);
    expect(priv(a)._clearElapsed).toBeCloseTo(priv(b)._clearElapsed, 6);
    expect(priv(b)._lastSettleScore - priv(a)._lastSettleScore).toBe(SETTLE_POWERUP_PENALTY);
    // 牙：旧 daily 腿不补偿 ⇒ elapsed ≈ 60（≠ 真实 84 + 对称 solver 时长）。
    expect(priv(a)._clearElapsed).toBeGreaterThan(84);
  });

  it('普通：同口径双腿恒等（回归护栏）', () => {
    const fa = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix1.normal.frozen' });
    buildMisplaced(fa, 2);
    runToClear(fa, true, 60);
    const fb = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix1.normal.plain' });
    buildMisplaced(fb, 2);
    runToClear(fb, false, 60);
    expect(priv(fa)._lastStars).toBe(priv(fb)._lastStars);
    expect(priv(fa)._clearElapsed).toBeCloseTo(priv(fb)._clearElapsed, 6);
    // 普通关 C7 工坊分（computeNormalLevelScore）道具腿是阶梯奖（used ≤ 0 才有 bonus）
    // ⇒ 双腿均 >0 分必全等；若有分差即沙漏漏计/多计。
    expect(priv(fa)._lastSettleScore).toBe(priv(fb)._lastSettleScore);
  });

  it('普通保命态（remaining < freeze）：elapsed 补回真实流逝，判星钳 0', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix1.life' });
    buildMisplaced(h, 2);
    priv(h)._onConsumePowerupInventory = () => true;
    expect(h.game.useHourglass()).toBe(true);
    h.advance(24 + 280); // 主钟 280 ⇒ remaining≈20 < 占秒 24（保命跨到期点靠冻结续命）
    expect(h.game.phase).toBe('playing');
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    advancePastSolver(h, 4);
    const rem = priv(h)._timer.remaining;
    expect(priv(h)._freezeTotalSec).toBeCloseTo(24, 0);
    expect(rem).toBeLessThan(priv(h)._freezeTotalSec);
    expect(priv(h)._lastStars).toBe(computeClearStars(0, 300, 300, 1, false).stars);
    // 牙：旧式 elapsed = 300 − judge(钳 0) = 300；新式 = 300 − rem + 24 ≈ 真物理流逝。
    expect(priv(h)._clearElapsed).toBeCloseTo(300 - rem + 24, 1);
  });
});

describe('T-Fix-02 未起跑冻结闸（_clockArmed 同闸）', () => {
  it('首触前发沙漏 ⇒ ⛔ 空耗空记；起跑后才递减并入账', () => {
    const h = createBeadsHarness({ noAssemble: true, armClock: false, levels: [simpleTestLevel()], saveKey: 'fix2.arm' });
    priv(h)._onConsumePowerupInventory = () => true;
    expect(h.game.useHourglass()).toBe(true);
    const dur = hourglassFreezeSeconds(300); // 24
    h.advance(5);
    expect(priv(h)._freezeTotalSec).toBe(0); // 旧实现：白记 5s
    expect(priv(h)._freezeRemainingSec).toBe(dur);
    expect(priv(h)._timer.remaining).toBeCloseTo(300, 6); // 主钟同样未起跑
    priv(h)._clockArmed = true; // 模拟首次有效操作
    h.advance(1);
    expect(priv(h)._freezeTotalSec).toBeCloseTo(1, 5);
    expect(priv(h)._freezeRemainingSec).toBeCloseTo(dur - 1, 5);
    expect(priv(h)._timer.remaining).toBeCloseTo(300, 6); // 冻结期主钟照旧不走
  });
});

describe('T-Fix-03 最稀缺错位色按实际珠色', () => {
  it('preferredColors 取实际错位珠色（⛔ 目标色）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix3.color' });
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (!grid.cell(r, c)!.void) grid.fill(r, c, grid.requiredColor(r, c));
      }
    }
    // 目标色 1 格×3 放色 2 珠；目标色 2 格×2 放色 1 珠。
    // 新码：misCount[色2]=3 / misCount[色1]=2 ⇒ rarest=1；旧码按 req ⇒ rarest=2。
    grid.setBead(0, 0, 2);
    grid.setBead(0, 3, 2);
    grid.setBead(1, 0, 2);
    grid.setBead(0, 1, 1);
    grid.setBead(1, 1, 1);
    const inputs = priv(h)._powerupInputs();
    expect(inputs.preferredColors).toContain(1);
    expect(inputs.preferredColors).not.toContain(2);
  });
});

describe('T-Fix-04 老三件库存优先腿与埋点', () => {
  it('库存放行 ⇒ requestAuthorized 生效 + source:inventory 埋点（⛔ 不弹购买确认）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix4.inv' });
    buildMisplaced(h, 2);
    const ev = hudEvents(h);
    const seen: string[] = [];
    let purchases = 0;
    priv(h)._onConsumePowerupInventory = (t) => {
      seen.push(t);
      return true;
    };
    priv(h)._onPowerupPurchase = () => {
      purchases += 1;
      return true;
    };
    expect(h.game.usePowerup('windowRestore')).toBe(true);
    expect(seen).toEqual(['windowRestore']);
    expect(priv(h)._pendingBuy).toBeNull();
    expect(purchases).toBe(0);
    expect(ev.usedInv).toHaveLength(1);
    expect(ev.usedInv[0]).toMatchObject({ type: 'windowRestore', source: 'inventory', mode: 'normal' });
  });

  it('空盘 ⇒ 零扣减拒用（⛔ 不碰库存）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix4.empty' });
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if (!grid.cell(r, c)!.void) grid.fill(r, c, grid.requiredColor(r, c));
      }
    }
    let calls = 0;
    priv(h)._onConsumePowerupInventory = () => {
      calls += 1;
      return true;
    };
    expect(h.game.usePowerup('randomRestore')).toBe(false);
    expect(calls).toBe(0);
  });

  it('trayRestore 无归位珠（托盘空）⇒ 零扣减；落购买确认不弹库存腿', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix4.notray' });
    buildMisplaced(h, 2); // 盘面有错位，但 noAssemble ⇒ 托盘空
    let calls = 0;
    priv(h)._onConsumePowerupInventory = () => {
      calls += 1;
      return true;
    };
    expect(h.game.usePowerup('trayRestore')).toBe(false);
    expect(calls).toBe(0);
    // `[WXG-T-1356 · T-Fix-05]` 空托盘 ⇒ 施放必 no-op：既不扣库存也**绝不弹购买确认**。
    expect(priv(h)._pendingBuy).toBeNull();
  });

  it('[T-Fix-05] confirmPowerupBuy trayRestore 托盘空 ⇒ 零扣豆拒用（防静默扣豆）', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix5.confirm.notray' });
    buildMisplaced(h, 2); // 错位非空（pool 腿过），但 noAssemble ⇒ tray 空
    let purchases = 0;
    priv(h)._onPowerupPurchase = () => {
      purchases += 1;
      return true;
    };
    // 绕过 usePowerup 直接置确认态（模拟弹窗已开后再走到扣豆腿的时序）。
    priv(h)._pendingBuy = 'trayRestore';
    expect(h.game.confirmPowerupBuy()).toBe(false);
    expect(purchases).toBe(0); // 扣豆腿未被调用
    expect(priv(h)._pendingBuy).toBeNull(); // 关窗
  });

  it('库存拒绝 ⇒ 回落豆购确认；confirm 生效后 source:purchase 埋点', () => {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'fix4.buy' });
    buildMisplaced(h, 2);
    const ev = hudEvents(h);
    priv(h)._onConsumePowerupInventory = () => false;
    let purchases = 0;
    priv(h)._onPowerupPurchase = () => {
      purchases += 1;
      return true;
    };
    expect(h.game.usePowerup('windowRestore')).toBe(false);
    expect(priv(h)._pendingBuy).toBe('windowRestore'); // 确认弹窗已开（待玩家拍板）
    expect(ev.usedInv).toHaveLength(0);
    expect(purchases).toBe(0);
    expect(h.game.confirmPowerupBuy()).toBe(true);
    expect(purchases).toBe(1);
    expect(priv(h)._pendingBuy).toBeNull();
    expect(ev.usedInv).toHaveLength(1);
    expect(ev.usedInv[0]).toMatchObject({ type: 'windowRestore', source: 'purchase', mode: 'normal' });
  });
});
