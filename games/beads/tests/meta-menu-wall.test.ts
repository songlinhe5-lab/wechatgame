/**
 * WXG-T-269-S6 · 子单 T-2A — EP12-S6 主菜单「拼豆小铺」**工程垂直切片**
 * ─────────────────────────────────────────────────────────────────────────────
 * 判据真源（⛔ 本文件零新判据、零新数值，全部为既有判据的机械复算）：
 *  - `production/epics/epics-beads-ep12.md` **§73–§78**：S6 验收①–⑦ + In/Out；
 *  - `games/beads/design/art/proposals/ui-style-redesign/menu-architecture.md` §5.1（版面）/ §5.4（三条硬口径）
 *    / §6（文案令牌）/ §7.4（P-5 次级行溢出）/ §8；
 *  - `games/beads/design/art/proposals/ui-style-redesign/level-difficulty.md` **§5.2 九关墙序**
 *    配置文件恒等序 `L1→L2→…→L9`（2026-10-10 用户裁定 #2 · 退役 EP12-S6 DI 升序 ⇒ 槽 i = 关索引 i）；
 *  - `games/beads/design/art/proposals/ui-style-redesign/tokens.md` §1（色）/ §5（字级）/ §7（对外称名）；
 *  - `docs/architecture/control-manifest.md` L4（零 RNG）/ L5（视图不持状态）/ §2（热路径零分配）。
 *
 * 本批边界（= S6 Out，⛔ 不在这里长）：珠拼 `beadText`、作品格缩略渲染、橱窗美术细案 ⇒ **T-2B**；
 * `ux-spec §4` 回写 ⇒ T-4。本文件只钉**纯工程可证面**。
 *
 * ⚠ **T-2B 进场后的口径刷新**（本文件同步改写，⛔ 不得留旧判据假绿）：
 *  - 「菜单帧只有容器图元（`line/rect/text`）」翻转为「容器族 + **珠体族**（每珠恒 7 命令）」；
 *  - 「格内编号文本」退场 ⇒ 陈列序的机械证据改为**缩略 oracle 对照**（把期望关的 `pattern` 聚合表
 *    单独画进干净 builder，与该格实测图元序列逐条 `deepEqual` ⇒ 同时钉住**位置与色**，比读编号更强）；
 *  - 「招牌 = `MENU_TITLE_Y` 处的 64px 文字」翻转为「招牌 = `beadText` 珠拼（文字令牌退居回落臂）」；
 *  - 「零新 hex」值域从 `DEFAULT_PALETTE` 扩为 `DEFAULT_PALETTE` ∪ **在册珠色族**（base + 七端点）。
 * 珠拼专属判据（位表行主序/反位探针、≤25 硬上限、三档差分实测）住
 * `menu-signage-beadtext.test.ts` / `menu-thumb-primitives.test.ts`（K-6 台账门禁已随锚定档唯一退场）。
 * [WXG-T-280] 第十四批静态档版面整体退场：主菜单 = 锚函数链唯一几何，顶栏/门楣牌逐机坐标钉
 * 与 §5.1b 落位表用例随之删除；逐机版面验收改由 `menu-anchors.test.ts` 表驱动钉不变式。
 *
 * 测试器口径：本仓 `tests/*.test.ts` = **vitest**（`pnpm -r run test`，已在 `pnpm run verify` 内），
 * 非 `node:test`；任务单「node --test 读数」按本仓惯例解读为「单测读数」。
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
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
    type DrawCommand,
    type EventMap,
    type GameServices,
} from '@wxgame/framework';
import { NodePlatform } from '../../../packages/framework/src/platform/node.js';
import { createBeadsShell, type BeadsShell } from '../src/game/beads-shell.js';
import { defaultBeadsMeta } from '../src/game/meta-save-schema.js';
import { defaultBeadsSave } from '../src/game/save-schema.js';
import { LEVELS } from '../src/config/levels.js';
import { ARCS } from '../src/config/arcs.js';
import { difficultyOf } from '../src/game/difficulty.js';
import { COPY_TOKENS } from '../src/config/copy-tokens.js';
import { buildMetaModal, buildMetaView, hitTestMeta, metaLayout, type MetaViewData } from '../src/view/meta-view.js';
import { label } from '../src/view/meta-widgets.js';
import { settingsScrollMax, settingsToggleHitBox } from '../src/view/settings-content.js';
import { rankPanelLayout } from '../src/systems/rank-panel.js';
import { drawBeadFace, levelThumbCells, levelThumbInkBounds, SIGN_INK_COLOR_IDX } from '../src/view/menu-signage.js';
import { drawFilledBead, drawTargetTile, type FilledBeadOptions } from '../src/view/bead-render.js';
import { DEBUG_OUTLINE_TILE_HEX, DEFAULT_PALETTE, DEMO_BEAD_INKS, beadDimInksFor, beadFadedInksFor, beadGrayInksFor, beadInksFor } from '../src/view/palette.js';
import {
    BEAD_GAP,
    DESIGN_H,
    DESIGN_W,
    MENU_MOUNT,
    MENU_V2,
    PANEL_IN_MS,
    THUMB_MATRIX_N,
    WALL_CAPACITY,
    WALL_CELL,
    WALL_COLS,
    WALL_GAP,
    WALL_ROWS,
    LEVEL_SELECT_GEO,
} from '../src/config/tuning.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
/** 网格总高（与视图同源算式，测试内自算 ⇒ ⛔ 不依赖视图私有量；验收⑥ 结构面用）。 */
const GRID_H = WALL_ROWS * WALL_CELL + (WALL_ROWS - 1) * WALL_GAP;
/** `[WXG-T-1033]` debug框高 = 玻璃裁切顶 ↔ 台面接触线（y-up；= 豆面可用高 374）。 */
const AVAIL_TEST = MENU_V2.art.y + MENU_V2.art.h - MENU_V2.clip.y;
/** 源码级静态门用（判例 = `bead-style-settings.test.ts::SRC`）。 */
function SRC(rel: string): string {
    return readFileSync(resolve(ROOT, '..', 'src', rel), 'utf8');
}
/**
 * **去注释**后的源码（负面门专用）：史证注释里合法存在旧字面（如「旧 `'拼豆'` 已退」），
 * 不得因此把「代码里已不再有该字面」的门误红。
 */
function CODE(rel: string): string {
    return SRC(rel)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
}

const START = 1_700_000_000_000;
const META_KEY = 'test.t269s6.meta';
const PLAY_KEY = 'test.t269s6.play';

/** 九关墙序 = 配置文件恒等序（关号 = 索引+1；2026-10-10 #2 退役 EP12-S6 DI 升序）。 */
const WALL_ORDER_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
/** 换盘前 DI 升序（oracle 值）；仅作「⛔ 不得退回按 DI 重排」的反例基线。 */
const LEGACY_DI_ORDER = [6, 1, 8, 2, 5, 4, 3, 7, 9] as const;
/** maxUnlocked=1 时唯一已解锁关 = L1（id 1）；恒等序 ⇒ 墙槽 = 0。 */
const L1_SLOT = WALL_ORDER_IDS.indexOf(1);

interface Rig {
    readonly shell: BeadsShell;
    /** 真框架服务（真指针用例经 `input` / `viewport` 投递屏幕坐标）。 */
    readonly services: GameServices;
    readonly overlayEvents: unknown[];
    readonly emitted: () => string[];
    readonly emitTo: (topic: string) => void;
    readonly staminaOf: () => number;
}

/**
 * 真框架服务 + 假钟 + 隔离存档。**`maxUnlocked` 可播种**：整墙陈列序只有在多关已解锁时
 * 才可观测（未解锁格按 §5.4 口径 2 画虚线空槽、不写编号）。
 */
