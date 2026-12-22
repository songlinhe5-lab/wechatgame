/**
 * 珠体与槽的**几何尺子** + **层集回放器**（`assets-spec.md §1.1/§1.2` ·
 * `bead-visual-style-spec §7.11.1` · EP11-S3 转正）
 * ─────────────────────────────────────────────────────────────────────────
 * **S3 起的分工**（§12.9 步 3，本文件的核心改动）：
 *  · 本文件**不再硬编码任何珠体层集**。`drawFilledBead` = 算尺 →
 *    `DEFAULT_BEAD_STYLE.beadLayers(...)` → 逐层回放（真源在 `bead-styles/`）。
 *  · 旧十层（L0a 接触阴影 → L0b 投影 → L1 主体 → L2′ 侧壁 → L2×2 暗倒角 → L3×2 亮倒角
 *    → L3b rim → L1c 双枚孔 → L4′ 软高光）已**逐字封入** `bead-styles/legacy-ten.ts`：
 *    对照验收基准 + S7 真机回评前的回退阀；⛔ 不进 registry、不进玩家可选池。
 *  · 珠参数卡 `BEAD_CARD` **真源已上移 `config/tuning.ts`**（本行旧文为
 *    「住在本文件」，于 WXG-T-211-S3 核销）。动因 = 风格模块需要 `radius` / `holeRatio`，
 *    而它们原先住在 `bead-render.ts` ⇒ `registry.ts` 反向 import 本文件即成**循环依赖**；
 *    同时满足 §12.2 C4「系数只准住 tuning」（v1.57 `TRAY_BEAD_SIZE` 同族判例）。
 *    本文件只留**再导出**，旧 import 路径零消费者受损。
 *
 * Everything here is a **pure function of its arguments**: it reads
 * no game state and returns nothing (control-manifest L5) — which is what makes
 * the card testable by command inspection alone (`tests/bead-render.test.ts`).
 *
 * Geometry is expressed as **ratios of the bead edge**, derived from the 64px
 * reference frame §1.1 works in (r = `BEAD_CARD.radius`×BEAD, shadow dy = 3/64×BEAD, …). That
 * keeps one card implementation correct at every size the game uses:
 * `BEAD_CELL = PITCH − GAP = 30` on the board, `TRAY_BEAD_SIZE = TRAY_SLOT − 4 = 44` in the tray.
 * ⚠ **v1.57（WXG-T-207-A）渲染基尺 50/52 → 30/32**：比率制量（radius / 五档线宽 / 孔比 /
 *   接触阴影…）**一个都不用改**，绝对像素量只有 `minStroke`（不缩）与 `BEAD_DRAW_INSET`
 *   （v1.57 6→4；**zoom 上线后改按 `outer/BEAD_CELL` 等比缩放**，静息档仍 = 4px，见下）。
 *   ⚠ 盘面珠的底图 tile 全程比例制（`snap.gridPitch`）⇒ inset 若不随格径缩，珠/背景比例就会
 *   随 zoom 漂移（这是 WXG-T-169 真机反馈的失配来源）。
 * ⚠ 但「比率制 ⇒ 观感等比」是**推论不是实测**：`minStroke = 2` 这条绝对地板会吃掉小珠子上的
 *   比率差（30px 珠上 `bevelWidthLight 4/64 = 1.875`、`rimWidth 3/64 = 1.406` 均被钳成 2
 *   ⇒ 三档倒角同宽）⇒ 已登记 `[待林绘澄/真机]`，`assets-spec §1.10.3`。
 *   ⚠ 四棱转正后**盘上珠不再有 line 图元**（facet-4 = 1 rect + 4 polygon + 1 circle）
 *   ⇒ 上述地板效应对新基线只适用于 `drawEmptySocket` 的 S1/S3/S4 线与 `drawLockedBead` 斜线；
 *   十层侧的该登记随 `legacy-ten` 臂保留（对照通道内仍然真实）。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { BakeLru, BAKE_SCHEMA_VERSION, type BakeSurface, type BakeKeyInputs } from '@wxgame/framework';
import type { BeadMaskGauge, BeadMaskKind } from '@wxgame/framework';
import { tintFx, tintFxDim, maskTileSourceId, type BlitFx } from '@wxgame/framework';
import { tintMaskId, tintTileMaskId } from './bead-tint-mask.js';
import {
  BAKE_CANONICAL_SIZE,
  BEAD_CARD,
  BEAD_CELL,
  BEAD_DRAW_INSET,
  BEAD_PITCH,
  FOCUS_DIM_MIX,
  LIFT_SHADOW_ALPHA,
  SOCKET_CARD,
  TILE_BLEED,
  TRAY_BEAD_SIZE,
} from '../config/tuning.js';
import {
  FILL_POP_CONTACT_A_PEAK,
  FILL_POP_CONTACT_W_PEAK,
  FILL_POP_MS,
  FILL_POP_PRESS_MS,
  FILL_POP_SCALE_START,
  FILL_POP_SCALE_TROUGH,
  FILL_POP_SHADOW_A_TROUGH,
  FILL_POP_SHADOW_DY_MIN,
} from '../config/tuning.js';
import { DEFAULT_BEAD_STYLE, DEFAULT_BEAD_STYLE_ID, styleById } from './bead-styles/registry.js';
import type { WritableBeadStyleInput } from './bead-styles/contract.js';
import {
  BEAD_CONTACT_SHADOW_ALPHA,
  BEAD_HOLE_STROKE_MIX,
  DEBUG_OUTLINE_SOCKET_HEX,
  DEBUG_OUTLINE_TILE_HEX,
  BEAD_SHADOW_ALPHA,
  BEAD_SHADOW_ALPHA_SELECTED,
  beadColorOf,
  DEMO_BEAD_INKS,
  EMPTY_GHOST_ALPHA,
  endpointOf,
  mix,
  SOCKET_EDGE_DARK_MIX,
  SOCKET_LIT_MIX,
  SOCKET_PIT_DARKEN,
  SOCKET_SHADE_MID_MIX,
  SOCKET_SHADE_OUTER_MIX,
  withAlpha,
  type BeadInks,
  type BeadsPalette,
} from './palette.js';
import { beadSymbol, emitSymbol } from './symbols.js';

// #region reexport-runtime-cache 再导出与运行时缓存
/**
 * 珠参数卡 —— 真源已上移 `config/tuning.ts`（v1.57 `TRAY_BEAD_SIZE` 判例 + §12.2 C4
 * 「系数只准住 tuning」；本批直接动因 = `bead-styles/facet-4.ts` 需要 `radius` / `holeRatio`
 * 两个几何系数，而 `registry.ts` 反过来 import 本文件会成**循环依赖**）。
 * 本行降为**再导出**（保留旧 import 路径，不拆 `tests/*` 与 `view-model` 消费者）。
 */
export { BEAD_CARD };


/**
 * Tray bead edge — §3.4 `TRAY_SLOT − 4`。
 *
 * ⚠️ **v1.57（WXG-T-207-A）真源上移 `config/tuning.ts`**（K-012 补漏：本值一直被
 * `view-model.ts` 与 `tests/bead-render.test.ts` 消费，却住在 view 层、不在 §3 冻结表内）。
 * 本行降为**再导出**（保留旧 import 路径，不拆消费者），不得在此重算公式。
 * ⚠ 其中「4」= 槽内单边内缩 2px，是**未标定的绝对值**，本单零改动 ⇒ `[待林绘澄]`。
 */
export { TRAY_BEAD_SIZE };

// ─── [WXG-T-220] 烘焙臂运行时 ────────────────────────────────────────────────

/**
 * 烘焙臂运行时接口。由适配层注入（harness / wx offscreen），视图层只消费。
 *
 * `getTextureId` 封装了 BakeLru + 纹理解析 + 纹理注册的全部细节，
 * 返回的 `textureId` 可直接传给 `builder.blit()`。
 *
 * ⛔ **[WXG-T-221 八裁 2026-09-28] 冻结**：运行时烘焙路线转历史归档（ADR-0025/0028 头注），
 * 本组注入槽与烘焙臂**不再演进**；灰度从未开启（无生产调用方）。代码暂不物理删的缘由
 * = tint（ADR-0028）T1'–T4' 未证前的路线史与兜底参照；**复活或删除均须新 ADR**。
 */
export interface BeadBakeRuntime {
  getTextureId(styleId: string, colorIdx: number, bakeSize: number): string;
  /** WXG-T-409 低内存：清 LRU 全部缓存（零参 = 等价 invalidateAll）。可选。 */
  evictAll?(): void;
  /** WXG-T-409 低内存：缩缓存到 targetBytes 以下（LRU 驱逐）。可选。 */
  shrinkTo?(targetBytes: number): void;
}

/** 模块级烘焙运行时槽位（默认 undefined = 烘焙臂未启用，走矢量臂）。 */
let _bakeRuntime: BeadBakeRuntime | undefined;
/** Re-entrancy guard: recipe 回调 drawFilledBead 时必须走矢量臂，否则无限递归。 */
let _baking = false;

/**
 * 注入烘焙运行时（适配层调用一次）。传 `undefined` 即关闭烘焙臂。
 * `[WXG-T-220]` 灰度开关：`useBakedBead` 选项只在运行时已注入时生效。
 */
export function setBeadBakeRuntime(runtime: BeadBakeRuntime | undefined): void {
  _bakeRuntime = runtime;
}

/** 读取当前烘焙运行时（测试用）。 */
export function getBeadBakeRuntime(): BeadBakeRuntime | undefined {
  return _bakeRuntime;
}

// ─── [WXG-T-226 EP12-S2 / ADR-0029 DEC-5] tint 臂运行时 ────────────────────

/**
 * tint 臂运行时接口（由适配层注入：Canvas2D/harness 走 S3 的 CPU 预合成通道；Cocos 生产
 * **本批不接**（DEC-1，`Graphics` 无 image 能力））。视图层只消费。
 *
 * `getMaskId` 就是**白名单查表**（`bead-tint-mask.ts::tintMaskId`）：
 * 返回 `undefined`（风格未定稿 / 档未烘 / 未注入）⇒ **矢量回退**，输出逐字节 = 今日。
 */
export interface BeadTintRuntime {
  getMaskId(kind: BeadMaskKind, gauge: BeadMaskGauge, styleId: string): string | undefined;
  /**
   * `[WXG-T-254 / ADR-0030 S5′-2]` **L0 底 tile** 形态 id（画布 = 格距 + 出血、内容 = 格径居中）。
   *
   * **可选**：未实现 ⇒ `drawTargetTile` 照旧发 B0 平色 rect（逐字节 = 今日）。
   * 命中后视图层**跳过** rect 与该格的 `drawEmptySocket`（tile 自带槽），合并后每格 1 条。
   */
  getTileMaskId?(gauge: BeadMaskGauge, styleId: string): string | undefined;
  /**
   * `[WXG-T-226 EP12-B4 / ADR-0029 DEC-4]` **放大回退阀**（zoom LOD）。
   *
   * 返回 `false` ⇒ 本帧 tint 臂整体停用、落矢量臂（满足 §19「⛔ 运行时放大」）。
   * ⛔ **不实现 = 永不回退** = 本批默认（阈值 `[待真机]`，`TINT_LOD_MAX_UPSCALE = null`），
   * 此时注入 tint 运行时 ⇒ 输出与今日矢量臂之外的 tint 臂逐字节相同（V-5 绿线锚）。
   *
   * **为什么判据在宿主而不是 `drawFilledBead`**：zoom 在 view 层、dpr 在宿主入口
   * （beads 内无 dpr 概念）⇒ 判据必须由唯一同时掌握两者的宿主注入，并调纯函数
   * `tintUpscaleAllowed()`；滞回防抖同理归宿主（`BEAD_LOD_HYST` 同型先例在 view 层）。
   */
  allowTint?(): boolean;
}

/** 模块级 tint 运行时槽位（默认 `undefined` = tint 臂未启用，走矢量臂 —— **绿线锚 V-5**）。 */
let _tintRuntime: BeadTintRuntime | undefined;

/**
 * 注入 tint 运行时（适配层调用一次）。传 `undefined` 即关闭 tint 臂。
 *
 * ⇒ **一级回滚 = 不调用本函数**（或传 `undefined`）：矢量臂恢复、零删除、零数据迁移。
 */
export function setBeadTintRuntime(runtime: BeadTintRuntime | undefined): void {
  _tintRuntime = runtime;
}

/** 读取当前 tint 运行时（测试用）。 */
export function getBeadTintRuntime(): BeadTintRuntime | undefined {
  return _tintRuntime;
}

