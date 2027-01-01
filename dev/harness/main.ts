/**
 * Breakout browser dev harness.
 *
 * Boots the real game through the real framework composition root — the same
 * `App` / `GameServices` graph the WeChat build uses — and paints it with the
 * Canvas2D render adapter. Nothing here is game logic: this file only wires
 * DOM events into `InputManager`, drives the loop, and draws a debug HUD.
 *
 * Why it exists: you can iterate on gameplay and level data in a browser with no
 * Cocos editor and no WeChat developer tools installed. See ./README.md.
 */

import {
  App,
  Canvas2DRenderer,
  DevConsolePlugin,
  ErrorMonitorPlugin,
  PerfTelemetryPlugin,
  RenderPipeline,
} from '@wxgame/framework';
import {
  TintSpriteCache,
  createTintBlitResolver,
  type BlitCommand,
  type TextureRegistry,
  type TintCanvasFactory,
} from '@wxgame/framework';
import { DEMO_BEAD_INKS } from '../../games/beads/src/view/palette.js';
import {
  MASK_TILE_SUFFIX,
  maskTileInnerPx,
  tintFx,
} from '@wxgame/framework';
import { ALL_POWERUP_TILE_TEXTURES, BEAD_PITCH, IRON_SWEEPER_TEXTURE, LEVEL_DETAIL_TEXTURES, LEVEL_SELECT_TEXTURES, MENU_TEXTURES, POWERUP_RESTORE_BASE_TILE, POWERUP_TILE_TEXTURES, SHOP_CAT_TEXTURES, TILE_BLEED, TIMEOUT_TEXTURES } from '../../games/beads/src/config/tuning.js';
import { TABLE_MAT_ASSET_ENTRIES } from '../../games/beads/src/config/skins/mat-variants.js';
import { DESIGN_W, liveDesignHeight, setDevSafeInsets, setShowSafeGuides } from '../../games/beads/src/config/tuning/layout.js';
import { OPEN_ARCS } from '../../games/beads/src/config/arcs.js';
import { VFX_EVENT_BUS_TOPIC, type VfxEmitEvent, type VfxQualityTier, type VfxThemeId } from '../../games/beads/src/config/vfx-events.js';
import { resolveActiveVfxThemeId } from '../../games/beads/src/config/vfx-theme-manifest.js';
import { resolvePowerupVfxDesignCoords } from '../../games/beads/src/view/powerup-vfx-coords.js';
import { resolveGameplayVfxDesignCoords } from '../../games/beads/src/view/vfx-event-coords.js';
import { setMenuBitmapResolver } from '../../games/beads/src/view/meta-view.js';
import { setPosterTextureRegistry } from '../../games/beads/src/ui/poster-export.js';
import { extraStyleTintMaskIds, requiredTintMaskIds } from '../../games/beads/src/view/bead-tint-mask.js';
import { setBeadTintRuntime, createWhitelistBeadTintRuntime } from '../../games/beads/src/view/bead-render.js';
import { createBreakoutGame, type BreakoutGame } from '../../games/breakout/src/index.js';
import { createBeadsAppPlugins, createBeadsShell, DIALOG_CONTENT_TEXTURES, DIALOG_SHORT_TEXTURE, type BeadsShell } from '../../games/beads/src/index.js';
import { BeadsHarnessVfxOverlay } from './beads-vfx-overlay.js';
import { mountDialogTemplatePreview, type DialogPreviewHandle } from './dialog-template-preview.js';

// ─────────────────────────────────────────────────────────────── DOM handles

function must<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`harness: missing element "${selector}"`);
  return el;
}

const canvas = must<HTMLCanvasElement>('#stage');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('harness: 2D canvas context unavailable');

const hud = must<HTMLDivElement>('#hud');

// ─────────────────────────────────────────────────────────────────── the game

// Game selection: `?game=beads` boots beads; everything else stays breakout
// (the long-standing default — existing bookmarks/links keep working).
// `window.location` is read defensively: the smoke-test DOM stub has none.
const harnessQuery =
  typeof window.location?.search === 'string' ? window.location.search : '';
const harnessParams = new URLSearchParams(harnessQuery);
// `[WXG-T-585]` v2 烘焙背板档已于 2026-11-07 **切生产** ⇒ `?v2=1` 测具下线；
// `[WXG-T-586]` 清理后连「v1/v2 档」开关本身都没了（代码只剩 v2 一条腿）；
// `[WXG-T-587]` 原 `?v3=1`（招牌贴安全区 / CTA 贴底 / 背景居中）也已**转正为生产档**，
// 连同 `?pad=` 观感测具一起下线 ⇒ 菜单已**无任何档位参数**可切。
// dev-only：按真机档注入安全区/胶囊区（设计 px），并叠加可视化。
// 6 档读数来自 `tests/menu-layout-v35.test.ts` 的 TIERS + 21:9 极值，⛔ 不进产品链。
const qNum = (k: string): number | null => {
  const raw = harnessParams.get(k);
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};
const qSt = qNum('st');
const qCap = qNum('cap');
const qSb = qNum('sb');
if (qSt !== null || qCap !== null || qSb !== null) {
  setDevSafeInsets({ st: qSt ?? 0, cap: qCap ?? 0, sb: qSb ?? 0 });
}
if (harnessParams.get('guides') === '1') setShowSafeGuides(true);
/**
 * `[WXG-T-566]` `?artGray=0..1` 调试参数：把大关作品图的取图结果换成**同公式灰化版**
 * （`out = c·(1−g) + luma·g`，Rec.709 权重），供三态灰度观感对照。
 * 缺省 / 非数字 / `0` ⇒ 不生效（与今日逐字节一致）。⛔ 只影响 harness 取图，不进框架。
 */
const artGray = (() => {
  const raw = harnessParams.get('artGray');
  if (raw === null) return undefined;
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? Math.min(1, v) : undefined;
})();
// `[WXG-T-489]` `?hud=off`（或 `0` / `false`）⇒ 藏掉调试层，供目检 / 截图；缺省保留（开发要读数）。
// 遮挡成因与量测见 `index.html` 的 `body.hud-off` 注释。DOM 必须按可选链访问：smoke 的 DOM stub 无 body。
if (/^(off|0|false)$/i.test(harnessParams.get('hud') ?? '')) document.body?.classList?.add('hud-off');
const isBeads = harnessParams.get('game') === 'beads';
const dialogPreviewParam = isBeads ? harnessParams.get('dialogPreview') : null;
const isDialogPreview = dialogPreviewParam !== null;
const vfxEnabled = isBeads && !isDialogPreview && harnessParams.get('vfx') !== 'off';
const qVfxTier = qNum('vfxTier');
const vfxOverlay: BeadsHarnessVfxOverlay | null = vfxEnabled
  ? new BeadsHarnessVfxOverlay(qVfxTier !== null && qVfxTier >= 0 && qVfxTier <= 3 ? (Math.round(qVfxTier) as VfxQualityTier) : null)
  : null;
// `?meta=menu` boots beads straight into the shell's main menu (批0 路由验证)；
// 默认 'play' 保持首启直进玩法红线。
const game = isBeads
  ? createBeadsShell({
    // `[WXG-T-1360 · spec §2.1 Q2=A]` harness 入口显式开启渐进 UI（默认 false 保旧行为）。
    progressiveUnlock: true,
    // `[WXG-T-1361 · B3=A]` harness 入口显式开启 4 槽道具栏与库存总装（默认 false）。
    hourglassSlotEnabled: true,
    // `[WXG-T-1362 · spec §2.4]` harness 入口显式开启道具升级 UI + 毕业灵光光韵（默认 false）。
    powerupUpgradeEnabled: true,
    // 与 Cocos BeadsBootstrap 同源：VFX 覆盖层预热就绪且 tier > 0 时开启 2D 退让门。
    isGpuPowerupVfxActive: () => vfxOverlay?.isActive === true,
    initialScreen: harnessParams.get('meta') === 'menu' ? 'menu' : 'play',
    // ?studio=http://localhost:8787 ⇒ 主菜单设置页出「导入」钮（WXG-T-179 beads-studio 在线导入）。
    ...(harnessParams.get('studio') ? { studio: { baseUrl: harnessParams.get('studio')! } } : {}),
    // [WXG-T-1187] 海报离屏导出：浏览器画布工厂（smoke DOM stub 无 createElement ⇒ null 走兜底轨）。
    createOffscreenCanvas: (_w, _h) => (typeof document?.createElement === 'function' ? document.createElement('canvas') : null),
    onPosterExported: (result) => {
      try {
        if (result.kind !== 'data-url' || typeof document?.createElement !== 'function') return;
        const a = document.createElement('a');
        a.href = result.imageUrl;
        a.download = 'beads-poster.png';
        a.click();
        console.log('[beads] poster exported:', result.title);
      } catch {
        /* smoke stub / 下载失败静默 */
      }
    },
    // [WXG-T-1265] 宿主文本输入注入：浏览器 `window.prompt`（设置「玩家昵称」行拉起）；无则 null。
    promptTextInput: (opts) => {
      const w = typeof window !== 'undefined' ? window : null;
      if (w && typeof w.prompt === 'function') {
        const v = w.prompt(opts.title, opts.defaultValue);
        return Promise.resolve(typeof v === 'string' ? v : null);
      }
      return Promise.resolve(null);
    },
    // 设置页「重置游戏」确认后重启：浏览器刷新页面（smoke DOM stub 无 location ⇒ 静默跳过）。
    restartApp: () => {
      const loc = typeof window !== 'undefined' ? window.location : undefined;
      if (loc && typeof loc.reload === 'function') loc.reload();
    },
  })
  : createBreakoutGame();
