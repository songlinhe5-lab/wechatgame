/**
 * 生命周期与调试协调（协作模块） —— 自 `beads-game.ts` `#region lifecycle-loop` 抽出（init 注水、update 主循环、帧采样、调试投影、前后台与 dispose；`BeadsGame.init` 保留 `_levelKeys` 装配行，init 体拆 `initPre`/`initLoad`）（Wave C5-R2c · WXG-T-1393，pure-refactor）。
 * 权威状态真源一律在宿主，经 Host 接口单向注入（getter 惰性回指，⛔ 反向引宿主、
 * ⛔ 同级协调器互引，跨协调器腿一律走 Host 回调）。逐行等价搬移：事件与埋点载荷、
 * RNG 消费序、热路径零新增分配、复位时序零变化。
 */
import { SaveManager, type GameServices, type DrawCostReading, type OpenDataProvider } from '@wxgame/framework';
import { validateBeadsLevel, type BeadsLevelRaw } from '../../config/levels.js';
import { liveDesignHeight, setLiveSafeTop } from '../../config/tuning/layout.js';
import { menuAnchors } from '../../config/tuning/menu-wall.js';

import { dbgChipAt, perfPanelHit, PERF_UI_REFRESH_FRAMES } from '../../config/perf-panel.js';
import { DBG_CHIP_BITS } from '../../config/debug-flags.js';
import {
  BEADS_MIGRATIONS, SAVE_VERSION, defaultBeadsSave, normalizeBeadsSave,
  preserveCorruptBackup, toBeadsSavePatch, type BeadsSave,
} from '../save-schema.js';
import type { PausePanel } from '../../systems/pause-panel.js';
import type { ClearPanel } from '../../systems/clear-panel.js';
import type { FinishPanel } from '../../systems/finish-panel.js';
import type { SprintSettlePanel } from '../../systems/sprint-settle.js';
import type { RankPanel } from '../../systems/rank-panel.js';
import type { ModalLifecycle } from '@wxgame/framework';
import type { BeadGrid } from '../../entities/grid.js';
import type { BoardCameraController } from './board-camera-controller.js';
import type { CrashSnapshotIO } from './crash-snapshot-io.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { GameSettings } from './game-settings.js';
import type { InputRouter } from './input-router.js';
import type { SolverFxController } from './solver-fx-queue.js';
import type { ControlMap } from './control-map.js';
import type { PowerupSystem } from '../../systems/powerups.js';
import type { UiDebugState, UiToastState } from '../../ui/ui-host.js';
import type { ToastTone } from '../../view/toast-view.js';
import type { CrashSnapshot } from '../crash-snapshot.js';
import type { BeadsPhase, BeadsSnapshot } from '../state.js';

