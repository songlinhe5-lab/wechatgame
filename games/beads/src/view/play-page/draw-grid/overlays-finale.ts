/**
 * 棋盘绘制切片 6/6（[WXG-T-1401 / WXG-T-1459]）：格循环后收尾叠层。
 * M3 已下线旧 `WXG-T-1447` 多主题程序化矢量分支；当 `gpuVfxActive === true` 时
 * 退让 2D 冲击环与烫熨热汽/星屑（交由 GPU 导演渲染），Canvas2D/T0 保留轻量兜底。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { IRON_PAPER_BASE_ALPHA, IRON_PAPER_EDGE_ALPHA, IRON_PEEL_DRIFT_PX, IRON_SHEEN_ALPHA, IRON_SPARKLE_COUNT, IRON_STAGE1_MS, IRON_STAGE2_END_MS, IRON_STAGE2_START_MS, IRON_STEAM_COUNT, IRON_STEAM_CYCLES, IRON_STEAM_RISE_PX, IRON_STEAM_R_PX, IRON_SWEEPER_TEXTURE } from '../../../config/tuning/motion-wave.js';
import { DIALOG_CONTENT_TEXTURES } from '../../../config/tuning/dialog.js';
import { DESIGN_W, hudProgressBarBottomY } from '../../../config/tuning/layout.js';
import { fitTrayTopY } from '../../../systems/board-camera.js';
import { SWEEP_WIDTHS } from '../../../config/tuning/motion-solver.js';
import { CONFETTI_GOLDEN_ANGLE, CONFETTI_W } from '../../../config/tuning/motion-hint.js';
import { IMPACT_SPARK_BIG_COUNT, IMPACT_SPARK_MED_COUNT } from '../../../config/tuning/motion-flight.js';
import { WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import { type VfxTheme } from '../../../config/vfx-themes.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawDebugCellOutline } from '../../bead-render.js';
import { menuBitmapReady } from '../../bitmap-ready.js';
import { VFX_WARM_WHITE, endpointOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { impactRingEnvelope, type ImpactRingState } from '../../scene-vfx.js';
import { starPointsInto } from '../../shape-utils.js';
import { UI_FONT } from '../../ui-theme.js';
import { computeIronMountFrame, ironBandOut, ironBandQuad, type IronMountFrameRect } from '../shared.js';
import type { GridFrameCtx } from './base-helpers.js';

const ironStarPts: number[] = new Array(16).fill(0);
// `[WXG-T-1285 · spec §3.5]` J1-1 冲击环包络 scratch（模块级复用，⛔ 不进 drawGrid 每帧新建）。
const impactRingScratch: ImpactRingState = { radiusRatio: 0, alpha: 0 };
// `[WXG-T-1482]` 尊享版物理小熨斗位图 alpha 复用槽（热路径零分配）。
const ironSweeperOpts: { alpha: number } = { alpha: 1 };
const _overlayMountFrame: IronMountFrameRect = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, inset: 14 };
const _sealOpts: { alpha: number } = { alpha: 1 };

/** 格循环后收尾叠层：M4 四拍烫熨 → DEBUG 轮廓 → 冲击特效（GPU 激活时退让 2D 粒子/环）。 */
export function drawGridOverlaysFinale(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    palette: BeadsPalette,
    inks: BeadInks,
    theme: VfxTheme,
    ctx: GridFrameCtx,
    gpuVfxActive = false,
): void {
    const { boardX0, boardY0, boardW, boardH, boardCx, boardCy, boardScale, ironState, impactRingGold } = ctx;
    // `[WXG-T-1353 · M4]` 四拍手作烫熨渲染：
    // 拍 1：助烫纸由左上轻落贴合 + 浅胡桃纸边折线（α: 0→0.32）；
    // 拍 2：稳态 α=0.32 助烫纸 + 三层柔边暖琥珀热浪锋线 + 盘面包围盒内 9 朵双圆柔雾热汽；
    // 拍 3：自 α=0.32 向右上卷角滑出 76px + 纸背投影 + woodSheen 斜掠高光；
    // 拍 4：描边随 boardScale 同缩放（已在格前发）+ 8 枚错峰四角星屑。
    if (!gpuVfxActive && ironState.active && ironState.stage === 1 && !snap.reduceMotion && ironState.paperDropProgress > 0) {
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
    if (!gpuVfxActive && ironState.active && ironState.stage === 2 && ironState.paperAlpha > 0) {
        builder.rect(boardX0, boardY0, boardW, boardH, {
            fill: withAlpha(VFX_WARM_WHITE, ironState.paperAlpha),
            ...(snap.reduceMotion ? {} : { stroke: withAlpha(palette.shadowInk, 0.20), lineWidth: 1.5 }),
            radius: 0,
        });
        if (!snap.reduceMotion) {
            // 三层柔边暖琥珀热浪锋线（Canvas2D/T0 兜底；GPU 激活时退让给丝绒热浪 sheen Shader）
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
            // 9 朵双圆柔雾热汽（Canvas2D/T0 兜底；GPU 激活时由 iron-steam 粒子接管）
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
    // 拍 3：助烫纸向右上卷角滑出（仅 Canvas2D/T0 兜底；GPU 态零矩形白方框，完全交由逐珠剪影半熔压纹与瓷釉反光表现）
    if (!gpuVfxActive && ironState.active && ironState.stage === 3 && !snap.reduceMotion) {
        const p3 = ironState.peelProgress;
        const peelA = ironState.paperAlpha;
        if (peelA > 0.005) {
            const drift = IRON_PEEL_DRIFT_PX * p3;
            if (p3 > 0) {
                builder.rect(boardX0 + drift - 3, boardY0 + drift - 5, boardW, boardH, {
                    fill: withAlpha(palette.shadowInk, 0.14 * Math.min(1, p3 * 4) * (1 - p3)),
                    radius: 0,
                });
            }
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
    // `[WXG-T-1482]` 阶段 1 物理小熨斗（仅首次 3★ 完整尊享版 + 纯位图，零程序化兜底）：
    // 固定居中示意轨迹（不追随大图边角 void 空白）：拍 1 左上轻落 → 拍 2 走廊居中柔和 S 形往返熨平 → 拍 3 前半段右上轻抬淡出。
    if (
        snap.ironFinaleGrand === true &&
        !snap.reduceMotion &&
        ironState.active &&
        ironState.stage >= 1 &&
        ironState.stage <= 3 &&
        menuBitmapReady(IRON_SWEEPER_TEXTURE)
    ) {
        const baseSize = 156;
        const cx = DESIGN_W * 0.5;
        const cy = (fitTrayTopY() + hudProgressBarBottomY()) * 0.5;
        const ampX = 94;
        const ampY = 118;
        let soleX = cx - ampX;
        let soleY = cy + ampY;
        let ironScale = 1;
        let ironAlpha = 1;
        if (ironState.stage === 1) {
            const e1 = Math.max(0, Math.min(1, ironState.elapsedMs / IRON_STAGE1_MS));
            const ease1 = 1 - (1 - e1) * (1 - e1);
            soleX -= 32 * (1 - ease1);
            soleY += 46 * (1 - ease1);
            ironScale = 1.12 - 0.12 * ease1;
            ironAlpha = Math.min(1, e1 * 1.45);
        } else if (ironState.stage === 2) {
            const u2 = Math.max(0, Math.min(1, (ironState.elapsedMs - IRON_STAGE2_START_MS) / (IRON_STAGE2_END_MS - IRON_STAGE2_START_MS)));
            // `[WXG-T-1484]` 居中 S 形两趟示意（自上而下与行序熔平同拍）+ 往返按压微弹性（1.00↔0.96）
            soleX = cx - ampX * Math.cos(Math.PI * 2.5 * u2);
            soleY = cy + ampY - ampY * 2 * u2;
            ironScale = 1 - 0.04 * Math.abs(Math.sin(Math.PI * 2.5 * u2));
        } else {
            const u3 = Math.max(0, Math.min(1, ironState.peelProgress / 0.52));
            const e3 = u3 * u3;
            soleX = cx + 42 * e3;
            soleY = cy - ampY + 56 * e3;
            ironScale = 1 + 0.08 * e3;
            ironAlpha = 1 - u3;
        }
        if (ironAlpha > 0.01) {
            const drawSz = baseSize * ironScale;
            // `[WXG-T-1485]` 熨斗底接触阴影 + 拍 2 暖琥珀热晕 + 仅限底板边缘的 8 缕轻量蒸汽（零整盘白雾）
            const liftLift = ironState.stage === 1
                ? 1 - Math.min(1, ironState.elapsedMs / IRON_STAGE1_MS)
                : ironState.stage === 3 ? Math.min(1, ironState.peelProgress / 0.52) : 0;
            const shW = drawSz * 0.66;
            const shH = drawSz * 0.28;
            builder.rect(soleX + 4 + liftLift * 14 - shW * 0.5, soleY - 4 - liftLift * 16 - shH * 0.5, shW, shH, {
                fill: withAlpha(palette.shadowInk, 0.28 * (1 - 0.55 * liftLift) * ironAlpha),
                radius: drawSz * 0.14,
            });
            if (ironState.stage === 2) {
                const haloW = drawSz * 0.72;
                const haloH = drawSz * 0.34;
                builder.rect(soleX - haloW * 0.5, soleY - haloH * 0.5, haloW, haloH, {
                    fill: withAlpha(palette.woodSheen, 0.24),
                    radius: haloH * 0.5,
                });
                const u2 = Math.max(0, Math.min(1, (ironState.elapsedMs - IRON_STAGE2_START_MS) / (IRON_STAGE2_END_MS - IRON_STAGE2_START_MS)));
                for (let k = 0; k < 8; k++) {
                    const phase = (k * CONFETTI_GOLDEN_ANGLE / 360) % 1;
                    const life = (u2 * 3 + phase) % 1;
                    const sa = 0.42 * Math.sin(Math.PI * life);
                    if (sa <= 0.01) continue;
                    const side = k % 2 === 0 ? -1 : 1;
                    const frac = ((k * 0.618) % 1);
                    const wx = soleX + side * (32 + frac * 28);
                    const wy = soleY - 8 + life * 44;
                    const wr = 6 + 9 * life;
                    builder.circle(wx, wy, wr, { fill: withAlpha(VFX_WARM_WHITE, sa * 0.7) });
                    builder.circle(wx + side * wr * 0.3, wy + wr * 0.25, wr * 0.6, { fill: withAlpha(VFX_WARM_WHITE, sa) });
                }
            }
            ironSweeperOpts.alpha = ironAlpha;
            builder.blit(
                IRON_SWEEPER_TEXTURE,
                soleX - drawSz * 0.48,
                soleY - drawSz * 0.24,
                drawSz,
                drawSz,
                ironSweeperOpts,
            );
        }
    }
    // `[WXG-T-1486 / WXG-T-1488]` 拍 3→4 与结算定格态：博物馆玻璃蒙版（影箱内凹暗边 + 三道对角光学反光 + 角标星闪，严裁在画芯内）
    const showGlass = (ironState.active && ironState.stage >= 3 && !snap.reduceMotion) || ctx.ironSettled;
    if (showGlass) {
        const frameStage = ctx.ironSettled ? 4 : ironState.stage;
        computeIronMountFrame(snap, boardScale, fitTrayTopY(), hudProgressBarBottomY(), _overlayMountFrame, frameStage);
        const gx = _overlayMountFrame.x + _overlayMountFrame.inset;
        const gy = _overlayMountFrame.y + _overlayMountFrame.inset;
        const gw = _overlayMountFrame.w - _overlayMountFrame.inset * 2;
        const gh = _overlayMountFrame.h - _overlayMountFrame.inset * 2;
        const glassA = ctx.ironSettled ? 1 : ironState.stage === 3 ? Math.max(0, Math.min(1, (ironState.peelProgress - 0.30) / 0.70)) : 1;
        if (glassA > 0.01) {
            builder.rect(gx, gy, gw, gh, { fill: withAlpha(VFX_WARM_WHITE, 0.045 * glassA), radius: 7 });
            builder.rect(gx, gy + gh - 6, gw, 6, { fill: withAlpha(palette.shadowInk, 0.16 * glassA), radius: 0 });
            builder.rect(gx, gy, 5, gh, { fill: withAlpha(palette.shadowInk, 0.13 * glassA), radius: 0 });
            const drift = ctx.ironSettled ? 8 : ironState.stage === 4 ? (ironState.sparkleProgress - 0.35) * 44 : (ironState.peelProgress - 0.5) * 28;
            const uMid = (gx + gw * 0.5) - (gy + gh * 0.5);
            const minD = Math.min(gw, gh);
            const bw1 = minD * 0.22, uc1 = uMid - gw * 0.28 + drift;
            const n1 = ironBandQuad(gx, gy, gw, gh, uc1, bw1);
            if (n1 > 2) builder.polygon(ironBandOut, { fill: withAlpha(VFX_WARM_WHITE, 0.16 * glassA) }, n1 * 2);
            const bw2 = minD * 0.065, uc2 = uc1 + bw1 + minD * 0.055;
            const n2 = ironBandQuad(gx, gy, gw, gh, uc2, bw2);
            if (n2 > 2) builder.polygon(ironBandOut, { fill: withAlpha(VFX_WARM_WHITE, 0.28 * glassA) }, n2 * 2);
            const bw3 = minD * 0.10, uc3 = uMid + gw * 0.32 + drift * 0.6;
            const n3 = ironBandQuad(gx, gy, gw, gh, uc3, bw3);
            if (n3 > 2) builder.polygon(ironBandOut, { fill: withAlpha(VFX_WARM_WHITE, 0.11 * glassA) }, n3 * 2);
            builder.rect(gx + 1, gy + 1, gw - 2, gh - 2, { stroke: withAlpha(VFX_WARM_WHITE, 0.34 * glassA), lineWidth: 1.5, radius: 6 });
            const starR = ctx.ironSettled ? 10 : 10 + 3 * Math.sin(ironState.sparkleProgress * Math.PI * 2);
            starPointsInto(ironStarPts, gx + 22, gy + gh - 22, starR, 4, 15);
            builder.polygon(ironStarPts, { fill: withAlpha(VFX_WARM_WHITE, 0.52 * glassA) }, 8);
        }
    }
    // `[WXG-T-1485 / WXG-T-1486 / WXG-T-1488]` 拍 4 与结算定格态：右下角金色猫爪火漆章 + 底木框居中「已收录」名牌
    const showSealAndTag = (ironState.active && ironState.stage === 4 && !snap.reduceMotion) || ctx.ironSettled;
    if (showSealAndTag) {
        const grand = snap.ironFinaleGrand === true;
        const p4 = ctx.ironSettled ? 1 : ironState.sparkleProgress;
        const sealCx = _overlayMountFrame.x + _overlayMountFrame.w - _overlayMountFrame.inset - 14;
        const sealCy = _overlayMountFrame.y + _overlayMountFrame.inset + 18;
        if (menuBitmapReady(DIALOG_CONTENT_TEXTURES.memorialSeal) && p4 >= 0.03) {
            let sealScale = 1, liftX = 0, liftY = 0, sealAlpha = 1;
            if (!ctx.ironSettled) {
                if (grand) {
                    if (p4 < 0.20) {
                        const u = (p4 - 0.03) / 0.17, accel = u * u * u;
                        sealScale = 2.95 - 2.15 * accel; liftX = 18 * (1 - accel); liftY = 44 * (1 - accel); sealAlpha = Math.min(1, 0.18 + u * 1.15);
                    } else if (p4 < 0.29) {
                        const u = (p4 - 0.20) / 0.09; sealScale = 0.80 + 0.38 * (1 - (1 - u) * (1 - u));
                    } else if (p4 < 0.37) {
                        sealScale = 1.18 - 0.23 * ((p4 - 0.29) / 0.08);
                    } else if (p4 < 0.43) {
                        sealScale = 0.95 + 0.05 * ((p4 - 0.37) / 0.06);
                    }
                } else {
                    const u = Math.min(1, p4 / 0.24), e = u * u;
                    sealScale = 1.85 - 0.85 * e; liftY = 20 * (1 - e); sealAlpha = Math.min(1, u * 1.5);
                }
            }
            const hNorm = Math.min(1, liftY / 44);
            builder.circle(sealCx + 3 + liftX * 0.5, sealCy - 4 - liftY * 0.35, (grand ? 34 : 26) * (0.9 + 0.35 * hNorm), {
                fill: withAlpha(palette.shadowInk, (0.30 - 0.20 * hNorm) * sealAlpha),
            });
            if (!ctx.ironSettled && p4 >= 0.19 && p4 <= 0.62) {
                if (p4 < 0.32) {
                    const fu = (p4 - 0.19) / 0.13;
                    builder.circle(sealCx, sealCy, 26 + 38 * fu, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.64 * (1 - fu)) });
                    builder.circle(sealCx, sealCy, 18 + 26 * fu, { fill: withAlpha(VFX_WARM_WHITE, 0.78 * (1 - fu)) });
                }
                const r1P = Math.max(0, Math.min(1, (p4 - 0.19) / 0.36)), e1 = 1 - (1 - r1P) * (1 - r1P);
                if (r1P < 1) builder.circle(sealCx, sealCy, 22 + 64 * e1, { stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.92 * (1 - r1P)), lineWidth: Math.max(1, 5.0 - 3.6 * r1P) });
                if (grand && p4 >= 0.24 && p4 <= 0.60) {
                    const r2P = (p4 - 0.24) / 0.36, e2 = 1 - (1 - r2P) * (1 - r2P);
                    builder.circle(sealCx, sealCy, 30 + 86 * e2, { stroke: withAlpha(palette.woodSheen, 0.74 * (1 - r2P)), lineWidth: Math.max(0.8, 3.5 - 2.6 * r2P) });
                }
                if (grand && p4 <= 0.58) {
                    const sp = (p4 - 0.19) / 0.39, se = 1 - (1 - sp) * (1 - sp), dist = 26 + 66 * se;
                    for (let k = 0; k < 10; k++) {
                        const a = (k / 10) * Math.PI * 2 + 0.22;
                        const sx = sealCx + Math.cos(a) * dist, sy = sealCy + Math.sin(a) * dist;
                        if (k % 2 === 0) {
                            const ix = sealCx + Math.cos(a) * (dist - 16 * (1 - sp * 0.6)), iy = sealCy + Math.sin(a) * (dist - 16 * (1 - sp * 0.6));
                            builder.line(ix, iy, sx, sy, withAlpha(WOOD_CONTROL_INK.goldAccent, 0.92 * (1 - sp)), 2.4);
                        } else {
                            starPointsInto(ironStarPts, sx, sy, 7.5 * (1 - sp * 0.5), 4, k * 36 + sp * 90);
                            builder.polygon(ironStarPts, { fill: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.95 * (1 - sp)) }, 8);
                        }
                    }
                }
            }
            const sw = (grand ? 82 : 60) * sealScale;
            const sh = (grand ? 104 : 76) * sealScale;
            _sealOpts.alpha = sealAlpha;
            builder.blit(DIALOG_CONTENT_TEXTURES.memorialSeal, sealCx + liftX - sw * 0.5, sealCy + liftY - sh * 0.5, sw, sh, _sealOpts);
        }
        const tagA = ctx.ironSettled ? 1 : Math.min(1, Math.max(0, (p4 - 0.10) / 0.20));
        if (tagA > 0.01) {
            const label = snap.levelName ? `已收录 · ${snap.levelName}` : '已收录展厅';
            const tagH = 30;
            const tagW = Math.min(_overlayMountFrame.w - _overlayMountFrame.inset * 2 - 44, Math.max(136, label.length * 19 + 34));
            const tagCx = _overlayMountFrame.cx - 12;
            const tagCy = _overlayMountFrame.y + _overlayMountFrame.inset * 0.5;
            builder.rect(tagCx - tagW * 0.5, tagCy - tagH * 0.5, tagW, tagH, {
                fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.98 * tagA),
                stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.95 * tagA),
                lineWidth: 1.8,
                radius: 15,
            });
            builder.text(tagCx, tagCy, label, {
                fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, tagA),
                font: UI_FONT.cell,
                align: 'center',
                baseline: 'middle',
            });
        }
    }
    // 拍 4：8 枚错峰四角星屑（Canvas2D/T0 兜底；GPU 激活时由 iron-finale 接管；D1 不画）
    if (!gpuVfxActive && ironState.active && ironState.stage === 4 && !snap.reduceMotion && ironState.sparkleProgress > 0) {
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
            const starInk = !theme.isClassic
                ? (k % 2 === 0 ? theme.vfxAccent : theme.vfxGlow)
                : (k % 2 === 0 ? palette.clearRewardInk : palette.woodSheen);
            builder.polygon(ironStarPts, { fill: withAlpha(starInk, sparkleA) }, 16);
        }
    }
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
    // `[WXG-T-1459]` GPU 激活时 2D 冲击环退让给 GPU 导演；Canvas2D/T0 保留轻量单环兜底。
    if (!gpuVfxActive) {
        drawImpactEffects(builder, snap, inks, impactRingGold, theme);
    }
}

/**
 * 冲击特效轻量 2D 兜底（Canvas2D / T0 模式；旧 `WXG-T-1447` 多主题矢量分支已于 M3 退役）。
 */
function drawImpactEffects(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    inks: BeadInks,
    ringGoldTint: boolean,
    theme: VfxTheme,
): void {
    if (snap.impactCount <= 0 || snap.reduceMotion) return;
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
            const ringInk = !theme.isClassic
                ? (ringGoldTint ? theme.vfxGlow : theme.vfxAccent)
                : (ringGoldTint ? WOOD_CONTROL_INK.goldAccent : endpointOf(inks, colorIdx).lit);
            builder.circle(cx, cy, ringR, {
                stroke: withAlpha(ringInk, impactRingScratch.alpha),
                lineWidth: 2,
            });
        }
        const tier = snap.impactTiers[k]!;
        if (tier >= 1) {
            const sparkCount = tier >= 2 ? IMPACT_SPARK_BIG_COUNT : IMPACT_SPARK_MED_COUNT;
            const sparkInk = !theme.isClassic ? theme.vfxGlow : endpointOf(inks, colorIdx).lit;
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
