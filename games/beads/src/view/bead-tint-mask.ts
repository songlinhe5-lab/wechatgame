/**
 * `[WXG-T-226 EP12-S2 / ADR-0029 DEC-5]` tint mask **白名单**（显式化）。
 *
 * ## 纪律（DEC-5 原文）
 *
 * `maskId = 白名单(kind, gauge, styleId)`；返回 `undefined` ⇒ **矢量回退**（逐字节 = 今日）。
 *
 * ⛔ **当前只有 `facet-4` 有定稿 mask**（`art/tint-mask-asset-spec §1.1` 的八件套只覆盖默认皮肤）。
 * ⛔ **不得给未定稿风格偷烘 mask** —— 同屏 tint/矢量混用的观感由美术评（`[待真机]`）；
 * 新增风格进白名单 = 一次**定稿动作**（须先有 py 定稿产物 + 过 `mask:diff`），不是加一行映射。
 *
 * ## C2 热路径零分配
 *
 * 白名单表**预建全部 id 字符串**，`tintMaskId` 只做两次属性读取 ⇒ 每珠每帧**零堆分配**
 * （⛔ 不用模板串拼 id：那会让每珠每帧产生一次字符串分配，与 `bead-render` 里
 * `styleById` 预建 Map 的同款纪律相悖）。
 */

import { MASK_CANONICAL_SIZE, MASK_SCHEMA_VERSION, MASK_TILE_SUFFIX, type BeadMaskGauge, type BeadMaskKind } from '@wxgame/framework';
import { AMBER_BEESWAX_STYLE_ID, baseBeadStyleId, beadStyleHoleGauge, CELADON_CRACKLE_STYLE_ID, CERAMIC_GLAZE_STYLE_ID, JELLY_STYLE_ID, MATTE_STYLE_ID, PEARL_STYLE_ID, WOOD_LACQUER_STYLE_ID } from '../config/tuning/bead-style.js';
import { BEAD_PITCH, TINT_LOD_MAX_UPSCALE } from '../config/tuning/board-grid.js';
import { TILE_BLEED, TINT_MASK_GAUGE_PIN } from '../config/tuning/board.js';


/** 默认已定稿的风格（= 默认皮肤 `facet-4`）。 */
export const TINT_MASK_STYLE_ID = 'facet-4';

/** 所有已定稿并拥有专属 AI tint mask 的额外珠面风格（阶段 3 P3-C4 追加器物匠艺 4 款 = 共 7 额外）。 */
const EXTRA_TINT_STYLE_IDS: readonly string[] = [
    MATTE_STYLE_ID,
    JELLY_STYLE_ID,
    PEARL_STYLE_ID,
    WOOD_LACQUER_STYLE_ID,
    CERAMIC_GLAZE_STYLE_ID,
    CELADON_CRACKLE_STYLE_ID,
    AMBER_BEESWAX_STYLE_ID,
];

/**
 * `[WXG-T-226 EP12-B4 / ADR-0029 DEC-4]` 放大回退判据（纯函数，⛔ 不读宿主状态）。
 *
 * @param maskDevicePx 该 mask 在屏上的**设备像素**边长（宿主算：`blit` 矩形边长 × zoom × dpr）
 * @param maxUpscale   阈值；缺省 = 冻结常量 `TINT_LOD_MAX_UPSCALE`（`null` ⇒ 永不回退）
 * @returns `false` ⇒ 该帧**不得**走 tint 臂（调用方落矢量臂）
 *
 * 宿主侧（唯一知道 zoom / dpr 的一层）在 `BeadTintRuntime.allowTint()` 里调本函数；
 * 滞回（`BEAD_LOD_HYST` 同型）也归宿主 —— 判据本身保持纯函数、可单测、不引入第二套状态机。
 */
export function tintUpscaleAllowed(
    maskDevicePx: number,
    maxUpscale: number | null = TINT_LOD_MAX_UPSCALE,
): boolean {
    if (maxUpscale === null) return true;
    return maskDevicePx <= MASK_CANONICAL_SIZE * maxUpscale;
}

/** `styleId → kind → gauge → mask 逻辑 id`（**id 全部预建**，见文件头 C2 注）。 */
const MASK_ID_TABLE: Readonly<
    Record<string, Readonly<Record<BeadMaskKind, Readonly<Record<BeadMaskGauge, string>>>>>
