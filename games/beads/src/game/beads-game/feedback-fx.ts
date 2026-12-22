/**
 * 反馈特效时钟（表现层计时：GAP-04/03/10 · G1 落座 / G3 扫光 / G4 波浪 / G6 彩带 / G7 轻压 ·
 * T-244 托盘进珠 / 组落座 / 单色提示 · S7 连击 · BD-16 轻提示）。
 *
 * 自 `beads-game.ts` 拆出（BeadsGame 重构 · 协作类 ④）。判例统一：**表现层不被 PAUSED 冻结**
 * （与面板动画同判例）；单标量 / 定长槽 / 到点自清 ⇒ 零残留；起播带重启门，门的时基 =
 * `_pulseClock`（本类自己推进的单调毫秒）。
 *
 * 边界（⛔ 不在本类）：
 *   · `_solverFx`（G2′ 解环器）：推进会**写棋盘**，属玩法提交时序 ⇒ 留在 BeadsGame；
 *   · 「判定什么时候该亮」（`_maybeColorCue` 的棋盘判据）与清盘面板的开关流程 ⇒ 留在 BeadsGame；
 *   · 音效：起播是否成功由返回值告知，音效由调用方播（本类不碰 audio）。
 *
 * 热路径零分配：所有计时槽在构造期或首次登记时分配，逐帧只写值（无进珠时
 * `trayLand*` 写**共享空数组**而非逐帧 `[]` ⇒ 每帧省两次分配，WXG-T-420 T8）。
 *
 * 写面（WXG-T-420 T8）：`writeSnapshot` 只收**特效片**（`SnapshotFx`）⇒ 本类编译期就
 * 看不见其余 99 个字段（原先它拿到整份 `BeadsSnapshot`，越权写面板/对局字段不会报错）。
 */
import type { ColorCueMode } from '../state.js';
import type { SnapshotFx } from '../snapshot-shards.js';
import { comboVfxProgress, type ComboVfxKind, type ComboVfxSpec } from '../../systems/combo-vfx.js';
import type { PowerupWindowRect } from '../../systems/powerups.js';
import {
  advancePlaceScaleBase,
  AUDIO_PLACE_PENTATONIC_RATES,
  AUDIO_TRAY_LAND_DUAL_MIN_COUNT,
  AUDIO_TRAY_LAND_MIN_INTERVAL,
  COMBO_PULSE_MS,
  COMBO_TOAST_LV1_MS,
  COMBO_TOAST_LV2_MS,
  COMBO_TOAST_LV3_MS,
  COMBO_TOAST_LV4_MS,
  COMBO_TOAST_POOL_MAX,
  NORMAL_AUDIO_CADENCE,
  POWERUP_FX_BRUSH_MS,
  POWERUP_FX_IRON_MS,
  POWERUP_FX_SIEVE_MS,
  placeCadenceForBatch,
  samplePentatonicRate,
  COLOR_WAVE_MS,
  COLOR_WAVE_SWEEP_MS,
  CONFETTI_MS,
  DENIED_MAX_CELLS,
  DENIED_PRESS_MS,
  DENIED_PRESS_RESTART_GATE_MS,
  FILL_POP_MS,
  FILL_POP_RESTART_GATE_MS,
  FLIGHT_BOARD_TO_BOARD_MS,
  FLIGHT_BOARD_TO_TRAY_MS,
  FLIGHT_BOARD_TO_TRAY_SPREAD_MAX_MS,
  FLIGHT_BOARD_TO_TRAY_STAGGER_MS,
  FLIGHT_KIND_BOARD_TO_BOARD,
  FLIGHT_KIND_BOARD_TO_TRAY,
  FLIGHT_KIND_TRAY_TO_BOARD,
  FLIGHT_POOL_MAX,
  FLIGHT_TRAY_TO_BOARD_LARGE_N,
  FLIGHT_TRAY_TO_BOARD_MS,
  FLIGHT_TRAY_TO_BOARD_SPREAD_MS,
  FOCUS_DIM_MS,
  GROUP_LAND_MAX,
  GROUP_LAND_MIN_GAP_MS,
  GROUP_LAND_SPREAD_MS,
  GROUP_LAND_TOTAL_MS,
  BATCH_PULSE_BIG_MS,
  BATCH_PULSE_MED_MS,
  IMPACT_POOL_MAX,
  IMPACT_RING_MS,
  IMPACT_TIER_BIG_MIN,
  IMPACT_TIER_MED_MIN,
  NEIGHBOR_RIPPLE_DELAY_MS,
  NEIGHBOR_RIPPLE_MS,
  DIRECT_FILL_FLASH_MS,
  DESELECT_DROP_MS,
  LEVEL_ENTER_CURTAIN_HOLD_MS,
  LEVEL_ENTER_CURTAIN_MS,
  LEVEL_ENTER_CURTAIN_STEP_CAP_MS,
  SELECT_LIFT_MS,
  SWEEP_MS,
  TRAY_EXPAND_MS,
  COLOR_COMPLETE_RING_MS,
  ENDGAME_AUDIO_UNPLACED_MAX,
  IRON_DING_MS,
  IRON_FINALE_MS,
  IRON_REDUCE_MOTION_MS,
  IRON_SKIP_UNLOCK_MS,
  IRON_STAGE2_END_MS,
  IRON_STAGE2_START_MS,
  LOCATE_ACTIVE_CUTOUT_END_MS,
  LOCATE_ACTIVE_CUTOUT_START_MS,
  LOCATE_ACTIVE_HOLD_START_MS,
  LOCATE_ACTIVE_TOTAL_MS,
  LOCATE_HOLD_MS,
  LOCATE_PULSE_MS,
  OPENING_TAG_MS,
  TAP_HINT_MS,
  TIME_FLY_MS,
  TIME_FLY_POOL_MAX,
  TIMER_BOUNCE_MS,
  TRAY_FULL_ALERT_MS,
  type PowerupType,
  WRONG_FX_MS,
  WRONG_FX_RESTART_GATE_MS,
} from '../../config/tuning.js';

// #region host-types-constants 宿主接口与类型常量
export interface FeedbackFxHost {
  /** 当前是否 PLAYING（旧托盘/组落座通道在非 PLAYING 相位作废；新飞行池不据此清空）。 */
  readonly playing: boolean;
  /** [WXG-T-1149] D1：飞行退化为原地出现（仍保留 1ms 触底门，供声/光同帧）。 */
  readonly reduceMotion?: boolean;
  /**
   * [WXG-T-1147 · TODO-FLOW-02] 批量落子「触底拍」：第 i 颗珠跨过**真实触底时刻**
   * （= 错峰偏移 + 单珠落位窗，与 view 侧 `scene-vfx` 同式）那一帧回调。
   * `rate` = 五声音阶 playbackRate（调用方据此请求 `sfx_place` 变调）；
   * `vibrate` = 首拍 / 每 2 颗 / 末拍 light 节拍（计划 §3.4）；
   * `[WXG-T-1154 · P0-3]` `lastInBatch` = 本批末珠拍 ⇒ 调用方须以 `minInterval: 0`
   * 透传 scheduler，保证末音不被同窗吞掉、严格卡在末珠触底帧。
   * `[WXG-T-1167 · TODO-AV-04]` `order` = 本拍在批内的原始序号（未抽稀前），供调用方按
   * 材质 `hapticBeatStride` 判定触觉稀疏度（`vibrate` 的通用节拍仍向后兼容）。
   * `[WXG-T-1285 · spec §3.4]` `batchSize` = 本批总颗数（可选第 5 参，向后兼容旧宿主；
   * 旧 groupLand 队列不传 ⇒ 调用方按 `?? 1` 小批口径处理）。
   */
  placeBeat?(rate: number, vibrate: boolean, lastInBatch?: boolean, order?: number, batchSize?: number): void;
  /**
   * [WXG-T-1147] 单色齐备**引爆帧**：让位门释放（末珠触底、落位通道全空）那一帧回调，
   * 调用方播和弦音 + medium 触觉（哑巴修复③：声与光同在门释放帧，不在落子帧）。
   */
  colorCueClimax?(colorIdx: number): void;
  /**
   * `[WXG-T-1164 · TODO-AV-01]` 烫熨演出**起播帧**（末珠触底点火门释放）：调用方起段1
   * 相机复位补间（`tweenToFit(IRON_STAGE1_MS)`）。
   */
  onWaveBegin?(): void;
  /** 段2 起点（`IRON_STAGE2_START_MS`）：热烫音 `sfx_dissolve` 0.65× 一次（D1 不触发）。 */
  onIronSteam?(): void;
  /** 拍2 终点（1020ms）置 `ironFused`；拍3 `IRON_DING_MS`（1280ms）/ 快进 / 到点保底：清脆"叮" + success 震动一次。 */
  onIronDing?(): void;
  /**
   * [WXG-T-1286 · spec §3.3] **末珠真实触底帧**同拍回调（动作拍连击引爆门）：
   * 落子飞行（`kind !== BOARD_TO_TRAY`）末珠（`lastInBatch`）触底的那一帧，
   * 在 `_fireFlightBeat` / `_registerFlightImpact` 之后同帧触发。
   * `batchId` = 本批批号（宿主 `_pendingCombos` 按它配对引爆）、`row/col` = 末珠落格
   * （飘字 / VFX 锚点）。池满即时落座退化路径不走本回调（宿主在
   * `_armPlaceActionBeat` 收到 `pushedFlight === false` 时已当帧点火）。
   */
  onPlaceBatchLanded?(batchId: number, row: number, col: number): void;
  /**
   * `[WXG-T-1290 · spec §3.3]` 取回（`BOARD_TO_TRAY`）**触槽拍**：珠跨过真实触底时刻那帧回调，
   * 与落子音阶通道（`placeBeat`）完全隔离（⛔ 不共享游标）。`lastInBatch` = 本批末珠
   * （调用方据此择首/末音高与限流：首颗 `0.98×` 允许 40ms 地板限流、末颗 `1.04×` 透传
   * `minInterval: 0` 强放行）。1–2 颗仅末珠奏 1 声；≥3 颗首+末最多 2 声且间隔 ≥40ms。
   */
  trayLandBeat?(lastInBatch: boolean): void;
  /**
   * `[WXG-T-1291 · spec §3.5-7]` 通用 `+Xs` 飞钟到达闹钟帧（`TIME_FLY_MS` 到点那一帧）回调：
   * 宿主据此广播 `timer:bonus-arrived`（`sfx_time_bonus` + `light` 触觉同帧）。
   */
  onTimeBonusFlyArrived?(): void;
}

type ComboFx = { spec: ComboVfxSpec; elapsedMs: number; row: number; col: number };
type DeniedSlot = { row: number; col: number; elapsedMs: number; armedAtMs: number };
type GroupLandFx = {
  rows: number[];
  cols: number[];
  steps: number[];
  count: number;
  elapsedMs: number;
  totalMs: number;
  /** [WXG-T-1147] 已发触底拍计数（扫拍游标，与 `steps` 同序）。 */
  beats: number;
  /** [WXG-T-1149] 对应目标是否已由飞行池接管（旧通道不再发声/遮住目标）。 */
  flightOwned: boolean[];
};
type TrayLandFx = { slots: number[]; steps: number[]; elapsedMs: number; totalMs: number };
type FlightSlot = {
  active: boolean;
  kind: number;
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  slot: number;
  colorIdx: number;
  order: number;
  lastInBatch: boolean;
  delayMs: number;
  durationMs: number;
  elapsedMs: number;
  /**
   * `[WXG-T-1154 · P1-5]` fillPop 已推进毫秒；**未触底期恒 `-1`**（旧 `0` 使
   * `localMs === durationMs` 当帧仍被在途判据误计 ⇒ 触底门滞后 1 帧）。
   */
  popMs: number;
  beatFired: boolean;
  /**
   * `[WXG-T-1166 · TODO-AV-03]` 所属落子批（`_activeBatchId`）与本批定档基准音阶索引：
   * 登记飞行时写入，触底拍按批隔离游标（并发 `< 200ms` 两批互不污染）。取回飞行 = `-1`。
   */
  batchId: number;
  batchBase: number;
  /**
   * `[WXG-T-1285 · spec §3.4]` 本批总颗数（`_pushFlight` 写入 `n`）：
   * 触底帧按它分档冲击（0/1/2）、整盘脉冲（≥4）与邻珠涟漪（≥9）。
   */
  batchSize: number;
};
/**
 * 无进珠动画时写进快照的共享空数组（WXG-T-420 T8）：view 只读到 `trayLandCount` 为止，
 * 且⛔ 不写回 ⇒ 共用一份实例安全；逐帧 `: []` 会每帧造两个新数组。
 */
const NO_TRAY_LAND_SLOTS: number[] = [];
const NO_TRAY_LAND_STEPS: number[] = [];
type CellFx = { row: number; col: number; elapsedMs: number };
/**
 * [WXG-T-1285 · spec §3.4] 冲击环定长池槽（构造期一次分配，逐帧只写值）。
 * `active = false` 或 `elapsedMs >= IMPACT_RING_MS` ⇒ 空槽可复用。
 */
