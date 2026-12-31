import {
  DEFAULT_BANNER_HEIGHT,
  DEFAULT_BANNER_SAFE_GAP,
  DEFAULT_TOP_SAFE_INSET,
  MIN_BANNER_SAFE_GAP,
} from '../config/tuning.js';
import { BOARD_SIZE, TRAY_SIZE } from '../core/types.js';

export { MIN_BANNER_SAFE_GAP };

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
