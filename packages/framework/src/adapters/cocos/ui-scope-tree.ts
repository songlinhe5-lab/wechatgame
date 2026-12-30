/**
 * UI-60 P1（可证部分）· **容器 × 段层树内核**（引擎无关）
 * 正本 = `docs/architecture/adr/ADR-0033-ui-container-layer-ordering.md` DEC-1…4 / DEC-9。
 *
 * 为什么切成「内核 + cc 薄壳」：`bindings.ts` 那条腿只能由设备证（真节点、真叠序、真
 * draw call），而「层怎么排 / 何时建 / 越界怎么办」是纯逻辑，可以在 Node 里逐条钉死。
 * 本文件因此⛔ 不 import `cc`（L3 同源纪律），宿主只通过 {@link UiScopeTreeHooks.create}
 * 交出一个作用域的通道三件套。
 *
 * 四条规则（每条都有单测，改之前先想清楚要动哪条）：
 *  1. **懒建**：`enter*` 不建层，只有真落笔（读 {@link UiScopeTree.current}）才建 ⇒
 *     与 `CocosRenderModelRenderer.lastScopeCount` 同口径，⛔ 不得按预估虚报预算。
 *     唯一例外：段作用域需要父节点，故建段时顺带把容器层建出来（它必然会被用到）。
 *  2. **容器序 = 出现序**（栈自下而上，首次出现时定兄弟位，跨帧复用不重排）；
 *     **段序 = `UI_SEGMENT_ORDER` 枚举序**（`page < hud < modal < toast`），
 *     ⛔ 不是绘制先后——这正是 Cocos 端把指令序压成通道序那类缺陷的反面教材。
 *  3. 段作用域挂在容器作用域**之下**（父子）：父层自带 Graphics，子层天然画在它之上 ⇒
 *     「未标段 = 容器默认段」与「hud 在 page 之上」用同一棵树表达，不需要 zIndex（DEC-4）。
 *  4. 越界与不配对不抛、不误建层（未进容器就开段 ⇒ warn-once 并忽略；空栈退出 ⇒ no-op）。
 */

import { UI_SEGMENT_ORDER, type UiSegment } from '../../core/render/render-model.js';
import type { CocosUiScopeHostLike, CocosUiScopeLike } from './cocos-renderer.js';

/**
 * `[WXG-T-1028]` 容器 / 裁切子树里**四通道的固定子节点顺序**（真源，宿主按此建节点）。
 *
 * ⚠ 顺序 = Cocos UI 绘制序：先画者被后画者盖。`blit` 必须在 `graphics` **之前**，否则容器内
 * 的静态位图（木牌 / 橱窗 / 道具底框）会盖住同容器的程序化矢量（右上关闭叉 / 标题 / 星级框）
 * ⇒ 后者整片消失（T-1026 起真机与实帧同症，2026-11-22 用户实测四项缺失）。`segments` 恒末位
 * ⇒ 段层整棵在父容器三通道之上（ADR-0033 DEC-4）。
 *
 * ⛔ 不要靠各宿主各写一遍 `addChild` 顺序：两处真源必然漂移（`_createScope` 与 `_createClip`
 * 就曾一错一对）。宿主统一遍历本常量建节点。
 */
export const UI_SCOPE_CHANNEL_ORDER = ['blit', 'graphics', 'labels', 'segments'] as const;
export type UiScopeChannel = (typeof UI_SCOPE_CHANNEL_ORDER)[number];

/**
 * 一个作用域 = 一对全通道提交体（矢量 + 标签）＋ 承载节点 ＋ 可选位图腿父节点。
 * `handle` 由宿主创建（cc 侧 = 那个 `Node`），内核只把它当不透明值转交，⛔ 不解读。
 */
export interface UiScopeChannels extends CocosUiScopeLike {
  readonly handle: unknown;
  /** 静态位图腿（`BlitLayerUI` 一类）本帧应挂到哪个节点；缺省 ⇒ 宿主沿用默认位图层。 */
  readonly blitParent?: unknown;
  /**
   * `[ADR-0037]` 容器分组节点（三通道的父）。裁切子树挂在它下面，与三通道同级；
   * 缺省 ⇒ 该宿主不支持逐容器裁切。
   */
  readonly group?: unknown;
}

