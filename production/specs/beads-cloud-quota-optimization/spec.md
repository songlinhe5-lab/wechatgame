# 微信云开发省配额核心重构与熔断护栏 Spec（WCA-02 + WCA-04..07）

- **Feature**: `beads-cloud-quota-optimization`
- **Task ID**: `WXG-T-1267`
- **Target**: `cloud | beads`
- **Orchestration Mode**: `跨域编排子包`（横跨 `cloud/gateway` 云函数网关与 `games/beads` 壳层云同步控制器，**严格零改动 `packages/framework/src/**` 与核心玩法 `beads-game.ts`**，按用户 2026-12-13 拍板 `A / A / A` 收口为单一交接包）
- **Base Commit**: `9a1f2b2e7974accafcc26b30b8ae0ecb0635c223`
- **Authoritative Sources**:
  - `docs/architecture/wechat-cloud-architecture.md`（微信云开发架构设计正本 §2/§3/§4/§5）
  - `production/plans/2026-12-13-wechat-cloud-architecture-plan.md`（`WCA-02`、`WCA-04..07` 与用户 `A / A / A` 拍板记录）
  - `docs/architecture/adr/ADR-0039-multi-platform-cloud-and-user-data-sync.md`（多平台云抽象与 CRDT 同步）
  - `docs/architecture/adr/ADR-0040-layered-architecture-and-frozen-contracts.md`（L0 契约冻结门禁；**本期零改动 `packages/framework/src/**`**）
  - `docs/architecture/control-manifest.md §0/§2/§5/§10/§15`（L1–L6、热路径零分配、存档规范、ES5 展开禁令）
  - `games/beads/design/gdd/systems-index.md §3`（冻结数值真源；本单零改动）
  - `knowledge/lessons/` 命中条目：`K-035`、`K-045`、`K-046`、`K-174`、`K-243`

---

## 1. Why

现役 `BeadsCloudSyncController.syncOnBoot()` 每次冷启动触发 **5 次独立云函数调用 + 4 次 DB 读 = 9 次合并调用**；双文档各自防抖写回每次 **6 次合并调用**；实算单 DAU 日均消耗 ≈ 36 次，微信云开发免费/19.9 元基础档（20 万次/月）仅能支撑 ~185 DAU，且缺少突发流量下的远端降级熔断开关与配额预算回归守卫。

本单落实用户 2026-12-13 拍板（**首轮选项 A / 经济选项 A / 载体选项 A**）：在 **零改动 `packages/framework/src/**`（L0–L3 全冻结）、零改动 `beads-game.ts`、零新增 `games/beads/src/*.ts`（零 `.ts.meta` 债）** 的硬约束下，将冷启动压降至 **1 次云函数**、双文档写回合并为 **1 次 `doc.batchSave`**、公共配置/公告引入 **热容器 120s 缓存 + 内容指纹 + 本地缓存**，补齐 **远端 Kill Switch + 客户端单会话配额护栏** 与 **配额预算机械回归单测**。

---

## 2. What Changes

- **云网关热缓存与聚合路由（`cloud/gateway/src/`）**：
  - 新增 `cloud/gateway/src/warm-cache.ts`：实现确定性内容指纹 `stableJsonHash(value)` 与热容器级 TTL 缓存 `GatewayWarmCache`（默认 `ttlMs = 120_000`、`maxEntries = 64`）。
  - 扩展 `cloud/gateway/src/types.ts`、`router.ts`、`adapters/wechat-cloudfunction.ts`、`wechat-entry.ts`：
    - 新增 `boot.sync` 五合一聚合路由（单次返回 `session`、`serverTimeMs`、批量 `docs`、经热缓存与指纹比对的 `config` / `announcements` 及 `notModified` 标记）；
    - 新增 `doc.batchSave` 批量双文档提交路由（最多 8 条、单文档 UTF-8 ≤ `65_536` 字节硬拦 `PAYLOAD_TOO_LARGE`、逐条 CAS 返回结果，且 `doc.save` 同步执行 64 KB 上限拦截）；
    - `config.get` 与 `announcements.list` 自动复用 `extensions.warmCache`；`wechat-entry.ts::buildRuntimeMain()` 创建容器级单例 `GatewayWarmCache` 并在热启动间复用。
  - 更新 `cloud/gateway/README.md` 补充 `boot.sync` 与 `doc.batchSave` 说明。
