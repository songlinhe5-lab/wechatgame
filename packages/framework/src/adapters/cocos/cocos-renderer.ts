/**
 * Cocos Creator 3.8 render adapter — pure core.
 *
 * Translates the engine-agnostic {@link RenderModel} into calls on an injected
 * `CocosGraphicsLike` plus a pooled set of label objects. Everything here is
 * structural typing: no `import ... from 'cc'`. The real `cc` glue lives in
 * `bindings.ts`, which is excluded from the Node typecheck because the editor
 * types are only available inside Cocos Creator.
 *
 * WHY ONE GRAPHICS NODE:
 * every vector primitive (batches of rects/circles/lines) is drawn by a single
 * `Graphics` component. In Cocos each `Graphics` is a draw call; brick-breaker
 * would otherwise emit 50+ nodes and blow the draw-call budget on low-end
 * Android. Text is the exception (Cocos draws text with `Label` nodes), so
 * labels are pooled and reused.
 *
 * WHY AN OPTIONAL *SECOND* ONE ([WXG-T-256 / ADR-0030 S5′-3]):
 * `model.background` has always been part of the render model and the canvas2d
 * host has always painted it — the Cocos host silently ignored it, so the two
 * ends showed different base colours. A flat base fill must sit **under** the
 * blit carrier (beads), while the vector UI must sit **above** it; one
 * `Graphics` cannot do both. Hosts that need the base fill inject a second
 * `Graphics` via {@link CocosRendererOptions.backGraphics}; hosts that don't
 * (breakout, every unwired scene) are byte-identical to before.
 */

import type {
  BlitCommand,
  DrawCommand,
  RenderBackendCapabilities,
  RenderModel,
  Renderer,
  UiSegment,
} from '../../contracts/render.js';
import type { Viewport } from '../../core/render/viewport.js';
import type { DrawCostBreakdown } from '../../core/performance/performance.js';

