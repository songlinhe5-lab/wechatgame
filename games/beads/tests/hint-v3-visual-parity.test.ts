/**
 * `[WXG-T-1434 · spec §6]` 提示动效 v3 视觉与引导细节对齐聚焦单测（≤400L）：
 * 连击有图扫光/冲击波/过冲/星芒拖尾、结算烟花升空/4 角星屑/彩带翻滚、
 * 告急同频锁相（零平移/文字 α=1/对称暖金声波弧）、顶栏四层零叠压、
 * 全圆形提示环（闲置/聚焦/挡路/错填 + 奶油白 ×）、Scene 1 步 1 进度条/
 * 整片簇包围盒/飞萤/暖金脉冲，以及 reduceMotion 与缺图降级腿。
 */
import { describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type DrawCommand, type LineCommand, type PolygonCommand, type TextCommand } from '@wxgame/framework';
import { COMBO_PLAQUE_INK, PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../src/config/wood-palette.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, endpointOf, withAlpha } from '../src/view/palette.js';
import { createSnapshot, type BeadsSnapshot } from '../src/game/state.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { drawComboVfx } from '../src/view/play-page/draw-combo-vfx.js';
import { drawFinaleFireworks } from '../src/view/scene-vfx/finale-and-confetti.js';
import { urgentClockEnvelope } from '../src/view/scene-vfx.js';
import { drawFlowComboCapsule, drawTimerBonusLabel } from '../src/view/play-page/shared.js';
import { drawHudProgressBar } from '../src/view/play-page/hud/widgets.js';
import { drawDashedRing, drawIdleHintRing, drawLocateCutoutOverlay } from '../src/view/locate-vfx.js';
import { drawTutorialSpotlight } from '../src/view/tutorial-spotlight.js';
import { findScene1EmptyOfColor, findScene1MisplacedCluster, type Scene1TargetResult } from '../src/systems/onboarding.js';
import { setMenuBitmapResolver } from '../src/view/bitmap-ready.js';
import { hudTimerCy } from '../src/view/play-page.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { COMBO_SPARK_COUNTS, DEFAULT_TUNING } from '../src/config/tuning.js';
import { CONFETTI_H } from '../src/config/tuning/motion-hint.js';
import { URGENT_SPRINT_S } from '../src/config/tuning/motion-flight.js';
import { DESIGN_W } from '../src/config/tuning/layout.js';
import { TIMER_CAPSULE } from '../src/config/tuning/menu-shop-cat.js';
import { LOCATE_HINT_RECT } from '../src/config/tuning/board-camera.js';
import { DENIED_RING_LINEWIDTH, FOCUS_RING_LINEWIDTH, FOCUS_RING_STYLES } from '../src/config/tuning/motion-hint.js';
import { createBeadsHarness, simpleTestLevel } from './helpers.js';

const pref = (hex: string): string => withAlpha(hex, 0).slice(0, -2);
const alphaOf = (color: string | undefined): number =>
    color ? Number.parseFloat(color.slice(color.lastIndexOf(',') + 1, -1)) : NaN;

function capture(draw: (b: RenderModelBuilder) => void): readonly DrawCommand[] {
    const b = new RenderModelBuilder(750, 1334);
    b.begin();
    draw(b);
    return b.end().commands;
}

function renderModel(snap: BeadsSnapshot): readonly DrawCommand[] {
    const b = new RenderModelBuilder(750, 1334);
    b.begin();
    buildBeadsFrame(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return b.end().commands;
}

function bboxY(cmds: readonly DrawCommand[]): { min: number; max: number } {
    let min = Infinity;
    let max = -Infinity;
    for (const c of cmds) {
        if (c.kind === 'rect') { min = Math.min(min, c.y); max = Math.max(max, c.y + c.h); }
        else if (c.kind === 'text' || c.kind === 'circle') { min = Math.min(min, c.y); max = Math.max(max, c.y); }
        else if (c.kind === 'line') { min = Math.min(min, c.y1, c.y2); max = Math.max(max, c.y1, c.y2); }
    }
    return { min, max };
}

function baseSnapshot(key: string): BeadsSnapshot {
    const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: key });
    const grid = h.game.grid;
    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            const cell = grid.cell(r, c);
            if (cell && !cell.void && cell.state === 'empty') grid.fill(r, c);
        }
    }
    grid.setBead(0, 3, 4);
    h.game.retrieveBead(0, 3); // 空格 (0,3) 底色 1
    return { ...h.game.snapshot };
}

