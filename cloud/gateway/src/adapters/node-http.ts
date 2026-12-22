/**
 * Thin private Node HTTP adapter for self-hosted backends (JWT/token auth + `/rpc/<action>`).
 */

import { handleGatewayRequest } from '../router.js';
import type {
  GatewayChannel,
  GatewayExtensions,
  GatewayResponse,
  GatewayStore,
  GatewayUser,
} from '../types.js';

export interface NodeHttpRpcRequest {
  readonly path: string;
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body: unknown;
}

export interface NodeAuthVerifier {
  exchangeLogin(channel: GatewayChannel, code: string | null): Promise<GatewayUser | null>;
  verifyBearerToken(token: string): Promise<GatewayUser | null>;
}

export async function handleNodeHttpRpc(
  req: NodeHttpRpcRequest,
  store: GatewayStore,
  auth: NodeAuthVerifier,
  clock?: () => number,
  extensions?: GatewayExtensions,
): Promise<GatewayResponse> {
  const cleanPath = (req.path.split('?')[0] ?? '').replace(/^\/rpc\//, '');

  if (cleanPath === 'session') {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      channel?: GatewayChannel;
      code?: string | null;
    };
    const user = await auth.exchangeLogin(body.channel ?? 'unknown', body.code ?? null);
    return handleGatewayRequest({ action: 'session', payload: req.body }, user, store, clock, extensions);
  }

  const authHeader = req.headers['authorization'] ?? req.headers['Authorization'] ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const user = token ? await auth.verifyBearerToken(token) : null;

  return handleGatewayRequest({ action: cleanPath, payload: req.body }, user, store, clock, extensions);
}
