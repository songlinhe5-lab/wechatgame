#!/usr/bin/env node
/**
 * beads-ux03-bench.mjs — WXG-T-1162 / TODO-UX-03 **32×32~48×48 大盘渲染耗时基线**测量脚本。
 *
 * 覆盖 = 4 盘面（真关 `L00016` 32×32、真关 `L00029` 48×48、全满合成 `SYN-32x32`、
 * 全满合成 `SYN-48x48`（48 槽满托盘））× 6 通道状态（C0 静态 / C1 Focus Dim 满档 /
 * C2a 32 槽盘→托 / C2b 32 槽落盘混合 / C3 三通道全开极限 / C4 全感官满载），均注入确定性 tint runtime
 * （`createWhitelistBeadTintRuntime(id => id)`）使 `drawTargetTile` / `drawFilledBead`
 * 命中真实 Blit 调制臂（`spec.md §3.3`）。
 *
 * 分层口径（`spec.md §3.2`）：
 *   · 逻辑/快照层 = `game.update(dt)`（systems + FeedbackFx.step + projectSnapshot）；
 *   · 视图建模层 = `drawPlayPage(builder, snap, ...)`（本单 H1/H2/H3 收口的目标层）；
 *   · 框架 `RenderModelBuilder` 每命令 `push({...})` 属边界既有分配，⛔ 不计入视图层收口。
 *
 * 视图夹具 = 一次 `update` 投影后**冻结快照**（直接覆写 cells / traySlots / flight 系列 / mask
 * 标量槽），测量循环内不再 `update` ⇒ 通道状态 120 帧恒定、零墙钟依赖、零 `Math.random`（L4）。
 *
 * 用法（根 package.json 已注册 `bench:beads:ux03`）：
 *   node --expose-gc --experimental-transform-types \
 *        --import=./tools/scripts/lib/ts-js-resolve.mjs \
 *        tools/scripts/beads-ux03-bench.mjs [--warmup=30] [--frames=120] [--json]
 *
 * ⚠ `--experimental-transform-types` = 仓内既有先例（`beads-gen.mjs`），Node 原生
 *   strip-only 不吃 parameter property（`FeedbackFx` 构造器）⇒ 必须走 transform 档。
 */
import { execSync } from 'node:child_process';
import os from 'node:os';
import {
    EventBus,
    InputManager,
    AudioScheduler,
    NullAudioBackend,
    NullAssetProvider,
    RenderModelBuilder,
    Viewport,
    createRng,
} from '../../packages/framework/src/index.js';
import { NodePlatform } from '../../packages/framework/src/platform/node.js';
import { BeadsGame } from '../../games/beads/src/game/beads-game.js';
import { drawPlayPage } from '../../games/beads/src/view/play-page.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../../games/beads/src/view/palette.js';
import { createWhitelistBeadTintRuntime, setBeadTintRuntime } from '../../games/beads/src/view/bead-render.js';
import { LEVELS } from '../../games/beads/src/config/levels.js';
import { DESIGN_H, DESIGN_W } from '../../games/beads/src/config/tuning.js';
import {
    FLIGHT_KIND_BOARD_TO_BOARD,
    FLIGHT_KIND_BOARD_TO_TRAY,
    FLIGHT_KIND_TRAY_TO_BOARD,
    FLIGHT_POOL_MAX,
} from '../../games/beads/src/config/tuning.js';

const arg = (k, d) => {
    const hit = process.argv.find((a) => a.startsWith(`--${k}=`));
    return hit ? Number(hit.split('=')[1]) : d;
};
const AS_JSON = process.argv.includes('--json');
const WARMUP = arg('warmup', 30);
const FRAMES = arg('frames', 120);
const STEP = 1 / 60;

