/**
 * `[WXG-T-1350 · beads-v4-urgent-hint-vfx-ui]` Wave 1-B 纯视图表现验收（spec §6 全场景）：
 * 盘缘唯一优先级栈与告急两段递进、E1–E3 三层夹心环/色盲联动、寻珠胶囊复建、托盘微光点描边与
 * 满槽微抬、清色末珠扩环、M5 3px 进度条、M1 材质分流微光，以及 `rank-panel` / `bead-material-feedback`
 * 配置扩展。金样/封箱重抓归 `ui-golden.test.ts` + `bead-style-seal.test.ts`（本文件不触夹具）。
 *
 * 渲染腿一律以 `drawPlayPage` 命令流断言（L5 只读，⛔ 不持状态）。`pulseClock` 单位 = 毫秒
 * （`urgentClockEnvelope` 取 `clock % 1000`；孔虚影 `sin(pulseClock / DANGER_PULSE_MS * 2π)`），
 * `phaseElapsed` 单位 = 秒。设计宽 `DESIGN_W = 750`。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, polygonVertices, type RenderModel } from '@wxgame/framework';
import {
    BEAD_PITCH,
    DANGER_PULSE_MS,
    DESIGN_H,
    DESIGN_W,
    FOCUS_RING_STYLES,
    IDLE_HINT_STYLES,
    LOCATE_HINT_RECT,
    LOCATE_PULSE_MS,
    PUZZLE_BAND,
    TRAY_DOT_ALPHA_STATIC,
    TRAY_DOT_RADIUS_PX,
    TRAY_GAP,
    TRAY_SLOT,
    TIMER_CAPSULE,
} from '../src/config/tuning.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK, WOOD_TOAST_INK } from '../src/config/wood-palette.js';
import { RANK_RULE_LINES } from '../src/config/tuning/rank-panel.js';
import { RANK_DAILY_RULE_LINES } from '../src/systems/rank-panel.js';
import { BEAD_MATERIAL_FEEDBACK_TABLE, resolveBeadSettleGlint } from '../src/config/bead-material-feedback.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import {
    BEAD_HIGHLIGHT_HEX,
    BEAD_SHADOW_HEX,
    DEFAULT_PALETTE,
    DEMO_BEAD_INKS,
    EMPTY_GHOST_ALPHA,
    TRAY_DOT_INK,
    beadColorOf,
    endpointOf,
    withAlpha,
} from '../src/view/palette.js';
import { drawPlayPage, hudTimerCy } from '../src/view/play-page.js';
import { boardOutlineWidth, drawBoardRimHalo } from '../src/view/bead-outline.js';
import {
    LOCATE_PULSE_MIN_RADIUS_PX,
    LOCATE_PULSE_MIN_START_RADIUS_PX,
    locatePulseScreenRadius,
    sandwichRingWidths,
    urgentClockEnvelope,
} from '../src/view/scene-vfx.js';
import { UI_FONT } from '../src/view/ui-theme.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';

type Snap = Parameters<typeof drawPlayPage>[1];
type Cmd = RenderModel['commands'][number];
type RectCmd = Extract<Cmd, { kind: 'rect' }>;
/** 环外缘按格距钳位（#2）：外缘 ≤ pitch/2 − 1 ⇒ size ≤ pitch − lineWidth − 2。 */
const fitRing = (desired: number, lineWidth: number, pitch: number): number => {
    const max = pitch - lineWidth - 2;
    return max > 0 && desired > max ? max : desired;
};
/** 圆环中线半径同尺（`ringFitRadius`，外缘 ≤ pitch/2 − 1）。 */
const fitRingRadius = (desired: number, lineWidth: number, pitch: number): number =>
    fitRing(desired * 2, lineWidth, pitch) / 2;
/** `[WXG-T-1424 · 裁定 B]` E2 夹心环等比适配（与 `overlays-locate.ts::fitSandwich` 同式）。 */
function sandwichFit(cell: number, pitch: number, outer: number) {
    const raw = { ...sandwichRingWidths(cell) };
    const maxOuter = pitch / 2 - 1;
    const k = maxOuter > 0 && outer > maxOuter ? maxOuter / outer : 1;
    return { k, haloW: raw.haloW * k, inkW: raw.inkW * k, mainW: raw.mainW * k };
}
type CircleCmd = Extract<Cmd, { kind: 'circle' }>;
type LineCmd = Extract<Cmd, { kind: 'line' }>;
type PolyCmd = Extract<Cmd, { kind: 'polygon' }>;
type TextCmd = Extract<Cmd, { kind: 'text' }>;

function mkHarness(saveKey: string): Harness {
    return createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
}

/** 6×5 全可填板逐格填成在位（口径同 flow-hint-ui.test.ts）。 */
function fillBoardInPlace(game: BeadsGame): void {
    const grid = game.grid;
    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            const cell = grid.cell(r, c)!;
            if (!cell.void && cell.state === 'empty') grid.fill(r, c);
        }
    }
}

function modelOf(fn: (b: RenderModelBuilder) => void): RenderModel {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    fn(b);
    return b.end();
}

function render(snap: Snap): RenderModel {
    return modelOf((b) => drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true));
}

let baseCache: Snap | null = null;
/** 共享基线快照（6×5 满盘，恒等相机）。 */
function baseSnap(): Snap {
    if (baseCache === null) {
        const h = mkHarness('wxgame.beads.test.t1350-base');
        fillBoardInPlace(h.game);
        baseCache = { ...h.game.snapshot };
    }
    return baseCache;
}

/** E1–E3 定位脉冲基座（关掉寻珠钮防 hintBlue 计数混入）。 */
function pulseSnap(over: Partial<Snap>): Snap {
    return {
        ...baseSnap(),
        showLocateHint: false,
        locatePulseRow: 0,
        locatePulseCol: 3,
        locatePulseColorIdx: 1,
        locatePulseSource: 1,
        locatePulseKind: 0,
        locatePulseProgress: 0.5,
        locateHoldProgress: 0,
        ghostSymbol: false,
        reduceMotion: false,
        pulseClock: 0,
        ...over,
    };
}

function cellCenter(snap: Snap, row: number, col: number): { x: number; y: number } {
    return {
        x: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col,
        y: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row,
    };
}

/** 解析 `withAlpha()` 产出的 `rgba(r,g,b,a)` 的 α。 */
function alphaOf(color: string): number {
    return Number(color.slice(color.lastIndexOf(',') + 1, -1));
}
/** `withAlpha(hex, 0).slice(0, -2)` = `rgba(r,g,b,` 前缀（匹配同 hex 任意 α）。 */
function prefixOf(hex: string): string {
    return withAlpha(hex, 0).slice(0, -2);
}
const GOLD_PREFIX = prefixOf(WOOD_CONTROL_INK.goldAccent);
const URGENT_GLOW_PREFIX = prefixOf(PLAY_PLAN_D_TOKENS.urgentGlow);
const isGold = (ink: string | undefined): boolean => typeof ink === 'string' && ink.startsWith(GOLD_PREFIX);
const isUrgentGlow = (ink: string | undefined): boolean =>
    typeof ink === 'string' && ink.startsWith(URGENT_GLOW_PREFIX);

function circlesAt(m: RenderModel, x: number, y: number): CircleCmd[] {
    return m.commands.filter(
        (c): c is CircleCmd => c.kind === 'circle' && Math.abs(c.x - x) < 0.01 && Math.abs(c.y - y) < 0.01,
    );
}

const HINT_PREFIX = prefixOf(DEFAULT_PALETTE.hintBlue);
const DOT_PREFIX = prefixOf(TRAY_DOT_INK);

afterEach(() => setBeadTintRuntime(undefined));

// ────────────────────────────── 1. 纯函数与配置扩展

