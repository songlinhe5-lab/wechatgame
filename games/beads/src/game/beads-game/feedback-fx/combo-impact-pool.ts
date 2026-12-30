/**
 * 连击与冲击表现池（`WXG-T-1394` · Wave C6-R2 自 `feedback-fx.ts` 剥离，pure-refactor 零行为变化）。
 *
 * 承载：连击工艺飘字 / 通用 `+Xs` 飞钟 / 计时胶囊弹跳 / 续连微脉冲 / 冲击环定长池 /
 * 整盘轻缩脉冲 / 邻珠涟漪 / 单色齐备深红烫环（`WXG-T-1285/1286/1291/1349`）。
 * 边界（R-1-child-to-host 零反引）：⛔ 不 import `../feedback-fx.js`；烫熨激活判定、
 * 飞钟到达与封箱 D2 清理经 `ComboImpactPoolHost` 反向触达。
 * 热路径零分配：所有定长池构造期一次预分配，逐帧只写值。
 */
import { COMBO_PULSE_MS, COMBO_TOAST_LV1_MS, COMBO_TOAST_LV2_MS, COMBO_TOAST_LV3_MS, COMBO_TOAST_POOL_MAX, TIMER_BONUS_FLASH_MS, TIMER_BONUS_LABEL_MS, TIMER_BONUS_MERGE_MS } from '../../../config/tuning/motion-feedback.js';
import { BATCH_PULSE_BIG_MS, BATCH_PULSE_MED_MS, COLOR_COMPLETE_RING_MS, COMBO_TOAST_LV4_MS, IMPACT_POOL_MAX, IMPACT_RING_MS, IMPACT_TIER_BIG_MIN, IMPACT_TIER_MED_MIN, NEIGHBOR_RIPPLE_DELAY_MS, NEIGHBOR_RIPPLE_MS, NEIGHBOR_RIPPLE_SINGLE_DELAY_MS, NEIGHBOR_RIPPLE_SINGLE_MS, TIME_FLY_MS, TIME_FLY_POOL_MAX, TIMER_BOUNCE_MS } from '../../../config/tuning/motion-flight.js';


// ───────────────────────────────── 类型（自宿主原样迁出） ─────────────────────────────────

/**
 * [WXG-T-1285 · spec §3.4] 冲击环定长池槽（构造期一次分配，逐帧只写值）。
 * `active = false` 或 `elapsedMs >= IMPACT_RING_MS` ⇒ 空槽可复用。
 */
export type ImpactSlot = {
  active: boolean;
  row: number;
  col: number;
  colorIdx: number;
  tier: number;
  elapsedMs: number;
};

/**
 * [WXG-T-1286 · spec §3.4] 工艺飘字定长池槽（构造期一次分配，逐帧只写值，K-258 同形）。
 * `tier` 派生时长（≤1 → LV1 / 2 → LV2 / ≥3 → LV3）；`active = false` 或播完 ⇒ 空槽可复用。
 */
export type ComboToastSlot = {
  active: boolean;
  streak: number;
  tier: number;
  row: number;
  col: number;
  elapsedMs: number;
  /** `[WXG-T-1291 · spec §3.4]` 本拍心流跳分（飘字 `+N` 读数；0 = 不显示）。 */
  points: number;
};

/**
 * `[WXG-T-1291 · spec §3.4]` 通用 `+Xs` 飞钟定长池槽（`TIME_FLY_POOL_MAX = 4`，构造期
 * 一次分配，热路径零分配）。`reason = 0` = S2 清色奖秒、`1` = 心流连击加时（view 依此区分
 * 外环样式）；`active = false` 或播满 `TIME_FLY_MS` 即回收；到点触发倒计时胶囊弹跳。
 */
export type TimeFlySlot = {
  active: boolean;
  seconds: number;
  reason: number;
  row: number;
  col: number;
  elapsedMs: number;
};

