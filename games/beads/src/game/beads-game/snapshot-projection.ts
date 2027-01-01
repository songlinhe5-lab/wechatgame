/**
 * 快照投影（协作模块，WXG-T-420 T6/T8）：把权威状态**原地**拷进 `BeadsSnapshot`（视图只读消费面，L5）。
 * 契约字段见 `state.ts` / `game/snapshot-shards.ts`；只写值、不增删键，复用同一 `s` 与稳定缓冲 ⇒ 热路径零新增分配。
 * 模块函数 + 一次性 getter 宿主（`SnapshotSource`）而非协作类：零实例状态，沿用 `_fx` / `_board` 惯例。
 * 迁移纪律：函数体自 `_syncSnapshot` 逐行搬移（`this._X` → `src.X`），由 `snapshot-projection.test.ts` 守。
 */
import type { BeadsPhase, BeadsSnapshot, GameMode } from '../state.js';
import type { ModalLifecycle } from '@wxgame/framework';
import type {
    SnapshotDebug,
    SnapshotFx,
    SnapshotMenu,
    SnapshotPanel,
    SnapshotPlay,
} from '../snapshot-shards.js';
import { bannerFor } from '../state.js';
import { levelIdOf, type BeadsLevelRaw } from '../../config/levels.js';
import { ARCS } from '../../config/arcs.js';
import { arcIndexOfLevel } from './menu-projection.js';
import type { GridLayout } from '../../config/tuning/board-camera.js';
import { powerupBuyPrice, type AllPowerupType, type PowerupLoadout } from '../../config/tuning/gameplay-powerups.js';
import { REVIVE_MAX_PER_LEVEL, TIMER_URGENT_T } from '../../config/tuning/gameplay-timer.js';
import { URGENT_SPRINT_S } from '../../config/tuning/motion-flight.js';
import { IDLE_HINT_MAX_COLORS, type HintStyleTier } from '../../config/tuning/motion-hint.js';
import { ZOOM_LOD_LAYERS } from '../../config/tuning/motion-wave.js';

import { sliderTFromZoom } from '../../systems/board-camera.js';
import { resolveOnboardingGuide, type OnboardingGuideResult } from '../../systems/onboarding.js';
import { isPickInBand, type IdleHintPick } from '../../systems/idle-hint.js';
import type { BeadGrid } from '../../entities/grid.js';
import type { Tray } from '../../entities/tray.js';
import type { PowerupSystem } from '../../systems/powerups.js';
import type { PowerupLevels } from '../../systems/powerup-upgrade.js';
import type { GameTimer } from '../../systems/timer.js';
import type { SprintTracker } from '../../systems/sprint.js';
import type { PausePanel } from '../../systems/pause-panel.js';
import type { ClearPanel } from '../../systems/clear-panel.js';
import type { FinishPanel } from '../../systems/finish-panel.js';
import type { SprintSettlePanel } from '../../systems/sprint-settle.js';
import type { RankPanel } from '../../systems/rank-panel.js';
import type { ClearCoinGrant } from '../meta-state.js';
import type { GameSettings } from './game-settings.js';
import type { BoardCameraController } from './board-camera-controller.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { InputRouter } from './input-router.js';
import type { BoardAnchor } from './board-tap-router.js';

/**
 * G2′ 解环器序列中投影实际读取的形状（结构子集，避免把主类私有的 `SolverFxQueue` 外溢）。
 * 宿主 `get solverFx()` 返回本类实例 ⇐ 结构兼容。
 */
export interface SolverFxView {
    readonly elapsedMs: number;
    readonly totalMs: number;
    readonly count: number;
    readonly landCount: number;
    readonly cellRows: readonly number[];
    readonly cellCols: readonly number[];
    readonly landRows: readonly number[];
    readonly landCols: readonly number[];
    readonly landSteps: readonly number[];
    /** `[WXG-T-1290 · spec §3.4]` 点名道具种（`_armSolverFx` 传入；`randomRestore` 驱动筛豆微晃）。 */
    readonly kind?: 'windowRestore' | 'randomRestore';
}

/**
 * 投影的读访问面：`_syncSnapshot` 原读取的全部主类状态，逐字段以 getter 暴露。
 * 由 `BeadsGame` 在构造期一次性装配（`get` 闭包回指 `self._X`）⇒ 逐帧读不建。
 */
