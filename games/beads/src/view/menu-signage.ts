/**
 * 菜单屏珠拼图元（`beadText` 招牌 + 作品格珠拼缩略）— WXG-T-269-S6 · 子单 T-2B。
 *
 * ## 为什么单独成文件（而不是住在 `meta-view.ts`）
 * `meta-view.ts` 的既有职能 = **版面 / 热区 / 容器**（真源 `menu-architecture §5.1–§5.4`）；本文件的职能 =
 * **把布尔位表与关卡 `pattern` 翻成珠体命令**（真源 `games/beads/design/art/specs/menu-wall-signage-spec.md` T-1）。
 * 两个真源、两种变更节奏（档位随 art 回写搬家、版面随 ux 回写搬家），混在一处会让「菜单帧图元差分」（K-6）
 * 与热区表互相牵动。判例形状 = `view/bead-styles/*`（层集住风格文件、调用侧只调）。
 * **装配点仍在 `meta-view::buildMetaView`** ⇒ 本模块不自行决定「画不画、画在哪一带」（L5 同族纪律）。
 *
 * ## S0 五条硬接线约束（`games/beads/design/art/proposals/ui-style-redesign/screens.md` §42–§47）逐条落点
 * ① **招牌腿复用珠体绘制、⛔ 不改珠面 recipe**：招牌 `beadText` 只调 `bead-render.ts::drawFilledBead`（与盘面/托盘珠
 *   **同一通道**）⇒ 系 数恒 **7 命令/颗**（`facet-4` = 1 `rect` plate + 4 `polygon` 扇 + 2 `circle` 孔，
 *   T-1 §0.3）；层集 / 系数 / 倒角 / 风格池零涉入，蜡笔不入。
 *   **缩略腿（作品格 / Boss 图位回退 / 通关书架）自 WXG-T-502 起改为「只画盘面」**：保留 5×5 聚合表，
 *   每块 = **1 条纯色 `rect`**（不画珠子描边/体积）⇒ 缩略图不随珠子样式变化，指令数从 7/颗降到 1/块（用户 2026-10-29 裁）。
 *   ⚠ **缩略默认不传 `maskGauge` ⇒ tint 臂不命中**（`bead-render.ts` 分流注「不传（默认）⇒ tint 臂永不命中
 *   ⇒ 矢量臂逐字节 = 今日」）；烘焙运行时在本仓从未注入（T-221 八裁归档）⇒ 恒走矢量臂
 *   ⇒ 菜单帧图元数**确定可复算**（K-6 的前提）。`[WXG-T-620]` 缩略珠面同走该通道。
 *   `[WXG-T-951 修订 · 用户 2026-12-11 拍板]` **唯一例外 = 详情橱窗**（槽比选关格大 4 倍）：
 *   传 `tintArm = true` ⇒ 珠体与底块同走 mask sprite，矢量臂 8 命令/珠 → 1 条 blit。
 * ② 新增只有布尔位表 ⇒ 位图 +0 KB：字模住 `config/sign-glyphs.ts`，本文件零资产引用、零字体。
 * ③ 只取既有 `palette` 珠色：招牌走 `DEMO_BEAD_INKS`、缩略走 `beadInksFor(level)`，都经 `endpointOf`
 *   （缩略在 `drawFilledBead` 内部）⇒ **零新 hex**（色表锁 46 条 / `68a4b509bb65` 不触动）；
 *   ⛔ 不取 UI token（`text`/`accent_*`），那会把 UI 墨混进珠色族、破坏 C3 色源唯一（T-1 §1.7）。
 * ④ 封箱：本文件只**调用** `drawFilledBead`（招牌 + 缩略珠面），不改其层集/下游 ⇒ 珠面 seal 不触发；
 *   菜单帧的实测口径由 `tests/menu-primitives-capture.ts`（K-6 装置）出数，⛔ 不引纸面值（K-051）。
 * ⑤ **⛔ 不进玩法 `buildRenderModel` 的盘面/托盘命令流**：本模块**只被 `view/meta-view.ts` 引用**，
 *   由 import 图 + 「playing 帧四键 = 封箱基准」双向钉住（`tests/menu-primitives-k6.test.ts`）。
 *
 * ## 热路径纪律（`control-manifest §2` / L4）
 * - **位表渲染零分配**：逐格 `charCodeAt` 比较；入参选项住**模块级复用槽** `beadOpts` / `faceOpts`
 *   （判例 = `bead-render.ts` 的 `styleInput` / `polyWorld` / `tintBlitOpts`；C2 机械锚见测试）。
 * - **缩略聚合一次性缓存**：`WeakMap<关卡, Map<n, 表>>`（判例 = `palette.ts::inksCache`），每帧只 `get`；
 *   表本体 = `number[]` 扁平三元组 `(r, c, colorIdx)` ⇒ 绘制侧零属性解构、零分配。
 * - **零 RNG（L4）**：切块 `floor`、平票取**最小 `colorIdx`**（T-1 §3.1「确定性、可复现；⛔ 禁 Math.random、
 *   ⛔ 禁依赖扫描顺序」——本实现的平票语义由「升序扫 + 严格 `>`」结构性保证）。
 *
 * 层级：view（L3 clean：无 `cc` / DOM / `wx`；⛔ 不 import `game/**` ⇒ L5 视图不持状态）。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { TILE_BLEED } from '../config/tuning/board.js';
import {
    BEAD_COLOR_MAX,
    BEAD_GAP,
    BEAD_SIZE_SMALL,
    DESIGN_W,
    SIGN_BEAD_PITCH,
    SIGN_FACE_FLOOR,
    SIGN_GLYPH_GAP_RATIO,
    SIGN_INK_IDX,
    SIGN_MATRIX_N,
    MENU_SHOWCASE_BREATH,
    MENU_SHOWCASE_CELL_SEAM,
    THUMB_AREA,
    THUMB_BEAD_SHAPE,
    THUMB_MATRIX_N,
    THUMB_TOP_INSET,
    signFaceB,
    GALLERY_IRONED_EDGE_RATIO,
    thumbPitchFor,
    type BeadSizeKind,
} from '../config/tuning.js';
import { signGlyphOf } from '../config/sign-glyphs.js';
import { DEFAULT_BEAD_STYLE_ID } from '../config/bead-styles/registry.js';
import { colorIndexOfChar } from '../config/bead-charset.js';
import type { BeadsLevelRaw } from '../config/levels-data.js';
import { drawThumbOutline, thumbOutlineWidth } from './bead-outline.js';
import {
    DEMO_BEAD_INKS,
    beadColorOf,
    beadDimInksFor,
    beadInksFor,
    relativeLuminance,
    type BeadInks,
    type BeadsPalette,
} from './palette.js';
import {
    drawFilledBead,
    drawLockedBead,
    drawTargetTile,
    type FilledBeadOptions,
    type TargetTileOptions,
} from './bead-render.js';

/**
 * 可变选项槽（同 `bead-styles/contract.ts::WritableBeadStyleInput` 的写法）：逐珠**复用同一对象**写三个字段
 * ⇒ 输入侧零分配。⛔ 不外泄（模块私有）、⛔ 不得跨调用持有（`drawFilledBead` 同步消费即弃）。
 * ⚠ 只写 `size` / `inks` / `targetColorIdx` 三条 ⇒ 其余字段恒 `undefined`（= 默认臂），两条腿共用同槽
 *   也不会串味（`tests/menu-signage-beadtext.test.ts` 以「两次调用只产同一实例」为机械锚）。
 */
