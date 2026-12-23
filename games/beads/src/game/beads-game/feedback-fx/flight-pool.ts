/**
 * 飞行与批量落座池（`WXG-T-1385` · Wave C6 自 `feedback-fx.ts` 剥离，pure-refactor 零行为变化）。
 *
 * 承载：飞行定长槽池（`FlightSlot` × `FLIGHT_POOL_MAX`）、组落座队列（`GroupLandFx`）、
 * 托盘进珠队列（`TrayLandFx`）与落子批音阶状态机（批号 / 基准 / 双旗 / 飞行领用游标）。
 * 边界（R-1-child-to-host 零反引）：⛔ 不 import `../feedback-fx.js`；触底拍游标
 * （`_beatCursor*` / `_flightBeatAtMs`）、冲击登记与 `_pulseClock` 时基留在宿主，
 * 经 `FlightPoolHost` 最小回调面反向触达。
 * 热路径零分配：槽池构造期一次预分配，逐帧只写值；满池回收与即时落座退化逻辑逐行等价。
 */
import { advancePlaceScaleBase, NORMAL_AUDIO_CADENCE, samplePentatonicRate } from '../../../config/tuning/audio.js';
import { FILL_POP_MS } from '../../../config/tuning/motion-feedback.js';
import { FLIGHT_BOARD_TO_BOARD_MS, FLIGHT_BOARD_TO_TRAY_MS, FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS, FLIGHT_BOARD_TO_TRAY_STAGGER_MS, FLIGHT_KIND_BOARD_TO_BOARD, FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_KIND_TRAY_TO_BOARD, FLIGHT_POOL_MAX, FLIGHT_TRAY_TO_BOARD_LARGE_N, FLIGHT_TRAY_TO_BOARD_MS, FLIGHT_TRAY_TO_BOARD_SPREAD_MS } from '../../../config/tuning/motion-flight.js';
import { GROUP_LAND_MAX, GROUP_LAND_MIN_GAP_MS, GROUP_LAND_SPREAD_MS, GROUP_LAND_TOTAL_MS } from '../../../config/tuning/motion-solver.js';


// ───────────────────────────────── 类型（自宿主原样迁出） ─────────────────────────────────

export type GroupLandFx = {
  rows: number[]; cols: number[]; steps: number[]; count: number;
  elapsedMs: number; totalMs: number;
  /** [WXG-T-1147] 已发触底拍计数（扫拍游标，与 `steps` 同序）。 */
  beats: number;
  /** [WXG-T-1149] 对应目标是否已由飞行池接管（旧通道不再发声/遮住目标）。 */
  flightOwned: boolean[];
};
export type TrayLandFx = { slots: number[]; steps: number[]; elapsedMs: number; totalMs: number };
export type FlightSlot = {
  active: boolean; kind: number;
  fromRow: number; fromCol: number; toRow: number; toCol: number;
  slot: number; colorIdx: number; order: number; lastInBatch: boolean;
  delayMs: number; durationMs: number; elapsedMs: number;
  /** `[WXG-T-1154 · P1-5]` fillPop 已推进毫秒；**未触底期恒 `-1`**（旧 `0` 混判 ⇒ 触底门滞后 1 帧）。 */
  popMs: number;
  beatFired: boolean;
  /** `[WXG-T-1166 · TODO-AV-03]` 所属落子批与本批定档基准音阶索引（登记时写入，触底拍按批
   *  隔离游标；取回飞行 = `-1`）。 */
  batchId: number;
  batchBase: number;
  /** `[WXG-T-1285 · spec §3.4]` 本批总颗数：触底帧按它分档冲击（0/1/2）、脉冲（≥4）与涟漪（≥9）。 */
  batchSize: number;
};

/**
 * `FlightPool` 宿主接口（⛔ 反向 import `feedback-fx.js`，全部经回调触达）：
 * 只读时基/相位 + 触底拍/冲击/触槽/引爆回调，语义与剥离前宿主私有方法逐行一致。
 */
