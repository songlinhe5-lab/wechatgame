/**
 * Beads 的 Cocos 入口（方案 C 物理拷贝基线，缺口 G1）。
 *
 * 这是整个 Cocos 工程里唯一"懂游戏"的文件：把 BeadsGame 交给框架的
 * Bootstrap，其余一切（节点树 / 渲染 / 输入 / 循环）由框架在运行时构建
 * （ADR-0003：空场景 + 代码驱动）。
 *
 * 导入指向 `assets/scripts/` 内的**拷贝件**（由
 * `pnpm run framework:sync` 从 packages/framework/src 与 games/beads/src
 * 生成，禁止手改拷贝件）。相对导入**无 `.js` 后缀**——实测 Cocos 3.8.8
 * 执行期模块加载器不解析 `.js` 后缀（编译期 tsc 可解析，两回事），
 * 拷贝件统一由 `framework:sync`（默认 strip-suffix 语义）生成。
 */

import { _decorator, assetManager, Camera, Color, Director, director, Node, ResolutionPolicy, screen, Sprite, SpriteFrame, UITransform, view } from 'cc';

import { Bootstrap } from './framework/adapters/cocos/bindings';
import type { CocosBlitCarrierLike, CocosClipHostLike } from './framework/adapters/cocos/cocos-renderer';
import type { EngineHostEnv } from './framework/adapters/cocos/host-env';
import type { AppPlugin } from './framework/core/diagnostics/types';
import type { Game } from './framework/core/game/game';
import type { OpenDataProvider } from './framework/core/opendata/provider';
import type { PlatformConfig } from './framework/core/ports/index';
import { COPY_TOKENS } from './game/config/copy-tokens';
import {
  resolveBeadsPlatformConfig,
  type RawPlatformRuntimeConfig,
} from './game/config/ad-placements';
import { TELEMETRY_ENDPOINT } from './game/config/tuning';
import { contentRimWidthVal, DESIGN_W, liveDesignHeight, liveVisibleXMaxVal, liveVisibleXMinVal, setLiveDesignHeight, setLiveVisibleXBounds } from './game/config/tuning/layout';
import { VFX_EVENT_BUS_TOPIC, type VfxEmitEvent, type VfxThemeId } from './game/config/vfx-events';
import { resolveActiveVfxThemeId } from './game/config/vfx-theme-manifest';
import { createBeadsAppPlugins, createBeadsShell, type BeadsShell } from './game/index';
import { RANK_OPEN_DATA_TEXTURE } from './game/systems/rank-panel';
import { resolvePowerupVfxDesignCoords } from './game/view/powerup-vfx-coords';
import {
  clipGameplayVfxToViewport,
  createVfxLifecycleState,
  evaluateVfxLifecycle,
  isPlayModalOpen,
  resolveGameplayVfxDesignCoords,
  VFX_LC_CAMERA_FADE,
  VFX_LC_MODAL_FADE,
  VFX_LC_RESET_LEVEL,
} from './game/view/vfx-event-coords';
import { BackAmbientController } from './host/back-ambient-controller';
import { createShowcaseClip, maybeCreateBeadsBlitCarrier } from './host/beads-blit-carrier';
import { installBeadFieldSpike } from './spike/bead-field-host';
import { maybeInstallCarrierBench } from './spike/carrier-bench';
import { BeadsVfxDirector } from './vfx/vfx-director';

const { ccclass } = _decorator;

type AnyObj = Record<string, any>;

/**
 * `[WXG-T-1265]` 宿主文本输入薄封装（spec §3.3 宿主输入适配，注入 `createBeadsShell.promptTextInput`）：
 * 存在 `showKeyboard` + `onKeyboardConfirm` ⇒ 拉起原生键盘；`[T-Fix-02]` 口径 = 微信键盘语义：
 * 点「完成」先 `onKeyboardConfirm` 结算输入值，随后的 `onKeyboardComplete`（收起）幂等忽略；
 * 点键盘外收起（取消）仅触发 `onKeyboardComplete` ⇒ 结算 `null`；`showKeyboard` fail / 抛错 ⇒ `null`。
 * 结算后 `offKeyboardConfirm` + `offKeyboardComplete` + `hideKeyboard` 防泄漏；
 * 否则回退 `globalThis.prompt`（桌面预览），再否则 ⇒ `null`（昵称行点击无操作，不抛错）。
 * ⚠ 经 `globalThis` 局部变量取平台对象（非裸 `wx.` / `tt.`），与 `spike/bead-field-host` 同款宿主惯例（L2-channel-leak）。
 */
