/**
 * App — the composition root: wires platform, services, loop and game together.
 *
 * LAYER NOTE: this file lives in `src/compose`, not `src/core`, precisely
 * because it is the ONE place allowed to know about the platform layer. `core`
 * must stay importable with zero host dependencies (see ADR-0002), so the thing
 * that picks a concrete platform has to sit above it.
 *
 * Typical hosting code:
 * ```ts
 * const app = new App({ game: new BreakoutGame(), designWidth: 750, designHeight: 1334 });
 * app.onRender = (model) => renderer.draw(model);
 * app.start();
 * ```
 */

import { EventBus, type EventMap } from '../core/events/event-bus.js';
import { InputManager } from '../core/input/input-manager.js';
import { AudioScheduler } from '../core/audio/audio.js';
import { createRng, type Rng } from '../core/math/rng.js';
import { Viewport } from '../core/render/viewport.js';
import { RenderModelBuilder, type RenderModel } from '../core/render/render-model.js';
import type { Renderer } from '../contracts/render.js';
import { FixedStepLoop } from '../core/loop/game-loop.js';
import type { AssetProvider, Game, GameServices } from '../core/game/game.js';
import type { DrawCostBreakdown } from '../core/performance/performance.js';
import { DrawCostTracker } from '../core/performance/draw-cost-tracker.js';
import {
  DiagnosticsHub,
  PlatformAnalyticsSink,
  PluginHost,
  type AppPlugin,
  type AppPluginContext,
  type DiagnosticsHubOptions,
} from '../core/diagnostics/index.js';
import {
  NullAdService,
  NullAnalyticsPort,
  NullCloudPort,
  NullHostLifecyclePort,
  NullSocialPort,
  resolveBuildEnv,
  type BuildEnv,
  type PlatformChannel,
  type PlatformConfig,
} from '../core/ports/index.js';
import { detectPlatform, type Platform } from '../platform/index.js';

export interface AppOptions {
  readonly game: Game;
  /** Defaults to auto-detected platform (WeChat → Web → Node). */
  readonly platform?: Platform;
  readonly designWidth?: number;
  readonly designHeight?: number;
  /**
   * `[WXG-T-280]` 宽恒定版式：设计高随屏幅动态重算（见 `Viewport`）。
   * 开启后每帧 `builder` 与设计高同步；缺省 `false` = 旧行为逐字节不变。
   */
  readonly dynamicHeight?: boolean;
  readonly fixedDt?: number;
  readonly maxSubSteps?: number;
  /** Seed for the framework RNG. Use a fixed seed in tests/replays. */
  readonly seed?: string | number;
  /** Injected assets (textures/atlases) resolved by the render adapter. */
  readonly assets?: AssetProvider;
  /** Optional host configuration forwarded to `detectPlatform` when `platform` is omitted. */
  readonly platformConfig?: PlatformConfig;
  /** Optional build environment override (`dev` / `staging` / `release`). */
  readonly buildEnv?: Partial<BuildEnv>;
  /** Pluggable non-invasive diagnostics/engineering plugins. */
  readonly plugins?: readonly AppPlugin[];
  /** Diagnostics hub configuration (log buffer, breadcrumbs, telemetry pipeline). */
  readonly diagnostics?: DiagnosticsHubOptions;
  /** Optional first-class renderer (or RenderPipeline) bound to App lifecycle. */
  readonly renderer?: Renderer;
}

export class App {
  readonly game: Game;
  readonly platform: Platform;
  readonly viewport: Viewport;
  readonly loop: FixedStepLoop;
  readonly services: GameServices;
  readonly events: EventBus<EventMap>;
  readonly input: InputManager;
  readonly diagnostics: DiagnosticsHub;
  private readonly _plugins: PluginHost;
  private _pluginCtx: AppPluginContext | null = null;

