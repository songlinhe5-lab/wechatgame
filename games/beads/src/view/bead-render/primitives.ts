/**
 * `bead-render` 切片 · **基元与包络**（Wave F4b · WXG-T-1405）。
 *
 * 从宿主 `view/bead-render.ts` 迁出：`fillPopEnvelope`、`drawTargetTileImpl`、
 * `drawDebugCellOutline`/`dashedRect`/`dashEdge`、`drawLiftBeadShadow`、`drawLockedBead`、
 * `SELECTED_SHADOW_ALPHA`、`drawStateRing`。函数体逐字不变（零绘制几何/色值/命令流变化）；
 * 运行时状态一律经宿主注入的 `BeadRenderRuntimeCtx`（⛔ 不反引宿主、零同级 runtime 互引）。
 * 长裁定史压缩为要点 + 真源指针（`assets-spec` / ADR / WXG-T 单号），全文见 git 史。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { tintFx, tintFxDim, type BlitFx } from '@wxgame/framework';
import { BEAD_CARD } from '../../config/tuning/bead-style.js';
import { BEAD_CELL, BEAD_PITCH } from '../../config/tuning/board-grid.js';
import { TILE_BLEED } from '../../config/tuning/board.js';
import {
  FILL_POP_CONTACT_A_PEAK,
  FILL_POP_CONTACT_W_PEAK,
  FILL_POP_MS,
  FILL_POP_PRESS_MS,
  FILL_POP_SCALE_START,
  FILL_POP_SCALE_TROUGH,
  FILL_POP_SHADOW_A_TROUGH,
  FILL_POP_SHADOW_DY_MIN,
  LIFT_SHADOW_ALPHA,
} from '../../config/tuning/motion-feedback.js';
import { FOCUS_DIM_MIX } from '../../config/tuning/motion-hint.js';
import { DEFAULT_BEAD_STYLE_ID } from '../bead-styles/registry.js';
import {
  BEAD_CONTACT_SHADOW_ALPHA,
  BEAD_SHADOW_ALPHA,
  BEAD_SHADOW_ALPHA_SELECTED,
  DEBUG_OUTLINE_SOCKET_HEX,
  DEBUG_OUTLINE_TILE_HEX,
  DEMO_BEAD_INKS,
  beadColorOf,
  endpointOf,
  withAlpha,
  type BeadInks,
  type BeadsPalette,
} from '../palette.js';
import type { BeadRenderRuntimeCtx, FillPopEnvelope, TargetTileOptions } from './types.js';

/** 段内插值。**模块级函数而非局部闭包** = 逐帧调用零分配（热路径铁律）。 */
function lerpMix(a: number, b: number, e: number): number {
  return a + (b - a) * e;
}

/** 圆角矩形下沿高度（模块级纯函数，逐帧调用零闭包分配）。 */
function bottomAt(half: number, radius: number, x: number): number {
  const d = Math.max(0, Math.abs(x) - (half - radius));
  return -half + (radius - Math.sqrt(Math.max(0, radius * radius - d * d)));
}

const LIFT_SHADOW_N = 12;
// 模块级 `number[]`：`polygon()` 收 `readonly number[] | Float32Array`；保 double 精度与旧 `pts` 逐位同值
//（改 f32 会截断 ~1e-5、漂移 6 位断言）。
const LIFT_SHADOW_PTS: number[] = new Array((LIFT_SHADOW_N + 1) * 4).fill(0);
const liftShadowPaint: { fill: string; overTiles: true } = { fill: '', overTiles: true };

/**
 * [WXG-T-1146 → WXG-T-1172] Focus Dim 乘暗 fx：`dimMix > 0` ⇒ `tintFxDim(base, dimMix, FOCUS_DIM_MIX)`
 *（乘暗不入 `fx.base` ⇒ 图集键 ≤ 色数×2、零字符串分配）；缺省/0 ⇒ `tintFx(base)` 逐字节 = 旧默认帧。
 * ⚠ 与 `filled-bead.ts` 同名私有副本逐字同构（子片零同级互引，spec §3.2）⇒ 两处若改必须同批。
 */
function focusDimFx(base: string, dimMix: number | undefined): BlitFx {
  return dimMix !== undefined && dimMix > 0 ? tintFxDim(base, dimMix, FOCUS_DIM_MIX) : tintFx(base);
}

/**
 * G1 `vfx_fill_pop` 的逐帧包络（`assets-spec §1.6.1`，WXG-T-128）。两段、全程**单调、
 * 不二次过冲**（裁定 7：`1.06` = 起点值非过冲量）：压下 `0→40ms`（scale `1.06→0.96`、
 * L0a α `0.12→0.18`、宽比 `0.88→0.92`、L0b α `0.15→0.12`、偏移 `3/64→2/64`）；回弹
 * `40→120ms` 反向回静息（scale `0.96→1.00`）。缓动 = ease-out。**D1（reduceMotion）**：
 * 关 scale 与 L0b 联动，仅保留 L0a α 单峰（≤0.06，不触 D2）。结果写入调用方 `out` 槽
 * ⇒ 热路径**零分配**；末尾三道**硬钳**防浮点越界（§1.6.1 clamp 行）。
 */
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

