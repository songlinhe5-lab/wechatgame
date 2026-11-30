/**
 * Engine-free contracts for non-invasive engineering diagnostics, telemetry, and plugins.
 */

import type {
  Breadcrumb,
  DiagLogLevel,
  DiagnosticBundle,
  DiagnosticEnvelope,
  DiagnosticKind,
  InspectorEntry,
  LogEntry,
  TelemetrySink,
} from '../../contracts/runtime.js';
import type { GameServices, PlatformInfo } from '../game/game.js';
import type { DrawCostReading, PerformanceSnapshot } from '../performance/performance.js';
import type { BuildEnv } from '../ports/index.js';
import type { RenderModel } from '../render/render-model.js';

export type {
  Breadcrumb,
  DiagLogLevel,
  DiagnosticBundle,
  DiagnosticEnvelope,
  DiagnosticKind,
  InspectorEntry,
  LogEntry,
  TelemetrySink,
};

/**
 * Narrow structural view of `App` exposed to plugins (preserves L2 inward dependency).
 */
export interface AppPluginHostView {
  readonly platformInfo: PlatformInfo;
  readonly env: BuildEnv;
  getPerformance(): PerformanceSnapshot | undefined;
  readDrawCost(): DrawCostReading | null;
  setMotionProbe(fn: ((dtMs: number, steps: number, drew: boolean) => void) | null): void;
}

export interface DiagnosticsHubLike {
  readonly sessionId: string;
  readonly logger: {
    debug(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void;
    info(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void;
    warn(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void;
    error(tag: string, message: string, data?: Readonly<Record<string, unknown>>): void;
    entries(limit?: number): LogEntry[];
  };
  readonly breadcrumbs: {
    record(category: string, message: string, data?: Readonly<Record<string, unknown>>): void;
    snapshot(limit?: number): Breadcrumb[];
  };
  record(kind: DiagnosticKind, name: string, payload?: Readonly<Record<string, unknown>>): void;
  registerInspector(id: string, read: () => unknown): () => void;
  unregisterInspector(id: string): void;
  readInspectors(): Readonly<Record<string, unknown>>;
  addSink(sink: TelemetrySink): void;
  buildBundle(extra?: Readonly<Record<string, unknown>>): DiagnosticBundle;
  flush(): Promise<void>;
}

export interface AppPluginContext {
  readonly app: AppPluginHostView;
  readonly services: GameServices;
  readonly diagnostics: DiagnosticsHubLike;
  readonly httpPost?: (
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ) => Promise<unknown>;
}

export interface AppPlugin {
  readonly id: string;
  onInit?(ctx: AppPluginContext): void;
  onBeforeTick?(dtSeconds: number): void;
  onAfterTick?(dtSeconds: number, steps: number, drew: boolean): void;
  onAfterRender?(model: RenderModel, drawMs: number): void;
  onPause?(): void;
  onResume?(): void;
  onDispose?(): void;
}
