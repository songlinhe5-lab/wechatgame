/**
 * 纯程序化高定绘制器（零外部贴图、零硬编码 HEX、零状态修改）。
 *
 * 负责绘制：
 * - 桌垫 Layer 2 四角高定轻装饰（安全区外围，不干扰 8×8 棋盘视线）
 * - 方块 4 层高定质感（底色与浅底深框补偿 → 底部厚实阴影带 → 顶部反光弧 → 色盲友好 7 色居中微几何）
 */

import type { RenderModelBuilder } from '../../framework/index';
import type { BoardMatSpec, ResolvedSkinTheme } from '../config/skins/registry';

/**
 * 绘制桌垫 Layer 2 四角高定轻装饰（Y-up 设计坐标系）。
 */
export function drawMatCorners(
  builder: RenderModelBuilder,
  mat: BoardMatSpec,
  designW: number,
  designH: number,
): void {
  const glowR = 110;
  const glowAlpha = mat.isLightSurface ? 0.16 : 0.14;
  builder.circle(24, designH - 24, glowR, { fill: mat.cornerGlow, alpha: glowAlpha });
  builder.circle(designW - 24, designH - 24, glowR, { fill: mat.cornerGlow, alpha: glowAlpha });
  builder.circle(24, 24, glowR * 0.9, { fill: mat.cornerGlow, alpha: glowAlpha * 0.85 });
  builder.circle(designW - 24, 24, glowR * 0.9, { fill: mat.cornerGlow, alpha: glowAlpha * 0.85 });

  // 四角极简几何折线装饰（克制在最外缘 18..48px 内）
  const pad = 20;
  const arm = 26;
  const lineAlpha = mat.isLightSurface ? 0.28 : 0.24;
  const lw = 2;
  // 左上
  builder.line(pad, designH - pad, pad + arm, designH - pad, mat.cornerLine, lw, lineAlpha);
  builder.line(pad, designH - pad, pad, designH - pad - arm, mat.cornerLine, lw, lineAlpha);
  // 右上
  builder.line(designW - pad, designH - pad, designW - pad - arm, designH - pad, mat.cornerLine, lw, lineAlpha);
  builder.line(designW - pad, designH - pad, designW - pad, designH - pad - arm, mat.cornerLine, lw, lineAlpha);
  // 左下
  builder.line(pad, pad, pad + arm, pad, mat.cornerLine, lw, lineAlpha);
  builder.line(pad, pad, pad, pad + arm, mat.cornerLine, lw, lineAlpha);
  // 右下
  builder.line(designW - pad, pad, designW - pad - arm, pad, mat.cornerLine, lw, lineAlpha);
  builder.line(designW - pad, pad, designW - pad, pad + arm, mat.cornerLine, lw, lineAlpha);
}

/**
 * 绘制单格高定方块（Y-up 坐标：`yUp` 为方块底边 Y）。
 */
export function drawStyledBlockCell(
  builder: RenderModelBuilder,
  x: number,
  yUp: number,
  size: number,
  colorId: number,
  theme: ResolvedSkinTheme,
  alpha = 1,
  showHighlight = true,
): void {
  const style = theme.blockStyle;
  const idx = colorId >= 1 && colorId <= 7 ? colorId : 1;
  const fill = style.pieceColors[idx]!;
  const bottomShade = style.bottomShadeColors[idx]!;
  const strokeColor = theme.mat.isLightSurface
    ? style.lightSurfaceStrokeColors[idx]!
    : bottomShade;
  const radius = Math.max(4, size * style.radiusRatio);

  // Layer 1: 方块主体 + 浅色桌垫 1.5px 深框补偿
  builder.rect(x, yUp, size, size, {
    fill,
    stroke: strokeColor,
    lineWidth: theme.mat.isLightSurface ? 1.6 : 1.2,
    alpha,
    radius,
  });

  // Layer 2: 底部厚实暗影带（Y-up 底部即 yUp 起）
  const lipH = Math.max(3, size * style.bottomLipRatio);
  builder.rect(x + 1.5, yUp + 1, size - 3, lipH, {
    fill: bottomShade,
    alpha: alpha * 0.55,
    radius: Math.max(2, radius * 0.65),
  });

  // Layer 3: 顶部柔和反光条（统一左上顶光；不可放置置灰块收起顶光）
  if (showHighlight && size >= 20) {
    const hiH = Math.max(3, size * 0.14);
    const hiInset = Math.max(4, size * 0.14);
    builder.rect(x + hiInset, yUp + size - hiH - Math.max(3, size * 0.08), size - hiInset * 2, hiH, {
      fill: style.topHighlightColor,
      alpha: alpha * style.topHighlightAlpha,
      radius: hiH / 2,
    });
  }

  // Layer 4: 色盲友好居中低透明微几何纹理（大格与托盘中等格均清晰可见）
  if (size >= 22) {
    drawColorblindPattern(
      builder,
      x + size / 2,
      yUp + size / 2 + lipH * 0.15,
      size * 0.34,
      idx,
      style.patternColor,
      alpha * style.patternAlpha,
    );
  }
}