type WritableBeadOptions = { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] };
const beadOpts: WritableBeadOptions = {};
/**
 * `[WXG-T-620]` 珠面腿复用槽（`drawBeadFace` 逐珠复用）。与招牌槽分离是
 * 为避免「招牌写 `targetColorIdx`、珠面不写」的跨腿串味（两腿省一行清字段，不共用实例）。
 * `[WXG-T-910]` 起加写 `maskGauge` / `hideHole`（随豆径档，与盘面同参）⇒ tint 臂与盘面
 * 同命中；旧 T-620「不传 maskGauge ⇒ 恒矢量臂」裁定被用户「缩略与盘面珠面一致」令更替。
 * ⚠ `maskGauge` **每帧无条件覆写**（`tintArm ? 档位 : undefined`）⇒ 橱窗开、其余消费方关，
 * ⛔ 不靠「上次调用没写」保持关闭（跨调用串味，S4 守卫）。
 */
const faceOpts: WritableBeadOptions = {};
/** `[WXG-T-910]` 底块腿复用槽（pass 1 `drawTargetTile` 与盘面 `tileOpts` 同参；零分配）。 */
const faceTileOpts: { -readonly [K in keyof TargetTileOptions]: TargetTileOptions[K] } = {};

/** 位表「有珠」格字符码点（`'#'`，与 `config/sign-glyphs.ts` 同口径）。 */
const HASH_CODE = 0x23;
/** `[WXG-T-623]` 关卡 `pattern` 的锁定格字符码点（`'x'`，与 `entities/grid.ts` 同口径）。 */
const LOCK_CODE = 0x78;

/**
 * `[WXG-T-271 / ADR-0031 DEC=C′]` 宿主注入的**位图缩略可用性**查询（与 tint 运行时同型的注入式）。
 *
 * 给一个关卡，返回可 blit 的 `textureId`（非位图关 / 未装载 ⇒ `undefined`）。
 * 默认 `undefined` = 位图臂不存在 ⇒ `drawLevelThumb` 逐字节 = 今日程序化缩略（**绿线锚**）。
 * ⛔ src 不知 boss 是谁、不知资产在哪——映射（`BOSS_THUMB_TEXTURES`）与就绪判断全在宿主。
 */
let _thumbBitmap: ((level: BeadsLevelRaw) => string | undefined) | undefined;

/** 宿主注入位图缩略解析器（适配层调一次）；传 `undefined` 即关闭位图臂（= 今日行为）。 */
export function setLevelThumbBitmapResolver(
    resolver: ((level: BeadsLevelRaw) => string | undefined) | undefined,
): void {
    _thumbBitmap = resolver;
}

// ───────────────────────────────────────────── 招牌墨（S0 约束③ / T-1 §1.7）

/** 相对亮度最高的一档（1-based 珠色索引；确定性派生、模块级一次算定，⛔ 不落 hex）。 */
function brightestInkIdx(inks: BeadInks): number {
    let best = 1;
    let bestLum = -1;
    for (let i = 0; i < inks.hexes.length; i++) {
        const lum = relativeLuminance(inks.hexes[i]!);
        if (lum > bestLum) {
            bestLum = lum;
            best = i + 1;
        }
    }
    return best;
}

/**
 * 招牌墨索引 = `SIGN_INK_IDX`；其为 **0**（art 未定值，T-1 §1.7 明文「本轮不写死」）⇒ 按该节**建议口径**
 * 确定性派生 =「demo 十色中 `relativeLuminance` 最高的一档」（在册通道，零新算式发明）。
 * ⚠ 真机观感裁定后 art 回写 `SIGN_INK_IDX`（1..10）即覆盖本派生 ⇒ 一行改值、无第二通道。
 */
export const SIGN_INK_COLOR_IDX: number =
    SIGN_INK_IDX > 0 ? SIGN_INK_IDX : brightestInkIdx(DEMO_BEAD_INKS);

// ───────────────────────────────────────────── beadText 渲染器（卡 A）

let warnedMissingGlyph = false;

/** 测试专用：复位一次性告警门（判例 = `palette.ts::resetPaletteFallbackWarnings`）。 */
export function resetSignageWarnings(): void {
    warnedMissingGlyph = false;
}

/** 招牌几何（由档参数派生；`signBands()` 与 `drawBeadText()` **共用**同一算式 ⇒ 无第二份换算）。 */
function signBoxOf(n: number, d: number): { box: number; gap: number } {
    const box = n * d;
    return { box, gap: box * SIGN_GLYPH_GAP_RATIO };
}

/**
 * 招牌带**外接框**（T-1 §2.2 关系不变式的读数口；`SIGN_BAND_PAD` 已随 v1 链退役 ⇒ v2 档净空由
 * `MENU_V2.sign` 与 `MENU_V2.art` 的坐标图读数直接保证）。
 * `centerY` 语义 = **外接框中心**（主理人裁定；替 T-2A 系统字体的 `baseline: 'middle'`，
 * 闭合漂移 D-1：按 baseline 生长时字高 120 的顶会撞资源条带）。
 */
export function signBands(
    glyphCount: number,
    centerY: number,
    n: number = SIGN_MATRIX_N,
    d: number = SIGN_BEAD_PITCH,
): { x: number; yMin: number; yMax: number; w: number; h: number } {
    const { box, gap } = signBoxOf(n, d);
    const w = glyphCount * box + Math.max(0, glyphCount - 1) * gap;
    return { x: (DESIGN_W - w) / 2, yMin: centerY - box / 2, yMax: centerY + box / 2, w, h: box };
}