/**
 * **B0 连续目标色底图**（`bead-visual-style-spec` §1 / K8，用户 2026-09-23 拍板）：
 * 对每个可填格画一块 pitch 满铺、方角、恒为 `edge = mix(base, −0.30)` 的图元，与格内
 * 有无豆无关 ⇒ 整片谜面连成目标色马赛克（实物图纸读法）。方角 + 边长 = 格距 ⇒ 相邻无缝。
 *
 * **边长是入参**（`ADR-0020` 附录 A 甲案，WXG-T-206）：旧硬编码 `BEAD_PITCH` 在 `z < 1`
 * 时砖比格距宽 ⇒ 重叠/不居中/底色透不出（用户三症状共同根因）。调用点 `drawGrid` 传
 * `snap.gridPitch`；缺省仍取 `BEAD_PITCH`（在宿主 wrapper 侧）⇒ `z = 1` 恒等档**逐位不变**
 *（恒等档不变式由 `tests/view-model.test.ts` 守）。⛔ 不参与 `lift` / `scale`（§1.6.1）。
 *
 * `[WXG-T-254]` **底 tile 臂**：传 `options.maskGauge` 且宿主备有 tile 形态 ⇒ 本格 1 条 blit
 * 同时承担 B0 与格面槽（画布 = `size + 2×TILE_BLEED`，内容恒格径居中 ⇒ ⛔ 不拉伸）；
 * 返回 `true` ⇒ 调用方须跳过本格 `drawEmptySocket`。未命中 ⇒ 逐字节 = 今日（V-5 绿线锚）。
 */
export function drawTargetTileImpl(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  inks: BeadInks,
  size: number,
  options: TargetTileOptions,
  ctx: BeadRenderRuntimeCtx,
): boolean {
  // [WXG-T-235 / 用户裁定「甲」] 每边外扩 `TILE_BLEED`，相邻格重叠 1 设计px：格距在设备像素
  // 上多为分数，AA 边缘覆盖不足 ⇒ 缝里漏白板（`edge` lum 97.8 → 亮线 132.3，强弱随
  // `zoom × dpr × 窗口宽` 相位变化）。⛔ 只放大**绘制**边长：不动布局格距/命中/`BEAD_GAP`。
  const s = size + TILE_BLEED * 2;
  // ── 底 tile 臂（与 `drawEmptySocket` 的 tint 臂同一组命中条件）────────────
  if (
    ctx.tintRuntime !== undefined &&
    !ctx.baking &&
    options.maskGauge !== undefined &&
    (ctx.tintRuntime.allowTint?.() ?? true)
  ) {
    const tileId = ctx.tintRuntime.getTileMaskId?.(
      options.maskGauge,
      options.styleId ?? DEFAULT_BEAD_STYLE_ID,
    );
    if (tileId !== undefined) {
      // `fx.base` = 本格目标色本色（mask d=0.70 外圈合成后 = `mix(base, −0.30)` = 旧 B0 `edge`
      // ⇒ 零新色）。Focus Dim 走 `fx.dim` 乘暗，⛔ 严禁把乘暗 hex 写进 `fx.base`（图集键爆）。
      ctx.tintBlitOpts.fx = focusDimFx(beadColorOf(inks, colorIdx), options.dimMix);
      builder.blit(tileId, cx - s / 2, cy - s / 2, s, s, ctx.tintBlitOpts);
      ctx.tintBlitOpts.alpha = undefined; // 复用槽严格复位，⛔ 跨格泄漏
      return true;
    }
  }
  builder.rect(cx - s / 2, cy - s / 2, s, s, {
    fill: endpointOf(inks, colorIdx).edge,
    radius: 0,
  });
  return false;
}