  /**
   * Draw callback supplied by the host adapter. Receives the frame's render
   * model plus the interpolation alpha. The model is REUSED between frames —
   * the adapter must not retain it.
   *
   * ⚠️ `[WXG-T-248]` **Not called on clean frames**: when the frame's content
   * hash equals the previous drawn frame's, the redraw is skipped entirely (see
   * {@link dirtyGate}). A host must therefore never use `onRender` as a per-frame
   * tick hook, and must not depend on `alpha` changing every frame.
   */
  onRender: ((model: RenderModel, alpha: number) => void) | null = null;

  /**
   * `[WXG-T-248 / ADR-0030 §5.0.2]` 脏帧门控: skip the redraw when a frame draws
   * exactly what is already on screen. Measured motivation — the beads vector arm
   * burned 3.0–3.9 ms CPU per frame replaying identical geometry in 146/150 idle
   * frames.
   *
   * Kept as a runtime kill switch on purpose: a stale-screen defect on a device
   * must be diagnosable without rebuilding, and the carrier bench A/Bs both
   * states with the same instrument. `false` restores the pre-248 behaviour
   * (draw every frame).
   */
  dirtyGate = true;

  /**
   * `[WXG-T-1075]` **运动节奏取样钩子**（诊断「帧耗时稳定但拖动一顿一顿」）。
   *
   * 每渲染帧回调一次，交出三样东西：帧间隔 `dtMs`、本帧跑掉的固定步数 `steps`
   * （0 = 仿真没推进）、以及本帧是否真下发了重绘 `drew`（脏帧门会跳过干净帧）。
   * 语义与判定表在 `core/performance/performance.ts` 的 `MotionRecorder` 那一侧；
   * 本处只负责**把时间轴交出去**，不在热路径分配任何东西。默认 `null` ⇒ 不接线零成本。
   */
  motionProbe: ((dtMs: number, steps: number, drew: boolean) => void) | null = null;

  /** 本 tick 是否真画了一帧（`_render` 里置位，`tick` 读出后交给 `motionProbe`）。 */
  private _drewThisTick = false;

  private readonly _builder: RenderModelBuilder;
  private _frameHandle: { cancel(): void } | null = null;
  private _running = false;
  /**
   * Driver ownership, sticky for the App's lifetime (WXG-T-122 / BD-40).
   * Set once by {@link startHostDriven}; after that plain {@link start} is
   * refused — silently flipping the driver is exactly how the Cocos host ran
   * at ~2× wall-clock speed for its whole life.
   */
  private _hostDriven = false;
  private _lastFrameMs = 0;
  /**
   * Last frame handed to {@link onRender}, as a content hash. `NaN` = "nothing
   * known on screen", which never compares equal ⇒ forces a redraw. That is the
   * state after a start, a resize, or a foreground return (WeChat may have
   * discarded the surface while we were hidden).
   */
  private _lastSig = Number.NaN;
  private _unsubs: (() => void)[] = [];
  private readonly _costTracker = new DrawCostTracker();
  private _renderer: Renderer | null = null;

