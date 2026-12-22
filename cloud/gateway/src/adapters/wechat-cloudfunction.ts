/**
 * Thin WeChat CloudBase Cloud Function adapter (`game-gateway/index.js`).
 * Extracts verified `OPENID` from `wx-server-sdk` context and forwards to `handleGatewayRequest`.
 */

import { handleGatewayRequest } from '../router.js';
import type { GatewayWarmCache } from '../warm-cache.js';
import type {
  GatewayResponse,
  GatewayStore,
  GatewayUser,
  WechatMsgSecChecker,
} from '../types.js';

export interface WechatCloudFunctionDeps {
  readonly store: GatewayStore;
  readonly getOpenId: () => string | null;
  readonly clock?: () => number;
  /** `[WXG-T-1264]` TODO-CLD-06：内容安全校验注入位（缺失 ⇒ 路由返回 NOT_CONFIGURED）。 */
  readonly checkWechatContentSecurity?: WechatMsgSecChecker;
  /** `[WXG-T-1267]` WCA-06：容器级热缓存注入位（透传给 `handleGatewayRequest`）。 */
  readonly warmCache?: GatewayWarmCache;
  /** `[WXG-T-1366]` 方案 B：`doc.erase` 环境开关（缺省关）。 */
  readonly allowDocErase?: boolean;
  /** `[WXG-T-1366]` 方案 C：进度单调性硬校验开关（生产入口默认开）。 */
  readonly progressGuard?: boolean;
}

export interface WechatCloudFunctionEvent {
  readonly action?: string;
  readonly payload?: unknown;
}

export async function handleWechatCloudFunction(
  event: WechatCloudFunctionEvent,
  deps: WechatCloudFunctionDeps,
): Promise<GatewayResponse> {
  const openId = deps.getOpenId();
  const user: GatewayUser | null = openId
    ? {
        uid: `wx:${openId}`,
        channel: 'wechat',
        isGuest: false,
      }
    : null;

  return handleGatewayRequest(
    {
      action: typeof event?.action === 'string' ? event.action : '',
      payload: event?.payload,
    },
    user,
    deps.store,
    deps.clock,
    {
      checkWechatContentSecurity: deps.checkWechatContentSecurity,
      warmCache: deps.warmCache,
      allowDocErase: deps.allowDocErase,
      progressGuard: deps.progressGuard,
    },
  );
}