/**
 * 创建默认 tint 运行时：**白名单即真源**。
 *
 * @param resolve 逻辑 maskId → 可 blit 的 textureId（未注册 ⇒ `undefined` ⇒ 矢量回退）。
 */
export function createWhitelistBeadTintRuntime(
  resolve: (maskId: string) => string | undefined,
): BeadTintRuntime {
  return {
    getMaskId(kind, gauge, styleId) {
      const maskId = tintMaskId(kind, gauge, styleId);
      if (maskId === undefined) return undefined;
      const texId = resolve(maskId);
      return texId === undefined ? undefined : texId;
    },
    // tile 形态共用源 mask 资产 ⇒ 可用性按**去后缀的 id** 问宿主，返回的却是 tile id
    // ⇒ 宿主注册表 ⛔ 不需要为 tile 另立条目（像素由缓存侧派生，见 `composeMaskTile`）。
    getTileMaskId(gauge, styleId) {
      const tileId = tintTileMaskId(gauge, styleId);
      if (tileId === undefined) return undefined;
      return resolve(maskTileSourceId(tileId)) === undefined ? undefined : tileId;
    },
  };
}

/**
 * 热路径 scratch（C2 零分配）：`blit` 的选项对象**每珠每帧复用**同一枚，
 * ⛔ 不在 `drawFilledBead` 内新建字面量（同既有个 `styleInput` 槽写法）。
 *
 * `[WXG-T-226 / ADR-0029 §8.2]` `fx` 字段的**值本身也是每次新建**（`tintFx()` 返回
 * 小对象）⇒ ⛔ 那一次分配发生在**色变化时**才合理；本槽只解决「选项壳」复用。
 * ⚠ 若 C2 判据将来要求 fx 壳也零分配，则改为「按 base 字符串缓存 fx 对象」的
 * 预建表（`Map<string, BlitFx>`，条目数 = 关卡色数，实测 7 ⇒ 可忽略）。
 *
 * `[WXG-T-1146 → WXG-T-1154 · P0-1 → WXG-T-1172]` Focus Dim 退让改走 **`fx.dim` 乘暗**
 *（合成结果 × (1−dim)，形状透明度不动 ⇒ 格底不透出），本槽不再写 `alpha`。
 * ⚠ 复用对象 ⇒ 每个写入点 blit 后**必须复位 `undefined`**，严禁跨格串味
 *（`dimMix` 缺省/0 ⇒ fx 不落 `dim`/`dimStop` 键 ⇒ 静态默认帧逐字节 = 今日）。
 */
const tintBlitOpts: { fx: BlitFx; alpha?: number } = { fx: {} };

/**
 * 创建默认的烘焙运行时（适配层调用）。
 *
 * 封装 `BakeLru` + 纹理注册逻辑：
 *  - 缓存命中 → 返回已注册 textureId
 *  - 缓存未命中 → 调 `surface.bake()` → 注册纹理 → 返回 textureId
 *
 * `textureCounter` 用于生成唯一 textureId（适配层负责将 BakeResult.data 转为
 * CanvasImageSource 并注册到 Canvas2DRenderer 的 TextureRegistry）。
 */
export function createDefaultBakeRuntime(
  surface: BakeSurface,
  registerTexture: (textureId: string, result: { width: number; height: number; data: Uint8Array }) => void,
  budgetBytes?: number,
): BeadBakeRuntime {
  const lru = new BakeLru(surface, budgetBytes !== undefined ? { budgetBytes } : {});
  const registered = new Set<string>();

  return {
    getTextureId(styleId: string, colorIdx: number, bakeSize: number): string {
      const inputs: BakeKeyInputs = { styleId, colorIdx, bakeSchemaVersion: BAKE_SCHEMA_VERSION };
      const result = lru.getOrBake(inputs, bakeSize);
      const texId = `bake:${styleId}:${colorIdx}`;
      if (!registered.has(texId)) {
        registered.add(texId);
        registerTexture(texId, result);
      }
      return texId;
    },
    // WXG-T-409：透传 LRU 收缩能力给 shell 层（收到 onMemoryWarning 时调用）。
    evictAll(): void { lru.invalidateAll(); },
    shrinkTo(targetBytes: number): void { lru.shrinkTo(targetBytes); },
  };
}
// #endregion

// #region bead-options-pop 珠选项与弹出包络
export interface FilledBeadOptions {
  /** Bead edge length; defaults to `BEAD_CELL` (board size). */
  readonly size?: number;
  /** Extra upward offset in design units (tray `selected` lift, §1.2: 4px). */
  readonly lift?: number;
  /** Extra horizontal offset for diagonal lift (§5: `SELECT_LIFT_ANGLE` 斜上，珠往左上偏). */
  readonly liftX?: number;
  /**
   * L0b 投影 α 覆写；`selected` 传更暗档（§1.2）。
   * ⚠ **EP11-S3 转正后：本通道在四棱层集下无承载体**（facet-4 无阴影层）⇒ 只对
   *   `legacy-ten` 臂有效；字段保留是因为盘/托的选中语义仍住在十层对照侧（⛔ 不得
   *   删 ⇒ 删了回退阀就失真）。本函数**不往风格输入透传**（见 `drawFilledBead` 注）。
   */
  readonly shadowAlpha?: number;
  /**
   * **孔底透出的目标色**（`bead-visual-style-spec` K3，用户 2026-09-23 拍板）。
   * 旧名 `padColorIdx`（L11 垫）；垫已升为 B0 底图（`drawTargetTile`），本参现在的唯一职责
   * = 通孔物理上透下去、看见该格目标色 ⇒ 珠子自带“我该变成什么色”的对照物。
   * 不传（托盘珠）：
   *  · **四棱（现默认）**⇒ 按 `contract.ts::BeadStyleInput.targetColorIdx` 口径回落**本格**
   *    `pit`（仍是端点表内色 ⇒ C3 零新色）；
   *  · `legacy-ten` 臂 ⇒ 走自身下暗档 `mix(base, holeDarkMix)`（乙口径旧行为）。
   * ⚠ 本参另有一条几何副作用：传入 ⇒ 珠体吃 `BEAD_DRAW_INSET` 内缩以露出 B0 底图。
   */
  readonly targetColorIdx?: number;
  /**
   * [WXG-T-1146 TODO-FLOW-01 · §3.3 → WXG-T-1172] Focus Dim：非目标珠 tint 臂的
   * 退让比例（fx 带 `dim`/`dimStop`，合成结果乘暗）；只走 tint 臂，矢量/烘焙臂零消费（逐字节锚）。
   */
  readonly dimMix?: number;
  /**
   * `[WXG-T-1169]` 飞行珠标记（仅 tint 臂落 `fx.flight = 1`，供渲染基线测试把在途珠
   * blit 从「盘面格珠体集」排除；宿主 resolver 零消费，⛔ 不影响合成）。
   */
  readonly flight?: boolean;
  /**
   * 珠色墨水组（v1.40 关卡色板）：hex 表 + 预烘焙端点。缺省 ⇒ demo 默认色板
   * （`LEVELS_DATA.palette`）。调用方（view-model）每帧复用同一引用 ⇒ 零分配。
   */
  readonly inks?: BeadInks;
  /**
   * G1 落座回弹的**珠体**缩放（`assets-spec §1.6.1`，默认 1）。⛔ **严禁改乘 `outer`**：
   * `outer` 同时驱动 **L11 垫**，垫若随珠同缩 ⇒ 「垫缝」读数与珠体同步 ⇒ 目标色
   * 谜面在 120ms 内被自己抹除，且同格目标色浓度周期性呼吸（违 `accessibility` A1）
   * ⇒ 层序死结论：**垫不参与 scale / 不参与 lift / 恒锁格缘 / 恒画**。
   */
  readonly scale?: number;
  /**
   * [WXG-T-1285 · spec §3.5] J1-1 **非均匀**挤压回弹（tint 臂专用）：X 轴缩比。
   * 缺省 1 ⇒ blit 尺寸与旧码逐字节一致；与 `scale` 正交（`scale` 仍只走矢量臂珠体，
   * tint 臂 blit 尺寸 = `tintOuter × scaleX/scaleY`）。⛔ 不改乘 `outer`（垫不参与，§1.6.1）。
   */
  readonly scaleX?: number;
  /** [WXG-T-1285 · spec §3.5] J1-1 非均匀挤压回弹 Y 轴缩比（同上，缺省 1）。 */
  readonly scaleY?: number;
  /**
   * G1：L0a 接触阴影 α 覆写（静息 = `BEAD_CONTACT_SHADOW_ALPHA`）。
   * ⚠ **S3 后无承载体**（四棱层集 0 真 α）⇒  legacy-ten 专用通道，同上注。
   */
  readonly contactAlpha?: number;
  /** G1：L0a 接触阴影**宽比**覆写（静息 = `BEAD_CARD.contactW` = 0.88）。⚠ legacy-ten 专用（同上）。 */
  readonly contactWidth?: number;
  /** G1：L0b 投影纵向偏移覆写（`/64` 归一，静息 = `BEAD_CARD.shadowDy` = 3/64）。⚠ legacy-ten 专用（同上）。 */
  readonly shadowDy?: number;
  /**
   * **LOD 降档通道**（`assets-spec §1.6.4`，WXG-T-146；C7 拆名后波浪 = `WAVE_BEAD_LOD_LAYERS = 7`、
   * zoom = `ZOOM_LOD_LAYERS = 7` 各自一名）：
   *  · 旧十层：传入即砍 L0a / L3b / L4a / L4b，保 L0b + L1 + L2 + L3 + L4c（可砍集真源
   *    已随十层搬入 `bead-styles/legacy-ten.ts`）。
   *  · **四棱（现默认）= 结构性 no-op**：6 命令 / 0 真 α ≤ 7 ⇒ 无可砍集。本字段仍**照原样
   *    透传给风格**（`BeadStyleInput.lodLayers`，砍哪几层由风格自己定 ⇒ 渲染侧不判语义，
   *    控制清单 L5），并由判据正面钉住「传 / 不传 ⇒ 输出逐字节等值」
   *    （⛔ 拿掉通道 / 静默吃掉都算净放宽，§K.5 四类强度纪律）。
   * ⛔ **B0 底图绝不进可砍集**（静态谜面载体 ⇒ 本标志**不影响**上方垫的绘制）。
   */
  readonly lodLayers?: number;
  /**
   * **风格 id**（EP11-S5 / S9 v1.7 §2.2 行4 左格；真源 = snapshot `beadStyle`，由
   * `save-schema::normalizeSettings` 保证已注册）。
   * 不传 ⇒ `DEFAULT_BEAD_STYLE`（托盘珠等未接线的调用方保持现行为）。
   * ⚠ **下一帧生效、零过渡**（S6 / `bead-visual-style-spec §12.4`，ux §5 动效表零新行）：
   *   本函数是每帧重建的纯函数 ⇒ 不传 ⇒ 本帧就是新皮，天然无补间、⛔ 不得引入插值。
   * ⚠ 未注册 id 回落默认档 = **渲染侧最后防线**（权威降级在 `normalizeSettings`）；
   *   该分支的存在不由本文件静默吞掉 ⇒ `tests/bead-style-settings.test.ts` 钉住。
   */
  readonly styleId?: string;
  /**
   * **内缩基准覆写**（EP11-S5 行4 右格「豆径档」）：不传 ⇒ `BEAD_DRAW_INSET`（满豆）；
   * 小豆档由调用方传 `BEAD_DRAW_INSET_SMALL`。⛔ 不引入第二把尺子（ADR-0023 DEC-7）：
   * 仍走同一条「基准 × 格径 / `BEAD_CELL`」等比通道，只换基准值。
   * ⚠ 仅对**传 `targetColorIdx` 的盘面珠**有效（inset 分支同门）⇒ 托盘珠恒满幅、不随档。
   */
  readonly drawInset?: number;
  /**
   * **不画孔层**（EP11-S5：「满豆有孔 / 小豆无孔」= `assets-spec §7.11` 豆径作用域正文）。
   * 实现为按 `contract.ts::BeadLayerRole === 'hole'` 跳过 ⇒ ⛔ 不靠风格内重推端点公式
   * （K-042），也不需为小豆另立一套风格（档与风格正交）。
   */
  readonly hideHole?: boolean;
  /**
   * `[WXG-T-1088 · 用户 2026-11-26 点头]` **强制矢量臂**：跳过 tint/blit，走 `layers` 的
   * rect/circle/polygon 命令。
   *
   * 用途 = 托盘整体层序：用户要求「底槽背景盖在珠面上面」⇒ 托盘面板必须提到 `graphics`
   * （blit 之上）才压得住盘面珠；但 `graphics` 会把**托盘自己的珠**（tint 臂 = blit）一起盖住。
   * ⇒ 托盘珠与槽一并 `forceVector`，全套落 `graphics`，层序改由**绘制顺序**决定
   * （面板 → 槽 → 珠 → 槽沿）：既压住盘面珠，又不盖自己的珠。
   * ⚠ 代价：托盘 48 槽由「每槽 1 条 blit」变成十余条矢量命令 ⇒ S3 封箱条数显著增长（按锚重抓）。
   */
  readonly forceVector?: boolean;

