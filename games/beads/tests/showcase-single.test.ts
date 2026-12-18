/**
 * `[WXG-T-522]` 橱窗：内景烘进窗框 + 单一作品 + 独立翻页钮。
 *
 * 判据真源：`games/beads/src/config/tuning/menu.ts` 的 `MENU_V2.art` / `MENU_V2.clip`
 * 与 `drawMenuAnchored` 的注释（v2 背板已烘内景 ⇒ 单一作品腿：无层板/无中央沙漏/无纸卡容器）。
 * `[2026-11-20 · WXG-T-1006]` 用户令：纹理腿退场后珠面「看不清」，改**固定样式展示腿**
 * （`drawShowcaseFace`：色板基色填充 + 按进度自下而上置灰）。
 * `[2026-12-12 · WXG-T-1256]` 用户令「主界面的珠面绘制与 boss 详情页要一致」⇒
 * `drawShowcaseFace` 退化为 `drawBeadFace` 的适配层（flat + `BEAD_GAP` + 每珠目标色底块
 * + 整体轮廓描边 + ⛔ 不裁圈），主页只留进度置灰；本文件判据随之改口径。
 */

import { describe, it, expect, afterEach } from 'vitest';
import { RenderModelBuilder, polygonVertices, type DrawCommand, type PolygonCommand } from '@wxgame/framework';
import { buildMetaView, type MetaViewData } from '../src/view/meta-view.js';
import { DEFAULT_PALETTE, beadDimInksFor, beadInksFor, endpointOf } from '../src/view/palette.js';
import { drawShowcaseFace, levelThumbFullCells, levelThumbInkBounds } from '../src/view/menu-signage.js';
import { setMenuBitmapResolver } from '../src/view/meta-widgets.js';
import { LEVELS } from '../src/config/levels.js';
import { BEAD_GAP, DESIGN_H, DESIGN_W, MENU_LOCKED_ICON, MENU_MOUNT, MENU_SHOWCASE_BREATH, MENU_TEXTURES, MENU_V2, TILE_BLEED } from '../src/config/tuning.js';

/** Arc 0 的 boss 关 = L9（30×30 曼陀罗）。 */
const BOSS = LEVELS[8]!;
/** 详情页同款纯色腿（flat）⇒ 珠体落**基色**、底块落 `drawTargetTile` 的 **`edge` 端点**（均取自在册墨集，⛔ 手抄 hex）。 */
const COLOR_HEXES = new Set(beadInksFor(BOSS).hexes);
const GRAY_HEXES = new Set(beadDimInksFor(BOSS).hexes);
const tileHexes = (inks: ReturnType<typeof beadInksFor>): Set<string> =>
    new Set(inks.hexes.map((_, i) => endpointOf(inks, i + 1).edge));
const TILE_COLOR_HEXES = tileHexes(beadInksFor(BOSS));
const TILE_GRAY_HEXES = tileHexes(beadDimInksFor(BOSS));
const countIn = (rects: readonly Rect[], hexes: ReadonlySet<string>): number =>
    rects.filter((r) => hexes.has(r.fill ?? '')).length;
/** 展品框（y-up）：`MENU_V2.art` 是 top-based。 */
const ART = { x: MENU_V2.art.x, y: DESIGN_H - (MENU_V2.art.y + MENU_V2.art.h), w: MENU_V2.art.w };
/** 玻璃裁切顶（y-up）。 */
const CLIP_TOP = DESIGN_H - MENU_V2.clip.y;
const AVAIL = CLIP_TOP - ART.y;
/** `[八改]` 水平轴 = 玻璃裁切窗中心（150..607 → 378.5），与名义 art 框中心 374.5 差 4px。 */
const CLIP_CENTER = MENU_V2.clip.x + MENU_V2.clip.w / 2;
/** `[WXG-T-1032]` debug框（= `showcaseFrameBox` 同式）：底贴台面、左右居中、上缘夹玻璃顶。 */
const OUTSET = MENU_MOUNT.press.outset;
const FRAME = {
    x: CLIP_CENTER - AVAIL / 2 - OUTSET,
    y: ART.y,
    w: AVAIL + OUTSET * 2,
    h: Math.min(AVAIL + OUTSET * 2, AVAIL),
};
/**
 * 展示墨界 = 真源 {@link levelThumbInkBounds}（与 `drawBeadFace` 同源，含 `x` 锁定格）。
 * `[WXG-T-1031]` 的「展示侧裁最外一圈」随 `[WXG-T-1256]` 乙案退场。
 */
