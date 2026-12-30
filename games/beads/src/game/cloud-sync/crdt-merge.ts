/**
 * `[WXG-T-1404]` Wave F4a：纯无状态 CRDT 合并（自宿主 `game/cloud-sync.ts`
 * `#region merge-helpers` 逐字迁出，零逻辑变化）。
 *
 * 纪律：⛔ 零同级 runtime 互引（不 import `announcements-and-policy` / `sync-ops`）；
 * ⛔ 不反引宿主 `../cloud-sync.js`。
 */

import type { ConflictMeta } from '@wxgame/framework';
import { normalizePowerupLoadout } from '../../config/tuning/gameplay-powerups.js';
import { normalizeBeadsMeta, type BeadsMeta } from '../meta-save-schema.js';
import {
  normalizeBeadsSave,
  type BeadsSave,
  type FirstClearRecord,
} from '../save-schema.js';
import {
  dateKeyDayIndex,
  normalizePowerupInventory,
  pruneWeeklyGrants,
  type PowerupInventory,
  type PowerupWeeklyGrantEntry,
} from '../../systems/powerup-inventory.js';
import { mergePowerupLevels } from '../../systems/powerup-upgrade.js';
import { mergeFlowAuraState } from '../../systems/flow-aura.js';

// #region merge-helpers 存档与元数据合并
function parseDateKeyMs(key: string): number {
  if (!key) return -1;
  const parts = key.split('-');
  if (parts.length !== 3) return -1;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return -1;
  return Date.UTC(y, m - 1, d);
}

function pickLatestDateKey(a: string, b: string): string {
  const ta = parseDateKeyMs(a);
  const tb = parseDateKeyMs(b);
  if (tb > ta) return b;
  if (ta > tb) return a;
  return a || b;
}

function mergeDailyCounter(
  aCount: number,
  aDate: string,
  bCount: number,
  bDate: string,
): { readonly count: number; readonly date: string } {
  const ta = parseDateKeyMs(aDate);
  const tb = parseDateKeyMs(bDate);
  if (tb > ta) return { count: bCount, date: bDate };
  if (ta > tb) return { count: aCount, date: aDate };
  return { count: Math.max(aCount, bCount), date: aDate || bDate };
}

function unionStringLists(a: readonly string[], b: readonly string[]): string[] {
  const set = new Set<string>();
  for (let i = 0; i < a.length; i += 1) {
    if (a[i]) set.add(a[i]!);
  }
  for (let i = 0; i < b.length; i += 1) {
    if (b[i]) set.add(b[i]!);
  }
  return Array.from(set);
}

/** [WXG-T-1186 / WXG-T-1492] 首通账确定性择优：首通指标取早者；装裱样式按 remadeAtMs ?? clearedAtMs 取新者（LWW）。 */
function earlierFirstClear(
  a: FirstClearRecord | undefined,
  b: FirstClearRecord | undefined,
): FirstClearRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  let base = a;
  if (a.clearedAtMs > 0 && b.clearedAtMs > 0 && a.clearedAtMs !== b.clearedAtMs) base = a.clearedAtMs < b.clearedAtMs ? a : b;
  else if ((a.clearedAtMs > 0) !== (b.clearedAtMs > 0)) base = a.clearedAtMs > 0 ? a : b;
  else if (a.elapsedMs !== b.elapsedMs) base = a.elapsedMs < b.elapsedMs ? a : b;
  else base = a.stars >= b.stars ? a : b;
  const ta = a.remadeAtMs ?? (a.beadStyle || a.skinId ? a.clearedAtMs : -1);
  const tb = b.remadeAtMs ?? (b.beadStyle || b.skinId ? b.clearedAtMs : -1);
  const look = tb > ta ? b : a;
  if (look.beadStyle === undefined && look.skinId === undefined && look.matVariant === undefined && look.remadeAtMs === undefined) return base;
  return {
    elapsedMs: base.elapsedMs,
    stars: base.stars,
    clearedAtMs: base.clearedAtMs,
    ...(look.beadStyle !== undefined ? { beadStyle: look.beadStyle } : {}),
    ...(look.skinId !== undefined ? { skinId: look.skinId } : {}),
    ...(look.matVariant !== undefined ? { matVariant: look.matVariant } : {}),
    ...(look.remadeAtMs !== undefined ? { remadeAtMs: look.remadeAtMs } : {}),
  };
}

