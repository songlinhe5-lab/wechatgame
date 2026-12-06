/**
 * `[WXG-T-1180 / TODO-LV-04]` t_act 样本采集通道单测（spec §6 验收 1/2）。三条腿：
 * ① **环腿**（纯 `TimingSampleRing`）：64 槽容量 / 满覆盖最旧 / JSONL 旧→新可解析 / clear；
 * ② **真 game 腿**（`createBeadsHarness` 真通关/真超时）：`level:cleared/failed` 新字段
 *    与 getter 逐值一致、首通/复刷 `firstClear` 判定、失败截尾样本；
 * ③ **壳腿**（真 `BeadsShell`）：`__lv04` 门控、事件入环、旧形状 payload 兜底、dispose 删柄。
 * ⛔ 无 `Math.random()`（L4）：全部定步长 / 定时间戳。
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    Viewport,
    createRng,
    type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type Lv04Handle } from '../src/game/beads-shell.js';
import { TimingSampleRing, TIMING_SAMPLE_RING_MAX, type TimingSampleInput } from '../src/diagnostics/shell-perf-probe.js';
import {
    advancePastClearWave,
    createBeadsHarness,
    firstEmptyCell,
    placeColor,
    simpleTestLevel,
} from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';

function lv04(): Lv04Handle | undefined {
    return (globalThis as Record<string, unknown>).__lv04 as Lv04Handle | undefined;
}

afterEach(() => {
    delete (globalThis as Record<string, unknown>).__lv04;
});

// ── ① 环腿：容量 / 覆盖序 / JSONL / clear ────────────────────────────────────

function sample(i: number): TimingSampleInput {
    return { uid: `L${i}`, outcome: 'cleared', elapsedMs: i * 1000, taps: i, actions: i, timeTotal: 300, firstClear: true, ts: i };
}

describe('TimingSampleRing（WXG-T-1180 环腿）', () => {
    it('空环 ⇒ count 0 / rows 空串；未满时旧→新序', () => {
        const ring = new TimingSampleRing();
        expect(ring.count()).toBe(0);
        expect(ring.rows()).toBe('');
        ring.push(sample(1));
        ring.push(sample(2));
        expect(ring.count()).toBe(2);
        const rows = ring.rows().split('\n').map((l) => JSON.parse(l) as TimingSampleInput);
        expect(rows.map((r) => r.uid)).toEqual(['L1', 'L2']);
    });

    it(`满 ${TIMING_SAMPLE_RING_MAX} 覆盖最旧：70 push ⇒ count 64、首行 L7、末行 L70`, () => {
        const ring = new TimingSampleRing();
        for (let i = 1; i <= 70; i += 1) ring.push(sample(i));
        expect(ring.count()).toBe(TIMING_SAMPLE_RING_MAX);
        const rows = ring.rows().split('\n').map((l) => JSON.parse(l) as TimingSampleInput);
        expect(rows.length).toBe(TIMING_SAMPLE_RING_MAX);
        expect(rows[0]!.uid).toBe('L7'); // 1–6 已被覆盖
        expect(rows[rows.length - 1]!.uid).toBe('L70');
        expect(rows[0]!.elapsedMs).toBe(7000); // 逐字段随槽覆写，无残影
    });

    it('clear() 归零后可复用；rows() 每行独立可解析', () => {
        const ring = new TimingSampleRing();
        ring.push(sample(1));
        ring.clear();
        expect(ring.count()).toBe(0);
        expect(ring.rows()).toBe('');
        ring.push(sample(2));
        expect(JSON.parse(ring.rows()).uid).toBe('L2');
    });
});

// ── ② 真 game 腿：payload 与 getter 逐值一致 / firstClear / 失败截尾 ─────────

/** 直投正确色填满全盘（stars-tier 同法：noAssemble 空盘）：同步触发过关，无额外计时。 */
function fillBoard(game: BeadsGame): void {
    let guard = 0;
    for (let cell = firstEmptyCell(game); cell; cell = firstEmptyCell(game)) {
        expect(placeColor(game, game.grid.requiredColor(cell.row, cell.col), cell.row, cell.col)).toBe(true);
        if (++guard > 500) throw new Error('fillBoard: ran away');
    }
}

interface ClearedPayload {
    levelId: string; remaining: number; ratio: number; stars: number;
    elapsedMs: number; taps: number; actions: number; timeTotal: number; firstClear: boolean;
}
interface FailedPayload { levelId: string; elapsedMs: number; taps: number; actions: number; timeTotal: number }

