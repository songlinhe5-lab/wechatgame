/**
 * Beads cloud synchronization & deterministic conflict resolution (ADR-0039 DEC-5).
 *
 * Wraps local-first `player_progress/beads_save` and `player_meta/beads_meta`
 * persistence over `@wxgame/framework`'s `SessionService` + `SyncedSaveStore`,
 * preserving synchronous offline startup and feeding server-calibrated clock offsets.
 */

import {
  SessionService,
  SyncedSaveStore,
  type CloudDoc,
  type CloudPort,
  type ConflictMeta,
  type SaveDocOptions,
  type SaveDocResult,
  type SaveManager,
  type Storage,
  type UserSession,
} from '@wxgame/framework';
import {
  META_SAVE_KEY,
  defaultBeadsMeta,
  normalizeBeadsMeta,
  type BeadsMeta,
} from './meta-save-schema.js';
import {
  SAVE_KEY,
  defaultBeadsSave,
  normalizeBeadsSave,
  type BeadsSave,
  type FirstClearRecord,
} from './save-schema.js';
import {
  dateKeyDayIndex,
  normalizePowerupInventory,
  pruneWeeklyGrants,
  type PowerupInventory,
  type PowerupWeeklyGrantEntry,
} from '../systems/powerup-inventory.js';
import { mergePowerupLevels } from '../systems/powerup-upgrade.js';
import { mergeFlowAuraState } from '../systems/flow-aura.js';
import { ANNOUNCEMENTS, type AnnouncementEntry } from '../config/announcements.js';

// #region announcements 公告过滤与展示
/**
 * 远端公告脏数据过滤（`[WXG-T-1202]` TODO-CLD-04）：仅收 `id/date/title/body`
 * 四字段均为非空字符串的条目；保序不排序（顺序 = 展示顺序，同 `announcements.ts` 纪律）。
 */
export function normalizeRemoteAnnouncements(raw: unknown): readonly AnnouncementEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: AnnouncementEntry[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec['id'] === 'string' ? rec['id'] : '';
    const date = typeof rec['date'] === 'string' ? rec['date'] : '';
    const title = typeof rec['title'] === 'string' ? rec['title'] : '';
    const body = typeof rec['body'] === 'string' ? rec['body'] : '';
    if (!id || !date || !title || !body) continue;
    out.push({ id, date, title, body });
  }
  return out;
}

/** 生效公告：远端非空优先，否则回退本地随包表（`local` 缺省 = `ANNOUNCEMENTS`）。 */
export function resolveEffectiveAnnouncements(
  remote: readonly AnnouncementEntry[],
  local: readonly AnnouncementEntry[] = ANNOUNCEMENTS,
): readonly AnnouncementEntry[] {
  return remote.length > 0 ? remote : local;
}

/**
 * `[WXG-T-1265]` 公告面板首版展示上限（spec §3.2；单屏卡片，⛔ 不做滚动翻页）。
 */
export const ANNOUNCEMENTS_MAX_ITEMS = 10;

/**
 * `[WXG-T-1265]` 远端公告开关（W3）：仅当 `features` 为非空非数组对象且
 * `features.announcements === false`（严格布尔）时返回 `false`；
 * 缺省 / 脏类型 / `true` 一律默认开（fail-open，同公告拉取腿零阻断纪律）。
 */
export function isRemoteAnnouncementsEnabled(
  remoteConfig: Readonly<Record<string, unknown>>,
): boolean {
  const features = remoteConfig['features'];
  if (typeof features !== 'object' || features === null || Array.isArray(features)) return true;
  return (features as Record<string, unknown>)['announcements'] !== false;
}

/**
 * `[WXG-T-1265]` 公告可见裁剪：严格**保序不重排**（同 `announcements.ts` /
 * `normalizeRemoteAnnouncements` 纪律）；不超限 ⇒ 直接返回原引用（零分配），
 * 超长 ⇒ `slice(0, max(0, limit))`。
 */
export function visibleAnnouncements(
  list: readonly AnnouncementEntry[],
  limit = ANNOUNCEMENTS_MAX_ITEMS,
): readonly AnnouncementEntry[] {
  return list.length <= limit ? list : list.slice(0, Math.max(0, limit));
}
// #endregion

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

/** [WXG-T-1186] 首通账确定性择优：早时间戳 → 短耗时 → 高星；单边记录直接保留。 */
function earlierFirstClear(
  a: FirstClearRecord | undefined,
  b: FirstClearRecord | undefined,
): FirstClearRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.clearedAtMs > 0 && b.clearedAtMs > 0 && a.clearedAtMs !== b.clearedAtMs) {
    return a.clearedAtMs < b.clearedAtMs ? a : b;
  }
  if ((a.clearedAtMs > 0) !== (b.clearedAtMs > 0)) return a.clearedAtMs > 0 ? a : b;
  if (a.elapsedMs !== b.elapsedMs) return a.elapsedMs < b.elapsedMs ? a : b;
  return a.stars >= b.stars ? a : b;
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

// #region quota-policy 配额常量与策略解析
// ══════════════ `[WXG-T-1267]` WCA-02/04/05/06：省配额同步 + 远端熔断 + 单会话配额护栏

/** 常规写回防抖窗口默认值（ms，spec §3.2）。 */
export const DEFAULT_CLOUD_DEBOUNCE_MS = 30_000;
/** 两次云写回最小间隔默认值（ms）。 */
export const DEFAULT_CLOUD_MIN_INTERVAL_MS = 15_000;
/** 单会话云函数调用预算默认值（次）。 */
export const DEFAULT_CLOUD_MAX_CALLS_PER_SESSION = 30;
/** `doc.batchSave` 单次往返超时默认值（ms）。 */
export const DEFAULT_CLOUD_FLUSH_TIMEOUT_MS = 2_500;
/** 公共数据（config/announcements + 内容指纹）本地持久化缓存键。 */
export const CLOUD_LIVEOPS_CACHE_KEY = 'beads.cloud.liveops_cache.v1';

