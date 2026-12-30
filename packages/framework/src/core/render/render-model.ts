/**
 * Render model — the contract between gameplay and any renderer.
 *
 * Gameplay produces a *description* of what should be on screen (a flat list of
 * draw commands in design space). Renderers consume it. Gameplay never knows
 * whether the consumer is Cocos `Graphics`, Canvas2D, or a test spy.
 *
 * This is the mechanism behind the rule "the UI layer holds no game state"
 * (control-manifest.md): the model is produced fresh each frame from the
 * authoritative state, and thrown away afterwards. It is never mutated by UI
 * code and never read back by gameplay.
 */

import {
  UI_SEGMENT_ORDER,
  type BlitCommand,
  type BlitFx,
  type BlitFxValue,
  type BlitOptions,
  type CircleCommand,
  type ClipCommand,
  type ContainerCommand,
  type ContainerEndCommand,
  type DrawCommand,
  type LineCommand,
  type PolygonCommand,
  type RectCommand,
  type RenderModel,
  type RenderTransform,
  type SegmentCommand,
  type SegmentEndCommand,
  type TextAlign,
  type TextBaseline,
  type TextCommand,
  type TextShadow,
  type UiSegment,
} from '../../contracts/render.js';

export { UI_SEGMENT_ORDER };
export type {
  BlitCommand,
  BlitFx,
  BlitFxValue,
  BlitOptions,
  CircleCommand,
  ClipCommand,
  ContainerCommand,
  ContainerEndCommand,
  DrawCommand,
  LineCommand,
  PolygonCommand,
  RectCommand,
  RenderModel,
  RenderTransform,
  SegmentCommand,
  SegmentEndCommand,
  TextAlign,
  TextBaseline,
  TextCommand,
  TextShadow,
  UiSegment,
};

/**
 * Read the vertices of one polygon back out of the arena.
 *
 * ⚠️ **Test / offline-tool helper only.** It allocates a `subarray` view per
 * call, so production hot paths (adapters, gameplay) must index
 * `model.vertices` directly with `cmd.offset` / `cmd.count`.
 */
export function polygonVertices(model: RenderModel, cmd: PolygonCommand): Float64Array {
  return model.vertices.subarray(cmd.offset, cmd.offset + cmd.count * 2);
}

/**
 * Whole-frame uniform scale about a design-space anchor (re-exported from `contracts/render.ts`).
 */

/**
 * The one empty vertex table shared by every polygon-free frame (ADR-0024 DEC-2).
 * Module-private and never exported on purpose: {@link RenderModelBuilder.end}
 * hands out *this exact object*, so "an idle frame allocated nothing" is
 * observable as reference identity in tests (J-4 ③).
 */
const EMPTY_VERTS: Float64Array = new Float64Array(0);

/** First arena size; doubling from here keeps reallocations at log₂ per frame. */
const ARENA_MIN_FLOATS = 256;

/**
 * `[WXG-T-1258]` `RenderModelBuilder` 可选配置。缺省（`reuseCommands === false`）
 * 逐字节保持既有行为与 ADR-0024 `end()` 独立快照判据（J-2）。
 */
export interface RenderModelBuilderOptions {
  /**
   * `true` ⇒ `blit()` 从内部槽池按游标复用可变命令对象（热路径零 `BlitCommand`
   * 分配）。⚠ 只许配合同帧同步消费出口（{@link RenderModelBuilder.endLive}）使用：
   * 槽位对象会被下一帧原地覆写，`end()` 冻结快照在池化模式下不再独立。
   */
  readonly reuseCommands?: boolean;
}

/**
 * `[WXG-T-1258]` blit 槽池的**可变槽位**形态：契约字段 `readonly` 是消费侧口径
 * （adapter 只读命令），池化复用需要原地覆写 ⇒ 池内对象以可变结构体承载，
 * 入列后对 `BlitCommand` 结构兼容。键集终身稳定（`alpha`/`fx` 缺省覆写
 * `undefined`，`JSON.stringify` 与旧「缺键」形态逐字节一致 ⇒ 封箱基线零漂移）。
 */
type BlitSlot = {
  kind: 'blit';
  textureId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  alpha?: number;
  fx?: BlitFx;
  back?: boolean;
};

/** {@link RenderModelBuilder.endLive} 复用外壳的**可变**形态（消费侧只读）。 */
type LiveTransform = { scale: number; anchorX: number; anchorY: number };
type LiveBackPan = { x: number; y: number };
type LiveBackPanScaled = { x: number; y: number; scale: number };
type LiveModel = {
  designWidth: number;
  designHeight: number;
  background?: string;
  transform?: LiveTransform;
  commands: DrawCommand[];
  backPan?: LiveBackPan | LiveBackPanScaled;
  vertices: Float64Array;
};

