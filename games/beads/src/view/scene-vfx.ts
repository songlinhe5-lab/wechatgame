/**
 * 场景级 VFX 包络（WXG-T-146 · T-128「动态质感章」落码②）。
 *
 * 规格正本：`art/assets-spec.md` §1.6.3（`vfx_powerup_sweep`）与 §1.6.4（`vfx_complete_wave`）；
 * 毫秒真源：`design/ux/ux-spec.md` §5「道具生效」400ms /「过关庆祝」800ms + 20ms/列。
 *
 * 本模块只放**纯函数**（进度 → 几何/幅值），不 import `cc`/DOM/`wx`、不持任何状态（L3/L5）；
 * 命令发射留在 `view-model.ts`，逐帧计时槽留在 `game/beads-game.ts`。
 *
 * G2′（§1.6.2a 解环器归位）的相 B **不在此重列落座公式** —— 规格写「逐字复用 §1.6.1」
 * ⇒ 直接调 `bead-render.ts::fillPopEnvelope`；本模块只给逐颗的**局部相位与环 α**。
 *
 * ─────────────────────────────────────────────────────────────────────────
 * **Wave F4d 切片后本文件 = 纯 re-export 门面**（WXG-T-1407，零逻辑、零行为改动）：
 *  · 实现体住 `view/scene-vfx/`：
 *    - `board-and-wave.ts` —— 解环器 / 成组落座 / 选中抬起 / 扫光 / 波纹（G2′/§5/G3/G4）；
 *    - `finale-and-confetti.ts` —— 烫豆终章 / 轻压 / 结算彩带（G8/G7/G6）；
 *    - `impact-and-powerups.ts` —— 触底打击 / 飞行手感 / 三道具演出（WXG-T-1285/1290）；
 *    - `ui-motion-and-hints.ts` —— 飞钟 / 弹跳 / 滚动 / 卷帘 / 托盘抽屉 / 告急钟（WXG-T-1291/1294/1350）。
 *  · 全部 54 项既有导出（45 值 + 9 类型）在本文件显式转发，公共签名与值逐字节不变；
 *    调用方仍只 import `view/scene-vfx.js`（门面 = 唯一入口）。
 *  · `ease*`/`clamp`/`clamp01` 私有工具在各子片内留逐字同构副本（F4b 判例，⛔ 共享 runtime 模块）。
 */

// #region board-and-wave
export {
    solverHintAlpha,
    solverBeadProgress,
    groupLandSpreadMs,
    groupLandOffsetMs,
    groupLandPerBeadMs,
    groupLandDropDy,
    liftStaggerPhase,
    liftEase,
    SWEEP_LAYER_COUNT,
    sweepCenterX,
    sweepQuad,
    waveWindowMs,
    waveEnvelope,
    colorWavePulse,
} from './scene-vfx/board-and-wave.js';
export type { WaveEnvelope } from './scene-vfx/board-and-wave.js';
// #endregion

// #region finale-and-confetti
export {
    ironFinaleEnvelope,
    ironCellFuseProgress,
    deniedPressScale,
    confettiBaseX,
    confettiPhaseDeg,
    confettiSpawnY,
    confettiIsForeground,
    confettiFrame,
    confettiQuad,
} from './scene-vfx/finale-and-confetti.js';
export type { IronFinaleState, ConfettiBeadState } from './scene-vfx/finale-and-confetti.js';
// #endregion

// #region impact-and-powerups
export {
    impactSquashEnvelope,
    impactRingEnvelope,
    batchPulseScale,
    neighborRippleScale,
    flightArcScale,
    ironPowerupEnvelopeInto,
    sieveRattleOffsetX,
    sieveHopLiftPx,
    brushStreamlinePointInto,
} from './scene-vfx/impact-and-powerups.js';
export type {
    ImpactSquashState,
    ImpactRingState,
    IronPowerupEnvelope,
} from './scene-vfx/impact-and-powerups.js';
// #endregion

// #region ui-motion-and-hints
export {
    timeFlyPointInto,
    timerBounceScale,
    rollDisplayInt,
    curtainSlideFraction,
    curtainOverlayAlpha,
    deselectDropLiftRatio,
    trayExpandDisplayHeight,
    trayExpandRowAlpha,
    sandwichRingWidths,
    LOCATE_PULSE_MIN_START_RADIUS_PX,
    LOCATE_PULSE_MIN_RADIUS_PX,
    locatePulseScreenRadius,
    urgentClockEnvelope,
} from './scene-vfx/ui-motion-and-hints.js';
export type {
    TimeFlyPoint,
    SandwichRingWidths,
    UrgentClockState,
} from './scene-vfx/ui-motion-and-hints.js';
// #endregion
