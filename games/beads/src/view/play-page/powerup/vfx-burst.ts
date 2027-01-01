/**
 * vfx-burst.ts — 道具爆发态增强特效与奖励浮牌（≤1.05s 硬上限，零热路径分配，零 Math.random）。
 *
 * 承载：
 *  - `drawSwapArcs`：智能 Pull-In / 换出珠抛物弧线
 *  - `drawHourglassBurstFx`：定格沙漏跨屏彗星 + 全屏青瓷径向冰霜波
 *  - `drawPowerupPlaque`：爆发收束结算浮牌（`归位 N 颗` / `筛出 N 颗` / `扫回 N 颗` / `冻结 +Xs`）
 *  - `drawIronBurstAccent`：熨贴片白热冲压闪光 + 冲击扩框（叠加在既有 `drawIronPowerupFx` 之上）
 *  - `drawSieveBurstAccent`：抖豆筛 A2 ① 局部筛圈脉冲 + 靶点星屑 + Pull-In 飞弧
 *  - `drawBrushBurstAccent`：扫豆刷换出飞弧增强
 */
import type { RenderModelBuilder } from '@wxgame/framework';
import { DESIGN_W, HUD_BAND, PUZZLE_BAND, TRAY_BAND } from '../../../config/tuning/layout.js';
import { CONFETTI_GOLDEN_ANGLE } from '../../../config/tuning/motion-hint.js';
import { POWERUP_SWAP_ARC_MAX } from '../../../config/tuning/motion-solver.js';
import { POWERUP_4_CARD_W, powerupCardRects } from '../../../config/tuning/powerup-layout.js';
import { POWERUP_CARD_H } from '../../../config/tuning/visual.js';
import { DEFAULT_VFX_THEME, type VfxTheme } from '../../../config/vfx-themes.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { withAlpha } from '../../palette.js';
import { starPointsInto } from '../../shape-utils.js';
import { UI_FONT } from '../../ui-theme.js';
import { boardCenterX, boardCenterY, hudTimerCy } from '../shared.js';

const starScratch: number[] = new Array(16).fill(0);
const plaqueYBase = PUZZLE_BAND.yMax - 116;
let cachedIronX0 = 0;
let cachedIronX1 = 0;
let cachedIronYBot = 0;
let cachedIronYTop = 0;
let cachedIronValid = false;

