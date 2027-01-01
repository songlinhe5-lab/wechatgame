/**
 * powerup-vfx-state.ts — 道具瞄准预览、定格沙漏跨屏波、结算浮牌、局部筛圈与换珠弧光池。
 *
 * 独立于 `feedback-fx.ts`（守 `R-7-size-ratchet`）；构造期一次预分配定长弧光池，热路径零分配。
 * 默认全空 / 0 / -1 ⇒ 静态金样零漂移。
 */
import type { AllPowerupType, PowerupType } from '../../../config/tuning/gameplay-powerups.js';
import {
  DESELECT_DROP_MS,
  FLOW_COMBO_CRIT_TOTAL_MS,
  LEVEL_ENTER_CURTAIN_HOLD_MS,
  LEVEL_ENTER_CURTAIN_MS,
  LEVEL_ENTER_CURTAIN_STEP_CAP_MS,
  TRAY_EXPAND_MS,
  TRAY_SHIFT_MAX_SLOTS,
  TRAY_SHIFT_MS,
  TRAY_SHIFT_STAGGER_MAX_MS,
  TRAY_SHIFT_STAGGER_MS,
} from '../../../config/tuning/motion-flight.js';
import {
  POWERUP_FX_HOURGLASS_MS,
  POWERUP_PLAQUE_MS,
  POWERUP_SWAP_ARC_MAX,
  SIEVE_RASTER_MAX_CELLS,
  SIEVE_RASTER_POST_GAP_MS,
  SIEVE_RASTER_START_DELAY_MS,
  SIEVE_RASTER_SWEEP_MS,
} from '../../../config/tuning/motion-solver.js';
import { SIEVE_MAX_CANDIDATE_COLORS } from '../../../systems/powerup-color-sieve.js';
import { SieveFunnelState, type SieveFunnelSnapshotTarget } from '../../../systems/sieve-funnel-state.js';

export class PowerupVfxState {
  aimingPowerup: '' | PowerupType = '';
  aimingRow = -1;
  aimingCol = -1;
  aimingCount = 0;
  aimingFragCount = 0;
  // 挑色盘（randomRestore）按色瞄准状态（定长 16 槽，零热路径分配）。
  aimingColorIdx = -1;
  aimingTotalForColor = 0;
  aimingCanFinishColor = false;
  aimingColorCount = 0;
  readonly aimingColors = new Array<number>(SIEVE_MAX_CANDIDATE_COLORS).fill(-1);
  aimingColorFinishMask = 0;
  // 扫豆刷（trayRestore）底槽预览选中掩码（低 32 + 高 16 位标量，零数组分配）。
  aimingTrayMaskLo = 0;
  aimingTrayMaskHi = 0;
  aimingTrayCap = 0;
  aimingTrayHolding = 0;
  // 挑色盘正位置珠面 45° 光栅状态（定长 64 格 stride 2，与整色齐整波前清晰分隔）。
  sieveRasterPending = false;
  sieveRasterElapsedMs = -1;
  sieveRasterColorIdx = -1;
  sieveRasterCount = 0;
  readonly sieveRasterCells = new Array<number>(SIEVE_RASTER_MAX_CELLS * 2).fill(-1);
  sieveRasterMinDiag = 0;
  sieveRasterSpanDiag = 1;
  private readonly _sieveFunnel = new SieveFunnelState();

  hourglassFxElapsedMs = -1;

  plaqueText = '';
  plaqueKind: '' | AllPowerupType = '';
  plaqueElapsedMs = -1;

  sieveRow = -1;
  sieveCol = -1;
  sieveRadius = 0;

  // stride 5: fromRow, fromCol, toRow, toCol, colorIdx
  swapArcCount = 0;
  readonly swapArcData = new Array<number>(POWERUP_SWAP_ARC_MAX * 5).fill(-1);

  // 包 D2 过渡计时（进关卷帘 / 取消缓落 / 托盘抽屉 / 暴击连击）
  curtainElapsedMs = -1;
  deselectDropElapsedMs = -1;
  deselectDropKind = 0;
  deselectDropRow = -1;
  deselectDropCol = -1;
  deselectDropSlot = -1;
  deselectDropStartLift = 0;
  trayExpandElapsedMs = -1;
  trayExpandFromRows = 0;
  flowComboCritElapsedMs = -1;
  // 托盘滑行/跨行跳槽补位池（定长 48 槽，零热路径分配）。
  readonly trayShiftFrom = new Array<number>(TRAY_SHIFT_MAX_SLOTS).fill(-1);
  readonly trayShiftElapsed = new Array<number>(TRAY_SHIFT_MAX_SLOTS).fill(-1);
  trayShiftActive = false;