const toastSnap = (base: BeadsSnapshot, tier: number, p: number, rm = false): BeadsSnapshot => ({
    ...base,
    reduceMotion: rm,
    comboToastCount: 1,
    comboToastStreaks: [10, 0, 0, 0],
    comboToastTiers: [tier, 0, 0, 0],
    comboToastRows: [0, -1, -1, -1],
    comboToastCols: [0, -1, -1, -1],
    comboToastProgress: [p, 0, 0, 0],
});

describe('[WXG-T-1434] 连击有图态叠加与粒子（spec §3.1）', () => {
    it('有图腿仍叠 Lv3 斜扫光 / Lv4 冲击波；火星含 4 角星 polygon 与 Lv4 拖尾；过冲 sc>1', () => {
        const base = baseSnapshot('wxgame.beads.test.parity-combo');
        setMenuBitmapResolver((id) => id.includes('combo_plaque'));
        try {
            const c3 = capture((b) => drawComboVfx(b, toastSnap(base, 3, 0.4)));
            expect(c3.some((c) => c.kind === 'blit'), '有图态 9-slice blit').toBe(true);
            const sweep = c3.find(
                (c): c is PolygonCommand =>
                    c.kind === 'polygon' && typeof c.fill === 'string' && c.fill.startsWith(pref(COMBO_PLAQUE_INK.lv3Stroke)) &&
                    Math.abs(alphaOf(c.fill) - 0.4) < 1e-6,
            );
            expect(sweep, '有图态 Lv3 斜扫光 polygon').toBeDefined();
            expect(c3.filter((c) => c.kind === 'polygon').length).toBe(1 + COMBO_SPARK_COUNTS[2]! / 3);
            const c4 = capture((b) => drawComboVfx(b, toastSnap(base, 4, 0.3)));
            const wave = c4.filter(
                (c) => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(pref(COMBO_PLAQUE_INK.lv4Core)),
            );
            expect(wave, '有图态 Lv4 冲击波环').toHaveLength(1);
            const lv4Sweep = c4.find(
                (c): c is PolygonCommand =>
                    c.kind === 'polygon' && typeof c.fill === 'string' && c.fill.startsWith(pref(COMBO_PLAQUE_INK.lv3Stroke)) &&
                    Math.abs(alphaOf(c.fill) - 0.45) < 1e-6,
            );
            expect(lv4Sweep, '有图态 Lv4 斜扫光 polygon').toBeDefined();
            expect(c4.filter((c) => c.kind === 'polygon').length, 'Lv4 1 扫光 + 12 枚 4 角星').toBe(1 + COMBO_SPARK_COUNTS[3]! / 3);
            expect(c4.filter((c) => c.kind === 'line').length, 'Lv4 每颗火星一条发光尾迹').toBe(COMBO_SPARK_COUNTS[3]!);
            // 弹出过冲：p=0.1 ⇒ easeOutBack(0.5) ≈ 1.088 > 1（旧钳死 1）；Lv1 九宫 blit 宽 = 200·sc。
            const c1 = capture((b) => drawComboVfx(b, toastSnap(base, 1, 0.1)));
            const plate = c1.find((c) => c.kind === 'blit' && (c as { textureId?: string }).textureId?.includes('combo_plaque_lv1')) as
                | { w: number } | undefined;
            expect(plate, 'Lv1 有图 blit').toBeDefined();
            expect(plate!.w).toBeGreaterThan(200);
            expect(plate!.w).toBeLessThanOrEqual(200 * 1.22 + 1e-6);
            const rm = capture((b) => drawComboVfx(b, toastSnap(base, 4, 0.3, true)));
            expect(rm.some((c) => c.kind === 'line' || c.kind === 'polygon'), 'reduceMotion 静退星芒/冲击波').toBe(false);
        } finally {
            setMenuBitmapResolver();
        }
    });

    it('缺图降级腿：程序化牌面仍保留 Lv3 扫光与 Lv4 冲击波/4 角星（零报错）', () => {
        const base = baseSnapshot('wxgame.beads.test.parity-combo-fallback');
        const c3 = capture((b) => drawComboVfx(b, toastSnap(base, 3, 0.4)));
        expect(c3.some((c) => c.kind === 'blit' && (c as { textureId?: string }).textureId?.includes('combo_plaque')), '缺图无牌面 blit').toBe(false);
        expect(c3.some((c) => c.kind === 'polygon' && typeof c.fill === 'string' && c.fill.startsWith(pref(COMBO_PLAQUE_INK.lv3Stroke))), '缺图扫光仍叠加').toBe(true);
        const c4 = capture((b) => drawComboVfx(b, toastSnap(base, 4, 0.3)));
        expect(c4.some((c) => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(pref(COMBO_PLAQUE_INK.lv4Core))), '缺图冲击波仍叠加').toBe(true);
        expect(c4.some((c) => c.kind === 'polygon' && typeof c.fill === 'string' && c.fill.startsWith(pref(COMBO_PLAQUE_INK.lv3Stroke)) && Math.abs(alphaOf(c.fill) - 0.45) < 1e-6), '缺图 Lv4 扫光仍叠加').toBe(true);
        expect(c4.filter((c) => c.kind === 'polygon').length).toBe(2 + COMBO_SPARK_COUNTS[3]! / 3); // 皇冠 + 扫光 + 12 星
    });
});

