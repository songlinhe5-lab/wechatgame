/**
 * Error & memory-warning monitor plugin (E2).
 * Captures host uncaught errors and `system:error` / `system:memory-warning` events,
 * attaches recent blackbox logs + breadcrumbs, and flushes immediately.
 */

import type { EventBus } from '../../events/event-bus.js';
import type { FrameworkSystemEvents } from '../../events/system-events.js';
import type { HostErrorInfo } from '../../ports/index.js';
import type { AppPlugin, AppPluginContext } from '../types.js';

export interface ErrorMonitorPluginOptions {
  readonly maxContextBreadcrumbs?: number;
  readonly maxContextLogs?: number;
}

export class ErrorMonitorPlugin implements AppPlugin {
  readonly id = 'error-monitor';
  private readonly _unsubs: Array<() => void> = [];
  private _ctx: AppPluginContext | null = null;
  private readonly _maxBreadcrumbs: number;
  private readonly _maxLogs: number;

  constructor(options: ErrorMonitorPluginOptions = {}) {
    this._maxBreadcrumbs = options.maxContextBreadcrumbs ?? 20;
    this._maxLogs = options.maxContextLogs ?? 20;
  }

  onInit(ctx: AppPluginContext): void {
    this._ctx = ctx;

    const lifecycle = ctx.services.capabilities?.lifecycle;
    if (lifecycle?.onError) {
      this._unsubs.push(lifecycle.onError((err) => this._captureError('host-error', err)));
    }

    const sysBus = ctx.services.events as unknown as EventBus<FrameworkSystemEvents>;
    this._unsubs.push(
      sysBus.on('system:error', (err) => this._captureError('system-error', err)),
      sysBus.on('system:memory-warning', (info) => {
        ctx.diagnostics.breadcrumbs.record('system', 'memory-warning', { count: info.count });
        ctx.diagnostics.logger.warn('memory', 'Low memory warning received', { count: info.count });
        ctx.diagnostics.record('lifecycle', 'system:memory-warning', { count: info.count });
      }),
    );
  }

  onDispose(): void {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]!();
    }
    this._unsubs.length = 0;
    this._ctx = null;
  }

  private _captureError(source: string, err: HostErrorInfo): void {
    const ctx = this._ctx;
    if (!ctx) return;

    const message = err.message || 'unknown error';
    ctx.diagnostics.logger.error(source, message, {
      ...(err.stack ? { stack: err.stack } : {}),
    });
    ctx.diagnostics.breadcrumbs.record('error', `${source}: ${message}`);
    ctx.diagnostics.record('error', source, {
      message,
      ...(err.stack ? { stack: err.stack } : {}),
      recentBreadcrumbs: ctx.diagnostics.breadcrumbs.snapshot(this._maxBreadcrumbs),
      recentLogs: ctx.diagnostics.logger.entries(this._maxLogs),
    });
    void ctx.diagnostics.flush();
  }
}
