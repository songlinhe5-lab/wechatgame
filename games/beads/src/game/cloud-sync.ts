/**
 * Beads cloud synchronization & deterministic conflict resolution (ADR-0039 DEC-5).
 *
 * Wraps local-first `player_progress/beads_save` and `player_meta/beads_meta`
 * persistence over `@wxgame/framework`'s `SessionService` + `SyncedSaveStore`,
 * preserving synchronous offline startup and feeding server-calibrated clock offsets.
 *
 * `[WXG-T-1404]` Wave F4a：本宿主仅保留控制器壳体（状态、构造、调度与
 * `CloudSyncOpsHost` 接线），实现按正交域拆至 `./cloud-sync/`：
 * - `announcements-and-policy.ts`：公告裁剪/开关 + 配额策略解析 + wire/cache 类型；
 * - `crdt-merge.ts`：纯无状态 CRDT 合并（`mergeBeadsSave`/`mergeBeadsMeta`）；
 * - `sync-ops.ts`：会话/网络操作（scoped cloud、boot.sync、清档、打包写回）。
 * 全部既有导出经本文件显式重导出，向后兼容 100%。
 */

import {
  SessionService,
  SyncedSaveStore,
  type CloudPort,
  type SaveManager,
  type Storage,
  type UserSession,
} from '@wxgame/framework';
import { META_SAVE_KEY, type BeadsMeta } from './meta-save-schema.js';
import { SAVE_KEY, type BeadsSave } from './save-schema.js';
import type { AnnouncementEntry } from '../config/announcements.js';
import {
  CLOUD_LIVEOPS_CACHE_KEY,
  DEFAULT_CLOUD_FLUSH_TIMEOUT_MS,
  META_COLLECTION,
  META_DOC_KEY,
  PROGRESS_COLLECTION,
  PROGRESS_DOC_KEY,
  normalizeRemoteAnnouncements,
  parseCloudSyncPolicy,
  stableContentHash,
  type CloudSyncMode,
  type CloudSyncPolicy,
  type LiveOpsCacheRecord,
} from './cloud-sync/announcements-and-policy.js';
import { mergeBeadsMeta, mergeBeadsSave } from './cloud-sync/crdt-merge.js';
import {
  createScopedCloud,
  debugResetCloudSaves as runDebugResetCloudSaves,
  doFlush,
  doSyncOnBoot,
  type CloudSyncOpsHost,
  type CloudSyncState,
} from './cloud-sync/sync-ops.js';

// #region re-exports 向后兼容重导出（18 项既有导出，零破坏）
export {
  normalizeRemoteAnnouncements,
  resolveEffectiveAnnouncements,
  ANNOUNCEMENTS_MAX_ITEMS,
  isRemoteAnnouncementsEnabled,
  visibleAnnouncements,
  DEFAULT_CLOUD_DEBOUNCE_MS,
  DEFAULT_CLOUD_MIN_INTERVAL_MS,
  DEFAULT_CLOUD_MAX_CALLS_PER_SESSION,
  DEFAULT_CLOUD_FLUSH_TIMEOUT_MS,
  CLOUD_LIVEOPS_CACHE_KEY,
  stableContentHash,
  parseCloudSyncPolicy,
} from './cloud-sync/announcements-and-policy.js';
export type { CloudSyncMode, CloudSyncPolicy } from './cloud-sync/announcements-and-policy.js';
export { mergeBeadsSave, mergeBeadsMeta } from './cloud-sync/crdt-merge.js';
// #endregion

// #region options-core 控制器选项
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
// #endregion

// #region controller 控制器壳体
/**
 * `[WXG-T-1267]` 省配额云同步控制器：
 * - 冷启动优先 1 次 `boot.sync` 聚合（session + 双文档 + config/公告指纹裁剪），
 *   老网关 `UNKNOWN_ACTION` 无痛回退旧 5 次接口；
 * - 写回经内部作用域 `CloudPort` 装饰器喂给 `SessionService` / `SyncedSaveStore`
 *   （零改动框架），双文档合并 1 次 `doc.batchSave`、写前差异哈希跳过、单侧 CAS
 *   冲突局部 CRDT 合并重传、超时竞速 `finally` 必 `clearTimeout`；
 * - `policy.mode` 远端熔断 + 单会话 `maxCallsPerSession` 预算护栏（单次埋点回调）。
 *
 * `[WXG-T-1404]` 会话/网络操作实现见 `./cloud-sync/sync-ops.ts`，本类以
 * `implements CloudSyncOpsHost` 暴露窄接口（状态经 `state` 对象 + 注入函数引用）。
 */
