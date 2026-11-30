/**
 * Batched telemetry pipeline with deterministic sampling, error deduplication,
 * sensitive-field redaction, bounded queue, and offline Storage retry.
 */

import type { Rng } from '../math/rng.js';
import type { Storage } from '../save/storage.js';
import type { DiagnosticEnvelope, TelemetrySink } from './types.js';

const DEFAULT_REDACT_KEYS: readonly string[] = [
  'token',
  'secret',
  'password',
  'openid',
  'sessionkey',
  'authorization',
];

export interface TelemetryPipelineOptions {
  readonly sinks?: readonly TelemetrySink[];
  readonly batchSize?: number;
  readonly flushIntervalMs?: number;
  readonly maxQueueSize?: number;
  readonly sampleRate?: number;
  readonly dedupeWindowMs?: number;
  readonly storage?: Storage;
  readonly storageKey?: string;
  readonly maxPersistedRecords?: number;
  readonly redactKeys?: readonly string[];
  readonly clock?: () => number;
  readonly rng?: Rng;
}

function redactPayload(
  payload: Readonly<Record<string, unknown>>,
  lowerRedactKeys: ReadonlySet<string>,
  depth = 0,
): Readonly<Record<string, unknown>> {
  if (depth > 3) return payload;
  let mutated = false;
  const out: Record<string, unknown> = {};
  const keys = Object.keys(payload);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i]!;
    const v = payload[k];
    if (lowerRedactKeys.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
      mutated = true;
    } else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      const nested = redactPayload(v as Readonly<Record<string, unknown>>, lowerRedactKeys, depth + 1);
      out[k] = nested;
      if (nested !== v) mutated = true;
    } else {
      out[k] = v;
    }
  }
  return mutated ? out : payload;
}

export class TelemetryPipeline {
  private readonly _sinks: TelemetrySink[] = [];
  private readonly _queue: DiagnosticEnvelope[] = [];
  private readonly _batchSize: number;
  private readonly _flushIntervalMs: number;
  private readonly _maxQueueSize: number;
  private readonly _sampleRate: number;
  private readonly _dedupeWindowMs: number;
  private readonly _storage?: Storage;
  private readonly _storageKey: string;
  private readonly _maxPersistedRecords: number;
  private readonly _redactKeys: ReadonlySet<string>;
  private readonly _rng?: Rng;
  private readonly _lastErrors = new Map<string, number>();

  private _elapsedMs = 0;
  private _droppedCount = 0;
  private _flushing = false;
  private _disposed = false;

  constructor(options: TelemetryPipelineOptions = {}) {
    if (options.sinks) {
      for (let i = 0; i < options.sinks.length; i += 1) {
        this._sinks.push(options.sinks[i]!);
      }
    }
    this._batchSize = Math.max(1, options.batchSize ?? 20);
    this._flushIntervalMs = Math.max(0, options.flushIntervalMs ?? 10000);
    this._maxQueueSize = Math.max(this._batchSize, options.maxQueueSize ?? 200);
    this._sampleRate = Math.max(0, Math.min(1, options.sampleRate ?? 1));
    this._dedupeWindowMs = Math.max(0, options.dedupeWindowMs ?? 2000);
    this._storage = options.storage;
    this._storageKey = options.storageKey ?? 'wxgame.diagnostics.pending';
    this._maxPersistedRecords = Math.max(1, options.maxPersistedRecords ?? 50);
    const redactList = options.redactKeys ?? DEFAULT_REDACT_KEYS;
    const lowered = new Set<string>();
    for (let i = 0; i < redactList.length; i += 1) {
      lowered.add(redactList[i]!.toLowerCase());
    }
    this._redactKeys = lowered;
    this._rng = options.rng;
  }

  get pendingCount(): number {
    return this._queue.length;
  }

  get droppedCount(): number {
    return this._droppedCount;
  }

  addSink(sink: TelemetrySink): void {
    for (let i = 0; i < this._sinks.length; i += 1) {
      if (this._sinks[i]!.id === sink.id) {
        this._sinks[i] = sink;
        return;
      }
    }
    this._sinks.push(sink);
  }

