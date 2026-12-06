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

// ── [WXG-T-1163 / TODO-UX-04] 正交压测会话（与拖动窗并行、互不干扰）──────────

/** 一帧压测样本（由 `BeadsShell.buildRenderModel` 喂入，全字段只读）。 */
export interface StressSampleInput {
  readonly frameMs: number;
  readonly stepsSinceDraw: number;
  readonly gridLeft: number;
  readonly camZoom: number;
  readonly dragging: boolean;
  readonly gliding: boolean;
  readonly flightCount: number;
  readonly moveEventCount: number;
  readonly drawCost: DrawCostReading | null;
}

/** 压测会话结束后的只读汇总（`stopStress` 一次性构建，冻结后可重复查询）。 */
export interface StressSummary {
  readonly tag: string;
  readonly frames: number;
  readonly durationMs: number;
  readonly verdict: MotionVerdict;
  readonly dtMedianMs: number;
  readonly dtP95Ms: number;
  readonly dtMaxMs: number;
  readonly zeroStepShare: number;
  readonly zoomMin: number;
  readonly zoomMax: number;
  readonly touchMoveEvents: number;
  readonly touchMoveHz: number;
  readonly dragFrames: number;
  readonly glidingFrames: number;
  readonly flightFrames: number;
  readonly flightPeak: number;
  readonly hapticCount: number;
  readonly hapticPeakHz: number;
  readonly avgTickMs: number;
  readonly avgDrawMs: number;
  readonly avgBlitMs: number;
  readonly avgVectorMs: number;
  readonly avgIdleMs: number;
  readonly heapPeakBytes: number;
}

/** 真机无日志通道时的面板/Console 单行抄录格式（⛔ 含换行）。 */
export function formatStressLine(s: StressSummary): string {
  const fps = s.dtMedianMs > 0 ? Math.round(1000 / s.dtMedianMs) : 0;
  return `[UX04][${s.tag}] n=${s.frames} zoom=${s.zoomMin.toFixed(2)}..${s.zoomMax.toFixed(2)}`
    + ` touch=${s.touchMoveHz.toFixed(1)}Hz(${s.touchMoveEvents}ev)`
    + ` fps=${fps}(p95=${s.dtP95Ms.toFixed(1)} max=${s.dtMaxMs.toFixed(1)} ${s.verdict})`
    + ` glide=${s.glidingFrames}f flt=${s.flightPeak}(${s.flightFrames}f)`
    + ` hap=${s.hapticCount}(${s.hapticPeakHz.toFixed(1)}Hz)`
    + ` tick=${s.avgTickMs.toFixed(1)} draw=${s.avgDrawMs.toFixed(1)}(b=${s.avgBlitMs.toFixed(1)}/v=${s.avgVectorMs.toFixed(1)})`
    + ` idle=${s.avgIdleMs.toFixed(1)} heap=${(s.heapPeakBytes / 1048576).toFixed(1)}M`;
}

