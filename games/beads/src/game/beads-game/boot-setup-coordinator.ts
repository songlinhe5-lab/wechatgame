/**
 * 启动订阅与关卡装配协调（协作模块）—— 自 `beads-game.ts` `#region boot-setup` 抽出
 * （BOOT 路由、事件订阅、道具复位、普通关 / 冲刺装配与归位连击动作拍；Wave C5-R2c ·
 * WXG-T-1393，pure-refactor）。权威状态真源一律在宿主，经 Host 接口单向注入（getter
 * 惰性回指，⛔ 反向引宿主、⛔ 同级协调器互引，跨协调器腿一律走 Host 回调）。逐行等价搬移。
 */
import { levelIdOf, buildStagePattern, decoyColorIndices, type BeadsLevelRaw } from '../../config/levels.js';
import { AUDIO_CLIP_BGM_EASY, AUDIO_CLIP_BGM_HARD, AUDIO_CLIP_REJECT, bgmClipForTier } from '../../config/tuning/audio.js';
import { gridLayoutFor, type GridLayout } from '../../config/tuning/board-camera.js';
import type { AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import { computeFlowBeatPoints, FLOW_COMBO_BONUS_SEC_LV3, FLOW_COMBO_BONUS_SEC_LV4, FLOW_COMBO_MILESTONE_BONUS_SEC, FLOW_COMBO_MILESTONE_STEP, FLOW_COMBO_TIERS, flowComboTierForStreak, flowComboWindowForTier, nextTierFor, stageParamsFor, type BeadsTuning } from '../../config/tuning/gameplay-scoring.js';
import { tierSecondsFor } from '../../config/tuning/gameplay.js';
import { isBossLevelId } from '../../config/tuning/menu-wall.js';
import { nextBeadLod } from '../../config/tuning/motion-wave.js';

import { difficultyOf } from '../difficulty.js';
import { applyMisplacedToGrid } from '../misplaced-assembler.js';
import { BeadGrid } from '../../entities/grid.js';
import { comboVfxSpec } from '../../systems/combo-vfx.js';
import { bootLevel, type BeadsSave } from '../save-schema.js';
import type { RunFlowModifiers } from '../../systems/flow-modifiers.js';
import type { InRunGuideGate, InRunGuideName } from '../../systems/progressive-unlock.js';
import type { ApprenticeRank } from '../../systems/apprentice-track.js';
import { type GameServices, type ModalLifecycle, type SaveManager } from '@wxgame/framework';
import type { BoardCameraController } from './board-camera-controller.js'; import type { CrashSnapshotIO } from './crash-snapshot-io.js'; import type { FeedbackFx } from './feedback-fx.js'; import type { GameSettings } from './game-settings.js';
import type { InputRouter } from './input-router.js'; import type { SolverFxController } from './solver-fx-queue.js'; import type { BeadConservation } from './bead-conservation.js'; import type { BoardAnchor } from './board-tap-router.js';
import type { Tray } from '../../entities/tray.js'; import type { Spawner } from '../../systems/spawner.js'; import type { GameTimer } from '../../systems/timer.js'; import type { SprintTracker } from '../../systems/sprint.js'; import type { PowerupSystem } from '../../systems/powerups.js';
import type { BeadsEvents } from '../beads-game-types.js'; import type { BeadsPhase, GameMode } from '../state.js';

/** 待点火连击槽（与宿主 `_pendingCombos` 定长池同形；⛔ 不反向引宿主类型）。 */
interface ComboSlot { active: boolean; batchId: number; streak: number; tier: number; kind: number; row: number; col: number; beatPoints: number; bonusSec: number; }

/** 主类装配给启动装配协调器的宿主面（只读经 getter 惰性回指，写口一律落回本类真源）。 */
export interface BootSetupCoordinatorHost {
  readonly _save: SaveManager<BeadsSave> | null; readonly _levels: readonly BeadsLevelRaw[];
  readonly _lastPlayedIndex: number; readonly _mode: GameMode; readonly _services: GameServices | null;
  readonly _unsubs: (() => void)[]; readonly _tray: Tray; readonly _board: BoardCameraController;
  readonly _input: InputRouter; readonly _fx: FeedbackFx; readonly _settings: GameSettings;
  readonly _timer: GameTimer; readonly _sprint: SprintTracker; readonly _spawner: Spawner;
  readonly _powerups: PowerupSystem; readonly _solverFx: SolverFxController; readonly _conservation: BeadConservation;
  readonly _crashIO: CrashSnapshotIO; readonly _buyConfirmModal: ModalLifecycle; readonly _inRunGuideGate: InRunGuideGate;
  readonly tuning: BeadsTuning; readonly _starsByLevel: number[]; readonly _pendingCombos: ComboSlot[];
  readonly _flowModifiers: RunFlowModifiers; readonly _flowRaw: Partial<RunFlowModifiers>;
  readonly _hasApprenticeFlow: boolean; readonly _apprenticeRank: ApprenticeRank; readonly _flowAuraArmed: boolean;
  readonly activeBeadStyle: string; readonly _armClockOnStart: boolean; readonly _noBootAssembly: boolean;
  readonly _replaySandbox: boolean; readonly _replayRevived: boolean; readonly _trialBeadStyle: string | null;
  readonly _debugPlaytest: boolean; readonly _frameSeq: number;
  readonly _machine: { readonly current: BeadsPhase; reset(phase: BeadsPhase): void };
  _bootErrors: string[]; _levelIndex: number; _grid: BeadGrid; _trialArmedInRun: boolean; _onboardDone: boolean;
  _calmMode: boolean; _failStreakLevelKey: string; _failStreakCount: number; _finishEndIndex: number;
  _clearArtisanOrderTitle: string; _clearArtisanOrderFirst: boolean; _clearApprenticeUnlockLine: string;
  _clearNextTeaserLine: string; _clearSkinsShortcutVisible: boolean; _clearPostcardShareVisible: boolean;
  _locateCooldownMs: number; _urgentVisual: boolean; _openingHintMs: number; _runClockMs: number;
  _lastValidActionMs: number; _lastAnyHintMs: number; _actionsPlaying: number; _playingMs: number;
  _assist: 'off' | 'bot'; _layout: GridLayout; _lastLayoutZoom: number; _beadLod: boolean;
  _boardSelected: BoardAnchor | null; _stageIndex: number; _tierThisLevel: number; _clockArmed: boolean;
  _sprintCap: number; _starJudgeBonusSec: number; _isNewBest: boolean; _onboardPlacedGroups: number;
  _onboardPlacedBeads: number; _reviveCount: number; _freezeRemainingSec: number; _freezeTotalSec: number;
  _freezeThawWarned: boolean; _castFreezeRemainingSec: number; _castFreezeCountThisLevel: number;
  _pendingBuy: AllPowerupType | null; _watchingAd: boolean; _placeStreak: number; _placeWindow: number;
  _placeWindowMax: number; _retrieveExtendedSincePlace: boolean; _placeTier: number; _maxPlaceCombo: number;
  _runFlowScore: number; _comboBonusTimeGivenMask: number; _comboBonusMilestoneCount: number; _comboBonusSec: number;
  _clearIsNewBest: boolean; _clearScorePrevBest: number; _clearDifficultyMul: number; _clearPanelAgeMs: number;
  _placeUpFrame: number; _emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  _sfx(clipId: string, opts?: { rate?: number; minInterval?: number; volume?: number }): void;
  _maybeColorCue(colorIdx: number, row: number, col: number): void; _onAdRewarded(): void; _onAdError(): void;
  _clearHint(): void; _resetIdleHint(): void; _resetSelectedIdle(resetKey?: boolean): void;
  _refreshApprenticeFlow(): void; setFlowModifiers(raw?: Partial<RunFlowModifiers>): void;
  _tryShowInRunGuide(id: InRunGuideName | number): void; _openingTagText(): string;
  _cancelSmartSelect(): void; _clearReviveBookkeeping(): void;
  /** 音频派发腿（effects-dispatch::attachAudioCues 由宿主回接，⛔ 本模块不直引同级文件）。 */
  _attachAudioCues(): (() => void)[];
}

/** 启动装配协调器。方法体自 `#region boot-setup` 逐行等价搬移（`this._X` → `this._host._X`）。 */
export class BootSetupCoordinator {
  constructor(private readonly _host: BootSetupCoordinatorHost) {}
  /**
   * BOOT routing (S1 §8-1, no menu): first launch → level 1; otherwise resume
   * the **last-played pointer** (already resolved to a 0-based index at the save
   * boundary). Invalid level data keeps the game in BOOT forever.
   */
  _boot(): void {
    if (this._host._bootErrors.length > 0) {
      console.warn(`[beads] level validation failed — refusing PLAYING:\n  ${this._host._bootErrors.join('\n  ')}`);
      return;
    }
    const save = this._host._save;
    const target = save ? bootLevel(save.data, this._host._lastPlayedIndex) : 1;

    this._host._levelIndex = Math.max(0, Math.min(target - 1, this._host._levels.length - 1));
    this._setupLevel(this._host._levelIndex);

    // GAP-03 首屏引导（ux-spec §6.3）+ **BD-32（T-097）**：判定改显式 `onboarded`
    // 标记 —— `runs` 每次 BOOT 自增，作真源会在「首玩落子前杀进程」时永久失引导
    // （BOOT#1 runs 0→1 落盘 ⇒ BOOT#2 判老玩家）。v2 存量档的迁移在
    // `normalizeBeadsSave`（runs>0 一次性判 true），此处只信字段。
    this._host._onboardDone = save ? save.data.onboarded : true;

    if (save) {
      save.patch({ runs: save.data.runs + 1 });
      save.save();
    }

    // D-03（提案 §4）：校验通过的崩溃档优先——装配局内态并**停在 PAUSED**。
    // 校验失败/缺失 → `read()` 已清掉坏档，走常规新局 PLAYING。
    if (this._host._crashIO.restore()) return;

    this._host._machine.reset('playing');
  }

  /** Event subscription assembly — the only place that touches the bus (§5). */
  _subscribe(): void {
    const services = this._host._services;
    if (!services) return;
    const bus = services.events;

    this._host._unsubs.push(
      // Architecture §2 note ①: the needed-colour projection consumes placed
      // beads — a data flow piggybacking on the notification, no S3→S4 call.
      bus.on('bead:placed', (payload) => {
        // `[T-Fix-03 · spec §3.4/§3.5]` 单色齐备烫环与落子同坐标（`bead:placed` 是全库唯一
        // 「由缺变齐」的边 ⇒ 齐色那一帧的触发珠即代表格），供 Wave 1-B 只读消费。
        const p = payload as { colorIdx: number; row: number; col: number };
        this._host._tray.consumeNeeded(p.colorIdx);
        this._host._maybeColorCue(p.colorIdx, p.row, p.col);
      }),
      // Cross-mode injection defence (score-combo §6): level:cleared is a
      // normal-mode-only event; hearing it during sprint means someone
      // injected it — ignore + warn (the state machine never acts on it).
      bus.on('level:cleared', () => {
        if (this._host._mode === 'sprint') {
          console.warn('[beads] level:cleared received in sprint mode — ignored (cross-mode defence)');
        }
      }),
    );

    const ad = services.rewardedAd;
    this._host._unsubs.push(
      ad.onRewarded(() => this._host._onAdRewarded()),
      ad.onClose((event) => {
        // A05-20：未看完（`reason !== 'completed'`）⇒ 温和否定音，受**同一** 0.5s
        // 限流（连点主钮不产生 >2 次/秒）。已发奖路径上 `_watchingAd` 已先被
        // `onRewarded` 清掉 ⇒ 不会与 `sfx_revive_ok` 同时发。
        if (this._host._watchingAd && event?.reason !== 'completed') this._host._sfx(AUDIO_CLIP_REJECT);
        this._host._watchingAd = false;
      }),
      ad.onError(() => {
        this._host._onAdError();
      }),
    );

    // ── 音频派发（WXG-T-096 / BD-05）：注册块在 `effects-dispatch.ts::attachAudioCues`
    // （T5 效果派发协作模块），经宿主腿 `_attachAudioCues()` 回接（Wave C5-R2c：
    // ⛔ 同级协调器互引 ⇒ 参数门全部上移宿主实现）。返回的 unsub 并入 `_unsubs`，
    // `dispose()` 统一解绑。调用点仍在数据投影订阅之后 ⇒「同一 bead:placed 上投影先于
    // 发声」的既有先后不变（注册序、clip 映射、限流口径逐条随迁于 effects-dispatch 内）。
    this._host._unsubs.push(...this._host._attachAudioCues());
  }

  /** Load a normal level: fresh grid/tray/rhythm/timer (S5 §2.4 reset list). */
  /**
   * S6 复位（§3.5 整关重置第 5 项 + §2.5）：三计数回 `POWERUP_FREE_USES`、镜像
   * 随托盘一并清空、容量回基线，并丢掉超限占位提示。
   */
  _resetPowerups(): void {
    this._host._powerups.reset();
    // `[WXG-T-1356 · spec §2.4-2]` 换关 / 重试 / 冲刺换 stage 一律清沙漏与演出冻结 5 态
    // （共享重建入口复位，同 `PowerupSystem.reset` 判例；⛔ 不进 `_hourglassSlotEnabled` 账号门）。
    this._host._freezeRemainingSec = 0;
    this._host._freezeTotalSec = 0;
    this._host._freezeThawWarned = false;
    this._host._castFreezeRemainingSec = 0;
    this._host._castFreezeCountThisLevel = 0;
    this._host._clearHint();
    this._host._pendingBuy = null; // 换关 / 重试 / 新局一律关掉购买确认（ux-spec §3.7 闸门）
    this._host._buyConfirmModal.reset(); // `[WXG-T-1222]` 包 3：Q 弹时钟随关窗硬复位
  }

  _setupLevel(index: number): void {
    const level = this._host._levels[index];
    if (!level) throw new Error(`Beads: no level at index ${index}`);
    // §3.5 v2.23（从容一局，WXG-T-1270）：装配即普通局（从容覆写只发生在 `retryLevel(useCalm)` 腿）；
    // 连败记账随换关清零、同关重试保留（key 真源 = `levelIdOf`，与 `game-over` 记账同源）。
    this._host._calmMode = false;
    if (levelIdOf(level) !== this._host._failStreakLevelKey) {
      this._host._failStreakLevelKey = '';
      this._host._failStreakCount = 0;
    }
    // [WXG-T-1201 · v2.20] 场景 BGM 调度（bgm-remake spec §2 v0.3，`bgmClipForTier` 冻结映射）：
    // 普通关 = 按结构难度 tier 切曲（boss 关强制曲3）；禅意 = 曲2 温和垫底；每日 = 同 tier 口径。
    // 同 clip 零作用（幂等不跳针 A05-22）；无 services（Node 单测/harness 合成档）只记不播。
    this._host._settings.switchBgm(
      this._host._mode === 'zen'
        ? AUDIO_CLIP_BGM_EASY
        : isBossLevelId(this._host._levelIndex + 1)
          ? AUDIO_CLIP_BGM_HARD
          : bgmClipForTier(difficultyOf(level).tier),
    );
    this._host._finishEndIndex = -1; // 装配新关 ⇒ 总览口径退回全表，直到下次章末结算
    this._host._input.resetTapCount(); // 换关/重试/新局共用复位点（同 F3 甲裁「装配即复位」）
    this._resetPlaceCombo(); // [WXG-T-434] 换关/重试/新局 ⇒ 归位连击清零（不跨局携带）
    this._host._clearArtisanOrderTitle = ''; // [WXG-T-1231] 换关/重试 ⇒ 匠人订单结算态随局复位
    this._host._clearArtisanOrderFirst = false;
    this._host._clearApprenticeUnlockLine = ''; // [WXG-T-1360] 渐进结算扩展随局复位
    this._host._clearNextTeaserLine = '';
    this._host._clearSkinsShortcutVisible = false;
    this._host._clearPostcardShareVisible = false;
    this._host._resetIdleHint(); // [WXG-T-1173] 换关/重试/新局 ⇒ 闲置提示全清（复位点同上）
    this._host._resetSelectedIdle(true); // [T-Fix-02 · spec §3.6] 换关 ⇒ 选中停顿态连键一并清
    this._host._locateCooldownMs = 0; // [WXG-T-1206] 换关/重试 ⇒ 寻珠冷却归零
    this._host._urgentVisual = false; // [WXG-T-1349] 换关/重试 ⇒ 告急视觉闩锁归零
    this._host._settings.setBgmDuck(false); // [T-Fix-02] 同曲早退的换关/重试也须恢复 BGM 常态音量
    // `[WXG-T-1349 · spec §3.1]` 换关按当前模式重解析修饰器（`_mode` 在本函数所有调用点
    // 之前已置好）；`定心印` 开局腿随局重算（未注入印记档 = `-1` 关闭）。
    // `[WXG-T-1358 · T-Fix-01]` 已注入学徒档须按当前模式重算 A′ 有效阶位（跨模式切回普通关
    // 不得沿用旧 `_flowRaw` 丢失 `rank + 1` 预览）。
    if (this._host._hasApprenticeFlow) this._host._refreshApprenticeFlow();
    else this._host.setFlowModifiers(this._host._flowRaw);
    this._host._openingHintMs = this._host._flowModifiers.openingHintDelayMs ?? -1;
    // `[WXG-T-1351]` 新局复位确定性运行钟 / 有效操作与任意提示时间戳 / 局内引导门。
    this._host._runClockMs = 0;
    this._host._lastValidActionMs = 0;
    this._host._lastAnyHintMs = Number.NEGATIVE_INFINITY;
    this._host._inRunGuideGate.resetRun(0);
    this._host._actionsPlaying = 0;
    this._host._playingMs = 0; // EP15-S3：录像时间轴随新局归零
    this._host._assist = 'off'; // EP15-S2：托管不跨局（通关 / 失败 / 重试都归位）
    this._host._grid = new BeadGrid(level.pattern);
    // `[WXG-T-1359 · spec §2.4]` 新局首次进入 ≥30×30 大盘 ⇒ 双指缩放/拖动首次引导。
    if (this._host._grid.rows >= 30 || this._host._grid.cols >= 30) {
      this._host._tryShowInRunGuide('large_board_zoom');
    }
    // v2.0 BOOT 装配（levels-spec v1.2 §2.1 / v1.3 §2.2，WXG-T-139 装配器）：
    // 初盘真源二选一——`level.misplaced`（全错位初盘，直读）优先，否则 `swaps`
    // 两两交换。装配发生在玩法状态机接管之前（bead-grid §2.1），绕过 retrieve/place
    // 边合法；重试经本函数重装配 = 恢复初始错位（timer-gameover v1.3 重置清单）。
    // 合法性已由 BOOT validateBeadsLevel 静态校验。
    if (!this._host._noBootAssembly) {
      applyMisplacedToGrid(this._host._grid, level.pattern, level.swaps, level.misplaced);
    }
    // WXG-T-172 · F3 甲裁：本行 = 复位点①（换关 / 新局 / 重试 / 跳关共用）。复位档 =
    // fit 初始（[WXG-T-262] 小盘 fit > 1 = 整盘放大档，旧「与恒等逐位相同」口径已推翻）；
    // 回菜单 / 后台隐藏当帧不复位，由下次装配复位（ADR-0015 §3.4）。
    this._host._board.resetForAssembly();
    this._host._input.cancelPress(); // 抬起提交门不得跨装配存活（在途按压到新盘上会指向不存在的控件）
    this._host._layout = gridLayoutFor(this._host._grid.cols, this._host._grid.rows, this._host._board.camera);
    this._host._lastLayoutZoom = this._host._board.camera.zoom;
    // ADR-0017 甲案：布局变（= 珠屏幕径变）即重算 LOD 档，带滞回（阈值附近不跳变闪烁）。
    this._host._beadLod = nextBeadLod(this._host._layout.cell, this._host._beadLod);
    this._host._boardSelected = null; // 换关 ⇒ 旧 board 锚指向的格已不存在
    this._host._cancelSmartSelect(); // [WXG-T-1151 · spec §3.4] 换关 / 重试 ⇒ 作废挂起软切入
    this._host._solverFx.reset(); // 换关 / 重试 ⇒ 作废在途的 G2′ 队列
    this._host._fx.resetForLevel();
    // `[WXG-T-1359 · spec §2.4/§3.1]` 学徒阶（rank >= 1）普通关新局 ⇒ 武装 1.5s 开局轻飘暖木小标。
    // `[WXG-T-1362 · spec §2.3-3]` 灵光激活普通关同样武装（灵光文案优先于学徒阶文案）。
    if (this._host._mode === 'normal' && (this._host._apprenticeRank >= 1 || this._host._flowAuraArmed)) {
      this._host._fx.armOpeningTag(this._host._openingTagText());
    }
    this._host._tray.reset();
    this._resetPowerups();
    this._host._tray.initNeeded(this._host._grid.neededColorCounts());
    this._host._spawner.reset();
    this._host._spawner.interval = 4.0; // ⛔ 死路径缺省（供料关停，关卡字段已删）
    this._host._spawner.setDecoys(decoyColorIndices(level));
    // §3.7 v1.78 三档时钟：关卡 `time` = **1★ 档时钟**；本局档 = 本关历史最高 +1（封顶 3★，
    // 单条件闸门 R5），时钟按档缩放。**必须在写 `_starsByLevel` 之前算**（否则刚通的星会当场推高本局档）。
    // `[WXG-T-1190]` 每日局公平时钟：全员恒 1★ 档（`1.00× level.time`），⛔ 不吃主线星级。
    this._host._tierThisLevel = this._host._mode === 'daily' ? 1 : nextTierFor(this._host._starsByLevel[index] ?? 0);
    const baseSec = tierSecondsFor(level.time, this._host._tierThisLevel, level.starTierK);
    const debugAllowed = this._host._services?.env?.debugAllowed ?? true;
    const clockSec = debugAllowed && this._host._debugPlaytest ? Math.max(300, baseSec * 5) : baseSec;
    this._host._timer.reset(clockSec);
    this._host._clockArmed = this._host._armClockOnStart;
    this._host._sprint.reset();
    this._host._stageIndex = 0;
    this._host._starJudgeBonusSec = 0;
    this._host._isNewBest = false;
    // [WXG-T-1153 · TODO-FLOW-06] 自主退场计数随开/切关复位（引导只数**本关**归位）。
    this._host._onboardPlacedGroups = 0;
    this._host._onboardPlacedBeads = 0;
    this._host._clearReviveBookkeeping();
    // `[WXG-T-1191]` 试用入局臂（spec §3.4.1）：进普通关且有试用面 ⇒ 标记「本局已进 playing」，
    // 之后离局腿才据此回退（菜单看完试用尚未进局 ⇒ 不受离局误清）。zen/daily/sprint 不激活。
    this._host._trialArmedInRun = this._host._mode === 'normal' && this._host._trialBeadStyle !== null;
    // EP15-S3 影子上下文（DEC-2-6）：仅内存镜像，⛔ 写档 / ⛔ 影响真实账号星账。
    if (this._host._replaySandbox && this._host._replayRevived) this._host._reviveCount = 1;
    // [T-244 二十二批] 装配即算守恒基准并体检一次（图案每色目标 vs 初盘每色实数）。
    // `noAssemble` 夹具盘故意不装配（全盘 empty）⇒ 只算基准不体检，避免假红。
    this._host._conservation.resetBaseline(!this._host._noBootAssembly);
  }

  /** Fresh sprint run: stage 0 + full countdown. */
  _setupSprintRun(): void {
    this._host._calmMode = false; // §3.5 v2.23：冲刺恒非从容局（`startSprintRun` / 冲刺重开共用复位点）
    this._resetPlaceCombo(); // `[WXG-T-1230]` 开冲刺 = 离普通局 ⇒ 归位连击与峰值一并清零（`_startSprintRun` / 冲刺重开共用复位点，防跨模式残留）
    this._host._clearArtisanOrderTitle = ''; // [WXG-T-1231] 开冲刺 = 离普通局 ⇒ 匠人订单结算态一并清零
    this._host._clearArtisanOrderFirst = false;
    this._host._clearApprenticeUnlockLine = '';
    this._host._clearNextTeaserLine = '';
    this._host._clearSkinsShortcutVisible = false;
    this._host._clearPostcardShareVisible = false;
    // `[T-Fix-01 · spec §3.1 / §6 I-1]` 开冲刺 = 离普通局 ⇒ 心流修饰器按 `sprint` 重解析
    // （`FLOW_MODE_POLICY` 恒 `TIER0`），⛔ 继承普通关个人满配（寻珠/定心印/加速闲置）；
    // 告急闩锁、BGM 退让、寻珠冷却、闲置与选中停顿一并随局复位（复位点与 `_setupLevel` 同式）。
    this._host._urgentVisual = false;
    this._host._locateCooldownMs = 0;
    this._host._resetIdleHint();
    this._host._resetSelectedIdle(true);
    if (this._host._hasApprenticeFlow) this._host._refreshApprenticeFlow();
    else this._host.setFlowModifiers(this._host._flowRaw);
    this._host._openingHintMs = this._host._flowModifiers.openingHintDelayMs ?? -1;
    // `[WXG-T-1351]` 新局复位确定性运行钟 / 有效操作与任意提示时间戳 / 局内引导门。
    this._host._runClockMs = 0;
    this._host._lastValidActionMs = 0;
    this._host._lastAnyHintMs = Number.NEGATIVE_INFINITY;
    this._host._inRunGuideGate.resetRun(0);
    this._host._sprint.reset();
    this._host._settings.switchBgm(AUDIO_CLIP_BGM_HARD); // [WXG-T-1201 · v2.20] 冲刺 = 曲3 凝神推进（spec §2）
    this._host._settings.setBgmDuck(false); // [T-Fix-02] 曲未变（重开同一冲刺曲）时恢复常态音量；已变曲 = 幂等早退
    this._host._sprintCap = this._host.tuning.sprintTime;
    this._host._starJudgeBonusSec = 0;
    this._host._isNewBest = false;
    this._loadStage(0);
    this._host._timer.reset(this._host._sprintCap);
    this._host._clockArmed = this._host._armClockOnStart;
    this._host._clearReviveBookkeeping();
    this._host._emit('sprint:stage', { stageIndex: 0, nextParams: stageParamsFor(0) });
  }

  /** Load sprint stage `n`: pool pattern + C6 params (streak untouched, C8). */
  _loadStage(n: number): void {
    this._host._input.resetTapCount(); // 冲刺换 stage = 换关语义 ⇒ 计量同步归零
    this._host._actionsPlaying = 0;
    const { pattern } = buildStagePattern(n);
    this._host._grid = new BeadGrid(pattern);
    // WXG-T-172 · F3 甲裁：本行 = 复位点②（冲刺换 stage）。与 _setupLevel 那处合计 2 点，
    // 不变式 = 装配即复位；fit 按新棋盘尺寸重算（ADR-0015 §3.4）。
    this._host._board.resetForAssembly();
    this._host._input.cancelPress(); // 抬起提交门不得跨装配存活（在途按压到新盘上会指向不存在的控件）
    this._host._layout = gridLayoutFor(this._host._grid.cols, this._host._grid.rows, this._host._board.camera);
    this._host._lastLayoutZoom = this._host._board.camera.zoom;
    // ADR-0017 甲案：布局变（= 珠屏幕径变）即重算 LOD 档，带滞回（阈值附近不跳变闪烁）。
    this._host._beadLod = nextBeadLod(this._host._layout.cell, this._host._beadLod);
    this._host._boardSelected = null; // 换 stage ⇒ 旧 board 锚指向的格已不存在
    this._host._tray.reset();
    this._resetPowerups(); // 冲刺换 stage = 换关语义，三计数一并复位（§2.5）
    this._host._tray.initNeeded(this._host._grid.neededColorCounts());
    this._host._spawner.reset();
    this._host._spawner.interval = stageParamsFor(n).interval;
    this._host._spawner.setDecoys([]);
    this._host._stageIndex = n;
    // [T-244 二十二批] 换 stage ⇒ 棋盘已换且故意是空盘 ⇒ 只重算基准，不体检。
    this._host._conservation.resetBaseline(false);
    // `[WXG-T-1154 · P0-3/P0-4]` 冲刺换 stage = 换关语义 ⇒ 清在途飞行/触底拍/音阶窗，
    // 上一关残留飞行不得渗进新关（与 `_setupLevel` 那处合计 2 点，复位点判例同 F3 甲）。
    this._host._fx.resetForLevel();
  }

  /**
   * **[WXG-T-1286 · spec §3.3 / WXG-T-1317 计数改造] 归位连击动作拍：
   * 一批有效落子（含托盘批量落子与盘内直填）= `+placedCount`（逐颗正确归位珠计数，不再按批 `+1`）。**
   *
   * 第 0 帧只**判定动作拍类型**并写入待点火队列（或无飞行退化时当帧点火），
   * 连击特效 / 工艺飘字 / `combo:up` 严格在**末珠真实触底帧**同步点火（K-052：触底时刻属玩法时序）。
   * 纯感官：⛔ 不算分、不乘倍率、⛔ 不上 HUD（`combo:up.multiplier` 恒发 1，D6）；
   * 峰值 `_maxPlaceCombo` 第 0 帧即得真实值（`level:cleared` / `clearMaxCombo` / 崩溃快照直读）。
   * 仅普通模式（冲刺按颗计分零改动，走 `_sprint.onPlaced()` 原腿）。
   */
  _armPlaceActionBeat(
    row: number,
    col: number,
    batchId: number,
    pushedFlight: boolean,
    placedCount: number,
    isDirectFill: boolean,
  ): void {
    if (this._host._mode !== 'normal') return;
    const nextStreak = this._host._placeStreak + Math.max(0, placedCount);
    const tier = flowComboTierForStreak(nextStreak);
    // `[WXG-T-1359 · spec §2.4]` 单局连击首次达到 Lv2（streak >= 32）⇒ 心流首次引导。
    if (tier >= 2 && this._host._placeTier < 2) this._host._tryShowInRunGuide('flow_combo_lv2');
    const windowS = flowComboWindowForTier(tier);
    this._host._placeStreak = nextStreak;
    this._host._placeWindow = windowS;
    this._host._placeWindowMax = windowS;
    this._host._retrieveExtendedSincePlace = false;
    // `[WXG-T-1230]` 峰值只增不减（断连 / 清 streak 都不动它，见 `_breakPlaceCombo`）。
    if (this._host._placeStreak > this._host._maxPlaceCombo) this._host._maxPlaceCombo = this._host._placeStreak;
    // `[WXG-T-1291 · spec §3.4]` 心流落珠分累计（直填 ×1.2 精准加成）。
    const beatPoints = computeFlowBeatPoints(placedCount, tier, isDirectFill);
    this._host._runFlowScore += beatPoints;
    // `[WXG-T-1291 · spec §3.4 / WXG-T-1317 计数与判星口径]` 仅高阶奖励时间：
    // Lv3 首达 +4s / Lv4 首达 +6s / Lv4 后每 +15 颗里程碑 +3s（每关封顶 6 次）；
    // 按 D-4 累计实际到账（普通 + Boss 关同口径补偿判星）；清色奖秒已删除。
    let bonusSec = 0;
    if (tier === 3 && (this._host._comboBonusTimeGivenMask & 1) === 0) {
      this._host._comboBonusTimeGivenMask |= 1;
      bonusSec += FLOW_COMBO_BONUS_SEC_LV3;
    }
    if (tier === 4 && (this._host._comboBonusTimeGivenMask & 2) === 0) {
      this._host._comboBonusTimeGivenMask |= 2;
      bonusSec += FLOW_COMBO_BONUS_SEC_LV4;
    }
    if (
      nextStreak > FLOW_COMBO_TIERS[3]! &&
      (nextStreak - FLOW_COMBO_TIERS[3]!) % FLOW_COMBO_MILESTONE_STEP === 0 &&
      this._host._comboBonusMilestoneCount < 6
    ) {
      this._host._comboBonusMilestoneCount += 1;
      bonusSec += FLOW_COMBO_MILESTONE_BONUS_SEC;
    }
    if (bonusSec > 0) {
      const before = this._host._timer.remaining;
      const after = this._host._timer.addTime(bonusSec, this._host._timer.total);
      // `[WXG-T-1315]` 结算汇总只认实际到账；`[WXG-T-1317]` D-4 判星补偿同样只认实际到账。
      this._host._comboBonusSec += after - before;
      this._host._starJudgeBonusSec += after - before;
    }
    // 判定动作拍类型（Q1=A）：升档 > 四阶后每 +5 拍里程碑 > 高档续连脉冲 > Lv1 仅飘字 > streak 1/2 不入队。
    let kind = 0;
    if (tier > this._host._placeTier) {
      this._host._placeTier = tier;
      kind = 1; // tierUp
    } else if (
      nextStreak > FLOW_COMBO_TIERS[3]! &&
      (nextStreak - FLOW_COMBO_TIERS[3]!) % FLOW_COMBO_MILESTONE_STEP === 0
    ) {
      kind = 2; // milestone（每 Lv4 后 +5 拍）
    } else if (tier >= 2) {
      kind = 3; // pulse（Lv2..Lv4 续连微光 + 飘字，不重发 combo:up）
    } else if (tier === 1) {
      kind = 4; // toastOnly（如 `×3` 仅弹飘字）
    }
    if (kind <= 0 || this._host._machine.current !== 'playing') return;
    if (pushedFlight) {
      // 写入待点火队列（末珠触底帧引爆）：空槽优先；满槽（理论上单帧多批并发才可能）
      // 覆写 0 号槽（保守最旧，K-249 判例同型）。
      let slot = this._host._pendingCombos[0]!;
      for (let i = 0; i < this._host._pendingCombos.length; i++) {
        const s = this._host._pendingCombos[i]!;
        if (!s.active) {
          slot = s;
          break;
        }
      }
      slot.active = true;
      slot.batchId = batchId;
      slot.streak = this._host._placeStreak;
      slot.tier = tier;
      slot.kind = kind;
      slot.row = row;
      slot.col = col;
      slot.beatPoints = beatPoints;
      slot.bonusSec = bonusSec;
    } else {
      // 池满退化无飞行（`pushedFlight === false`）⇒ 当帧立即点火。
      this._fireComboBeat(kind, this._host._placeStreak, tier, row, col, beatPoints, bonusSec);
    }
  }

  /**
   * **[WXG-T-1286 · spec §3.3] 触底帧点火**（`onPlaceBatchLanded` / 无飞行退化共调）：
   * 必调工艺飘字（`[WXG-T-1291]` 带本拍跳分）；tierUp / milestone 加四档 VFX + 同帧防重的
   * `combo:up`；pulse 只弹微脉冲；`[WXG-T-1291]` 高阶加时同帧飞钟 + `timer:bonus`。
   */
  _fireComboBeat(
    kind: number,
    streak: number,
    tier: number,
    row: number,
    col: number,
    beatPoints: number,
    bonusSec: number,
  ): void {
    this._host._fx.armComboToast(streak, tier, row, col, beatPoints);
    if (kind === 1 || kind === 2) {
      const spec = comboVfxSpec(tier);
      if (spec) this._host._fx.armCombo(spec, row, col);
      // 同帧只响一次（`_placeUpFrame` 判例沿用：A05-18 同帧音频预算）。
      if (this._host._placeUpFrame !== this._host._frameSeq) {
        this._host._placeUpFrame = this._host._frameSeq;
        this._host._emit('combo:up', { streak, multiplier: 1, tier });
      }
    } else if (kind === 3) {
      this._host._fx.armComboPulse(tier, row, col);
    }
    // kind === 4：仅飘字（toastOnly）。
    if (bonusSec > 0) {
      this._host._fx.armTimeBonusFly(bonusSec, 1, row, col);
      this._host._emit('timer:bonus', {
        seconds: bonusSec,
        reason: 'combo-bonus',
        colorIdx: 0,
        remaining: Math.ceil(this._host._timer.remaining - 1e-9),
      });
    }
  }

  /**
   * **[WXG-T-1286 · spec §3.3] 末珠真实触底帧引爆**（`FeedbackFxHost.onPlaceBatchLanded`）：
   * 按 `batchId` 配对取出待点火槽并作废；非 `playing`（过关 / 失败 / 换关同帧竞态）直接丢弃
   * ⛔ 不补发过时连击。
   */
  _onPlaceBatchLanded(batchId: number, row: number, col: number): void {
    for (let i = 0; i < this._host._pendingCombos.length; i++) {
      const slot = this._host._pendingCombos[i]!;
      if (!slot.active || slot.batchId !== batchId) continue;
      slot.active = false;
      if (this._host._machine.current !== 'playing') continue;
      this._fireComboBeat(slot.kind, slot.streak, slot.tier, row, col, slot.beatPoints, slot.bonusSec);
    }
  }

  /**
   * **[WXG-T-434] 归位连击断连**：`wrong` = 错色落子 / `timeout` = 超窗。
   * 无活跃 streak ⇒ 零动作零事件（与冲刺 `SprintTracker._break` 同门）。
   */
  _breakPlaceCombo(reason: 'wrong' | 'timeout'): void {
    const live = this._host._placeStreak > 0;
    this._host._placeStreak = 0;
    this._host._placeWindow = 0;
    this._host._placeWindowMax = 0;
    this._host._retrieveExtendedSincePlace = false;
    this._host._placeTier = 0;
    // [WXG-T-1286 · spec §3.3] 断连 ⇒ 待点火队列全槽作废（绝不迟发过时连击）。
    for (let i = 0; i < this._host._pendingCombos.length; i++) this._host._pendingCombos[i]!.active = false;
    if (live) this._host._emit('combo:break', { reason });
  }

  /**
   * **[WXG-T-434] 归位连击清零**（换关 / 重开 / 新局）：⛔ 不发 `combo:break`
   * —— 重开不是「断连」，发事件会让提示音每次换关响一次。
   */
  _resetPlaceCombo(): void {
    this._host._placeStreak = 0;
    this._host._placeWindow = 0;
    this._host._placeWindowMax = 0;
    this._host._retrieveExtendedSincePlace = false;
    this._host._placeTier = 0;
    // [WXG-T-1286 · spec §3.3] 换关 ⇒ 待点火队列全槽作废（旧盘连击不得渗入新盘）。
    for (let i = 0; i < this._host._pendingCombos.length; i++) this._host._pendingCombos[i]!.active = false;
    // `[WXG-T-1230]` 峰值属**单局**：换关 / 重开 / 开冲刺整体归零（断连不清，唯此处清）。
    this._host._maxPlaceCombo = 0;
    // `[WXG-T-1291 · spec §3.4]` 换关/重试清零：局内流分、加时防重账、结算展示态。
    this._host._runFlowScore = 0;
    this._host._comboBonusTimeGivenMask = 0;
    this._host._comboBonusMilestoneCount = 0;
    this._host._comboBonusSec = 0;
    this._host._clearIsNewBest = false;
    this._host._clearScorePrevBest = 0;
    this._host._clearDifficultyMul = 1;
    this._host._clearPanelAgeMs = 0;
  }
}
