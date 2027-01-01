/**
 * Beads 的 Cocos **blit 载体实现体**（WXG-T-253 / ADR-0030 S5′-1）。
 *
 * 在册裁定：`§3 DEC-1 = 甲′`（按色图集 + `Sprite` 池），`§5.2` 三条门禁已裁，其中**裁② 已由
 * WXG-T-256 改判（裁②′）**：容器板与三层背景整块退役 ⇒ 底图 = 单层 `palette.background`，
 * 由宿主底图提交体铺满屏（⛔ 不烘、不占显存、零包体）；L2 整层重放 + 脏帧门控不变。
 * **S5′-1 珠层 + S5′-3 层序已落**（本文件节点挂在 `bindings.ts` 的 `BlitLayer` 下 ⇒ 恒在底图之上、
 * 矢量 UI 之下）；L0 离屏烘（裁② 原形）归 [R] 读数后的换代。
 *
 * 灰度闸：默认**开**（用户 2026-10-05 裁）。`?carrier=off`（web）或启动参数
 * `carrier=off`（wx）才不接线 ⇒ 回矢量臂（`off`/`0` 两个写法都收，`on`/`1` 仍兼容旧习惯）。
 * 开关关闭、离屏 canvas 不可用、mask 加载失败——三种情况都返回 `null` ⇒ 不注入载体
 * ⇒ 渲染走今日矢量臂（DEC-2 的「无载体 = 逐字节等价」，见 `cocos-renderer.ts`）。
 *
 * ⛔ **不留静默丢珠的中间态**：tint 运行时（`setBeadTintRuntime`）只在**需求集的 mask 全部就绪后**才注入
 * （需求集 = `requiredTintMaskIds()`，由档位宏派生，见 WXG-T-255）。反序就会出问题：blit 命令已经发出而载体还没备好 ⇒ 珠子
 * 既不画 sprite 也回不了矢量（`Graphics` 画不出 `blit`）= 静默消失。
 *
 * 取证同源：`spike/carrier-bench.ts` 的 `atlas` 臂（ADR-0030 §5.0.1 `[E]` 档读数
 * 就是这条路径）。本文件是它的生产化——⛔ 不重造合成，只换资产来源与生命周期。
 */

import { AssetManager, assetManager, Color, Graphics, ImageAsset, Node, Rect, Size, Sprite, SpriteFrame, sys, Texture2D, UIOpacity, UITransform } from 'cc';

import type { CocosBlitCarrierLike, CocosClipHostLike } from '../framework/adapters/cocos/cocos-renderer';
import type { EngineHostEnv } from '../framework/adapters/cocos/host-env';
import type { OpenDataProvider } from '../framework/core/opendata/provider';
import type { BlitCommand } from '../framework/core/render/render-model';
import {
    TintSpriteCache,
    type TintCanvasLike,
    type TintContext2DLike,
    type TintImageDataLike,
} from '../framework/adapters/canvas2d/tint-sprite-cache';
import { MASK_CANONICAL_SIZE } from '../framework/core/bake/mask-spec';
import { MASK_TILE_SUFFIX, maskTileInnerPx } from '../framework/core/bake/mask-tile';
import { ALL_POWERUP_TILE_TEXTURES, BEAD_PITCH, BELOW_GRAPHICS_TEXTURE_IDS, BOSS_THUMB_TEXTURES, IRON_SWEEPER_TEXTURE, LEVEL_DETAIL_TEXTURES, LEVEL_SELECT_TEXTURES, MENU_TEXTURES, POWERUP_RESTORE_BASE_TILE, POWERUP_TILE_TEXTURES, SHOP_CAT_TEXTURES, TILE_BLEED, TIMEOUT_TEXTURES } from '../game/config/tuning';
import { DIALOG_CONTENT_TEXTURES, DIALOG_SHORT_TEXTURE } from '../game/config/tuning/dialog';
import { TABLE_MAT_ASSET_ENTRIES, TABLE_MAT_CORNER_TEXTURE_IDS, TABLE_MAT_TEXTURES } from '../game/config/skins/mat-variants';
import { setPosterTextureRegistry } from '../game/ui/poster-export';
import { OPEN_ARCS } from '../game/config/arcs';
import { parseTintColor, tintFxBase, tintFxDimRead } from '../framework/core/bake/tint-composite';
import { frostGrayCombined, frostPixels, frostRead, grayFxRead, grayWipeRead } from '../framework/core/bake/gray-fx';
import { mulTintFxRead, nineSliceFxRead } from '../framework/core/bake/nine-slice-fx';
import { createWhitelistBeadTintRuntime, setBeadTintRuntime } from '../game/view/bead-render';
import { extraStyleTintMaskIds, isWorldSlotOffscreen, requiredTintMaskIds, WORLD_DEACTIVATE_GRACE_FRAMES, WORLD_COORD_EPS, WORLD_POOL_KEY_CAP, type WorldLocalRect, mapWorldBlitToLocal, quantizeWorldSlotKey, WorldKeyedSlotPool } from '../game/view/bead-tint-mask';
import { setLevelThumbBitmapResolver } from '../game/view/menu-signage';
import { setMenuBitmapResolver } from '../game/view/meta-view';

/**
 * 单帧 bead 消失的宿主腿取证（默认关，关时零分配；K-216：harness 腿对此结构性盲）。
 *
 * 开法：web `?blitdbg=1` / 微信启动参数 `blitdbg=1` / 真机 console `__BLITDBG(true)`。
 * 每帧一行 `tile/bead/used/bail/inactive` 计数 + 相邻 tile→bead 的层序检查；
 * 一帧 `bead` 掉 1 而 `tile` 不变 ⇒ 标 `BEAD_DROP`（= 用户所见「槽突然空了」）。
 * 每个被 `_bail` 的 textureId 都单独打（K-216：warn-once 按原因会掩盖后犯 id）。
 */
type BlitDbgRec = { tex: string; kind: 'tile' | 'bead' | 'other'; x: number; y: number; w: number; h: number; pnode: Node | null; pname: string; sib: number; active: boolean };
let _blitDbg = false;
let _blitDbgRecs: BlitDbgRec[] = [];
/** `[诊断 v2]` 上一帧的逐槽记录（比「池位↔命令映射是否稳」用；仅开关开时留）。 */
let _blitDbgPrevRecs: BlitDbgRec[] = [];
let _blitDbgBails: string[] = [];
/**
 * `[诊断 v3]` 开关开启以来的**累计**丢弃（按 `textureId+原因` 归并）。
 * 逐帧 `bail=` 只反映取样那一帧 ⇒ 图集溢出/一次性丢帧这种「偶发缺一块」正好能被错过，
 * 而用户报的观感恰恰是「有几颗没画」这种非全帧症状，必须跨帧累计才看得见。
 */
let _blitDbgBailTotal = 0;
const _blitDbgBailWhy = new Map<string, number>();
let _blitDbgFrame = 0;
let _blitDbgPrevTile = -1;
let _blitDbgPrevBead = -1;
const _dbgHost = globalThis as unknown as {
    __BLITDBG?: (on?: boolean) => boolean;
    location?: { search?: string };
};
/**
 * `[WXG-T-951 修订 · 诊断]` 上一帧各**引擎 setter 实际触发**次数（短路命中不计）。
 *
 * ⚠ 为什么需要：详情页（容器内 ⇒ above 腿）与盘面（不在容器 ⇒ below 腿）发同一条命令流
 * （448 tile + 448 bead），实测「位」段 65~70ms vs 2ms（差 30 倍）。两个假设已先后被证伪
 * （① above 腿 `setSiblingIndex` —— 当时漏查 `UiRoot.draw` 包容器；② `clipContent` —— 关掉后
 * 位段未变）。现有信息不足以断定哪几个 setter 每条都在触发 ⇒ **先量再改**。
 * 整数自增、无分配、与开关无关（开 `__BLITDBG` 只是把它打出来）。
 */
const _setterHits = {
    setParent: 0,
    setSibling: 0,
    setType: 0,
    setTrim: 0,
    setContentSize: 0,
    setScale: 0,
    setSpriteFrame: 0,
    setPosition: 0,
    setColor: 0,
    setOpacity: 0,
};
/** `[WXG-T-951 修订 · 诊断]` 本模块实例 carrier 的收帧计数（**无条件**自增，不依赖开关）。 */
let _frameTicks = 0;
/** `[WXG-T-951 修订 · 诊断]` 上一帧 dump 出来的 setter 行原文（`__BLITSTAT()` 走返回值读它）。 */
let _lastSettersLine = '';
/** `[WXG-T-951 修订 · 诊断]` 上一帧 `used=` 行原文（含 `bail=` 丢弃计数与 `INV=` 层序违规）。 */
let _lastUsedLine = '';
/** `[WXG-T-951 修订 · 诊断]` 上一帧 BAIL 行原文（被丢弃的 textureId + 原因）。 */
let _lastBailLine = '';
const _dbgFlag = /[?&]blitdbg=([^&]+)/.exec(_dbgHost.location?.search ?? '')?.[1];
_blitDbg = _dbgFlag === '1' || _dbgFlag === 'true';
// [WXG-T-1102] 回显 + 无参查询：真机远程 Console 能自证开关是否生效（默认关时零开销）。
_dbgHost.__BLITDBG = (on?: boolean): boolean => {
    if (on !== undefined) {
        _blitDbg = !!on;
        // 每次显式开启 = 一次新的观测窗口，累计账目清零（否则上一轮的丢弃会污染本轮结论）。
        _blitDbgBailTotal = 0;
        _blitDbgBailWhy.clear();
    }
    console.warn(`[blitdbg] switch ${_blitDbg ? 'on' : 'off'}`);
    return _blitDbg;
};
// `[WXG-T-951 修订 · 诊断]` **返回值通道**自证：日志面板可能吞掉游戏侧 console 输出，但
// Console **求值结果**一定可见 ⇒ 一次求值即可判「开关是否落在这个模块实例」「carrier 是否
// 真在收帧」「上一帧 setter 计数是多少」，不必依赖日志面板。
(_dbgHost as unknown as { __BLITSTAT?: () => string }).__BLITSTAT = (): string =>
    `[blitstat] frames=${_frameTicks} dbg=${_blitDbg}\n` +
    `  ${_lastUsedLine || '(尚无 dump)'}\n` +
    `  ${_lastSettersLine || '(尚无 dump)'}` +
    (_lastBailLine ? `\n  ${_lastBailLine}` : '');

/**
 * 图集网格：8×12 格 × 128 px（一格 = 一个 `maskId|base` 组合）。
 *
 * `[WXG-T-254]` **底 tile 带来的键数增量**：热路径 `maskId` 6 个（bead / grid tile /
 * grid 原图 × 两档）。`maskGauge` 由 `snap.beadSize` 全局定档 ⇒ **单关只用一档** ⇒
 * 常规工作集 `3 面 × BEAD_COLOR_MAX 10 = 30 格`。
 * `[WXG-T-1204]`（用户拍板「方案 1+2 组合」）两级防线：
 * ① **图集 8×8 → 8×12（96 格，+2 MiB）**——四珠面样式（默认/matte/jelly/pearl）跨关
 *    累计键数会吃掉旧 64 格的全部余量（`_cells` 只增不减），实测形态 = 「连续玩几关
 *    后某几色的珠整片静默不画（底 tile 照画 ⇒ 观感缺豆）」；
 * ② **帧首溢出自愈**——仍溢出时（最坏 4 样式 × 两档交汇 ≈ 122 键）`_cell()` 置
 *    `_overflowPending`，下一帧 `beginFrame()` 清空 `_cells` 重烘：单帧工作集
 *    ≤ ~31 键恒 < 96 ⇒ 自愈收敛；代价 = 溢出后首帧一次重烘 + 当帧该 blit 丢一帧。
 * ⛔ 不要为此把 grid 原图从图集里剔掉 —— 它是 wrong 抖动格的回退路径。
 */
/**
 * `[WXG-T-1316]` 图集 2D 上下文最小扩展：在框架 `TintContext2DLike` 之外补 `clearRect`。
 *
 * 图集格会跨轮复用（`beginFrame` 溢出自愈清空 `_cells` 后 `_cellCount` 归零，新键从格 0 重烘），
 * 而 mask 带真透区（珠孔 / 格槽中心 / 圆角）。`drawImage` 是 source-over 合成 ⇒ 必须先把旧格
 * 像素清掉，否则透明区会透出上一位住客（用户报「玩几关后豆子全变不透明、底槽纹理发花」）。
 */
interface AtlasContext2DLike extends TintContext2DLike {
    clearRect(x: number, y: number, w: number, h: number): void;
}

const ATLAS_COLS = 8;
const ATLAS_ROWS = 12;

/**
 * `[WXG-T-254 / S5′-2]` **L0 底 tile** 画布里格面内容占的像素（128 × 30/33 ≈ 116）。
 *
 * 画布边长 = 格距 + 2×出血（= 旧 B0 rect 的 33dp，负责盖格缝），内容恒为格径 30dp
 * ⇒ ⛔ 不拉伸。口径与动因见框架 `core/bake/mask-tile.ts`；图集格仍 128² ⇒ **零显存增量**。
 */
const TILE_INNER_PX = maskTileInnerPx(BEAD_PITCH + TILE_BLEED * 2);

/**
 * mask 逻辑名 → Cocos 资产坐标（正本 = `tools/mask-preview/cocos-assets/*.png`，入包件恒为**定稿原样 RGBA PNG**
 * （mask 的 R/G/B 是 shader 系数，⛔ 不过调色板量化；视觉件才走量化 PNG，微信白名单不含 webp `[WXG-T-282]`）
 * `[WXG-T-281]`：编码输入只允许 lossless（已验逐位一致），⛔ 不新造资源）。
 *
 * 两个字段各有用（WXG-T-255）：
 * - `path` = **bundle 内路径**（相对 bundle 根 = 文件夹本身，无扩展名）⇒ `Bundle.load()` 认的形式；
 * - `uuid` = 全局形式 ⇒ 只作回退腿（`assetManager.loadAny({ uuid })`：bundle 取不到时兼容旧产物），
 *   同时是构建产物门禁（`tools/scripts/check-cocos-mask.mjs`）的定位锚。
 *
 * `[WXG-T-255]` 本表是**四张完整目录**（两档全量）⇒ 档位宏（`TINT_MASK_GAUGE_PIN`）无论钉哪一档本文件
 * **零改动**；实际装载哪几张由下面的需求集定（在册 = `null` ⇒ 四张全要，产物已验 4/4）。
 *
 * `[WXG-T-1272]` mask 十张已从 `textures`（微信分包）挪进**主包 Bundle 目录 `assets/mainres`**
 * （编辑器配 Bundle，2026-12-14）⇒ 装载腿走 `assetManager.loadBundle(MASK_BUNDLE)` +
 * `loadAny({bundle, path})`，uuid 回退腿不变。哪条生效会在 warmup 里打日志（⛔ 不许静默）。
 * 产物级校验收在 `pnpm run check:cocos-mask`。
 */