/** `[ADR-0037]` 逐容器裁切子树：一个带模板矩形的子作用域，另可逐帧更新裁切矩形。 */
export interface UiClipChannels extends UiScopeChannels {
  setRect(x: number, y: number, w: number, h: number): void;
  /**
   * 帧首复位模板（清蒙版图形 + stencil stage 归零）。缺省 ⇒ 不做事。
   * ⚠ 必须做：本帧未使用裁切时，上一帧留在模板上的 ENTER 级可能罩住后续兄弟层
   * （同 `beads-blit-carrier` 的 `beginFrame` 复位）。
   */
  reset?(): void;
}

/** 宿主注入的四件事：根节点、旧单层那两个提交体、默认位图父、建层工厂。 */
export interface UiScopeTreeHooks {
  readonly root: unknown;
  /** **必须是今天那两个提交体**（主 `Graphics` + 主标签池）⇒ 视图未发层级命令时逐字等价。 */
  readonly defaultScope: CocosUiScopeLike;
  readonly defaultBlitParent: unknown;
  /**
   * 建一个作用域。`siblingIndex` 由内核按规则 2 算好，宿主直接
   * `node.setSiblingIndex(siblingIndex)`（⛔ 宿主不得自行决定序，否则两处真源）。
   *
   * ⚠ 该值可能是 {@link UI_SCOPE_TOP_MOST_SIBLING}（= 恒置顶容器，见 `topMost`）⇒ 宿主**必须
   * clamp 到末位**（`Math.min(v, parent.children.length - 1)`），⛔ 不得把超大数直接交给引擎。
   */
  create(key: string, parent: unknown, siblingIndex: number): UiScopeChannels;
  /**
   * `[ADR-0037]` 建裁切子树（模板矩形 + 子 Graphics / Labels / BlitLayerUI），挂在 `group`
   * 下并追加为末位。缺省 ⇒ 该宿主不支持逐容器裁切，`enterClip` 返回 false（回落全局 clip）。
   */
  createClip?(key: string, group: unknown, x: number, y: number, w: number, h: number): UiClipChannels;
  /**
   * `[ADR-0033 §S1]` **恒置顶容器 id**（调试层一类：必须永远在一切容器之上）。省略 ⇒ 纯出现序。
   *
   * 语义只有两条：① 该容器建层时兄弟位取 {@link UI_SCOPE_TOP_MOST_SIBLING}（宿主 clamp 到末位）；
   * ② 每次 `enterContainer` 它都重新压回末位（否则后来新建的容器会把它顶下去）。序仍由内核决定，
   * 宿主只按给定值落位。
   */
  readonly topMost?: string;
  /** 把某作用域重新压回末位（**仅** `topMost` 容器会被调；不提供 ⇒ 只在建层时置顶一次）。 */
  raise?(scope: UiScopeChannels): void;
}

/** 恒置顶容器建层时用的兄弟位哨兵（宿主 clamp 到末位，见 {@link UiScopeTreeHooks.create}）。 */
export const UI_SCOPE_TOP_MOST_SIBLING = Number.MAX_SAFE_INTEGER;

/**
 * `[ADR-0033 §S1]` 调试层容器 id（性能覆层 / 安全区标定线）：**必须永远在最顶**
 * （`bindings.ts` 把它登记为 `topMost`）。视图只发这一个 id，⛔ 不得另造第二份。
 */
export const UI_DEBUG_SCOPE_ID = '__debug';

/** 一个容器在一帧里的状态：当前段、容器默认段层、各段层（跨帧复用）。 */
class ContainerFrame {
  segment: UiSegment | null = null;
  own: UiScopeChannels | null = null;
  readonly segments = new Map<UiSegment, UiScopeChannels>();
  /** `[ADR-0037]` 裁切子树（跨帧复用）；`clipActive` = 本帧正处于裁切段。 */
  clip: UiClipChannels | null = null;
  clipActive = false;
  /** 裁切结束后的「后置层」（挂在裁切子树之后）⇒ 收尾 chrome 仍压在被裁内容之上。 */
  post: UiScopeChannels | null = null;
  postActive = false;

  /**
   * `[WXG-T-1154 · P0-6]` 当前层序游标（初值 = 首现兄弟位）；帧内单调序校验后可被
   * `raise` 推进为最新序号（跨帧保留 ⇒ 稳态帧零 `raise`）。
   */
  order: number;

  constructor(readonly key: string, readonly sibling: number) {
    this.order = sibling;
  }
}

