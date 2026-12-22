/**
 * BeadsShell — the framework `Game` that the host actually drives (WXG-T-164
 * 批0，用户 2026-09-18 拍板①「B 壳双对象」). It composes two objects:
 *
 *   - `play` = {@link BeadsGame}  — the frozen in-run simulation, **unchanged**
 *     contract; the shell only wires its `onMenuRequest` hook and forwards frames.
 *   - `meta` = {@link MetaState}  — the out-of-run economy (stamina / signin /
 *     wallet), created at `init` from the injected storage + wall clock.
 *
 * Routing (ux-spec v1.7 §2 / §6.3；#1 · WXG-T-180 反转；EP12-S6 · WXG-T-269-S6 T-2A):
 *   - **首屏停主菜单**（原「启动直进玩法」红线已反转）：`initialScreen` 默认 `'menu'`；
 *     主菜单即「木框橱窗**作品墙**」（`menu-architecture.md §5.1/§5.4` 三条硬口径）：
 *     ① 主钮 = **当前关**；② 墙格 = **指定关**；③ **无第三入口**（`open-levels` 钮已从
 *     菜单布局摘除 = Q5①「入口隐藏、代码保留」⇒ `levels` overlay 仍在册，只是无菜单腿）。
 *   - 菜单入口 = 暂停面板次钮「回主菜单」→ `play` 的 `onMenuRequest` → {@link showMenu}；
 *   - 主菜单主钮「开始游戏」/ 选关点格：**开对应关**并扣 1 心（systems-index §3.14）。
 *     旧口径「有在途（`play.phase==='paused'`）→ 恢复、不扣心」**已随 WXG-T-165 反转作废**
 *     （v1.29：回主菜单 = 弃本局棋盘，关卡解锁进度保留）。
 *
 * 陈列序（2026-10-10 用户裁定 #2 · **退役 EP12-S6 DI 升序陈列**）：墙槽 `i` = 关卡索引 `i`（**配置文件
 * 顺序** = manifest `order` 升序 = 关号序），**不再按 DI 重排** ⇒ 陈列序 = 解锁序 = id 序，消除
 * 「首屏第一格（DI 最易但 id 靠后）被锁」的反直觉。难度递增改由**生成期门禁⑦**约束（新关按序追加、boss 殿后）。
 * `menu-projection.ts::rebuildWallSlots` 产出 **`slot → levelIndex` 恒等映射**（截断到 `WALL_CAPACITY`），绘制与命中
 * 两条腿仍只经映射取关索引；视图侧 `MetaButton` 只携带 `slot`。表是**一次性缓存**（失效键 = `play.levelCount`），
 * 每帧 `buildRenderModel` 只读引用 ⇒ 热路径零 sort / 零分配（`control-manifest §2`）。
 *
 * The wall clock is injected (`options.clock`) because `GameServices.platform`
 * exposes only `PlatformInfo` (no wallClock) — the framework stays untouched.
 *
 * 扣心语义（systems-index §3.14）：扣心时机 = 新局开局 / 重试。本 shell 在三处扣心——
 * 启动入玩法（{@link init}）、菜单→玩法（{@link startGame}）、以及玩法内 retry/restart
 * （经注入 play 的 `canStartRun` 闸门）。0 心重试被拒 → play 触发广告加心激励位
 * （§3.11 第二 live 位），发奖经 `onStaminaRefill` → {@link MetaState.grantAdHearts}
 * （§3.14 v1.80：固定 +`HEART_AD_GAIN`、日限 `HEART_AD_DAILY_LIMIT`）后重放。
 * 冲刺消耗不冻结（§3.14），故 sprint 重开不设门。
 */

import type { Game, GameServices, ModalPhase, RenderModelBuilder } from '@wxgame/framework';
import { FeatureRegistry, LOW_MEMORY_BAKE_BUDGET_BYTES, ModalLifecycle } from '@wxgame/framework';
import { createBeadsFeatures, type BeadsFeatureContext } from '../features/index.js';
import { ShellPerfProbe, TimingSampleRing, motionLine, formatStressLine, type StressSummary } from '../diagnostics/shell-perf-probe.js';
import {
    FACET4_STYLE_ID,
    BEAD_SIZE_DEFAULT,
    STAR_MAX,
    STAMINA_START_COST,
    PANEL_IN_MS,
    PANEL_OUT_MS,
    TAP_SLOP_CSS,
    REPLAY_SPEEDS,
    replayChromeLayout,
    type ReplayChromeLayout,
    type ReplaySafeMetrics,
    REPLAY_SEEK_HINT_MS,
    REPLAY_FX_SHIFT,
    BEAD_STYLE_PRICES_COINS,
    SKIN_PRICES_COINS,
    VFX_THEME_PRICES_COINS,
    beadStyleLabel,
    menuAnchors,
    isBossLevelId,
    POWERUP_BUY_PRICE_HOURGLASS,
    powerupBuyPrice,
    ALL_POWERUP_TYPES,
    POWERUP_MAX_LEVEL,
    setLiveDesignHeight,
    AUDIO_CLIP_BGM,
    AD_UNAVAILABLE_HINT,
    AD_UNAVAILABLE_HINT_MS,
    // `[WXG-T-1335 P3-C4]` 咪豆双套缺省档（壳层投影/海报出镜兜底）。
    SHOP_CAT_DEFAULT_STYLE_SET,
    type AllPowerupType,
    type MenuAnchors,
    type PowerupType,
    type ShopCatStyleSet,
} from '../config/tuning.js';
import { ARC_OPEN_MAX, ARCS, OPEN_ARCS } from '../config/arcs.js';
import {
    BEADS_AD_PLACEMENTS,
    BEADS_INTERSTITIAL_PLACEMENTS,
    isPlacementAdUsable,
} from '../config/ad-placements.js';
import {
  requestRewardedAd,
  fireShare,
  InterstitialPacer,
  emitIaaFunnel,
  emitIaaInterstitial,
  requestInterstitialAd,
} from './beads-game/effects-dispatch.js';
// `[WXG-T-1190 · TODO-MT-04]` 每日选图纯内核（壳层按日期键缓存投影，热路径零每帧重算）。
import { parseDateKeyYmd, pickDailyLevelIndex, evaluateStampUnlockIds, type StampEvalFacts } from '../systems/daily-challenge.js';
import {
    arcIndexOfLevel,
    MenuProjection,
} from './beads-game/menu-projection.js';
import { BeadsGame, type BeadsGameOptions } from './beads-game.js';
import { LEVELS, levelIdOf } from '../config/levels.js';
import { LEVEL_DETAIL_TIPS } from '../config/detail-tips.js';
import type { BeadsLevelRaw } from '../config/data-contract.js';
// 2026-10-10 #2：墙序改配置文件顺序（恒等），本文件不再按 DI 排序。
// `[WXG-T-1135]` 详情「双标签」只取 label：difficultyOf 不参与排序 / 分带。
import { difficultyOf } from './difficulty.js';
import { defaultPowerupInventory } from '../systems/powerup-inventory.js';
import { MetaState, ShopCatController, type ShopCatScenePhase } from './meta-state.js';
import type { PowerupLevels } from '../systems/powerup-upgrade.js';

/** `[WXG-T-1361 · T-Fix-02]` 模块级冻结空库存兜底（热路径零分配）。 */
const EMPTY_POWERUP_INVENTORY = Object.freeze(defaultPowerupInventory());
// `[WXG-T-1265]` 公告裁剪 / 远端开关纯函数 + 昵称清洗与长度上限。
import {
    BeadsCloudSyncController,
    isRemoteAnnouncementsEnabled,
    resolveEffectiveAnnouncements,
    visibleAnnouncements,
} from './cloud-sync.js';
import { META_SAVE_KEY, PLAYER_NICKNAME_MAX_LEN, sanitizeNickname } from './meta-save-schema.js';
import { SAVE_KEY } from './save-schema.js';
import { CRASH_KEY } from './crash-snapshot.js';
import type { AnnouncementEntry } from '../config/announcements.js';
import type {
    ApprenticeStudyView,
    DailyPrepViewData,
    DetailArtisanOrderView,
    GalleryModalTab,
    MetaAction,
    MetaBossState,
    MetaButton,
    MetaNoticeBubbleView,
    MetaOverlay,
    MetaViewData,
    SigninModalTab,
    SkinConfirmMode,
    SkinsTabKind,
    StampsViewData,
} from '../view/meta-types.js';
import {
    artisanOrderForLevel,
    clearApprenticeUnlockText,
    clearNextTeaserText,
} from '../systems/clear-panel.js';
// `[WXG-T-1360]` 学徒成长轨 + 渐进开启纯函数 / 单槽通知队列（零引擎 / 零 DOM）。
import {
    resolveApprenticeRank,
    type ApprenticeFacts,
    type ApprenticeRank,
} from '../systems/apprentice-track.js';
import {
    MetaNoticeQueue,
    resolveProgressiveUnlock,
    type GalleryRightTab,
    type MetaNotice,
    type ProgressiveUnlockFacts,
    type ProgressiveUnlockState,
} from '../systems/progressive-unlock.js';
import type { RankPanelAction, RankPanelView } from '../systems/rank-panel.js';
import { DEFAULT_SKIN_ID, registeredSkins } from '../config/skins/registry.js';
import { DEFAULT_VFX_THEME_ID, registeredVfxThemes } from '../config/vfx-themes.js';
import { isRegisteredStyleId, skinHallStyleIds } from '../config/bead-styles/registry.js';
import { MainMenuPresenter } from '../ui/main-menu-presenter.js';
import type { BeadsPalette } from '../view/palette.js';
import type { PausePanelAction } from '../systems/pause-panel.js';
import { importLatest, type HttpGet } from './level-import.js';
import { UiRoot } from '../ui/ui-root.js';
import type { UiDebugState, UiToastState } from '../ui/ui-host.js';
import type { ToastTone } from '../view/toast-view.js';
import type { PlayPanelName } from '../view/view-model.js';
import type { BeadsPhase } from './state.js';
import { PhaseRouteBinder, type PhaseModal, type ShellScreen } from '../ui/phase-route-binder.js';
// `[T-Fix-01]`：动效采样单源已下沉 `config/tuning/dialog`，避免 `game → view` 运行时依赖（`L6-direction`）。
import { DIALOG_MOTION, sampleDialogMotion, type MutableDialogMotionSample } from '../config/tuning/dialog.js';
// WXG-T-420 T9：对局页的视图绑定上移到组装层（Game 只出快照）。
import { renderPlayPage, renderPlayPanel } from '../ui/play-binding.js';
import {
    buildMetaModal,
    buildMetaView,
    hitTestMeta,
    inBox,
    setSkinOwnedResolver,
    setTableMatOwnedResolver,
    setVfxThemeOwnedResolver,
    settingsScrollLimit,
    settingsViewport,
    shrinkBeadBakeCache,
    skinsTotalPages,
} from '../ui/meta-binding.js';
import { ReplayRecorder } from '../replay/recorder.js';
// [WXG-T-1187] 海报导出管线（L6：`game/ → ui/ → view/` 单向；view 只取类型）。
import {
    exportPosterImage,
    sharePoster,
    type OffscreenCanvasFactory,
    type PosterExportResult,
} from '../ui/poster-export.js';
import type { PosterCardModel } from '../view/poster-view.js';
import type { ReplayRecording } from '../replay/recorder.js';
import { precomputeBotDemo } from '../replay/demo.js';
import { BotDriver } from '../bot/driver.js';
import { ReplayPlayer } from '../replay/player.js';
import { createReplayViewModel, replayEntryState, writeReplayViewModel, type ReplayViewModel } from '../replay/view-model.js';
import { hitReplayPage } from '../systems/replay-transport.js';
import { renderReplayBinding } from '../ui/replay-binding.js';

// #region module-constants-types 模块常量与类型
/**
 * `[WXG-T-440 / ADR-0033 边界②]` 面板路由名 → 相位（`PanelRouter.route` 的入参）。
 * `game-over` 的两副面孔（冲刺结算 / 失败面板）由 `PanelRouter` 自己按 `mode` 再分岔 ⇒ 这里同值。
 * `[WXG-T-1222]` 包 3：`'rank'` 不走相位分派（模态命中腿 = `BeadsGame.tapRankPanel`，见 panelTap）。
 */
const PANEL_PHASE: Readonly<Record<Exclude<PlayPanelName, 'rank'>, BeadsPhase>> = {
    pause: 'paused',
    clear: 'level-clear',
    fail: 'game-over',
    'sprint-settle': 'game-over',
    finish: 'finish',
};

/**
 * `[WXG-T-1109 / 1122]` 抬手后拖动读数在性能覆层上停留的渲染帧数（1800 帧 ≈ 60Hz 下 30 s）。
 *
 * 原为 600 帧（10 s）。T-1122 的真机实验需要「收起面板 → 拖动 → 再展开读那行」，10 s 连
 * 「抬手、点面板、抬头看」都不够一次（用户实测展开后那行已过期）⇒ 放宽到 30 s。
 * 结论行只在展开态可见，收起态拖得再对也读不到，所以留够时窗比省屏幕更重要。
 *
 * 仍不会永久顶掉 `pitch / LOD / beads` 那行 —— 30 s 后照旧让回。
 */
/** `[WXG-T-1109]` 诊断输出格式化已下沉 `diagnostics/shell-perf-probe.ts`，此处再导出保单测兼容。 */
export { motionLine };

/**
 * `[WXG-T-1360 · spec §2.6]` 回厅单槽通知已见位掩码（持久化 `BeadsMeta.seenNoticeMask`）：
 * bit 0..5 = 各功能开启；bit 6 = S12 印章横幅；bit 7 = 道具首赠；bit 8 = L09 展厅过渡泡。
 */
const NOTICE_BIT = Object.freeze({
    openGallery: 1 << 0,
    openSignin: 1 << 1,
    openSkins: 1 << 2,
    botDemo: 1 << 3,
    openRank: 1 << 4,
    openDaily: 1 << 5,
    s12Banner: 1 << 6,
    powerupFirstGift: 1 << 7,
    l09Transition: 1 << 8,
});

/** 学徒五阶「下一阶条件」文案（下标 = `ApprenticeRank` 0..4）。 */
const APPRENTICE_NEXT_GOAL: readonly string[] = Object.freeze([
    '下一阶：通关 L01',
    '下一阶：通关 L05 或 12★',
    '下一阶：通关 L13 或 32★',
    '下一阶：通关 L27 或 58★+Lv2',
    '已出师 · 定心印已交棒',
]);

/** 学徒各阶已享能力清单（与 `apprenticeFlowModifiers` 口径一致；下标 = 阶位）。 */
const APPRENTICE_PERKS_BY_RANK: readonly (readonly string[])[] = Object.freeze([
    Object.freeze(['基础提示陪伴']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗', '寻珠指路已开启']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗', '寻珠指路已开启', '寻珠更快 · 中盘更从容']),
    Object.freeze(['基础提示陪伴', '残局提示延长至 6 颗', '寻珠指路已开启', '寻珠更快 · 中盘更从容', '出师满配已开启']),
]);

/**
 * `[WXG-T-1163]` 真机压测抄录控制柄（`globalThis.__ux04`，仅 `debugAllowed` 挂载）：
 * 无日志通道时用 Console/注入面板直接 start/stop 并抄单行读数。
 */
export interface Ux04Handle {
    start(tag?: string): void;
    stop(): StressSummary | null;
    report(): StressSummary | null;
    line(): string;
}

/**
 * `[WXG-T-1180]` LV-04 倒计时校准样本抄录柄（`globalThis.__lv04`，仅 `debugAllowed` 挂载）：
 * `rows()` 输出 JSONL 供真机采集规程逐行回填 `production/qa/beads/timing-samples.jsonl`。
 */
export interface Lv04Handle {
    rows(): string;
    count(): number;
    clear(): void;
}

/** `[WXG-T-1365]` 真机清档 debug 腿结果（调用后需重启小程序进入 L01 清档首启帧）。 */
export interface ResetSaveResult {
    readonly ok: boolean;
    readonly cloud: boolean;
    readonly cleared: readonly string[];
}

/** `[WXG-T-1365]` 真机清档控制柄（`globalThis.__resetSave`，仅 `debugAllowed` 挂载）。 */
export type ResetSaveHandle = () => Promise<ResetSaveResult>;

/** UI-42：屏幕相位 / 覆盖层改由 {@link PhaseRouteBinder} 的 Navigator 栈投影（本文件不持标志位）。 */
export type { ShellScreen };

/** beads-studio 在线导入配置（WXG-T-179 调试用；不传 ⇒ 菜单不画入口）。 */
export interface StudioImportOptions {
    /** 服务基址，如 `http://192.168.1.20:8787`（微信正式环境需 https + 合法域名；开发/体验版可勾不校验）。 */
    readonly baseUrl: string;
    /** 平台 HTTP 通道（微信 = `wx.request` 包装；harness/Node = fetch）；缺省用全局 fetch。 */
    readonly get?: HttpGet;
}

/**
 * `[WXG-T-1265]` 宿主文本输入入参（spec §3.3）：壳 ⛔ 直用 `wx`/`window`（L2/L3），
 * 键盘 / 输入框由宿主注入的回调承载；未注入 ⇒ 昵称行点击无操作不抛错。
 */
export interface TextInputPromptOptions {
    readonly title: string;
    readonly defaultValue: string;
    readonly maxLength: number;
}
export type TextInputPrompt = (opts: TextInputPromptOptions) => Promise<string | null>;

/** `[WXG-T-1265]` 昵称提交结果（`submitNickname` 状态机返回值，spec §3.3）。 */
export interface NicknameSubmitResult {
    readonly status: 'saved' | 'rejected' | 'cancelled' | 'empty' | 'busy';
    readonly nickname: string;
    readonly fallback?: boolean;
    readonly reason?: string;
}

export interface BeadsShellOptions {
    /** wallClock ms source (host-injected; `() => Date.now()` in production). */
    readonly clock: () => number;
    /** Forwarded to the inner {@link BeadsGame} (tuning/levels/saveKey/…). */
    readonly play?: BeadsGameOptions;
    readonly palette?: BeadsPalette;
    /** Overridable meta sidecar key so tests get isolated storage. */
    readonly metaKey?: string;
    /** Boot screen. Default `'menu'`（#1 首屏停主菜单；harness/tests 可传 `'play'` 直进玩法）。 */
    readonly initialScreen?: ShellScreen;
    /** 在线导入（beads-studio）；仅调试 / 开发期传。 */
    readonly studio?: StudioImportOptions;
    /** [WXG-T-1187] 离屏画布工厂（宿主注入；缺省 ⇒ 海报导出恒走静态兜底轨）。 */
    readonly createOffscreenCanvas?: OffscreenCanvasFactory;
    /** [WXG-T-1187] 海报导出结果回调（harness 下载 / 日志；壳层不解释载荷）。 */
    readonly onPosterExported?: (result: PosterExportResult) => void;
    /**
     * `[WXG-T-1265]` 宿主文本输入注入（微信 `wx.showKeyboard` 薄封装 / 浏览器 `window.prompt`）；
     * 缺省 ⇒ 设置弹窗「玩家昵称」行点击无操作（不抛错）。
     */
    readonly promptTextInput?: TextInputPrompt;
    /**
     * `[WXG-T-1265]` `wechat.msgSecCheck` 超时竞速毫秒（默认 `3000`；仅正有限数生效，
     * 其余取值 ⇒ 回落默认，fail-open 纪律见 `submitNickname`）。
     */
    readonly secCheckTimeoutMs?: number;
    /**
     * `[WXG-T-1360 · spec §2.1 Q2=A]` 渐进 UI 总开关：**默认 `false`**（走 `legacyFullUnlock: true`，
     * 主界面 12 钮全开 / 展厅右页签恒 `'stamps'` / 道具栏可见 / 局内引导关闭 / L01–L03 照旧扣体力），
     * 仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与专项测试显式传 `true`。
     */
    readonly progressiveUnlock?: boolean;
    /**
     * `[WXG-T-1361 · B3=A]` 4 槽道具栏 + 库存消费/迁移/首赠开关：**默认 `false`**
     * （保既有壳层单测与 3 槽金样零漂移）；仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与专项测试显式传 `true`。
     */
    readonly hourglassSlotEnabled?: boolean;
    /**
     * `[WXG-T-1362 · spec §2.4]` 道具 Lv1–Lv3 升级 UI + 毕业灵光盘框光韵开关：**默认 `false`**
     * （保存量壳层单测、3 页签装扮馆与金样零漂移）；仅 `BeadsBootstrap.ts`、`dev/harness/main.ts` 与专项测试显式传 `true`。
     */
    readonly powerupUpgradeEnabled?: boolean;
}
// #endregion

// #region class-fields BeadsShell 字段声明
export class BeadsShell implements Game {
    readonly id = 'beads';
    /** The frozen in-run game — public so the harness/tests reach its command API. */
    readonly play: BeadsGame;
    /**
     * UI 令牌实例（EP12-S8 起为 **getter**：直读 `play.palette` ⇒ 换肤后两屏同帧一致；
     * 此前是构造期独立常量，菜单与玩法侧可能各持一份——换肤会暴露该漂移，故收编单源）。
     */
    get palette(): BeadsPalette {
        return this.play.palette;
    }
    /** Created at {@link init} (needs services.storage). Undefined before then. */
    meta?: MetaState;

