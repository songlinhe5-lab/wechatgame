import type { Storage } from '../../framework/index';

export const PROFILE_STORAGE_KEY = 'block-blast:profile:v1';
export const RUN_STORAGE_KEY = 'block-blast:run:v1';
export const LEGACY_RUN_STORAGE_KEY = 'block-blast:save:v1';

export interface PlayerProfile {
  readonly version: 1;
  readonly bestScore: number;
  readonly tutorialCompleted: boolean;
  readonly freeRefreshUsed: boolean;
  readonly muted: boolean;
  readonly reducedMotion: boolean;
  readonly completedGames: number;
  readonly lastInterstitialAtMs: number;
}

export function createDefaultProfile(): PlayerProfile {
  return {
    version: 1,
    bestScore: 0,
    tutorialCompleted: false,
    freeRefreshUsed: false,
    muted: false,
    reducedMotion: false,
    completedGames: 0,
    lastInterstitialAtMs: 0,
  };
}

function sanitizeNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function sanitizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function loadProfile(storage: Storage): PlayerProfile {
  const fallback = createDefaultProfile();
  const raw = storage.get(PROFILE_STORAGE_KEY);
  if (!raw) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fallback;
  }
  const obj = parsed as Record<string, unknown>;
  return {
    version: 1,
    bestScore: sanitizeNonNegativeInt(obj.bestScore, fallback.bestScore),
    tutorialCompleted: sanitizeBoolean(obj.tutorialCompleted, fallback.tutorialCompleted),
    freeRefreshUsed: sanitizeBoolean(obj.freeRefreshUsed, fallback.freeRefreshUsed),
    muted: sanitizeBoolean(obj.muted, fallback.muted),
    reducedMotion: sanitizeBoolean(obj.reducedMotion, fallback.reducedMotion),
    completedGames: sanitizeNonNegativeInt(obj.completedGames, fallback.completedGames),
    lastInterstitialAtMs: sanitizeNonNegativeInt(
      obj.lastInterstitialAtMs,
      fallback.lastInterstitialAtMs,
    ),
  };
}

export function saveProfile(storage: Storage, profile: PlayerProfile): void {
  storage.set(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}
