# 微信小游戏云开发能力架构设计

- **版本**：1.0.0（规划定稿）｜**日期**：2026-12-13
- **适用范围**：`packages/framework` · `cloud/gateway` · `games/beads`（及矩阵后续微信小游戏）
- **关联文档**：
  - [ADR-0039 · 多平台云抽象与同步](adr/ADR-0039-multi-platform-cloud-and-user-data-sync.md) · [ADR-0040 · 六层解耦与冻结门禁](adr/ADR-0040-layered-architecture-and-frozen-contracts.md) · [ADR-0041 · L0 运行期契约](adr/ADR-0041-core-runtime-contracts-and-renderer-pipeline.md)
  - [控制清单 `control-manifest.md`](control-manifest.md)（L1–L6、§5、§9、§10）
  - [配套 TODO 路线图](../../production/plans/2026-12-13-wechat-cloud-architecture-plan.md) · [多平台云能力总跟进单](../../production/plans/2026-12-01-minigame-platform-capabilities-plan.md) · [微信真机验收总控单](../../production/release/beads/wechat-device-acceptance-runbook.md)
- **约束声明**：纯架构规划文档，零代码改动，不修改 `systems-index.md §3` 冻结常量，不解锁 L0 契约 `packages/framework/contracts.lock.json`。

---

## 1. 目标约束与现状审计

### 1.1 核心架构目标

| 维度 | 目标要求 | 落地机制 |
|---|---|---|
| **架构清晰 / 易理解** | 分层职责一目了然，改动落点零歧义 | 客户端 L0–L5 单向分层 + 云端「微内核 + 领域插件」 |
| **结构隔离** | 玩法零 `wx.cloud`，云端业务零 `wx-server-sdk` 强耦合 | 客户端只认 L0 `CloudPort`；云端只认 `GatewayStore` / `GatewayExtensions` |
| **核心禁止改动** | L0 契约、L2 同步原语、核心对局与云端内核受硬锁保护 | `contracts.lock.json` SHA-256 锁 + `check:arch` + 云端内核守卫 |
| **核心逻辑少改动** | 持续扩展新云能力不改框架与对局代码 | 统一走 `CloudPort.invoke('<domain>.<action>')` + 新增云端独立插件 |
| **严守免费/基础配额** | 压在 20 万次/月合并调用（40,000 资源点）内 | 聚合请求 + 动静分离 + 热容器缓存 + 差异脏写 + 128 MB 规格 + 熔断护栏 |
| **稳定与可迁出** | 离线畅玩、异常不崩、起量后零重写迁出 | Local-First + CRDT + 远端降级开关 + 零业务改动切 `mode: 'http'` |

### 1.2 仓内现状与核心痛点（2026-12-13 基线）

截至 `WXG-T-1202` / `WXG-T-1264` / `WXG-T-1265`，一期底座已落地并经云端/真机 Pass 1 冒烟：
- **已就绪**：L0 `CloudPort`（已冻结）；L2 `SessionService`（校时）+ `SyncedSaveStore`（Local-First / 10s 防抖 / CAS / 退避）；L3 `WechatCloudBaseProvider`（单网关 `game-gateway`）+ `WechatCloudExtension`（隔离存储与内容安全）+ 构建期 `.env.local` 注入 + `preflight:wechat`；`cloud/gateway`（`WechatCloudDbStore` 5 集合零直连权限、`wechat.msgSecCheck` v2 fail-closed、14.6 KB 单文件打包）；`games/beads`（双文档 CRDT 合并、W1 昵称校验 / W2 公告面板 / W3 远端开关）。
- **必须根治的 5 个架构痛点**：
  1. **配额隐形超标**：`syncOnBoot()` 当前发 **5 次独立云函数**（`session` + 2×`doc.load` + `announcements.list` + `config.get`）+ 4 次 DB 读 = **9 次合并调用/次冷启**；双文档分写每次先读后写 = **6 次/轮**。单 DAU 日耗 25–40 次，20 万次/月仅撑 **~185 DAU**。
  2. **免费环境 15 天隐形到期**：微信云开发免费体验环境（活动至 2026-12-31，未上线最长 6 个月）在**正式上线后第 15 天自动到期停服**，缺少到期切换纪律与客户端配额熔断开关。
  3. **路由单体膨胀**：`cloud/gateway/src/router.ts` 为过程式 `if/else` 分发，缺少统一中间件（限流/包体守卫/观测）与插件注册机制，持续加能力会反复修改核心路由。
  4. **数据库非原子写债**：`WechatCloudDbStore` 的 `saveDoc` 与 `commitLedger` 尚为非原子「读→比对→写」，并发下存在 CAS 漏判与经济双花风险。
  5. **合规与多游戏缺口**：昵称现行 `fail-open` 仅适用本地自用，进入公开展示须升 `fail-closed`；集合未显式规范多游戏 `gameId` 命名空间。

