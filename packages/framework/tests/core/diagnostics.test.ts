import { describe, expect, it, vi } from 'vitest';
import {
  App,
  BreadcrumbTracker,
  ConsoleSink,
  DevConsolePlugin,
  DiagnosticsHub,
  ErrorMonitorPlugin,
  EventTelemetryPlugin,
  HttpBatchSink,
  Logger,
  MemorySink,
  MotionDiagPlugin,
  PerfTelemetryPlugin,
  PlatformAnalyticsSink,
  PluginHost,
  RingBuffer,
  TelemetryPipeline,
  createRng,
  type AppPlugin,
  type Game,
  type GameServices,
} from '../../src/index.js';
import { NodePlatform } from '../../src/platform/node.js';

function createDummyGame(): { game: Game; triggerPause?: () => void } {
  let services: GameServices | null = null;
  return {
    game: {
      id: 'dummy',
      init(s: GameServices): void {
        services = s;
      },
      update(): void {},
      buildRenderModel(builder): void {
        builder.begin();
        builder.rect(0, 0, 10, 10, { fill: '#112233' });
        builder.end();
      },
      dispose(): void {
        void services;
      },
    },
  };
}

describe('Diagnostics core (E1–E3)', () => {
  it('RingBuffer wraps cleanly without reallocation and tracks droppedCount', () => {
    const rb = new RingBuffer<number>(3);
    rb.push(1);
    rb.push(2);
    rb.push(3);
    rb.push(4);
    rb.push(5);

    expect(rb.size).toBe(3);
    expect(rb.droppedCount).toBe(2);
    expect(rb.toArray()).toEqual([3, 4, 5]);
    expect(rb.toArray(2)).toEqual([4, 5]);
    rb.clear();
    expect(rb.size).toBe(0);
    expect(rb.droppedCount).toBe(0);
  });

  it('Logger respects minLevel & tagFilter while keeping bounded history', () => {
    let now = 1000;
    const logger = new Logger({
      capacity: 4,
      minLevel: 'warn',
      tagFilter: new Set(['net', 'ads']),
      clock: () => now++,
    });

    logger.debug('net', 'ignored debug');
    logger.info('ads', 'ignored info');
    logger.warn('other', 'ignored tag');
    logger.warn('net', 'slow req', { ms: 420 });
    logger.error('ads', 'ad failed', { code: 1004 });

    const entries = logger.entries();
    expect(entries).toHaveLength(2);
    expect(entries[0]!.tag).toBe('net');
    expect(entries[1]!.level).toBe('error');
  });

  it('BreadcrumbTracker records bounded ordered trail', () => {
    let ts = 10;
    const bc = new BreadcrumbTracker({ capacity: 2, clock: () => ts++ });
    bc.record('ui', 'open-settings');
    bc.record('game', 'start-level', { level: 3 });
    bc.record('game', 'clear-level', { stars: 3 });

    expect(bc.snapshot()).toEqual([
      { ts: 11, category: 'game', message: 'start-level', data: { level: 3 } },
      { ts: 12, category: 'game', message: 'clear-level', data: { stars: 3 } },
    ]);
  });

  it('TelemetryPipeline redacts secrets, deduplicates errors, samples, and retries failed batches via Storage', async () => {
    const platform = new NodePlatform();
    const storage = platform.createStorage();
    let now = 5000;
    let shouldFail = true;
    const delivered: unknown[] = [];

    const pipeline = new TelemetryPipeline({
      batchSize: 2,
      flushIntervalMs: 1000,
      dedupeWindowMs: 2000,
      sampleRate: 1,
      storage,
      rng: createRng(1),
      clock: () => now,
      sinks: [
        {
          id: 'flaky',
          write(records) {
            if (shouldFail) return Promise.reject(new Error('offline'));
            for (const r of records) delivered.push(r);
            return Promise.resolve();
          },
        },
      ],
    });

    // Error deduplication + redaction
    expect(
      pipeline.enqueue({
        kind: 'error',
        name: 'crash',
        ts: now,
        seq: 1,
        sessionId: 's1',
        channel: 'node',
        buildMode: 'dev',
        payload: { message: 'boom', token: 'secret-jwt', nested: { openid: 'u123' } },
      }),
    ).toBe(true);
    expect(
      pipeline.enqueue({
        kind: 'error',
        name: 'crash',
        ts: now + 500,
        seq: 2,
        sessionId: 's1',
        channel: 'node',
        buildMode: 'dev',
        payload: { message: 'boom' },
      }),
    ).toBe(false);

    // Trigger batch flush -> fails and persists into storage
    pipeline.enqueue({
      kind: 'event',
      name: 'level:cleared',
      ts: now + 600,
      seq: 3,
      sessionId: 's1',
      channel: 'node',
      buildMode: 'dev',
      payload: { stars: 3 },
    });
    await new Promise((r) => setTimeout(r, 0));

    expect(delivered).toHaveLength(0);
    expect(storage.get('wxgame.diagnostics.pending')).toBeTruthy();

    // New session restores pending & delivers once online
    shouldFail = false;
    const restoredCount = pipeline.restorePending();
    expect(restoredCount).toBe(2);
    await pipeline.flush();

    expect(delivered).toHaveLength(2);
    const first = delivered[0] as { payload: { token: string; nested: { openid: string } } };
    expect(first.payload.token).toBe('[REDACTED]');
    expect(first.payload.nested.openid).toBe('[REDACTED]');
  });

  it('PluginHost isolates throwing plugins from crashing the game loop', () => {
    const errs: string[] = [];
    const okTick = vi.fn();
    const host = new PluginHost(
      [
        {
          id: 'bad',
          onBeforeTick() {
            throw new Error('plugin boom');
          },
        },
        {
          id: 'good',
          onBeforeTick: okTick,
        },
      ],
      (id, hook) => errs.push(`${id}:${hook}`),
    );

    const platform = new NodePlatform();
    const app = new App({ game: createDummyGame().game, platform });
    const hub = new DiagnosticsHub('node', { mode: 'dev', debugAllowed: true });
    host.initAll({
      app: {
        platformInfo: platform.info,
        env: { mode: 'dev', debugAllowed: true },
        getPerformance: () => undefined,
        readDrawCost: () => null,
        setMotionProbe: () => {},
      },
      services: app.services,
      diagnostics: hub,
    });

    expect(() => host.beforeTick(1 / 60)).not.toThrow();
    expect(errs).toEqual(['bad:onBeforeTick']);
    expect(okTick).toHaveBeenCalledTimes(1);
    app.dispose();
  });

  it('Sinks forward analytics & HTTP POST cleanly', async () => {
    const track = vi.fn();
    const reportError = vi.fn();
    const post = vi.fn().mockResolvedValue({ ok: true });
    const consoleSpy = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

    const analyticsSink = new PlatformAnalyticsSink({ track, reportError });
    const httpSink = new HttpBatchSink({ endpoint: 'https://log.test/ingest', httpPost: post });
    const consoleSink = new ConsoleSink({ printer: consoleSpy, minLevel: 'debug' });
    const memSink = new MemorySink(10);

    const records = [
      {
        kind: 'event' as const,
        name: 'powerup:used',
        ts: 100,
        seq: 1,
        sessionId: 's-1',
        channel: 'douyin' as const,
        buildMode: 'release' as const,
        payload: { type: 'windowRestore', nested: { skip: true } },
      },
      {
        kind: 'error' as const,
        name: 'host-error',
        ts: 101,
        seq: 2,
        sessionId: 's-1',
        channel: 'douyin' as const,
        buildMode: 'release' as const,
        payload: { message: 'syntax boom' },
      },
    ];

    analyticsSink.write(records);
    expect(track).toHaveBeenCalledWith('powerup:used', { type: 'windowRestore' });
    expect(reportError).toHaveBeenCalledWith('syntax boom', expect.objectContaining({ channel: 'douyin' }));

    await httpSink.write(records);
    expect(post).toHaveBeenCalledWith(
      'https://log.test/ingest',
      { sessionId: 's-1', channel: 'douyin', records },
      undefined,
    );

    consoleSink.write(records);
    expect(consoleSpy.log).toHaveBeenCalledTimes(1);
    expect(consoleSpy.error).toHaveBeenCalledTimes(1);

    memSink.write(records);
    expect(memSink.records()).toHaveLength(2);
  });

  it('App wires ErrorMonitorPlugin, PerfTelemetryPlugin, EventTelemetryPlugin, MotionDiagPlugin, and DevConsolePlugin', async () => {
    const sink = new MemorySink(50);
    const devTarget: Record<string, unknown> = {};
    const post = vi.fn().mockResolvedValue({ ok: true });
    const platform = new NodePlatform();
    platform.httpPost = post;

    let app: App | null = null;
    const sinkInstaller: AppPlugin = {
      id: 'test-sink',
      onInit(ctx) {
        ctx.diagnostics.addSink(sink);
      },
    };

    const { game } = createDummyGame();
    app = new App({
      game,
      platform,
      buildEnv: { mode: 'dev', debugAllowed: true, version: '1.2.3' },
      plugins: [
        sinkInstaller,
        new ErrorMonitorPlugin(),
        new PerfTelemetryPlugin({ intervalMs: 500, stallThresholdMs: 40 }),
        new EventTelemetryPlugin({ events: ['level:cleared'] }),
        new MotionDiagPlugin({ autoStart: true, mountGlobal: true, globalTarget: devTarget }),
        new DevConsolePlugin({
          target: devTarget,
          inspectors: { ping: () => ({ ok: true }) },
          commands: { echo: (v: unknown) => v },
        }),
      ],
    });
    app.onRender = () => {};
    app.startHostDriven();

    // 1. Event telemetry & breadcrumb
    app.events.emit('level:cleared', { levelId: '1', stars: 3 });

    // 2. Perf telemetry window with a stall frame (>40ms)
    for (let i = 0; i < 29; i += 1) app.tick(1 / 60);
    app.tick(0.06); // 60ms stall crosses 500ms window

    // 3. Error monitor + breadcrumb capture + auto flush
    app.events.emit('system:error', { message: 'test fatal', stack: 'at line 1' });
    await new Promise((r) => setTimeout(r, 0));

    const records = sink.records();
    expect(records.some((r) => r.kind === 'event' && r.name === 'level:cleared')).toBe(true);
    const perfRec = records.find((r) => r.kind === 'perf');
    expect(perfRec).toBeTruthy();
    expect(perfRec!.payload.stallCount).toBe(1);
    const errRec = records.find((r) => r.kind === 'error');
    expect(errRec).toBeTruthy();
    expect((errRec!.payload.recentBreadcrumbs as unknown[]).length).toBeGreaterThanOrEqual(1);

    // 4. DevConsolePlugin & MotionDiagPlugin API + clean teardown
    const dev = devTarget.__WXG_DEV__ as {
      inspect: (id?: string) => unknown;
      exportBundle: () => { meta: { version?: string }; inspectors: Record<string, unknown> };
      run: (cmd: string, ...args: unknown[]) => unknown;
    };
    expect(dev).toBeTruthy();
    expect(dev.inspect('ping')).toEqual({ ok: true });
    expect(dev.run('echo', 'hi')).toBe('hi');
    const bundle = dev.exportBundle();
    expect(bundle.meta.version).toBe('1.2.3');
    expect(bundle.inspectors.motion).toBeTruthy();
    expect(devTarget.__motion).toBeTruthy();

    app.dispose();
    expect(devTarget.__WXG_DEV__).toBeUndefined();
    expect(devTarget.__motion).toBeUndefined();
  });

  it('does NOT mount DevConsolePlugin or MotionDiagPlugin globals when debugAllowed is false', () => {
    const devTarget: Record<string, unknown> = {};
    const app = new App({
      game: createDummyGame().game,
      platform: new NodePlatform(),
      buildEnv: { mode: 'release', debugAllowed: false },
      plugins: [
        new MotionDiagPlugin({ autoStart: true, mountGlobal: true, globalTarget: devTarget }),
        new DevConsolePlugin({ target: devTarget }),
      ],
    });
    app.startHostDriven();

    expect(devTarget.__WXG_DEV__).toBeUndefined();
    expect(devTarget.__motion).toBeUndefined();
    expect(app.motionProbe).toBeNull();
    app.dispose();
  });
});
