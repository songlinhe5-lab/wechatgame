/**
 * `[WXG-T-1416]` 一期上线前动效与渲染热路径 P0/P1 修复聚焦单测：
 * E2 tint 臂 `scaleX/scaleY` 透传（托盘 `tlScale` + 单色波浪 `isWave`）、
 * E3 `drawLiftBeadShadow` / `drawConfetti` 复用缓冲有效顶点与无跨次污染、
 * E4 `reduceMotion` 下 `endGesture` 零惯性滑行与 `drawOpeningTag` 柔淡出。
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
    RenderModelBuilder,
    polygonVertices,
    type PolygonCommand,
    type RectCommand,
    type RenderModel,
    type TextCommand,
} from '@wxgame/framework';
import {
    BEAD_CARD,
    BEAD_CELL,
    BEAD_DRAW_INSET,
    BOARD_TAP_MOVE_THRESHOLD,
    CAMERA_BRAKE_V,
    COLOR_WAVE_COL_DELAY_MS,
    COLOR_WAVE_LIFT_PX,
    COLOR_WAVE_MS,
    DESIGN_H,
    DESIGN_W,
    FLIGHT_KIND_BOARD_TO_TRAY,
    LEVEL_TIME_MIN,
    PUZZLE_BAND,
    type BoardCamera,
} from '../src/config/tuning.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import type { BeadsSnapshot } from '../src/game/state.js';
import {
    fillPopEnvelope,
    setBeadTintRuntime,
    type BeadTintRuntime,
} from '../src/view/bead-render.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { drawGrid } from '../src/view/play-page/draw-grid.js';
import { drawTray } from '../src/view/play-page/draw-tray.js';
import { drawOpeningTag } from '../src/view/play-page/draw-hud.js';
import { drawLiftBeadShadow } from '../src/view/bead-render/primitives.js';
import { drawConfetti } from '../src/view/view-model/finish-screen.js';
import {
    confettiFrame,
    confettiQuad,
    waveEnvelope,
    waveWindowMs,
    type ConfettiBeadState,
} from '../src/view/scene-vfx.js';
import {
    createBeadsHarness,
    placeColor,
    simpleTestLevel,
    type Harness,
} from './helpers.js';

const STEP_S = 1 / 60;
const BAND_MID = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;

const mkHarness = (key: string, level = simpleTestLevel()): Harness =>
    createBeadsHarness({
        noAssemble: true,
        levels: [level],
        saveKey: `wxgame.beads.test.${key}`,
    });

function buildModel(fn: (b: RenderModelBuilder) => void): RenderModel {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    fn(b);
    return b.end();
}

function polygonsOf(model: RenderModel): PolygonCommand[] {
    return model.commands.filter((c): c is PolygonCommand => c.kind === 'polygon');
}

function stubTintRuntime(): void {
    setBeadTintRuntime({
        getMaskId(kind, gauge, styleId) {
            return `tex:${kind}:${gauge}:${styleId}`;
        },
    } satisfies BeadTintRuntime);
}

function beadBlits(model: RenderModel) {
    return model.commands.filter(
        (c) => c.kind === 'blit' && c.textureId.startsWith('tex:bead:'),
    );
}

afterEach(() => {
    setBeadTintRuntime(undefined);
});

// ────────────────────────────── E2 · tint 臂缩放对齐

describe('[WXG-T-1416] E2 tint 臂 scaleX/scaleY 透传', () => {
    it('drawTray：tlScale 同步写入 scaleX/scaleY（tint 臂 blit 宽高同步放大）', () => {
        stubTintRuntime();
        const h = mkHarness('t1416-tray-scale');
        const slot = h.game.giveTrayBead(1);
        expect(slot).toBeGreaterThanOrEqual(0);
        const base = h.game.snapshot;

        const withPop = (pop: number): BeadsSnapshot => {
            const flightKinds = base.flightKinds.slice();
            const flightSlots = base.flightSlots.slice();
            const flightProgress = base.flightProgress.slice();
            const flightPopProgress = base.flightPopProgress.slice();
            flightKinds[0] = FLIGHT_KIND_BOARD_TO_TRAY;
            flightSlots[0] = slot;
            flightProgress[0] = 1;
            flightPopProgress[0] = pop;
            return { ...base, flightCount: 1, flightKinds, flightSlots, flightProgress, flightPopProgress };
        };
        const trayBlit = (snap: BeadsSnapshot) => {
            const model = buildModel((b) => drawTray(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS));
            const blits = beadBlits(model);
            expect(blits).toHaveLength(1);
            return blits[0] as { w: number; h: number };
        };

        const rest = trayBlit(withPop(0));
        const popP = 0.02;
        const popped = trayBlit(withPop(popP));
        const env = fillPopEnvelope(popP, false, {
            scale: 1,
            contactAlpha: 0,
            contactWidth: 0,
            shadowAlpha: 0,
            shadowDy: 0,
        });
        expect(env.scale).toBeGreaterThan(1);
        expect(popped.w / rest.w).toBeCloseTo(env.scale, 6);
        expect(popped.h / rest.h).toBeCloseTo(env.scale, 6);
    });

    it('drawTray：盘→托飞行中（flightProgress < 1）槽底与垫底保持满槽尺寸不提前缩小，落槽后再缩至珠面尺寸', () => {
        stubTintRuntime();
        const h = mkHarness('t1416-tray-flight-socket-size');
        const slot = h.game.giveTrayBead(1);
        expect(slot).toBeGreaterThanOrEqual(0);
        const base = h.game.snapshot;

        const withFlight = (progress: number): BeadsSnapshot => {
            const flightKinds = base.flightKinds.slice();
            const flightSlots = base.flightSlots.slice();
            const flightProgress = base.flightProgress.slice();
            const flightPopProgress = base.flightPopProgress.slice();
            flightKinds[0] = FLIGHT_KIND_BOARD_TO_TRAY;
            flightSlots[0] = slot;
            flightProgress[0] = progress;
            flightPopProgress[0] = 0;
            return { ...base, flightCount: 1, flightKinds, flightSlots, flightProgress, flightPopProgress };
        };

        const socketSizesOf = (snap: BeadsSnapshot) => {
            const model = buildModel((b) => drawTray(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS));
            const cellBlits = model.commands.filter(
                (c) => c.kind === 'blit' && c.textureId.startsWith('tex:cell:'),
            ) as Array<{ w: number; h: number }>;
            const baseRects = model.commands.filter(
                (c): c is RectCommand => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.traySlot,
            );
            return {
                slotCellW: cellBlits[slot]!.w,
                freeCellW: cellBlits[slot + 1]!.w,
                slotBaseW: baseRects[slot]!.w,
                freeBaseW: baseRects[slot + 1]!.w,
            };
        };

        const flying = socketSizesOf(withFlight(0.5));
        expect(flying.slotCellW).toBeCloseTo(flying.freeCellW, 6);
        expect(flying.slotBaseW).toBeCloseTo(flying.freeBaseW, 6);

        const landed = socketSizesOf(withFlight(1));
        expect(landed.slotCellW).toBeLessThan(landed.freeCellW);
        expect(landed.slotBaseW).toBeLessThan(landed.freeBaseW);
    });

    it('drawGrid：单色 jump 波浪 isWave 同步写入 scaleX/scaleY（tint 臂 blit 宽高同步放大）', () => {
        stubTintRuntime();
        const h = mkHarness('t1416-grid-wave');
        expect(placeColor(h.game, 1, 0, 0)).toBe(true);
        h.advance(0.5);
        const base = h.game.snapshot;

        const waveSnap = (progress: number): BeadsSnapshot => ({
            ...base,
            colorCueMode: 'jump',
            colorWaveColorIdx: 1,
            colorWaveProgress: progress,
            reduceMotion: false,
            placeProgress: 0,
            placeRow: -1,
            placeCol: -1,
            boardGroupCount: 0,
            groupLandCount: 0,
            trayLandCount: 0,
            flightCount: 0,
            solverCellCount: 0,
            solverProgress: 0,
            deselectDropLift: 0,
            ironFused: false,
            waveProgress: 0,
        });
        const gridBlit = (snap: BeadsSnapshot) => {
            const model = buildModel((b) => drawGrid(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS));
            const blits = beadBlits(model);
            expect(blits).toHaveLength(1);
            return blits[0] as { w: number; h: number };
        };

        const rest = gridBlit(waveSnap(0));
        const progress = 0.5;
        const active = gridBlit(waveSnap(progress));
        const env = { scale: 1, dy: 0, active: false };
        const win = waveWindowMs(base.gridCols, COLOR_WAVE_MS, COLOR_WAVE_COL_DELAY_MS);
        waveEnvelope(0, progress * COLOR_WAVE_MS, win, env, COLOR_WAVE_COL_DELAY_MS, COLOR_WAVE_LIFT_PX);
        expect(env.active).toBe(true);
        expect(env.scale).toBeGreaterThan(1);
        // 同帧 lift 经 `tintOuter` 带来额外 ≤ `liftScaleGain` 放大；扣掉该上界后仍须覆盖 wave 缩放 ⇒
        // 若 scaleX/scaleY 未透传（仅 lift 项），比值会 < env.scale 而红。
        const ratioW = active.w / rest.w;
        const ratioH = active.h / rest.h;
        expect(ratioW).toBeGreaterThanOrEqual(env.scale - 1e-9);
        expect(ratioW).toBeLessThanOrEqual(env.scale * (1 + BEAD_CARD.liftScaleGain) + 1e-9);
        expect(ratioH).toBeCloseTo(ratioW, 9);
    });
});

// ────────────────────────────── E3 · 复用缓冲有效顶点与无跨次污染

describe('[WXG-T-1416] E3 drawLiftBeadShadow / drawConfetti 复用缓冲', () => {
    it('25 颗珠同帧抬起：每枚 polygon 26 顶点 / 52 浮点全有限，且与单次调用逐位一致', () => {
        const lift = 8;
        const liftX = -2;
        const model = buildModel((b) => {
            for (let i = 0; i < 25; i++) {
                const cx = 100 + (i % 5) * 120;
                const cy = 200 + Math.floor(i / 5) * 160;
                drawLiftBeadShadow(b, cx, cy, 1 + (i % 4), DEMO_BEAD_INKS, BEAD_CELL, BEAD_DRAW_INSET, lift, liftX);
            }
        });
        const polys = polygonsOf(model);
        expect(polys).toHaveLength(25);
        for (let i = 0; i < polys.length; i++) {
            const p = polys[i]!;
            expect(p.count).toBe(26);
            expect(p.overTiles).toBe(true);
            const pts = polygonVertices(model, p);
            expect(pts).toHaveLength(52);
            let minX = Infinity;
            let maxX = -Infinity;
            for (let k = 0; k < pts.length; k += 2) {
                expect(Number.isFinite(pts[k]!)).toBe(true);
                expect(Number.isFinite(pts[k + 1]!)).toBe(true);
                minX = Math.min(minX, pts[k]!);
                maxX = Math.max(maxX, pts[k]!);
            }
            expect(maxX - minX).toBeGreaterThan(BEAD_CELL * 0.6);
            expect(maxX - minX).toBeLessThanOrEqual(BEAD_CELL);
        }
        const idx = 12;
        const cx = 100 + (idx % 5) * 120;
        const cy = 200 + Math.floor(idx / 5) * 160;
        const single = buildModel((b) =>
            drawLiftBeadShadow(b, cx, cy, 1 + (idx % 4), DEMO_BEAD_INKS, BEAD_CELL, BEAD_DRAW_INSET, lift, liftX),
        );
        const singlePts = polygonVertices(single, polygonsOf(single)[0]!);
        const sharedPts = polygonVertices(model, polys[idx]!);
        for (let k = 0; k < 52; k++) expect(sharedPts[k]).toBe(singlePts[k]);
    });

    it('drawConfetti：44 枚全部 4 顶点有效；跨次调用无残留，且与逐枚公式一致', () => {
        const base = mkHarness('t1416-confetti').game.snapshot;
        const confettiModel = (progress: number) => {
            const snap = { ...base, confettiProgress: progress, reduceMotion: false };
            return buildModel((b) => {
                drawConfetti(b, snap, false);
                drawConfetti(b, snap, true);
            });
        };
        const modelA = confettiModel(0.2);
        const polysA = polygonsOf(modelA);
        expect(polysA).toHaveLength(44);
        for (const p of polysA) {
            expect(p.count).toBe(4);
            const pts = polygonVertices(modelA, p);
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            for (let k = 0; k < 8; k += 2) {
                expect(Number.isFinite(pts[k]!)).toBe(true);
                expect(Number.isFinite(pts[k + 1]!)).toBe(true);
                minX = Math.min(minX, pts[k]!);
                maxX = Math.max(maxX, pts[k]!);
                minY = Math.min(minY, pts[k + 1]!);
                maxY = Math.max(maxY, pts[k + 1]!);
            }
            expect(maxX - minX).toBeGreaterThan(0);
            expect(maxY - minY).toBeGreaterThan(0);
        }
        // 与逐枚公式（Float32 复用槽同形）逐点同值 ⇒ 槽位未被上一枚/上一帧残留污染。
        const st: ConfettiBeadState = { x: 0, y: 0, theta: 0, alpha: 0 };
        confettiFrame(0, 0.2, st, DESIGN_H);
        const expected = new Float32Array(8);
        confettiQuad(st.x, st.y, st.theta, expected, 0);
        const firstPts = polygonVertices(modelA, polysA[0]!);
        for (let k = 0; k < 8; k++) expect(firstPts[k]).toBeCloseTo(expected[k]!, 5);

        // 复跑同参数逐位一致（确定性）；换参数后旧模型顶点不被改写（值语义）。
        const modelAgain = confettiModel(0.2);
        const modelB = confettiModel(0.3);
        const againPts = polygonVertices(modelAgain, polygonsOf(modelAgain)[0]!);
        const bPts = polygonVertices(modelB, polygonsOf(modelB)[0]!);
        for (let k = 0; k < 8; k++) {
            expect(againPts[k]).toBe(firstPts[k]);
            expect(bPts[k]).not.toBe(firstPts[k]);
        }
    });
});

// ────────────────────────────── E4 · reduceMotion 守卫与开局小标

function gframe(
    h: Harness,
    samples: Array<{ id: number; x: number; y: number; phase: 'down' | 'move' | 'up' }>,
): void {
    h.input.beginFrame();
    for (const s of samples) h.input.push({ ...s, time: 0 });
    h.game.update(STEP_S);
    h.input.endFrame(STEP_S);
}

function gscreen(h: Harness, designX: number, designY: number): { x: number; y: number } {
    const s = { x: 0, y: 0 };
    h.services.viewport.designToScreen(s, designX, designY);
    return s;
}

function cameraOf(game: BeadsGame): BoardCamera {
    return (game as unknown as { _board: { camera: BoardCamera } })._board.camera;
}

function ctrlOf(game: BeadsGame): { state: string; glideSpeed: number } {
    return (game as unknown as { _board: { state: string; glideSpeed: number } })._board;
}

function flingAt(h: Harness, dDesign: number, frames: number, dx: number, dy: number): { x: number; y: number } {
    let ax = DESIGN_W / 2;
    let ay = BAND_MID;
    let s = gscreen(h, ax, ay);
    gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'down' }]);
    ax += (BOARD_TAP_MOVE_THRESHOLD + 1) * dx;
    ay += (BOARD_TAP_MOVE_THRESHOLD + 1) * dy;
    s = gscreen(h, ax, ay);
    gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'move' }]);
    for (let i = 1; i <= frames; i++) {
        ax += dDesign * dx;
        ay += dDesign * dy;
        s = gscreen(h, ax, ay);
        gframe(h, [{ id: 1, x: s.x, y: s.y, phase: 'move' }]);
    }
    return { x: ax, y: ay };
}

describe('[WXG-T-1416] E4 reduceMotion 惯性守卫与开局小标柔淡出', () => {
    it('endGesture：reduceMotion 下甩手抬起零惯性滑行（直回 idle 且速度归 0，相机不再位移）', () => {
        const big = simpleTestLevel({
            id: 96,
            cols: 22,
            rows: 17,
            time: LEVEL_TIME_MIN,
            pattern: Array.from({ length: 17 }, (_, r) =>
                Array.from({ length: 22 }, (_, c) => String(((r + c) % 3) + 1)).join(''),
            ),
        });
        const h = mkHarness('t1416-reduce-end', big);
        h.game.applySettingsAction('toggle-reduce-motion');
        expect(h.game.reduceMotion).toBe(true);
        const gl = ctrlOf(h.game);
        const d = CAMERA_BRAKE_V * STEP_S * 3;
        const end = flingAt(h, d, 4, 1, 0);
        expect(gl.state).toBe('panning');
        const e = gscreen(h, end.x, end.y);
        gframe(h, [{ id: 1, x: e.x, y: e.y, phase: 'up' }]);
        expect(gl.state).toBe('idle');
        expect(gl.glideSpeed).toBe(0);
        const frozen = { ...cameraOf(h.game) };
        gframe(h, []);
        gframe(h, []);
        expect(cameraOf(h.game)).toEqual(frozen);
    });

    it('drawOpeningTag：p=0.9 柔淡出（α 0.5）；reduceMotion 下 drift=0 且仍保留淡出', () => {
        const base = mkHarness('t1416-opening-tag').game.snapshot;
        const text = '学徒 1 阶 · 残局提示已生效';
        const reduced = { ...base, openingTagText: text, openingTagProgress: 0.9, reduceMotion: true };
        const model = buildModel((b) => drawOpeningTag(b, reduced, DEFAULT_PALETTE));
        const woodRect = model.commands.find(
            (c): c is RectCommand => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFace,
        );
        expect(woodRect).toBeDefined();
        expect(woodRect!.y).toBeCloseTo(PUZZLE_BAND.yMax + 12, 6);
        expect(woodRect!.alpha).toBeCloseTo(0.5, 6);
        const textCmd = model.commands.find(
            (c): c is TextCommand => c.kind === 'text' && c.text === text,
        );
        expect(textCmd).toBeDefined();
        expect(textCmd!.alpha).toBeCloseTo(0.5, 6);

        const drifting = { ...base, openingTagText: text, openingTagProgress: 0.9, reduceMotion: false };
        const driftModel = buildModel((b) => drawOpeningTag(b, drifting, DEFAULT_PALETTE));
        const driftRect = driftModel.commands.find(
            (c): c is RectCommand => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFace,
        );
        expect(driftRect).toBeDefined();
        expect(driftRect!.y).toBeCloseTo(PUZZLE_BAND.yMax + 12 + 0.9 * 16, 6);
        expect(driftRect!.alpha).toBeCloseTo(0.5, 6);
    });
});