describe('WXG-T-1350 · Task 1 纯函数与配置扩展', () => {
    it('sandwichRingWidths：三档钳位 [2.8,6.5] / [1.0,1.5] / [1.8,3.5]', () => {
        const at = (cell: number) => ({ ...sandwichRingWidths(cell) });
        const w10 = at(10);
        expect(w10.haloW).toBeCloseTo(2.8, 6);
        expect(w10.inkW).toBeCloseTo(1.0, 6);
        expect(w10.mainW).toBeCloseTo(1.8, 6);
        const w20 = at(20);
        expect(w20.haloW).toBeCloseTo(4.4, 6);
        expect(w20.inkW).toBeCloseTo(1.2, 6);
        expect(w20.mainW).toBeCloseTo(2.8, 6);
        const w36 = at(36);
        expect(w36.haloW).toBeCloseTo(6.5, 6);
        expect(w36.inkW).toBeCloseTo(1.5, 6);
        expect(w36.mainW).toBeCloseTo(3.5, 6);
        const w0 = at(0);
        expect(w0.haloW).toBeCloseTo(2.8, 6);
        expect(w0.inkW).toBeCloseTo(1.0, 6);
        expect(w0.mainW).toBeCloseTo(1.8, 6);
    });

    it('locatePulseScreenRadius：单调收拢 + 屏幕最小可见像素保底（起点 26 / 终点 12）', () => {
        expect(LOCATE_PULSE_MIN_START_RADIUS_PX).toBe(26);
        expect(LOCATE_PULSE_MIN_RADIUS_PX).toBe(12);
        expect(locatePulseScreenRadius(36, 0)).toBeCloseTo(36 * 1.15, 6);
        expect(locatePulseScreenRadius(36, 0.5)).toBeCloseTo(36 * (1.15 - 0.59 * 0.75), 6);
        expect(locatePulseScreenRadius(36, 1)).toBeCloseTo(36 * 0.56, 6);
        let prev = locatePulseScreenRadius(36, 0);
        for (let i = 1; i <= 10; i++) {
            const r = locatePulseScreenRadius(36, i / 10);
            expect(r).toBeLessThanOrEqual(prev);
            prev = r;
        }
        // 越界 progress 钳到 [0,1]
        expect(locatePulseScreenRadius(36, -1)).toBe(locatePulseScreenRadius(36, 0));
        expect(locatePulseScreenRadius(36, 2)).toBe(locatePulseScreenRadius(36, 1));
        // 密盘（cell=10）：仍严格 26 → 12 单调收拢，不退化死圆
        expect(locatePulseScreenRadius(10, 0)).toBe(LOCATE_PULSE_MIN_START_RADIUS_PX);
        expect(locatePulseScreenRadius(10, 1)).toBe(LOCATE_PULSE_MIN_RADIUS_PX);
        let densePrev = locatePulseScreenRadius(10, 0);
        for (let i = 1; i <= 10; i++) {
            const r = locatePulseScreenRadius(10, i / 10);
            expect(r).toBeLessThan(densePrev);
            densePrev = r;
        }
        expect(densePrev).toBeCloseTo(LOCATE_PULSE_MIN_RADIUS_PX, 6);
    });

    it('urgentClockEnvelope：背板恒 1× / 单一节拍包络 340ms·0.20rad / 320ms·0.34rad + pulse 同频 / D1 静退（[WXG-T-1434]）', () => {
        const env = (remaining: number, urgentVisual: boolean, urgentSprint: boolean, pulseClock: number, rm: boolean) => {
            const e = urgentClockEnvelope(remaining, urgentVisual, urgentSprint, pulseClock, rm);
            return { scale: e.scale, angleRad: e.angleRad, tintSprint: e.tintSprint, pulse: e.pulse };
        };
        const WARN = 0.20;
        const SPRINT = 0.34;
        const WARN_ACTIVE = 340;
        const SPRINT_ACTIVE = 320;
        const S1_2 = Math.SQRT1_2;
        // !urgentVisual ⇒ 中性（零拍零脉）
        expect(env(20, false, false, 150, false)).toEqual({ scale: 1, angleRad: 0, tintSprint: false, pulse: 0 });
        expect(env(20, false, true, 150, false)).toEqual({ scale: 1, angleRad: 0, tintSprint: false, pulse: 0 });
        // D1 静退：零摇零缩放，pulse 静态可辨（预警 0.6 / 冲刺 0.9），tintSprint 按冲刺档静态着色
        expect(env(8, true, false, 150, true)).toEqual({ scale: 1, angleRad: 0, tintSprint: false, pulse: 0.6 });
        expect(env(8, true, true, 150, true)).toEqual({ scale: 1, angleRad: 0, tintSprint: true, pulse: 0.9 });
        // 预警段：周期 1000ms / 活跃 340ms —— bt=phase/340，beatEnv=sin(bt·π)，
        // angleRad = sin(bt·5π)·0.20·beatEnv，pulse = beatEnv
        expect(env(8, true, false, 150, false).scale).toBe(1); // 背板静止（任何拍位）
        expect(env(8, true, false, WARN_ACTIVE * 0.25, false).pulse).toBeCloseTo(S1_2, 6);
        expect(env(8, true, false, WARN_ACTIVE * 0.25, false).angleRad).toBeCloseTo(Math.sin(1.25 * Math.PI) * WARN * S1_2, 6);
        expect(env(8, true, false, WARN_ACTIVE * 0.5, false).pulse).toBeCloseTo(1, 6); // 红晕峰值同拍
        expect(env(8, true, false, WARN_ACTIVE * 0.5, false).angleRad).toBeCloseTo(WARN, 6); // bt=0.5 ⇒ +峰
        expect(env(8, true, false, WARN_ACTIVE + 1, false)).toEqual({ scale: 1, angleRad: 0, tintSprint: false, pulse: 0 }); // 休止窗
        expect(env(8, true, false, 150, false).tintSprint).toBe(false);
        // 冲刺段：周期 600ms / 活跃 320ms / 0.34 rad + tintSprint
        const sp = env(4, true, true, SPRINT_ACTIVE * 0.5, false); // bt=0.5
        expect(sp.scale).toBe(1);
        expect(sp.angleRad).toBeCloseTo(SPRINT, 6);
        expect(sp.pulse).toBeCloseTo(1, 6);
        expect(sp.tintSprint).toBe(true);
        expect(env(4, true, true, SPRINT_ACTIVE * 0.25, false).angleRad).toBeCloseTo(Math.sin(1.25 * Math.PI) * SPRINT * S1_2, 6);
        // `remaining <= 5` 自动升冲刺档（即便 urgentSprint 传 false）
        const auto = env(5, true, false, SPRINT_ACTIVE * 0.5, false);
        expect(auto.angleRad).toBeCloseTo(SPRINT, 6);
        expect(auto.tintSprint).toBe(true);
        const below = env(6, true, false, WARN_ACTIVE * 0.5, false);
        expect(below.angleRad).toBeCloseTo(WARN, 6);
        expect(below.tintSprint).toBe(false);
    });

    it('drawBoardRimHalo：back:true 纯描边双层宽光晕（无 fill，外 18px 羽化 → 内 6px 实体），α=0 零命令', () => {
        const snap = baseSnap();
        const color = PLAY_PLAN_D_TOKENS.urgentGlow;
        const m = modelOf((b) => drawBoardRimHalo(b, snap, color, 6, 18, 0.5));
        const halos = m.commands.filter(
            (c): c is PolyCmd => c.kind === 'polygon' && c.stroke === color && c.back === true,
        );
        expect(halos.length).toBeGreaterThanOrEqual(2);
        expect(halos.length % 2).toBe(0);
        const half = halos.length / 2;
        for (let i = 0; i < half; i++) {
            const outer = halos[i]!;
            expect(outer.lineWidth).toBeCloseTo(18, 6); // max(4*3.5, 18)
            expect(outer.alpha).toBeCloseTo(0.5 * 0.45, 6);
            expect(outer.stroke).toBe(color);
            expect(outer.fill).toBeUndefined();
        }
        for (let i = half; i < halos.length; i++) {
            const inner = halos[i]!;
            expect(inner.lineWidth).toBeCloseTo(6, 6); // max(4*1.5, 6)
            expect(inner.alpha).toBeCloseTo(0.5, 6);
            expect(inner.stroke).toBe(color);
            expect(inner.fill).toBeUndefined();
        }
        expect(boardOutlineWidth(BEAD_PITCH)).toBeCloseTo(4, 6);

        // 密盘 invZoom：zoom = gridPitch / BEAD_PITCH = 0.3 ⇒ 屏幕线宽仍 ≥ 6 / 18
        const denseZoom = 0.3;
        const denseSnap: Snap = { ...snap, gridPitch: BEAD_PITCH * denseZoom };
        const dense = modelOf((b) => drawBoardRimHalo(b, denseSnap, color, 6, 18, 1));
        const denseHalos = dense.commands.filter(
            (c): c is PolyCmd => c.kind === 'polygon' && c.stroke === color && c.back === true,
        );
        const halfD = denseHalos.length / 2;
        expect(halfD).toBeGreaterThanOrEqual(1);
        const denseOuter = denseHalos[0]!;
        const denseInner = denseHalos[halfD]!;
        expect((denseOuter.lineWidth ?? 0) * denseZoom).toBeGreaterThanOrEqual(18 - 1e-6);
        expect((denseInner.lineWidth ?? 0) * denseZoom).toBeGreaterThanOrEqual(6 - 1e-6);
        expect(denseOuter.fill).toBeUndefined();
        expect(denseInner.fill).toBeUndefined();

        // α=0 ⇒ 零命令
        const zero = modelOf((b) => drawBoardRimHalo(b, snap, color, 6, 18, 0));
        expect(zero.commands.length).toBe(0);

        // 保底像素生效：tight (10, 24) ⇒ 内 10 / 外 24；α>1 钳 1
        const tight = modelOf((b) => drawBoardRimHalo(b, snap, color, 10, 24, 2));
        const tightHalos = tight.commands.filter(
            (c): c is PolyCmd => c.kind === 'polygon' && c.stroke === color && c.back === true,
        );
        const halfT = tightHalos.length / 2;
        expect(tightHalos[0]!.lineWidth).toBeCloseTo(24, 6);
        expect(tightHalos[0]!.alpha).toBeCloseTo(0.45, 6);
        expect(tightHalos[halfT]!.lineWidth).toBeCloseTo(10, 6);
        expect(tightHalos[halfT]!.alpha).toBeCloseTo(1, 6);
    });

    it('RANK_RULE_LINES 新版 C7 工坊分三行；RANK_DAILY_RULE_LINES 每日榜文案完好', () => {
        expect(RANK_RULE_LINES).toHaveLength(3);
        const joined = RANK_RULE_LINES.join('\n');
        expect(joined).toContain('工坊分');
        expect(joined).toContain('零道具500');
        expect(joined).toContain('总榜');
        expect(joined).not.toContain('4200');
        expect(RANK_DAILY_RULE_LINES).toEqual([
            '每日挑战 = 全员同图 · 零门槛 · 当日首通领豆',
            '品质分 = 星级×1000 + 剩余时间×1000',
            '今日榜 = 当日最佳分 · 每日 0 点清零',
        ]);
    });

    it('resolveBeadSettleGlint：八款材质两档 + 未知/原型键回落 hole-seal', () => {
        const expected: Record<string, 'hole-seal' | 'surface-sheen'> = {
            'facet-4': 'hole-seal',
            matte: 'hole-seal',
            jelly: 'hole-seal',
            pearl: 'surface-sheen',
            'ceramic-glaze': 'surface-sheen',
            'celadon-crackle': 'surface-sheen',
            'amber-beeswax': 'surface-sheen',
            'wood-lacquer': 'surface-sheen',
        };
        for (const [id, glint] of Object.entries(expected)) {
            expect(resolveBeadSettleGlint(id), id).toBe(glint);
            expect(BEAD_MATERIAL_FEEDBACK_TABLE[id]!.settleGlint, id).toBe(glint);
        }
        expect(resolveBeadSettleGlint(undefined)).toBe('hole-seal');
        expect(resolveBeadSettleGlint('')).toBe('hole-seal');
        expect(resolveBeadSettleGlint('unknown-material')).toBe('hole-seal');
        expect(resolveBeadSettleGlint('toString')).toBe('hole-seal');
        expect(resolveBeadSettleGlint('__proto__')).toBe('hole-seal');
        expect(resolveBeadSettleGlint('constructor')).toBe('hole-seal');
    });
});

// ────────────────────────────── 2. U1 盘缘优先级栈 + 告急闹钟

