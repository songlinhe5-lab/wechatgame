/**
 * ============================================================================
 *  UNVERIFIED — requires Cocos Creator 3.8 editor to compile and run.
 * ============================================================================
 *
 * This is the ONLY file in the framework that imports `cc`. It is excluded from
 * the Node `tsc --noEmit` run (see packages/framework/tsconfig.json `exclude`)
 * and is never imported by tests, because the `cc` module only exists inside a
 * Cocos Creator project.
 *
 * Every call below is marked ⚠ where the exact API name/signature could not be
 * confirmed without the editor. See
 * docs/engine-reference/cocos/VERSION.md → "Knowledge gaps / to verify".
 *
 * USAGE (in a Cocos game project):
 *   1. Add `Bootstrap.ts` under `assets/scripts/`.
 *   2. Create an empty scene, add ONE node, attach `Bootstrap` to it.
 *   3. That is the entire scene — every other node is built here from code
 *      (see ADR-0003: empty scene + code-driven construction).
 */

import {
  _decorator,
  Color,
  Component,
  director,
  Director,
  Graphics,
  HorizontalTextAlignment,
  VerticalTextAlignment,
  input as ccInput,
  Input,
  Label,
  Node,
  UITransform,
  // WXG-T-104：`screen.devicePixelRatio` 是输入源（`pal/input`）同引擎同源的 DPR，
  // 归一化必须用它，不要自己复刻 `min(dpr, 2)` 的封顶规则。
  screen,
  view,
  type EventTouch,
} from 'cc';

import { App } from '../../compose/app.js';
import type { RenderPass } from '../../contracts/render.js';
import type { Game } from '../../core/game/game.js';
import type { OpenDataProvider } from '../../core/opendata/provider.js';
import type { PlatformConfig } from '../../core/ports/index.js';
import {
  DevConsolePlugin,
  ErrorMonitorPlugin,
  MotionDiagPlugin,
  PerfTelemetryPlugin,
  type AppPlugin,
} from '../../core/diagnostics/index.js';
import type { Platform } from '../../platform/platform.js';
import { RenderPipeline } from '../../render/render-pipeline.js';
import { CocosRenderModelRenderer, createColorFactory } from './cocos-renderer.js';
import type { CocosBlitCarrierLike, CocosClipHostLike, CocosTextShadow } from './cocos-renderer.js';
import { createEngineHostEnv, type EngineHostEnv } from './host-env.js';
import { CocosInputBridge } from './input-bridge.js';
import { CocosLoopBridge } from './loop-bridge.js';
import { PooledLabelSource } from './label-pool.js';
import { resolveLabelFontBucket } from './label-font-bucket.js';
import { UI_DEBUG_SCOPE_ID, UiScopeTree, type UiClipChannels, type UiScopeChannels } from './ui-scope-tree.js';
import type { CocosTouchSpace, CocosTouchSpaceWx } from './touch-normalize.js';
import { normalizeCocosTouch, normalizeCocosTouchWx } from './touch-normalize.js';
import { detectPlatform } from '../../platform/index.js';

const { ccclass, property } = _decorator;

/** Design resolution — keep in sync with the platform adapter config. */
const DESIGN_WIDTH = 750;
const DESIGN_HEIGHT = 1334;

/**
 * 引擎 `stencil-manager` 的 ENTER_LEVEL（同 `beads-blit-carrier`，ADR-0037 逐容器裁切用）。
 * ⛔ 不引用 `cc.Mask`：mask 模块关着，`addComponent(Mask)` 会把真机打崩。
 */
const STENCIL_ENTER = 2;
function setStencil(g: Graphics, stage: number): void {
  (g as unknown as { stencilStage: number }).stencilStage = stage;
}

@ccclass('Bootstrap')
export class Bootstrap extends Component {
  /** ⚠ Injected by the editor scene; assigns the concrete game implementation. */
  @property
  public autoStart = true;

  private _app: App | null = null;
  private _loop: CocosLoopBridge | null = null;
  /**
   * `[WXG-T-1113]` 引擎渲染段卡表的起点（`platform.now()`；`0` = 无进行中的卡表）。
   * 引擎 render 相位在我们的 update（tick）之后 —— 帧间隔里 `tickMs` 之外的那段
   * （batcher 提交 + mesh 上传 + present）就落在这里。
   */
  private _engineDrawT0 = 0;
  private _onEngineBeforeDraw = (): void => {
    const app = this._app;
    if (!app || !app.drawCostWanted) return;
    this._engineDrawT0 = app.platform.now();
  };
  private _onEngineAfterDraw = (): void => {
    if (this._engineDrawT0 <= 0) return;
    const app = this._app;
    if (!app) return;
    const end = app.platform.now();
    app.reportEngineDrawMs(end - this._engineDrawT0);
    // `[WXG-T-1114]` 引擎渲染终点墙钟：下一帧 tick 起点据此算空档 idleMs。
    app.noteEngineDrawEnd(end);
    this._engineDrawT0 = 0;
  };
  private _graphics: Graphics | null = null;
  /** `[WXG-T-256]` 底图提交体（`model.background` 的全屏 rect），恒在珠下。 */
  private _back: Graphics | null = null;
  /** `[WXG-T-1465]` 背景位图层：Background 之上、BoardOutline 之下（台面垫通铺底纹与边角水彩）。 */
  private _backBlitLayer: Node | null = null;
  /** `[WXG-T-1115]` Outline 静态层（盘面剪影描边），Background 之上、BlitLayer 之下。 */
  private _outline: Graphics | null = null;
  /** `[WXG-T-1122]` 抬起影矢量层：BlitTiles 之上、BlitAtlas 之下。 */
  private _tileOverlay: Graphics | null = null;
  /** `[WXG-T-256]` blit 载体层（珠）：夹在底图与矢量 UI 之间。 */
  private _blitLayer: Node | null = null;
  /** `[WXG-T-271 / ADR-0031]` UI 位图层：夹在矢量 UI 与 `Labels` 之间（全彩静态位图专用）。 */
  private _blitLayerUI: Node | null = null;
  /** 菜单走马灯蒙版。默认不建（breakout）。beads 覆写 {@link createMenuClip}。 */
  private _menuClip: { host: CocosClipHostLike; blitLayer: Node } | null = null;
  private _renderer: CocosRenderModelRenderer | null = null;
  private _bridge: CocosInputBridge | null = null;
  /** `[WXG-T-451]` 全局 input 监听已挂（onDestroy 对称 off）。 */
  private _inputBound = false;
  private _labels: PooledLabelSource | null = null;
  /**
   * `[UI-60 P1 / ADR-0033 DEC-3]` 容器树宿主节点：每个可见容器一个子树，
   * 整棵恒排在默认五通道（含 `Labels`）之后 ⇒ 容器内命令恒画在未容器化的页面命令之上。
   */
  private _uiContainers: Node | null = null;
  /** `[UI-60 P1]` 容器 × 段层树内核（兄弟位全由它算，⛔ 本文件不决定序）。 */
  private _scopes: UiScopeTree | null = null;
  /** GameRoot 容器（WXG-T-132 全局变换的缩放宿主）；位置恒自 (0,0) 出发。 */
  private _root: Node | null = null;
  private _resizeBound = false;
  private _canvasResizeBound = false;
  private _wxResizeBound = false;
  /** Cached host platform + engine host adapter (initialized lazily via `getHostEnv()` or `launch()`). */
  private _platform: Platform | null = null;
  private _hostEnv: EngineHostEnv | null = null;
  /** [WXG-T-1005] blit carrier warmup Promise；null = 无载体或载体无 warmup。 */
  protected _warmupPromise: Promise<unknown> | null = null;