const PROGRESS_COLLECTION = 'player_progress';
const PROGRESS_DOC_KEY = 'beads_save';
const META_COLLECTION = 'player_meta';
const META_DOC_KEY = 'beads_meta';

export type CloudSyncMode = 'full' | 'readonly' | 'disabled';

export interface CloudSyncPolicy {
  readonly mode: CloudSyncMode;
  readonly debounceMs: number;
  readonly minSyncIntervalMs: number;
  readonly maxCallsPerSession: number;
}

/** FNV-1a 32-bit 十六进制摘要（与网关 `stableJsonHash` 同算法；引擎侧独立实现，⛔ 不引网关代码）。 */
function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** 键序无关的确定性 JSON 序列化；循环引用以 `"[Circular]"` 占位，绝不抛错。 */
function stableStringify(value: unknown, ancestors: unknown[]): string {
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'number') return Number.isFinite(value as number) ? String(value) : 'null';
  if (type === 'string') return JSON.stringify(value);
  if (type === 'function') return 'null';
  if (type !== 'object') return 'null';

  if (ancestors.indexOf(value) >= 0) return '"[Circular]"';
  const nextAncestors = ancestors.concat([value]);

  if (Array.isArray(value)) {
    let out = '[';
    for (let i = 0; i < value.length; i += 1) {
      if (i > 0) out += ',';
      out += stableStringify(value[i], nextAncestors);
    }
    return `${out}]`;
  }

  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  let out = '{';
  let first = true;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    if (rec[key] === undefined) continue;
    if (!first) out += ',';
    first = false;
    out += `${JSON.stringify(key)}:${stableStringify(rec[key], nextAncestors)}`;
  }
  return `${out}}`;
}

/** 写前差异指纹：相同语义不同键序产出相同哈希（ES5 安全：无非数组展开）。 */
export function stableContentHash(value: unknown): string {
  return fnv1a32Hex(stableStringify(value, []));
}

function clampPositive(v: unknown, min: number, max: number): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return undefined;
  return Math.min(max, Math.max(min, Math.floor(v)));
}

/**
 * 远端熔断策略解析（spec §3.2）：读 `remoteConfig.cloudSync`，逐项钳制；
 * `mode` 仅认三值（其余/缺失 ⇒ `'full'` fail-open），数值项缺省回退
 * `defaults`（宿主构造参数）再回退全局默认。
 */
export function parseCloudSyncPolicy(
  remoteConfig: Readonly<Record<string, unknown>>,
  defaults?: Partial<CloudSyncPolicy>,
): CloudSyncPolicy {
  const raw = remoteConfig ? remoteConfig['cloudSync'] : undefined;
  const rec: Record<string, unknown> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const modeRaw = rec['mode'];
  const mode: CloudSyncMode =
    modeRaw === 'readonly' || modeRaw === 'disabled' || modeRaw === 'full' ? modeRaw : 'full';
  const debounceMs =
    clampPositive(rec['debounceMs'], 5_000, 300_000) ??
    clampPositive(defaults?.debounceMs, 5_000, 300_000) ??
    DEFAULT_CLOUD_DEBOUNCE_MS;
  const minSyncIntervalMs =
    clampPositive(rec['minSyncIntervalMs'], 3_000, 120_000) ??
    clampPositive(defaults?.minSyncIntervalMs, 3_000, 120_000) ??
    DEFAULT_CLOUD_MIN_INTERVAL_MS;
  const maxCallsPerSession =
    clampPositive(rec['maxCallsPerSession'], 4, 500) ??
    clampPositive(defaults?.maxCallsPerSession, 4, 500) ??
    DEFAULT_CLOUD_MAX_CALLS_PER_SESSION;
  return { mode, debounceMs, minSyncIntervalMs, maxCallsPerSession };
}
// #endregion

// #region wire-types 网关线形类型
// ── 网关聚合协议在引擎侧的最小线形镜像（`cloud/gateway/src/types.ts` §3.1 同构，⛔ 不跨包 import）

interface BootSyncDocWire {
  readonly data?: unknown;
  readonly updatedAt?: number;
  readonly revision?: string;
}

interface BootSyncResponseWire {
  readonly session?: {
    readonly uid?: unknown;
    readonly channel?: unknown;
    readonly token?: unknown;
    readonly serverTimeMs?: unknown;
    readonly isGuest?: unknown;
  };
  readonly docs?: Readonly<Record<string, BootSyncDocWire | null>>;
  readonly config?: unknown;
  readonly configHash?: unknown;
  readonly configNotModified?: unknown;
  readonly announcements?: unknown;
  readonly announcementsHash?: unknown;
  readonly announcementsNotModified?: unknown;
}

interface BatchSaveItemWire {
  readonly collection: string;
  readonly key: string;
  readonly data: unknown;
  readonly expectedRevision?: string;
}

interface BatchSaveItemResultWire {
  readonly collection?: unknown;
  readonly key?: unknown;
  readonly ok?: unknown;
  readonly revision?: unknown;
  readonly conflict?: unknown;
  readonly serverDoc?: BootSyncDocWire;
  readonly error?: unknown;
}

interface LiveOpsCacheRecord {
  readonly config?: Readonly<Record<string, unknown>>;
  readonly configHash?: string;
  readonly announcements?: readonly AnnouncementEntry[];
  readonly announcementsHash?: string;
}

/** `SyncedSaveStore` 在控制器侧消费的最小面（避免泛型不变式摩擦）。 */
interface FlushableStore {
  readonly revision: string | undefined;
  flush(force?: boolean): Promise<boolean>;
}
// #endregion