function rig(opts: { maxUnlocked?: number; initialScreen?: 'play' | 'menu' } = {}): Rig {
    let now = START;
    const platform = new NodePlatform({ width: DESIGN_W, height: DESIGN_H, pixelRatio: 2 });
    const storage = platform.createStorage();
    if (opts.maxUnlocked !== undefined) {
        storage.set(PLAY_KEY, JSON.stringify({ ...defaultBeadsSave(), maxUnlockedLevel: opts.maxUnlocked }));
    }
    storage.set(META_KEY, JSON.stringify({ ...defaultBeadsMeta(), staminaCur: 8 }));
    const events = new EventBus<EventMap>();
    const overlayEvents: unknown[] = [];
    (events as unknown as { on: (t: string, cb: (p: unknown) => void) => void }).on('meta:overlay', (p) =>
        overlayEvents.push(p),
    );
    // 事件采集（验收⑦）：shadow `emit`，把两腿（总线内部 `this.emit` / 外部 `services.events.emit`）都走同一入口。
    const topics: string[] = [];
    const bus = events as unknown as { emit: (t: string, p: unknown) => void };
    const origEmit = bus.emit.bind(bus);
    bus.emit = (t: string, p: unknown): void => {
        topics.push(t);
        origEmit(t, p);
    };
    const services: GameServices = {
        events,
        input: new InputManager(),
        audio: new AudioScheduler(new NullAudioBackend()),
        storage,
        rng: createRng('t269s6-seed'),
        viewport: new Viewport(DESIGN_W, DESIGN_H),
        assets: new NullAssetProvider(),
        platform: platform.info,
        rewardedAd: platform.createRewardedAdProvider(),
    };
    const shell = createBeadsShell({
        clock: () => now,
        metaKey: META_KEY,
        play: { saveKey: PLAY_KEY },
        ...(opts.initialScreen ? { initialScreen: opts.initialScreen } : {}),
    });
    shell.init(services);
    return {
        shell,
        services,
        overlayEvents,
        emitted: () => [...topics],
        emitTo: (t: string) => bus.emit(t, {}),
        staminaOf: () => shell.meta!.stamina,
    };
}

/** 走真渲染链（shell.buildRenderModel ⇒ buildMetaView），不手搜视图入参。 */
function frameOf(shell: BeadsShell): readonly DrawCommand[] {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    shell.buildRenderModel(builder);
    return builder.end().commands;
}
/** 菜单帧（shell 默认在菜单、`overlay = 'none'`）。 */
function menuFrame(shell: BeadsShell): readonly DrawCommand[] {
    return frameOf(shell);
}
/**
 * Boss 图位热区（`[WXG-T-281]` 白卡退场：点 Boss 图进选关 ⇒ 图位 = 菜单唯一选关入口，`id = 'open-levels'`）。
 * `[WXG-T-281]` 传入 shell ⇒ 用其 init 实锚（与 `tapMeta` 同源）；缺省走默认档只供结构/几何断言。
 */
function cardBox(shell?: BeadsShell) {
    return anchoredLayout(shell).buttons.find((b) => b.id === 'open-levels')!;
}
/** 锚定档主菜单版面：有 shell ⇒ 实锚；无 ⇒ 模块级默认档（⛔ 不混用两档坐标去 tap 另一档热区）。 */
function anchoredLayout(shell?: BeadsShell) {
    return metaLayout('none', WALL_ROWS, shell?.menuAnchors);
}
/** 把 shell 推进 `levels` overlay（点走马灯卡 ⇒ 墙所在屏）。 */
function openLevels(shell: BeadsShell): void {
    const c = centerOf(cardBox(shell).box);
    expect(shell.tapMeta(c.x, c.y), '卡 = 可点入口').toBe(true);
    expect(shell.overlay).toBe('levels');
    // `[WXG-T-314]` 进页淡入 200ms（ux §5）⇒ 墙格帧断言前先推进到静息（多给一帧防浮点差）。
    const steps = Math.ceil(PANEL_IN_MS / 1000 / (1 / 60)) + 1;
    for (let i = 0; i < steps; i += 1) shell.update(1 / 60);
}
/** **选关页帧**（先点卡开 overlay ⇒ 墙格内容在此可观测）。 */
function levelsFrame(shell: BeadsShell): readonly DrawCommand[] {
    openLevels(shell);
    return frameOf(shell);
}

/**
 * 作品墙格（墙下移 `levels` overlay 后住这里 ⇒ 与菜单共用同一 `levelsLayout` 几何）。
 * ⚠ EP13-S2 起**集合源已换**：墙 = 本大关清单（`arcs.ts::levelRefs` 展开），不再全量墙。
 * 本池恰 1 大关且清单含全池 ⇒ 本文件原断言**数值不变**（如实保留，不造假形）；集合源换形
 * 的真判据（池 12 > 清单 9 反例臂）在 `arc-level-select.test.ts`。
 */
function wallCells() {
    return metaLayout('levels').buttons.filter((b) => b.id === 'pick-level');
}