const INK = levelThumbInkBounds(BOSS)!;
/** 绘制格表 = 全墨表（⛔ 不再筛圈内格）。 */
const SHOWN_CELLS = levelThumbFullCells(BOSS);
const CELL_COUNT = SHOWN_CELLS.length / 3;
const CONTENT_COLS = INK.maxC - INK.minC + 1;
const CONTENT_ROWS = INK.maxR - INK.minR + 1;
/** `[WXG-T-1032/1036]` 豆面 contain-fit：有效高度减 `2×MENU_SHOWCASE_BREATH`（上下呼吸位）⇒ 贴着宽或高对齐。 */
const PITCH = Math.min(FRAME.w / CONTENT_COLS, (FRAME.h - MENU_SHOWCASE_BREATH * 2) / CONTENT_ROWS);
const CONTENT_W = CONTENT_COLS * PITCH;
const CONTENT_LEFT = FRAME.x + (FRAME.w - CONTENT_W) / 2;
/** `[WXG-T-1032]` 内容底 = 框内垂直居中（L9 方形内容 ⇒ = 台面 + 呼吸位）。 */
const CONTENT_BOTTOM = FRAME.y + (FRAME.h - CONTENT_ROWS * PITCH) / 2;
/** 详情页同款尺子（`drawBeadFace`）：珠体 = 格距 − 缝，底块 = 格距 + 两侧出血。 */
const FACE_EDGE = PITCH - BEAD_GAP;
const TILE_EDGE = PITCH + TILE_BLEED * 2;

const data = (extra: Partial<MetaViewData> = {}): MetaViewData => Object.freeze({
    stamina: 5, staminaMax: 5, coins: 0,
    overlay: 'none' as const,
    signinDay: 0, canClaim: false,
    bgmMuted: false, sfxMuted: false, reduceMotion: false, largeText: false,
    vibrate: true, debugInfo: false, debugGuides: false,
    beadStyle: 'facet-4', beadSize: 'full' as const, skinId: 'tokens',
    levelCount: LEVELS.length,
    currentLevelIndex: 0,
    maxUnlockedLevel: LEVELS.length,
    starsByLevel: [],
    wallSlots: [],
    wallLevels: [],
    carouselLevel: LEVELS[0],
    carouselArtLevel: BOSS,
    carouselState: 'cleared' as const,
    // 通关 = 全彩（`_arcProgress` = 1）。
    carouselProgress: 1,
    ...extra,
}) as MetaViewData;

const hostWith = (...ids: readonly string[]): void => {
    const allow = new Set(ids);
    setMenuBitmapResolver((id) => allow.has(id));
};

const frame = (d: MetaViewData): readonly DrawCommand[] => {
    const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
    b.begin();
    buildMetaView(b, d, DEFAULT_PALETTE);
    return b.end().commands;
};

const blitsOf = (cmds: readonly DrawCommand[], id: string): readonly { x: number; y: number; w: number; h: number }[] =>
    cmds.filter((c) => c.kind === 'blit' && (c as { textureId: string }).textureId === id) as never;

type Rect = Extract<DrawCommand, { kind: 'rect' }>;