// ── `[WXG-T-1258]` 帧指纹（signature）的模块级混音器 ─────────────────────────
// ⛔ 不在 signature() 里建闭包（旧实现每次调用分配 3 个箭头函数）：累加器为模块
// 标量、混音为模块函数，热路径零闭包分配。同步、不可重入（不回调用户代码）。
const SIG_FNV_SEED = 2166136261;
/** 字符串哈希缓存上限：超限整体清空（防跨帧无限增长；重算只是一次性回填）。 */
const STR_HASH_CAP = 1024;
const strHashCache = new Map<string, number>();
/**
 * 冻结 `BlitFx` 的身份哈希缓存：`Object.isFrozen(fx)` 为真 ⇒ 字段不可原地改写 ⇒
 * 按对象身份缓存整袋哈希是安全的。未冻结 fx **恒实时**逐值哈希（原地修改会
 * 逃过身份键 ⇒ 宁多画不漏画，K-102）。
 */
const frozenFxHashCache = new WeakMap<object, number>();

let _sigH = SIG_FNV_SEED;

/** 1/64 设计 px 量化混入（与旧实现同口径）。 */
function sigMixNum(v: number): void {
  _sigH = (Math.imul(_sigH, 16777619) + ((v * 64) | 0)) | 0;
}

function sigMixU32(v: number): void {
  _sigH = (Math.imul(_sigH, 16777619) + v) | 0;
}

/** 有界字符串哈希：30+ 字符 `textureId` 等重复串只逐字符哈希一次（回填走缓存）。 */
function hashString(s: string): number {
  const hit = strHashCache.get(s);
  if (hit !== undefined) return hit;
  let h = SIG_FNV_SEED;
  for (let i = 0; i < s.length; i += 1) h = (Math.imul(h, 16777619) + s.charCodeAt(i)) | 0;
  const out = h >>> 0;
  if (strHashCache.size >= STR_HASH_CAP) strHashCache.clear();
  strHashCache.set(s, out);
  return out;
}

function sigMixStr(s: string): void {
  sigMixU32(hashString(s));
}

/**
 * 单袋 `BlitFx` 的 32 位 FNV 子哈希（键序 = 插入序，`BlitFx` 产方钉键序契约同旧
 * 实现）。值四态：number 走 1/64 量化、string/boolean/数组载荷按类型分支。
 */
function hashFxBag(fx: BlitFx): number {
  let h = SIG_FNV_SEED;
  for (const k in fx) {
    h = (Math.imul(h, 16777619) + hashString(k)) | 0;
    const v = fx[k];
    if (typeof v === 'number') {
      h = (Math.imul(h, 16777619) + ((v * 64) | 0)) | 0;
    } else if (typeof v === 'string') {
      h = (Math.imul(h, 16777619) + hashString(v)) | 0;
    } else if (typeof v === 'boolean') {
      h = (Math.imul(h, 16777619) + (v ? 1 : 0)) | 0;
    } else if (v !== undefined && v !== null) {
      // `readonly number[]` 载荷：索引序逐元素量化（⛔ 不展开，§15）。
      const arr = v as readonly unknown[];
      for (let i = 0; i < arr.length; i += 1) {
        h = (Math.imul(h, 16777619) + (((arr[i] as number) * 64) | 0)) | 0;
      }
    }
  }
  return h >>> 0;
}

/** `fx` 混入：冻结袋查 WeakMap 身份缓存，未冻结袋恒实时哈希（零误缓存）。 */
function sigMixFx(fx: BlitFx): void {
  if (Object.isFrozen(fx)) {
    let cached = frozenFxHashCache.get(fx);
    if (cached === undefined) {
      cached = hashFxBag(fx);
      frozenFxHashCache.set(fx, cached);
    }
    sigMixU32(cached);
    return;
  }
  sigMixU32(hashFxBag(fx));
}

/**
 * Accumulator that builds a {@link RenderModel} without per-frame allocation of
 * intermediate arrays: `begin()` clears the backing array, systems `push()`,
 * `end()` returns a frozen view.
 *
 * > Only ONE `RenderModel` should be alive per frame; it is reused, not stored.
 * > Renderers must copy anything they need to keep beyond the current frame.
 *
 * ⚠️ The exception that proves the line: polygon vertices live in an arena, and
 * `end()` copies that arena out (see {@link RenderModel.vertices}) — a model
 * stays self-contained across frames precisely so gameplay may hand the same
 * builder to the next frame without aliasing the previous model.
 */