  enqueue(record: DiagnosticEnvelope): boolean {
    if (this._disposed) return false;

    if (record.kind === 'error' && this._dedupeWindowMs > 0) {
      const errKey = `${record.name}|${String(record.payload.message ?? '')}`;
      const lastTs = this._lastErrors.get(errKey);
      if (lastTs !== undefined && record.ts - lastTs < this._dedupeWindowMs) {
        return false;
      }
      this._lastErrors.set(errKey, record.ts);
      if (this._lastErrors.size > 64) {
        this._pruneOldErrorKeys(record.ts);
      }
    }

    if (
      this._sampleRate < 1 &&
      record.kind !== 'error' &&
      record.kind !== 'lifecycle'
    ) {
      const sample = this._rng ? this._rng.next() : (record.seq % 100) / 100;
      if (sample >= this._sampleRate) return false;
    }

    const sanitizedPayload = redactPayload(record.payload, this._redactKeys);
    const sanitized: DiagnosticEnvelope =
      sanitizedPayload === record.payload ? record : { ...record, payload: sanitizedPayload };

    if (this._queue.length >= this._maxQueueSize) {
      this._queue.shift();
      this._droppedCount += 1;
    }
    this._queue.push(sanitized);

    if (this._queue.length >= this._batchSize && this._sinks.length > 0) {
      void this.flush();
    }
    return true;
  }

  tick(dtMs: number): void {
    if (this._disposed || this._flushIntervalMs <= 0 || this._queue.length === 0) return;
    this._elapsedMs += dtMs;
    if (this._elapsedMs >= this._flushIntervalMs) {
      this._elapsedMs = 0;
      void this.flush();
    }
  }

  restorePending(): number {
    if (!this._storage) return 0;
    try {
      const raw = this._storage.get(this._storageKey);
      if (!raw) return 0;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return 0;
      let restored = 0;
      for (let i = parsed.length - 1; i >= 0; i -= 1) {
        const item = parsed[i] as DiagnosticEnvelope | undefined;
        if (!item || typeof item.name !== 'string' || typeof item.kind !== 'string') continue;
        if (this._queue.length >= this._maxQueueSize) break;
        this._queue.unshift(item);
        restored += 1;
      }
      this._storage.remove(this._storageKey);
      return restored;
    } catch {
      return 0;
    }
  }

  async flush(): Promise<void> {
    if (this._flushing || this._queue.length === 0 || this._sinks.length === 0) return;
    this._flushing = true;
    this._elapsedMs = 0;

    const batch = this._queue.splice(0, this._queue.length);
    let anyFailed = false;

    for (let i = 0; i < this._sinks.length; i += 1) {
      const sink = this._sinks[i]!;
      try {
        await sink.write(batch);
        await sink.flush?.();
      } catch {
        anyFailed = true;
      }
    }

    if (anyFailed) {
      this._persistFailedBatch(batch);
    }
    this._flushing = false;
  }

  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    if (this._queue.length > 0 && this._sinks.length > 0) {
      void this.flush();
    }
    for (let i = 0; i < this._sinks.length; i += 1) {
      try {
        this._sinks[i]!.dispose?.();
      } catch {
        /* swallow sink teardown errors */
      }
    }
  }

  private _persistFailedBatch(batch: DiagnosticEnvelope[]): void {
    if (!this._storage) return;
    try {
      const existingRaw = this._storage.get(this._storageKey);
      const existing = existingRaw ? (JSON.parse(existingRaw) as unknown) : [];
      const merged: DiagnosticEnvelope[] = Array.isArray(existing) ? existing.slice() : [];
      for (let i = 0; i < batch.length; i += 1) {
        merged.push(batch[i]!);
      }
      const trimmed =
        merged.length > this._maxPersistedRecords
          ? merged.slice(merged.length - this._maxPersistedRecords)
          : merged;
      this._storage.set(this._storageKey, JSON.stringify(trimmed));
    } catch {
      /* storage quota exhausted or non-serializable payload */
    }
  }

  private _pruneOldErrorKeys(now: number): void {
    const keys = Array.from(this._lastErrors.keys());
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i]!;
      const ts = this._lastErrors.get(k);
      if (ts === undefined || now - ts >= this._dedupeWindowMs) {
        this._lastErrors.delete(k);
      }
    }
  }
}
