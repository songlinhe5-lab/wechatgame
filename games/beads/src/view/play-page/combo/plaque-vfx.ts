/**
 * 连击牌面与火星粒子画域切片（`[WXG-T-1434]`，仅被 `../draw-combo-vfx.ts` 导入）：
 * 四档 9-slice 牌面（位图/程序化降级腿）+ 有图态 Lv3 斜扫光 / Lv4 冲击波 + 36 槽火星粒子池。
 * 直连 `config/tuning/<subfile>.js`（⛔ barrel）、零同级 runtime 互引、热路径零分配、零裸 hex。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { DIALOG_CONTENT_TEXTURES } from '../../../config/tuning/dialog.js';
import { COMBO_SPARK_COUNTS, COMBO_SPARK_GOLDEN_ANGLE_DEG } from '../../../config/tuning/motion-feedback.js';
import { COMBO_PLAQUE_INK } from '../../../config/wood-palette.js';
import { menuBitmapReady } from '../../meta-widgets.js';
import { BEAD_HIGHLIGHT_HEX, withAlpha } from '../../palette.js';

const FLOW_TOAST_PLATE_W_LV1 = 200;
const FLOW_TOAST_PLATE_W_LV2 = 236;
const FLOW_TOAST_PLATE_W_LV3 = 272;
const FLOW_TOAST_PLATE_W_LV4 = 316;
const FLOW_TOAST_PLATE_H = 78;
// `[WXG-T-1428 T-Fix-06]` Lv4 熔金皇冠牌面原尺寸（@2x 496×168 ÷2）：位图腿按此等比整张 blit，
// ⛔ 走 9-slice 横拉（旧 316×78 会把顶缘中轴小皇冠拉扁，spec `hint-feedback-art-spec.md §7.1`）。
const FLOW_TOAST_LV4_CROWN_W = 248;
const FLOW_TOAST_LV4_CROWN_H = 84;
const FLOW_TOAST_LV3_HALO_ALPHAS = [0.16, 0.09] as const;
const FLOW_TOAST_LV4_HALO_ALPHAS = [0.18, 0.11, 0.06] as const;
const COMBO_PLAQUE_SLICES = [nineSliceFx(56, 40), nineSliceFx(64, 44), nineSliceFx(72, 48), nineSliceFx(88, 64)] as const;
const COMBO_PLAQUE_TEX = [
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv1Wood,
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv2Bronze,
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv3Gold,
    DIALOG_CONTENT_TEXTURES.comboPlaqueLv4Molten,
] as const;
const COMBO_PLAQUE_W = [FLOW_TOAST_PLATE_W_LV1, FLOW_TOAST_PLATE_W_LV2, FLOW_TOAST_PLATE_W_LV3, FLOW_TOAST_PLATE_W_LV4] as const;
/** 连击飘字弹入峰值缩放上限（与 `draw-combo-vfx.ts` 同源）。 */
export const COMBO_TOAST_MAX_SCALE = 1.22;
const COMBO_TOAST_EDGE_PAD = 12;

/** 单档连击牌面在给定缩放 `sc` 下的半宽（design px；单源派生，热路径零分配）。 */
export function comboPlaqueHalfWidth(tier: number, sc = 1): number {
    const idx = tier >= 4 ? 3 : tier === 3 ? 2 : tier === 2 ? 1 : 0;
    return COMBO_PLAQUE_W[idx]! * sc * 0.5;
}

/** `[WXG-T-1469]` 连击飘字横向安全钳制边距（design px）：按峰值缩放 `COMBO_TOAST_MAX_SCALE` 定常，
 * 避免弹入过冲期水平抖动，并保证 Lv1–Lv4 木牌与文案在左右极限列均不贴边裁切。 */
