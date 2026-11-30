/**
 * Thin Douyin CloudRun HTTP container adapter.
 * Reads Douyin-injected `x-tt-openid` header and dispatches `/rpc/<action>` to `handleGatewayRequest`.
 */

import { handleGatewayRequest } from '../router.js';
import type { GatewayResponse, GatewayStore, GatewayUser } from '../types.js';

export interface DouyinHttpRequest {
  readonly path: string;
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body: unknown;
}

export function extractActionFromRpcPath(path: string, prefix = '/rpc'): string {
  const cleanPrefix = prefix.replace(/\/+$/, '');
  const cleanPath = path.split('?')[0] ?? '';
  if (!cleanPath.startsWith(`${cleanPrefix}/`)) return '';
  return cleanPath.slice(cleanPrefix.length + 1);
}

export async function handleDouyinContainerRequest(
  req: DouyinHttpRequest,
  store: GatewayStore,
  clock?: () => number,
): Promise<GatewayResponse> {
  const openId = req.headers['x-tt-openid'] ?? req.headers['X-TT-OPENID'];
  const user: GatewayUser | null =
    typeof openId === 'string' && openId.length > 0
      ? {
          uid: `tt:${openId}`,
          channel: 'douyin',
          isGuest: false,
        }
      : null;

  return handleGatewayRequest(
    {
      action: extractActionFromRpcPath(req.path),
      payload: req.body,
    },
    user,
    store,
    clock,
  );
}
