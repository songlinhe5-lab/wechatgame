/**
 * 珠体与槽的**几何尺子** + **层集回放器**（`assets-spec.md §1.1/§1.2` ·
 * `bead-visual-style-spec §7.11.1` · EP11-S3 转正）
 * ─────────────────────────────────────────────────────────────────────────
 * **Wave F4b 切片后本文件 = 薄宿主**（WXG-T-1405，纯搬迁零行为改动）：
 *  · 实现体住 `view/bead-render/`：`types.ts`（纯类型契约）、`primitives.ts`
 *    （包络/底图/调试轮廓/抬影/锁定珠/状态环）、`filled-bead.ts`（填充珠三臂）、
 *    `empty-socket.ts`（空槽/槽底/幽灵符号）。
 *  · 本文件持有**模块级单态运行时**（`runtimeCtx` = 拆分前的 `_bakeRuntime` /
 *    `_baking` / `_tintRuntime` / `tintBlitOpts` 四槽，预分配、零每格分配）与
 *    运行时句柄工厂，经 `runtimeCtx` 引用透传至各子片。
 *  · 全部 24 项既有导出 + `BEAD_CARD` / `TRAY_BEAD_SIZE` 再导出（L97/L108 旧位）
 *    在本文件显式转发，公共签名与命令流逐字节不变（`ui-golden` / `bead-style-seal` 守）。
 *
 * 分工沿革（EP11-S3，§12.9 步 3）：`drawFilledBead` = 算尺 →
 * `DEFAULT_BEAD_STYLE.beadLayers(...)` → 逐层回放（真源在 `bead-styles/`）；旧十层已
 * 逐字封入 `bead-styles/legacy-ten.ts`（对照验收基准 + S7 真机回评前回退阀，⛔ 不进
 * registry、不进玩家可选池）。
 *
 * Everything here is a **pure function of its arguments**: it reads no game state
 * and returns nothing (control-manifest L5) — testable by command inspection alone
 * (`tests/bead-render.test.ts`).
 *
 * Geometry is expressed as **ratios of the bead edge** (64px reference frame,
 * §1.1): `BEAD_CELL = PITCH − GAP = 30` on the board, `TRAY_BEAD_SIZE = 44` in the
 * tray. ⚠ v1.57（WXG-T-207-A）渲染基尺 50/52 → 30/32：比率制量一个都不用改，绝对像素量
 * 只有 `minStroke`（不缩）与 `BEAD_DRAW_INSET`（zoom 后按 `outer/BEAD_CELL` 等比缩放）。
 * ⚠ 「比率制 ⇒ 观感等比」是推论不是实测（`minStroke = 2` 地板钳位），已登记
 * `[待林绘澄/真机]`，`assets-spec §1.10.3`；四棱转正后盘上珠不再有 line 图元。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { BakeLru, BAKE_SCHEMA_VERSION, maskTileSourceId, type BakeSurface, type BakeKeyInputs } from '@wxgame/framework';
import { tintMaskId, tintTileMaskId } from './bead-tint-mask.js';
import { BEAD_CELL, BEAD_PITCH } from '../config/tuning/board-grid.js';
import { DEMO_BEAD_INKS, type BeadInks, type BeadsPalette } from './palette.js';
import {
  drawTargetTileImpl,
} from './bead-render/primitives.js';
import { drawFilledBeadImpl } from './bead-render/filled-bead.js';
import {
  drawEmptySocketImpl,
  socketTintArmActiveImpl,
} from './bead-render/empty-socket.js';
import type {
  BeadBakeRuntime,
  BeadRenderRuntimeCtx,
  BeadTintRuntime,
  FilledBeadOptions,
  TargetTileOptions,
  EmptySocketTintOptions,
} from './bead-render/types.js';

// #region reexport 再导出与显式转发
/**
 * 珠参数卡 —— 真源已上移 `config/tuning.ts`（v1.57 `TRAY_BEAD_SIZE` 判例 + §12.2 C4
 * 「系数只准住 tuning」；WXG-T-211-S3 核销）。动因 = 风格模块需要 `radius` / `holeRatio`，
 * 而它们原先住在本文件 ⇒ `registry.ts` 反向 import 即成**循环依赖**。
 * 本行保持**再导出**（保留旧 import 路径，不拆 `tests/*` 与 `view-model` 消费者）。
 */
export { BEAD_CARD } from '../config/tuning/bead-style.js';

/**
 * Tray bead edge — §3.4 `TRAY_SLOT − 4`。真源已上移 `config/tuning.ts`（v1.57
 * WXG-T-207-A，K-012 补漏；其中「4」= 槽内单边内缩 2px 为未标定绝对值 `[待林绘澄]`）。
 * 本行降为**再导出**，不得在此重算公式。
 */
export { TRAY_BEAD_SIZE } from '../config/tuning/board-tray.js';

export type {
  BeadBakeRuntime,
  BeadTintRuntime,
  FilledBeadOptions,
  FillPopEnvelope,
  TargetTileOptions,
  EmptySocketTintOptions,
  BeadRenderRuntimeCtx,
} from './bead-render/types.js';