describe('WXG-T-1350 · spec §6-1：盘缘唯一优先级栈与告急两段递进', () => {
    it('U1 告急珊瑚红命中 ⇒ Fever 熔金让位盘缘；无告急 ⇒ Fever 在场', () => {
        const feverBase: Snap = {
            ...baseSnap(),
            phaseElapsed: 0,
            flowComboTier: 4,
            flowComboWindowRatio: 0.5,
            panoramaMode: 0,
            urgentVisual: false,
            reduceMotion: false,
        };
        const withFever = render(feverBase);
        const goldAlphas = (m: RenderModel): number[] =>
            m.commands
                .filter((c): c is RectCmd => c.kind === 'rect' && isGold(c.fill))
                .map((c) => alphaOf(c.fill!));
        expect(goldAlphas(withFever).filter((a) => Math.abs(a - 0.25) < 1e-6).length).toBeGreaterThanOrEqual(4);
        expect(goldAlphas(withFever).filter((a) => Math.abs(a - 0.15) < 1e-6).length).toBeGreaterThanOrEqual(4);

        const withUrgent: Snap = { ...feverBase, urgentVisual: true };
        const mUrgent = render(withUrgent);
        // Fever 让位：盘缘不再出现暖金 α0.25/0.15 灯晕
        expect(goldAlphas(mUrgent).filter((a) => Math.abs(a - 0.25) < 1e-6 || Math.abs(a - 0.15) < 1e-6)).toHaveLength(0);
        // 盘缘只绘 U1 珊瑚红双层宽光晕（back:true polygon）
        const halos = mUrgent.commands.filter(
            (c): c is PolyCmd =>
                c.kind === 'polygon' &&
                c.stroke === PLAY_PLAN_D_TOKENS.urgentGlow &&
                c.back === true,
        );
        expect(halos.length).toBeGreaterThanOrEqual(2);
        expect(halos.length % 2).toBe(0);
        expect(halos.some((c) => Math.abs(c.alpha! - 0.25) < 1e-6 && c.lineWidth === 6)).toBe(true);
        expect(halos.some((c) => Math.abs(c.alpha! - 0.1125) < 1e-6 && c.lineWidth === 18)).toBe(true);
    });

    it('T-Fix-01 告急宽光晕无 fill 且严格先于 drawBoardOutline 与全部珠体命令', () => {
        const snap: Snap = {
            ...baseSnap(),
            phaseElapsed: 0,
            urgentVisual: true,
            panoramaMode: 0,
            reduceMotion: false,
            showLocateHint: false,
        };
        const m = render(snap);
        const haloIdx: number[] = [];
        m.commands.forEach((c, idx) => {
            if (c.kind === 'polygon' && c.stroke === PLAY_PLAN_D_TOKENS.urgentGlow && c.back === true) {
                expect(c.fill).toBeUndefined();
                haloIdx.push(idx);
            }
        });
        expect(haloIdx.length).toBeGreaterThanOrEqual(2);
        const outlineIdx: number[] = [];
        m.commands.forEach((c, idx) => {
            if (c.kind === 'polygon' && c.fill === DEFAULT_PALETTE.shadowInk && c.back === true) outlineIdx.push(idx);
        });
        expect(outlineIdx.length).toBeGreaterThan(0);
        const beadFill = new Set<string>();
        for (let ci = 0; ci < 8; ci++) beadFill.add(endpointOf(DEMO_BEAD_INKS, ci).lit);
        const beadIdx: number[] = [];
        m.commands.forEach((c, idx) => {
            if (c.kind === 'polygon' && typeof c.fill === 'string' && beadFill.has(c.fill)) beadIdx.push(idx);
        });
        expect(beadIdx.length).toBeGreaterThan(0);
        expect(Math.max(...haloIdx)).toBeLessThan(Math.min(...outlineIdx));
        expect(Math.max(...haloIdx)).toBeLessThan(Math.min(...beadIdx));
    });

    it('T-Fix-03 放大态绘 U 型红晕框锚 PUZZLE_BAND 三边（α 0.16↔0.34，D1 静态 0.25，无底边）', () => {
        const mk = (over: Partial<Snap>): Snap => ({
            ...baseSnap(),
            urgentVisual: true,
            reduceMotion: false,
            panoramaMode: 1,
            phaseElapsed: 0,
            // 真实放大越界快照：棋盘上/左越出可视盘面带（旧 comboBoardRect 锚定会整框落出屏外）
            gridLeft: -220,
            gridTop: PUZZLE_BAND.yMax + 180,
            ...over,
        });
        const base = mk({});
        expect(base.gridLeft).toBeLessThan(0);
        expect(base.gridTop).toBeGreaterThan(PUZZLE_BAND.yMax);
        const urgentRects = (m: RenderModel): RectCmd[] =>
            m.commands.filter((c): c is RectCmd => c.kind === 'rect' && isUrgentGlow(c.fill));
        const solidAlphas = (m: RenderModel, alpha: number): number =>
            urgentRects(m).filter((c) => Math.abs(alphaOf(c.fill!) - alpha) < 1e-6).length;

        const m0 = render(base);
        const rects0 = urgentRects(m0);
        const eps = 1e-6;
        expect(rects0).toHaveLength(6); // 外羽化 3 + 内实体 3
        for (const c of rects0) {
            expect(c.x).toBeGreaterThanOrEqual(-eps);
            expect(c.y).toBeGreaterThanOrEqual(PUZZLE_BAND.yMin - eps);
            expect(c.x + c.w).toBeLessThanOrEqual(DESIGN_W + eps);
            expect(c.y + c.h).toBeLessThanOrEqual(PUZZLE_BAND.yMax + eps);
        }
        // 无底边：yMin 上没有任何横向通栏
        expect(
            rects0.some(
                (c) => Math.abs(c.y - PUZZLE_BAND.yMin) < eps && Math.abs(c.w - DESIGN_W) < eps,
            ),
        ).toBe(false);
        expect(solidAlphas(m0, 0.25)).toBe(3);
        expect(solidAlphas(m0, 0.25 * 0.45)).toBe(3);
        const hasRect = (x: number, y: number, w: number, h: number, alpha: number): boolean =>
            rects0.some(
                (c) =>
                    Math.abs(c.x - x) < eps &&
                    Math.abs(c.y - y) < eps &&
                    Math.abs(c.w - w) < eps &&
                    Math.abs(c.h - h) < eps &&
                    Math.abs(alphaOf(c.fill!) - alpha) < eps,
            );
        const bandH = PUZZLE_BAND.yMax - PUZZLE_BAND.yMin;
        // 顶部外羽化 / 内实体：横向通栏贴 yMax 内沿
        expect(hasRect(0, PUZZLE_BAND.yMax - 18, DESIGN_W, 18, 0.25 * 0.45)).toBe(true);
        expect(hasRect(0, PUZZLE_BAND.yMax - 6, DESIGN_W, 6, 0.25)).toBe(true);
        // 左右外羽化 / 内实体：竖向贴带内沿
        expect(hasRect(0, PUZZLE_BAND.yMin, 18, bandH, 0.25 * 0.45)).toBe(true);
        expect(hasRect(DESIGN_W - 18, PUZZLE_BAND.yMin, 18, bandH, 0.25 * 0.45)).toBe(true);
        expect(hasRect(0, PUZZLE_BAND.yMin, 6, bandH, 0.25)).toBe(true);
        expect(hasRect(DESIGN_W - 6, PUZZLE_BAND.yMin, 6, bandH, 0.25)).toBe(true);
        // 放大态不走非放大态双层宽光晕 polygon
        expect(
            m0.commands.filter(
                (c): c is PolyCmd =>
                    c.kind === 'polygon' && c.stroke === PLAY_PLAN_D_TOKENS.urgentGlow && c.back === true,
            ),
        ).toHaveLength(0);

        // 呼吸峰/谷：0.225s ⇒ 0.34；0.675s ⇒ 0.16
        expect(solidAlphas(render(mk({ phaseElapsed: 0.225 })), 0.34)).toBe(3);
        expect(solidAlphas(render(mk({ phaseElapsed: 0.675 })), 0.16)).toBe(3);
        // D1 静态常亮 0.25
        expect(solidAlphas(render(mk({ phaseElapsed: 0.225, reduceMotion: true })), 0.25)).toBe(3);
    });

    it('T-Fix-04 U1 告急命中 ⇒ Lv3 burst 三层灯晕与续连微脉冲灯晕均让位，星芒保留', () => {
        const comboBase: Partial<Snap> = {
            phaseElapsed: 0,
            panoramaMode: 0,
            urgentVisual: true,
            reduceMotion: false,
            flowComboTier: 3,
            flowComboWindowRatio: 0,
            comboVfxKind: 'burst',
            comboVfxProgress: 0.5,
            comboVfxRow: 2,
            comboVfxCol: 2,
            comboPulseProgress: 0,
            comboPulseTier: 0,
            comboPulseRow: -1,
            comboPulseCol: -1,
            showLocateHint: false,
        };
        const goldRects = (m: RenderModel): RectCmd[] =>
            m.commands.filter((c): c is RectCmd => c.kind === 'rect' && isGold(c.fill));
        const goldStars = (m: RenderModel): PolyCmd[] =>
            m.commands.filter((c): c is PolyCmd => c.kind === 'polygon' && isGold(c.stroke));

        const burstOnly = render({ ...baseSnap(), ...comboBase, urgentVisual: false });
        const burstWithUrgent = render({ ...baseSnap(), ...comboBase });
        // burst 三层灯晕（3×4 rect）全部让位
        expect(goldRects(burstOnly).length - goldRects(burstWithUrgent).length).toBe(12);
        // 星芒保留（8 枚金边菱形）
        expect(goldStars(burstWithUrgent).length).toBe(goldStars(burstOnly).length);
        expect(goldStars(burstWithUrgent).length).toBeGreaterThanOrEqual(8);
        // 续连微脉冲（comboPulseTier≥3）四边灯晕同样被优先级栈阻断
        const withPulse = render({ ...baseSnap(), ...comboBase, comboPulseProgress: 0.5, comboPulseTier: 3 });
        expect(goldRects(withPulse).length).toBe(goldRects(burstWithUrgent).length);
    });

    it('T-Fix-04 Lv4 Fever 在场 ⇒ Lv3 burst 灯晕让位，Fever 熔金双层与星芒保留', () => {
        const feverBase: Partial<Snap> = {
            phaseElapsed: 0,
            panoramaMode: 0,
            urgentVisual: false,
            reduceMotion: false,
            flowComboTier: 4,
            flowComboWindowRatio: 0.5,
            showLocateHint: false,
        };
        const goldRects = (m: RenderModel): RectCmd[] =>
            m.commands.filter((c): c is RectCmd => c.kind === 'rect' && isGold(c.fill));
        const goldAlphas = (m: RenderModel): number[] => goldRects(m).map((c) => alphaOf(c.fill!));
        const goldStars = (m: RenderModel): PolyCmd[] =>
            m.commands.filter((c): c is PolyCmd => c.kind === 'polygon' && isGold(c.stroke));
        const countAlpha = (m: RenderModel, a: number): number =>
            goldAlphas(m).filter((x) => Math.abs(x - a) < 1e-6).length;

        const feverOnly = render({ ...baseSnap(), ...feverBase });
        const feverBurst = render({
            ...baseSnap(),
            ...feverBase,
            comboVfxKind: 'burst',
            comboVfxProgress: 0.5,
            comboVfxRow: 2,
            comboVfxCol: 2,
        });
        // Fever 双层熔金（α 0.25 / 0.15 各 4 rect）在场，burst 三层灯晕零追加
        expect(countAlpha(feverOnly, 0.25)).toBe(4);
        expect(countAlpha(feverOnly, 0.15)).toBe(4);
        expect(goldRects(feverBurst).length).toBe(goldRects(feverOnly).length);
        expect(countAlpha(feverBurst, 0.2)).toBe(0);
        expect(countAlpha(feverBurst, 0.12)).toBe(0);
        expect(countAlpha(feverBurst, 0.06)).toBe(0);
        // 星芒保留
        expect(goldStars(feverBurst).length).toBeGreaterThanOrEqual(8);
        // 续连微脉冲灯晕同样让位 Fever
        const feverPulse = render({
            ...baseSnap(),
            ...feverBase,
            comboPulseProgress: 0.5,
            comboPulseTier: 3,
            comboPulseRow: -1,
            comboPulseCol: -1,
        });
        expect(goldRects(feverPulse).length).toBe(goldRects(feverOnly).length);
    });

    it('告急同频（[WXG-T-1428]）：背板静止、红晕/急摇/声波弧单一节拍、D1 静退', () => {
        const timerCy = hudTimerCy(baseSnap());
        const findCapsule = (m: RenderModel, fill: string): RectCmd | undefined =>
            m.commands.find(
                (c): c is RectCmd => c.kind === 'rect' && c.fill === fill && c.stroke !== undefined && c.lineWidth === 2.5,
            );
        const findTimerText = (m: RenderModel, label: string): TextCmd | undefined =>
            m.commands.find((c): c is TextCmd => c.kind === 'text' && c.text === label && c.font === UI_FONT.stat);
        const findHalos = (m: RenderModel): RectCmd[] =>
            m.commands.filter(
                (c): c is RectCmd => c.kind === 'rect' && c.back === true && isUrgentGlow(c.stroke),
            );
        const iconOf = (m: RenderModel): CircleCmd[] =>
            m.commands.filter(
                (c): c is CircleCmd => c.kind === 'circle' && Math.abs(c.r - 11.5) < 1e-6 && Math.abs(c.y - timerCy) < 1e-6,
            );
        const capLeft = DESIGN_W / 2 - TIMER_CAPSULE.w / 2;

        const warnSnap: Snap = {
            ...baseSnap(),
            mode: 'normal',
            urgentVisual: true,
            urgentSprint: false,
            urgent: true,
            remaining: 8,
            pulseClock: 150,
            timerBounceProgress: 0,
            reduceMotion: false,
        };
        // 背板静止：任何拍位胶囊几何恒等（旧 1.10×/1.14× 缩放 + swayX 撤除）
        for (const clock of [75, 150, 300, 700]) {
            const cap = findCapsule(render({ ...warnSnap, pulseClock: clock }), PLAY_PLAN_D_TOKENS.urgentWoodBg)!;
            expect(cap).toBeDefined();
            expect(cap.w).toBeCloseTo(TIMER_CAPSULE.w, 6);
            expect(cap.h).toBeCloseTo(TIMER_CAPSULE.h, 6);
            expect(cap.x).toBeCloseTo(capLeft, 6);
            expect(cap.y).toBeCloseTo(timerCy - TIMER_CAPSULE.h / 2, 6);
            expect(cap.radius).toBeCloseTo(TIMER_CAPSULE.radius, 6);
        }
        // `[WXG-T-1434]` 告急红晕：内外双层同频脉冲描边（back:true），由 uPulse 驱动线宽与 α。
        // bt=0.5（clock=170）⇒ pulse=1 峰值；休止窗（clock=341）⇒ pulse=0。
        const mBeat = render({ ...warnSnap, pulseClock: 170 });
        const mIdle = render({ ...warnSnap, pulseClock: 341 });
        const hBeat = findHalos(mBeat);
        expect(hBeat).toHaveLength(2);
        expect(hBeat[0]!.lineWidth).toBeCloseTo(4, 6);
        expect(alphaOf(hBeat[0]!.stroke!)).toBeCloseTo(0.78, 6);
        expect(hBeat[1]!.lineWidth).toBeCloseTo(11, 6);
        expect(alphaOf(hBeat[1]!.stroke!)).toBeCloseTo(0.3, 6);
        const hIdle = findHalos(mIdle);
        expect(hIdle).toHaveLength(2);
        expect(alphaOf(hIdle[0]!.stroke!)).toBeCloseTo(0, 6);
        expect(alphaOf(hIdle[1]!.stroke!)).toBeCloseTo(0, 6);
        // 图标仅绕心旋转（零水平平移）：icx 恒 = capLeft + 46
        expect(iconOf(render({ ...warnSnap, pulseClock: 150 }))[0]!.x).toBeCloseTo(capLeft + 46, 6);
        // 左右对称暖金声波弧：仅 uPulse > 0.15 时绘制；峰值 2 侧 × 2 弧 × 2 段 = 8 条
        const wavePrefix = prefixOf(WOOD_CONTROL_INK.goldAccent);
        const waves = (m: RenderModel): LineCmd[] =>
            m.commands.filter(
                (c): c is LineCmd =>
                    c.kind === 'line' && c.lineWidth === 2 && typeof c.stroke === 'string' && c.stroke.startsWith(wavePrefix),
            );
        expect(waves(mBeat)).toHaveLength(8);
        expect(alphaOf(waves(mBeat)[0]!.stroke!)).toBeCloseTo(1, 6);
        expect(waves(mIdle)).toHaveLength(0);
        // 倒计时文字与图标本体恒 α=1（不随 uPulse 闪暗）
        expect(findTimerText(mBeat, '00:08')!.alpha).toBe(1);
        // 预警读数象牙白 + 静止几何
        const txtWarn = findTimerText(mBeat, '00:08')!;
        expect(txtWarn).toBeDefined();
        expect(txtWarn.fill).toBe(PLAY_PLAN_D_TOKENS.urgentTimerText);
        expect(txtWarn.x).toBeCloseTo(DESIGN_W / 2 + 22, 6);
        // 冲刺拍：暖红读数 + ±10° 周期 600ms（胶囊仍静止）
        const sprintSnap: Snap = { ...warnSnap, urgentSprint: true, remaining: 4 };
        const mSprint = render({ ...sprintSnap, pulseClock: 90 });
        expect(findCapsule(mSprint, PLAY_PLAN_D_TOKENS.urgentWoodBg)!.w).toBeCloseTo(TIMER_CAPSULE.w, 6);
        expect(findTimerText(mSprint, '00:04')!.fill).toBe(WOOD_CONTROL_INK.dangerText);
        const envS160 = urgentClockEnvelope(4, true, true, 160, false);
        expect(envS160.angleRad).not.toBe(0);
        expect(iconOf(mSprint)[0]!.x).toBeCloseTo(capLeft + 46, 6);
        // D1：红晕静态可辨（uPulse=0.6 ⇒ 内层 α=0.78·0.6）+ 零摇 + 零声波弧 + 象牙白/暖红静态读数
        const mD1 = render({ ...warnSnap, reduceMotion: true });
        expect(alphaOf(findHalos(mD1)[0]!.stroke!)).toBeCloseTo(0.78 * 0.6, 6);
        expect(waves(mD1)).toHaveLength(0);
        expect(iconOf(mD1)[0]!.x).toBeCloseTo(capLeft + 46, 6);
        expect(findTimerText(mD1, '00:08')!.fill).toBe(PLAY_PLAN_D_TOKENS.urgentTimerText);
        const mD1Sprint = render({ ...sprintSnap, reduceMotion: true });
        expect(findTimerText(mD1Sprint, '00:04')!.fill).toBe(WOOD_CONTROL_INK.dangerText);
        // !urgentVisual ⇒ 中性静止（恒等几何 + 告急象牙白读数）
        const mNoVis = render({ ...warnSnap, urgentVisual: false, urgentSprint: false });
        const capNoVis = findCapsule(mNoVis, PLAY_PLAN_D_TOKENS.urgentWoodBg)!;
        expect(capNoVis).toBeDefined();
        expect(capNoVis.w).toBeCloseTo(TIMER_CAPSULE.w, 6);
        expect(capNoVis.h).toBeCloseTo(TIMER_CAPSULE.h, 6);
        expect(findTimerText(mNoVis, '00:08')!.fill).toBe(PLAY_PLAN_D_TOKENS.urgentTimerText);
    });
});

