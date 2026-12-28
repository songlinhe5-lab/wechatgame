/**
 * WXG-T-211-S5 · EP11-S5 判据落地（换肤路径 + 菜单设置钮族 + 存档两字段 + 设置态遮罩分列）
 * ─────────────────────────────────────────────────────────────────────────────
 * 验收真源（断言只准引用下列条目，⛔ 不自造判据）：
 *  - `design/gdd/pause-settings.md` v1.8 §2.2（暂停面板三钮、设置全部归菜单）+ §8-**14**（逐档循环 · 恰写档 1 次 · 不切相位 · 不推计时）
 *    §8-**15**（连点幂等 · 末值一条 · 无历史栈）、§8-**16**（双轴正交 · 零棋局状态写入）、
 *    §8-**17**（下一帧生效 · 恰一帧 · B0 逐字段不变 · 零新增毫秒值）、§8-**19**（循环长度 = 运行时注册数）
 *  - `design/gdd/save-progress.md` v1.1 §8-**11**（两字段入档 · 即写 · 只存末值 · 不新增事件名）、
 *    §8-**12**（四构造非法值 ⇒ 逐字段降级）、§8-**13**（旧档不丢档 · 运行时腿）
 *  - `production/qa/beads/test-cases.md` §K.1 TC-STY-01~06 / §K.1a 阳性对照 / §K.3 TC-SAVE-11~13
 *  - `ux-spec` §3.3 生效与存档口径、§4「设置 overlay」行
 *
 * 纪律：
 *  - **K-035**：设置动作走唯一受理点 `applySettingsAction`（v1.8 起暂停面板零设置钮；
 *    菜单 `settings` overlay 的点击腿另见本文件末尾 menu suite）。
 *  - **K-060**：缺位型断言（不响应 / 无写入）同夹具内必配**阳性对照腿**；差值型断言写**不等式与整除性**，
 *    ⛔ 不写存在性糊弄。
 *  - **K-051**：帧差分数字全部**当场实测**，⛔ 不引 §11.2 纸面值。
 *  - **U16 = 甲**：循环长度与档数一律取运行时 `registeredStyleIds()`，⛔ 测试内禁写死款数。
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    AudioScheduler,
    EventBus,
    InputManager,
    NullAssetProvider,
    NullAudioBackend,
    RenderModelBuilder,
    Viewport,
    createRng,
    polygonVertices,
    type DrawCommand,
    type EventMap,
    type GameServices,
    type Storage,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { WebPlatform } from '../../../packages/framework/src/platform/web.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import {
    BEAD_SIZE_LABELS,
    beadStyleLabel,
    DESIGN_H, DESIGN_W, GEAR_HIT_SIZE, HUD_BAND, POWERUP_BAND, TRAY_BAND, PUZZLE_BAND,
    PANEL_SCRIM_ALPHA, PANEL_SCRIM_RGB, SETTINGS_SCRIM_ALPHA,
    TILE_BLEED,
    TRAY_DOT_RADIUS_PX,
    gridLayoutFor,
} from '../src/config/tuning.js';
import { PLAY_PLAN_D_TOKENS } from '../src/config/wood-palette.js';
import {
    pausePanelLayout,
    type PausePanelAction,
} from '../src/systems/pause-panel.js';
import { DEFAULT_PALETTE, DEMO_BEAD_INKS } from '../src/view/palette.js';
import { buildBeadsFrame } from '../src/view/view-model.js';
import { registeredStyleIds } from '../src/view/bead-styles/registry.js';
import { tintMaskId } from '../src/view/bead-tint-mask.js';
import { metaLayout, type MetaAction } from '../src/view/meta-view.js';
import {
    settingsContentButtons,
    settingsContentViewport,
    settingsScrollMax,
} from '../src/view/settings-content.js';
import {
    SAVE_VERSION,
    defaultBeadsSave,
    normalizeBeadsSave,
    normalizeSettings,
} from '../src/game/save-schema.js';
import { createBeadsHarness, placeColor, simpleTestLevel, starsLedger, type Harness } from './helpers.js';
// ADR-0034 DEC-2/DEC-3：存档夹具的身份轴与运行期 `_levelKeys` 取**同一构造式**
// （⛔ 硬写 `L00001` 这类本版快照 = K-152；⛔ 让 `levelCount` 与身份轴脱钩 = 造出对不上号的假轴）。
import { LEVELS, levelIdentityKeys } from '../src/config/levels.js';
import type { BeadsGame } from '../src/game/beads-game.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SRC = (p: string): string => readFileSync(resolve(REPO, 'games/beads/src', p), 'utf8');

/** 默认档 / 第二档：只取「注册序的第 0 / 第 1 项」，⛔ 不写死 id（U16 = 甲）。 */
const IDS = registeredStyleIds();
const FIRST = IDS[0];
const SECOND = IDS[1];

// ─────────────────────────────────────────────────────────────────── utilities

interface WriteLog {
    key: string;
    kind: 'set' | 'remove';
}

/** 计数 storage（与 `in-level-snapshot.test.ts` 同族手法）⇒「即写 / 恰一次 / 零写入」可机检。 */
function spyStorage(inner: Storage): { storage: Storage; log: WriteLog[] } {
    const log: WriteLog[] = [];
    const storage: Storage = {
        get: (k: string) => inner.get(k),
        set: (k: string, v: string) => {
            log.push({ key: k, kind: 'set' });
            inner.set(k, v);
        },
        remove: (k: string) => {
            log.push({ key: k, kind: 'remove' });
            inner.remove(k);
        },
        keys: () => inner.keys(),
        clear: () => inner.clear(),
    };
    return { storage, log };
}

function newStorage(): Storage {
    return new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 }).createStorage();
}

const SAVE_KEY = 'wxgame.beads.test.s211-s5';

/** 13×N 夹具：`rows` 行全可填 ⇒ 已填格数可控（TC-STY-04 的 Δ 线性性需要两个不同计数）。 */
function levelOf(rows: number): ReturnType<typeof simpleTestLevel> {
    return simpleTestLevel({
        cols: 13,
        rows,
        pattern: Array.from({ length: rows }, () => '1231231231231'),
    });
}

function boot(storage: Storage, rows = 5): Harness {
    return createBeadsHarness({ noAssemble: true, levels: [levelOf(rows)], saveKey: SAVE_KEY, storage });
}

/** 行优先填满 `count` 个可填格（走公开 `placeColor`），返回实际已填数。 */
function fillRow(game: BeadsGame, count: number): number {
    let placed = 0;
    outer: for (let row = 0; row < game.grid.rows; row++) {
        for (let col = 0; col < game.grid.cols; col++) {
            if (!game.grid.isFillable(row, col)) continue;
            if (placed >= count) break outer;
            if (placeColor(game, game.grid.requiredColor(row, col), row, col)) placed++;
        }
    }
    return placed;
}

function boardFilled(game: BeadsGame): number {
    // 已填口径 = 快照格上挂着珠色（`beadColorIdx` 0 = 空）⇒ 不依赖 grid 内部方法。
    return game.snapshot.cells.filter((c) => c.beadColorIdx !== 0).length;
}

function fillableCells(game: BeadsGame): number {
    let n = 0;
    for (let row = 0; row < game.grid.rows; row++) {
        for (let col = 0; col < game.grid.cols; col++) if (game.grid.isFillable(row, col)) n++;
    }
    return n;
}

/**
 * 阳性对照用：可填格数必须 > 0（否则「盘上有珠」不成立，Δ 断言会退成空断言）。
 * 本文件只读它的非零性，枚数口径另走 `rows × cols`（B0 满铺）与 `beadsDrawn`。
 */
function expectFillable(game: BeadsGame): void {
    expect(fillableCells(game)).toBeGreaterThan(0);
}

/**
 * 暂停面板钮心坐标。v1.8（WXG-T-934）起面板只剩 `resume` / `restart` / `go-menu`
 * 三枚；设置动作⛔ 不再经此，统一走 `game.applySettingsAction`（菜单 overlay 同入口）。
 */
function buttonPoint(id: PausePanelAction, mode: 'normal' | 'sprint' = 'normal'): { x: number; y: number } {
    const button = pausePanelLayout(mode).buttons.find((b) => b.id === id);
    if (!button) throw new Error(`panel: no button "${id}" in ${mode} layout`);
    return { x: (button.rect.xMin + button.rect.xMax) / 2, y: (button.rect.yMin + button.rect.yMax) / 2 };
}

/** 进 PLAYING 稳定帧（`noAssemble` ⇒ 供料关停、托盘恒空，帧比较不会被供珠污染）。 */
function ensurePlaying(harness: Harness): BeadsGame {
    harness.advance(1);
    expect(harness.game.phase).toBe('playing');
    return harness.game;
}

/** 进 PAUSED（S9 §2.1 唯一入口 = 齿轮），并把面板动画推到静息，使帧比较不被入场补间污染。 */
function enterPaused(harness: Harness): BeadsGame {
    const game = ensurePlaying(harness);
    const p = { x: GEAR_HIT_SIZE / 2, y: (HUD_BAND.yMin + HUD_BAND.yMax) / 2 };
    expect(game.tapDesign(p.x, p.y)).toBe(true);
    harness.advance(1); // 面板入 200ms 后静息（§8-10 引用值，本批零改动）
    expect(game.phase).toBe('paused');
    return game;
}

/** 先造盘面（PLAYING 期落子），再进 PAUSED ⇒ 顺序不可颠倒（PAUSED 不落子）。 */
function pauseAfterFill(harness: Harness, fill: number): BeadsGame {
    const game = ensurePlaying(harness);
    expectFillable(game);
    expect(fillRow(game, fill)).toBe(fill);
    return enterPaused(harness);
}

function serialize(model: ReturnType<RenderModelBuilder['end']>): string[] {
    return model.commands.map((c: DrawCommand) =>
        c.kind === 'polygon'
            ? JSON.stringify({ ...c, points: Array.from(polygonVertices(model, c)) })
            : JSON.stringify(c),
    );
}

/** 整帧命令流（真渲染链：`buildBeadsFrame` 读 snapshot ⇒ 与生产逐字同路）。 */
function frame(harness: Harness): string[] {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return serialize(builder.end());
}

function kindCount(flow: readonly string[]): Record<string, number> {
    const kinds: Record<string, number> = {};
    for (const line of flow) {
        const kind = (JSON.parse(line) as { kind: string }).kind;
        kinds[kind] = (kinds[kind] ?? 0) + 1;
    }
    return kinds;
}

/**
 * B0 目标色底图（`drawTargetTile` 的唯一产出）—— 过滤式沿用 `view-model.test.ts::tileRects`
 * （边长 = 本盘实际格距 `snap.gridPitch`）。⛔ 不得只按 `kind === 'rect'` 筛：风格层集也发 `rect`。
 */
function b0Tiles(harness: Harness): DrawCommand[] {
    const pitch = harness.game.snapshot.gridPitch;
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    buildBeadsFrame(builder, harness.game.snapshot, DEFAULT_PALETTE, DEMO_BEAD_INKS);
    return builder
        .end()
        .commands.filter((c) => c.kind === 'rect' && (c as { w: number }).w === pitch + 2 * TILE_BLEED);
}

function readSave(storage: Storage): Record<string, unknown> {
    const raw = storage.get(SAVE_KEY);
    expect(typeof raw).toBe('string');
    return JSON.parse(raw as string) as Record<string, unknown>;
}

function settingsOf(storage: Storage): Record<string, unknown> {
    return readSave(storage)['settings'] as Record<string, unknown>;
}