export class UiScopeTree implements CocosUiScopeHostLike {
  private readonly _frames = new Map<string, ContainerFrame>();
  private readonly _stack: ContainerFrame[] = [];
  private readonly _all: UiScopeChannels[] = [];
  private _warnedSegmentWithoutContainer = false;
  private _warnedNestedClip = false;
  /**
   * `[WXG-T-1154 · P0-6]` 帧内已出现的非置顶顶层容器最大层序游标（`beginFrame` 归 −1）。
   * 延迟首建容器（如 `flights` 只在有飞行帧才进）兄弟位比先建弹窗更靠后 ⇒ 出现序被逆转；
   * 本游标让**重入**的早建容器 `raise` 回后来者之上，正常按序帧零额外引擎调用。
   */
  private _frameMaxOrder = -1;
  /** `[WXG-T-1487]` 全局单调物理层序计数器，保证 `frame.order ↔ Cocos 物理兄弟序` 严格双射。 */
  private _nextOrder = 0;

  constructor(private readonly _hooks: UiScopeTreeHooks) {}

  /** 旧单层那两个提交体（宿主可直接用作 `CocosRenderer` 的第一参）。 */
  get defaultScope(): CocosUiScopeLike {
    return this._hooks.defaultScope;
  }

  beginFrame(): void {
    // 帧首：清栈（跨帧复用已建的层），并把**所有**曾建出来的层清空归还——包括默认层。
    // 未被本帧使用的层因此不留上帧像素（DEC-3 的「帧首清层」义务在这里兑现）。
    this._stack.length = 0;
    this._frameMaxOrder = -1;
    const scopes = this._all;
    for (let i = 0; i < scopes.length; i += 1) {
      scopes[i]!.graphics.clear();
      scopes[i]!.labels.releaseAll();
      // `[ADR-0037]` 裁切子树另清模板（普通作用域没有 reset ⇒ no-op）。
      (scopes[i] as UiClipChannels).reset?.();
    }
    this._hooks.defaultScope.graphics.clear();
    this._hooks.defaultScope.labels.releaseAll();
    // `[ADR-0037]` 裁切是段级状态：帧首归零，层本身跨帧复用（内容已清）。
    for (const frame of this._frames.values()) {
      frame.clipActive = false;
      frame.postActive = false;
    }
  }

  enterContainer(id: string): void {
    let frame = this._frames.get(id);
    if (!frame) {
      // 兄弟位 = 首次出现序（容器栈自下而上；⛔ 不按 id 字母序、也不每帧重排）
      frame = new ContainerFrame(id, this._frames.size);
      this._frames.set(id, frame);
    }
    frame.segment = null;
    this._stack.push(frame);
    // `[ADR-0033 §S1]` 恒置顶容器每次进入都压回末位：后来新建的容器是 addChild 追加
    // ⇒ 不重压就会被顶到它下面（调试层必须永远看得见）。
    if (id === this._hooks.topMost) {
      if (frame.own) this._hooks.raise?.(frame.own);
      return;
    }
    // `[WXG-T-1154 · P0-6]` 帧内单调序校验：本容器早先帧首建得更晚（兄弟位被后建者顶高），
    // 当前帧绘制序却被逆转 ⇒ 重入时 `raise` 压回后来者之上并推进游标；正常按序帧零 `raise`。
    if (frame.own) {
      if (frame.order <= this._frameMaxOrder) {
        this._hooks.raise?.(frame.own);
        frame.order = this._nextOrder++;
      }
      if (frame.order > this._frameMaxOrder) this._frameMaxOrder = frame.order;
    }
  }

  /** 未进容器时开段 = 语义错误：忽略（warn-once），仍画默认层，⛔ 不猜父层。 */
  enterSegment(segment: UiSegment): void {
    const frame = this._stack[this._stack.length - 1];
    if (!frame) {
      if (!this._warnedSegmentWithoutContainer) {
        this._warnedSegmentWithoutContainer = true;
        console.warn(`[UiScopeTree] \`beginSegment("${segment}")\` 出现在任何 \`beginContainer\` 之前，已忽略（ADR-0033 DEC-2）。`);
      }
      return;
    }
    frame.segment = segment;
  }

  exitSegment(): void {
    const frame = this._stack[this._stack.length - 1];
    if (frame) frame.segment = null;
  }

  exitContainer(): void {
    this._stack.pop();
  }

