/**
 * `[WXG-T-1162 · TODO-UX-03]` 32×32~48×48 大盘渲染热路径 **常驻确定性守卫**（S1–S6）。
 *
 * 正本 = `production/specs/beads-ux-03-render-perf-baseline/spec.md §6` +
 * `tasks.md §Review Fix Queue T-Fix-02/03/04`（盲审 5e33c8b2 返工）。
 * 钉死 H1（filled 草稿槽复用）/ H2（落盘飞行包围盒短路）/ H3（托盘 3 草稿槽）收口后，
 * 产出命令流与 Base `78c39be1` **逐字节零漂移**，且热路径零 per-cell/per-slot 分配。
 *
 * 纪律：
 *   · ⛔ 不写墙钟毫秒阈值（防 CI 抖动假红，K-193）；耗时基线归 `bench:beads:ux03` + QA 报告。
 *   · ⛔ 不用 `Math.random()`（L4）；所有夹具确定性。
 *   · `[T-Fix-02]` 等价性一律经**生产 `drawPlayPage` 输出**核验，⛔ 测试内自写算式对拍。
 *   · 金样 13 态 / 封箱 S3 四腿的逐字节零漂移由 `ui-golden.test.ts` / `bead-style-seal.test.ts`
 *     直接承担。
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
    TRAY_COLS,
    trayLayout,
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

/** 真关 harness（默认 LEVELS 表按 uid 定位 ⇒ 真实开局盘面，无硬编码索引）。 */
function realHarness(uid: string): Harness {
    const idx = LEVELS.findIndex((l) => l.uid === uid);
    expect(idx).toBeGreaterThanOrEqual(0);
    const h = createBeadsHarness({ saveKey: `wxgame.beads.ux03.${uid}` });
    h.game.goToLevel(idx);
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

/**
 * 视图夹具：冻结快照的通道态（与 `beads-ux03-bench.mjs::injectChannel` 同口径）。
 * 盘面珠由 harness 决定（合成盘=满盘错位珠；真关=真实开局），本函数只动通道标量。
 */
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
    // [WXG-T-1206 · beads-flow-hint-ui §3.4-3] 挡路豆**双向透视**后，选中帧会为挡路豆补画
    // 状态环（rect）⇒ 本 S1 的「C1 ≡ C0 rect 总数」不变量显式置位 `emptyColorMask` 关掉
    // 挡路环门，把判据保留为「零 dim 遮罩膨胀」原义（挡路环自身由 `flow-hint-ui.test.ts`
    // Scenario 4 专测覆盖，⛔ 不是削弱：rect 等值腿从不承拦挡路环语义）。
    if (ch === 'C1' || ch === 'C3') snap.emptyColorMask |= 1 << snap.activeColorIdx;
    if (ch === 'C2a' || ch === 'C3') {
        const n = ch === 'C3' ? 16 : FLIGHT_POOL_MAX;
        for (let i = 0; i < n; i++) {
            snap.flightKinds[i] = FLIGHT_KIND_BOARD_TO_TRAY;
            snap.flightFromRows[i] = (i * 7) % snap.gridRows;
            snap.flightFromCols[i] = (i * 11) % snap.gridCols;
            snap.flightSlots[i] = i % trayN;
            snap.flightColors[i] = 1 + (i % 6);
            snap.flightProgress[i] = 0.5; // `[T-Fix-02]` 半程固定 ⇒ 飞行珠 blit 远离任何格心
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
            snap.flightProgress[k] = 0.5;
        }
        for (let i = 0; i < half; i++) {
            const k = base + half + i;
            snap.flightKinds[k] = FLIGHT_KIND_BOARD_TO_BOARD;
            snap.flightFromRows[k] = (k * 3) % snap.gridRows;
            snap.flightFromCols[k] = (k * 17) % snap.gridCols;
            snap.flightToRows[k] = (k * 11) % snap.gridRows;
            snap.flightToCols[k] = (k * 7) % snap.gridCols;
            snap.flightColors[k] = 1 + (k % 6);
            snap.flightProgress[k] = 0.5;
        }
        snap.flightCount = ch === 'C3' ? 32 : FLIGHT_POOL_MAX;
    }
    if (ch === 'C3') snap.trayActionableMask = 0b111110;
}