/** 归一化器对「存量档」的读入结果（含 BOOT 不报错面）。 */
const AXIS = levelIdentityKeys(LEVELS);
/** 取轴的前 `count` 槽（本文件存在「1 关 harness」夹具 ⇒ 需要短轴；⛔ 自造 token）。 */
const axisOf = (count: number): readonly string[] => AXIS.slice(0, Math.max(1, Math.min(count, AXIS.length)));
function normalizeDoc(
    doc: unknown,
    levelCount = AXIS.length,
): { save: ReturnType<typeof normalizeBeadsSave>['save']; changed: boolean; staleKeys: readonly string[]; maxUnlockedIndex: number; lastPlayedIndex: number } {
    const keys = axisOf(levelCount);
    const r = normalizeBeadsSave(doc, keys.length, keys);
    return { save: r.save, changed: r.changed, staleKeys: r.staleKeys, maxUnlockedIndex: r.maxUnlockedIndex, lastPlayedIndex: r.lastPlayedIndex };
}

// ───────────────────────────────────────────── TC-STY-01 · S9 §8-14（循环 + 即写 + 不切相位）

describe('TC-STY-01 · §8-14 设置「珠子风格」钮：逐档循环 · 恰写档 · 不切相位 · 不推计时', () => {
    it('每次点按恰切到注册序下一档（到末档回第一档），循环序 = 运行时注册序', () => {
        const { storage, log } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        expect(game.beadStyle).toBe(FIRST);

        // ⛔ 不写死档数：期望序 = 注册序左旋一格，长度取运行时注册数（U16 = 甲）。
        for (let step = 1; step <= IDS.length; step++) {
            const before = log.length;
            game.applySettingsAction('cycle-bead-style');

            expect(game.beadStyle).toBe(IDS[step % IDS.length]);
            // §8-14「恰写 `settings.beadStyle` 1 次」= 一次点按 ⇒ 恰一次落盘（与四开关同判例）。
            expect(log.length - before).toBe(1);
            expect(settingsOf(storage)['beadStyle']).toBe(IDS[step % IDS.length]);
        }
        // 走完一整圈回到起始档 ⇒ 循环闭合（非"停在末档"）。
        expect(game.beadStyle).toBe(FIRST);
    });

    it('不切相位（PAUSED 保持、不发 game:resumed）· 不推 S5/S4 任何计时', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        const remaining = game.snapshot.remaining;
        const phaseElapsed = game.snapshot.phaseElapsed;
        const resumedBefore = harness.count('game:resumed');
        const tickBefore = harness.count('timer:tick');

        for (let i = 0; i < IDS.length; i++) {
            game.applySettingsAction('cycle-bead-style');
            expect(game.phase).toBe('paused'); // 面板不退出
            expect(game.snapshot.panelVisible).toBe(true);
        }
        expect(harness.count('game:resumed')).toBe(resumedBefore); // §8-14「不发 game:resumed」
        expect(harness.count('timer:tick')).toBe(tickBefore);
        expect(game.snapshot.remaining).toBe(remaining); // S5 计时冻结
        expect(game.snapshot.phaseElapsed).toBe(phaseElapsed);
    });

    it('豆子尺寸钮同口径：两档循环 · 恰写一次 · 不切相位', () => {
        const { storage, log } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        const seen = [game.beadSize];
        for (let i = 0; i < 2; i++) {
            const before = log.length;
            game.applySettingsAction('cycle-bead-size');
            expect(log.length - before).toBe(1);
            seen.push(game.beadSize);
            expect(game.phase).toBe('paused');
        }
        expect(new Set(seen).size).toBe(2); // 满/小两档都可达
        expect(seen[0]).toBe(seen[2]); // 两档一循环 ⇒ 回起始
        expect(typeof settingsOf(storage)['beadSize']).toBe('string');
        expect(seen).toContain('full'); // 默认档 = 满豆（S8 §8-12 降级目标值）
    });
});

// ───────────────────────────────────────────────── TC-STY-02 · S9 §8-15（连点幂等）

describe('TC-STY-02 · §8-15 设置连点幂等：回起始档 · 观感逐帧一致 · 末值一条无历史栈', () => {
    it('连点 N 次（N = 当前注册档数）⇒ 回到起始档且整帧逐字节一致', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = pauseAfterFill(harness, 13);
        const initial = frame(harness);

        for (let i = 0; i < IDS.length; i++) {
            game.applySettingsAction('cycle-bead-style');
        }
        expect(game.beadStyle).toBe(FIRST);
        expect(frame(harness)).toEqual(initial); // 「观感与初始逐帧一致」
    });

    it('只存末值：档内 `beadStyle` / `beadSize` 恒为**单值字符串**，不得出现历史栈', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        for (let i = 0; i < IDS.length + 2; i++) game.applySettingsAction('cycle-bead-style');
        for (let i = 0; i < 5; i++) game.applySettingsAction('cycle-bead-size');

        const settings = settingsOf(storage);
        expect(typeof settings['beadStyle']).toBe('string');
        expect(Array.isArray(settings['beadStyle'])).toBe(false);
        expect(typeof settings['beadSize']).toBe('string');
        expect(Array.isArray(settings['beadSize'])).toBe(false);
        // 末值 = 内存态（连点后无「撤销」步 ⇒ 档与态一一对应）。
        expect(settings['beadStyle']).toBe(game.beadStyle);
        expect(settings['beadSize']).toBe(game.beadSize);
    });

    it('⚠ 登记：§8-15「N 次合并后的末值一次」按**档内容**口径验，未按**落盘次数**验', () => {
        // 现码 `SaveManager.save()` 立即落盘、无跨调用去抖 ⇒ N 次点按 = N 次 `set`
        // （与四开关同判例，§8-14「每次点按恰写 1 次」正要求如此）。两条字面读法互斥，
        // 若按"次数 = 1"读，§8-14 对既有四开关亦恒红。本用例如实钉住现码行为并把冲突上报，
        // ⛔ 不静默择一（详见回传「未决问题」）。
        const { storage, log } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        const before = log.length;
        for (let i = 0; i < IDS.length; i++) game.applySettingsAction('cycle-bead-style');
        expect(log.length - before).toBe(IDS.length);
        expect(settingsOf(storage)['beadStyle']).toBe(FIRST);
    });
});

// ───────────────────────────────────────────────── TC-STY-03 · S9 §8-16（双轴正交）

describe('TC-STY-03 · §8-16 风格 × 豆径双轴正交：各写各字段 · 互不锁 · 零棋局状态写入', () => {
    it('交替连点 ⇒ 一次点按只改写自己的字段，另一字段一字未动', () => {
        const { storage, log } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);

        for (let i = 0; i < IDS.length; i++) {
            const sizeBefore = game.beadSize;
            const docBefore = settingsOf(storage)['beadSize'];
            expect(log.length).toBeDefined();

            const writesBefore = log.length;
            game.applySettingsAction('cycle-bead-style');
            // 硬断言（QA §K.1 追加条）：写档调用恰 1 次，且不得连带改写另一字段。
            expect(log.length - writesBefore).toBe(1);
            expect(game.beadSize).toBe(sizeBefore);
            expect(settingsOf(storage)['beadSize']).toBe(docBefore);
        }

        for (let i = 0; i < 4; i++) {
            const styleBefore = game.beadStyle;
            const writesBefore = log.length;
            game.applySettingsAction('cycle-bead-size');
            expect(log.length - writesBefore).toBe(1);
            expect(game.beadStyle).toBe(styleBefore);
            expect(settingsOf(storage)['beadStyle']).toBe(styleBefore);
        }
    });

    it('任意（注册档 × 两档）组合恒可渲染，且**零棋局状态写入**（铁律 L5）', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = pauseAfterFill(harness, 13);
        const placed = boardFilled(game);
        expect(placed).toBeGreaterThan(0);

        const fingerprint = (): unknown => ({
            phase: game.phase,
            levelIndex: game.levelIndex,
            score: game.snapshot.score,
            remaining: game.snapshot.remaining,
            filled: boardFilled(game),
            tray: game.snapshot.traySlots.map((s) => [s.state, s.colorIdx]),
        });
        const baseline = fingerprint();

        for (const styleIdx of IDS.keys()) {
            while (game.beadStyle !== IDS[styleIdx]) game.applySettingsAction('cycle-bead-style');
            for (let sizeIdx = 0; sizeIdx < 2; sizeIdx++) {
                game.applySettingsAction('cycle-bead-size'); // 走菜单同款动作入口（⛔ 不绕开受理点直调 setter）
                const flow = frame(harness);
                expect(flow.length).toBeGreaterThan(0); // 恒可渲染（不抛、不出空帧）
                expect(fingerprint()).toEqual(baseline); // L5：呈现层不写游戏状态
            }
        }
        expect(boardFilled(game)).toBe(placed);
    });
});

// ───────────────────────── TC-STY-04 · S9 §8-17 + §12.2 C8（下一帧生效 · 恰一帧 · B0 不变）

describe('TC-STY-04 · §8-17/C8 三段硬断言：珠体族 Δ ≠ 0 · B0 逐字段不变 · 中间帧数 = 1', () => {
    it('① 切档前一帧与后一帧的珠体族图元集**逐条相等**（池内四款同几何），换档承载体 = 珠面 tint mask 选择', () => {
        // **2026-11-29 池收敛后**：可选池 = facet-4 / matte / jelly / pearl，四款共用 facet-4
        // 矢量层集 ⇒ 矢量命令集切档后**必须逐条相等**（差异只在纹理 mask）。
        // 判别力（K-060）：⛔ 只断言「帧相等」会漏掉「切档根本没生效」⇒ 必配 mask id 改变的正腿。
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage, 5);
        const game = pauseAfterFill(harness, 13);
        expect(game.beadStyle).toBe(FIRST);
        const before = frame(harness);
        const maskBefore = tintMaskId('bead', 'holed', game.beadStyle);
        expect(maskBefore).toBeTruthy(); // 阳性对照：默认档确有定稿 mask

        game.applySettingsAction('cycle-bead-style');
        expect(game.beadStyle).toBe(SECOND);
        // SECOND = facet-4-holeless ⇒ 矢量回退省略每颗已填珠 2 枚孔 circle 命令（13 × 2 = 26）。
        expect(before.length - frame(harness).length).toBe(2 * boardFilled(game));
        const maskAfter = tintMaskId('bead', 'holed', game.beadStyle);
        expect(maskAfter).toBeTruthy();
        expect(maskAfter).not.toBe(maskBefore); // 换档的真实承载体 = 纹理 mask
    });

    it('② B0 目标色底图输出**逐字段等值**（kind/x/y/w/h/radius/fill 全列）', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = pauseAfterFill(harness, 13);

        const before = b0Tiles(harness);
        // 阳性对照（K-060）：筛得出 B0 才有判别力，筛出 0 条的"逐字段相等"是空断言。
        // 实测口径（非纸面）：B0 = **满铺整盘的无缝马赛克**（含非可填格，格心距满铺），
        // 而非「仅可填格」⇒ 枚数 = rows × cols（`view-model.test.ts::tileRects` 同筛法）。
        expect(before.length).toBe(game.grid.rows * game.grid.cols);
        expect(before.length).toBeGreaterThan(0);

        game.applySettingsAction('cycle-bead-style');
        expect(game.beadStyle).toBe(SECOND);
        const after = b0Tiles(harness);
        expect(after).toEqual(before); // 逐字段（含 fill / 几何）一字未动
        expect(after.length).toBe(before.length);

        // 豆径档也不得扰动 B0（豆径作用域 = 网格珠 + 托盘珠，B0 恒不随档）。
        game.applySettingsAction('cycle-bead-size');
        expect(b0Tiles(harness)).toEqual(before);
    });

    it('③ 中间帧数 = 1：切档后**下一帧即新档**（mask 已换），再下一帧不再渐变', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = pauseAfterFill(harness, 13);

        const f0 = frame(harness);
        const mask0 = tintMaskId('bead', 'holed', game.beadStyle);
        game.applySettingsAction('cycle-bead-style');
        expect(game.beadStyle).toBe(SECOND); // 下一帧即新档（⛔ 不留过渡态）
        const f1 = frame(harness); // 切档后的第一帧（下一帧即 SECOND = facet-4-holeless，少 2 * filled 孔 circle）
        expect(f0.length - f1.length).toBe(2 * boardFilled(game));
        expect(tintMaskId('bead', 'holed', game.beadStyle)).not.toBe(mask0);

        harness.advance(1 / 60); // 再过一帧，无任何新输入
        const f2 = frame(harness);
        expect(f2).toEqual(f1); // 不得两帧渐变（第二段过渡）
        harness.advance(0.5);
        expect(frame(harness)).toEqual(f1); // 稳态收敛，无迟到变更
    });

    it('零新增毫秒值：tuning 不得为换肤/豆径引入新时长真源（§8-17 末句 + ux §5 不落新行）', () => {
        const tuningDir = resolve(REPO, 'games/beads/src/config/tuning');
        const msLines = readdirSync(tuningDir)
            .filter((file) => file.endsWith('.ts'))
            .flatMap((file) => readFileSync(resolve(tuningDir, file), 'utf8').split('\n'))
            .filter((line) => /export const .*_MS\b/.test(line));
        expect(msLines.length).toBeGreaterThan(0); // 阳性对照：正则确能命中既有毫秒真源
        const skinMs = msLines.filter((line) => /STYLE|SKIN|BEAD_SIZE|THEME/i.test(line));
        expect(skinMs).toEqual([]); // ⛔ 出现「换肤动画时长」即违 §8-17
    });
});

