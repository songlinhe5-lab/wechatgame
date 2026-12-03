/**
 * `[WXG-T-1163 / TODO-UX-04]` 真机大倍率压测仪表：`ShellPerfProbe` 正交压测会话、
 * `InputManager.moveEventCount` 接线与 `globalThis.__ux04` 抄录柄的确定性模拟单测。
 *
 * 覆盖 `spec.md §6` S2–S4（S1 在框架 `input-manager.test.ts`）。两条腿分工：
 * ① **探针腿**（纯 `ShellPerfProbe`）钉死数值契约：120Hz 触控差分、惯性 + 32 槽飞行 +
 *    高频短震叠加、48ms 尖刺判定（判据 = 框架 `judgeMotionJudder` 唯一真源，K-144 反假绿）；
 * ② **壳腿**（真 `BeadsShell` + 真 `InputManager`）钉死接线契约：`__ux04` 门控、
 *    每渲染帧喂样、`haptic:trigger` 观测计数、`debugInfo/debugAllowed` 零开销。
 * ⛔ 无 `Math.random()`（L4）：全部定步长 / 定时间戳序列。
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    RenderModelBuilder,
    Viewport,
    createRng,
    type DrawCostReading,
    type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type Ux04Handle } from '../src/game/beads-shell.js';
import { ShellPerfProbe, formatStressLine, type StressSampleInput } from '../src/diagnostics/shell-perf-probe.js';

const STEP = 1 / 60;
const FRAME_MS = 16.7;

function ux04(): Ux04Handle {
    return (globalThis as Record<string, unknown>).__ux04 as Ux04Handle;
}

afterEach(() => {
    delete (globalThis as Record<string, unknown>).__ux04;
});

// ── S2 探针腿：大倍率平移 + 惯性滑行 + 32 槽飞行 + 高频短震叠加 ──────────────

function stressInput(over: Partial<StressSampleInput>): StressSampleInput {
    return {
        frameMs: FRAME_MS,
        stepsSinceDraw: 1,
        gridLeft: 0,
        camZoom: 2.0,
        dragging: false,
        gliding: false,
        flightCount: 0,
        moveEventCount: 0,
        drawCost: null,
        ...over,
    };
}

describe('ShellPerfProbe 压测会话（WXG-T-1163 S2）', () => {
    it('60 帧 zoom2 组合窗：计数 / 采样率 / 尖刺判定 / 单行格式全部吻合', () => {
        const probe = new ShellPerfProbe();
        probe.startStress('zoom2-combo', 0);
        expect(probe.stressActive).toBe(true);
        const cost: DrawCostReading = {
            drawMs: 34.4,
            paintCalls: 510,
            commands: 1324,
            breakdown: { vectorMs: 9, blitMs: 2, textMs: 4, scopeMs: 2, vectorCalls: 300, blitCalls: 1, textCalls: 8 },
            tickMs: 18,
            engineDrawMs: 9,
            idleMs: 7,
        };
        let move = 0;
        let clock = 1000;
        for (let i = 1; i <= 60; i += 1) {
            const spike = i === 46 || i === 47;
            const frameMs = spike ? 48 : FRAME_MS;
            clock += frameMs;
            const dragging = i <= 20;
            if (dragging) move += 2; // 每渲染帧 2 次 touch-move ⇒ ~120Hz
            probe.sampleStressFrame(stressInput({
                frameMs,
                gridLeft: -i * 2,
                dragging,
                gliding: i >= 21 && i <= 45,
                flightCount: i >= 21 && i <= 45 ? 32 : 0,
                moveEventCount: move,
                drawCost: cost,
            }));
            // 第 21 帧起 250ms 内触发 8 次短震（间隔 31ms）。
            if (i >= 21 && i <= 28) probe.recordHaptic(2000 + (i - 21) * 31);
        }
        const s = probe.stopStress();
        expect(s).not.toBeNull();
        if (!s) return;
        expect(s.frames).toBe(60);
        expect(s.zoomMax).toBeGreaterThanOrEqual(1.99);
        expect(s.touchMoveEvents).toBe(40);
        expect(s.touchMoveHz).toBeCloseTo(40 / (s.durationMs / 1000), 3);
        expect(s.dragFrames).toBe(20);
        expect(s.glidingFrames).toBe(25);
        expect(s.flightFrames).toBe(25);
        expect(s.flightPeak).toBe(32);
        expect(s.hapticCount).toBe(8);
        expect(s.hapticPeakHz).toBeGreaterThanOrEqual(24);
        expect(s.dtMaxMs).toBeGreaterThanOrEqual(48);
        expect(s.verdict).toBe('stall'); // 判据 = judgeMotionJudder（dtMax > 40ms）
        expect(s.avgTickMs).toBeCloseTo(18, 6);
        expect(s.avgDrawMs).toBeCloseTo(34.4, 6);
        expect(s.avgBlitMs).toBeCloseTo(2, 6);
        expect(s.avgVectorMs).toBeCloseTo(9, 6);
        expect(s.avgIdleMs).toBeCloseTo(7, 6);
        // `lastStressSummary` 冻结可重复查询。
        expect(probe.lastStressSummary()).toBe(s);

        const line = formatStressLine(s);
        expect(line.startsWith('[UX04][zoom2-combo] n=60 ')).toBe(true);
        expect(line).not.toContain('\n');
        expect(line).toContain('flt=32(25f)');
        expect(line).toContain(' stall)');
    });

    it('未激活时 sampleStressFrame / recordHaptic 早退（无压测零开销）', () => {
        const probe = new ShellPerfProbe();
        expect(probe.stressActive).toBe(false);
        probe.sampleStressFrame(stressInput({}));
        probe.recordHaptic(1000);
        expect(probe.stopStress()).toBeNull();
        expect(probe.lastStressSummary()).toBeNull();
    });
});

// ── S3 边界 / 空状态 / 异常态守卫 ────────────────────────────────────────────

describe('压测会话边界守卫（WXG-T-1163 S3）', () => {
    it('0 帧即 stop：安全汇总（insufficient / 0 Hz / 0 中位），全字段有限', () => {
        const probe = new ShellPerfProbe();
        probe.startStress('zero');
        const s = probe.stopStress();
        expect(s).not.toBeNull();
        if (!s) return;
        expect(s.frames).toBe(0);
        expect(s.verdict).toBe('insufficient');
        expect(s.touchMoveHz).toBe(0);
        expect(s.dtMedianMs).toBe(0);
        for (const v of Object.values(s)) {
            if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
        }
    });

    it('700 帧超环不崩溃：总帧继续累计，统计保持有限', () => {
        const probe = new ShellPerfProbe();
        probe.startStress('over-cap', 0);
        for (let i = 0; i < 700; i += 1) probe.sampleStressFrame(stressInput({ moveEventCount: i + 1 }));
        const s = probe.stopStress();
        expect(s).not.toBeNull();
        if (!s) return;
        expect(s.frames).toBe(700);
        expect(s.touchMoveEvents).toBe(700);
        expect(Number.isFinite(s.dtMedianMs)).toBe(true);
        expect(Number.isFinite(s.dtP95Ms)).toBe(true);
    });

    it('非法 frameMs（0 / 负 / NaN）静默跳过，不污染统计', () => {
        const probe = new ShellPerfProbe();
        probe.startStress('bad-frames');
        probe.sampleStressFrame(stressInput({ frameMs: 0 }));
        probe.sampleStressFrame(stressInput({ frameMs: -16.7 }));
        probe.sampleStressFrame(stressInput({ frameMs: Number.NaN }));
        probe.sampleStressFrame(stressInput({ frameMs: FRAME_MS }));
        const s = probe.stopStress();
        expect(s?.frames).toBe(1);
        expect(s?.dtMaxMs).toBeCloseTo(FRAME_MS, 6);
    });

    it('moveEventCount 因 reset() 回退：差分钳 0，不出现负采样率', () => {
        const probe = new ShellPerfProbe();
        probe.startStress('rewind', 100);
        probe.sampleStressFrame(stressInput({ moveEventCount: 90 })); // 回退 −10 ⇒ 记 0
        probe.sampleStressFrame(stressInput({ moveEventCount: 95 })); // 相对 90 前进 +5
        const s = probe.stopStress();
        expect(s?.touchMoveEvents).toBe(5);
        expect(s?.touchMoveHz).toBeGreaterThanOrEqual(0);
    });
});

// ── S2/S4 壳腿：__ux04 接线、门控与 dispose ─────────────────────────────────

type FrameSample = { readonly id: number; readonly x: number; readonly y: number; readonly phase: 'down' | 'move' | 'up' };

function rig(env?: { mode: 'dev' | 'release'; debugAllowed: boolean }): {
    shell: ReturnType<typeof createBeadsShell>;
    services: GameServices;
    input: InputManager;
    frame(samples?: FrameSample[]): string;
    dispose(): void;
} {
    let now = 1_000;
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const input = new InputManager();
    const services: GameServices = {
        events: new EventBus(),
        input,
        audio: new AudioScheduler(new NullAudioBackend()),
        storage: platform.createStorage(),
        rng: createRng('ux04'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
        ...(env ? { env } : {}),
    };
    const shell = createBeadsShell({
        clock: () => now,
        metaKey: 'wxgame.beads.test.ux04.meta',
        play: { saveKey: 'wxgame.beads.test.ux04.play' },
        initialScreen: 'play',
    });
    shell.init(services);
    const builder = new RenderModelBuilder(750, 1334);
    return {
        shell,
        services,
        input,
        // 一帧 = 投若干指针事件 → 固定步 → 渲染帧（与 drag-window rig 同形，允许多 move/帧）。
        frame: (samples) => {
            input.beginFrame();
            if (samples) for (const s of samples) input.push({ ...s, time: 0 });
            shell.update(STEP);
            input.endFrame(STEP);
            now += FRAME_MS;
            builder.begin();
            shell.buildRenderModel(builder);
            const model = builder.end();
            let text = '';
            for (const c of model.commands) if (c.kind === 'text') text += `${c.text}\n`;
            return text;
        },
        dispose: () => shell.dispose(),
    };
}

/** 中格心的屏幕坐标（与 drag-window-probe 同法，越阈 8 设计 px 必进平移态）。 */
function cellScreen(r: ReturnType<typeof rig>): { x: number; y: number } {
    const center = r.shell.play.debugCellCenter(
        Math.floor(r.shell.play.grid.rows / 2),
        Math.floor(r.shell.play.grid.cols / 2),
    )!;
    const screen = { x: 0, y: 0 };
    r.services.viewport.designToScreen(screen, center.x, center.y);
    return screen;
}

