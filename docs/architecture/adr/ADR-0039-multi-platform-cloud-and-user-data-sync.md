# ADR-0039 · 多平台云服务抽象与用户数据同步架构（CloudBase / 抖音云 / 私有 HTTP 后端）

- **状态**：**Accepted**（用户 2026-11-30 拍板：`3/2` —— 先落 ADR 决议，再全套实现 C1 框架同步底座 + C2 平台云适配与扩展隔离 + C3 `games/beads` 存档合并/时钟校准/统一网关模板）
- **日期**：2026-11-30
- **负责域**：架构与平台底座（`packages/framework`）· 后端网关模板（`cloud/gateway`）· 示例接入（`games/beads`）
- **关联**：ADR-0002（core 引擎无关）· ADR-0034（稳定关卡身份 `starsByUid` / `settleBestByUid`）· ADR-0036（Cocos 镜像）· `control-manifest.md` L2 / L4 / L5 / §5
- **不变量**：本 ADR 不修改 `games/beads/design/gdd/systems-index.md` §3 任何冻结数值。

---

## 1. 上下文与多平台调研结论

### 1.1 业务诉求

游戏需要持久化并跨设备同步**用户进度**（关卡星级、解锁位、续玩位、冲刺最佳、设置）与**用户经济/资产**（体力、金币/豆子、签到状态、每日计次、已购皮肤/珠面、账号级免费道具额度），同时支持三类部署环境：

1. **免自建运维部署**：微信小游戏云开发（CloudBase）、抖音云（CloudRun 容器）；
2. **自建/跨平台私有后端**：Web H5 / Node / 多小程序共用的 HTTP+JWT 服务；
3. **纯离线 / 测试**：Node 单测、离线浏览器、未配置后端的小游戏包。

上层玩法（`games/*`）必须只依赖统一抽象接口，**禁止**出现 `wx.cloud`、`tt.createCloud` 或数据库查询语法，也不能在无网或云端异常时阻塞开局。

### 1.2 多平台云能力横向对比

| 维度 | 微信小游戏云开发 (`wx.cloud`) | 抖音小游戏云 (`tt.createCloud`) | 支付宝 / 快手小游戏 | 自建私有后端 (`HTTPS + JWT`) |
|---|---|---|---|---|
| **通信原语** | `wx.cloud.callFunction` / `wx.cloud.database()` | `cloud.callContainer`（托管容器 HTTP/WS） | `my.cloud` / 自建请求 | `Platform.httpPost`（`wx.request`/`tt.request`/`fetch`） |
| **认证身份** | 云函数自动注入 `OPENID`（零前端密钥） | 网关自动注入 `X-TT-OPENID` 请求头 | 通道 `login()` code 换 openId | `login()` code → `/rpc/session` 签发 JWT |
| **配额与费用** | 19.9 元/月基础档含 **20 万次/月合并调用配额**（DB 读/写/云函数/存储共用）、20 并发；**发布后 15 天免费额度到期** | 按容器规格与请求量计费，单次 `callContainer` 超时 15s、包体 ≤1MB | 各家独立云控 | 按实例与数据库容量计费，跨端统一 |
| **客户端直连 DB** | 支持（`wx.cloud.database()`，受安全规则约束） | **无**（统一走容器 HTTP） | **无通用跨端 DB** | **无**（禁止客户端直连 DB） |
| **平台独有增值** | 云存储临时链接、内容安全 `msgSecCheck`、一次性订阅消息下发 | 抖音内容安全、复访/侧边栏激励校验 | 平台侧消息/卡券 | 自有后台运营配置、全渠道账号打通 |

### 1.3 关键工程结论

1. **禁止客户端直连 DB 语义上浮**：若上层业务写成 `db.collection().where()`，抖音云与私有 HTTP 后端无法复用，且客户端直写无法防止离线刷豆/改体力。
2. **微信「单网关云函数」显著优于多分散云函数**：20 万次/月配额下，把登录校时、读写档、远端配置与账本校验收口到单个 `'game-gateway'` 云函数并按 `action` 路由，可减少冷启动与配额浪费；轻量原形阶段才可选启用 `directDb` 模式。
3. **微信/抖音独有能力（云文件上传、内容安全、平台发奖校验）必须与通用 `CloudPort` 解耦**：以独立 `WechatCloudExtension` / `DouyinCloudExtension` 提供，避免污染跨端核心契约。

---

## 2. 核心架构决策

### DEC-1：升级框架层 `CloudPort`（`packages/framework/src/core/ports/cloud.ts`）

