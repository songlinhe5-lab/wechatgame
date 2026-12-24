/**
 * 逐帧步进与闲置/寻珠提示协调（协作模块）—— 自 `beads-game.ts` `#region step-loops-hints`
 * 抽出（Wave C5-R2b · WXG-T-1390，pure-refactor）：PLAYING 心跳（冻结腿 / 连击窗 / 时钟 / 告急
 * 迟滞）、闲置提示状态机、错点盲点计数、定位脉冲出口、布局折叠与 tap 总线分派。权威状态仍留
 * 宿主，经 `StepHintCoordinatorHost` 单向注入（getter 惰性回指）；跨协调器交互一律经宿主回调。
 */
import { gridLayoutFor, type GridLayout } from '../../config/tuning/board-camera.js';
import { HOURGLASS_THAW_WARN_S, type AllPowerupType } from '../../config/tuning/gameplay-powerups.js';
import type { BeadsTuning } from '../../config/tuning/gameplay-scoring.js';
import { DESIGN_W, PUZZLE_BAND } from '../../config/tuning/layout.js';
import { SELECT_LIFT_MS } from '../../config/tuning/motion-feedback.js';
import { ERROR_HINT_BLIND_STREAK, ERROR_HINT_WRONG_STREAK, LOCATE_AUTO_SUPPRESS_GAP_MS, LOCATE_FIRST_SELECT_MS, LOCATE_SELECTED_REPEAT_MS, URGENT_VISUAL_HYSTERESIS_S, visualUrgentThresholdSec } from '../../config/tuning/motion-flight.js';
import { nextBeadLod } from '../../config/tuning/motion-wave.js';

import type { BeadsLevelRaw } from '../../config/levels.js';
import type { BeadGrid } from '../../entities/grid.js';
import type { Tray } from '../../entities/tray.js';
import { hitBuyConfirm } from '../../systems/buy-confirm-panel.js';
import { pickActiveLocateTarget, pickBestNextHint, pickIdleHints, type IdleHintPick, type LocateTarget } from '../../systems/idle-hint.js';
import { canTriggerErrorHint, isVoidTapBeyondGuardBand, type RunFlowModifiers } from '../../systems/flow-modifiers.js';
import type { InRunGuideName } from '../../systems/progressive-unlock.js';
import type { ApprenticeRank } from '../../systems/apprentice-track.js';
import type { SprintTracker } from '../../systems/sprint.js';
import type { GameTimer } from '../../systems/timer.js';
import { hitTrayPanel, hitTraySlot } from './hit-test.js';
import type { BoardCameraController } from './board-camera-controller.js';
import type { BoardTapRouter, BoardAnchor } from './board-tap-router.js';
import type { HudRouter } from './hud-router.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { GameSettings } from './game-settings.js';
import type { RankPanel } from '../../systems/rank-panel.js';
import type { BeadsEvents } from '../beads-game-types.js';
import type { BeadsPhase, GameMode } from '../state.js';

/** 主类装配给步进/提示协调器的宿主面（只读经 getter 惰性回指，写口与回调单点委派；真源一律在宿主）。 */
export interface StepHintCoordinatorHost {
  readonly phase: BeadsPhase; readonly tray: Tray; readonly fx: FeedbackFx; readonly grid: BeadGrid;
  layout: GridLayout; readonly board: BoardCameraController; readonly settings: GameSettings;
  readonly locateScratch: LocateTarget; readonly idlePicks: IdleHintPick[]; readonly flowModifiers: RunFlowModifiers;
  readonly levels: readonly BeadsLevelRaw[]; readonly levelIndex: number; readonly mode: GameMode;
  readonly tuning: BeadsTuning; readonly timer: GameTimer; readonly sprint: SprintTracker;
  readonly placeStreak: number; readonly boardTaps: BoardTapRouter;
  readonly hud: HudRouter; readonly rankPanel: RankPanel; readonly pendingBuy: AllPowerupType | null;
  readonly assist: 'off' | 'bot'; readonly apprenticeRank: ApprenticeRank; readonly hourglassInventoryCount: number;
  readonly runClockMs: number; readonly lastValidActionMs: number; readonly onboardingEnabled: boolean; readonly onboardDone: boolean;
  readonly panelHit: ((phase: BeadsPhase, x: number, y: number) => boolean) | null;
  boardSelected: BoardAnchor | null; idleHintCount: number; idleMs: number; idleAvoidMask: number;
  idleNeedMs: number; lastSelectedKey: number; selectedIdleMs: number; selectedIdleFired: boolean;
  wrongStreak: number; blindStreak: number; lastAnyHintMs: number; urgentVisual: boolean;
  openingHintMs: number; freezeRemainingSec: number; freezeTotalSec: number; freezeThawWarned: boolean;
  castFreezeRemainingSec: number; clockArmed: boolean; playingMs: number; locateCooldownMs: number;
  placeWindow: number; lastLayoutZoom: number; beadLod: boolean; consumedTap: boolean; clearPanelPending: boolean;
  transitionTo(phase: BeadsPhase): void; emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  breakPlaceCombo(reason: 'wrong' | 'timeout'): void; tryShowInRunGuide(id: InRunGuideName | number): void;
  dismissInRunGuide(): void; trayDrawRows(): number; hitGridCell(x: number, y: number): { row: number; col: number } | null;
  takeOverFromBot(): boolean; watchPowerupAd(): boolean; confirmPowerupBuy(): boolean; cancelPowerupBuy(): void;
  buyConfirmAdUsable(): boolean;
  tapDebugPanel(x: number, y: number): boolean; routePanelTap(phase: BeadsPhase, x: number, y: number): boolean;
  openClearPanel(): void;
  // 跨协调器（board-interaction 域）腿（⛔ 同级互引，一律经宿主回调）。
  selectTraySlot(slot: number, soft?: boolean): boolean; selectBoardBead(row: number, col: number, soft?: boolean): boolean;
  retrieveSelectedGroup(): boolean; triggerTrayFullAlert(): void; focusLocateCellIfZoomedOut(row: number, col: number): void;
}

