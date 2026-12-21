/**
 * `[WXG-T-1190]` 每日同图挑战纯内核（TODO-MT-04 · Q1/Q3=A）。
 *
 * 全员同日严格同图、相邻两日绝不重复：本地日期键 `YYYY-M-D` 经 FNV-1a 32 位
 * 确定性哈希从 `tier ≤ DAILY_POOL_MAX_TIER` 池选图。零 `Math.random`（L4）、
 * 零存档依赖——纯函数，Meta 记账在 `meta-state.ts`。
 *
 * 日期口径（K-177）：判合法性必须按 UTC 解析后**回比原字段**，
 * `Date.parse` 对日/月越位会静默滚到邻日，单看 NaN 不可区分。
 */

import {
  CRAFT_STAMPS,
  DAILY_CHALLENGE_BASE_COINS,
  DAILY_PREP_TASK_COUNT,
  DAILY_PREP_TASK_POOL,
  DAILY_PREP_WEEKLY_TARGET,
  DAILY_STREAK_CYCLE_DAYS,
  DAILY_STREAK_MILESTONES,
  DAILY_POOL_MAX_TIER,
  type DailyPrepTaskDef,
} from '../config/tuning/daily-challenge.js';
import { difficultyOf, type DifficultyLevel } from '../game/difficulty.js';
import type {
  DailyPrepTaskView,
  DailyPrepViewData,
  StampItemView,
  StampsViewData,
} from '../view/meta-types.js';

/** FNV-1a 32 位（offset basis 2166136261 / prime 16777619），无符号输出。 */
export function fnv1a32(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export interface DateYmd {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** `YYYY-M-D`（月/日可不补零）严格解析 + UTC 回比（K-177），非法返回 `null`。 */
export function parseDateKeyYmd(key: string): DateYmd | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const t = Date.UTC(year, month - 1, day);
  const back = new Date(t);
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** UTC 日减 1（零 DST 漂移）；非法输入返回 `null`。 */
export function prevDateKey(key: string): string | null {
  const ymd = parseDateKeyYmd(key);
  if (!ymd) return null;
  const back = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day - 1));
  return `${back.getUTCFullYear()}-${back.getUTCMonth() + 1}-${back.getUTCDate()}`;
}

/** `prev` 恰为 `next` 的前一日（两侧都先归一化，补零差异不影响判定）。 */
export function isConsecutiveDateKey(prev: string, next: string): boolean {
  return prev !== '' && prevDateKey(next) === normalizeDateKey(prev);
}

function normalizeDateKey(key: string): string | null {
  const ymd = parseDateKeyYmd(key);
  return ymd ? `${ymd.year}-${ymd.month}-${ymd.day}` : null;
}

const DAILY_HASH_PREFIX = 'beads-daily-v1:';

/** 防连日重复回溯深度（用户 2026-12-06 裁定：比对**昨日最终选图**而非昨日 rawIdx；
 *  连续碰撞链概率随深度指数衰减，7 层封顶防递归失控）。 */
const DAILY_DEDUP_DEPTH = 7;

/**
 * 当日选图（返回 `levels` 原数组下标）：`tier ≤ DAILY_POOL_MAX_TIER` 池内哈希取模；
 * 池空回落全表。`pool.length > 1` 时若与**昨日最终槽**相同 ⇒ 后移一位 ⇒ 相邻两日严格零重复
 * （⛔ 只比 rawIdx：昨日可能已移位，raw 相等 ≠ 实际同图，raw 不等 ≠ 实际不同图）。
 */
