/**
 * 棋盘绘制切片 1/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：帧级共享类型 `GridFrameCtx` /
 * `FilledCellEval`、格循环前底图层 `drawGridPreBase`（告急宽光晕 / 剪影描边 / 残局多点暖纸亮晕，
 * 含落盘飞行包围盒预计算）与 `idleRingForBoard` / `focusBlockRingAlpha` /
 * `drawApprenticeEndgameCornerMarks`，自 `view/play-page/draw-grid.ts` **逐字搬出**。
 *
 * 依赖红线（spec §3.2）：子片之间 ⛔ 零同级 runtime 互引（仅允许 `import type` 本文件契约类型）；
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 一律直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 * 绘制调用序 / 命令流与 Base 逐字节等价（ui-golden + ux03 对拍为门）；热路径零分配、零裸 hex。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { FLIGHT_KIND_BOARD_TO_TRAY, FLIGHT_POOL_MAX } from '../../../config/tuning/motion-flight.js';
import { FOCUS_BLOCK_RING_ALPHA_MAX, FOCUS_BLOCK_RING_ALPHA_MIN, FOCUS_BLOCK_RING_ALPHA_STATIC, FOCUS_RING_PERIOD_MS } from '../../../config/tuning/motion-hint.js';
import { hudProgressBarBottomY } from '../../../config/tuning/layout.js';
import { DEFAULT_SKIN_ID, skinById, type BeadsSkin } from '../../../config/skins/registry.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import { fitTrayTopY } from '../../../systems/board-camera.js';
import type { BeadSettleGlint } from '../../../config/bead-material-feedback.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import type { FillPopEnvelope, FilledBeadOptions, TargetTileOptions } from '../../bead-render.js';
import { drawBoardOutline, drawBoardRimHalo } from '../../bead-outline.js';
import { VFX_WARM_WHITE, withAlpha, type BeadsPalette } from '../../palette.js';
import type { IronFinaleState, WaveEnvelope } from '../../scene-vfx.js';
import { drawEndgameMultiGlow } from '../../locate-vfx.js';
import { uiTintFxForSkin } from '../../ui-tint-fx.js';
import { breathe, celadonRimAlpha, computeIronMountFrame, type IronMountFrameRect } from '../shared.js';

const _mountFrame: IronMountFrameRect = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, inset: 14 };
const _sunRayPts: number[] = new Array(6).fill(0);

/**
 * 帧级共享包络/派生槽（`drawGrid` 循环外建一次，⛔ 不进逐格分支重算）。宿主 `draw-grid.ts`
 * 构造、各切片只读（`boardFlight*` 五标量由 `drawGridPreBase` 一次回填）。
 */
export interface GridFrameCtx {
    /** G1 `vfx_fill_pop` 包络槽（整帧共用，同一时刻至多一颗珠在落座）。 */
    pop: FillPopEnvelope;
    /** 单色 `jump` 档波浪槽（逐列覆写；`pulse` 改直算后不再进本槽）。 */
    wave: WaveEnvelope;
    /** L0 底 tile 选项框（empty/filled 两分支共用同一个对象 ⇒ 「两分支同参」结构性保证）。 */
    tileOpts: { -readonly [K in keyof TargetTileOptions]: TargetTileOptions[K] };
    /** `[WXG-T-1164]` 烫熨静态默认门（`waveProgress === 0 && !ironFused` ⇒ false ⇒ 零分叉）。 */
    ironOn: boolean;
    /** `[WXG-T-1488]` 结算定格态（拍 4 结束且 `ironFused === true` ⇒ 持续保留相框画在弹窗后）。 */
    ironSettled: boolean;
    /** 烫熨包络 scratch（模块级复用，每帧全字段覆写 ⇒ 无跨帧残值）。 */
    ironState: IronFinaleState;
    boardX0: number;
    boardY0: number;
    boardW: number;
    boardH: number;
    boardCx: number;
    boardCy: number;
    boardScale: number;
    cue: BeadsSnapshot['colorCueMode'];
    cwT: number;
    cwWindow: number;
    cwFlashDelay: number;
    cwColor: number;
    solverN: number;
    solverT: number;
    solverHintA: number;
    sizeSmall: boolean;
    beadDrawInset: number;
    dimMix: number;
    activeColor: number;
    dimOn: boolean;
    focusInk: string;
    blockCueOn: boolean;
    blockRingA: number;
    liftScale: number;
    groupLastRank: number;
    hideBoard: boolean;
    hideBeads: boolean;
    /** `[WXG-T-1350 · M1]` 落座 120ms 材质分流微光档（循环外一次派生）。 */
    settleGlint: BeadSettleGlint;
    /** `[WXG-T-1353 · M4]` 烫豆融釉罩 α 峰值（循环外一次派生）。 */
    ironGlazeMax: number;
    /** `[WXG-T-1285 · spec §3.5]` 材质弹性档：`pearl` 冲击环走暖金墨。 */
    impactRingGold: boolean;
    /** `[WXG-T-1489]` GPU 光效激活标志：true 时 Layer 1 撤掉白方块，切为 55ms 入钉聚光。 */
    gpuVfxActive: boolean;
    /** 落盘飞行目标行列包围盒预计算（`drawGridPreBase` 回填，draft 切片短路消费）。 */
    boardFlightCount: number;
    bfMinR: number;
    bfMaxR: number;
    bfMinC: number;
    bfMaxC: number;
}