/** Narrowed aliases — every use site is guarded by `isBeads`. */
const breakout = game as BreakoutGame;
const beadsShell = game as BeadsShell;
const beads = beadsShell.play;
const boardCamX = (): number => beads.boardCameraOffsetX;
const app = new App({
  game,
  designWidth: 750,
  designHeight: 1334,
  // `[WXG-T-280]` 宽恒定版式：菜单链式底锚需要真全屏高（与 Cocos 宿主 `bindings.ts` 同档）；
  // breakout 不开 ⇒ 旧信箱行为逐字节不变。
  dynamicHeight: isBeads,
  seed: 'harness',
  plugins: isBeads
    ? [
      ...createBeadsAppPlugins(beadsShell, {
        debugAllowed: true,
        autoStartMotion: false,
        readMotionPos: boardCamX,
      }),
      ...(vfxOverlay
        ? [(() => {
          let offVfx: (() => void) | null = null;
          let lastTheme: VfxThemeId = 'classic';
          let lastReduceMotion = false;
          let lastLevelKey: string | null = null;
          return {
            id: 'beads-powerup-gpu-vfx',
            onInit(initCtx: { services: { events: { on: (topic: string, fn: (payload: unknown) => void) => () => void } } }): void {
              const initSnap = beadsShell.play.snapshot;
              lastTheme = resolveActiveVfxThemeId(initSnap?.vfxThemeId ?? beadsShell.play.vfxThemeId);
              if (initSnap) {
                lastReduceMotion = initSnap.reduceMotion;
                vfxOverlay.setReduceMotion(initSnap.reduceMotion);
                if (initSnap.beadStyle) vfxOverlay.setBeadStyle(initSnap.beadStyle);
              }
              void vfxOverlay.prewarmTheme(lastTheme);
              offVfx = initCtx.services.events.on(VFX_EVENT_BUS_TOPIC, (payload: unknown) => {
                if (!vfxOverlay.isReady) return;
                const ev = payload as VfxEmitEvent;
                const snap = beadsShell.play.snapshot;
                const designH = liveDesignHeight();
                vfxOverlay.setDesignSize(DESIGN_W, designH);
                if (snap) {
                  const levelKey = `${snap.mode}:${snap.levelIndex}:${snap.levelId}`;
                  if (lastLevelKey !== null && levelKey !== lastLevelKey) vfxOverlay.resetForNewLevel();
                  lastLevelKey = levelKey;
                  const nextTheme = resolveActiveVfxThemeId(snap.vfxThemeId);
                  if (nextTheme !== lastTheme) { lastTheme = nextTheme; void vfxOverlay.switchTheme(nextTheme); }
                  if (snap.reduceMotion !== lastReduceMotion) { lastReduceMotion = snap.reduceMotion; vfxOverlay.setReduceMotion(snap.reduceMotion); }
                  if (ev.kind === 'powerup-sweep') resolvePowerupVfxDesignCoords(ev, snap, designH);
                  else resolveGameplayVfxDesignCoords(ev, snap, designH);
                }
                vfxOverlay.emit(ev, snap?.beadStyle);
              });
            },
            onDispose(): void {
              offVfx?.();
              offVfx = null;
              vfxOverlay.clearActiveSlots();
            },
          };
        })()]
        : []),
    ]
    : [new ErrorMonitorPlugin(), new PerfTelemetryPlugin(), new DevConsolePlugin()],
});

/** Device pixel ratio, capped so a 3× phone does not melt the canvas. */
const dpr = Math.min(window.devicePixelRatio || 1, 2);

/* ─────────────────────────────────────────────── [WXG-T-226 EP12-B3] tint 臂装配
 *
 * 原理：tint 臂的命令**早就发得出**（`blit(maskId, rect, { fx })`），渲染器也**早就
 * 消费得了**（`BlitResolver`）。缺的只有两段数据流：① 谁提供 mask 像素与合成器；
 * ② 谁预热。宿主（这里 = harness）补上这两段，游戏侧不需要任何 canvas 知识。
 *
 * ⛔ 默认安全：?tint=off（默认即 on，但要显式关时用）—— 不装配 ⇒ 带 `fx` 的 blit
 * 被跳过 ⇒ 矢量臂逐字节不变（V-5 绿线锚）。真机侧另有 S5 载体（延后册 D1/D10）。
 */
const tintEnabled = harnessParams.get('tint') !== 'off';

/**
 * 本宿主**实际要装**的 mask 逻辑 id（`[WXG-T-255]` 由 `tuning.TINT_MASK_GAUGE_PIN` 派生，
 * ⛔ 不写死 4 张）。正本 = `bead-tint-mask.ts` 的 DEC-5 白名单 + 档位宏；Cocos 宿主消费
 * 同一个函数 ⇒ 两端「要哪几张」恒一致（ADR-0030 DEC-3 同源）。
 */
const MASK_IDS: readonly string[] = requiredTintMaskIds();
const EXTRA_MASK_IDS: readonly string[] = extraStyleTintMaskIds();
const MASK_URL_PREFIX = '/mask-assets/';
/**
 * 逻辑名（不含 `__vN`）→ 定稿 PNG。**四张完整目录**（含宏当前不用的 `holeless` 两张）
 * ⇒ 把宏改回 `null` 时本表零改动，与 Cocos 宿主的 `MASK_UUID` 同形。
 */
const MASK_FILE: Readonly<Record<string, string>> = {
  'mask__bead__holed': 'bead-hole-tint-128-mask.png',
  'mask__bead__holeless': 'bead-holeless-tint-128-mask.png',
  'mask__grid__holed': 'grid-hole-tint-128-mask.png',
  'mask__grid__holeless': 'grid-holeless-tint-128-mask.png',
  'mask__bead__matte__holed': 'bead-matte-hole-tint-128-mask.png',
  'mask__bead__matte__holeless': 'bead-matte-holeless-tint-128-mask.png',
  'mask__bead__jelly__holed': 'bead-jelly-hole-tint-128-mask.png',
  'mask__bead__jelly__holeless': 'bead-jelly-holeless-tint-128-mask.png',
  'mask__bead__pearl__holed': 'bead-pearl-hole-tint-128-mask.png',
  'mask__bead__pearl__holeless': 'bead-pearl-holeless-tint-128-mask.png',
  // `[WXG-T-1335 P3-C4]` 器物匠艺 4 款（回退根 mainres，见 serve-harness ASSET_MAPS）。
  'mask__bead__wood-lacquer__holed': 'bead-wood-lacquer-hole-tint-128-mask.png',
  'mask__bead__wood-lacquer__holeless': 'bead-wood-lacquer-holeless-tint-128-mask.png',
  'mask__bead__ceramic-glaze__holed': 'bead-ceramic-glaze-hole-tint-128-mask.png',
  'mask__bead__ceramic-glaze__holeless': 'bead-ceramic-glaze-holeless-tint-128-mask.png',
  'mask__bead__celadon-crackle__holed': 'bead-celadon-crackle-hole-tint-128-mask.png',
  'mask__bead__celadon-crackle__holeless': 'bead-celadon-crackle-holeless-tint-128-mask.png',
  'mask__bead__amber-beeswax__holed': 'bead-amber-beeswax-hole-tint-128-mask.png',
  'mask__bead__amber-beeswax__holeless': 'bead-amber-beeswax-holeless-tint-128-mask.png',
};

/** mask 纹理注册表（mask 逻辑 id → 可 drawImage 的 ImageBitmap）。 */
const maskRegistry = new Map<string, object>();
/** 装配读数（供 HUD / 控制台；⛔ 非热路径）。 */
const tintStats = {
  loaded: 0,
  ready: false,
  failed: [] as string[],
  prewarmed: 0,
  prewarmMs: 0,
  /** 活体读数：每帧刷新（`stats` 是 cache 的机械计数）。 */
  refresh() {
    const st = tintCache.stats;
    this.misses = st.misses;
    this.evictions = st.evictions;
    this.errors = st.errors;
    this.sprites = st.sprites;
  },
  misses: 0,
  evictions: 0,
  errors: 0,
  sprites: 0,
};