    private _services?: GameServices;
    /**
     * EP15-S3 录制器（ADR-0038 DEC-3）：壳层持有生命周期；种子 = 开局时
     * `services.rng.state` 快照（DEC-6）。回放入口在 S4 消费 `lastRecording`。
     */
    private readonly _replay = new ReplayRecorder({ seed: () => this._services?.rng.state ?? 0 });
    /** EP15-S2 托管驱动（仅壳层持有；内核 ⛔ 不依赖 bot）。 */
    // `[WXG-T-1248]` 活托管 = 保星档（`starGuarantee: true` 动态压缩步间稳过当前星级截止线；
    // demo.ts 录制腿独立实例不受影响）。归零后开启须重锁 ⇒ armed 门在驱动内自复位。
    private readonly _driver = new BotDriver({ starGuarantee: true });
    /** EP15-S4 回放会话（null = 不在回放页）。 */
    private _replayPlayer: ReplayPlayer | null = null;
    /** `[WXG-T-996]` 回放页转场（1 = 淡入 / -1 = 淡出 / 0 = 静息；时长复用 200/150）。 */
    private _replayFxDir: 1 | -1 | 0 = 0;
    private _replayFxT = 0;
    /** `[WXG-T-996]` seek 静态提示（「定位中…」）与剩余可见毫秒。 */
    private _replayHint = '';
    private _replayHintMs = 0;
    /** `[WXG-T-1342]` 进度条拖动 seek 状态（justDown 命中 seek 开启，抬起 / 离页 / 淡出结束）。 */
    private _replaySeeking = false;
    /** `[WXG-T-1342]` 动态布局指标复用写槽（热路径零分配）。 */
    private readonly _replayMetricsBuf: { hudDy: number; safeTop: number; capsuleBottom: number; safeBottom: number } = {
        hudDy: 0,
        safeTop: 0,
        capsuleBottom: 0,
        safeBottom: 0,
    };
    private _replayReturn: ShellScreen = 'play';
    private readonly _replayVm: ReplayViewModel = createReplayViewModel();
    /** `[WXG-T-1344]` 回放页模拟暂停面板（设置钮触发；与对局暂停面板同模版动效）。 */
    private readonly _replayPauseModal = new ModalLifecycle();
    /** `[WXG-T-1344]` 打开暂停面板前是否在播放（「继续」仅在此前在播时恢复播放）。 */
    private _replayPauseWasPlaying = false;
    private readonly _clock: () => number;
    private readonly _saveKey?: string;
    private readonly _metaKey?: string;
    /** `[WXG-T-1360 · spec §2.1]` 渐进 UI 总开关（默认 `false` ⇒ legacyFullUnlock）。 */
    private readonly _progressiveUnlock: boolean;
    /** `[WXG-T-1361 · B3=A]` 4 槽道具栏与库存总装开关（默认 `false`）。 */
    private readonly _hourglassSlotEnabled: boolean;
    /** `[WXG-T-1362 · spec §2.4]` 道具升级 UI + 毕业灵光光韵总装开关（默认 `false`）。 */
    private readonly _powerupUpgradeEnabled: boolean;
    /** `[WXG-T-1360]` 回厅全局单槽通知队列（每次回厅最多出队 1 条）。 */
    private readonly _noticeQueue = new MetaNoticeQueue<MetaNotice>();
    /** `[WXG-T-1360]` 当前展示中的通知气泡（`null` = 无）。 */
    private _noticeActive: MetaNoticeBubbleView | null = null;
    /** `[WXG-T-1360]` 渐进开启矩阵缓存（事件腿重算；热路径只读引用）。 */
    private _unlockFlags: ProgressiveUnlockState | undefined;
    private _unlockDirty = true;
    /** `[WXG-T-1360]` 学徒阶位 / 研习投影 / 展厅右页签 / L09 过渡泡。 */
    private _apprenticeRank: ApprenticeRank = 0;
    private _s12HandedOff = false;
    private _apprenticeStudy: ApprenticeStudyView | null = null;
    private _galleryRightTab: GalleryRightTab = 'stamps';
    private _stampsUnlocked = false;
    private _showL09Bubble = false;
    private _apprenticeSummaryBadge = '';
    /** `[WXG-T-1360]` 会话级渐进事实累计（道具使用 / A00 开局失败）。 */
    private _usedPowerupCount = 0;
    private _failedInArc0Opening = false;
    private _serverClockOffsetMs = 0;
    private _cloudSync: BeadsCloudSyncController | null = null;
    /** `[WXG-T-1202]` 远端公告/开关快照（`onAnnouncementsUpdated`/`onRemoteConfigUpdated` 写入）。 */
    private _remoteAnnouncements: readonly AnnouncementEntry[] = [];
    private _remoteConfig: Readonly<Record<string, unknown>> = {};
    private _disposed = false;
    /**
     * `[WXG-T-1265]` 公告裁剪缓存（spec §3.3）：仅在 `init` 与 `onAnnouncementsUpdated` 回调
     * 经 `visibleAnnouncements(...)` 刷新一次；`_metaViewData` 每帧只赋值引用（热路径零分配）。
     */
    private _cachedVisibleAnnouncements: readonly AnnouncementEntry[] = [];
    /** `[WXG-T-1265]` 宿主文本输入回调（缺省 ⇒ 昵称行点击无操作）。 */
    private readonly _promptTextInput?: TextInputPrompt;
    /** `[WXG-T-1265]` `msgSecCheck` 超时竞速毫秒（默认 3000，仅正有限数生效）。 */
    private readonly _secCheckTimeoutMs: number;
    /** `[WXG-T-1265]` 昵称提交防重入门标（在途时再次调用 ⇒ `busy`，不重入云调用）。 */
    private _nicknameBusy = false;
    /** `[T-Fix-03]` 昵称编辑腿防重入（prompt 在途时再点 ⇒ 不拉第二把键盘）。 */
    private _nicknamePrompting = false;
    /**
     * `[WXG-T-1220]` 包 2：菜单侧弹窗共享的 **Q 弹开合时钟**（取代 WXG-T-314 仅驱选关页的
     * `_pageFxDir/_pageFxT`）：10 个菜单弹窗打开同播 200ms 弹入，`levels` 关闭播 150ms 弹出，
     * 其余 9 个弹窗仍同帧出栈（业务单测同步关闭契约零回归）。遮罩渐变乘子与面板动效同源。
     * ⛔ 不用墙钟 ⇒ 固定步进可测、金样本恒等（旧口径保留）。
     */
    private readonly _menuModal = new ModalLifecycle();
    /** `levels` 弹出在途门标：退场终点才 `_phase.close()` + 发关闭事件（期间命中仍归页）。 */
    private _closingLevels = false;
    /** `[WXG-T-1343]` 选关弹窗用途：`'play'` = 选关进玩法（常态）；`'demo'` = 看演示选关（详情 CTA「看演示」→ 该关机器人演示）。 */
    private _levelsPurpose: 'play' | 'demo' = 'play';
    /** 遮罩渐变采样复用写槽（热路径零分配）。 */
    private readonly _menuMotionBuf: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };
    /** `[WXG-T-1222]` 包 3：对局 modal 路由遮罩采样复用写槽（热路径零分配）。 */
    private readonly _phaseMotionBuf: MutableDialogMotionSample = { scale: 1, alpha: 1, scrimAlphaMul: 1 };
    private readonly _studio?: StudioImportOptions;
    /** [WXG-T-1187] 海报离屏画布工厂与导出回调（宿主注入；缺省 = 兜底轨 / 无回调）。 */
    private readonly _createOffscreenCanvas?: OffscreenCanvasFactory;
    private readonly _onPosterExported?: (result: PosterExportResult) => void;
    /** 拉取在途门标（防连点重复导入）。 */
    private _studioBusy = false;
    /** `[WXG-T-1129 / E4]` 惰性性能与拖动卡顿探针（仅 `debugInfo` 开启时实例化，release 零开销）。 */
    private _perfProbe: ShellPerfProbe | null = null;
    /** `[WXG-T-1163]` 压测抄录控制柄（仅 `debugAllowed` 挂载；`dispose` 时若仍指向本实例则清除）。 */
    private _ux04: Ux04Handle | null = null;
    /** `[WXG-T-1180]` LV-04 样本抄录柄（同 `__ux04` 判例：仅调试许可挂载，dispose 对称清除）。 */
    private _lv04: Lv04Handle | null = null;
    /** `[WXG-T-1365]` 真机清档 debug 柄（仅 `debugAllowed` 挂载；dispose 对称清除）。 */
    private _resetSave: ResetSaveHandle | null = null;
    private readonly _features = new FeatureRegistry<BeadsFeatureContext>();
    /**
     * 陈列序基准表引用：与 {@link BeadsGame} 构造式 `options.levels ?? LEVELS` **逐字同表达式**
     * ⇒ shell 与 play 读同一张关表（宿主传自定义关表时也不漂移），且**只在构造期取一次**。
     * ⛔ 不向 play 要关表（`_levels` 是 play 私有面，本批不扩其契约）。
     */
    private readonly _wallBaseLevels: readonly BeadsLevelRaw[];
    /**
     * `[WXG-T-1193 · TODO-11]` 菜单投影服务对象（墙表/门票/走马灯三组缓存与归约下沉
     * `beads-game/menu-projection.ts::MenuProjection`）；构造期接 `play`/`_viewData`，
     * 壳内只留路由与扣心闸门消费其返回值。
     */
    private readonly _proj: MenuProjection;
    /** Scratch pointer for screen→design (never retained), same as BeadsGame. */
    private readonly _pointer = { x: 0, y: 0 };
    /** `[WXG-T-445]` Debug 触点探针：最近一次**按下帧**的判定点与命中的钮 id（仅 Debug 开时外发）。 */
    private _tapTrace: { x: number; y: number; label: string } | undefined;
    /** Reused view-data object — buildRenderModel must not allocate (热路径零分配). */
    private readonly _viewData = {
        stamina: 0,
        staminaMax: 0,
        heartAdsLeft: 0,
        heartAdUsable: true,
        staminaNextRegenSec: 0,
        coins: 0,
        overlay: 'none' as MetaOverlay,
        signinDay: 0,
        /**
         * `[WXG-T-280]` 逐机菜单锚（落地单 §2）：**init 算定一次 ⇒ 全程不改**（顶栏避让已并入链内 `bt`）；
         * 绘制腿（`buildMetaView`）与命中腿（`_dispatchMetaTap`）**共读同一引用**（几何缓存键）。
         * 未 `init`（单测直构 shell）⇒ `undefined` ⇒ 视图走模块级兜底锚定档（锚定档唯一，⛔ 无第二套几何）。
         */
        anchors: undefined as MenuAnchors | undefined,
        canClaim: false,
        bgmMuted: false,
        debugInfo: false,
        debugGuides: false,
        debugPlaytest: false,
        debugAllowed: true,
        // `[WXG-T-445]` Debug 触点探针（缺省无 ⇒ 渲染层零指令）。
        tapTrace: undefined as { x: number; y: number; label: string } | undefined,
        ghostSymbol: false,
        // [WXG-T-1151 DEC-2] 智能续选回显（默认开；运行期由 _metaViewData 从 getter 刷）。
        smartAutoSelect: true,
        sfxMuted: false,
        // `[WXG-T-470/471/472]` 批 1 派生投影字段（初始化占位，_metaViewData 运行期赋值）。
        totalStars: 0,
        clearedCount: 0,
        reduceMotion: false,
        largeText: false,
        vibrate: true,
        // EP11-S5 行4 两钮（初值 = 默认档，真实值每帧从 play getter 覆盖）。
        beadStyle: FACET4_STYLE_ID,
        beadSize: BEAD_SIZE_DEFAULT,
        // EP12-S8 行4 第三钮（初值 = 默认肤，真实值每帧从 play getter 覆盖）。
        skinId: DEFAULT_SKIN_ID,
        /** `[WXG-T-1357]` 光效托盘主题与 S12 良工 9 折券余额投影（每帧从 play / meta 覆写）。 */
        vfxThemeId: DEFAULT_VFX_THEME_ID as string,
        stampDiscountTickets: 0,
        /** `[WXG-T-314]` 选关页转场不透明度（`[WXG-T-1220]` 退役：恒 undefined，动效改走 `modalState`/`modalProgress`）。 */
        pageFade: undefined as number | undefined,
        /** `[WXG-T-1220]` 菜单弹窗 Q 弹相位/进度投影（每帧由 `_metaViewData` 覆写；无弹窗 = undefined）。 */
        modalState: undefined as ModalPhase | undefined,
        modalProgress: undefined as number | undefined,
        /** `[WXG-T-340]` 选关页空带大关名（每帧由 `_metaViewData` 按 `ARCS[页].title` 覆写）。 */
        chapterTitle: undefined as string | undefined,
        resumeLevelName: undefined as string | undefined,
        resumeRemainingSec: undefined as number | undefined,
        resumeIsSprint: false,
        levelCount: 0,
        currentLevelIndex: 0,
        maxUnlockedLevel: 1,
        starsByLevel: [] as readonly number[],
        // 陈列序映射（每帧只读引用；表由 _wallSlotsFor() 一次性缓存）。
        wallSlots: [] as readonly number[],
        // 槽位 → 关卡引用（T-2B 缩略聚合的 pattern 入口；与 wallSlots 同批缓存，每帧只读）。
        wallLevels: [] as readonly (BeadsLevelRaw | undefined)[],
        // `[WXG-T-1179]` 槽位 → 难/超难角标（与 wallSlots 同批缓存，每帧只读）。
        wallTierBadges: [] as readonly (string | undefined)[],
        // `[WXG-T-345]` S-4 只读告知件（由 `_refreshArcGate` 在非帧事件里写；⛔ 每帧算）。
        // 默认 = 首章口径（无阻断 ⇒ 章开、不建进度件）；⛔ 造 `0/0`。
        arcTicketOpen: true,
        // C 拍定「不创建」= `undefined`（⛔ 存 0/0）：门槛有值才表示该页有进度件。
        arcStarGot: undefined as number | undefined,
        arcStarNeed: undefined as number | undefined,
        // 走马灯 = 大关页（EP13-S4）：代表关 = 该大关解锁内第一个 0 星关（`[WXG-T-913]`，全通回落 boss），
        // 图 = `ARCS[页].textureId`；木牌关名 = 大关名（`carouselTitle`）。
        carouselLevel: undefined as BeadsLevelRaw | undefined,
        carouselTitle: undefined as string | undefined,
        carouselSeqLabel: undefined as string | undefined,
        carouselState: undefined as MetaBossState | undefined,
        // `[2026-11-20]` 橱窗展品 = 本大关 boss 关珠面缩略（纹理腿退场；空页 = undefined）。
        carouselArtLevel: undefined as BeadsLevelRaw | undefined,
        carouselPeerArtLevel: undefined as BeadsLevelRaw | undefined,
        // `[WXG-T-1006]` 展品上色进度（0..1，已通关小关 / 总小关；视图自下而上置灰）。
        carouselProgress: 0,
        carouselPeerProgress: 0,
        carouselDx: 0,
        carouselT: 0,
        carouselPeer: undefined as BeadsLevelRaw | undefined,
        carouselPeerTitle: undefined as string | undefined,
        carouselPeerSeqLabel: undefined as string | undefined,
        carouselPeerState: undefined as MetaBossState | undefined,
        carouselPeerSign: undefined as (-1 | 1) | undefined,
        carouselComingSoon: false,
        carouselPeerComingSoon: false,
        // [BD-62] 边界可见性（每帧由 `_metaViewData` 覆盖）。
        carouselFirst: false,
        carouselLast: false,
        // `[WXG-T-490]` 起点页口径（每帧由 `_metaViewData` 覆盖）：初值 = 起点页 ⇒ 主钮文案逐字不变。
        carouselOnStartPage: true,
        startLevelSeq: 0,
        studioEnabled: false,
        /** 按下态：`hitTestMeta` 返回的缓存钮引用（每帧由 `_readMenuInput` 覆盖，零分配）。 */
        pressed: null as MetaButton | null,
        /** `[WXG-T-935]` 设置可视窗滚动量（每帧由 `_metaViewData` 从同名字段投影）。 */
        settingsScroll: 0,
        /** `[WXG-T-432]` 好友榜面板视图（每帧由 `_metaViewData` 覆盖；关档 = undefined）。 */
        rank: undefined as RankPanelView | undefined,
        // `[WXG-T-601]` 关卡详情弹窗（选关卡卡 → 详情 → 开始）：详情目标关（-1 = 未开，
        // `pick-level` 置位 / `back`·`start-detail` 清零；level 引用每次置位时从
        // `_wallBaseLevels` 解析 —— 视图 ⛔ 自查关表）。
        detailLevelIndex: -1,
        detailLevel: undefined as BeadsLevelRaw | undefined,
        /** `[WXG-T-602]` 详情副标题用大关名（`pick-level` 时按 `ARCS[levelsArc].title` 投影）。 */
        detailChapterTitle: undefined as string | undefined,
        /** `[WXG-T-1135]` 详情双标签的难度文案（`difficultyOf().label`，色数口径）。 */
        detailTierLabel: undefined as string | undefined,
        /** `[WXG-T-1179]` 详情橱窗说明行的精确色数/总豆数（`difficultyOf().c/.n`，同批投影）。 */
        detailColorCount: undefined as number | undefined,
        detailBeadCount: undefined as number | undefined,
        /** `[WXG-T-1343]` 演示选关态（`pick-level` 时按 `_levelsPurpose` 投影；视图据此把 CTA 改「看演示」）。 */
        detailDemo: false,
        // `[WXG-T-1231]` 详情木牌匠人订单胶囊（仅该关已 3★ 且非演示入口时投影；零热区只读）。
        detailArtisanOrder: undefined as DetailArtisanOrderView | undefined,
        // `[WXG-T-1344]` 详情最底行随机教学提示（每次 `pick-level` 用 services.rng 抽一行投影）。
        detailTip: undefined as string | undefined,
        /** `[ux v1.57]` 装扮馆二次确认弹窗目标下标与模式。 */
        skinConfirmIndex: -1,
        skinConfirmMode: undefined as SkinConfirmMode | undefined,
        /** `[WXG-T-1331]` 装扮馆当前页签 / 页码（纯 UI 瞬态投影，缺省 `'bead-style'` / 0）。 */
        skinsTab: 'bead-style' as SkinsTabKind,
        skinsPage: 0,
        // `[WXG-T-1362]` 道具升级兼容门投影槽（缺省 `false` ⇒ 旧 3 页签零漂移）。
        powerupUpgradeEnabled: false,
        powerupLevels: undefined as PowerupLevels | undefined,
        powerupConfirmType: null as AllPowerupType | null,
        // `[WXG-T-1191]` 材质试用钮投影槽（`_metaViewData` 每帧就地覆写，零分配）。
        materialTrialAdsLeft: 0,
        trialBeadStyle: null as string | null,
        galleryArcIndex: 0,
        galleryArcCount: 0,
        galleryArcTitle: undefined as string | undefined,
        galleryArcCleared: 0,
        galleryArcTotal: 0,
        galleryTotalCleared: 0,
        galleryTotalLevels: 0,
        galleryTotalStars: 0,
        galleryMaxStars: 0,
        gallerySlots: [] as readonly number[],
        galleryLevels: [] as readonly (BeadsLevelRaw | undefined)[],
        galleryCardLevelIndex: -1,
        galleryCardLevel: undefined as BeadsLevelRaw | undefined,
        galleryCardChapterTitle: undefined as string | undefined,
        galleryCardSeq: 0,
        galleryCardTierLabel: undefined as string | undefined,
        galleryCardColorCount: 0,
        galleryCardBeadCount: 0,
        galleryCardBestStars: 0,
        galleryCardBestSettle: 0,
        galleryCardFirstClear: undefined as MetaViewData['galleryCardFirstClear'],
        galleryPreviewStyle: FACET4_STYLE_ID,
        galleryOwnedStyles: [] as readonly boolean[],
        galleryLockedHint: '',
        galleryShareHint: '',
        // `[WXG-T-1190]` 每日投影（初值 `null` = 无 meta；`_refreshDaily` 就地覆写缓存对象引用）。
        daily: null as MetaViewData['daily'],
        // `[WXG-T-1265]` 公告投影（`_cachedVisibleAnnouncements` 引用，每帧只读赋值，零分配）。
        announcements: [] as readonly AnnouncementEntry[],
        announcementsVisible: false,
        // `[WXG-T-1265]` 玩家昵称（每帧从 `meta.nickname` 投影；无 meta ⇒ 空串）。
        nickname: '',
        // `[WXG-T-1265]` 通用提示弹窗（reject 时一次性写入，视图只读）。
        noticeAlertTitle: '' as string,
        noticeAlertMessage: '' as string,
        // `[WXG-T-1335 · P3-C4]` 阶段 3 终装投影槽（`_metaViewData` 每帧就地覆写，零分配）。
        shopCat: undefined as MetaViewData['shopCat'],
        shopCatTimeSec: 0,
        catStyleSet: undefined as MetaViewData['catStyleSet'],
        signinTab: 'calendar' as SigninModalTab | undefined,
        dailyPrep: undefined as MetaViewData['dailyPrep'],
        galleryTab: 'wall' as GalleryModalTab,
        stamps: undefined as MetaViewData['stamps'],
        stampsPage: 0,
        // `[WXG-T-1360 · spec §2.3]` 渐进 UI 只读投影槽（缺省与旧版逐指令一致）。
        progressiveUnlock: false,
        unlockFlags: undefined as ProgressiveUnlockState | undefined,
        activeMetaNotice: null as MetaNoticeBubbleView | null,
        galleryRightTab: 'stamps' as GalleryRightTab,
        apprenticeStudy: null as ApprenticeStudyView | null,
        showL09StampsTransitionBubble: false,
        apprenticeSummaryBadge: '',
    };
    /**
     * `[WXG-T-1190 · TODO-MT-04]` 每日投影缓存（spec §3.5：壳层按日期键缓存，热路径零每帧
     * `pickDailyLevelIndex` / `difficultyOf`）。只在**跨日 / 重开菜单 / 开弹窗**时重算，
     * 平时每帧仅一次字符串比较；`_viewData.daily` 恒指本对象（就地覆写 ⇒ 零分配）。
     */
    private _dailyKey = '';
    private readonly _dailyCache = {
        dateKey: '',
        dateLabel: '',
        levelIndex: 0,
        level: undefined as BeadsLevelRaw | undefined,
        difficultyLabel: '',
        clearedToday: false,
        streak: 0,
        cycleDay: 0,
        bestScore: 0,
    };
    /** [WXG-T-1186] 展厅本地展示态与预分配缓冲（绝不写回游戏设置）。 */
    private _galleryArc = 0;
    /** `[WXG-T-1189 · TODO-MT-03]` 由展厅纪念卡进入的禅意局 ⇒ 退出时无缝回展厅（保留章节下标）。 */
    private _zenReturnToGallery = false;
    private _galleryPreviewStyle = FACET4_STYLE_ID;
    private readonly _gallerySlots = new Array<number>(9).fill(-1);
    private readonly _galleryLevels = new Array<BeadsLevelRaw | undefined>(9).fill(undefined);
    private readonly _galleryOwnedStyles = new Array<boolean>(4).fill(false);
    /** UI-40：走马灯页位 / 位移 / 吸附 / 玻璃手势全在 Presenter（本壳零走马灯字段）。 */
    private readonly _menu = new MainMenuPresenter();
    /**
     * **抬起提交门**（WXG-T-295 · `input-control §2.1` v2.13）：菜单 / overlay 上的按钮按下**只登记**
     * 命中的缓存钮（`metaLayout` 产出的同一对象引用），抬起帧重测热区、**id + slot 同者**才派发
     * ⇒ 拖出按钮 / 拖到别的钮上 / 从外面拖进来一律零响应。`null` = 无登记。
     * 比较走 id + slot 而非引用全等 ⇒ 就算布局表在按住期间重建（关表变长）也不会把钮吞掉。
     * 玻璃（走马灯卡）不登本门：它自己就是「按下→拖动→抬起」的手势体（`MainMenuPresenter`）。
     */
    private _menuPress: MetaButton | null = null;
    /** `[WXG-T-935]` 设置弹窗中间可视窗的已滚量（设计 px）；打开设置时归零，关闭后保留但不可见。 */
    private _settingsScroll = 0;
    /** `[WXG-T-1331]` 装扮馆纯 UI 瞬态：当前页签与页码（每帧投影至 `_viewData.skinsTab/skinsPage`）。 */
    private _skinsTab: SkinsTabKind = 'bead-style';
    private _skinsPage = 0;
    /**
     * `[WXG-T-1335 · P3-C4]` 咪豆控制器（spec §3.4）：`init` 建 meta 后实例化（rng 注入
     * `services.rng`，冷启离线时数由 `staminaAnchorMs` 推导）；⛔ 对局期不 tick（场景相位门）。
     */
    private _catCtrl: ShopCatController | null = null;
    /** `[WXG-T-1335 · P3-C4]` 菜单停留秒数（咪豆待机/气泡时序输入；进菜单腿不重置，纯相位驱动）。 */
    private _catTimeSec = 0;
    /** `[WXG-T-1335 · P3-C4]` 咪豆投影复用写槽（热路径零分配：每帧就地改字段后传 `project`）。 */
    private readonly _catProjArg = {
        canPetRewardToday: true,
        accessoryId: null as string | null,
        styleSet: SHOP_CAT_DEFAULT_STYLE_SET as ShopCatStyleSet,
    };
    /** `[WXG-T-1335 · P3-C4]` 签到弹窗双页签瞬态（打开弹窗时复位 `'calendar'`）。 */
    private _signinTab: SigninModalTab = 'calendar';
    /** `[WXG-T-1335 · P3-C4]` 每日备料单投影缓存（事件腿重算，每帧只读引用赋值）。 */
    private _dailyPrepCache: DailyPrepViewData | null = null;
    /** `[WXG-T-1335 · P3-C4]` 展厅弹窗双页签瞬态 + 印章页码（`_openGallery` 复位）。 */
    private _galleryTab: GalleryModalTab = 'wall';
    private _stampsPage = 0;
    /** `[WXG-T-1335 · P3-C4]` 印章投影缓存（解锁/进页签腿重算，每帧只读引用赋值）。 */
    private _stampsCache: StampsViewData | null = null;
    /** `[WXG-T-1335 · P3-C4]` 备料单换单激励在途槽位（-1 = 无在飞；单飞口径同 `_materialTrialPending`）。 */
    private _prepSwapPendingSlot = -1;
    /** `[WXG-T-1335 · P3-C4]` 本会话历史最高 Combo 档位（印章事实聚合用；评估即时 ⇒ 无需持久）。 */
    private _maxComboTierReached = 0;
    /** 设置内容拖拽起点（按下帧记录；`pressInView` = 起点在可视窗内，否则不接管手势）。 */
    private _settingsPressInView = false;
    private _settingsDragging = false;
    private _settingsDragStartY = 0;
    private _settingsDragStartScroll = 0;
    /** `[WXG-T-432]` 好友榜面板的按下登记（抬起同点才派发，口径同 `_menuPress`）。 */
    private _rankPress: RankPanelAction | null = null;
    /** 菜单侧广告加心位在途标（EP13-S3）：防连点重复 show；`onClose`/`onError` 清。 */
    private _refillPending = false;
    /** `[WXG-T-1191]` 材质单局试用激励在途标（壳侧）：防连点；发奖/关闭/报错清（§3.4.2）。 */
    private _materialTrialPending = false;
    /**
     * `[WXG-T-1191 · T-Fix-02]` 在飞试用的珠面 id（单飞收口用）：`!isMiniGame` 宿主下
     * `requestRewardedAd` 只发 `services.rewardedAd` 广播、handlers 被丢 ⇒ 广播腿须能自行
     * 还原「扣次 + 设体验态 + 漏斗」，styleId 不能只活在闭包里。
     */
    private _materialTrialStyleId: string | null = null;
    /** `[WXG-T-1191]` 自然断点插屏频控（懒建：`totalClears` 以账号星账初始化，见 {@link _pacer}）。 */
    private _iaaPacer: InterstitialPacer | null = null;
    /** 广告订阅退订器（`init` 登记、`dispose` 释放）。 */
    private readonly _adOffs: Array<() => void> = [];
    /** 事件总线订阅退订器（WXG-T-403 haptic:trigger 等；`init` 登记、`dispose` 释放）。 */
    private readonly _eventOffs: Array<() => void> = [];
    /** UI-25：UiRoot 的调试投影复用对象（与 `BeadsGame.debugState` 同口径）。 */
    private readonly _uiDebug: UiDebugState = { enabled: false, frameMs: 0, drawMs: 0, paintCalls: 0, commands: 0, phase: '', level: '', detail: '', tickMs: 0, engineDrawMs: 0, idleMs: 0, expanded: false, debugFlags: 0, breakdown: { vectorMs: 0, blitMs: 0, textMs: 0, scopeMs: 0, vectorCalls: 0, blitCalls: 0, textCalls: 0 } };
    private readonly _uiToast: UiToastState = { text: '', tone: 'info', alpha: 0, dy: 0, largeText: false };
    private _shellToastText = '';
    private _shellToastTone: ToastTone = 'info';
    private _shellToastTtlMs = 0;
    private _shellToastElapsedMs = 0;
    private _shellToastTotalMs = 0;
    /**
     * `[WXG-T-1108]` 上一渲染帧的壁钟（ms）。`0` = 尚无基准（首帧不采样）。
     * 只在 `buildRenderModel` 里推进 —— 那里每个渲染 tick 恰好被调一次。
     */
    private _lastDrawAt = 0;
    private _stepsSinceDraw = 0;
    /** UI-25：组合根（开关关闭时不参与绘制/推进）。 */
    private readonly _uiRoot: UiRoot;
    /** UI-42：导航唯一真源 —— 屏幕 / 覆盖层 / 选关页大关上下文都由这个栈投影。 */
    private readonly _phase: PhaseRouteBinder;
    // #endregion

    // #region constructor 构造函数装配
    constructor(options: BeadsShellOptions) {
        this._clock = options.clock;
        this._saveKey = options.play?.saveKey;
        this._metaKey = options.metaKey;
        // `[WXG-T-1360 · spec §2.1 Q2=A]` 默认 `false`（legacyFullUnlock 全开）。
        this._progressiveUnlock = options.progressiveUnlock === true;
        this._hourglassSlotEnabled = options.hourglassSlotEnabled === true;
        this._powerupUpgradeEnabled = options.powerupUpgradeEnabled === true;
        this._studio = options.studio;
        this._createOffscreenCanvas = options.createOffscreenCanvas;
        this._onPosterExported = options.onPosterExported;
        this._wallBaseLevels = options.play?.levels ?? LEVELS;
        // `[WXG-T-1265]` 宿主文本输入 + `msgSecCheck` 超时档（仅正有限数生效，否则默认 3000）。
        this._promptTextInput = options.promptTextInput;
        const secMs = options.secCheckTimeoutMs;
        this._secCheckTimeoutMs = typeof secMs === 'number' && Number.isFinite(secMs) && secMs > 0 ? secMs : 3000;
        // `[WXG-T-363]` 拥有态单源（惰性读 `this.meta`，`init()` 前 / 无 meta 的宿主 ⇒ 不设门）：
        // 卡面标签与穿/循两道门读**同一条腿** ⇒ ⛔ 出现「显示解锁价、点击却白穿」的不一致。
        const ownsSkin = (skinId: string): boolean => this.meta?.ownsSkin(skinId) ?? true;
        const ownsBeadStyle = (styleId: string): boolean => this.meta?.ownsBeadStyle(styleId) ?? true;
        const ownsVfxTheme = (vfxThemeId: string): boolean => this.meta?.ownsVfxTheme(vfxThemeId) ?? true;
        setSkinOwnedResolver(ownsBeadStyle);
        setTableMatOwnedResolver(ownsSkin);
        setVfxThemeOwnedResolver(ownsVfxTheme);
        this.play = new BeadsGame({
            // EP12-S8：shell 级 palette 选项真正下传 play（此前只作用于菜单侧的独立副本，
            // 与 play 各持一份；收编单源后默认肤 tokens = DEFAULT_PALETTE，缺省行为不变）。
            ...(options.palette !== undefined ? { palette: options.palette } : {}),
            ...(options.play ?? {}),
            clock: this._clock,
            // EP15-S3：公开命令成功后入录（录制器自驱相位起止，见 `_replay.tick`）。
            // [WXG-T-1189] 禅意局命令零入录（不覆盖普通关 lastRecording，spec §3.1）。
            // [WXG-T-1190] 每日局同早退（spec §3.4：零回放污染，判例同 zen）。
            onCommandApplied: (type, args, elapsedMs) => {
                if (this.play.mode === 'zen' || this.play.mode === 'daily') return;
                this._replay.record(elapsedMs, type, args);
            },
            // EP15-S4：结算面板「回放」钮 —— 显隐与点击都归壳（游戏侧零录像真源）。
            isReplayAvailable: () => {
                const rec = this._replay.lastRecording;
                return rec !== null && replayEntryState(rec, this._wallBaseLevels).available;
            },
            onReplayRequest: () => this._enterReplay('own-last'),
            // 暂停面板「回主菜单」次钮 → 切到菜单（真机反馈裁定：弃本局棋盘——下次「开始游戏」= 全新开当前关）。
            onMenuRequest: () => this.showMenu(),
            // [WXG-T-1187] 通关页「炫耀」→ 动态海报导出管线（越界回退 fireShare 在壳内裁决）。
            onShareRequest: () => this._shareFinishPoster(),
            // 新局开局体力闸门（§3.14）：retry/restart 前扣 1 心；0 心返回 false（play 转广告加心位）。
            // `[WXG-T-1360 · spec §2.6-5]` 渐进开启时 L01–L03 免扣 + A00 低体力一次性茶歇。
            canStartRun: () => {
                if (this._debugInfiniteStamina) return true;
                const m = this.meta;
                if (!m) return true;
                const lv = this.play.levelIndex;
                if (!this._shouldChargeStartStamina(lv)) return true;
                this._tryApprenticeTeaBreak(lv);
                return m.spendStamina(STAMINA_START_COST);
            },
            // 广告加心发奖（§3.11 第二 live 位；§3.14 v1.99 固定 HEART_AD_GAIN，可突破上限）。
            onStaminaRefill: () => this.meta?.grantAdHearts(),
            // §3.14 v1.99 闸门 = 仅日限（满心也可看）：不可加心时不拉广告。
            canWatchStaminaAd: () => this.meta?.canWatchHeartAd ?? false,
            // `[WXG-T-1191 · TODO-MT-05]` 结算 2× 领豆（spec §3.3）：日限闸门 + 发豆腿（走
            // `grantDoubleClearCoins`，⛔ 不计复刷日上限）。无 meta ⇒ 闸门关死（无假入口）。
            canWatchDoubleCoinAd: () => this.meta?.canWatchDoubleCoinAd ?? false,
            onDoubleClearCoins: (extra) => this.meta?.grantDoubleClearCoins(extra) ?? false,
            // 任意激励看完发奖 ⇒ 重置插屏冷却（§3.11 v2.16 协同注；play 侧四腿统一回调）。
            onAdRewardedAny: () => {
                this._pacer.recordRewardedAd();
            },
            // 结算推进腿（下一关/通关）后的自然断点评估（非阻断，§3.5.3）。
            onAfterClearAdvance: () => {
                this._maybeTriggerNaturalBreakInterstitial('after-clear');
            },
            // §3.6 v1.80 唯一豆子出口：道具超限购买的扣款腿（限额由 play 侧 PowerupSystem 判）。
            onPowerupPurchase: (type) => this._buyPowerup(type),
            // `[WXG-T-1262]` 余额读数腿（powerups-v2 §2.6：面板须显示单价与余额）。
            getPowerupBalance: () => this.meta?.coins ?? 0,
            ...(this._hourglassSlotEnabled
                ? {
                    hourglassSlotEnabled: true,
                    onConsumePowerupInventory: (type) => this.meta?.consumePowerup(type) ?? false,
                    onHourglassPurchase: () => this.meta?.spendCoins(POWERUP_BUY_PRICE_HOURGLASS) ?? false,
                    getPowerupInventory: () =>
                        (this.meta?.saveManager.data.powerupInventory as Readonly<Record<AllPowerupType, number>> | undefined)
                        ?? EMPTY_POWERUP_INVENTORY,
                }
                : {}),
            // §3.6 v1.95：免费腿用掉即落档（账号级永久每型 1 次；载荷 = 全量耗尽标志）。
            onPowerupFreeSpent: (depleted) =>
                this.meta?.setPowerupFreeUsed({
                    window: depleted.windowRestore,
                    random: depleted.randomRestore,
                    tray: depleted.trayRestore,
                }),
            // `[WXG-T-345]` S-4：跨章推进闸门（门票只在章界那一刻参与解锁位推进；I7 棘轮）。
            canAdvanceAcrossArc: (fromIndex, toIndex) => this._proj.canAdvanceAcrossArc(fromIndex, toIndex),
            // `[WXG-T-363]` 买断门：暂停面板换肤循环与装扮馆 `wearSkin` 共用此腿（§3.7 v1.83）。
            ownsSkin,
            ownsVfxTheme,
            // §3.14 v1.81 结算按星发豆（用户 2026-10-26 拍板）：首通按星级一次性（普通 20/30/40、
            // Boss 40/60/80）；复刷普通 5 / Boss 10，跨日上限 45 后降 1 / 2（⛔ 不清零）。
            // 返回的原因整句直接上结算面板「星级下方一行」——⛔ 面板侧不另行拼文案。
            onClearCoins: (stars, isBoss, prevStars) =>
                this.meta?.grantClearCoins(
                    stars,
                    isBoss,
                    prevStars,
                    this._progressiveUnlock ? arcIndexOfLevel(this.play.levelIndex) : undefined,
                ),
            // `[WXG-T-1360 · spec §2.6-8]` 结算直达装扮 / 明信片轻分享回调（缺省无操作不抛错）。
            onOpenSkinsFromClear: () => this._openSkinsFromClear(),
            onShareClearPostcard: () => this._shareClearPostcard(),
            // `[WXG-T-1231]` 匠人徽记落账（D-5：只记 `artisanOrderUids`，⛔ 零发豆零道具）；
            // 返回 true = 首次达成（结算木牌「匠人订单达成」vs「匠人徽记」文案分档）。
            onArtisanOrderComplete: (levelId) => this.meta?.recordArtisanOrder(levelId) ?? false,
            // `[WXG-T-1190 · TODO-MT-04]` 每日通关落账（spec §3.5）：`recordDailyClear` 写档 +
            // 发豆；当日新高才单键上报 `daily` 好友榜（ADR-0035 Q4=A，取法同 play 侧
            // `capabilities.social.submitRankScore` 调用点）；同日复刷 `0` 豆 ⇒ 返 `null` 不上奖励行。
            onDailyClear: (dateKeyStr, score, _stars) => {
                const outcome = this.meta?.recordDailyClear(dateKeyStr, score);
                if (outcome === undefined) return null;
                // `[WXG-T-1335 · P3-C4]` 每日通关 ⇒ 备料单 `daily_clear` + 咪豆新机传闻 + 印章评估。
                this.meta?.recordDailyPrepEvent('daily_clear', 1);
                this._catCtrl?.notifyEvent('new-work');
                this._evaluateAndUnlockStamps();
                if (outcome.isNewBest) {
                    void this._services?.capabilities?.social?.submitRankScore?.('daily', dateKeyStr, score);
                }
                return outcome.totalCoins > 0
                    ? { coins: outcome.totalCoins, reason: '每日挑战奖励', capped: false }
                    : null;
            },
            // `[WXG-T-1335 · P3-C4]` 禅意完工 ⇒ 备料单 `zen_clear` + 印章评估（零发豆零写档，spec §3.4）。
            onZenClear: () => {
                this.meta?.recordDailyPrepEvent('zen_clear', 1);
                this._evaluateAndUnlockStamps();
            },
            onSaveWritten: () => this._cloudSync?.markProgressDirty(),
        });
        // `[WXG-T-1193]` 菜单投影服务对象（墙表/门票/走马灯三组缓存下沉；`view` = `_viewData`
        // 的门票三 primitive，写入时序与旧壳内私有方法一致）。
        this._proj = new MenuProjection({
            baseLevels: this._wallBaseLevels,
            play: this.play,
            view: this._viewData,
            isDebugUnlockAll: () => this._debugUnlockAll,
        });
        // §3.6 v1.95：meta 载档后把三布尔注入 PowerupSystem（账号级永久额度，启动一次）。
        // 无 meta 的宿主（部分测试 harness）⇒ 缺省全 false = 额度未用，行为不变。
        const freeUsed = this.meta?.powerupFreeUsed;
        if (freeUsed) {
            this.play.setPowerupFreeDepleted({
                windowRestore: freeUsed.window,
                randomRestore: freeUsed.random,
                trayRestore: freeUsed.tray,
            });
        }
        // UI-25：宿主只提供调试投影（L5）；意图面随 P3 Presenter 落地。
        this._uiRoot = new UiRoot({
            debugState: () => {
                this.play.debugState(this._uiDebug, this._phase.screen !== 'play');
                if (this._perfProbe) {
                    this._perfProbe.applyToDebugState(this._uiDebug, this.play.debugInfo);
                } else {
                    this._uiDebug.heapUsedBytes = 0;
                    this._uiDebug.heapTotalBytes = 0;
                }
                return this._uiDebug;
            },
            toastState: () => this._readToastState(),
        });
        // UI-50：路由栈与 UiRoot 共用同一 Navigator，栈即绘制源 —— 基础页路由的 `draw`
        // 闭包绑到两个视图入口（菜单腿消费 `play.palette`，换肤后两屏同帧一致）。
        // WXG-T-420 T9：对局腿不再走 `play.buildRenderModel`（上移到 `ui/play-binding.ts`），
        // 菜单腿仍在壳内直调（绘制腿与命中腿 `hitTestMeta` 同源 ⇒ 收敛另开）。层序逐字不变。
        this._phase = new PhaseRouteBinder(this._uiRoot.nav, {
            menu: (b) => buildMetaView(b, this._metaViewData(), this.play.palette),
            play: (b) => renderPlayPage(this.play, b),
            replay: (b) => this._renderReplay(b),
            // `[UI-60 P1 / ADR-0033 DEC-1]` 弹窗自持绘制（容器边界由 `UiRoot.draw` 包）。
            // `[WXG-T-601]` 弹窗可叠（`levels → level-detail`），`UiRoot.draw` 只调**栈顶**一张 ⇒ 这里读
            // 当前 overlay（= 栈顶）恒正确，⛔ 不会把同一张面板画两遍。
            modal: (b) => buildMetaModal(b, this._metaViewData(), this.play.palette),
            // `[WXG-T-440 / ADR-0033 边界②]` 相位面板自持绘制 + 同源自持命中（动作仍在 game）。
            // `[WXG-T-1222]` 包 3：`'rank'` 模态命中腿直入好友榜面板（ADR-0035：可见期吞一切）。
            panel: (b, name) => renderPlayPanel(this.play, b, name),
            panelTap: (name, x, y) => name === 'rank'
                ? this.play.tapRankPanel(x, y)
                : this.play.routePanelTap(PANEL_PHASE[name], x, y),
            // `[WXG-T-1220]` 菜单遮罩随 Q 弹动效渐变（深蓝灰 `DIALOG_SCRIM` × scrimAlphaMul）。
            modalScrimProgress: () => this._menuScrimProgress(),
            // `[WXG-T-1222]` 包 3：对局 6 条 modal 路由的深蓝灰遮罩随各面板 Q 弹渐变。
            phaseScrimProgress: (name) => this._phaseScrimProgress(name),
        }, options.initialScreen ?? 'menu');
        // [WXG-T-1201 · v2.20] 首屏落主菜单 ⇒ 切曲1 菜单主题曲（BOOT 默认曲2 垫底仍适用 'play' 直进档）。
        if (this._phase.screen === 'menu') this.play.switchBgmClip(AUDIO_CLIP_BGM);
        // `[WXG-T-440]` 命中链改走路由栈：先对账（相位已稳定）再问栈顶 presenter。
        // ⛔ 不注入则 `BeadsGame` 自有 `PanelRouter` 兜底 ⇒ Node 侧直调用例零改动。
        this.play.setPanelPresenter((phase, x, y) => {
            // [WXG-T-1164] 演出期木牌未开 ⇒ 不压 `clear` 容器（`clear:scrim` 不得提前压暗盘面）。
            // `[WXG-T-1222]` 包 3：好友榜开 ⇒ 压顶 `'rank'` 独立路由（关榜弹回原相位面板）。
            this._phase.syncPhase(phase, this.play.mode, this.play.clearPanel.visible,
                this.play.rankPanel.visible);
            return this._uiRoot.hitTest(x, y);
        });
    }
    // #endregion

    // #region getters-account 只读访问器与账号动作
    /** Clip → 合成配方，转交给宿主（沿 play 的音色库，ADR-0013）。 */
    get audioVoices(): BeadsGame['audioVoices'] {
        return this.play.audioVoices;
    }

    get screen(): ShellScreen {
        return this._phase.screen;
    }

    get overlay(): MetaOverlay {
        return this._phase.overlay;
    }

    /** `[WXG-T-281]` init 算定的实锚（与 `tapMeta` 热区同源）⇒ 测试/覆盖层读同一几何，⛔ 另算默认档。 */
    get menuAnchors(): MenuAnchors | undefined {
        return this._viewData.anchors;
    }

    /** Most recent server clock offset (`serverMs - localMs`) calibrated by cloud sync. */
    get serverClockOffsetMs(): number {
        return this._serverClockOffsetMs;
    }

    /** Active cloud sync controller (`null` when cloud is unavailable / offline). */
    get cloudSync(): BeadsCloudSyncController | null {
        return this._cloudSync;
    }

    /**
     * `[WXG-T-1202]` 生效公告（TODO-CLD-04）：远端非空优先，否则回退本地随包 `ANNOUNCEMENTS`。
     * 只读数据消费口，⛔ 面板渲染归独立批（`announcements.ts` 头注裁定）。
     */
    get announcements(): readonly AnnouncementEntry[] {
        return resolveEffectiveAnnouncements(this._remoteAnnouncements);
    }

    /**
     * `[WXG-T-1265]` 远端公告开关（spec §3.3）：纯快照读 `isRemoteAnnouncementsEnabled`，
     * 仅 `features.announcements === false` 为关，缺省/脏值/`true` 均为开（fail-open）。
     */
    get announcementsEnabled(): boolean {
        return isRemoteAnnouncementsEnabled(this._remoteConfig);
    }

    /**
     * `[WXG-T-1265]` 公告入口可见性闸门（spec §3.3）：开关开 **且** 生效公告非空。
     * 绘制（`meta-menu` 纸钮）与命中（shell 派发）同读本值 ⇒ 隐藏态零绘制、零事件。
     */
    get announcementsVisible(): boolean {
        return this.announcementsEnabled && this.announcements.length > 0;
    }

    /** `[WXG-T-1202]` 最近一次拉取的远端开关/配置（未拉到 = `{}`）。 */
    get remoteConfig(): Readonly<Record<string, unknown>> {
        return this._remoteConfig;
    }

    /**
     * `[WXG-T-1265]` 昵称提交状态机（spec §3.3，W1 fail-open）：
     * 1. 在途 ⇒ `busy`；2. 清洗后空串 ⇒ `empty`（不调云）；3. 云不可用 / 超时 / 异常 /
     * `res.ok === false` / `pass` 非布尔 ⇒ **fail-open** 落库 + `cloud:sec_check_fallback` 事件 +
     * `analytics.track`；4. `pass === true` ⇒ 落库 + `cloud:sec_check_pass`；
     * 5. `pass === false` ⇒ **不落库** + 打开 `'notice-alert'` 弹窗 + `cloud:sec_check_rejected`。
     * ⚠ 超时竞速 `finally` 必 `clearTimeout`（防测试残留计时器）；`await` 后查 `_disposed` 防销毁后写态。
     */
    async submitNickname(raw: string): Promise<NicknameSubmitResult> {
        if (this._nicknameBusy) return { status: 'busy', nickname: this.meta?.nickname ?? '' };
        const clean = sanitizeNickname(raw);
        if (clean === '') return { status: 'empty', nickname: this.meta?.nickname ?? '' };
        this._nicknameBusy = true;
        try {
            const cloud = this._services?.capabilities?.cloud;
            if (!cloud || !cloud.isAvailable() || typeof cloud.invoke !== 'function') {
                return this._saveNicknameFailOpen(clean, 'cloud_unavailable');
            }
            const invoke = cloud.invoke<{ content: string; scene: number }, { pass?: boolean; suggest?: string; label?: number }>(
                'wechat.msgSecCheck',
                { content: clean, scene: 2 },
            );
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timeout = new Promise<'timeout'>((resolve) => {
                timer = setTimeout(() => resolve('timeout'), this._secCheckTimeoutMs);
            });
            let outcome: Awaited<typeof invoke> | 'timeout' | 'error';
            try {
                outcome = await Promise.race([invoke, timeout]);
            } catch {
                outcome = 'error'; // `[T-Fix-03]` invoke 抛异常 ⇒ fail-open，reason 与超时竞速区分
            } finally {
                if (timer !== undefined) clearTimeout(timer);
            }
            if (this._disposed) return { status: 'cancelled', nickname: this.meta?.nickname ?? '' };
            if (outcome === 'timeout') return this._saveNicknameFailOpen(clean, 'timeout');
            if (outcome === 'error') return this._saveNicknameFailOpen(clean, 'error');
            const res = outcome;
            if (res.ok === true && res.data?.pass === true) {
                this.meta?.setNickname(clean);
                this._services?.events.emit('cloud:sec_check_pass', { scene: 2 });
                return { status: 'saved', nickname: clean, fallback: false };
            }
            if (res.ok === true && res.data?.pass === false) {
                this._openNoticeAlert('内容提示', '包含违规内容，请修改后重试');
                this._services?.events.emit('cloud:sec_check_rejected', {
                    scene: 2,
                    suggest: res.data.suggest,
                    label: res.data.label,
                });
                return { status: 'rejected', nickname: this.meta?.nickname ?? '', reason: res.data.suggest ?? 'risky' };
            }
            // `res.ok === false` / `pass` 非布尔 ⇒ fail-open。
            return this._saveNicknameFailOpen(clean, res.code ?? res.error ?? 'bad_response');
        } finally {
            this._nicknameBusy = false;
        }
    }

    /** `[WXG-T-1265]` fail-open 兜底腿：落库 + `cloud:sec_check_fallback` 事件 + 埋点（spec §3.3）。 */
    private _saveNicknameFailOpen(clean: string, reason: string): NicknameSubmitResult {
        this.meta?.setNickname(clean);
        this._services?.events.emit('cloud:sec_check_fallback', { scene: 2, reason });
        this._services?.capabilities?.analytics?.track('cloud_sec_check_fallback', { scene: 2, reason });
        return { status: 'saved', nickname: clean, fallback: true, reason };
    }

    /** `[WXG-T-1265]` 打开通用提示弹窗（`notice-alert`）：标题 / 正文一次性写入投影槽。 */
    private _openNoticeAlert(title: string, message: string): void {
        this._viewData.noticeAlertTitle = title;
        this._viewData.noticeAlertMessage = message;
        this._phase.openModal('notice-alert');
        this._emitOverlay(true);
        this._beginMenuEnter();
    }

    /**
     * `[WXG-T-1265]` 昵称编辑腿（spec §3.3）：未注入 `promptTextInput` ⇒ 无操作不抛错；
     * 返回 `null` ⇒ 取消（无写档）；返回字符串 ⇒ 调 `submitNickname`。
     * `[T-Fix-03]` `_nicknamePrompting` 门标防双击拉双键盘；`prompt` reject ⇒ `catch` 视同取消
     * （⛔ 冒泡未处理拒绝），`finally` 必撤门标。
     */
    private async _promptNickname(): Promise<void> {
        const prompt = this._promptTextInput;
        if (!prompt || this._nicknameBusy || this._nicknamePrompting) return;
        this._nicknamePrompting = true;
        let value: string | null;
        try {
            value = await prompt({
                title: '修改昵称',
                defaultValue: this.meta?.nickname ?? '',
                maxLength: PLAYER_NICKNAME_MAX_LEN,
            });
        } catch {
            return;
        } finally {
            this._nicknamePrompting = false;
        }
        if (this._disposed || value === null) return;
        await this.submitNickname(value);
    }
    // #endregion

    // #region init-lifecycle 初始化与生命周期
    // ───────────────────────────────────────────────────────────── Game contract

    init(services: GameServices): void {
        this._disposed = false;
        this._services = services;
        // `[WXG-T-280]` 菜单链锚：接口值算定一次（顶栏避让 `bt` 已在链内）。⚠ 小游戏宿主下传接口实值；
        // 非小游戏宿主（浏览器 harness / node）无硬件刘海/Home 条 ⇒ **真值 0**（[WXG-T-281] 排障：旧档传 null
        // 走 120/68 悲观兜底，1334 屏即落退化态 ⇒ 橱窗压 CTA / slogan 骑资源条）。null 兜底档仅留「未知宿主」直调。
        const plat = services.platform;
        // `[WXG-T-323]` 对话框居中基准与菜单链锚同源一次算定（裁定 = 面板中心对齐手机中心）；
        // 必须早于 `play.init` ⇒ 任何面板几何首次构造前就位。
        setLiveDesignHeight(services.viewport.designHeight);
        this._viewData.anchors = menuAnchors({
            safeTopDp: plat.isMiniGame ? plat.safeAreaTop : 0,
            capsuleBottomDp: plat.capsuleBottomDp,
            safeBottomDp: plat.isMiniGame ? plat.safeAreaBottom : 0,
            windowWidthDp: services.viewport.fit.screenWidth,
            designHeight: services.viewport.designHeight,
        });
        this.play.init(services);
        // `[WXG-T-1191]` 插屏频控器按 spec §3.5.1「实例化」口径启动预建：此刻星账已随
        // `play.init` 载入且**不含本局** ⇒ ⛔ 留到首个 `level:cleared` 懒建（该刻本关星已先
        // 写账 ⇒ 同一关双计，`INTERSTITIAL_MIN_CLEARS` 新手门槛少 1 关）。
        void this._pacer;
        // `[WXG-T-490]` 橱窗启动定位（甲，`menu-architecture §5.4` 条 4）：载档后（`play.init` 内 `_boot`
        // 才解出续玩位）无动画落到起点页 ⇒ 开机「看到的」与「开始游戏要打的」同主题。
        // 旧行为 = 恒停第 1 页（T-334 真机报障「默认图」残留半边）。
        this._menu.seek(this._proj.startArcPage());
        // 菜单侧广告加心发奖（EP13-S3）：**广播**订阅，只认自己的在途标 ⇒ 不误接续时/加心腿。
        const ad = services.rewardedAd;
        this._adOffs.push(
            // `[WXG-T-1191 · T-Fix-02]` 广播腿 = `!isMiniGame` 宿主（Web harness / Node）唯一收口：
            // 先认材质试用腿（与 handlers 腿共用 `_finishMaterialTrial*` 单飞），再认加心腿；
            // 加心三腿补在途守卫（防材质试用广播误续加心）与 `iaa:*` 漏斗（小游戏腿走 handlers，互不双计）。
            ad.onRewarded(() => {
                // `[WXG-T-1335 · P3-C4]` 备料单换单腿（单飞槽位守卫，口径同材质试用）。
                if (this._prepSwapPendingSlot !== -1) {
                    this._finishPrepSwapRewarded();
                    return;
                }
                if (this._materialTrialPending) {
                    this._finishMaterialTrialRewarded();
                    return;
                }
                if (!this._refillPending) return;
                this._refillPending = false;
                this.meta?.grantAdHearts(); // §3.14 v1.99：固定 +HEART_AD_GAIN（可突破上限、满心也计次）
                this._pacer.recordRewardedAd(); // [WXG-T-1191] 广播腿发奖同样重置插屏冷却
                emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            }),
            ad.onClose(() => {
                if (this._prepSwapPendingSlot !== -1) {
                    this._finishPrepSwapDismissed();
                    return;
                }
                if (this._materialTrialPending) {
                    this._finishMaterialTrialDismissed();
                    return;
                }
                if (!this._refillPending) return;
                this._refillPending = false;
                emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            }),
            ad.onError(() => {
                if (this._prepSwapPendingSlot !== -1) {
                    this._finishPrepSwapError();
                    return;
                }
                if (this._materialTrialPending) {
                    this._finishMaterialTrialError();
                    return;
                }
                if (!this._refillPending) return;
                this._refillPending = false;
                emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
                this._showShellToast(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
            }),
        );
        // WXG-T-403 触觉反馈：订阅 game 衍生的 haptic:trigger 意图，gated by vibrateOn setting。
        // 不设置 vibrateOn 时（老玩家存档无此字段）默认 true（VIBRATE_DEFAULT）。
        const haptic = services.haptic;
        const events = services.events;
        this._eventOffs.push(
            // `[WXG-T-1191]` 普通过关记账（插屏频控 `totalClears`/`clearsSinceLast`，§3.5.1）：
            // zen/daily/sprint 不发 `level:cleared`（spec 独占腿），仍加 mode 门双保险。
            events.on('level:cleared' as string, (payload: unknown) => {
                if (this.play.mode !== 'normal') return;
                this._pacer.recordNormalClear();
                // `[WXG-T-1335 · P3-C4]` 普通过关备料单/印章腿（spec §3.6）：同 payload 取数，
                // 达标才写对应事件；顺带推进会话最高 Combo 档与咪豆庆祝气泡。
                const p = payload as { stars?: number; maxComboTier?: number; artisanOrderKind?: string; firstClear?: boolean } | undefined;
                const meta = this.meta;
                if (!meta) return;
                meta.recordDailyPrepEvent('clear_level', 1);
                if ((p?.stars ?? 0) >= STAR_MAX) meta.recordDailyPrepEvent('clear_3star', 1);
                const tier = p?.maxComboTier ?? 0;
                if (tier >= 2) meta.recordDailyPrepEvent('combo_lv2', 1);
                if (tier > this._maxComboTierReached) this._maxComboTierReached = tier;
                if (p?.artisanOrderKind) meta.recordDailyPrepEvent('artisan_order', 1);
                // `[WXG-T-1361 · B3=A]` 里程碑首赠与 A03+ Boss 首通 Soft Cap（幂等防重发）。
                if (this._hourglassSlotEnabled) {
                    const levelNum = this.play.levelIndex + 1;
                    if (levelNum >= 4) meta.claimMilestonePowerupGift(1 << 0, 'trayRestore');
                    if (levelNum >= 9) meta.claimMilestonePowerupGift(1 << 1, 'randomRestore');
                    if (levelNum >= 18) meta.claimMilestonePowerupGift(1 << 2, 'windowRestore');
                    if (levelNum >= 27) meta.claimMilestonePowerupGift(1 << 3, 'hourglass');
                    if (isBossLevelId(levelNum) && p?.firstClear === true && levelNum > 27) {
                        meta.grantPowerup('hourglass', 1, 'boss_first_clear');
                    }
                }
                // `[WXG-T-1362 · spec §2.4]` 普通关灵光心流结算：同步待激活态 + 赏豆/充满轻 Toast。
                if (this._powerupUpgradeEnabled) {
                    const outcome = meta.settleFlowAuraOnClear({
                        mode: this.play.mode,
                        maxComboTier: p?.maxComboTier ?? 0,
                        wasAuraActive: this.play.flowAuraActive,
                        isGraduated: this.play.apprenticeRank >= 4,
                        today: meta.todayDateKey,
                    });
                    this.play.setFlowAuraActive(outcome.state.armed);
                    if (outcome.bonusCoins > 0) {
                        this._showShellToast(`灵光心流 +${outcome.bonusCoins} 豆`, 2000, 'success');
                    }
                    if (outcome.armedNow === true) {
                        this._showShellToast('灵光充能满 · 下局生效', 2000, 'info');
                    }
                }
                this._catCtrl?.notifyEvent('celebrate');
                this._onProgressiveClear();
                this._evaluateAndUnlockStamps();
            }),
            // `[WXG-T-1360 · spec §2.6-4]` 局内首次引导已见位掩码回写存档。
            events.on('in_run_guide' as string, () => {
                const m = this.meta;
                if (m) m.setSeenGuideMask(this.play.seenGuideMask);
            }),
            // `[WXG-T-1360]` 渐进事实：A00 开局失败 ⇒ 提前开看演示；道具使用计数 ⇒ 道具栏常显。
            events.on('level:failed' as string, () => {
                if (!this._progressiveUnlock || this.play.mode !== 'normal') return;
                const lv = this.play.levelIndex;
                if (arcIndexOfLevel(lv) === 0 && lv < 4) {
                    this._failedInArc0Opening = true;
                    this._markProgressiveDirty();
                }
            }),
            events.on('powerup:used' as string, () => {
                if (!this._progressiveUnlock) return;
                this._usedPowerupCount += 1;
                this._markProgressiveDirty();
            }),
            // `[WXG-T-1335 · P3-C4]` 落豆计数（仅回放展示屏不计入；回放沙箱在 play 内部不发事件）。
            events.on('bead:placed' as string, () => {
                if (this._phase.screen === 'replay') return;
                this.meta?.recordDailyPrepEvent('place_beads', 1);
            }),
            events.on('haptic:trigger' as string, (payload: unknown) => {
                const p = payload as { kind?: string };
                if (!p?.kind || !this.play.vibrateOn) return;
                // `[WXG-T-1163]` 压测会话内只观测计数，⛔ 不改任何震动派发与节流逻辑。
                if (this.play.debugInfo && this._perfProbe?.stressActive) {
                    this._perfProbe.recordHaptic(this._clock());
                }
                haptic?.(p.kind as never);
            }),
        );
        // 可拔插运行时特性（A3）：遥测转发、OTA 热更提示、低内存 LRU 收缩、性能快照采样。
        if (this._features.size === 0) {
            const features = createBeadsFeatures();
            for (let i = 0; i < features.length; i += 1) {
                this._features.register(features[i]!);
            }
        }
        this._features.initAll({
            services,
            shrinkBakeCache: () => shrinkBeadBakeCache(LOW_MEMORY_BAKE_BUDGET_BYTES),
        });
        this.meta = new MetaState({
            storage: services.storage,
            clock: () => this._clock() + this._serverClockOffsetMs,
            emit: (type, payload) => services.events.emit(type, payload),
            metaKey: this._metaKey,
            onSaveWritten: () => this._cloudSync?.markMetaDirty(),
        });
        // §3.7 v1.83 grandfather（提案 §4.3）：改判前「皮肤免费循环」时代选中的肤计入已拥有，
        // ⛔ 不补扣、⛔ 不降级。幂等且只在此一处调（`play.skinId` 已由存档层降级保证已注册）。
        this.meta.ensureSkinOwnership(this.play.skinId);
        this.meta.ensureBeadStyleOwnership(this.play.beadStyle);
        this.meta.ensureVfxThemeOwnership(this.play.vfxThemeId);
        // `[WXG-T-1357]` S12 良工 9 折券：老档 ≥8 枚印章启动幂等补发。
        this.meta.ensureCraftsmanDiscountTicket();
        // `[WXG-T-1361 · B3=A]` 幂等迁移老档未用永久免费额度。
        if (this._hourglassSlotEnabled) {
            this.meta.migrateLegacyPowerupFreeOnce();
        }
        // `[WXG-T-1362 · spec §2.4]` 门开：冷启注入道具等级与灵光激活态（门关零影响）。
        if (this._powerupUpgradeEnabled) {
            this.play.setPowerupLevels(this.meta.powerupLevels);
            this.play.setFlowAuraActive(this.meta.flowAuraState.armed);
        }
        // `[WXG-T-1360 · spec §2.6]` 渐进总装：学徒流 / 道具栏 / 局内引导 / 已见掩码。
        this._markProgressiveDirty();
        this._refreshProgressive();
        this._applyApprenticeFlow();
        // `[WXG-T-1335 · P3-C4]` 咪豆 FSM（spec §3.6）：rng 注入 `services.rng`（L4 无 Math.random）；
        // 冷启离线时数 = 存档唯一持久壁钟戳 `staminaAnchorMs` 与当前壁钟差推导（⛔ 无戳 ⇒ 0）。
        const catAnchorMs = this.meta.saveManager.data.staminaAnchorMs ?? 0;
        const catNowMs = this._clock() + this._serverClockOffsetMs;
        this._catCtrl = new ShopCatController({
            rng: () => services.rng.next(),
            offlineHours: catAnchorMs > 0 ? Math.max(0, (catNowMs - catAnchorMs) / 3_600_000) : 0,
        });
        // `[WXG-T-1248]` 托管激励日限句柄：MetaState 日计数桥接进 play。⛔ 必须在 meta 载入
        // **之后**注入（构造期 `this.meta` 尚未建 ⇒ 恒 null = 免费开关兼容腿，广告门永不生效）；
        // 无 meta 宿主 ⇒ 注入 null = play 侧免费开关兼容腿；有 meta ⇒ 点托管走 `bot-assist`
        // 激励视频门（lambda 惰性读 ⇒ 跨日归零 / 云合并后即时生效）。
        this.play.setAssistAdHandlers(this.meta
            ? {
                getAdsLeft: () => this.meta?.assistAdsLeft ?? 0,
                consumeAd: () => this.meta?.consumeAssistAd() ?? false,
            }
            : null);
        // Optional cloud sync + server clock calibration (zero overhead when offline / NullCloudPort).
        const cloud = services.capabilities?.cloud;
        const progressSave = this.play.saveManager;
        if (cloud && cloud.isAvailable() && progressSave) {
            this._cloudSync = new BeadsCloudSyncController({
                cloud,
                storage: services.storage,
                clock: this._clock,
                progressSave,
                progressKey: this._saveKey,
                levelKeys: this.play.levelKeys,
                metaSave: this.meta.saveManager,
                metaKey: this._metaKey,
                onProgressApplied: (merged) => {
                    if (this._disposed) return;
                    this.play.applyMergedSave(merged);
                    // `[WXG-T-1364]` 渐进事实的 `clearedCount` / `bestCombo` 唯一真源是**进度文档**
                    // （`play.starsByLevelRaw`），而 `boot.sync` 晚于 init 的同步首刷落地；两腿到达
                    // 顺序不定且各自独立（远端只有一档时另一腿走 `remote-missing` 完全不回调）⇒
                    // 进度腿必须自刷，⛔ 不能搭 meta 腿（`onMetaApplied`）的重算便车。
                    this._markProgressiveDirty();
                    if (this._progressiveUnlock) {
                        this._refreshProgressive();
                        // 阶位/道具栏可见性等 play 侧副作用随真实进度一并复位（幂等写，⛔ 不弹窗）。
                        this._applyApprenticeFlow();
                    }
                },
                onMetaApplied: (merged) => {
                    if (this._disposed) return;
                    this.meta?.applyMergedMeta(merged);
                    this._markProgressiveDirty();
                    // `[WXG-T-1360 · T-Fix-05]` 云合并同步的 apprenticeRank / seenGuideMask 即刻生效。
                    if (this._progressiveUnlock) {
                        this._refreshProgressive();
                        this._applyApprenticeFlow();
                    }
                    if (this._hourglassSlotEnabled) {
                        this.meta?.migrateLegacyPowerupFreeOnce();
                    }
                    if (this._powerupUpgradeEnabled && this.meta) {
                        this.play.setPowerupLevels(this.meta.powerupLevels);
                        this.play.setFlowAuraActive(this.meta.flowAuraState.armed);
                    }
                    const updatedFree = this.meta?.powerupFreeUsed;
                    if (updatedFree) {
                        this.play.setPowerupFreeDepleted({
                            windowRestore: updatedFree.window,
                            randomRestore: updatedFree.random,
                            trayRestore: updatedFree.tray,
                        });
                    }
                    // `[WXG-T-1357]` 云合并后重评：若云端带来 ≥8 枚印章且未发券 ⇒ 幂等补发。
                    this.meta?.ensureCraftsmanDiscountTicket();
                },
                // [WXG-T-1202] 远端公告/开关消费口（TODO-CLD-04/05）：dispose 后到达的回调丢弃。
                onAnnouncementsUpdated: (list) => {
                    if (this._disposed) return;
                    this._remoteAnnouncements = list;
                    // `[WXG-T-1265]` 公告快照到达 ⇒ 就地刷新裁剪缓存（⛔ 每帧重算）。
                    this._cachedVisibleAnnouncements = visibleAnnouncements(
                        resolveEffectiveAnnouncements(list),
                    );
                },
                onRemoteConfigUpdated: (cfg) => {
                    if (this._disposed) return;
                    this._remoteConfig = cfg;
                    // `[WXG-T-1265]` 开关热切为关 ⇒ 公告弹窗正打开则自动关闭（spec §3.3）。
                    if (!this.announcementsEnabled && this._phase.overlay === 'announcements') {
                        this._phase.close();
                        this._emitOverlay(false);
                    }
                },
                // `[WXG-T-1267]` 单会话配额护栏触发（每会话至多 1 次）⇒ 埋点上报。
                onQuotaGuardTriggered: (info) => {
                    if (this._disposed) return;
                    this._services?.capabilities?.analytics?.track('cloud_quota_guard_hit', {
                        calls: info.sessionCalls,
                        limit: info.limit,
                        mode: info.mode,
                    });
                },
            });
            void this._cloudSync.syncOnBoot().then(() => {
                if (this._disposed || !this._cloudSync) return;
                this._serverClockOffsetMs = this._cloudSync.clockOffsetMs;
                this.meta?.refresh();
            });
        }
        // `[WXG-T-1265]` init 初刷公告裁剪缓存（离线态 = 本地随包表；远端到达后由回调覆写）。
        this._cachedVisibleAnnouncements = visibleAnnouncements(
            resolveEffectiveAnnouncements(this._remoteAnnouncements),
        );
        // 启动路由（ux-spec v1.7 §6.3：直进玩法；0 心老玩家落菜单——体力系统生效，非违约）。
        if (this._phase.screen === 'play' && !this._debugInfiniteStamina) {
            const startIdx = this.play.levelIndex;
            this._tryApprenticeTeaBreak(startIdx);
            if (this._shouldChargeStartStamina(startIdx)) {
                if (this.meta.stamina < STAMINA_START_COST) {
                    this._phase.resetTo('menu');
                    this.play.switchBgmClip(AUDIO_CLIP_BGM); // [WXG-T-1201 · v2.20] 落菜单 ⇒ 曲1
                } else {
                    this.meta.spendStamina(STAMINA_START_COST); // 首局开局扣心（§3.14）
                }
            }
        }
        // `[2026-12-15]` 杀进程/掉线冷启残局承接：停留在主菜单时若检测到有效崩溃快照，
        // 弹出 B 类确认窗「继续上一局 / 放弃」（不重复扣心；放弃则清档不退体力）。
        if (this._phase.screen === 'menu') {
            const pendingCrash = this.play.peekCrashSnapshot();
            if (pendingCrash !== null) {
                const v = this._viewData;
                v.resumeIsSprint = pendingCrash.mode === 'sprint';
                v.resumeRemainingSec = pendingCrash.remaining;
                const lv = this._wallBaseLevels[pendingCrash.levelIndex];
                v.resumeLevelName = lv?.name ?? `第 ${pendingCrash.levelIndex + 1} 关`;
                this._phase.openModal('resume-confirm');
                this._emitOverlay(true);
            }
        }
        // `[WXG-T-1163]` 真机压测抄录柄：仅调试许可环境挂载，线上包（debugAllowed=false）零挂载。
        if (this._debugAllowed) {
            const shell = this;
            const handle: Ux04Handle = {
                start: (tag?: string): void => {
                    shell.play.setDebugInfo(true);
                    const probe = (shell._perfProbe ??= new ShellPerfProbe());
                    probe.startStress(tag ?? 'default', shell._ux04MoveCount());
                },
                stop: (): StressSummary | null => shell._perfProbe?.stopStress() ?? null,
                report: (): StressSummary | null => shell._perfProbe?.lastStressSummary() ?? null,
                line: (): string => {
                    const s = shell._perfProbe?.lastStressSummary() ?? null;
                    return s ? formatStressLine(s) : '';
                },
            };
            this._ux04 = handle;
            (globalThis as Record<string, unknown>).__ux04 = handle;
            // `[WXG-T-1180]` LV-04 样本环 + 抄录柄：ring 住此闭包（release 零创建零订阅）；
            // push 仅过关/失败事件驱动，非热路径。旧形状 payload（无新字段）经兜底不崩。
            const ring = new TimingSampleRing();
            const pushSample = (outcome: 'cleared' | 'failed') => (payload: unknown): void => {
                const p = (payload ?? {}) as {
                    levelId?: string; elapsedMs?: number; taps?: number;
                    actions?: number; timeTotal?: number; firstClear?: boolean;
                };
                ring.push({
                    uid: p.levelId ?? '',
                    outcome,
                    elapsedMs: p.elapsedMs ?? 0,
                    taps: p.taps ?? 0,
                    actions: p.actions ?? 0,
                    timeTotal: p.timeTotal ?? 0,
                    firstClear: p.firstClear ?? false,
                    ts: this._clock(),
                });
            };
            this._eventOffs.push(
                events.on('level:cleared', pushSample('cleared')),
                events.on('level:failed', pushSample('failed')),
            );
            const lv04: Lv04Handle = {
                rows: (): string => ring.rows(),
                count: (): number => ring.count(),
                clear: (): void => ring.clear(),
            };
            this._lv04 = lv04;
            (globalThis as Record<string, unknown>).__lv04 = lv04;
            // `[WXG-T-1365]` 真机清档 debug 腿：release 包（debugAllowed=false）零挂载。
            this._resetSave = () => shell._debugResetSave();
            (globalThis as Record<string, unknown>).__resetSave = this._resetSave;
        }
        // `[WXG-T-1360]` 首屏若在主菜单 ⇒ 入队并弹出首条未读通知（单槽最多 1 条）。
        if (this._phase.screen === 'menu') {
            this._refreshProgressive();
            this._pumpMetaNotice();
        }
    }

    /** `[WXG-T-1163]` 读原生触控计数器（框架 `InputManager.moveEventCount`，旧契约对象无此字段时回 0）。 */
    private _ux04MoveCount(): number {
        const input = this._services?.input as { readonly moveEventCount?: number } | undefined;
        return input?.moveEventCount ?? 0;
    }

    update(dt: number): void {
        // `[WXG-T-1109]` 每个固定步加一，`buildRenderModel` 读走并清零 ⇒ 得到「本渲染帧跑了几步」。
        this._stepsSinceDraw += 1;
        this._features.updateAll(dt);
        // 体力自然恢复按壁钟推进：三种屏（菜单/玩法/回放）每步都刷新，⛔ 不只在菜单分支
        // （否则玩法/回放期间心数停止恢复，回到首页首帧也非实时值）。
        this.meta?.refresh();
        this._cloudSync?.tick(dt * 1000);
        // `[WXG-T-1335 · P3-C4]` 咪豆场景相位每帧枚举派生（根因覆盖 daily/zen/resume/replay 全切屏
        // 入口，⛔ 不在各切屏点散调）；变化才 set。非菜单相位下 `tick` 自身挂起。
        const cat = this._catCtrl;
        if (cat) {
            const screen = this._phase.screen;
            const catPhase: ShopCatScenePhase = screen === 'menu'
                ? 'menu'
                : screen === 'play' && this.play.phase === 'paused' ? 'pause' : 'play';
            if (cat.scenePhase !== catPhase) cat.setScenePhase(catPhase);
        }
        // `[WXG-T-1129 / E4]` 覆层「堆」：覆层关 ⇒ 不创建探针（release 零开销）；开则每 60 固定步采一次。
        if (this.play.debugInfo) {
            (this._perfProbe ??= new ShellPerfProbe()).stepHeapSample(this._services?.getPerformance);
        }
        // UI-50：路由栈是唯一导航真源，每帧推进栈顶。
        this._uiRoot.update(dt);
        if (this._shellToastText !== '') {
            this._shellToastElapsedMs += dt * 1000;
            if (this._shellToastTtlMs > 0) {
                this._shellToastTtlMs = Math.max(0, this._shellToastTtlMs - dt * 1000);
                if (this._shellToastTtlMs === 0) {
                    this._shellToastText = '';
                    this._shellToastElapsedMs = 0;
                    this._shellToastTotalMs = 0;
                }
            }
        }
        if (this._phase.screen === 'replay') {
            // EP15-S4：回放腿 —— 只推进影子时钟与传输带输入；play 冻结。
            this._replayPauseModal.update(dt * 1000); // `[WXG-T-1344]` 回放暂停面板开合时钟
            this._replayPlayer?.tick(dt * 1000);
            this._stepReplayFx(dt);
            if (this._replayHintMs > 0) {
                this._replayHintMs = Math.max(0, this._replayHintMs - dt * 1000);
                if (this._replayHintMs === 0) this._replayHint = '';
            }
            if (this._phase.screen !== 'replay') return; // 淡出终点已离页
            this._readReplayInput();
            return;
        }
        if (this._phase.screen === 'play') {
            this._menuPress = null; // 进玩法后不得残留菜单按压（否则回菜单时会补发一次 phantom tap）
            this.play.update(dt);
            this._replay.tick(this.play); // EP15-S3：录制起止 / 续时事件（无在录 = 早退）
            this._tickBotAssist(dt);
            return;
        }
        this.play.updateRank(dt); // 好友榜面板：菜单腿推进开合动画（play.update 在菜单不跑）
        this._stepPageFx(dt);
        this._readMenuInput();
        this._menu.step(this._clock());
        this._proj.refreshArcGateOnMenuPage(this._menu.offset, this._phase.overlay === 'none');
        // `[WXG-T-1335 · P3-C4]` 咪豆仅菜单腿推进（菜单停留秒数 = 待机/气泡时序输入）。
        cat?.tick(dt);
        this._catTimeSec += dt;
    }

    buildRenderModel(builder: RenderModelBuilder): void {
        // `[WXG-T-1108]` 性能覆层的帧耗时取样点在这里：`buildRenderModel` 每个**渲染 tick**
        // 恰好被调一次（脏帧门只拦 `onRender`，拦不到本函数），宿主的壁钟差值就是真实帧间隔。
        // ⛔ 不要再把 `update(dt)` 的固定步长当帧耗时 —— 那是 1/60 常数，覆层 fps 会恒显示 60。
        const now = this._clock();
        const prev = this._lastDrawAt;
        this._lastDrawAt = now;
        const frameMs = prev > 0 ? now - prev : 0;
        if (frameMs > 0) this.play.sampleDrawFrame(frameMs);
        // `[WXG-T-1109 / E4]` 拖动窗口取样委托外部诊断探针（`debugInfo` 关时不实例化）。
        if (this.play.debugInfo && frameMs > 0) {
            const probe = (this._perfProbe ??= new ShellPerfProbe());
            const snap = this.play.snapshot;
            const dragging = this.play.dragging;
            probe.sampleFrame(
                frameMs,
                dragging,
                this._stepsSinceDraw,
                snap.gridLeft,
                () => this.play.readCostForDrag(),
            );
            // `[WXG-T-1163]` 正交压测会话：仅在激活时多走一腿，未压测零开销。
            if (probe.stressActive) {
                probe.sampleStressFrame({
                    frameMs,
                    stepsSinceDraw: this._stepsSinceDraw,
                    gridLeft: snap.gridLeft,
                    camZoom: snap.camZoom,
                    dragging,
                    gliding: this.play.gliding,
                    flightCount: snap.flightCount,
                    moveEventCount: this._ux04MoveCount(),
                    drawCost: this.play.readCostForDrag(),
                });
            }
        }
        this._stepsSinceDraw = 0;
        // UI-50：唯一绘制入口 —— 可见路由自下而上画内容，最后叠调试层。
        // 基础页路由的 `draw` 闭已绑到视图入口（菜单腿 `buildMetaView` / 对局腿
        // `renderPlayPage` ⇒ `buildBeadsView`，WXG-T-420 T9）⇒ 层序与拆分前逐字一致。
        // `[WXG-T-440]` 相位 → 面板路由的幂等对账放在画之前：栈即绘制源，相位是唯一真源。
        // [WXG-T-1164] 门控同命中腿：`clear` 路由只在木牌可见时入栈。
        if (this._phase.screen === 'play') this._phase.syncPhase(this.play.phase, this.play.mode, this.play.clearPanel.visible,
            this.play.rankPanel.visible);
        this._uiRoot.draw(builder, this.play.palette);
    }

    onPause(): void {
        if (this._phase.screen === 'play') this.play.onPause();
        if (this._phase.screen === 'replay') this._replayPlayer?.pause(); // 后台暂停回放
        void this._cloudSync?.flushNow();
    }    onResume(): void {
        if (this._phase.screen === 'play') this.play.onResume();
    }

    private get _debugAllowed(): boolean {
        return this._services?.env?.debugAllowed ?? true;
    }

    /**
     * `[WXG-T-1365/1366]` 真机清档 debug 腿（仅 `debugAllowed` 调用）：优先网关 `doc.erase`
     * （env flag 门）；未开/老网关回退 `doc.batchSave` 写回默认空档。成功后停云同步并清本地
     * 存档键（含 sync 标记 / 崩溃快照），下次冷启即 L01 清档首启帧。
     * 云端失败/超时 ⇒ 不清本地（返回 `ok:false`）。
     */
    private async _debugResetSave(): Promise<ResetSaveResult> {
        if (!this._debugAllowed) return { ok: false, cloud: false, cleared: [] };
        const cloud = this._cloudSync;
        let cloudWrote = false;
        if (cloud) {
            const ok = await cloud.debugResetCloudSaves();
            if (!ok) return { ok: false, cloud: true, cleared: [] };
            cloudWrote = true;
        }
        // 旧内存档不得在重启前被再次写回（tick / onPause / dispose 均不再触云）。
        this._cloudSync = null;
        const cleared = this._localResetKeys();
        const storage = this._services?.storage;
        if (storage) {
            for (let i = 0; i < cleared.length; i += 1) storage.remove(cleared[i]!);
        }
        return { ok: true, cloud: cloudWrote, cleared };
    }

    /** 清档需删的本地键：进度/元数据/备份/崩溃快照 + 两个同步标记（`SyncedSaveStore._metaKey`）。 */
    private _localResetKeys(): string[] {
        const saveKey = this._saveKey ?? SAVE_KEY;
        const metaKey = this._metaKey ?? META_SAVE_KEY;
        return [saveKey, `${saveKey}.bak`, `${saveKey}.__sync`, metaKey, `${metaKey}.__sync`, CRASH_KEY];
    }

    dispose(): void {
        this._disposed = true;
        this._features.disposeAll();
        this._perfProbe?.reset();
        this._perfProbe = null;
        // `[WXG-T-1163]` 压测抄录柄清理（仅当全局柄仍指向本实例，不误删后继 shell 的）。
        if (this._ux04) {
            const g = globalThis as Record<string, unknown>;
            if (g.__ux04 === this._ux04) delete g.__ux04;
            this._ux04 = null;
        }
        // `[WXG-T-1180]` LV-04 样本柄清理（同 __ux04：仅当全局柄仍指向本实例才删）。
        if (this._lv04) {
            const g = globalThis as Record<string, unknown>;
            if (g.__lv04 === this._lv04) delete g.__lv04;
            this._lv04 = null;
        }
        // `[WXG-T-1365]` 真机清档 debug 柄清理（同 __ux04：仅当全局柄仍指向本实例才删）。
        if (this._resetSave) {
            const g = globalThis as Record<string, unknown>;
            if (g.__resetSave === this._resetSave) delete g.__resetSave;
            this._resetSave = null;
        }
        for (const off of this._adOffs) off();
        for (const off of this._eventOffs) off();
        const cloudSync = this._cloudSync;
        this._cloudSync = null;
        void cloudSync?.flushNow();
        this._replay.discard();
        this._replayPlayer?.dispose();
        this._replayPlayer = null;
        this._noticeActive = null;
        this._noticeQueue.clear();
        this.play.dispose();
        this.meta?.dispose();
    }
    // #endregion

    // #region replay-system 回放系统
    /** EP15-S3：录制器只读引用（S4 的「回放」入口读 `lastRecording`）。 */
    get replayRecorder(): ReplayRecorder {
        return this._replay;
    }

    /**
     * EP15-S2 托管驱动：`PLAYING` 且 `assist='bot'` 时按 450ms 节拍出手；
     * 卡死 / 触顶 ⇒ 自动暂停 + 关闭托管（轻提示归 S4 UI）。
     */
    private _tickBotAssist(dt: number): void {
        if (this.play.assist !== 'bot') {
            this._driver.reset();
            return;
        }
        const phase = this.play.phase;
        if (phase === 'level-clear' || phase === 'game-over' || phase === 'finish' || phase === 'boot') {
            this.play.setAssist('off'); // 托管不跨局 / 失败即止（GDD §2.4）
            this._driver.reset();
            return;
        }
        if (phase !== 'playing') return; // PAUSED：保留开关状态，不计时
        const event = this._driver.tick(dt * 1000, this.play);
        if (event === 'stuck' || event === 'exhausted') {
            this.play.setAssist('off');
            this.play.pauseForAssistStop();
            this._driver.reset();
        }
    }

    /** EP15-S2 演示：预计算指定关（缺省 = 「当前最远解锁关」）的 `bot-demo` 录像（跑不完 ⇒ null）。 */
    buildBotDemo(levelIndex?: number): ReplayRecording | null {
        const index = levelIndex ?? Math.max(0, this.play.maxUnlockedLevel - 1);
        return precomputeBotDemo({
            levels: this._wallBaseLevels,
            levelIndex: index,
            starsBefore: this.play.starsByLevelRaw[index] ?? 0,
        });
    }

    // ───────────────────────────────────────────────────────────── EP15-S4 回放页

    /** 进入回放页（`source='own-last'` 由结算面板钮触发；`'bot-demo'` 由菜单演示入口触发，可选指定关）。 */
    enterReplay(source: 'own-last' | 'bot-demo', levelIndex?: number): boolean {
        return this._enterReplay(source, levelIndex);
    }

    /** EP15-S4：回放页只读视图模型（每帧由 `_renderReplay` 原地写；测试/调试同源）。 */
    get replayViewModel(): Readonly<ReplayViewModel> {
        return writeReplayViewModel(this._replayVm, this._replayPlayer);
    }

    private _enterReplay(source: 'own-last' | 'bot-demo', levelIndex?: number): boolean {
        if (this._phase.screen === 'replay') return false;
        const rec = source === 'bot-demo' ? this.buildBotDemo(levelIndex) : this._replay.lastRecording;
        if (!rec) return false;
        const player = new ReplayPlayer(rec, {
            levels: this._wallBaseLevels,
            tuning: this.play.tuning,
        });
        if (!player.valid) {
            player.dispose();
            return false; // §8-12：非法数据 ⇒ 入口禁用、不崩溃
        }
        this._replayPlayer?.dispose();
        this._replayPlayer = player;
        this._replayReturn = this._phase.screen;
        this._phase.resetTo('replay');
        this._cancelPageFx();
        this._replayHint = '';
        this._replayHintMs = 0;
        this._replaySeeking = false;
        this._replayPauseModal.reset();
        this._replayPauseWasPlaying = false;
        this._beginReplayFx(1);
        return true;
    }

    /** `[WXG-T-996]` 回放页进出转场（`ux §5` 200/150；`reduceMotion` = 整段关停，沿用 D1 口径）。 */
    private _beginReplayFx(dir: 1 | -1): void {
        if (this.play.reduceMotion) {
            this._replayFxDir = 0;
            this._replayFxT = 0;
            if (dir === -1) this._finishExitReplay();
            return;
        }
        if (dir === -1 && this._replayFxDir === -1) return;
        this._replayFxDir = dir;
        this._replayFxT = 0;
    }

    private _stepReplayFx(dt: number): void {
        const dir = this._replayFxDir;
        if (dir === 0) return;
        const durMs = dir === 1 ? PANEL_IN_MS : PANEL_OUT_MS;
        this._replayFxT += dt * (1000 / durMs);
        if (this._replayFxT < 1) return;
        this._replayFxT = 0;
        this._replayFxDir = 0;
        if (dir === -1) this._finishExitReplay();
    }

    private _requestExitReplay(): void {
        const player = this._replayPlayer;
        if (!player) return;
        player.pause(); // 淡出期冻结末帧
        this._beginReplayFx(-1);
    }

    private _finishExitReplay(): void {
        const player = this._replayPlayer;
        this._replayPlayer = null;
        player?.dispose();
        this._replayFxDir = 0;
        this._replayFxT = 0;
        this._replayHint = '';
        this._replayHintMs = 0;
        this._replaySeeking = false;
        this._replayPauseModal.reset();
        this._replayPauseWasPlaying = false;
        this._phase.resetTo(this._replayReturn);
        if (this._replayReturn === 'play') this._phase.syncPhase(this.play.phase, this.play.mode,
            this.play.clearPanel.visible, this.play.rankPanel.visible);
    }

    private _renderReplay(builder: RenderModelBuilder): void {
        const player = this._replayPlayer;
        if (!player) {
            builder.setBackground(this.play.palette.background);
            return;
        }
        writeReplayViewModel(this._replayVm, player);
        const levelIndex = player.recording.context.levelIndex;
        // `[WXG-T-996]` 转场投影：淡入 = 从 12px 下方上移；淡出 = 下移；reduceMotion 无位移。
        const dir = this._replayFxDir;
        const t = this._replayFxT;
        const opacity = dir === 1 ? t : dir === -1 ? 1 - t : 1;
        const dy = this.play.reduceMotion ? 0
            : dir === 1 ? -REPLAY_FX_SHIFT * (1 - t)
                : dir === -1 ? -REPLAY_FX_SHIFT * t : 0;
        renderReplayBinding(
            {
                snapshot: player.snapshot,
                currentLevel: this._wallBaseLevels[levelIndex] ?? this._wallBaseLevels[0]!,
                model: this._replayVm,
                fade: { opacity, dy },
                hint: this._replayHint,
                safeMetrics: this._replayMetricsOfPlay(),
                pauseModalState: this._replayPauseModal.phase,
                pauseProgress: this._replayPauseModal.progress,
                pauseReduceMotion: this.play.reduceMotion,
            },
            this.play.palette,
            builder,
        );
    }

    /** `[WXG-T-1344]` 真实对局侧安全区指标（顶部面板与游戏闹钟同位；复用写槽）。 */
    private _replayMetricsOfPlay(): ReplaySafeMetrics {
        const snap = this.play.snapshot;
        this._replayMetricsBuf.hudDy = snap.hudDy;
        this._replayMetricsBuf.safeTop = snap.safeTop;
        this._replayMetricsBuf.capsuleBottom = snap.capsuleBottom;
        this._replayMetricsBuf.safeBottom = snap.safeBottom;
        return this._replayMetricsBuf;
    }

    /** `[WXG-T-1342]` 回放 chrome 布局（与绘制同源；指标取真实对局侧安全区）。 */
    private _replayLayout(): ReplayChromeLayout {
        return replayChromeLayout(this._replayMetricsOfPlay());
    }

    private _readReplayInput(): void {
        const services = this._services;
        if (!services) return;
        const snap = services.input.snapshot;
        services.viewport.screenToDesign(this._pointer, snap.x, snap.y);
        // `[WXG-T-996]` 淡出中：吞掉全部输入（含拖动），等 `_finishExitReplay`。
        if (this._replayFxDir === -1) {
            this._replaySeeking = false;
            if (snap.justDown) this.tapReplay(this._pointer.x, this._pointer.y);
            return;
        }
        if (snap.justDown) this.tapReplay(this._pointer.x, this._pointer.y);
        if (!snap.isDown || snap.justUp) {
            this._replaySeeking = false;
            return;
        }
        const player = this._replayPlayer;
        if (!player || !this._replaySeeking) return;
        // `[WXG-T-1342]` 拖动 seek：持续按指针 x 映射进度条比例更新目标步（仅步数变化才重演）。
        const layout = this._replayLayout();
        const t = (this._pointer.x - layout.progressHit.x) / layout.progressHit.w;
        const ratio = t <= 0 ? 0 : t >= 1 ? 1 : t;
        const target = Math.round(ratio * player.durationStep);
        if (target !== player.step) {
            player.seek(target);
            // `[WXG-T-996]` 静态「定位中…」：同步 seek 无法在阻塞期出帧 ⇒ 定长覆盖 250ms 窗口。
            this._replayHint = '定位中…';
            this._replayHintMs = REPLAY_SEEK_HINT_MS;
        }
    }

    /** 回放页点击（设计坐标）：传输带 / 结束条 / 暂停面板；其余位置零响应（结束条与面板期全域吞）。 */
    tapReplay(x: number, y: number): boolean {
        const player = this._replayPlayer;
        if (!player) return false;
        // `[WXG-T-996]` 淡出中：吞掉所有输入（页已不可交互，等 `_finishExitReplay`）。
        if (this._replayFxDir === -1) return true;
        this._replaySeeking = false;
        const pausePhase = this._replayPauseModal.phase;
        // `[WXG-T-1344]` 暂停面板退场 150ms：吞掉全部输入（不穿透到传输带）。
        if (pausePhase === 'closing') return true;
        const pauseOpen = pausePhase === 'opening' || pausePhase === 'open';
        const layout = this._replayLayout();
        const hit = hitReplayPage(x, y, player.ended, layout, pauseOpen);
        switch (hit) {
            case 'exit':
                // `[WXG-T-1344]` 左上设置钮 ⇒ 暂停回放并拉起模拟暂停面板（与对局暂停面板同款）。
                if (player.playing) {
                    this._replayPauseWasPlaying = true;
                    player.pause();
                } else {
                    this._replayPauseWasPlaying = false;
                }
                this._replayPauseModal.open(PANEL_IN_MS);
                return true;
            case 'pause-resume':
                this._replayPauseModal.close(PANEL_OUT_MS);
                if (this._replayPauseWasPlaying) player.play();
                this._replayPauseWasPlaying = false;
                return true;
            case 'pause-restart':
                this._replayPauseModal.close(PANEL_OUT_MS);
                this._replayPauseWasPlaying = false;
                this._replayHint = '';
                this._replayHintMs = 0;
                player.seek(0);
                player.play();
                return true;
            case 'pause-exit':
                this._replayPauseModal.reset();
                this._replayPauseWasPlaying = false;
                this._requestExitReplay();
                return true;
            case 'end-secondary':
                this._requestExitReplay();
                return true;
            case 'toggle':
            case 'end-primary':
                if (player.ended) {
                    player.seek(0);
                    player.play();
                } else if (player.playing) {
                    player.pause();
                } else {
                    player.play();
                }
                return true;
            case 'speed': {
                const speeds = REPLAY_SPEEDS;
                const next = speeds[(speeds.indexOf(player.speed) + 1) % speeds.length]!;
                player.setSpeed(next);
                return true;
            }
            case 'seek': {
                this._replaySeeking = true;
                const t = (x - layout.progressHit.x) / layout.progressHit.w;
                player.seek(Math.round(Math.max(0, Math.min(1, t)) * player.durationStep));
                // `[WXG-T-996]` 静态「定位中…」：同步 seek 无法在阻塞期出帧 ⇒ 定长覆盖 250ms 窗口。
                this._replayHint = '定位中…';
                this._replayHintMs = REPLAY_SEEK_HINT_MS;
                return true;
            }
            default:
                return false;
        }
    }
    // #endregion

    // ───────────────────────────────────────────────────────────── routing

    // #region menu-start-stamina 菜单开局与体力门
    /** 暂停次钮「回主菜单」：切菜单、清 overlay（本局弃置 + 收面板链——`play.exitToMenu()`，`[WXG-T-452]`）。 */
    showMenu(): void {
        // `[WXG-T-1189]` 必须在 `exitToMenu()`（还原 mode/游标）**之前**读禅意回展厅标志。
        const returnToGallery = this._zenReturnToGallery && this.play.mode === 'zen';
        // `[WXG-T-1191]` 结算页「回主界面」= 自然断点（spec §3.5.3）；同须先读相位再切态。
        const breakFromClear = this.play.mode === 'normal' && this.play.phase === 'level-clear';
        this._zenReturnToGallery = false;
        this.play.exitToMenu();
        this._replay.discard(); // EP15-S3：弃局 ⇒ 在录录像作废（已完成的「上一局」保留）
        this._phase.resetTo('menu');
        this.meta?.refresh(); // 回首页首帧即读最新体力（本局期间自然恢复已按壁钟结算）
        this.play.switchBgmClip(AUDIO_CLIP_BGM); // [WXG-T-1201 · v2.20] 回主菜单 ⇒ 曲1 菜单主题曲
        this._cancelPageFx();
        // `[WXG-T-1190]` 回菜单强制刷一次每日投影（每日首通后红点 / 弹窗状态须即时消隐）。
        this._refreshDaily(true);
        // `[WXG-T-1360 · spec §2.6-3]` 回厅渐进刷新 + 单槽通知出队（每次回厅最多 1 条）。
        this._markProgressiveDirty();
        this._refreshProgressive();
        this._pumpMetaNotice();
        // `[WXG-T-1039 → T-1043 甲]` 回主菜单重走起点定位腿（与 init 同源）：
        // 门票未达 ⇒ 停上一章推关页看预告知；门票已达成 ⇒ 落下一章页；同页 seek = 无感。
        this._menu.seek(this._proj.startArcPage());
        // `[WXG-T-1189 · TODO-MT-03]` 展厅禅意局完工/暂停「回展厅」⇒ 无缝回展厅并保留章节下标。
        if (returnToGallery) {
            this._openGallery(true);
            return;
        }
        this._emitOverlay(true);
        // [WXG-T-1191] 先完成切态再静默评估插屏（非阻断，§3.5.3「先切换后展示」口径）。
        if (breakFromClear) this._maybeTriggerNaturalBreakInterstitial('menu-from-clear');
    }

    /**
     * 主菜单主钮「开始游戏」：`[WXG-T-1288]` 用户令「不是开始最新的没有通关的小关，而是当前
     * 打过的进度，这个不对」⇒ 目标取 {@link _nextStartIndex}（纯星账 + 解锁前沿推导，与
     * `lastPlayedIndex` 无关），⛔ 不读 `lastPlayedIndex`——回放旧关会把续玩位带回已通关旧关。
     * 过关由 `_persistProgress` 推进续玩位、`_startLevel` 内 `unlockAcrossArc` 仍棘轮跟随。
     * 真机反馈裁定（WXG-T-165）——「回主菜单」弃本局棋盘、关卡解锁进度留。
     * @returns true 当且仅当已进入玩法（0 心 ⇒ false，留在菜单走广告加心激励位）。
     */
    startGame(): boolean {
        return this._startLevel(this._nextStartIndex());
    }

    /**
     * `[WXG-T-1288]` 主钮目标关（星账只读引用、整数比较，零分配；与 `lastPlayedIndex` 无关）：
     * ① 推进到**解锁范围内第一个 0 星关**（T-912 高亮 / T-913 陈列同口径；真实档
     *    「前沿之前必有星」⇒ 即最新未通关小关）；
     * ② 全推到前沿且下一章门票成立（T-920 `unlockedFrontier` 同判据）⇒ 取下一章章首；
     * ③ 本章全通但下一章未开（门票差星 / 敬请期待）⇒ 取本章章末 boss（`levelRefs` 末关＝最新解锁关）；
     * ④ 无归属（dev 导入关等）⇒ 回落解锁范围内最新解锁关（钳位不越界）。
     */
    private _nextStartIndex(): number {
        const stars = this.play.starsByLevelRaw;
        const count = this.play.levelCount;
        const max = Math.max(0, Math.min(this.play.maxUnlockedLevel, count));
        for (let i = 0; i < max; i += 1) {
            if ((stars[i] ?? 0) === 0) return i;
        }
        const arc = arcIndexOfLevel(max - 1);
        if (arc >= 0) {
            const f = this._proj.unlockedFrontier(arc + 1);
            if (f > max && f <= count) return f - 1;
            const refs = ARCS[arc]?.levelRefs;
            const lastRange = refs?.[refs.length - 1];
            if (lastRange !== undefined) {
                return Math.max(0, Math.min(lastRange[1] - 1, max - 1, count - 1));
            }
        }
        return Math.max(0, Math.min(max - 1, count - 1));
    }

    /**
     * 进玩法统一下入口：扣心→推续玩位→切屏→`goToLevel(index)` 装配该局。0 心不切屏：
     * 留本页 + 拉起**既有**广告加心激励位（EP13-S3 · `tls §4-R7`，零新数值）。
     *
     * 扣心**之后**恒调 `unlockAcrossArc(index)` 把两根进度指针棘轮到该关——三条入口同源：
     * 主钮重进续玩位（幂等早退零写盘）、墙格改关跟随（EP12-S6 §5.4 口径①）、
     * 门票放行的章首关棘轮到章首；试玩全开在其内部早退不污染存档。
     * （真机反馈 2026-12-14：过关回菜单后主钮直推新解锁关。）
     */
    private _startLevel(index: number): boolean {
        if (!this.meta) return false;
        // `[WXG-T-1360 · spec §2.6-5]` 渐进开启：L01–L03 免扣体力；A00 低体力先发一次性茶歇。
        this._tryApprenticeTeaBreak(index);
        const needsStamina = this._shouldChargeStartStamina(index);
        if (!this._debugInfiniteStamina && needsStamina && !this.meta.spendStamina(STAMINA_START_COST)) {
            if (isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.staminaRefill)) {
                this._requestStaminaRefill();
            } else {
                // 空位（WXG-T-1268）⇒ 弹既有体力不足弹窗反馈（加心钮投影禁用态 + 等恢复），
                // ⛔ 无假广告腿、⛔ 无声死点击；体力量足后照常进入。
                this._phase.openModal('stamina-empty');
                this._emitOverlay(true);
            }
            return false;
        }
        // `[WXG-T-1360]` 开新局前清当前通知（已写 seenNoticeMask），并按最新阶位注入修饰器。
        this._dismissMetaNotice();
        if (this._progressiveUnlock) {
            this._refreshProgressive();
            this._applyApprenticeFlow();
        }
        this.play.unlockAcrossArc(index);
        this._zenReturnToGallery = false; // [WXG-T-1189] 普通进关 ⇒ 禅意回展厅标志复位
        this._phase.resetTo('play');
        this._cancelPageFx();
        this._emitOverlay(false);
        this.play.goToLevel(index); // 棋盘复位到该关初始（关卡指针/解锁进度不变）
        this.play.armLevelEnterCurtain(); // `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场
        return true;
    }

    /**
     * `[WXG-T-1191]` 插屏频控器（spec §3.5.1）：`init` 启动预建（见 {@link init} 注释），本 getter
     * 仅作无 `init` 直调兜底。`totalClears` 初始化 = 账号星账（≥1 星关数），防新 session 重置
     * 新手保护；标量循环零分配，仅建一次。
     */
    private get _pacer(): InterstitialPacer {
        if (!this._iaaPacer) {
            let cleared = 0;
            for (const s of this.play.starsByLevelRaw) if (s > 0) cleared++;
            this._iaaPacer = new InterstitialPacer({ clock: this._clock, totalClears: cleared });
        }
        return this._iaaPacer;
    }

    /**
     * `[WXG-T-1191 · TODO-MT-05]` 自然断点插屏（spec §3.5.3）：三门频控评估后静默点火；
     * 无论是否展示、成功失败 ⇒ ⛔ 永不阻断界面流转；每次评估恰发 1 条 `iaa:interstitial`。
     */
    private _maybeTriggerNaturalBreakInterstitial(trigger: string): void {
        const services = this._services;
        if (!services) return;
        const placement = BEADS_INTERSTITIAL_PLACEMENTS.naturalBreak;
        const verdict = this._pacer.evaluate();
        // `=== false` 而非 `!`：Cocos 镜像 tsc 跑 `strict:false`（strictNullChecks 关），
        // 布尔判别式在 `!x.allowed` 形态下不收窄 ⇒ `verdict.reason` 报 TS2339。
        if (verdict.allowed === false) {
            emitIaaInterstitial(services.events, { placement, trigger, shown: false, reason: verdict.reason });
            return;
        }
        requestInterstitialAd(services, placement, (shown) => {
            if (shown) this._pacer.markShown();
            emitIaaInterstitial(services.events, {
                placement,
                trigger,
                shown,
                reason: shown ? 'shown' : 'unavailable',
            });
        });
    }

    /**
     * 菜单侧 0 心广告加心位（§3.11 第二 live 位；§3.14 v1.99 固定加心、可突破上限）。
     * 无广告服务/无 meta/已有在飞/日限用尽 ⇒ 零副作用（被拒即停在本页，可再点）。
     * `[WXG-T-1191]` 补全 `iaa:*` 漏斗与冷却重置（发奖腿只认在途标，防广播腿双计）。
     */
    private _requestStaminaRefill(): void {
        const services = this._services;
        if (!services || !this.meta || this._refillPending) return;
        if (!this.meta.canWatchHeartAd) return; // 日限用尽 ⇒ 不拉广告（满心也可看，§3.14 v1.99）
        // 未配位 ⇒ 零假请求零漏斗噪音（WXG-T-1268）；菜单反馈腿见 `_startLevel` 0 心分支。
        if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.staminaRefill)) return;
        this._refillPending = true;
        emitIaaFunnel(services.events, 'click', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
        requestRewardedAd(services, BEADS_AD_PLACEMENTS.staminaRefill, {
            onRewarded: () => {
                if (!this._refillPending) return;
                this._refillPending = false;
                this.meta?.grantAdHearts();
                this._pacer.recordRewardedAd();
                emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            },
            onDismissed: () => {
                if (!this._refillPending) return;
                this._refillPending = false;
                emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            },
            onError: () => {
                if (!this._refillPending) return;
                this._refillPending = false;
                emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.staminaRefill });
            },
        });
    }

    /**
     * `[WXG-T-1191 · T-Fix-04]` 材质试用广告位能力守卫（与 `BeadsGame._reviveAdUsable` /
     * `clearDoubleAvailable` 同口径）：未声明广告能力的宿主（web/node/harness）`?? true` 保演示语义；
     * 小游戏宿主且 `capabilities.ads` 显式关闭该位 ⇒ 不可用。`skin-tap` 曝光（`iaa:offer`）与
     * `skin-confirm-trial` 点击门两处共用 ⇒ 无广告位不出假入口、不发假曝光。
     */
    private _materialTrialAdUsable(services: GameServices): boolean {
        return isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.materialTrial);
    }

    /**
     * `[WXG-T-1191 · T-Fix-02]` 材质试用发奖收口（handlers 腿与 init 广播腿共用，单飞守卫）。
     * 扣次成功才设体验态 + 记漏斗；⛔ 不写 settings/存档（§3.4.1 零污染）。
     * 收弹窗前守卫 `overlay === 'skin-confirm'`：广告在飞期间用户已关确认页 ⇒ 不误关底层 skins。
     */
    private _finishMaterialTrialRewarded(): void {
        if (!this._materialTrialPending) return;
        this._materialTrialPending = false;
        const services = this._services;
        const styleId = this._materialTrialStyleId;
        this._materialTrialStyleId = null;
        if (!services || styleId === null) return;
        if (this.meta?.consumeMaterialTrialAd()) {
            this.play.setTrialBeadStyle(styleId);
            this._pacer.recordRewardedAd();
            emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
        }
        if (this._phase.overlay === 'skin-confirm') {
            this._clearSkinConfirm();
            this._phase.close();
            this._emitOverlay(false);
        }
    }

    /** 未看完关闭 ⇒ 零扣次零设态、弹窗保留可重试（§3.4.2），只清在途标 + 记漏斗。 */
    private _finishMaterialTrialDismissed(): void {
        if (!this._materialTrialPending) return;
        this._materialTrialPending = false;
        const services = this._services;
        const styleId = this._materialTrialStyleId;
        this._materialTrialStyleId = null;
        if (services && styleId !== null) {
            emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
        }
    }

    /** 广告报错 ⇒ 同关闭腿（零扣次、可重试），漏斗记 error。 */
    private _finishMaterialTrialError(): void {
        if (!this._materialTrialPending) return;
        this._materialTrialPending = false;
        const services = this._services;
        const styleId = this._materialTrialStyleId;
        this._materialTrialStyleId = null;
        if (services && styleId !== null) {
            emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
        }
        this._showShellToast(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
    }

    private _showShellToast(text: string, ttlMs: number, tone: ToastTone = 'info'): void {
        this._shellToastText = text;
        this._shellToastTone = tone;
        this._shellToastTtlMs = ttlMs;
        this._shellToastElapsedMs = 0;
        this._shellToastTotalMs = ttlMs;
    }

    private _readToastState(): UiToastState {
        if (this._shellToastText !== '') {
            const out = this._uiToast;
            out.text = this._shellToastText;
            out.tone = this._shellToastTone;
            out.largeText = this.play.largeText;
            const enterT = this._shellToastElapsedMs >= 180 ? 1 : this._shellToastElapsedMs / 180;
            const exitT = this._shellToastTotalMs > 0 && this._shellToastTtlMs < 220
                ? Math.max(0, this._shellToastTtlMs / 220)
                : 1;
            out.alpha = enterT < exitT ? enterT : exitT;
            out.dy = this.play.reduceMotion ? 0 : -6 * (1 - enterT) * (1 - enterT);
            return out;
        }
        return this.play.toastState(this._uiToast);
    }

    /** 道具超限购买扣款（§3.6 v1.80）：豆子够则扣并放行，否则 false（play 侧只落轻提示）。 */
    private _buyPowerup(type: PowerupType): boolean {
        const meta = this.meta;
        if (!meta) return false;
        return meta.spendCoins(powerupBuyPrice(type));
    }

    /**
     * Drive a menu tap in design space (tests/harness without faking pointer
     * events — mirrors `BeadsGame.tapDesign`). @returns true when consumed.
     * ⚠ **未解锁作品格 / 越界槽 = `false`**（零热区零事件口径的机械可证面：不被任何控件消费，
     * 与真输入通道 `_readMenuInput` 走同一个 {@link _dispatchMetaTap}）。
     */
    tapMeta(x: number, y: number): boolean {
        return this._dispatchMetaTap(x, y);
    }

    /**
     * 测试 / harness：设置可视窗滚动量（钳位 `[0, settingsScrollLimit()]`，与拖拽路径同口径）。
     * 滚到底部之后的行（第 6 行起）只有滚动后才在窗内，单测靠它点中这些行。
     */
    setSettingsScroll(y: number): void {
        const max = settingsScrollLimit(this._debugAllowed);
        this._settingsScroll = y < 0 ? 0 : y > max ? max : y;
    }

    /** 命中 + 派发的唯一腿（菜单 / overlay 共用）；返回是否被控件消费。 */
    private _dispatchMetaTap(x: number, y: number): boolean {
        // `[WXG-T-1116]` 调试面板画在 UiRoot 最后（恒置顶）：菜单腿 tap 先判它，命中即吞。
        if (this.play.tapDebugPanel(x, y)) return true;
        // `[WXG-T-1360 · spec §2.6-3]` 任意菜单点击关闭当前通知气泡并写回 seenNoticeMask。
        if (this._noticeActive !== null) this._dismissMetaNotice();
        // `[WXG-T-1265]` 命中走门控封装（隐藏态吞公告入口；档位透传 ⇒ 与绘制同表，⛔ 幽灵热区）。
        const btn = this._hitMetaGated(x, y);
        if (!btn) return false;
        return this._applyMetaAction(btn);
    }

    /**
     * `[WXG-T-1265]` 命中腿封装（spec §3.4 门控）：与 `hitTestMeta` 同参同缓存，
     * 唯一差异 = 公告入口隐藏态（开关关 / 空表）时**吞掉** `'open-announcements'` 命中
     * ⇒ 不登记按下态、不派发、不发事件（绘制腿 `meta-menu` 同闸门 ⇒ 零绘制命令，金样本零漂移）。
     */
    private _hitMetaGated(x: number, y: number): MetaButton | null {
        // `[WXG-T-1335 · P3-C4]` 备料单隐藏腿（spec §3.6）：与 `meta-view.ts` 绘制腿同式——
        // 逐槽「未领且未完成」位掩码 + `canSwapTaskAd` 总门。
        const prep = this._dailyPrepCache;
        const prepCanSwap = prep?.canSwapTaskAd === true;
        let prepSwapMask = 0;
        if (prepCanSwap && prep !== null) {
            const tasks = prep.tasks;
            for (let i = 0; i < tasks.length && i < 3; i += 1) {
                const task = tasks[i];
                if (task !== undefined && !task.claimed && !task.completed) prepSwapMask |= 1 << i;
            }
        }
        // `[WXG-T-1360 · T-Fix-01]` 签到单页兼容门与 `_metaViewData` 同源：未开备料单时
        // `signinTab = undefined`（视图画 `medium` 单页日历），命中腿必须同参 ⇒ 否则按
        // `tall` 双页签算热区，L02–L06 玩家点不到「领取 / ✕」且留幽灵热区。
        const hitSigninTab = !this._progressiveUnlock || this._unlockFlags?.dailyPrepTabVisible === true
            ? this._signinTab
            : undefined;
        // `[WXG-T-1360 · T-Fix-02]` 「工坊研习」页无印章分页器（`stampsTotal = 0` ⇒ totalPages=1）
        // 与绘制同源，清 `stamps-page-*` 幽灵热区。
        const hitStampsTotal = this._progressiveUnlock && this._galleryRightTab === 'apprentice'
            ? 0
            : (this._stampsCache?.totalCount ?? 16);
        const btn = hitTestMeta(
            this._phase.overlay,
            x,
            y,
            this._viewData.anchors,
            this._settingsScroll,
            this._debugAllowed,
            this._viewData.skinConfirmMode ?? 'buy',
            this._skinsTab,
            this._skinsPage,
            hitSigninTab,
            prepCanSwap,
            this._galleryTab,
            this._stampsPage,
            hitStampsTotal,
            prepSwapMask,
            this._powerupUpgradeEnabled,
        );
        if (btn !== null && btn.id === 'open-announcements' && !this.announcementsVisible) return null;
        // `[WXG-T-1360 · spec §2.6-2]` 渐进开启隐藏入口 ⇒ 吞点击（零路由 / 零音效 / 零事件）。
        if (btn !== null && this._hiddenByProgressive(btn.id)) return null;
        return btn;
    }

    /** `[WXG-T-1360]` 当前渐进矩阵下该菜单钮是否隐藏（非渐进 / 未刷新 ⇒ 恒 `false`）。 */
    private _hiddenByProgressive(id: MetaAction): boolean {
        if (!this._progressiveUnlock) return false;
        // `[WXG-T-1360 · T-Fix-02]` 「工坊研习」页无分页器 ⇒ 吞印章翻页幽灵热区。
        if ((id === 'stamps-page-prev' || id === 'stamps-page-next') && this._galleryRightTab === 'apprentice') {
            return true;
        }
        const f = this._unlockFlags;
        if (f === undefined) return false;
        switch (id) {
            case 'open-gallery': return !f.openGallery;
            case 'open-signin': return !f.openSignin;
            case 'open-skins': return !f.openSkins;
            case 'open-rank': return !f.openRank;
            case 'open-daily': return !f.openDaily;
            case 'bot-demo': return !f.botDemo;
            case 'cat-pet': return !f.catPet;
            case 'open-levels':
            case 'carousel-prev':
            case 'carousel-next':
            case 'pick-level':
                return !f.carouselAndLevels;
            default:
                return false;
        }
    }
    // #endregion

    // #region meta-action-dispatch 元动作分派与装扮馆
    /** @returns false = 该点未消费任何状态变更（留菜单、不扣心、不发事件）。 */
    private _applyMetaAction(btn: MetaButton): boolean {
        const action: MetaAction = btn.id;
        if (this._hiddenByProgressive(action)) return false;
        switch (action) {
            case 'start':
                this.startGame();
                return true;
            // `[WXG-T-993]` EP15 演示入口；`[WXG-T-1343]` 起先开选关弹窗（demo 用途）：
            // 选已开通关卡 → 关卡详情 → 详情 CTA「看演示」⇒ 该关 `bot-demo` 回放。
            case 'bot-demo':
                return this._openLevelsFromMenu('demo');
            case 'open-gallery':
                this._openGallery();
                return true;
            case 'gallery-prev-arc':
            case 'gallery-next-arc':
                this._stepGalleryArc(action === 'gallery-prev-arc' ? -1 : 1);
                return true;
            case 'gallery-pick':
                return this._openGalleryCard(btn.slot ?? -1);
            case 'close-gallery':
            case 'dismiss-gallery':
                this._closeGallery();
                return true;
            case 'gallery-select-style':
                this._selectGalleryStyle(btn.slot ?? -1);
                return true;
            // [WXG-T-1187] 纪念卡「分享海报」：动态海报导出 + 分享派发（零玩法副作用）。
            case 'gallery-share-poster':
                return this._shareGalleryPoster();
            // [WXG-T-1189 · TODO-MT-03] 纪念卡「禅意重拼」：已通关画作免体力进 zen 模式（Q1/Q2=A）。
            case 'gallery-start-zen':
                return this._startGalleryZen();
            case 'close-gallery-card':
            case 'dismiss-gallery-card':
                this._closeGalleryCard();
                return true;
            // `[WXG-T-1190 · TODO-MT-04]` 每日入口（Q2=A）：开弹窗前强制刷新一次投影
            // （跨日 / 同日首通后重开都拿到最新态），并把当日键同步给 play（`daily` 榜查询 key）。
            case 'open-daily':
                this._refreshDaily(true);
                this._phase.openModal('daily');
                this._emitOverlay(true);
                this._beginMenuEnter();
                return true;
            case 'daily-start':
                return this._startDaily();
            // 先关每日弹窗再开今日好友榜（spec §6 Scenario 6：防遮挡；榜画在菜单底页容器）。
            case 'daily-open-rank':
                this._phase.close();
                this._emitOverlay(false);
                this.play.openRank('daily', this._dailyCache.dateKey);
                return true;
            case 'close-daily':
            case 'dismiss-daily':
                this._phase.close();
                this._emitOverlay(false);
                return true;
            // `[WXG-T-1265]` 公告入口：隐藏态（开关关 / 空表）点击完全无响应（spec §3.4 门控）。
            case 'open-announcements':
                if (!this.announcementsVisible) return false;
                this._phase.openModal('announcements');
                this._emitOverlay(true);
                this._beginMenuEnter();
                return true;
            case 'close-announcements':
            case 'dismiss-announcements':
                this._phase.close();
                this._emitOverlay(false);
                return true;
            // `[WXG-T-1265]` 通用提示弹窗关闭（reject 落库失败后的「知道了」/ ✕ / 牌外）。
            case 'close-notice-alert':
            case 'dismiss-notice-alert':
                this._phase.close();
                this._emitOverlay(false);
                return true;
            // `[WXG-T-1265]` 设置弹窗「玩家昵称」行：拉起宿主输入，未注入 ⇒ 无操作不抛错。
            case 'edit-nickname':
                void this._promptNickname();
                return true;
            case 'open-levels':
                // menu-architecture §1.3 第五轮：主菜单走马灯卡 = 菜单唯一选关入口（点卡 → 开 `levels` overlay）。
                // EP13-S4 · R13：末页空橱窗无大关实体 ⇒ 零事件；`[WXG-T-919]` 锁态章 ⇒ 零事件（见 `_openLevelsFromMenu`）。
                return this._openLevelsFromMenu();
            // `[WXG-T-280]` 橱窗 ◀▶：只在锚定档热区表里存在 ⇒ 静态档零影响；语义 = 已通序翻页（集合归本 shell）。
            case 'carousel-prev':
                this._menu.nudge(-1, this._clock());
                return true;
            case 'carousel-next':
                this._menu.nudge(1, this._clock());
                return true;
            case 'pick-level': {
                const slot = btn.slot;
                // 陈列序 = 配置文件顺序（恒等，槽位 = 关索引）；映射仍经 `_wallSlotsFor()`（保留 slot 间接层，视图契约不变）。
                const levelIdx = slot === undefined ? undefined : this._wallSlotsFor()[slot];
                if (levelIdx === undefined) return false;
                // `[WXG-T-601]` 选关卡卡 → **关卡详情弹窗**（2026-11-08 用户令）：
                // 闸门判据与原直进路径同源，只是放行产物从 `_startLevel` 换成「置详情态 + 开
                // `level-detail` 弹窗」；真正进关挪到详情的 `start-detail`（取消/返回零副作用）。
                // `[WXG-T-920]` 解锁 = `_unlockedFrontier`（**唯一判据**）：门票成立 ⇒ 章首关必已解锁，
                // 旧「线性 + slot===0 门票」两腿合并到本函数；章首之外仍越不过。
                if (levelIdx + 1 > this._proj.unlockedFrontier(this._phase.levelsArc)) return false;
                this._viewData.detailLevelIndex = levelIdx;
                this._viewData.detailLevel = this._wallBaseLevels[levelIdx];
                this._viewData.detailDemo = this._levelsPurpose === 'demo';
                // `[WXG-T-602]` 副标题「大关名·第 N 关」：页内大关固定 ⇒ 直接投影 `ARCS[levelsArc].title`。
                this._viewData.detailChapterTitle = ARCS[this._phase.levelsArc]?.title;
                // `[WXG-T-1135]` 双标签：难度只取 `difficultyOf().label`（色数口径），视图不自查关表。
                // `[WXG-T-1179]` 同一次 `difficultyOf` 结果顺带投影 `.c/.n` 给橱窗说明行（零重复计算）。
                const diff = this._viewData.detailLevel ? difficultyOf(this._viewData.detailLevel) : undefined;
                this._viewData.detailTierLabel = diff?.label;
                this._viewData.detailColorCount = diff?.c;
                this._viewData.detailBeadCount = diff?.n;
                // `[WXG-T-1344]` 教学提示：每次开详情（含演示入口）用注入 rng 抽一行（L4，禁
                // Math.random）；池空 ⇒ undefined（视图不画）。投影自生成后本次打开内恒定。
                const tipCount = LEVEL_DETAIL_TIPS.length;
                if (tipCount > 0) {
                    const raw = this._services ? this._services.rng.next() : 0;
                    const tipIdx = Math.min(tipCount - 1, Math.floor(Math.max(0, raw) * tipCount));
                    this._viewData.detailTip = LEVEL_DETAIL_TIPS[tipIdx];
                } else {
                    this._viewData.detailTip = undefined;
                }
                // `[WXG-T-1231]` 匠人订单胶囊：仅**正常打关**详情且该关**已 3★** 时投影（未满 3★ 恒
                // undefined ⇒ 零图元、金样本零漂移）。`[WXG-T-1344]` 用户令：提示性质信息，演示入口
                // 详情页不显示 ⇒ `_levelsPurpose === 'demo'` 一律不投。派单走生产
                // `artisanOrderForLevel`（同关恒定），完成态读 meta 徽记真源。
                if (this._levelsPurpose !== 'demo' && (this.play.starsByLevel[levelIdx] ?? 0) >= 3 && this._viewData.detailLevel) {
                    const uid = levelIdOf(this._viewData.detailLevel);
                    const order = artisanOrderForLevel(
                        uid,
                        this._viewData.detailLevel.time,
                        this._viewData.detailLevel.starTierK,
                        diff?.n,
                    );
                    this._viewData.detailArtisanOrder = {
                        title: order.title,
                        desc: order.desc,
                        completed: this.meta?.hasArtisanOrder(uid) ?? false,
                    };
                } else {
                    this._viewData.detailArtisanOrder = undefined;
                }
                this._phase.openModal('level-detail');
                this._emitOverlay(true);
                this._beginMenuEnter();
                return true;
            }
            // `[WXG-T-601]` 关卡详情「开始」CTA：复核闸门（与 `pick-level` 同一 `_unlockedFrontier` 判据
            // ⇒ 详情停留期间进度推进不会越权开锁），然后走原直进腿。
            // 续玩位棘轮已收拢进 `_startLevel`（恒调 `unlockAcrossArc`）：门票放行的章首关
            // 同样在扣心后把推进位棘轮到章首（`[WXG-T-920]` 判据收拢后口径不变）。
            case 'start-detail': {
                const levelIdx = this._viewData.detailLevelIndex;
                if (levelIdx < 0) return false;
                if (levelIdx + 1 > this._proj.unlockedFrontier(this._phase.levelsArc)) return false;
                // `[WXG-T-1343]` 演示态：不扣心 / 不走体力闸门；预计算失败 ⇒ 留详情弹窗零事件。
                if (this._levelsPurpose === 'demo') {
                    if (!this._enterReplay('bot-demo', levelIdx)) return false;
                    this._clearDetailLevel();
                    return true;
                }
                if (!this._debugInfiniteStamina && this.meta && this._shouldChargeStartStamina(levelIdx)) {
                    this._tryApprenticeTeaBreak(levelIdx);
                    if (this.meta.stamina < STAMINA_START_COST) {
                        this._phase.openModal('stamina-empty');
                        this._emitOverlay(true);
                        this._beginMenuEnter();
                        return true;
                    }
                }
                this._clearDetailLevel();
                this._startLevel(levelIdx);
                return true;
            }
            case 'studio-import':
                this._importFromStudio();
                return true;
            case 'open-signin':
                // `[WXG-T-1335 · P3-C4]` 重开签到复位日历页签 + 强刷备料单投影（当日进度即时可见）。
                this._signinTab = 'calendar';
                this._markProgressiveDirty();
                this._refreshProgressive();
                this._refreshDailyPrep();
                this._phase.openModal('signin');
                this._emitOverlay(true);
                this._beginMenuEnter();
                return true;
            case 'open-settings':
                // `[WXG-T-935]` 每次打开回到顶部（重开不闪上次滚位）。
                this._settingsScroll = 0;
                this._settingsPressInView = false;
                this._settingsDragging = false;
                this._phase.openModal('settings');
                this._emitOverlay(true);
                this._beginMenuEnter();
                return true;
            // `[WXG-T-363]` 装扮馆入口（设置弹窗行5 左格，钮面与原换肤循环钮同串）。
            case 'open-skins':
                // `[WXG-T-1331]` 重开装扮馆复位到「珠面」第 0 页。
                this._skinsTab = 'bead-style';
                this._skinsPage = 0;
                this._viewData.skinsTab = 'bead-style';
                this._viewData.skinsPage = 0;
                this._phase.openModal('skins');
                this._emitOverlay(true);
                this._beginMenuEnter();
                return true;
            case 'skins-tab-bead':
            case 'skins-tab-mat':
            case 'skins-tab-vfx':
            case 'skins-tab-powerup': {
                if (action === 'skins-tab-powerup' && !this._powerupUpgradeEnabled) return false;
                const tab: SkinsTabKind = action === 'skins-tab-powerup'
                    ? 'powerup-upgrade'
                    : action === 'skins-tab-vfx'
                        ? 'vfx-tray'
                        : action === 'skins-tab-mat' ? 'table-mat' : 'bead-style';
                this._skinsTab = tab;
                this._skinsPage = 0;
                this._viewData.skinsTab = tab;
                this._viewData.skinsPage = 0;
                return true;
            }
            case 'skins-page-prev':
            case 'skins-page-next': {
                const total = skinsTotalPages(this._skinsTab);
                const next = this._skinsPage + (action === 'skins-page-next' ? 1 : -1);
                this._skinsPage = next < 0 ? 0 : next > total - 1 ? total - 1 : next;
                this._viewData.skinsPage = this._skinsPage;
                return true;
            }
            // `[WXG-T-432]` 主菜单好友榜：榜页唯一总榜 `settle-total`（ADR-0035 §3.2 Q1=B）。
            case 'open-rank':
                // [T-Fix-03] 先同步当日键（首帧前/跨午夜直点榜再切 `tab-daily` ⇒ ⛔ 空或旧 key）。
                this._refreshDaily(false);
                this.play.openRank('settle-total', '');
                return true;
            // `[WXG-T-363 · ux v1.59]` 装扮馆点卡（珠面风格）：已穿戴 = 恒等零操作；
            // 未拥有 / 已拥有未穿戴 = 弹出二次确认对话框（`skin-confirm`），确认后再执行买断/穿戴。
            case 'skin-tap': {
                const slot = btn.slot ?? -1;
                const m = this.meta;
                if (this._skinsTab === 'powerup-upgrade') {
                    // `[WXG-T-1362 · spec §2.2]` 道具升级卡：满阶拒弹 + 轻 Toast；否则开二钮升级确认页。
                    if (!this._powerupUpgradeEnabled || !m) return false;
                    const type = ALL_POWERUP_TYPES[slot];
                    if (!type) return false;
                    if (m.powerupLevel(type) >= POWERUP_MAX_LEVEL) {
                        this._showShellToast('已升至满阶', 2000, 'info');
                        return true;
                    }
                    this._viewData.skinConfirmIndex = slot;
                    this._viewData.powerupConfirmType = type;
                    this._viewData.skinConfirmMode = 'upgrade-powerup';
                    this._phase.openModal('skin-confirm');
                    this._emitOverlay(true);
                    this._beginMenuEnter();
                    return true;
                }
                if (this._skinsTab === 'vfx-tray') {
                    // `[WXG-T-1357]` 光效托盘页签：已穿戴零弹窗，已拥有弹 `'equip'`、
                    // 未拥有弹 `'buy-vfx'`（二钮零试用钮），⛔ 不发试用曝光。
                    const theme = registeredVfxThemes()[slot];
                    if (!theme) return false;
                    if (theme.id === this.play.vfxThemeId) return true;
                    const ownedVfx = !m || m.ownsVfxTheme(theme.id);
                    if (!ownedVfx && VFX_THEME_PRICES_COINS[theme.id] === undefined) return false;
                    this._viewData.skinConfirmIndex = slot;
                    this._viewData.skinConfirmMode = ownedVfx ? 'equip' : 'buy-vfx';
                    this._phase.openModal('skin-confirm');
                    this._emitOverlay(true);
                    this._beginMenuEnter();
                    return true;
                }
                if (this._skinsTab === 'table-mat') {
                    // `[WXG-T-1331]` 台面垫页签：注册序下标读 `registeredSkins()`；已穿戴零弹窗，
                    // 已拥有弹 `'equip'`、未拥有弹 `'buy-mat'`（⛔ 不发试用曝光）。
                    const skin = registeredSkins()[slot];
                    if (!skin) return false;
                    if (skin.id === this.play.skinId) return true;
                    const ownedMat = !m || m.ownsSkin(skin.id);
                    if (!ownedMat && SKIN_PRICES_COINS[skin.id] === undefined) return false;
                    this._viewData.skinConfirmIndex = slot;
                    this._viewData.skinConfirmMode = ownedMat ? 'equip' : 'buy-mat';
                    this._phase.openModal('skin-confirm');
                    this._emitOverlay(true);
                    this._beginMenuEnter();
                    return true;
                }
                const styleId = skinHallStyleIds()[slot];
                if (!styleId) return false;
                if (styleId === this.play.beadStyle) return true;
                const owned = !m || m.ownsBeadStyle(styleId);
                if (!owned && BEAD_STYLE_PRICES_COINS[styleId] === undefined) return false;
                this._viewData.skinConfirmIndex = slot;
                this._viewData.skinConfirmMode = owned ? 'equip' : 'buy';
                this._phase.openModal('skin-confirm');
                this._emitOverlay(true);
                this._beginMenuEnter();
                // `[WXG-T-1191]` buy 态且试用可用 ⇒ 发 1 次试用曝光（漏斗分母，spec §3.5.4）。
                // `[WXG-T-1191 · T-Fix-04]` 补广告位能力守卫（与点击门同口径 ⇒ 无位不发假曝光）。
                if (
                    !owned && m && this._services && m.canWatchMaterialTrialAd
                    && this.play.trialBeadStyle !== styleId
                    && this._materialTrialAdUsable(this._services)
                ) {
                    emitIaaFunnel(this._services.events, 'offer', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
                }
                return true;
            }
            case 'skin-confirm-ok': {
                if (this._skinsTab === 'powerup-upgrade') {
                    // `[WXG-T-1362 · spec §2.2]` 道具升级确认：余额不足不关窗 + 轻 Toast；成功同步等级并关窗。
                    const type = this._viewData.powerupConfirmType;
                    if (!type) {
                        this._clearSkinConfirm();
                        this._phase.close();
                        this._emitOverlay(false);
                        return false;
                    }
                    const m = this.meta;
                    if (!m) return false;
                    const res = m.upgradePowerup(type);
                    if (!res.ok) {
                        this._showShellToast('豆子不足，暂无法升级', 2000, 'warning');
                        return false;
                    }
                    this.play.setPowerupLevels(m.powerupLevels);
                    this._clearSkinConfirm();
                    this._phase.close();
                    this._emitOverlay(false);
                    this._showShellToast(`已升至 Lv${m.powerupLevel(type)}`, 2000, 'success');
                    return true;
                }
                if (this._skinsTab === 'vfx-tray') {
                    // `[WXG-T-1357]` 光效托盘确认：`'buy-vfx'` 失败留弹窗，成功 / `'equip'` 后穿主题并收弹窗。
                    const theme = registeredVfxThemes()[this._viewData.skinConfirmIndex ?? -1];
                    const mode = this._viewData.skinConfirmMode;
                    if (!theme) {
                        this._clearSkinConfirm();
                        this._phase.close();
                        this._emitOverlay(false);
                        return false;
                    }
                    const m = this.meta;
                    const useTicket = m ? m.stampDiscountTickets > 0 : false;
                    if (mode === 'buy-vfx' && m && !m.ownsVfxTheme(theme.id) && !m.buyVfxTheme(theme.id, useTicket)) {
                        return false;
                    }
                    this.play.wearVfxTheme(theme.id);
                    this._clearSkinConfirm();
                    this._phase.close();
                    this._emitOverlay(false);
                    this._markProgressiveDirty();
                    this._evaluateAndUnlockStamps();
                    return true;
                }
                if (this._skinsTab === 'table-mat') {
                    // `[WXG-T-1331]` 台面垫确认：`'buy-mat'` 余额不足返 false（零扣款、保留弹窗可取消），
                    // 成功 / `'equip'` 后穿肤并收弹窗。
                    const skin = registeredSkins()[this._viewData.skinConfirmIndex ?? -1];
                    const mode = this._viewData.skinConfirmMode;
                    if (!skin) {
                        this._clearSkinConfirm();
                        this._phase.close();
                        this._emitOverlay(false);
                        return false;
                    }
                    const m = this.meta;
                    const useTicket = m ? m.stampDiscountTickets > 0 : false;
                    if (mode === 'buy-mat' && m && !m.ownsSkin(skin.id) && !m.buySkin(skin.id, useTicket)) {
                        return false;
                    }
                    this.play.wearSkin(skin.id);
                    this._clearSkinConfirm();
                    this._phase.close();
                    this._emitOverlay(false);
                    // `[WXG-T-1335 · P3-C4]` 购买/穿戴后印章事实可能变化（`ownedMatCount`）⇒ 评估。
                    this._markProgressiveDirty();
                    this._evaluateAndUnlockStamps();
                    return true;
                }
                const styleId = skinHallStyleIds()[this._viewData.skinConfirmIndex ?? -1];
                const mode = this._viewData.skinConfirmMode;
                if (!styleId) {
                    this._clearSkinConfirm();
                    this._phase.close();
                    this._emitOverlay(false);
                    return false;
                }
                const m = this.meta;
                const useTicket = m ? m.stampDiscountTickets > 0 : false;
                if (mode === 'buy' && m && !m.ownsBeadStyle(styleId) && !m.buyBeadStyle(styleId, useTicket)) {
                    return false;
                }
                this.play.wearBeadStyle(styleId);
                this._clearSkinConfirm();
                this._phase.close();
                this._emitOverlay(false);
                // `[WXG-T-1335 · P3-C4]` 购买新珠面后 `ownedBeadStyleCount` 事实变化 ⇒ 印章评估。
                this._markProgressiveDirty();
                this._evaluateAndUnlockStamps();
                return true;
            }
            // `[WXG-T-1191 · TODO-MT-05]` 装扮馆「试用1局」（spec §3.4.2 壳腿）：激励看完 →
            // `consumeMaterialTrialAd` 扣日额 → `setTrialBeadStyle` 纯内存体验态 → 收弹窗。
            // 门：buy 态 + 合法未拥有珠面 + 日限余量 + 非同款在试 + 非在飞 + 真广告位；
            // 关闭/报错 ⇒ 零扣次、零设态、弹窗保留（可重试）。
            case 'skin-confirm-trial': {
                const services = this._services;
                const m = this.meta;
                const styleId = skinHallStyleIds()[this._viewData.skinConfirmIndex ?? -1];
                if (!services || !m || !styleId || this._materialTrialPending) return false;
                if (this._viewData.skinConfirmMode !== 'buy') return false;
                if (!isRegisteredStyleId(styleId) || m.ownsBeadStyle(styleId)) return false;
                if (!m.canWatchMaterialTrialAd || this.play.trialBeadStyle === styleId) return false;
                // [WXG-T-1191 · T-Fix-04] 能力守卫收拢 `_materialTrialAdUsable`（与 skin-tap 曝光同口径）。
                if (!this._materialTrialAdUsable(services)) return false;
                this._materialTrialPending = true;
                this._materialTrialStyleId = styleId; // [WXG-T-1191 · T-Fix-02] 广播腿共用收口 ⇒ id 落字段不只活闭包
                emitIaaFunnel(services.events, 'click', { placement: BEADS_AD_PLACEMENTS.materialTrial, styleId });
                requestRewardedAd(services, BEADS_AD_PLACEMENTS.materialTrial, {
                    onRewarded: () => this._finishMaterialTrialRewarded(),
                    onDismissed: () => this._finishMaterialTrialDismissed(),
                    onError: () => this._finishMaterialTrialError(),
                });
                return true;
            }
            case 'stamina-refill-ok':
                this._requestStaminaRefill();
                this._phase.close();
                this._emitOverlay(false);
                return true;
            case 'stamina-refill-cancel':
            case 'close-stamina-empty':
            case 'dismiss-stamina-empty':
                this._phase.close();
                this._emitOverlay(false);
                return true;
            case 'skin-confirm-cancel':
            case 'close-skin-confirm':
            case 'dismiss-skin-confirm':
                this._clearSkinConfirm();
                this._phase.close();
                this._emitOverlay(false);
                return true;
            // `[WXG-T-604]` 关卡详情关闭：右上 ✕ / 点木牌外空白 ⇒ 与「返回」同语义（回选关页、清详情态）。
            // `[WXG-T-605]` 选关弹窗同款凹槽 ✕ / 牌外点击 ⇒ 同「返回」（回主菜单，详情态本就为空）。
            case 'close-detail':
            case 'dismiss-detail':
            case 'close-levels':
            case 'dismiss-levels':
            // `[WXG-T-936]` 设置弹窗：右上 ✕ / 点木牌外空白 ⇒ 同「返回」关设置。
            case 'close-settings':
            case 'dismiss-settings':
            case 'close-skins':
            case 'dismiss-skins':
            // `[WXG-T-1220]` 签到右上 ✕ / 牌外四边带 ⇒ 与既有组同语义（同步出栈，`_emitOverlay(false)` 收口时钟）。
            case 'close-signin':
            case 'dismiss-signin':
            case 'back':
                // `[WXG-T-1220]`（原 WXG-T-314 口径）：**仅选关页**播 150ms Q 弹弹出（其余 9 弹窗仍即时关）。
                // 弹出期间 overlay 仍归页（命中路径不变）⇒ 终点才置 `none` 并发关闭事件。
                if (this._phase.overlay === 'levels') {
                    this._beginLevelsExit();
                } else {
                    // `[WXG-T-601]` 关卡详情返回 ⇒ 清详情态（防「重开弹窗闪旧关」）。
                    this._clearDetailLevel();
                    this._clearSkinConfirm();
                    this._phase.close();
                    this._emitOverlay(false);
                }
                return true;
            case 'claim':
                this.meta?.claimSignin();
                // `[WXG-T-1335 · P3-C4]` 签到领取改变 `signinClaims` 事实 ⇒ 印章评估（spec §3.6）。
                this._markProgressiveDirty();
                this._evaluateAndUnlockStamps();
                return true;
            // `[WXG-T-1335 · P3-C4]` 签到双页签（spec §3.6）：纯 UI 瞬态，⛔ 零写档；
            // 切入备料单页签时重算投影（当日事件可能已在局内推进）。
            case 'signin-tab-calendar':
            case 'signin-tab-prep': {
                const tab: SigninModalTab = action === 'signin-tab-prep' ? 'daily-prep' : 'calendar';
                // `[WXG-T-1360 · spec §2.3-4]` 渐进开启且备料单未解锁 ⇒ 忽略切页（单页日历）。
                if (tab === 'daily-prep' && this._progressiveUnlock && this._unlockFlags?.dailyPrepTabVisible !== true) {
                    return false;
                }
                this._signinTab = tab;
                if (tab === 'daily-prep') this._refreshDailyPrep();
                return true;
            }
            case 'daily-prep-claim': {
                const slot = btn.slot ?? -1;
                if (slot < 0 || (this.meta?.claimDailyPrepTask(slot) ?? 0) === 0) return false;
                this._refreshDailyPrep();
                this._markProgressiveDirty();
                this._evaluateAndUnlockStamps();
                return true;
            }
            case 'daily-prep-chest': {
                if ((this.meta?.claimDailyPrepWeeklyChest() ?? 0) === 0) return false;
                this._refreshDailyPrep();
                this._markProgressiveDirty();
                this._evaluateAndUnlockStamps();
                return true;
            }
            // `[WXG-T-1335 · P3-C4]` 看广告换任务（日限 1 次）：守卫收拢 `_requestPrepSwap`。
            case 'daily-prep-swap':
                this._requestPrepSwap(btn.slot ?? -1);
                return true;
            // `[WXG-T-1335 · P3-C4]` 展厅双页签 + 印章册翻页（Q1=甲，spec §3.6）。
            case 'gallery-tab-wall':
                this._galleryTab = 'wall';
                this._showL09Bubble = false;
                return true;
            case 'gallery-tab-stamps':
                this._galleryTab = 'stamps';
                this._stampsPage = 0;
                // 先固定本轮 `isNew` 投影再清持久未读态（⛔ 红点本轮闪退）。
                this._refreshStamps();
                this.meta?.markStampsRead();
                // `[WXG-T-1360 · spec §2.6-9]` L09 首次开启手艺印章页签 ⇒ 一次性过渡泡（阅后置位）。
                if (this._progressiveUnlock && this.meta && this._unlockFlags?.stampsUnlocked === true) {
                    const mask = this.meta.seenNoticeMask;
                    if ((mask & NOTICE_BIT.l09Transition) === 0) {
                        this._showL09Bubble = true;
                        this.meta.setSeenNoticeMask(mask | NOTICE_BIT.l09Transition);
                    }
                }
                return true;
            case 'stamps-page-prev':
            case 'stamps-page-next': {
                // 页数公式与 `view/gallery-view.ts::stampsTotalPages` 同源内联（L6：壳层不引 view 常量）。
                const total = Math.max(1, Math.ceil((this._stampsCache?.totalCount ?? 16) / 8));
                const next = this._stampsPage + (action === 'stamps-page-next' ? 1 : -1);
                this._stampsPage = next < 0 ? 0 : next > total - 1 ? total - 1 : next;
                return true;
            }
            // `[WXG-T-1335 · P3-C4]` 主菜单摸猫（spec §3.6）：领豆→FSM 反馈→备料单 `pet_cat`→印章。
            case 'cat-pet': {
                const m = this.meta;
                const ctrl = this._catCtrl;
                if (!m || !ctrl) return false;
                const rewarded = m.claimCatPetReward();
                ctrl.onPet(rewarded);
                m.recordDailyPrepEvent('pet_cat', 1);
                this._refreshDailyPrep();
                this._markProgressiveDirty();
                this._evaluateAndUnlockStamps();
                if (rewarded > 0) this._showShellToast(`摸了摸咪豆，获得 +${rewarded} 豆`, 2000, 'success');
                return true;
            }
            // `[WXG-T-1335 · P3-C4]` 设置页咪豆双套循环切换（Q2=甲）。
            case 'cycle-cat-style': {
                const m = this.meta;
                if (!m) return false;
                m.setCatStyleSet(m.catStyleSet === 'style5' ? 'style2' : 'style5');
                return true;
            }
            case 'resume-ok':
                this.play.restoreCrashSnapshot(true);
                this._zenReturnToGallery = false;
                this._phase.resetTo('play');
                this._cancelPageFx();
                this._emitOverlay(false);
                return true;
            case 'resume-cancel':
                this.play.discardCrashSnapshot();
                this._phase.close();
                this._emitOverlay(false);
                return true;
            default:
                // toggle-* 与 PausePanelAction 同串值：复用 play 的设置 setter（两入口一致）。
                // EP11-S5 行4 的 cycle-bead-style / cycle-bead-size 同样走本 default 分支
                // （⛔ 不新造动作名、不在 shell 里重定向）。
                this.play.applySettingsAction(action as PausePanelAction);
                return true;
        }
    }

    /** [WXG-T-1186] 打开展厅：落当前走马灯大关与当前全局材质（仅局部预览）。 */
    /** `[WXG-T-1189]` `preserveArc = true` = 禅意回展厅腿：保留当前 `_galleryArc`，不回落走马灯页位。 */
    private _openGallery(preserveArc = false): void {
        // `[WXG-T-1220]` T-Fix-04 ③ 口径收拢：`_beginMenuEnter` 先硬复位时钟 ⇒ 不再泄漏选关页弹出残余。
        if (!preserveArc) {
            this._galleryArc = Math.max(0, Math.min(OPEN_ARCS.length - 1, this._menu.offset));
        }
        this._galleryPreviewStyle = this.play.beadStyle;
        this._syncGalleryOwnership();
        this._viewData.galleryLockedHint = '';
        this._viewData.galleryShareHint = '';
        // `[WXG-T-1335 · P3-C4]` 重开展厅复位到展墙页 + 刷新印章投影（spec §3.6）。
        this._galleryTab = 'wall';
        this._stampsPage = 0;
        this._showL09Bubble = false;
        this._markProgressiveDirty();
        this._refreshProgressive();
        this._refreshStamps();
        this._refreshGallery();
        this._phase.openModal('gallery');
        this._emitOverlay(true);
        this._beginMenuEnter();
    }

    private _syncGalleryOwnership(): void {
        const ids = skinHallStyleIds();
        for (let i = 0; i < this._galleryOwnedStyles.length; i += 1) {
            const id = ids[i];
            this._galleryOwnedStyles[i] = id !== undefined && (!this.meta || this.meta.ownsBeadStyle(id));
        }
        this._viewData.galleryOwnedStyles = this._galleryOwnedStyles;
        this._viewData.galleryPreviewStyle = this._galleryPreviewStyle;
    }

    private _stepGalleryArc(delta: number): void {
        const next = Math.max(0, Math.min(OPEN_ARCS.length - 1, this._galleryArc + delta));
        if (next === this._galleryArc) return;
        this._galleryArc = next;
        this._refreshGallery();
    }

    /** 只在打开 / 翻章时重建预分配槽位；普通绘制帧零分配。 */
    private _refreshGallery(): void {
        // T-Fix-04 ②：展厅章节真源 = `OPEN_ARCS`（开放章），与走马灯装载同源。
        const arc = OPEN_ARCS[this._galleryArc];
        const stars = this.play.starsByLevelRaw;
        let totalCleared = 0;
        let totalStars = 0;
        for (let i = 0; i < stars.length; i += 1) {
            const s = stars[i] ?? 0;
            totalCleared += s > 0 ? 1 : 0;
            totalStars += s;
        }
        // T-Fix-03：`arc.levelRefs` 是 1-based 闭区间数组（非单关），必须双层展开逐关填槽
        // （口径同 `_prepareArcPrev`）；先清缓冲再填，热路径零分配。
        const slots = this._gallerySlots;
        const levels = this._galleryLevels;
        for (let i = 0; i < slots.length; i += 1) {
            slots[i] = -1;
            levels[i] = undefined;
        }
        let cleared = 0;
        let total = 0;
        let slot = 0;
        const refs = arc?.levelRefs;
        if (refs) {
            for (let r = 0; r < refs.length && slot < slots.length; r += 1) {
                const range = refs[r]!;
                for (let lv = range[0]; lv <= range[1] && slot < slots.length; lv += 1) {
                    const index = lv - 1;
                    if (index < 0 || index >= this._wallBaseLevels.length) break;
                    slots[slot] = index;
                    levels[slot] = this._wallBaseLevels[index];
                    total += 1;
                    if ((stars[index] ?? 0) > 0) cleared += 1;
                    slot += 1;
                }
            }
        }
        const v = this._viewData;
        v.galleryArcIndex = this._galleryArc;
        v.galleryArcCount = OPEN_ARCS.length;
        v.galleryArcTitle = arc?.title;
        v.galleryArcCleared = cleared;
        v.galleryArcTotal = total;
        v.galleryTotalCleared = totalCleared;
        v.galleryTotalLevels = stars.length;
        v.galleryTotalStars = totalStars;
        v.galleryMaxStars = stars.length * STAR_MAX;
        v.gallerySlots = this._gallerySlots;
        v.galleryLevels = this._galleryLevels;
    }

    private _openGalleryCard(slot: number): boolean {
        const index = this._gallerySlots[slot];
        if (index === undefined || index < 0 || (this.play.starsByLevelRaw[index] ?? 0) <= 0) return false;
        const level = this._wallBaseLevels[index];
        if (!level) return false;
        const diff = difficultyOf(level);
        const arc = OPEN_ARCS[this._galleryArc];
        const v = this._viewData;
        v.galleryCardLevelIndex = index;
        v.galleryCardLevel = level;
        v.galleryCardChapterTitle = arc?.title;
        // T-Fix-04 ①：馆藏号 = 1-based **全局**关号（`index + 1`），非章内槽号（§3.3 / §6 Scenario 4）。
        v.galleryCardSeq = index + 1;
        v.galleryCardTierLabel = diff.label;
        v.galleryCardColorCount = diff.c;
        v.galleryCardBeadCount = diff.n;
        v.galleryCardBestStars = this.play.starsByLevelRaw[index] ?? 0;
        v.galleryCardBestSettle = this.play.settleBestForLevel(index);
        v.galleryCardFirstClear = this.play.firstClearForLevel(index);
        v.galleryPreviewStyle = this._galleryPreviewStyle;
        v.galleryLockedHint = '';
        v.galleryShareHint = '';
        this._phase.openModal('gallery-card');
        this._emitOverlay(true);
        this._beginMenuEnter();
        return true;
    }

    private _selectGalleryStyle(slot: number): void {
        const styleId = skinHallStyleIds()[slot];
        if (!styleId) return;
        const v = this._viewData;
        const has = v.galleryOwnedStyles[slot] === true;
        if (!has) {
            v.galleryLockedHint = `「${beadStyleLabel(styleId)}」需在装扮馆解锁`;
            v.galleryShareHint = '';
            return;
        }
        this._galleryPreviewStyle = styleId;
        v.galleryPreviewStyle = styleId;
        v.galleryLockedHint = '';
        v.galleryShareHint = '';
    }

    private _closeGalleryCard(): void {
        this._viewData.galleryCardLevelIndex = -1;
        this._viewData.galleryCardLevel = undefined;
        this._viewData.galleryCardFirstClear = undefined;
        this._viewData.galleryLockedHint = '';
        this._viewData.galleryShareHint = '';
        this._phase.close();
        this._emitOverlay(false);
    }

    private _closeGallery(): void {
        this._showL09Bubble = false;
        this._phase.close();
        this._emitOverlay(false);
    }

    /**
     * `[WXG-T-1190 · TODO-MT-04]` 每日投影重算（spec §3.5）：只在**跨日**（`force = false` 时
     * 由每帧一次日期键比较触发）或**重开菜单 / 开弹窗**（`force = true`）时跑一次
     * `pickDailyLevelIndex` + `difficultyOf`；同批把当日键同步给 play（`daily` 榜 / 结算入账）。
     * 无 meta 宿主 ⇒ `daily = null`（弹窗只画木牌 / 标题 / ✕）。
     */
    private _refreshDaily(force: boolean): void {
        const m = this.meta;
        if (!m) {
            this._viewData.daily = null;
            return;
        }
        const today = m.todayDateKey;
        if (!force && today === this._dailyKey) return;
        this._dailyKey = today;
        const index = pickDailyLevelIndex(today, this._wallBaseLevels);
        const level = this._wallBaseLevels[index];
        const diff = level === undefined ? undefined : difficultyOf(level);
        const ymd = parseDateKeyYmd(today);
        const p = this._dailyCache;
        p.dateKey = today;
        p.dateLabel = ymd === null ? today : `${ymd.year}年${ymd.month}月${ymd.day}日`;
        p.levelIndex = index;
        p.level = level;
        p.difficultyLabel = diff?.label ?? '';
        p.clearedToday = m.dailyClearedToday;
        p.streak = m.dailyStreak;
        p.cycleDay = m.dailyCycleDay;
        p.bestScore = m.dailyBestScoreToday;
        this._viewData.daily = p;
        this.play.syncDailyDateKey(today);
    }

    /**
     * `[WXG-T-1335 · P3-C4]` 备料单投影刷新（spec §3.6）：只在事件/进页签腿调（⛔ 非每帧）；
     * `canSwapTaskAd` 入参 = 广告位能力门（槽位/日限内判已由 `getDailyPrepViewData` 内置）。
     */
    private _refreshDailyPrep(): void {
        const services = this._services;
        const m = this.meta;
        if (!m) {
            this._dailyPrepCache = null;
            return;
        }
        // `[WXG-T-1360 · spec §2.6-7]` 渐进开启：透传 DailyPrepUnlockFilter（未开每日 / 3★ 关数过滤）。
        if (this._progressiveUnlock && this._unlockDirty) this._refreshProgressive();
        const filter = this._progressiveUnlock && this._unlockFlags !== undefined
            ? { dailyUnlocked: this._unlockFlags.openDaily, threeStarCount: this._threeStarCount() }
            : undefined;
        this._dailyPrepCache = m.getDailyPrepViewData(
            services !== undefined && isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.dailyPrepSwap),
            filter,
        );
    }

    /** `[WXG-T-1335 · P3-C4]` 印章投影刷新（解锁/开厅/进页签腿；每帧只读引用赋值）。 */
    private _refreshStamps(): void {
        this._stampsCache = this.meta?.getStampsViewData() ?? null;
        if (this._progressiveUnlock) {
            this._apprenticeSummaryBadge = this._stampsUnlocked ? `学徒 ${this._apprenticeRank} 阶` : '';
        }
    }

    /**
     * `[WXG-T-1335 · P3-C4]` 16 枚印章自动评估闭环（spec §3.6）：存档 + 星账 + 会话字段聚合
     * `StampEvalFacts` → `evaluateStampUnlockIds` → `meta.unlockStamps`（无新增 ⇒ 零写档零事件）
     * → 刷新投影。只在成就变更腿调（⛔ 非每帧），集合分配可接受。
     * `[WXG-T-1360 · spec §2.6-7]` 渐进开启时改走 `evaluateStampsWithGate`（L09 前暂存 / 开启追溯）。
     */
    private _evaluateAndUnlockStamps(): void {
        const m = this.meta;
        if (!m) return;
        const save = m.saveManager.data;
        const stars = this.play.starsByLevelRaw;
        let cleared = 0;
        let total = 0;
        for (let i = 0; i < stars.length; i += 1) {
            const s = stars[i] ?? 0;
            if (s > 0) cleared += 1;
            total += s;
        }
        const facts: StampEvalFacts = {
            clearedLevels: cleared,
            totalStars: total,
            ownedMatCount: save.ownedSkinIds.length,
            ownedBeadStyleCount: save.ownedBeadStyleIds.length,
            maxComboTierReached: this._maxComboTierReached,
            artisanOrderCount: save.artisanOrderUids.length,
            // 印章判据 = 「曾完成每日挑战」（desc：完成 1 次），⛔ 当日口径：
            // 跨午夜通关与阶段 3 上线前已通关的老玩家不得被要求再通一次（盲审 P2-1）。
            hasDailyClear: m.dailyClearedDate !== '',
            catPetTotalDays: m.catPetTotalDays,
            signinClaims: save.signinClaims,
            weeklyChestClaims: save.weeklyChestClaims,
        };
        if (this._progressiveUnlock) {
            this._refreshProgressive();
            const stampsUnlocked = this._unlockFlags?.stampsUnlocked === true;
            m.evaluateStampsWithGate(facts, stampsUnlocked);
            // L09 已开 ⇒ 追溯消费暂存事实（`evaluateStampsWithGate` 已含 flush，此处幂等兜底）。
            if (stampsUnlocked) m.flushDeferredStamps(facts);
            this._markProgressiveDirty();
            this._refreshProgressive();
            // `[WXG-T-1360 · T-Fix-05]` 去冗余双刷：单次刷新投影（新章 / 解锁 / 徽章一并同步）。
            this._refreshStamps();
            return;
        }
        const ids = evaluateStampUnlockIds(facts, new Set(m.unlockedStampIds));
        if (ids.length === 0) return;
        m.unlockStamps(ids);
        this._refreshStamps();
    }
    // #endregion

    // #region progressive-assembly 渐进装配与通知
    // ───────────────────────────────────── progressive assembly (WXG-T-1360)

    /** `[WXG-T-1360]` 标记渐进投影需重算（事件腿调用；热路径只读缓存引用）。 */
    private _markProgressiveDirty(): void {
        this._unlockDirty = true;
    }

    /** `[WXG-T-1360]` 统计 3★ 关数（备料单 `prep_artisan_1` 解锁过滤输入）。 */
    private _threeStarCount(): number {
        const stars = this.play.starsByLevelRaw;
        let n = 0;
        for (let i = 0; i < stars.length; i += 1) {
            if ((stars[i] ?? 0) >= STAR_MAX) n += 1;
        }
        return n;
    }

    /** `[WXG-T-1360]` 只读投影学徒 / 渐进事实（星账 + meta + 会话累计）。 */
    private _collectProgressiveFacts(): { unlock: ProgressiveUnlockFacts; apprentice: ApprenticeFacts } {
        const m = this.meta;
        const stars = this.play.starsByLevelRaw;
        let cleared = 0;
        let firstThree = 0;
        for (let i = 0; i < stars.length; i += 1) {
            const s = stars[i] ?? 0;
            if (s > 0) cleared += 1;
            if (i < 27) firstThree += s;
        }
        let bestCombo = 0;
        const levelCount = this.play.levelCount;
        for (let i = 0; i < levelCount; i += 1) {
            const c = this.play.bestComboForLevel(i);
            if (c > bestCombo) bestCombo = c;
        }
        const arc0Boss = (stars[8] ?? 0) > 0;
        const arc1Boss = (stars[17] ?? 0) > 0;
        const arc2Boss = (stars[26] ?? 0) > 0;
        const lastSignin = m?.saveManager.data.signinLastDate ?? '';
        const today = m?.todayDateKey ?? '';
        const nextDay = lastSignin !== '' && today !== '' && lastSignin !== today;
        const unlock: ProgressiveUnlockFacts = {
            clearedCount: cleared,
            firstThreeArcsStars: firstThree,
            coins: m?.coins ?? 0,
            hasFailedInArc0Opening: this._failedInArc0Opening,
            usedPowerupCount: this._usedPowerupCount,
            isNextDayLogin: nextDay,
            clearedArc0Boss: arc0Boss,
            clearedArc2Boss: arc2Boss,
            legacyFullUnlock: !this._progressiveUnlock,
        };
        const apprentice: ApprenticeFacts = {
            clearedCount: cleared,
            firstThreeArcsStars: firstThree,
            bestNormalComboStreak: bestCombo,
            clearedArc0Boss: arc0Boss,
            clearedArc1Boss: arc1Boss,
            clearedArc2Boss: arc2Boss,
            storedRank: m?.apprenticeRank,
        };
        return { unlock, apprentice };
    }

    /** `[WXG-T-1360]` 组装学徒研习只读投影（复用模块级常量，零额外文案分配）。 */
    private _buildApprenticeStudy(rank: ApprenticeRank, s12HandedOff: boolean): ApprenticeStudyView {
        return {
            rank,
            nextGoal: APPRENTICE_NEXT_GOAL[rank] ?? '',
            unlockedPerks: APPRENTICE_PERKS_BY_RANK[rank] ?? APPRENTICE_PERKS_BY_RANK[0]!,
            s12HandedOff,
        };
    }

    /** `[WXG-T-1360]` 重算渐进矩阵 / 学徒阶位 / 通知入队（仅事件腿，热路径不调）。 */
    private _refreshProgressive(): void {
        const m = this.meta;
        const facts = this._collectProgressiveFacts();
        const unlock = resolveProgressiveUnlock(facts.unlock);
        const transition = resolveApprenticeRank(facts.apprentice);
        this._unlockFlags = unlock;
        this._unlockDirty = false;
        this._apprenticeRank = transition.rank;
        this._s12HandedOff = transition.s12HandedOff;
        this._galleryRightTab = unlock.galleryRightTab;
        this._stampsUnlocked = unlock.stampsUnlocked;
        this._apprenticeStudy = this._progressiveUnlock
            ? this._buildApprenticeStudy(transition.rank, transition.s12HandedOff)
            : null;
        this._apprenticeSummaryBadge = this._progressiveUnlock && unlock.stampsUnlocked
            ? `学徒 ${transition.rank} 阶`
            : '';
        if (this._progressiveUnlock && m) this._enqueueProgressiveNotices(unlock);
    }

    /** `[WXG-T-1360 · spec §2.6-3]` 未读功能开启 / S12 横幅 / 道具首赠入队（同 id 幂等去重）。 */
    private _enqueueProgressiveNotices(unlock: ProgressiveUnlockState): void {
        const m = this.meta;
        if (!m) return;
        const seen = m.seenNoticeMask;
        if (unlock.openGallery && (seen & NOTICE_BIT.openGallery) === 0) {
            this._noticeQueue.enqueue({ id: 'unlock:open-gallery', kind: 'feature_unlock', text: '展厅已开启', anchorBtnId: 'open-gallery' });
        }
        if (unlock.openSignin && (seen & NOTICE_BIT.openSignin) === 0) {
            this._noticeQueue.enqueue({ id: 'unlock:open-signin', kind: 'feature_unlock', text: '签到已开启', anchorBtnId: 'open-signin' });
        }
        if (unlock.openSkins && (seen & NOTICE_BIT.openSkins) === 0) {
            this._noticeQueue.enqueue({ id: 'unlock:open-skins', kind: 'feature_unlock', text: '装扮馆已开启', anchorBtnId: 'open-skins' });
        }
        if (unlock.botDemo && (seen & NOTICE_BIT.botDemo) === 0) {
            this._noticeQueue.enqueue({ id: 'unlock:bot-demo', kind: 'feature_unlock', text: '看演示已开启', anchorBtnId: 'bot-demo' });
        }
        if (unlock.openRank && (seen & NOTICE_BIT.openRank) === 0) {
            this._noticeQueue.enqueue({ id: 'unlock:open-rank', kind: 'feature_unlock', text: '好友榜已开启', anchorBtnId: 'open-rank' });
        }
        if (unlock.openDaily && (seen & NOTICE_BIT.openDaily) === 0) {
            this._noticeQueue.enqueue({ id: 'unlock:open-daily', kind: 'feature_unlock', text: '每日挑战已开启', anchorBtnId: 'open-daily' });
        }
        if (unlock.stampsUnlocked && (seen & NOTICE_BIT.s12Banner) === 0) {
            this._noticeQueue.enqueue({ id: 's12:stamp-banner', kind: 's12_stamp_banner', text: '手艺印章开张啦', anchorBtnId: 'open-gallery' });
        }
        if (unlock.powerupBarVisible && (seen & NOTICE_BIT.powerupFirstGift) === 0) {
            this._noticeQueue.enqueue({ id: 'powerup:first-gift', kind: 'powerup_first_gift', text: '道具首赠已到', anchorBtnId: 'start' });
        }
    }

    /** `[WXG-T-1360 · spec §2.6-3]` 从单槽队列取 1 条投影为当前气泡（已展示则保持同条）。 */
    private _pumpMetaNotice(): void {
        if (!this._progressiveUnlock || !this.meta) {
            this._noticeActive = null;
            return;
        }
        if (this._noticeActive !== null) return;
        const next = this._noticeQueue.dequeue();
        if (next === null) {
            this._noticeActive = null;
            return;
        }
        const text = typeof next.text === 'string' ? next.text : '';
        const anchorBtnId = typeof next.anchorBtnId === 'string' ? next.anchorBtnId : '';
        if (text === '' || anchorBtnId === '') {
            this._noticeActive = null;
            return;
        }
        this._noticeActive = { id: next.id, kind: next.kind, text, anchorBtnId };
    }

    /** `[WXG-T-1360 · spec §2.6-3]` 关闭当前通知并写回 `seenNoticeMask`（幂等）。 */
    private _dismissMetaNotice(): void {
        const active = this._noticeActive;
        if (active === null) return;
        this._noticeActive = null;
        let bit = 0;
        switch (active.id) {
            case 'unlock:open-gallery': bit = NOTICE_BIT.openGallery; break;
            case 'unlock:open-signin': bit = NOTICE_BIT.openSignin; break;
            case 'unlock:open-skins': bit = NOTICE_BIT.openSkins; break;
            case 'unlock:bot-demo': bit = NOTICE_BIT.botDemo; break;
            case 'unlock:open-rank': bit = NOTICE_BIT.openRank; break;
            case 'unlock:open-daily': bit = NOTICE_BIT.openDaily; break;
            case 's12:stamp-banner': bit = NOTICE_BIT.s12Banner; break;
            case 'powerup:first-gift': bit = NOTICE_BIT.powerupFirstGift; break;
            default: break;
        }
        const m = this.meta;
        if (bit !== 0 && m) m.setSeenNoticeMask(m.seenNoticeMask | bit);
    }

    /** `[WXG-T-1360 · spec §2.6-4]` 向对局注入学徒修饰器 / 道具栏 / 引导门 / 已见掩码。 */
    private _applyApprenticeFlow(): void {
        const m = this.meta;
        if (!this._progressiveUnlock || !m) return;
        const rank = this._apprenticeRank;
        const handed = this._s12HandedOff;
        this.play.applyApprenticeFlowModifiers(rank, handed, handed);
        this.play.setPowerupBarVisible(this._unlockFlags?.powerupBarVisible ?? true);
        this.play.setInRunGuidesEnabled(true);
        this.play.setSeenGuideMask(m.seenGuideMask);
    }

    /** `[WXG-T-1360 · spec §2.6-5]` 渐进开启时 L01–L03 免扣体力（非渐进恒扣）。 */
    private _shouldChargeStartStamina(levelIndex: number): boolean {
        if (!this._progressiveUnlock || !this.meta) return true;
        return this.meta.shouldChargeStartStamina(levelIndex);
    }

    /** `[WXG-T-1360 · spec §2.6-5]` A00 内低体力一次性茶歇（+2 心，由 MetaState 判门）。 */
    private _tryApprenticeTeaBreak(levelIndex: number): void {
        if (!this._progressiveUnlock || !this.meta) return;
        if (arcIndexOfLevel(levelIndex) === 0) this.meta.tryGrantApprenticeTeaBreak(true);
    }

    /**
     * `[WXG-T-1360 · spec §2.6-6]` 结算渐进投影：阶位晋升写盘 + 音效/埋点事件 + 结算四字段。
     */
    private _onProgressiveClear(): void {
        const m = this.meta;
        if (!m) return;
        if (!this._progressiveUnlock) {
            this.play.setClearProgressiveMeta({
                apprenticeUnlockLine: '',
                nextTeaserLine: '',
                skinsShortcutVisible: false,
                postcardShareVisible: false,
            });
            return;
        }
        const prevStored = m.apprenticeRank ?? 0;
        const facts = this._collectProgressiveFacts();
        const transition = resolveApprenticeRank(facts.apprentice);
        const unlock = resolveProgressiveUnlock(facts.unlock);
        this._unlockFlags = unlock;
        this._unlockDirty = false;
        this._apprenticeRank = transition.rank;
        this._s12HandedOff = transition.s12HandedOff;
        this._galleryRightTab = unlock.galleryRightTab;
        this._stampsUnlocked = unlock.stampsUnlocked;
        this._apprenticeStudy = this._buildApprenticeStudy(transition.rank, transition.s12HandedOff);
        this._apprenticeSummaryBadge = unlock.stampsUnlocked ? `学徒 ${transition.rank} 阶` : '';
        this._enqueueProgressiveNotices(unlock);
        const arcIdx = arcIndexOfLevel(this.play.levelIndex);
        const levelId = this.play.currentLevel ? levelIdOf(this.play.currentLevel) : '';
        if (transition.promoted) {
            m.setApprenticeRank(transition.rank);
            this._services?.events.emit('apprentice:rankup', {
                fromRank: prevStored,
                toRank: transition.rank,
                level: this.play.levelIndex + 1,
            });
            this._services?.events.emit('apprentice_rank_up', {
                fromRank: prevStored,
                toRank: transition.rank,
                levelId,
                early: transition.earlyGraduated,
            });
            this._applyApprenticeFlow();
        }
        const isBoss = isBossLevelId(this.play.levelIndex + 1);
        // `[WXG-T-1360 · T-Fix-04]` 与结算「新纪录」印章同源：仅 3★ 且得分 > 0 且破纪录才算新纪录
        // （禁非 Boss 1★/2★ 首通 `prevBest === 0` 误弹明信片）。
        const isNewBest =
            this.play.lastStars >= STAR_MAX
            && this.play.lastSettleScore > 0
            && this.play.lastSettleScore > this.play.clearScorePrevBest;
        this.play.setClearProgressiveMeta({
            apprenticeUnlockLine: clearApprenticeUnlockText(
                prevStored,
                transition.rank,
                transition.s12HandedOff,
                arcIdx,
            ),
            nextTeaserLine: clearNextTeaserText(facts.apprentice.clearedCount, facts.apprentice.clearedArc0Boss),
            // 严格仅 `coins >= 150`（与 `unlock.clearSkinsBannerEligible` 同源）。
            skinsShortcutVisible: m.coins >= 150,
            postcardShareVisible: isBoss || isNewBest,
        });
    }
    // #endregion

    // #region share-prep-actions 分享与备料动作
    /** `[WXG-T-1360 · spec §2.6-8]` 结算「去装扮」：回厅并打开 `skins` 覆盖层。 */
    private _openSkinsFromClear(): void {
        this.showMenu();
        this._skinsTab = 'bead-style';
        this._skinsPage = 0;
        this._viewData.skinsTab = 'bead-style';
        this._viewData.skinsPage = 0;
        this._phase.openModal('skins');
        this._emitOverlay(true);
        this._beginMenuEnter();
    }

    /** `[WXG-T-1360 · spec §2.6-8]` 结算「寄明信片」：复用既有海报导出 + 分享（安全降级）。 */
    private _shareClearPostcard(): void {
        this._shareFinishPoster();
    }

    /**
     * `[WXG-T-1335 · P3-C4]` 看广告换任务（spec §3.6 P2 硬收口）：四门——广告位可用 +
     * 投影 `canSwapTaskAd` + 目标槽「未领且未完成」+ 单飞；全过 ⇒ 记在途槽 + click 漏斗 + 拉广告。
     * 收口经 handlers 腿与 init 广播腿双路共用 `_finishPrepSwap*`（口径同材质试用 T-Fix-02）。
     */
    private _requestPrepSwap(slot: number): void {
        const services = this._services;
        const m = this.meta;
        const prep = this._dailyPrepCache;
        if (!services || !m || !prep || this._prepSwapPendingSlot !== -1) return;
        if (slot < 0 || slot > 2 || !prep.canSwapTaskAd) return;
        const task = prep.tasks[slot];
        if (!task || task.claimed || task.completed) return;
        if (!isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.dailyPrepSwap)) return;
        this._prepSwapPendingSlot = slot;
        emitIaaFunnel(services.events, 'click', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
        requestRewardedAd(services, BEADS_AD_PLACEMENTS.dailyPrepSwap, {
            onRewarded: () => this._finishPrepSwapRewarded(),
            onDismissed: () => this._finishPrepSwapDismissed(),
            onError: () => this._finishPrepSwapError(),
        });
    }

    /** `[WXG-T-1335 · P3-C4]` 换单发奖收口：⛔ 不靠闭包（广播腿可达）；看完即重置插屏冷却。 */
    private _finishPrepSwapRewarded(): void {
        const slot = this._prepSwapPendingSlot;
        if (slot === -1) return;
        this._prepSwapPendingSlot = -1;
        const services = this._services;
        if (services) emitIaaFunnel(services.events, 'rewarded', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
        this.meta?.swapDailyPrepTask(slot);
        this._pacer.recordRewardedAd(); // §3.11 v2.16：任意激励看完 ⇒ 重置插屏冷却
        this._refreshDailyPrep();
    }

    private _finishPrepSwapDismissed(): void {
        if (this._prepSwapPendingSlot === -1) return;
        this._prepSwapPendingSlot = -1;
        const services = this._services;
        if (services) emitIaaFunnel(services.events, 'dismissed', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
    }

    private _finishPrepSwapError(): void {
        if (this._prepSwapPendingSlot === -1) return;
        this._prepSwapPendingSlot = -1;
        const services = this._services;
        if (services) emitIaaFunnel(services.events, 'error', { placement: BEADS_AD_PLACEMENTS.dailyPrepSwap });
        this._showShellToast(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS, 'warning');
    }
    // #endregion

    // #region daily-poster-pages 每日挑战与海报页
    /**
     * `[WXG-T-1190 · TODO-MT-04]` 每日弹窗「开始挑战 / 再刷高分」（spec §6 Scenario 3）：
     * **0 心免体力直进**（⛔ 不检查/不扣体力、不拉广告，判例同 `_startGalleryZen`），
     * 关弹窗 → 切 `play` → `startDailyLevel(缓存关, 开局日期键)`。无投影 ⇒ `false` 零切屏。
     */
    private _startDaily(): boolean {
        this._refreshDaily(false);
        const p = this._dailyCache;
        if (this._viewData.daily === null || p.level === undefined) return false;
        this._dismissMetaNotice();
        this._cancelPageFx();
        this._phase.resetTo('play');
        this._emitOverlay(false);
        this.play.startDailyLevel(p.levelIndex, p.dateKey);
        this.play.armLevelEnterCurtain(); // `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场
        return true;
    }

    /**
     * `[WXG-T-1189 · TODO-MT-03]` 纪念卡「禅意重拼」入口（Q1=A 单入口、Q2=A 免体力）：
     * 只认**已通关**画作（`starsByLevelRaw > 0`），0 心亦放行（⛔ 不检查/不扣体力、不拉广告）；
     * 置回展厅标志 → 切 `play` → `startZenLevel(index)`。校验不过 ⇒ `false` 零切屏。
     */
    private _startGalleryZen(): boolean {
        const index = this._viewData.galleryCardLevelIndex;
        const level = this._wallBaseLevels[index];
        if (!level) return false;
        if ((this.play.starsByLevelRaw[index] ?? 0) <= 0) return false;
        this._zenReturnToGallery = true;
        this._dismissMetaNotice();
        this._viewData.galleryLockedHint = '';
        this._viewData.galleryShareHint = '';
        this._cancelPageFx(); // 同 `_openGallery` 口径：硬复位在途时钟，清弹出残余
        this._phase.resetTo('play');
        this._emitOverlay(false);
        this.play.startZenLevel(index);
        this.play.armLevelEnterCurtain(); // `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘轻转场
        return true;
    }

    /**
     * [WXG-T-1187] 海报数据切片（纪念卡 / 通关页共用）：星账 / 品质 / 首通读 `play` 同一腿，
     * 难度三读数走 `difficultyOf`（与纪念卡打开时同源）；材质由调用侧传入（所见即所得）。
     */
    private _posterModel(level: BeadsLevelRaw, index: number, chapterTitle: string, beadStyle: string): PosterCardModel {
        const diff = difficultyOf(level);
        return {
            level,
            levelSeq: index + 1,
            chapterTitle,
            beadStyle,
            beadSize: this.play.beadSize,
            stars: this.play.starsByLevelRaw[index] ?? 0,
            bestSettle: this.play.settleBestForLevel(index),
            firstClear: this.play.firstClearForLevel(index),
            colorCount: diff.c,
            beadCount: diff.n,
            tierLabel: diff.label,
            // `[WXG-T-1335 · P3-C4]` 海报出镜咪豆：静态庆祝姿（⛔ 不依赖 FSM 瞬态；装扮/双套随档）。
            shopCat: {
                visible: true,
                pose: 'celebrate',
                frameIndex: 0,
                accessoryId: this.meta?.catAccessoryId ?? null,
                bubbleText: null,
                canPetRewardToday: false,
                styleSet: this.meta?.catStyleSet ?? SHOP_CAT_DEFAULT_STYLE_SET,
            },
        };
    }

    /** 纪念卡「分享海报」：当前局部预览材质 → 导出 → 派发 → 非侵入提示（零玩法副作用）。 */
    private _shareGalleryPoster(): boolean {
        const v = this._viewData;
        const level = v.galleryCardLevel;
        const index = v.galleryCardLevelIndex;
        if (level === undefined || index < 0) return false;
        const model = this._posterModel(level, index, v.galleryCardChapterTitle ?? '', this._galleryPreviewStyle);
        const result = exportPosterImage(model, this.palette, this._createOffscreenCanvas);
        sharePoster(this._services, result);
        this._onPosterExported?.(result);
        v.galleryLockedHint = '';
        v.galleryShareHint = result.kind === 'wx-temp'
            ? '海报已生成，正在分享'
            : result.kind === 'data-url'
              ? '已导出海报 PNG'
              : '已发起分享';
        return true;
    }

    /** 通关页「炫耀」：正式穿戴材质走同一海报管线；越界 / 无服务回退静态 `fireShare`。 */
    private _shareFinishPoster(): void {
        const index = this.play.levelIndex;
        const level = this._wallBaseLevels[index];
        if (level === undefined || this._services === undefined) {
            if (this._services) fireShare(this._services);
            return;
        }
        const arc = arcIndexOfLevel(index);
        const chapterTitle = arc >= 0 ? ARCS[arc]?.title ?? '' : '';
        const model = this._posterModel(level, index, chapterTitle, this.play.beadStyle);
        const result = exportPosterImage(model, this.palette, this._createOffscreenCanvas);
        sharePoster(this._services, result);
        this._onPosterExported?.(result);
    }

    /** `[WXG-T-601]` 清关卡详情态（back / start-detail 后调用；`-1` = 未开）。 */
    private _clearDetailLevel(): void {
        this._viewData.detailLevelIndex = -1;
        this._viewData.detailLevel = undefined;
        this._viewData.detailChapterTitle = undefined;
        this._viewData.detailTierLabel = undefined;
        this._viewData.detailColorCount = undefined;
        this._viewData.detailBeadCount = undefined;
        this._viewData.detailDemo = false;
        this._viewData.detailArtisanOrder = undefined; // [WXG-T-1231] 关详情 ⇒ 订单胶囊一并清
        this._viewData.detailTip = undefined; // [WXG-T-1344] 教学提示随详情一并清
    }

    /** `[ux v1.57]` 清装扮馆二次确认态。 */
    private _clearSkinConfirm(): void {
        this._viewData.skinConfirmIndex = -1;
        this._viewData.skinConfirmMode = undefined;
        this._viewData.powerupConfirmType = null;
    }
    // #endregion

    // #region menu-transitions-import 菜单过渡与导入
    /**
     * `[WXG-T-1220]` 菜单弹窗 Q 弹弹入（ux §5 口径 200ms，`ModalLifecycle` 固定步进，⛔ 不用墙钟）：
     * `levels` 与其余 9 个弹窗共用一个时钟；打开站点此处先硬复位再起跳——T-Fix-04 ③
     * 「清选关页淡出残余」口径并入本方法（旧 `_cancelPageFx` 前置调用不再需要）。
     * D1（reduceMotion）⇒ `open(0)` 同帧完成到 `open` 静息（零缩放纯淡变仍由采样腿兜底）。
     */
    private _beginMenuEnter(): void {
        this._closingLevels = false;
        this._menuModal.reset();
        this._menuModal.open(this.play.reduceMotion ? 0 : DIALOG_MOTION.enterMs);
    }

    /**
     * `[WXG-T-1220]` 选关页 Q 弹弹出（150ms）：退场终点才离页 + 发关闭事件（期间 overlay
     * 仍归页、命中路径不变，沿 WXG-T-314 口径）；重按 back 不自套（零副作用）。
     * reduceMotion 或时钟已静息 ⇒ 同帧 `_finishLevelsClose` 离页。
     */
    private _beginLevelsExit(): void {
        if (this._closingLevels) return;
        this._closingLevels = true;
        this._menuModal.close(this.play.reduceMotion ? 0 : DIALOG_MOTION.exitMs);
        if (this._menuModal.phase === 'closed') this._finishLevelsClose();
    }

    /** levels 退场终点：真正离页并发关闭事件（唯一允许携带 `closing` 态的 `_emitOverlay(false)` 调用方）。 */
    private _finishLevelsClose(): void {
        this._closingLevels = false;
        this._levelsPurpose = 'play';
        this._phase.close();
        this._emitOverlay(false);
    }

    /**
     * `[WXG-T-1220]` 菜单遮罩渐变乘子（`PhasePageDrawers.modalScrimProgress` 消费，与面板动效同源）：
     * 无弹窗 / 后门直压栈未起跳（`phase === 'closed'`）⇒ 恒 1（满浓度，不画空）；
     * 否则取 Q 弹采样 `scrimAlphaMul`（写 `_menuMotionBuf` 复用槽，热路径零分配）。
     */
    private _menuScrimProgress(): number {
        if (this._phase.overlay === 'none') return 1;
        if (this._menuModal.phase === 'closed') return 1;
        return sampleDialogMotion(this._menuModal.phase, this._menuModal.progress,
            this.play.reduceMotion, this._menuMotionBuf).scrimAlphaMul;
    }

    /**
     * `[WXG-T-1222]` 包 3：对局 modal 路由遮罩渐变乘子（`PhasePageDrawers.phaseScrimProgress`
     * 消费；L6 守卫：只读 `this.play` 快照投影，零反向依赖 `view/` 之外的状态）。
     * 写 `_phaseMotionBuf` 复用槽，热路径零分配。
     */
    private _phaseScrimProgress(name: PhaseModal): number {
        const s = this.play.snapshot;
        switch (name) {
            case 'pause':
                return sampleDialogMotion(s.panelModalState, s.panelProgress,
                    s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'clear':
                return sampleDialogMotion(s.clearPanelModalState, s.clearPanelProgress,
                    s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'fail':
                return sampleDialogMotion(s.failModalState, s.failProgress,
                    s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'sprint-settle':
                return sampleDialogMotion(s.sprintSettleModalState, s.sprintSettleProgress,
                    s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'finish':
                return sampleDialogMotion(s.finishPanelModalState, s.finishPanelProgress,
                    s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
            case 'rank':
                if (s.rankPanel === undefined || s.rankPanel.modalState === 'closed') return 0;
                return sampleDialogMotion(s.rankPanel.modalState, s.rankPanel.progress,
                    s.reduceMotion, this._phaseMotionBuf).scrimAlphaMul;
        }
    }

    /** 切屏 / 回菜单 / 直进关卡 ⇒ 时钟硬复位静息、清弹出门标（其余 9 弹窗同步出栈口径）。 */
    private _cancelPageFx(): void {
        this._closingLevels = false;
        this._levelsPurpose = 'play';
        this._menuModal.reset();
    }

    /**
     * 推进 Q 弹时钟（`dt` 固定步进秒，⛔ 不用墙钟 ⇒ 金样本可复现）：弹出终点才离页发
     * 关闭事件；弹入终点不改任何状态（页/弹窗在入口处就已可交互）。
     */
    private _stepPageFx(dt: number): void {
        this._menuModal.update(dt * 1000);
        if (this._closingLevels && this._menuModal.phase === 'closed') {
            this._finishLevelsClose();
        }
    }

    /**
     * 一键导入（WXG-T-179 调试）：拉取服务最新一条结果 → 校验转形 → 追加进关表并直接入局。
     * 不走扣心闸门（调试通道，不污染 §3.14 体力语义）；结果经 `meta:studio-import` 事件回报告知 UI。
     */
    private _importFromStudio(): void {
        const studio = this._studio;
        if (!studio || this._studioBusy) return;
        this._studioBusy = true;
        const events = this._services?.events;
        const done = (ok: boolean, detail: string): void => {
            this._studioBusy = false;
            // 失败不得只进事件（无 UI 监听 ⇒ 静默）；console 是调试通道的最低反馈（WXG-T-179）。
            console.info(`[studio] ${ok ? '导入成功' : '导入失败'}：${detail}`);
            events?.emit('meta:studio-import', { ok, detail });
        };
        const get: HttpGet =
            this._services?.httpGet ??
            studio.get ??
            ((url: string): Promise<unknown> =>
                (globalThis as unknown as { fetch: (u: string) => Promise<{ json(): Promise<unknown> }> }).fetch(url).then((r) => r.json()));
        importLatest(studio.baseUrl, get).then(
            (outcome) => {
                if (!outcome.ok || !outcome.level) return done(false, outcome.errors[0] ?? '导入失败');
                const errs = this.play.importLevel(outcome.level);
                if (errs.length) return done(false, errs[0] ?? '校验失败');
                this._phase.resetTo('play');
                this._cancelPageFx();
                this._emitOverlay(false);
                done(true, outcome.level.name);
            },
            (e: unknown) => done(false, String((e as { message?: string })?.message ?? e)),
        );
    }
    // #endregion

    // #region menu-input-view 菜单输入与视图数据
    private _readMenuInput(): void {
        const services = this._services;
        if (!services) return;
        const snap = services.input.snapshot;
        services.viewport.screenToDesign(this._pointer, snap.x, snap.y);
        // `[WXG-T-1116]` 调试面板 = 恒置顶 UI：菜单真输入通道也要先判它（与 `_dispatchMetaTap`
        // 同语义，命中即吞）——否则面板矩形不在 `hitTestMeta` 按钮表内 ⇒ 按下登记 null、
        // 抬起提交门（`_commitMenuPress` 无登记早退）零派发，菜单相位点击面板永无反应。
        if (snap.justDown && this.play.tapDebugPanel(this._pointer.x, this._pointer.y)) return;
        // `[WXG-T-432]` 好友榜面板 = 模态：占用期菜单输入全拦，只处理面板按钮的按下/抬起同点派发。
        // `[WXG-T-442]` 占用判据不能只看 `visible`：退场那 150ms（`PANEL_OUT_MS`）里面板仍可见、
        // 但已 `!interactive` ⇒ 旧判据把整屏输入一起吞，「返回」后立刻点「好友榜」有概率点不上
        // （要等退场走完重按）。现改成「接受点击 **或** 落在面板静态边界内」：板外的连点放行
        // （入口可重开，`ModalLifecycle.open` 从 closing 反向续走），板内的余震仍吞 —— 否则
        // 「返回」位置连点会穿到下方橱窗 = 误进选关页。
        if (
            this.play.rankOpen &&
            (this.play.rankInteractive || this.play.rankContains(this._pointer.x, this._pointer.y))
        ) {
            if (snap.justDown) {
                this._rankPress = this.play.hitRank(this._pointer.x, this._pointer.y);
                if (this._rankPress === null && this.play.rankInteractive && !this.play.rankContains(this._pointer.x, this._pointer.y)) {
                    this._rankPress = 'close';
                }
                // `[WXG-T-445]` 面板打开期同样留探针（看「点在哪 / 有没有被面板吃掉」）。
                this._tapTrace = {
                    x: this._pointer.x,
                    y: this._pointer.y,
                    label: this._rankPress ? `rank:${this._rankPress}` : 'rank:MISS',
                };
            }
            this._menuPress = null;
            this._viewData.pressed = null;
            if (!snap.isDown) {
                const press = this._rankPress;
                this._rankPress = null;
                const hit = this.play.hitRank(this._pointer.x, this._pointer.y);
                if (press && (hit === press || (press === 'close' && !this.play.rankContains(this._pointer.x, this._pointer.y)))) {
                    this.play.tapRank(press);
                }
            }
            return;
        }
        this._rankPress = null;
        // `[WXG-T-935]` 设置可视窗拖拽滚动：按下只登记起点，纵向位移超 tap-slop 才接管
        // （→ 取消按钮提交门）；松手结束手势、不派发按钮。
        if (this._phase.overlay === 'settings') {
            if (snap.justDown) {
                const vp = settingsViewport();
                this._settingsPressInView = inBox(vp, this._pointer.x, this._pointer.y);
                this._settingsDragStartY = this._pointer.y;
                this._settingsDragStartScroll = this._settingsScroll;
                this._settingsDragging = false;
            } else if (this._settingsPressInView && snap.isDown) {
                const scale = this._services?.viewport.fit.scale ?? 1;
                const slop = Math.round(TAP_SLOP_CSS / scale);
                const dy = this._pointer.y - this._settingsDragStartY;
                if (!this._settingsDragging && Math.abs(dy) > slop) {
                    this._settingsDragging = true;
                    this._menuPress = null;
                    this._viewData.pressed = null;
                }
                if (this._settingsDragging) {
                    const max = settingsScrollLimit(this._debugAllowed);
                    const next = this._settingsDragStartScroll + dy;
                    this._settingsScroll = next < 0 ? 0 : next > max ? max : next;
                }
            }
            if (!snap.isDown) {
                this._settingsPressInView = false;
                if (this._settingsDragging) {
                    this._settingsDragging = false;
                    this._menuPress = null;
                    this._viewData.pressed = null;
                    // `[ADR-0037]` 不吸附整行：滚动停在手指停下的位置，半露行由裁切渲染
                    // （`settings-content` 只跳过完全在窗外的行）。
                    return;
                }
            }
        } else {
            this._settingsPressInView = false;
            this._settingsDragging = false;
        }
        if (snap.justDown) {
            // `[WXG-T-1360 · T-Fix-02]` 生产真输入链同口径关闭回厅通知气泡并写回 seenNoticeMask
            // （K-038：测试钩子 `_dispatchMetaTap` 之外，真机/Harness 也必须能关掉猫爪气泡）。
            if (this._noticeActive !== null) this._dismissMetaNotice();
            const btn = this._hitMetaGated(this._pointer.x, this._pointer.y);
            // `[WXG-T-445]` 记下「判定到的点 + 吃这颗点的钮」，Debug 开时画成十字探针。
            this._tapTrace = { x: this._pointer.x, y: this._pointer.y, label: btn ? btn.id : 'MISS' };
            if (btn?.id === 'open-levels' && this._phase.overlay === 'none') {
                // 点在玻璃上先记下来，松手再决定是点按还是翻页。
                this._menu.press(this._pointer.x, this._pointer.y, this._clock());
            } else {
                this._menuPress = btn; // 抬起提交门：按下不派发，只登记（未命中任何钮 = null）
            }
        } else if (this._menu.glass && snap.isDown) {
            this._menu.move(this._pointer.x, this._pointer.y, this._clock());
        }
        if (!snap.isDown) {
            // 抬起帧：先结玻璃手势，再结按钮提交门（旧写法在此提前 return ⇒ 一固定步内的
            // down+up（WXG-T-170 真机亚帧快点击）被整段吞掉，本序顺带补上）。
            if (this._menu.glass) this._releaseGlass();
            this._commitMenuPress();
            this._viewData.pressed = null;
            return;
        }
        // 拖玻璃时不点亮滑过的别的钮。
        this._viewData.pressed = this._menu.dragging
            ? null
            : this._hitMetaGated(this._pointer.x, this._pointer.y);
    }

    /**
     * 抬起提交门的抬起腿（WXG-T-295）：抬起点仍命中**同一颗钮**（id + slot）才按旧腿派发；
     * 拖出热区 / 换钮 ⇒ 静默取消（零事件、零扣心、不发 `meta:overlay`）。无论提交或取消都清登记。
     */
    private _commitMenuPress(): void {
        const press = this._menuPress;
        this._menuPress = null;
        if (!press) return;
        const hit = this._hitMetaGated(this._pointer.x, this._pointer.y);
        if (hit && hit.id === press.id && hit.slot === press.slot) {
            this._applyMetaAction(hit);
            return;
        }
        // `[WXG-T-443]` 抬起容差：手指在按下→抬起间下飘出框（88 高钮 ≡ 44 css px）时，旧口径
        // 静默取消 ⇒ 用户「向下点一点就不响应」。只对**已登记的那颗钮**外扩容差再判一次；
        // `[WXG-T-450]` 容差改**屏幕尺度**（`TAP_SLOP_CSS` css px）：真机手感按手指实际位移量定，
        // 各档屏宽恒定 —— design = css / fit.scale（`screenToDesign` 同式），375 宽机 12 css ⇒ 24 设计。
        // ⛔ 不跨钮命中（换了钮 / 拖到别的钮上仍取消，零事件零扣心）。
        const scale = this._services?.viewport.fit.scale ?? 1;
        const slop = Math.round(TAP_SLOP_CSS / scale);
        if (inBox(press.box, this._pointer.x, this._pointer.y, slop)) this._applyMetaAction(press);
    }

    /** 松手：点按 ⇒ 进选关；拖动 ⇒ 翻页 / 回弹已在 Presenter 内启动。 */
    private _releaseGlass(): void {
        if (this._menu.release(this._clock()) !== 'open') return;
        this._openLevelsFromMenu(); // EP13-S2：与 `open-levels` 两入口同源同闸
    }

    /**
     * `[WXG-T-919]` 菜单 → 选关页的**唯一闸门**（钮提交门 / 玻璃手势两入口共用）。
     * 用户 2026-11-12 令「首页锁状态是不能点击进入选关页面的」⇒ 在 R13（空橱窗零事件）之外，
     * 再挡**章门票未达成**（`arcTicketOpen === false`，即木牌仍挂 N/M 只读件的那一态）：
     * 锁态已由锁图占位 + 木牌「未开启」+ 常驻进度件完整告知，⛔ 为「浏览」开放一个什么都做不了的页
     * （改判 R14；旧口径「浏览合法」划线留档于 `arc-level-select-spec §4`）。
     * ⚠ 选关页内格级闸门（R15 / `pick-level`）保留 = **第二层防御**（页内进度可能随时推进）。
     * @returns false = 零事件（不切 overlay、不发事件、零扣心、不翻页）。
     */
    private _openLevelsFromMenu(purpose: 'play' | 'demo' = 'play'): boolean {
        // EP13-S4 · R13：末页空橱窗无大关实体 ⇒ 零事件。
        if (this._menu.offset >= ARC_OPEN_MAX) return false;
        // S-4：入口闸门 = 门票成立 ∨ 推进位已越过章首（首章恒真）；⛔ 每帧算，只在此刻算。
        this._proj.refreshArcGate(this._menu.offset);
        if (!this._viewData.arcTicketOpen) {
            // `[WXG-T-1349 · spec §3.5]` 门票拦截归因埋点（零事件闸门不变 ⇒ 仍不切 overlay）；
            // `arcStarGot/Need` = `refreshArcGate` 刚刷的只读告知值（未开告知态 ⇒ 0）。
            this._services?.events.emit('arc_gate_blocked', {
                arc: this._menu.offset,
                purpose,
                starGot: this._viewData.arcStarGot ?? 0,
                starNeed: this._viewData.arcStarNeed ?? 0,
            });
            return false;
        }
        this._levelsPurpose = purpose;
        this._phase.openLevels(this._menu.offset);
        this._emitOverlay(true);
        this._beginMenuEnter();
        return true;
    }

    /**
     * 作品墙陈列序（`[WXG-T-1193]` 缓存与重建已下沉 {@link MenuProjection.wallSlotsFor}）：
     * 本壳只算门票重算口径页（菜单态 = 橱窗当前页，选关态 = `levelsArc`，WXG-T-490 裁定）。
     */
    private _wallSlotsFor(): readonly number[] {
        return this._proj.wallSlotsFor(this._phase.levelsArc,
            this._phase.overlay === 'none' ? this._menu.offset : this._phase.levelsArc);
    }

    /** `slot → 关卡引用`（先走 {@link _wallSlotsFor} 的同批重建，再取缓存引用 ⇒ 每帧零分配）。 */
    private _wallLevelsFor(): readonly (BeadsLevelRaw | undefined)[] {
        return this._proj.wallLevelsFor(this._phase.levelsArc,
            this._phase.overlay === 'none' ? this._menu.offset : this._phase.levelsArc);
    }

    /**
     * `[WXG-T-920]` **有效解锁前沿 = 「解锁」的唯一判据**已下沉
     * {@link MenuProjection.unlockedFrontier}（入口闸 / 三态 / 陈列 / 高亮 / 选关格全读那一处）。
     */
    private get _debugUnlockAll(): boolean {
        return this._debugAllowed && this.play.debugPlaytest;
    }

    private get _debugInfiniteStamina(): boolean {
        return this._debugAllowed && this.play.debugPlaytest;
    }

    private _metaViewData(): MetaViewData {
        const v = this._viewData;
        const m = this.meta;
        // `[WXG-T-1190]` 每日投影：每帧只比一次日期键（跨日才重算选图/难度，热路径零重算）。
        this._refreshDaily(false);
        // `[WXG-T-1360]` 渐进投影仅在事件腿置脏后重算（热路径只读引用）。
        if (this._progressiveUnlock && this._unlockDirty) this._refreshProgressive();
        // `[WXG-T-1265]` 公告 / 昵称投影：只读缓存引用与快照 getter，每帧零分配（⛔ 不 slice/重算）。
        v.announcements = this._cachedVisibleAnnouncements;
        v.announcementsVisible = this.announcementsVisible;
        v.nickname = m ? m.nickname : '';
        v.stamina = m ? m.stamina : 0;
        v.staminaMax = m ? m.staminaMax : 0;
        // `[WXG-T-1268]` 空位（未配 stamina-refill）⇒ 弹窗屏蔽看视频提示与广告入口（`heartAdUsable=false`），
        // 玩家只看到恢复倒计时；真位回填后自动恢复广告行与可领钮。
        const heartAdUsable = isPlacementAdUsable(this._services, BEADS_AD_PLACEMENTS.staminaRefill);
        v.heartAdUsable = heartAdUsable;
        // §3.14 v1.99：心条只出 `cur/max`（旧「未满心时追 ▶N 日限尾段」已废）；本字段仅留作只读快照。
        v.heartAdsLeft = m && heartAdUsable ? m.heartAdsLeft : 0;
        v.staminaNextRegenSec = m ? Math.ceil(m.nextHeartMs / 1000) : 0;
        // `[WXG-T-1191]` 装扮馆试用钮投影（日限余量 + 现役试用珠面 ⇒ 禁用态判据，§3.4.2）。
        v.materialTrialAdsLeft = m ? m.materialTrialAdsLeft : 0;
        v.trialBeadStyle = this.play.trialBeadStyle;
        v.coins = m ? m.coins : 0;
        v.overlay = this._phase.overlay;
        // `[WXG-T-935]` 设置可视窗滚动量（绘制与命中同读本字段）。
        v.settingsScroll = this._settingsScroll;
        // `[WXG-T-1331]` 装扮馆双页签 / 页码（纯 UI 瞬态只读投影）。
        v.skinsTab = this._skinsTab;
        v.skinsPage = this._skinsPage;
        // `[WXG-T-1362]` 道具升级兼容门只读投影（门关恒 false；等级直读 meta 预分配引用）。
        v.powerupUpgradeEnabled = this._powerupUpgradeEnabled;
        v.powerupLevels = this._powerupUpgradeEnabled && m ? m.powerupLevels : undefined;
        // UI-42 前置（WXG-T-314）：选关页不透明度（淡入 ease-out、淡出 ease-in；静息 = undefined）。
        // `[WXG-T-1220]` 退役：动效投影改走 `modalState`/`modalProgress`（绘制与遮罩单源）。
        // 测试后门绕过 `_beginMenuEnter` 直压栈（`phase === 'closed'`）⇒ 回退 `'open'/1` 稳态（不画空）。
        if (this._phase.overlay === 'none') {
            v.modalState = undefined;
            v.modalProgress = undefined;
        } else if (this._menuModal.phase === 'closed') {
            v.modalState = 'open';
            v.modalProgress = 1;
        } else {
            v.modalState = this._menuModal.phase;
            v.modalProgress = this._menuModal.progress;
        }
        // `[WXG-T-340]` 选关页空带大关名（§11.4：与墙同源 = `levelsArc` 的大关 title；⛔ 不借 boss 关派生 title）。
        v.chapterTitle = ARCS[this._phase.levelsArc]?.title;
        v.signinDay = m ? m.signinDay : 0;
        v.canClaim = m ? m.canClaim : false;
        v.bgmMuted = this.play.bgmMuted;
        v.sfxMuted = this.play.sfxMuted;
        v.reduceMotion = this.play.reduceMotion;
        v.largeText = this.play.largeText;
        v.vibrate = this.play.vibrateOn;
        if (v.debugPlaytest !== this.play.debugPlaytest) {
            this._proj.refreshArcGate(this._menu.offset);
        }
        v.debugInfo = this.play.debugInfo;
        v.debugGuides = this.play.debugGuides;
        v.debugPlaytest = this.play.debugPlaytest;
        v.debugAllowed = this._debugAllowed;
        // `[WXG-T-445]` 触点探针只在 Debug 开时外发（关 ⇒ 字段缺省 ⇒ 渲染层零指令）。
        v.tapTrace = this.play.debugGuides ? this._tapTrace : undefined;
        // [WXG-T-434] E4 幽灵符号开关回显（暂停面板行5 与盘面渲染共读同一 getter）。
        v.ghostSymbol = this.play.ghostSymbol;
        // [WXG-T-1151 DEC-2] 智能续选开关回显（设置弹窗行共读同一 getter）。
        v.smartAutoSelect = this.play.smartAutoSelect;
        // EP11-S5 行4 两钮回显（与暂停面板共读同一对 getter ⇒ 两入口恒一致）。
        v.beadStyle = this.play.beadStyle;
        v.beadSize = this.play.beadSize;
        // EP12-S8 皮肤钮回显（同一 getter 单源）。
        v.skinId = this.play.skinId;
        // `[WXG-T-1357]` 光效托盘主题与 S12 良工 9 折券余额投影（每帧只读，零分配）。
        v.vfxThemeId = this.play.vfxThemeId;
        v.stampDiscountTickets = m ? m.stampDiscountTickets : 0;
        // 选关屏数据（均只读引用，零分配）。
        v.levelCount = this.play.levelCount;
        // `[WXG-T-912]` 选关高亮 = **解锁范围内第一个 0 星关**（用户令，2026-11-12 由 T-911「最高解锁关」改口径）。
        // 判例（用户截图）：「L1/L2 已得星、L3 未打 ⇒ 应高亮第三关」；⛔ 不跟最后载入关（`play.levelIndex`）
        // ——玩家回放旧关后回菜单时载入关会停在旧关，高亮若跟它走就漂回已通关。
        // 全通（解锁范围内均 ≥1 星）⇒ 回落最高解锁关（进度前沿），保证全通态仍有高亮。
        // 只读星账原始引用 + 解锁位，≤关卡数整数比较、零分配（热路径）。
        const stars = this.play.starsByLevelRaw;
        // `[WXG-T-920]` 解锁 = `_unlockedFrontier`（门票成立 ⇒ 章首必已解锁）：高亮/墙格同源。
        const unlocked = Math.max(0, Math.min(this._proj.unlockedFrontier(this._phase.levelsArc), this.play.levelCount));
        let current = unlocked > 0 ? unlocked - 1 : 0;
        for (let i = 0; i < unlocked; i += 1) {
            if ((stars[i] ?? 0) === 0) {
                current = i;
                break;
            }
        }
        v.currentLevelIndex = current;
        v.maxUnlockedLevel = this._proj.unlockedFrontier(this._phase.levelsArc);
        v.starsByLevel = stars;
        // 陈列序映射：只读引用缓存表（每帧零分配）。
        v.wallSlots = this._wallSlotsFor();
        // 槽位 → 关卡引用（同一缓存批，T-2B 缩略聚合的只读入口）。
        v.wallLevels = this._wallLevelsFor();
        // `[WXG-T-1179]` 槽位 → 难/超难角标（同一缓存批，按引用投影）。
        v.wallTierBadges = this._proj.wallTierBadges;
        // 走马灯 = **大关页**（EP13-S4，C-2 ③⑤；Q16 = 甲）：展品 = 该大关收尾关（boss）的
        // **珠面缩略**（`_arcBossLevel`，2026-11-20 用户令取消 boss 纹理展示），
        // 三态 = `ARCS[页].levelRefs` 归约（判据见 {@link _arcState}）。
        // 末页 `ARC_OPEN_MAX` = 空橱窗（无大关实体 ⇒ 点图零事件，R13）。
        const off = this._menu.offset;
        const soon = off >= ARC_OPEN_MAX;
        v.carouselComingSoon = soon;
        // `[BD-62]` 边界可见性：与 `nudge` 的 clamp 同语义（首张无上一可翻、末张无下一可翻）。
        // ⇒ 视图不再画越界那一侧的箭头（旧行为 = 两端一直画，点了无反应）。
        v.carouselFirst = off <= 0;
        v.carouselLast = off >= this._menu.pages - 1;
        // `[WXG-T-490]` 起点页投影（条 4）：离开起点页 ⇒ 主钮文案走浏览态、艺术字切图让位文字腿。
        // 每次两 int 比较（零分配）；关号直读 `currentLevel.id`（装配下标 + 1，与关序显示同轴）。
        v.carouselOnStartPage = off === this._proj.startArcPage();
        v.startLevelSeq = this.play.currentLevel.id;
        // `[WXG-T-913]` 陈列关 = 本大关解锁内第一个 0 星关（推关态展示「正在推的那一关」）；
        // 大关全通 / 未解锁 ⇒ 回落 boss。橱窗展品 = 本大关 boss 关珠面缩略（`[2026-11-20]`
        // 用户令：取消 boss 纹理展示），与木牌陈列关解耦；陈列 boss 时木牌回落 `lv.title`。
        const showcase = soon ? undefined : this._proj.arcShowcaseLevel(off);
        v.carouselLevel = showcase;
        v.carouselTitle = showcase !== undefined && showcase !== this._proj.arcBossLevel(off)
            ? ARCS[off]?.title
            : undefined;
        // `[WXG-T-914]` 没有在推的关（陈列回落 boss）⇒ 第二行改状态词（已通关 / 未开启）。
        v.carouselSeqLabel = soon ? undefined : this._proj.arcSeqLabel(off, 0);
        v.carouselState = soon ? undefined : this._proj.arcState(off);
        v.carouselArtLevel = soon ? undefined : this._proj.arcBossLevel(off);
        v.carouselProgress = soon ? 0 : this._proj.arcProgress(off);
        v.carouselDx = this._menu.dx;
        v.carouselT = this._menu.t;
        const sign = this._menu.peerSign();
        const pi = off + sign;
        const peerSoon = sign !== 0 && pi === ARC_OPEN_MAX;
        const peerPage = sign !== 0 && pi >= 0 && pi < ARC_OPEN_MAX ? pi : -1;
        v.carouselPeerComingSoon = peerSoon;
        v.carouselPeerSign = sign === 0 ? undefined : sign;
        if (peerPage < 0) {
            v.carouselPeer = undefined;
            v.carouselPeerTitle = undefined;
            v.carouselPeerSeqLabel = undefined;
            v.carouselPeerState = undefined;
            v.carouselPeerArtLevel = undefined;
            v.carouselPeerProgress = 0;
        } else {
            const peerShowcase = this._proj.arcShowcaseLevel(peerPage);
            v.carouselPeer = peerShowcase;
            v.carouselPeerTitle = peerShowcase !== undefined && peerShowcase !== this._proj.arcBossLevel(peerPage)
                ? ARCS[peerPage]?.title
                : undefined;
            v.carouselPeerSeqLabel = this._proj.arcSeqLabel(peerPage, 1);
            v.carouselPeerState = this._proj.arcState(peerPage);
            v.carouselPeerArtLevel = this._proj.arcBossLevel(peerPage);
            v.carouselPeerProgress = this._proj.arcProgress(peerPage);
        }
        v.studioEnabled = this._studio !== undefined;
        // `[WXG-T-432]` 好友榜面板（复用视图对象，零分配）。
        v.rank = this.play.rankOpen ? this.play.rankView() : undefined;
        // `[WXG-T-470/471/472]` 批 1 派生投影：遍历 starsByLevel（只读引用，零分配），
        // 返回 number，不改数组 —— 热路径零分配纪律。
        let ts = 0;
        let cc = 0;
        for (let i = 0; i < v.starsByLevel.length; i++) {
            const s = v.starsByLevel[i] ?? 0;
            ts += s;
            if (s > 0) cc++;
        }
        v.totalStars = ts;
        v.clearedCount = cc;
        // `[WXG-T-1335 · P3-C4]` 咪豆每帧就地投影（复用写槽零分配；⛔ 无控制器 ⇒ 字段缺省，
        // 绘制腿 `shopCat === undefined` 零指令）+ 双页签瞬态只读引用赋值。
        const catCtrl = this._catCtrl;
        if (catCtrl) {
            const arg = this._catProjArg;
            arg.canPetRewardToday = m ? m.canPetCatRewardToday : true;
            arg.accessoryId = m?.catAccessoryId ?? null;
            arg.styleSet = m?.catStyleSet ?? SHOP_CAT_DEFAULT_STYLE_SET;
            v.shopCat = catCtrl.project(arg);
            v.shopCatTimeSec = this._catTimeSec;
            v.catStyleSet = arg.styleSet;
        } else {
            v.shopCat = undefined;
            v.catStyleSet = undefined;
        }
        // `[WXG-T-1360 · spec §2.3-4]` 渐进开启且备料单未解锁 ⇒ 保持 undefined（单页日历兼容门）。
        const showPrep = !this._progressiveUnlock || this._unlockFlags?.dailyPrepTabVisible === true;
        v.signinTab = showPrep ? this._signinTab : undefined;
        v.dailyPrep = showPrep ? (this._dailyPrepCache ?? undefined) : undefined;
        v.galleryTab = this._galleryTab;
        v.stamps = this._stampsCache ?? undefined;
        v.stampsPage = this._stampsPage;
        // `[WXG-T-1360 · spec §2.3]` 渐进 UI 只读投影（缺省 / 关闭 ⇒ 逐指令保持旧版）。
        v.progressiveUnlock = this._progressiveUnlock;
        v.unlockFlags = this._progressiveUnlock ? this._unlockFlags : undefined;
        v.activeMetaNotice = this._progressiveUnlock ? this._noticeActive : null;
        v.galleryRightTab = this._progressiveUnlock ? this._galleryRightTab : 'stamps';
        v.apprenticeStudy = this._progressiveUnlock ? this._apprenticeStudy : null;
        v.showL09StampsTransitionBubble = this._progressiveUnlock
            && this._showL09Bubble
            && this._galleryTab === 'stamps';
        v.apprenticeSummaryBadge = this._progressiveUnlock ? this._apprenticeSummaryBadge : '';
        return v;
    }

    private _emitOverlay(open: boolean): void {
        // `[WXG-T-1220]` 关闭事件 = 弹窗出栈 ⇒ 时钟同帧收口（9 弹窗同步关契约；levels 弹出终点经此幂等复位）。
        if (!open) this._menuModal.reset();
        this._services?.events.emit('meta:overlay', { open, name: open ? this._phase.overlay : 'none' });
    }
    // #endregion
}

// #region factory 工厂函数
/**
 * Harness/host factory. `clock` defaults to `Date.now`; production hosts may
 * pass a platform wall clock. This is the host's drop-in `Game` — WXG-T-420 T9
 * moved the play render leg here, so `createBeadsGame` alone no longer draws.
 */
export function createBeadsShell(options: Omit<BeadsShellOptions, 'clock'> & { clock?: () => number } = {}): BeadsShell {
    return new BeadsShell({ ...options, clock: options.clock ?? ((): number => Date.now()) });
}
// #endregion