/**
 * 画一串珠拼字（`beadText`），返回**实际画出的珠数**（0 ⇒ 调用方可回落文字占位；二者互斥 ⇒
 * 「不同时上屏两份」是**结构保证**而非约定，T-1 §5 可访问性条：招牌以文本 Alternative 暴露）。
 *
 * 位表换算（T-1 §0.5，设计空间 **y 向上、原点左下**，`control-manifest §8`）：
 * - 单字外接框 = `n·d × n·d`；字间 = 半字宽 `(n/2)·d` ⇒ 总宽 `5.5·n·d`（`n=8` 退化为原文 `44d`）。
 * - 第 `r` 行珠心 `y = glyphTop − (r + 0.5)·d`（**`rows[0]` = 视觉顶行**）；
 *   第 `c` 列珠心 `x = glyphLeft + (c + 0.5)·d`（`c00` = 视觉最左列）。
 * - 珠面走**口径 B（真几何）**：绘制外缘 `size = d − BEAD_GAP`，再经 `targetColorIdx` 触发的等比内缩
 *   `× 26/30` ⇒ 面 `= (d − GAP) × 26/30`（`d = 12 ⇒ 8.67 ≥ SIGN_FACE_FLOOR 8`，与 T-1 §1.4 推荐档逐值同）。
 *
 * ⚠ 未知字符 / 位表边长与档不符 ⇒ 跳过该字（保留其字槽 ⇒ 版面不移位）+ **一次性告警**；
 * ⛔ 不猜字形、⛔ 不自拟位表（字模只准来自 `config/sign-glyphs.ts` = art 域）。
 *
 * @param text    待拼串（生产侧只传 `COPY_TOKENS.app_name`，⛔ 不散字面）
 * @param centerY 外接框中心 y
 * @param n       字模阵边长（缺省 `SIGN_MATRIX_N`；K-6 差分/回落档可传 `SIGN_FALLBACK_MATRIX_N`）
 * @param d       珠距（缺省 `SIGN_BEAD_PITCH`）
 * @param inkIdx  珠色索引（缺省 {@link SIGN_INK_COLOR_IDX}）
 * @param inks    墨水组（缺省 demo 十色；T-1 §1.7「demo 十色够用」= 现 9 关最大色索引 9）
 */
export function drawBeadText(
    builder: RenderModelBuilder,
    text: string,
    centerY: number,
    n: number = SIGN_MATRIX_N,
    d: number = SIGN_BEAD_PITCH,
    inkIdx: number = SIGN_INK_COLOR_IDX,
    inks: BeadInks = DEMO_BEAD_INKS,
): number {
    const { box, gap } = signBoxOf(n, d);
    const count = text.length;
    const totalW = count * box + Math.max(0, count - 1) * gap;
    const left0 = (DESIGN_W - totalW) / 2;
    const top = centerY + box / 2;
    const outer = d - BEAD_GAP; // 口径 B 的**外缘**（面 = outer × 26/30 由渲染侧等比内缩给出）
    let beads = 0;
    for (let i = 0; i < count; i++) {
        const code = text.codePointAt(i)!;
        const glyph = signGlyphOf(code);
        if (glyph === undefined || glyph.n !== n) {
            if (!warnedMissingGlyph) {
                warnedMissingGlyph = true;
                console.warn(
                    `[beads] beadText: 码点 ${code} 无 n=${n} 字模 ⇒ 跳过该字（位表真源 = config/sign-glyphs.ts，` +
                    '字模归 art 单，工程侧不猜字形；本条仅告警一次）',
                );
            }
            if (code > 0xffff) i++;
            continue;
        }
        if (code > 0xffff) i++;
        const glyphLeft = left0 + i * (box + gap);
        const rows = glyph.rows;
        for (let r = 0; r < n; r++) {
            const row = rows[r]!;
            const y = top - (r + 0.5) * d;
            for (let c = 0; c < n; c++) {
                if (row.charCodeAt(c) !== HASH_CODE) continue;
                beadOpts.size = outer;
                beadOpts.inks = inks;
                beadOpts.targetColorIdx = inkIdx;
                drawFilledBead(builder, glyphLeft + (c + 0.5) * d, y, inkIdx, beadOpts);
                beads++;
            }
        }
    }
    return beads;
}

// ───────────────────────────────────────────── 作品格缩略（卡 C）

/**
 * 关卡 `pattern` → `n×n` 主色块聚合（**保识别不保细节**，T-1 §3.1 逐字落码）：
 *
 * ```
 * rowRange = [ floor(r·rows/n) , max(r0+1, floor((r+1)·rows/n)) )      （列同理，块尺寸 ∈ {⌊R/n⌋,⌈R/n⌉}）
 * tally    = 块内字符计数，忽略 '.'（空）与 'x'（不可填 / 无墨）
 * tally 空 ⇒ 该位**不画珠**（露纸底，⛔ 不画「空珠」）
 * 否则     ⇒ 1 颗珠，colorIdx = 块内计数最大者；平票 ⇒ 取 colorIdx **最小**者
 * ```
 *
 * 返回**扁平三元组表** `[r, c, colorIdx, ...]`（row-major）⇒ 绘制侧零对象解构、零分配。
 * 表内容只依赖 `pattern` 与 `n`（⛔ 不依赖墨 / 皮肤 / 帧号）⇒ 换肤不会让缩略变味、缓存也不需失效键。
 * ⚠ 本函数**只在缓存未命中时**被调（一次性烘焙）⇒ 内部 `row[x]` 造临时串属合规；每帧路径走 {@link levelThumbCells}。
 */
const _thumbCache = new WeakMap<BeadsLevelRaw, Map<number, readonly number[]>>();

/** 聚合用的模块级计数槽（只在一次性烘焙里用，⛔ 不进每帧路径；长度 = `BEAD_COLOR_MAX + 1`）。 */
const _tally: number[] = new Array<number>(BEAD_COLOR_MAX + 1).fill(0);

function aggregateThumb(level: BeadsLevelRaw, n: number): readonly number[] {
    const pattern = level.pattern;
    const rows = pattern.length;
    const cols = level.cols;
    const out: number[] = [];
    for (let r = 0; r < n; r++) {
        const r0 = Math.floor((r * rows) / n);
        const r1 = Math.max(r0 + 1, Math.floor(((r + 1) * rows) / n));
        for (let c = 0; c < n; c++) {
            const c0 = Math.floor((c * cols) / n);
            const c1 = Math.max(c0 + 1, Math.floor(((c + 1) * cols) / n));
            for (let k = 0; k <= BEAD_COLOR_MAX; k++) _tally[k] = 0;
            for (let y = r0; y < Math.min(r1, rows); y++) {
                const row = pattern[y];
                if (row === undefined) continue;
                const limit = Math.min(c1, row.length);
                for (let x = c0; x < limit; x++) {
                    const idx = colorIndexOfChar(row[x]!);
                    if (typeof idx !== 'number') continue; // '.' / 'x' ⇒ 无墨，不计入 tally
                    _tally[idx] = (_tally[idx] ?? 0) + 1;
                }
            }
            let bestIdx = 0;
            let bestCount = 0;
            for (let k = 1; k <= BEAD_COLOR_MAX; k++) {
                const count = _tally[k] ?? 0;
                if (count > bestCount) {
                    bestCount = count;
                    bestIdx = k; // 升序 + 严格 `>` ⇒ 平票结构性留在最小 colorIdx
                }
            }
            if (bestCount > 0) out.push(r, c, bestIdx);
        }
    }
    return out;
}

