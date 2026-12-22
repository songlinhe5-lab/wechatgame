#!/usr/bin/env node
/**
 * bench-beads-phase0.mjs — WXG-T-1368 Phase 0 真关 `[N]` Node 细分性能基线采样。
 *
 * 矩阵：真关 `L00016`（32×32）与 `L00029`（48×48）× 三段：
 *   1. 稳态等待帧：`game.update(1/60)` 与 `game.snapshot`（含 `projectSnapshot`）；
 *   2. 相机导航帧：缩放 / 平移触发 `refreshNavigation`（直测）与快照投影；
 *   3. 高频操作序列：`createRng(seed)` 驱动「选中/取回 → 托盘选中 → 落子 → 道具触发」。
 * 口径：全部为 `[N]` Node 端读数；`[R]` 真机 / 微信开发者工具读数留白（未采集）。
 * ⛔ 无 `Math.random()`（L4）；只读采样，不写任何文件。
 *
 * 用法：
 *   node --expose-gc --experimental-transform-types \
 *        --import=./tools/scripts/lib/ts-js-resolve.mjs \
 *        tools/scripts/bench-beads-phase0.mjs [--warmup=20] [--frames=120] [--json]
 */
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    Viewport,
    createRng,
} from '../../packages/framework/src/index.js';
import { NodePlatform } from '../../packages/framework/src/platform/node.js';
import { BeadsGame } from '../../games/beads/src/game/beads-game.js';
import { LEVELS } from '../../games/beads/src/config/levels.js';
import { DESIGN_H, DESIGN_W } from '../../games/beads/src/config/tuning.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const arg = (key, fallback) => {
    const hit = process.argv.find((a) => a.startsWith(`--${key}=`));
    if (!hit) return fallback;
    const n = Number(hit.split('=')[1]);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};
const AS_JSON = process.argv.includes('--json');
const WARMUP = arg('warmup', 20);
const FRAMES = arg('frames', 120);
const STEP = 1 / 60;
const CALIBER = '[N] Node 端实测（不含 Canvas 绘制）';
const REAL_DEVICE = '[R] 真机 / 微信开发者工具读数留白（未采集）';

const BOARDS = [
    { id: 'L00016', label: 'L00016 32×32（真关）' },
    { id: 'L00029', label: 'L00029 48×48（真关）' },
];
for (const board of BOARDS) {
    board.levelIdx = LEVELS.findIndex((level) => level.uid === board.id);
    if (board.levelIdx < 0) throw new Error(`未找到真关 ${board.id}`);
}

const round3 = (n) => Number(n.toFixed(3));
function summarize(samples) {
    if (samples.length === 0) return { p50: 0, p95: 0, max: 0, mean: 0 };
    const sorted = [...samples].sort((a, b) => a - b);
    const at = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    const mean = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
    return {
        p50: round3(at(0.5)),
        p95: round3(at(0.95)),
        max: round3(sorted[sorted.length - 1]),
        mean: round3(mean),
    };
}

let sink = 0;