/**
 * Deterministic CRDT-style merge for {@link BeadsSave}.
 * Progression fields (`runs`, `starsByUid`, `settleBestByUid`, `sprintBest*`,
 * `maxUnlockedKey`, `onboarded`) merge monotonically; `settings` and
 * `lastPlayedKey` prefer the more recently updated snapshot.
 */
export function mergeBeadsSave(
  local: Readonly<BeadsSave>,
  remote: Readonly<BeadsSave>,
  levelKeys: readonly string[],
  meta: ConflictMeta = { localUpdatedAt: 0, remoteUpdatedAt: 0 },
): BeadsSave {
  const remoteFresher = meta.remoteUpdatedAt > meta.localUpdatedAt;

  const starsByUid: Record<string, number> = {};
  for (let i = 0; i < levelKeys.length; i += 1) {
    const uid = levelKeys[i];
    if (!uid) continue;
    const sLocal = local.starsByUid[uid] ?? 0;
    const sRemote = remote.starsByUid[uid] ?? 0;
    starsByUid[uid] = Math.max(sLocal, sRemote);
  }

  const settleBestByUid: Record<string, number> = {};
  const settleKeys = unionStringLists(
    Object.keys(local.settleBestByUid),
    Object.keys(remote.settleBestByUid),
  );
  for (let i = 0; i < settleKeys.length; i += 1) {
    const uid = settleKeys[i]!;
    const best = Math.max(local.settleBestByUid[uid] ?? 0, remote.settleBestByUid[uid] ?? 0);
    if (best > 0) settleBestByUid[uid] = best;
  }

  const firstClearKeys = unionStringLists(
    Object.keys(local.firstClearByUid),
    Object.keys(remote.firstClearByUid),
  );
  const firstClearByUid: Record<string, FirstClearRecord> = {};
  for (let i = 0; i < firstClearKeys.length; i += 1) {
    const uid = firstClearKeys[i]!;
    const record = earlierFirstClear(local.firstClearByUid[uid], remote.firstClearByUid[uid]);
    if (record) firstClearByUid[uid] = record;
  }

  const bestComboKeys = unionStringLists(
    Object.keys(local.bestComboByUid ?? {}),
    Object.keys(remote.bestComboByUid ?? {}),
  );
  const bestComboByUid: Record<string, number> = {};
  for (let i = 0; i < bestComboKeys.length; i += 1) {
    const uid = bestComboKeys[i]!;
    const best = Math.max(
      (local.bestComboByUid ?? {})[uid] ?? 0,
      (remote.bestComboByUid ?? {})[uid] ?? 0,
    );
    if (best > 0) bestComboByUid[uid] = best;
  }

  const localMaxIdx = local.maxUnlockedKey ? levelKeys.indexOf(local.maxUnlockedKey) : -1;
  const remoteMaxIdx = remote.maxUnlockedKey ? levelKeys.indexOf(remote.maxUnlockedKey) : -1;
  const maxUnlockedKey =
    remoteMaxIdx > localMaxIdx
      ? remote.maxUnlockedKey
      : localMaxIdx >= 0
        ? local.maxUnlockedKey
        : remote.maxUnlockedKey;

  const lastPlayedKey = remoteFresher
    ? remote.lastPlayedKey || local.lastPlayedKey
    : local.lastPlayedKey || remote.lastPlayedKey;

  const candidate: BeadsSave = {
    version: 7,
    runs: Math.max(local.runs, remote.runs),
    onboarded: local.onboarded || remote.onboarded,
    maxUnlockedKey,
    lastPlayedKey,
    sprintBestScore: Math.max(local.sprintBestScore, remote.sprintBestScore),
    sprintBestStage: Math.max(local.sprintBestStage, remote.sprintBestStage),
    starsByUid,
    settleBestByUid,
    bestComboByUid,
    firstClearByUid,
    settings: remoteFresher ? { ...remote.settings } : { ...local.settings },
  };

  return normalizeBeadsSave(candidate, Math.max(1, levelKeys.length), levelKeys).save;
}

/**
 * Deterministic merge for {@link BeadsMeta}.
 * Permanent unlocks (`ownedSkinIds`, `ownedBeadStyleIds`, `powerupFreeUsed*`)
 * merge by set-union / logical OR; daily counters pick the latest date or same-day max;
 * currency/stamina pick the more recently updated side (until Phase-2 `ledger.commit`).
 */
