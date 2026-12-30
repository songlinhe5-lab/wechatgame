/**
 * `[WXG-T-1428 · spec §3.1]` Layer A 强引导导演（`TutorialDirector`）：纯状态机、引擎无关、零分配。
 * 入槽优先级 `scene1 > scene3 > scene4 > scene4b`、同局最多 1 次、模式屏蔽与四枚持久化布尔镜像；
 * 场景步进 / 挖洞几何 / 点击拦截统一由 `stepRun(dt, host)` / `routeTap(x, y, host)` 驱动
 *（宿主经结构接口 `TutorialRunHost` 注入，⛔ 反引 game 层；`systems/` 内可引 config / entities）。
 * 冻表由调用方（`step-hint-coordinator`）按 `active` 冻结主钟并计入 `_freezeTotalSec`。
 */
import { LOCATE_HINT_RECT, type GridLayout } from '../config/tuning/board-camera.js';
import { TRAY_BASE_SLOTS, TRAY_COLS, TRAY_SLOT, TOUCH_MIN, expandButtonLayout, trayLayout } from '../config/tuning/board-tray.js';
import { DEFAULT_POWERUP_LOADOUT, POWERUP_TYPES, type AllPowerupType, type PowerupLoadout, type PowerupType } from '../config/tuning/gameplay-powerups.js';
import { DESIGN_H, DESIGN_W } from '../config/tuning/layout.js';
import { TIMER_CAPSULE } from '../config/tuning/menu-shop-cat.js';
import { MENU_PLACEMENT } from '../config/tuning/menu-showcase.js';
import { TUTORIAL_FIREFLY_MS, TUTORIAL_MISS_PULSE_MS, TUTORIAL_STEP1_AUTO_MS, TUTORIAL_URGENT_SEC } from '../config/tuning/motion-hint.js';
import { powerupCardRects } from '../config/tuning/powerup-layout.js';
import type { BeadGrid } from '../entities/grid.js';
import type { Tray } from '../entities/tray.js';
import { findScene1EmptyOfColor, findScene1MisplacedCluster, type Scene1TargetResult } from './onboarding.js';

export type TutorialSceneId = 'scene1_opening' | 'scene3_tray_expand' | 'scene4_stuck_powerup' | 'scene4b_urgent_hourglass';
export const TUTORIAL_SCENE_PRIORITY: readonly TutorialSceneId[] = Object.freeze([
  'scene1_opening', 'scene3_tray_expand', 'scene4_stuck_powerup', 'scene4b_urgent_hourglass',
] as TutorialSceneId[]);
export type TutorialFlagKey =
  | 'trayExpandFirstFreeUsed' | 'tutorialTrayExpandDone' | 'tutorialPowerupDone' | 'tutorialHourglassDone';
export interface TutorialFlags {
  readonly trayExpandFirstFreeUsed: boolean;
  readonly tutorialTrayExpandDone: boolean;
  readonly tutorialPowerupDone: boolean;
  readonly tutorialHourglassDone: boolean;
}
export const NO_TUTORIAL_FLAGS: TutorialFlags = Object.freeze({
  trayExpandFirstFreeUsed: false, tutorialTrayExpandDone: false, tutorialPowerupDone: false, tutorialHourglassDone: false,
});
export const TUTORIAL_SCENE1_STEP = { CLOCK: 1, LOCATE_HINT: 2, MISPLACED_GROUP: 3, TRAY_SLOT: 4, SAME_COLOR_GROUP: 5, VACATED_CELL: 6, LANDING_WAIT: 7 } as const;
export const TUTORIAL_SCENE1_LAST_STEP = 7;
/**
 * 场景 1–4b 右上角轻「跳过」视觉框（设计 px，y-up）；视图与点击路由共用。
 * `[2026-12-26 方案 A]` 命中热区同心外扩至 `TUTORIAL_SKIP_HIT_H = TOUCH_MIN (88)`，满足 wxgame-ux-spec §3/§7。
 */
export const TUTORIAL_SKIP_RECT = Object.freeze({ x: DESIGN_W - 14 - 112, w: 112, h: 44 });
export const TUTORIAL_SKIP_HIT_H = TOUCH_MIN;
/** 「跳过」热区垂直中心：与设置齿轮同高（`H - capsuleBottom - safeGap - TOUCH_MIN/2`）。 */
export function tutorialSkipCenterY(hudDy: number | undefined): number {
  return DESIGN_H + (hudDy ?? 0) - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
}