/** 主类装配给生命周期协调器的宿主面（只读经 getter 惰性回指，写口一律落回本类真源）。 */
export interface LifecycleDebugCoordinatorHost {
  _services: GameServices | null; readonly _powerups: PowerupSystem;
  readonly _settings: GameSettings; _openDataProvider: OpenDataProvider | null; readonly _rankPanel: RankPanel;
  readonly _saveKey: string; _save: SaveManager<BeadsSave> | null; readonly _crashIO: CrashSnapshotIO;
  _bootErrors: string[]; readonly _levels: readonly BeadsLevelRaw[]; readonly _levelKeys: readonly string[];
  _maxUnlockedIndex: number; _lastPlayedIndex: number; readonly _debugPlaytest: boolean;
  _safeTop: number; _capsuleBottom: number; _safeBottom: number;
  _sprintBestScore: number; _sprintBestStage: number; _hydrateLedgerMirrors(save: BeadsSave): void;
  _subscribe(): void; _boot(): void;
  _frameSeq: number; _runClockMs: number; readonly _input: InputRouter; _pressedButton: string | null;
  readonly _controls: ControlMap; readonly _machine: { readonly current: BeadsPhase; update(dt: number): void; reset(phase: BeadsPhase): void };
  readonly _board: BoardCameraController; readonly _solverFx: SolverFxController; readonly _fx: FeedbackFx;
  readonly _panel: PausePanel; readonly _clearPanel: ClearPanel; readonly _finishPanel: FinishPanel;
  readonly _sprintSettle: SprintSettlePanel; readonly _failModal: ModalLifecycle; readonly _buyConfirmModal: ModalLifecycle;
  _powerupHint: string; _hintElapsedMs: number; _hintTtlMs: number; _hintTotalMs: number; _smartMs: number;
  _cancelSmartSelect(): void; _runSmartSelect(): void; readonly _idleHintCount: number; readonly _idleMs: number;
  readonly _idleAvoidMask: number; readonly _lastSelectedKey: number; _selectedIdleFired: boolean;
  readonly _selectedIdleMs: number; _resetIdleHint(): void; _resetSelectedIdle(resetKey?: boolean): void;
  _locateCooldownMs: number; _urgentVisual: boolean; readonly _snapshot: BeadsSnapshot; _uiTick: number;
  _frameMs: number; readonly _grid: BeadGrid; _debugExpanded: boolean; readonly _debugFlags: number;
  readonly _hintTone: ToastTone; _dbgSegmented: boolean; _dbgProbed: boolean;
  toggleDebugFlag(bit: number): boolean; _requestPause(intent: 'manual' | 'system'): void;
  readonly _unsubs: (() => void)[];
}

/** 生命周期协调器。方法体自 `#region lifecycle-loop` 逐行等价搬移（`this._X` → `this._host._X`）。 */
export class LifecycleDebugCoordinator {
  constructor(private readonly _host: LifecycleDebugCoordinatorHost) {}

  /** init 前半（services 装配 + 校验；`_levelKeys` 装配行留宿主 `init` 本体）。 */
  initPre(services: GameServices): void {
    this._host._services = services;
    // `[WXG-T-295 续]` 对局 HUD 顶部避让：与主菜单 `menuAnchors` 同一套接口值/换算，
    // 只在小游戏宿主启用（harness / node 无刘海与胶囊 ⇒ 全部 0，旧版面逐字节不变）。
    const plat = services.platform;
    if (plat.isMiniGame) {
      const vp = services.viewport;
      const anchors = menuAnchors({
        safeTopDp: plat.safeAreaTop,
        capsuleBottomDp: plat.capsuleBottomDp,
        safeBottomDp: plat.safeAreaBottom,
        windowWidthDp: vp.fit.screenWidth,
        designHeight: vp.designHeight,
      });
      this._host._safeTop = anchors.st;
      setLiveSafeTop(anchors.st);
      this._host._capsuleBottom = anchors.H - anchors.btTopY;
      this._host._safeBottom = anchors.sb;
    }
    // ⛔ 供料死路径（WXG-T-136）：`_spawner.tick` 已摘除，游戏级 Rng 缓存随之移除；
    // S6 `random` 直接 attach 注入 Rng（铁律 L4；§8-4 有架构守卫）。供料复活时
    // 恢复 tick 调用即可（直接用 `services.rng`，无需重建字段）。
    // S6 的 `random` 只能抽自注入的 Rng（铁律 L4；§8-4 有架构守卫）。
    this._host._powerups.attach(services.rng);
    // 好友榜（ADR-0035 S-3/S-5）：宿主有能力才订阅；Node / web / 旧宿主传 null ⇒ 打开落 unsupported。
    this._host._openDataProvider = services.openData ?? null;
    this._host._rankPanel.attach(this._host._openDataProvider);

    // Preserve an unreadable document before SaveManager discards it — best effort.
    // 影子沙箱（ADR-0038 DEC-2-1）：拿到的是**影子私有内存 storage**（不传真实键、
    // 不共享真实 storage）⇒ 读写不出实例；`_persistProgress` 另有短路（DEC-2-2）。
    preserveCorruptBackup(services.storage, this._host._saveKey);

    this._host._save = new SaveManager<BeadsSave>(services.storage, {
      key: this._host._saveKey,
      version: SAVE_VERSION,
      defaults: defaultBeadsSave,
      // v1→v2（WXG-T-088 可访问性开关）：只升版本号，新字段交由 normalizeSettings
      // 逐字段降级——不注册则 SaveManager 会把旧档判为待迁移而重置丢进度。
      // v4→v5（ADR-0034 **DEC-4**）同一判例形状：**只做版本标记**，⛔ 不在迁移里做 uid
      // 换算（`Migration` 签名拿不到关表轴），真正的对位换算住 `normalizeBeadsSave`。
      // **S-7 改严**：链 = `BEADS_MIGRATIONS`（单一真源，每级返回 n+1）；此前四条都返回
      // `SAVE_VERSION` ⇒ 一条跳到底、后续迁移被静默跳过（ADR §6 S-7 / M-13）。
      migrations: BEADS_MIGRATIONS,
    });

    // D-03：崩溃恢复档是**另键** sidecar（提案 §5 方案 A）——S8 的键 / version /
    // `normalizeBeadsSave` 零改动，`save-schema.ts` 一字未动。
    // 影子沙箱只拿到内存 storage ⇒ 读写不出实例（DEC-2 零副作用清单）。
    this._host._crashIO.attach(services.storage);

    // BOOT static validation of every level: broken data must fail at boot,
    // never mid-run (core-loop §2.1 — no entering PLAYING with bad data).
    this._host._bootErrors = [];
    for (const level of this._host._levels) {
      for (const error of validateBeadsLevel(level)) {
        this._host._bootErrors.push(error);
      }
    }

  }