// #region options-core 控制器选项与核心
export interface BeadsCloudSyncOptions {
  readonly cloud: CloudPort;
  readonly storage: Storage;
  readonly clock: () => number;
  readonly progressSave: SaveManager<BeadsSave>;
  readonly progressKey?: string;
  readonly levelKeys: readonly string[];
  readonly metaSave: SaveManager<BeadsMeta>;
  readonly metaKey?: string;
  readonly onProgressApplied: (merged: BeadsSave) => void;
  readonly onMetaApplied: (merged: BeadsMeta) => void;
  readonly onSyncError?: (error: string) => void;
  readonly debounceMs?: number;
  readonly minSyncIntervalMs?: number;
  /** `[WXG-T-1202]` 远端公告/远端开关拉取回调（失败零阻断，见 `syncOnBoot`）。 */
  readonly onAnnouncementsUpdated?: (list: readonly AnnouncementEntry[]) => void;
  readonly onRemoteConfigUpdated?: (cfg: Readonly<Record<string, unknown>>) => void;
  /** `[WXG-T-1267]` 单会话云调用预算（进 `parseCloudSyncPolicy` defaults 链）。 */
  readonly maxCallsPerSession?: number;
  /** `[WXG-T-1267]` `doc.batchSave` 往返超时（ms），缺省 `DEFAULT_CLOUD_FLUSH_TIMEOUT_MS`。 */
  readonly flushTimeoutMs?: number;
  /** `[WXG-T-1267]` 配额护栏触发回调（每会话至多 1 次）。 */
  readonly onQuotaGuardTriggered?: (info: {
    readonly sessionCalls: number;
    readonly limit: number;
    readonly mode: CloudSyncMode;
  }) => void;
}

/**
 * `[WXG-T-1267]` 省配额云同步控制器：
 * - 冷启动优先 1 次 `boot.sync` 聚合（session + 双文档 + config/公告指纹裁剪），
 *   老网关 `UNKNOWN_ACTION` 无痛回退旧 5 次接口；
 * - 写回经内部作用域 `CloudPort` 装饰器喂给 `SessionService` / `SyncedSaveStore`
 *   （零改动框架），双文档合并 1 次 `doc.batchSave`、写前差异哈希跳过、单侧 CAS
 *   冲突局部 CRDT 合并重传、超时竞速 `finally` 必 `clearTimeout`；
 * - `policy.mode` 远端熔断 + 单会话 `maxCallsPerSession` 预算护栏（单次埋点回调）。
 */
export class BeadsCloudSyncController {
  readonly sessions: SessionService;
  readonly progressStore: SyncedSaveStore<BeadsSave>;
  readonly metaStore: SyncedSaveStore<BeadsMeta>;
  private readonly _cloudRaw: CloudPort;
  private readonly _cloud: CloudPort;
  private readonly _opts: BeadsCloudSyncOptions;
  private readonly _storage: Storage;
  private readonly _clockRef: () => number;
  private readonly _progressSave: SaveManager<BeadsSave>;
  private readonly _metaSaveRef: SaveManager<BeadsMeta>;
  private readonly _policyDefaults: Partial<CloudSyncPolicy>;
  private readonly _flushTimeoutMs: number;
  private _remoteAnnouncements: readonly AnnouncementEntry[] = [];
  private _remoteConfig: Readonly<Record<string, unknown>> = {};
  private _configHash = '';
  private _announcementsHash = '';
  private _policy: CloudSyncPolicy;
  private _sessionCallCount = 0;
  private _quotaGuardFired = false;
  // 冷启预取缓冲（一次性；`_pullActive` 期间 scoped.loadDoc/ensureSession 命中内存零网络）
  private _pullActive = false;
  private _pullSession: UserSession | null = null;
  private _pullDocs: Readonly<Record<string, BootSyncDocWire | null>> | null = null;
  // 批量写预提交缓冲（scoped.saveDocWithResult 一次性消费 ⇒ store.flush 零额外网络）
  private _pushResults: Record<string, SaveDocResult<unknown>> = {};
  private _bootInFlight: Promise<void> | null = null;
  private _flushInFlight: Promise<boolean> | null = null;
  private _debounceRemainingMs = 0;
  private _backoffRemainingMs = 0;
  private _failureCount = 0;
  private _lastSyncAt = -1;
  private _lastSyncedHash: { progress?: string; meta?: string } = {};

  constructor(options: BeadsCloudSyncOptions) {
    this._opts = options;
    this._cloudRaw = options.cloud;
    this._storage = options.storage;
    this._clockRef = options.clock;
    this._progressSave = options.progressSave;
    this._metaSaveRef = options.metaSave;
    this._flushTimeoutMs =
      typeof options.flushTimeoutMs === 'number' && Number.isFinite(options.flushTimeoutMs) && options.flushTimeoutMs > 0
        ? options.flushTimeoutMs
        : DEFAULT_CLOUD_FLUSH_TIMEOUT_MS;
    this._policyDefaults = {
      debounceMs: options.debounceMs,
      minSyncIntervalMs: options.minSyncIntervalMs,
      maxCallsPerSession: options.maxCallsPerSession,
    };
    // 构造期本地缓存预热：恢复 config/announcements + 指纹并预计算 policy
    //（冷启动仍允许 1 次 `boot.sync`，以便远端把 `'disabled'` 切回 `'full'`）。
    this._restoreLiveOpsCache();
    this._policy = parseCloudSyncPolicy(this._remoteConfig, this._policyDefaults);

    const scoped = this._createScopedCloud();
    this._cloud = scoped;
    this.sessions = new SessionService({
      cloud: scoped,
      clock: options.clock,
    });

    this.progressStore = new SyncedSaveStore<BeadsSave>({
      storage: options.storage,
      saveManager: options.progressSave,
      saveKey: options.progressKey ?? SAVE_KEY,
      cloud: scoped,
      collection: PROGRESS_COLLECTION,
      docKey: PROGRESS_DOC_KEY,
      resolver: (local, remote, meta) => mergeBeadsSave(local, remote, options.levelKeys, meta),
      onRemoteApplied: options.onProgressApplied,
      onSyncError: options.onSyncError,
      clock: options.clock,
      debounceMs: options.debounceMs,
      minSyncIntervalMs: options.minSyncIntervalMs,
    });

    this.metaStore = new SyncedSaveStore<BeadsMeta>({
      storage: options.storage,
      saveManager: options.metaSave,
      saveKey: options.metaKey ?? META_SAVE_KEY,
      cloud: scoped,
      collection: META_COLLECTION,
      docKey: META_DOC_KEY,
      resolver: mergeBeadsMeta,
      onRemoteApplied: options.onMetaApplied,
      onSyncError: options.onSyncError,
      clock: options.clock,
      debounceMs: options.debounceMs,
      minSyncIntervalMs: options.minSyncIntervalMs,
    });
  }

