/**
 * Non-invasive plugin host for `App`.
 * Dispatches lifecycle hooks in registration order and isolates plugin exceptions
 * so diagnostics or engineering add-ons can never crash gameplay.
 */

import type { RenderModel } from '../render/render-model.js';
import type { AppPlugin, AppPluginContext } from './types.js';

export type PluginHookErrorHandler = (pluginId: string, hook: string, error: unknown) => void;

export class PluginHost {
  private readonly _plugins: AppPlugin[] = [];
  private _initialized = false;
  private _onError?: PluginHookErrorHandler;

  constructor(plugins: readonly AppPlugin[] = [], onError?: PluginHookErrorHandler) {
    this._onError = onError;
    for (let i = 0; i < plugins.length; i += 1) {
      this._plugins.push(plugins[i]!);
    }
  }

  get size(): number {
    return this._plugins.length;
  }

  setErrorHandler(handler: PluginHookErrorHandler): void {
    this._onError = handler;
  }

  register(plugin: AppPlugin): void {
    this._plugins.push(plugin);
  }

  initAll(ctx: AppPluginContext): void {
    if (this._initialized) return;
    this._initialized = true;
    for (let i = 0; i < this._plugins.length; i += 1) {
      const p = this._plugins[i]!;
      try {
        p.onInit?.(ctx);
      } catch (err) {
        this._onError?.(p.id, 'onInit', err);
      }
    }
  }

  beforeTick(dtSeconds: number): void {
    if (!this._initialized || this._plugins.length === 0) return;
    for (let i = 0; i < this._plugins.length; i += 1) {
      const p = this._plugins[i]!;
      if (!p.onBeforeTick) continue;
      try {
        p.onBeforeTick(dtSeconds);
      } catch (err) {
        this._onError?.(p.id, 'onBeforeTick', err);
      }
    }
  }

  afterTick(dtSeconds: number, steps: number, drew: boolean): void {
    if (!this._initialized || this._plugins.length === 0) return;
    for (let i = 0; i < this._plugins.length; i += 1) {
      const p = this._plugins[i]!;
      if (!p.onAfterTick) continue;
      try {
        p.onAfterTick(dtSeconds, steps, drew);
      } catch (err) {
        this._onError?.(p.id, 'onAfterTick', err);
      }
    }
  }

  afterRender(model: RenderModel, drawMs: number): void {
    if (!this._initialized || this._plugins.length === 0) return;
    for (let i = 0; i < this._plugins.length; i += 1) {
      const p = this._plugins[i]!;
      if (!p.onAfterRender) continue;
      try {
        p.onAfterRender(model, drawMs);
      } catch (err) {
        this._onError?.(p.id, 'onAfterRender', err);
      }
    }
  }

  pause(): void {
    if (!this._initialized || this._plugins.length === 0) return;
    for (let i = 0; i < this._plugins.length; i += 1) {
      const p = this._plugins[i]!;
      if (!p.onPause) continue;
      try {
        p.onPause();
      } catch (err) {
        this._onError?.(p.id, 'onPause', err);
      }
    }
  }

  resume(): void {
    if (!this._initialized || this._plugins.length === 0) return;
    for (let i = 0; i < this._plugins.length; i += 1) {
      const p = this._plugins[i]!;
      if (!p.onResume) continue;
      try {
        p.onResume();
      } catch (err) {
        this._onError?.(p.id, 'onResume', err);
      }
    }
  }

  disposeAll(): void {
    if (!this._initialized) return;
    for (let i = this._plugins.length - 1; i >= 0; i -= 1) {
      const p = this._plugins[i]!;
      try {
        p.onDispose?.();
      } catch (err) {
        this._onError?.(p.id, 'onDispose', err);
      }
    }
    this._initialized = false;
  }
}