function createHostTextInputPrompt(): (opts: { title: string; defaultValue: string; maxLength: number }) => Promise<string | null> {
  const g = globalThis as AnyObj;
  const kb = g.wx ?? g.tt ?? null;
  if (kb && typeof kb.showKeyboard === 'function' && typeof kb.onKeyboardConfirm === 'function') {
    return (opts) => new Promise<string | null>((resolve) => {
      let settled = false;
      const finish = (value: string | null): void => {
        if (settled) return;
        settled = true;
        if (typeof kb.offKeyboardConfirm === 'function') kb.offKeyboardConfirm(onConfirm);
        if (typeof kb.offKeyboardComplete === 'function') kb.offKeyboardComplete(onComplete);
        if (typeof kb.hideKeyboard === 'function') kb.hideKeyboard({});
        resolve(value);
      };
      const onConfirm = (res: { value?: string }): void => finish(typeof res?.value === 'string' ? res.value : '');
      // `[T-Fix-02]` 收起（取消）只触发 `onComplete` ⇒ `null`（不写档不调云）；
      // 点「完成」先走 `onConfirm` 置 `settled` ⇒ 随后 `onComplete` 被幂等忽略。
      const onComplete = (): void => finish(null);
      kb.onKeyboardConfirm(onConfirm);
      if (typeof kb.onKeyboardComplete === 'function') kb.onKeyboardComplete(onComplete);
      try {
        kb.showKeyboard({
          defaultValue: opts.defaultValue,
          maxLength: opts.maxLength,
          multiple: false,
          confirmHold: false,
          confirmType: 'done',
          fail: () => finish(null),
        });
      } catch {
        finish(null); // 拉起即抛 ⇒ settle `null`，防 Promise 永久 pending 挂死
      }
    });
  }
  if (typeof g.prompt === 'function') {
    return (opts) => {
      const v = g.prompt(opts.title, opts.defaultValue);
      return Promise.resolve(typeof v === 'string' ? v : null);
    };
  }
  return () => Promise.resolve(null);
}

/**
 * 「重置游戏」确认后的宿主重启薄封装（注入 `createBeadsShell.restartApp`）：
 * 小游戏优先 `wx.restartMiniProgram`（基础库 3.0.1+，path 可省略）；旧基础库 / 无该 API ⇒
 * `wx.exitMiniProgram`；桌面预览 ⇒ `location.reload`；全无 ⇒ 静默（本地已清，下次冷启生效）。
 * 同样经 `globalThis` 局部变量取平台对象（⛔ 裸 `wx.`，L2-channel-leak）。
 */
function createHostRestart(): () => void {
  const g = globalThis as AnyObj;
  return () => {
    const api = g.wx ?? g.tt ?? null;
    try {
      if (api && typeof api.restartMiniProgram === 'function') {
        api.restartMiniProgram({
          fail: () => {
            try {
              if (typeof api.exitMiniProgram === 'function') api.exitMiniProgram({});
            } catch {
              /* 宿主无退出能力：忽略 */
            }
          },
        });
        return;
      }
      if (api && typeof api.exitMiniProgram === 'function') {
        api.exitMiniProgram({});
        return;
      }
      const loc = g.location;
      if (loc && typeof loc.reload === 'function') loc.reload();
    } catch {
      /* 重启 API 抛错：本地已清，下次冷启生效 */
    }
  };
}