  get clockOffsetMs(): number {
    return this.sessions.clockOffsetMs;
  }

  get isCalibrated(): boolean {
    return this.sessions.isCalibrated;
  }

  get session(): UserSession | null {
    return this.sessions.session;
  }

  /** 最近一次成功拉取并过滤后的远端公告（未拉到 = 空表，UI 侧走 `resolveEffectiveAnnouncements` 回退）。 */
  get remoteAnnouncements(): readonly AnnouncementEntry[] {
    return this._remoteAnnouncements;
  }

  /** 最近一次成功拉取的远端开关/配置（未拉到 = `{}`；含本地缓存恢复值）。 */
  get remoteConfig(): Readonly<Record<string, unknown>> {
    return this._remoteConfig;
  }

  /** 当前生效的熔断/预算策略（远端 `cloudSync` ⊕ 宿主 defaults ⊕ 全局默认）。 */
  get policy(): CloudSyncPolicy {
    return this._policy;
  }

  /** 本会话已发起的真实云调用数（预取/预提交缓冲命中不计）。 */
  get sessionCallCount(): number {
    return this._sessionCallCount;
  }

  /** 配额护栏是否已触发（每会话至多 1 次回调）。 */
  get quotaGuardHit(): boolean {
    return this._quotaGuardFired;
  }

  /**
   * 内部作用域 `CloudPort` 装饰器：预取缓冲命中 ⇒ 内存直返；否则透传真实云并
   * 计入 `_sessionCallCount`。仅当底层存在对应可选方法时才暴露（保持能力探测语义）。
   */
  private _createScopedCloud(): CloudPort {
    const inner = this._cloudRaw;
    const self = this;
    const scoped: CloudPort = {
      isAvailable: () => inner.isAvailable(),
      loadDoc: <T>(collection: string, key: string): Promise<CloudDoc<T> | null> => {
        if (self._pullActive && self._pullDocs) {
          const dk = `${collection}::${key}`;
          if (Object.prototype.hasOwnProperty.call(self._pullDocs, dk)) {
            return Promise.resolve((self._pullDocs[dk] as unknown as CloudDoc<T> | null) ?? null);
          }
        }
        self._sessionCallCount += 1;
        return inner.loadDoc<T>(collection, key);
      },
      saveDoc: <T>(collection: string, key: string, data: T): Promise<boolean> => {
        // `[T-Fix-03]` 无 `saveDocWithResult` 能力的底层 CloudPort：store.flush 回退走
        // saveDoc，同样先消费批量预提交结果 ⇒ 0 额外网络、不留脏键。
        const dk = `${collection}::${key}`;
        const buffered = self._pushResults[dk];
        if (buffered !== undefined) {
          delete self._pushResults[dk];
          return Promise.resolve(buffered.ok === true);
        }
        self._sessionCallCount += 1;
        return inner.saveDoc<T>(collection, key, data);
      },
    };
    if (typeof inner.ensureSession === 'function') {
      scoped.ensureSession = async (): Promise<UserSession> => {
        if (self._pullActive && self._pullSession) return self._pullSession;
        self._sessionCallCount += 1;
        return inner.ensureSession!();
      };
    }
    if (typeof inner.getServerTime === 'function') {
      scoped.getServerTime = async (): Promise<number | null> => {
        self._sessionCallCount += 1;
        return inner.getServerTime!();
      };
    }
    if (typeof inner.saveDocWithResult === 'function') {
      scoped.saveDocWithResult = async <T>(
        collection: string,
        key: string,
        data: T,
        opts?: SaveDocOptions,
      ): Promise<SaveDocResult<T>> => {
        const dk = `${collection}::${key}`;
        const buffered = self._pushResults[dk];
        if (buffered !== undefined) {
          delete self._pushResults[dk];
          return buffered as SaveDocResult<T>;
        }
        self._sessionCallCount += 1;
        return inner.saveDocWithResult!<T>(collection, key, data, opts);
      };
    }
    if (typeof inner.invoke === 'function') {
      scoped.invoke = async <TReq = unknown, TRes = unknown>(
        action: string,
        payload?: TReq,
      ) => {
        self._sessionCallCount += 1;
        return inner.invoke!<TReq, TRes>(action, payload);
      };
    }
    if (typeof inner.fetchRemoteConfig === 'function') {
      scoped.fetchRemoteConfig = async (): Promise<Readonly<Record<string, unknown>>> => {
        self._sessionCallCount += 1;
        return inner.fetchRemoteConfig!();
      };
    }
    if (typeof inner.fetchAnnouncements === 'function') {
      scoped.fetchAnnouncements = async (): Promise<readonly AnnouncementEntry[]> => {
        self._sessionCallCount += 1;
        return inner.fetchAnnouncements!();
      };
    }
    return scoped;
  }

  /** 从本地持久化缓存恢复 config/announcements + 指纹（JSON 容错不抛错）。 */
  private _restoreLiveOpsCache(): void {
    try {
      const raw = this._storage.get(CLOUD_LIVEOPS_CACHE_KEY);
      if (!raw || typeof raw !== 'string') return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      const rec = parsed as LiveOpsCacheRecord;
      if (rec.config && typeof rec.config === 'object' && !Array.isArray(rec.config)) {
        this._remoteConfig = rec.config;
      }
      if (typeof rec.configHash === 'string') this._configHash = rec.configHash;
      if (Array.isArray(rec.announcements)) {
        this._remoteAnnouncements = normalizeRemoteAnnouncements(rec.announcements);
      }
      if (typeof rec.announcementsHash === 'string') this._announcementsHash = rec.announcementsHash;
    } catch {
      /* 脏缓存 ⇒ 静默保持空态 */
    }
  }

