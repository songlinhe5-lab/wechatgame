/**
 * Pure friend-row parsing / ordering for the open-data subdomain.
 *
 * Engine-free and wx-free so it can be unit-tested on bare Node.
 */

export const TOTAL_KV_KEY = 'beads_settle_total';

export interface FriendRow {
  readonly id: string;
  readonly nickname: string;
  readonly avatarUrl: string;
  readonly score: number;
  readonly isSelf?: boolean;
}

export interface FriendCloudStorageItem {
  readonly openid?: string;
  readonly nickname?: string;
  readonly avatarUrl?: string;
  readonly KVDataList?: ReadonlyArray<{ readonly key?: string; readonly value?: string }>;
}

export interface FriendCloudStorageResult {
  readonly data?: ReadonlyArray<FriendCloudStorageItem>;
}

export interface SelfInfo {
  readonly nickname?: string;
  readonly avatarUrl?: string;
}

function findKv(item: FriendCloudStorageItem, key: string): string | null {
  const list = item.KVDataList;
  if (!Array.isArray(list)) return null;
  for (const kv of list) {
    if (kv.key === key && typeof kv.value === 'string') return kv.value;
  }
  return null;
}

/**
 * Parse `wx.getFriendCloudStorage` output. Missing / malformed KV entries are
 * skipped — a friend without a total simply does not appear on the board.
 */
export function parseFriendRows(
  result: FriendCloudStorageResult | null | undefined,
): FriendRow[] {
  const rows: FriendRow[] = [];
  const items = result?.data;
  if (!Array.isArray(items)) return rows;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const raw = findKv(item, TOTAL_KV_KEY);
    if (raw === null) continue;
    const score = Number(raw);
    if (!Number.isFinite(score) || score < 0 || Math.floor(score) !== score) continue;
    rows.push({
      id: typeof item.openid === 'string' && item.openid.length > 0 ? item.openid : `idx-${i}`,
      nickname: typeof item.nickname === 'string' ? item.nickname : '',
      avatarUrl: typeof item.avatarUrl === 'string' ? item.avatarUrl : '',
      score,
    });
  }
  return rows;
}

/** Score desc, then stable id asc (never locale-dependent). */
export function sortRows(rows: readonly FriendRow[]): FriendRow[] {
  const copy = rows.slice();
  copy.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.id === b.id) return 0;
    return a.id < b.id ? -1 : 1;
  });
  return copy;
}

/** Mark the local player (nickname match, avatar loosens the match when present). */
export function markSelf(rows: readonly FriendRow[], self: SelfInfo | null): FriendRow[] {
  if (!self || !self.nickname) return rows.slice();
  const out: FriendRow[] = [];
  let marked = false;
  for (const row of rows) {
    const sameAvatar =
      !self.avatarUrl || !row.avatarUrl || self.avatarUrl === row.avatarUrl;
    if (!marked && row.nickname === self.nickname && sameAvatar) {
      marked = true;
      out.push({ ...row, isSelf: true });
    } else {
      out.push(row);
    }
  }
  return out;
}

export function topRows(rows: readonly FriendRow[], limit: number): FriendRow[] {
  if (!Number.isFinite(limit) || limit <= 0) return [];
  return rows.slice(0, Math.floor(limit));
}