  clearTrayShift(): void {
    this.trayShiftFrom.fill(-1);
    this.trayShiftElapsed.fill(-1);
    this.trayShiftActive = false;
  }

  /** 延迟留槽珠补位滑行（等待扫豆刷/挑色盘托盘珠逐颗起飞完再平稳滑向前排空槽，零穿模撞车）。 */
  deferTrayShift(delayMs: number): void {
    if (!this.trayShiftActive || delayMs <= 0) return;
    let rank = 0;
    for (let i = 0; i < TRAY_SHIFT_MAX_SLOTS; i++) {
      if (this.trayShiftFrom[i]! < 0) continue;
      this.trayShiftElapsed[i] = -(delayMs + rank * 22);
      rank += 1;
    }
  }

  recordTrayShift(fromSlot: number, delta: 1 | -1, reduceMotion = false): void {
    if (reduceMotion) { this.clearTrayShift(); return; }
    if (fromSlot < 0 || fromSlot >= TRAY_SHIFT_MAX_SLOTS) return;
    if (delta === -1) {
      for (let i = fromSlot; i < TRAY_SHIFT_MAX_SLOTS - 1; i++) {
        const nextFrom = this.trayShiftFrom[i + 1]!;
        const nextEl = this.trayShiftElapsed[i + 1]!;
        if (nextFrom < 0) {
          this.trayShiftFrom[i] = i + 1;
          this.trayShiftElapsed[i] = -Math.min(TRAY_SHIFT_STAGGER_MAX_MS, (i - fromSlot) * TRAY_SHIFT_STAGGER_MS);
        } else if (nextEl > TRAY_SHIFT_MS * 0.5) {
          this.trayShiftFrom[i] = i + 1;
          this.trayShiftElapsed[i] = 0;
        } else {
          this.trayShiftFrom[i] = nextFrom;
          this.trayShiftElapsed[i] = nextEl;
        }
      }
      this.trayShiftFrom[TRAY_SHIFT_MAX_SLOTS - 1] = -1;
      this.trayShiftElapsed[TRAY_SHIFT_MAX_SLOTS - 1] = -1;
    } else {
      for (let i = TRAY_SHIFT_MAX_SLOTS - 1; i > fromSlot; i--) {
        const prevFrom = this.trayShiftFrom[i - 1]!;
        const prevEl = this.trayShiftElapsed[i - 1]!;
        if (prevFrom < 0) {
          this.trayShiftFrom[i] = i - 1;
          this.trayShiftElapsed[i] = -Math.min(TRAY_SHIFT_STAGGER_MAX_MS, (i - fromSlot - 1) * TRAY_SHIFT_STAGGER_MS);
        } else {
          this.trayShiftFrom[i] = prevFrom;
          this.trayShiftElapsed[i] = prevEl;
        }
      }
      this.trayShiftFrom[fromSlot] = -1;
      this.trayShiftElapsed[fromSlot] = -1;
    }
    this.trayShiftActive = true;
  }

  projectTrayShiftTo(s: { trayShiftActive: boolean; trayShiftFrom: number[]; trayShiftProgress: number[] }): void {
    const wasActive = s.trayShiftActive;
    s.trayShiftActive = this.trayShiftActive;
    if (!this.trayShiftActive) {
      if (wasActive) {
        s.trayShiftFrom.fill(-1);
        s.trayShiftProgress.fill(0);
      }
      return;
    }
    for (let i = 0; i < TRAY_SHIFT_MAX_SLOTS; i++) {
      const from = this.trayShiftFrom[i]!;
      s.trayShiftFrom[i] = from;
      s.trayShiftProgress[i] = from >= 0 ? Math.max(0, Math.min(1, this.trayShiftElapsed[i]! / TRAY_SHIFT_MS)) : 0;
    }
  }

  armCurtain(): void {
    this.curtainElapsedMs = 0;
  }

  armDeselectDrop(kind: 1 | 2, rowOrSlot: number, col: number, startLiftRatio: number): void {
    if (!(startLiftRatio > 0)) return;
    this.deselectDropKind = kind;
    this.deselectDropRow = kind === 1 ? rowOrSlot : -1;
    this.deselectDropCol = kind === 1 ? col : -1;
    this.deselectDropSlot = kind === 2 ? rowOrSlot : -1;
    this.deselectDropStartLift = startLiftRatio;
    this.deselectDropElapsedMs = 0;
  }