const maskSource = { get: (id: string): object | undefined => maskRegistry.get(id) };
/**
 * `[WXG-T-280]` 主菜单位图注册表（`MENU_TEXTURES` 逻辑 id → 解码后的 `<img>`）。
 * 可用性腿由 {@link setMenuBitmapResolver} 在**全部 settle 后**才注入（同 mask 判例 ⇒ 不半程 pop）；
 * ⛔ 本表只管像素，「画哪」的几何全在视图锚定档（单一真源）。
 */
const menuRegistry = new Map<string, object>();
const MENU_URL_PREFIX = '/menu-assets/';
/** textureId → 定稿文件名（真源 = `design/art/final/assets/menu/`，经 serve-harness 白名单映射）。
 * 格式口径：**一律 PNG**（用户 2026-10-17 裁：小程序不支持 WebP；K-139）。本表原指 `.webp` 的 6 件已于
 * 2026-10-18 按「Cocos 投放件反推父本」判据改指 PNG（同名 PNG = 现役真源），待裁双版本清单见
 * `production/qa/webp-png-duality-20261018.md`。 */
const MENU_FILE: Readonly<Record<string, string>> = {
  // `[WXG-T-1061]` 未配 showcase 的大关（无 art/textureId，现三章皆然）跳过：⛔ 旧式产出死键 `undefined` ⇒ 每帧 404。
  ...Object.fromEntries(OPEN_ARCS.filter((t) => t.textureId !== undefined && t.art !== undefined).map((t) => [t.textureId, `/level-assets/${t.art}.png`])),
  // `[WXG-T-587]` 只剩 v2 件：招牌（板体 549×295 + 绳，正本 1098×722 @2x）/ 开始钮 / 翻页钮 /
  // 通关章。v1 的 logo / cta / plate / caseFrame / btnArrow / iconArrow* / iconCoin|Stamina 已删键出包。
  [MENU_TEXTURES.signboard]: 'background/ui_menu_signboard_figma@2x.png',
  [MENU_TEXTURES.ctaV2]: 'buttons/ui_btn_start_normal@2x.png',
  // `[WXG-T-585]` v2 开始钮（整枚 756×358 @2x ⇒ 378×179，「开始」已烘进图）。
  [MENU_TEXTURES.btnCircle]: 'buttons/ui_btn_circle_normal@2x.png',
  [MENU_TEXTURES.iconSettings]: 'icons/ui_icon_settings@2x.png',
  [MENU_TEXTURES.iconGallery]: 'icons/ui_icon_gallery@2x.png',
  // `[主界面边侧重排 v3]` 公告圆钮图标 = 已恢复入包的 `ui_icon_sound`（扩音喇叭，与设置同款圆底配置）。
  [MENU_TEXTURES.iconSound]: 'icons/ui_icon_sound@2x.png',
  [MENU_TEXTURES.iconCalendar]: 'icons/ui_icon_calendar@2x.png',
  // `[WXG-T-949]` 结算面板新版四件（Figma `过关结算 269:44`，2026-11-15）。
  [MENU_TEXTURES.clearPanelBoard]: 'clear/ui_clear_panel_board@2x.png',
  [MENU_TEXTURES.clearStar]: 'clear/ui_clear_star@2x.png',
  // `[2026-11-20]` 双钮背景改九宫格件（端帽见 `CLEAR_NEXT_SLICE` / `CLEAR_MENU_SLICE`；派生 = design/ai-workflows/derive-clear-btn-9slice.py）。
  [MENU_TEXTURES.clearNextBtn]: 'clear/ui_btn_clear_next_9s@2x.png',
  [MENU_TEXTURES.clearMenuBtn]: 'clear/ui_btn_clear_menu_9s@2x.png',
  // `[WXG-T-938]` 设置弹窗按钮：选关「关闭」烘图（`detail/ui_level_select_close@2x`）派生的无字厚木 9-slice。
  [MENU_TEXTURES.btnSettings]: 'buttons/ui_btn_settings_9s@2x.png',
  // `[WXG-T-1337]` 主菜单侧钮族厚木切图（无字单张，320×216 @2x；按下态走程序化叠层）。
  [MENU_TEXTURES.btnSideWood]: 'buttons/ui_btn_side_wood_normal@2x.png',
  // 通用对话框关闭叉按钮（单张 108×108 @2x；按下态走程序化叠层）。
  [MENU_TEXTURES.btnDialogClose]: 'buttons/ui_btn_dialog_close@2x.png',
  // 橱窗左右翻页钮（Cocos `mainres/` 同源，经 `/mask-assets/` 回退根直读，零复制）。
  [MENU_TEXTURES.arrowBg]: '/mask-assets/ui_menu_arrow_bg.png',
  [MENU_TEXTURES.arrowIconLeft]: '/mask-assets/ui_menu_icon_arrow_left.png',
  [MENU_TEXTURES.arrowIconRight]: '/mask-assets/ui_menu_icon_arrow_right.png',
  // 设置项 cell（2026-11-14 Figma 原图导出；Cocos 未注册 ⇒ 缺图腿）
  [MENU_TEXTURES.settingsIconMusic]: 'settings/icons/ui_icon_music@2x.png',
  [MENU_TEXTURES.settingsIconSound]: 'settings/icons/ui_icon_sound_settings@2x.png',
  [MENU_TEXTURES.settingsIconMotion]: 'settings/icons/ui_icon_motion@2x.png',
  [MENU_TEXTURES.settingsIconVibrate]: 'settings/icons/ui_icon_vibrate@2x.png',
  [MENU_TEXTURES.settingsToggleOn]: 'settings/toggles/ui_toggle_on@2x.png',
  [MENU_TEXTURES.settingsToggleOff]: 'settings/toggles/ui_toggle_off@2x.png',
  [MENU_TEXTURES.iconRank]: 'icons/ui_icon_rank@2x.png',
  [MENU_TEXTURES.iconSkins]: 'icons/ui_icon_skin@2x.png',
  // WXG-T-577：锁（Figma v2 切图，右/下补 1px 透明边到偶数尺寸）。
  // WXG-T-578：框 / 通关两键已删（源码零消费者，Cocos 两件一并出包）。
  [MENU_TEXTURES.lock]: 'badges/ui_menu_lock@2x.png',
  [MENU_TEXTURES.arcRing]: 'badges/ui_menu_frame@2x.png',
  // `[P0 静态温暖]` 左上光束（400×650 RGBA 白，alpha 承载提亮强度）；陶盆已随 WXG-T-1022 退场。
  [MENU_TEXTURES.beam]: 'ui_menu_beam.png',
  // `[WXG-T-585]` 甲案：Figma 整张扩图（用户手动导出后放此路径）。
  // 文件未到位时这里 404 ⇒ `menuBitmapReady(backdropFull)` 为 false ⇒ 自动回退三图/纯色，零回归。
  [MENU_TEXTURES.backdropFull]: 'background/ui_menu_backdrop@2x.png',
  // `[WXG-T-585]` v2 通关章 90×89.5。
  [MENU_TEXTURES.seal]: 'badges/ui_menu_seal@2x.png',
  // `[WXG-T-601]` 关卡详情道具行框图（正本 336² @4x ⇒ 84×84 设计尺度）。`[WXG-T-1019]`
  // 用户裁定「拆分共背景」：背景件 + 三件道具件两段 blit（环带单源化）。
  // 路径带 `/` 前缀 ⇒ `loadImage` 直取（serve-harness 白名单 `/powerup-assets/`）。
  [POWERUP_RESTORE_BASE_TILE]: '/powerup-assets/tiles/powerup_restore_base@4x.png',
  [POWERUP_TILE_TEXTURES.windowRestore]: '/powerup-assets/tiles/powerup_restore_icon_window@4x.png',
  [POWERUP_TILE_TEXTURES.randomRestore]: '/powerup-assets/tiles/powerup_restore_icon_random@4x.png',
  [POWERUP_TILE_TEXTURES.trayRestore]: '/powerup-assets/tiles/powerup_restore_icon_tray@4x.png',
  [ALL_POWERUP_TILE_TEXTURES.hourglass]: '/play-assets/ui_powerup_hourglass.png',
  // `[WXG-T-602]` 关卡详情四件（正本 `design/art/final/assets/detail/`，均 @2x）：木牌 1162×2088 /
  // 开始钮 652×308 / 实心星·空心星 116×120。缺任一件 ⇒ 该元素走同几何程序化回退。
  [LEVEL_DETAIL_TEXTURES.plaque]: '/detail-assets/ui_dialog_bg_tall@2x.png',
  [LEVEL_DETAIL_TEXTURES.start]: '/detail-assets/ui_detail_start@2x.png',
  [LEVEL_DETAIL_TEXTURES.starFilled]: '/detail-assets/ui_detail_star_filled@2x.png',
  [LEVEL_DETAIL_TEXTURES.starEmpty]: '/detail-assets/ui_detail_star_empty@2x.png',

  // `[WXG-T-1027]` 通用长背景 = 木牌图（与 plaque 同一件，独立键仅供选关容器走 UI 层）。
  [LEVEL_DETAIL_TEXTURES.dialogBg]: '/detail-assets/ui_dialog_bg_tall@2x.png',
  // `[WXG-T-609]` 橱窗面板（玻璃 + 射灯 + 圆台）；T-1025 曾被误改名为 ui_dialog_bg_tall，已还原。
  [LEVEL_DETAIL_TEXTURES.showcase]: '/detail-assets/ui_detail_showcase@2x.png',
  // `[WXG-T-610]` 选关弹窗稿面补件（Figma `159:3`）：九宫格背板 / 三态格底 / 双星 / 关闭按钮。
  [LEVEL_SELECT_TEXTURES.tray]: '/detail-assets/ui_level_select_tray@2x.png',
  // `[2026-11-20]` 用户裁定恢复 2 件：normal 格底（非当前格铺底）/ 稿面圆珠锁（替代灰珠阵）。
  // 与 Cocos 宿主 `beads-blit-carrier.ts` 登记同源；`cellCurrent` / `cellLocked` 仍出包。
  [LEVEL_SELECT_TEXTURES.cellNormal]: '/detail-assets/ui_level_select_cell_normal@2x.png',
  [LEVEL_SELECT_TEXTURES.lockImage]: '/detail-assets/ui_level_select_lock@2x.png',
  [LEVEL_SELECT_TEXTURES.starFilled]: '/detail-assets/ui_level_select_star_filled@2x.png',
  // `[WXG-T-611]` 编号牌背景（176:22）+ 锁定格图案（176:21 grid-image）。
  [LEVEL_SELECT_TEXTURES.brand]: '/detail-assets/ui_level_select_brand@2x.png',
  // `[WXG-T-614]` 倒计时结束弹窗三件（Figma `231:281` 抠图，@2x：木牌 1098×1172 /
  // 续时钮 852×308 / 重试钮 834×274）。缺任一件 ⇒ 该元素走同几何程序化回退。
  // `[2026-11-21]` 用户令通用化改名：plaque 件 → ui_dialog_bg_short@2x（对话框短背景）。
  [TIMEOUT_TEXTURES.plaque]: '/detail-assets/ui_dialog_bg_short@2x.png',
  [DIALOG_SHORT_TEXTURE]: '/detail-assets/ui_dialog_bg_short_compact@2x.png',
  [MENU_TEXTURES.btnConfirm9s]: '/detail-assets/ui_btn_confirm_9s@2x.png',
  [MENU_TEXTURES.btnCancel9s]: '/detail-assets/ui_btn_cancel_9s@2x.png',
  [MENU_TEXTURES.contentBox9s]: '/detail-assets/ui_content_box_9s@2x.png',
  [TIMEOUT_TEXTURES.continueBtn]: '/detail-assets/ui_timeout_continue@2x.png',
  // `[WXG-T-1246]` 对话框中间内容区轻量装饰 5 件（spec `beads-dialog-content-menu §3.2`；母版 = final/assets/detail/ @2x）。
  [DIALOG_CONTENT_TEXTURES.memorialSeal]: '/detail-assets/ui_memorial_seal@2x.png',
  [DIALOG_CONTENT_TEXTURES.dailyPouch]: '/detail-assets/ui_daily_pouch@2x.png',
  [DIALOG_CONTENT_TEXTURES.staminaHeartEmpty]: '/detail-assets/ui_stamina_heart_empty@2x.png',
  [DIALOG_CONTENT_TEXTURES.rankEmptyCat]: '/detail-assets/ui_rank_empty_cat@2x.png',
  [DIALOG_CONTENT_TEXTURES.adIcon]: '/detail-assets/ui_icon_ad@2x.png',
  // `[WXG-T-1247]` 包 2 对局侧轻量装饰 3 件（spec `beads-dialog-content-play §3.1`；母版 = final/assets/detail/ @2x）。
  [DIALOG_CONTENT_TEXTURES.clearBeadCoin]: '/detail-assets/ui_clear_bead_coin@2x.png',
  [DIALOG_CONTENT_TEXTURES.sprintNewBest]: '/detail-assets/ui_sprint_new_best@2x.png',
  [DIALOG_CONTENT_TEXTURES.finishLaurel]: '/detail-assets/ui_finish_laurel@2x.png',
  // `[WXG-T-1248]` 包 3 · P01 暂停方案 A 3 件（spec `beads-detail-pause-assist §3.2`；母版 = final/assets/detail/ @2x）。
  [DIALOG_CONTENT_TEXTURES.pauseResumeBg]: '/detail-assets/ui_pause_resume_bg@2x.png',
  [DIALOG_CONTENT_TEXTURES.pauseAssistBg]: '/detail-assets/ui_pause_assist_bg@2x.png',
  [DIALOG_CONTENT_TEXTURES.pausePlayIcon]: '/detail-assets/ui_pause_play_icon@2x.png',
  // `[WXG-T-1294 · spec §3.5 P2-1]` 包 D1/D2 暖木演出件（母版 = final/assets/play/）。
  [DIALOG_CONTENT_TEXTURES.newBestBadge]: '/play-assets/ui_badge_new_best.png',
  [DIALOG_CONTENT_TEXTURES.curtainLinen]: '/play-assets/ui_curtain_linen.png',
  // `[WXG-T-1443 · 版式 D Batch 2]` 展厅/印章册 5 件（母版 = final/assets/detail/ @2x）。
  [DIALOG_CONTENT_TEXTURES.galleryFrameCard]: '/detail-assets/ui_gallery_frame_card@2x.png',
  [DIALOG_CONTENT_TEXTURES.gallerySlotEmpty]: '/detail-assets/ui_gallery_slot_empty@2x.png',
  [DIALOG_CONTENT_TEXTURES.stampCardUnlocked9s]: '/detail-assets/ui_stamp_card_unlocked_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.stampCardLocked9s]: '/detail-assets/ui_stamp_card_locked_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.stampSealUnlocked]: '/detail-assets/ui_stamp_seal_unlocked@2x.png',
  // `[WXG-T-1446 · 版式 D 终稿还原]` 纪念卡胶囊与证书框 4 件（母版 = final/assets/detail/ @2x）。
  [DIALOG_CONTENT_TEXTURES.galleryPillActive9s]: '/detail-assets/ui_gallery_pill_active_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.galleryPillOwned9s]: '/detail-assets/ui_gallery_pill_owned_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.galleryPillDark9s]: '/detail-assets/ui_gallery_pill_dark_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.galleryCertPanel9s]: '/detail-assets/ui_gallery_cert_panel_9s@2x.png',
  // `[WXG-T-1446 · Nano Banana 3]` G04 竖版海报洞洞板底与燕尾金缎带 2 件（母版 = final/assets/detail/ @2x）。
  [DIALOG_CONTENT_TEXTURES.posterBgPegboard]: '/detail-assets/ui_poster_bg_pegboard@2x.png',
  [DIALOG_CONTENT_TEXTURES.posterRibbonGold]: '/detail-assets/ui_poster_ribbon_gold@2x.png',
  // 方案 D 对局页暖木作坊纹理（L2 染色底图改指 Cocos 同源 S=0.00 灰阶投放件；告急红为 L1 固定色保持母版）。
  [MENU_TEXTURES.trayOuter9s]: '/cocos-textures/detail/ui_tray_outer_9s.png',
  [MENU_TEXTURES.trayInner9s]: '/cocos-textures/detail/ui_tray_inner_9s.png',
  [MENU_TEXTURES.powerupCard9s]: '/cocos-textures/detail/ui_powerup_card_9s.png',
  [MENU_TEXTURES.hudTimerWood]: '/cocos-textures/detail/ui_hud_timer_wood.png',
  [MENU_TEXTURES.hudTimerUrgent]: '/detail-assets/ui_hud_timer_urgent@2x.png',
  // `[WXG-T-1424 · Wave2 9-slice]` 提示体系四件（三件 L2 染色件对齐 Cocos 同源灰阶投放件）。
  [MENU_TEXTURES.hintBubble9s]: '/cocos-textures/play_hint_bubble_9s.png',
  [MENU_TEXTURES.openingTag9s]: '/cocos-textures/play_opening_tag_9s.png',
  [MENU_TEXTURES.assistBadge9s]: '/cocos-textures/play_assist_badge_9s.png',
  [MENU_TEXTURES.lockedCapsule9s]: '/menu-assets/ui_locked_capsule_9s@2x.png',
  // 补登 Cocos BITMAP_ASSETS 已在册、harness 漏登的 4 件（含第 8 件 L2 灰阶染色资产 playBtn9s）。
  [MENU_TEXTURES.playBtn9s]: '/cocos-textures/detail/ui_play_btn_9s.png',
  [IRON_SWEEPER_TEXTURE]: '/cocos-textures/vfx_iron_sweeper.png',
  [MENU_TEXTURES.btnPagerPrev]: '/cocos-textures/detail/ui_btn_pager_prev.png',
  [MENU_TEXTURES.btnPagerNext]: '/cocos-textures/detail/ui_btn_pager_next.png',
  // 台面垫 V2.1 全量 18 张资产（与 Cocos `beads-blit-carrier.ts` 同源展开）。
  ...Object.fromEntries(TABLE_MAT_ASSET_ENTRIES.map((e) => [e.id, `/cocos-textures/${e.path}.png`])),
  // `[WXG-T-1428 · spec §3.2/§3.3]` v3 猫爪通知泡 + 连击 4 档牌面（最终切图在 `design/art/final/assets/`）。
  [MENU_TEXTURES.catPawBubble9s]: '/menu-assets/ui_cat_paw_bubble_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood]: '/play-assets/ui_combo_plaque_lv1_wood_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze]: '/play-assets/ui_combo_plaque_lv2_bronze_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold]: '/play-assets/ui_combo_plaque_lv3_gold_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten]: '/play-assets/ui_combo_plaque_lv4_molten_9s@2x.png',
  // `[v15 · Figma Sunburst]` 挑色盘一体式工具条 + 手作胡桃木镶金分豆碟。
  [DIALOG_CONTENT_TEXTURES.sieveDockBg9s]: '/play-assets/ui_sieve_dock_bg_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.sieveDockConfirm9s]: '/play-assets/ui_sieve_dock_confirm_9s@2x.png',
  [DIALOG_CONTENT_TEXTURES.sieveSortingDish]: '/play-assets/vfx_sieve_sorting_dish@2x.png',
  // `[WXG-T-1334 · P3-B2]` 咪豆双套 3 姿态（spec `beads-phase3-cat-stamps-prep-ui §3.1`）。
  [SHOP_CAT_TEXTURES.style2Sunbathe]: '/cat-assets/style2/cat_midou_sunbathe.png',
  [SHOP_CAT_TEXTURES.style2Nap]: '/cat-assets/style2/cat_midou_nap.png',
  [SHOP_CAT_TEXTURES.style2Pounce]: '/cat-assets/style2/cat_midou_pounce.png',
  [SHOP_CAT_TEXTURES.style5Sunbathe]: '/cat-assets/style5/cat_midou_sunbathe.png',
  [SHOP_CAT_TEXTURES.style5Nap]: '/cat-assets/style5/cat_midou_nap.png',
  [SHOP_CAT_TEXTURES.style5Pounce]: '/cat-assets/style5/cat_midou_pounce.png',
};
const tintCache = new TintSpriteCache(
  // 离屏 canvas 工厂（结构化注入 ⇒ framework/core 层 ⛔ 不碰 DOM，L2 合规）
  {
    createCanvas(w: number, h: number) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c as unknown as ReturnType<TintCanvasFactory['createCanvas']>;
    },
  },
  maskSource,
  // `ImageData` 是浏览器能力 ⇒ 宿主注入（framework ⛔ 不假设 lib.dom）
  {
    createImageData: (w: number, h: number) => new ImageData(w, h),
    // ⚠ 实测结论（2026-10-03 A/B 截图，见 temp/tint-wiring/sim-flip.mjs）：
    // **不预镜像** 才是对的 —— `blit` 分支的翻转与帧级 y 翻转**相抵**（两翻 = 恒等），
    // 因此纹理须为**屏幕朝向**，而定稿 mask PNG 正是屏幕朝向。
    // 曾按「blit 会翻转 ⇒ 需预镜像」的推理加过 `flipY: true`，结果是**光影反了**（已回退）。
    // `?flip=1` 保留为反证开关。
    flipY: harnessParams.get('flip') === '1',
    // [WXG-T-254 / S5′-2] L0 底 tile：画布 = 格距 + 2×出血（33dp）、内容恒为格径 30dp 居中。
    // 与 Cocos 宿主同一式子、同一份 `composeMaskTile` ⇒ 两端字节相等（ADR-0030 DEC-3）。
    tileInnerPx: maskTileInnerPx(BEAD_PITCH + TILE_BLEED * 2),
  },
);
// `[WXG-T-280]` 取图注册表合并菜单位图（无 fx 的 blit 直走本表）；第三参 = nine-slice
// 烘面离屏工厂（CTA 预烘用；与 tintCache 工厂同一 DOM 能力，framework ⛔ 不碰 DOM）。
// `[WXG-T-566]` `?artGray` 用：大关作品 id 集合 + 灰化缓存（键 `id|gray`，只 3 档）。
const ARC_TEXTURE_IDS = new Set(OPEN_ARCS.map((t) => t.textureId));
const artGrayCache = new Map<string, HTMLCanvasElement>();
/** 同公式灰化一张已解码纹理（alpha 原样保留）；⛔ 只在 harness 侧，不进框架。 */
function grayArtTexture(id: string, img: HTMLImageElement, g: number): HTMLCanvasElement {
  const key = `${id}|${g}`;
  const hit = artGrayCache.get(key);
  if (hit !== undefined) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return canvas;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i]!;
    const gr = p[i + 1]!;
    const b = p[i + 2]!;
    const luma = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
    p[i] = r * (1 - g) + luma * g;
    p[i + 1] = gr * (1 - g) + luma * g;
    p[i + 2] = b * (1 - g) + luma * g;
  }
  ctx.putImageData(data, 0, 0);
  artGrayCache.set(key, canvas);
  return canvas;
}
const blitSource: TextureRegistry = {
  get: (id: string) => {
    const tex = menuRegistry.get(id) ?? maskRegistry.get(id);
    if (tex === undefined || artGray === undefined || !ARC_TEXTURE_IDS.has(id)) return tex;
    return grayArtTexture(id, tex as HTMLImageElement, artGray);
  },
};
// `CanvasLike` 是 resolver 模块内私有型 ⇒ 同 `TintCanvasFactory` 判例在宿主侧 `as unknown` 注入。
type NineSliceCanvasFactory = NonNullable<Parameters<typeof createTintBlitResolver>[2]>;
const createNineSliceCanvas: NineSliceCanvasFactory = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c as unknown as ReturnType<NineSliceCanvasFactory>;
};
const blitResolver = createTintBlitResolver(tintCache, blitSource, createNineSliceCanvas);

