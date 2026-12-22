/**
 * 棋盘网格绘制域（[WXG-T-1380 · Wave C1] spec §3.2）：`#region grid`（drawGrid / drawDashedLine /
 * drawImpactEffects）及其独占热路径 scratch 与格级辅助，自 `view/play-page.ts` **逐字搬出**。
 *
 * 依赖红线（R-1-child-to-host）：⛔ 严禁 `import '../play-page.js'`；跨域共用纯工具一律走
 * `./shared.js`（单向）。绘制调用序 / 命令流与 Base 逐字节等价（ui-golden + ux03 对拍为门）；
 * 热路径零分配（scratch 全模块级）、零裸 hex（色值走 palette / token / withAlpha）。
 */

/** 四角星 8 顶点 = 16 float（`number[]` 保 double 精度，`starPointsInto` 头注）。 */
import type { RenderModelBuilder } from '@wxgame/framework';
import {
    BEAD_SIZE_SMALL,
    BEAD_DRAW_INSET,
    BEAD_DRAW_INSET_SMALL,
    COLOR_WAVE_COL_DELAY_MS,
    COLOR_WAVE_FLASH_MS,
    COLOR_WAVE_GLAZE_ALPHA,
    COLOR_WAVE_LIFT_PX,
    COLOR_WAVE_LOCK_RING_ALPHA,
    COLOR_WAVE_MS,
    COLOR_WAVE_RING_ALPHA,
    COLOR_WAVE_RING_LINEWIDTH,
    COLOR_WAVE_SWEEP_MS,
    CONFETTI_GOLDEN_ANGLE,
    CONFETTI_W,
    DANGER_PULSE_MS,
    DENIED_RING_LINEWIDTH,
    DESIGN_W,
    FLIGHT_KIND_BOARD_TO_TRAY,
    FLIGHT_POOL_MAX,
    FOCUS_BLOCK_RING_ALPHA_MAX,
    FOCUS_BLOCK_RING_ALPHA_MIN,
    FOCUS_BLOCK_RING_ALPHA_STATIC,
    FOCUS_RING_LINEWIDTH,
    FOCUS_RING_PERIOD_MS,
    FOCUS_RING_STYLES,
    GROUP_LAND_DROP_PX,
    HINT_STYLE_TIER,
    IMPACT_SPARK_BIG_COUNT,
    IMPACT_SPARK_MED_COUNT,
    IRON_BULGE_RATIO,
    IRON_PAPER_BASE_ALPHA,
    IRON_PAPER_EDGE_ALPHA,
    IRON_PEEL_DRIFT_PX,
    IRON_SHEEN_ALPHA,
    IRON_SPARKLE_COUNT,
    IRON_STEAM_COUNT,
    IRON_STEAM_CYCLES,
    IRON_STEAM_RISE_PX,
    IRON_STEAM_R_PX,
    LOCATE_ACTIVE_CUTOUT_END_MS,
    LOCATE_ACTIVE_CUTOUT_START_MS,
    LOCATE_CUTOUT_MAX_ALPHA,
    LOCATE_PULSE_MS,
    PUZZLE_BAND,
    SELECT_LIFT_ANGLE,
    SELECT_LIFT_PX,
    SWEEP_WIDTHS,
    TILE_BLEED,
    WAVE_BEAD_LOD_LAYERS,
    WRONG_FADE_IN_MS,
    WRONG_FADE_OUT_MS,
    WRONG_FX_MS,
    WRONG_HOLD_MS,
    WRONG_SHAKE_PX,
    colorWaveColDelayMs,
    solverSequenceMs,
    type HintStyleTier,
} from '../../config/tuning.js';
import { DBG_HIDE_BEADS, DBG_HIDE_BOARD } from '../../config/debug-flags.js';
import type { BeadsSnapshot } from '../../game/state.js';
import {
    BEAD_CARD,
    SELECTED_SHADOW_ALPHA,
    drawDebugCellOutline,
    drawEmptySocket,
    drawFilledBead,
    drawGhostSymbol,
    drawLockedBead,
    drawStateRing,
    drawTargetTile,
    fillPopEnvelope,
    type FillPopEnvelope,
    type FilledBeadOptions,
    type TargetTileOptions,
} from '../bead-render.js';
import { drawBoardOutline, drawBoardRimHalo } from '../bead-outline.js';
import {
    BEAD_HIGHLIGHT_HEX,
    beadColorOf,
    cueInkOf,
    endpointOf,
    withAlpha,
    type BeadInks,
    type BeadsPalette,
} from '../palette.js';
import {
    colorWavePulse,
    deniedPressScale,
    groupLandDropDy,
    groupLandOffsetMs,
    groupLandPerBeadMs,
    impactRingEnvelope,
    impactSquashEnvelope,
    ironCellFuseProgress,
    ironFinaleEnvelope,
    liftEase,
    liftStaggerPhase,
    locatePulseScreenRadius,
    neighborRippleScale,
    sandwichRingWidths,
    sieveHopLiftPx,
    sieveRattleOffsetX,
    solverBeadProgress,
    solverHintAlpha,
    waveEnvelope,
    waveWindowMs,
    type ImpactRingState,
    type ImpactSquashState,
    type IronFinaleState,
    type WaveEnvelope,
} from '../scene-vfx.js';
import { starPointsInto } from '../shape-utils.js';
import { UI_FONT, bodyFont } from '../ui-theme.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../config/wood-palette.js';
import { resolveBeadIronGlazeAlpha, resolveBeadMaterialImpact, resolveBeadSettleGlint } from '../../config/bead-material-feedback.js';
import { DEFAULT_VFX_THEME, GOLD_STARDUST_FLASH_MAX_MS, type VfxTheme } from '../../config/vfx-themes.js';
import { drawEndgameMultiGlow, drawLocateCutoutOverlay, drawLocateFirefly } from '../locate-vfx.js';
import {
    breathe,
    celadonRimAlpha,
    comboBoardRect,
    comboBoardRectInto,
    drawIdleHintRing,
    drawLiftShadowOn,
    hintAlpha,
    ironBandQuad,
    ironBandOut,
    PLAN_D_URGENT_GLOW,
    selectLiftScale,
    solverLandStep,
    urgentRimAlpha,
} from './shared.js';
const ironStarPts: number[] = new Array(16).fill(0);
// `[WXG-T-1357 · spec §2.6]` `gold-stardust` 金箔星尘 6 枚四角星顶点 scratch（模块级复用零分配）。
const goldStardustStarPts: number[] = new Array(16).fill(0);
const GOLD_STARDUST_SPARK_COUNT = 6;

// [WXG-T-1164 · T-Fix-03 / WXG-T-1353] 烫熨包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建；
// `ironFinaleEnvelope` 无条件覆写全 9 字段 ⇒ 静态帧亦无跨帧粘连）。
const ironStateScratch: IronFinaleState = {
    active: false,
    stage: 0,
    elapsedMs: 0,
    sweepProgress: 0,
    paperAlpha: 0,
    paperDropProgress: 0,
    peelProgress: 0,
    liftScale: 1,
    sparkleProgress: 0,
};
// `[WXG-T-1285 · spec §3.5]` J1-1 冲击包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建）；
// `impactSquashEnvelope` / `impactRingEnvelope` 每次调用全字段覆写 ⇒ 无跨帧残值（T-Fix-03 判例）。
const impactScratch: ImpactSquashState = { scaleX: 1, scaleY: 1, flashAlpha: 0 };
const impactRingScratch: ImpactRingState = { radiusRatio: 0, alpha: 0 };

/** `[WXG-T-1350 · M1]` 落座 `surface-sheen` 斜掠高光四边形 scratch（8 float，热路径零分配）。 */
const glintSheenPts: number[] = new Array(8).fill(0);

/** `[WXG-T-1350 · E1]` smart 源轻细环闪过窗（320ms，`locatePulseProgress` 归一后 ≤ 320/700）。 */
const LOCATE_SMART_RING_MS = 320;

/** `[WXG-T-1359 · spec §2.2]` 学徒 1 阶残局提示格四角微发光角标（D1 静态）。 */
function drawApprenticeEndgameCornerMarks(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    cell: number,
    palette: BeadsPalette,
    pulseClock: number,
    reduceMotion: boolean,
): void {
    const breathe = reduceMotion ? 0 : Math.sin((pulseClock / 1200) * Math.PI * 2);
    const alpha = reduceMotion ? 0.65 : 0.65 + 0.2 * breathe;
    const offset = cell * 0.34;
    const r = Math.max(2, cell * 0.07);
    const ink = withAlpha(palette.hintBlue, alpha);
    builder.circle(cx - offset, cy - offset, r, { fill: ink });
    builder.circle(cx + offset, cy - offset, r, { fill: ink });
    builder.circle(cx - offset, cy + offset, r, { fill: ink });
    builder.circle(cx + offset, cy + offset, r, { fill: ink });
}

/**
 * [2026-12-20 用户裁定] 落子提示环（选中同色可落空格，双档实现，默认 `'A'`，一键切 `'B'`）：
 * - 柔和同色内衬填充 + 暖白外衬 + 加粗 `focusInk` 主环（浅色珠在暖纸底上清晰可辨）。
 * - `'B'` 档叠轻微外扩缩放（D1 退静态）。
 */
function drawFocusTargetRing(
    builder: RenderModelBuilder,
    cx: number,
    cy: number,
    size: number,
    focusInk: string,
    palette: BeadsPalette,
    clock: number,
    reduce: boolean,
    tier: HintStyleTier = HINT_STYLE_TIER,
): void {
    const style = FOCUS_RING_STYLES[tier];
    const a = reduce ? style.alphaStatic : breathe(clock, style.periodMs, style.alphaMin, style.alphaMax);
    const span = Math.max(0.001, style.alphaMax - style.alphaMin);
    const norm = (a - style.alphaMin) / span;
    const s = reduce
        ? size * (style.sizeScale + (style.sizePulseGain > 0 ? style.sizePulseGain * 0.67 : 0))
        : size * (style.sizeScale + style.sizePulseGain * norm);
    const fillSize = size * style.fillScale;
    const fillRadius = Math.round(fillSize * BEAD_CARD.radius);
    builder.rect(cx - fillSize / 2, cy - fillSize / 2, fillSize, fillSize, {
        fill: withAlpha(focusInk, style.fillAlpha * a),
        radius: fillRadius,
    });
    drawStateRing(builder, cx, cy, s, palette.panel, style.haloAlphaScale * a, style.haloLineWidth);
    drawStateRing(builder, cx, cy, s, focusInk, a, style.mainLineWidth);
}

/**
 * [WXG-T-1173 · spec §3.5] 闲置提示环命中判定（快照 `idleHint*` 已由投影只写**在带** pick，
 * view 无脑画环；托盘 pick 恒 `row/col = -1`、只认 `slot`）。定长 ≤ 3 线性扫，零分配。
 */
function idleRingForBoard(snap: BeadsSnapshot, row: number, col: number): boolean {
    for (let i = 0; i < snap.idleHintCount; i++) {
        if (snap.idleHintRows[i] === row && snap.idleHintCols[i] === col) return true;
    }
    return false;
}

/** [WXG-T-1146] 0 空格「挡路豆」外沿轻提示 α：同周期、波段更轻；D1 → 静态。 */
function focusBlockRingAlpha(clock: number, reduce: boolean): number {
    return reduce ? FOCUS_BLOCK_RING_ALPHA_STATIC : breathe(clock, FOCUS_RING_PERIOD_MS, FOCUS_BLOCK_RING_ALPHA_MIN, FOCUS_BLOCK_RING_ALPHA_MAX);
}

/**
 * `wrong` danger 描边**单次脉冲** α 包络（ux-spec §5:180，WXG-T-102/BD-29）：
 * 淡入 `WRONG_FADE_IN_MS`（ease-out）→ 峰值保持 `WRONG_HOLD_MS` → 淡出
 * `WRONG_FADE_OUT_MS`（ease-in），三段合计 `WRONG_FX_MS`＝200ms。一次 fx 窗口内
 * **单峰**：α 极值点 = 1（不往复）⇒ 配合 game 侧 `WRONG_FX_RESTART_GATE_MS` 重启门，
 * 有效闪烁 ≤2 次/秒（`systems-index §3.8`）。
 *
 * `p` = `wrongProgress` 归一化进度 0..1；按**毫秒分段**（分段常量取自 `config/tuning`），
 * 纯函数、零分配（无闭包 / 无中间集合）——`buildRenderModel` 每帧可达路径。
 */
function wrongFlashAlpha(p: number): number {
    const ms = p * WRONG_FX_MS;
    if (ms <= 0) return 0;
    if (ms < WRONG_FADE_IN_MS) {
        const t = ms / WRONG_FADE_IN_MS; // 0..1
        return t * (2 - t); // ease-out（进入）
    }
    const holdEnd = WRONG_FADE_IN_MS + WRONG_HOLD_MS;
    if (ms < holdEnd) return 1; // 峰值保持
    const t = (ms - holdEnd) / WRONG_FADE_OUT_MS; // 0..1
    return t >= 1 ? 0 : 1 - t * t; // ease-in（退出）
}