/** 步进/提示协调器。方法序与拆分前 `#region step-loops-hints` 逐字一致。 */
export class StepHintCoordinator {
  constructor(private readonly _host: StepHintCoordinatorHost) {}

  /** One PLAYING frame: combo window → countdown (input is read in `update()`). The feed segment is dead (v2.0). */
  _stepPlaying(dt: number): void {
    // 输入段已在 `update()` 头部落下（相位无关，WXG-T-100 / BD-34）。此守卫保留
    // 原语义——「读输入后若已离开 PLAYING（放置/阶段完成可在输入段内切相位：
    // cleared-priority / C8 stage-first）⇒ 本帧不再跑供料 / 连击窗 / 倒计时」。
    // 上提后该语义由**调用点**结构性地保证：`InputRouter.readFrame()` 若切走相位，
    // `machine.update()` 会直接派发新相位的 `onUpdate` ⇒ 本函数根本不会被调用。
    // 保留显式守卫作为该语义的锚点，并防未来新增调用点（如直接从别处驱动）时静默破约。
    if (this._host.phase !== 'playing') return;

    // EP15-S3：有效对局时间轴（不含暂停 / 后台）。录像 `step` 的唯一时基；
    // 命令在输入段（本函数之前）落 stamp ⇒ 与重演「注事件 → 步进」同序。
    this._host.playingMs += Math.max(0, dt) * 1000;

    // `[WXG-T-1356 · spec §2.4-2]` 冻结腿（标量零分配）：I-3 沙漏冻结从主钟占秒
    // 并累加 `_freezeTotalSec`（保命不判负；结算双补偿真源 = Σ 占秒，逐帧拆分保
    // 同真实总耗时局输入恒等）；I-5 演出短冻结只停连击衰减与倒计时显示
    //（⛔ 不停主钟、⛔ 不进 `_freezeTotalSec` ⇒ 无需判星补偿）。
    const stepDt = Math.max(0, dt);
    let clockDt = stepDt;
    // `[WXG-T-1356 · T-Fix-02]` 冻结腿与主钟腿同闸 `_clockArmed`（首次有效操作前不推进
    // 时钟，WXG-T-1081）：未起跑时发沙漏 ⇒ ⛔ 提前空耗并白记 `_freezeTotalSec`。
    if (this._host.clockArmed && this._host.freezeRemainingSec > 0) {
      const held = Math.min(stepDt, this._host.freezeRemainingSec);
      this._host.freezeRemainingSec -= held;
      this._host.freezeTotalSec += held;
      clockDt -= held;
      if (this._host.freezeRemainingSec <= HOURGLASS_THAW_WARN_S && !this._host.freezeThawWarned) {
        this._host.freezeThawWarned = true;
        this._host.emit('hourglass:thaw-warn', { remainingSec: this._host.freezeRemainingSec });
      }
    }
    let comboDt = stepDt;
    if (this._host.castFreezeRemainingSec > 0) {
      const castHeld = Math.min(stepDt, this._host.castFreezeRemainingSec);
      this._host.castFreezeRemainingSec -= castHeld;
      comboDt = stepDt - castHeld;
    }

    // Combo window (sprint only): placement already reset the window this
    // frame, so a same-frame placement never times out (score-combo §6).
    if (this._host.mode === 'sprint') {
      const broke = this._host.sprint.windowTick(comboDt);
      if (broke) this._host.emit('combo:break', { reason: broke });
    } else if (this._host.placeStreak > 0) {
      // [WXG-T-434] 归位连击窗口（普通模式）：同 `COMBO_WINDOW_S`、同「同帧落子先重置窗口」
      // 判例 ⇒ 同帧落子永不会被本帧 tick 判超时。超窗 = `timeout` 断连。
      this._host.placeWindow = Math.max(0, this._host.placeWindow - comboDt);
      if (this._host.placeWindow <= 0) this._host.breakPlaceCombo('timeout');
    }

    // `[WXG-T-1173]` 闲置选珠提示时钟（spec §3.2）：只在无选中且无冻结源时累加。
    this._stepIdleHint(dt);

    // `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 寻珠钮冷却步进（仅 playing 递减；ms 标量零分配）。
    if (this._host.locateCooldownMs > 0) {
      this._host.locateCooldownMs = Math.max(0, this._host.locateCooldownMs - Math.max(0, dt) * 1000);
    }

    // `[WXG-T-1349 · spec §3.4]` 告急视觉迟滞防抖（仅 playing；阈值 = clamp(round(total*0.10),
    // 10, 20)：进入 `remaining <= T_vis`、退出 `remaining > T_vis + 2` ⇒ 加时跳档不闪烁）。
    // 标量比较零分配；BGM 退让/收官音阶联动腿归 SubTask 3.2。
    if (this._host.phase === 'playing') {
      if (this._host.mode === 'zen') {
        // `[T-Fix-02 · spec §3.4/§3.5]` 禅意局无倒计时（永不误入告急档）⇒ 闩锁与 BGM 退让恒关，
        // ⛔ 读 `_timer.remaining` 进迟滞判据（会污染 `hint_triggered.urgent`）。
        this._host.urgentVisual = false;
        this._host.settings.setBgmDuck(false);
      } else {
        const urgentVisT = visualUrgentThresholdSec(this._host.timer.total);
        if (this._host.urgentVisual) {
          if (this._host.timer.remaining > urgentVisT + URGENT_VISUAL_HYSTERESIS_S) this._host.urgentVisual = false;
        } else if (this._host.timer.remaining <= urgentVisT) {
          this._host.urgentVisual = true;
          // `[WXG-T-1359 · spec §2.4]` 首次倒计时告急且持有沙漏库存 ⇒ 沙漏急救引导。
          if (this._host.hourglassInventoryCount > 0) this._host.tryShowInRunGuide('urgent_with_hourglass');
        }
        // `[WXG-T-1349 · spec §3.5]` 告急声景联动：`setBgmDuck` 幂等（翻档才重放），
        // 收官音阶 `+1` 档由全盘未归位数幂等标量赋值（非每帧新建）。
        this._host.settings.setBgmDuck(this._host.urgentVisual);
        this._host.fx.setEndgameAudio(this._unplacedTotal());
      }
    }

    // `[WXG-T-1349 · spec §3.6]` S12 `定心印` 开局提示倒计时（`-1` = 未启用/已撤；
    // 首次有效落点腿 `_settleIdleTap` 即撤）。到点轻亮一次可动错位珠，⛔ 不软选抢锚。
    if (this._host.openingHintMs > 0) {
      this._host.openingHintMs -= Math.max(0, dt) * 1000;
      if (this._host.openingHintMs <= 0) {
        this._host.openingHintMs = -1;
        this._lightMisplaced(2);
      }
    }

    // ⛔ 供料段（v2.0 定时供料关停，WXG-T-136 / 用户 2026-09-16 裁定案 A）：
    // 错位珠是珠子唯一供给，托盘为纯解谜缓冲（tray-spawner v2.0 §2.2 全节作废、
    // core-loop §2.2.2「供料段恒空」）⇒ PLAYING 心跳里本段**恒空**。`tray:spawned`
    // 与 `tray:full` 随之零发射（systems-index v1.22 §4 作废标注）。死路径保留：
    // `Spawner` 类 / `Tray.spawnInto` / `giveTrayBead()` 调试钩子与快照字段不动，
    // 供料复活（需走 tray-spawner §6 变更 + 主理人确认）时恢复本段即可。
    // S6 `noteSpawned` 镜像（§2.4）同步失去主循环喂入口，仅为死路径/快照恢复保留。

    // `[WXG-T-1081]` 首次有效操作前**不推进时钟**（用户令）。未起跑时连 `timer:tick` 都不发，
    // 避免 HUD 出现「秒数在跳但没动棋子」的错觉。
    // `[WXG-T-1189]` 禅意局永不推进倒计时（零 `timer:tick` / `timer:urgent` / 超时失败）。
    if (this._host.mode !== 'zen' && this._host.clockArmed) {
      const tick = this._host.timer.tick(clockDt);
      if (tick.displayTick !== null) this._host.emit('timer:tick', { remaining: tick.displayTick });
      if (tick.urgent !== null) this._host.emit('timer:urgent', { remaining: tick.urgent });
      if (tick.expired) {
        this._host.transitionTo('game-over');
      }
    }
  }