  /** Bound once in `launch()`; re-fits the viewport when the page or canvas resizes. */
  private readonly _onWindowResize = (): void => this._fitToGameCanvas();
  /** 微信小游戏 `wx.onWindowResize` 回调（兼容 `{ size: { windowWidth, windowHeight } }` 与扁平结构）。 */
  private readonly _onWxWindowResize = (res?: {
    size?: { windowWidth?: number; windowHeight?: number };
    windowWidth?: number;
    windowHeight?: number;
  }): void => {
    const w = res?.size?.windowWidth ?? res?.windowWidth;
    const h = res?.size?.windowHeight ?? res?.windowHeight;
    this._fitToGameCanvas(w, h);
  };

  /** Subclasses may override to supply buildEnv, adUnitIds, defaultShare, etc. */
  protected createPlatformConfig(): PlatformConfig {
    return {};
  }

  /** Lazily resolves and caches the platform + multi-channel EngineHostEnv. */
  protected getHostEnv(): EngineHostEnv {
    if (!this._hostEnv) {
      const platform = this._platform ?? detectPlatform(this.createPlatformConfig());
      this._platform = platform;
      this._hostEnv = createEngineHostEnv(platform);
    }
    return this._hostEnv;
  }

  /** Subclasses / games override this to supply their Game implementation. */
  protected createGame(): Game {
    throw new Error('Bootstrap.createGame() must be overridden by the game project');
  }

  /**
   * `[WXG-T-253 / ADR-0030 DEC-2 · S5′]` **blit 载体注入点**（游戏侧可选覆写）。
   *
   * 默认 `null` ⇒ 不注入 ⇒ `CocosRenderModelRenderer` 继续走 warn-once skip
   * （= 今日生产行为，逐字节不变）。
   *
   * ⚠ 形参 `[WXG-T-256 / S5′-3]` 由 GameRoot 改为**专用的 BlitLayer 节点**：载体把 `Sprite`
   * 挂在它下面就自动落在「底图之上、矢量 UI（HUD/面板/彩带）之下」——旧写法（挂 GameRoot 末）
   * 会把珠排到 `Graphics` 之后 ⇒ 珠子盖住暂停/结算面板与 scrim。BlitLayer 仍是 GameRoot 的子节点
   * ⇒ WXG-T-132 的整屏节点缩放与 `Graphics` 同一坐标系两个性质都不变。
   *
   * ⛔ 框架不造载体：图集 / 节点池 / mask 资产加载全在 `games/<game>/cocos/assets/scripts/`。
   *
   * ⚠ 第二形参 `[WXG-T-271 / ADR-0031 §6]` = **BlitLayerUI**（`Graphics` 之上、`Labels` 之下）：
   * 珠层必须在 `Graphics` 之下（不盖面板），但 boss 缩略这类**全彩静态位图**画在 UI 卡底里，
   * 同一层会被 `Graphics` 的底色矩形整个盖住（浏览器产物 A/B 实测：blit 已发出、槽位无像素）
   * ⇒ 两条腿需要两个层。不用位图腿的实现者可忽略它。
   */
  protected createBlitCarrier(
    _layer: Node,
    _uiLayer: Node,
    _clipLayer?: Node,
    _hostEnv?: EngineHostEnv,
    _openData?: OpenDataProvider | null,
    _backLayer?: Node,
  ): CocosBlitCarrierLike | null {
    return null;
  }

  /**
   * 菜单走马灯裁切。默认不建节点。
   * `blitLayer` 必须是蒙版节点的子节点：模板测试只罩子树。
   * 调用点在 BlitLayerUI 之后、Labels 之前，滑动层压住窗框、压不住文字。
   */
  protected createMenuClip(_parent: Node): { host: CocosClipHostLike; blitLayer: Node } | null {
    return null;
  }

  /**
   * 设计高是否随屏幅动态（宽恒 750、高 = max(基准, 750×屏高/屏宽)）。默认 `false` = 固定 1334，
   * 与历史行为逐字节相同；只有游戏的版式已按 `viewport.designHeight` 适配时才覆写为 `true`
   * （beads 菜单 + 对局 HUD 已适配；breakout 未适配 ⇒ 保持默认）。
   */
  protected useDynamicHeight(): boolean {
    return false;
  }

  start(): void {
    // The renderer converts design space (bottom-left origin) to the canvas
    // centre by subtracting designWidth/2, designHeight/2. That maths assumes
    // THIS node sits exactly at the Canvas centre — i.e. position (0,0) for a
    // default 3.x Canvas. Any other offset double-shifts the whole scene
    // (observed 2026-09-13: bricks clipped to the bottom-left).
    const p = this.node.position;
    if (Math.abs(p.x) > 0.5 || Math.abs(p.y) > 0.5) {
      console.warn(
        `[Bootstrap] node position (${p.x}, ${p.y}) is not (0, 0). ` +
        'The renderer assumes the Bootstrap node sits at the Canvas centre. ' +
        'Reset Position to (0, 0, 0) in the Inspector or the scene will render offset.',
      );
    }
    this._buildGraph();
    if (this.autoStart) this.launch(this.createGame());
  }

  protected createPlugins(_game: Game, hostEnv: EngineHostEnv): AppPlugin[] {
    const plugins: AppPlugin[] = [
      new ErrorMonitorPlugin(),
      new PerfTelemetryPlugin(),
    ];
    if (hostEnv.debugAllowed) {
      plugins.push(
        new MotionDiagPlugin({
          autoStart: true,
          autoReportFrames: 420,
          mountGlobal: true,
          log: (line): void => {
            // eslint-disable-next-line no-console
            console.log(`[MOTION] ${line}`);
          },
        }),
        new DevConsolePlugin(),
      );
    }
    return plugins;
  }

