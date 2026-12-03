/**
 * `[WXG-T-1162 · TODO-UX-03]` 32×32~48×48 大盘渲染热路径 **常驻确定性守卫**（S1–S6）。
 *
 * 正本 = `production/specs/beads-ux-03-render-perf-baseline/spec.md §6`。
 * 钉死 H1（filled 草稿槽复用）/ H2（落盘飞行包围盒短路）/ H3（托盘 3 草稿槽）三处收口后，
 * 产出命令流与 Base `78c39be1` **逐字节零漂移**，且热路径零 per-cell/per-slot 分配。
 *
 * 纪律：
 *   · ⛔ 不写墙钟毫秒阈值（防 CI 抖动假红，K-193）；耗时基线归 `bench:beads:ux03` + QA 报告。
 *   · ⛔ 不用 `Math.random()`（L4）；所有夹具确定性。
 *   · 金样 13 态 / 封箱 S3 四腿的逐字节零漂移由 `ui-golden.test.ts` / `bead-style-seal.test.ts`
 *     直接承担（S5 只补真关默认帧的 `alpha` 键腿）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RenderModelBuilder, type BlitCommand, type DrawCommand, type RenderModel } from '@wxgame/framework';
import {
    DEFAULT_TUNING,
    DESIGN_H,
    DESIGN_W,
    FLIGHT_KIND_BOARD_TO_BOARD,
    FLIGHT_KIND_BOARD_TO_TRAY,
    FLIGHT_KIND_TRAY_TO_BOARD,
    FLIGHT_POOL_MAX,
    FOCUS_DIM_MIX,
    TRAY_COLS,
} from '../src/config/tuning.js';
import { FeedbackFx } from '../src/game/beads-game/feedback-fx.js';
import { createSnapshot } from '../src/game/state.js';
import { drawPlayPage } from '../src/view/play-page.js';
import { createWhitelistBeadTintRuntime, setBeadTintRuntime } from '../src/view/bead-render.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { LEVELS } from '../src/config/levels.js';
import { createBeadsHarness, simpleTestLevel, type Harness } from './helpers.js';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FRAME = 1 / 60;

afterEach(() => setBeadTintRuntime(undefined));

/** 确定性 tint runtime（`id => id`）⇒ `drawTargetTile` / `drawFilledBead` 命中真实 Blit 调制臂。 */
function useTint(): void {
    setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));
}

function render(snap: ReturnType<typeof createSnapshot>): RenderModel {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    drawPlayPage(b, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true);
    return b.end();
}

/** 全满合成盘 harness（`noAssemble` ⇒ 空盘起手，逐格 fill 为错位珠避免自动通关）。 */
function fullBoardHarness(n: number): Harness {
    const pattern: string[] = [];
    for (let r = 0; r < n; r++) {
        let row = '';
        for (let c = 0; c < n; c++) row += '1234567'[(r + c) % 7];
        pattern.push(row);
    }
    const h = createBeadsHarness({
        noAssemble: true,
        levels: [simpleTestLevel({ id: 9000 + n, rows: n, cols: n, pattern })],
        saveKey: `wxgame.beads.ux03.${n}`,
    });
    h.game.goToLevel(0);
    const grid = (h.game as unknown as { _grid: { fill: (r: number, c: number, bead?: number) => boolean; cell: (r: number, c: number) => { void: boolean; state: string; colorIdx: number } | undefined } })._grid;
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            const cell = grid.cell(r, c);
            if (cell && !cell.void && cell.state === 'empty') grid.fill(r, c, (cell.colorIdx % 7) + 1);
        }
    }
    h.advance(FRAME);
    return h;
}

/** 把前 `count` 个托盘槽设为持珠（色 1..5 循环 ⇒ 制造组首槽），供 S3 微光点判据。 */
function fillTray(snap: ReturnType<typeof createSnapshot>, count: number): void {
    for (let i = 0; i < Math.min(count, snap.traySlots.length); i++) {
        snap.traySlots[i]!.state = 'holding';
        snap.traySlots[i]!.colorIdx = (i % 5) + 1;
    }
}