  /**
   * `[WXG-T-226 EP12-S2 / ADR-0029 DEC-5]` **mask 档位**（豆径档）。
   *
   * - **不传（默认）⇒ tint 臂永不命中** ⇒ 矢量臂逐字节 = 今日（V-5 绿线锚）。
   *   这是本批的**安全默认**：调用方尚未接线（`snap.beadSize` → gauge 的接线属 EP12-S3
   *   的 Canvas2D 通道一并落，否则 tint 臂在游戏内不可达）。
   * - 传 `'holed'` = 满豆有孔（26dp / 真透 ⌀12）· `'holeless'` = 小豆无孔（24dp）。
   * - ⛔ **托盘珠恒 `'holed'`**（`assets-spec §7.11`：小豆档只对盘面格生效）—— 托盘调用方
   *   不应传本参（托盘无 mask 档位之争，且 `hideHole` 已能表达小豆）。
   * - ⛔ **不新增第二把尺子**（ADR-0023 DEC-7）：本参只把既有豆径档**转写**给白名单查表，
   *   不新算几何；档位几何仍由 `drawInset` 通道承担。
   */
  readonly maskGauge?: BeadMaskGauge;
  /**
   * `[WXG-T-1177]` **连续熔度**（0..1）：烫豆熔融演出的孔渐缩通道，
   * **仅在 `hideHole === true` 上下文生效**：
   * - `undefined` / `≤0` / `≥1` ⇒ 输出与不传本参**逐字节相同**（≥1 = 二值孔隐旧口径）；
   * - `0 < melt < 1` = 孔渐缩窗：
   *   - 矢量臂：hole-role circle 半径 `layer.r × (1 − melt)`（局部计算，⛔ 不原地写
   *     layer——模块级复用，K-042 几何真源仍在风格层集；`r < 0.5` 跳过 = 亚像素防御）；
   *   - tint 臂：`maskGauge === 'holeless'` 时另取 holed mask ⇒ **双 blit α 交叉淡变**
   *     （holed 先 `α=1−melt`、holeless 后 `α=melt`；holed mask 缺失 ⇒ 降级单 blit）。
   * ⛔ 不得回退为二值——方案 C 烫制档位（spec §7）将把 melt 终值映射为 <1（孔残留）。
   */
  readonly melt?: number;
}

/** 段内插值。**模块级函数而非局部闭包** = 逐帧调用零分配（热路径铁律）。 */
function lerpMix(a: number, b: number, e: number): number {
  return a + (b - a) * e;
}

/**
 * G1 `vfx_fill_pop` 的逐帧包络（`assets-spec §1.6.1`，WXG-T-128）。
 *
 * 两段、全程**单调、不二次过冲**（裁定 7：`1.06` = 规格起点值、非过冲量）：
 *   · 压下 `0 → 40ms`：scale `1.06 → 0.96`、L0a α `0.12 → 0.18`、宽比 `0.88 → 0.92`、
 *     L0b α `0.15 → 0.12`、偏移 `3/64 → 2/64`；
 *   · 回弹 `40 → 120ms`：上述各项**反向回静息**（scale `0.96 → 1.00`）。
 * 缓动 = ease-out（`t·(2−t)`，与 `view-model.wrongFlashAlpha` 同族写法）。
 *
 * **D1（`reduceMotion`）**：关 scale 与 L0b 联动（形变 / 位移 = 运动通道），**仅保留**
 * L0a 的 α 单峰（振幅 ≤0.06，属 α 通道、0 往复 ⇒ 不触 D2）。
 *
 * 结果写入调用方持有的 `out` 槽 ⇒ `buildRenderModel` 热路径**零分配**。
 * 末尾三道**硬钳**防浮点漂移越界（§1.6.1 clamp 行：重叠与 α 越界）。
 */
export interface FillPopEnvelope {
  scale: number;
  contactAlpha: number;
  contactWidth: number;
  shadowAlpha: number;
  shadowDy: number;
}

export function fillPopEnvelope(
  p: number,
  reduceMotion: boolean,
  out: FillPopEnvelope,
): FillPopEnvelope {
  const ms = Math.min(1, Math.max(0, p)) * FILL_POP_MS;
  const press = ms <= FILL_POP_PRESS_MS;
  const raw = press
    ? ms / FILL_POP_PRESS_MS
    : (ms - FILL_POP_PRESS_MS) / (FILL_POP_MS - FILL_POP_PRESS_MS);
  const u = Math.min(1, Math.max(0, raw));
  const e = u * (2 - u); // ease-out

  // 静息值先入槽：D1 分支只需不覆写运动通道，无需逐字段判断。
  out.scale = 1;
  out.contactWidth = BEAD_CARD.contactW;
  out.shadowAlpha = BEAD_SHADOW_ALPHA;
  out.shadowDy = BEAD_CARD.shadowDy;

  // L0a α：两模式都走单峰（0.12 → 0.18 → 0.12）。
  out.contactAlpha = lerpMix(
    press ? BEAD_CONTACT_SHADOW_ALPHA : FILL_POP_CONTACT_A_PEAK,
    press ? FILL_POP_CONTACT_A_PEAK : BEAD_CONTACT_SHADOW_ALPHA,
    e,
  );

  if (!reduceMotion) {
    out.scale = lerpMix(
      press ? FILL_POP_SCALE_START : FILL_POP_SCALE_TROUGH,
      press ? FILL_POP_SCALE_TROUGH : 1,
      e,
    );
    out.contactWidth = lerpMix(
      press ? BEAD_CARD.contactW : FILL_POP_CONTACT_W_PEAK,
      press ? FILL_POP_CONTACT_W_PEAK : BEAD_CARD.contactW,
      e,
    );
    out.shadowAlpha = lerpMix(
      press ? BEAD_SHADOW_ALPHA : FILL_POP_SHADOW_A_TROUGH,
      press ? FILL_POP_SHADOW_A_TROUGH : BEAD_SHADOW_ALPHA,
      e,
    );
    out.shadowDy = lerpMix(
      press ? BEAD_CARD.shadowDy : FILL_POP_SHADOW_DY_MIN / 64,
      press ? FILL_POP_SHADOW_DY_MIN / 64 : BEAD_CARD.shadowDy,
      e,
    );
  }

  // 硬钳（§1.6.1：scale ∈ [0.96,1.06]、contactA ∈ [0.12,0.18]、shadowA ∈ [0.12,0.15]）。
  out.scale = Math.min(FILL_POP_SCALE_START, Math.max(FILL_POP_SCALE_TROUGH, out.scale));
  out.contactAlpha = Math.min(
    FILL_POP_CONTACT_A_PEAK,
    Math.max(BEAD_CONTACT_SHADOW_ALPHA, out.contactAlpha),
  );
  out.shadowAlpha = Math.min(
    BEAD_SHADOW_ALPHA,
    Math.max(FILL_POP_SHADOW_A_TROUGH, out.shadowAlpha),
  );
  return out;
}
// #endregion

// #region target-tile-overlays 目标底图与调试轮廓
/**
 * **B0 连续目标色底图**（`bead-visual-style-spec` §1 / K8，用户 2026-09-23 拍板）。
 *
 * 旧模型下“这一格要什么色”只有两个不一致的载体：`filled` 靠珠周 6px 缝（每格一个圆角块，
 * 格与格之间还有 `BEAD_GAP=2` 的缝）⇒ 底色被切碎；`empty` 靠亮 `base` 凹坑。
 * 两边**色档与几何都不一致** ⇒ 有豆/无豆看着是两张图。
 *
 * 本函数对**每个可填格**画一块 pitch 满铺、方角、恒为 `edge = mix(base, −0.30)` 的图元，
 * **与格内有无豆无关** ⇒ 整片谜面连成一张目标色马赛克（实物拼豆图纸的读法）。
 * 方角 + 边长 = **格距** 是为了相邻无缝：圆心相距恰为一个格距 ⇒ 两砖边缘正好相接。
 *
 * **边长是入参、不是常量**（`ADR-0020` 附录 A **甲案**，WXG-T-206，用户 2026-09-24 批准「现在就修」）：
 * 旧写法硬编码绝对 `BEAD_PITCH = 52`，而它必须服务的格心来自相机缩放后的 `BEAD_PITCH·z`
 *（`gridLayoutFor`）⇒ `z < 1` 时砖比格距宽、相邻砖互相重叠，珠体（缩放 `gridCell`）也随之
 * 看着不居中、底色透不出来 = 用户报告三症状的**共同根因**。现由调用点 `drawGrid` 传
 * `snap.gridPitch`，tile 与 `drawFilledBead` / `drawEmptySocket` 所用的缩放 `gridCell` 同尺
 * ⇒ 相邻恰好相接、零重叠。
 * **默认值仍取 `BEAD_PITCH`** ⇒ 不传尺寸即 `z = 1` 恒等档**逐位不变**（旧快照与既有断言零漂移；
 * 「1 点击 = 1 珠逐分复现」类判据的前提）。恒等档不变式由 `tests/view-model.test.ts` 守。
 *
 * ⛔ 不参与 `lift`、不参与 `scale`（§1.6.1 层序死结论；旧 bug = 抬珠把底一起抬走）。
 * 零新 hex（复用端点表 `edge`，与空坑暗缘同源）；零图元增量（仍是一枚 rect）。
 *
 * ## `[WXG-T-254]` 底 tile 臂（命中 ⇒ rect 换成 1 条 blit）
 *
 * 传 `options.maskGauge` 且宿主备有 tile 形态 ⇒ 本格**一条 blit 同时承担 B0 与格面槽**
 * （画布边长 = `size + 2×TILE_BLEED` = 33dp，内容恒为格径 30dp 居中 ⇒ ⛔ 不拉伸）。
 * 返回 `true` ⇒ **调用方须跳过本格的 `drawEmptySocket`**（槽已在图里）。
 * 未命中（无运行时 / 风格未定稿 / 阀关 / 烘焙递归）⇒ 逐字节 = 今日（V-5 绿线锚）。
 */
export function drawTargetTile(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  inks: BeadInks = DEMO_BEAD_INKS,
  size: number = BEAD_PITCH,
  options: TargetTileOptions = {},
): boolean {
  // [WXG-T-235 / 2026-10-03 用户裁定「甲」] 每边外扩 `TILE_BLEED`，相邻格**重叠 1 设计px**。
  //
  // 实测依据（`tuning.ts` 同名常量注释有完整剖面）：格距在设备像素上多为分数，相邻 rect 的
  // AA 边缘合计覆盖不足 100% ⇒ 缝里漏出底下约 20% 的白板 ⇒ 格边界上出现 1 device px 亮线
  // （`edge` 色 lum 97.8 → 亮线 lum 132.3）。**亮度强弱随 `zoom × dpr × 窗口宽` 的相位变化。**
  //
  // ⛔ 只放大**绘制**边长：不动布局格距（`gridPitch`）、不动命中判定、不动 `BEAD_GAP`。
  // 同色相邻格的重叠完全不可见；异色格的色界平移 0.5px。
  const s = size + TILE_BLEED * 2;
  // ── 底 tile 臂（与 `drawEmptySocket` 的 tint 臂同一组命中条件）────────────
  if (
    _tintRuntime !== undefined &&
    !_baking &&
    options.maskGauge !== undefined &&
    (_tintRuntime.allowTint?.() ?? true)
  ) {
    const tileId = _tintRuntime.getTileMaskId?.(
      options.maskGauge,
      options.styleId ?? DEFAULT_BEAD_STYLE_ID,
    );
    if (tileId !== undefined) {
      // `fx.base` = 本格**目标色本色**（与 `drawEmptySocket` 同源）；mask 的 d=0.70 外圈
      // 合成后 = `mix(base, −0.30)` = 旧 B0 的 `edge` ⇒ 零新色、零新系数。
      // [WXG-T-1146 → WXG-T-1172] Focus Dim：非目标格退让改走 **`fx.dim` 乘暗**
      //（⛔ 严禁把乘暗 hex 写进 `fx.base`：那会让 `(maskId, base)` 键数击穿 64 格图集）。
      tintBlitOpts.fx = focusDimFx(beadColorOf(inks, colorIdx), options.dimMix);
      builder.blit(tileId, cx - s / 2, cy - s / 2, s, s, tintBlitOpts);
      tintBlitOpts.alpha = undefined; // 复用槽严格复位，⛔ 跨格泄漏
      return true;
    }
  }
  builder.rect(cx - s / 2, cy - s / 2, s, s, {
    fill: endpointOf(inks, colorIdx).edge,
    radius: 0,
  });
  return false;
}

