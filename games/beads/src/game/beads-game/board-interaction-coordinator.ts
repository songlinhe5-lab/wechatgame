/**
 * 棋盘 / 托盘交互与落子结算协调（协作模块）—— 自 `beads-game.ts` `#region board-tray-actions`
 * 与 `#region place-persist-onboarding` 落子/阶段/冲刺/引导段抽出（Wave C5-R2b · WXG-T-1390，
 * pure-refactor；`_persistProgress()` 与 `_sfx()` 按静态门留宿主）。权威状态（grid / tray /
 * 锚 / 智能续选槽 / 心流账）仍留宿主，经 `BoardInteractionCoordinatorHost` 单向注入（getter
 * 惰性回指，零复制状态）。跨协调器（步进/提示域）交互一律经宿主回调。
 * 逐行等价搬移：事件与埋点载荷、RNG 消费序、守恒检查时序零变化。
 */
import type { SaveManager } from '@wxgame/framework';
import { AUDIO_CLIP_UI_TAP } from '../../config/tuning/audio.js';
import { LOCATE_HINT_RECT, PANORAMA_SHOW_DELTA, type GridLayout } from '../../config/tuning/board-camera.js';
import { TRAY_COLS, trayLayout } from '../../config/tuning/board-tray.js';
import { FLOW_COMBO_RETRIEVE_EXTEND_RATIO, flowComboTierForStreak, flowComboWindowForTier, STAGE_BONUS_TIME, type BeadsTuning } from '../../config/tuning/gameplay-scoring.js';
import { DESIGN_W, PUZZLE_BAND } from '../../config/tuning/layout.js';
import { SELECT_LIFT_MS } from '../../config/tuning/motion-feedback.js';
import { SMART_AUTO_SELECT_DELAY_MS } from '../../config/tuning/motion-flight.js';

import type { BeadsLevelRaw } from '../../config/levels.js';
import type { BeadGrid } from '../../entities/grid.js';
import { collectMisplacedGroup } from '../../entities/grid.js';
import type { Tray } from '../../entities/tray.js';
import { computeFitZoom } from '../../systems/board-camera.js';
import { comboVfxSpec } from '../../systems/combo-vfx.js';
import { planConsumeOrder } from '../../systems/consume-order.js';
import { isAutonomousOnboardingComplete } from '../../systems/onboarding.js';
import { isPickInBand, pickActiveLocateTarget, type LocateTarget } from '../../systems/idle-hint.js';
import { judgePlacement, planGroupFill } from '../../systems/placement.js';
import { judgeRetrieve } from '../../systems/retrieve.js';
import {
  decideSmartAutoSelectAfterPlace, decideSmartAutoSelectAfterRetrieve,
} from '../../systems/smart-select.js';
import type { SprintTracker } from '../../systems/sprint.js';
import type { GameTimer } from '../../systems/timer.js';
import type { RunFlowModifiers } from '../../systems/flow-modifiers.js';
import type { BoardCameraController } from './board-camera-controller.js';
import type { BoardTapRouter, BoardAnchor } from './board-tap-router.js';
import type { BeadConservation } from './bead-conservation.js';
import type { FeedbackFx } from './feedback-fx.js';
import type { GameSettings } from './game-settings.js';
import type { BeadsEvents, ReplayCommandArgs, ReplayCommandType } from '../beads-game-types.js';
import type { BeadsPhase, GameMode } from '../state.js';
import type { BeadsSave } from '../save-schema.js';

/** 主类装配给棋盘交互协调器的宿主面（只读经 getter 惰性回指，写口与回调单点委派；真源一律在宿主）。 */
export interface BoardInteractionCoordinatorHost {
  readonly phase: BeadsPhase; readonly tray: Tray; readonly fx: FeedbackFx;
  readonly grid: BeadGrid; readonly layout: GridLayout; readonly board: BoardCameraController;
  readonly settings: GameSettings; readonly conservation: BeadConservation;
  readonly locateScratch: LocateTarget; readonly smartBounds: { minRow: number; maxRow: number; minCol: number; maxCol: number };
  readonly flowModifiers: RunFlowModifiers; readonly levels: readonly BeadsLevelRaw[];
  readonly levelIndex: number; readonly mode: GameMode; readonly tuning: BeadsTuning;
  readonly save: SaveManager<BeadsSave> | null; readonly sprint: SprintTracker;
  readonly sprintCap: number; readonly timer: GameTimer; readonly boardTaps: BoardTapRouter;
  readonly runClockMs: number; readonly placeStreak: number; readonly onSaveWritten?: () => void; readonly assist: 'off' | 'bot';
  boardSelected: BoardAnchor | null; lastValidActionMs: number; castFreezeRemainingSec: number;
  clockArmed: boolean; smartMs: number; smartPath: number; smartColor: number;
  smartRefRow: number; smartRefCol: number; smartMask: number; selectedIdleMs: number;
  selectedIdleFired: boolean; locateCooldownMs: number; placeWindow: number;
  retrieveExtendedSincePlace: boolean; onboardDone: boolean; onboardPlacedGroups: number;
  onboardPlacedBeads: number; trayFullRejected: boolean; isNewBest: boolean;
  sprintBestScore: number; sprintBestStage: number;
  transitionTo(phase: BeadsPhase): void;
  emit<K extends keyof BeadsEvents>(type: K, payload: BeadsEvents[K]): void;
  reportCommand(type: ReplayCommandType, args: ReplayCommandArgs): void;
  countAction(ok: boolean): boolean; sfx(clipId: string): void;
  dismissInRunGuide(): void; maybeGuideBlockedZeroEmpty(color: number): void;
  afterTrayInsert(): void; armDeniedFx(row: number, col: number): void;
  breakPlaceCombo(reason: 'wrong' | 'timeout'): void;
  armPlaceActionBeat(row: number, col: number, batchId: number, pushedFlight: boolean, placedCount: number, isDirectFill: boolean): void;
  loadStage(n: number): void; trayDrawRows(): number;
  // 跨协调器（step-hint 域）腿（⛔ 同级互引，一律经宿主回调）。
  armLocateHint(row: number, col: number, colorIdx: number, source: 1 | 2 | 3, kind: 1 | 2 | 3, originX?: number, originY?: number): void;
  resetSelectedIdle(resetKey?: boolean): void; noteWrongTap(): void;
  hintBestNext(source: 1 | 2 | 3, originX?: number, originY?: number): boolean;
}

/** 棋盘交互协调器。方法序与拆分前 `#region board-tray-actions` + 落子迁出段逐字一致。 */
export class BoardInteractionCoordinator {
  constructor(private readonly _host: BoardInteractionCoordinatorHost) {}


