/**
 * Beads pluggable diagnostics & telemetry assembly (E4).
 * Wires framework production monitors + dev-only inspectors/exporters outside gameplay classes.
 */

import {
  DevConsolePlugin,
  ErrorMonitorPlugin,
  EventTelemetryPlugin,
  HttpBatchSink,
  MotionDiagPlugin,
  PerfTelemetryPlugin,
  type AppPlugin,
  type AppPluginContext,
  type TelemetrySink,
} from '../../framework/index';
import type { BeadsShell } from '../game/beads-shell';

export const BEADS_TELEMETRY_EVENTS: readonly string[] = [
  'level:cleared',
  'level:failed',
  'powerup:used',
  'tray:expanded',
  'meta:overlay',
  'meta:studio-import',
];

export interface BeadsDiagnosticsOptions {
  readonly debugAllowed?: boolean;
  readonly telemetryEndpoint?: string;
  readonly telemetryHeaders?: Readonly<Record<string, string>>;
  readonly httpPost?: (
    url: string,
    body: unknown,
    headers?: Readonly<Record<string, string>>,
  ) => Promise<unknown>;
  readonly autoStartMotion?: boolean;
  readonly motionAutoReportFrames?: number;
  readonly motionLog?: (line: string) => void;
  readonly readMotionPos?: () => number;
  readonly extraSinks?: readonly TelemetrySink[];
  readonly devTarget?: Record<string, unknown>;
}

function readGameSnapshotInspector(shell: BeadsShell): Record<string, string | number> {
  const s = shell.play.snapshot;
  let filled = 0;
  for (let i = 0; i < s.cells.length; i += 1) {
    if (s.cells[i]!.state === 'filled') filled += 1;
  }
  return {
    screen: shell.screen,
    phase: s.phase,
    levelIndex: s.levelIndex,
    cols: s.gridCols,
    rows: s.gridRows,
    filled,
    gridLeft: s.gridLeft,
    gridTop: s.gridTop,
    gridPitch: s.gridPitch,
    gridCell: s.gridCell,
  };
}

class BeadsSinkWirePlugin implements AppPlugin {
  readonly id = 'beads-sink-wire';

  constructor(private readonly _opts: BeadsDiagnosticsOptions) {}

  onInit(ctx: AppPluginContext): void {
    const endpoint = this._opts.telemetryEndpoint;
    const post = this._opts.httpPost ?? ctx.httpPost;
    if (endpoint && post) {
      ctx.diagnostics.addSink(
        new HttpBatchSink({
          endpoint,
          httpPost: post,
          headers: this._opts.telemetryHeaders,
        }),
      );
    }
    if (this._opts.extraSinks) {
      for (let i = 0; i < this._opts.extraSinks.length; i += 1) {
        ctx.diagnostics.addSink(this._opts.extraSinks[i]!);
      }
    }
  }
}

/**
 * Assemble the complete AppPlugin suite for `BeadsShell`:
 * - Production telemetry & error capture always included.
 * - Dev console, legacy QA debug probes, motion profiler, and bundle exporter mounted
 *   only when `debugAllowed !== false`.
 */
export function createBeadsAppPlugins(
  shell: BeadsShell,
  options: BeadsDiagnosticsOptions = {},
): AppPlugin[] {
  const plugins: AppPlugin[] = [
    new BeadsSinkWirePlugin(options),
    new ErrorMonitorPlugin(),
    new PerfTelemetryPlugin(),
    new EventTelemetryPlugin({ events: BEADS_TELEMETRY_EVENTS }),
  ];

  if (options.debugAllowed !== false) {
    const devTarget = options.devTarget ?? (globalThis as Record<string, unknown>);
    const touchDbgEnabled = (): boolean => Boolean(devTarget.__WXG_TOUCH_DEBUG);

    plugins.push(
      new MotionDiagPlugin({
        autoStart: options.autoStartMotion ?? true,
        autoReportFrames: options.motionAutoReportFrames ?? 0,
        readPos: options.readMotionPos,
        log: options.motionLog,
        mountGlobal: true,
        globalTarget: devTarget,
      }),
      new DevConsolePlugin({
        target: devTarget,
        inspectors: {
          game: () => readGameSnapshotInspector(shell),
          gesture: () => shell.play.debugGestureState(),
          replay: () => shell.replayRecorder.lastRecording ?? null,
        },
        commands: {
          hitCell: (x: unknown, y: unknown) =>
            shell.play.debugHitCell(Number(x), Number(y)),
          cellCenter: (row: unknown, col: unknown) =>
            shell.play.debugCellCenter(Number(row), Number(col)),
        },
        extraBundleData: () => {
          const rec = shell.replayRecorder.lastRecording;
          return rec ? { lastReplay: rec } : undefined;
        },
        legacyGlobals: {
          __WXG_GAME_DEBUG: () => (touchDbgEnabled() ? readGameSnapshotInspector(shell) : null),
          __WXG_HIT_DEBUG: (x: number, y: number) =>
            touchDbgEnabled() ? shell.play.debugHitCell(x, y) : null,
          __WXG_CELL_DEBUG: (row: number, col: number) =>
            touchDbgEnabled() ? shell.play.debugCellCenter(row, col) : null,
          __WXG_GESTURE_DEBUG: () =>
            touchDbgEnabled() ? shell.play.debugGestureState() : null,
        },
      }),
    );
  }

  return plugins;
}