// ── 盘面夹具 ────────────────────────────────────────────────────────────────
const SYN_COLORS = '1234567'; // 合成盘底色循环字面（确定性，⛔ 无随机）
function synthLevel(n) {
    const pattern = [];
    for (let r = 0; r < n; r++) {
        let row = '';
        for (let c = 0; c < n; c++) row += SYN_COLORS[(r + c) % SYN_COLORS.length];
        pattern.push(row);
    }
    return {
        uid: `L900${n}`, id: 9000 + n, name: `合成${n}`, cols: n, rows: n, time: 600,
        // 校验器要求 swaps ∈ [1,8]（`noBootAssembly` 下不实际装配，但关卡仍须过校验）。
        // 取前两格（底色循环 ⇒ 相邻两列异色）作一对合法 swap，零 `Math.random`。
        swaps: [[0, 0, 0, 1]], cycleProfile: 'short', decoys: [], pattern,
    };
}
const BOARDS = [
    { id: 'L00016', label: 'L00016 32×32（真关三叶草）', uid: 'L00016', real: true },
    { id: 'L00029', label: 'L00029 48×48（真关鹿王）', uid: 'L00029', real: true },
    { id: 'SYN-32x32', label: 'SYN-32x32（全满合成）', level: synthLevel(32) },
    { id: 'SYN-48x48', label: 'SYN-48x48（全满合成·48 槽满托）', level: synthLevel(48), fullTray: true },
];
// 真关索引 = 按 uid 查表（T-Fix-01.3：⛔ 硬编码 13/26）。
for (const b of BOARDS) if (b.real) b.levelIdx = LEVELS.findIndex((l) => l.uid === b.uid);
const CHANNELS = ['C0', 'C1', 'C2a', 'C2b', 'C3', 'C4'];

