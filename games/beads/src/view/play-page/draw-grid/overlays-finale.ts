/**
 * 棋盘绘制切片 6/6（[WXG-T-1401 · Wave F2 v1.1] spec §3.1）：格循环后收尾叠层
 * （原宿主 L1255–1490 逐字搬入）：M4 四拍手作烫熨（拍 1–4）、DEBUG 轮廓、
 * `drawImpactEffects` 冲击环/微星屑、`gold-stardust` 金箔星芒。
 *
 * 依赖红线（spec §3.2）：⛔ 零同级 runtime 互引（仅 `import type` base-helpers 契约类型）、
 * ⛔ 严禁反引 `../draw-grid.js`；tuning 直连 `../../../config/tuning/<subfile>.js`（禁 barrel）。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { IRON_PAPER_BASE_ALPHA, IRON_PAPER_EDGE_ALPHA, IRON_PEEL_DRIFT_PX, IRON_SHEEN_ALPHA, IRON_SPARKLE_COUNT, IRON_STEAM_COUNT, IRON_STEAM_CYCLES, IRON_STEAM_RISE_PX, IRON_STEAM_R_PX } from '../../../config/tuning/motion-wave.js';
import { SWEEP_WIDTHS } from '../../../config/tuning/motion-solver.js';
import { CONFETTI_GOLDEN_ANGLE, CONFETTI_W } from '../../../config/tuning/motion-hint.js';
import { IMPACT_SPARK_BIG_COUNT, IMPACT_SPARK_MED_COUNT } from '../../../config/tuning/motion-flight.js';
import { WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import { GOLD_STARDUST_FLASH_MAX_MS, type VfxTheme } from '../../../config/vfx-themes.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawDebugCellOutline } from '../../bead-render.js';
import { VFX_WARM_WHITE, endpointOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { impactRingEnvelope, type ImpactRingState } from '../../scene-vfx.js';
import { starPointsInto } from '../../shape-utils.js';
import { comboBoardRect, comboBoardRectInto, ironBandOut, ironBandQuad } from '../shared.js';
import type { GridFrameCtx } from './base-helpers.js';

const ironStarPts: number[] = new Array(16).fill(0);
// `[WXG-T-1357 · spec §2.6]` `gold-stardust` 金箔星尘 6 枚四角星顶点 scratch（模块级复用零分配）。
const goldStardustStarPts: number[] = new Array(16).fill(0);
const GOLD_STARDUST_SPARK_COUNT = 6;

// `[WXG-T-1285 · spec §3.5]` J1-1 冲击环包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建）。
const impactRingScratch: ImpactRingState = { radiusRatio: 0, alpha: 0 };

/** 格循环后收尾叠层（原宿主 L1255–1427）：M4 四拍烫熨 → DEBUG 轮廓 → 冲击特效 → 金星芒。 */
export function drawGridOverlaysFinale(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    theme: VfxTheme,
    ctx: GridFrameCtx,
): void {
    const { boardX0, boardY0, boardW, boardH, boardCx, boardCy, boardScale, ironState, cwT, impactRingGold } = ctx;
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
            fill: withAlpha(VFX_WARM_WHITE, ironState.paperAlpha),
            stroke: withAlpha(palette.shadowInk, 0.22 * ironState.paperDropProgress),
            lineWidth: 1.5,
            radius: 0,
        });
    }
    if (ironState.active && ironState.stage === 2 && ironState.paperAlpha > 0) {
        builder.rect(boardX0, boardY0, boardW, boardH, {
            fill: withAlpha(VFX_WARM_WHITE, ironState.paperAlpha),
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
                builder.polygon(ironBandOut, { fill: withAlpha(VFX_WARM_WHITE, IRON_PAPER_EDGE_ALPHA * 0.55) }, midN * 2);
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
                builder.circle(sxp, syp, sr, { fill: withAlpha(VFX_WARM_WHITE, sa * 0.65) });
                builder.circle(sxp + sr * 0.25, syp + sr * 0.2, sr * 0.55, { fill: withAlpha(VFX_WARM_WHITE, sa) });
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
                fill: withAlpha(VFX_WARM_WHITE, peelA),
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
