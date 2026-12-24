/**
 * `[WXG-T-1404]` Wave F4a：云同步会话/网络操作实现（自宿主 `game/cloud-sync.ts`
 * 的 `BeadsCloudSyncController` 迁出，逐段等价，零逻辑变化）。
 * 仅依赖窄接口 {@link CloudSyncOpsHost}（宿主注入状态与 `stableContentHash` /
 * `normalizeRemoteAnnouncements` 函数引用；`mergeBeadsSave`/`mergeBeadsMeta` 由
 * 宿主直连 `./crdt-merge.js` 装配进 store resolver，本模块无调用点）。
 * ⛔ 零同级 runtime 互引（对 `announcements-and-policy` 仅 `import type`）、⛔ 不反引宿主。
 */

import type { CloudDoc, CloudPort, SaveDocOptions, SaveDocResult, SaveManager, SessionService, SyncedSaveStore, UserSession } from '@wxgame/framework';
import { defaultBeadsMeta, normalizeBeadsMeta, type BeadsMeta } from '../meta-save-schema.js';
import { defaultBeadsSave, normalizeBeadsSave, type BeadsSave } from '../save-schema.js';
import type { AnnouncementEntry } from '../../config/announcements.js';
import type { BatchSaveItemResultWire, BatchSaveItemWire, BootSyncDocWire, BootSyncResponseWire, CloudSyncPolicy } from './announcements-and-policy.js';

// #region host-contract 窄接口与会话状态面
/** `SyncedSaveStore` 在操作侧消费的最小面（避免泛型不变式摩擦）。 */
interface FlushableStore {
  readonly revision: string | undefined;
  flush(force?: boolean): Promise<boolean>;
}

/** 宿主持有的可变同步会话状态（控制器以对象暴露，操作侧读写）。 */
export interface CloudSyncState {
  sessionCallCount: number;
  pullActive: boolean;
  pullSession: UserSession | null;
  pullDocs: Readonly<Record<string, BootSyncDocWire | null>> | null;
  pushResults: Record<string, SaveDocResult<unknown>>;
  remoteConfig: Readonly<Record<string, unknown>>;
  remoteAnnouncements: readonly AnnouncementEntry[];
  configHash: string;
  announcementsHash: string;
  lastSyncAt: number;
  lastSyncedHash: { progress?: string; meta?: string };
}

/** 宿主注入的窄接口：静态引用 + 可变状态 + 回调腿（宿主类 `implements` 之）。 */
export interface CloudSyncOpsHost {
  readonly state: CloudSyncState;
  readonly cloudRaw: CloudPort;
  readonly sessions: SessionService;
  readonly progressStore: SyncedSaveStore<BeadsSave>;
  readonly metaStore: SyncedSaveStore<BeadsMeta>;
  readonly progressSave: SaveManager<BeadsSave>;
  readonly metaSave: SaveManager<BeadsMeta>;
  readonly clockRef: () => number;
  readonly flushTimeoutMs: number;
  readonly levelKeys: readonly string[];
  readonly policy: CloudSyncPolicy;
  readonly bootInFlight: Promise<void> | null;
  readonly onRemoteConfigUpdated?: (cfg: Readonly<Record<string, unknown>>) => void;
  readonly onAnnouncementsUpdated?: (list: readonly AnnouncementEntry[]) => void;
  readonly progressCollection: string;
  readonly progressDocKey: string;
  readonly metaCollection: string;
  readonly metaDocKey: string;
  readonly stableHash: (value: unknown) => string;
  readonly normalizeAnnouncements: (raw: unknown) => readonly AnnouncementEntry[];
  afterLiveOpsSynced(): void;
  legacySyncOnBoot(): Promise<void>;
  recordFlushFailure(): void;
  resetFlushBackoff(): void;
  fireQuotaGuard(): void;
}
// #endregion

// #region scoped-cloud 作用域装饰器
/**
 * 内部作用域 `CloudPort` 装饰器：预取缓冲命中 ⇒ 内存直返；否则透传真实云并
 * 计入 `state.sessionCallCount`。仅当底层存在对应可选方法时才暴露（保持能力探测语义）。
 */