@ccclass('BeadsBootstrap')
export class BeadsBootstrap extends Bootstrap {
  private _vfxDirector: BeadsVfxDirector | null = null;
  private _shell: BeadsShell | null = null;
  private _lastVfxTheme: VfxThemeId = 'classic';
  private _lastReduceMotion = false;
  private _blitCarrier: { getSpriteFrame?(id: string): SpriteFrame | undefined; getBackLayerNode?(): Node | null } | null = null;
  private _ambientCtrl: BackAmbientController | null = null;
  private _ensureAmbientCtrl(): BackAmbientController | null {
    if (this._ambientCtrl) return this._ambientCtrl;
    const carrier = this._blitCarrier;
    const backLayer = carrier?.getBackLayerNode?.();
    if (!backLayer || !backLayer.isValid || !carrier?.getSpriteFrame) return null;
    this._ambientCtrl = new BackAmbientController(backLayer, (id) => carrier.getSpriteFrame!(id));
    return this._ambientCtrl;
  }
  private _syncAmbientState(): BackAmbientController | null {
    const ambient = this._ensureAmbientCtrl();
    if (!ambient) return null;
    const d = this._vfxDirector;
    const shell = this._shell;
    const snap = shell?.play?.snapshot ?? null;
    const inPlay = shell?.screen === 'play';
    const metaOpen = (shell?.overlay ?? 'none') !== 'none';
    const phase = snap?.phase;
    const inActivePlay = inPlay && !metaOpen && (phase === 'playing' || phase === 'level-clear');
    const lowTier = d !== null && d.isReady && d.tier === 0;
    ambient.syncState(
      inActivePlay,
      snap?.skinId ?? 'warm-paper',
      snap?.reduceMotion ?? false,
      lowTier,
      liveVisibleXMinVal(),
      liveVisibleXMaxVal(),
      liveDesignHeight(),
    );
    return ambient;
  }
  update(dt: number): void {
    const ambient = this._syncAmbientState();
    if (ambient) ambient.tick(dt);
  }
  /** 供渲染侧退让门读取：仅当 GPU 导演预热就绪且档位高于 T0 时为 true，防双轨静默。 */
  get gpuPowerupVfxActive(): boolean {
    return this._vfxDirector?.isReady === true && this._vfxDirector.tier > 0;
  }

  private _ensureVfxDirector(): BeadsVfxDirector | null {
    if (this._vfxDirector && this._vfxDirector.isValid) return this._vfxDirector;
    const node = this.node;
    if (!node) return null;
    const d = node.getComponent(BeadsVfxDirector) ?? node.addComponent(BeadsVfxDirector);
    this._vfxDirector = d;
    const snap = this._shell?.play?.snapshot;
    const initialTheme = resolveActiveVfxThemeId(snap?.vfxThemeId ?? this._shell?.play?.vfxThemeId);
    this._lastVfxTheme = initialTheme;
    if (snap) {
      this._lastReduceMotion = snap.reduceMotion;
      d.setReduceMotion(snap.reduceMotion);
      if (snap.beadStyle) d.setBeadStyle(snap.beadStyle);
    }
    void d.prewarmTheme(initialTheme);
    return d;
  }
  /**
   * 平台配置注入（`[WXG-T-1202]`）：读构建期 `platform-config.js` 挂在 globalThis 的
   * 零敏感原始配置（`.env.local` / 环境变量注入，仓内留空占位），白名单解析出
   * `backend`（envId）+ 8 激励 + 1 插屏 `adUnitIds`；无配置 ⇒ 仅默认分享（离线降级）。
   */
  protected createPlatformConfig(): PlatformConfig {
    const raw = (globalThis as { __WXGAME_PLATFORM_CONFIG__?: RawPlatformRuntimeConfig })
      .__WXGAME_PLATFORM_CONFIG__;
    return resolveBeadsPlatformConfig(raw, {
      title: COPY_TOKENS.share_title,
      imageUrl: 'share-card.jpg',
    });
  }

  /** beads 版式已按动态设计高适配（菜单锚点链 + 对局 HUD `hudDy`）。 */
  protected useDynamicHeight(): boolean {
    return true;
  }