/** 已填格逐格求值槽（`cell-filled-draft.ts` 模块级预分配、逐格覆写；`cell-filled-render.ts` 只读）。 */
export interface FilledCellEval {
    /** = 模块级 `beadDraft` 引用（零分配草稿写法，`const draft = beadDraft;` 在 draft 切片内）。 */
    opts: FilledBeadOptions;
    popProgress: number;
    isWave: boolean;
    cwFlash: number;
    named: boolean;
    deniedP: number;
    fuseP: number;
    sx: number;
    sy: number;
    groupLift: number;
    dropLift: number;
    glHidden: boolean;
    flightHidden: boolean;
    impactFlashA: number;
    beadColor: number;
}

/**
 * `[WXG-T-1359 · spec §2.2]` 学徒 1 阶残局提示格四角微发光角标（D1 静态）。
 */
export function drawApprenticeEndgameCornerMarks(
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
 * [WXG-T-1173 · spec §3.5] 闲置提示环命中判定（快照 `idleHint*` 已由投影只写**在带** pick，
 * view 无脑画环；托盘 pick 恒 `row/col = -1`、只认 `slot`）。定长 ≤ 3 线性扫，零分配。
 */
export function idleRingForBoard(snap: BeadsSnapshot, row: number, col: number): boolean {
    for (let i = 0; i < snap.idleHintCount; i++) {
        if (snap.idleHintRows[i] === row && snap.idleHintCols[i] === col) return true;
    }
    return false;
}

/** [WXG-T-1146] 0 空格「挡路豆」外沿轻提示 α：同周期、波段更轻；D1 → 静态。 */
export function focusBlockRingAlpha(clock: number, reduce: boolean): number {
    return reduce ? FOCUS_BLOCK_RING_ALPHA_STATIC : breathe(clock, FOCUS_RING_PERIOD_MS, FOCUS_BLOCK_RING_ALPHA_MIN, FOCUS_BLOCK_RING_ALPHA_MAX);
}

/**
 * 格循环前底图层（原宿主 L454–526 逐字搬入）：告急宽光晕（⛔ 必须先于 `drawBoardOutline`
 * 与珠体命令发出）、拍 4 抬升暖棕投影、剪影描边、落盘飞行包围盒预计算（回填 `ctx` 五标量）、
 * 残局多点暖纸亮晕（`back: true` 底图通道）。
 */
export function drawGridPreBase(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    ctx: GridFrameCtx,
): void {
    const { hideBoard, boardScale } = ctx;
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
            }
            // `[2026-12-26 选 A]` 告急红光统一由 `drawComboVfx::drawUrgentScreenRim` 沿全屏四边绘制，
            // 移除逐格多边形 `stroke` 的锯齿红三角描边。
        }
        // `[WXG-T-1482]` 移除拍 4 整盘 `boardW×boardH` 矩形灰影（浅米桌垫上会露出方形灰框边界），保持成品纯粹浮起。
        const isWarmDefault = snap.skinId === undefined || (skinById(snap.skinId)?.id ?? DEFAULT_SKIN_ID) === DEFAULT_SKIN_ID;
        const activeSkin = skinById(snap.skinId) ?? skinById(DEFAULT_SKIN_ID)!;
        // `[WXG-T-1485 / WXG-T-1486 / WXG-T-1488]` 拍 3→4 与结算定格态：3D 45°斜接实木相框 + 桌垫同源底纹画芯 + 四角金线花饰（全部 `back: true`）。
        const ironState = ctx.ironState;
        const frameVisible = (ironState.active && ironState.stage >= 3 && !snap.reduceMotion) || ctx.ironSettled;
        if (frameVisible) {
            const frameStage = ctx.ironSettled ? 4 : ironState.stage;
            const mountP = !ctx.ironSettled && ironState.stage === 3 ? 1 - (1 - ironState.peelProgress) * (1 - ironState.peelProgress) : 1;
            const hudBottom = hudProgressBarBottomY();
            computeIronMountFrame(snap, boardScale, fitTrayTopY(), hudBottom, _mountFrame, frameStage);
            const fx = _mountFrame.x, fy = _mountFrame.y, fw = _mountFrame.w, fh = _mountFrame.h, ins = _mountFrame.inset;
            if (!ctx.ironSettled && ironState.active && ironState.stage === 4) {
                const auraK = Math.min(1, ironState.sparkleProgress * 3.8);
                const maxD = Math.max(fw, fh), mcx = _mountFrame.cx, mcy = _mountFrame.cy;
                const r1 = maxD * 0.72, r2 = maxD * 0.56, r3 = maxD * 0.40;
                builder.rect(mcx - r1, mcy - r1, r1 * 2, r1 * 2, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.12 * auraK), radius: r1, back: true });
                builder.rect(mcx - r2, mcy - r2, r2 * 2, r2 * 2, { fill: withAlpha(palette.woodSheen, 0.15 * auraK), radius: r2, back: true });
                builder.rect(mcx - r3, mcy - r3, r3 * 2, r3 * 2, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.14 * auraK), radius: r3, back: true });
                if (snap.ironFinaleGrand === true) {
                    const rayR = maxD * 0.80, halfAng = 0.085, spin = ironState.sparkleProgress * 0.22;
                    for (let k = 0; k < 12; k++) {
                        const a = k * (Math.PI * 2 / 12) + spin;
                        _sunRayPts[0] = mcx; _sunRayPts[1] = mcy;
                        _sunRayPts[2] = mcx + Math.cos(a - halfAng) * rayR; _sunRayPts[3] = mcy + Math.sin(a - halfAng) * rayR;
                        _sunRayPts[4] = mcx + Math.cos(a + halfAng) * rayR; _sunRayPts[5] = mcy + Math.sin(a + halfAng) * rayR;
                        const rayInk = k % 2 === 0 ? withAlpha(WOOD_CONTROL_INK.goldAccent, 0.15 * auraK) : withAlpha(palette.woodSheen, 0.11 * auraK);
                        builder.polygon(_sunRayPts, { fill: rayInk, back: true }, 6);
                    }
                }
            }
            // 全部使用 rect/line（back: true）同落 Background 1:1 屏幕层，规避 BoardOutline 随 boardScale 缩放错位。
            builder.rect(fx + 5, fy - 11, fw, fh, { fill: withAlpha(palette.shadowInk, 0.22 * mountP), radius: 8, back: true });
            builder.rect(fx + 2, fy - 5, fw, fh, { fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.28 * mountP), radius: 6, back: true });
            if (fy + fh + 18 <= hudBottom - 2) {
                builder.rect(_mountFrame.cx - 10, fy + fh - 4, 20, 20, { stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, mountP), lineWidth: 3.5, radius: 10, back: true });
                builder.rect(_mountFrame.cx - 3.5, fy + fh - 5.5, 7, 7, { fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.9 * mountP), radius: 3.5, back: true });
            }
            drawMiteredOakFrame(builder, activeSkin, isWarmDefault, fx, fy, fw, fh, ins, mountP);
            drawMountMatInterior(builder, activeSkin, fx + ins, fy + ins, fw - ins * 2, fh - ins * 2, mountP);
            drawFrameBrassCorners(builder, fx, fy, fw, fh, ins, mountP);
        }
        const outlineColor = isWarmDefault ? WOOD_CONTROL_INK.walnutInsetBorder : uiTintFxForSkin(snap.skinId).tokens.woodFrameTint;
        drawBoardOutline(builder, snap, outlineColor, boardScale);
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
    ctx.boardFlightCount = boardFlightCount;
    ctx.bfMinR = bfMinR;
    ctx.bfMaxR = bfMaxR;
    ctx.bfMinC = bfMinC;
    ctx.bfMaxC = bfMaxC;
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
}