  /**
   * Select a tray slot (S2 route 4a). **v2.2 组选（tray-spawner §2.1 裁定②）**：
   * 点任一 holding 珠 = 同色全组选中（发 `tray:selected {slot,colorIdx,count}`，
   * 锚置 tray）；再点已选组任一颗 = **整组静默取消**（零事件，锚回 none）。
   * v2.0：成功组选即建立 tray 锚并**清除 board 锚**（互斥换选，input-control §2.1）。
   */
  selectTraySlot(slot: number, soft = false): boolean {
    if (this._host.phase !== 'playing') return false;
    const prevSlot = this._host.tray.selectedSlot;
    const result = this._host.tray.select(slot);
    if (result === 'invalid') return false;
    // `[WXG-T-1351]` 有效选中刷新有效操作时间戳（错点双闸门冷却）；系统软选不计玩家动作。
    if (!soft) this._host.lastValidActionMs = this._host.runClockMs;
    if (!soft) this._host.castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效选槽即止短冻结
    // [WXG-T-1151 · spec §3.4] 手动选槽 ⇒ 立即清空智能续选挂起槽（软选腿自身不清）。
    if (!soft) this._cancelSmartSelect();
    // [WXG-T-240] 同色再点 = **幂等保持选中**：零事件、锚不动（「再点击能取消」是错误行为）。
    // 口径与 `selectBoardBead` 的「同一颗幂等（§8-6）」同构。
    if (result === 'unchanged') {
      if (!soft) this._host.reportCommand('selectTraySlot', { slot });
      return this._host.countAction(true);
    }
    if (result === 'deselected') {
      if (!soft) this._host.reportCommand('selectTraySlot', { slot });
      return this._host.countAction(true); // 兜底：select 已不再产生该值
    }
    // `[WXG-T-1294 · spec §3.3]` 换选前旧锚取消缓落：盘面/托盘旧选中各自按其当前抬起量起播。
    const prevLift = this._host.fx.liftElapsedMs;
    if (!this._host.settings.values.reduceMotion) {
      const prevBoard = this._host.boardSelected;
      if (prevBoard !== null && prevLift > 0) {
        this._host.fx.armDeselectDrop(1, prevBoard.row, prevBoard.col, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
      if (prevSlot >= 0 && prevSlot !== slot && prevLift > 0) {
        this._host.fx.armDeselectDrop(2, prevSlot, -1, Math.min(1, prevLift / SELECT_LIFT_MS));
      }
    }
    this._host.boardSelected = null; // 互斥换选：tray 锚建立 ⇒ board 锚清除（零事件）
    const color = this._host.tray.slot(slot)!.colorIdx;
    this._host.fx.resetLift(); // §5：托盘选中同样走斜坡（与板锚共用一个时钟）
    this._host.emit('tray:selected', { slot, colorIdx: color, count: this._host.tray.selectedCount });
    // [WXG-T-1151 DEC-2] 软预选腿：锚与事件照发（视觉/声音齐拍），⛔ 不计玩家动作、不进录制。
    if (soft) return true;
    // `[WXG-T-1359 · spec §2.4]` 有效选槽 ⇒ 消隐定位三拍与当前引导泡；0 空格 ⇒ 挡路豆引导。
    this._host.fx.dismissLocateSpotlight();
    this._host.dismissInRunGuide();
    this._host.maybeGuideBlockedZeroEmpty(color);
    this._host.reportCommand('selectTraySlot', { slot });
    return this._host.countAction(true);
  }

  /**
   * `[WXG-T-1205 · spec §3.5]` 已选中托盘槽再次轻点 ⇒ 零按钮雷达定位（触摸路由 4a′ 手势腿）。
   * 零网格/托盘写入、不增动作计数、不上报录制命令（低层 `selectTraySlot` 幂等保持，
   * bot/replay 不受影响）。仅定位可直落的同色空格（无同色空格时不回退指向挡路豆，
   * 避免手拿 A 色却指向 B 色豆的语义跳跃与满槽无效提示）。命中空格：脉冲 → 放大且带外
   * 才推镜头 → UI tap 音 → 停顿重计。
   */
  locateSelectedTrayTarget(): void {
    if (this._host.phase !== 'playing' || this._host.tray.selectedSlot < 0 || !(this._host.sprint.streak > 0 && this._host.sprint.windowRemaining > 0)) return;
    const color = this._host.tray.slot(this._host.tray.selectedSlot)!.colorIdx;
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    if (!pickActiveLocateTarget(this._host.grid, this._host.tray, color, bandCx, bandCy, this._host.layout, this._host.locateScratch)) {
      return;
    }
    const t = this._host.locateScratch;
    // 仅定位可直落的同色空格；0 空格时静默不触发挡路豆提示。
    if (t.kind !== 'empty') return;
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠飞萤起点 = 已选托盘槽心（设计坐标）。
    const lay = trayLayout(this._host.trayDrawRows(), this._host.tuning.width);
    const originX = lay.slotCenterX(this._host.tray.selectedSlot % TRAY_COLS);
    const originY = lay.slotCenterY(Math.floor(this._host.tray.selectedSlot / TRAY_COLS));
    // `[WXG-T-1349 · spec §3.4/§3.5]` 主动定位腿 source=1，kind=1（空格）。
    this._host.armLocateHint(t.row, t.col, color, 1, 1, originX, originY);
    // 放大态且目标带外 ⇒ 相机平滑聚焦（fit 档 / 目标在带内不推镜头，防视角抢动）。
    const fit = computeFitZoom(this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan(), this._host.grid.contentRowSpan());
    if (this._host.board.camera.zoom > fit + PANORAMA_SHOW_DELTA && !isPickInBand(this._host.layout, t.row, t.col)) {
      this._host.board.focusCell(t.row, t.col);
    }
    this._host.sfx(AUDIO_CLIP_UI_TAP);
    // 玩家已主动定位 ⇒ 选中停顿重新计时（含触发旗复位，4.5s 后可再次兜底）。
    this._host.selectedIdleMs = 0;
    this._host.selectedIdleFired = false;
  }

  /**
   * `[WXG-T-1206 · beads-flow-hint-ui §3.2]` 免费「寻珠指路」钮（4s 短冷却，纯定位/软选，
   * **绝不代落珠**）：零网格/托盘写入、不消耗道具/豆子、不上报录制指令（软选腿同
   * `selectTraySlot` / `selectBoardBead` 既有判例，bot/replay 不受影响）。
   * 执行门：非 playing / `grid.isComplete()` / 冷却期 / 烫熨演出期 ⇒ `false`（零副作用）。
   * 优先级（复用包 1 决策器）：
   *  ① 已有选中（托盘锚色 / 盘面锚珠色）⇒ `pickActiveLocateTarget`（空格或挡路豆）；
   *  ② 无选中（或 ① 未命中）⇒ `pickBestNextHint`：`tray` 提案 = 软选组首槽后指向该色
   *     空格；`board` 提案 = 软选该错位珠。
   * 成功 ⇒ 进入冷却 + UI tap 音 + 选中停顿重计；无解 ⇒ `false`（不进冷却）。
   */
  triggerLocateHint(): boolean {
    if (this._host.phase !== 'playing' || this._host.grid.isComplete()) return false;
    if (this._host.locateCooldownMs > 0 || this._host.fx.waveActive) return false;
    const bandCx = DESIGN_W / 2;
    const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
    const activeColor =
      this._host.tray.selectedSlot >= 0
        ? this._host.tray.selectedColor
        : this._host.boardSelected
          ? this._host.boardSelected.color
          : 0;
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠飞萤起点：已选托盘槽心 > 已选盘面珠心 >
    // 寻珠指路胶囊中心（无选中直接点按钮 ⇒ 从按钮起飞）。
    let originX = LOCATE_HINT_RECT.x + LOCATE_HINT_RECT.w / 2;
    let originY = LOCATE_HINT_RECT.y + LOCATE_HINT_RECT.h / 2;
    if (this._host.tray.selectedSlot >= 0) {
      const lay = trayLayout(this._host.trayDrawRows(), this._host.tuning.width);
      originX = lay.slotCenterX(this._host.tray.selectedSlot % TRAY_COLS);
      originY = lay.slotCenterY(Math.floor(this._host.tray.selectedSlot / TRAY_COLS));
    } else if (this._host.boardSelected !== null) {
      originX = this._host.layout.colCenterX(this._host.boardSelected.col);
      originY = this._host.layout.rowCenterY(this._host.boardSelected.row);
    }
    let done = false;
    if (activeColor > 0 && pickActiveLocateTarget(this._host.grid, this._host.tray, activeColor, bandCx, bandCy, this._host.layout, this._host.locateScratch)) {
      const t = this._host.locateScratch;
      const blocking = t.kind !== 'empty';
      // `[WXG-T-1349 · spec §6]` 挡路豆 + 托盘满槽 ⇒ 取回无路，绕行回落全局最优下一步（指可直清组）。
      if (blocking && this._host.tray.freeCount === 0) {
        done = this._host.hintBestNext(1, originX, originY);
      } else {
        this._host.armLocateHint(t.row, t.col, activeColor, 1, blocking ? 2 : 1, originX, originY);
        this._focusLocateCellIfZoomedOut(t.row, t.col);
        done = true;
      }
    } else {
      // ② 无选中（或 ① 未命中）⇒ 全局最优下一步（`[WXG-T-1349]` 传 `layout` + 带心⇒ 视口内优先）。
      done = this._host.hintBestNext(1, originX, originY);
    }
    if (!done) return false; // 无解：不进冷却（零副作用）
    // `[WXG-T-1349 · spec §3.4]` 冷却写值与投影分母同读流改器（钳位后 >= 4500）⇒ 归一恒 ≤1。
    this._host.locateCooldownMs = this._host.flowModifiers.locateCooldownMs;
    this._host.sfx(AUDIO_CLIP_UI_TAP);
    this._host.selectedIdleMs = 0;
    this._host.selectedIdleFired = false;
    return true;
  }

  /**
   * `[WXG-T-1206]` 定位目标的相机聚焦门（与 `locateSelectedTrayTarget` 同口径）：
   * 放大态（> fit + `PANORAMA_SHOW_DELTA`）且目标带外 ⇒ `focusCell` 平滑居中；
   * fit 档 / 目标在带内不推镜头（防视角抢动）。
   */
  _focusLocateCellIfZoomedOut(row: number, col: number): void {
    const fit = computeFitZoom(this._host.grid.cols, this._host.grid.rows, this._host.grid.contentColSpan(), this._host.grid.contentRowSpan());
    if (this._host.board.camera.zoom > fit + PANORAMA_SHOW_DELTA && !isPickInBand(this._host.layout, row, col)) {
      this._host.board.focusCell(row, col);
    }
  }

  /**
   * v2.0 选错位珠命令（S2 route 5a 的公开形态，Epic T-133 E2；与 `selectTraySlot`
   * / `retrieveBead` 同判例——测试与 harness 不伪造触摸）。仅 `filled(错位)` 可选中
   * （判定直接用 grid 派生谓词 `isMisplaced`，不在路由层复制逻辑）；同颗再点
   * **保持低层幂等**（§8-6 双击零新事件，bot/replay 与既有 API 单测不受影响；
   * [WXG-T-1151 2C] 取回减税三分支落在**触摸路由层** `BoardTapRouter.routeGridCell`，
   * ⛔ 不污染本命令语义）。换选别的错位珠即转移锚。成功时清除托盘选中
   * （互斥，静默零事件）并广播 `board:selected {row, col, colorIdx}`
   * （systems-index §4；`colorIdx` = 珠色 `beadColorIdx`，与 `tray:selected` 的
   * 「珠色」语义对称）。
   *
   * @param soft [WXG-T-1151 DEC-2] 软预选腿（智能续选内部调用）：锚与事件照发，
   *   ⛔ 不计玩家动作、不进录制。
   * @returns true only when the anchor was established (or already on this bead).
   */
  selectBoardBead(row: number, col: number, soft = false): boolean {
    if (this._host.phase !== 'playing') return false;
    if (!this._host.grid.isMisplaced(row, col)) return false;
    if (!soft) this._host.lastValidActionMs = this._host.runClockMs; // `[WXG-T-1351]` 有效选中刷新（软选不计）
    if (!soft) this._host.castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效选珠即止短冻结
    // [WXG-T-1151 · spec §3.4] 手动选珠 ⇒ 立即清空智能续选挂起槽（软选腿自身不清）。
    if (!soft) this._cancelSmartSelect();
    const prev = this._host.boardSelected;
    if (prev && prev.row === row && prev.col === col) {
      // §8-6 同颗幂等：零事件、锚不动（2C 触摸三分支在 `routeGridCell`，不经本分支出口）。
      if (!soft) this._host.reportCommand('selectBoardBead', { row, col }); // 幂等：不重发
      return this._host.countAction(true);
    }
    // 【WXG-T-162 裁定改写】：组 = 从锚起不限步数的 8 向连通**同色**错位珠
    // （collectMisplacedGroup 内部筛色）；组色 = 锚珠色（规则 2 直填的对应色基准）。
    // 【WXG-T-186】组成员随即转成剥皮消费序（含锚，锚恒在序首）——直填与取回落槽共用。
    const cells = collectMisplacedGroup(this._host.grid, row, col);
    // [WXG-T-236 · 用户 2026-10-03 裁定「甲」] **已完全抬起的组内换锚不再重播斜坡**。
    //
    // 缺陷（用户报「已抬起的珠子点击还会走一遍抬起动画」）：抬起量是**一个全局时钟**
    // （`_liftElapsedMs` / `SELECT_LIFT_MS`）=> 整组共用一个 `liftProgress`；原写法在此**无条件**
    // 归零 => 点组内**另一颗已抬起**的珠时，整组**掉回地面再抬起一遍** => 观感是「闪了一下」。
    //
    // 判据（两条同时成立才**不**复位）：(1) 组**已完全抬起**（时钟到位）；
    // (2) 新锚**仍属当前已抬起的组**（`cells` 含旧锚）=> 只是换锚，视觉高度不变 => 不该重播。
    // ⛔ 越界不静默：新锚不在旧组内（换组）或组未抬完（时钟未到位）=> 仍旧复位（= 原行为）。
    let stillRaised = false;
    if (this._host.fx.liftElapsedMs >= SELECT_LIFT_MS && prev !== null) {
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i]!;
        if (c.row === prev.row && c.col === prev.col) {
          stillRaised = true;
          break;
        }
      }
    }
    // `[WXG-T-1294 · spec §3.3]` 盘面锚取消/换选（未伴随取回/直填消费）⇒ 旧锚按当前抬起量缓落。
    const liftRatio = Math.min(1, this._host.fx.liftElapsedMs / SELECT_LIFT_MS);
    if (!stillRaised && prev !== null && liftRatio > 0 && !this._host.settings.values.reduceMotion) {
      this._host.fx.armDeselectDrop(1, prev.row, prev.col, liftRatio);
    }
    this._clearTraySelection(); // 互斥换选：board 锚建立 => tray 锚清除
    if (!stillRaised) this._host.fx.resetLift(); // §5：新锚建起 => 抬起斜坡重来（组内珠一同从底面抬起来）
    const order = planConsumeOrder(this._host.grid, row, col, cells);
    this._host.boardSelected = {
      row,
      col,
      anchorRow: row, // 选豆点 = 拾取那一下的坐标，此后恒定（用户裁定 2026-09-20）
      anchorCol: col,
      color: this._host.grid.cell(row, col)!.beadColorIdx,
      order,
    };
    this._host.emit('board:selected', {
      row,
      col,
      colorIdx: this._host.grid.cell(row, col)!.beadColorIdx,
      count: cells.length,
      // [WXG-T-1188] 已抬起组内换锚 ⇒ 视觉不重播斜坡（WXG-T-236），选音同步不重播（用户 12-06 裁定）。
      reanchor: stillRaised,
    });
    if (soft) return true; // [WXG-T-1151 DEC-2] 软预选腿：不计动作、不进录制
    // `[WXG-T-1359 · spec §2.4]` 有效选珠 ⇒ 消隐定位三拍与当前引导泡；0 空格 ⇒ 挡路豆引导。
    this._host.fx.dismissLocateSpotlight();
    this._host.dismissInRunGuide();
    this._host.maybeGuideBlockedZeroEmpty(this._host.boardSelected.color);
    this._host.reportCommand('selectBoardBead', { row, col });
    return this._host.countAction(true);
  }

