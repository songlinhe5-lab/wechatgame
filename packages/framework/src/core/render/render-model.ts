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

  constructor(designWidth: number, designHeight: number) {
    this._width = designWidth;
    this._height = designHeight;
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
    this._commands.push({
      kind: 'blit', textureId, x, y, w, h,
      ...(out !== undefined ? { alpha: out } : {}),
      ...(opts?.fx !== undefined ? { fx: opts.fx } : {}),
    });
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
   *  - **valid between `end()` and the next `begin()`** — it reads the builder's
   *    own command list and vertex arena, both of which `begin()` rewinds;
   *  - 32-bit FNV-style mix ⇒ a collision costs one stale frame, not a corrupt
   *    state. Numbers are quantised to 1/64 design px: a sub-pixel delta is below
   *    the visibility floor by design, and a *fractional* pitch change must not
   *    force a repaint every frame;
   *  - values are mixed in **insertion order**, keys are not. Same `kind` ⇒ same
   *    shape ⇒ same order, so the walk is order-stable; new command fields are
   *    picked up automatically (no per-kind switch to maintain). Nested bags
   *    (`fx`) are walked the same way — legal because `BlitFx` is JSON-safe by
   *    contract and its producers pin key order (rule 4 in the type doc);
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
    let h = 2166136261;
    const mix = (v: number): void => {
      h = (Math.imul(h, 16777619) + ((v * 64) | 0)) | 0;
    };
    const mixStr = (s: string): void => {
      for (let i = 0; i < s.length; i += 1) h = (Math.imul(h, 16777619) + s.charCodeAt(i)) | 0;
    };
    // Field values, one level of nesting (`fx` bags and `number[]` payloads both
    // walk as objects ⇒ index/key order is the insertion order).
    const mixVal = (v: unknown): void => {
      if (typeof v === 'number') mix(v);
      else if (typeof v === 'string') mixStr(v);
      else if (typeof v === 'boolean') mix(v ? 1 : 0);
      else if (v !== null && typeof v === 'object') {
        const bag = v as Record<string, unknown>;
        for (const k in bag) mixVal(bag[k]);
      }
    };

    mix(this._width);
    mix(this._height);
    if (this._background !== undefined) mixStr(this._background);
    mix(this._tScale);
    mix(this._tAx);
    mix(this._tAy);
    // `[WXG-T-1123]` 底图平移也是内容的一部分：只走相机（命令流逐字节相同）的帧必须判脏，
    // 否则前置门会跳过重画，出现「珠子随相机走、描边留在原地」的半截冻屏。缺省帧不掺
    // （与 WXG-T-1115 的零字段契约同口径 ⇒ 菜单帧指纹与旧实现逐位相同）。
    if (this._backPanSet) {
      mix(1);
      mix(this._backPanX);
      mix(this._backPanY);
      if (this._backPanScale !== 1) mix(this._backPanScale);
    }

    for (const cmd of this._commands) {
      const rec = cmd as unknown as Record<string, unknown>;
      for (const key in rec) mixVal(rec[key]);
    }

    const verts = this._verts;
    for (let i = 0; i < this._vCursor; i += 1) mix(verts[i]!);

    return h >>> 0;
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
}

/** An empty model — handy default/placeholder. */
export const EMPTY_RENDER_MODEL: RenderModel = Object.freeze({
  designWidth: 0,
  designHeight: 0,
  commands: Object.freeze([]),
  vertices: EMPTY_VERTS,
});
