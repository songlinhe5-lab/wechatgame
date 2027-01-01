/**
 * 快照分片 · 片五 · 特效与反馈时序（单调进度 + 定长槽；曲线在 view 侧推导，L5）。
 * WXG-T-1375：按 `FX_SHARD_FIELDS` 自 `game/state.ts` 拆出；子片零互引，引 state 类型用 `import type`。
 */

import type { AllPowerupType, PowerupType } from '../../config/tuning/gameplay-powerups.js';
import { COMBO_TOAST_POOL_MAX } from '../../config/tuning/motion-feedback.js';
import { FLIGHT_POOL_MAX, IMPACT_POOL_MAX, TIME_FLY_POOL_MAX, TRAY_SHIFT_MAX_SLOTS } from '../../config/tuning/motion-flight.js';
import { DENIED_MAX_CELLS } from '../../config/tuning/motion-hint.js';
import { GROUP_LAND_MAX, POWERUP_SWAP_ARC_MAX, SIEVE_RASTER_MAX_CELLS, SOLVER_MAX_CELLS } from '../../config/tuning/motion-solver.js';
import { SIEVE_MAX_CANDIDATE_COLORS } from '../../systems/powerup-color-sieve.js';

import type { ColorCueMode } from '../state.js';

export interface FxSnapshotFields {
  /** S7 连击特效形态/进度/锚点（`''` = 无）。 */
  comboVfxKind: '' | 'particles' | 'pseudoShake' | 'burst';
  comboVfxProgress: number;
  /** 锚点：Lv1 粒子落子格心（无 = -1）。 */
  comboVfxRow: number;
  comboVfxCol: number;