function makeGame(board) {
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const services = {
        events: new EventBus(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage: platform.createStorage(),
        rng: createRng('beads-ux03-bench'), // 固定种子（L4）
        viewport: new Viewport(DESIGN_W, DESIGN_H),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const game = new BeadsGame({
        saveKey: `wxgame.beads.ux03.${board.id}`,
        ...(board.real ? {} : { levels: [board.level], noBootAssembly: true }),
    });
    game.init(services);
    if (board.real) game.goToLevel(board.levelIdx);
    else game.goToLevel(0);
    if (board.fullTray) { game.expandTray(); game.expandTray(); } // 12→24→48
    tick(services, game, 1);
    return { game, services };
}
function tick(services, game, frames) {
    for (let i = 0; i < frames; i++) {
        services.input.beginFrame();
        game.update(STEP);
        services.input.endFrame(STEP);
    }
}

/**
 * 视图夹具注入：冻结快照的通道态（`spec.md §3.3` 通道矩阵）。
 *
 * `[T-Fix-01.1]` 合成盘（`SYN-32x32` / `SYN-48x48`）**所有通道含 C0** 一律预填全部
 * 非 void/非 locked 格为 filled（错位珠统一口径）⇒ C0 与 C1 盘面珠数完全一致、
 * C1 相对 C0 的 `rect`/`blit` 增量精确 0（修前 C0 空盘 → C1 突增 +2,304 blit 的失真）。
 * 真关（`L00016`/`L00029`）保持**真实开局盘面**，C0..C3 完全一致（⛔ 不改写盘面）。
 *
 * `[T-Fix-01.2]` `SYN-48x48`（`fullTray`）48 槽全部填为持珠（色 1..6 确定性循环），
 * C1/C3 另把槽 0 置 `selected` + `liftProgress=1` ⇒ H3 热路径（`trayBeadDraft` /
 * `trayFilledSocketOpts` / 选中 `shadowAlpha`）与 C3 可直清微光点真实生效。
 */
function injectChannel(snap, ch, board) {
    const cells = snap.cells;
    // `[WXG-T-1294 · spec §3.5 JV-1]` C4 = C3 基础 + 全感官满载叠加。
    const c3 = ch === 'C3' || ch === 'C4';
    if (!board.real) {
        // 合成盘全通道满盘（含 C0）。
        for (let k = 0; k < cells.length; k++) {
            const cell = cells[k];
            if (cell.void || cell.state === 'locked') continue;
            cell.state = 'filled';
            cell.beadColorIdx = (cell.colorIdx % 7) + 1; // 错位珠统一口径（C0..C3 相同）
        }
    }
    if (board.fullTray) {
        for (let k = 0; k < snap.traySlots.length; k++) {
            snap.traySlots[k].state = 'holding';
            snap.traySlots[k].colorIdx = (k % 6) + 1;
        }
        if (ch === 'C1' || c3) {
            snap.traySlots[0].state = 'selected';
            snap.liftProgress = 1;
        }
    }
    // 飞行池清零后再按通道写。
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
    const trayN = snap.traySlots.length;
    if (ch === 'C1' || c3) {
        snap.activeColorIdx = 1;
        snap.focusDimProgress = 1;
    }
    if (ch === 'C2a' || c3) {
        // 32 槽盘→托：起点绕盘面散布，落槽绕托盘散布。
        const n = c3 ? 16 : FLIGHT_POOL_MAX;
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
    if (ch === 'C2b' || c3) {
        const base = c3 ? 16 : 0;
        const half = c3 ? 8 : 16;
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
        snap.flightCount = c3 ? 32 : FLIGHT_POOL_MAX;
    }
    if (c3) {
        snap.trayActionableMask = 0b111110; // 色 1..5 可直清（合成位图，视图只读位）
    }
    if (ch === 'C4') {
        // 16 槽冲击环
        for (let i = 0; i < 16; i++) {
            snap.impactRows[i] = (i * 5) % snap.gridRows;
            snap.impactCols[i] = (i * 7) % snap.gridCols;
            snap.impactColors[i] = 1 + (i % 6);
            snap.impactProgress[i] = 0.2 + (i % 7) * 0.1;
            snap.impactTiers[i] = i % 3;
        }
        snap.impactCount = 16;
        // 4 槽 Lv4 飘字
        for (let i = 0; i < 4; i++) {
            snap.comboToastStreaks[i] = 15 + i;
            snap.comboToastTiers[i] = 4;
            snap.comboToastRows[i] = (i * 3) % snap.gridRows;
            snap.comboToastCols[i] = (i * 5) % snap.gridCols;
            snap.comboToastProgress[i] = 0.2 + i * 0.12;
            snap.comboToastPoints[i] = 30 + i * 10;
        }
        snap.comboToastCount = 4;
        // Lv4 Fever 盘缘 + 心流胶囊
        snap.flowComboTier = 4;
        snap.flowComboMultiplier = 5;
        snap.flowComboWindowRatio = 1;
        snap.flowComboStreak = 20;
        snap.phaseElapsed = 0.35;
        // 4 槽飞钟
        for (let i = 0; i < 4; i++) {
            snap.timeFlySeconds[i] = 3 + i;
            snap.timeFlyReason[i] = i % 2;
            snap.timeFlyRows[i] = (i * 4) % snap.gridRows;
            snap.timeFlyCols[i] = (i * 6) % snap.gridCols;
            snap.timeFlyProgress[i] = 0.25 + i * 0.12;
        }
        snap.timeFlyCount = 4;
        // 计时胶囊弹跳中点
        snap.timerBounceProgress = 0.5;
        // 托盘抽屉展开中点（≥2 解锁行盘面才可激活；1 行档保持中性）
        const unlockedRows = Math.ceil(snap.traySlots.length / 12);
        if (unlockedRows > 1) {
            snap.trayExpandFromRows = unlockedRows - 1;
            snap.trayExpandProgress = 0.5;
        } else {
            snap.trayExpandFromRows = 0;
            snap.trayExpandProgress = 0;
        }
        // 取消选中缓落（取首个已填充格；无则退化 0,0）
        let dr = 0;
        let dc = 0;
        outer: for (let r = 0; r < snap.gridRows; r++) {
            for (let c = 0; c < snap.gridCols; c++) {
                const cell = cells[r * snap.gridCols + c];
                if (cell && cell.state === 'filled') {
                    dr = r;
                    dc = c;
                    break outer;
                }
            }
        }
        snap.deselectDropKind = 1;
        snap.deselectDropRow = dr;
        snap.deselectDropCol = dc;
        snap.deselectDropSlot = -1;
        snap.deselectDropLift = 0.5;
        // 进关亚麻卷帘中点
        snap.curtainProgress = 0.5;
        snap.reduceMotion = false;
    }
}

/** 逻辑层夹具：真 `FeedbackFx` 推池（C2 通道），其余通道 = 常规步进。 */
function logicStep(services, game, ch) {
    if (ch === 'C2a' || ch === 'C2b' || ch === 'C3' || ch === 'C4') {
        const fx = game._fx;
        const snap = game.snapshot;
        const trayN = snap.traySlots.length;
        // `[T-Fix-01.3]` 按池空槽**补齐满载**（旧版每帧至多补 1 颗即 `break` + 空 `tick(…, 0)`）。
        for (let guard = 0; guard < FLIGHT_POOL_MAX * 2 && snap.flightCount < FLIGHT_POOL_MAX; guard++) {
            const p = snap.flightCount + guard;
            const g = (p * 13) % snap.gridRows;
            const c2 = (p * 17) % snap.gridCols;
            const color = 1 + (p % 6);
            const mode = ch === 'C2a' ? 'r' : ch === 'C2b' ? (p % 2 === 0 ? 't' : 'b') : ['r', 't', 'b'][p % 3];
            const ok = mode === 'r'
                ? fx.pushBoardToTray(g, c2, p % trayN, color, p, 32)
                : mode === 't'
                    ? fx.pushTrayToBoard(p % trayN, g, c2, color, p, 32)
                    : fx.pushBoardToBoard(g, c2, (p * 7) % snap.gridRows, (p * 3) % snap.gridCols, color, p, 32);
            if (!ok) break;
        }
    }
    tick(services, game, 1);
}

// ── 采样 ────────────────────────────────────────────────────────────────────
/**
 * GC churn 探针：年轻代分配不体现在 gc 前后的 retained 堆（会被 scavenge 回收），
 * 但会推高 scavenge 次数与耗时 ⇒ 用 `PerformanceObserver('gc')` 数被测帧窗口内的
 * GC 事件（`spec.md §3.2` 第 2 层「视图层每帧分配可量化下降」的机械证据，守 K-051）。
 */
async function measureGc(fn) {
    let count = 0;
    let totalMs = 0;
    const obs = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) { count++; totalMs += e.duration; }
    });
    obs.observe({ entryTypes: ['gc'] });
    const out = fn();
    // GC 条目经异步回调投递 ⇒ 留一个宏任务 tick 让待处理条目 flush，再断流。
    await new Promise((r) => setTimeout(r, 0));
    obs.disconnect();
    return { gcCount: count, gcMs: totalMs, ...out };
}
function stats(ms) {
    const s = [...ms].sort((a, b) => a - b);
    const mean = s.reduce((x, y) => x + y, 0) / s.length;
    return { p50: s[Math.floor(s.length * 0.5)], p95: s[Math.floor(s.length * 0.95)], mean };
}
function cmdBreakdown(commands) {
    let blit = 0, rect = 0, circle = 0, dimmed = 0;
    for (const c of commands) {
        if (c.kind === 'blit') { blit++; if ('alpha' in c) dimmed++; }
        else if (c.kind === 'rect') rect++;
        else if (c.kind === 'circle') circle++;
    }
    return { total: commands.length, blit, rect, circle, dimmedBlit: dimmed };
}