  /**
   * 静默清除托盘选中（锚互斥的 S4 侧半边，input-control §2.1「换选即转移」）。
   * **v2.2 组选改写**：清除的是整个 `selected` 组（旧版单槽直写随 Tray.deselectAll
   * 收拢）。`selected → holding` 零事件；S6 镜像无反向通知需求不变。
   */
  _clearTraySelection(): void {
    const prevSlot = this._host.tray.selectedSlot;
    if (prevSlot >= 0 && !this._host.settings.values.reduceMotion) {
      const liftRatio = Math.min(1, this._host.fx.liftElapsedMs / SELECT_LIFT_MS);
      if (liftRatio > 0) this._host.fx.armDeselectDrop(2, prevSlot, -1, liftRatio);
    }
    this._host.tray.deselectAll();
  }

  // ────────────────────────────────────────────────── 珠色守恒哨兵（T-244 二十二批）

  /**
   * **手动体检**（公开）：拿「盘 + 托」实际每色数与**图案每色目标**（另加夹具凭空量）比对。
   * 抓盘场景专用：抓到一张怪盘时在控制台敲
   * `__beads.game.checkBeadConservation()` ⇒ 红 = **数据面**被写坏（某色多/少），
   * 绿 = 数对得上 ⇒ 问题在渲染层，不用再来一轮守恒排查。
   * 命令级哨兵只管「一次搬运内不增不减」，本函数管「整张盘对不对得起图案」。
   */
  checkBeadConservation(op = '手动体检'): boolean {
    return this._host.conservation.audit(op);
  }

