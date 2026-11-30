/**
 * Periodic performance & frame-stall telemetry plugin (E2).
 * Aggregates FPS, slow-frame stalls, draw cost, and optional JS heap with zero
 * per-frame heap allocations; flushes on interval and app pause.
 */

import type { RenderModel } from '../../render/render-model.js';
import type { AppPlugin, AppPluginContext } from '../types.js';

export interface PerfTelemetryPluginOptions {
  /** Aggregation window in ms (default 10000). */
  readonly intervalMs?: number;
  /** Threshold above which a single frame counts as a stall in ms (default 50). */
  readonly stallThresholdMs?: number;
}

export class PerfTelemetryPlugin implements AppPlugin {
  readonly id = 'perf-telemetry';
  private _ctx: AppPluginContext | null = null;
  private readonly _intervalMs: number;
  private readonly _stallMs: number;

  private _windowMs = 0;
  private _frames = 0;
  private _stalls = 0;
  private _maxFrameMs = 0;
  private _drawSumMs = 0;
  private _drawCount = 0;

  constructor(options: PerfTelemetryPluginOptions = {}) {
    this._intervalMs = Math.max(500, options.intervalMs ?? 10000);
    this._stallMs = Math.max(17, options.stallThresholdMs ?? 50);
  }

  onInit(ctx: AppPluginContext): void {
    this._ctx = ctx;
    this._resetWindow();
  }

  onAfterTick(dtSeconds: number, _steps: number, _drew: boolean): void {
    if (!this._ctx || dtSeconds <= 0) return;
    const dtMs = dtSeconds * 1000;
    this._windowMs += dtMs;
    this._frames += 1;
    if (dtMs > this._stallMs) this._stalls += 1;
    if (dtMs > this._maxFrameMs) this._maxFrameMs = dtMs;

    if (this._windowMs >= this._intervalMs) {
      this._emitWindow();
    }
  }

  onAfterRender(_model: RenderModel, drawMs: number): void {
    if (drawMs > 0) {
      this._drawSumMs += drawMs;
      this._drawCount += 1;
    }
  }

  onPause(): void {
    this._emitWindow();
  }

  onDispose(): void {
    this._emitWindow();
    this._ctx = null;
  }

  private _emitWindow(): void {
    const ctx = this._ctx;
    if (!ctx || this._frames === 0 || this._windowMs <= 0) return;

    const fpsAvg = Math.round((this._frames * 1000) / this._windowMs);
    const avgDrawMs = this._drawCount > 0 ? Math.round((this._drawSumMs / this._drawCount) * 100) / 100 : 0;
    const maxFrameMs = Math.round(this._maxFrameMs * 100) / 100;
    const perfSnap = ctx.app.getPerformance();
    const clampedFrames = perfSnap?.clampedFrames ?? 0;
    const heapUsedBytes = perfSnap?.heapBytesUsed ?? null;

    ctx.diagnostics.record('perf', 'perf:window', {
      fpsAvg,
      frames: this._frames,
      stallCount: this._stalls,
      maxFrameMs,
      drawMs: avgDrawMs,
      clampedFrames,
      ...(heapUsedBytes !== null ? { heapUsedBytes } : {}),
    });

    this._resetWindow();
  }

  private _resetWindow(): void {
    this._windowMs = 0;
    this._frames = 0;
    this._stalls = 0;
    this._maxFrameMs = 0;
    this._drawSumMs = 0;
    this._drawCount = 0;
  }
}