/** 视图夹具：冻结快照的通道态（与 `beads-ux03-bench.mjs::injectChannel` 同口径）。 */
function injectChannel(snap: ReturnType<typeof createSnapshot>, ch: string): void {
    for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
        snap.flightKinds[i] = 0;
        snap.flightFromRows[i] = -1; snap.flightFromCols[i] = -1;
        snap.flightToRows[i] = -1; snap.flightToCols[i] = -1;
        snap.flightSlots[i] = -1; snap.flightColors[i] = 0;
        snap.flightProgress[i] = 0; snap.flightPopProgress[i] = 0;
    }
    snap.flightCount = 0;
    snap.activeColorIdx = -1;
    snap.focusDimProgress = 0;
    snap.trayActionableMask = 0;
    snap.reduceMotion = false;
    const trayN = snap.traySlots.length;
    if (ch === 'C1' || ch === 'C3') { snap.activeColorIdx = 1; snap.focusDimProgress = 1; }
    if (ch === 'C2a' || ch === 'C3') {
        const n = ch === 'C3' ? 16 : FLIGHT_POOL_MAX;
        for (let i = 0; i < n; i++) {
            snap.flightKinds[i] = FLIGHT_KIND_BOARD_TO_TRAY;
            snap.flightFromRows[i] = (i * 7) % snap.gridRows;
            snap.flightFromCols[i] = (i * 11) % snap.gridCols;
            snap.flightSlots[i] = i % trayN;
            snap.flightColors[i] = 1 + (i % 6);
            snap.flightProgress[i] = (1 + (i % 8)) / 9;
        }
        snap.flightCount = n;
    }
    if (ch === 'C2b' || ch === 'C3') {
        const base = ch === 'C3' ? 16 : 0;
        const half = ch === 'C3' ? 8 : 16;
        for (let i = 0; i < half; i++) {
            const k = base + i;
            snap.flightKinds[k] = FLIGHT_KIND_TRAY_TO_BOARD;
            snap.flightSlots[k] = i % trayN;
            snap.flightToRows[k] = (k * 5) % snap.gridRows;
            snap.flightToCols[k] = (k * 13) % snap.gridCols;
            snap.flightColors[k] = 1 + (k % 6);
            snap.flightProgress[k] = (1 + (k % 8)) / 9;
        }
        for (let i = 0; i < half; i++) {
            const k = base + half + i;
            snap.flightKinds[k] = FLIGHT_KIND_BOARD_TO_BOARD;
            snap.flightFromRows[k] = (k * 3) % snap.gridRows;
            snap.flightFromCols[k] = (k * 17) % snap.gridCols;
            snap.flightToRows[k] = (k * 11) % snap.gridRows;
            snap.flightToCols[k] = (k * 7) % snap.gridCols;
            snap.flightColors[k] = 1 + (k % 6);
            snap.flightProgress[k] = (1 + (k % 8)) / 9;
        }
        snap.flightCount = ch === 'C3' ? 32 : FLIGHT_POOL_MAX;
    }
    if (ch === 'C3') snap.trayActionableMask = 0b111110;
}

const countKind = (cmds: readonly DrawCommand[], kind: string): number => cmds.reduce((a, c) => a + (c.kind === kind ? 1 : 0), 0);
const blits = (cmds: readonly DrawCommand[]): BlitCommand[] => cmds.filter((c): c is BlitCommand => c.kind === 'blit');

