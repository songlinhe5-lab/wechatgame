/**
 * Central non-invasive diagnostics facade owned by `App` (E1).
 * Unifies structured logs, breadcrumbs, telemetry envelopes, and read-only inspectors.
 */

import type { Rng } from '../math/rng.js';
import type { BuildEnv, PlatformChannel } from '../ports/index.js';
import type { Storage } from '../save/storage.js';
import { BreadcrumbTracker } from './breadcrumb.js';
import { Logger, type LoggerOptions } from './logger.js';
import { TelemetryPipeline, type TelemetryPipelineOptions } from './telemetry-pipeline.js';
import type {
  DiagnosticBundle,
  DiagnosticEnvelope,
  DiagnosticKind,
  DiagnosticsHubLike,
  TelemetrySink,
} from './types.js';

let _sessionSeq = 0;

export interface DiagnosticsHubOptions {
  readonly logger?: Omit<LoggerOptions, 'clock'>;
  readonly breadcrumbsCapacity?: number;
  readonly pipeline?: Omit<TelemetryPipelineOptions, 'clock' | 'rng' | 'storage'>;
  readonly storage?: Storage;
  readonly rng?: Rng;
  readonly clock?: () => number;
}

export class DiagnosticsHub implements DiagnosticsHubLike {
  readonly sessionId: string;
  readonly channel: PlatformChannel;
  readonly env: BuildEnv;
  readonly logger: Logger;
  readonly breadcrumbs: BreadcrumbTracker;
  readonly pipeline: TelemetryPipeline;

  private readonly _clock: () => number;
  private readonly _inspectors = new Map<string, () => unknown>();
  private _seq = 0;

  constructor(
    channel: PlatformChannel,
    env: BuildEnv,
    options: DiagnosticsHubOptions = {},
  ) {
    this._clock = options.clock ?? ((): number => Date.now());
    _sessionSeq += 1;
    this.sessionId = `s-${Math.floor(this._clock())}-${_sessionSeq}`;
    this.channel = channel;
    this.env = env;

    this.logger = new Logger({
      minLevel: env.debugAllowed ? 'debug' : 'info',
      ...options.logger,
      clock: this._clock,
    });
    this.breadcrumbs = new BreadcrumbTracker({
      capacity: options.breadcrumbsCapacity ?? 80,
      clock: this._clock,
    });
    this.pipeline = new TelemetryPipeline({
      ...options.pipeline,
      storage: options.storage,
      rng: options.rng,
      clock: this._clock,
    });
  }

  record(
    kind: DiagnosticKind,
    name: string,
    payload: Readonly<Record<string, unknown>> = {},
  ): void {
    this._seq += 1;
    const envelope: DiagnosticEnvelope = {
      kind,
      name,
      ts: this._clock(),
      seq: this._seq,
      sessionId: this.sessionId,
      channel: this.channel,
      buildMode: this.env.mode,
      ...(this.env.version !== undefined ? { version: this.env.version } : {}),
      payload,
    };
    this.pipeline.enqueue(envelope);
  }

  registerInspector(id: string, read: () => unknown): () => void {
    this._inspectors.set(id, read);
    return () => this.unregisterInspector(id);
  }

  unregisterInspector(id: string): void {
    this._inspectors.delete(id);
  }

  readInspectors(): Readonly<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    this._inspectors.forEach((reader, id) => {
      try {
        out[id] = reader();
      } catch (err) {
        out[id] = { error: err instanceof Error ? err.message : String(err) };
      }
    });
    return out;
  }

  addSink(sink: TelemetrySink): void {
    this.pipeline.addSink(sink);
  }

  buildBundle(extra?: Readonly<Record<string, unknown>>): DiagnosticBundle {
    return {
      meta: {
        sessionId: this.sessionId,
        channel: this.channel,
        buildMode: this.env.mode,
        ...(this.env.version !== undefined ? { version: this.env.version } : {}),
        exportedAt: this._clock(),
      },
      logs: this.logger.entries(),
      breadcrumbs: this.breadcrumbs.snapshot(),
      inspectors: this.readInspectors(),
      ...(extra !== undefined ? { extra } : {}),
    };
  }

  tick(dtSeconds: number): void {
    this.pipeline.tick(dtSeconds * 1000);
  }

  flush(): Promise<void> {
    return this.pipeline.flush();
  }

  dispose(): void {
    this.pipeline.dispose();
    this._inspectors.clear();
  }
}