export interface SnapshotSource {
    // 相位机：泛型持 BeadsGame ⇒ 只结构化投影读的两字段（current/elapsed），不回指主类型。
    readonly machine: { readonly current: BeadsPhase; readonly elapsed: number };
    readonly mode: GameMode;
    /** EP15-S2：托管标记（快照只读投影）。 */
    readonly assist: 'off' | 'bot';
    /** EP15-S4：结算面板回放钮显隐（壳层判定，只读）。 */
    readonly replayAvailable: boolean;
    /** `[WXG-T-1190]` 本次通关品质分（`daily` 结算经 `score` 槽投影，⛔ 新增快照字段）。 */
    readonly lastSettleScore: number;
    readonly levelIndex: number;
    readonly levels: readonly BeadsLevelRaw[];
    readonly stageIndex: number;
    readonly starsByLevel: readonly number[];
    /** `[WXG-T-1320]` 每关**历史最好得分**（存档 `settleBestByUid` 读面；0-based 关索引）。 */
    settleBestForLevel(index: number): number;
    /** `[WXG-T-1321]` 下一章门票档（进 FINISH 时判定；FINISH 主钮「进入下一章 / 去选关」分流）。 */
    readonly finishNextArcOpen: boolean;
    readonly timer: GameTimer;
    readonly grid: BeadGrid;
    readonly layout: GridLayout;
    readonly board: BoardCameraController;
    readonly tray: Tray;
    readonly trayCanExpand: boolean;
    readonly trayExpandFree: boolean;
    readonly powerups: PowerupSystem;
    readonly powerupAdUsable: boolean;
    readonly powerupHint: string;
    readonly pendingBuy: AllPowerupType | null;
    readonly buyConfirmAdUsable: boolean;
    /** `[WXG-T-1262]` 购买确认弹窗余额读数（真源 = shell 注入的 `getPowerupBalance`）。 */
    readonly powerupBalance: number;
    /** `[WXG-T-1361]` 四型库存读数与库存模式开关（投影原地覆写，热路径零分配）。 */
    readonly powerupInventory: Readonly<Record<AllPowerupType, number>> | null;
    readonly powerupInventoryMode: boolean;
    readonly powerupPreauthMask?: number;
    /** `[WXG-T-1362]` 四型道具 Lv1–Lv3 等级（投影逐 4 键写标量，热路径零分配）。 */
    readonly powerupLevels: PowerupLevels;
    readonly clearPanel: ClearPanel;
    readonly finishPanel: FinishPanel;
    readonly sprintSettle: SprintSettlePanel;
    readonly sprint: SprintTracker;
    readonly panel: PausePanel;
    readonly settings: GameSettings;
    readonly fx: FeedbackFx;
    readonly input: InputRouter;
    readonly solverFx: SolverFxView | null;
    readonly boardSelected: BoardAnchor | null;
    /** 载体④（ux-spec v1.30）：满槽 + 选中态色拒的闩锁，见 `BeadsGame._trayFullRejected`。 */
    readonly trayFullRejected: boolean;
    /** `[WXG-T-1173]` 闲置提示锁存面（累加器 / 锁存组持有在 `BeadsGame`，见其 `_idle*` 字段）；
     *  投影只逐帧抄「在带」结果，⛔ 不重跑 `pickIdleHints`。 */
    readonly idleHintCount: number;
    readonly idleHintPicks: readonly IdleHintPick[];
    /** `[WXG-T-1206 · beads-flow-hint-ui §3.3]` 寻珠钮冷却剩余 ms（真源 = `BeadsGame._locateCooldownMs`；投影归一 0..1）。 */
    readonly locateHintCooldownMs: number;
    /** `[WXG-T-1349 · spec §3.4]` 流改器寻珠腿（真源 = `BeadsGame` 现役 `RunFlowModifiers`；
     *  冷却分母改读 `flowLocateCooldownMs`，`flowLocateEnabled` 驱动 `showLocateHint` 复建门）。 */
    readonly flowLocateEnabled: boolean;
    readonly flowLocateCooldownMs: number;
    readonly selectedIdleFired: boolean;
    /** `[WXG-T-1349 · spec §3.4]` 告急视觉闩锁（`+2s` 迟滞判据在 `BeadsGame`，投影只抄 ⇒ L5）。 */
    readonly urgentVisual: boolean;
    /** `[WXG-T-1349 · spec §3.4]` 提示强度档（真源 = `BeadsGame` 现役修饰器/升档态）。 */
    readonly hintStyleTier: HintStyleTier;
    /** `[WXG-T-1351]` 学徒阶位（0..4）/ 当前局内引导位（-1 无）/ 道具栏可见门（默认 true）。 */
    readonly apprenticeRank: number;
    readonly activeInRunGuideId: number;
    readonly powerupBarVisible: boolean;
    /** `[WXG-T-1356]` 沙漏冻结态 / 本关使用数 / 槽位门 / 演出短冻结（真源 = `BeadsGame`，投影只抄 ⇒ L5）。 */
    readonly hourglassFreezeRemainingSec: number;
    readonly hourglassFreezeTotalSec: number;
    readonly hourglassUsedThisLevel: number;
    readonly hourglassSlotEnabled: boolean;
    readonly castFreezeActive: boolean;
    readonly activePowerupSlots: PowerupLoadout;
    /** `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】只读投影（真源 = `BeadsGame`，投影只抄 ⇒ L5）。 */
    readonly flowAuraActive: boolean;
    readonly flowAuraGraduated: boolean;
    /** 激励入口可用态（WXG-T-470）：宿主无真广告位 ⇒ false ⇒ 复活钮隐藏。 */
    readonly reviveAdUsable: boolean;
    readonly clearCoins: ClearCoinGrant | null;
    /** `[WXG-T-1191]` 2× 领豆可点态 / 已翻倍态（真源 = `BeadsGame` 结算态，投影只抄）。 */
    readonly clearDoubleAvailable: boolean;
    readonly clearDoubled: boolean;
    /** `[WXG-T-1191]` 现役珠面（含单局试用态，见 `BeadsGame.activeBeadStyle`；L5 只读投影）。 */
    readonly activeBeadStyle: string;
    readonly lastStars: number;
    /** `[WXG-T-945]` 本局实际已用秒数（`level-clear` 当刻冻结；见 `BeadsGame._clearElapsed`）。 */
    readonly clearElapsed: number;
    readonly pressedButton: string | null;
    readonly sprintBestScore: number;
    readonly isNewBest: boolean;
    readonly debugOutlines: boolean;
    readonly debugPlaytest: boolean;
    /** `[WXG-T-1119]` 归因开关位掩码；`debugInfo` 关时源侧恒返回 0。 */
    readonly debugFlags: number;
    readonly frameMs: number;
    readonly hudDy: number;
    readonly safeTop: number;
    readonly capsuleBottom: number;
    readonly safeBottom: number;
    readonly bootErrors: readonly string[];
    readonly reviveCount: number;
    readonly watchingAd: boolean;
    /** `[WXG-T-1270]` 从容一局进行中标记（真源 = `BeadsGame._calmMode`，投影只抄）。 */
    readonly calmMode: boolean;
    /** `[WXG-T-1230]` 普通关归位连击峰值（真源 = `BeadsGame._maxPlaceCombo`；panel 片按模式收口写 `clearMaxCombo`）。 */
    readonly maxPlaceCombo: number;
    /** `[WXG-T-1315]` 本局连击奖励实际到账总加时秒数（真源 = `BeadsGame._comboBonusSec`；panel 片按模式收口）。 */
    readonly comboBonusSec: number;
    /** `[WXG-T-1291 · spec §3.4]` 普通关心流四阶连击投影源（真源 = `BeadsGame` 归位连击字段）。 */
    readonly flowComboStreak: number;
    readonly flowComboTier: number;
    readonly flowComboMultiplier: number;
    readonly flowComboWindowRatio: number;
    /** `[WXG-T-1291 · spec §3.4]` 结算面板关卡分 / 新纪录 / 难度倍率 / 面板年龄（真源 = `BeadsGame` 结算态）。 */
    readonly clearIsNewBest: boolean;
    readonly clearDifficultyMul: number;
    readonly clearPanelAgeMs: number;
    /** `[WXG-T-1231]` 本局匠人订单结算态（真源 = `BeadsGame._clearArtisanOrder*`；panel 片按模式收口）。 */
    readonly clearArtisanOrderTitle: string;
    readonly clearArtisanOrderFirst: boolean;
    /** `[WXG-T-1360]` 渐进结算扩展（真源 = `BeadsGame.setClearProgressiveMeta`；panel 片按模式收口）。 */
    readonly clearApprenticeUnlockLine: string;
    readonly clearNextTeaserLine: string;
    readonly clearSkinsShortcutVisible: boolean;
    readonly clearPostcardShareVisible: boolean;
    /** `[WXG-T-1270]` 失败面板「从容一局」钮可见门（真源 = `BeadsGame.calmOfferAvailable`，判据在主类）。 */
    readonly calmOfferAvailable: boolean;
    /** `[WXG-T-1248]` 今日托管激励余量（真源 = `BeadsGame.assistAdsLeft`）。 */
    readonly assistAdsLeft: number;
    readonly assistAdUsable: boolean;
    readonly failHint: string;
    /** 退出确认态（失败放弃 / 暂停·结算·通关回主菜单共用确认对话框）。 */
    readonly failConfirming: boolean;
    readonly beadLod: boolean;
    readonly onboardDone: boolean;
    readonly onboardingEnabled: boolean;
    /** `[WXG-T-1153 · TODO-FLOW-06]` 首关触发门（`levelIndex === 0 && levels[0]?.id === 1`，见 `beads-game.ts`）。 */
    readonly onboardingLevelEligible: boolean;
    /** P0-1：FINISH 总览关数（本章结算 = 本章长度；否则全表长度；`core-loop §8-8`）。 */
    readonly finishLevelCount: number;
    /** `[WXG-T-923]` 总览首行关号（1-based）：章末 = 本章首关；全部通关 = 1。 */
    readonly finishFirstLevel: number;
    /** `[WXG-T-923]` 本次 FINISH 是否 = 全部开放内容通关（标题分档）。 */
    readonly finishAllClear: boolean;
    /** P0-1：当前是否**本章末关**（真源 = `arcs.ts` ⇒ `isBossLevelId`）。 */
    readonly isArcFinalLevel: boolean;
    /** `[WXG-T-432]` 好友榜面板占位状态机（投影只读 `view()`）。 */
    readonly rankPanel: RankPanel;
    /** `[WXG-T-1222]` 包 3：fail 弹窗（时间到 / 放弃确认）Q 弹时钟（投影只读 phase/progress）。 */
    readonly failModal: ModalLifecycle;
    /** `[WXG-T-1222]` 包 3：购买确认弹窗 Q 弹时钟（投影只读 phase/progress）。 */
    readonly buyConfirmModal: ModalLifecycle;
}