/** `ComboImpactPool` 宿主接口（⛔ 反向 import `feedback-fx.js`，全部经回调触达）。 */
export interface ComboImpactPoolHost {
  /** 烫熨演出是否激活（在播或已定型）⇒ `armColorCompleteRing` 跳过不叠加。 */
  ironOrWaveActive(): boolean;
  /** 封箱排空连带清 D2 三项呈现（宿主 `_resetTransitionPolish`）。 */
  resetTransitionPolish(): void;
  /** `[WXG-T-1291]` 通用 `+Xs` 飞钟到达闹钟帧回调（同帧多枚只广播一次）。 */
  onTimeBonusFlyArrived?(): void;
}

/** 连击飘字 / 飞钟 / 冲击环 / 烫环（`WXG-T-1394`）。 */
export class ComboImpactPool {
  /**
   * `[WXG-T-1285 · spec §3.4]` 冲击环定长池（`IMPACT_POOL_MAX` = 16，构造期一次分配）：
   * 落子飞行触底帧登记（含池满即时落座退化路径）；槽满覆写 `elapsedMs` 最大者（最老槽）。
   * `armPlace(colorIdx > 0)` 同步落 1 条 `tier=0` 环。换关 / 重置全部复位。
   */
  private readonly _impacts: ImpactSlot[] = Array.from({ length: IMPACT_POOL_MAX }, () => ({
    active: false,
    row: -1,
    col: -1,
    colorIdx: 0,
    tier: 0,
    elapsedMs: 0,
  }));
  /** `[WXG-T-1285]` 整盘零位移轻缩脉冲：`-1` = 未播放；`tier` 1/2 分档（高档覆盖低档不降档）。 */
  private _batchPulseElapsedMs = -1;
  private _batchPulseTier = 0;
  /** `[WXG-T-1285]` 邻珠涟漪：`-1` = 未播放；`tier=1` 单颗轻震、`tier=2` 大批尾豆。 */
  private _rippleElapsedMs = -1;
  private _rippleCenterRow = -1;
  private _rippleCenterCol = -1;
  private _rippleTier = 0;
  /** [WXG-T-1286] 高档续连微脉冲单槽（`-1` = 未播放，200ms 单峰光环）。 */
  private _comboPulseElapsedMs = -1;
  private _comboPulseTier = 0;
  private _comboPulseRow = -1;
  private _comboPulseCol = -1;
  /**
   * [WXG-T-1286 · spec §3.4] 短瞬工艺飘字定长池（`COMBO_TOAST_POOL_MAX` = 4，构造期一次
   * 分配，热路径零分配）：满槽覆写 `elapsedMs` 最大者（最老槽，判例 = `_registerImpact`）。
   * 时长由 `tier` 派生（500/650/750ms）；换关 / 重试全部复位。
   */
  private readonly _comboToasts: ComboToastSlot[] = Array.from({ length: COMBO_TOAST_POOL_MAX }, () => ({
    active: false,
    streak: 0,
    tier: 0,
    row: -1,
    col: -1,
    elapsedMs: 0,
    points: 0,
  }));
  /**
   * `[WXG-T-1291 · spec §3.4]` 通用 `+Xs` 飞钟定长池（`TIME_FLY_POOL_MAX` = 4，构造期一次
   * 分配，热路径零分配）：空槽优先，满槽覆写 `elapsedMs` 最大者（最老槽，K-249 同判例）。
   */
  private readonly _timeFlies: TimeFlySlot[] = Array.from({ length: TIME_FLY_POOL_MAX }, () => ({
    active: false,
    seconds: 0,
    reason: 0,
    row: -1,
    col: -1,
    elapsedMs: 0,
  }));
  /** 倒计时胶囊弹跳计时（`-1` = 空闲；飞行到点置 `0`，推进 `TIMER_BOUNCE_MS` 到点归 `-1`）。 */
  private _timerBounceElapsedMs = -1;
  /** `[WXG-T-1428]` Scene 5 落钟强化：数字金闪 / 轻标（1 心流奖励 / 2 连击加时）/ 合并窗口（均 `-1` 空闲）。 */
  private _timerFlashElapsedMs = -1;
  private _timerLabelKind = 0; private _timerLabelSec = 0;
  private _timerLabelElapsedMs = -1; private _timerLabelWindowMs = -1;
  /**
   * `[WXG-T-1349 · spec §3.5]` 单色齐备深红烫环（`-1` = 非激活；`COLOR_COMPLETE_RING_MS`
   * 单峰 0→1 到点自清；烫熨演出激活期 `armColorCompleteRing` 跳过不叠加）。
   */
  private _colorCompleteRingElapsedMs = -1;
  private _colorCompleteRingRow = -1;
  private _colorCompleteRingCol = -1;
  private _colorCompleteRingColorIdx = 0;

