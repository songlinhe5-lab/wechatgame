/**
 * Platform entry point and auto-detection.
 *
 * Resolution order:
 *   1. Explicit `config.channelOverride`
 *   2. `tt` global present → Douyin mini-game (`MiniGamePlatform + DouyinMiniGameDriver`)
 *   3. `wx` global present → WeChat mini-game (`WeappPlatform`)
 *   4. `window`/`document` present → browser (`WebPlatform`)
 *   5. otherwise → Node (tests/CI)
 */

import type { PlatformConfig } from '../core/ports/index';
import type { Platform } from './platform';
import { NodePlatform } from './node';
import { WebPlatform } from './web';
import { WeappPlatform, isWeapp } from './weapp';
import { MiniGamePlatform } from './minigame/minigame-platform';
import { DouyinMiniGameDriver, isDouyin } from './minigame/drivers/douyin';

export * from './platform';
export { SynthAudioBackend } from './audio-synth';
export type {
  SynthBuffer,
  SynthBufferSource,
  SynthContext,
  SynthInnerAudio,
  SynthFilter,
  SynthGain,
  SynthHost,
  SynthNode,
  SynthParam,
} from './audio-synth';
export { MockRewardedAdProvider, NoopRewardedAdProvider } from './rewarded-ad';
export type { MockAdOutcome } from './rewarded-ad';
export { NodePlatform } from './node';
export { WebPlatform } from './web';
export { WeappPlatform, WeappStorage, WxgRewardedAdProvider, isWeapp, subpackageNamesOf } from './weapp';
export { MiniGamePlatform } from './minigame/minigame-platform';
export { MiniGameBannerAdPort, NoopBannerAdPort } from './minigame/banner-ad';
export type { BannerAdPort } from './minigame/banner-ad';
export { WeappOpenDataProviderImpl } from './minigame/weapp-open-data';
export type {
  WeappOpenDataProvider,
  WxOpenDataContext,
} from './minigame/weapp-open-data';
export type {
  MiniGameDriver,
  RawBannerAdInstance,
  RawBannerAdResizeEvent,
  RawBannerAdStyle,
  RawMemoryMetrics,
  RawWindowMetrics,
} from './minigame/driver';
export { WechatMiniGameDriver } from './minigame/drivers/wechat';
export type {
  WxApi,
  WxCloudApi,
  WxCloudDatabase,
  WxCloudDatabaseCollection,
  WxSetUserCloudStorageOptions,
} from './minigame/drivers/wechat';
export { DouyinMiniGameDriver, isDouyin } from './minigame/drivers/douyin';
export type {
  TtApi,
  TtCloudContainerOptions,
  TtCloudContainerResponse,
  TtCloudInstance,
  TtCreateCloudOptions,
} from './minigame/drivers/douyin';
export {
  WechatCloudBaseProvider,
  DouyinCloudProvider,
  PrivateHttpBackendProvider,
  createCloudPortFromConfig,
  type CloudPortFactoryDeps,
  type DouyinCloudProviderOptions,
  type HttpPostFn,
  type PrivateHttpBackendOptions,
  type WechatCloudProviderOptions,
} from './cloud/index';
export { WechatCloudExtension, type WechatTempFileUrl } from './minigame/extensions/wechat-cloud-ext';
export { DouyinCloudExtension } from './minigame/extensions/douyin-cloud-ext';

/** True when a DOM is available. */
export function isBrowser(): boolean {
  const g = globalThis as unknown as { window?: unknown; document?: unknown };
  return typeof g.window !== 'undefined' && typeof g.document !== 'undefined';
}

/** Pick the right platform implementation for the current host. */
export function detectPlatform(config?: PlatformConfig): Platform {
  const override = config?.channelOverride;
  if (override === 'douyin') return new MiniGamePlatform(new DouyinMiniGameDriver(), config);
  if (override === 'wechat') return new WeappPlatform(undefined, config);
  if (override === 'web') return new WebPlatform(config);
  if (override === 'node') return new NodePlatform(undefined, config);

  if (isDouyin()) return new MiniGamePlatform(new DouyinMiniGameDriver(), config);
  if (isWeapp()) return new WeappPlatform(undefined, config);
  if (isBrowser()) return new WebPlatform(config);
  return new NodePlatform(undefined, config);
}