  /** E4：把生产遥测 + 研发调试插件从业务壳外挂到组合根（零入侵 `BeadsShell`）。 */
  protected createPlugins(game: Game, hostEnv: EngineHostEnv): AppPlugin[] {
    const plugins = createBeadsAppPlugins(game as BeadsShell, {
      debugAllowed: hostEnv.debugAllowed,
      // [WXG-T-1317] 关卡耗时遥测：端点走 tuning（默认空串 ⇒ 不挂 HttpBatchSink，零请求）；
      // 上线前填 VPS 基址并加 HTTPS request 合法域名白名单。
      telemetryEndpoint: TELEMETRY_ENDPOINT,
      httpPost: (url, body, headers) => hostEnv.httpPost(url, body, headers),
      autoStartMotion: true,
      motionAutoReportFrames: hostEnv.debugAllowed ? 420 : 0,
      motionLog: (line): void => {
        // eslint-disable-next-line no-console
        console.log(`[MOTION] ${line}`);
      },
    });
    const self = this;
    let offVfx: (() => void) | null = null;
    const vfxLifecycle = createVfxLifecycleState();
    plugins.push({
      id: 'beads-powerup-gpu-vfx',
      onInit(ctx): void {
        self._ensureVfxDirector();
        offVfx = ctx.services.events.on(VFX_EVENT_BUS_TOPIC, (payload: unknown) => {
          const ev = payload as VfxEmitEvent;
          const shell = self._shell;
          const snap = shell?.play?.snapshot;
          const metaOpen = (shell?.overlay ?? 'none') !== 'none';
          const modalOpenNow = snap ? isPlayModalOpen(snap, metaOpen) : vfxLifecycle.modalOpen;
          if (ev.kind !== 'victory-finale' && ev.kind !== 'powerup-sweep' && modalOpenNow) return;
          if (ev.kind === 'powerup-sweep' && !metaOpen) vfxLifecycle.modalOpen = false;
          self._ambientCtrl?.onVfxEvent(ev.kind);
          const d = self._ensureVfxDirector();
          if (!d || !d.isReady || d.tier <= 0) return;
          const designH = liveDesignHeight();
          d.setDesignSize(DESIGN_W, designH); d.setContentWidth(contentRimWidthVal());
          if (snap) {
            const nextTheme = resolveActiveVfxThemeId(snap.vfxThemeId);
            if (nextTheme !== self._lastVfxTheme) {
              self._lastVfxTheme = nextTheme;
              void d.switchTheme(nextTheme);
            }
            if (snap.reduceMotion !== self._lastReduceMotion) {
              self._lastReduceMotion = snap.reduceMotion;
              d.setReduceMotion(snap.reduceMotion);
            }
            if (ev.kind === 'powerup-sweep') {
              resolvePowerupVfxDesignCoords(ev, snap, designH);
            } else {
              resolveGameplayVfxDesignCoords(ev, snap, designH);
              if (!clipGameplayVfxToViewport(ev, snap, designH)) return;
            }
          }
          d.emit(ev, snap?.beadStyle);
        });
      },
      onAfterRender(): void {
        const d = self._vfxDirector;
        const shell = self._shell;
        const snap = shell?.play?.snapshot ?? null;
        const inPlay = shell?.screen === 'play';
        self._syncAmbientState();
        if (!d || !d.isReady) return;
        const metaOpen = (shell?.overlay ?? 'none') !== 'none';
        const isTerminal = snap
          ? (snap.phase === 'level-clear' || snap.phase === 'game-over' || snap.phase === 'finish')
          : false;
        const isPlaying = snap?.phase === 'playing';
        const flags = evaluateVfxLifecycle(vfxLifecycle, snap, inPlay, metaOpen, isTerminal, isPlaying);
        if ((flags & VFX_LC_RESET_LEVEL) !== 0) {
          d.resetForNewLevel();
        } else if ((flags & VFX_LC_MODAL_FADE) !== 0) {
          d.fadeOutForModal(70);
        } else if ((flags & VFX_LC_CAMERA_FADE) !== 0) {
          d.fadeOutBoardMediumFx(70);
        }
        d.setDesignSize(DESIGN_W, liveDesignHeight()); d.setContentWidth(contentRimWidthVal());
        if (snap) {
          const nextTheme = resolveActiveVfxThemeId(snap.vfxThemeId);
          if (nextTheme !== self._lastVfxTheme) {
            self._lastVfxTheme = nextTheme;
            void d.switchTheme(nextTheme);
          }
          if (snap.reduceMotion !== self._lastReduceMotion) {
            self._lastReduceMotion = snap.reduceMotion;
            d.setReduceMotion(snap.reduceMotion);
          }
          if (snap.beadStyle) d.setBeadStyle(snap.beadStyle);
        }
        d.syncHourglassFreeze(inPlay && !metaOpen && isPlaying && snap ? snap.hourglassFreezeRemainingSec : 0);
      },
      onDispose(): void {
        offVfx?.();
        offVfx = null;
        self._ambientCtrl?.dispose();
        self._ambientCtrl = null;
      },
    });
    return plugins;
  }