---

## 2. 总体分层与「核心禁止改动」边界

### 2.1 端云全景分层图

```text
[可变·业务层 L5] games/<game>/src/
  ├─ 核心玩法 (BeadsGame 等) ── ⛔ 禁止碰云端，只读壳层快照/发业务事件
  └─ 壳层云消费 (cloud-sync.ts) ── 仅调 L0 CloudPort / L2 同步原语
          │ 仅依赖 L0 冻结契约与 L2 公开 API
[🔒 冻结内核 L0/L1/L2] packages/framework/src/
  ├─ L0 contracts/platform.ts (CloudPort/UserSession) ── ⛔ contracts.lock.json 硬锁
  └─ L2 core/cloud/ (SessionService/SyncedSaveStore) ── ⛔ 零 wx/cc/DOM，通用同步冻结
          │ 依赖倒置（L3 实现 L0）
[隔离适配层 L3b] packages/framework/src/platform/
  ├─ cloud/wechat-cloud-provider.ts      ── 通用 RPC (wx.cloud.callFunction)
  ├─ minigame/extensions/wechat-cloud-ext.ts ── 微信独有能力(存储/内容安全等)
  └─ cloud/http-backend-provider.ts      ── 平滑迁出通道（超配额切私有后端）
══════════╪══════════ 微信私有通道（天然注入 OPENID，免域名备案）══════════╪══════════
[云端入口壳·冻结] cloud/gateway/src/wechat-entry.ts + adapters/
  └─ 仅做 wx-server-sdk 惰性初始化 / 提取 OPENID / 注入 Store & Extensions
[云端微内核·冻结] cloud/gateway/src/core/（规划演进）
  └─ ActionRegistry + MiddlewarePipeline(鉴权/包体/限流/脱敏观测) + WarmCache
[云端领域插件·开放] cloud/gateway/src/modules/
  └─ core-sync | liveops | security | economy | <future>（只新增，不改内核）
[数据与托管层] WechatCloudDbStore (Transaction/CAS) │ 云存储 CDN │ OpenAPI
```

### 2.2 禁止改动区 vs 开放扩展区