// ─────────────────────────────────── TC-STY-05 · ux §4「PAUSED｜切档后点『继续』」（出栈携新档）

describe('TC-STY-05 · ux §4：切档后点「继续」⇒ 出栈携新档，不重开 BOOT、已填珠同帧换肤', () => {
    it('出栈 → PLAYING 且新档已在画面；关卡与棋局一字未动', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = pauseAfterFill(harness, 13);
        const placed = boardFilled(game);
        const levelBefore = game.levelIndex;
        const styleBefore = game.beadStyle;
        const framePausedOld = frame(harness);

        game.applySettingsAction('cycle-bead-style');
        expect(game.beadStyle).not.toBe(styleBefore);
        const framePausedNew = frame(harness);
        // SECOND = facet-4-holeless ⇒ 矢量回退省略每颗已填珠 2 枚孔 circle 命令（13 × 2 = 26）。
        expect(framePausedOld.length - framePausedNew.length).toBe(2 * placed);
        expect(game.beadStyle).toBe(SECOND);
        // 换档在面板内即已生效：承载体 = 珠面 tint mask（holed → holeless）。
        expect(tintMaskId('bead', 'holed', game.beadStyle)).not.toBe(
            tintMaskId('bead', 'holed', styleBefore),
        );

        const r = buttonPoint('resume');
        expect(game.tapDesign(r.x, r.y)).toBe(true);
        harness.advance(0.5); // 面板出 150ms（§8-10 引用值，零改动）后
        expect(game.phase).toBe('playing');
        expect(game.levelIndex).toBe(levelBefore); // 不重开 BOOT、不重载关卡
        expect(boardFilled(game)).toBe(placed); // 本局已填珠无损
        expect(game.beadStyle).not.toBe(styleBefore); // 携新档出栈

        // 「新档已在画面」：转一圈回到旧档（facet-4 有孔），circle 恢复 `2 * placed` 且 mask 回到旧值。
        const maskNew = tintMaskId('bead', 'holed', game.beadStyle);
        const framePlayingNew = kindCount(frame(harness));
        game.applySettingsAction('cycle-bead-style'); // 转一整圈回到旧档（测试侧改档，不动盘）
        for (let i = 0; i < IDS.length - 2; i++) game.applySettingsAction('cycle-bead-style');
        expect(game.beadStyle).toBe(styleBefore);
        const framePlayingOld = kindCount(frame(harness));
        expect((framePlayingOld['circle'] ?? 0) - (framePlayingNew['circle'] ?? 0)).toBe(2 * placed);
        expect(framePlayingOld['rect']).toBe(framePlayingNew['rect']);
        expect(framePlayingOld['polygon']).toBe(framePlayingNew['polygon']);
        expect(maskNew).not.toBe(tintMaskId('bead', 'holed', game.beadStyle)); // 承载体确实换回来了

        // 棋局零写入（L5）：两次改档来回，盘与计分一字未动。
        expect(boardFilled(game)).toBe(placed);
        expect(game.snapshot.score).toBe(0);
        expect(game.phase).toBe('playing');
    });
});

// ───────────────────────── TC-STY-06 · ux §4「玩法｜直改风格或豆径」= 无快捷通道 · 无第三入口

describe('TC-STY-06 · ux §4：玩法态直改风格/豆径 ⇒ 零响应（无快捷通道 · 无第三入口）', () => {
    it('盘面 / HUD / 托盘 / 道具位任意坐标投改档意图 ⇒ 两字段零写入、快照不变、零事件', () => {
        const { storage, log } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = harness.game;
        harness.advance(1);
        expect(game.phase).toBe('playing');
        expect(fillRow(game, 15)).toBe(15);

        const styleBefore = game.beadStyle;
        const sizeBefore = game.beadSize;
        const docBefore = JSON.stringify(settingsOf(storage));
        const writesBefore = log.length;
        const eventsBefore = harness.emitted.length;

        const layout = gridLayoutFor(game.grid.cols, game.grid.rows);
        const points: { x: number; y: number }[] = [];
        for (let row = 0; row < game.grid.rows; row++) {
            for (let col = 0; col < game.grid.cols; col++) {
                points.push({ x: layout.colCenterX(col), y: layout.rowCenterY(row) });
            }
        }
        points.push({ x: DESIGN_W / 2, y: (HUD_BAND.yMin + HUD_BAND.yMax) / 2 }); // HUD 带
        points.push({ x: DESIGN_W / 2, y: (TRAY_BAND.yMin + TRAY_BAND.yMax) / 2 }); // 托盘带
        points.push({ x: DESIGN_W / 2, y: (POWERUP_BAND.yMin + POWERUP_BAND.yMax) / 2 }); // 道具位
        for (const pt of points) game.tapDesign(pt.x, pt.y);

        expect(game.beadStyle).toBe(styleBefore);
        expect(game.beadSize).toBe(sizeBefore);
        expect(JSON.stringify(settingsOf(storage))).toBe(docBefore); // settings.* 零改写
        expect(log.length).toBe(writesBefore); // 零落盘
        // 点按当场零事件（⛔ 不得把下列 advance 的计时心跳算到点按头上）。
        expect(harness.emitted.length).toBe(eventsBefore);
        harness.advance(1);
        // [WXG-T-1286 · spec §3.3 授权随迁 · 用户 2026-12-14] 动作拍连击改为**末珠触底帧**点火
        //（K-052：触底时刻属玩法时序）⇒ 上方 `fillRow(15)` 的升档拍（`[WXG-T-1317]` 逐颗计数 Lv1@15）
        // 不再当帧同步发完，而是落入本次 advance 观察窗（基线 T-434 同步点火时它发生在 eventsBefore 之前）。
        // 该 combo:up 与「改档意图」无关；改档零响应三腿（零写入/零落盘/点按当场零事件）不受影响。
        expect(new Set(harness.emitted.slice(eventsBefore).map((e) => e.type))).toEqual(
            new Set(['timer:tick', 'combo:up']),
        );
        // 阳性对照（K-060）：同夹具的**落子链**确实会产生事件 ⇒ 上面「零事件」是门禁而非链路坏死。
        expect(harness.emitted.filter((e) => e.type === 'bead:placed').length).toBeGreaterThan(0);
    });

    it('阳性对照（K-060）：同夹具点齿轮必进 PAUSED ⇒ 上条「零响应」是门禁，不是链路坏死', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = harness.game;
        harness.advance(1);
        const p = { x: GEAR_HIT_SIZE / 2, y: (HUD_BAND.yMin + HUD_BAND.yMax) / 2 };
        expect(game.tapDesign(p.x, p.y)).toBe(true);
        expect(game.phase).toBe('paused');
    });

    it('无第三入口（静态门）：改档动作串值只住在菜单设置单源 + 受理/呈现/注释侧', () => {
        const allow = new Set([
            'systems/pause-panel.ts', // 联合类型（v1.8 起无钮位；菜单壳复用同一串值）
            'view/settings-content.ts', // 唯一入口：菜单设置弹窗排布 + 文案单源
            'view/meta-view.ts', // 菜单设置 overlay 同钮
            'game/beads-game.ts', // 唯一受理点（_applyPanelAction / applySettingsAction）
            'view/view-model.ts', // 钮文案回显
            'game/beads-shell.ts', // overlay 动作转发（唯一 applySettingsAction 调用点）
            'view/bead-styles/registry.ts', // 注释（S5 收口登记）
        ]);
        const offenders = ALLOWED_SRC_FILES.filter((f) => !allow.has(f) && SRC(f).includes('cycle-bead-style'));
        expect(offenders).toEqual([]);
        // 受理点唯一：overlay 侧只有 shell 一处转发，暂停面板侧只有 `_applyPanelAction`。
        const shell = SRC('game/beads-shell.ts');
        expect((shell.match(/applySettingsAction\(/g) ?? []).length).toBe(1);
    });
});

// ──────────────────────────────────── TC-STY-11 · §8-19 后半句（循环长度 = 运行时注册数）

describe('TC-STY-11 翻转腿 · §8-19：注册数 ≥ 2 ⇒ 钮 present 且循环长度 = 运行时注册数', () => {
    it('前提哨兵：运行时注册数 ≥ 2（<2 时本腿无效，须回到「钮不呈现」口径）', () => {
        expect(IDS.length >= 2).toBe(true);
    });

    it('菜单设置 overlay 两枚选择器钮各 present 一次；循环长度 = 注册数', () => {
        const ids = metaLayout('settings').buttons.map((b) => b.id);
        expect(ids).toContain('cycle-bead-style');
        expect(ids).toContain('cycle-bead-size');
        expect(ids.filter((i) => i === 'cycle-bead-style').length).toBe(1); // 不重复渲染

        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        const cycle: string[] = [];
        for (let i = 0; i < IDS.length; i++) {
            game.applySettingsAction('cycle-bead-style');
            cycle.push(game.beadStyle);
        }
        expect(cycle.length).toBe(new Set(cycle).size); // 一圈内无重复 ⇒ 循环长度 = 注册数
        expect(cycle).toEqual(IDS.slice(1).concat(IDS[0])); // 且严格 = 注册序左旋
    });
});

describe('WXG-T-420 T2 · 风格 id 真源归属', () => {
    it('id 注册表住 config，存档与设置不再运行时依赖 view 注册表', () => {
        expect(existsSync(resolve(REPO, 'games/beads/src/config/bead-styles/registry.ts'))).toBe(true);
        expect(SRC('game/save-schema.ts')).not.toContain("from '../view/bead-styles/registry.js'");
        expect(SRC('game/beads-game/game-settings.ts')).not.toContain("from '../../view/bead-styles/registry.js'");
    });
});

// ────────────────────────────────────────────────── TC-SAVE-11 · S8 §8-11（两字段入档）

