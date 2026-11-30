/**
 * Cloud port factory and differentiated provider barrel.
 */

import {
  NullCloudPort,
  type BackendMode,
  type CloudPort,
  type PlatformChannel,
  type PlatformConfig,
} from '../../core/ports/index.js';
import type { TtApi } from '../minigame/drivers/douyin.js';
import type { WxApi } from '../minigame/drivers/wechat.js';
import { DouyinCloudProvider } from './douyin-cloud-provider.js';
import { PrivateHttpBackendProvider, type HttpPostFn } from './http-backend-provider.js';
import { WechatCloudBaseProvider } from './wechat-cloud-provider.js';

export { WechatCloudBaseProvider, type WechatCloudProviderOptions } from './wechat-cloud-provider.js';
export { DouyinCloudProvider, type DouyinCloudProviderOptions } from './douyin-cloud-provider.js';
export {
  PrivateHttpBackendProvider,
  type HttpPostFn,
  type PrivateHttpBackendOptions,
} from './http-backend-provider.js';

export interface CloudPortFactoryDeps {
  readonly channel: PlatformChannel;
  readonly rawHostApi?: unknown;
  readonly login?: () => Promise<string | null>;
  readonly httpPost?: HttpPostFn;
  readonly clock?: () => number;
}

/**
 * Instantiate the configured {@link CloudPort} for the active host channel.
 * Falls back cleanly to {@link NullCloudPort} when unconfigured or host APIs are missing.
 */
export function createCloudPortFromConfig(
  config: PlatformConfig | undefined,
  deps: CloudPortFactoryDeps,
): CloudPort {
  const backend = config?.backend;
  const legacyWechatEnvId = config?.cloudEnvId;
  const effectiveMode: BackendMode =
    backend?.mode ?? (legacyWechatEnvId && deps.channel === 'wechat' ? 'wechat-cloud' : 'local');

  if (effectiveMode === 'local') {
    return new NullCloudPort();
  }

  if (effectiveMode === 'wechat-cloud') {
    const wx = deps.rawHostApi as WxApi | undefined;
    if (!wx?.cloud) return new NullCloudPort();
    const provider = new WechatCloudBaseProvider({
      cloud: wx.cloud,
      envId: backend?.envId ?? legacyWechatEnvId,
      gatewayFunction: backend?.gatewayFunction,
      directDb: backend?.directDb,
      clock: deps.clock,
    });
    return provider.isAvailable() ? provider : new NullCloudPort();
  }

  if (effectiveMode === 'douyin-cloud') {
    const tt = deps.rawHostApi as TtApi | undefined;
    if (
      typeof tt?.createCloud !== 'function' ||
      !backend?.envId ||
      !backend?.serviceId
    ) {
      return new NullCloudPort();
    }
    const provider = new DouyinCloudProvider({
      createCloud: (opts) => tt.createCloud!(opts),
      envId: backend.envId,
      serviceId: backend.serviceId,
      clock: deps.clock,
    });
    return provider.isAvailable() ? provider : new NullCloudPort();
  }

  if (effectiveMode === 'http') {
    if (!backend?.endpoint || !deps.httpPost) {
      return new NullCloudPort();
    }
    return new PrivateHttpBackendProvider({
      endpoint: backend.endpoint,
      channel: deps.channel,
      httpPost: deps.httpPost,
      getLoginCode: deps.login,
      headers: backend.headers,
      clock: deps.clock,
    });
  }

  return new NullCloudPort();
}