  async launch(game: Game): Promise<void> {
    const platformConfig = this.createPlatformConfig();
    const platform = this._platform ?? detectPlatform(platformConfig);
    this._platform = platform;
    if (!this._hostEnv) this._hostEnv = createEngineHostEnv(platform);
    const app = new App({
      game,
      platform,
      platformConfig,
      plugins: this.createPlugins(game, this._hostEnv),
      designWidth: DESIGN_WIDTH,
      designHeight: DESIGN_HEIGHT,
      // `[WXG-T-280]` 宽恒定版式（菜单链式底锚需要真全屏高）；逐游戏声明，默认关。
      dynamicHeight: this.useDynamicHeight(),
    });

    this._app = app;
    // `[WXG-T-1113]` 引擎渲染段探针：按 `drawCostWanted` 门控，release 一次时钟都不读；
    // onDestroy 对称 off（Director 是引擎单例，不随节点销毁自动解绑）。
    director.on(Director.EVENT_BEFORE_DRAW, this._onEngineBeforeDraw, this);
    director.on(Director.EVENT_AFTER_DRAW, this._onEngineAfterDraw, this);
    // 动态高：GameRoot 尺寸跟上实际设计高（构造基准档下为恒等操作）。
    this._root?.getComponent(UITransform)?.setContentSize(app.viewport.designWidth, app.viewport.designHeight);
    this._bindRenderer();
    this._bindInput();
    // [WXG-T-1005] 等 blit carrier warmup resolve —— 菜单第一帧才能有 menuBitmapResolver，
    // 招牌/CTA/背景直接走位图（不闪 v1 矢量腿）。无 warmup 时立即通过。
    await (this._warmupPromise ?? Promise.resolve());
    this._loop = new CocosLoopBridge(
      app,
      this,
      undefined,
      // `[WXG-T-1113]` tick 段卡表（loop-bridge 内部再按 drawCostWanted 门控）。
      () => app.platform.now(),
    );
    this._loop.start();
    // Must run AFTER the loop starts: CocosLoopBridge.start() calls
    // App.startHostDriven() (WXG-T-122), which re-fits the viewport to
    // platform.getScreenSize(). Doing this any earlier gets silently
    // overwritten (observed 2026-09-13).
    this._fitToGameCanvas();
    if (!this._resizeBound) {
      const target = (globalThis as { addEventListener?: (t: string, l: () => void) => void })
        .addEventListener;
      if (target) {
        target.call(globalThis, 'resize', this._onWindowResize);
        this._resizeBound = true;
      }
    }
    if (!this._canvasResizeBound) {
      view.on('canvas-resize', this._onWindowResize, this);
      this._canvasResizeBound = true;
    }
    if (!this._wxResizeBound) {
      const wxApi = (globalThis as { wx?: { onWindowResize?: (cb: typeof this._onWxWindowResize) => void } }).wx;
      if (wxApi && typeof wxApi.onWindowResize === 'function') {
        wxApi.onWindowResize(this._onWxWindowResize);
        this._wxResizeBound = true;
      }
    }
  }

  /**
   * Align the framework screen space with `EventTouch.getLocation()`.
   *
   * getLocation() is **canvas-relative** but in *device* px (`× dpr`), not CSS
   * px — corrected 2026-09-15 (WXG-T-104): the old text claimed CSS px, which
   * is one half of the defect (the other half being the bottom-left origin).
   * The canvas-relative part is still true and is why this matters: the
   * auto-detected Web platform reports the whole window, so on the editor
   * preview the canvas sits offset inside the page and every input x/y was off
   * by the canvas offset (observed 2026-09-13: click at page x=600 delivered
   * raw x=335). Resizing the viewport to the canvas element makes both spaces
   * agree; the device-px part is undone in `readTouch()` (÷ dpr).
   * On WeChat the canvas is fullscreen, so this is a no-op.
   */
  private _fitToGameCanvas(hintWidth?: number, hintHeight?: number): void {
    if (!this._app) return;
    // 优先读 DOM `#GameCanvas`（web-mobile / 编辑器预览）；微信 / iPad / 鸿蒙 Pad 无 DOM
    // ⇒ 回落 `wx.onWindowResize` 传入尺寸 / `platform.getScreenSize()` / `screen.windowSize ÷ dpr`，
    // 否则旋转或分屏后 `App.viewport` 与 `GameRoot` 尺寸停留在旧方向（UI 压扁且点击坐标错位）。
    const doc = (globalThis as {
      document?: { querySelector(s: string): { clientWidth: number; clientHeight: number } | null };
    }).document;
    const canvas = typeof doc?.querySelector === 'function' ? doc.querySelector('#GameCanvas') : null;
    let w = 0;
    let h = 0;
    if (canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
    } else if (
      typeof hintWidth === 'number' && Number.isFinite(hintWidth) && hintWidth > 0 &&
      typeof hintHeight === 'number' && Number.isFinite(hintHeight) && hintHeight > 0
    ) {
      w = hintWidth;
      h = hintHeight;
    } else {
      const ps = this._app.platform.getScreenSize();
      if (ps.width > 0 && ps.height > 0) {
        w = ps.width;
        h = ps.height;
      } else {
        const dpr = engineDpr();
        const win = screen.windowSize;
        if (win.width > 0 && win.height > 0) {
          w = win.width / dpr;
          h = win.height / dpr;
        }
      }
    }
    if (!(w > 0 && h > 0)) return;
    const cur = this._app.viewport.fit;
    if (Math.abs(w - cur.screenWidth) > 0.5 || Math.abs(h - cur.screenHeight) > 0.5) {
      this._app.resize(w, h);
    }
    this._root?.getComponent(UITransform)?.setContentSize(
      this._app.viewport.designWidth,
      this._app.viewport.designHeight,
    );
  }

  /** ⚠ Called by the engine when the component's node is destroyed. */
  onDestroy(): void {
    // `[WXG-T-451]` 全局 input 是引擎单例，不随节点销毁自动解绑 ⇒ 显式对称 off。
    if (this._inputBound) {
      ccInput.off(Input.EventType.TOUCH_START, this._onTouchStart, this);
      ccInput.off(Input.EventType.TOUCH_MOVE, this._onTouchMove, this);
      ccInput.off(Input.EventType.TOUCH_END, this._onTouchEnd, this);
      ccInput.off(Input.EventType.TOUCH_CANCEL, this._onTouchCancel, this);
      this._inputBound = false;
    }
    if (this._resizeBound) {
      const target = (globalThis as { removeEventListener?: (t: string, l: () => void) => void })
        .removeEventListener;
      target?.call(globalThis, 'resize', this._onWindowResize);
      this._resizeBound = false;
    }
    if (this._canvasResizeBound) {
      view.off('canvas-resize', this._onWindowResize, this);
      this._canvasResizeBound = false;
    }
    if (this._wxResizeBound) {
      const wxApi = (globalThis as { wx?: { offWindowResize?: (cb: typeof this._onWxWindowResize) => void } }).wx;
      wxApi?.offWindowResize?.(this._onWxWindowResize);
      this._wxResizeBound = false;
    }
    // `[WXG-T-1113]` 引擎渲染段探针对称解绑。
    director.off(Director.EVENT_BEFORE_DRAW, this._onEngineBeforeDraw, this);
    director.off(Director.EVENT_AFTER_DRAW, this._onEngineAfterDraw, this);
    this._loop?.stop();
    this._app?.dispose();
    this._app = null;
    this._loop = null;
  }