describe('level:cleared/failed 样本字段（WXG-T-1180 真 game 腿）', () => {
    it('首通：五字段与发射时刻 getter 逐值一致，firstClear=true；复刷 firstClear=false', () => {
        const levels = [simpleTestLevel({ time: 40 })];
        const saveKey = 'wxgame.beads.test.lv04.first';
        const h1 = createBeadsHarness({ levels, saveKey, noAssemble: true });
        // 发射时刻快照：`_countAction` 在 `placeSelected`（内含 level:cleared 发射）返回
        // 后的汇合点才计末珠 ⇒ payload.actions = 发射瞬时值（比终局 getter 少 1，真链同源）。
        const atEmitBox: { v: { elapsedMs: number; taps: number; actions: number } | null } = { v: null };
        h1.events.on('level:cleared', () => {
            atEmitBox.v = { elapsedMs: h1.game.elapsedPlayingMs, taps: h1.game.tapsThisLevel, actions: h1.game.actionsThisLevel };
        });
        h1.advance(2); // 有效对局时长 > 0
        fillBoard(h1.game);
        expect(h1.game.phase).toBe('level-clear');
        const p = h1.last<ClearedPayload>('level:cleared')!;
        expect(atEmitBox.v).not.toBeNull();
        const atEmit = atEmitBox.v!;
        expect(p.elapsedMs).toBe(atEmit.elapsedMs);
        expect(p.elapsedMs).toBeGreaterThan(0);
        expect(p.taps).toBe(atEmit.taps);
        expect(p.actions).toBe(atEmit.actions);
        // 钉住滞后语义：末珠在发射后才入计 ⇒ 终局 getter = 发射值 + 1。
        expect(h1.game.actionsThisLevel).toBe(atEmit.actions + 1);
        expect(p.timeTotal).toBe(40);
        expect(p.firstClear).toBe(true);
        // 复刷（共享存档重进 = 已有星历史）⇒ firstClear=false。
        advancePastClearWave(h1);
        const h2 = createBeadsHarness({ levels, saveKey, noAssemble: true, storage: h1.storage });
        fillBoard(h2.game);
        expect(h2.last<ClearedPayload>('level:cleared')!.firstClear).toBe(false);
    });

    it('超时失败：截尾样本四字段齐，timeTotal=关表 time', () => {
        const h = createBeadsHarness({ levels: [simpleTestLevel({ time: 30 })], saveKey: 'wxgame.beads.test.lv04.fail', noAssemble: true });
        h.advance(31); // 烧穿 30s 倒计时（关表校验下限 time ≥ 30）
        expect(h.game.phase).toBe('game-over');
        const p = h.last<FailedPayload>('level:failed')!;
        expect(p.elapsedMs).toBe(h.game.elapsedPlayingMs);
        expect(p.elapsedMs).toBeGreaterThan(0);
        expect(p.taps).toBe(h.game.tapsThisLevel);
        expect(p.actions).toBe(h.game.actionsThisLevel);
        expect(p.timeTotal).toBe(30);
    });
});

// ── ③ 壳腿：__lv04 门控 / 入环 / 兜底 / dispose ──────────────────────────────

function shellRig(debugAllowed?: boolean): { shell: ReturnType<typeof createBeadsShell>; events: EventBus; clock: () => number } {
    let now = 5_000;
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const clock = (): number => now;
    const events = new EventBus();
    const services: GameServices = {
        events,
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage: platform.createStorage(),
        rng: createRng('lv04'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
        ...(debugAllowed === undefined ? {} : { env: { mode: debugAllowed ? 'dev' : 'release', debugAllowed } }),
    };
    const shell = createBeadsShell({
        clock,
        metaKey: 'wxgame.beads.test.lv04.meta',
        play: { saveKey: 'wxgame.beads.test.lv04.play' },
        initialScreen: 'play',
    });
    shell.init(services);
    now += 100; // 让样本 ts 与构造时刻可区分
    return { shell, events, clock };
}

describe('__lv04 壳层接线与门控（WXG-T-1180 壳腿）', () => {
    it('过关/失败事件入环：rows() 逐行可解析、字段透传、ts 取壳时钟', () => {
        const r = shellRig();
        const h = lv04()!;
        expect(h).toBeTruthy();
        expect(h.count()).toBe(0);
        r.events.emit('level:cleared', {
            levelId: 'L00012', remaining: 10, ratio: 0.9, stars: 3,
            elapsedMs: 82_000, taps: 130, actions: 120, timeTotal: 210, firstClear: true,
        });
        r.events.emit('level:failed', { levelId: 'L00059', elapsedMs: 300_000, taps: 90, actions: 80, timeTotal: 300 });
        expect(h.count()).toBe(2);
        const rows = h.rows().split('\n').map((l) => JSON.parse(l) as TimingSampleInput);
        expect(rows[0]).toEqual({
            uid: 'L00012', outcome: 'cleared', elapsedMs: 82_000, taps: 130, actions: 120,
            timeTotal: 210, firstClear: true, ts: r.clock(),
        });
        expect(rows[1]).toEqual({
            uid: 'L00059', outcome: 'failed', elapsedMs: 300_000, taps: 90, actions: 80,
            timeTotal: 300, firstClear: false, ts: r.clock(),
        });
        h.clear();
        expect(h.count()).toBe(0);
        expect(h.rows()).toBe('');
        r.shell.dispose();
    });

    it('旧形状 payload（无新字段）⇒ 兜底 0/false 不崩', () => {
        const r = shellRig();
        r.events.emit('level:cleared', { levelId: '1', stars: 3, remaining: 40 });
        r.events.emit('level:failed', { levelId: '2' });
        const rows = lv04()!.rows().split('\n').map((l) => JSON.parse(l) as TimingSampleInput);
        expect(rows[0]).toEqual({ uid: '1', outcome: 'cleared', elapsedMs: 0, taps: 0, actions: 0, timeTotal: 0, firstClear: false, ts: r.clock() });
        expect(rows[1]!.uid).toBe('2');
        r.shell.dispose();
    });

    it('debugAllowed=false ⇒ 零挂载零订阅', () => {
        const r = shellRig(false);
        expect(lv04()).toBeUndefined();
        r.events.emit('level:cleared', { levelId: '1', stars: 3, remaining: 40 });
        expect(lv04()).toBeUndefined();
        r.shell.dispose();
    });

    it('dispose() 清除全局柄；后继 shell 的柄不被误删', () => {
        const r = shellRig();
        expect(lv04()).toBeTruthy();
        r.shell.dispose();
        expect(lv04()).toBeUndefined();
        const r2 = shellRig();
        const handle2 = lv04();
        expect(handle2).toBeTruthy();
        r.shell.dispose(); // 旧 shell 二次 dispose ⇒ 不动新柄
        expect(lv04()).toBe(handle2);
        r2.shell.dispose();
        expect(lv04()).toBeUndefined();
    });
});