export function pickDailyLevelIndex(dateKey: string, levels: readonly DifficultyLevel[]): number {
  if (levels.length === 0) return 0;
  const pool: number[] = [];
  for (let i = 0; i < levels.length; i += 1) {
    if (difficultyOf(levels[i]).tier <= DAILY_POOL_MAX_TIER) pool.push(i);
  }
  const candidates: readonly number[] = pool.length > 0 ? pool : levels.map((_lv, i) => i);
  const len = candidates.length;
  const rawIdx = (key: string): number => fnv1a32(DAILY_HASH_PREFIX + key) % len;
  // [T-Fix-04] 入参先归一（`2026-12-06` ≡ `2026-12-6`）：⛔ 补零变体哈希出不同图。
  const startKey = normalizeDateKey(dateKey) ?? dateKey;
  const finalIdx = (key: string, depth: number): number => {
    const raw = rawIdx(key);
    if (len <= 1 || depth <= 0) return raw;
    const prev = prevDateKey(key);
    if (prev === null) return raw;
    return raw === finalIdx(prev, depth - 1) ? (raw + 1) % len : raw;
  };
  return candidates[finalIdx(startKey, DAILY_DEDUP_DEPTH)]!;
}

/** 截至 `todayKey` 仍有效的连胜天数：今日已通/昨日连续 ⇒ 原值，断签 ⇒ 0。 */
export function effectiveDailyStreak(clearedDate: string, streak: number, todayKey: string): number {
  if (streak <= 0 || clearedDate === '') return 0;
  if (clearedDate === todayKey || isConsecutiveDateKey(clearedDate, todayKey)) return streak;
  return 0;
}

/** 周期日 `cycleDay ∈ [1,7]` 的加赠豆数（非里程碑 ⇒ 0）。 */
export function dailyMilestoneBonus(cycleDay: number): number {
  let bonus = 0;
  for (let i = 0; i < DAILY_STREAK_MILESTONES.length; i += 1) {
    const ms = DAILY_STREAK_MILESTONES[i];
    if (ms.day === cycleDay) bonus += ms.bonusCoins;
  }
  return bonus;
}

/** 存档里的每日三字段投影（`BeadsMeta` 的每日子集）。 */
export interface DailyProgressInput {
  readonly clearedDate: string;
  readonly streak: number;
  readonly bestScore: number;
}

/** 一次通关后的记账结果（meta-state 落盘 + 发豆 + 榜单上报判据）。 */
export interface DailyClearOutcome extends DailyProgressInput {
  readonly firstClearToday: boolean;
  readonly cycleDay: number;
  readonly totalCoins: number;
  readonly isNewBest: boolean;
}

/**
 * 连胜/发豆核心（spec §3.2）：同日复刷 `totalCoins=0`、`streak` 不变、`bestScore=max`；
 * 当日首通连续则 `streak+1` 否则 `1`，`cycleDay = ((streak−1) % 7) + 1`，
 * `totalCoins = 30 + dailyMilestoneBonus(cycleDay)`（第 3 天 60、第 7 天 110、第 8 天回滚 30）。
 */
export function computeDailyClearProgress(
  prev: DailyProgressInput,
  dateKey: string,
  score: number,
): DailyClearOutcome {
  if (parseDateKeyYmd(dateKey) === null) {
    return {
      clearedDate: prev.clearedDate,
      streak: prev.streak,
      bestScore: prev.bestScore,
      firstClearToday: false,
      cycleDay: 0,
      totalCoins: 0,
      isNewBest: false,
    };
  }
  const safeScore = score > 0 ? Math.round(score) : 0;
  const sameDay = prev.clearedDate === dateKey;
  if (sameDay) {
    const streak = prev.streak > 0 ? prev.streak : 1;
    return {
      clearedDate: dateKey,
      streak,
      bestScore: Math.max(prev.bestScore, safeScore),
      firstClearToday: false,
      cycleDay: ((streak - 1) % DAILY_STREAK_CYCLE_DAYS) + 1,
      totalCoins: 0,
      isNewBest: safeScore > prev.bestScore,
    };
  }
  const consecutive = isConsecutiveDateKey(prev.clearedDate, dateKey);
  const streak = consecutive ? prev.streak + 1 : 1;
  const cycleDay = ((streak - 1) % DAILY_STREAK_CYCLE_DAYS) + 1;
  return {
    clearedDate: dateKey,
    streak,
    bestScore: safeScore,
    firstClearToday: true,
    cycleDay,
    totalCoins: DAILY_CHALLENGE_BASE_COINS + dailyMilestoneBonus(cycleDay),
    isNewBest: safeScore > 0,
  };
}