/** 橱窗裁切区内的珠面图元（底块 + 珠体，排除背景/按钮等大块）。 */
const beadRects = (cmds: readonly DrawCommand[]): Rect[] => cmds.filter(
    (c): c is Rect => c.kind === 'rect'
        && typeof c.fill === 'string'
        && /^#[0-9a-f]{6}$/i.test(c.fill)
        && c.w < 60 && c.h < 60
        && c.x + c.w > MENU_V2.clip.x && c.x < MENU_V2.clip.x + MENU_V2.clip.w
        && c.y >= ART.y - 1 && c.y + c.h <= CLIP_TOP + 1,
);

/** 珠体方块（flat 腿 = `pitch − BEAD_GAP`）。 */
const faceRects = (cmds: readonly DrawCommand[]): Rect[] =>
    beadRects(cmds).filter((r) => Math.abs(r.w - FACE_EDGE) < 1e-6);
/** 目标色底块（`drawTargetTile` 无 tint 注入时的矢量回落 = `pitch + 2×TILE_BLEED`）。 */
const tileRects = (cmds: readonly DrawCommand[]): Rect[] =>
    beadRects(cmds).filter((r) => Math.abs(r.w - TILE_EDGE) < 1e-6);

/**
 * `[2026-12-12 · WXG-T-1256]` 主页橱窗落位（现与 boss 详情页同一条腿）：珠体与底块
 * **逐格各一枚**，图案水平居中、最底行珠体块底 = 台面 + 呼吸位 + 半缝（数值与旧腿的
 * `+MENU_SHOWCASE_CELL_SEAM` 相同 ⇒ 旧用户裁定「不压台面亮缘」仍成立）。
 * 纹理腿的 256² 透明边判据已退场（K-053 划线）。
 */
const expectBeadOnShelf = (cmds: readonly DrawCommand[]): void => {
    const faces = faceRects(cmds);
    const tiles = tileRects(cmds);
    expect(faces.length, '珠体格数 = 全墨格（⛔ 不裁圈）').toBe(CELL_COUNT);
    expect(tiles.length, '每格一条目标色底块（同详情页）').toBe(CELL_COUNT);
    const minX = Math.min(...faces.map((r) => r.x));
    const maxX = Math.max(...faces.map((r) => r.x + r.w));
    expect(minX).toBeGreaterThanOrEqual(CONTENT_LEFT - 1);
    expect(maxX).toBeLessThanOrEqual(CONTENT_LEFT + CONTENT_W + 1);
    // `[WXG-T-1006 五改 / T-1036]` 底缘留呼吸位：最底行块底 = 台面 + 呼吸位 + 半缝。
    expect(Math.min(...faces.map((r) => r.y))).toBeCloseTo(ART.y + MENU_SHOWCASE_BREATH + BEAD_GAP / 2, 6);
    expect(Math.max(...faces.map((r) => r.y + r.h))).toBeLessThanOrEqual(CONTENT_BOTTOM + CONTENT_ROWS * PITCH + 1);
    // 水平中心 = 裁切窗中心（378.5，八改后珠阵与玻璃内腔同轴）。
    expect((minX + maxX) / 2).toBeCloseTo(CLIP_CENTER, 0);
};

/** 指定行（自墨盒顶 0-based）及以下的全墨格数 ⇒ 按进度着色的期望格数（`[WXG-T-1256]` 不裁圈）。 */
const cellsFromRow = (row: number): number => {
    let n = 0;
    for (let i = 0; i < SHOWN_CELLS.length; i += 3) if (SHOWN_CELLS[i]! - INK.minR >= row) n += 1;
    return n;
};

afterEach(() => {
    setMenuBitmapResolver(undefined);
});

