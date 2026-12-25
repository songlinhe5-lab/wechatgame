/**
 * `[WXG-T-1359 · beads-v4-play-locate-and-guide-ui]` 对局侧表现验收（spec §6 全场景）：
 * 主动寻珠独立 1500ms 三拍时间轴（飞萤 / 4 矩形抠窗暗罩 / 夹心锁框）、有效操作与拖动/缩放
 * 起步即刻消隐、屏外方向徽章、残局多点暖晕与学徒 1 阶角标、局内首次引导轻气泡与阶位门、
 * 学徒阶暂停能力摘要、开局 1.5s 轻飘暖木小标、道具栏隐藏期零误触。
 *
 * 渲染腿一律以 `drawPlayPage` / `locate-vfx` 命令流断言（L5 只读，⛔ 不持状态）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RenderModelBuilder, type RenderModel } from '@wxgame/framework';
import {
    DESIGN_H,
    DESIGN_W,
    LOCATE_ACTIVE_CUTOUT_END_MS,
    LOCATE_ACTIVE_CUTOUT_START_MS,
    LOCATE_ACTIVE_FIREFLY_MAX_MS,
    LOCATE_ACTIVE_FIREFLY_MIN_MS,
    LOCATE_ACTIVE_HOLD_START_MS,
    LOCATE_ACTIVE_TOTAL_MS,
    LOCATE_CUTOUT_MAX_ALPHA,
    LOCATE_CUTOUT_SCALE,
    LOCATE_HOLD_MS,
    LOCATE_PULSE_MS,
    OPENING_TAG_MS,
    PUZZLE_BAND,
    TRAY_BAND,
    TRAY_COLS,
    powerupCardRects,
    trayLayout,
    trayPreviewFits,
} from '../src/config/tuning.js';
import { computeDialogLayout } from '../src/config/tuning/dialog.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import type { BeadsGame } from '../src/game/beads-game.js';
import { pausePanelLayout } from '../src/systems/pause-panel.js';
import { renderPlayPanel } from '../src/ui/play-binding.js';
import { dialogFrameGeometry, DIALOG_MOTION_IDLE } from '../src/view/dialog-template.js';
import { frameLen, frameY } from '../src/view/modal-frame.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS, endpointOf, withAlpha } from '../src/view/palette.js';
import { drawPlayPage } from '../src/view/play-page.js';
import {
    apprenticePauseAbilitySummary,
    drawEndgameMultiGlow,
    drawInRunGuideBubble,
    drawLocateCutoutOverlay,
    drawLocateFirefly,
    drawOffscreenDirectionBadge,
} from '../src/view/locate-vfx.js';
import { setBeadTintRuntime } from '../src/view/bead-render.js';
import { WOOD_CONTROL_INK } from '../src/config/wood-palette.js';

type Snap = Parameters<typeof drawPlayPage>[1];
type Cmd = RenderModel['commands'][number];
type RectCmd = Extract<Cmd, { kind: 'rect' }>;
type CircleCmd = Extract<Cmd, { kind: 'circle' }>;
type PolyCmd = Extract<Cmd, { kind: 'polygon' }>;
type TextCmd = Extract<Cmd, { kind: 'text' }>;

function mkHarness(saveKey: string): Harness {
    return createBeadsHarness({ noAssemble: true, levels: [simpleTestLevel()], saveKey });
}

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

function render(snap: Snap, replayMode = false): RenderModel {
    return modelOf((b) =>
        drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true, replayMode ? { replayMode: true } : undefined),
    );
}

function prefixOf(hex: string): string {
    return withAlpha(hex, 0).slice(0, -2);
}

function alphaOf(color: string): number {
    return Number(color.slice(color.lastIndexOf(',') + 1, -1));
}

const SHADOW_PREFIX = prefixOf(DEFAULT_PALETTE.shadowInk);
const PANEL_PREFIX = prefixOf(DEFAULT_PALETTE.panel);
const HINT_PREFIX = prefixOf(DEFAULT_PALETTE.hintBlue);
const GOLD_PREFIX = prefixOf(WOOD_CONTROL_INK.goldAccent);

let baseCache: Snap | null = null;
function baseSnap(): Snap {
    if (baseCache === null) {
        const h = mkHarness('wxgame.beads.test.t1359-base');
        fillBoardInPlace(h.game);
        baseCache = { ...h.game.snapshot };
    }
    return baseCache;
}

function pulseSnap(over: Partial<Snap>): Snap {
    return {
        ...baseSnap(),
        showLocateHint: false,
        locatePulseRow: 0,
        locatePulseCol: 3,
        locatePulseColorIdx: 1,
        locatePulseSource: 1,
        locatePulseKind: 1,
        locatePulseProgress: 0,
        locateHoldProgress: 0,
        locateActiveElapsedMs: 0,
        locateFireflyOriginX: 100,
        locateFireflyOriginY: 900,
        ghostSymbol: false,
        reduceMotion: false,
        pulseClock: 0,
        ...over,
    };
}

function gframe(
    h: Harness,
    samples: Array<{ id: number; x: number; y: number; phase: 'down' | 'move' | 'up' }>,
): void {
    const step = 1 / 60;
    h.input.beginFrame();
    for (const s of samples) h.input.push({ ...s, time: 0 });
    h.game.update(step);
    h.input.endFrame(step);
}

function gscreen(h: Harness, designX: number, designY: number): { x: number; y: number } {
    const s = { x: 0, y: 0 };
    h.services.viewport.designToScreen(s, designX, designY);
    return s;
}

/** 托盘槽 `slot` 的设计坐标中心（与 `flow-hint-core` 同源）。 */
function traySlotPoint(game: BeadsGame, slot: number): { x: number; y: number } {
    const unlocked = Math.ceil(game.tray.capacity / TRAY_COLS);
    const rows = unlocked + (game.snapshot.trayCanExpand && trayPreviewFits(unlocked) ? 1 : 0);
    const lay = trayLayout(rows, game.tuning.width);
    return { x: lay.slotCenterX(slot % TRAY_COLS), y: lay.slotCenterY(Math.floor(slot / TRAY_COLS)) };
}