export class RenderModelBuilder {
  private readonly _commands: DrawCommand[] = [];
  // Vertex arena (ADR-0024 DEC-1/2): grown lazily by doubling up to the high
  // water mark and *never* per command. `begin()` rewinds the cursor only, so a
  // steady-state frame writes into an already-allocated buffer.
  private _verts: Float64Array = EMPTY_VERTS;
  private _vCursor = 0;
  // Counters backing the J-4 judgement (scalars — no stats object, because an
  // object read would itself allocate on the hot path).
  private _vertexWrites = 0;
  private _arenaReallocs = 0;
  private _background: string | undefined;
  // 组透明度（WXG-T-314）：非嵌套，`setAlpha` 置值、`resetAlpha`/`begin` 复位 1。
  private _alpha = 1;
  // Transform slots stay as scalars (hot-path zero-allocation, ADR-0014):
  // `setTransform` is called every active frame; identity frames must not
  // allocate anything and emit no `transform` field at all.
  private _tScale = 1;
  private _tAx = 0;
  private _tAy = 0;
  // `[WXG-T-1115]` 底图通道平移槽（标量，热路径零分配）：`setBackPan` 置值、
  // `begin` 复位。只在 end() 时按需产出一个小冻结对象（对局帧 1 个/帧，菜单帧 0 个）。
  private _backPanSet = false;
  private _backPanX = 0;
  private _backPanY = 0;
  private _backPanScale = 1;
  private _width: number;
  private _height: number;
  // `[WXG-T-1258]` blit 命令槽池：`reuseCommands === true` 时按游标复用可变槽位，
  // 热路径零 `BlitCommand` 分配。`begin()` 只归零游标（池对象终身持有、不缩容）。
  private readonly _reuseCommands: boolean;
  private readonly _blitPool: BlitSlot[] = [];
  private _blitCursor = 0;
  // `[WXG-T-1258]` `endLive()` 单帧活视图外壳：对象终身复用、逐字段覆写（零分配）。
  // ⛔ 不冻结 —— 与 {@link end} 的独立快照语义不同，消费方必须同帧同步读完即弃。
  private readonly _liveModel: LiveModel = {
    designWidth: 0,
    designHeight: 0,
    background: undefined,
    transform: undefined,
    commands: [],
    backPan: undefined,
    vertices: EMPTY_VERTS,
  };
  private readonly _liveTransform: LiveTransform = { scale: 1, anchorX: 0, anchorY: 0 };
  private readonly _liveBackPan: LiveBackPan = { x: 0, y: 0 };
  private readonly _liveBackPanScaled: LiveBackPanScaled = { x: 0, y: 0, scale: 1 };

  constructor(designWidth: number, designHeight: number, options?: RenderModelBuilderOptions) {
    this._width = designWidth;
    this._height = designHeight;
    this._reuseCommands = options?.reuseCommands === true;
  }

  resize(w: number, h: number): void {
    this._width = w;
    this._height = h;
  }

  /** 当前设计高（`[WXG-T-280]` 动态高档下全屏图元读它，⛔ 不复用静态 `DESIGN_H` 常量）。 */
  get height(): number {
    return this._height;
  }

  begin(background?: string): void {
    this._commands.length = 0;
    // Rewind the arena cursor; the buffer itself (and its capacity) is kept.
    this._vCursor = 0;
    // `[WXG-T-1258]` blit 槽池游标归零：本帧从槽 0 起复用（池对象终身持有）。
    this._blitCursor = 0;
    this._background = background;
    this._tScale = 1;
    this._tAx = 0;
    this._tAy = 0;
    this._alpha = 1;
    this._backPanSet = false;
    this._backPanScale = 1;
  }

  /** Set/replace the frame background fill. */
  setBackground(color: string | undefined): void {
    this._background = color;
  }

  /**
   * Request a whole-frame uniform scale about a design-space anchor
   * (WXG-T-132 / ADR-0014). Scalar params on purpose — an object argument would
   * allocate every active frame. `scale === 1` keeps the frame identity (no
   * `transform` field in {@link end}, renderers take the exact old path).
   * Reset to identity by {@link begin}.
   */
  setTransform(scale: number, anchorX: number, anchorY: number): void {
    this._tScale = scale;
    this._tAx = anchorX;
    this._tAy = anchorY;
  }

  /**
   * `[WXG-T-1115]` 底图通道平移（对局盘面相机 pan，设计 px）。只应由**发描边的视图**
   * 在发 back polygon 之前调用一次（beads `drawBoardOutline`）；不调 ⇒ 本帧无 backPan
   * ⇒ 渲染器走旧路径（back 图元逐帧清屏重画）。标量形参，热路径零分配。
   */
  setBackPan(x: number, y: number, scale = 1): void {
    this._backPanSet = true;
    this._backPanX = x;
    this._backPanY = y;
    this._backPanScale = scale;
  }