/** 取聚合表（命中缓存 ⇒ 零分配；这是每帧唯一走到的入口）。 */
export function levelThumbCells(level: BeadsLevelRaw, n: number = THUMB_MATRIX_N): readonly number[] {
    let byN = _thumbCache.get(level);
    if (byN === undefined) {
        byN = new Map<number, readonly number[]>();
        _thumbCache.set(level, byN);
    }
    const hit = byN.get(n);
    if (hit !== undefined) return hit;
    const cells: readonly number[] = Object.freeze(aggregateThumb(level, n));
    byN.set(n, cells);
    return cells;
}

/** 该关该档的缩略珠数（= 表长 / 3）⇒「单格 ≤ `THUMB_BEADS_MAX`(25)」硬判据的读数口。 */
export function levelThumbBeads(level: BeadsLevelRaw, n: number = THUMB_MATRIX_N): number {
    return levelThumbCells(level, n).length / 3;
}

/**
 * 画一格作品缩略（**案乙**：格顶内缩 `THUMB_TOP_INSET` ⇒ `THUMB_AREA` 见方，底部 `THUMB_STAR_BAND`
 * 留给星；现装占位格几何不动 ⇒ 零版面扰动、零 §3 变更）。
 *
 * 墨走 `beadInksFor(level)` ⇒ 与关卡色板同源（C3 色源唯一，⛔ 不建「UI 简化色表」）。
 * `[WXG-T-502]`（用户 2026-10-29：「珠子样式可以在缩略图里面不展示，只是展示盘面」）：
 * **只画盘面** —— 聚合表不动，每块画一个纯色方块（`pitch − BEAD_GAP`），不调珠子绘制腿
 * ⇒ 缩略图不随珠子风格/描边变化，指令数从 7/颗降到 1/块。
 *
 * @param x       格**左缘**
 * @param yBottom 格**下缘**（本设计空间 y 向上）
 * @param w       格宽
 * @param h       格高
 * @param n       缩略档（缺省 `THUMB_MATRIX_N`；K-6 差分传 4 / 3 ⇒ 同帧对照）
 * @param area    缩略区边长（缺省 `THUMB_AREA`；Boss 图位传图位宽 ⇒ 大图）
 * @param inkOverride `[WXG-T-281]` 墨集覆盖（未通关置灰传 `palette.beadGrayInksFor`）；
 *                    给了 ⇒ **不走位图臂**（预烘彩图无灰度版）⇒ 落程序化缩略。
 */
export function drawLevelThumb(
    builder: RenderModelBuilder,
    level: BeadsLevelRaw,
    x: number,
    yBottom: number,
    w: number,
    h: number,
    n: number = THUMB_MATRIX_N,
    area: number = THUMB_AREA,
    inkOverride?: BeadInks,
    alpha?: number,
): void {
    if (alpha !== undefined && alpha <= 0) return;
    const cells = levelThumbCells(level, n);
    if (cells.length === 0) return;
    // `area` 缺省 = `THUMB_AREA` ⇒ pitch/outer 逐字 = 旧 `thumbPitchFor(n)`/`thumbOuterFor(n)`（向后兼容）。
    const pitch = area / n;
    const left = x + (w - area) / 2;
    const top = yBottom + h - THUMB_TOP_INSET;
    // `[WXG-T-271 / ADR-0031 DEC=C′]` 位图臂：宿主命中 textureId ⇒ 原图按面铺满缩略区（1 条 blit）；
    // 未命中 / 未注入 ⇒ 落下方程序化缩略（绿线锚 = 逐字节今日）。blit x/y = 左下（同 rect）⇒ 顶缘减一面得下缘。
    const texId = inkOverride === undefined ? _thumbBitmap?.(level) : undefined;
    if (texId !== undefined) {
        builder.blit(texId, left, top - area, area, area, alpha !== undefined && alpha < 1 ? { alpha } : undefined);
        return;
    }
    // `[WXG-T-502]` 程序化腿 = **只画盘面**：每聚合块一个纯色方块（不画珠子描边/体积）。
    // 尺寸 = `pitch − BEAD_GAP` ⇒ 保留格缝、读作拼豆网格；色取关卡墨集（C3 单源）。
    const inks = inkOverride ?? beadInksFor(level);
    const block = pitch - BEAD_GAP;
    const fillAlpha = alpha !== undefined && alpha < 1 ? { alpha } : undefined;
    for (let i = 0; i < cells.length; i += 3) {
        const r = cells[i]!;
        const c = cells[i + 1]!;
        const idx = cells[i + 2]!;
        const cx = left + (c + 0.5) * pitch;
        const cy = top - (r + 0.5) * pitch;
        builder.rect(cx - block / 2, cy - block / 2, block, block, {
            fill: beadColorOf(inks, idx),
            ...(fillAlpha ?? {}),
        });
    }
}

/** 缩略面读数（口径 B，供判据 / K-6 台账用，⛔ 不参与绘制）。 */
export function thumbFaceB(n: number = THUMB_MATRIX_N): number {
    return signFaceB(thumbPitchFor(n));
}

/** `[WXG-T-613]` 完整豆面缓存（逐珠 [r,c,colorIdx]；'.'/'x' 无墨跳过；WeakMap ⇒ 每帧零分配）。 */
const _fullCache = new WeakMap<BeadsLevelRaw, readonly number[]>();

/**
 * `[WXG-T-613]` **完整豆面表**：盘面真实 rows×cols 逐珠色号（非聚合）。
 * 与 {@link levelThumbCells}（固定 n 聚合档）并存的另一档；缓存同 WeakMap 结构。
 */
export function levelThumbFullCells(level: BeadsLevelRaw): readonly number[] {
    const hit = _fullCache.get(level);
    if (hit !== undefined) return hit;
    const pattern = level.pattern;
    const out: number[] = [];
    for (let r = 0; r < pattern.length; r++) {
        const row = pattern[r]!;
        for (let c = 0; c < row.length; c++) {
            const idx = colorIndexOfChar(row[c]!);
            if (typeof idx !== 'number') continue; // '.' / 'x' ⇒ 无墨
            out.push(r, c, idx);
        }
    }
    const cells = Object.freeze(out);
    _fullCache.set(level, cells);
    return cells;
}

/** `[WXG-T-623]` 锁定格（`x`）扁平二元组 `[r, c, ...]` 缓存（WeakMap ⇒ 每帧零分配）。 */
const _lockedCache = new WeakMap<BeadsLevelRaw, readonly number[]>();

/** `[WXG-T-623]` 关卡 `pattern` 的 `x` 锁定格表；`entity/grid.ts` 把 `x` 判 `locked`（`.` 是 void）⇒ 只收 `x`。 */
export function levelThumbLockedCells(level: BeadsLevelRaw): readonly number[] {
    const hit = _lockedCache.get(level);
    if (hit !== undefined) return hit;
    const pattern = level.pattern;
    const out: number[] = [];
    for (let r = 0; r < pattern.length; r++) {
        const row = pattern[r]!;
        for (let c = 0; c < row.length; c++) {
            if (row.charCodeAt(c) === LOCK_CODE) out.push(r, c);
        }
    }
    const cells = Object.freeze(out);
    _lockedCache.set(level, cells);
    return cells;
}

