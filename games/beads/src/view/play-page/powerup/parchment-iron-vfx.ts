/**
 * parchment-iron-vfx.ts — 熨贴片（`windowRestore`）v11 方案 A「烘焙烫纸贴片」演出切片（WXG-T-1519）。
 * 依赖红线：零反引 `draw-powerup-band.ts`、零裸 hex（走 `IRON_PARCHMENT_INK` / `WOOD_CONTROL_INK`）、热路径零分配。
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { POWERUP_FX_IRON_MS, POWERUP_IRON_STEAM_COUNT, POWERUP_IRON_STEAM_RISE_PX } from '../../../config/tuning/motion-solver.js';
import type { VfxTheme } from '../../../config/vfx-themes.js';
import { IRON_PARCHMENT_INK, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { withAlpha } from '../../palette.js';
import { boardCenterX, boardCenterY, clipXmY } from '../shared.js';

const cfxWave: number[] = new Array(20).fill(0);
const cfxWaveClip: number[] = new Array(20).fill(0);
const cfxPaperRect: number[] = new Array(8).fill(0);
const cfxRemPoly: number[] = new Array(20).fill(0);
const cfxRemShadow: number[] = new Array(20).fill(0);
const cfxCurlTmp: number[] = new Array(20).fill(0);
const cfxCurlSrc: number[] = new Array(20).fill(0);
const cfxCurlDst: number[] = new Array(20).fill(0);
const cfxCurlShadow: number[] = new Array(20).fill(0);
const cfxSheenRect: number[] = new Array(8).fill(0);
const cfxSheenA: number[] = new Array(20).fill(0);
const cfxSheenB: number[] = new Array(20).fill(0);
const cfxEarPoly: number[] = new Array(6).fill(0);
const cfxEarShadow: number[] = new Array(6).fill(0);
const cfxPaintScratch: { fill?: string; stroke?: string; lineWidth?: number } = {};

function clamp01Local(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function offsetPolyInto(src: number[], n: number, dst: number[], dx: number, dy: number): void {
    for (let i = 0; i < n; i++) {
        dst[i * 2] = src[i * 2]! + dx;
        dst[i * 2 + 1] = src[i * 2 + 1]! + dy;
    }
}

function drawClippedHeatBand(
    builder: RenderModelBuilder,
    poly: number[],
    polyN: number,
    uMin: number,
    uMax: number,
    uNorm: number,
    bandW: number,
    colorHex: string,
    alpha: number,
): void {
    if (alpha <= 0.005 || polyN < 3) return;
    const uc = uMin - bandW + uNorm * (uMax - uMin + bandW);
    let n = clipXmY(poly, polyN, cfxWave, uc, true);
    if (n < 3) return;
    n = clipXmY(cfxWave, n, cfxWaveClip, uc + bandW, false);
    if (n < 3) return;
    cfxPaintScratch.fill = withAlpha(colorHex, alpha);
    cfxPaintScratch.stroke = undefined;
    cfxPaintScratch.lineWidth = undefined;
    builder.polygon(cfxWaveClip, cfxPaintScratch, n * 2);
}

/**
 * 熨贴片（v11 方案 A）：「烘焙烫纸贴片 · 覆压 → 透纸热变 → 顺角揭开」。
 * 在 `gpuPowerupVfxActive === true` 与 `false` 下均作为主角绘制，GPU 仅补克制外框、外缘蒸汽与四角收尾微星。
 */
