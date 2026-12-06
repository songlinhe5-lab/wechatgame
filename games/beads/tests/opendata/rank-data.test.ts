import { describe, expect, it } from 'vitest';
import {
  DAILY_KV_KEY,
  markSelf,
  parseDailyFriendRows,
  parseFriendRows,
  sortRows,
  topRows,
  type FriendRow,
} from '../../opendata/src/rank-data.js';

const row = (id: string, score: number, nickname = '好友'): FriendRow => ({
  id,
  nickname,
  avatarUrl: '',
  score,
});

describe('rank-data · parseFriendRows', () => {
  it('reads beads_settle_total and keeps friend identity', () => {
    const rows = parseFriendRows({
      data: [
        {
          openid: 'o1',
          nickname: '阿豆',
          avatarUrl: 'https://avatar/1',
          KVDataList: [
            { key: 'other', value: '9' },
            { key: 'beads_settle_total', value: '4200' },
          ],
        },
      ],
    });
    expect(rows).toEqual([
      { id: 'o1', nickname: '阿豆', avatarUrl: 'https://avatar/1', score: 4200 },
    ]);
  });

  it('skips missing, non-integer, negative and non-numeric totals', () => {
    const rows = parseFriendRows({
      data: [
        { openid: 'a', KVDataList: [{ key: 'beads_settle_total', value: 'abc' }] },
        { openid: 'b', KVDataList: [{ key: 'beads_settle_total', value: '-1' }] },
        { openid: 'c', KVDataList: [{ key: 'beads_settle_total', value: '1.5' }] },
        { openid: 'd', KVDataList: [{ key: 'other', value: '10' }] },
        { openid: 'e' },
      ],
    });
    expect(rows).toEqual([]);
  });

  it('tolerates empty/malformed results', () => {
    expect(parseFriendRows(null)).toEqual([]);
    expect(parseFriendRows({})).toEqual([]);
    expect(parseFriendRows({ data: null as never })).toEqual([]);
  });
});

describe('rank-data · parseDailyFriendRows', () => {
  const daily = (id: string, value: string) => ({
    openid: id,
    KVDataList: [{ key: DAILY_KV_KEY, value }],
  });

  it('pins the daily KV key name', () => {
    expect(DAILY_KV_KEY).toBe('beads_daily_score');
  });

  it('keeps only same-day legal `<date>:<nonNegInt>` rows', () => {
    const rows = parseDailyFriendRows(
      { data: [daily('a', '2026-12-6:120'), daily('b', '2026-12-6:0')] },
      '2026-12-6',
    );
    expect(rows.map((r) => [r.id, r.score])).toEqual([
      ['a', 120],
      ['b', 0],
    ]);
  });

  it('drops cross-day, malformed and wrong-key entries', () => {
    const rows = parseDailyFriendRows(
      {
        data: [
          daily('a', '2026-12-5:99'), // yesterday
          daily('b', '2026-12-6x:10'), // date mismatch
          daily('c', '2026-12-6:10:20'), // two colons
          daily('d', '2026-12-6:-1'), // negative
          daily('e', '2026-12-6:1.5'), // non-integer
          daily('f', '2026-12-6:abc'), // non-numeric
          daily('g', ':5'), // empty date
          daily('h', '2026-12-6:'), // empty score
          { openid: 'i', KVDataList: [{ key: 'beads_settle_total', value: '50' }] }, // wrong key
        ],
      },
      '2026-12-6',
    );
    expect(rows).toEqual([]);
  });

  it('returns nothing for an empty dateKey or malformed result', () => {
    expect(parseDailyFriendRows({ data: [daily('a', '2026-12-6:120')] }, '')).toEqual([]);
    expect(parseDailyFriendRows(null, '2026-12-6')).toEqual([]);
    expect(parseDailyFriendRows({}, '2026-12-6')).toEqual([]);
  });
});

describe('rank-data · sortRows / topRows', () => {
  it('sorts by score desc then id asc (deterministic)', () => {
    const sorted = sortRows([row('b', 100), row('a', 100), row('c', 300)]);
    expect(sorted.map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });

  it('does not mutate the input', () => {
    const input = [row('a', 1), row('b', 2)];
    sortRows(input);
    expect(input.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('applies a positive limit only', () => {
    const rows = [row('a', 3), row('b', 2), row('c', 1)];
    expect(topRows(rows, 2).map((r) => r.id)).toEqual(['a', 'b']);
    expect(topRows(rows, 0)).toEqual([]);
    expect(topRows(rows, Number.NaN)).toEqual([]);
  });
});

describe('rank-data · markSelf', () => {
  it('marks the first matching nickname only', () => {
    const rows = [row('a', 3, '同名'), row('b', 2, '同名'), row('c', 1, '别人')];
    const marked = markSelf(rows, { nickname: '同名' });
    expect(marked.map((r) => Boolean(r.isSelf))).toEqual([true, false, false]);
  });

  it('uses avatar to disambiguate when both sides have one', () => {
    const rows = [
      { ...row('a', 3, '同名'), avatarUrl: 'https://a' },
      { ...row('b', 2, '同名'), avatarUrl: 'https://b' },
    ];
    const marked = markSelf(rows, { nickname: '同名', avatarUrl: 'https://b' });
    expect(marked.map((r) => Boolean(r.isSelf))).toEqual([false, true]);
  });

  it('returns a copy when self is unknown', () => {
    const rows = [row('a', 1)];
    const marked = markSelf(rows, null);
    expect(marked).toEqual(rows);
    expect(marked).not.toBe(rows);
  });
});