/** `[2026-11-20 · WXG-T-1006 五改]` 有墨格包围盒（含 `x` 锁定格）；只读、WeakMap 缓存 ⇒ 每帧零分配。 */
export interface ThumbInkBounds {
    readonly minR: number;
    readonly maxR: number;
    readonly minC: number;
    readonly maxC: number;
}

const _boundsCache = new WeakMap<BeadsLevelRaw, ThumbInkBounds>();

/**
 * `[2026-11-20 · WXG-T-1006 五改]` 关卡图案的**有墨包围盒**（⛔ 不是 rows×cols 名义阵）：
 * 关卡数据保留 1 行 / 1 列空边（如 L9 曼陀罗占 rows 1..28 / cols 1..28）⇒ 直接按名义阵
 * 居中的话，视觉图案会在右侧与底侧各缩进一颗珠。主菜单橱窗改为「内容包围盒居中 +
 * 底边贴台面」，本函数是该判据的唯一来源。
 */
export function levelThumbInkBounds(level: BeadsLevelRaw): ThumbInkBounds | undefined {
    const hit = _boundsCache.get(level);
    if (hit !== undefined) return hit;
    const full = levelThumbFullCells(level);
    const locked = levelThumbLockedCells(level);
    if (full.length === 0 && locked.length === 0) return undefined;
    let minR = Infinity;
    let maxR = -1;
    let minC = Infinity;
    let maxC = -1;
    for (let i = 0; i < full.length; i += 3) {
        const r = full[i]!;
        const c = full[i + 1]!;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
    }
    for (let i = 0; i < locked.length; i += 2) {
        const r = locked[i]!;
        const c = locked[i + 1]!;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
    }
    const b: ThumbInkBounds = Object.freeze({ minR, maxR, minC, maxC });
    _boundsCache.set(level, b);
    return b;
}

/**
 * `[WXG-T-613]` **完整豆面**（用户令「九宫格缩略完整按照盘面来实现」）：盘面真实
 * rows×cols 逐珠等比缩放——珠距 = min(w/cols, h/rows)（方形珠、保持盘面宽高比、
 * 双向居中）。缝恒 `BEAD_GAP`，唯 **超大盘**（pitch < `BEAD_GAP`×2，如 30×30 → pitch 2.3）
 * 缝随 pitch 压缩至 40% 占比——否则缝吃掉 87% 格距，珠块 <0.5px 视觉消失；
 * 常规关（pitch ≥ 4.92）恒走 `BEAD_GAP` 支路 ⇒ 块边不漂移。墨源与 {@link drawLevelThumb}
 * 同口径（C3 单源）。⛔ **不接位图臂**：
 * 预烘缩略图是聚合档内容，blit 会冒充完整豆面。旧聚合档保留（主菜单走马灯 / 死链仍走）。
 * `[WXG-T-616]` **唯一珠面绘制腿**：选关九宫格与**关卡详情橱窗**共用（用户令「两边绘制方式
 * 保持一致，抽象出独立方法」）——珠体参数只在本函数一处，后期优化只改这里。
 * `[WXG-T-620]` 用户令「直接接入游戏中的珠面纹理」⇒ 珠体腿改调 `drawFilledBead`
 * （与盘面 / 托盘 / 招牌**同一通道**，facet-4 层集 = 1 rect + 4 polygon + 2 circle：
 * 暗底环 / 四向刻面 / 孔环 / 孔底），自绘糖珠（剪影 + 暗面弧 + 柔光 + 高光点）整组退役——
 * 菜单不再有第二套珠面 recipe（K-042 同族：recipe 唯一真源 = `bead-styles/facet-4.ts`）。
 * `[WXG-T-910]` 用户报「缩略图的珠面和游戏珠面不一致」⇒ **同臂同参**：`maskGauge` / `hideHole`
 * 随豆径档透传（与 `play-page` 同式）、pass 1 底块同传 tile opts ⇒ tint 注入时缩略与盘面
 * 同走 mask sprite（等比缩放）。根因 = 旧 T-620 不传 `maskGauge` ⇒ 缩略恒矢量臂，而矢量臂的
 * 1dp 绝对描边 / 整数孔径在缩略小尺度被比例放大 ⇒ 珠面读作「小环」≠ 盘面圆角刻面珠。
 * 矢量回退臂（tint 未注入）命令流不变：`maskGauge` 不进风格输入、默认档 `hideHole=false`。
 * ⚠ **不传 `targetColorIdx`**：那道闸会触发 `BEAD_DRAW_INSET` 等比内缩（面 = 珠体 ×26/30），
 * 缩略槽里没有 B0 底图可露、且交叠 1.10 时暗底环会多啃邻珠 ≈18% 面 ⇒ 珠体边长即面径。
 * 珠体边长 < `minBeadEdge` 的超大盘回退方块（1px 级孔环糊成噪点）。
 * `[WXG-T-622]` 回退判据 = **珠体边长**（`pitch × diameterRatio`），选关格与详情橱窗同一条换算
 * ⇒ 同一关只要珠体够大就两边都画珠（14×14 从选关格「方块」修正为珠面）；30×30 这类选关槽
 * 物理上画不清的盘仍回退，详情页槽大 4 倍照画——差异来自各自 pitch，不是两套规则。
 * `[WXG-T-623]` **构图补齐**（用户令「缩略图按盘面缩小版」）：① 有目标色的格先铺一盘面同款
 * `drawTargetTile`（B0 目标色底块，`edge` 档；珠体 1.10 交叠只露四格交角的小菱形 ⇒ 缩略读作
 * 连续马赛克而非「纸底上的散珠」）；② `x` 锁定格按盘面口径 `drawLockedBead`（灰紫平珠 + 45° 叉，
 * 叉线宽按缩略尺度取 1，盘面 30 边长时仍是 2）；③ `.` void 格不铺底、不画珠（保留纸底，与盘面
 * 「露背景」同义）。⚠ 底块**必须先整批铺完再画珠**：珠体 1.10 > pitch，若逐格「底→珠」交错，
 * 后一格的底块外扩 0.5 会啃掉前一格珠体的右/下沿。
 *
 * @param x       槽**左缘**；@param yBottom 槽**下缘**（y-up）；@param w/@param h 槽宽高
 * @param inkOverride 墨集覆盖（未通关置灰，同 `drawLevelThumb`）
 * @param styleId 当前应用的珠体风格（玩家设置档；缺省 ⇒ `DEFAULT_BEAD_STYLE_ID`）。
 *   `[WXG-T-621]` 用户令「应该用当前应用的珠面效果绘制缩略图」⇒ 宿主把
 *   `MetaViewData.beadStyle` 透传到这里，再写进 `faceOpts.styleId` ⇒ 换肤即换缩略图珠面。
 * @param palette 界面色板（`[WXG-T-623]` 锁定格 `locked` / 叉线 `background` 的唯一色源，⛔ 不自拟 hex）。
 * @param beadSize 豆径档（`[WXG-T-910]` 与盘面同参：小豆档 ⇒ `hideHole` + `holeless`；缺省 = 满豆）。
 * @param anchor   `[WXG-T-918]` 盘的竖向锚：`'center'`（缺省，槽内垂直居中）｜`'bottom'`
 *   （图案**实际底缘**贴 `yBottom`，高盘宽盘同口径 —— 详情页「图案落在托盘上」用）。
 * @param flat     `[WXG-T-952]` 纯色缩略腿：`true` ⇒ **不画珠面**（不调 `drawFilledBead`），
 *   逐格铺**色板基础颜色**方块（回退档同款；判例 T-502「缩略只展示盘面」）。选关格用；
 *   用户令「缩略图的珠面 tint 可以省略，看不清楚」⇒ 保持图案清晰、零珠面纹理。
 * @param beadGap `[WXG-T-1038/1040]` 详情专用留缝档：给定后刻面珠面边长 = `pitch − beadGap`
 *   （缺省仍为 `pitch × diameterRatio` 交错档）；描边仍贴**整体轮廓**（隐含底块 `pitch+2×TILE_BLEED`）
 *   ⇒ 连续闭环且落在珠面外缘，底面按描边半宽抬升 ⇒ 描边外缘仍压台面接触线。⛔ 选关格 / 盘面不传本参。
 * @param tintArm `[WXG-T-951 修订 · 用户 2026-12-11 拍板]` 允许走 tint 臂（**详情橱窗专用**，
 *   其余消费方缺省 `false` ⇒ 逐字节 = 今日）。`true` ⇒ 珠体 + 底块**同传** `maskGauge`。
 *   ⛔ **只传一半会被层序反噬**：`drawTargetTile` 未命中时回落的是**主 `Graphics` rect**，
 *   而宿主 `graphics` 恒在 blit 载体之上（`play-page.ts` 真机复验注）⇒ 底块会反盖珠体 blit、
 *   珠面整片消失。两腿共用同一 `styleId` + 同一 gauge，且 `MASK_ID_TABLE` 与 `MASK_TILE_ID_TABLE`
 *   风格集合一致 ⇒ 白名单**同进同退**，结构性排除该中间态。
 *   底块改走 tile mask 会带出格面槽斜面 = 盘面 B0 的样子（用户「缩略 = 盘面缩小版」令，T-910）。
 */