/** `drawTargetTile` 的底 tile 开关（缺省 = 全关 ⇒ 逐字节 = 今日）。 */
export interface TargetTileOptions {
  /** 同 `EmptySocketTintOptions.maskGauge`（与珠/槽**同一把尺**，⛔ 不新增推导）。 */
  readonly maskGauge?: BeadMaskGauge;
  /** 风格白名单键；不传 ⇒ `DEFAULT_BEAD_STYLE_ID`。 */
  readonly styleId?: string;
  /**
   * [WXG-T-1146 TODO-FLOW-01 · 计划 §3.3 → WXG-T-1172] Focus Dim：非目标格 tint 臂
   * 的退让比例（fx 带 `dim = dimMix` / `dimStop = FOCUS_DIM_MIX` 乘暗，斜坡满档 = `FOCUS_DIM_MIX × focusDimProgress`）。
   * **只走 tint-blit 调制** ⇒ 0 新增图元；`undefined`/0 ⇒ 逐字节 = 今日（V-5 绿线锚）。
   */
  readonly dimMix?: number;
}

/**
 * [WXG-T-1146 → WXG-T-1172] Focus Dim 乘暗 fx：`dimMix > 0` ⇒ `tintFxDim(base, dimMix, FOCUS_DIM_MIX)`
 *（合成结果 × (1−dim)，形状 alpha 不动 ⇒ 格底不透出；⛔ 乘暗色不入 `fx.base` ⇒ 图集唯一键恒 ≤ 色数×2、
 *  热路径零字符串分配）；`dimMix` 缺省/0 ⇒ `tintFx(base)`，不落 `dim`/`dimStop`/`alpha` 键，
 *  无选中态逐字节 = 旧默认帧（V-5 绿线锚）。
 */
function focusDimFx(base: string, dimMix: number | undefined): BlitFx {
  return dimMix !== undefined && dimMix > 0 ? tintFxDim(base, dimMix, FOCUS_DIM_MIX) : tintFx(base);
}



// DEBUG 轮廓墨色真源在 `view/palette.ts`（arch §3：色值只进 palette）：DEBUG_OUTLINE_*_HEX。

/**
 * DEBUG ONLY（`BeadsGame.setDebugOutlines(true)`）：虚线描出**格底图 tile** 与
 * **珠/槽轮廓** 两层，供肉眼判断缩放后 tile 与格距错位导致的相邻重叠 / 珠体不居中。
 * 纯读参数、不持状态（合 L5）；正常玩法 `snap.debugOutlines === false` ⇒ 从不调用。
 *
 * ⚠ tile 轮廓**仍按固定 `BEAD_PITCH` 画**（品红），是刻意与 `drawEmptySocket` / `drawFilledBead`
 * 所用的缩放 `cellSize`（即 `gridCell`，青）对照。**甲案（WXG-T-206）后**真实底图 `drawTargetTile`
 * 已改吃相机缩放（`size = snap.gridPitch`），故**品红框不再是底图当前实画尺寸**，而是「若 tile
 * 仍不缩放会怎样」的**诊断参照**——它与青色缩放轮廓的宽度差，即低倍率下底图曾致相邻重叠/不居中的可视化。
 */
export function drawDebugCellOutline(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  cellSize: number,
): void {
  dashedRect(builder, cx, cy, BEAD_PITCH, DEBUG_OUTLINE_TILE_HEX);
  dashedRect(builder, cx, cy, cellSize, DEBUG_OUTLINE_SOCKET_HEX);
}

function dashedRect(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const half = size / 2;
  const x0 = cx - half;
  const y0 = cy - half;
  const x1 = cx + half;
  const y1 = cy + half;
  dashEdge(builder, x0, y0, x1, y0, color);
  dashEdge(builder, x1, y0, x1, y1, color);
  dashEdge(builder, x1, y1, x0, y1, color);
  dashEdge(builder, x0, y1, x0, y0, color);
}

/** 沿一条边按「画一段 / 空一段」逐段发 `line`（无 setLineDash 通道，只能手拼）。 */
function dashEdge(
  builder: RenderModelBuilder,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len <= 0) return;
  const ux = dx / len;
  const uy = dy / len;
  const dash = Math.max(3, len / 8);
  const period = dash * 2;
  for (let t = 0; t < len; t += period) {
    const seg = Math.min(dash, len - t);
    builder.line(x0 + ux * t, y0 + uy * t, x0 + ux * (t + seg), y0 + uy * (t + seg), color, 1.5);
  }
}
// #endregion


// #region geometry-lift-shadow 几何尺子与抬珠阴影
/**
 * 逐珠复用的**风格输入槽**（C2 热路径零分配）。
 *
 * ⛔ 不得改回「每次调用新建对象字面量 / spread」：spread 既触 `check:es5-spread`
 * 又是每珠每帧一次堆分配。本槽的生命周期 = 下面 `drawFilledBead` 的一次调用
 * （写完立刻被层集循环消费完，⛔ 不逃逸、不入任何长期容器）。
 */
const styleInput: WritableBeadStyleInput = {
  inks: DEMO_BEAD_INKS,
  colorIdx: 1,
  targetColorIdx: undefined,
  size: BEAD_CELL,
  lodLayers: undefined,
};

/**
 * N 点扇形（WXG-T-218）的**世界系平移缓冲**（C2 热路径零分配）。
 *
 * `builder.polygon` 是 ADR-0024 值拷贝语义 ⇒ 复用同一缓冲不会串形；grow 只发生在
 * 首帧或首次遇到更大顶点数的风格时（当前 facet-4 = 16 floats，一次到位）。
 */
let polyWorld: number[] = [];

/**
 * 画一颗 `filled` 珠（§1.1 · `bead-visual-style-spec §7.11.1` 甲口径层集），锚点 `(cx, cy)`。
 *
 * **EP11-S3 转正后本函数只做三件事**（§12.9 步 3；⛔ 不再持有任何一层硬编码层集）：
 *  1. **算尺** —— `lift` / `scale` / `BEAD_DRAW_INSET` 三条通道合成绘出边长 `size`，
 *     y 位移 = `cy + lift`。尺子留在渲染侧：它是**入参的纯函数**，不是风格的几何
 *     （风格只见 `size`，因而同一风格在盘 22 / 托 44 / zoom 缩放档下都成立）。
 *  2. **取层集** —— `DEFAULT_BEAD_STYLE.beadLayers(...)`（真源 = `bead-styles/registry.ts`
 *     → `bead-styles/facet-4.ts`；C9「升级即换肤」= 翻默认即换皮，本函数零改动）。
 *  3. **回放** —— 逐层映射到 builder 的三个出口 `rect` / `polygon` / `circle`
 *     （格心局部系 → 世界系：`x` 加 `cx`、`y` 加 `cy + lift`）。
 *     ⚠ **`rect` / `circle` 另透传 `stroke` / `lineWidth`**（§12.9 步 4 为 `18` 线稿描边开的
 *     字段）；`polygon` 分支自 `WXG-T-218` 起分两路：`points.length === 6` 走 `polygon3`
 *     快路（既有三角风格逐字节不变）；N 点扇形走 `builder.polygon`（ADR-0024 顶点竞技场），
 *     并透传**同色自描边**（契约约束 ①：`stroke === fill`，封相邻刻面 AA 缝）。
 *
 * ⚠ **热路径零分配（C2）**：层集本身是风格的模块级 scratch，输入槽同上 ⇒ 每珠每帧
 *   0 次层集/输入对象分配。成立前提是 `ADR-0024` 的 polygon **值拷贝**语义：builder 取到
 *   的是六个 number 的副本，下一珠改写 scratch 不会串形（判据 J-1/J-3 钉死；
 *   `tests/bead-style-pool.test.ts` 的 `describe('C2 零分配机械锚 …')` 钉「两次调用返回同一实例」
 *   = 零分配的机械证据，WXG-T-211-S3 补建，变异自证 M-C/M-D 见 `temp/wxg-t-211-s3/17-c2-mutation.txt`）。
 * ⚠ **B0 底图不在本函数**：`drawTargetTile` 由 view-model 对每个可填格独立调（v1.5-r8），
 *   与珠体层集无关 ⇒ 垫锁格心、不吃 lift / scale（§1.6.1 层序死结论）。
 * ⚠ **旧十层实现**已封入 `bead-styles/legacy-ten.ts`（对照臂 + S7 真机回评前的回退阀；
 *   ⛔ 不进 registry、不进玩家可选池、生产渲染链不 import 它）。`FilledBeadOptions` 的
 *   `contactAlpha` / `contactWidth` / `shadowAlpha` / `shadowDy` 四条通道在四棱层集下
 *   **无承载体**（facet-4 无阴影/接触层、0 真 α）⇒ 它们现在只对 legacy-ten 臂有效，
 *   本函数**如实不透传**（不假装 G1 包络仍在换肤后的珠上生效）。
 */
/**
 * **[WXG-T-236 定标 · 2026-10-03 用户裁定「抬起态要影」+ 选型 C-3]** 抬起态**珠底投影**（半径**跟珠轮廓**、⛔ 不跟槽轮廓）。
 *
 * ## 形状：圆角正方形（= 槽的轮廓），不是圆
 * 用户 2026-10-03 判「圆角轮廓不对」+「影子轮廓要与槽一致，是圆角正方形，而不是圆形」
 * => 圆角半径取槽的圆角 `round(边长 x BEAD_CARD.radius 0.30)`。
 *
 * ## 范围：只画在「珠下缘以下」，孔因此没有影
 * 用户同轮判「只有珠子下面有影子，孔不要有影子」。真透孔（shape = 0）在珠内部
 * （y 属于 [格心, 格心 + 2*holeR]）；若影按整块槽画（旧的 r = 边长/2 正圆，跨到 格心+11.7）
 * => 影的上半伸进珠轮廓内 => 正好从孔里透出来。
 * => 本实现把影裁到 `y <= 珠下缘`；裁剪后孔区恒不在影内，且不需要挖洞（单轮廓足够）。
 *
 * ## 边长来源：珠的绘制轮廓（刻意不跟坑的尺寸公式）
 * **用户 2026-10-03 明确「阴影跟珠子轮廓，不跟槽轮廓」** ⇒ `r` 由 `drawFilledBead` 的珠体边长口径派生：
 * `inset = drawInset × size / BEAD_CELL`、`r = (size − inset×2) / 2`。
 * ⛔ **不引用 `drawEmptySocket` 的坑尺寸 / `relief` / `SOCKET_CARD`**。
 *
 * ## 为什么不跟坑的尺寸公式（写成代码结构而非注释的原因）
 * 盘面格里坑外沿与珠面轮廓**当前恰好同尺**（`view-model` 把同一个 `beadDrawInset` 喂给两者）
 * ⇒ 两者算出的半径**数值相同** ⇒「跟珠还是跟槽」在数值上**不可区分**，光靠注释会漂。
 * 但 **tint 臂的实渲槽比公式值小 1dp**（烘焙 mask `slotHalfDp 12` ⇒ 实渲 24dp，公式给 26dp）
 * ⇒ 影（r = 13）**本来就该 overhang 实渲槽**；⚠ 若把半径绑在坑上，tint 臂会把影缩到 12
 * ⇒ **影随槽的实渲尺寸漂移**，而那正是用户否掉的形态。
 * ⇒ 故本函数**签名上就不接坑参数**（`drawInset` 独立），使「不跟槽」成为**可测不变式**。
 * ⚠ 系数是 **×2**：`beadFace = size − (beadInset×size/BEAD_CELL)×2`。预览期曾误用 ×1 ⇒ 影大 1dp，
 * 正式实现按 ×2（精确内接）。
 *
 * ## 绘制序（⛔ 不可调换）
 * 必须在 `drawEmptySocket` **之后**、`drawFilledBead` **之前**：
 * · 在槽**之后** ⇒ 影压在内阴影阶梯与 S4 受光亮线之上（物理正确）；
 * · 在珠**之前** ⇒ 珠体上沿自然遮住影的上半 ⇒ 只露下弧，读作「圆珠投在槽里」而非「半个圆饼」。
 *
 * ## 墨
 * `endpoints.shadeOuter`（−0.80，端点族内）**+ `withAlpha(LIFT_SHADOW_ALPHA)`**。
 * ⛔ 零新 hex / 零新 mix 系数（`tuning.ts::LIFT_SHADOW_ALPHA` 注释记了预览曾用 `−0.88`、
 * 正式改用族内 `shadeOuter` 的理由）。
 */
