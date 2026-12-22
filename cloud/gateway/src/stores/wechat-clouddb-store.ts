import type {
  GatewayAnnouncement,
  GatewayStore,
  LedgerEntry,
  LedgerResult,
  SaveDocResultEnvelope,
  StoredDoc,
} from '../types.js';

/**
 * 最小结构抽象：只描述本 store 真正用到的 `wx-server-sdk` database 表面，
 * 单测注入假件即可，⛔ 不要求安装 `wx-server-sdk`（纯 Node 可测）。
 * 协议口径对齐真实 SDK（`T-Fix-01`）：`doc().set/update` 入参必为 `{ data }` 外壳；
 * `doc().get()` 缺文档 reject ⇒ 本 store 单文档读取一律走 `where({ _id })`（主键索引、
 * 缺文档返回 `{ data: [] }` 零抛错）。
 */
export interface WechatCloudGetResult {
  readonly data: readonly Record<string, unknown>[];
}

export interface WechatCloudDocHandleLike {
  get(): Promise<{ readonly data?: Record<string, unknown> }>;
  set(options: { readonly data: Record<string, unknown> }): Promise<unknown>;
  update(options: { readonly data: Record<string, unknown> }): Promise<unknown>;
  /** `[WXG-T-1366]` 方案 B：`doc.erase` 删除单文档。 */
  remove?(): Promise<unknown>;
}

export interface WechatCloudQueryHandleLike {
  get(): Promise<WechatCloudGetResult>;
  add(options: { readonly data: Record<string, unknown> }): Promise<unknown>;
}

export interface WechatCloudCollectionLike {
  doc(id: string): WechatCloudDocHandleLike;
  where(cond: Record<string, unknown>): WechatCloudQueryHandleLike;
  get(): Promise<WechatCloudGetResult>;
}

export interface WechatCloudDatabaseLike {
  collection(name: string): WechatCloudCollectionLike;
}

/** 业务集合名 → 云库物理集合名（`player_progress→saves`、`player_meta→meta`，其余同名）。 */
export interface WechatCloudCollectionMap {
  readonly player_progress: string;
  readonly player_meta: string;
  readonly config: string;
  readonly announcements: string;
  readonly ledger: string;
}

const DEFAULT_COLLECTIONS: WechatCloudCollectionMap = {
  player_progress: 'saves',
  player_meta: 'meta',
  config: 'config',
  announcements: 'announcements',
  ledger: 'ledger',
};

/** 与 `MemoryGatewayStore` 同口径的默认新号余额（未 seed 账户）。 */
const DEFAULT_STAMINA = 8;