function flightIndexForBoard(snap: BeadsSnapshot, row: number, col: number): number {
  if (snap.flightCount <= 0) return -1;
  for (let i = 0; i < FLIGHT_POOL_MAX; i++) {
    const kind = snap.flightKinds[i];
    // `[WXG-T-1162 · TODO-UX-03 H2]` 盘→托飞行 `toRow/toCol = -1`（`feedback-fx::pushBoardToTray`），
    // 本就不可能匹配有效盘格 ⇒ 显式跳过，与 `drawGrid` 循环前的落盘包围盒短路口径一致。
    if (kind === 0 || kind === FLIGHT_KIND_BOARD_TO_TRAY) continue;
    if (snap.flightToRows[i] === row && snap.flightToCols[i] === col) return i;
  }
  return -1;
}

// #region grid 棋盘网格绘制
// ────────────────────────────────────────────────────────────────────── grid

/**
 * `[WXG-T-1350 · E3]` 折线虚线段（RenderModel 无 dash 描边 ⇒ 沿线按 4 长 / 3 隙切段发 `line`；零分配）。
 */
function drawDashedLine(
    builder: RenderModelBuilder,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: string,
    lineWidth: number,
): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) return;
    const ux = dx / len;
    const uy = dy / len;
    let t = 0;
    while (t < len) {
        const e = Math.min(len, t + 4);
        builder.line(x1 + ux * t, y1 + uy * t, x1 + ux * e, y1 + uy * e, stroke, lineWidth);
        t += 7;
    }
}