export function drawLiftBeadShadow(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  inks: BeadInks = DEMO_BEAD_INKS,
  size: number = BEAD_CELL,
  /** 珠体内缩基准（`drawFilledBead` 的 `drawInset` 口径）；⛔ **不是**坑的 `beadInset`。 */
  drawInset = 0,
  /** 抬起量（设计 px，y 轴向上；0 => 无可见带 => 本函数不画任何东西）。 */
  lift = 0,
  /**
   * **[WXG-T-242 · 2026-10-04 用户报「珠子抬起时候，阴影还是和珠子不太适配，错位了」]**
   * 抬起方向的水平分量（`drawFilledBead` 的 `liftX` 口径，§5 斜上 `SELECT_LIFT_ANGLE`）。
   *
   * 病灶：本函数原先**只吃 `lift`、不吃 `liftX`** ⇒ 影的上下沿都锁 `cx`，
   * 而珠体是 `x = cx + liftX` ⇒ 珠斜上左偏、影留在原地 ⇒ **横向错位 `liftX`**。
   * ⇒ 上下沿**同加 `liftX`**，影与珠严格同列（光垂直下 ⇒ 影在珠正下方）。
   * ⛔ 默认 `0` = 保持旧行为（零调用方 ⇒ 逐字节不变，封箱基线不受影响）。
   */
  liftX = 0,
): void {
  // ⛔ 半径**只**由珠的绘制轮廓派生（`drawFilledBead` 同一把尺）⇒ 槽改影不动，见头注「为什么不跟槽」。
  const inset = (drawInset * size) / BEAD_CELL;
  const s = size - inset * 2;
  const hw = s / 2;
  const r = Math.min(Math.round(s * BEAD_CARD.radius), hw);

  // 可见带 = 槽底沿 y 珠下缘（lift > 0 时才有）。影只画在这条带里。
  // ⚠ 本门只决「画不画」，用**未抬起**的 hw ⇒ 不把 `bite` 算进去。ponytail: 抬起初期（lift < bite）
  //   tint 臂影顶至多探出 `bite − lift` ≤ 1dp（矢量臂仍在珠体覆盖区内看不见），只出现在 200ms
  //   斜坡开头；若实拍看见开场闪一下，再把门槛改成 `lift > bite`。
  const yBot = -hw;
  const yTop = Math.min(lift - hw, hw);
  if (yBot >= yTop) return; // 抬起量不足 => 无可见带 => 不画（常态零开销）

  // 影 = **珠底轮廓 ↔ 槽底轮廓之间的那条真实可见带**（上下两条边界同一套圆角公式、只差 `lift`）。
  // ⛔ 旧写法把上沿钉成「过珠底心的直线」⇒ 两侧珠底向上弯、直线不动 ⇒ 各露一条缝
  //   ⇒ 读作**贴在下方的独立贴片**（用户 2026-10-03 判「为什么不连在一起」）。
  // ⇒ 本写法上沿**逐点跟随珠底弧** ⇒ 严丝合缝、读作珠投下的影。
  // 圆角正方形在横向偏移 `x` 处、相对其中心的**下沿**高度（直边段 = −半宽；弧区按圆弧收）。
  const bottomAt = (half: number, radius: number, x: number): number => {
    const d = Math.max(0, Math.abs(x) - (half - radius));
    return -half + (radius - Math.sqrt(Math.max(0, radius * radius - d * d)));
  };

  // ⛔⛔ **上沿必须用「抬起后」的珠尺寸**（用户 2026-10-03 判「影子上沿形状和珠子下沿形状不吻合」）。
  // `drawFilledBead` 的珠面 = `(outer − inset×2) × scale × (1 + BEAD_CARD.liftScaleGain × liftT)`
  // ⇒ 满抬起时珠面**放大 4%**（26 → 27.04，半宽 13 → 13.52）。若影沿用未抬起的 26
  // ⇒ 影上沿比珠底**高 0.52dp 且窄 0.52dp** ⇒ 两侧各露半 dp 槽底缝隙 ⇒ 读作「没连在一起」。
  // 归一通道与 `drawFilledBead` **逐字同构**（⛔ 不另立推导）。
  const liftT = Math.min(1, (Math.max(0, lift) * BEAD_CELL) / (BEAD_CARD.liftRef * size));
  const beadS = s * (1 + BEAD_CARD.liftScaleGain * liftT);
  const beadHw = beadS / 2;
  const beadR = Math.min(Math.round(beadS * BEAD_CARD.radius), beadHw);
  /**
   * **[T-244 十一批 · 2026-10-04 用户报「现在还是珠子与阴影有缝隙」] 影顶咬合量**。
   * 上面的珠半径走的是**矢量臂**口径；生产走 **tint 臂** —— 珠体 = `outer` 帧 blit，
   * 轮廓半径 = mask 实测 `R>127` 半宽 **≈12.77dp**（且不吃 `liftScaleGain`）
   * ⇒ 影顶比实渲珠底**低 ≈0.75dp** ⇒ 珠与影之间恒有一条亮缝（与抬起量无关，
   *   所以十批把 14 降到 9 后缝仍在）。头注曾把这个差**读反**（当成「影外凸进珠覆盖区」）。
   * ⇒ 上沿往珠体方向探 `BEAD_CARD.liftShadowBite`（等比随档）：影在珠**之前**绘
   *   ⇒ 探进去的部分被珠盖住 ⇒ **两臂都不露缝**（代价：可见带比抬起量短 1dp）。
   */
  const bite = (BEAD_CARD.liftShadowBite * size) / BEAD_CELL;

  // 横向采样范围 = **槽的绘制边长**（影只落在槽内 ⇒ 轮廓与槽一致；槽外的 B0 不着影）。
  const N = 12;
  const pts: number[] = [];
  for (let i = 0; i <= N; i += 1) {
    const x = -hw + (2 * hw * i) / N;
    // [WXG-T-242] ⛔ 上下沿**同加** `liftX` —— 影必须与珠同列（此前只有珠偏、影不偏 ⇒ 错位）。
    pts.push(cx + liftX + x, cy + bottomAt(beadHw, beadR, x) + lift + bite);   // 上沿 = 抬起后珠底 + 咬合
  }
  for (let i = N; i >= 0; i -= 1) {
    const x = -hw + (2 * hw * i) / N;
    pts.push(cx + liftX + x, cy + bottomAt(hw, r, x));                   // 下沿 = 槽底
  }
  builder.polygon(pts, {
    fill: withAlpha(endpointOf(inks, colorIdx).shadeOuter, LIFT_SHADOW_ALPHA),
    // [WXG-T-1122] 影在珠下：Cocos 主 Graphics 恒在珠 blit 之上，靠命令序压不住；
    // 走 tile/珠之间的中间矢量层。`back` 会沉到不透明底 tile 之下 ⇒ 不能用。
    overTiles: true,
  });
}

/**
 * **live 孔底 + 孔环**（[WXG-T-220] 烘焙臂「六裁」与 [用户 2026-10-05] 托盘 tint 臂共用）。
 *
 * 尺与墨的**单一真源**：孔半径 = `size × BEAD_CARD.holeRatio / 2`（真透区），
 * 底 = 端点族 `pit(fillIdx)`，环 = 端点族 `hole(ringIdx)`，线宽 1dp 绝对。
 * ⛔ 不在调用侧重推端点公式（K-042），⛔ 不新增第二把尺子。
 */
function drawLiveHole(
  builder: RenderModelBuilder,
  x: number,
  y: number,
  size: number,
  inks: BeadInks,
  fillIdx: number,
  ringIdx: number,
): void {
  const holeR = Math.round((size * BEAD_CARD.holeRatio) / 2);
  const holeLw = BEAD_CARD.holeStrokeWidthPx; // 1dp 绝对，与 facet-4 层集同源（用户 2026-09-28 裁决）
  builder.circle(x, y, holeR, { fill: endpointOf(inks, fillIdx).pit });
  builder.circle(x, y, holeR + holeLw, { stroke: endpointOf(inks, ringIdx).hole, lineWidth: holeLw });
}
// #endregion