describe('[WXG-T-1434] 结算烟花与彩带（spec §3.2）', () => {
    const fw = (p: number, rm = false): readonly DrawCommand[] =>
        capture((b) => drawFinaleFireworks(b, { ...createSnapshot(DEFAULT_TUNING), confettiProgress: p, reduceMotion: rm } as BeadsSnapshot));

    it('p=0.1 升空段含金尾线与暖白弹头；p=0.55 炸裂段含 42 枚 4 角星屑与拖尾；reduceMotion 静退', () => {
        const rise = fw(0.1);
        expect(rise.filter((c) => c.kind === 'polygon').length, '54 彩带照常').toBe(54);
        expect(rise.some((c) => c.kind === 'line' && typeof c.stroke === 'string' && c.stroke.startsWith(pref(WOOD_CONTROL_INK.goldAccent))), '火箭金尾').toBe(true);
        expect(rise.some((c) => c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(pref(COMBO_PLAQUE_INK.lv4Crown))), '火箭暖白弹头').toBe(true);
        const mid = fw(0.55);
        expect(mid.filter((c) => c.kind === 'polygon' && (c as PolygonCommand).count === 4).length, '54 彩带').toBe(54);
        expect(mid.filter((c) => c.kind === 'polygon' && (c as PolygonCommand).count === 8).length, '3×14 四角星屑').toBe(42);
        expect(mid.filter((c) => c.kind === 'line').length, '3×24 拖尾线').toBe(72);
        expect(fw(0.55, true), 'reduceMotion 全静退').toHaveLength(0);
    });

    it('54 枚彩带纵轴乘 3D 翻滚缩放（存在扁平帧）', () => {
        const mid = fw(0.5);
        const polys = mid.filter((c): c is PolygonCommand => c.kind === 'polygon' && c.count === 4);
        const model = new RenderModelBuilder(DESIGN_W, 1334);
        model.begin();
        drawFinaleFireworks(model, { ...createSnapshot(DEFAULT_TUNING), confettiProgress: 0.5, reduceMotion: false } as BeadsSnapshot);
        const built = model.end();
        const ys = polys.map((c) => {
            const v = polygonVertices(built, c);
            let lo = Infinity;
            let hi = -Infinity;
            for (let i = 0; i < c.count; i++) { lo = Math.min(lo, v[i * 2 + 1]!); hi = Math.max(hi, v[i * 2 + 1]!); }
            return hi - lo;
        });
        expect(Math.min(...ys), '3D 翻滚 ⇒ 至少有一枚纵轴半高显著收缩').toBeLessThan(CONFETTI_H);
    });
});

