/**
 * `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】纯状态机模块。
 *
 * 职责：账号级「灵光心流」充能/待激活状态、有效学徒阶位叠加解析（未毕业仅临时
 * 体验 `rank + 1`，绝不增分数倍率）、普通关通关结算（充能 / 消耗 / 毕业赏豆日限
 * `30`）与云端 CRDT 合并。
 *
 * 铁律（L2–L5 同源口径）：**纯函数** —— 零引擎 / 零 DOM / 零存档读写 / 零
 * `Date.now()` / 零 `Math.random()`。日期一律由调用方注入 `today: string`
 *（`YYYY-MM-DD`），本模块只用 `Date.UTC` 做日历比较。
 *
 * 数值真源：`config/tuning/gameplay.ts` §3.6 2B 非冻结调参块（本文件零魔法数字）。
 */

import { FLOW_AURA_CHARGE_REQUIRED, FLOW_AURA_DAILY_COIN_CAP, FLOW_AURA_GRADUATED_COINS, FLOW_AURA_MIN_COMBO_TIER } from '../config/tuning/gameplay-powerups.js';

import type { ApprenticeRank } from './apprentice-track.js';
import { dateKeyDayIndex } from './powerup-inventory.js';

/** 灵光心流状态（存档四标量；`charge` 恒 `< FLOW_AURA_CHARGE_REQUIRED`）。 */
export interface FlowAuraState {
  readonly charge: 0 | 1;
  readonly armed: boolean;
  /** 最近一次毕业赏豆日期键（`YYYY-MM-DD`；`''` = 尚未发过）。 */
  readonly coinDate: string;
  /** 当日已领毕业灵光豆（硬顶 `FLOW_AURA_DAILY_COIN_CAP`）。 */
  readonly coinsToday: number;
}

/** 存档/远端脏值输入形状（任意字段可缺可脏）。 */
export interface FlowAuraRaw {
  readonly charge?: unknown;
  readonly armed?: unknown;
  readonly coinDate?: unknown;
  readonly coinsToday?: unknown;
}

/** 灵光心流对学徒阶位的叠加收益口径。 */
export type FlowAuraBenefit = 'none' | 'rank-preview' | 'graduated-aura';

/** `resolveEffectiveApprenticeRankWithAura` 输出。 */
export interface EffectiveApprenticeRankResult {
  readonly effectiveRank: ApprenticeRank;
  readonly auraActive: boolean;
  readonly auraBenefit: FlowAuraBenefit;
}

/** `settleFlowAuraOnClear` 输入。 */
export interface FlowAuraSettleInput {
  readonly mode: string;
  readonly maxComboTier: number;
  readonly wasAuraActive: boolean;
  readonly isGraduated: boolean;
  readonly today: string;
}

/** `settleFlowAuraOnClear` 输出。 */
export interface FlowAuraSettleOutcome {
  readonly state: FlowAuraState;
  readonly bonusCoins: number;
  readonly armedNow: boolean;
}

/** 安全默认态（新档 / 清洗回落）。 */
export function defaultFlowAuraState(): FlowAuraState {
  return { charge: 0, armed: false, coinDate: '', coinsToday: 0 };
}

/** 清洗入口：越界 / 非法 / 残缺值 → 合法 `FlowAuraState`（缺键按安全默认）。 */
export function normalizeFlowAuraState(raw?: FlowAuraRaw | FlowAuraState | null): FlowAuraState {
  const src = raw || {};
  const armed = src.armed === true;
  let charge: 0 | 1 = 0;
  const rawCharge = src.charge;
  const chargeCap = FLOW_AURA_CHARGE_REQUIRED - 1;
  if (typeof rawCharge === 'number' && Number.isFinite(rawCharge) && rawCharge >= 1 && chargeCap >= 1) {
    charge = 1;
  }
  if (armed) charge = 0;
  const rawDate = src.coinDate;
  const coinDate = typeof rawDate === 'string' && dateKeyDayIndex(rawDate) !== null ? rawDate : '';
  const rawCoins = src.coinsToday;
  const coinsToday =
    typeof rawCoins === 'number' && Number.isFinite(rawCoins)
      ? Math.max(0, Math.min(FLOW_AURA_DAILY_COIN_CAP, Math.floor(rawCoins)))
      : 0;
  return { charge, armed, coinDate, coinsToday };
}

/**
 * 解析叠加灵光后的有效学徒阶位与收益口径：
 *  - 非 `normal` 模式或未待激活 ⇒ 原阶位、`auraActive: false`、`'none'`；
 *  - `normal` + 待激活 + `rank < 4` ⇒ 临时预览 `rank + 1`（`'rank-preview'`），
 *    ⛔ 绝不提前置位 `s12HandedOff`；
 *  - `normal` + 待激活 + `rank >= 4` ⇒ 满阶 4（`'graduated-aura'`）。
 */