/**
 * 把权威状态原地投影进 `s`（⛔ 不返回新对象、不改 `s` 的引用身份）。调用方（`_syncSnapshot`）
 * 传入常驻的 `this._snapshot` 与一次性装配的 `src`，逐帧复用 ⇒ 零新增分配。
 *
 * WXG-T-420 T8：投影体按**分片**拆成五个函数（契约见 `../snapshot-shards.ts`），每片形参
 * 取分片面 ⇒ **越片写字段是编译错误**，新增字段只需落到它所属的那一片。
 * 调用序 = 对局 → 面板 → 菜单 → 调试 → 特效，与 T6 的写出序在数据上等价：
 * 片内自读的缓冲（`cells` / `traySlots` / `finishStars` / `finishScores` / `solverCellRows`）在同一片内
 * 先写后用；原本跨块读 `s.phase` 的三处（banner / revive 门 / 引导门）改直读权威源
 * `src.machine.current`（`projectPlayShard` 已在本帧先写入同值 ⇒ 逐字节不变）。
 */
// `[WXG-T-1130]` `debugLog` = 是否写 `[slotdbg]` 落珠/消除计数日志（**生产恒 false**）。
// 由 `_syncSnapshot` 传 `this.debugInfo`：这条日志此前**没有闸门**，每次落珠/消除都拼串写
// console（真机 console 走调试通道，是实打实的开销 + 撑大日志缓冲）。
// ⚠ 签名刻意保持**单行且行末 `{`**：`tests/snapshot-shards.test.ts::fnBody` 按「含 `name(` 且行末 `{`」
// 定位定义行（多行签名会让那条契约腿当场抛「函数定义未找到」）。
export function projectSnapshot(s: BeadsSnapshot, src: SnapshotSource, debugLog = false): void {
    projectPlayShard(s, src, debugLog);
    projectPanelShard(s, src);
    projectMenuShard(s, src);
    projectDebugShard(s, src);
    projectFxShard(s, src);
}

/**
 * 引导①与载体④共用：行主序找**首个**「非 void 、空且底色 = `colorIdx`」的格，原地写
 * `hintRow`/`hintCol`。单一指向（不多格同亮）= GAP-03 引导设计原则；找到即 return。
 * 逐帧调用 ⇒ 不新建对象/集合（热路径零分配）。
 */
function aimHintAtFirstFillable(s: SnapshotPlay, colorIdx: number): void {
    if (colorIdx < 0) return;
    for (let i = 0; i < s.gridRows; i++) {
        for (let j = 0; j < s.gridCols; j++) {
            const c = s.cells[i * s.gridCols + j]!;
            if (!c.void && c.state === 'empty' && c.colorIdx === colorIdx) {
                s.hintRow = i;
                s.hintCol = j;
                return;
            }
        }
    }
}

/**
 * `[WXG-T-1153 · TODO-FLOW-06]` 引导解析的模块级复用 scratch（⛔ 每帧新建；
 * `resolveOnboardingGuide` 每条分支都全量复写四字段，无需调用前清零）。
 */
const _onboardingOut: OnboardingGuideResult = { step: -1, hintRow: -1, hintCol: -1, guideSlot: -1 };

/**
 * `[WXG-T-1396]` 网格投影脏标缓存（WeakMap ⇒ 多实例 / 多测试隔离、GC 安全）：
 * 未脏（同一盘实例 + 版本未变 + 维度未变）⇒ 跳过全格拷贝并复用 `emptyColorMask`；
 * 脏时原地覆写三字段（热路径零分配）。
 */
interface GridCacheEntry {
    grid: BeadGrid;
    version: number;
    emptyColorMask: number;
}
const _gridCache = new WeakMap<SnapshotPlay, GridCacheEntry>();

/** 片一 · 对局：相位 / 关卡 / 计时 / 棋盘 / 托盘 / 选择锚 / 相机 / 道具体 / 首屏引导。 */
/**
 * `debugLog` `[WXG-T-1130]`：只影响本片末尾那条 `[slotdbg]` 计数日志（生产恒 false）；
 * 分片形参仍只收 `SnapshotPlay` 分片面 ⇒ 越片写字段照旧是编译错误。
 */