/** 压测帧间隔环形容量（≈ 10s @60Hz / 5s @120Hz，定长有界内存）。 */
const STRESS_RECORDER_CAP = 600;
/** 短震滑窗峰值频率：定长 16 槽时间戳环 + 250ms 窗口（可测上限 64Hz）。 */
const HAPTIC_RING_SIZE = 16;
const HAPTIC_WINDOW_MS = 250;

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

  // ── [WXG-T-1163] 压测会话状态：全部预分配标量 / 定长环，帧路径零分配 ──
  private _stressActive = false;
  private _stressTag = '';
  private _stressRec: MotionRecorder | null = null;
  private _stressFrames = 0;
  private _stressDurationMs = 0;
  private _stressZoomMin = 0;
  private _stressZoomMax = 0;
  private _stressTouchEvents = 0;
  private _stressMovePrev = 0;
  private _stressDragFrames = 0;
  private _stressGlidingFrames = 0;
  private _stressFlightFrames = 0;
  private _stressFlightPeak = 0;
  private _stressHapticCount = 0;
  private _stressHapticPeakHz = 0;
  private readonly _hapticRing = new Float64Array(HAPTIC_RING_SIZE);
  private _hapticW = 0;
  private _stressCostN = 0;
  private readonly _stressCost = { tickMs: 0, drawMs: 0, blitMs: 0, vectorMs: 0, idleMs: 0 };
  private _stressHeapPeakBytes = 0;
  private _lastStress: StressSummary | null = null;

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
      return;
    }
    // `[WXG-T-1163]` 压测会话进行中（无拖动窗优先态时）：只借现有 detail 行，不增面板行数。
    if (this._stressActive) {
      out.detail = `压测采集中 ${this._stressFrames} 帧`;
      return;
    }
    if (this._dragLine !== '') {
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

  // ── [WXG-T-1163] 压测会话 API（未 startStress 时全部早退，release / 非调试零开销）──

  get stressActive(): boolean {
    return this._stressActive;
  }

  /** 开启一次压测采样会话；`initialMoveEventCount` = 当前 `InputManager.moveEventCount` 基线。 */
  startStress(tag = 'default', initialMoveEventCount = 0): void {
    if (!this._stressRec) this._stressRec = new MotionRecorder(STRESS_RECORDER_CAP);
    this._stressRec.reset();
    this._stressActive = true;
    this._stressTag = tag;
    this._stressFrames = 0;
    this._stressDurationMs = 0;
    this._stressZoomMin = 0;
    this._stressZoomMax = 0;
    this._stressTouchEvents = 0;
    this._stressMovePrev = initialMoveEventCount;
    this._stressDragFrames = 0;
    this._stressGlidingFrames = 0;
    this._stressFlightFrames = 0;
    this._stressFlightPeak = 0;
    this._stressHapticCount = 0;
    this._stressHapticPeakHz = 0;
    this._hapticW = 0;
    for (let i = 0; i < HAPTIC_RING_SIZE; i += 1) this._hapticRing[i] = -1;
    this._stressCostN = 0;
    const c = this._stressCost;
    c.tickMs = 0;
    c.drawMs = 0;
    c.blitMs = 0;
    c.vectorMs = 0;
    c.idleMs = 0;
    this._stressHeapPeakBytes = 0;
    this._lastStress = null;
  }

  /** 每渲染帧喂一条压测样本（仅 `stressActive` 且 `frameMs > 0`；非法帧静默跳过）。 */
  sampleStressFrame(input: StressSampleInput): void {
    if (!this._stressActive || !(input.frameMs > 0)) return;
    const rec = this._stressRec;
    if (!rec) return;
    rec.frame(input.frameMs, input.stepsSinceDraw, true, input.gridLeft);
    this._stressFrames += 1;
    this._stressDurationMs += input.frameMs;
    if (this._stressFrames === 1) {
      this._stressZoomMin = input.camZoom;
      this._stressZoomMax = input.camZoom;
    } else {
      if (input.camZoom < this._stressZoomMin) this._stressZoomMin = input.camZoom;
      if (input.camZoom > this._stressZoomMax) this._stressZoomMax = input.camZoom;
    }
    if (input.dragging) this._stressDragFrames += 1;
    if (input.gliding) this._stressGlidingFrames += 1;
    if (input.flightCount > 0) {
      this._stressFlightFrames += 1;
      if (input.flightCount > this._stressFlightPeak) this._stressFlightPeak = input.flightCount;
    }
    // 触控事件差分：`reset()` 可能使计数回退，钳 0 防负采样率。
    const dMove = input.moveEventCount - this._stressMovePrev;
    if (dMove > 0) this._stressTouchEvents += dMove;
    this._stressMovePrev = input.moveEventCount;
    const cost = input.drawCost;
    if (cost) {
      const c = this._stressCost;
      c.tickMs += cost.tickMs;
      c.drawMs += cost.drawMs;
      c.blitMs += cost.breakdown.blitMs;
      c.vectorMs += cost.breakdown.vectorMs;
      c.idleMs += cost.idleMs;
      this._stressCostN += 1;
    }
    if (this._heapUsedBytes > this._stressHeapPeakBytes) this._stressHeapPeakBytes = this._heapUsedBytes;
  }

  /** 观测一次短震触发（仅计数 + 250ms 滑窗峰值频率，⛔ 不影响任何震动派发逻辑）。 */
  recordHaptic(nowMs: number): void {
    if (!this._stressActive) return;
    this._stressHapticCount += 1;
    this._hapticRing[this._hapticW] = nowMs;
    this._hapticW = (this._hapticW + 1) % HAPTIC_RING_SIZE;
    let inWindow = 0;
    for (let i = 0; i < HAPTIC_RING_SIZE; i += 1) {
      const t = this._hapticRing[i]!;
      if (t >= 0 && nowMs - t <= HAPTIC_WINDOW_MS) inWindow += 1;
    }
    const hz = (inWindow * 1000) / HAPTIC_WINDOW_MS;
    if (hz > this._stressHapticPeakHz) this._stressHapticPeakHz = hz;
  }

  /** 结束会话并冻结只读汇总；未进行中 ⇒ `null`（S3 空态守卫）。 */
  stopStress(): StressSummary | null {
    if (!this._stressActive) return null;
    this._stressActive = false;
    const summary = this._buildStressSummary();
    this._lastStress = summary;
    return summary;
  }

  lastStressSummary(): StressSummary | null {
    return this._lastStress;
  }

  private _buildStressSummary(): StressSummary {
    const frames = this._stressRec ? this._stressRec.frames() : [];
    const j = judgeMotionJudder(frames);
    let dtP95Ms = 0;
    if (frames.length > 0) {
      const dts: number[] = [];
      for (let i = 0; i < frames.length; i += 1) dts.push(frames[i]!.dtMs);
      dts.sort((a, b) => a - b);
      dtP95Ms = dts[Math.min(dts.length - 1, Math.ceil(dts.length * 0.95) - 1)]!;
    }
    const n = this._stressCostN;
    const c = this._stressCost;
    return Object.freeze({
      tag: this._stressTag,
      frames: this._stressFrames,
      durationMs: this._stressDurationMs,
      verdict: j.verdict,
      dtMedianMs: j.dtMedianMs,
      dtP95Ms,
      dtMaxMs: j.dtMaxMs,
      zeroStepShare: j.zeroStepShare,
      zoomMin: this._stressZoomMin,
      zoomMax: this._stressZoomMax,
      touchMoveEvents: this._stressTouchEvents,
      touchMoveHz: this._stressDurationMs > 0
        ? (this._stressTouchEvents * 1000) / this._stressDurationMs
        : 0,
      dragFrames: this._stressDragFrames,
      glidingFrames: this._stressGlidingFrames,
      flightFrames: this._stressFlightFrames,
      flightPeak: this._stressFlightPeak,
      hapticCount: this._stressHapticCount,
      hapticPeakHz: this._stressHapticPeakHz,
      avgTickMs: n > 0 ? c.tickMs / n : 0,
      avgDrawMs: n > 0 ? c.drawMs / n : 0,
      avgBlitMs: n > 0 ? c.blitMs / n : 0,
      avgVectorMs: n > 0 ? c.vectorMs / n : 0,
      avgIdleMs: n > 0 ? c.idleMs / n : 0,
      heapPeakBytes: this._stressHeapPeakBytes,
    });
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

// ── [WXG-T-1180 / TODO-LV-04] t_act 样本环（`__lv04` 抄录柄宿主；仅过关/失败事件驱动，非热路径）──

/** 样本环容量（诊断层常量，⛔ 不进 systems-index §3，同 `TIMER_CALM_FRAC` 判例）。 */
export const TIMING_SAMPLE_RING_MAX = 64;

/** 一条过关/失败样本（字段与 `level:cleared/failed` payload 新增键同源）。 */
export interface TimingSampleInput {
  readonly uid: string;
  readonly outcome: 'cleared' | 'failed';
  readonly elapsedMs: number;
  readonly taps: number;
  readonly actions: number;
  readonly timeTotal: number;
  readonly firstClear: boolean;
  readonly ts: number;
}

type TimingSlot = { -readonly [K in keyof TimingSampleInput]: TimingSampleInput[K] };

/**
 * 定长 64 槽预分配样本环：满则覆盖最旧；`rows()` 按旧→新输出 JSONL
 *（真机无日志通道时经 `__lv04.rows()` 单行抄录回 `production/qa/beads/timing-samples.jsonl`）。
 * 分配只在 push（事件驱动）与 rows（按需抄录），帧路径零触碰。
 */
export class TimingSampleRing {
  private readonly _slots: TimingSlot[] = [];
  private _w = 0;
  private _n = 0;

  constructor() {
    for (let i = 0; i < TIMING_SAMPLE_RING_MAX; i += 1) {
      this._slots.push({ uid: '', outcome: 'cleared', elapsedMs: 0, taps: 0, actions: 0, timeTotal: 0, firstClear: false, ts: 0 });
    }
  }

  push(s: TimingSampleInput): void {
    const slot = this._slots[this._w]!;
    slot.uid = s.uid;
    slot.outcome = s.outcome;
    slot.elapsedMs = s.elapsedMs;
    slot.taps = s.taps;
    slot.actions = s.actions;
    slot.timeTotal = s.timeTotal;
    slot.firstClear = s.firstClear;
    slot.ts = s.ts;
    this._w = (this._w + 1) % TIMING_SAMPLE_RING_MAX;
    if (this._n < TIMING_SAMPLE_RING_MAX) this._n += 1;
  }

  count(): number {
    return this._n;
  }

  clear(): void {
    this._w = 0;
    this._n = 0;
  }

  /** 旧→新 JSONL（空环 ⇒ ''）；每行可独立 `JSON.parse`。 */
  rows(): string {
    const start = this._n < TIMING_SAMPLE_RING_MAX ? 0 : this._w;
    const lines: string[] = [];
    for (let i = 0; i < this._n; i += 1) {
      lines.push(JSON.stringify(this._slots[(start + i) % TIMING_SAMPLE_RING_MAX]!));
    }
    return lines.join('\n');
  }
}