/**
 * 装 mask → 装 tint 运行时 → 预热 ⇒ 三步**串行**。
 *
 * ⛔ 运行时**在 mask 就绪之后才注入**（不是「先注入、边加载边生效」）：
 * 否则前几帧会「部分格走 tint、部分格跳过」= 观感 pop。加载失败 ⇒ 永不注入 ⇒ 恒矢量臂。
 */
if (isBeads && tintEnabled) {
  // ⛔ 不静默：整链失败也要在控制台留痕（否则「看起来没生效」无从排查）
  void loadMasks()
    .then(() => {
      if (tintStats.failed.length > 0) {
        console.warn('[tint] mask 加载失败 ⇒ tint 臂不注入（保持矢量臂）', tintStats.failed);
        return;
      }
      setBeadTintRuntime(createWhitelistBeadTintRuntime((maskId) =>
        maskRegistry.has(maskId) ? maskId : undefined,
      ));
      prewarmTint();
      console.info(
        `[tint] 已装配：${tintStats.loaded}/${MASK_IDS.length} mask · 预烘 ${tintStats.prewarmed} 条 ${tintStats.prewarmMs.toFixed(1)}ms`,
      );
    })
    .catch((err) => { tintStats.failed.push(String(err)); console.warn('[tint] 装配链异常', err); });
}