// 零运行时状态的基元：直接转发（默认参数随实现住在子片）。
export {
  fillPopEnvelope,
  drawDebugCellOutline,
  drawLiftBeadShadow,
  drawLockedBead,
  SELECTED_SHADOW_ALPHA,
  drawStateRing,
} from './bead-render/primitives.js';
export { drawGhostSymbol } from './bead-render/empty-socket.js';
export { drawSocketTintBaseImpl as drawSocketTintBase } from './bead-render/empty-socket.js';
// #endregion

// #region runtime-state 运行时单态（宿主持有，子片经引用读写）
/**
 * 模块级运行时四槽（= 拆分前的 `_bakeRuntime` / `_baking` / `_tintRuntime` /
 * `tintBlitOpts`，语义逐字不变）：
 *  · `bakeRuntime` 默认 `undefined` = 烘焙臂未启用，走矢量臂；
 *  · `baking` = re-entrancy guard（recipe 回调 `drawFilledBead` 必须走矢量臂，否则无限递归）；
 *  · `tintRuntime` 默认 `undefined` = tint 臂未启用（**绿线锚 V-5**）；
 *  · `tintBlitOpts` = 热路径 blit 选项复用槽（C2 零分配：`blit` 的选项对象**每珠每帧复用**
 *    同一枚，⛔ 不在 `drawFilledBead` 内新建字面量）。`[WXG-T-226 / ADR-0029 §8.2]`
 *    `fx` 的值本身每次新建（`tintFx()` 返回小对象）⇒ 那一次分配发生在色变化时才合理；
 *    本槽只解决「选项壳」复用。`[WXG-T-1146 → WXG-T-1172]` Focus Dim 退让改走 `fx.dim`
 *    乘暗（合成结果 × (1−dim)，形状透明度不动 ⇒ 格底不透出），本槽不再写 `alpha`。
 *    ⚠ 复用对象 ⇒ 每个写入点 blit 后**必须复位 `undefined`**，严禁跨格串味。
 */
const runtimeCtx: BeadRenderRuntimeCtx = {
  bakeRuntime: undefined,
  baking: false,
  tintRuntime: undefined,
  tintBlitOpts: { fx: {} },
};

/**
 * 注入烘焙运行时（适配层调用一次）。传 `undefined` 即关闭烘焙臂。
 * `[WXG-T-220]` 灰度开关：`useBakedBead` 选项只在运行时已注入时生效。
 */
export function setBeadBakeRuntime(runtime: BeadBakeRuntime | undefined): void {
  runtimeCtx.bakeRuntime = runtime;
}

/** 读取当前烘焙运行时（测试用）。 */
export function getBeadBakeRuntime(): BeadBakeRuntime | undefined {
  return runtimeCtx.bakeRuntime;
}

/**
 * 注入 tint 运行时（适配层调用一次）。传 `undefined` 即关闭 tint 臂。
 *
 * ⇒ **一级回滚 = 不调用本函数**（或传 `undefined`）：矢量臂恢复、零删除、零数据迁移。
 */
export function setBeadTintRuntime(runtime: BeadTintRuntime | undefined): void {
  runtimeCtx.tintRuntime = runtime;
}

/** 读取当前 tint 运行时（测试用）。 */
export function getBeadTintRuntime(): BeadTintRuntime | undefined {
  return runtimeCtx.tintRuntime;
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

// #region public-wrappers 公共入口（默认参数在此侧，逐字 = 拆分前签名）
/** B0 连续目标色底图 + `[WXG-T-254]` 底 tile 臂（口径与禁令见 `primitives.ts::drawTargetTileImpl`）。 */
export function drawTargetTile(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  inks: BeadInks = DEMO_BEAD_INKS,
  size: number = BEAD_PITCH,
  options: TargetTileOptions = {},
): boolean {
  return drawTargetTileImpl(builder, cx, cy, colorIdx, inks, size, options, runtimeCtx);
}

/** 画一颗 `filled` 珠（臂序 tint→烘焙→矢量，口径与禁令见 `filled-bead.ts::drawFilledBeadImpl`）。 */
export function drawFilledBead(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  options: FilledBeadOptions = {},
): void {
  drawFilledBeadImpl(builder, cx, cy, colorIdx, options, runtimeCtx);
}

/** `[WXG-T-1096]` 托盘空槽 tint 臂当前是否可命中（口径见 `empty-socket.ts::socketTintArmActiveImpl`）。 */
export function socketTintArmActive(): boolean {
  return socketTintArmActiveImpl(runtimeCtx);
}

/** 画一个 `empty` 槽（§1.2，口径与裁定链见 `empty-socket.ts::drawEmptySocketImpl`）。 */
export function drawEmptySocket(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  palette: BeadsPalette,
  size: number = BEAD_CELL,
  colorIdx?: number,
  inks: BeadInks = DEMO_BEAD_INKS,
  tilePainted = false,
  beadInset = 0,
  options: EmptySocketTintOptions = {},
): void {
  drawEmptySocketImpl(builder, cx, cy, palette, size, colorIdx, inks, tilePainted, beadInset, options, runtimeCtx);
}
// #endregion