export function createScopedCloud(host: CloudSyncOpsHost): CloudPort {
  const inner = host.cloudRaw;
  const st = host.state;
  const scoped: CloudPort = {
    isAvailable: () => inner.isAvailable(),
    loadDoc: <T>(collection: string, key: string): Promise<CloudDoc<T> | null> => {
      if (st.pullActive && st.pullDocs) {
        const dk = `${collection}::${key}`;
        if (Object.prototype.hasOwnProperty.call(st.pullDocs, dk)) {
          return Promise.resolve((st.pullDocs[dk] as unknown as CloudDoc<T> | null) ?? null);
        }
      }
      st.sessionCallCount += 1;
      return inner.loadDoc<T>(collection, key);
    },
    saveDoc: <T>(collection: string, key: string, data: T): Promise<boolean> => {
      // `[T-Fix-03]` 无 `saveDocWithResult` 能力的底层 CloudPort：store.flush 回退走
      // saveDoc，同样先消费批量预提交结果 ⇒ 0 额外网络、不留脏键。
      const dk = `${collection}::${key}`;
      const buffered = st.pushResults[dk];
      if (buffered !== undefined) {
        delete st.pushResults[dk];
        return Promise.resolve(buffered.ok === true);
      }
      st.sessionCallCount += 1;
      return inner.saveDoc<T>(collection, key, data);
    },
  };
  if (typeof inner.ensureSession === 'function') {
    scoped.ensureSession = async (): Promise<UserSession> => {
      if (st.pullActive && st.pullSession) return st.pullSession;
      st.sessionCallCount += 1;
      return inner.ensureSession!();
    };
  }
  if (typeof inner.getServerTime === 'function') {
    scoped.getServerTime = async (): Promise<number | null> => {
      st.sessionCallCount += 1;
      return inner.getServerTime!();
    };
  }
  if (typeof inner.saveDocWithResult === 'function') {
    scoped.saveDocWithResult = async <T>(collection: string, key: string, data: T, opts?: SaveDocOptions): Promise<SaveDocResult<T>> => {
      const dk = `${collection}::${key}`;
      const buffered = st.pushResults[dk];
      if (buffered !== undefined) {
        delete st.pushResults[dk];
        return buffered as SaveDocResult<T>;
      }
      st.sessionCallCount += 1;
      return inner.saveDocWithResult!<T>(collection, key, data, opts);
    };
  }
  if (typeof inner.invoke === 'function') {
    scoped.invoke = async <TReq = unknown, TRes = unknown>(action: string, payload?: TReq) => {
      st.sessionCallCount += 1;
      return inner.invoke!<TReq, TRes>(action, payload);
    };
  }
  if (typeof inner.fetchRemoteConfig === 'function') {
    scoped.fetchRemoteConfig = async (): Promise<Readonly<Record<string, unknown>>> => {
      st.sessionCallCount += 1;
      return inner.fetchRemoteConfig!();
    };
  }
  if (typeof inner.fetchAnnouncements === 'function') {
    scoped.fetchAnnouncements = async (): Promise<readonly AnnouncementEntry[]> => {
      st.sessionCallCount += 1;
      return inner.fetchAnnouncements!();
    };
  }
  return scoped;
}
// #endregion

// #region boot-sync 启动同步
export async function doSyncOnBoot(host: CloudSyncOpsHost): Promise<void> {
  const st = host.state;
  if (typeof host.cloudRaw.invoke === 'function' && host.cloudRaw.isAvailable()) {
    let res: { ok: boolean; data?: BootSyncResponseWire; code?: string } | null = null;
    st.sessionCallCount += 1;
    try {
      res = await host.cloudRaw.invoke<
        { docs: { collection: string; key: string }[]; configHash?: string; announcementsHash?: string }, BootSyncResponseWire
      >('boot.sync', {
        docs: [{ collection: host.progressCollection, key: host.progressDocKey }, { collection: host.metaCollection, key: host.metaDocKey }],
        ...(st.configHash ? { configHash: st.configHash } : {}),
        ...(st.announcementsHash ? { announcementsHash: st.announcementsHash } : {}),
      });
    } catch {
      // 网络失败/抛错 ⇒ 静默保留本地存档与本地缓存，永不阻塞开局。
      return;
    }
    if (res && res.ok && res.data && typeof res.data === 'object') {
      // 响应形状校验：缺 `session.uid` / `docs` ⇒ 视为“网关不支持聚合”，回退旧接口
      //（防退化响应静默吞掉公告/开关腿）。
      const d = res.data;
      const usable = Boolean(d.session) && typeof (d.session as { uid?: unknown }).uid === 'string'
        && d.docs !== undefined && typeof d.docs === 'object';
      if (usable) {
        await applyBootSync(host, d);
        return;
      }
      await host.legacySyncOnBoot();
      return;
    }
    // 老网关 `UNKNOWN_ACTION` ⇒ 回退旧 5 次接口；其余错误码 ⇒ 静默保本地。
    if (!res || res.code !== 'UNKNOWN_ACTION') return;
  }
  await host.legacySyncOnBoot();
}