describe('TC-SAVE-11 · S8 §8-11：两字段入档 · 即写 · 只存末值 · 重启回显一致 · 不新增事件名', () => {
    it('点按后档内两字段为单值（styleId ∈ registry / 豆径 ∈ 枚举），且**重启后回显与关前最后一帧一致**', () => {
        const store = newStorage();
        const h1 = boot(store);
        const g1 = enterPaused(h1);
        g1.applySettingsAction('cycle-bead-style');
        g1.applySettingsAction('cycle-bead-size');

        const settings = settingsOf(store);
        expect(typeof settings['beadStyle']).toBe('string');
        expect(IDS).toContain(settings['beadStyle'] as string); // 已注册单值
        expect(['full', 'small']).toContain(settings['beadSize'] as string); // 枚举单值

        // 杀进程重启：同一 storage 再装一次（BOOT 读档路径）。
        const h2 = createBeadsHarness({ noAssemble: true, levels: [levelOf(5)], saveKey: SAVE_KEY, storage: store });
        expect(h2.game.beadStyle).toBe(settings['beadStyle']);
        expect(h2.game.beadSize).toBe(settings['beadSize']);
        expect(h2.game.snapshot.beadStyle).toBe(settings['beadStyle']); // 回显走 snapshot（L5）
    });

    it('不新增事件名：改档全程只发既有事件族，⛔ 无 style/skin 专名', () => {
        const { storage } = spyStorage(newStorage());
        const harness = boot(storage);
        const game = enterPaused(harness);
        for (let i = 0; i < 3; i++) {
            game.applySettingsAction('cycle-bead-style');
            game.applySettingsAction('cycle-bead-size');
        }
        const names = new Set(harness.emitted.map((e) => e.type));
        for (const n of names) expect(n).not.toMatch(/style|skin|bead_style|theme/i);
    });

    it('`SAVE_VERSION` 不为此 bump（判例 = debugInfo 与 v1→v2）', () => {
        const tuning = SRC('game/save-schema.ts');
        expect(tuning).toContain(`export const SAVE_VERSION = ${SAVE_VERSION};`);
        // WXG-T-344：本钉值**不因换肤而变**，其 4→5 是 ADR-0034 DEC-4（星账换制）的差分，
        // 与 §8-12「version 无需为新增可选字段 bump」口径不矛盾（本例验的是后者）。
        expect(SAVE_VERSION, 'WXG-T-1186 首通纪念账 bump').toBe(7);
    });
});

// ────────────────────────────────── TC-SAVE-12 腿②③④ · S8 §8-12（逐字段降级）

describe('TC-SAVE-12 腿②③④ · S8 §8-12：非法值 ⇒ 该字段单独回落默认（复刻·四棱 + 满豆），不弃整档', () => {
    const LEGAL_BUT_UNREGISTERED = 'facet-99-not-registered';

    it('腿② 类型错：`beadStyle` 非字符串 / 豆径档非枚举 ⇒ 各自降级，其余字段无损', () => {
        const base = defaultBeadsSave();
        for (const bad of [42, null, true, [], {}, ['facet-4']]) {
            const s = normalizeSettings({ ...base.settings, beadStyle: bad });
            expect(s.beadStyle).toBe(FIRST);
            expect(s.beadSize).toBe('full');
            expect(s.bgmMuted).toBe(base.settings.bgmMuted); // 未受牵连
        }
        for (const bad of ['FULL', 'huge', 1, null, {}]) {
            const s = normalizeSettings({ ...base.settings, beadSize: bad });
            expect(s.beadSize).toBe('full');
            expect(s.beadStyle).toBe(FIRST);
        }
    });

    it('腿③ `styleId` 字符串合法但未在 registry 注册 ⇒ 回落默认档（不抛、不置空）', () => {
        const s = normalizeSettings({ beadStyle: LEGAL_BUT_UNREGISTERED, beadSize: 'full' });
        expect(s.beadStyle).toBe(FIRST);
        expect(IDS).not.toContain(LEGAL_BUT_UNREGISTERED); // 前置自检：确属未注册
    });

    it('腿④ 豆径档值越界 ⇒ 回落满豆档', () => {
        expect(normalizeSettings({ beadSize: 'tiny' }).beadSize).toBe('full');
        expect(normalizeSettings({ beadSize: 'extra-small' }).beadSize).toBe('full');
        expect(normalizeSettings({ beadSize: 'small' }).beadSize).toBe('small'); // 阳性对照：合法值仍生效
    });

    it('两字段同时非法 ⇒ 仍逐字段降级，进度与六开关全无损、BOOT 不报错', () => {
        const doc = {
            version: SAVE_VERSION,
            runs: 6,
            onboarded: true,
            maxUnlockedLevel: 5,
            currentLevel: 4,
            sprintBestScore: 777,
            sprintBestStage: 3,
            // v5 形态：星账按身份记账（夹具从 `LEVELS` 派生轴，⛔ 位置数组）。
            starsByUid: starsLedger([3, 2, 1]),
            settings: {
                bgmMuted: true, sfxMuted: true, reduceMotion: true, largeText: true, vibrate: false, debugInfo: true,
                beadStyle: { id: 'facet-4' }, beadSize: 'gigantic',
            },
        };
        const { save, changed } = normalizeDoc(doc);
        expect(save.settings.beadStyle).toBe(FIRST);
        expect(save.settings.beadSize).toBe('full');
        expect(save.runs).toBe(6);
        expect(save.maxUnlockedKey).toBe(AXIS[4]);
        expect(save.lastPlayedKey).toBe(AXIS[3]);
        expect(save.sprintBestScore).toBe(777);
        expect(save.starsByUid).toEqual(starsLedger([3, 2, 1]));
        expect(save.settings).toMatchObject({ bgmMuted: true, sfxMuted: true, reduceMotion: true, largeText: true, vibrate: false, debugInfo: true });
        expect(changed).toBe(true); // 需一次补写回（patch 型写档）

        // 真 BOOT 面：把该档塞进存储后装载，不抛异常、读到的即默认档。
        const store = newStorage();
        store.set(SAVE_KEY, JSON.stringify(doc));
        const harness = boot(store);
        expect(harness.game.beadStyle).toBe(FIRST);
        expect(harness.game.beadSize).toBe('full');
        expect(harness.game.bootError).toBe(''); // 不因非法档中断启动
    });
});

// ───────────────────────────────── TC-SAVE-13 运行时腿 · S8 §8-13（旧档不丢档）

/**
 * 本夹具 harness 只装 1 关 ⇒ 存量档必须按 `levelCount = 1` 构造才是**全合法存量档**；
 * 否则越界的 `maxUnlockedLevel/currentLevel` 与对不上号的星账会自己触发 changed，
 * 两臂差值归零 ⇒ 本判据失真（实测踩到，故在此固定）。
 */
const LEGACY_LEVEL_COUNT = 1;

function legacyDoc(): Record<string, unknown> {
    return {
        version: SAVE_VERSION,
        runs: 9,
        onboarded: true,
        maxUnlockedLevel: LEGACY_LEVEL_COUNT,
        currentLevel: LEGACY_LEVEL_COUNT,
        sprintBestScore: 777,
        sprintBestStage: 3,
        // ⚠ **故意保留 v4 位置形**：本条主题 = 「不含换肤两字段的存量档」，旧形星账是其合法的
        //   **输入侧**（§2.6.5 一次性入口）；写回后旧键必须被物理清除（见下方落盘面断言）。
        starsByLevel: [3],
        settings: legacySettings(),
    };
}

describe('TC-SAVE-13 运行时腿 · S8 §8-13：不含两字段的存量档 ⇒ 逐字段无损 + 写回恰一次', () => {
    it('旧档（v4 无两字段）读入：进度/星级/runs/其余设置无损，仅两字段取默认，写回恰 1 次', () => {
        const store = newStorage();
        // 先装一次（产生真存量档骨架），再写入一份**不含该两字段**的合法存量档。
        const seed = boot(store);
        expect(seed.game.phase).toBeTruthy();
        const legacy = legacyDoc();
        store.set(SAVE_KEY, JSON.stringify(legacy));

        const { storage, log } = spyStorage(store);
        const harness = createBeadsHarness({ noAssemble: true, levels: [levelOf(5)], saveKey: SAVE_KEY, storage });
        const game = harness.game;

        // 读档后的内存态：两字段取默认，其余无损（装载不抛）。
        expect(game.beadStyle).toBe(FIRST);
        expect(game.beadSize).toBe('full');

        const normalized = normalizeBeadsSave(legacy, LEGACY_LEVEL_COUNT, axisOf(LEGACY_LEVEL_COUNT));
        expect(normalized.save.runs).toBe(9);
        expect(normalized.maxUnlockedIndex).toBe(LEGACY_LEVEL_COUNT - 1);
        expect(normalized.lastPlayedIndex).toBe(LEGACY_LEVEL_COUNT - 1);
        expect(normalized.save.sprintBestScore).toBe(777);
        expect(normalized.save.sprintBestStage).toBe(3);
        // 位置形 ⇒ 身份形一次性入口：旧第 0 位落到**轴第 0 槽的身份**上（ADR-0034 DEC-5 规则 2）。
        expect(normalized.save.starsByUid).toEqual(starsLedger([3], LEVELS.slice(0, LEGACY_LEVEL_COUNT)));
        expect(normalized.staleKeys, '旧数组 + 两条旧数值指针均需写回物理清除（DEC-1 ⛔ 两轨并存）').toEqual(['starsByLevel', 'maxUnlockedLevel', 'currentLevel']);
        expect(normalized.save.settings).toMatchObject(legacySettings());
        expect(normalized.changed).toBe(true); // 缺字段 ⇒ 报 changed（B1-Q3 修后行为）

        // 「写回恰一次」＝**为两字段缺失而发生的补写**恰一次。
        // BOOT 另有一次既有「runs+1 / lastPlayDate」写（S8 §2.5），与本条无关 ⇒
        // ⛔ 不得直接断言 BOOT 总次数 = 1。解法 = **对照臂差值**：同文档但两字段齐备 ⇒
        //   若仍只少一次写，则那一轮差值即「补写次数」，必须恰为 1（不拖到多次抖动）。
        const bootWrites = log.filter((e) => e.key === SAVE_KEY && e.kind === 'set').length;

        const controlStore = newStorage();
        const complete = JSON.parse(JSON.stringify(legacy)) as {
            settings: Record<string, unknown>;
            [key: string]: unknown;
        };
        // WXG-T-344（ADR-0034 DEC-1/DEC-5）：对照臂必须是**已落成 v5 形**的完好档——
        // 旧位置数组留在档里 = 一次性入口已触发 changed（与缺字段一样各多写一次），
        // 两臂同带旧形 ⇒ 差值归零、本判据失真（换形实测踩到，故在此明写）。
        delete complete.starsByLevel;
        // S-2b：两条旧数值指针同样进 `staleKeys` ⇒ 对照臂必须换成身份指针并删旧键，
        // 否则两臂都因旧键各多写一次、差值归零（与上面 `starsByLevel` 同一课）。
        delete complete.maxUnlockedLevel;
        delete complete.currentLevel;
        const ctlAxis = levelIdentityKeys([levelOf(5)]);
        complete.maxUnlockedKey = ctlAxis[LEGACY_LEVEL_COUNT - 1];
        complete.lastPlayedKey = ctlAxis[LEGACY_LEVEL_COUNT - 1];
        complete.starsByUid = { [levelOf(5).uid]: 3 }; // 与本夹具同一身份轴（⛔ 手抄 token）
        complete.settings['beadStyle'] = FIRST;
        complete.settings['beadSize'] = 'full';
        // EP12-S8：skinId 同为「本判据的新增字段族」——对照臂必须齐备该字段，
        // 否则两臂都因缺 skinId 补写一次，差值归零、判据失真（同 `levelCount` 夹具注）。
        complete.settings['skinId'] = 'warm-paper';
        // Debug 标定线同为逐字段降级：对照臂齐备，否则两臂都补写一次、差值归零。
        complete.settings['debugGuides'] = false;
        // [WXG-T-434] E4 幽灵符号开关同为逐字段降级（同一课：对照臂必须齐备）。
        complete.settings['ghostSymbol'] = false;
        // [WXG-T-1151 DEC-2] 智能续选同族：对照臂齐备（默认开），否则两臂都补写、差值归零。
        complete.settings['smartAutoSelect'] = true;
        // [WXG-T-1357] 光效托盘主题同族：对照臂齐备（默认 classic），否则两臂都补写、差值归零。
        complete.settings['vfxThemeId'] = 'classic';
        controlStore.set(SAVE_KEY, JSON.stringify(complete));
        const ctl = spyStorage(controlStore);
        createBeadsHarness({ noAssemble: true, levels: [levelOf(5)], saveKey: SAVE_KEY, storage: ctl.storage });
        const controlWrites = ctl.log.filter((e) => e.key === SAVE_KEY && e.kind === 'set').length;

        expect(bootWrites - controlWrites).toBe(1); // 缺字段 ⇒ 多出**恰一次**补写
        expect(bootWrites).toBeGreaterThanOrEqual(1);

        const after = settingsOf(storage);
        expect(after['beadStyle']).toBe(FIRST);
        expect(after['beadSize']).toBe('full');
        expect(after['debugInfo']).toBe(true); // 补写未抹掉既有字段
        const persisted = readSave(storage) as Record<string, unknown>;
        expect(persisted['runs']).toBe((legacy['runs'] as number) + 1); // 旧档不丢档：仅 BOOT 写 +1，未被重置为 0
        expect(persisted['sprintBestScore']).toBe(777);
        // §8-21 一次性入口的**落盘面**：写回后档内 ⛔ 不再有位置数组（双轨禁令）。
        expect('starsByLevel' in persisted, '旧形已物理退场').toBe(false);
        expect(persisted['starsByUid']).toEqual({ [levelOf(5).uid]: 3 }); // harness 只装 `levelOf(5)`（轴从夹具派生，⛔ 手抄 token）
    });
});