| 分区 | 物理路径 | 变更政策 | 机械守卫 |
|---|---|---|---|
| **禁改 A：L0 契约** | `packages/framework/src/contracts/**` | **严禁改动**。新增云能力全经 `CloudPort.invoke<Req, Res>(action, payload)` 传输 | `check:contracts`（SHA-256 锁） |
| **禁改 B：对局与引擎壳** | `games/*/src/game/beads-game.ts`；`.scene`/`.prefab`/`.meta` | **禁止云端侵入**，只读快照不阻塞帧循环；严禁手编引擎文件 | `check:arch`（L1–L6）+ `framework:sync:check` |
| **禁改 C：L2 同步原语** | `packages/framework/src/core/cloud/**` | 仅限修缺陷与向后兼容参数，禁止塞 `wx.*` 或游戏字段 | `check:arch`（L2 纯净度）+ 单测 |
| **禁改 D：云端微内核** | `cloud/gateway/src/core/**`、`wechat-entry.ts` | 定稿后冻结，业务迭代不得改内核调度与鉴权语义 | 规划新增 `check:cloud-arch` |
| **开放 1：云端插件** | `cloud/gateway/src/modules/<domain>.ts` | **开闭原则**：新能力 = 新增模块 + 注册 Action + 纯 Node 单测 | 模块隔离守卫 + Vitest 覆盖 |
| **开放 2：微信扩展** | `platform/minigame/extensions/wechat-cloud-ext.ts` | 仅承载微信独有 SDK 能力，严禁反向导入 `core/` | `check:arch` L3-platform-isolation |
| **开放 3：业务壳消费** | `games/<game>/src/game/cloud-sync.ts` 与壳层面板 | 经 `CloudPort.invoke` 消费，强制离线降级与热路径零分配 | `check:arch` + `check:es5spread` + `ui-golden` |

> **零改动核心秘诀**：客户端永不为新业务扩写 `CloudPort` 方法。所有新后端动作通过冻结的 `CloudPort.invoke('domain.op', payload)` + 业务侧薄类型包装调用，实现 **L0 契约永久零解锁**。

---

## 3. 免费额度与省配额架构（核心预算）

### 3.1 微信云开发配额政策基线（2025–2026）

| 指标 | 免费体验环境 / 19.9 元基础档配额 | 架构红线与应对 |
|---|---|---|
| **有效期** | 未上线最长免费 6 个月（活动至 2026-12-31）；**正式上线后第 15 天强制到期** | ⚠️ **上线前 ≥7 天必切 19.9 元基础档**，严禁靠免费环境裸奔上线 |
| **月调用次数** | **20 万次/月**合并调用（云函数+DB 读/写+存储；或折算 40,000 资源点） | 头号硬预算：压缩单 DAU 至 **6–9 次/天**（超量约 0.5 元/万次） |
| **函数计算量** | **10 万 GBs / 月** | 云函数固定 **128 MB 内存、超时 5s**，GBs 耗用直降 50%–75% |
| **存储与 CDN** | 存储 2 GB、CDN 5 GB、回源 5 GB、函数出流 2 GB | 静态配置/公告/素材优先云存储 CDN + 本地缓存，零函数/DB 计次 |
| **并发限制** | 500 QPS | 冷启防抖 + 网关单用户轻限流，防突发打穿 |

### 3.2 现役消耗 vs 优化配额账本

按「单 DAU 日均冷启 2 次 + 结算写档 2 轮 + 切后台 1 次」核算：

| 链路 | 现役实现 | 现役/DAU/天 | 优化方案 | 优化后/DAU/天 | 降幅 |
|---|---|---:|---|---:|---:|
| **冷启动** | 5 云函数 + 4 DB 读 = 9 次 | 18 次 | **`boot.sync` 五合一**（1 函数 + 2 DB 读）+ 热缓存免读公共表 + 指纹跳过 | **3 次** | **-83%** |
| **存档写回** | 2 云函数 + 2 读 + 2 写 = 6 次 | 12 次 | **`doc.batchSave` 打包** + 写前哈希去重 + 常规防抖 30s | **3–4 次** | **-70%** |
| **切后台强刷** | 2 云函数并发 | 4 次 | 未脏 0 请求；仅脏文档走 1 次 `doc.batchSave` | **0–2 次** | **-75%** |
| **校时/安审** | 独立 `time` + 重复安审 | 2 次 | 复用 `boot.sync` 时钟；`msgSecCheck` 去重 + 3s 节流 | **0–0.2 次** | **-90%** |
| **日均合计** | — | **≈ 36 次** | — | **≈ 6–9 次** | **-78%** |
| **20 万次承载** | — | **≈ 185 DAU** | — | **≈ 750–1,100 DAU**（静态走 CDN 可达 **1,500+ DAU**） | **5–8×** |