function projectPlayShard(s: SnapshotPlay, src: SnapshotSource, debugLog = false): void {
    s.phase = src.machine.current;
    s.phaseElapsed = src.machine.elapsed;
    s.mode = src.mode;
    // `[WXG-T-1270]` 从容一局标记随模式一起进 play 片（关标后缀与结算画「从容一局 · 封顶1★」）。
    s.calmMode = src.calmMode;
    s.assist = src.assist;
    // [WXG-T-1189] 禅意局零回放入口；[WXG-T-1190] 每日局零回放入口；
    // [2026-12-25 用户裁定] 过关弹窗暂时屏蔽回放入口（保留回放能力，待后续赋予作用后再恢复）。
    s.clearReplayAvailable = false;
    s.levelIndex = src.levelIndex;
    const currentLevel = src.levels[src.levelIndex];
    s.levelId = src.mode === 'sprint' ? 'sprint' : currentLevel ? levelIdOf(currentLevel) : '';
    s.levelName =
        src.mode === 'sprint'
            ? `冲刺 STAGE ${src.stageIndex + 1}`
            : (currentLevel?.name ?? '');
    s.levelCount = src.levels.length;
    // `[WXG-T-1254]` 大关归属三件（闹钟下关标「第X-X关 大关名」）：真源 = `ARCS.levelRefs`，
    // 复用 `arcIndexOfLevel`（0-based 索引 → 大关下标）；无归属（dev 导入关 / 测试关）⇒ 0 / ''。
    // 投影只写值 / 引用既有字符串（`arcTitle` 直引 `ARCS[].title`）⇒ 热路径零新增分配。
    const arc = arcIndexOfLevel(src.levelIndex);
    s.arcSeq = arc >= 0 ? arc + 1 : 0;
    s.arcTitle = arc >= 0 ? (ARCS[arc]?.title ?? '') : '';
    const arcFirst = arc >= 0 ? ARCS[arc]?.levelRefs[0]?.[0] : undefined;
    s.levelInArc = arcFirst !== undefined ? src.levelIndex + 2 - arcFirst : 0;

    // `[WXG-T-1428 · spec §3.1]` Layer A 强引导投影（真源 = `FeedbackFx.tutorial` 导演单实例，
    // 挖洞框由协调器按 tuning 几何算好入快照 ⇒ 视图零几何重算、零分配）。
    const tutorialScene = src.fx.tutorial.scene;
    s.tutorialScene = tutorialScene;
    s.tutorialStep = src.fx.tutorial.step;
    s.tutorialHoleX = src.fx.tutorial.holeX;
    s.tutorialHoleY = src.fx.tutorial.holeY;
    s.tutorialHoleW = src.fx.tutorial.holeW;
    s.tutorialHoleH = src.fx.tutorial.holeH;
    s.tutorialPulse = src.fx.tutorial.missPulseProgress;
    s.tutorialAutoProgress = src.fx.tutorial.stepAutoProgress; s.tutorialFireflyElapsedMs = src.fx.tutorial.fireflyElapsedMs;
    // `[WXG-T-1189]` 禅意无倒计时：恒 0 / 不告急（HUD 胶囊只画「禅意模式」）。
    s.remaining = src.mode === 'zen' ? 0 : Math.max(0, Math.ceil(src.timer.remaining - 1e-9));
    s.timeTotal = src.mode === 'zen' ? 0 : src.timer.total;
    // `[WXG-T-1428]` Layer A 活跃期冻表且不触发告急红晕（告急判据基于冻结中的剩余秒，仍一律抑红）。
    s.urgent = src.mode === 'zen' || tutorialScene !== '' ? false : (src.timer.remaining <= TIMER_URGENT_T && src.timer.remaining > 0);
    // `[WXG-T-1349 · spec §3.4]` 告急/残局只读投影：迟滞闩锁真源在主类（禅意无倒计时 ⇒ 恒 false，
    // 口径同 `urgent`）；`urgentSprint` 由本片已写入的 `remaining` 派生；残局统一口径
    // `grid.misplacedCount + tray.holdingCount`（⛔ 另算一套）。视图消费归 Wave 1-B。
    s.urgentVisual = src.mode === 'zen' || tutorialScene !== '' ? false : src.urgentVisual;
    s.urgentSprint = s.urgentVisual && s.remaining <= URGENT_SPRINT_S;
    s.remainingUnplaced = src.grid.misplacedCount + src.tray.holdingCount;
    s.fillableTotal = src.grid.fillableTotal;
    s.hintStyleTier = src.hintStyleTier;
    // `[WXG-T-1351]` Wave 2-B 视图只读字段：学徒阶 / 当前局内引导位 / 道具栏可见门。
    s.apprenticeRank = src.apprenticeRank;
    s.activeInRunGuideId = src.activeInRunGuideId;
    s.powerupBarVisible = src.powerupBarVisible;
    // `[WXG-T-1356]` 沙漏 5 字段只读投影（本波只铺读数面；视图消费归 Wave 3-B）。
    s.hourglassFreezeRemainingSec = src.hourglassFreezeRemainingSec;
    s.hourglassFreezeTotalSec = src.hourglassFreezeTotalSec;
    s.hourglassUsedThisLevel = src.hourglassUsedThisLevel;
    s.hourglassSlotEnabled = src.hourglassSlotEnabled;
    s.castFreezeActive = src.castFreezeActive;
    // `[2026-12-30 用户拍板 A]` 4 选 3 携带槽原地拷贝（热路径零分配）。
    s.activePowerupSlots[0] = src.activePowerupSlots[0];
    s.activePowerupSlots[1] = src.activePowerupSlots[1];
    s.activePowerupSlots[2] = src.activePowerupSlots[2];
    // `[WXG-T-1358 · spec §2.4]` 轨道二【灵光心流 A′】只读标量投影（默认 false，金样零漂移）。
    s.flowAuraActive = src.flowAuraActive;
    s.flowAuraGraduated = src.flowAuraGraduated;

    // Grid cells (rebuild the flat buffer only when dimensions change).
    const cellsNeeded = src.grid.rows * src.grid.cols;
    const dimChanged = s.gridCols !== src.grid.cols || s.gridRows !== src.grid.rows;
    if (dimChanged) {
        s.gridCols = src.grid.cols;
        s.gridRows = src.grid.rows;
        s.cells = [];
        for (let i = 0; i < cellsNeeded; i++) {
            s.cells.push({ state: 'empty', colorIdx: 0, beadColorIdx: 0, void: false });
        }
    }
    // [WXG-T-1146 TODO-FLOW-01 · 计划 §3.3] 双向视觉桥的两个颜色位图（bit = colorIdx，
    // 局部整型累加 ⇒ 逐帧零新数组、零 Set、零分配）。
    let emptyColorMask = 0;
    let trayColorMask = 0;
    const prevGrid = _gridCache.get(s);
    if (!dimChanged && prevGrid !== undefined && prevGrid.grid === src.grid && prevGrid.version === src.grid.version) {
        // `[WXG-T-1396]` 未脏：跳过全格拷贝循环，复用上帧掩码（稳态帧 O(1)）。
        emptyColorMask = prevGrid.emptyColorMask;
    } else {
        let appeared = 0;
        let disappeared = 0;
        for (let i = 0; i < cellsNeeded; i++) {
            const cell = src.grid.cellAt(i)!;
            const out = s.cells[i]!;
            if (out.state !== cell.state) {
                if (cell.state === 'filled') appeared++;
                else if (out.state === 'filled') disappeared++;
            }
            out.state = cell.state;
            out.colorIdx = cell.colorIdx;
            out.beadColorIdx = cell.beadColorIdx;
            out.void = cell.void;
            // 盘面存在 ≥1 个同色可填空格（locked/void/无色不入位；口径同 `aimHintAtFirstFillable`）。
            if (cell.state === 'empty' && !cell.void && cell.colorIdx > 0) {
                emptyColorMask |= 1 << cell.colorIdx;
            }
        }
        // `[WXG-T-1130]` ⛔ 生产不写：这条只在 `debugInfo` 开时才有意义（计数照算，成本是两个 int）。
        if (debugLog && (appeared !== 0 || disappeared !== 0)) {
            console.warn(`[slotdbg] +${appeared} -${disappeared} changed=${appeared + disappeared} beads=${src.grid.filledCount}`);
        }
        if (prevGrid !== undefined) {
            prevGrid.grid = src.grid;
            prevGrid.version = src.grid.version;
            prevGrid.emptyColorMask = emptyColorMask;
        } else {
            _gridCache.set(s, { grid: src.grid, version: src.grid.version, emptyColorMask });
        }
    }
    s.gridLeft = src.layout.left;
    s.gridTop = src.layout.top;
    // Camera-scaled spacing/size so the render path matches `hitGridCell` exactly
    // at any zoom (丁-3). = BEAD_PITCH/BEAD_CELL at identity → snapshot byte-identical.
    s.gridPitch = src.layout.pitch;
    s.gridCell = src.layout.cell;
    s.beadLodLayers = src.beadLod ? ZOOM_LOD_LAYERS : 0; // 0 = 满层；视图只读不判阈值（C7 拆名：zoom LOD 用 ZOOM_LOD_LAYERS，不再蹭波浪常量）
    // 缩放控件（盘面下方净空带）：slider 位置与倍率读数，视图只读（L5）。
    s.zoomSliderT = sliderTFromZoom(src.board.camera.zoom);
    s.camZoom = src.board.camera.zoom;
    // `[WXG-T-1148 S3]` 导航态由相机控制器统一计算，视图只读（不在投影层二次扫描棋盘）。
    src.board.refreshNavigation();
    s.panoramaMode = src.board.panoramaMode;
    s.offscreenArrowVisible = src.board.offscreenArrowVisible;
    s.offscreenArrowX = src.board.offscreenArrowX;
    s.offscreenArrowY = src.board.offscreenArrowY;
    s.offscreenArrowAngle = src.board.offscreenArrowAngle;
    s.offscreenArrowColorIdx = src.board.offscreenArrowColorIdx;

    // S6 cards: free uses + preauthorized aim credits + inventory + hint.
    const pm = src.powerupPreauthMask ?? 0;
    s.powerupFreeUses.windowRestore = src.powerups.freeUses('windowRestore') + (pm & 1 ? 1 : 0);
    s.powerupFreeUses.randomRestore = src.powerups.freeUses('randomRestore') + (pm & 2 ? 1 : 0);
    s.powerupFreeUses.trayRestore = src.powerups.freeUses('trayRestore');
    const inv = src.powerupInventory;
    s.powerupInventory.windowRestore = (inv ? (inv.windowRestore ?? 0) : 0) + (pm & 1 ? 1 : 0);
    s.powerupInventory.randomRestore = (inv ? (inv.randomRestore ?? 0) : 0) + (pm & 2 ? 1 : 0);
    s.powerupInventory.trayRestore = inv ? (inv.trayRestore ?? 0) : 0; s.powerupInventory.hourglass = inv ? (inv.hourglass ?? 0) : 0;
    s.powerupInventoryMode = src.powerupInventoryMode;
    // `[WXG-T-1362]` 逐 4 键写标量（预分配对象原地覆写，热路径零分配）。
    const lv = src.powerupLevels;
    s.powerupLevels.windowRestore = lv.windowRestore; s.powerupLevels.randomRestore = lv.randomRestore;
    s.powerupLevels.trayRestore = lv.trayRestore; s.powerupLevels.hourglass = lv.hourglass;
    s.powerupAdUsable = src.powerupAdUsable;
    s.powerupHint = src.powerupHint;

    // Tray slots (rebuild on capacity change, i.e. expansion).
    if (s.traySlots.length !== src.tray.capacity) {
        s.traySlots = [];
        for (let i = 0; i < src.tray.capacity; i++) {
            s.traySlots.push({ state: 'free', colorIdx: 0 });
        }
    }
    for (let i = 0; i < src.tray.capacity; i++) {
        const slot = src.tray.slot(i)!;
        const out = s.traySlots[i]!;
        out.state = slot.state;
        out.colorIdx = slot.colorIdx;
        // [WXG-T-1146] 托盘持有色位图（与 emptyColorMask 求交 ⇒ 「点击即可直接落位」色）。
        if (slot.state !== 'free' && slot.colorIdx > 0) trayColorMask |= 1 << slot.colorIdx;
    }
    s.trayExpanded = src.tray.expanded;
    // [WXG-T-1189] 禅意锁 12 槽 / 未配扩槽广告位 ⇒ 扩槽钮不画不可点。
    s.trayCanExpand = src.trayCanExpand;
    s.trayExpandFree = src.trayExpandFree;
    s.traySelected = src.tray.selectedSlot;
    // v2.0 统一选择锚 · board 侧（E2）：E6 据此画错位珠高亮；-1 = 无。
    // 与 traySelected 三值互斥（input-control §2.1），至多一侧 ≥ 0。
    s.boardSelectedRow = src.boardSelected ? src.boardSelected.row : -1;
    // WXG-T-148 ③：连通组快照（预分配容量，写值不新建 —— 热路径零分配）。
    const grp = src.boardSelected?.order;
    s.boardGroupCount = grp ? Math.min(grp.length, s.boardGroupRows.length) : 0;
    if (grp) {
        for (let gi = 0; gi < s.boardGroupCount; gi++) {
            s.boardGroupRows[gi] = grp[gi]!.row;
            s.boardGroupCols[gi] = grp[gi]!.col;
        }
    }
    s.boardSelectedCol = src.boardSelected ? src.boardSelected.col : -1;
    // [WXG-T-1146 TODO-FLOW-01 · §3.3] 双向视觉桥三字段：位图纯整数位与；主角色按锚派生
    //（tray 锚 = 选中组珠色，board 锚 = 锚珠 `beadColorIdx`，两侧互斥至多一侧 ≥ 0）⇒ view 只读（L5）。
    s.emptyColorMask = emptyColorMask;
    s.trayActionableMask = trayColorMask & emptyColorMask;
    s.activeColorIdx =
        s.traySelected >= 0 ? src.tray.selectedColor : (src.boardSelected ? src.boardSelected.color : -1);

    // Sprint HUD (normal mode keeps zeros — the view hides the block).
    // [WXG-T-1190] `daily` 复用本槽投影**品质分**（零新增快照字段，用户 2026-12-06 裁定；
    // 视图只在每日结算面板消费，⛔ 与冲刺 SCORE HUD 同屏互斥）。
    s.score =
      src.mode === 'sprint' ? src.sprint.score : src.mode === 'daily' ? src.lastSettleScore : 0;
    s.multiplier = src.mode === 'sprint' ? src.sprint.multiplier : 1;
    s.streak = src.mode === 'sprint' ? src.sprint.streak : 0;
    s.stageIndex = src.stageIndex;
    s.sprintBestScore = src.sprintBestScore;
    s.isNewBest = src.isNewBest;
    // `[WXG-T-1291 · spec §3.4]` 普通关心流四阶连击（非 normal 或非 playing 恒中性值，
    // 守 D6 模式隔离；结算/通关面板期间连击窗不推进 ⇒ 视作非活跃，心流胶囊/Fever 盘缘
    // 不压到面板下层，保 `finish` 等既有金样态零漂移）。
    const flowActive = src.mode === 'normal' && src.machine.current === 'playing';
    s.flowComboStreak = flowActive ? src.flowComboStreak : 0;
    s.flowComboTier = flowActive ? src.flowComboTier : 0;
    s.flowComboMultiplier = flowActive ? src.flowComboMultiplier : 1;
    s.flowComboWindowRatio = flowActive ? src.flowComboWindowRatio : 0;
    s.hudDy = src.hudDy; // 动态高 + 胶囊避让：HUD 带与齿轮热区同读（`hitGear`）
    s.showZoomControl = src.machine.current === 'playing';
    // `[WXG-T-1206 · beads-flow-hint-ui §3.3]` 寻珠钮冷却进度归一（0..1；非 playing 恒 0）。
    // `[WXG-T-1349 · spec §3.4]` 分母改读流改器 `locateCooldownMs`（钳位后 >= 4500）。
    s.locateHintCooldown =
        src.machine.current === 'playing'
            ? Math.min(1, Math.max(0, src.locateHintCooldownMs) / src.flowLocateCooldownMs)
            : 0;
    s.selectedIdleFired = src.machine.current === 'playing' && src.selectedIdleFired;

    // GAP-03 首屏引导（[WXG-T-1153 · TODO-FLOW-06] 重做）：仅**首关**（`onboardingLevelEligible`
    // = levelIndex 0 且 id 1）、普通模式 PLAYING、未退场时激活；测试关（id 90/91）零受扰。
    // ⛔ 短路顺序刻意「开关在前」：关闭时**完全不进**引导算法（四字段固定归位 -1）⇒ 零额外计算。
    s.onboarding =
        src.onboardingEnabled
        && src.onboardingLevelEligible
        && src.mode === 'normal'
        && src.machine.current === 'playing'
        && !src.onboardDone
        && src.fx.tutorial.scene === '';
    // `[WXG-T-1349 · spec §3.4]` 寻珠钮复建门：playing 且流改器启用且不在首屏引导期
    //（`[WXG-T-1309]` 常量关闭退场 ⇒ 改由 `locateEnabled` 驱动；默认 `false` 保金样零漂移）。
    s.showLocateHint =
        src.machine.current === 'playing' && src.flowLocateEnabled && !s.onboarding;
    if (s.onboarding) {
        // 3 步软引导（建洞 → 取回露洞 → 盘内直填）：`s` 即只读输入面（cells / traySlots /
        // 锚 / activeColorIdx / emptyColorMask 均已在本片先写入）；结果经模块级 scratch 复写，
        // 四字段**在本函数体内直写**（`snapshot-shards.test.ts` 写出面守卫，⛔ 挪进辅助函数）。
        resolveOnboardingGuide(s, _onboardingOut);
        s.onboardingStep = _onboardingOut.step;
        s.hintRow = _onboardingOut.hintRow;
        s.hintCol = _onboardingOut.hintCol;
        s.guideSlot = _onboardingOut.guideSlot;
    } else {
        s.onboardingStep = -1;
        s.hintRow = -1;
        s.hintCol = -1;
        s.guideSlot = -1;
    }
    // 载体④（ux-spec v1.30 新增；上位 = `forensics/wxg-t-182` §3 Q1「直填可发现性」硬判据）：
    // 托盘已满 且 刚发生「选中态点洞被色拒」⇒ 把同一套 hint 指回该色可直填的错位格。
    // 每帧重算 ⇒ 托盘一有空位（`freeCount > 0`）自动撤；`hintRow < 0` 前置 ⇒ 不覆盖引导目标。
    if (
        s.hintRow < 0
        && src.trayFullRejected
        && src.tray.freeCount === 0
        && src.machine.current === 'playing'
    ) {
        aimHintAtFirstFillable(s, src.tray.selectedColor);
    }
    // [WXG-T-1151 · TODO-FLOW-05 DEC-1 2C] 直填引导闪烁：FX 提示期（`DIRECT_FILL_FLASH_MS`
    // 到点自清回 -1）⇒ `hint` 通道覆写指向最近可直填空格（复用载体④同一蓝环通道，L5 只读）。
    const dfRow = src.fx.directFillHintRow;
    if (dfRow >= 0) {
        s.hintRow = dfRow;
        s.hintCol = src.fx.directFillHintCol;
    }
    // [WXG-T-1173] 闲置蓝环：锁存组逐帧按**当前镜头**重算「在带」后抄写（spec §3.1/§3.4，
    // 平移只改谁在带，⛔ 不重新挑颜色）；托盘代表（slot ≥ 0）恒画。四字段在本函数体内
    // 直写（`snapshot-shards.test.ts` 扫函数体），预分配长度 3 逐帧只写值。
    let idleCount = 0;
    for (let i = 0, nIdle = src.idleHintCount; i < nIdle && idleCount < IDLE_HINT_MAX_COLORS; i++) {
        const p = src.idleHintPicks[i]!;
        if (p.slot < 0 && !isPickInBand(src.layout, p.row, p.col)) continue;
        s.idleHintRows[idleCount] = p.row;
        s.idleHintCols[idleCount] = p.col;
        s.idleHintSlots[idleCount] = p.slot;
        idleCount++;
    }
    s.idleHintCount = idleCount;
}