function benchView(board, ch) {
    const { game, services } = makeGame(board);
    const snap = game.snapshot;
    injectChannel(snap, ch, board);
    setBeadTintRuntime(createWhitelistBeadTintRuntime((id) => id));
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    const draw = () => { builder.begin(); drawPlayPage(builder, snap, DEFAULT_PALETTE, DEMO_BEAD_INKS, true); return builder.end(); };
    for (let i = 0; i < WARMUP; i++) draw();
    return measureGc(() => {
        global.gc();
        const h0 = process.memoryUsage().heapUsed;
        const ms = [];
        let last;
        for (let i = 0; i < FRAMES; i++) {
            const t0 = performance.now();
            last = draw();
            ms.push(performance.now() - t0);
        }
        global.gc();
        return { ms, heap: (process.memoryUsage().heapUsed - h0) / FRAMES, cmds: cmdBreakdown(last.commands) };
    }).then((r) => {
        setBeadTintRuntime(undefined);
        return { ...stats(r.ms), heap: r.heap, cmds: r.cmds, gcCount: r.gcCount, gcMs: r.gcMs };
    });
}

function benchLogic(board, ch) {
    const { game, services } = makeGame(board);
    for (let i = 0; i < WARMUP; i++) logicStep(services, game, ch);
    return measureGc(() => {
        global.gc();
        const h0 = process.memoryUsage().heapUsed;
        const ms = [];
        for (let i = 0; i < FRAMES; i++) {
            const t0 = performance.now();
            logicStep(services, game, ch);
            ms.push(performance.now() - t0);
        }
        global.gc();
        return { ms, heap: (process.memoryUsage().heapUsed - h0) / FRAMES };
    }).then((r) => ({ ...stats(r.ms), heap: r.heap, gcCount: r.gcCount, gcMs: r.gcMs }));
}