  private _buildGraph(): void {
    const root = new Node('GameRoot');
    this.node.addChild(root);
    this._root = root; // WXG-T-132：全局变换在 GameRoot 上做节点缩放。
    // ⚠ UITransform content size must match the design resolution for UI-space
    //   hit testing to line up with our design coordinates.
    const transform = root.addComponent(UITransform);
    transform.setContentSize(DESIGN_WIDTH, DESIGN_HEIGHT);

    // [WXG-T-256 / ADR-0030 S5′-3] 层序三叠：底图（`model.background` 全屏 rect）
    // → BlitLayer（珠）→ Graphics（HUD/面板/遮罩）→ Labels。子节点序 = Cocos UI 绘制序，
    // 无需 zIndex；底图旧版无人消费（canvas2d 有、Cocos 无 ⇒ 两端底色不一致，本批修掉）。
    const backNode = new Node('Background');
    root.addChild(backNode);
    this._back = backNode.addComponent(Graphics);

    // `[WXG-T-1465]` 背景位图层：夹在 Background 与 BoardOutline 之间，供 `blit({ back: true })` 落位。
    const backBlitLayer = new Node('BackBlitLayer');
    root.addChild(backBlitLayer);
    this._backBlitLayer = backBlitLayer;

    // `[WXG-T-1115]` Outline 静态层：盘面剪影描边（back polygon）的专属提交体，
    // 位于 Background 之上、BlitLayer 之下（= 旧 back polygon 的观感层序）。
    // 冻结协议见 `CocosRendererOptions.outlineGraphics`：几何不变时只平移本节点。
    const outlineNode = new Node('BoardOutline');
    root.addChild(outlineNode);
    this._outline = outlineNode.addComponent(Graphics);

    const blitLayer = new Node('BlitLayer');
    root.addChild(blitLayer);
    this._blitLayer = blitLayer;

    // `[WXG-T-1122]` 抬起影专用矢量层：先建 ⇒ 宿主的 `BlitTiles` 随后钉到首位、
    // `BlitAtlas` 再追加，层序一次固定为 tile → 影 → 珠；热路径零兄弟重排。
    const tileOverlayNode = new Node('BlitShadow');
    blitLayer.addChild(tileOverlayNode);
    this._tileOverlay = tileOverlayNode.addComponent(Graphics);

    const graphicsNode = new Node('Graphics');
    root.addChild(graphicsNode);
    this._graphics = graphicsNode.addComponent(Graphics);

    // `[WXG-T-271 / ADR-0031]` 静态位图腿专用层：必须在 `Graphics`（卡底/面板）之后、
    // `Labels` 之前，否则 UI 里的全彩缩略图会被自己那层的底色盖住。
    const blitLayerUI = new Node('BlitLayerUI');
    root.addChild(blitLayerUI);
    this._blitLayerUI = blitLayerUI;

    this._menuClip = this.createMenuClip(root);

    const labelRoot = new Node('Labels');
    root.addChild(labelRoot);
    this._labels = this._makeLabels(labelRoot);

    // `[UI-60 P1 / ADR-0033 DEC-3]` 容器树挂在**最后**：Cocos UI 序 = 子节点序，故整棵容器
    // 子树恒在默认五通道之上 ⇒ 弹窗容器（自带 Graphics / BlitLayerUI / Labels 三件套）
    // 能压住底页的文字与位图腿（= WXG-T-325 真机「设置页不在最上面」的根因）。
    // 视图未发容器命令时本节点恒空 ⇒ 旧观感逐字节不变。
    const uiContainers = new Node('UiContainers');
    root.addChild(uiContainers);
    this._uiContainers = uiContainers;
    this._buildScopes();

    // The renderer needs a Viewport. Reuse the App's viewport by constructing
    // the App first, then binding the renderer in `launch()`.
    // ⚠ For simplicity here we create the renderer lazily inside launch().
  }

  /** 一帧一池的标签提交体（主 `Labels` 层与每个容器/段层各一份）。 */
  private _makeLabels(parent: Node): PooledLabelSource {
    return new PooledLabelSource({
      initial: 8,
      create: () => {
        const node = new Node('Label');
        parent.addChild(node);
        const label = node.addComponent(Label);
        label.string = '';
        label.verticalAlign = VerticalTextAlignment.CENTER;
        return wrapLabel(label);
      },
      hide: (label) => label.setVisible(false),
    });
  }

  /**
   * `[UI-60 P1 / ADR-0033 DEC-3/4]` 装容器 × 段层树。默认作用域 = 旧那两个提交体
   * （主 `Graphics` + 主标签池）⇒ 视图不发层级命令时逐字等价于接线前。
   */
  private _buildScopes(): void {
    const root = this._uiContainers;
    const graphics = this._graphics;
    const labels = this._labels;
    if (!root || !graphics || !labels) return;
    this._scopes = new UiScopeTree({
      root,
      defaultScope: { graphics, labels },
      defaultBlitParent: this._blitLayerUI ?? undefined,
      create: (key, parent, siblingIndex) => this._createScope(key, parent as Node, siblingIndex),
      // `[ADR-0037]` 逐容器裁切（WXG-T-967 补实现；缺它 ⇒ enterClip 恒 false，位图腿被全局蒙版劫持）。
      createClip: (key, group, x, y, w, h) => this._createClip(key, group as Node, x, y, w, h),
      // `[ADR-0033 §S1]` 调试层恒在最顶：每次进入都压回末位（否则后来新建的容器会顶掉它）。
      topMost: UI_DEBUG_SCOPE_ID,
      raise: (scope) => {
        const group = (scope.handle as Node).parent;
        if (group?.parent) group.setSiblingIndex(group.parent.children.length - 1);
      },
    });
  }

