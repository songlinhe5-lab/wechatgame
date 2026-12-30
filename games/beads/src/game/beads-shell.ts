/**
 * BeadsShell — 宿主驱动的框架 `Game`（WXG-T-164 批0 拍板①「B 壳双对象」）：
 *   `play` = {@link BeadsGame}（局内模拟，契约冻结，壳只接 `onMenuRequest` + 转发帧）；
 *   `meta` = {@link MetaState}（局外经济，init 时由注入 storage + clock 创建）。
 * 路由（WXG-T-180 反转：**首屏停主菜单** `initialScreen='menu'`；菜单=作品墙，三条硬口径
 *   主钮=当前关 / 墙格=指定关 / 无第三入口；回主菜单=弃本局棋盘，WXG-T-165）。
 * 陈列序（2026-10-10 裁定 #2：墙槽=关卡索引=配置文件顺序，退役 DI 重排；`rebuildWallSlots`
 *   恒等映射一次性缓存 ⇒ 热路径零 sort / 零分配，`control-manifest §2`）。
 * clock 注入：`GameServices.platform` 只有 `PlatformInfo`（无 wallClock），framework 不动。
 * 扣心（systems-index §3.14）三处：{@link init} 开局 / {@link startGame} / play 的
 *   `canStartRun` 闸门；0 心拒绝 → 广告位（§3.11）→ `grantAdHearts` 后重放；冲刺不设门。
 * 模块地图（WXG-T-1400 · Wave F0；`beads-shell/` 七个协作器，Wave C4 自本壳剥离，宿主一律经
 *   `*CoordinatorHost` 接口单向注入，各模块⛔反引宿主、⛔同级互引，保 `cycles = 0`）：
 *   - replay-coordinator.ts                 回放页域（`tick(dt)` 五步顺序对齐原 `update()` 回放段）。
 *   - meta-action-coordinator.ts            元动作分发域。
 *   - gallery-daily-coordinator.ts          展厅 / 每日挑战 / 备料单 / 印章 / 分享与海报页域。
 *   - menu-input-view-coordinator.ts        菜单输入与视图数据域（原 `#region menu-input-view`）。
 *   - menu-start-coordinator.ts             菜单开局与体力门域（原 `#region menu-start-stamina`）。
 *   - progressive-transition-coordinator.ts 渐进装配 / 回厅通知 / 菜单过渡与导入域。
 *   - view-data.ts                      壳层 `_viewData` 工厂（`[WXG-T-1409]` 剥离）。
 *   - play-wiring.ts                    对局侧构造装配（resolver + `BeadsGame` 选项 + 投影/UiRoot 配置）。
 *   - coordinator-wiring.ts             回放 / 展厅每日 / 元动作协调器 host 字面量装配。
 *   - coordinator-wiring-init.ts        菜单开局 / 输入视图 / 渐进 / 初始化协调器 host 字面量装配（超限细分）。
 */

import type { Game, GameServices, RenderModelBuilder } from '@wxgame/framework';
import { FeatureRegistry, ModalLifecycle } from '@wxgame/framework';
import { type BeadsFeatureContext } from '../features/index.js';
import { ShellPerfProbe, motionLine, type StressSummary } from '../diagnostics/shell-perf-probe.js';
import { AUDIO_CLIP_BGM } from '../config/tuning/audio.js';
// `[WXG-T-1335 P3-C4]` 咪豆双套缺省档（壳层投影/海报出镜兜底）。
import { SHOP_CAT_DEFAULT_STYLE_SET, type ShopCatStyleSet } from '../config/tuning/menu-shop-cat.js';
import type { MenuAnchors } from '../config/tuning/menu-wall.js';
import type { AllPowerupType, PowerupType } from '../config/tuning/gameplay-powerups.js';
import {
  type InterstitialPacer,
} from './beads-game/effects-dispatch.js';
// `[WXG-T-1190 · TODO-MT-04]` 每日选图纯内核（壳层按日期键缓存投影，热路径零每帧重算）。
import {
    MenuProjection,
} from './beads-game/menu-projection.js';
import { BeadsGame, type BeadsGameOptions } from './beads-game.js';
import { LEVELS } from '../config/levels.js';
import type { BeadsLevelRaw } from '../config/data-contract.js';
// 2026-10-10 #2：墙序改配置文件顺序（恒等），本文件不再按 DI 排序。
// `[WXG-T-1135]` 详情「双标签」只取 label：difficultyOf 不参与排序 / 分带。
import { MetaState, ShopCatController, type ShopCatScenePhase } from './meta-state.js';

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
    GalleryModalTab,
    MetaAction,
    MetaButton,
    MetaNoticeBubbleView,
    MetaOverlay,
    MetaViewData,
    SigninModalTab,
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
    buildMetaView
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
import type { ReplayViewModel } from '../replay/view-model.js';
import { ReplayCoordinator } from './beads-shell/replay-coordinator.js';
import { MetaActionCoordinator } from './beads-shell/meta-action-coordinator.js';
import { MenuStartCoordinator } from './beads-shell/menu-start-coordinator.js';
import { MenuInputViewCoordinator } from './beads-shell/menu-input-view-coordinator.js';
import { ProgressiveTransitionCoordinator } from './beads-shell/progressive-transition-coordinator.js';
import { ShellInitCoordinator } from './beads-shell/shell-init-coordinator.js';
import { GalleryDailyCoordinator } from './beads-shell/gallery-daily-coordinator.js';
import { createBeadsShellViewData } from './beads-shell/view-data.js'; // `[WXG-T-1409]` Wave F5b 构造装配与视图数据切片（spec §3.1）。
import { applyPowerupFreeUsed, buildPlayGameOptions, buildProjectionConfig, buildUiRootConfig, type PlayWiringTarget } from './beads-shell/play-wiring.js';
import { buildGalleryDailyHost, buildMetaActionsHost, buildReplayHost, type CoordinatorWiringTarget } from './beads-shell/coordinator-wiring.js';
import { buildInputViewHost, buildMenuStartHost, buildProgressiveHost, buildShellInitHost, type CoordinatorInitWiringTarget } from './beads-shell/coordinator-wiring-init.js';