  /** 持久化公共数据缓存（写失败静默，⛔ 不影响玩法）。 */
  private _persistLiveOpsCache(): void {
    try {
      const rec: LiveOpsCacheRecord = {
        config: this._remoteConfig,
        configHash: this._configHash,
        announcements: this._remoteAnnouncements,
        announcementsHash: this._announcementsHash,
      };
      this._storage.set(CLOUD_LIVEOPS_CACHE_KEY, JSON.stringify(rec));
    } catch {
      /* 静默 */
    }
  }

  /** config/公告落定后：刷新策略 + 持久化缓存 + 记录已同步内容指纹。 */
  private _afterLiveOpsSynced(): void {
    this._policy = parseCloudSyncPolicy(this._remoteConfig, this._policyDefaults);
    this._persistLiveOpsCache();
    this._recordSyncedHashes();
  }

  /**
   * 记录“远端已确认内容”的指纹：仅当该侧不脏（本地 == 远端）时记录，
   * 脏侧（本地领先 / 上个会话遗留未传）清空指纹 ⇒ 后续 flush 必上传。
   */
  private _recordSyncedHashes(): void {
    this._lastSyncedHash.progress = this.progressStore.isDirty
      ? undefined
      : stableContentHash(this._progressSave.data);
    this._lastSyncedHash.meta = this.metaStore.isDirty
      ? undefined
      : stableContentHash(this._metaSaveRef.data);
  }
  // #endregion

  // #region sync-reset-api 启动同步与重置接口
  /** Ensure session/clock calibration and pull+merge both saves cleanly（聚合主路径 + 兼容回退）。 */
  async syncOnBoot(): Promise<void> {
    if (this._bootInFlight !== null) return this._bootInFlight;
    const task = this._doSyncOnBoot().finally(() => {
      this._bootInFlight = null;
    });
    this._bootInFlight = task;
    return task;
  }

  private async _doSyncOnBoot(): Promise<void> {
    if (typeof this._cloudRaw.invoke === 'function' && this._cloudRaw.isAvailable()) {
      let res: { ok: boolean; data?: BootSyncResponseWire; code?: string } | null = null;
      this._sessionCallCount += 1;
      try {
        res = await this._cloudRaw.invoke<
          { docs: { collection: string; key: string }[]; configHash?: string; announcementsHash?: string },
          BootSyncResponseWire
        >('boot.sync', {
          docs: [
            { collection: PROGRESS_COLLECTION, key: PROGRESS_DOC_KEY },
            { collection: META_COLLECTION, key: META_DOC_KEY },
          ],
          ...(this._configHash ? { configHash: this._configHash } : {}),
          ...(this._announcementsHash ? { announcementsHash: this._announcementsHash } : {}),
        });
      } catch {
        // 网络失败/抛错 ⇒ 静默保留本地存档与本地缓存，永不阻塞开局。
        return;
      }
      if (res && res.ok && res.data && typeof res.data === 'object') {
        // 响应形状校验：缺 `session.uid` / `docs` ⇒ 视为“网关不支持聚合”，回退旧接口
        //（防退化响应静默吞掉公告/开关腿）。
        const d = res.data;
        const usable =
          Boolean(d.session) &&
          typeof (d.session as { uid?: unknown }).uid === 'string' &&
          d.docs !== undefined &&
          typeof d.docs === 'object';
        if (usable) {
          await this._applyBootSync(d);
          return;
        }
        await this._legacySyncOnBoot();
        return;
      }
      // 老网关 `UNKNOWN_ACTION` ⇒ 回退旧 5 次接口；其余错误码 ⇒ 静默保本地。
      if (!res || res.code !== 'UNKNOWN_ACTION') return;
    }
    await this._legacySyncOnBoot();
  }

  /** 聚合响应装入一次性预取缓冲 ⇒ `ensureSession`/`pullAndMerge` 全命中内存（0 额外网络）。 */
  private async _applyBootSync(data: BootSyncResponseWire): Promise<void> {
    const s = data.session;
    if (
      s &&
      typeof s.uid === 'string' &&
      s.uid &&
      typeof s.serverTimeMs === 'number' &&
      Number.isFinite(s.serverTimeMs)
    ) {
      this._pullSession = {
        uid: s.uid,
        channel: (typeof s.channel === 'string' ? s.channel : 'unknown') as UserSession['channel'],
        ...(typeof s.token === 'string' ? { token: s.token } : {}),
        serverTimeMs: s.serverTimeMs,
        isGuest: Boolean(s.isGuest),
      };
    } else {
      this._pullSession = null;
    }
    this._pullDocs = data.docs && typeof data.docs === 'object' ? data.docs : {};
    this._pullActive = true;
    try {
      await this.sessions.ensureSession();
      await Promise.all([this.progressStore.pullAndMerge(), this.metaStore.pullAndMerge()]);
    } finally {
      this._pullActive = false;
      this._pullSession = null;
      this._pullDocs = null;
    }

    // config：`notModified` ⇒ 沿用本地缓存值；否则采纳新值并回调宿主。
    if (data.configNotModified !== true) {
      const cfg = data.config;
      if (cfg && typeof cfg === 'object' && !Array.isArray(cfg)) {
        this._remoteConfig = cfg as Readonly<Record<string, unknown>>;
      }
    }
    if (typeof data.configHash === 'string' && data.configHash) {
      this._configHash = data.configHash;
    }
    this._opts.onRemoteConfigUpdated?.(this._remoteConfig);

    // announcements 同口径（脏数据过滤 + 保序）。
    if (data.announcementsNotModified !== true && Array.isArray(data.announcements)) {
      this._remoteAnnouncements = normalizeRemoteAnnouncements(data.announcements);
    }
    if (typeof data.announcementsHash === 'string' && data.announcementsHash) {
      this._announcementsHash = data.announcementsHash;
    }
    this._opts.onAnnouncementsUpdated?.(this._remoteAnnouncements);

    this._afterLiveOpsSynced();
  }