export function resolveEffectiveApprenticeRankWithAura(
  mode: string,
  rank: number,
  auraArmed: boolean,
): EffectiveApprenticeRankResult {
  const r = clampRank(rank);
  if (mode !== 'normal' || !auraArmed) {
    return { effectiveRank: r, auraActive: false, auraBenefit: 'none' };
  }
  if (r < 4) {
    return { effectiveRank: (r + 1) as ApprenticeRank, auraActive: true, auraBenefit: 'rank-preview' };
  }
  return { effectiveRank: 4, auraActive: true, auraBenefit: 'graduated-aura' };
}

/**
 * 普通关通关结算（灵光状态机唯一转移）：
 *  - 非 `normal`：原样返回（零充能 / 零消耗 / 零发豆）；
 *  - `wasAuraActive === true`：消耗清零 `armed = false, charge = 0`（防永动）；
 *    若 `isGraduated === true`，按 `today` 跨日重置 `coinsToday` 后发
 *    `min(10, max(0, 30 - coinsToday))` 豆并累加 `coinsToday`；
 *  - `wasAuraActive === false` 且尚非待激活：`maxComboTier >= 2` 计 1 充能，
 *    满 `2` ⇒ `armed = true, charge = 0`（`armedNow: true`）。
 */
export function settleFlowAuraOnClear(
  state: FlowAuraState,
  input: FlowAuraSettleInput,
): FlowAuraSettleOutcome {
  const cur = normalizeFlowAuraState(state);
  if (input.mode !== 'normal') {
    return { state: cur, bonusCoins: 0, armedNow: false };
  }
  if (input.wasAuraActive) {
    let coinDate = cur.coinDate;
    let coinsToday = cur.coinsToday;
    let bonusCoins = 0;
    if (input.isGraduated) {
      if (input.today !== coinDate) {
        coinDate = input.today;
        coinsToday = 0;
      }
      bonusCoins = Math.min(
        FLOW_AURA_GRADUATED_COINS,
        Math.max(0, FLOW_AURA_DAILY_COIN_CAP - coinsToday),
      );
      coinsToday += bonusCoins;
    }
    const next: FlowAuraState = { charge: 0, armed: false, coinDate, coinsToday };
    return { state: next, bonusCoins, armedNow: false };
  }
  if (cur.armed) {
    // 待激活态已就绪：不再累计充能（armed 优先）。
    return { state: cur, bonusCoins: 0, armedNow: false };
  }
  const tier = typeof input.maxComboTier === 'number' && Number.isFinite(input.maxComboTier)
    ? input.maxComboTier
    : 0;
  let charge: number = cur.charge;
  let armed = false;
  let armedNow = false;
  if (tier >= FLOW_AURA_MIN_COMBO_TIER) {
    charge += 1;
    if (charge >= FLOW_AURA_CHARGE_REQUIRED) {
      armed = true;
      charge = 0;
      armedNow = true;
    }
  }
  const next: FlowAuraState = {
    charge: charge >= 1 ? 1 : 0,
    armed,
    coinDate: cur.coinDate,
    coinsToday: cur.coinsToday,
  };
  return { state: next, bonusCoins: 0, armedNow };
}

/**
 * 云端 CRDT 合并（单调、防跨日双领/回退）：
 *  - `armed = local.armed || remote.armed`；armed 时 `charge = 0`，否则取较大充能
 *    并钳 `< FLOW_AURA_CHARGE_REQUIRED`；
 *  - `coinDate` 取较新日期；同日取 `Math.max(coinsToday)`，不同日取较新日期对应值。
 */
export function mergeFlowAuraState(
  local: FlowAuraRaw | FlowAuraState | null | undefined,
  remote: FlowAuraRaw | FlowAuraState | null | undefined,
): FlowAuraState {
  const la = normalizeFlowAuraState(local);
  const lb = normalizeFlowAuraState(remote);
  const armed = la.armed || lb.armed;
  const charge: 0 | 1 = armed
    ? 0
    : (Math.min(FLOW_AURA_CHARGE_REQUIRED - 1, Math.max(la.charge, lb.charge)) as 0 | 1);
  let coinDate = la.coinDate;
  let coinsToday = la.coinsToday;
  const li = dateKeyDayIndex(la.coinDate);
  const ri = dateKeyDayIndex(lb.coinDate);
  if (li === null && ri === null) {
    coinsToday = Math.max(la.coinsToday, lb.coinsToday);
  } else if (li === null) {
    coinDate = lb.coinDate;
    coinsToday = lb.coinsToday;
  } else if (ri === null) {
    // 本地日期有效、远端无有效日期 ⇒ 保留本地。
  } else if (ri > li) {
    coinDate = lb.coinDate;
    coinsToday = lb.coinsToday;
  } else if (ri === li) {
    coinsToday = Math.max(la.coinsToday, lb.coinsToday);
  }
  return { charge, armed, coinDate, coinsToday };
}

/** 阶位清洗：非有限 ⇒ 0；取整钳至 `[0, 4]`。 */
function clampRank(rank: number): ApprenticeRank {
  if (typeof rank !== 'number' || !Number.isFinite(rank)) return 0;
  const n = Math.max(0, Math.min(4, Math.floor(rank)));
  return n as ApprenticeRank;
}