// ────────────────────────────── 3. E1–E3 定位脉冲

describe('WXG-T-1350 · spec §6-2：E1–E3 三层夹心环双钳位与色盲联动', () => {
    it('source=3 smart：仅 320ms 轻细环闪过，无锁框无字无驻留', () => {
        const snap = pulseSnap({ locatePulseSource: 3, locatePulseProgress: 0.2, locateHoldProgress: 0.5 });
        const c = cellCenter(snap, 0, 3);
        const half = snap.gridCell / 2;
        const m = render(snap);
        const smartWindow = 320 / LOCATE_PULSE_MS;
        const smartR = fitRingRadius(locatePulseScreenRadius(snap.gridCell, 0.2), 1.6, snap.gridPitch);
        const rings = circlesAt(m, c.x, c.y).filter((k) => Math.abs(k.r - smartR) < 1e-6);
        expect(rings).toHaveLength(1);
        expect(rings[0]!.lineWidth).toBeCloseTo(1.6, 6);
        expect(rings[0]!.stroke).toBe(
            withAlpha(DEFAULT_PALETTE.hintBlue, 0.7 * Math.sin((0.2 / smartWindow) * Math.PI)),
        );
        // 无锁框
        const lockFrames = m.commands.filter(
            (k): k is RectCmd =>
                k.kind === 'rect' &&
                typeof k.stroke === 'string' &&
                Math.abs(k.x - (c.x - half)) < 1e-6 &&
                Math.abs(k.y - (c.y - half)) < 1e-6 &&
                Math.abs(k.w - snap.gridCell) < 1e-6 &&
                Math.abs(k.h - snap.gridCell) < 1e-6,
        );
        expect(lockFrames).toHaveLength(0);
        // 无「先移开露洞」字
        expect(m.commands.filter((k) => k.kind === 'text' && k.text === '先移开露洞')).toHaveLength(0);
        // 超出 320ms 窗 ⇒ 目标格心无 hintBlue 描边环
        const late = render(pulseSnap({ locatePulseSource: 3, locatePulseProgress: 0.6, locateHoldProgress: 0.5 }));
        const lateHint = circlesAt(late, c.x, c.y).filter(
            (k) => typeof k.stroke === 'string' && k.stroke.startsWith(HINT_PREFIX),
        );
        expect(lateHint).toHaveLength(0);
    });

    it('E2 三层夹心环：gridCell=10 与 36 双钳位，stroke=panel/shadowInk/hintBlue，零金色', () => {
        for (const gridCell of [10, 36]) {
            const snap = pulseSnap({
                gridCell,
                locatePulseSource: 1,
                locatePulseKind: 0,
                locatePulseProgress: 0.5,
                locateHoldProgress: 0,
            });
            const c = cellCenter(snap, 0, 3);
            const m = render(snap);
            const raw = { ...sandwichRingWidths(gridCell) };
            const fit = sandwichFit(gridCell, snap.gridPitch, locatePulseScreenRadius(gridCell, 0) + raw.haloW / 2);
            const wInk = fit.mainW + 2 * fit.inkW;
            const wHalo = wInk + 2 * fit.haloW;
            const r = locatePulseScreenRadius(gridCell, 0.5) * fit.k;
            const circles = circlesAt(m, c.x, c.y);
            const expectRing = (stroke: string, lw: number) => {
                const hits = circles.filter((k) => k.stroke === stroke);
                expect(hits, `cell=${gridCell} stroke=${stroke}`).toHaveLength(1);
                expect(hits[0]!.lineWidth).toBeCloseTo(lw, 6);
                expect(hits[0]!.r).toBeCloseTo(r, 6);
            };
            expectRing(withAlpha(DEFAULT_PALETTE.panel, 1), wHalo);
            expectRing(withAlpha(DEFAULT_PALETTE.shadowInk, 1), wInk);
            expectRing(withAlpha(DEFAULT_PALETTE.hintBlue, 1), fit.mainW);
            // 外缘钳位：r + 最大线宽/2 ≤ 格距/2 − 1（裁定 B 全通道环钳位）
            expect(r + wHalo / 2).toBeLessThanOrEqual(snap.gridPitch / 2 - 1 + 1e-9);
            // 禁金靠近珠面
            expect(circles.some((k) => isGold(k.stroke) || isGold(k.fill))).toBe(false);
            // 双钳位区间
            expect(raw.haloW).toBeGreaterThanOrEqual(2.8);
            expect(raw.haloW).toBeLessThanOrEqual(6.5);
            expect(raw.inkW).toBeGreaterThanOrEqual(1.0);
            expect(raw.inkW).toBeLessThanOrEqual(1.5);
            expect(raw.mainW).toBeGreaterThanOrEqual(1.8);
            expect(raw.mainW).toBeLessThanOrEqual(3.5);
        }
    });

    it('E1 驻留锁框（[WXG-T-1428] 全圆形）：locateHoldProgress>0 绘三层同心锁环且不叠画收拢环', () => {
        const snap = pulseSnap({
            locatePulseSource: 1,
            locatePulseKind: 0,
            locatePulseProgress: 0.5,
            locateHoldProgress: 0.4,
        });
        const c = cellCenter(snap, 0, 3);
        const raw = { ...sandwichRingWidths(snap.gridCell) };
        const rawHaloTotal = raw.mainW + 2 * raw.inkW + 2 * raw.haloW;
        const fit = sandwichFit(snap.gridCell, snap.gridPitch, snap.gridCell / 2 + rawHaloTotal / 2);
        const lr = (snap.gridCell * fit.k) / 2;
        const wInk = fit.mainW + 2 * fit.inkW;
        const wHalo = wInk + 2 * fit.haloW;
        const m = render(snap);
        const frames = circlesAt(m, c.x, c.y).filter((k) => Math.abs(k.r - lr) < 1e-6);
        expect(frames).toHaveLength(3);
        const byStroke = (stroke: string) => frames.find((f) => f.stroke === stroke);
        const fHalo = byStroke(withAlpha(DEFAULT_PALETTE.panel, 1))!;
        const fInk = byStroke(withAlpha(DEFAULT_PALETTE.shadowInk, 1))!;
        const fMain = byStroke(withAlpha(DEFAULT_PALETTE.hintBlue, 1))!;
        expect(fHalo).toBeDefined();
        expect(fInk).toBeDefined();
        expect(fMain).toBeDefined();
        expect(fHalo.lineWidth).toBeCloseTo(wHalo, 6);
        expect(fInk.lineWidth).toBeCloseTo(wInk, 6);
        expect(fMain.lineWidth).toBeCloseTo(fit.mainW, 6);
        // hold 期不叠画收拢环 ⇒ 夹心三色描边圆仅锁环一层一组
        expect(
            circlesAt(m, c.x, c.y).filter(
                (k) =>
                    k.stroke === withAlpha(DEFAULT_PALETTE.hintBlue, 1) ||
                    k.stroke === withAlpha(DEFAULT_PALETTE.shadowInk, 1) ||
                    k.stroke === withAlpha(DEFAULT_PALETTE.panel, 1),
            ),
        ).toHaveLength(3);
        // 旧 rect 三层锁框已撤（定位环家族全统一圆形）
        expect(
            m.commands.filter(
                (k): k is RectCmd =>
                    k.kind === 'rect' &&
                    typeof k.stroke === 'string' &&
                    (k.stroke === withAlpha(DEFAULT_PALETTE.hintBlue, 1) || k.stroke === withAlpha(DEFAULT_PALETTE.panel, 1)) &&
                    Math.abs(k.x - (c.x - lr)) < 1e-6,
            ),
        ).toHaveLength(0);
        // 外缘钳位 + 锁环不带金色
        expect(lr + wHalo / 2).toBeLessThanOrEqual(snap.gridPitch / 2 - 1 + 1e-9);
        expect(frames.some((f) => isGold(f.stroke) || isGold(f.fill))).toBe(false);
    });

    it('E3 空落点（kind=1）：三层同心锁环 + 珠孔呼吸虚影（0.33↔0.42 / D1 0.33）+ ghostSymbol 联动', () => {
        const base = pulseSnap({
            locatePulseSource: 1,
            locatePulseKind: 1,
            locatePulseProgress: 0.5,
            locateHoldProgress: 0,
            pulseClock: 0,
        });
        const c = cellCenter(base, 0, 3);
        const raw = { ...sandwichRingWidths(base.gridCell) };
        const rawHaloTotal = raw.mainW + 2 * raw.inkW + 2 * raw.haloW;
        const fit = sandwichFit(base.gridCell, base.gridPitch, base.gridCell / 2 + rawHaloTotal / 2);
        const lr = (base.gridCell * fit.k) / 2;
        const widths = raw;
        const m0 = render(base);
        // 三层同心锁环（[WXG-T-1428] rect → 全圆形，按格距等比钳位）
        const lockCircles = circlesAt(m0, c.x, c.y).filter((k) => Math.abs(k.r - lr) < 1e-6);
        expect(lockCircles).toHaveLength(3);
        for (const k of lockCircles) {
            expect([withAlpha(DEFAULT_PALETTE.panel, 1), withAlpha(DEFAULT_PALETTE.shadowInk, 1), withAlpha(DEFAULT_PALETTE.hintBlue, 1)]).toContain(k.stroke);
        }

        // 孔虚影：pulseClock 0 ⇒ α 0.33；峰 250ms ⇒ α 0.42；D1 恒 0.33（α 数值比较，避浮点串脆性）
        const holeAt = (m: RenderModel, alpha: number) =>
            circlesAt(m, c.x, c.y).filter(
                (k) =>
                    typeof k.stroke === 'string' &&
                    k.stroke.startsWith(prefixOf(DEFAULT_PALETTE.shadowInk)) &&
                    Math.abs(alphaOf(k.stroke) - alpha) < 1e-9 &&
                    Math.abs(k.r - base.gridCell * 0.16) < 1e-6 &&
                    Math.abs((k.lineWidth ?? 0) - widths.inkW) < 1e-6,
            );
        expect(holeAt(m0, 0.33)).toHaveLength(1);
        const mPeak = render({ ...base, pulseClock: DANGER_PULSE_MS / 4 });
        expect(holeAt(mPeak, 0.42)).toHaveLength(1);
        const mD1 = render({ ...base, reduceMotion: true, pulseClock: DANGER_PULSE_MS / 4 });
        expect(holeAt(mD1, 0.33)).toHaveLength(1);
        expect(holeAt(mD1, 0.42)).toHaveLength(0);

        // ghostSymbol 联动：色 1 = ring（1 条 circle）
        const noGhost = render({ ...base, ghostSymbol: false });
        const withGhost = render({ ...base, ghostSymbol: true });
        expect(withGhost.commands.length - noGhost.commands.length).toBe(1);
        const ghostR = base.gridCell * 0.8 * (13 / 64);
        const ghostLw = Math.max(2, base.gridCell * 0.8 * (3 / 64));
        const ghostHits = circlesAt(withGhost, c.x, c.y).filter(
            (k) =>
                k.stroke === withAlpha(beadColorOf(DEMO_BEAD_INKS, 1), EMPTY_GHOST_ALPHA) &&
                Math.abs(k.r - ghostR) < 1e-6 &&
                Math.abs((k.lineWidth ?? 0) - ghostLw) < 1e-6,
        );
        expect(ghostHits).toHaveLength(1);
        const ghostHitsOff = circlesAt(noGhost, c.x, c.y).filter(
            (k) => k.stroke === withAlpha(beadColorOf(DEMO_BEAD_INKS, 1), EMPTY_GHOST_ALPHA),
        );
        expect(ghostHitsOff).toHaveLength(0);
    });

    it('E3 挡路豆（kind=2 · [WXG-T-1428]）：零位移单色 hintBlue 虚线圆框 + 格顶双折符 ⌃⌃，D1 静态帧', () => {
        const snap = pulseSnap({
            locatePulseSource: 1,
            locatePulseKind: 2,
            locatePulseColorIdx: 1,
            locatePulseProgress: 0.5,
            locateHoldProgress: 0,
        });
        const c = cellCenter(snap, 0, 3);
        const half = snap.gridCell / 2;
        const br = Math.min(half * 0.94, snap.gridPitch / 2 - 4);
        const inkAt = (clock: number, rm = false): number => {
            if (rm) return 1.0;
            const cyc = ((clock % 600) + 600) % 600;
            return 0.75 + 0.25 * (0.5 + 0.5 * Math.sin((cyc / 600) * Math.PI * 2));
        };
        const hintLines = (m: RenderModel): LineCmd[] =>
            m.commands.filter(
                (k): k is LineCmd =>
                    k.kind === 'line' && typeof k.stroke === 'string' && k.stroke.startsWith(HINT_PREFIX),
            );
        const ringSegs = (m: RenderModel): LineCmd[] =>
            hintLines(m).filter(
                (k) =>
                    k.lineWidth === 3 &&
                    Math.abs(Math.hypot(k.x1 - c.x, k.y1 - c.y) - br) < 1e-6 &&
                    Math.abs(Math.hypot(k.x2 - c.x, k.y2 - c.y) - br) < 1e-6,
            );
        const caretSegs = (m: RenderModel): LineCmd[] =>
            hintLines(m).filter((k) => k.lineWidth === 3.8 && k.y1 > c.y + half);

        // 任何帧：零「先移开露洞」文字、零深胡桃胶囊、禁金、旧 5 帧式投影/折角/光迹全撤
        for (const clock of [0, 150, 300, 500]) {
            const m = render({ ...snap, pulseClock: clock });
            expect(m.commands.some((k) => k.kind === 'text' && k.text === '先移开露洞')).toBe(false);
            expect(m.commands.some((k) => k.kind === 'rect' && k.fill === withAlpha(WOOD_TOAST_INK.bgMid, 0.95))).toBe(false);
            const allLines = m.commands.filter((k): k is LineCmd => k.kind === 'line');
            expect(allLines.some((k) => isGold(k.stroke))).toBe(false);
            expect(circlesAt(m, c.x, c.y).some((k) => isGold(k.stroke) || isGold(k.fill))).toBe(false);
            expect(allLines.some((k) => k.stroke === withAlpha(DEFAULT_PALETTE.shadowInk, 0.9) && k.lineWidth === 7)).toBe(false);
        }
        // 虚线圆框：16 段 3px 同墨短弧落在半径 br 圆上；呼吸同频 0.75↔1.0
        const mPeak = render({ ...snap, pulseClock: 150 });
        expect(ringSegs(mPeak)).toHaveLength(16);
        expect(alphaOf(ringSegs(mPeak)[0]!.stroke!)).toBeCloseTo(inkAt(150), 6); // 峰 = 1.0
        expect(inkAt(450)).toBeCloseTo(0.75, 6); // 谷
        expect(alphaOf(ringSegs(render({ ...snap, pulseClock: 450 }))[0]!.stroke!)).toBeCloseTo(0.75, 6);
        // 格顶双折符 ⌃⌃：4 条 3.8px 同墨主线（格底缘以下，另垫 4 条暖白衬底）
        expect(caretSegs(mPeak)).toHaveLength(4);
        expect(alphaOf(caretSegs(mPeak)[0]!.stroke!)).toBeCloseTo(inkAt(150), 6);
        // D1 静态帧：同频峰值 α=1.0，零往复 + 无文字
        const mD1 = render({ ...snap, reduceMotion: true });
        expect(ringSegs(mD1)).toHaveLength(16);
        expect(alphaOf(ringSegs(mD1)[0]!.stroke!)).toBeCloseTo(1.0, 6);
        expect(caretSegs(mD1)).toHaveLength(4);
        expect(mD1.commands.some((k) => k.kind === 'text' && k.text === '先移开露洞')).toBe(false);
    });
});