export function drawBeadFace(
    builder: RenderModelBuilder,
    level: BeadsLevelRaw,
    x: number,
    yBottom: number,
    w: number,
    h: number,
    palette: BeadsPalette,
    inkOverride?: BeadInks,
    styleId?: string,
    beadSize?: BeadSizeKind,
    anchor: 'center' | 'bottom' = 'center',
    flat = false,
    beadGap?: number,
    ironed = false,
    tintArm = false,
): void {
    const cells = levelThumbFullCells(level);
    const locked = levelThumbLockedCells(level);
    if (cells.length === 0 && locked.length === 0) return;
    const rows = level.pattern.length;
    const cols = level.cols;
    // `[WXG-T-1052 → T-1055]` **全部缩略消费方按有墨包围盒 contain-fit**（详情留缝档 T-1052、
    // 选关格 flat 腿 T-1055，口径 = 主菜单橱窗 `[WXG-T-1006/1032]`，判据源同为 `levelThumbInkBounds`）：
    // 关卡数据带空边（如 L9 曼陀罗名义 30×30、墨 24×24）⇒ 按名义阵布局图案被摊薄
    // （选关格 pitch 3.3px，用户 2026-11-24 令「第九关缩略图是不是太小了」；详情侧 T-1052 同源）。
    // 墨界 = 名义阵的关（现 A00 其余八关）换算逐字节不变；无墨 ⇒ 回落名义阵。
    const bounds = levelThumbInkBounds(level);
    const c0 = bounds === undefined ? 0 : bounds.minC;
    const r0 = bounds === undefined ? 0 : bounds.minR;
    const spanCols = bounds === undefined ? cols : bounds.maxC - bounds.minC + 1;
    const spanRows = bounds === undefined ? rows : bounds.maxR - bounds.minR + 1;
    const pitch = Math.min(w / spanCols, h / spanRows);
    const left = x + (w - spanCols * pitch) / 2 - c0 * pitch;
    // `[WXG-T-1040]` 详情留缝档把底缘**抬升** `W/2 + TILE_BLEED`：整体轮廓描边骑在隐含底块边线上，
    // 外缘恰落回 yBottom（台面接触线），描边带完整露出且不压台面；其余消费方零变化。
    const anchorY = anchor === 'bottom' && beadGap !== undefined
        ? yBottom + thumbOutlineWidth(pitch) / 2 + TILE_BLEED
        : yBottom;
    // `'bottom'`：宽盘也把**有墨底缘**贴到 anchorY（`r0 + spanRows` = 末个有墨行的下一格边线）；
    // `'center'` = **墨盒**槽内居中 `[WXG-T-1058]`：旧式 `(h + (r0+spanRows)×pitch)/2` 把顶部 `r0` 行
    // 空边也算进被居中盒 ⇒ 带空边盘（L9 墨 3..26）整盒下移 1 pitch，底缘越槽压星带（用户真机裁
    // 「boss 关缩略图被下面星星覆盖一点，整体靠下」）；现式 = 槽余量居中分配 + 墨盒落位，与水平腿同构。
    // bounds 缺省（r0=0、spanRows=rows）时两式逐字节等价 ⇒ 其余八关零漂移。
    const top = anchor === 'bottom'
        ? anchorY + (r0 + spanRows) * pitch
        : anchorY + (h - spanRows * pitch) / 2 + (r0 + spanRows) * pitch;
    const inks = inkOverride ?? beadInksFor(level);
    // `[WXG-T-951]` 缩略**默认不走 tint 臂**（用户 2026-11-15 令「珠面图案 tint 可以省略，看不清楚」）：
    // 不写 `maskGauge` ⇒ `drawFilledBead` 的 tint 分支不命中，珠面/底块一律画矢量刻面，
    // 缩略尺寸下也能看清珠面图案。`hideHole` 仍随豆径档（小豆档无孔，与盘面同参，T-910）。
    // `[WXG-T-951 修订 · 用户 2026-12-11 拍板]` 详情橱窗（槽大 4 倍）传 `tintArm` ⇒ 两腿同开；
    // ⛔ 两腿**必须同 gauge**（见 @param tintArm：只开珠体 ⇒ 底块 Graphics rect 反盖珠体 blit）。
    // 无条件覆写（含 `undefined`）⇒ 跨调用零串味。
    const sizeSmall = beadSize === BEAD_SIZE_SMALL;
    const gauge = tintArm ? (sizeSmall ? 'holeless' : 'holed') : undefined;
    faceOpts.hideHole = ironed || sizeSmall;
    faceOpts.maskGauge = gauge;
    faceTileOpts.maskGauge = gauge;
    faceTileOpts.styleId = styleId ?? DEFAULT_BEAD_STYLE_ID;
    const gap = pitch < BEAD_GAP * 2 ? pitch * 0.4 : BEAD_GAP;
    const block = ironed ? pitch : pitch - gap;
    // `[WXG-T-622]` 回退判据量**实际画出的珠体**（不是方块腿的 block）⇒ 选关格 / 详情橱窗
    // 共用同一条换算，缝占比高的小盘不再被误判成方块。
    // `[WXG-T-1038/1040]` 详情留缝档：珠面 = 格距 − 缝（盘面 B0 同口径），⛔ 仍零新尺子。
    // `[T-1040]` 描边改骑整体轮廓（隐含底块）而非珠面 ⇒ 缝宽固定，不再需要带宽下限。
    const beadEdge = ironed
        ? pitch * GALLERY_IRONED_EDGE_RATIO
        : beadGap === undefined
          ? pitch * THUMB_BEAD_SHAPE.diameterRatio
          : Math.max(1, pitch - beadGap);
    // `[WXG-T-952]` 纯色缩略腿（选关格）恒走回退方块：珠面 / tint 一律不画，图案才看得清。
    const shaped = !flat && beadEdge >= THUMB_BEAD_SHAPE.minBeadEdge;
    // `[WXG-T-926 / T-928]` 珠面描边：art 二裁暖可可黑、单层实线、随 pitch 等比；
    // 各种珠面展示统一启用（**先底块 / 珠体、后轮廓** ⇒ 线条压在珠面上缘，用户令「盖在珠面上面」）。
    // 帖序放在函数末尾（pass 2 之后）。
    if (shaped) {
        faceOpts.size = beadEdge;
        faceOpts.inks = inks;
        faceOpts.styleId = styleId ?? DEFAULT_BEAD_STYLE_ID;
    }
    // pass 1：目标色底块（盘面 B0 同图元同臂；`. / x` 无目标色 ⇒ 天然跳过）。
    for (let i = 0; i < cells.length; i += 3) {
        const cx = left + (cells[i + 1]! + 0.5) * pitch;
        const cy = top - (cells[i]! + 0.5) * pitch;
        drawTargetTile(builder, cx, cy, cells[i + 2]!, inks, pitch, faceTileOpts);
    }
    // pass 1b：`x` 锁定格（盘面口径 = 灰紫平珠 + 45° 叉；叉线宽随缩略尺度收到 1）。
    for (let i = 0; i < locked.length; i += 2) {
        const cx = left + (locked[i + 1]! + 0.5) * pitch;
        const cy = top - (locked[i]! + 0.5) * pitch;
        drawLockedBead(builder, cx, cy, palette, shaped ? beadEdge : block, 1);
    }
    // pass 2：珠体 / 方块（必须晚于全部底块，见函数头注）。
    for (let i = 0; i < cells.length; i += 3) {
        const r = cells[i]!;
        const c = cells[i + 1]!;
        const idx = cells[i + 2]!;
        const cx = left + (c + 0.5) * pitch;
        const cy = top - (r + 0.5) * pitch;
        if (shaped) {
            drawFilledBead(builder, cx, cy, idx, faceOpts);
        } else {
            // `[WXG-T-951]` 回退档取**色板基础颜色**（用户令：不要 base/edge 中点这类派生色）。
            builder.rect(cx - block / 2, cy - block / 2, block, block, {
                fill: beadColorOf(inks, idx),
            });
        }
    }
    // `[WXG-T-928]` 轮廓压在珠面**之上**（末笔）：边界珠外缘 W 宽的黑线直接盖住珠面边沿。
    drawThumbOutline(builder, level, left, top, pitch, shaped ? beadEdge : block, palette.shadowInk);
}

