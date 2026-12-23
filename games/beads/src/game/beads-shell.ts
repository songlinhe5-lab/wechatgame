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
import { FeatureRegistry, ModalLifecycle } from '@wxgame/framework';
import { type BeadsFeatureContext } from '../features/index.js';
import { ShellPerfProbe, motionLine, type StressSummary } from '../diagnostics/shell-perf-probe.js';
import {
    FACET4_STYLE_ID,
    BEAD_SIZE_DEFAULT,
    STAMINA_START_COST,
    POWERUP_BUY_PRICE_HOURGLASS,
    AUDIO_CLIP_BGM,
    // `[WXG-T-1335 P3-C4]` 咪豆双套缺省档（壳层投影/海报出镜兜底）。
    SHOP_CAT_DEFAULT_STYLE_SET,
    type AllPowerupType,
    type MenuAnchors,
    type PowerupType,
    type ShopCatStyleSet,
} from '../config/tuning.js';
import {
  type InterstitialPacer,
} from './beads-game/effects-dispatch.js';
// `[WXG-T-1190 · TODO-MT-04]` 每日选图纯内核（壳层按日期键缓存投影，热路径零每帧重算）。
import {
    arcIndexOfLevel,
    MenuProjection,
} from './beads-game/menu-projection.js';
import { BeadsGame, type BeadsGameOptions } from './beads-game.js';
import { LEVELS } from '../config/levels.js';
import type { BeadsLevelRaw } from '../config/data-contract.js';
// 2026-10-10 #2：墙序改配置文件顺序（恒等），本文件不再按 DI 排序。
// `[WXG-T-1135]` 详情「双标签」只取 label：difficultyOf 不参与排序 / 分带。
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
} from './cloud-sync.js';
import { PLAYER_NICKNAME_MAX_LEN, sanitizeNickname } from './meta-save-schema.js';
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
// `[WXG-T-1360]` 学徒成长轨 + 渐进开启纯函数 / 单槽通知队列（零引擎 / 零 DOM）。
import {
    type ApprenticeRank,
} from '../systems/apprentice-track.js';
import {
    MetaNoticeQueue,
    type GalleryRightTab,
    type MetaNotice,
    type ProgressiveUnlockState,
} from '../systems/progressive-unlock.js';
import type { RankPanelView } from '../systems/rank-panel.js';
import { DEFAULT_SKIN_ID } from '../config/skins/registry.js';
import { DEFAULT_VFX_THEME_ID } from '../config/vfx-themes.js';
import { MainMenuPresenter } from '../ui/main-menu-presenter.js';
import type { BeadsPalette } from '../view/palette.js';
import type { PausePanelAction } from '../systems/pause-panel.js';
import { type HttpGet } from './level-import.js';
import { UiRoot } from '../ui/ui-root.js';
import type { UiDebugState, UiToastState } from '../ui/ui-host.js';
import type { ToastTone } from '../view/toast-view.js';
import type { PlayPanelName } from '../view/view-model.js';
import type { BeadsPhase } from './state.js';
import { PhaseRouteBinder, type PhaseModal, type ShellScreen } from '../ui/phase-route-binder.js';
// WXG-T-420 T9：对局页的视图绑定上移到组装层（Game 只出快照）。
import { renderPlayPage, renderPlayPanel } from '../ui/play-binding.js';
import {
    buildMetaModal,
    buildMetaView,
    setSkinOwnedResolver,
    setTableMatOwnedResolver,
    setVfxThemeOwnedResolver,
} from '../ui/meta-binding.js';
import { ReplayRecorder } from '../replay/recorder.js';
// [WXG-T-1187] 海报导出管线（L6：`game/ → ui/ → view/` 单向；view 只取类型）。
import {
    type OffscreenCanvasFactory,
    type PosterExportResult,
} from '../ui/poster-export.js';
import type { PosterCardModel } from '../view/poster-view.js';
import type { ReplayRecording } from '../replay/recorder.js';
import type { ReplayPlayer } from '../replay/player.js';
import { BotDriver } from '../bot/driver.js';
import { replayEntryState, type ReplayViewModel } from '../replay/view-model.js';
import { ReplayCoordinator, type ReplayCoordinatorHost } from './beads-shell/replay-coordinator.js';
import { MetaActionCoordinator, type MetaActionCoordinatorHost } from './beads-shell/meta-action-coordinator.js';
import { MenuStartCoordinator, type MenuStartCoordinatorHost } from './beads-shell/menu-start-coordinator.js';
import { MenuInputViewCoordinator, type MenuInputViewCoordinatorHost } from './beads-shell/menu-input-view-coordinator.js';
import { ProgressiveTransitionCoordinator, type ProgressiveTransitionCoordinatorHost } from './beads-shell/progressive-transition-coordinator.js';
import { ShellInitCoordinator, type ShellInitCoordinatorHost } from './beads-shell/shell-init-coordinator.js';
import { GalleryDailyCoordinator, type GalleryDailyCoordinatorHost } from './beads-shell/gallery-daily-coordinator.js';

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
    /** `[WXG-T-1383]` Wave C4：回放页域单向协作模块（见 `beads-shell/replay-coordinator.ts`）；构造期一次性装配，零每帧分配。 */
    private readonly _replayCoord: ReplayCoordinator;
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
    /** `[WXG-T-1186]` 展厅本地展示态（壳持有；协调器经宿主读写）。 */
    private _galleryArc = 0;
    /** `[WXG-T-1189 · TODO-MT-03]` 由展厅纪念卡进入的禅意局 ⇒ 退出时无缝回展厅（保留章节下标）。 */
    private _zenReturnToGallery = false;
    /** `[WXG-T-1387]` Wave C4-R2a：元动作分发与展厅/每日/分享/海报域单向协作模块（构造期一次性装配）。 */
    private readonly _metaActions: MetaActionCoordinator;
    private readonly _galleryDaily: GalleryDailyCoordinator;
    /** `[WXG-T-1391]` Wave C4-R2b：菜单开局 / 输入视图 / 渐进过渡 / 初始化装配四域单向协作模块。 */
    private readonly _menuStart: MenuStartCoordinator;
    private readonly _menuInputView: MenuInputViewCoordinator;
    private readonly _progressiveTransition: ProgressiveTransitionCoordinator;
    private readonly _shellInit: ShellInitCoordinator;
    /** UI-40：走马灯页位 / 位移 / 吸附 / 玻璃手势全在 Presenter（本壳零走马灯字段）。 */
    private readonly _menu = new MainMenuPresenter();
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
    /** 广告订阅退订器（`init` 登记、`dispose` 释放）。 */
    private readonly _adOffs: Array<() => void> = [];
    /** 事件总线订阅退订器（WXG-T-403 haptic:trigger 等；`init` 登记、`dispose` 释放）。 */
    private readonly _eventOffs: Array<() => void> = [];
    /** UI-25：UiRoot 的调试投影复用对象（与 `BeadsGame.debugState` 同口径）。 */
    private readonly _uiDebug: UiDebugState = { enabled: false, frameMs: 0, drawMs: 0, paintCalls: 0, commands: 0, phase: '', level: '', detail: '', tickMs: 0, engineDrawMs: 0, idleMs: 0, expanded: false, debugFlags: 0, breakdown: { vectorMs: 0, blitMs: 0, textMs: 0, scopeMs: 0, vectorCalls: 0, blitCalls: 0, textCalls: 0 } };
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
            onReplayRequest: () => this._replayCoord.enter('own-last'),
            // 暂停面板「回主菜单」次钮 → 切到菜单（真机反馈裁定：弃本局棋盘——下次「开始游戏」= 全新开当前关）。
            onMenuRequest: () => this.showMenu(),
            // [WXG-T-1187] 通关页「炫耀」→ 动态海报导出管线（越界回退 fireShare 在壳内裁决）。
            onShareRequest: () => this._galleryDaily.shareFinishPoster(),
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
            onOpenSkinsFromClear: () => this._galleryDaily.openSkinsFromClear(),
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
            replay: (b) => this._replayCoord.render(b),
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
        // `[WXG-T-1383]` Wave C4：回放页域单向装配（host 注入屏幕 / 关卡墙 / play / services / 指针 / 录制器 /
        // 切屏动作），构造期一次性完成，零每帧分配；`buildBotDemo` 走宿主公开方法腿 ⇒ 保既有测试
        // `vi.spyOn(shell, 'buildBotDemo')` 白盒拦截零漂移。
        const self = this;
        const replayHost: ReplayCoordinatorHost = {
            get screen(): ShellScreen { return self._phase.screen; },
            get wallBaseLevels(): readonly BeadsLevelRaw[] { return self._wallBaseLevels; },
            play: self.play,
            get services(): GameServices | null { return self._services ?? null; },
            pointer: self._pointer,
            get replayRecorder(): ReplayRecorder { return self._replay; },
            buildBotDemo: (levelIndex) => self.buildBotDemo(levelIndex),
            resetPhaseTo: (screen) => { self._phase.resetTo(screen); },
            syncPlayPhase: (): void => {
                self._phase.syncPhase(self.play.phase, self.play.mode, self.play.clearPanel.visible,
                    self.play.rankPanel.visible);
            },
            cancelPageFx: () => { self._cancelPageFx(); },
        };
        this._replayCoord = new ReplayCoordinator(replayHost);
        // `[WXG-T-1387]` Wave C4-R2a：展厅/每日/分享/海报域与元动作分发域单向装配（构造期一次性，零每帧分配）。
        const galleryDailyHost: GalleryDailyCoordinatorHost = {
            get viewData() { return self._viewData; },
            get play() { return self.play; },
            get meta() { return self.meta; },
            get services() { return self._services; },
            get phase() { return self._phase; },
            get wallBaseLevels() { return self._wallBaseLevels; },
            get progressiveUnlock() { return self._progressiveUnlock; },
            get galleryArc() { return self._galleryArc; }, set galleryArc(v) { self._galleryArc = v; },
            get unlockFlags() { return self._unlockFlags; },
            get unlockDirty() { return self._unlockDirty; },
            get stampsUnlocked() { return self._stampsUnlocked; },
            get apprenticeRank() { return self._apprenticeRank; },
            get maxComboTierReached() { return self._maxComboTierReached; },
            get menuOffset() { return self._menu.offset; },
            get createOffscreenCanvas() { return self._createOffscreenCanvas; },
            get onPosterExported() { return self._onPosterExported; },
            get dailyPrepCache() { return self._dailyPrepCache; },
            set dailyPrepCache(v) { self._dailyPrepCache = v; },
            get stampsCache() { return self._stampsCache; },
            set stampsCache(v) { self._stampsCache = v; },
            get prepSwapPendingSlot() { return self._prepSwapPendingSlot; },
            set prepSwapPendingSlot(v) { self._prepSwapPendingSlot = v; },
            get apprenticeSummaryBadge() { return self._apprenticeSummaryBadge; },
            set apprenticeSummaryBadge(v) { self._apprenticeSummaryBadge = v; },
            get zenReturnToGallery() { return self._zenReturnToGallery; },
            set zenReturnToGallery(v) { self._zenReturnToGallery = v; },
            get galleryTab() { return self._galleryTab; },
            set galleryTab(v) { self._galleryTab = v; },
            get stampsPage() { return self._stampsPage; },
            set stampsPage(v) { self._stampsPage = v; },
            get showL09Bubble() { return self._showL09Bubble; },
            set showL09Bubble(v) { self._showL09Bubble = v; },
            get skinsTab() { return self._skinsTab; },
            set skinsTab(v) { self._skinsTab = v; },
            get skinsPage() { return self._skinsPage; },
            set skinsPage(v) { self._skinsPage = v; },
            threeStarCount: () => self._threeStarCount(),
            refreshProgressive: () => { self._refreshProgressive(); },
            markProgressiveDirty: () => { self._markProgressiveDirty(); },
            emitOverlay: (open) => { self._emitOverlay(open); },
            beginMenuEnter: () => { self._beginMenuEnter(); },
            showMenu: () => { self.showMenu(); },
            dismissMetaNotice: () => { self._dismissMetaNotice(); },
            cancelPageFx: () => { self._cancelPageFx(); },
            recordRewardedAd: () => { self._pacer.recordRewardedAd(); },
            showShellToast: (text, ttlMs, tone) => { self._showShellToast(text, ttlMs, tone); },
        };
        this._galleryDaily = new GalleryDailyCoordinator(galleryDailyHost);
        const metaActionsHost: MetaActionCoordinatorHost = {
            get viewData() { return self._viewData; },
            get play() { return self.play; },
            get meta() { return self.meta; },
            get proj() { return self._proj; },
            get phase() { return self._phase; },
            get services() { return self._services; },
            get wallBaseLevels() { return self._wallBaseLevels; },
            get levelsPurpose() { return self._levelsPurpose; },
            get progressiveUnlock() { return self._progressiveUnlock; },
            get powerupUpgradeEnabled() { return self._powerupUpgradeEnabled; },
            get debugInfiniteStamina() { return self._debugInfiniteStamina; },
            get announcementsVisible() { return self.announcementsVisible; },
            get catCtrl() { return self._catCtrl; },
            get dailyDateKey() { return self._galleryDaily.dailyDateKey; },
            get stampsCache() { return self._stampsCache; },
            get unlockFlags() { return self._unlockFlags; },
            get l09TransitionNoticeBit() { return self._progressiveTransition.l09TransitionNoticeBit; },
            get signinTab() { return self._signinTab; },
            set signinTab(v) { self._signinTab = v; },
            get skinsTab() { return self._skinsTab; },
            set skinsTab(v) { self._skinsTab = v; },
            get skinsPage() { return self._skinsPage; },
            set skinsPage(v) { self._skinsPage = v; },
            get settingsScroll() { return self._settingsScroll; },
            set settingsScroll(v) { self._settingsScroll = v; },
            get settingsPressInView() { return self._settingsPressInView; },
            set settingsPressInView(v) { self._settingsPressInView = v; },
            get settingsDragging() { return self._settingsDragging; },
            set settingsDragging(v) { self._settingsDragging = v; },
            get galleryTab() { return self._galleryTab; },
            set galleryTab(v) { self._galleryTab = v; },
            get stampsPage() { return self._stampsPage; },
            set stampsPage(v) { self._stampsPage = v; },
            get showL09Bubble() { return self._showL09Bubble; },
            set showL09Bubble(v) { self._showL09Bubble = v; },
            get materialTrialPending() { return self._materialTrialPending; },
            set materialTrialPending(v) { self._materialTrialPending = v; },
            get materialTrialStyleId() { return self._materialTrialStyleId; },
            set materialTrialStyleId(v) { self._materialTrialStyleId = v; },
            get zenReturnToGallery() { return self._zenReturnToGallery; },
            set zenReturnToGallery(v) { self._zenReturnToGallery = v; },
            hiddenByProgressive: (action) => self._hiddenByProgressive(action),
            startGame: () => self.startGame(),
            openLevelsFromMenu: (purpose) => self._openLevelsFromMenu(purpose),
            nudgeMenu: (direction) => { self._menu.nudge(direction, self._clock()); },
            wallSlotsFor: () => self._wallSlotsFor(),
            promptNickname: () => { void self._promptNickname(); },
            importFromStudio: () => { self._importFromStudio(); },
            enterBotDemo: (levelIndex) => self._replayCoord.enter('bot-demo', levelIndex),
            startLevel: (index) => self._startLevel(index),
            shouldChargeStartStamina: (levelIndex) => self._shouldChargeStartStamina(levelIndex),
            tryApprenticeTeaBreak: (levelIndex) => { self._tryApprenticeTeaBreak(levelIndex); },
            materialTrialAdUsable: (services) => self._materialTrialAdUsable(services),
            finishMaterialTrialRewarded: () => { self._finishMaterialTrialRewarded(); },
            finishMaterialTrialDismissed: () => { self._finishMaterialTrialDismissed(); },
            finishMaterialTrialError: () => { self._finishMaterialTrialError(); },
            requestStaminaRefill: () => { self._requestStaminaRefill(); },
            markProgressiveDirty: () => { self._markProgressiveDirty(); },
            refreshProgressive: () => { self._refreshProgressive(); },
            emitOverlay: (open) => { self._emitOverlay(open); },
            beginMenuEnter: () => { self._beginMenuEnter(); },
            beginLevelsExit: () => { self._beginLevelsExit(); },
            cancelPageFx: () => { self._cancelPageFx(); },
            showShellToast: (text, ttlMs, tone) => { self._showShellToast(text, ttlMs, tone); },
            forwardSettingsAction: (action) => self.play.applySettingsAction(action as PausePanelAction),
            openGallery: (preserveArc) => { self._galleryDaily.openGallery(preserveArc); },
            stepGalleryArc: (delta) => { self._galleryDaily.stepGalleryArc(delta); },
            openGalleryCard: (slot) => self._galleryDaily.openGalleryCard(slot),
            closeGalleryCard: () => { self._galleryDaily.closeGalleryCard(); },
            closeGallery: () => { self._galleryDaily.closeGallery(); },
            selectGalleryStyle: (slot) => { self._galleryDaily.selectGalleryStyle(slot); },
            shareGalleryPoster: () => self._galleryDaily.shareGalleryPoster(),
            startGalleryZen: () => self._galleryDaily.startGalleryZen(),
            refreshDaily: (force) => { self._galleryDaily.refreshDaily(force); },
            refreshDailyPrep: () => { self._refreshDailyPrep(); },
            refreshStamps: () => { self._galleryDaily.refreshStamps(); },
            evaluateAndUnlockStamps: () => { self._evaluateAndUnlockStamps(); },
            requestPrepSwap: (slot) => { self._galleryDaily.requestPrepSwap(slot); },
            startDaily: () => self._galleryDaily.startDaily(),
            clearDetailLevel: () => { self._galleryDaily.clearDetailLevel(); },
            clearSkinConfirm: () => { self._galleryDaily.clearSkinConfirm(); },
        };
        this._metaActions = new MetaActionCoordinator(metaActionsHost);
        // `[WXG-T-1391]` Wave C4-R2b：菜单开局 / 输入视图 / 渐进过渡 / 初始化装配四域单向装配
        // （构造期一次性完成，零每帧分配；跨协调器交互一律经 Host 回调，⛔ 同级互引）。
        const menuStartHost: MenuStartCoordinatorHost = {
            play: self.play, get meta() { return self.meta; }, get services() { return self._services; },
            phase: self._phase, proj: self._proj, menu: self._menu, viewData: self._viewData,
            clock: () => self._clock(), get debugAllowed() { return self._debugAllowed; },
            get progressiveUnlock() { return self._progressiveUnlock; },
            get announcementsVisible() { return self.announcementsVisible; },
            get debugInfiniteStamina() { return self._debugInfiniteStamina; },
            get galleryRightTab() { return self._galleryRightTab; },
            get unlockFlags() { return self._unlockFlags; }, get noticeActive() { return self._noticeActive; },
            get stampsCache() { return self._stampsCache; }, get dailyPrepCache() { return self._dailyPrepCache; },
            get signinTab() { return self._signinTab; }, get galleryTab() { return self._galleryTab; },
            get stampsPage() { return self._stampsPage; }, get skinsTab() { return self._skinsTab; },
            get skinsPage() { return self._skinsPage; }, get powerupUpgradeEnabled() { return self._powerupUpgradeEnabled; },
            get settingsScroll() { return self._settingsScroll; }, set settingsScroll(v) { self._settingsScroll = v; },
            get zenReturnToGallery() { return self._zenReturnToGallery; }, set zenReturnToGallery(v) { self._zenReturnToGallery = v; },
            get materialTrialPending() { return self._materialTrialPending; }, set materialTrialPending(v) { self._materialTrialPending = v; },
            get materialTrialStyleId() { return self._materialTrialStyleId; }, set materialTrialStyleId(v) { self._materialTrialStyleId = v; },
            discardReplay: () => { self._replay.discard(); },
            refreshDaily: (force) => { self._galleryDaily.refreshDaily(force); },
            openGallery: (preserveArc) => { self._galleryDaily.openGallery(preserveArc); },
            clearSkinConfirm: () => { self._galleryDaily.clearSkinConfirm(); },
            applyMetaAction: (btn) => self._applyMetaAction(btn),
            dismissMetaNotice: () => { self._dismissMetaNotice(); },
            markProgressiveDirty: () => { self._markProgressiveDirty(); },
            refreshProgressive: () => { self._refreshProgressive(); },
            pumpMetaNotice: () => { self._pumpMetaNotice(); },
            applyApprenticeFlow: () => { self._applyApprenticeFlow(); },
            cancelPageFx: () => { self._cancelPageFx(); },
            shouldChargeStartStamina: (i) => self._shouldChargeStartStamina(i),
            tryApprenticeTeaBreak: (i) => { self._tryApprenticeTeaBreak(i); },
            emitOverlay: (open) => { self._emitOverlay(open); },
        };
        this._menuStart = new MenuStartCoordinator(menuStartHost);
        const inputViewHost: MenuInputViewCoordinatorHost = {
            play: self.play, get meta() { return self.meta; }, get services() { return self._services; },
            phase: self._phase, proj: self._proj, menu: self._menu, viewData: self._viewData,
            clock: () => self._clock(), get debugAllowed() { return self._debugAllowed; },
            get progressiveUnlock() { return self._progressiveUnlock; },
            get announcementsVisible() { return self.announcementsVisible; },
            get studio() { return self._studio; }, menuModal: self._menuModal,
            get unlockFlags() { return self._unlockFlags; }, get unlockDirty() { return self._unlockDirty; },
            get noticeActive() { return self._noticeActive; }, get galleryRightTab() { return self._galleryRightTab; },
            get apprenticeStudy() { return self._apprenticeStudy; }, get apprenticeSummaryBadge() { return self._apprenticeSummaryBadge; },
            get showL09Bubble() { return self._showL09Bubble; }, get signinTab() { return self._signinTab; },
            get galleryTab() { return self._galleryTab; }, get stampsPage() { return self._stampsPage; },
            get skinsTab() { return self._skinsTab; }, get skinsPage() { return self._skinsPage; },
            get powerupUpgradeEnabled() { return self._powerupUpgradeEnabled; },
            get dailyPrepCache() { return self._dailyPrepCache; }, get stampsCache() { return self._stampsCache; },
            get cachedVisibleAnnouncements() { return self._cachedVisibleAnnouncements; },
            get catCtrl() { return self._catCtrl; }, catProjArg: self._catProjArg,
            get catTimeSec() { return self._catTimeSec; },
            refreshDaily: (force) => { self._galleryDaily.refreshDaily(force); },
            refreshProgressive: () => { self._refreshProgressive(); },
            dismissMetaNotice: () => { self._dismissMetaNotice(); },
            beginMenuEnter: () => { self._beginMenuEnter(); },
            hitMetaGated: (x, y) => self._hitMetaGated(x, y),
            applyMetaAction: (btn) => self._applyMetaAction(btn),
        };
        this._menuInputView = new MenuInputViewCoordinator(inputViewHost);
        const progressiveHost: ProgressiveTransitionCoordinatorHost = {
            play: self.play, get meta() { return self.meta; }, get services() { return self._services; },
            phase: self._phase, clock: () => self._clock(),
            get progressiveUnlock() { return self._progressiveUnlock; },
            menuModal: self._menuModal, noticeQueue: self._noticeQueue,
            get noticeActive() { return self._noticeActive; }, set noticeActive(v) { self._noticeActive = v; },
            get studio() { return self._studio; },
            get studioBusy() { return self._studioBusy; }, set studioBusy(v) { self._studioBusy = v; },
            get levelsPurpose() { return self._levelsPurpose; }, set levelsPurpose(v) { self._levelsPurpose = v; },
            emitOverlay: (open) => { self._emitOverlay(open); },
        };
        this._progressiveTransition = new ProgressiveTransitionCoordinator(progressiveHost);
        const shellInitHost: ShellInitCoordinatorHost = {
            get services() { return self._services; }, set services(v) { self._services = v; },
            get disposed() { return self._disposed; }, set disposed(v) { self._disposed = v; },
            play: self.play, get meta() { return self.meta; }, set meta(v) { self.meta = v; },
            phase: self._phase, proj: self._proj, menu: self._menu, viewData: self._viewData,
            clock: () => self._clock(), get saveKey() { return self._saveKey; }, get metaKey() { return self._metaKey; },
            get progressiveUnlock() { return self._progressiveUnlock; },
            get hourglassSlotEnabled() { return self._hourglassSlotEnabled; },
            get powerupUpgradeEnabled() { return self._powerupUpgradeEnabled; },
            get debugAllowed() { return self._debugAllowed; }, get announcementsEnabled() { return self.announcementsEnabled; },
            get wallBaseLevels() { return self._wallBaseLevels; }, features: self._features,
            adOffs: self._adOffs, eventOffs: self._eventOffs,
            get cloudSync() { return self._cloudSync; }, set cloudSync(v) { self._cloudSync = v; },
            get serverClockOffsetMs() { return self._serverClockOffsetMs; }, set serverClockOffsetMs(v) { self._serverClockOffsetMs = v; },
            get remoteAnnouncements() { return self._remoteAnnouncements; }, set remoteAnnouncements(v) { self._remoteAnnouncements = v; },
            get remoteConfig() { return self._remoteConfig; }, set remoteConfig(v) { self._remoteConfig = v; },
            get cachedVisibleAnnouncements() { return self._cachedVisibleAnnouncements; }, set cachedVisibleAnnouncements(v) { self._cachedVisibleAnnouncements = v; },
            get maxComboTierReached() { return self._maxComboTierReached; }, set maxComboTierReached(v) { self._maxComboTierReached = v; },
            get catCtrl() { return self._catCtrl; }, set catCtrl(v) { self._catCtrl = v; },
            get perfProbe() { return self._perfProbe; }, set perfProbe(v) { self._perfProbe = v; },
            get ux04() { return self._ux04; }, set ux04(v) { self._ux04 = v; },
            get lv04() { return self._lv04; }, set lv04(v) { self._lv04 = v; },
            get resetSave() { return self._resetSave; }, set resetSave(v) { self._resetSave = v; },
            get pacer() { return self._pacer; }, get materialTrialPending() { return self._materialTrialPending; },
            get debugInfiniteStamina() { return self._debugInfiniteStamina; },
            ux04MoveCount: () => self._ux04MoveCount(),
            showShellToast: (t, ms, tone) => { self._showShellToast(t, ms, tone); },
            finishMaterialTrialRewarded: () => { self._finishMaterialTrialRewarded(); },
            finishMaterialTrialDismissed: () => { self._finishMaterialTrialDismissed(); },
            finishMaterialTrialError: () => { self._finishMaterialTrialError(); },
            refillPending: () => self._menuStart.refillPending, setRefillPending: (v) => { self._menuStart.refillPending = v; },
            prepSwapActive: () => self._prepSwapPendingSlot !== -1,
            finishPrepSwapRewarded: () => { self._galleryDaily.finishPrepSwapRewarded(); },
            finishPrepSwapDismissed: () => { self._galleryDaily.finishPrepSwapDismissed(); },
            finishPrepSwapError: () => { self._galleryDaily.finishPrepSwapError(); },
            evaluateAndUnlockStamps: () => { self._evaluateAndUnlockStamps(); },
            emitOverlay: (open) => { self._emitOverlay(open); },
            markProgressiveDirty: () => { self._markProgressiveDirty(); },
            refreshProgressive: () => { self._refreshProgressive(); },
            applyApprenticeFlow: () => { self._applyApprenticeFlow(); },
            pumpMetaNotice: () => { self._pumpMetaNotice(); },
            onProgressiveClear: () => { self._onProgressiveClear(); },
            shouldChargeStartStamina: (i) => self._shouldChargeStartStamina(i),
            tryApprenticeTeaBreak: (i) => { self._tryApprenticeTeaBreak(i); },
            setFailedInArc0Opening: (v) => { self._progressiveTransition.failedInArc0Opening = v; },
            bumpUsedPowerupCount: () => { self._progressiveTransition.usedPowerupCount += 1; },
        };
        this._shellInit = new ShellInitCoordinator(shellInitHost);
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
        this._shellInit.init(services);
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
        this._menuStart.tickToast(dt); // 壳层 Toast 时钟推进（⛔ 不用墙钟 ⇒ 金样本可复现）。
        if (this._phase.screen === 'replay') {
            // EP15-S4：回放腿 —— 只推进影子时钟与传输带输入；play 冻结。
            this._replayCoord.tick(dt);
            return;
        }
        if (this._phase.screen === 'play') {
            this._menuInputView.clearMenuPress(); // 进玩法后不得残留菜单按压（否则回菜单时会补发一次 phantom tap）
            this.play.update(dt);
            this._replay.tick(this.play); // EP15-S3：录制起止 / 续时事件（无在录 = 早退）
            this._tickBotAssist(dt);
            return;
        }
        this.play.updateRank(dt); // 好友榜面板：菜单腿推进开合动画（play.update 在菜单不跑）
        this._progressiveTransition.stepPageFx(dt);
        this._menuInputView.readMenuInput();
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
        if (this._phase.screen === 'replay') this._replayCoord.pauseForHide(); // 后台暂停回放
        void this._cloudSync?.flushNow();
    }    onResume(): void {
        if (this._phase.screen === 'play') this.play.onResume();
    }

    private get _debugAllowed(): boolean {
        return this._services?.env?.debugAllowed ?? true;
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
        this._replayCoord.dispose();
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
        return this._replayCoord.buildBotDemo(levelIndex);
    }

    // ───────────────────────────────────────────────────────────── EP15-S4 回放页

    /** 进入回放页（`source='own-last'` 由结算面板钮触发；`'bot-demo'` 由菜单演示入口触发，可选指定关）。 */
    enterReplay(source: 'own-last' | 'bot-demo', levelIndex?: number): boolean {
        return this._replayCoord.enter(source, levelIndex);
    }

    /** EP15-S4：回放页只读视图模型（每帧由 `render` 腿原地写；测试/调试同源）。 */
    get replayViewModel(): Readonly<ReplayViewModel> {
        return this._replayCoord.viewModel;
    }

    /** 回放页点击（设计坐标）：传输带 / 结束条 / 暂停面板；其余位置零响应（结束条与面板期全域吞）。 */
    tapReplay(x: number, y: number): boolean {
        return this._replayCoord.tap(x, y);
    }

    /**
     * `[WXG-T-1383]` 白盒兼容探针（等价原私有字段 `_replayPlayer`）：既有测试直取该字段调
     * `.pause()/.tick()`（见 `replay-page.test.ts` / `bot-driver.test.ts`）；字段本体已迁
     * `beads-shell/replay-coordinator.ts`，这里只保留只读转发，⛔ 不回写（同 C2 `meta-state.ts`
     * 的 `_anchor` 探针先例）。
     */
    get _replayPlayer(): ReplayPlayer | null {
        return this._replayCoord.player;
    }
    // #endregion

    // ───────────────────────────────────────────────────────────── routing

    // #region menu-start-stamina 菜单开局与体力门（委派 beads-shell/menu-start-coordinator.ts；
    // 下列均为 1 行委派 / 字段透传口，语义与注释见协调器正本）
    showMenu(): void { this._menuStart.showMenu(); }
    startGame(): boolean { return this._menuStart.startGame(); }
    /** 进玩法统一下入口（白盒测试直调探针）。 */
    private _startLevel(index: number): boolean { return this._menuStart.startLevel(index); }
    tapMeta(x: number, y: number): boolean { return this._menuStart.tapMeta(x, y); }
    setSettingsScroll(y: number): void { this._menuStart.setSettingsScroll(y); }
    private _requestStaminaRefill(): void { this._menuStart.requestStaminaRefill(); }
    private _materialTrialAdUsable(services: GameServices): boolean { return this._menuStart.materialTrialAdUsable(services); }
    private _finishMaterialTrialRewarded(): void { this._menuStart.finishMaterialTrialRewarded(); }
    private _finishMaterialTrialDismissed(): void { this._menuStart.finishMaterialTrialDismissed(); }
    private _finishMaterialTrialError(): void { this._menuStart.finishMaterialTrialError(); }
    private _showShellToast(text: string, ttlMs: number, tone: ToastTone): void { this._menuStart.showShellToast(text, ttlMs, tone); }
    private _readToastState(): UiToastState { return this._menuStart.readToastState(); }
    private _buyPowerup(type: PowerupType): boolean { return this._menuStart.buyPowerup(type); }
    private _maybeTriggerNaturalBreakInterstitial(trigger: string): void { this._menuStart.maybeTriggerNaturalBreakInterstitial(trigger); }
    private get _pacer(): InterstitialPacer { return this._menuStart.pacer; }
    private _hitMetaGated(x: number, y: number): MetaButton | null { return this._menuStart.hitMetaGated(x, y); }
    private _hiddenByProgressive(id: MetaAction): boolean { return this._menuStart.hiddenByProgressive(id); }
    private get _settingsScroll(): number { return this._menuInputView.settingsScroll; }
    private set _settingsScroll(v: number) { this._menuInputView.settingsScroll = v; }
    private get _settingsPressInView(): boolean { return this._menuInputView.settingsPressInView; }
    private set _settingsPressInView(v: boolean) { this._menuInputView.settingsPressInView = v; }
    private get _settingsDragging(): boolean { return this._menuInputView.settingsDragging; }
    private set _settingsDragging(v: boolean) { this._menuInputView.settingsDragging = v; }
    private get _levelsPurpose(): 'play' | 'demo' { return this._menuInputView.levelsPurpose; }
    private set _levelsPurpose(v: 'play' | 'demo') { this._menuInputView.levelsPurpose = v; }
    private get _debugUnlockAll(): boolean { return this._menuInputView.debugUnlockAll; }
    private get _debugInfiniteStamina(): boolean { return this._menuInputView.debugInfiniteStamina; }
    private _openLevelsFromMenu(purpose?: 'play' | 'demo'): boolean { return this._menuInputView.openLevelsFromMenu(purpose); }
    private _wallSlotsFor(): readonly number[] { return this._menuInputView.wallSlotsFor(); }
    private _emitOverlay(open: boolean): void { this._menuInputView.emitOverlay(open); }
    // #endregion

    // #region meta-action-dispatch 元动作分派与展厅每日协调器
    /** @returns false = 该点未消费任何状态变更（留菜单、不扣心、不发事件）。 */
    private _applyMetaAction(btn: MetaButton): boolean {
        if (btn.id === 'pick-level') return this._metaActions.pickLevelSlot(btn.slot);
        return this._metaActions.applyMetaAction(btn);
    }

    /** `[WXG-T-1335 · P3-C4]` 备料单投影刷新（白盒测试直调探针；实现见协调器）。 */
    private _refreshDailyPrep(): void {
        this._galleryDaily.refreshDailyPrep();
    }

    /** `[WXG-T-1335 · P3-C4]` 印章评估闭环（白盒测试直调探针；实现见协调器）。 */
    private _evaluateAndUnlockStamps(): void {
        this._galleryDaily.evaluateAndUnlockStamps();
    }
    // #endregion

    // #region progressive-assembly 渐进装配与过渡（委派 beads-shell/progressive-transition-coordinator.ts；
    // 下列均为 1 行委派 / 字段透传口，语义与注释见协调器正本）
    private _markProgressiveDirty(): void { this._progressiveTransition.markProgressiveDirty(); }
    private _threeStarCount(): number { return this._progressiveTransition.threeStarCount(); }
    private _refreshProgressive(): void { this._progressiveTransition.refreshProgressive(); }
    private _pumpMetaNotice(): void { this._progressiveTransition.pumpMetaNotice(); }
    private _dismissMetaNotice(): void { this._progressiveTransition.dismissMetaNotice(); }
    private _applyApprenticeFlow(): void { this._progressiveTransition.applyApprenticeFlow(); }
    private _shouldChargeStartStamina(levelIndex: number): boolean { return this._progressiveTransition.shouldChargeStartStamina(levelIndex); }
    private _tryApprenticeTeaBreak(levelIndex: number): void { this._progressiveTransition.tryApprenticeTeaBreak(levelIndex); }
    /** `[WXG-T-1360 · spec §2.6-6]` 结算渐进投影（白盒测试直调探针；实现见协调器）。 */
    private _onProgressiveClear(): void { this._progressiveTransition.onProgressiveClear(); }
    private _beginMenuEnter(): void { this._progressiveTransition.beginMenuEnter(); }
    private _beginLevelsExit(): void { this._progressiveTransition.beginLevelsExit(); }
    private _cancelPageFx(): void { this._progressiveTransition.cancelPageFx(); }
    private _menuScrimProgress(): number { return this._progressiveTransition.menuScrimProgress(); }
    private _phaseScrimProgress(name: PhaseModal): number { return this._progressiveTransition.phaseScrimProgress(name); }
    private _importFromStudio(): void { this._progressiveTransition.importFromStudio(); }
    // 以下只读/读写口透传协调器字段（壳层 host 接线与白盒测试零改动）。
    private get _unlockFlags(): ProgressiveUnlockState | undefined { return this._progressiveTransition.unlockFlags; }
    private get _unlockDirty(): boolean { return this._progressiveTransition.unlockDirty; }
    private get _apprenticeRank(): ApprenticeRank { return this._progressiveTransition.apprenticeRank; }
    private get _galleryRightTab(): GalleryRightTab { return this._progressiveTransition.galleryRightTab; }
    private get _stampsUnlocked(): boolean { return this._progressiveTransition.stampsUnlocked; }
    private get _apprenticeStudy(): ApprenticeStudyView | null { return this._progressiveTransition.apprenticeStudy; }
    private get _apprenticeSummaryBadge(): string { return this._progressiveTransition.apprenticeSummaryBadge; }
    private set _apprenticeSummaryBadge(v: string) { this._progressiveTransition.apprenticeSummaryBadge = v; }
    private get _showL09Bubble(): boolean { return this._progressiveTransition.showL09Bubble; }
    private set _showL09Bubble(v: boolean) { this._progressiveTransition.showL09Bubble = v; }
    private get _materialTrialPending(): boolean { return this._menuStart.materialTrialPending; }
    private set _materialTrialPending(v: boolean) { this._menuStart.materialTrialPending = v; }
    private get _materialTrialStyleId(): string | null { return this._menuStart.materialTrialStyleId; }
    private set _materialTrialStyleId(v: string | null) { this._menuStart.materialTrialStyleId = v; }
    // #endregion

    // #region coordinator-forwarders 白盒探针转发
    /** `[WXG-T-1360 · spec §2.6-8]` 寄明信片（白盒测试直调探针；实现见协调器）。 */
    private _shareClearPostcard(): void {
        this._galleryDaily.shareClearPostcard();
    }

    /** `[WXG-T-1187]` 海报数据切片（白盒测试直调探针；实现见协调器）。 */
    _posterModel(level: BeadsLevelRaw, index: number, chapterTitle: string, beadStyle: string): PosterCardModel {
        return this._galleryDaily.posterModel(level, index, chapterTitle, beadStyle);
    }
    // #endregion

    // #region menu-input-view 输入与视图（委派 beads-shell/menu-input-view-coordinator.ts）
    /** 菜单视图数据组装（白盒测试直调探针；实现见协调器）。 */
    private _metaViewData(): MetaViewData { return this._menuInputView.metaViewData(); }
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
