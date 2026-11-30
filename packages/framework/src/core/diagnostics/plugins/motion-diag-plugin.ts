/**
 * Frame-motion & judder diagnostic plugin (E3).
 * Decouples `MotionRecorder` / `armMotionProbe` and `__motion` debug globals from host adapters.
 */

import {
  MotionRecorder,
  judgeMotionJudder,
  type MotionFrame,
  type MotionJudder,
} from '../../performance/performance.js';
import type { AppPlugin, AppPluginContext } from '../types.js';

export interface MotionGlobalHandle {
  start(): void;
  stop(): void;
  report(): string;
  frames(): readonly MotionFrame[];
}

export interface MotionDiagPluginOptions {
  readonly capacity?: number;
  readonly autoStart?: boolean;
  readonly autoReportFrames?: number;
  readonly readPos?: () => number;
  readonly log?: (line: string) => void;
  /** Mount `globalThis.__motion` compatibility handle when `debugAllowed === true` (default true). */
  readonly mountGlobal?: boolean;
  readonly globalTarget?: Record<string, unknown>;
}

export class MotionDiagPlugin implements AppPlugin {
  readonly id = 'motion-diag';
  private readonly _capacity: number;
  private readonly _autoStart: boolean;
  private readonly _autoReportFrames: number;
  private readonly _readPos: () => number;
  private readonly _log?: (line: string) => void;
  private readonly _mountGlobal: boolean;
  private readonly _target: Record<string, unknown>;

  private _ctx: AppPluginContext | null = null;
  private _rec: MotionRecorder | null = null;
  private _seen = 0;
  private _reported = false;
  private _unsubInspector: (() => void) | null = null;
  private _globalMounted = false;

  constructor(options: MotionDiagPluginOptions = {}) {
    this._capacity = options.capacity ?? 600;
    this._autoStart = options.autoStart ?? true;
    this._autoReportFrames = options.autoReportFrames ?? 0;
    this._readPos = options.readPos ?? (() => 0);
    this._log = options.log;
    this._mountGlobal = options.mountGlobal ?? true;
    this._target = options.globalTarget ?? (globalThis as Record<string, unknown>);
  }

  onInit(ctx: AppPluginContext): void {
    this._ctx = ctx;
    if (!ctx.app.env.debugAllowed) return;

    this._unsubInspector = ctx.diagnostics.registerInspector('motion', () => this.judder());
    if (this._autoStart) this.start();

    if (this._mountGlobal) {
      const handle: MotionGlobalHandle = {
        start: (): void => this.start(),
        stop: (): void => this.stop(),
        report: (): string => this.report(),
        frames: (): readonly MotionFrame[] => this.frames(),
      };
      this._target.__motion = handle;
      this._globalMounted = true;
    }
  }

  start(): void {
    if (!this._ctx || !this._ctx.app.env.debugAllowed) return;
    if (!this._rec) {
      this._rec = new MotionRecorder(this._capacity);
    } else {
      this._rec.reset();
    }
    this._seen = 0;
    this._reported = false;
    const rec = this._rec;
    this._ctx.app.setMotionProbe((dtMs, steps, drew) => {
      rec.frame(dtMs, steps, drew, this._readPos());
      this._seen += 1;
      if (
        this._autoReportFrames > 0 &&
        !this._reported &&
        this._seen >= this._autoReportFrames
      ) {
        this._reported = true;
        const line = rec.report();
        this._ctx?.diagnostics.logger.info('motion', line);
        this._log?.(line);
      }
    });
  }

  stop(): void {
    this._ctx?.app.setMotionProbe(null);
  }

  report(): string {
    return this._rec ? this._rec.report() : 'verdict=idle n=0';
  }

  frames(): readonly MotionFrame[] {
    return this._rec ? this._rec.frames() : [];
  }

  judder(): MotionJudder {
    return judgeMotionJudder(this.frames());
  }

  onDispose(): void {
    this.stop();
    this._unsubInspector?.();
    this._unsubInspector = null;
    if (this._globalMounted) {
      delete this._target.__motion;
      this._globalMounted = false;
    }
    this._rec = null;
    this._ctx = null;
  }
}