/** 绘制定长池中的换珠抛物弧线（WXG-T-1458 裁定：GPU 退让门下保留因果弧线；WXG-T-1500 升级为 8 段彗尾渐细 + 旋转四角星芒）。 */
export function drawSwapArcs(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  p: number,
  accentHex: string,
): void {
  const maxByData = Math.floor(snap.swapArcData.length / 5);
  const count = Math.min(snap.swapArcCount, POWERUP_SWAP_ARC_MAX, maxByData);
  if (count <= 0 || snap.reduceMotion || snap.flightCount > 0 || p <= 0 || p >= 1) return;
  const fade = Math.sin(Math.PI * p);
  if (fade <= 0.01) return;
  const segs = 8;
  const tailLen = 0.52;
  const span = count <= 1 ? 1 : count <= 6 ? 0.58 : count <= 16 ? 0.42 : 0.30;
  for (let i = 0; i < count; i++) {
    const start = count <= 1 ? 0 : (i / (count - 1)) * (1 - span);
    const lp = count <= 1 ? p : (p - start) / span;
    if (lp <= 0 || lp >= 1) continue;
    const lFade = Math.sin(Math.PI * lp);
    if (lFade <= 0.01) continue;
    const base = i * 5;
    const fr = snap.swapArcData[base]!;
    const fc = snap.swapArcData[base + 1]!;
    const tr = snap.swapArcData[base + 2]!;
    const tc = snap.swapArcData[base + 3]!;
    if (
      fr < 0 || fc < 0 || tr < 0 || tc < 0
      || fr >= snap.gridRows || fc >= snap.gridCols
      || tr >= snap.gridRows || tc >= snap.gridCols
    ) continue;
    const x0 = boardCenterX(snap, fc);
    const y0 = boardCenterY(snap, fr);
    const x1 = boardCenterX(snap, tc);
    const y1 = boardCenterY(snap, tr);
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 2) continue;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const lift = Math.min(84, Math.max(22, dist * 0.28));
    const cx = mx;
    const cy = my + lift;
    let px = x0;
    let py = y0;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const u = 1 - t;
      const nx = u * u * x0 + 2 * u * t * cx + t * t * x1;
      const ny = u * u * y0 + 2 * u * t * cy + t * t * y1;
      const tm = (s - 0.5) / segs;
      const inTail = tm <= lp && (lp - tm) <= tailLen;
      if (inTail) {
        const tailW = 1 - (lp - tm) / tailLen;
        builder.line(px, py, nx, ny, accentHex, 1.0 + 2.4 * tailW, 0.56 * lFade * (0.25 + 0.75 * tailW));
      } else {
        builder.line(px, py, nx, ny, accentHex, 1.2, 0.13 * lFade);
      }
      px = nx;
      py = ny;
    }
    // 弧头暖金柔光点（严格 1 个 circle）+ 缓慢自转四角星芒
    const bt = lp;
    const bu = 1 - bt;
    const bx = bu * bu * x0 + 2 * bu * bt * cx + bt * bt * x1;
    const by = bu * bu * y0 + 2 * bu * bt * cy + bt * bt * y1;
    builder.circle(bx, by, Math.max(3.2, snap.gridCell * 0.11), {
      fill: withAlpha(accentHex, 0.42 * lFade),
    });
    starPointsInto(starScratch, bx, by, Math.max(4.5, snap.gridCell * 0.17), 4, lp * 120);
    builder.polygon(starScratch, {
      fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.92 * lFade),
    }, 16);
  }
}

/** 熨贴片爆发叠加：白热压合闪光 + 扩框冲击波 + Pull-In 飞弧。 */
export function drawIronBurstAccent(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  p: number,
  accentHex: string,
  theme: VfxTheme = DEFAULT_VFX_THEME,
  gpuPowerupVfxActive = false,
): void {
  if (snap.powerupIronRows <= 0 || snap.powerupIronCols <= 0 || snap.powerupIronRow < 0) return;
  const useTheme = !theme.isClassic;
  const resolvedAccent = useTheme ? theme.vfxAccent : accentHex;
  if (!gpuPowerupVfxActive) {
    const flashHex = useTheme ? theme.vfxGlow : WOOD_CONTROL_INK.warmCreamSub;
    const cell = snap.gridCell;
    const x0 = boardCenterX(snap, snap.powerupIronCol) - cell * 0.5;
    const x1 = boardCenterX(snap, snap.powerupIronCol + snap.powerupIronCols - 1) + cell * 0.5;
    const yTop = boardCenterY(snap, snap.powerupIronRow) + cell * 0.5;
    const yBot = boardCenterY(snap, snap.powerupIronRow + snap.powerupIronRows - 1) - cell * 0.5;
    const w = x1 - x0;
    const h = yTop - yBot;
    const cx = (x0 + x1) * 0.5;
    const cy = (yBot + yTop) * 0.5;

    if (!snap.reduceMotion && p < 0.28) {
      const flash = Math.sin((p / 0.28) * Math.PI);
      builder.rect(x0, yBot, w, h, {
        fill: withAlpha(flashHex, 0.36 * flash),
        radius: Math.round(cell * 0.28),
      });
    }
    if (!snap.reduceMotion && p >= 0.12 && p <= 0.88) {
      const wt = (p - 0.12) / 0.76;
      const expand = 1 + wt * 0.22;
      const ew = w * expand;
      const eh = h * expand;
      builder.rect(cx - ew * 0.5, cy - eh * 0.5, ew, eh, {
        stroke: withAlpha(resolvedAccent, 0.65 * (1 - wt)),
        lineWidth: Math.max(1.5, 4 * (1 - wt)),
        radius: Math.round(cell * 0.34),
      });
    }
  }
  drawSwapArcs(builder, snap, p, resolvedAccent);
}