/** 片二 · 面板族：购买确认 / 结算 / 通关 / 冲刺结算 / 暂停 / 失败横幅。 */
function projectPanelShard(s: SnapshotPanel, src: SnapshotSource): void {
    // 购买确认弹窗（ux-spec §3.7）：0 = 关；>0 = 该型单价，视图直接印进标题。
    s.buyConfirmPrice = src.pendingBuy ? powerupBuyPrice(src.pendingBuy) : 0;
    s.buyConfirmType = src.pendingBuy ?? '';
    // `[WXG-T-1262]` 余额读数同门控（`powerups-v2 §2.6`：面板须显示单价与余额）。
    s.buyConfirmBalance = src.pendingBuy ? src.powerupBalance : 0;
    s.buyConfirmAdUsable = src.buyConfirmAdUsable;

    // S7 结算·过关面板（ux-spec §3.4 v1.41）：数据进快照，视图只读。
    // `[WXG-T-947]` 面板 = 静态卡 ⇒ 进度 / 可点 / 品质分 / 剩余/道具/动作 / 发豆原因
    // 六类字段随无消费者退场（品质分仍算、仍进榜；原因句仍由 meta 产出，只是面板不画）。
    s.clearPanelVisible = src.clearPanel.visible;
    s.clearStars = src.lastStars;
    s.clearCoins = src.clearCoins?.coins ?? 0;
    s.clearCoinsCapped = src.clearCoins?.capped ?? false;
    // `[WXG-T-1191]` 2× 领豆：可点态与翻倍态直抄权威源（判据在 `BeadsGame`，⛔ 不在此重算）。
    s.clearDoubleAvailable = src.clearDoubleAvailable;
    s.clearDoubled = src.clearDoubled;
    const shown = src.clearPanel.starsShown(src.lastStars);
    s.clearStarsShown = shown;
    s.clearStarPopScale = shown > 0 ? src.clearPanel.starScale(shown - 1) : 1;
    // `[WXG-T-945]` 实际用时在 `level-clear` 当刻冻结（本局时钟 + 续时加时 − 剩余）。
    s.clearElapsed = src.clearElapsed;
    // `[WXG-T-1291 · spec §3.4]` 结算关卡分（普通/每日投影；zen/sprint 归 0）、新纪录与综合倍率
    // （真源 = `BeadsGame` 结算态，守 D6 模式隔离：非 normal 不吐新纪录/倍率）。
    s.clearScore = src.mode === 'normal' || src.mode === 'daily' ? src.lastSettleScore : 0;
    s.clearIsNewBest = src.mode === 'normal' ? src.clearIsNewBest : false;
    s.clearDifficultyMul = src.mode === 'normal' ? src.clearDifficultyMul : 1;
    s.clearPanelAgeMs = src.clearPanelAgeMs;
    // `[WXG-T-1230]` 结算连击小字数据源：仅普通关携带峰值（zen/daily/sprint 恒 0，守 D6 模式隔离）。
    s.clearMaxCombo = src.mode === 'normal' ? src.maxPlaceCombo : 0;
    // `[WXG-T-1315]` 结算连击奖励总加时：仅普通关携带实际到账秒数（非 normal 恒 0，守 D6 模式隔离）。
    s.clearComboBonusSec = src.mode === 'normal' ? src.comboBonusSec : 0;
    // `[WXG-T-1231]` 结算匠人订单行：仅普通关携带达成态（非 normal 恒 `''` / `false`，守 D6 模式隔离）。
    s.clearArtisanOrderTitle = src.mode === 'normal' ? src.clearArtisanOrderTitle : '';
    s.clearArtisanOrderFirst = src.mode === 'normal' ? src.clearArtisanOrderFirst : false;
    // `[WXG-T-1360]` 渐进结算两行文案 + 两枚快捷钮显隐：仅普通关携带（非 normal 恒中性，守 D6）。
    s.clearApprenticeUnlockLine = src.mode === 'normal' ? src.clearApprenticeUnlockLine : '';
    s.clearNextTeaserLine = src.mode === 'normal' ? src.clearNextTeaserLine : '';
    s.clearSkinsShortcutVisible = src.mode === 'normal' ? src.clearSkinsShortcutVisible : false;
    s.clearPostcardShareVisible = src.mode === 'normal' ? src.clearPostcardShareVisible : false;
    // P0-1（core-loop §8-8）：章末关 ⇒ 结算面板按「本章收尾」呈现（旧全局末关口徑保留为无 boss 关表的回归）。
    s.clearLastLevel = src.isArcFinalLevel || src.levelIndex >= src.levels.length - 1;

    // S7 通关画面（ux-spec §3.6）：总览数据 + 逐关入场进度一起进快照，视图只读。
    s.finishPanelVisible = src.finishPanel.visible;
    s.finishPanelProgress = src.finishPanel.progress;
    s.finishPanelInteractive = src.finishPanel.interactive;
    // P0-1：总览 = **本章**而非全表（夹到关表长度，防明细异常导致越界）；
    // `[WXG-T-923]` 全部通关时 shell/game 已把范围改成全表（首行 1），此处只做切片。
    const finishLevelCount = Math.max(1, Math.min(src.finishLevelCount, src.levels.length));
    const finishFirstLevel = Math.max(1, Math.min(src.finishFirstLevel, src.levels.length));
    if (s.finishStars.length !== finishLevelCount) {
        s.finishStars = new Array<number>(finishLevelCount).fill(0);
    }
    if (s.finishScores.length !== finishLevelCount) {
        s.finishScores = new Array<number>(finishLevelCount).fill(0);
    }
    for (let i = 0; i < finishLevelCount; i++) {
        s.finishStars[i] = src.starsByLevel[finishFirstLevel - 1 + i] ?? 0;
        // `[WXG-T-1320]` 得分列数据源 = 每关历史最好（存档 `settleBestByUid`，读接口直透）。
        s.finishScores[i] = src.settleBestForLevel(finishFirstLevel - 1 + i);
    }
    s.finishFirstLevel = finishFirstLevel;
    s.finishAllClear = src.finishAllClear;
    // `[WXG-T-1321]` 主钮门票档（进 FINISH 时由 `BeadsGame` 按 S-4 同闸门判定并注入 FinishPanel）。
    s.finishNextArcOpen = src.finishNextArcOpen;
    const finishRows = src.finishPanel.rowsShown(finishLevelCount);
    s.finishRowsShown = finishRows;
    s.finishRowPopScale = finishRows > 0 ? src.finishPanel.rowPopScale(finishRows - 1) : 1;
    s.finishLevels = src.levels; // S7 陈列条：只读引用（视图 ⛔ 不 import LEVELS）
    s.pressedButton = src.pressedButton;
    // `[WXG-T-432]` 好友榜面板占位（S-3）：七态 / 计数 / 所属榜单一并进快照，视图只读。
    s.rankPanel = src.rankPanel.view();

    // S7 冲刺结算面板（ux-spec §3.5 左列）：内容行数据 + 入/出进度一起进快照。
    s.sprintSettleVisible = src.sprintSettle.visible;
    s.sprintSettleProgress = src.sprintSettle.progress;
    s.sprintSettleInteractive = src.sprintSettle.interactive;
    s.sprintRunBestStage = src.sprint.bestStage;
    s.sprintRunBestStreak = src.sprint.bestStreak;

    s.panelVisible = src.panel.visible;
    s.panelProgress = src.panel.progress;
    s.panelInteractive = src.panel.interactive;
    // `[WXG-T-1222]` 包 3：模版动效相位/进度投影（六组弹窗的 Q 弹单源；视图只读 L5）。
    s.panelModalState = src.panel.phase;
    s.clearPanelModalState = src.clearPanel.phase;
    s.clearPanelProgress = src.clearPanel.progress;
    s.finishPanelModalState = src.finishPanel.phase;
    s.sprintSettleModalState = src.sprintSettle.phase;
    s.failModalState = src.failModal.phase;
    s.failProgress = src.failModal.progress;
    s.buyConfirmModalState = src.buyConfirmModal.phase;
    s.buyConfirmProgress = src.buyConfirmModal.progress;

    const copy = bannerFor(src.machine.current, src.levelIndex >= src.levels.length - 1);
    s.banner = copy.banner;
    s.subBanner = copy.sub;
    s.bootError = src.bootErrors.join('; ');
    s.reviveAvailable =
        src.machine.current === 'game-over' && src.mode === 'normal' && src.reviveCount < REVIVE_MAX_PER_LEVEL
        && src.reviveAdUsable; // WXG-T-470：无广告位 ⇒ 只出重试钮（X-07 选 B）
    s.revived = src.reviveCount > 0;
    // `[WXG-T-1270]` 「从容一局」钮可见门（判据在 `BeadsGame`，投影只抄）。
    s.calmOfferAvailable = src.calmOfferAvailable;
    s.watchingAd = src.watchingAd;
    // `[WXG-T-1248]` 托管激励日限余量（暂停面板副文案真源；未注入句柄 = 满额兼容档）。
    s.assistAdsLeft = src.assistAdsLeft;
    s.assistAdUsable = src.assistAdUsable;
    s.failHint = src.failHint;
    s.failConfirming = src.failConfirming;
    s.failOverlayActive = src.machine.current === 'game-over' && src.mode === 'normal';
}