  /** 旧 5 次接口路径（老网关 / 无 `invoke` 能力 ⇒ 零中断兼容）。 */
  private async _legacySyncOnBoot(): Promise<void> {
    await this.sessions.ensureSession();
    await Promise.all([
      this.progressStore.pullAndMerge(),
      this.metaStore.pullAndMerge(),
      this._fetchAnnouncementsSafe(),
      this._fetchRemoteConfigSafe(),
    ]);
    this._afterLiveOpsSynced();
  }

  /** 公告腿独立 try/catch：脏数据过滤、拉取失败静默，⛔ 绝不阻断存档同步（TODO-CLD-04）。 */
  private async _fetchAnnouncementsSafe(): Promise<void> {
    try {
      const raw = await this._cloud.fetchAnnouncements?.();
      if (!raw) return;
      const list = normalizeRemoteAnnouncements(raw);
      this._remoteAnnouncements = list;
      this._announcementsHash = stableContentHash(list);
      this._opts.onAnnouncementsUpdated?.(list);
    } catch {
      /* 断网 / 云函数未部署 ⇒ 静默回退本地表 */
    }
  }

  /** 远端开关腿同口径（TODO-CLD-05）。 */
  private async _fetchRemoteConfigSafe(): Promise<void> {
    try {
      const cfg = await this._cloud.fetchRemoteConfig?.();
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return;
      this._remoteConfig = cfg;
      this._configHash = stableContentHash(cfg);
      this._opts.onRemoteConfigUpdated?.(cfg);
    } catch {
      /* 静默回退空配置 */
    }
  }

  markProgressDirty(): void {
    this.progressStore.markDirty();
    this._debounceRemainingMs = this._policy.debounceMs;
  }

  markMetaDirty(): void {
    this.metaStore.markDirty();
    this._debounceRemainingMs = this._policy.debounceMs;
  }

  /**
   * 控制器级防抖（热路径零分配）：仅当可写、至少一侧脏、无在途 flush 且预算未耗尽时
   * 递减计时；满足 `debounceMs` + `minSyncIntervalMs` 后触发单次 `flushNow()`。
   * ⛔ 不驱动双 `SyncedSaveStore.tick()`（避免拆散成 2 次独立 `doc.save`）。
   */
  tick(dtMs: number): void {
    if (this._policy.mode !== 'full') return;
    if (this._flushInFlight !== null) return;
    if (!this.progressStore.isDirty && !this.metaStore.isDirty) return;
    if (this._sessionCallCount >= this._policy.maxCallsPerSession) {
      // `[T-Fix-01]` 防抖达上限同样上报护栏（`_quotaGuardFired` 布尔短路，仅首触发回调，后续帧零分配）。
      this._fireQuotaGuard();
      return;
    }
    if (!Number.isFinite(dtMs) || dtMs <= 0) return;

    if (this._backoffRemainingMs > 0) {
      this._backoffRemainingMs = Math.max(0, this._backoffRemainingMs - dtMs);
      return;
    }
    if (this._debounceRemainingMs > 0) {
      this._debounceRemainingMs = Math.max(0, this._debounceRemainingMs - dtMs);
      return;
    }
    if (this._lastSyncAt >= 0 && this._clockRef() - this._lastSyncAt < this._policy.minSyncIntervalMs) {
      return;
    }
    void this.flushNow();
  }

  /**
   * 打包写回：熔断门 ⇒ 预算门 ⇒ 差异哈希跳过 ⇒ 单次 `doc.batchSave`（超时竞速，
   * `finally` 必 `clearTimeout`）⇒ 预提交缓冲喂 `store.flush()` 落账（0 额外网络）；
   * 老网关 `UNKNOWN_ACTION` ⇒ 逐个 `store.flush()` 回退。永不抛错。
   */
  async flushNow(force = false): Promise<boolean> {
    if (this._flushInFlight !== null) return this._flushInFlight;
    const task = this._doFlush(force).finally(() => {
      this._flushInFlight = null;
    });
    this._flushInFlight = task;
    return task;
  }

  /**
   * `[WXG-T-1366]` 方案 B：试走网关 `doc.erase`（env flag 门）。
   * - 成功（含已不存在）⇒ `'erased'`；env flag 未开 / 老网关无此动作 ⇒ `'disabled'`；
   * - 超时 / 传输 / 鉴权 / 服务端异常 ⇒ `'failed'`。
   */
  private async _tryEraseDoc(collection: string, key: string): Promise<'erased' | 'disabled' | 'failed'> {
    this._sessionCallCount += 1;
    let res: { ok: boolean; data?: { erased?: boolean }; code?: string } | null = null;
    try {
      res = await this._invokeWithTimeout(
        () =>
          this._cloudRaw.invoke!<{ collection: string; key: string }, { erased?: boolean }>(
            'doc.erase',
            { collection, key },
          ),
        this._flushTimeoutMs,
      );
    } catch {
      res = null;
    }
    if (!res) return 'failed';
    if (res.ok) return 'erased';
    const code = res.code ?? '';
    if (code === 'FORBIDDEN' || code === 'NOT_CONFIGURED' || code === 'UNKNOWN_ACTION') {
      return 'disabled';
    }
    return 'failed';
  }