  constructor(options: AppOptions) {
    this.game = options.game;
    this._renderer = options.renderer ?? null;
    this.platform = options.platform ?? detectPlatform(options.platformConfig);
    this.viewport = new Viewport(options.designWidth ?? 750, options.designHeight ?? 1334, options.dynamicHeight === true);
    this._builder = new RenderModelBuilder(this.viewport.designWidth, this.viewport.designHeight, {
      // `[WXG-T-1258]` blit 命令槽池复用（对局页 90%+ 命令为 blit ⇒ 最大分配头）：
      // 热路径零 BlitCommand 分配；视图统一走 endLive() 单帧同步消费出口。
      reuseCommands: true,
    });

    this.events = new EventBus<EventMap>();
    this.input = new InputManager();
    const rng: Rng = createRng(options.seed ?? Date.now());
    const env = resolveBuildEnv(options.buildEnv ?? options.platformConfig?.buildEnv ?? this.platform.buildEnv);
    const storage = this.platform.createStorage();
    const audio = new AudioScheduler(
      this.platform.createAudioBackend(
        options.game.audioVoices ? { voices: options.game.audioVoices } : undefined,
      ),
    );
    const analytics = this.platform.createAnalyticsPort?.() ?? new NullAnalyticsPort();
    const ads =
      this.platform.createAdService?.({
        analytics,
      }) ?? new NullAdService();
    const cloud = this.platform.createCloudPort?.() ?? new NullCloudPort();
    const social = this.platform.createSocialPort?.() ?? new NullSocialPort();
    const lifecycle = this.platform.createLifecyclePort?.() ?? new NullHostLifecyclePort();

    const channel: PlatformChannel =
      this.platform.info.channel ?? (this.platform.info.isMiniGame ? 'wechat' : 'web');
    this.diagnostics = new DiagnosticsHub(channel, env, {
      ...options.diagnostics,
      storage,
      rng,
      clock: () => this.platform.wallClock(),
    });
    if (!(analytics instanceof NullAnalyticsPort)) {
      this.diagnostics.addSink(new PlatformAnalyticsSink(analytics));
    }
    this._plugins = new PluginHost(options.plugins ?? [], (pluginId, hook, error) => {
      this.diagnostics.logger.warn('plugin-host', `Plugin ${pluginId}.${hook} failed`, {
        message: error instanceof Error ? error.message : String(error),
      });
    });

    this.services = {
      events: this.events,
      input: this.input,
      audio,
      storage,
      rng,
      clock: () => this.platform.wallClock(),
      viewport: this.viewport,
      assets: options.assets ?? this.platform.createAssetProvider(),
      platform: this.platform.info,
      env,
      capabilities: {
        ads,
        analytics,
        cloud,
        social,
        lifecycle,
      },
      rewardedAd: this.platform.createRewardedAdProvider(),
      // WXG-T-470：激励入口可用态透传（PlatformInfo 未声明语义的平台 ⇒ undefined ⇒ 消费端 ?? true）。
      rewardedAdAvailable: this.platform.info.rewardedAdConfigured,
      openData: social.openData ?? this.platform.createOpenDataProvider?.(),
      haptic: this.platform.haptic?.bind(this.platform),
      share: this.platform.share?.bind(this.platform),
      onUpdateReady: this.platform.onUpdateReady?.bind(this.platform),
      applyUpdate: this.platform.applyUpdate?.bind(this.platform),
      onMemoryWarning: this.platform.onMemoryWarning?.bind(this.platform),
      httpGet: this.platform.httpGet?.bind(this.platform),
      setPreferredFps: this.platform.setPreferredFps?.bind(this.platform),
      getPerformance: this.platform.getPerformance?.bind(this.platform),
      // `[WXG-T-1110]` 绘制成本投影：返回**同一个**对象（只读视图），首读即打开逐帧统计。
      readDrawCost: () => this._costTracker.read(),
    };

    this.loop = new FixedStepLoop(
      {
        fixedUpdate: (dt) => this._fixedUpdate(dt),
        render: (alpha) => this._render(alpha),
      },
      {
        ...(options.fixedDt !== undefined ? { fixedDt: options.fixedDt } : {}),
        ...(options.maxSubSteps !== undefined ? { maxSubSteps: options.maxSubSteps } : {}),
      },
    );
  }

  get running(): boolean {
    return this._running;
  }

  /** True when the host owns the frame loop (see {@link startHostDriven}). */
  get hostDriven(): boolean {
    return this._hostDriven;
  }

  /** Active renderer (or `RenderPipeline`) bound to this App, if any. */
  get renderer(): Renderer | null {
    return this._renderer;
  }

  /**
   * Bind or replace the active {@link Renderer} (for example a `RenderPipeline`).
   * Invalidates the dirty-frame signature so the next frame always draws.
   */
  setRenderer(renderer: Renderer | null): void {
    this._renderer = renderer;
    this._lastSig = Number.NaN;
  }

  /**
   * `[WXG-T-1111]` 宿主渲染器是否该打开分段计时（= 有人读过 `readDrawCost`）。
   * `bindings.ts` 据此决定要不要每次 `draw` 逐命令卡表 —— release 路径零开销。
   */
  get drawCostWanted(): boolean {
    return this._costTracker.wanted;
  }

