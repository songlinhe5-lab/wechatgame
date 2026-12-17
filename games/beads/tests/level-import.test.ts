import { describe, expect, it } from 'vitest';
import {
    boardStats,
    draftToLevel,
    estimateLevelTime,
    fetchResults,
    importLatest,
    measuredLevelTime,
    measuredLevelTimeByFlow,
    measuredLevelTimeByTaps,
    studioUrl,
    tierStepBudget,
    type LevelDraft,
} from '../src/game/level-import.js';
import { DEMO_LEVEL_COUNT, LEVEL_TIME_MAX, LEVEL_TIME_MIN } from '../src/config/tuning.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';
import { createBeadsShell } from '../src/game/beads-shell.js';

/**
 * WXG-T-179 续作 · beads-studio 在线导入（`src/game/level-import.ts`）。
 *
 * 判据点：转换**不得放宽 BOOT 校验**（草案不合规 ⇒ 只回错误、不产关卡），
 * `time: null` 按静态兜底补齐，以及 `play.importLevel` 追加进表 + 跳关。
 */

const SWAPS = [
    [0, 0, 0, 1],
    [1, 0, 1, 1],
    [2, 0, 2, 1],
] as const;

function draftOf(over: Partial<LevelDraft> = {}): LevelDraft {
    const lv = simpleTestLevel();
    return {
        cols: lv.cols,
        rows: lv.rows,
        time: null,
        decoys: [],
        swaps: SWAPS.map((s) => [...s]) as unknown as LevelDraft['swaps'],
        // 新建草案 uid='' ⇒ 收紧下限 4；夹具用 4 色盘（本批 3→4），SWAPS 的 (r,0)↔(r,1) 仍异色。
        pattern: ['123412', '123412', '123412', '123412', '123412'],
        ...over,
    };
}