export class BeadsCloudSyncController implements CloudSyncOpsHost {
  readonly sessions: SessionService;
  readonly progressStore: SyncedSaveStore<BeadsSave>;
  readonly metaStore: SyncedSaveStore<BeadsMeta>;
  readonly cloudRaw: CloudPort;
  readonly clockRef: () => number;
  readonly progressSave: SaveManager<BeadsSave>;
  readonly metaSave: SaveManager<BeadsMeta>;
  readonly levelKeys: readonly string[];
  readonly flushTimeoutMs: number;
  readonly onRemoteConfigUpdated?: (cfg: Readonly<Record<string, unknown>>) => void;
  readonly onAnnouncementsUpdated?: (list: readonly AnnouncementEntry[]) => void;
  readonly progressCollection = PROGRESS_COLLECTION;
  readonly progressDocKey = PROGRESS_DOC_KEY;
  readonly metaCollection = META_COLLECTION;
  readonly metaDocKey = META_DOC_KEY;
  readonly stableHash = stableContentHash;
  readonly normalizeAnnouncements = normalizeRemoteAnnouncements;
  // 可变同步会话状态（sync-ops 读写；`sessionCallCount` 等公开读数走下方 getter）。
  readonly state: CloudSyncState = {
    sessionCallCount: 0,
    pullActive: false,
    pullSession: null,
    pullDocs: null,
    pushResults: {},
    remoteConfig: {},
    remoteAnnouncements: [],
    configHash: '',
    announcementsHash: '',
    lastSyncAt: -1,
    lastSyncedHash: {},
  };
  private readonly _opts: BeadsCloudSyncOptions;
  private readonly _cloud: CloudPort;
  private readonly _storage: Storage;
  private readonly _policyDefaults: Partial<CloudSyncPolicy>;
  private _policy: CloudSyncPolicy;
  private _quotaGuardFired = false;
  private _bootInFlight: Promise<void> | null = null;
  private _flushInFlight: Promise<boolean> | null = null;
  private _debounceRemainingMs = 0;
  private _backoffRemainingMs = 0;
  private _failureCount = 0;

  constructor(options: BeadsCloudSyncOptions) {
    this._opts = options;
    this.cloudRaw = options.cloud;
    this._storage = options.storage;
    this.clockRef = options.clock;
    this.progressSave = options.progressSave;
    this.metaSave = options.metaSave;
    this.levelKeys = options.levelKeys;
    this.onRemoteConfigUpdated = options.onRemoteConfigUpdated;
    this.onAnnouncementsUpdated = options.onAnnouncementsUpdated;
    this.flushTimeoutMs =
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
    this._policy = parseCloudSyncPolicy(this.state.remoteConfig, this._policyDefaults);

    const scoped = createScopedCloud(this);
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
    return this.state.remoteAnnouncements;
  }

  /** 最近一次成功拉取的远端开关/配置（未拉到 = `{}`；含本地缓存恢复值）。 */
  get remoteConfig(): Readonly<Record<string, unknown>> {
    return this.state.remoteConfig;
  }

  /** 当前生效的熔断/预算策略（远端 `cloudSync` ⊕ 宿主 defaults ⊕ 全局默认）。 */
  get policy(): CloudSyncPolicy {
    return this._policy;
  }

  /** 本会话已发起的真实云调用数（预取/预提交缓冲命中不计）。 */
  get sessionCallCount(): number {
    return this.state.sessionCallCount;
  }

  /** 配额护栏是否已触发（每会话至多 1 次回调）。 */
  get quotaGuardHit(): boolean {
    return this._quotaGuardFired;
  }