  /**
   * `[WXG-T-1173]` 闲置提示时钟步进（spec §3.2；只在 playing 被调）。
   * 选中（含智能续选）⇒ 全清回本局 `modifiers.idleDelayMs` 档；飞行/扫光/烫熨/首关引导 ⇒ 冻结不归零；
   * 锁存期不再累加；越阈值帧调一次 `pickIdleHints` 并锁存（⛔ 平移不重跑）。
   * `[WXG-T-1205 · spec §3.6]` 选中态新增防卡壳兜底（单次定位脉冲，不推镜头/
   * 不发声）；无选中残局少量错位珠首轮加速。
   * `[WXG-T-1349 · spec §3.1/§3.6]` 三项阈值与残局判据一律改读本局心流修饰器（钳位后生效）；
   * 残局口径统一 = 盘面错位 + 托盘持豆；**废除 20s 退避**（点空只并色避开，不再改档）。
   * `[WXG-T-1319 修订]` 取消两级渐强：默认档到点直接出强档蓝环（α 0.85）。
   */
  _stepIdleHint(dt: number): void {
    if (this._host.boardSelected !== null || this._host.tray.selectedSlot >= 0) {
      // 出现选中：只在有现场时清（稳态帧零开销）。
      if (this._host.idleHintCount > 0 || this._host.idleMs > 0 || this._host.idleAvoidMask !== 0) {
        this._resetIdleHint();
      }
      // [WXG-T-1205 · spec §3.6] 选中键变化 ⇒ 重新计时（换选 / 新锚 / 软预选都算新操作）。
      const traySel = this._host.tray.selectedSlot >= 0;
      const key = traySel
        ? this._host.tray.selectedColor
        : (1 << 16) | (this._host.boardSelected!.row << 8) | this._host.boardSelected!.col;
      if (key !== this._host.lastSelectedKey) {
        this._host.lastSelectedKey = key;
        this._resetSelectedIdle(); // [WXG-T-1349 · spec §3.6] 新操作 ⇒ 错连/盲点计数一并清零
      }
      if (
        this._host.fx.hasActiveFlights
        || this._host.fx.isColorWaveActive
        || this._host.fx.waveActive
        || this._isOnboardingActive()
      ) {
        return; // 冻结：累加器原样保留（同无选中判例），结束后接着加。
      }
      // `[WXG-T-1424 · D2=C]` 定位提示体系整体关闭（locateEnabled=false）⇒ 不出选中态自动脉冲。
      if (!this._host.flowModifiers.locateEnabled) return;
      // `[WXG-T-1424 · D2=C / hint-feedback-ux-spec §2]` 首次选中后 ≤2s 展示一次定位脉冲；
      // 连续无有效落子每 3s 重复；同色顺畅操作（距上次有效操作 <1.5s）抑制自动脉冲。
      const needMs = this._host.selectedIdleFired
        ? LOCATE_SELECTED_REPEAT_MS
        : Math.min(this._host.flowModifiers.selectedIdleDelayMs, LOCATE_FIRST_SELECT_MS);
      this._host.selectedIdleMs += Math.max(0, dt) * 1000;
      if (this._host.selectedIdleMs < needMs) return;
      // 本轮到点：无论是否命中/被抑制都只尝试一次并重新计时（避免逐帧重扫）。
      this._host.selectedIdleMs = 0;
      this._host.selectedIdleFired = true;
      if (this._host.runClockMs - this._host.lastValidActionMs < LOCATE_AUTO_SUPPRESS_GAP_MS) return;
      const color = traySel ? this._host.tray.selectedColor : this._host.boardSelected!.color;
      const bandCx = DESIGN_W / 2;
      const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
      if (pickActiveLocateTarget(this._host.grid, this._host.tray, color, bandCx, bandCy, this._host.layout, this._host.locateScratch)) {
        const t = this._host.locateScratch;
        // `[WXG-T-1349 · spec §3.4]` 兜底腿 source=2（idle），kind 按目标类型（1=空格 2=挡路豆）。
        // 不推镜头、不发声、不写存档。
        this._armLocateHint(t.row, t.col, color, 2, t.kind === 'empty' ? 1 : 2);
      }
      return;
    }
    // [WXG-T-1205 · spec §3.6] 选中态离场（成功落子/取回锚清空的第一帧）⇒ 归零。
    if (this._host.lastSelectedKey !== 0 || this._host.selectedIdleFired || this._host.selectedIdleMs > 0) {
      this._resetSelectedIdle(true); // [T-Fix-02] 锚已不在 ⇒ 连键一并清
    }
    if (
      this._host.fx.hasActiveFlights
      || this._host.fx.isColorWaveActive
      || this._host.fx.waveActive
      || this._isOnboardingActive()
    ) {
      return; // 冻结：累加器与锁存组原样保留，结束后接着加。
    }
    if (this._host.idleHintCount > 0) return; // 锁存期间不再累加，等本轮被点掉。
    this._host.idleMs += Math.max(0, dt) * 1000;
    // `[WXG-T-1349 · spec §3.6]` 残局加速改读修饰器（默认 6 颗 / 3.5s，0 阶 4 颗 / 8s），
    // 口径 = 盘面错位 + 托盘持豆；废退避后点空不再改档 ⇒ 加速仍生效。
    const mods = this._host.flowModifiers;
    const unplaced = this._unplacedTotal();
    const need =
      unplaced > 0 && unplaced <= mods.idleEndgameMaxUnplaced
        ? mods.idleEndgameDelayMs
        : this._host.idleNeedMs;
    if (this._host.idleMs < need) return;
    // 越过当前间隔帧：调一次并锁存；无可提示组 ⇒ 累加器归零按间隔重试（不逐帧连成组）。
    this._host.idleHintCount = pickIdleHints(this._host.grid, this._host.tray, this._host.idleAvoidMask, this._host.idlePicks);
    if (this._host.idleHintCount > 0) this._host.lastAnyHintMs = this._host.runClockMs; // `[WXG-T-1351]` 兜底弹环刷新
    this._host.idleMs = 0;
  }