export interface TutorialGate {
  mode: 'normal' | 'sprint' | 'daily' | 'zen';
  replaySandbox: boolean;
  assistActive: boolean;
}
export interface TutorialTriggerConditions extends TutorialGate {
  onboardDone: boolean; levelIndex: number; level1ClearedBefore: boolean;
  trayNearlyFull: boolean; trayExpandable: boolean; stuck: boolean;
  castablePowerups: number; remainingSec: number; hourglassCount: number;
}

/** 宿主只读 / 回调面（`StepHintCoordinatorHost` 结构满足；`fx` 取最小形状）。 */
export interface TutorialRunFx {
  readonly tutorial: TutorialDirector;
  readonly powerupFxActive: boolean;
  readonly placeFxBusy: boolean;
  readonly hasActiveFlights: boolean;
  readonly groupLanding: boolean;
  readonly trayExpandDone: boolean;
}
export interface TutorialRunHost {
  readonly tutorialEnabled?: boolean;
  /** `[2026-12-26 方案 A]` 寻珠钮开关（直接复用宿主 `flowModifiers.locateEnabled`）；未开启时步 1 跳过已退役的步 2 直入步 3。 */
  readonly flowModifiers?: { readonly locateEnabled?: boolean };
  readonly levels: readonly { readonly id: number }[];
  readonly mode: 'normal' | 'sprint' | 'daily' | 'zen';
  readonly assist: 'off' | 'bot';
  readonly replaySandbox?: boolean;
  readonly onboardDone: boolean;
  readonly levelIndex: number;
  readonly level1ClearedBefore?: boolean;
  readonly hourglassInventoryCount: number;
  readonly hourglassSlotEnabled?: boolean;
  readonly activePowerupSlots?: PowerupLoadout;
  readonly tray: Tray;
  readonly grid: BeadGrid;
  readonly layout: GridLayout;
  readonly timer: { readonly remaining: number };
  readonly fx: TutorialRunFx;
  readonly freezeRemainingSec: number;
  readonly hudDy?: number; readonly safeTop?: number; readonly capsuleBottom?: number;
  /** `[WXG-T-1428 · T-Fix-02]` 某道具当下是否真实可免费/有库存**直接施放**（不触发购买确认弹窗）；缺省 ⇒ 不做经济校验（向后兼容）。 */
  powerupCastable?(type: AllPowerupType): boolean;
  /** `[WXG-T-1428 · T-Fix-02]` Scene 4 效果落地后一次性提交扣次（见 `powerup-coordinator.commitTutorialScene4Consume`）。 */
  commitTutorialScene4Consume?(): void;
  boardSelected: { readonly row: number; readonly col: number; readonly color: number } | null;
  clockArmed: boolean;
  consumedTap: boolean;
  trayDrawRows(): number;
  readTutorialFlags?(): TutorialFlags;
  markTutorialFlag?(flag: TutorialFlagKey, value: boolean): void;
  completeOnboarding?(): void;
}

/** 场景 1 目标解析复写 scratch（模块级定长，零分配）。 */
const _target: Scene1TargetResult = { row: -1, col: -1, colorIdx: -1, minRow: -1, maxRow: -1, minCol: -1, maxCol: -1 };

export class TutorialDirector {
  private _scene: TutorialSceneId | '' = '';
  private _step = 0;
  private _triggeredThisRun = false;
  private _elapsedMs = 0;
  private _targetRow = -1;
  private _targetCol = -1;
  private _targetSlot = -1;
  private _holeX = 0;
  private _holeY = 0;
  private _holeW = 0;
  private _holeH = 0;
  private _missTaps = 0;
  private _missPulseElapsedMs = -1;
  /** `[WXG-T-1434]` 步 2→3 飞萤过渡已推进毫秒数（`0` = 起始/清零；`-1` = 已到点）。 */
  private _fireflyElapsedMs = 0;
  private _flagTrayExpandFreeUsed = false;
  private _flagTutorialTrayExpandDone = false;
  private _flagTutorialPowerupDone = false;
  private _flagTutorialHourglassDone = false;
  private _flagsSynced = false;
  // 场景步进运行时态（每局 `resetRun` 归零）
  private readonly _conds: TutorialTriggerConditions = {
    mode: 'normal', replaySandbox: false, assistActive: false, onboardDone: false, levelIndex: 0,
    level1ClearedBefore: false, trayNearlyFull: false, trayExpandable: false, stuck: false,
    castablePowerups: 0, remainingSec: 0, hourglassCount: 0,
  };
  private _targetStep = -1;
  private _vacatedColor = 0;
  private _step5Color = 0;
  private _misplacedAtStep6 = 0;
  private _scene4Type: PowerupType | '' = '';
  private _scene4Unplaced = 0;
  /** `[2026-12-26 方案 A]` 步 1→2 是否允许进寻珠钮步；无宿主纯状态机默认 true，宿主按 `flowLocateEnabled` 写入。 */
  private _allowStep2Locate = true;