  /** GAP-04/03/10 单调表现时钟（ms；PAUSED 不冻结表现）。 */
  pulseClock: number;
  /** GAP-04 `wrong` 态被拒格心（-1 = 无）+ 进度 0..1。 */
  wrongRow: number;
  wrongCol: number;
  wrongProgress: number;
  /** G1 `fill_pop` 落座回弹（-1/0 = 无；包络 view 侧推导）。 */
  placeRow: number;
  placeCol: number;
  placeProgress: number;
  /** §5 抬起斜坡进格量 0→1（缓动/reduceMotion 在 view）。 */
  liftProgress: number;
  /** [WXG-T-1146] Focus Dim 退让进格量 0→1。 */
  focusDimProgress: number;
  /** G2′ `solver_restore` 序列进度（0 = 不播；ms = progress × solverSequenceMs）。 */
  solverProgress: number;
  /** 相 A 点名格（≤ `SOLVER_MAX_CELLS`；预警期仍错位）。 */
  solverCellRows: number[];
  solverCellCols: number[];
  solverCellCount: number;
  /** `[WXG-T-1290]` 三道具演出标量：kind/progress + 烫熨窗锚 + 扫豆刷起终点 + 解环器点名种。 */
  powerupFxKind: '' | PowerupType;
  powerupFxProgress: number;
  powerupIronRow: number;
  powerupIronCol: number;
  powerupIronRows: number;
  powerupIronCols: number;
  powerupBrushFromSlot: number;
  powerupBrushToRow: number;
  powerupBrushToCol: number;
  /** 道具瞄准引导状态（idle 时全 '' / -1 / 0，金样零漂移）。 */
  aimingPowerup: '' | PowerupType;
  aimingRow: number;
  aimingCol: number;
  aimingCount: number;
  aimingFragCount: number;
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
  sieveFunnelElapsedMs: number;
  sieveFunnelTotalMs: number;
  sieveFunnelGatherMs: number;
  sieveFunnelChurnEndMs: number;
  sieveFunnelHubRow: number;
  sieveFunnelHubCol: number;
  sieveFunnelColorIdx: number;
  sieveFunnelCount: number;
  sieveFunnelSrcKind: number[];
  sieveFunnelSrcA: number[];
  sieveFunnelSrcB: number[];
  /** 定格沙漏跨屏彗星与冰霜波进度（0 = 非激活）。 */
  hourglassFxProgress: number;
  /** 道具结算浮牌（空串/0 = 非激活）。 */
  powerupPlaqueText: string;
  powerupPlaqueProgress: number;
  powerupPlaqueKind: '' | AllPowerupType;
  /** 抖豆筛 A2 ① 局部筛圈圆心与半径（格数）。 */
  powerupSieveRow: number;
  powerupSieveCol: number;
  powerupSieveRadius: number;
  /** 换珠爆发弧光定长池（stride 5: fromRow,fromCol,toRow,toCol,colorIdx）。 */
  swapArcCount: number;
  swapArcData: number[];
  solverPowerupKind: '' | 'windowRestore' | 'randomRestore';
  /** 相 B 落座格（等长；`step` = 序列第几颗，view 算 80ms 错峰）。 */
  solverLandRows: number[];
  solverLandCols: number[];
  solverLandSteps: number[];
  solverLandOldColors: number[];
  solverLandCount: number;
  /** [T-244] 组归位落座队列（`step` = BFS 序号；`elapsedMs` 单调时钟）。 */
  groupLandRows: number[];
  groupLandCols: number[];
  groupLandSteps: number[];
  groupLandCount: number;
  groupLandElapsedMs: number;
  /** [T-244] 托盘进珠：槽位 / 序号配对（count / elapsedMs）。 */
  trayLandSlots: number[];
  trayLandSteps: number[];
  trayLandCount: number;
  trayLandElapsedMs: number;
  /** [WXG-T-1149] 飞行池（`FLIGHT_POOL_MAX`；`kind` 1 盘→托/2 托→盘/3 盘→盘；`progress` 到顶恒 1，`popProgress` 驱 fillPop）。 */
  flightKinds: number[];
  flightFromRows: number[];
  flightFromCols: number[];
  flightToRows: number[];
  flightToCols: number[];
  flightSlots: number[];
  flightColors: number[];
  flightProgress: number[];
  flightPopProgress: number[];
  flightCount: number;
  /** G3 道具扫光单调标量（0 = 不绘制）。 */
  sweepProgress: number;
  /** G6 结算彩带单调标量（44 枚由 idx 派生）。 */
  confettiProgress: number;
  /** G4 过关波浪 0..1（[WXG-T-1164] 改挂 3 段烫熨；兼结算延迟门）。 */
  waveProgress: number;
  /** [WXG-T-1164] 烫熨融合定型位（保持到离开 `level-clear`）。 */
  ironFused: boolean;
  /** `[WXG-T-1482]` 过关结算三阶段档位：`true` = 首次 3★ 完整尊享版（熨斗 + 3 组烟花）；`false` = 缩减版。 */
  ironFinaleGrand?: boolean;
  /** [T-244] 单色齐备进度 0..1（`jump` 让位期恒 0）+ 主角色 + 表达档（view 只读）。 */
  colorWaveProgress: number;
  colorWaveColorIdx: number;
  colorCueMode: ColorCueMode;
  /** [T-244] 已齐备色位图（bit `colorIdx`）。 */
  colorLockedMask: number;
  /** G7 轻压定长槽（`DENIED_MAX_CELLS`；`row = -1` 空槽；`progress` 0..1）。 */
  deniedRows: number[];
  deniedCols: number[];
  deniedProgress: number[];
  deniedCount: number;
  /** `[WXG-T-1151]` 满槽告警进度 0..1（`FeedbackFx`）。 */
  trayFullAlertProgress: number;
  /** `[WXG-T-1205]` 定位收拢脉冲（非激活 -1 / 0）。 */
  locatePulseRow: number;
  locatePulseCol: number;
  locatePulseColorIdx: number;
  locatePulseProgress: number;
  /** `[WXG-T-1349]` 寻珠三源(0-3) / 目标种类(0-3) / 驻留进度。 */
  locatePulseSource: number;
  locatePulseKind: number;
  locateHoldProgress: number;
  /** `[WXG-T-1359]` 主动寻珠已过 ms + 飞萤起点（非主动 0）。 */
  locateActiveElapsedMs: number;
  locateFireflyOriginX: number;
  locateFireflyOriginY: number;
  /** `[WXG-T-1359]` 开局轻飘小标进度 / 文案（非激活 0 / `''`）。 */
  openingTagProgress: number;
  openingTagText: string;
  /** `[WXG-T-1349]` 单色深红烫环单槽（非激活 -1 / 0 / 0）。 */
  colorCompleteRingRow: number;
  colorCompleteRingCol: number;
  colorCompleteRingColorIdx: number;
  colorCompleteRingProgress: number;
  /** `[WXG-T-1285]` 冲击环池（`IMPACT_POOL_MAX` = 16；`tier` 0/1/2）。 */
  impactCount: number;
  impactRows: number[];
  impactCols: number[];
  impactColors: number[];
  impactProgress: number[];
  impactTiers: number[];
  /** `[WXG-T-1285]` 整盘轻缩脉冲（`progress` 0..1 / `tier`）。 */
  batchPulseProgress: number;
  batchPulseTier: number;
  /** `[WXG-T-1285]` 邻珠涟漪中心（`-1` = 非激活）。 */
  rippleCenterRow: number;
  rippleCenterCol: number;
  rippleElapsedMs: number;
  rippleTier: number;
  /** `[WXG-T-1286]` 工艺飘字池（`COMBO_TOAST_POOL_MAX` = 4；`streak/tier` 供文案，零分数）。 */
  comboToastCount: number;
  comboToastStreaks: number[];
  comboToastTiers: number[];
  comboToastRows: number[];
  comboToastCols: number[];
  comboToastProgress: number[];
  /** `[WXG-T-1291]` 飘字跳分（定长 4 槽）。 */
  comboToastPoints: number[];
  /** `[WXG-T-1286]` 续连微脉冲单槽（200ms；`-1` 非激活）。 */
  comboPulseProgress: number;
  comboPulseTier: number;
  comboPulseRow: number;
  comboPulseCol: number;
  /** `[WXG-T-1424 · #18]` 心流连击胶囊暴击弹跳 + 粒子进度 0..1（0 = 无）。 */
  flowComboCritProgress: number;
  /** `[WXG-T-1291]` +Xs 飞钟池（`TIME_FLY_POOL_MAX` = 4；`reason` 0 清色奖秒 / 1 心流加时）。 */
  timeFlyCount: number;
  timeFlySeconds: number[];
  timeFlyReason: number[];
  timeFlyRows: number[];
  timeFlyCols: number[];
  timeFlyProgress: number[];
  /** `[WXG-T-1291]` 倒计时胶囊弹跳 0..1。 */
  timerBounceProgress: number;
  /** `[WXG-T-1428]` Scene 5 落钟强化：kind(1 心流奖励/2 连击加时) / 累加秒 / 轻标进度 / 金闪进度（0 = 无）。 */
  timerBonusKind: number;
  timerBonusSeconds: number;
  timerBonusProgress: number;
  timerFlashProgress: number;
  /** `[WXG-T-1294]` 进关卷帘进度 0..1。 */
  curtainProgress: number;
  /** `[WXG-T-1294]` 取消选中缓落单槽（`kind` 0/1/2；行列/槽位 `-1`）。 */
  deselectDropKind: number;
  deselectDropRow: number;
  deselectDropCol: number;
  deselectDropSlot: number;
  deselectDropLift: number;
  /** `[WXG-T-1294]` 托盘抽屉展开进度 0..1 + 旧行数。 */
  trayExpandProgress: number;
  trayExpandFromRows: number;
  /** 托盘重排滑行/跨行跳槽补位快照（默认 false / -1 / 0）。 */
  trayShiftActive: boolean;
  trayShiftFrom: number[];
  trayShiftProgress: number[];
}