const MASK_ASSETS: Readonly<Record<string, { uuid?: string; path: string; bundle?: string }>> = {
    'mask__bead__holed': { uuid: 'b1330826-5069-49dd-aec6-15ca127c80d1', path: 'bead-hole-tint-128-mask' },
    'mask__bead__holeless': { uuid: '29396c51-96d5-47ac-b365-34d9f1cc599a', path: 'bead-holeless-tint-128-mask' },
    'mask__grid__holed': { uuid: 'f384842f-4f57-469c-a088-e07e16dd3fd1', path: 'grid-hole-tint-128-mask' },
    'mask__grid__holeless': { uuid: '53ccf050-9caa-4bc5-9a95-5cb8562f4db4', path: 'grid-holeless-tint-128-mask' },
    'mask__bead__matte__holed': { uuid: 'e4ca13aa-30cc-431f-ab1c-f13eca4bc7b7', path: 'bead-matte-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__matte__holeless': { uuid: 'f843a705-34ec-43c7-bea7-35abc34c55dc', path: 'bead-matte-holeless-tint-128-mask', bundle: 'textures' },
    'mask__bead__jelly__holed': { uuid: '2c8553a2-2c10-4033-b317-d45169f66af9', path: 'bead-jelly-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__jelly__holeless': { uuid: '8a0cfe4d-dbb7-4d9d-afa4-48c5b8fa0ae0', path: 'bead-jelly-holeless-tint-128-mask', bundle: 'textures' },
    'mask__bead__pearl__holed': { uuid: '7b836d4c-e97d-4724-8c49-655dbd84d737', path: 'bead-pearl-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__pearl__holeless': { uuid: 'd5bf54ab-40a0-4ee4-8eb8-ebfd0c0b9245', path: 'bead-pearl-holeless-tint-128-mask', bundle: 'textures' },
    // `[WXG-T-1335 P3-C4 → WXG-T-1416]` 器物匠艺 4 款 tint mask：回填已入库 `.meta` 真实 UUID
    //（`check:cocos-mask` 对账；⛔ 不改 `.meta`）。
    'mask__bead__wood-lacquer__holed': { uuid: '7be3ad2b-9977-4382-a3c7-67bb49a180f2', path: 'bead-wood-lacquer-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__wood-lacquer__holeless': { uuid: '4ace5308-34d5-4da2-bca4-507ac5579a46', path: 'bead-wood-lacquer-holeless-tint-128-mask', bundle: 'textures' },
    'mask__bead__ceramic-glaze__holed': { uuid: 'ce6377f7-28c0-4300-9222-1342bc705db4', path: 'bead-ceramic-glaze-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__ceramic-glaze__holeless': { uuid: '9635f5c6-827d-4c82-8239-d15ccad28f98', path: 'bead-ceramic-glaze-holeless-tint-128-mask', bundle: 'textures' },
    'mask__bead__celadon-crackle__holed': { uuid: 'dfbe5673-48a4-4652-8861-77284486032e', path: 'bead-celadon-crackle-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__celadon-crackle__holeless': { uuid: 'd73df9aa-b2a6-43ed-860d-dae15e675871', path: 'bead-celadon-crackle-holeless-tint-128-mask', bundle: 'textures' },
    'mask__bead__amber-beeswax__holed': { uuid: '29cea7a1-6efd-46e1-9b76-22f7bd896cd1', path: 'bead-amber-beeswax-hole-tint-128-mask', bundle: 'textures' },
    'mask__bead__amber-beeswax__holeless': { uuid: '9bf111fc-d74d-4fa5-9a6b-15ee42c96273', path: 'bead-amber-beeswax-holeless-tint-128-mask', bundle: 'textures' },
};

const EXTRA_MASK_IDS: readonly string[] = extraStyleTintMaskIds();

/**
 * 本宿主**实际要装**的那几张（`[WXG-T-255]` 由档位宏派生，⛔ 不写死 4 张）。
 *
 * 为什么需要它：构建产物实测只包得到 `holed` 两张（另两张无构建期引用），而 warmup
 * 旧前提「4/4 齐才注入」⇒ `carrier=on` 在**任何构建档**都永不到 4 张 ⇒ 永远静默回退矢量臂。
 * 需求集改为跟随宏 ⇒ 注入前提当场可达（编辑器和构建档同一条结论），且与 harness 同源。
 */
const MASK_IDS: readonly string[] = requiredTintMaskIds();

/**
 * `[WXG-T-271 / ADR-0031]` 静态位图表（`textureId` → bundle 内路径）。
 *
 * `[WXG-T-1272]` 拆包口径：**首屏件（菜单 15 + mask）走主包 Bundle `mainres`**（微信规则：主包只留
 * 首屏依赖；`textures` 已配成微信分包，首帧 ⛔ 不得等它下载），二级弹窗 / HUD / 结算件留 `textures`
 * 分包（缺省 bundle 键）。大关橱窗图走 `OPEN_ARCS`（本版开放的前 N 个）。
 * 以 `loadAny({bundle, path})` 按路径取，**不依赖 uuid**。path 无扩展名。
 * ⚠ `bundle` 值必须写**字符串字面量**（`check-cocos-mask.mjs` 的解析正则只认字面量）。
 * 装载失败 / 资产未导 ⇒ 不登记 ⇒ 该元素回退程序化（不 gate `_ready`）。
 */
const ARC_TEXTURE_IDS: ReadonlySet<string> = new Set(
    OPEN_ARCS.filter((t) => t.textureId !== undefined).map((t) => t.textureId as string),
);
/**
 * `[WXG-T-585]` **必须 `trim = false` 的帧**（四周有透明边，靠原图留白对齐）。
 * 起因：`Sprite.trim = true` 时 Cocos 用导入后的 trimmed rect 当 uv 并**铺满节点 contentSize**
 * ⇒ 内容被拉伸、留白丢失。招牌 1098×722 的实测裁剪是 548×343（底部 18 设计 px 透明带），
 * 拉满 549×361 会纵向 +5.2% 变形；关掉 trim 才按 originalSize 居中。
 * ⛔ 新增「四周透明边」的帧必须同时登记到这里，判断口径 = meta 的 `width/height ≠ rawWidth/rawHeight`。
 */
const NO_TRIM_TEXTURE_IDS: ReadonlySet<string> = new Set<string>([
    ...ARC_TEXTURE_IDS,
    MENU_TEXTURES.signboard,
    DIALOG_CONTENT_TEXTURES.galleryFrameCard,
    ...TABLE_MAT_CORNER_TEXTURE_IDS,
]);

const BITMAP_ASSETS: Readonly<Record<string, { path: string; bundle?: string }>> = {
    // `[WXG-T-1023]` boss 展品装载派生行退场（用户裁定「没用」轻量清理：themes 运行时副本
    // `l9-boss-mandala-256` / `photo32-smoke-boss-256` 已删）——原行
    // `...Object.fromEntries(OPEN_ARCS.map((t) => [t.textureId, { path: t.art, bundle: t.bundle }]))`
    // 不再登记 ⇒ `BOSS_THUMB_TEXTURES` 命中但 `_bitmaps` 无键 ⇒ resolver 返 undefined
    // ⇒ 橱窗 / boss 格走在册程序化缩略臂（ADR-0031 绿线锚）。未来换稿零代码接回：
    // 恢复本派生行 + 投放 themes 副本（ARCS.showcase 与母版 `design/levels/assets/` 均未动）。
    // `[WXG-T-280]` 主菜单位图 15 件（正本 = `design/art/final/assets/menu/`；`[WXG-T-1272]` 起投放
    // 在**主包 Bundle `assets/mainres`**，首屏不再等 textures 分包）。全部入库为调色板量化 PNG
    //（微信包内白名单不含 webp，见代码包文档）；
    // 未导入/解不出 ⇒ 不登记 ⇒ 该元素程序化腿（同 boss 缩略语义，不 gate `_ready`）。
    [MENU_TEXTURES.btnCircle]: { path: 'ui_btn_circle_normal', bundle: 'mainres' },
    [MENU_TEXTURES.iconSettings]: { path: 'ui_icon_settings', bundle: 'mainres' },
    [MENU_TEXTURES.iconGallery]: { path: 'ui_icon_gallery', bundle: 'mainres' },
    // `[主界面边侧重排 v3]` 公告圆钮图标 = 恢复入包的 `ui_icon_sound`（扩音喇叭，`.meta` 为编辑器签发原件）；
    // 与设置钮同款 `btnCircle` 圆底 + `MENU_TOPBAR_ICON_D` 图标配置。
    [MENU_TEXTURES.iconSound]: { path: 'ui_icon_sound', bundle: 'mainres' },
    // `[WXG-T-581]` iconMail / woodFrame 两件零消费者已删键出包（日志登记过期，见 tuning 注）。
    [MENU_TEXTURES.iconCalendar]: { path: 'ui_icon_calendar', bundle: 'mainres' },
    [MENU_TEXTURES.iconRank]: { path: 'ui_icon_rank', bundle: 'mainres' },
    [MENU_TEXTURES.iconSkins]: { path: 'ui_icon_skin', bundle: 'mainres' },
    // WXG-T-577：path 仍为 Cocos 扁平原名（投放件未改名），键按语义改名；未导入 ⇒ 走程序化腿。
    // WXG-T-578：旧 `frame`（沙漏圆牌）/ `seal`（通关飘带）两条映射随件退场 —— 两件已出包。
    [MENU_TEXTURES.lock]: { path: 'ui_menu_badge_locked', bundle: 'mainres' },
    // `[WXG-T-579]` 满星态珠圈框（正本 854² → 投放 518² pal-256，1x；@2x 需 158 KB 超出主包余量）。
    [MENU_TEXTURES.arcRing]: { path: 'ui_menu_arc_ring', bundle: 'mainres' },
    [MENU_TEXTURES.beam]: { path: 'ui_menu_beam', bundle: 'mainres' },
    // `[WXG-T-585]` 甲案整张扩图（750×1750，JPEG）：单图通吃全部机型；未导入时自动回退程序化底。
    [MENU_TEXTURES.backdropFull]: { path: 'ui_menu_backdrop_expanded', bundle: 'mainres' },
    // `[WXG-T-585]` 2026-11-07 宿主接入批：v2 件**独立 key**（v1 腿仍用上面的老件，⛔ 不许换 key 共用）。
    // 招牌 1098×722（绳 118）；开始钮整枚 378×179（「开始」已烘进图，源 756×358）；按下态走程序化。
    [MENU_TEXTURES.signboard]: { path: 'ui_menu_signboard', bundle: 'mainres' },
    [MENU_TEXTURES.ctaV2]: { path: 'ui_menu_cta', bundle: 'mainres' },
    // 翻页钮共享去箭头圆木底板 + 左右抠图箭头（高亮态由 normal 图程序化实现）+ 通关章。
    [MENU_TEXTURES.arrowBg]: { path: 'ui_menu_arrow_bg', bundle: 'mainres' },
    [MENU_TEXTURES.arrowIconLeft]: { path: 'ui_menu_icon_arrow_left', bundle: 'mainres' },
    [MENU_TEXTURES.arrowIconRight]: { path: 'ui_menu_icon_arrow_right', bundle: 'mainres' },
    [MENU_TEXTURES.seal]: { path: 'ui_menu_seal', bundle: 'mainres' },

    // `[WXG-T-601]` 关卡详情道具行框图（336² @4x）。`[WXG-T-1019]` 用户裁定「拆分共背景」：
    // 三件 tile 环带逐像素同源 ⇒ 背景件 + 三件道具件（两段 blit）。投放件未导入 `textures`
    // Bundle 前 ⇒ `loadBitmapSpriteFrame` 返 null ⇒ 不登记 ⇒ 详情页走程序化单字徽章（零回归）。
    [POWERUP_RESTORE_BASE_TILE]: { path: 'powerup_restore_base' },
    [POWERUP_TILE_TEXTURES.windowRestore]: { path: 'powerup_restore_icon_window' },
    [POWERUP_TILE_TEXTURES.randomRestore]: { path: 'powerup_restore_icon_random' },
    [POWERUP_TILE_TEXTURES.trayRestore]: { path: 'powerup_restore_icon_tray' },
    [ALL_POWERUP_TILE_TEXTURES.hourglass]: { path: 'ui_powerup_hourglass' },
    // `[WXG-T-1482]` 首次 3★ 尊享版结算物理小熨斗（纯净去豆位图；未签发 .meta 时不绘，零程序化兜底）。
    [IRON_SWEEPER_TEXTURE]: { path: 'vfx_iron_sweeper' },

    // `[WXG-T-602]` 关卡详情四件（投放件均 @2x：木牌 1162×2088 / 开始钮 652×308 / 星 116×120）。
    // 未导入 `textures` Bundle ⇒ 不登记 ⇒ 详情页逐元素回退（纸面板 / 通用主钮 / 文字星），零回归。
    [LEVEL_DETAIL_TEXTURES.plaque]: { path: 'detail/ui_dialog_bg_tall' },
    // `[WXG-T-1027]` 通用长背景 = 木牌图，独立键走容器 UI 层（真机可见），不入 below 白名单。
    [LEVEL_DETAIL_TEXTURES.dialogBg]: { path: 'detail/ui_dialog_bg_tall' },
    [LEVEL_DETAIL_TEXTURES.start]: { path: 'detail/ui_detail_start' },
    [LEVEL_DETAIL_TEXTURES.starFilled]: { path: 'detail/ui_detail_star_filled' },
    [LEVEL_DETAIL_TEXTURES.starEmpty]: { path: 'detail/ui_detail_star_empty' },
    // `[WXG-T-609/1027]` 橱窗面板（玻璃 + 射灯 + 圆台）；T-1025 曾误改名为 `ui_dialog_bg_tall`，
    // 用户订正后还原 `ui_detail_showcase`（长背景是木牌件）。玻璃半透明 ⇒ 保留完整 alpha。
    [LEVEL_DETAIL_TEXTURES.showcase]: { path: 'detail/ui_detail_showcase' },
    // `[WXG-T-610]` 选关弹窗稿面补件（Figma `159:3`）。⚠ `.meta` 待编辑器签发（L1）；
    // 未签发 ⇒ 逐元素走程序化降级腿（格 / 星文字档 / 木钮），零功能回归。
    [LEVEL_SELECT_TEXTURES.tray]: { path: 'detail/ui_level_select_tray' },
    // `[WXG-T-1013]` 三态格底 + 锁图共 4 件出包（程序化腿接管）。`[2026-11-20]` 用户裁定恢复
    // 其中 2 件：normal 格底给非当前格铺底（整片不透明 ⇒ `BELOW_GRAPHICS_TEXTURE_IDS` 白名单
    // 压到 Graphics 之下）、稿面圆珠锁替代灰珠阵（`BlitLayerUI` 正常叠）；`cellCurrent` /
    // `cellLocked` 仍不回归，tuning 键留作「断言不画」哨兵。两件 `.meta` 从 `cf681f0b^`
    // 取回编辑器签发原件（⛔ 非手造，L1）。
    [LEVEL_SELECT_TEXTURES.cellNormal]: { path: 'detail/ui_level_select_cell_normal' },
    [LEVEL_SELECT_TEXTURES.lockImage]: { path: 'detail/ui_level_select_lock' },
    [LEVEL_SELECT_TEXTURES.starFilled]: { path: 'detail/ui_level_select_star_filled' },
    [LEVEL_SELECT_TEXTURES.brand]: { path: 'detail/ui_level_select_brand' },
    // `[WXG-T-614]` 倒计时结束弹窗三件（木牌九宫格 capX120/capY300 源纹 px，走引擎 SLICED）。
    // ⚠ `.meta` 待编辑器签发（L1）；未签发 ⇒ 木牌回纸面板、钮回纯色圆角面，零功能回归。
    // `[2026-11-21]` 用户令通用化改名：plaque 件 → `ui_dialog_bg_short`（对话框短背景）。
    [TIMEOUT_TEXTURES.plaque]: { path: 'detail/ui_dialog_bg_short' },
    [TIMEOUT_TEXTURES.continueBtn]: { path: 'detail/ui_timeout_continue' },

    // `[WXG-T-1218 · T-Fix-02]` 短模版 404 定稿专用无拉伸整牌位图（1098×808，调色板量化 ≈65 KiB；
    // 正本 = `design/art/final/assets/detail/ui_dialog_bg_short_compact@2x.png`）。
    // ⚠ `.meta` 由 Cocos 编辑器 asset-db 签发（L1 禁手造）；未签发 ⇒ Bundle 不含此件
    // ⇒ `_bitmaps` 未命中 ⇒ 短模版走程序化降级腿（K-108/K-110 同族防静默降级口径）。
    [DIALOG_SHORT_TEXTURE]: { path: 'detail/ui_dialog_bg_short_compact' },
    // 通用对话框 9-slice 纹理（Figma 434:45 + 448:52；局外与弹窗固定原版烘焙彩色，不走主题混色）。
    [MENU_TEXTURES.btnConfirm9s]: { path: 'detail/ui_btn_confirm_9s' },
    [MENU_TEXTURES.btnCancel9s]: { path: 'detail/ui_btn_cancel_9s' },
    [MENU_TEXTURES.contentBox9s]: { path: 'detail/ui_content_box_9s' },
    // 局内专用 L2 灰阶木钮 9-slice（仅「全景/返回」「扩展/限免」随皮肤换色；待编辑器导入生成 .meta，未签发时走程序化降级）。
    [MENU_TEXTURES.playBtn9s]: { path: 'detail/ui_play_btn_9s' },
    // 装扮馆底部分页左右木质箭头按钮（待编辑器生成 .meta；未签发时回退通用按钮）。
    [MENU_TEXTURES.btnPagerPrev]: { path: 'detail/ui_btn_pager_prev' },
    [MENU_TEXTURES.btnPagerNext]: { path: 'detail/ui_btn_pager_next' },

    // `[WXG-T-1246]` 对话框中间内容区轻量装饰 5 件（spec `beads-dialog-content-menu §3.2`；
    // 母版 = `design/art/final/assets/detail/`，投放件 = `cocos-ready/` pal-256，合计 69.0 KB）。
    // ⚠ `.meta` 由 Cocos 编辑器 asset-db 签发（L1 禁手造）；未签发 ⇒ Bundle 不含此件
    // ⇒ `_bitmaps` 未命中 ⇒ 各弹窗走同几何程序化降级腿（K-253，零回归）。
    [DIALOG_CONTENT_TEXTURES.memorialSeal]: { path: 'detail/ui_memorial_seal' },
    [DIALOG_CONTENT_TEXTURES.dailyPouch]: { path: 'detail/ui_daily_pouch' },
    [DIALOG_CONTENT_TEXTURES.staminaHeartEmpty]: { path: 'detail/ui_stamina_heart_empty' },
    [DIALOG_CONTENT_TEXTURES.rankEmptyCat]: { path: 'detail/ui_rank_empty_cat' },
    [DIALOG_CONTENT_TEXTURES.adIcon]: { path: 'detail/ui_icon_ad' },
    // [WXG-T-1247] 包 2 对局侧轻量装饰 3 键（spec `beads-dialog-content-play §3.1`）。
    [DIALOG_CONTENT_TEXTURES.clearBeadCoin]: { path: 'detail/ui_clear_bead_coin' },
    [DIALOG_CONTENT_TEXTURES.sprintNewBest]: { path: 'detail/ui_sprint_new_best' },
    [DIALOG_CONTENT_TEXTURES.finishLaurel]: { path: 'detail/ui_finish_laurel' },
    // [WXG-T-1248] 包 3 · P01 暂停方案 A 3 键（spec `beads-detail-pause-assist §3.2`；
    // 投放件 = `cocos-ready/` pal-256 合计 32.0 KB；托管左标复用 `adIcon`，零独立 assist icon）。
    // ⚠ `.meta` 由 Cocos 编辑器 asset-db 签发（L1 禁手造）；未签发 ⇒ 走同几何程序化降级腿（K-253）。
    [DIALOG_CONTENT_TEXTURES.pauseResumeBg]: { path: 'detail/ui_pause_resume_bg' },
    [DIALOG_CONTENT_TEXTURES.pauseAssistBg]: { path: 'detail/ui_pause_assist_bg' },
    [DIALOG_CONTENT_TEXTURES.pausePlayIcon]: { path: 'detail/ui_pause_play_icon' },
    // `[WXG-T-1291]` 包 D1 暖木演出 3 键（投放件 = `WXG-T-1292` `cocos-ready/` 原件，合计 43.7 KB）。
    // ⚠ `.meta` 由 Cocos 编辑器 asset-db 签发（L1 禁手造）；未签发 ⇒ 走同几何程序化暖木/锻金降级（K-253）。
    [DIALOG_CONTENT_TEXTURES.newBestBadge]: { path: 'ui_badge_new_best' },
    // `[WXG-T-1294 · spec §3.5 P2-1]` 进关亚麻卷帘（投放件 = `WXG-T-1292` `cocos-ready/` 原件，49.2 KB）。
    // ⚠ `.meta` 由 Cocos 编辑器 asset-db 签发（L1 禁手造）；未签发 ⇒ 走程序化暖燕麦亚麻降级（K-253）。
    [DIALOG_CONTENT_TEXTURES.curtainLinen]: { path: 'ui_curtain_linen' },
    // `[WXG-T-1443 · 版式 D Batch 2]` 展厅/印章册 5 件（投放件 `textures/detail/`，待编辑器生成 `.meta`）。
    [DIALOG_CONTENT_TEXTURES.galleryFrameCard]: { path: 'detail/ui_gallery_frame_card' },
    [DIALOG_CONTENT_TEXTURES.gallerySlotEmpty]: { path: 'detail/ui_gallery_slot_empty' },
    [DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s]: { path: 'detail/ui_stamp_card_unlocked_9s' },
    [DIALOG_CONTENT_TEXTURES.stampCardLocked9s]: { path: 'detail/ui_stamp_card_locked_9s' },
    [DIALOG_CONTENT_TEXTURES.stampSealUnlocked]: { path: 'detail/ui_stamp_seal_unlocked' },
    // `[WXG-T-1446 · 版式 D 终稿还原]` 纪念卡胶囊与证书框 4 件（待编辑器生成 `.meta`）。
    [DIALOG_CONTENT_TEXTURES.galleryPillActive9s]: { path: 'detail/ui_gallery_pill_active_9s' },
    [DIALOG_CONTENT_TEXTURES.galleryPillOwned9s]: { path: 'detail/ui_gallery_pill_owned_9s' },
    [DIALOG_CONTENT_TEXTURES.galleryPillDark9s]: { path: 'detail/ui_gallery_pill_dark_9s' },
    [DIALOG_CONTENT_TEXTURES.galleryCertPanel9s]: { path: 'detail/ui_gallery_cert_panel_9s' },
    // `[WXG-T-1446 · Nano Banana 3]` G04 竖版海报洞洞板底与燕尾金缎带 2 件（待编辑器生成 `.meta`）。
    [DIALOG_CONTENT_TEXTURES.posterBgPegboard]: { path: 'detail/ui_poster_bg_pegboard' },
    [DIALOG_CONTENT_TEXTURES.posterRibbonGold]: { path: 'detail/ui_poster_ribbon_gold' },
    // 方案 D 对局页暖木作坊纹理（母版 = design/art/final/assets/detail/，待编辑器导入生成 .meta）。
    [MENU_TEXTURES.trayOuter9s]: { path: 'detail/ui_tray_outer_9s' },
    [MENU_TEXTURES.trayInner9s]: { path: 'detail/ui_tray_inner_9s' },
    [MENU_TEXTURES.powerupCard9s]: { path: 'detail/ui_powerup_card_9s' },
    [MENU_TEXTURES.hudTimerWood]: { path: 'detail/ui_hud_timer_wood' },
    [MENU_TEXTURES.hudTimerUrgent]: { path: 'detail/ui_hud_timer_urgent' },
    // `[WXG-T-1424 · Wave2 9-slice]` 提示体系四件（投放件 = `textures/play_*_9s.png` / `ui_locked_capsule_9s.png`；
    // `.meta` 已由编辑器 asset-db 签发随单入库，缺图 / 未就绪时走程序化降级腿）。
    [MENU_TEXTURES.hintBubble9s]: { path: 'play_hint_bubble_9s' },
    [MENU_TEXTURES.openingTag9s]: { path: 'play_opening_tag_9s' },
    [MENU_TEXTURES.assistBadge9s]: { path: 'play_assist_badge_9s' },
    [MENU_TEXTURES.lockedCapsule9s]: { path: 'ui_locked_capsule_9s' },
    // `[WXG-T-1428 · spec §3.2/§3.3]` v3 猫爪通知泡 + 连击 4 档牌面（`.meta` 未就绪时走程序化降级腿）。
    [MENU_TEXTURES.catPawBubble9s]: { path: 'ui_cat_paw_bubble_9s', bundle: 'mainres' },
    [DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood]: { path: 'ui_combo_plaque_lv1_wood_9s' },
    [DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze]: { path: 'ui_combo_plaque_lv2_bronze_9s' },
    [DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold]: { path: 'ui_combo_plaque_lv3_gold_9s' },
    [DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten]: { path: 'ui_combo_plaque_lv4_molten_9s' },
    // `[v15 · Figma Sunburst]` 挑色盘一体式工具条 + 手作胡桃木镶金分豆碟。
    [DIALOG_CONTENT_TEXTURES.sieveDockBg9s]: { path: 'ui_sieve_dock_bg_9s' },
    [DIALOG_CONTENT_TEXTURES.sieveDockConfirm9s]: { path: 'ui_sieve_dock_confirm_9s' },
    [DIALOG_CONTENT_TEXTURES.sieveSortingDish]: { path: 'vfx_sieve_sorting_dish' },

    // `[2026-11-21]` v2 结算整张木牌 + 金星入包（sharp 调色板量化，`.meta` 由编辑器 asset-db 签发）。
    // 配套投放金星：木牌挂容器 `BlitLayerUI`，程序化五角星（`Graphics`）会被整片不透明木牌盖住。
    [MENU_TEXTURES.clearPanelBoard]: { path: 'ui_clear_panel_board' },
    [MENU_TEXTURES.clearStar]: { path: 'ui_clear_star' },
    // `[WXG-T-938 / -960]` 设置弹窗按钮底板（无字厚木 9-slice，源 235×210、capX 70）。
    // `.meta` 已由 Cocos 编辑器签发（uuid `6eb9947a-1b98-45d2-a21d-03e569e7a751`，2026-11-16）
    // ⇒ 本条已注册，设置腿自 `btnWood` 过渡换正式底板（`settings-content.ts::drawSettingsWoodButton`）。
    [MENU_TEXTURES.btnSettings]: { path: 'ui_btn_settings_9s' },
    // `[WXG-T-1337]` 主菜单侧钮族厚木切图（无字单张；320×216 @2x，pal-256 8.1KB 落主包 mainres；按下态走程序化叠层）。
    [MENU_TEXTURES.btnSideWood]: { path: 'ui_btn_side_wood_normal', bundle: 'mainres' },
    // 通用对话框关闭叉按钮（单张 108×108 @2x，pal-256 3.3KB 落 textures 分包；按下态走程序化叠层）。
    [MENU_TEXTURES.btnDialogClose]: { path: 'ui_btn_dialog_close' },
    // `[2026-11-20]` 结算双钮九宫格（端帽见 `CLEAR_NEXT_SLICE` / `CLEAR_MENU_SLICE`；.meta 已由编辑器签发）。
    [MENU_TEXTURES.clearNextBtn]: { path: 'ui_btn_clear_next_9s' },
    [MENU_TEXTURES.clearMenuBtn]: { path: 'ui_btn_clear_menu_9s' },
    // `[WXG-T-941 收尾]` 设置项 cell 的四枚图标 + 两枚开关（正本 = `final/assets/menu/settings/`，
    // 投放件去掉 `@2x` 后缀；像素尺寸与 `settings-content.ts::ICON_SRC` 逐一对应：109×115 / 116×105 /
    // 114×125 / 125×127，开关 168×95）。`.meta` 已由编辑器签发（2026-11-16）
    // ⇒ 「不画图标 / 程序化开关」的缺图腿不再命中。
    [MENU_TEXTURES.settingsIconMusic]: { path: 'ui_icon_music' },
    [MENU_TEXTURES.settingsIconSound]: { path: 'ui_icon_sound_settings' },
    [MENU_TEXTURES.settingsIconMotion]: { path: 'ui_icon_motion' },
    [MENU_TEXTURES.settingsIconVibrate]: { path: 'ui_icon_vibrate' },
    [MENU_TEXTURES.settingsToggleOn]: { path: 'ui_toggle_on' },
    [MENU_TEXTURES.settingsToggleOff]: { path: 'ui_toggle_off' },
    // `[WXG-T-1334 · P3-B2]` 镇店三花猫「咪豆」双套 3 姿态（spec `beads-phase3-cat-stamps-prep-ui §3.1`）。
    [SHOP_CAT_TEXTURES.style2Sunbathe]: { path: 'cat/style2/cat_midou_sunbathe', bundle: 'mainres' },
    [SHOP_CAT_TEXTURES.style2Nap]: { path: 'cat/style2/cat_midou_nap', bundle: 'mainres' },
    [SHOP_CAT_TEXTURES.style2Pounce]: { path: 'cat/style2/cat_midou_pounce', bundle: 'mainres' },
    [SHOP_CAT_TEXTURES.style5Sunbathe]: { path: 'cat/style5/cat_midou_sunbathe', bundle: 'mainres' },
    [SHOP_CAT_TEXTURES.style5Nap]: { path: 'cat/style5/cat_midou_nap', bundle: 'mainres' },
    [SHOP_CAT_TEXTURES.style5Pounce]: { path: 'cat/style5/cat_midou_pounce', bundle: 'mainres' },
    // `[WXG-T-1472]` 台面垫 V2.1 18 张资产（3 底纹 + 12 定制可见区贴片 + 3 微呼吸精灵）；
    // 投放于 `textures` 分包 `table-mats/`，待 Wave 2 美术入库与 Cocos 编辑器签发 `.meta`（L1）；未就绪时自动走程序化降级。
    ...Object.fromEntries(TABLE_MAT_ASSET_ENTRIES.map((e) => [e.id, { path: e.path }])),
};

/**
 * P0 瘦身：仅实际需要离线像素烘焙（`grayFx` / `nineSliceGrayFx`）的纹理才额外缓存 `ImageAsset.data`。
 */
const PIXEL_BAKE_TEXTURE_IDS: ReadonlySet<string> = new Set<string>([
    LEVEL_SELECT_TEXTURES.starFilled,
    MENU_TEXTURES.btnConfirm9s,
    MENU_TEXTURES.btnCancel9s,
]);

/**
 * 必须画在 `Graphics` **之下**的静态位图（其余静态位图在其上，见 `accept`）。
 * harness 是单画布按命令序叠画：橱窗框先发、资源条/缩略珠后发，所以后者在框上。
 * Cocos 分层：Graphics（矢量）在 BlitLayer 之上，静态位图默认在 Graphics 之上 ⇒ 不透明的橱窗框
 * 会把框内的矢量图元（资源条板、缩略珠）整个盖住。把框放到 Graphics 之下，两端叠序一致。
 */

type AnyObj = Record<string, any>;

/**
 * 离屏 canvas：web = `document.createElement`，小游戏渠道 = `hostEnv.createOffscreenCanvas(w, h)`。
 * 返回 `null` = 本宿主没有 2D 离屏能力 ⇒ 调用方放弃载体（不是放弃珠子：矢量臂照旧）。
 *
 * ⚠ 与丙′ 的 `S0-1` 不是同一风险面：这里只在**预热期**用离屏 canvas 烘一次图集，
 * 不进每帧上传路径（丙′ 挂的正是「每帧整张 canvas 上传」）。
 */
function createOffscreen(w: number, h: number, hostEnv?: EngineHostEnv): TintCanvasLike | null {
    const host = globalThis as AnyObj;
    let c: AnyObj | null = null;
    if (host.document && host.document.createElement) {
        c = host.document.createElement('canvas');
    } else if (hostEnv) {
        c = hostEnv.createOffscreenCanvas(w, h) as AnyObj | null;
    }
    if (!c) return null;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx || !ctx.getImageData || !ctx.putImageData || !ctx.drawImage) return null;
    return c as TintCanvasLike;
}

/**
 * 灰度开关（**默认开**，用户 2026-10-05 裁「默认 carrier=on，需要关闭才用 carrier=off」）：
 * `?carrier=off` / `0`（web）或启动参数同名（小游戏）才关；`on` / `1` 显式开（旧写法兼容）。
 */
function carrierSwitchOn(hostEnv?: EngineHostEnv): boolean {
    const host = globalThis as unknown as {
        location?: { search?: string };
    };
    const q = hostEnv?.getLaunchQuery().carrier;
    const v = q ?? host.location?.search?.match(/(?:^|[?&])carrier=([^&]*)/)?.[1];
    return v !== 'off' && v !== '0';
}

/** 可见期定时重贴时刻（ms，相对首次 blit）；官方无 `rank:ready` 回执，只能定时补偿。 */
const DYNAMIC_UPLOAD_MS = [0, 300, 800, 1500, 2500] as const;

interface DynamicTextureEntry {
    readonly tex: Texture2D;
    readonly frame: SpriteFrame;
    readonly source: () => unknown | null;
    startedAt: number;
    uploaded: number;
    lastSeenAt: number;
}

class BeadsBlitCarrier implements CocosBlitCarrierLike {
    /** `[WXG-T-1122]` maskId → base → 图集格；命中不拼字符串（首见才合成 + 整张重传）。 */
    private readonly _cells = new Map<string, Map<string, SpriteFrame>>();
    private _cellCount = 0;
    private readonly _masks = new Map<string, object>();
    /** `[WXG-T-271 / ADR-0031 C′]` `textureId` → 预载全彩位图 `SpriteFrame`（静态位图注册表腿）。 */
    private readonly _bitmaps = new Map<string, SpriteFrame>();

    /**
     * `[WXG-T-1143]` 动态纹理腿：好友榜 `sharedCanvas` → GPU 纹理。
     * 官方无子域→主域回执 ⇒ 按可见期定时重贴（0/300/800/1500/2500ms），关闭 500ms 后重置。
     */
    private readonly _dynamic = new Map<string, DynamicTextureEntry>();
    /**
     * `textureId` → 可 `drawImage` 的原图（`ImageAsset.data`）。
     * 真机/模拟器上 `SpriteFrame.texture.image` 可能不可读（bake 取不到像素 ⇒ 揭彩帧烘不出），
     * 这里与 `loadImageAsset` 同源另存一份，供 gray / wipe / frost 预烘读取。
     */
    private readonly _bitmapImages = new Map<string, object>();
    /**
     * `[WXG-T-566]` `textureId|gray` → 预烘灰化 `SpriteFrame`（菜单三态）。
     *
     * 为什么在 CPU 烘而不是走 `tint-mask.effect`：那张 effect 只采样 `maskTexture`
     * （R/G/B 是 tint 系数），全彩 PNG 进它的 R 通道不是暗系数 ⇒ 灰化结果错。
     * 大关原图仅 256²（`OPEN_ARCS[].art`）⇒ 每纹理一档，显存可接受；且与既有
     * `TintSpriteCache` 的 CPU 合成架构同源（零 material / 零编辑器资产）。
     * `[WXG-T-567]` 菜单未开启态已改走 `frost`（模糊 + 全灰），本腿保留为框架通用档位。
     */
    private readonly _grayBitmaps = new Map<string, SpriteFrame>();
    /**
     * `[WXG-T-566]` **每纹理最新一档**竖向揭彩帧（推关三态）。进度单调递增 ⇒ 旧档不再显示，
     * 只留最新；换档时**复用同一 `Texture2D` 重新 upload**（`carrier-bench` 同款做法）⇒
     * 显存上限 = 大关纹理数，不是「关数 × 档数」。
     */
    private readonly _wipeFrames = new Map<string, { frame: SpriteFrame; p: number; s: number }>();
    /**
     * `[WXG-T-567]` **每纹理（radius+gray 组合）**磨砂帧（未开启态）。gray=1 默认全灰；
     * gray<1 是叠加管线产物（frost 后叠 gray，保留部分原色）。
     * 缓存键 = `textureId|frost:${r},gray:${g}` ⇒ 每 (r,g) 组合一份，显存 ≈29 KiB/张。
     */
    private readonly _frostFrames = new Map<string, { frame: SpriteFrame; radius: number; gray: number }>();
    private readonly _pool: Sprite[] = [];
    // ── `[WXG-T-1257 · 方案 A]` 棋盘世界腿（GPU 节点缩放）专用档案 ─────────────
    // 世界腿与既有顺序前缀 `_pool` **完全分流**：世界 blit 不借 `_pool`（稳态槽位由
    // `WorldKeyedSlotPool` 按格位键复用 ⇒ 缩放/平移期引擎 setter 写入归零），档案数组
    // 与节点池独立成套，⛔ 互写（`blit-carrier-reuse.test.ts` 的静态门以 `_pool` 为界）。
    /** 世界槽位池（格位键 → 稳态槽位；帧边界与 `beginFrame`/`endFrame` 同序配对）。 */
    private readonly _worldPool = new WorldKeyedSlotPool(WORLD_POOL_KEY_CAP, WORLD_DEACTIVATE_GRACE_FRAMES);
    private readonly _worldNodes: Sprite[] = [];
    private readonly _worldUiT: UITransform[] = [];
    private readonly _worldUiO: UIOpacity[] = [];
    /** 世界池位尺寸档案（同 `_poolSizeW/H`：引擎 `setContentSize` 无等值短路）。 */
    private readonly _worldSizeW: number[] = [];
    private readonly _worldSizeH: number[] = [];
    /** 世界池位颜色档（Focus Dim 乘暗腿，同 `_poolTint` 口径；Color 实例终身复用）。 */
    private readonly _worldColor: Color[] = [];
    private readonly _worldTint: number[] = [];
    /** 逆变换结果的**复用 scratch**（热路径零分配；⛔ 模块级共享，单线程安全）。 */
    private readonly _worldRect: WorldLocalRect = { x: 0, y: 0, w: 0, h: 0 };
    /** 本帧棋盘世界变换是否生效（`setWorldTransform` 下发；endFrame 据此选收口路径）。 */
    private _worldActive = false;
    /** 当帧世界变换标量（`_acceptWorld` 逆变换入参；仅 `_worldActive` 时有意义）。 */
    private _worldPanX = 0;
    private _worldPanY = 0;
    private _worldScale = 1;
    /** `[T-Fix-01]` 当帧视口设计宽高（`setWorldTransform` 缓存 `|ox|×2 / |oy|×2`；`_worldCanDefer` 判离屏用）。 */
    private _worldViewW = 0;
    private _worldViewH = 0;
    /** 帧末停用回调（实例字段复用：⛔ 帧内建闭包 = 每帧一次分配）。 */
    private readonly _worldDeactivate = (slot: number): void => {
        const node = this._worldNodes[slot]?.node;
        if (node && node.active) node.active = false;
    };
    /**
     * `[T-Fix-01]` 世界槽滞后停用的**离屏判据**（实例字段复用回调，⛔ 帧内建闭包）：
     * 槽**完全离屏** ⇒ `true`（窗口内滞后保留，等镜头回移复用原槽）；屏内（含压边）
     * ⇒ `false` ⇒ `endFrame` 当帧立即停用 —— 屏内点走 / 消除的珠与「离屏后镜头回移
     * 重入视口」的槽不得滞留（`dirtyGate` 静帧跳绘下滞后残留会变永久鬼影）。
     * 读不到池位档案 ⇒ `false` 即帧停用（安全回退，宁多停不鬼影）。
     */
    private readonly _worldCanDefer = (slot: number): boolean => {
        const sp = this._worldNodes[slot];
        if (!sp) return false;
        const p = sp.node.position;
        return isWorldSlotOffscreen(
            p.x, p.y,
            this._worldSizeW[slot]!, this._worldSizeH[slot]!,
            this._worldPanX, this._worldPanY, this._worldScale,
            this._worldViewW, this._worldViewH,
        );
    };
    /**
     * `[WXG-T-1112]` 池位组件缓存：`accept` 每条 blit 都要 setContentSize / 设 α，
     * 旧写法每帧两次 `getComponent`（线性扫组件表）。池位创建时组件恒定 ⇒ 建档时存引用。
     */
    private readonly _poolUiT: UITransform[] = [];
    private readonly _poolUiO: UIOpacity[] = [];
    /** `[WXG-T-1122]` 池位级尺寸档案：引擎 `setContentSize` 无等值短路，命中即跳过。 */
    private readonly _poolSizeW: number[] = [];
    private readonly _poolSizeH: number[] = [];
    /**
     * `[WXG-T-1172]` Focus Dim 乘暗腿：每池位一枚复用 `Color`（R=G=B、A=255）+
     * 上次应用字节（255 = 白/无乘暗）。等值不写 ⇒ 静帧零顶点色重传；⛔ 不在每条 blit 上 `new Color`。
     */
    private readonly _poolColor: Color[] = [];
    private readonly _poolTint: number[] = [];
    /** L2 灰阶底纹乘法染色槽位档案（24-bit RGB 打包，0xFFFFFF = 无染色）；与 `_poolTint` 共用 `_poolColor`。 */
    private readonly _poolMulTint: number[] = [];
    /**
     * `[WXG-T-951 修订]` 池位**钉位档案**：above 腿上次 `setSiblingIndex` 钉的父节点 + 目标序。
     * 两者都没变 ⇒ 本帧零调用（原写法每帧先比 `getSiblingIndex` 再调，真机实测详情页每帧
     * 908 次重钉 = 「位」段 65ms）。初始 `null` / `-1` ⇒ 首次必钉。
     */
    private readonly _poolPinParent: (Node | null)[] = [];
    private readonly _poolPinOrd: number[] = [];
    /**
     * `[WXG-T-951 修订 · 钉位自愈]` 「扰动帧 ⇒ 下一帧全量重钉」两旗标。用户实测「第一次进详情页
     * 卡、第二次进就缺豆 + 没底色」即此：档案只记「本槽上次钉的父 / 序」，**感知不到别人的钉位
     * 把自己挤动**（本文件原注登记的代价），于是第二次进同一容器时（父与目标序都与档案相符）
     * 零重钉 ⇒ 残留错序且永不纠正。
     * 现口径：本帧只要扰动过兄弟树（发生过钉位 / 改过父 / 命令数变了），下一帧 `accept` 无视档案
     * 按发射序全量重钉一次 ⇒ 摆正。稳态仍零调用，代价 = 转场后**一帧**的批量钉位。
     */
    private _pinSweep = false;
    private _pinPerturbed = false;
    private _used = 0;
    /**
     * `[WXG-T-1112]` 上一帧借用量（差分复用：`beginFrame` 不再整池 `active=false`，
     * 本帧前缀复用仍 active 的池位；`endFrame` 只关 `[本帧, 上帧)` 尾段 ⇒ 稳态零翻转）。
     */
    private _usedPrev = 0;
    /** `[WXG-T-1112]` 图集容器节点缓存：旧写法每条 blit 都 `getChildByName`（O(children) 线性扫）。 */
    private _atlasNodeRef: Node | null = null;
    /** `[WXG-T-1122]` 整格底 tile 的独立底层节点：建一次即恒在珠图集之下，热路径零兄弟重排。 */
    private _tileNodeRef: Node | null = null;
    /** `[WXG-T-1465]` 台面垫第 1 层（通铺底纹）与第 2 层（边角水彩）固定子容器，零逐帧兄弟重排。 */
    private _backTileNodeRef: Node | null = null;
    private _backCornerNodeRef: Node | null = null;
    private _ready = false;
    /** [WXG-T-1005] Bootstrap launch 拿它 await 再 start loop，避免菜单第一帧闪 v1 矢量腿。 */
    public warmupPromise: Promise<number> | null = null;
    private _overflowWarned = false;
    /** `[WXG-T-1204]` 溢出自愈旗标：`_cell()` 溢出置位，下一帧 `beginFrame()` 清空重烘后复位。 */
    private _overflowPending = false;

    private _atlasCanvas: TintCanvasLike | null = null;
    private _atlasCtx: AtlasContext2DLike | null = null;
    private _atlasTex: Texture2D | null = null;
    /**
     * `[WXG-T-951 修订 · 烘焙上传合批]` 本帧有新烘格 ⇒ 帧末 `endFrame()` 传**一次**整张图集。
     * 旧口径每烘一格就 `uploadData` 一次 1024×1536（≈6.3 MB）⇒ 首次进详情页 `cells=12` 意味着
     * 同一帧同步上传 ~75 MB，正是用户所见「第一次进去卡、第二次不卡」（第二次全命中缓存）。
     */
    private _atlasDirty = false;
    private _tintCache: TintSpriteCache | null = null;

    /**
     * @param _layer `bindings.ts` 的 BlitLayer 节点（底图之上、`Graphics` 之下；= GameRoot 子节点 ⇒ 继承整屏缩放）。
     * @param _uiLayer `bindings.ts` 的 BlitLayerUI 节点（`Graphics` 之上、`Labels` 之下）：
     *   `[WXG-T-271 / ADR-0031 §6]` 全彩静态位图腿落这里。旧写法两条腿同挂 BlitLayer
     *   ⇒ 选关墙的卡底/槽位矩形由后置的 `Graphics` 画，位图被底色整个盖住（装载全绿但屏上零像素）。
     */
    constructor(
        private readonly _layer: Node,
        private readonly _uiLayer: Node,
        private readonly _clipLayer: Node | null = null,
        private readonly _hostEnv?: EngineHostEnv,
        private readonly _backLayer: Node | null = null,
    ) { }
    /** 裁切期间的 blit 改挂到蒙版下（坐标与 UI 层相同）。 */
    private _clipOn = false;

    private _createOffscreen(w: number, h: number): TintCanvasLike | null {
        return createOffscreen(w, h, this._hostEnv);
    }

    /**
     * 预热：载**需求集**（`MASK_IDS`，由档位宏派生）的 mask → 建合成缓存 → **成功后**才打开 tint 运行时。
     * @returns 就绪的 mask 张数（< 需求集 ⇒ 调用方按失败处理，⛔ 不留半套注入态）
     */
    async warmup(): Promise<number> {
        // WEBP 能力只认引擎的 sys.hasFeature(WEBP)，不做真图探测（用户 2026-10-16 裁定）。
        console.log(`[BeadsBlitCarrier] WEBP 能力 sys.hasFeature=${sys.hasFeature(sys.Feature.WEBP)}`);
        const images = await Promise.all(
            MASK_IDS.map(async (id) => {
                const img = await loadImageAsset(MASK_ASSETS[id.split('__v')[0]!]!);
                if (img) this._masks.set(id, img);
                return img ? 1 : 0;
            }),
        );
        const loaded = images.reduce((a, b) => a + b, 0);
        if (loaded < MASK_IDS.length) return loaded;
        // `[P1-1]` 7 套扩展皮肤 mask 已移入 `textures` 分包，改为后台异步加载，不阻塞首帧。
        void Promise.all(
            EXTRA_MASK_IDS.map(async (id) => {
                const entry = MASK_ASSETS[id.split('__v')[0]!];
                if (!entry) return;
                const img = await loadImageAsset(entry);
                if (img) this._masks.set(id, img);
            }),
        );

        const canvas = this._createOffscreen(MASK_CANONICAL_SIZE, MASK_CANONICAL_SIZE);
        if (!canvas) return 0;
        const maskSource = { get: (id: string): object | undefined => this._masks.get(id) };
        this._tintCache = new TintSpriteCache(
            { createCanvas: (w: number, h: number) => this._createOffscreen(w, h) as TintCanvasLike },
            maskSource,
            {
                // `ImageData` 是宿主能力（真实浏览器 `putImageData` 只收实例、不收裸数组）：
                // 优先全局构造器，没有则取上下文的 `createImageData`（小游戏的 2D 上下文有）。
                createImageData: (w: number, h: number): TintImageDataLike => {
                    const Ctor = (globalThis as AnyObj).ImageData;
                    if (Ctor) return new Ctor(w, h);
                    const c = this._createOffscreen(w, h) as TintCanvasLike;
                    return (c.getContext('2d') as AnyObj).createImageData(w, h);
                },
                // 定稿 mask 已是屏幕朝向（`tint-sprite-cache.ts` §flipY 的 A/B 实测）⇒ 不预镜像。
                flipY: false,
                tileInnerPx: TILE_INNER_PX,
            },
        );
        this._ready = true;
        // 载体就绪 ⇒ 打开 tint 臂（此后珠面发 `blit` 而不是 12 条矢量命令）。
        setBeadTintRuntime(
            createWhitelistBeadTintRuntime((maskId: string) => (this._masks.has(maskId) ? maskId : undefined)),
        );
        // `[WXG-T-271 / ADR-0031 DEC=C′]` boss 缩略位图（**可选臂**，不 gate `_ready`）：装载成功即登记，
        // 缺资产 / 失败 ⇒ 该关回退程序化缩略（与未注入等价）。资产未导入时本腿自然空转（先写码、暂不 import）。
        // `[WXG-T-1272]` 双腿拆分：主包件（`mainres`）await 阻塞首帧（本地产物、无下载）；
        // 分包件（`textures`）⛔ 不 await —— 弱网首屏不得被分包下载拖住，这正是本批拆包的目的。
        // 分包件到齐即登记 ⇒ 二级弹窗 / HUD 元素从程序化回退腿切到位图腿
        //（逐元素可用性 = 在册 resolver 语义，无半程 pop 问题：缺件只退该元素）。
        const loadEntry = async (texId: string, a: { path: string; bundle?: string }): Promise<boolean> => {
            const sf = await loadBitmapSpriteFrame(a.path, a.bundle);
            if (!sf) {
                console.warn(`[BeadsBlitCarrier] 静态位图 \`${texId}\`（${a.bundle ?? SUB_BUNDLE}/${a.path}）未就绪 ⇒ 该元素走程序化回退`);
                return false;
            }
            this._bitmaps.set(texId, sf);
            if (PIXEL_BAKE_TEXTURE_IDS.has(texId) || texId.indexOf('table-mat:') === 0) {
                const img = await loadBitmapImage(a.path, a.bundle);
                if (img) this._bitmapImages.set(texId, img);
            }
            return true;
        };
        const allEntries = Object.entries(BITMAP_ASSETS);
        const mainLeg = allEntries.filter(([, a]) => (a.bundle ?? SUB_BUNDLE) === MASK_BUNDLE);
        const subLeg = allEntries.filter(([, a]) => (a.bundle ?? SUB_BUNDLE) !== MASK_BUNDLE);
        const mainOk = (await Promise.all(mainLeg.map(([texId, a]) => loadEntry(texId, a)))).filter(Boolean).length;
        // 装载成功也要嚷：只靠「无 warn」反推「已上屏」本批已被实测证伪（ADR-0031 §6）。
        if (mainLeg.length > 0) {
            console.log(`[BeadsBlitCarrier] 静态位图（主包 ${MASK_BUNDLE}）${mainOk}/${mainLeg.length} 已装载 ⇒ 落 UI blit 层`);
        }
        if (subLeg.length > 0) {
            void Promise.all(subLeg.map(([texId, a]) => loadEntry(texId, a))).then((rs) => {
                console.log(`[BeadsBlitCarrier] 静态位图（分包 ${SUB_BUNDLE}）${rs.filter(Boolean).length}/${subLeg.length} 已登记 ⇒ 二级弹窗/HUD 元素到位图腿`);
            });
        }
        // 注入位图缩略可用性查询（宿主侧唯一知资产在哪）；未命中关 ⇒ resolver 返 undefined ⇒ 程序化。
        setLevelThumbBitmapResolver((level) => {
            const texId = BOSS_THUMB_TEXTURES[level.id];
            return texId !== undefined && this._bitmaps.has(texId) ? texId : undefined;
        });
        // `[WXG-T-280]` 菜单腿同源：按 id 查存在性 ⇒ 缺件只退该元素程序化腿，不影响其余。
        setMenuBitmapResolver((textureId: string) => this._bitmaps.has(textureId));
        // `[WXG-T-1472]` 同步已装载位图至海报离屏导出注册表（缺图自动安全回退）。
        setPosterTextureRegistry({ get: (id: string) => this._bitmapImages.get(id) });
        return loaded;
    }

    /** 只在 `_blitDbg` 时调用：把刚结束那一帧的池位真相打到 console。 */
    private _dbgDump(): void {
        const recs = _blitDbgRecs;
        const bails = _blitDbgBails;
        _blitDbgFrame++;
        let tiles = 0;
        let beads = 0;
        let inactive = 0;
        const bad: string[] = [];
        // `[诊断 v4]` 旧的 `rank` 取的是**标签**（atlas/ui/clip 三档），而详情页 tile 走
        // `_tileNode()`、珠走容器 `BlitLayerUI`（T-1122）——两者标签同为 `ui` 却分属两个节点，
        // 拿各自的 `children.indexOf` 互比毫无意义（⇒ 假 `INV`）。现按**节点树深度序**定 rank：
        // 从公共根做一次 DFS（Cocos 绘制序 = 先父后子、子按 children 序），跨父比较才有依据。
        const order = new Map<Node, number>();
        let root: Node | null = null;
        for (const r of recs) { if (r.pnode !== null) { root = r.pnode; break; } }
        while (root !== null && root.parent !== null) root = root.parent;
        let dfs = 0;
        const walk = (n: Node): void => { order.set(n, dfs += 1); for (const c of n.children) walk(c); };
        if (root !== null) walk(root);
        const rank = (n: Node | null): number => (n === null ? -1 : order.get(n) ?? -1);
        // `[诊断 v5]` v4 的 `stale` 已删：它拿**全局借位序**（`want = _used-1`）去比**父内实位**，
        // 而一个父只装命令流的一段 ⇒ 目标序天然稀疏（稀疏但单调 ⇒ 夹到最后仍保相对序）⇒
        // 真机读数恒为 908，与档案对不对无关。相对序对不对只能看 `inv`（已含跨父 DFS 序）。
        for (const r of recs) {
            if (r.kind === 'tile') tiles++;
            else if (r.kind === 'bead') beads++;
            if (!r.active) inactive++;
        }
        // `[诊断 v2]` 旧的「发射序相邻」判定有洞：某帧序一旦变成 bead→tile，那对被 `continue`
        // 跳过 ⇒ 空 `INV` 只证明「没查到」，不证明「层序没错」。现改按**中心分桶**配对
        // （同格 tile/bead 中心差 ≤1px，格间距 ≥8px ⇒ 桶 6 不会串格），与发射序无关。
        const bucket = new Map<string, { t?: BlitDbgRec; b?: BlitDbgRec; amb: boolean }>();
        let adj = 0;
        for (let i = 0; i < recs.length; i++) {
            const r = recs[i]!;
            if (r.kind === 'other') continue;
            const key = `${Math.round(r.x / 6)}|${Math.round(r.y / 6)}`;
            const cell = bucket.get(key) ?? { amb: false };
            const which = r.kind === 'tile' ? 't' : 'b';
            if (cell[which] !== undefined) cell.amb = true;
            cell[which] = r;
            bucket.set(key, cell);
            const nx = recs[i + 1];
            if (nx !== undefined && r.kind === 'tile' && nx.kind === 'bead'
                && Math.abs(r.x - nx.x) <= 1 && Math.abs(r.y - nx.y) <= 1) adj += 1;
        }
        let pairs = 0;
        let amb = 0;
        let inv = 0;
        for (const cell of bucket.values()) {
            const t = cell.t;
            const b = cell.b;
            if (cell.amb) amb += 1;
            if (t === undefined || b === undefined) continue;
            pairs += 1;
            if (rank(b.pnode) < rank(t.pnode) || (b.pnode === t.pnode && b.sib <= t.sib)) {
                inv += 1;
                if (bad.length < 4) {
                    bad.push(`${t.pname}/${t.sib}<${t.tex} -> ${b.pname}/${b.sib}<${b.tex}`);
                }
            }
        }
        const seq = recs.slice(0, 8).map((r) => r.kind.charAt(0)).join('');
        // `[诊断 v2]` 逐槽与上一帧比：`tex` = 同槽换纹理的次数（0 ⇒ 池位↔命令映射稳定），
        // `dx/dy/dw/dh` = 该轴最大变化量（个位数以下 ⇒ 浮点抖动或微动画；几十 ⇒ 映射错乱）。
        let dTex = 0;
        let mdx = 0;
        let mdy = 0;
        let mdw = 0;
        let mdh = 0;
        const prevRecs = _blitDbgPrevRecs;
        const common = Math.min(prevRecs.length, recs.length);
        for (let i = 0; i < common; i++) {
            const p = prevRecs[i]!;
            const c = recs[i]!;
            if (p.tex !== c.tex) dTex += 1;
            mdx = Math.max(mdx, Math.abs(c.x - p.x));
            mdy = Math.max(mdy, Math.abs(c.y - p.y));
            mdw = Math.max(mdw, Math.abs(c.w - p.w));
            mdh = Math.max(mdh, Math.abs(c.h - p.h));
        }
        const rd = (v: number): string => (v < 0.01 ? '0' : v.toFixed(2));
        // `[诊断 v3]` 累计丢弃 Top2 + 图集格占用（`cells` 逼近上限 ⇒ 溢出自愈在附近打转）。
        // 走 `Map.forEach` 而不是 `[...entries()]`：后者在 Cocos 的 ES5 降级臂上会交出
        // 非数组元素 ⇒ 拼出 `undefined×undefined` 幽灵项（真机已撞一次）。
        const whyList: Array<[string, number]> = [];
        _blitDbgBailWhy.forEach((n, k) => { whyList.push([k, n]); });
        const whyTop = whyList.sort((a, b) => b[1] - a[1]).slice(0, 2)
            .map((e) => `${e[0]}×${e[1]}`).join(' | ');
        const dB = _blitDbgPrevBead < 0 ? 0 : beads - _blitDbgPrevBead;
        const dT = _blitDbgPrevTile < 0 ? 0 : tiles - _blitDbgPrevTile;
        // `[WXG-T-951 修订 · 诊断]` 两行 dump 都走 `console.warn`：真机/工具 Console 面板常默认只
        // 过滤到 Warning+，而 `console.log` 会被吞（`switch on` 恰好是 warn ⇒ 出现「有开关回显、
        // 无帧读数」的假象）。
        _lastUsedLine =
            `[blitdbg] f${_blitDbgFrame} used=${this._used} tile=${tiles} bead=${beads} ` +
                `dT=${dT} dB=${dB} inactive=${inactive} bail=${bails.length}` +
                (dB < 0 && dT === 0 ? ' BEAD_DROP' : '') +
                ` pairs=${pairs} amb=${amb} adj=${adj} seq=${seq}` +
                ` inv=${inv} nodes=${order.size}` +
                ` slotΔ tex=${dTex} dx=${rd(mdx)} dy=${rd(mdy)} dw=${rd(mdw)} dh=${rd(mdh)}` +
                ` bailTot=${_blitDbgBailTotal}${whyTop ? `(${whyTop})` : ''}` +
                ` cells=${this._cellCount}/${ATLAS_COLS * ATLAS_ROWS}` +
                (bad.length ? ` INV=${bad.join(' | ')}` : '');
        console.warn(_lastUsedLine);
        _lastBailLine = bails.length ? `[blitdbg] BAIL f${_blitDbgFrame}: ${bails.join(' | ')}` : '';
        if (bails.length) console.warn(_lastBailLine);
        // `[WXG-T-951 修订 · 诊断]` setter 实际触发次数（上一帧）。定位「位」段详情页 65~70ms
        // vs 盘面 2ms 的来源：哪个 setter 每条都在触发（短路未命中）⇒ 一眼可读。
        _lastSettersLine =
            `[blitdbg] f${_blitDbgFrame} setters parent=${_setterHits.setParent} sib=${_setterHits.setSibling} ` +
                `type=${_setterHits.setType} trim=${_setterHits.setTrim} size=${_setterHits.setContentSize} ` +
                `scale=${_setterHits.setScale} frame=${_setterHits.setSpriteFrame} pos=${_setterHits.setPosition} ` +
                `color=${_setterHits.setColor} opacity=${_setterHits.setOpacity}`;
        console.warn(_lastSettersLine);
        _setterHits.setParent = 0; _setterHits.setSibling = 0; _setterHits.setType = 0;
        _setterHits.setTrim = 0; _setterHits.setContentSize = 0; _setterHits.setScale = 0;
        _setterHits.setSpriteFrame = 0; _setterHits.setPosition = 0; _setterHits.setColor = 0;
        _setterHits.setOpacity = 0;
        _blitDbgPrevTile = tiles;
        _blitDbgPrevBead = beads;
        _blitDbgPrevRecs = _blitDbgRecs;
        _blitDbgRecs = [];
        _blitDbgBails = [];
    }

    beginFrame(): void {
        _frameTicks += 1;
        // `[WXG-T-951 修订 · 钉位自愈]` 上帧扰动过兄弟树 ⇒ 本帧全量重钉一次（下帧自动回到稳态零调用）。
        this._pinSweep = this._pinPerturbed;
        this._pinPerturbed = false;
        // `[WXG-T-1204]` 溢出自愈：上一帧有键烘不进 ⇒ 清空图集账目从 0 重烘。每帧全部
        // 可见 blit 都会重走 `accept()`（L2 整层重放）⇒ 被清键当帧原位重烘，无残缺帧。
        // 稳态单帧工作集 ≤ ~31 键 < 96 ⇒ 清空后立即收敛，不会逐帧循环重烘。
        if (this._overflowPending) {
            this._overflowPending = false;
            this._overflowWarned = false;
            this._cells.clear();
            this._cellCount = 0;
            console.warn('[BeadsBlitCarrier] 图集溢出自愈：清空键账目，本帧重烘');
        }
        if (_blitDbg) this._dbgDump();
        // `[WXG-T-1112]` 差分复用：旧写法在这里把 `[0, _used)` 全部 `active=false`、`_borrow`
        // 再逐个 `active=true` ⇒ 每个渲染帧每颗珠吃 **2 次完整 onEnable/onDisable 周期**
        // （组件回调 + batcher 重登记），~890 blit/帧时实测占「位」段 10 ms 的大头。
        // 现口径：借用是**顺序前缀**（第 i 次借 = 池位 i），上帧借过的 `[0, _usedPrev)` 保持
        // active 直接复用；本帧没用到的尾段 `[本帧, 上帧)` 由 `endFrame`（同 tick、引擎渲染前）
        // 关掉 ⇒ 稳态（前后帧 blit 数相同，拖动期正是如此）**零翻转**，play→menu 骤减也由
        // endFrame 收尾，无残影（WXG-T-269 案例同口径闭合）。
        this._usedPrev = this._used;
        this._used = 0;
        this._clipOn = false;
        // `[WXG-T-1257]` 世界池帧首：递增帧戳 + 键表超限自动清空（封顶复用，零越界）。
        this._worldPool.beginFrame();
    }

    /**
     * `[WXG-T-1112]` 帧末钩子（框架 `draw()` 末尾调，`CocosBlitCarrierLike.endFrame`）。
     * 只关「上帧借过、本帧没借到」的尾段；稳态这段为空 ⇒ 循环空转、零 toggle。
     */
    endFrame(): void {
        // 新烘的图集格一帧只传一次（帧末、引擎渲染前 ⇒ 当帧可见）。⛔ 不要挪回 `_cell()` 内。
        if (this._atlasDirty && this._atlasTex !== null) {
            this._atlasTex.uploadData(this._atlasCanvas as never);
            this._atlasDirty = false;
        }
        // `[WXG-T-951 修订 · 钉位自愈]` 命令数变 = 本帧兄弟组成变了（进 / 出页、页内切换）
        // ⇒ 下一帧全量重钉。这是「第二次进同一容器时档案全命中、实际序已被打乱」兑底的探针。
        if (this._used !== this._usedPrev) this._pinPerturbed = true;
        for (let i = this._used; i < this._usedPrev; i++) {
            const node = this._pool[i]!.node;
            if (node.active) node.active = false;
        }
        // `[WXG-T-1257 · K-256]` 世界池帧末收口：活跃帧走差分（只停「本帧未命中」槽），
        // 且带 `[T-Fix-01]` 离屏判据 —— **完全离屏**的槽才享受滞后窗口，屏内消失 /
        // 重入视口的槽当帧立即停用（防屏内鬼影）；非活跃帧（菜单 / 非法降级）
        // **整层弃用** ⇒ `deactivateAll` 全停（零跨页残珠）。
        if (this._worldActive) this._worldPool.endFrame(this._worldDeactivate, this._worldCanDefer);
        else this._worldPool.deactivateAll(this._worldDeactivate);
    }

    /**
     * `[WXG-T-1257 · 方案 A]` `CocosBlitCarrierLike.setWorldTransform` 实现：把当帧
     * `model.backPan` 落到 `BlitLayer` 节点（位 `(ox+panX, oy+panY)`、缩放 `(s,s,1)`）。
     * 等值门控（引擎 setter 无短路）⇒ 稳态帧零引擎写入；非激活/非法 scale（≤ 0 /
     * NaN / Infinity，spec §6 场景 5）⇒ 复位恒等态 `(0,0,0)` / `(1,1,1)` 且置
     * `_worldActive=false`（帧末 `endFrame` 走 `deactivateAll` 全停）。
     */
    setWorldTransform(ox: number, oy: number, panX: number, panY: number, scale: number, active: boolean): void {
        // 宿主侧二次守卫（框架已降级一次；`[T-Fix-03]` 补 panX/panY 有限性 —— ⛔ NaN/±Infinity
        // 透传进 `BlitLayer` 节点位；双保险 ⇒ 零 NaN 写入引擎节点）。
        const valid = active && Number.isFinite(scale) && scale > 0
            && Number.isFinite(panX) && Number.isFinite(panY);
        const wx = valid ? ox + panX : 0;
        const wy = valid ? oy + panY : 0;
        const ws = valid ? scale : 1;
        const lp = this._layer.position;
        if (lp.x !== wx || lp.y !== wy || lp.z !== 0) {
            this._layer.setPosition(wx, wy, 0);
            _setterHits.setPosition += 1;
        }
        const ls = this._layer.scale;
        if (ls.x !== ws || ls.y !== ws || ls.z !== 1) {
            this._layer.setScale(ws, ws, 1);
            _setterHits.setScale += 1;
        }
        this._worldActive = valid;
        if (valid) {
            this._worldPanX = panX;
            this._worldPanY = panY;
            this._worldScale = scale;
            // `[T-Fix-01]` 视口设计宽高缓存：世界腿节点位 = (ox+pan)，ox/oy 即 ±半设计幅
            // ⇒ 视口宽高 = |ox|×2 / |oy|×2（`_worldCanDefer` 的判据入参）。
            this._worldViewW = Math.abs(ox) * 2;
            this._worldViewH = Math.abs(oy) * 2;
        }
    }

    pushClip(): void {
        this._clipOn = this._clipLayer !== null;
    }

    popClip(): void {
        this._clipOn = false;
    }

    accept(cmd: BlitCommand, x: number, y: number, blitParent?: unknown): void {
        if (!this._ready) return this._bail('载体未就绪', cmd);
        // 总责语义（ADR-0029 §8.1）：带 fx 的命令一律由本载体负责，⛔ 不回落矢量。
        const base = tintFxBase(cmd.fx);
        // `[WXG-T-280]` 第三条腿：nine-slice fx ⇒ 静态位图 + 引擎原生 SLICED（端帽首见时烘进
        // SpriteFrame border，同纹恒一值 ⇒ 一次算定）。canvas2d 腿是预烘单张，这里零离屏成本。
        const ns = base === undefined ? nineSliceFxRead(cmd.fx) : undefined;
        const tint = base === undefined ? undefined : base;
        // `[WXG-T-566]` 三态灰度：`gray` fx 走 CPU 预烘变体（与 tint 同属总责语义）；
        // 支持与 `nineSlice` 组合（如置灰通用按钮），推关态走 `grayWipe`。
        const gray = base === undefined ? grayFxRead(cmd.fx) : undefined;
        const wipe = base === undefined && ns === undefined && gray === undefined
            ? grayWipeRead(cmd.fx)
            : undefined;
        // `[WXG-T-567]` 磨砂玻璃 + 叠加管线：frost 单独 ⇒ 全灰（gray=1，保持旧语义）；
        // frost + gray 同时存在（gray<1）⇒ 叠加管线。
        const frost = base === undefined && ns === undefined && wipe === undefined && gray === undefined
            ? frostRead(cmd.fx)
            : undefined;
        // 叠加管线判定共享自 gray-fx.ts（frost + gray(0..1)）。
        const combined = frostGrayCombined(cmd.fx);
        // `[WXG-T-271 / ADR-0031 DEC=C′]` 效果叠加管线（frost+gray 组合）→ 先 frost 再叠 gray；
        // 其余效果腿（tint / nineSlice / gray 单独 / grayWipe / frost 单独）保持互斥。
        let frame: SpriteFrame | undefined;
        const dynamic = this._dynamic.get(cmd.textureId);
        if (dynamic !== undefined) frame = this._dynamicFrame(dynamic);
        else if (tint !== undefined) frame = this._cell(cmd.textureId, tint);
        else if (ns !== undefined) {
            frame = gray !== undefined && gray > 0
                ? this._grayFrame(cmd.textureId, gray)
                : this._bitmaps.get(cmd.textureId); // nineSlice = 静态位图 + 引擎 SLICED（border 由 _ensureSliceBorder 首见写入）
        }
        // `[WXG-T-617]` 回归修复：T-567 效果管线重构误把本支写成 frame=undefined，
        // 随即被下方空帧守卫 _bail ⇒ 所有九宫格位图（木牌/托盘）在 Cocos 腿静默回退。
        // 判据 = cocos-fail-shot.mjs 控制台「丢弃 blit」零告警 + 实帧目视。
        else if (wipe !== undefined) frame = this._wipeFrame(cmd.textureId, wipe[0]!, wipe[1]!);
        else if (combined !== undefined) frame = this._frostFrame(cmd.textureId, combined.frost, combined.gray);
        else if (frost !== undefined) frame = this._frostFrame(cmd.textureId, frost, 1);
        else if (gray !== undefined && gray > 0) frame = this._grayFrame(cmd.textureId, gray);
        else frame = this._bitmaps.get(cmd.textureId);
        if (frame === undefined) {
            return this._bail(
                dynamic !== undefined
                    ? '开放数据域画布未就绪'
                    : base !== undefined
                    ? '图集格解不出（缓存未命中或格用尽）'
                    : gray !== undefined && gray > 0
                        ? '灰度变体烘不出（纹理不可读或离屏不可用）'
                        : wipe !== undefined
                            ? '揭彩变体烘不出（纹理不可读或离屏不可用）'
                            : frost !== undefined
                                ? '磨砂变体烘不出（纹理不可读或离屏不可用）'
                                : '静态位图未装载（注册表腿未命中）',
                cmd,
            );
        }
        if (ns !== undefined) {
            const sliceKey = gray !== undefined && gray > 0 ? `${cmd.textureId}|gray:${gray}` : cmd.textureId;
            this._ensureSliceBorder(sliceKey, frame, ns.capX, ns.capY);
        }
        // `[WXG-T-1257]` 棋盘世界腿分流（**先于 `_borrow()`**：世界 blit 不借常规池）。
        // 条件 = 世界激活 && 未裁切 && tint 图集腿（tile/珠）&& 未容器化（根作用域，与
        // `below` 腿同判）；容器内 blit / above 位图 / fx 特效腿保持原路径逐字节不变
        // （spec §6 场景 4 作用域隔离；裁切期间挂蒙版节点，坐标非世界系 ⇒ 不走缩放）。
        const scoped = blitParent as Node | undefined;
        const unscooped = scoped === undefined || scoped === this._uiLayer;
        const tileBlit = base !== undefined && cmd.textureId.endsWith(MASK_TILE_SUFFIX);
        if (this._worldActive && !this._clipOn && base !== undefined && unscooped) {
            return this._acceptWorld(cmd, frame, tileBlit);
        }
        const sp = this._borrow();
        // `[WXG-T-1112]` 组件引用从池位档案取（`_borrow` 建档时已存），⛔ 热路径 getComponent。
        const uiT = this._poolUiT[this._used - 1]!;
        const uiO = this._poolUiO[this._used - 1]!;
        const slot = this._used - 1;
        // 两条腿不同层：珠（tint 图集）在 `Graphics` 之下、静态位图在其上。池位是同一条，
        // 只在层真变了时 setParent（选关墙同屏仅此 1 条位图命令，热路径仍零分配）。
        // `[2026-11-20]` 珠腿（tint 图集）与「承着内容的整片底图」都在 Graphics 之下：
        // 木牌 / 九宫格背板若留在 BlitLayerUI 会盖住后发的程序化格底与缩略珠面。
        // `[UI-60 / ADR-0033 DEC-3]` 静态位图腿（above）跟着**作用域**走：容器内发出的位图
        // 挂到该容器自己的 `BlitLayerUI` 下，才不会被本容器的 `Graphics` 盖住、也不会跨容器
        // 串层。珠腿（below）**恒留全局 BlitLayer**（DEC-7：世界层不容器化）。
        // 框架未传（旧路径 / 未接作用域宿主）⇒ 沿用本载体自己的默认 `_uiLayer`，逐字节不变。
        // `[WXG-T-1096]` **容器内 tint blit 改判 above**：同容器通道序 blit < graphics，tint blit
        // 留全局图集会被容器树下方的默认 `Graphics`（托盘面板）盖住（T-1093 层序互斥根因）。
        // 判别 = 作用域递来的 blitParent 是否**真容器**（默认作用域递来的就是本载体自己的
        // `_uiLayer`，以节点身份区分；框架不透传「是否默认」这一信息）。未容器化 tint
        // （世界珠腿）与 `BELOW_GRAPHICS_TEXTURE_IDS` 白名单腿行为逐字节不变。
        // （`scoped` / `unscooped` / `tileBlit` 已上移至世界腿分流处，`[WXG-T-1257]`。）
        const backBlit = cmd.back === true && !this._clipOn;
        const backTileBlit = backBlit && cmd.textureId.indexOf('table-mat:tile:') === 0;
        const below = (base !== undefined && unscooped) || BELOW_GRAPHICS_TEXTURE_IDS.has(cmd.textureId);
        // `[WXG-T-1122]` tile 走独立底层节点：与珠图集分属两个父节点，层序由节点树固定，
        // ⛔ 不再逐帧 setSiblingIndex(0)（真机每帧几百次父节点兄弟数组重排 ⇒ 位 65ms）。
        // `[WXG-T-1465]` `cmd.back === true`（台面垫通铺底纹与边角水彩）分挂 `_backLayer` 下的固定
        // `BackTiles`（index 0）与 `BackCorners` 子节点，由节点树固定层序，跳过下方 `!below` 钉位。
        const parent = this._clipOn && this._clipLayer
            ? this._clipLayer
            : backBlit && this._backLayer
                ? (backTileBlit ? this._backTileNode() : this._backCornerNode())
                : tileBlit ? this._tileNode()
                    : below ? this._atlasNode()
                        : (scoped ?? this._uiLayer);
        if (sp.node.parent !== parent) {
            sp.node.setParent(parent);
            _setterHits.setParent += 1;
            // 改父 = 两个父的孩子数组同时被扰动 ⇒ 下一帧全量重钉。
            this._pinPerturbed = true;
            // 框垫底：同层若有珠（同属 BlitAtlas），框必须在它们之下。
            if (base === undefined && below) sp.node.setSiblingIndex(0);
        }
        // `[WXG-T-1048]` 跨容器池位复用后兄弟序会残留旧容器的追加历史：详情帧借走 dialogBg/
        // cellNormal 等池位挂到详情容器，返回帧它们 setParent 回选关容器时插到锁之后 ⇒ 不透明
        // 格底盖住锁。above 池位每帧按命令序（= 借位序）钉死兄弟位，⛔ 不依赖 setParent 追加历史。
        // below 腿与 backBlit（已由 BackTiles/BackCorners 固定分层）跳过重钉。
        if (!below && !backBlit && sp.node.parent === parent) {
            const sib = this._used - 1;
            // `[WXG-T-951 修订]` **池位钉位档案**：只在「该槽位上次钉的父节点 / 目标序」变了才调
            // `setSiblingIndex`。真机 `__BLITSTAT` 实测：详情页 921 条 blit 里 **908 条每帧都在重钉**
            // ⇒ 每帧 ~80 万次数组搬移 = 「位」段 65ms；对局页同命令流只有 25 条（盘面 896 条走
            // below 腿，压根不进本分支）⇒ 2ms。
            // 稳态下父节点与目标序都不变 ⇒ 零调用。原注的「未变槽位被别人的钉位挤动 ⇒ 不补钉」
            // 代价已由上面的 `_pinSweep` 封口（扰动后下一帧全量重钉），T-1048 那类残留错序不再重现。
            if (this._pinSweep
                || this._poolPinParent[slot] !== parent || this._poolPinOrd[slot] !== sib) {
                sp.node.setSiblingIndex(sib);
                this._poolPinParent[slot] = parent;
                this._poolPinOrd[slot] = sib;
                // 全量重钉帧自身的扰动不续旗（否则「每帧都有新扰动」⇒ 永远回到逐帧 908 钉）；
                // 该帧已按发射序全部重钉 ⇒ 结果就是正确序，无需再补。
                if (!this._pinSweep) this._pinPerturbed = true;
                _setterHits.setSibling += 1;
            }
        }
        // border 全 0 的帧 SLICED ≡ SIMPLE ⇒ 按命令语义赋值；`[WXG-T-1257]` 补**等值短路**
        // （引擎 `Sprite.type` setter 每次必 markDirty，spec §1 根因③：稳态帧零写入）。
        const wantType = ns !== undefined ? Sprite.Type.SLICED : Sprite.Type.SIMPLE;
        if (sp.type !== wantType) {
            sp.type = wantType;
            _setterHits.setType += 1;
        }
        // Boss 原图四周是透明边。默认 trim 会把花拉满内容框；关掉才按原图留白居中。
        if (sp.type === Sprite.Type.SIMPLE) {
            const trim = !NO_TRIM_TEXTURE_IDS.has(cmd.textureId);
            if (sp.trim !== trim) { sp.trim = trim; _setterHits.setTrim += 1; }
        }
        // Cocos 把 inset（源纹 px）直接当内容 px 摆顶点。目标比源纹矮时圆角被压扁。
        // 内容放大到源纹空间再整体缩回，端帽跟高度同比，只拉中间。池位复用 ⇒ 非九宫格必须回到 1。
        let drawW = cmd.w;
        let drawH = cmd.h;
        let fit = 1;
        if (ns !== undefined) {
            const sw = frame.rect.width;
            const sh = frame.rect.height;
            const vs = sw > 0 && sh > 0 ? Math.min(cmd.w / sw, cmd.h / sh) : 1;
            if (vs > 0 && vs < 1) {
                fit = vs;
                drawW = cmd.w / vs;
                drawH = cmd.h / vs;
            }
        }
        if (this._poolSizeW[slot] !== drawW || this._poolSizeH[slot] !== drawH) {
            uiT.setContentSize(drawW, drawH);
            _setterHits.setContentSize += 1;
            this._poolSizeW[slot] = drawW;
            this._poolSizeH[slot] = drawH;
        }
        if (sp.node.scale.x !== fit) { sp.node.setScale(fit, fit, 1); _setterHits.setScale += 1; }
        const rawRot = cmd.fx !== undefined ? cmd.fx['rotDeg'] : undefined;
        const wantAngle = typeof rawRot === 'number' && Number.isFinite(rawRot) ? rawRot : 0;
        if (sp.node.angle !== wantAngle) sp.node.angle = wantAngle;
        if (sp.spriteFrame !== frame) { sp.spriteFrame = frame; _setterHits.setSpriteFrame += 1; }
        // blit 的 x/y 是左下角（设计系），Sprite 锚点是中心 ⇒ 补半宽高。
        // `[WXG-T-1112]` 引擎 `setPosition` **无等值短路**（3.8.8 实核：每次必走
        // `invalidateChildren(POSITION)`）⇒ 本地加比较，静止池位（托盘珠）零开销。
        const px = x + cmd.w / 2;
        const py = y + cmd.h / 2;
        const lp = sp.node.position;
        // `[WXG-T-951 修订 · 诊断]` 同上：计数行与守卫行解耦（静态门锁字面形态）。
        if (lp.x !== px || lp.y !== py || lp.z !== 0) _setterHits.setPosition += 1;
        if (lp.x !== px || lp.y !== py || lp.z !== 0) sp.node.setPosition(px, py, 0);
        const opacity = uiO;
        // `[WXG-T-1172]` Focus Dim 真机腿：带 `dim` ⇒ 斜坡走 `Sprite.color` 乘暗（RGB×(1−dim)、
        // A=255），`UIOpacity` 钉 255 ⇒ 形状不透格底；⛔ 系数不得写进 `UIOpacity`。
        // 读不到 `dim` ⇒ 颜色回白（池位跨帧复用不串味），透明度仍按今日 `cmd.alpha`（菜单等非珠 blit）。
        const dim = tintFxDimRead(cmd.fx);
        const mulHex = base === undefined && dim === undefined ? mulTintFxRead(cmd.fx) : undefined;
        const mulRgb = mulHex !== undefined ? parseTintColor(mulHex) : undefined;
        if (mulRgb !== undefined) {
            const rgbKey = (mulRgb.r << 16) | (mulRgb.g << 8) | mulRgb.b;
            if (this._poolMulTint[slot] !== rgbKey) {
                this._poolMulTint[slot] = rgbKey;
                this._poolTint[slot] = -1;
                const col = this._poolColor[slot]!;
                col.set(mulRgb.r, mulRgb.g, mulRgb.b, 255);
                sp.color = col;
                _setterHits.setColor += 1;
            }
        } else {
            this._poolMulTint[slot] = 0xFFFFFF;
            const want = dim !== undefined ? Math.max(0, Math.round((1 - dim) * 255)) : 255;
            if (this._poolTint[slot] !== want) {
                this._poolTint[slot] = want;
                const col = this._poolColor[slot]!;
                col.set(want, want, want, 255);
                sp.color = col;
                _setterHits.setColor += 1;
            }
        }
        if (opacity) {
            const wantO = dim !== undefined
                ? 255
                : cmd.alpha === undefined || cmd.alpha === 1 ? 255 : Math.round(cmd.alpha * 255);
            if (opacity.opacity !== wantO) { opacity.opacity = wantO; _setterHits.setOpacity += 1; }
        }
        if (_blitDbg) _blitDbgRecs.push({
            tex: cmd.textureId,
            kind: /tile/.test(cmd.textureId) ? 'tile' : /bead/.test(cmd.textureId) ? 'bead' : 'other',
            x: x + cmd.w / 2,
            y: y + cmd.h / 2,
            w: cmd.w,
            h: cmd.h,
            pnode: sp.node.parent,
            pname: sp.node.parent?.name ?? '?',
            sib: sp.node.parent?.children.indexOf(sp.node) ?? -1,
            active: sp.node.active,
        });
    }

    /**
     * 丢命令必须嚷（K-108：静默回退在屏幕上只表现为「那块没了」）。
     * 每种原因一次；⛔ 不逐帧刷。
     */
    private readonly _bailed = new Set<string>();
    private _bail(why: string, cmd: BlitCommand): void {
        if (_blitDbg) {
            _blitDbgBails.push(`${cmd.textureId}:${why}`);
            const key = `${cmd.textureId} ${why}`;
            _blitDbgBailWhy.set(key, (_blitDbgBailWhy.get(key) ?? 0) + 1);
            _blitDbgBailTotal += 1;
        }
        if (this._bailed.has(why)) return;
        this._bailed.add(why);
        console.warn(`[BeadsBlitCarrier] 丢弃 blit \`${cmd.textureId}\`：${why}`);
    }

    /** 图集格（含首见合成）。⛔ 不在热路径 `new`：命中缓存时零分配。 */
    /** `[WXG-T-1143]` 登记一条动态纹理（好友榜 `sharedCanvas`）。重复登记幂等。 */
    registerDynamicTexture(textureId: string, source: () => unknown | null): void {
        if (this._dynamic.has(textureId)) return;
        this._dynamic.set(textureId, {
            tex: new Texture2D(),
            frame: new SpriteFrame(),
            source,
            startedAt: 0,
            uploaded: -1,
            lastSeenAt: 0,
        });
    }

    /** 按 0/300/800/1500/2500ms 重贴；连续 500ms 无 blit ⇒ 视为面板关闭并重置。 */
    private _dynamicFrame(entry: DynamicTextureEntry): SpriteFrame | undefined {
        const now = Date.now();
        if (entry.lastSeenAt !== 0 && now - entry.lastSeenAt > 500) {
            entry.startedAt = 0;
            entry.uploaded = -1;
        }
        entry.lastSeenAt = now;
        if (entry.startedAt === 0) entry.startedAt = now;
        const elapsed = now - entry.startedAt;
        while (
            entry.uploaded + 1 < DYNAMIC_UPLOAD_MS.length &&
            elapsed >= DYNAMIC_UPLOAD_MS[entry.uploaded + 1]!
        ) {
            const canvas = entry.source();
            if (!canvas) break;
            const w = Math.max(1, Math.round(Number((canvas as { width?: number }).width) || 1));
            const h = Math.max(1, Math.round(Number((canvas as { height?: number }).height) || 1));
            entry.tex.reset({ width: w, height: h });
            entry.tex.uploadData(canvas as never);
            entry.frame.texture = entry.tex;
            entry.uploaded += 1;
        }
        return entry.uploaded >= 0 ? entry.frame : undefined;
    }

    /**
     * `[WXG-T-1257 · 方案 A]` 棋盘世界腿（`accept()` 分流进入；与常规 `_pool` 完全独立）。
     *
     * 流程：`mapWorldBlitToLocal` 逆变换（复用 `_worldRect` scratch，零分配）→
     * `quantizeWorldSlotKey` 格位键 → `_worldPool.acquireSlot` 稳态槽位 → 池位 Sprite
     * 挂 `tileBlit ? _tileNode() : _atlasNode()`（**⛔ 零 `setSiblingIndex`**，K-230：
     * 层序由节点树一次钉死）→ 尺寸/位置按 `WORLD_COORD_EPS` 容差短路（吸收逆变换
     * ULP 抖动 ⇒ 缩放/平移期静止格 setter 写入归零）→ `spriteFrame` / `trim` /
     * Focus Dim 乘暗 / opacity 同原 accept 口径等值短路。
     *
     * ⚠ 声明位置刻意放在 `registerDynamicTexture` 之后：`blit-carrier-reuse.test.ts`
     * 的 Focus Dim 静态门按「`accept(...)` 起点 → `registerDynamicTexture(...)` 起点」
     * 切片 accept 方法体，本方法若插进该区间会混入切片（spec tasks §3.1-4 兼容注）。
     */
    private _acceptWorld(cmd: BlitCommand, frame: SpriteFrame, tileBlit: boolean): void {
        // 逆变换（框架 `setWorldTransform` 已降级非法 backPan ⇒ 此处守卫理论不可达，
        // 保零 NaN 写入；失败即静默丢一条 —— 与 `_bail` 同级的安全丢弃）。
        if (!mapWorldBlitToLocal(
            cmd.x, cmd.y, cmd.w, cmd.h,
            this._worldPanX, this._worldPanY, this._worldScale,
            tileBlit, this._worldRect,
        )) return;
        const slot = this._worldPool.acquireSlot(quantizeWorldSlotKey(this._worldRect.x, this._worldRect.y, tileBlit));
        let sp = this._worldNodes[slot];
        if (!sp) {
            // 世界池位懒建（同 `_borrow` 建档形态；初始挂图集节点，复用按需改父）。
            const node = new Node(`W${this._worldNodes.length}`);
            this._atlasNode().addChild(node);
            this._worldUiT.push(node.addComponent(UITransform));
            this._worldUiO.push(node.addComponent(UIOpacity));
            this._worldSizeW.push(0);
            this._worldSizeH.push(0);
            this._worldColor.push(new Color(255, 255, 255, 255));
            this._worldTint.push(255);
            sp = node.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.type = Sprite.Type.SIMPLE;
            this._worldNodes.push(sp);
        }
        if (!sp.node.active) sp.node.active = true;
        const uiT = this._worldUiT[slot]!;
        const uiO = this._worldUiO[slot]!;
        // 父节点：tile 底层 / 珠图集（层序由节点树固定，⛔ 不钉兄弟位）。
        const wantParent = tileBlit ? this._tileNode() : this._atlasNode();
        if (sp.node.parent !== wantParent) {
            sp.node.setParent(wantParent);
            // `[T-Fix-03 · P2 收口]` 改父计数补齐（与 accept 同口径；`__BLITSTAT` 探针读数）。
            _setterHits.setParent += 1;
        }
        // 尺寸（局部 1×）：tile 吸附 `33` 恒等、珠 `30`；EPS 容差 ⇒ 缩放期 ULP 抖动零写入。
        if (
            Math.abs(this._worldSizeW[slot]! - this._worldRect.w) > WORLD_COORD_EPS
            || Math.abs(this._worldSizeH[slot]! - this._worldRect.h) > WORLD_COORD_EPS
        ) {
            uiT.setContentSize(this._worldRect.w, this._worldRect.h);
            _setterHits.setContentSize += 1;
            this._worldSizeW[slot] = this._worldRect.w;
            this._worldSizeH[slot] = this._worldRect.h;
        }
        // 节点恒 1×（缩放由 BlitLayer 承担；跨腿复用后回位）。
        if (sp.node.scale.x !== 1) {
            sp.node.setScale(1, 1, 1);
            _setterHits.setScale += 1;
        }
        if (sp.spriteFrame !== frame) {
            sp.spriteFrame = frame;
            _setterHits.setSpriteFrame += 1;
        }
        // 世界腿恒 SIMPLE（tint 图集格，ns 恒 undefined）；等值短路同 accept。
        if (sp.type !== Sprite.Type.SIMPLE) {
            sp.type = Sprite.Type.SIMPLE;
            _setterHits.setType += 1;
        }
        const trim = !NO_TRIM_TEXTURE_IDS.has(cmd.textureId);
        if (sp.trim !== trim) {
            sp.trim = trim;
            _setterHits.setTrim += 1;
        }
        // 位置 = 局部**中心**（blit x/y 是左下角 ⇒ 逆变换结果已是中心，`mapWorldBlitToLocal`）。
        const lp = sp.node.position;
        if (
            Math.abs(lp.x - this._worldRect.x) > WORLD_COORD_EPS
            || Math.abs(lp.y - this._worldRect.y) > WORLD_COORD_EPS
            || lp.z !== 0
        ) {
            sp.node.setPosition(this._worldRect.x, this._worldRect.y, 0);
            _setterHits.setPosition += 1;
        }
        // Focus Dim 乘暗腿（与 accept 同口径：RGB×(1−dim)、A=255，`UIOpacity` 钉 255）。
        const dim = tintFxDimRead(cmd.fx);
        const want = dim !== undefined ? Math.max(0, Math.round((1 - dim) * 255)) : 255;
        if (this._worldTint[slot] !== want) {
            this._worldTint[slot] = want;
            const col = this._worldColor[slot]!;
            col.set(want, want, want, 255);
            sp.color = col;
            _setterHits.setColor += 1;
        }
        if (uiO) {
            const wantO = dim !== undefined
                ? 255
                : cmd.alpha === undefined || cmd.alpha === 1 ? 255 : Math.round(cmd.alpha * 255);
            if (uiO.opacity !== wantO) {
                uiO.opacity = wantO;
                _setterHits.setOpacity += 1;
            }
        }
        // `[T-Fix-03 · P2 收口]` blitdbg 采样补齐（与 accept 同构；开关开时才留 ⇒ 生产零分配）。
        // x/y/w/h = **局部系**（节点实位；`pnode` 区分 `BlitTiles` / `BlitAtlas`，与 accept 的
        // 世界系记录分域，诊断「缩放期槽位/层序漂移」时按 pname 归域读取）。
        if (_blitDbg) _blitDbgRecs.push({
            tex: cmd.textureId,
            kind: /tile/.test(cmd.textureId) ? 'tile' : /bead/.test(cmd.textureId) ? 'bead' : 'other',
            x: this._worldRect.x,
            y: this._worldRect.y,
            w: this._worldRect.w,
            h: this._worldRect.h,
            pnode: sp.node.parent,
            pname: sp.node.parent?.name ?? '?',
            sib: sp.node.parent?.children.indexOf(sp.node) ?? -1,
            active: sp.node.active,
        });
    }

    private _cell(maskId: string, base: string): SpriteFrame | undefined {
        let byBase = this._cells.get(maskId);
        const hit = byBase?.get(base);
        if (hit) return hit;
        if (this._cellCount >= ATLAS_COLS * ATLAS_ROWS) {
            if (!this._overflowWarned) {
                console.warn(`[BeadsBlitCarrier] 图集 ${ATLAS_COLS * ATLAS_ROWS} 格用尽 ⇒ 下帧起清空重烘（自愈）`);
                this._overflowWarned = true;
            }
            // `[WXG-T-1204]` 自愈旗标：不再永久拒绝新键，改由下一帧 `beginFrame()` 清空
            // `_cells` 从头重烘（当帧本 blit 仍丢一帧，之后恢复）。
            this._overflowPending = true;
            return undefined;
        }
        const cache = this._tintCache;
        if (!cache || !this._ensureAtlas()) return undefined;
        const tex = this._atlasTex!;
        const ctx = this._atlasCtx!;
        const sprite = cache.get(maskId, base) as TintCanvasLike | undefined;
        if (!sprite) return undefined;
        const idx = this._cellCount;
        const dx = (idx % ATLAS_COLS) * MASK_CANONICAL_SIZE;
        const dy = Math.floor(idx / ATLAS_COLS) * MASK_CANONICAL_SIZE;
        // `[WXG-T-1316]` 复用格先清像素：自愈清键后格号从头复用，mask 的真透区（珠孔 / 槽心 /
        // 圆角）在 source-over 下会透出上一轮旧 sprite ⇒ 豆子读作不透明、底槽整片串色。
        ctx.clearRect(dx, dy, MASK_CANONICAL_SIZE, MASK_CANONICAL_SIZE);
        ctx.drawImage(sprite, dx, dy, MASK_CANONICAL_SIZE, MASK_CANONICAL_SIZE);
        // 上传推迟到 `endFrame()`（同 tick、引擎渲染前）合批一次，见 `_atlasDirty` 注。
        this._atlasDirty = true;
        const sf = new SpriteFrame();
        // `[WXG-T-1446]` 图集格零间距排布 ⇒ 双线性采样 2× 放大时会渗入邻格异色像素（接缝彩线）。
        // 四边各内缩 1px 采样（tile 外圈本身铺满均匀边缘色，零可视损失），彻底根除图集渗色。
        sf.reset({
            texture: tex,
            originalSize: new Size(MASK_CANONICAL_SIZE - 2, MASK_CANONICAL_SIZE - 2),
            rect: new Rect(dx + 1, dy + 1, MASK_CANONICAL_SIZE - 2, MASK_CANONICAL_SIZE - 2),
        });
        sf.packable = false;
        if (byBase === undefined) {
            byBase = new Map<string, SpriteFrame>();
            this._cells.set(maskId, byBase);
        }
        byBase.set(base, sf);
        this._cellCount++;
        return sf;
    }

    /**
     * `[WXG-T-566]` 灰度变体：首见即烘（`out = c·(1−g) + luma·g`，alpha 原样），缓存到
     * `_grayBitmaps`。⛔ 不进每帧路径；缺纹理 / 离屏不可用 ⇒ `undefined`（调用方 `_bail` 嚷一次）。
     *
     * 键含强度：`gray` 是框架保留的通用档位（本游戏菜单已改走 `frost`），缓存大小 = 纹理数 × 档数。
     */
    private _grayFrame(textureId: string, g: number): SpriteFrame | undefined {
        const key = `${textureId}|${g}`;
        const hit = this._grayBitmaps.get(key);
        if (hit) return hit;
        const frame = this._bakeGrayFrame(textureId, () => g);
        if (frame !== undefined) this._grayBitmaps.set(key, frame);
        return frame;
    }

    /**
     * `[WXG-T-566]` 竖向揭彩变体：底部 `progress` 比例原色、顶部灰度、交界按 `soft` 线性过渡。
     * 与 canvas2d 适配层 `bakeGrayWipe` **同一行序与同一式**（像素数组自顶向下）。
     * 换档复用同一 `Texture2D`（重新 `uploadData`）⇒ 每纹理只占一份显存。
     */
    private _wipeFrame(textureId: string, progress: number, soft: number): SpriteFrame | undefined {
        const p = progress < 0 ? 0 : progress > 1 ? 1 : progress;
        const s = soft < 0 ? 0 : soft > 1 ? 1 : soft;
        const hit = this._wipeFrames.get(textureId);
        if (hit !== undefined && hit.p === p && hit.s === s) return hit.frame;
        const frame = this._bakeGrayFrame(textureId, (y, h) => {
            const boundary = h * (1 - p);
            const band = s > 0 ? Math.max(1, (s * h) / 2) : 0;
            if (band <= 0) return y >= boundary ? 0 : 1;
            const t = y < boundary - band ? 0 : y > boundary + band ? 1 : (y - (boundary - band)) / (2 * band);
            return 1 - t;
        }, hit?.frame);
        if (frame !== undefined) {
            if (hit !== undefined) {
                hit.p = p;
                hit.s = s;
            } else {
                this._wipeFrames.set(textureId, { frame, p, s });
            }
        }
        return frame;
    }

    /**
     * `[WXG-T-567]` 磨砂玻璃变体：`frostPixels`（1/4 下采样 + 盒式模糊 + 灰度）→ 1/4 尺寸纹理。
     * 与 canvas2d 适配层 `bakeFrost` **共用同一纯函数** ⇒ 两条宿主腿像素级同源。
     * 半径 + 灰度强度组成缓存键（gray=1 默认全灰；gray<1 保留部分原色供叠加管线）。
     * 节点仍按命令 `w/h` 放大贴，双线性插值补足柔和。
     */
    private _frostFrame(textureId: string, radius: number, gray: number): SpriteFrame | undefined {
        const r = radius < 0 ? 0 : radius > 32 ? 32 : radius;
        const g = gray < 0 ? 0 : gray > 1 ? 1 : gray;
        const key = `${textureId}|frost:${r},gray:${g}`;
        const hit = this._frostFrames.get(key);
        if (hit !== undefined && hit.radius === r && hit.gray === g) return hit.frame;
        const baseFrame = this._bitmaps.get(textureId);
        if (baseFrame === undefined) return undefined;
        const tex = baseFrame.texture;
        const w = tex.width;
        const h = tex.height;
        const image = this._bitmapImages.get(textureId)
            ?? (((tex as unknown as AnyObj).image as AnyObj | null)?.data as object | undefined);
        if (!image || w === 0 || h === 0) return undefined;
        const read = this._createOffscreen(w, h);
        const readCtx = read ? read.getContext('2d') : null;
        if (!read || !readCtx) return undefined;
        readCtx.drawImage(image, 0, 0, w, h);
        const baked = frostPixels(readCtx.getImageData(0, 0, w, h).data, w, h, r, g);
        const canvas = this._createOffscreen(baked.width, baked.height);
        const ctx = canvas ? canvas.getContext('2d') : null;
        if (!canvas || !ctx) return undefined;
        const pixels = ctx.getImageData(0, 0, baked.width, baked.height);
        pixels.data.set(baked.data);
        ctx.putImageData(pixels as object, 0, 0);
        const outTex = new Texture2D();
        outTex.reset({ width: baked.width, height: baked.height });
        outTex.uploadData(canvas as never);
        const sf = new SpriteFrame();
        sf.reset({
            texture: outTex,
            originalSize: new Size(baked.width, baked.height),
            rect: new Rect(0, 0, baked.width, baked.height),
        });
        sf.packable = false;
        this._frostFrames.set(key, { frame: sf, radius: r, gray: g });
        return sf;
    }

    /**
     * `_grayFrame` / `_wipeFrame` 的共用烘体：`grayAt(y, h)` 返回该行灰度强度（0–1）。
     * 缓存未命中才进来 ⇒ 闭包 / 离屏分配都不在每帧路径。
     * `reuse` 非空 ⇒ 复用它已有的 `Texture2D`（同尺寸）重新上传，只换像素不换显存。
     */
    private _bakeGrayFrame(
        textureId: string,
        grayAt: (y: number, h: number) => number,
        reuse?: SpriteFrame,
    ): SpriteFrame | undefined {
        const baseFrame = this._bitmaps.get(textureId);
        if (baseFrame === undefined) return undefined;
        const tex = baseFrame.texture;
        const w = tex.width;
        const h = tex.height;
        const image = this._bitmapImages.get(textureId)
            ?? (((tex as unknown as AnyObj).image as AnyObj | null)?.data as object | undefined);
        if (!image || w === 0 || h === 0) return undefined;
        const canvas = this._createOffscreen(w, h);
        const ctx = canvas ? canvas.getContext('2d') : null;
        if (!canvas || !ctx) return undefined;
        ctx.drawImage(image, 0, 0, w, h);
        const pixels = ctx.getImageData(0, 0, w, h);
        const px = pixels.data;
        for (let y = 0; y < h; y++) {
            const raw = grayAt(y, h);
            const g = raw < 0 ? 0 : raw > 1 ? 1 : raw;
            const keep = 1 - g;
            for (let i = y * w * 4; i < (y + 1) * w * 4; i += 4) {
                const r = px[i]!;
                const gg = px[i + 1]!;
                const b = px[i + 2]!;
                const luma = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
                px[i] = r * keep + luma * g;
                px[i + 1] = gg * keep + luma * g;
                px[i + 2] = b * keep + luma * g;
            }
        }
        // 真实宿主只收 `ImageData` 实例；`getImageData` 的返回值就是实例（⛔ 不重造）。
        ctx.putImageData(pixels as object, 0, 0);
        if (reuse !== undefined) {
            // `SpriteFrame.texture` 的类型面是基类 `TextureBase`（无 `uploadData`）；运行时实例是
            // `Texture2D`（本文件创建），且 `carrier-bench` 已验证重复 upload 同尺寸可行。
            (reuse.texture as unknown as { uploadData(src: never): void }).uploadData(canvas as never);
            return reuse;
        }
        const outTex = new Texture2D();
        outTex.reset({ width: w, height: h });
        outTex.uploadData(canvas as never);
        const sf = new SpriteFrame();
        sf.reset({ texture: outTex, originalSize: new Size(w, h), rect: new Rect(0, 0, w, h) });
        sf.packable = false;
        return sf;
    }

    /** 已配过 border 的 `textureId`（一纹理一值 ⇒ 只写一次；键 = 裸串，热路径命中零分配）。 */
    private readonly _sliced = new Set<string>();
    /**
     * `[WXG-T-280]` 九宫格端帽 → SpriteFrame inset（源纹 px）。
     * Cocos 3.8 没有 `border.left`；端帽是 `insetLeft/Right/Top/Bottom`，写入会重算 sliced UV。
     */
    private _ensureSliceBorder(textureId: string, frame: SpriteFrame, capX: number, capY: number): void {
        if (this._sliced.has(textureId)) return;
        this._sliced.add(textureId);
        frame.insetLeft = frame.insetRight = capX;
        frame.insetTop = frame.insetBottom = capY;
    }

    /** 借一个池位（不够就长；上限 = 同屏珠数，实测 ~280 见 §5.2 伴随义务 (iii)）。 */
    private _borrow(): Sprite {
        let sp = this._pool[this._used];
        if (!sp) {
            const node = new Node(`B${this._pool.length}`);
            this._atlasNode().addChild(node);
            this._poolUiT.push(node.addComponent(UITransform));
            // `[WXG-T-280]` α 腿常驻组件（菜单位图会发 alpha；珠层恒 255 零成本）。
            this._poolUiO.push(node.addComponent(UIOpacity));
            this._poolSizeW.push(0);
            this._poolSizeH.push(0);
            // `[WXG-T-1172]` 乘暗腿池位档案：一枚 `Color` 终身复用（等值不写 ⇒ 静帧零分配零上传）。
            this._poolColor.push(new Color(255, 255, 255, 255));
            this._poolTint.push(255);
            this._poolMulTint.push(0xFFFFFF);
            this._poolPinParent.push(null);
            this._poolPinOrd.push(-1);
            sp = node.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.type = Sprite.Type.SIMPLE;
            this._pool.push(sp);
        }
        this._used++;
        const node = sp.node;
        if (!node.active) node.active = true;
        return sp;
    }

    /** 图集容器节点（懒建；挂在 BlitLayer 下 ⇒ 继承 WXG-T-132 的整屏节点缩放且层序正确）。 */
    private _atlasNode(): Node {
        // `[WXG-T-1112]` 缓存命中 ⇒ 不再每条 blit 一次 `getChildByName` 线性扫。
        if (this._atlasNodeRef && this._atlasNodeRef.isValid) return this._atlasNodeRef;
        const name = 'BlitAtlas';
        const existing = this._layer.getChildByName(name);
        if (existing) {
            this._atlasNodeRef = existing;
            return existing;
        }
        const node = new Node(name);
        // [WXG-T-256 / S5′-3] 旧批的 `ponytail:` 注在此兑现：父节点不再是 GameRoot 末尾，
        // 而是专用 BlitLayer ⇒ `addChild` 天然落在底图与矢量 UI 之间（面板/遮罩能压住珠）。
        this._layer.addChild(node);
        node.addComponent(UITransform);
        this._atlasNodeRef = node;
        return node;
    }

    /**
     * `[WXG-T-1122]` 整格底 tile 专用底层节点（建一次 ⇒ 热路径零兄弟重排）。
     * 挂在 BlitLayer 首位 ⇒ 恒在 `BlitAtlas`（珠 / 坑 mask）之下，也在所有矢量之上。
     */
    private _tileNode(): Node {
        if (this._tileNodeRef && this._tileNodeRef.isValid) return this._tileNodeRef;
        const name = 'BlitTiles';
        const existing = this._layer.getChildByName(name);
        if (existing) {
            this._tileNodeRef = existing;
            return existing;
        }
        const node = new Node(name);
        node.addComponent(UITransform);
        this._layer.addChild(node);
        node.setSiblingIndex(0);
        this._tileNodeRef = node;
        return node;
    }

    /**
     * `[WXG-T-1465]` 台面垫第 1 层（无缝通铺底纹）固定底层容器，恒钉在 `_backLayer` 首位。
     * 与 `_backCornerNode()` 分父后，热路径无需对 68~90 个背景精灵做 `setSiblingIndex` 重排。
     */
    private _backTileNode(): Node {
        if (this._backTileNodeRef && this._backTileNodeRef.isValid) return this._backTileNodeRef;
        const layer = this._backLayer ?? this._layer;
        const name = 'BackTiles';
        const existing = layer.getChildByName(name);
        if (existing) {
            this._backTileNodeRef = existing;
            return existing;
        }
        const node = new Node(name);
        node.addComponent(UITransform);
        layer.addChild(node);
        node.setSiblingIndex(0);
        this._backTileNodeRef = node;
        return node;
    }

    /**
     * `[WXG-T-1465]` 台面垫第 2 层（对角水彩角贴）固定容器，恒排在 `BackTiles` 之后。
     */
    private _backCornerNode(): Node {
        if (this._backCornerNodeRef && this._backCornerNodeRef.isValid) return this._backCornerNodeRef;
        const layer = this._backLayer ?? this._layer;
        const name = 'BackCorners';
        const existing = layer.getChildByName(name);
        if (existing) {
            this._backTileNode();
            existing.setSiblingIndex(1);
            this._backCornerNodeRef = existing;
            return existing;
        }
        // 确保 BackTiles 先建立且占据 index 0
        this._backTileNode();
        const node = new Node(name);
        node.addComponent(UITransform);
        layer.addChild(node);
        node.setSiblingIndex(1);
        this._backCornerNodeRef = node;
        return node;
    }

    /** `[WXG-T-1472]` 供 `BackAmbientController` 读取已装载的 SpriteFrame（未就绪返回 undefined）。 */
    getSpriteFrame(textureId: string): SpriteFrame | undefined {
        return this._bitmaps.get(textureId);
    }

    /** `[WXG-T-1472]` 供 `BackAmbientController` 挂载到 `BackBlitLayer` 下固定节点。 */
    getBackLayerNode(): Node | null {
        if (!this._backLayer) return null;
        this._backTileNode();
        this._backCornerNode();
        return this._backLayer;
    }

    /**
     * 图集画布 + 纹理（与节点无关）。
     *
     * ⚠ **必须先于首格可用**：旧写法把建纹理放在 `_atlasNode()` 里，而 `_atlasNode()`
     * 只被 `_borrow()` 调、`_borrow()` 又只在 `_cell()` 出格之后才走 ⇒ 首格永远拿不到
     * ctx ⇒ 一条 blit 也落不了地（产物实测：盘面整块空白 + warn-once 只响一次）。
     */
    private _ensureAtlas(): boolean {
        if (this._atlasTex && this._atlasCtx) return true;
        const w = ATLAS_COLS * MASK_CANONICAL_SIZE;
        const h = ATLAS_ROWS * MASK_CANONICAL_SIZE;
        const canvas = this._createOffscreen(w, h) as TintCanvasLike | null;
        const ctx = canvas ? (canvas.getContext('2d') as AtlasContext2DLike | null) : null;
        if (!canvas || !ctx) return false;
        const tex = new Texture2D();
        tex.reset({ width: w, height: h });
        tex.uploadData(canvas as never);
        this._atlasCanvas = canvas;
        this._atlasCtx = ctx;
        this._atlasTex = tex;
        return true;
    }
}

/**
 * mask / 首屏菜单位图所在的**主包 Bundle**（`[WXG-T-1272]`：`assets/mainres` 目录，编辑器配
 * 「配置为 Bundle」签发目录 `.meta`；首屏件不再等 `textures` 分包下载）。
 * ⛔ 不得用内置名 `main` / `internal` / `resources` / `start-scene`；编辑器里改了 Bundle 名称就改这一处。
 */
const MASK_BUNDLE = 'mainres';
/** `[WXG-T-1272]` 二级弹窗 / HUD / 结算位图所在的**微信分包 Bundle**（产物侧装配挪进 `subpackages/`）。 */
const SUB_BUNDLE = 'textures';

type MaskBundle = AssetManager.Bundle;

/**
 * bundle 只取一次；取不到（= 编辑器动作尚未落地）也记住这个结论，⛔ 不逐张重试。
 *
 * ⚠ 记的是**那个 Promise**，不是「试过」标志位：warmup 对四张 `Promise.all` 并发调本函数，
 * 旧写法（`_maskBundleTried` + 结果槽）让后三个调用方当场拿到 `null` ⇒ 它们走全局 uuid 腿，
 * 而对不在 main 里的 `holeless` 两张＝解不出的资产（产物实测 `masks=2/4 carrier=off`）。
 */
let _maskBundlePromise: Promise<MaskBundle | null> | null = null;

const _extraBundlePromises = new Map<string, Promise<MaskBundle | null>>();

/** 菜单位图按条目 `bundle` 键分流（首屏 = `mainres`，缺省 = `textures` 分包）；大关关卡原图走各自的包（现无）。 */
function ensureNamedBundle(name: string): Promise<MaskBundle | null> {
    if (name === MASK_BUNDLE) return ensureMaskBundle();
    const hit = _extraBundlePromises.get(name);
    if (hit) return hit;
    const pending = new Promise<MaskBundle | null>((resolve) => {
        assetManager.loadBundle(name, (err: Error | null, bundle: MaskBundle) => {
            if (err || !bundle) {
                console.warn(`[BeadsBlitCarrier] bundle \`${name}\` 不可用（未配成 Bundle？）⇒ 该包位图不登记：${String(err)}`);
                resolve(null);
                return;
            }
            console.log(`[BeadsBlitCarrier] 位图装载腿 = bundle \`${name}\``);
            resolve(bundle);
        });
    });
    _extraBundlePromises.set(name, pending);
    return pending;
}

function ensureMaskBundle(): Promise<MaskBundle | null> {
    if (_maskBundlePromise) return _maskBundlePromise;
    _maskBundlePromise = new Promise((resolve) => {
        assetManager.loadBundle(MASK_BUNDLE, (err: Error | null, bundle: MaskBundle) => {
            if (err || !bundle) {
                console.warn(`[BeadsBlitCarrier] bundle \`${MASK_BUNDLE}\` 不可用（未配成 Bundle？）⇒ 装载回落按 uuid：${String(err)}`);
                resolve(null);
                return;
            }
            console.log(`[BeadsBlitCarrier] mask 装载腿 = bundle \`${MASK_BUNDLE}\``);
            resolve(bundle);
        });
    });
    return _maskBundlePromise;
}

/**
 * mask 资产 → 可 `drawImage` 的对象（web = HTMLImageElement，经 `ImageAsset.data`）。两条装载腿：
 * 1. bundle 可用 ⇒ `assetManager.loadAny({ bundle, path })`（跨包按需加载的**文档形式**；配成 Bundle 后四张已离开 main bundle）；
 * 2. bundle 不可用 / 本 bundle 里解不出 ⇒ `assetManager.loadAny({ uuid })`（编辑器 Preview 走这条）。
 *
 * ⚠ **不要**改回 `bundle.load(path, ImageAsset, cb)`：3.8.8 的 `Bundle.load` 第三参是 **options**
 * ⇒ 回调被当配置（`this.onProgress is not a function`）；补成四参后在**构建产物**里能取到
 * `import/<uuid>.json` 但**永不回调**（web-mobile 实测，含被 redirect 回 main 的那两张）。
 * ⇒ bundle 句柄只用于「注册」这条 bundle，取资产一律经 `assetManager`。
 *
 * ⚠ 哪条生效会打日志，⛔ 不许静默（K-108：静默回退在屏幕上看不出来）。
 */
async function loadImageAsset(entry: { uuid?: string; path: string; bundle?: string }): Promise<object | undefined> {
    const bundleName = entry.bundle ?? MASK_BUNDLE;
    const bundle = await ensureNamedBundle(bundleName);
    const take = (asset: ImageAsset | null): object | undefined => {
        if (!asset) return undefined;
        const data = (asset as ImageAsset).data as unknown as object | undefined;
        return data ?? (asset as unknown as object);
    };
    if (bundle) {
        const viaBundle = await new Promise<ImageAsset | null>((resolve) =>
            assetManager.loadAny({ bundle: bundleName, path: entry.path },
                (err: Error | null, asset: ImageAsset) => resolve(err ? null : asset)),
        );
        const hit = take(viaBundle);
        if (hit) return hit;
        console.warn(`[BeadsBlitCarrier] bundle 里解不出 \`${entry.path}\` ⇒ 回落按 uuid 取`);
    }
    // `[WXG-T-1335 P3-C4]` 未签发 `.meta` 的匠艺 mask ⇒ 无 uuid 回退腿（不伪造），直接返回 undefined 矢量回退。
    if (!entry.uuid) return undefined;
    return new Promise((resolve) => {
        assetManager.loadAny({ uuid: entry.uuid }, {}, (err: Error | null, asset: ImageAsset | null) => {
            const hit = take(err ? null : asset);
            if (!hit) console.warn(`[BeadsBlitCarrier] mask 加载失败 ${entry.uuid} (${entry.path}): ${String(err)}`);
            else if (!bundle) console.log('[BeadsBlitCarrier] mask 装载腿 = 全局 uuid（未走 bundle）');
            resolve(hit);
        });
    });
}

/**
 * `[WXG-T-271 / ADR-0031 DEC=C′]` 静态位图 → 构建产物里的 `SpriteFrame`。
 * 真机上 `new Texture2D(); tex.image = imageAsset` 拿到的是导入 json 里的 0×0，
 * 帧矩形跟着变成 0，程序化回退又被「已装载」关掉，图就空了。
 * 改取 `${path}/spriteFrame`（导入时已经写好像素矩形）。尺寸仍是 0 则不登记，让该元素回程序化。
 */
async function loadBitmapSpriteFrame(path: string, bundleName: string = SUB_BUNDLE): Promise<SpriteFrame | undefined> {
    const bundle = await ensureNamedBundle(bundleName);
    if (!bundle) return undefined;
    let sf = await new Promise<SpriteFrame | null>((resolve) =>
        assetManager.loadAny({ bundle: bundleName, path: `${path}/spriteFrame` },
            (err: Error | null, a: SpriteFrame) => resolve(err ? null : a)),
    );
    if (!sf) {
        // 兼容编辑器按 `type: "texture"` 导入的新 PNG（仅有 @6c48a 无 @f9941 subMeta），不手改 .meta（L1）。
        const rawTex = await new Promise<Texture2D | null>((resolve) =>
            assetManager.loadAny({ bundle: bundleName, path: `${path}/texture` },
                (err: Error | null, a: Texture2D) => resolve(err ? null : a)),
        );
        if (rawTex && rawTex.width > 0 && rawTex.height > 0) {
            const wrapped = new SpriteFrame();
            wrapped.texture = rawTex;
            sf = wrapped;
        }
    }
    const tex = sf?.texture;
    if (!sf || !tex || tex.width === 0 || tex.height === 0) {
        console.warn(`[BeadsBlitCarrier] bundle \`${bundleName}\` 里解不出位图 \`${path}\`（未导入或尺寸为 0）`);
        return undefined;
    }
    // 小图导入时 packable=true，上屏后被收进空动态图集。关掉才画自己的纹理。
    sf.packable = false;
    // 导入帧裁过透明边。blit 按整图盒子拉伸，拉回整张纹理，和 harness 同一张图。
    sf.rect = new Rect(0, 0, tex.width, tex.height);
    sf.originalSize = new Size(tex.width, tex.height);
    return sf;
}

/**
 * 位图原图 → 可 `drawImage` 的对象（与 `loadImageAsset` 同腿）。
 * 真机 / 模拟器上 `SpriteFrame.texture.image` 可能拿不到像素（gray / wipe / frost 预烘会失败），
 * 故装载时另存一份 `ImageAsset.data`。
 */
async function loadBitmapImage(path: string, bundleName: string = SUB_BUNDLE): Promise<object | undefined> {
    const bundle = await ensureNamedBundle(bundleName);
    if (!bundle) return undefined;
    const asset = await new Promise<ImageAsset | null>((resolve) =>
        assetManager.loadAny({ bundle: bundleName, path },
            (err: Error | null, a: ImageAsset) => resolve(err ? null : a)),
    );
    const data = (asset as unknown as AnyObj | null)?.data as object | undefined;
    return data ?? (asset ?? undefined);
}

/** 引擎 `stencil-manager` 的 ENTER_LEVEL。不引用 `cc.Mask`：mask 模块关着，`addComponent(Mask)` 会把真机打崩。 */
const STENCIL_ENTER = 2;

function setStencil(g: Graphics, stage: number): void {
    (g as unknown as { stencilStage: number }).stencilStage = stage;
}

/**
 * 橱窗走马灯蒙版。模板矩形画在本节点，被裁的 sprite / 矢量是它的子节点。
 * 矩形每帧由 `clip` 命令重画；α=0 所以蒙版本身不显色。
 */
export function createShowcaseClip(parent: Node): { host: CocosClipHostLike; blitLayer: Node } {
    const node = new Node('ShowcaseClip');
    parent.addChild(node);
    const mask = node.addComponent(Graphics);
    const ink = new Color(255, 255, 255, 0);

    const blitLayer = new Node('ShowcaseClipBlit');
    node.addChild(blitLayer);
    const penNode = new Node('ShowcaseClipGraphics');
    node.addChild(penNode);
    const pen = penNode.addComponent(Graphics);

    return {
        blitLayer,
        host: {
            graphics: pen,
            beginFrame(): void {
                pen.clear();
                mask.clear();
                setStencil(mask, 0);
            },
            push(x: number, y: number, w: number, h: number): void {
                setStencil(mask, STENCIL_ENTER);
                mask.fillColor = ink;
                mask.rect(x, y, w, h);
                mask.fill();
            },
            pop(): void { /* 子树画完由引擎退出模板 */ },
        },
    };
}

/**
 * 注入点（`BeadsBootstrap.createBlitCarrier()` 调）。
 * @param layer `bindings.ts` 的 BlitLayer 节点（⛔ 不是 GameRoot，层序见 [WXG-T-256]）
 * @param uiLayer `bindings.ts` 的 BlitLayerUI 节点（`Graphics` 之上，静态位图腿专用，[WXG-T-271]）
 * @returns 载体；**任何**前置不满足 ⇒ `null`（= 不注入 = 今日行为）
 */
export function maybeCreateBeadsBlitCarrier(
    layer: Node,
    uiLayer: Node,
    clipLayer?: Node,
    hostEnv?: EngineHostEnv,
    openData?: OpenDataProvider | null,
    openDataTextureId?: string,
    backLayer?: Node | null,
): CocosBlitCarrierLike | null {
    const dbgQ = hostEnv?.getLaunchQuery().blitdbg;
    if (dbgQ === '1' || dbgQ === 'true') _blitDbg = true;
    else if (dbgQ === '0' || dbgQ === 'false') _blitDbg = false;
    if (!carrierSwitchOn(hostEnv)) return null;
    const carrier = new BeadsBlitCarrier(layer, uiLayer, clipLayer ?? null, hostEnv, backLayer ?? null);
    if (openData && openDataTextureId) {
        carrier.registerDynamicTexture(openDataTextureId, () => {
            const canvas = (openData as { sharedCanvas?: unknown }).sharedCanvas;
            return canvas ?? null;
        });
    }
    // 预热是异步的；就绪前 tint 运行时不打开 ⇒ 该窗口内游戏仍发矢量命令，载体一条也收不到。
    // [WXG-T-1005] 把 Promise 暴露给 Bootstrap launch，等它 resolve 再 start loop ——
    // 菜单第一帧的 setMenuBitmapResolver 已经注入 ⇒ 招牌/CTA/背景直接走位图。
    carrier.warmupPromise = carrier
        .warmup()
        .then((n) => {
            console.log(`[BeadsBlitCarrier] masks=${n}/${MASK_IDS.length} carrier=${n === MASK_IDS.length ? 'on' : 'off'}`);
            return n;
        })
        .catch((e) => {
            console.error('[BeadsBlitCarrier] 预热异常 ⇒ 保持矢量臂', String(e));
            return 0;
        });
    return carrier;
}
