/**
 * `[WXG-T-1356 · spec §2.2]` S6 道具库存化纯模块（systems-index §3.6 **v2.37**）。
 *
 * 职责：把「账号级永久每型 1 次免费额度」（v1.95 语义）升级为**可增可减的库存**
 * （每型上限 `3` / 总量上限 `8` / 7 日滚动投放预算 `210` 豆 / 溢出固定 `20` 豆/件
 * 折豆），并给老档免费额度提供**幂等迁移**。
 *
 * 铁律（L2–L5 同源口径）：**纯函数** —— 零引擎 / 零 DOM / 零存档读写 / 零
 * `Date.now()` / 零 `Math.random()`。所有时间窗口一律由调用方注入
 * `dateKey: string`（`YYYY-MM-DD`）驱动，本模块只用 `Date.UTC` 做日历算术。
 *
 * 数值真源：`config/tuning/gameplay.ts` §3.6 v2.37 冻结块（本文件零魔法数字）。
 * 持久化与 CRDT 合并归 `meta-save-schema.ts` / `meta-state.ts` / `cloud-sync.ts`；
 * 本模块只定义形状与规则（快照/存档层直接复用 {@link PowerupWeeklyGrantEntry}）。
 */

import { ALL_POWERUP_TYPES, POWERUP_INV_CAP_PER_TYPE, POWERUP_INV_CAP_TOTAL, POWERUP_OVERFLOW_CONVERT_COINS, POWERUP_WEEKLY_BUDGET_COINS, powerupBuyPrice, type AllPowerupType } from '../config/tuning/gameplay-powerups.js';


/** 各型持有件数（只读快照形状；写入一律经本模块函数返回新对象）。 */
export type PowerupInventory = Readonly<Record<AllPowerupType, number>>;

/**
 * 投放来源（§2.2）：
 *  - `milestone_first_gift` / `boss_first_clear` —— **Soft Cap** 礼来源：绕过
 *    单型/总上限与周预算、0 折豆、不占预算；
 *  - `daily_drop` —— 常规投放：先过 7 日周预算门，再受上限、溢出折豆；
 *  - `shop_buy` / `legacy_migrate` —— 受上限约束，但**不占周预算**（购买是玩家
 *    自愿消耗，预算门只约束系统赠送节奏）。
 */
export type PowerupGrantSource =
  | 'milestone_first_gift'
  | 'boss_first_clear'
  | 'daily_drop'
  | 'shop_buy'
  | 'legacy_migrate';

/** 周投放账目条目（7 日滚动窗内有效；`coinValue` = 入账当时的预算估值）。 */
export interface PowerupWeeklyGrantEntry {
  readonly dateKey: string;
  readonly type: AllPowerupType;
  readonly count: number;
  readonly coinValue: number;
}

/** 一次投放的完整裁定结果（库存、账目、入库件数、折豆、拦截标志）。 */
export interface PowerupGrantOutcome {
  readonly inventory: PowerupInventory;
  readonly weeklyGrants: readonly PowerupWeeklyGrantEntry[];
  readonly added: number;
  readonly convertedCoins: number;
  readonly blockedByBudget: boolean;
  readonly softCap: boolean;
}

/** 7 个自然日滚动窗（含今天）：`[today-6, today]`。 */
const WEEK_WINDOW_DAYS = 7;

const isAllPowerupType = (value: unknown): value is AllPowerupType =>
  typeof value === 'string' && (ALL_POWERUP_TYPES as readonly string[]).includes(value);

/** 件数/豆数归一：非有限或负 ⇒ 0，小数向下取整。 */
function clampCount(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.floor(raw));
}

/**
 * 日期键 → epoch 天数（UTC 历元）。兼容 `YYYY-MM-DD` 与本仓存档既有 `YYYY-M-D`
 * 本地日键（`meta-state.dateKey` 口径）；非法格式 / 不存在日期（如 `2026-02-31`
 * 被 `Date.UTC` 静默进位）⇒ `null`。允许 `Date.UTC` 纯日历算术，⛔ `Date.now()`。
 */
function dayIndex(dateKey: string): number | null {
  if (typeof dateKey !== 'string') return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dateKey);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    return null;
  }
  return t / 86400000;
}

