import type {
  GatewayExtensions,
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
  extensions?: GatewayExtensions,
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

  // `[WXG-T-1264]` TODO-CLD-06：微信内容安全（msgSecCheck v2），仅微信渠道、鉴权之后。
  if (req.action === 'wechat.msgSecCheck') {
    if (user.channel !== 'wechat') {
      return { ok: false, code: 'FORBIDDEN', error: 'wechat channel required' };
    }
    if (
      !isRecord(req.payload) ||
      typeof req.payload['content'] !== 'string' ||
      (req.payload['content'] as string).trim().length === 0 ||
      (req.payload['content'] as string).length > 2500
    ) {
      return { ok: false, code: 'BAD_REQUEST', error: 'content must be a non-empty string (<= 2500 chars)' };
    }
    const content = req.payload['content'] as string;
    let scene = 2;
    if (req.payload['scene'] !== undefined) {
      const raw = req.payload['scene'];
      if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > 4) {
        return { ok: false, code: 'BAD_REQUEST', error: 'invalid scene (expected 1..4)' };
      }
      scene = raw;
    }
    const checker = extensions?.checkWechatContentSecurity;
    if (!checker) {
      return { ok: false, code: 'NOT_CONFIGURED', error: 'wechat.msgSecCheck checker not configured' };
    }
    const openId = user.uid.startsWith('wx:') ? user.uid.slice(3) : user.uid;
    if (!openId) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'invalid wechat openid' };
    }
    try {
      const res = await checker({ openId, content, scene });
      return {
        ok: true,
        data: {
          pass: Boolean(res.pass),
          ...(res.label !== undefined ? { label: res.label } : {}),
          ...(res.suggest !== undefined ? { suggest: res.suggest } : {}),
        },
      };
    } catch (e) {
      return { ok: false, code: 'SEC_CHECK_FAILED', error: e instanceof Error ? e.message : String(e) };
    }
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