  /**
   * 建一个作用域。节点结构（层序由 `group` 的子节点序表达，⛔ 不用 zIndex —— DEC-4）：
   *
   * ```
   * UI:<key>            ← 分组节点，兄弟位 = 内核给的 siblingIndex
   * ├── BlitLayerUI     ← 本作用域位图腿（⚠ 在 Graphics 之前：位图做底、矢量做前景）
   * ├── Graphics        ← 本作用域矢量（父节点自身的 Graphics 先于其子节点 ⇒ 恒在段之下）
   * ├── Labels          ← 本作用域标签池（DEC-5：sibling 序按帧内第 n 条 text）
   * └── Segments        ← 段的父（内核把它当不透明 `handle` 再传回来）
   * ```
   * `[WXG-T-1028]` 上述四通道顺序真源 = `UI_SCOPE_CHANNEL_ORDER`（本函数与 `_createClip`
   * 同序，静态门 `cocos-scope-channel-order.test.ts` 钉死，⛔ 不得各写一遍）。
   *
   * ⚠ `Segments` 必须是**独立子节点**：段按 `UI_SEGMENT_ORDER` 用 `setSiblingIndex(0..3)` 落位，
   * 若与上面三条通道同父，`setSiblingIndex(0)` 会把段插到自己默认段的通道**之前** ⇒ 段被
   * 自己的默认段盖住（正是 DEC-4 要避免的那类错序）。
   */
  private _createScope(key: string, parent: Node, siblingIndex: number): UiScopeChannels {
    const group = new Node(`UI:${key}`);
    parent.addChild(group);
    // 恒置顶容器给的是 `UI_SCOPE_TOP_MOST_SIBLING`（超大哨兵）⇒ 必须 clamp 到末位。
    group.setSiblingIndex(Math.min(siblingIndex, parent.children.length - 1));
    // `[WXG-T-1028]` 通道序统一走 `UI_SCOPE_CHANNEL_ORDER`：blit 必须在 Graphics 之前，
    // 否则容器内静态位图（木牌 / 橱窗 / 道具底框）盖掉同容器程序化矢量（右上关闭叉 / 标题 / 星级框）。
    // 曾与 `_createClip` 一错一对（T-1026 起四项缺失），现由静态门钉死两处同序。
    const blitNode = new Node('BlitLayerUI');
    group.addChild(blitNode);
    const penNode = new Node('Graphics');
    group.addChild(penNode);
    const graphics = penNode.addComponent(Graphics);
    const labelRoot = new Node('Labels');
    group.addChild(labelRoot);
    const segments = new Node('Segments');
    group.addChild(segments);
    return { graphics, labels: this._makeLabels(labelRoot), handle: segments, blitParent: blitNode, group };
  }

  /**
   * `[ADR-0037 / WXG-T-967]` 逐容器裁切子树 —— `UiScopeTreeHooks.createClip` 的宿主实现。
   *
   * ```
   * UI:<key>·clip        ← **模板 Graphics 挂本节点**（stencil ENTER + α0 矩形）
   * ├── BlitLayerUI      ← 容器内静态位图腿挂这里 ⇒ 同时受模板裁切、又不被本容器 Graphics 盖
   * ├── Graphics         ← 容器内矢量（裁切段）
   * ├── Labels
   * └── Segments
   * ```
   *
   * ⚠ 模板 Graphics **必须挂裁切根节点自身**，与 `beads-blit-carrier::createShowcaseClip` 同构：
   * 引擎在本节点子树走完后（`postUpdateAssembler`）才 `exitMask`。若把模板放进独立子节点
   * `Mask`，它没有子节点 ⇒ 入栈后立刻出栈，后面的兄弟三通道全在模板之外 —— 真机表现就是
   * 「滚动内容不裁，越出可视窗才消失」（2026-11-17 用户实测）。
   *
   * ⚠ 在此之前**本宿主既没实现该 hook、`_createScope` 也没回 `group`** ⇒ `enterClip` 恒 false ⇒
   * 渲染器回落**全局** `clipHost`（菜单走马灯蒙版）并调 `carrier.pushClip()` ⇒ 容器内静态位图腿被
   * 劫持进走马灯子树，屏上零像素（WXG-T-967 实测：设置弹窗 10 枚 cell 底板 / 图标 / 开关全不可见，
   * 而绘制侧 `menuBitmapReady` 为 true、载体装载 48/51 正常）。
   */
  private _createClip(key: string, group: Node, x: number, y: number, w: number, h: number): UiClipChannels {
    const node = new Node(`UI:${key}`);
    group.addChild(node);
    const mask = node.addComponent(Graphics);
    const blitNode = new Node('BlitLayerUI');
    node.addChild(blitNode);
    const penNode = new Node('Graphics');
    node.addChild(penNode);
    const graphics = penNode.addComponent(Graphics);
    const labelRoot = new Node('Labels');
    node.addChild(labelRoot);
    const segments = new Node('Segments');
    node.addChild(segments);
    let rect = { x, y, w, h };
    const redraw = (): void => {
      mask.clear();
      setStencil(mask, STENCIL_ENTER);
      // α=0：蒙版本身不显色，只提供模板值。
      mask.fillColor = new Color(255, 255, 255, 0);
      mask.rect(rect.x, rect.y, rect.w, rect.h);
      mask.fill();
    };
    redraw();
    return {
      graphics,
      labels: this._makeLabels(labelRoot),
      handle: segments,
      blitParent: blitNode,
      group: node,
      setRect: (nx, ny, nw, nh) => {
        rect = { x: nx, y: ny, w: nw, h: nh };
        redraw();
      },
      // 帧首复位模板：本帧若没走到裁切，上一帧留的 ENTER 级会罩住后续兄弟层。
      reset: () => setStencil(mask, 0),
    };
  }

  /** Called by `launch()` after the App (and its viewport) exist. */
  private _bindRenderer(): void {
    if (!this._app || !this._graphics || !this._labels) return;
    const blitCarrier = this._root
      ? this.createBlitCarrier(
        this._blitLayer ?? this._root,
        this._blitLayerUI ?? this._root,
        this._menuClip?.blitLayer,
        this._hostEnv ?? undefined,
        this._app.services.openData ?? null,
        this._backBlitLayer ?? undefined,
      )
      : null;
    // [WXG-T-1005] 拿 warmupPromise 等它 resolve 再 start loop —— 菜单第一帧不闪 v1 矢量腿。
    if (blitCarrier) {
      const wp = (blitCarrier as { warmupPromise?: Promise<unknown> }).warmupPromise;
      if (wp) this._warmupPromise = wp;
    }
    this._renderer = new CocosRenderModelRenderer(
      this._graphics,
      this._labels,
      // `[WXG-T-1122]` 解析与缓存走可测同源实现；宿主只保留引擎 Color 构造器。
      createColorFactory((r, g, b, a) => new Color(r, g, b, a)),
      this._app.viewport,
      {
        // WXG-T-132 / ADR-0014：整屏缩放宿主 = GameRoot 节点缩放。
        // 内容坐标以 −375/−667 居中 ⇒ 节点原点即屏幕中心；锚点 a 换算到
        // 节点局部系 a' = (ax − DW/2, ay − DH/2)，则
        //   p' = a + (p−a)·s = p·s + a'(1−s) ⇒ scale(s) + position(a'(1−s))。
        // ⚠ Node.setScale/setPosition 形态 3.8 已用（本文件上方），编辑器外未跑真机。
        // 输入不随变换走：缩放窗口 ≤150ms、≤1.5% 偏移 ⇒ ADR-0014 §4 登记。
        transformHost: {
          applyFrameTransform: (scale, anchorX, anchorY) => {
            const r = this._root;
            if (!r) return;
            r.setScale(scale, scale, 1);
            r.setPosition(
              (anchorX - DESIGN_WIDTH / 2) * (1 - scale),
              (anchorY - DESIGN_HEIGHT / 2) * (1 - scale),
              0,
            );
          },
          resetFrameTransform: () => {
            const r = this._root;
            if (!r) return;
            r.setScale(1, 1, 1);
            // 恒 (0,0)：Bootstrap 节点自身位置不参与（见 start() 的 (0,0) 校验）。
            r.setPosition(0, 0, 0);
          },
        },
        blitCarrier: blitCarrier ?? undefined,
        clipHost: this._menuClip?.host,
        // [WXG-T-256] 底图提交体：没注入的宿主（breakout 等）行为零变更。
        backGraphics: this._back ?? undefined,
        // `[WXG-T-1115]` Outline 静态层：盘面剪影描边几何不变时只平移节点（省 GPU 顶点提交）。
        outlineGraphics: this._outline ?? undefined,
        // `[WXG-T-1122]` 抬起影：底 tile 之上、珠 blit 之下（carrier off 时自然不被消费）。
        tileOverlayGraphics: this._tileOverlay ?? undefined,
        // `[UI-60 P1 / ADR-0033 DEC-3]` 容器 × 段层树：视图发 `beginContainer` 才落层，
        // 不发则四 kind 静默忽略 ⇒ 未接线视图（breakout）与旧行为逐字节一致。
        scopeHost: this._scopes ?? undefined,
        // `[WXG-T-1111]` 分段计时表：宿主平台自带 perf.now / Date.now 兜底。
        clock: () => this._app?.platform.now() ?? 0,
      },
    );
    const renderer = this._renderer;
    const app = this._app;
    const drawCostPass: RenderPass = {
      id: 'cocos-draw-cost-probe',
      beforeDraw() {
        // `[WXG-T-1111]` 分段探针只在有人读绘制成本时开；⛔ release 零计时开销。
        renderer.measureBreakdown = app.drawCostWanted;
      },
      afterDraw() {
        if (app.drawCostWanted) app.reportDrawBreakdown(renderer.lastBreakdown);
      },
    };
    app.setRenderer(new RenderPipeline({ target: renderer, passes: [drawCostPass] }));
  }