export function mergeBeadsMeta(
  local: Readonly<BeadsMeta>,
  remote: Readonly<BeadsMeta>,
  meta: ConflictMeta = { localUpdatedAt: 0, remoteUpdatedAt: 0 },
): BeadsMeta {
  const remoteFresher = meta.remoteUpdatedAt > meta.localUpdatedAt;
  const heartBuys = mergeDailyCounter(
    local.heartBuysToday,
    local.heartBuysDate,
    remote.heartBuysToday,
    remote.heartBuysDate,
  );
  const heartAd = mergeDailyCounter(
    local.heartAdToday,
    local.heartAdDate,
    remote.heartAdToday,
    remote.heartAdDate,
  );
  const replayCoins = mergeDailyCounter(
    local.replayCoinsToday,
    local.replayCoinsDate,
    remote.replayCoinsToday,
    remote.replayCoinsDate,
  );
  // `[WXG-T-1191]` 两组 IAA 日计数：取较新日期，同日取大（防双端各自扣次绕过日上限）。
  const doubleCoinAd = mergeDailyCounter(
    local.doubleCoinAdToday,
    local.doubleCoinAdDate,
    remote.doubleCoinAdToday,
    remote.doubleCoinAdDate,
  );
  const materialTrialAd = mergeDailyCounter(
    local.materialTrialAdToday,
    local.materialTrialAdDate,
    remote.materialTrialAdToday,
    remote.materialTrialAdDate,
  );
  // `[WXG-T-1248]` 托管日计数：同日取大（防双端各自扣次绕过日上限）。
  const assistAd = mergeDailyCounter(
    local.assistAdToday,
    local.assistAdDate,
    remote.assistAdToday,
    remote.assistAdDate,
  );

  // `[WXG-T-1190]` 每日三字段 CRDT：按日期键取新侧；同日 streak/bestScore 取 max，
  // 跨日采新日期侧值（旧日期数据不混入新日）。
  const dailyDate = pickLatestDateKey(local.dailyClearedDate, remote.dailyClearedDate);
  const dailySameDay =
    local.dailyClearedDate !== '' && local.dailyClearedDate === remote.dailyClearedDate;
  const dailyFromLocal = dailyDate === local.dailyClearedDate;
  const dailyStreak = dailySameDay
    ? Math.max(local.dailyStreak, remote.dailyStreak)
    : dailyFromLocal
      ? local.dailyStreak
      : remote.dailyStreak;
  const dailyBestScore = dailySameDay
    ? Math.max(local.dailyBestScore, remote.dailyBestScore)
    : dailyFromLocal
      ? local.dailyBestScore
      : remote.dailyBestScore;

  // `[WXG-T-1333]` 印章 CRDT：已解锁单调并集；未读走 LWW 并过滤进合并后解锁集；
  // 周宝箱领取次数单调 max。
  const unlockedStampIds = unionStringLists(local.unlockedStampIds, remote.unlockedStampIds);
  const unlockedStampSet = new Set(unlockedStampIds);
  const unreadCandidate = remoteFresher ? remote.unreadStampIds : local.unreadStampIds;
  const unreadStampIds: string[] = [];
  for (let i = 0; i < unreadCandidate.length; i += 1) {
    const id = unreadCandidate[i]!;
    if (unlockedStampSet.has(id)) unreadStampIds.push(id);
  }
  const weeklyChestClaims = Math.max(local.weeklyChestClaims, remote.weeklyChestClaims);

  // `[WXG-T-1333]` 每日备料单 CRDT：跨日取较新日期侧；同日 progress 逐槽 max、
  // claimed 逐槽 ||、swappedSlot 有非 -1 取非 -1（均非 -1 取较新侧）。
  const prepDate = pickLatestDateKey(local.dailyPrepDate, remote.dailyPrepDate);
  const prepSameDay = local.dailyPrepDate !== '' && local.dailyPrepDate === remote.dailyPrepDate;
  const prepFromLocal = prepDate === local.dailyPrepDate;
  let dailyPrepProgress: [number, number, number];
  let dailyPrepClaimed: [boolean, boolean, boolean];
  let dailyPrepSwappedSlot: number;
  if (prepSameDay) {
    dailyPrepProgress = [
      Math.max(local.dailyPrepProgress[0], remote.dailyPrepProgress[0]),
      Math.max(local.dailyPrepProgress[1], remote.dailyPrepProgress[1]),
      Math.max(local.dailyPrepProgress[2], remote.dailyPrepProgress[2]),
    ];
    dailyPrepClaimed = [
      local.dailyPrepClaimed[0] || remote.dailyPrepClaimed[0],
      local.dailyPrepClaimed[1] || remote.dailyPrepClaimed[1],
      local.dailyPrepClaimed[2] || remote.dailyPrepClaimed[2],
    ];
    if (local.dailyPrepSwappedSlot !== -1 && remote.dailyPrepSwappedSlot !== -1) {
      dailyPrepSwappedSlot = remoteFresher ? remote.dailyPrepSwappedSlot : local.dailyPrepSwappedSlot;
    } else if (local.dailyPrepSwappedSlot !== -1) {
      dailyPrepSwappedSlot = local.dailyPrepSwappedSlot;
    } else {
      dailyPrepSwappedSlot = remote.dailyPrepSwappedSlot;
    }
  } else {
    const side = prepFromLocal ? local : remote;
    dailyPrepProgress = [side.dailyPrepProgress[0], side.dailyPrepProgress[1], side.dailyPrepProgress[2]];
    dailyPrepClaimed = [side.dailyPrepClaimed[0], side.dailyPrepClaimed[1], side.dailyPrepClaimed[2]];
    dailyPrepSwappedSlot = side.dailyPrepSwappedSlot;
  }

  // `[WXG-T-1333]` 周宝箱防旧设备回退守卫：领取次数严格更大的一侧直接取该侧的步进
  // （刚领完归 0 不被旧端 7 覆写）；次数相等时取 max。
  const dailyPrepWeeklyStep =
    local.weeklyChestClaims > remote.weeklyChestClaims
      ? local.dailyPrepWeeklyStep
      : remote.weeklyChestClaims > local.weeklyChestClaims
        ? remote.dailyPrepWeeklyStep
        : Math.max(local.dailyPrepWeeklyStep, remote.dailyPrepWeeklyStep);
  const dailyPrepWeeklyStampedDate = pickLatestDateKey(
    local.dailyPrepWeeklyStampedDate,
    remote.dailyPrepWeeklyStampedDate,
  );

  // `[WXG-T-1351]` 学徒 / 引导 5 可选字段 CRDT：阶位取大（单调不降阶）、
  // 茶歇 `||`、位掩码按位 `|`（只增不减）。
  const apprenticeRank =
    local.apprenticeRank === undefined && remote.apprenticeRank === undefined
      ? undefined
      : (Math.max(local.apprenticeRank ?? 0, remote.apprenticeRank ?? 0) as BeadsMeta['apprenticeRank']);
  const teaBreakGranted = (local.teaBreakGranted ?? false) || (remote.teaBreakGranted ?? false);
  const seenGuideMask = (local.seenGuideMask ?? 0) | (remote.seenGuideMask ?? 0);
  const seenNoticeMask = (local.seenNoticeMask ?? 0) | (remote.seenNoticeMask ?? 0);
  const firstGiftMask = (local.firstGiftMask ?? 0) | (remote.firstGiftMask ?? 0);

  // `[WXG-T-1356]` 库存 4 字段 CRDT（确定性合并，见 mergePowerupInventory /
  // mergeWeeklyGrants 注释）：周预算账目先并集去重再裁窗；礼掩码按位 `|`、
  // 迁移门布尔 `||`（只增不减，跨设备不重跑迁移）。
  const powerupInventory = mergePowerupInventory(local.powerupInventory, remote.powerupInventory);
  const powerupWeeklyGrants = mergeWeeklyGrants(local.powerupWeeklyGrants, remote.powerupWeeklyGrants);

  // `[WXG-T-1358]` 道具等级逐型 `Math.max`；灵光心流按 CRDT 口径合并（防跨日双领/回退）。
  const powerupLevels = mergePowerupLevels(local.powerupLevels, remote.powerupLevels);
  const flowAura = mergeFlowAuraState(
    {
      charge: local.flowAuraCharge,
      armed: local.flowAuraArmed,
      coinDate: local.flowAuraCoinDate,
      coinsToday: local.flowAuraCoinsToday,
    },
    {
      charge: remote.flowAuraCharge,
      armed: remote.flowAuraArmed,
      coinDate: remote.flowAuraCoinDate,
      coinsToday: remote.flowAuraCoinsToday,
    },
  );

  const candidate: BeadsMeta = {
    version: 3,
    staminaCur: remoteFresher ? remote.staminaCur : local.staminaCur,
    staminaAnchorMs: remoteFresher ? remote.staminaAnchorMs : local.staminaAnchorMs,
    coins: remoteFresher ? remote.coins : local.coins,
    signinClaims: Math.max(local.signinClaims, remote.signinClaims),
    signinLastDate: pickLatestDateKey(local.signinLastDate, remote.signinLastDate),
    heartBuysToday: heartBuys.count,
    heartBuysDate: heartBuys.date,
    heartAdToday: heartAd.count,
    heartAdDate: heartAd.date,
    replayCoinsToday: replayCoins.count,
    replayCoinsDate: replayCoins.date,
    ownedSkinIds: unionStringLists(local.ownedSkinIds, remote.ownedSkinIds),
    ownedBeadStyleIds: unionStringLists(local.ownedBeadStyleIds, remote.ownedBeadStyleIds),
    // `[WXG-T-1231]` 匠人徽记 CRDT：单调并集（跨设备永不丢失；D-5 只记徽记）。
    artisanOrderUids: unionStringLists(local.artisanOrderUids, remote.artisanOrderUids),
    powerupFreeUsedWindow: local.powerupFreeUsedWindow || remote.powerupFreeUsedWindow,
    powerupFreeUsedRandom: local.powerupFreeUsedRandom || remote.powerupFreeUsedRandom,
    powerupFreeUsedTray: local.powerupFreeUsedTray || remote.powerupFreeUsedTray,
    // `[WXG-T-1428 · spec §3.1]` Layer A 强引导 4 布尔 CRDT：布尔 `||` 单调并（跨设备不丢）。
    trayExpandFirstFreeUsed: (local.trayExpandFirstFreeUsed ?? false) || (remote.trayExpandFirstFreeUsed ?? false),
    tutorialTrayExpandDone: (local.tutorialTrayExpandDone ?? false) || (remote.tutorialTrayExpandDone ?? false),
    tutorialPowerupDone: (local.tutorialPowerupDone ?? false) || (remote.tutorialPowerupDone ?? false),
    tutorialHourglassDone: (local.tutorialHourglassDone ?? false) || (remote.tutorialHourglassDone ?? false),
    dailyClearedDate: dailyDate,
    dailyStreak,
    dailyBestScore,
    doubleCoinAdToday: doubleCoinAd.count,
    doubleCoinAdDate: doubleCoinAd.date,
    materialTrialAdToday: materialTrialAd.count,
    materialTrialAdDate: materialTrialAd.date,
    assistAdToday: assistAd.count,
    assistAdDate: assistAd.date,
    // `[WXG-T-1265]` 昵称 CRDT：较新侧非空优先；空侧不抹除另一侧已有昵称。
    nickname: remoteFresher
      ? (remote.nickname || local.nickname)
      : (local.nickname || remote.nickname),
    // `[WXG-T-1332]` 咪豆 4 字段 CRDT：首摸日期取较新（同 signinLastDate 口径）、
    // 累计天数单调 max、外观双套与配饰走 LWW（较新侧胜出）。
    catPetRewardDate: pickLatestDateKey(local.catPetRewardDate, remote.catPetRewardDate),
    catPetTotalDays: Math.max(local.catPetTotalDays, remote.catPetTotalDays),
    catStyleSet: remoteFresher ? remote.catStyleSet : local.catStyleSet,
    catAccessoryId: remoteFresher ? remote.catAccessoryId : local.catAccessoryId,
    // `[WXG-T-1333]` 印章与备料单 CRDT（见上）。
    unlockedStampIds,
    unreadStampIds,
    weeklyChestClaims,
    dailyPrepDate: prepDate,
    dailyPrepProgress,
    dailyPrepClaimed,
    dailyPrepSwappedSlot,
    dailyPrepWeeklyStep,
    dailyPrepWeeklyStampedDate,
    // `[WXG-T-1351]` 学徒 / 引导 5 可选字段（见上）。
    apprenticeRank,
    teaBreakGranted,
    seenGuideMask,
    seenNoticeMask,
    firstGiftMask,
    // `[WXG-T-1356]` 库存 4 字段（不升版扁平追加；收尾 normalizeBeadsMeta 再洗一层）。
    powerupInventory,
    powerupWeeklyGrants,
    powerupMilestoneGiftMask: (local.powerupMilestoneGiftMask ?? 0) | (remote.powerupMilestoneGiftMask ?? 0),
    powerupInventoryMigrated: (local.powerupInventoryMigrated ?? false) || (remote.powerupInventoryMigrated ?? false),
    // `[WXG-T-1357]` 光效主题 3 字段 CRDT：拥有集并集（收尾 normalize 保底默认居首）、
    // 发券门单调 `||`、券余额 LWW（较新侧胜出）。
    ownedVfxThemeIds: unionStringLists(local.ownedVfxThemeIds ?? [], remote.ownedVfxThemeIds ?? []),
    stampCraftsmanTierGranted: (local.stampCraftsmanTierGranted ?? false) || (remote.stampCraftsmanTierGranted ?? false),
    stampDiscountTickets: remoteFresher ? (remote.stampDiscountTickets ?? 0) : (local.stampDiscountTickets ?? 0),
    // `[WXG-T-1358]` 2B 道具等级与灵光心流 5 字段（不升版扁平追加；收尾 normalize 再洗一层）。
    powerupLevels,
    flowAuraCharge: flowAura.charge,
    flowAuraArmed: flowAura.armed,
    flowAuraCoinDate: flowAura.coinDate,
    flowAuraCoinsToday: flowAura.coinsToday,
    // `[2026-12-30 用户拍板 A]` 4 选 3 携带槽 CRDT：LWW（较新侧胜出）。
    activePowerupSlots: normalizePowerupLoadout(
      remoteFresher ? remote.activePowerupSlots : local.activePowerupSlots,
    ),
  };

  return normalizeBeadsMeta(candidate).meta;
}