/**
 * 片三 · 菜单 / 设置回显：顶栏与装扮馆文案、无障碍与震动开关、总星数。
 * 这些值同时供对局页渲染（如 `beadStyle` / `reduceMotion`）⇒ 分片按**真源**归类，
 * 读侧（view）拿的仍是整份 `BeadsSnapshot`，不因此少看字段。
 */
function projectMenuShard(s: SnapshotMenu, src: SnapshotSource): void {
    // 总星数（EP14-S2 · R6 = Σ 各关历史最高）：局部累加，热路径零分配（L5 / 控制清单）。
    let starsTotal = 0;
    for (let i = 0; i < src.starsByLevel.length; i++) starsTotal += src.starsByLevel[i]!;
    s.starsTotal = starsTotal;

    s.bgmMuted = src.settings.values.bgmMuted;
    s.sfxMuted = src.settings.values.sfxMuted;
    s.reduceMotion = src.settings.values.reduceMotion;
    s.largeText = src.settings.values.largeText;
    s.vibrate = src.settings.values.vibrate;
    // `[WXG-T-434]` E4 幽灵符号开关（空槽渲染读它；真源 = 设置档）。
    s.ghostSymbol = src.settings.values.ghostSymbol;
    // EP11-S5 行4 两钮的档位回显 + view 换肤渲染的 styleId 入口（L5：view 只读、不判定）。
    // `[WXG-T-1191]` 改读 `activeBeadStyle`：普通局试用态生效时盘面即体验材质（无试用 ⇒ 恒等旧值）。
    s.beadStyle = src.activeBeadStyle;
    s.beadSize = src.settings.values.beadSize;
    // EP12-S8：皮肤 id 回显（钮文案单源 = `skin.label`；渲染走 palette 实例，不经本值查表）。
    s.skinId = src.settings.values.skinId;
    s.matVariant = src.settings.values.matVariant;
    // `[WXG-T-1357]` 光效主题 id 回显（`play-page` 查 `config/vfx-themes` 取托盘皮肤/光效染色）。
    s.vfxThemeId = src.settings.values.vfxThemeId;
}