  /**
   * `[WXG-T-1111]` 宿主渲染器在 `draw` 末尾回投本帧分段成本（⛔ 不分配，逐字段覆写）。
   * 未接线的宿主不调 ⇒ 细分行恒 0，覆层自动隐藏。
   */
  reportDrawBreakdown(b: DrawCostBreakdown): void {
    this._costTracker.reportBreakdown(b);
  }

  /**
   * `[WXG-T-1113]` loop-bridge 在 `app.tick` 全程卡表后回投（EMA α = 0.1，首样本直写）。
   * 调用方（loop-bridge）已按 `drawCostWanted` 门控；未接线的宿主不调 ⇒ 恒 0。
   */
  reportTickCost(ms: number): void {
    this._costTracker.reportTickCost(ms);
  }

  /**
   * `[WXG-T-1113]` bindings 在 `EVENT_BEFORE_DRAW` → `EVENT_AFTER_DRAW` 卡表后回投
   * （EMA 同口径）。覆盖引擎渲染段（batcher / mesh 上传 / present），与 `tickMs` 不重叠。
   */
  reportEngineDrawMs(ms: number): void {
    this._costTracker.reportEngineDrawMs(ms);
  }

  /**
   * `[WXG-T-1114]` bindings 在 `EVENT_AFTER_DRAW` 处理末尾登记引擎渲染的终点墙钟
   * （绝对时间戳，同源 `platform.now`）。下一帧 tick 起点据此算空档。
   */
  noteEngineDrawEnd(nowMs: number): void {
    this._costTracker.noteEngineDrawEnd(nowMs);
  }

  /**
   * `[WXG-T-1114]` loop-bridge 在 tick 起点调用：空档 = 本次 tick 起点 − 上帧
   * AFTER_DRAW 终点（EMA α = 0.1）。尚无终点基线 / 时钟倒退时跳过本帧采样。
   */
  sampleIdleAt(nowMs: number): void {
    this._costTracker.sampleIdleAt(nowMs);
  }

  /** Initialise the game and begin the frame loop. */
  start(): void {
    if (this._running) return;
    if (this._hostDriven) {
      // Driver ownership is sticky: this App was started via startHostDriven()
      // and the host (e.g. Cocos Component.schedule) owns the tick. Restarting
      // self-drive on top of a live host driver is the BD-40 double-drive
      // shape — fail loudly instead of silently running at ~2× speed.
      throw new Error(
        'App: this instance is host-driven (started via startHostDriven()); ' +
        'call startHostDriven() again after stop() instead of start(). ' +
        '(WXG-T-122 / BD-40: silent driver flip = double-drive = ~2× sim speed)',
      );
    }
    this._init();
    this._schedule();
  }

  /**
   * Initialise the game WITHOUT owning the frame loop. The host drives frames
   * by calling {@link tick} itself (e.g. a Cocos `Component.update` /
   * `Component.schedule`, see `adapters/cocos/loop-bridge.ts`).
   *
   * Performs the exact same initialisation as {@link start} — viewport re-fit
   * from `platform.getScreenSize()` (ADR-0011), `game.init`, `onHide`/`onShow`
   * hookup — and then does NOT call `_schedule()`. The host is the ONLY driver.
   *
   * Mutual exclusion (WXG-T-122 / BD-40): calling this on an App that is
   * already self-driving throws instead of silently double-driving; likewise
   * `_schedule()` refuses to run once host-driven. Driver ownership is sticky
   * for the App's lifetime — after `stop()`, restart with `startHostDriven()`.
   */
  startHostDriven(): void {
    if (this._running) {
      if (this._hostDriven) return; // idempotent
      // The self-drive frame loop is live (a pending requestFrame callback).
      // Registering a host scheduler on top is precisely the BD-40 defect —
      // hard-fail so the second driver can never attach quietly.
      throw new Error(
        'App.startHostDriven(): App is already self-driving via start(). ' +
        'Two live drivers advance the fixed loop twice per frame (~2× speed). ' +
        'Use either start() OR startHostDriven(), never both. (WXG-T-122 / BD-40)',
      );
    }
    this._hostDriven = true;
    this._init();
  }