/** `[WXG-T-1035]` 裁圈剪影描边的占用表按关卡缓存 ⇒ 菜单逐帧零闭包分配。 */
type ShowcaseOcc = {
    readonly minR: number;
    readonly maxR: number;
    readonly minC: number;
    readonly maxC: number;
    readonly occKey: string;
    readonly occ: (r: number, c: number) => boolean;
};
const _showcaseOccCache = new WeakMap<BeadsLevelRaw, ShowcaseOcc>();
function showcaseOcc(level: BeadsLevelRaw, minR: number, maxR: number, minC: number, maxC: number): ShowcaseOcc {
    const hit = _showcaseOccCache.get(level);
    if (hit && hit.minR === minR && hit.maxR === maxR && hit.minC === minC && hit.maxC === maxC) return hit;
    const next: ShowcaseOcc = {
        minR,
        maxR,
        minC,
        maxC,
        occKey: `crop${minR},${maxR},${minC},${maxC}`,
        occ: (r, c) =>
            r >= minR && r <= maxR && c >= minC && c <= maxC &&
            r >= 0 && r < level.pattern.length && c >= 0 && c < level.cols &&
            level.pattern[r]![c] !== '.',
    };
    _showcaseOccCache.set(level, next);
    return next;
}

/**
 * `[2026-11-20 · WXG-T-1006]` 主菜单橱窗**固定样式展示腿**（用户令：「珠子形状看不清楚 ⇒ 用基色填充
 * 代替」且「图案按进度等比例上下置灰」）。
 *
 * 与 {@link drawBeadFace} 的差别：⛔ 不画刻面 / 珠孔 / 底块 / 描边，只落**色板基色**方块
 * （{@link beadColorOf}，四周留 {@link MENU_SHOWCASE_CELL_SEAM} 轻缝）；`progress`（0..1）以下
 * 自下而上用全彩墨集，其余用 {@link beadDimInksFor} **保留每珠基础色相、向本珠灰档压 62%**
 * ⇒ 未达进度区仍是「每珠各色」而非统一漂白（用户 2026-11-20：「每个珠面都有自己的基础颜色」）。
 *
 * `[2026-11-20 · WXG-T-1006 五改]` **落位判据改按有墨包围盒**（用户：「图案要低对齐、完整落在底板上；
 * 底板还差一个珠子距离，走马灯离右边玻璃边缘还差一个珠距离」）：关卡数据带 1 行 / 1 列空边，
 * 若按名义 rows×cols 居中，视觉图案会在右侧与底侧各缩进一颗珠 ⇒
 * ① 水平：有墨包围盒在 `[x, x+w]` 内居中（对称空边时 = 整阵居中）；
 * ② 垂直：有墨包围盒**底边贴 `yBottom`（台面）**，整阵向下让出底部空行（空行不画珠，不越台面）。
 * 几何仍保持方形珠距 `pitch = min(w/cols, h/rows)`；消费面仅主菜单走马灯，选关格 / 详情页仍走
 * `drawBeadFace`（T-952 / T-619 口径不变）。
 *
 * `[2026-11-22 · WXG-T-1031]` 用户问「图案白色外框是否是图案边界」⇒ **是**：外围底色珠带
 * （char 1，150 颗）未点亮时置灰成近白 `#c2c3c5`，读作白框。令「边界缩小一圈，外框底部正好
 * 落在托板上」⇒ 显示侧裁最外一圈（数据不动），锚定公式沿用 ⇒ 新外框底边仍贴台面接触线。
 *
 * `[2026-11-23 · WXG-T-1032]` 用户令「豆面贴着宽或者高对齐，整个图在框中居中展示；debug框
 * 整体落在托盘上，左右居中」⇒ 入参语义改为 **debug框**（M3 压边外框，`showcaseFrameBox`：
 * 底 = 台面接触线、左右居中、上缘夹玻璃顶）；豆面 = 裁圈内容 contain-fit（`pitch = min(w/内容列,
 * h/内容行)` ⇒ 贴着宽或高对齐）+ 框内两轴居中。当前两 boss 关（L9 方形 / L11 竖向）高度 binding
 * ⇒ 底边仍贴台面（T-1006 低对齐观感不变）；⛔ 应回退到「全格 30 见方 + 底对齐」。
 *
 * `[2026-11-23 · WXG-T-1035]` 用户四档评估（纯色 / 刻面 tint / 剪影描边 / 两者叠加）后选
 * **只加描边**：末笔沿**裁圈内容剪影**画连续描边（复用对局 / 缩略同一条等比描边通道，
 * `palette.shadowInk` 暖可可黑；占用限定裁后内容，⛔ 整幅剪影会沿被裁外圈走）；
 * 珠面仍走 T-1006 纯色方块（tint/刻面两度因「看不清」退场，T-951 / T-1006，本单不复辟）。
 *
 * `[2026-11-23 · WXG-T-1036]` 用户实帧裁定 B：有效高度减 `2×MENU_SHOWCASE_BREATH`（上下各 3px）
 * ⇒ 描边外缘不越玻璃裁切顶、不压台面亮缘；⛔ 原「底边贴台面」观感改为离台面约 3px 呼吸位。
 */