describe('WXG-T-522 橱窗单一作品', () => {
    it('`[八改]` 走马灯裁切窗对齐玻璃内腔（150..607），珠阵以窗中心为轴', () => {
        expect(MENU_V2.clip.x).toBe(150);
        expect(MENU_V2.clip.x + MENU_V2.clip.w).toBe(607);
        expect(CLIP_CENTER).toBeCloseTo(ART.x + ART.w / 2 + 4, 6);
    });

    it('最差宿主（窗框/背板全缺）：boss 珠面缩略仍按 `MENU_V2.art` 落位，底缘坐台面', () => {
        hostWith();
        const cmds = frame(data());
        expect(blitsOf(cmds, 'bitmap__boss_l9'), '纹理腿退场').toHaveLength(0);
        expectBeadOnShelf(cmds);
    });

    it('背板就绪：珠面落位同源，内景已烘 ⇒ 不再画层板/光锥', () => {
        hostWith(MENU_TEXTURES.backdropFull);
        expectBeadOnShelf(frame(data()));
    });

    it('`[WXG-T-1006]` 通关页（进度 1）：基色全彩，锁形退场', () => {
        hostWith(MENU_TEXTURES.backdropFull, MENU_TEXTURES.lock);
        const cmds = frame(data({ carouselState: 'cleared' as const }));
        expect(countIn(faceRects(cmds), COLOR_HEXES), '通关 = 全彩（全墨格）').toBe(CELL_COUNT);
        expect(countIn(faceRects(cmds), GRAY_HEXES), '通关不画灰格').toBe(0);
        expect(countIn(tileRects(cmds), TILE_COLOR_HEXES), '底块同走全彩端点').toBe(CELL_COUNT);
        expect(countIn(tileRects(cmds), TILE_GRAY_HEXES), '通关不画灰底块').toBe(0);
        expect(blitsOf(cmds, MENU_TEXTURES.lock).length, '通关不画锁').toBe(0);
    });

    it('`[WXG-T-1006]` 进度 0：整幅置灰（未通关部分 = 灰）', () => {
        hostWith(MENU_TEXTURES.backdropFull);
        const cmds = frame(data({ carouselState: 'pushing' as const, carouselProgress: 0 }));
        expect(countIn(faceRects(cmds), GRAY_HEXES), '进度 0 = 整幅灰（全墨格）').toBe(CELL_COUNT);
        expect(countIn(faceRects(cmds), COLOR_HEXES), '进度 0 不露全彩').toBe(0);
        // `[WXG-T-1256]` 乙案：底块与珠体**同判据**（旧腿无底块可压）。
        expect(countIn(tileRects(cmds), TILE_GRAY_HEXES), '底块同步整幅置灰').toBe(CELL_COUNT);
        expect(countIn(tileRects(cmds), TILE_COLOR_HEXES), '底块不露全彩').toBe(0);
    });

    // 用户 2026-11-20 二改追问：「每个珠面都有自己的基础颜色」⇒ 未达进度**压灰不漂白**。
    it('`[WXG-T-1006]` 压灰色集逐珠保留自有色相（⛔ 不统一浅灰）', () => {
        const base = beadInksFor(BOSS).hexes;
        const dim = beadDimInksFor(BOSS).hexes;
        const chroma = (hex: string): number => {
            const n = parseInt(hex.slice(1), 16);
            const r = (n >> 16) & 0xff;
            const g = (n >> 8) & 0xff;
            const b = n & 0xff;
            return Math.max(r, g, b) - Math.min(r, g, b);
        };
        // 有彩色（基色 chroma > 20）压灰后至少保留 30% 色相（⛔ 漂白成同一近白灰）；
        // 近中性基色（如炭黑）不参与色相比率断言。
        for (let i = 0; i < base.length; i += 1) {
            const c0 = chroma(base[i]!);
            if (c0 <= 20) continue;
            expect(chroma(dim[i]!) / c0, `第 ${i + 1} 色压灰后仍须保留自有色相`).toBeGreaterThan(0.3);
        }
        expect(new Set(dim).size, '压灰色集不得退化成单色').toBeGreaterThan(1);
    });

    it('`[WXG-T-1006]` 进度 0.5：自下而上恰好一半行全彩，其余置灰', () => {
        hostWith(MENU_TEXTURES.backdropFull);
        const cmds = frame(data({ carouselState: 'pushing' as const, carouselProgress: 0.5 }));
        const faces = faceRects(cmds);
        const tiles = tileRects(cmds);
        // 墨盒 24 行 × 0.5 ⇒ 行心判定：自墨盒顶第 12 行（含）以下全彩（⛔ 半格灰）。
        const halfRow = Math.ceil(CONTENT_ROWS * 0.5 - 0.5);
        const colored = cellsFromRow(halfRow);
        expect(countIn(faces, COLOR_HEXES), `彩色珠体数 = 底部 ${CONTENT_ROWS - halfRow} 行`).toBe(colored);
        expect(countIn(faces, GRAY_HEXES), '其余有墨格置灰').toBe(CELL_COUNT - colored);
        expect(countIn(tiles, TILE_COLOR_HEXES), '底块与珠体同判据（彩色）').toBe(colored);
        expect(countIn(tiles, TILE_GRAY_HEXES), '底块与珠体同判据（置灰）').toBe(CELL_COUNT - colored);
        // 彩色珠体全部落在下半幅（y ≤ 判定线，T-1032 框内居中口径）。
        const revealTop = CONTENT_BOTTOM + CONTENT_ROWS * PITCH * 0.5;
        for (const r of faces.filter((x) => COLOR_HEXES.has(x.fill ?? ''))) {
            // 揭示线按「格心」判定（cy ≤ revealTop 着彩）；奇数行时临界行格心正落在判定线上，
            // 其格块上缘自然高出半格（CONTENT_ROWS=39 的 L00009 为当前实盘）。
            expect(r.y + r.h / 2).toBeLessThanOrEqual(revealTop + 0.001);
        }
    });

    it('`[WXG-T-916]` 未开启态：锁图占位——不画珠面展品，橱窗只留锁形', () => {
        hostWith(MENU_TEXTURES.backdropFull, MENU_TEXTURES.lock);
        const cmds = frame(data({ carouselState: 'locked' as const }));
        expect(beadRects(cmds).length, '未开启不画珠面').toBe(0);
        // `[WXG-T-578]` 锁形改按纹理宽高比出高（192×260 竖长件）⇒ 断言高 = 宽 / aspect。
        const lockBlits = blitsOf(cmds, MENU_TEXTURES.lock);
        expect(lockBlits.length, '锁图 = 橱窗唯一主体').toBe(1);
        const lb = lockBlits[0] as { w: number; h: number; fx?: unknown };
        expect(lb.h).toBeCloseTo(lb.w / MENU_LOCKED_ICON.aspect, 6);
        expect(lb.fx, '锁图不做磨砂/灰度').toBeUndefined();
    });

    it('`[WXG-T-917]` 锁图占位 art 定版：宽 = 作品框宽 × 0.45，锚点 = 玻璃可视区中心', () => {
        hostWith(MENU_TEXTURES.backdropFull, MENU_TEXTURES.lock);
        const lock = blitsOf(frame(data({ carouselState: 'locked' as const })), MENU_TEXTURES.lock)[0] as
            { x: number; y: number; w: number; h: number };
        const w = MENU_V2.art.w * MENU_LOCKED_ICON.scale;
        expect(lock.w).toBeCloseTo(w, 6);
        expect(lock.h).toBeCloseTo(w / MENU_LOCKED_ICON.aspect, 6);
        // 锚点 = `clip` 顶 ↔ 台面 的中点（⛔ 不坐台面；与 `drawShowcaseArt` 的 `avail` 同式）；
        // `[八改]` x 轴 = 玻璃裁切窗中心（150..607 → 378.5），⛔ 名义 art 框中心。
        expect(lock.x + lock.w / 2).toBeCloseTo(MENU_V2.clip.x + MENU_V2.clip.w / 2, 6);
        expect(lock.y + lock.h / 2).toBeCloseTo(ART.y + AVAIL / 2, 6);
    });

    // `[WXG-T-587]` v1 的圆底 `btnArrow` / 矢量向标 `iconArrow*` 已**删键出包** ⇒ 本判据只剩正向部分：
    // 有整枚件就画整枚件，且落位 = `MENU_V2.prev/next` 读数。
    it('翻页钮 = 共享圆木底板（`arrowBg`）+ 抠图左右箭头（`arrowIconLeft/Right`），落位按 `MENU_V2.prev/next`', () => {
        hostWith(MENU_TEXTURES.backdropFull, MENU_TEXTURES.arrowBg, MENU_TEXTURES.arrowIconLeft, MENU_TEXTURES.arrowIconRight);
        const cmds = frame(data());
        const bgs = blitsOf(cmds, MENU_TEXTURES.arrowBg);
        const lefts = blitsOf(cmds, MENU_TEXTURES.arrowIconLeft);
        const rights = blitsOf(cmds, MENU_TEXTURES.arrowIconRight);
        expect(bgs.length).toBe(2);
        expect(lefts.length).toBe(1);
        expect(rights.length).toBe(1);
        expect([bgs[0]!.w, bgs[0]!.h]).toEqual([MENU_V2.prev.w, MENU_V2.prev.h]);
        expect([bgs[1]!.w, bgs[1]!.h]).toEqual([MENU_V2.next.w, MENU_V2.next.h]);
    });

    // `[WXG-T-1031]` 用户曾令「边界缩小一圈」（白色外框 = 1 号珠边界带置灰成近白的误读）；
    // `[WXG-T-1256]` 用户令「主界面珠面绘制与 boss 详情页一致」⇒ 裁圈腿退场（乙案）。
    it('`[WXG-T-1256]` 与详情页同一格表：⛔ 不裁最外一圈，每格 = 1 底块 + 1 珠体', () => {
        hostWith(MENU_TEXTURES.backdropFull);
        const cmds = frame(data());
        expect(CELL_COUNT, '格表 = 全墨表（与 `drawBeadFace` 同源）').toBe(levelThumbFullCells(BOSS).length / 3);
        // 底块横向 / 纵向跨度 = 完整墨盒（含四向外圈，⛔ 内缩一圈）；跨度与滑动位移无关。
        const tiles = tileRects(cmds);
        const spanX = Math.max(...tiles.map((r) => r.x + r.w)) - Math.min(...tiles.map((r) => r.x));
        const spanY = Math.max(...tiles.map((r) => r.y + r.h)) - Math.min(...tiles.map((r) => r.y));
        expect(spanX, '底块跨宽 = 墨盒宽').toBeCloseTo(CONTENT_W + TILE_EDGE - PITCH, 6);
        expect(spanY, '底块跨高 = 墨盒高').toBeCloseTo(CONTENT_ROWS * PITCH + TILE_EDGE - PITCH, 6);
        expectBeadOnShelf(cmds);
    });

    // `[WXG-T-1032]` 用户令「豆面贴着宽或者高对齐，整个图在框中居中展示；debug框整体落在
    // 托盘上，左右居中」⇒ debug框 = `showcaseFrameBox`（纯几何，`[WXG-T-1034]` 压边描边退场），
    // 豆面 contain-fit + 居中；框几何判据在 `meta-menu-wall` 验收⑥（热区同框）。
    it('`[WXG-T-1032]` 豆面贴宽/高对齐且框内居中；压边描边已退场', () => {
        hostWith(MENU_TEXTURES.backdropFull);
        const cmds = frame(data());
        // `[WXG-T-1034]` M3 压边退场：橱窗区不再有 panelBorder/panel 1px 描边矩形。
        const frameStrokes = cmds.filter(
            (c): c is Rect => c.kind === 'rect'
                && typeof c.stroke === 'string'
                && [DEFAULT_PALETTE.panelBorder, DEFAULT_PALETTE.panel].includes(c.stroke)
                && Math.abs(c.w - FRAME.w) < 1 && Math.abs(c.h - FRAME.h) < 1,
        );
        expect(frameStrokes, '压边描边不得再画（豆面框 = 纯几何）').toHaveLength(0);
        // 豆面：至少一维铺满框（贴宽或高对齐），两轴中心 = 框中心。
        const flushW = Math.abs(CONTENT_W - FRAME.w) < 1e-6;
        const flushH = Math.abs(CONTENT_ROWS * PITCH - (FRAME.h - MENU_SHOWCASE_BREATH * 2)) < 1e-6;
        expect(flushW || flushH, '豆面贴着框宽或高对齐').toBe(true);
        const rects = beadRects(cmds);
        const minX = Math.min(...rects.map((r) => r.x));
        const maxX = Math.max(...rects.map((r) => r.x + r.w));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxY = Math.max(...rects.map((r) => r.y + r.h));
        expect((minX + maxX) / 2, '豆面水平居中于框').toBeCloseTo(FRAME.x + FRAME.w / 2, 0);
        expect((minY + maxY) / 2, '豆面垂直居中于框').toBeCloseTo(FRAME.y + FRAME.h / 2, 0);
        expectBeadOnShelf(cmds);
    });

    // `[WXG-T-1035]` 用户四档评估后选「只加描边」（当时沿裁圈内容走）；`[WXG-T-1256]` 乙案
    // ⇒ 改走详情页同一条 `drawThumbOutline` 整体轮廓（沿**全墨**剪影，裁圈版退场）。
    it('`[WXG-T-1256]` 整体轮廓描边（同详情页）：暖可可末笔、覆盖全墨剪影', () => {
        const b = new RenderModelBuilder(DESIGN_W, DESIGN_H);
        b.begin();
        drawShowcaseFace(b, BOSS, FRAME.x, FRAME.y, FRAME.w, FRAME.h, 1, DEFAULT_PALETTE, 'facet-4', 'full');
        const model = b.end();
        const polys = model.commands.filter(
            (c): c is PolygonCommand => c.kind === 'polygon' && c.fill === DEFAULT_PALETTE.shadowInk,
        );
        expect(polys.length, '整体轮廓描边已画（逐边界珠带）').toBeGreaterThan(0);
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of polys) {
            const v = polygonVertices(model, p);
            for (let k = 0; k < v.length; k += 2) {
                if (v[k]! < minX) minX = v[k]!;
                if (v[k]! > maxX) maxX = v[k]!;
                if (v[k + 1]! < minY) minY = v[k + 1]!;
                if (v[k + 1]! > maxY) maxY = v[k + 1]!;
            }
        }
        // 描边骑在最外一圈底块外缘（同详情页）⇒ 四向均覆盖到墨盒边界，⛔ 不再内缩一圈。
        expect(minX, '描边达最外一圈左缘').toBeLessThanOrEqual(CONTENT_LEFT + 1e-6);
        expect(maxX, '描边达最外一圈右缘').toBeGreaterThanOrEqual(CONTENT_LEFT + CONTENT_W - 1e-6);
        expect(minY, '描边达最外一圈底缘').toBeLessThanOrEqual(CONTENT_BOTTOM + 1e-6);
        expect(maxY, '描边达最外一圈顶缘').toBeGreaterThanOrEqual(CONTENT_BOTTOM + CONTENT_ROWS * PITCH - 1e-6);
        // 不外溢一个格距以上（带宽随 pitch 等比，⛔ 不新尺子）。
        expect(minX).toBeGreaterThanOrEqual(CONTENT_LEFT - PITCH);
        expect(maxX).toBeLessThanOrEqual(CONTENT_LEFT + CONTENT_W + PITCH);
        expect(minY).toBeGreaterThanOrEqual(CONTENT_BOTTOM - PITCH);
        expect(maxY).toBeLessThanOrEqual(CONTENT_BOTTOM + CONTENT_ROWS * PITCH + PITCH);
    });
});