/**
 * `[WXG-T-280]` 主菜单位图接线（`?menu=off` ⇒ 不装配 ⇒ 菜单恒程序化腿）。
 * 单张失败只留控制台痕 ⇒ 该元素保持程序化（resolver 按 id 查存在性）。
 */
if (isBeads && harnessParams.get('menu') !== 'off') {
  void Promise.all(
    Object.entries(MENU_FILE).map(async ([id, file]) => {
      try {
        const img = await loadImage(file.startsWith('/') ? file : `${MENU_URL_PREFIX}${file}`);
        if (img.naturalWidth === 0) throw new Error(`naturalWidth=0 (${file})`);
        menuRegistry.set(id, img as unknown as object);
      } catch (err) {
        console.warn('[menu] 位图加载失败 ⇒ 该腿保持程序化', id, file, err);
      }
    }),
  ).then(() => {
    setMenuBitmapResolver((textureId: string) => menuRegistry.has(textureId));
    setPosterTextureRegistry(blitSource);
    console.info(`[menu] 位图腿就绪：${menuRegistry.size}/${Object.keys(MENU_FILE).length}`);
  });
}

/**
 * 单张 mask 图加载（`<img>` + `decode()`；调用方 = 下面的 `loadMasks()`，按需求集逐张）。
 *
 * ## 为什么不用 `fetch` + `createImageBitmap`（2026-10-03 接线实测后改）
 *
 * 首版用 `fetch` → `blob` → `createImageBitmap`，在浏览器里**没生效且无从排查**（HUD 只显示
 * 「加载失败」，控制台无痕）。`Image` + `decode()` 是**最广兼容**的一条路（无 blob、无
 * `createImageBitmap` 依赖），失败时还有 `onerror` 兜底 ⇒ 失败必留痕。
 *
 * `decode()` 需要图片已在文档中（否则部分浏览器不发事件）⇒ 走 `Object.assign` 挂载。
 */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      // 部分浏览器要图片「在文档里」才 resolve decode()
      if (!img.isConnected) { Object.assign(document.body, img); }
      img.decode().then(() => resolve(img), () => resolve(img));
    };
    img.onerror = () => reject(new Error(`img load failed: ${url}`));
    img.src = url;
  });
}