/** Structural colour (Cocos `Color` uses 0–255 channels). */
export interface ColorLike {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Structural view of `cc.Graphics`. */
export interface CocosGraphicsLike {
  clear(): void;
  fillColor: ColorLike;
  strokeColor: ColorLike;
  lineWidth: number;
  rect(x: number, y: number, w: number, h: number): void;
  /** Present on 3.8 but verify the exact name/signature in the editor. */
  roundRect?(x: number, y: number, w: number, h: number, r: number): void;
  circle(x: number, y: number, r: number): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  close(): void;
  fill(): void;
  stroke(): void;
}

/**
 * `[WXG-T-1115]` Outline 静态层 = `cc.Graphics` + 节点平移口（冻结协议里
 * 「几何不变、只挪节点」的那一刀）。引擎 `setPosition` 无等值短路，
 * 渲染器在冻结路径自行做等值门（见 draw 内 `_outlinePanX/Y` 比较）。
 */
export interface CocosOutlineLayerLike extends CocosGraphicsLike {
  readonly node: {
    setPosition(x: number, y: number, z?: number): unknown;
    setScale?(x: number, y: number, z?: number): unknown;
  };
}

/**
 * 设计空间文字阴影（与 `TextCommand.shadow` 同口径）。
 * `color` 已含 `alpha` 乘算（由 `CocosColorFactory.fromHex` 产出，与 canvas2d `globalAlpha` 对齐）。
 */
export interface CocosTextShadow {
  readonly color: ColorLike;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly blur: number;
}

/** Structural view of a pooled `cc.Label`. */
export interface CocosLabelLike {
  setText(text: string): void;
  setPosition(x: number, y: number): void;
  setFontSize(size: number): void;
  setColor(color: ColorLike): void;
  setAlign(align: 'left' | 'center' | 'right'): void;
  setVisible(visible: boolean): void;
  /**
   * `[UI-60 P0 / ADR-0033 DEC-5]` 按帧内计数定 sibling 序。
   *
   * 旧行为：只 `acquire()` + `setPosition()`，同一标签层内的叠序 = 池节点创建史
   * ⇒ 跨帧可变（“层级是顺序关系”的第二处违反）。宿主实现体走
   * `label.node.setSiblingIndex(i)`；不提供 ⇒ 行为与旧一致（仅缺这条确定序）。
   */
  setSiblingIndex?(index: number): void;
  /**
   * `[WXG-T-1222 后续]` 字重下发。`cc.Label` **无 `isBold`**，且旧路径只从 CSS 字体串里取
   * 字号（`parseFontSize`）⇒ `bold 64px sans-serif` 在真机上与 `64px` 渲染一致（UI 所有
   * 标称粗体实为常规字重）。宿主实现 = 同色细描边伪粗；不提供 ⇒ 行为与旧一致。
   */
  setBold?(bold: boolean): void;
  /**
   * `[WXG-T-1419]` 原生文字阴影（Cocos 3.8.8 `cc.Label.enableShadow` + `shadowBlur`）。
   * 宿主实现需按 8px 字桶 `nodeScale` 反向补偿偏移与模糊，使屏幕读数仍等于设计值；
   * `null` 表示关闭，池标签复用时必调以防残留。不提供 ⇒ 渲染器退回「偏移副本硬影」旧腿。
   */
  setShadow?(shadow: CocosTextShadow | null): void;
  /**
   * 可选的文本测量出口。正道是由宿主（`bindings.ts` 用真实 `cc.Label` /
   * `UITransform`）实现，返回文本在当前字号下的**真实像素宽**（G3·待编辑器半）。
   * 未提供时 `_anchorForText` 退化为按字符数估算（见 `FALLBACK_CHAR_WIDTH_RATIO`）。
   */
  measureWidth?(text: string, fontSize: number): number;
}

export interface CocosLabelSource {
  /** Borrow a label node for this frame. */
  acquire(): CocosLabelLike;
  /** Return labels not used this frame. */
  releaseAll(): void;
  /**
   * `[WXG-T-1125]` 帧尾收口（可选）：把本帧没用到的标签在**本帧内**隐藏，同时
   * 放过本帧复用到的那些（不复位 ⇒ 下一帧 setter 脏门全命中）。实现方必须容忍
   * 同帧二次调用（默认层与主标签池常是同一个池）。
   */
  endFrame?(): void;
}

/**
 * `[UI-60 P0 / ADR-0033 DEC-1…3]` **一个作用域 = 一对全通道提交体**（矢量层 + 标签层）。
 *
 * 为何不只拆 Labels：同容器内「先画 HUD（矢量 + 文字）再压一道遮罩」要求后面的
 * `Graphics` 能盖住前面的 `Labels` ⇒ 只拆一层不够，作用域必须自带自己的矢量笔与
 * 标签池（位图腿的归属由宿主在 `accept` 时自查当前作用域，本接口不多插一腿）。
 */
export interface CocosUiScopeLike {
  readonly graphics: CocosGraphicsLike;
  readonly labels: CocosLabelSource;
}

/**
 * 作用域宿主（由 `bindings.ts` 实现并注入）。契约就三件事：帧首清层、进出作用域、
 * 给出当前层。**默认作用域必须就是今天那两个提交体**（主 `Graphics` + 主标签池），
 * 这样视图未发任何容器/段命令时逐字等价于现状（= P0 的真机零漂移保证）。
 */
export interface CocosUiScopeHostLike {
  /** 帧首：清空各层图形并归还标签（未被本帧使用的作用域不得留下帧像素）。 */
  beginFrame(): void;
  /** 进入容器：未随后开段时，本容器的命令归默认段（页面 = page，弹窗 = modal）。 */
  enterContainer(id: string): void;
  /** 在当前容器内进入一个段（层间序 = `UI_SEGMENT_ORDER`，由宿主排兄弟节点）。 */
  enterSegment(segment: UiSegment): void;
  /** 离开当前段（回到本容器的默认段）；与 `segmentEnd` 一一对应。 */
  exitSegment(): void;
  /** 离开当前容器（栈空时回默认层）；与 `containerEnd` 一一对应。 */
  exitContainer(): void;
  /** 当前作用域；栈空时返默认作用域。 */
  readonly current: CocosUiScopeLike;
  /**
   * `[UI-60 / ADR-0033 DEC-3]` 当前作用域的**位图腿父节点**（不透明值，仅转交 `blitCarrier`）。
   * 可选：不提供 ⇒ `blit` 照旧不带作用域信息（宿主沿用自己那层默认位图层）。
   */
  readonly blitParent?: unknown;
  /**
   * `[ADR-0037]` **逐容器裁切**：在容器内开一个带模板矩形的子作用域（矢量 / 位图 / 文字都裁）。
   * 返回 true = 已接管；false / 未实现 ⇒ 渲染器回落全局 `clipHost`（菜单走马灯旧腿）。
   */
  enterClip?(x: number, y: number, w: number, h: number): boolean;
  /** 退出逐容器裁切（与 `enterClip` 成对）。 */
  exitClip?(): void;
}

export interface CocosColorFactory {
  /**
   * Parse a CSS-ish colour literal (`#rgb` / `#rrggbb` / `rgb()` / `rgba()`) into a
   * structural colour. `alpha` multiplies any alpha **embedded in the string**
   * (canvas2d `globalAlpha` parity — see {@link parseColorLiteral}).
   * Historical name `fromHex` is kept; it was the BD-50 bug that hex-only parsing
   * silently turned the view's `rgba()` fills into opaque black on Cocos.
   */
  fromHex(hex: string, alpha?: number): ColorLike;
}

export interface CocosRendererOptions {
  /**
   * Cocos UI space is centred on the canvas (anchor 0.5) whereas the framework
   * design space has its origin at the bottom-left. When true (default) the
   * renderer converts coordinates; set false if the host node is already offset.
   */
  readonly convertToCenteredOrigin?: boolean;
  /**
   * Whole-frame transform executor (WXG-T-132 / ADR-0014), implemented by the
   * host (`bindings.ts` scales the GameRoot node — **node scaling**, not
   * per-command maths: mapping coordinates here would need per-label
   * `setFontSize` every frame, re-triggering TTF re-rasterisation, plus manual
   * scaling of every w/h/r/lineWidth — a wider and less faithful surface).
   * Absent ⇒ `model.transform` is ignored (breakout and every host that has
   * not wired the node path keep rendering as before).
   */
  readonly transformHost?: CocosTransformHostLike;
  /**
   * `[WXG-T-252 / ADR-0030 DEC-2]` **blit 载体缝**（宿主注入）。Cocos `Graphics` 没有
   * `drawImage`，所以 `blit` 命令在本 adapter 里**无法自行落地**——它只能被**交出**。
   *
   * - 有 carrier ⇒ 每条 `blit` 交出一次（坐标已换算到 Cocos UI 空间，与其他分支同源）。
   * - 无 carrier ⇒ 与本批之前的行为**逐字节等价**（warn-once + skip），
   *   breakout 与任何未接线的宿主渲染结果零漂移。
   *
   * ⛔ **总责语义**（承 `ADR-0029 §8.1`）：返回 `void`，⛔ 不得“没接住就回落”——
   * 带 `fx` 的命令回落 = 用错色。图集 / 节点池 / 材质全在宿主实现里（S5′），
   * 本缝只回答一个问题：「加第 N 种载体要改框架几处」⇒ **0 处**。
   */
  readonly blitCarrier?: CocosBlitCarrierLike;
  /**
   * `[WXG-T-256 / ADR-0030 S5′-3 → S5′-4]` **底图提交体**（宿主注入，可选）。宿主把它挂在
   * 节点树的**最底层**（blit 载体之下），本 adapter 每帧往上头填两类图元：
   * ① 一条 `model.background` 的全屏 rect（底色恒在珠下）；
   * ② 任何带 `back: true` 的 `rect` / `line`（桌面级图元，如托盘白瓷面板底与其内阴影）。
   * 缺省 ⇒ ② 回落普通 `Graphics`（与旧宿主逐字节等价；引擎清屏色归宿主自己定）。
   */
  readonly backGraphics?: CocosGraphicsLike;
  /**
   * `[WXG-T-1115]` **Outline 静态层提交体**（宿主注入，可选）。宿主把它挂在
   * Background 之上、blit 载体之下（层序 = 旧 back polygon 的观感不变）。
   * 消费 `back: true` 的 **polygon**（= 盘面剪影描边；back 的 rect/line 仍走
   * `backGraphics`，它们是屏幕空间的托盘面板，不随盘面 pan）。
   *
   * 冻结协议（配合 `model.backPan`）：游戏以**恒等相机坐标**发描边 ⇒
   * 几何签名（back polygon 的顶点/色哈希）逐帧相等时**不清屏、不重画、
   * 不重三角化**，只把本层节点平移 `backPan` —— 纯拖动帧 GPU 顶点提交归零。
   * 签名变（换关 / 缩放 / 锁定态）⇒ 清屏重画一次。缺省 ⇒ back polygon 走
   * `backGraphics` 旧路径（逐帧重画，与 T-1106 行为逐字节等价）。
   */
  readonly outlineGraphics?: CocosOutlineLayerLike;
  /**
   * `[WXG-T-1122]` 中间矢量提交体：宿主挂在底 tile blit 与珠 blit 之间。
   * 只消费 `overTiles: true` 的 polygon（抬起影）；未注入或无 blit 载体 ⇒ 回落主 `Graphics`。
   */
  readonly tileOverlayGraphics?: CocosGraphicsLike;
  /**
   * 矩形裁切宿主（菜单走马灯）。缺省 ⇒ `clip`/`unclip` 不做事，其余命令照旧
   * （breakout 与未接线宿主零漂移）。`graphics` 与主 `Graphics` 同一坐标系。
   */
  readonly clipHost?: CocosClipHostLike;
  /**
   * `[UI-60 P0 / ADR-0033 DEC-3]` **作用域宿主**（由 `bindings.ts` 注入）。
   *
   * - 无宿主 ⇒ `container` / `containerEnd` / `segment` / `segmentEnd` 四 kind **静默忽略**，
   *   其余命令逐字节走旧单层路径（P0 因此对真机零漂移）。
   * - 有宿主 ⇒ 矢量与文字按 `host.current` 落笔；默认作用域 = 旧那两个提交体。
   */
  readonly scopeHost?: CocosUiScopeHostLike;
  /**
   * `[WXG-T-1111]` 分段计时表（宿主注入 `platform.now`）。缺省 ⇒ 即使 `measureBreakdown`
   * 为真也不计时，未接线宿主零开销。`⛔` 只在调试探针打开时才调它。
   */
  readonly clock?: () => number;
}

/** 分段时间的可写槽（对外以 `DrawCostBreakdown` 只读暴露）。 */
interface MutableBreakdown {
  vectorMs: number;
  blitMs: number;
  textMs: number;
  scopeMs: number;
  vectorCalls: number;
  blitCalls: number;
  textCalls: number;
}

/** `[WXG-T-1111]` 一条命令属于哪一段：0 矢量 / 1 位图 / 2 文字 / 3 其余。 */
function costCategory(cmd: DrawCommand): number {
  switch (cmd.kind) {
    case 'blit': return 1;
    case 'text': return 2;
    case 'rect':
    case 'circle':
    case 'line':
    case 'polygon': return 0;
    default: return 3;
  }
}

/**
 * `[WXG-T-1115]` Outline 层几何签名：FNV-1a 散列全部 `back: true` polygon 的
 * 顶点（×64 量化，与 builder `signature()` 同一口径）+ 颜色/α。游戏以恒等相机
 * 坐标发描边 ⇒ 纯拖动帧哈希逐帧相等 ⇒ 冻结；换关 / 缩放（pitch 变）/ 锁定态变
 * ⇒ 哈希变 ⇒ 重建。空帧（菜单）哈希恒为同一常数 ⇒ 冻结后菜单帧零 back 开销。
 * 每帧一趟命令扫描 + 几千次浮点整乘 ≈ 微秒级（远小于被省掉的重三角化/上传）。
 */
function hashBackPolys(model: RenderModel): number {
  let h = 0x811c9dc5 | 0;
  const verts = model.vertices;
  const cmds = model.commands;
  for (let i = 0; i < cmds.length; i += 1) {
    const cmd = cmds[i]!;
    if (cmd.kind !== 'polygon' || !cmd.back) continue;
    const o = cmd.offset;
    const n = cmd.count;
    h = (Math.imul(h, 16777619) + o) | 0;
    h = (Math.imul(h, 16777619) + n) | 0;
    const fill = cmd.fill;
    for (let k = 0; fill !== undefined && k < fill.length; k += 1) h = (Math.imul(h, 16777619) + fill.charCodeAt(k)) | 0;
    const stroke = cmd.stroke;
    for (let k = 0; stroke !== undefined && k < stroke.length; k += 1) h = (Math.imul(h, 16777619) + stroke.charCodeAt(k)) | 0;
    if (cmd.alpha !== undefined) h = (Math.imul(h, 16777619) + ((cmd.alpha * 256) | 0)) | 0;
    for (let k = 0; k < n * 2; k += 1) h = (Math.imul(h, 16777619) + ((verts[o + k]! * 64) | 0)) | 0;
  }
  return h >>> 0;
}

/**
 * 裁切宿主。`push` 的矩形已经换算到 Cocos UI 空间（与 blit 的 x/y 同口径）。
 * `graphics` 用来画被裁的矢量；宿主自己保证它落在蒙版下面。
 */
export interface CocosClipHostLike {
  beginFrame(): void;
  push(x: number, y: number, w: number, h: number): void;
  pop(): void;
  readonly graphics: CocosGraphicsLike;
}

/**
 * Structural view of "take one blit command off the render model".
 * Mirrors {@link CocosTransformHostLike}: scalar/structural args only, no `cc`,
 * no allocation on the hot path — the host owns the pool lifecycle.
 */
export interface CocosBlitCarrierLike {
  /**
   * Hand one blit over. `x` / `y` are the command's bottom-left corner **already
   * offset into Cocos UI space** (same `ox`/`oy` the vector branches use);
   * `w` / `h` / `alpha` / `fx` stay on the command (y-up design space, unscaled).
   *
   * ponytail: 帧边界由 `beginFrame()` 告知（`[WXG-T-253]` 补上）——实现体需要「上一帧
   * 用剩的节点本帧开头收掉」，而宿主不是它自己驱动的（`bindings.ts` 每帧调 `draw()`），
   * 所以这一刀必须由框架递。可选方法：不实现 = 与 T-252 落地时逐字节等价。
   *
   * `blitParent`（`[UI-60 / ADR-0033 DEC-3]`）：当前**作用域**给出的位图腿父节点，类型对框架
   * 不透明（宿主解读）。缺省 `undefined` ⇒ 宿主沿用自己那层默认位图层。宿主**仍可忽略**它
   * （珠层必须留在全局 `BlitLayer`，见 DEC-7）—— 框架只负责把「这条 blit 属于哪个容器」递过去。
   */
  accept(cmd: BlitCommand, x: number, y: number, blitParent?: unknown): void;
  /**
   * 进入/离开裁切：实现体把这期间的 blit 挂到蒙版节点下。可选；不实现 = 不改父节点。
   * 坐标不变（蒙版节点与 BlitLayer 同一原点），所以这里不传矩形。
   */
  pushClip?(): void;
  popClip?(): void;
  /**
   * Called once at the top of every `draw()` **before** any command is handed
   * over — the carrier's frame-start hook (reclaim / hide leftover pool nodes).
   * Optional: absent ⇒ the renderer calls nothing and behaviour is unchanged.
   */
  beginFrame?(): void;
  /**
   * `[WXG-T-1112]` Called once at the **end** of every `draw()` — the frame-end
   * hook. Paired with `beginFrame` this enables **differential pool reuse**: the
   * carrier can keep last frame's pool nodes active through the redraw and only
   * deactivate the tail this frame didn't borrow, so a steady-state frame pays
   * **zero** `onEnable`/`onDisable` cycles (each full cycle costs component
   * callbacks + batcher re-registration; at ~890 blits/frame that was the
   * measured 10 ms「位」leg).
   *
   * Semantics contract with `beginFrame`: whatever `beginFrame` leaves active
   * must be either re-borrowed this frame or deactivated here, **within the same
   * JS tick** — the engine renders after the tick, so no ghost frame can leak.
   * Optional: absent ⇒ renderer calls nothing (old behaviour, byte-identical).
   */
  endFrame?(): void;
  /**
   * `[WXG-T-1257 · 方案 A]` 棋盘世界变换下发（每帧一次，紧跟 `beginFrame`）。宿主把
   * `BlitLayer` 整体作为棋盘世界容器：节点位 `(ox + panX, oy + panY)`、缩放
   * `(scale, scale, 1)`；世界腿子节点由宿主自行逆变换到 1× 局部空间（逆变换式与
   * 稳态槽池见 `games/beads/src/view/bead-tint-mask.ts`）。`active = false` ⇒ 宿主
   * 必须复位恒等态 `(0,0,0)` / `(1,1,1)`（scale ≤ 0 / NaN / Infinity 的降级由框架
   * 在此统一压成 `scale=1, active=false`，宿主侧零 NaN 写入）。
   *
   * 等值契约：宿主自行等值门控（引擎 setter 无短路，同 `_outlinePanX` 先例）⇒
   * 稳态帧本调用**零引擎写入**。可选：未实现 ⇒ 渲染器零调用（旧行为逐字节不变）。
   */
  setWorldTransform?(
    ox: number,
    oy: number,
    panX: number,
    panY: number,
    scale: number,
    active: boolean,
  ): void;
}

/**
 * Structural view of "apply one whole-frame scale to the scene container"
 * (design-space anchor; the host owns the zero-allocation guarantee — scalar
 * args only, and MUST reset to identity when the frame has no transform).
 */
export interface CocosTransformHostLike {
  applyFrameTransform(scale: number, anchorX: number, anchorY: number): void;
  resetFrameTransform(): void;
}

/**
 * G3 降级估算系数：仅当宿主**未**注入 `label.measureWidth` 时用于估算文本宽。
 * 对 CJK/等宽字体近似成立，对比例字体不准——这正是 G3 未关闭的根因，真实
 * 测量由 `bindings.ts`（待编辑器半）接上后，本降级分支不再命中。
 */
const FALLBACK_CHAR_WIDTH_RATIO = 0.55;

export class CocosRenderModelRenderer implements Renderer {
  readonly capabilities: RenderBackendCapabilities = Object.freeze({
    backend: 'cocos',
    supportsClip: true,
    supportsBlitFx: true,
    supportsScopedContainers: true,
  });
  private readonly _centered: boolean;
  private readonly _transformHost: CocosTransformHostLike | undefined;
  private readonly _blitCarrier: CocosBlitCarrierLike | undefined;
  private readonly _back: CocosGraphicsLike | undefined;
  private readonly _outline: CocosOutlineLayerLike | undefined;
  private readonly _tileOverlay: CocosGraphicsLike | undefined;
  /** `[WXG-T-1122]` 上一帧是否把 polygon 写进中间层（决定本帧是否需要清屏）。 */
  private _tileOverlayUsed = false;
  private readonly _clipHost: CocosClipHostLike | undefined;
  private _labelsUsed = 0;
  private _clipped = false;
  /** `[ADR-0037]` 本段 clip 是否由逐容器裁切接管（否则走全局 clipHost）。 */
  private _scopedClip = false;
  // `[UI-60 P0]` 作用域计数与 DEC-5 标签计数（均为复用数组/标量，⛔ 逐帧新建）。
  private readonly _scopeHost: CocosUiScopeHostLike | undefined;
  private readonly _seenScopes: CocosUiScopeLike[] = [];
  /** 残字修复：上一帧落过笔的作用域快照（稳定数组复用，热路径零分配）。 */
  private readonly _prevScopes: CocosUiScopeLike[] = [];
  private _lastPaintedScope: CocosUiScopeLike | null = null;
  private _labelSeq = 0;
  /** `[WXG-T-1111]` 宿主注入的墙钟；未注入 ⇒ 分段计时整段短路。 */
  private readonly _clock: (() => number) | undefined;
  private readonly _breakdown: MutableBreakdown = {
    vectorMs: 0, blitMs: 0, textMs: 0, scopeMs: 0,
    vectorCalls: 0, blitCalls: 0, textCalls: 0,
  };
  /**
   * `[WXG-T-1115]` Outline 层冻结协议状态。`_outlineSig = -1`（真实哈希恒 ≥0 ⇒ 首帧必重建）；
   * pan/ox/oy 用 `NaN` 起步（与任何实数不相等 ⇒ 首帧必落节点位置）。引擎 `setPosition`
   * 无等值短路 ⇒ 冻结路径的节点平移由本状态自行等值门控。
   */
  private _outlineSig = -1;
  private _outlinePanX = Number.NaN;
  private _outlinePanY = Number.NaN;
  private _outlineScale = Number.NaN;
  private _outlineOx = Number.NaN;
  private _outlineOy = Number.NaN;
  /** 本帧 back polygon 是否冻结跳画（true ⇒ 命令循环里只跳过、不清屏）。 */
  private _outlineFrozen = false;
  /**
   * `[WXG-T-1118]` 文本实测宽缓存（per label：最近一次 文本 + 字号 ⇒ 宽）。
   * label 由池复用 ⇒ 同一节点跨帧比对即可；文本/字号不变就不回问宿主的
   * `measureWidth`（其内部强制 `updateRenderData(true)` 重排文本）。
   */
  private readonly _textWidth = new WeakMap<CocosLabelLike, { text: string; size: number; w: number }>();
  /**
   * `[WXG-T-1111]` 由宿主按 `App.drawCostWanted` 开关；打开后每帧重置并逐命令计时。
   * ⚠ 计时本身有成本（每命令两次 `now()`），release 恒为 false。
   */
  measureBreakdown = false;