  /**
   * 输入归一化所需的宿主量（WXG-T-104）。
   *
   * 高度取 `viewport.fit.screenHeight`：它由 `_fitToGameCanvas()` 用
   * `#GameCanvas.clientHeight`（**CSS px**）设置，与 `platform.getScreenSize()`
   * 同口径；微信侧无 `document` 时保持平台屏幕尺寸（同为 CSS px）。
   * DPR 取引擎自己的 `screen.devicePixelRatio`（web 封顶 2、小游戏不封顶），
   * 与 `pal/input` 的输入源同源 —— 不要在适配层复刻封顶规则。
   */
  private _touchSpace(): CocosTouchSpaceWx {
    const canvasHeightCss = this._app ? this._app.viewport.fit.screenHeight : 0;
    const dpr = engineDpr();
    // WXG-T-129 / WXG-T-161：小游戏宿主从平台度量读 `windowHeight`（逻辑 px）参与逆变换；
    // 非小游戏宿主填 canvasHeightCss（占位，web 分支不读它）。
    const useRawScreenY = this._hostEnv?.quirks.touchUsesRawScreenY ?? false;
    // 优先使用引擎 `screen.windowSize.height ÷ dpr` 作为 y 翻转基准，与 Cocos `pal/input`
    // 产出 `getLocation().y = windowSize.height - clientY * dpr` 严格同源（防鸿蒙 Pad / 旋转瞬间
    // `wx.getWindowInfo().windowHeight` 与 `screen.windowSize` 短暂不一致导致竖向点击偏移）。
    const engWinH = screen.windowSize.height > 0 ? screen.windowSize.height / dpr : 0;
    const windowHeight = useRawScreenY
      ? (engWinH > 0 ? engWinH : (this._app ? this._app.platform.getScreenSize().height || canvasHeightCss : canvasHeightCss))
      : canvasHeightCss;
    return { canvasHeightCss, dpr, windowHeight };
  }

  /**
   * WXG-T-129 诊断辅助：触摸 debug overlay（**运行时开关**，默认关闭、零开销）。
   *
   * 打开方式（微信开发者工具「真机调试」的 Console 里执行）：
   *   `GameGlobal.__WXG_TOUCH_DEBUG = true`
   *
   * 画面：命中点画红色十字 + 圆圈（这就是游戏判定你点的位置 —— 若与手指实际
   * 位置不符，偏移向量肉眼可见）；顶部 Label 显示三段数值：
   *   loc = 引擎 getLocation() 原始输出（量纲混合态）
   *   scr = 归一化后屏幕坐标（喂给输入管线的值）
   *   dsn = scr 经 Viewport.screenToDesign 的设计坐标
   * 把屏幕截图/数值发给主理人即可定位 BD-48 的真实变换公式。
   */
  private _drawTouchDebug(e: CocosTouchEvent, q: { id: number; x: number; y: number }): void {
    const g = globalThis as {
      __WXG_TOUCH_DEBUG?: boolean;
      __wxgTouchDebug?: { gfx: Graphics; label: Label } | null;
    };
    if (!g.__WXG_TOUCH_DEBUG || !this._app) return;
    try {
      const canvas = this.node.scene.getChildByName('Canvas');
      if (!canvas) return;
      let dbg = g.__wxgTouchDebug;
      if (!dbg || !dbg.gfx.isValid) {
        const root = new Node('WXGTouchDebug');
        canvas.addChild(root);
        root.setSiblingIndex(root.parent!.children.length - 1);
        const gfx = root.addComponent(Graphics);
        const labelNode = new Node('WXGTouchDebugLabel');
        root.addChild(labelNode);
        const label = labelNode.addComponent(Label);
        label.fontSize = 20;
        label.color = new Color(255, 255, 255, 255);
        labelNode.setPosition(0, 560);
        dbg = { gfx, label };
        g.__wxgTouchDebug = dbg;
      }

      const p = e.getLocation ? e.getLocation() : { x: 0, y: 0 };
      const design = { x: 0, y: 0 };
      this._app.viewport.screenToDesign(design, q.x, q.y);
      // 设计空间（左下原点 750×1334）→ Canvas UI 空间（中心原点，y 向上）
      const uiX = design.x - 375;
      const uiY = design.y - 667;

      dbg.gfx.clear();
      dbg.gfx.lineWidth = 4;
      dbg.gfx.strokeColor = new Color(255, 64, 64, 255);
      dbg.gfx.moveTo(uiX - 24, uiY);
      dbg.gfx.lineTo(uiX + 24, uiY);
      dbg.gfx.moveTo(uiX, uiY - 24);
      dbg.gfx.lineTo(uiX, uiY + 24);
      dbg.gfx.circle(uiX, uiY, 26);
      dbg.gfx.stroke();
      dbg.label.string =
        `loc ${p.x | 0},${p.y | 0} · scr ${q.x | 0},${q.y | 0} · dsn ${design.x | 0},${design.y | 0}`;
    } catch {
      // 调试辅助自身不得影响输入管线
    }
  }