function centerOf(box: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/** 同上，但成 tuple（供 `tapMeta(x, y)` / `hitTestMeta` 展开）。 */
function centerTuple(box: { x: number; y: number; w: number; h: number }): [number, number] {
    const c = centerOf(box);
    return [c.x, c.y];
}

/**
 * full 档珠块边 = min(槽宽/墨列, 槽高/墨行) − 缝（`drawBeadFace` 同式复算，含缝压缩
 * 分支）。`[WXG-T-613]` full 档块边**依关而变** ⇒ 反读无法按单一块宽过滤（旧 `THUMB_BLOCK`
 * 常量口径退场）；且 levels 帧背景透出的走马灯 Boss 珠拼（30×30 盘，块边 10.47）横跨墙区，
 * 会落进部分格的图案槽矩形 ⇒ 须按**期望块边**机械排除。
 * `[WXG-T-1055]` 选关格改按**有墨包围盒** contain-fit（L9 pitch 3.3→4.13）⇒ 复算腿同源取墨界跨度。
 */
function thumbMetrics(level: (typeof LEVELS)[number]): { pitch: number; block: number } {
    const a = LEVEL_SELECT_GEO.cellArt;
    const bounds = levelThumbInkBounds(level);
    const spanCols = bounds === undefined ? level.cols : bounds.maxC - bounds.minC + 1;
    const spanRows = bounds === undefined ? level.pattern.length : bounds.maxR - bounds.minR + 1;
    const pitch = Math.min(a.imageW / spanCols, a.imageH / spanRows);
    const gap = pitch < BEAD_GAP * 2 ? pitch * 0.4 : BEAD_GAP;
    return { pitch, block: pitch - gap };
}

/**
 * 盘面珠/色块的**空间签名**（`[WXG-T-502]`：缩略只画盘面 ⇒ 一格一颗；`[WXG-T-620]` 块够大时
 * 一格 = `drawFilledBead` 的**底 rect**（facet-4 首层，边长 = pitch × `diameterRatio`），
 * 超大盘回退方块）。
 * `[WXG-T-613]` 双口径过滤：**图案槽矩形内**（缩略珠恒落 `cellArt` 图案槽，格框外
 * 的走马灯珠拼不捞）+ **期望珠径/块边**（槽内误入的背景珠尺寸不同 ⇒ 排除）。
 * `[WXG-T-620]` 珠体边长 > 格距（交叠）⇒ 盘面边缘一排的底 rect 会越出槽框 `(edge−pitch)/2`，
 * 过滤边界同步外扩该悬挑量，否则整排边缘珠被漏掉（oracle 与实测同滤 ⇒ 会双盲失配）。
 */
function beadSignatureIn(
    cmds: readonly DrawCommand[],
    box: { x: number; y: number; w: number; h: number },
    level: (typeof LEVELS)[number],
): string {
    const a = LEVEL_SELECT_GEO.cellArt;
    const { block } = thumbMetrics(level);
    // `[WXG-T-952]` 选关格走 flat 纯色腿 ⇒ 恒按**方块边**过滤（不再有珠体/交叠悬挑）。
    const edge = block;
    const overhang = 0;
    const ix0 = box.x + a.imageLeft;
    const iy0 = box.y + (box.h - a.imageTopDown - a.imageH);
    return cmds
        .filter((k) => {
            if (k.kind === 'circle') {
                const c = k as { x: number; y: number; r: number };
                return c.x - c.r >= ix0 && c.x + c.r <= ix0 + a.imageW &&
                    c.y - c.r >= iy0 && c.y + c.r <= iy0 + a.imageH &&
                    Math.abs(c.r * 2 - edge) < 0.02;
            }
            if (k.kind !== 'rect') return false;
            const c = k as { x: number; y: number; w: number; h: number };
            return c.x >= ix0 - overhang && c.x + c.w <= ix0 + a.imageW + overhang &&
                c.y >= iy0 - overhang && c.y + c.h <= iy0 + a.imageH + overhang &&
                Math.abs(c.w - edge) < 0.02 && Math.abs(c.w - c.h) < 0.02;
        })
        .map((k) => {
            if (k.kind === 'circle') {
                const c = k as { x: number; y: number; r: number; fill?: string };
                return `${c.x}|${c.y}|${c.r}|${c.fill ?? ''}`;
            }
            const c = k as { x: number; y: number; w: number; h: number; fill?: string };
            return `${c.x}|${c.y}|${c.w}|${c.h}|${c.fill ?? ''}`;
        })
        .join('\n');
}

/**
 * 把**期望关**的缩略单独画进干净 builder ⇒ 与该格实测序列逐条对撞（⛔ 不读屏上文字反推关号）。
 * `[WXG-T-952]` 选关格 = **flat 纯色腿**（色板基础色方块）⇒ oracle 与 `drawLevelSelectCell`
 * 同参复算 `drawBeadFace(..., flat=true)`；旧「完整豆面」口径退场（K-053）。
 */
function thumbOracle(level: (typeof LEVELS)[number], box: { x: number; y: number; w: number; h: number }): string {
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    builder.begin();
    const a = LEVEL_SELECT_GEO.cellArt;
    drawBeadFace(builder, level, box.x + a.imageLeft, box.y + (box.h - a.imageTopDown - a.imageH), a.imageW, a.imageH, DEFAULT_PALETTE, undefined, undefined, undefined, 'center', true);
    return beadSignatureIn(builder.end().commands, box, level);
}

/**
 * 按实测缩略反读每格是哪一关（oracle 命中关号；无命中 ⇒ 0，断言会指名哪格失配）。
 * 实读过滤边随候选关走（full 档块边依关而变 ⇒ 每关各按其块边滤一遍）。
 * 本池九关的缩略签名两两不同（由下节「阳性对照」例钉死 ⇒ 本反读无歧义）。
 */
function levelIdByThumb(cmds: readonly DrawCommand[], cell: { box: { x: number; y: number; w: number; h: number } }): number {
    for (let i = 0; i < LEVELS.length; i++) {
        const sig = beadSignatureIn(cmds, cell.box, LEVELS[i]!);
        if (sig !== '' && sig === thumbOracle(LEVELS[i]!, cell.box)) return i + 1;
    }
    return 0;
}

/** 格内盘面色块数（= 缩略实际画出的块；未解锁 / 越界槽必为 0）。恒等序：槽 i = 关索引 i。 */
function beadsInCell(cmds: readonly DrawCommand[], cell: { box: { x: number; y: number; w: number; h: number }; slot?: number }): number {
    const lv = cell.slot === undefined ? undefined : LEVELS[cell.slot];
    if (lv === undefined) return 0;
    return beadSignatureIn(cmds, cell.box, lv).split('\n').filter((s) => s.length > 0).length;
}

/** 格内星带文本数（★/☆ 串）——四通道之一；锁格也显示 ☆☆☆（WXG-T-606 用户令）。 */
function starTextIn(cmds: readonly DrawCommand[], cell: { box: { x: number; y: number; w: number; h: number } }): number {
    const b = cell.box;
    return cmds.filter(
        (k) =>
            k.kind === 'text' &&
            /^[★☆]+$/.test(String((k as { text?: string }).text ?? '')) &&
            (k as { x: number }).x >= b.x &&
            (k as { x: number }).x <= b.x + b.w &&
            (k as { y: number }).y >= b.y &&
            (k as { y: number }).y <= b.y + b.h,
    ).length;
}

/** 格内虚线（`slot_dashed`）段数——「虚线空槽」的机械证据。 */
function dashedSegmentsIn(cmds: readonly DrawCommand[], cell: { box: { x: number; y: number; w: number; h: number } }): number {
    const b = cell.box;
    return cmds.filter(
        (k) =>
            k.kind === 'line' &&
            k.stroke === DEFAULT_PALETTE.slotDashed &&
            k.x1 >= b.x &&
            k.x1 <= b.x + b.w &&
            k.x2 >= b.x &&
            k.x2 <= b.x + b.w &&
            k.y1 >= b.y &&
            k.y1 <= b.y + b.h,
    ).length;
}

describe('EP12-S6 前置 · 关表与 DI 真源（S5 消费面，⛔ 不复算公式）', () => {
    it('关号 = 索引+1（陈列序在本池无二义：视图显示的 `索引+1` 即 `id`）', () => {
        expect(LEVELS.map((lv) => lv.id)).toEqual(LEVELS.map((_, i) => i + 1));
    });

    it('DI 逐关实算且**本池无并列**（⇒ tie-break「关号升序」分支在九关池不可达，诚实登记）', () => {
        const dis = LEVELS.map((lv) => difficultyOf(lv).di);
        expect(new Set(dis).size, dis.join(',')).toBe(dis.length);
    });
});

describe('EP12-S6 Deliverable 2 · 陈列序 = 配置文件恒等序（#2 反转：退役 DI 升序重排）', () => {
    it('选关页九格**缩略逐位复现** §5.2：L1→L2→…→L9（恒等配置序，墙下移 `levels` overlay）', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        const cmds = levelsFrame(r.shell);
        const seq = wallCells()
            .slice(0, LEVELS.length)
            .map((cell) => levelIdByThumb(cmds, cell));
        expect(seq, `实读（oracle 反读） ${seq.join('→')}`).toEqual([...WALL_ORDER_IDS]);
    });

    it('**阳性对照**（K-060）：九关的 5×5 聚合表**两两不同** ⇒ 上一例的 oracle 反读不可能是“恒等空断言”', () => {
        // ⚠ 拿**归一化聚合表**（r,c,colorIdx 三元组）比，⛔ 拿屏上坐标比（坐标含格位 ⇒ 必然 81 个皆不同，断言无意义）。
        // 互异域 = 首九关（oracle 反读只扫墙上前九格 ⇒ 只需九关签名互异）。全池 207 关⛔ 不作互异判据：
        // WXG-T-1325 R3 金样挪用期 L00005←L00066 同面（5×5 桶多数色同）属预期过渡态，待 L00066 换桃子自然消解。
        const sigs = new Set<string>();
        for (const lv of LEVELS) {
            const cells = levelThumbCells(lv, THUMB_MATRIX_N);
            expect(cells.length, `L${lv.id} 缩略不得为空表（本池九关均有色块）`).toBeGreaterThan(0);
            if (lv.id <= 9) sigs.add(cells.join(','));
        }
        expect(sigs.size, '九关聚合表互异 ⇒ 错映射必失配').toBe(9);
    });

    it('**反例锁**（反转）：⛔ 不得退回 EP12-S6「按 DI 升序重排」（基线 = 换盘前 oracle 序）', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        const cmds = levelsFrame(r.shell);
        const seq = wallCells()
            .slice(0, LEVELS.length)
            .map((cell) => levelIdByThumb(cmds, cell));
        // 恒等序即正确（上一例「阳性对照」已证九格缩略两两不同 ⇒ 非空断言）。
        expect(seq, '若红 = 陈列又按 DI 重排（#2 反转失效）').toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        expect(seq, '⛔ 不得等于换盘前 DI 升序').not.toEqual([...LEGACY_DI_ORDER]);
    });

    it('**行为腿**：点槽 1 → 落 L2（索引 1），陈列序 = 关索引（恒等配置序）', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        openLevels(r.shell); // 墙下移 `levels` overlay ⇒ 先在选关页点格
        const c = centerOf(wallCells()[1]!.box);
        // `[WXG-T-601]` 二段式：点格 → 关卡详情 → 「开始」才进关。
        expect(r.shell.tapMeta(c.x, c.y), '点格 → 开详情').toBe(true);
        const start = centerOf(metaLayout('level-detail').buttons.find((b) => b.id === 'start-detail')!.box);
        expect(r.shell.tapMeta(start.x, start.y), '详情「开始」→ 进关').toBe(true);
        expect(r.shell.screen).toBe('play');
        expect(r.shell.play.levelIndex, '槽 1 = 关索引 1（L2）').toBe(1);
        expect(r.shell.play.levelIndex + 1).toBe(WALL_ORDER_IDS[1]);
    });

    it('静态门：`MetaButton` 只携 `slot`（关索引在视图侧无从存在）⇒ 回归根因被结构封死', () => {
        const cells = wallCells();
        expect(cells.length).toBe(WALL_CAPACITY);
        for (const b of cells) {
            expect(b.slot, '槽位字段在场').toBeTypeOf('number');
            expect('levelIndex' in b, '⛔ 不得再有 levelIndex').toBe(false);
        }
        expect(CODE('game/beads-shell.ts')).toContain('btn.slot');
        expect(CODE('game/beads-shell.ts'), '旧「按槽当关」取值面必须消失').not.toContain('btn.levelIndex');
    });

    it('热路径：陈列序恒等 ⇒ 运行时零排序（`_rebuildWallSlots` 不再 `.sort(`、每帧腿零分配）', () => {
        const shellSrc = CODE('game/beads-shell.ts');
        const sorts = shellSrc.match(/\.sort\(/g) ?? [];
        expect(sorts.length, '全 shell 零 .sort(（2026-10-10 #2 反转：恒等序无需排序）').toBe(0);
        expect(CODE('view/meta-view.ts'), '视图侧⛔ 不排序').not.toContain('.sort(');
        // 版面缓存同一性（每帧 `metaLayout` 不得新建对象）。
        expect(metaLayout('none')).toBe(metaLayout('none'));
        expect(wallCells()[0]!.box).toBe(wallCells()[0]!.box);
        // 逐帧命令数恒等 ⇒ 无随帧增长的对象/字符串迹象。
        const r = rig({ maxUnlocked: LEVELS.length });
        const lens = [menuFrame(r.shell).length, menuFrame(r.shell).length, menuFrame(r.shell).length];
        expect(lens[1]).toBe(lens[0]);
        expect(lens[2]).toBe(lens[0]);
        // 星级标签走查表（旧每帧 `'★'.repeat(n)` 已收敛）。
        expect(CODE('view/meta-view.ts')).not.toContain("'★'.repeat");
    });
});