  get scene(): TutorialSceneId | '' { return this._scene; }
  get step(): number { return this._step; }
  get active(): boolean { return this._scene !== ''; }
  get triggeredThisRun(): boolean { return this._triggeredThisRun; }
  get targetRow(): number { return this._targetRow; }
  get targetCol(): number { return this._targetCol; }
  get targetSlot(): number { return this._targetSlot; }
  get holeX(): number { return this._holeX; }
  get holeY(): number { return this._holeY; }
  get holeW(): number { return this._holeW; }
  get holeH(): number { return this._holeH; }
  get sceneElapsedMs(): number { return this._elapsedMs; }
  get trayExpandFirstFreeUsed(): boolean { return this._flagTrayExpandFreeUsed; }
  get tutorialTrayExpandDone(): boolean { return this._flagTutorialTrayExpandDone; }
  get tutorialPowerupDone(): boolean { return this._flagTutorialPowerupDone; }
  get tutorialHourglassDone(): boolean { return this._flagTutorialHourglassDone; }
  get needsFlagSync(): boolean { return !this._flagsSynced; }

  get missPulseProgress(): number {
    if (this._missPulseElapsedMs < 0) return 0;
    return Math.min(1, this._missPulseElapsedMs / TUTORIAL_MISS_PULSE_MS);
  }

  /** `[WXG-T-1434]` 步 1 自动推进进度（`0..1`；非场景 1 步 1 恒 0）。 */
  get stepAutoProgress(): number {
    if (this._scene !== 'scene1_opening' || this._step !== TUTORIAL_SCENE1_STEP.CLOCK) return 0;
    return Math.min(1, this._elapsedMs / TUTORIAL_STEP1_AUTO_MS);
  }

  /** `[WXG-T-1434]` 步 2→3 飞萤过渡已推进毫秒数（`0` 未激活/清零；`-1` 已过窗）。 */
  get fireflyElapsedMs(): number {
    return this._fireflyElapsedMs;
  }

