/**
 * `[WXG-T-1351 · spec §2.1]` 学徒成长轨（前 3 章「工坊学徒期」0→4 阶）—— **纯函数**。
 *
 * 语义（v4.6 §3.1 / craft-stamps.md v1.1）：
 *  - 0 阶：双态防退坑保底（无选中 / 选中 `10s`，残局 `<=4` 颗 `8s`），寻珠关闭；
 *  - 1 阶：通 L01 ⇒ 残局提升为 `<=6` 颗 `4.5s`；
 *  - 2 阶：通 L05 或 12★ ⇒ 开启主动「寻珠指路」（CD 7s）；
 *  - 3 阶：通 L13 或 32★ ⇒ 中盘 `5.0/5.5s` + 寻珠 CD 5.5s；
 *  - 4 阶（毕业满配）：通 L27 Boss 保底毕业并统一交棒 S12；或 `58★ && 单局 Lv2(32)` 仅提前
 *    解锁满配手感（通 L27 前 `isS12HandedOff === false`）。
 *
 * 老档兼容：`clearedArc2Boss || clearedCount >= 27` 自动 4 阶已交棒；`1..26` 关老档与
 * `storedRank` 取大单调不降阶。S12 `定心印` 仅在已交棒且佩戴时注入 `openingHintDelayMs = 2000`
 * （输出直喂 `resolveRunFlowModifiers`，每日/冲刺模式由模式策略统一忽略）。
 *
 * 零 `Math.random()` / `Date.now()` / 引擎 / DOM / 存档依赖。
 */

import type { HintStyleTier } from '../config/tuning/motion-hint.js';

import type { RunFlowModifiers } from './flow-modifiers.js';

export type ApprenticeRank = 0 | 1 | 2 | 3 | 4;

export interface ApprenticeFacts {
  /** 普通关已通关数（历史最高星 > 0 的关数）。 */
  readonly clearedCount: number;
  /** A00–A02 前 3 章累计最高星（上限 81）。 */
  readonly firstThreeArcsStars: number;
  /** 单局普通关最高连击逐颗计数（`Lv2 = 32`）。 */
  readonly bestNormalComboStreak: number;
  /** 通 L09（A00 初见集 Boss）。 */
  readonly clearedArc0Boss: boolean;
  /** 通 L18（A01 花间集 Boss）。 */
  readonly clearedArc1Boss: boolean;
  /** 通 L27（A02 林中友 Boss）。 */
  readonly clearedArc2Boss: boolean;
  /** 历史已落档阶位（单调不降阶）。 */
  readonly storedRank?: ApprenticeRank;
}

export interface ApprenticeRankTransition {
  /** 解析后的生效阶位。 */
  readonly rank: ApprenticeRank;
  /** 解析前阶位（`storedRank ?? 0`）。 */
  readonly previousRank: ApprenticeRank;
  /** 是否较 `previousRank` 晋升。 */
  readonly promoted: boolean;
  /** 是否已统一授匾交棒 S12（仅通 L27 Boss / 老档 `>=27` 关）。 */
  readonly s12HandedOff: boolean;
  /** 是否以 `58★ + Lv2(32)` 提前解锁 4 阶满配手感（尚未交棒）。 */
  readonly earlyGraduated: boolean;
}