describe('WXG-T-179 · level-import 转换与定价', () => {
    it('measuredLevelTime：步数 × SEC_PER_STEP ÷ 2★系数（公式 v0.5）—— 锚值 / clamp / 非法输入', () => {
        // 锚：109 个批量动作 × 3.0s ⇒ need = ceil(327) = 327s ⇒ ÷0.80 再 ceil = **409s**（1★ 时钟）。
        // difficulty 分母 = `LEVEL_TIME_MAX`（§3.5 v2.13 收敛 1200 ⇒ round(100×409/900) = 45；旧 1200 档为 34、2500 档为 16，D 不可跨档比较）。
        expect(measuredLevelTime(109)).toEqual({ time: 409, difficulty: 45, clamped: false });
        // `ceil` 的保证：2★ 档预算**恒 ≥** 定价步数（改 round 就会把边沿关判成「2★ 拿不到」）。
        expect(tierStepBudget(measuredLevelTime(109).time, 2)).toBeGreaterThanOrEqual(109);
        expect(tierStepBudget(546, 3)).toBe(109); // 全局 0.60 ⇒ 328s ⇒ 109 步
        expect(tierStepBudget(546, 3, [1, 0.8, 0.4176])).toBe(76); // 单关 0.4176 ⇒ 228s ⇒ 76 步
        expect(measuredLevelTime(5).time).toBe(LEVEL_TIME_MIN); // ceil(15)/0.80=19 ⇒ 钳到下限 30
        expect(measuredLevelTime(1480).time).toBe(LEVEL_TIME_MAX); // ceil(4440)/0.80 ⇒ 钳到上限
        // 非法输入 ⇒ 0 步 ⇒ 下限（不产生 NaN 倒计时：NaN 永不到零 = 失败条件永不触发）
        expect(measuredLevelTime(Number.NaN).time).toBe(LEVEL_TIME_MIN);
        expect(measuredLevelTime(-5).time).toBe(LEVEL_TIME_MIN);
    });

    it('measuredLevelTimeByTaps：点击数 × 难度档秒/点击 ÷ 2★系数 + 豆数保底（2026-12-02 第一稿）', () => {
        // 锚：taps=109、中等档 1.00 s/点击 ⇒ need = 109s ÷ 0.80 = 137s。
        // difficulty 分母随 §3.5 v2.13 顶值 900 ⇒ round(100×137/900) = 15（旧 1200 档为 11、2500 档为 5）。
        expect(measuredLevelTimeByTaps(109, 1)).toEqual({ time: 137, difficulty: 15, clamped: false });
        // 简单档更紧、超难档更宽；传入大 beadCount 时按豆数保底托起（L00012 182 颗 × 0.62 = 113s）
        expect(measuredLevelTimeByTaps(109, 0).time).toBe(130); // ceil(103.55)=104 ÷ 0.80 = 130
        expect(measuredLevelTimeByTaps(109, 3).time).toBe(169); // ceil(134.07)=135 ÷ 0.80 = 169
        expect(measuredLevelTimeByTaps(65, 0, 182).time).toBe(113); // 豆数保底 182×0.62=113s > 78s
        // clamp：非法/极小 ⇒ 下限；超大盘 ⇒ 上限
        expect(measuredLevelTimeByTaps(5, 1).time).toBe(LEVEL_TIME_MIN);
        expect(measuredLevelTimeByTaps(Number.NaN, 1).time).toBe(LEVEL_TIME_MIN);
        expect(measuredLevelTimeByTaps(3000, 3).time).toBe(LEVEL_TIME_MAX);
    });

    it('measuredLevelTimeByFlow（P1 双分量心流模型）：三档严格递减 / 近色与缩放单调 / 物理下界与极值保护', () => {
        const normal = measuredLevelTimeByFlow({
            taps: 140,
            steps12: 65,
            steps24: 48,
            tier: 1,
            base: 24,
            cEff: 5.5,
            closePairs25: 0,
        });
        expect(normal.clamped).toBe(false);
        expect(normal.time).toBeGreaterThanOrEqual(LEVEL_TIME_MIN);
        expect(normal.time).toBeLessThanOrEqual(LEVEL_TIME_MAX);
        expect(normal.t3).toBeLessThan(normal.t2);
        expect(normal.t2).toBeLessThan(normal.time);
        expect(normal.starTierK[0]).toBe(1);
        expect(normal.starTierK[1]).toBeLessThan(1);
        expect(normal.starTierK[2]).toBeLessThan(normal.starTierK[1]);
        expect(normal.starTierK[2]).toBeGreaterThan(0);

        // 近色与大画布倍率使 T2 单调上升
        const harder = measuredLevelTimeByFlow({
            taps: 140,
            steps12: 65,
            steps24: 48,
            tier: 1,
            base: 42,
            cEff: 5.5,
            closePairs25: 4,
        });
        expect(harder.t2).toBeGreaterThan(normal.t2);

        // 3★ 人类物理操作下界与至少 max(6, round(0.10*T2)) 档差保护
        const highTap = measuredLevelTimeByFlow({
            taps: 420,
            steps12: 95,
            steps24: 75,
            tier: 3,
            base: 48,
            cEff: 12.0,
            closePairs25: 3,
        });
        expect(highTap.t2 - highTap.t3).toBeGreaterThanOrEqual(Math.max(6, Math.round(0.1 * highTap.t2)));

        // 非法极小输入与超大极值输入均保底合法、不产 NaN、starTierK 仍严格递减
        const tiny = measuredLevelTimeByFlow({
            taps: Number.NaN,
            steps12: -10,
            tier: 0,
            base: 0,
            cEff: 0,
        });
        expect(tiny.time).toBeGreaterThanOrEqual(LEVEL_TIME_MIN);
        expect(tiny.starTierK[0]).toBe(1);
        expect(tiny.starTierK[2]).toBeGreaterThan(0);
        expect(tiny.starTierK[2]).toBeLessThan(tiny.starTierK[1]);

        const huge = measuredLevelTimeByFlow({
            taps: 5000,
            steps12: 1800,
            steps24: 1500,
            tier: 3,
            base: 64,
            cEff: 16,
            closePairs25: 10,
        });
        expect(huge.clamped).toBe(true);
        expect(huge.time).toBe(LEVEL_TIME_MAX);
        expect(huge.t3).toBeLessThan(huge.t2);
        expect(huge.t2).toBeLessThan(huge.time);
    });

    it('estimateLevelTime（静态兜底）= round(M×0.8) 步，与实测共用 clamp 出口；N/C/A 不再影响时长', () => {
        const a = estimateLevelTime({ fillable: 200, colors: 3, adjRate: 0.5, misplaced: 8 });
        // v0.1 的三因子（f_N/f_C/g_A）已作废：同 M 不同 N/C/A ⇒ 同时长
        expect(estimateLevelTime({ fillable: 900, colors: 10, adjRate: 0.0, misplaced: 8 })).toEqual(a);
        expect(a).toEqual(measuredLevelTime(6)); // round(8 × 0.8) = 6 步 ⇒ 钳到下限
        // 钳到上限需 steps × 1.69 > LEVEL_TIME_MAX（v2.13 现 1200 ⇒ >710 步）：M=2000 ⇒ 1600 步 ⇒ 2704s
        expect(estimateLevelTime({ fillable: 200, colors: 3, adjRate: 0.5, misplaced: 2000 }).time).toBe(LEVEL_TIME_MAX);
    });

    it('合法草案 + time=null ⇒ 过关并自动按静态兜底补时长（错位 = 2k 颗）', () => {
        const r = draftToLevel(draftOf(), 9000, '在线导入 x');
        expect(r.errors).toEqual([]);
        expect(r.ok).toBe(true);
        expect(r.level!.time).toBe(estimateLevelTime(boardStats(draftOf().pattern, SWAPS.length * 2)).time);
        expect(r.level!.swaps.length).toBe(3);
    });

    it('草案自报 cycleProfile="long" ⇒ 转换层不信，仍产 short（防生成器旧漂移：交换法恒为 2-环）', () => {
        const lying = { ...draftOf(), cycleProfile: 'long' } as unknown as LevelDraft;
        const r = draftToLevel(lying, 9003, 'lying');
        expect(r.ok).toBe(true);
        expect(r.level!.cycleProfile).toBe('short');
    });

    it('草案带 misplaced（全错位初盘）⇒ 原样透传；引擎优先读它，不受 k≤8 约束', () => {
        const pattern = ['123412', '123412', '123412', '123412', '123412'];
        const misplaced = ['214321', '214321', '214321', '214321', '214321']; // 1↔2、3↔4 逐格错开，每色守恒（4 色）
        const r = draftToLevel(
            { cols: 6, rows: 5, time: null, pattern, swaps: [], misplaced } as unknown as LevelDraft,
            9100, '全错位',
        );
        expect(r.errors).toEqual([]);
        expect(r.level!.misplaced).toEqual(misplaced);
        expect(r.level!.swaps.length).toBe(0);
    });

    it('不合规草案（两色 < 下限 4）⇒ 只回错误、不产关卡（不放宽 BOOT 口径）', () => {
        const bad = draftOf({ pattern: ['121212', '212121', '121212', '212121', '121212'] });
        const r = draftToLevel(bad, 9001, 'bad');
        expect(r.ok).toBe(false);
        expect(r.level).toBeUndefined();
        expect(r.errors.join(' ')).toContain('colour count');
    });

    it('swaps 超 MISPLACED_PAIRS_MAX(8) ⇒ 校验拒绝', () => {
        const many: (readonly [number, number, number, number])[] = [];
        for (let r = 0; r < 5 && many.length < 9; r++) {
            for (let c = 0; c < 3 && many.length < 9; c++) many.push([r, c, r, c + 3]);
        }
        expect(many.length).toBe(9);
        const res = draftToLevel(draftOf({ swaps: many }), 9002, 'many');
        expect(res.ok).toBe(false);
        expect(res.errors.length).toBeGreaterThan(0);
    });

    it('studioUrl：尾斜杠去重', () => {
        expect(studioUrl('http://h:8787/', '/api/results')).toBe('http://h:8787/api/results');
    });

    it('fetchResults / importLatest 走注入式 HTTP（不碰平台 API）', async () => {
        const calls: string[] = [];
        const get = async (url: string): Promise<unknown> => {
            calls.push(url);
            if (url.endsWith('/api/results')) return { results: [{ id: 'small14-1' }, { id: 'small14-2' }] };
            return draftOf();
        };
        const list = await fetchResults('http://h:8787', get);
        expect(list.map((r) => r.id)).toEqual(['small14-1', 'small14-2']);
        const r = await importLatest('http://h:8787', get);
        expect(r.ok).toBe(true);
        expect(calls[calls.length - 1]).toBe('http://h:8787/api/results/small14-1/level'); // 取最新一条
    });

    it('服务空列表 ⇒ 明确错误文案，不抛异常', async () => {
        const r = await importLatest('http://h:8787', async () => ({ results: [] }));
        expect(r.ok).toBe(false);
        expect(r.errors[0]).toContain('无已存结果');
    });

    it('列表首条不可入关（参考图/实验残品）⇒ 跳过它，取下一条可入关的', async () => {
        const got: string[] = [];
        const r = await importLatest('http://h:8787', async (url) => {
            if (url.endsWith('/api/results')) {
                return { results: [{ id: 'junk', importable: false }, { id: 'good', importable: true }] };
            }
            got.push(url);
            return draftOf();
        });
        expect(r.ok).toBe(true);
        expect(got[0]).toBe('http://h:8787/api/results/good/level');
    });

    it('列表非空但全部不可入关 ⇒ 报“均不可入关”，不去碰 /level', async () => {
        const r = await importLatest('http://h:8787', async () => ({
            results: [{ id: 'a', importable: false }, { id: 'b', importable: false }],
        }));
        expect(r.ok).toBe(false);
        expect(r.errors[0]).toContain('均不可入关');
    });

    it('服务端 422（不可入关产物）⇒ 原因原样透传，不降级成「无 levelDraft」', async () => {
        const why = '该结果不可入关：色板为 artkal（非游戏 10 色真源）⇒ 导入会静默换色';
        const r = await importLatest('http://h:8787', async (url) =>
            url.endsWith('/level') ? { error: why, blockers: [why] } : { results: [{ id: 'bad-1' }] });
        expect(r.ok).toBe(false);
        expect(r.errors[0]).toBe(why);
    });
});