  syncFlags(trayExpandFirstFreeUsed: boolean, tutorialTrayExpandDone: boolean, tutorialPowerupDone: boolean, tutorialHourglassDone: boolean): void {
    this._flagTrayExpandFreeUsed = trayExpandFirstFreeUsed;
    this._flagTutorialTrayExpandDone = tutorialTrayExpandDone;
    this._flagTutorialPowerupDone = tutorialPowerupDone;
    this._flagTutorialHourglassDone = tutorialHourglassDone;
    this._flagsSynced = true;
  }
  setFlag(flag: TutorialFlagKey, value: boolean): void {
    switch (flag) {
      case 'trayExpandFirstFreeUsed': this._flagTrayExpandFreeUsed = value; return;
      case 'tutorialTrayExpandDone': this._flagTutorialTrayExpandDone = value; return;
      case 'tutorialPowerupDone': this._flagTutorialPowerupDone = value; return;
      case 'tutorialHourglassDone': this._flagTutorialHourglassDone = value; return;
      default: return;
    }
  }
  resetRun(): void {
    this._scene = ''; this._step = 0; this._triggeredThisRun = false; this._elapsedMs = 0;
    this._targetRow = -1; this._targetCol = -1; this._targetSlot = -1;
    this._holeX = 0; this._holeY = 0; this._holeW = 0; this._holeH = 0;
    this._missTaps = 0; this._missPulseElapsedMs = -1; this._fireflyElapsedMs = 0; this._flagsSynced = false;
    this._targetStep = -1; this._vacatedColor = 0; this._step5Color = 0;
    this._misplacedAtStep6 = 0; this._scene4Type = ''; this._scene4Unplaced = 0;
  }
  canTrigger(gate: TutorialGate): boolean {
    return !this._triggeredThisRun && this._scene === ''
      && gate.mode !== 'zen' && !gate.replaySandbox && !gate.assistActive;
  }
  resolveTrigger(c: TutorialTriggerConditions): TutorialSceneId | '' {
    if (!this.canTrigger(c)) return '';
    if (!c.onboardDone && c.levelIndex === 0 && !c.level1ClearedBefore) return 'scene1_opening';
    if (!this._flagTrayExpandFreeUsed && !this._flagTutorialTrayExpandDone && c.trayNearlyFull && c.trayExpandable) return 'scene3_tray_expand';
    if (!this._flagTutorialPowerupDone && c.stuck && c.castablePowerups > 0) return 'scene4_stuck_powerup';
    if (!this._flagTutorialHourglassDone && c.remainingSec > 0 && c.remainingSec <= TUTORIAL_URGENT_SEC && c.hourglassCount > 0) {
      return 'scene4b_urgent_hourglass';
    }
    return '';
  }
  tryTrigger(c: TutorialTriggerConditions): TutorialSceneId | '' {
    const scene = this.resolveTrigger(c);
    if (scene !== '') this.beginScene(scene);
    return scene;
  }
  beginScene(scene: TutorialSceneId): boolean {
    if (this._triggeredThisRun || this._scene !== '') return false;
    this._scene = scene; this._step = 1; this._triggeredThisRun = true; this._elapsedMs = 0;
    this._targetRow = -1; this._targetCol = -1; this._targetSlot = -1;
    this._holeX = 0; this._holeY = 0; this._holeW = 0; this._holeH = 0;
    this._missTaps = 0; this._missPulseElapsedMs = -1; this._fireflyElapsedMs = 0;
    return true;
  }
  private _step1Next(): number {
    return this._allowStep2Locate ? TUTORIAL_SCENE1_STEP.LOCATE_HINT : TUTORIAL_SCENE1_STEP.MISPLACED_GROUP;
  }
  tick(dtMs: number): void {
    const dt = Math.max(0, dtMs);
    if (this._scene !== '') this._elapsedMs += dt;
    if (this._scene === 'scene1_opening' && this._step === TUTORIAL_SCENE1_STEP.CLOCK && this._elapsedMs >= TUTORIAL_STEP1_AUTO_MS) {
      this._step = this._step1Next(); this._elapsedMs = 0;
    }
    if (this._missPulseElapsedMs >= 0) {
      this._missPulseElapsedMs += dt;
      if (this._missPulseElapsedMs >= TUTORIAL_MISS_PULSE_MS) this._missPulseElapsedMs = -1;
    }
    if (this._scene === 'scene1_opening' && this._step === TUTORIAL_SCENE1_STEP.MISPLACED_GROUP && this._fireflyElapsedMs >= 0) {
      this._fireflyElapsedMs += dt;
      if (this._fireflyElapsedMs >= TUTORIAL_FIREFLY_MS) this._fireflyElapsedMs = -1;
    }
  }
  advance(fromStep: number, toStep: number): boolean {
    if (this._scene === '' || this._step !== fromStep) return false;
    this._step = toStep; this._elapsedMs = 0; this.clearMissTaps();
    this._fireflyElapsedMs = 0;
    return true;
  }
  advanceScene1(fromStep: number): boolean { return this.advance(fromStep, fromStep + 1); }
  skipClockStep(): boolean {
    return this._scene === 'scene1_opening' && this.advance(TUTORIAL_SCENE1_STEP.CLOCK, this._step1Next());
  }
  setTarget(row: number, col: number, slot: number): void { this._targetRow = row; this._targetCol = col; this._targetSlot = slot; }
  setHoleRect(x: number, y: number, w: number, h: number): void { this._holeX = x; this._holeY = y; this._holeW = w; this._holeH = h; }
  noteMissTap(): boolean {
    if (this._scene === '') return false;
    this._missTaps += 1;
    if (this._missTaps < 2) return false;
    this._missTaps = 0; this._missPulseElapsedMs = 0;
    return true;
  }
  clearMissTaps(): void { this._missTaps = 0; }
  complete(): boolean {
    if (this._scene === '') return false;
    this._scene = ''; this._step = 0; this._elapsedMs = 0;
    this._targetRow = -1; this._targetCol = -1; this._targetSlot = -1;
    this._holeX = 0; this._holeY = 0; this._holeW = 0; this._holeH = 0;
    this._missTaps = 0; this._missPulseElapsedMs = -1; this._fireflyElapsedMs = 0;
    return true;
  }

