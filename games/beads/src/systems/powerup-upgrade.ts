/**
 * `[WXG-T-1358 · spec §2.2]` 2B 道具 Lv1–Lv3 升级纯模块。
 *
 * 职责：四型道具（`windowRestore` / `randomRestore` / `trayRestore` / `hourglass`）
 * 的等级表形状、清洗归一、升阶豆耗与升级执行、以及云端 CRDT 逐型 `Math.max` 合并。
 *
 * 铁律（L2–L5 同源口径）：**纯函数** —— 零引擎 / 零 DOM / 零存档读写 / 零
 * `Date.now()` / 零 `Math.random()`。数值真源：`config/tuning/gameplay.ts`
 * §3.6 2B 非冻结调参块（本文件零魔法数字）。
 *
 * 持久化与 CRDT 合并归 `meta-save-schema.ts` / `meta-state.ts` / `cloud-sync.ts`；
 * 本模块只定义形状与规则。
 */

import { ALL_POWERUP_TYPES, POWERUP_MAX_LEVEL, POWERUP_UPGRADE_COSTS, POWERUP_UPGRADE_COSTS_BY_TYPE, type AllPowerupType, type PowerupLevel } from '../config/tuning/gameplay-powerups.js';


/** 四型道具等级（只读形状；写入一律经本模块函数返回新对象）。 */
export type PowerupLevels = Readonly<Record<AllPowerupType, PowerupLevel>>;

/** 一次升阶的裁定结果（`ok: false` 时 `levels` / `coins` 为原值）。 */
export interface PowerupUpgradeOutcome {
  readonly ok: boolean;
  readonly levels: PowerupLevels;
  readonly coins: number;
  readonly cost: number;
}

const isAllPowerupType = (value: unknown): value is AllPowerupType =>
  typeof value === 'string' && (ALL_POWERUP_TYPES as readonly string[]).includes(value);

/** 单值清洗：非有限 / 非数字 ⇒ 1；数字取整并钳至 `[1, POWERUP_MAX_LEVEL]`。 */
export function normalizePowerupLevel(raw: unknown): PowerupLevel {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  const n = Math.round(raw);
  if (n <= 1) return 1;
  if (n >= POWERUP_MAX_LEVEL) return POWERUP_MAX_LEVEL as PowerupLevel;
  return n as PowerupLevel;
}

/** 全 1 起始等级（新档默认；四键与 `ALL_POWERUP_TYPES` 枚举同步）。 */
export function defaultPowerupLevels(): PowerupLevels {
  return { windowRestore: 1, randomRestore: 1, trayRestore: 1, hourglass: 1 };
}

/** 存档清洗入口：任意残缺/脏值 → 合法 `PowerupLevels`（缺键按 1）。 */
export function normalizePowerupLevels(
  raw: Partial<Record<AllPowerupType, unknown>> | null | undefined,
): PowerupLevels {
  const src = raw || {};
  return {
    windowRestore: normalizePowerupLevel(src.windowRestore),
    randomRestore: normalizePowerupLevel(src.randomRestore),
    trayRestore: normalizePowerupLevel(src.trayRestore),
    hourglass: normalizePowerupLevel(src.hourglass),
  };
}

/**
 * 从 `level` 升到下一阶的豆耗：传 `type` 查按型表 `POWERUP_UPGRADE_COSTS_BY_TYPE[type]`
 * （v2.38 四型合计 3,200 豆）；缺省回落 `POWERUP_UPGRADE_COSTS`；满阶 `3 → null`。
 * 非法等级按 1 计（与 {@link normalizePowerupLevel} 同口径）。
 */
export function powerupUpgradeCost(level: number, type?: AllPowerupType): number | null {
  const lv = normalizePowerupLevel(level);
  if (lv !== 1 && lv !== 2) return null;
  const nextLv = (lv + 1) as 2 | 3;
  if (type && isAllPowerupType(type)) {
    return POWERUP_UPGRADE_COSTS_BY_TYPE[type][nextLv];
  }
  return POWERUP_UPGRADE_COSTS[nextLv];
}

/**
 * 执行一次升阶（纯函数）：满阶 / 非法类型 / 余额不足 ⇒ `{ ok: false }` 原值零扣；
 * 成功 ⇒ 该型 `+1` 阶、`coins - cost`。
 */
export function upgradePowerupLevel(
  levels: PowerupLevels,
  coins: number,
  type: AllPowerupType,
): PowerupUpgradeOutcome {
  const normalized = normalizePowerupLevels(levels);
  if (!isAllPowerupType(type)) {
    return { ok: false, levels: normalized, coins, cost: 0 };
  }
  const current = normalized[type];
  const cost = powerupUpgradeCost(current, type);
  if (cost === null || coins < cost) {
    return { ok: false, levels: normalized, coins, cost: cost ?? 0 };
  }
  const nextLevel = normalizePowerupLevel(current + 1);
  const nextLevels: PowerupLevels = {
    windowRestore: type === 'windowRestore' ? nextLevel : normalized.windowRestore,
    randomRestore: type === 'randomRestore' ? nextLevel : normalized.randomRestore,
    trayRestore: type === 'trayRestore' ? nextLevel : normalized.trayRestore,
    hourglass: type === 'hourglass' ? nextLevel : normalized.hourglass,
  };
  return { ok: true, levels: nextLevels, coins: coins - cost, cost };
}

/** CRDT 合并：逐型 `Math.max`（单调只升不降；缺键按 1）。 */
export function mergePowerupLevels(
  a: Partial<Record<AllPowerupType, unknown>> | null | undefined,
  b: Partial<Record<AllPowerupType, unknown>> | null | undefined,
): PowerupLevels {
  const la = normalizePowerupLevels(a);
  const lb = normalizePowerupLevels(b);
  return {
    windowRestore: Math.max(la.windowRestore, lb.windowRestore) as PowerupLevel,
    randomRestore: Math.max(la.randomRestore, lb.randomRestore) as PowerupLevel,
    trayRestore: Math.max(la.trayRestore, lb.trayRestore) as PowerupLevel,
    hourglass: Math.max(la.hourglass, lb.hourglass) as PowerupLevel,
  };
}