  armTrayExpand(fromRows: number): void {
    this.trayExpandFromRows = fromRows;
    this.trayExpandElapsedMs = 0;
  }

  resetTransitions(): void {
    this.curtainElapsedMs = -1;
    this.deselectDropElapsedMs = -1;
    this.deselectDropKind = 0;
    this.deselectDropRow = -1;
    this.deselectDropCol = -1;
    this.deselectDropSlot = -1;
    this.deselectDropStartLift = 0;
    this.trayExpandElapsedMs = -1;
    this.trayExpandFromRows = 0;
    this.clearTrayShift();
  }

  stepTransitions(impactStepMs: number): void {
    if (this.flowComboCritElapsedMs >= 0) {
      this.flowComboCritElapsedMs += impactStepMs;
      if (this.flowComboCritElapsedMs >= FLOW_COMBO_CRIT_TOTAL_MS) this.flowComboCritElapsedMs = -1;
    }
    if (this.curtainElapsedMs >= 0) {
      const curtainStepMs = impactStepMs < LEVEL_ENTER_CURTAIN_STEP_CAP_MS ? impactStepMs : LEVEL_ENTER_CURTAIN_STEP_CAP_MS;
      this.curtainElapsedMs += curtainStepMs;
      if (this.curtainElapsedMs >= LEVEL_ENTER_CURTAIN_HOLD_MS + LEVEL_ENTER_CURTAIN_MS) this.curtainElapsedMs = -1;
    }
    if (this.deselectDropElapsedMs >= 0) {
      this.deselectDropElapsedMs += impactStepMs;
      if (this.deselectDropElapsedMs >= DESELECT_DROP_MS) {
        this.deselectDropElapsedMs = -1;
        this.deselectDropKind = 0;
        this.deselectDropRow = -1;
        this.deselectDropCol = -1;
        this.deselectDropSlot = -1;
        this.deselectDropStartLift = 0;
      }
    }
    if (this.trayExpandElapsedMs >= 0) {
      this.trayExpandElapsedMs += impactStepMs;
      if (this.trayExpandElapsedMs >= TRAY_EXPAND_MS) {
        this.trayExpandElapsedMs = -1;
        this.trayExpandFromRows = 0;
      }
    }
    if (this.trayShiftActive) {
      let any = false;
      for (let i = 0; i < TRAY_SHIFT_MAX_SLOTS; i++) {
        if (this.trayShiftFrom[i]! < 0) continue;
        const el = this.trayShiftElapsed[i]! + impactStepMs;
        if (el >= TRAY_SHIFT_MS) {
          this.trayShiftFrom[i] = -1;
          this.trayShiftElapsed[i] = -1;
        } else {
          this.trayShiftElapsed[i] = el;
          any = true;
        }
      }
      if (!any) this.trayShiftActive = false;
    }
  }

  startHourglassFx(): void {
    this.hourglassFxElapsedMs = 0;
  }

  startPlaque(text: string, kind: AllPowerupType): void {
    this.plaqueText = text;
    this.plaqueKind = kind;
    this.plaqueElapsedMs = 0;
  }

  setSievePreview(row: number, col: number, radius: number): void {
    this.sieveRow = row;
    this.sieveCol = col;
    this.sieveRadius = radius;
  }

  clearSwapArcs(): void {
    this.swapArcCount = 0;
  }

  pushSwapArc(fromRow: number, fromCol: number, toRow: number, toCol: number, colorIdx: number): void {
    if (this.swapArcCount >= POWERUP_SWAP_ARC_MAX) return;
    const base = this.swapArcCount * 5;
    this.swapArcData[base] = fromRow;
    this.swapArcData[base + 1] = fromCol;
    this.swapArcData[base + 2] = toRow;
    this.swapArcData[base + 3] = toCol;
    this.swapArcData[base + 4] = colorIdx;
    this.swapArcCount += 1;
  }

  copySwapArcsTo(dst: number[]): void {
    const len = this.swapArcCount * 5;
    for (let i = 0; i < len; i++) {
      dst[i] = this.swapArcData[i]!;
    }
  }

  setAiming(type: '' | PowerupType, row: number, col: number, count: number, fragCount: number): void {
    this.aimingPowerup = type;
    this.aimingRow = row;
    this.aimingCol = col;
    this.aimingCount = count;
    this.aimingFragCount = fragCount;
    if (type !== 'randomRestore') this._clearSieveAimFields();
    if (type !== 'trayRestore') this._clearTrayAimFields();
  }