  /** 在途冷启任务（`CloudSyncOpsHost` 只读面；`doFlush` 等待其落地再判熔断）。 */
  get bootInFlight(): Promise<void> | null {
    return this._bootInFlight;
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
        this.state.remoteConfig = rec.config;
      }
      if (typeof rec.configHash === 'string') this.state.configHash = rec.configHash;
      if (Array.isArray(rec.announcements)) {
        this.state.remoteAnnouncements = normalizeRemoteAnnouncements(rec.announcements);
      }
      if (typeof rec.announcementsHash === 'string') this.state.announcementsHash = rec.announcementsHash;
    } catch {
      /* 脏缓存 ⇒ 静默保持空态 */
    }
  }

  /** 持久化公共数据缓存（写失败静默，⛔ 不影响玩法）。 */
  private _persistLiveOpsCache(): void {
    try {
      const rec: LiveOpsCacheRecord = {
        config: this.state.remoteConfig,
        configHash: this.state.configHash,
        announcements: this.state.remoteAnnouncements,
        announcementsHash: this.state.announcementsHash,
      };
      this._storage.set(CLOUD_LIVEOPS_CACHE_KEY, JSON.stringify(rec));
    } catch {
      /* 静默 */
    }
  }

  /** config/公告落定后：刷新策略 + 持久化缓存 + 记录已同步内容指纹。 */
  afterLiveOpsSynced(): void {
    this._policy = parseCloudSyncPolicy(this.state.remoteConfig, this._policyDefaults);
    this._persistLiveOpsCache();
    this._recordSyncedHashes();
  }

  /**
   * 记录“远端已确认内容”的指纹：仅当该侧不脏（本地 == 远端）时记录，
   * 脏侧（本地领先 / 上个会话遗留未传）清空指纹 ⇒ 后续 flush 必上传。
   */
  private _recordSyncedHashes(): void {
    this.state.lastSyncedHash.progress = this.progressStore.isDirty
      ? undefined
      : stableContentHash(this.progressSave.data);
    this.state.lastSyncedHash.meta = this.metaStore.isDirty
      ? undefined
      : stableContentHash(this.metaSave.data);
  }

  // #region sync-reset-api 启动同步与重置接口
  /** Ensure session/clock calibration and pull+merge both saves cleanly（聚合主路径 + 兼容回退）。 */
  async syncOnBoot(): Promise<void> {
    if (this._bootInFlight !== null) return this._bootInFlight;
    const task = doSyncOnBoot(this).finally(() => {
      this._bootInFlight = null;
    });
    this._bootInFlight = task;
    return task;
  }

  /** 旧 5 次接口路径（老网关 / 无 `invoke` 能力 ⇒ 零中断兼容）。 */
  async legacySyncOnBoot(): Promise<void> {
    await this.sessions.ensureSession();
    await Promise.all([
      this.progressStore.pullAndMerge(),
      this.metaStore.pullAndMerge(),
      this._fetchAnnouncementsSafe(),
      this._fetchRemoteConfigSafe(),
    ]);
    this.afterLiveOpsSynced();
  }

  /** 公告腿独立 try/catch：脏数据过滤、拉取失败静默，⛔ 绝不阻断存档同步（TODO-CLD-04）。 */
  private async _fetchAnnouncementsSafe(): Promise<void> {
    try {
      const raw = await this._cloud.fetchAnnouncements?.();
      if (!raw) return;
      const list = normalizeRemoteAnnouncements(raw);
      this.state.remoteAnnouncements = list;
      this.state.announcementsHash = stableContentHash(list);
      this.onAnnouncementsUpdated?.(list);
    } catch {
      /* 断网 / 云函数未部署 ⇒ 静默回退本地表 */
    }
  }

  /** 远端开关腿同口径（TODO-CLD-05）。 */
  private async _fetchRemoteConfigSafe(): Promise<void> {
    try {
      const cfg = await this._cloud.fetchRemoteConfig?.();
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return;
      this.state.remoteConfig = cfg;
      this.state.configHash = stableContentHash(cfg);
      this.onRemoteConfigUpdated?.(cfg);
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
    if (this.state.sessionCallCount >= this._policy.maxCallsPerSession) {
      // `[T-Fix-01]` 防抖达上限同样上报护栏（`_quotaGuardFired` 布尔短路，仅首触发回调，后续帧零分配）。
      this.fireQuotaGuard();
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
    if (this.state.lastSyncAt >= 0 && this.clockRef() - this.state.lastSyncAt < this._policy.minSyncIntervalMs) {
      return;
    }
    void this.flushNow();
  }

  /**
   * 打包写回（实现见 `./cloud-sync/sync-ops.ts` `doFlush`）：并发锁 + 熔断/预算门 +
   * 单次 `doc.batchSave`。永不抛错。
   */
  async flushNow(force = false): Promise<boolean> {
    if (this._flushInFlight !== null) return this._flushInFlight;
    const task = doFlush(this, force).finally(() => {
      this._flushInFlight = null;
    });
    this._flushInFlight = task;
    return task;
  }

  /**
   * `[WXG-T-1365/1366]` 真机清档 debug 腿（实现见 `./cloud-sync/sync-ops.ts`，
   * 仅 `debugAllowed` 宿主调用）。云端不可用 / 失败 / 结果缺项 ⇒ `false`（调用方不得清本地）。
   */
  async debugResetCloudSaves(): Promise<boolean> {
    return runDebugResetCloudSaves(this);
  }
  // #endregion

  // #region flush-circuit-breaker 退避与护栏记账
  recordFlushFailure(): void {
    this._failureCount += 1;
    const exp = Math.min(this._failureCount - 1, 5);
    this._backoffRemainingMs = Math.min(60_000, 2_000 * Math.pow(2, exp));
  }

  /** 全绿写回后清零失败计数与退避计时（与 `recordFlushFailure` 成对）。 */
  resetFlushBackoff(): void {
    this._failureCount = 0;
    this._backoffRemainingMs = 0;
  }

  fireQuotaGuard(): void {
    if (this._quotaGuardFired) return;
    this._quotaGuardFired = true;
    this._opts.onQuotaGuardTriggered?.({
      sessionCalls: this.state.sessionCallCount,
      limit: this._policy.maxCallsPerSession,
      mode: this._policy.mode,
    });
  }
  // #endregion
}
// #endregion