  /** Shared initialisation for both start paths (no driving decisions here). */
  private _init(): void {
    const screen = this.platform.getScreenSize();
    this.viewport.resize(screen.width, screen.height);
    // `[WXG-T-322]` 动态高档：首帧的 builder 设计高必须与 viewport 同源。
    // 只 resize viewport 时 builder 仍停在构造基准 1334 ⇒ 读 `builder.height` 的
    // 全屏图元（暂停 / 结算遮罩）在高屏机顶部漏出未遮盖的一条。
    this._builder.resize(this.viewport.designWidth, this.viewport.designHeight);

    this.diagnostics.pipeline.restorePending();
    const hostView = {
      platformInfo: this.platform.info,
      env: this.services.env!,
      getPerformance: () => this.services.getPerformance?.(),
      readDrawCost: () => this._costTracker.read(),
      setMotionProbe: (fn: ((dtMs: number, steps: number, drew: boolean) => void) | null): void => {
        this.motionProbe = fn;
      },
    };
    this._pluginCtx = {
      app: hostView,
      services: this.services,
      diagnostics: this.diagnostics,
      httpPost: this.platform.httpPost?.bind(this.platform),
    };

    this.game.init(this.services);
    this._plugins.initAll(this._pluginCtx);

    this._unsubs.push(
      this.platform.onHide(() => {
        this.game.onPause?.();
        this._plugins.pause();
        void this.diagnostics.flush();
      }),
    );
    this._unsubs.push(
      this.platform.onShow(() => {
        this.loop.reset();
        this._lastSig = Number.NaN;
        this.game.onResume?.();
        this._plugins.resume();
      }),
    );

    this._running = true;
    this._lastFrameMs = this.platform.now();
    this._lastSig = Number.NaN;
  }

  /** Stop the frame loop. Safe to call repeatedly. */
  stop(): void {
    this._running = false;
    this._frameHandle?.cancel();
    this._frameHandle = null;
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
  }

  /** Tear down the game as well (scene teardown / hot reload). */
  dispose(): void {
    this.stop();
    this._renderer?.dispose?.();
    this._plugins.disposeAll();
    this.diagnostics.dispose();
    this.services.capabilities?.ads.destroy();
    this.services.rewardedAd.destroy();
    this.services.openData?.destroy();
    this.game.dispose?.();
    this.events.removeAll();
  }

  /**
   * Drive one frame manually. Used by tests and by hosts whose engine owns the
   * tick (e.g. a Cocos `Component.update`) — the latter must start the App via
   * {@link startHostDriven} so `start()` does not ALSO self-drive (WXG-T-122 /
   * BD-40). In self-drive mode a manual `tick` stays permitted (tests and the
   * browser harness drive extra frames on purpose); the mutual-exclusion guards
   * live at the start paths, not here.
   * @param frameDtSeconds wall-clock seconds since the previous frame.
   * @returns number of fixed simulation steps executed.
   */
  tick(frameDtSeconds: number): number {
    this._drewThisTick = false;
    this._plugins.beforeTick(frameDtSeconds);
    const steps = this.loop.advance(frameDtSeconds);
    // 取样钩子在 advance 之后读：`_render` 已由循环调完，`drew` 才是本帧的真值。
    this.motionProbe?.(frameDtSeconds * 1000, steps, this._drewThisTick);
    this._plugins.afterTick(frameDtSeconds, steps, this._drewThisTick);
    this.diagnostics.tick(frameDtSeconds);
    this.services.audio.flush(frameDtSeconds);
    // WXG-T-414: push loop counters into platform for perf snapshots.
    (this.platform as { _feedLoopStats?: (t: number, ts: number, c: number) => void })
      ._feedLoopStats?.(this.loop.ticks, this.loop.time, this.loop.clampedFrames);
    return steps;
  }