  /**
   * `[WXG-T-314]` 组透明度（非嵌套）：置 `a` 后本组命令的 `alpha` 与之相乘
   * （命令原本无 `alpha` 则补 `alpha = a`），{@link resetAlpha} 或 {@link begin} 复位。
   * 静息帧（`a === 1`）不改写任何命令 ⇒ 封箱基线 / 金样本零漂移；
   * 仅用于转场窗口（≤ 200ms），不是稳态热路径。
   */
  setAlpha(a: number): void {
    this._alpha = a;
  }

  resetAlpha(): void {
    this._alpha = 1;
  }

  /** 组透明度合流：`a === 1` 时原样返回（零分配、零字段），否则复制并乘算。 */
  private _paint<T extends { alpha?: number }>(cmd: T): T {
    const a = this._alpha;
    if (a === 1) return cmd;
    const base = cmd.alpha === undefined ? 1 : cmd.alpha;
    return { ...cmd, alpha: base * a };
  }

  rect(x: number, y: number, w: number, h: number, cmd: Omit<RectCommand, 'kind' | 'x' | 'y' | 'w' | 'h'> = {}): void {
    this._commands.push({ kind: 'rect', x, y, w, h, ...this._paint(cmd) });
  }

  circle(x: number, y: number, r: number, cmd: Omit<CircleCommand, 'kind' | 'x' | 'y' | 'r'> = {}): void {
    this._commands.push({ kind: 'circle', x, y, r, ...this._paint(cmd) });
  }

  line(x1: number, y1: number, x2: number, y2: number, stroke: string, lineWidth = 1, alpha?: number, back?: boolean): void {
    const a = this._alpha;
    const out = a === 1 ? alpha : (alpha === undefined ? a : alpha * a);
    this._commands.push({
      kind: 'line', x1, y1, x2, y2, stroke, lineWidth,
      ...(out !== undefined ? { alpha: out } : {}),
      ...(back !== undefined ? { back } : {}),
    });
  }

  text(
    x: number,
    y: number,
    text: string,
    cmd: Omit<TextCommand, 'kind' | 'x' | 'y' | 'text'> = {},
  ): void {
    this._commands.push({ kind: 'text', x, y, text, ...this._paint(cmd) });
  }

  /**
   * Append a polygon. **Signature unchanged** from the by-reference era
   * (ADR-0024 DEC-3): `number[]` and a `Float32Array` scratch `subarray` are both
   * still accepted — the difference is that the values are now copied into the
   * arena *at call time*, so reusing one scratch buffer for the next polygon can
   * no longer bend earlier commands.
   *
   * The copy is an index loop, deliberately: a spread of `readonly number[] |
   * Float32Array` is a union with a non-array branch, which control-manifest §15
   * / ADR-0012 fail-closed rejects (`Array.from` is not taken either — it
   * allocates a throwaway array).
   *
   * Odd-length payloads drop the trailing float (`count = floor(n/2)`), matching
   * what the renderers already ignored, so migration is byte-neutral (§6-J5).
   */
  polygon(
    points: readonly number[] | Float32Array,
    cmd: Omit<PolygonCommand, 'kind' | 'offset' | 'count'> = {},
    // 可选显式浮点数（WXG-T-262 后续手绘原型批）：调用方传**复用缓冲**（如世界系
    // 平移 arena）时，points.length = 缓冲高水位而非本形顶点数 ⇒ 旧实现由 length
    // 派生 count 会吃进上一形的残留（串形）。传本参 ⇒ count/拷贝长度以显式值为准。
    floatCount?: number,
  ): void {
    const count = Math.floor((floatCount ?? points.length) / 2);
    const floats = count * 2;
    const offset = this._reserve(floats);
    const verts = this._verts;
    for (let k = 0; k < floats; k += 1) verts[offset + k] = points[k]!;
    this._vertexWrites += floats;
    this._commands.push({ kind: 'polygon', offset, count, ...this._paint(cmd) });
  }

  /**
   * Scalar entry point for a triangle — the hot-path shape (beads facets, breakout
   * paddles) and the one that lets a caller skip owning an array at all
   * (ADR-0024 DEC-3). Six scalars, no argument object beyond the optional paint.
   */
  polygon3(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cmd: Omit<PolygonCommand, 'kind' | 'offset' | 'count'> = {},
  ): void {
    const offset = this._reserve(6);
    const v = this._verts;
    v[offset] = x0;
    v[offset + 1] = y0;
    v[offset + 2] = x1;
    v[offset + 3] = y1;
    v[offset + 4] = x2;
    v[offset + 5] = y2;
    this._vertexWrites += 6;
    this._commands.push({ kind: 'polygon', offset, count: 3, ...this._paint(cmd) });
  }