/**
 * `[WXG-T-1356]` 库存 CRDT：逐型 `Math.max`（**保守不回退**策略，显式按 spec
 * §2.4-7 口径）——消费只发生在主动端并即时全表写回；合并侧无从区分「对方已
 * 消费」与「对方老档 0」，取 max 宁可暂多一件也不吞件（多出的件可被后续
 * 主动端写回的新值覆盖，不破坏单调性）。
 */
function mergePowerupInventory(
  a: BeadsMeta['powerupInventory'],
  b: BeadsMeta['powerupInventory'],
): PowerupInventory {
  const x = normalizePowerupInventory(a);
  const y = normalizePowerupInventory(b);
  return {
    windowRestore: Math.max(x.windowRestore, y.windowRestore),
    randomRestore: Math.max(x.randomRestore, y.randomRestore),
    trayRestore: Math.max(x.trayRestore, y.trayRestore),
    hourglass: Math.max(x.hourglass, y.hourglass),
  };
}

/**
 * `[WXG-T-1356]` 周账 CRDT：双侧并集 → 按条目四字段全等去重（同日同源投放只会
 * 由一端写入，重复条目即同一条）→ 以「最新条目日键」为基准裁 7 日窗（合并时无
 * 时钟基准；读侧 `grantPowerupItem`/`weeklyBudgetUsed` 最终以真实 today 再裁一次
 * 兜底）。脏条目（非法日键/型）由 `pruneWeeklyGrants` 丢弃。
 */
function mergeWeeklyGrants(
  a: readonly PowerupWeeklyGrantEntry[] | undefined,
  b: readonly PowerupWeeklyGrantEntry[] | undefined,
): PowerupWeeklyGrantEntry[] {
  const all: PowerupWeeklyGrantEntry[] = [];
  const seen = new Set<string>();
  for (const e of (a ?? []).concat(b ?? [])) {
    const key = `${e.dateKey}|${e.type}|${e.count}|${e.coinValue}`;
    if (seen.has(key)) continue;
    seen.add(key);
    all.push(e);
  }
  let newest = '';
  let newestIdx = -1;
  for (const e of all) {
    const idx = dateKeyDayIndex(e.dateKey);
    if (idx === null || idx <= newestIdx) continue;
    newestIdx = idx;
    newest = e.dateKey;
  }
  return pruneWeeklyGrants(all, newest);
}
// #endregion