export function comboToastXMargin(tier: number): number {
    return Math.ceil(comboPlaqueHalfWidth(tier, COMBO_TOAST_MAX_SCALE) + COMBO_TOAST_EDGE_PAD);
}
const comboSparkX = new Float32Array(COMBO_SPARK_COUNTS[3]!);
const comboSparkY = new Float32Array(COMBO_SPARK_COUNTS[3]!);
const comboCrownVerts = new Float32Array(12);
const plaqueSweepVerts = new Float32Array(8);
const comboSparkStar = new Float32Array(16);
const COMBO_SPARK_GRAVITY_PX = 28;
const COMBO_SPARK_DRAG = 0.34;
const COMBO_SPARK_TRAIL_LEN_PX = 12;
const COMBO_LV3_SWEEP_START = 0.10;
const COMBO_LV3_SWEEP_END = 0.65;
const COMBO_LV4_WAVE_END = 0.55;

/** 热路径零分配钳制（`[WXG-T-1434 T-Fix-02]`）：取代逐帧局部闭包。 */
function clampRange(x: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, x));
}

/** 四档连击牌面（`[WXG-T-1428]` + `[WXG-T-1434]`）：位图 9-slice 或高保真程序化降级腿，
 * 无论有无位图均叠加 Lv3/Lv4 斜扫光（p∈(0.10,0.65)）与 Lv4 扩散冲击波环（p<0.55）。 */
