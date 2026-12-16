// [WXG-T-1317] 遥测两端点单测：STUDIO_DATA_DIR 隔离数据根 + 复用导出的 handle 起独立监听。
// 信封形状 = 客户端 HttpBatchSink 输出（framework core/diagnostics/sinks.ts）。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.STUDIO_DATA_DIR = mkdtempSync(join(tmpdir(), 'beads-studio-telem-'));
process.env.PORT = '0'; // 模块自身监听落临时端口，实际请求走下方独立 server

const { handle, server: moduleServer } = await import('./server.mjs');

const DATA_DIR = process.env.STUDIO_DATA_DIR;
const JSONL = join(DATA_DIR, 'telemetry', 'level-timing.jsonl');

let server;
let base;
before(async () => {
    server = createServer(handle);
    await new Promise((ok) => server.listen(0, ok));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
    server.close();
    moduleServer.close(); // 模块级监听一并关停，否则 node --test 等待开放句柄不退出
    rmSync(DATA_DIR, { recursive: true, force: true });
});

const post = async (body) => {
    const res = await fetch(`${base}/api/telemetry/level-clear`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() };
};
const envelope = (name, payload, over = {}) => ({
    kind: 'event',
    name,
    ts: 1700000000000,
    seq: 1,
    sessionId: 'sess-1',
    channel: 'wechat',
    buildMode: 'release',
    payload,
    ...over,
});
const cleared = (levelId, stars, elapsedMs, over = {}) =>
    envelope('level:cleared', {
        levelId, stars, elapsedMs, taps: 30, actions: 10, timeTotal: 90,
        firstClear: stars === 3, remaining: 5, ratio: 0.4, maxCombo: 15, maxComboTier: 1,
        ...over,
    });

test('POST 批量信封：白名单过滤 + JSONL 逐事件一行', async () => {
    const { status, json } = await post({
        sessionId: 'sess-1',
        channel: 'wechat',
        records: [
            cleared('L00025', 3, 88_000),
            cleared('L00026', 2, 120_500),
            envelope('level:failed', { levelId: 'L00027', elapsedMs: 40_000, taps: 9, actions: 3, timeTotal: 60 }, { ts: 1700000001000 }),
            cleared('bad', 3, 1_000), // levelId 非法 ⇒ rejected
            cleared('L00028', 7, 1_000), // stars 越界 ⇒ rejected
            { kind: 'perf', name: 'x', ts: 1, seq: 1, sessionId: 's', channel: 'wechat', buildMode: 'release', payload: {} }, // 非 event ⇒ rejected
        ],
    });
    assert.equal(status, 200);
    assert.deepEqual(json, { accepted: 3, rejected: 3 });
    const lines = readFileSync(JSONL, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines.length, 3);
    assert.equal(lines[0].levelId, 'L00025');
    assert.equal(lines[0].outcome, 'clear');
    assert.equal(lines[0].stars, 3);
    assert.equal(lines[0].elapsedMs, 88_000);
    assert.equal(lines[0].firstClear, true);
    assert.equal(lines[0].maxCombo, 15);
    assert.equal(lines[0].sessionId, 'sess-1');
    assert.equal(lines[2].outcome, 'fail');
    assert.equal(lines[2].stars, 0);
    assert.equal(lines[2].levelId, 'L00027');
    assert.equal(lines[2].taps, 9);
    assert.equal('firstClear' in lines[2], false, '失败行不带 firstClear');
});

test('GET 聚合：levelId×星级 count/mean/p50/p90/min/max + 过滤 + 非法参数', async () => {
    let res = await fetch(`${base}/api/telemetry/level-timing`);
    let out = await res.json();
    assert.equal(out.totalRecords, 3);
    const l25 = out.levels.find((l) => l.levelId === 'L00025');
    assert.deepEqual(l25.buckets['3'], { count: 1, meanMs: 88_000, p50Ms: 88_000, p90Ms: 88_000, minMs: 88_000, maxMs: 88_000 });
    const l27 = out.levels.find((l) => l.levelId === 'L00027');
    assert.equal(l27.buckets['0'].count, 1);
    res = await fetch(`${base}/api/telemetry/level-timing?levelId=L00025`);
    out = await res.json();
    assert.equal(out.totalRecords, 1);
    assert.deepEqual(out.levels.map((l) => l.levelId), ['L00025']);
    res = await fetch(`${base}/api/telemetry/level-timing?levelId=x`);
    assert.equal(res.status, 400);
});

test('非法请求腿：坏 JSON 400 / 空 records 400 / records 越界 400 / body 过大 413 / 清空后聚合为空', async () => {
    let r = await post('not-json');
    assert.equal(r.status, 400);
    r = await post({ sessionId: 's', channel: 'c', records: [] });
    assert.equal(r.status, 400);
    r = await post({
        sessionId: 's', channel: 'c',
        records: Array.from({ length: 201 }, (_, i) => cleared(`L${String(i).padStart(5, '0')}`, 1, 1)),
    });
    assert.equal(r.status, 400);
    r = await post({ sessionId: 'x'.repeat(70_000), channel: 'wechat', records: [cleared('L00025', 1, 1)] });
    assert.equal(r.status, 413);
    rmSync(JSONL, { force: true });
    const res = await fetch(`${base}/api/telemetry/level-timing`);
    assert.deepEqual(await res.json(), { totalRecords: 0, levels: [] });
});