describe('WXG-T-179 · BeadsGame.importLevel 追加进表并入局', () => {
    it('校验通过 ⇒ 关表 +1、跳到新关；不通过 ⇒ 关表不变', () => {
        const h = createBeadsHarness({ seed: 'import-seed', levels: [simpleTestLevel()] });
        const game = h.game;
        expect(game.levelCount).toBe(1);

        const errs = game.importLevel(simpleTestLevel({ id: 950 }));
        expect(errs).toEqual([]);
        expect(game.levelCount).toBe(2);
        expect(game.levelIndex).toBe(1);
        expect(game.grid.cols).toBe(6);

        const before = game.levelCount;
        const bad = game.importLevel(simpleTestLevel({ id: 951, pattern: ['111111', '111111', '111111', '111111', '111111'] }));
        expect(bad.length).toBeGreaterThan(0);
        expect(game.levelCount).toBe(before); // 失败不留半截关卡
    });
});

describe('WXG-T-179 · 主菜单「导入」钮接线（beads-shell）', () => {
    it('配了 studio ⇒ 设置页可点「导入」；拉列表成功即入局；未配则空响', async () => {
        const shell = createBeadsShell({
            clock: () => 0,
            initialScreen: 'menu',
            studio: { baseUrl: 'http://h:8787', get: async (url: string) => (url.endsWith('/level') ? draftOf() : { results: [{ id: 'x' }] }) },
        });
        const { metaLayout, hitTestMeta } = await import('../src/view/meta-view.js');
        const btn = metaLayout('settings').buttons.find((b) => b.id === 'studio-import')!;
        const cx = btn.box.x + btn.box.w / 2;
        const cy = btn.box.y + btn.box.h / 2;

        // 菜单层没这颗钮 ⇒ 永不触发 `studio-import`（入口只存在于设置页）。
        // `[WXG-T-281]` Boss 图位 = 468×528 大热区 ⇒ 本点现可命中 `open-levels`，语义不变（只钉「不是导入钮」）。
        expect(hitTestMeta('none', cx, cy)?.id).not.toBe('studio-import');

        const open = metaLayout('none').buttons.find((b) => b.id === 'open-settings')!;
        expect(shell.tapMeta(open.box.x + open.box.w / 2, open.box.y + open.box.h / 2)).toBe(true);
        expect(shell.overlay).toBe('settings');
        expect(shell.tapMeta(cx, cy)).toBe(true);
        await new Promise((r) => setTimeout(r, 0)); // 拉取为微任务
        expect(shell.screen).toBe('play');
        expect(shell.play.levelCount).toBe(DEMO_LEVEL_COUNT + 1); // 全部真源关 + 1 导入关
    });
});