  protected createGame(): Game {
    // Shell 组合 play + meta（WXG-T-164 批0）；clock 默认 Date.now，小游戏可用。
    // 在线导入（WXG-T-179）：开发者工具「编译模式 → 启动参数」传
    //   studio=http://<局域网 IP>:8787  ⇒ 主菜单设置页出现「导入」钮。
    // 不传 ⇒ 零入口（release 路径不受影响）；由 EngineHostEnv 统一路由到对应平台请求能力。
    const hostEnv = this.getHostEnv();
    const launchQuery = hostEnv.getLaunchQuery();
    const search =
      typeof (globalThis as { location?: { search?: string } }).location?.search === 'string'
        ? (globalThis as { location?: { search?: string } }).location!.search!
        : '';
    const studioBase = launchQuery.studio ?? search.match(/studio=([^&]+)/)?.[1];
    const shell = createBeadsShell({
      // `[WXG-T-1360 · spec §2.1 Q2=A]` 生产入口显式开启渐进 UI（默认 false 保旧行为）。
      progressiveUnlock: true,
      // `[WXG-T-1361 · B3=A]` 生产入口显式开启 4 槽道具栏与库存总装（默认 false）。
      hourglassSlotEnabled: true,
      // `[WXG-T-1362 · spec §2.4]` 生产入口显式开启道具升级 UI + 毕业灵光光韵（默认 false）。
      powerupUpgradeEnabled: true,
      isGpuPowerupVfxActive: () => this.gpuPowerupVfxActive,
      // [WXG-T-1187] 海报离屏画布：宿主 `createOffscreenCanvas` 直通（微信侧宽高补丁在 `ui/poster-export.ts`）。
      createOffscreenCanvas: (w: number, h: number) => hostEnv.createOffscreenCanvas(w, h),
      // [WXG-T-1265] 宿主文本输入注入：微信原生键盘 / 桌面 prompt 回落（设置「玩家昵称」行拉起）。
      promptTextInput: createHostTextInputPrompt(),
      // 设置页「重置游戏」确认后重启：小游戏走 wx.restartMiniProgram（基础库 3.0.1+），桌面预览回落刷新。
      restartApp: createHostRestart(),
      // 在线导入（WXG-T-179）：不传 studioBase ⇒ 零入口（release 路径不受影响）。
      ...(studioBase
        ? {
          studio: {
            baseUrl: decodeURIComponent(studioBase),
            get: (url: string): Promise<unknown> => hostEnv.httpGet(url),
          },
        }
        : {}),
    });
    if (hostEnv.debugAllowed) {
      // ADR-0022 Spike（D4/D5/D7）：仅 `?spike=1` 且允许调试时生效，release 零挂载。
      installBeadFieldSpike();
      // WXG-T-247 / ADR-0030 S0·S2 三臂载体取证：仅 `?bench=1` 且允许调试时生效。
      maybeInstallCarrierBench();
    }
    this._shell = shell;
    return shell;
  }

  /**
   * `[WXG-T-253 / ADR-0030 S5′-1]` blit 载体（甲′ 珠层：按色图集 + `Sprite` 池）。
   */
  protected createBlitCarrier(
    layer: Node,
    uiLayer: Node,
    clipLayer?: Node,
    hostEnv?: EngineHostEnv,
    openData?: OpenDataProvider | null,
    backLayer?: Node,
  ): CocosBlitCarrierLike | null {
    const carrier = maybeCreateBeadsBlitCarrier(
      layer,
      uiLayer,
      clipLayer,
      hostEnv ?? this.getHostEnv(),
      openData ?? null,
      RANK_OPEN_DATA_TEXTURE,
      backLayer ?? null,
    );
    this._blitCarrier = carrier as { getSpriteFrame?(id: string): SpriteFrame | undefined; getBackLayerNode?(): Node | null } | null;
    return carrier;
  }

  protected createMenuClip(parent: Node): { host: CocosClipHostLike; blitLayer: Node } {
    return createShowcaseClip(parent);
  }
}

/**
 * `[WXG-T-1104]` **代码自举**：场景不再挂本组件，由本模块自行挂到 `GameRoot`。
 *
 * 为什么：wechatgame 构建器把场景里的自定义组件序列化成 `null` 占位（web-mobile 正常），
 * 运行时反序列化报 `Error 3817 ... component of 'GameRoot' which with an index of 1 is corrupted`
 * 并**移除组件** ⇒ 引导逻辑不存在 ⇒ 只有空 `Canvas`、整屏黑。
 *
 * 时序：构建产物里前置脚本可能晚于场景启动执行（同一构建器问题），所以两条路都要盖：
 * ① 模块先执行 ⇒ 监听 `EVENT_AFTER_SCENE_LAUNCH`；② 模块后执行 ⇒ 立即补挂一次。
 * `getComponent` 守卫保证不会重复挂载。
 */