export function drawComboPlaque(
    builder: RenderModelBuilder,
    tier: number,
    tx: number,
    ty: number,
    sc: number,
    a: number,
    rm: boolean,
    p: number,
    haloGlow: string,
    gpuVfxActive = false,
): void {
    const idx = tier >= 4 ? 3 : tier === 3 ? 2 : tier === 2 ? 1 : 0;
    const plateW = COMBO_PLAQUE_W[idx]! * sc;
    const plateH = FLOW_TOAST_PLATE_H * sc;
    const plateX = tx - plateW / 2;
    const plateY = ty - plateH / 2 - 6 * sc;
    if (idx === 3) {
        for (let l = FLOW_TOAST_LV4_HALO_ALPHAS.length - 1; l >= 0; l--) {
            const grow = (l + 1) * 9 * sc;
            builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                fill: withAlpha(haloGlow, FLOW_TOAST_LV4_HALO_ALPHAS[l]! * a),
                radius: 16 * sc + grow,
            });
        }
    } else if (idx === 2) {
        for (let l = FLOW_TOAST_LV3_HALO_ALPHAS.length - 1; l >= 0; l--) {
            const grow = (l + 1) * 8 * sc;
            builder.rect(plateX - grow, plateY - grow, plateW + grow * 2, plateH + grow * 2, {
                fill: withAlpha(haloGlow, FLOW_TOAST_LV3_HALO_ALPHAS[l]! * a),
                radius: 16 * sc + grow,
            });
        }
    }
    const tex = COMBO_PLAQUE_TEX[idx]!;
    if (menuBitmapReady(tex)) {
        if (idx === 3) {
            // Lv4 皇冠：按原比例 248×84 等比 sc 整张 blit（⛔ 9-slice `fx`），防中轴皇冠横拉变形（T-Fix-06）。
            const cw = FLOW_TOAST_LV4_CROWN_W * sc;
            const ch = FLOW_TOAST_LV4_CROWN_H * sc;
            builder.blit(tex, tx - cw / 2, ty - ch / 2 - 6 * sc, cw, ch, { alpha: a });
        } else {
            builder.blit(tex, plateX, plateY, plateW, plateH, { fx: COMBO_PLAQUE_SLICES[idx]!, alpha: a });
        }
    } else if (idx === 0) {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv1Fill, 0.94 * a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv1Stroke, a),
            lineWidth: 2,
            radius: 16 * sc,
        });
        builder.rect(plateX + 10 * sc, plateY + plateH - 5 * sc, plateW - 20 * sc, 2 * sc, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv1Stroke, 0.35 * a),
            radius: 1,
        });
    } else if (idx === 1) {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv2Fill, 0.95 * a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv2Stroke, a),
            lineWidth: 2.5,
            radius: 16 * sc,
        });
        const rx = 12 * sc;
        const ry = 11 * sc;
        for (let k = 0; k < 4; k++) {
            builder.circle(k % 2 === 0 ? plateX + rx : plateX + plateW - rx, k < 2 ? plateY + ry : plateY + plateH - ry, 4 * sc, {
                fill: withAlpha(COMBO_PLAQUE_INK.lv2Rivet, a),
                stroke: withAlpha(COMBO_PLAQUE_INK.lv2Stroke, a),
                lineWidth: 1.5,
            });
        }
    } else if (idx === 2) {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv3Fill, a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv3Edge, a),
            lineWidth: 2.5,
            radius: 16 * sc,
        });
        builder.rect(plateX + 4 * sc, plateY + 4 * sc, plateW - 8 * sc, plateH - 8 * sc, {
            stroke: withAlpha(COMBO_PLAQUE_INK.lv3Stroke, 0.9 * a),
            lineWidth: 1.5,
            radius: 12 * sc,
        });
    } else {
        builder.rect(plateX, plateY, plateW, plateH, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv4Fill, a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv4Stroke, a),
            lineWidth: 2.5,
            radius: 16 * sc,
        });
        builder.rect(plateX + 5 * sc, plateY + 5 * sc, plateW - 10 * sc, plateH - 10 * sc, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv4Core, 0.65 * a),
            radius: 12 * sc,
        });
        const cw = 18 * sc;
        const ch = 14 * sc;
        const top = plateY + plateH;
        comboCrownVerts[0] = tx - cw; comboCrownVerts[1] = top;
        comboCrownVerts[2] = tx - cw; comboCrownVerts[3] = top + ch;
        comboCrownVerts[4] = tx - cw * 0.45; comboCrownVerts[5] = top + ch * 0.4;
        comboCrownVerts[6] = tx; comboCrownVerts[7] = top + ch * 1.15;
        comboCrownVerts[8] = tx + cw * 0.45; comboCrownVerts[9] = top + ch * 0.4;
        comboCrownVerts[10] = tx + cw; comboCrownVerts[11] = top;
        builder.polygon(comboCrownVerts, {
            fill: withAlpha(COMBO_PLAQUE_INK.lv4Crown, a),
            stroke: withAlpha(COMBO_PLAQUE_INK.lv4Stroke, a),
            lineWidth: 1.5,
        }, 6);
    }
    if (rm) return;
    if ((idx === 2 || idx === 3) && p > COMBO_LV3_SWEEP_START && p < COMBO_LV3_SWEEP_END) {
        const sp = (p - COMBO_LV3_SWEEP_START) / (COMBO_LV3_SWEEP_END - COMBO_LV3_SWEEP_START);
        const half = 12 * sc;
        const crownBmp = idx === 3 && menuBitmapReady(tex);
        const sw = crownBmp ? FLOW_TOAST_LV4_CROWN_W * sc : plateW;
        const sh = crownBmp ? FLOW_TOAST_LV4_CROWN_H * sc : plateH;
        const sx = crownBmp ? tx - sw / 2 : plateX;
        const sy = crownBmp ? ty - sh / 2 - 6 * sc : plateY;
        const yB = sy + 2 * sc;
        const yT = sy + sh - 2 * sc;
        const slant = yT - yB;
        const cx = sx - half + sp * (sw + 2 * half);
        const x0b = clampRange(cx - half, sx, sx + sw);
        const x1b = clampRange(cx + half, sx, sx + sw);
        const x0t = clampRange(cx - half + slant, sx, sx + sw);
        const x1t = clampRange(cx + half + slant, sx, sx + sw);
        plaqueSweepVerts[0] = x0b; plaqueSweepVerts[1] = yB;
        plaqueSweepVerts[2] = x1b; plaqueSweepVerts[3] = yB;
        plaqueSweepVerts[4] = x1t; plaqueSweepVerts[5] = yT;
        plaqueSweepVerts[6] = x0t; plaqueSweepVerts[7] = yT;
        builder.polygon(plaqueSweepVerts, { fill: withAlpha(COMBO_PLAQUE_INK.lv3Stroke, (idx === 3 ? 0.45 : 0.4) * a) }, 8);
    }
    if (!gpuVfxActive && idx === 3 && p > 0 && p < COMBO_LV4_WAVE_END) {
        const sp = p / COMBO_LV4_WAVE_END;
        const fade = 1 - sp;
        builder.circle(tx, ty, (0.55 + 0.35 * sp) * plateW, {
            stroke: withAlpha(COMBO_PLAQUE_INK.lv4Core, fade * 0.7 * a),
            lineWidth: Math.max(1, 4 * fade),
        });
    }
}

