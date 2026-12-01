import { describe, expect, it } from 'vitest';
import {
  EMPTY_TEXT,
  INCOMPATIBLE_TEXT,
  LOADING_TEXT,
  renderRank,
  type Ctx2D,
  type RankRenderInput,
} from '../../opendata/src/render.js';
import type { OpenDataTheme } from '../../opendata/src/protocol.generated.js';
import type { FriendRow } from '../../opendata/src/rank-data.js';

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

const row = (id: string, score: number, isSelf = false): FriendRow => ({
  id,
  nickname: `昵称${id}`,
  avatarUrl: '',
  score,
  isSelf,
});

function makeCtx(): {
  ctx: Ctx2D;
  texts: Array<{ text: string; x: number; y: number; align: string }>;
  rects: Array<{ x: number; y: number; w: number; h: number; fill: string }>;
  images: unknown[];
} {
  const texts: Array<{ text: string; x: number; y: number; align: string }> = [];
  const rects: Array<{ x: number; y: number; w: number; h: number; fill: string }> = [];
  const images: unknown[] = [];
  const ctx: Ctx2D = {
    fillStyle: '',
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    fillRect(x, y, w, h) {
      rects.push({ x, y, w, h, fill: ctx.fillStyle });
    },
    fillText(text, x, y) {
      texts.push({ text, x, y, align: ctx.textAlign });
    },
    drawImage(image) {
      images.push(image);
    },
    scale() {},
  };
  return { ctx, texts, rects, images };
}

function input(overrides: Partial<RankRenderInput> = {}): RankRenderInput {
  return {
    width: 509,
    height: 576,
    dpr: 2,
    theme,
    rows: [],
    loading: false,
    incompatible: false,
    ...overrides,
  };
}

describe('renderRank', () => {
  it('paints the background and a version-mismatch notice', () => {
    const { ctx, texts, rects } = makeCtx();
    renderRank(ctx, input({ incompatible: true }));
    expect(rects[0]).toMatchObject({ x: 0, y: 0, w: 509, h: 576, fill: theme.bg });
    expect(texts.map((t) => t.text)).toEqual([INCOMPATIBLE_TEXT]);
  });

  it('shows loading before the first result', () => {
    const { ctx, texts } = makeCtx();
    renderRank(ctx, input({ loading: true }));
    expect(texts.map((t) => t.text)).toEqual([LOADING_TEXT]);
  });

  it('shows the empty-friends notice', () => {
    const { ctx, texts } = makeCtx();
    renderRank(ctx, input());
    expect(texts.map((t) => t.text)).toEqual([EMPTY_TEXT]);
  });

  it('draws rows, highlights self, and right-aligns the score', () => {
    const { ctx, texts, rects } = makeCtx();
    renderRank(ctx, input({ rows: [row('a', 4200, true), row('b', 3900)] }));
    expect(rects.some((r) => r.fill === theme.rowBgSelf)).toBe(true);
    expect(rects.some((r) => r.fill === theme.rowBg)).toBe(true);
    const score = texts.find((t) => t.text === '4200');
    expect(score?.align).toBe('right');
  });

  it('uses the loaded avatar when available and initials otherwise', () => {
    const { ctx, texts, images } = makeCtx();
    const avatar = { tag: 'image' };
    renderRank(
      ctx,
      input({
        rows: [row('a', 4200), row('b', 3900)],
        avatarOf: (r) => (r.id === 'a' ? avatar : null),
      }),
    );
    expect(images).toEqual([avatar]);
    expect(texts.some((t) => t.text === '昵')).toBe(true);
  });

  it('caps rows to what fits vertically', () => {
    const { ctx, texts } = makeCtx();
    const rows = Array.from({ length: 20 }, (_, i) => row(`r${i}`, 1000 - i));
    renderRank(ctx, input({ rows }));
    const scores = texts.filter((t) => t.align === 'right');
    expect(scores.length).toBe(6); // (576 - 32) / 88 = 6
  });
});