  private _bindInput(): void {
    if (!this._app) return;
    // No mapPoint: the normalisation lives in `normalizeCocosTouch()` (a pure,
    // Node-testable function) so that the coordinate contract can be *tested*
    // instead of asserted in a comment.
    //
    // getLocation() is **canvas-relative · device px · BOTTOM-LEFT origin**
    // (measured 2026-09-15, Cocos 3.8.8 web-mobile), while `RawPointerInput`
    // wants **screen CSS px · top-left origin** ⇒ `readTouch()` must both
    // flip y and divide by dpr. The previous comment claimed the opposite
    // ("getLocation() already delivers top-left CSS px") — that was wrong and
    // is the root cause of defect C1; see ADR-0011 §1.1 (corrected).
    this._bridge = new CocosInputBridge(this._app.input, {
      now: () => Date.now(),
    });
    // `[WXG-T-451]` **监听引擎全局 `input`，不再挂任何节点。**
    //
    // 节点监听（`node.on('touch-start')`）依赖引擎 hitTest：触摸必须落在监听节点的
    // UITransform 包围盒内才派发。场景里 `Canvas` 节点的编辑器尺寸是 750×1334（Main.scene
    // 实测），而框架契约的屏幕空间 = **全屏**：微信真机（iPhone 13 Pro Max 430×932，
    // SHOW_ALL letterbox）可见设计高达 1626，Canvas 矩形若未随可见尺寸展开，上下各
    // (1626−1334)×scale ≈ **84 css px 是触摸死区** —— 主菜单底行按钮（CTA/好友榜）的下半
    // 恰好整段落进死区，`touch-start` 根本不派发（2026-10-27 真机实锤：按钮中部起无
    // `__WXG_TOUCH_DEBUG` 红十字，临界线 ≈ 屏底 84px，与该算式吻合）。
    //
    // 全局 `input`（`pal/input` 直通，**不做节点 hitTest**）恒派发 ⇒ letterbox 内的点也到
    // 框架，由 `Viewport.screenToDesign` 给出界外设计坐标 ⇒ `inBox` 全不命中，零副作用。
    // ⚠ `Input.EventType.TOUCH_*` 的字符串值即 'touch-start' 等 dash 形式（3.8.8）。
    ccInput.on(Input.EventType.TOUCH_START, this._onTouchStart, this);
    ccInput.on(Input.EventType.TOUCH_MOVE, this._onTouchMove, this);
    ccInput.on(Input.EventType.TOUCH_END, this._onTouchEnd, this);
    ccInput.on(Input.EventType.TOUCH_CANCEL, this._onTouchCancel, this);
    this._inputBound = true;
  }

  private _onTouchStart(e: EventTouch): void {
    if (!this._app || !this._bridge) return;
    const q = readTouch(e, this._touchSpace(), this._hostEnv);
    this._bridge.onTouchStart(q);
    this._drawTouchDebug(e, q);
  }

  private _onTouchMove(e: EventTouch): void {
    if (!this._bridge) return;
    this._bridge.onTouchMove(readTouch(e, this._touchSpace(), this._hostEnv));
  }

  private _onTouchEnd(e: EventTouch): void {
    if (!this._bridge) return;
    this._bridge.onTouchEnd(readTouch(e, this._touchSpace(), this._hostEnv));
  }

  private _onTouchCancel(e: EventTouch): void {
    if (!this._bridge) return;
    this._bridge.onTouchCancel(readTouch(e, this._touchSpace(), this._hostEnv));
  }
}

/** ⚠ Minimal structural view of `cc.EventTouch`; verify accessor names. */
interface CocosTouchEvent {
  getID?(): number;
  getLocation?(): { x: number; y: number };
  getDelta?(): { x: number; y: number };
}

let _dprWarned = false;

/**
 * 引擎生效的 DPR（`pal/input` 的输入源用的就是 `screenAdapter.devicePixelRatio`：
 * web = `min(window.devicePixelRatio, 2)`、小游戏 = `getWindowInfo().pixelRatio`）。
 *
 * 必须与输入源**同源**：用平台层那个未封顶的 `devicePixelRatio` 会在 dpr=3 的
 * 机器上留下 1.5 倍缩放误差。取不到有效值时退化为 1（只翻 y，不缩放）并 **warn
 * 一次** —— 静默错缩放比 warn 更难查。
 */
function engineDpr(): number {
  const dpr = screen.devicePixelRatio;
  if (Number.isFinite(dpr) && dpr > 0) return dpr;
  if (!_dprWarned) {
    _dprWarned = true;
    console.warn(
      `[Bootstrap] screen.devicePixelRatio = ${String(dpr)} 不可用于输入归一化，` +
      '本次按 1 处理 —— 高 DPR 设备上点击会整体放大（WXG-T-104）。',
    );
  }
  return 1;
}

/**
 * Normalise a Cocos touch event into the framework's raw pointer shape.
 *
 * `getLocation()` is **canvas-relative · device px · bottom-left origin**
 * (measured 2026-09-15 on a real web-mobile build; the old claim that it was
 * top-left CSS px is false and is defect C1, WXG-T-104). `RawPointerInput`
 * wants **screen CSS px · top-left origin**, so the value is normalised by
 * {@link normalizeCocosTouch} (÷ dpr, then flip y). `Viewport.screenToDesign`
 * still owns screen→design and its own y flip — flipping here is required, not
 * a double flip.
 *
 * Do NOT use `getUILocation()`: it is the engine's FIXED_HEIGHT UI space
 * (bottom-left, design units, dpr-independent) which does **not** subtract the
 * letterbox offset, so it is not the framework's design space either.
 */
function readTouch(
  e: CocosTouchEvent,
  space: CocosTouchSpaceWx,
  hostEnv: EngineHostEnv | null = null,
): { id: number; x: number; y: number } {
  const id = e.getID ? e.getID() : 0;
  const p = e.getLocation ? e.getLocation() : { x: 0, y: 0 };
  // WXG-T-129 / WXG-T-161：小游戏宿主按 quirks.touchUsesRawScreenY 路由逆变换，
  // 不再硬编码检测全局 wx。
  const useRawScreenY = hostEnv?.quirks.touchUsesRawScreenY ?? false;
  const q = useRawScreenY ? normalizeCocosTouchWx(p, space) : normalizeCocosTouch(p, space);
  return { id, x: q.x, y: q.y };
}