// ─────────────────────────────────────────────────────────────────── 内部小工具

/** 旧档面板：剥掉两新字段后的 `settings`（故意以无索引签名写入，模拟存量档）。 */
function legacySettings(): Record<string, unknown> {
    return {
        bgmMuted: true,
        sfxMuted: false,
        reduceMotion: true,
        largeText: false,
        vibrate: false,
        debugInfo: true,
    };
}

/** 静态门扫描面 = `src` 下全部 .ts（与 TC-STY-11 腿 B 的 grep 门同族）。 */
const ALLOWED_SRC_FILES: string[] = [
    'systems/pause-panel.ts',
    'view/meta-view.ts',
    'view/view-model.ts',
    'game/beads-game.ts',
    'game/beads-shell.ts',
    'game/state.ts',
    'game/state/menu.ts',
    'game/save-schema.ts',
    'config/tuning/bead-style.ts',
    'view/bead-styles/registry.ts',
    'view/bead-render.ts',
];

// ═════════════════════════════════ 豆径档作用域（assets-spec §7.11 / ux §3.3 ④）

function cmdList(flow: readonly string[]): DrawCommand[] {
    return flow.map((line) => JSON.parse(line) as DrawCommand);
}

function cmdY(c: DrawCommand): number {
    return c.kind === 'line'
        ? ((c as unknown as { y1: number }).y1 + (c as unknown as { y2: number }).y2) / 2
        : (c as unknown as { y: number }).y;
}

/** 盘面带（网格所在带）——`PUZZLE_BAND` 是棋盘的唯一合法落位（tuning §棋盘带冻结）。 */
function inPuzzle(c: DrawCommand): boolean {
    const y = cmdY(c);
    return y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax;
}

/** 托盘带（与盘面带不相交）——观测托盘珠随豆径/风格两轴的窗口。 */
function inTray(c: DrawCommand): boolean {
    const y = cmdY(c);
    return y >= TRAY_BAND.yMin && y <= TRAY_BAND.yMax;
}

function radii(flow: readonly string[], pred: (c: DrawCommand) => boolean): number[] {
    return cmdList(flow)
        .filter(
            (c) =>
                c.kind === 'circle' &&
                pred(c) &&
                // `[WXG-T-1434]` 聚焦提示环为圆形（rgba 三环层，尺寸与豆径档正交）⇒ 排除出珠体半径取样。
                !String((c as unknown as { fill?: string }).fill ?? '').startsWith('rgba(') &&
                !String((c as unknown as { stroke?: string }).stroke ?? '').startsWith('rgba('),
        )
        .map((c) => (c as unknown as { r: number }).r);
}

function rectWidths(flow: readonly string[], pred: (c: DrawCommand) => boolean): number[] {
    return cmdList(flow)
        .filter((c) => c.kind === 'rect' && pred(c))
        .map((c) => (c as unknown as { w: number }).w)
        .sort((a, b) => a - b);
}

function labelTexts(flow: readonly string[], prefix: string): string[] {
    return cmdList(flow)
        .filter((c) => c.kind === 'text')
        .map((c) => (c as unknown as { text: string }).text)
        .filter((t) => t.startsWith(prefix));
}

/** 全屏 scrim 的 α 实测（按 RGB 串筛 ⇒ 面板侧与菜单侧天然分列）。 */
function scrimAlphas(flow: readonly string[], rgb: string): number[] {
    const head = `rgba(${rgb},`;
    return cmdList(flow)
        .filter(
            (c) =>
                c.kind === 'rect' &&
                (c as unknown as { w: number }).w === DESIGN_W &&
                (c as unknown as { h: number }).h === DESIGN_H,
        )
        .map((c) => (c as unknown as { fill?: string }).fill ?? '')
        .filter((f) => f.startsWith(head))
        .map((f) => Number(f.slice(head.length, -1)));
}