/** 抖豆筛 A2 ① 爆发叠加：局部筛圈扩散波 + 靶点星屑 + Pull-In 飞弧。 */
export function drawSieveBurstAccent(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  p: number,
  accentHex: string,
  theme: VfxTheme = DEFAULT_VFX_THEME,
  gpuPowerupVfxActive = false,
): void {
  const useTheme = !theme.isClassic;
  const ringHex = useTheme ? theme.vfxSecondary : PLAY_PLAN_D_TOKENS.celadonRim;
  const starHex = useTheme ? theme.vfxAccent : accentHex;
  const arcHex = useTheme ? theme.vfxGlow : accentHex;
  if (!gpuPowerupVfxActive && snap.powerupSieveRow >= 0 && snap.powerupSieveCol >= 0 && snap.powerupSieveRadius > 0) {
    const cx = boardCenterX(snap, snap.powerupSieveCol);
    const cy = boardCenterY(snap, snap.powerupSieveRow);
    const baseR = snap.powerupSieveRadius * snap.gridCell;
    const waveR = snap.reduceMotion ? baseR : baseR * (0.45 + 0.65 * Math.min(1, p * 1.25));
    const a = snap.reduceMotion ? 0.45 : (1 - p) * 0.72;
    if (a > 0.01) {
      builder.circle(cx, cy, waveR, {
        stroke: withAlpha(ringHex, a),
        lineWidth: snap.reduceMotion ? 2.5 : Math.max(1.5, 5 * (1 - p)),
      });
    }
    if (!snap.reduceMotion) {
      const spEnv = Math.sin(Math.PI * p);
      for (let i = 0; i < 6; i++) {
        const ang = (i * CONFETTI_GOLDEN_ANGLE * Math.PI) / 180 + p * 0.8;
        const rr = baseR * (0.35 + 0.55 * p);
        starPointsInto(
          starScratch,
          cx + Math.cos(ang) * rr,
          cy + Math.sin(ang) * rr,
          Math.max(5, snap.gridCell * 0.2),
          4,
          i * 45,
        );
        builder.polygon(starScratch, { fill: withAlpha(starHex, 0.75 * spEnv) }, 16);
      }
    }
  }
  drawSwapArcs(builder, snap, p, arcHex);
}