  /** init 后半（存档注水 + 订阅装配 + 开局路由）。 */
  initLoad(): void {
    const loaded = this._host._save!.load();
    const normalized = normalizeBeadsSave(loaded.data, this._host._levels.length, this._host._levelKeys);
    // `toBeadsSavePatch`：框架 `patch` 浅合并不删键 ⇒ 旧位置型数组需显式置 undefined 才能
    // 从档里物理消失（DEC-1「⛔ 双轨并存」的执行腿；写档频次不变，仍只下一次）。
    this._host._save!.patch(toBeadsSavePatch(normalized.save, normalized.staleKeys));
    if (normalized.changed || loaded.wasReset) this._host._save!.save();

    this._host._sprintBestScore = normalized.save.sprintBestScore;
    this._host._sprintBestStage = normalized.save.sprintBestStage;
    // 身份账镜像注水（uid 星账字面量受静态门约束 ⇒ 换算腿留宿主 `_hydrateLedgerMirrors`）。
    this._host._hydrateLedgerMirrors(normalized.save);
    // 两根进度指针的身份 → 下标镜像（S-2b：这是**唯一**换算处，DEC-3）。
    this._host._maxUnlockedIndex = normalized.maxUnlockedIndex;
    this._host._lastPlayedIndex = normalized.lastPlayedIndex;
    // 十个设置值整对象装载（非法值已由 `normalizeSettings` 逐字段降级为默认）；
    // 同批换皮肤 tokens 引用、按 bgm 静音态启停背景乐。
    this._host._settings.load(normalized.save.settings);

    this._host._subscribe();
    this._host._boot();
  }