describe('豆径档作用域 · §8-16 + S9 + 2026-11-17 用户裁：网格珠与托盘珠同随档（同缩/同无孔）· B0 不随档 · 凹槽随档但恒 ⊂ 珠体', () => {
    it('满豆 → 小豆：盘面与托盘各少孔并收窄；B0 底图逐命令不变；凹槽随档收窄且恒小于珠体', () => {
        const harness = boot(newStorage());
        const game = ensurePlaying(harness);
        game.setFlowModifiers({ locateEnabled: false }); // `[WXG-T-1424 · D2=C]` 关选中自动脉冲，防脉冲环污染半径取样
        expect(fillRow(game, 26)).toBe(26);
        expect(game.giveTrayBead(1)).toBeGreaterThanOrEqual(0);
        // [WXG-T-1149] 豆径对比取静态空池帧；飞行 155ms + fillPop 120ms ⇒ 先推进 300ms，避免目标隐藏期被取样。
        // [WXG-T-1206] §3.6 智能续选延迟 180ms 后顺手挂 1 次定位脉冲（`LOCATE_PULSE_MS = 700`），
        // [WXG-T-1349] spec §3.5 又加 `LOCATE_HOLD_MS = 1200` 驻留段 ⇒ 全程 = 180 + 700 + 1200 = 2080ms；
        // 脉冲环半径只随 `gridCell`（不随豆径档）⇒ 取样帧必须等它**连驻留一并**收拢，
        // 否则 ② 的 max 比较被污染（驻留期两档同值 ⇒ 16.8 顶平）。
        harness.advance(2.2);

        const filled = boardFilled(game);
        const trayBeads = game.snapshot.traySlots.reduce((n, s) => (n + (s.state === 'free' ? 0 : 1)), 0);
        expect(filled).toBeGreaterThan(0); // 阳性对照：盘上有珠
        expect(trayBeads).toBeGreaterThan(0); // 阳性对照：托盘有珠可测「随档」

        const full = frame(harness);
        expect(game.beadSize).toBe('full');
        const pitch = game.snapshot.gridPitch;

        game.applySettingsAction('cycle-bead-size'); // 面板路由到的同一枚真 setter（K-035）
        expect(game.beadSize).toBe('small');
        const small = frame(harness);
        expect(game.snapshot.gridPitch).toBe(pitch); // 前置：格距不随档 ⇒ 带宽比较才有意义

        // ① 孔径现与 beadSize 解耦（随 beadStyle 走）：盘面 `circle` 数量随豆径档不变，但半径收窄。
        const rFull = radii(full, inPuzzle);
        const rSmall = radii(small, inPuzzle);
        expect(rSmall.length).toBe(rFull.length);
        expect(rFull.length).toBeGreaterThan(0); // 阳性对照：本档确有孔层

        // ② 珠面收窄且恒零重叠（A5「珠面恒 < 格距」在两档下都成立）。
        const maxFull = Math.max(...rFull);
        const maxSmall = Math.max(...rSmall);
        expect(maxSmall).toBeLessThan(maxFull);
        expect(2 * maxFull).toBeLessThan(pitch);
        expect(2 * maxSmall).toBeLessThan(pitch);

        // ③ 托盘珠同随档：珠面同步收窄，孔层数量不随 beadSize 改变（与盘面解耦规则一致）。
        const trayCmdsFull = cmdList(full).filter(inTray);
        const trayCmdsSmall = cmdList(small).filter(inTray);
        expect(trayCmdsSmall).not.toEqual(trayCmdsFull);
        const trayCircles = (cs: DrawCommand[]): number => cs.filter((c) => c.kind === 'circle').length;
        expect(trayCircles(trayCmdsSmall)).toBe(trayCircles(trayCmdsFull));
        const maxTrayR = (cs: DrawCommand[]): number =>
            Math.max(...cs.filter((c) => c.kind === 'circle').map((c) => (c as unknown as { r: number }).r));
        expect(maxTrayR(trayCmdsSmall)).toBeLessThan(maxTrayR(trayCmdsFull));

        // ④ B0 目标色底图（w = 格距）不随档；**随档的只有「珠体 + 凹槽」**，其余带件一律不动。
        //   ⚠ **口径更替（WXG-T-214，用户 2026-09-26 裁定）**：旧口径「凹槽不随档」与
        //     「豆坑恒小于珠子、有豆时看不到坑」**不能同真**——小豆档珠面 14 < 满豆坑 17.8
        //     ⇒ 坑反倒比珠大，裁定当场失效。新口径比旧口径**更强**（不是放宽）：
        //     随档的宽度档**恰 = 珠体 1 + 凹槽 2（坑外廓 / 坑底）**，且**凹槽恒小于同档珠体**
        //     ⇒ 「坑 ⊂ 珠」这条不变式在本腿也钉住（旧口径只数珠体，管不住坑）。
        //   实测口径：盘面带内 rect 宽度直方图 = {B0: pitch × rows×cols, 珠体, 凹槽×2, 其余: 与珠无关的带件}。
        const rectHist = (flow: readonly string[]): Map<number, number> => {
            const map = new Map<number, number>();
            for (const w of rectWidths(flow, (c) => {
                const r = c as unknown as { w: number; h: number };
                // 凹槽 4 层是正方形图元（w === h）；`[WXG-T-1291]` Lv4 心流 Fever 盘缘温光为
                // 高瘦竖条（w=14 / h≈160–190）也落盘面带，按方形口径排除（正面口径不放松）。
                // [WXG-T-1422] 状态提示环（`drawStateRing`）同为正方形 rect 但**纯描边无 fill**
                // （环钳位后半径落进 20–26 窄档）⇒ 按「有 fill」排除，⛔ 不算凹槽档。
                const filled = (c as unknown as { fill?: string }).fill !== undefined;
                return inPuzzle(c) && r.w !== pitch && r.w === r.h && filled;
            })) {
                map.set(w, (map.get(w) ?? 0) + 1);
            }
            return map;
        };
        const hFull = rectHist(full);
        const hSmall = rectHist(small);
        //
        //   ⚠ **口径二次更替（用户 2026-09-28 裁定「坑底边与珠面描边对齐」+ 槽内一周内阴影）**：
        //     ① 凹槽由「坑外廓 + 坑底」2 档变 **4 档同心**（外沿 → 内阴影 2 层 → 中心坑底），
        //        每层向内 1dp ⇒ 宽度等差、公差 2（两边）。
        //     ② 「凹槽恒 **<** 珠体」宽度判据**失效**：凹槽**外沿现与珠体同宽** ⇒ 直方图里
        //        两档合一，`onlyFull`/`onlySmall` 数轴从 3 掉到 1（实测，非放宽）。
        //        判别子换成**枚数分解 + 等差结构**（比旧口径更强，不是放宽）：
        //        · 最内档（中心坑底）枚数 = 空格数 ⇒ 反推外沿档枚数 = 珠体 + 空格；
        //        · **中心坑底仍严格 < 外沿** ⇒ 「有豆时看不到坑」在本腿仍被钉住。
        // 识别子（实测锚定：盘面带内**最窄的 4 档**就是凹槽 4 层，其余带件 ≥ 418）：
        // 升序取前 4 档 ⇒ [中心坑底, 内阴影 2, 内阴影 1, 外沿]；外沿与珠体**同宽合并**（本裁）。
        const groovesOf = (h: Map<number, number>): number[] =>
            [...h.keys()].sort((a, b) => a - b).slice(0, 4).sort((a, b) => b - a);
        const groovesFull = groovesOf(hFull);
        const groovesSmall = groovesOf(hSmall);
        // 阳性对照：第 5 档必须远宽于凹槽档 ⇒ 保证「最窄 4 档 = 凹槽」这个识别子没被更窄带件污染。
        expect([...hFull.keys()].sort((a, b) => a - b)[4]!).toBeGreaterThan(groovesFull[0]!);
        const beadFull = groovesFull[0]!;
        const beadSmall = groovesSmall[0]!;
        // 等差结构（每层向内 1dp ⇒ 宽度公差 2）。
        for (let k = 1; k < 4; k += 1) {
            expect(groovesFull[k]!, `满豆凹槽第 ${k + 1} 档非等差`).toBe(groovesFull[k - 1]! - 2);
            expect(groovesSmall[k]!, `小豆凹槽第 ${k + 1} 档非等差`).toBe(groovesSmall[k - 1]! - 2);
        }
        const shadesOf = (b: number): number[] => [b, b - 2, b - 4, b - 6];
        expect(beadSmall).toBeLessThan(beadFull); // 珠面变小（ADR-0023 DEC-7：同一条内缩通道）
        // 枚数分解：最内档（只有凹槽贡献）= 空格数 ⇒ 外沿档 = 珠体 + 空格（同宽合并，本裁）。
        const socketsFull = hFull.get(beadFull - 6)!;
        const socketsSmall = hSmall.get(beadSmall - 6)!;
        expect(socketsFull).toBeGreaterThan(0); // 阳性对照：盘上确有空格
        expect(socketsSmall).toBe(socketsFull); // 空格数不随豆径档变
        expect(hFull.get(beadFull)).toBe(filled + socketsFull);
        expect(hSmall.get(beadSmall)).toBe(filled + socketsSmall);
        // 「中心坑底恒 ⊂ 外沿」⇒ 有豆时坑被整块盖住的不变式仍成立（替代旧「凹槽 < 珠体」）。
        expect(beadFull - 6).toBeLessThan(beadFull);
        expect(beadSmall - 6).toBeLessThan(beadSmall);
        // 凹槽随珠体一同收窄：**逐档对应**（4 档全部同步收窄，不是只缩一格）。
        const shFull = shadesOf(beadFull);
        const shSmall = shadesOf(beadSmall);
        for (let k = 0; k < 4; k += 1) {
            expect(shSmall[k]!, `凹槽第 ${k + 1} 档未随珠体收窄`).toBeLessThan(shFull[k]!);
        }
        // 其余带件：一枚不许动（排除两档各自的「珠体 + 凹槽」随档档）。
        const moved = new Set<number>([...shFull, ...shSmall]);
        for (const w of hFull.keys()) {
            if (moved.has(w)) continue;
            expect(hSmall.get(w), `宽度 ${w} 的 rect 枚数不得随豆径档变`).toBe(hFull.get(w));
        }
        // [WXG-T-235] B0 绘制边长 = 格距 + 2×TILE_BLEED（外扩与豆径档无关 ⇒ 仍守「B0 不随档」）。
        const b0w = pitch + 2 * TILE_BLEED;
        const b0Full = rectWidths(full, (c) => inPuzzle(c) && (c as unknown as { w: number }).w === b0w);
        const b0Small = rectWidths(small, (c) => inPuzzle(c) && (c as unknown as { w: number }).w === b0w);
        expect(b0Small).toEqual(b0Full);
        expect(b0Full.length).toBe(game.snapshot.gridRows * game.snapshot.gridCols); // 实测口径：B0 满铺整盘
    });

    it('托盘珠作域两腿：随豆径档（正腿①）· 必随风格（正腿②）', () => {
        const harness = boot(newStorage());
        const game = ensurePlaying(harness);
        expect(game.giveTrayBead(1)).toBeGreaterThanOrEqual(0);
        const trayOf = (flow: readonly string[]): DrawCommand[] => cmdList(flow).filter(inTray);
        const circles = (cmds: DrawCommand[]): number =>
            // [WXG-T-1146] 托盘可直清组首槽的暖白微光点（r=TRAY_DOT_RADIUS_PX）是提示 UI 族，
            // 不属本判据服务的**珠孔 circle** 族 ⇒ 排除。
            // `[WXG-T-1261]` 方案 D 木框四角铜铆钉（fill = brassRivet，静态框件恒 4 枚）同族排除。
            cmds.filter(
                (c) =>
                    c.kind === 'circle' &&
                    (c as unknown as { r: number }).r !== TRAY_DOT_RADIUS_PX &&
                    (c as unknown as { fill?: unknown }).fill !== PLAY_PLAN_D_TOKENS.brassRivet,
            ).length;
        const maxR = (cmds: DrawCommand[]): number =>
            Math.max(...cmds.filter((c) => c.kind === 'circle').map((c) => (c as unknown as { r: number }).r));

        const base = trayOf(frame(harness));
        expect(base.length).toBeGreaterThan(0); // 阳性对照：托盘带确有可观测命令
        expect(circles(base)).toBeGreaterThan(0); // 阳性对照：满豆档托盘珠画孔

        // 正腿①：豆径档**作于**托盘 ⇒ 珠面收窄；孔径现与 beadSize 解耦（随 beadStyle 走）。
        game.applySettingsAction('cycle-bead-size');
        const smallTray = trayOf(frame(harness));
        expect(smallTray).not.toEqual(base);
        expect(circles(smallTray)).toBe(circles(base));
        expect(maxR(smallTray)).toBeLessThan(maxR(base));

        // 正腿②（K-060）：风格档**作于**托盘 ⇒ 切到 SECOND（facet-4-holeless）孔层消失 + tint mask 切换。
        game.applySettingsAction('cycle-bead-style');
        expect(game.beadStyle).toBe(SECOND);
        const after = trayOf(frame(harness));
        expect(circles(after)).toBe(0);
        expect(circles(after)).toBeLessThan(circles(smallTray));
        expect(tintMaskId('bead', 'holeless', SECOND)).not.toBe(
            tintMaskId('bead', 'holeless', FIRST),
        ); // 托盘珠 mask 必随风格
    });

    it('「豆子尺寸」钮文案 = 现档显示（菜单设置 overlay 逐档实测，⛔ 不写死档数与款名）', () => {
        const shell = shellRig(newStorage());
        const open = metaCenter('none', 'open-settings');
        expect(shell.tapMeta(open.x, open.y)).toBe(true);
        expect(shell.overlay).toBe('settings');
        shell.update(0.25); // `[WXG-T-1220]` 推进 Q 弹弹入（200ms）走完 ⇒ 模版稳态落笔
        const start = shell.play.beadSize;

        const seen: string[] = [];
        // 循环直到回到起始档（终止条件 = 档位本身，⛔ 不预设「共 2 档」）。
        const point = settingsRowPoint(shell, 'cycle-bead-size');
        const sizeHint = (): string =>
            labelTexts(metaFrame(shell), '当前：').find((t) =>
                Object.values(BEAD_SIZE_LABELS).some((l) => t === `当前：${l}`),
            ) ?? '';
        for (let step = 0; step < 16; step++) {
            expect(shell.tapMeta(point.x, point.y)).toBe(true);
            seen.push(sizeHint());
            if (shell.play.beadSize === start) break;
        }
        expect(seen.length).toBeGreaterThan(0);
        expect(seen[seen.length - 1]).toBe(`当前：${BEAD_SIZE_LABELS[start]}`);
        // 每个档位的文案都由 `BEAD_SIZE_LABELS` 单源派生（两臂各自核对，非纸面常量）。
        for (const hint of new Set(seen)) {
            expect(Object.values(BEAD_SIZE_LABELS)).toContain(hint.replace('当前：', ''));
        }
        // ⛔ 文案里不得出现「1/2」「共 N 档」之类的款数（U16=甲 的渲染侧腿）。
        for (const label of seen) expect(label).not.toMatch(/\d+\s*\/\s*\d+|共\s*\d+|\d+\s*款/);
    });
});

// ══════════════════════ 设置态遮罩 α 分列（ux §3.3 遮罩条 · U14=丙 / Q3=甲）