/** 片四 · 调试与度量：开关回显 + 逐机安全区 / 胶囊深度（只服务标定线与性能覆层）。 */
function projectDebugShard(s: SnapshotDebug, src: SnapshotSource): void {
    s.debugOutlines = src.debugOutlines;
    s.debugInfo = src.settings.values.debugInfo;
    s.debugGuides = src.settings.values.debugGuides;
    s.debugPlaytest = src.debugPlaytest;
    s.debugFlags = src.debugFlags;
    s.perfFrameMs = src.frameMs;
    s.safeTop = src.safeTop;
    s.capsuleBottom = src.capsuleBottom;
    s.safeBottom = src.safeBottom;
}

/** 片五 · 特效与反馈时序：单调进度 + 定长槽（曲线在 view 侧推导，L5）。 */
function projectFxShard(s: SnapshotFx, src: SnapshotSource): void {
    src.fx.writeSnapshot(s); // 连击 / 反馈计时 / 单色提示 / 轻提示（协作类投影，只写特效片）

    // G2′ 解环器：一条单调进度 + 两组定长格坐标（相序曲线在 view 侧推导，L5）。
    // 不活跃 ⇒ count 归零且数组填 -1（零残留，同 G1 槽置 null 口径）。
    const sfx = src.solverFx;
    s.solverProgress = sfx ? Math.min(1, sfx.elapsedMs / sfx.totalMs) : 0;
    s.solverCellCount = sfx ? sfx.count : 0;
    s.solverLandCount = sfx ? sfx.landCount : 0;
    // `[WXG-T-1290 · spec §3.4]` 解环器点名道具种（仅 windowRestore / randomRestore 携；其余空串）。
    s.solverPowerupKind = sfx && sfx.kind ? sfx.kind : '';
    for (let i = 0; i < s.solverCellRows.length; i++) {
        s.solverCellRows[i] = sfx ? sfx.cellRows[i]! : -1;
        s.solverCellCols[i] = sfx ? sfx.cellCols[i]! : -1;
    }
    for (let i = 0; i < s.solverLandRows.length; i++) {
        s.solverLandRows[i] = sfx && i < sfx.landCount ? sfx.landRows[i]! : -1;
        s.solverLandCols[i] = sfx && i < sfx.landCount ? sfx.landCols[i]! : -1;
        s.solverLandSteps[i] = sfx && i < sfx.landCount ? sfx.landSteps[i]! : -1;
    }
}