/** 聚合响应装入一次性预取缓冲 ⇒ `ensureSession`/`pullAndMerge` 全命中内存（0 额外网络）。 */
async function applyBootSync(host: CloudSyncOpsHost, data: BootSyncResponseWire): Promise<void> {
  const st = host.state;
  const s = data.session;
  if (s && typeof s.uid === 'string' && s.uid && typeof s.serverTimeMs === 'number' && Number.isFinite(s.serverTimeMs)) {
    st.pullSession = {
      uid: s.uid,
      channel: (typeof s.channel === 'string' ? s.channel : 'unknown') as UserSession['channel'],
      ...(typeof s.token === 'string' ? { token: s.token } : {}),
      serverTimeMs: s.serverTimeMs,
      isGuest: Boolean(s.isGuest),
    };
  } else {
    st.pullSession = null;
  }
  st.pullDocs = data.docs && typeof data.docs === 'object' ? data.docs : {};
  st.pullActive = true;
  try {
    await host.sessions.ensureSession();
    await Promise.all([host.progressStore.pullAndMerge(), host.metaStore.pullAndMerge()]);
  } finally {
    st.pullActive = false;
    st.pullSession = null;
    st.pullDocs = null;
  }
  // config：`notModified` ⇒ 沿用本地缓存值；否则采纳新值并回调宿主。
  if (data.configNotModified !== true) {
    const cfg = data.config;
    if (cfg && typeof cfg === 'object' && !Array.isArray(cfg)) st.remoteConfig = cfg as Readonly<Record<string, unknown>>;
  }
  if (typeof data.configHash === 'string' && data.configHash) st.configHash = data.configHash;
  host.onRemoteConfigUpdated?.(st.remoteConfig);
  // announcements 同口径（脏数据过滤 + 保序）。
  if (data.announcementsNotModified !== true && Array.isArray(data.announcements)) {
    st.remoteAnnouncements = host.normalizeAnnouncements(data.announcements);
  }
  if (typeof data.announcementsHash === 'string' && data.announcementsHash) st.announcementsHash = data.announcementsHash;
  host.onAnnouncementsUpdated?.(st.remoteAnnouncements);
  host.afterLiveOpsSynced();
}
// #endregion

// #region debug-reset 真机清档腿
/**
 * `[WXG-T-1366]` 方案 B：试走网关 `doc.erase`（env flag 门）。
 * 成功（含已不存在）⇒ `'erased'`；env flag 未开 / 老网关无此动作 ⇒ `'disabled'`；
 * 超时 / 传输 / 鉴权 / 服务端异常 ⇒ `'failed'`。
 */
