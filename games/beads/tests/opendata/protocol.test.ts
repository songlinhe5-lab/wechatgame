import { describe, expect, it } from 'vitest';
import {
  isHostToOpenData,
  OPEN_DATA_VERSION,
  RANK_BOARDS,
  RANK_ERROR_CODES,
} from '../../opendata/src/protocol.generated.js';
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

describe('generated protocol', () => {
  it('mirrors the frozen version and enums', () => {
    expect(OPEN_DATA_VERSION).toBe(1);
    expect(RANK_BOARDS).toContain('settle-total');
    expect(RANK_BOARDS).toContain('daily');
    expect(RANK_ERROR_CODES).toContain('no-auth');
  });

  it('accepts every host message shape', () => {
    expect(
      isHostToOpenData({ type: 'init', version: 1, theme, board: 'settle-total' }),
    ).toBe(true);
    expect(
      isHostToOpenData({ type: 'rank:query', board: 'settle-total', key: '', order: 'desc', limit: 10 }),
    ).toBe(true);
    expect(isHostToOpenData({ type: 'rank:refresh', board: 'settle-total' })).toBe(true);
    expect(isHostToOpenData({ type: 'render:resize', width: 509, height: 576, dpr: 2 })).toBe(true);
    expect(isHostToOpenData({ type: 'render:visible', visible: false })).toBe(true);
  });

  it('rejects malformed or unknown messages', () => {
    expect(isHostToOpenData(null)).toBe(false);
    expect(isHostToOpenData([])).toBe(false);
    expect(isHostToOpenData({ type: 'unknown' })).toBe(false);
    expect(isHostToOpenData({ type: 'init', version: 1, theme, board: 'nope' })).toBe(false);
    expect(isHostToOpenData({ type: 'rank:query', board: 'settle-total', key: '', order: 'up', limit: 10 })).toBe(false);
    expect(isHostToOpenData({ type: 'rank:query', board: 'settle-total', key: '', order: 'desc', limit: 0 })).toBe(false);
    expect(isHostToOpenData({ type: 'render:resize', width: 0, height: 576, dpr: 2 })).toBe(false);
    expect(isHostToOpenData({ type: 'render:visible', visible: 'yes' })).toBe(false);
  });
});