// #region bead-drawing 珠体绘制
export function drawFilledBead(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  options: FilledBeadOptions = {},
): void {
  const outer = options.size ?? BEAD_CELL;
  const lift = options.lift ?? 0;
  const liftX = options.liftX ?? 0;
  const x = cx + liftX;
  const y = cy + lift;
  /**
   * §5 抬起的高度参量：`lift` 归一化到「**当前档的一次完整抬起**」。
   * 负 `lift` 不视为「陷下去」⇒ 钳到 0（当前无调用方传负值，防误用）。
   *
   * ⚠ **分母随档等比**（`liftRef × outer / BEAD_CELL`，与下方 `inset` 同一条归一通道）：
   *   `liftRef` 是静息档（`BEAD_CELL`）基准，而调用侧的 `lift` 已按 `view-model::liftScale`
   *   缩过 ⇒ 分母若仍取静息值，胀档下 `liftT` 会 > 1 ⇒ 放大通道超发（z=3 实算：`liftScaleGain`
   *   4% → 12%，越过 C5「scale 峰值合计 < 1.12」前提，且「珠—影」间隙占格径比例由 0.0787
   *   掉到 0.0493 = 各档不同形）。归一后 `liftT` = 进格比例（[0,1]），**各档自相似**；
   *   `Math.min(1, ·)` 再把 C5 峰值前提在任何档钉住（恒等档取值逐位不变：`6×30/(6×30) = 1`）。
   *
   * ⚠ 对照臂 `bead-styles/legacy-ten.ts` 内的同名算式**不改**（“逐字封入、函数体一行未改”
   *   就是回退阀的定义）⇒ 它的四条通道在胀档仍按静息档归一，差异只在对照臂可见，登记于此。
   */
  const liftT = Math.min(1, (Math.max(0, lift) * BEAD_CELL) / (BEAD_CARD.liftRef * outer));
  // 珠体四边内缩，露出四周的 B0 底图（= 该格目标色）；无目标色（托盘珠）保持满幅。
  // ⚠ **inset 随格径等比**（WXG-T-169 zoom 上线后的裁定更替，替 ADR-0015 C-5「保持绝对」）：
  //   旧实现吃绝对 4px ⇒ 珠/底图比例随 zoom 漂移（珠面/格距 = (30z−8)/32z：zoom 1 = 68.8%，
  //   大盘 fit 档 z ≈ 0.6 只剩 52% ⇒ 「缩小时豆子比背景小很多」）。`outer/BEAD_CELL` 归一后
  //   静息档恒 = 4（逐字节不变），且珠面恒为格径
  //   73.3% ⇒ 比例锁死；`FACE_MIN` 护栏因此在比例制下永不触发（保持「预留未启用」）。
  // G1：`scale` **只作用珠体**（见 `FilledBeadOptions.scale` 的层序死结论禁令）。
  // EP11-S5：内缩**基准**可由豆径档覆写（`drawInset`），等比通道本身不变（ADR-0023 DEC-7）。
  const inset =
    options.targetColorIdx !== undefined
      ? ((options.drawInset ?? BEAD_DRAW_INSET) * outer) / BEAD_CELL
      : 0;
  const size = (outer - inset * 2) * (options.scale ?? 1) * (1 + BEAD_CARD.liftScaleGain * liftT);

  // ── [WXG-T-226 EP12-S2 / ADR-0029] tint 臂分流（**自上而下，命中即返回**）────
  // 臂序：① tint 臂 → ② 烘焙臂（历史归档臂，代码一行不改）→ ③ 矢量臂（逐字节 = 今日）。
  // 注入点与既有 `_bakeRuntime` **并列同型**（`setBeadTintRuntime(undefined)` = tint 臂不存在）。
  // 白名单未命中（风格未定稿 / 档未烘 / 未注入）⇒ 落 ②/③ ⇒ **矢量臂逐字节不变**（V-5 绿线锚）。
  const tintStyleId = options.styleId ?? DEFAULT_BEAD_STYLE_ID;
  // EP12-B4：`allowTint?.() ?? true` = 未实现该方法 ⇒ 永不回退（阈值 `[待真机]`，默认阀闭合）。
  //
  // **[S5′-4 · 2026-10-05]** 托盘珠**不再**被 `trayZone` 拦：面板底与白瓷内阴影已经 `back`
  // 图元沉到 blit 之下（`ADR-0030 §5.6`）⇒ 珠走 sprite 不会再被自家面板盖掉。
  // 历史：本条门曾在 S5′-3 后置过（当时只有一层 blit 在 `Graphics` 之下 ⇒ 托盘只剩珠的接触影）。
  //
  // ⚠ `hideHole` 的例外（WXG-T-226 接线批，用户 2026-10-03 裁「甲」）：`hideHole` 是**烘焙臂**
  // 的遗产（烘焙纹理自带孔 ⇒ 小豆无孔时不能贴）。而 tint 臂的 `holeless` 档 mask **本身就是
  // 无孔珠** ⇒ 若一并被 `hideHole` 拦住，`bead-holeless-tint-128-mask.png` 这张**定稿资产
  // 永远没有消费者**（实测接线时才发现：view-model 的小豆档同时传 `hideHole` + `holeless`）。
  const tintHoleOk = !options.hideHole || options.maskGauge === 'holeless';
  if (_tintRuntime !== undefined && !_baking && tintHoleOk
    && options.maskGauge !== undefined
    && options.forceVector !== true
    && (_tintRuntime.allowTint?.() ?? true)) {
    const maskId = _tintRuntime.getMaskId('bead', options.maskGauge, tintStyleId);
    if (maskId !== undefined) {
      const inks = options.inks ?? DEMO_BEAD_INKS;
      // tint 合成基色 = 珠的**本色**（端点族的 `base`），⛔ 不是 `edge/pit/lit` 派生色。
      // ⚠ **必须取 `colorIdx`（珠色），⛔ 不是 `targetColorIdx`**（WXG-T-226 接线批修正）：
      // 矢量臂 `facet-4.ts:151` 的层集用 `endpointOf(inks, colorIdx)` = **珠色**；
      // 而错位/交换态（`beads-game.ts:2290` 的 `beadColorIdx !== colorIdx`）真实存在
      // ⇒ 取 targetColorIdx 会让**两臂渲出不同颜色**（实测逐扇 ΔE ≈ 52，2026-10-03）。
      // `[ADR-0029 §8.2]` 具象化在效果模块（`tintFx` / `tintFxDim`），⛔ 不在 beads 手写 `{ base }` 字面量。
      // [WXG-T-1146 → WXG-T-1172] Focus Dim：非目标珠退让改走 `fx.dim` 乘暗
      //（同 tile 一条调制腿；⛔ 乘暗色不入 `fx.base`，图集键数锁死在色数×2）。
      // [WXG-T-1169] 飞行珠 blit 打 `fx.flight` 标记（tintFx 每珠新建对象 ⇒ 零跨珠泄漏；飞行珠恒 dimMix=0）。
      tintBlitOpts.fx = options.flight === true
        ? Object.assign(tintFx(beadColorOf(inks, colorIdx)), { flight: 1 })
        : focusDimFx(beadColorOf(inks, colorIdx), options.dimMix);
      // `[WXG-T-1122]` 抬起放大补回位图臂：mask 有透明留白，整帧放 4% 才等于珠面放 4%。
      // ⛔ 只吃 `liftT` 通道；`options.scale`（pop/wave/denied）仍不入 blit（旧口径不变）。
      // `[WXG-T-1285 · spec §3.5]` J1-1 非均匀挤压：`scaleX/scaleY` 直乘 blit 宽高
      //（`w = tintOuter × scaleX, h = tintOuter × scaleY`，居中）；双双缺省 1 时
      // `tintW === tintH === tintOuter` ⇒ 与旧码逐字节一致（静态帧零漂移）。
      // ⚠ 矢量臂**不消费**本字段（spec 明文「矢量臂不动」）。
      const tintOuter = outer * (1 + BEAD_CARD.liftScaleGain * liftT);
      const tintW = tintOuter * (options.scaleX ?? 1);
      const tintH = tintOuter * (options.scaleY ?? 1);
      // [WXG-T-1177] 孔渐缩双 blit α 交叉淡变：仅 hideHole + holeless + 0<melt<1 窗内；
      // 窗外出数与今日逐字节相同（图集键零新增，holed/holeless 均既有定稿 mask）。
      const meltT = options.melt ?? 0;
      if (options.maskGauge === 'holeless' && options.hideHole === true
        && meltT > 0 && meltT < 1) {
        const holedId = _tintRuntime.getMaskId('bead', 'holed', tintStyleId);
        if (holedId !== undefined) {
          // fx 同值（演出期 dimMix=0）；holed 先垫底、holeless 后覆盖，α 和恒 1。
          tintBlitOpts.alpha = 1 - meltT;
          builder.blit(holedId, x - tintW / 2, y - tintH / 2, tintW, tintH, tintBlitOpts);
          tintBlitOpts.alpha = meltT;
          builder.blit(maskId, x - tintW / 2, y - tintH / 2, tintW, tintH, tintBlitOpts);
          tintBlitOpts.alpha = undefined; // 复用槽严格复位，⛔ 跨格泄漏
          return;
        }
        // holed mask 缺失 ⇒ 优雅降级今日单 holeless blit（继续走下方原路径）。
      }
      builder.blit(maskId, x - tintW / 2, y - tintH / 2, tintW, tintH, tintBlitOpts);
      tintBlitOpts.alpha = undefined; // 复用槽严格复位，⛔ 跨格泄漏
      /**
       * **DEC-2 · 孔底口径（孔区真透）**：tint 臂下默认**不画 live `pit` circle / 孔环**
       * —— 孔的 ⌀12 真透由 mask 的 B 通道自带（+0.5dp 羽化）⇒ 透出下层 **B0 tile**
       * （本格 `edge = mix(base, −0.30)` = 0.70×目标色），与 studio 定稿 v1.1 结构同构。
       *
       * ⚠ 这是**渲染臂差异**，**不是** §3 冻结常量变更（ADR-0029 DEC-2 已说明为何不动
       * `systems-index §3`）。⚠ 现役 K3 判据文本（「孔底透出目标色 `pit`」）在 tint 臂下
       * **不再逐字成立** ⇒ 判据改写交 WXG-T-230 / T-228，**本 ADR 与本实现不代改判据**。
       */
      return;
    }
  }

  // ── [WXG-T-220 / ADR-0025] 烘焙臂分流 ─────────────────────────────────
  // 运行时已注入 + 不隐藏孔 ⇒ 走烘焙臂（blit + live 孔 circle），跳过风格层集。
  // 矢量臂永不删除（铁律）：`_bakeRuntime` 为 undefined 时恒走矢量路径。
  if (_bakeRuntime && !_baking && !options.hideHole) {
    const styleId = options.styleId ?? DEFAULT_BEAD_STYLE_ID;
    const inks = options.inks ?? DEMO_BEAD_INKS;
    _baking = true;
    let texId: string;
    try {
      texId = _bakeRuntime.getTextureId(styleId, colorIdx, BAKE_CANONICAL_SIZE);
    } finally {
      _baking = false;
    }
    // blit 珠体（纹理含透明角，blit 以 outer 为边长 ⇒ 透明区自然露出 B0 底图）。
    // ⚠ 无 `tint`（位图成品路线）：blit 的第 6 参已改选项对象（方案件 §3.3 选项 B），
    // **不传 opts ⇒ `alpha`/`tint` 字段均不落 `JSON.stringify`** ⇒ 既有断言与 seal 基准零漂移。
    builder.blit(texId, x - outer / 2, y - outer / 2, outer, outer);
    // 孔不入烘焙（ADR-0025 DEC-3）：始终 live，K3 孔透目标色；孔边线 = 族墨 `hole`（三裁）。
    // **六裁（用户 2026-09-28：「孔径 = 真透的区域」）**：拆两枚——孔底 pit（r = 真透，先画）
    // + 孔环 stroke-only（中心线 = 真透 r + 边线宽，后画；环外扩吃珠面）⇒ 与 facet-4 层集几何/序同构。
    drawLiveHole(builder, x, y, size, inks, options.targetColorIdx ?? colorIdx, colorIdx);
    return;
  }

  styleInput.inks = options.inks ?? DEMO_BEAD_INKS;
  styleInput.colorIdx = colorIdx;
  styleInput.targetColorIdx = options.targetColorIdx;
  styleInput.size = size;
  // G4 波浪降档 / ADR-0017 zoom LOD：通道**照原样透传**给风格（值 = `WAVE_BEAD_LOD_LAYERS`
  // 或 `ZOOM_LOD_LAYERS`，由调用侧选，本函数不判阈值、不换算）。
  // facet-4 = 6 命令 / 0 真 α ≤ 7 ⇒ 对本风格是**结构性 no-op**，由判据正面钉住
  // （「传 lodLayers ⇒ 输出与不传逐字节等值」）；真正的降档语义仍在 legacy-ten 臂。
  styleInput.lodLayers = options.lodLayers;
  // EP11-S5 **换肤路径**：按 `styleId` 查 registry 取层集（不传 / 未注册 ⇒ 默认档）。
  // `styleById` = 预建 `Map.get` ⇒ 每珠一次查表仍零分配（C2）；⛔ 不用 `registeredStyleIds()`
  // （它含 `.map`，每次调用一次堆分配）。
  const style =
    options.styleId === undefined || options.styleId === DEFAULT_BEAD_STYLE_ID
      ? DEFAULT_BEAD_STYLE
      : styleById(options.styleId) ?? DEFAULT_BEAD_STYLE;
  const layers = style.beadLayers(styleInput);
  const hideHole = options.hideHole === true;
  // [WXG-T-1177] 孔渐缩窗：0<melt<1 时 hole 层不整颗跳过而是连续缩径；窗外 = 今日二值孔隐。
  const meltV = options.melt ?? 0;
  const meltIn = hideHole && meltV > 0 && meltV < 1;

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    // 小豆档无孔（`assets-spec §7.11`）：按 role 跳过 ⇒ 满豆档（不传本参）命令流逐字节不变。
    if (hideHole && layer.role === 'hole' && !meltIn) continue;
    const alpha = layer.alpha;
    if (layer.kind === 'rect') {
      const radius = layer.radius ?? 0;
      // 描边透传（WXG-T-211-S4 / `assets-spec §7.11.3`）：`fill + stroke` **同路径 = 仍 1 命令**
      // （§7.11 读法②）⇒ 命令数与真 α 计数均不因 stroke 而变。无描边的层传 `undefined`：
      // 两个 renderer 均走 `if (stroke)` 分支 ⇒ 不画；且本仓所有命令比对都经
      // `JSON.stringify`（`bead-style-seal.test.ts::serialize`），**undefined 值不落字段**
      // ⇒ 四棱/`13` 的整帧命令流逐字节不变（seal 基准不受本批影响，正面预期由该测试守）。
      if (alpha === undefined) {
        builder.rect(x + layer.x, y + layer.y, layer.w, layer.h, { fill: layer.fill, radius, stroke: layer.stroke, lineWidth: layer.lineWidth });
      } else {
        builder.rect(x + layer.x, y + layer.y, layer.w, layer.h, { fill: layer.fill, radius, alpha, stroke: layer.stroke, lineWidth: layer.lineWidth });
      }
    } else if (layer.kind === 'circle') {
      // [WXG-T-1177] hole 层缩径在回放层局部算 r（⛔ 不原地写 layer，K-042）；r<0.5 亚像素跳过。
      let r = layer.r;
      if (meltIn && layer.role === 'hole') {
        r = layer.r * (1 - meltV);
        if (r < 0.5) continue;
      }
      if (alpha === undefined) {
        builder.circle(x + layer.cx, y + layer.cy, r, { fill: layer.fill, stroke: layer.stroke, lineWidth: layer.lineWidth });
      } else {
        builder.circle(x + layer.cx, y + layer.cy, r, { fill: layer.fill, alpha, stroke: layer.stroke, lineWidth: layer.lineWidth });
      }
    } else {
      const p = layer.points;
      if (p.length === 6) {
        // 三角快路：既有 6 元组消费方（`13` 对角 / legacy 臂）逐字节不变。
        if (alpha === undefined) {
          builder.polygon3(
            x + p[0], y + p[1], x + p[2], y + p[3], x + p[4], y + p[5],
            { fill: layer.fill },
          );
        } else {
          builder.polygon3(
            x + p[0], y + p[1], x + p[2], y + p[3], x + p[4], y + p[5],
            { fill: layer.fill, alpha },
          );
        }
      } else {
        // N 点扇形（WXG-T-218）：`builder.polygon` 值拷贝进顶点竞技场（ADR-0024 DEC-1），
        // scratch 复用安全；自描边透传（同色，封 AA 缝；§7.11 读法②仍 1 命令）。
        // 平移经模块级 grow 缓冲（热路径零分配；扩容只在首帧/更大风格时发生一次）。
        const n = p.length;
        if (polyWorld.length < n) polyWorld = new Array<number>(n);
        for (let k = 0; k < n; k += 2) {
          polyWorld[k] = x + p[k]!;
          polyWorld[k + 1] = y + p[k + 1]!;
        }
        if (alpha === undefined) {
          // ⚠ `n` 必传：polyWorld = 模块级共享缓冲，length = 高水位 ⇒ 不传则短风格
          //   吃进上一风格残留顶点（handdrawn 24f 暴露的串形 bug，根因修在 builder 第三参）。
          builder.polygon(polyWorld, { fill: layer.fill, stroke: layer.stroke, lineWidth: layer.lineWidth }, n);
        } else {
          builder.polygon(polyWorld, { fill: layer.fill, alpha, stroke: layer.stroke, lineWidth: layer.lineWidth }, n);
        }
      }
    }
  }
}
// #endregion