/**
 * 伪粗描边宽（`[WXG-T-1222 后续]` · 真机 `[R]` 回馈后收紧）。
 *
 * 旧值 `max(1, round(size×0.03))`：居中描边 ⇒ 字轮廓两侧各外扩 w/2，视觉笔画 +w，
 * 比 CSS `bold` 重（64px 标题吃 2px）；小字又受下限驱动恒 +1px（28px 正文 = 笔画 +33%）
 * ⇒ 真机满屏「莫名加粗」。文字阴影已由 `cc.Label` 原生 `enableShadow` / `shadowBlur`
 * 接管（`WXG-T-1419`），不再存在硬影并笔发糊。
 * 现：`< 50px` 不伪粗（宽 0 ⇒ `enableOutline` 关），仅牌面大标题（`detailTitle` 64 / `banner` 62 /
 * `clearReward` 56）吃 1px。理由：本仓绝大多数 UI 档（`timer` 44 / `pauseResume` 48 / `hud`
 * 30 / `panelButton` 30）在稿上是 Bold，但真机自 `parseFontSize` 时代以来**从未真的粗过**
 * ⇒ 玩家建立的观感基线 = 常规字重；一次性放开门限会满屏变重（真机首看反馈）。
 * ⚠ 可调旋钮只在这一行：想多保留层次⇒ `size < 40`；想完全回到旧观感⇒ 直接 `return 0`。
 */
function outlineWidthFor(size: number): number {
  return size < 50 ? 0 : 1;
}

/** Wrap a `cc.Label` in the structural `CocosLabelLike` interface. */
function wrapLabel(label: Label) {
  // `[WXG-T-1222 后续]` `cc.Label` 无 `isBold` ⇒ 同色细描边伪粗（唯一真机可用路径）。
  // 请求态 ≠ 生效态：伪粗有字号门槛（`outlineWidthFor`），池标签跨门槛复用时
  // 开关要跟着字号走 ⇒ 单一 `apply()` 出口，⛔ 分散在两个 setter 里各算一半。
  // 脏门保留：同值不写 `enableOutline`/`outlineWidth`（写一次即重建网格，WXG-T-1125 同精神）。
  let requested = false;
  let lastBucket = -1;
  let lastScale = -1;
  let lastLogicalSize = -1;
  let lastShadowKey = '';
  const apply = (): void => {
    const w = outlineWidthFor(lastLogicalSize);
    const on = requested && w > 0;
    if (label.enableOutline !== on) label.enableOutline = on;
    if (on && label.outlineWidth !== w) label.outlineWidth = w;
  };
  return {
    setText: (text: string) => {
      label.string = text;
    },
    setPosition: (x: number, y: number) => {
      label.node.setPosition(x, y);
    },
    setFontSize: (size: number) => {
      const { bucketSize, nodeScale } = resolveLabelFontBucket(size);
      lastLogicalSize = size;
      if (bucketSize !== lastBucket) {
        label.fontSize = bucketSize;
        label.lineHeight = Math.ceil(bucketSize * 1.25);
        lastBucket = bucketSize;
      }
      if (Math.abs(nodeScale - lastScale) > 1e-4) {
        label.node.setScale(nodeScale, nodeScale, 1);
        lastScale = nodeScale;
        // 阴影偏移/模糊在字桶纹理空间里按 `1/nodeScale` 存 ⇒ 缩放档变了必须重写。
        lastShadowKey = '';
      }
      // 描边随字号重算（同一标签可被不同字号/缩放档复用；降到门槛下 ⇒ 连开关一起关）。
      apply();
    },
    setBold: (bold: boolean) => {
      if (requested === bold) return;
      requested = bold;
      apply();
    },
    setColor: (c: { r: number; g: number; b: number; a: number }) => {
      // ⚠ `Label.color` exists; may need `label.color = new Color(...)`.
      const color = new Color(c.r, c.g, c.b, c.a);
      label.color = color;
      // 描边色 ≡ 字色 ⇒ 读作加粗而非勾边（`setBold` 可能早于本行，故无条件同步）。
      label.outlineColor = color;
    },
    /**
     * `[WXG-T-1419]` Cocos 3.8.8 `cc.Label` 原生 TTF 阴影（底层 Canvas `shadowBlur`），
     * 与 canvas2d 渲染器同口径。字桶 8px 分桶使 `label.node.scale = nodeScale`，
     * 故纹理空间的 `shadowOffset` / `shadowBlur` 需除以 `nodeScale` 才能还原设计值；
     * `shadowOffsetY` 的符号与引擎一致（`text-processing.ts::_setupShadow` 内部取负）。
     * 脏门跳过同值写入（`enableShadow` 变更会 `_markForUpdateRenderData()` 重建网格）。
     */
    setShadow: (s: CocosTextShadow | null) => {
      if (!s) {
        if (label.enableShadow) label.enableShadow = false;
        lastShadowKey = '';
        return;
      }
      const scale = lastScale > 0 ? lastScale : 1;
      const key = [
        s.color.r, s.color.g, s.color.b, s.color.a,
        s.offsetX.toFixed(2), s.offsetY.toFixed(2), s.blur.toFixed(2), scale.toFixed(4),
      ].join('|');
      if (key === lastShadowKey) return;
      lastShadowKey = key;
      label.enableShadow = true;
      label.shadowColor = new Color(s.color.r, s.color.g, s.color.b, s.color.a);
      label.shadowOffset.set(s.offsetX / scale, s.offsetY / scale);
      label.shadowBlur = Math.max(0, s.blur / scale);
    },
    setAlign: (align: 'left' | 'center' | 'right') => {
      // [G3 · WXG-T-077 编辑器半落码] 接入 cc.Label 真实对齐枚举
      // （HorizontalTextAlignment，T-050 已纠正枚举真名）。未知值回退 CENTER。
      const mapped =
        HorizontalTextAlignment[align.toUpperCase()] ?? HorizontalTextAlignment.CENTER;
      label.horizontalAlign = mapped;
    },
    setVisible: (visible: boolean) => {
      label.node.active = visible;
    },
    // `[ADR-0033 DEC-5]` 帧内第 n 条 text ⇒ 第 n 个兄弟位：投影副本与其正文的叠序由渲染器
    // 逐帧给定，⛔ 不再依赖池节点创建史。缺这一行 ⇒ 复用后深棕影子可能压到后面的白字上
    // （2026-11-17 真机实测「设置页阴影偶尔盖住白字」）。
    setSiblingIndex: (index: number) => {
      if (label.node.getSiblingIndex?.() === index) return;
      label.node.setSiblingIndex(index);
    },
    measureWidth: (text: string, fontSize: number) => {
      // [G3 · WXG-T-077 编辑器半落码] 调用序保证 renderer 已先 setFontSize/setText
      // （cocos-renderer.ts :165-166），此处回读 UITransform.width 即真实文本宽
      // （T-050 判例：以引擎实测为准）。返回 0/负值时 _measureTextWidth 会自动
      // 退回 FALLBACK_CHAR_WIDTH_RATIO 估算，故 UITransform 缺失无需额外防御。
      void text;
      void fontSize;
      label.updateRenderData(true);
      const ut = label.node.getComponent(UITransform);
      return (ut ? ut.width : 0) * (lastScale > 0 ? lastScale : 1);
    },
  };
}

// BD-50（WXG-T-156）：旧 `parseHex(#rrggbb-only)` 已删 —— 解析统一收口到
// cocos-renderer.ts 的 parseColorLiteral（带单测，宿主/测试 mock 同源）。