function drawColorblindPattern(
  builder: RenderModelBuilder,
  cx: number,
  cy: number,
  span: number,
  colorId: number,
  color: string,
  alpha: number,
): void {
  const half = span * 0.5;
  const lw = Math.max(1.4, span * 0.11);

  switch (colorId) {
    case 1: {
      // 1 珊瑚红/朱砂：居中菱形微刻
      builder.line(cx, cy + half, cx + half, cy, color, lw, alpha);
      builder.line(cx + half, cy, cx, cy - half, color, lw, alpha);
      builder.line(cx, cy - half, cx - half, cy, color, lw, alpha);
      builder.line(cx - half, cy, cx, cy + half, color, lw, alpha);
      break;
    }
    case 2: {
      // 2 琥珀橙/杏橘：45° 双斜纹细线
      const off = half * 0.42;
      builder.line(cx - half, cy - half + off, cx + half - off, cy + half, color, lw, alpha);
      builder.line(cx - half + off, cy - half, cx + half, cy + half - off, color, lw, alpha);
      break;
    }
    case 3: {
      // 3 曜石黄/银杏：2×2 微圆点矩阵
      const d = half * 0.48;
      const r = Math.max(1.6, span * 0.13);
      builder.circle(cx - d, cy + d, r, { fill: color, alpha });
      builder.circle(cx + d, cy + d, r, { fill: color, alpha });
      builder.circle(cx - d, cy - d, r, { fill: color, alpha });
      builder.circle(cx + d, cy - d, r, { fill: color, alpha });
      break;
    }
    case 4: {
      // 4 薄荷绿/翠玉：居中正三角微标
      builder.line(cx, cy + half, cx + half, cy - half * 0.78, color, lw, alpha);
      builder.line(cx + half, cy - half * 0.78, cx - half, cy - half * 0.78, color, lw, alpha);
      builder.line(cx - half, cy - half * 0.78, cx, cy + half, color, lw, alpha);
      break;
    }
    case 5: {
      // 5 晴空青/霁青：居中双横线
      const dy = half * 0.42;
      builder.line(cx - half, cy + dy, cx + half, cy + dy, color, lw, alpha);
      builder.line(cx - half, cy - dy, cx + half, cy - dy, color, lw, alpha);
      break;
    }
    case 6: {
      // 6 钴蓝/青花：居中同心圆环
      builder.circle(cx, cy, half * 0.85, { stroke: color, lineWidth: lw, alpha });
      break;
    }
    default: {
      // 7 莓紫/芋紫：居中十字星
      builder.line(cx - half, cy, cx + half, cy, color, lw, alpha);
      builder.line(cx, cy - half, cx, cy + half, color, lw, alpha);
      const diag = half * 0.55;
      builder.line(cx - diag, cy - diag, cx + diag, cy + diag, color, lw * 0.85, alpha * 0.85);
      builder.line(cx - diag, cy + diag, cx + diag, cy - diag, color, lw * 0.85, alpha * 0.85);
      break;
    }
  }
}
