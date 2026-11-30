/**
 * Local-first cloud synchronization wrapper around {@link SaveManager}.
 *
 * Guarantees synchronous offline startup, debounced cloud writes, CAS conflict
 * merging with a single automatic retry, and bounded exponential backoff on error.
 * Engine-free and platform-free (L2).
 */

import type { CloudDoc, CloudPort, SaveDocResult } from '../ports/index.js';
import type { SaveDocument, SaveManager } from '../save/save-manager.js';
import { JsonStorage, type Storage } from '../save/storage.js';

export interface ConflictMeta {
  readonly localUpdatedAt: number;
  readonly remoteUpdatedAt: number;
}

export type ConflictResolver<T> = (
  local: Readonly<T>,
  remote: Readonly<T>,
  meta: ConflictMeta,
) => T;

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

export interface SyncedSaveStoreOptions<T extends SaveDocument> {
  readonly storage: Storage;
  readonly saveManager: SaveManager<T>;
  readonly saveKey: string;
  readonly cloud: CloudPort;
  readonly collection: string;
  readonly docKey: string;
  readonly resolver: ConflictResolver<T>;
  readonly onRemoteApplied?: (merged: T) => void;
  readonly onSyncError?: (error: string) => void;
  readonly clock?: () => number;
  readonly debounceMs?: number;
  readonly minSyncIntervalMs?: number;
  readonly maxBackoffMs?: number;
  readonly metaKey?: string;
}

export interface PullMergeResult<T> {
  readonly status: 'offline' | 'remote-missing' | 'merged' | 'error';
  readonly changed: boolean;
  readonly data: Readonly<T>;
  readonly error?: string;
}

interface SyncMetaRecord {
  revision?: string;
  dirty?: boolean;
  localUpdatedAt?: number;
}

const DEFAULT_DEBOUNCE_MS = 10_000;
const DEFAULT_MIN_INTERVAL_MS = 5_000;
const DEFAULT_MAX_BACKOFF_MS = 60_000;

/** Key-order-independent structural equality for JSON-like save documents. */
function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;

  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (Array.isArray(b)) return false;

  const recA = a as Record<string, unknown>;
  const recB = b as Record<string, unknown>;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);

  let countA = 0;
  for (let i = 0; i < keysA.length; i += 1) {
    const k = keysA[i]!;
    const valA = recA[k];
    if (valA === undefined) continue;
    countA += 1;
    if (!deepEqual(valA, recB[k])) return false;
  }

  let countB = 0;
  for (let i = 0; i < keysB.length; i += 1) {
    if (recB[keysB[i]!] !== undefined) countB += 1;
  }

  return countA === countB;
}

export class SyncedSaveStore<T extends SaveDocument> {
  private readonly _json: JsonStorage;
  private readonly _saveManager: SaveManager<T>;
  private readonly _cloud: CloudPort;
  private readonly _collection: string;
  private readonly _docKey: string;
  private readonly _resolver: ConflictResolver<T>;
  private readonly _onRemoteApplied?: (merged: T) => void;
  private readonly _onSyncError?: (error: string) => void;
  private readonly _clock: () => number;
  private readonly _debounceMs: number;
  private readonly _minSyncIntervalMs: number;
  private readonly _maxBackoffMs: number;
  private readonly _metaKey: string;

  private _status: SyncStatus = 'idle';
  private _dirty = false;
  private _revision: string | undefined;
  private _localUpdatedAt = 0;
  private _debounceRemainingMs = 0;
  private _backoffRemainingMs = 0;
  private _lastSyncAt = -1;
  private _failureCount = 0;
  private _inFlight: Promise<boolean> | null = null;
  private _pullInFlight: Promise<PullMergeResult<T>> | null = null;