  constructor(private readonly _host: ComboImpactPoolHost) {}

  // ───────────────────────── 只读面（宿主 writeSnapshot 同源） ─────────────────────────
  get impacts(): readonly ImpactSlot[] { return this._impacts; }
  get batchPulseElapsedMs(): number { return this._batchPulseElapsedMs; }
  get batchPulseTier(): number { return this._batchPulseTier; }
  get rippleElapsedMs(): number { return this._rippleElapsedMs; }
  get rippleCenterRow(): number { return this._rippleCenterRow; }
  get rippleCenterCol(): number { return this._rippleCenterCol; }
  get rippleTier(): number { return this._rippleTier; }
  get comboToasts(): readonly ComboToastSlot[] { return this._comboToasts; }
  get comboPulseElapsedMs(): number { return this._comboPulseElapsedMs; }
  get comboPulseTier(): number { return this._comboPulseTier; }
  get comboPulseRow(): number { return this._comboPulseRow; }
  get comboPulseCol(): number { return this._comboPulseCol; }
  get timeFlies(): readonly TimeFlySlot[] { return this._timeFlies; }
  get timerBounceElapsedMs(): number { return this._timerBounceElapsedMs; }
  get timerFlashElapsedMs(): number { return this._timerFlashElapsedMs; }
  get timerLabelKind(): number { return this._timerLabelKind; }
  get timerLabelSeconds(): number { return this._timerLabelSec; }
  get timerLabelElapsedMs(): number { return this._timerLabelElapsedMs; }
  get colorCompleteRingElapsedMs(): number { return this._colorCompleteRingElapsedMs; }
  get colorCompleteRingRow(): number { return this._colorCompleteRingRow; }
  get colorCompleteRingCol(): number { return this._colorCompleteRingCol; }
  get colorCompleteRingColorIdx(): number { return this._colorCompleteRingColorIdx; }

  /** 飘字时长派生单一真源（spec §3.4 四档；`tier` 异常按 Lv1 回落）。 */
  _comboToastTotalMs(tier: number): number {
    return tier <= 1 ? COMBO_TOAST_LV1_MS : tier === 2 ? COMBO_TOAST_LV2_MS : tier === 3 ? COMBO_TOAST_LV3_MS : COMBO_TOAST_LV4_MS;
  }

  // ───────────────────────────── 公开起播入口 ─────────────────────────────
  /**
   * [WXG-T-1286 · spec §3.4] 武装短瞬工艺飘字（零分配）：空槽优先；满槽覆写
   * `elapsedMs` 最大者（最老槽，判例 = `_registerImpact`，K-249 池满回收已播槽）。
   * 时长由 `tier` 派生（`≤1` → 500ms / `2` → 650ms / `≥3` → 750ms）。
   */
  armComboToast(streak: number, tier: number, row: number, col: number, points = 0): void {
    let target: ComboToastSlot | null = null;
    for (let i = 0; i < this._comboToasts.length; i++) {
      const s = this._comboToasts[i]!;
      if (!s.active) {
        target = s;
        break;
      }
    }
    if (!target) {
      let oldestMs = -1;
      for (let i = 0; i < this._comboToasts.length; i++) {
        const s = this._comboToasts[i]!;
        if (s.elapsedMs > oldestMs) {
          oldestMs = s.elapsedMs;
          target = s;
        }
      }
    }
    target!.active = true;
    target!.streak = streak;
    target!.tier = tier;
    target!.row = row;
    target!.col = col;
    target!.elapsedMs = 0;
    target!.points = points;
  }

