/**
 * `block-blast` 专属广告位与构建期宿主配置白名单解析（零敏感值入仓）。
 * 宿主通过 `PlatformConfig.adUnitIds` / `interstitialAdUnitIds` 映射真实 adUnitId；
 * Banner 位因 L0 `PlatformConfig` 未含该字段，单独由 `resolveBlockBlastBannerUnitId` 解析。
 */

import type { PlatformConfig } from '../../framework/index';

export const BLOCK_BLAST_AD_PLACEMENTS = {
  refreshTray: 'refresh_tray',
  reviveClear3x3: 'revive_clear_3x3',
} as const;

export const BLOCK_BLAST_INTERSTITIAL_PLACEMENTS = {
  gameOver: 'gameover_interstitial',
} as const;

export const DEFAULT_BLOCK_BLAST_SHARE = {
  title: '我在《巧拼方块消除》挑战高分，你也来试试！',
} as const;

/** 构建期注入的宿主原始配置（`globalThis.__WXGAME_PLATFORM_CONFIG__`）。 */
export interface RawBlockBlastPlatformConfig {
  readonly adUnitIds?: Readonly<Record<string, string>>;
  readonly interstitialAdUnitIds?: Readonly<Record<string, string>>;
  readonly bannerAdUnitId?: string;
  readonly buildEnv?: {
    readonly mode?: string;
    readonly debugAllowed?: boolean;
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
/** 仅收白名单内的自有可枚举键 + trim 非空字符串（免疫原型链键 / 脏类型 / 空串）。 */
function filterPlacementIds(
  raw: unknown,
  allowed: readonly string[],
): Record<string, string> | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  const keys = Object.keys(raw);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    if (allowed.indexOf(key) < 0) continue;
    const value = raw[key];
    if (typeof value === 'string' && value.trim() !== '') {
      out[key] = value.trim();
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}
function filterShare(raw: unknown): PlatformConfig['defaultShare'] | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const out: { title?: string; imageUrl?: string; query?: string } = {};
  const keys = Object.keys(raw);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    if (key !== 'title' && key !== 'imageUrl' && key !== 'query') continue;
    const value = raw[key];
    if (typeof value === 'string' && value.trim() !== '') out[key] = value.trim();
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
function filterBuildEnv(raw: unknown): PlatformConfig['buildEnv'] | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const modeRaw = raw['mode'];
  const mode =
    modeRaw === 'dev' || modeRaw === 'staging' || modeRaw === 'release' ? modeRaw : undefined;
  const debugRaw = raw['debugAllowed'];
  const debugAllowed = typeof debugRaw === 'boolean' ? debugRaw : undefined;
  if (mode === undefined && debugAllowed === undefined) return undefined;
  return {
    ...(mode !== undefined ? { mode } : {}),
    ...(debugAllowed !== undefined ? { debugAllowed } : {}),
  };
}
/** 纯函数：原始宿主配置 → `PlatformConfig`（白名单过滤，全空输入零抛错）。 */
export function resolveBlockBlastPlatformConfig(
  raw?: RawBlockBlastPlatformConfig | null,
  defaultShare?: { readonly title?: string; readonly imageUrl?: string; readonly query?: string },
): PlatformConfig {
  const config: {
    defaultShare?: PlatformConfig['defaultShare'];
    buildEnv?: PlatformConfig['buildEnv'];
    adUnitIds?: Record<string, string>;
    interstitialAdUnitIds?: Record<string, string>;
  } = {};
  const share = filterShare(defaultShare);
  if (share) config.defaultShare = share;
  if (isPlainRecord(raw)) {
    const buildEnv = filterBuildEnv(raw.buildEnv);
    if (buildEnv) config.buildEnv = buildEnv;
    const rewarded = filterPlacementIds(raw.adUnitIds, Object.values(BLOCK_BLAST_AD_PLACEMENTS));
    if (rewarded) config.adUnitIds = rewarded;
    const interstitial = filterPlacementIds(
      raw.interstitialAdUnitIds,
      Object.values(BLOCK_BLAST_INTERSTITIAL_PLACEMENTS),
    );
    if (interstitial) config.interstitialAdUnitIds = interstitial;
  }
  return config;
}
/** Banner 位：仅自有且 trim 非空的字符串才返回，否则 `undefined`。 */
export function resolveBlockBlastBannerUnitId(
  raw?: RawBlockBlastPlatformConfig | null,
): string | undefined {
  if (!isPlainRecord(raw)) return undefined;
  if (!Object.prototype.hasOwnProperty.call(raw, 'bannerAdUnitId')) return undefined;
  const value = raw.bannerAdUnitId;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
