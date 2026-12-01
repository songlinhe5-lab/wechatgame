/**
 * Minimal 2D drawing for the open-data subdomain (pure, Node-testable).
 *
 * The host panel owns the card, buttons and the rule lines; this renderer only
 * paints the friend list area inside `sharedCanvas`.
 */

import { avatarSizeOf, paddingOf, rowHeightOf, rowY, visibleRowCount } from './layout.js';
import type { OpenDataTheme } from './protocol.generated.js';
import type { FriendRow } from './rank-data.js';

export interface Ctx2D {
  fillStyle: string;
  font: string;
  textAlign: 'left' | 'center' | 'right';
  textBaseline: 'top' | 'middle' | 'bottom';
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  drawImage(image: unknown, x: number, y: number, w: number, h: number): void;
  scale(x: number, y: number): void;
}

export interface RankRenderInput {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly theme: OpenDataTheme;
  readonly rows: readonly FriendRow[];
  readonly loading: boolean;
  readonly incompatible: boolean;
  readonly avatarOf?: (row: FriendRow) => unknown | null;
}

export const LOADING_TEXT = '正在加载…';
export const EMPTY_TEXT = '还没有好友上榜，去邀请一位';
export const INCOMPATIBLE_TEXT = '好友榜版本不匹配，请更新游戏';

function centerText(ctx: Ctx2D, text: string, theme: OpenDataTheme, width: number, height: number): void {
  ctx.fillStyle = theme.text;
  ctx.font = `${theme.fontPx}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2);
  ctx.textAlign = 'left';
}

function initialOf(nickname: string): string {
  const trimmed = nickname.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 1) : '友';
}

export function renderRank(ctx: Ctx2D, input: RankRenderInput): void {
  const { theme, width, height, rows } = input;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  if (input.incompatible) {
    centerText(ctx, INCOMPATIBLE_TEXT, theme, width, height);
    return;
  }
  if (input.loading && rows.length === 0) {
    centerText(ctx, LOADING_TEXT, theme, width, height);
    return;
  }
  if (rows.length === 0) {
    centerText(ctx, EMPTY_TEXT, theme, width, height);
    return;
  }

  const padding = paddingOf(theme);
  const rowH = rowHeightOf(theme);
  const avatarSize = avatarSizeOf(theme);
  const count = Math.min(rows.length, visibleRowCount(height, rowH, padding));
  const innerW = width - padding * 2;

  ctx.textBaseline = 'middle';
  ctx.font = `${theme.fontPx}px sans-serif`;

  for (let i = 0; i < count; i += 1) {
    const row = rows[i];
    const y = rowY(i, rowH, padding);

    ctx.fillStyle = row.isSelf ? theme.rowBgSelf : theme.rowBg;
    ctx.fillRect(padding, y, innerW, rowH - 2);

    const avatarX = padding * 2;
    const avatarY = y + (rowH - avatarSize) / 2;
    const image = input.avatarOf?.(row) ?? null;
    if (image) {
      ctx.drawImage(image, avatarX, avatarY, avatarSize, avatarSize);
    } else {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
      ctx.fillStyle = theme.bg;
      ctx.textAlign = 'center';
      ctx.fillText(initialOf(row.nickname), avatarX + avatarSize / 2, avatarY + avatarSize / 2);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = theme.text;
    ctx.fillText(row.nickname || '好友', avatarX + avatarSize + padding, y + rowH / 2);

    ctx.textAlign = 'right';
    ctx.fillText(String(row.score), width - padding * 2, y + rowH / 2);
    ctx.textAlign = 'left';
  }
}
