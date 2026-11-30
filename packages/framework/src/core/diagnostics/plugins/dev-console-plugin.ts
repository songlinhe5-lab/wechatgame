/**
 * Unified developer console & diagnostic bundle exporter plugin (E3).
 * Mounts only when `ctx.app.env.debugAllowed === true` (zero globals in release builds).
 */

import type { AppPlugin, AppPluginContext, DiagnosticBundle } from '../types.js';

export type DevCommandHandler = (...args: unknown[]) => unknown;

export interface DevConsoleApi {
  readonly inspect: (id?: string) => unknown;
  readonly logs: (limit?: number) => unknown[];
  readonly breadcrumbs: (limit?: number) => unknown[];
  readonly exportBundle: (extra?: Readonly<Record<string, unknown>>) => DiagnosticBundle;
  readonly exportJson: (extra?: Readonly<Record<string, unknown>>) => string;
  readonly flush: () => Promise<void>;
  readonly commands: () => string[];
  readonly run: (command: string, ...args: unknown[]) => unknown;
}

export interface DevConsolePluginOptions {
  /** Global namespace key on target (default `'__WXG_DEV__'`). */
  readonly namespace?: string;
  /** Target object (defaults to `globalThis`). */
  readonly target?: Record<string, unknown>;
  /** Initial read-only inspectors registered when console mounts. */
  readonly inspectors?: Readonly<Record<string, () => unknown>>;
  /** Custom dev commands exposed on `api.run(name, ...args)`. */
  readonly commands?: Readonly<Record<string, DevCommandHandler>>;
  /** Optional legacy global aliases mounted alongside `__WXG_DEV__` and unmounted on dispose. */
  readonly legacyGlobals?: Readonly<Record<string, unknown>>;
  /** Hook supplying extra game data (e.g. replay recording) when building a diagnostic bundle. */
  readonly extraBundleData?: () => Readonly<Record<string, unknown>> | undefined;
}

export class DevConsolePlugin implements AppPlugin {
  readonly id = 'dev-console';
  private readonly _namespace: string;
  private readonly _target: Record<string, unknown>;
  private readonly _initInspectors?: Readonly<Record<string, () => unknown>>;
  private readonly _commands = new Map<string, DevCommandHandler>();
  private readonly _legacyGlobals?: Readonly<Record<string, unknown>>;
  private readonly _extraBundleData?: () => Readonly<Record<string, unknown>> | undefined;

  private _mounted = false;
  private readonly _unsubs: Array<() => void> = [];
  private readonly _mountedKeys: string[] = [];

  constructor(options: DevConsolePluginOptions = {}) {
    this._namespace = options.namespace ?? '__WXG_DEV__';
    this._target = options.target ?? (globalThis as Record<string, unknown>);
    this._initInspectors = options.inspectors;
    this._legacyGlobals = options.legacyGlobals;
    this._extraBundleData = options.extraBundleData;
    if (options.commands) {
      const names = Object.keys(options.commands);
      for (let i = 0; i < names.length; i += 1) {
        const k = names[i]!;
        this._commands.set(k, options.commands[k]!);
      }
    }
  }

  onInit(ctx: AppPluginContext): void {
    if (!ctx.app.env.debugAllowed) return;

    if (this._initInspectors) {
      const ids = Object.keys(this._initInspectors);
      for (let i = 0; i < ids.length; i += 1) {
        const id = ids[i]!;
        this._unsubs.push(ctx.diagnostics.registerInspector(id, this._initInspectors[id]!));
      }
    }

    const api: DevConsoleApi = {
      inspect: (id?: string) => {
        const all = ctx.diagnostics.readInspectors();
        return id ? all[id] : all;
      },
      logs: (limit?: number) => ctx.diagnostics.logger.entries(limit),
      breadcrumbs: (limit?: number) => ctx.diagnostics.breadcrumbs.snapshot(limit),
      exportBundle: (extra?: Readonly<Record<string, unknown>>) => {
        const baseExtra = this._extraBundleData?.();
        const merged =
          baseExtra || extra
            ? { ...(baseExtra ?? {}), ...(extra ?? {}) }
            : undefined;
        return ctx.diagnostics.buildBundle(merged);
      },
      exportJson: (extra?: Readonly<Record<string, unknown>>) =>
        JSON.stringify(api.exportBundle(extra)),
      flush: () => ctx.diagnostics.flush(),
      commands: () => Array.from(this._commands.keys()),
      run: (command: string, ...args: unknown[]) => {
        const fn = this._commands.get(command);
        if (!fn) throw new Error(`[dev-console] unknown command: ${command}`);
        return fn(...args);
      },
    };

    this._mountKey(this._namespace, api);
    if (this._legacyGlobals) {
      const legacyKeys = Object.keys(this._legacyGlobals);
      for (let i = 0; i < legacyKeys.length; i += 1) {
        const key = legacyKeys[i]!;
        this._mountKey(key, this._legacyGlobals[key]);
      }
    }
    this._mounted = true;
  }

  onDispose(): void {
    if (this._mounted) {
      for (let i = 0; i < this._mountedKeys.length; i += 1) {
        delete this._target[this._mountedKeys[i]!];
      }
      this._mountedKeys.length = 0;
      this._mounted = false;
    }
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]!();
    }
    this._unsubs.length = 0;
  }

  private _mountKey(key: string, value: unknown): void {
    this._target[key] = value;
    this._mountedKeys.push(key);
  }
}