- **客户端省配额同步与熔断护栏（`games/beads/src/game/cloud-sync.ts`、`beads-shell.ts`）**：
  - 实现远端熔断策略解析 `parseCloudSyncPolicy(remoteConfig)`（`mode: 'full' | 'readonly' | 'disabled'`、`debounceMs`、`minSyncIntervalMs`、`maxCallsPerSession`）；
  - 实现本地持久化公共数据缓存（`config` / `announcements` + `configHash` / `announcementsHash`）；
  - `BeadsCloudSyncController` 内置作用域 `CloudPort` 包装器（零改动 `SessionService` / `SyncedSaveStore`）：
    - `syncOnBoot()` 优先走单次 `boot.sync` 并在内存喂给 `SessionService` / `progressStore` / `metaStore`（老网关返回 `UNKNOWN_ACTION` 时自动无痛回退旧 5 次接口）；
    - `flushNow()` 与 `tick(dtMs)` 实现写前 `stableContentHash` 差异跳过（无实质变动 0 云调用）、双文档合并 `doc.batchSave`（单侧冲突局部 CRDT 合并重试 1 次、老网关 `UNKNOWN_ACTION` 自动回退）、2.5s 超时保护（`finally` `clearTimeout` 防泄漏）、常规防抖默认 `30s` / 最小间隔 `15s`；
    - 强制执行 `policy.mode` 与单会话调用预算 `maxCallsPerSession`（超限拦截非必要写回并单次触发 `onQuotaGuardTriggered` 回调，在 `beads-shell.ts` 接入 `analytics.track('cloud_quota_guard_hit', ...)`）。
  - 执行 `pnpm run framework:sync` 同步 `games/beads/cocos/assets/scripts/game/**` 既有镜像。
- **测试补齐**：
  - 扩充 `packages/framework/tests/core/cloud-gateway-wechat.test.ts`（`GatewayWarmCache`、`boot.sync`、`doc.batchSave`、64 KB 上限拦截）；
  - 新增 `games/beads/tests/cloud-quota-budget.test.ts`（`WCA-07` 典型一日流程配额回归断言 + `WCA-02/04/05/06` 边界与降级全覆盖）。

---

## 3. 接口、数据与数值契约

> ⛔ **L0–L3 框架全冻结**：严禁修改 `packages/framework/src/**`（含 `contracts/**`、`contracts.lock.json`、`core/**`、`platform/**`）。
> ⛔ **零新增引擎侧 `.ts`**：严禁在 `games/beads/src/` 下新增 `.ts` 文件（仅 `cloud/gateway/src/warm-cache.ts` 与测试文件允许新增）。
> ⛔ **ES5 展开禁令（ADR-0012）**：严禁对 `Set`/`Map`/字符串使用展开语法，一律用 `Object.keys().sort()` / `Array.from()` + `for` 循环。

### 3.1 云网关热缓存与聚合协议（`cloud/gateway/src/`）

- **`cloud/gateway/src/warm-cache.ts`**（纯 Node、零外部依赖）：
  ```ts
  export const DEFAULT_WARM_CACHE_TTL_MS = 120_000;
  export const DEFAULT_WARM_CACHE_MAX_ENTRIES = 64;

  export interface WarmCacheEntry<T = unknown> {
    readonly value: T;
    readonly hash: string;
    readonly fetchedAtMs: number;
  }

  export interface WarmCacheStats {
    readonly hits: number;
    readonly misses: number;
    readonly size: number;
  }

  export function stableJsonHash(value: unknown): string;

  export class GatewayWarmCache {
    constructor(options?: { readonly ttlMs?: number; readonly maxEntries?: number });
    getOrLoad<T>(key: string, nowMs: number, loader: () => Promise<T>): Promise<WarmCacheEntry<T>>;
    invalidate(key?: string): void;
    get stats(): WarmCacheStats;
  }
  ```
  - `stableJsonHash`：对对象键递归按字典序排序后做确定性 FNV-1a 32-bit 十六进制摘要（相同语义不同键序产出完全相同哈希；对 `undefined`/循环引用不抛错）。
  - `GatewayWarmCache.getOrLoad`：命中且 `nowMs - entry.fetchedAtMs < ttlMs` 直接返回缓存（`hits += 1`，不调 `loader`）；过期或未命中调 `loader` 后写入（`misses += 1`，超出 `maxEntries` 驱逐最旧条目）；**并发去重**：同 key 在途 `loader` 共享同一 Promise，避免冷启瞬时并发击穿 DB。

