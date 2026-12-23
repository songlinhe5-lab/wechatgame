/**
 * `[WXG-T-1404]` Wave F4a：`cloud-sync.ts` 公告裁剪/远端开关纯函数 + 配额策略解析
 * + 网关线形类型（自宿主 `game/cloud-sync.ts` 逐字迁出，零逻辑变化）。
 *
 * 纪律：⛔ 零同级 runtime 互引（本模块不 import `crdt-merge` / `sync-ops`）；
 * ⛔ 不反引宿主 `../cloud-sync.js`。
 */

import { ANNOUNCEMENTS, type AnnouncementEntry } from '../../config/announcements.js';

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

export const PROGRESS_COLLECTION = 'player_progress';
export const PROGRESS_DOC_KEY = 'beads_save';
export const META_COLLECTION = 'player_meta';
export const META_DOC_KEY = 'beads_meta';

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

export interface BootSyncDocWire {
  readonly data?: unknown;
  readonly updatedAt?: number;
  readonly revision?: string;
}

export interface BootSyncResponseWire {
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

export interface BatchSaveItemWire {
  readonly collection: string;
  readonly key: string;
  readonly data: unknown;
  readonly expectedRevision?: string;
}

export interface BatchSaveItemResultWire {
  readonly collection?: unknown;
  readonly key?: unknown;
  readonly ok?: unknown;
  readonly revision?: unknown;
  readonly conflict?: unknown;
  readonly serverDoc?: BootSyncDocWire;
  readonly error?: unknown;
}

export interface LiveOpsCacheRecord {
  readonly config?: Readonly<Record<string, unknown>>;
  readonly configHash?: string;
  readonly announcements?: readonly AnnouncementEntry[];
  readonly announcementsHash?: string;
}
// #endregion