function makeGame(board, seed) {
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const services = {
        events: new EventBus(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage: platform.createStorage(),
        rng: createRng(seed),
        viewport: new Viewport(DESIGN_W, DESIGN_H),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const game = new BeadsGame({ saveKey: `wxgame.beads.phase0.${board.id}.${seed}` });
    game.init(services);
    game.goToLevel(board.levelIdx);
    tick(services, game, 1);
    return { game, services };
}

function tickFrame(services, game) {
    services.input.beginFrame();
    game.update(STEP);
    services.input.endFrame(STEP);
}

function tick(services, game, frames) {
    for (let i = 0; i < frames; i++) tickFrame(services, game);
}

/** ① 稳态等待帧：分别记录 update / snapshot / 整帧。 */
function measureIdle(board) {
    const { game, services } = makeGame(board, 'phase0-idle');
    for (let i = 0; i < WARMUP; i++) {
        tickFrame(services, game);
        sink += game.snapshot.gridLeft;
    }
    global.gc();
    const heapStart = process.memoryUsage().heapUsed;
    const updateMs = [];
    const snapshotMs = [];
    const frameMs = [];
    for (let i = 0; i < FRAMES; i++) {
        const t0 = performance.now();
        services.input.beginFrame();
        const tu = performance.now();
        game.update(STEP);
        const tu2 = performance.now();
        services.input.endFrame(STEP);
        const ts = performance.now();
        const snap = game.snapshot;
        const ts2 = performance.now();
        updateMs.push(tu2 - tu);
        snapshotMs.push(ts2 - ts);
        frameMs.push(ts2 - t0);
        sink += snap.gridLeft + snap.gridTop;
    }
    global.gc();
    const heapEnd = process.memoryUsage().heapUsed;
    return {
        frames: FRAMES,
        update: summarize(updateMs),
        snapshot: summarize(snapshotMs),
        frame: summarize(frameMs),
        heapBytesPerFrame: round3((heapEnd - heapStart) / FRAMES),
    };
}

/** ② 相机导航帧：缩放 / 平移触发 refreshNavigation 与快照投影。 */
function measureCameraNav(board) {
    const { game, services } = makeGame(board, 'phase0-nav');
    const camera = game._board;
    const rng = createRng(`phase0-nav-${board.id}`);
    camera.setZoom(1.7);
    for (let i = 0; i < WARMUP; i++) {
        if (i % 7 === 0) camera.focusCell(Math.floor(rng.next() * game.snapshot.gridRows), Math.floor(rng.next() * game.snapshot.gridCols));
        tickFrame(services, game);
        sink += game.snapshot.offscreenArrowAngle;
    }
    global.gc();
    const heapStart = process.memoryUsage().heapUsed;
    const updateMs = [];
    const refreshMs = [];
    const snapshotMs = [];
    const frameMs = [];
    for (let i = 0; i < FRAMES; i++) {
        const t0 = performance.now();
        const snap = game.snapshot;
        if (i % 12 === 0) camera.setZoom(1.25 + (i % 5) * 0.15);
        if (i % 7 === 0) {
            camera.focusCell(
                Math.floor(rng.next() * snap.gridRows),
                Math.floor(rng.next() * snap.gridCols),
            );
        }
        services.input.beginFrame();
        const tu = performance.now();
        game.update(STEP);
        const tu2 = performance.now();
        services.input.endFrame(STEP);
        const tr = performance.now();
        camera.refreshNavigation();
        const tr2 = performance.now();
        const ts = performance.now();
        const projected = game.snapshot;
        const ts2 = performance.now();
        updateMs.push(tu2 - tu);
        refreshMs.push(tr2 - tr);
        snapshotMs.push(ts2 - ts);
        frameMs.push(ts2 - t0);
        sink += projected.gridLeft + projected.offscreenArrowAngle;
    }
    global.gc();
    const heapEnd = process.memoryUsage().heapUsed;
    return {
        frames: FRAMES,
        update: summarize(updateMs),
        refreshNavigation: summarize(refreshMs),
        snapshot: summarize(snapshotMs),
        frame: summarize(frameMs),
        heapBytesPerFrame: round3((heapEnd - heapStart) / FRAMES),
    };
}

/** ③ 高频操作序列：rng 驱动 选中/取回 → 托盘选中 → 落子 → 道具触发。 */
function measureHighFreqOps(board) {
    const { game, services } = makeGame(board, 'phase0-ops');
    const rng = createRng(`phase0-ops-${board.id}`);
    const POWERUPS = ['windowRestore', 'randomRestore'];
    const attempts = { selectBoard: 0, retrieve: 0, selectTray: 0, place: 0, powerup: 0, locateHint: 0 };
    const ok = { selectBoard: 0, retrieve: 0, selectTray: 0, place: 0, powerup: 0, locateHint: 0 };

    const countFree = (snap) => {
        let n = 0;
        for (let i = 0; i < snap.traySlots.length; i++) {
            if (snap.traySlots[i] && snap.traySlots[i].state === 'free') n += 1;
        }
        return n;
    };

    const stepOps = () => {
        const snap = game.snapshot;
        const mode = stepOps.i % 4;
        if (mode === 0) {
            const free = countFree(snap);
            if (free > 0) {
                const emptyColors = new Set();
                for (let i = 0; i < snap.cells.length; i++) {
                    const cell = snap.cells[i];
                    if (cell && cell.state === 'empty') emptyColors.add(cell.colorIdx);
                }
                const trayColors = new Set();
                for (let i = 0; i < snap.traySlots.length; i++) {
                    const slot = snap.traySlots[i];
                    if (slot && slot.state !== 'free' && slot.colorIdx > 0) trayColors.add(slot.colorIdx);
                }
                const misplaced = [];
                for (let i = 0; i < snap.cells.length; i++) {
                    const cell = snap.cells[i];
                    if (cell && cell.state === 'filled' && cell.beadColorIdx !== cell.colorIdx) {
                        misplaced.push(i);
                    }
                }
                const start = Math.floor(rng.next() * Math.max(misplaced.length, 1));
                let best = null;
                const probes = Math.min(6, misplaced.length);
                for (let k = 0; k < probes; k++) {
                    const idx = misplaced[(start + k) % misplaced.length];
                    const row = Math.floor(idx / snap.gridCols);
                    const col = idx % snap.gridCols;
                    attempts.selectBoard += 1;
                    if (!game.selectBoardBead(row, col)) continue;
                    ok.selectBoard += 1;
                    const orderLen = game._boardSelected?.order?.length ?? 0;
                    const beadColor = game._boardSelected?.color ?? 0;
                    const underColor = snap.cells[idx]?.colorIdx ?? 0;
                    if (orderLen <= 0 || beadColor <= 0) continue;
                    // 取回后立即可落（珠色已有同色空格）> 新空格底色可接托盘现有珠 > 首次建容量（留余槽）。
                    let score = 0;
                    if (emptyColors.has(beadColor)) score = 3;
                    else if (trayColors.has(underColor)) score = 2;
                    else if (trayColors.size === 0 && orderLen < free) score = 1;
                    if (score <= 0) continue;
                    if (!best || score > best.score || (score === best.score && orderLen < best.orderLen)) {
                        best = { row, col, score, orderLen };
                    }
                }
                if (best) {
                    if (game._boardSelected === null || game._boardSelected.row !== best.row || game._boardSelected.col !== best.col) {
                        attempts.selectBoard += 1;
                        if (game.selectBoardBead(best.row, best.col)) ok.selectBoard += 1;
                    }
                    attempts.retrieve += 1;
                    if (game.retrieveSelectedGroup()) ok.retrieve += 1;
                }
            }
        } else if (mode === 1) {
            const start = Math.floor(rng.next() * snap.traySlots.length);
            let slot = -1;
            for (let k = 0; k < snap.traySlots.length; k++) {
                const idx = (start + k) % snap.traySlots.length;
                if (snap.traySlots[idx] && snap.traySlots[idx].state === 'holding') { slot = idx; break; }
            }
            if (slot >= 0) {
                attempts.selectTray += 1;
                if (game.selectTraySlot(slot)) ok.selectTray += 1;
            }
        } else if (mode === 2) {
            const start = Math.floor(rng.next() * snap.traySlots.length);
            let chosenSlot = -1;
            let target = null;
            for (let k = 0; k < snap.traySlots.length && !target; k++) {
                const idx = (start + k) % snap.traySlots.length;
                const slot = snap.traySlots[idx];
                if (!slot || (slot.state !== 'holding' && slot.state !== 'selected')) continue;
                const color = slot.colorIdx;
                if (!(color > 0)) continue;
                const cStart = Math.floor(rng.next() * snap.cells.length);
                for (let j = 0; j < snap.cells.length; j++) {
                    const cellIdx = (cStart + j) % snap.cells.length;
                    const cell = snap.cells[cellIdx];
                    if (cell && cell.state === 'empty' && cell.colorIdx === color) {
                        chosenSlot = idx;
                        target = { row: Math.floor(cellIdx / snap.gridCols), col: cellIdx % snap.gridCols };
                        break;
                    }
                }
            }
            if (target && chosenSlot >= 0) {
                if (snap.traySlots[chosenSlot].state !== 'selected') {
                    attempts.selectTray += 1;
                    if (game.selectTraySlot(chosenSlot)) ok.selectTray += 1;
                }
                attempts.place += 1;
                if (game.tapGridCell(target.row, target.col)) ok.place += 1;
            } else {
                const start = Math.floor(rng.next() * snap.cells.length);
                for (let k = 0; k < snap.cells.length; k++) {
                    const idx = (start + k) % snap.cells.length;
                    const cell = snap.cells[idx];
                    if (cell && cell.state === 'empty') {
                        attempts.place += 1;
                        if (game.tapGridCell(Math.floor(idx / snap.gridCols), idx % snap.gridCols)) ok.place += 1;
                        break;
                    }
                }
            }
        } else {
            const type = POWERUPS[rng.next() < 0.5 ? 0 : 1];
            if (snap.powerupFreeUses[type] > 0) {
                attempts.powerup += 1;
                if (game.usePowerup(type)) ok.powerup += 1;
            } else {
                attempts.locateHint += 1;
                if (game.triggerLocateHint()) ok.locateHint += 1;
            }
        }
        stepOps.i += 1;
    };
    stepOps.i = 0;

    for (let i = 0; i < WARMUP; i++) {
        stepOps();
        tickFrame(services, game);
        sink += game.snapshot.gridLeft;
    }
    global.gc();
    const heapStart = process.memoryUsage().heapUsed;
    const frameMs = [];
    let maxOpMs = 0;
    for (let i = 0; i < FRAMES; i++) {
        const t0 = performance.now();
        const before = performance.now();
        stepOps();
        maxOpMs = Math.max(maxOpMs, performance.now() - before);
        services.input.beginFrame();
        game.update(STEP);
        services.input.endFrame(STEP);
        sink += game.snapshot.gridLeft;
        frameMs.push(performance.now() - t0);
    }
    global.gc();
    const heapEnd = process.memoryUsage().heapUsed;
    return {
        frames: FRAMES,
        rngSeed: `phase0-ops-${board.id}`,
        frame: summarize(frameMs),
        maxOpMs: round3(maxOpMs),
        heapBytesPerFrame: round3((heapEnd - heapStart) / FRAMES),
        attempts,
        ok,
    };
}

function gitCommit() {
    try {
        return execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: ROOT,
            encoding: 'utf8',
            maxBuffer: 16 * 1024 * 1024,
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return 'unknown';
    }
}

if (typeof global.gc !== 'function') {
    console.error('⛔ 需要 --expose-gc（按文件头命令行运行）');
    process.exit(1);
}

const env = {
    node: process.version,
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model ?? 'unknown',
    commit: gitCommit(),
    warmup: WARMUP,
    frames: FRAMES,
    step: '1/60',
};
const rows = [];
for (const board of BOARDS) {
    const idle = measureIdle(board);
    process.stderr.write(`· [N] ${board.id} idle frame p50=${idle.frame.p50}ms snapshot p50=${idle.snapshot.p50}ms\n`);
    const cameraNav = measureCameraNav(board);
    process.stderr.write(`· [N] ${board.id} nav refreshNavigation p50=${cameraNav.refreshNavigation.p50}ms frame p50=${cameraNav.frame.p50}ms\n`);
    const highFreqOps = measureHighFreqOps(board);
    process.stderr.write(`· [N] ${board.id} ops frame p50=${highFreqOps.frame.p50}ms p95=${highFreqOps.frame.p95}ms max=${highFreqOps.frame.max}ms\n`);
    rows.push({ board: board.id, label: board.label, caliber: CALIBER, idle, cameraNav, highFreqOps });
}
const report = { caliber: CALIBER, realDevice: REAL_DEVICE, env, rows };
if (AS_JSON) {
    console.log(JSON.stringify(report, null, 2));
} else {
    console.log(`${CALIBER} ｜ ${REAL_DEVICE}`);
    console.log(`环境：node ${env.node} ｜ ${env.platform} ｜ ${env.cpu} ｜ commit ${env.commit} ｜ warmup=${WARMUP} frames=${FRAMES} step=${env.step}`);
    console.log('');
    for (const row of rows) {
        const f = (s) => `${s.p50}/${s.p95}/${s.max} ms (mean ${s.mean})`;
        console.log(`## ${row.label}  [N]`);
        console.log(`- 稳态等待帧：update ${f(row.idle.update)}；snapshot ${f(row.idle.snapshot)}；整帧 ${f(row.idle.frame)}；heap ${row.idle.heapBytesPerFrame} B/帧`);
        console.log(`- 相机导航帧：refreshNavigation ${f(row.cameraNav.refreshNavigation)}；update ${f(row.cameraNav.update)}；snapshot ${f(row.cameraNav.snapshot)}；整帧 ${f(row.cameraNav.frame)}；heap ${row.cameraNav.heapBytesPerFrame} B/帧`);
        console.log(`- 高频操作序列：frame ${f(row.highFreqOps.frame)}；maxOp ${row.highFreqOps.maxOpMs} ms；heap ${row.highFreqOps.heapBytesPerFrame} B/帧；attempts=${JSON.stringify(row.highFreqOps.attempts)}；ok=${JSON.stringify(row.highFreqOps.ok)}`);
    }
    console.log('');
    console.log(`${CALIBER} ｜ ${REAL_DEVICE}`);
}