// ── S1 · Focus Dim Blit 调制零遮罩矩形膨胀 ───────────────────────────────────
describe('UX03-S1 · 大盘 Focus Dim 零遮罩矩形 + alpha 精确调制', () => {
    for (const spec of [
        { label: 'SYN-32x32', n: 32 },
        { label: 'SYN-48x48', n: 48 },
    ]) {
        it(`${spec.label}：C1 相对 C0 rect/blit 总数严格相等，非目标色 alpha = 1−FOCUS_DIM_MIX`, () => {
            useTint();
            const h = fullBoardHarness(spec.n);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            injectChannel(snap, 'C0');
            const c0 = render(snap).commands;
            injectChannel(snap, 'C1');
            const c1 = render(snap).commands;
            // ① 零遮罩矩形膨胀、零 blit 总数漂移（Focus Dim 只走 alpha 原生调制）。
            expect(countKind(c1, 'rect')).toBe(countKind(c0, 'rect'));
            expect(countKind(c1, 'blit')).toBe(countKind(c0, 'blit'));
            // ② 非目标色珠体 blit alpha = 1 − FOCUS_DIM_MIX；目标色 blit 无 alpha 键。
            const dimmed = blits(c1).filter((b) => 'alpha' in b);
            expect(dimmed.length).toBeGreaterThan(0);
            for (const b of dimmed) expect(b.alpha).toBeCloseTo(1 - FOCUS_DIM_MIX, 9);
            // ③ Focus Dim ⛔ 不派生新 hex：C1 的 fx.base 色集 ⊆ C0 的色集（图集键不膨胀）。
            const baseSet = (cmds: readonly DrawCommand[]) =>
                new Set(blits(cmds).map((b) => (b.fx as { base?: string } | undefined)?.base).filter((x) => x !== undefined));
            const b0 = baseSet(c0);
            for (const hex of baseSet(c1)) expect(b0.has(hex), `Focus Dim 派生新 hex: ${hex}`).toBe(true);
            // ④ C0 静态基线任意 blit 均不含 alpha 键。
            for (const b of blits(c0)) expect('alpha' in b).toBe(false);
        });
    }
});

// ── S2 · 32 槽满载零分配 + H2 短路等价性 ─────────────────────────────────────
describe('UX03-S2 · FLIGHT_POOL_MAX=32 满载与 H2 包围盒短路等价', () => {
    it('48×48：H2 包围盒短路的 flightIdx ≡ 暴力全扫逐格相等（含 BOARD_TO_TRAY 过滤）', () => {
        const h = fullBoardHarness(48);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        injectChannel(snap, 'C3'); // 混合三 kind，最大化包围盒边界
        // 复刻收口前的**全扫参照**（无 kind 过滤、无包围盒）。
        const brute = (i: number, j: number): number => {
            if (snap.flightCount <= 0) return -1;
            for (let k = 0; k < FLIGHT_POOL_MAX; k++) {
                if (snap.flightKinds[k] === 0) continue;
                if (snap.flightToRows[k] === i && snap.flightToCols[k] === j) return k;
            }
            return -1;
        };
        // 复刻收口后的**包围盒短路**（与 play-page.ts drawGrid 同式）。
        let cnt = 0, minR = 0, maxR = -1, minC = 0, maxC = -1;
        if (snap.flightCount > 0) {
            for (let k = 0; k < FLIGHT_POOL_MAX; k++) {
                const kind = snap.flightKinds[k];
                if (kind === 0 || kind === FLIGHT_KIND_BOARD_TO_TRAY) continue;
                const tr = snap.flightToRows[k], tc = snap.flightToCols[k];
                if (tr < 0 || tc < 0) continue;
                if (cnt === 0) { minR = maxR = tr; minC = maxC = tc; }
                else { if (tr < minR) minR = tr; if (tr > maxR) maxR = tr; if (tc < minC) minC = tc; if (tc > maxC) maxC = tc; }
                cnt++;
            }
        }
        const guarded = (i: number, j: number): number =>
            cnt > 0 && i >= minR && i <= maxR && j >= minC && j <= maxC ? brute(i, j) : -1;
        let mismatch = 0;
        for (let i = 0; i < snap.gridRows; i++) {
            for (let j = 0; j < snap.gridCols; j++) {
                if (guarded(i, j) !== brute(i, j)) mismatch++;
            }
        }
        expect(mismatch).toBe(0);
    });

    it('第 33 颗推入返回 false 且 snap.flightCount 恒 ≤ 32；120 帧后 9 条飞行数组引用不变', () => {
        // 独立 `FeedbackFx`（flight-fx.test 同款）⇒ 池上限判据与游戏开局/相位解耦，确定性。
        const fx = new FeedbackFx({ playing: true });
        const snap = createSnapshot(DEFAULT_TUNING);
        fx.writeSnapshot(snap);
        let ok = 0;
        for (let i = 0; i < FLIGHT_POOL_MAX; i++) if (fx.pushBoardToTray(i % 48, (i * 3) % 48, i % TRAY_COLS, 1 + (i % 6), i, FLIGHT_POOL_MAX)) ok++;
        expect(ok).toBe(FLIGHT_POOL_MAX);
        fx.writeSnapshot(snap);
        expect(snap.flightCount).toBe(FLIGHT_POOL_MAX);
        expect(fx.pushBoardToTray(0, 0, 0, 1, 0, 1)).toBe(false); // 第 33 颗
        expect(snap.flightCount).toBeLessThanOrEqual(FLIGHT_POOL_MAX);
        const refs = [snap.flightKinds, snap.flightFromRows, snap.flightFromCols, snap.flightToRows, snap.flightToCols, snap.flightSlots, snap.flightColors, snap.flightProgress, snap.flightPopProgress];
        for (let f = 0; f < 120; f++) { fx.stepLandings(FRAME); fx.stepPresentation(FRAME, false); fx.writeSnapshot(snap); }
        const after = [snap.flightKinds, snap.flightFromRows, snap.flightFromCols, snap.flightToRows, snap.flightToCols, snap.flightSlots, snap.flightColors, snap.flightProgress, snap.flightPopProgress];
        after.forEach((a, i) => expect(a).toBe(refs[i])); // 定长数组零重建
    });

    it('飞行在途帧发成对 container(flights)/containerEnd', () => {
        useTint();
        const h = fullBoardHarness(48);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        injectChannel(snap, 'C2a');
        const cmds = render(snap).commands;
        expect(countKind(cmds, 'container')).toBe(countKind(cmds, 'containerEnd'));
        expect(cmds.some((c) => c.kind === 'container' && (c as { id?: string }).id === 'flights')).toBe(true);
    });
});