describe('EP12-S6 Deliverable 3 · 三条硬口径（§5.4）+ 未解锁零热区（验收⑥）', () => {
    it('口径①：主钮 = **第一个 0 星关**（WXG-T-1288 起与墙格解耦，不受 lastPlayedIndex 影响）', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        openLevels(r.shell); // 墙下移 `levels` overlay ⇒ 格在选关页可点
        const cell = wallCells()[2]!; // 槽 2 = L3 = 索引 2（恒等配置序）
        // `[WXG-T-601]` 二段式：点格 → 详情 → 「开始」。
        r.shell.tapMeta(...centerTuple(cell.box));
        r.shell.tapMeta(...centerTuple(
            metaLayout('level-detail').buttons.find((b) => b.id === 'start-detail')!.box,
        ));
        expect(r.shell.play.levelIndex).toBe(2);
        r.shell.showMenu();
        const start = anchoredLayout(r.shell).buttons.find((b) => b.id === 'start')!;
        const sc = centerOf(start.box);
        expect(r.shell.tapMeta(sc.x, sc.y)).toBe(true);
        expect(r.shell.screen).toBe('play');
        // `[WXG-T-1288]` 主钮目标改「星账推最前未通关」，所有星=0 ⇒ 目标 = 索引 0，与墙格 lastPlayedIndex 无关。
        expect(r.shell.play.levelIndex, '主钮开的是**第一个 0 星关**（0），不是最远访问的槽位 2').toBe(0);
    });

    it('口径②：墙格 = **指定关**（点槽 8 → 详情 → 开始 = L9）', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        openLevels(r.shell); // 墙住 `levels` overlay
        const cell = wallCells()[8]!;
        const c = centerOf(cell.box);
        // `[WXG-T-601]` 二段式：点格只开详情，详情「开始」才进指定关。
        expect(r.shell.tapMeta(c.x, c.y), '点格 → 开详情').toBe(true);
        const start = centerOf(
            metaLayout('level-detail').buttons.find((b) => b.id === 'start-detail')!.box,
        );
        expect(r.shell.tapMeta(start.x, start.y), '详情「开始」→ 进关').toBe(true);
        expect(r.shell.play.levelIndex).toBe(WALL_ORDER_IDS[8]! - 1);
    });

    it('口径③：主菜单入口 = **走马灯卡**（`open-levels`）+ 主钮 + 顶栏三钮（菜单主区⛔ 无墙格泄漏）', () => {
        const ids = new Set(metaLayout('none').buttons.map((b) => b.id));
        expect(ids.has('open-levels'), '§1.3：卡 = 菜单唯一选关入口').toBe(true);
        expect(ids.has('pick-level'), '菜单主区⛔ 不再排墙格（墙下移 overlay）').toBe(false);
        // §5.1b 第三批：信箱 2026-10-22 实装（`open-signin`）；**公告位 2026-10-24 由预留升格为
        // 装扮馆入口 `open-skins`（WXG-T-365 · 提案 P4-甲）**⇒ 顶栏三颗全部注册；
        // 底部次级行整行退役。[WXG-T-280] 锚定档：橱窗卡两侧 ◀▶ 翻页两颗进热区集（落地单 §3）。
        // `[WXG-T-993]` EP15 演示入口 `bot-demo` 进册（菜单 ⇒ 回放页的唯一入口；点按归 shell）。
        // [WXG-T-1186] CTA 右侧展厅纸钮进册 ⇒ 十枚；`[WXG-T-1190]` 每日入口（展厅正上方）⇒ 十一枚；
        // `[WXG-T-1265]` 公告入口（看演示正上方，隐藏态由 shell 门控吞点击）⇒ 十二枚；
        // `[WXG-T-1335 §3.5]` 咪豆热区 `cat-pet`（热区 = catBox，⛔ 非墙格泄漏）⇒ 十三枚。
        expect([...ids].sort()).toEqual(['bot-demo', 'carousel-next', 'carousel-prev', 'cat-pet', 'open-announcements', 'open-daily', 'open-gallery', 'open-levels', 'open-rank', 'open-settings', 'open-signin', 'open-skins', 'start']);
        // 扫面（16×16 步长）：菜单全域可命中的动作集恰等于上面十三枚 ⇒ 无暗道。
        const scanned = new Set<string>();
        for (let x = 0; x <= DESIGN_W; x += 16) {
            for (let y = 0; y <= DESIGN_H; y += 16) {
                const b = hitTestMeta('none', x, y);
                if (b) scanned.add(b.id);
            }
        }
        expect([...scanned].sort()).toEqual(['bot-demo', 'carousel-next', 'carousel-prev', 'cat-pet', 'open-announcements', 'open-daily', 'open-gallery', 'open-levels', 'open-rank', 'open-settings', 'open-signin', 'open-skins', 'start']);
    });

    // EP13-FU-1 换形（旧口径 = 「未解锁格 = 虚线空槽」，~~无🔒字样~~ ⇒ Q15 2026-10-17 改裁**合形**）：
    it('未解锁格 = 锁格合形（灰阵落图案槽 + 星带隐藏 + 无虚线）+ 零热区零事件（墙住 `levels` overlay；`T-611` 星带隐藏）', () => {
        const r = rig(); // maxUnlocked = 1 ⇒ 仅 L1 所在墙槽（恒等序 = 槽 0）已解锁，其余锁
        const before = r.staminaOf();
        const cmds = levelsFrame(r.shell); // 先点卡进选关页 ⇒ 墙格内容可观测
        const eventsBefore = r.overlayEvents.length; // 开页那一次 `meta:overlay` 已记录
        const cells = wallCells();
        const unlocked = cells[L1_SLOT]!;
        expect(levelIdByThumb(cmds, unlocked), `槽 ${L1_SLOT} = L1 已解锁 ⇒ 缩略命中 L1`).toBe(1);
        expect(beadsInCell(cmds, unlocked), '已解锁格有珠').toBeGreaterThan(0);
        expect(dashedSegmentsIn(cmds, unlocked)).toBe(0);
        for (const locked of cells.slice(0, LEVELS.length).filter((c) => c.slot !== L1_SLOT)) {
            const c = centerOf(locked.box);
            expect(r.shell.tapMeta(c.x, c.y), `槽 ${locked.slot} 未解锁 ⇒ 不被消费`).toBe(false);
            expect(beadsInCell(cmds, locked), '未解锁格 = 灰色珠阵落图案槽（Q15 合形 + `T-611` 槽位化，⛔ 不再是空槽）').toBeGreaterThan(0);
            expect(dashedSegmentsIn(cmds, locked), '虚线空槽在墙格路径退场').toBe(0);
            expect(starTextIn(cmds, locked), '锁格星带隐藏（`T-611` 用户令，K-053 旧 ☆☆☆ 留档）').toBe(0);
        }
        expect(r.shell.screen).toBe('menu');
        expect(r.shell.overlay, '点未解锁格不换页').toBe('levels');
        expect(r.staminaOf()).toBe(before);
        expect(r.overlayEvents.length, '零新增事件：未解锁格不发 `meta:*`').toBe(eventsBefore);
        // 未解锁格内⛔ 不出现「未解锁」类**教学文字**（§5.4 0 文字教学）；锁章字「锁」= 既有徽标回落语言（EP13-FU-1）。
        const texts = cmds.filter((k) => k.kind === 'text').map((k) => String((k as { text?: string }).text ?? ''));
        expect(texts.some((t) => t.includes('未解锁') || t.includes('🔒')), texts.join('|')).toBe(false);
    });

    // EP13-FU-1 换形（旧口径 = 「越界槽 = 虚线空槽」）：3×3 = 9 槽与**第一章清单**恰满 ⇒ 第一章无越界槽。
    // 空循环会假绿 ⇒ 本臂改钉「本章不可达」这一事实。⚠ WXG-T-341 v1.21：第二大关清单只 1 关 ⇒ 其 8 余槽 = 锁格，
    // 短清单呈现由 `arc-wall-locked.test.ts`（人为短清单）+ `arc-level-select.test.ts` R1/R2（同闸门臂）覆盖。
    it('越界槽在第一章不可达（容量 9 = 第一章清单 9）；溢出不得误接关（S6 Out 不变）', () => {
        const arc1 = ARCS[0].levelRefs.reduce((s, [from, to]) => s + (to - from + 1), 0);
        const r = rig({ maxUnlocked: LEVELS.length });
        const before = r.staminaOf();
        levelsFrame(r.shell);
        expect(wallCells(), '墙 = 容量格数').toHaveLength(WALL_CAPACITY);
        expect(WALL_CAPACITY, '3×3 容量与第一章清单齐满').toBe(arc1);
        expect(wallCells().slice(arc1), '容量 = 第一章关数 ⇒ 本章无越界槽').toHaveLength(0);
        expect(r.shell.screen).toBe('menu');
        expect(r.staminaOf(), '不可达路径零扣心').toBe(before);
    });

    it('验收⑥：Boss 图位 = **单热区**（图内共一块、图外留白零热区；装饰层不建子钮）[WXG-T-281]', () => {
        const b = cardBox().box;
        // ① 图位内任意点（白板 / 豆画 / 四角）都命中同一块 `open-levels` 热区 ⇒ 图位零子钮。
        for (const [dx, dy] of [
            [6, 6],
            [b.w / 2, b.h / 2],
            [b.w - 6, 6],
            [6, b.h - 6],
        ] as const) {
            expect(hitTestMeta('none', b.x + dx, b.y + dy)?.id, `图位内 (${dx},${dy}) = 选关热区`).toBe('open-levels');
        }
        // ② 图位左/右留白落空（图位宽 325 ≪ 750 ⇒ 两侧各留白 212 / 213）。
        const outside: [number, number][] = [
            [b.x - 30, b.y + b.h / 2],
            [b.x + b.w + 30, b.y + b.h / 2],
        ];
        for (const [x, y] of outside) expect(hitTestMeta('none', x, y), `图位外 (${x},${y})`).toBeNull();
        // ③ 结构面：热区清单里没有任何「整屏 / 整墙」尺寸的对象（图位是唯一大块，尺寸恒 = `MENU_V2.art` 预算）。
        for (const btn of metaLayout('none').buttons) {
            expect(btn.box.w >= DESIGN_W * 0.9 && btn.box.h >= GRID_H, '纸底级热区不得存在').toBe(false);
        }
        // `[WXG-T-585]` 2026-11-07 切生产：v2 图位 = 坐标图读数 325×314（v1 的 `MENU_BOSS_SLOT` 468×528 退场）。
        // `[WXG-T-1033]` 热区改 **debug框**（`showcaseFrameBox` = 豆面实际绘制区同源）：
        // 390×374（名义 art 框 325×314@374.5 与豆面 390×374@378.5 错位 4px ⇒ debug 页框与豆面错位）。
        const o = MENU_MOUNT.press.outset;
        expect(b.w).toBe(AVAIL_TEST + o * 2);
        expect(b.h).toBe(AVAIL_TEST);
        expect(b.x + b.w / 2).toBe(MENU_V2.clip.x + MENU_V2.clip.w / 2);
        expect(b.y).toBe(DESIGN_H - (MENU_V2.art.y + MENU_V2.art.h));
        expect(b.y + b.h).toBe(DESIGN_H - MENU_V2.clip.y);
    });
});