  /**
   * `[WXG-T-1365/1366]` 真机清档 debug 腿（仅 `debugAllowed` 宿主调用）：
   * 1. 优先 `doc.erase`（方案 B，网关 env flag `GATEWAY_ALLOW_DOC_ERASE=1` 时开；真·无云档，
   *    不走 saveDoc 故不受方案 C 进度单调守卫限制）；
   * 2. env flag 未开 / 老网关 ⇒ 回退 `doc.batchSave` 写回默认空档（方案 A，带 CAS 期望版本；
   *    生产已开进度守卫时会被 `PROGRESS_REGRESSION` 整批拒绝 ⇒ 返回 `false`）。
   * 云端不可用 / 失败 / 结果缺项 ⇒ 返回 `false`（调用方不得清本地）。
   */
  async debugResetCloudSaves(): Promise<boolean> {
    if (typeof this._cloudRaw.invoke !== 'function' || !this._cloudRaw.isAvailable()) return false;
    const progressErase = await this._tryEraseDoc(PROGRESS_COLLECTION, PROGRESS_DOC_KEY);
    if (progressErase === 'failed') return false;
    if (progressErase === 'erased') {
      const metaErase = await this._tryEraseDoc(META_COLLECTION, META_DOC_KEY);
      return metaErase === 'erased';
    }
    const defaultProgress = normalizeBeadsSave(
      defaultBeadsSave(),
      Math.max(1, this._opts.levelKeys.length),
      this._opts.levelKeys,
    ).save;
    const defaultMeta = normalizeBeadsMeta(defaultBeadsMeta()).meta;
    const items: BatchSaveItemWire[] = [
      {
        collection: PROGRESS_COLLECTION,
        key: PROGRESS_DOC_KEY,
        data: defaultProgress,
        ...(this.progressStore.revision !== undefined
          ? { expectedRevision: this.progressStore.revision }
          : {}),
      },
      {
        collection: META_COLLECTION,
        key: META_DOC_KEY,
        data: defaultMeta,
        ...(this.metaStore.revision !== undefined
          ? { expectedRevision: this.metaStore.revision }
          : {}),
      },
    ];
    this._sessionCallCount += 1;
    let res: { ok: boolean; data?: { results?: unknown }; code?: string } | null = null;
    try {
      res = await this._invokeWithTimeout(
        () =>
          this._cloudRaw.invoke!<{ items: BatchSaveItemWire[] }, { results?: unknown }>(
            'doc.batchSave',
            { items },
          ),
        this._flushTimeoutMs,
      );
    } catch {
      res = null;
    }
    if (!res || !res.ok || !res.data || !Array.isArray(res.data.results)) return false;
    const results = res.data.results as BatchSaveItemResultWire[];
    let progressOk = false;
    let metaOk = false;
    for (let i = 0; i < results.length; i += 1) {
      const r = results[i]!;
      if (r.ok !== true) return false;
      if (r.collection === PROGRESS_COLLECTION && r.key === PROGRESS_DOC_KEY) progressOk = true;
      if (r.collection === META_COLLECTION && r.key === META_DOC_KEY) metaOk = true;
    }
    return progressOk && metaOk;
  }
  // #endregion

  // #region flush-circuit-breaker 写回与熔断护栏
  private async _doFlush(force: boolean): Promise<boolean> {
    // `[T-Fix-01]` 先等待在途冷启：切后台抢跑写档不得绕过本次冷启下发的
    // 'readonly'/'disabled' 熔断开关，且拿到最新 revision 避免无谓 CAS 冲突。
    if (this._bootInFlight !== null) {
      try {
        await this._bootInFlight;
      } catch {
        /* 冷启失败静默，走本地脏数据重试路径 */
      }
    }
    // 熔断：'readonly' / 'disabled' ⇒ 拦截写档（dirty 本地保留不丢，0 云调用）。
    if (this._policy.mode !== 'full') return false;
    // 预算护栏：超限拦截非必要写回，每会话至多 1 次回调。
    if (this._sessionCallCount >= this._policy.maxCallsPerSession) {
      this._fireQuotaGuard();
      return false;
    }

    const needProgress = force || this.progressStore.isDirty;
    const needMeta = force || this.metaStore.isDirty;
    if (!needProgress && !needMeta) return true;

    let uploadProgress = needProgress;
    let uploadMeta = needMeta;
    // 写前差异哈希跳过：内容无实质变动 ⇒ 预提交缓冲清脏，0 云调用。
    if (
      uploadProgress &&
      !force &&
      this._lastSyncedHash.progress !== undefined &&
      stableContentHash(this._progressSave.data) === this._lastSyncedHash.progress
    ) {
      uploadProgress = false;
      await this._clearDirtyWithoutNetwork(this.progressStore, PROGRESS_COLLECTION, PROGRESS_DOC_KEY);
    }
    if (
      uploadMeta &&
      !force &&
      this._lastSyncedHash.meta !== undefined &&
      stableContentHash(this._metaSaveRef.data) === this._lastSyncedHash.meta
    ) {
      uploadMeta = false;
      await this._clearDirtyWithoutNetwork(this.metaStore, META_COLLECTION, META_DOC_KEY);
    }
    if (!uploadProgress && !uploadMeta) return true;

    const items: BatchSaveItemWire[] = [];
    if (uploadProgress) {
      items.push({
        collection: PROGRESS_COLLECTION,
        key: PROGRESS_DOC_KEY,
        data: this._progressSave.data,
        ...(this.progressStore.revision !== undefined ? { expectedRevision: this.progressStore.revision } : {}),
      });
    }
    if (uploadMeta) {
      items.push({
        collection: META_COLLECTION,
        key: META_DOC_KEY,
        data: this._metaSaveRef.data,
        ...(this.metaStore.revision !== undefined ? { expectedRevision: this.metaStore.revision } : {}),
      });
    }

    if (typeof this._cloudRaw.invoke === 'function' && this._cloudRaw.isAvailable()) {
      this._sessionCallCount += 1;
      let res: { ok: boolean; data?: { results?: unknown }; code?: string } | null = null;
      try {
        res = await this._invokeWithTimeout(
          () => this._cloudRaw.invoke!<{ items: BatchSaveItemWire[] }, { results?: unknown }>(
            'doc.batchSave',
            { items },
          ),
          this._flushTimeoutMs,
        );
      } catch {
        res = null;
      }
      if (res && res.ok && res.data && Array.isArray(res.data.results)) {
        this._lastSyncAt = this._clockRef();
        const results = res.data.results as BatchSaveItemResultWire[];
        // `[T-Fix-03]` 槽位覆盖校验：本次上传的每个槽位必须出现在 results 中，
        // 缺项（含 `results: []` 畸形响应）或任一侧 flush 失败 ⇒ allOk=false。
        const covered: Record<string, boolean> = {};
        let allOk = true;
        for (let i = 0; i < results.length; i += 1) {
          const r = results[i]!;
          const target = this._resolveSlot(r.collection, r.key);
          if (!target) continue;
          const dk = `${String(r.collection)}::${String(r.key)}`;
          covered[dk] = true;
          this._pushResults[dk] = {
            ok: r.ok === true,
            ...(typeof r.revision === 'string' ? { revision: r.revision } : {}),
            ...(typeof r.conflict === 'boolean' ? { conflict: r.conflict } : {}),
            ...(r.serverDoc && typeof r.serverDoc === 'object'
              ? { serverDoc: r.serverDoc as CloudDoc<unknown> }
              : {}),
            ...(typeof r.error === 'string' ? { error: r.error } : {}),
          };
          // store.flush() 消费预提交结果：成功 ⇒ 落 revision/清脏/持久化 __sync；
          // 冲突 ⇒ store 内部 CRDT 合并 + 1 次真实 doc.save 重试（计入预算）。
          // `finally` 兜底清理残留预提交键（flush 抛错/未消费 ⇒ 不留脏键）。
          let ok = false;
          try {
            ok = await target.store.flush(true);
          } finally {
            delete this._pushResults[dk];
          }
          if (ok) {
            target.setSyncedHash(stableContentHash(target.save.data));
          } else {
            allOk = false;
          }
        }
        if (uploadProgress && covered[`${PROGRESS_COLLECTION}::${PROGRESS_DOC_KEY}`] !== true) {
          allOk = false;
        }
        if (uploadMeta && covered[`${META_COLLECTION}::${META_DOC_KEY}`] !== true) {
          allOk = false;
        }
        // 仅全绿才清零退避；部分失败必须启动指数退避，防下帧无退避刷爆配额。
        if (allOk) {
          this._failureCount = 0;
          this._backoffRemainingMs = 0;
        } else {
          this._recordFlushFailure();
        }
        return allOk;
      }
      if (!res || res.code !== 'UNKNOWN_ACTION') {
        // 超时 / 网络失败 / 整批拒写 ⇒ 保留 dirty + 控制器级退避（2s→4s→…→60s）。
        this._recordFlushFailure();
        return false;
      }
      // 老网关 ⇒ 逐个 store.flush() 回退（真实 doc.save，经 scoped 计入预算）。
    }

    const results = await Promise.all([
      uploadProgress ? this.progressStore.flush(true) : Promise.resolve(true),
      uploadMeta ? this.metaStore.flush(true) : Promise.resolve(true),
    ]);
    const ok = results[0] === true && results[1] === true;
    this._lastSyncAt = this._clockRef();
    if (ok) {
      if (uploadProgress) this._lastSyncedHash.progress = stableContentHash(this._progressSave.data);
      if (uploadMeta) this._lastSyncedHash.meta = stableContentHash(this._metaSaveRef.data);
      this._failureCount = 0;
      this._backoffRemainingMs = 0;
    } else {
      this._recordFlushFailure();
    }
    return ok;
  }