afterEach(() => setBeadTintRuntime(undefined));

// ────────────────────────────── 1. 配置常量（spec §3.1）

describe('WXG-T-1359 · Task 1 配置常量', () => {
    it('主动寻珠三拍常量齐备且旧 700/1200 口径不动', () => {
        expect(LOCATE_PULSE_MS).toBe(700);
        expect(LOCATE_HOLD_MS).toBe(1200);
        expect(LOCATE_ACTIVE_TOTAL_MS).toBe(1500);
        expect(LOCATE_ACTIVE_FIREFLY_MIN_MS).toBe(220);
        expect(LOCATE_ACTIVE_FIREFLY_MAX_MS).toBe(320);
        expect(LOCATE_ACTIVE_CUTOUT_START_MS).toBe(120);
        expect(LOCATE_ACTIVE_CUTOUT_END_MS).toBe(780);
        expect(LOCATE_CUTOUT_SCALE).toBe(1.3);
        expect(LOCATE_CUTOUT_MAX_ALPHA).toBe(0.15);
        expect(LOCATE_ACTIVE_HOLD_START_MS).toBe(780);
        expect(OPENING_TAG_MS).toBe(1500);
    });
});

// ────────────────────────────── 2. e1 独立时间轴 + 纯函数表现

describe('WXG-T-1359 · e1 主动寻珠独立 1500ms 三拍时间轴', () => {
    it('source=1：0–120 起拍 / 120–780 收拢 / 780–1500 驻留锁框 / 1500 全清', () => {
        const h = mkHarness('t1359-e1-game');
        const game = h.game;
        expect(game.giveTrayBead(2)).toBeGreaterThanOrEqual(0);
        expect(game.selectTraySlot(0)).toBe(true);
        expect(game.triggerLocateHint()).toBe(true);

        let snap = game.snapshot;
        expect(snap.locatePulseSource).toBe(1);
        expect(snap.locateActiveElapsedMs).toBe(0);
        expect(snap.locateFireflyOriginY).toBeLessThan(PUZZLE_BAND.yMin);
        expect(snap.locateFireflyOriginX).toBeGreaterThan(0);

        // t≈67ms：飞萤在飞、无暗罩（progress/hold 均 0）
        h.advance(0.06);
        snap = game.snapshot;
        expect(snap.locatePulseSource).toBe(1);
        expect(snap.locateActiveElapsedMs).toBeGreaterThan(0);
        expect(snap.locateActiveElapsedMs).toBeLessThan(LOCATE_ACTIVE_CUTOUT_START_MS);
        expect(snap.locatePulseProgress).toBe(0);
        expect(snap.locateHoldProgress).toBe(0);

        // t≈133ms：抠窗暗罩 + 夹心环并发（progress ∈ (0,1)，hold=0）
        h.advance(0.09);
        snap = game.snapshot;
        expect(snap.locateActiveElapsedMs).toBeGreaterThanOrEqual(LOCATE_ACTIVE_CUTOUT_START_MS);
        expect(snap.locateActiveElapsedMs).toBeLessThan(LOCATE_ACTIVE_CUTOUT_END_MS);
        expect(snap.locatePulseProgress).toBeGreaterThan(0);
        expect(snap.locatePulseProgress).toBeLessThan(1);
        expect(snap.locateHoldProgress).toBe(0);

        // t≈883ms：暗罩散尽，progress=1，hold ∈ (0,1)（驻留锁框）
        h.advance(0.75);
        snap = game.snapshot;
        expect(snap.locateActiveElapsedMs).toBeGreaterThanOrEqual(LOCATE_ACTIVE_HOLD_START_MS);
        expect(snap.locatePulseProgress).toBe(1);
        expect(snap.locateHoldProgress).toBeGreaterThan(0);
        expect(snap.locateHoldProgress).toBeLessThan(1);

        // t≈1550ms：整条时间轴清零
        h.advance(0.7);
        snap = game.snapshot;
        expect(snap.locatePulseSource).toBe(0);
        expect(snap.locateActiveElapsedMs).toBe(0);
        expect(snap.locatePulseProgress).toBe(0);
        expect(snap.locateHoldProgress).toBe(0);
        expect(snap.locateFireflyOriginX).toBe(0);
        expect(snap.locateFireflyOriginY).toBe(0);
    });

    it('source=2/3 仍按 700 + 1200 原口径（1500ms 时仍在驻留，1900ms 才清）', () => {
        const h = mkHarness('t1359-e1-source2');
        const g = h.game;
        (g as unknown as { _fx: { armLocatePulse: (...a: number[]) => void } })._fx.armLocatePulse(0, 1, 2, 2, 1);
        h.advance(0.8);
        let snap = g.snapshot;
        expect(snap.locatePulseSource).toBe(2);
        expect(snap.locatePulseProgress).toBe(1);
        expect(snap.locateHoldProgress).toBeGreaterThan(0);
        expect(snap.locateActiveElapsedMs).toBe(0);
        h.advance(0.65); // 累计 ≈1450ms < 1900：源 2 仍在驻留
        snap = g.snapshot;
        expect(snap.locatePulseSource).toBe(2);
        h.advance(0.55); // 累计 ≈2000ms ≥ 1900：清
        snap = g.snapshot;
        expect(snap.locatePulseSource).toBe(0);
    });

    it('drawLocateCutoutOverlay：PUZZLE_BAND 内 4 遮罩 + 1 暖金细框 = 5 块 rect，α 钳 ≤0.15，抠窗边长 1.30×cell', () => {
        const m = modelOf((b) => drawLocateCutoutOverlay(b, 375, 840, 40, 0.5, DEFAULT_PALETTE));
        const rects = m.commands.filter((c): c is RectCmd => c.kind === 'rect');
        expect(rects).toHaveLength(5);
        const masks = rects.filter((r) => r.fill !== undefined);
        expect(masks).toHaveLength(4);
        for (const r of masks) {
            expect(r.fill!.startsWith(SHADOW_PREFIX)).toBe(true);
            expect(alphaOf(r.fill!)).toBeLessThanOrEqual(LOCATE_CUTOUT_MAX_ALPHA + 1e-9);
            // 都在 PUZZLE_BAND 内
            expect(r.y).toBeGreaterThanOrEqual(PUZZLE_BAND.yMin - 1e-6);
            expect(r.y + r.h).toBeLessThanOrEqual(PUZZLE_BAND.yMax + 1e-6);
        }
        const half = (40 * LOCATE_CUTOUT_SCALE) / 2;
        expect(masks.some((r) => Math.abs(r.x + r.w - (375 - half)) < 1e-6)).toBe(true);
        expect(masks.some((r) => Math.abs(r.x - (375 + half)) < 1e-6)).toBe(true);
        // `[WXG-T-1434]` 1.30× 抠窗洞口叠 2px 暖金圆角细框（α = min(1, 暗罩α×4)）。
        const frame = rects.find((r) => r.stroke !== undefined)!;
        expect(frame.fill).toBeUndefined();
        expect(frame.stroke!.startsWith(GOLD_PREFIX)).toBe(true);
        expect(alphaOf(frame.stroke!)).toBeCloseTo(Math.min(1, LOCATE_CUTOUT_MAX_ALPHA * 4), 6);
        expect(frame.lineWidth).toBe(2);
        expect(frame.radius).toBe(8);
        expect(Math.abs(frame.x - (375 - half))).toBeLessThan(1e-6);
        expect(Math.abs(frame.y - (840 - half))).toBeLessThan(1e-6);
        expect(Math.abs(frame.w - half * 2)).toBeLessThan(1e-6);
        expect(Math.abs(frame.h - half * 2)).toBeLessThan(1e-6);
        expect(modelOf((b) => drawLocateCutoutOverlay(b, 375, 840, 40, 0, DEFAULT_PALETTE)).commands).toHaveLength(0);
    });

    it('drawLocateFirefly：5 颗渐小暖白尾点（panel 主体 + hintBlue 外晕）；D1 / 到点零图元', () => {
        const from = { x: 100, y: 900 };
        const to = { x: 375, y: 840 };
        const dist = Math.hypot(to.x - from.x, to.y - from.y);
        const duration = Math.min(LOCATE_ACTIVE_FIREFLY_MAX_MS, Math.max(LOCATE_ACTIVE_FIREFLY_MIN_MS, dist / 2));
        const m = modelOf((b) =>
            drawLocateFirefly(b, from.x, from.y, to.x, to.y, duration * 0.6, DEFAULT_PALETTE, false),
        );
        const fills = m.commands.filter(
            (c): c is CircleCmd => c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(PANEL_PREFIX),
        );
        expect(fills).toHaveLength(5);
        const halos = m.commands.filter(
            (c): c is CircleCmd => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(HINT_PREFIX),
        );
        expect(halos.length).toBeGreaterThanOrEqual(5);
        for (let i = 1; i < fills.length; i++) {
            expect(fills[i]!.r).toBeLessThan(fills[i - 1]!.r);
        }
        // D1 全静退
        expect(
            modelOf((b) => drawLocateFirefly(b, from.x, from.y, to.x, to.y, 100, DEFAULT_PALETTE, true)).commands,
        ).toHaveLength(0);
        // 到达即零图元
        expect(
            modelOf((b) => drawLocateFirefly(b, from.x, from.y, to.x, to.y, duration, DEFAULT_PALETTE, false)).commands,
        ).toHaveLength(0);
        // 长距离飞行时长上限 320ms
        expect(
            modelOf((b) => drawLocateFirefly(b, 0, 0, 700, 0, 300, DEFAULT_PALETTE, false)).commands.length,
        ).toBeGreaterThan(0);
        expect(
            modelOf((b) => drawLocateFirefly(b, 0, 0, 700, 0, 320, DEFAULT_PALETTE, false)).commands,
        ).toHaveLength(0);
    });

    it('play-page 并发：150ms 飞萤 + 4 矩形暗罩 + 夹心环；900ms 仅锁框（无暗罩/飞萤）', () => {
        const mid = pulseSnap({
            locateActiveElapsedMs: 150,
            locatePulseProgress: (150 - 120) / (780 - 120),
            locateHoldProgress: 0,
        });
        const m150 = render(mid, true);
        const cut150 = m150.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect'
                && typeof c.fill === 'string'
                && c.fill.startsWith(SHADOW_PREFIX)
                && alphaOf(c.fill) <= LOCATE_CUTOUT_MAX_ALPHA + 1e-9
                && c.y >= PUZZLE_BAND.yMin - 1e-6
                && c.y + c.h <= PUZZLE_BAND.yMax + 1e-6,
        );
        expect(cut150.length).toBeGreaterThanOrEqual(4);
        const firefly150 = m150.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle'
                && c.r <= 5.3
                && typeof c.fill === 'string'
                && c.fill.startsWith(PANEL_PREFIX),
        );
        expect(firefly150.length).toBeGreaterThan(0);
        const ring150 = m150.commands.filter(
            (c): c is CircleCmd => c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(HINT_PREFIX),
        );
        expect(ring150.length).toBeGreaterThan(0);

        const late = pulseSnap({
            locateActiveElapsedMs: 900,
            locatePulseProgress: 1,
            locateHoldProgress: (900 - 780) / (1500 - 780),
        });
        const m900 = render(late, true);
        const cut900 = m900.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect' && typeof c.fill === 'string' && c.fill.startsWith(SHADOW_PREFIX),
        );
        expect(cut900).toHaveLength(0);
        const firefly900 = m900.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle'
                && c.r <= 5.3
                && typeof c.fill === 'string'
                && c.fill.startsWith(PANEL_PREFIX),
        );
        expect(firefly900).toHaveLength(0);
        // 仅留夹心锁框（hintBlue 描边全圆形同心锁环仍在）
        expect(
            m900.commands.some(
                (c): c is CircleCmd =>
                    c.kind === 'circle' && typeof c.stroke === 'string' && c.stroke.startsWith(HINT_PREFIX),
            ),
        ).toBe(true);
    });

    it('D1 reduceMotion：抠窗暗罩静态 0.10、无飞萤', () => {
        const snap = pulseSnap({
            reduceMotion: true,
            locateActiveElapsedMs: 300,
            locatePulseProgress: (300 - 120) / (780 - 120),
        });
        const m = render(snap, true);
        const cut = m.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect'
                && typeof c.fill === 'string'
                && c.fill.startsWith(SHADOW_PREFIX)
                && alphaOf(c.fill) <= LOCATE_CUTOUT_MAX_ALPHA + 1e-9,
        );
        expect(cut.length).toBeGreaterThanOrEqual(4);
        for (const r of cut) expect(alphaOf(r.fill!)).toBeCloseTo(0.1, 6);
        const firefly = m.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle'
                && c.r <= 5.3
                && typeof c.fill === 'string'
                && c.fill.startsWith(PANEL_PREFIX),
        );
        expect(firefly).toHaveLength(0);
    });
});

