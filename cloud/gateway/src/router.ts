import type {
  GatewayRequest,
  GatewayResponse,
  GatewayStore,
  GatewayUser,
  LedgerEntry,
} from './types.js';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Pure TypeScript RPC router shared by WeChat CloudBase, Douyin CloudRun, and Node HTTP.
 */
export async function handleGatewayRequest(
  req: GatewayRequest,
  user: GatewayUser | null,
  store: GatewayStore,
  clock: () => number = () => Date.now(),
): Promise<GatewayResponse> {
  const nowMs = clock();

  if (req.action === 'time') {
    return { ok: true, data: { serverTimeMs: nowMs } };
  }

  if (!user) {
    return { ok: false, code: 'UNAUTHORIZED', error: 'authentication required' };
  }

  if (req.action === 'session') {
    return {
      ok: true,
      data: {
        uid: user.uid,
        channel: user.channel,
        token: user.token,
        serverTimeMs: nowMs,
        isGuest: user.isGuest,
      },
    };
  }

  if (req.action === 'doc.load') {
    if (!isRecord(req.payload)) {
      return { ok: false, code: 'BAD_REQUEST', error: 'invalid doc.load payload' };
    }
    const collection = typeof req.payload['collection'] === 'string' ? req.payload['collection'] : '';
    const key = typeof req.payload['key'] === 'string' ? req.payload['key'] : '';
    if (!collection || !key) {
      return { ok: false, code: 'BAD_REQUEST', error: 'collection and key required' };
    }
    const doc = await store.loadDoc(user.uid, collection, key);
    return { ok: true, data: doc };
  }

  if (req.action === 'doc.save') {
    if (!isRecord(req.payload)) {
      return { ok: false, code: 'BAD_REQUEST', error: 'invalid doc.save payload' };
    }
    const collection = typeof req.payload['collection'] === 'string' ? req.payload['collection'] : '';
    const key = typeof req.payload['key'] === 'string' ? req.payload['key'] : '';
    if (!collection || !key || !('data' in req.payload)) {
      return { ok: false, code: 'BAD_REQUEST', error: 'collection, key, and data required' };
    }
    const expectedRevision =
      typeof req.payload['expectedRevision'] === 'string'
        ? req.payload['expectedRevision']
        : undefined;
    const saved = await store.saveDoc(
      user.uid,
      collection,
      key,
      req.payload['data'],
      expectedRevision,
      nowMs,
    );
    if (!saved.ok) {
      return {
        ok: false,
        code: saved.conflict ? 'CONFLICT' : 'SAVE_FAILED',
        conflict: saved.conflict,
        serverDoc: saved.serverDoc,
        error: saved.error,
      };
    }
    return { ok: true, revision: saved.revision, data: { revision: saved.revision } };
  }

  if (req.action === 'config.get') {
    const config = await store.getConfig();
    return { ok: true, data: config };
  }

  if (req.action === 'announcements.list') {
    const list = await store.listAnnouncements();
    return { ok: true, data: list };
  }

  if (req.action === 'ledger.commit') {
    if (!isRecord(req.payload) || typeof req.payload['idempotencyKey'] !== 'string') {
      return { ok: false, code: 'BAD_REQUEST', error: 'idempotencyKey required' };
    }
    const entry: LedgerEntry = {
      idempotencyKey: req.payload['idempotencyKey'],
      deltaCoins:
        typeof req.payload['deltaCoins'] === 'number' ? req.payload['deltaCoins'] : undefined,
      deltaStamina:
        typeof req.payload['deltaStamina'] === 'number' ? req.payload['deltaStamina'] : undefined,
      unlockSkinId:
        typeof req.payload['unlockSkinId'] === 'string' ? req.payload['unlockSkinId'] : undefined,
      unlockBeadStyleId:
        typeof req.payload['unlockBeadStyleId'] === 'string'
          ? req.payload['unlockBeadStyleId']
          : undefined,
      reason: typeof req.payload['reason'] === 'string' ? req.payload['reason'] : undefined,
    };
    const result = await store.commitLedger(user.uid, entry, nowMs);
    return result.ok
      ? { ok: true, data: result }
      : { ok: false, code: 'LEDGER_REJECTED', error: result.error, data: result };
  }

  return { ok: false, code: 'UNKNOWN_ACTION', error: `unknown action: ${req.action}` };
}