  /**
   * `[WXG-T-1291 · spec §3.4]` 通用 `+Xs` 飞钟起播（零分配）：空槽优先；满槽覆写
   * `elapsedMs` 最大者（最老槽，K-249 池满回收同判例）。`reasonKind`：0 = 清色奖秒、
   * 1 = 心流连击加时。到点由 `_stepTimeFlies` 置 `_timerBounceElapsedMs = 0` 触发弹跳。
   */
  armTimeBonusFly(seconds: number, reasonKind: number, row: number, col: number): void {
    if (!(seconds > 0)) return;
    let target: TimeFlySlot | null = null;
    for (let i = 0; i < this._timeFlies.length; i++) {
      const s = this._timeFlies[i]!;
      if (!s.active) {
        target = s;
        break;
      }
    }
    if (!target) {
      let oldestMs = -1;
      for (let i = 0; i < this._timeFlies.length; i++) {
        const s = this._timeFlies[i]!;
        if (s.elapsedMs > oldestMs) {
          oldestMs = s.elapsedMs;
          target = s;
        }
      }
    }
    target!.active = true;
    target!.seconds = seconds;
    target!.reason = reasonKind;
    target!.row = row;
    target!.col = col;
    target!.elapsedMs = 0;
  }

  /** [WXG-T-1286 · spec §3.4] 武装高档续连微脉冲单槽（200ms；高档覆盖低档不降档）。
   *  [T-Fix-01 · 一轮盲审 P1] 串档根治：仅在脉冲**活跃期**保高档（`Math.max`）；
   *  已到期/未激活（`_comboPulseElapsedMs < 0`）⇒ 直接赋值——否则同局先达 Lv3 续连
   *  过期后断连再打 Lv2 续连，会永久误绘 Lv3 四边灯晕（`_comboPulseTier` 到期未归零残留）。 */
  armComboPulse(tier: number, row: number, col: number): void {
    const wasActive = this._comboPulseElapsedMs >= 0 && this._comboPulseTier > 0;
    this._comboPulseElapsedMs = 0;
    this._comboPulseTier = wasActive ? Math.max(this._comboPulseTier, tier) : tier;
    this._comboPulseRow = row;
    this._comboPulseCol = col;
  }

  /**
   * `[WXG-T-1290 · spec §3.4]` 单格轻冲击环（`tier = 0`）：供 `_solveMisplaced` 80ms 错峰落座补
   * 冲击（不撞 `armPlace` 120ms 重启门，走 `_registerImpact` 池满回收最老槽同一机制）。
   */
  registerCellImpact(row: number, col: number, colorIdx: number): void {
    this._registerImpact(row, col, colorIdx, 0);
  }

  /**
   * `[WXG-T-1349 · spec §3.5]` 单色齐备深红烫环起播：烫熨演出激活期（在播或已定型）
   * 跳过不叠加；重复起播 = 从头重放（同定位脉冲判例）。
   */
  armColorCompleteRing(row: number, col: number, colorIdx: number): void {
    if (this._host.ironOrWaveActive()) return;
    this._colorCompleteRingElapsedMs = 0;
    this._colorCompleteRingRow = row;
    this._colorCompleteRingCol = col;
    this._colorCompleteRingColorIdx = colorIdx;
  }

  /**
   * [WXG-T-1286 · 用户 2026-12-14 授权随迁] 排空**本单新增的连击表现池**（工艺飘字 + 续连微脉冲）。
   * 封箱夹具（`seal-fixture.ts`）专用：飘字 500/650/750ms > 550ms 排空预算，而预算推进时长
   * 本身绑定基线 sha（推进更久会跨 HUD 时钟读数 / idle 提示淡入相位 ⇒ sha 漂移且计数不变，
   * 实测 advance 0.8/1.0 同 sha、≠ 0.55 基线）⇒ 固定预算排空后**显式清池**，静态帧回归
   * 「comboToastCount=0」零漂移前提。升档 VFX（≤350ms）与既有池在预算内自然过期，不清。
   */
  clearComboPresentations(): void {
    for (let i = 0; i < this._comboToasts.length; i++) this._comboToasts[i]!.active = false;
    this._comboPulseElapsedMs = -1;
    this._comboPulseTier = 0;
    this._comboPulseRow = -1;
    this._comboPulseCol = -1;
    // `[WXG-T-1291]` 飞钟池与胶囊弹跳同属本单新增表现池，封箱排空一并清零。
    for (let i = 0; i < this._timeFlies.length; i++) this._timeFlies[i]!.active = false;
    this._timerBounceElapsedMs = -1;
    this._timerFlashElapsedMs = -1; this._timerLabelKind = 0; this._timerLabelSec = 0;
    this._timerLabelElapsedMs = -1; this._timerLabelWindowMs = -1;
    this._host.resetTransitionPolish();
  }

