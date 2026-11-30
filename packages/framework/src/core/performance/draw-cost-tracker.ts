/**
 * Frame render cost tracker extracted from App (A1).
 * Reuses a single mutable reading slot so hot paths perform zero allocations.
 */

import type { DrawCostBreakdown, DrawCostReading } from './performance.js';
import type { DrawCommand } from '../render/render-model.js';

interface MutableDrawBreakdown {
  vectorMs: number;
  blitMs: number;
  textMs: number;
  scopeMs: number;
  vectorCalls: number;
  blitCalls: number;
  textCalls: number;
}

interface MutableDrawCost {
  drawMs: number;
  paintCalls: number;
  commands: number;
  tickMs: number;
  engineDrawMs: number;
  idleMs: number;
  breakdown: MutableDrawBreakdown;
}

/** Tracks render/tick/engine/idle EMAs and per-frame breakdown on demand. */
export class DrawCostTracker {
  private readonly _breakdown: MutableDrawBreakdown = {
    vectorMs: 0,
    blitMs: 0,
    textMs: 0,
    scopeMs: 0,
    vectorCalls: 0,
    blitCalls: 0,
    textCalls: 0,
  };

  private readonly _cost: MutableDrawCost = {
    drawMs: 0,
    paintCalls: 0,
    commands: 0,
    tickMs: 0,
    engineDrawMs: 0,
    idleMs: 0,
    breakdown: this._breakdown,
  };

  private _wanted = false;
  private _drawSamples = 0;
  private _tickSamples = 0;
  private _engineDrawSamples = 0;
  private _lastEngineDrawEnd = 0;
  private _idleSamples = 0;

  get wanted(): boolean {
    return this._wanted;
  }

  /** Lazily enables per-frame timing on first read and returns the reused reading object. */
  read(): DrawCostReading {
    this._wanted = true;
    return this._cost;
  }

  reportDraw(spentMs: number, commands: readonly DrawCommand[]): void {
    const cost = this._cost;
    if (this._drawSamples === 0) cost.drawMs = spentMs;
    else cost.drawMs = cost.drawMs * 0.9 + spentMs * 0.1;
    this._drawSamples += 1;
    cost.commands = commands.length;
    cost.paintCalls = countPaintCalls(commands);
  }

  reportBreakdown(b: DrawCostBreakdown): void {
    const t = this._breakdown;
    t.vectorMs = b.vectorMs;
    t.blitMs = b.blitMs;
    t.textMs = b.textMs;
    t.scopeMs = b.scopeMs;
    t.vectorCalls = b.vectorCalls;
    t.blitCalls = b.blitCalls;
    t.textCalls = b.textCalls;
  }

  reportTickCost(ms: number): void {
    const c = this._cost;
    if (this._tickSamples === 0) c.tickMs = ms;
    else c.tickMs = c.tickMs * 0.9 + ms * 0.1;
    this._tickSamples += 1;
  }

  reportEngineDrawMs(ms: number): void {
    const c = this._cost;
    if (this._engineDrawSamples === 0) c.engineDrawMs = ms;
    else c.engineDrawMs = c.engineDrawMs * 0.9 + ms * 0.1;
    this._engineDrawSamples += 1;
  }

  noteEngineDrawEnd(nowMs: number): void {
    this._lastEngineDrawEnd = nowMs;
  }

  sampleIdleAt(nowMs: number): void {
    const idle = nowMs - this._lastEngineDrawEnd;
    if (this._lastEngineDrawEnd <= 0 || idle < 0) return;
    const c = this._cost;
    if (this._idleSamples === 0) c.idleMs = idle;
    else c.idleMs = c.idleMs * 0.9 + idle * 0.1;
    this._idleSamples += 1;
  }
}

/** Count actual Graphics fill + stroke calls across draw commands (zero allocation). */
export function countPaintCalls(commands: readonly DrawCommand[]): number {
  let n = 0;
  for (let i = 0; i < commands.length; i += 1) {
    const cmd = commands[i]!;
    switch (cmd.kind) {
      case 'rect':
      case 'circle':
      case 'polygon':
        if (cmd.fill) n += 1;
        if (cmd.stroke) n += 1;
        break;
      case 'line':
        n += 1;
        break;
      default:
        break;
    }
  }
  return n;
}
