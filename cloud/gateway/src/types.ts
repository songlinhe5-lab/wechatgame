/**
 * Pure TypeScript contract for the unified multi-platform cloud gateway.
 * Shared across WeChat CloudBase cloud functions, Douyin CloudRun containers,
 * and self-hosted Node HTTP servers.
 */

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
}