async function tryEraseDoc(host: CloudSyncOpsHost, collection: string, key: string): Promise<'erased' | 'disabled' | 'failed'> {
  host.state.sessionCallCount += 1;
  let res: { ok: boolean; data?: { erased?: boolean }; code?: string } | null = null;
  try {
    res = await invokeWithTimeout(() => host.cloudRaw.invoke!<{ collection: string; key: string }, { erased?: boolean }>('doc.erase', { collection, key }), host.flushTimeoutMs);
  } catch {
    res = null;
  }
  if (!res) return 'failed';
  if (res.ok) return 'erased';
  const code = res.code ?? '';
  if (code === 'FORBIDDEN' || code === 'NOT_CONFIGURED' || code === 'UNKNOWN_ACTION') return 'disabled';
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
export async function debugResetCloudSaves(host: CloudSyncOpsHost): Promise<boolean> {
  if (typeof host.cloudRaw.invoke !== 'function' || !host.cloudRaw.isAvailable()) return false;
  const progressErase = await tryEraseDoc(host, host.progressCollection, host.progressDocKey);
  if (progressErase === 'failed') return false;
  if (progressErase === 'erased') {
    const metaErase = await tryEraseDoc(host, host.metaCollection, host.metaDocKey);
    return metaErase === 'erased';
  }
  const defaultProgress = normalizeBeadsSave(defaultBeadsSave(), Math.max(1, host.levelKeys.length), host.levelKeys).save;
  const defaultMeta = normalizeBeadsMeta(defaultBeadsMeta()).meta;
  const items: BatchSaveItemWire[] = [
    { collection: host.progressCollection, key: host.progressDocKey, data: defaultProgress,
      ...(host.progressStore.revision !== undefined ? { expectedRevision: host.progressStore.revision } : {}) },
    { collection: host.metaCollection, key: host.metaDocKey, data: defaultMeta,
      ...(host.metaStore.revision !== undefined ? { expectedRevision: host.metaStore.revision } : {}) },
  ];
  host.state.sessionCallCount += 1;
  let res: { ok: boolean; data?: { results?: unknown }; code?: string } | null = null;
  try {
    res = await invokeWithTimeout(() => host.cloudRaw.invoke!<{ items: BatchSaveItemWire[] }, { results?: unknown }>('doc.batchSave', { items }), host.flushTimeoutMs);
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
    if (r.collection === host.progressCollection && r.key === host.progressDocKey) progressOk = true;
    if (r.collection === host.metaCollection && r.key === host.metaDocKey) metaOk = true;
  }
  return progressOk && metaOk;
}
/**
 * 玩家「重置游戏」清云腿：先走网关 `doc.reset`（已鉴权用户擦除自己的可擦除集合文档，
 * 不受 `GATEWAY_ALLOW_DOC_ERASE` 门与进度单调守卫限制）；老网关无此动作 ⇒ 回退
 * {@link debugResetCloudSaves} 原清档链（`doc.erase` / 默认空档 batchSave）。
 * 任一失败 ⇒ `false`（调用方不得清本地）。
 */
export async function resetCloudSavesForUser(host: CloudSyncOpsHost): Promise<boolean> {
  if (typeof host.cloudRaw.invoke !== 'function' || !host.cloudRaw.isAvailable()) return false;
  const progressReset = await tryResetDoc(host, host.progressCollection, host.progressDocKey);
  if (progressReset === 'unknown') return debugResetCloudSaves(host);
  if (progressReset !== 'erased') return false;
  const metaReset = await tryResetDoc(host, host.metaCollection, host.metaDocKey);
  return metaReset === 'erased';
}

async function tryResetDoc(host: CloudSyncOpsHost, collection: string, key: string): Promise<'erased' | 'unknown' | 'failed'> {
  host.state.sessionCallCount += 1;
  let res: { ok: boolean; data?: { erased?: boolean }; code?: string } | null = null;
  try {
    res = await invokeWithTimeout(() => host.cloudRaw.invoke!<{ collection: string; key: string }, { erased?: boolean }>('doc.reset', { collection, key }), host.flushTimeoutMs);
  } catch {
    res = null;
  }
  if (!res) return 'failed';
  if (res.ok) return 'erased';
  if (res.code === 'UNKNOWN_ACTION') return 'unknown';
  return 'failed';
}
// #endregion

// #region flush 打包写回与熔断护栏
/**
 * 打包写回：熔断门 ⇒ 预算门 ⇒ 差异哈希跳过 ⇒ 单次 `doc.batchSave`（超时竞速，
 * `finally` 必 `clearTimeout`）⇒ 预提交缓冲喂 `store.flush()` 落账（0 额外网络）；
 * 老网关 `UNKNOWN_ACTION` ⇒ 逐个 `store.flush()` 回退。永不抛错。
 */
export async function doFlush(host: CloudSyncOpsHost, force: boolean): Promise<boolean> {
  const st = host.state;
  // `[T-Fix-01]` 先等待在途冷启：切后台抢跑写档不得绕过本次冷启下发的
  // 'readonly'/'disabled' 熔断开关，且拿到最新 revision 避免无谓 CAS 冲突。
  if (host.bootInFlight !== null) {
    try {
      await host.bootInFlight;
    } catch {
      /* 冷启失败静默，走本地脏数据重试路径 */
    }
  }
  // 熔断：'readonly' / 'disabled' ⇒ 拦截写档（dirty 本地保留不丢，0 云调用）。
  if (host.policy.mode !== 'full') return false;
  // 预算护栏：超限拦截非必要写回，每会话至多 1 次回调。
  if (st.sessionCallCount >= host.policy.maxCallsPerSession) {
    host.fireQuotaGuard();
    return false;
  }
  const needProgress = force || host.progressStore.isDirty;
  const needMeta = force || host.metaStore.isDirty;
  if (!needProgress && !needMeta) return true;

  let uploadProgress = needProgress;
  let uploadMeta = needMeta;
  // 写前差异哈希跳过：内容无实质变动 ⇒ 预提交缓冲清脏，0 云调用。
  if (uploadProgress && !force && st.lastSyncedHash.progress !== undefined
    && host.stableHash(host.progressSave.data) === st.lastSyncedHash.progress) {
    uploadProgress = false;
    await clearDirtyWithoutNetwork(host, host.progressStore, host.progressCollection, host.progressDocKey);
  }
  if (uploadMeta && !force && st.lastSyncedHash.meta !== undefined
    && host.stableHash(host.metaSave.data) === st.lastSyncedHash.meta) {
    uploadMeta = false;
    await clearDirtyWithoutNetwork(host, host.metaStore, host.metaCollection, host.metaDocKey);
  }
  if (!uploadProgress && !uploadMeta) return true;

  const items: BatchSaveItemWire[] = [];
  if (uploadProgress) {
    items.push({ collection: host.progressCollection, key: host.progressDocKey, data: host.progressSave.data,
      ...(host.progressStore.revision !== undefined ? { expectedRevision: host.progressStore.revision } : {}) });
  }
  if (uploadMeta) {
    items.push({ collection: host.metaCollection, key: host.metaDocKey, data: host.metaSave.data,
      ...(host.metaStore.revision !== undefined ? { expectedRevision: host.metaStore.revision } : {}) });
  }

  if (typeof host.cloudRaw.invoke === 'function' && host.cloudRaw.isAvailable()) {
    st.sessionCallCount += 1;
    let res: { ok: boolean; data?: { results?: unknown }; code?: string } | null = null;
    try {
      res = await invokeWithTimeout(() => host.cloudRaw.invoke!<{ items: BatchSaveItemWire[] }, { results?: unknown }>('doc.batchSave', { items }), host.flushTimeoutMs);
    } catch {
      res = null;
    }
    if (res && res.ok && res.data && Array.isArray(res.data.results)) {
      st.lastSyncAt = host.clockRef();
      const results = res.data.results as BatchSaveItemResultWire[];
      // `[T-Fix-03]` 槽位覆盖校验：本次上传的每个槽位必须出现在 results 中，
      // 缺项（含 `results: []` 畸形响应）或任一侧 flush 失败 ⇒ allOk=false。
      const covered: Record<string, boolean> = {};
      let allOk = true;
      for (let i = 0; i < results.length; i += 1) {
        const r = results[i]!;
        const target = resolveSlot(host, r.collection, r.key);
        if (!target) continue;
        const dk = `${String(r.collection)}::${String(r.key)}`;
        covered[dk] = true;
        st.pushResults[dk] = {
          ok: r.ok === true,
          ...(typeof r.revision === 'string' ? { revision: r.revision } : {}),
          ...(typeof r.conflict === 'boolean' ? { conflict: r.conflict } : {}),
          ...(r.serverDoc && typeof r.serverDoc === 'object' ? { serverDoc: r.serverDoc as CloudDoc<unknown> } : {}),
          ...(typeof r.error === 'string' ? { error: r.error } : {}),
        };
        // store.flush() 消费预提交结果：成功 ⇒ 落 revision/清脏/持久化 __sync；
        // 冲突 ⇒ store 内部 CRDT 合并 + 1 次真实 doc.save 重试（计入预算）。
        // `finally` 兜底清理残留预提交键（flush 抛错/未消费 ⇒ 不留脏键）。
        let ok = false;
        try {
          ok = await target.store.flush(true);
        } finally {
          delete st.pushResults[dk];
        }
        if (ok) {
          target.setSyncedHash(host.stableHash(target.save.data));
        } else {
          allOk = false;
        }
      }
      if (uploadProgress && covered[`${host.progressCollection}::${host.progressDocKey}`] !== true) allOk = false;
      if (uploadMeta && covered[`${host.metaCollection}::${host.metaDocKey}`] !== true) allOk = false;
      // 仅全绿才清零退避；部分失败必须启动指数退避，防下帧无退避刷爆配额。
      if (allOk) {
        host.resetFlushBackoff();
      } else {
        host.recordFlushFailure();
      }
      return allOk;
    }
    if (!res || res.code !== 'UNKNOWN_ACTION') {
      // 超时 / 网络失败 / 整批拒写 ⇒ 保留 dirty + 控制器级退避（2s→4s→…→60s）。
      host.recordFlushFailure();
      return false;
    }
    // 老网关 ⇒ 逐个 store.flush() 回退（真实 doc.save，经 scoped 计入预算）。
  }

  const results = await Promise.all([
    uploadProgress ? host.progressStore.flush(true) : Promise.resolve(true),
    uploadMeta ? host.metaStore.flush(true) : Promise.resolve(true),
  ]);
  const ok = results[0] === true && results[1] === true;
  st.lastSyncAt = host.clockRef();
  if (ok) {
    if (uploadProgress) st.lastSyncedHash.progress = host.stableHash(host.progressSave.data);
    if (uploadMeta) st.lastSyncedHash.meta = host.stableHash(host.metaSave.data);
    host.resetFlushBackoff();
  } else {
    host.recordFlushFailure();
  }
  return ok;
}

/** 按 `(collection, key)` 解析目标槽位；未知键 ⇒ null（脏结果直接丢弃）。 */
function resolveSlot(
  host: CloudSyncOpsHost,
  collection: unknown,
  key: unknown,
): { store: FlushableStore; save: { readonly data: unknown }; setSyncedHash: (h: string) => void } | null {
  if (collection === host.progressCollection && key === host.progressDocKey) {
    return { store: host.progressStore, save: host.progressSave, setSyncedHash: (h: string) => { host.state.lastSyncedHash.progress = h; } };
  }
  if (collection === host.metaCollection && key === host.metaDocKey) {
    return { store: host.metaStore, save: host.metaSave, setSyncedHash: (h: string) => { host.state.lastSyncedHash.meta = h; } };
  }
  return null;
}

/** 差异跳过清脏：预提交缓冲喂 `store.flush(true)` ⇒ 0 云调用持久化 `__sync`。 */
async function clearDirtyWithoutNetwork(host: CloudSyncOpsHost, store: FlushableStore, collection: string, key: string): Promise<void> {
  const dk = `${collection}::${key}`;
  host.state.pushResults[dk] = { ok: true, ...(store.revision !== undefined ? { revision: store.revision } : {}) };
  // `[T-Fix-03]` `finally` 兜底：flush 抛错/未消费 ⇒ 不残留脏键。
  try {
    await store.flush(true);
  } finally {
    delete host.state.pushResults[dk];
  }
}

/**
 * 超时竞速：`finally` 必 `clearTimeout`（⛔ 零残留定时器）；超时 ⇒ resolve `null`。
 * `[T-Fix-02]` 原请求挂 `.catch(() => null)` 兜底：弱网超时后底层迟到 reject
 * 已被消费，绝不冒泡 `UnhandledPromiseRejection`。
 */
function invokeWithTimeout<T>(fn: () => Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  const req = Promise.resolve().then(fn).catch(() => null);
  return Promise.race([req, timeout]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}
// #endregion