// ────────────────────────────── 3. e2 即刻消隐

describe('WXG-T-1359 · e2 抠窗期有效操作 / 拖动 / 缩放起步即刻清除暗罩', () => {
    it('抠窗期点击有效珠格：定位三拍清零且落子正常生效', () => {
        const h = mkHarness('t1359-e2-tap');
        const game = h.game;
        expect(game.giveTrayBead(2)).toBeGreaterThanOrEqual(0);
        expect(game.selectTraySlot(0)).toBe(true);
        expect(game.triggerLocateHint()).toBe(true);
        h.advance(0.15);
        let snap = game.snapshot;
        expect(snap.locatePulseSource).toBe(1);
        expect(snap.locateActiveElapsedMs).toBeGreaterThanOrEqual(LOCATE_ACTIVE_CUTOUT_START_MS);
        expect(snap.locateActiveElapsedMs).toBeLessThan(LOCATE_ACTIVE_CUTOUT_END_MS);
        // (0,1) base 色 2 = 当前选中色 ⇒ 真链点击（经 `_routeTap` → `_settleIdleTap`）有效落子
        const cellX = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * 1;
        const cellY = snap.gridTop - snap.gridCell / 2;
        const screen = gscreen(h, cellX, cellY);
        const step = 1 / 60;
        h.input.beginFrame();
        h.input.push({ id: 1, x: screen.x, y: screen.y, phase: 'down', time: 0 });
        h.game.update(step);
        h.input.endFrame(step);
        h.input.beginFrame();
        h.input.push({ id: 1, x: screen.x, y: screen.y, phase: 'up', time: 0 });
        h.game.update(step);
        h.input.endFrame(step);
        snap = game.snapshot;
        expect(snap.locatePulseSource).toBe(0);
        expect(snap.locateActiveElapsedMs).toBe(0);
        expect(snap.locatePulseProgress).toBe(0);
        expect(game.grid.cell(0, 1)!.state).not.toBe('empty');
    });

    it('抠窗期拖动起步：清零定位且盘面不误提交', () => {
        const h = mkHarness('t1359-e2-drag');
        const g = h.game;
        (g as unknown as { _fx: { armLocatePulse: (...a: number[]) => void } })._fx.armLocatePulse(0, 1, 2, 1, 1, 100, 900);
        h.advance(0.15);
        expect(g.snapshot.locatePulseSource).toBe(1);
        const start = gscreen(h, DESIGN_W / 2, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2);
        gframe(h, [{ id: 1, x: start.x, y: start.y, phase: 'down' }]);
        const moved = gscreen(h, DESIGN_W / 2 + 24, (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2);
        gframe(h, [{ id: 1, x: moved.x, y: moved.y, phase: 'move' }]);
        expect(g.snapshot.locatePulseSource).toBe(0);
        expect(g.snapshot.locateActiveElapsedMs).toBe(0);
        gframe(h, [{ id: 1, x: moved.x, y: moved.y, phase: 'up' }]);
    });

    it('抠窗期缩放起步：清零定位', () => {
        const h = mkHarness('t1359-e2-zoom');
        const g = h.game;
        (g as unknown as { _fx: { armLocatePulse: (...a: number[]) => void } })._fx.armLocatePulse(0, 1, 2, 1, 1, 100, 900);
        h.advance(0.15);
        expect(g.snapshot.locatePulseSource).toBe(1);
        g.setZoomForDebug(1.4);
        expect(g.snapshot.locatePulseSource).toBe(0);
        expect(g.snapshot.locateActiveElapsedMs).toBe(0);
    });

    it('T-Fix-01 真 tapDesign 链：本次点击新触发的引导泡/主动寻珠三拍存活，PUZZLE_BAND 空白点击关闭', () => {
        const h = mkHarness('t1359-tfix01-tap');
        const game = h.game;
        game.setInRunGuidesEnabled(true);
        // 填满色 2 空格 ⇒ 选中色 2 时 0 空格命中 blocked_zero_empty（id 2）
        for (let r = 0; r < game.grid.rows; r++) {
            for (let c = 0; c < game.grid.cols; c++) {
                const cell = game.grid.cell(r, c)!;
                if (!cell.void && cell.state === 'empty' && cell.colorIdx === 2) game.grid.fill(r, c);
            }
        }
        expect(game.giveTrayBead(2)).toBeGreaterThanOrEqual(0);
        const slotPt = traySlotPoint(game, 0);
        // 真链点击托盘槽：派发前清旧残留 → 本次点击新触发的引导泡当帧存活
        game.tapDesign(slotPt.x, slotPt.y);
        expect(game.snapshot.activeInRunGuideId).toBe(2);
        // 点 PUZZLE_BAND 空白：清掉残留引导泡
        game.tapDesign(4, PUZZLE_BAND.yMin + 4);
        expect(game.snapshot.activeInRunGuideId).toBe(-1);

        // 独立夹具：再点已选中托盘槽 ⇒ 本次点击新武装的主动寻珠三拍当帧存活
        const hl = mkHarness('t1359-tfix01-locate');
        const gl = hl.game;
        expect(gl.giveTrayBead(2)).toBeGreaterThanOrEqual(0);
        const lp = traySlotPoint(gl, 0);
        gl.tapDesign(lp.x, lp.y); // 选中槽
        gl.tapDesign(lp.x, lp.y); // 再点已选中槽 ⇒ 武装 source=1 三拍
        expect(gl.snapshot.locatePulseSource).toBe(1);
        hl.advance(0.15);
        expect(gl.snapshot.locatePulseSource).toBe(1);
        expect(gl.snapshot.locateActiveElapsedMs).toBeGreaterThanOrEqual(LOCATE_ACTIVE_CUTOUT_START_MS);
        // 点 PUZZLE_BAND 空白：暗罩/飞萤/三拍同步清除
        gl.tapDesign(4, PUZZLE_BAND.yMin + 4);
        expect(gl.snapshot.locatePulseSource).toBe(0);
        expect(gl.snapshot.locateActiveElapsedMs).toBe(0);
    });
});

// ────────────────────────────── 4. e3 屏外方向徽章

describe('WXG-T-1359 · e3 屏外方向徽章', () => {
    it('暖纸白圆徽章 + 可可投影 + 目标色圆点 + 外缘指针；ghostSymbol 叠符号；D1 退静态', () => {
        const dot = endpointOf(DEMO_BEAD_INKS, 2).lit;
        const m = modelOf((b) =>
            drawOffscreenDirectionBadge(b, 375, 900, 0, 2, false, DEFAULT_PALETTE, DEMO_BEAD_INKS, false),
        );
        const circles = m.commands.filter((c): c is CircleCmd => c.kind === 'circle');
        expect(circles.some((c) => c.fill === DEFAULT_PALETTE.panel && c.r === 22)).toBe(true);
        expect(
            circles.some(
                (c) => typeof c.fill === 'string' && c.fill.startsWith(SHADOW_PREFIX) && c.y < 900,
            ),
        ).toBe(true);
        expect(circles.some((c) => c.fill === dot && c.r === 8)).toBe(true);
        expect(
            circles.some((c) => typeof c.stroke === 'string' && c.stroke.startsWith(HINT_PREFIX)),
        ).toBe(true);
        const pointer = m.commands.filter((c): c is PolyCmd => c.kind === 'polygon');
        expect(pointer).toHaveLength(1);
        expect(pointer[0]!.fill).toBe(DEFAULT_PALETTE.woodFace);

        const withGhost = modelOf((b) =>
            drawOffscreenDirectionBadge(b, 375, 900, 0, 2, true, DEFAULT_PALETTE, DEMO_BEAD_INKS, false),
        );
        expect(withGhost.commands.length).toBeGreaterThan(m.commands.length);

        const rm = modelOf((b) =>
            drawOffscreenDirectionBadge(b, 375, 900, 0, 2, false, DEFAULT_PALETTE, DEMO_BEAD_INKS, true),
        );
        const rmCircles = rm.commands.filter((c): c is CircleCmd => c.kind === 'circle');
        expect(rmCircles.some((c) => typeof c.stroke === 'string' && c.stroke.startsWith(HINT_PREFIX))).toBe(false);
        expect(rmCircles.some((c) => c.fill === DEFAULT_PALETTE.panel && c.r === 22)).toBe(true);
    });

    it('play-page 屏外态改用徽章（圆点 + 指针，不再裸三角单图元）', () => {
        const snap = { ...baseSnap(), offscreenArrowVisible: true, offscreenArrowX: 700, offscreenArrowY: 900, offscreenArrowAngle: 0, offscreenArrowColorIdx: 2, ghostSymbol: false };
        const m = render(snap, false);
        const circles = m.commands.filter(
            (c): c is CircleCmd => c.kind === 'circle' && c.fill === DEFAULT_PALETTE.panel && c.r === 22,
        );
        expect(circles.length).toBeGreaterThanOrEqual(1);
    });
});

// ────────────────────────────── 5. e4 残局多点暖晕 + 学徒 1 阶角标

describe('WXG-T-1359 · e4 残局多点暖晕与学徒 1 阶角标', () => {
    it('drawEndgameMultiGlow：back:true 暖纸亮晕（无暗罩）；呼吸 vs D1 静态', () => {
        const m0 = modelOf((b) => drawEndgameMultiGlow(b, 300, 800, 36, DEFAULT_PALETTE, 0, false));
        const rects = m0.commands.filter((c): c is RectCmd => c.kind === 'rect');
        expect(rects).toHaveLength(2);
        for (const r of rects) {
            expect(r.back).toBe(true);
            expect(typeof r.fill === 'string' && r.fill.startsWith(PANEL_PREFIX)).toBe(true);
            expect(r.fill!.startsWith(SHADOW_PREFIX)).toBe(false);
        }
        const m300 = modelOf((b) => drawEndgameMultiGlow(b, 300, 800, 36, DEFAULT_PALETTE, 300, false));
        expect((m300.commands[0] as RectCmd).fill).not.toBe(rects[0]!.fill);
        const rm0 = modelOf((b) => drawEndgameMultiGlow(b, 300, 800, 36, DEFAULT_PALETTE, 0, true));
        const rm600 = modelOf((b) => drawEndgameMultiGlow(b, 300, 800, 36, DEFAULT_PALETTE, 600, true));
        expect((rm600.commands[0] as RectCmd).fill).toBe((rm0.commands[0] as RectCmd).fill);
    });

    it('play-page：idleHintCount>1 逐格 back:true 亮晕；单点零暖晕；rank1 加绘四角角标', () => {
        const base = baseSnap();
        const multi = {
            ...base,
            idleHintCount: 2,
            idleHintRows: [0, 1],
            idleHintCols: [1, 2],
            idleHintSlots: [-1, -1],
            apprenticeRank: 0,
            reduceMotion: true,
        };
        const mMulti = render(multi, true);
        const glow = mMulti.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect' && c.back === true && typeof c.fill === 'string' && c.fill.startsWith(PANEL_PREFIX),
        );
        expect(glow.length).toBeGreaterThanOrEqual(4); // 2 格 × 2 层

        const single = { ...multi, idleHintCount: 1, idleHintRows: [0], idleHintCols: [1], idleHintSlots: [-1] };
        const mSingle = render(single, true);
        const glowSingle = mSingle.commands.filter(
            (c): c is RectCmd =>
                c.kind === 'rect' && c.back === true && typeof c.fill === 'string' && c.fill.startsWith(PANEL_PREFIX),
        );
        expect(glowSingle).toHaveLength(0);

        const rank1 = render({ ...single, apprenticeRank: 1 }, true);
        const corner = rank1.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(HINT_PREFIX),
        );
        const rank0 = mSingle.commands.filter(
            (c): c is CircleCmd =>
                c.kind === 'circle' && typeof c.fill === 'string' && c.fill.startsWith(HINT_PREFIX),
        );
        expect(corner.length).toBe(rank0.length + 4);
    });
});

