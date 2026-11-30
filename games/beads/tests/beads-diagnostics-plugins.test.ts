import { describe, expect, it, vi } from 'vitest';
import { App, MemorySink, type AppPlugin } from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsAppPlugins } from '../src/diagnostics/beads-plugins.js';
import { ShellPerfProbe } from '../src/diagnostics/shell-perf-probe.js';
import { createBeadsShell } from '../src/game/beads-shell.js';
import type { UiDebugState } from '../src/ui/ui-host.js';

function makeEmptyUiDebug(): UiDebugState {
  return {
    enabled: true,
    frameMs: 0,
    drawMs: 0,
    paintCalls: 0,
    commands: 0,
    phase: 'playing',
    level: '1',
    detail: '',
    tickMs: 0,
    engineDrawMs: 0,
    idleMs: 0,
    expanded: true,
    debugFlags: 0,
    breakdown: {
      vectorMs: 0,
      blitMs: 0,
      textMs: 0,
      scopeMs: 0,
      vectorCalls: 0,
      blitCalls: 0,
      textCalls: 0,
    },
  };
}

describe('Beads pluggable diagnostics & ShellPerfProbe (E4)', () => {
  it('mounts beads dev inspectors, legacy aliases, and HttpBatchSink cleanly in dev mode', async () => {
    const sink = new MemorySink(50);
    const devTarget: Record<string, unknown> = {};
    const post = vi.fn().mockResolvedValue({ ok: true });
    const platform = new NodePlatform();
    platform.httpPost = post;

    const shell = createBeadsShell({ initialScreen: 'menu' });
    const sinkWire: AppPlugin = {
      id: 'wire-mem-sink',
      onInit(ctx) {
        ctx.diagnostics.addSink(sink);
      },
    };

    const app = new App({
      game: shell,
      platform,
      buildEnv: { mode: 'dev', debugAllowed: true },
      plugins: [
        sinkWire,
        ...createBeadsAppPlugins(shell, {
          debugAllowed: true,
          telemetryEndpoint: 'https://telemetry.local/beads',
          devTarget,
          autoStartMotion: false,
        }),
      ],
    });
    app.startHostDriven();

    // Open settings -> emits meta:overlay captured by EventTelemetryPlugin + breadcrumbs
    shell.startGame();
    app.tick(1 / 60);
    app.events.emit('level:cleared', { levelId: 'L00001', stars: 3, remaining: 30 });
    await app.diagnostics.flush();

    expect(post).toHaveBeenCalledTimes(1);
    const records = sink.records();
    expect(records.some((r) => r.name === 'level:cleared')).toBe(true);

    // DevConsolePlugin unified API & legacy __WXG_GAME_DEBUG alias
    const dev = devTarget.__WXG_DEV__ as {
      inspect: (id?: string) => Record<string, unknown>;
      run: (cmd: string, ...args: unknown[]) => unknown;
    };
    expect(dev).toBeTruthy();
    expect(dev.inspect('game')).toEqual(expect.objectContaining({ levelIndex: 0 }));
    expect(dev.run('hitCell', 0, 0)).toBeNull();

    const legacyGameDbg = devTarget.__WXG_GAME_DEBUG as () => unknown;
    expect(legacyGameDbg()).toBeNull();
    devTarget.__WXG_TOUCH_DEBUG = true;
    expect(legacyGameDbg()).toEqual(expect.objectContaining({ levelIndex: 0 }));

    app.dispose();
    expect(devTarget.__WXG_DEV__).toBeUndefined();
    expect(devTarget.__WXG_GAME_DEBUG).toBeUndefined();
    expect(devTarget.__motion).toBeUndefined();
  });

  it('omits all dev globals in release mode (debugAllowed = false) while keeping production telemetry active', async () => {
    const devTarget: Record<string, unknown> = {};
    const sink = new MemorySink(20);
    const shell = createBeadsShell({ initialScreen: 'menu' });

    const app = new App({
      game: shell,
      platform: new NodePlatform(),
      buildEnv: { mode: 'release', debugAllowed: false },
      plugins: [
        ...createBeadsAppPlugins(shell, {
          debugAllowed: false,
          devTarget,
          extraSinks: [sink],
        }),
      ],
    });
    app.startHostDriven();

    app.events.emit('system:error', { message: 'release err' });
    await new Promise((r) => setTimeout(r, 0));

    expect(devTarget.__WXG_DEV__).toBeUndefined();
    expect(devTarget.__WXG_GAME_DEBUG).toBeUndefined();
    expect(devTarget.__motion).toBeUndefined();
    expect(sink.records().some((r) => r.kind === 'error')).toBe(true);

    app.dispose();
  });

  it('ShellPerfProbe records drag sampling & freezes summary on release', () => {
    const probe = new ShellPerfProbe();
    const out = makeEmptyUiDebug();

    probe.sampleFrame(16.7, true, 1, 100, () => null);
    probe.sampleFrame(16.7, true, 1, 105, () => null);
    probe.applyToDebugState(out, true);
    expect(out.detail).toBe('拖动采集中 2 帧');

    probe.sampleFrame(16.7, false, 1, 105, () => null);
    probe.applyToDebugState(out, true);
    expect(out.detail).toContain('拖 ');

    probe.applyToDebugState(out, false);
    expect(out.heapUsedBytes).toBe(0);
    expect(out.heapTotalBytes).toBe(0);
  });

  it('exposes read-only boardCameraOffsetX without touching internal _board field', () => {
    const shell = createBeadsShell({ initialScreen: 'play' });
    const app = new App({
      game: shell,
      platform: new NodePlatform(),
    });
    app.startHostDriven();
    app.tick(1 / 60);
    expect(typeof shell.play.boardCameraOffsetX).toBe('number');
    expect(Number.isFinite(shell.play.boardCameraOffsetX)).toBe(true);
    app.dispose();
  });
});