describe('设置态遮罩 α 分列 · ux §3.3「遮罩」条 + 工作项④：仅菜单设置 overlay 下调，其余面板与 overlay 零改动', () => {
    it('暂停面板 scrim 恒读 PANEL_SCRIM_ALPHA（v1.8 起面板无设置态）；菜单 settings overlay 读 SETTINGS_SCRIM_ALPHA', () => {
        const harness = boot(newStorage());
        const playing = frame(harness);
        expect(scrimAlphas(playing, `${PANEL_SCRIM_RGB.r},${PANEL_SCRIM_RGB.g},${PANEL_SCRIM_RGB.b}`)).toEqual([]);

        enterPaused(harness); // 静息（t = 1）
        // `[WXG-T-1170]` 暂停位图腿 ⇒ 内联 scrim 上收路由注入（`{pause}:scrim`，T-1097 判例）；
        // Node 帧路径（无路由）不得再出现面板 scrim ⇒ 防双份。α 档判据 = binder 声明穷尽（下方静态门）。
        const paused = scrimAlphas(frame(harness), `${PANEL_SCRIM_RGB.r},${PANEL_SCRIM_RGB.g},${PANEL_SCRIM_RGB.b}`);
        expect(paused).toEqual([]);

        // 菜单设置 overlay：同一 α 关系（0 < settingsAlpha < PANEL_SCRIM_ALPHA）在真 shell 渲染链上成立。
        // `[WXG-T-1220]` 菜单路由遮罩统一深蓝灰 `DIALOG_SCRIM.rgb`（= `PANEL_SCRIM_RGB`；settings = light 0.3 档）。
        const shell = shellRig(newStorage());
        const open = metaCenter('none', 'open-settings');
        expect(shell.tapMeta(open.x, open.y)).toBe(true);
        shell.update(0.25); // 弹入走完 ⇒ 遮罩乘子到满浓度
        const overlay = scrimAlphas(metaFrame(shell), `${PANEL_SCRIM_RGB.r},${PANEL_SCRIM_RGB.g},${PANEL_SCRIM_RGB.b}`);
        expect(overlay.length).toBe(1);
        expect(overlay[0]).toBeCloseTo(SETTINGS_SCRIM_ALPHA, 10);
        // [暂定·待 PT-SKIN-01 真机校准] ⇒ 判据只钉「关系」不钉「字面值」：下调、非 0、非全局。
        expect(SETTINGS_SCRIM_ALPHA).toBeGreaterThan(0);
        expect(SETTINGS_SCRIM_ALPHA).toBeLessThan(PANEL_SCRIM_ALPHA);
    });

    it('静态门：`ui-theme` + `modal-frame` 收拢后 scrim 消费点穷尽 = 0 处内联（遮罩全走路由前置容器）+ 1 处 DEBUG 覆层（T-1097 位图腿蒙版上楼）', () => {
        const vm = SRC('view/view-model.ts');
        // `[WXG-T-614]` 失败面板改稿面木牌（View/VM 下沉）⇒ 它的遮罩消费点搬到 timeout-view，
        // 本门跟着穷尽到新文件（⛔ 不只调低计数把消费点漏掉）。
        const to = SRC('view/timeout-view.ts');
        const frameSites = vm.match(/drawModalFrame\(builder, \{/g) ?? [];
        const scrimSites = vm.match(/drawModalScrim\(builder, UI_SCRIM\.canvas, UI_SCRIM\.alpha\)/g) ?? [];
        const timeoutScrimSites = to.match(/drawModalScrim\(builder, UI_SCRIM\.canvas, UI_SCRIM\.alpha\)/g) ?? [];
        const settingsSites = vm.match(/scrimAlpha: UI_SCRIM\.settingsAlpha \* t/g) ?? [];
        const panelAlphaSites = vm.match(/scrimAlpha: UI_SCRIM\.alpha/g) ?? [];
        const debugOverlay = SRC('view/debug-layer.ts').match(/scrimFill\(UI_SCRIM\.canvas, 0\.7\)/g) ?? [];
        // 收拢后对局面板侧⛔ 不得再出现硬拼 rgba（RGB 单源 = ui-theme::UI_SCRIM.canvas）。
        expect(vm).not.toMatch(/rgba\(\$\{PANEL_SCRIM_RGB/);
        expect(to).not.toMatch(/rgba\(/);

        // `[WXG-T-1170]` 暂停改木板位图腿 ⇒ `drawModalFrame` 消费点 2→1（仅剩购买确认）；
        // `[WXG-T-1209]` 包 C 购买确认拆腿（`drawModalFrame` ⇒ `drawModalScrim` + `drawDialogPlate`，
        // 同参零漂移，蒙版语义保留 spec §5）⇒ 消费点 1→0；遮罩穷尽总数不变（3 = 3，台账随迁形态）。
        expect(frameSites.length).toBe(0);
        // 冲刺结算 / 全通关（包 C 后仍显式直调，Task 4 迁模版时上收路由）= 纯遮罩；底板构成不同，不并入纸面板
        // `[WXG-T-1222]` 包 3 Task 4：sprint-settle / finish 迁模版时撤内联 `drawModalScrim`
        //（遮罩上收 `{name}:scrim` 路由前置容器）⇒ 纯遮罩消费点 3→2→0；穷尽总数不变
        //（台账随迁形态：全部遮罩走路由 scrimAlpha / 平级前置容器）。
        expect(scrimSites.length).toBe(0);
        expect(timeoutScrimSites.length).toBe(0); // 蒙版由路由 scrimAlpha 注入（位图腿不得被容器 Graphics 蒙版罩暗）
        expect(settingsSites.length).toBe(0); // v1.8 起对局面板零设置态；唯一设置态消费点 = 菜单 meta-view
        expect(panelAlphaSites.length).toBe(0); // `[WXG-T-1209]` 包 C：购买确认拆腿后 frame 常 α 参数退场（暂停已上收路由、过关 v1 缺图腿已清理）
        expect(debugOverlay.length).toBe(1); // DEBUG 覆层已搬入 debug-layer（UI-24）
        // 穷尽：view-model 内不得再有裸 `scrimFill`（全部走 ModalFrame；覆层已上楼）。
        const allScrimFill = vm.match(/scrimFill\(UI_SCRIM\.canvas/g) ?? [];
        expect(allScrimFill.length).toBe(0);
        expect(to.match(/scrimFill\(/g) ?? []).toHaveLength(0);

        // modal-frame 自身也不得硬拼 rgba：遮罩字符串格式唯一真源 = ui-theme::scrimFill。
        const mf = SRC('view/modal-frame.ts');
        expect(mf).toContain('scrimFill(rgb, alpha)');
        expect(mf).not.toMatch(/rgba\(/);

        // 菜单侧：只换 α、⛔ 不洗 RGB（历史 `0,0,0`，与画布侧 `PANEL_SCRIM_RGB` 不同源）。
        // `[WXG-T-1029]` 蒙版消费点随蒙版上收迁到 `ui/ui-root.ts`（meta 弹窗平级前置容器注入）。
        const ur = SRC('ui/ui-root.ts');
        expect(ur).toContain('scrimFill(');
        expect(ur).toContain('UI_SCRIM.overlay');
        const mv = SRC('view/meta-view.ts');
        expect(mv.match(/scrimFill\(/g) ?? []).toEqual([]);
        // WXG-T-420 T7 起页面选择 = `META_PAGES` 表；`[WXG-T-935]` 设置页自持木牌后
        // α 消费点随页面迁走；`[WXG-T-1029]` 再迁 `ui/phase-route-binder.ts`；
        // `[WXG-T-1220]` 收拢为 `dialogRouteScrim('light')`（settings 0.3 声明处，唯一）。
        const binder = SRC('ui/phase-route-binder.ts');
        expect(binder.match(/dialogRouteScrim\('light'/g)?.length).toBe(1);
        const ms = SRC('view/meta-settings-page.ts');
        expect(ms).toContain('COPY_TOKENS.btn_settings_label');
        expect(ms).toContain("from '../config/copy-tokens.js'");
        expect(mv).not.toContain('UI_SCRIM.settingsAlpha');
        expect(ms.match(/UI_SCRIM\.settingsAlpha/g) ?? []).toEqual([]);
        // 默认 α 面板穷尽列举（`[WXG-T-470/471/472]` 批 1；`[WXG-T-501]` 图鉴 / 本地榜下线），
        // 均按 design 取默认 0.5——⛔ 不是放宽：集合式判据约定「只有 settings 下调」不变。
        // `[WXG-T-1220]` 菜单 10 弹窗全走 `dialogRouteScrim`：settings = light，其余 9 条 = normal 0.5。
        const defaultAlphaPages = (binder.match(/'?([\w-]+)'?: \{ name: '[\w-]+', kind: 'modal', \.\.\.dialogRouteScrim\('normal'/g) ?? [])
            .map((site) => site.slice(0, site.indexOf(':')).replace(/'/g, ''))
            .sort();
        // `[WXG-T-1186]` 展厅 / `[WXG-T-1190]` 每日挑战略同取默认 0.5 遮罩档 ⇒ 均在穷尽集（不含 settings 的 0.3 档）。
        // `[WXG-T-1265]` 公告弹窗 / 通用提示弹窗同取 normal 0.5 档 ⇒ 入穷尽集（9→11）。
        expect(defaultAlphaPages).toEqual([
            'announcements', 'daily', 'gallery', 'gallery-card', 'level-detail', 'levels',
            'notice-alert', 'reset-confirm', 'resume-confirm', 'signin', 'skin-confirm', 'skins', 'stamina-empty',
        ]);
        // `[WXG-T-1222]` 包 3：对局 6 条相位面板路由全切 `dialogPhaseRoute`（深蓝灰
        // `DIALOG_SCRIM` × scrimAlphaMul 渐变；旧 `bitmapPhaseRoute` UI_SCRIM 常档退役）。
        expect(binder).toContain("pause: dialogPhaseRoute('pause')");
        expect(binder.match(/: dialogPhaseRoute\('/g)?.length).toBe(6);
        expect(mv).not.toContain('PANEL_SCRIM_RGB'); // 菜单侧遮罩 RGB 恒历史 `0,0,0`，不与画布侧同源
        const theme = SRC('view/ui-theme.ts');
        expect(theme).toContain('canvas: PANEL_SCRIM_RGB');
        expect(theme).toContain('overlay: { r: 0, g: 0, b: 0 }');

        // UI-24/25/50：调试层只剩**一个**出口（UiRoot：可见路由自下而上 → 覆层最后）；
        // 两条腿的视图入口都作为基础页路由的 `draw` 注入 ⇒ 壳内不再有开关或第二份绘制分支。
        const shell = SRC('game/beads-shell.ts');
        expect(shell).not.toContain('UI_ROOT_ENABLED');
        expect(shell).not.toContain('_drawDebugLayer');
        expect(shell).toContain('this._uiRoot.draw(builder, this.play.palette);');
        expect(shell.match(/buildMetaView\(/g) ?? []).toHaveLength(1);
        // WXG-T-420 T9：对局腿不再经 `play.buildRenderModel`，改走组装层 `renderPlayPage`。
        expect(shell.match(/renderPlayPage\(this\.play, b\)/g) ?? []).toHaveLength(1);
        expect(shell).not.toContain('this.play.buildRenderModel(');
        expect(shell.indexOf('new PhaseRouteBinder')).toBeLessThan(shell.indexOf('buildMetaView('));
    });

    // UI-24 验收：菜单腿也能看到性能信息（旧版覆层只在对局 view-model 里）；关时零指令。
    it('调试层：菜单帧开出 fps 覆层，关回去恢复零指令', () => {
        const shell = shellRig(newStorage());
        expect(metaFrame(shell).join('\n')).not.toContain('fps ');

        shell.play.setDebugInfo(true);
        // `[WXG-T-1116]` 覆层默认收起 ⇒ 首帧只有一行「点按展开」，相位标签只在展开态出现。
        // 本用例验「菜单帧带 phase=menu」，先点一下面板展开（命中矩形见 `perfPanelHit`）。
        expect(shell.play.tapDebugPanel(100, DESIGN_H - 23)).toBe(true);
        shell.update(1 / 60);
        const on = metaFrame(shell).join('\n');
        expect(on).toContain('fps ');
        expect(on).toContain('menu');

        shell.play.setDebugInfo(false);
        expect(metaFrame(shell).join('\n')).not.toContain('fps ');
    });

    // WXG-T-1101：debug 第三行带权威盘面珠数，填珠后同步 +1（K-095：先定性「数错/画错」）。
    it('调试层 detail 带当前盘面权威珠数，填珠后同步 +1', () => {
        const harness = boot(newStorage());
        const game = ensurePlaying(harness);
        const out = { enabled: false, frameMs: 0, drawMs: 0, paintCalls: 0, commands: 0, tickMs: 0, engineDrawMs: 0, idleMs: 0, breakdown: { vectorMs: 0, blitMs: 0, textMs: 0, scopeMs: 0, vectorCalls: 0, blitCalls: 0, textCalls: 0 }, phase: '', level: '', detail: '', expanded: false, debugFlags: 0 };

        game.debugState(out, false);
        const before = game.grid.filledCount;
        expect(out.detail).toContain(`beads ${before}`);

        const placed = fillRow(game, 1);
        expect(placed).toBe(1);
        game.debugState(out, false);
        expect(out.detail).toContain(`beads ${game.grid.filledCount}`);
        expect(game.grid.filledCount).toBe(before + placed);
    });

    // 菜单 overlay 判定面 = overlay 打开期间：仅 settings 读下调 α，signin 仍 0.5（真 shell 渲染链）。
    // ⚠ EP12-S6（Q5①）：`open-levels` 钮已从菜单版面摘除 ⇒ 本例不再能由菜单腿驱动 levels overlay；
    //   其 `rgba(0,0,0,0.5)` 分支仍由上方**静态穷尽门**（meta-view 含该字面）钉住，不因此漏网。
    it('菜单 overlay 判定面 = overlay 打开期间：仅 settings 读下调 α，signin 仍 0.5（真 shell 渲染链）', () => {
        const shell = shellRig(newStorage());
        expect(shell.screen).toBe('menu');
        // 主菜单（无 overlay）⇒ 不得有全屏 scrim（阳性对照的另一端）。
        // EP12-S6：主菜单现为橱窗作品墙 ⇒ 本断言同时钉住「框/纸底不是 scrim、也不压暗菜单」。
        // `[WXG-T-1220]` 菜单路由遮罩统一深蓝灰 `DIALOG_SCRIM.rgb`（= `PANEL_SCRIM_RGB`）。
        expect(scrimAlphas(metaFrame(shell), `${PANEL_SCRIM_RGB.r},${PANEL_SCRIM_RGB.g},${PANEL_SCRIM_RGB.b}`)).toEqual([]);

        for (const [action, expectAlpha] of [
            ['open-settings', SETTINGS_SCRIM_ALPHA],
            // 2026-10-13 §5.1b 第三批：签到入口随底部纸钮退役（信箱实装前不可达）⇒ 菜单腿不再能驱动
            // signin overlay；其 `rgba(0,0,0,0.5)` 分支与 `levels` 同由上方**静态穷尽门**钉住（同 Q5① 先例）。
        ] as const) {
            shell.tapMeta(2, 2); // 先归位（back 由下一轮显式点击）
            const c = metaCenter('none', action);
            expect(shell.tapMeta(c.x, c.y)).toBe(true);
            shell.update(0.25); // `[WXG-T-1220]` 弹入走完 ⇒ 遮罩乘子到满浓度
            const alphas = scrimAlphas(metaFrame(shell), `${PANEL_SCRIM_RGB.r},${PANEL_SCRIM_RGB.g},${PANEL_SCRIM_RGB.b}`);
            expect(alphas.length, `${action} 应有一枚全屏 scrim`).toBe(1);
            expect(alphas[0]).toBeCloseTo(expectAlpha, 10);
            // 设置页已删「返回」钮（2026-11-14 Figma 同步）：关闭 = 右上 ✕。
            const back = shell.overlay === 'settings' ? metaCenter('settings', 'close-settings') : metaCenter(shell.overlay, 'back');
            expect(shell.tapMeta(back.x, back.y)).toBe(true);
            expect(shell.overlay).toBe('none');
        }
    });
});

// ═════════════════ 菜单设置 overlay 行4 两钮（S9 内容单源 · §8-14/16/19 菜单入口腿）

const SHELL_META_KEY = 'wxgame.beads.test.s211-s5.meta';

function shellRig(storage: Storage): BeadsShell {
    let now = 1_700_000_000_000;
    const platform = new NodePlatform({ width: 750, height: 1334, pixelRatio: 2 });
    const services: GameServices = {
        events: new EventBus<EventMap>(),
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('beads-s5-shell-seed'),
        viewport: new Viewport(750, 1334),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const shell = createBeadsShell({ clock: () => now, metaKey: SHELL_META_KEY, play: { saveKey: SAVE_KEY } });
    shell.init(services);
    return shell;
}

function metaFrame(shell: BeadsShell): string[] {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    return serialize(builder.end());
}

function metaCenter(overlay: Parameters<typeof metaLayout>[0], id: MetaAction): { x: number; y: number } {
    const b = metaLayout(overlay).buttons.find((btn) => btn.id === id)!;
    return { x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2 };
}

/**
 * 设置单列 cell：超出可视窗的行（第 6 行起）先上滚（`setSettingsScroll`）再点；返回屏上点。
 * 绘制 = box + scroll，命中 = 点 − scroll（与 `hitTestMeta` 同口径）。
 */
function settingsRowPoint(shell: BeadsShell, id: MetaAction): { x: number; y: number } {
    const box = settingsContentButtons().find((b) => b.id === id)!.box;
    const vp = settingsContentViewport();
    const cy = box.y + box.h / 2;
    const scroll = Math.max(0, Math.min(settingsScrollMax(), vp.y + vp.h / 2 - cy));
    shell.setSettingsScroll(scroll);
    return { x: box.x + box.w / 2, y: cy + scroll };
}

describe('菜单设置 overlay 设置钮族 · S9 §8-14/16/19（内容单源）+ ux §4「设置 overlay」行', () => {
    it('15 钮 = 单列 15 行：三枚选择器钮各恰一次，行距 150（138 + 12）、同列、不超木牌', () => {
        const buttons = metaLayout('settings').buttons;
        // 固定 chrome（在线导入 / 右上 ✕）+ 牌外四条关闭带不属内容列表：
        // `dismiss-settings` 四条同 id ⇒ 必须先剔，否则「每钮唯一」断言被贴边带误伤。
        const grid = buttons.filter(
            (b) => b.id !== 'studio-import' && b.id !== 'close-settings' && b.id !== 'dismiss-settings',
        );
        const ids = grid.map((b) => b.id);
        expect(new Set(ids).size).toBe(ids.length); // 每钮唯一
        expect(ids.filter((i) => i === 'cycle-bead-style').length).toBe(1);
        expect(ids.filter((i) => i === 'cycle-bead-size').length).toBe(1);
        // `[WXG-T-943]` 用户令「设置里面皮肤选项不需要」⇒ `cycle-skin` 行退场（换肤唯一入口 = 顶栏装扮馆）。
        expect(ids.filter((i) => i === 'cycle-skin').length).toBe(0);
        expect(ids.filter((i) => i === 'toggle-ghost-symbol').length).toBe(1); // WXG-T-934 由暂停面板迁入

        expect(grid.length).toBe(15); // 8 旧钮 + Debug + 幽灵符号 + 试玩全开（[WXG-T-1151]）+ 智能续选（[WXG-T-1265]）+ 玩家昵称 + 咪豆双套（[WXG-T-1265]；P3-C4 索引 11 插 cycle-cat-style）+ 重置游戏行 ⇒ 单列 15 行
        const xs = new Set(grid.map((b) => b.box.x));
        expect(xs.size).toBe(1); // 单列 ⇒ 同一 x
        const rows = grid.map((b) => b.box.y); // 自上而下（y 递减）
        const gaps = rows.slice(1).map((y, i) => rows[i]! - y);
        expect(new Set(gaps).size).toBe(1); // 行距等差
        expect(gaps[0]).toBe(150);
        for (const b of grid) expect(b.box.h).toBe(138); // 行高 = Figma cell 138
        // 重置游戏位于末行（第 15 行），可视窗外需先滚；列表总高超窗高 ⇒ 可滚。
        expect(grid[grid.length - 1]!.id).toBe('reset-game');
    });

    it('[WXG-T-936] 右上 ✕ / 点木牌外空白 ⇒ 关设置；牌内空白不关', () => {
        const shell = shellRig(newStorage());
        const open = metaCenter('none', 'open-settings');
        expect(shell.tapMeta(open.x, open.y)).toBe(true);
        expect(shell.overlay).toBe('settings');
        expect(shell.tapMeta(375, 1200), '牌下方').toBe(true);
        expect(shell.overlay).toBe('none');

        expect(shell.tapMeta(open.x, open.y)).toBe(true);
        expect(shell.tapMeta(10, 700), '牌左侧').toBe(true);
        expect(shell.overlay).toBe('none');

        expect(shell.tapMeta(open.x, open.y)).toBe(true);
        expect(shell.tapMeta(622, 1121), '右上 ✕').toBe(true);
        expect(shell.overlay).toBe('none');
    });

    it('点按走 shell default → applySettingsAction：档位变、每次恰写 play 档 1 次、循环长度 = 运行时注册数', () => {
        const { storage, log } = spyStorage(newStorage());
        const shell = shellRig(storage);
        const c = metaCenter('none', 'open-settings');
        expect(shell.tapMeta(c.x, c.y)).toBe(true);
        expect(shell.overlay).toBe('settings');

        const before = log.filter((e) => e.key === SAVE_KEY).length;
        const seen: string[] = [shell.play.beadStyle];
        const point = settingsRowPoint(shell, 'cycle-bead-style');
        for (let step = 1; step <= IDS.length; step++) {
            const writes = log.filter((e) => e.key === SAVE_KEY).length;
            expect(shell.tapMeta(point.x, point.y)).toBe(true);
            expect(shell.play.beadStyle).toBe(IDS[step % IDS.length]);
            seen.push(shell.play.beadStyle);
            expect(log.filter((e) => e.key === SAVE_KEY).length - writes).toBe(1); // §8-14 恰写 1 次
        }
        expect(seen).toEqual([...IDS, IDS[0]]); // 循环长度 = 注册数（§8-19 菜单入口腿）
        expect(log.filter((e) => e.key === SAVE_KEY).length - before).toBe(IDS.length);

        // 尺寸钮同通道、各写各字段（§8-16 正交）。
        const sizeBefore = shell.play.beadStyle;
        const p2 = settingsRowPoint(shell, 'cycle-bead-size');
        const w2 = log.filter((e) => e.key === SAVE_KEY).length;
        shell.tapMeta(p2.x, p2.y);
        expect(shell.play.beadSize).toBe('small');
        expect(shell.play.beadStyle).toBe(sizeBefore);
        expect(log.filter((e) => e.key === SAVE_KEY).length - w2).toBe(1);

        // 落盘的即末值（S8 §8-11）。
        const settings = settingsOf(storage);
        expect(settings['beadStyle']).toBe(IDS[0]);
        expect(settings['beadSize']).toBe('small');
    });

    it('文案单源：菜单设置 overlay 逐档标签由 settingsContentLabel 生成，逐档各异且无款数字样', () => {
        // v1.8：设置只剩菜单一个入口 ⇒ 原「菜单 vs 暂停面板」双入口对齐腿退化为单源腿。
        const shell = shellRig(newStorage());
        const open = metaCenter('none', 'open-settings');
        shell.tapMeta(open.x, open.y);
        shell.update(0.25); // `[WXG-T-1220]` 推进 Q 弹弹入（200ms）走完 ⇒ cell 文案稳态落笔
        const menuLabels: string[] = [];
        const point = settingsRowPoint(shell, 'cycle-bead-style');
        const styleHints = new Set(registeredStyleIds().map((id) => `当前：${beadStyleLabel(id)}`));
        for (let step = 0; step < IDS.length; step++) {
            menuLabels.push(labelTexts(metaFrame(shell), '当前：').find((t) => styleHints.has(t)) ?? '');
            shell.tapMeta(point.x, point.y);
        }

        expect(menuLabels.length).toBe(IDS.length);
        for (const label of menuLabels) expect(label.startsWith('当前：')).toBe(true);
        expect(new Set(menuLabels).size).toBe(IDS.length); // 逐档各异 ⇒ 未把某档名写死
        for (const label of menuLabels) expect(label).not.toMatch(/\d+\s*\/\s*\d+|共\s*\d+|\d+\s*款/);
    });
});

// ────────────────── F4 / K-197 · 真宿主形状（DOM 五件套）下的落盘腿

/**
 * 上面那批用例注入的都是 `MemoryStorage`（接口天然合），所以它们**不覆盖**真宿主适配层
 * （判例 K-197：宿主替身全绿 ≠ 真宿主能落盘）。本用例只换**一个变量**：存储换成
 * `WebPlatform` 在假 DOM `localStorage` 上产出的实现，其余驱动链与上面逐字同构
 * （v1.8 起设置走唯一受理点 `applySettingsAction`，与菜单 overlay 点击同链）。输入路由本身不归本腿管。
 */
describe('F4 · web 宿主形状下设置真落盘，且跨宿主实例可读回（模拟刷新）', () => {
    it('拨「音乐」⇒ 真宿主 set 恰 1 次写进 DOM 存储，新 WebPlatform 实例读回同值', () => {
        const dom = new Map<string, string>();
        const setCalls: string[] = [];
        const g = globalThis as unknown as { localStorage?: unknown };
        g.localStorage = {
            getItem: (k: string) => (dom.has(k) ? dom.get(k)! : null),
            setItem: (k: string, v: string) => {
                setCalls.push(k);
                dom.set(k, v);
            },
            removeItem: (k: string) => void dom.delete(k),
            key: (i: number) => [...dom.keys()][i] ?? null,
            get length() {
                return dom.size;
            },
            clear: () => dom.clear(),
        };
        try {
            const storage = new WebPlatform().createStorage();
            const game = enterPaused(boot(storage));
            expect(settingsOf(storage)['bgmMuted']).toBe(false);

            const writesBefore = setCalls.length;
            game.applySettingsAction('toggle-bgm');

            // §8-14「恰写档 1 次」在真宿主形状上的同口径：只写本档键一次。
            expect(setCalls.slice(writesBefore)).toEqual([SAVE_KEY]);
            expect(settingsOf(storage)['bgmMuted']).toBe(true);
            // 落盘的不只是内存里的包装对象：DOM 字节里就是新值。
            const doc = JSON.parse(dom.get(SAVE_KEY)!) as { settings: Record<string, unknown> };
            expect(doc['settings']['bgmMuted']).toBe(true);
            // 「刷新」= 换一个全新 web 宿主实例读同一份 DOM。
            expect(settingsOf(new WebPlatform().createStorage())['bgmMuted']).toBe(true);
        } finally {
            delete g.localStorage;
        }
    });
});