  /**
   * `[WXG-T-220 / ADR-0026]` Append a texture-rect blit command. Does NOT
   * participate in the vertex arena (blit carries no geometry payload beyond
   * position and size). The core layer only stores `textureId`; the adapter
   * resolves it to a concrete image source.
   *
   * `[WXG-T-226 EP12-S2]` 第 6 参由位置式 `alpha` 改为选项对象（方案件 §3.3 选项 B，
   * **推荐项**）：既有的位置式 `alpha` 调用会被 TypeScript 编译期捕获（仓内仅 1 处），
   * 且 `undefined` 字段不落 `JSON.stringify` ⇒ seal 基准零漂移。
   */
  /** 压入矩形裁切（设计空间）。必须有配对的 {@link unclip}。 */
  clip(x: number, y: number, w: number, h: number): void {
    this._commands.push({ kind: 'clip', x, y, w, h });
  }

  /** 弹出最近一次 {@link clip}。 */
  unclip(): void {
    this._commands.push({ kind: 'unclip' });
  }

  /**
   * 进入一个渲染容器（`[UI-60 P0 / ADR-0033 DEC-1]`）：一个页面 / 一个弹窗 = 一个容器，
   * 容器内命令完整保序，容器之间按出现序自下而上叠放。必须与 {@link endContainer} 成对。
   */
  beginContainer(id: string): void {
    this._commands.push({ kind: 'container', id });
  }

  /** 离开当前容器（与 {@link beginContainer} 成对）。 */
  endContainer(): void {
    this._commands.push({ kind: 'containerEnd' });
  }

  /** 在当前容器内进入一个段（与 {@link endSegment} 成对，段序见 {@link UI_SEGMENT_ORDER}）。 */
  beginSegment(segment: UiSegment): void {
    this._commands.push({ kind: 'segment', segment });
  }

  /** 离开当前段（与 {@link beginSegment} 成对）。 */
  endSegment(): void {
    this._commands.push({ kind: 'segmentEnd' });
  }

  blit(textureId: string, x: number, y: number, w: number, h: number, opts?: BlitOptions): void {
    const a = this._alpha;
    const out = a === 1 ? opts?.alpha : (opts?.alpha === undefined ? a : opts.alpha * a);
    if (this._reuseCommands) {
      // `[WXG-T-1258]` 槽池复用：按游标取槽（不够则追加），显式覆写**全部**字段 ——
      // `alpha`/`fx` 缺省写 `undefined` 杜绝跨帧残留串味（spec §6 场景 2）。
      const pool = this._blitPool;
      const i = this._blitCursor;
      let slot: BlitSlot;
      if (i < pool.length) {
        slot = pool[i]!;
      } else {
        slot = { kind: 'blit', textureId: '', x: 0, y: 0, w: 0, h: 0 };
        pool.push(slot);
      }
      this._blitCursor = i + 1;
      slot.textureId = textureId;
      slot.x = x;
      slot.y = y;
      slot.w = w;
      slot.h = h;
      slot.alpha = out;
      slot.fx = opts?.fx;
      slot.back = opts?.back;
      this._commands.push(slot);
      return;
    }
    this._commands.push({
      kind: 'blit', textureId, x, y, w, h,
      ...(out !== undefined ? { alpha: out } : {}),
      ...(opts?.fx !== undefined ? { fx: opts.fx } : {}),
      ...(opts?.back !== undefined ? { back: opts.back } : {}),
    });
  }

  /** `[WXG-T-1258]` blit 槽池容量（只读诊断；供单测验证稳态零扩容，同 `arenaCapacity`）。 */
  get blitPoolCapacity(): number {
    return this._blitPool.length;
  }

  /**
   * Make room for `floats` vertex floats and return the start index. Grows by
   * doubling from the high water mark; the copy forward is an index loop for the
   * same reason {@link polygon} is (§15).
   */
  private _reserve(floats: number): number {
    const cursor = this._vCursor;
    const needed = cursor + floats;
    if (needed > this._verts.length) {
      let cap = this._verts.length;
      while (cap < needed) cap = cap === 0 ? ARENA_MIN_FLOATS : cap * 2;
      const next = new Float64Array(cap);
      const old = this._verts;
      for (let i = 0; i < cursor; i += 1) next[i] = old[i]!;
      this._verts = next;
      this._arenaReallocs += 1;
    }
    this._vCursor = needed;
    return cursor;
  }

  get count(): number {
    return this._commands.length;
  }

  /** Vertex floats written since construction (J-4 口径锚：=== Σ count×2）。 */
  get vertexWrites(): number {
    return this._vertexWrites;
  }