### 3.3 七项省配额硬规则

1. **冷启动五合一（`boot.sync`）**：单次调用并行返回 `{ session, serverTimeMs, docs: { progress, meta }, config, announcements, versions }`；客户端传本地 `configHash`/`announcementsHash`，未变更时云端返 `notModified: true` 零下行。
2. **热容器内存缓存（Warm Cache）**：模块级全局缓存 `config::global` 与 `announcements`（TTL 120s）并复用 `sdk.database()` 实例，95%+ 热请求免读 DB。
3. **动静彻底分离**：低频全局数据（公告正文、活动配置、热更关卡 JSON）起量后优先托管云存储 CDN + 版本号按需拉取，零云函数与 DB 配额。
4. **双文档打包写（`doc.batchSave`）+ 哈希去重**：合并双文档为单次 RPC；写前比对 `lastSyncedHash`，内容无变化直接跳过。
5. **分级同步节奏**：常规操作防抖 **30s**（最小间隔 **15s**）；仅过关结算/买断外观/签到领奖与切后台 `onHide` 立即强刷；热路径零网络调用。
6. **128 MB 规格 + 64 KB 单文档上限**：云函数钉 128 MB/5s；网关硬拦 > 64 KB 脏包，保护 GBs 与 2 GB 函数出流。
7. **远端熔断开关（Kill Switch）+ 客户端配额护栏**：`config::global` 内置 `cloudSync: { mode: 'full' | 'readonly' | 'disabled', debounceMs?, maxCallsPerSession? }`；导流突增时控制台改 1 行 JSON 即全量降频/切只读，玩家离线照常游玩。

---

## 4. 云端微内核与可扩展插件架构

### 4.1 目录演进结构（`cloud/gateway/src/`）

保持 `exports.main` 与既有 8 个 Action 100% 兼容，将单体 `router.ts` 拆为三层：

```text
cloud/gateway/src/
├── core/         # [冻结微内核] types.ts / registry.ts / pipeline.ts / warm-cache.ts
├── modules/      # [开放插件域] core-sync.ts / liveops.ts / security.ts / economy.ts / index.ts
├── stores/       # [存储抽象]   memory-store.ts / wechat-clouddb-store.ts (Transaction/CAS)
├── adapters/     # [宿主薄适配] wechat-cloudfunction.ts / douyin-container.ts / node-http.ts
└── wechat-entry.ts  # 唯一云函数入口（惰性 require('wx-server-sdk')）
```

### 4.2 固定五道中间件管线

每次调用依序通过：① **身份注入**（仅 `time` 免鉴权，微信只认 `getWXContext().OPENID`，禁信入参 `uid`）→ ② **包体与 Schema 守卫**（硬拦 > 64 KB 与畸形入参，返 `PAYLOAD_TOO_LARGE`/`BAD_REQUEST`）→ ③ **热容器轻限流**（按 `uid+action` 令牌桶，如安审 ≤10 次/分、写档 ≤30 次/分，返 `RATE_LIMITED`）→ ④ **领域 Handler**（纯依赖注入 `ctx.{user,store,cache,clock,extensions}`）→ ⑤ **脱敏与观测**（剥离堆栈/`_id`/`_openid`，单行摘要日志 `{ action, ok, code, ms, cacheHit }`）。

### 4.3 持续扩展新能力 SOP（4 步零改核心）

新增任意业务能力（兑换码、邮件、每日题库、周榜快照、埋点批报）：① 定 `<domain>.<op>` 契约、集合索引与配额预算 → ② 新增 `modules/<domain>.ts` 并注册 + 补纯 Node 单测 → ③ 更新 `collections-schema.json`（私有/经济表默认 `read: false, write: false`）→ ④ 游戏壳层经 `cloud.invoke` 消费并配齐离线降级/超时/防重入。**框架与核心对局 0 改动**。

---

## 5. 微信小游戏云开发最佳实践补充