export interface FlightPoolHost {
  /** 当前是否 PLAYING（旧托盘/组落座通道在非 PLAYING 相位作废；飞行池本身不据此清空）。 */
  readonly playing: boolean;
  /** [WXG-T-1149] D1：飞行退化为原地出现（仍保留 1ms 触底门，供声/光同帧）。 */
  readonly reduceMotion?: boolean;
  /** 宿主单调毫秒表现时钟（建批窗距判定；同剥离前 `this._pulseClock` 口径）。 */
  readonly pulseClock: number;
  /** 落子触底拍（[WXG-T-1166] 批游标语义见宿主 `_fireFlightBeatAt`）。 */
  fireFlightBeatAt(batchId: number, batchBase: number, order: number, lastInBatch: boolean, batchSize: number): void;
  /** 触底帧冲击环 + 按批规模分档整盘脉冲/邻珠涟漪（[WXG-T-1285 · spec §3.4]）。 */
  registerFlightImpact(row: number, col: number, colorIdx: number, lastInBatch: boolean, batchSize: number): void;
  /** 取回触槽拍（[WXG-T-1290 · spec §3.3]，与落子音阶通道硬隔离）。 */
  fireTrayLandBeat(order: number, lastInBatch: boolean, batchSize: number): void;
  /** 旧 groupLand 队列扫拍（[WXG-T-1147]；抽稀门在宿主，`count` = 批颗数）。 */
  fireGroupLandBeat(order: number, lastInBatch: boolean, count: number): void;
  /** 末珠真实触底帧同拍引爆（[WXG-T-1286 · spec §3.3] 动作拍连击）。 */
  placeBatchLanded(batchId: number, row: number, col: number): void;
}

/** 飞行槽 + 组落座/托盘进珠队列 + 落子批音阶状态机（`WXG-T-1385`）。 */
export class FlightPool {
  /** [WXG-T-1149] 三路径共用定长池；每颗独立计时，多批并发不互截。 */
  private readonly _flights: FlightSlot[] = Array.from({ length: FLIGHT_POOL_MAX }, () => ({
    active: false, kind: 0, fromRow: -1, fromCol: -1, toRow: -1, toCol: -1, slot: -1,
    colorIdx: 0, order: 0, lastInBatch: true, delayMs: 0, durationMs: 0, elapsedMs: 0,
    popMs: 0, beatFired: false, batchId: -1, batchBase: 0, batchSize: 1,
  }));
  /** [T-244] 组批量落座队列（定长 `GROUP_LAND_MAX`，首次登记惰性建）。 */
  private _groupLandFx: GroupLandFx | null = null;
  /** [T-244 九批] 托盘进珠多槽队列（push 不覆盖；总窗恒 `GROUP_LAND_TOTAL_MS`）。 */
  private _trayLandFx: TrayLandFx | null = null;
  /**
   * [WXG-T-1147 · TODO-FLOW-02] 落子音阶基（浮点表索引）：连续窗内每批 +半档递增
   *（封顶留顶部 3 档给批内爬升，[WXG-T-1166]）；断窗阶梯静默回落（不播 combo_break）。
   */
  private _placeScaleBase = 0;
  /** 上一批建批时刻（宿主 `_pulseClock` ms）；`-Infinity` = 无历史批。 */
  private _placeBatchAtMs = Number.NEGATIVE_INFINITY;
  /** 当前落子批号（`_advancePlaceBatchScale` 递增）；`0` = 无批。 */
  private _activeBatchId = 0;
  /** 本批 `pushGroupLand` 尚未领用（`beginPlaceBatch` 置真，领用/新批复位）。 */
  private _batchOpenForGroup = false;
  /** 本批首个 `order === 0` 落子飞行尚未领用（同上；领用后并发新批自动另起）。 */
  private _batchOpenForFlight = false;
  /** 最近一次领用本批的飞行游标（`order > 0` 的后续颗与池满即时落拍共用，免二次查批）。 */
  private _curFlightBatchId = -1;
  private _curFlightBatchBase = 0;

  constructor(private readonly _host: FlightPoolHost) {}

  // ───────────────────────── 只读面（宿主薄转发 + 白盒探针同源） ─────────────────────────