const countKind = (cmds: readonly DrawCommand[], kind: string): number => cmds.reduce((a, c) => a + (c.kind === kind ? 1 : 0), 0);
const blits = (cmds: readonly DrawCommand[]): BlitCommand[] => cmds.filter((c): c is BlitCommand => c.kind === 'blit');
const baseSet = (cmds: readonly DrawCommand[]): Set<string> =>
    new Set(blits(cmds).map((b) => (b.fx as { base?: string } | undefined)?.base).filter((x) => x !== undefined));

/**
 * `[T-Fix-02]` 生产输出反推「哪些盘面格画了珠体」：扫描**排除 `flights` 容器内部**的
 * `mask__bead*` tint blit（珠体专属纹理），按格心坐标映射回 `(i,j)` 集合。
 * 落盘目标格被 H2 隐藏 ⇒ 该格从集合中消失；不误伤 ⇒ 其余格恒在。
 */
function beadCellSet(cmds: readonly DrawCommand[], snap: ReturnType<typeof createSnapshot>): Set<string> {
    const out = new Set<string>();
    let flightDepth = 0;
    for (const c of cmds) {
        if (c.kind === 'container') { if ((c as { id?: string }).id === 'flights' || (c as { id?: string }).id === 'flightsTray') flightDepth++; continue; }
        if (c.kind === 'containerEnd') { if (flightDepth > 0) flightDepth--; continue; }
        if (flightDepth > 0 || c.kind !== 'blit') continue;
        const b = c as BlitCommand;
        // [WXG-T-1169] toGrid 飞行珠不再入容器（默认 blit 通道 ⇒ 被托盘面板遮）⇒ 按 fx.flight 排除。
        if ((b.fx as { flight?: number } | undefined)?.flight) continue;
        if (!String(b.textureId).startsWith('mask__bead')) continue;
        const j = Math.round((b.x + b.w / 2 - (snap.gridLeft + snap.gridCell / 2)) / snap.gridPitch);
        const i = Math.round(((snap.gridTop - snap.gridCell / 2) - (b.y + b.h / 2)) / snap.gridPitch);
        if (i >= 0 && i < snap.gridRows && j >= 0 && j < snap.gridCols) out.add(`${i},${j}`);
    }
    return out;
}

/** 暴力遍历 0..31 槽求「应被隐藏的落盘目标格」集合（在途 `progress < 1` 才算）。 */
function expectedHiddenSet(snap: ReturnType<typeof createSnapshot>): Set<string> {
    const out = new Set<string>();
    if (snap.reduceMotion) return out;
    for (let k = 0; k < FLIGHT_POOL_MAX; k++) {
        const kind = snap.flightKinds[k]!;
        if (kind !== FLIGHT_KIND_TRAY_TO_BOARD && kind !== FLIGHT_KIND_BOARD_TO_BOARD) continue;
        const tr = snap.flightToRows[k]!;
        const tc = snap.flightToCols[k]!;
        if (tr < 0 || tc < 0 || snap.flightProgress[k]! >= 1) continue;
        out.add(`${tr},${tc}`);
    }
    return out;
}

/** 切出 `container('tray') … containerEnd` 内部命令（深度配对）。 */
function traySlice(cmds: readonly DrawCommand[]): DrawCommand[] {
    const out: DrawCommand[] = [];
    let depth = 0;
    let inTray = 0;
    for (const c of cmds) {
        if (c.kind === 'container') {
            depth++;
            if (c.id === 'tray') inTray = depth;
            if (inTray > 0) out.push(c);
            continue;
        }
        if (c.kind === 'containerEnd') {
            if (inTray === depth) inTray = 0;
            if (inTray > 0) out.push(c);
            depth--;
            continue;
        }
        if (inTray > 0) out.push(c);
    }
    return out;
}

