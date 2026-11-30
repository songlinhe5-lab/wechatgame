/**
 * Beads runtime performance & drag-judder probe extracted from `BeadsShell` (E4).
 *
 * Lazily instantiated only when `debugInfo === true` so release gameplay carries
 * zero sampler state or per-frame heap allocations.
 */

import {
  MotionRecorder,
  judgeMotionJudder,
  type DrawCostReading,
  type MotionJudder,
  type MotionVerdict,
  type PerformanceSnapshot,
} from '../../framework/index';
import type { UiDebugState } from '../ui/ui-host';

/** 拖动结论冻结保留帧数（约 30s @60Hz），让用户在展开性能面板后读完数据。 */
export const DRAG_LINE_LINGER_FRAMES = 1800;

const MOTION_VERDICT_LABEL: Readonly<Record<MotionVerdict, string>> = {
  insufficient: '待采',
  smooth: '平滑',
  'refresh-halved': '半帧率',
  'accumulator-jitter': '累加抖',
  stall: '掉帧',
};

/** 拖动窗口读数单行摘要（判据全数取自框架 `judgeMotionJudder`）。 */
export function motionLine(j: MotionJudder): string {
  const fps = j.dtMedianMs > 0 ? Math.round(1000 / j.dtMedianMs) : 0;
  const zero = Math.round(j.zeroStepShare * 100);
  return `拖 ${MOTION_VERDICT_LABEL[j.verdict]} ${fps}fps 零步${zero}% 峰${Math.round(j.dtMaxMs)}`;
}

export class ShellPerfProbe {
  private _heapUsedBytes = 0;
  private _heapTotalBytes = 0;
  private _heapCounter = 0;

  private _dragRec: MotionRecorder | null = null;
  private _dragFrames = 0;
  private _dragLine = '';
  private _dragLineFrames = 0;
  private _dragCostN = 0;
  private readonly _dragCost = {
    drawMs: 0,
    paintCalls: 0,
    commands: 0,
    tickMs: 0,
    engineDrawMs: 0,
    idleMs: 0,
    vectorMs: 0,
    blitMs: 0,
    textMs: 0,
    scopeMs: 0,
    vectorCalls: 0,
    blitCalls: 0,
    textCalls: 0,
  };

  stepHeapSample(getPerformance?: () => PerformanceSnapshot): void {
    if (this._heapCounter++ < 60) return;
    this._heapCounter = 0;
    const heap = getPerformance?.();
    if (!heap) return;
    this._heapUsedBytes = heap.heapBytesUsed ?? 0;
    this._heapTotalBytes = heap.heapBytesTotal ?? 0;
  }

  sampleFrame(
    frameMs: number,
    dragging: boolean,
    stepsSinceDraw: number,
    gridLeft: number,
    readCost: () => DrawCostReading | null,
  ): void {
    if (!(frameMs > 0)) return;
    if (dragging) {
      if (!this._dragRec) {
        this._dragRec = new MotionRecorder(240);
        this._resetDragCost();
      }
      this._dragRec.frame(frameMs, stepsSinceDraw, true, gridLeft);
      this._accumulateDragCost(readCost);
      this._dragFrames += 1;
      this._dragLine = '';
      this._dragLineFrames = 0;
      return;
    }
    if (this._dragRec) {
      this._dragLine = motionLine(judgeMotionJudder(this._dragRec.frames()));
      this._dragLineFrames = DRAG_LINE_LINGER_FRAMES;
      this._dragRec = null;
      this._dragFrames = 0;
    } else if (this._dragLineFrames > 0) {
      this._dragLineFrames -= 1;
      if (this._dragLineFrames === 0) this._dragLine = '';
    }
  }

  applyToDebugState(out: UiDebugState, enabled: boolean): void {
    out.heapUsedBytes = enabled ? this._heapUsedBytes : 0;
    out.heapTotalBytes = enabled ? this._heapTotalBytes : 0;
    if (!enabled) return;

    if (this._dragRec) {
      out.detail = `拖动采集中 ${this._dragFrames} 帧`;
    } else if (this._dragLine !== '') {
      out.detail = this._dragLine;
      this._applyDragCost(out);
    }
  }

  reset(): void {
    this._heapUsedBytes = 0;
    this._heapTotalBytes = 0;
    this._heapCounter = 0;
    this._dragRec = null;
    this._dragFrames = 0;
    this._dragLine = '';
    this._dragLineFrames = 0;
    this._resetDragCost();
  }

  private _resetDragCost(): void {
    this._dragCostN = 0;
    const a = this._dragCost;
    a.drawMs = 0;
    a.paintCalls = 0;
    a.commands = 0;
    a.tickMs = 0;
    a.engineDrawMs = 0;
    a.idleMs = 0;
    a.vectorMs = 0;
    a.blitMs = 0;
    a.textMs = 0;
    a.scopeMs = 0;
    a.vectorCalls = 0;
    a.blitCalls = 0;
    a.textCalls = 0;
  }

  private _accumulateDragCost(readCost: () => DrawCostReading | null): void {
    const c = readCost();
    if (!c) return;
    const a = this._dragCost;
    const b = c.breakdown;
    a.drawMs += c.drawMs;
    a.paintCalls += c.paintCalls;
    a.commands += c.commands;
    a.tickMs += c.tickMs;
    a.engineDrawMs += c.engineDrawMs;
    a.idleMs += c.idleMs;
    a.vectorMs += b.vectorMs;
    a.blitMs += b.blitMs;
    a.textMs += b.textMs;
    a.scopeMs += b.scopeMs;
    a.vectorCalls += b.vectorCalls;
    a.blitCalls += b.blitCalls;
    a.textCalls += b.textCalls;
    this._dragCostN += 1;
  }

  private _applyDragCost(out: UiDebugState): void {
    const n = this._dragCostN;
    if (n === 0) return;
    const a = this._dragCost;
    const b = out.breakdown;
    out.drawMs = a.drawMs / n;
    out.paintCalls = Math.round(a.paintCalls / n);
    out.commands = Math.round(a.commands / n);
    out.tickMs = a.tickMs / n;
    out.engineDrawMs = a.engineDrawMs / n;
    out.idleMs = a.idleMs / n;
    b.vectorMs = a.vectorMs / n;
    b.blitMs = a.blitMs / n;
    b.textMs = a.textMs / n;
    b.scopeMs = a.scopeMs / n;
    b.vectorCalls = Math.round(a.vectorCalls / n);
    b.blitCalls = Math.round(a.blitCalls / n);
    b.textCalls = Math.round(a.textCalls / n);
  }
}