  /** 飞行定长池（宿主 `_flights` 白盒兼容探针直引，零拷贝）。 */
  get slots(): readonly FlightSlot[] { return this._flights; }
  get groupLand(): GroupLandFx | null { return this._groupLandFx; }
  get trayLand(): TrayLandFx | null { return this._trayLandFx; }
  /** 组落座队列是否在臂（批量抑制门；飞行腿只数落子飞行，判例同宿主 getter）。 */
  get groupLanding(): boolean { return this._groupLandFx !== null || this.hasPlacementFlights(); }
  get activeBatchId(): number { return this._activeBatchId; }
  get placeScaleBase(): number { return this._placeScaleBase; }
  get placeBatchAtMs(): number { return this._placeBatchAtMs; }
  get batchOpenForGroup(): boolean { return this._batchOpenForGroup; }
  get batchOpenForFlight(): boolean { return this._batchOpenForFlight; }

  /**
   * [WXG-T-1147] 第 i 拍 playbackRate = 音阶基浮点索引在倍频表上的线性插值（半档顺延
   * 落在相邻两音之间），钳到表尾不越界。[WXG-T-1167] 收敛复用 `samplePentatonicRate`
   *（同一采样式单一真源，K-174 同族防两处插值漂移）。
   */
  samplePentatonicRateAt(i: number): number {
    return samplePentatonicRate(this._placeScaleBase + i);
  }

  // ───────────────────── 登记与批状态机（原 #region flight-and-batches） ─────────────────────

  /** 托盘进珠登记（取回落槽）：push 不覆盖，错峰序 = 落珠序。 */
  pushTrayLand(slot: number): void {
    const tlf = (this._trayLandFx ??= { slots: [], steps: [], elapsedMs: 0, totalMs: GROUP_LAND_TOTAL_MS });
    tlf.slots.push(slot);
    tlf.steps.push(tlf.slots.length - 1);
  }

  /**
   * `[WXG-T-1166 · TODO-AV-03]` **落子批前调用**（生产三处：`_placeSelected` / `_execTrayPlan` /
   * `tryDirectFill` 确认落子处）：解耦 `_groupLandFx` 的 200ms 生命周期，修复快速连批
   * （`< 200ms`、旧队列仍存活）漏计顺延的缺口。同批内随后的 `pushGroupLand` 与
   * `pushTrayToBoard`/`pushBoardToBoard` 领用本批基准，**绝不双计顺延**。
   * @returns 本批定档后的 `_placeScaleBase`。
   */
  beginPlaceBatch(): number {
    this._advancePlaceBatchScale();
    this._batchOpenForGroup = true;
    this._batchOpenForFlight = true;
    return this._placeScaleBase;
  }

  /**
   * [T-244] 组落座登记（纯表现）。惰性建队列；总时长恒 `GROUP_LAND_TOTAL_MS`（错峰预算 + 单珠窗，
   * 与颗数无关），错峰偏移按落珠序号等差分配（view 侧 `groupLandOffsetMs` 同式）。
   * `[WXG-T-1166]` 音阶批：`beginPlaceBatch` 已开批 ⇒ 建队列只领用不双计；直调兼容路径
   * （既有单测不经批前调用）⇒ 建队列即自动开批，飞行 `order === 0` 随后领用同批。
   */
  pushGroupLand(row: number, col: number, step: number): void {
    if (!this._groupLandFx) {
      this._groupLandFx = {
        // 容量用 `GROUP_LAND_MAX`（盘面格数上界）⛔ 不用 `SOLVER_MAX_CELLS`（解环器单次上限 = 3）。
        rows: new Array<number>(GROUP_LAND_MAX).fill(-1),
        cols: new Array<number>(GROUP_LAND_MAX).fill(-1),
        steps: new Array<number>(GROUP_LAND_MAX).fill(-1),
        count: 0,
        elapsedMs: 0,
        totalMs: 0,
        beats: 0,
        flightOwned: new Array<boolean>(GROUP_LAND_MAX).fill(false),
      };
      if (this._batchOpenForGroup) this._batchOpenForGroup = false; // 领用 beginPlaceBatch 已定档的批
      else {
        this._advancePlaceBatchScale(); // 兼容直调：建队列即开批（⛔ 不依赖生产批前调用）
        this._batchOpenForGroup = true;
        this._batchOpenForFlight = false;
      }
    }
    const fx = this._groupLandFx;
    if (fx.count >= fx.rows.length) return; // 定长越界静默丢
    fx.rows[fx.count] = row;
    fx.cols[fx.count] = col;
    fx.steps[fx.count] = step;
    fx.count++;
    fx.totalMs = GROUP_LAND_TOTAL_MS;
  }