> = {
    [TINT_MASK_STYLE_ID]: {
        bead: {
            holed: `mask__bead__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [MATTE_STYLE_ID]: {
        bead: {
            holed: `mask__bead__matte__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__matte__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [JELLY_STYLE_ID]: {
        bead: {
            holed: `mask__bead__jelly__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__jelly__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [PEARL_STYLE_ID]: {
        bead: {
            holed: `mask__bead__pearl__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__pearl__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [WOOD_LACQUER_STYLE_ID]: {
        bead: {
            holed: `mask__bead__wood-lacquer__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__wood-lacquer__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [CERAMIC_GLAZE_STYLE_ID]: {
        bead: {
            holed: `mask__bead__ceramic-glaze__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__ceramic-glaze__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [CELADON_CRACKLE_STYLE_ID]: {
        bead: {
            holed: `mask__bead__celadon-crackle__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__celadon-crackle__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
    [AMBER_BEESWAX_STYLE_ID]: {
        bead: {
            holed: `mask__bead__amber-beeswax__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__bead__amber-beeswax__holeless__v${MASK_SCHEMA_VERSION}`,
        },
        cell: {
            holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}`,
            holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}`,
        },
    },
};

const MASK_TILE_ID_TABLE: Readonly<Record<string, Readonly<Record<BeadMaskGauge, string>>>> = {
    [TINT_MASK_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [MATTE_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [JELLY_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [PEARL_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [WOOD_LACQUER_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [CERAMIC_GLAZE_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [CELADON_CRACKLE_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
    [AMBER_BEESWAX_STYLE_ID]: {
        holed: `mask__grid__holed__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
        holeless: `mask__grid__holeless__v${MASK_SCHEMA_VERSION}${MASK_TILE_SUFFIX}`,
    },
};

/** 两档全名（需求集派生用；顺序 = 有孔在前）。 */
const ALL_GAUGES: readonly BeadMaskGauge[] = ['holed', 'holeless'];

/**
 * `[WXG-T-255 / ADR-0030 §5.5]` **档位宏解析**（纯函数，⛔ 不读宿主状态）。
 *
 * `TINT_MASK_GAUGE_PIN` 非 `null` ⇒ 两档一律落到该档（打包缺张时的临时接线）；
 * `null` ⇒ 按调用方给的档位取。本函数只住在**查表处**调（见 `tintMaskId` / `tintTileMaskId`），
 * ⇒ 一处守卫同时覆盖两个宿主（harness / Cocos 载体）与两种形态（珠面 / 底 tile）。
 *
 * @param pin 缺省 = 在册宏；单测可传 `null` 验「不钉」那一态（⛔ 不去改模块常量）。
 */
export function resolveTintGauge(
    gauge: BeadMaskGauge,
    pin: BeadMaskGauge | null = TINT_MASK_GAUGE_PIN,
): BeadMaskGauge {
    return pin === null ? gauge : pin;
}

/**
 * 宿主**装载 / 预热 / warmup 阈值**的需求集（源 mask 逻辑 id，不含 `__tile` 后缀 ——
 * tile 由 `TintSpriteCache` 从同一张源像素派生，⛔ 不另发请求）。
 *
 * ⇒ 注入前提从「4/4 齐」收为「宏实际要的那几张齐」（WXG-T-255：构建档现在只包得到 `holed` 两张）。
 * 两个宿主均只消费本函数，⛔ 各自硬编码一遍 id。
 */
export function requiredTintMaskIds(
    pin: BeadMaskGauge | null = TINT_MASK_GAUGE_PIN,
): readonly string[] {
    const gauges = pin === null ? ALL_GAUGES : [pin];
    const out: string[] = [];
    for (let i = 0; i < gauges.length; i++) {
        const g = gauges[i]!;
        out.push(`mask__bead__${g}__v${MASK_SCHEMA_VERSION}`);
        out.push(`mask__grid__${g}__v${MASK_SCHEMA_VERSION}`);
    }
    return out;
}

/** 额外珠面风格（`matte` / `jelly` / `pearl`）的珠体 tint mask 逻辑 id 列表（供宿主加载）。 */
export function extraStyleTintMaskIds(
    pin: BeadMaskGauge | null = TINT_MASK_GAUGE_PIN,
): readonly string[] {
    const gauges = pin === null ? ALL_GAUGES : [pin];
    const out: string[] = [];
    for (let s = 0; s < EXTRA_TINT_STYLE_IDS.length; s++) {
        const sid = EXTRA_TINT_STYLE_IDS[s]!;
        for (let i = 0; i < gauges.length; i++) {
            out.push(`mask__bead__${sid}__${gauges[i]!}__v${MASK_SCHEMA_VERSION}`);
        }
    }
    return out;
}

/**
 * 底 tile 白名单查表（同 `tintMaskId` 的纪律：未定稿风格 ⇒ `undefined` ⇒ 视图层不合并）。
 */
export function tintTileMaskId(gauge: BeadMaskGauge, styleId: string): string | undefined {
    const byGauge = MASK_TILE_ID_TABLE[baseBeadStyleId(styleId)];
    if (byGauge === undefined || typeof byGauge !== 'object') return undefined;
    return byGauge[resolveTintGauge(gauge)];
}

/**
 * 白名单查表 —— `maskId = 白名单(kind, gauge, styleId)`。
 *
 * @returns 命中的 mask 逻辑 id；未命中（风格未定稿 / 档未烘 / 未注入）⇒ `undefined` ⇒ 矢量回退。
 *
 * ⚠ 查表前先过 `resolveTintGauge()`（档位宏）⇒ 宏生效时两档同一张源 mask。
 */
export function tintMaskId(
    kind: BeadMaskKind,
    gauge: BeadMaskGauge,
    styleId: string,
): string | undefined {
    const byKind = MASK_ID_TABLE[baseBeadStyleId(styleId)];
    // ⛔ 显式 `typeof` 守卫：挡掉原型链键（`'constructor'` 等）落到非 plain object 的情形。
    if (byKind === undefined || typeof byKind !== 'object') return undefined;
    const byGauge = byKind[kind];
    if (byGauge === undefined || typeof byGauge !== 'object') return undefined;
    const effectiveGauge = kind === 'bead' ? beadStyleHoleGauge(styleId) : gauge;
    return byGauge[resolveTintGauge(effectiveGauge)];
}

/** 白名单里已定稿的风格 id 列表（**只读副本**，供守卫/诊断打印；⛔ 非热路径）。 */
export function whitelistedTintStyles(): readonly string[] {
    return Object.keys(MASK_ID_TABLE);
}

// ─────────────────────────────────────────────────────────────────────────────
// `[WXG-T-1257 · 方案 A]` 棋盘 GPU 节点级缩放：世界坐标逆变换 + 按键复用槽位池。
//
// 方案 A 零 L0 契约改动：`model.backPan`（已存在，`drawBoardOutline` 每帧发出）由
// Cocos 端 `BlitLayer` 整体承接（节点位 `(ox+panX, oy+panY)`、缩放 `panScale`），
// 子节点全部还原到 **1× 恒等局部坐标**并按格位键稳定复用池位 ⇒ 缩放/平移期静止
// Sprite 的引擎 setter 写入归零。本模块 = 引擎无关的纯归约（无 `cc`/DOM/`wx`），
// 供 `beads-blit-carrier.ts`（Cocos 宿主）与 Node 单测**共源**消费（K-110：两侧同源）。
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 局部坐标/尺寸等值容差：吸收浮点逆变换 ULP 抖动（缩放连续变化时 `x/scale` 的
 * 尾数抖动），避免对静止格触发无意义的引擎 setter 写入。
 */
export const WORLD_COORD_EPS = 0.02;

/**
 * 键表（`key → slot` Map）上限：跨关累积超限时 `beginFrame()` 自动清空重建，
 * 防止内存无限增长（槽数档案同步以本值为封顶 ⇒ 槽池同样不超限）。
 */
export const WORLD_POOL_KEY_CAP = 6144;

/**
 * `[WXG-T-1258]` 世界槽位**离屏滞后停用窗口**（帧）：快速缩放/滑杆往复时，
 * 视口边缘格高频跨越屏界 ⇒ 旧「离屏当帧即停用」触发批量 `onEnable`/`onDisable`
 * 翻转尖峰与渲染批重建。连续离屏 ≤ 本窗口帧数期间 `endFrame` 零停用回调、
 * 回屏直接命中原槽（`frame - slotFrame > 窗口` 才停用）。
 *
 * ⚠ `deactivateAll`（切菜单/失活收口）**无视本窗口**立即全停 —— K-256：弃用层
 * 必须留显式收口路径，切页零残珠。
 */
export const WORLD_DEACTIVATE_GRACE_FRAMES = 10;

/** 底 tile 的 **1× 局部边长**：`BEAD_PITCH + TILE_BLEED × 2`（= 33，冻结常量派生）。 */
export const WORLD_TILE_LOCAL_SIZE = BEAD_PITCH + TILE_BLEED * 2;

/**
 * 逆变换结果（调用方传**复用 scratch 对象** ⇒ 热路径零分配；⛔ 模块内不 new）。
 */
export interface WorldLocalRect {
    /** 局部空间**中心** x（与 Cocos Sprite 中心锚点同口径）。 */
    x: number;
    /** 局部空间**中心** y。 */
    y: number;
    /** 局部宽（tile 吸附后 = `WORLD_TILE_LOCAL_SIZE`）。 */
    w: number;
    /** 局部高。 */
    h: number;
}

/**
 * 世界（屏幕设计系）blit 矩形 → `BlitLayer` 1× 局部空间矩形（纯函数，零分配）。
 *
 * 坐标不变式（`scale > 0 && isFinite` 时）：引擎合成后
 * `(ox + panX) + lx * scale === ox + cmdX`（零偏差；节点位承担 `ox+panX`，**两边都加
 * = 偏移算两遍**，`[WXG-T-1116]` 同款铁律 —— 与 `BoardOutline` 顶点发原始设计坐标同口径）。
 *
 * tile 吸附：`isTile` 且局部宽高都落在 `WORLD_TILE_LOCAL_SIZE ± 2` 内 ⇒ 吸附为
 * `33 × 33` 恒等值（消除 `TILE_BLEED / zoom` 导致的缩放期尺寸抖动，稳态
 * `setContentSize` 归零 —— K-077：绝对量必须随比例尺一起归一）。
 *
 * @returns `false` = 入参非法（`scale ≤ 0 / NaN / Infinity` 或 pan 非有限），调用方
 *          应回退非世界腿（spec §6 场景 5 安全降级）；`out` 内容此时**未定义**。
 */
export function mapWorldBlitToLocal(
    cmdX: number,
    cmdY: number,
    cmdW: number,
    cmdH: number,
    panX: number,
    panY: number,
    scale: number,
    isTile: boolean,
    out: WorldLocalRect,
): boolean {
    if (!(Number.isFinite(scale) && scale > 0 && Number.isFinite(panX) && Number.isFinite(panY))) {
        return false;
    }
    out.x = (cmdX + cmdW * 0.5 - panX) / scale;
    out.y = (cmdY + cmdH * 0.5 - panY) / scale;
    const localW = cmdW / scale;
    const localH = cmdH / scale;
    if (
        isTile
        && Math.abs(localW - WORLD_TILE_LOCAL_SIZE) <= 2
        && Math.abs(localH - WORLD_TILE_LOCAL_SIZE) <= 2
    ) {
        out.w = WORLD_TILE_LOCAL_SIZE;
        out.h = WORLD_TILE_LOCAL_SIZE;
    } else {
        out.w = localW;
        out.h = localH;
    }
    return true;
}

/**
 * 局部格位 → 确定性整数槽键（纯函数）。tile 按 `Math.round(local)` 逐设计 px 量化；
 * 珠按 `BEAD_PITCH` 格心网格量化 ⇒ 小幅抬起（`< BEAD_PITCH / 2`）仍命中原槽位。
 * 坐标 `+32768` 偏移打包进 `[0, 65535]`（防负坐标碰撞）；`bit0 = 1` 标 tile、`0` 标珠，
 * 两类图元键空间互不相撞。
 */
export function quantizeWorldSlotKey(localCx: number, localCy: number, isTile: boolean): number {
    const gx = Math.round(isTile ? localCx : localCx / BEAD_PITCH) + 32768;
    const gy = Math.round(isTile ? localCy : localCy / BEAD_PITCH) + 32768;
    // 打包两坐标 + bit0；最大 ≈ 65536² × 2 < 2^53 ⇒ 整数精度安全。
    return (gx * 65536 + gy) * 2 + (isTile ? 1 : 0);
}

/**
 * `[T-Fix-01]` 世界槽位**完全离屏**判据（纯函数，热路径零分配）。
 *
 * 槽位局部中心 `(localCx, localCy)` 经世界正变换回屏幕系
 * （`sx = panX + localCx * scale`），半尺寸随缩放 `halfW = localW * 0.5 * scale`；
 * **完全离屏**（矩形整体在视口外，含严格不等号：压边 = 仍可见）才返回 `true`。
 *
 * @returns `true` = 槽可滞后停用（等镜头回移复用）；`false` = 屏内（含压边）或
 *          入参非法（非有限 / `viewW|viewH|scale <= 0`）⇒ 调用方必须**当帧立即停用**
 *          （安全回退：屏内消失珠 / 重入视口槽不得滞后残留，⛔ 宁多停不鬼影）。
 */
export function isWorldSlotOffscreen(
    localCx: number,
    localCy: number,
    localW: number,
    localH: number,
    panX: number,
    panY: number,
    scale: number,
    viewW: number,
    viewH: number,
): boolean {
    if (
        !Number.isFinite(localCx) || !Number.isFinite(localCy)
        || !Number.isFinite(localW) || !Number.isFinite(localH)
        || !Number.isFinite(panX) || !Number.isFinite(panY)
        || !Number.isFinite(scale) || !Number.isFinite(viewW) || !Number.isFinite(viewH)
        || viewW <= 0 || viewH <= 0 || scale <= 0
    ) {
        return false;
    }
    const sx = panX + localCx * scale;
    const sy = panY + localCy * scale;
    const halfW = localW * 0.5 * scale;
    const halfH = localH * 0.5 * scale;
    return sx + halfW < 0 || sx - halfW > viewW || sy + halfH < 0 || sy - halfH > viewH;
}

/**
 * 按键复用槽位池（稳态零翻转的**主池**；与载体既有顺序前缀 `_pool` 互不干扰）。
 *
 * - `acquireSlot`：Map 命中且该主槽**本帧未被同键命令占用** ⇒ 原槽复用（稳态可见格
 *   槽位号严格不变，spec §6 场景 2）；同帧撞键（飞行珠掠过盘面珠上空）⇒ 回退溢出槽，
 *   ⛔ 不覆写主槽帧戳；键表未命中 ⇒ 追加新槽（`size < keyCap` 时 O(1)），封顶后复用
 *   死槽（线性扫描，罕见路径 —— ponytail: 全活跃兜底 = 复用尾槽，理论不可达：世界池
 *   活跃槽 ≤ 盘面 blit 数 ≈ 1.8k << 6144，升级路径 = LRU 淘汰）。
 * - `beginFrame` / `endFrame` 与载体帧边界同序配对：`endFrame` 只停用「本帧未命中
 *   且连续离屏已超过滞后窗口（`frame - slotFrame > graceFrames`）」的槽（差分复用
 *   契约 + `[WXG-T-1258]` 离屏滞后窗口；窗口默认 0 = 旧行为逐字不变）；撞键的
 *   溢出槽 ⛔ 不写键映射（主键 → 主槽映射保持稳定）；
 *   `deactivateAll` = 切离对局/失活时全停（**无视滞后窗口**，K-256：弃用层必须
 *   留显式收口路径，切菜单零残珠）。
 * - 热路径零临时对象/数组分配（标量档案 + 引擎 Map 之外零 `new`）。
 */
export class WorldKeyedSlotPool {
    private readonly _keyToSlot = new Map<number, number>();
    private readonly _slotKey: number[] = [];
    private readonly _slotFrame: number[] = [];
    private readonly _slotLive: boolean[] = [];
    private readonly _keyCap: number;
    /** 离屏滞后停用窗口（帧）；非有限/负数按 0 钳位（退回即帧停用行为）。 */
    private readonly _graceFrames: number;
    private _frame = 0;
    private _size = 0;

    constructor(keyCap: number = WORLD_POOL_KEY_CAP, graceFrames: number = 0) {
        this._keyCap = keyCap;
        // `[WXG-T-1258]` 非法入参降级：非有限 / ≤ 0 ⇒ 钳 0，杜绝 NaN 比较永假导致
        // 槽位永不停用的内存泄漏（spec §6 场景 5）。
        this._graceFrames = Number.isFinite(graceFrames) && graceFrames > 0 ? Math.floor(graceFrames) : 0;
    }

    /** 已分配总槽位数（含已停用待复用的死槽；封顶 = `keyCap`）。 */
    get size(): number {
        return this._size;
    }

    /** 帧首：递增帧戳；键数达上限 ⇒ 清空键映射（槽档案保留，封顶复用不重建数组）。 */
    beginFrame(): void {
        this._frame += 1;
        if (this._keyToSlot.size >= this._keyCap) this._keyToSlot.clear();
    }

    /**
     * 取槽位（整数号）。主槽命中且本帧未占用 ⇒ 稳态复用；撞键/未命中 ⇒ 分配可用槽
     * （追加或复用死槽）——撞键的溢出槽 ⛔ 不写键映射（主键 → 主槽映射保持稳定）。
     */
    acquireSlot(key: number): number {
        const frame = this._frame;
        const mapped = this._keyToSlot.get(key);
        if (mapped !== undefined && this._slotFrame[mapped] !== frame) {
            this._slotLive[mapped] = true;
            this._slotFrame[mapped] = frame;
            return mapped;
        }
        const slot = this._size < this._keyCap ? this._size++ : this._firstDeadSlot(frame);
        // `[T-Fix-02]` 复用既有槽位前清旧键映射：⛔ 两键别名指向同一槽（旧键映射若仍
        // 指 `slot`，旧键下次命中会撞进新键正在用的槽 ⇒ 尺寸/颜色串味 + 槽位漂移）。
        const prevKey = this._slotKey[slot];
        if (prevKey !== undefined && this._keyToSlot.get(prevKey) === slot) {
            this._keyToSlot.delete(prevKey);
        }
        this._slotKey[slot] = key;
        this._slotLive[slot] = true;
        this._slotFrame[slot] = frame;
        if (mapped === undefined) this._keyToSlot.set(key, slot);
        return slot;
    }

    /**
     * 槽池封顶后的死槽复用（两段扫描；罕见路径，见类注 ponytail 条目）：
     * ① 真·死槽（已停用）优先；② 无 ⇒ 回退「本帧未占用」的槽（`[T-Fix-02]`：
     * `_keyToSlot.clear()` 刚执行后上帧槽仍标活 ⇒ 只扫 `!_slotLive` 会扑空 ⇒ 全部
     * 新键坍缩到尾槽；按帧戳二次扫描保证清零首帧的新键各得独立槽、互不覆写）。
     */
    private _firstDeadSlot(frame: number): number {
        for (let i = 0; i < this._size; i += 1) {
            if (!this._slotLive[i]) return i;
        }
        for (let i = 0; i < this._size; i += 1) {
            if (this._slotFrame[i] !== frame) return i;
        }
        return this._size - 1;
    }

    /**
     * 帧末：仅对「本帧未命中」的槽判定停用 —— 连续离屏帧数超过滞后窗口（`graceFrames`）
     * 或 `canDefer` 判定不可滞后（`[T-Fix-01]` 屏内消失 / 重入视口槽）时清活并回调。
     * （`graceFrames = 0` 且不传 `canDefer` 时 `frame - slotFrame > 0` ⟺
     * `slotFrame !== frame`，与旧「上帧活跃且本帧未命中」逐字等价 ⇒ 既有单测零漂移。）
     *
     * @param canDefer 可选槽位判据（`[T-Fix-01]`）：返回 `true` = 槽**完全离屏**，
     *        可在窗口内滞后保留等回屏复用；返回 `false` = 屏内（含压边）⇒ **当帧立即
     *        停用**（屏内移除珠不得滞留鬼影；`dirtyGate` 静帧跳帧下 `endFrame` 不再被调，
     *        滞后残留会变永久鬼影）。外层先判 `slotFrame !== frame` ⇒ 本帧已命中的槽
     *        无论 `canDefer` 取值都不会被误停。不传 = 纯窗口口径（向后兼容）。
     */
    endFrame(onDeactivate: (slot: number) => void, canDefer?: (slot: number) => boolean): void {
        const frame = this._frame;
        const grace = this._graceFrames;
        for (let i = 0; i < this._size; i += 1) {
            if (this._slotLive[i] && this._slotFrame[i] !== frame) {
                if ((frame - this._slotFrame[i]!) > grace || (canDefer !== undefined && !canDefer(i))) {
                    this._slotLive[i] = false;
                    onDeactivate(i);
                }
            }
        }
    }

    /** 切离对局 / 失活：停用**全部**活跃槽并清活（切菜单零残珠，守 K-256）。 */
    deactivateAll(onDeactivate: (slot: number) => void): void {
        for (let i = 0; i < this._size; i += 1) {
            if (this._slotLive[i]) {
                this._slotLive[i] = false;
                onDeactivate(i);
            }
        }
    }
}