// ── 主流程 ──────────────────────────────────────────────────────────────────
if (typeof global.gc !== 'function') {
    console.error('⛔ 需要 --expose-gc（pnpm run bench:beads:ux03 已带）');
    process.exit(1);
}
const env = {
    node: process.version,
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model ?? 'unknown',
    commit: (() => { try { return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(); } catch { return 'unknown'; } })(),
    warmup: WARMUP, frames: FRAMES, step: '1/60',
};
const rows = [];
for (const board of BOARDS) {
    for (const ch of CHANNELS) {
        const view = await benchView(board, ch);
        const logic = await benchLogic(board, ch);
        rows.push({ board: board.id, ch, view, logic });
        process.stderr.write(`· ${board.id}/${ch} view p50=${view.p50.toFixed(3)}ms gc=${view.gcCount} logic p50=${logic.p50.toFixed(3)}ms\n`);
    }
}
if (AS_JSON) {
    console.log(JSON.stringify({ env, rows }, null, 2));
} else {
    console.log(`\n环境：node ${env.node} ｜ ${env.platform} ｜ ${env.cpu} ｜ commit ${env.commit} ｜ warmup=${WARMUP} frames=${FRAMES}\n`);
    console.log('| 盘面 | 通道 | 视图 p50/p95/mean ms | 视图 GC 次/耗时ms | 视图堆 B/帧 | 命令 total/blit/rect/circle/dimmed | 逻辑 p50/p95/mean ms | 逻辑 GC 次/耗时ms | 逻辑堆 B/帧 |');
    console.log('|---|---|---|---|---|---|---|---|---|');
    for (const r of rows) {
        const f = (x) => `${x.p50.toFixed(3)}/${x.p95.toFixed(3)}/${x.mean.toFixed(3)}`;
        const c = r.view.cmds;
        console.log(`| ${r.board} | ${r.ch} | ${f(r.view)} | ${r.view.gcCount}/${r.view.gcMs.toFixed(1)} | ${r.view.heap.toFixed(1)} | ${c.total}/${c.blit}/${c.rect}/${c.circle}/${c.dimmedBlit} | ${f(r.logic)} | ${r.logic.gcCount}/${r.logic.gcMs.toFixed(1)} | ${r.logic.heap.toFixed(1)} |`);
    }
}
