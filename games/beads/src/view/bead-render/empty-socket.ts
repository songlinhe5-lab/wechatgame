/**
 * `bead-render` 切片 · **空槽与幽灵符号**（Wave F4b · WXG-T-1405）。
 *
 * 从宿主 `view/bead-render.ts` 逐字迁出：`drawSocketTintBaseImpl`、`socketTintArmActiveImpl`、
 * `drawGhostSymbol`、`drawEmptySocketImpl`、`neutralEndpoints`。
 * 运行时状态经宿主 `BeadRenderRuntimeCtx` 透传（`drawTargetTile` 亦由宿主注入通道调用，
 * ⛔ 本文件零同级 runtime 互引、零反引宿主）。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { tintFx } from '@wxgame/framework';
import { BEAD_CARD } from '../../config/tuning/bead-style.js';
import { BEAD_CELL } from '../../config/tuning/board-grid.js';
import { SOCKET_CARD } from '../../config/tuning/visual.js';
import { DEFAULT_BEAD_STYLE_ID } from '../bead-styles/registry.js';
import {
  BEAD_HOLE_STROKE_MIX,
  EMPTY_GHOST_ALPHA,
  SOCKET_EDGE_DARK_MIX,
  SOCKET_LIT_MIX,
  SOCKET_PIT_DARKEN,
  SOCKET_SHADE_MID_MIX,
  SOCKET_SHADE_OUTER_MIX,
  beadColorOf,
  endpointOf,
  mix,
  withAlpha,
  type BeadInks,
  type BeadsPalette,
} from '../palette.js';
import { beadSymbol, emitSymbol } from '../symbols.js';
import type { BeadRenderRuntimeCtx, EmptySocketTintOptions } from './types.js';

/**
 * `[WXG-T-1096]` **托盘空槽 tint 臂的槽底 base rect**（环带中线几何，单源）：
 * 从 `drawEmptySocket` tint 分支抽出（原先连 `back: true` 一起内联），供 `play-page`
 * 在**托盘容器外**预铺——层序链 = 面板（默认 Graphics）→ 本 rect（默认 Graphics，后画）
 * → 容器 BlitLayerUI 的 mask blit。几何必须与 tint 臂消费的同一份常量
 * （`SOCKET_CARD.tintBaseInset/tintBaseRadius`），⛔ 不得在调用方重推。
 */
export function drawSocketTintBaseImpl(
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
export function socketTintArmActiveImpl(ctx: BeadRenderRuntimeCtx): boolean {
  return ctx.tintRuntime !== undefined && !ctx.baking && (ctx.tintRuntime.allowTint?.() ?? true);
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
 * 画一个 `empty` 槽（§1.2）：B0 底图（可选）+ 4 内阴影阶梯 + S3/S4 明暗线，锚点 `(cx, cy)`。
 * 矢量臂逐字节 = 今日（V-5 绿线锚）；tint 臂命中条件见函数体注。
 */
export function drawEmptySocketImpl(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  palette: BeadsPalette,
  size: number,
  colorIdx: number | undefined,
  inks: BeadInks,
  /**
   * B0 底图已由 `drawTargetTile` 画过 ⇒ 跳过本函数自带的亮 `base` 外块（v1.5-r8）。
   * 网格空格传 true；托盘空槽（无 `colorIdx`）保持 false，自己带底。
   */
  tilePainted: boolean,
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
  beadInset: number,
  /** `[WXG-T-226 EP12-S2]` tint 臂开关（缺省 = 全关 ⇒ 矢量臂逐字节不变）。 */
  options: EmptySocketTintOptions,
  ctx: BeadRenderRuntimeCtx,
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
    ctx.tintRuntime !== undefined &&
    !ctx.baking &&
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
    (ctx.tintRuntime.allowTint?.() ?? true)
  ) {
    const cellStyleId = options.styleId ?? DEFAULT_BEAD_STYLE_ID;
    const maskId = ctx.tintRuntime.getMaskId(options.maskSpace ?? 'cell', options.maskGauge, cellStyleId);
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
        drawSocketTintBaseImpl(builder, cx, cy, size, base);
      }
      ctx.tintBlitOpts.fx = tintFx(base);
      ctx.tintBlitOpts.alpha = undefined; // `[WXG-T-1154]` 本臂无退让语义：显式复位防复用槽串味
      // `[WXG-T-1096]` `tintSocketSize`：mask blit 的独立边长（缺省 = `size`）。有珠槽传
      // **珠面尺寸**（豆底图案 ≤ 珠轮廓，用户 2026-11-26 令）——坑（图案）全藏在珠下，
      // 只从珠孔真透处露出；空槽不传 ⇒ 满槽尺寸直显豆底图案。
      const blitSize = options.tintSocketSize ?? size;
      builder.blit(maskId, cx - blitSize / 2, cy - blitSize / 2, blitSize, blitSize, ctx.tintBlitOpts);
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