/** 宽屏/iPad 信箱区暖木兜底色（与 `Main.scene` 相机 clearColor 同源）。 */
const LETTERBOX_CLEAR_COLOR = new Color(74, 48, 28, 255);
/** 外层扩展底衬原色渲染，与 `GameRoot` 内 750×1334 中央扩图无缝对齐。 */
const LETTERBOX_TINT_COLOR = new Color(255, 255, 255, 255);
const LETTERBOX_NODE_NAME = 'LetterboxBackdrop';
const LETTERBOX_BLUR_NODE_NAME = 'LetterboxBlurBackdrop';
const LETTERBOX_SRC_W = 1050;
const LETTERBOX_SRC_H = 1750;
const LETTERBOX_BLUR_SRC_W = 240;
const LETTERBOX_BLUR_SRC_H = 400;
const DESIGN_BASE_W = 750;
const DESIGN_BASE_H = 1334;
const DESIGN_BASE_ASPECT = DESIGN_BASE_W / DESIGN_BASE_H;

/**
 * 在 `Canvas` 下、`GameRoot` 之前挂两层背景底衬，并按屏幅切换适配策略：
 * - `LetterboxBlurBackdrop`（index 0）：`240×400` 预模糊压暗暖木底图（~3 KB），按 `cover` 铺满窗口，
 *   专门兜住超宽折叠屏（如 HUAWEI Pura X Max 内 `940×665`）与 PC 横拉窗口超出 `1050` 的左右两翼；
 * - `LetterboxBackdrop`（index 1）：`1050×1750` 原生无缝扩展底衬，居中原比例渲染（仅按 `max(1, ch/srcH)`
 *   适配超高屏，绝不因超宽屏强行放大裁切上下），完整覆盖所有常规手机、iPhone Duo 内与全部 iPad；
 * - 偏宽屏（`frameAspect > 750/1334`）切 `FIXED_HEIGHT`，细长竖屏保持 `FIXED_WIDTH`；
 * - 不碰 `GameRoot`、`BlitLayer`、`Graphics` 与任何热区/布局坐标。
 */