// ────────────────────────── [WXG-T-1333 · P3-C3] 印章判定 · 备料抽选 · 只读投影

/** 16 枚手艺印章的判定事实（只读快照；阈值比对见 `evaluateStampUnlockIds`）。 */
export interface StampEvalFacts {
  readonly clearedLevels: number;
  readonly totalStars: number;
  readonly ownedMatCount: number;
  readonly ownedBeadStyleCount: number;
  readonly maxComboTierReached: number;
  readonly artisanOrderCount: number;
  readonly hasDailyClear: boolean;
  readonly catPetTotalDays: number;
  readonly signinClaims: number;
  readonly weeklyChestClaims: number;
}

function meetsStampThreshold(id: string, facts: StampEvalFacts): boolean {
  switch (id) {
    case 'first_clear':
      return facts.clearedLevels >= 1;
    case 'arc_master_1':
      return facts.clearedLevels >= 10;
    case 'star_collector_30':
      return facts.totalStars >= 30;
    case 'star_collector_100':
      return facts.totalStars >= 100;
    case 'first_mat':
      return facts.ownedMatCount >= 2;
    case 'mat_collector_3':
      return facts.ownedMatCount >= 3;
    case 'bead_collector_2':
      return facts.ownedBeadStyleCount >= 2;
    case 'bead_collector_4':
      return facts.ownedBeadStyleCount >= 4;
    case 'combo_lv3':
      return facts.maxComboTierReached >= 3;
    case 'artisan_first':
      return facts.artisanOrderCount >= 1;
    case 'artisan_5':
      return facts.artisanOrderCount >= 5;
    case 'daily_first':
      return facts.hasDailyClear;
    case 'cat_first_pet':
      return facts.catPetTotalDays >= 1;
    case 'cat_friend_7':
      return facts.catPetTotalDays >= 7;
    case 'signin_week':
      return facts.signinClaims >= 7;
    case 'prep_chest_1':
      return facts.weeklyChestClaims >= 1;
    default:
      return false;
  }
}

/**
 * 逐条比对 16 枚阈值，返回尚未解锁的新达成 id（按 `CRAFT_STAMPS` 顺序）。
 * 纯函数：`alreadyUnlocked` 已含 ⇒ 不重复返回；非法事实值自然落 `false`。
 */
export function evaluateStampUnlockIds(
  facts: StampEvalFacts,
  alreadyUnlocked: ReadonlySet<string>,
): string[] {
  const out: string[] = [];
  for (let i = 0; i < CRAFT_STAMPS.length; i += 1) {
    const def = CRAFT_STAMPS[i]!;
    if (alreadyUnlocked.has(def.id)) continue;
    if (meetsStampThreshold(def.id, facts)) out.push(def.id);
  }
  return out;
}

const DAILY_PREP_HASH_PREFIX = 'beads-daily-prep-v1:';

/**
 * `[WXG-T-1351]` 备料单解锁过滤（可选）：未传时 `pickDailyPrepTasks` 逐字节等价现网。
 * - `dailyUnlocked === false` ⇒ 剔除 `prep_daily_1`（未开每日特供）；
 * - `threeStarCount < 3` ⇒ 剔除 `prep_artisan_1`（匠人订单未开）；
 * - 其余缺省 / `undefined` 视为不过滤；过滤后仍按洗牌序确定性取前 3 条（第 4 条作换槽备选）。
 */
export interface DailyPrepUnlockFilter {
    readonly dailyUnlocked?: boolean;
    readonly threeStarCount?: number;
}

/**
 * 基于 `fnv1a32('beads-daily-prep-v1:' + normalizeDateKey(dateKey) ?? dateKey)` 的
 * 确定性洗牌取前 3 条（3 条互异）；`swappedSlot ∈ {0,1,2}` 时该槽替换为第 4 条
 * （保证替换后 3 条仍互异且确定）。零 `Math.random`（L4）。
 * `[WXG-T-1351]` 可选 `filter`：按解锁状态剔除条目后确定性顺延取前 3 条。
 */
