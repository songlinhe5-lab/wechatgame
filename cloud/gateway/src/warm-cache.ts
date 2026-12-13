/**
 * `[WXG-T-1267]` WCA-06：云网关热容器 TTL 缓存 + 确定性内容指纹（纯 Node、零外部依赖）。
 *
 * - `stableJsonHash`：递归键排序后做 FNV-1a 32-bit 十六进制摘要——相同语义不同键序
 *   产出完全相同哈希；`undefined` / 循环引用不抛错（循环段以 `"[Circular]"` 占位）。
 * - `GatewayWarmCache`：容器级单例热缓存（默认 TTL 120s、上限 64 条），同 key 在途
 *   loader 共享同一 Promise（并发去重，防冷启瞬时并发击穿 DB），超限驱逐最旧条目。
 */

export const DEFAULT_WARM_CACHE_TTL_MS = 120_000;
export const DEFAULT_WARM_CACHE_MAX_ENTRIES = 64;

export interface WarmCacheEntry<T = unknown> {
  readonly value: T;
  readonly hash: string;
  readonly fetchedAtMs: number;
}

export interface WarmCacheStats {
  readonly hits: number;
  readonly misses: number;
  readonly size: number;
}

/** FNV-1a 32-bit（offset basis 2166136261、prime 16777619），输出 8 位小写十六进制。 */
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
  if (value === null) return 'null';
  if (value === undefined) return 'null';
  const type = typeof value;
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'number') {
    return Number.isFinite(value as number) ? String(value) : 'null';
  }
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

/** 确定性内容指纹：对 `stableStringify` 结果做 FNV-1a 32-bit 摘要。 */
export function stableJsonHash(value: unknown): string {
  return fnv1a32Hex(stableStringify(value, []));
}

export class GatewayWarmCache {
  private readonly _ttlMs: number;
  private readonly _maxEntries: number;
  private readonly _entries = new Map<string, WarmCacheEntry<unknown>>();
  private readonly _inFlight = new Map<string, Promise<WarmCacheEntry<unknown>>>();
  private _hits = 0;
  private _misses = 0;

  constructor(options?: { readonly ttlMs?: number; readonly maxEntries?: number }) {
    const ttl = options?.ttlMs;
    this._ttlMs = typeof ttl === 'number' && Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_WARM_CACHE_TTL_MS;
    const max = options?.maxEntries;
    this._maxEntries =
      typeof max === 'number' && Number.isFinite(max) && max >= 1 ? Math.floor(max) : DEFAULT_WARM_CACHE_MAX_ENTRIES;
  }

  /**
   * 命中且未过期 ⇒ 直接返回缓存（`hits += 1`，不调 loader）；过期/未命中 ⇒ 调 loader
   * 后写入（`misses += 1`）。同 key 在途 loader 共享同一 Promise（并发去重，计入 hits）。
   */
  getOrLoad<T>(key: string, nowMs: number, loader: () => Promise<T>): Promise<WarmCacheEntry<T>> {
    const hit = this._entries.get(key);
    if (hit && nowMs - hit.fetchedAtMs < this._ttlMs) {
      this._hits += 1;
      return Promise.resolve(hit as WarmCacheEntry<T>);
    }
    const pending = this._inFlight.get(key);
    if (pending) {
      this._hits += 1;
      return pending as Promise<WarmCacheEntry<T>>;
    }

    this._misses += 1;
    const task = loader().then(
      (value: T): WarmCacheEntry<T> => {
        const entry: WarmCacheEntry<T> = {
          value,
          hash: stableJsonHash(value),
          fetchedAtMs: nowMs,
        };
        // invalidate(key) 已把本任务从 _inFlight 摘除 ⇒ 过期任务的结果不再回写缓存。
        if (this._inFlight.get(key) === task) {
          this._inFlight.delete(key);
          this._entries.delete(key);
          this._entries.set(key, entry);
          this._evictOverflow();
        }
        return entry;
      },
      (err: unknown): never => {
        if (this._inFlight.get(key) === task) {
          this._inFlight.delete(key);
        }
        throw err;
      },
    );
    this._inFlight.set(key, task as Promise<WarmCacheEntry<unknown>>);
    return task;
  }

  /** 失效单键或整容器（在途任务结果同步作废，不再回写）。 */
  invalidate(key?: string): void {
    if (key === undefined) {
      this._entries.clear();
      this._inFlight.clear();
      return;
    }
    this._entries.delete(key);
    this._inFlight.delete(key);
  }

  get stats(): WarmCacheStats {
    return { hits: this._hits, misses: this._misses, size: this._entries.size };
  }

  /** 超出 `maxEntries` ⇒ 按插入序驱逐最旧条目（Map 保序，首个 key 即最旧）。 */
  private _evictOverflow(): void {
    while (this._entries.size > this._maxEntries) {
      const oldest = this._entries.keys().next();
      if (oldest.done === true) break;
      this._entries.delete(oldest.value);
    }
  }
}