  /**
   * `[ADR-0037]` 进入**逐容器裁切**：在当前容器分组下建（或复用）裁切子树，返回 true。
   * 未进容器 / 宿主未实现 `createClip` / 本帧已在裁切后段 ⇒ false（渲染器回落全局 clipHost）。
   */
  enterClip(x: number, y: number, w: number, h: number): boolean {
    const frame = this._stack[this._stack.length - 1];
    if (!frame) return false;
    if (frame.clipActive || frame.postActive) {
      if (!this._warnedNestedClip) {
        this._warnedNestedClip = true;
        console.warn('[UiScopeTree] 同一容器一帧内只支持一次裁切（ADR-0037）；后一次已回落全局 clipHost。');
      }
      return false;
    }
    const own = this._ownScope(frame);
    const group = own.group;
    if (group === undefined || !this._hooks.createClip) return false;
    if (frame.clip === null) {
      frame.clip = this._hooks.createClip(`${frame.key}·clip`, group, x, y, w, h);
      this._all.push(frame.clip);
    } else {
      frame.clip.setRect(x, y, w, h);
    }
    frame.clipActive = true;
    return true;
  }

  /** `[ADR-0037]` 退出裁切：切到「裁切后置层」，保证收尾 chrome 仍在被裁内容之上。 */
  exitClip(): void {
    const frame = this._stack[this._stack.length - 1];
    if (!frame || !frame.clipActive) return;
    frame.clipActive = false;
    if (frame.post === null) {
      const own = this._ownScope(frame);
      if (own.group === undefined) return;
      // 末位追加：裁切子树之后 ⇒ 后置层压住裁切内容（序由内核给，宿主只 clamp）。
      frame.post = this._hooks.create(`${frame.key}·post`, own.group, UI_SCOPE_TOP_MOST_SIBLING);
      this._all.push(frame.post);
    }
    frame.postActive = true;
  }

  /** 当前作用域；栈空 = 默认层。**读它即视为「要落笔」⇒ 层在此刻才建**（规则 1）。 */
  get current(): CocosUiScopeLike {
    return this._resolve();
  }

  /** 本帧静态位图腿应挂的节点（P1 的菜单位图 / 卡底缩略走这里，不再固定盖住遮罩）。 */
  get blitParent(): unknown {
    const scope = this._resolve();
    if (scope === this._hooks.defaultScope) return this._hooks.defaultBlitParent;
    const bp = (scope as UiScopeChannels).blitParent;
    return bp === undefined ? this._hooks.defaultBlitParent : bp;
  }

  private _resolve(): CocosUiScopeLike {
    const frame = this._stack[this._stack.length - 1];
    if (!frame) return this._hooks.defaultScope;
    // `[ADR-0037]` 裁切段 / 裁切后置层优先于容器默认段与段层。
    if (frame.clipActive && frame.clip) return frame.clip;
    if (frame.postActive && frame.post) return frame.post;
    const own = this._ownScope(frame);
    const segment = frame.segment;
    if (segment === null) return own;
    const hit = frame.segments.get(segment);
    if (hit) return hit;
    // 段序 = 枚举序（不是进入先后）；父节点 = 容器层，子层天然画在它之上 ⇒ 无需 zIndex。
    const scope = this._hooks.create(`${frame.key}·${segment}`, own.handle, UI_SEGMENT_ORDER.indexOf(segment));
    frame.segments.set(segment, scope);
    this._all.push(scope);
    return scope;
  }

  private _ownScope(frame: ContainerFrame): UiScopeChannels {
    const hit = frame.own;
    if (hit) return hit;
    const isTop = frame.key === this._hooks.topMost;
    // `[WXG-T-1487]` 若已有容器先建或曾 raise 推进 `_nextOrder`，新建容器在 Cocos 物理落于末位，
    // 必须取 `UI_SCOPE_TOP_MOST_SIBLING` 且分配单调 `_nextOrder`，保持 `frame.order ↔ 物理兄弟序` 严格双射。
    const sibling = isTop || this._nextOrder > frame.sibling ? UI_SCOPE_TOP_MOST_SIBLING : frame.sibling;
    const scope = this._hooks.create(frame.key, this._hooks.root, sibling);
    frame.own = scope;
    this._all.push(scope);
    if (!isTop) {
      frame.order = this._nextOrder++;
      if (frame.order > this._frameMaxOrder) this._frameMaxOrder = frame.order;
    }
    return scope;
  }
}