// ────────────────────────────── 4. M1 落座微光 + M5 进度条

describe('WXG-T-1350 · spec §6-3：M1 材质分流微光（D1 跳过）', () => {
    function popSnap(beadStyle: string, over: Partial<Snap> = {}): Snap {
        return {
            ...baseSnap(),
            placeRow: 2,
            placeCol: 2,
            placeProgress: 0.25,
            beadStyle,
            ironFused: false,
            waveProgress: 0,
            reduceMotion: false,
            ...over,
        };
    }

    it('facet-4（hole-seal）：暖白珠心点 r 0.22·cell → 0 / α 0.75→0，D1 与静态跳过', () => {
        const snap = popSnap('facet-4');
        const c = cellCenter(snap, 2, 2);
        const glintT = 1 - 0.25;
        const m = render(snap);
        const dots = circlesAt(m, c.x, c.y).filter(
            (k) => k.fill === withAlpha(BEAD_HIGHLIGHT_HEX, 0.75 * glintT),
        );
        expect(dots).toHaveLength(1);
        expect(dots[0]!.r).toBeCloseTo(snap.gridCell * 0.22 * glintT, 6);
        // D1 跳过
        const mD1 = render(popSnap('facet-4', { reduceMotion: true }));
        expect(
            circlesAt(mD1, c.x, c.y).filter((k) => k.fill === withAlpha(BEAD_HIGHLIGHT_HEX, 0.75 * glintT)),
        ).toHaveLength(0);
        // placeProgress=0 ⇒ 无落座微光
        const mIdle = render(popSnap('facet-4', { placeProgress: 0 }));
        expect(
            mIdle.commands.filter((k) => k.kind === 'circle' && k.fill === withAlpha(BEAD_HIGHLIGHT_HEX, 0.75)).length,
        ).toBe(0);
    });

    it('ceramic-glaze（surface-sheen）：左上斜阳极细釉面斜掠高光 1 枚 4 顶点多边形', () => {
        const snap = popSnap('ceramic-glaze');
        const glintT = 1 - 0.25;
        const fill = withAlpha(BEAD_HIGHLIGHT_HEX, 0.55 * glintT);
        const m = render(snap);
        const sheen = m.commands.filter((k): k is PolyCmd => k.kind === 'polygon' && k.fill === fill);
        expect(sheen).toHaveLength(1);
        expect(sheen[0]!.count).toBe(4);
        // 顶点在格心左上方向（sx - 0.34gc .. sx + 0.02gc）
        const c = cellCenter(snap, 2, 2);
        const verts = polygonVertices(m, sheen[0]!);
        expect(verts[0]!).toBeCloseTo(c.x - snap.gridCell * 0.34, 6);
        expect(verts[1]!).toBeCloseTo(c.y + snap.gridCell * 0.1, 6);
        expect(verts[2]!).toBeCloseTo(c.x - snap.gridCell * 0.06, 6);
        expect(verts[3]!).toBeCloseTo(c.y + snap.gridCell * 0.34, 6);
        // D1 跳过
        const mD1 = render(popSnap('ceramic-glaze', { reduceMotion: true }));
        expect(mD1.commands.filter((k) => k.kind === 'polygon' && k.fill === fill)).toHaveLength(0);
        // 静态进度 0 跳过
        const mIdle = render(popSnap('ceramic-glaze', { placeProgress: 0 }));
        expect(mIdle.commands.filter((k) => k.kind === 'polygon' && k.fill === fill)).toHaveLength(0);
    });
});