/** 定格沙漏跨屏彗星 + 径向青瓷冰霜波（`hourglassFxProgress === 0` 早退，零图元）。 */
export function drawHourglassBurstFx(builder: RenderModelBuilder, snap: BeadsSnapshot): void {
  const p = snap.hourglassFxProgress;
  if (p <= 0 || p >= 1) return;
  const color = PLAY_PLAN_D_TOKENS.celadonRim;
  const rects = powerupCardRects(snap.hourglassSlotEnabled);
  const hgIdx = snap.hourglassSlotEnabled ? snap.activePowerupSlots.indexOf('hourglass') : -1;
  const hgCard = (hgIdx >= 0 ? rects[hgIdx] : undefined) ?? rects[rects.length - 1]!;
  const sx = hgCard.x + (hgCard.w || POWERUP_4_CARD_W) * 0.5;
  const sy = hgCard.bottom + (hgCard.h || POWERUP_CARD_H) * 0.5;
  const tx = DESIGN_W * 0.5;
  const ty = hudTimerCy(snap);

  if (snap.reduceMotion) {
    builder.rect(0, 0, DESIGN_W, builder.height, { fill: withAlpha(color, 0.08 * Math.sin(Math.PI * p)) });
    return;
  }

  // Phase 1：跨屏彗星（道具槽 → 顶部时钟）
  if (p < 0.52) {
    const ct = Math.min(1, p / 0.44);
    const ease = 1 - (1 - ct) * (1 - ct);
    const mx = (sx + tx) * 0.5 + 88;
    const my = (sy + ty) * 0.5;
    const u = 1 - ease;
    const cx = u * u * sx + 2 * u * ease * mx + ease * ease * tx;
    const cy = u * u * sy + 2 * u * ease * my + ease * ease * ty;
    for (let i = 0; i < 6; i++) {
      const tt = Math.max(0, ease - i * 0.07);
      const uu = 1 - tt;
      const px = uu * uu * sx + 2 * uu * tt * mx + tt * tt * tx;
      const py = uu * uu * sy + 2 * uu * tt * my + tt * tt * ty;
      const sz = (1 - i * 0.13) * 14;
      builder.circle(px, py, sz, {
        fill: withAlpha(i === 0 ? WOOD_CONTROL_INK.warmCreamSub : color, (1 - i * 0.15) * 0.85 * (1 - Math.max(0, (p - 0.36) / 0.16))),
      });
    }
    starPointsInto(starScratch, cx, cy, 18, 4, p * 360);
    builder.polygon(starScratch, { fill: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.92) }, 16);
  }

  // Phase 2：自时钟爆开的全屏青瓷径向冰霜波
  if (p >= 0.24) {
    const wt = Math.min(1, (p - 0.24) / 0.76);
    const maxR = Math.hypot(DESIGN_W * 0.65, builder.height);
    const ringR = wt * maxR;
    const fade = 1 - wt;
    builder.rect(0, 0, DESIGN_W, builder.height, {
      fill: withAlpha(color, 0.12 * Math.sin(Math.PI * wt)),
    });
    builder.circle(tx, ty, Math.max(20, ringR), {
      stroke: withAlpha(color, 0.72 * fade),
      lineWidth: Math.max(2, 16 * fade),
    });
    builder.circle(tx, ty, Math.max(12, ringR * 0.88), {
      stroke: withAlpha(WOOD_CONTROL_INK.warmCreamSub, 0.45 * fade),
      lineWidth: Math.max(1, 6 * fade),
    });
  }
}