// #region socket-tint-and-ghost 槽底色与幽灵符号
/**
 * `[WXG-T-226 EP12-S2 / ADR-0029 DEC-5]` `drawEmptySocket` 的 **tint 臂开关**（末位参，缺省 = 全关）。
 *
 * 与 `FilledBeadOptions.maskGauge` 同语义：**不传 ⇒ tint 臂不命中 ⇒ 矢量臂逐字节 = 今日**（V-5）。
 * 另加 `styleId`（格面 mask 的风格白名单键；不传 ⇒ 默认档 `facet-4`）。
 */
export interface EmptySocketTintOptions {
  /** 同 `FilledBeadOptions.maskGauge`：`'holed'` 盘面有孔 / `'holeless'` 小豆。 */
  readonly maskGauge?: BeadMaskGauge;
  /** 风格白名单键；不传 ⇒ `DEFAULT_BEAD_STYLE_ID`。 */
  readonly styleId?: string;
  /**
   * **[WXG-T-237 v4.0]** `true` = 本槽是**托盘槽**（无 per-cell 目标色 ⇒ `base = palette.slot` 中性），
   * 作用是**放宽** `colorIdx` 条件，让托盘空槽也能进 tint 臂。
   *
   * ⚠ 本参曾在 S5′-3 后置为「托盘区 ⇒ tint 臂不命中」的排他标（当时面板底在 `Graphics` 里
   * ⇒ sprite 槽会被自家面板盖住）；**S5′-4 已把面板底改走 `back` 图元通道而推翻**（产物实测
   * 2026-10-05，参 `ADR-0030 §5.6`）⇒ 现回到 v4.0 语义。
   *
   * ⛔ **必须显式传** —— 盘面格缺 `colorIdx` 时也不得误命中（那种误命中会让盘面槽用中性色渲染）。
   * 反向守卫见 `bead-tint-arm.test.ts`。
   */
  readonly trayZone?: boolean;
  /**
   * `[WXG-T-1093 · 用户 2026-11-26 令「槽底走 tint，面板保持压盘面珠」]` 槽底用哪套 mask：
   * - `'cell'`（缺省）= 格面纹理 ⇒ 一块圆角方块（盘面空格用这条）；
   * - `'bead'` = **珠子刻面纹理** ⇒ 空槽读作「一颗无色的珠」，与珠面同构（托盘空槽用这条）。
   * ⛔ 只影响 tint 臂的 mask 取图；矢量臂不变（无纹理可用）。
   */
  readonly maskSpace?: 'cell' | 'bead';
  /**
   * `[WXG-T-1088 · 用户 2026-11-26 点头]` **强制矢量臂**：跳过 tint/blit，走 `layers` 的
   * rect/circle/polygon 命令。
   *
   * 用途 = 托盘整体层序：用户要求「底槽背景盖在珠面上面」⇒ 托盘面板必须提到 `graphics`
   * （blit 之上）才压得住盘面珠；但 `graphics` 会把**托盘自己的珠**（tint 臂 = blit）一起盖住。
   * ⇒ 托盘珠与槽一并 `forceVector`，全套落 `graphics`，层序改由**绘制顺序**决定
   * （面板 → 槽 → 珠 → 槽沿）：既压住盘面珠，又不盖自己的珠。
   * ⚠ 代价：托盘 48 槽由「每槽 1 条 blit」变成十余条矢量命令 ⇒ S3 封箱条数显著增长（按锚重抓）。
   */
  readonly forceVector?: boolean;
  /**
   * `[WXG-T-1096]` 调用方**已在容器外预铺槽底 base rect**（`drawSocketTintBase`）⇒ tint 臂
   * 跳过自带的 `back` 底 rect（否则那 rect 会落全局 back 通道 = 面板之下，槽底再度被盖）。
   * 仅托盘空槽用（盘面 `tilePainted=true` 本就不走这条）。
   */
  readonly tintBasePainted?: boolean;
  /**
   * `[WXG-T-1096 · 用户 2026-11-26 令「有豆子时候，豆底图案不要超过豆子的轮廓」]`
   * mask blit 的独立边长（缺省 = `size`）。有珠槽传珠面尺寸 ⇒ 坑图案全藏珠下（真透露底）、
   * 四周不越珠轮廓；仅 tint 臂消费，矢量臂不读（回退腿维持整槽矢量坑）。
   */
  readonly tintSocketSize?: number;

}

/**
 * `[WXG-T-1096]` **托盘空槽 tint 臂的槽底 base rect**（环带中线几何，单源）：
 * 从 `drawEmptySocket` tint 分支抽出（原先连 `back: true` 一起内联），供 `play-page`
 * 在**托盘容器外**预铺——层序链 = 面板（默认 Graphics）→ 本 rect（默认 Graphics，后画）
 * → 容器 BlitLayerUI 的 mask blit。几何必须与 tint 臂消费的同一份常量
 * （`SOCKET_CARD.tintBaseInset/tintBaseRadius`），⛔ 不得在调用方重推。
 */
export function drawSocketTintBase(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  size: number,
  fill: string,
): void {
  const baseInset = size * SOCKET_CARD.tintBaseInset;
  const baseSize = size - baseInset * 2;
  builder.rect(cx - baseSize / 2, cy - baseSize / 2, baseSize, baseSize, {
    fill,
    radius: size * SOCKET_CARD.tintBaseRadius,
  });
}

/**
 * `[WXG-T-1096]` **托盘空槽 tint 臂当前是否可命中**（供调用方决定要不要预铺槽底 base rect）。
 * 口径 = `drawEmptySocket` tint 命中条件里**与具体格无关**的几条（运行时注入 / 非烘焙 /
 * 放大回退阀）；白名单与 `beadInset` 等逐格条件不在内 ⇒ 极少数「本函数 true 但逐格未命中」
 * 的组合会多画一条被矢量臂整块盖住的底 rect（无害，几何被后者完全覆盖）。
 */
export function socketTintArmActive(): boolean {
  return _tintRuntime !== undefined && !_baking && (_tintRuntime.allowTint?.() ?? true);
}

/**
 * E4 幽灵符号相对 L5 满符号的缩小比例（「同矢量 path 但缩小 80%」）。
 * L5 满符号占 ≈BEAD×0.406，×此比例 → glyph 占 ≈BEAD×0.32（与 §3.8 描述一致）。
 * 几何比例（非 §3 gameplay 常量），与 {@link BEAD_CARD} 同族。
 */
const GHOST_SYMBOL_SCALE = 0.8;

/**
 * E4 幽灵符号：与 L5 同矢量 path、缩至 ≈BEAD×0.32、α `EMPTY_GHOST_ALPHA`
 * （色盲冗余通道，`assets-spec §1.2` 旧 E4 卡）。⛔ 热路径零分配：直调 emitSymbol，
 * 不建中间对象；`colorIdx` 缺省时零动作。
 *
 * **调用面 = `play-page` 的空格分支末**（开关 `snap.ghostSymbol`，默认关）：
 * ⛔ 不挂在 `drawEmptySocket` 内 —— 那条路径在 `tileMerged`（tint 臂合并 B0）时**整条不调**，
 * 挂进去会让「开 tint ⇒ 开关失效」。
 */
export function drawGhostSymbol(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  size: number,
  colorIdx: number | undefined,
  inks: BeadInks,
): void {
  if (colorIdx === undefined) return;
  emitSymbol(
    builder,
    beadSymbol(colorIdx),
    cx,
    cy,
    size * GHOST_SYMBOL_SCALE,
    withAlpha(beadColorOf(inks, colorIdx), EMPTY_GHOST_ALPHA),
  );
}