describe('WXG-T-1350 · spec §6-4：M5 3px 完成度进度条', () => {
    const mk = (over: Partial<Snap>): Snap => ({
        ...baseSnap(),
        mode: 'normal',
        urgent: false,
        urgentVisual: false,
        urgentSprint: false,
        timerBounceProgress: 0,
        reduceMotion: false,
        ...over,
    });
    const trackRectOf = (m: RenderModel): RectCmd | undefined =>
        m.commands.find(
            (c): c is RectCmd =>
                c.kind === 'rect' &&
                c.h === 12 &&
                c.fill === withAlpha(WOOD_CONTROL_INK.walnutInset, 0.85) &&
                c.stroke === WOOD_CONTROL_INK.walnutInsetBorder &&
                c.radius === 6,
        );
    const fillRectOf = (m: RenderModel): RectCmd | undefined =>
        m.commands.find(
            (c): c is RectCmd =>
                c.kind === 'rect' && c.h === 9 && c.fill === WOOD_CONTROL_INK.goldAccent && c.radius === 4.5,
        );

    it('fillableTotal=100 / remainingUnplaced=25 ⇒ 暖木嵌金 12px 凹槽胶囊避开齿轮 + 75% 填充 + 右侧百分比', () => {
        const snap = mk({ fillableTotal: 100, remainingUnplaced: 25 });
        const timerCy = hudTimerCy(snap);
        const capLeft = DESIGN_W / 2 - TIMER_CAPSULE.w / 2;
        const capBottom = timerCy - TIMER_CAPSULE.h / 2;
        const infoY = capBottom - 22;
        const mX = 116;
        const mW = 518;
        const mY = infoY - 28;
        const inset = 1.5;
        const m = render(snap);
        const track = trackRectOf(m);
        expect(track).toBeDefined();
        expect(track!.x).toBeCloseTo(mX, 6);
        expect(track!.y).toBeCloseTo(mY, 6);
        expect(track!.w).toBeCloseTo(mW, 6);
        expect(track!.h).toBe(12);
        // 避让断言：进度条顶缘严格在关标描边底缘（infoY - 14）之下，左缘严格避开设置齿轮右缘（98）
        expect(track!.y + track!.h).toBeLessThanOrEqual(infoY - 14);
        expect(track!.x).toBeGreaterThan(98);
        const fill = fillRectOf(m);
        expect(fill).toBeDefined();
        expect(fill!.x).toBeCloseTo(mX + inset, 6);
        expect(fill!.y).toBeCloseTo(mY + inset, 6);
        expect(fill!.w).toBeCloseTo((mW - inset * 2) * 0.75, 6);
        expect(fill!.h).toBe(9);
        // 右侧百分比读数
        expect(m.commands.some((c) => c.kind === 'text' && c.text === '75%')).toBe(true);
        // 顶栏胶囊仍为 220×64（不增顶栏行高；同形纸钮可能多处出现 ⇒ 按几何锚定取计时胶囊）
        const capsules = m.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect' &&
                c.fill === WOOD_CONTROL_INK.confirmBg &&
                c.stroke === WOOD_CONTROL_INK.confirmStroke &&
                c.lineWidth === 2.5 &&
                Math.abs(c.x - capLeft) < 1e-6 &&
                Math.abs(c.y - capBottom) < 1e-6,
        );
        expect(capsules).toHaveLength(1);
        expect(capsules[0]!.w).toBeCloseTo(TIMER_CAPSULE.w, 6);
        expect(capsules[0]!.h).toBeCloseTo(TIMER_CAPSULE.h, 6);
        expect(capsules[0]!.y).toBeCloseTo(capBottom, 6);
    });

    it('满完成 / 未开始 / fillableTotal=0 防除零 / D1 静态 / U1 告急摇晃零偏移', () => {
        const innerW = 518 - 3;
        const full = render(mk({ fillableTotal: 100, remainingUnplaced: 0 }));
        expect(fillRectOf(full)!.w).toBeCloseTo(innerW, 6);
        const none = render(mk({ fillableTotal: 100, remainingUnplaced: 150 }));
        expect(trackRectOf(none)).toBeDefined();
        expect(fillRectOf(none)).toBeUndefined();
        const zeroDen = render(mk({ fillableTotal: 0, remainingUnplaced: 0 }));
        expect(fillRectOf(zeroDen)!.w).toBeCloseTo(innerW, 6);
        // D1 静态同几何
        const d1 = render(mk({ fillableTotal: 100, remainingUnplaced: 25, reduceMotion: true }));
        expect(fillRectOf(d1)!.w).toBeCloseTo(innerW * 0.75, 6);
        // `[WXG-T-1353 · M5]` U1 告急摇晃/缩放态下，进度条坐标与长度完全不变
        const calm = render(mk({ fillableTotal: 100, remainingUnplaced: 25, urgentVisual: false, urgentSprint: false, remaining: 60 }));
        const urgent = render(mk({ fillableTotal: 100, remainingUnplaced: 25, urgentVisual: true, urgentSprint: true, remaining: 5, pulseClock: 120 }));
        expect(trackRectOf(urgent)).toEqual(trackRectOf(calm));
        expect(fillRectOf(urgent)).toEqual(fillRectOf(calm));
    });

    it('`[WXG-T-1353 · E3 / WXG-T-1424]` 密盘 <14px LOD：挡路豆帧 4 双折符跳过、ghostSymbol 跳过；>=14px 恢复全量细节', () => {
        const cellCenter = (snap: Snap, r: number, c: number) => ({
            x: snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * c,
            y: snap.gridTop - snap.gridCell / 2 - snap.gridPitch * r,
        });
        const chevronCount = (m: RenderModel): number =>
            m.commands.filter(
                (c) => c.kind === 'line' && c.stroke.startsWith(HINT_PREFIX) && c.lineWidth === 3.8,
            ).length; // `[WXG-T-1428]` 双折符改单色 hintBlue
        // 挡路豆（kind=2）· 帧 4（双折符轻闪窗口）
        const mkBlock = (cell: number): Snap => ({
            ...baseSnap(),
            gridCell: cell,
            gridPitch: cell + 2,
            locatePulseRow: 0,
            locatePulseCol: 0,
            locatePulseColorIdx: 1,
            locatePulseProgress: 0.5,
            locateHoldProgress: 0,
            locatePulseSource: 1,
            locatePulseKind: 2,
            pulseClock: 500,
        });
        expect(chevronCount(render(mkBlock(10)))).toBe(0);
        expect(chevronCount(render(mkBlock(13.9)))).toBe(0);
        expect(chevronCount(render(mkBlock(14)))).toBe(4);
        expect(chevronCount(render(mkBlock(20)))).toBe(4);
        // 空落点（kind=1）+ ghostSymbol=true vs false：10px 跳过、20px 恢复
        const mkEmpty = (cell: number, ghostSymbol: boolean): Snap => ({
            ...baseSnap(),
            gridCell: cell,
            gridPitch: cell + 2,
            ghostSymbol,
            locatePulseRow: 0,
            locatePulseCol: 0,
            locatePulseColorIdx: 1,
            locatePulseProgress: 0.5,
            locateHoldProgress: 0,
            locatePulseSource: 1,
            locatePulseKind: 1,
        });
        const countAround = (m: RenderModel, snap: Snap): number => {
            const p = cellCenter(snap, 0, 0);
            return m.commands.filter((c) => {
                if (c.kind === 'line') {
                    return Math.abs((c.x1 + c.x2) / 2 - p.x) < snap.gridCell && Math.abs((c.y1 + c.y2) / 2 - p.y) < snap.gridCell;
                }
                if (c.kind === 'circle') {
                    return Math.abs(c.x - p.x) < snap.gridCell * 0.4 && Math.abs(c.y - p.y) < snap.gridCell * 0.4;
                }
                return false;
            }).length;
        };
        const dOn = mkEmpty(10, true);
        const dOff = mkEmpty(10, false);
        expect(countAround(render(dOn), dOn)).toBe(countAround(render(dOff), dOff));
        const bSkipOn = mkEmpty(13.9, true);
        const bSkipOff = mkEmpty(13.9, false);
        expect(countAround(render(bSkipOn), bSkipOn)).toBe(countAround(render(bSkipOff), bSkipOff));
        const bKeepOn = mkEmpty(14, true);
        const bKeepOff = mkEmpty(14, false);
        expect(countAround(render(bKeepOn), bKeepOn)).toBeGreaterThan(countAround(render(bKeepOff), bKeepOff));
        const nOn = mkEmpty(20, true);
        const nOff = mkEmpty(20, false);
        expect(countAround(render(nOn), nOn)).toBeGreaterThan(countAround(render(nOff), nOff));
    });
});