type ImpactSlot = {
  active: boolean;
  row: number;
  col: number;
  colorIdx: number;
  tier: number;
  elapsedMs: number;
};
type TapHintFx = {
  text: string;
  row: number;
  col: number;
  anchor: 'cell' | 'expand';
  elapsedMs: number;
};
/**
 * [WXG-T-1286 · spec §3.4] 工艺飘字定长池槽（构造期一次分配，逐帧只写值，K-258 同形）。
 * `tier` 派生时长（≤1 → LV1 / 2 → LV2 / ≥3 → LV3）；`active = false` 或播完 ⇒ 空槽可复用。
 */
type ComboToastSlot = {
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
type TimeFlySlot = {
  active: boolean;
  seconds: number;
  reason: number;
  row: number;
  col: number;
  elapsedMs: number;
};
// #endregion

// #region state-pools 状态池与构造
export class FeedbackFx {
  /** S7 连击特效：同时只存在一个（多档重叠只播最高档，避免叠加成闪烁）。 */
  private _comboVfx: ComboFx | null = null;
  /** GAP-04/03/10 循环相位基准（ms，单调推进；告急 α / hint 呼吸 / 满槽脉冲 / 重启门时基）。 */
  private _pulseClock = 0;
  /**
   * `[WXG-T-1290 · spec §3.3]` 上一声取回触槽拍时刻（`_pulseClock` ms）；驱动批内 40ms 间隔地板。
   * `-Infinity` = 无历史（首颗即允许）。与落子音阶 `_flightBeatAtMs` 通道完全独立（⛔ 不串游标）。
   */
  private _trayLandBeatAtMs = Number.NEGATIVE_INFINITY;
  /** §5 选中抬起斜坡计时（ms）。板锚组与托盘珠共用一个时钟；选中判定只读（`liftElapsedMs`）。 */
  private _liftElapsedMs = 0;
  /**
   * [WXG-T-1146 TODO-FLOW-01] Focus Dim 退让斜坡计时（ms）：与抬起斜坡**同触发点**
   * （`resetLift`，新锚建起）⇒ 计步与钳位照 `_liftElapsedMs` 判例。
   * ⚠ 单向入坡（`ponytail:` 计划 §3.3 只定切入 120ms；取消锚 ⇒ `activeColorIdx = -1`
   *   ⇒ view 直接不画，退场无缓动；若 playtest 判取消闪切，再加逆时钟）。
   */
  private _dimElapsedMs = 0;
  /** [T-244 九批] 托盘进珠多槽队列（push 不覆盖；总窗恒 `GROUP_LAND_TOTAL_MS`）。 */
  private _trayLandFx: TrayLandFx | null = null;
  /** GAP-04 `wrong` 态：被拒格心 + 播放进度（`WRONG_FX_MS` 后自清）。 */
  private _wrongFx: CellFx | null = null;
  /** 上次起播 `wrong` 的时基（`_pulseClock` ms）；驱动 500ms 重启门；`-Infinity` = 首帧即允许。 */
  private _wrongFxArmedAtMs = Number.NEGATIVE_INFINITY;
  /** G1 `vfx_fill_pop` 落座回弹（单槽；120ms 重启门）。 */
  private _placeFx: CellFx | null = null;
  /** 落座 fx 上次起播时刻（同 `_wrongFxArmedAtMs` 判例）。 */
  private _placeFxArmedAtMs = Number.NEGATIVE_INFINITY;
  /**
   * G7 `vfx_denied_press` 不可填格轻压：定长槽数组（`DENIED_MAX_CELLS`，构造期一次分配）。
   * 同格门按「同格计」⇒ 多格并存；播完槽**不清 row/col**（同格门 250ms > 动画 120ms，需死窗记忆）。
   */
  private readonly _deniedFx: DeniedSlot[] = Array.from({ length: DENIED_MAX_CELLS }, () => ({
    row: -1,
    col: -1,
    elapsedMs: 0,
    armedAtMs: Number.NEGATIVE_INFINITY,
  }));
  /** [T-244] 组批量落座队列（定长 `GROUP_LAND_MAX`，首次登记惰性建）。 */
  private _groupLandFx: GroupLandFx | null = null;
  /**
   * [WXG-T-1147 · TODO-FLOW-02] 落子音阶基（浮点表索引）：连续窗（≤`AUDIO_PLACE_SCALE_WINDOW_MS`）内
   * 每批 +半档递增（封顶 `AUDIO_PLACE_SCALE_BASE_MAX`，[WXG-T-1166] 留顶部 3 档给批内爬升）；
   * 断窗按 `AUDIO_PLACE_SCALE_FALLBACK_STEP` **阶梯静默回落**（不播 combo_break）。
   */
  private _placeScaleBase = 0;
  /** 上一批建批时刻（`_pulseClock` ms）；`-Infinity` = 无历史批。 */
  private _placeBatchAtMs = Number.NEGATIVE_INFINITY;
  /** G3 `vfx_powerup_sweep` 扫光：一个计时标量（`-1` = 未播放）。 */
  private _sweepElapsedMs = -1;
  /**
   * `[WXG-T-1290 · spec §3.4]` 三道具专属演出（包 C）标量（`-1` = 未播放；到点/换关全字段清零防串档）。
   * `_powerupFxKind` = 当前演出道具种；`_powerupFxDurationMs` = 按 kind 选窗长。
   * `*Iron*` = 烫熨压框窗口锚；`*Brush*` = 扫豆刷起槽→终点格。全标量零分配。
   */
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
  /** G6 `vfx_confetti` 结算彩带：一个计时标量（`-1` = 未播放）。 */
  private _confettiElapsedMs = -1;
  /**
   * G4 `vfx_complete_wave` 过关庆祝波浪：一个计时标量（`-1` = 未播放）；同时是结算面板延迟门。
   * [WXG-T-1164] 通道改挂 3 段式烫熨演出：总时长 = `_waveTotalMs()`（正常 1400 / D1 400）。
   */
  private _waveElapsedMs = -1;
  /** [WXG-T-1164] 段2 热烫音已触发旗（每条通道至多一次；startWave 复位）。 */
  private _ironSteamFired = false;
  /** [WXG-T-1164] 定型"叮"已触发旗（到点/快进共用，防双响）。 */
  private _ironDingFired = false;
  /** [WXG-T-1164] 融合定型位：段2 扫完 / 快进 / 到点置真，离开 `level-clear` 或换关清零。 */
  private _ironFused = false;
  /** [T-244 十六批] 单色对齐波浪：`-1` = 未播放。时长/错峰按档分派（`_colorWaveTotalMs`）。 */
  private _colorWaveElapsedMs = -1;
  /** 本条波浪的主角色（`_colorWaveElapsedMs >= 0` 时有效，0 = 无）。 */
  private _colorWaveIdx = 0;
  /**
   * [T-244 十八批] **让位门**（`jump` / [WXG-T-1147] `pulse` 共用）：某色刚齐但落位动画还在跑
   * ⇒ 存待播 `colorIdx`（0 = 无），`_stepColorWave` 等落位三通道（place / group / solver）全空
   * 才接管并引爆（`colorCueClimax`）。
   * ⛔ 不用定长让位期：解环器相 B 长度可变（`solverSequenceMs`），等队列空比猜时长可靠。
   */
  private _colorWavePendingIdx = 0;
  /** [T-244 十八批] 已齐备色位图（bit = `colorIdx`）；`lock` 档的常驻环靠它，换关清零。 */
  private _colorLockMask = 0;
  /** [T-244 十八批] 当前表达档（默认 `pulse`；dev `?cue=` 可切）。 */
  private _colorCue: ColorCueMode = 'pulse';
  /** [WXG-T-1149] 三路径共用定长池；每颗独立计时，多批并发不互截。 */
  private readonly _flights: FlightSlot[] = Array.from({ length: FLIGHT_POOL_MAX }, () => ({
    active: false,
    kind: 0,
    fromRow: -1,
    fromCol: -1,
    toRow: -1,
    toCol: -1,
    slot: -1,
    colorIdx: 0,
    order: 0,
    lastInBatch: true,
    delayMs: 0,
    durationMs: 0,
    elapsedMs: 0,
    popMs: 0,
    beatFired: false,
    batchId: -1,
    batchBase: 0,
    batchSize: 1,
  }));
  /**
   * `[WXG-T-1166 · TODO-AV-03]` 触底拍**批游标双槽**（最近 2 批并发落子各占一槽，
   * 原始标量零分配）：批 `batchId` 命中槽 ⇒ 沿该槽步进 `+1`；未命中 ⇒ 覆盖**较旧**槽
   * （id 小者）并以该批 `batchBase` 起步。3+ 批并发只保最近 2 批（`ponytail:` 飞行池
   * 24 槽下并发批 ≤2 为常态，超限时旧批重入以 base 起步，误差有界）。
   */
  private _beatCursorId0 = -1;
  private _beatCursorOrd0 = 0;
  private _beatCursorId1 = -1;
  private _beatCursorOrd1 = 0;
  /**
   * [WXG-T-1194 · v2.17] 双槽**已发拍计数**（与游标同槽零分配标量）：
   * 非末拍在 70ms 地板**或** `firedCount >= AUDIO_PLACE_BATCH_MAX_BEATS - 1` 时抽稀跳过
   * ⇒ 整批总拍数恒 ≤ 3 且末拍槽永留给 `lastInBatch`（§3.3 关键不变量）。
   */
  private _beatCount0 = 0;
  private _beatCount1 = 0;
  /** 35ms 抽稀地板基准 = 上一记**实际发声**时刻（全局一地板，与批无关，同 scheduler 口径）。 */
  private _flightBeatAtMs = Number.NEGATIVE_INFINITY;
  /** 当前落子批号（`_advancePlaceBatchScale` 递增）；`0` = 无批。 */
  private _activeBatchId = 0;
  /** 本批 `pushGroupLand` 尚未领用（`beginPlaceBatch` 置真，领用/新批复位）。 */
  private _batchOpenForGroup = false;
  /** 本批首个 `order === 0` 落子飞行尚未领用（同上；领用后并发新批自动另起）。 */
  private _batchOpenForFlight = false;
  /** 最近一次领用本批的飞行游标（`order > 0` 的后续颗与池满即时落拍共用，免二次查批）。 */
  private _curFlightBatchId = -1;
  private _curFlightBatchBase = 0;
  /** level-clear 波浪待末珠触底；`waveActive` 在 pending 期也返回 true，避免面板提前开。 */
  private _wavePending = false;
  /**
   * 一次性轻提示（BD-16 / BD-15 共用通道，ux-spec §5 WXG-T-097）。表现层计时，
   * `TAP_HINT_MS` 后自清；不发事件、不走 `sfx_reject`。
   */
  private _tapHint: TapHintFx | null = null;
  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 满槽呼吸告警计时（`-1` = 非告警期）；
   * 时长 `TRAY_FULL_ALERT_MS`，`trayFullAlertProgress` 只读投影（0..1）。
   */
  private _trayFullAlertElapsedMs = -1;
  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-1 2C]` 直填引导闪烁（`-1` = 非提示期，坐标恒 `-1`）：
   * `DIRECT_FILL_FLASH_MS` 定时指向可直填空格，超时自动回 `-1`（复用盘面 `hint` 呼吸环通道）。
   */
  private _directFillElapsedMs = -1;
  private _directFillRow = -1;
  private _directFillCol = -1;
  /**
   * `[WXG-T-1205 · beads-flow-hint-core]` 单次定位收拢脉冲（spec §3.7）：`-1` = 非激活期。
   * 非激活期快照恒写 `-1 / -1 / 0 / 0`（静态默认帧零漂移）；`LOCATE_PULSE_MS` 到点自清；
   * 换关 / 重置 / 离开 playing 一并清空。
   */
  private _locatePulseElapsedMs = -1;
  private _locatePulseRow = -1;
  private _locatePulseCol = -1;
  private _locatePulseColorIdx = 0;
  /**
   * `[WXG-T-1349 · spec §3.4/§3.5]` 定位脉冲三源分级与目标种类（随起播写入；
   * `0 = none`）。驻留段 = 同一计时腿越过 `LOCATE_PULSE_MS` 后至 `+LOCATE_HOLD_MS`
   *（收拢 700ms 后驻留 1200ms，任意有效操作由调用侧 `clearLocateHold` 清零）。
   */
  private _locatePulseSource = 0;
  private _locatePulseKind = 0;
  /** `[WXG-T-1359 · spec §2.1]` 主动寻珠飞萤起点（设计坐标；随 `armLocatePulse` 写入）。 */
  private _locateFireflyOriginX = 0;
  private _locateFireflyOriginY = 0;
  /**
   * `[WXG-T-1359 · spec §2.2]` 学徒阶开局 1.5s 轻飘暖木小标（`-1` = 非激活期；
   * `OPENING_TAG_MS` 到点自清；新局/切关/非 `playing` 清空）。
   */
  private _openingTagElapsedMs = -1;
  private _openingTagText = '';
  /**
   * `[WXG-T-1349 · spec §3.5]` 单色齐备深红烫环（`-1` = 非激活；`COLOR_COMPLETE_RING_MS`
   * 单峰 0→1 到点自清；烫熨演出激活期 `armColorCompleteRing` 跳过不叠加）。
   */
  private _colorCompleteRingElapsedMs = -1;
  private _colorCompleteRingRow = -1;
  private _colorCompleteRingCol = -1;
  private _colorCompleteRingColorIdx = 0;
  /**
   * `[WXG-T-1349 · spec §3.5]` 收官音阶偏移（`0 | 1`）：`remainingUnplaced` 降至
   * `ENDGAME_AUDIO_UNPLACED_MAX` 以内时宿主置 1 ⇒ 落子拍基调索引 `+1` 档（仍由
   * `samplePentatonicRate` 钳数组尾档）。换关 / 重置归 0。
   */
  private _endgameAudioOffset = 0;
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
  /** `[WXG-T-1285]` 邻珠 1 圈涟漪：`-1` = 未播放；中心格 = 末珠触底格。 */
  private _rippleElapsedMs = -1;
  private _rippleCenterRow = -1;
  private _rippleCenterCol = -1;
  /** `[WXG-T-1285 · spec §3.4 / WXG-T-243]` 最近一次 `wrong` 起播格（跨格防吞判定用；`-1` = 无）。 */
  private _lastWrongRow = -1;
  private _lastWrongCol = -1;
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
  /** `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘计时（`-1` = 空闲；推进至 `LEVEL_ENTER_CURTAIN_MS` 归 `-1`）。 */
  private _curtainElapsedMs = -1;
  /** `[WXG-T-1294 · spec §3.3]` 取消选中缓落单槽（`-1` = 空闲；kind: 1 = board / 2 = tray）。 */
  private _deselectDropElapsedMs = -1;
  private _deselectDropKind = 0;
  private _deselectDropRow = -1;
  private _deselectDropCol = -1;
  private _deselectDropSlot = -1;
  private _deselectDropStartLift = 0;
  /** `[WXG-T-1294 · spec §3.3]` 托盘扩容抽屉展开计时与展开前旧行数（`-1` = 空闲）。 */
  private _trayExpandElapsedMs = -1;
  private _trayExpandFromRows = 0;
  /** [WXG-T-1286 · spec §3.4] 高档续连微脉冲单槽：`-1` = 未播放（200ms 单峰光环）。 */
  private _comboPulseElapsedMs = -1;
  private _comboPulseTier = 0;
  private _comboPulseRow = -1;
  private _comboPulseCol = -1;

  constructor(private readonly _host: FeedbackFxHost) {}
  // #endregion

  // #region public-arm-triggers 公开起播入口
  /** S7 连击特效状态（只读）。`null` = 当前无特效。 */
  get comboVfx(): { kind: ComboVfxKind; tier: number; elapsedMs: number } | null {
    const vfx = this._comboVfx;
    return vfx ? { kind: vfx.spec.kind, tier: vfx.spec.tier, elapsedMs: vfx.elapsedMs } : null;
  }

  /** §5 抬起斜坡已走过的毫秒（选中判定只读；写入只经 `resetLift` / `stepPresentation`）。 */
  get liftElapsedMs(): number {
    return this._liftElapsedMs;
  }

  /** §5 新锚建起 ⇒ 抬起斜坡重来；[WXG-T-1146] Focus Dim 退让同步走（DEC-2 软切换齐步）。 */
  resetLift(): void {
    this._liftElapsedMs = 0;
    this._dimElapsedMs = 0;
  }

  /** 庆祝波浪是否在播或在等末珠触底（结算面板延迟门读它）。 */
  get waveActive(): boolean {
    return this._wavePending || this._waveElapsedMs >= 0;
  }

  /**
   * [WXG-T-1147 · TODO-FLOW-02] 组落座队列是否在臂——`bead:placed` 总线即时声的**批量抑制门**
   * 读它（在臂 ⇒ 发声改由触底拍接管；解环/单发无队列 ⇒ 总线即时声口径不变）。
   * `[WXG-T-1154 · P0-3]` 飞行腿只数**落子**飞行（`BOARD_TO_TRAY` 取回不得误门 ⇒ 取回期
   * 并发落子仍走即时声/触底拍，⛔ 不被取回吞音或误阻塞）。
   */
  get groupLanding(): boolean {
    return this._groupLandFx !== null || this._hasPlacementFlights();
  }

  /**
   * `[WXG-T-1151 · TODO-FLOW-05 DEC-2]` 单色齐备光带是否在臂/在播（让位门只读口）：
   * 光带期间**禁止软预选**（计划 §3.2-1 禁用门；声光引爆帧优先，⛔ 不得被续选闪切打断）。
   */
  get colorWavePending(): boolean {
    return this._colorWavePendingIdx !== 0;
  }

  /** `[WXG-T-1151 · spec §3.4]` 飞行池是否有在途飞行（执行门只读口）。 */
  get hasActiveFlights(): boolean {
    return this._hasFlyingFlights();
  }

  /** `[WXG-T-1151 · spec §3.4]` 单色齐备光带是否在播/在臂（执行门只读口）。 */
  get isColorWaveActive(): boolean {
    return this._colorWaveElapsedMs >= 0 || this._colorWavePendingIdx !== 0;
  }

  /**
   * `[WXG-T-1151 · spec §3.4]` 满槽呼吸告警起播（`TRAY_FULL_ALERT_MS` 计时；
   * `trayFullAlertProgress` 只读投影 0..1，非告警期恒 0）。
   */
  armTrayFullAlert(): void {
    this._trayFullAlertElapsedMs = 0;
  }

  /** `[WXG-T-1151 · spec §3.4]` 满槽告警进度（0..1；非告警期恒 0）。 */
  get trayFullAlertProgress(): number {
    if (this._trayFullAlertElapsedMs < 0) return 0;
    return Math.min(1, this._trayFullAlertElapsedMs / TRAY_FULL_ALERT_MS);
  }

  /**
   * `[WXG-T-1151 · spec §3.4]` 直填引导闪烁（`DIRECT_FILL_FLASH_MS` 定时，超时自动清零；
   * 非提示期 `hintRow/hintCol` 恒 `-1`；复用盘面 `hint` 呼吸环通道，⛔ 不新增图元）。
   */
  armDirectFillHint(row: number, col: number): void {
    this._directFillElapsedMs = 0;
    this._directFillRow = row;
    this._directFillCol = col;
  }

  /** 直填引导目标格（非提示期 `-1`；投影侧据此覆写 `hintRow`，只读零分配）。 */
  get directFillHintRow(): number {
    return this._directFillElapsedMs < 0 ? -1 : this._directFillRow;
  }

  /** 直填引导目标格列（非提示期 `-1`）。 */
  get directFillHintCol(): number {
    return this._directFillElapsedMs < 0 ? -1 : this._directFillCol;
  }

  /**
   * `[WXG-T-1205 · spec §3.7]` 定位脉冲起播（`LOCATE_PULSE_MS` 单次 0→1 到点归零，
   * 非持续往复）。重复起播 = 从头重放（同 `startSweep` 判例，无重启门）。
   * `[WXG-T-1349 · spec §3.5]` 增 `source`（`1=active | 2=idle | 3=smart`）与 `kind`
   *（`1=empty | 2=blocking | 3=misplaced`）两可选参，旧调用点零改动。
   */
  armLocatePulse(
    row: number,
    col: number,
    colorIdx: number,
    source = 1,
    kind = 1,
    originX = 0,
    originY = 0,
  ): void {
    this._locatePulseElapsedMs = 0;
    this._locatePulseRow = row;
    this._locatePulseCol = col;
    this._locatePulseColorIdx = colorIdx;
    this._locatePulseSource = source;
    this._locatePulseKind = kind;
    this._locateFireflyOriginX = originX;
    this._locateFireflyOriginY = originY;
  }

  /** `[WXG-T-1205 · spec §3.7]` 清空定位脉冲（切关 / 重置 / 离开 playing 调用）。 */
  clearLocatePulse(): void {
    this._locatePulseElapsedMs = -1;
    this._locatePulseRow = -1;
    this._locatePulseCol = -1;
    this._locatePulseColorIdx = 0;
    this._locatePulseSource = 0;
    this._locatePulseKind = 0;
    this._locateFireflyOriginX = 0;
    this._locateFireflyOriginY = 0;
  }

  /**
   * `[WXG-T-1349 · spec §3.5]` 仅清驻留段（收拢 + 驻留一并归零；脉冲腿已自然结束，
   * 本方法 = 「任意有效操作清零」入口，幂等零副作用）。
   */
  clearLocateHold(): void {
    if (this._locatePulseElapsedMs >= LOCATE_PULSE_MS) this.clearLocatePulse();
  }

  /**
   * `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠独立三拍时间轴的即刻消隐入口（任意点击有效
   * 珠格/托盘、拖动或缩放起步调用）：仅当当前为主动源（`source === 1`）且处于激活/抠窗期
   * ⇒ 即刻调用 `clearLocatePulse()` 清零定位脉冲与暗罩；兜底/轻提示（source 2/3）口径不变。
   */
  dismissLocateSpotlight(): void {
    // `> 0`：同帧刚武装（点击已选中托盘槽触发雷达定位后 `_settleIdleTap` 紧随）不得自清。
    if (this._locatePulseSource === 1 && this._locatePulseElapsedMs > 0) {
      this.clearLocatePulse();
    }
  }

  /**
   * `[WXG-T-1359 · spec §2.2]` 武装学徒阶开局 1.5s 轻飘暖木小标（空文案 ⇒ 等价清空）。
   * 新局 / 切关经 `resetForLevel` 清空，非 `playing` 由 `stepPresentation` 清空。
   */
  armOpeningTag(text: string): void {
    if (typeof text !== 'string' || text === '') {
      this.clearOpeningTag();
      return;
    }
    this._openingTagElapsedMs = 0;
    this._openingTagText = text;
  }

  /** `[WXG-T-1359 · spec §2.2]` 清空开局轻飘小木标（幂等）。 */
  clearOpeningTag(): void {
    this._openingTagElapsedMs = -1;
    this._openingTagText = '';
  }

  /**
   * `[WXG-T-1349 · spec §3.5]` 单色齐备深红烫环起播：烫熨演出激活期（在播或已定型）
   * 跳过不叠加；重复起播 = 从头重放（同定位脉冲判例）。
   */
  armColorCompleteRing(row: number, col: number, colorIdx: number): void {
    if (this._ironFused || this._waveElapsedMs >= 0) return;
    this._colorCompleteRingElapsedMs = 0;
    this._colorCompleteRingRow = row;
    this._colorCompleteRingCol = col;
    this._colorCompleteRingColorIdx = colorIdx;
  }

  /** [WXG-T-1286 · spec §3.3] 当前落子批号（宿主 `_pendingCombos` 配对键；只读零分配）。 */
  get activeBatchId(): number {
    return this._activeBatchId;
  }

  /**
   * [WXG-T-1286 · spec §3.4] 武装短瞬工艺飘字（零分配）：空槽优先；满槽覆写
   * `elapsedMs` 最大者（最老槽，判例 = `_registerImpact`，K-249 池满回收已播槽）。
   * 时长由 `tier` 派生（`≤1` → 500ms / `2` → 650ms / `≥3` → 750ms），文案在 view 侧
   * 经 `comboToastText(streak, tier)` 推导（D6：零分数/零倍率）。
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

  /** `[WXG-T-1294 · spec §3.3]` 进关亚麻卷帘起播（`LEVEL_ENTER_CURTAIN_MS` 到点归 `-1`）。 */
  armLevelEnterCurtain(): void {
    this._curtainElapsedMs = 0;
  }

  /**
   * `[WXG-T-1294 · spec §3.3]` 取消选中缓落单槽起播（单槽覆写；`startLiftRatio <= 0` 不激活；
   * `DESELECT_DROP_MS` 到点归 `-1`）。`kind` 1 = 盘面（`rowOrSlot` = row），2 = 托盘（`rowOrSlot` = slot）。
   */
  armDeselectDrop(kind: 1 | 2, rowOrSlot: number, col: number, startLiftRatio: number): void {
    if (!(startLiftRatio > 0)) return;
    this._deselectDropKind = kind;
    this._deselectDropRow = kind === 1 ? rowOrSlot : -1;
    this._deselectDropCol = kind === 1 ? col : -1;
    this._deselectDropSlot = kind === 2 ? rowOrSlot : -1;
    this._deselectDropStartLift = startLiftRatio;
    this._deselectDropElapsedMs = 0;
  }

  /** `[WXG-T-1294 · spec §3.3]` 托盘扩容抽屉展开起播（记录展开前旧行数；`TRAY_EXPAND_MS` 到点归 `-1`）。 */
  armTrayExpand(fromRows: number): void {
    this._trayExpandFromRows = fromRows;
    this._trayExpandElapsedMs = 0;
  }

  /** `[WXG-T-1294 · spec §3.3]` 包 D2 三项呈现字段完整复位（零跨关 / 零封箱残留）。 */
  private _resetTransitionPolish(): void {
    this._curtainElapsedMs = -1;
    this._deselectDropElapsedMs = -1;
    this._deselectDropKind = 0;
    this._deselectDropRow = -1;
    this._deselectDropCol = -1;
    this._deselectDropSlot = -1;
    this._deselectDropStartLift = 0;
    this._trayExpandElapsedMs = -1;
    this._trayExpandFromRows = 0;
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
    this._resetTransitionPolish();
  }

  /** 飘字时长派生单一真源（spec §3.4 四档；`tier` 异常按 Lv1 回落）。 */
  private _comboToastTotalMs(tier: number): number {
    return tier <= 1 ? COMBO_TOAST_LV1_MS : tier === 2 ? COMBO_TOAST_LV2_MS : tier === 3 ? COMBO_TOAST_LV3_MS : COMBO_TOAST_LV4_MS;
  }

  /**
   * 通关庆祝起播（[WXG-T-1164] = 3 段式烫熨演出，D1 亦起播、只是窗长退化）；
   * 有末珠在飞时先挂起（触底点火门）。
   */
  startWave(): void {
    this._wavePending = true;
    this._ironSteamFired = false;
    this._ironDingFired = false;
    this._ironFused = false;
    if (!this._hasFlyingFlights()) this._beginWave();
  }

  /** 离开结算相位即弃波浪（否则残留延迟门可能在别的相位掀开面板）。 */
  cancelWave(): void {
    this._wavePending = false;
    this._waveElapsedMs = -1;
    this._ironFused = false;
    this._ironSteamFired = false;
    this._ironDingFired = false;
  }

  /** [WXG-T-1164] 融合定型位（view 在 `waveProgress` 归零后仍按定型态绘制盘面）。 */
  get ironFused(): boolean {
    return this._ironFused;
  }

  /** 通道总长按 D1 分派：正常 `IRON_FINALE_MS`（1400）/ 退化 `IRON_REDUCE_MOTION_MS`（400）。 */
  private _waveTotalMs(): number {
    return this._host.reduceMotion ? IRON_REDUCE_MOTION_MS : IRON_FINALE_MS;
  }

  /**
   * `[WXG-T-1164]` 快进可用门：演出**已在播**（pending 期不可跳，点火门语义保留）且
   * 过 `IRON_SKIP_UNLOCK_MS` 解锁点（D1 下立即）。
   */
  canSkipWave(): boolean {
    return (
      !this._wavePending &&
      this._waveElapsedMs >= 0 &&
      (this._host.reduceMotion === true || this._waveElapsedMs >= IRON_SKIP_UNLOCK_MS)
    );
  }

  /**
   * `[WXG-T-1164]` 点击快进：跳至定型展示态（`ironFused = true`、通道收尾），
   * 补齐未响的"叮" + success 震动；返回是否命中（未命中 ⇒ 调用方吞点击但不跳）。
   */
  skipWave(): boolean {
    if (!this.canSkipWave()) return false;
    this._ironFused = true;
    this._waveElapsedMs = -1;
    if (!this._ironDingFired) {
      this._ironDingFired = true;
      this._host.onIronDing?.();
    }
    return true;
  }

  /** G6 彩带与结算面板入场同帧启动（非 D1 路径）。 */
  startConfetti(): void {
    this._confettiElapsedMs = 0;
  }

  /**
   * 结算相位内的波浪推进 + 面板延迟门（裁定 1）。本相位内不存在 PAUSED，故照常推进。
   * `ClearPanel.update()` 在 `_shown = false` 时早退 ⇒ 星级计时不会在延迟期攒成一次爆发。
   * [WXG-T-1164] 音震触发点挂段界（K-052：这些毫秒决定事件发生在哪一帧 ⇒ 玩法时序）。
   */
  stepWave(dt: number): void {
    if (this._wavePending) {
      if (this._hasFlyingFlights()) return;
      this._beginWave();
    }
    if (this._waveElapsedMs >= 0) {
      this._waveElapsedMs += Math.max(0, dt) * 1000;
      const d1 = this._host.reduceMotion === true;
      if (!d1) {
        if (!this._ironSteamFired && this._waveElapsedMs >= IRON_STAGE2_START_MS) {
          this._ironSteamFired = true;
          this._host.onIronSteam?.();
        }
        if (!this._ironFused && this._waveElapsedMs >= IRON_STAGE2_END_MS) {
          this._ironFused = true;
        }
        if (!this._ironDingFired && this._waveElapsedMs >= IRON_DING_MS) {
          this._ironDingFired = true;
          this._host.onIronDing?.();
        }
      }
      if (this._waveElapsedMs >= this._waveTotalMs()) {
        // 到点保底：D1 未走段界触发点 ⇒ "叮"至少响一次、定型位必置（S1-5 / S3）。
        if (!this._ironDingFired) {
          this._ironDingFired = true;
          this._host.onIronDing?.();
        }
        this._ironFused = true;
        this._waveElapsedMs = -1;
      }
    }
  }

  /**
   * G3 起播（`assets-spec §1.6.3`）。**无重启门**：400ms 内再触发 = 从头再扫一次。
   * 起点 = 按下帧（`powerup:used` 同栈，`core-loop v2.2 §8` 注②）。
   */
  startSweep(): void {
    this._sweepElapsedMs = 0;
  }

  /**
   * `[WXG-T-1290 · spec §3.4]` 三道具专属演出起播（`_applyPowerupUse` 与 `startSweep` 同帧）。
   * 按 `kind` 选窗长（`POWERUP_FX_IRON_MS / SIEVE_MS / BRUSH_MS`），起播前**先全清旧锚点**
   * ⇒ 连切道具不串档。`windowRestore` 取 `ironRect`，`trayRestore` 取 `brush*`，`randomRestore` 不传锚。
   */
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
    this._powerupIronRow = -1;
    this._powerupIronCol = -1;
    this._powerupIronRows = 0;
    this._powerupIronCols = 0;
    this._powerupBrushFromSlot = -1;
    this._powerupBrushToRow = -1;
    this._powerupBrushToCol = -1;
    if (kind === 'windowRestore' && params && params.ironRect) {
      const rect = params.ironRect;
      this._powerupIronRow = rect.row;
      this._powerupIronCol = rect.col;
      this._powerupIronRows = rect.rows;
      this._powerupIronCols = rect.cols;
    } else if (kind === 'trayRestore' && params) {
      this._powerupBrushFromSlot = params.brushFromSlot ?? -1;
      this._powerupBrushToRow = params.brushToRow ?? -1;
      this._powerupBrushToCol = params.brushToCol ?? -1;
    }
  }

  /**
   * `[WXG-T-1290 · spec §3.4]` 单格轻冲击环（`tier = 0`）：供 `_solveMisplaced` 80ms 错峰落座补
   * 冲击（不撞 `armPlace` 120ms 重启门，走 `_registerImpact` 池满回收最老槽同一机制）。
   */
  registerCellImpact(row: number, col: number, colorIdx: number): void {
    this._registerImpact(row, col, colorIdx, 0);
  }

  /**
   * S7 连击特效起播：三档随倍率档触发，重叠时只播**最高档**。
   * `spec` 由调用方经 `comboVfxSpec(tier)` 取得（null 即无特效）。
   */
  armCombo(spec: ComboVfxSpec, row: number, col: number): void {
    if (!this._comboVfx || spec.tier >= this._comboVfx.spec.tier) {
      this._comboVfx = { spec, elapsedMs: 0, row, col };
    }
  }

  /**
   * GAP-04 `wrong` 态起播（WXG-T-102 / BD-29）。连续拒绝受 **500ms 重启门**约束
   * （`ux-spec §5:180`）：门内不重启，门内且已自然结束 ⇒ 本次不给视觉反馈。
   * 按 `systems-index §3.8` 从严：门禁**整个 wrong-fx 事件**（抖动与描边同进同退）。
   *
   * `[WXG-T-1285 · spec §3.4 / WXG-T-243 TODO-J1-3]` 门内升级为「跨格防吞」：
   *  · 门内**同格** ⇒ 直接 `return`（静默，既有行为逐字节不变）；
   *  · 门内**跨格** ⇒ ⛔ 不重启 `_wrongFx` 红框闪烁（守 §3.8 ≤2 次/秒），改调
   *    `armDenied(row, col)` 给新目标一次无闪烁弹性轻压反馈；
   *  · 门外 ⇒ 正常起播并记录 `_lastWrongRow/Col`。
   */
  armWrong(row: number, col: number): void {
    if (this._pulseClock - this._wrongFxArmedAtMs < WRONG_FX_RESTART_GATE_MS) {
      if (row === this._lastWrongRow && col === this._lastWrongCol) return;
      this.armDenied(row, col);
      return;
    }
    this._wrongFx = { row, col, elapsedMs: 0 };
    this._lastWrongRow = row;
    this._lastWrongCol = col;
    this._wrongFxArmedAtMs = this._pulseClock;
  }

  /**
   * G1 落座回弹起播（WXG-T-128）。120ms 重启门，只管手动连点；解环器逐颗落位走独立队列
   * （`_solverFx`，见 BeadsGame），不经本方法。
   * `[WXG-T-1285 · spec §3.4]` 第 3 参 `colorIdx`（可选，向后兼容）：通过门且 `> 0` 时
   * 同步写 1 条 `tier = 0` 冲击环（落座即有触底冲击反馈；`<= 0` 零新增，调用点逐字兼容）。
   */
  armPlace(row: number, col: number, colorIdx = 0): void {
    if (this._pulseClock - this._placeFxArmedAtMs < FILL_POP_RESTART_GATE_MS) return;
    this._placeFx = { row, col, elapsedMs: 0 };
    this._placeFxArmedAtMs = this._pulseClock;
    if (colorIdx > 0) this._registerImpact(row, col, colorIdx, 0);
  }

  /**
   * G7 轻压起播（WXG-T-152）：**同格 250ms 重启门**。门内重复点同格不重启、不放音 ⇒ 返回 `false`；
   * 过门 ⇒ 槽重启并返回 `true`（调用方据此播 `AUDIO_CLIP_DENIED`）。槽满时逐出最早起播者。
   * 合法性（越界 / void 外形格）由调用方先判（一处守卫，覆盖两条路径）。
   */
  armDenied(row: number, col: number): boolean {
    const now = this._pulseClock;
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
  // #endregion

  // #region flight-and-batches 飞行与批量落座
  /** 托盘进珠登记（取回落槽）：push 不覆盖，错峰序 = 落珠序。 */
  pushTrayLand(slot: number): void {
    const tlf = (this._trayLandFx ??= {
      slots: [],
      steps: [],
      elapsedMs: 0,
      totalMs: GROUP_LAND_TOTAL_MS,
    });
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

  /** 批基准推进单一真源：`advancePlaceScaleBase`（窗内 +半档封顶 4 / 超窗阶梯回落）+ 批号递增。 */
  private _advancePlaceBatchScale(): void {
    this._placeScaleBase = advancePlaceScaleBase(
      this._placeScaleBase,
      this._pulseClock - this._placeBatchAtMs,
      NORMAL_AUDIO_CADENCE,
    );
    this._placeBatchAtMs = this._pulseClock;
    this._activeBatchId += 1;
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
    kind: number,
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number,
    slot: number,
    colorIdx: number,
    order: number,
    count: number,
    delayMs: number,
    durationMs: number,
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
        this._fireFlightBeatAt(this._curFlightBatchId, this._curFlightBatchBase, Math.max(0, order), lastInBatch, n);
        // `[WXG-T-1285 · spec §3.4]` 即时落座退化路径 = 真实触底帧 ⇒ 冲击环 / 批量脉冲 /
        // 邻珠涟漪与正常触底同口径登记（⛔ 不因池满丢手感）。
        this._registerFlightImpact(toRow, toCol, colorIdx, lastInBatch, n);
      } else {
        // `[WXG-T-1290 · spec §3.3]` 池满即时落座 = 取回真实触底帧 ⇒ 触槽拍（同口径，不因池满丢手感）。
        this._fireTrayLandBeat(Math.max(0, order), Math.max(0, order) >= n - 1, n);
      }
      return false;
    }
    target.active = true;
    target.kind = kind;
    target.fromRow = fromRow;
    target.fromCol = fromCol;
    target.toRow = toRow;
    target.toCol = toCol;
    target.slot = slot;
    target.colorIdx = colorIdx;
    target.order = Math.max(0, order);
    target.lastInBatch = target.order >= n - 1;
    // `[WXG-T-1154 · P1-4]` `reduceMotion` ⇒ 零错峰延后（`delayMs = 0`）+ 1ms 触底门。
    target.delayMs = this._host.reduceMotion ? 0 : Math.max(0, delayMs);
    target.durationMs = this._host.reduceMotion ? 1 : Math.max(1, durationMs);
    target.elapsedMs = 0;
    // `[WXG-T-1154 · P1-5]` 未触底哨兵 `-1`（旧 `0` 使 `localMs === durationMs` 当帧
    // 仍被 `_hasFlyingFlights` 判在途 ⇒ 触底门滞后 1 帧）。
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
  // #endregion

  // #region step-presentation 推进与表现步进
  /**
   * [T-244 十六批] 某色的全部珠子归位（判据在 BeadsGame 的 `_maybeColorCue`）⇒ 锁定位图置位，
   * 并按表达档起播：[WXG-T-1147] `pulse` / `jump` 均记入让位门等落位队列空（声光同在引爆帧）；
   * `lock` / `off` 只置位图。
   * ponytail: 单槽——一色接管前一色（400ms 内连齐两色时前一色被截）；要并存再上定长槽数组。
   */
  markColorAligned(colorIdx: number): void {
    this._colorLockMask |= 1 << colorIdx;
    // [WXG-T-1147 · 哑巴修复③] `pulse` 与 `jump` 同进让位门：等末珠触底（落位通道全空）
    // 那一帧由 `_stepColorWave` 释放并引爆（和弦音 + medium 触觉），不再当场起播。
    if (this._colorCue === 'jump' || this._colorCue === 'pulse') {
      this._colorWavePendingIdx = colorIdx;
    }
  }

  /** 发一次性轻提示（ux-spec §5 WXG-T-097）。 */
  showTapHint(text: string, row: number, col: number, anchor: 'cell' | 'expand' = 'cell'): void {
    this._tapHint = { text, row, col, anchor, elapsedMs: 0 };
  }

  /** 单色提示表达档（dev / harness 切换；不影响判据，只换渲染通道）。 */
  setCue(mode: ColorCueMode): void {
    this._colorCue = mode;
  }

  /**
   * `[WXG-T-1349 · spec §3.5]` 收官音阶档开关（宿主每帧/动作后以 `remainingUnplaced`
   * 调用，幂等标量赋值）：`1..ENDGAME_AUDIO_UNPLACED_MAX` 颗内置 1，否则回 0
   *（`0` 颗 = 已清盘，不算收官期）。落子拍基调索引随之 `+1` 档。
   */
  setEndgameAudio(unplaced: number): void {
    this._endgameAudioOffset =
      unplaced > 0 && unplaced <= ENDGAME_AUDIO_UNPLACED_MAX ? 1 : 0;
  }

  /**
   * 换关 / 重试 ⇒ 清单色波浪、让位门、锁定位图与组落座队列（旧格坐标不动新棋盘）。
   * 不清：`_pulseClock`（单调）、表达档（设置类）、其余单次特效（各自到点自清）。
   */
  resetForLevel(): void {
    this._colorWaveElapsedMs = -1;
    this._colorWaveIdx = 0;
    this._colorWavePendingIdx = 0;
    this._colorLockMask = 0;
    this._groupLandFx = null;
    for (let i = 0; i < this._flights.length; i++) this._flights[i]!.active = false;
    this._wavePending = false;
    // [WXG-T-1164] 换关 / 重试 ⇒ 烫熨三旗随通道一并清零（S4-2 判据）。
    this._ironFused = false;
    this._ironSteamFired = false;
    this._ironDingFired = false;
    // `[WXG-T-1154 · P0-3/P0-4]` 换关清残留：取回队列 / 触底拍游标与窗 / 音阶基准
    //（⛔ 上一关的错峰与音阶不得渗进新关首拍）。
    this._trayLandFx = null;
    this._flightBeatAtMs = Number.NEGATIVE_INFINITY;
    // `[WXG-T-1290 · spec §3.3]` 换关 / 重试 ⇒ 触槽拍间隔地板清零（⛔ 上一关末声渗进新关首颗）。
    this._trayLandBeatAtMs = Number.NEGATIVE_INFINITY;
    // `[WXG-T-1290 · spec §3.4]` 换关 / 重试 ⇒ 三道具演出全字段清零（防跨关串档）。
    this._powerupFxKind = '';
    this._powerupFxElapsedMs = -1;
    this._powerupFxDurationMs = 0;
    this._powerupIronRow = -1;
    this._powerupIronCol = -1;
    this._powerupIronRows = 0;
    this._powerupIronCols = 0;
    this._powerupBrushFromSlot = -1;
    this._powerupBrushToRow = -1;
    this._powerupBrushToCol = -1;
    this._placeScaleBase = 0;
    this._placeBatchAtMs = Number.NEGATIVE_INFINITY;
    // [WXG-T-1166 · TODO-AV-03] 批状态机与双槽游标彻底清零（⛔ 上一关批号/游标渗入新关）。
    this._activeBatchId = 0;
    this._batchOpenForGroup = false;
    this._batchOpenForFlight = false;
    this._beatCursorId0 = -1;
    this._beatCursorOrd0 = 0;
    this._beatCursorId1 = -1;
    this._beatCursorOrd1 = 0;
    this._beatCount0 = 0;
    this._beatCount1 = 0;
    this._curFlightBatchId = -1;
    this._curFlightBatchBase = 0;
    // [WXG-T-1151 · TODO-FLOW-05] 换关 / 重试 ⇒ 满槽告警与直填引导不复存于新盘（旧格坐标失效）。
    this._trayFullAlertElapsedMs = -1;
    this._directFillElapsedMs = -1;
    this._directFillRow = -1;
    this._directFillCol = -1;
    // [WXG-T-1205] 换关 / 重试 ⇒ 定位脉冲同判例清空（旧格坐标失效）。
    this.clearLocatePulse();
    // `[WXG-T-1359]` 换关 / 重试 ⇒ 开局轻飘小标一并清空（由装配侧按新局重新武装）。
    this.clearOpeningTag();
    // `[WXG-T-1349]` 换关 / 重试 ⇒ 单色齐备烫环与收官音阶偏移一并归零（⛔ 跨关串档）。
    this._colorCompleteRingElapsedMs = -1;
    this._colorCompleteRingRow = -1;
    this._colorCompleteRingCol = -1;
    this._colorCompleteRingColorIdx = 0;
    this._endgameAudioOffset = 0;
    // `[WXG-T-1285 · spec §3.4]` 换关 / 重试 ⇒ 冲击环池 / 批量脉冲 / 邻珠涟漪 /
    // `lastWrong` 记忆全部清零（旧格坐标失效，⛔ 渗入新盘）。
    for (let i = 0; i < this._impacts.length; i++) this._impacts[i]!.active = false;
    this._batchPulseElapsedMs = -1;
    this._batchPulseTier = 0;
    this._rippleElapsedMs = -1;
    this._rippleCenterRow = -1;
    this._rippleCenterCol = -1;
    this._lastWrongRow = -1;
    this._lastWrongCol = -1;
    // [WXG-T-1286 · spec §3.4] 换关 / 重试 ⇒ 工艺飘字池与续连微脉冲全部清零（旧格坐标失效）。
    for (let i = 0; i < this._comboToasts.length; i++) this._comboToasts[i]!.active = false;
    this._comboPulseElapsedMs = -1;
    this._comboPulseTier = 0;
    this._comboPulseRow = -1;
    this._comboPulseCol = -1;
    // `[WXG-T-1291 · spec §3.4]` 飞钟池与胶囊弹跳随换关 / 重试清零（旧格坐标与旧加时不得渗入新盘）。
    for (let i = 0; i < this._timeFlies.length; i++) this._timeFlies[i]!.active = false;
    this._timerBounceElapsedMs = -1;
    // `[WXG-T-1294 · spec §3.3]` 进关卷帘 / 取消缓落 / 托盘抽屉展开随换关 / 重试清零。
    this._resetTransitionPolish();
  }

  /**
   * `[WXG-T-1154 · P1-6]` 进入 `level-clear` 时作废单色让位门：末珠同帧齐色的
   * `combo_t3` 和弦与 medium 触觉不得泄漏到通关面板期。
   */
  clearColorWavePending(): void {
    this._colorWavePendingIdx = 0;
  }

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
        // [WXG-T-1194 · v2.17] 非末拍抽稀（与 flight 路径同口径）：70ms 地板 ∨
        // 本批已发拍数 ≥ `AUDIO_PLACE_BATCH_MAX_BEATS - 1` ⇒ 跳过（末拍强制放行）；
        // 实际发声时刻写 `_flightBeatAtMs`（全局一地板，与 scheduler 限流双保险）。
        const maxOrder = glfx.count - 1;
        // [WXG-T-1286 · v2.24] 抽稀门同 flight 路径改自适应档（批大小 = 队列登记颗数）。
        const cadence = placeCadenceForBatch(glfx.count);
        while (glfx.beats < glfx.count && glfx.elapsedMs >= this._groupLandBeatMs(glfx.beats, maxOrder)) {
          const i = glfx.beats++;
          // [WXG-T-1149] 只抑制**该目标**已由飞行池接管的旧拍；并发飞行不得吞掉其他旧队列目标。
          if (!glfx.flightOwned[i]) {
            const last = i === maxOrder;
            if (
              last ||
              (this._pulseClock - this._flightBeatAtMs >= cadence.minIntervalSec * 1000 &&
                i < cadence.maxBeats - 1)
            ) {
              this._flightBeatAtMs = this._pulseClock;
              this._host.placeBeat?.(this._placeBeatRate(i), i % 2 === 0 || i === maxOrder, last, i);
            }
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

  /**
   * 其余表现计时的统一推进（`_update` 中面板动画之后）。顺序即原序：连击 → 脉冲时钟 → 抬起斜坡 →
   * wrong → place → denied → 扫光 → 彩带 → 单色波浪 → 轻提示。
   * `solverBusy`：解环器队列是否在播（单色让位门的第三通道；调用方在本帧 `_stepSolverFx` 之后传入）。
   */
  stepPresentation(dt: number, solverBusy: boolean): void {
    // 飞行推进入口唯一：生产 update 每帧调用本方法一次，PLAYING / LEVEL_CLEAR / PAUSED 同速。
    this._stepFlights(dt);
    // 旧 groupLand/trayLand 队列在离场时作废，避免其冻结的 elapsed 在飞行结束后重新遮住目标。
    if (!this._host.playing) {
      this._groupLandFx = null;
      this._trayLandFx = null;
      this._batchOpenForGroup = false; // [WXG-T-1166] 队列作废 ⇒ 批旗同步复位
    }
    this._stepCombo(dt);
    this._pulseClock += Math.max(0, dt) * 1000; // 循环脉冲基准（同判例不冻结）
    // §5 抬起斜坡：上限钳在 SELECT_LIFT_MS，不等“满了还累”造成无界计数。
    this._liftElapsedMs = Math.min(SELECT_LIFT_MS, this._liftElapsedMs + Math.max(0, dt) * 1000);
    // [WXG-T-1146] Focus Dim 斜坡：同判例钳上限（120ms 到位后不无界累加）。
    this._dimElapsedMs = Math.min(FOCUS_DIM_MS, this._dimElapsedMs + Math.max(0, dt) * 1000);
    this._stepWrong(dt);
    this._stepPlace(dt);
    this._stepDenied(dt);
    this._stepSweep(dt);
    this._stepPowerupFx(dt);
    this._stepConfetti(dt);
    this._stepColorWave(dt, solverBusy);
    this._stepTapHint(dt);
    // [WXG-T-1151 · TODO-FLOW-05 DEC-1] 满槽告警 / 直填引导：定长计时到点自清（标量零分配）。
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
    // [WXG-T-1205] 定位脉冲：离开 playing 即清空；playing 内 `LOCATE_PULSE_MS` 到点自清。
    // [WXG-T-1349 · spec §3.5] 收拢后接 `LOCATE_HOLD_MS` 驻留段（同一计时腿；任意有效
    // 操作由调用侧 `clearLocateHold` 清零），驻留到点自然归 -1。标量零分配。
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
        if (this._locatePulseElapsedMs >= totalMs) this.clearLocatePulse();
      }
      if (this._openingTagElapsedMs >= 0) {
        this._openingTagElapsedMs += Math.max(0, dt) * 1000;
        if (this._openingTagElapsedMs >= OPENING_TAG_MS) this.clearOpeningTag();
      }
    }
    // `[WXG-T-1349 · spec §3.5]` 单色齐备烫环：`COLOR_COMPLETE_RING_MS` 定长自清（同直填引导判例）。
    if (this._colorCompleteRingElapsedMs >= 0) {
      this._colorCompleteRingElapsedMs += Math.max(0, dt) * 1000;
      if (this._colorCompleteRingElapsedMs >= COLOR_COMPLETE_RING_MS) {
        this._colorCompleteRingElapsedMs = -1;
        this._colorCompleteRingRow = -1;
        this._colorCompleteRingCol = -1;
        this._colorCompleteRingColorIdx = 0;
      }
    }
    // `[WXG-T-1285 · spec §3.4]` 冲击环池 / 批量脉冲 / 邻珠涟漪：与 wrong/place/denied
    // 同判例的定长标量推进，到点自清（零残留）。
    const impactStepMs = Math.max(0, dt) * 1000;
    this._stepImpacts(impactStepMs);
    this._stepBatchPulse(impactStepMs);
    this._stepRipple(impactStepMs);
    // [WXG-T-1286 · spec §3.4] 工艺飘字池 / 续连微脉冲：定长槽推进，到点自清（零残留）。
    this._stepComboToasts(impactStepMs);
    this._stepComboPulse(impactStepMs);
    // `[WXG-T-1291 · spec §3.4]` 通用 +Xs 飞钟池 → 到点触发倒计时胶囊弹跳（定长标量，到点自清）。
    this._stepTimeFlies(impactStepMs);
    this._stepTimerBounce(impactStepMs);
    // `[WXG-T-1294 · spec §3.3]` 包 D2 三项呈现计时（进关卷帘 / 取消缓落 / 托盘抽屉）：到点归 -1 自清。
    if (this._curtainElapsedMs >= 0) {
      const curtainStepMs = impactStepMs < LEVEL_ENTER_CURTAIN_STEP_CAP_MS ? impactStepMs : LEVEL_ENTER_CURTAIN_STEP_CAP_MS;
      this._curtainElapsedMs += curtainStepMs;
      if (this._curtainElapsedMs >= LEVEL_ENTER_CURTAIN_HOLD_MS + LEVEL_ENTER_CURTAIN_MS) this._curtainElapsedMs = -1;
    }
    if (this._deselectDropElapsedMs >= 0) {
      this._deselectDropElapsedMs += impactStepMs;
      if (this._deselectDropElapsedMs >= DESELECT_DROP_MS) {
        this._deselectDropElapsedMs = -1;
        this._deselectDropKind = 0;
        this._deselectDropRow = -1;
        this._deselectDropCol = -1;
        this._deselectDropSlot = -1;
        this._deselectDropStartLift = 0;
      }
    }
    if (this._trayExpandElapsedMs >= 0) {
      this._trayExpandElapsedMs += impactStepMs;
      if (this._trayExpandElapsedMs >= TRAY_EXPAND_MS) {
        this._trayExpandElapsedMs = -1;
        this._trayExpandFromRows = 0;
      }
    }
  }
  // #endregion

  // #region write-snapshot 快照写出
  /**
   * 写入快照（表现层投影：只给单调进度 / 格坐标 / 定长槽，曲线与几何在 view 侧推导，L5）。
   * 不写 `failHint` / 解环器 / 面板 / 引导——那些归 BeadsGame。
   */
  writeSnapshot(s: SnapshotFx): void {
    // S7 连击特效（§2.5）：形态 + 播放进度 + 锚点一起进快照。
    s.comboVfxKind = this._comboVfx ? this._comboVfx.spec.kind : '';
    s.comboVfxProgress = this._comboVfx
      ? comboVfxProgress(this._comboVfx.elapsedMs, this._comboVfx.spec.durationMs)
      : 0;
    s.comboVfxRow = this._comboVfx ? this._comboVfx.row : -1;
    s.comboVfxCol = this._comboVfx ? this._comboVfx.col : -1;

    // GAP-04/03/10 反馈态相位（WXG-T-087）：表现时钟 + wrong 进度 + 落座进度。
    s.pulseClock = this._pulseClock;
    const wfx = this._wrongFx;
    s.wrongRow = wfx ? wfx.row : -1;
    s.wrongCol = wfx ? wfx.col : -1;
    s.wrongProgress = wfx ? Math.min(1, wfx.elapsedMs / WRONG_FX_MS) : 0;
    const pfx = this._placeFx;
    s.placeRow = pfx ? pfx.row : -1;
    s.placeCol = pfx ? pfx.col : -1;
    s.placeProgress = pfx ? Math.min(1, pfx.elapsedMs / FILL_POP_MS) : 0;
    // §5 抬起斜坡**进格量**（0→1，未缓动）；D1 与 ease 由 view 侧施。
    s.liftProgress = Math.min(1, this._liftElapsedMs / SELECT_LIFT_MS);
    // [WXG-T-1146] Focus Dim 进格量（混色比例与 D1 由 view 侧施，L5）。
    s.focusDimProgress = Math.min(1, this._dimElapsedMs / FOCUS_DIM_MS);
    // [T-244 九批] 托盘进珠快照（多槽队列）。⛔ 无动画时写共享空数组，不逐帧新建 `[]`。
    s.trayLandSlots = this._trayLandFx ? this._trayLandFx.slots : NO_TRAY_LAND_SLOTS;
    s.trayLandSteps = this._trayLandFx ? this._trayLandFx.steps : NO_TRAY_LAND_STEPS;
    s.trayLandCount = this._trayLandFx ? this._trayLandFx.slots.length : 0;
    s.trayLandElapsedMs = this._trayLandFx ? this._trayLandFx.elapsedMs : 0;
    // [WXG-T-1149] 飞行池：定长槽逐帧只写值；空槽写 0/-1，静态默认帧零残留。
    let flightCount = 0;
    for (let i = 0; i < this._flights.length; i++) {
      const f = this._flights[i]!;
      if (f.active) flightCount++;
      s.flightKinds[i] = f.active ? f.kind : 0;
      s.flightFromRows[i] = f.active ? f.fromRow : -1;
      s.flightFromCols[i] = f.active ? f.fromCol : -1;
      s.flightToRows[i] = f.active ? f.toRow : -1;
      s.flightToCols[i] = f.active ? f.toCol : -1;
      s.flightSlots[i] = f.active ? f.slot : -1;
      s.flightColors[i] = f.active ? f.colorIdx : 0;
      s.flightProgress[i] = f.active
        ? f.popMs > 0
          ? 1
          : Math.min(1, Math.max(0, (f.elapsedMs - f.delayMs) / f.durationMs))
        : 0;
      s.flightPopProgress[i] = f.active && f.popMs > 0 ? Math.min(1, f.popMs / FILL_POP_MS) : 0;
    }
    s.flightCount = flightCount;
    // G7 轻压：仅在播槽可见（120ms 后零残留）。
    let deniedActive = 0;
    for (let i = 0; i < DENIED_MAX_CELLS; i++) {
      const dfx = this._deniedFx[i]!;
      const active = dfx.row >= 0 && dfx.elapsedMs < DENIED_PRESS_MS;
      s.deniedRows[i] = active ? dfx.row : -1;
      s.deniedCols[i] = active ? dfx.col : -1;
      s.deniedProgress[i] = active ? Math.min(1, dfx.elapsedMs / DENIED_PRESS_MS) : 0;
      if (active) deniedActive++;
    }
    s.deniedCount = deniedActive;
    // [T-244] 组落座表现队列。
    const glfx = this._groupLandFx;
    s.groupLandCount = glfx ? glfx.count : 0;
    s.groupLandElapsedMs = glfx ? glfx.elapsedMs : 0;
    for (let i = 0; i < s.groupLandRows.length; i++) {
      s.groupLandRows[i] = glfx && i < glfx.count ? glfx.rows[i]! : -1;
      s.groupLandCols[i] = glfx && i < glfx.count ? glfx.cols[i]! : -1;
      s.groupLandSteps[i] = glfx && i < glfx.count ? glfx.steps[i]! : -1;
    }
    // G3 扫光 / G6 彩带 / G4 波浪：各一条单调进度。
    s.sweepProgress = this._sweepElapsedMs < 0 ? 0 : Math.min(1, this._sweepElapsedMs / SWEEP_MS);
    s.confettiProgress =
      this._confettiElapsedMs < 0 ? 0 : Math.min(1, this._confettiElapsedMs / CONFETTI_MS);
    // [WXG-T-1164] 分母 = 当前激活窗长（正常 1400 / D1 400，与 `_waveTotalMs()` 同式，
    // 视图侧 `ironFinaleEnvelope` 的乘数必须同值 ⇒ 否则包络被加速或截尾）。
    s.waveProgress =
      this._waveElapsedMs < 0 ? 0 : Math.min(1, this._waveElapsedMs / this._waveTotalMs());
    s.ironFused = this._ironFused;
    // `[WXG-T-1290 · spec §3.4]` 三道具演出（包 C）写面：种类 + 0–1 进度 + 锚点（solverPowerupKind 由 solverFx 侧投）。
    s.powerupFxKind = this._powerupFxKind;
    s.powerupFxProgress =
      this._powerupFxElapsedMs < 0 || this._powerupFxDurationMs <= 0
        ? 0
        : Math.min(1, this._powerupFxElapsedMs / this._powerupFxDurationMs);
    s.powerupIronRow = this._powerupIronRow;
    s.powerupIronCol = this._powerupIronCol;
    s.powerupIronRows = this._powerupIronRows;
    s.powerupIronCols = this._powerupIronCols;
    s.powerupBrushFromSlot = this._powerupBrushFromSlot;
    s.powerupBrushToRow = this._powerupBrushToRow;
    s.powerupBrushToCol = this._powerupBrushToCol;
    // [T-244 十六批] 单色对齐波浪：分母 = `_colorWaveTotalMs()`（与通道同长，见其头注）。
    s.colorWaveProgress =
      this._colorWaveElapsedMs < 0
        ? 0
        : Math.min(1, this._colorWaveElapsedMs / this._colorWaveTotalMs());
    s.colorWaveColorIdx = this._colorWaveIdx;
    // [T-244 十八批] 表达档与常驻锁定态。
    s.colorCueMode = this._colorCue;
    s.colorLockedMask = this._colorLockMask;
    // BD-16/BD-15 轻提示：只给文本与锚点格（无进度曲线）。
    const th = this._tapHint;
    s.tapHintText = th ? th.text : '';
    s.tapHintRow = th ? th.row : -1;
    s.tapHintCol = th ? th.col : -1;
    s.tapHintAnchor = th ? th.anchor : 'cell';
    // [WXG-T-1151 · TODO-FLOW-05 DEC-1] 满槽呼吸告警进度（非告警期恒 0 ⇒ 静态默认帧零图元）。
    s.trayFullAlertProgress = this.trayFullAlertProgress;
    // [WXG-T-1205] 定位脉冲（非激活期恒 -1/-1/0/0 ⇒ 静态默认帧零漂移）。
    // `[WXG-T-1349 · spec §3.4]` 驻留期（elapsed ≥ `LOCATE_PULSE_MS`）收拢读数钳 1 保持
    // 末帧姿态；新四字段默认帧写中性值（0/0/0/-1/-1/0/0）零漂移。
    const lpActive = this._locatePulseElapsedMs >= 0;
    s.locatePulseRow = lpActive ? this._locatePulseRow : -1;
    s.locatePulseCol = lpActive ? this._locatePulseCol : -1;
    s.locatePulseColorIdx = lpActive ? this._locatePulseColorIdx : 0;
    s.locatePulseSource = lpActive ? this._locatePulseSource : 0;
    s.locatePulseKind = lpActive ? this._locatePulseKind : 0;
    // `[WXG-T-1359 · spec §2.2]` 主动寻珠（`source === 1`）独立 1500ms 三拍时间轴：
    // 0–120 起拍无暗罩；120–780 夹心环收拢（progress 0→1）；780–1500 驻留锁框（hold 0→1）。
    const lpActiveSource = lpActive && this._locatePulseSource === 1;
    if (lpActiveSource) {
      const elapsed = this._locatePulseElapsedMs;
      s.locatePulseProgress = elapsed < LOCATE_ACTIVE_CUTOUT_START_MS
        ? 0
        : Math.min(
            1,
            (elapsed - LOCATE_ACTIVE_CUTOUT_START_MS)
              / (LOCATE_ACTIVE_CUTOUT_END_MS - LOCATE_ACTIVE_CUTOUT_START_MS),
          );
      s.locateHoldProgress = elapsed >= LOCATE_ACTIVE_HOLD_START_MS
        ? Math.min(
            1,
            (elapsed - LOCATE_ACTIVE_HOLD_START_MS)
              / (LOCATE_ACTIVE_TOTAL_MS - LOCATE_ACTIVE_HOLD_START_MS),
          )
        : 0;
      s.locateActiveElapsedMs = elapsed;
      s.locateFireflyOriginX = this._locateFireflyOriginX;
      s.locateFireflyOriginY = this._locateFireflyOriginY;
    } else {
      s.locatePulseProgress = lpActive
        ? Math.min(1, this._locatePulseElapsedMs / LOCATE_PULSE_MS)
        : 0;
      s.locateHoldProgress = lpActive && this._locatePulseElapsedMs >= LOCATE_PULSE_MS
        ? Math.min(1, (this._locatePulseElapsedMs - LOCATE_PULSE_MS) / LOCATE_HOLD_MS)
        : 0;
      s.locateActiveElapsedMs = 0;
      s.locateFireflyOriginX = 0;
      s.locateFireflyOriginY = 0;
    }
    // `[WXG-T-1359 · spec §2.2]` 开局轻飘暖木小标（非激活期恒 0 / '' ⇒ 默认帧零图元）。
    const otActive = this._openingTagElapsedMs >= 0;
    s.openingTagProgress = otActive
      ? Math.min(1, this._openingTagElapsedMs / OPENING_TAG_MS)
      : 0;
    s.openingTagText = otActive ? this._openingTagText : '';
    const ccActive = this._colorCompleteRingElapsedMs >= 0;
    s.colorCompleteRingRow = ccActive ? this._colorCompleteRingRow : -1;
    s.colorCompleteRingCol = ccActive ? this._colorCompleteRingCol : -1;
    s.colorCompleteRingColorIdx = ccActive ? this._colorCompleteRingColorIdx : 0;
    s.colorCompleteRingProgress = ccActive
        ? Math.min(1, this._colorCompleteRingElapsedMs / COLOR_COMPLETE_RING_MS)
        : 0;
    // `[WXG-T-1285 · spec §3.4]` 冲击环池逐槽写值（定长 16；空槽 -1/0 ⇒ 静态默认帧零漂移）。
    let impactActive = 0;
    for (let i = 0; i < this._impacts.length; i++) {
      const slot = this._impacts[i]!;
      const live = slot.active && slot.elapsedMs < IMPACT_RING_MS;
      s.impactRows[i] = live ? slot.row : -1;
      s.impactCols[i] = live ? slot.col : -1;
      s.impactColors[i] = live ? slot.colorIdx : 0;
      s.impactProgress[i] = live ? Math.min(1, slot.elapsedMs / IMPACT_RING_MS) : 0;
      s.impactTiers[i] = live ? slot.tier : 0;
      if (live) impactActive++;
    }
    s.impactCount = impactActive;
    // 整盘零位移轻缩脉冲（非激活期恒 0/0）。
    const pulseActive = this._batchPulseElapsedMs >= 0;
    const pulseTotal = this._batchPulseTier >= 2 ? BATCH_PULSE_BIG_MS : BATCH_PULSE_MED_MS;
    s.batchPulseProgress = pulseActive ? Math.min(1, this._batchPulseElapsedMs / pulseTotal) : 0;
    s.batchPulseTier = pulseActive ? this._batchPulseTier : 0;
    // 邻珠 1 圈涟漪（非激活期恒 -1/-1/-1）。
    s.rippleCenterRow = this._rippleElapsedMs >= 0 ? this._rippleCenterRow : -1;
    s.rippleCenterCol = this._rippleElapsedMs >= 0 ? this._rippleCenterCol : -1;
    s.rippleElapsedMs = this._rippleElapsedMs;
    // [WXG-T-1286 · spec §3.4] 工艺飘字池：活跃槽紧凑前置写入（播完自清 ⇒ 静态默认帧零漂移）。
    let toastActive = 0;
    for (let i = 0; i < this._comboToasts.length; i++) {
      const t = this._comboToasts[i]!;
      const live = t.active && t.elapsedMs < this._comboToastTotalMs(t.tier);
      if (live) {
        s.comboToastStreaks[toastActive] = t.streak;
        s.comboToastTiers[toastActive] = t.tier;
        s.comboToastRows[toastActive] = t.row;
        s.comboToastCols[toastActive] = t.col;
        s.comboToastProgress[toastActive] = Math.min(1, t.elapsedMs / this._comboToastTotalMs(t.tier));
        s.comboToastPoints[toastActive] = t.points;
        toastActive++;
      }
    }
    // [T-Fix-01 · 一轮盲审 P1] 非活跃尾槽显式归零（对齐 `impactRows` 零残留口径）：
    // 池紧凑前置后，尾槽残留上一轮 streak/row 读数会被 K-245 数组别名放大成脏数据。
    for (let i = toastActive; i < this._comboToasts.length; i++) {
      s.comboToastStreaks[i] = 0;
      s.comboToastTiers[i] = 0;
      s.comboToastRows[i] = -1;
      s.comboToastCols[i] = -1;
      s.comboToastProgress[i] = 0;
      s.comboToastPoints[i] = 0;
    }
    s.comboToastCount = toastActive;
    // 高档续连微脉冲单槽（非激活期恒 0/0/-1/-1）。
    const pulseLive = this._comboPulseElapsedMs >= 0 && this._comboPulseElapsedMs < COMBO_PULSE_MS;
    s.comboPulseProgress = pulseLive ? Math.min(1, this._comboPulseElapsedMs / COMBO_PULSE_MS) : 0;
    s.comboPulseTier = pulseLive ? this._comboPulseTier : 0;
    s.comboPulseRow = pulseLive ? this._comboPulseRow : -1;
    s.comboPulseCol = pulseLive ? this._comboPulseCol : -1;
    // `[WXG-T-1291 · spec §3.4]` 通用 +Xs 飞钟池：活跃槽紧凑前置，尾槽归零（静态默认帧零漂移）。
    let flyActive = 0;
    for (let i = 0; i < this._timeFlies.length; i++) {
      const f = this._timeFlies[i]!;
      const live = f.active && f.elapsedMs < TIME_FLY_MS;
      if (live) {
        s.timeFlySeconds[flyActive] = f.seconds;
        s.timeFlyReason[flyActive] = f.reason;
        s.timeFlyRows[flyActive] = f.row;
        s.timeFlyCols[flyActive] = f.col;
        s.timeFlyProgress[flyActive] = Math.min(1, f.elapsedMs / TIME_FLY_MS);
        flyActive++;
      }
    }
    for (let i = flyActive; i < this._timeFlies.length; i++) {
      s.timeFlySeconds[i] = 0;
      s.timeFlyReason[i] = 0;
      s.timeFlyRows[i] = -1;
      s.timeFlyCols[i] = -1;
      s.timeFlyProgress[i] = 0;
    }
    s.timeFlyCount = flyActive;
    // 倒计时胶囊弹跳进度（0 = 未弹跳 ⇒ 静态默认帧零形变；到点归 -1）。
    s.timerBounceProgress =
      this._timerBounceElapsedMs < 0 ? 0 : Math.min(1, this._timerBounceElapsedMs / TIMER_BOUNCE_MS);
    // `[WXG-T-1294 · spec §3.3]` 包 D2 三项呈现投影（非激活期中性值 ⇒ 静态默认帧零图元零漂移；
    // 曲线与几何在 view 侧推导，L5；`reduceMotion` 直接退化归 0）。
    const reduceMotion = this._host.reduceMotion === true;
    if (reduceMotion || this._curtainElapsedMs < 0) {
      s.curtainProgress = 0;
    } else if (this._curtainElapsedMs <= LEVEL_ENTER_CURTAIN_HOLD_MS) {
      // 首帧及闭幕驻留期内保持极小正值，确保 drawLevelEnterCurtain 立即绘制完全合拢的幕布。
      s.curtainProgress = 1e-4;
    } else {
      const openElapsed = this._curtainElapsedMs - LEVEL_ENTER_CURTAIN_HOLD_MS;
      s.curtainProgress = Math.min(1, Math.max(1e-4, openElapsed / LEVEL_ENTER_CURTAIN_MS));
    }
    const dropLive =
      !reduceMotion && this._deselectDropElapsedMs >= 0 && this._deselectDropElapsedMs < DESELECT_DROP_MS;
    s.deselectDropKind = dropLive ? this._deselectDropKind : 0;
    s.deselectDropRow = dropLive && this._deselectDropKind === 1 ? this._deselectDropRow : -1;
    s.deselectDropCol = dropLive && this._deselectDropKind === 1 ? this._deselectDropCol : -1;
    s.deselectDropSlot = dropLive && this._deselectDropKind === 2 ? this._deselectDropSlot : -1;
    let dropLift = 0;
    if (dropLive && this._deselectDropStartLift > 0) {
      const t = Math.min(1, this._deselectDropElapsedMs / DESELECT_DROP_MS);
      const start =
        this._deselectDropStartLift < 0 ? 0 : this._deselectDropStartLift > 1 ? 1 : this._deselectDropStartLift;
      const u = 1 - t;
      dropLift = start * u * u;
    }
    s.deselectDropLift = dropLift;
    s.trayExpandProgress =
      reduceMotion || this._trayExpandElapsedMs < 0
        ? 0
        : Math.min(1, this._trayExpandElapsedMs / TRAY_EXPAND_MS);
    s.trayExpandFromRows =
      reduceMotion || this._trayExpandElapsedMs < 0 ? 0 : this._trayExpandFromRows;
  }
  // #endregion

  // #region private-step-internals 私有推进内务
  // ─────────────────────────────────────────────── 推进（私有）

  private _beginWave(): void {
    this._wavePending = false;
    this._waveElapsedMs = 0;
    // [WXG-T-1164] 点火门释放帧 ⇒ 段1 相机复位补间起播（与音/光同帧，K-052 判例）。
    this._host.onWaveBegin?.();
  }

  private _hasLegacyGroupBusy(): boolean {
    const fx = this._groupLandFx;
    if (!fx) return false;
    for (let i = 0; i < fx.count; i++) {
      if (!fx.flightOwned[i]) return true;
    }
    return false;
  }

  private _hasFlyingFlights(): boolean {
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
  private _hasPlacementFlights(): boolean {
    for (let i = 0; i < this._flights.length; i++) {
      const f = this._flights[i]!;
      if (f.active && f.popMs < 0 && f.kind !== FLIGHT_KIND_BOARD_TO_TRAY) return true;
    }
    return false;
  }

  private _stepFlights(dt: number): void {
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
          this._registerFlightImpact(f.toRow, f.toCol, f.colorIdx, f.lastInBatch, f.batchSize);
          // [WXG-T-1286 · spec §3.3] 末珠真实触底帧**同帧**引爆待点火动作拍连击
          //（`_fireFlightBeat` / `_registerFlightImpact` 之后同拍；K-052 触底时刻属玩法时序）。
          if (f.lastInBatch) this._host.onPlaceBatchLanded?.(f.batchId, f.toRow, f.toCol);
        } else {
          // `[WXG-T-1290 · spec §3.3]` 取回（`BOARD_TO_TRAY`）触底帧 ⇒ 触槽拍（与落子音阶硬隔离）。
          this._fireTrayLandBeat(f.order, f.lastInBatch, f.batchSize);
        }
      }
      f.popMs = Math.max(0, localMs - f.durationMs);
      if (f.popMs >= FILL_POP_MS) f.active = false;
    }
  }

  private _fireFlightBeat(f: FlightSlot): void {
    this._fireFlightBeatAt(f.batchId, f.batchBase, f.order, f.lastInBatch, f.batchSize);
  }

  /**
   * `[WXG-T-1290 · spec §3.3]` 取回触槽拍（`sfx_tray_land`）—— 与落子音阶通道**硬隔离**
   *（⛔ 不读不写 `_beatCursor*` / `_placeScaleBase` / `_flightBeatAtMs` / `groupLanding` /
   * `onPlaceBatchLanded`）：
   *  · `batchSize < AUDIO_TRAY_LAND_DUAL_MIN_COUNT`（1–2 颗）⇒ 仅末珠奏 1 声 `trayLandBeat(true)`；
   *  · `batchSize >= AUDIO_TRAY_LAND_DUAL_MIN_COUNT`（≥3 颗）⇒ 首颗 `trayLandBeat(false)` 记时基，
   *    末颗仅当距首颗 ≥ `AUDIO_TRAY_LAND_MIN_INTERVAL` 时补 `trayLandBeat(true)`（`reduceMotion`
   *    同帧齐落 ⇒ 40ms 地板自动去重为恰 1 声，零同帧双响）。
   * 热路径零分配、零 `Math.random()`。
   */
  private _fireTrayLandBeat(order: number, lastInBatch: boolean, batchSize: number): void {
    if (batchSize < AUDIO_TRAY_LAND_DUAL_MIN_COUNT) {
      if (lastInBatch) this._host.trayLandBeat?.(true);
      return;
    }
    const now = this._pulseClock;
    if (order === 0 && !lastInBatch) {
      this._host.trayLandBeat?.(false);
      this._trayLandBeatAtMs = now;
      return;
    }
    if (lastInBatch && now - this._trayLandBeatAtMs >= AUDIO_TRAY_LAND_MIN_INTERVAL * 1000) {
      this._host.trayLandBeat?.(true);
      this._trayLandBeatAtMs = now;
    }
  }

  /**
   * `[WXG-T-1154 · P0-3]` 触底拍步进（恢复 FLOW-02 批次口径，⛔ 逐拍 +0.5 微音程已废）：
   *  · 同批逐拍索引 **+1** 爬升 `AUDIO_PLACE_PENTATONIC_RATES`（`samplePentatonicRate` 半档插值）；
   *  · 批起始基准 = `_claimFlightBatch` 领用时已定的 `batchBase`（连续窗内 +半档顺延、
   *    封顶 `AUDIO_PLACE_SCALE_BASE_MAX`、超窗阶梯静默回落，`[WXG-T-1166]` 单一真源
   *    `advancePlaceScaleBase`）；
   *  · `[WXG-T-1166]` 游标按批隔离（双槽）：并发 `< 200ms` 两批触底**互不串游标**；
   *  · [WXG-T-1194 · v2.17] 非末珠按 `AUDIO_PLACE_BEAT_MIN_INTERVAL × 1000`（70ms）地板
   *    **或** 本批已发拍数 `>= AUDIO_PLACE_BATCH_MAX_BEATS - 1`（=2）抽稀跳过——被抽稀的拍
   *    不推进音阶游标、不发 `placeBeat`（地板基准 = 上一记**实际发声**，全局一地板）；
   *  · `lastInBatch === true` 末珠拍**强制放行**（整批 ≤3 记且末音钉在末珠触底帧）。
   * `[WXG-T-1285 · spec §3.4]` `batchSize` 第 5 参（缺省 1 = 小批口径，兼容旧调用点）：
   * 透传 `_host.placeBeat`，由宿主 `hapticForBatchImpact` 驱动阶梯短震。
   */
  private _fireFlightBeatAt(batchId: number, batchBase: number, order: number, lastInBatch: boolean, batchSize = 1): void {
    const now = this._pulseClock;
    // 双槽游标定位：命中 ⇒ 沿槽步进；未命中 ⇒ 以本批 base 起步并覆盖较旧槽（id 小者）。
    let ord: number;
    let fired: number;
    if (batchId === this._beatCursorId0) {
      ord = this._beatCursorOrd0;
      fired = this._beatCount0;
    } else if (batchId === this._beatCursorId1) {
      ord = this._beatCursorOrd1;
      fired = this._beatCount1;
    } else {
      ord = batchBase;
      fired = 0; // 新批领用 ⇒ 已发拍计数清零（⛔ 上一批计数渗入）
      if (this._beatCursorId0 < this._beatCursorId1) {
        this._beatCursorId0 = batchId;
        this._beatCursorOrd0 = ord;
        this._beatCount0 = fired;
      } else {
        this._beatCursorId1 = batchId;
        this._beatCursorOrd1 = ord;
        this._beatCount1 = fired;
      }
    }
    // [WXG-T-1286 · v2.24] 抽稀门改**自适应**档（`placeCadenceForBatch` 预分配冻结对象）：
    // 非末拍按 `cadence.minIntervalSec` 地板 ∨ 本批已发拍数 `>= cadence.maxBeats - 1` ⇒ 跳过；
    // `lastInBatch` 末珠拍仍强制放行（`minInterval = 0` 精确卡末珠触底帧）。
    const cadence = placeCadenceForBatch(batchSize);
    if (
      !lastInBatch &&
      (now - this._flightBeatAtMs < cadence.minIntervalSec * 1000 ||
        fired >= cadence.maxBeats - 1)
    ) {
      return;
    }
    // `[WXG-T-1349 · spec §3.5]` 收官期基调 +1 档（偏移由宿主 `setEndgameAudio` 维护；
    // 越界仍由 `samplePentatonicRate` 钳数组尾档）。
    const rate = samplePentatonicRate(ord + this._endgameAudioOffset);
    const nextOrd = Math.min(ord + 1, AUDIO_PLACE_PENTATONIC_RATES.length - 1);
    if (batchId === this._beatCursorId0) {
      this._beatCursorOrd0 = nextOrd;
      this._beatCount0 = fired + 1;
    } else {
      this._beatCursorOrd1 = nextOrd;
      this._beatCount1 = fired + 1;
    }
    this._flightBeatAtMs = now;
    this._host.placeBeat?.(rate, order === 0 || order % 2 === 0 || lastInBatch, lastInBatch, order, batchSize);
  }

  private _stepCombo(dt: number): void {
    const vfx = this._comboVfx;
    if (!vfx) return;
    vfx.elapsedMs += Math.max(0, dt) * 1000;
    if (vfx.elapsedMs >= vfx.spec.durationMs) this._comboVfx = null;
  }

  private _stepWrong(dt: number): void {
    const fx = this._wrongFx;
    if (!fx) return;
    fx.elapsedMs += Math.max(0, dt) * 1000;
    if (fx.elapsedMs >= WRONG_FX_MS) this._wrongFx = null;
  }

  private _stepPlace(dt: number): void {
    const fx = this._placeFx;
    if (!fx) return;
    fx.elapsedMs += Math.max(0, dt) * 1000;
    if (fx.elapsedMs >= FILL_POP_MS) this._placeFx = null;
  }

  /** 只推进在播槽；播完**不清 row/col**（同格门死窗记忆，零残留由快照的在播过滤保证）。 */
  private _stepDenied(dt: number): void {
    const step = Math.max(0, dt) * 1000;
    if (step === 0) return;
    const slots = this._deniedFx;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]!;
      if (s.row >= 0 && s.elapsedMs < DENIED_PRESS_MS) s.elapsedMs += step;
    }
  }

  // ───────────────────────────── [WXG-T-1285 · spec §3.4] 冲击池 / 脉冲 / 涟漪 ─────────────────────────────

  /**
   * 冲击环登记（零分配）：优先取空槽；全槽在播 ⇒ 覆写 `elapsedMs` 最大者（最老槽，
   * spec §6 Scenario 5「覆盖最老槽不越界」）。
   */
  private _registerImpact(row: number, col: number, colorIdx: number, tier: number): void {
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
  private _registerFlightImpact(row: number, col: number, colorIdx: number, lastInBatch: boolean, batchSize: number): void {
    const n = Number.isFinite(batchSize) ? Math.max(1, batchSize) : 1;
    const tier = lastInBatch ? (n >= IMPACT_TIER_BIG_MIN ? 2 : n >= IMPACT_TIER_MED_MIN ? 1 : 0) : 0;
    this._registerImpact(row, col, colorIdx, tier);
    if (lastInBatch && n >= IMPACT_TIER_MED_MIN) this._armBatchPulse(tier);
    if (lastInBatch && n >= IMPACT_TIER_BIG_MIN) this._armNeighborRipple(row, col);
  }

  /** 整盘轻缩脉冲起播：在播高档不被低档/同档覆盖（spec §3.4「高档覆盖低档，不降档」）。 */
  private _armBatchPulse(tier: number): void {
    if (this._batchPulseElapsedMs >= 0 && tier <= this._batchPulseTier) return;
    this._batchPulseElapsedMs = 0;
    this._batchPulseTier = tier;
  }

  /** 邻珠 1 圈涟漪起播：中心 = 末珠触底格、`elapsedMs = 0`（渲染侧 30ms 延迟窗后单峰轻弹）。 */
  private _armNeighborRipple(row: number, col: number): void {
    this._rippleElapsedMs = 0;
    this._rippleCenterRow = row;
    this._rippleCenterCol = col;
  }

  private _stepImpacts(stepMs: number): void {
    if (stepMs <= 0) return;
    for (let i = 0; i < this._impacts.length; i++) {
      const s = this._impacts[i]!;
      if (!s.active) continue;
      s.elapsedMs += stepMs;
      if (s.elapsedMs >= IMPACT_RING_MS) s.active = false;
    }
  }

  private _stepBatchPulse(stepMs: number): void {
    if (this._batchPulseElapsedMs < 0 || stepMs <= 0) return;
    this._batchPulseElapsedMs += stepMs;
    const total = this._batchPulseTier >= 2 ? BATCH_PULSE_BIG_MS : BATCH_PULSE_MED_MS;
    if (this._batchPulseElapsedMs >= total) {
      this._batchPulseElapsedMs = -1;
      this._batchPulseTier = 0;
    }
  }

  private _stepRipple(stepMs: number): void {
    if (this._rippleElapsedMs < 0 || stepMs <= 0) return;
    this._rippleElapsedMs += stepMs;
    if (this._rippleElapsedMs >= NEIGHBOR_RIPPLE_DELAY_MS + NEIGHBOR_RIPPLE_MS) {
      this._rippleElapsedMs = -1;
      this._rippleCenterRow = -1;
      this._rippleCenterCol = -1;
    }
  }

  /** [WXG-T-1286 · spec §3.4] 工艺飘字池推进：各槽独立计时，按 tier 派生时长到点自清。 */
  private _stepComboToasts(stepMs: number): void {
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
  private _stepComboPulse(stepMs: number): void {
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
  private _stepTimeFlies(stepMs: number): void {
    if (stepMs <= 0) return;
    let arrived = false;
    for (let i = 0; i < this._timeFlies.length; i++) {
      const f = this._timeFlies[i]!;
      if (!f.active) continue;
      f.elapsedMs += stepMs;
      if (f.elapsedMs >= TIME_FLY_MS) {
        f.active = false;
        this._timerBounceElapsedMs = 0;
        arrived = true;
      }
    }
    // 同帧多枚到达只广播一次（音频预算同帧守卫口径）。
    if (arrived) this._host.onTimeBonusFlyArrived?.();
  }

  /** `[WXG-T-1291 · spec §3.4]` 计时胶囊弹跳推进：`TIMER_BOUNCE_MS` 到点归 `-1`（零残留）。 */
  private _stepTimerBounce(stepMs: number): void {
    if (this._timerBounceElapsedMs < 0 || stepMs <= 0) return;
    this._timerBounceElapsedMs += stepMs;
    if (this._timerBounceElapsedMs >= TIMER_BOUNCE_MS) this._timerBounceElapsedMs = -1;
  }

  private _stepSweep(dt: number): void {
    if (this._sweepElapsedMs < 0) return;
    this._sweepElapsedMs += Math.max(0, dt) * 1000;
    if (this._sweepElapsedMs >= SWEEP_MS) this._sweepElapsedMs = -1;
  }

  /** `[WXG-T-1290 · spec §3.4]` 三道具演出定长标量推进，到点全字段清零（防跨道具串档）。 */
  private _stepPowerupFx(dt: number): void {
    if (this._powerupFxElapsedMs < 0) return;
    this._powerupFxElapsedMs += Math.max(0, dt) * 1000;
    if (this._powerupFxDurationMs > 0 && this._powerupFxElapsedMs < this._powerupFxDurationMs) return;
    this._powerupFxKind = '';
    this._powerupFxElapsedMs = -1;
    this._powerupFxDurationMs = 0;
    this._powerupIronRow = -1;
    this._powerupIronCol = -1;
    this._powerupIronRows = 0;
    this._powerupIronCols = 0;
    this._powerupBrushFromSlot = -1;
    this._powerupBrushToRow = -1;
    this._powerupBrushToCol = -1;
  }

  private _stepConfetti(dt: number): void {
    if (this._confettiElapsedMs < 0) return;
    this._confettiElapsedMs += Math.max(0, dt) * 1000;
    if (this._confettiElapsedMs >= CONFETTI_MS) this._confettiElapsedMs = -1;
  }

  /**
   * 单色波浪推进。`jump` 档的让位门：只读落位三通道（place / group / solver）的存亡，
   * 三者全空那一帧才接管；零新轮询（本函数本就逐帧在跑）。
   */
  private _stepColorWave(dt: number, solverBusy: boolean): void {
    if (this._colorWaveElapsedMs < 0) {
      const pending = this._colorWavePendingIdx;
      const legacyGroupBusy = this._hasLegacyGroupBusy();
      // `[WXG-T-1154 · P0-3]` 让位门只等**落子**飞行（取回飞行不误阻塞引爆）。
      if (pending === 0 || this._placeFx !== null || legacyGroupBusy || this._hasPlacementFlights() || solverBusy) {
        return;
      }
      this._colorWavePendingIdx = 0;
      this._colorWaveIdx = pending;
      this._colorWaveElapsedMs = 0;
      // [WXG-T-1147] 引爆帧：和弦音 + medium 触觉（调用方接线，本类不碰 audio/总线）。
      this._host.colorCueClimax?.(pending);
      return;
    }
    this._colorWaveElapsedMs += Math.max(0, dt) * 1000;
    if (this._colorWaveElapsedMs >= this._colorWaveTotalMs()) {
      this._colorWaveElapsedMs = -1;
      this._colorWaveIdx = 0;
    }
  }

  /**
   * 单色提示通道全长按档分派：`pulse` 光带横扫 ⇒ `COLOR_WAVE_SWEEP_MS`，`jump` 紧凑 ⇒ `COLOR_WAVE_MS`。
   * ⛔ 与 view 侧 `cwT = progress × 同一值` 是一对（不一致 ⇒ 光带被加速或扫不完）。
   */
  private _colorWaveTotalMs(): number {
    return this._colorCue === 'pulse' ? COLOR_WAVE_SWEEP_MS : COLOR_WAVE_MS;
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

  /**
   * [WXG-T-1147] 第 i 拍的 playbackRate = 音阶基浮点索引在倍频表上的线性插值
   * （半档顺延落在相邻两音之间），钳到表尾不越界。
   * [WXG-T-1167] 收敛复用 `samplePentatonicRate`（AV-03 P2 观察项关闭：同一采样式
   * 单一真源，K-174 同族防两处插值漂移）。
   */
  private _placeBeatRate(i: number): number {
    return samplePentatonicRate(this._placeScaleBase + i);
  }

  private _stepTapHint(dt: number): void {
    const hint = this._tapHint;
    if (!hint) return;
    hint.elapsedMs += Math.max(0, dt) * 1000;
    if (hint.elapsedMs >= TAP_HINT_MS) this._tapHint = null;
  }
}
// #endregion