  constructor(
    private readonly _graphics: CocosGraphicsLike,
    private readonly _labels: CocosLabelSource,
    private readonly _colors: CocosColorFactory,
    private readonly _viewport: Viewport,
    options: CocosRendererOptions = {},
  ) {
    this._centered = options.convertToCenteredOrigin ?? true;
    this._transformHost = options.transformHost;
    this._blitCarrier = options.blitCarrier;
    this._back = options.backGraphics;
    this._outline = options.outlineGraphics;
    this._tileOverlay = options.tileOverlayGraphics;
    this._clipHost = options.clipHost;
    this._scopeHost = options.scopeHost;
    this._clock = options.clock;
  }

  /** `[WXG-T-1111]` 本帧分段时间（同一个对象，逐帧覆写，零分配）。 */
  get lastBreakdown(): DrawCostBreakdown {
    return this._breakdown;
  }

  /** 每段累加一次；调用方保证 `clock` 存在（由 `measureBreakdown` 门控）。 */
  private _stamp(br: MutableBreakdown, cat: number, at: number): void {
    const dt = Math.max(0, this._clock!() - at);
    if (cat === 0) { br.vectorMs += dt; br.vectorCalls += 1; }
    else if (cat === 1) { br.blitMs += dt; br.blitCalls += 1; }
    else if (cat === 2) { br.textMs += dt; br.textCalls += 1; }
    else br.scopeMs += dt;
  }