// ────────────────────────────── 5. 寻珠胶囊 / 托盘微光点与微抬 / 清色末环

describe('WXG-T-1350 · spec §3.3：寻珠胶囊复建与冷却', () => {
    const r = LOCATE_HINT_RECT;
    const cx = r.x + r.w / 2; // 56
    const cy = r.y + r.h / 2; // 490

    it('showLocateHint=true ⇒ 纸底 + hintBlue 准星（1 圆 + 4 短刻度，0 文字）；冷却降 α + 底部进度条', () => {
        const snap = { ...baseSnap(), showLocateHint: true, waveProgress: 0, ironFused: false, locateHintCooldown: 0 };
        const m = render(snap);
        const circle = m.commands.find(
            (c): c is CircleCmd =>
                c.kind === 'circle' &&
                Math.abs(c.x - cx) < 1e-6 &&
                Math.abs(c.y - cy) < 1e-6 &&
                c.stroke === withAlpha(DEFAULT_PALETTE.hintBlue, 1) &&
                c.lineWidth === 2,
        );
        expect(circle).toBeDefined();
        expect(circle!.r).toBeCloseTo(10, 6);
        const ticks = m.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect' &&
                c.fill === withAlpha(DEFAULT_PALETTE.hintBlue, 1) &&
                (c.w === 3 || c.h === 3) &&
                c.x >= r.x - 1 &&
                c.x <= r.x + r.w + 1 &&
                c.y >= r.y - 1 &&
                c.y <= r.y + r.h + 1,
        );
        expect(ticks).toHaveLength(4);
        // 0 文字（胶囊范围内无 text 命令）
        const texts = m.commands.filter(
            (c): c is TextCmd =>
                c.kind === 'text' &&
                c.x >= r.x &&
                c.x <= r.x + r.w &&
                c.y >= r.y &&
                c.y <= r.y + r.h,
        );
        expect(texts).toHaveLength(0);

        // 冷却期：图元 α 0.4 + 底部 3px 冷却弧条
        const cooling = render({ ...snap, locateHintCooldown: 0.5 });
        const circleCd = cooling.commands.find(
            (c): c is CircleCmd =>
                c.kind === 'circle' &&
                Math.abs(c.x - cx) < 1e-6 &&
                Math.abs(c.y - cy) < 1e-6 &&
                c.stroke === withAlpha(DEFAULT_PALETTE.hintBlue, 0.4) &&
                c.lineWidth === 2,
        );
        expect(circleCd).toBeDefined();
        expect(
            cooling.commands.filter(
                (c): c is RectCmd =>
                    c.kind === 'rect' &&
                    c.fill === withAlpha(DEFAULT_PALETTE.hintBlue, 0.4) &&
                    (c.w === 3 || c.h === 3),
            ),
        ).toHaveLength(4);
        const bar = cooling.commands.find(
            (c): c is RectCmd =>
                c.kind === 'rect' &&
                Math.abs(c.x - r.x) < 1e-6 &&
                Math.abs(c.y - r.y) < 1e-6 &&
                c.h === 3 &&
                c.fill === withAlpha(DEFAULT_PALETTE.hintBlue, 0.7),
        );
        expect(bar).toBeDefined();
        expect(bar!.w).toBeCloseTo(r.w * 0.5, 6);
    });

    it('showLocateHint=false / 烫熨演出期 ⇒ 不绘寻珠钮', () => {
        const hidden = render({ ...baseSnap(), showLocateHint: false });
        expect(
            hidden.commands.filter(
                (c): c is CircleCmd =>
                    c.kind === 'circle' &&
                    Math.abs(c.x - cx) < 1e-6 &&
                    Math.abs(c.y - cy) < 1e-6 &&
                    typeof c.stroke === 'string' &&
                    c.stroke.startsWith(HINT_PREFIX),
            ),
        ).toHaveLength(0);
        const wave = render({ ...baseSnap(), showLocateHint: true, waveProgress: 0.5 });
        expect(
            wave.commands.filter(
                (c): c is CircleCmd =>
                    c.kind === 'circle' &&
                    Math.abs(c.x - cx) < 1e-6 &&
                    Math.abs(c.y - cy) < 1e-6 &&
                    typeof c.stroke === 'string' &&
                    c.stroke.startsWith(HINT_PREFIX),
            ),
        ).toHaveLength(0);
        const ironed = render({ ...baseSnap(), showLocateHint: true, ironFused: true });
        expect(
            ironed.commands.filter(
                (c): c is CircleCmd =>
                    c.kind === 'circle' &&
                    Math.abs(c.x - cx) < 1e-6 &&
                    Math.abs(c.y - cy) < 1e-6 &&
                    typeof c.stroke === 'string' &&
                    c.stroke.startsWith(HINT_PREFIX),
            ),
        ).toHaveLength(0);
    });
});

describe('WXG-T-1350 · spec §3.3：托盘微光点描边、满槽微抬与清色末珠扩环', () => {
    function traySetup(saveKey: string): Snap {
        const h = mkHarness(saveKey);
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true); // 洞 (0,3) base1
        game.giveTrayBead(1); // 可直清色 1（trayActionableMask bit1）
        game.giveTrayBead(2); // 色 2 无洞（不可直清）
        return { ...game.snapshot };
    }

    it('组首微光点补 1.2px 固定珠面墨（BEAD_SHADOW_HEX）描边；告警期放大仍恒 1 条', () => {
        const snap = traySetup('wxgame.beads.test.t1350-tray-dot');
        expect(snap.trayActionableMask & (1 << 1)).not.toBe(0);
        expect(withAlpha(BEAD_SHADOW_HEX, 0.85)).not.toBe(withAlpha(DEFAULT_PALETTE.shadowInk, 0.85));
        const m = render({ ...snap, trayFullAlertProgress: 0 });
        const dots = m.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(DOT_PREFIX),
        );
        expect(dots).toHaveLength(1);
        const dot = dots[0]!;
        expect(dot.r).toBeCloseTo(TRAY_DOT_RADIUS_PX, 6);
        expect(dot.fill).toBe(withAlpha(TRAY_DOT_INK, TRAY_DOT_ALPHA_STATIC));
        const outline = (mm: RenderModel, r: number): CircleCmd[] =>
            mm.commands.filter(
                (c): c is CircleCmd =>
                    c.kind === 'circle' &&
                    Math.abs(c.x - dot.x) < 1e-6 &&
                    Math.abs(c.y - dot.y) < 1e-6 &&
                    Math.abs(c.r - r) < 1e-6 &&
                    c.stroke === withAlpha(BEAD_SHADOW_HEX, 0.85) &&
                    c.lineWidth === 1.2,
            );
        expect(outline(m, TRAY_DOT_RADIUS_PX)).toHaveLength(1);
        // 告警期 boost=1 ⇒ 点 r=6，描边仍恰 1 条且同 r
        const mAlert = render({ ...snap, trayFullAlertProgress: 0.5 });
        const dotsAlert = mAlert.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(DOT_PREFIX),
        );
        expect(dotsAlert).toHaveLength(1);
        expect(dotsAlert[0]!.r).toBeCloseTo(TRAY_DOT_RADIUS_PX + 2, 6);
        expect(outline(mAlert, TRAY_DOT_RADIUS_PX + 2)).toHaveLength(1);
    });

    it('满槽告警期：可直清色组整块微抬 2px 轻呼吸（D1 静态 2px），不可直清色不动', () => {
        const snap = traySetup('wxgame.beads.test.t1350-tray-lift');
        // 顶扇 fill = endpointOf(inks, color).lit，取托盘带（y < 500）内的珠心（fan 首顶点 = 格心）
        const topFanY = (m: RenderModel, colorIdx: number): number | undefined => {
            const fill = endpointOf(DEMO_BEAD_INKS, colorIdx).lit;
            const fans = m.commands.filter((c): c is PolyCmd => c.kind === 'polygon' && c.fill === fill);
            for (const f of fans) {
                const v = polygonVertices(m, f);
                if (v[1]! < 500) return v[1]!;
            }
            return undefined;
        };
        const calm = render({ ...snap, trayFullAlertProgress: 0, reduceMotion: false });
        const alert = render({ ...snap, trayFullAlertProgress: 0.5, reduceMotion: false });
        const d1 = render({ ...snap, trayFullAlertProgress: 0.5, reduceMotion: true });
        const y1Calm = topFanY(calm, 1);
        const y1Alert = topFanY(alert, 1);
        const y1D1 = topFanY(d1, 1);
        expect(y1Calm).toBeDefined();
        expect(y1Alert).toBeDefined();
        expect(y1D1).toBeDefined();
        expect(y1Alert! - y1Calm!).toBeCloseTo(2, 6);
        expect(y1D1! - y1Calm!).toBeCloseTo(2, 6);
        // 不可直清色 2：不微抬
        const y2Calm = topFanY(calm, 2);
        const y2Alert = topFanY(alert, 2);
        expect(y2Calm).toBeDefined();
        expect(y2Alert).toBeDefined();
        expect(y2Alert! - y2Calm!).toBeCloseTo(0, 6);
    });

    it('E5 清色末珠 1.4× 珠色柔光扩环（D1 静态 0.8，烫熨期让位）', () => {
        const beat = (over: Partial<Snap>) => ({
            ...baseSnap(),
            colorCompleteRingRow: 2,
            colorCompleteRingCol: 2,
            colorCompleteRingColorIdx: 1,
            colorCompleteRingProgress: 0.5,
            ironFused: false,
            waveProgress: 0,
            ...over,
        });
        const snap = beat({});
        const c = cellCenter(snap, 2, 2);
        const ink = beadColorOf(DEMO_BEAD_INKS, 1);
        const m = render(snap);
        const rings = circlesAt(m, c.x, c.y).filter(
            (k) =>
                k.stroke === withAlpha(ink, 0.85) &&
                k.lineWidth === 3 &&
                Math.abs(k.r - snap.gridCell * (0.7 + 0.7 * 0.5)) < 1e-6,
        );
        expect(rings).toHaveLength(1);
        const mD1 = render(beat({ reduceMotion: true }));
        const ringsD1 = circlesAt(mD1, c.x, c.y).filter(
            (k) =>
                k.stroke === withAlpha(ink, 0.8) &&
                k.lineWidth === 3 &&
                Math.abs(k.r - snap.gridCell * 1.05) < 1e-6,
        );
        expect(ringsD1).toHaveLength(1);
        // 烫熨期互斥
        const mIron = render(beat({ ironFused: true }));
        expect(
            circlesAt(mIron, c.x, c.y).filter(
                (k) => typeof k.stroke === 'string' && k.stroke.startsWith(prefixOf(ink)) && k.lineWidth === 3,
            ),
        ).toHaveLength(0);
    });
});