describe('__ux04 壳层接线与门控（WXG-T-1163 S2/S4）', () => {
    it('start→平移→急停滑行→短震→stop：汇总、面板行与单行抄录全接通', () => {
        const r = rig();
        const ux = ux04();
        expect(ux).toBeTruthy();
        expect(ux.line()).toBe(''); // 未启动 ⇒ 空串
        ux.start('shell-wiring');
        expect(r.shell.play.debugInfo).toBe(true);
        // 展开面板（detail 行只在展开态可见，与 T-1109 同口径）。
        expect(r.shell.play.tapDebugPanel(160, 1334 - 23)).toBe(true);
        const c = cellScreen(r);
        r.frame([{ id: 1, x: c.x, y: c.y, phase: 'down' }]);
        let dragged = 0;
        let during = '';
        for (let i = 0; i < 10; i += 1) {
            const x = c.x - 20 - i * 30;
            during = r.frame([
                { id: 1, x, y: c.y, phase: 'move' },
                { id: 1, x: x - 15, y: c.y, phase: 'move' }, // 每渲染帧 2 次 move
            ]);
            dragged += 2;
        }
        expect(during).toContain('拖动采集中'); // 平移期拖动窗优先
        expect(r.shell.play.dragging).toBe(true);
        // 急停甩出惯性：抬手（末段大位移 ⇒ flick > CAMERA_FLICK_V_MIN=80 px/s）
        during = r.frame([{ id: 1, x: c.x - 400, y: c.y, phase: 'up' }]);
        expect(r.shell.play.gliding || r.shell.play.dragging).toBe(true);
        for (let i = 0; i < 4; i += 1) during = r.frame();
        expect(during).toContain('压测采集中'); // 滑行期无拖动窗优先态 ⇒ 借 detail 行
        // 高频短震观测（vibrateOn 默认 true；只计数，不改派发）
        for (let i = 0; i < 3; i += 1) {
            r.services.events.emit('haptic:trigger' as string, { kind: 'place' });
        }
        const s = ux.stop();
        expect(s).not.toBeNull();
        if (!s) return;
        expect(s.tag).toBe('shell-wiring');
        expect(s.frames).toBeGreaterThanOrEqual(15);
        expect(s.dragFrames).toBeGreaterThan(0);
        expect(s.glidingFrames).toBeGreaterThan(0);
        expect(s.touchMoveEvents).toBe(dragged); // 计数与真实 move 事件逐条吻合
        expect(s.touchMoveHz).toBeGreaterThan(0);
        expect(s.hapticCount).toBe(3);
        expect(s.hapticPeakHz).toBeGreaterThan(0);
        expect(Number.isFinite(s.flightPeak)).toBe(true); // 壳腿无在途飞行 ⇒ 只钉有界（叠满 32 槽在探针腿钉死）
        const line = ux.line();
        expect(line.startsWith('[UX04][shell-wiring] ')).toBe(true);
        expect(line).not.toContain('\n');
        expect(ux.report()).toBe(s);
        // stop 后面板让出压测行；重复 report/line 仍读冻结汇总。
        const after = r.frame();
        expect(after).not.toContain('压测采集中');
        expect(ux.line()).toBe(line);
        r.dispose();
    });

    it('vibrateOn=false 时短震零计数（派发门与观测门同源）', () => {
        const r = rig();
        const ux = ux04();
        ux.start('novib');
        r.shell.play.applySettingsAction('toggle-vibrate');
        expect(r.shell.play.vibrateOn).toBe(false);
        for (let i = 0; i < 3; i += 1) {
            r.services.events.emit('haptic:trigger' as string, { kind: 'place' });
        }
        for (let i = 0; i < 3; i += 1) r.frame();
        const s = ux.stop();
        expect(s?.hapticCount).toBe(0);
        expect(s?.hapticPeakHz).toBe(0);
        r.dispose();
    });

    it('debugAllowed=false ⇒ 零挂载；debugInfo=false ⇒ 探针不实例化、零输出', () => {
        delete (globalThis as Record<string, unknown>).__ux04;
        const r = rig({ mode: 'release', debugAllowed: false });
        expect((globalThis as Record<string, unknown>).__ux04).toBeUndefined();
        const c = cellScreen(r);
        r.frame([{ id: 1, x: c.x, y: c.y, phase: 'down' }]);
        const text = r.frame([{ id: 1, x: c.x - 60, y: c.y, phase: 'move' }]);
        r.frame([{ id: 1, x: c.x - 120, y: c.y, phase: 'up' }]);
        expect((r.shell as unknown as { _perfProbe: unknown })._perfProbe).toBeNull();
        expect(text).not.toContain('压测采集中');
        expect(text).not.toContain('拖动采集中');
        r.dispose();
    });

    it('dispose() 清除全局柄；后继 shell 的柄不被误删', () => {
        const r = rig();
        expect(ux04()).toBeTruthy();
        r.dispose();
        expect((globalThis as Record<string, unknown>).__ux04).toBeUndefined();
        const r2 = rig();
        const handle2 = ux04();
        expect(handle2).toBeTruthy();
        r.shell.dispose(); // 旧 shell 二次 dispose ⇒ 不动新柄
        expect(ux04()).toBe(handle2);
        r2.dispose();
        expect((globalThis as Record<string, unknown>).__ux04).toBeUndefined();
    });
});