  // ───────────────────────────── 冲击环 / 脉冲 / 涟漪 ─────────────────────────────
  /** 冲击环登记（零分配）：优先取空槽；全槽在播 ⇒ 覆写 `elapsedMs` 最大者（最老槽）。 */
  _registerImpact(row: number, col: number, colorIdx: number, tier: number): void {
    let target: ImpactSlot | null = null;
    for (let i = 0; i < this._impacts.length; i++) {
      const s = this._impacts[i]!;
      if (!s.active) {
        target = s;
        break;
      }
    }
    if (!target) {
      let oldestMs = -1;
      let oldestIdx = 0;
      for (let i = 0; i < this._impacts.length; i++) {
        const s = this._impacts[i]!;
        if (s.elapsedMs > oldestMs) {
          oldestMs = s.elapsedMs;
          oldestIdx = i;
        }
      }
      target = this._impacts[oldestIdx]!;
    }
    target.active = true;
    target.row = row;
    target.col = col;
    target.colorIdx = colorIdx;
    target.tier = tier;
    target.elapsedMs = 0;
  }

  /**
   * 落子飞行触底统一登记口（正常触底与池满即时落座退化路径共用）：
   * `tier = lastInBatch ? (batchSize >= 9 ? 2 : batchSize >= 4 ? 1 : 0) : 0`；
   * 末珠 `≥ IMPACT_TIER_MED_MIN` ⇒ 整盘轻缩脉冲（高档覆盖低档，不降档）；
   * 末珠 `≥ IMPACT_TIER_BIG_MIN` ⇒ 邻珠 1 圈涟漪（中心 = 末珠触底格）。
   * 取回（`BOARD_TO_TRAY`）路径由调用方短路，⛔ 不进本方法。
   */
  _registerFlightImpact(row: number, col: number, colorIdx: number, lastInBatch: boolean, batchSize: number): void {
    const n = Number.isFinite(batchSize) ? Math.max(1, batchSize) : 1;
    const tier = lastInBatch ? (n >= IMPACT_TIER_BIG_MIN ? 2 : n >= IMPACT_TIER_MED_MIN ? 1 : 0) : 0;
    this._registerImpact(row, col, colorIdx, tier);
    if (lastInBatch && n >= IMPACT_TIER_MED_MIN) this._armBatchPulse(tier);
    if (lastInBatch && n === 1) this._armNeighborRipple(row, col, 1);
    if (lastInBatch && n >= IMPACT_TIER_BIG_MIN) this._armNeighborRipple(row, col, 2);
  }

  /** 整盘轻缩脉冲起播：在播高档不被低档/同档覆盖（spec §3.4「高档覆盖低档，不降档」）。 */
  private _armBatchPulse(tier: number): void {
    if (this._batchPulseElapsedMs >= 0 && tier <= this._batchPulseTier) return;
    this._batchPulseElapsedMs = 0;
    this._batchPulseTier = tier;
  }

  /** 邻珠涟漪起播（防连片共振/防抢槽）：在播同档或高档不被低/同档覆写重置；`tier=2` 可晋升 `tier=1`。 */
  private _armNeighborRipple(row: number, col: number, tier: 1 | 2): void {
    if (this._rippleElapsedMs >= 0 && tier <= this._rippleTier) return;
    this._rippleElapsedMs = 0; this._rippleCenterRow = row; this._rippleCenterCol = col; this._rippleTier = tier;
  }

  // ───────────────────────────── 推进 ─────────────────────────────
  /** 单色齐备烫环推进：`COLOR_COMPLETE_RING_MS` 定长自清（同直填引导判例）。 */
  _stepColorCompleteRing(dt: number): void {
    if (this._colorCompleteRingElapsedMs < 0) return;
    this._colorCompleteRingElapsedMs += Math.max(0, dt) * 1000;
    if (this._colorCompleteRingElapsedMs >= COLOR_COMPLETE_RING_MS) {
      this._colorCompleteRingElapsedMs = -1;
      this._colorCompleteRingRow = -1;
      this._colorCompleteRingCol = -1;
      this._colorCompleteRingColorIdx = 0;
    }
  }

