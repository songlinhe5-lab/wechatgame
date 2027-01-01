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

import type { PlatformConfig } from '../core/ports/index.js';
import type { Platform } from './platform.js';
import { NodePlatform } from './node.js';
import { WebPlatform } from './web.js';
import { WeappPlatform, isWeapp } from './weapp.js';
import { MiniGamePlatform } from './minigame/minigame-platform.js';
import { DouyinMiniGameDriver, isDouyin } from './minigame/drivers/douyin.js';

export * from './platform.js';
export { SynthAudioBackend } from './audio-synth.js';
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
} from './audio-synth.js';
export { MockRewardedAdProvider, NoopRewardedAdProvider } from './rewarded-ad.js';
export type { MockAdOutcome } from './rewarded-ad.js';
export { NodePlatform } from './node.js';
export { WebPlatform } from './web.js';
export { WeappPlatform, WeappStorage, WxgRewardedAdProvider, isWeapp, subpackageNamesOf } from './weapp.js';
export { MiniGamePlatform } from './minigame/minigame-platform.js';
export { MiniGameBannerAdPort, NoopBannerAdPort } from './minigame/banner-ad.js';
export type { BannerAdPort } from './minigame/banner-ad.js';
export { WeappOpenDataProviderImpl } from './minigame/weapp-open-data.js';
export type {
  WeappOpenDataProvider,
  WxOpenDataContext,
} from './minigame/weapp-open-data.js';
export type {
  MiniGameDriver,
  RawBannerAdInstance,
  RawBannerAdResizeEvent,
  RawBannerAdStyle,
  RawMemoryMetrics,
  RawWindowMetrics,
} from './minigame/driver.js';
export { WechatMiniGameDriver } from './minigame/drivers/wechat.js';
export type {
  WxApi,
  WxCloudApi,
  WxCloudDatabase,
  WxCloudDatabaseCollection,
  WxSetUserCloudStorageOptions,
} from './minigame/drivers/wechat.js';
export { DouyinMiniGameDriver, isDouyin } from './minigame/drivers/douyin.js';
export type {
  TtApi,
  TtCloudContainerOptions,
  TtCloudContainerResponse,
  TtCloudInstance,
  TtCreateCloudOptions,
} from './minigame/drivers/douyin.js';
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
} from './cloud/index.js';
export { WechatCloudExtension, type WechatTempFileUrl } from './minigame/extensions/wechat-cloud-ext.js';
export { DouyinCloudExtension } from './minigame/extensions/douyin-cloud-ext.js';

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