  /** `[WXG-T-1173]` 全清（spec §3.2 离开 playing / 出现选中）：环清、累加归零、间隔回本局默认档、避开位图清零。 */
  _resetIdleHint(): void {
    this._host.idleHintCount = 0;
    this._host.idleMs = 0;
    this._host.idleNeedMs = this._host.flowModifiers.idleDelayMs;
    this._host.idleAvoidMask = 0;
  }

  /**
   * `[WXG-T-1205 · T-Fix-02 · spec §3.6]` 选中停顿态复位：成功落子 / 取回 / 直填 ⇒
   * 计时与单次旗归零——同色残余锚保留（键不变）时也**重新计时**，防「刚落子 0.3s
   * 误弹脉冲」与「已触发过一次 ⇒ 残余组永久失去 4.5s 兜底」。
   * `resetKey` = 换关 / 离开 playing ⇒ 连选中键一并清（下个新锚必走「新操作」腿）。
   */
  _resetSelectedIdle(resetKey = false): void {
    this._host.selectedIdleMs = 0;
    this._host.selectedIdleFired = false;
    // `[WXG-T-1349 · spec §3.6]` 有效选中/落子/取回 ⇒ 错连与盲点计数一并清零（废退避后的计数腿）。
    this._host.wrongStreak = 0;
    this._host.blindStreak = 0;
    if (resetKey) this._host.lastSelectedKey = 0;
  }