- **`cloud/gateway/src/types.ts`** 新增常量与类型（保留全部既有导出不变）：
  ```ts
  export const GATEWAY_MAX_DOC_BYTES = 65_536;
  export const GATEWAY_MAX_BATCH_ITEMS = 8;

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
  ```
  - `GatewayExtensions` 追加可选字段：`readonly warmCache?: GatewayWarmCache;`（向后 100% 兼容）。

- **`cloud/gateway/src/router.ts`**：
  - `doc.save`：序列化 `data` 的 UTF-8 字节数 > `GATEWAY_MAX_DOC_BYTES`（`65_536`）时直接返回 `{ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'document exceeds 64KB limit' }`（不触达 `store.saveDoc`）。
  - `config.get` / `announcements.list`：若 `extensions?.warmCache` 存在，经 `warmCache.getOrLoad('config:global', nowMs, () => store.getConfig())` / `warmCache.getOrLoad('announcements:list', nowMs, () => store.listAnnouncements())` 取数；否则直调 `store`。
  - `boot.sync`（位于 `if (!user)` 鉴权门之后）：
    - 校验 `docs`（可选；若提供须为数组且长度 ≤ `GATEWAY_MAX_BATCH_ITEMS`，每项含非空字符串 `collection` 与 `key`，否则 `BAD_REQUEST`）；
    - `Promise.all` 并行加载全部请求文档（结果键名固定为 `` `${collection}::${key}` ``）+ 经热缓存取 `config`（含 `configHash`）+ 经热缓存取 `announcements`（含 `announcementsHash`）；
    - 若入参 `configHash === serverConfigHash` ⇒ `configNotModified: true` 且省略 `config` 字段；否则 `configNotModified: false` 并携带 `config`；`announcements` 同口径；
    - 返回 `{ ok: true, data: BootSyncResponse }`。
  - `doc.batchSave`（位于 `if (!user)` 鉴权门之后）：
    - 校验 `payload.items` 为非空数组且长度 `1..GATEWAY_MAX_BATCH_ITEMS`，每项含非空 `collection`、`key` 与 `'data' in item`，否则 `BAD_REQUEST`；
    - **预检整批体积**：任一项 UTF-8 字节数 > `GATEWAY_MAX_DOC_BYTES` ⇒ 立即整批拒绝 `{ ok: false, code: 'PAYLOAD_TOO_LARGE', error: ... }`，零半写入；
    - 依次/并行对每项调用 `store.saveDoc(user.uid, item.collection, item.key, item.data, item.expectedRevision, nowMs)`，按原序汇总 `results: BatchSaveItemResult[]`，返回 `{ ok: true, data: { results } }`。
- **`cloud/gateway/src/adapters/wechat-cloudfunction.ts`** & **`cloud/gateway/src/wechat-entry.ts`**：
  - `WechatCloudFunctionDeps` / `WechatMainDeps` 追加可选 `readonly warmCache?: GatewayWarmCache;` 并透传给 `handleGatewayRequest`；
  - `buildRuntimeMain()` 创建模块/容器级 `new GatewayWarmCache({ ttlMs: 120_000 })` 注入 `createWechatMain`。

### 3.2 客户端熔断策略、本地缓存与批同步契约（`games/beads/src/game/cloud-sync.ts`）

