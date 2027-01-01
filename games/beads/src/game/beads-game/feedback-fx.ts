/** 反馈特效时钟（G1/G3/G4/G6/G7 · S7 连击 · BD-16；表现层不被 PAUSED 冻结，单标量/定长槽零残留；快照字段赋值留本文件）。 */
import type { ColorCueMode } from '../state.js';
import type { SnapshotFx } from '../snapshot-shards.js';
import { comboVfxProgress, type ComboVfxKind, type ComboVfxSpec } from '../../systems/combo-vfx.js';
import type { PowerupWindowRect } from '../../systems/powerups.js';
import { FlightPool, type FlightSlot, type GroupLandFx, type TrayLandFx } from './feedback-fx/flight-pool.js';
import { WaveCelebrationFx } from './feedback-fx/wave-celebration-fx.js';
import { ComboImpactPool } from './feedback-fx/combo-impact-pool.js';
import { PowerupLocateFx, shouldDeferLocatePulse } from './feedback-fx/powerup-locate-fx.js';
import { PowerupVfxState } from './feedback-fx/powerup-vfx-state.js';
import { AUDIO_PLACE_PENTATONIC_RATES, AUDIO_TRAY_LAND_DUAL_MIN_COUNT, AUDIO_TRAY_LAND_MIN_INTERVAL, placeCadenceForBatch, samplePentatonicRate } from '../../config/tuning/audio.js';
import type { PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { COMBO_PULSE_MS, FILL_POP_MS, SELECT_LIFT_MS, TIMER_BONUS_FLASH_MS, TIMER_BONUS_LABEL_MS, WRONG_FX_MS } from '../../config/tuning/motion-feedback.js';
import { TutorialDirector } from '../../systems/tutorial-director.js';
import { BATCH_PULSE_BIG_MS, BATCH_PULSE_MED_MS, COLOR_COMPLETE_RING_MS, DESELECT_DROP_MS, ENDGAME_AUDIO_UNPLACED_MAX, FLIGHT_BOARD_TO_BOARD_MS, FLIGHT_TRAY_TO_BOARD_MS, FLOW_COMBO_CRIT_TOTAL_MS, IMPACT_RING_MS, LEVEL_ENTER_CURTAIN_HOLD_MS, LEVEL_ENTER_CURTAIN_MS, LOCATE_ACTIVE_CUTOUT_END_MS, LOCATE_ACTIVE_CUTOUT_START_MS, LOCATE_ACTIVE_HOLD_START_MS, LOCATE_ACTIVE_TOTAL_MS, LOCATE_HOLD_MS, LOCATE_PULSE_MS, OPENING_TAG_MS, placementFlightDelayMs, TIME_FLY_MS, TIMER_BOUNCE_MS, TRAY_EXPAND_MS } from '../../config/tuning/motion-flight.js';
import { CONFETTI_MS, DENIED_MAX_CELLS, DENIED_PRESS_MS, FOCUS_DIM_MS } from '../../config/tuning/motion-hint.js';
import { POWERUP_FX_HOURGLASS_MS, POWERUP_PLAQUE_MS, SWEEP_MS } from '../../config/tuning/motion-solver.js';
import { createVfxEmitEvent, fillGameplayVfxEvent, type VfxEmitEvent } from '../../config/vfx-events.js';


export interface FeedbackFxHost {
  /** 当前是否 PLAYING（旧托盘/组落座通道在非 PLAYING 相位作废；新飞行池不据此清空）。 */
  readonly playing: boolean;
  /** [WXG-T-1149] D1：飞行退化为原地出现（仍保留 1ms 触底门，供声/光同帧）。 */
  readonly reduceMotion?: boolean;
  /** [WXG-T-1147] 批量落子「触底拍」回调（`rate` 五声音阶 / `vibrate` / `lastInBatch` / `order` / `batchSize`）。 */
  placeBeat?(rate: number, vibrate: boolean, lastInBatch?: boolean, order?: number, batchSize?: number): void;
  /** [WXG-T-1147] 单色齐备**引爆帧**（让位门释放）：调用方播和弦音 + medium 触觉。 */
  colorCueClimax?(colorIdx: number): void;
  /** `[WXG-T-1164]` 烫熨演出**起播帧**（末珠触底点火门释放）：调用方起段1 相机复位补间。 */
  onWaveBegin?(): void;
  /** 段2 起点（`IRON_STAGE2_START_MS`）：热烫音一次（D1 不触发）。 */
  onIronSteam?(): void;
  /** 拍2 终点置 `ironFused`；拍3 / 快进 / 到点保底："叮" + success 震动一次。 */
  onIronDing?(): void;
  /** `[WXG-T-1286]` 末珠真实触底帧同拍回调（动作拍连击引爆门；池满退化路径不走本回调）。 */
  onPlaceBatchLanded?(batchId: number, row: number, col: number): void;
  /** `[WXG-T-1290]` 取回（`BOARD_TO_TRAY`）**触槽拍**（与落子音阶通道硬隔离）。 */
  trayLandBeat?(lastInBatch: boolean): void;
  /** `[WXG-T-1291]` 通用 `+Xs` 飞钟到达闹钟帧（`TIME_FLY_MS` 到点）回调。 */
  onTimeBonusFlyArrived?(): void;
  /** `[WXG-T-1459]` M3 全量 GPU 光效事件发射回调（零分配复用同一事件槽）。 */
  emitVfx?(ev: VfxEmitEvent): void;
}

type ComboFx = { spec: ComboVfxSpec; elapsedMs: number; row: number; col: number };
// 飞行域类型（FlightSlot / GroupLandFx / TrayLandFx）已迁至 `feedback-fx/flight-pool.ts`（WXG-T-1385）。
/** 无进珠动画时写进快照的共享空数组（WXG-T-420 T8）：逐帧 `: []` 会每帧造两个新数组。 */
const NO_TRAY_LAND_SLOTS: number[] = [];
const NO_TRAY_LAND_STEPS: number[] = [];

export class FeedbackFx {
  /** S7 连击特效：同时只存在一个（多档重叠只播最高档，避免叠加成闪烁）。 */
  private _comboVfx: ComboFx | null = null;
  /** GAP-04/03/10 循环相位基准（ms，单调推进；告急 α / hint 呼吸 / 满槽脉冲 / 重启门时基）。 */
  private _pulseClock = 0;
  /** `[WXG-T-1290]` 上一声取回触槽拍时刻（`-Infinity` = 无历史；与 `_flightBeatAtMs` 硬隔离）。 */
  private _trayLandBeatAtMs = Number.NEGATIVE_INFINITY;
  /** §5 选中抬起斜坡计时（ms）。板锚组与托盘珠共用一个时钟；选中判定只读。 */
  private _liftElapsedMs = 0;
  /** [WXG-T-1146] Focus Dim 退让斜坡计时（ms）：与抬起斜坡同触发点（`resetLift`）。 */
  private _dimElapsedMs = 0;
  /** `[WXG-T-1385]` 飞行与批量落座池（槽池 / 组落座 / 取回队列 / 落子批音阶状态机）。 */
  private readonly _flightPool: FlightPool;
  /** `[WXG-T-1394]` 庆祝波浪 / 彩带 / 色满扫光池。 */
  private readonly _waveFx: WaveCelebrationFx;
  /** `[WXG-T-1394]` 连击飘字 / 飞钟 / 冲击环 / 烫环池。 */
  private readonly _comboImpact: ComboImpactPool;
  /** `[WXG-T-1394]` 道具演出 / 寻珠 / 引导提示池。 */
  private readonly _powerupLocate: PowerupLocateFx;
  /** 道具瞄准 / 沙漏跨屏波 / 浮牌 / 局部筛圈 / 换珠弧光池。 */
  readonly powerupVfx: PowerupVfxState = new PowerupVfxState();
  /** `[WXG-T-1428]` Layer A 强引导导演单实例（随局 `resetForLevel` 复位；`host.fx` 只读面）。 */
  readonly tutorial: TutorialDirector = new TutorialDirector();
  /**
   * `[WXG-T-1166]` 触底拍**批游标双槽**（最近 2 批并发落子各占一槽，零分配标量）：
   * 批 `batchId` 命中槽 ⇒ 沿该槽步进 `+1`；未命中 ⇒ 覆盖**较旧**槽（id 小者）并以该批 `batchBase` 起步。
   */
  private _beatCursorId0 = -1;
  private _beatCursorOrd0 = 0;
  private _beatCursorId1 = -1;
  private _beatCursorOrd1 = 0;
  /** `[WXG-T-1194]` 双槽**已发拍计数**：非末拍按地板或 `firedCount >= maxBeats - 1` 抽稀跳过。 */
  private _beatCount0 = 0;
  private _beatCount1 = 0;
  /** 35ms 抽稀地板基准 = 上一记**实际发声**时刻（全局一地板，同 scheduler 口径）。 */
  private _flightBeatAtMs = Number.NEGATIVE_INFINITY;
  /** `[WXG-T-1349]` 收官音阶偏移（`0 | 1`）：落子拍基调索引 `+1` 档；换关 / 重置归 0。 */
  private _endgameAudioOffset = 0;
  /** `[WXG-T-1459]` M3 零分配复用的玩法光效事件载荷槽。 */
  private readonly _vfxEvent: VfxEmitEvent = createVfxEmitEvent();

  constructor(private readonly _host: FeedbackFxHost) {
    // `[WXG-T-1385]` 飞行域子模块装配（构造期一次；回调与剥离前同一实现，⛔ 子模块不反引宿主）。
    const self = this;
    this._flightPool = new FlightPool({
      get playing() { return self._host.playing; },
      get reduceMotion() { return self._host.reduceMotion; },
      get pulseClock() { return self._pulseClock; },
      fireFlightBeatAt: (batchId, batchBase, order, lastInBatch, batchSize) =>
        self._fireFlightBeatAt(batchId, batchBase, order, lastInBatch, batchSize),
      registerFlightImpact: (row, col, colorIdx, lastInBatch, batchSize) => {
        self._comboImpact._registerFlightImpact(row, col, colorIdx, lastInBatch, batchSize);
        self._emitGameplayVfx({ kind: 'flight-end', anchorRow: row, anchorCol: col, beadCount: batchSize, colorIdx });
        self._emitGameplayVfx({ kind: 'impact', anchorRow: row, anchorCol: col, tier: batchSize >= 6 ? 2 : batchSize >= 3 ? 1 : 0, stage: lastInBatch ? 1 : 0, beadCount: batchSize, colorIdx });
      },
      fireTrayLandBeat: (order, lastInBatch, batchSize) => self._fireTrayLandBeat(order, lastInBatch, batchSize),
      fireGroupLandBeat: (order, lastInBatch, count) => self._fireGroupLandBeat(order, lastInBatch, count),
      placeBatchLanded: (batchId, row, col) => self._host.onPlaceBatchLanded?.(batchId, row, col),
    });
    // `[WXG-T-1394]` 三表现池装配（构造期一次；彼此零互引，经本类回调面/只读口触达）。
    this._waveFx = new WaveCelebrationFx({
      get reduceMotion() { return self._host.reduceMotion; },
      hasFlyingFlights: () => self._flightPool.hasFlyingFlights(),
      hasPlacementFlights: () => self._flightPool.hasPlacementFlights(),
      hasLegacyGroupBusy: () => self._flightPool.hasLegacyGroupBusy(),
      hasPlaceFx: () => self._powerupLocate.placeBusy,
      onWaveBegin: () => {
        self._host.onWaveBegin?.();
        self._emitGameplayVfx({ kind: 'iron-finale', stage: 1, durationMs: 640 });
      },
      onIronSteam: () => {
        self._host.onIronSteam?.();
        self._emitGameplayVfx({ kind: 'iron-finale', stage: 2, durationMs: 1050 });
      },
      onIronPeel: () => {
        self._emitGameplayVfx({ kind: 'iron-finale', stage: 3, durationMs: 560 });
      },
      onIronDing: () => {
        self._host.onIronDing?.();
        const g = self._waveFx.ironFinaleGrand;
        self._emitGameplayVfx({ kind: 'iron-finale', stage: 4, tier: g ? 2 : 1, durationMs: g ? 1150 : 580 });
      },
      colorCueClimax: (colorIdx) => {
        self._host.colorCueClimax?.(colorIdx);
        self._emitGameplayVfx({ kind: 'color-wave', tier: colorIdx, durationMs: 700 });
      },
    });
    this._comboImpact = new ComboImpactPool({
      ironOrWaveActive: () => self._waveFx.ironFused || self._waveFx.waveElapsedMs >= 0,
      resetTransitionPolish: () => self._resetTransitionPolish(),
      onTimeBonusFlyArrived: () => self._host.onTimeBonusFlyArrived?.(),
    });
    this._powerupLocate = new PowerupLocateFx({
      get playing() { return self._host.playing; },
      get pulseClock() { return self._pulseClock; },
      registerImpact: (row, col, colorIdx, tier) => self._comboImpact._registerImpact(row, col, colorIdx, tier),
    });
  }
  // ───────── 白盒兼容探针（spec §2.2 判例：既有单测直读私有面，⛔ 生产禁读） ─────────
  get _flights(): readonly FlightSlot[] { return this._flightPool.slots; }
  get _groupLandFx(): GroupLandFx | null { return this._flightPool.groupLand; }
  get _trayLandFx(): TrayLandFx | null { return this._flightPool.trayLand; }
  get _placeScaleBase(): number { return this._flightPool.placeScaleBase; }
  get _placeBatchAtMs(): number { return this._flightPool.placeBatchAtMs; }
  get _activeBatchId(): number { return this._flightPool.activeBatchId; }
  get _batchOpenForGroup(): boolean { return this._flightPool.batchOpenForGroup; }
  get _batchOpenForFlight(): boolean { return this._flightPool.batchOpenForFlight; }
  get _waveElapsedMs(): number { return this._waveFx.waveElapsedMs; }
  set _waveElapsedMs(v: number) { this._waveFx.waveElapsedMs = v; }
  get _colorWaveElapsedMs(): number { return this._waveFx.colorWaveElapsedMs; }
  set _colorWaveElapsedMs(v: number) { this._waveFx.colorWaveElapsedMs = v; }
  get _colorWavePendingIdx(): number { return this._waveFx.colorWavePendingIdx; }

  /** S7 连击特效状态（只读）。`null` = 当前无特效。 */
  get comboVfx(): { kind: ComboVfxKind; tier: number; elapsedMs: number } | null {
    const vfx = this._comboVfx;
    return vfx ? { kind: vfx.spec.kind, tier: vfx.spec.tier, elapsedMs: vfx.elapsedMs } : null;
  }

  /** §5 抬起斜坡已走过的毫秒（选中判定只读）。 */
  get liftElapsedMs(): number { return this._liftElapsedMs; }

  /** §5 新锚建起 ⇒ 抬起斜坡重来；[WXG-T-1146] Focus Dim 退让同步走。 */
  resetLift(): void {
    this._liftElapsedMs = 0;
    this._dimElapsedMs = 0;
  }

  /** 庆祝波浪是否在播或在等末珠触底（结算面板延迟门读它）。 */
  get waveActive(): boolean { return this._waveFx.waveActive; }

  /** `[WXG-T-1147]` 组落座队列是否在臂（`bead:placed` 总线即时声的批量抑制门）。 */
  get groupLanding(): boolean { return this._flightPool.groupLanding; }

  /** `[WXG-T-1151]` 单色齐备光带是否在臂/在播（让位门只读口）。 */
  get colorWavePending(): boolean { return this._waveFx.colorWavePending; }

  /** `[WXG-T-1151]` 飞行池是否有在途飞行（执行门只读口）。 */
  get hasActiveFlights(): boolean { return this._flightPool.hasFlyingFlights(); }
  /** `[WXG-T-1428 · spec §3.1]` 道具演出 / 扫光是否在播（Layer A 场景 4 落地等待只读口）。 */
  get powerupFxActive(): boolean { return this._powerupLocate.powerupFxElapsedMs >= 0 || this._powerupLocate.sweepElapsedMs >= 0; }
  /** `[WXG-T-1428]` 道具落座回弹是否在播。 */
  get placeFxBusy(): boolean { return this._powerupLocate.placeBusy; }
  /** `[WXG-T-1428]` 托盘扩槽抽屉是否已结束（无抽屉 / reduceMotion ⇒ 视作完成）。 */
  get trayExpandDone(): boolean { return this.powerupVfx.trayExpandElapsedMs < 0; }

  /** `[WXG-T-1151]` 单色齐备光带是否在播/在臂（执行门只读口）。 */
  get isColorWaveActive(): boolean { return this._waveFx.isColorWaveActive; }

  /** `[WXG-T-1151]` 满槽呼吸告警起播（`TRAY_FULL_ALERT_MS` 计时）。 */
  armTrayFullAlert(): void { this._powerupLocate.armTrayFullAlert(); }

  /** `[WXG-T-1151]` 满槽告警进度（0..1；非告警期恒 0）。 */
  get trayFullAlertProgress(): number { return this._powerupLocate.trayFullAlertProgress; }

  /** `[WXG-T-1151]` 直填引导闪烁（`DIRECT_FILL_FLASH_MS` 定时，超时自动清零）。 */
  armDirectFillHint(row: number, col: number): void { this._powerupLocate.armDirectFillHint(row, col); }

  /** 直填引导目标格（非提示期 `-1`；投影侧据此覆写 `hintRow`）。 */
  get directFillHintRow(): number { return this._powerupLocate.directFillHintRow; }

  /** 直填引导目标格列（非提示期 `-1`）。 */
  get directFillHintCol(): number { return this._powerupLocate.directFillHintCol; }

  /** `[WXG-T-1205]` 定位脉冲起播；`source` 1=active|2=idle|3=smart，`kind` 1=empty|2=blocking|3=misplaced。 */
  armLocatePulse(row: number, col: number, colorIdx: number, source = 1, kind = 1, originX = 0, originY = 0): void {
    if (shouldDeferLocatePulse(this._powerupLocate.locatePulseSource, this._powerupLocate.locatePulseElapsedMs, source)) return;
    this._powerupLocate.armLocatePulse(row, col, colorIdx, source, kind, originX, originY);
  }

  /** `[WXG-T-1205]` 清空定位脉冲（切关 / 重置 / 离开 playing 调用）。 */
  clearLocatePulse(): void { this._powerupLocate.clearLocatePulse(); }

  /** 清空直填引导闪烁（道具激活期清零）。 */
  clearDirectFillHint(): void { this._powerupLocate.clearDirectFillHint(); }

  /** `[WXG-T-1349]` 仅清驻留段（任意有效操作清零入口，幂等零副作用）。 */
  clearLocateHold(): void { this._powerupLocate.clearLocateHold(); }

  /** `[WXG-T-1359]` 主动寻珠（`source === 1`）激活/抠窗期即刻消隐；兜底/轻提示口径不变。 */
  dismissLocateSpotlight(): void { this._powerupLocate.dismissLocateSpotlight(); }

  /** `[WXG-T-1359]` 武装学徒阶开局 1.5s 轻飘暖木小标（空文案 ⇒ 等价清空）。 */
  armOpeningTag(text: string): void { this._powerupLocate.armOpeningTag(text); }

  /** `[WXG-T-1359]` 清空开局轻飘小木标（幂等）。 */
  clearOpeningTag(): void { this._powerupLocate.clearOpeningTag(); }

  /** `[WXG-T-1349]` 单色齐备深红烫环起播：烫熨演出激活期跳过不叠加。 */
  armColorCompleteRing(row: number, col: number, colorIdx: number): void {
    this._comboImpact.armColorCompleteRing(row, col, colorIdx);
  }

  /** [WXG-T-1286] 当前落子批号（宿主 `_pendingCombos` 配对键；只读零分配）。 */
  get activeBatchId(): number { return this._flightPool.activeBatchId; }

  /** [WXG-T-1286] 武装短瞬工艺飘字（零分配）：空槽优先；满槽覆写最老槽。 */
  armComboToast(streak: number, tier: number, row: number, col: number, points = 0): void {
    this._comboImpact.armComboToast(streak, tier, row, col, points);
  }

  /** `[WXG-T-1291]` 通用 `+Xs` 飞钟起播（零分配）：空槽优先；满槽覆写最老槽。 */
  armTimeBonusFly(seconds: number, reasonKind: number, row: number, col: number): void {
    this._comboImpact.armTimeBonusFly(seconds, reasonKind, row, col);
  }

  /** [WXG-T-1286] 武装高档续连微脉冲单槽（200ms；高档覆盖低档不降档）。 */
  armComboPulse(tier: number, row: number, col: number): void {
    this._comboImpact.armComboPulse(tier, row, col);
  }

  armLevelEnterCurtain(): void { this.powerupVfx.armCurtain(); }
  armDeselectDrop(kind: 1 | 2, rowOrSlot: number, col: number, startLiftRatio: number): void {
    this.powerupVfx.armDeselectDrop(kind, rowOrSlot, col, startLiftRatio);
  }
  armTrayExpand(fromRows: number): void { this.powerupVfx.armTrayExpand(fromRows); }
  private _resetTransitionPolish(): void { this.powerupVfx.resetTransitions(); }

  /** `[WXG-T-1286]` 封箱排空本单新增连击表现池（飘字 + 续连微脉冲 + 飞钟 + 弹跳 + D2 三项呈现）。 */
  clearComboPresentations(): void { this._comboImpact.clearComboPresentations(); }

  /** 通关庆祝起播（[WXG-T-1164] 3 段式烫熨演出，D1 亦起播、只是窗长退化）。 */
  startWave(grand = true): void { this._waveFx.startWave(grand); }

  /** 离开结算相位即弃波浪（否则残留延迟门可能在别的相位掀开面板）。 */
  cancelWave(): void { this._waveFx.cancelWave(); }

  /** [WXG-T-1164] 融合定型位（view 在 `waveProgress` 归零后仍按定型态绘制盘面）。 */
  get ironFused(): boolean { return this._waveFx.ironFused; }

  /** `[WXG-T-1164]` 快进可用门：演出已在播且过 `IRON_SKIP_UNLOCK_MS` 解锁点（D1 下立即）。 */
  canSkipWave(): boolean { return this._waveFx.canSkipWave(); }

  /** `[WXG-T-1164]` 点击快进：跳至定型展示态并补齐未响的"叮"。 */
  skipWave(): boolean { return this._waveFx.skipWave(); }

  /** G6 彩带与结算面板入场同帧启动（非 D1 路径）。 */
  startConfetti(): void {
    this._waveFx.startConfetti();
    this._emitGameplayVfx({ kind: 'victory-finale', durationMs: CONFETTI_MS });
  }

  /** 结算相位内的波浪推进 + 面板延迟门（裁定 1）。 */
  stepWave(dt: number): void { this._waveFx.stepWave(dt); }

  /** G3 起播（`assets-spec §1.6.3`）：**无重启门**（400ms 内再触发 = 从头再扫一次）。 */
  startSweep(): void { this._powerupLocate.startSweep(); }

  /** `[WXG-T-1290]` 三道具专属演出起播（与 `startSweep` 同帧；起播前先全清旧锚点）。 */
  startPowerupFx(
    kind: PowerupType,
    params?: {
      readonly ironRect?: PowerupWindowRect;
      readonly brushFromSlot?: number;
      readonly brushToRow?: number;
      readonly brushToCol?: number;
    },
  ): void {
    this._powerupLocate.startPowerupFx(kind, params);
  }

  /** `[WXG-T-1290]` 单格轻冲击环（`tier = 0`）：供 `_solveMisplaced` 错峰落座补冲击。 */
  registerCellImpact(row: number, col: number, colorIdx: number): void {
    this._comboImpact.registerCellImpact(row, col, colorIdx);
    this._emitGameplayVfx({ kind: 'impact', anchorRow: row, anchorCol: col, tier: 0, stage: 1, beadCount: 1, colorIdx });
  }

  /** S7 连击特效起播：三档随倍率档触发，重叠时只播**最高档**。 */
  armCombo(spec: ComboVfxSpec, row: number, col: number): void {
    if (!this._comboVfx || spec.tier >= this._comboVfx.spec.tier) {
      this._comboVfx = { spec, elapsedMs: 0, row, col };
    }
    this.powerupVfx.flowComboCritElapsedMs = 0;
    this._emitGameplayVfx({ kind: 'combo', anchorRow: row, anchorCol: col, tier: spec.tier, durationMs: spec.durationMs });
  }

  /** GAP-04 `wrong` 态起播：500ms 重启门内同格静默、跨格改调 `armDenied`（`[WXG-T-1285]`）。 */
  armWrong(row: number, col: number): void { this._powerupLocate.armWrong(row, col); }

  /** G1 落座回弹起播（120ms 重启门）；`colorIdx > 0` 时同步写 1 条 `tier = 0` 冲击环。 */
  armPlace(row: number, col: number, colorIdx = 0): void {
    this._powerupLocate.armPlace(row, col, colorIdx);
    if (colorIdx > 0) {
      this._emitGameplayVfx({ kind: 'impact', anchorRow: row, anchorCol: col, tier: 0, stage: 1, beadCount: 1, colorIdx });
    }
  }

  /** G7 轻压起播：同格 250ms 重启门（门内 `false`；过门 `true`）；槽满逐出最早起播者。 */
  armDenied(row: number, col: number): boolean { return this._powerupLocate.armDenied(row, col); }

  /** 托盘进珠登记（取回落槽）：push 不覆盖，错峰序 = 落珠序。 */
  pushTrayLand(slot: number): void { this._flightPool.pushTrayLand(slot); }

  /** `[WXG-T-1166]` 落子批前调用：解耦 `_groupLandFx` 的 200ms 生命周期，修复快速连批漏计顺延。 */
  beginPlaceBatch(): number { return this._flightPool.beginPlaceBatch(); }

  /** [T-244] 组落座登记（纯表现）：总时长恒 `GROUP_LAND_TOTAL_MS`，错峰按落珠序号等差分配。 */
  pushGroupLand(row: number, col: number, step: number): void {
    this._flightPool.pushGroupLand(row, col, step);
  }

  /** [WXG-T-1149] 盘→托：数据已离盘入槽，本方法只登记表现飞行。 */
  pushBoardToTray(fromRow: number, fromCol: number, slot: number, colorIdx: number, order = 0, count = 1): boolean {
    return this._flightPool.pushBoardToTray(fromRow, fromCol, slot, colorIdx, order, count);
  }

  pushTrayToBoard(slot: number, toRow: number, toCol: number, colorIdx: number, order = 0, count = 1, baseDelayMs = 0, durationMs = FLIGHT_TRAY_TO_BOARD_MS, exactDelayMs?: number): boolean {
    const ok = this._flightPool.pushTrayToBoard(slot, toRow, toCol, colorIdx, order, count, baseDelayMs, durationMs, exactDelayMs);
    const delayMs = Math.round(exactDelayMs !== undefined ? Math.max(0, exactDelayMs) : Math.max(0, baseDelayMs) + (count <= 1 ? 0 : placementFlightDelayMs(order)));
    if (ok) this._emitFlightVfx(1, slot, 0, toRow, toCol, colorIdx, order, count, durationMs, delayMs);
    return ok;
  }

  pushBoardToBoard(
    fromRow: number, fromCol: number, toRow: number, toCol: number, colorIdx: number,
    order = 0, count = 1, baseDelayMs = 0, silent = false, durationMs = FLIGHT_BOARD_TO_BOARD_MS, exactDelayMs?: number,
  ): boolean {
    const ok = this._flightPool.pushBoardToBoard(fromRow, fromCol, toRow, toCol, colorIdx, order, count, baseDelayMs, silent, durationMs, exactDelayMs);
    if (ok && !silent) {
      const delayMs = Math.round(exactDelayMs !== undefined ? Math.max(0, exactDelayMs) : Math.max(0, baseDelayMs) + (count <= 1 ? 0 : placementFlightDelayMs(order)));
      this._emitFlightVfx(2, fromCol, fromRow, toRow, toCol, colorIdx, order, count, durationMs, delayMs);
    }
    return ok;
  }

  private _emitFlightVfx(stage: number, rx: number, ry: number, r: number, c: number, ci: number, ord: number, cnt: number, dur: number, delayOverrideMs?: number): void {
    this._emitGameplayVfx({ kind: 'flight-start', anchorRow: r, anchorCol: c, rectX: rx, rectY: ry, stage, beadCount: cnt, colorIdx: ci, durationMs: dur, delayMs: delayOverrideMs ?? Math.round(placementFlightDelayMs(ord)), flightOrder: ord });
  }

  private _emitGameplayVfx(params: Parameters<typeof fillGameplayVfxEvent>[1]): void {
    if (!this._host.emitVfx) return;
    this._host.emitVfx(fillGameplayVfxEvent(this._vfxEvent, params));
  }

  /** [WXG-T-1149] 托盘插入/压缩后重映射在途飞行并触发托盘滑行/跨行跳槽动画。 */
  shiftTrayFlightTargets(fromSlot: number, delta: 1 | -1): void {
    this._flightPool.shiftTrayFlightTargets(fromSlot, delta);
    this.powerupVfx.recordTrayShift(fromSlot, delta, this._host.reduceMotion);
  }

  /** `[T-244]` 某色全部珠子归位 ⇒ 锁定位图置位并按表达档起播（`pulse`/`jump` 进让位门）。 */
  markColorAligned(colorIdx: number): void { this._waveFx.markColorAligned(colorIdx); }

  /** 单色提示表达档（dev / harness 切换；不影响判据，只换渲染通道）。 */
  setCue(mode: ColorCueMode): void { this._waveFx.setCue(mode); }

  /** `[WXG-T-1349]` 收官音阶档开关（`1..ENDGAME_AUDIO_UNPLACED_MAX` 颗内置 1，否则回 0）。 */
  setEndgameAudio(unplaced: number): void {
    this._endgameAudioOffset = unplaced > 0 && unplaced <= ENDGAME_AUDIO_UNPLACED_MAX ? 1 : 0;
  }

  /** 换关 / 重试 ⇒ 4 子池同步复位 + 宿主音阶拍游标 / 收官偏移 / D2 三项呈现清零。 */
  resetForLevel(): void {
    this._waveFx.resetForLevel();
    this._flightPool.resetForLevel(); // 飞行池 + 组落座/取回队列 + 批状态机（WXG-T-1385）
    this._flightBeatAtMs = Number.NEGATIVE_INFINITY;
    this._trayLandBeatAtMs = Number.NEGATIVE_INFINITY;
    this._beatCursorId0 = -1; this._beatCursorOrd0 = 0; this._beatCursorId1 = -1; this._beatCursorOrd1 = 0;
    this._beatCount0 = 0; this._beatCount1 = 0;
    this._powerupLocate.resetForLevel(); this.powerupVfx.resetForLevel();
    this._endgameAudioOffset = 0;
    this._comboImpact.resetForLevel();
    this.powerupVfx.flowComboCritElapsedMs = -1;
    this.tutorial.resetRun();
    this._resetTransitionPolish();
  }

  /** `[WXG-T-1154]` 进入 `level-clear` 时作废单色让位门（同帧齐色和弦不得泄漏到通关面板期）。 */
  clearColorWavePending(): void { this._waveFx.clearColorWavePending(); }

  /** 托盘进珠 + 组落座推进（表现层判例：不被 PAUSED 冻结，但非 PLAYING 相位作废）。 */
  stepLandings(dt: number): void { this._flightPool.stepLandings(dt); }

  /** 其余表现计时统一推进（`_update` 面板动画之后；顺序同原序；`solverBusy` = 解环器队列在播）。 */
  stepPresentation(dt: number, solverBusy: boolean): void {
    // 飞行推进入口唯一：生产 update 每帧调用本方法一次，PLAYING / LEVEL_CLEAR / PAUSED 同速。
    this._flightPool.stepFlights(dt);
    if (!this._host.playing) this._flightPool.clearOnNonPlaying();
    this._stepCombo(dt);
    this._pulseClock += Math.max(0, dt) * 1000; // 循环脉冲基准（同判例不冻结）
    // §5 抬起斜坡 / [WXG-T-1146] Focus Dim 斜坡：同判例钳上限（到位后不无界累加）。
    this._liftElapsedMs = Math.min(SELECT_LIFT_MS, this._liftElapsedMs + Math.max(0, dt) * 1000);
    this._dimElapsedMs = Math.min(FOCUS_DIM_MS, this._dimElapsedMs + Math.max(0, dt) * 1000);
    this._powerupLocate._stepWrong(dt); this._powerupLocate._stepPlace(dt); this._powerupLocate._stepDenied(dt);
    this._powerupLocate._stepSweep(dt); this._powerupLocate._stepPowerupFx(dt); this.powerupVfx.step(dt, this._powerupLocate.powerupFxElapsedMs >= 0);
    this.powerupVfx.stepSieveRaster(dt, this._flightPool.hasPlacementFlights());
    this._waveFx._stepConfetti(dt); this._waveFx._stepColorWave(dt, solverBusy || this.powerupVfx.isSieveRasterBlockingColorWave); this._powerupLocate._stepHints(dt);
    this._comboImpact._stepColorCompleteRing(dt);
    // 冲击环池 / 批量脉冲 / 邻珠涟漪 / 飘字 / 续连 / 飞钟 / 弹跳：定长标量推进，到点自清。
    const impactStepMs = Math.max(0, dt) * 1000;
    this._comboImpact._stepImpacts(impactStepMs);
    this._comboImpact._stepBatchPulse(impactStepMs);
    this._comboImpact._stepRipple(impactStepMs);
    this._comboImpact._stepComboToasts(impactStepMs);
    this._comboImpact._stepComboPulse(impactStepMs);
    this._comboImpact._stepTimeFlies(impactStepMs);
    this._comboImpact._stepTimerBounce(impactStepMs);
    this._comboImpact._stepTimerBonus(impactStepMs);
    this.powerupVfx.stepTransitions(impactStepMs);
  }

  /** 写入快照（表现层投影，L5：只给单调进度 / 格坐标 / 定长槽）；⚠ 字段赋值须留本方法（`snapshot-shards` 契约）。 */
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
    const wfx = this._powerupLocate.wrongFx;
    s.wrongRow = wfx ? wfx.row : -1;
    s.wrongCol = wfx ? wfx.col : -1;
    s.wrongProgress = wfx ? Math.min(1, wfx.elapsedMs / WRONG_FX_MS) : 0;
    const pfx = this._powerupLocate.placeFx;
    s.placeRow = pfx ? pfx.row : -1;
    s.placeCol = pfx ? pfx.col : -1;
    s.placeProgress = pfx ? Math.min(1, pfx.elapsedMs / FILL_POP_MS) : 0;
    // §5 抬起斜坡进格量（0→1，未缓动）；[WXG-T-1146] Focus Dim 进格量。
    s.liftProgress = Math.min(1, this._liftElapsedMs / SELECT_LIFT_MS);
    s.focusDimProgress = Math.min(1, this._dimElapsedMs / FOCUS_DIM_MS);
    // [T-244] 托盘进珠快照（多槽队列）。⛔ 无动画时写共享空数组，不逐帧新建 `[]`。
    const tlf = this._flightPool.trayLand;
    s.trayLandSlots = tlf ? tlf.slots : NO_TRAY_LAND_SLOTS;
    s.trayLandSteps = tlf ? tlf.steps : NO_TRAY_LAND_STEPS;
    s.trayLandCount = tlf ? tlf.slots.length : 0;
    s.trayLandElapsedMs = tlf ? tlf.elapsedMs : 0;
    // [WXG-T-1149] 飞行池：定长槽逐帧只写值；空槽写 0/-1，静态默认帧零残留。
    let flightCount = 0;
    const flightSlots = this._flightPool.slots;
    for (let i = 0; i < flightSlots.length; i++) {
      const f = flightSlots[i]!;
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
    const deniedSlots = this._powerupLocate.deniedFx;
    for (let i = 0; i < DENIED_MAX_CELLS; i++) {
      const dfx = deniedSlots[i]!;
      const active = dfx.row >= 0 && dfx.elapsedMs < DENIED_PRESS_MS;
      s.deniedRows[i] = active ? dfx.row : -1;
      s.deniedCols[i] = active ? dfx.col : -1;
      s.deniedProgress[i] = active ? Math.min(1, dfx.elapsedMs / DENIED_PRESS_MS) : 0;
      if (active) deniedActive++;
    }
    s.deniedCount = deniedActive;
    // [T-244] 组落座表现队列。
    const glfx = this._flightPool.groupLand;
    s.groupLandCount = glfx ? glfx.count : 0;
    s.groupLandElapsedMs = glfx ? glfx.elapsedMs : 0;
    for (let i = 0; i < s.groupLandRows.length; i++) {
      s.groupLandRows[i] = glfx && i < glfx.count ? glfx.rows[i]! : -1;
      s.groupLandCols[i] = glfx && i < glfx.count ? glfx.cols[i]! : -1;
      s.groupLandSteps[i] = glfx && i < glfx.count ? glfx.steps[i]! : -1;
    }
    // G3 扫光 / G6 彩带 / G4 波浪：各一条单调进度。
    const sweepElapsedMs = this._powerupLocate.sweepElapsedMs;
    s.sweepProgress = sweepElapsedMs < 0 ? 0 : Math.min(1, sweepElapsedMs / SWEEP_MS);
    const confettiElapsedMs = this._waveFx.confettiElapsedMs;
    s.confettiProgress = confettiElapsedMs < 0 ? 0 : Math.min(1, confettiElapsedMs / CONFETTI_MS);
    // [WXG-T-1164] 分母 = 当前激活窗长（正常 1400 / D1 400，与 `_waveTotalMs()` 同式）。
    const waveElapsedMs = this._waveFx.waveElapsedMs;
    s.waveProgress = waveElapsedMs < 0 ? 0 : Math.min(1, waveElapsedMs / this._waveFx._waveTotalMs());
    s.ironFused = this._waveFx.ironFused;
    s.ironFinaleGrand = this._waveFx.ironFinaleGrand;
    // `[WXG-T-1290]` 三道具演出（包 C）写面：种类 + 0–1 进度 + 锚点。
    const pl = this._powerupLocate; const pv = this.powerupVfx;
    s.powerupFxKind = pl.powerupFxKind;
    s.powerupFxProgress = pl.powerupFxElapsedMs < 0 || pl.powerupFxDurationMs <= 0 ? 0 : Math.min(1, pl.powerupFxElapsedMs / pl.powerupFxDurationMs);
    s.powerupIronRow = pl.powerupIronRow; s.powerupIronCol = pl.powerupIronCol; s.powerupIronRows = pl.powerupIronRows; s.powerupIronCols = pl.powerupIronCols;
    s.powerupBrushFromSlot = pl.powerupBrushFromSlot; s.powerupBrushToRow = pl.powerupBrushToRow; s.powerupBrushToCol = pl.powerupBrushToCol;
    s.aimingPowerup = pv.aimingPowerup; s.aimingRow = pv.aimingRow; s.aimingCol = pv.aimingCol; s.aimingCount = pv.aimingCount; s.aimingFragCount = pv.aimingFragCount;
    s.hourglassFxProgress = pv.hourglassFxElapsedMs < 0 ? 0 : Math.min(1, pv.hourglassFxElapsedMs / POWERUP_FX_HOURGLASS_MS);
    s.powerupPlaqueText = pv.plaqueText; s.powerupPlaqueKind = pv.plaqueKind; s.powerupPlaqueProgress = pv.plaqueElapsedMs < 0 ? 0 : Math.min(1, pv.plaqueElapsedMs / POWERUP_PLAQUE_MS);
    s.powerupSieveRow = pv.sieveRow; s.powerupSieveCol = pv.sieveCol; s.powerupSieveRadius = pv.sieveRadius;
    s.swapArcCount = pv.swapArcCount; pv.copySwapArcsTo(s.swapArcData); s.swapArcData[0] = pv.swapArcCount > 0 ? pv.swapArcData[0]! : -1;
    pv.projectTrayShiftTo(s);
    pv.projectSieveTo(s);
    // [T-244] 单色对齐波浪。
    const colorWaveElapsedMs = this._waveFx.colorWaveElapsedMs;
    s.colorWaveProgress = colorWaveElapsedMs < 0 ? 0 : Math.min(1, colorWaveElapsedMs / this._waveFx._colorWaveTotalMs());
    s.colorWaveColorIdx = this._waveFx.colorWaveIdx;
    s.colorCueMode = this._waveFx.colorCue;
    s.colorLockedMask = this._waveFx.colorLockMask;
    s.trayFullAlertProgress = this.trayFullAlertProgress;
    const lpElapsed = this._powerupLocate.locatePulseElapsedMs;
    // `[WXG-T-1446]` 挡路豆持续提示保持坐标投影至点掉/换选。
    const lpPersistBlocker =
      this._powerupLocate.locatePulseSource === 2 &&
      this._powerupLocate.locatePulseKind === 2 &&
      this._powerupLocate.locatePulseRow >= 0 &&
      this._powerupLocate.locatePulseCol >= 0;
    const lpActive = lpElapsed >= 0 || lpPersistBlocker;
    s.locatePulseRow = lpActive ? this._powerupLocate.locatePulseRow : -1;
    s.locatePulseCol = lpActive ? this._powerupLocate.locatePulseCol : -1;
    s.locatePulseColorIdx = lpActive ? this._powerupLocate.locatePulseColorIdx : 0;
    s.locatePulseSource = lpActive ? this._powerupLocate.locatePulseSource : 0;
    s.locatePulseKind = lpActive ? this._powerupLocate.locatePulseKind : 0;
    // `[WXG-T-1359]` 主动寻珠（`source === 1`）独立 1500ms 三拍时间轴。
    const lpActiveSource = lpActive && this._powerupLocate.locatePulseSource === 1;
    if (lpActiveSource) {
      s.locatePulseProgress = lpElapsed < LOCATE_ACTIVE_CUTOUT_START_MS
        ? 0
        : Math.min(
            1,
            (lpElapsed - LOCATE_ACTIVE_CUTOUT_START_MS)
              / (LOCATE_ACTIVE_CUTOUT_END_MS - LOCATE_ACTIVE_CUTOUT_START_MS),
          );
      s.locateHoldProgress = lpElapsed >= LOCATE_ACTIVE_HOLD_START_MS
        ? Math.min(
            1,
            (lpElapsed - LOCATE_ACTIVE_HOLD_START_MS)
              / (LOCATE_ACTIVE_TOTAL_MS - LOCATE_ACTIVE_HOLD_START_MS),
          )
        : 0;
      s.locateActiveElapsedMs = lpElapsed;
      s.locateFireflyOriginX = this._powerupLocate.locateFireflyOriginX;
      s.locateFireflyOriginY = this._powerupLocate.locateFireflyOriginY;
    } else {
      s.locatePulseProgress = lpActive ? Math.min(1, lpElapsed / LOCATE_PULSE_MS) : 0;
      s.locateHoldProgress = lpActive && lpElapsed >= LOCATE_PULSE_MS
        ? Math.min(1, (lpElapsed - LOCATE_PULSE_MS) / LOCATE_HOLD_MS)
        : 0;
      s.locateActiveElapsedMs = 0;
      s.locateFireflyOriginX = 0;
      s.locateFireflyOriginY = 0;
    }
    // `[WXG-T-1359]` 开局轻飘暖木小标（非激活期恒 0 / '' ⇒ 默认帧零图元）。
    const otActive = this._powerupLocate.openingTagElapsedMs >= 0;
    s.openingTagProgress = otActive ? Math.min(1, this._powerupLocate.openingTagElapsedMs / OPENING_TAG_MS) : 0;
    s.openingTagText = otActive ? this._powerupLocate.openingTagText : '';
    // `[WXG-T-1349]` 单色齐备烫环。
    const ccActive = this._comboImpact.colorCompleteRingElapsedMs >= 0;
    s.colorCompleteRingRow = ccActive ? this._comboImpact.colorCompleteRingRow : -1;
    s.colorCompleteRingCol = ccActive ? this._comboImpact.colorCompleteRingCol : -1;
    s.colorCompleteRingColorIdx = ccActive ? this._comboImpact.colorCompleteRingColorIdx : 0;
    s.colorCompleteRingProgress = ccActive
      ? Math.min(1, this._comboImpact.colorCompleteRingElapsedMs / COLOR_COMPLETE_RING_MS)
      : 0;
    // `[WXG-T-1285]` 冲击环池逐槽写值（定长 16；空槽 -1/0 ⇒ 静态默认帧零漂移）。
    let impactActive = 0;
    const impacts = this._comboImpact.impacts;
    for (let i = 0; i < impacts.length; i++) {
      const slot = impacts[i]!;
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
    const pulseElapsedMs = this._comboImpact.batchPulseElapsedMs;
    const pulseActive = pulseElapsedMs >= 0;
    const pulseTotal = this._comboImpact.batchPulseTier >= 2 ? BATCH_PULSE_BIG_MS : BATCH_PULSE_MED_MS;
    s.batchPulseProgress = pulseActive ? Math.min(1, pulseElapsedMs / pulseTotal) : 0;
    s.batchPulseTier = pulseActive ? this._comboImpact.batchPulseTier : 0;
    // 邻珠 1 圈涟漪（非激活期恒 -1/-1/-1）。
    const re = this._comboImpact.rippleElapsedMs;
    s.rippleCenterRow = re >= 0 ? this._comboImpact.rippleCenterRow : -1;
    s.rippleCenterCol = re >= 0 ? this._comboImpact.rippleCenterCol : -1;
    s.rippleElapsedMs = re; s.rippleTier = re >= 0 ? this._comboImpact.rippleTier : 0;
    // [WXG-T-1286] 工艺飘字池：活跃槽紧凑前置写入（播完自清 ⇒ 静态默认帧零漂移）。
    let toastActive = 0;
    const toasts = this._comboImpact.comboToasts;
    for (let i = 0; i < toasts.length; i++) {
      const t = toasts[i]!;
      const totalMs = this._comboImpact._comboToastTotalMs(t.tier);
      const live = t.active && t.elapsedMs < totalMs;
      if (live) {
        s.comboToastStreaks[toastActive] = t.streak;
        s.comboToastTiers[toastActive] = t.tier;
        s.comboToastRows[toastActive] = t.row;
        s.comboToastCols[toastActive] = t.col;
        s.comboToastProgress[toastActive] = Math.min(1, t.elapsedMs / totalMs);
        s.comboToastPoints[toastActive] = t.points;
        toastActive++;
      }
    }
    // [T-Fix-01] 非活跃尾槽显式归零（对齐 `impactRows` 零残留口径）。
    for (let i = toastActive; i < toasts.length; i++) {
      s.comboToastStreaks[i] = 0;
      s.comboToastTiers[i] = 0;
      s.comboToastRows[i] = -1;
      s.comboToastCols[i] = -1;
      s.comboToastProgress[i] = 0;
      s.comboToastPoints[i] = 0;
    }
    s.comboToastCount = toastActive;
    // 高档续连微脉冲单槽（非激活期恒 0/0/-1/-1）。
    const comboPulseElapsedMs = this._comboImpact.comboPulseElapsedMs;
    const pulseLive = comboPulseElapsedMs >= 0 && comboPulseElapsedMs < COMBO_PULSE_MS;
    s.comboPulseProgress = pulseLive ? Math.min(1, comboPulseElapsedMs / COMBO_PULSE_MS) : 0;
    s.comboPulseTier = pulseLive ? this._comboImpact.comboPulseTier : 0;
    s.comboPulseRow = pulseLive ? this._comboImpact.comboPulseRow : -1;
    s.comboPulseCol = pulseLive ? this._comboImpact.comboPulseCol : -1;
    s.flowComboCritProgress = pv.flowComboCritElapsedMs < 0
      ? 0
      : Math.min(1, pv.flowComboCritElapsedMs / FLOW_COMBO_CRIT_TOTAL_MS);
    // `[WXG-T-1291]` 通用 +Xs 飞钟池：活跃槽紧凑前置，尾槽归零（静态默认帧零漂移）。
    let flyActive = 0;
    const timeFlies = this._comboImpact.timeFlies;
    for (let i = 0; i < timeFlies.length; i++) {
      const f = timeFlies[i]!;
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
    for (let i = flyActive; i < timeFlies.length; i++) {
      s.timeFlySeconds[i] = 0;
      s.timeFlyReason[i] = 0;
      s.timeFlyRows[i] = -1;
      s.timeFlyCols[i] = -1;
      s.timeFlyProgress[i] = 0;
    }
    s.timeFlyCount = flyActive;
    // 倒计时胶囊弹跳进度（0 = 未弹跳 ⇒ 静态默认帧零形变；到点归 -1）。
    const timerBounceElapsedMs = this._comboImpact.timerBounceElapsedMs;
    s.timerBounceProgress = timerBounceElapsedMs < 0 ? 0 : Math.min(1, timerBounceElapsedMs / TIMER_BOUNCE_MS);
    // `[WXG-T-1428]` Scene 5 落钟强化（金闪 450ms / 轻标 1100ms；非激活 0 ⇒ 默认帧零漂移）。
    const tFlashMs = this._comboImpact.timerFlashElapsedMs;
    const tLabelMs = this._comboImpact.timerLabelElapsedMs;
    s.timerFlashProgress = tFlashMs < 0 ? 0 : Math.min(1, Math.max(1e-4, tFlashMs / TIMER_BONUS_FLASH_MS));
    s.timerBonusKind = tLabelMs < 0 ? 0 : this._comboImpact.timerLabelKind;
    s.timerBonusSeconds = tLabelMs < 0 ? 0 : this._comboImpact.timerLabelSeconds;
    s.timerBonusProgress = tLabelMs < 0 ? 0 : Math.min(1, Math.max(1e-4, tLabelMs / TIMER_BONUS_LABEL_MS));
    // `[WXG-T-1294]` 包 D2 三项呈现投影（非激活期中性值；`reduceMotion` 直接退化归 0）。
    const reduceMotion = this._host.reduceMotion === true;
    const curtainMs = pv.curtainElapsedMs;
    if (reduceMotion || curtainMs < 0) s.curtainProgress = 0;
    else if (curtainMs <= LEVEL_ENTER_CURTAIN_HOLD_MS) s.curtainProgress = 1e-4;
    else s.curtainProgress = Math.min(1, Math.max(1e-4, (curtainMs - LEVEL_ENTER_CURTAIN_HOLD_MS) / LEVEL_ENTER_CURTAIN_MS));
    const dropLive = !reduceMotion && pv.deselectDropElapsedMs >= 0 && pv.deselectDropElapsedMs < DESELECT_DROP_MS;
    s.deselectDropKind = dropLive ? pv.deselectDropKind : 0;
    s.deselectDropRow = dropLive && pv.deselectDropKind === 1 ? pv.deselectDropRow : -1;
    s.deselectDropCol = dropLive && pv.deselectDropKind === 1 ? pv.deselectDropCol : -1;
    s.deselectDropSlot = dropLive && pv.deselectDropKind === 2 ? pv.deselectDropSlot : -1;
    let dropLift = 0;
    if (dropLive && pv.deselectDropStartLift > 0) {
      const t = Math.min(1, pv.deselectDropElapsedMs / DESELECT_DROP_MS);
      const start = pv.deselectDropStartLift < 0 ? 0 : pv.deselectDropStartLift > 1 ? 1 : pv.deselectDropStartLift;
      const u = 1 - t;
      dropLift = start * u * u;
    }
    s.deselectDropLift = dropLift;
    s.trayExpandProgress = reduceMotion || pv.trayExpandElapsedMs < 0 ? 0 : Math.min(1, pv.trayExpandElapsedMs / TRAY_EXPAND_MS);
    s.trayExpandFromRows = reduceMotion || pv.trayExpandElapsedMs < 0 ? 0 : pv.trayExpandFromRows;
  }

  /**
   * `[WXG-T-1147]` 旧 groupLand 队列扫拍（`FlightPool.stepLandings` 回调）：抽稀门与 flight 路径
   * 同口径（地板 ∨ 已发拍数上限，末拍强制放行；自适应档 = 队列登记颗数），发声时刻写 `_flightBeatAtMs`。
   */
  private _fireGroupLandBeat(i: number, last: boolean, count: number): void {
    const cadence = placeCadenceForBatch(count);
    if (
      last ||
      (this._pulseClock - this._flightBeatAtMs >= cadence.minIntervalSec * 1000 &&
        i < cadence.maxBeats - 1)
    ) {
      this._flightBeatAtMs = this._pulseClock;
      this._host.placeBeat?.(this._flightPool.samplePentatonicRateAt(i), i % 2 === 0 || last, last, i);
    }
  }

  /**
   * `[WXG-T-1290]` 取回触槽拍（`sfx_tray_land`）—— 与落子音阶通道**硬隔离**：
   * 1–2 颗仅末珠奏 1 声；≥3 颗首颗记时基、末颗距首颗 ≥ `AUDIO_TRAY_LAND_MIN_INTERVAL` 才补末声。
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

  /** `[WXG-T-1154]` 触底拍步进：同批逐拍 +1 爬升五声音阶（半档插值）；游标按批隔离（双槽）；`batchSize` 缺省 1。 */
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
    // [WXG-T-1286] 抽稀门改自适应档（`placeCadenceForBatch` 预分配冻结对象）；末珠拍强制放行。
    const cadence = placeCadenceForBatch(batchSize);
    if (!lastInBatch && (now - this._flightBeatAtMs < cadence.minIntervalSec * 1000 || fired >= cadence.maxBeats - 1)) {
      return;
    }
    // `[WXG-T-1349]` 收官期基调 +1 档（偏移由宿主 `setEndgameAudio` 维护；越界钳数组尾档）。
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
}