function finiteCount(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function clampRank(value: unknown): ApprenticeRank {
  if (value === 1 || value === 2 || value === 3 || value === 4) return value;
  return 0;
}

/** 是否已交棒 S12（通 L27 Boss 或老档累计 `>= 27` 关）。 */
export function isS12HandedOff(facts: ApprenticeFacts): boolean {
  return facts.clearedArc2Boss === true || finiteCount(facts.clearedCount) >= 27;
}

/**
 * 学徒阶位纯解析：门槛判定 → 老档单调落位 → 交棒/提前毕业标记。
 * 每日/冲刺模式的「固定 0 阶」由 `resolveRunFlowModifiers` 的 `FLOW_MODE_POLICY` 兜底，
 * 本函数只算个人档案阶位。
 */
export function resolveApprenticeRank(facts: ApprenticeFacts): ApprenticeRankTransition {
  const cleared = finiteCount(facts.clearedCount);
  const stars = finiteCount(facts.firstThreeArcsStars);
  const combo = finiteCount(facts.bestNormalComboStreak);
  const previousRank = clampRank(facts.storedRank);
  const handedOff = facts.clearedArc2Boss === true || cleared >= 27;

  const earlyGraduated = !handedOff && stars >= 58 && combo >= 32;
  const graduate = handedOff || earlyGraduated;

  let computed: ApprenticeRank = 0;
  if (graduate) computed = 4;
  else if (cleared >= 13 || stars >= 32) computed = 3;
  else if (cleared >= 5 || stars >= 12) computed = 2;
  else if (cleared >= 1) computed = 1;

  // 老档 / 提前毕业落档阶位单调不降（`1..26` 关取 `Math.max(computed, storedRank ?? 0)`）。
  const rank = Math.max(computed, previousRank) as ApprenticeRank;

  return {
    rank,
    previousRank,
    promoted: rank > previousRank,
    s12HandedOff: handedOff,
    earlyGraduated: earlyGraduated && rank === 4,
  };
}

/**
 * 学徒阶位 × `定心印` → 本局心流修饰器（直喂 `resolveRunFlowModifiers`）。
 * 4 阶中盘全项 `>= 4500ms`（`idle 4500 / selected 5000 / locate CD 4500`），连击窗增量恒 0。
 * `s12HandedOff` 默认按 `rank === 4` 推定；调用方持有 `ApprenticeFacts` 时应显式传
 * `isS12HandedOff(facts)`，确保提前毕业的 4 阶不提前开启 `定心印`。
 */
export function apprenticeFlowModifiers(
  rank: ApprenticeRank,
  hasDingXinSeal: boolean,
  s12HandedOff: boolean = rank >= 4,
): RunFlowModifiers {
  const r = clampRank(rank);
  let idleDelayMs: number;
  let selectedIdleDelayMs: number;
  let idleEndgameMaxUnplaced: number;
  let idleEndgameDelayMs: number;
  let locateEnabled: boolean;
  let locateCooldownMs: number;
  let hintStyleTier: HintStyleTier;

  if (r >= 4) {
    idleDelayMs = 4500;
    selectedIdleDelayMs = 5000;
    idleEndgameMaxUnplaced = 9;
    idleEndgameDelayMs = 3500;
    locateEnabled = true;
    locateCooldownMs = 4500;
    hintStyleTier = 'B';
  } else if (r === 3) {
    idleDelayMs = 5000;
    selectedIdleDelayMs = 5500;
    idleEndgameMaxUnplaced = 6;
    idleEndgameDelayMs = 4500;
    locateEnabled = true;
    locateCooldownMs = 5500;
    hintStyleTier = 'A';
  } else if (r === 2) {
    idleDelayMs = 10000;
    selectedIdleDelayMs = 10000;
    idleEndgameMaxUnplaced = 6;
    idleEndgameDelayMs = 4500;
    locateEnabled = true;
    locateCooldownMs = 7000;
    hintStyleTier = 'A';
  } else if (r === 1) {
    idleDelayMs = 10000;
    selectedIdleDelayMs = 10000;
    idleEndgameMaxUnplaced = 6;
    idleEndgameDelayMs = 4500;
    locateEnabled = false;
    locateCooldownMs = 7000;
    hintStyleTier = 'A';
  } else {
    idleDelayMs = 10000;
    selectedIdleDelayMs = 10000;
    idleEndgameMaxUnplaced = 4;
    idleEndgameDelayMs = 8000;
    locateEnabled = false;
    locateCooldownMs = 7000;
    hintStyleTier = 'A';
  }

  const openingHintDelayMs =
    r >= 4 && s12HandedOff && hasDingXinSeal === true ? 2000 : null;

  return {
    idleDelayMs,
    selectedIdleDelayMs,
    idleEndgameMaxUnplaced,
    idleEndgameDelayMs,
    locateEnabled,
    locateCooldownMs,
    openingHintDelayMs,
    hintStyleTier,
  };
}