  setAimingTraySweep(slots: readonly number[], holdingTotal: number, cap: number): void {
    this._clearSieveAimFields();
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      if (s >= 0 && s < 32) lo |= (1 << s);
      else if (s >= 32 && s < 48) hi |= (1 << (s - 32));
    }
    this.aimingPowerup = 'trayRestore';
    this.aimingRow = 0;
    this.aimingCol = 0;
    this.aimingCount = slots.length;
    this.aimingFragCount = 0;
    this.aimingTrayMaskLo = lo;
    this.aimingTrayMaskHi = hi;
    this.aimingTrayHolding = holdingTotal;
    this.aimingTrayCap = cap;
  }

  private _clearTrayAimFields(): void {
    this.aimingTrayMaskLo = 0;
    this.aimingTrayMaskHi = 0;
    this.aimingTrayCap = 0;
    this.aimingTrayHolding = 0;
  }

  setAimingColorSieve(
    colorIdx: number,
    anchorRow: number,
    anchorCol: number,
    count: number,
    totalForColor: number,
    fragCount: number,
    canFinishColor: boolean,
    rankedColors: readonly number[],
    finishMask: number,
  ): void {
    this.aimingPowerup = 'randomRestore';
    this.aimingRow = anchorRow;
    this.aimingCol = anchorCol;
    this.aimingCount = count;
    this.aimingFragCount = fragCount;
    this.aimingColorIdx = colorIdx;
    this.aimingTotalForColor = totalForColor;
    this.aimingCanFinishColor = canFinishColor;
    const n = Math.min(SIEVE_MAX_CANDIDATE_COLORS, rankedColors.length);
    this.aimingColorCount = n;
    for (let i = 0; i < SIEVE_MAX_CANDIDATE_COLORS; i++) {
      this.aimingColors[i] = i < n ? rankedColors[i]! : -1;
    }
    this.aimingColorFinishMask = finishMask;
  }

  private _clearSieveAimFields(): void {
    this.aimingColorIdx = -1;
    this.aimingTotalForColor = 0;
    this.aimingCanFinishColor = false;
    this.aimingColorCount = 0;
    for (let i = 0; i < SIEVE_MAX_CANDIDATE_COLORS; i++) this.aimingColors[i] = -1;
    this.aimingColorFinishMask = 0;
  }

  armSieveRaster(cells: readonly { readonly row: number; readonly col: number }[], colorIdx: number, reduceMotion: boolean): void {
    if (reduceMotion || cells.length === 0) {
      this.clearSieveRaster();
      return;
    }
    const n = Math.min(SIEVE_RASTER_MAX_CELLS, cells.length);
    let minD = 1e9;
    let maxD = -1e9;
    for (let i = 0; i < n; i++) {
      const c = cells[i]!;
      this.sieveRasterCells[i * 2] = c.row;
      this.sieveRasterCells[i * 2 + 1] = c.col;
      const d = c.row + c.col;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
    }
    for (let i = n; i < SIEVE_RASTER_MAX_CELLS; i++) {
      this.sieveRasterCells[i * 2] = -1;
      this.sieveRasterCells[i * 2 + 1] = -1;
    }
    this.sieveRasterCount = n;
    this.sieveRasterColorIdx = colorIdx;
    this.sieveRasterMinDiag = minD;
    this.sieveRasterSpanDiag = Math.max(1, maxD - minD);
    this.sieveRasterPending = true;
    this.sieveRasterElapsedMs = -1;
  }

  clearSieveRaster(): void {
    this.sieveRasterPending = false;
    this.sieveRasterElapsedMs = -1;
    this.sieveRasterColorIdx = -1;
    this.sieveRasterCount = 0;
    this.sieveRasterMinDiag = 0;
    this.sieveRasterSpanDiag = 1;
  }

  clearSieveFunnel(): void { this._sieveFunnel.clear(); }
  armSieveFunnel(hubRow: number, hubCol: number, colorIdx: number, sources: readonly { readonly kind: 0 | 1; readonly a: number; readonly b: number }[], totalMs: number, reduceMotion: boolean): void {
    this._sieveFunnel.arm(hubRow, hubCol, colorIdx, sources, totalMs, reduceMotion);
  }
  stepSieveFunnel(dt: number): void { this._sieveFunnel.step(dt); }

  stepSieveRaster(dt: number, hasPlacementFlights: boolean): void {
    if (this.sieveRasterPending) {
      if (hasPlacementFlights) return;
      this.sieveRasterPending = false;
      this.sieveRasterElapsedMs = 0;
      return;
    }
    if (this.sieveRasterElapsedMs < 0) return;
    this.sieveRasterElapsedMs += Math.max(0, dt) * 1000;
    const total = SIEVE_RASTER_START_DELAY_MS + SIEVE_RASTER_SWEEP_MS + SIEVE_RASTER_POST_GAP_MS;
    if (this.sieveRasterElapsedMs >= total) this.clearSieveRaster();
  }

  get isSieveRasterBlockingColorWave(): boolean {
    return this.sieveRasterPending || this.sieveRasterElapsedMs >= 0;
  }

  projectSieveTo(s: SieveFunnelSnapshotTarget & {
    aimingColorIdx: number;
    aimingTotalForColor: number;
    aimingCanFinishColor: boolean;
    aimingColorCount: number;
    aimingColors: number[];
    aimingColorFinishMask: number;
    aimingTrayMaskLo: number;
    aimingTrayMaskHi: number;
    aimingTrayCap: number;
    aimingTrayHolding: number;
    sieveRasterElapsedMs: number;
    sieveRasterColorIdx: number;
    sieveRasterCount: number;
    sieveRasterCells: number[];
    sieveRasterMinDiag: number;
    sieveRasterSpanDiag: number;
  }): void {
    s.aimingColorIdx = this.aimingColorIdx;
    s.aimingTotalForColor = this.aimingTotalForColor;
    s.aimingCanFinishColor = this.aimingCanFinishColor;
    s.aimingColorCount = this.aimingColorCount;
    for (let i = 0; i < SIEVE_MAX_CANDIDATE_COLORS; i++) s.aimingColors[i] = this.aimingColors[i]!;
    s.aimingColorFinishMask = this.aimingColorFinishMask;
    s.aimingTrayMaskLo = this.aimingTrayMaskLo;
    s.aimingTrayMaskHi = this.aimingTrayMaskHi;
    s.aimingTrayCap = this.aimingTrayCap;
    s.aimingTrayHolding = this.aimingTrayHolding;
    s.sieveRasterElapsedMs = this.sieveRasterElapsedMs;
    s.sieveRasterColorIdx = this.sieveRasterColorIdx;
    s.sieveRasterCount = this.sieveRasterCount;
    s.sieveRasterMinDiag = this.sieveRasterMinDiag;
    s.sieveRasterSpanDiag = this.sieveRasterSpanDiag;
    if (this.sieveRasterCount > 0) {
      const len = this.sieveRasterCount * 2;
      for (let i = 0; i < len; i++) s.sieveRasterCells[i] = this.sieveRasterCells[i]!;
    }
    this._sieveFunnel.projectTo(s);
  }

  clearAiming(): void {
    this.aimingPowerup = '';
    this.aimingRow = -1;
    this.aimingCol = -1;
    this.aimingCount = 0;
    this.aimingFragCount = 0;
    this._clearSieveAimFields();
    this._clearTrayAimFields();
  }

  step(dt: number, fxActive: boolean): void {
    const ms = Math.max(0, dt) * 1000;
    if (this.hourglassFxElapsedMs >= 0) {
      this.hourglassFxElapsedMs += ms;
      if (this.hourglassFxElapsedMs >= POWERUP_FX_HOURGLASS_MS) this.hourglassFxElapsedMs = -1;
    }
    if (this.plaqueElapsedMs >= 0) {
      this.plaqueElapsedMs += ms;
      if (this.plaqueElapsedMs >= POWERUP_PLAQUE_MS) {
        this.plaqueElapsedMs = -1;
        this.plaqueText = '';
        this.plaqueKind = '';
      }
    }
    if (!fxActive) {
      if (this.swapArcCount > 0) this.swapArcCount = 0;
      if (this.plaqueElapsedMs < 0 && this.sieveRadius > 0) {
        this.sieveRow = -1;
        this.sieveCol = -1;
        this.sieveRadius = 0;
      }
    }
  }

  resetForLevel(): void {
    this.clearAiming();
    this.hourglassFxElapsedMs = -1;
    this.plaqueText = '';
    this.plaqueKind = '';
    this.plaqueElapsedMs = -1;
    this.sieveRow = -1;
    this.sieveCol = -1;
    this.sieveRadius = 0;
    this.swapArcCount = 0;
    this.clearSieveRaster();
    this.clearSieveFunnel();
    this.clearTrayShift();
  }
}
