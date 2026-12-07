/**
 * 微信云函数 `game-gateway` 生产入口（`exports.main`）。
 *
 * - `createWechatMain(deps)`：纯依赖注入工厂（假 `getOpenId` / 假 store 即可单测）；
 * - `main(event, context)`：云函数运行时入口，**运行期惰性** `require('wx-server-sdk')`
 *   初始化 `cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })` 并委派 `createWechatMain`。
 *   esbuild 打包为 CJS 单文件后由微信云函数运行时提供 `require`。
 */

import {
  handleWechatCloudFunction,
  type WechatCloudFunctionEvent,
} from './adapters/wechat-cloudfunction.js';
import { WechatCloudDbStore, type WechatCloudDatabaseLike } from './stores/wechat-clouddb-store.js';
import type { GatewayResponse, GatewayStore } from './types.js';

export type { WechatCloudFunctionEvent };

export interface WechatMainDeps {
  readonly getOpenId: () => string | null;
  readonly store: GatewayStore;
  readonly clock?: () => number;
}

export function createWechatMain(
  deps: WechatMainDeps,
): (event: WechatCloudFunctionEvent) => Promise<GatewayResponse> {
  return (event: WechatCloudFunctionEvent): Promise<GatewayResponse> =>
    handleWechatCloudFunction(event, deps);
}

/** 本入口用到的 `wx-server-sdk` 最小面。 */
interface WxServerSdkLike {
  init(options: { env: string }): void;
  DYNAMIC_CURRENT_ENV: string;
  database(): WechatCloudDatabaseLike;
  getWXContext(): { OPENID?: string | null };
}

let cachedMain: ((event: WechatCloudFunctionEvent) => Promise<GatewayResponse>) | null = null;

function buildRuntimeMain(): (event: WechatCloudFunctionEvent) => Promise<GatewayResponse> {
  if (typeof require !== 'function') {
    throw new Error('wx-server-sdk unavailable: require() missing (not a cloud-function runtime)');
  }
  const sdk = require('wx-server-sdk') as WxServerSdkLike;
  sdk.init({ env: sdk.DYNAMIC_CURRENT_ENV });
  return createWechatMain({
    getOpenId: () => sdk.getWXContext()?.OPENID ?? null,
    store: new WechatCloudDbStore(sdk.database()),
  });
}

export async function main(
  event: WechatCloudFunctionEvent,
  _context?: unknown,
): Promise<GatewayResponse> {
  if (!cachedMain) cachedMain = buildRuntimeMain();
  return cachedMain(event);
}