/** 托盘容器内「可直清微光点」计数 = 暖白 `TRAY_DOT_INK (#FFF6E8)` fill 的 circle。 */
function trayDotCount(cmds: readonly DrawCommand[]): number {
    return traySlice(cmds).filter((c) => {
        if (c.kind !== 'circle') return false;
        const fill = (c as { fill?: string }).fill ?? '';
        return fill.startsWith('rgba(255,246,232');
    }).length;
}

// ── S1 · Focus Dim 退役：零遮罩矩形 + 全帧零 dim（合成盘 + 真关，WXG-T-1176）──
describe('UX03-S1 · 大盘 Focus Dim 退役：零遮罩矩形 + 选中帧全帧零 dim', () => {
    const cases = [
        { label: 'SYN-32x32', make: () => fullBoardHarness(32) },
        { label: 'SYN-48x48', make: () => fullBoardHarness(48) },
        { label: 'L00016 真关', make: () => realHarness('L00016') },
        { label: 'L00029 真关', make: () => realHarness('L00029') },
    ];
    for (const spec of cases) {
        it(`${spec.label}：C1 相对 C0 rect/blit 总数严格相等，全部 blit 零 dim/dimStop/alpha`, () => {
            useTint();
            const h = spec.make();
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            injectChannel(snap, 'C0');
            const c0 = render(snap).commands;
            injectChannel(snap, 'C1');
            const c1 = render(snap).commands;
            // ① 零遮罩矩形膨胀、零 blit 总数漂移（Focus Dim 只走 fx.dim 乘暗，WXG-T-1172）。
            expect(countKind(c1, 'rect')).toBe(countKind(c0, 'rect'));
            expect(countKind(c1, 'blit')).toBe(countKind(c0, 'blit'));
            // ②③ [WXG-T-1176] 退役门：C1 **全部** blit 零 `dim`/`dimStop`/`alpha`
            //    （旧乘暗实现每非目标格带 dim=0.26 ⇒ 本腿必红 = 变异自证）。
            for (const b of blits(c1)) {
                expect(b.fx?.dim, 'Focus Dim 退役：C1 不得带 dim').toBeUndefined();
                expect(b.fx?.dimStop, 'Focus Dim 退役：C1 不得带 dimStop').toBeUndefined();
                expect('alpha' in b, '退役后不得写 alpha').toBe(false);
            }
            // ④ Focus Dim ⛔ 不派生新 hex：C1 的 fx.base 色集 ⊆ C0 的色集。
            const b0 = baseSet(c0);
            for (const hex of baseSet(c1)) expect(b0.has(hex), `Focus Dim 派生新 hex: ${hex}`).toBe(true);
            // ⑤ C0 静态基线任意 blit 均不含 alpha 键与 dim 键。
            for (const b of blits(c0)) {
                expect('alpha' in b).toBe(false);
                expect(b.fx?.dim).toBeUndefined();
            }
        });
    }

    it('[WXG-T-1176] C3 飞行满池：飞行珠 blit 保留 `flight` 标记且全帧零 dim/alpha', () => {
        useTint();
        const h = realHarness('L00016');
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        injectChannel(snap, 'C3');
        const c3 = blits(render(snap).commands);
        const flights = c3.filter((b) => b.fx?.flight === 1);
        expect(flights.length, '满池 32 飞行珠的 blit 在场').toBeGreaterThan(0);
        for (const b of flights) {
            expect(b.fx?.dim, '飞行珠 dimMix 恒 0 ⇒ 不得带 dim').toBeUndefined();
            expect('alpha' in b).toBe(false);
        }
        // [WXG-T-1176] 退役门：同帧**全部** blit（含非飞行珠）零 dim——旧实现非目标珠带 dim ⇒ 必红。
        expect(c3.every((b) => b.fx?.dim === undefined), 'Focus Dim 退役：C3 全帧不得带 dim').toBe(true);
    });
});

