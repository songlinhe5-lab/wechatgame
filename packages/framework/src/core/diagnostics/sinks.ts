/**
 * Pluggable telemetry sinks (E2): memory buffer, console, platform native analytics,
 * and batched HTTP POST backend transport.
 */

import type { AnalyticsParams, AnalyticsPort } from '../ports/index.js';
import { RingBuffer } from './ring-buffer.js';
import type { DiagLogLevel, DiagnosticEnvelope, TelemetrySink } from './types.js';

function flattenScalars(
  source: Readonly<Record<string, unknown>>,
  extra?: Readonly<Record<string, string | number | boolean>>,
): AnalyticsParams {
  const out: Record<string, string | number | boolean> = {};
  if (extra) {
    const extraKeys = Object.keys(extra);
    for (let i = 0; i < extraKeys.length; i += 1) {
      const k = extraKeys[i]!;
      out[k] = extra[k]!;
    }
  }
  const keys = Object.keys(source);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i]!;
    const v = source[k];
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

/** Bounded in-memory sink useful for tests, harness inspection, and QA exports. */
export class MemorySink implements TelemetrySink {
  readonly id = 'memory';
  private readonly _buffer: RingBuffer<DiagnosticEnvelope>;

  constructor(capacity = 200) {
    this._buffer = new RingBuffer<DiagnosticEnvelope>(capacity);
  }

  write(records: readonly DiagnosticEnvelope[]): void {
    for (let i = 0; i < records.length; i += 1) {
      this._buffer.push(records[i]!);
    }
  }

  records(limit?: number): DiagnosticEnvelope[] {
    return this._buffer.toArray(limit);
  }

  clear(): void {
    this._buffer.clear();
  }
}

export interface ConsoleSinkOptions {
  readonly id?: string;
  readonly minLevel?: DiagLogLevel;
  readonly printer?: {
    log(msg: string, ...args: unknown[]): void;
    warn(msg: string, ...args: unknown[]): void;
    error(msg: string, ...args: unknown[]): void;
  };
}

/** Formats diagnostic envelopes to console without throwing in stripped runtimes. */
export class ConsoleSink implements TelemetrySink {
  readonly id: string;
  private readonly _minLevel: DiagLogLevel;
  private readonly _printer: NonNullable<ConsoleSinkOptions['printer']>;

  constructor(options: ConsoleSinkOptions = {}) {
    this.id = options.id ?? 'console';
    this._minLevel = options.minLevel ?? 'info';
    this._printer = options.printer ?? console;
  }

  write(records: readonly DiagnosticEnvelope[]): void {
    for (let i = 0; i < records.length; i += 1) {
      const r = records[i]!;
      if (r.kind === 'error') {
        this._printer.error(`[diag:${r.name}]`, r.payload);
      } else if (this._minLevel === 'debug' || r.kind !== 'perf') {
        this._printer.log(`[diag:${r.kind}:${r.name}]`, r.payload);
      }
    }
  }
}

/** Forwards telemetry batches into `AnalyticsPort` (wx.reportEvent / tt.reportAnalytics). */
export class PlatformAnalyticsSink implements TelemetrySink {
  readonly id = 'platform-analytics';

  constructor(private readonly _analytics: AnalyticsPort) {}

  write(records: readonly DiagnosticEnvelope[]): void {
    for (let i = 0; i < records.length; i += 1) {
      const r = records[i]!;
      if (r.kind === 'error') {
        const message =
          typeof r.payload.message === 'string' && r.payload.message.length > 0
            ? r.payload.message
            : r.name;
        this._analytics.reportError(
          message,
          flattenScalars(r.payload, {
            channel: r.channel,
            buildMode: r.buildMode,
            sessionId: r.sessionId,
          }),
        );
      } else {
        this._analytics.track(r.name, flattenScalars(r.payload));
      }
    }
  }
}

export interface HttpBatchSinkOptions {
  readonly endpoint: string;
  readonly httpPost: (
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ) => Promise<unknown>;
  readonly headers?: Readonly<Record<string, string>>;
  readonly id?: string;
}

/** Sends telemetry batches to a configurable HTTP endpoint via host `httpPost`. */
export class HttpBatchSink implements TelemetrySink {
  readonly id: string;

  constructor(private readonly _opts: HttpBatchSinkOptions) {
    this.id = _opts.id ?? 'http-batch';
  }

  async write(records: readonly DiagnosticEnvelope[]): Promise<void> {
    if (records.length === 0) return;
    await this._opts.httpPost(
      this._opts.endpoint,
      {
        sessionId: records[0]!.sessionId,
        channel: records[0]!.channel,
        records,
      },
      this._opts.headers,
    );
  }
}
