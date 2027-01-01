/**
 * G2′ 解环器表现队列（协作模块）—— 自 `beads-game.ts` 抽出（Wave B4a · WXG-T-1378）。
 *
 * 边界：本模块负责「点名 → 相 A 预警 → 相 B 逐颗归位 → 序列末过关判定」的队列状态与
 * 推进时序；真正改棋盘 / 切状态机经 `SolverFxHost` 回调回主类，避免反向依赖 `beads-game.ts`。
 * `paused` 冻结不作废、非 `playing` 作废、`while` 追帧、零归位告警均逐行等价搬移。
 */
import type { BeadsPhase, GameMode } from '../state.js';
import type { PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { IRON_GLOW_BAND_GAP_MS, IRON_GLOW_START_MS, IRON_GLOW_TOTAL_MS, SOLVER_HINT_MS, SOLVER_MAX_CELLS, SOLVER_STAGGER_MS, solverSequenceMs } from '../../config/tuning/motion-solver.js';


/**
 * G2′ `vfx_solver_restore` 队列槽（WXG-T-150 / `assets-spec §1.6.2a`）。
 *
 * 命名成单独类型（而非内联）是为了给相 B 的执行入口 `_solveMisplaced` 一个
 * **可空**形参：`null` = 手动路径（走 G1 单槽门），非空 = 解环器路径（进队列）。
 */
export interface SolverFxQueue {
  /** 序列内已推进的毫秒。 */
  elapsedMs: number;
  /** `solverSequenceMs(count)` ⇒ 快照标量的分母（单一真源在 tuning）。 */
  totalMs: number;
  /** 点名颗数（= `cellRows` 有效长度）。 */
  count: number;
  /** 下一颗待执行的序号（`while` 追帧用）。 */
  step: number;
  /** 实际归位成功的颗数（序列末过关判定与零归位警告用）。 */
  solved: number;
  readonly cellRows: number[];
  readonly cellCols: number[];
  landCount: number;
  readonly landRows: number[];
  readonly landCols: number[];
  readonly landSteps: number[];
  readonly landOldColors: number[];
  /** `[WXG-T-1290 · spec §3.4]` 点名道具种（`arm` 传入；`randomRestore` 驱动筛豆微晃）。 */
  kind?: 'windowRestore' | 'randomRestore';
}

/** 主类装配给解环器队列的只读宿主（逐帧只读字段 / 到点回调，零每帧分配）。 */
export interface SolverFxHost {
  readonly phase: BeadsPhase;
  readonly mode: GameMode;
  solveMisplaced(row: number, col: number, fx: SolverFxQueue, step: number): boolean;
  isGridComplete(): boolean;
  completeStage(): void;
  transitionToClear(): void;
  onVisualWaveImpact?(row: number, col: number, colorIdx: number, waveIdx: number, waveTotal: number): void;
}

/**
 * 相 B 落座格登记（G2′）：`fx` 非空时写入 `landRows/landCols/landSteps/landCount`。
 * 定长数组越界 = 静默丢弃（上界已由 `SOLVER_MAX_CELLS × 2` 保证，不每帧抛错）。
 */
export function recordSolverLand(
  fx: SolverFxQueue,
  step: number,
  row: number,
  col: number,
): void {
  const i = fx.landCount;
  if (i >= fx.landRows.length) return;
  fx.landRows[i] = row;
  fx.landCols[i] = col;
  fx.landSteps[i] = step;
  fx.landCount = i + 1;
}

const VISUAL_WAVE_MAX = 8;

/**
 * G2′ 起播 / 逐帧推进控制器。
 *
 * - `arm()`：`usePowerup` 只点名，本方法原地覆写构造期预分配的定长槽（`SOLVER_MAX_CELLS` / ×2）
 *   ⇒ 点击帧零对象 / 零数组分配，只写值。
 * - `armVisual()`：智能链已改盘后只驱动纯表现波前 / 微晃 / 跳落 / 金环与限流冲击回调。
 * - `step()`：**不是表现层步进** —— `paused` 冻结不作废；其他非 `playing` 相位作废队列；
 *   逐颗按 `SOLVER_HINT_MS + SOLVER_STAGGER_MS × step` 到点，`while` 追帧；过关判定排在序列末。
 */
export class SolverFxController {
  private readonly _slot: SolverFxQueue;
  private _active = false;
  private _visualOnly = false;
  private _waveCount = 0;
  private readonly _waveStep = new Array<number>(VISUAL_WAVE_MAX).fill(0);
  private readonly _waveRow = new Array<number>(VISUAL_WAVE_MAX).fill(-1);
  private readonly _waveCol = new Array<number>(VISUAL_WAVE_MAX).fill(-1);
  private readonly _waveColor = new Array<number>(VISUAL_WAVE_MAX).fill(0);
  private readonly _waveFired = new Uint8Array(VISUAL_WAVE_MAX);

  constructor(private readonly _host: SolverFxHost) {
    this._slot = {
      elapsedMs: 0,
      totalMs: 0,
      count: 0,
      step: 0,
      solved: 0,
      cellRows: new Array<number>(SOLVER_MAX_CELLS).fill(-1),
      cellCols: new Array<number>(SOLVER_MAX_CELLS).fill(-1),
      landCount: 0,
      landRows: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
      landCols: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
      landSteps: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
      landOldColors: new Array<number>(SOLVER_MAX_CELLS * 2).fill(0),
      kind: undefined,
    };
  }

  /** 当前在途队列（快照投影只读源）。 */
  get current(): SolverFxQueue | null {
    return this._active ? this._slot : null;
  }

  /** 是否处于在途序列（`FeedbackFx.stepPresentation` 的表现层互斥门用）。 */
  get active(): boolean {
    return this._active;
  }

  /** 是否处于智能链纯表现波前态（音频/触觉抑制 t=0 `bead:placed` 抢拍）。 */
  get visualActive(): boolean {
    return this._active && this._visualOnly;
  }

  /** 换关 / 重试 ⇒ 作废在途队列。 */
  reset(): void {
    this._active = false;
    this._visualOnly = false;
    this._waveCount = 0;
  }

  arm(cells: readonly { row: number; col: number }[], type?: PowerupType): void {
    this._visualOnly = false;
    this._waveCount = 0;
    const n = cells.length < SOLVER_MAX_CELLS ? cells.length : SOLVER_MAX_CELLS;
    if (n === 0) return; // `empty`/`invalid` 已由调用方早退；防御性不建空序列
    const slot = this._slot;
    const cellRows = slot.cellRows;
    const cellCols = slot.cellCols;
    const landRows = slot.landRows;
    const landCols = slot.landCols;
    const landSteps = slot.landSteps;
    const landOldColors = slot.landOldColors;
    // 清上轮残留尾槽：点名区 [n..prevCount) 与已写落座区 [0..prevLandCount)。
    for (let i = n; i < slot.count; i++) {
      cellRows[i] = -1;
      cellCols[i] = -1;
    }
    for (let i = 0; i < slot.landCount; i++) {
      landRows[i] = -1;
      landCols[i] = -1;
      landSteps[i] = -1;
      landOldColors[i] = 0;
    }
    for (let i = 0; i < n; i++) {
      cellRows[i] = cells[i]!.row;
      cellCols[i] = cells[i]!.col;
    }
    slot.elapsedMs = 0;
    slot.totalMs = solverSequenceMs(n);
    slot.count = n;
    slot.step = 0;
    slot.solved = 0;
    slot.landCount = 0;
    // `[WXG-T-1290 · spec §3.4]` 点名道具种（仅 windowRestore / randomRestore 经本队列；其余 undefined）。
    slot.kind = type === 'windowRestore' || type === 'randomRestore' ? type : undefined;
    this._active = true;
  }

  armVisual(
    namedCells: readonly { readonly row: number; readonly col: number }[],
    landCells: readonly { readonly row: number; readonly col: number }[],
    landSteps: readonly number[],
    type: 'windowRestore' | 'randomRestore',
    waveImpacts?: readonly { readonly step: number; readonly row: number; readonly col: number; readonly colorIdx: number }[],
    landOldColors?: readonly number[],
  ): void {
    const slot = this._slot;
    const n = namedCells.length < SOLVER_MAX_CELLS ? namedCells.length : SOLVER_MAX_CELLS;
    const cellRows = slot.cellRows;
    const cellCols = slot.cellCols;
    for (let i = n; i < slot.count; i++) {
      cellRows[i] = -1;
      cellCols[i] = -1;
    }
    for (let i = 0; i < n; i++) {
      cellRows[i] = namedCells[i]!.row;
      cellCols[i] = namedCells[i]!.col;
    }
    const maxLand = slot.landRows.length;
    const ln = landCells.length < maxLand ? landCells.length : maxLand;
    const landRows = slot.landRows;
    const landCols = slot.landCols;
    const lSteps = slot.landSteps;
    const lOld = slot.landOldColors;
    for (let i = ln; i < slot.landCount; i++) {
      landRows[i] = -1;
      landCols[i] = -1;
      lSteps[i] = -1;
      lOld[i] = 0;
    }
    let maxStep = 0;
    for (let i = 0; i < ln; i++) {
      const st = landSteps[i] ?? 0;
      landRows[i] = landCells[i]!.row;
      landCols[i] = landCells[i]!.col;
      lSteps[i] = st;
      lOld[i] = landOldColors ? (landOldColors[i] ?? 0) : 0;
      if (st > maxStep) maxStep = st;
    }
    slot.elapsedMs = 0;
    slot.count = n;
    slot.step = n;
    slot.solved = n;
    slot.landCount = ln;
    slot.totalMs = type === 'windowRestore' ? IRON_GLOW_TOTAL_MS : solverSequenceMs(maxStep + 1);
    slot.kind = type;
    const wn = waveImpacts ? (waveImpacts.length < VISUAL_WAVE_MAX ? waveImpacts.length : VISUAL_WAVE_MAX) : 0;
    this._waveCount = wn;
    for (let i = 0; i < wn; i++) {
      const w = waveImpacts![i]!;
      this._waveStep[i] = w.step;
      this._waveRow[i] = w.row;
      this._waveCol[i] = w.col;
      this._waveColor[i] = w.colorIdx;
      this._waveFired[i] = 0;
    }
    this._visualOnly = true;
    this._active = true;
  }

  step(dt: number): void {
    if (!this._active) return;
    const fx = this._slot;
    const phase = this._host.phase;
    if (phase === 'paused') return;
    if (phase !== 'playing') {
      this._active = false;
      this._visualOnly = false;
      this._waveCount = 0;
      return;
    }
    fx.elapsedMs += Math.max(0, dt) * 1000;
    if (this._visualOnly) {
      for (let i = 0; i < this._waveCount; i++) {
        const triggerMs = fx.kind === 'windowRestore'
          ? IRON_GLOW_START_MS + IRON_GLOW_BAND_GAP_MS * this._waveStep[i]!
          : SOLVER_HINT_MS + SOLVER_STAGGER_MS * this._waveStep[i]!;
        if (this._waveFired[i] === 0 && fx.elapsedMs >= triggerMs) {
          this._waveFired[i] = 1;
          this._host.onVisualWaveImpact?.(this._waveRow[i]!, this._waveCol[i]!, this._waveColor[i]!, i, this._waveCount);
        }
      }
      if (fx.elapsedMs >= fx.totalMs) {
        this._active = false;
        this._visualOnly = false;
        this._waveCount = 0;
      }
      return;
    }
    while (fx.step < fx.count) {
      if (fx.elapsedMs < SOLVER_HINT_MS + SOLVER_STAGGER_MS * fx.step) break;
      // 预警窗口内玩家可能已自行取走该珠 ⇒ 静默跳过（不警告、不补动画）。
      if (this._host.solveMisplaced(fx.cellRows[fx.step]!, fx.cellCols[fx.step]!, fx, fx.step)) {
        fx.solved++;
      }
      fx.step++;
    }
    if (fx.elapsedMs < fx.totalMs) return;
    this._active = false;
    if (fx.solved === 0) {
      // 点名却无一可归位（几何上不应发生，除非玩家刚好全取走）⇒ 记警告供回归排查。
      console.warn(`[beads] S6 解环器点名 ${fx.count} 格、实际归位 0 格`);
      return;
    }
    // 归位后可能达成零错位 ⇒ cleared-priority（core-loop §2.2.2）。
    if (this._host.isGridComplete()) {
      if (this._host.mode === 'sprint') this._host.completeStage();
      else this._host.transitionToClear();
    }
  }
}
