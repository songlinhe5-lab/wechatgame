/**
 * aim-sieve-overlay.ts — 挑色盘（`randomRestore`）A+C 瞄准预览与独立色控停靠条。
 *
 * 视觉层级：
 *  - 非目标色格轻压暗（Focus Dim ~30%），让当前选中色的全盘分布瞬间跳出来；
 *  - 目标正位置（`cell.colorIdx === targetColor` 且未就位）：暖金/目标色呼吸亮框 + 轻斜向光栅预览扫带；
 *  - 散落珠源（`cell.beadColorIdx === targetColor` 且错位）：轻脉冲暖白小圆点，层级弱于正位框；
 *  - 底部独立停靠条：左侧未完成色珠圆钮（推荐第 0 项顶标、可整色齐整者右上金星），右侧独立确认胶囊（零误触）。
 *
 * 零裸 hex（全走 `palette.ts` / `wood-palette.ts`）；热路径使用模块级 scratch 多边形零分配。
 */
import { nineSliceFx, type RenderModelBuilder } from '@wxgame/framework';
import { beadStyleHoleGauge, isHolelessBeadStyle } from '../../../config/tuning/bead-style.js';
import { DIALOG_CONTENT_TEXTURES } from '../../../config/tuning/dialog.js';
import { sieveDockLayout } from '../../../config/tuning/powerup-layout.js';
import { BEAD_DRAW_INSET } from '../../../config/tuning/visual.js';
import { PLAY_PLAN_D_TOKENS, WOOD_CONTROL_INK } from '../../../config/wood-palette.js';
import type { BeadsSnapshot } from '../../../game/state.js';
import { drawFilledBead, type FilledBeadOptions } from '../../bead-render.js';
import { menuBitmapReady } from '../../bitmap-ready.js';
import { BEAD_HIGHLIGHT_HEX, VFX_WARM_WHITE, beadColorOf, withAlpha, type BeadInks, type BeadsPalette } from '../../palette.js';
import { starPointsInto } from '../../shape-utils.js';
import { UI_FONT } from '../../ui-theme.js';
import { boardCenterX, boardCenterY } from '../shared.js';

/** 瞄准期目标格轻斜向预览光带 & 齐整金星 scratch（热路径零分配）。 */
const previewRasterPts: number[] = new Array(8).fill(0);
const finishStarPts: number[] = new Array(16).fill(0);
const SIEVE_DOCK_BG_SLICE = nineSliceFx(82, 30);
const SIEVE_DOCK_CONFIRM_SLICE = nineSliceFx(62, 24);
const swatchBeadDraft: {
  size: number;
  targetColorIdx: number;
  inks: BeadInks | undefined;
  styleId: string;
  drawInset: number;
  hideHole: boolean;
  maskGauge: ReturnType<typeof beadStyleHoleGauge> | undefined;
  dimMix: number;
  lift: number;
  liftX: number;
  scale: number;
  flight: boolean;
} = {
  size: 40,
  targetColorIdx: 1,
  inks: undefined,
  styleId: '',
  drawInset: BEAD_DRAW_INSET,
  hideHole: false,
  maskGauge: undefined,
  dimMix: 0,
  lift: 0,
  liftX: 0,
  scale: 1,
  flight: false,
};

/** 在 `[cx-h, cx+h]×[cy-h, cy+h]` 内绘制 45° 斜向光栅条（严格夹在格边界内）。 */
function emitDiagonalBand(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  half: number,
  offset: number,
  width: number,
  fill: string,
): void {
  const s = Math.max(-half, offset - width);
  const e = Math.min(half, offset + width);
  if (e <= s) return;
  previewRasterPts[0] = cx + s;
  previewRasterPts[1] = cy - half;
  previewRasterPts[2] = cx + e;
  previewRasterPts[3] = cy - half;
  previewRasterPts[4] = cx + Math.min(half, e + half * 0.65);
  previewRasterPts[5] = cy + half;
  previewRasterPts[6] = cx + Math.max(-half, s + half * 0.65);
  previewRasterPts[7] = cy + half;
  builder.polygon(previewRasterPts, { fill }, 8);
}