  /** [WXG-T-1149] 盘→托：数据已离盘入槽，本方法只登记表现飞行。 */
  pushBoardToTray(fromRow: number, fromCol: number, slot: number, colorIdx: number, order = 0, count = 1): boolean {
    const n = Math.max(1, count);
    const spread = Math.min(FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS, Math.max(0, n - 1) * FLIGHT_BOARD_TO_TRAY_STAGGER_MS);
    const delay = n <= 1 ? 0 : (spread * Math.max(0, order)) / (n - 1);
    return this._pushFlight(FLIGHT_KIND_BOARD_TO_TRAY, fromRow, fromCol, -1, -1, slot, colorIdx, order, n, delay, FLIGHT_BOARD_TO_TRAY_MS);
  }

  /** [WXG-T-1149] 托→盘：N>6 时整串错峰 80ms（落在 70–90ms 冻结区间）。
   *  `[WXG-T-1154 · P0-3]` `N=2..6` 同样错峰（每颗 40ms 步进、上限 `SPREAD_MS`）⇒
   *  盘内直填与托→盘真正**逐颗错峰触底**，五声音阶瀑布不再齐落成一记。 */
  pushTrayToBoard(slot: number, toRow: number, toCol: number, colorIdx: number, order = 0, count = 1): boolean {
    const n = Math.max(1, count);
    const spread = n > FLIGHT_TRAY_TO_BOARD_LARGE_N
      ? FLIGHT_TRAY_TO_BOARD_SPREAD_MS
      : Math.min(FLIGHT_TRAY_TO_BOARD_SPREAD_MS, (n - 1) * 40); // spec §3.3 明文步进（40ms/颗）
    const delay = n <= 1 ? 0 : (spread * Math.max(0, order)) / (n - 1);
    return this._pushFlight(FLIGHT_KIND_TRAY_TO_BOARD, -1, -1, toRow, toCol, slot, colorIdx, order, n, delay, FLIGHT_TRAY_TO_BOARD_MS);
  }

  /** [WXG-T-1149] 盘→盘：来源/目标严格按调用方给出的配对序逐颗登记。
   *  `[WXG-T-1154 · P0-3]` `n >= 2` 启用同式错峰（总时长仍钉在 `140–240ms` 预算内）。 */
  pushBoardToBoard(fromRow: number, fromCol: number, toRow: number, toCol: number, colorIdx: number, order = 0, count = 1): boolean {
    const n = Math.max(1, count);
    const spread = n >= 2 ? Math.min(FLIGHT_TRAY_TO_BOARD_SPREAD_MS, (n - 1) * 40) : 0; // spec §3.3 明文步进
    const delay = n <= 1 ? 0 : (spread * Math.max(0, order)) / (n - 1);
    return this._pushFlight(FLIGHT_KIND_BOARD_TO_BOARD, fromRow, fromCol, toRow, toCol, -1, colorIdx, order, n, delay, FLIGHT_BOARD_TO_BOARD_MS);
  }