  _stepImpacts(stepMs: number): void {
    if (stepMs <= 0) return;
    for (let i = 0; i < this._impacts.length; i++) {
      const s = this._impacts[i]!;
      if (!s.active) continue;
      s.elapsedMs += stepMs;
      if (s.elapsedMs >= IMPACT_RING_MS) s.active = false;
    }
  }

  _stepBatchPulse(stepMs: number): void {
    if (this._batchPulseElapsedMs < 0 || stepMs <= 0) return;
    this._batchPulseElapsedMs += stepMs;
    const total = this._batchPulseTier >= 2 ? BATCH_PULSE_BIG_MS : BATCH_PULSE_MED_MS;
    if (this._batchPulseElapsedMs >= total) {
      this._batchPulseElapsedMs = -1;
      this._batchPulseTier = 0;
    }
  }

  _stepRipple(stepMs: number): void {
    if (this._rippleElapsedMs < 0 || stepMs <= 0) return;
    this._rippleElapsedMs += stepMs;
    const limit = this._rippleTier === 1 ? NEIGHBOR_RIPPLE_SINGLE_DELAY_MS + NEIGHBOR_RIPPLE_SINGLE_MS : NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS;
    if (this._rippleElapsedMs >= limit) { this._rippleElapsedMs = -1; this._rippleCenterRow = -1; this._rippleCenterCol = -1; this._rippleTier = 0; }
  }

  /** [WXG-T-1286 · spec §3.4] 工艺飘字池推进：各槽独立计时，按 tier 派生时长到点自清。 */
  _stepComboToasts(stepMs: number): void {
    if (stepMs <= 0) return;
    for (let i = 0; i < this._comboToasts.length; i++) {
      const t = this._comboToasts[i]!;
      if (!t.active) continue;
      t.elapsedMs += stepMs;
      if (t.elapsedMs >= this._comboToastTotalMs(t.tier)) t.active = false;
    }
  }

  /** [WXG-T-1286 · spec §3.4] 高档续连微脉冲推进：`COMBO_PULSE_MS` 到点自清（零残留）。
   *  [T-Fix-01 · 一轮盲审 P1] 到期同步归零 tier/row/col——否则 `armComboPulse` 的
   *  活跃期判定与 `writeSnapshot` 的 pulseLive 读数会吃到上一轮档位残留（串档根源）。 */
  _stepComboPulse(stepMs: number): void {
    if (this._comboPulseElapsedMs < 0 || stepMs <= 0) return;
    this._comboPulseElapsedMs += stepMs;
    if (this._comboPulseElapsedMs >= COMBO_PULSE_MS) {
      this._comboPulseElapsedMs = -1;
      this._comboPulseTier = 0;
      this._comboPulseRow = -1;
      this._comboPulseCol = -1;
    }
  }

  /**
   * `[WXG-T-1291 · spec §3.4]` 飞钟池推进：各槽独立计时，到点回收并触发倒计时胶囊弹跳
   * （`_timerBounceElapsedMs = 0`，同帧即可见 `timerBounceProgress > 0`）。
   */
  _stepTimeFlies(stepMs: number): void {
    if (stepMs <= 0) return;
    let arrived = false;
    for (let i = 0; i < this._timeFlies.length; i++) {
      const f = this._timeFlies[i]!;
      if (!f.active) continue;
      f.elapsedMs += stepMs;
      if (f.elapsedMs >= TIME_FLY_MS) {
        f.active = false;
        this._timerBounceElapsedMs = 0;
        this._timerFlashElapsedMs = 0;
        // `[WXG-T-1428]` 1200ms 合并窗内连发原地累加（同帧多枚亦累加）；reason 0 legacy ⇒ 连击加时，余 ⇒ 心流奖励。
        const kind = f.reason === 0 ? 2 : 1;
        const merging = this._timerLabelElapsedMs >= 0 && this._timerLabelWindowMs <= TIMER_BONUS_MERGE_MS;
        this._timerLabelSec = merging ? this._timerLabelSec + f.seconds : f.seconds;
        this._timerLabelKind = kind;
        this._timerLabelElapsedMs = 0;
        this._timerLabelWindowMs = 0;
        arrived = true;
      }
    }
    // 同帧多枚到达只广播一次（音频预算同帧守卫口径）。
    if (arrived) this._host.onTimeBonusFlyArrived?.();
  }