  /**
   * `[WXG-T-1173]` 盘面格 / 托盘点击后的分档（spec §3.3；只认这两类落点，
   * 全景 / 箭头 / 顶栏 / 平移不进）。点后有选中 ⇒ 全清回默认档；没选中 ⇒
   * 本轮颜色并入避开位图（锁存在时才并；读环后再清）。
   * `[WXG-T-1349 · spec §3.6]` **废除 20s 退避**：下一轮仍走本局 `idleDelayMs` 档。
   */
  _settleIdleTap(): void {
    // `[WXG-T-1349 · spec §3.4/§3.6]` 有效落点操作 ⇒ 清定位驻留段；`定心印` 开局提示首点即撤。
    // `[WXG-T-1359 · T-Fix-01]` 定位三拍/引导泡的消隐已前移至 `_routeTap` 派发之前（避免当帧
    // 清掉本次操作新触发的引导泡 / 新武装的主动寻珠三拍）；本函数只留驻留段与提示结算。
    this._host.fx.clearLocateHold();
    if (this._host.openingHintMs >= 0) this._host.openingHintMs = -1;
    if (this._host.boardSelected !== null || this._host.tray.selectedSlot >= 0) {
      this._resetIdleHint();
      return;
    }
    for (let i = 0; i < this._host.idleHintCount; i++) {
      const c = this._host.idlePicks[i]!.colorIdx;
      if (c >= 1 && c <= 30) this._host.idleAvoidMask |= 1 << c;
    }
    this._host.idleHintCount = 0;
    this._host.idleMs = 0;
    this._host.idleNeedMs = this._host.flowModifiers.idleDelayMs;
  }

  /**
   * `[WXG-T-1349 · spec §3.4/§3.5/§3.6]` 定位脉冲唯一出口：登记表现（三源分级 + 目标类型）
   * 并广播 `hint_triggered` 埋点（扁平基元字段经 `AnalyticsFeature` 透传）。
   * `source` 1=主动寻珠 2=兜底/轻提示 3=智能续选；`kind` 1=空格 2=挡路豆 3=错位珠。
   */
  _armLocateHint(
    row: number,
    col: number,
    colorIdx: number,
    source: 1 | 2 | 3,
    kind: 1 | 2 | 3,
    originX = 0,
    originY = 0,
  ): void {
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠（source=1）追加飞萤起点；其余源零改动。
    this._host.fx.armLocatePulse(row, col, colorIdx, source, kind, originX, originY);
    this._host.lastAnyHintMs = this._host.runClockMs; // `[WXG-T-1351]` 任意提示发射刷新
    this._host.emit('hint_triggered', {
      source,
      kind,
      mode: this._host.mode,
      levelId: this._host.levels[this._host.levelIndex]?.id ?? 0,
      remainingUnplaced: this._unplacedTotal(),
      urgent: this._host.urgentVisual,
    });
  }

  /** `[WXG-T-1349 · spec §3.4]` 残局统一口径：全盘未归位 = 盘面错位 + 托盘持豆。 */
  _unplacedTotal(): number {
    return this._host.grid.misplacedCount + this._host.tray.holdingCount;
  }

