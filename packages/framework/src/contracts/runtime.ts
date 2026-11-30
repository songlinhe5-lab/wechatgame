/**
 * @frozen-contract ADR-0041
 * L0 Core Contracts — asset registry, game/services seams, diagnostics, and plugin contracts.
 */

import type { AudioSchedulerLike, AudioVoices } from './audio.js';
import type { InputSnapshot, PointerSample } from './gesture.js';
import type {
  BuildEnv,
  BuildMode,
  CapabilityPorts,
  DrawCostReading,
  OpenDataProvider,
  PerformanceSnapshot,
  PlatformChannel,
  PlatformInfo,
  RewardedAdProvider,
} from './platform.js';
import type {
  EventHandler,
  EventMap,
  HapticKind,
  Rng,
  ShareOptions,
  Storage,
  ViewportLike,
} from './primitives.js';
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

export interface EventBusLike<M extends EventMap = EventMap> {
  on<K extends keyof M>(type: K, handler: EventHandler<M[K]>, priority?: number): () => void;
  once<K extends keyof M>(type: K, handler: EventHandler<M[K]>, priority?: number): () => void;
  off<K extends keyof M>(type: K, handler: EventHandler<M[K]>): void;
  emit<K extends keyof M>(type: K, payload: M[K]): void;
  listenerCount<K extends keyof M>(type?: K): number;
  removeAll<K extends keyof M>(type?: K): void;
}

export interface InputManagerLike {
  readonly isDown: boolean;
  readonly position: { x: number; y: number };
  readonly snapshot: InputSnapshot;
  push(sample: PointerSample): void;
  beginFrame(): void;
  endFrame(dt: number): void;
  reset(): void;
}

export interface GameServicesContract<
  TEvents = EventBusLike<EventMap>,
  TInput = InputManagerLike,
  TAudio = AudioSchedulerLike,
  TViewport = ViewportLike,
> {
  readonly events: TEvents;
  readonly input: TInput;
  readonly audio: TAudio;
  readonly storage: Storage;
  readonly rng: Rng;
  readonly clock?: () => number;
  readonly viewport: TViewport;
  readonly assets: AssetProvider;
  readonly platform: PlatformInfo;
  readonly env?: BuildEnv;
  readonly capabilities?: CapabilityPorts;
  readonly rewardedAd: RewardedAdProvider;
  readonly rewardedAdAvailable?: boolean;
  readonly openData?: OpenDataProvider;
  readonly haptic?: (kind: HapticKind) => void;
  readonly share?: (opts?: ShareOptions) => void;
  readonly onUpdateReady?: (callback: () => void) => () => void;
  readonly applyUpdate?: () => void;
  readonly onMemoryWarning?: (callback: () => void) => () => void;
  readonly httpGet?: (url: string) => Promise<unknown>;
  readonly setPreferredFps?: (fps: 30 | 60) => void;
  readonly getPerformance?: () => PerformanceSnapshot;
  readonly readDrawCost?: () => DrawCostReading;
}

export interface GameContract<
  TServices = GameServicesContract,
  TBuilder = unknown,
> {
  readonly id: string;
  readonly audioVoices?: AudioVoices;
  init(services: TServices): void;
  update(dt: number): void;
  buildRenderModel(builder: TBuilder): void;
  onPause?(): void;
  onResume?(): void;
  dispose?(): void;
}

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

export interface AppPluginContextContract<TServices = GameServicesContract> {
  readonly app: AppPluginHostView;
  readonly services: TServices;
  readonly diagnostics: DiagnosticsHubLike;
  readonly httpPost?: (
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ) => Promise<unknown>;
}

export interface AppPluginContract<TServices = GameServicesContract> {
  readonly id: string;
  onInit?(ctx: AppPluginContextContract<TServices>): void;
  onBeforeTick?(dtSeconds: number): void;
  onAfterTick?(dtSeconds: number, steps: number, drew: boolean): void;
  onAfterRender?(model: RenderModel, drawMs: number): void;
  onPause?(): void;
  onResume?(): void;
  onDispose?(): void;
}