  /** Current arena capacity in floats (0 ⇒ never grown yet). */
  get arenaCapacity(): number {
    return this._verts.length;
  }

  /** Number of arena reallocations since construction. */
  get arenaReallocs(): number {
    return this._arenaReallocs;
  }

  /**
   * `[WXG-T-248 / ADR-0030 §5.0.2]` Cheap content hash of the frame that was just
   * built — the mechanism behind the **脏帧门控**: the carrier bench measured
   * 146/150 idle frames replaying byte-identical geometry (`chg = 3–4`), so hosts
   * compare consecutive signatures and skip the whole `clear()` + replay of ~2 000
   * commands when nothing changed.
   *
   * Contract (read it before using it for anything else):
   *  - **valid between `begin()`-fed content and the next `begin()`** — it reads
   *    the builder's own command list and vertex arena, both of which `begin()`
   *    rewinds; it does NOT depend on `end()`/`endLive()` having been called
   *    (`[WXG-T-1258]` 门控因此可以前移到视图构造之前，净帧零模型成本);
   *  - 32-bit FNV-style mix ⇒ a collision costs one stale frame, not a corrupt
   *    state. Numbers are quantised to 1/64 design px: a sub-pixel delta is below
   *    the visibility floor by design, and a *fractional* pitch change must not
   *    force a repaint every frame;
   *  - **`[WXG-T-1258]` 单态化**：`switch (cmd.kind)` 显式混入每种命令的全部已知
   *    字段（消除旧双层 `for..in` 反射与异构多态退化）。⛔ 与旧实现不同，**新增
   *    命令字段必须在此登记**，否则该字段对脏帧门不可见（宁多画不漏画 —— K-102：
   *    不可靠哈希的帧宁可多画）；哈希**值**与旧实现不逐位一致（混入顺序改为契约
   *    字段序），但「同内容同指纹 / 任一字段变指纹必变」语义与量化口径不变；
   *  - 字符串经**有界缓存**（上限 1024，超限整体清空）哈希一次复用；冻结 `fx`
   *    袋按对象身份走 WeakMap 缓存，未冻结 `fx` 恒实时逐值哈希（原地修改不漏判）；
   *  - frames with no difference return the same number, and the polygon arena is
   *    covered too (commands only carry `offset`/`count`);
   *  - **frame-level fields are mixed too**: design size, background, `transform`
   *    and `backPan` (WXG-T-1123) — a frame that only pans the `back` channel has
   *    byte-identical commands, and treating it as clean would freeze the outline
   *    while the beads move under it.
   *
   * ponytail: the hash covers a texture **reference** (`textureId`), never its
   * pixels ⇒ a texture re-baked *in place* under an unchanged id is invisible to
   * the gate. Safe as long as every producer keys content into the id — today
   * both do (`tint`: `cache.get(textureId, base)`, and `base` lives in `fx`;
   * bake: `bake:<styleId>:<colorIdx>` at the constant `BAKE_CANONICAL_SIZE`).
   * If a producer ever re-bakes in place, mix a per-id content revision here.
   */
  signature(): number {
    _sigH = SIG_FNV_SEED;
    sigMixNum(this._width);
    sigMixNum(this._height);
    if (this._background !== undefined) sigMixStr(this._background);
    sigMixNum(this._tScale);
    sigMixNum(this._tAx);
    sigMixNum(this._tAy);
    // `[WXG-T-1123]` 底图平移也是内容的一部分：只走相机（命令流逐字节相同）的帧必须判脏，
    // 否则前置门会跳过重画，出现「珠子随相机走、描边留在原地」的半截冻屏。缺省帧不掺
    // （与 WXG-T-1115 的零字段契约同口径）。
    if (this._backPanSet) {
      sigMixNum(1);
      sigMixNum(this._backPanX);
      sigMixNum(this._backPanY);
      if (this._backPanScale !== 1) sigMixNum(this._backPanScale);
    }

    // `[WXG-T-1258]` 单态直读：12 种 DrawCommand 逐一显式混入已知字段。
    const commands = this._commands;
    for (let i = 0; i < commands.length; i += 1) {
      const cmd = commands[i]!;
      sigMixStr(cmd.kind);
      switch (cmd.kind) {
        case 'rect': {
          sigMixNum(cmd.x);
          sigMixNum(cmd.y);
          sigMixNum(cmd.w);
          sigMixNum(cmd.h);
          // `[T-Fix-02]` 可选字段存在位图：先混 mask 再混值 ⇒ 同值不同字段不再碰撞
          //（如 rect{fill:'#fff'} ≡ rect{stroke:'#fff'}、lineWidth ≡ radius ≡ alpha ≡ back）。
          const fill = cmd.fill;
          const stroke = cmd.stroke;
          const lineWidth = cmd.lineWidth;
          const radius = cmd.radius;
          const alpha = cmd.alpha;
          const back = cmd.back;
          sigMixU32(
            (fill !== undefined ? 1 : 0)
            | (stroke !== undefined ? 2 : 0)
            | (lineWidth !== undefined ? 4 : 0)
            | (radius !== undefined ? 8 : 0)
            | (alpha !== undefined ? 16 : 0)
            | (back !== undefined ? 32 : 0),
          );
          if (fill !== undefined) sigMixStr(fill);
          if (stroke !== undefined) sigMixStr(stroke);
          if (lineWidth !== undefined) sigMixNum(lineWidth);
          if (radius !== undefined) sigMixNum(radius);
          if (alpha !== undefined) sigMixNum(alpha);
          if (back !== undefined) sigMixNum(back ? 1 : 0);
          break;
        }
        case 'circle': {
          sigMixNum(cmd.x);
          sigMixNum(cmd.y);
          sigMixNum(cmd.r);
          const fill = cmd.fill;
          const stroke = cmd.stroke;
          const lineWidth = cmd.lineWidth;
          const alpha = cmd.alpha;
          sigMixU32(
            (fill !== undefined ? 1 : 0)
            | (stroke !== undefined ? 2 : 0)
            | (lineWidth !== undefined ? 4 : 0)
            | (alpha !== undefined ? 8 : 0),
          );
          if (fill !== undefined) sigMixStr(fill);
          if (stroke !== undefined) sigMixStr(stroke);
          if (lineWidth !== undefined) sigMixNum(lineWidth);
          if (alpha !== undefined) sigMixNum(alpha);
          break;
        }
        case 'line': {
          sigMixNum(cmd.x1);
          sigMixNum(cmd.y1);
          sigMixNum(cmd.x2);
          sigMixNum(cmd.y2);
          sigMixStr(cmd.stroke);
          sigMixNum(cmd.lineWidth);
          const alpha = cmd.alpha;
          const back = cmd.back;
          sigMixU32((alpha !== undefined ? 1 : 0) | (back !== undefined ? 2 : 0));
          if (alpha !== undefined) sigMixNum(alpha);
          if (back !== undefined) sigMixNum(back ? 1 : 0);
          break;
        }
        case 'text': {
          sigMixNum(cmd.x);
          sigMixNum(cmd.y);
          sigMixStr(cmd.text);
          const fill = cmd.fill;
          const font = cmd.font;
          const align = cmd.align;
          const baseline = cmd.baseline;
          const alpha = cmd.alpha;
          const shadow = cmd.shadow;
          const blur = shadow?.blur;
          sigMixU32(
            (fill !== undefined ? 1 : 0)
            | (font !== undefined ? 2 : 0)
            | (align !== undefined ? 4 : 0)
            | (baseline !== undefined ? 8 : 0)
            | (alpha !== undefined ? 16 : 0)
            | (shadow !== undefined ? 32 : 0)
            | (blur !== undefined ? 64 : 0),
          );
          if (fill !== undefined) sigMixStr(fill);
          if (font !== undefined) sigMixStr(font);
          if (align !== undefined) sigMixStr(align);
          if (baseline !== undefined) sigMixStr(baseline);
          if (alpha !== undefined) sigMixNum(alpha);
          if (shadow !== undefined) {
            sigMixStr(shadow.color);
            sigMixNum(shadow.offsetX);
            sigMixNum(shadow.offsetY);
            if (blur !== undefined) sigMixNum(blur);
          }
          break;
        }
        case 'polygon': {
          sigMixNum(cmd.offset);
          sigMixNum(cmd.count);
          const fill = cmd.fill;
          const stroke = cmd.stroke;
          const lineWidth = cmd.lineWidth;
          const alpha = cmd.alpha;
          const back = cmd.back;
          const overTiles = cmd.overTiles;
          sigMixU32(
            (fill !== undefined ? 1 : 0)
            | (stroke !== undefined ? 2 : 0)
            | (lineWidth !== undefined ? 4 : 0)
            | (alpha !== undefined ? 8 : 0)
            | (back !== undefined ? 16 : 0)
            | (overTiles !== undefined ? 32 : 0),
          );
          if (fill !== undefined) sigMixStr(fill);
          if (stroke !== undefined) sigMixStr(stroke);
          if (lineWidth !== undefined) sigMixNum(lineWidth);
          if (alpha !== undefined) sigMixNum(alpha);
          if (back !== undefined) sigMixNum(back ? 1 : 0);
          if (overTiles !== undefined) sigMixNum(overTiles ? 1 : 0);
          break;
        }
        case 'blit': {
          sigMixStr(cmd.textureId);
          sigMixNum(cmd.x);
          sigMixNum(cmd.y);
          sigMixNum(cmd.w);
          sigMixNum(cmd.h);
          const alpha = cmd.alpha;
          const fx = cmd.fx;
          const back = cmd.back;
          sigMixU32(
            (alpha !== undefined ? 1 : 0)
            | (fx !== undefined ? 2 : 0)
            | (back !== undefined ? 4 : 0),
          );
          if (alpha !== undefined) sigMixNum(alpha);
          if (fx !== undefined) sigMixFx(fx);
          if (back !== undefined) sigMixNum(back ? 1 : 0);
          break;
        }
        case 'clip': {
          sigMixNum(cmd.x);
          sigMixNum(cmd.y);
          sigMixNum(cmd.w);
          sigMixNum(cmd.h);
          break;
        }
        case 'unclip':
          break;
        case 'container': {
          sigMixStr(cmd.id);
          break;
        }
        case 'containerEnd':
          break;
        case 'segment': {
          sigMixStr(cmd.segment);
          break;
        }
        case 'segmentEnd':
          break;
      }
    }

    const verts = this._verts;
    for (let i = 0; i < this._vCursor; i += 1) sigMixNum(verts[i]!);

    return _sigH >>> 0;
  }