  update(dt: number): void {
    if (!this._host._services) return;
    this._host._frameSeq += 1;
    // `[WXG-T-1351]` 确定性运行钟（随 update 累加；⛔ Date.now()）。
    this._host._runClockMs += Math.max(0, dt) * 1000;
    // ── 输入段（相位无关，WXG-T-100 / BD-34）────────────────────────────────
    // `InputRouter.handleTap` 的相位路由表已写全四相位（`input-control §2.3 状态门禁`：
    // PAUSED 仅暂停面板按钮；LEVEL_CLEAR / GAME_OVER / FINISH 仅各自面板按钮；
    // BOOT 全部忽略），此前唯一缺口是 `InputRouter.readFrame()` 只被 `_stepPlaying()` 调用
    // ⇒ 面板四相位收不到真链点击、面板按钮沦为空壳（真人永久卡死在暂停面板）。
    // 读输入必须**先于** `machine.update()`：帧内序为
    //   输入（段内序：状态指令 → 玩法事件）→ 连击窗 → 供料 → 计时
    // （`core-loop §2.2.2` / `pause-settings §6`）；放到 `machine.update()` 之后
    // 会把输入挤到计时之后，破坏该序。热路径零分配：`InputRouter.readFrame` 只写复用指针。
    this._host._input.readFrame();
    this._host._pressedButton = this._host._controls.pressedButton();
    this._host._machine.update(dt);
    // `[WXG-T-1148]` 相机手势步进（惯性滑行 Gliding 推进 + pan 速度采样排空）：紧随输入段，
    // 与非 playing 相位自守（面板期间清速，防回 playing 后无人驾驶起飞）。
    this._host._board.step(dt);
    // G2′ 相 B 到点动手：**先于**面板与表现层步进，因为本步会写棋盘并可能达成过关
    // （`cleared-priority`，core-loop §2.2.2 ⇒ 完成判定排在同一帧的事件之后）。
    this._host._solverFx.step(dt);
    this._host._fx.stepLandings(dt); // [T-244] 组落座 + 托盘进珠：表现层（非 PLAYING 作废）
    // Panel animation is presentation, not gameplay: it keeps running while the
    // world is frozen so the enter/exit ramp never stalls (ux-spec §5).
    this._host._panel.update(dt * 1000);
    this._host._clearPanel.update(dt * 1000); // 结算面板同理：退出淡出要在离开 LEVEL_CLEAR 后跑完
    this._host._finishPanel.update(dt * 1000); // 通关画面同理
    this._host._sprintSettle.update(dt * 1000); // 冲刺结算面板同理
    this._host._rankPanel.update(dt * 1000); // 好友榜面板：表现层，不随相位冻结
    this._host._failModal.update(dt * 1000); // `[WXG-T-1222]` 包 3：fail 弹窗 Q 弹时钟（表现层）
    this._host._buyConfirmModal.update(dt * 1000); // `[WXG-T-1222]` 包 3：购买确认 Q 弹时钟（表现层）
    this._host._fx.stepPresentation(dt, this._host._solverFx.active); // 连击 / 脉冲 / 抬起 / 反馈计时（表现层，不冻结）
    // `[WXG-T-994]` 轻提示 TTL（表现层，不冻结；0 = 常驻提示，等待既有清点）。
    if (this._host._powerupHint !== '') {
      this._host._hintElapsedMs += dt * 1000;
    }
    if (this._host._hintTtlMs > 0) {
      this._host._hintTtlMs = Math.max(0, this._host._hintTtlMs - dt * 1000);
      if (this._host._hintTtlMs === 0) {
        this._host._powerupHint = '';
        this._host._hintElapsedMs = 0;
        this._host._hintTotalMs = 0;
      }
    }
    // `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 智能续选延迟腿：待本批飞行/落座收尾后软切入；
    // 离开 playing ⇒ 立即清空挂起槽（spec §3.4 取消护栏）。
    if (this._host._smartMs > 0) {
      if (this._host._machine.current !== 'playing') this._host._cancelSmartSelect();
      else {
        this._host._smartMs -= dt * 1000;
        if (this._host._smartMs <= 0) this._host._runSmartSelect();
      }
    }
    // `[WXG-T-1173]` 离开 playing（暂停 / 面板 / 过关 / 失败）⇒ 闲置提示全清（spec §3.2：
    // 环清、累加器归零、间隔回 10 秒、避开位图清零）。守卫先行 ⇒ 稳态帧零开销。
    if (this._host._machine.current !== 'playing') {
      if (this._host._idleHintCount > 0 || this._host._idleMs > 0 || this._host._idleAvoidMask !== 0) {
        this._host._resetIdleHint();
      }
      // [WXG-T-1205 · spec §3.6] 离开 playing ⇒ 选中停顿态一并归零（定位脉冲由
      // `FeedbackFx.stepPresentation` 的 `!playing` 腿自清）。
      if (this._host._lastSelectedKey !== 0 || this._host._selectedIdleFired || this._host._selectedIdleMs > 0) {
        this._host._resetSelectedIdle(true); // [T-Fix-02] 连键一并清（下局新锚重新计时）
      }
      // [WXG-T-1206 · beads-flow-hint-ui §3.2] 离开 playing ⇒ 寻珠冷却归零。
      this._host._locateCooldownMs = 0;
      // [WXG-T-1349] 离开 playing ⇒ 告急视觉闩锁归位（下局重新进档）。
      // [T-Fix-02 · spec §3.5] 同腿恢复 BGM 常态音量（暂停/过关/失败/退菜单均经此，幂等零开销）。
      this._host._urgentVisual = false;
      this._host._settings.setBgmDuck(false);
    }
  }