describe('[WXG-T-1434] 告急闹钟与顶栏堆叠（spec §3.3）', () => {
    it('同频锁相：预警 340ms·0.20rad / 冲刺 320ms·0.34rad；图标零平移、文字 α=1、左右对称暖金声波弧', () => {
        const env = urgentClockEnvelope(8, true, false, 170, false);
        expect(env.pulse).toBeCloseTo(1, 6);
        expect(env.angleRad).toBeCloseTo(0.2, 6);
        expect(urgentClockEnvelope(8, true, false, 170, true).pulse).toBeCloseTo(0.6, 6);
        const sp = urgentClockEnvelope(URGENT_SPRINT_S - 1, true, true, 160, false);
        expect(sp.angleRad).toBeCloseTo(0.34, 6);
        expect(sp.pulse).toBeCloseTo(1, 6);
        expect(urgentClockEnvelope(URGENT_SPRINT_S - 1, true, true, 160, true).pulse).toBeCloseTo(0.9, 6);

        const base = baseSnapshot('wxgame.beads.test.parity-urgent');
        const timerCy = hudTimerCy(base);
        const capLeft = DESIGN_W / 2 - TIMER_CAPSULE.w / 2;
        const urgent = {
            ...base, mode: 'normal' as const, urgent: true, urgentVisual: true, urgentSprint: false,
            remaining: 8, pulseClock: 170, timerBounceProgress: 0, reduceMotion: false,
        } as BeadsSnapshot;
        const cmds = renderModel(urgent);
        const icons = cmds.filter(
            (c) => c.kind === 'circle' && Math.abs((c as { r: number }).r - 11.5) < 1e-6 && Math.abs((c as { y: number }).y - timerCy) < 1e-6,
        );
        expect(icons.length).toBeGreaterThan(0);
        expect(icons.every((c) => Math.abs((c as { x: number }).x - (capLeft + 46)) < 1e-6), '图标仅绕心旋转，零水平平移').toBe(true);
        const txt = cmds.find((c): c is TextCommand => c.kind === 'text' && c.font === UI_FONT.stat)!;
        expect(txt.fill).toBe(PLAY_PLAN_D_TOKENS.urgentTimerText);
        expect(txt.alpha, '倒计时文字恒 α=1').toBe(1);
        const waveColor = pref(WOOD_CONTROL_INK.goldAccent);
        const waves = (cs: readonly DrawCommand[]): LineCommand[] =>
            cs.filter(
                (c): c is LineCommand =>
                    c.kind === 'line' && c.lineWidth === 2 &&
                    typeof c.stroke === 'string' && c.stroke.startsWith(waveColor) &&
                    c.y1 > timerCy - 16 && c.y1 < timerCy + 16 &&
                    c.x1 > capLeft && c.x1 < capLeft + TIMER_CAPSULE.w,
            );
        const beat = waves(cmds);
        expect(beat, '两侧各 2 弧 × 2 段').toHaveLength(8);
        expect(beat.some((c) => c.x1 < capLeft + 46), '左侧声波弧').toBe(true);
        expect(beat.some((c) => c.x1 > capLeft + 46), '右侧声波弧').toBe(true);
        const rest = renderModel({ ...urgent, pulseClock: 341 } as BeadsSnapshot);
        expect(waves(rest), '休止窗 uPulse=0 不绘声波弧').toHaveLength(0);
        expect(rest.find((c): c is TextCommand => c.kind === 'text' && c.font === UI_FONT.stat)!.alpha, '休止窗文字仍 α=1').toBe(1);
        const d1 = renderModel({ ...urgent, reduceMotion: true } as BeadsSnapshot);
        expect(waves(d1), 'reduceMotion 静退声波弧').toHaveLength(0);
    });

    it('顶栏四层纵向零重叠：进度条 / 心流胶囊 / 加时轻标', () => {
        const timerCy = 1200;
        const bottom = timerCy - TIMER_CAPSULE.h / 2;
        const base = { ...createSnapshot(DEFAULT_TUNING), mode: 'normal' as const } as BeadsSnapshot;
        const bar = capture((b) => drawHudProgressBar(b, base, DEFAULT_PALETTE, bottom - 22));
        const barBox = bboxY(bar);
        const barY = bottom - 50;
        expect(barBox.min).toBeGreaterThanOrEqual(barY - 2);
        const flowSnap = {
            ...base, flowComboTier: 1, flowComboStreak: 3, flowComboMultiplier: 1.5,
            flowComboWindowRatio: 0.5, flowComboCritProgress: 0, reduceMotion: false,
        } as BeadsSnapshot;
        const flowBox = bboxY(capture((b) => drawFlowComboCapsule(b, flowSnap, timerCy)));
        expect(flowBox.max, '胶囊顶缘 ≤ 进度条下缘 − 10').toBeLessThanOrEqual(barY - 10 + 1e-6);
        const bonusSnap = { ...flowSnap, timerBonusKind: 1, timerBonusSeconds: 5, timerBonusProgress: 0.5 } as BeadsSnapshot;
        const bonusFlow = bboxY(capture((b) => drawTimerBonusLabel(b, bonusSnap, timerCy)));
        expect(bonusFlow.max, '心流活跃 ⇒ 轻标在胶囊下方零叠压').toBeLessThan(flowBox.min);
        const bonusOnly = bboxY(capture((b) => drawTimerBonusLabel(b, { ...bonusSnap, flowComboTier: 0 }, timerCy)));
        expect(bonusOnly.max, '非心流 ⇒ 轻标锚进度条下方').toBeLessThanOrEqual(barY - 10 + 1e-6);
    });
});