// ── S3 · trayActionableMask 零分配与默认帧零图元 ─────────────────────────────
describe('UX03-S3 · trayActionableMask 渲染通道', () => {
    it('mask=0 ⇒ 托盘可直清微光不增；mask≠0 且组首槽持珠 ⇒ 发暖白点', () => {
        useTint();
        const h = fullBoardHarness(48);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        fillTray(snap, 24); // 前 24 槽持珠（色 1..5 循环 ⇒ 5 个组首槽）
        injectChannel(snap, 'C0');
        snap.trayActionableMask = 0;
        const off = render(snap).commands;
        injectChannel(snap, 'C0');
        fillTray(snap, 24);
        snap.trayActionableMask = 0b111110; // 色 1..5 可直清
        const on = render(snap).commands;
        // mask=0 ⇒ 无微光点（off 的 circle 全属 HUD/其它，非托盘直清徽标）。
        expect(countKind(off, 'circle')).toBeLessThan(countKind(on, 'circle'));
    });

    it('120 帧 projectSnapshot 前后 cells/traySlots/boardGroupRows/boardGroupCols 引用不变', () => {
        const h = fullBoardHarness(48);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        const refs = [snap.cells, snap.traySlots, snap.boardGroupRows, snap.boardGroupCols];
        for (let f = 0; f < 120; f++) h.advance(FRAME);
        const after = [snap.cells, snap.traySlots, snap.boardGroupRows, snap.boardGroupCols];
        after.forEach((a, i) => expect(a).toBe(refs[i]));
    });
});