  /**
   * Attempt to place the currently selected bead at (row, col) — the S2 → S3
   * route as a public command so tests and the harness never fake touch events.
   * v2.0：与真链路由 5b 共用 `_routeGridEmpty`——「无托盘选中」的前置缺口轻提示
   * （BD-16，§8-7）在路由层统一表达，旁路与真链同口径。
   * @returns true only when the placement was accepted.
   */
  tapGridCell(row: number, col: number): boolean {
    if (this._host.phase !== 'playing') return false;
    // 计量在 `_routeGridEmpty` 里做（真链 `_routeTap` 直调该函数、不经本入口），
    // 在此再计一次会双计。
    return this._host.boardTaps.routeGridEmpty(row, col);
  }

  /**
   * v2.0 取回命令（Epic T-133 E1）— the S2 route 4b → S3/S4 pair-write as a
   * public command. Takes the explicit misplaced cell `(row, col)`. **v2.4
   * (WXG-T-204 用户裁定，推翻 WXG-T-168) 落槽 = 自动归类**：珠落到同色块尾 /
   * 最左可用空格（`insertGrouped`），玩家点击的空槽仅作 4b 触发、不参与定位。
   *
   * On success: grid `filled(错位)` → `empty` + 入槽 in the same call
   * stack, then `tray:stored {slot, colorIdx, fromRow, fromCol}` — `slot` =
   * 实际落位. Every refusal branch is ZERO-EVENT (满槽禁取珠 §3.13; locked/就位
   * taps get their 极轻反馈 from the S2/view layer, never from here).
   *
   * @returns true only when the retrieval was stored.
   */
  retrieveBead(row: number, col: number, flightOrder = 0, flightCount = 1): boolean {
    if (this._host.phase !== 'playing') return false;
    this._host.conservation.mark(); // [T-244 二十二批] 哨兵入口（盘→托）
    const verdict = judgeRetrieve(this._host.grid, this._host.tray, row, col);
    if (verdict.outcome === 'stored') {
      // `[WXG-T-1359 · spec §2.4]` 取回有效操作 ⇒ 消隐定位三拍与当前局内引导泡。
      this._host.fx.dismissLocateSpotlight();
      this._host.dismissInRunGuide();
      // [WXG-T-1149] insertGrouped 可能把既有珠右移；先重映射旧飞行，再登记新目标。
      this._host.fx.shiftTrayFlightTargets(verdict.slot, 1);
      // [T-244 九批] 旧托盘队列保留作快照/单测兼容；Task 4 的可见飞行另走定长池。
      this._host.fx.pushTrayLand(verdict.slot);
      this._host.fx.pushBoardToTray(row, col, verdict.slot, verdict.colorIdx, flightOrder, flightCount);
      this._host.clockArmed = true; // [WXG-T-1084] 取回生效（盘面减少 = 走了一步）⇒ 起跑
      // `[WXG-T-1286 · spec §3.3 Q1=A]` 盘→托取回在**活跃连击期**内续窗：首颗（单颗取回
      // 与整组取回 `flightOrder === 0`；整组只续一次）且普通模式有活跃 streak ⇒
      // `_placeWindow = min(当前档满窗, _placeWindow + 当前档满窗 × 0.4)`；同一落子间隙
      // 仅续 1 次（`_retrieveExtendedSincePlace`），下次有效落子复位续窗权。零增 streak、零发事件。
      if (
        flightOrder === 0 &&
        this._host.mode === 'normal' &&
        this._host.placeStreak > 0 &&
        this._host.placeWindow > 0 &&
        !this._host.retrieveExtendedSincePlace
      ) {
        const fullWindow = flowComboWindowForTier(flowComboTierForStreak(this._host.placeStreak));
        this._host.placeWindow = Math.min(
          fullWindow,
          this._host.placeWindow + fullWindow * FLOW_COMBO_RETRIEVE_EXTEND_RATIO,
        );
        this._host.retrieveExtendedSincePlace = true;
      }
      this._host.emit('tray:stored', {
        slot: verdict.slot,
        colorIdx: verdict.colorIdx,
        fromRow: verdict.fromRow,
        fromCol: verdict.fromCol,
      });
      this._host.conservation.check('取回落槽 retrieve'); // 珠离格必入槽，一处漏写即报
      // `[WXG-T-1359 · spec §2.4]` 托盘入珠后首次场景引导（同色 ≥2 / 空槽 ≤2）。
      this._host.afterTrayInsert();
      return true;
    }
    // All refusals are silent by design; only impossible coordinates log.
    if (verdict.reason === 'out-of-bounds') {
      console.warn(`[beads] retrieve out of bounds (${row},${col}) — ignored`);
    }
    return false;
  }