在保留原有 `isAvailable()`、`loadDoc()`、`saveDoc()`、`fetchRemoteConfig()`、`fetchAnnouncements()` 兼容性的前提下，新增统一领域协议：

- `ensureSession(): Promise<UserSession>` —— 获取通道用户态 (`uid`, `channel`, `token?`, `serverTimeMs`, `isGuest`)；
- `getServerTime(): Promise<number | null>` —— 轻量校准服务端时钟；
- `saveDocWithResult<T>(collection, key, data, opts?): Promise<SaveDocResult<T>>` —— 携带 `expectedRevision` 执行 CAS（乐观锁）写回，冲突时返回 `{ ok: false, conflict: true, serverDoc }`；
- `invoke<TReq, TRes>(action, payload?): Promise<CloudInvokeResult<TRes>>` —— 面向远端事务/校验 RPC（如 `ledger.commit`）的统一扩展口。

`NullCloudPort` 完整实现以上方法并返回安全的离线哨兵值，保证离线与单测行为恒成立。

### DEC-2：配置驱动、底层差异化 Provider + 平台扩展隔离

1. **`PlatformConfig.backend` 声明式配置**（`packages/framework/src/core/ports/types.ts`）：
   - `mode: 'local' | 'wechat-cloud' | 'douyin-cloud' | 'http'`
   - 可选参数：`envId`, `serviceId`, `gatewayFunction`, `endpoint`, `headers`, `directDb`
   - 旧字段 `cloudEnvId` 在微信端保持向后兼容映射为 `wechat-cloud`。
2. **差异化 Provider 实现**（`packages/framework/src/platform/cloud/`）：
   - `WechatCloudBaseProvider`：默认通过 `wx.cloud.callFunction({ name: gatewayFunction })` 对接单网关，可选 `directDb: true` 走 `wx.cloud.database()`；
   - `DouyinCloudProvider`：通过 `tt.createCloud({ envID, serviceID }).callContainer({ path: '/rpc/' + action })` 对接抖音云容器；
   - `PrivateHttpBackendProvider`：基于 `Platform.httpPost` + 通道 `login()` code 换取 Bearer Token，遇到 `code === 'UNAUTHORIZED'` 自动刷新 session 并重试一次；
   - `MiniGamePlatform` / `WebPlatform` / `NodePlatform` 统一覆写 `createCloudPort()` 委托 `createCloudPortFromConfig()`。
3. **平台独有能力独立封装**（`packages/framework/src/platform/minigame/extensions/`）：
   - `WechatCloudExtension`：`uploadFile`、`getTempFileURL`、`checkContentSecurity`；
   - `DouyinCloudExtension`：`checkContentSecurity`、`verifySidebarReward`。
   - **铁律**：两类扩展禁止反向进入 `core/` 或 `CloudPort`。

### DEC-3：Local-First 同步引擎（`packages/framework/src/core/cloud/synced-save-store.ts`）

`SyncedSaveStore<T extends SaveDocument>` 包装本地 `SaveManager<T>`，遵循「**本地即写先成立，云端异步收敛**」：

1. **零阻塞启动**：本地 `SaveManager.load()` 同步完成立即可玩；随后异步执行 `pullAndMerge()` 拉取远端并触发合并。
2. **节流与防抖（护配额）**：`markDirty()` 写入本地伴随元信息 `{ revision, dirty, localUpdatedAt }` 并启动去抖窗口（默认 10s，最小写回间隔 5s），由帧循环轻量驱动 `tick(dtMs)`（未脏时零分配）。
3. **关键节点强刷**：关卡结算、买断外观、App 切后台 (`onPause`) / `dispose` 调用 `flush()` 立即落云。
4. **CAS 冲突自动解决**：写回若返回 `conflict: true`，立即调用注入的 `ConflictResolver<T>` 对本地与服务端快照确定性合并、回写本地后重新携带最新 `revision` 重试一次。
5. **失败退避**：网络异常保留 `dirty = true`，按指数退避（2s → 4s → … → 60s 上限）重试，绝不抛未捕获异常阻塞玩法。

### DEC-4：服务端时钟校准（`packages/framework/src/core/cloud/session-service.ts`）

`SessionService` 负责缓存与并发去重 `ensureSession()`，并在首次拿到可用 `serverTimeMs` 时计算：

$$\text{clockOffsetMs} = \text{serverTimeMs} - \text{localNow}()$$