describe('[WXG-T-1434] 全圆形提示环与错填 / 挡路 / 抠窗（spec §3.4）', () => {
    it('闲置环全圆 + 相邻格外缘 ≥2px 间距；挡路虚线圆 16 段；抠窗暖金细框', () => {
        const pitch = 84;
        const idle = capture((b) => drawIdleHintRing(b, 100, 800, 72, DEFAULT_PALETTE, 0, false, 'B', pitch));
        expect(idle.length).toBeGreaterThan(0);
        expect(idle.every((c) => c.kind === 'circle'), '闲置环零 rect').toBe(true);
        for (const c of idle) {
            if (c.kind === 'circle' && c.stroke) {
                expect(c.r + (c.lineWidth ?? 0) / 2).toBeLessThanOrEqual(pitch / 2 - 1 + 1e-9);
            }
        }
        const dash = capture((b) => drawDashedRing(b, 200, 800, 30, withAlpha(DEFAULT_PALETTE.hintBlue, 0.8), FOCUS_RING_LINEWIDTH, 16));
        expect(dash.filter((c) => c.kind === 'line').length).toBe(16);
        expect(dash.some((c) => c.kind === 'rect')).toBe(false);
        const cut = capture((b) => drawLocateCutoutOverlay(b, 375, 840, 40, 0.5, DEFAULT_PALETTE));
        const frame = cut.find((c) => c.kind === 'rect' && (c as { radius?: number }).radius === 8);
        expect(frame, '抠窗 2px 暖金圆角细框').toBeDefined();
        expect((frame as { stroke?: string }).stroke!.startsWith(pref(WOOD_CONTROL_INK.goldAccent))).toBe(true);
        expect((frame as { lineWidth?: number }).lineWidth).toBe(2);
    });

    it('聚焦环三层圆、挡路圆虚线、错填圆环 + 奶油白 ×（reduceMotion 静态红圆）', () => {
        const snap = baseSnapshot('wxgame.beads.test.parity-rings');
        const focusSnap = {
            ...snap, activeColorIdx: 1, hintStyleTier: 'A' as const, idleHintCount: 0,
            showLocateHint: false, onboarding: false, hintRow: -1, hintCol: -1, reduceMotion: false, pulseClock: 0,
        } as BeadsSnapshot;
        const center = {
            x: focusSnap.gridLeft + focusSnap.gridCell / 2 + focusSnap.gridPitch * 3,
            y: focusSnap.gridTop - focusSnap.gridCell / 2,
        };
        const focusInk = endpointOf(DEMO_BEAD_INKS, 1).lit;
        const at = (cs: readonly DrawCommand[]) =>
            cs.filter((c) => c.kind === 'circle' && Math.abs((c as { x: number }).x - center.x) < 1e-6 && Math.abs((c as { y: number }).y - center.y) < 1e-6);
        const focusCmds = renderModel(focusSnap);
        const focusCircles = at(focusCmds);
        expect(focusCircles.some((c) => typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(focusInk)) && (c as { lineWidth?: number }).lineWidth === FOCUS_RING_STYLES.A.mainLineWidth)).toBe(true);
        expect(focusCircles.some((c) => typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(DEFAULT_PALETTE.panel))), '白衬圆环').toBe(true);
        expect(focusCircles.some((c) => typeof (c as { fill?: string }).fill === 'string' && ((c as { fill?: string }).fill as string).startsWith(pref(focusInk))), '同色内衬底圆').toBe(true);
        expect(focusCmds.some((c) => c.kind === 'rect' && typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(focusInk))), '聚焦环不再发 rect').toBe(false);

        const denied = {
            ...snap, deniedRows: [1, -1, -1, -1], deniedCols: [0, -1, -1, -1], deniedProgress: [0.5, 0, 0, 0], deniedCount: 1, reduceMotion: false,
        } as BeadsSnapshot;
        const dc = renderModel(denied);
        const cell = { x: denied.gridLeft + denied.gridCell / 2, y: denied.gridTop - denied.gridCell / 2 - denied.gridPitch };
        const ring = dc.find((c) => c.kind === 'circle' && Math.abs((c as { x: number }).x - cell.x) < 1e-6 && Math.abs((c as { y: number }).y - cell.y) < 1e-6 && typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(DEFAULT_PALETTE.danger)));
        expect(ring, '错填圆环').toBeDefined();
        const cross = dc.filter((c) => c.kind === 'line' && typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(DEFAULT_PALETTE.panel)));
        expect(cross.filter((c) => Math.abs((c as { y1: number }).y1 - cell.y) <= denied.gridCell * 0.25 && Math.abs((c as { x1: number }).x1 - cell.x) <= denied.gridCell * 0.25)).toHaveLength(2);
        const d1 = renderModel({ ...denied, reduceMotion: true } as BeadsSnapshot);
        const staticRing = d1.find((c) => c.kind === 'circle' && Math.abs((c as { x: number }).x - cell.x) < 1e-6 && Math.abs((c as { y: number }).y - cell.y) < 1e-6 && typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(DEFAULT_PALETTE.danger)));
        expect(staticRing).toBeDefined();
        expect((staticRing as { lineWidth?: number }).lineWidth).toBe(DENIED_RING_LINEWIDTH);
        expect(alphaOf((staticRing as { stroke?: string }).stroke)).toBeCloseTo(1, 6);
        expect(d1.filter((c) => c.kind === 'line' && typeof (c as { stroke?: string }).stroke === 'string' && ((c as { stroke?: string }).stroke as string).startsWith(pref(DEFAULT_PALETTE.panel))).filter((c) => Math.abs((c as { y1: number }).y1 - cell.y) <= denied.gridCell * 0.25 && Math.abs((c as { x1: number }).x1 - cell.x) <= denied.gridCell * 0.25)).toHaveLength(0);

        // 挡路豆：activeColor=1 且 emptyColorMask 无 1 位，错位豆珠色 2 占目标色 1 格 ⇒ 16 段圆虚线。
        const blockBase = baseSnapshot('wxgame.beads.test.parity-block');
        const h = createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey: 'wxgame.beads.test.parity-block-grid' });
        const g = h.game.grid;
        for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) { const k = g.cell(r, c); if (k && !k.void && k.state === 'empty') g.fill(r, c); }
        let tr = -1; let tc = -1;
        for (let r = 0; r < g.rows && tr < 0; r++) for (let c = 0; c < g.cols && tr < 0; c++) { const k = g.cell(r, c); if (k && !k.void && k.colorIdx === 1) { tr = r; tc = c; } }
        expect(tr).toBeGreaterThanOrEqual(0);
        g.setBead(tr, tc, 2);
        const blockSnap = {
            ...h.game.snapshot, activeColorIdx: 1, emptyColorMask: 0, idleHintCount: 0, reduceMotion: false, pulseClock: 0,
            onboarding: false, showLocateHint: false, hintRow: -1, hintCol: -1,
        } as BeadsSnapshot;
        const bc = renderModel(blockSnap);
        const bcell = { x: blockSnap.gridLeft + blockSnap.gridCell / 2 + blockSnap.gridPitch * tc, y: blockSnap.gridTop - blockSnap.gridCell / 2 - blockSnap.gridPitch * tr };
        const br = Math.min(blockSnap.gridCell * 0.47, blockSnap.gridPitch / 2 - 4);
        const dashes = bc.filter(
            (c) => c.kind === 'line' && typeof (c as { stroke?: string }).stroke === 'string' &&
                ((c as { stroke?: string }).stroke as string).startsWith(pref(endpointOf(DEMO_BEAD_INKS, 1).lit)) &&
                Math.abs(Math.hypot((c as { x1: number }).x1 - bcell.x, (c as { y1: number }).y1 - bcell.y) - br) < 1e-3 &&
                Math.abs(Math.hypot((c as { x2: number }).x2 - bcell.x, (c as { y2: number }).y2 - bcell.y) - br) < 1e-3,
        );
        expect(dashes, '挡路圆虚线 16 段').toHaveLength(16);
        expect(blockBase, '基线快照可渲染').toBeDefined();
    });
});