  /**
   * 性能采样（UI-24）：**渲染帧间隔**（壁钟 ms）EMA（α=0.1 ≈ 十帧平滑）。
   *
   * `[WXG-T-1108]` 旧口径吃 `update(dt)` 的入参 —— 那是**固定步长**恒 1/60，折算恒 16.7 ms
   * ⇒ 覆层 fps 恒显示 60，拖动期真掉帧根本读不出来（K-225 的「帧间隔」这一列在真机上
   * 一直是假的）。现口径由宿主在 `buildRenderModel` 里按壁钟差值喂（每个渲染 tick 一次，
   * 脏帧门只拦 `onRender`、拦不到那里）。开关关时首行早退 ⇒ 零开销。
   *
   * 关→开从 0 重起步（`setDebugInfo` 置 0）；> 250 ms 的档视为后台/挂起不采样
   * （同 `FixedStepLoop.maxFrameTime` 口径，避免回前台时把 EMA 拉爆）。
   */
  sampleDrawFrame(frameMs: number): void {
    if (!this._host._settings.values.debugInfo || !(frameMs > 0) || frameMs > 250) return;
    this._host._frameMs = this._host._frameMs === 0 ? frameMs : this._host._frameMs * 0.9 + frameMs * 0.1;
  }

  /**
   * `[WXG-T-1122]` 拖动窗口逐帧成本读取（供壳累积拖动期均值，抬手后钉在覆层三行上）。
   *
   * 两处与 `debugState` 同一口径：① 覆层关 ⇒ 返回 `null` 且**一个字段都不读**
   * （`readDrawCost()` 会打开 App 的逐帧计时分支，见 `debugState` 的告警）；
   * ② 未接线宿主 ⇒ `null`，调用方据此跳过累积（面板照旧不画那几行）。
   */
  readCostForDrag(): DrawCostReading | null {
    if (!this._host._settings.values.debugInfo) return null;
    return this._host._services?.readDrawCost?.() ?? null;
  }

