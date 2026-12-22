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
import {
  DEFAULT_WARM_CACHE_TTL_MS,
  GatewayWarmCache,
} from './warm-cache.js';
import type { GatewayResponse, GatewayStore, WechatMsgSecChecker } from './types.js';

export type { WechatCloudFunctionEvent };

export interface WechatMainDeps {
  readonly getOpenId: () => string | null;
  readonly store: GatewayStore;
  readonly clock?: () => number;
  /** `[WXG-T-1264]` TODO-CLD-06：内容安全校验注入位（生产入口由 `createWxSdkMsgSecChecker` 提供）。 */
  readonly checkWechatContentSecurity?: WechatMsgSecChecker;
  /** `[WXG-T-1267]` WCA-06：热缓存注入位（生产入口由容器级单例提供；缺省 ⇒ 不启用热缓存）。 */
  readonly warmCache?: GatewayWarmCache;
  /** `[WXG-T-1366]` 方案 B：`doc.erase` 环境开关（`GATEWAY_ALLOW_DOC_ERASE=1`）。 */
  readonly allowDocErase?: boolean;
  /** `[WXG-T-1366]` 方案 C：进度单调性硬校验（生产入口默认开，`GATEWAY_PROGRESS_GUARD=0` 关）。 */
  readonly progressGuard?: boolean;
}

/** `[WXG-T-1366]` 云函数运行时环境变量判据（纯函数，可单测）。 */
export interface GatewayRuntimeFlags {
  readonly allowDocErase: boolean;
  readonly progressGuard: boolean;
}

/**
 * 解析网关运行时开关：
 * - `GATEWAY_ALLOW_DOC_ERASE`：`1`/`true` 才开启 `doc.erase`（缺省关，配一次控制台变量即可临时开）；
 * - `GATEWAY_PROGRESS_GUARD`：缺省**开**（prod 永拒进度覆写清零），仅显式 `0`/`false` 关闭。
 */
export function resolveGatewayRuntimeFlags(
  env: Readonly<Record<string, string | undefined>>,
): GatewayRuntimeFlags {
  const erase = (env['GATEWAY_ALLOW_DOC_ERASE'] ?? '').trim().toLowerCase();
  const guard = (env['GATEWAY_PROGRESS_GUARD'] ?? '').trim().toLowerCase();
  return {
    allowDocErase: erase === '1' || erase === 'true',
    progressGuard: guard !== '0' && guard !== 'false',
  };
}

export function createWechatMain(
  deps: WechatMainDeps,
): (event: WechatCloudFunctionEvent) => Promise<GatewayResponse> {
  return (event: WechatCloudFunctionEvent): Promise<GatewayResponse> =>
    handleWechatCloudFunction(event, deps);
}

/** `createWxSdkMsgSecChecker` 消费的最小 SDK 面（`openapi.security.msgSecCheck` v2）。 */
interface MsgSecCheckSdkLike {
  openapi?: {
    security?: {
      msgSecCheck?: (opts: {
        openid: string;
        scene: number;
        version: 2;
        content: string;
      }) => Promise<{ errCode?: number; result?: { suggest?: string; label?: number } }>;
    };
  };
}

/** 本入口用到的 `wx-server-sdk` 最小面。 */
interface WxServerSdkLike extends MsgSecCheckSdkLike {
  init(options: { env: string }): void;
  DYNAMIC_CURRENT_ENV: string;
  database(): WechatCloudDatabaseLike;
  getWXContext(): { OPENID?: string | null };
}

/**
 * `[WXG-T-1264]` TODO-CLD-06：把 `wx-server-sdk` 的 `openapi.security.msgSecCheck`（v2 协议）
 * 包装成网关 `WechatMsgSecChecker`。能力缺失 / 非零 `errCode` / 非 `pass` 判定一律 fail-closed。
 */
export function createWxSdkMsgSecChecker(sdk: MsgSecCheckSdkLike): WechatMsgSecChecker {
  return async (input) => {
    const security = sdk?.openapi?.security;
    const msgSecCheck = security?.msgSecCheck;
    if (typeof msgSecCheck !== 'function') {
      return { pass: false, error: 'openapi.security.msgSecCheck unavailable' };
    }
    const res = await msgSecCheck.call(security, {
      openid: input.openId,
      scene: input.scene,
      version: 2,
      content: input.content,
    });
    const suggest = res?.result?.suggest;
    const label = typeof res?.result?.label === 'number' ? res.result.label : undefined;
    if ((res?.errCode ?? 0) === 0 && suggest === 'pass') {
      return { pass: true, suggest: 'pass', ...(label !== undefined ? { label } : {}) };
    }
    return {
      pass: false,
      ...(suggest === 'review' || suggest === 'risky' ? { suggest } : {}),
      ...(label !== undefined ? { label } : {}),
    };
  };
}

let cachedMain: ((event: WechatCloudFunctionEvent) => Promise<GatewayResponse>) | null = null;

/** `[WXG-T-1267]` WCA-06：容器级热缓存单例（同一云函数容器热启动间复用，TTL 120s）。 */
let containerWarmCache: GatewayWarmCache | null = null;

function getContainerWarmCache(): GatewayWarmCache {
  if (!containerWarmCache) {
    containerWarmCache = new GatewayWarmCache({ ttlMs: DEFAULT_WARM_CACHE_TTL_MS });
  }
  return containerWarmCache;
}

function buildRuntimeMain(): (event: WechatCloudFunctionEvent) => Promise<GatewayResponse> {
  if (typeof require !== 'function') {
    throw new Error('wx-server-sdk unavailable: require() missing (not a cloud-function runtime)');
  }
  const sdk = require('wx-server-sdk') as WxServerSdkLike;
  sdk.init({ env: sdk.DYNAMIC_CURRENT_ENV });
  const flags = resolveGatewayRuntimeFlags(process.env);
  return createWechatMain({
    getOpenId: () => sdk.getWXContext()?.OPENID ?? null,
    store: new WechatCloudDbStore(sdk.database()),
    checkWechatContentSecurity: createWxSdkMsgSecChecker(sdk),
    warmCache: getContainerWarmCache(),
    allowDocErase: flags.allowDocErase,
    progressGuard: flags.progressGuard,
  });
}

export async function main(
  event: WechatCloudFunctionEvent,
  _context?: unknown,
): Promise<GatewayResponse> {
  if (!cachedMain) cachedMain = buildRuntimeMain();
  return cachedMain(event);
}