/**
 * 按需求集（`MASK_IDS`，由档位宏派生）加载 mask。
 */
async function loadMasks(): Promise<void> {
  await Promise.all(MASK_IDS.map(async (id) => {
    const file = `${MASK_URL_PREFIX}${MASK_FILE[id.split('__v')[0]!]}`;
    try {
      const img = await loadImage(file);
      if (img.naturalWidth === 0) throw new Error(`naturalWidth=0 (${file})`);
      maskRegistry.set(id, img as unknown as object);
      tintStats.loaded += 1;
    } catch (err) {
      // ⛔ 不静默：加载失败会让 tint 臂「看起来没生效」，必须在 HUD + 控制台可见
      tintStats.failed.push(`${id}(${String(err)})`);
      console.warn('[tint] mask 加载失败', id, file, err);
    }
  }));
  await Promise.all(EXTRA_MASK_IDS.map(async (id) => {
    const file = `${MASK_URL_PREFIX}${MASK_FILE[id.split('__v')[0]!]}`;
    try {
      const img = await loadImage(file);
      if (img.naturalWidth > 0) maskRegistry.set(id, img as unknown as object);
    } catch {
      // 额外珠面纹理缺失时由 tintMaskId 回落矢量臂，不阻断主流程
    }
  }));
  tintStats.ready = true;
}

/**
 * 加载页预热（延后册 D8 / D10）：把「白名单 mask × 珠色集」在进盘前烘完 ⇒ 首帧零合成。
 * 预热能力是注入式设计**白送**的（直接调 resolver），⛔ 仓内无专用 prewarm API。
 * ⚠ 计时用宿主 `performance.now()` —— framework ⛔ 不碰时钟（时钟是宿主能力）。
 */
function prewarmTint(): void {
  const colors = DEMO_BEAD_INKS.hexes;
  // 底 tile 形态（`__tile`）与源 mask 共用一张资产 ⇒ 像素由 `TintSpriteCache` 派生，⛔ 不另发请求。
  // ⚠ **预热集只换不加**：预算 `2.5 MiB` ≈ 40 张 sprite（128²×4），色板上限 `BEAD_COLOR_MAX = 10`
  // ⇒ `[WXG-T-255]` 档位宏在册 `null` ⇒ 需求集 4 个 id ⇒「2 珠面 + 2 底 tile」= **40 张** = 预算顶格；
  // 宏钉住任一档时收到 2 个 id ⇒ 20 张（⛔ 不管哪态都不得反向加回来）。
  // 非-tile 格 mask 现在只剩「wrong 抖动那一格」会用（≤1 格 / ≤200ms），让它自然 miss。
  const ids: readonly string[] = MASK_IDS.filter((id) => id.indexOf('__bead__') >= 0).concat(
    MASK_IDS.filter((id) => id.indexOf('__grid__') >= 0).map((id) => id + MASK_TILE_SUFFIX),
  );
  const t0 = performance.now();
  let n = 0;
  for (const maskId of ids) {
    for (const c of colors) {
      const cmd: BlitCommand = { kind: 'blit', textureId: maskId, x: 0, y: 0, w: 0, h: 0, fx: tintFx(c) };
      if (blitResolver.resolve(cmd) !== undefined) n += 1;
    }
  }
  tintStats.prewarmMs = performance.now() - t0;
  tintStats.prewarmed = n;
}

const renderer = new Canvas2DRenderer(ctx, app.viewport, {
  pixelRatio: dpr,
  blitResolver,
});
const renderPipeline = new RenderPipeline({ target: renderer });
if (vfxOverlay) {
  renderPipeline.addPass({
    id: 'beads-vfx-overlay',
    afterDraw() {
      vfxOverlay.render(ctx, app.viewport, dpr);
    },
  });
}
app.setRenderer(renderPipeline);

/**
 * Match the canvas backing store to the window.
 *
 * Screen space is CSS px end-to-end (ADR-0011): the viewport is told the CSS
 * size, and `App.start()` re-fits it from `platform.getScreenSize()` — which is
 * CSS px on every host — so a pointer event's `clientX/clientY` maps straight
 * through. The extra resolution lives only in the backing store (`cssW * dpr`),
 * which `Canvas2DRenderer` absorbs via its `pixelRatio`; DPR never reaches the
 * viewport or the input manager.
 */
function fitCanvas(): void {
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  const w = Math.max(1, Math.floor(cssW * dpr));
  const h = Math.max(1, Math.floor(cssH * dpr));

  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;

  app.resize(cssW, cssH);
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

// ────────────────────────────────────────────────────────────────── pointer

let lastPointerId = 0;

function pushPointer(event: PointerEvent, phase: 'down' | 'move' | 'up' | 'cancel'): void {
  if (isDialogPreview) return;
  lastPointerId = event.pointerId;
  // `clientX/clientY` are already CSS px — the exact screen space the viewport
  // fits to. Multiplying by DPR here was GAP-07: the input manager maps the
  // device-px value through a CSS-px viewport and lands off-board.
  app.input.push({
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    phase,
    time: performance.now(),
  });
}

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture?.(event.pointerId);
  pushPointer(event, 'down');
  event.preventDefault();
});

canvas.addEventListener('pointermove', (event) => {
  pushPointer(event, 'move');
});

canvas.addEventListener('pointerup', (event) => {
  pushPointer(event, 'up');
});

canvas.addEventListener('pointercancel', (event) => {
  pushPointer(event, 'cancel');
});

// Touch scrolling would fight the drag-to-move paddle.
canvas.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
canvas.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });

// ───────────────────────── keyboard: ←/→ move, Space acts (launch/retry/resume)

const held = new Set<string>();
/** Keyboard-driven paddle X, in design units. Independent of the pointer. */
let keyboardX = 375;

window.addEventListener('keydown', (event) => {
  // T-Fix-04：dialogPreview 模式下 beads 实例未 `app.start()`，键盘不得驱动玩法命令。
  if (isDialogPreview) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if (!isBeads) {
      held.add(event.key);
      event.preventDefault();
    }
    return;
  }
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    // Same intent as a tap, expressed through the public command API.
    if (isBeads) {
      switch (beads.phase) {
        case 'paused':
          beads.onResume();
          break;
        case 'game-over':
          beads.retryLevel();
          break;
        case 'finish':
          beads.restartRun();
          break;
        default:
          break;
      }
      return;
    }
    switch (breakout.phase) {
      case 'ready':
        breakout.launch();
        break;
      case 'game-over':
        breakout.retryLevel();
        break;
      case 'victory':
        breakout.restartRun();
        break;
      case 'paused':
        breakout.onResume();
        break;
      default:
        break;
    }
    return;
  }
  if (event.key === 'h' || event.key === 'H') {
    toggleHelp();
    return;
  }
  if (event.key >= '1' && event.key <= '5') {
    goToLevel(Number(event.key) - 1);
  }
});

window.addEventListener('keyup', (event) => {
  held.delete(event.key);
});