/** 挑色盘瞄准预览主入口：单色透视 + 正位光栅预览 + 珠源轻点 + 底部色控与确认胶囊。 */
export function drawAimSieveOverlay(
  builder: RenderModelBuilder,
  snap: BeadsSnapshot,
  palette: BeadsPalette,
  inks: BeadInks,
  trayRows: number,
): void {
  const targetColor = snap.aimingColorIdx;
  if (targetColor <= 0) return;

  const pulse = snap.reduceMotion ? 1 : 0.72 + 0.28 * Math.sin(snap.pulseClock * 0.008);
  const scanPhase = snap.reduceMotion ? 0.5 : ((snap.pulseClock % 1600) / 1600);
  const cell = snap.gridCell;
  const half = cell * 0.5;
  const rad = Math.max(3, Math.round(cell * 0.22));
  const dimFill = withAlpha(WOOD_CONTROL_INK.walnutInset, 0.30);
  const targetHex = beadColorOf(inks, targetColor);
  const targetStroke = withAlpha(WOOD_CONTROL_INK.goldAccent, 0.92 * pulse);
  const targetInner = withAlpha(targetHex, 0.24 * pulse);
  const previewBandFill = withAlpha(BEAD_HIGHLIGHT_HEX, 0.32 * pulse);
  const sourceDotFill = withAlpha(VFX_WARM_WHITE, 0.88 * pulse);
  const sourceRingStroke = withAlpha(PLAY_PLAN_D_TOKENS.celadonRim, 0.82 * pulse);

  const rows = snap.gridRows;
  const cols = snap.gridCols;
  const cells = snap.cells;

  for (let r = 0; r < rows; r++) {
    const cy = boardCenterY(snap, r);
    for (let c = 0; c < cols; c++) {
      const item = cells[r * cols + c];
      if (!item || item.void) continue;
      const cx = boardCenterX(snap, c);
      const isTargetSlot = item.colorIdx === targetColor;
      const isMisplacedOrEmpty = item.state === 'empty' || (item.state === 'filled' && item.beadColorIdx !== item.colorIdx);
      const isTargetNeedFill = isTargetSlot && item.state !== 'locked' && isMisplacedOrEmpty;
      const isSourceBead = item.state === 'filled' && item.beadColorIdx === targetColor && item.beadColorIdx !== item.colorIdx;

      if (!isTargetNeedFill && !isSourceBead) {
        if (!isTargetSlot) {
          builder.rect(cx - half, cy - half, cell, cell, { fill: dimFill, radius: 0 });
        }
        continue;
      }

      if (isTargetNeedFill) {
        builder.rect(cx - half + 1, cy - half + 1, cell - 2, cell - 2, {
          fill: targetInner,
          stroke: targetStroke,
          lineWidth: 2.6,
          radius: rad,
        });
        if (!snap.reduceMotion) {
          const offset = (scanPhase * 2.4 - 1.2) * half;
          emitDiagonalBand(builder, cx, cy, half * 0.78, offset, cell * 0.14, previewBandFill);
        }
      }

      if (isSourceBead) {
        const dotR = Math.max(3, cell * 0.16);
        const ringR = Math.max(5.5, cell * 0.30);
        builder.circle(cx, cy, ringR, { stroke: sourceRingStroke, lineWidth: 1.8 });
        builder.circle(cx, cy, dotR, { fill: sourceDotFill });
      }
    }
  }

  // 底部一体式工坊工具条（Dock C）：胡桃木镶金 _9s 底板 + 细黄铜竖分隔条 + 动态拼豆色块 + 内嵌鎏金确认钮。
  // 严格遵守 Cocos 层序 `BlitLayerUI < Graphics < Labels`（选中光环/金星/分隔线只描边或落 Graphics 层，绝不遮死底图）。
  const dock = sieveDockLayout(snap.aimingColorCount, trayRows, snap.hudDy);
  const fullBox = dock.dockRect;
  const swBox = dock.swatchDockRect;
  const cf = dock.confirmRect;
  const finish = snap.aimingCanFinishColor;
  const label = finish
    ? `✓ 齐整 ${snap.aimingCount} 颗`
    : `✓ 归位 ${snap.aimingCount}/${snap.aimingTotalForColor}`;
  const hasBgBitmap = menuBitmapReady(DIALOG_CONTENT_TEXTURES.sieveDockBg9s);
  const hasConfirmBitmap = menuBitmapReady(DIALOG_CONTENT_TEXTURES.sieveDockConfirm9s);

  builder.beginContainer('sieveDock');

  // 1) BlitLayerUI: 底板 / 内嵌确认钮 / 真实珠面拼豆色块 + 按钮左侧小色珠
  if (hasBgBitmap) {
    builder.blit(DIALOG_CONTENT_TEXTURES.sieveDockBg9s, fullBox.x, fullBox.bottom, fullBox.w, fullBox.h, {
      fx: SIEVE_DOCK_BG_SLICE,
    });
  } else {
    builder.rect(fullBox.x, fullBox.bottom - 3, fullBox.w, fullBox.h, {
      fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.36),
      radius: fullBox.h * 0.5,
    });
    builder.rect(fullBox.x, fullBox.bottom, fullBox.w, fullBox.h, {
      fill: withAlpha(WOOD_CONTROL_INK.walnutInset, 0.94),
      stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.85),
      lineWidth: 2.5,
      radius: fullBox.h * 0.5,
    });
  }

  if (hasConfirmBitmap) {
    builder.blit(DIALOG_CONTENT_TEXTURES.sieveDockConfirm9s, cf.x, cf.bottom, cf.w, cf.h, {
      fx: SIEVE_DOCK_CONFIRM_SLICE,
    });
  } else {
    builder.rect(cf.x, cf.bottom - 2, cf.w, cf.h, {
      fill: withAlpha(WOOD_CONTROL_INK.btnDropShadow, 0.38),
      radius: cf.h * 0.5,
    });
    builder.rect(cf.x, cf.bottom, cf.w, cf.h, {
      fill: withAlpha(finish ? WOOD_CONTROL_INK.goldAccent : WOOD_CONTROL_INK.amberTabBorder, 0.97),
      stroke: withAlpha(BEAD_HIGHLIGHT_HEX, 0.95),
      lineWidth: 2.2,
      radius: cf.h * 0.5,
    });
  }

  const useRealBeads = hasBgBitmap && hasConfirmBitmap;
  if (useRealBeads) {
    swatchBeadDraft.inks = inks;
    swatchBeadDraft.styleId = snap.beadStyle;
    swatchBeadDraft.hideHole = isHolelessBeadStyle(snap.beadStyle);
    swatchBeadDraft.maskGauge = beadStyleHoleGauge(snap.beadStyle);
    for (let i = 0; i < dock.swatches.length; i++) {
      const sw = dock.swatches[i]!;
      const cIdx = snap.aimingColors[sw.idx] ?? -1;
      if (cIdx <= 0) continue;
      const isSelected = cIdx === targetColor;
      swatchBeadDraft.targetColorIdx = cIdx;
      swatchBeadDraft.size = Math.round(sw.r * (isSelected ? 1.88 : 1.56));
      swatchBeadDraft.scale = 1;
      drawFilledBead(builder, sw.cx, sw.cy, cIdx, swatchBeadDraft as FilledBeadOptions);
    }
    // 确认钮左侧小色珠指示（真实珠面纹理）
    swatchBeadDraft.targetColorIdx = targetColor;
    swatchBeadDraft.size = 24;
    drawFilledBead(builder, cf.x + 28, cf.bottom + cf.h * 0.5, targetColor, swatchBeadDraft as FilledBeadOptions);
  }

  // 2) Graphics: 细黄铜竖分隔条 + 选中双金环 + 四角齐整金星 + 推荐青瓷微点
  const dividerX = Math.round((swBox.x + swBox.w + cf.x) * 0.5);
  builder.line(
    dividerX,
    fullBox.bottom + 14,
    dividerX,
    fullBox.bottom + fullBox.h - 14,
    withAlpha(WOOD_CONTROL_INK.goldAccent, 0.72),
    2,
    1,
  );

  for (let i = 0; i < dock.swatches.length; i++) {
    const sw = dock.swatches[i]!;
    const cIdx = snap.aimingColors[sw.idx] ?? -1;
    if (cIdx <= 0) continue;
    const isSelected = cIdx === targetColor;
    const canFinish = cIdx < 31 && ((snap.aimingColorFinishMask >> cIdx) & 1) !== 0;
    const drawR = isSelected ? sw.r + 1 : sw.r - 2;
    if (!useRealBeads) {
      builder.circle(sw.cx, sw.cy - 2, drawR, {
        fill: withAlpha(palette.shadowInk, 0.34),
      });
      builder.circle(sw.cx, sw.cy, drawR, {
        fill: beadColorOf(inks, cIdx),
        stroke: withAlpha(BEAD_HIGHLIGHT_HEX, isSelected ? 0.95 : 0.45),
        lineWidth: isSelected ? 2 : 1,
      });
    }
    if (isSelected) {
      const ringR = useRealBeads ? sw.r + 2 : drawR + 5;
      builder.circle(sw.cx, sw.cy, ringR + 2.5, {
        stroke: withAlpha(WOOD_CONTROL_INK.goldAccent, 0.96 * pulse),
        lineWidth: 2.6,
      });
      builder.circle(sw.cx, sw.cy, ringR, {
        stroke: withAlpha(BEAD_HIGHLIGHT_HEX, 0.92),
        lineWidth: 1.4,
      });
    }
    // 第 0 项为默认推荐「孤豆最多色」：底部极简青瓷微点标示。
    if (sw.idx === 0) {
      builder.circle(sw.cx, sw.cy - (isSelected ? sw.r + 7 : sw.r + 2), 3, {
        fill: PLAY_PLAN_D_TOKENS.celadonRim,
      });
    }
    // 可一次 100% 齐整该色：右上角精致四角金星。
    if (canFinish) {
      const sx = sw.cx + (isSelected ? sw.r * 0.85 : sw.r * 0.72);
      const sy = sw.cy + (isSelected ? sw.r * 0.82 : sw.r * 0.72);
      starPointsInto(finishStarPts, sx, sy, 6.8, 4, 0);
      builder.polygon(finishStarPts, {
        fill: WOOD_CONTROL_INK.goldAccent,
        stroke: WOOD_CONTROL_INK.walnutInset,
        lineWidth: 1,
      }, 16);
    }
  }

  if (!useRealBeads) {
    builder.circle(cf.x + 28, cf.bottom + cf.h * 0.5, 11, {
      fill: targetHex,
      stroke: WOOD_CONTROL_INK.walnutInset,
      lineWidth: 1.8,
    });
  }

  // 3) Labels: 确认胶囊高对比深胡桃木文案（最上层）
  builder.text(cf.x + cf.w * 0.5 + 12, cf.bottom + cf.h * 0.5, label, {
    fill: WOOD_CONTROL_INK.walnutInset,
    font: UI_FONT.cell,
    align: 'center',
    baseline: 'middle',
  });

  builder.endContainer();
}