function installLetterboxBackdrop(canvas: Node | null): void {
  if (!canvas || canvas.getChildByName(LETTERBOX_NODE_NAME)) return;
  const cam = canvas.getComponentInChildren(Camera);
  if (cam) cam.clearColor = LETTERBOX_CLEAR_COLOR;

  const blurBg = new Node(LETTERBOX_BLUR_NODE_NAME);
  blurBg.layer = canvas.layer;
  blurBg.setPosition(0, 0, 0);
  const blurUiT = blurBg.addComponent(UITransform);
  blurUiT.setAnchorPoint(0.5, 0.5);
  const blurSp = blurBg.addComponent(Sprite);
  blurSp.sizeMode = Sprite.SizeMode.CUSTOM;
  blurSp.trim = false;
  blurSp.color = LETTERBOX_TINT_COLOR;
  canvas.addChild(blurBg);
  blurBg.setSiblingIndex(0);

  const bg = new Node(LETTERBOX_NODE_NAME);
  bg.layer = canvas.layer;
  bg.setPosition(0, 0, 0);
  const uiT = bg.addComponent(UITransform);
  uiT.setAnchorPoint(0.5, 0.5);
  const sp = bg.addComponent(Sprite);
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  sp.trim = false;
  sp.color = LETTERBOX_TINT_COLOR;
  canvas.addChild(bg);
  bg.setSiblingIndex(1);

  let srcW = LETTERBOX_SRC_W;
  let srcH = LETTERBOX_SRC_H;
  let blurW = LETTERBOX_BLUR_SRC_W;
  let blurH = LETTERBOX_BLUR_SRC_H;
  let applyingPolicy = false;
  let lastPolicy: number | null = null;
  const applyResponsivePolicy = (hintW?: number, hintH?: number): void => {
    if (applyingPolicy) return;
    const win = screen.windowSize;
    const w = (typeof hintW === 'number' && hintW > 0) ? hintW : win.width;
    const h = (typeof hintH === 'number' && hintH > 0) ? hintH : win.height;
    if (w <= 0 || h <= 0) return;
    const nextPolicy = w / h > DESIGN_BASE_ASPECT
      ? ResolutionPolicy.FIXED_HEIGHT
      : ResolutionPolicy.FIXED_WIDTH;
    if (nextPolicy !== lastPolicy) {
      lastPolicy = nextPolicy;
      applyingPolicy = true;
      try {
        view.setDesignResolutionSize(DESIGN_BASE_W, DESIGN_BASE_H, nextPolicy);
      } finally {
        applyingPolicy = false;
      }
    }
  };
  const fitCover = (hintW?: number, hintH?: number): void => {
    applyResponsivePolicy(hintW, hintH);
    const vis = view.getVisibleSize();
    const cw = vis.width > 0 ? vis.width : (canvas.getComponent(UITransform)?.contentSize.width ?? DESIGN_BASE_W);
    const ch = vis.height > 0 ? vis.height : (canvas.getComponent(UITransform)?.contentSize.height ?? DESIGN_BASE_H);
    // 同步当前屏幕的实际水平可见区间（偏宽屏左右各多出 extraW/2，竖屏恒 0..750）
    const extraW = Math.max(0, cw - DESIGN_BASE_W);
    setLiveVisibleXBounds(-extraW / 2, DESIGN_BASE_W + extraW / 2);
    // 同步当前屏幕实际设计高（防预览器顶栏/折叠屏 resize 后 `liveDesignHeight()` 滞留在首帧旧值导致全景越界）。
    setLiveDesignHeight(ch);
    // 外层模糊底衬始终按 cover 铺满整个窗口（兜住超宽折叠屏 / PC 横拉窗口）
    const blurScale = Math.max(cw / blurW, ch / blurH);
    blurUiT.setContentSize(blurW * blurScale, blurH * blurScale);
    // 中间 1050×1750 实景底衬只随高度等比兜底，绝不因超宽强行放大导致上下裁切
    const coreScale = Math.max(1, ch / srcH);
    uiT.setContentSize(srcW * coreScale, srcH * coreScale);
  };
  fitCover();
  view.on('canvas-resize', () => fitCover());
  const wxApi = (globalThis as AnyObj).wx;
  if (wxApi && typeof wxApi.onWindowResize === 'function') {
    wxApi.onWindowResize((res?: { size?: { windowWidth?: number; windowHeight?: number }; windowWidth?: number; windowHeight?: number }) => {
      const rw = res?.size?.windowWidth ?? res?.windowWidth;
      const rh = res?.size?.windowHeight ?? res?.windowHeight;
      fitCover(rw, rh);
    });
  }

  assetManager.loadBundle('mainres', (bundleErr, bundle) => {
    if (bundleErr || !bundle) {
      if (bundleErr) console.warn('[LetterboxBackdrop] loadBundle mainres failed:', bundleErr);
      return;
    }
    assetManager.loadAny(
      { bundle: 'mainres', path: 'ui_menu_backdrop_blur/spriteFrame', type: SpriteFrame },
      (err, asset) => {
        if (err || !asset || !blurBg.isValid) {
          if (err) console.warn('[LetterboxBackdrop] load blur spriteFrame failed:', err);
          return;
        }
        const sf = asset as SpriteFrame;
        if (sf.originalSize.width > 0 && sf.originalSize.height > 0) {
          blurW = sf.originalSize.width;
          blurH = sf.originalSize.height;
        }
        blurSp.spriteFrame = sf;
        fitCover();
      },
    );
    assetManager.loadAny(
      { bundle: 'mainres', path: 'ui_menu_backdrop_expanded/spriteFrame', type: SpriteFrame },
      (err, asset) => {
        if (err || !asset || !bg.isValid) {
          if (err) console.warn('[LetterboxBackdrop] load expanded spriteFrame failed:', err);
          return;
        }
        const sf = asset as SpriteFrame;
        if (sf.originalSize.width > 0 && sf.originalSize.height > 0) {
          srcW = sf.originalSize.width;
          srcH = sf.originalSize.height;
        }
        sp.spriteFrame = sf;
        fitCover();
      },
    );
  });
}

function mountBeadsBootstrap(): void {
  const scene = director.getScene();
  if (!scene) return;
  const canvas = scene.getChildByName('Canvas');
  installLetterboxBackdrop(canvas);
  const root = scene.getChildByName('GameRoot') ?? canvas?.getChildByName('GameRoot');
  if (!root || root.getComponent(BeadsBootstrap)) return;
  root.addComponent(BeadsBootstrap);
}

director.on(Director.EVENT_AFTER_SCENE_LAUNCH, mountBeadsBootstrap);
mountBeadsBootstrap();