/** `[WXG-T-1486]` 相框内画芯：与当前穿戴台面垫同源底纹 + 双层金线框 + 四角 L 花饰与四边菱点（全部 `back: true`）。 */
function drawMountMatInterior(
    builder: RenderModelBuilder, skin: BeadsSkin, mx: number, my: number, mw: number, mh: number, mountP: number,
): void {
    const t = skin.tokens;
    const isWarm = skin.pattern === 'none';
    const baseFill = isWarm ? WOOD_CONTROL_INK.linenBg : t.background;
    const borderInk = isWarm ? WOOD_CONTROL_INK.linenBorder : t.panelBorder;
    builder.rect(mx, my, mw, mh, { fill: withAlpha(baseFill, 0.97 * mountP), stroke: withAlpha(borderInk, 0.85 * mountP), lineWidth: 1.5, radius: 8, back: true });
    const px0 = mx + 2, py0 = my + 2, px1 = mx + mw - 2, py1 = my + mh - 2;
    if (isWarm) {
        const warp = withAlpha(WOOD_CONTROL_INK.linenBorder, 0.22 * mountP), weft = withAlpha(VFX_WARM_WHITE, 0.26 * mountP);
        for (let gx = px0 + 14; gx < px1; gx += 22) builder.line(gx, py0, gx, py1, warp, 0.9, undefined, true);
        for (let gy = py0 + 14; gy < py1; gy += 22) builder.line(px0, gy, px1, gy, weft, 0.9, undefined, true);
        const dotFill = withAlpha(WOOD_CONTROL_INK.walnutInsetBorder, 0.10 * mountP);
        for (let gy = py0 + 20; gy < py1 - 10; gy += 28) for (let gx = px0 + 20; gx < px1 - 10; gx += 28) {
            builder.rect(gx - 1.2, gy - 1.2, 2.4, 2.4, { fill: dotFill, radius: 1.2, back: true });
        }
    } else if (skin.pattern === 'sakura-linen') {
        const warp = withAlpha(t.panelBorder, 0.26 * mountP), weft = withAlpha(t.slotDashed, 0.18 * mountP);
        for (let gx = px0 + 14; gx < px1; gx += 22) builder.line(gx, py0, gx, py1, warp, 0.9, undefined, true);
        for (let gy = py0 + 14; gy < py1; gy += 22) builder.line(px0, gy, px1, gy, weft, 0.9, undefined, true);
        const petal = withAlpha(t.panelBorder, 0.42 * mountP);
        for (let c = 0; c < 4; c++) {
            const cx = c % 2 === 0 ? mx + 26 : mx + mw - 26, cy = c < 2 ? my + 26 : my + mh - 26;
            builder.rect(cx - 5, cy - 3, 10, 6, { fill: petal, radius: 3, back: true });
            builder.rect(cx - 3, cy - 5, 6, 10, { fill: petal, radius: 3, back: true });
        }
    } else if (skin.pattern === 'studio-grid') {
        const gInk = withAlpha(t.slotDashed, 0.24 * mountP);
        for (let gx = px0 + 16; gx < px1; gx += 26) builder.line(gx, py0, gx, py1, gInk, 0.9, undefined, true);
        for (let gy = py0 + 16; gy < py1; gy += 26) builder.line(px0, gy, px1, gy, gInk, 0.9, undefined, true);
        const bInk = withAlpha(t.slotBorder, 0.36 * mountP);
        for (let c = 0; c < 4; c++) {
            const cx = c % 2 === 0 ? mx + 26 : mx + mw - 26, cy = c < 2 ? my + 26 : my + mh - 26;
            builder.rect(cx - 5, cy - 5, 10, 10, { stroke: bInk, lineWidth: 1.4, radius: 5, back: true });
        }
    } else if (skin.pattern === 'celadon-weave') {
        const bandFill = withAlpha(t.panelBorder, 0.16 * mountP), weft = withAlpha(t.slotBorder, 0.22 * mountP);
        for (let gy = py0, row = 0; gy < py1; gy += 26, row++) {
            if (row % 2 === 0) builder.rect(px0, gy, px1 - px0, Math.min(26, py1 - gy), { fill: bandFill, back: true });
            if (row > 0) builder.line(px0, gy, px1, gy, weft, 0.9, undefined, true);
        }
    } else if (skin.pattern === 'walnut-plank') {
        const seam = withAlpha(t.slotDashed, 0.28 * mountP), alt = withAlpha(t.panel, 0.18 * mountP);
        for (let gx = px0, col = 0; gx < px1; gx += 42, col++) {
            if (col % 2 === 0) builder.rect(gx, py0, Math.min(42, px1 - gx), py1 - py0, { fill: alt, back: true });
            if (col > 0) builder.line(gx, py0, gx, py1, seam, 1.0, undefined, true);
        }
    } else if (skin.pattern === 'winter-fleece') {
        const rib = withAlpha(t.slotBorder, 0.26 * mountP);
        for (let gy = py0 + 14; gy < py1; gy += 20) builder.line(px0, gy, px1, gy, rib, 1.0, undefined, true);
    } else {
        const chk = withAlpha(t.slotDashed, 0.18 * mountP);
        for (let gx = px0; gx < px1; gx += 48) builder.rect(gx, py0, Math.min(24, px1 - gx), py1 - py0, { fill: chk, back: true });
        for (let gy = py0; gy < py1; gy += 48) builder.rect(px0, gy, px1 - px0, Math.min(24, py1 - gy), { fill: chk, back: true });
    }
    const goldInk = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.72 * mountP);
    const subInk = withAlpha(borderInk, 0.48 * mountP);
    builder.rect(mx + 6, my + 6, mw - 12, mh - 12, { stroke: goldInk, lineWidth: 1.3, radius: 6, back: true });
    builder.rect(mx + 11, my + 11, mw - 22, mh - 22, { stroke: subInk, lineWidth: 0.9, radius: 4, back: true });
    const arm = 22, cOff = 12, dotFill = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.85 * mountP);
    for (let c = 0; c < 4; c++) {
        const sx = c % 2 === 0 ? 1 : -1, sy = c < 2 ? 1 : -1;
        const ox = c % 2 === 0 ? mx + cOff : mx + mw - cOff, oy = c < 2 ? my + cOff : my + mh - cOff;
        builder.line(ox, oy, ox + sx * arm, oy, goldInk, 2.0, undefined, true);
        builder.line(ox, oy, ox, oy + sy * arm, goldInk, 2.0, undefined, true);
        builder.rect(ox + sx * 5 - 2.5, oy + sy * 5 - 2.5, 5, 5, { fill: dotFill, radius: 1.2, back: true });
    }
    const midX = mx + mw * 0.5, midY = my + mh * 0.5;
    builder.rect(midX - 3, my + 9, 6, 6, { fill: dotFill, radius: 1.5, back: true });
    builder.rect(midX - 3, my + mh - 15, 6, 6, { fill: dotFill, radius: 1.5, back: true });
    builder.rect(mx + 9, midY - 3, 6, 6, { fill: dotFill, radius: 1.5, back: true });
    builder.rect(mx + mw - 15, midY - 3, 6, 6, { fill: dotFill, radius: 1.5, back: true });
}

