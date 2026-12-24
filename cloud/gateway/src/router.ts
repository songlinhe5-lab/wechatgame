import { hasProgress, isProgressWipe, PROGRESS_GUARD_COLLECTION } from './progress-guard.js';
import { stableJsonHash } from './warm-cache.js';
import {
  GATEWAY_ERASABLE_COLLECTIONS,
  GATEWAY_MAX_BATCH_ITEMS,
  GATEWAY_MAX_DOC_BYTES,
  type BatchSaveItem,
  type BatchSaveItemResult,
  type BootSyncDocSpec,
  type BootSyncResponse,
} from './types.js';
import type {
  GatewayAnnouncement,
  GatewayExtensions,
  GatewayRequest,
  GatewayResponse,
  GatewayStore,
  GatewayUser,
  LedgerEntry,
  StoredDoc,
} from './types.js';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** UTF-8 字节长度（零分配逐码点扫描；代理对计 4，孤立代理位计 3）。 */
function utf8ByteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) {
      n += 1;
    } else if (c < 0x800) {
      n += 2;
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        n += 4;
        i += 1;
      } else {
        n += 3;
      }
    } else {
      n += 3;
    }
  }
  return n;
}

/** 文档 `data` 的 JSON 序列化 UTF-8 体积（`undefined` 按 `null` = 4 字节计）。 */
function jsonUtf8ByteSize(data: unknown): number {
  const json = JSON.stringify(data);
  return json === undefined ? 4 : utf8ByteLength(json);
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

  // `[WXG-T-1267]` WCA-04：冷启五合一聚合（session + 批量文档读 + 热缓存 config/公告 + 指纹裁剪）。
  if (req.action === 'boot.sync') {
    if (req.payload !== undefined && !isRecord(req.payload)) {
      return { ok: false, code: 'BAD_REQUEST', error: 'invalid boot.sync payload' };
    }
    const payload = (req.payload ?? {}) as Record<string, unknown>;
    const specs: BootSyncDocSpec[] = [];
    if (payload['docs'] !== undefined) {
      const rawDocs = payload['docs'];
      if (!Array.isArray(rawDocs) || rawDocs.length > GATEWAY_MAX_BATCH_ITEMS) {
        return { ok: false, code: 'BAD_REQUEST', error: `docs must be an array of <= ${GATEWAY_MAX_BATCH_ITEMS} items` };
      }
      for (let i = 0; i < rawDocs.length; i += 1) {
        const item = rawDocs[i];
        if (
          !isRecord(item) ||
          typeof item['collection'] !== 'string' ||
          (item['collection'] as string).length === 0 ||
          typeof item['key'] !== 'string' ||
          (item['key'] as string).length === 0
        ) {
          return { ok: false, code: 'BAD_REQUEST', error: 'each doc spec needs non-empty collection and key' };
        }
        specs.push({ collection: item['collection'] as string, key: item['key'] as string });
      }
    }
    const configHashIn = typeof payload['configHash'] === 'string' ? payload['configHash'] : undefined;
    const announcementsHashIn =
      typeof payload['announcementsHash'] === 'string' ? payload['announcementsHash'] : undefined;

    const warm = extensions?.warmCache;
    const configLeg: Promise<{ value: Readonly<Record<string, unknown>>; hash: string }> = warm
      ? warm
          .getOrLoad('config:global', nowMs, () => store.getConfig())
          .then((entry) => ({ value: entry.value as Readonly<Record<string, unknown>>, hash: entry.hash }))
      : store.getConfig().then((value) => ({ value, hash: stableJsonHash(value) }));
    const announcementsLeg: Promise<{ value: readonly GatewayAnnouncement[]; hash: string }> = warm
      ? warm
          .getOrLoad('announcements:list', nowMs, () => store.listAnnouncements())
          .then((entry) => ({ value: entry.value as readonly GatewayAnnouncement[], hash: entry.hash }))
      : store.listAnnouncements().then((value) => ({ value, hash: stableJsonHash(value) }));

    const [loadedDocs, configLeg_, announcementsLeg_] = await Promise.all([
      Promise.all(specs.map((spec) => store.loadDoc(user.uid, spec.collection, spec.key))),
      configLeg,
      announcementsLeg,
    ]);

    const docs: Record<string, StoredDoc<unknown> | null> = {};
    for (let i = 0; i < specs.length; i += 1) {
      docs[`${specs[i]!.collection}::${specs[i]!.key}`] = loadedDocs[i] ?? null;
    }

    const configNotModified = configHashIn !== undefined && configHashIn === configLeg_.hash;
    const announcementsNotModified =
      announcementsHashIn !== undefined && announcementsHashIn === announcementsLeg_.hash;

    const data: BootSyncResponse = {
      session: {
        uid: user.uid,
        channel: user.channel,
        token: user.token,
        serverTimeMs: nowMs,
        isGuest: user.isGuest,
      },
      serverTimeMs: nowMs,
      docs,
      configHash: configLeg_.hash,
      configNotModified,
      announcementsHash: announcementsLeg_.hash,
      announcementsNotModified,
      ...(configNotModified ? {} : { config: configLeg_.value }),
      ...(announcementsNotModified ? {} : { announcements: announcementsLeg_.value }),
    };
    return { ok: true, data };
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

  // `[WXG-T-1366]` 方案 B：受控擦除单文档（env flag 门 + 可擦除集合白名单，幂等）。
  if (req.action === 'doc.erase') {
    if (extensions?.allowDocErase !== true) {
      return { ok: false, code: 'FORBIDDEN', error: 'doc.erase disabled' };
    }
    if (!isRecord(req.payload)) {
      return { ok: false, code: 'BAD_REQUEST', error: 'invalid doc.erase payload' };
    }
    const collection = typeof req.payload['collection'] === 'string' ? req.payload['collection'] : '';
    const key = typeof req.payload['key'] === 'string' ? req.payload['key'] : '';
    if (!collection || !key) {
      return { ok: false, code: 'BAD_REQUEST', error: 'collection and key required' };
    }
    if (GATEWAY_ERASABLE_COLLECTIONS.indexOf(collection) < 0) {
      return { ok: false, code: 'FORBIDDEN', error: 'collection not erasable' };
    }
    if (typeof store.eraseDoc !== 'function') {
      return { ok: false, code: 'NOT_CONFIGURED', error: 'doc.erase unsupported by store' };
    }
    try {
      const erased = await store.eraseDoc(user.uid, collection, key);
      return { ok: true, data: { erased } };
    } catch (e) {
      return { ok: false, code: 'ERASE_FAILED', error: e instanceof Error ? e.message : String(e) };
    }
  }

  // 玩家主动「重置游戏」：已鉴权用户擦除自己的可擦除集合文档（幂等）。
  // 不受 `GATEWAY_ALLOW_DOC_ERASE` env flag 门控（该门只约束调试直连擦除）；仍受可擦除集合白名单约束。
  if (req.action === 'doc.reset') {
    if (!isRecord(req.payload)) {
      return { ok: false, code: 'BAD_REQUEST', error: 'invalid doc.reset payload' };
    }
    const collection = typeof req.payload['collection'] === 'string' ? req.payload['collection'] : '';
    const key = typeof req.payload['key'] === 'string' ? req.payload['key'] : '';
    if (!collection || !key) {
      return { ok: false, code: 'BAD_REQUEST', error: 'collection and key required' };
    }
    if (GATEWAY_ERASABLE_COLLECTIONS.indexOf(collection) < 0) {
      return { ok: false, code: 'FORBIDDEN', error: 'collection not erasable' };
    }
    if (typeof store.eraseDoc !== 'function') {
      return { ok: false, code: 'NOT_CONFIGURED', error: 'doc.reset unsupported by store' };
    }
    try {
      const erased = await store.eraseDoc(user.uid, collection, key);
      return { ok: true, data: { erased } };
    } catch (e) {
      return { ok: false, code: 'ERASE_FAILED', error: e instanceof Error ? e.message : String(e) };
    }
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
    // `[WXG-T-1267]` WCA-06：64 KB 包体硬拦（零触达 store）。
    if (jsonUtf8ByteSize(req.payload['data']) > GATEWAY_MAX_DOC_BYTES) {
      return { ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'document exceeds 64KB limit' };
    }
    // `[WXG-T-1366]` 方案 C：进度单调性硬校验（仅 incoming 无进度时才多读一次 existing）。
    if (
      extensions?.progressGuard === true &&
      collection === PROGRESS_GUARD_COLLECTION &&
      !hasProgress(req.payload['data'])
    ) {
      const existing = await store.loadDoc(user.uid, collection, key);
      if (existing && isProgressWipe(existing.data, req.payload['data'])) {
        return {
          ok: false,
          code: 'PROGRESS_REGRESSION',
          error: 'progress wipe rejected (existing has progress, incoming has none)',
        };
      }
    }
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
    // `[WXG-T-1267]` WCA-06：注入热缓存时经容器级 TTL 复用，否则直调 store。
    const warm = extensions?.warmCache;
    const config = warm
      ? (await warm.getOrLoad('config:global', nowMs, () => store.getConfig())).value
      : await store.getConfig();
    return { ok: true, data: config };
  }

  if (req.action === 'announcements.list') {
    const warm = extensions?.warmCache;
    const list = warm
      ? (await warm.getOrLoad('announcements:list', nowMs, () => store.listAnnouncements())).value
      : await store.listAnnouncements();
    return { ok: true, data: list };
  }

  // `[WXG-T-1267]` WCA-05：批量双文档提交（整批 64 KB 预检零半写入 + 逐项 CAS 按原序汇总）。
  if (req.action === 'doc.batchSave') {
    if (!isRecord(req.payload) || !Array.isArray(req.payload['items'])) {
      return { ok: false, code: 'BAD_REQUEST', error: 'items must be a non-empty array' };
    }
    const rawItems = req.payload['items'] as unknown[];
    if (rawItems.length < 1 || rawItems.length > GATEWAY_MAX_BATCH_ITEMS) {
      return {
        ok: false,
        code: 'BAD_REQUEST',
        error: `items length must be 1..${GATEWAY_MAX_BATCH_ITEMS}`,
      };
    }
    const items: BatchSaveItem[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const item = rawItems[i];
      if (
        !isRecord(item) ||
        typeof item['collection'] !== 'string' ||
        (item['collection'] as string).length === 0 ||
        typeof item['key'] !== 'string' ||
        (item['key'] as string).length === 0 ||
        !('data' in item)
      ) {
        return {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'each item needs non-empty collection, key and data',
        };
      }
      items.push({
        collection: item['collection'] as string,
        key: item['key'] as string,
        data: item['data'],
        expectedRevision:
          typeof item['expectedRevision'] === 'string' ? item['expectedRevision'] : undefined,
      });
    }
    // 整批预检：任一项超 64 KB ⇒ 立即整批拒绝，零半写入。
    for (let i = 0; i < items.length; i += 1) {
      if (jsonUtf8ByteSize(items[i]!.data) > GATEWAY_MAX_DOC_BYTES) {
        return { ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'document exceeds 64KB limit' };
      }
    }
    // `[WXG-T-1366]` 方案 C：整批进度单调性预检（命中即整批拒绝，零半写入）。
    if (extensions?.progressGuard === true) {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]!;
        if (item.collection !== PROGRESS_GUARD_COLLECTION || hasProgress(item.data)) continue;
        const existing = await store.loadDoc(user.uid, item.collection, item.key);
        if (existing && isProgressWipe(existing.data, item.data)) {
          return {
            ok: false,
            code: 'PROGRESS_REGRESSION',
            error: 'progress wipe rejected (existing has progress, incoming has none)',
          };
        }
      }
    }
    const results: BatchSaveItemResult[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      const saved = await store.saveDoc(
        user.uid,
        item.collection,
        item.key,
        item.data,
        item.expectedRevision,
        nowMs,
      );
      results.push({
        collection: item.collection,
        key: item.key,
        ok: saved.ok,
        ...(saved.revision !== undefined ? { revision: saved.revision } : {}),
        ...(saved.conflict !== undefined ? { conflict: saved.conflict } : {}),
        ...(saved.serverDoc !== undefined ? { serverDoc: saved.serverDoc } : {}),
        ...(saved.error !== undefined ? { error: saved.error } : {}),
      });
    }
    return { ok: true, data: { results } };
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