  // ─────────────────────────────── 场景运行时（`step-hint-coordinator` 逐帧委派） ───────────────────────────────
  /** 逐帧：读档同步 / 触发裁决 / 场景推进（首关 id=1 才启用；测试关零受扰）。 */
  stepRun(dt: number, h: TutorialRunHost): void {
    if (h.tutorialEnabled !== true || h.levels[0]?.id !== 1) return;
    this._allowStep2Locate = h.flowModifiers?.locateEnabled === true;
    if (this.needsFlagSync) {
      const f = h.readTutorialFlags ? h.readTutorialFlags() : NO_TUTORIAL_FLAGS;
      this.syncFlags(f.trayExpandFirstFreeUsed, f.tutorialTrayExpandDone, f.tutorialPowerupDone, f.tutorialHourglassDone);
    }
    if (this.active) { this.tick(Math.max(0, dt) * 1000); this._stepScene(h); return; }
    if (this._triggeredThisRun) return;
    const c = this._conds;
    const castable = this._pickCastablePowerup(h);
    c.mode = h.mode; c.replaySandbox = h.replaySandbox === true; c.assistActive = h.assist === 'bot';
    c.onboardDone = h.onboardDone; c.levelIndex = h.levelIndex; c.level1ClearedBefore = h.level1ClearedBefore === true;
    c.trayNearlyFull = h.tray.freeCount <= 1; c.trayExpandable = h.tray.canExpand;
    c.stuck = h.tray.freeCount === 0 && !this._trayHasDirectPlacement(h);
    c.castablePowerups = castable === '' ? 0 : 1;
    c.remainingSec = h.timer.remaining;
    // `[2026-12-30 用户拍板 A]` Scene 4B 仅在沙漏槽门开启且沙漏实际**已上阵携带**时可触发；
    // 未携带沙漏时强行挖洞会落空导致暗区死锁 ⇒ 强制 `hourglassCount = 0` 屏蔽本场景。
    const slots = h.activePowerupSlots ?? DEFAULT_POWERUP_LOADOUT;
    const hourglassEquipped = h.hourglassSlotEnabled === true && slots.indexOf('hourglass') >= 0;
    c.hourglassCount = hourglassEquipped ? h.hourglassInventoryCount : 0;
    if (this.tryTrigger(c) === '') return;
    this._targetStep = -1; this._vacatedColor = 0; this._step5Color = 0; this._scene4Type = '';
    this.clearMissTaps();
    this._stepScene(h); // 触发当帧即解析首步挖洞框
  }

  /** `_routeTap` 强引导拦截：全场景右上「跳过」（热区 ≥88）/ 步 1 任意点 / 暗区连点吞掉；挖洞内放行返回 false。 */
  routeTap(x: number, y: number, h: TutorialRunHost): boolean {
    const scene = this._scene; const step = this._step; const skip = TUTORIAL_SKIP_RECT;
    const skipCy = tutorialSkipCenterY(h.hudDy);
    const skipHalfH = Math.max(skip.h, TUTORIAL_SKIP_HIT_H) / 2;
    const canSkip = scene !== '' && !(scene === 'scene1_opening' && step >= TUTORIAL_SCENE1_STEP.LANDING_WAIT)
      && !(scene === 'scene4_stuck_powerup' && step >= 2);
    if (canSkip && x >= skip.x && x <= skip.x + skip.w
      && y >= skipCy - skipHalfH && y <= skipCy + skipHalfH) {
      this._skipActiveScene(h);
      h.consumedTap = true; return true;
    }
    if (scene === 'scene1_opening' && step === TUTORIAL_SCENE1_STEP.CLOCK) {
      this.skipClockStep(); this._targetStep = -1; h.consumedTap = true; return true;
    }
    const hx = this._holeX; const hy = this._holeY; const hw = this._holeW; const hh = this._holeH;
    if (!(hw > 0 && hh > 0 && x >= hx && x <= hx + hw && y >= hy && y <= hy + hh)) {
      this.noteMissTap(); h.consumedTap = true; return true;
    }
    this.clearMissTaps();
    if (scene === 'scene1_opening' && step === TUTORIAL_SCENE1_STEP.LOCATE_HINT) {
      // 步 2 点寻珠钮只推进到步 3（不代触发真实寻珠/软选，避免步 3 被软选直接跳过）。
      this.advance(TUTORIAL_SCENE1_STEP.LOCATE_HINT, TUTORIAL_SCENE1_STEP.MISPLACED_GROUP);
      this._targetStep = -1; h.consumedTap = true; return true;
    }
    return false;
  }