  /** Labels borrowed during the last frame (telemetry / budget checks). */
  get lastLabelCount(): number {
    return this._labelsUsed;
  }

  /**
   * `[UI-60 P0 / ADR-0033 DEC-3]` 本帧**真正落过笔**的作用域数 = Cocos `Graphics`
   * draw call 的实测口径（只被 `enter` 而未画东西的作域不计 ⇒ 不虚报预算）。
   * 未注入宿主恒为 1（旧单层路径）。
   */
  get lastScopeCount(): number {
    return this._scopeHost ? this._seenScopes.length : 1;
  }

  /** 记一笔当前作用域（与上一笔同层 ⇒ 一次引用比较即返，热路径常数开销）。 */
  private _notePaint(scope: CocosUiScopeLike | null): void {
    if (!scope || scope === this._lastPaintedScope) return;
    this._lastPaintedScope = scope;
    const seen = this._seenScopes;
    for (let i = 0; i < seen.length; i += 1) if (seen[i] === scope) return;
    seen.push(scope);
  }

  draw(model: RenderModel): void {
    // `[WXG-T-1111]` 分段计时（调试探针）：未开或未注入 clock ⇒ 下面所有分支短路。
    const clock = this.measureBreakdown ? this._clock : null;
    const br = this._breakdown;
    if (clock) {
      br.vectorMs = 0; br.blitMs = 0; br.textMs = 0; br.scopeMs = 0;
      br.vectorCalls = 0; br.blitCalls = 0; br.textCalls = 0;
    }
    const preAt = clock ? clock() : 0;
    const g = this._graphics;
    const scopeHost = this._scopeHost;
    // `[UI-60 P0 / ADR-0033 DEC-3]` 有宿主 ⇒ 帧首清层与归还标签交给宿主（它同时清默认作用域
    // = 旧那两个提交体）；无宿主 ⇒ 旧路径逐字不变。
    if (scopeHost) scopeHost.beginFrame();
    else {
      g.clear();
      this._labels.releaseAll();
    }
    // `[WXG-T-1122]` 抬起影层不是 scopeHost 管理的任一 Graphics：不清屏会让旧影
    // 留在上一帧坐标，拖动时串成弧状拖尾。只在上一帧真写过时清，连续空帧零调用。
    if (this._tileOverlayUsed && this._tileOverlay) this._tileOverlay.clear();
    this._tileOverlayUsed = false;
    this._labelsUsed = 0;
    this._labelSeq = 0;
    this._seenScopes.length = 0;
    this._lastPaintedScope = null;
    // [WXG-T-253 / ADR-0030 S5′-1] 帧边界告知：载体在本帧第一条命令交出前收上一帧的剩节点。
    // 没实现 `beginFrame` 的载体 ⇒ 这里零调用，行为与 T-252 落地时相同。
    const carrier = this._blitCarrier;
    if (carrier && carrier.beginFrame) carrier.beginFrame();
    this._clipped = false;
    this._scopedClip = false;
    if (this._clipHost) this._clipHost.beginFrame();

    // Per-frame dispatch, both branches idempotent: a stale scale from the
    // previous shake frame must never survive a transform-free frame.
    if (this._transformHost) {
      const t = model.transform;
      if (t) this._transformHost.applyFrameTransform(t.scale, t.anchorX, t.anchorY);
      else this._transformHost.resetFrameTransform();
    }

    // Cocos UI space is centred on the canvas; the framework design space has
    // its origin at the bottom-left. The offset converts between the two.
    const ox = this._centered ? -this._viewport.designWidth / 2 : 0;
    const oy = this._centered ? -this._viewport.designHeight / 2 : 0;

    // `[WXG-T-1257 · 方案 A / T-Fix-03]` 棋盘世界变换下发：`backPan` 由 `drawBoardOutline`
    // 每帧产出（`[WXG-T-1115]` 同一真源），宿主把它落在 `BlitLayer` 节点上（位 + 缩放）；
    // 非法入参（scale ≤ 0 / NaN / Infinity **或 pan.x / pan.y 非有限**）⇒ 统一压成
    // `(0, 0, scale=1, active=false)` 降级（spec §6 场景 5，宿主零 NaN 写入引擎节点与
    // `BlitShadow`）。未实现钩子的载体 ⇒ 零调用，旧行为逐字节不变。
    const pan = model.backPan;
    const panX = pan?.x ?? 0;
    const panY = pan?.y ?? 0;
    const panScale = pan?.scale ?? 1;
    const worldValid = pan !== undefined
      && Number.isFinite(panScale) && panScale > 0
      && Number.isFinite(panX) && Number.isFinite(panY);
    if (carrier && carrier.setWorldTransform) {
      carrier.setWorldTransform(
        ox,
        oy,
        worldValid ? panX : 0,
        worldValid ? panY : 0,
        worldValid ? panScale : 1,
        worldValid,
      );
    }

    // `[WXG-T-1115]` Outline 静态层冻结协议：几何签名（back polygon 顶点/色哈希）
    // 相同 ⇒ 不清屏、不重画，只把节点平移 `backPan`（等值门控，引擎 setPosition
    // 无短路）；签名或视口变了 ⇒ 清屏重画一次。未注入 outline 宿主 ⇒ 整块短路。
    const outline = this._outline;
    if (outline) {
      const pan = model.backPan;
      const px = pan ? pan.x : 0;
      const py = pan ? pan.y : 0;
      const scale = pan?.scale ?? 1;
      const sig = hashBackPolys(model);
      // 视口（ox/oy）参与冻结判定：resize 后节点位置必须跟上，冻结态不得跨视口续命。
      const frozen = sig === this._outlineSig && ox === this._outlineOx && oy === this._outlineOy;
      if (frozen) {
        if (px !== this._outlinePanX || py !== this._outlinePanY) {
          outline.node.setPosition(ox + px, oy + py, 0);
          this._outlinePanX = px;
          this._outlinePanY = py;
        }
        if (scale !== this._outlineScale) {
          outline.node.setScale?.(scale, scale, 1);
          this._outlineScale = scale;
        }
      } else {
        outline.clear();
        outline.node.setPosition(ox + px, oy + py, 0);
        if (scale !== this._outlineScale) {
          outline.node.setScale?.(scale, scale, 1);
          this._outlineScale = scale;
        }
        this._outlineSig = sig;
        this._outlinePanX = px;
        this._outlinePanY = py;
        this._outlineScale = scale;
        this._outlineOx = ox;
        this._outlineOy = oy;
      }
      this._outlineFrozen = frozen;
    } else {
      this._outlineFrozen = false;
    }

    // [WXG-T-256] 底图：与 canvas2d 同源语义（那里是一帧起手的 fillRect）。坐标走同一对
    // ox/oy ⇒ 与其他分支共用一次换算；无 backGraphics 的宿主一行不多跑。
    const back = this._back;
    if (back) {
      back.clear();
      if (model.background) {
        back.fillColor = this._colors.fromHex(model.background, 1);
        back.rect(ox, oy, this._viewport.designWidth, this._viewport.designHeight);
        back.fill();
      }
    }

    // Vertex arena (ADR-0024): indexed directly below — no per-command view.
    const verts = model.vertices;
    // 帧首（清屏 / 作用域 beginFrame / 底图 / 变换）归「其余」段，单独卡一次表。
    if (clock) br.scopeMs += Math.max(0, clock() - preAt);

    // `[WXG-T-1257 · T-Fix-01]` 容器深度计数（`container` +1 / `containerEnd` −1，每帧
    // 自 0 起）：`overTiles` 抬起影的「棋盘世界腿」判定用它而**不用** `scope === null` ——
    // 生产宿主恒注入 `scopeHost`（`bindings.ts`），`current` 在栈空时返回 `defaultScope`
    // 而非 `null` ⇒ 旧判据恒假，棋盘抬起影永久失效并画到珠子上方（破坏 WXG-T-1122）。
    // 语义 = 「不在任何容器内」才进 `BlitShadow`（棋盘 overTiles 从根级发出）；托盘等
    // 容器内的抬起影落容器自身 `Graphics`（屏幕空间，不卷入棋盘缩放，spec §6 场景 4①）。
    let containerDepth = 0;
    for (const cmd of model.commands) {
      const at = clock ? clock() : 0;
      const cat = clock ? costCategory(cmd) : 3;
      // `[UI-60 P0]` 容器 / 段命令：只切换作用域，⛔ 不产像素。未注入宿主 ⇒ 静默忽略，
      // 其余命令的绘制序列与旧行为逐字一致（P0 真机零漂移的根据）。
      if (cmd.kind === 'container') {
        if (scopeHost) { scopeHost.enterContainer(cmd.id); this._labelSeq = 0; }
        containerDepth += 1;
      if (clock) this._stamp(br, cat, at);
        continue;
      }
      if (cmd.kind === 'segment') {
        if (scopeHost) { scopeHost.enterSegment(cmd.segment); this._labelSeq = 0; }
      if (clock) this._stamp(br, cat, at);
        continue;
      }
      if (cmd.kind === 'containerEnd') {
        if (scopeHost) { scopeHost.exitContainer(); this._labelSeq = 0; }
        containerDepth = Math.max(0, containerDepth - 1);
      if (clock) this._stamp(br, cat, at);
        continue;
      }
      if (cmd.kind === 'segmentEnd') {
        if (scopeHost) { scopeHost.exitSegment(); this._labelSeq = 0; }
      if (clock) this._stamp(br, cat, at);
        continue;
      }
      if (cmd.kind === 'clip') {
        // `[ADR-0037]` 容器内优先走逐容器裁切（矢量 / 位图 / 文字同罩）；容器外或宿主未实现
        // ⇒ 回落全局 clipHost（菜单走马灯旧腿，行为不变）。
        if (this._scopeHost?.enterClip?.(cmd.x + ox, cmd.y + oy, cmd.w, cmd.h) === true) {
          this._scopedClip = true;
          // 逐容器裁切会切到独立的 `·clip` 作用域（自带标签池）：
          // sibling 序按作用域计数，此处必须归零（否则阴影副本与正文拿到越界 sibling
          // 被宿主 clamp，后置层 `·post` 里的阴影/正文绘制顺序翻转）。
          this._labelSeq = 0;
      if (clock) this._stamp(br, cat, at);
          continue;
        }
        const host = this._clipHost;
        if (host) {
          host.push(cmd.x + ox, cmd.y + oy, cmd.w, cmd.h);
          this._clipped = true;
        }
        if (carrier && carrier.pushClip) carrier.pushClip();
      if (clock) this._stamp(br, cat, at);
        continue;
      }
      if (cmd.kind === 'unclip') {
        if (this._scopedClip) {
          this._scopeHost?.exitClip?.();
          this._scopedClip = false;
          // 退出裁切切到独立 `·post` 作用域（另一份标签池）⇒ sibling 序同样归零。
          this._labelSeq = 0;
      if (clock) this._stamp(br, cat, at);
          continue;
        }
        if (this._clipHost) this._clipHost.pop();
        if (carrier && carrier.popClip) carrier.popClip();
        this._clipped = false;
      if (clock) this._stamp(br, cat, at);
        continue;
      }
      // 本条命令落到哪个作用域（无宿主 = null ⇒ 走旧单层）。裁切 / 层级命令已在上面
      // continue 掉，此处只会是真正产像素的命令。
      const scope = scopeHost ? scopeHost.current : null;
      this._notePaint(scope);
      if (cmd.kind === 'text') {
        this._drawText(cmd, ox, oy, scope ? scope.labels : this._labels);
      if (clock) this._stamp(br, cat, at);
        continue;
      }

      // 裁切期间矢量改画到蒙版下的 Graphics（同一坐标系）；没宿主就仍画主层。
      const pen = this._clipped && this._clipHost ? this._clipHost.graphics : (scope ? scope.graphics : g);

      switch (cmd.kind) {
        case 'rect': {
          const x = cmd.x + ox;
          const y = cmd.y + oy;
          // [WXG-T-256 / ADR-0030 S5′-4] `back` 图元（桌面底）沉到 blit 之下；
          // 未注入底图提交体的宿主 ⇒ 回落本层，与旧行为逐字节等价。
          const t = cmd.back ? (back ?? pen) : pen;
          if (cmd.radius && cmd.radius > 0 && t.roundRect) {
            t.roundRect(x, y, cmd.w, cmd.h, cmd.radius);
          } else {
            t.rect(x, y, cmd.w, cmd.h);
          }
          this._paint(t, cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
          break;
        }
        case 'circle': {
          pen.circle(cmd.x + ox, cmd.y + oy, cmd.r);
          this._paint(pen, cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
          break;
        }
        case 'line': {
          // 与 `rect` 同口径：桌面内阴影线跟着面板底一起沉底，否则会画在珠面上。
          const t = cmd.back ? (back ?? pen) : pen;
          t.moveTo(cmd.x1 + ox, cmd.y1 + oy);
          t.lineTo(cmd.x2 + ox, cmd.y2 + oy);
          this._paint(t, undefined, cmd.stroke, cmd.lineWidth, cmd.alpha);
          break;
        }
        case 'polygon': {
          // `count` is a vertex count; the skip gate is the arena-side spelling of
          // the old `pts.length < 4` (count < 2 ⇔ length < 4) — behaviour is
          // unchanged on purpose (ADR-0024 DEC-4).
          const n = cmd.count;
          if (n < 2) break;
          // `[WXG-T-1106]` 底图通道（与 `rect` / `line` 同口径）：盘面剪影描边必须在
          // blit 之下（珠 / 底 tile 是 tint blit，`graphics` 恒在它们之上）。
          // `[WXG-T-1115]` 注入了 Outline 静态层 ⇒ back polygon 改投该层并在冻结帧
          // 整段跳画（几何已提交、只平移节点）；冻结帧里 back 的 rect/line 不受影响
          // （托盘面板是屏幕空间，不随盘面 pan）。未注入 ⇒ 回落 `back ?? pen` 旧路径。
          // ⚠ 顶点发**原始设计坐标**（不加 ox/oy）：居中偏移已由节点位 `(ox+pan)` 承担
          // —— 两边都加 = 偏移算两遍（`[WXG-T-1116]` 真机报「描边整层画到左下」的根因）。
          if (cmd.back && this._outline) {
            if (this._outlineFrozen) break;
            const t = this._outline;
            const o = cmd.offset;
            t.moveTo(verts[o]!, verts[o + 1]!);
            for (let k = 1; k < n; k += 1) t.lineTo(verts[o + k * 2]!, verts[o + k * 2 + 1]!);
            t.close();
            this._paint(t, cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
            break;
          }
          // `[WXG-T-1122]` 抬起影走 tile/珠之间的中间矢量层；无载体时回落主层，
          // 否则无 blit 的宿主会被自家矢量 tile 盖掉（carrier off 逐字节不变）。
          // `[WXG-T-1257 · T-Fix-01]` 作用域判定 = `containerDepth === 0`（根级命令才进
          // `BlitShadow`）：生产 `scopeHost.current` 栈空返回 `defaultScope` 非 `null`
          // ⇒ 旧判据 `scope === null` 恒假（棋盘抬起影失效压珠）；容器内（托盘）抬起影
          // 落容器自身 `Graphics`（屏幕空间），⛔ 不卷入棋盘世界缩放层（spec §6 场景 4①）。
          const useOverlay =
            cmd.overTiles && containerDepth === 0 && this._blitCarrier !== undefined && this._tileOverlay !== undefined;
          const t = useOverlay ? this._tileOverlay! : cmd.back ? (back ?? pen) : pen;
          if (useOverlay) this._tileOverlayUsed = true;
          const o = cmd.offset;
          // `[WXG-T-1257]` 世界腿（棋盘 overTiles polygon 且当帧 backPan 有效）：顶点逆变换
          // 到 `BlitLayer` 的 **1× 局部空间**（减 pan、除 scale，⛔ 不加 `ox/oy` —— 居中偏移
          // 由节点位 `(ox+panX)` 承担一次，`[WXG-T-1116]` 双重偏移铁律）；非世界腿保持原样
          // （`verts + ox/oy`，`worldValid=false` 的帧与载体 off 逐字节不变，K-186 静息零漂移）。
          if (useOverlay && worldValid) {
            const inv = 1 / panScale!;
            const pX = pan!.x;
            const pY = pan!.y;
            t.moveTo((verts[o]! - pX) * inv, (verts[o + 1]! - pY) * inv);
            for (let k = 1; k < n; k += 1) {
              t.lineTo((verts[o + k * 2]! - pX) * inv, (verts[o + k * 2 + 1]! - pY) * inv);
            }
            t.close();
          } else {
            t.moveTo(verts[o]! + ox, verts[o + 1]! + oy);
            for (let k = 1; k < n; k += 1) t.lineTo(verts[o + k * 2]! + ox, verts[o + k * 2 + 1]! + oy);
            t.close();
          }
          this._paint(t, cmd.fill, cmd.stroke, cmd.lineWidth ?? 1, cmd.alpha);
          break;
        }
        case 'blit': {
          // [WXG-T-220 / ADR-0026] Cocos `Graphics` does not support `drawImage`.
          // [WXG-T-252 / ADR-0030 DEC-2] The command can only leave this adapter via an
          // injected carrier; without one the behaviour is byte-identical to before
          // (warn once, skip) so every unwired host keeps its current output.
          if (this._blitCarrier) {
            // `[UI-60 P1 / ADR-0033 DEC-3]` 位图腿也按作用域递：不传 ⇒ 宿主沿用默认位图层
            // （旧行为逐字节不变）；传了而宿主不认 ⇒ 同样回落（接口形参可选，零破坏）。
            this._blitCarrier.accept(cmd, cmd.x + ox, cmd.y + oy, scopeHost ? scopeHost.blitParent : undefined);
            break;
          }
          if (!this._blitWarned) {
            console.warn('[CocosRenderer] `blit` command not supported on Cocos Graphics (ADR-0026 §4.2). Skipping.');
            this._blitWarned = true;
          }
          break;
        }
      }
      if (clock) this._stamp(br, cat, at);
    }
    // `[WXG-T-1112]` 帧边界收尾：载体在本帧最后一条命令交出后关掉「上帧有、本帧无」的
    // 尾段池位（差分复用契约见 `CocosBlitCarrierLike.endFrame`）。没实现 ⇒ 零调用。
    const tailAt = clock ? clock() : 0;
    if (carrier && carrier.endFrame) carrier.endFrame();
    // `[WXG-T-1125]` 标签同理：只收起本帧没用到的尾段，复用位保持可见 ⇒ 下一帧
    // `setText` / `setVisible` 全被 setter 脏门拦掉（真机「文 3.0ms」的翻转账清零）。
    // 未实现 `endFrame` 的标签源（旧宿主 / 测试假件）零调用，行为不变。
    const seen = this._seenScopes;
    for (let i = 0; i < seen.length; i += 1) seen[i]!.labels.endFrame?.();
    // **残字修复（WXG-T-1210 善后）**：上帧落过笔、本帧被弃用的作用域（= 弹窗关闭的容器层）
    // 不在 `seen` 里 ⇒ 帧首 `releaseAll` 被 `_closed` 门放行不隐藏、帧尾 seen 循环又不覆盖它；
    // 若脏帧门随后停画（底页静止）⇒ `beginFrame` 永不再执行 ⇒ 该层标签永久 `active` = 残字。
    // 收口 = 对这些层调 `endFrame`（本帧没借出 ⇒ `_used=0` ⇒ `trim(0)` 全隐藏），同帧清账。
    const prev = this._prevScopes;
    for (let i = 0; i < prev.length; i += 1) {
      const stale = prev[i]!;
      let kept = false;
      for (let j = 0; j < seen.length; j += 1) if (seen[j] === stale) { kept = true; break; }
      if (!kept) stale.labels.endFrame?.();
    }
    prev.length = 0;
    for (let i = 0; i < seen.length; i += 1) prev.push(seen[i]!);
    if (this._labels.endFrame) this._labels.endFrame();
    // `[WXG-T-1125]` 帧尾（载体池位回收 + 标签尾段）也算这次 draw 的成本，归「余」段：
    // 否则 `绘 − (矢+位+文+余)` 会留下一条无主的尾巴，被误读成「漏计了一块」
    // （WXG-T-1124 的口径告诫就是踩在这个坑上）。
    if (clock) br.scopeMs += Math.max(0, clock() - tailAt);
  }
  private _blitWarned = false;

  private _drawText(
    cmd: Extract<DrawCommand, { kind: 'text' }>,
    ox: number,
    oy: number,
    labels: CocosLabelSource,
  ): void {
    const fontSize = parseFontSize(cmd.font);
    // 字重：`bold` / `700`…`900` 视为粗体（`500` medium 不算，`ui-theme.ts::settingsHint`）。
    const bold = parseFontBold(cmd.font);
    // `[WXG-T-604 / WXG-T-1419]` 文字投影：
    // · 宿主提供 `setShadow`（Cocos 3.8.8 原生 `cc.Label.enableShadow` + `shadowBlur`）
    //   ⇒ 单标签模糊影，与 canvas2d 同口径，省去偏移副本标签；
    // · 否则退回旧腿：多借一枚标签画偏移硬影（`blur` 忽略，影子不伪粗防字糊）。
    const shadow = cmd.shadow;
    // 先借一枚：宿主支持原生阴影 ⇒ 它就是正文标签（单标签）；
    // 否则它是影子副本，再借正文标签（sibling 序更小 = 先绘制 = 在底层，旧腿顺序不变）。
    const first = labels.acquire();
    this._labelsUsed++;
    const nativeShadow = typeof first.setShadow === 'function';
    const label = shadow && !nativeShadow ? labels.acquire() : first;
    if (label !== first) {
      this._labelsUsed++;
      if (first.setSiblingIndex) first.setSiblingIndex(this._labelSeq);
      this._labelSeq += 1;
      first.setFontSize(fontSize);
      first.setBold?.(false);
      first.setText(cmd.text);
      const p = this._anchorForText(cmd, first);
      first.setPosition(p.x + ox + shadow!.offsetX, p.y + oy + shadow!.offsetY);
      first.setColor(this._colors.fromHex(shadow!.color, cmd.alpha ?? 1));
      first.setAlign(cmd.align ?? 'left');
      first.setVisible(true);
    }
    // `[UI-60 P0 / ADR-0033 DEC-5]` 同作用域内的 sibling 序由帧内计数定，⛔ 不得依赖
    // 池节点创建史（旧行为下同层文字叠序随上帧借用多少 Label 而变）。
    if (label.setSiblingIndex) label.setSiblingIndex(this._labelSeq);
    this._labelSeq += 1;
    label.setFontSize(fontSize);
    label.setBold?.(bold);
    label.setText(cmd.text);
    const { x, y } = this._anchorForText(cmd, label);
    label.setPosition(x + ox, y + oy);
    label.setColor(this._colors.fromHex(cmd.fill ?? '#ffffff', cmd.alpha ?? 1));
    label.setAlign(cmd.align ?? 'left');
    label.setVisible(true);
    if (nativeShadow) {
      label.setShadow?.(shadow
        ? {
            color: this._colors.fromHex(shadow.color, cmd.alpha ?? 1),
            offsetX: shadow.offsetX,
            offsetY: shadow.offsetY,
            blur: shadow.blur ?? 0,
          }
        : null);
    }
  }

  /**
   * Cocos 标签默认以锚点（中心）定位：左对齐需把中心右移半字宽、右对齐左移半
   * 字宽，才能让文本边缘落在 `cmd.x`。偏移量用**文本实测宽**（`_measureTextWidth`，
   * 优先宿主注入的 `measureWidth`），而非旧的按字符数估算。
   */
  private _anchorForText(
    cmd: Extract<DrawCommand, { kind: 'text' }>,
    label: CocosLabelLike,
  ): { x: number; y: number } {
    const align = cmd.align ?? 'left';
    const baseline = cmd.baseline ?? 'middle';
    const size = parseFontSize(cmd.font);
    // `[WXG-T-1118]` 居中文字不吃字宽（`x += 0`）⇒ 连测量都不做。宿主测量出口要
    // `updateRenderData(true)` 强制重排文本（真机「文 9ms」的主成本），白测一次不划算。
    const textWidth = align === 'center' ? 0 : this._measureTextWidth(cmd.text, size, label);
    let x = cmd.x;
    if (align === 'center') x += 0;
    else if (align === 'left') x += textWidth / 2;
    else x -= textWidth / 2;
    let y = cmd.y;
    if (baseline === 'top') y -= size / 2;
    else if (baseline === 'bottom') y += size / 2;
    return { x, y };
  }

  /**
   * 文本宽度：优先用宿主注入的实测出口（G3 正道），否则退回保守估算。
   * 放在 `_drawText` 中 `setText` 之后调用，宿主可基于已设文本回读真实尺寸。
   *
   * `[WXG-T-1118]` 按 label 缓存「最近一次（文本, 字号）⇒ 宽」：宿主的测量出口
   * （`bindings.ts`）内部是 `label.updateRenderData(true)` —— **强制重排文本**，
   * 同文本同字号每帧重测纯属白烧（真机分段读数「文」段 9ms/帧的主成本）。
   * 文本或字号真变了才回问宿主；退回估算的档不缓存（估算本身是纯乘法）。
   */
  private _measureTextWidth(
    text: string,
    fontSize: number,
    label: CocosLabelLike,
  ): number {
    const measure = label.measureWidth;
    if (measure) {
      const hit = this._textWidth.get(label);
      if (hit !== undefined && hit.text === text && hit.size === fontSize) return hit.w;
      const w = measure.call(label, text, fontSize);
      if (typeof w === 'number' && w > 0) {
        if (hit !== undefined) {
          hit.text = text;
          hit.size = fontSize;
          hit.w = w;
        } else {
          this._textWidth.set(label, { text, size: fontSize, w });
        }
        return w;
      }
    }
    return text.length * fontSize * FALLBACK_CHAR_WIDTH_RATIO;
  }

  private _paint(
    g: CocosGraphicsLike,
    fill: string | undefined,
    stroke: string | undefined,
    lineWidth: number,
    alpha: number | undefined,
  ): void {
    if (fill) {
      g.fillColor = this._colors.fromHex(fill, alpha ?? 1);
      g.fill();
    }
    if (stroke) {
      g.strokeColor = this._colors.fromHex(stroke, alpha ?? 1);
      g.lineWidth = lineWidth;
      g.stroke();
    }
  }
}

/** Parse the leading px size out of a CSS font shorthand. Defaults to 24. */
function parseFontSize(font: string | undefined): number {
  if (!font) return 24;
  const match = /(\d+(?:\.\d+)?)px/.exec(font);
  return match ? Number(match[1]) : 24;
}

/**
 * Parse the CSS font-weight token out of a shorthand: `bold`/`bolder` 或数字 ≥ 700 算粗体。
 * 只识这三个量级（本仓 UI 字体表只用 `bold` 与 `500`/常规两档），⛔ 不做完整 CSS 词法。
 */
function parseFontBold(font: string | undefined): boolean {
  if (!font) return false;
  if (/(^|\s)(bold|bolder)(\s|$)/.test(font)) return true;
  const weight = /^(\d{3})\s/.exec(font);
  return weight !== null && Number(weight[1]) >= 700;
}

/**
 * BD-50（裁定②排障 · WXG-T-156）：引擎无关的颜色字面量解析。
 *
 * 视图层大量经 `withAlpha()` 产出 `rgba(r,g,b,a)` 串（彩带/光晕/面板遮罩等），
 * canvas2d 渲染器直接喂 CSS 引擎天然兼容；而旧 Cocos 宿主 `parseHex` 只识
 * `#rrggbb`，`parseInt('rgba(…', 16)` → NaN → **不透明纯黑**（彩带“未渲染”真因）。
 * 本函数供宿主 `bindings.ts` 的色彩工厂复用，保证与 canvas2d 合成语义一致：
 * 嵌入 α 与命令级 alpha **相乘**（对应 `globalAlpha × fillStyle rgba`）。
 *
 * 支持：`#rgb` / `#rrggbb` / `rgb(r,g,b)` / `rgba(r,g,b,a)`；其余一律黑不透明兑底
 * （与旧行为可观察一致，但绝不产生 NaN 通道）。
 */
export function parseColorLiteral(input: string): { r: number; g: number; b: number; a: number } {
  const s = input.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h[0]! + h[0] + h[1]! + h[1] + h[2]! + h[2];
    if (/^[0-9a-fA-F]{6}$/.test(h)) {
      const n = parseInt(h, 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    return { r: 0, g: 0, b: 0, a: 1 };
  }
  const m = /^rgba?\(([^)]*)\)$/i.exec(s);
  if (m) {
    const parts = (m[1] ?? '').split(',').map((p) => Number(p.trim()));
    if (parts.length >= 3 && parts.every((v, i) => Number.isFinite(v) && (i === 3 ? v >= 0 && v <= 1 : v >= 0 && v <= 255))) {
      const [r, g, b] = parts as [number, number, number];
      const a = parts.length >= 4 ? (parts[3] as number) : 1;
      return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a };
    }
    return { r: 0, g: 0, b: 0, a: 1 };
  }
  return { r: 0, g: 0, b: 0, a: 1 };
}

/**
 * `[WXG-T-1122]` 可测的颜色工厂：宿主只负责造 `Color`，解析与缓存走引擎无关实现。
 *
 * 缓存按色串 + 量化到 8-bit 的最终 alpha 复用实例：动画 alpha 是连续浮点，
 * ⛔ 不能拿原始 alpha 当 key（会无界增长）；`Color.a` 本来就是 0–255，量化零视觉损失。
 */
export function createColorFactory<T extends ColorLike>(create: (r: number, g: number, b: number, a: number) => T): CocosColorFactory {
  const parsed = new Map<string, { r: number; g: number; b: number; a: number }>();
  const colors = new Map<string, Map<number, T>>();
  return {
    fromHex(hex, alpha = 1) {
      let byAlpha = colors.get(hex);
      if (byAlpha === undefined) {
        byAlpha = new Map<number, T>();
        colors.set(hex, byAlpha);
      }
      let c = parsed.get(hex);
      if (c === undefined) {
        c = parseColorLiteral(hex);
        parsed.set(hex, c);
      }
      const byte = Math.round(Math.min(1, Math.max(0, c.a * alpha)) * 255);
      const hit = byAlpha.get(byte);
      if (hit !== undefined) return hit;
      const color = create(c.r, c.g, c.b, byte);
      byAlpha.set(byte, color);
      return color;
    },
  };
}