export function drawGrid(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    theme: VfxTheme = DEFAULT_VFX_THEME,
): void {
    // G1 `vfx_fill_pop`（WXG-T-128）：包络槽在**循环外**建一次（整帧共用，同一时刻至多一颗珠在落座）。
    const pop: FillPopEnvelope = {
        scale: 1,
        contactAlpha: 0,
        contactWidth: 0,
        shadowAlpha: 0,
        shadowDy: 0,
    };
    // G4 `vfx_complete_wave`（WXG-T-146）：同样**循环外**建槽，逐列覆写。
    // D1（`reduceMotion`）= 整条关停（§1.6.4）：合法性 = 结算面板本身即信息通道（A6）。
    // [WXG-T-1164] 旧 G4 逐列弹跳（`waveT` / `waveWindow`）**退役**：过关窗改挂 3 段式烫熨
    // 演出（`ironFinaleEnvelope` 消费同一条 `waveProgress`，分母 = 激活窗长）；`wave` 槽保留
    // 给单色齐备提示（`cwT`）—— 与 ux-spec §5「过关庆祝」行、assets-spec §1.6.4 指针注同批。
    const wave: WaveEnvelope = { scale: 1, dy: 0, active: false };
    // `[WXG-T-1164 · TODO-AV-01]` 烫熨演出状态（循环外建槽，热路径零分配；包络每帧全字段覆写）。
    // **静态默认门**：`waveProgress === 0 && !ironFused` ⇒ `ironOn = false` ⇒ 下游全走原分支，
    // 命令流逐字节不变（封箱 / 金样红线 S4-3）。
    const ironOn = snap.waveProgress > 0 || snap.ironFused;
    const ironState = ironStateScratch;
    // 无条件调用（[T-Fix-03]）：`waveProgress ≤ 0` 分支由包络自身把全字段归零，
    // 与模块级 scratch 组合 ⇒ 静态帧零分配且无跨帧残值。
    ironFinaleEnvelope(snap.waveProgress, snap.reduceMotion, ironState);
    const boardScale = ironState.active ? ironState.liftScale : 1;
    const boardW = snap.gridPitch * (snap.gridCols - 1) + snap.gridCell;
    const boardH = snap.gridPitch * (snap.gridRows - 1) + snap.gridCell;
    const boardX0 = snap.gridLeft;
    const boardY0 = snap.gridTop - boardH;
    const boardCx = boardX0 + boardW / 2;
    const boardCy = snap.gridTop - boardH / 2;
    // [T-244 十六批] 单色齐备提示（用户令「某色全部对齐 ⇒ 该色珠子从左到右跳一次」，十七批改紧，
    // 十八批按用户裁定拆成三档表达对比）：~~**不新建曲线** —— 三档都走 `waveEnvelope` 同一条单峰包络~~
    //（[WXG-T-1211 二十一批] 改判：`pulse` 单峰另走 `colorWavePulse` 快起慢落，`jump`/G4 仍共用
    //  `waveEnvelope` 本体逐字不变，K-053 旧口径留档），只换入参 + 一个**参与集**判定（珠色 == 主角色）。
    // `jump` 复用 `waveWindowMs`（与 G4 同式），`pulse` 用定长闪窗（十九批：光带横穿）；
    // 错峰量一律 = 列号 ⇒ 「从左到右」沿用 G4 语义。
    // D1（`reduceMotion`）分档：`jump` 走位移 ⇒ 与 G4 同口径整条关停；`pulse` 只走 α ⇒
    //   **不关停**（G2′ 相 A 纯 α 通道同判例），但取消往复 ⇒ 窗口内静态亮（下方 `cwFlash`）。
    const cue = snap.colorCueMode;
    // [T-244 二十批] 乘数 = 通道全长，与 `FeedbackFx._colorWaveTotalMs()` **必须同值**（否则光带被加速或尾列扫不到）。
    const cwTotalMs = cue === 'pulse' ? COLOR_WAVE_SWEEP_MS : COLOR_WAVE_MS;
    const cwT =
        snap.colorWaveProgress > 0 && (cue === 'pulse' || !snap.reduceMotion)
            ? snap.colorWaveProgress * cwTotalMs
            : -1;
    const cwWindow = waveWindowMs(snap.gridCols, COLOR_WAVE_MS, COLOR_WAVE_COL_DELAY_MS);
    // [T-244 十九批] `pulse` 档另算错峰：光带**横穿用时与单珠闪烁窗都钉死**（= `COLOR_WAVE_TRAVEL/FLASH_MS`），
    // 错峰量按列数派生 ⇒ 扫过去的节奏不随大盘尺寸变（十七那套闪烁窗 ≫ 错峰 ⇒ 读成「一起亮」）。
    const cwFlashDelay = colorWaveColDelayMs(snap.gridCols);
    const cwColor = snap.colorWaveColorIdx;
    // G2′ `vfx_solver_restore`（WXG-T-150 / §1.6.2a）：快照只给单调标量 ⇒ 绝对毫秒
    // 由**单一真源公式** `solverSequenceMs(count)` 还原（不在本文件重列公式）。
    // ⚠️ 相 A 不受 `reduceMotion` 关停（纯 α 通道，§1.6.2a D1 行）；相 B 的曲线退化
    // 已包在 `fillPopEnvelope` 里。`solverT < 0` = 本帧无序列。
    const solverN = snap.solverCellCount;
    const solverT = solverN > 0 && snap.solverProgress > 0 ? snap.solverProgress * solverSequenceMs(solverN) : -1;
    const solverHintA = solverT > 0 ? solverHintAlpha(solverT) : 0;
    // EP11-S5 行4 右格：**豆径档只读一次**（循环外派生，⛔ 不进逐珠分支重算）。
    // 作用域 = 网格珠珠体（含已填态）+ 托盘珠（2026-11-17 起随档，见 `drawTray`）；
    // 风格 id 与内缩基准/孔开关均在本函数下发。
    const sizeSmall = snap.beadSize === BEAD_SIZE_SMALL;
    const beadDrawInset = sizeSmall ? BEAD_DRAW_INSET_SMALL : BEAD_DRAW_INSET;
    // `[WXG-T-1285 · spec §3.5]` 材质弹性档（循环外一次派生，热路径零分配）：
    // `pearl` 冲击环走 `WOOD_CONTROL_INK.goldAccent` 暖金墨，其余珠面走珠色 `lit` 端点。
    const impactRingGold = resolveBeadMaterialImpact(snap.beadStyle).ringGoldTint;
    // `[WXG-T-1350 · M1]` 落座 120ms 材质分流微光档（循环外一次派生，热路径零分配）。
    const settleGlint = resolveBeadSettleGlint(snap.beadStyle);
    // `[WXG-T-1353 · M4]` 烫豆融釉罩 α 峰值（循环外一次派生，热路径零分配）。
    const ironGlazeMax = resolveBeadIronGlazeAlpha(snap.beadStyle);
    /**
     * `[WXG-T-254 / ADR-0030 S5′-2]` **L0 底 tile** 开关（盘面族专用；托盘槽 ⛔ 不传）。
     *
     * 命中时 `drawTargetTile` 一条 blit 同时承担 B0 与格面槽 ⇒ 本格**不再**调
     * `drawEmptySocket`。档位与珠/槽**同一把尺**（`sizeSmall` ⇒ 无孔档），⛔ 不新增推导。
     * 本框在循环外建一次（旧写法每格新建两个同形字面量 ⇒ 顺手收掉）。
     */
    const tileOpts: { -readonly [K in keyof TargetTileOptions]: TargetTileOptions[K] } = { maskGauge: sizeSmall ? 'holeless' : 'holed', styleId: snap.beadStyle };
    /**
     * `[WXG-T-1162 · TODO-UX-03 H1]` **filled 珠体草稿槽**（与同函数 `tileOpts` 同作用域，
     * 循环外建一次）。旧写法每个 filled 格新建一份 `FilledBeadOptions` 字面量 ⇒ 48×48 满盘
     * 每帧至多 2,304 个对象（年轻代 churn，实测视图 GC 13~14 次/120 帧）。本槽逐格无条件覆写
     * 全部常驻字段 + 显式复位全部条件字段 ⇒ 零跨格串漏（S4 守卫），产出命令流与 Base 逐字节等价
     * （`bead-render` 对本槽字段一律值判定，`undefined` 经 `JSON.stringify` 不落键）。
     */
    const beadDraft: { -readonly [K in keyof FilledBeadOptions]: FilledBeadOptions[K] } = {
        targetColorIdx: 0,
        size: snap.gridCell,
        inks,
        styleId: snap.beadStyle,
        drawInset: beadDrawInset,
        hideHole: sizeSmall,
        maskGauge: sizeSmall ? 'holeless' : 'holed',
        dimMix: 0,
        lift: undefined,
        liftX: undefined,
        scale: undefined,
        contactAlpha: undefined,
        contactWidth: undefined,
        shadowAlpha: undefined,
        shadowDy: undefined,
        lodLayers: undefined,
        forceVector: undefined,
    };
    /**
     * [WXG-T-1146 TODO-FLOW-01 · 计划 §3.3] **Focus Dim 双向视觉桥**：选中锚的主角色派生
     * 全部在循环外算一次（L5：只读快照；循环内只覆写 `tileOpts.dimMix` 一个整型槽）。
     * 无锚 ⇒ `activeColorIdx = -1` ⇒ `dimMix = 0` 且两个环门全关 ⇒ **静态默认帧零图元漂移**
     *（封箱红线）。退让只走 tint `fx.dim` 乘暗（`WXG-T-1172`，合成结果 ×(1−dim)、形状 alpha 不动），
     *  ⛔ 不叠 `Graphics` 遮罩矩形（48×48 大盘 ~2000/帧）、⛔ 不混色进 `fx.base`（图集键数）。
     * [WXG-T-1176] **Focus Dim 已退役**（用户裁定 A）：`dimMix` 源头恒 0，乘暗腿休眠；`dimOn`/`focusInk`
     *  仍作呼吸环/挡路环门，选中强调交给环 + 抬起阴影，不再大面积明暗往返。
     */
    const activeColor = snap.activeColorIdx;
    const dimOn = activeColor > 0;
    // [WXG-T-1176] Focus Dim 退役（用户裁定 A）：抬起不再压暗邻珠，防大面积明暗闪烁；
    // dim 基建休眠保留，恢复 = 还原本行旧表达式
    // `dimOn ? FOCUS_DIM_MIX * (snap.reduceMotion ? 1 : snap.focusDimProgress) : 0`。
    const dimMix = 0;
    // 同色呼吸环 / 挡路豆轻提示的墨（主角色 `lit` 端点，循环外一次派生）。
    const focusInk = dimOn ? endpointOf(inks, activeColor).lit : '';
    const blockCueOn =
        // `[WXG-T-1154 · P1-1]` `activeColor <= 30`：越界色号 `1 << n` 回绕 ⇒ 误开挡路提示。
        // [WXG-T-1206 · spec §3.4-3] ~~`snap.traySelected >= 0 &&`~~ **单侧门已撤**（K-053 划线留档）：
        // 托盘选中与盘面选中两种形态下，0 空格时均透视占据目标格的「挡路豆」。
        dimOn && activeColor <= 30 && (snap.emptyColorMask & (1 << activeColor)) === 0;
    const blockRingA = blockCueOn ? focusBlockRingAlpha(snap.pulseClock, snap.reduceMotion) : 0;
    // [WXG-T-1173 · spec §3.5] 闲置锁存帧：蓝环与同色呼吸环不同时给（呼吸环优先）。
    const idleLatched = snap.idleHintCount > 0;
    /**
     * 抬起量的等比因子（**盘面与托盘同一式**，T-244 十三批④）⇒ 理据与负面后果见
     * `selectLiftScale` 函数注（本行不再重列，⛔ 两处各写一遍就是本批要收掉的东西）。
     */
    const liftScale = selectLiftScale(snap);
    // 组内错峰的名序基准（`boardGroupRows` 已是 game 侧消费序，锚在序首）；颗数 ≤ 1 ⇒ 0 = 无错峰。
    const groupLastRank = snap.boardGroupCount - 1;
    // `[WXG-T-1119]` 归因开关：逐帧只读快照，⛔ 不参与布局/命中。覆层关着时 `debugFlags === 0`
    // ⇒ 两个位恒 false，与旧路径逐字节等价（金样零漂移由「关覆层」前提保证）。
    const dbg = snap.debugFlags;
    const hideBoard = (dbg & DBG_HIDE_BOARD) !== 0;
    const hideBeads = (dbg & DBG_HIDE_BEADS) !== 0;
    // `[WXG-T-1106 · 用户 2026-11-27 令]`「描边应该与珠子底图整体绘制，再绘制珠槽和珠面」：
    // 盘面剪影描边画在**格循环之前**，且每次 `polygon` 打 `back: true`（底图通道）。
    // ⚠ 真机复验：`graphics` 恒在 blit 之上（珠 / 底 tile 是 tint blit）⇒ **命令先后不决定层序**，
    //   真正把描边压到珠面下面的是 `back`（宿主 `backGraphics` = 节点树最底）；
    //   位置放前只是让 canvas2d 腿 / 封箱命令序也读作「底图先画」，⛔ 别据此以为改位置能修观感。
    // [WXG-T-1164] 段3 轻抬（`boardScale > 1`）⇒ 剪影描边**不随缩放**会露出底框 ⇒ 演出抬升期跳过，
    // 落回 1.00（定型态）即恢复。静态门：`boardScale === 1` ⇒ 与旧路径逐字节等价。
    // `[WXG-T-1350 · U1 / T-Fix-01]` 告急宽光晕必须**先于 `drawBoardOutline` 与珠体命令**发出，
    // 且 `drawBoardRimHalo` 为纯描边（无 fill）：`Canvas2DRenderer` 按命令线性序绘制、不按 `back` 重排，
    // 后发或带 fill 会把珊瑚红填色盖在珠面之上（一轮盲审 P0）。`back: true` 守 Cocos 真机层序；
    // 门控与 `drawComboVfx` 共用盘缘优先级与呼吸 α 公式（放大态 U 型框另在 `drawComboVfx` 绘）。
    // [WXG-T-1353 · M4] 拍 4 轻抬（`boardScale > 1`）⇒ 暖棕投影 + 剪影描边同缩放（零闪烁脱节）。
    if (!hideBoard) {
        const m2RimOn = snap.hourglassFreezeRemainingSec > 0;
        if (boardScale <= 1 && snap.panoramaMode === 0) {
            if (m2RimOn) {
                drawBoardRimHalo(builder, snap, PLAY_PLAN_D_TOKENS.celadonRim, 4, 8, celadonRimAlpha(snap));
            } else if (snap.urgentVisual) {
                drawBoardRimHalo(builder, snap, PLAN_D_URGENT_GLOW, 6, 18, urgentRimAlpha(snap));
            }
        }
        if (ironState.active && ironState.stage === 4 && !snap.reduceMotion && boardScale > 1) {
            const liftShadowW = boardW * boardScale;
            const liftShadowH = boardH * boardScale;
            const liftOffset = (boardScale - 1) * 120;
            builder.rect(boardCx - liftShadowW / 2 + liftOffset * 0.35, boardCy - liftShadowH / 2 - liftOffset, liftShadowW, liftShadowH, {
                fill: withAlpha(palette.shadowInk, 0.14),
                radius: 8,
                back: true,
            });
        }
        drawBoardOutline(builder, snap, palette.shadowInk, boardScale);
    }
    /**
     * `[WXG-T-1162 · TODO-UX-03 H2]` **落盘飞行包围盒短路**：旧写法每个 filled 格调一次
     * `flightIndexForBoard`（内部线性扫满 32 槽）⇒ 48×48 满盘 × 32 = 每帧至多 73,728 次数组读，
     * 即便 32 槽全是盘→托（目标不在盘面）也逐格全扫。本段仅在 `flightCount > 0` 时**一次**扫
     * 32 槽（至多 32 次整数读），统计**落盘飞行**（`kind !== 0 && kind !== BOARD_TO_TRAY &&
     * toRow >= 0 && toCol >= 0`）的数量与目标行列包围盒 ⇒ 循环内先做 4 次标量比较再短路。
     * 全为栈上标量（零分配），数学语义与全扫 100% 等价（`flightIndexForBoard` 同步过滤
     * `BOARD_TO_TRAY`，其 `toRow < 0` 本就不可能匹配有效盘格）。
     */
    let boardFlightCount = 0;
    let bfMinR = 0;
    let bfMaxR = -1;
    let bfMinC = 0;
    let bfMaxC = -1;
    if (snap.flightCount > 0) {
        for (let k = 0; k < FLIGHT_POOL_MAX; k++) {
            const kind = snap.flightKinds[k]!;
            if (kind === 0 || kind === FLIGHT_KIND_BOARD_TO_TRAY) continue;
            const tr = snap.flightToRows[k]!;
            const tc = snap.flightToCols[k]!;
            if (tr < 0 || tc < 0) continue;
            boardFlightCount++;
            if (tr < bfMinR || boardFlightCount === 1) bfMinR = tr;
            if (tr > bfMaxR) bfMaxR = tr;
            if (tc < bfMinC || boardFlightCount === 1) bfMinC = tc;
            if (tc > bfMaxC) bfMaxC = tc;
        }
    }
    // `[WXG-T-1359 · spec §2.2]` 残局多点提示（idleHintCount > 1）：珠面之前（back: true）柔和暖纸亮晕。
    if (snap.idleHintCount > 1) {
        for (let h = 0; h < snap.idleHintCount; h++) {
            if (snap.idleHintSlots[h]! >= 0) continue;
            const hr = snap.idleHintRows[h]!;
            const hc = snap.idleHintCols[h]!;
            if (hr < 0 || hc < 0) continue;
            const gx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * hc;
            const gy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * hr;
            drawEndgameMultiGlow(builder, gx, gy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion);
        }
    }
    for (let i = 0; i < snap.gridRows; i++) {
        for (let j = 0; j < snap.gridCols; j++) {
            const cell = snap.cells[i * snap.gridCols + j]!;
            if (cell.void) continue; // outside the pattern shape — background
            const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * j;
            const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * i;
            // 格心**离屏**剔除（保留原丁-3 的性能骨架，但窗口从「盘带」换成「整屏」）：
            // [WXG-T-262 五续裁 v1.67] 用户裁定「上下不限制展示区域，只限制手势区域」⇒
            // **带内可视窗剔除退役**，溢出行照画（层序现状：盘面盖 HUD、被托盘面板盖）。
            // ADR-0015 §2.2 丁-3 的「25 < 30/94 不压 HUD/托盘」承重核算随之作废——被替代的
            // 是它的**动机**（免掉带裁剪），判据仍守「格心」⛔ 不得改格缘。
            // 手势区不变：带外屏位属 HUD/托盘路由区，点不中（input-control §2.1 带级次序）。
            // 恒等档所有格心都在屏内 ⇒ 零剔除，封箱快照逐位仍不变。
            if (
                cy < -snap.gridCell ||
                cy > builder.height + snap.gridCell ||
                cx < -snap.gridPitch ||
                cx > DESIGN_W + snap.gridPitch
            ) {
                continue;
            }

            // GAP-04 `wrong` 态：被拒格整层水平抖动（±px，200ms 内摆 2 次）。
            const isWrong = i === snap.wrongRow && j === snap.wrongCol && snap.wrongProgress > 0;
            // D1 减弱动效：错误抖动 → 位移归零，红描边改静态画出（见下方 flash）。
            const dx =
                isWrong && !snap.reduceMotion
                    ? WRONG_SHAKE_PX * Math.sin(snap.wrongProgress * Math.PI * 4)
                    : 0;
            const bx = cx + dx;
            // [WXG-T-1173 · spec §3.5] 本格是否为已锁存闲置组代表珠（投影只写在带 pick）。
            const idleBoard = idleLatched && idleRingForBoard(snap, i, j);

            if (cell.state === 'locked') {
                // Locked bead: flat locked fill + 45° hatch (§1.2) — no highlight, no symbol.
                // G7 轻压（WXG-T-152 / §1.6.7）：locked 无垫 ⇒ scale 走 `size` 形参即安全通道
                //（只缩不胀 ⇒ 零重叠）；D1 退为 1px `slot_border` 静态环（game 侧 120ms 清）。
                const deniedP = deniedProgressAt(snap, i, j);
                // `[WXG-T-1119]` 锁珠同样是珠体 ⇒ 隐珠一并跳过；反馈环保留（属语义层，不属 blit 负载）。
                if (!hideBeads) {
                    drawLockedBead(
                        builder,
                        bx,
                        cy,
                        palette,
                        deniedP > 0 && !snap.reduceMotion ? snap.gridCell * deniedPressScale(deniedP) : snap.gridCell,
                    );
                }
                if (deniedP > 0 && snap.reduceMotion) {
                    drawStateRing(builder, bx, cy, snap.gridCell, palette.slotBorder, 1, DENIED_RING_LINEWIDTH);
                }
                continue;
            }

            if (cell.state === 'empty') {
                // B0 连续目标色底图（v1.5-r8）：与 filled 分支同一块 `edge` 图元 ⇒ 有豆/无豆一张图。
                // 边长传 `snap.gridPitch` = 缩放后的实际格距（ADR-0020 附录 A 甲案 / WXG-T-206）。
                // [WXG-T-242 · 2026-10-04 美术裁定（art-director review）] B0 底图用 **`cx` 不吃 `dx`**。
                //
                // 病灶（**可算的几何缺陷**，非主观观感）：`drawTargetTile` 的边长 = `gridPitch` = 32
                // （`bead-render` 再外扩 `TILE_BLEED 0.5` ⇒ 半宽 **16.5**），而相邻格心距恰为 32
                // ⇒ B0 是**设计上无缝相接的连续马赛克**。抖 ±3 时：坑心左移 3 ⇒ 该格右沿 `32i+13.5`
                // 而右邻左沿 `32i+15.5` ⇒ **露 2px 白缝**（缝底是白板）；`sin` 一个周期各露一次
                // ⇒ 200ms 内 2 周期共 **4 次 2px 亮缝开关**。⚠ `TILE_BLEED` 的全部意义就是盖 1px AA 缝，
                // 2px 已超出它的余量 ⇒ 玩家读作「**地皮在抖**」而非「这一格被拒」。
                //
                // 裁定：**位移属于格内对象（坑 + 红环 + 文字），不属于跨格连续层（B0）**。
                // 验算：坑外沿半宽 13 ⇒ 坑心 +3 ⇒ 右沿 16 < 16.5 ✓（用尽 0.5px 重叠余量、绝不越入邻格）。
                // ⛔ **封箱零影响**：静息态 `wrongProgress = 0` ⇒ `isWrong = false` ⇒ `dx = 0` ⇒ `bx ≡ cx`
                //   ⇒ fixture 逐字节不变，无需重录 / 归因复评。
                // ⚠ 1043 的 filled 分支同样用 `bx`，**但不改** —— wrong 只在 `state === 'empty'` 可达
                //   （`placement.ts` 的 `mismatch` 判例 + 红环只画在 empty 分支）⇒ 那里 `dx` 恒 0。
                // [WXG-T-254] **wrong 抖动的本格不合并**：坑已住在底图里 ⇒ 吃不到 `dx` 就丢了这个部件。
                // 合并后若把 tile 也推到 `bx`，就是 T-242 要修的「地皮在抖」（露 2px 白缝）⇒
                // 该格（同屏最多 1 格、≤200ms）退回两条的旧路径，其余格照旧一条。
                tileOpts.dimMix = dimMix > 0 && cell.colorIdx !== activeColor ? dimMix : 0;
                const tileMerged = hideBoard ? false : drawTargetTile(
                    builder, cx, cy, cell.colorIdx, inks, snap.gridPitch, isWrong ? undefined : tileOpts,
                );
                // 空格 = 在这张底图上**挖洞**（pit 内缩 + 暗缘 + 下受光）；自带的亮 `base` 外块
                // 由 `tilePainted = true` 跳过。旧注释里的“E4 幽灵符号”已随 WXG-T-130 降档移除。
                // 坑外廓按「同格有豆时的珠体绘制边长」退一圈（用户裁定：坑恒小于珠、有豆时看不到坑）
                // ⇒ 珠体内缩基准与 `drawFilledBead` 同一把尺（满豆 / 小豆档共用 `beadDrawInset`）。
                // `[WXG-T-226 EP12-S4]` tint 臂档位驱动：与 `beadDrawInset` **同一把尺**
                // （`sizeSmall` ⇒ 无孔档），⛔ 不新增推导。托盘槽（`TRAY_SLOT`）**恒矢量**（§3.6）。
                // ⛔ `styleId` 必须与 `drawFilledBead` 同源（`snap.beadStyle`）：不传 ⇒ 恒用
                // `DEFAULT_BEAD_STYLE_ID` 的 mask，而**珠**用的是当前风格 ⇒ 换风格时「珠是新风格、槽是默认风格」
                // ⇒ 又一次「有珠 / 无珠不是一张图」。默认档下两者同值 ⇒ 本条对封箱**零影响**（可证）。
                if (!hideBoard && !tileMerged) {
                    drawEmptySocket(builder, bx, cy, palette, snap.gridCell, cell.colorIdx, inks, true, beadDrawInset, tileOpts);
                }
                // [WXG-T-434] E4 幽灵符号（设置开关 `snap.ghostSymbol`，默认关）。
                // ⛔ 必须挂在 `tileMerged` **之外**：tint 臂合并 B0 时整条 `drawEmptySocket`
                // 都不调用，挂进去会让「开 tint ⇒ 开关失效」。画在坑底中心、α 0.32。
                if (snap.ghostSymbol) {
                    drawGhostSymbol(builder, bx, cy, snap.gridCell, cell.colorIdx, inks);
                }
                // GAP-03/04 引导：单一目标格 `hint` 蓝描边呼吸（叠加优先级：外描边 > E2 > E1）。
                // 载体④（ux-spec v1.30）同一通道：满槽色拒时投影把 hint 指回可直填格，
                // 故⛔ 不门 `snap.onboarding`（无提示时 `hintRow = -1`，坐标从不为负 ⇒ 天然不命中）。
                // [WXG-T-1173 · spec §3.5] 该格若会画同色呼吸环（已选中且目标色 = 主角色）⇒ 跳过蓝环；
                // 门只取 `dimOn && cell.colorIdx === activeColor`（= 下方呼吸环的成立条件）：
                // 闲置锁存与选中互斥（选中即清锁存），叠上 `idleLatched` 会成死代码（T-Fix-01）。
                // 闲置静止环另走 `idleHint*` 通道（见下方 `idleBoard`）。
                // [WXG-T-1153 划线] 旧 Step 2 外扩脉冲示意环 `drawOnboardingTapRipple` 已删，呼吸蓝环保留。
                if (
                    i === snap.hintRow && j === snap.hintCol &&
                    !(dimOn && cell.colorIdx === activeColor)
                ) {
                    drawStateRing(builder, bx, cy, snap.gridCell, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
                }
                // [WXG-T-1146 §3.3] 选中锚同色的可填空格呼吸环（[2026-12-20] 双档 A/B 增强）；
                // 与 `hint` 蓝环**并行不互掉**（前者说「能落」，后者说「先落这」）；无选中不画。
                if (dimOn && cell.colorIdx === activeColor) {
                    drawFocusTargetRing(builder, bx, cy, snap.gridCell, focusInk, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
                }
                // [WXG-T-1173 · spec §3.5] 闲置代表珠 = 空格（边缘情形）⇒ 同画闲置提示环（[2026-12-20] 双档 A/B）。
                if (idleBoard) {
                    drawIdleHintRing(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
                }
                // GAP-04 `wrong`：danger 描边**单次脉冲**（与抖动同格同帧，WXG-T-102/BD-29）。
                if (isWrong) {
                    // D1 减弱动效：单次脉冲 → 静态红描边（α 恒 1，**0 往复**；200ms 由 game 侧清除）。
                    const flash = snap.reduceMotion ? 1 : wrongFlashAlpha(snap.wrongProgress);
                    drawStateRing(builder, bx, cy, snap.gridCell, palette.danger, flash);
                }
                // BD-16（WXG-T-097）一次性轻提示：落在被点的**可落空格**格心（ux-spec §5）。
                // 只在 empty 分支画 ⇒ 天然满足 `input-control §8-5`（锁定/已填格零反馈帧）。
                if (
                    snap.tapHintText &&
                    snap.tapHintAnchor === 'cell' &&
                    i === snap.tapHintRow &&
                    j === snap.tapHintCol
                ) {
                    builder.text(bx, cy, snap.tapHintText, {
                        fill: withAlpha(palette.text, 0.9),
                        font: bodyFont(snap.largeText, 'sub'),
                        align: 'center',
                        baseline: 'middle',
                    });
                }
                continue;
            }

            // Filled bead — v1.5-r5 垫色显缝：珠色用 beadColorIdx（错位珠 ≠ 底色 ⇒
            // 「歪在垫上」可视化），垫 = colorIdx 底色（L11，WXG-T-142）。
            // G1 落座回弹（WXG-T-128）：单格、相位由 game 侧单调标量驱动（L5 ⇒ 视图不持状态）。
            //   ⛔ scale 只进珠体：`padColorIdx` 走 `outer`、**不参与 scale**（§1.6.1 层序死结论）。
            const isPop = i === snap.placeRow && j === snap.placeCol && snap.placeProgress > 0;
            // 单色 `jump` 档波浪**先算**：本列正在弹跳时让 G1 落座回弹让位 —— 两者不叠加，
            // 否则重叠窗口（≤120ms）会产出「波浪 scale + 落座 α/宽比」的错配帧。
            // [T-244 十六批] 单色提示的**参与集**：本格珠色 == 主角色才参与。
            // 珠色取法与下方 `drawFilledBead` / `drawLiftShadowOn` 逐字同参（`beadColorIdx || colorIdx`）；
            // G4 不在场时才走（game 侧已挡 `isComplete` ⇒ 两者不同帧）。
            const cwHere = cwT > 0 && (cell.beadColorIdx || cell.colorIdx) === cwColor;
            // [T-244 十八批] `pulse` 档的单峰 α（0 = 本帧不画）；`jump` 档不碰它。
            let cwFlash = 0;
            if (cwHere && cue === 'jump') {
                waveEnvelope(j, cwT, cwWindow, wave, COLOR_WAVE_COL_DELAY_MS, COLOR_WAVE_LIFT_PX);
            } else if (cwHere && cue === 'pulse') {
                // [WXG-T-1211 二十一批] 改 `colorWavePulse` **直算**（不再借 `waveEnvelope` 帧内粘槽 ⇒
                //   结构性消除旧写法「pulse 覆写 jump 槽」的串色缺口，快起慢落单峰、峰 p=0.25）。
                // 旧口径留档（K-053）：跳高参传 1 借 `out.dy` 归一 `sin(πp)`；窗口 = `COLOR_WAVE_FLASH_MS`
                //   （不走 `waveWindowMs`：其 `WAVE_WINDOW_MIN_MS = 240` 下限会把短闪窗兜回 240）。
                const tau = cwT - cwFlashDelay * j;
                cwFlash = tau > 0 && tau < COLOR_WAVE_FLASH_MS
                    ? (snap.reduceMotion ? 1 : colorWavePulse(tau / COLOR_WAVE_FLASH_MS))
                    : 0;
            }
            // ⚠ 槽是**帧内粘性**的（`wave` 每帧只建一次、逐列覆写）⇒ 不参与的格必须把 `active`
            //   排除在外，否则上一列留下的 `true` 会串到邻色珠上（实测白跳 +3dp）。
            //   G4 全场时每格都被覆写 ⇒ 旧写法从未暴露这个缺口。
            // [T-244 十八批] 旧 `pulse` 档也覆写同一个槽 ⇒ 按档收紧到 `cue === 'jump'`；
            //   [WXG-T-1211 二十一批] `pulse` 改 `colorWavePulse` 直算后**不再进本槽**（本判据只剩 `jump`）。
            const isWave = cwHere && cue === 'jump' && wave.active;
            const popActive = isPop && !isWave;
            // G2′ 相 B：本格若是落座格 ⇒ 走**逐颗队列**通道（每颗一份完整 120ms 包络、
            // 由 `SOLVER_STAGGER_MS` 错位起播），与 G1 单槽互斥（game 侧已保证不重叠）。
            const solverStep = solverLandStep(snap, i, j);
            const solverPopP = solverStep >= 0 && solverT > 0 ? solverBeadProgress(solverT, solverStep) : 0;
            // [T-244 七批] 组落座：`step` = **落珠序号** ⟹ 每颗等差错峰（80ms 预算内均分，总时长恒 200ms）。
            // 「由近及远」由 `planGroupFill` 填充序保证（被点格 + BFS）。
            // 优先级最前：组归位是本格最新事件（同帧与 G1/solver 互斥由 game 侧保证）。
            // `[WXG-T-1162 · TODO-UX-03 H2]` 包围盒短路：仅当本格落在落盘飞行目标行列包围盒内才
            // 调 `flightIndexForBoard`（否则 `-1`）⇒ 与逐格全扫 100% 等价（ux03 S2 逐条对拍钉死）。
            const flightIdx =
                boardFlightCount > 0 && i >= bfMinR && i <= bfMaxR && j >= bfMinC && j <= bfMaxC
                    ? flightIndexForBoard(snap, i, j)
                    : -1;
            const flightOwnsTarget = flightIdx >= 0;
            const flightHidden = flightOwnsTarget && snap.flightProgress[flightIdx]! < 1 && !snap.reduceMotion;
            const glStep = flightOwnsTarget ? -1 : groupLandStep(snap, i, j);
            // [T-244 七批] maxOrder = 末项序号（序号非递减 ⟹ 末项即最大）⟹ 错峰在 80ms 预算内等差分配
            const glMaxOrder = snap.groupLandCount > 0 ? snap.groupLandSteps[snap.groupLandCount - 1]! : 0;
            const glT = glStep >= 0 ? snap.groupLandElapsedMs - groupLandOffsetMs(glStep, glMaxOrder) : -1;
            // 环 0（= 被点格本身）**永不隐藏** ⟹ 「距离 0 = 零延迟」的正确实现（单颗放置的
            // 起播帧照常画珠 ⟹ 与原 G1 单槽同帧等价 ⟹ 封箱基准不变）。
            const glHidden = glStep > 0 && glT <= 0;
            const glPopP = glStep >= 0 && glT > 0 && glT < groupLandPerBeadMs(glMaxOrder) ? glT / groupLandPerBeadMs(glMaxOrder) : 0;
            const flightPopP = flightOwnsTarget ? snap.flightPopProgress[flightIdx]! : 0;
            const popProgress = flightPopP > 0 ? flightPopP : glPopP > 0 ? glPopP : solverPopP > 0 ? solverPopP : popActive ? snap.placeProgress : 0;
            if (popProgress > 0) fillPopEnvelope(popProgress, snap.reduceMotion, pop);
            // WXG-T-148 用户反馈 ②：board 锚珠抬起（lift 沿用托盘 selected 语义，垫不
            // 参与 lift ⇒ 珠上移露垫 = 抬起读数）；③④ 锚 = 8 邻接连通错位珠组 ⇒ 组内全格统一抬起。
            // （原反馈 ①「错位珠恒亮白环」经真机首验用户裁定移除，见 WXG-T-165。）
            let inGroup = false;
            let groupRank = 0;
            for (let k = 0; k < snap.boardGroupCount; k++) {
                if (snap.boardGroupRows[k] === i && snap.boardGroupCols[k] === j) {
                    inGroup = true;
                    groupRank = k; // 名序 = 错峰相位源（不重算 BFS）
                    break;
                }
            }
            // `[WXG-T-1162 · TODO-UX-03 H1]` 复用循环外 `beadDraft`（旧写法此处每格新建字面量）。
            // 逐格**无条件覆写全部常驻字段** + **显式复位全部条件字段为 `undefined`** ⇒ 零跨格串漏
            //（S4 守卫）。默认档（`facet-4` + `full`）下 `bead-render` 三分支均落到与改前同值路径
            // ⇒ 封箱基准逐字节不变（由 seal / ux03 测试守）。
            const draft = beadDraft;
            draft.targetColorIdx = cell.colorIdx;
            draft.size = snap.gridCell;
            draft.inks = inks;
            draft.styleId = snap.beadStyle;
            draft.drawInset = beadDrawInset;
            draft.hideHole = sizeSmall;
            draft.maskGauge = sizeSmall ? 'holeless' : 'holed';
            // [WXG-T-1146 → WXG-T-1172] 非目标**珠色**的珠体退让走 tint 臂 `fx.dim` 乘暗
            //（判定用珠色 `beadColorIdx || colorIdx`，⛔ 不是底色；矢量/烘焙臂零消费）。
            draft.dimMix = dimMix > 0 && (cell.beadColorIdx || cell.colorIdx) !== activeColor ? dimMix : 0;
            draft.lift = undefined;
            draft.liftX = undefined;
            draft.scale = undefined;
            // `[WXG-T-1285 · spec §3.5]` J1-1 非均匀缩放通道逐格显式复位（K-245 防跨格串漏）；
            // `undefined` 经值判定等效 1 ⇒ 静态帧与旧码逐字节一致。
            draft.scaleX = undefined;
            draft.scaleY = undefined;
            // [WXG-T-1177] 熔度通道逐格复位（⛔ 跨格/跨关串漏，S4-④）。
            draft.melt = undefined;
            draft.contactAlpha = undefined;
            draft.contactWidth = undefined;
            draft.shadowAlpha = undefined;
            draft.shadowDy = undefined;
            draft.lodLayers = undefined;
            draft.forceVector = undefined;
            // §5 抬起斜坡值单独存 `groupLift`：下方的分离影要用它，而 `draft.lift`
            // 随后可能被 G4 波浪覆写（同格重叠窗口 ⇒ 读 draft.lift 会让影在波峰处消失）。
            // D1(`reduceMotion`) ⇒ 直接归 1：无斜坡、无错峰、无回弹（静态到位），与其余动效同口径。
            const groupLift = inGroup
                ? SELECT_LIFT_PX *
                liftScale *
                (snap.reduceMotion
                    ? 1
                    : liftEase(liftStaggerPhase(snap.liftProgress, groupRank, groupLastRank)))
                : 0;
            if (inGroup) {
                // §5 v1.5-r16：200ms 斜坡 = ease-in-out 升 + 一次回弹（`scene-vfx::liftEase`），
                // 组内逐颗错峰（`liftStaggerPhase`，名序 = 快照里的消费序，本层不重算 BFS）。
                draft.lift = groupLift;
                // §5 斜上 15°（2026-09-27 用户拍板）：珠往左上偏，阴影自然往右下（光向一致）。
                draft.liftX = -groupLift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180);
                draft.shadowAlpha = SELECTED_SHADOW_ALPHA;
            }
            // `[WXG-T-1294 · spec §3.4]` 取消选中 110ms 缓落（非当前选中格，单槽匹配）：复用抬起
            // 位移/斜角/影通道，lift 已由 `FeedbackFx` 按 `(1-p)^2` 衰减；`reduceMotion` 恒 0。
            const deselectBoard =
                !inGroup &&
                snap.deselectDropKind === 1 &&
                snap.deselectDropRow === i &&
                snap.deselectDropCol === j &&
                snap.deselectDropLift > 0 &&
                !snap.reduceMotion;
            const dropLift = deselectBoard ? SELECT_LIFT_PX * liftScale * snap.deselectDropLift : 0;
            if (deselectBoard) {
                draft.lift = dropLift;
                draft.liftX = -dropLift * Math.tan((SELECT_LIFT_ANGLE * Math.PI) / 180);
                draft.shadowAlpha = SELECTED_SHADOW_ALPHA;
            }
            // G2′ 相 A：点名格在预警窗口内**仍是错位珠**（裁定「甲」⇒ 动手延后），
            // 「动手目标」标识由相 A 状态环独占（下方 drawStateRing）。
            const named = solverN > 0 && solverHintA > 0 && solverIsNamed(snap, i, j);
            // `[WXG-T-1290 · spec §3.4]` 筛豆相 A：点名珠局格 `sieveRattleOffsetX` 微晃（叠于
            // `draft.liftX`，零屏震）；`reduceMotion` / 非窗内 ⇒ 函数自身回 0 ⇒ 逐字节同静态基准。
            if (named && snap.solverPowerupKind === 'randomRestore') {
                draft.liftX = (draft.liftX ?? 0) + sieveRattleOffsetX(solverT, solverNamedIndex(snap, i, j), snap.reduceMotion);
            }
            if (popProgress > 0) {
                draft.scale = pop.scale;
                draft.contactAlpha = pop.contactAlpha;
                draft.contactWidth = pop.contactWidth;
                draft.shadowAlpha = pop.shadowAlpha;
                draft.shadowDy = pop.shadowDy;
            }
            // `[WXG-T-1285 · spec §3.5]` J1-1 触底挤压回弹（材质差异化非均匀 (scaleX, scaleY)，
            // tint 臂生效；`reduceMotion` ⇒ 包络自身归 1 零形变仅留微高光）。高光 α 暂存
            // `impactFlashA`，`drawFilledBead` 之后叠绘（`> 0.005` 才画 ⇒ 静态帧零图元）。
            let impactFlashA = 0;
            if (popProgress > 0) {
                impactSquashEnvelope(popProgress, snap.beadStyle, snap.reduceMotion, impactScratch);
                if (impactScratch.scaleX !== 1 || impactScratch.scaleY !== 1) {
                    draft.scaleX = impactScratch.scaleX;
                    draft.scaleY = impactScratch.scaleY;
                }
                impactFlashA = impactScratch.flashAlpha;
            }
            // ADR-0017 甲案 · zoom 自适应 LOD：珠屏幕径低于阈值时走降层集（game 侧已带
            // 滞回算好，视图只读）⇒ fit 档大盘每帧命令从 ~2900 降到 ~1900。
            if (snap.beadLodLayers > 0) draft.lodLayers = snap.beadLodLayers;
            // G4 波浪（逐列，错峰 20ms）：只给 **scale + dy**（`L0a/L0b` **不做 α 联动** —— §1.6.4
            // 几何行：集体波浪逐颗联动会让 CPU 与视觉都变噪，只保形变）+ 本卡降档 `lodLayers`。
            // ⛔ 垫不参与：`scale` 仅珠体、`lift` 不带动 L11（§1.6.1 层序死结论）。
            if (isWave) {
                draft.scale = wave.scale;
                draft.lift = wave.dy * liftScale; // y 轴向上 ⇒ +dy = 微抬（同走等比因子，与小档珠体不脱钩）
                draft.lodLayers = WAVE_BEAD_LOD_LAYERS; // C7 拆名：波浪降档专用名（zoom LOD = ZOOM_LOD_LAYERS）
            }
            // [T-244 修正二批] 组落座**下落位移**：走 `lift` 通道（G4 波浪同款）⟹ 与 `scale` 压下正交
            // （一颗珠同时「从上落下」+「触底压一下」）。`(1−p)²` = ease-out 落体：起步快、末段缓到位。
            // ⚠ 归一副作用（按既有先例接受）：下落中珠放大 ≤4%（`liftScaleGain`）= 空间感。
            if (glPopP > 0) draft.lift = groupLandDropDy(glPopP, GROUP_LAND_DROP_PX);
            // `[WXG-T-1290 · spec §3.4]` 筛豆相 B：落座格 `sieveHopLiftPx` 高拱跳落（叠于
            // `draft.lift`，抛物单峰）。solver 落座格与 groupLand/wave 格互斥（game 侧保证）。
            if (snap.solverPowerupKind === 'randomRestore' && solverStep >= 0 && solverPopP > 0) {
                draft.lift = (draft.lift ?? 0) + sieveHopLiftPx(solverPopP, snap.reduceMotion);
            }
            // G7 轻压（§1.6.7）：就位格。优先级 pop/wave > denied（同格重叠窗口让位；
            // 实际上就位格不会进 pop/wave，防御性排序）。scale 只进珠体 = `draft.scale`
            //（G1 同通道，⛔ 不乘 outer ⇒ L11 垫不参与，§1.6.1 层序死结论）；D1 退环无 scale。
            const deniedP = popProgress <= 0 && !isWave ? deniedProgressAt(snap, i, j) : 0;
            if (deniedP > 0 && !snap.reduceMotion) {
                const deniedS = deniedPressScale(deniedP);
                draft.scale = deniedS;
                // `[WXG-T-1285 · spec §3.5]` G7 tint 臂轻压**可见化**：生产 tint 臂不吃
                // `draft.scale`（既有口径）⇒ 非均匀通道同步缩放（矢量臂 scale 语义不变）。
                draft.scaleX = deniedS;
                draft.scaleY = deniedS;
            }
            // `[WXG-T-1285 · spec §3.5]` J1-2 邻珠 1 圈轻弹：大批末珠触底 ⇒ 车比雪夫距 1 圈
            // **已就位同色珠**单峰轻弹（错位珠 / 空格 / 落座格 / 波浪格不参与；零位移零额外图元）。
            // `[WXG-T-1286 · P2-1]` 补 `deniedP <= 0` 且仅 `rs !== 1` 才写：30ms 延迟窗内
            // `rs === 1` 会把同格 G7 轻压的 `deniedS` 覆写回 1（短暂抹平轻压）⇒ 涟漪让位。
            if (
                snap.rippleElapsedMs >= 0 &&
                !snap.reduceMotion &&
                popProgress <= 0 &&
                !isWave &&
                deniedP <= 0 &&
                cell.beadColorIdx === cell.colorIdx &&
                Math.max(Math.abs(i - snap.rippleCenterRow), Math.abs(j - snap.rippleCenterCol)) === 1
            ) {
                const rs = neighborRippleScale(snap.rippleElapsedMs, false);
                if (rs !== 1) {
                    draft.scaleX = rs;
                    draft.scaleY = rs;
                }
            }
            // `[WXG-T-1164]` 逐格融合进度（静态门 `ironOn = false` ⇒ `fuseP = 0` ⇒ 下游零分叉）。
            const fuseP = ironOn
                ? snap.ironFused
                    ? 1
                    : ironState.active
                        ? ironCellFuseProgress(i, j, snap.gridRows, snap.gridCols, ironState.elapsedMs, snap.reduceMotion)
                        : 0
                : 0;
            let sx = bx;
            let sy = cy;
            if (boardScale !== 1) {
                // 段3 轻抬：格心与珠径同绕盘面中心缩放（tint-blit 臂与矢量臂同一坐标源 ⇒ 双端一致）。
                sx = boardCx + (bx - boardCx) * boardScale;
                sy = boardCy + (cy - boardCy) * boardScale;
                draft.size = snap.gridCell * boardScale;
            }
            if (fuseP > 0) {
                // 光带前沿扫过 ⇒ 切 `holeless` mask + 孔隐 + `drawInset → 0`，边长
                // `BEAD_CELL → BEAD_PITCH + TILE_BLEED×2`（33px 闭合 2px 缝，零新贴图双端同式）。
                draft.maskGauge = 'holeless';
                draft.hideHole = true;
                // [WXG-T-1177] 连续熔度：孔渐缩走 melt 通道（fuseP=1 ⇒ ≥1 口径 = 二值孔隐，定型帧零漂移）。
                draft.melt = fuseP;
                draft.drawInset = beadDrawInset * (1 - fuseP);
                // [WXG-T-1353 · M4] 等比鼓胀：单峰 sin(π·fuseP) × gridCell × 0.10，仅 0<fuseP<1 且非 D1；fuseP=1 恒 0。
                draft.size =
                    (snap.gridCell + (snap.gridPitch + TILE_BLEED * 2 - snap.gridCell) * fuseP +
                        (fuseP < 1 && !snap.reduceMotion ? snap.gridCell * IRON_BULGE_RATIO * Math.sin(Math.PI * fuseP) : 0)) * boardScale;
            }
            const opts: FilledBeadOptions = draft;
            // B0 连续目标色底图：与 empty 分支同图元同色档 ⇒ 整片谜面一张图（v1.5-r8）。
            // ⛔ 锁格心、不吃 lift / scale / pop 包络（§1.6.1 P0 陷阱 #2）。
            // 边长同上：= 缩放后格距，与 `opts.size`（`snap.gridCell`）同尺（ADR-0020 甲案）。
            tileOpts.dimMix = dimMix > 0 && cell.colorIdx !== activeColor ? dimMix : 0;
            // [WXG-T-1164] 抬升期底 tile 中心与边长同乘 `boardScale`（与珠体同步，不露格缝）。
            const tileMergedFilled = hideBoard ? false : drawTargetTile(builder, sx, sy, cell.colorIdx, inks, snap.gridPitch * boardScale, tileOpts);
            // §5 分离影（仅选中组）：珠抬起来 ⇒ 影留在格面。默认皮肤 `facet-4` 无阴影层，
            // 本层是盘面**唯一**随高度变化的通道（= 斜俯视的立体感载体）。函数内注释含口径。
            if (groupLift > 0) {
                // [WXG-T-236 · 用户 2026-10-03 二轮反馈「槽还是看不到」] **抬起格也画坑底**。
                //
                // 之前只有 empty 分支画坑（`drawEmptySocket`），抬起格 ⇒ 坑底被珠体盖住 ⇒ 抬起后
                // **看不到槽**，用户报「格图上的槽还是看不到」。
                //
                // 复用口径（⛔ 不新造部件、不新造墨色）：
                // · `tilePainted = true` ⇒ 跳过本函数自带的亮 `base` 外块（B0 已由 `drawTargetTile` 画过）
                // · `colorIdx` 传本格目标色 ⇒ 坑底/暗缘/受光线的墨档与同色空格**同源**
                // · ⛔ **只在 `lift > 0` 时画** ⇒ 静息帧（无选中）命令流**逐字节不变**（封箱基线不受影响）
                //
                // ⚠ **D1 未核销**（`assets-spec §7.11.7`）：现有坑底套在**近白底图**上读作凹陷，落到生产 B0
                // （`endpoints.edge −0.30` 暗底）上有可能读作凸起。本批按用户要求先做**工程暂定**版，
                // 观感由用户判；美术定标仍挂 WXG-T-236 ⇒ 若读作凸起，改的是**明暗关系**而非结构。
            }
            // [WXG-T-236 八轮 · 2026-10-03 用户裁定「有珠 / 无珠的格底不是一张图 ⇒ 都按无珠的格底实现」]
            // **有珠格也画坑底**（⛔ 不再只在 `lift > 0` 时画）⇒ 与空格**同图元同色档**（`tilePainted = true`
            // 跳过自带亮底，因 B0 已由 `drawTargetTile` 铺过；`colorIdx` 传目标色 ⇒ 墨档与空格**同源**）。
            // ⛔ 绘制序不变式：**坑底 → 影 → 珠**（影夹在两者之间，见下）。
            // ⛔⛔ `maskGauge` **必须与空格分支逐字同参**（见下方空格调用）：漏传 ⇒
            // `drawEmptySocket` 的 tint 臂命中条件 `options.maskGauge !== undefined` 不成立
            // ⇒ **格面 mask 从不使用**、静默回退矢量臂 ⇒ 坑底取 `endpoints.pit`（mix(base,−0.44) = 0.56×base）
            // 而非 `grid-hole-tint-128-mask.png` 的 **0.698**（规格判据 I-5/I-6 要求 0.70）
            // ⇒ **珠孔内露出 0.56 而不是 B0 的 0.70**（实测 (120,57,80) vs (150,71,99)）
            // ⇒ 这正是「有珠 / 无珠的格底不是一张图」的**根因**：空格走 mask、有珠格走矢量。
            // [WXG-T-254] 底 tile 命中 ⇒ 槽已在图里 ⇒ 跳过本调用（⛔ 与空格分支共用 `tileOpts`，
            // 上面那段「两分支同参」的约束由同一个对象字面量结构性保证，不再靠两处抄写）。
            // [WXG-T-1164] 融合过半或整体抬升 ⇒ 珠体已盖过槽缘，跳过坑底防未融合底框露边。
            if (!hideBoard && !tileMergedFilled && !(boardScale > 1 || fuseP >= 0.5)) {
                drawEmptySocket(builder, sx, sy, palette, snap.gridCell, cell.colorIdx, inks, true, beadDrawInset, tileOpts);
            }
            // `[WXG-T-1119]` 隐珠：珠体与珠影（同一 blit 通道）一起跳过，⛔ 不动坑/环（那是盘的语义）。
            const boardLift = groupLift > 0 ? groupLift : dropLift;
            if (boardLift > 0 && !hideBeads) {
                // [WXG-T-236 定标 · 用户裁「抬起态要影」+ 选型 C-3，后续裁「影跟珠轮廓」] 珠底投影。
                // ⛔ 绘制序钉死：**坑底之后、珠之前** —— 在坑底后 ⇒ 影压在内阴影阶梯与 S4 受光亮线之上（物理正确）；
                // 在珠前 ⇒ 珠体自然遮住影的上半，只露下弧 ⇒ 读作「圆珠投在槽里」而非「半个圆饼」。
                // 半径**跟珠轮廓**、⛔ 不跟槽（推导见 `bead-render::drawLiftBeadShadow` 头注）。
                // [T-244 十二批] 口径入 `drawLiftShadowOn`（与托盘共用一处，参该函数注）。
                // [T-244 十三批 · 用户裁「托盘直接用盘面的代码复用」] 影墨由 `cell.colorIdx`（格**目标色**）
                // 改为**与下一行珠体逐字同参**（`beadColorIdx || colorIdx` = 珠色）⇒ 错位珠不再「灰珠投红影」。
                // 物理口径：影由**投出它的物体**决定，与格面要求什么色无关（托盘侧本就是这个口径）。
                drawLiftShadowOn(builder, bx, cy, cell.beadColorIdx || cell.colorIdx, inks, snap.gridCell, beadDrawInset, boardLift);
            }
            // [T-244] 组落座「出现」语义：相位未到 ⇒ 本格**不画珠**（B0/坑/状态环正常）⇒
            // 视觉 = 从被点格起逐颗浮现。数据同帧已在盘（规则读取不受表现影响）。
            const beadColor = cell.beadColorIdx || cell.colorIdx;
            if (!glHidden && !flightHidden && !hideBeads) {
                drawFilledBead(builder, sx, sy, beadColor, opts);
                // `[WXG-T-1350 · M1]` 落座 120ms 材质分流微光（1–2 图元零分配；D1 / 静态帧跳过）。
                // `hole-seal`：珠心暖白点 r 0.22→0 / α 0.75→0 急速闭合；`surface-sheen`：左上斜阳极细釉面斜掠高光 α 0.55→0。
                if (popProgress > 0 && !snap.reduceMotion) {
                    const glintT = 1 - popProgress;
                    if (settleGlint === 'hole-seal') {
                        const gr = snap.gridCell * 0.22 * glintT;
                        if (gr > 0.01) {
                            builder.circle(sx, sy, gr, { fill: withAlpha(BEAD_HIGHLIGHT_HEX, 0.75 * glintT) });
                        }
                    } else {
                        const gc = snap.gridCell;
                        glintSheenPts[0] = sx - gc * 0.34;
                        glintSheenPts[1] = sy + gc * 0.10;
                        glintSheenPts[2] = sx - gc * 0.06;
                        glintSheenPts[3] = sy + gc * 0.34;
                        glintSheenPts[4] = sx + gc * 0.02;
                        glintSheenPts[5] = sy + gc * 0.32;
                        glintSheenPts[6] = sx - gc * 0.26;
                        glintSheenPts[7] = sy + gc * 0.08;
                        builder.polygon(glintSheenPts, { fill: withAlpha(BEAD_HIGHLIGHT_HEX, 0.55 * glintT) }, 8);
                    }
                }
                // `[WXG-T-1285 · spec §3.5]` J1-1 触底暖白高光闪（单峰 0 往复；墨复用
                // `BEAD_HIGHLIGHT_HEX` 既有色档，⛔ 零裸 hex）。`<= 0.005` 不画 ⇒
                // 静态默认帧零新增图元（封箱零漂移红线）。
                if (impactFlashA > 0.005) {
                    const flashHalf = (opts.size ?? snap.gridCell) * 0.35;
                    builder.rect(sx - flashHalf, sy - flashHalf, flashHalf * 2, flashHalf * 2, {
                        fill: withAlpha(BEAD_HIGHLIGHT_HEX, impactFlashA),
                        radius: flashHalf * 0.8,
                    });
                }
                if (fuseP > 0) {
                    // `[WXG-T-1353 · M4]` 保留 `holeless` 珠面材质（严禁纯色死方块覆盖），
                    // 仅叠轻量材质分流融釉罩（facet-4/matte 0.22，光泽/器物 0.10）。
                    const glazeA = ironGlazeMax * fuseP;
                    if (glazeA > 0.005) {
                        const glazeSize = opts.size ?? (snap.gridPitch + TILE_BLEED * 2) * boardScale;
                        builder.rect(sx - glazeSize / 2, sy - glazeSize / 2, glazeSize, glazeSize, {
                            fill: withAlpha(palette.panel, glazeA),
                            radius: 0,
                        });
                    }
                }
            }
            // [WXG-T-1146 §3.3] tray 锚选中色在盘面已无可填空格 ⇒ 对占据目标色格的异色「挡路豆」
            // 给极轻外沿脉冲（搬开即露洞读数）；环在珠体之上，与状态环同层。
            if (
                blockCueOn &&
                cell.colorIdx === activeColor &&
                (cell.beadColorIdx || cell.colorIdx) !== activeColor
            ) {
                // [用户 2026-12-10 裁「挡路豆圈与可落圈同形有歧义」· 方案 1] 挡路豆改**四角折角**
                // （非闭合圈）⇒ 与「可落空格」的闭合呼吸环图形语言分开：闭合圈 = 能落，折角 = 先搬开。
                const half = snap.gridCell / 2;
                const arm = snap.gridCell * 0.28;
                const ink = withAlpha(focusInk, blockRingA);
                for (let sxn = -1; sxn <= 1; sxn += 2) {
                    for (let syn = -1; syn <= 1; syn += 2) {
                        const px = bx + sxn * half;
                        const py = cy + syn * half;
                        builder.line(px, py, px - sxn * arm, py, ink, FOCUS_RING_LINEWIDTH);
                        builder.line(px, py, px, py - syn * arm, ink, FOCUS_RING_LINEWIDTH);
                    }
                }
            }
            // [T-244 十八批] `pulse` 档只走**亮度通道** ⇒ 罩层打底光 + 锁边环给轮廓（环几何与
            // `wrong`/`named`/`denied` 同一个 `drawStateRing` ⇒ 「这格有话说」是既有语言）。
            // ⛔ 零位移零缩放 ⇒ 与落位动画结构性正交。绘制序：珠体**之上**（与其余状态环同层），⛔ 不吃 lift/scale ⇒ 锁格心。
            // [WXG-T-1211 二十一批] 墨 = 本格**目标色**的宣告墨 `cueInkOf`（齐备时恒 == 珠色；
            // 浅珠 `shadeMid` / 中暗珠 `TRAY_DOT_INK`，烘焙期派生逐帧只查表）——旧 `endpoints.lit`
            // 对浅珠近乎零对比（R1/R2），划线留档 K-053；环线宽显式 3（`COLOR_WAVE_RING_LINEWIDTH`）。
            if (cwFlash > 0) {
                const cueInk = cueInkOf(inks, cell.colorIdx);
                builder.rect(bx - snap.gridPitch / 2, cy - snap.gridPitch / 2, snap.gridPitch, snap.gridPitch, {
                    fill: withAlpha(cueInk, cwFlash * COLOR_WAVE_GLAZE_ALPHA),
                    radius: 0,
                });
                drawStateRing(builder, bx, cy, snap.gridCell, cueInk, cwFlash * COLOR_WAVE_RING_ALPHA, COLOR_WAVE_RING_LINEWIDTH);
            }
            // [T-244 十八批] `lock` 档：该色已齐 ⇒ 常驻弱环（无任何往复、无时长；齐了就一直在）。
            // [WXG-T-1211] 墨同批改 `cueInkOf`；α 0.5 与线宽默认 2 不动（常驻不能抢读感）。
            if (cue === 'lock' && ((snap.colorLockedMask >> (cell.beadColorIdx || cell.colorIdx)) & 1) !== 0) {
                drawStateRing(builder, bx, cy, snap.gridCell, cueInkOf(inks, cell.colorIdx), COLOR_WAVE_LOCK_RING_ALPHA);
            }
            // 相 A 状态环：叠在珠体之上（同 `wrong` / `hint` 判例，最顶层）。
            // 候选 I 墨 = `palette.slotBorder`（§1.6.2a）⇒ 非 danger/hint 色，不抢玩法语义。
            if (named) {
                drawStateRing(builder, bx, cy, snap.gridCell, palette.slotBorder, solverHintA);
            }
            // G7 D1 退化环：同墨同线宽（§1.6.7 候选甲：size 50、α 恒 1、0 往复）。
            if (deniedP > 0 && snap.reduceMotion) {
                drawStateRing(builder, bx, cy, snap.gridCell, palette.slotBorder, 1, DENIED_RING_LINEWIDTH);
            }
            // [WXG-T-1153 · TODO-FLOW-06] Step 0 / Step 2a 目标 = **盘面错位珠**（有珠格）：
            // `hint` 蓝环（[WXG-T-1173 划线] 外扩脉冲示意环已删，呼吸蓝环保留）。
            // ⛔ 门 `snap.onboarding` ⇒ 非引导帧零新增图元（金样默认帧逐字节不变）。
            if (snap.onboarding && i === snap.hintRow && j === snap.hintCol) {
                drawStateRing(builder, bx, cy, snap.gridCell, palette.hintBlue, hintAlpha(snap.pulseClock, snap.reduceMotion));
            }
            // [WXG-T-1173 · spec §3.5] 闲置代表珠（错位珠）：[2026-12-20] 双档 A/B 闲置提示环
            // 叠在珠体之上，与其余状态环同层；⛔ 不改 `dimMix` / `lift`。
            if (idleBoard) {
                drawIdleHintRing(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion, snap.hintStyleTier);
                // `[WXG-T-1359 · spec §2.2]` 学徒 1 阶残局提示格加绘四角微发光角标。
                if (snap.apprenticeRank === 1) {
                    drawApprenticeEndgameCornerMarks(builder, bx, cy, snap.gridCell, palette, snap.pulseClock, snap.reduceMotion);
                }
            }
        }
    }
    // `[WXG-T-1359 · spec §2.1/§2.2]` 主动寻珠 4 矩形抠窗暗罩（120–780ms；跟随相机实算 lx/ly）。
    if (
        snap.locatePulseSource === 1 &&
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        snap.locateActiveElapsedMs >= LOCATE_ACTIVE_CUTOUT_START_MS &&
        snap.locateActiveElapsedMs < LOCATE_ACTIVE_CUTOUT_END_MS
    ) {
        const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        const ct =
            (snap.locateActiveElapsedMs - LOCATE_ACTIVE_CUTOUT_START_MS)
            / (LOCATE_ACTIVE_CUTOUT_END_MS - LOCATE_ACTIVE_CUTOUT_START_MS);
        const alpha = snap.reduceMotion ? 0.10 : LOCATE_CUTOUT_MAX_ALPHA * Math.sin(ct * Math.PI);
        drawLocateCutoutOverlay(builder, cx, cy, snap.gridCell, alpha, palette);
    }
    // `[WXG-T-1350 · E1–E3]` 寻珠定位脉冲（格循环**外**一次性 O(1)）：
    //  · `source=0`（旧调用不可标源）：保留旧单环行为（`WXG-T-1206` 兼容）；
    //  · `source=3`（smart）：仅 320ms 轻细环闪过（无驻留无字）；
    //  · `source=1|2`（active/idle）：E2 三层夹心收拢环 + `locateHoldProgress>0` 的 1.2s 驻留锁框 + E3 形状双编码；
    //  · 常态 `progress=0` 且 `hold=0` ⇒ 零新增图元（金样默认帧零漂移）。
    if (
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        (snap.locatePulseProgress > 0 || snap.locateHoldProgress > 0)
    ) {
        const lx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const ly = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        if (lx >= 0 && lx <= DESIGN_W && ly >= PUZZLE_BAND.yMin && ly <= PUZZLE_BAND.yMax) {
            const p = snap.locatePulseProgress;
            const source = snap.locatePulseSource;
            const kind = snap.locatePulseKind;
            const hold = snap.locateHoldProgress;
            if (source === 0) {
                if (p > 0) {
                    const pr = snap.reduceMotion
                        ? snap.gridCell * 0.58
                        : snap.gridCell * (1.15 - 0.59 * (1 - (1 - p) * (1 - p))); // ease-out 收拢（1.15 → 0.56 格）
                    const pa = snap.reduceMotion ? 0.9 : 0.9 * Math.sin(p * Math.PI); // 单峰非往复
                    builder.circle(lx, ly, pr, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: 2.5 });
                }
            } else if (source === 3) {
                const smartWindow = LOCATE_SMART_RING_MS / LOCATE_PULSE_MS;
                if (p > 0 && p <= smartWindow) {
                    const sr = locatePulseScreenRadius(snap.gridCell, p);
                    const sa = snap.reduceMotion ? 0.7 : 0.7 * Math.sin((p / smartWindow) * Math.PI);
                    builder.circle(lx, ly, sr, { stroke: withAlpha(palette.hintBlue, sa), lineWidth: 1.6 });
                }
            } else {
                // E2 双钳位夹心环线宽（模块级出参 ⇒ 立即取标量）
                const sw = sandwichRingWidths(snap.gridCell);
                const haloW = sw.haloW;
                const inkW = sw.inkW;
                const mainW = sw.mainW;
                const wInk = mainW + 2 * inkW;
                const wHalo = wInk + 2 * haloW;
                const half = snap.gridCell / 2;
                const squareR = snap.gridCell * 0.18;
                if (hold <= 0 && p > 0) {
                    // E2 三层高反差夹心环：暖纸厚白衬 + 可可深墨分界 + hintBlue 主环（零新增色、禁金）
                    const r = locatePulseScreenRadius(snap.gridCell, p);
                    const pa = snap.reduceMotion ? 1 : Math.sin(p * Math.PI);
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.panel, pa), lineWidth: wHalo });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.shadowInk, pa), lineWidth: wInk });
                    builder.circle(lx, ly, r, { stroke: withAlpha(palette.hintBlue, pa), lineWidth: mainW });
                }
                // E1 1.2s 驻留锁框（kind=1 由 E3 实线圆角框承担，避免叠画）：D1 静态双层锁框（panel 衬 + hintBlue 主）。
                if ((hold > 0 && kind !== 1) || (kind === 1 && (hold > 0 || p > 0))) {
                    const frameA = snap.reduceMotion || hold > 0 ? 1 : Math.sin(p * Math.PI);
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.panel, frameA),
                        lineWidth: wHalo,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.shadowInk, frameA),
                        lineWidth: wInk,
                        radius: squareR,
                    });
                    builder.rect(lx - half, ly - half, snap.gridCell, snap.gridCell, {
                        stroke: withAlpha(palette.hintBlue, frameA),
                        lineWidth: mainW,
                        radius: squareR,
                    });
                }
                const E3_DENSE_LOD_CELL_PX = 14;
                const e3DenseLod = snap.gridCell < E3_DENSE_LOD_CELL_PX;
                if (kind === 1) {
                    // E3 空落点：中心钉板空心圆珠孔呼吸虚影（α 0.24↔0.42，D1 静态 0.33）+ 色盲微型符号（<14px 跳过微符号）
                    const breathe = snap.reduceMotion ? 0 : Math.sin((snap.pulseClock / DANGER_PULSE_MS) * Math.PI * 2);
                    const holeA = snap.reduceMotion ? 0.33 : 0.33 + 0.09 * breathe;
                    builder.circle(lx, ly, snap.gridCell * 0.16, {
                        stroke: withAlpha(palette.shadowInk, holeA),
                        lineWidth: inkW,
                    });
                    if (snap.ghostSymbol && !e3DenseLod) {
                        drawGhostSymbol(builder, lx, ly, snap.gridCell, snap.locatePulseColorIdx, inks);
                    }
                } else if (kind === 2) {
                    // E3 挡路豆：+2px shadowInk 深可可底衬 + 3px 目标色虚线四角折线 + 格心轻移出上折符（<14px 跳过）+ 轻字
                    const arm = snap.gridCell * 0.34;
                    const dashW = 3;
                    const backW = dashW + 2 * 2;
                    const cueInk = cueInkOf(inks, snap.locatePulseColorIdx);
                    for (let sxn = -1; sxn <= 1; sxn += 2) {
                        for (let syn = -1; syn <= 1; syn += 2) {
                            const px = lx + sxn * half;
                            const py = ly + syn * half;
                            builder.line(px, py, px - sxn * arm, py, withAlpha(palette.shadowInk, 0.9), backW);
                            builder.line(px, py, px, py - syn * arm, withAlpha(palette.shadowInk, 0.9), backW);
                            drawDashedLine(builder, px, py, px - sxn * arm, py, cueInk, dashW);
                            drawDashedLine(builder, px, py, px, py - syn * arm, cueInk, dashW);
                        }
                    }
                    // 格心轻移出上折符（^，α 0.45；<14px 密盘 LOD 跳过）
                    if (!e3DenseLod) {
                        const ch = snap.gridCell * 0.24;
                        const upInk = withAlpha(palette.panel, 0.45);
                        builder.line(lx - ch, ly - ch * 0.3, lx, ly + ch * 0.7, upInk, 2.5);
                        builder.line(lx, ly + ch * 0.7, lx + ch, ly - ch * 0.3, upInk, 2.5);
                    }
                    // 轻字「先移开露洞」（零裸 hex，走 palette 既有墨色 + shadow）
                    builder.text(lx, ly - snap.gridCell * 0.9, '先移开露洞', {
                        fill: palette.panel,
                        font: UI_FONT.hudSmall,
                        align: 'center',
                        baseline: 'middle',
                        shadow: {
                            color: withAlpha(palette.shadowInk, 0.85),
                            offsetX: 0,
                            offsetY: -2,
                            blur: 2,
                        },
                    });
                }
            }
        }
    }
    // `[WXG-T-1359 · spec §2.2]` 主动寻珠飞萤（独立时间轴 220–320ms；从起点飞向目标）。
    if (
        snap.locatePulseSource === 1 &&
        snap.locatePulseRow >= 0 &&
        snap.locatePulseCol >= 0 &&
        snap.locateActiveElapsedMs > 0
    ) {
        const fx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.locatePulseCol;
        const fy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.locatePulseRow;
        drawLocateFirefly(
            builder,
            snap.locateFireflyOriginX,
            snap.locateFireflyOriginY,
            fx,
            fy,
            snap.locateActiveElapsedMs,
            palette,
            snap.reduceMotion,
        );
    }
    // `[WXG-T-1350 · E5]` 单色齐备末珠 1.4× 珠色柔光扩环（与过关烫熨互斥；静态 progress=0 零图元）。
    if (
        !ironOn &&
        snap.colorCompleteRingProgress > 0 &&
        snap.colorCompleteRingRow >= 0 &&
        snap.colorCompleteRingCol >= 0
    ) {
        const ccx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * snap.colorCompleteRingCol;
        const ccy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * snap.colorCompleteRingRow;
        const cp = snap.colorCompleteRingProgress;
        const cr = snap.gridCell * (0.7 + 0.7 * cp); // 终值 1.4× 格径
        const ca = snap.reduceMotion ? 0.8 : 0.85 * Math.sin(cp * Math.PI);
        builder.circle(ccx, ccy, cr, {
            stroke: withAlpha(beadColorOf(inks, snap.colorCompleteRingColorIdx), ca),
            lineWidth: 3,
        });
    }
    // `[WXG-T-1353 · M4]` 四拍手作烫熨渲染：
    // 拍 1：助烫纸由左上轻落贴合 + 浅胡桃纸边折线（α: 0→0.32）；
    // 拍 2：稳态 α=0.32 助烫纸 + 三层柔边暖琥珀热浪锋线 + 盘面包围盒内 9 朵双圆柔雾热汽；
    // 拍 3：自 α=0.32 向右上卷角滑出 76px + 纸背投影 + woodSheen 斜掠高光；
    // 拍 4：描边随 boardScale 同缩放（已在格前发）+ 8 枚错峰四角星屑。
    if (ironState.active && ironState.stage === 1 && !snap.reduceMotion && ironState.paperDropProgress > 0) {
        const dropShift = (1 - ironState.paperDropProgress) * 28;
        const px1 = boardX0 - dropShift;
        const py1 = boardY0 + dropShift;
        builder.rect(px1, py1, boardW, boardH, {
            fill: withAlpha(palette.panel, ironState.paperAlpha),
            stroke: withAlpha(palette.shadowInk, 0.22 * ironState.paperDropProgress),
            lineWidth: 1.5,
            radius: 0,
        });
    }
    if (ironState.active && ironState.stage === 2 && ironState.paperAlpha > 0) {
        builder.rect(boardX0, boardY0, boardW, boardH, {
            fill: withAlpha(palette.panel, ironState.paperAlpha),
            ...(snap.reduceMotion
                ? {}
                : { stroke: withAlpha(palette.shadowInk, 0.20), lineWidth: 1.5 }),
            radius: 0,
        });
        if (!snap.reduceMotion) {
            // 三层柔边暖琥珀热浪锋线（外柔 / 中暖 / 核心高光，两刀 Sutherland–Hodgman 裁剪零越界）
            const bandW = SWEEP_WIDTHS[0] * 1.8;
            const uMin = boardX0 - (boardY0 + boardH);
            const uMax = boardX0 + boardW - boardY0;
            const uc = uMin - bandW / 2 + ironState.sweepProgress * (uMax - uMin + bandW);
            const outerN = ironBandQuad(boardX0, boardY0, boardW, boardH, uc, bandW);
            if (outerN > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.woodSheen, IRON_PAPER_EDGE_ALPHA * 0.28) }, outerN * 2);
            }
            const midN = ironBandQuad(boardX0, boardY0, boardW, boardH, uc, bandW * 0.65);
            if (midN > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.panel, IRON_PAPER_EDGE_ALPHA * 0.55) }, midN * 2);
            }
            const coreN = ironBandQuad(boardX0, boardY0, boardW, boardH, uc, bandW * 0.30);
            if (coreN > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.woodSheen, IRON_PAPER_EDGE_ALPHA * 0.85) }, coreN * 2);
            }
            // 9 朵双圆柔雾热汽（黄金角确定性布点，严格钳在盘面内容包围盒内，零溢盘）
            const steamOff = (uc - (boardCx - boardCy)) / 2;
            const steamPx = boardCx + steamOff;
            const steamPy = boardCy - steamOff;
            const steamL = Math.min(boardW, boardH) * 0.85;
            for (let k = 0; k < IRON_STEAM_COUNT; k++) {
                const phase = (k * CONFETTI_GOLDEN_ANGLE / 360) % 1;
                const life = (ironState.sweepProgress * IRON_STEAM_CYCLES + phase) % 1;
                const t = ((k + 0.5) / IRON_STEAM_COUNT - 0.5) * steamL;
                const sr = IRON_STEAM_R_PX * (0.5 + 0.5 * life);
                const minX = boardX0 + sr;
                const maxX = boardX0 + boardW - sr;
                const minY = boardY0 + sr;
                const maxY = boardY0 + boardH - sr;
                const rawX = steamPx + t / Math.SQRT2;
                const rawY = steamPy + t / Math.SQRT2 + life * IRON_STEAM_RISE_PX;
                const sxp = minX <= maxX ? Math.max(minX, Math.min(maxX, rawX)) : boardCx;
                const syp = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : boardCy;
                const sa = Math.min(0.65, IRON_PAPER_BASE_ALPHA * 1.45) * Math.sin(Math.PI * life);
                if (sa <= 0.005) continue;
                builder.circle(sxp, syp, sr, { fill: withAlpha(palette.panel, sa * 0.65) });
                builder.circle(sxp + sr * 0.25, syp + sr * 0.2, sr * 0.55, { fill: withAlpha(palette.panel, sa) });
            }
        }
    }
    // 拍 3：助烫纸自 α=0.32 向右上卷角滑出 + 纸背投影 + woodSheen 釉面斜掠高光（非 D1；移除 peelProgress>0 守卫防 t=1020ms 断帧）
    if (ironState.active && ironState.stage === 3 && !snap.reduceMotion) {
        const p3 = ironState.peelProgress;
        const peelA = ironState.paperAlpha;
        if (peelA > 0.005) {
            const drift = IRON_PEEL_DRIFT_PX * p3;
            // 纸背投影（仅 p3 > 0 时绘制，避免 t=1020ms drift=0 瞬跳）
            if (p3 > 0) {
                builder.rect(boardX0 + drift - 3, boardY0 + drift - 5, boardW, boardH, {
                    fill: withAlpha(palette.shadowInk, 0.14 * Math.min(1, p3 * 4) * (1 - p3)),
                    radius: 0,
                });
            }
            // 滑出纸面 + 浅胡桃折边
            builder.rect(boardX0 + drift, boardY0 + drift, boardW, boardH, {
                fill: withAlpha(palette.panel, peelA),
                stroke: withAlpha(palette.shadowInk, 0.18 * (1 - p3)),
                lineWidth: 1.5,
                radius: 0,
            });
        }
        const sheenA = IRON_SHEEN_ALPHA * Math.sin(Math.PI * p3);
        if (sheenA > 0.005) {
            const bandW3 = SWEEP_WIDTHS[0] * 1.5;
            const uMin3 = boardX0 - (boardY0 + boardH);
            const uMax3 = boardX0 + boardW - boardY0;
            const uc3 = uMin3 - bandW3 / 2 + p3 * (uMax3 - uMin3 + bandW3);
            const n3 = ironBandQuad(boardX0, boardY0, boardW, boardH, uc3, bandW3);
            if (n3 > 2) {
                builder.polygon(ironBandOut, { fill: withAlpha(palette.woodSheen, sheenA) }, n3 * 2);
            }
        }
    }
    // 拍 4：8 枚错峰四角星屑（黄金角确定性布点，L4 ⛔ `Math.random`；D1 不画）
    if (ironState.active && ironState.stage === 4 && !snap.reduceMotion && ironState.sparkleProgress > 0) {
        const p4 = ironState.sparkleProgress;
        const rx = (boardW / 2 + CONFETTI_W) * boardScale;
        const ry = (boardH / 2 + CONFETTI_W) * boardScale;
        for (let k = 0; k < IRON_SPARKLE_COUNT; k++) {
            const delay = (k / IRON_SPARKLE_COUNT) * 0.35;
            const localP = Math.max(0, Math.min(1, (p4 - delay) / (1 - delay)));
            if (localP <= 0 || localP >= 1) continue;
            const sparkleA = Math.sin(Math.PI * localP);
            const ang = (k * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180;
            starPointsInto(
                ironStarPts,
                boardCx + Math.cos(ang) * rx,
                boardCy + Math.sin(ang) * ry,
                CONFETTI_W * (1.1 + 0.5 * sparkleA),
                4,
                k * CONFETTI_GOLDEN_ANGLE,
            );
            // `[WXG-T-1357 · spec §2.6]` `gold-stardust` 专属窗口①：拍 4 星屑改主题色染色（经典/其余套原色）。
            const starInk = theme.stardustFlashOnly
                ? (k % 2 === 0 ? theme.vfxAccent : theme.vfxGlow)
                : (k % 2 === 0 ? palette.clearRewardInk : palette.woodSheen);
            builder.polygon(ironStarPts, { fill: withAlpha(starInk, sparkleA) }, 16);
        }
    }
    // `[WXG-T-927 / T-928 → T-1106]` 珠面描边已上移到格循环**之前**（与底图同层、珠槽/珠面之下）；
    // ⛔ 不再在末尾补一笔（旧口径「末笔覆在珠面之上」已由用户令「再绘制珠槽和珠面」推翻）。
    // DEBUG 轮廓（`setDebugOutlines`）：主循环**之上**再叠一层，压在面板下、格内容之上。
    if (snap.debugOutlines) {
        for (let i = 0; i < snap.gridRows; i++) {
            for (let j = 0; j < snap.gridCols; j++) {
                const cell = snap.cells[i * snap.gridCols + j]!;
                if (cell.void) continue;
                const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * j;
                const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * i;
                drawDebugCellOutline(builder, cx, cy, snap.gridCell);
            }
        }
    }
    // `[WXG-T-1285 · spec §3.5]` J1-1/J1-2 冲击环与黄金角微星屑（格循环外 O(池) 一次）：
    // `impactCount <= 0 || reduceMotion` 早退 ⇒ 静态默认帧零新增图元（封箱零漂移红线）。
    drawImpactEffects(builder, snap, inks, impactRingGold, theme);
    // `[WXG-T-1357 · spec §2.6]` `gold-stardust` 专属窗口②：单色齐备光带前 `GOLD_STARDUST_FLASH_MAX_MS`（300ms）
    // 绕盘面中心散出 6 枚确定性黄金角菱形星芒（单峰 `sin(πu)` 零往复）；`>300ms` / D1 立即 0 命令。
    if (theme.stardustFlashOnly && !snap.reduceMotion && cwT > 0 && cwT <= GOLD_STARDUST_FLASH_MAX_MS) {
        const flashA = Math.sin(Math.PI * (cwT / GOLD_STARDUST_FLASH_MAX_MS));
        if (flashA > 0.005) {
            comboBoardRectInto(snap, comboBoardRect);
            const bcx = (comboBoardRect[0]! + comboBoardRect[2]!) / 2;
            const bcy = (comboBoardRect[1]! + comboBoardRect[3]!) / 2;
            const reachX = (comboBoardRect[2]! - comboBoardRect[0]!) * 0.42;
            const reachY = (comboBoardRect[3]! - comboBoardRect[1]!) * 0.42;
            const starR = Math.max(4, snap.gridCell * 0.34);
            for (let k = 0; k < GOLD_STARDUST_SPARK_COUNT; k++) {
                const ang = (k * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180;
                starPointsInto(
                    goldStardustStarPts,
                    bcx + Math.cos(ang) * reachX,
                    bcy + Math.sin(ang) * reachY,
                    starR * (0.75 + 0.35 * flashA),
                    4,
                    k * CONFETTI_GOLDEN_ANGLE,
                );
                builder.polygon(
                    goldStardustStarPts,
                    { fill: withAlpha(k % 2 === 0 ? theme.vfxAccent : theme.vfxGlow, flashA) },
                    16,
                );
            }
        }
    }
}

/**
 * `[WXG-T-1285 · spec §3.5]` 冲击特效绘制（`drawGrid` 末尾调用）：
 *  · 每条活跃槽 1 枚扩散圆环（`impactRingEnvelope`：半径单调外扩、α 单调衰减，零往复）；
 *    `ringGoldTint`（pearl 材质）走 `WOOD_CONTROL_INK.goldAccent`，其余走珠色 `lit` 端点
 *    （⛔ 零裸 hex，全部复用既有色源）；
 *  · `tier >= 1` 按黄金角 `idx × CONFETTI_GOLDEN_ANGLE × π/180 + p × 0.4` 确定性散出
 *    `IMPACT_SPARK_MED_COUNT (4)` / `IMPACT_SPARK_BIG_COUNT (6)` 枚外散淡出微星屑
 *    （零 RNG、零数组分配；α 随 progress 单调衰减到 0）。
 *  · 空槽（`row < 0`）与越界进度（`p <= 0 || p >= 1`）跳过 ⇒ 无效槽零图元。
 */
function drawImpactEffects(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    inks: BeadInks,
    ringGoldTint: boolean,
    theme: VfxTheme,
): void {
    if (snap.impactCount <= 0 || snap.reduceMotion) return;
    // `[WXG-T-1357 · spec §2.6]` 经典态 100% 原路径；非默认主题染色（`gold-stardust` α 上限 0.45，其余 ≤ 0.65）。
    const ringAlphaCap = theme.stardustFlashOnly ? 0.45 : 0.65;
    for (let k = 0; k < snap.impactRows.length; k++) {
        const p = snap.impactProgress[k]!;
        if (p <= 0 || p >= 1) continue;
        const row = snap.impactRows[k]!;
        const col = snap.impactCols[k]!;
        if (row < 0 || col < 0) continue;
        const cx = snap.gridLeft + snap.gridCell / 2 + snap.gridPitch * col;
        const cy = snap.gridTop - snap.gridCell / 2 - snap.gridPitch * row;
        impactRingEnvelope(p, false, impactRingScratch);
        const ringR = snap.gridCell * impactRingScratch.radiusRatio;
        const colorIdx = snap.impactColors[k]!;
        if (ringR > 0.5) {
            const ringInk = theme.isClassic
                ? (ringGoldTint ? WOOD_CONTROL_INK.goldAccent : endpointOf(inks, colorIdx).lit)
                : (ringGoldTint ? theme.vfxGlow : theme.vfxAccent);
            const ringA = theme.isClassic
                ? impactRingScratch.alpha
                : Math.min(impactRingScratch.alpha, ringAlphaCap);
            builder.circle(cx, cy, ringR, {
                stroke: withAlpha(ringInk, ringA),
                lineWidth: 2,
            });
        }
        const tier = snap.impactTiers[k]!;
        // `gold-stardust` 不额外喷射星屑（保持 ≤300ms 专属星尘克制语汇）。
        if (tier >= 1 && !theme.stardustFlashOnly) {
            const sparkCount = tier >= 2 ? IMPACT_SPARK_BIG_COUNT : IMPACT_SPARK_MED_COUNT;
            const sparkInk = theme.isClassic ? endpointOf(inks, colorIdx).lit : theme.vfxSecondary;
            for (let s = 0; s < sparkCount; s++) {
                const ang = (s * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180 + p * 0.4;
                const dist = snap.gridCell * (0.55 + 0.45 * p);
                builder.circle(
                    cx + Math.cos(ang) * dist,
                    cy + Math.sin(ang) * dist,
                    snap.gridCell * 0.07,
                    { fill: withAlpha(sparkInk, (1 - p) * 0.5) },
                );
            }
        }
    }
}
// #endregion

/**
 * G2′ 相 A：本格是否在被点名清单里。
 * 线性扫 ≤ `SOLVER_MAX_CELLS`（=3）⇒ 不建 Set / 不分配（热路径零分配）。
 */
function solverIsNamed(snap: BeadsSnapshot, row: number, col: number): boolean {
    for (let k = 0; k < snap.solverCellCount; k++) {
        if (snap.solverCellRows[k] === row && snap.solverCellCols[k] === col) return true;
    }
    return false;
}

/**
 * `[WXG-T-1290 · spec §3.4]` 点名格序号（供筛豆微晃按颗错相）。
 * 线性扫 ≤ `SOLVER_MAX_CELLS` ⇒ 不建 Set / 不分配（热路径零分配）；未命中回 `0`。
 */
function solverNamedIndex(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.solverCellCount; k++) {
        if (snap.solverCellRows[k] === row && snap.solverCellCols[k] === col) return k;
    }
    return 0;
}

/**
 * G7 轻压（WXG-T-152 / §1.6.7）：本格在播轻压的进度（`0` = 无）。
 * 线性扫定长数组 ⇒ 零分配；空槽/过窗槽已由 game 侧写为 `row = -1`（不会误匹配）。
 */
function deniedProgressAt(snap: BeadsSnapshot, row: number, col: number): number {
    const rows = snap.deniedRows;
    for (let k = 0; k < rows.length; k++) {
        if (rows[k] === row && snap.deniedCols[k] === col) return snap.deniedProgress[k]!;
    }
    return 0;
}

/** **[T-244]** 组归位落座格的 BFS 序号（同构 `solverLandStep`；-1 = 非落座格）。 */
function groupLandStep(snap: BeadsSnapshot, row: number, col: number): number {
    for (let k = 0; k < snap.groupLandCount; k++) {
        if (snap.groupLandRows[k] === row && snap.groupLandCols[k] === col) {
            return snap.groupLandSteps[k]!;
        }
    }
    return -1;
}