  /** Re-fit the viewport after a screen-size change (WeChat `onResize`). */
  resize(width: number, height: number): void {
    this.viewport.resize(width, height);
    // 动态高档：builder 的设计高必须跟上（`end()` 写进 model 的高供游戏侧读）。
    this._builder.resize(this.viewport.designWidth, this.viewport.designHeight);
    this._renderer?.resize?.(width, height);
    // The design rect is unchanged, so the content hash is unchanged too — but
    // the host has just re-sized its surface and whatever was on it is gone.
    this._lastSig = Number.NaN;
  }

  private _schedule(): void {
    if (!this._running) return;
    if (this._hostDriven) {
      // Defensive guard: every current caller path is already gated, but if a
      // future code path ever tries to self-drive a host-driven App this must
      // fail loudly — a silent second driver is the BD-40 defect itself.
      throw new Error(
        'App._schedule(): refused — this App is host-driven; the host owns the tick. ' +
        '(WXG-T-122 / BD-40)',
      );
    }
    this._frameHandle = this.platform.requestFrame((dtMs) => {
      if (!this._running) return;
      const now = this.platform.now();
      // Prefer the measured delta; fall back to the platform-reported one.
      const dtSeconds = Math.max(0, (now - this._lastFrameMs) / 1000) || dtMs / 1000;
      this._lastFrameMs = now;
      this.tick(dtSeconds);
      this._schedule();
    });
  }

  private _fixedUpdate(dt: number): void {
    this.input.beginFrame();
    this.game.update(dt);
    // `endFrame` is per-SUBSTEP, not per-tick: one fixed step == one input frame.
    // `loop.advance()` may run N substeps in a single tick (dropped frame /
    // frameDt > fixedDt), and each substep's `game.update` must observe the
    // one-shot flags exactly once. Clearing here (rather than once per tick in
    // `tick()`) guarantees a single physical tap delivers a single justDown /
    // justUp — input-control §8-3 (one touch → one command) and §8-10 (per-frame
    // command cap). It also preserves the 2026-09-13 property that an event
    // arriving BETWEEN frames (event-driven Cocos host) stays visible: the flags
    // survive `beginFrame` and are cleared only after gameplay has read them; a
    // zero-substep tick no longer drops the flag.
    this.input.endFrame(dt);
  }

  private _render(alpha: number): void {
    this._builder.begin();
    this.game.buildRenderModel(this._builder);
    if (this.dirtyGate) {
      // `[WXG-T-1258]` 门控前移：signature() 直读 builder 内部命令流，不依赖视图
      // 构造 ⇒ 净帧在 endLive() 之前早退，零拷贝、零封装、零模型对象。
      const sig = this._builder.signature();
      if (sig === this._lastSig) return;
      this._lastSig = sig;
    } else {
      // Turning the gate back on must not inherit a hash from a frame that was
      // drawn under a different regime.
      this._lastSig = Number.NaN;
    }
    // 脏帧：`endLive()` 活视图交由 renderer.draw / onRender / afterRender 同步消费
    //（commands 直指内部数组、vertices 零拷贝 subarray —— 不再 `[...]` 拷贝 + 冻结）。
    const model = this._builder.endLive();
    const activeRenderer = this._renderer;
    const renderCb = this.onRender;
    if (activeRenderer || renderCb) {
      // `[WXG-T-1110]` 绘制成本：卡表只包 `onRender`/`renderer.draw`（建模那段由游戏自己量）。
      // ⚠ 脏帧门跳过的帧**不采样** —— 那些帧根本没画，混进 EMA 会把成本摊薄。
      // ⚠ 没人读过（release 常态）就一次表都不读：两次 `now()` 也是热路径成本。
      let drawSpent = 0;
      if (this._costTracker.wanted) {
        const t0 = this.platform.now();
        activeRenderer?.draw(model, alpha);
        renderCb?.(model, alpha);
        drawSpent = this.platform.now() - t0;
        this._costTracker.reportDraw(drawSpent, model.commands);
      } else {
        activeRenderer?.draw(model, alpha);
        renderCb?.(model, alpha);
      }
      this._drewThisTick = true; // 脏帧门放行且真有宿主 ⇒ 这一帧改变了画面
      this._plugins.afterRender(model, drawSpent);
    }
  }
}