/** 日期键 → epoch 天（CRDT 合并比较日键新旧用；与 {@link pruneWeeklyGrants} 同解析口径）。 */
export function dateKeyDayIndex(dateKey: string): number | null {
  return dayIndex(dateKey);
}

/** 单键覆盖（⛔ 对象 spread —— `check:es5spread`；四键显式写全）。 */
function withCount(inv: PowerupInventory, type: AllPowerupType, count: number): PowerupInventory {
  return {
    windowRestore: type === 'windowRestore' ? count : inv.windowRestore,
    randomRestore: type === 'randomRestore' ? count : inv.randomRestore,
    trayRestore: type === 'trayRestore' ? count : inv.trayRestore,
    hourglass: type === 'hourglass' ? count : inv.hourglass,
  };
}

/** 全 0 起始库存（新档默认；四键与 `ALL_POWERUP_TYPES` v2.37 冻结枚举同步）。 */
export function defaultPowerupInventory(): PowerupInventory {
  return { windowRestore: 0, randomRestore: 0, trayRestore: 0, hourglass: 0 };
}

/**
 * 存档清洗入口：任意残缺/脏值 → 合法 `PowerupInventory`
 * （负 / 非有限钳 0 向下取整；缺键按 0）。
 */
export function normalizePowerupInventory(
  raw: Partial<Record<AllPowerupType, number>> | null | undefined,
): PowerupInventory {
  const src = raw || {};
  return {
    windowRestore: clampCount(src.windowRestore),
    randomRestore: clampCount(src.randomRestore),
    trayRestore: clampCount(src.trayRestore),
    hourglass: clampCount(src.hourglass),
  };
}

/** 总持有件数（总上限 `8` 的判据输入）。 */
export function totalInventoryCount(inv: PowerupInventory): number {
  return inv.windowRestore + inv.randomRestore + inv.trayRestore + inv.hourglass;
}

/**
 * 裁出 `[today-6, today]` 窗内有效账目（窗外/非法 dateKey/非法 type/零件条目
 * 一律丢弃——存档不可信，这里就是信任边界）。返回**新数组**，零副作用。
 * `todayDateKey` 非法 ⇒ 空窗（无从判断窗口的条目全部视为过期）。
 */
export function pruneWeeklyGrants(
  entries: readonly PowerupWeeklyGrantEntry[],
  todayDateKey: string,
): PowerupWeeklyGrantEntry[] {
  const today = dayIndex(todayDateKey);
  if (today === null) return [];
  const out: PowerupWeeklyGrantEntry[] = [];
  for (const e of entries || []) {
    if (!e || !isAllPowerupType(e.type)) continue;
    const idx = dayIndex(e.dateKey);
    if (idx === null || idx > today || idx < today - (WEEK_WINDOW_DAYS - 1)) continue;
    const count = clampCount(e.count);
    if (count === 0) continue;
    out.push({ dateKey: e.dateKey, type: e.type, count, coinValue: clampCount(e.coinValue) });
  }
  return out;
}

/**
 * 7 日滚动窗内已占用的投放预算（豆）。估值口径：入账时 `count × powerupBuyPrice(type)`
 * （§2.2；`daily_drop` 账目在 {@link grantPowerupItem} 入账即冻结该值，
 * 后续调价不回溯），由 `sim-powerup-2a.mjs` 仿真锁死。
 */
export function weeklyBudgetUsed(
  entries: readonly PowerupWeeklyGrantEntry[],
  todayDateKey: string,
): number {
  let sum = 0;
  for (const e of pruneWeeklyGrants(entries, todayDateKey)) sum += e.coinValue;
  return sum;
}

/**
 * 消费一件：余量 `> 0` ⇒ 减 1 返回新库存；否则 `{ ok: false }` **零副作用**
 * （沿用「拒用不扣」判例）。
 */
export function consumePowerupItem(
  inv: PowerupInventory,
  type: AllPowerupType,
): { ok: boolean; inventory: PowerupInventory } {
  const inventory = normalizePowerupInventory(inv);
  const current = isAllPowerupType(type) ? inventory[type] : 0;
  if (current <= 0) return { ok: false, inventory };
  return { ok: true, inventory: withCount(inventory, type, current - 1) };
}