describe('EP12-S6 Deliverable 5 · P-7 文案令牌单源（⛔ 屏内字面散落）', () => {
    it('`COPY_TOKENS` 逐值对齐 `tokens.md §7` / `menu-architecture §6`（消费副本 ≠ 真源即红）', () => {
        expect(COPY_TOKENS.app_name, 'WXG-T-584 第五轮改名（拼豆小铺 → 千面拼豆，旧名被微信判重）').toBe('千面拼豆');
        expect(COPY_TOKENS.app_slogan).toBe('一颗一颗，拼出你的小铺');
        expect(COPY_TOKENS.version_label, 'WXG-T-468：发布基线 v1.0.0（产物构建时版本腿打实际 build 号）').toBe('v1.0.0 · 演示版');
        expect(COPY_TOKENS.btn_start_label, '§6：取实装值（原「开始拼豆」降为史证）').toBe('开始游戏');
        expect(COPY_TOKENS.btn_start_resume_label, 'WXG-T-593 起：令牌保留（K-053 留档）但**无引用、不上屏**').toBe('继续 · 第{n}关');
        expect(COPY_TOKENS.btn_signin_label).toBe('签到');
        expect(COPY_TOKENS.btn_settings_label).toBe('设置');
        expect(COPY_TOKENS.btn_levels_label, '退役键：入口退役 ≠ 字面作废（levels overlay 仍读）').toBe('选关');
    });

    it('`[WXG-T-593]` 主钮**恒为 `开始游戏`**：2026-11-07 用户令去掉「继续 · 第{n}关」字样', () => {
        // 浏览态（走马灯离开起点页）也**不再换文案** —— 原 `[WXG-T-490]` 自证腿已退场。
        expect(label('start', { carouselOnStartPage: false, startLevelSeq: 7 } as MetaViewData)).toBe(COPY_TOKENS.btn_start_label);
        expect(label('start', { carouselOnStartPage: true, startLevelSeq: 7 } as MetaViewData)).toBe(COPY_TOKENS.btn_start_label);
        expect(label('start', {} as MetaViewData), '缺省 = 起点页 ⇒ 金样本/夹具零漂移').toBe(COPY_TOKENS.btn_start_label);
        // 续关令牌仍在表内（K-053 留档），但已无引用 ⇒ 断言其字面不串进主钮文案。
        expect(label('start', { carouselOnStartPage: false, startLevelSeq: 7 } as MetaViewData)).not.toContain('继续');
        // rig 无存档 ⇒ 起点页 = 首页 ⇒ 菜单帧仍出「开始游戏」（既有钉 504 行同用例，本处钉浏览态不串回）。
        const r = rig({ maxUnlocked: LEVELS.length });
        expect(menuFrame(r.shell).some((k) => k.kind === 'text' && (k as { text?: string }).text === COPY_TOKENS.btn_start_label)).toBe(true);
    });

    it('钮标签读令牌（主钮）；顶栏圆钮⛔ 无文字（§5.1b 图标件）；白卡文字带退场 [WXG-T-281]', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        const texts = new Set(
            menuFrame(r.shell)
                .filter((k) => k.kind === 'text')
                .map((k) => String((k as { text?: string }).text)),
        );
        expect(texts.has(COPY_TOKENS.btn_start_label)).toBe(true);
        // `[WXG-T-281]` 用户裁定：走马灯中间只展示 Boss 图 ⇒ 菜单帧不再画进度/选关字面（令牌仍在，overlay 标题读）。
        expect(texts.has(COPY_TOKENS.btn_levels_label), '白卡文字带退场 ⇒ 菜单帧不再出现').toBe(false);
        // 底部次级行退役 + 设置改顶栏圆钮 ⇒ 菜单帧不再出现这两个字面（令牌本身仍在，overlay 标题读）。
        expect(texts.has(COPY_TOKENS.btn_signin_label), '签到纸钮退役 ⇒ 菜单帧不再出现').toBe(false);
        expect(texts.has(COPY_TOKENS.btn_settings_label), '设置 = 图标件（无文字）').toBe(false);
        expect(texts.has('开始拼豆'), '旧字面不得残留').toBe(false);
    });

    it('静态门：视图源内标题字面已退场 + 令牌 import 在场', () => {
        const mv = CODE('view/meta-view.ts');
        // `[WXG-T-935]` 设置标题随页面迁入 `meta-settings-page.ts`（令牌单源不变）。
        const ms = CODE('view/meta-settings-page.ts');
        expect(ms).toContain("from '../config/copy-tokens.js'");
        expect(ms).toContain('COPY_TOKENS.btn_settings_label');
        expect(mv, "⛔ 代码里不再有 '拼豆' 裸字面（app_name 令牌单源）").not.toContain("'拼豆'");
        expect(mv, "⛔ 也不得出现旧钮字面 '开始拼豆'").not.toContain('开始拼豆');
        expect(ms, "⛔ 设置页同样不得有裸字面").not.toContain("'拼豆'");
        expect(ms).not.toContain('开始拼豆');
    });

    // 2026-11-30 用户裁「drop」：名片撤除（页面 / 入口 / 文案 / 类型）。静态门守住回流。
    it('静态门：名片已撤除（⛔ 页面 / 入口 / 文案不得残留）', () => {
        const mv = CODE('view/meta-view.ts');
        const layout = CODE('view/meta-layout.ts');
        const shell = CODE('game/beads-shell.ts');
        const route = CODE('ui/phase-route-binder.ts');
        for (const src of [mv, layout, shell, route]) {
            expect(src).not.toContain('open-profile');
            expect(src).not.toContain('PROFILE_TITLE');
            expect(src).not.toContain('drawProfileContent');
        }
        expect(route, '⛔ 路由不得再声明 profile 弹窗').not.toMatch(/\bprofile:\s*\{/);
        expect(CODE('config/copy-tokens.ts')).not.toContain('btn_profile_label');
    });
});