/** 道具结算奖励浮牌（`powerupPlaqueProgress === 0` 或空串/未知种早退，零图元）。 */
export function drawPowerupPlaque(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  theme: VfxTheme = DEFAULT_VFX_THEME,
): void {
  const p = snap.powerupPlaqueProgress;
  const text = snap.powerupPlaqueText;
  const kind = snap.powerupPlaqueKind;
  if (!text || p <= 0 || p >= 1) {
    cachedIronValid = false;
    return;
  }
  if (kind !== 'windowRestore' && kind !== 'randomRestore' && kind !== 'trayRestore' && kind !== 'hourglass') {
    cachedIronValid = false;
    return;
  }
  if (kind === 'windowRestore' && snap.powerupIronRows > 0 && snap.powerupIronCols > 0 && snap.powerupIronRow >= 0) {
    const cell = snap.gridCell;
    cachedIronX0 = boardCenterX(snap, snap.powerupIronCol) - cell * 0.5;
    cachedIronX1 = boardCenterX(snap, snap.powerupIronCol + snap.powerupIronCols - 1) + cell * 0.5;
    cachedIronYTop = boardCenterY(snap, snap.powerupIronRow) + cell * 0.5;
    cachedIronYBot = boardCenterY(snap, snap.powerupIronRow + snap.powerupIronRows - 1) - cell * 0.5;
    cachedIronValid = true;
  } else if (kind !== 'windowRestore') {
    cachedIronValid = false;
  }
  if (kind === 'windowRestore' && p <= 0.34) return;
  if (kind === 'randomRestore' && p <= 0.35) return;
  const ep = kind === 'windowRestore'
    ? (p - 0.34) / 0.66
    : kind === 'randomRestore'
      ? (p - 0.35) / 0.65
      : p;
  const alpha = ep < 0.16 ? ep / 0.16 : ep > 0.72 ? Math.max(0, (1 - ep) / 0.28) : 1;
  if (alpha <= 0.01) return;
  const scale = snap.reduceMotion
    ? 1
    : ep < 0.18
      ? 0.72 + Math.sin((ep / 0.18) * Math.PI * 0.65) * 0.36
      : 1;
  const rise = snap.reduceMotion ? 0 : ep * 34;
  let safeTop = HUD_BAND.yMin + snap.hudDy - 42;
  if (snap.hourglassFreezeRemainingSec > 0) safeTop -= 26;
  let baseY = snap.gridTop > 0 && snap.gridTop + 44 <= safeTop
    ? Math.min(safeTop, Math.max(plaqueYBase, snap.gridTop + 44))
    : Math.min(safeTop, plaqueYBase);
  if (snap.comboToastCount > 0) {
    const upperRowLimit = Math.floor(snap.gridRows * 0.35);
    for (let i = 0; i < snap.comboToastCount; i++) {
      if ((snap.comboToastProgress[i] ?? 0) > 0 && (snap.comboToastRows[i] ?? 99) <= upperRowLimit) {
        baseY -= 68;
        break;
      }
    }
  }
  const minY = TRAY_BAND.yMax + 72;
  if (baseY < minY) baseY = minY;
  const w = Math.max(180, text.length * 24 + 54) * scale;
  const h = 52 * scale;
  const x = (DESIGN_W - w) * 0.5;
  let cy = Math.min(safeTop, baseY + rise);
  if (kind === 'windowRestore' && cachedIronValid) {
    const xOverlap = cachedIronX1 >= x && cachedIronX0 <= x + w;
    if (xOverlap && cy >= cachedIronYBot - 40 && cy <= cachedIronYTop + 40) {
      const belowY = cachedIronYBot - 46;
      const aboveY = cachedIronYTop + 46;
      cy = belowY >= minY ? belowY : Math.min(safeTop, aboveY);
    }
  }
  if (
    kind === 'randomRestore'
    && snap.powerupSieveRow >= 0
    && snap.powerupSieveCol >= 0
    && snap.powerupSieveRadius > 0
  ) {
    const sieveX = boardCenterX(snap, snap.powerupSieveCol);
    const sieveY = boardCenterY(snap, snap.powerupSieveRow);
    const sieveR = snap.powerupSieveRadius * snap.gridCell * 1.08;
    const xOverlap = sieveX + sieveR >= x && sieveX - sieveR <= x + w;
    if (xOverlap && cy >= sieveY - sieveR - 36 && cy <= sieveY + sieveR + 36) {
      const aboveY = sieveY + sieveR + 36;
      cy = aboveY <= safeTop ? aboveY : Math.max(minY, sieveY - sieveR - 36);
    }
  }
  const y = cy - h * 0.5;
  const borderHex = kind === 'hourglass'
    ? PLAY_PLAN_D_TOKENS.celadonRim
    : !theme.isClassic
      ? (kind === 'randomRestore' ? theme.vfxSecondary : kind === 'trayRestore' ? theme.vfxGlow : theme.vfxAccent)
      : (kind === 'randomRestore'
          ? PLAY_PLAN_D_TOKENS.celadonRim
          : kind === 'trayRestore'
            ? WOOD_CONTROL_INK.amberTabBorder
            : WOOD_CONTROL_INK.goldAccent);

  builder.rect(x, y - 3, w, h, {
    fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.28 * alpha),
    radius: h * 0.5,
  });
  builder.rect(x, y, w, h, {
    fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.94 * alpha),
    stroke: withAlpha(borderHex, 0.95 * alpha),
    lineWidth: 2.5,
    radius: h * 0.5,
  });
  builder.text(DESIGN_W * 0.5, y + h * 0.5, text, {
    fill: withAlpha(WOOD_CONTROL_INK.confirmText, alpha),
    font: UI_FONT.hud,
    align: 'center',
    baseline: 'middle',
  });
}