/**
 * 老档迁移（§2.2）：每型**永久免费额度尚未消耗**（`!flag`）且库存为 `0`
 * ⇒ 补 1 件。天然幂等：补过之后库存 `> 0`，重复执行零变化（是否执行由调用方
 * `powerupInventoryMigrated` 布尔一次性门把守）。`hourglass` 无老档腿，恒不动。
 */
export function migrateLegacyFreeFlags(
  inv: PowerupInventory,
  flags: { window?: boolean; random?: boolean; tray?: boolean },
): PowerupInventory {
  const f = flags || {};
  let next = normalizePowerupInventory(inv);
  if (!f.window && next.windowRestore === 0) next = withCount(next, 'windowRestore', 1);
  if (!f.random && next.randomRestore === 0) next = withCount(next, 'randomRestore', 1);
  if (!f.tray && next.trayRestore === 0) next = withCount(next, 'trayRestore', 1);
  return next;
}

/**
 * 一次投放的完整裁定（纯函数：返回新库存 + 新账目，零副作用）：
 *
 *  - **Soft Cap 源**（`milestone_first_gift` / `boss_first_clear`）：绕过单型 `3`
 *    / 总 `8` 上限与周预算，全量入库、`0` 折豆、**不写周账**（`softCap: true`）；
 *  - **`daily_drop`**：先过周预算门 —— `窗内已用 + count × powerupBuyPrice(type)`
 *    **>`POWERUP_WEEKLY_BUDGET_COINS`（210）** ⇒ `blockedByBudget: true`，
 *    零新增 / 零折豆 / 不记账；通过后写一条周账（coinValue = 全量估值），再受
 *    上限约束，溢出件按 `POWERUP_OVERFLOW_CONVERT_COINS`（20）/ 件折豆；
 *  - **`shop_buy` / `legacy_migrate`**：受单型/总上限约束，不占预算不写周账，
 *    溢出件同样 ×20 折豆。
 *
 * 上限口径：`added = min(count, 3 − 该型现有, 8 − 现有总量)`（先型后总量，
 * 入库与折豆拆分以 `added` 为界）。
 */
export function grantPowerupItem(
  inv: PowerupInventory,
  weeklyGrants: readonly PowerupWeeklyGrantEntry[],
  type: AllPowerupType,
  count: number,
  source: PowerupGrantSource,
  todayDateKey: string,
): PowerupGrantOutcome {
  const inventory = normalizePowerupInventory(inv);
  const grants = pruneWeeklyGrants(weeklyGrants, todayDateKey);
  const n = clampCount(count);
  const neutral = (): PowerupGrantOutcome => ({
    inventory, weeklyGrants: grants, added: 0, convertedCoins: 0, blockedByBudget: false, softCap: false,
  });
  if (!isAllPowerupType(type) || n === 0) return neutral();

  if (source === 'milestone_first_gift' || source === 'boss_first_clear') {
    return {
      inventory: withCount(inventory, type, inventory[type] + n),
      weeklyGrants: grants,
      added: n,
      convertedCoins: 0,
      blockedByBudget: false,
      softCap: true,
    };
  }

  if (source === 'daily_drop') {
    // 预算估值 = 全量件数 × 该型豆子单价（拦截先于入库，超预算整笔拒收）。
    const cost = n * powerupBuyPrice(type);
    if (weeklyBudgetUsed(grants, todayDateKey) + cost > POWERUP_WEEKLY_BUDGET_COINS) {
      return {
        inventory, weeklyGrants: grants, added: 0, convertedCoins: 0, blockedByBudget: true, softCap: false,
      };
    }
    grants.push({ dateKey: todayDateKey, type, count: n, coinValue: cost });
  }

  const perTypeRoom = Math.max(0, POWERUP_INV_CAP_PER_TYPE - inventory[type]);
  const totalRoom = Math.max(0, POWERUP_INV_CAP_TOTAL - totalInventoryCount(inventory));
  const added = Math.min(n, perTypeRoom, totalRoom);
  const convertedCoins = (n - added) * POWERUP_OVERFLOW_CONVERT_COINS;
  return {
    inventory: added === 0 ? inventory : withCount(inventory, type, inventory[type] + added),
    weeklyGrants: grants,
    added,
    convertedCoins,
    blockedByBudget: false,
    softCap: false,
  };
}