  /**
   * 调试层数据投影（UI-25 / UI-50）：文案与开关的**唯一出处**，由 `UiRoot` 的宿主
   * 实现逐帧调用（旧的 `drawDebugLayer` 直调已在 UI-50 退役）。写入调用方对象并返回，
   * 热路径零分配。
   */
  debugState(out: UiDebugState, onMenu = false): UiDebugState {
    const s = this._host._snapshot;
    out.enabled = this._host._settings.values.debugInfo;
    // `[WXG-T-1120]` 数值段**降频**投影（覆层自身 5.7ms 的根因，见 `PERF_UI_REFRESH_FRAMES`）：
    // 覆层关 ⇒ 每帧都清 0（必须立刻归零，不能等窗口）；覆层开 ⇒ 每 N 帧才采纳一次 EMA。
    // 窗口内复用同一批数字 ⇒ 覆层拼出的字符串逐字不变 ⇒ 池化 label 脏门全命中（0 次重排）。
    const refresh = out.enabled && this._host._uiTick++ % PERF_UI_REFRESH_FRAMES === 0;
    if (refresh) {
      out.frameMs = this._host._frameMs;
      // `[WXG-T-1110]` 绘制成本由 App 在 `onRender` 里量（游戏量不到宿主几何重建那段）；
      // 读的是**上一渲染帧**的 EMA —— 覆层晚一帧不影响判定，但能直接分开「帧变慢」
      // 与「我们画得慢」。未接线 / 首帧前 ⇒ drawMs = 0，覆层不出这一行。
      // ⚠ **必须只在覆层开着时才读**：`readDrawCost()` 会打开 App 的逐帧计时/计数分支，
      //   release 路径读一次就关不回去了（关掉的腿走下面的清零分支，一个字段都不读）。
      const cost = this._host._services?.readDrawCost?.();
      out.drawMs = cost ? cost.drawMs : 0;
      out.paintCalls = cost ? cost.paintCalls : 0;
      out.commands = cost ? cost.commands : 0;
      // `[WXG-T-1111]` 逐字段拷进复用对象（零分配）；宿主未回投时清成全 0。
      const b = out.breakdown;
      const src = cost?.breakdown;
      b.vectorMs = src ? src.vectorMs : 0;
      b.blitMs = src ? src.blitMs : 0;
      b.textMs = src ? src.textMs : 0;
      b.scopeMs = src ? src.scopeMs : 0;
      b.vectorCalls = src ? src.vectorCalls : 0;
      b.blitCalls = src ? src.blitCalls : 0;
      b.textCalls = src ? src.textCalls : 0;
      // `[WXG-T-1113]` tick 段 / 引擎渲染段 EMA（未接线 / 未量过时为 0，覆层不画探针行）。
      out.tickMs = cost ? cost.tickMs : 0;
      out.engineDrawMs = cost ? cost.engineDrawMs : 0;
      // `[WXG-T-1114]` 帧间空档 EMA（GPU/present 反压 / 调度推迟的指纹）。
      out.idleMs = cost ? cost.idleMs : 0;
    } else if (!out.enabled) {
      out.frameMs = 0;
      out.drawMs = 0;
      out.paintCalls = 0;
      out.commands = 0;
      out.tickMs = 0;
      out.engineDrawMs = 0;
      out.idleMs = 0;
      const b = out.breakdown;
      b.vectorMs = 0; b.blitMs = 0; b.textMs = 0; b.scopeMs = 0;
      b.vectorCalls = 0; b.blitCalls = 0; b.textCalls = 0;
    }
    out.phase = onMenu ? 'menu' : s.phase;
    out.level = onMenu ? '' : s.mode === 'sprint' ? '冲刺' : s.mode === 'zen' ? `禅L${s.levelIndex + 1}` : `L${s.levelIndex + 1}`;
    // [WXG-T-1101] 权威盘面珠数：数变 ⇒ 查逻辑/守恒；数不变但视觉缺珠 ⇒ 查渲染/宿主载体（K-095/K-216）。
    out.detail = onMenu ? '' : `pitch ${s.gridPitch.toFixed(1)} · LOD ${s.beadLodLayers} · beads ${this._host._grid.filledCount}`;
    // `[WXG-T-1116]` 展开态随帧投影；tap 命中矩形要与绘制同行数 ⇒ 顺带记下行是否存在标记。
    out.expanded = this._host._debugExpanded;
    // `[WXG-T-1119]` 归因 chip 的选中态（chip 行随 `expanded` 一起出现；关覆层时清零）。
    out.debugFlags = out.enabled ? this._host._debugFlags : 0;
    this._host._dbgSegmented = out.enabled && out.drawMs > 0
      && out.breakdown.vectorMs + out.breakdown.blitMs + out.breakdown.textMs + out.breakdown.scopeMs > 0;
    this._host._dbgProbed = out.enabled && (out.tickMs > 0 || out.engineDrawMs > 0);
    return out;
  }