// ── S2 · 32 槽满载零分配 + H2 短路等价性（生产输出核验）────────────────────
describe('UX03-S2 · FLIGHT_POOL_MAX=32 满载与 H2 短路等价', () => {
    for (const ch of ['C2b', 'C3'] as const) {
        it(`${ch}：drawPlayPage 生产输出中落盘目标格隐藏集 ≡ 暴力全扫集，非目标格不误伤`, () => {
            useTint();
            const h = fullBoardHarness(48);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            injectChannel(snap, 'C0');
            const baseCells = beadCellSet(render(snap).commands, snap);
            expect(baseCells.size).toBeGreaterThan(2000); // 前置定位腿：满盘珠确实成画
            injectChannel(snap, ch);
            const flightCells = beadCellSet(render(snap).commands, snap);
            const expected = expectedHiddenSet(snap);
            expect(expected.size).toBeGreaterThan(0);
            const lost = new Set([...baseCells].filter((k) => !flightCells.has(k)));
            // 隐藏集 100% 一致（不多不少）。
            expect([...lost].sort()).toEqual([...expected].sort());
            // 不误伤：飞行帧格集 = 基线 − 隐藏（无额外丢失、无凭空多出）。
            for (const k of flightCells) expect(baseCells.has(k) || expected.has(k)).toBe(true);
        });
    }

    it('等价性前哨：全部落盘槽 progress=1 ⇒ 盘面格恢复绘制且本路零活跃 ⇒ 零容器对（WXG-T-1182）', () => {
        useTint();
        const h = fullBoardHarness(48);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        injectChannel(snap, 'C2b');
        for (let k = 0; k < FLIGHT_POOL_MAX; k++) if (snap.flightKinds[k] !== 0) snap.flightProgress[k] = 1;
        const cmds = render(snap).commands;
        const cells = beadCellSet(cmds, snap);
        injectChannel(snap, 'C0');
        expect([...cells].sort()).toEqual([...beadCellSet(render(snap).commands, snap)].sort());
        expect(countKind(cmds, 'container')).toBe(countKind(cmds, 'containerEnd'));
        // [WXG-T-1182 · P2-A] 珠全落座 ⇒ 本路零活跃 ⇒ 预扫短路，零 'flightsTray' 容器对
        //（旧口径 [WXG-T-1169] 无条件成对开已废）。
        expect(cmds.some((c) => c.kind === 'container' && (c as { id?: string }).id === 'flightsTray')).toBe(false);
        // [WXG-T-1182 · P2-A] C2b 无 board→tray kind，补 spec §6「珠全落座」真身：C2a 满池
        // board→tray 全置 progress=1 ⇒ 预扫判零活跃 ⇒ 零 flightsTray 容器对（`progress<1` 项的牙，K-060）。
        injectChannel(snap, 'C2a');
        for (let k = 0; k < FLIGHT_POOL_MAX; k++) if (snap.flightKinds[k] !== 0) snap.flightProgress[k] = 1;
        expect(snap.flightCount).toBe(FLIGHT_POOL_MAX);
        const cmds2 = render(snap).commands;
        expect(cmds2.some((c) => c.kind === 'container' && (c as { id?: string }).id === 'flightsTray'),
            'board→tray 全落座 ⇒ 本路零活跃 ⇒ 零容器对').toBe(false);
        expect(countKind(cmds2, 'container')).toBe(countKind(cmds2, 'containerEnd'));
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

    it('飞行在途帧发成对 container/containerEnd 且带在途珠 blit', () => {
        useTint();
        const h = fullBoardHarness(48);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        injectChannel(snap, 'C2a');
        const cmds = render(snap).commands;
        expect(countKind(cmds, 'container')).toBe(countKind(cmds, 'containerEnd'));
        // [WXG-T-1169] toGrid 路无容器 ⇒ 断言改在途珠标记（C2a 帧为落盘在途 = toGrid 珠）。
        expect(blits(cmds).some((b) => (b.fx as { flight?: number } | undefined)?.flight === 1)).toBe(true);
    });
});

// ── S3 · trayActionableMask 零分配与默认帧零图元（48 槽满托精确断言）───────
describe('UX03-S3 · trayActionableMask 渲染通道', () => {
    it('48 槽满托：mask=0 ⇒ 托盘容器微光点精确 0；色 1..5 ⇒ 精确 5；组首槽在途 ⇒ 精确 4', () => {
        useTint();
        const h = fullBoardHarness(48);
        h.game.expandTray();
        h.game.expandTray(); // 12→24→48
        h.advance(FRAME);
        const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
        expect(snap.traySlots.length).toBe(48);
        fillTray(snap, 48); // 色 1..5 循环 ⇒ 组首槽 = 槽 0..4，其余为同色非组首
        injectChannel(snap, 'C0');
        snap.trayActionableMask = 0;
        expect(trayDotCount(render(snap).commands)).toBe(0);
        // [WXG-T-1173 · spec §3.5] 微光点收紧为仅满槽告警期才画（旧「掩码非 0 即有点」判据作废）：
        // 本例全程带 `trayFullAlertProgress = 0.5`；mask=0 腿仍须为 0（两门独立）。
        snap.trayFullAlertProgress = 0.5;
        snap.trayActionableMask = 0b111110; // 色 1..5 可直清
        expect(trayDotCount(render(snap).commands)).toBe(5);
        // `[T-Fix-04.2]` 在途隐藏槽抑制：组首槽 0（色 1）挂 BOARD_TO_TRAY 在途飞行。
        snap.flightKinds[0] = FLIGHT_KIND_BOARD_TO_TRAY;
        snap.flightSlots[0] = 0;
        snap.flightColors[0] = 1;
        snap.flightProgress[0] = 0.5;
        snap.flightFromRows[0] = 3; snap.flightFromCols[0] = 3;
        snap.flightToRows[0] = -1; snap.flightToCols[0] = -1;
        snap.flightCount = 1;
        expect(trayDotCount(render(snap).commands)).toBe(4);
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

// ── S4 · H1/H3 复用草稿槽零跨格/跨槽字段泄漏 ───────────────────────────────
describe('UX03-S4 · 复用草稿槽零串漏（混合紧邻态守卫）', () => {
    /** 格 (row, col) 自身坐标框内的全部命令（双臂通用：blit/circle/rect 皆按中心归格）。 */
    function cellBoxCmds(
        cmds: readonly DrawCommand[],
        snap: ReturnType<typeof createSnapshot>,
        row: number,
        col: number,
    ): string[] {
        const pitch = snap.gridPitch;
        const cx = snap.gridLeft + snap.gridCell / 2 + pitch * col;
        const cy = snap.gridTop - snap.gridCell / 2 - pitch * row;
        const half = pitch * 0.45;
        return cmds
            .filter((c) => {
                const a = c as { x?: number; y?: number; w?: number; h?: number };
                return typeof a.x === 'number' && typeof a.y === 'number'
                    && Math.abs(a.x + (a.w ?? 0) / 2 - cx) <= half
                    && Math.abs(a.y + (a.h ?? 0) / 2 - cy) <= half;
            })
            .map((c) => JSON.stringify(c));
    }
    const resetGlobals = (snap: ReturnType<typeof createSnapshot>): void => {
        injectChannel(snap, 'C0');
        snap.beadLodLayers = 0;
        snap.boardGroupCount = 0;
        snap.liftProgress = 0;
        snap.placeRow = -1; snap.placeCol = -1; snap.placeProgress = 0;
    };

    for (const arm of ['vector', 'tint']) {
        it(`${arm} 臂 · H1：首格 groupLift+placeProgress+dimMix+lodLayers 全开 ⇒ 紧邻格 (0,1) 命令流零变化`, () => {
            if (arm === 'tint') useTint();
            const h = fullBoardHarness(32);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            resetGlobals(snap);
            // 全局态两帧一致：lod 开 + 主角色 = (0,1) 珠色（(0,1) 不置暗、(0,0) 置暗）。
            snap.beadLodLayers = 7;
            snap.activeColorIdx = 3;
            snap.focusDimProgress = 1;
            const base00 = cellBoxCmds(render(snap).commands, snap, 0, 0);
            const base = cellBoxCmds(render(snap).commands, snap, 0, 1);
            // special：仅 (0,0) 入组抬起 + 落位 pop。
            snap.boardGroupCount = 1; snap.boardGroupRows[0] = 0; snap.boardGroupCols[0] = 0;
            snap.liftProgress = 1;
            snap.placeRow = 0; snap.placeCol = 0; snap.placeProgress = 0.5;
            const specCmds = render(snap).commands;
            // 前置定位腿（K-144）：首格确有差异。
            expect(cellBoxCmds(specCmds, snap, 0, 0)).not.toEqual(base00);
            // 泄漏腿：紧邻静息格 (0,1) 命令流逐条全等。
            expect(cellBoxCmds(specCmds, snap, 0, 1)).toEqual(base);
        });

        it(`${arm} 臂 · H1 lodLayers 复位对照：lod=7 + 首格组抬起 ⇒ (0,1) 与同全局基线全等`, () => {
            if (arm === 'tint') useTint();
            const h = fullBoardHarness(32);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            resetGlobals(snap);
            snap.beadLodLayers = 7;
            const base00 = cellBoxCmds(render(snap).commands, snap, 0, 0);
            const base = cellBoxCmds(render(snap).commands, snap, 0, 1);
            snap.boardGroupCount = 1; snap.boardGroupRows[0] = 0; snap.boardGroupCols[0] = 0;
            snap.liftProgress = 1;
            const specCmds = render(snap).commands;
            // 前置腿：首格 (0,0) 确有差异。
            expect(cellBoxCmds(specCmds, snap, 0, 0)).not.toEqual(base00);
            // 泄漏腿：(0,1) 与基线全等。
            expect(cellBoxCmds(specCmds, snap, 0, 1)).toEqual(base);
        });

        it(`${arm} 臂 · H3 托盘：槽 0 选中（lift+shadowAlpha）⇒ 紧邻槽 1 命令流零变化`, () => {
            if (arm === 'tint') useTint();
            const h = fullBoardHarness(32);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            resetGlobals(snap);
            // 基线：槽 0/1 同为普通持珠。
            snap.traySlots[0]!.state = 'holding'; snap.traySlots[0]!.colorIdx = 2;
            snap.traySlots[1]!.state = 'holding'; snap.traySlots[1]!.colorIdx = 3;
            // 关闭扩档 ⇒ `drawTray` 绘制行数 = 解锁行数（无预览行歧义）⇒ 槽心 = `trayLayout(1)` 直读。
            snap.trayCanExpand = false;
            const rows = Math.ceil(snap.traySlots.length / TRAY_COLS);
            const lay = trayLayout(rows);
            const c0x = lay.slotCenterX(0);
            const c1x = lay.slotCenterX(1);
            const cy = lay.slotCenterY(0);
            const half = Math.abs(c1x - c0x) * 0.45;
            const slotBox = (cmds: readonly DrawCommand[], cx: number): string[] =>
                cmds
                    .filter((c) => {
                        const a = c as { x?: number; y?: number; w?: number; h?: number };
                        return typeof a.x === 'number' && typeof a.y === 'number'
                            && Math.abs(a.x + (a.w ?? 0) / 2 - cx) <= half
                            && Math.abs(a.y + (a.h ?? 0) / 2 - cy) <= half;
                    })
                    .map((c) => JSON.stringify(c));
            const baseCmds = render(snap).commands;
            const base0 = slotBox(baseCmds, c0x);
            const base1 = slotBox(baseCmds, c1x);
            expect(base0.length).toBeGreaterThan(0); // 前置腿：槽 0 框确实捕获到图元
            // special：槽 0 选中 + 抬起（`shadowAlpha = SELECTED_SHADOW_ALPHA`、`lift/liftX`）。
            snap.traySlots[0]!.state = 'selected';
            snap.liftProgress = 1;
            const specCmds = render(snap).commands;
            // 前置腿：槽 0 确有差异。
            expect(slotBox(specCmds, c0x)).not.toEqual(base0);
            // 泄漏腿：紧邻槽 1 命令流逐条全等（lift/liftX/scale/shadowAlpha 零跨槽残留）。
            expect(slotBox(specCmds, c1x)).toEqual(base1);
        });
    }
});

// ── S5 · 真关默认帧无 alpha / 无 dim 键（金样/封箱零漂移由既有测试承担） ───────
describe('UX03-S5 · 真关默认帧零 alpha 键、零 dim 键', () => {
    for (const uid of ['L00016', 'L00029']) {
        it(`${uid} 默认帧任意 blit 不含 alpha 键与 dim 键`, () => {
            useTint();
            const h = realHarness(uid);
            const snap = h.game.snapshot as ReturnType<typeof createSnapshot>;
            injectChannel(snap, 'C0');
            for (const b of blits(render(snap).commands)) {
                expect('alpha' in b).toBe(false);
                expect(b.fx?.dim).toBeUndefined();
            }
        });
    }
});

// ── S6 · 热路径静态守卫（源码级零字面量回流，带定位前置腿） ──────────────────
describe('UX03-S6 · 源码级热路径零 per-cell/per-slot 字面量分配', () => {
    const src = readFileSync(resolve(SRC_ROOT, 'src/view/play-page/draw-tray.ts'), 'utf8');
    // `[WXG-T-1380 · Wave C1]` drawGrid 域已随宿主拆分逐字搬入 play-page/draw-grid.ts；
    // `[WXG-T-1401 · Wave F2 v1.1]` filled 格分支前半再随切片迁入 draw-grid/cell-filled-draft.ts；
    // 守卫只换读取路径（锚点语义不变，断言强度不削）。
    const gridSrc = readFileSync(resolve(SRC_ROOT, 'src/view/play-page/draw-grid/cell-filled-draft.ts'), 'utf8');
    function bodyOf(target: string, fnHeader: string, nextHeader: string): string {
        const start = target.indexOf(fnHeader);
        expect(start, `前置定位腿：源码须含 ${fnHeader}`).toBeGreaterThan(-1);
        const end = target.indexOf(nextHeader, start);
        expect(end, `前置定位腿：${fnHeader} 之后须见 ${nextHeader}`).toBeGreaterThan(start);
        return target.slice(start, end);
    }
    it('drawGrid 格循环内无 `const draft = {` / `const draft: ... = {` 字面量回流', () => {
        // `[WXG-T-1261]` 后继锚随迁：`drawTrayPlateShading` 已随方案 D 重构退场；
        // `[WXG-T-1401]` 锚点随 F2 切片改钉 `evalFilledCell`（filled 前半，含 `const draft =
        // beadDraft;`）止于其后继 `flightIndexForBoard`（锚点语义不变：切出该函数全函数体）。
        const grid = bodyOf(gridSrc, 'function evalFilledCell(', 'function flightIndexForBoard(');
        expect(grid).not.toMatch(/const\s+draft\s*[:=][^=]*\{/);
        expect(grid).toContain('const draft = beadDraft;');
    });
    it('drawTray 槽循环内无 socket/bead/tp 字面量回流，改用循环外草稿', () => {
        const tray = bodyOf(src, 'function drawTray(', 'function drawExpandButton(');
        expect(tray).not.toMatch(/const\s+tp:\s*FillPopEnvelope\s*=/);
        expect(tray).toContain('trayEmptySocketOpts');
        expect(tray).toContain('trayFilledSocketOpts');
        expect(tray).toContain('trayBeadDraft');
        // `[T-Fix-04.3]` 调用点匿名对象字面量回流守卫。
        expect(tray).not.toMatch(/drawEmptySocket\([\s\S]{0,320}?,\s*\{/);
        expect(tray).not.toMatch(/drawFilledBead\([\s\S]{0,320}?,\s*\{/);
        expect(tray).toMatch(/drawEmptySocket\([\s\S]{0,320}?tray(Empty|Filled)SocketOpts\s*,/);
        expect(tray).toMatch(/drawFilledBead\([\s\S]{0,320}?tb\s*\)/);
    });
});