/** `[WXG-T-1488]` 3D 45°斜接雕花实木相框：纯 rect/line（`back: true`）落 Background 1:1 屏幕层，严保 Cocos/Canvas2D 一致。 */
function drawMiteredOakFrame(
    builder: RenderModelBuilder, skin: BeadsSkin, isWarm: boolean,
    fx: number, fy: number, fw: number, fh: number, ins: number, mountP: number,
): void {
    const tTop = withAlpha(isWarm ? WOOD_CONTROL_INK.confirmTop : skin.uiTint.woodFrameTint, 0.98 * mountP);
    const tLeft = withAlpha(isWarm ? WOOD_CONTROL_INK.confirmBg : skin.uiTint.btnCancelTint, 0.98 * mountP);
    const tRight = withAlpha(isWarm ? WOOD_CONTROL_INK.confirmBot : skin.uiTint.woodWellTint, 0.98 * mountP);
    const tBot = withAlpha(isWarm ? WOOD_CONTROL_INK.walnutRowAlt : WOOD_CONTROL_INK.walnutInset, 0.99 * mountP);
    // 1. 深胡桃外廓 + 四向受光实木条
    builder.rect(fx, fy, fw, fh, { fill: withAlpha(WOOD_CONTROL_INK.confirmStroke, 0.96 * mountP), radius: 5, back: true });
    builder.rect(fx + 2, fy + 2, fw - 4, ins - 2, { fill: tBot, back: true });
    builder.rect(fx + fw - ins, fy + 2, ins - 2, fh - 4, { fill: tRight, back: true });
    builder.rect(fx + 2, fy + 2, ins - 2, fh - 4, { fill: tLeft, back: true });
    builder.rect(fx + 2, fy + fh - ins, fw - 4, ins - 2, { fill: tTop, back: true });
    // 2. 四角真实 45° 斜接拼缝三角带
    for (let k = 2; k < ins; k += 2) {
        builder.line(fx + k, fy + k, fx + ins, fy + k, tBot, 2.2, undefined, true);
        builder.line(fx + fw - ins, fy + k, fx + fw - k, fy + k, tBot, 2.2, undefined, true);
        builder.line(fx + fw - k, fy + fh - k, fx + fw - 2, fy + fh - k, tRight, 2.2, undefined, true);
        builder.line(fx + 2, fy + fh - k, fx + k, fy + fh - k, tLeft, 2.2, undefined, true);
    }
    // 3. 立体雕花倒角光影（外凸高光脊 + 外侧暗槽 + 中脊刻槽 + 内棱反光）
    builder.rect(fx + 4, fy + fh - ins * 0.36, fw - 8, ins * 0.22, { fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.38 * mountP), back: true });
    builder.rect(fx + ins * 0.14, fy + 4, ins * 0.22, fh - 8, { fill: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.22 * mountP), back: true });
    builder.rect(fx + fw - ins * 0.36, fy + 4, ins * 0.22, fh - 8, { fill: withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.28 * mountP), back: true });
    builder.rect(fx + 4, fy + ins * 0.14, fw - 8, ins * 0.22, { fill: withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.36 * mountP), back: true });
    builder.rect(fx + ins * 0.56, fy + ins * 0.56, fw - ins * 1.12, fh - ins * 1.12, { stroke: withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.45 * mountP), lineWidth: 2.0, back: true });
    builder.rect(fx + ins * 0.56 + 1.5, fy + ins * 0.56 - 1.5, fw - ins * 1.12, fh - ins * 1.12, { stroke: withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.26 * mountP), lineWidth: 1.2, back: true });
    // 4. 顺纹木丝（距两端内缩 ins）
    const gDark = withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.16 * mountP);
    const gLite = withAlpha(WOOD_CONTROL_INK.confirmHighlight, 0.14 * mountP);
    for (let s = 0; s < 2; s++) {
        const off = s === 0 ? ins * 0.30 : ins * 0.68, gInk = s === 0 ? gDark : gLite;
        builder.line(fx + ins, fy + fh - off, fx + fw - ins, fy + fh - off, gInk, 1.3, undefined, true);
        builder.line(fx + ins, fy + off, fx + fw - ins, fy + off, gInk, 1.3, undefined, true);
        builder.line(fx + off, fy + ins, fx + off, fy + fh - ins, gInk, 1.3, undefined, true);
        builder.line(fx + fw - off, fy + ins, fx + fw - off, fy + fh - ins, gInk, 1.3, undefined, true);
    }
    // 5. 四角 45° 斜接暗缝线
    const seam = withAlpha(WOOD_CONTROL_INK.confirmStroke, 0.72 * mountP);
    builder.line(fx + 1, fy + 1, fx + ins, fy + ins, seam, 1.4, undefined, true);
    builder.line(fx + fw - 1, fy + 1, fx + fw - ins, fy + ins, seam, 1.4, undefined, true);
    builder.line(fx + 1, fy + fh - 1, fx + ins, fy + fh - ins, seam, 1.4, undefined, true);
    builder.line(fx + fw - 1, fy + fh - 1, fx + fw - ins, fy + fh - ins, seam, 1.4, undefined, true);
    // 6. 内嵌 5px 鎏金画框内衬线
    const fLip = ins - 5;
    builder.rect(fx + fLip, fy + fLip, fw - fLip * 2, fh - fLip * 2, { fill: withAlpha(WOOD_CONTROL_INK.contentBorder, 0.96 * mountP), stroke: withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.78 * mountP), lineWidth: 1.4, back: true });
    const gx0 = fx + ins - 2.5, gx1 = fx + fw - ins + 2.5, gy0 = fy + ins - 2.5, gy1 = fy + fh - ins + 2.5;
    const shadeGold = withAlpha(WOOD_CONTROL_INK.amberTabBot, 0.85 * mountP), litGold = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.98 * mountP);
    builder.line(gx0, gy1, gx1, gy1, shadeGold, 2.0, undefined, true);
    builder.line(gx0, gy0, gx0, gy1, shadeGold, 2.0, undefined, true);
    builder.line(gx0, gy0, gx1, gy0, litGold, 2.2, undefined, true);
    builder.line(gx1, gy0, gx1, gy1, litGold, 2.2, undefined, true);
}