// ── S4 · H1/H3 复用草稿槽零跨格字段泄漏 ─────────────────────────────────────
describe('UX03-S4 · 复用草稿槽零跨格串漏（混合紧邻态守卫）', () => {
    // 泄漏判据（双臂通用）：把**首个盘格 (0,0)** 设为唯一入组抬起格，其余格静息。若 `beadDraft`
    // 跨格复位失败，紧邻的 (0,1) 会继承 (0,0) 的 `lift/liftX` ⇒ (0,1) 自身坐标框内的命令被污染。
    // 断言：(0,1) 框内命令在 special 与 resting 两帧**逐条全等**（无串漏）；(0,0) 框内**确有差异**（前置腿）。
    for (const arm of ['vector', 'tint']) {
        it(`${arm} 臂：仅首格入组抬起 ⇒ 紧邻格 (0,1) 命令流零变化（后续格零串漏）`, () => {
            if (arm === 'tint') useTint();
            const h = fullBoardHarness(32);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            // 关闭一切**全局**调制，只留逐格条件字段（避免 focusDim 让每格都变）。
            injectChannel(snap, 'C0');
            snap.beadLodLayers = 0;
            const pitch = snap.gridPitch;
            const cy = snap.gridTop - snap.gridCell / 2;
            const x0 = snap.gridLeft + snap.gridCell / 2;
            const x1 = x0 + pitch;
            const half = pitch * 0.45;
            const inCol = (cmds: readonly DrawCommand[], cx: number): string[] =>
                cmds
                    .filter((c) => {
                        const a = c as { x?: number; y?: number; w?: number; h?: number };
                        return typeof a.x === 'number' && typeof a.y === 'number'
                            && Math.abs(a.x + (a.w ?? 0) / 2 - cx) <= half
                            && Math.abs(a.y + (a.h ?? 0) / 2 - cy) <= half;
                    })
                    .map((c) => JSON.stringify(c));
            // resting 基线：无组、无抬起。
            snap.boardGroupCount = 0; snap.liftProgress = 0;
            const baseCmds = render(snap).commands;
            // special：仅 (0,0) 入组并抬起。
            snap.boardGroupCount = 1; snap.boardGroupRows[0] = 0; snap.boardGroupCols[0] = 0;
            snap.liftProgress = 1;
            const specCmds = render(snap).commands;
            // 前置定位腿（K-144）：首格 (0,0) 确实变了（否则两测全等 = 假绿）。
            expect(inCol(specCmds, x0)).not.toEqual(inCol(baseCmds, x0));
            // 泄漏腿：紧邻格 (0,1) 命令流逐条全等 ⇒ 高配字段未外溢。
            expect(inCol(specCmds, x1)).toEqual(inCol(baseCmds, x1));
        });
    }
});

// ── S5 · 真关默认帧无 alpha 键（金样/封箱零漂移由既有测试承担） ──────────────
describe('UX03-S5 · 真关默认帧零 alpha 键', () => {
    for (const uid of ['L00016', 'L00029']) {
        it(`${uid} 默认帧任意 blit 不含 alpha 键`, () => {
            useTint();
            const idx = LEVELS.findIndex((l) => l.uid === uid);
            expect(idx).toBeGreaterThanOrEqual(0);
            const h = createBeadsHarness({ noAssemble: true, levels: [LEVELS[idx]], saveKey: `wxgame.beads.ux03.${uid}` });
            h.game.goToLevel(0);
            h.advance(FRAME);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            snap.activeColorIdx = -1; snap.focusDimProgress = 0; snap.flightCount = 0; snap.trayActionableMask = 0;
            for (const b of blits(render(snap).commands)) expect('alpha' in b).toBe(false);
        });
    }
});

// ── S6 · 热路径静态守卫（源码级零字面量回流，带定位前置腿） ──────────────────
describe('UX03-S6 · 源码级热路径零 per-cell/per-slot 字面量分配', () => {
    const src = readFileSync(resolve(SRC_ROOT, 'src/view/play-page.ts'), 'utf8');
    function bodyOf(fnHeader: string, nextHeader: string): string {
        const start = src.indexOf(fnHeader);
        expect(start, `前置定位腿：源码须含 ${fnHeader}`).toBeGreaterThan(-1);
        const end = src.indexOf(nextHeader, start);
        expect(end, `前置定位腿：${fnHeader} 之后须见 ${nextHeader}`).toBeGreaterThan(start);
        return src.slice(start, end);
    }
    it('drawGrid 格循环内无 `const draft = {` / `const draft: ... = {` 字面量回流', () => {
        const grid = bodyOf('function drawGrid(', 'function drawTrayPlateShading(');
        expect(grid).not.toMatch(/const\s+draft\s*[:=][^=]*\{/);
        expect(grid).toContain('const draft = beadDraft;');
    });
    it('drawTray 槽循环内无 socket/bead/tp 字面量回流，改用循环外草稿', () => {
        const tray = bodyOf('function drawTray(', 'function drawExpandButton(');
        expect(tray).not.toMatch(/const\s+tp:\s*FillPopEnvelope\s*=/);
        expect(tray).toContain('trayEmptySocketOpts');
        expect(tray).toContain('trayFilledSocketOpts');
        expect(tray).toContain('trayBeadDraft');
    });
});