  /**
   * 整组取回（WXG-T-148 裁定③④；**v2.4 WXG-T-204 落槽回退自动归类**）：把 board
   * 锚的错位珠组**一次**收进托盘，落位 = `insertGrouped` 逐颗自动归类（同色成块、
   * 紧凑无洞），点击空槽仅作 4b 触发、不参与定位（推翻 WXG-T-168 点槽定落位）。
   *
   * **容量口径（WXG-T-204）**：可收数 `count = min(组大小, tray.freeCount)` ——
   * 有多少空槽收多少颗；所收 = 组珠**消费序的前 `count` 颗**（【WXG-T-186】序 =
   * 拾取时算好的 `planConsumeOrder` 剥皮序，与直填共用）。收满 ⇒ 锚清；未收满 ⇒
   * 余珠留 board、**锚改指剩余首颗**（可续点，锚变更不发事件）。`freeCount = 0`
   * ⇒ 拒绝（零事件零状态写，满槽禁取珠 §3.13 的组化推广）。
   *
   * 逐颗复用 `retrieveBead`（judgeRetrieve 逐颗原子 + 逐颗 `tray:stored`）。
   *
   * @returns 至少收进 1 颗即 true。
   */
  retrieveSelectedGroup(): boolean {
    if (this._host.phase !== 'playing') return false;
    const anchor = this._host.boardSelected;
    if (!anchor) return false;
    if (this._host.tray.freeCount === 0) return false; // 满槽：无任何空槽
    // EP15-S3：录像 `slot` = 调用时首个空槽（重演侧 `applyBotCommand` 同口径校验）。
    const slot = this._host.tray.firstFree();
    // 消费序已在拾取那一下算好（`anchor.order` 剥皮序，与直填共用）⇒ 逐颗从消费序首部归类收进。
    const ordered = anchor.order;
    const count = Math.min(ordered.length, this._host.tray.freeCount);
    let consumed = 0;
    for (let i = 0; i < count; i++) {
      const c = ordered[i]!;
      if (!this.retrieveBead(c.row, c.col, i, count)) break; // 保守中断（理论不可达：freeCount 已足）
      consumed++;
    }
    // [T-Fix-02 · spec §3.6] 成功取回（≥1 颗入槽）⇒ 选中停顿态复位（整组清锚 /
    // 部分收纳改指余首两条腿都算新操作；resetKey = false，锚键变化腿自会重计时）。
    this._host.resetSelectedIdle();
    if (consumed >= ordered.length) {
      this._host.boardSelected = null; // 整组离格 ⇒ 锚失效
      // [WXG-T-1151 · TODO-FLOW-05 DEC-2 路径 B] 黄金连招挂起（spec §3.4）：本次取回
      // **新露空格底色位图** + 首格底色 ⇒ 延迟到入槽飞行收尾软预选托盘同色。
      let exposedMask = 0;
      for (let i = 0; i < consumed; i++) {
        const c = ordered[i]!;
        const cell = this._host.grid.cell(c.row, c.col);
        if (cell && cell.state === 'empty' && cell.colorIdx > 0) exposedMask |= 1 << cell.colorIdx;
      }
      const hole = ordered[0]!;
      const holeCell = this._host.grid.cell(hole.row, hole.col);
      this._armSmartSelect(2, hole.row, hole.col, holeCell ? holeCell.colorIdx : -1, exposedMask);
    } else {
      // 部分收纳：剩余珠仍在格上 ⇒ 头珠改指剩余序首（消费序下颗 = 下一个该揭的珠）；
      // 选豆点 anchorRow/Col 恒不变（用户裁定 2026-09-20）。
      const rest = ordered.slice(consumed);
      const head = rest[0]!;
      this._host.boardSelected = {
        row: head.row,
        col: head.col,
        anchorRow: anchor.anchorRow,
        anchorCol: anchor.anchorCol,
        color: anchor.color,
        order: rest,
      };
    }
    this._host.lastValidActionMs = this._host.runClockMs; // `[WXG-T-1351]` 有效取回刷新
    this._host.castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效取回即止短冻结
    this._host.reportCommand('retrieveSelectedGroup', { slot });
    return this._host.countAction(true);
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 盘面是否存在该色 `empty` 空格
   * （= 直填可行域，与快照 `emptyColorMask` 同判据源；纯扫格零分配，仅点击帧调用）。
   */
  _hasEmptyOfColor(color: number): boolean {
    for (let row = 0; row < this._host.grid.rows; row++) {
      for (let col = 0; col < this._host.grid.cols; col++) {
        const cell = this._host.grid.cell(row, col)!;
        if (cell.state === 'empty' && !cell.void && cell.colorIdx === color) return true;
      }
    }
    return false;
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 闪烁引导**最近同色空格**直填（spec §3.3）：
   * 单遍扫格取距被点锚格切比雪夫最近（并列行主序）的该色 `empty` 格，交
   * `FeedbackFx.armDirectFillHint` 起 `DIRECT_FILL_FLASH_MS` 定时；零状态写、零事件。
   */
  _armDirectFillHintForColor(color: number, fromRow: number, fromCol: number): void {
    let bestRow = -1;
    let bestCol = -1;
    let bestDist = Infinity;
    for (let row = 0; row < this._host.grid.rows; row++) {
      for (let col = 0; col < this._host.grid.cols; col++) {
        const cell = this._host.grid.cell(row, col)!;
        if (cell.state !== 'empty' || cell.void || cell.colorIdx !== color) continue;
        const d = Math.max(Math.abs(row - fromRow), Math.abs(col - fromCol));
        if (d < bestDist) {
          bestDist = d;
          bestRow = row;
          bestCol = col;
        }
      }
    }
    if (bestRow >= 0) this._host.fx.armDirectFillHint(bestRow, bestCol);
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C/2A]` 满槽告警闭环（spec §3.3 / §6-4）：
   * FX 呼吸描边计时（`TRAY_FULL_ALERT_MS`）+ `tray:full` 事件（A05-14 恰 1 次
   * `sfx_tray_full`）；**零状态写**，锚保留可续点。
   */
  _triggerTrayFullAlert(): void {
    this._host.fx.armTrayFullAlert();
    this._host.emit('tray:full', {});
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 挂起智能续选软切入（计划 §3.2-1）。
   *
   * 三道门任一命中即**不挂**：设置关 / 非 playing 相位 / 单色齐备光带在臂（让位门）。
   * ⛔ 绝不代执行不可逆写入——本函数只挂**预选**（锚 + 事件），落子/取回仍由玩家点击触发。
   */
  _armSmartSelect(path: number, refRow: number, refCol: number, color: number, mask = 0): void {
    if (!this._host.settings.values.smartAutoSelect) return;
    if (this._host.phase !== 'playing') return;
    this._host.smartPath = path;
    this._host.smartRefRow = refRow;
    this._host.smartRefCol = refCol;
    this._host.smartColor = color;
    this._host.smartMask = mask;
    this._host.smartMs = SMART_AUTO_SELECT_DELAY_MS;
  }

  /** 清空智能续选挂起槽（手动换选 / 道具 / 换关 / 离 playing ⇒ 立即作废，spec §3.4 取消护栏）。 */
  _cancelSmartSelect(): void {
    this._host.smartMs = 0;
    this._host.smartPath = 0;
    this._host.smartColor = -1;
    this._host.smartMask = 0;
  }

  /**
   * `[WXG-T-1151 · T-Fix-01]` 把当前可视设计矩形（x: `0..tuning.width`；
   * y: `PUZZLE_BAND.yMin..yMax`）按 `hitGridCell` 同款无缝网格口径换算成格范围，
   * 写入 `_smartBounds` scratch 返回（⛔ 零分配）。`_layout` 已折叠相机
   * （left/top 含 pan、pitch 含 zoom，丁-3「布局即相机」），无需再读 zoom/offset。
   * 整盘越出视口时夹后得到 `min > max` 空区间 ⇒ 树③天然不触发。
   */
  _computeSmartBounds(): { minRow: number; maxRow: number; minCol: number; maxCol: number } {
    const lay = this._host.layout;
    const b = this._host.smartBounds;
    b.minCol = Math.max(0, Math.floor((0 - lay.left) / lay.pitch));
    b.maxCol = Math.min(lay.cols - 1, Math.floor((this._host.tuning.width - lay.left) / lay.pitch));
    b.minRow = Math.max(0, Math.floor((lay.top - PUZZLE_BAND.yMax) / lay.pitch));
    b.maxRow = Math.min(lay.rows - 1, Math.floor((lay.top - PUZZLE_BAND.yMin) / lay.pitch));
    return b;
  }

  /**
   * 智能续选排空腿（`update` 每帧至多一次；到点即消费，无论成败）。
   * 执行门（spec §3.4）：倒计时归零 + `!fx.hasActiveFlights && !fx.isColorWaveActive
   * && phase==='playing' && !grid.isComplete() && settings.smartAutoSelect && assist!=='bot'
   * && 无当前锚（boardSelected===null && tray.selectedSlot<0）`。
   * 光带 / 飞行未收尾 ⇒ 保持挂起延后重试（100ms 后再查）。
   */
  _runSmartSelect(): void {
    const path = this._host.smartPath;
    if (path === 0) { this._host.smartMs = 0; return; }
    if (this._host.fx.hasActiveFlights || this._host.fx.isColorWaveActive) {
      // 飞行 / 光带未收尾 ⇒ ⛔ 不闪切抢焦点：**保持挂起延后重试**（100ms 后再查，
      // 收尾即软切；计划 §3.2-1「光带期间禁止预选」的落地口径 = 让位等待，非永久作废）。
      this._host.smartMs = 100;
      return;
    }
    // 以下一律**消费挂起槽**（无论成败）；先取快照标量再清空。
    const color = this._host.smartColor;
    const mask = this._host.smartMask;
    const refRow = this._host.smartRefRow;
    const refCol = this._host.smartRefCol;
    this._cancelSmartSelect();
    if (!this._host.settings.values.smartAutoSelect) return;
    if (this._host.phase !== 'playing') return; // 过关/面板期间禁用门
    if (this._host.assist === 'bot') return; // 托管不代打（spec §3.4 执行门）
    if (this._host.grid.isComplete()) return; // 已过关 ⇒ 交过关流程
    // 玩家已 0 成本互斥换选（或同色残余锚仍在）⇒ 软预选让位，⛔ 不得抢锚。
    if (this._host.boardSelected !== null || this._host.tray.selectedSlot >= 0) return;
    // 提案 = 纯函数决策器（spec §3.2；Path B 严格连招，⛔ 不回落 Path A 树）。
    // Path A 传可视窗格范围（T-Fix-01）：树③软提示仅在残组至少 1 颗落在视口内才触发。
    const proposal = path === 2
      ? decideSmartAutoSelectAfterRetrieve(this._host.tray, mask, color)
      : decideSmartAutoSelectAfterPlace(this._host.grid, this._host.tray, refRow, refCol, this._computeSmartBounds());
    if (proposal === null) return; // 树④ 无确定下家 ⇒ 锚回 none（本已 none，零动作）
    if (proposal.kind === 'tray') {
      this.selectTraySlot(proposal.slot, true);
      // [WXG-T-1205 · spec §3.6] 续选切色防失焦：命中同色空格 ⇒ 顺手挂 1 次定位脉冲
      //（纯表现，不推镜头、不发声、不写存档）。
      const bandCx = DESIGN_W / 2;
      const bandCy = (PUZZLE_BAND.yMin + PUZZLE_BAND.yMax) / 2;
      if (
        pickActiveLocateTarget(this._host.grid, this._host.tray, proposal.colorIdx, bandCx, bandCy, this._host.layout, this._host.locateScratch)
        && this._host.locateScratch.kind === 'empty'
      ) {
        this._host.armLocateHint(this._host.locateScratch.row, this._host.locateScratch.col, proposal.colorIdx, 3, 1);
      }
    } else {
      this.selectBoardBead(proposal.row, proposal.col, true);
      // [WXG-T-1205 · spec §3.6] board 提案 ⇒ 直接指向该错位珠（防切色失焦同判例）。
      this._host.armLocateHint(proposal.row, proposal.col, proposal.colorIdx, 3, 3);
    }
  }

  /**
   * The S2 → S3 route: place the selected bead group, then handle every outcome.
   * v2.0 E2：归位前置「锚 = tray」由调用方（`_routeGridEmpty`）保证；本方法收窄为
   * 纯裁决应用——原 `slot<0` 轻提示分支已迁到路由层（`_routeGridEmpty` 方法头注），
   * 这里只保留旁路防御（无选中零事件拒绝，不再提示）。
   *
   * **v2.1 组批量填充（bead-grid §2.3 路径 B 第 3 步，WXG-T-158 裁定③④）**：
   * 被点格匹配 ⇒ 从被点格起 8 向 BFS、不限步数，沿「`empty` 且底色 = 组色」的
   * 连通空格蔓延，至多填 `min(组珠数, 连通格数)` 格（被点格必最先填，其余按 BFS
   * 距层就近）；每格一份逐颗 `bead:placed`（同调用栈串行发完，每颗携各自来源槽
   * = 组块尾部倒序取珠，保持归类紧凑不变式）。**部分填充（裁定③）**：珠不够 ⇒
   * 点到珠为止；珠有余 ⇒ 剩余珠保持 `selected`（锚不变可续点）；组清空 ⇒ 锚自然
   * 回 none。不匹配/不可填目标 = 既有 rejected/ignored 单格口径不变（整组留托盘）。
   */
  _placeSelected(row: number, col: number): boolean {
    const slotHead = this._host.tray.selectedSlot;
    if (slotHead < 0) return false; // 防御：无锚不该到达（路由层已拦截并提示）
    this._host.conservation.mark(); // [T-244 二十二批] 哨兵入口（托→盘）
    const colorIdx = this._host.tray.selectedColor;
    const groupSize = this._host.tray.selectedCount;
    const verdict = judgePlacement(this._host.grid, row, col, colorIdx, slotHead);

    switch (verdict.outcome) {
      case 'placed': {
        // `[WXG-T-1359 · spec §2.4]` 有效落子 ⇒ 消隐定位三拍与当前引导泡（零吞输入）。
        this._host.fx.dismissLocateSpotlight();
        this._host.dismissInRunGuide();
        // [WXG-T-1166 · TODO-AV-03] 落子批前开批（本分支 `judgePlacement` 已写入被点格 ⇒
        // 必落 ≥1 颗；rejected/ignored 分支不经此处，⛔ 被拒不误推进音阶基准）。
        this._host.fx.beginPlaceBatch();
        // 填充序：被点格最先，其余 = planGroupFill（BFS 距层，至多组珠数 −1）。
        const cells: { row: number; col: number }[] = [
          { row: verdict.row, col: verdict.col },
        ];
        if (groupSize > 1) {
          const rest = planGroupFill(
            this._host.grid,
            verdict.row,
            verdict.col,
            colorIdx,
            groupSize - 1,
          );
          for (let i = 0; i < rest.length; i++) cells.push(rest[i]!);
        }
        // [WXG-T-1153 · TODO-FLOW-06] 本批实际落格数（自主退场门计数口径）。
        let placedCount = 0;
        // [WXG-T-1286 · spec §3.3] 动作拍锚点：整批结束只判一次（末落格 + 是否有飞行在途）。
        let lastRow = -1;
        let lastCol = -1;
        let pushedAnyFlight = false;
        // [WXG-T-1291 · spec §3.4] 过关结算须在动作拍记账之后（末拍落珠分/加时进本局分）。
        let levelCleared = false;
        for (let i = 0; i < cells.length; i++) {
          const c = cells[i]!;
          // 逐颗：从组块尾部取珠（块尾离格 ⇒ 紧凑不变式保持）。
          const slot = this._host.tray.selectedLastSlot;
          if (slot < 0) break; // 防御：珠与格严格配对，理论不可达
          // 首格 = 被点格，已由 `judgePlacement` 写入；后续 BFS 格在此落子。
          if (i > 0 && !this._host.grid.fill(c.row, c.col, colorIdx)) break; // 防御：格已被占
          if (this._host.tray.takeBead(slot)) this._host.fx.shiftTrayFlightTargets(slot, -1);
          // [WXG-T-1147 · TODO-FLOW-02] 先 push 后 emit：`bead:placed` 总线即时声的批量抑制门
          // 读得到已建队列 ⇒ 本批发声改由触底拍接管（事件序逐颗不变）。
          // [T-244 修正 · 2026-10-04 用户报「没有错峰落子/没有下压/顺序不由近及远」]
          // 病灶：本循环每颗调 `FeedbackFx.armPlace`（**G1 单槽**）⟹ 逐颗互相覆盖，只有**最后一颗**
          // 有落座动画 ⟹ 组批量时：无错峰、无下压、顺序无从谈起（**首版挂错了路径**——
          // 只挂了 board 锚直填 `_tryDirectFillFromBoard`，而游戏主流程是本托盘锚路径）。
          // 修法：走 `_groupLandFx` 队列（step = 与**点击落珠位置**的距离）。
          //
          // [T-244 修正三批 · 2026-10-04 用户裁定「**所有落珠的空格**都播动画，延迟按与点击位置的
          // 距离决定，由近及远」] ⟹ **取消「组批量才播」的限制**：单颗（`groupSize === 1`）也走队列。
          // ⛔ 单颗时只有环 0 ⟹ 偏移 0 ⟹ 立即起播（与原 G1 单槽同帧起播等价，**无额外延迟**），
          //   观感连续性不断；`placeProgress` 不再被 arm（G1 单槽仅保留给 `_placeSelected` 之外的
          //   单格路径，如解环器相 A），故直喂 snapshot 的既有测试仍零感知。
          // [T-244 修正三批] 取消「组批量才播」限制：单颗也走队列；单颗 = 序号 0 ⟹ 零延迟起播。
          // `placeProgress` 不再被 arm（G1 单槽仅留给解环器相 A）⟹ 直喂 snapshot 的测试零感知。
          // [T-244 修正四批 · 用户裁「乙」] step = **落珠序号**（`i` = 填充序）⟹ 每颗都错峰（蛇形）。
          // ⛔ 撤销修正二批的「环号 + 同环同时」：用户明确改口径为**按落珠顺序**逐颗延迟。
          // 「由近及远」仍成立 —— `planGroupFill` 的填充序本身 = 被点格 + BFS 由近及远。
          this._host.fx.pushGroupLand(c.row, c.col, i);
          if (this._host.fx.pushTrayToBoard(slot, c.row, c.col, colorIdx, i, cells.length)) {
            pushedAnyFlight = true;
          }
          lastRow = c.row;
          lastCol = c.col;
          this._host.emit('bead:placed', { row: c.row, col: c.col, colorIdx, slot });
          placedCount++;

          if (this._host.mode === 'sprint') {
            const score = this._host.sprint.onPlaced();
            if (score.tierUp !== null) {
              // §2.5 特效三档随倍率档触发；派生项：重叠时只播**最高档**。
              const spec = comboVfxSpec(score.tierUp);
              if (spec) this._host.fx.armCombo(spec, c.row, c.col);
              this._host.emit('combo:up', {
                streak: score.streak,
                multiplier: score.multiplier,
                tier: score.tierUp,
              });
            }
            // Stage full → immediate switch (≤1 frame), bonus time applied
            // BEFORE this frame's timer tick (C8: stage first).
            if (this._host.grid.isComplete()) {
              this._completeStage(); // ⚠️ 换关会重置托盘 ⇒ 必须终止本批剩余格
              break;
            }
          } else if (this._host.grid.isComplete()) {
            // Cleared-priority: the same frame can never also judge a failure —
            // the machine leaves PLAYING before the timer ticks again (S1 §8-5).
            // `[WXG-T-1291 · spec §3.4]` 先记完成并在批尾动作拍记账后转相，避免末拍落珠分漏结算。
            levelCleared = true;
            break; // 过关已判 ⇒ 不再续填（同帧口径与单珠版一致）
          }
        }
        // [WXG-T-1286 · spec §3.3] 整批结束判一次动作拍（替代旧逐颗 `_armPlaceCombo` +
        // `_flushPlaceCombo`）：待末珠触底帧引爆；池满退化（无飞行）当帧立即点火。
        // `[WXG-T-1291 · spec §3.4]` 必须早于 `level-clear` 转相（结算读 `_runFlowScore` / D-4 账）。
        if (placedCount > 0 && this._host.mode === 'normal') {
          this._host.armPlaceActionBeat(lastRow, lastCol, this._host.fx.activeBatchId, pushedAnyFlight, placedCount, false);
        }
        if (levelCleared) this._host.transitionTo('level-clear');
        // [WXG-T-1153 · TODO-FLOW-06] 自主落子退场门（替代旧「首次单颗落子即写 onboarded」腿）：
        // 本组有实际落格 ⇒ 组数 +1、颗数 +placedCount；双门（≥3 组且 ≥6 颗）同满才落盘。
        // 计数不受首关触发门约束（老玩家在任何关自主玩够即视为已会，退场防反复写档）。
        if (placedCount > 0 && !this._host.onboardDone && this._host.mode === 'normal') {
          this._host.onboardPlacedGroups += 1;
          this._host.onboardPlacedBeads += placedCount;
          if (isAutonomousOnboardingComplete(this._host.onboardPlacedGroups, this._host.onboardPlacedBeads)) {
            this._completeOnboarding();
          }
        }
        // 载体④：落子成功 ⇒ 逃生路已走通，闩锁复位。
        this._host.trayFullRejected = false;
        // [T-Fix-02 · spec §3.6] 成功落子 ⇒ 选中停顿态复位（同色残余锚键不变、
        // 重新计时 4.5s；已触发过的旗复位 ⇒ 残余组不丢兜底）。
        this._host.resetSelectedIdle();
        // [WXG-T-1151 · TODO-FLOW-05 DEC-2 路径 A] 本批清空托盘组锚（无同色残余）⇒
        // 挂起软预选（决策树②③④，参照点 = 本批末颗落子格）。组未清 ⇒ 树①「同色残余
        // 保持」天然成立（锚还在，`_runSmartSelect` 首行即弃）。
        if (this._host.tray.selectedSlot < 0 && cells.length > 0) {
          const last = cells[cells.length - 1]!;
          this._armSmartSelect(1, last.row, last.col, -1);
        }
        // `[WXG-T-1291 · spec §3.4]` 动作拍已在本批落子后、转相前记账（见上）。
        this._host.lastValidActionMs = this._host.runClockMs; // `[WXG-T-1351]` 有效落子刷新
        this._host.castFreezeRemainingSec = 0; // `[WXG-T-1356 · I-5]` 有效落子即止短冻结
        this._host.conservation.check('托盘落子 place'); // 每填一格必少一珠，混色重排写坏即报
        return true;
      }
      case 'rejected': {
        if (verdict.reason === 'invalid-color') {
          console.warn(
            `[beads] invalid colorIdx ${verdict.colorIdx} at (${verdict.row},${verdict.col}) — rejected`,
          );
        }
        this._host.emit('bead:rejected', {
          row: verdict.row,
          col: verdict.col,
          colorIdx: verdict.colorIdx,
        });
        // GAP-04 `wrong` 态：仅颜色不匹配（mismatch）触发拖动+danger 描边；
        // `invalid-color`（越界编程错）只 console.warn，不给玩家反馈。
        if (verdict.reason === 'mismatch') {
          this._host.fx.armWrong(verdict.row, verdict.col);
          // `[WXG-T-1349 · spec §3.6]` 选中态错色拒填计数（连 2 次 ⇒ 当场轻环，废 20s 退避）。
          this._host.noteWrongTap();
          // 载体④：满槽 + 色拒 ⇒ 闩锁置真（投影据此把 hint 指回可直填格）。
          if (this._host.tray.freeCount === 0) this._host.trayFullRejected = true;
        }
        if (this._host.mode === 'sprint') {
          const reason = this._host.sprint.onRejected();
          this._host.emit('combo:break', { reason });
        } else {
          // [WXG-T-434] 普通模式：错色落子 = 立即断连（与冲刺 `wrong` 同语义）。
          // `ignored` 分支（占用 / 锁定）**不断连** —— 那是无效点击而非失误。
          this._host.breakPlaceCombo('wrong');
        }
        return false;
      }
      case 'ignored': {
        // Locked/occupied are silent (zero events, zero noise); only truly
        // invalid coordinates deserve a warning (bead-grid §6).
        if (verdict.reason === 'out-of-bounds') {
          console.warn(`[beads] placement out of bounds (${verdict.row},${verdict.col}) — ignored`);
        }
        // G7（WXG-T-152 / §1.6.7）：触发口径 = 裁决 `ignored` 且 reason ∈
        // {occupied, locked} ⇒ 极轻非惩罚反馈（仍零事件，只起表现层计时槽）。
        // out-of-bounds / no-color 不触发；真链 5c 与同格 250ms 门天然去重。
        if (verdict.reason === 'occupied' || verdict.reason === 'locked') {
          this._host.armDeniedFx(verdict.row, verdict.col);
        }
        return false;
      }
      default:
        return false;
    }
  }

  /** Stage completed: score bonus + time bonus (C8: before the frame's timer tick). */
  _completeStage(): void {
    const advance = this._host.sprint.onStageComplete();
    this._host.timer.addTime(STAGE_BONUS_TIME, this._host.sprintCap);
    this._host.loadStage(advance.stageIndex);
    this._host.emit('sprint:stage', {
      stageIndex: advance.stageIndex,
      nextParams: advance.nextParams,
    });
  }

  /** Sprint run over: persist records and broadcast the settlement. */
  _recordSprintEnd(): void {
    const score = this._host.sprint.score;
    const bestStage = this._host.sprint.bestStage;
    this._host.isNewBest = score > this._host.sprintBestScore;
    const save = this._host.save;
    if (save && this._host.isNewBest) {
      save.patch({
        sprintBestScore: score,
        sprintBestStage: Math.max(this._host.sprintBestStage, bestStage),
      });
      if (save.save()) this._host.onSaveWritten?.();
      this._host.sprintBestScore = score;
      this._host.sprintBestStage = Math.max(this._host.sprintBestStage, bestStage);
    }
    // settleScore: for a sprint run the leaderboard value IS the run score.
    this._host.emit('sprint:ended', { score, bestStage, settleScore: score });
  }

  /**
   * `[WXG-T-1153 · TODO-FLOW-06]` 引导退场统一落点：置内存标记 + 显式落盘（BD-32 判例：
   * patch 只置 dirty，杀进程 flush 前丢写 ⇒ 低频一次性直接 `save()`）。幂等：调用方已守
   * `!_onboardDone`，后续落子零 S8 写（守 §8-11「放置不触存档」）。
   */
  _completeOnboarding(): void {
    this._host.onboardDone = true;
    this._host.save?.patch({ onboarded: true });
    if (this._host.save?.save()) this._host.onSaveWritten?.();
  }

  /**
   * `[WXG-T-1153 · TODO-FLOW-06]` 盘内直填退场门（`BoardTapRouterHost.onDirectFillCompleted`
   * 接线）：首次盘内直填落地（`placedCount > 0`）即完成引导 —— 三步闭环的「体验直填」达成。
   */
  _onOnboardingDirectFill(placedCount: number): void {
    // [T-Fix-02 · spec §3.6] 直填落盘（BoardTapRouterHost.onDirectFillCompleted 回调）
    // = 一次成功玩家操作 ⇒ 选中停顿态复位（与落子/取回同判例）。
    if (placedCount > 0) this._host.resetSelectedIdle();
    if (placedCount > 0 && !this._host.onboardDone && this._host.mode === 'normal') this._completeOnboarding();
  }
}