  constructor(options: SyncedSaveStoreOptions<T>) {
    this._json = new JsonStorage(options.storage);
    this._saveManager = options.saveManager;
    this._cloud = options.cloud;
    this._collection = options.collection;
    this._docKey = options.docKey;
    this._resolver = options.resolver;
    this._onRemoteApplied = options.onRemoteApplied;
    this._onSyncError = options.onSyncError;
    this._clock = options.clock ?? (() => Date.now());
    this._debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_DEBOUNCE_MS);
    this._minSyncIntervalMs = Math.max(0, options.minSyncIntervalMs ?? DEFAULT_MIN_INTERVAL_MS);
    this._maxBackoffMs = Math.max(1_000, options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS);
    this._metaKey = options.metaKey ?? `${options.saveKey}.__sync`;

    this._loadMeta();
    if (!this._cloud.isAvailable()) {
      this._status = 'offline';
    }
  }

  get status(): SyncStatus {
    return this._status;
  }

  get isDirty(): boolean {
    return this._dirty;
  }

  get revision(): string | undefined {
    return this._revision;
  }

  get failureCount(): number {
    return this._failureCount;
  }

  /**
   * Mark the local document as changed, schedule a debounced cloud push,
   * and persist the pending dirty marker across app restarts.
   */
  markDirty(): void {
    this._dirty = true;
    this._localUpdatedAt = this._clock();
    this._debounceRemainingMs = this._debounceMs;
    this._saveMeta();
  }

  /** Advance timers; zero allocation on clean frames. */
  tick(dtMs: number): void {
    if (!this._dirty || this._inFlight !== null || !this._cloud.isAvailable()) return;
    if (!Number.isFinite(dtMs) || dtMs <= 0) return;

    if (this._backoffRemainingMs > 0) {
      this._backoffRemainingMs = Math.max(0, this._backoffRemainingMs - dtMs);
    }
    if (this._debounceRemainingMs > 0) {
      this._debounceRemainingMs = Math.max(0, this._debounceRemainingMs - dtMs);
    }

    if (this._backoffRemainingMs > 0 || this._debounceRemainingMs > 0) return;
    if (this._lastSyncAt >= 0 && this._clock() - this._lastSyncAt < this._minSyncIntervalMs) {
      return;
    }

    void this.flush();
  }

  /** Pull the remote document (if any), deterministically merge it locally, and schedule push if ahead. */
  pullAndMerge(): Promise<PullMergeResult<T>> {
    if (this._pullInFlight !== null) return this._pullInFlight;

    const task = this._doPullAndMerge().finally(() => {
      this._pullInFlight = null;
    });
    this._pullInFlight = task;
    return task;
  }

  /** Immediately upload local changes if dirty (or when `force === true`), waiting for any active boot pull. Never throws. */
  flush(force = false): Promise<boolean> {
    if (this._inFlight !== null) return this._inFlight;
    if (this._pullInFlight === null && !this._dirty && !force) {
      return Promise.resolve(true);
    }
    if (!this._cloud.isAvailable()) {
      this._status = 'offline';
      return Promise.resolve(false);
    }

    const task = this._flushAfterPull(force).finally(() => {
      this._inFlight = null;
    });
    this._inFlight = task;
    return task;
  }

  private async _flushAfterPull(force: boolean): Promise<boolean> {
    if (this._pullInFlight !== null) {
      await this._pullInFlight;
    }
    if (!this._dirty && !force) return true;
    return this._doFlush();
  }

  private async _doPullAndMerge(): Promise<PullMergeResult<T>> {
    if (!this._cloud.isAvailable()) {
      this._status = 'offline';
      return {
        status: 'offline',
        changed: false,
        data: this._saveManager.data,
      };
    }

    this._status = 'syncing';
    let remote: CloudDoc<T> | null = null;
    try {
      remote = await this._cloud.loadDoc<T>(this._collection, this._docKey);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this._recordFailure(message);
      return {
        status: 'error',
        changed: false,
        data: this._saveManager.data,
        error: message,
      };
    }

    if (remote === null) {
      this._status = 'idle';
      this._failureCount = 0;
      this._backoffRemainingMs = 0;
      return {
        status: 'remote-missing',
        changed: false,
        data: this._saveManager.data,
      };
    }

    const localBefore = this._saveManager.data;
    const merged = this._applyMerge(localBefore, remote);
    const localChanged = !deepEqual(merged, localBefore);
    const remoteOutdated = !deepEqual(merged, remote.data);

    if (remoteOutdated) {
      this._dirty = true;
      this._debounceRemainingMs = 0;
    } else if (!localChanged) {
      this._dirty = false;
      this._debounceRemainingMs = 0;
    }

    this._status = 'idle';
    this._failureCount = 0;
    this._backoffRemainingMs = 0;
    this._saveMeta();

    return {
      status: 'merged',
      changed: localChanged,
      data: this._saveManager.data,
    };
  }

  private async _doFlush(): Promise<boolean> {
    this._status = 'syncing';
    this._lastSyncAt = this._clock();

    try {
      let res = await this._pushOnce(this._saveManager.data, this._revision);
      if (res.ok) {
        this._markClean(res.revision);
        return true;
      }

      if (res.conflict) {
        const remote =
          res.serverDoc ?? (await this._cloud.loadDoc<T>(this._collection, this._docKey));
        if (remote !== null) {
          const merged = this._applyMerge(this._saveManager.data, remote);
          res = await this._pushOnce(merged, remote.revision);
          if (res.ok) {
            this._markClean(res.revision ?? remote.revision);
            return true;
          }
        }
      }

      this._recordFailure(res.error ?? (res.conflict ? 'revision conflict' : 'cloud save rejected'));
      return false;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this._recordFailure(message);
      return false;
    }
  }

  private async _pushOnce(data: Readonly<T>, expectedRevision?: string): Promise<SaveDocResult<T>> {
    if (typeof this._cloud.saveDocWithResult === 'function') {
      return this._cloud.saveDocWithResult<T>(
        this._collection,
        this._docKey,
        data as T,
        expectedRevision !== undefined ? { expectedRevision } : undefined,
      );
    }
    const ok = await this._cloud.saveDoc<T>(this._collection, this._docKey, data as T);
    return ok ? { ok: true } : { ok: false, error: 'saveDoc returned false' };
  }

  private _applyMerge(local: Readonly<T>, remote: CloudDoc<T>): T {
    const merged = this._resolver(local, remote.data, {
      localUpdatedAt: this._localUpdatedAt,
      remoteUpdatedAt: remote.updatedAt,
    });
    this._saveManager.patch(merged as Partial<T>);
    this._saveManager.save();
    if (remote.revision !== undefined) {
      this._revision = remote.revision;
    }
    this._onRemoteApplied?.(merged);
    return merged;
  }

  private _markClean(nextRevision?: string): void {
    if (nextRevision !== undefined) {
      this._revision = nextRevision;
    }
    this._dirty = false;
    this._debounceRemainingMs = 0;
    this._backoffRemainingMs = 0;
    this._failureCount = 0;
    this._status = 'idle';
    this._saveMeta();
  }

  private _recordFailure(error: string): void {
    this._failureCount += 1;
    const exp = Math.min(this._failureCount - 1, 5);
    this._backoffRemainingMs = Math.min(this._maxBackoffMs, 2_000 * Math.pow(2, exp));
    this._status = 'error';
    this._saveMeta();
    this._onSyncError?.(error);
  }

  private _loadMeta(): void {
    const raw = this._json.getJSON<SyncMetaRecord | null>(this._metaKey, null);
    if (!raw || typeof raw !== 'object') return;
    if (typeof raw.revision === 'string') this._revision = raw.revision;
    if (typeof raw.dirty === 'boolean') this._dirty = raw.dirty;
    if (typeof raw.localUpdatedAt === 'number' && Number.isFinite(raw.localUpdatedAt)) {
      this._localUpdatedAt = raw.localUpdatedAt;
    }
  }

  private _saveMeta(): void {
    const record: SyncMetaRecord = {
      dirty: this._dirty,
      localUpdatedAt: this._localUpdatedAt,
      ...(this._revision !== undefined ? { revision: this._revision } : {}),
    };
    this._json.setJSON(this._metaKey, record);
  }
}