  /** `[WXG-T-1291 · spec §3.4]` 计时胶囊弹跳推进：`TIMER_BOUNCE_MS` 到点归 `-1`（零残留）。 */
  _stepTimerBounce(stepMs: number): void {
    if (this._timerBounceElapsedMs < 0 || stepMs <= 0) return;
    this._timerBounceElapsedMs += stepMs;
    if (this._timerBounceElapsedMs >= TIMER_BOUNCE_MS) this._timerBounceElapsedMs = -1;
  }

  /** `[WXG-T-1428]` Scene 5 落钟强化推进：金闪 450ms / 合并窗 1200ms / 轻标 1100ms 到点自清。 */
  _stepTimerBonus(stepMs: number): void {
    if (stepMs <= 0) return;
    if (this._timerFlashElapsedMs >= 0) this._timerFlashElapsedMs += stepMs;
    if (this._timerFlashElapsedMs >= TIMER_BONUS_FLASH_MS) this._timerFlashElapsedMs = -1;
    if (this._timerLabelWindowMs >= 0) this._timerLabelWindowMs += stepMs;
    if (this._timerLabelWindowMs > TIMER_BONUS_MERGE_MS) this._timerLabelWindowMs = -1;
    if (this._timerLabelElapsedMs >= 0) this._timerLabelElapsedMs += stepMs;
    if (this._timerLabelElapsedMs >= TIMER_BONUS_LABEL_MS) {
      this._timerLabelElapsedMs = -1; this._timerLabelKind = 0; this._timerLabelSec = 0;
    }
  }

  // ───────────────────────────── 换关复位 ─────────────────────────────
  /** 换关 / 重试 ⇒ 烫环 / 冲击环池 / 批量脉冲 / 邻珠涟漪 / 飘字 / 续连微脉冲 / 飞钟 / 胶囊弹跳全清。 */
  resetForLevel(): void {
    // `[WXG-T-1349]` 换关 / 重试 ⇒ 单色齐备烫环归零（⛔ 跨关串档）。
    this._colorCompleteRingElapsedMs = -1;
    this._colorCompleteRingRow = -1;
    this._colorCompleteRingCol = -1;
    this._colorCompleteRingColorIdx = 0;
    // `[WXG-T-1285 · spec §3.4]` 换关 / 重试 ⇒ 冲击环池 / 批量脉冲 / 邻珠涟漪全部清零。
    for (let i = 0; i < this._impacts.length; i++) this._impacts[i]!.active = false;
    this._batchPulseElapsedMs = -1;
    this._batchPulseTier = 0;
    this._rippleElapsedMs = -1;
    this._rippleCenterRow = -1;
    this._rippleCenterCol = -1;
    this._rippleTier = 0;
    // [WXG-T-1286 · spec §3.4] 换关 / 重试 ⇒ 工艺飘字池与续连微脉冲全部清零（旧格坐标失效）。
    for (let i = 0; i < this._comboToasts.length; i++) this._comboToasts[i]!.active = false;
    this._comboPulseElapsedMs = -1;
    this._comboPulseTier = 0;
    this._comboPulseRow = -1;
    this._comboPulseCol = -1;
    // `[WXG-T-1291 · spec §3.4]` 飞钟池与胶囊弹跳随换关 / 重试清零。
    for (let i = 0; i < this._timeFlies.length; i++) this._timeFlies[i]!.active = false;
    this._timerBounceElapsedMs = -1;
    this._timerFlashElapsedMs = -1; this._timerLabelKind = 0; this._timerLabelSec = 0;
    this._timerLabelElapsedMs = -1; this._timerLabelWindowMs = -1;
  }
}
