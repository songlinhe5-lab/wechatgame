/**
 * [WXG-T-1317] 关卡耗时遥测接线单测：BeadsSinkWirePlugin 挂载契约 + HttpBatchSink 批量信封形状。
 * 链路：EventTelemetryPlugin 采 level:cleared/failed → BeadsSinkWirePlugin 按
 * `telemetryEndpoint + httpPost` 挂 HttpBatchSink → POST beads-studio `/api/telemetry/level-clear`。
 */
import { describe, expect, it } from 'vitest';
import type { AppPluginContext, DiagnosticEnvelope, TelemetrySink } from '@wxgame/framework';
import {
  BEADS_TELEMETRY_EVENTS,
  createBeadsAppPlugins,
  type BeadsDiagnosticsOptions,
} from '../src/diagnostics/beads-plugins.js';
import type { BeadsShell } from '../src/game/beads-shell.js';
import { TELEMETRY_ENDPOINT } from '../src/config/tuning.js';

const ENDPOINT = 'https://studio.example/api/telemetry/level-clear';

/** 复刻生产信封最小形状（DiagnosticEnvelope 契约：kind/name/ts/seq/sessionId/channel/buildMode/payload）。 */
const envelope = (over: Partial<DiagnosticEnvelope> = {}): DiagnosticEnvelope => ({
  kind: 'event',
  name: 'level:cleared',
  ts: 1_700_000_000_000,
  seq: 1,
  sessionId: 's-abc123',
  channel: 'wechat',
  buildMode: 'release',
  payload: { levelId: 'L00025', stars: 2, elapsedMs: 88_000 },
  ...over,
});

/** 跑 onInit 捕获挂载的 sink（dummy shell：装配期只进闭包不调用）。 */
function mountSink(opts: BeadsDiagnosticsOptions): {
  sink?: TelemetrySink;
  posts: Array<{ url: string; body: unknown; headers?: Readonly<Record<string, string>> }>;
} {
  const posts: Array<{ url: string; body: unknown; headers?: Readonly<Record<string, string>> }> = [];
  const plugins = createBeadsAppPlugins({} as unknown as BeadsShell, { debugAllowed: false, ...opts });
  let sink: TelemetrySink | undefined;
  const ctx = {
    diagnostics: { addSink: (s: TelemetrySink) => { sink = s; } },
  } as unknown as AppPluginContext;
  (plugins[0] as { onInit?(ctx: AppPluginContext): void }).onInit?.(ctx);
  return { sink, posts };
}

describe('WXG-T-1317 · 关卡耗时遥测接线（EventTelemetry → HttpBatchSink）', () => {
  it('BEADS_TELEMETRY_EVENTS 采齐 cleared/failed（先有采集才有上报）', () => {
    expect(BEADS_TELEMETRY_EVENTS).toContain('level:cleared');
    expect(BEADS_TELEMETRY_EVENTS).toContain('level:failed');
  });

  it('TELEMETRY_ENDPOINT 默认空串：未配置 ⇒ 零 sink 零请求（fail-safe）', () => {
    expect(TELEMETRY_ENDPOINT).toBe('');
    const { sink } = mountSink({ httpPost: async () => undefined });
    expect(sink).toBeUndefined();
  });

  it('endpoint+httpPost ⇒ 挂 http-batch sink；write 即按信封 POST', async () => {
    const { sink, posts } = mountSink({
      telemetryEndpoint: ENDPOINT,
      httpPost: async (url, body, headers) => {
        posts.push({ url, body, headers });
      },
    });
    expect(sink?.id).toBe('http-batch');
    const env = envelope();
    await sink!.write([env]);
    expect(posts).toEqual([
      { url: ENDPOINT, body: { sessionId: 's-abc123', channel: 'wechat', records: [env] }, headers: undefined },
    ]);
  });

  it('空批次零 POST；headers 透传；failed 信封同通道', async () => {
    const { sink, posts } = mountSink({
      telemetryEndpoint: ENDPOINT,
      telemetryHeaders: { 'x-app': 'beads' },
      httpPost: async (url, body, headers) => {
        posts.push({ url, body, headers });
      },
    });
    await sink!.write([]);
    expect(posts).toEqual([]);
    await sink!.write([envelope({ name: 'level:failed', payload: { levelId: 'L00026', elapsedMs: 40_000 } })]);
    expect(posts[0]!.headers).toEqual({ 'x-app': 'beads' });
    expect((posts[0]!.body as { records: DiagnosticEnvelope[] }).records[0]!.name).toBe('level:failed');
  });
});