/** `[WXG-T-1409]` 三装配器窄接口交集 ⇒ 构造内单点擦除（spec §3.3.2）。 */
type BeadsShellWiring = PlayWiringTarget & CoordinatorWiringTarget & CoordinatorInitWiringTarget;
// #region module-constants-types 模块常量与类型
/** `[WXG-T-440 / ADR-0033 边界②]` 面板路由名 → 相位；`game-over` 双面孔由 PanelRouter 按 mode 分岔。
 *  `[WXG-T-1222]` 包 3：`'rank'` 不走相位分派（命中腿 = `BeadsGame.tapRankPanel`）。 */
const PANEL_PHASE: Readonly<Record<Exclude<PlayPanelName, 'rank'>, BeadsPhase>> = {
    pause: 'paused',
    clear: 'level-clear',
    fail: 'game-over',
    'sprint-settle': 'game-over',
    finish: 'finish',
};

/** `[WXG-T-1109]` 诊断输出格式化已下沉 `diagnostics/shell-perf-probe.ts`，此处再导出保单测兼容。 */
export { motionLine };

/** `[WXG-T-1163]` 真机压测抄录柄（`__ux04`，仅 debugAllowed）：无日志通道时 Console 直接 start/stop 抄读数。 */
export interface Ux04Handle {
    start(tag?: string): void;
    stop(): StressSummary | null;
    report(): StressSummary | null;
    line(): string;
}

/** `[WXG-T-1180]` LV-04 校准样本抄录柄（`__lv04`，仅 debugAllowed）：`rows()` 出 JSONL 回填 timing-samples。 */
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

/** `[WXG-T-1265]` 宿主文本输入入参（spec §3.3）：壳 ⛔ 直用 `wx`/`window`（L2/L3），键盘由宿主回调承载。 */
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
    /** `[WXG-T-1265]` 宿主文本输入注入（wx.showKeyboard / window.prompt）；缺省 ⇒ 昵称行点击无操作。 */
    readonly promptTextInput?: TextInputPrompt;
    /** `[WXG-T-1265]` `msgSecCheck` 超时竞速毫秒（默认 3000，仅正有限数生效；fail-open 见 `submitNickname`）。 */
    readonly secCheckTimeoutMs?: number;
    /** `[WXG-T-1360 · Q2=A]` 渐进 UI 总开关：**默认 `false`**（legacyFullUnlock：12 钮全开等旧口径）；仅 Bootstrap / harness / 专项测试传 `true`。 */
    readonly progressiveUnlock?: boolean;
    /** `[WXG-T-1361 · B3=A]` 4 槽道具栏开关：**默认 `false`**（保 3 槽金样零漂移）；仅 Bootstrap / harness / 专项测试传 `true`。 */
    readonly hourglassSlotEnabled?: boolean;
    /** `[WXG-T-1362]` 道具升级/毕业光韵开关（默认 false）。 */
    readonly powerupUpgradeEnabled?: boolean; readonly restartApp?: () => void; readonly isGpuPowerupVfxActive?: () => boolean;
}
// #endregion