  /** 按 `(collection, key)` 解析目标槽位；未知键 ⇒ null（脏结果直接丢弃）。 */
  private _resolveSlot(
    collection: unknown,
    key: unknown,
  ): {
    store: FlushableStore;
    save: { readonly data: unknown };
    setSyncedHash: (h: string) => void;
  } | null {
    if (collection === PROGRESS_COLLECTION && key === PROGRESS_DOC_KEY) {
      return {
        store: this.progressStore,
        save: this._progressSave,
        setSyncedHash: (h: string) => {
          this._lastSyncedHash.progress = h;
        },
      };
    }
    if (collection === META_COLLECTION && key === META_DOC_KEY) {
      return {
        store: this.metaStore,
        save: this._metaSaveRef,
        setSyncedHash: (h: string) => {
          this._lastSyncedHash.meta = h;
        },
      };
    }
    return null;
  }

  /** 差异跳过清脏：预提交缓冲喂 `store.flush(true)` ⇒ 0 云调用持久化 `__sync`。 */
  private async _clearDirtyWithoutNetwork(
    store: FlushableStore,
    collection: string,
    key: string,
  ): Promise<void> {
    const dk = `${collection}::${key}`;
    this._pushResults[dk] = {
      ok: true,
      ...(store.revision !== undefined ? { revision: store.revision } : {}),
    };
    // `[T-Fix-03]` `finally` 兜底：flush 抛错/未消费 ⇒ 不残留脏键。
    try {
      await store.flush(true);
    } finally {
      delete this._pushResults[dk];
    }
  }

  /**
   * 超时竞速：`finally` 必 `clearTimeout`（⛔ 零残留定时器）；超时 ⇒ resolve `null`。
   * `[T-Fix-02]` 原请求挂 `.catch(() => null)` 兜底：弱网超时后底层迟到 reject
   * 已被消费，绝不冒泡 `UnhandledPromiseRejection`。
   */
  private _invokeWithTimeout<T>(fn: () => Promise<T>, ms: number): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms);
    });
    const req = Promise.resolve().then(fn).catch(() => null);
    return Promise.race([req, timeout]).finally(() => {
      if (timer !== null) clearTimeout(timer);
    });
  }

  private _recordFlushFailure(): void {
    this._failureCount += 1;
    const exp = Math.min(this._failureCount - 1, 5);
    this._backoffRemainingMs = Math.min(60_000, 2_000 * Math.pow(2, exp));
  }

  private _fireQuotaGuard(): void {
    if (this._quotaGuardFired) return;
    this._quotaGuardFired = true;
    this._opts.onQuotaGuardTriggered?.({
      sessionCalls: this._sessionCallCount,
      limit: this._policy.maxCallsPerSession,
      mode: this._policy.mode,
    });
  }
}
// #endregion
