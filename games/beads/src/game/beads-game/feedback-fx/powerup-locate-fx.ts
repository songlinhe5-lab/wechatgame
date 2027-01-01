/**
 * 道具演出与寻珠/引导提示池（`WXG-T-1394` · Wave C6-R2 自 `feedback-fx.ts` 剥离，pure-refactor 零行为变化）。
 *
 * 承载：G3 扫光与三道具专属演出（`WXG-T-1290`）、寻珠指路/聚光/驻留（`WXG-T-1205/1349/1359`）、
 * 直填引导 / 满槽告警 / 开局小标 / 轻提示 / 错点 / 落子 / 拒点（GAP-04 / G1 / G7 / BD-16）。
 * 边界（R-1-child-to-host 零反引）：⛔ 不 import `../feedback-fx.js`；时基与冲击登记经宿主回调触达。
 * 热路径零分配：定长槽构造期一次预分配，其余全为标量计时，逐帧只写值。
 */
import type { PowerupWindowRect } from '../../../systems/powerups.js';
import type { PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import { FILL_POP_MS, FILL_POP_RESTART_GATE_MS, WRONG_FX_MS, WRONG_FX_RESTART_GATE_MS } from '../../../config/tuning/motion-feedback.js';
import { DIRECT_FILL_FLASH_MS, LOCATE_ACTIVE_TOTAL_MS, LOCATE_HOLD_MS, LOCATE_PULSE_MS, OPENING_TAG_MS, TRAY_FULL_ALERT_MS } from '../../../config/tuning/motion-flight.js';
import { DENIED_MAX_CELLS, DENIED_PRESS_MS, DENIED_PRESS_RESTART_GATE_MS } from '../../../config/tuning/motion-hint.js';
import { POWERUP_FX_BRUSH_MS, POWERUP_FX_IRON_MS, POWERUP_FX_SIEVE_MS, SWEEP_MS } from '../../../config/tuning/motion-solver.js';


// ───────────────────────────────── 类型（自宿主原样迁出） ─────────────────────────────────

export type CellFx = { row: number; col: number; elapsedMs: number };
export type DeniedSlot = { row: number; col: number; elapsedMs: number; armedAtMs: number };

/** `PowerupLocateFx` 宿主接口（⛔ 反向 import `feedback-fx.js`，全部经回调/只读口触达）。 */
export interface PowerupLocateFxHost {
  /** 当前是否 PLAYING（定位脉冲 / 开局小标在非 PLAYING 相位清空）。 */
  readonly playing: boolean;
  /** 宿主单调毫秒表现时钟（`wrong` / `place` / `denied` 重启门时基）。 */
  readonly pulseClock: number;
  /** 冲击环登记（`armPlace(colorIdx > 0)` 同步落 1 条 `tier=0` 环）。 */
  registerImpact(row: number, col: number, colorIdx: number, tier: number): void;
}

/** 道具演出 + 寻珠/引导提示（`WXG-T-1394`）。 */
export class PowerupLocateFx {
  /** GAP-04 `wrong`（`WRONG_FX_MS` 后自清）/ 重启门时基 / `lastWrong` 跨格防吞记忆。 */
  private _wrongFx: CellFx | null = null;
  private _wrongFxArmedAtMs = Number.NEGATIVE_INFINITY;
  private _lastWrongRow = -1;
  private _lastWrongCol = -1;
  /** G1 落座回弹（单槽；120ms 重启门）。 */
  private _placeFx: CellFx | null = null;
  private _placeFxArmedAtMs = Number.NEGATIVE_INFINITY;
  /** G7 不可填格轻压定长槽（构造期一次分配；播完不清 row/col ⇒ 死窗记忆）。 */
  private readonly _deniedFx: DeniedSlot[] = Array.from({ length: DENIED_MAX_CELLS }, () => ({
    row: -1, col: -1, elapsedMs: 0, armedAtMs: Number.NEGATIVE_INFINITY,
  }));
  /** G3 扫光（`-1` = 未播放）。 */
  private _sweepElapsedMs = -1;
  /** `[WXG-T-1290]` 三道具专属演出标量（`-1` = 未播放；到点/换关全字段清零防串档）。 */
  private _powerupFxKind: '' | PowerupType = '';
  private _powerupFxElapsedMs = -1;
  private _powerupFxDurationMs = 0;
  private _powerupIronRow = -1;
  private _powerupIronCol = -1;
  private _powerupIronRows = 0;
  private _powerupIronCols = 0;
  private _powerupBrushFromSlot = -1;
  private _powerupBrushToRow = -1;
  private _powerupBrushToCol = -1;
  /** `[WXG-T-1151]` 满槽呼吸告警 / 直填引导闪烁（`-1` = 非激活期）。 */
  private _trayFullAlertElapsedMs = -1;
  private _directFillElapsedMs = -1;
  private _directFillRow = -1;
  private _directFillCol = -1;
  /** `[WXG-T-1205/1349]` 定位脉冲（`-1` = 非激活期）+ 三源分级 / 种类 / 飞萤起点。 */
  private _locatePulseElapsedMs = -1;
  private _locatePulseRow = -1;
  private _locatePulseCol = -1;
  private _locatePulseColorIdx = 0;
  private _locatePulseSource = 0;
  private _locatePulseKind = 0;
  private _locateFireflyOriginX = 0;
  private _locateFireflyOriginY = 0;
  /** `[WXG-T-1359]` 学徒阶开局 1.5s 轻飘暖木小标（`-1` = 非激活期）。 */
  private _openingTagElapsedMs = -1;
  private _openingTagText = '';

  constructor(private readonly _host: PowerupLocateFxHost) {}

  // ───────────────────────── 只读面（宿主薄转发 + writeSnapshot 同源） ─────────────────────────
  get wrongFx(): CellFx | null { return this._wrongFx; }
  get placeFx(): CellFx | null { return this._placeFx; }
  get placeBusy(): boolean { return this._placeFx !== null; }
  get deniedFx(): readonly DeniedSlot[] { return this._deniedFx; }
  get sweepElapsedMs(): number { return this._sweepElapsedMs; }
  get powerupFxKind(): '' | PowerupType { return this._powerupFxKind; }
  get powerupFxElapsedMs(): number { return this._powerupFxElapsedMs; }
  get powerupFxDurationMs(): number { return this._powerupFxDurationMs; }
  get powerupIronRow(): number { return this._powerupIronRow; }
  get powerupIronCol(): number { return this._powerupIronCol; }
  get powerupIronRows(): number { return this._powerupIronRows; }
  get powerupIronCols(): number { return this._powerupIronCols; }
  get powerupBrushFromSlot(): number { return this._powerupBrushFromSlot; }
  get powerupBrushToRow(): number { return this._powerupBrushToRow; }
  get powerupBrushToCol(): number { return this._powerupBrushToCol; }
  get trayFullAlertElapsedMs(): number { return this._trayFullAlertElapsedMs; }
  get directFillElapsedMs(): number { return this._directFillElapsedMs; }
  get directFillRow(): number { return this._directFillRow; }
  get directFillCol(): number { return this._directFillCol; }
  get locatePulseElapsedMs(): number { return this._locatePulseElapsedMs; }
  get locatePulseRow(): number { return this._locatePulseRow; }
  get locatePulseCol(): number { return this._locatePulseCol; }
  get locatePulseColorIdx(): number { return this._locatePulseColorIdx; }
  get locatePulseSource(): number { return this._locatePulseSource; }
  get locatePulseKind(): number { return this._locatePulseKind; }
  get locateFireflyOriginX(): number { return this._locateFireflyOriginX; }
  get locateFireflyOriginY(): number { return this._locateFireflyOriginY; }
  get openingTagElapsedMs(): number { return this._openingTagElapsedMs; }
  get openingTagText(): string { return this._openingTagText; }
  /** `[WXG-T-1151]` 满槽告警进度（0..1；非告警期恒 0）。 */
  get trayFullAlertProgress(): number {
    if (this._trayFullAlertElapsedMs < 0) return 0;
    return Math.min(1, this._trayFullAlertElapsedMs / TRAY_FULL_ALERT_MS);
  }
  /** 直填引导目标格 / 列（非提示期 `-1`；投影侧据此覆写 `hintRow/hintCol`，只读零分配）。 */
  get directFillHintRow(): number { return this._directFillElapsedMs < 0 ? -1 : this._directFillRow; }
  get directFillHintCol(): number { return this._directFillElapsedMs < 0 ? -1 : this._directFillCol; }

  // ───────────────────────────── 公开起播入口 ─────────────────────────────
  /** G3 起播：**无重启门**（400ms 内再触发 = 从头再扫一次）。 */
  startSweep(): void {
    this._sweepElapsedMs = 0;
  }

  /** `[WXG-T-1290]` 三道具演出起播（与 `startSweep` 同帧）：按 `kind` 选窗长，起播前先全清旧锚点。 */
  startPowerupFx(
    kind: PowerupType,
    params?: {
      readonly ironRect?: PowerupWindowRect;
      readonly brushFromSlot?: number;
      readonly brushToRow?: number;
      readonly brushToCol?: number;
    },
  ): void {
    this._powerupFxKind = kind;
    this._powerupFxElapsedMs = 0;
    this._powerupFxDurationMs =
      kind === 'windowRestore' ? POWERUP_FX_IRON_MS
        : kind === 'randomRestore' ? POWERUP_FX_SIEVE_MS
          : kind === 'trayRestore' ? POWERUP_FX_BRUSH_MS : 0;
    // 先全清旧锚（防上一道具残留）。
    this._powerupIronRow = -1; this._powerupIronCol = -1;
    this._powerupIronRows = 0; this._powerupIronCols = 0;
    this._powerupBrushFromSlot = -1; this._powerupBrushToRow = -1; this._powerupBrushToCol = -1;
    if (kind === 'windowRestore' && params && params.ironRect) {
      const rect = params.ironRect;
      this._powerupIronRow = rect.row; this._powerupIronCol = rect.col;
      this._powerupIronRows = rect.rows; this._powerupIronCols = rect.cols;
    } else if (kind === 'trayRestore' && params) {
      this._powerupBrushFromSlot = params.brushFromSlot ?? -1;
      this._powerupBrushToRow = params.brushToRow ?? -1;
      this._powerupBrushToCol = params.brushToCol ?? -1;
    }
  }

  /** `[WXG-T-1205]` 定位脉冲起播（单次 0→1 到点归零；重复起播 = 从头重放，无重启门）。 */
  armLocatePulse(row: number, col: number, colorIdx: number, source = 1, kind = 1, originX = 0, originY = 0): void {
    this._locatePulseElapsedMs = 0;
    this._locatePulseRow = row;
    this._locatePulseCol = col;
    this._locatePulseColorIdx = colorIdx;
    this._locatePulseSource = source;
    this._locatePulseKind = kind;
    this._locateFireflyOriginX = originX;
    this._locateFireflyOriginY = originY;
  }

  /** `[WXG-T-1205]` 清空定位脉冲（切关 / 重置 / 离开 playing 调用）。 */
  clearLocatePulse(): void {
    this._locatePulseElapsedMs = -1;
    this._locatePulseRow = -1; this._locatePulseCol = -1; this._locatePulseColorIdx = 0;
    this._locatePulseSource = 0; this._locatePulseKind = 0;
    this._locateFireflyOriginX = 0; this._locateFireflyOriginY = 0;
  }

  /** `[WXG-T-1349]` 仅清驻留段（任意有效操作清零入口，幂等零副作用）。 */
  clearLocateHold(): void {
    if (this._locatePulseElapsedMs >= LOCATE_PULSE_MS) this.clearLocatePulse();
  }

  /** `[WXG-T-1359]` 主动寻珠（`source === 1`）激活/抠窗期即刻消隐；兜底/轻提示口径不变。 */
  dismissLocateSpotlight(): void {
    // `> 0`：同帧刚武装（点击已选中托盘槽触发雷达定位后 `_settleIdleTap` 紧随）不得自清。
    if (this._locatePulseSource === 1 && this._locatePulseElapsedMs > 0) this.clearLocatePulse();
  }

  /** `[WXG-T-1151]` 直填引导闪烁（`DIRECT_FILL_FLASH_MS` 定时，超时自动清零）。 */
  armDirectFillHint(row: number, col: number): void {
    this._directFillElapsedMs = 0;
    this._directFillRow = row;
    this._directFillCol = col;
  }

  /** 清空直填引导闪烁（道具激活期清零）。 */
  clearDirectFillHint(): void {
    this._directFillElapsedMs = -1;
    this._directFillRow = -1;
    this._directFillCol = -1;
  }

  /** `[WXG-T-1359]` 武装学徒阶开局 1.5s 轻飘暖木小标（空文案 ⇒ 等价清空）。 */
  armOpeningTag(text: string): void {
    if (typeof text !== 'string' || text === '') { this.clearOpeningTag(); return; }
    this._openingTagElapsedMs = 0;
    this._openingTagText = text;
  }

  /** `[WXG-T-1359]` 清空开局轻飘小木标（幂等）。 */
  clearOpeningTag(): void {
    this._openingTagElapsedMs = -1;
    this._openingTagText = '';
  }

  /** `[WXG-T-1151]` 满槽呼吸告警起播（`TRAY_FULL_ALERT_MS` 计时）。 */
  armTrayFullAlert(): void {
    this._trayFullAlertElapsedMs = 0;
  }

  /**
   * GAP-04 `wrong` 态起播：500ms 重启门内**同格**静默返回、**跨格**改调 `armDenied`
   * （`[WXG-T-1285]` 跨格防吞，守 §3.8 ≤2 次/秒）；门外正常起播并记录 `_lastWrongRow/Col`。
   */
  armWrong(row: number, col: number): void {
    if (this._host.pulseClock - this._wrongFxArmedAtMs < WRONG_FX_RESTART_GATE_MS) {
      if (row === this._lastWrongRow && col === this._lastWrongCol) return;
      this.armDenied(row, col);
      return;
    }
    this._wrongFx = { row, col, elapsedMs: 0 };
    this._lastWrongRow = row;
    this._lastWrongCol = col;
    this._wrongFxArmedAtMs = this._host.pulseClock;
  }

  /**
   * G1 落座回弹起播（120ms 重启门，只管手动连点）。`[WXG-T-1285]` `colorIdx > 0` 时
   * 同步写 1 条 `tier = 0` 冲击环（`<= 0` 零新增，调用点逐字兼容）。
   */
  armPlace(row: number, col: number, colorIdx = 0): void {
    if (this._host.pulseClock - this._placeFxArmedAtMs < FILL_POP_RESTART_GATE_MS) return;
    this._placeFx = { row, col, elapsedMs: 0 };
    this._placeFxArmedAtMs = this._host.pulseClock;
    if (colorIdx > 0) this._host.registerImpact(row, col, colorIdx, 0);
  }

  /** G7 轻压起播：同格 250ms 重启门（门内 `false`；过门 `true`）；槽满逐出最早起播者。 */
  armDenied(row: number, col: number): boolean {
    const now = this._host.pulseClock;
    const slots = this._deniedFx;
    let reuse = -1; // 空槽，或已过动画窗（只剩门记忆）的槽
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      if (s.row === row && s.col === col) {
        if (now - s.armedAtMs < DENIED_PRESS_RESTART_GATE_MS) return false; // 同格门内
        s.elapsedMs = 0;
        s.armedAtMs = now;
        return true;
      }
      if (reuse < 0 && (s.row < 0 || s.elapsedMs >= DENIED_PRESS_MS)) reuse = i;
    }
    if (reuse < 0) {
      // 全槽在播（相邻格快速连扫超容量）⇒ 逐出最早起播者
      reuse = 0;
      for (let i = 1; i < slots.length; i++) {
        if (slots[i]!.armedAtMs < slots[reuse]!.armedAtMs) reuse = i;
      }
    }
    const slot = slots[reuse]!;
    slot.row = row;
    slot.col = col;
    slot.elapsedMs = 0;
    slot.armedAtMs = now;
    return true;
  }

  // ───────────────────────────── 推进 ─────────────────────────────
  _stepWrong(dt: number): void {
    const fx = this._wrongFx;
    if (!fx) return;
    fx.elapsedMs += Math.max(0, dt) * 1000;
    if (fx.elapsedMs >= WRONG_FX_MS) this._wrongFx = null;
  }

  _stepPlace(dt: number): void {
    const fx = this._placeFx;
    if (!fx) return;
    fx.elapsedMs += Math.max(0, dt) * 1000;
    if (fx.elapsedMs >= FILL_POP_MS) this._placeFx = null;
  }

  /** 只推进在播槽；播完**不清 row/col**（同格门死窗记忆，零残留由快照的在播过滤保证）。 */
  _stepDenied(dt: number): void {
    const step = Math.max(0, dt) * 1000;
    if (step === 0) return;
    const slots = this._deniedFx;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      if (s.row >= 0 && s.elapsedMs < DENIED_PRESS_MS) s.elapsedMs += step;
    }
  }

  _stepSweep(dt: number): void {
    if (this._sweepElapsedMs < 0) return;
    this._sweepElapsedMs += Math.max(0, dt) * 1000;
    if (this._sweepElapsedMs >= SWEEP_MS) this._sweepElapsedMs = -1;
  }

  /** `[WXG-T-1290]` 三道具演出定长标量推进，到点全字段清零（防跨道具串档）。 */
  _stepPowerupFx(dt: number): void {
    if (this._powerupFxElapsedMs < 0) return;
    this._powerupFxElapsedMs += Math.max(0, dt) * 1000;
    if (this._powerupFxDurationMs > 0 && this._powerupFxElapsedMs < this._powerupFxDurationMs) return;
    this._powerupFxKind = '';
    this._powerupFxElapsedMs = -1;
    this._powerupFxDurationMs = 0;
    this._powerupIronRow = -1; this._powerupIronCol = -1;
    this._powerupIronRows = 0; this._powerupIronCols = 0;
    this._powerupBrushFromSlot = -1; this._powerupBrushToRow = -1; this._powerupBrushToCol = -1;
  }

  /** 满槽告警 / 直填引导 / 定位脉冲 / 开局小标：定长计时到点自清（标量零分配）。 */
  _stepHints(dt: number): void {
    if (this._trayFullAlertElapsedMs >= 0) {
      this._trayFullAlertElapsedMs += Math.max(0, dt) * 1000;
      if (this._trayFullAlertElapsedMs >= TRAY_FULL_ALERT_MS) this._trayFullAlertElapsedMs = -1;
    }
    if (this._directFillElapsedMs >= 0) {
      this._directFillElapsedMs += Math.max(0, dt) * 1000;
      if (this._directFillElapsedMs >= DIRECT_FILL_FLASH_MS) {
        this._directFillElapsedMs = -1;
        this._directFillRow = -1;
        this._directFillCol = -1;
      }
    }
    // 定位脉冲：离开 playing 即清空；playing 内到点自清（+ 驻留段）。
    if (!this._host.playing) {
      if (this._locatePulseElapsedMs >= 0) this.clearLocatePulse();
      if (this._openingTagElapsedMs >= 0) this.clearOpeningTag();
    } else {
      if (this._locatePulseElapsedMs >= 0) {
        this._locatePulseElapsedMs += Math.max(0, dt) * 1000;
        // `[WXG-T-1359]` 主动寻珠独立 1500ms 时间轴；其余源维持 700 + 1200 口径不变。
        const totalMs = this._locatePulseSource === 1
          ? LOCATE_ACTIVE_TOTAL_MS
          : LOCATE_PULSE_MS + LOCATE_HOLD_MS;
        const persistBlocker = this._locatePulseSource === 2 && this._locatePulseKind === 2;
        if (this._locatePulseElapsedMs >= totalMs) {
          if (persistBlocker) this._locatePulseElapsedMs = totalMs;
          else this.clearLocatePulse();
        }
      }
      if (this._openingTagElapsedMs >= 0) {
        this._openingTagElapsedMs += Math.max(0, dt) * 1000;
        if (this._openingTagElapsedMs >= OPENING_TAG_MS) this.clearOpeningTag();
      }
    }
  }
  // ───────────────────────────── 换关复位 ─────────────────────────────
  /** 换关 / 重试 ⇒ 三道具演出 / 满槽告警 / 直填引导 / 定位脉冲 / 开局小标 / lastWrong 记忆全清。 */
  resetForLevel(): void {
    this._powerupFxKind = '';
    this._powerupFxElapsedMs = -1;
    this._powerupFxDurationMs = 0;
    this._powerupIronRow = -1; this._powerupIronCol = -1;
    this._powerupIronRows = 0; this._powerupIronCols = 0;
    this._powerupBrushFromSlot = -1; this._powerupBrushToRow = -1; this._powerupBrushToCol = -1;
    this._trayFullAlertElapsedMs = -1;
    this._directFillElapsedMs = -1;
    this._directFillRow = -1;
    this._directFillCol = -1;
    this.clearLocatePulse();
    this.clearOpeningTag();
    this._lastWrongRow = -1;
    this._lastWrongCol = -1;
  }
}

/** `[WXG-T-1424 · D2=C]` 单活跃环优先门：高优 `active(1) > idle(2) > smart(3)`，低优让位。 */
export function shouldDeferLocatePulse(curSource: number, curElapsedMs: number, nextSource: number): boolean {
    if (curSource <= 0 || curElapsedMs < 0) return false;
    const curTotal = curSource === 1 ? LOCATE_ACTIVE_TOTAL_MS : LOCATE_PULSE_MS + LOCATE_HOLD_MS;
    if (curElapsedMs >= curTotal) return false;
    const curPrio = curSource === 1 ? 3 : curSource === 3 ? 1 : 2;
    const nextPrio = nextSource === 1 ? 3 : nextSource === 3 ? 1 : 2;
    return nextPrio < curPrio;
}
