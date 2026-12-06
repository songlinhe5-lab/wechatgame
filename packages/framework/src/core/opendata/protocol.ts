/**
 * Open-data-domain protocol — host ⇄ subdomain message shapes (ADR-0035 S-1).
 *
 * The WeChat open data context is a **separate JS runtime** (`wx.getOpenDataContext`
 * / `postMessage` / `onMessage`). It cannot import this package, so the shapes are
 * duplicated there by codegen (never by hand — see ADR-0035 §5.2 S-4).
 *
 * Engine-free: no `cc`, no DOM, no `wx`, no `platform/*` imports (L2).
 */

import type {
  HostToOpenData,
  OpenDataTheme,
  OpenDataToHost,
  RankBoard,
  RankErrorCode,
} from '../../contracts/platform.js';

export type {
  HostToOpenData,
  OpenDataTheme,
  OpenDataToHost,
  RankBoard,
  RankErrorCode,
};

/** Handshake version. The subdomain ships independently, so mismatches must be detectable. */
export const OPEN_DATA_VERSION = 1;

export const RANK_BOARDS = ['settle', 'settle-total', 'sprint', 'daily'] as const;

export const RANK_ERROR_CODES = ['no-auth', 'empty', 'api-missing', 'fail'] as const;

function isRankBoard(value: unknown): value is RankBoard {
  return typeof value === 'string' && (RANK_BOARDS as readonly string[]).includes(value);
}

function isRankErrorCode(value: unknown): value is RankErrorCode {
  return typeof value === 'string' && (RANK_ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Boundary check for subdomain replies: that runtime is untrusted, so every field
 * is re-validated. Malformed input returns `false`; this never throws.
 */
export function isOpenDataToHost(value: unknown): value is OpenDataToHost {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const message = value as Record<string, unknown>;
  switch (message.type) {
    case 'ready':
      return typeof message.version === 'number' && Number.isFinite(message.version);
    case 'rank:ready':
      return (
        isRankBoard(message.board) &&
        typeof message.count === 'number' &&
        Number.isFinite(message.count) &&
        message.count >= 0
      );
    case 'rank:error':
      return isRankBoard(message.board) && isRankErrorCode(message.code);
    default:
      return false;
  }
}

/** The host only accepts the current version; otherwise the panel falls back gracefully. */
export function isCompatibleOpenDataVersion(version: unknown): boolean {
  return version === OPEN_DATA_VERSION;
}