export function drawShowcaseFace(
    builder: RenderModelBuilder,
    level: BeadsLevelRaw,
    x: number,
    yBottom: number,
    w: number,
    h: number,
    progress: number,
    palette: BeadsPalette,
): void {
    const cells = levelThumbFullCells(level);
    const locked = levelThumbLockedCells(level);
    const bounds = levelThumbInkBounds(level);
    if (bounds === undefined) return;
    const minR = bounds.minR + 1;
    const maxR = bounds.maxR - 1;
    const minC = bounds.minC + 1;
    const maxC = bounds.maxC - 1;
    if (maxR - minR < 1 || maxC - minC < 1) return;
    // `[WXG-T-1032]` 用户令「豆面贴着宽或者高对齐，整个图在框中居中展示；debug框整体落在
    // 托盘上，左右居中」⇒ 入参 (x, yBottom, w, h) = debug框（M3 压边外框，底贴台面、左右居中
    // 由 `showcaseFrameBox` 保证）；豆面 = 裁圈内容 **contain-fit**：`pitch = min(w/内容列数,
    // h/内容行数)` ⇒ 贴着宽或高对齐，内容两轴居中（⛔ 再按全格 30 见方 + 底对齐落位）。
    const contentCols = maxC - minC + 1;
    const contentRows = maxR - minR + 1;
    // `[WXG-T-1036]` 用户实帧裁定 B：上下各留 `MENU_SHOWCASE_BREATH` ⇒ 有效高度减去 2×呼吸位，
    // ⛔ 不再让描边外缘顶到玻璃裁切顶 / 压到台面亮缘；框内两轴仍居中（contentBottom 公式不变）。
    const pitch = Math.min(w / contentCols, (h - MENU_SHOWCASE_BREATH * 2) / contentRows);
    const contentLeft = x + (w - contentCols * pitch) / 2;
    const contentBottom = yBottom + (h - contentRows * pitch) / 2;
    const colorInks = beadInksFor(level);
    const grayInks = beadDimInksFor(level);
    // 彩色区顶（自下而上）：格心 ≤ 本线 ⇒ 全彩，否则置灰。按格判定，⛔ 半格灰。
    const revealTop = contentBottom + contentRows * pitch * Math.max(0, Math.min(1, progress));
    const block = Math.max(1, pitch - MENU_SHOWCASE_CELL_SEAM * 2);
    for (let i = 0; i < cells.length; i += 3) {
        const r = cells[i]!;
        const c = cells[i + 1]!;
        if (r < minR || r > maxR || c < minC || c > maxC) continue;
        const cx = contentLeft + (c - minC + 0.5) * pitch;
        const cy = contentBottom + (maxR - r + 0.5) * pitch;
        const inks = cy <= revealTop ? colorInks : grayInks;
        builder.rect(cx - block / 2, cy - block / 2, block, block, {
            fill: beadColorOf(inks, cells[i + 2]!),
        });
    }
    // 锁定格（boss 关通常无）：沿用盘面「灰紫平珠 + 45° 叉」，尺寸随格；同口径裁最外一圈。
    for (let i = 0; i < locked.length; i += 2) {
        const r = locked[i]!;
        const c = locked[i + 1]!;
        if (r < minR || r > maxR || c < minC || c > maxC) continue;
        const cx = contentLeft + (c - minC + 0.5) * pitch;
        const cy = contentBottom + (maxR - r + 0.5) * pitch;
        drawLockedBead(builder, cx, cy, palette, pitch, 1);
    }
    // `[WXG-T-1035]` 末笔：裁圈剪影描边（末笔压在珠面上缘，用户裁定「只加描边」）。
    const outline = showcaseOcc(level, minR, maxR, minC, maxC);
    drawThumbOutline(
        builder,
        level,
        contentLeft - minC * pitch,
        contentBottom + (maxR + 1) * pitch,
        pitch,
        pitch,
        palette.shadowInk,
        outline.occ,
        outline.occKey,
    );
}

/** 招牌档自审（位表边长与 `n` 相符 **且** 面过地板）⇒ 档位被改而位表未跟上时先红在这里。 */
export function signTierReady(n: number = SIGN_MATRIX_N, d: number = SIGN_BEAD_PITCH): boolean {
    return signFaceB(d) >= SIGN_FACE_FLOOR && signGlyphOf(0x62fc) !== undefined && signGlyphOf(0x62fc)!.n === n;
}