  private _pushFlight(
    kind: number, fromRow: number, fromCol: number, toRow: number, toCol: number,
    slot: number, colorIdx: number, order: number, count: number, delayMs: number, durationMs: number,
  ): boolean {
    // `[WXG-T-1166 · TODO-AV-03]` 落子批首颗（`order === 0`）⇒ 批领用/自动开批先于池判定
    //（池满即时落拍同批同基准，⛔ 游标串批）。取回（`BOARD_TO_TRAY`）零音阶语义。
    if (kind !== FLIGHT_KIND_BOARD_TO_TRAY && Math.max(0, order) === 0) this._claimFlightBatch();
    let target: FlightSlot | null = null;
    for (let i = 0; i < this._flights.length; i++) {
      const candidate = this._flights[i]!;
      if (!candidate.active) {
        target = candidate;
        break;
      }
    }
    const n = Math.max(1, count);
    if (!target) {
      // `[BUGFIX 2026-12-05 · 用户报「移动豆子超过20颗时部分豆子直接出现在空槽」]`
      // 池满先回收**已触底走 fillPop 回弹**的槽（取回弹最久者 = 剩余最少）：该珠已画在
      // 目标位、触底拍已奏 ⇒ 回收只截断回弹尾巴，⛔ 无视觉瞬移 ⇒ 新珠照常入池飞行。
      let bestPopMs = -1;
      for (let i = 0; i < this._flights.length; i++) {
        const candidate = this._flights[i]!;
        if (candidate.active && candidate.popMs > bestPopMs) {
          bestPopMs = candidate.popMs;
          target = candidate;
        }
      }
    }
    if (!target) {
      // 池满且全部在途（单帧 >32 颗极端并发）⇒ 旧口径：原地落座即真实触底帧；
      // 同时作废调用方先登记的旧动画项，避免目标继续被遮。
      this._cancelLegacyForImmediateLanding(kind, toRow, toCol, slot);
      // `[WXG-T-1154 · P0-3]` 取回（`BOARD_TO_TRAY`）⛔ 不落子音/音阶游标。
      if (kind !== FLIGHT_KIND_BOARD_TO_TRAY) {
        const lastInBatch = Math.max(0, order) >= n - 1;
        this._host.fireFlightBeatAt(this._curFlightBatchId, this._curFlightBatchBase, Math.max(0, order), lastInBatch, n);
        // `[WXG-T-1285 · spec §3.4]` 即时落座退化路径 = 真实触底帧 ⇒ 冲击环 / 批量脉冲 /
        // 邻珠涟漪与正常触底同口径登记（⛔ 不因池满丢手感）。
        this._host.registerFlightImpact(toRow, toCol, colorIdx, lastInBatch, n);
      } else {
        // `[WXG-T-1290 · spec §3.3]` 池满即时落座 = 取回真实触底帧 ⇒ 触槽拍（同口径，不因池满丢手感）。
        this._host.fireTrayLandBeat(Math.max(0, order), Math.max(0, order) >= n - 1, n);
      }
      return false;
    }
    target.active = true;
    target.kind = kind;
    target.fromRow = fromRow; target.fromCol = fromCol;
    target.toRow = toRow; target.toCol = toCol;
    target.slot = slot; target.colorIdx = colorIdx; target.order = Math.max(0, order);
    target.lastInBatch = target.order >= n - 1;
    // `[WXG-T-1154 · P1-4]` `reduceMotion` ⇒ 零错峰延后（`delayMs = 0`）+ 1ms 触底门。
    target.delayMs = this._host.reduceMotion ? 0 : Math.max(0, delayMs);
    target.durationMs = this._host.reduceMotion ? 1 : Math.max(1, durationMs);
    target.elapsedMs = 0;
    // `[WXG-T-1154 · P1-5]` 未触底哨兵 `-1`（旧 `0` 使 `localMs === durationMs` 当帧
    // 仍被 `hasFlyingFlights` 判在途 ⇒ 触底门滞后 1 帧）。
    target.popMs = -1;
    target.beatFired = false;
    // [WXG-T-1166] 批归属快照：order>0 后续颗沿用最近 order===0 领用的批（同调用栈串行推送）。
    target.batchId = kind === FLIGHT_KIND_BOARD_TO_TRAY ? -1 : this._curFlightBatchId;
    target.batchBase = kind === FLIGHT_KIND_BOARD_TO_TRAY ? 0 : this._curFlightBatchBase;
    // `[WXG-T-1285 · spec §3.4]` 本批总颗数入槽：触底帧据此分档冲击/脉冲/涟漪。
    target.batchSize = n;
    this._markGroupLandFlightOwned(kind, toRow, toCol);
    return true;
  }