  /**
   * 通用悬浮提示投影（`UiRoot` 置顶容器消费）：写入调用方复用写槽，零分配。
   */
  toastState(out: UiToastState): UiToastState {
    out.text = this._host._powerupHint;
    out.tone = this._host._hintTone;
    out.largeText = this._host._settings.values.largeText;
    if (this._host._powerupHint === '') {
      out.alpha = 0;
      out.dy = 0;
      return out;
    }
    const reduce = this._host._settings.values.reduceMotion;
    const enterT = this._host._hintElapsedMs >= 180 ? 1 : this._host._hintElapsedMs / 180;
    const exitT = this._host._hintTotalMs > 0 && this._host._hintTtlMs < 220 ? Math.max(0, this._host._hintTtlMs / 220) : 1;
    out.alpha = enterT < exitT ? enterT : exitT;
    out.dy = reduce ? 0 : -6 * (1 - enterT) * (1 - enterT);
    return out;
  }

  /**
   * `[WXG-T-1116]` 调试面板点击：开关关 ⇒ 不判定（返回 false，零开销）；面板矩形内
   * ⇒ 切换展开/收起并**吞掉**本次点击（调用方不得再派发）。命中矩形与绘制同源
   * （`perfPanelHit`，行数公式同一出处）⇒ 「画在哪、点哪生效」永不脱节。
   */
  tapDebugPanel(x: number, y: number): boolean {
    if (!this._host._settings.values.debugInfo) return false;
    const designH = liveDesignHeight();
    if (!perfPanelHit(x, y, designH, this._host._dbgSegmented, this._host._dbgProbed, this._host._debugExpanded)) return false;
    // `[WXG-T-1119]` 展开态最下一行是 4 个归因 chip：命中即翻转该位并吞掉点击（面板保持展开）。
    if (this._host._debugExpanded) {
        const chip = dbgChipAt(x, y, designH, this._host._dbgSegmented, this._host._dbgProbed);
        if (chip >= 0) return this._host.toggleDebugFlag(DBG_CHIP_BITS[chip]!);
    }
    this._host._debugExpanded = !this._host._debugExpanded;
    return true;
  }

  /**
   * App moved to the background (WeChat `onHide`). PLAYING → PAUSED as a
   * system pause; already-PAUSED (manual gear) stays put — no re-enter,
   * no second `game:paused`. D-03 crash snapshot will hook this path and
   * must still run when already paused (see `design/proposals/in-level-snapshot.md`).
   */
  onPause(): void {
    this._host._requestPause('system');
    // D-03（WXG-T-059）：写崩溃快照。**必须在 `_requestPause` 之后**——那时 phase 已是
    // PAUSED、倒计时已冻结；而「手动暂停后再 onHide」时 `_requestPause` 会早退，
    // 写盘仍必须执行（提案 §3：已 PAUSED 的 hide 也要覆盖写）。
    this._host._crashIO.write();
  }

  /**
   * 壳层冷启查询：是否存在有效局内崩溃快照（不装配、不改态；坏档/过期自动清）。
   */
  peekCrashSnapshot(): CrashSnapshot | null {
    return this._host._crashIO.peek();
  }

  /**
   * 壳层确认「继续上一局」：从崩溃快照装配局内态（不重复扣心）。
   * `autoPlay = true` 时直接进入 `'playing'`（不再二次弹出暂停弹窗）；缺省 `false` 停在 `'paused'`。
   */
  restoreCrashSnapshot(autoPlay = false): boolean {
    const ok = this._host._crashIO.restore();
    if (ok && autoPlay && this._host._machine.current === 'paused') {
      this._host._machine.reset('playing');
    }
    return ok;
  }

  /**
   * 壳层选择「放弃残局」：清除崩溃快照。
   */
  discardCrashSnapshot(): void {
    this._host._crashIO.clear();
  }

  /**
   * App returned to the foreground (WeChat `onShow`).
   *
   * Pause-settings §6: panel buttons are the **only** exit from PAUSED.
   * Both system hide and manual gear therefore stay on the pause panel
   * until the player taps 继续. `App` still calls `loop.reset()` then
   * this hook — we do not split that framework wiring.
   */
  onResume(): void {
    // State-machine no-op by design (WXG-T-055 D-04).
  }

  dispose(): void {
    for (const unsub of this._host._unsubs) unsub();
    this._host._unsubs.length = 0;
    this._host._rankPanel.detach();
    this._host._openDataProvider = null;
    this._host._save?.flush();
    this._host._services = null;
  }
}