// #region class-fields BeadsShell 字段声明
export class BeadsShell implements Game {
    readonly id = 'beads';
    /** The frozen in-run game — public so the harness/tests reach its command API. */
    readonly play: BeadsGame;
    /** UI 令牌（EP12-S8 起 getter 直读 `play.palette` ⇒ 换肤后两屏同帧一致，单源防漂移）。 */
    get palette(): BeadsPalette {
        return this.play.palette;
    }
    /** Created at {@link init} (needs services.storage). Undefined before then. */
    meta?: MetaState;

    private _services?: GameServices;
    /** EP15-S3 录制器（ADR-0038 DEC-3）：壳层持生命周期；种子 = 开局 `rng.state` 快照（DEC-6）。 */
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
    /** `[WXG-T-1265]` 公告裁剪缓存：仅 init / `onAnnouncementsUpdated` 刷新；每帧只赋引用（热路径零分配）。 */
    private _cachedVisibleAnnouncements: readonly AnnouncementEntry[] = [];
    /** `[WXG-T-1265]` 宿主文本输入回调（缺省 ⇒ 昵称行点击无操作）。 */
    private readonly _promptTextInput?: TextInputPrompt;
    /** `[WXG-T-1265]` `msgSecCheck` 超时竞速毫秒（默认 3000，仅正有限数生效）。 */
    private readonly _secCheckTimeoutMs: number;
    /** `[WXG-T-1265]` 昵称提交防重入门标（在途时再次调用 ⇒ `busy`，不重入云调用）。 */
    private _nicknameBusy = false;
    /** `[T-Fix-03]` 昵称编辑腿防重入（prompt 在途时再点 ⇒ 不拉第二把键盘）。 */
    private _nicknamePrompting = false;
    /** `[WXG-T-1220]` 菜单弹窗共享 Q 弹开合时钟（打开 200ms 弹入 / `levels` 关闭 150ms 弹出，其余同帧出栈）。
     *  ⛔ 不用墙钟 ⇒ 固定步进可测、金样本恒等。 */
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
    /** 陈列序基准表：与 play 构造式 `options.levels ?? LEVELS` 同表达式（只取一次）；⛔ 不向 play 私有 `_levels` 要表。 */
    private readonly _wallBaseLevels: readonly BeadsLevelRaw[];
    /** `[WXG-T-1193 · TODO-11]` 菜单投影服务（墙表/门票/走马灯缓存下沉 `menu-projection.ts`），壳内只消费其返回值。 */
    private readonly _proj: MenuProjection;
    /** Scratch pointer for screen→design (never retained), same as BeadsGame. */
    private readonly _pointer = { x: 0, y: 0 };
    /** Reused view-data object — buildRenderModel must not allocate (热路径零分配). */
    private readonly _viewData = createBeadsShellViewData();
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
    private _powerupSwapPendingSlot: 0 | 1 | 2 | null = null;
    private _powerupSwapPendingType: AllPowerupType | null = null;
    /** `[WXG-T-1335 · P3-C4]` 咪豆控制器：init 建 meta 后实例化；⛔ 对局期不 tick（场景相位门）。 */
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
    /** `[WXG-T-1108]` 上一渲染帧壁钟 ms（0=首帧不采样）；只在 `buildRenderModel` 推进（每 tick 恰一次）。 */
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
        // `[WXG-T-1409]` 单点类型擦除（全文唯一一处，spec §3.3.2）；字段赋值与路由绑定留宿主。
        const w = this as unknown as BeadsShellWiring;
        this.play = new BeadsGame(buildPlayGameOptions(w, options));
        this._proj = new MenuProjection(buildProjectionConfig(w));
        applyPowerupFreeUsed(w);
        this._uiRoot = new UiRoot(buildUiRootConfig(w));
        this._phase = this._bindPlayRoutes(options);
        // `[WXG-T-1383/1387/1391]` Wave C4 七协调器 host 字面量迁出 `beads-shell/coordinator-wiring*.ts`（构造期一次装配）。
        this._replayCoord = new ReplayCoordinator(buildReplayHost(w));
        this._galleryDaily = new GalleryDailyCoordinator(buildGalleryDailyHost(w));
        this._metaActions = new MetaActionCoordinator(buildMetaActionsHost(w));
        this._menuStart = new MenuStartCoordinator(buildMenuStartHost(w));
        this._menuInputView = new MenuInputViewCoordinator(buildInputViewHost(w));
        this._progressiveTransition = new ProgressiveTransitionCoordinator(buildProgressiveHost(w));
        this._shellInit = new ShellInitCoordinator(buildShellInitHost(w, options.restartApp));
    }

    /** UI-50：路由栈与基础页 `draw` 闭包绑到两个视图入口（WXG-T-420 T9，层序逐字不变）。`[WXG-T-1409]` spec §3.2：
     *  静态门字符串（binder 构造 + 菜单/对局两视图入口）留本文件 ⇒ 本方法 ⛔ 迁出。 */
    private _bindPlayRoutes(options: BeadsShellOptions): PhaseRouteBinder {
        const binder = new PhaseRouteBinder(this._uiRoot.nav, {
            menu: (b) => buildMetaView(b, this._metaViewData(), this.play.palette),
            play: (b) => renderPlayPage(this.play, b, options.isGpuPowerupVfxActive?.() === true),
            replay: (b) => this._replayCoord.render(b),
            modal: (b) => buildMetaModal(b, this._metaViewData(), this.play.palette),
            panel: (b, name) => renderPlayPanel(this.play, b, name, options.isGpuPowerupVfxActive?.() === true),
            panelTap: (name, x, y) => name === 'rank'
                ? this.play.tapRankPanel(x, y)
                : this.play.routePanelTap(PANEL_PHASE[name], x, y),
            // `[WXG-T-1220]` 菜单遮罩随 Q 弹动效渐变（深蓝灰 `DIALOG_SCRIM` × scrimAlphaMul）。
            modalScrimProgress: () => this._menuScrimProgress(),
            // `[WXG-T-1222]` 包 3：对局 6 条 modal 路由的深蓝灰遮罩随各面板 Q 弹渐变。
            phaseScrimProgress: (name) => this._phaseScrimProgress(name),
        }, options.initialScreen ?? 'menu');
        // [WXG-T-1201 · v2.20] 首屏落主菜单 ⇒ 切曲1 菜单主题曲（BOOT 默认曲2 垫底仍适用 'play' 直进档）。
        if (binder.screen === 'menu') this.play.switchBgmClip(AUDIO_CLIP_BGM);
        // `[WXG-T-440]` 命中链改走路由栈：先对账（相位已稳定）再问栈顶 presenter。
        // ⛔ 不注入则 `BeadsGame` 自有 `PanelRouter` 兜底 ⇒ Node 侧直调用例零改动。
        this.play.setPanelPresenter((phase, x, y) => {
            // [WXG-T-1164] 演出期木牌未开 ⇒ 不压 `clear` 容器（`clear:scrim` 不得提前压暗盘面）。
            // `[WXG-T-1222]` 包 3：好友榜开 ⇒ 压顶 `'rank'` 独立路由（关榜弹回原相位面板）。
            binder.syncPhase(phase, this.play.mode, this.play.clearPanel.visible,
                this.play.rankPanel.visible);
            return this._uiRoot.hitTest(x, y);
        });
        return binder;
    }

    /** `[WXG-T-1409]` 设置动作唯一转发腿（spec §3.2 静态门）。 */
    private _forwardSettingsAction(action: MetaAction): void {
        const wasDebugPlaytest = action === 'toggle-debug-playtest' && this.play.debugPlaytest;
        this.play.applySettingsAction(action as PausePanelAction);
        if (action === 'toggle-debug-playtest') {
            if (!wasDebugPlaytest && this.play.debugPlaytest && this._debugAllowed) {
                this.meta?.addCoins(10000);
                this._showShellToast('试玩全开已开启 · +10000 豆', 2000, 'success');
            }
            this._proj.refreshArcGate(this._menu.offset);
            this._refreshProgressive();
        }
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

    /** `[WXG-T-1202]` 生效公告：远端非空优先，否则回退本地 `ANNOUNCEMENTS`；⛔ 面板渲染归独立批。 */
    get announcements(): readonly AnnouncementEntry[] {
        return resolveEffectiveAnnouncements(this._remoteAnnouncements);
    }

    /** `[WXG-T-1265]` 远端公告开关：仅 `features.announcements === false` 为关，缺省/脏值均开（fail-open）。 */
    get announcementsEnabled(): boolean {
        return isRemoteAnnouncementsEnabled(this._remoteConfig);
    }

    /** `[WXG-T-1265]` 公告入口闸门：开关开且公告非空；绘制/命中双腿同读本值 ⇒ 隐藏态零绘制零事件。 */
    get announcementsVisible(): boolean {
        return this.announcementsEnabled && this.announcements.length > 0;
    }

    /** `[WXG-T-1202]` 最近一次拉取的远端开关/配置（未拉到 = `{}`）。 */
    get remoteConfig(): Readonly<Record<string, unknown>> {
        return this._remoteConfig;
    }

    /** `[WXG-T-1265]` 昵称提交状态机（spec §3.3，W1 fail-open）：busy → empty（不调云）→ 云不可用/超时/异常
     *  ⇒ fail-open 落库 + `sec_check_fallback`；pass 落库；reject 不落库 + `'notice-alert'`。
     *  ⚠ `finally` 必 clearTimeout；`await` 后查 `_disposed`。 */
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

    /** `[WXG-T-1265]` 昵称编辑腿：未注入 prompt ⇒ 无操作；`null` ⇒ 取消；字符串 ⇒ `submitNickname`。
     *  `[T-Fix-03]` 门标防双击双键盘；reject 视同取消，`finally` 必撤门标。 */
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
        // `[WXG-T-1409]` 接线自证：下列成员仅由装配切片读写（tsc 不可见），init 末求值；⛔ 删成员同步删引用。
        void [this._saveKey,this._metaKey,this._progressiveUnlock,this._hourglassSlotEnabled,this._powerupUpgradeEnabled,this._noticeActive,this._cachedVisibleAnnouncements,this._menuModal,this._studio,this._createOffscreenCanvas,this._onPosterExported,this._studioBusy,this._wallBaseLevels,this._pointer,this._galleryArc,this._zenReturnToGallery,this._skinsTab,this._skinsPage,this._powerupSwapPendingSlot,this._powerupSwapPendingType,this._catProjArg,this._signinTab,this._dailyPrepCache,this._galleryTab,this._stampsPage,this._stampsCache,this._prepSwapPendingSlot,this._maxComboTierReached,this._uiDebug,this._forwardSettingsAction,this._promptNickname,this._debugAllowed,this._startLevel,this._requestStaminaRefill,this._materialTrialAdUsable,this._finishMaterialTrialRewarded,this._finishMaterialTrialDismissed,this._finishMaterialTrialError,this._showShellToast,this._readToastState
             ,this._buyPowerup,this._maybeTriggerNaturalBreakInterstitial,this._pacer,this._hitMetaGated,this._hiddenByProgressive,this._settingsScroll,this._settingsPressInView,this._settingsDragging,this._levelsPurpose,this._debugUnlockAll,this._debugInfiniteStamina,this._openLevelsFromMenu,this._wallSlotsFor,this._applyMetaAction,this._refreshDailyPrep,this._evaluateAndUnlockStamps,this._markProgressiveDirty,this._threeStarCount,this._refreshProgressive,this._pumpMetaNotice,this._dismissMetaNotice,this._applyApprenticeFlow,this._shouldChargeStartStamina,this._tryApprenticeTeaBreak,this._onProgressiveClear,this._beginLevelsExit,this._cancelPageFx,this._importFromStudio,this._unlockFlags,this._unlockDirty,this._apprenticeRank,this._galleryRightTab,this._stampsUnlocked,this._apprenticeStudy,this._apprenticeSummaryBadge
             ,this._showL09Bubble,this._materialTrialPending,this._materialTrialStyleId,this._shareClearPostcard];
    }

    /** `[WXG-T-1163]` 读原生触控计数器（框架 `InputManager.moveEventCount`，旧契约对象无此字段时回 0）。 */
    private _ux04MoveCount(): number {
        const input = this._services?.input as { readonly moveEventCount?: number } | undefined;
        return input?.moveEventCount ?? 0;
    }

    update(dt: number): void { if (this._shellInit.resetPending) return;
        // `[WXG-T-1109]` 每个固定步加一，`buildRenderModel` 读走并清零 ⇒ 本渲染帧步数。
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

    /** EP15-S2 托管：PLAYING 且 assist='bot' 按 450ms 节拍出手；卡死/触顶自动暂停关托管。 */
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

    /** `[WXG-T-1383]` 白盒兼容探针：本体已迁 replay-coordinator，此处只读转发 ⛔ 不回写（既有测试直调 `.pause()/.tick()`）。 */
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
/** 宿主工厂：`clock` 缺省 `Date.now`；WXG-T-420 T9 后玩法渲染腿在壳，`createBeadsGame` 单独不再出图。 */
export function createBeadsShell(options: Omit<BeadsShellOptions, 'clock'> & { clock?: () => number } = {}): BeadsShell {
    return new BeadsShell({ ...options, clock: options.clock ?? ((): number => Date.now()) });
}
// #endregion
