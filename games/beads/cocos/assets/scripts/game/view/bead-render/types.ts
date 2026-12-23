/**
 * `bead-render` 切片的**纯类型契约**（Wave F4b · WXG-T-1405）。
 *
 * 本文件零运行时代码：宿主 `view/bead-render.ts` 与三个 runtime 子片
 * （`primitives.ts` / `filled-bead.ts` / `empty-socket.ts`）只准从这里
 * `import type` 共享契约，⛔ 子片之间不得有任何 runtime 同级互引。
 * 接口文档随实现迁移，历史裁定原文保留（旧行号见宿主头注指针）。
 */

import type { BeadMaskGauge, BeadMaskKind, BlitFx } from '../../../framework/index';
import type { BeadInks } from '../palette';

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

// ─── 珠选项与弹出包络 ───────────────────────────────────────────────────────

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
   * 用途 = 托盘整体层序：用户要求「底槽背景盖在珠面上上面」⇒ 托盘面板必须提到 `graphics`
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

/**
 * G1 `vfx_fill_pop` 的逐帧包络结果槽（`fillPopEnvelope` 的 `out` 参，
 * `assets-spec §1.6.1`，WXG-T-128）。
 */
export interface FillPopEnvelope {
  scale: number;
  contactAlpha: number;
  contactWidth: number;
  shadowAlpha: number;
  shadowDy: number;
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
   * `[WXG-T-1088 · 用户 2026-11-26 点头]` **强制矢量臂**：语义同 `FilledBeadOptions.forceVector`
   * （托盘层序裁定 WXG-T-1088；⚠ 托盘 48 槽的 S3 封箱条数代价同注）。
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

// ─── 运行时上下文槽（Wave F4b 切片间唯一共享的可变状态） ─────────────────────

/**
 * 宿主 `bead-render.ts` 模块级单态 `runtimeState` 的**引用视图**（Wave F4b · WXG-T-1405）。
 *
 * 宿主预分配一枚本对象（模块级、零每格分配），经各 `*Impl` 的末位参透传给子片；
 * 子片读写的是**同一实例的字段**，语义 = 拆分前的模块级 `let` 槽，无任何快照拷贝。
 * ⛔ 子片不得自建等价状态（tint/烘焙臂注入的唯一真源在宿主）。
 */
export interface BeadRenderRuntimeCtx {
  /** 烘焙运行时槽位（默认 `undefined` = 烘焙臂未启用，走矢量臂）。 */
  bakeRuntime: BeadBakeRuntime | undefined;
  /** Re-entrancy guard：recipe 回调 `drawFilledBead` 时必须走矢量臂，否则无限递归。 */
  baking: boolean;
  /** tint 运行时槽位（默认 `undefined` = tint 臂未启用，走矢量臂 —— **绿线锚 V-5**）。 */
  tintRuntime: BeadTintRuntime | undefined;
  /**
   * 热路径 blit 选项复用槽（C2 零分配，每珠每帧复用同一枚）；
   * ⚠ 复用对象 ⇒ 每个写入点 blit 后**必须复位 `undefined`**，严禁跨格串味。
   */
  tintBlitOpts: { fx: BlitFx; alpha?: number };
}