function asString(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** 确定性单调递增整数串 revision：新档 = `1`，否则 = 现存数值 + 1。 */
function nextRevision(existingRevision: string | undefined): string {
  const base = Number(existingRevision);
  const n = Number.isFinite(base) && base >= 1 ? Math.floor(base) : 0;
  return String(n + 1);
}

function mergeUnlockList(existing: unknown, add: string | undefined): string[] {
  const list: string[] = [];
  if (Array.isArray(existing)) {
    for (const v of existing) {
      if (typeof v === 'string' && v && list.indexOf(v) < 0) list.push(v);
    }
  }
  if (add && list.indexOf(add) < 0) list.push(add);
  return list;
}

/**
 * 微信云数据库（`wx-server-sdk`）版 {@link GatewayStore}。
 *
 * 文档键规则：`docId = ${uid}::${key}`（不同玩家天然隔离，且满足「仅创建者可读写」）。
 * CAS 冲突语义与 `MemoryGatewayStore` 逐字对齐（缺 `expectedRevision` 的覆盖同样判冲突）。
 *
 * ponytail: `saveDoc` 的「读→比对→写」非数据库级原子（wx-server-sdk 无跨调用行锁）；
 * 同一玩家双端并发写时冲突检测可能漏判。升级路径 = `db.runTransaction` 包裹读写，
 * 待真机接入后按并发样本决定是否上。
 */
export class WechatCloudDbStore implements GatewayStore {
  private readonly _cols: WechatCloudCollectionMap;

  constructor(
    private readonly _db: WechatCloudDatabaseLike,
    collections?: Partial<WechatCloudCollectionMap>,
  ) {
    this._cols = {
      player_progress: collections?.player_progress ?? DEFAULT_COLLECTIONS.player_progress,
      player_meta: collections?.player_meta ?? DEFAULT_COLLECTIONS.player_meta,
      config: collections?.config ?? DEFAULT_COLLECTIONS.config,
      announcements: collections?.announcements ?? DEFAULT_COLLECTIONS.announcements,
      ledger: collections?.ledger ?? DEFAULT_COLLECTIONS.ledger,
    };
  }

  private _collection(businessName: string): WechatCloudCollectionLike {
    const physical = this._cols[businessName as keyof WechatCloudCollectionMap] ?? businessName;
    return this._db.collection(physical);
  }

  /** 单文档读取统一走 `where({ _id })`：真 SDK `doc().get()` 缺文档 reject，此处零抛错。 */
  private async _row(
    col: WechatCloudCollectionLike,
    docId: string,
  ): Promise<Record<string, unknown> | null> {
    const res = await col.where({ _id: docId }).get();
    const rows = res?.data ?? [];
    return rows.length > 0 ? rows[0]! : null;
  }

  /** 物理文档 → `StoredDoc`：只取 `data/updatedAt/revision`，⛔ 不泄漏 `_id`/`_openid`。 */
  private static _toStoredDoc<T>(row: Record<string, unknown>): StoredDoc<T> {
    return {
      data: row['data'] as T,
      updatedAt: asNumber(row['updatedAt'], 0),
      revision: asString(row['revision']),
    };
  }

  async loadDoc<T>(uid: string, collection: string, key: string): Promise<StoredDoc<T> | null> {
    const row = await this._row(this._collection(collection), `${uid}::${key}`);
    return row ? WechatCloudDbStore._toStoredDoc<T>(row) : null;
  }

  async saveDoc<T>(
    uid: string,
    collection: string,
    key: string,
    data: T,
    expectedRevision: string | undefined,
    nowMs: number,
  ): Promise<SaveDocResultEnvelope<T>> {
    const col = this._collection(collection);
    const docId = `${uid}::${key}`;
    const row = await this._row(col, docId);
    const existing = row ? WechatCloudDbStore._toStoredDoc<T>(row) : null;
    if (existing) {
      if (expectedRevision === undefined || existing.revision !== expectedRevision) {
        return {
          ok: false,
          conflict: true,
          serverDoc: existing,
          error: expectedRevision === undefined ? 'expectedRevision required' : 'revision conflict',
        };
      }
    } else if (expectedRevision !== undefined) {
      return {
        ok: false,
        conflict: true,
        serverDoc: undefined,
        error: 'revision conflict',
      };
    }

    const revision = nextRevision(existing?.revision);
    const stored: StoredDoc<T> = { data, updatedAt: nowMs, revision };
    await col.doc(docId).set({ data: stored as unknown as Record<string, unknown> });
    return { ok: true, revision };
  }

  async eraseDoc(uid: string, collection: string, key: string): Promise<boolean> {
    const col = this._collection(collection);
    const docId = `${uid}::${key}`;
    const row = await this._row(col, docId);
    if (!row) return false;
    const handle = col.doc(docId);
    if (typeof handle.remove !== 'function') {
      throw new Error('wx-server-sdk document.remove unavailable');
    }
    await handle.remove();
    return true;
  }

  async getConfig(): Promise<Readonly<Record<string, unknown>>> {
    const row = await this._row(this._db.collection(this._cols.config), 'global');
    const data = row?.['data'];
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as Readonly<Record<string, unknown>>;
    }
    return {};
  }

  async listAnnouncements(): Promise<readonly GatewayAnnouncement[]> {
    const res = await this._db.collection(this._cols.announcements).get();
    const rows = res?.data ?? [];
    const list: GatewayAnnouncement[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      const id = asString(row['id']);
      const date = asString(row['date']);
      const title = asString(row['title']);
      const body = asString(row['body']);
      if (!id || !date || !title || !body) continue;
      list.push({ id, date, title, body });
    }
    return list;
  }

  async commitLedger(uid: string, entry: LedgerEntry, nowMs: number): Promise<LedgerResult> {
    const ledger = this._db.collection(this._cols.ledger);
    const prior = await this._row(ledger, `${uid}::${entry.idempotencyKey}`);
    if (prior) {
      return {
        ok: true,
        duplicate: true,
        coins: asNumber(prior['coins'], 0),
        stamina: asNumber(prior['stamina'], 0),
      };
    }

    const balDocId = `${uid}::__balance`;
    const bal = await this._row(ledger, balDocId);
    const coins = asNumber(bal?.['coins'], 0);
    const stamina = asNumber(bal?.['stamina'], DEFAULT_STAMINA);
    const nextCoins = coins + (entry.deltaCoins ?? 0);
    const nextStamina = stamina + (entry.deltaStamina ?? 0);
    if (nextCoins < 0) {
      return { ok: false, coins, stamina, error: 'insufficient coins' };
    }
    if (nextStamina < 0) {
      return { ok: false, coins, stamina, error: 'insufficient stamina' };
    }

    await ledger.doc(balDocId).set({
      data: {
        coins: nextCoins,
        stamina: nextStamina,
        unlockedSkinIds: mergeUnlockList(bal?.['unlockedSkinIds'], entry.unlockSkinId),
        unlockedBeadStyleIds: mergeUnlockList(
          bal?.['unlockedBeadStyleIds'],
          entry.unlockBeadStyleId,
        ),
        updatedAt: nowMs,
      },
    });
    await ledger.doc(`${uid}::${entry.idempotencyKey}`).set({
      data: {
        coins: nextCoins,
        stamina: nextStamina,
        reason: entry.reason ?? '',
        committedAt: nowMs,
      },
    });
    return { ok: true, coins: nextCoins, stamina: nextStamina };
  }
}