  /** Freeze and return the current frame. */
  end(): RenderModel {
    // One copy of the arena per frame (DEC-2): the model owns its vertices, so a
    // renderer still holding the previous model sees the shape it was given.
    const vertices = this._vCursor === 0 ? EMPTY_VERTS : this._verts.slice(0, this._vCursor);
    return Object.freeze({
      designWidth: this._width,
      designHeight: this._height,
      ...(this._background !== undefined ? { background: this._background } : {}),
      // The one small per-frame transform object only exists on *active*
      // effect frames (beads G5: a 150 ms window); identity frames allocate none.
      ...(this._tScale !== 1 ? {
        transform: Object.freeze({ scale: this._tScale, anchorX: this._tAx, anchorY: this._tAy }),
      } : {}),
      // `[WXG-T-1115]` 只在对局帧（视图调过 setBackPan）产出，菜单/静默帧零分配。
      ...(this._backPanSet ? {
        backPan: Object.freeze(
          this._backPanScale !== 1
            ? { x: this._backPanX, y: this._backPanY, scale: this._backPanScale }
            : { x: this._backPanX, y: this._backPanY },
        ),
      } : {}),
      commands: Object.freeze([...this._commands]),
      vertices,
    });
  }

  /**
   * `[WXG-T-1258]` 单帧同步消费出口（`App._render`）：返回**复用的活视图** ——
   * 外壳对象终身复用、`commands` 直指内部命令数组、`vertices` 用零拷贝
   * `subarray` 视图 ⇒ 净帧之外零数组拷贝、零封装分配（`transform`/`backPan`
   * 缺省帧不产出任何小对象）。
   *
   * ⚠ 契约与 {@link end} 不同：活视图**不冻结、下一帧就被覆写**，消费方必须
   * 在当帧 `draw` 内同步读完（`App.onRender` 既有契约「模型帧间复用，宿主不得
   * 留存」的同款纪律）。需要跨帧持有 ⇒ 用 {@link end}（独立快照，ADR-0024 J-2）。
   */
  endLive(): RenderModel {
    const m = this._liveModel;
    m.designWidth = this._width;
    m.designHeight = this._height;
    m.background = this._background;
    if (this._tScale !== 1) {
      const t = this._liveTransform;
      t.scale = this._tScale;
      t.anchorX = this._tAx;
      t.anchorY = this._tAy;
      m.transform = t;
    } else {
      m.transform = undefined;
    }
    if (this._backPanSet) {
      if (this._backPanScale !== 1) {
        const bp = this._liveBackPanScaled;
        bp.x = this._backPanX;
        bp.y = this._backPanY;
        bp.scale = this._backPanScale;
        m.backPan = bp;
      } else {
        const bp = this._liveBackPan;
        bp.x = this._backPanX;
        bp.y = this._backPanY;
        m.backPan = bp;
      }
    } else {
      m.backPan = undefined;
    }
    m.commands = this._commands;
    m.vertices = this._vCursor === 0 ? EMPTY_VERTS : this._verts.subarray(0, this._vCursor);
    return m;
  }
}

/** An empty model — handy default/placeholder. */
export const EMPTY_RENDER_MODEL: RenderModel = Object.freeze({
  designWidth: 0,
  designHeight: 0,
  commands: Object.freeze([]),
  vertices: EMPTY_VERTS,
});