  /**
   * `[WXG-T-1166 · TODO-AV-03]` 落子批首颗领用：
   * ① `beginPlaceBatch` 已开批（flight 旗真）⇒ 直接沿用并清旗；
   * ② 兼容路径 groupLand 已开批（group 旗真、flight 旗假）⇒ 领用同批（⛔ 双计顺延）；
   * ③ 两旗皆假 = 当前批已被上一批 `order === 0` 领用（`< 200ms` 并发连批）⇒
   *    自动 `_advancePlaceBatchScale()` 开新批（修复旧漏计）。
   */
  private _claimFlightBatch(): void {
    if (this._batchOpenForFlight) this._batchOpenForFlight = false;
    else if (this._batchOpenForGroup) this._batchOpenForGroup = false;
    else this._advancePlaceBatchScale();
    this._curFlightBatchId = this._activeBatchId;
    this._curFlightBatchBase = this._placeScaleBase;
  }

  /** 批基准推进单一真源：`advancePlaceScaleBase`（窗内 +半档封顶 4 / 超窗阶梯回落）+ 批号递增。 */
  private _advancePlaceBatchScale(): void {
    this._placeScaleBase = advancePlaceScaleBase(
      this._placeScaleBase,
      this._host.pulseClock - this._placeBatchAtMs,
      NORMAL_AUDIO_CADENCE,
    );
    this._placeBatchAtMs = this._host.pulseClock;
    this._activeBatchId += 1;
  }

  /** [WXG-T-1149] 托盘插入/压缩后重映射在途盘→托目标，避免绝对槽号错绑。
   *  `[WXG-T-1154 · P0-5]` `delta === -1`（取走槽 `fromSlot`）：命中该槽的在途取回飞行
   *  **立即取消**（珠已被玩家拿走 ⇒ ⛔ 不得 `-1` 移位成负槽/误藏邻槽）；更大槽号前移一位。 */
  shiftTrayFlightTargets(fromSlot: number, delta: 1 | -1): void {
    if (fromSlot < 0) return;
    for (let i = 0; i < this._flights.length; i++) {
      const f = this._flights[i]!;
      if (!f.active || f.kind !== FLIGHT_KIND_BOARD_TO_TRAY) continue;
      if (delta === -1) {
        if (f.slot === fromSlot) {
          f.active = false; // 消费槽取消：珠已离槽，飞行作废
        } else if (f.slot > fromSlot) {
          f.slot -= 1;
        }
      } else if (f.slot >= fromSlot) {
        f.slot += 1;
      }
    }
    const tlf = this._trayLandFx;
    if (!tlf) return;
    for (let i = 0; i < tlf.slots.length; i++) {
      if (delta === -1) {
        if (tlf.slots[i] === fromSlot) tlf.slots[i] = -1;
        else if (tlf.slots[i]! > fromSlot) tlf.slots[i]! -= 1;
      } else if (tlf.slots[i]! >= fromSlot) {
        tlf.slots[i]! += 1;
      }
    }
  }

  private _markGroupLandFlightOwned(kind: number, row: number, col: number): void {
    if (kind === FLIGHT_KIND_BOARD_TO_TRAY) return;
    const fx = this._groupLandFx;
    if (!fx) return;
    for (let i = 0; i < fx.count; i++) {
      if (fx.rows[i] === row && fx.cols[i] === col) fx.flightOwned[i] = true;
    }
  }

  private _cancelLegacyForImmediateLanding(kind: number, row: number, col: number, slot: number): void {
    if (kind === FLIGHT_KIND_BOARD_TO_TRAY) {
      const tlf = this._trayLandFx;
      if (!tlf) return;
      for (let i = 0; i < tlf.slots.length; i++) {
        if (tlf.slots[i] === slot) tlf.slots[i] = -1;
      }
      return;
    }
    const fx = this._groupLandFx;
    if (!fx) return;
    for (let i = 0; i < fx.count; i++) {
      if (fx.rows[i] === row && fx.cols[i] === col) {
        fx.rows[i] = -1;
        fx.cols[i] = -1;
        fx.flightOwned[i] = true;
      }
    }
  }