/** Build the fx shard's initial values (same object shape as the flattened snapshot). */
export function createFxShard(): FxSnapshotFields {
  return {
    comboVfxKind: '',
    comboVfxProgress: 0,
    comboVfxRow: -1,
    comboVfxCol: -1,
    pulseClock: 0,
    wrongRow: -1,
    wrongCol: -1,
    wrongProgress: 0,
    placeRow: -1,
    placeCol: -1,
    placeProgress: 0,
    liftProgress: 0,
    // Focus Dim 斜坡：0 = 不退让（默认帧零漂移）。
    focusDimProgress: 0,
    // G2′：预分配容量 ⇒ 逐帧只写值；上界 = SOLVER_MAX_CELLS 与其 2 倍。
    solverProgress: 0,
    solverCellRows: new Array<number>(SOLVER_MAX_CELLS).fill(-1),
    solverCellCols: new Array<number>(SOLVER_MAX_CELLS).fill(-1),
    solverCellCount: 0,
    // 三道具演出默认帧零变动：标量全 '' / 0 / -1。
    powerupFxKind: '',
    powerupFxProgress: 0,
    powerupIronRow: -1,
    powerupIronCol: -1,
    powerupIronRows: 0,
    powerupIronCols: 0,
    powerupBrushFromSlot: -1,
    powerupBrushToRow: -1,
    powerupBrushToCol: -1,
    aimingPowerup: '',
    aimingRow: -1,
    aimingCol: -1,
    aimingCount: 0,
    aimingFragCount: 0,
    aimingColorIdx: -1,
    aimingTotalForColor: 0,
    aimingCanFinishColor: false,
    aimingColorCount: 0,
    aimingColors: new Array<number>(SIEVE_MAX_CANDIDATE_COLORS).fill(-1),
    aimingColorFinishMask: 0,
    aimingTrayMaskLo: 0,
    aimingTrayMaskHi: 0,
    aimingTrayCap: 0,
    aimingTrayHolding: 0,
    sieveRasterElapsedMs: -1,
    sieveRasterColorIdx: -1,
    sieveRasterCount: 0,
    sieveRasterCells: new Array<number>(SIEVE_RASTER_MAX_CELLS * 2).fill(-1),
    sieveRasterMinDiag: 0,
    sieveRasterSpanDiag: 1,
    sieveFunnelElapsedMs: -1,
    sieveFunnelTotalMs: 0,
    sieveFunnelGatherMs: 420,
    sieveFunnelChurnEndMs: 760,
    sieveFunnelHubRow: -1,
    sieveFunnelHubCol: -1,
    sieveFunnelColorIdx: -1,
    sieveFunnelCount: 0,
    sieveFunnelSrcKind: new Array<number>(48).fill(0),
    sieveFunnelSrcA: new Array<number>(48).fill(-1),
    sieveFunnelSrcB: new Array<number>(48).fill(-1),
    hourglassFxProgress: 0,
    powerupPlaqueText: '',
    powerupPlaqueProgress: 0,
    powerupPlaqueKind: '',
    powerupSieveRow: -1,
    powerupSieveCol: -1,
    powerupSieveRadius: 0,
    swapArcCount: 0,
    swapArcData: new Array<number>(POWERUP_SWAP_ARC_MAX * 5).fill(-1),
    solverPowerupKind: '',
    solverLandRows: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
    solverLandCols: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
    solverLandSteps: new Array<number>(SOLVER_MAX_CELLS * 2).fill(-1),
    solverLandOldColors: new Array<number>(SOLVER_MAX_CELLS * 2).fill(0),
    solverLandCount: 0,
    // 与 game 侧队列同一常量（GROUP_LAND_MAX）。
    groupLandRows: new Array<number>(GROUP_LAND_MAX).fill(-1),
    groupLandCols: new Array<number>(GROUP_LAND_MAX).fill(-1),
    groupLandSteps: new Array<number>(GROUP_LAND_MAX).fill(-1),
    groupLandCount: 0,
    groupLandElapsedMs: 0,
    trayLandSlots: [],
    trayLandSteps: [],
    trayLandCount: 0,
    trayLandElapsedMs: 0,
    flightKinds: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightFromRows: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightFromCols: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightToRows: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightToCols: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightSlots: new Array<number>(FLIGHT_POOL_MAX).fill(-1),
    flightColors: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightProgress: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightPopProgress: new Array<number>(FLIGHT_POOL_MAX).fill(0),
    flightCount: 0,
    sweepProgress: 0,
    confettiProgress: 0,
    waveProgress: 0,
    ironFused: false,
    ironFinaleGrand: false,
    colorWaveProgress: 0,
    colorWaveColorIdx: 0,
    colorCueMode: 'pulse',
    colorLockedMask: 0,
    // G7：与 solver 数组同判例，预分配 ⇒ 逐帧只写值。
    deniedRows: new Array<number>(DENIED_MAX_CELLS).fill(-1),
    deniedCols: new Array<number>(DENIED_MAX_CELLS).fill(-1),
    deniedProgress: new Array<number>(DENIED_MAX_CELLS).fill(0),
    deniedCount: 0,
    // 满槽告警初值 0（非告警期 ⇒ 默认帧零图元）。
    trayFullAlertProgress: 0,
    // 定位脉冲初值（非激活期 ⇒ 默认帧零图元）。
    locatePulseRow: -1,
    locatePulseCol: -1,
    locatePulseColorIdx: 0,
    locatePulseProgress: 0,
    // 三源/种类/驻留 + 单色烫环初值（非激活 ⇒ 默认帧零图元）。
    locatePulseSource: 0,
    locatePulseKind: 0,
    locateHoldProgress: 0,
    // 主动寻珠时间轴 + 飞萤起点 + 开局小标初值（非激活）。
    locateActiveElapsedMs: 0,
    locateFireflyOriginX: 0,
    locateFireflyOriginY: 0,
    openingTagProgress: 0,
    openingTagText: '',
    colorCompleteRingRow: -1,
    colorCompleteRingCol: -1,
    colorCompleteRingColorIdx: 0,
    colorCompleteRingProgress: 0,
    // 冲击环池 + 批量脉冲 + 邻珠涟漪：构造期预分配，标量初值 0 / -1。
    impactCount: 0,
    impactRows: new Array<number>(IMPACT_POOL_MAX).fill(-1),
    impactCols: new Array<number>(IMPACT_POOL_MAX).fill(-1),
    impactColors: new Array<number>(IMPACT_POOL_MAX).fill(0),
    impactProgress: new Array<number>(IMPACT_POOL_MAX).fill(0),
    impactTiers: new Array<number>(IMPACT_POOL_MAX).fill(0),
    batchPulseProgress: 0,
    batchPulseTier: 0,
    rippleCenterRow: -1,
    rippleCenterCol: -1,
    rippleElapsedMs: -1,
    rippleTier: 0,
    // 工艺飘字池（定长 4 槽）+ 续连微脉冲单槽（初始全空）。
    comboToastCount: 0,
    comboToastStreaks: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboToastTiers: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboToastRows: new Array<number>(COMBO_TOAST_POOL_MAX).fill(-1),
    comboToastCols: new Array<number>(COMBO_TOAST_POOL_MAX).fill(-1),
    comboToastProgress: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboToastPoints: new Array<number>(COMBO_TOAST_POOL_MAX).fill(0),
    comboPulseProgress: 0,
    comboPulseTier: 0,
    comboPulseRow: -1,
    comboPulseCol: -1,
    flowComboCritProgress: 0,
    // 通用 +Xs 飞钟池（定长 4 槽）+ 胶囊弹跳（初始全空）。
    timeFlyCount: 0,
    timeFlySeconds: new Array<number>(TIME_FLY_POOL_MAX).fill(0),
    timeFlyReason: new Array<number>(TIME_FLY_POOL_MAX).fill(0),
    timeFlyRows: new Array<number>(TIME_FLY_POOL_MAX).fill(-1),
    timeFlyCols: new Array<number>(TIME_FLY_POOL_MAX).fill(-1),
    timeFlyProgress: new Array<number>(TIME_FLY_POOL_MAX).fill(0),
    timerBounceProgress: 0,
    timerBonusKind: 0,
    timerBonusSeconds: 0,
    timerBonusProgress: 0,
    timerFlashProgress: 0,
    // 进关卷帘 / 取消选中缓落 / 托盘抽屉展开（初始中性）。
    curtainProgress: 0,
    deselectDropKind: 0,
    deselectDropRow: -1,
    deselectDropCol: -1,
    deselectDropSlot: -1,
    deselectDropLift: 0,
    trayExpandProgress: 0,
    trayExpandFromRows: 0,
    trayShiftActive: false,
    trayShiftFrom: new Array<number>(TRAY_SHIFT_MAX_SLOTS).fill(-1),
    trayShiftProgress: new Array<number>(TRAY_SHIFT_MAX_SLOTS).fill(0),
  };
}