describe('EP12-S6 Deliverable 1 + Q5① · 墙单源在选关弹窗 / 主菜单不再排墙（几何 只一份）', () => {
    it('墙 = 3×3 共 9 格（只住选关弹窗）；主菜单 ⛔ 无墙格 ⇒ 几何单份、永不各排一份', () => {
        const overlay = metaLayout('levels').buttons.filter((b) => b.id === 'pick-level');
        expect(overlay.length).toBe(WALL_CAPACITY);
        // `[WXG-T-607]` 稿面非正方形格 158×181（旧方形档 128 已退场，K-053）。
        const g = LEVEL_SELECT_GEO.grid;
        for (const c of overlay) {
            expect(c.box.w, '格宽 = 选关页专用档（158）').toBe(g.cellW);
            expect(c.box.h, '格高 = 选关页专用档（181）').toBe(g.cellH);
        }
        // 列/行步进同源自洽（同一 `levelsLayout` 一次算定）。
        const step = (list: typeof overlay, i: number) => list[i + 1]!.box.x - list[i]!.box.x;
        expect(step(overlay, 1), '列步进一致').toBe(step(overlay, 0));
        const rowStep = overlay[0]!.box.y - overlay[WALL_COLS]!.box.y;
        expect(rowStep, '行步进 = 稿面 pitchY').toBe(g.pitchY);
        // 主菜单版面⛔ 无墙格（走马灯卡取代主区）⇒ 选关入口 = `open-levels`。
        expect(metaLayout('none').buttons.filter((b) => b.id === 'pick-level').length).toBe(0);
        expect(metaLayout('none').buttons.some((b) => b.id === 'open-levels')).toBe(true);
    });

    it('`levels` overlay 仍可渲染与命中（入口隐藏 ≠ 代码删除；此处直接驱动视图，宿主/测试同法）', () => {
        const data: MetaViewData = Object.freeze({
            stamina: 5,
            staminaMax: 5,
            coins: 0,
            overlay: 'levels' as const,
            signinDay: 0,
            canClaim: false,
            bgmMuted: false,
            sfxMuted: false,
            reduceMotion: false,
            largeText: false,
            vibrate: true,
            debugInfo: false,
            debugGuides: false,
            beadStyle: 'facet-4',
            beadSize: 'full' as const,
            skinId: 'tokens',
            levelCount: LEVELS.length,
            currentLevelIndex: 0,
            maxUnlockedLevel: LEVELS.length,
            starsByLevel: Object.freeze([3, 2, 1, 0, 0, 0, 0, 0, 0]),
            wallSlots: Object.freeze([...WALL_ORDER_IDS.map((id) => id - 1)]),
            // T-2B：珠拼缩略需关卡本体 ⇒ 与 wallSlots 同序同长（本例直接驱动视图，无 shell 可依）。
            wallLevels: Object.freeze(WALL_ORDER_IDS.map((id) => LEVELS[id - 1]!)),
            // 走马灯 Boss 图（[WXG-T-281]）：本例只渲 `levels` overlay ⇒ 图位字段不参与本帧渲染，补齐满足入参形状。
            carouselLevel: LEVELS[WALL_ORDER_IDS[2]! - 1],
        });
        const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        builder.begin();
        buildMetaView(builder, data, DEFAULT_PALETTE);
        // `[WXG-T-503]` 选关 = 弹窗：视图帧 = 底页菜单 + 弹窗腿。
        buildMetaModal(builder, data, DEFAULT_PALETTE);
        const cmds = builder.end().commands;
        const title = cmds.find((k) => k.kind === 'text' && (k as { text?: string }).text === COPY_TOKENS.btn_levels_label);
        expect(title, 'overlay 标题仍读表').toBeDefined();
        const close = metaLayout('levels').buttons.find((b) => b.id === 'close-levels')!;
        expect(hitTestMeta('levels', ...centerTuple(close.box))?.id).toBe('close-levels');
        // overlay 的格也走**同一 renderer** ⇒ 陈列序一致、缩略与主菜单同源（同一 oracle 通道）。
        const seq = metaLayout('levels')
            .buttons.filter((b) => b.id === 'pick-level')
            .slice(0, LEVELS.length)
            .map((cell) => levelIdByThumb(cmds, cell));
        expect(seq).toEqual([...WALL_ORDER_IDS]);
    });

    it('L5：视图对**冻结入参**只读（两次调用输出全等 ⇒ 不持状态、不写回）', () => {
        const r = rig({ maxUnlocked: LEVELS.length });
        const a = menuFrame(r.shell);
        const b = menuFrame(r.shell);
        expect(JSON.stringify(b)).toBe(JSON.stringify(a));
        // 视图模块不得从 game 侧**值导入**状态对象（type-only 除外）。
        const mv = CODE('view/meta-view.ts');
        expect(mv, '⛔ 无 ../game/* 值导入').not.toMatch(/^import (?!type).*from '\.\.\/game\//m);
        expect(mv).not.toContain('import { BeadsGame');
        expect(mv).not.toMatch(/\bexport (let|var)\b/);
    });
});

/**
 * **珠体通道可发射色集**（零新 hex 门的另一半，口径 = 同通道可发射而非“端点表”）：
 * 把菜单帧实际走的同一条通道（`bead-render.ts::drawFilledBead`，传 `targetColorIdx` 的口径 B 分支）
 * 对**每一关 × 每一个色索引**跑一次，收集它发射的全部 fill/stroke。
 * ⇒ 本门的断言是「菜单帧的珠色 ⊆ 玩法珠体在同一墨源下本来就能发出的色集」，
 * 而不是把 facet-4 的棱面 mix 常数叉乘一遍（那会发明第二份色源）。⛔ 不造色值、不 mix 新档。
 */
function beadChannelColors(): Set<string> {
    const set = new Set<string>();
    const builder = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    const collect = (): void => {
        for (const c of builder.end().commands) {
            const rec = c as { fill?: string; stroke?: string };
            if (rec.fill !== undefined) set.add(rec.fill);
            if (rec.stroke !== undefined) set.add(rec.stroke);
        }
    };
    const opts: { size: number; inks: typeof DEMO_BEAD_INKS; targetColorIdx: number } = {
        size: 22,
        inks: DEMO_BEAD_INKS,
        targetColorIdx: 1,
    };
    const push = (inks: typeof DEMO_BEAD_INKS, idx: number): void => {
        opts.inks = inks;
        opts.targetColorIdx = idx;
        builder.begin();
        drawFilledBead(builder, 100, 100, idx, opts as FilledBeadOptions);
        collect();
    };
    /**
     * `[WXG-T-1256]` 主页橱窗改走详情页同一条腿 ⇒ 每格另发**目标色底块**（口径 =
     * `bead-render.ts::drawTargetTile`，无 tint 注入时矢量回落填 `edge` 端点）。
     * 同法逐色跑一遍收集可发射色（⛔ 不叉乘 mix 常数、不硬编码新 hex）。
     */
    const pushTile = (inks: typeof DEMO_BEAD_INKS, idx: number): void => {
        builder.begin();
        drawTargetTile(builder, 100, 100, idx, inks, 22);
        collect();
    };
    for (const lv of LEVELS) {
        const inks = beadInksFor(lv);
        // `[WXG-T-502]` 缩略盘面直接取墨集**基色** ⇒ 基色同属「珠体通道可发射色」（同源，非新色）。
        for (const hex of inks.hexes) set.add(hex);
        for (const hex of beadFadedInksFor(lv).hexes) set.add(hex);
        // `[WXG-T-281]` 在册灰度墨集（`palette.ts::beadGrayInksFor`，单源 = 关卡墨置灰）⇒ 同通道，非第二份色源。
        const gray = beadGrayInksFor(lv);
        // 缩略 / 展示腿落**基色**（`beadColorOf`）⇒ 灰度基色同属「珠体通道可发射色」
        // （同源墨集基色，⛔ 不是第二份色源；棱面 mix 仍由下面的 push 覆盖）。
        for (const hex of gray.hexes) set.add(hex);
        // 未达进度压灰色集（`beadDimInksFor` = 本珠基色 → 本珠灰档 mix）同属派生通道。
        const dim = beadDimInksFor(lv);
        for (const hex of dim.hexes) set.add(hex);
        // 珠体棱面（`push`）与 `[WXG-T-1256]` 底块 `edge` 端点（`pushTile`）同法逐色各跑一遍。
        for (let i = 1; i <= inks.hexes.length; i++) { push(inks, i); pushTile(inks, i); }
        for (let i = 1; i <= gray.hexes.length; i++) { push(gray, i); pushTile(gray, i); }
        // 底块与珠体同判据 ⇒ 置灰侧的 `edge` 端点也在可发射集内。
        for (let i = 1; i <= dim.hexes.length; i++) pushTile(dim, i);
    }
    for (let i = 1; i <= DEMO_BEAD_INKS.hexes.length; i++) push(DEMO_BEAD_INKS, i);
    push(DEMO_BEAD_INKS, SIGN_INK_COLOR_IDX);
    return set;
}

describe('EP12-S6 边界与铁律自证 · 珠体族只进菜单帧 / 零新色 / L4 / §3 零变更', () => {

    it('零新 hex：菜单帧所有 fill/stroke ∈ `DEFAULT_PALETTE` ∪ **珠体通道可发射色集**（同通道、非第二份色源）', () => {
        const paletteColors = new Set(Object.values(DEFAULT_PALETTE).filter((v): v is string => typeof v === 'string'));
        const beadColors = beadChannelColors();
        const r = rig({ maxUnlocked: LEVELS.length });
        const cmds = menuFrame(r.shell);
        const offenders: string[] = [];
        for (const k of cmds) {
            const rec = k as { fill?: string; stroke?: string };
            for (const c of [rec.fill, rec.stroke]) {
                if (c === undefined) continue;
                if (paletteColors.has(c) || beadColors.has(c)) continue;
                offenders.push(`${k.kind}:${c}`);
            }
        }
        expect(offenders.slice(0, 8), `越界色值（共 ${offenders.length} 条）`).toEqual([]);
        // 橱窗语言的具体消费面（木框 = wood_face、纸底 = panel、空槽 = slot_dashed）。
        const frame = cmds.find((k) => k.kind === 'rect' && k.fill === DEFAULT_PALETTE.woodFace);
        expect(frame, '木框面读 wood_face（零新 hex）').toBeDefined();
        expect(DEFAULT_PALETTE.slotDashed, '空槽虚线 = tokens.md §1 slot_dashed').toBe('#C9C5DA');
        // 新文件本体也不得带 hex 字面（色值只准来自上述两条在册通道）。
        for (const f of ['view/menu-signage.ts', 'config/sign-glyphs.ts']) {
            const hexes = CODE(f).match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
            expect(hexes, `${f} ⛔ 不得出现 hex 字面（零新色）`).toEqual([]);
        }
    });

    it('L4 零 RNG：本批改动文件不出现 Math.random / createRng（位表/聚合/陈列序均确定性）', () => {
        for (const f of [
            'view/meta-view.ts',
            'view/menu-signage.ts',
            'game/beads-shell.ts',
            'config/tuning/layout.ts',
            'config/tuning/menu.ts',
            'config/copy-tokens.ts',
            'config/sign-glyphs.ts',
        ]) {
            const src = CODE(f);
            expect(src, `${f} 不得含 Math.random`).not.toMatch(/Math\.random\s*\(/);
            expect(src, `${f} 不得引入 rng`).not.toContain('createRng');
        }
    });

    it('§3 零变更自证：本批新常量名不在 `systems-index.md` §3（新值只住 `tuning.ts` 派生区）', () => {
        const idx = readFileSync(resolve(ROOT, '..', 'design', 'gdd', 'systems-index.md'), 'utf8');
        for (const name of [
            // 顶栏一组（§5.1b，2026-10-13）：同样只住 `tuning.ts` 派生区，⛔ 不入 §3。
            'MENU_TOPBAR_X',
            'MENU_TOPBAR_VISUAL_D',
            'MENU_SIGNIN_DOT_R',
            'MENU_TOPBAR_TOP_FALLBACK',
            'MENU_TITLE_Y',
            'MENU_SLOGAN_Y',
            'MENU_VERSION_Y',
            'WALL_COLS',
            'WALL_ROWS',
            'WALL_CELL',
            'WALL_GAP',
            'WALL_CAPACITY',
            'WALL_FRAME_INSET',
            'WALL_GRID_TOP',
            'WALL_SLOT_DASH',
            // T-2B 新增两组（SIGN_* / THUMB_*）同样只住 `tuning.ts` 派生区（判例 DIFFICULTY / PAUSE_PANEL_H）。
            'SIGN_MATRIX_N',
            'SIGN_BEAD_PITCH',
            'SIGN_GLYPH_BOX',
            'SIGN_GLYPH_GAP',
            'SIGN_TOTAL_W',
            'SIGN_AVAIL_W',
            'SIGN_FACE_FLOOR',
            'SIGN_FACE_RATIO',
            'SIGN_INK_IDX',
            'SIGN_PITCH_MIN_B',
            'SIGN_FALLBACK_MATRIX_N',
            'THUMB_MATRIX_N',
            'THUMB_AREA',
            'THUMB_BEADS_MAX',
            'THUMB_TIERS',
            'THUMB_STAR_BAND',
            'THUMB_TOP_INSET',
            'WALL_SLOT_FALLBACK_CELL',
            // 走马灯小卡一组（§1.3 第五轮）：同样只住 `tuning.ts` 派生区，⛔ 不入 §3。
            'CAROUSEL_W',
            'CAROUSEL_H',
            'CAROUSEL_TOP',
            'CAROUSEL_THUMB_N',
            'CAROUSEL_THUMB_AREA',
            'CAROUSEL_TEXT_BAND',
        ]) {
            expect(idx, `§3 不得被写入 ${name}（零 §3 变更）`).not.toContain(name);
        }
        // 冻结数值本体也未被搬动：`wall_capacity` 的**实装值** 12 仍是派生常量，不是 §3 新条目。
        expect(WALL_CAPACITY).toBe(WALL_COLS * WALL_ROWS);
    });
});

/**
 * `[WXG-T-432]` ADR-0035 §5.2 S-3：主菜单「好友榜」纸钮（总榜 `settle-total`）+ 面板模态门。
 * 入口几何与 `drawMenuAnchored` 同源（`open-rank` 进锚定档热区表）；模态门必须由**真指针**
 * 证明（`tapMeta` 是调试旁路，绕开 `_readMenuInput` 的拦截分支）。
 */
describe('WXG-T-432 S-3 · 菜单好友榜入口与菜单腿模态门', () => {
    const STEP = 1 / 60;

    /** 一帧 = beginFrame → 投递本帧样本 → `shell.update` → endFrame（与 `App._fixedUpdate` 同形）。 */
    function shellPointer(r: Rig, designX: number, designY: number, phase: 'down' | 'up'): void {
        const screen = { x: 0, y: 0 };
        r.services.viewport.designToScreen(screen, designX, designY);
        r.services.input.beginFrame();
        r.services.input.push({ id: 1, x: screen.x, y: screen.y, phase, time: 0 });
        r.shell.update(STEP);
        r.services.input.endFrame(STEP);
    }

    it('`open-rank` 在册：默认档热区存在且中心命中；shell 点击开 `settle-total` 总榜并留在菜单', () => {
        const btn = metaLayout('none').buttons.find((b) => b.id === 'open-rank');
        expect(btn, '主菜单热区表缺 open-rank').toBeDefined();
        expect(hitTestMeta('none', ...centerTuple(btn!.box))?.id).toBe('open-rank');

        const r = rig(); // 默认 menu、services 无 openData ⇒ 面板落 unsupported 占位
        const anchored = anchoredLayout(r.shell).buttons.find((b) => b.id === 'open-rank')!;
        expect(r.shell.tapMeta(...centerTuple(anchored.box))).toBe(true);
        expect(r.shell.play.rankOpen).toBe(true);
        expect(r.shell.play.rankView().board).toBe('settle-total');
        expect(r.shell.screen).toBe('menu');
    });

    it('菜单腿模态：榜单开着时点「开始游戏」被吞（不切屏、不扣心），点面板「返回」才退', () => {
        const r = rig();
        const anchored = anchoredLayout(r.shell);
        // 好友榜木牌 581×1044 盖住屏幕底部：主菜单 CTA 的位置恰落在面板「返回」钮下（同一屏幕区域），
        // 点它会按面板按钮处理。模态探针改取板内列表区中心（非钮 ⇒ 被吞），语义不变。
        const rankList = rankPanelLayout(false).list;
        const cta = { x: (rankList.xMin + rankList.xMax) / 2, y: (rankList.yMin + rankList.yMax) / 2 };
        const rankBtn = anchored.buttons.find((b) => b.id === 'open-rank')!;
        expect(r.shell.tapMeta(...centerTuple(rankBtn.box))).toBe(true);
        expect(r.shell.play.rankOpen).toBe(true);

        const staminaBefore = r.staminaOf();
        const phaseBefore = r.shell.play.phase;
        shellPointer(r, cta.x, cta.y, 'down');
        shellPointer(r, cta.x, cta.y, 'up');

        expect(r.shell.screen, '模态期点 CTA 不得切屏').toBe('menu');
        expect(r.shell.play.phase).toBe(phaseBefore);
        expect(r.staminaOf(), '模态期点 CTA 不得扣心（start 未派发）').toBe(staminaBefore);
        expect(r.shell.play.rankOpen, '榜单仍开着（点击被吞）').toBe(true);

        const closeBtn = rankPanelLayout(false).buttons.find((b) => b.id === 'close')!.rect;
        const backC = { x: (closeBtn.xMin + closeBtn.xMax) / 2, y: (closeBtn.yMin + closeBtn.yMax) / 2 };
        expect(r.shell.play.hitRank(backC.x, backC.y)).toBe('close');
        shellPointer(r, backC.x, backC.y, 'down');
        shellPointer(r, backC.x, backC.y, 'up');
        // `rankOpen` 读 `visible` ⇒ 退场 150ms 内在绘；推进过场后为 false。
        for (let i = 0; i < 12; i += 1) r.shell.update(STEP);
        expect(r.shell.play.rankOpen).toBe(false);
    });

    /** 开榜 → 点面板右上角 ✕ → 退场期（`visible` 仍 true、已不接受点击）。返回 ✕ 中心。 */
    function openThenBack(r: Rig): { x: number; y: number } {
        const anchored = anchoredLayout(r.shell);
        const rankC = centerOf(anchored.buttons.find((b) => b.id === 'open-rank')!.box);
        shellPointer(r, rankC.x, rankC.y, 'down');
        shellPointer(r, rankC.x, rankC.y, 'up');
        expect(r.shell.play.rankOpen).toBe(true);
        const closeBtn = rankPanelLayout(false).buttons.find((b) => b.id === 'close')!.rect;
        const backC = { x: (closeBtn.xMin + closeBtn.xMax) / 2, y: (closeBtn.yMin + closeBtn.yMax) / 2 };
        shellPointer(r, backC.x, backC.y, 'down');
        shellPointer(r, backC.x, backC.y, 'up');
        expect(r.shell.play.rankOpen, '退场期仍可见').toBe(true);
        expect(r.shell.play.rankInteractive, '退场期已不接受点击').toBe(false);
        return backC;
    }

    it('`[WXG-T-442]` 退场期内点面板**外**的「好友榜」入口 ⇒ 必须重开（旧行为 = 被 150ms 退场吞掉）', () => {
        const r = rig();
        const anchored = anchoredLayout(r.shell);
        const rankC = centerOf(anchored.buttons.find((b) => b.id === 'open-rank')!.box);
        openThenBack(r);
        // 退场还没走完就再点入口（人手连点 = 本单复现路径）。
        shellPointer(r, rankC.x, rankC.y, 'down');
        shellPointer(r, rankC.x, rankC.y, 'up');
        for (let i = 0; i < 12; i += 1) r.shell.update(STEP);
        expect(r.shell.play.rankOpen, '退场期点入口应重新开榜（旧行为 = 吞掉后彻底关闭）').toBe(true);
        expect(r.shell.play.rankInteractive, '重开后应接受点击').toBe(true);
    });

    /**
     * `[WXG-T-443]` 用户报「好友榜按钮点击响应区域看起来有问题，向下点一点就不响应了」。
     * 热区与绘制是**同一个 `rankBox` 对象**（`rankHit: rankBox`）⇒ 不是画错，是抬起口径：
     * `_commitMenuPress` 要求抬手点仍**精确**命中同一颗钮，拇指在按下→抬起间下飘出 88 高框就静默取消。
     */
    it('`[WXG-T-443]` 好友榜钮：按下在框内、抬手向下飘出框 8px 仍算点中（旧行为 = 静默取消）', () => {
        const r = rig();
        const box = anchoredLayout(r.shell).buttons.find((b) => b.id === 'open-rank')!.box;
        const c = centerOf(box);
        // 按下贴下缘内侧 14px；抬手时手指下飘到框外 8px（y-up ⇒ 向下 = y 减小）。
        shellPointer(r, c.x, box.y + 14, 'down');
        shellPointer(r, c.x, box.y - 8, 'up');
        expect(r.shell.play.rankOpen, '帧内外扩 8px 的漂移应仍算点中').toBe(true);
    });

    it('`[WXG-T-443]` 超出容差的漂移仍取消（⛔ 不跨钮宽容命中）', () => {
        const r = rig();
        const box = anchoredLayout(r.shell).buttons.find((b) => b.id === 'open-rank')!.box;
        const c = centerOf(box);
        shellPointer(r, c.x, box.y + 14, 'down');
        shellPointer(r, c.x, box.y - 60, 'up'); // 框外 60px ≫ 容差
        expect(r.shell.play.rankOpen, '超容差 ⇒ 取消（原口径不变）').toBe(false);
    });

    it('`[WXG-T-445]` Debug 开 ⇒ 按下帧画触点探针（含吃这颗点的钮 id）；关 ⇒ 一条都不画', () => {
        const r = rig();
        const box = anchoredLayout(r.shell).buttons.find((b) => b.id === 'open-rank')!.box;
        // 探针标记 = 「吃这颗点的钮 id」文本（`open-rank` / `rank:xxx`）；圆环不唯一（菜单自有盖章圆）。
        const probe = (): string[] =>
            frameOf(r.shell)
                .filter((c) => c.kind === 'text')
                .map((c) => (c as { text: string }).text)
                .filter((t) => t === 'open-rank' || t.startsWith('rank:'));

        expect(probe(), 'Debug 关：未点击也零探针').toEqual([]);

        // 设置里翻 Debug
        const open = anchoredLayout(r.shell).buttons.find((b) => b.id === 'open-settings')!.box;
        r.shell.tapMeta(open.x + open.w / 2, open.y + open.h / 2);
        // 单列 cell 列表：Debug 在末行，需滚到底（钳位到 max）才在可视窗内；绘制 = box + scroll。
        const SCROLL = settingsScrollMax();
        r.shell.setSettingsScroll(SCROLL);
        const dbg = metaLayout('settings').buttons.find((b) => b.id === 'toggle-debug-guides')!;
        // `[WXG-T-943]` 有开关的行只有开关热区可点（整行不响应）。
        const dbgHit = settingsToggleHitBox(dbg.box);
        r.shell.tapMeta(dbgHit.x + dbgHit.w / 2, dbgHit.y + dbgHit.h / 2 + SCROLL);
        const close = metaLayout('settings').buttons.find((b) => b.id === 'close-settings')!;
        r.shell.tapMeta(close.box.x + close.box.w / 2, close.box.y + close.box.h / 2);
        expect(r.shell.screen).toBe('menu');
        expect(r.shell.play.debugGuides).toBe(true);

        // 只在**按下帧**读探针：抬手点故意放到远处 ⇒ 不触发任何钮（面板不开、整条腿干净）。
        shellPointer(r, box.x + 70, box.y + 44, 'down');
        expect(probe(), '探针带「吃这颗点的钮 id」').toEqual(['open-rank']);
        const cmds = frameOf(r.shell);
        expect(
            cmds.some((c) => c.kind === 'circle' && (c as { stroke?: string }).stroke === DEBUG_OUTLINE_TILE_HEX),
            '圆环用调试墨色',
        ).toBe(true);
        shellPointer(r, 700, 1300, 'up');
        expect(r.shell.play.rankOpen, '远点抬手 ⇒ 取消，面板不开').toBe(false);
    });

    it('`[WXG-T-442]` 退场期内点面板**内**的余震 ⇒ 仍被吞且不穿透（不得误开下方橱窗）', () => {
        const r = rig();
        const backC = openThenBack(r);
        shellPointer(r, 375, backC.y, 'down');
        shellPointer(r, 375, backC.y, 'up');
        for (let i = 0; i < 12; i += 1) r.shell.update(STEP);
        expect(r.shell.play.rankOpen, '面板内余震不得重开').toBe(false);
        expect(r.shell.screen, '面板内余震不得穿到橱窗（否则误进选关页）').toBe('menu');
        expect(r.shell.overlay).toBe('none');
    });
});