  // ───────────────────── 推进（原 stepLandings / _stepFlights 判例） ─────────────────────

  /**
   * 托盘进珠 + 组落座推进（`_update` 中解环器之后）。**表现层判例**：不被 PAUSED 冻结，
   * 但非 PLAYING 相位作废（`_host.playing`）。
   */
  stepLandings(dt: number): void {
    const glfx = this._groupLandFx;
    if (glfx) {
      if (!this._host.playing) {
        this._groupLandFx = null;
      } else {
        glfx.elapsedMs += Math.max(0, dt) * 1000;
        // [WXG-T-1147 · TODO-FLOW-02] 触底拍：跨过每颗真实触底时刻那一帧回调发声。
        // 抽稀门（70ms 地板 ∨ 已发拍数上限，末拍强制放行）在宿主 fireGroupLandBeat。
        const maxOrder = glfx.count - 1;
        while (glfx.beats < glfx.count && glfx.elapsedMs >= this._groupLandBeatMs(glfx.beats, maxOrder)) {
          const i = glfx.beats++;
          // [WXG-T-1149] 只抑制**该目标**已由飞行池接管的旧拍；并发飞行不得吞掉其他旧队列目标。
          if (!glfx.flightOwned[i]) {
            this._host.fireGroupLandBeat(i, i === maxOrder, glfx.count);
          }
        }
        if (glfx.elapsedMs >= glfx.totalMs) {
          this._groupLandFx = null;
          // [WXG-T-1166] 消费完毕 ⇒ 复位批旗（纯 groupLand 连批兼容路径据此才能逐批顺延）。
          this._batchOpenForGroup = false;
        }
      }
    }
    const tlf = this._trayLandFx;
    if (tlf) {
      if (!this._host.playing) {
        this._trayLandFx = null;
      } else {
        tlf.elapsedMs += Math.max(0, dt) * 1000;
        if (tlf.elapsedMs >= tlf.totalMs) this._trayLandFx = null;
      }
    }
  }

  /** 旧 groupLand/trayLand 队列在离场时作废，避免其冻结的 elapsed 在飞行结束后重新遮住目标。 */
  clearOnNonPlaying(): void {
    this._groupLandFx = null;
    this._trayLandFx = null;
    this._batchOpenForGroup = false; // [WXG-T-1166] 队列作废 ⇒ 批旗同步复位
  }

  /**
   * 换关 / 重试 ⇒ 清飞行池、组落座 / 取回队列与批状态机
   *（⛔ 上一关的错峰、音阶基准与批号不得渗进新关首拍；触底拍游标清障在宿主 `resetForLevel`）。
   */
  resetForLevel(): void {
    this._groupLandFx = null;
    for (let i = 0; i < this._flights.length; i++) this._flights[i]!.active = false;
    this._trayLandFx = null;
    this._placeScaleBase = 0;
    this._placeBatchAtMs = Number.NEGATIVE_INFINITY;
    this._activeBatchId = 0;
    this._batchOpenForGroup = false;
    this._batchOpenForFlight = false;
    this._curFlightBatchId = -1;
    this._curFlightBatchBase = 0;
  }

  // ─────────────────── 在途判定与飞行步进（原私有推进内务） ───────────────────

  /** [WXG-T-1147] 组落座队列是否有未被飞行接管的旧目标（让位门第三通道）。 */
  hasLegacyGroupBusy(): boolean {
    const fx = this._groupLandFx;
    if (!fx) return false;
    for (let i = 0; i < fx.count; i++) {
      if (!fx.flightOwned[i]) return true;
    }
    return false;
  }