/** `[WXG-T-1488]` 四角做旧黄铜 L 形包角护片 + 高光钉帽（画于画芯之上，`back: true`）。 */
function drawFrameBrassCorners(
    builder: RenderModelBuilder, fx: number, fy: number, fw: number, fh: number, ins: number, mountP: number,
): void {
    const arm = Math.round(ins * 1.45), thick = Math.max(5.5, ins * 0.28);
    const bFill = withAlpha(PLAY_PLAN_D_TOKENS.brassRivet, 0.96 * mountP);
    const bStroke = withAlpha(WOOD_CONTROL_INK.confirmShadow, 0.85 * mountP);
    const capFill = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.92 * mountP);
    for (let c = 0; c < 4; c++) {
        const left = c % 2 === 0, bot = c < 2;
        const ox = left ? fx : fx + fw, oy = bot ? fy : fy + fh;
        const hx = left ? ox : ox - arm, hy = bot ? oy : oy - thick;
        const vx = left ? ox : ox - thick, vy = bot ? oy : oy - arm;
        builder.rect(hx, hy, arm, thick, { fill: bFill, stroke: bStroke, lineWidth: 1.1, back: true });
        builder.rect(vx, vy, thick, arm, { fill: bFill, stroke: bStroke, lineWidth: 1.1, back: true });
        builder.rect(left ? ox : ox - 4.5, bot ? oy : oy - 4.5, 4.5, 4.5, { fill: capFill, back: true });
        const nx1 = left ? ox + arm - 5.5 : ox - arm + 5.5, ny1 = bot ? oy + thick * 0.5 : oy - thick * 0.5;
        const nx2 = left ? ox + thick * 0.5 : ox - thick * 0.5, ny2 = bot ? oy + arm - 5.5 : oy - arm + 5.5;
        builder.rect(nx1 - 1.8, ny1 - 1.8, 3.6, 3.6, { fill: bStroke, radius: 1.8, back: true });
        builder.rect(nx2 - 1.8, ny2 - 1.8, 3.6, 3.6, { fill: bStroke, radius: 1.8, back: true });
    }
}