/** Feed held arrow keys into the paddle every frame. */
function applyKeyboard(dt: number): void {
  if (isBeads) return; // beads has no paddle — taps only
  const SPEED = 900; // design units per second
  let moved = false;
  if (held.has('ArrowLeft')) {
    keyboardX -= SPEED * dt;
    moved = true;
  }
  if (held.has('ArrowRight')) {
    keyboardX += SPEED * dt;
    moved = true;
  }
  if (moved) {
    breakout.movePaddleTo(keyboardX);
  } else {
    // Keep the keyboard cursor aligned with wherever the pointer left the paddle.
    keyboardX = breakout.paddle.x;
  }
  if (lastPointerId !== 0 && !app.input.isDown) lastPointerId = 0;
}

// ────────────────────────────────────────────────────────── debug HUD + buttons

function renderHud(): void {
  if (isBeads) {
    const s = beads.snapshot;
    const holding = s.traySlots.filter((t) => t.state !== 'free').length;
    const where =
      s.mode === 'sprint'
        ? `stage ${s.stageIndex + 1}`
        : `level ${s.levelIndex + 1}/${s.levelCount}`;
    const t = tintStats;
    const tintLine = tintEnabled
      ? (t.failed.length > 0
        ? ` · tint ⛔加载失败 ${t.failed.length}`
        : (t.ready
          ? ` · tint ${t.loaded}/4 mask · 预烘 ${t.prewarmed}/${t.prewarmMs.toFixed(1)}ms · miss ${t.misses} evict ${t.evictions} err ${t.errors}`
          : ' · tint 加载中…'))
      : ' · tint off';
    if (t.ready) t.refresh();
    const vfxLine = vfxOverlay
      ? (() => { const vs = vfxOverlay.getHudStats(); return ` · vfx T${vs.tier} ${vs.themeId} p=${vs.activeParticles} pool=${vs.poolInUse}`; })()
      : ' · vfx off';
    hud.textContent =
      `[beads] phase ${s.phase} · ${s.mode} · ${where} · ` +
      `${Math.ceil(s.remaining)}s${s.urgent ? ' !!!' : ''} · ` +
      `score ${s.score} · ×${s.multiplier} (streak ${s.streak}) · ` +
      `tray ${holding}/${s.traySlots.length}${s.trayExpanded ? '+扩展' : ''}` +
      tintLine + vfxLine;
    return;
  }
  const s = breakout.snapshot;
  hud.textContent =
    `phase ${s.phase}  ·  level ${s.levelIndex + 1}/${s.levelCount}  ·  ` +
    `score ${s.score}  ·  lives ${s.lives}  ·  combo ${s.combo} (×${s.multiplier})  ·  ` +
    `bricks ${s.remainingBricks}/${s.totalBricks}  ·  ball r${s.ballRadius}`;
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-level]')) {
  button.addEventListener('click', () => {
    goToLevel(Number(button.dataset['level']) - 1);
    canvas.focus();
  });
}

must<HTMLButtonElement>('#restart').addEventListener('click', () => {
  restartRun();
});

/**
 * 说明条开关（`H` 键 / 「说明」钮同一入口 / 默认收起）。
 *
 * `#help` 是 DOM 覆盖层、画在画布之上：`pointer-events:none` 只让点击穿透，**视觉照样盖住**。
 * 它常驻时占掉屏幕底部 54 css px，正压在 beads 主菜单 CTA / 好友榜热区的下沿 ⇒ 按钮的按下反馈
 * 与 Debug 触点探针（十字）画到那儿就被这层吃掉，看起来像「响应区域到这儿为止」。
 * 热区本身无误（实测点进去仍命中 `start` / `open-rank`）⇒ 修的是遮挡，⛔ 不动任何游戏几何。
 */
const helpPanel = must<HTMLDivElement>('#help');
function toggleHelp(): void {
  helpPanel.classList.toggle('show');
}
must<HTMLButtonElement>('#help-toggle').addEventListener('click', () => {
  toggleHelp();
  canvas.focus();
});

/**
 * Level/restart routing. The shell (beads) does not re-expose the play command
 * API — it is the frozen `Game`; harness dev buttons reach through to `play`.
 */
function goToLevel(index: number): void {
  if (isBeads) beads.goToLevel(index);
  else breakout.goToLevel(index);
}

function restartRun(): void {
  if (isBeads) beads.restartRun();
  else breakout.restartRun();
}

// ─────────────────────────────────────────────────────────────── frame driver

/**
 * The framework `App` owns its own rAF loop and calls `onRender` itself, so all
 * we add per frame is the keyboard steering and the HUD refresh.
 */
let lastFrame = performance.now();
function frame(): void {
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  applyKeyboard(dt);
  if (vfxOverlay) {
    const hadVfx = vfxOverlay.countInUse() > 0;
    vfxOverlay.tick(dt * 1000);
    const hasVfx = vfxOverlay.countInUse() > 0;
    // 光效活跃期间（含归零清屏帧）临时绕过 App.dirtyGate，保证 Harness 逐帧刷新光效；
    // 无光效时恢复 dirtyGate = true，零空闲重绘开销。
    app.dirtyGate = !(hadVfx || hasVfx);
  }
  renderHud();
  requestAnimationFrame(frame);
}

let dialogPreviewHandle: DialogPreviewHandle | undefined;
if (isDialogPreview) {
  dialogPreviewHandle = mountDialogTemplatePreview({
    canvas,
    viewport: app.viewport,
    renderPipeline,
    menuRegistry,
    initialPreset: dialogPreviewParam,
    showChrome: harnessParams.get('chrome') !== '0',
  });
} else {
  app.start();

  // Sprint entry: ?game=beads&mode=sprint boots straight into the endless ladder.
  if (isBeads && new URLSearchParams(harnessQuery).get('mode') === 'sprint') {
    beads.startSprint();
  }

  // Debug 虚线轮廓：harness 里**默认开**（仅 dev 页面；游戏侧 `debugOutlines` 仍默认 false，不漏进真机/构建）。
  // 品红=固定 BEAD_PITCH 诊断参照、青=缩放 gridCell；`?dbg=off` 关；运行时亦可 `__beads.game.setDebugOutlines(b)`。
  if (isBeads && new URLSearchParams(harnessQuery).get('dbg') !== 'off') {
    beads.setDebugOutlines(true);
  }

  // DEBUG 性能覆层：`?dbg=info` 开（真机无 query，走暂停面板行 4 或运行时
  // `__beads.game.setDebugInfo(b)`；设置经 settings.debugInfo 持久化，跨重启保留）。
  // 注：`?dbg=off` 同时关掉两者；`?dbg=info` 单独给出 outlines+info 组合（dev 页面可接受）。
  if (isBeads && new URLSearchParams(harnessQuery).get('dbg') === 'info') {
    beads.setDebugInfo(true);
  }
}

{
  const skinParam = new URLSearchParams(harnessQuery).get('skin');
  if (isBeads && !isDialogPreview && skinParam) {
    (beads as unknown as { _settings?: { applySkin?: (id: string) => void } })._settings?.applySkin?.(skinParam);
  }
}

// `?zoom=N` 直接设相机倍率（跳过滑杆交互）⇒ headless 截图可按指定倍率出图。
// 用途：白线是**分数设备像素**相位现象（zoom × dpr × 窗口宽的函数），必须能定点复现才谈量化。
// 放在 `app.start()` 之后调用，避免首帧用旧 zoom 渲染一帧再跳变。
// T-Fix-04：dialogPreview 模式下 beads 未 `app.start()`，?zoom/?lift/?cue/?gldbg 全部隔离。
if (!isDialogPreview) {
  const z = Number(new URLSearchParams(harnessQuery).get('zoom'));
  if (Number.isFinite(z) && z > 0) beads.setZoomForDebug(z);
}

// `?lift=1` 自动选中第一颗错位珠 ⇒ **选中态在 headless 可达**。
// 起因（WXG-T-236 二轮）：抬起槽/影的观感问题必须**实际看图**判定，而 headless 点不了一颗珠
// ⇒ 此前所有「选中态」验证都只能靠命令流取数、无法看图。本参数是**测具**（dev-only，不进构建）。
// ⛔ 用 `selectBoardBead` 的返回值找错位格（不复制 `isMisplaced` 谓词，见 K-055 同型判例）。
if (isBeads && !isDialogPreview && new URLSearchParams(harnessQuery).get('lift') === '1') {
  const snap = beadsShell.play.snapshot;
  // `SnapshotCell` 无 row/col（按位置索引）⇒ 行列由 index 与 `gridCols` 派生。
  outer: for (let i = 0; i < snap.cells.length; i++) {
    const c = snap.cells[i]!;
    if (c.state !== 'filled' || c.beadColorIdx === c.colorIdx) continue; // 非错位 ⇒ 跳过
    if (beadsShell.play.selectBoardBead(Math.floor(i / snap.gridCols), i % snap.gridCols)) break outer;
  }
}