export function drawIronPowerupFx(
    builder: RenderModelBuilder,
    snap: BeadsSnapshot,
    p: number,
    theme: VfxTheme,
    gpuPowerupVfxActive: boolean,
): void {
    const rows = snap.powerupIronRows;
    const cols = snap.powerupIronCols;
    if (rows <= 0 || cols <= 0 || snap.powerupIronRow < 0 || snap.powerupIronCol < 0) return;
    const cell = snap.gridCell;
    const borderHex = theme.isClassic ? IRON_PARCHMENT_INK.paperBorder : theme.vfxAccent;
    const cx0 = boardCenterX(snap, snap.powerupIronCol) - cell / 2;
    const cx1 = boardCenterX(snap, snap.powerupIronCol + cols - 1) + cell / 2;
    const cyTop = boardCenterY(snap, snap.powerupIronRow) + cell / 2;
    const cyBot = boardCenterY(snap, snap.powerupIronRow + rows - 1) - cell / 2;
    const w = cx1 - cx0;
    const h = cyTop - cyBot;
    const pad = Math.max(6, Math.round(cell * 0.22));
    const px0 = cx0 - pad;
    const px1 = cx1 + pad;
    const pyBot = cyBot - pad;
    const pyTop = cyTop + pad;
    const pw = px1 - px0;
    const ph = pyTop - pyBot;
    const mcx = (px0 + px1) * 0.5;
    const mcy = (pyBot + pyTop) * 0.5;

    if (snap.reduceMotion) {
        const env = Math.sin(Math.PI * clamp01Local(p));
        if (env <= 0.005) return;
        builder.rect(px0, pyBot, pw, ph, {
            fill: withAlpha(IRON_PARCHMENT_INK.paperFill, 0.28 * env),
            stroke: withAlpha(borderHex, 0.78 * env),
            lineWidth: 2,
            radius: Math.round(cell * 0.16),
        });
        return;
    }

    const tMs = clamp01Local(p) * POWERUP_FX_IRON_MS;
    const ear = Math.max(16, Math.round(cell * 0.48));
    const uMin = px0 - pyTop;
    const uMax = px1 - pyBot;
    const cEar = uMin + ear;
    const maxWH = pw > ph ? pw : ph;

    // Beat 1 & Beat 2 (0–840ms): 覆贴轻压 + 左上预折耳 + 透纸暖金热锋
    if (tMs < 840) {
        let scale = 1;
        let yLift = 0;
        let paperAlpha = 1;
        if (tMs < 150) {
            const u1 = clamp01Local(tMs / 150);
            const e1 = 1 - (1 - u1) * (1 - u1) * (1 - u1);
            scale = 1.09 - 0.105 * e1;
            yLift = 16 * (1 - e1);
            paperAlpha = Math.min(1, u1 * 1.45);
        } else if (tMs < 220) {
            const u2 = clamp01Local((tMs - 150) / 70);
            const e2 = u2 * (2 - u2);
            scale = 0.985 + 0.015 * e2;
        }
        const sw = pw * scale;
        const sh = ph * scale;
        const sx0 = mcx - sw * 0.5;
        const sx1 = mcx + sw * 0.5;
        const syBot = mcy + yLift - sh * 0.5;
        const syTop = mcy + yLift + sh * 0.5;
        const sEar = ear * scale;
        const sCEar = (sx0 - syTop) + sEar;

        const r = cfxPaperRect;
        r[0] = sx0; r[1] = syBot; r[2] = sx1; r[3] = syBot; r[4] = sx1; r[5] = syTop; r[6] = sx0; r[7] = syTop;
        const nPaper = clipXmY(r, 4, cfxRemPoly, sCEar, true);
        if (nPaper >= 3) {
            offsetPolyInto(cfxRemPoly, nPaper, cfxRemShadow, 3, -5 - yLift * 0.35);
            cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperShadow, 0.14 * paperAlpha);
            cfxPaintScratch.stroke = undefined;
            cfxPaintScratch.lineWidth = undefined;
            builder.polygon(cfxRemShadow, cfxPaintScratch, nPaper * 2);

            const bodyAlpha = tMs < 220 ? 0.42 : 0.40;
            cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperFill, bodyAlpha * paperAlpha);
            cfxPaintScratch.stroke = withAlpha(borderHex, 0.86 * paperAlpha);
            cfxPaintScratch.lineWidth = 2.4;
            builder.polygon(cfxRemPoly, cfxPaintScratch, nPaper * 2);
        }

        const inset = Math.max(5, Math.round(7 * scale));
        const ix0 = sx0 + inset;
        const ix1 = sx1 - inset;
        const iyBot = syBot + inset;
        const iyTop = syTop - inset;
        r[0] = ix0; r[1] = iyBot; r[2] = ix1; r[3] = iyBot; r[4] = ix1; r[5] = iyTop; r[6] = ix0; r[7] = iyTop;
        const nIn = clipXmY(r, 4, cfxCurlTmp, sCEar + inset * 0.4, true);
        if (nIn >= 3) {
            cfxPaintScratch.fill = undefined;
            cfxPaintScratch.stroke = withAlpha(IRON_PARCHMENT_INK.paperStitch, 0.44 * paperAlpha);
            cfxPaintScratch.lineWidth = 1.2;
            builder.polygon(cfxCurlTmp, cfxPaintScratch, nIn * 2);
        }

        if (tMs >= 160 && nPaper >= 3) {
            const uHeat = clamp01Local((tMs - 160) / 700);
            const hEnv = Math.sin(Math.PI * uHeat);
            const sUMin = sx0 - syTop;
            const sUMax = sx1 - syBot;
            drawClippedHeatBand(builder, cfxRemPoly, nPaper, sUMin, sUMax, uHeat, maxWH * 0.46, IRON_PARCHMENT_INK.heatGold, 0.24 * hEnv);
            drawClippedHeatBand(builder, cfxRemPoly, nPaper, sUMin, sUMax, uHeat, maxWH * 0.13, IRON_PARCHMENT_INK.heatCore, 0.42 * hEnv);
        }

        cfxEarPoly[0] = sx0; cfxEarPoly[1] = syTop - sEar;
        cfxEarPoly[2] = sx0 + sEar; cfxEarPoly[3] = syTop;
        cfxEarPoly[4] = sx0 + sEar * 0.88; cfxEarPoly[5] = syTop - sEar * 0.88;
        offsetPolyInto(cfxEarPoly, 3, cfxEarShadow, 3, -4);
        cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperShadow, 0.20 * paperAlpha);
        cfxPaintScratch.stroke = undefined;
        cfxPaintScratch.lineWidth = undefined;
        builder.polygon(cfxEarShadow, cfxPaintScratch, 6);

        cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperBack, 0.88 * paperAlpha);
        cfxPaintScratch.stroke = withAlpha(borderHex, 0.88 * paperAlpha);
        cfxPaintScratch.lineWidth = 1.6;
        builder.polygon(cfxEarPoly, cfxPaintScratch, 6);

        if (!gpuPowerupVfxActive && tMs >= 200) {
            const sp = clamp01Local((tMs - 200) / 600);
            const steamEnv = Math.sin(Math.PI * sp);
            const count = POWERUP_IRON_STEAM_COUNT;
            for (let i = 0; i < count; i++) {
                const gx = count > 1 ? i / (count - 1) : 0.5;
                const sx = cx0 + w * (0.14 + 0.72 * gx);
                const sy = cyTop + pad + sp * POWERUP_IRON_STEAM_RISE_PX;
                builder.circle(sx, sy, cell * 0.09, { fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.42 * steamEnv) });
            }
        }
        return;
    }

    // Beat 3a (840–1160ms): 顺角揭纸（TL 折耳 → BR）
    let peelClipC = Number.NaN;
    if (tMs < 1160) {
        const uRaw = clamp01Local((tMs - 840) / 320);
        const uPeel = uRaw < 0.5 ? 4 * uRaw * uRaw * uRaw : 1 - Math.pow(-2 * uRaw + 2, 3) / 2;
        const peelAlpha = uRaw > 0.84 ? Math.max(0, (1 - uRaw) / 0.16) : 1;
        const cPeel = cEar + uPeel * (uMax - cEar);
        peelClipC = cPeel;

        const r = cfxPaperRect;
        r[0] = px0; r[1] = pyBot; r[2] = px1; r[3] = pyBot; r[4] = px1; r[5] = pyTop; r[6] = px0; r[7] = pyTop;
        const nRem = clipXmY(r, 4, cfxRemPoly, cPeel, true);
        if (nRem >= 3) {
            offsetPolyInto(cfxRemPoly, nRem, cfxRemShadow, 2, -3);
            cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperShadow, 0.10 * peelAlpha);
            cfxPaintScratch.stroke = undefined;
            cfxPaintScratch.lineWidth = undefined;
            builder.polygon(cfxRemShadow, cfxPaintScratch, nRem * 2);

            cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperFill, 0.40 * peelAlpha);
            cfxPaintScratch.stroke = withAlpha(borderHex, 0.82 * peelAlpha);
            cfxPaintScratch.lineWidth = 2.2;
            builder.polygon(cfxRemPoly, cfxPaintScratch, nRem * 2);
        }

        const curlDepth = (pw < ph ? pw : ph) * 0.36 * (0.30 + 0.70 * Math.sin(Math.PI * Math.min(1, uRaw * 1.04)));
        const n1 = clipXmY(r, 4, cfxCurlTmp, cPeel, false);
        const nStrip = n1 >= 3 ? clipXmY(cfxCurlTmp, n1, cfxCurlSrc, cPeel - curlDepth, true) : 0;
        if (nStrip >= 3) {
            const normScale = Math.max(1, curlDepth * 0.7071);
            for (let i = 0; i < nStrip; i++) {
                const vx = cfxCurlSrc[i * 2]!;
                const vy = cfxCurlSrc[i * 2 + 1]!;
                const rx = vy + cPeel;
                const ry = vx - cPeel;
                const fx = 0.5 * (vx + rx);
                const fy = 0.5 * (vy + ry);
                const dx = rx - fx;
                const dy = ry - fy;
                const distRatio = Math.min(1, Math.hypot(dx, dy) / normScale);
                cfxCurlDst[i * 2] = fx + dx * 0.82 + 4 * distRatio;
                cfxCurlDst[i * 2 + 1] = fy + dy * 0.82 + 3 * distRatio;
            }
            offsetPolyInto(cfxCurlDst, nStrip, cfxCurlShadow, 5, -6);
            cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperShadow, 0.22 * peelAlpha);
            cfxPaintScratch.stroke = undefined;
            cfxPaintScratch.lineWidth = undefined;
            builder.polygon(cfxCurlShadow, cfxPaintScratch, nStrip * 2);

            cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.paperBack, 0.88 * peelAlpha);
            cfxPaintScratch.stroke = withAlpha(borderHex, 0.86 * peelAlpha);
            cfxPaintScratch.lineWidth = 1.8;
            builder.polygon(cfxCurlDst, cfxPaintScratch, nStrip * 2);
        }
    }

    // Beat 3b (900–1280ms): 揭后整块釉面清光
    if (tMs >= 900) {
        const uSheen = clamp01Local((tMs - 900) / 380);
        const sheenEnv = Math.sin(Math.PI * uSheen);
        const sr = cfxSheenRect;
        sr[0] = cx0; sr[1] = cyBot; sr[2] = cx1; sr[3] = cyBot; sr[4] = cx1; sr[5] = cyTop; sr[6] = cx0; sr[7] = cyTop;
        let baseN = 4;
        let basePoly = sr;
        if (Number.isFinite(peelClipC)) {
            baseN = clipXmY(sr, 4, cfxSheenA, peelClipC, false);
            basePoly = cfxSheenA;
        }
        if (baseN >= 3) {
            const bUMin = cx0 - cyTop;
            const bUMax = cx1 - cyBot;
            const bMax = w > h ? w : h;
            const haloW = bMax * 0.30;
            const hc = bUMin - haloW + uSheen * (bUMax - bUMin + haloW);
            let nh = clipXmY(basePoly, baseN, cfxWave, hc, true);
            if (nh >= 3) {
                nh = clipXmY(cfxWave, nh, cfxSheenB, hc + haloW, false);
                if (nh >= 3) {
                    cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.sheenHalo, 0.24 * sheenEnv);
                    cfxPaintScratch.stroke = undefined;
                    cfxPaintScratch.lineWidth = undefined;
                    builder.polygon(cfxSheenB, cfxPaintScratch, nh * 2);
                }
            }
            const coreW = bMax * 0.10;
            const cc = bUMin - coreW + uSheen * (bUMax - bUMin + coreW);
            let nc = clipXmY(basePoly, baseN, cfxWave, cc, true);
            if (nc >= 3) {
                nc = clipXmY(cfxWave, nc, cfxSheenB, cc + coreW, false);
                if (nc >= 3) {
                    cfxPaintScratch.fill = withAlpha(IRON_PARCHMENT_INK.sheenCore, 0.42 * sheenEnv);
                    cfxPaintScratch.stroke = undefined;
                    cfxPaintScratch.lineWidth = undefined;
                    builder.polygon(cfxSheenB, cfxPaintScratch, nc * 2);
                }
            }
        }
    }
}