  /** `[2026-12-26 方案 A]` 安全退出当前强引导场景（跳过钮与空挖洞防死锁兜底共用）。 */
  private _skipActiveScene(h: TutorialRunHost): void {
    const scene = this._scene;
    if (scene === 'scene1_opening') {
      h.clockArmed = true;
      h.completeOnboarding?.();
    } else if (scene === 'scene3_tray_expand') {
      h.markTutorialFlag?.('tutorialTrayExpandDone', true);
    } else if (scene === 'scene4_stuck_powerup') {
      h.markTutorialFlag?.('tutorialPowerupDone', true);
    } else if (scene === 'scene4b_urgent_hourglass') {
      h.markTutorialFlag?.('tutorialHourglassDone', true);
    }
    this.complete();
    this._targetStep = -1;
  }

  private _hasEmptyOfColor(h: TutorialRunHost, colorIdx: number): boolean {
    const grid = h.grid;
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const cell = grid.cell(r, c);
        if (cell && !cell.void && cell.state === 'empty' && cell.colorIdx === colorIdx) return true;
      }
    }
    return false;
  }
  private _trayHasDirectPlacement(h: TutorialRunHost): boolean {
    const tray = h.tray;
    for (let i = 0; i < tray.capacity; i++) {
      const s = tray.slot(i);
      if (!s || s.state === 'free' || s.colorIdx <= 0) continue;
      if (this._hasEmptyOfColor(h, s.colorIdx)) return true;
    }
    return false;
  }
  /**
   * 场景 4 选唯一可施放道具（`spec §3.1` / `[WXG-T-1428 · T-Fix-02]`）：几何可施（盘面有错位珠；
   * `trayRestore` 另需托盘有珠且盘面有同色空洞）+ 经济可直施（`h.powerupCastable` 真实可免费/
   * 有库存，⛔ 触发 `buyConfirmModal` 致暗区死锁）双判据。优先级 `trayRestore` → `randomRestore` →
   * `windowRestore`；全部不可直施 ⇒ 返回 `''`，不触发 Scene 4。
   */
  private _pickCastablePowerup(h: TutorialRunHost): PowerupType | '' {
    if (h.grid.misplacedCount <= 0) return '';
    const tray = h.tray;
    if (tray.holdingCount > 0) {
      for (let i = 0; i < tray.capacity; i++) {
        const s = tray.slot(i);
        if (!s || s.state === 'free' || s.colorIdx <= 0) continue;
        if (!this._hasEmptyOfColor(h, s.colorIdx)) continue;
        if (!h.powerupCastable || h.powerupCastable('trayRestore')) return 'trayRestore';
        break; // 几何可行但经济不可直施 ⇒ 不占 `trayRestore` 优先位，继续向下回退
      }
    }
    if (!h.powerupCastable || h.powerupCastable('randomRestore')) return 'randomRestore';
    if (!h.powerupCastable || h.powerupCastable('windowRestore')) return 'windowRestore';
    return '';
  }

  /** 活跃期逐帧推进（观察动作 / 动画结束 ⇒ 步进 / 完成 / 落档）。 */
  private _stepScene(h: TutorialRunHost): void {
    const scene = this._scene;
    if (scene === 'scene1_opening') {
      const step = this._step;
      if (this._targetStep !== step) this._resolveScene1Step(h, step);
      if (step === TUTORIAL_SCENE1_STEP.LANDING_WAIT) {
        // 撤遮罩后等落豆动画完全结束，才正式开表并落档（整场完成才落盘）。
        if (!h.fx.hasActiveFlights && !h.fx.placeFxBusy && !h.fx.groupLanding) {
          h.clockArmed = true; h.completeOnboarding?.(); this.complete(); this._targetStep = -1;
        }
        return;
      }
      // `[2026-12-26 方案 A]` 防死锁兜底：目标解析不出有效挖洞框 ⇒ 自动退场放行，绝不暗罩吞点击。
      if (!(this._holeW > 0 && this._holeH > 0)) {
        this._skipActiveScene(h);
        return;
      }
      if (step === TUTORIAL_SCENE1_STEP.MISPLACED_GROUP && h.boardSelected !== null) {
        this.advance(step, TUTORIAL_SCENE1_STEP.TRAY_SLOT);
        this._resolveScene1Step(h, this._step);
      } else if (step === TUTORIAL_SCENE1_STEP.TRAY_SLOT && h.tray.holdingCount > 0) {
        this.advance(step, TUTORIAL_SCENE1_STEP.SAME_COLOR_GROUP);
        this._resolveScene1Step(h, this._step);
      } else if (step === TUTORIAL_SCENE1_STEP.SAME_COLOR_GROUP) {
        // 步 4 若因托盘不足部分收纳，旧锚（步 3 簇珠色）仍留 ⇒ 必须选到步骤 5 的 X 色簇才进下一步。
        if (h.boardSelected !== null && (this._step5Color <= 0 || h.boardSelected.color === this._step5Color)) {
          this._misplacedAtStep6 = h.grid.misplacedCount;
          this.advance(step, TUTORIAL_SCENE1_STEP.VACATED_CELL);
          this._resolveScene1Step(h, this._step);
        }
      } else if (step === TUTORIAL_SCENE1_STEP.VACATED_CELL && h.grid.misplacedCount < this._misplacedAtStep6) {
        this.advance(step, TUTORIAL_SCENE1_STEP.LANDING_WAIT);
        this._resolveScene1Step(h, this._step);
      }
      return;
    }
    if (scene === 'scene3_tray_expand') {
      if (this._targetStep !== 1) {
        this._targetStep = 1;
        const btn = expandButtonLayout();
        this.setHoleRect(btn.x - 12, btn.bottom - 12, btn.w + 24, btn.h + 24);
      }
      if (h.tray.capacity > TRAY_BASE_SLOTS && h.fx.trayExpandDone) {
        h.markTutorialFlag?.('trayExpandFirstFreeUsed', true);
        h.markTutorialFlag?.('tutorialTrayExpandDone', true);
        this.complete(); this._targetStep = -1;
      }
      return;
    }
    if (scene === 'scene4_stuck_powerup') {
      if (this._step === 1) {
        if (this._targetStep !== 1) {
          this._targetStep = 1;
          this._scene4Type = this._pickCastablePowerup(h);
          this._scene4Unplaced = h.grid.misplacedCount + h.tray.holdingCount;
          this._powerupHole(h, this._scene4Type === '' ? 'randomRestore' : this._scene4Type);
        }
        const used = h.fx.powerupFxActive || h.fx.hasActiveFlights || h.fx.placeFxBusy
          || (h.grid.misplacedCount + h.tray.holdingCount) !== this._scene4Unplaced;
        if (used) this.advance(1, 2);
      } else if (this._step === 2 && !h.fx.powerupFxActive && !h.fx.hasActiveFlights && !h.fx.placeFxBusy) {
        // 效果落地（演出 / 飞行 / 落座全部结束）后才一次性提交扣次，再写完成标记并恢复计时。
        // `[WXG-T-1428 · T-Fix-02]` 中途强退 ⇒ 本帧永不到达 ⇒ 零扣次零落档（`resetRun` 不残留待提交态）。
        h.commitTutorialScene4Consume?.();
        h.markTutorialFlag?.('tutorialPowerupDone', true); this.complete(); this._targetStep = -1;
      }
      return;
    }
    if (scene === 'scene4b_urgent_hourglass') {
      if (this._targetStep !== 1) { this._targetStep = 1; this._powerupHole(h, 'hourglass'); }
      if (h.freezeRemainingSec > 0) {
        h.markTutorialFlag?.('tutorialHourglassDone', true); this.complete(); this._targetStep = -1;
      }
    }
  }

  /** 场景 1 指定步的目标格与挖洞框（步变化才调用）。 */
  private _resolveScene1Step(h: TutorialRunHost, step: number): void {
    this._targetStep = step;
    if (step === TUTORIAL_SCENE1_STEP.CLOCK) { this.setTarget(-1, -1, -1); this._timerHole(h); return; }
    if (step === TUTORIAL_SCENE1_STEP.LOCATE_HINT) {
      const r = LOCATE_HINT_RECT; this.setTarget(-1, -1, -1);
      this.setHoleRect(r.x - 8, r.y - 8, r.w + 16, r.h + 16); return;
    }
    if (step === TUTORIAL_SCENE1_STEP.MISPLACED_GROUP) {
      if (!findScene1MisplacedCluster(h.grid, 0, _target)) { this.setHoleRect(0, 0, 0, 0); return; }
      const t = _target; const cell = h.grid.cell(t.row, t.col);
      this._vacatedColor = cell ? cell.colorIdx : 0;
      // `[WXG-T-1446]` 新手引导只挖洞并放行单颗目标豆（不框整片错位组）。
      this.setTarget(t.row, t.col, -1); this._clusterHole(h, t.row, t.row, t.col, t.col); return;
    }
    if (step === TUTORIAL_SCENE1_STEP.TRAY_SLOT) {
      const slot = h.tray.firstFree();
      if (slot < 0) { this.setHoleRect(0, 0, 0, 0); return; }
      this.setTarget(-1, -1, slot); this._traySlotHole(h, slot); return;
    }
    if (step === TUTORIAL_SCENE1_STEP.SAME_COLOR_GROUP) {
      if (!findScene1MisplacedCluster(h.grid, this._vacatedColor, _target)
        && !findScene1MisplacedCluster(h.grid, 0, _target)) { this.setHoleRect(0, 0, 0, 0); return; }
      const t = _target; this._step5Color = t.colorIdx;
      this.setTarget(t.row, t.col, -1); this._clusterHole(h, t.row, t.row, t.col, t.col); return;
    }
    if (step === TUTORIAL_SCENE1_STEP.VACATED_CELL) {
      if (!findScene1EmptyOfColor(h.grid, this._vacatedColor, _target)) { this.setHoleRect(0, 0, 0, 0); return; }
      const t = _target; this.setTarget(t.row, t.col, -1); this._clusterHole(h, t.row, t.row, t.col, t.col); return;
    }
    this.setTarget(-1, -1, -1); this.setHoleRect(0, 0, 0, 0);
  }

  private _timerHole(h: TutorialRunHost): void {
    const hudDy = h.hudDy ?? 0; const safeTop = h.safeTop ?? 0; const capsuleBottom = h.capsuleBottom ?? 0;
    let cy = DESIGN_H + hudDy - MENU_PLACEMENT.safeGap - TOUCH_MIN / 2;
    if (safeTop > 0 || capsuleBottom > 0) {
      const screenH = DESIGN_H + hudDy + capsuleBottom;
      cy = screenH - (safeTop > 0 ? safeTop : 0) - MENU_PLACEMENT.safeGap - TIMER_CAPSULE.h / 2;
    }
    const w = TIMER_CAPSULE.w + 24; const hh = TIMER_CAPSULE.h + 16;
    this.setHoleRect(DESIGN_W / 2 - w / 2, cy - hh / 2, w, hh);
  }
  private _clusterHole(h: TutorialRunHost, minRow: number, maxRow: number, minCol: number, maxCol: number): void {
    const lay = h.layout;
    const span = Math.max(lay.cell, lay.pitch);
    const left = lay.colCenterX(minCol) - span / 2;
    const right = lay.colCenterX(maxCol) + span / 2;
    const bottom = lay.rowCenterY(maxRow) - span / 2;
    const top = lay.rowCenterY(minRow) + span / 2;
    this.setHoleRect(left - 4, bottom - 4, (right - left) + 8, (top - bottom) + 8);
  }
  private _traySlotHole(h: TutorialRunHost, slot: number): void {
    const lay = trayLayout(h.trayDrawRows(), DESIGN_W);
    const row = (slot / TRAY_COLS) | 0; const col = slot - row * TRAY_COLS;
    const cx = lay.slotCenterX(col); const cy = lay.slotCenterY(row);
    const size = TRAY_SLOT + 16;
    this.setHoleRect(cx - size / 2, cy - size / 2, size, size);
  }
  private _powerupHole(h: TutorialRunHost, type: AllPowerupType): void {
    const compact = h.hourglassSlotEnabled === true;
    const rects = powerupCardRects(compact);
    const types: readonly AllPowerupType[] = compact ? (h.activePowerupSlots ?? DEFAULT_POWERUP_LOADOUT) : POWERUP_TYPES;
    let idx = 0;
    for (let i = 0; i < types.length; i++) { if (types[i] === type) { idx = i; break; } }
    const r = rects[idx] ?? rects[0]!;
    this.setHoleRect(r.x - 8, r.bottom - 8, r.w + 16, r.h + 16);
  }
}