// ────────────────────────────── 6. e5 局内首次引导轻气泡 + 阶位门

describe('WXG-T-1359 · e5 局内首次引导轻气泡与阶位门', () => {
    it('drawInRunGuideBubble：6 条文案 ≤16 字、温润无店猫元素；-1/越界零图元', () => {
        const seen: string[] = [];
        for (let id = 0; id < 6; id++) {
            const m = modelOf((b) => drawInRunGuideBubble(b, id, DEFAULT_PALETTE, false));
            const texts = m.commands.filter((c): c is TextCmd => c.kind === 'text');
            expect(texts).toHaveLength(1);
            const text = texts[0]!.text;
            seen.push(text);
            expect(text.length).toBeLessThanOrEqual(16);
            expect(text).not.toMatch(/猫|店/);
            expect(texts[0]!.fill).toBe(DEFAULT_PALETTE.woodText);
            expect(
                m.commands.some((c) => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFace),
            ).toBe(true);
            // 气泡落在盘面/托盘安全区（托盘带上方、盘面带下方）
            const bubble = m.commands.find(
                (c): c is RectCmd => c.kind === 'rect' && c.fill === DEFAULT_PALETTE.woodFace,
            )!;
            expect(bubble.y).toBeGreaterThanOrEqual(TRAY_BAND.yMax);
            expect(bubble.y + bubble.h).toBeLessThanOrEqual(PUZZLE_BAND.yMin);
        }
        expect(new Set(seen).size).toBe(6);
        expect(modelOf((b) => drawInRunGuideBubble(b, -1, DEFAULT_PALETTE, false)).commands).toHaveLength(0);
        expect(modelOf((b) => drawInRunGuideBubble(b, 6, DEFAULT_PALETTE, false)).commands).toHaveLength(0);
    });

    it('setInRunGuidesEnabled：默认 false 自动触发零介入；开启后托盘同色 ≥2 触发；关闭撤当前泡', () => {
        const h = mkHarness('t1359-e5-default');
        const game = h.game;
        // 默认关闭：真实玩法事件不自动弹泡（保老档 / 金样零漂移）
        expect(game.giveTrayBead(2)).toBeGreaterThanOrEqual(0);
        expect(game.giveTrayBead(2)).toBeGreaterThanOrEqual(0);
        expect(game.activeInRunGuideId).toBe(-1);
        // 开启后同色 ≥2 触发普通引导 tray_batch_pair（id 0）
        game.setInRunGuidesEnabled(true);
        game.goToLevel(0);
        game.giveTrayBead(2);
        game.giveTrayBead(2);
        expect(game.activeInRunGuideId).toBe(0);
        // 关闭 ⇒ 撤当前泡
        game.setInRunGuidesEnabled(false);
        expect(game.activeInRunGuideId).toBe(-1);
    });

    it('6 类首次引导事件接线（enable + normal 才触发，模式门与事件口径）', () => {
        // ② large_board_zoom：≥30×30 新局
        const big = createBeadsHarness({
            noAssemble: true,
            levels: [simpleTestLevel({ id: 91, cols: 30, rows: 30, pattern: Array(30).fill('123'.repeat(10)) })],
            saveKey: 't1359-e5-big',
        });
        big.game.setInRunGuidesEnabled(true);
        big.game.goToLevel(0);
        expect(big.game.activeInRunGuideId).toBe(1);

        // ③ blocked_zero_empty：选中色盘面 0 空格
        const hb = mkHarness('t1359-e5-blocked');
        hb.game.setInRunGuidesEnabled(true);
        const gb = hb.game;
        for (let r = 0; r < gb.grid.rows; r++) {
            for (let c = 0; c < gb.grid.cols; c++) {
                const cell = gb.grid.cell(r, c)!;
                if (!cell.void && cell.state === 'empty' && cell.colorIdx === 2) gb.grid.fill(r, c);
            }
        }
        gb.giveTrayBead(2);
        gb.selectTraySlot(0);
        expect(gb.activeInRunGuideId).toBe(2);

        // ④ flow_combo_lv2：单局连击首次达 Lv2（>=32）
        const hc = mkHarness('t1359-e5-combo');
        hc.game.setInRunGuidesEnabled(true);
        (hc.game as unknown as { _armPlaceActionBeat: (...a: unknown[]) => void })._armPlaceActionBeat(0, 0, 0, false, 32, false);
        expect(hc.game.activeInRunGuideId).toBe(3);

        // ⑤ urgent_with_hourglass：倒计时切入告急且持有沙漏库存
        const hu = mkHarness('t1359-e5-urgent');
        hu.game.setInRunGuidesEnabled(true);
        hu.game.setHourglassInventoryCount(1);
        (hu.game as unknown as { _timer: { _remaining: number } })._timer._remaining = 5;
        (hu.game as unknown as { _clockArmed: boolean })._clockArmed = true;
        hu.advance(1 / 60);
        expect(hu.game.activeInRunGuideId).toBe(4);

        // ⑥ tray_near_full：托盘入珠后空槽 ≤2（急救）
        const ht = mkHarness('t1359-e5-full');
        ht.game.setInRunGuidesEnabled(true);
        ht.game.setSeenGuideMask((1 << 0) | (1 << 1) | (1 << 3));
        for (let i = 0; i < 10; i++) ht.game.giveTrayBead((i % 3) + 1);
        expect(ht.game.activeInRunGuideId).toBe(5);
    });

    it('模式门：每日关即使开启总开关也不自动触发局内引导', () => {
        const h = mkHarness('t1359-e5-daily');
        const game = h.game;
        game.setInRunGuidesEnabled(true);
        game.startDailyLevel(0, '2026-12-21');
        game.giveTrayBead(2);
        game.giveTrayBead(2);
        expect(game.activeInRunGuideId).toBe(-1);
    });

    it('play-page：activeInRunGuideId>=0 且非回放才绘气泡；回放模式不绘', () => {
        const snap = { ...baseSnap(), activeInRunGuideId: 2 };
        const texts = render(snap, false).commands.filter((c): c is TextCmd => c.kind === 'text');
        expect(texts.some((t) => t.text.includes('托盘满啦'))).toBe(true);
        const replay = render(snap, true).commands.filter((c): c is TextCmd => c.kind === 'text');
        expect(replay.some((t) => t.text.includes('托盘满啦'))).toBe(false);
        const none = render({ ...baseSnap(), activeInRunGuideId: -1 }, false);
        expect(
            none.commands.filter(
                (c): c is TextCmd => c.kind === 'text' && c.fill === DEFAULT_PALETTE.woodText,
            ),
        ).toHaveLength(0);
    });
});