后续通过 `calibratedNow()` 输出校准时间戳。`games/beads` 将 `() => rawClock() + serverClockOffsetMs` 注入 `MetaState`，使离线体力恢复、7 日签到与每日复刷/广告/购心上限天然对服务端时间校准，阻断本机调时间绕过 CD/日限。

### DEC-5：`games/beads` 确定性存档冲突合并（`games/beads/src/game/cloud-sync.ts`）

为 `BeadsSave`（`player_progress/beads_save`）与 `BeadsMeta`（`player_meta/beads_meta`）提供纯函数合并器，且合并结果严格过既有的 `normalizeBeadsSave` / `normalizeBeadsMeta`：

- **`mergeBeadsSave(local, remote, levelKeys, meta)`**：
  - `runs`、`sprintBestScore`、`sprintBestStage` 取 `Math.max`；
  - `onboarded` 取逻辑或 (`||`)；
  - `starsByUid` 按关取 `Math.max`，`settleBestByUid` 稀疏并集取 `Math.max`；
  - `maxUnlockedKey` 取在 `levelKeys` 中索引更大的关（棘轮不回退）；
  - `lastPlayedKey` 与 `settings` 取更新时间较新一方（时间相同优先保留本地）。
- **`mergeBeadsMeta(local, remote, meta)`**：
  - `ownedSkinIds`、`ownedBeadStyleIds` 取去重并集（使用 `Set` + `Array.from`，遵循 ES-01 禁止 `[...set]`）；
  - `powerupFreeUsedWindow/Random/Tray` 取逻辑或（防止跨设备重复消耗一次性账号免费额度）；
  - `signinClaims` 取 `Math.max`，`signinLastDate` 取更晚日期；
  - 每日计次（`heartBuys*` / `heartAd*` / `replayCoins*`）取更晚日期，同日取 `Math.max`；
  - `coins`、`staminaCur`、`staminaAnchorMs` 取较新修改方（单调/防回滚之外以最新事务流为准，二阶段切 `ledger.commit` 后以服务端账本为准）。

### DEC-6：统一网关模板与安全演进路径（`cloud/gateway/`）

采用 **1 套纯 TypeScript 网关路由核心（`cloud/gateway/src/router.ts`）+ 3 个极薄环境适配器**（`wechat-cloudfunction.ts`、`douyin-container.ts`、`node-http.ts`）：

- **阶段 1（当前轻量化上线）**：支持 `session`、`time`、`doc.load`、`doc.save`（严格校验 `expectedRevision` CAS）、`config.get`、`announcements.list`；客户端本地先行 + 云端文档同步。
- **阶段 2（经济防作弊加固）**：通过 `CloudPort.invoke('ledger.commit', { idempotencyKey, deltaCoins, unlockSkinId, ... })` 将发豆、买皮肤、消耗/购心升级为服务端幂等记账，路由层已预置 `ledger.commit` 的 `idempotencyKey` 去重与原子余额校验语义。

---

## 3. 配额预算与验证标准

### 3.1 微信 CloudBase 配额估算（19.9 元/月 = 20 万次/月）

- 典型单日活玩家（DAU）：
  - 启动：`session` + `doc.load`(progress) + `doc.load`(meta) ≈ **3 次**（若将进局合并进单次批请求可压到 1 次）
  - 局中/关键里程碑去抖（10s 合并多次写档）+ 退避：平均 **1–2 次**
  - 切后台 `onHide`/`onPause` 强刷：**1 次**
- **单 DAU 日均 ≈ 4–6 次调用** ⇒ 20 万次/月配额可稳健支撑 **1,000–1,500 DAU**，到达上限后可零业务改动平滑切换至 `mode: 'http'` 私有后端。

### 3.2 验证要求

1. **层边界门禁**：`packages/framework/src/core/**` 零 `cc`/`wx`/`tt`/DOM/platform 引用；`wx.`/`tt.` 仅存于 `packages/framework/src/platform/**`；全仓通过 `check-architecture.mjs` 与 `check-es5-spread.mjs`。
2. **核心单测**：覆盖 `SessionService` 时钟校准、`SyncedSaveStore` 防抖/节流/CAS 冲突合并重传/离线退避。
3. **适配单测**：覆盖微信网关/直连库、抖音容器、私有 HTTP+JWT 401 刷新及各自扩展。
4. **端到端联调单测**：`BeadsShell` + `PrivateHttpBackendProvider` + `cloud/gateway/src/router.ts`（`MemoryGatewayStore`）完成启动合并、服务端校时、离线改档同步与 `ledger.commit` 幂等校验。
