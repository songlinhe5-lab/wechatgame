/**
 * `beads` 游戏专属广告位逻辑名（与 `@wxgame/framework` 解耦）。
 * 宿主（微信/抖音等）通过 `PlatformConfig.adUnitIds` 把这些逻辑名映射为真实 adUnitId。
 */

import type { GameServices, PlatformConfig } from '../../framework/index';
export const BEADS_AD_PLACEMENTS = {
  failContinue: 'fail-continue',
  trayExpand: 'tray-expand',
  staminaRefill: 'stamina-refill',
  powerupWindow: 'powerup-window',
  powerupRandom: 'powerup-random',
  powerupTray: 'powerup-tray',
  /** 过关结算 2× 领豆（§3.11 v2.16 / WXG-T-1191，日上限 `CLEAR_DOUBLE_AD_DAILY_LIMIT`）。 */
  clearDoubleCoins: 'clear-double-coins',
  /** 高阶珠面材质单局免费试用（§3.11 v2.16，日上限 `MATERIAL_TRIAL_AD_DAILY_LIMIT`）。 */
  materialTrial: 'material-trial',
  /** `[WXG-T-1248]` 暂停页托管启动激励视频（日上限 `ASSIST_AD_DAILY_LIMIT`）。 */
  botAssist: 'bot-assist',
  /** `[WXG-T-1333]` 每日备料单广告换任务位（D-9，受 `isPlacementAdUsable` 位级守卫）。 */
  dailyPrepSwap: 'daily-prep-swap',
} as const;

export type BeadsAdPlacement = (typeof BEADS_AD_PLACEMENTS)[keyof typeof BEADS_AD_PLACEMENTS];

/**
 * 位级广告可用守卫（WXG-T-1268 真机裁定 A「无死入口」单源）：
 * - 宿主显式声明无激励 API（`rewardedAdAvailable === false`）⇒ 不可用；
 * - 真小游戏宿主按位查 `capabilities.ads.isPlacementEnabled`（空 `adUnitId` ⇒ false）；
 * - 非小游戏宿主 / 能力未声明 ⇒ 放行（消费端 `?? true` 保 Node/Web 演示语义，既有判例同口径）。
 * 各入口的显隐与点击门共用本谓词 ⇒ 口径变更只动这里（原 `_materialTrialAdUsable` /
 * `trayExpand` / `powerup` / `clearDouble` 各自内联版收拢）。
 */
export function isPlacementAdUsable(
  services: GameServices | null | undefined,
  placement: string,
): boolean {
  if (!services) return true;
  if (services.rewardedAdAvailable === false) return false;
  return !(
    services.platform.isMiniGame &&
    services.capabilities?.ads &&
    !services.capabilities.ads.isPlacementEnabled(placement)
  );
}

/** 插屏位（§3.11 v2.16 温和自然断点，受 `INTERSTITIAL_*` 三闸频控）。 */
export const BEADS_INTERSTITIAL_PLACEMENTS = {
  naturalBreak: 'natural-break',
} as const;

export type BeadsInterstitialPlacement =
  (typeof BEADS_INTERSTITIAL_PLACEMENTS)[keyof typeof BEADS_INTERSTITIAL_PLACEMENTS];

/** 构建期注入的宿主原始配置（`globalThis.__WXGAME_PLATFORM_CONFIG__`，零敏感值入仓）。 */
export interface RawPlatformRuntimeConfig {
  readonly cloudEnvId?: string;
  readonly cloudGatewayFunction?: string;
  readonly adUnitIds?: Readonly<Record<string, string>>;
  readonly interstitialAdUnitIds?: Readonly<Record<string, string>>;
  /** `[WXG-T-1365]` 构建档位判据（release ⇒ `debugAllowed:false`，真机清档等 debug 腿零挂载）。 */
  readonly buildEnv?: {
    readonly mode?: string;
    readonly debugAllowed?: boolean;
  };
}

/** 白名单过滤：只收 `allowed` 内且值 trim 非空的字符串项；脏类型/原型链键安全忽略。 */
function filterPlacementIds(
  raw: Readonly<Record<string, string>> | undefined,
  allowed: readonly string[],
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  const keys = Object.keys(raw); // 仅自有可枚举键 ⇒ `__proto__`/`constructor` 注入不生效
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    if (allowed.indexOf(key) < 0) continue;
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim() !== '') {
      out[key] = value.trim();
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

/**
 * 纯函数：把构建期原始宿主配置解析为 `PlatformConfig`（`[WXG-T-1202]` TODO-CLD-03/AD-04）。
 * - `cloudEnvId` trim 非空才产出 `backend`（空 ⇒ 离线/本地降级，零报错）；
 * - 广告位仅收激励位 + 插屏位白名单键，无有效项 ⇒ 省略对应表；
 * - 全空输入 = 仅透传 `defaultShare`，零抛错。
 */
export function resolveBeadsPlatformConfig(
  raw?: RawPlatformRuntimeConfig | null,
  defaultShare?: { readonly title: string; readonly imageUrl: string },
): PlatformConfig {
  const config: {
    defaultShare?: { readonly title: string; readonly imageUrl: string };
    backend?: PlatformConfig['backend'];
    adUnitIds?: Record<string, string>;
    interstitialAdUnitIds?: Record<string, string>;
    buildEnv?: PlatformConfig['buildEnv'];
  } = {};
  if (defaultShare) {
    config.defaultShare = { title: defaultShare.title, imageUrl: defaultShare.imageUrl };
  }
  if (raw && typeof raw === 'object') {
    const rawEnv = raw.buildEnv;
    if (rawEnv && typeof rawEnv === 'object' && !Array.isArray(rawEnv)) {
      const modeRaw = (rawEnv as Record<string, unknown>)['mode'];
      const mode =
        modeRaw === 'dev' || modeRaw === 'staging' || modeRaw === 'release' ? modeRaw : undefined;
      const debugRaw = (rawEnv as Record<string, unknown>)['debugAllowed'];
      const debugAllowed = typeof debugRaw === 'boolean' ? debugRaw : undefined;
      if (mode !== undefined || debugAllowed !== undefined) {
        config.buildEnv = {
          ...(mode !== undefined ? { mode } : {}),
          ...(debugAllowed !== undefined ? { debugAllowed } : {}),
        };
      }
    }
    const envId = typeof raw.cloudEnvId === 'string' ? raw.cloudEnvId.trim() : '';
    if (envId) {
      const fn = typeof raw.cloudGatewayFunction === 'string' ? raw.cloudGatewayFunction.trim() : '';
      config.backend = { mode: 'wechat-cloud', envId, gatewayFunction: fn || 'game-gateway' };
    }
    const rewarded = filterPlacementIds(raw.adUnitIds, Object.values(BEADS_AD_PLACEMENTS));
    if (rewarded) config.adUnitIds = rewarded;
    const interstitial = filterPlacementIds(
      raw.interstitialAdUnitIds,
      Object.values(BEADS_INTERSTITIAL_PLACEMENTS),
    );
    if (interstitial) config.interstitialAdUnitIds = interstitial;
  }
  return config;
}