- **导出常量与纯函数**：
  ```ts
  export const DEFAULT_CLOUD_DEBOUNCE_MS = 30_000;
  export const DEFAULT_CLOUD_MIN_INTERVAL_MS = 15_000;
  export const DEFAULT_CLOUD_MAX_CALLS_PER_SESSION = 30;
  export const DEFAULT_CLOUD_FLUSH_TIMEOUT_MS = 2_500;
  export const CLOUD_LIVEOPS_CACHE_KEY = 'beads.cloud.liveops_cache.v1';

  export type CloudSyncMode = 'full' | 'readonly' | 'disabled';

  export interface CloudSyncPolicy {
    readonly mode: CloudSyncMode;
    readonly debounceMs: number;
    readonly minSyncIntervalMs: number;
    readonly maxCallsPerSession: number;
  }

  export function stableContentHash(value: unknown): string;
  export function parseCloudSyncPolicy(
    remoteConfig: Readonly<Record<string, unknown>>,
    defaults?: Partial<CloudSyncPolicy>,
  ): CloudSyncPolicy;
  ```
  - `parseCloudSyncPolicy` 钳制规则：
    - `mode` 仅认 `'full' | 'readonly' | 'disabled'`，其余/缺失 ⇒ `'full'`；
    - `debounceMs` 有限正数钳制 `[5_000, 300_000]`，缺省取 `defaults?.debounceMs ?? DEFAULT_CLOUD_DEBOUNCE_MS`；
    - `minSyncIntervalMs` 有限正数钳制 `[3_000, 120_000]`，缺省取 `defaults?.minSyncIntervalMs ?? DEFAULT_CLOUD_MIN_INTERVAL_MS`；
    - `maxCallsPerSession` 有限正整数钳制 `[4, 500]`，缺省取 `defaults?.maxCallsPerSession ?? DEFAULT_CLOUD_MAX_CALLS_PER_SESSION`。
- **`BeadsCloudSyncOptions` 新增可选字段**（全向后兼容）：
  - `readonly maxCallsPerSession?: number;`
  - `readonly flushTimeoutMs?: number;`
  - `readonly onQuotaGuardTriggered?: (info: { readonly sessionCalls: number; readonly limit: number; readonly mode: CloudSyncMode }) => void;`
- **`BeadsCloudSyncController` 新增只读状态与行为契约**：
  - 只读属性：`get policy(): CloudSyncPolicy`、`get sessionCallCount(): number`、`get quotaGuardHit(): boolean`。
  - **构造期本地缓存预热**：从 `storage` 读取 `CLOUD_LIVEOPS_CACHE_KEY`（JSON 容错不抛错），恢复 `_remoteConfig`、`_remoteAnnouncements`、`_configHash`、`_announcementsHash` 并预计算初始 `policy`（但冷启动 `syncOnBoot()` 仍允许发起 1 次 `boot.sync` 以便远端把 `'disabled'` 切回 `'full'`）。
  - **`syncOnBoot()` 聚合主路径 + 兼容回退**：
    1. 并发防重入（复用在途 Promise）；
    2. 若 `cloud.invoke` 存在，发起 **1 次** `cloud.invoke('boot.sync', { docs: [{ collection: 'player_progress', key: 'beads_save' }, { collection: 'player_meta', key: 'beads_meta' }], configHash, announcementsHash })`（计入 `_sessionCallCount += 1`）；
    3. 若返回 `ok: true && data`：将 `session` 与两个文档装入内部一次性预取缓冲，顺序调用 `this.sessions.ensureSession()` 与 `Promise.all([this.progressStore.pullAndMerge(), this.metaStore.pullAndMerge()])`（经内部作用域 `CloudPort` 装饰器直接命中内存缓冲，**0 额外网络调用**），`finally` 清空缓冲；同步刷新 `_remoteConfig`/`_remoteAnnouncements`/本地缓存/`policy` 并记录 `progress`/`meta` 的 `lastSyncedHash`；若 `pullAndMerge()` 发现本地领先远端且 `policy.mode === 'full'`，保持脏标记由控制器节流或后续 `flushNow()` 提交；
    4. 若返回 `{ ok: false, code: 'UNKNOWN_ACTION' }` 或无 `cloud.invoke`：回退旧 5 次接口路径（保证旧版已部署云函数零中断）；
    5. 若网络失败/抛错：静默保留本地存档与本地缓存，永不抛异常阻塞开局。
  - **差异哈希跳过 + 打包写 `doc.batchSave` + 熔断与预算守卫**：
    - `markProgressDirty()` / `markMetaDirty()`：继续调用 `progressStore.markDirty()` / `metaStore.markDirty()`（确保既有 `isDirty` 语义与 `__sync` 持久化零破坏），并重置控制器级去抖计时器 `_controllerDebounceMs = this._policy.debounceMs`；
    - `tick(dtMs)`：**热路径零分配**；仅当 `policy.mode === 'full'`、至少一侧 `isDirty`、无在途 flush 且 `_sessionCallCount < policy.maxCallsPerSession` 时递减计时并在满足 `debounceMs` + `minSyncIntervalMs` 时触发 `void this.flushNow()`；⛔ 不直接驱动双 `SyncedSaveStore.tick()` 避免拆散成 2 次独立 `doc.save`；
    - `flushNow(force = false)`：
      1. 并发去重（复用在途 Promise）；
      2. 若 `policy.mode !== 'full'`（`'readonly'` 或 `'disabled'`）⇒ 直接返回 `false`（保留 `dirty` 本地不丢，0 云调用）；
      3. 若 `_sessionCallCount >= policy.maxCallsPerSession` ⇒ 触发一次 `onQuotaGuardTriggered`（每会话最多 1 次）并返回 `false`（0 云调用）；
      4. 检查 `progress` 与 `meta` 各自 `isDirty`（或 `force`）：若脏侧当前 `stableContentHash(data) === _lastSyncedHash[slot]` 且非 `force` ⇒ **无实质变动直接清脏跳过**（0 云调用）；若两侧均无需上传 ⇒ 返回 `true`（0 云调用）；
      5. 实际需要上传的列表 `items`（1 或 2 条）：
         - 当 `cloud.invoke` 可用时发 **1 次** `cloud.invoke('doc.batchSave', { items })`（计入 `_sessionCallCount += 1`），并用 `flushTimeoutMs`（默认 `2500`）超时竞速（**`finally` 必 `clearTimeout`**）；
         - `ok: true` 时遍历 `results`：成功项通过内部预提交缓冲走 `store.flush()` 同步更新 `SyncedSaveStore` 的 `revision`/`_dirty`/`__sync` 并刷新 `_lastSyncedHash`（0 额外网络调用）；冲突项保留 `serverDoc` 交 `store.flush()` 执行 CRDT 合并并单独重试 1 次 `doc.save`；
         - 若网关返回 `UNKNOWN_ACTION` ⇒ 自动回退逐个 `store.flush()`；
         - 超时或网络失败 ⇒ 保留 `dirty = true` 并退避（2s → 4s → … → 60s），绝不抛错。