  /** `[WXG-T-1349]` 当前锚色（托盘组色优先，其次盘面锚珠色；无锚 = 0）。 */
  _anchorColor(): number {
    if (this._host.tray.selectedSlot >= 0) return this._host.tray.selectedColor;
    const a = this._host.boardSelected;
    return a ? a.color : 0;
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 选中态错色拒填计数：连 `ERROR_HINT_WRONG_STREAK` 次 ⇒ 当场
   * 轻环 1 个同色最近空格（0 空格标挡路豆；挡路且满槽无路 ⇒ 绕行指托盘可直清组）。
   * ⛔ 不推镜头、不发声、零状态写（废 20s 退避后的直给轻提示）。
   */
  _noteWrongTap(): void {
    this._host.blindStreak = 0;
    this._host.wrongStreak += 1;
    if (this._host.wrongStreak < ERROR_HINT_WRONG_STREAK) return;
    this._host.wrongStreak = 0;
    // `[WXG-T-1351 · spec §2.5 Delta-1]` 双闸门冷却未过 ⇒ 只留常规错位轻抖、不弹 `'idle'` 环。
    // 每日 / 冲刺模式屏蔽学徒阶（恒 0 阶，竞技公平）。
    const effectiveRank = this._host.mode === 'daily' || this._host.mode === 'sprint' ? 0 : this._host.apprenticeRank;
    if (
      !canTriggerErrorHint(
        this._host.runClockMs,
        this._host.lastValidActionMs,
        this._host.lastAnyHintMs,
        effectiveRank,
        this._host.flowModifiers.locateCooldownMs,
      )
    ) {
      return;
    }
    const color = this._anchorColor();
    if (color <= 0) return;
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (pickActiveLocateTarget(this._host.grid, this._host.tray, color, bandCx, bandCy, this._host.layout, this._host.locateScratch)) {
      const kind = this._host.locateScratch.kind === 'empty' ? 1 : 2;
      const row = this._host.locateScratch.row;
      const col = this._host.locateScratch.col;
      // 挡路豆 + 满槽 ⇒ 取回无路，先试全局最优下一步（spec §6：绕行指托盘可直清组）。
      if (kind === 2 && this._host.tray.freeCount === 0 && this._hintBestNext(2)) return;
      this._armLocateHint(row, col, color, 2, kind);
      return;
    }
    this._hintBestNext(2);
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 无选中态盲点计数：连 `ERROR_HINT_BLIND_STREAK` 次点已就位珠 /
   * 无锚空格 ⇒ 当场轻亮 1 颗可动错位珠（计数互相互斥：错色拒填腿清盲点计数）。
   */
  _noteBlindTap(): void {
    this._host.wrongStreak = 0;
    this._host.blindStreak += 1;
    if (this._host.blindStreak < ERROR_HINT_BLIND_STREAK) return;
    this._host.blindStreak = 0;
    // `[WXG-T-1351 · spec §2.5 Delta-1]` 双闸门冷却未过 ⇒ 不弹环。
    const effectiveRank = this._host.mode === 'daily' || this._host.mode === 'sprint' ? 0 : this._host.apprenticeRank;
    if (
      !canTriggerErrorHint(
        this._host.runClockMs,
        this._host.lastValidActionMs,
        this._host.lastAnyHintMs,
        effectiveRank,
        this._host.flowModifiers.locateCooldownMs,
      )
    ) {
      return;
    }
    this._lightMisplaced(2);
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 轻亮 1 颗**可动**错位珠（盲点计数腿 / S12 `定心印` 开局腿）：
   * 只用 `pickBestNextHint` 的盘面提案；托盘提案与无盘面提案一律静默（⛔ 轻提示不代软选、不抢锚）。
   */
  _lightMisplaced(source: 2 | 3): void {
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (!pickBestNextHint(this._host.grid, this._host.tray, 0, this._host.locateScratch, this._host.layout, bandCx, bandCy)) return;
    if (this._host.locateScratch.kind !== 'board') return;
    this._armLocateHint(this._host.locateScratch.row, this._host.locateScratch.col, this._host.locateScratch.colorIdx, source, 3);
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 全局最优下一步（满槽绕行 / 主动寻珠 ② 档共用出口）：
   * 盘面提案 ⇒ 轻亮可动错位珠（`source=1` 才软选该珠，兜底腿 ⛔ 不抢锚）；
   * 托盘提案 ⇒ 先软选组首槽（不计动作 / 不进录像）再指该色空格（挡路豆不代指）。
   */
  _hintBestNext(source: 1 | 2 | 3, originX = 0, originY = 0): boolean {
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (!pickBestNextHint(this._host.grid, this._host.tray, 0, this._host.locateScratch, this._host.layout, bandCx, bandCy)) return false;
    const t = this._host.locateScratch;
    const kind = t.kind;
    const row = t.row;
    const col = t.col;
    const color = t.colorIdx;
    if (kind === 'board') {
      if (source === 1) this._host.selectBoardBead(row, col, true); // 软选：不计动作、不进录像
      this._armLocateHint(row, col, color, source, 3, originX, originY);
      if (source === 1) this._host.focusLocateCellIfZoomedOut(row, col);
      return true;
    }
    if (kind !== 'tray') return false;
    this._host.selectTraySlot(t.slot, true); // 软选：不计动作、不进录像
    // 组首槽只指「托盘 → 盘面该色空格」这一步：命中空格才挂脉冲（挡路豆不代指）。
    if (
      !pickActiveLocateTarget(this._host.grid, this._host.tray, color, bandCx, bandCy, this._host.layout, this._host.locateScratch)
      || this._host.locateScratch.kind !== 'empty'
    ) {
      return false;
    }
    this._armLocateHint(this._host.locateScratch.row, this._host.locateScratch.col, color, source, 1, originX, originY);
    if (source === 1) this._host.focusLocateCellIfZoomedOut(this._host.locateScratch.row, this._host.locateScratch.col);
    return true;
  }

  /**
   * `[WXG-T-1349 · spec §3.6]` 点 `PUZZLE_BAND` 内 `void` 空白底面 ⇒ **静默取消选中**：
   * 旧锚按当前抬起量起 `DESELECT_DROP_MS`（110ms）缓落，零事件 / 零音效 / 零动作计量。
   * @returns false = 无锚（本次不算有效操作，调用方续走既有口径）
   */
  _cancelSelectionOnVoid(tapX?: number, tapY?: number): boolean {
    // `[WXG-T-1351 · spec §2.5 Delta-2]` 收到坐标时先校验异形边缘保护带：带内静默吸收、绝不误卸锚珠。
    // `[T-Fix-05]` 带内命中直接安全吸收（含无锚：不计盲点、不播错音）。
    if (
      tapX !== undefined
      && tapY !== undefined
      && !isVoidTapBeyondGuardBand(tapX, tapY, this._host.grid, this._host.layout)
    ) {
      return true;
    }
    const prevSlot = this._host.tray.selectedSlot;
    const prevBoard = this._host.boardSelected;
    if (prevSlot < 0 && prevBoard === null) return false;
    const prevLift = this._host.fx.liftElapsedMs;
    if (!this._host.settings.values.reduceMotion && prevLift > 0) {
      if (prevBoard !== null) {
        this._host.fx.armDeselectDrop(1, prevBoard.row, prevBoard.col, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
      if (prevSlot >= 0) {
        this._host.fx.armDeselectDrop(2, prevSlot, -1, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
    }
    this._host.tray.deselectAll();
    this._host.boardSelected = null;
    this._resetIdleHint();
    this._resetSelectedIdle(true);
    return true;
  }

  /** `[WXG-T-1173]` 首关引导是否占画面（与 `snapshot-projection` 的 `s.onboarding` 激活门同式）。 */
  _isOnboardingActive(): boolean {
    return this._host.onboardingEnabled
      && this._host.levelIndex === 0 && (this._host.levels[0]?.id === 1)
      && this._host.mode === 'normal'
      && !this._host.onboardDone;
  }

  /** Fold `_board.camera` into the grid layout (丁-3). Only called while a gesture is
   *  active — steady frames allocate nothing. ponytail: transient per-frame
   *  layout object during an active pinch/drag; pool-mutate it if profiling says so. */
  _recomputeLayout(): void {
    // `[WXG-T-1359 · spec §2.1]` 拖动/缩放手势起步 ⇒ 主动寻珠三拍即刻消隐（聚焦缓动只平移
    // 不改 zoom，不误清）；稳态零开销。
    const zoom = this._host.board.camera.zoom;
    const zoomChanged = zoom !== this._host.lastLayoutZoom;
    this._host.lastLayoutZoom = zoom;
    if (this._host.board.tapMoved || this._host.board.pinched || zoomChanged) {
      this._host.fx.dismissLocateSpotlight();
      this._host.dismissInRunGuide();
    }
    this._host.layout = gridLayoutFor(this._host.grid.cols, this._host.grid.rows, this._host.board.camera);
    // ADR-0017 甲案：布局变（= 珠屏幕径变）即重算 LOD 档，带滞回（阈值附近不跳变闪烁）。
    this._host.beadLod = nextBeadLod(this._host.layout.cell, this._host.beadLod);
  }

  _routeTap(x: number, y: number): void {
    this._host.consumedTap = false;
    // `[WXG-T-1116]` 调试面板 = 恒置顶层 UI（`UI_DEBUG_SCOPE` 容器画在一切路由之上）：
    // tap 最前判定，命中即切换展开并吞掉——不漏给榜面 / 购买弹窗 / HUD / 棋盘。
    if (this._host.tapDebugPanel(x, y)) {
      this._host.consumedTap = true;
      return;
    }
    // 好友榜面板 = 模态（ADR-0035 §5.2 S-3）：可见期吞掉一切其它点击，只派发面板按钮。
    if (this._host.rankPanel.visible) {
      this._host.consumedTap = true;
      const rankAction = this._host.rankPanel.hitTest(x, y);
      if (rankAction) this._host.rankPanel.tap(rankAction);
      return;
    }
    // 双通道道具弹窗 = **模态**（`ux-spec §3.7` / `powerups-v2 §2.6`）：开窗期间其余控件全部不响应，
    // 看视频 / 豆子购买 / 右上叉取消，点板外零副作用关窗。
    if (this._host.pendingBuy) {
      this._host.consumedTap = true;
      const adUsable = this._host.buyConfirmAdUsable();
      const act = hitBuyConfirm(x, y, adUsable);
      if (act === 'buy-ad') this._host.watchPowerupAd();
      else if (act === 'buy-confirm') this._host.confirmPowerupBuy();
      else this._host.cancelPowerupBuy();
      return;
    }
    // S2 route 0–3（HUD 控件：缩放 / 齿轮 / 道具卡 / 展开按钮）—— 见 `HudRouter`。
    // 三态：放行（pass）⇒ 继续相位分派；消费（consumed）⇒ 计入 `_consumedTap`；吞掉（swallowed）⇒ 不计消费、不进任何分支。
    const hud = this._host.hud.route(this._host.phase, x, y);
    if (hud !== 'pass') {
      this._host.consumedTap = hud === 'consumed';
      return;
    }
    switch (this._host.phase) {
      case 'playing': {
        // `[WXG-T-1359 · T-Fix-01]` 派发前先清上一轮残留引导泡与主动寻珠暗罩（覆盖托盘/盘面/
        // PUZZLE_BAND 空白点击）；随后本次操作新触发的引导 / 新武装三拍不被当帧误清。
        this._host.fx.dismissLocateSpotlight();
        this._host.dismissInRunGuide();
        // EP15-S2 玩家接管（bot §8-10）：托管中点棋盘 / 托盘 ⇒ 取消托管并**吞掉**本次点击
        // （零玩法事件、零动作计数）。道具卡 / 展开钮的接管在 `HudRouter`（同样吞点击）。
        if (this._host.assist === 'bot') {
          const takeoverSlot = hitTraySlot(x, y, this._host.tray.capacity, this._host.tuning.width, this._host.trayDrawRows());
          if (takeoverSlot >= 0 || this._host.hitGridCell(x, y)) {
            this._host.takeOverFromBot();
            this._host.consumedTap = true;
            return;
          }
        }
        // 4. Tray band (`TRAY_HIT_SIZE`² hit area = 60²，§3.8 v1.57 公式化；旧字面 62) — v2.0 内部分支
        //    4a holding / 4b 空槽，见 `_routeTraySlot`（带级次序不变）。
        const slot = hitTraySlot(x, y, this._host.tray.capacity, this._host.tuning.width, this._host.trayDrawRows());
        if (slot >= 0) {
          this._host.boardTaps.routeTraySlot(slot);
          this._settleIdleTap(); // [WXG-T-1173] 托盘落点结算（spec §3.3）。
          return;
        }
        // [WXG-T-1151 · TODO-FLOW-05 DEC-1 2A] 托盘面板**空白背景**等价 4b 空槽触发：
        // board 锚激活 + 点面板矩形内未命中任何槽 ⇒ 直接走取回链（免「精准点 30px 空槽」
        // 双重操作税）。holding 槽仍走上方 4a 互斥换选（`hitTraySlot` 先手，⛔ 不截胡）；
        // 锚 ∈ {tray, none} 时本分支不进（空白背景不新增托盘选组/取消语义，YAGNI）。
        if (
          this._host.boardSelected !== null
          && hitTrayPanel(x, y, this._host.trayDrawRows(), this._host.tuning.width)
        ) {
          // [WXG-T-1151 · spec §3.3] 2A 出口：有空槽 ⇒ 取回（4b 同链，`insertGrouped` 自动
          // 归类不读 slot）；满槽 ⇒ 告警闭环（零 `tray:stored` + 呼吸描边 + `sfx_tray_full`）。
          // 面板空白 tap 恒被消费（等价 4b 槽 tap）。
          if (this._host.tray.freeCount > 0) this._host.retrieveSelectedGroup();
          else this._host.triggerTrayFullAlert();
          this._settleIdleTap(); // [WXG-T-1173] 托盘面板落点同托盘结算。
          this._host.consumedTap = true;
          return;
        }
        // 5. Grid cell (66² hit area, nearest cell centre wins) — v2.0 内部分支
        //    5a 错位珠 / 5b 空格 / 5c locked・就位，见 `_routeGridCell`。
        const cell = this._host.hitGridCell(x, y);
        if (cell) {
          this._host.boardTaps.routeGridCell(cell.row, cell.col, x, y);
          this._settleIdleTap(); // [WXG-T-1173] 盘面格落点结算（盘外空白不进 ⇒ 不结束本轮）。
        } else if (y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax) {
          // `[T-Fix-05 · spec §3.6]` 命中格外的 `PUZZLE_BAND` 空白底面（无 `.` 格的矩形盘、
          // 小/中盘四周带内空白）同口径静默取消选中：仅清锚 + 110ms 缓落，
          // ⛔ 不走 `_settleIdleTap` / 盲点计量 / 拒填告警（无锚时 `_cancelSelectionOnVoid` 自然 false）。
          this._cancelSelectionOnVoid(x, y);
        }
        return;
      }
      case 'level-clear': {
        // [WXG-T-1164] 烫熨演出期（面板未开）：任意点击 = 快进尝试，**直接 return**，
        // ⛔ 绝不穿透 `ClearPanel` 按钮热区（S2 防穿透判据）。300ms 解锁点前 = 忽略。
        if (this._host.clearPanelPending) {
          if (this._host.fx.skipWave()) {
            this._host.board.snapFinale(); // 相机补间在途 ⇒ 即刻吸附 fit 目标
            this._host.clearPanelPending = false;
            this._host.openClearPanel();
            if (!this._host.settings.values.reduceMotion) this._host.fx.startConfetti();
            // [WXG-T-1171 · AV-05] 快进开门的抽屉音退出播放（防穿透 `_consumedTap` 语义不变）。
            this._host.consumedTap = true;
          } else {
            this._host.consumedTap = false; // 段1 未锁 ⇒ 演出继续（不跳、不穿透）
          }
          return;
        }
        const phase = this._host.phase;
        this._host.consumedTap = this._host.panelHit ? this._host.panelHit(phase, x, y) : this._host.routePanelTap(phase, x, y);
        return;
      }
      case 'game-over':
      case 'finish':
      case 'paused': {
        // 面板相位（PAUSED / GAME_OVER / FINISH）：面板外点击零响应。
        // `[WXG-T-440]` 命中已搬上路由栈：壳注入 `_panelHit`（= `UiRoot` 栈顶 presenter）时走它，
        // 未注入（Node 侧直调）回落 `PanelRouter` ⇒ 生产走栈、测试零改动。
        const phase = this._host.phase;
        this._host.consumedTap = this._host.panelHit ? this._host.panelHit(phase, x, y) : this._host.routePanelTap(phase, x, y);
        return;
      }
      default:
        return; // boot: taps ignored (panel answers are PAUSED-only)
    }
  }
}