export function drawEmptySocket(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  palette: BeadsPalette,
  size: number = BEAD_CELL,
  colorIdx?: number,
  inks: BeadInks = DEMO_BEAD_INKS,
  /**
   * B0 底图已由 `drawTargetTile` 画过 ⇒ 跳过本函数自带的亮 `base` 外块（v1.5-r8）。
   * 网格空格传 true；托盘空槽（无 `colorIdx`）保持 false，自己带底。
   */
  tilePainted = false,
  /**
   * **同格「有豆时」的珠体内缩基准**（`BEAD_DRAW_INSET` / `_SMALL`，与 `drawFilledBead`
   * 的 `drawInset` 同口径；不传 = 0 = 无珠可对照的托盘槽）。
   *
   * ⚠ **用户裁定 2026-09-26（WXG-T-214 补）：豆坑恒比豆子小一圈，有豆时看不到豆坑。**
   * 旧实现把坑画在**格径**（`snap.gridCell` = 30）上，而珠体绘制边长只有
   * `30 − 2×4 = 22` ⇒ 空槽的暗块（坑底 26.4）**比珠体还大**，有豆/无豆根本不是一张图，
   * 「豆 vs 底图」的边界被一个比豆还大的坑抢读（旧 v1.5-r8 的「一张图」目标直接落空）。
   * 本参使坑外廓从**珠体绘制边长**再退一圈 ⇒ 珠落下时把坑整块盖住（几何上恒被覆盖）。
   *
   * ⚠ **2026-09-28 补裁「坑底边与珠面描边对齐」**：盘面格（`beadInset > 0`）退圈改 **0**
   * ⇒ 坑外沿与珠面轮廓**重合**（见函数体注，覆盖能力由 PLATE 满铺承担）；
   * `beadInset = 0` 的托盘槽仍退一圈。
   */
  beadInset = 0,
  /** `[WXG-T-226 EP12-S2]` tint 臂开关（末位参，**缺省 = 全关** ⇒ 矢量臂逐字节不变）。 */
  options: EmptySocketTintOptions = {},
): void {
  /**
   * 珠体绘制边长（与 `drawFilledBead` 同尺，含 zoom 与豆径档 ⇒ 大盘/小豆档自动跟随）：
   * `size − 2×(beadInset × size / BEAD_CELL)`。
   * ⚠ **2026-09-28 裁定后「坑 ⊂ 珠」的承载方式变了**：盘面格坑**外沿与珠面轮廓重合**
   * （不再靠内缩留出空隙），仍被珠整块盖住的原因是 `PLATE` 为满铺不透明 rect，
   * 而非包围盒更小 ⇒ 判据已改为「外沿对齐 + 坑底 ⊂ 珠」，⛔ 别再按旧口径写断言。
   */
  const beadFace = size - (beadInset * size) / BEAD_CELL * 2;
  /**
   * **坑外廓（用户 2026-09-28 裁定「坑底边与珠面描边对齐」）**：
   * 盘面格（`beadInset > 0`）**退 0** ⇒ 坑外沿 = 珠面轮廓。珠落下时 `PLATE` 是
   * 满铺不透明 rect ⇒ 坑仍被**整块盖住**，「有豆/无豆一张图」不变；
   * J3 判据口径随本裁由「包围盒严格小于」改为「外沿对齐 + 坑底 ⊂ 珠」（见测试）。
   * 托盘槽（`beadInset = 0`，无珠对照，且 `TRAY_BEAD_SIZE 44 < TRAY_SLOT 48`）
   * **仍退一圈**——否则坑 = 整槽，珠反而盖不住坑。
   */
  const relief = beadInset > 0 ? 0 : Math.max(BEAD_CARD.minStroke, size * SOCKET_CARD.relief);
  const s = Math.max(BEAD_CARD.minStroke * 2, beadFace - relief * 2);
  // [WXG-T-261 · 2026-10-06 用户裁「托盘槽底更深一些」，同日二批续裁「#BCC2CB 仍太浅 ⇒ 深灰」]
  // 中性锚由 `trayZone` 分流：
  // 托盘落 `palette.traySlot`（#4A5060），盘面空格仍落 `palette.slot`（#F7F6FB）。
  // ⚠ 本值**同时**是 `base`（tint 臂的唯一着色入口）与中性 ramp 的锚 ⇒ 槽底与受光缘/坑底
  // 仍是一条式派生，⛔ 不是两套色阶。
  const slotFill = options.trayZone === true ? palette.traySlot : palette.slot;
  const base = colorIdx === undefined ? slotFill : beadColorOf(inks, colorIdx);
  const endpoints = colorIdx === undefined ? neutralEndpoints(slotFill) : endpointOf(inks, colorIdx);

  // ── [WXG-T-226 EP12-S2 / ADR-0029 DEC-5] tint 臂（格面）─────────────────
  // 命中条件（三条**同时**成立，缺一即矢量回退）：
  //  ① 已注入 tint 运行时且白名单命中（`getMaskId` 返回非 undefined）；
  //  ② `beadInset > 0` = **有珠可盖的格/槽**（托盘 v4.0 起也传 `BEAD_DRAW_INSET` ⇒ 同尺）；
  //  ③ 非烘焙递归（`_baking`）。
  // 命中 ⇒ **1 条 blit**（格面 mask 自带槽口 3dp 斜面 + 槽底 + 格外），跳过 4 内阴影 + 2 明暗线。
  // B0 底图 rect 由**调用方**画（mask 是格径 30dp、B0 是 pitch 32dp 满铺 ⇒ 缝隙与孔底都靠 B0）。
  if (
    _tintRuntime !== undefined &&
    !_baking &&
    beadInset > 0 &&
    // [WXG-T-237 v4.0 · **S5′-4 恢复**] 托盘空槽无 per-cell 目标色 ⇒ `colorIdx` 缺位，
    // 靠显式 `trayZone` 放宽（落 `base = palette.slot` 中性）。中间一批曾因「面板底在
    // `Graphics`」把托盘区整个收回矢量；S5′-4 给面板底开了 `back` 通道 ⇒ 那两条门已拆。
    (colorIdx !== undefined || options.trayZone === true) &&
    options.maskGauge !== undefined &&
    // `[WXG-T-1096]` 补上 `forceVector` 消费（T-1088 起意图如此但本函数一直没读它 ⇒
    // 有珠槽 socket 意外走 tint 落全局 blit 被面板盖住；现在显式强制即回矢量臂）。
    options.forceVector !== true &&
    // EP12-B4：与 `drawFilledBead` 同一道放大回退阀（格面 mask 同样是 128px 定档纹理，
    // ⛔ 放大时必须一并回退，否则出现「珠回退了、格没退」的不一致）。
    (_tintRuntime.allowTint?.() ?? true)
  ) {
    const cellStyleId = options.styleId ?? DEFAULT_BEAD_STYLE_ID;
    const maskId = _tintRuntime.getMaskId(options.maskSpace ?? 'cell', options.maskGauge, cellStyleId);
    if (maskId !== undefined) {
      // [WXG-T-261 三批 · 2026-10-06 用户报「槽底没有变化，只有槽边缘的阴影在加深」] 确诊：格 mask 内部
      // `shape`(B 通道)=0 ⇒ tint blit **只着色槽口斜面环**，槽底面全透明。盘面 `tilePainted=true`
      // 有 B0 垫底 ⇒ 槽底读 B0，无病灶；托盘无 B0，而本分支此前 early-return 把「自带亮底」rect
      // 一并跳过 ⇒ 槽底透出托盘面板白瓷 ⇒ `traySlot` 改多深都只作用在边缘环上。
      // ⇒ 命中且**无底 tile** 时先铺一条底 rect 再 blit（盘面 tilePainted=true 路径与矢量臂逐字节不变 ⇒ 封箱零扰动）。
      // [WXG-T-261 四批 · 用户裁「托盘槽轮廓外不要有颜色」] 三批补的是**全格径** rect ⇒ 环外沿外露出一圈色带。
      // 底边改走**环带中线**（`SOCKET_CARD.tintBaseInset/tintBaseRadius`，实量值）= 轮廓外零色、环整幅覆盖底边。
      // `[WXG-T-1096]` 托盘空槽改由调用方在容器外预铺（`tintBasePainted` ⇒ 本分支跳过）：
      // 容器化后本函数若在容器内画矢量 rect，会落容器 Graphics 通道（blit 之上）盖住自己的 mask。
      if (!tilePainted && options.tintBasePainted !== true) {
        drawSocketTintBase(builder, cx, cy, size, base);
      }
      tintBlitOpts.fx = tintFx(base);
      tintBlitOpts.alpha = undefined; // `[WXG-T-1154]` 本臂无退让语义：显式复位防复用槽串味
      // `[WXG-T-1096]` `tintSocketSize`：mask blit 的独立边长（缺省 = `size`）。有珠槽传
      // **珠面尺寸**（豆底图案 ≤ 珠轮廓，用户 2026-11-26 令）——坑（图案）全藏在珠下，
      // 只从珠孔真透处露出；空槽不传 ⇒ 满槽尺寸直显豆底图案。
      const blitSize = options.tintSocketSize ?? size;
      builder.blit(maskId, cx - blitSize / 2, cy - blitSize / 2, blitSize, blitSize, tintBlitOpts);
      return;
    }
  }

  // B0 已铺 ⇒ 不再刷亮 `base`（否则“有豆/无豆”又是两张图）。零新 hex。
  // 托盘槽的「大底」= 槽体本身（不是坑）⇒ 仍按 `size` 画，不随坑缩小。
  if (!tilePainted) {
    builder.rect(cx - size / 2, cy - size / 2, size, size, {
      fill: base,
      radius: Math.round(size * BEAD_CARD.radius),
    });
  }

  /**
   * **槽内一周内阴影（替代 S1 暗缘框；用户 2026-09-28 裁定「槽不做描边，增加内边阴影」）**：
   * 4 枚同心圆角矩形**由大到小**依次 fill（后画的覆盖内部）⇒ 每层只留外沿 1 dp 的环，
   * 形成 `shadeOuter −0.80` → `shadeMid −0.68` → `hole −0.58` → 中心坑底 `pit −0.44`
   * 的**由外向内递减实色阶梯**；圆角同层递减 `step` ⇒ 圆角处带宽恒 1 dp
   * （同 `facet-4` 扇形内缩的 `rc` 递减口径）。
   * ⛔ 每层只居暗端、零真 α ⇒ ADR-0028 §2.1 的 d 通道（`base·d`）天然可表达。
   * ⛔ 热路径零分配：4 次直调，不建数组。
   */
  const step = SOCKET_CARD.innerShadeStepDp;
  const r0 = Math.round(s * BEAD_CARD.radius);
  builder.rect(cx - s / 2, cy - s / 2, s, s, { fill: endpoints.shadeOuter, radius: r0 });
  const s1 = s - step * 2;
  builder.rect(cx - s1 / 2, cy - s1 / 2, s1, s1, {
    fill: endpoints.shadeMid,
    radius: Math.max(0, r0 - step),
  });
  const s2 = s1 - step * 2;
  builder.rect(cx - s2 / 2, cy - s2 / 2, s2, s2, {
    fill: endpoints.hole,
    radius: Math.max(0, r0 - step * 2),
  });
  const s3 = s2 - step * 2;
  const left3 = cx - s3 / 2;
  const bottom3 = cy - s3 / 2;
  builder.rect(left3, bottom3, s3, s3, {
    fill: endpoints.pit,
    radius: Math.max(0, r0 - step * 3),
  });

  // S3 上内缘内阴影线（暗，凹感上半）。
  // ⚠ **WXG-T-211-B1 / EP11-S1（P0 换向修复，assets-spec §7.11.7-D2）**：设计空间 y 向上，
  // 旧码把暗线画在 `bottom + inset`（下缘）、亮线画在 `bottom + size − inset`（上缘）
  // ⇒ 凹槽与珠体**同向**、§1.9.4 通道 2（空/珠区分主轴）失活；两线 y 已对调为
  // **暗上亮下**，方向由 `tests/bead-render.test.ts` TC-SKT-01 的 `y_dark > y_lit` 锁死
  // （旧墨色断言拦不住换向，K-035/K-060）。
  // ⚠ **墨档随本裁改 `hole`（−0.58）**：旧档（`pit` / 中性 `edge`）是相对「B0 底图 / 旧坑底」
  // 选的；本裁后两线画在**中心坑底 `pit`（−0.44）**内 ⇒ 沿用旧档会与它同色或更浅，
  // 暗线反而读作亮线、凹感方向反掉。取 `hole` = 比中心坑底深一档 ⇒ 「上暗」在
  // 目标色 / 中性 `slot` 两种口径下都成立，且 `tilePainted` 分叉随之删除。
  const inset = s3 * SOCKET_CARD.pitInset;
  const shadeWidth = Math.max(BEAD_CARD.minStroke, s3 * SOCKET_CARD.shadeWidth);
  builder.line(
    left3 + inset,
    bottom3 + s3 - inset,
    left3 + s3 - inset,
    bottom3 + s3 - inset,
    endpoints.hole,
    shadeWidth,
  );

  // S4 下内缘受光亮线（亮，凹感下半）。
  builder.line(
    left3 + inset,
    bottom3 + inset,
    left3 + s3 - inset,
    bottom3 + inset,
    endpoints.lit,
    Math.max(BEAD_CARD.minStroke, s3 * SOCKET_CARD.litWidth),
  );
}
// #endregion

// #region locked-and-state-ring 锁定珠与状态环
/**
 * 无目标色槽（盘面空格 / 托盘槽）的中性端点：由**中性槽底色 `fill`** 推导（非珠色预烘焙表）。
 * [WXG-T-261] 参数化而非写死 `palette.slot` ⇒ 托盘档只换一个锚，色阶系数不动。
 */
function neutralEndpoints(fill: string): {
  edge: string;
  pit: string;
  lit: string;
  hole: string;
  shadeOuter: string;
  shadeMid: string;
} {
  return {
    edge: mix(fill, -SOCKET_EDGE_DARK_MIX),
    pit: mix(fill, -(SOCKET_EDGE_DARK_MIX + SOCKET_PIT_DARKEN)),
    lit: mix(fill, SOCKET_LIT_MIX),
    hole: mix(fill, -BEAD_HOLE_STROKE_MIX),
    shadeOuter: mix(fill, -SOCKET_SHADE_OUTER_MIX),
    shadeMid: mix(fill, -SOCKET_SHADE_MID_MIX),
  };
}

/**
 * Draw a `locked` bead (§1.2): flat locked fill + 45° hatch, **no highlight and no
 * symbol** — the pattern's decoration must not compete with real beads.
 *
 * Note: §1.2 specifies the body as `mix(base, 灰紫 B9B4CC, 0.60)`, but a locked cell
 * carries `colorIdx = 0` (`entities/grid.ts` — `x`/`.` have no colour), so no
 * `base` exists to mix. `palette.locked` is used instead; the mismatch is
 * registered in the ledger rather than papered over with an invented base colour.
 */
export function drawLockedBead(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  palette: BeadsPalette,
  size: number = BEAD_CELL,
  /** 叉线宽（盘面恒 2；`[WXG-T-623]` 缩略图按小尺度传 1，⛔ 不改盘面默认值）。 */
  lineWidth: number = 2,
): void {
  const left = cx - size / 2;
  const bottom = cy - size / 2;
  const inset = size * 0.16;
  builder.rect(left, bottom, size, size, {
    fill: palette.locked,
    radius: Math.round(size * BEAD_CARD.radius),
  });
  const hatch = withAlpha(palette.background, 0.9);
  builder.line(left + inset, bottom + inset, left + size - inset, bottom + size - inset, hatch, lineWidth);
  builder.line(left + size - inset, bottom + inset, left + inset, bottom + size - inset, hatch, lineWidth);
}

/** L0 shadow opacity for a selected bead (§1.2 selected row). */
export const SELECTED_SHADOW_ALPHA = BEAD_SHADOW_ALPHA_SELECTED;

/**
 * §1.2 状态外描边环（`hint` 蓝 / `wrong` danger 复用）：圆角矩形、**只描边不填充**
 * → 中心透明，露出下层（目标色底 / 已填珠）。`alpha` 承载呼吸/闪灼相位。
 */
export function drawStateRing(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  size: number,
  stroke: string,
  alpha = 1,
  lineWidth = 2,
): void {
  const radius = Math.round(size * BEAD_CARD.radius);
  builder.rect(cx - size / 2, cy - size / 2, size, size, {
    stroke,
    lineWidth,
    radius,
    alpha,
  });
}
// #endregion