- **`games/beads/src/game/beads-shell.ts`**（微改动 ≤ 15 行）：
  - 构造 `BeadsCloudSyncController` 时注入 `onQuotaGuardTriggered: (info) => this._services?.capabilities?.analytics?.track('cloud_quota_guard_hit', { calls: info.sessionCalls, limit: info.limit, mode: info.mode })`。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界（遇存量环境红只报不修，守 `K-243`）。

### 允许新增
- `cloud/gateway/src/warm-cache.ts`
- `games/beads/tests/cloud-quota-budget.test.ts`

### 允许修改
- `cloud/gateway/src/types.ts`
- `cloud/gateway/src/router.ts`
- `cloud/gateway/src/adapters/wechat-cloudfunction.ts`
- `cloud/gateway/src/wechat-entry.ts`
- `cloud/gateway/README.md`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/game/game/cloud-sync.ts`（⚠️ 仅 `pnpm run framework:sync` 自动产出，禁止手改）
- `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`（⚠️ 仅 `pnpm run framework:sync` 自动产出，禁止手改）
- `packages/framework/tests/core/cloud-gateway-wechat.test.ts`
- `games/beads/tests/cloud-sync.test.ts`
- `games/beads/tests/cloud-capabilities-wiring.test.ts`（盲审追认：用户 2026-12-13 例外裁定，L456 断言按 `wechat.msgSecCheck` 过滤以适配冷启 `boot.sync`）
- `production/specs/beads-cloud-quota-optimization/tasks.md`
- `production/specs/beads-cloud-quota-optimization/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/**` 与 `packages/framework/contracts.lock.json`（L0–L3 全冻结，零改动）
- ⛔ 在 `games/beads/src/` 下新增任何 `.ts` 文件（防 `.ts.meta` 债）
- ⛔ `games/beads/src/game/beads-game.ts`、`games/beads/src/view/**`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
- ⛔ `games/beads/design/gdd/systems-index.md`
- ⛔ `games/beads/package.json`（工作树既有脏件，守 `K-045`）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`、`production/plans/2026-12-13-wechat-cloud-architecture-plan.md`（盲审 PASS 后统一回填）

---

## 5. Out of Scope（明确不做）

- ❌ Phase 2 云端微内核目录拆包 `core/` + `modules/` 与 `check:cloud-arch`（留下一批独立拆单 `WCA-08..11`）
- ❌ `WechatCloudDbStore` 的 `db.runTransaction` 升级与二期经济账本 `ledger.commit` 接线（用户已拍板选项 A，留首版过审后 `WCA-12/13`）
- ❌ 云存储 CDN 静态化公告/配置（用户已拍板选项 A，首期走热容器缓存 + 指纹 + 本地缓存）
- ❌ 任何 UI 视觉改动、金样重抓、真机扫码实测回填或云函数线上人工部署

---

## 6. 验收场景（WHEN / THEN）

### Scenario 1: `boot.sync` 五合一聚合 + 热容器缓存命中（`WCA-04` + `WCA-06`）
- **WHEN** `BeadsCloudSyncController` 连接 `createWechatMain`（带 `GatewayWarmCache(ttl=120s)`）执行 `syncOnBoot()`；随后连续再冷启动 2 次（传入上次缓存的 `configHash`/`announcementsHash`）
- **THEN** 每次 `syncOnBoot()` 仅触发 **1 次** `cloud.invoke('boot.sync', ...)`（而非 5 次），`clockOffsetMs`、双存档 CRDT 合并、公告与远端开关全部生效；后 2 次在 120s 内云端 DB 读取 `config`/`announcements` 次数恒为 **1**（热缓存命中）且返回 `configNotModified: true` / `announcementsNotModified: true` 零重复下行。

### Scenario 2: `doc.batchSave` 打包写 + 差异哈希跳过 + 单侧 CAS 冲突恢复（`WCA-05`）
- **WHEN** (a) 同时修改 `progress` 与 `meta` 后触发 `flushNow()`；(b) 内容无实质变化再次 `markMetaDirty()` + `flushNow()`；(c) `progress` 正常而 `meta` 在远端已升版产生 CAS 冲突
- **THEN** (a) 仅发起 **1 次** `doc.batchSave` 且双文档同步成功并更新 `revision`；(b) 差异哈希命中，**0 次**云调用即清脏返回 `true`；(c) 仅冲突的 `meta` 执行 CRDT 合并并单独重试 1 次 `doc.save`，已成功的 `progress` 不重复上传。

### Scenario 3: 64 KB 包体硬拦与老网关 `UNKNOWN_ACTION` 兼容回退
- **WHEN** (a) `doc.save` 或 `doc.batchSave` 传入 > `65_536` 字节文档；(b) 客户端连接仅支持旧 8 个动作的老网关（`boot.sync` / `doc.batchSave` 返回 `UNKNOWN_ACTION`）
- **THEN** (a) 网关零落库直接返回 `{ ok: false, code: 'PAYLOAD_TOO_LARGE' }`；(b) 客户端无缝回退旧接口，冷启同步与写档全部成功零抛错。

### Scenario 4: 远端熔断开关（Kill Switch）与单会话配额护栏（`WCA-02`）
- **WHEN** (a) 远端 `config::global` 下发 `cloudSync: { mode: 'readonly' }` 或 `'disabled'`；(b) `maxCallsPerSession = 4`，玩家连续触发 10 轮改档 + `flushNow()`；(c) `flushNow()` 遇永不返回的网络请求（`flushTimeoutMs = 50`）
- **THEN** (a) `'readonly'`/`'disabled'` 下写档拦截（0 次云写）、本地 `dirty` 保留不丢且玩法零阻塞；(b) 到达 4 次上限后拦截后续云调用，仅触发 **1 次** `onQuotaGuardTriggered` / `cloud_quota_guard_hit` 埋点；(c) 超时后确定性 resolve `false` 且零残留定时器。

### Scenario 5: 典型一日玩家流程配额机械回归门禁（`WCA-07`）
- **WHEN** 在 `cloud-quota-budget.test.ts` 中模拟典型 DAU 一日行为（2 次冷启 + 10 分钟空闲帧 `tick` + 3 局游玩结算 + 1 次换肤 + 1 次无改动空刷 + 1 次切后台 `onPause`）
- **THEN** 机械断言：每次冷启云函数调用 **≤ 1 次**、10 分钟空闲帧 **= 0 次**、无改动 `flushNow` **= 0 次**、全天总云函数调用 **≤ 8 次**，同时既有 `cloud-sync.test.ts` 与 `ui-golden.test.ts`（13/13）全部绿灯零漂移。