// [T-244 十八批] `?cue=jump|pulse|lock|off`：切「同色全部归位」提示的表达档（用户裁「几种方案都
// 实现出来对比」）——`jump` 逐列跳 / `pulse` 亮一档（默认）/ `lock` 常驻环 / `off` 全关（对照）。
// 四档看到的是**同一时机、同一参与集**，只换渲染通道 ⇒ 对比无需改代码。dev-only，真机无 query。
{
  const cue = new URLSearchParams(harnessQuery).get('cue');
  if (isBeads && !isDialogPreview && (cue === 'jump' || cue === 'pulse' || cue === 'lock' || cue === 'off')) {
    beads.setColorCueMode(cue);
  }
}



// TEMP-DEBUG（WXG-T-244 诊断 · dev-only 测具，不进构建）：组落座动画**只读**观测面板（`?gldbg=1`）。
//
// 用途（2026-10-04 用户报「还是没有变化」）：把「动画有没有被触发」变成**屏幕上的一行字**，不用猜。
// · 面板每帧显示：登记数/错峰序/登记格、托盘 holding 数、`filled` 逐帧增量、空格按色分布。
// · ⛔ 本面板**不改任何权威状态**：曾经的「R 键 / 加载 400ms 自动一键复现」（`__gldKick`）已于
//   二十一批整条删除（它直写 grid 造死盘，且让**开局自动播落珠动画**被误读成玩法缺陷——判据见
//   `knowledge/lessons/testing.md [K-094]`）。要测落珠一律走真链点击。
//
// ⛔ 若面板显示 `groupLand=0` ⟹ 入口条件没满足（单颗走 G1 单槽，见 `beads-game.ts:2809` 的
//   `if (groupSize > 1)`）；若 `groupLand>0` 但画面无变化 ⟹ 消费链（view-model.ts:984-987/1119）问题。
// T-Fix-04：dialogPreview 下 beads 未启动，GLD 整块（面板 DOM + rAF tick）不挂载。
const GLD =
  isBeads && !isDialogPreview && new URLSearchParams(harnessQuery).get('gldbg') === '1';
if (GLD) {
  const play = beadsShell.play;
  const box = document.createElement('div');
  box.id = 'gldbg';
  box.style.cssText =
    'position:fixed;left:4px;bottom:4px;z-index:99;font:11px/1.45 monospace;color:#7CFC7C;' +
    'background:rgba(0,0,0,.74);padding:6px 9px;white-space:pre;border-radius:6px;pointer-events:none';
  document.body.appendChild(box);
  // 【WXG-T-244 二十一批 · 用户裁定「直接删掉」】原 `__gldKick`（R 键 / 加载 400ms 自动触发）
  // 已裁。它给落珠动画造「3 个连通同色空格」的手法是直接对 grid 动手术：
  //   `grid.setBead(异色)`（**原珠就地销毁**）→ `grid.retrieve()`（**丢弃**，不入托盘）
  //   → `giveTrayBead(空格底色)×3`（**凭空造珠**）。
  // v2.0 供料关停（错位珠是唯一供料源）⇒ 净效果 = 某色 −3 / 另一色 +3，**任何合法玩法都补不回来**
  // ⇒ 造出死盘。实测复现（L00001）：目标 {1:2, 2:62, 3:64} → 注入后 {1:2, 2:59, 3:67}，
  // 与用户 2026-10-04 抓到的「盘面空格色 ≠ 托盘存珠色」同一签名（±3 = 本钩子的 trio 常量）。
  // 教训：**调试注入不得绕过玩法命令层写权威状态**；要造前置态就走 `retrieveBead` 等公开命令。
  let prevFilled = -1;
  const tick = (): void => {
    const s = play.snapshot;
    const holding = s.traySlots.filter((t) => t.state === 'holding').length;
    const filled = s.cells.filter((c) => c.state === 'filled').length;
    const dFilled = prevFilled < 0 ? 0 : filled - prevFilled;
    prevFilled = filled;
    box.textContent = [
      `gld  mode=${s.mode}`,
      `groupLand=${s.groupLandCount} elapsed=${s.groupLandElapsedMs.toFixed(0)}ms`,
      `steps=[${Array.from(s.groupLandSteps.slice(0, 4)).join(',')}]`,
      `cells=[${Array.from(s.groupLandRows.slice(0, 3)).map((r, k) => `${r},${s.groupLandCols[k]}`).join(' ')}]`,
      `托盘待用=${holding} filled=${filled}/${s.cells.length} Δ=${dFilled}`,
      // ★ 关键区分：Δfilled > 0 而 groupLand=0 ⟹ **珠落了但延迟队列没登记**（本批 bug）
      //   Δfilled = 0 ⟹ 珠压根没落（裁决层拒：无对色空格 / 点到满格 / 无托盘选中）
      dFilled > 0 && s.groupLandCount === 0 ? '⚠️ 落了珠但队列未登记' : '',
      // 空格按目标色分布：一眼看出「点哪个色能落座」
      `空格色=${(() => {
        const m = new Map<number, number>();
        for (const c of s.cells) if (c.state === 'empty' && c.colorIdx > 0) m.set(c.colorIdx, (m.get(c.colorIdx) ?? 0) + 1);
        return [...m.entries()].map(([k, v]) => `${k}×${v}`).join(' ') || '无';
      })()}`,
      // ★ 选中色 = **点选中的那颗**（`traySelected` 锚槽），⛔ 不是「全部 holding 槽」。
      //   首版抓 `state === 'holding'`（= 托盘待用珠，非选中）⟹ 点不同珠也显示同一色 = 误导。
      `选中色=${(() => {
        const idx = s.traySelected;
        if (idx < 0 || !s.traySlots[idx] || s.traySlots[idx]!.state === 'free') {
          return '无（先点托盘珠）';
        }
        const c = s.traySlots[idx]!.colorIdx;
        const em = new Set(
          s.cells.filter((x) => x.state === 'empty' && x.colorIdx > 0).map((x) => x.colorIdx),
        );
        return `${c}（槽${idx}） → ${em.has(c) ? '✅ 有对色空格可落' : '⛔ 无对色空格（点了会被拒）'}`;
      })()}`,
      // 托盘待用珠的颜色分布（判断「托盘里到底有几种色」；⛔ 与「选中色」区分开）
      `托盘色=${(() => {
        const m = new Map<number, number>();
        for (const t of s.traySlots) if (t.state !== 'free') m.set(t.colorIdx, (m.get(t.colorIdx) ?? 0) + 1);
        return [...m.entries()].map(([k, v]) => `${k}×${v}`).join(' ') || '无';
      })()}`,
    ].join('\n');
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

if (!isDialogPreview) requestAnimationFrame(frame);

/* [WXG-T-1075] `__motion` 与 `__WXG_DEV__` 由 MotionDiagPlugin / DevConsolePlugin 在 app.start() 时自动挂载。 */

// Expose for console poking during development.
Object.assign(window as unknown as Record<string, unknown>, {
  __breakout: { app, game: breakout, fitCanvas },
  __beads: {
    app, game: beads, shell: beadsShell, fitCanvas,
    // `[WXG-T-226]` tint 臂自诊断：控制台可读 `__beads.tint.stats` / `__beads.tint.registry`
    tint: { stats: tintStats, registry: maskRegistry, cache: tintCache, resolver: blitResolver },
    // `[WXG-T-280]` 菜单位图臂自诊断：`__beads.menu.registry`（textureId → img）。
    menu: { registry: menuRegistry, files: MENU_FILE },
    ...(vfxOverlay ? { vfx: vfxOverlay } : {}),
    ...(dialogPreviewHandle ? { dialogPreview: dialogPreviewHandle } : {}),
  },
});

// eslint-disable-next-line no-console
console.info(
  '%c wxgame harness ready ',
  'background:#4cc9f0;color:#0b1021;font-weight:bold',
  `\n  game: ${isBeads ? 'beads' : 'breakout'} · add ?game=beads to the URL to switch`,
  isBeads
    ? // Aligned with the implementation above (L138-152) and gdd/pause-settings.md §2.1
    // (single-channel pause: the HUD gear is the ONLY entry; there is no second one).
    // The previous text claimed "Space pauses/resumes", which was wrong twice over:
    // in `playing` the switch hits `default: break` (no pause), and in `paused`
    // `onResume()` is a deliberate no-op (WXG-T-055 D-04 — the panel button is the
    // only exit). WXG-T-082.
    '\n  tap a tray bead then a board cell · Space = retry (game-over) / restart (finish) · pause is gear-only'
    : '\n  ←/→ or drag to move · Space to launch/retry · 1–5 to jump levels',
  '\n  window.__breakout / window.__beads expose { app, game, fitCanvas }',
);
