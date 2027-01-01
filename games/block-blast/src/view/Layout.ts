import {
  DEFAULT_BANNER_HEIGHT,
  DEFAULT_BANNER_SAFE_GAP,
  DEFAULT_TOP_SAFE_INSET,
  DESIGN_W,
  MIN_BANNER_SAFE_GAP,
} from '../config/tuning.js';
import { BOARD_SIZE, TRAY_SIZE } from '../core/types.js';

export { MIN_BANNER_SAFE_GAP };

/** 安全区接口值换算到设计 px 后追加的呼吸间距（与 §3 默认值配套的表现层余量）。 */
const TOP_SAFE_INSET_EXTRA = 12;

/**
 * 动态计算顶部安全避让高度（设计 px），严格遵循 K-124：
 * 接口有效只信接口（胶囊底 dp 优先于 safeAreaTop），两者皆无效才回落默认常量，
 * ⛔ 禁止 `Math.max(DEFAULT_TOP_SAFE_INSET, ...)` 用兜底常量抬高真机值。
 */
export function resolveTopSafeInset(
  capsuleBottomDp: number | null | undefined,
  safeAreaTopDp: number | null | undefined,
  windowWidthDp: number,
): number {
  const scale = windowWidthDp > 0 ? DESIGN_W / windowWidthDp : 0;
  if (
    scale > 0 &&
    typeof capsuleBottomDp === 'number' &&
    Number.isFinite(capsuleBottomDp) &&
    capsuleBottomDp > 0
  ) {
    return Math.round(capsuleBottomDp * scale) + TOP_SAFE_INSET_EXTRA;
  }
  if (
    scale > 0 &&
    typeof safeAreaTopDp === 'number' &&
    Number.isFinite(safeAreaTopDp) &&
    safeAreaTopDp > 0
  ) {
    return Math.round(safeAreaTopDp * scale) + TOP_SAFE_INSET_EXTRA;
  }
  return DEFAULT_TOP_SAFE_INSET;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface LayoutMetrics {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly hudRect: Rect;
  readonly boardRect: Rect;
  readonly cellSize: number;
  readonly trayRect: Rect;
  readonly traySlotRects: readonly Rect[];
  readonly bannerSafeGap: number;
  readonly bannerRect: Rect;
}

export interface LayoutOptions {
  /** Reserved bottom height for WeChat Banner ad in logical px (default 100). */
  readonly bannerHeight?: number;
  /** Minimum safe gap between tray bottom and Banner top (default 44, must be >= 40). */
  readonly bannerSafeGap?: number;
  /** Top safe-area inset for notch / WeChat capsule bar (default 88). */
  readonly topSafeInset?: number;
}

const HORIZONTAL_MARGIN_RATIO = 0.05;

/**
 * Computes responsive greybox layout for 750x1334 and tall screens while
 * enforcing at least 40px safe clearance above the bottom Banner ad.
 */
export function computeLayout(
  viewportWidth: number,
  viewportHeight: number,
  options: LayoutOptions = {},
): LayoutMetrics {
  const topInset = options.topSafeInset ?? DEFAULT_TOP_SAFE_INSET;
  const bannerHeight = options.bannerHeight ?? DEFAULT_BANNER_HEIGHT;
  const bannerSafeGap = Math.max(MIN_BANNER_SAFE_GAP, options.bannerSafeGap ?? DEFAULT_BANNER_SAFE_GAP);

  const hudHeight = Math.round(Math.min(130, viewportHeight * 0.1));
  const trayHeight = Math.round(Math.min(220, Math.max(150, viewportHeight * 0.17)));
  const verticalGap = 24;

  const availableBoardHeight = Math.max(
    160,
    viewportHeight - topInset - hudHeight - trayHeight - bannerHeight - bannerSafeGap - verticalGap * 2,
  );
  const sideMargin = Math.round(viewportWidth * HORIZONTAL_MARGIN_RATIO);
  const availableBoardWidth = Math.max(160, viewportWidth - sideMargin * 2);

  const rawBoardSide = Math.min(availableBoardWidth, availableBoardHeight);
  const cellSize = Math.floor(rawBoardSide / BOARD_SIZE);
  const boardSide = cellSize * BOARD_SIZE;

  const boardX = Math.round((viewportWidth - boardSide) / 2);
  const hudRect: Rect = {
    x: boardX,
    y: topInset,
    width: boardSide,
    height: hudHeight,
  };

  const boardY = hudRect.y + hudRect.height + verticalGap;
  const boardRect: Rect = {
    x: boardX,
    y: boardY,
    width: boardSide,
    height: boardSide,
  };

  const bannerRect: Rect = {
    x: 0,
    y: viewportHeight - bannerHeight,
    width: viewportWidth,
    height: bannerHeight,
  };

  const trayY = Math.min(
    bannerRect.y - bannerSafeGap - trayHeight,
    boardRect.y + boardRect.height + verticalGap,
  );
  const trayRect: Rect = {
    x: boardX,
    y: trayY,
    width: boardSide,
    height: trayHeight,
  };

  const slotGap = 12;
  const slotWidth = Math.floor((boardSide - slotGap * (TRAY_SIZE - 1)) / TRAY_SIZE);
  const traySlotRects: Rect[] = [];
  for (let i = 0; i < TRAY_SIZE; i++) {
    traySlotRects.push({
      x: trayRect.x + i * (slotWidth + slotGap),
      y: trayRect.y,
      width: slotWidth,
      height: trayRect.height,
    });
  }

  return {
    viewportWidth,
    viewportHeight,
    hudRect,
    boardRect,
    cellSize,
    trayRect,
    traySlotRects,
    bannerSafeGap: bannerRect.y - (trayRect.y + trayRect.height),
    bannerRect,
  };
}
