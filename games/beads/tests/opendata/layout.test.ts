import { describe, expect, it } from 'vitest';
import {
  avatarSizeOf,
  paddingOf,
  rowHeightOf,
  rowY,
  visibleRowCount,
} from '../../opendata/src/layout.js';
import type { OpenDataTheme } from '../../opendata/src/protocol.generated.js';

const theme: OpenDataTheme = {
  bg: '#000000',
  rowBg: '#111111',
  rowBgSelf: '#222222',
  text: '#ffffff',
  accent: '#ffff00',
  avatarSize: 56,
  rowH: 88,
  fontPx: 26,
};

describe('layout', () => {
  it('derives padding from font size with an 8px floor', () => {
    expect(paddingOf(theme)).toBe(16);
    expect(paddingOf({ ...theme, fontPx: 10 })).toBe(8);
  });

  it('keeps row height at least avatar + 4', () => {
    expect(rowHeightOf(theme)).toBe(88);
    expect(rowHeightOf({ ...theme, rowH: 40 })).toBe(60);
  });

  it('stacks rows from the padding origin', () => {
    expect(rowY(0, 88, 16)).toBe(16);
    expect(rowY(2, 88, 16)).toBe(192);
  });

  it('fits rows inside the canvas height', () => {
    expect(visibleRowCount(300, 88, 16)).toBe(3);
    expect(visibleRowCount(20, 88, 16)).toBe(0);
    expect(visibleRowCount(Number.NaN, 88, 16)).toBe(0);
  });

  it('clamps the avatar inside the row', () => {
    expect(avatarSizeOf(theme)).toBe(56);
    // Larger avatars grow the row (avatar + 4), then clamp to rowH - 8.
    expect(avatarSizeOf({ ...theme, avatarSize: 200 })).toBe(196);
  });
});
