import type {
  GatewayAnnouncement,
  GatewayStore,
  LedgerEntry,
  LedgerResult,
  SaveDocResultEnvelope,
  StoredDoc,
} from './types.js';

interface AccountBalance {
  coins: number;
  stamina: number;
  unlockedSkins: Set<string>;
  unlockedBeadStyles: Set<string>;
}

/**
 * Reference in-memory {@link GatewayStore} for local development, contract tests,
 * and bootstrapping before attaching MongoDB / WeChat CloudBase DB / PostgreSQL.
 */
export class MemoryGatewayStore implements GatewayStore {
  private readonly _docs = new Map<string, StoredDoc<unknown>>();
  private readonly _ledgers = new Map<string, LedgerResult>();
  private readonly _accounts = new Map<string, AccountBalance>();
  private _revSeq = 0;

  private _config: Readonly<Record<string, unknown>> = {};
  private _announcements: readonly GatewayAnnouncement[] = [];

  setConfig(config: Readonly<Record<string, unknown>>): void {
    this._config = { ...config };
  }

  setAnnouncements(list: readonly GatewayAnnouncement[]): void {
    this._announcements = list.slice();
  }

  seedAccount(uid: string, coins: number, stamina: number): void {
    this._accounts.set(uid, {
      coins,
      stamina,
      unlockedSkins: new Set(),
      unlockedBeadStyles: new Set(),
    });
  }

  async loadDoc<T>(uid: string, collection: string, key: string): Promise<StoredDoc<T> | null> {
    const doc = this._docs.get(this._docId(uid, collection, key));
    return doc ? (doc as StoredDoc<T>) : null;
  }

  async saveDoc<T>(
    uid: string,
    collection: string,
    key: string,
    data: T,
    expectedRevision: string | undefined,
    nowMs: number,
  ): Promise<SaveDocResultEnvelope<T>> {
    const id = this._docId(uid, collection, key);
    const existing = this._docs.get(id);
    if (existing) {
      if (expectedRevision === undefined || existing.revision !== expectedRevision) {
        return {
          ok: false,
          conflict: true,
          serverDoc: existing as StoredDoc<T>,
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

    this._revSeq += 1;
    const revision = `rev-${this._revSeq}`;
    const stored: StoredDoc<T> = {
      data,
      updatedAt: nowMs,
      revision,
    };
    this._docs.set(id, stored);
    return { ok: true, revision };
  }

  async eraseDoc(uid: string, collection: string, key: string): Promise<boolean> {
    return this._docs.delete(this._docId(uid, collection, key));
  }

  async getConfig(): Promise<Readonly<Record<string, unknown>>> {
    return this._config;
  }

  async listAnnouncements(): Promise<readonly GatewayAnnouncement[]> {
    return this._announcements;
  }

  async commitLedger(uid: string, entry: LedgerEntry, _nowMs: number): Promise<LedgerResult> {
    const dedupeKey = `${uid}::${entry.idempotencyKey}`;
    const prior = this._ledgers.get(dedupeKey);
    if (prior) {
      return { ...prior, duplicate: true };
    }

    let acct = this._accounts.get(uid);
    if (!acct) {
      acct = {
        coins: 0,
        stamina: 8,
        unlockedSkins: new Set(),
        unlockedBeadStyles: new Set(),
      };
      this._accounts.set(uid, acct);
    }

    const nextCoins = acct.coins + (entry.deltaCoins ?? 0);
    const nextStamina = acct.stamina + (entry.deltaStamina ?? 0);
    if (nextCoins < 0) {
      return { ok: false, coins: acct.coins, stamina: acct.stamina, error: 'insufficient coins' };
    }
    if (nextStamina < 0) {
      return { ok: false, coins: acct.coins, stamina: acct.stamina, error: 'insufficient stamina' };
    }

    acct.coins = nextCoins;
    acct.stamina = nextStamina;
    if (entry.unlockSkinId) acct.unlockedSkins.add(entry.unlockSkinId);
    if (entry.unlockBeadStyleId) acct.unlockedBeadStyles.add(entry.unlockBeadStyleId);

    const result: LedgerResult = {
      ok: true,
      coins: acct.coins,
      stamina: acct.stamina,
    };
    this._ledgers.set(dedupeKey, result);
    return result;
  }

  private _docId(uid: string, collection: string, key: string): string {
    return `${uid}::${collection}::${key}`;
  }
}