// ────────────────────────────── 7. e6 暂停能力摘要 + 开局小标 + 道具栏隐藏门

describe('WXG-T-1359 · e6 暂停摘要 / 开局小标 / 道具栏隐藏门', () => {
    it('apprenticePauseAbilitySummary：rank 1..4 一行非空，0 阶为空，>4 钳 4', () => {
        expect(apprenticePauseAbilitySummary(0)).toBe('');
        expect(apprenticePauseAbilitySummary(-1)).toBe('');
        const lines = [1, 2, 3, 4].map((r) => apprenticePauseAbilitySummary(r));
        for (const line of lines) {
            expect(line.length).toBeGreaterThan(0);
            expect(line).not.toContain('\n');
        }
        expect(new Set(lines).size).toBe(4);
        expect(apprenticePauseAbilitySummary(5)).toBe(lines[3]);
    });

    it('rank>=1 普通关新局武装 1.5s 开局小标，到点自清；非 playing 清空；每日关不武装', () => {
        const h = mkHarness('t1359-e6-tag');
        const game = h.game;
        game.applyApprenticeFlowModifiers(1, false);
        let snap = game.snapshot;
        expect(snap.openingTagText.length).toBeGreaterThan(0);
        expect(snap.openingTagProgress).toBe(0);
        h.advance(0.5);
        snap = game.snapshot;
        expect(snap.openingTagProgress).toBeGreaterThan(0.25);
        expect(snap.openingTagProgress).toBeLessThan(0.5);
        h.advance(1.2);
        snap = game.snapshot;
        expect(snap.openingTagText).toBe('');
        expect(snap.openingTagProgress).toBe(0);

        // 新局（切关）重新武装
        game.setApprenticeRank(1);
        game.goToLevel(0);
        expect(game.snapshot.openingTagText.length).toBeGreaterThan(0);

        // 非 playing 清空
        game.pauseForAssistStop();
        h.advance(1 / 60);
        expect(game.snapshot.openingTagText).toBe('');
        expect(game.snapshot.openingTagProgress).toBe(0);

        // 每日关不武装
        game.setApprenticeRank(1);
        game.startDailyLevel(0, '2026-12-21');
        expect(game.snapshot.openingTagText).toBe('');
    });

    it('T-Fix-02 暂停能力摘要 y = _content.y + frameLen(geo, 11) 且不压托管钮（renderPlayPanel pause）', () => {
        const h = mkHarness('t1359-tfix02-pause');
        const snap = {
            ...baseSnap(),
            panelVisible: true,
            panelModalState: 'open' as const,
            panelProgress: 1,
            apprenticeRank: 2,
            mode: 'normal' as const,
            assistAdUsable: true,
        };
        const m = modelOf((b) =>
            renderPlayPanel(
                { snapshot: snap, palette: DEFAULT_PALETTE, currentLevel: h.game.currentLevel },
                b,
                'pause',
            ),
        );
        const summary = apprenticePauseAbilitySummary(2);
        const texts = m.commands.filter((c): c is TextCmd => c.kind === 'text');
        const line = texts.find((t) => t.text === summary);
        expect(line).toBeDefined();
        const dlg = computeDialogLayout('medium', 2, false);
        const geo = dialogFrameGeometry(dlg.plate, DIALOG_MOTION_IDLE.scale);
        const contentY = frameY(geo, dlg.content.y);
        expect(line!.y).toBeCloseTo(contentY + frameLen(geo, 11), 6);
        // 不压托管钮：摘要字顶 ≤ 托管钮底
        const layout = pausePanelLayout(snap.mode, snap.assistAdUsable);
        const assist = layout.buttons.find((b) => b.id === 'toggle-assist')!;
        const assistBottom = frameY(geo, assist.rect.yMin);
        const fontPx = Number(/(\d+(?:\.\d+)?)px/.exec(line!.font ?? '')?.[1] ?? '0');
        expect(fontPx).toBeGreaterThan(0);
        expect(line!.y + fontPx / 2).toBeLessThanOrEqual(assistBottom + 1e-6);
        // rank 0 ⇒ 无摘要行
        const m0 = modelOf((b) =>
            renderPlayPanel(
                { snapshot: { ...snap, apprenticeRank: 0 }, palette: DEFAULT_PALETTE, currentLevel: h.game.currentLevel },
                b,
                'pause',
            ),
        );
        expect(m0.commands.filter((c): c is TextCmd => c.kind === 'text').some((t) => t.text === summary)).toBe(false);
    });

    it('play-page：开局小标绘于顶栏下方暖木小标；progress=0 首帧即绘 / 空文案零图元', () => {
        const snap = { ...baseSnap(), openingTagProgress: 0.4, openingTagText: '学徒 1 阶 · 残局提示已生效' };
        const m = render(snap, false);
        const texts = m.commands.filter((c): c is TextCmd => c.kind === 'text');
        expect(texts.some((t) => t.text === '学徒 1 阶 · 残局提示已生效')).toBe(true);
        // `[WXG-T-1359 · T-Fix-05]` 首帧 progress === 0 但文案非空 ⇒ 必须即绘
        const firstFrame = render({ ...baseSnap(), openingTagProgress: 0, openingTagText: '学徒 1 阶 · 残局提示已生效' }, false);
        expect(
            firstFrame.commands.filter((c): c is TextCmd => c.kind === 'text').some((t) => t.text === '学徒 1 阶 · 残局提示已生效'),
        ).toBe(true);
        const idle = render({ ...baseSnap(), openingTagProgress: 0, openingTagText: '' }, false);
        expect(
            idle.commands.filter((c): c is TextCmd => c.kind === 'text').some((t) => t.text.includes('学徒 1 阶')),
        ).toBe(false);
    });

    it('T-Fix-03 powerupBarVisible=false：play-page 跳过整段道具栏；真 tapDesign 命中道具卡零误触；默认 true 保持', () => {
        const hidden = render({ ...baseSnap(), powerupBarVisible: false }, false);
        const shown = render({ ...baseSnap(), powerupBarVisible: true }, false);
        const badge = (m: RenderModel) =>
            m.commands.filter((c) => c.kind === 'container' && (c as { id?: string }).id === 'powerupBadge').length;
        expect(badge(shown)).toBeGreaterThan(0);
        expect(badge(hidden)).toBe(0);

        // 真 tapDesign 链：隐藏期命中道具卡不调用 usePowerup；显示期正常调用。
        const h = mkHarness('t1359-e6-powerup');
        const game = h.game;
        const rect = powerupCardRects()[0]!;
        const cx = rect.x + rect.w / 2;
        const cy = rect.bottom + rect.h / 2;
        const spy = vi.spyOn(game, 'usePowerup');
        game.setPowerupBarVisible(false);
        expect(game.snapshot.powerupBarVisible).toBe(false);
        game.tapDesign(cx, cy);
        expect(spy).not.toHaveBeenCalled();
        game.setPowerupBarVisible(true);
        expect(game.snapshot.powerupBarVisible).toBe(true);
        game.tapDesign(cx, cy);
        expect(spy).toHaveBeenCalledTimes(1);
        spy.mockRestore();
    });
});