1. **数据库原子事务与防全扫**：`WechatCloudDbStore` 的 CAS 写档与 `commitLedger` 须升级 `db.runTransaction`（单事务 ≤3 次读写、禁外网调用、防 3s 锁超时）；纯计数用 `db.command.inc()`；所有列表查询强制 `.limit(N)` 与 `.field()` 投影并建索引，杜绝全表扫描。
2. **最小权限与经济防作弊**：`saves`/`meta`/`ledger` 永久关闭客户端直连（`preflight:wechat` 强检）；阶段 1 靠 CRDT + 服务端校时防改表白嫖，阶段 2 商业化将购皮/购心/发豆切至 `ledger.commit` + `idempotencyKey` 幂等权威账本。
3. **内容安全分级合规**：仅本机自用文本可保持现行 `fail-open`；**一旦进入好友榜/全服榜/分享海报等公开展示面，必切 `fail-closed`**（未获明确 `pass: true` 仅展示默认安全昵称）。严禁日志明文打印 `openid`。
4. **云存储防刷治理**：若启用 `WechatCloudExtension` 上传/临时链接，按 `public/<game>/` 与 `users/<uid>/` 分目录设权；客户端缓存 `tempFileURL`（90 分钟复用）；单文件硬上限 ≤ 512 KB + 上传频控防刷爆 5 GB CDN。
5. **切后台窗口与弱网韧性**：`wx.onHide` 挂起窗口仅 3–5s，强刷须压为 1 次 `doc.batchSave` + ≤ 2.5s 超时，失败留 `dirty: true` 下次补传；所有异步入口强制客户端超时 + `_busy` 防重入 + `clearTimeout` 防泄漏。
6. **双环境隔离与部署铁律**：区分 `dev-env` / `prod-env`（仓内零真实 `envId`，构建期 `.env.local` 注入）。遵循 `WXG-T-1264` 实测结论：`cli cloud functions deploy` 云端不装依赖，当前唯一可靠通道为 `build-cloud-gateway.mjs --check` 打单文件后经 **微信开发者工具 GUI「上传并部署：云端安装依赖（不上传 node_modules）」**。
7. **多游戏矩阵命名空间**：独立 AppID 游戏优先一游戏一云环境；若共享环境，`docKey` 与公共表强制带 `${gameId}::` 前缀隔离。
8. **超配额平滑迁出（零厂商锁定）**：当月调用连续 2 周推算 **> 16 万次（80%）** 或稳定 **> 1,500 DAU** 时，将 `cloud/gateway` 经现成 `adapters/node-http.ts` 部署至轻量 VPS 或微信云托管，仅切构建配置 `backend.mode = 'http'`，**客户端 L0–L5 与业务模块零代码重写**。

---

## 6. 核心防漂移机械门禁

| 守卫命令 | 保护目标 | 状态 |
|---|---|---|
| `pnpm run check:contracts` | 锁死 L0 `contracts/**` 零未授权变更 | 现役（`verify` 硬门） |
| `pnpm run check:arch` | 锁死 L2/L3/L5 依赖方向、零 `wx`/`cc` 泄漏 | 现役（`verify` 硬门） |
| `pnpm run check:secrets` | 锁死 AppID/`envId`/私钥零明文入仓 | 现役（`pre-commit`+`verify`） |
| `pnpm run preflight:wechat -- --strict` | 校正式 AppID、非占位 `envId`、5 集合零直连权限、动态广告位 | 现役（发布硬门） |
| `node tools/scripts/build-cloud-gateway.mjs --check` | 校单文件产物非空、≤ 30 KB 且导出 `main` | 现役 |
| `check:cloud-arch`（规划新增） | 锁死 `gateway/core/**` 零业务依赖与插件间无环 | Phase 2 落地 |
| `cloud-quota-budget.test.ts`（规划新增） | 断言冷启 ≤1 次函数、空闲 0 次、无变更写 0 次 | Phase 1 落地 |
