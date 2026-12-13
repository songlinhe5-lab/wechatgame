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
  type CloudPort,
  type ConflictMeta,
  type SaveManager,
  type Storage,
  type UserSession,
} from '@wxgame/framework';
import {
  META_SAVE_KEY,
  normalizeBeadsMeta,
  type BeadsMeta,
} from './meta-save-schema.js';
import {
  SAVE_KEY,
  normalizeBeadsSave,
  type BeadsSave,
  type FirstClearRecord,
} from './save-schema.js';
import { ANNOUNCEMENTS, type AnnouncementEntry } from '../config/announcements.js';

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
  };

  return normalizeBeadsMeta(candidate).meta;
}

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
}

export class BeadsCloudSyncController {
  readonly sessions: SessionService;
  readonly progressStore: SyncedSaveStore<BeadsSave>;
  readonly metaStore: SyncedSaveStore<BeadsMeta>;
  private readonly _cloud: CloudPort;
  private readonly _opts: BeadsCloudSyncOptions;
  private _remoteAnnouncements: readonly AnnouncementEntry[] = [];
  private _remoteConfig: Readonly<Record<string, unknown>> = {};

  constructor(options: BeadsCloudSyncOptions) {
    this._cloud = options.cloud;
    this._opts = options;
    this.sessions = new SessionService({
      cloud: options.cloud,
      clock: options.clock,
    });

    this.progressStore = new SyncedSaveStore<BeadsSave>({
      storage: options.storage,
      saveManager: options.progressSave,
      saveKey: options.progressKey ?? SAVE_KEY,
      cloud: options.cloud,
      collection: 'player_progress',
      docKey: 'beads_save',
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
      cloud: options.cloud,
      collection: 'player_meta',
      docKey: 'beads_meta',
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

  /** 最近一次成功拉取的远端开关/配置（未拉到 = `{}`）。 */
  get remoteConfig(): Readonly<Record<string, unknown>> {
    return this._remoteConfig;
  }

  /** Ensure session/clock calibration and pull+merge both saves cleanly. */
  async syncOnBoot(): Promise<void> {
    await this.sessions.ensureSession();
    await Promise.all([
      this.progressStore.pullAndMerge(),
      this.metaStore.pullAndMerge(),
      this._fetchAnnouncementsSafe(),
      this._fetchRemoteConfigSafe(),
    ]);
  }

  /** 公告腿独立 try/catch：脏数据过滤、拉取失败静默，⛔ 绝不阻断存档同步（TODO-CLD-04）。 */
  private async _fetchAnnouncementsSafe(): Promise<void> {
    try {
      const raw = await this._cloud.fetchAnnouncements?.();
      if (!raw) return;
      const list = normalizeRemoteAnnouncements(raw);
      this._remoteAnnouncements = list;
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
      this._opts.onRemoteConfigUpdated?.(cfg);
    } catch {
      /* 静默回退空配置 */
    }
  }

  markProgressDirty(): void {
    this.progressStore.markDirty();
  }

  markMetaDirty(): void {
    this.metaStore.markDirty();
  }

  tick(dtMs: number): void {
    this.progressStore.tick(dtMs);
    this.metaStore.tick(dtMs);
  }

  async flushNow(force = false): Promise<boolean> {
    const results = await Promise.all([
      this.progressStore.flush(force),
      this.metaStore.flush(force),
    ]);
    return results[0] && results[1];
  }
}
