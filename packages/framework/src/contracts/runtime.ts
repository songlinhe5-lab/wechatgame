/**
 * @frozen-contract ADR-0040
 * L0 Core Contracts — asset registry, diagnostics telemetry, and plugin contracts.
 */

import type { BuildEnv, BuildMode, PlatformChannel, PlatformInfo } from './platform.js';
import type { RenderModel } from './render.js';

export type TextureHandle = unknown;

export interface AssetProvider {
  has(id: string): boolean;
  getTexture(id: string): TextureHandle | undefined;
  getRaw(id: string): unknown;
}

export type DiagLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  readonly ts: number;
  readonly level: DiagLogLevel;
  readonly tag: string;
  readonly message: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

export interface Breadcrumb {
  readonly ts: number;
  readonly category: string;
  readonly message: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

export type DiagnosticKind = 'log' | 'error' | 'perf' | 'event' | 'lifecycle' | 'custom';

export interface DiagnosticEnvelope {
  readonly kind: DiagnosticKind;
  readonly name: string;
  readonly ts: number;
  readonly seq: number;
  readonly sessionId: string;
  readonly channel: PlatformChannel;
  readonly buildMode: BuildMode;
  readonly version?: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface TelemetrySink {
  readonly id: string;
  write(records: readonly DiagnosticEnvelope[]): void | Promise<void>;
  flush?(): void | Promise<void>;
  dispose?(): void;
}

export interface InspectorEntry {
  readonly id: string;
  readonly read: () => unknown;
}

export interface DiagnosticBundle {
  readonly meta: {
    readonly sessionId: string;
    readonly channel: PlatformChannel;
    readonly buildMode: BuildMode;
    readonly version?: string;
    readonly exportedAt: number;
  };
  readonly logs: readonly LogEntry[];
  readonly breadcrumbs: readonly Breadcrumb[];
  readonly inspectors: Readonly<Record<string, unknown>>;
  readonly extra?: Readonly<Record<string, unknown>>;
}

export interface HostEnvSummary {
  readonly platformInfo: PlatformInfo;
  readonly env: BuildEnv;
}

export interface RenderModelConsumer {
  onFrameRendered?(model: RenderModel, drawMs: number): void;
}