/**
 * DEBUG ONLY（`BeadsGame.setDebugOutlines(true)`）：虚线描**格底图 tile**（品红，恒按固定
 * `BEAD_PITCH`）与**珠/槽轮廓**（青，缩放 `cellSize`）两层，供肉眼对照。纯读参数不持状态
 *（合 L5）；正常玩法从不调用。甲案（WXG-T-206）后品红框 = 「若 tile 不缩放会怎样」的诊断参照。
 * DEBUG 轮廓墨色真源在 `view/palette.ts`（arch §3：色值只进 palette）：DEBUG_OUTLINE_*_HEX。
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

/**
 * **[WXG-T-236 定标 · 用户 2026-10-03「抬起态要影」+ 选型 C-3]** 抬起态**珠底投影**。
 * 形状 = 圆角正方形（轮廓与槽一致，非圆；圆角 `round(边长 × BEAD_CARD.radius)`）；
 * 范围 = 只画「珠下缘以下」可见带 ⇒ 孔区恒不在影内（无需挖洞）。
 * **边长跟珠不跟槽**（用户 2026-10-03 明令）：`r` 由 `drawFilledBead` 同尺派生
 *（`inset = drawInset × size / BEAD_CELL`），签名上就不接坑参数 ⇒「不跟槽」是可测不变式
 *（坑外沿与珠面当前数值同尺，光靠注释会漂；tint 臂实渲槽比公式小 1dp，绑坑会让影随槽漂）。
 * 绘制序（⛔ 不可调换）：`drawEmptySocket` **之后**、`drawFilledBead` **之前**；
 * 墨 = `endpoints.shadeOuter` + `withAlpha(LIFT_SHADOW_ALPHA)`，零新 hex。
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
   * **[WXG-T-242]** 抬起方向水平分量（`drawFilledBead` 的 `liftX` 口径，§5 斜上）。
   * 病灶：旧版只吃 `lift` 不吃 `liftX` ⇒ 珠斜上左偏、影留原地 ⇒ 横向错位。上下沿**同加**
   * `liftX` ⇒ 影与珠严格同列。⛔ 默认 `0` = 旧行为（零调用方 ⇒ 逐字节不变，封箱不受影响）。
   */
  liftX = 0,
): void {
  // ⛔ 半径**只**由珠的绘制轮廓派生（`drawFilledBead` 同一把尺）⇒ 槽改影不动，见头注。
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

  // 影 = 珠底轮廓 ↔ 槽底轮廓之间的真实可见带（上下边界同一套圆角公式、只差 `lift`）。
  // 圆角正方形下沿高度走模块级 `bottomAt`（见上）；横向采样范围 = 槽的绘制边长。

  // ⛔⛔ 上沿必须用「抬起后」的珠尺寸（用户 2026-10-03 判「影子上沿形状和珠子下沿形状不吻合」）：
  // 珠面吃 `liftScaleGain × liftT`（满抬起放大 4%），沿用未抬起尺寸 ⇒ 两侧各露半 dp 缝。
  // 归一通道与 `drawFilledBead` **逐字同构**（⛔ 不另立推导）。
  const liftT = Math.min(1, (Math.max(0, lift) * BEAD_CELL) / (BEAD_CARD.liftRef * size));
  const beadS = s * (1 + BEAD_CARD.liftScaleGain * liftT);
  const beadHw = beadS / 2;
  const beadR = Math.min(Math.round(beadS * BEAD_CARD.radius), beadHw);
  /**
   * **[T-244 十一批] 影顶咬合量**：矢量臂珠半径 vs tint 臂实渲珠（mask 实测半宽 ≈12.77dp、
   * 不吃 liftScaleGain）⇒ 影顶比实渲珠底低 ≈0.75dp ⇒ 恒一条亮缝（与抬起量无关）。
   * ⇒ 上沿往珠体方向探 `BEAD_CARD.liftShadowBite`（等比随档）：影在珠**之前**绘 ⇒ 探入部分
   * 被珠盖住 ⇒ **两臂都不露缝**（代价：可见带比抬起量短 1dp）。
   */
  const bite = (BEAD_CARD.liftShadowBite * size) / BEAD_CELL;

  // 横向采样范围 = **槽的绘制边长**（影只落在槽内 ⇒ 轮廓与槽一致；槽外的 B0 不着影）。
  const N = LIFT_SHADOW_N;
  for (let i = 0; i <= N; i += 1) {
    const x = -hw + (2 * hw * i) / N;
    const p = i * 2;
    // [WXG-T-242] ⛔ 上下沿**同加** `liftX` —— 影必须与珠同列（此前只有珠偏、影不偏 ⇒ 错位）。
    LIFT_SHADOW_PTS[p] = cx + liftX + x;
    LIFT_SHADOW_PTS[p + 1] = cy + bottomAt(beadHw, beadR, x) + lift + bite;   // 上沿 = 抬起后珠底 + 咬合
  }
  for (let i = N; i >= 0; i -= 1) {
    const x = -hw + (2 * hw * i) / N;
    const p = (N + 1 + (N - i)) * 2;
    LIFT_SHADOW_PTS[p] = cx + liftX + x;
    LIFT_SHADOW_PTS[p + 1] = cy + bottomAt(hw, r, x);                   // 下沿 = 槽底
  }
  liftShadowPaint.fill = withAlpha(endpointOf(inks, colorIdx).shadeOuter, LIFT_SHADOW_ALPHA);
  // [WXG-T-1122] 影在珠下：Cocos 主 Graphics 恒在珠 blit 之上，靠命令序压不住；
  // 走 tile/珠之间的中间矢量层。`back` 会沉到不透明底 tile 之下 ⇒ 不能用。
  builder.polygon(LIFT_SHADOW_PTS, liftShadowPaint, 52);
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