  hasFlyingFlights(): boolean {
    for (let i = 0; i < this._flights.length; i++) {
      const f = this._flights[i]!;
      // `[WXG-T-1154 · P1-5]` 触底当帧 `popMs = 0`（非旧 `-1`/`0` 混判）⇒ 不再滞后 1 帧。
      if (f.active && f.popMs < 0) return true;
    }
    return false;
  }

  /**
   * `[WXG-T-1154 · P0-3]` 是否有**落子**飞行在途（`TRAY_TO_BOARD` / `BOARD_TO_BOARD` 且未触底）：
   * `groupLanding` 与 `_stepColorWave` 让位门读它 ⇒ 取回飞行不误阻塞引爆、不误吞音。
   */
  hasPlacementFlights(): boolean {
    for (let i = 0; i < this._flights.length; i++) {
      const f = this._flights[i]!;
      if (f.active && f.popMs < 0 && f.kind !== FLIGHT_KIND_BOARD_TO_TRAY) return true;
    }
    return false;
  }

  /** 飞行推进（`stepPresentation` 每帧一次；PLAYING / LEVEL_CLEAR / PAUSED 同速）。 */
  stepFlights(dt: number): void {
    const stepMs = Math.max(0, dt) * 1000;
    if (stepMs <= 0) return;
    for (let i = 0; i < this._flights.length; i++) {
      const f = this._flights[i]!;
      if (!f.active) continue;
      if (f.popMs >= 0) {
        f.popMs += stepMs;
        if (f.popMs >= FILL_POP_MS) f.active = false;
        continue;
      }
      f.elapsedMs += stepMs;
      const localMs = f.elapsedMs - f.delayMs;
      if (localMs < f.durationMs) continue;
      if (!f.beatFired) {
        f.beatFired = true;
        // `[WXG-T-1154 · P0-3]` 仅落子路径发触底拍；取回（`BOARD_TO_TRAY`）⛔ 零 `placeBeat`。
        if (f.kind !== FLIGHT_KIND_BOARD_TO_TRAY) {
          this._fireFlightBeat(f);
          // `[WXG-T-1285 · spec §3.4]` 触底帧登记冲击环 + 按批规模分档驱动整盘脉冲/邻珠涟漪。
          this._host.registerFlightImpact(f.toRow, f.toCol, f.colorIdx, f.lastInBatch, f.batchSize);
          // [WXG-T-1286 · spec §3.3] 末珠真实触底帧**同帧**引爆待点火动作拍连击
          //（`fireFlightBeatAt` / `registerFlightImpact` 之后同拍；K-052 触底时刻属玩法时序）。
          if (f.lastInBatch) this._host.placeBatchLanded(f.batchId, f.toRow, f.toCol);
        } else {
          // `[WXG-T-1290 · spec §3.3]` 取回（`BOARD_TO_TRAY`）触底帧 ⇒ 触槽拍（与落子音阶硬隔离）。
          this._host.fireTrayLandBeat(f.order, f.lastInBatch, f.batchSize);
        }
      }
      f.popMs = Math.max(0, localMs - f.durationMs);
      if (f.popMs >= FILL_POP_MS) f.active = false;
    }
  }

  private _fireFlightBeat(f: FlightSlot): void {
    this._host.fireFlightBeatAt(f.batchId, f.batchBase, f.order, f.lastInBatch, f.batchSize);
  }

  /**
   * [WXG-T-1147] 第 `order` 颗的**触底时刻**（ms，自建批起算）= 错峰偏移 + 单珠落位窗。
   * 与 view 侧 `scene-vfx.ts::groupLandOffsetMs + groupLandPerBeadMs` **跨层同式**（注释互指，
   * game 不依赖 view）：下落包络 (1−p)² 在 p=1 到位，即 offset + perBead 那一帧。
   */
  private _groupLandBeatMs(order: number, maxOrder: number): number {
    const spread = maxOrder <= 0 ? 0 : Math.min(GROUP_LAND_SPREAD_MS, maxOrder * GROUP_LAND_MIN_GAP_MS);
    const offset = maxOrder <= 0 ? 0 : (spread * order) / maxOrder;
    return offset + Math.max(1, GROUP_LAND_TOTAL_MS - spread);
  }
}