// ────────────────────────────── 6. T-Fix-05 提示环双档显式接线

describe('WXG-T-1350 · T-Fix-05 提示环显式传入 snap.hintStyleTier（A/B 双档）', () => {
    function holeSnap(saveKey: string): Snap {
        const h = mkHarness(saveKey);
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true); // 洞 (0,3) base1
        return { ...game.snapshot };
    }

    it('空格闲置提示环：tier=B 绘 B 档主环与脉冲外环，tier=A 不绘脉冲', () => {
        const hole = holeSnap('wxgame.beads.test.t1350-fix05-empty');
        const mk = (tier: 'A' | 'B'): Snap => ({
            ...hole,
            hintStyleTier: tier,
            showLocateHint: false,
            locatePulseProgress: 0,
            locateHoldProgress: 0,
            hintRow: -1,
            hintCol: -1,
            onboarding: false,
            reduceMotion: false,
            pulseClock: 0,
            idleHintCount: 1,
            idleHintRows: [0, -1, -1],
            idleHintCols: [3, -1, -1],
            idleHintSlots: [-1, -1, -1],
        });
        const snapA = mk('A');
        const gc = snapA.gridCell;
        const pitch = snapA.gridPitch;
        const idleAWidth = fitRing(gc * IDLE_HINT_STYLES.A.sizeScale, IDLE_HINT_STYLES.A.haloLineWidth, pitch);
        const idleBWidth = fitRing(gc * IDLE_HINT_STYLES.B.sizeScale, IDLE_HINT_STYLES.B.haloLineWidth, pitch);
        const c = cellCenter(snapA, 0, 3);
        // `[WXG-T-1434]` 闲置环全圆形：`drawIdleHintRing` 输出 builder.circle（半径经 ringFitRadius 钳位）。
        const blueRingsAt = (m: RenderModel): CircleCmd[] =>
            m.commands.filter(
                (k): k is CircleCmd =>
                    k.kind === 'circle' &&
                    typeof k.stroke === 'string' &&
                    k.stroke.startsWith(HINT_PREFIX) &&
                    Math.abs(k.x - c.x) < 1e-6 &&
                    Math.abs(k.y - c.y) < 1e-6,
            );
        const aRings = blueRingsAt(render(snapA));
        const bRings = blueRingsAt(render(mk('B')));
        // A：主环 3.5（半径 = 1.04×格径 / 2，按格距钳位外缘），零脉冲外环
        expect(
            aRings.some(
                (r) =>
                    r.lineWidth === IDLE_HINT_STYLES.A.mainLineWidth &&
                    Math.abs(r.r - idleAWidth / 2) < 1e-6,
            ),
        ).toBe(true);
        expect(idleAWidth + IDLE_HINT_STYLES.A.haloLineWidth <= pitch - 2 + 1e-6, 'A 档环外缘须与邻格留 2px').toBe(true);
        expect(aRings.some((r) => Math.abs(r.r * 2 - gc * 1.02) < 1e-6)).toBe(false);
        // B：主环 4.2（1.05×格径，按格距钳位）+ 脉冲外环（clock=0 ⇒ 与主环同径起步，α=0.65）
        expect(
            bRings.some(
                (r) =>
                    r.lineWidth === IDLE_HINT_STYLES.B.mainLineWidth &&
                    Math.abs(r.r - idleBWidth / 2) < 1e-6,
            ),
        ).toBe(true);
        expect(idleBWidth + IDLE_HINT_STYLES.B.haloLineWidth <= pitch - 2 + 1e-6, 'B 档环外缘须与邻格留 2px').toBe(true);
        const idlePulseR = fitRingRadius(idleBWidth / 2, IDLE_HINT_STYLES.B.pulseLineWidth, pitch);
        const pulse = bRings.filter(
            (r) =>
                r.lineWidth === IDLE_HINT_STYLES.B.pulseLineWidth &&
                Math.abs(r.r - idlePulseR) < 1e-6 &&
                typeof r.stroke === 'string' &&
                Math.abs(alphaOf(r.stroke) - IDLE_HINT_STYLES.B.pulseAlphaMax) < 1e-6,
        );
        expect(pulse).toHaveLength(1);
    });

    it('落子提示环（focus）：按 snap.hintStyleTier 选用 A/B 线宽与内衬透明度', () => {
        const hole = holeSnap('wxgame.beads.test.t1350-fix05-focus');
        const mk = (tier: 'A' | 'B'): Snap => ({
            ...hole,
            hintStyleTier: tier,
            activeColorIdx: 1,
            idleHintCount: 0,
            idleHintRows: [-1, -1, -1],
            idleHintCols: [-1, -1, -1],
            idleHintSlots: [-1, -1, -1],
            showLocateHint: false,
            locatePulseProgress: 0,
            locateHoldProgress: 0,
            hintRow: -1,
            hintCol: -1,
            onboarding: false,
            reduceMotion: false,
            pulseClock: 0,
        });
        const snapA = mk('A');
        const c = cellCenter(snapA, 0, 3);
        const focusInk = endpointOf(DEMO_BEAD_INKS, 1).lit;
        // `[WXG-T-1434]` 聚焦可落空格环全圆形三层：内衬底圆 + 白衬圆环 + focusInk 主圆环。
        const atCell = <T extends CircleCmd>(list: T[]): T[] =>
            list.filter((k) => Math.abs(k.x - c.x) < 1e-6 && Math.abs(k.y - c.y) < 1e-6);
        const mainRings = (m: RenderModel): CircleCmd[] =>
            atCell(
                m.commands.filter(
                    (k): k is CircleCmd =>
                        k.kind === 'circle' &&
                        typeof k.stroke === 'string' &&
                        k.stroke.startsWith(prefixOf(focusInk)),
                ),
            );
        const fillCircles = (m: RenderModel): CircleCmd[] =>
            atCell(
                m.commands.filter(
                    (k): k is CircleCmd =>
                        k.kind === 'circle' &&
                        typeof k.fill === 'string' &&
                        k.fill.startsWith(prefixOf(focusInk)),
                ),
            );
        const whiteCaps = (m: RenderModel): CircleCmd[] =>
            atCell(
                m.commands.filter(
                    (k): k is CircleCmd =>
                        k.kind === 'circle' &&
                        typeof k.stroke === 'string' &&
                        k.stroke.startsWith(prefixOf(DEFAULT_PALETTE.panel)),
                ),
            );
        const rA = mainRings(render(snapA));
        const rB = mainRings(render(mk('B')));
        expect(rA.some((r) => r.lineWidth === FOCUS_RING_STYLES.A.mainLineWidth)).toBe(true);
        expect(rA.some((r) => r.lineWidth === FOCUS_RING_STYLES.B.mainLineWidth)).toBe(false);
        expect(rB.some((r) => r.lineWidth === FOCUS_RING_STYLES.B.mainLineWidth)).toBe(true);
        expect(rB.some((r) => r.lineWidth === FOCUS_RING_STYLES.A.mainLineWidth)).toBe(false);
        expect(whiteCaps(render(snapA))).toHaveLength(1);
        expect(whiteCaps(render(mk('B')))).toHaveLength(1);
        const fA = fillCircles(render(snapA));
        const fB = fillCircles(render(mk('B')));
        expect(fA).toHaveLength(1);
        expect(fB).toHaveLength(1);
        // clock=0 ⇒ 呼吸 α = alphaMin
        expect(alphaOf(fA[0]!.fill!)).toBeCloseTo(
            FOCUS_RING_STYLES.A.fillAlpha * FOCUS_RING_STYLES.A.alphaMin,
            6,
        );
        expect(alphaOf(fB[0]!.fill!)).toBeCloseTo(
            FOCUS_RING_STYLES.B.fillAlpha * FOCUS_RING_STYLES.B.alphaMin,
            6,
        );
    });

    it('托盘闲置提示环：tier=B 绘 B 档主环与脉冲外环，tier=A 不绘脉冲', () => {
        const h = mkHarness('wxgame.beads.test.t1350-fix05-tray');
        const game = h.game;
        fillBoardInPlace(game);
        game.grid.setBead(0, 3, 4);
        expect(game.retrieveBead(0, 3)).toBe(true);
        game.giveTrayBead(1);
        const base: Snap = {
            ...game.snapshot,
            showLocateHint: false,
            locatePulseProgress: 0,
            locateHoldProgress: 0,
            hintRow: -1,
            hintCol: -1,
            onboarding: false,
            reduceMotion: false,
            pulseClock: 0,
            idleHintCount: 1,
            idleHintRows: [-1, -1, -1],
            idleHintCols: [-1, -1, -1],
            idleHintSlots: [0, -1, -1],
        };
        const blueRings = (m: RenderModel): CircleCmd[] =>
            m.commands.filter(
                (k): k is CircleCmd =>
                    k.kind === 'circle' && typeof k.stroke === 'string' && k.stroke.startsWith(HINT_PREFIX),
            );
        const aRings = blueRings(render({ ...base, hintStyleTier: 'A' }));
        const bRings = blueRings(render({ ...base, hintStyleTier: 'B' }));
        const trayPitch = TRAY_SLOT + TRAY_GAP;
        const trayAWidth = fitRing(TRAY_SLOT * IDLE_HINT_STYLES.A.sizeScale, IDLE_HINT_STYLES.A.haloLineWidth, trayPitch);
        const trayBWidth = fitRing(TRAY_SLOT * IDLE_HINT_STYLES.B.sizeScale, IDLE_HINT_STYLES.B.haloLineWidth, trayPitch);
        expect(
            aRings.some(
                (r) =>
                    r.lineWidth === IDLE_HINT_STYLES.A.mainLineWidth &&
                    Math.abs(r.r - trayAWidth / 2) < 1e-6,
            ),
        ).toBe(true);
        expect(
            aRings.some(
                (r) =>
                    r.lineWidth === IDLE_HINT_STYLES.A.pulseLineWidth &&
                    Math.abs(r.r - trayAWidth / 2) < 1e-6,
            ),
        ).toBe(false);
        expect(
            bRings.some(
                (r) =>
                    r.lineWidth === IDLE_HINT_STYLES.B.mainLineWidth &&
                    Math.abs(r.r - trayBWidth / 2) < 1e-6,
            ),
        ).toBe(true);
        const trayPulseR = fitRingRadius(trayBWidth / 2, IDLE_HINT_STYLES.B.pulseLineWidth, trayPitch);
        const pulse = bRings.filter(
            (r) =>
                r.lineWidth === IDLE_HINT_STYLES.B.pulseLineWidth &&
                Math.abs(r.r - trayPulseR) < 1e-6 &&
                typeof r.stroke === 'string' &&
                Math.abs(alphaOf(r.stroke) - IDLE_HINT_STYLES.B.pulseAlphaMax) < 1e-6,
        );
        expect(pulse).toHaveLength(1);
    });
});
