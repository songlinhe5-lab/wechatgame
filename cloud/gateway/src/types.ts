/**
 * Pure TypeScript contract for the unified multi-platform cloud gateway.
 * Shared across WeChat CloudBase cloud functions, Douyin CloudRun containers,
 * and self-hosted Node HTTP servers.
 */

import type { GatewayWarmCache } from './warm-cache.js';

/** `[WXG-T-1267]` WCA-06：单文档 UTF-8 序列化体积硬上限（64 KB）。 */
export const GATEWAY_MAX_DOC_BYTES = 65_536;
/** `[WXG-T-1267]` WCA-04/05：`boot.sync` 批量读与 `doc.batchSave` 批量写的单批条数上限。 */
export const GATEWAY_MAX_BATCH_ITEMS = 8;
/** `[WXG-T-1366]` 方案 B：`doc.erase` 仅允许擦除的存档集合（config/announcements/ledger 不可擦除）。 */
export const GATEWAY_ERASABLE_COLLECTIONS: readonly string[] = ['player_progress', 'player_meta'];

export type GatewayChannel =
  | 'wechat'
  | 'douyin'
  | 'alipay'
  | 'kuaishou'
  | 'qq'
  | 'huawei'
  | 'web'
  | 'node'
  | 'unknown';

export interface GatewayUser {
  readonly uid: string;
  readonly channel: GatewayChannel;
  readonly isGuest: boolean;
  readonly token?: string;
}

export interface StoredDoc<T = unknown> {
  readonly data: T;
  readonly updatedAt: number;
  readonly revision: string;
}

export interface GatewayAnnouncement {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly body: string;
}

export interface SaveDocResultEnvelope<T = unknown> {
  readonly ok: boolean;
  readonly revision?: string;
  readonly conflict?: boolean;
  readonly serverDoc?: StoredDoc<T>;
  readonly error?: string;
}

export interface LedgerEntry {
  readonly idempotencyKey: string;
  readonly deltaCoins?: number;
  readonly deltaStamina?: number;
  readonly unlockSkinId?: string;
  readonly unlockBeadStyleId?: string;
  readonly reason?: string;
}

export interface LedgerResult {
  readonly ok: boolean;
  readonly duplicate?: boolean;
  readonly coins: number;
  readonly stamina: number;
  readonly error?: string;
}

export interface GatewayStore {
  loadDoc<T>(uid: string, collection: string, key: string): Promise<StoredDoc<T> | null>;
  saveDoc<T>(
    uid: string,
    collection: string,
    key: string,
    data: T,
    expectedRevision: string | undefined,
    nowMs: number,
  ): Promise<SaveDocResultEnvelope<T>>;
  /** `[WXG-T-1366]` 方案 B：删除单文档（幂等）；返回删除前是否存在。缺省 ⇒ 不支持 `doc.erase`。 */
  eraseDoc?(uid: string, collection: string, key: string): Promise<boolean>;
  getConfig(): Promise<Readonly<Record<string, unknown>>>;
  listAnnouncements(): Promise<readonly GatewayAnnouncement[]>;
  commitLedger(uid: string, entry: LedgerEntry, nowMs: number): Promise<LedgerResult>;
}

export interface GatewayRequest {
  readonly action: string;
  readonly payload?: unknown;
}

export interface GatewayResponse<T = unknown> {
  readonly ok: boolean;
  readonly data?: T;
  readonly error?: string;
  readonly code?: string;
  readonly conflict?: boolean;
  readonly revision?: string;
  readonly serverDoc?: StoredDoc<unknown>;
}

/**
 * `[WXG-T-1264]` TODO-CLD-06：微信内容安全校验（`msgSecCheck` v2）可注入契约。
 * 纯类型扩展，零 L0 契约改动；宿主适配器（`wechat-entry.ts`）负责对接 `wx-server-sdk`。
 */
export interface WechatMsgSecCheckInput {
  readonly openId: string;
  readonly content: string;
  readonly scene: number;
}

export interface WechatMsgSecCheckResult {
  readonly pass: boolean;
  readonly label?: number;
  readonly suggest?: 'pass' | 'review' | 'risky';
  readonly error?: string;
}

export type WechatMsgSecChecker = (
  input: WechatMsgSecCheckInput,
) => Promise<WechatMsgSecCheckResult>;

export interface GatewayExtensions {
  readonly checkWechatContentSecurity?: WechatMsgSecChecker;
  /** `[WXG-T-1267]` WCA-06：容器级热缓存（缺省 ⇒ `config.get`/`announcements.list` 直调 store）。 */
  readonly warmCache?: GatewayWarmCache;
  /** `[WXG-T-1366]` 方案 B：`doc.erase` 开关（环境变量 `GATEWAY_ALLOW_DOC_ERASE=1`，缺省关）。 */
  readonly allowDocErase?: boolean;
  /** `[WXG-T-1366]` 方案 C：进度单调性硬校验（生产入口默认开，`GATEWAY_PROGRESS_GUARD=0` 显式关）。 */
  readonly progressGuard?: boolean;
}

// ══════════════ `[WXG-T-1267]` 冷启聚合与批量写协议（WCA-04 / WCA-05）

export interface BootSyncDocSpec {
  readonly collection: string;
  readonly key: string;
}

export interface BootSyncRequest {
  readonly docs?: readonly BootSyncDocSpec[];
  readonly configHash?: string;
  readonly announcementsHash?: string;
}

export interface BootSyncResponse {
  readonly session: {
    readonly uid: string;
    readonly channel: GatewayChannel;
    readonly token?: string;
    readonly serverTimeMs: number;
    readonly isGuest: boolean;
  };
  readonly serverTimeMs: number;
  readonly docs: Readonly<Record<string, StoredDoc<unknown> | null>>;
  readonly config?: Readonly<Record<string, unknown>>;
  readonly configHash: string;
  readonly configNotModified: boolean;
  readonly announcements?: readonly GatewayAnnouncement[];
  readonly announcementsHash: string;
  readonly announcementsNotModified: boolean;
}

export interface BatchSaveItem {
  readonly collection: string;
  readonly key: string;
  readonly data: unknown;
  readonly expectedRevision?: string;
}

export interface BatchSaveRequest {
  readonly items: readonly BatchSaveItem[];
}

export interface BatchSaveItemResult {
  readonly collection: string;
  readonly key: string;
  readonly ok: boolean;
  readonly revision?: string;
  readonly conflict?: boolean;
  readonly serverDoc?: StoredDoc<unknown>;
  readonly error?: string;
}

export interface BatchSaveResponse {
  readonly results: readonly BatchSaveItemResult[];
}
