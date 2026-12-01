/**
 * Row geometry for the open-data subdomain panel (pure).
 */

import type { OpenDataTheme } from './protocol.generated.js';

export function paddingOf(theme: OpenDataTheme): number {
  return Math.max(8, Math.round(theme.fontPx * 0.6));
}

export function rowHeightOf(theme: OpenDataTheme): number {
  return Math.max(theme.rowH, theme.avatarSize + 4);
}

export function rowY(index: number, rowH: number, padding: number): number {
  return padding + index * rowH;
}

export function visibleRowCount(height: number, rowH: number, padding: number): number {
  if (!Number.isFinite(height) || !Number.isFinite(rowH) || rowH <= 0) return 0;
  return Math.max(0, Math.floor((height - padding * 2) / rowH));
}

/** Keep the avatar inside the row box on compact themes. */
export function avatarSizeOf(theme: OpenDataTheme): number {
  return Math.max(0, Math.min(theme.avatarSize, rowHeightOf(theme) - 8));
}