export function pickDailyPrepTasks(
  dateKey: string,
  swappedSlot = -1,
  filter?: DailyPrepUnlockFilter,
): readonly [DailyPrepTaskDef, DailyPrepTaskDef, DailyPrepTaskDef] {
  const key = normalizeDateKey(dateKey) ?? dateKey;
  let state = fnv1a32(DAILY_PREP_HASH_PREFIX + key) >>> 0;
  const order: DailyPrepTaskDef[] = DAILY_PREP_TASK_POOL.slice();
  for (let i = order.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  if (filter) {
    const dropDaily = filter.dailyUnlocked === false;
    const dropArtisan = filter.threeStarCount !== undefined && filter.threeStarCount < 3;
    if (dropDaily || dropArtisan) {
      const kept: DailyPrepTaskDef[] = [];
      for (let i = 0; i < order.length; i += 1) {
        const task = order[i]!;
        if (dropDaily && task.id === 'prep_daily_1') continue;
        if (dropArtisan && task.id === 'prep_artisan_1') continue;
        kept.push(task);
      }
      order.length = 0;
      for (let i = 0; i < kept.length; i += 1) order.push(kept[i]!);
    }
  }
  const a = order[0]!;
  const b = order[1]!;
  const c = order[2]!;
  if (swappedSlot === 0) return [order[3]!, b, c];
  if (swappedSlot === 1) return [a, order[3]!, c];
  if (swappedSlot === 2) return [a, b, order[3]!];
  return [a, b, c];
}

/** 手艺印章只读视图投影（严格对齐 `P3-C1` 冻结的 `StampsViewData`）。 */
export function buildStampsViewData(
  unlocked: ReadonlySet<string>,
  unread: ReadonlySet<string>,
): StampsViewData {
  const items: StampItemView[] = [];
  let unlockedCount = 0;
  let hasUnread = false;
  for (let i = 0; i < CRAFT_STAMPS.length; i += 1) {
    const def = CRAFT_STAMPS[i]!;
    const isUnlocked = unlocked.has(def.id);
    const isNew = isUnlocked && unread.has(def.id);
    if (isUnlocked) unlockedCount += 1;
    if (isNew) hasUnread = true;
    items.push({
      id: def.id,
      category: def.category,
      title: def.title,
      desc: def.desc,
      unlocked: isUnlocked,
      isNew,
      rewardCoins: def.rewardCoins,
    });
  }
  return {
    items,
    unlockedCount,
    totalCount: CRAFT_STAMPS.length,
    hasUnread,
  };
}

/** 每日备料单只读视图投影（严格对齐 `P3-C1` 冻结的 `DailyPrepViewData`）。 */
export function buildDailyPrepViewData(
  dateKey: string,
  progress: readonly [number, number, number],
  claimed: readonly [boolean, boolean, boolean],
  swappedSlot: number,
  weeklyStep: number,
  canSwapAdUsable: boolean,
  filter?: DailyPrepUnlockFilter,
): DailyPrepViewData {
  const defs = pickDailyPrepTasks(dateKey, swappedSlot, filter);
  const tasks: DailyPrepTaskView[] = [];
  let hasOpenSlot = false;
  for (let i = 0; i < DAILY_PREP_TASK_COUNT; i += 1) {
    const def = defs[i]!;
    const raw = progress[i];
    const value = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
    const isClaimed = claimed[i] === true;
    const completed = value >= def.target;
    if (!completed && !isClaimed) hasOpenSlot = true;
    tasks.push({
      id: def.id,
      title: def.title,
      progress: value,
      target: def.target,
      rewardCoins: def.rewardCoins,
      claimed: isClaimed,
      completed,
    });
  }
  return {
    dateKey,
    tasks,
    weeklyChestStep: weeklyStep,
    weeklyChestTarget: DAILY_PREP_WEEKLY_TARGET,
    weeklyChestClaimable: weeklyStep >= DAILY_PREP_WEEKLY_TARGET,
    canSwapTaskAd: canSwapAdUsable && swappedSlot < 0 && hasOpenSlot,
  };
}