/** 四档火星粒子池（`[WXG-T-1428]` + `[WXG-T-1434]`）：36 槽 Float32Array + 黄金角确定性轨迹，
 * 阻尼外扩 + 轻重力下垂；每第 3 枚旋转 4 角星芒（16-float scratch）；Lv4 叠火星发光尾迹短线。 */
export function drawComboSparks(
    builder: RenderModelBuilder,
    tx: number,
    ty: number,
    tier: number,
    p: number,
    a: number,
    sc: number,
    accent: string,
    rm: boolean,
): void {
    if (rm || p <= 0 || p >= 1) return;
    const idx = tier >= 4 ? 3 : tier === 3 ? 2 : tier === 2 ? 1 : 0;
    const count = COMBO_SPARK_COUNTS[idx]!;
    const ease = 1 - (1 - p) * (1 - p);
    const damp = 1 - COMBO_SPARK_DRAG * p;
    const golden = (COMBO_SPARK_GOLDEN_ANGLE_DEG * Math.PI) / 180;
    const sag = COMBO_SPARK_GRAVITY_PX * p * p;
    for (let i = 0; i < count; i++) {
        const ang = i * golden + idx * 0.7;
        const reach = (52 + (i % 4) * 18) * sc * ease * damp;
        const px = tx + Math.cos(ang) * reach;
        const py = ty + Math.sin(ang) * reach * 0.72 - sag * sc;
        comboSparkX[i] = px;
        comboSparkY[i] = py;
        const r = (3.4 - 1.6 * p) * (i % 2 === 0 ? 1 : 0.65) * sc;
        const ink = i % 4 === 0 ? COMBO_PLAQUE_INK.lv4Crown : accent;
        const alpha = a * (1 - p) * (i % 3 === 0 ? 1 : 0.78);
        if (idx === 3) {
            const trailLen = COMBO_SPARK_TRAIL_LEN_PX * sc * (1 - 0.5 * p);
            const tx0 = px - Math.cos(ang) * trailLen;
            const ty0 = py - Math.sin(ang) * trailLen * 0.72 + sag * sc * 0.4;
            builder.line(tx0, ty0, px, py, withAlpha(COMBO_PLAQUE_INK.lv4Core, alpha * 0.7), 1.8);
        }
        if (i % 3 === 0) {
            const sr = Math.max(0, r * 1.7);
            if (sr > 0.4) {
                const inner = sr * 0.38;
                const rot = ang + p * 2.4 + i;
                const cs = Math.cos(rot);
                const sn = Math.sin(rot);
                for (let k = 0; k < 8; k++) {
                    const rr = (k & 1) === 0 ? sr : inner;
                    const aa = k * (Math.PI / 4);
                    const ca = Math.cos(aa);
                    const sa = Math.sin(aa);
                    comboSparkStar[k * 2] = px + rr * (ca * cs - sa * sn);
                    comboSparkStar[k * 2 + 1] = py + rr * (sa * cs + ca * sn);
                }
                builder.polygon(comboSparkStar, { fill: withAlpha(i % 4 === 0 ? COMBO_PLAQUE_INK.lv4Crown : accent, alpha) }, 16);
                if (i % 2 === 0) {
                    builder.circle(px, py, Math.max(r * 0.6, 0.4), {
                        fill: withAlpha(BEAD_HIGHLIGHT_HEX, alpha * 0.85),
                    });
                }
            }
        } else if (r > 0.4) {
            builder.circle(px, py, r, { fill: withAlpha(ink, alpha) });
        }
    }
}
