/**
 * `bead-render` 切片 · **填充珠**（Wave F4b · WXG-T-1405）。
 *
 * 从宿主 `view/bead-render.ts` 逐字迁出：`drawLiveHole`、`drawFilledBeadImpl`
 * 与模块级复用槽 `styleInput` / `polyWorld`。臂序不变：
 * ① tint 臂 → ② 烘焙臂（历史归档臂）→ ③ 矢量臂（逐字节 = 今日）。
 * 运行时状态经宿主 `BeadRenderRuntimeCtx` 透传（⛔ 不反引宿主、零同级 runtime 互引）。
 */

import type { RenderModelBuilder } from '@wxgame/framework';
import { tintFx, tintFxDim, type BlitFx } from '@wxgame/framework';
import { BEAD_CARD, isHolelessBeadStyle } from '../../config/tuning/bead-style.js';
import { BEAD_CELL, BAKE_CANONICAL_SIZE } from '../../config/tuning/board-grid.js';
import { BEAD_DRAW_INSET } from '../../config/tuning/visual.js';
import { FOCUS_DIM_MIX } from '../../config/tuning/motion-hint.js';
import { DEFAULT_BEAD_STYLE, DEFAULT_BEAD_STYLE_ID, styleById } from '../bead-styles/registry.js';
import type { WritableBeadStyleInput } from '../bead-styles/contract.js';
import {
  DEMO_BEAD_INKS,
  beadColorOf,
  endpointOf,
  type BeadInks,
} from '../palette.js';
import type { BeadRenderRuntimeCtx, FilledBeadOptions } from './types.js';

/**
 * 逐珠复用的**风格输入槽**（C2 热路径零分配）。
 *
 * ⛔ 不得改回「每次调用新建对象字面量 / spread」：spread 既触 `check:es5-spread`
 * 又是每珠每帧一次堆分配。本槽的生命周期 = 下面 `drawFilledBeadImpl` 的一次调用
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
 * [WXG-T-1146 → WXG-T-1172] Focus Dim 乘暗 fx（口径见 `primitives.ts` 同名注释）。
 * ⚠ 与 `primitives.ts` 私有副本逐字同构 —— 子片零同级 runtime 互引（spec §3.2），
 *   两处若改必须同批（Wave F4b 登记）。
 */
function focusDimFx(base: string, dimMix: number | undefined): BlitFx {
  return dimMix !== undefined && dimMix > 0 ? tintFxDim(base, dimMix, FOCUS_DIM_MIX) : tintFx(base);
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

/**
 * 画一颗 `filled` 珠（§1.1 · `bead-visual-style-spec §7.11.1` 甲口径层集），锚点 `(cx, cy)`。
 * **EP11-S3 转正后只做三件事**（§12.9 步 3，⛔ 不持有任何硬编码层集）：
 *  1. **算尺** —— `lift` / `scale` / `BEAD_DRAW_INSET` 三通道合成绘出边长（尺子是入参的
 *     纯函数、留在渲染侧 ⇒ 同一风格在盘 22 / 托 44 / zoom 档都成立）。
 *  2. **取层集** —— `style.beadLayers(...)`（真源 `bead-styles/registry.ts` → `facet-4.ts`；
 *     C9 升级即换肤 = 翻默认即换皮，本函数零改动）。
 *  3. **回放** —— 逐层映射到 `rect` / `polygon` / `circle`（局部系 + `cx`/`cy+lift`；
 *     `polygon` 自 WXG-T-218 分两路：6 点走 `polygon3` 快路逐字节不变，N 点扇形走
 *     `builder.polygon`（ADR-0024 值拷贝），透传同色自描边封 AA 缝）。
 *
 * ⚠ **热路径零分配（C2）**：层集 = 风格模块级 scratch + 本文件输入槽 ⇒ 每珠每帧 0 分配
 *（机械锚 `tests/bead-style-pool.test.ts`，变异自证见 `temp/wxg-t-211-s3/17-c2-mutation.txt`）。
 * ⚠ **B0 底图不在本函数**（`drawTargetTile` 由 view-model 独立调，§1.6.1 层序死结论）。
 * ⚠ 旧十层已封入 `legacy-ten.ts`（对照臂，生产不 import）⇒ `contactAlpha`/`contactWidth`/
 *   `shadowAlpha`/`shadowDy` 四通道在四棱层集下**无承载体**，本函数如实不透传。
 */
export function drawFilledBeadImpl(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  colorIdx: number,
  options: FilledBeadOptions,
  ctx: BeadRenderRuntimeCtx,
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
  if (ctx.tintRuntime !== undefined && !ctx.baking && tintHoleOk
    && options.maskGauge !== undefined
    && options.forceVector !== true
    && (ctx.tintRuntime.allowTint?.() ?? true)) {
    const maskId = ctx.tintRuntime.getMaskId('bead', options.maskGauge, tintStyleId);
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
      ctx.tintBlitOpts.fx = options.flight === true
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
        const holedId = ctx.tintRuntime.getMaskId('bead', 'holed', tintStyleId);
        if (holedId !== undefined) {
          // fx 同值（演出期 dimMix=0）；holed 先垫底、holeless 后覆盖，α 和恒 1。
          ctx.tintBlitOpts.alpha = 1 - meltT;
          builder.blit(holedId, x - tintW / 2, y - tintH / 2, tintW, tintH, ctx.tintBlitOpts);
          ctx.tintBlitOpts.alpha = meltT;
          builder.blit(maskId, x - tintW / 2, y - tintH / 2, tintW, tintH, ctx.tintBlitOpts);
          ctx.tintBlitOpts.alpha = undefined; // 复用槽严格复位，⛔ 跨格泄漏
          return;
        }
        // holed mask 缺失 ⇒ 优雅降级今日单 holeless blit（继续走下方原路径）。
      }
      builder.blit(maskId, x - tintW / 2, y - tintH / 2, tintW, tintH, ctx.tintBlitOpts);
      ctx.tintBlitOpts.alpha = undefined; // 复用槽严格复位，⛔ 跨格泄漏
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
  if (ctx.bakeRuntime && !ctx.baking && !options.hideHole) {
    const styleId = options.styleId ?? DEFAULT_BEAD_STYLE_ID;
    const inks = options.inks ?? DEMO_BEAD_INKS;
    ctx.baking = true;
    let texId: string;
    try {
      texId = ctx.bakeRuntime.getTextureId(styleId, colorIdx, BAKE_CANONICAL_SIZE);
    } finally {
      ctx.baking = false;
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
  const hideHole = options.hideHole === true || isHolelessBeadStyle(tintStyleId);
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