describe('[WXG-T-1434] Scene 1 强引导细节（spec §3.5）', () => {
    it('连通簇包围盒：错位簇 / 同色空洞 BFS 写 min/max，无命中置 -1', () => {
        const mk = (cells: { state: 'empty' | 'filled'; colorIdx: number; beadColorIdx: number }[]) => ({
            rows: 3, cols: 3,
            cell: (r: number, c: number) => ({ void: false, ...cells[r * 3 + c]! }),
        });
        const empty = { state: 'empty' as const, colorIdx: 0, beadColorIdx: 0 };
        const ok = { state: 'filled' as const, colorIdx: 1, beadColorIdx: 1 };
        const misplaced = { state: 'filled' as const, colorIdx: 1, beadColorIdx: 2 };
        const out: Scene1TargetResult = { row: -1, col: -1, colorIdx: -1, minRow: -1, maxRow: -1, minCol: -1, maxCol: -1 };
        const g1 = mk([misplaced, misplaced, ok, misplaced, ok, ok, ok, ok, ok]);
        expect(findScene1MisplacedCluster(g1, 0, out)).toBe(true);
        expect([out.row, out.col, out.minRow, out.maxRow, out.minCol, out.maxCol]).toEqual([0, 0, 0, 1, 0, 1]);
        const g2 = mk([empty, empty, empty, empty, { state: 'empty', colorIdx: 3, beadColorIdx: 0 }, { state: 'empty', colorIdx: 3, beadColorIdx: 0 }, empty, ok, { state: 'empty', colorIdx: 3, beadColorIdx: 0 }]);
        expect(findScene1EmptyOfColor(g2, 3, out)).toBe(true);
        expect([out.row, out.col, out.minRow, out.maxRow, out.minCol, out.maxCol]).toEqual([1, 1, 1, 2, 1, 2]);
        expect(findScene1MisplacedCluster(mk([ok, ok, ok, ok, ok, ok, ok, ok, ok]), 0, out)).toBe(false);
        expect([out.minRow, out.maxRow, out.minCol, out.maxCol]).toEqual([-1, -1, -1, -1]);
        expect(findScene1EmptyOfColor(g2, 0, out)).toBe(false);
    });

    it('步 1 底部暖金进度条 / 步 2→3 飞萤 / 暗区暖金脉冲；reduceMotion 静退', () => {
        const mkTut = (over: Partial<BeadsSnapshot>): BeadsSnapshot => ({
            ...createSnapshot(DEFAULT_TUNING),
            tutorialScene: 'scene1_opening', tutorialStep: 1,
            tutorialHoleX: 200, tutorialHoleY: 880, tutorialHoleW: 110, tutorialHoleH: 70,
            tutorialPulse: 0, tutorialAutoProgress: 0, tutorialFireflyElapsedMs: 0,
            reduceMotion: false, hudDy: 0, ...over,
        } as BeadsSnapshot);
        const gold = pref(WOOD_CONTROL_INK.goldAccent);
        const barOf = (cmds: readonly DrawCommand[]) =>
            cmds.filter((c) => c.kind === 'rect' && (c as { h: number }).h === 4 && typeof (c as { fill?: string }).fill === 'string' &&
                ((c as { fill: string }).fill === WOOD_CONTROL_INK.goldAccent || (c as { fill: string }).fill.startsWith(gold)));
        const s1 = capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialAutoProgress: 0.5 }), DEFAULT_PALETTE));
        expect(barOf(s1), '步 1 气泡底部 4px 暖金进度条').toHaveLength(1);
        expect(barOf(capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialAutoProgress: 0.5, reduceMotion: true }), DEFAULT_PALETTE))), 'reduceMotion 跳过进度条').toHaveLength(0);

        const base3 = mkTut({ tutorialStep: 3 });
        const fly = capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialStep: 3, tutorialFireflyElapsedMs: 120 }), DEFAULT_PALETTE));
        const noFly = capture((b) => drawTutorialSpotlight(b, base3, DEFAULT_PALETTE));
        const flyInfo = fly.filter((c) => c.kind === 'line' || (c.kind === 'circle' && typeof (c as { fill?: string }).fill === 'string' && ((c as { fill?: string }).fill as string).startsWith(pref(DEFAULT_PALETTE.panel))));
        expect(flyInfo.length, '飞萤自寻珠钮飞向挖洞框中心').toBeGreaterThan(0);
        expect(noFly.filter((c) => c.kind === 'circle').length).toBeLessThan(fly.filter((c) => c.kind === 'circle').length);
        const flyRm = capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialStep: 3, tutorialFireflyElapsedMs: 120, reduceMotion: true }), DEFAULT_PALETTE));
        expect(flyRm.filter((c) => c.kind === 'circle').length, 'reduceMotion 静退飞萤').toBe(noFly.filter((c) => c.kind === 'circle').length);

        const holeRect = (cs: readonly DrawCommand[]) => cs.find((c) => c.kind === 'rect' && (c as { radius?: number }).radius === 16 && (c as { stroke?: string }).stroke);
        const pulsing = holeRect(capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialPulse: 0.5 }), DEFAULT_PALETTE))) as { stroke: string };
        expect(pulsing.stroke.startsWith(gold), '暗区连点脉冲暖金描边').toBe(true);
        const idle = holeRect(capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialPulse: 0 }), DEFAULT_PALETTE))) as { stroke: string };
        expect(idle.stroke.startsWith(pref(DEFAULT_PALETTE.hintBlue)), '非脉冲保持引导蓝描边').toBe(true);
        expect(LOCATE_HINT_RECT.w).toBeGreaterThan(0);
    });

    it('被引导挖洞框覆盖整片连片簇（多格包围盒 + 6px 内边距）；无洞退化整屏遮罩且无越界', () => {
        const mkTut = (over: Partial<BeadsSnapshot>): BeadsSnapshot => ({
            ...createSnapshot(DEFAULT_TUNING),
            tutorialScene: 'scene1_opening', tutorialStep: 3,
            tutorialHoleX: 150, tutorialHoleY: 880, tutorialHoleW: 210, tutorialHoleH: 70,
            tutorialPulse: 0, tutorialAutoProgress: 0, tutorialFireflyElapsedMs: 0,
            reduceMotion: false, hudDy: 0, ...over,
        } as BeadsSnapshot);
        const cmds = capture((b) => drawTutorialSpotlight(b, mkTut({}), DEFAULT_PALETTE));
        const frame = cmds.find((c) => c.kind === 'rect' && (c as { radius?: number }).radius === 16) as
            | { x: number; y: number; w: number; h: number } | undefined;
        expect(frame, '挖洞框').toBeDefined();
        expect(frame!.x).toBe(144);
        expect(frame!.y).toBe(874);
        expect(frame!.w, '整片簇宽 + 左右 6px 内边距').toBe(222);
        expect(frame!.h, '整片簇高 + 上下 6px 内边距').toBe(82);
        expect(cmds.filter((c) => c.kind === 'rect' && (c as { radius?: number }).radius === undefined && !(c as { stroke?: string }).stroke).length, '4 矩形遮罩').toBe(4);
        const noHole = capture((b) => drawTutorialSpotlight(b, mkTut({ tutorialHoleW: 0, tutorialHoleH: 0 }), DEFAULT_PALETTE));
        const fulls = noHole.filter((c) => c.kind === 'rect' && (c as { w: number }).w === DESIGN_W && (c as { x: number }).x === 0);
        expect(fulls, '无洞退化整屏遮罩').toHaveLength(1);
        expect((fulls[0] as { h: number }).h).toBe(1334);
    });
});
