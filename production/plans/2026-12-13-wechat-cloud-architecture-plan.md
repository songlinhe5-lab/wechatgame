# 微信小游戏云开发架构演进 TODO List（执行路线图）

- **创建日期**：2026-12-13
- **对应架构正本**：[微信小游戏云开发能力架构设计](../../docs/architecture/wechat-cloud-architecture.md)
- **状态**：规划定稿（本次仅落盘规划，**不写业务代码**；实施前按需逐 Phase 拆交接包 `production/specs/`）
- **协同边界（防重账）**：
  - 微信全平台接入（账号/好友榜/广告/真机性能）总跟进仍归 [2026-12-01-minigame-platform-capabilities-plan.md](2026-12-01-minigame-platform-capabilities-plan.md)；
  - 真机实测回填唯一正本仍归 [wechat-device-acceptance-runbook.md](../release/beads/wechat-device-acceptance-runbook.md)（本单不另造真机实测表）；
  - 本单聚焦**微信云开发自身的省配额、结构隔离、核心冻结、微内核可扩展与安全事务加固**。

---

## 0. 全局不可违反约束（全 Phase 共通红线）

- ⛔ **L0 契约零改动**：严禁修改 `packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json`（新增云能力全走 `CloudPort.invoke`）。
- ⛔ **核心玩法零侵入**：`games/*/src/game/beads-game.ts` 等核心对局循环禁止出现云调用、网络等待或 `wx.cloud`。
- ⛔ **引擎壳零手编（L1）**：禁止手改 `.scene`/`.prefab`/`.meta`；无编辑器环境施工时不新增 `packages/framework/src/` 或 `games/*/src/` 下 `.ts` 文件（防 `.ts.meta` 债）。
- ⛔ **凭证零入仓**：真实 `AppID` / `envId` / `adUnitId` / 上传私钥只住本机 `.env.local` 或 CI Secret，`check:secrets` 硬门兜底。
- ⛔ **热路径零分配**：`update()` / `step()` / `buildRenderModel()` 内零云调用、零新增对象分配。

---

## 1. 分期可执行 TODO List

### Phase 0 · 上线保底与配额防熔断（P0 · 立即执行，防停服与刷爆额度）

> 目标：在正式导流/发版前堵住「15 天到期停服」和「突发流量打爆 20 万次配额」两大运营级事故。

- [ ] **WCA-01 · 云环境生命周期、规格与告警核验（运营配置，零代码）**
  - **动作**：① 核对当前云环境（`cloud1-…5817`）的到期规则，**上线前 ≥ 7 天**切换/预购 19.9 元/月基础套餐（杜绝上线 15 天自动停服）；② 控制台将 `game-gateway` 内存固定为 **128 MB**、超时 **5s**；③ 配置月调用量 **60% / 80%** 微信推送告警与超量保护策略。
  - **核心改动**：0 代码改动。
  - **验收判据**：控制台截图/配置留档确认 128 MB / 5s / 告警规则生效，上线倒计时清单纳入发布门禁。
- [x] **WCA-02 · 远端降级开关（Kill Switch）与客户端配额护栏**〔**`WXG-T-1267` 已落码并盲审 PASS**（`61b53deb` + `8985e29a`）〕
  - **动作**：在 `config::global` 定义 `cloudSync: { mode: 'full' | 'readonly' | 'disabled', debounceMs?: number, maxCallsPerSession?: number }`；`BeadsCloudSyncController` 消费该开关支持热切只读/降频/停同步，并在单会话内增加硬上限计数保护（超限仅保留关键里程碑落云并上报 1 次埋点）。
  - **核心改动**：仅改 `games/beads/src/game/cloud-sync.ts`（L0/L2/`beads-game.ts` 零改动）。
  - **验收判据**：Node 单测覆盖 `full`/`readonly`/`disabled` 切换、动态 `debounceMs` 与单会话上限拦截；离线/降级下玩法 100% 畅玩零报错。
- [ ] **WCA-03 · 完成 Pass 1 剩余真机云链路闭环（衔接 runbook §1）**
  - **动作**：按 `pnpm run build:cocos`（release 基线档）重出包，扫码物理真机完成 `wechat-device-acceptance-runbook.md` §1 行 1.2（公告 UI）、1.3（远端开关）、1.4（`msgSecCheck` 放行）、1.5（`msgSecCheck` 拦截）实测回填。
  - **核心改动**：仅回填 runbook 实测读数（零代码改动）。
  - **验收判据**：runbook §5 行 1.2–1.5 全部由 `[待实测]`/`CONCERNS` 收口为真机取证 `PASS`。

---

### Phase 1 · 省配额核心重构（P0 · 单 DAU 消耗压降 75%+，守住 20 万次额度）

> 目标：将单次冷启动从 **5 次云函数（9 次合并调用）** 压降至 **1 次云函数（≤ 3 次合并调用）**，把 20 万次/月承载力从 ~200 DAU 提升至 **1,000–1,500+ DAU**。

- [x] **WCA-04 · 网关新增冷启动五合一聚合接口 `boot.sync`**〔**`WXG-T-1267` 已落码并盲审 PASS**（`61b53deb` + `8985e29a`）〕
  - **动作**：云端新增 `boot.sync` Action（单次调用内并行返回 `session`、`serverTimeMs`、`docs: { progress, meta }`、`config`、`announcements` 与版本号 `configHash`/`announcementsHash`）；客户端 `BeadsCloudSyncController.syncOnBoot()` 优先走 `cloud.invoke('boot.sync', { docKeys, configHash, announcementsHash })`，老网关返回 `UNKNOWN_ACTION` 时自动平滑回退旧 5 次接口（灰度零风险）。
  - **核心改动**：`cloud/gateway` 新增路由 + `games/beads/src/game/cloud-sync.ts` 消费（L0 契约 & `packages/framework` **0 改动**）。
  - **验收判据**：端到端单测断言一次 `syncOnBoot()` 仅触发 **1 次** `callFunction`；老网关回退路径绿灯。
- [x] **WCA-05 · 双文档打包写入 `doc.batchSave` + 差异哈希跳过 + 分级防抖**〔**`WXG-T-1267` 已落码并盲审 PASS**（`61b53deb` + `8985e29a`）〕
  - **动作**：云端新增 `doc.batchSave`（单次 RPC 同时提交多份带 `expectedRevision` 的脏文档，逐项返回成功/冲突结果）；客户端在 `cloud-sync.ts` 对上次已同步内容记稳定哈希（无实质变动跳过写回），常规防抖调优至 **30s**（最小间隔 **15s**），切后台 `onHide` 仅发 **1 次** `doc.batchSave`（2.5s 超时保护，未脏 0 请求）。
  - **核心改动**：`cloud/gateway` + `games/beads/src/game/cloud-sync.ts`（L0 契约 & `beads-game.ts` **0 改动**）。
  - **验收判据**：无变动调用 `flushNow()` = 0 次云调用；双文档同脏提交仅 1 次 `callFunction`；单侧 CAS 冲突能精准局部合并重传不影响另一侧。
- [x] **WCA-06 · 动静分离：云函数热容器缓存（Warm Cache）+ 客户端本地 TTL 缓存**〔**`WXG-T-1267` 首期方案 A 已落码并盲审 PASS**（`61b53deb` + `8985e29a`）；云存储 CDN 静态化按拍板留起量后按需演进〕
  - **动作**：① 云函数全局作用域增加带上限 TTL 内存缓存（`config::global` 与 `announcements` 缓存 120s，附 SHA/FNV 内容指纹）；② 客户端本地 `storage` 持久化最近一次 `config`/`announcements` 及指纹，冷启动随 `boot.sync` 传指纹，`notModified: true` 时零下行；③ 规划静态大配置/活动素材迁出至云存储 CDN 的落位规范。
  - **核心改动**：`cloud/gateway` 热缓存模块 + `games/beads/src/game/cloud-sync.ts` 本地缓存。
  - **验收判据**：连续 10 次热容器调用仅触发 **1 次** DB 读；指纹未变时响应体积显著缩减且 `announcements` / `remoteConfig` 正确命中缓存。
- [x] **WCA-07 · 客户端配额预算机械回归单测（`cloud-quota-budget.test.ts`）**〔**`WXG-T-1267` 已落码并盲审 PASS**（`61b53deb` + `8985e29a`，16/16 绿）〕
  - **动作**：建立模拟典型玩家一日行为序列（2 次冷启 + 3 局游玩 + 1 次换肤 + 1 次切后台）的纯 Node 计数回归测试，机械断言总 `callFunction` 次数与 DB 读写估算严格落在配额预算线内（如冷启 ≤ 1 次函数、空闲帧 10 分钟 = 0 次、全天典型行为 ≤ 8 次函数）。
  - **核心改动**：仅新增测试文件（零生产源码改动）。
  - **验收判据**：纳入 `pnpm test` 常驻运行，任何未来改动若静默引入轮询或拆散请求立即红灯拦截。

---

### Phase 2 · 云端微内核可扩展重构与机械门禁（P1 · 架构稳定，持续开发零耦合）

> 目标：消除 `router.ts` 单体膨胀，让后续每一次业务能力开发都变成「只新增 1 个独立插件模块」，并用机械门禁锁死核心边界。

- [ ] **WCA-08 · `cloud/gateway` 重构为「微内核 + 领域插件」结构**
  - **动作**：按架构设计 §4.1 拆分 `cloud/gateway/src/core/`（`types`/`registry`/`pipeline`/`warm-cache`）与 `modules/`（`core-sync`/`liveops`/`security`/`economy`/`index`）；保留原有 `handleGatewayRequest` 导出签名 100% 向后兼容。
  - **核心改动**：仅限 `cloud/gateway/**`（客户端与 `packages/framework` **0 改动**）。
  - **验收判据**：既有 `cloud-gateway-wechat.test.ts` 与端到端联调全绿；`build-cloud-gateway.mjs --check` 产物 ≤ 30 KB 且导出 `main`。
- [ ] **WCA-09 · 中间件管线补齐（包体上限 / 单用户限流 / 结构化脱敏日志）**
  - **动作**：在 `core/pipeline.ts` 落齐 5 道中间件——强制鉴权、payload ≤ 64 KB 硬拦截、热容器按 `uid+action` 轻量令牌桶限流（防恶意刷配额）、异常统一收敛、单行结构化耗时日志（脱敏不打 `openid` 原文）。
  - **核心改动**：仅限 `cloud/gateway/src/core/**`。
  - **验收判据**：单测覆盖超大包返回 `PAYLOAD_TOO_LARGE`、超频返回 `RATE_LIMITED`、异常不泄漏堆栈与 `_openid`。
- [ ] **WCA-10 · 新增云端架构机械守卫（`check:cloud-arch` 并入 `verify`）**
  - **动作**：扩展架构守卫脚本，机械断言：① `cloud/gateway/src/core/**` 禁止 import `modules/**` 与 `wx-server-sdk`；② `modules/**` 禁止相互循环引用与直触 `wx-server-sdk`；③ `games/*/src/**` 与 `packages/framework/src/core/**` 零 `wx.cloud` 出现；④ 校验单文件打包产物未越体积上限。
  - **核心改动**：`tools/scripts/` 守卫脚本 + 自测负样本（零业务代码改动）。
  - **验收判据**：正反例自测双向可复现（红→绿），并接入 `pnpm run verify`。
- [ ] **WCA-11 · 开发/生产双云环境规范与 `preflight:wechat` 增量守卫**
  - **动作**：在 `env.local.example` 与文档中明确 `dev` / `prod` 双 `envId` 切换纪律；增强 `preflight:wechat` 校核集合索引声明、查询 `limit` 防护提示及生产发版确认项。
  - **核心改动**：`tools/scripts/check-wechat-launch-preflight.mjs` + `cloud/gateway/wechat/` 模板。
  - **验收判据**：`preflight:wechat` 及对应 Vitest 套件全绿，零明文凭证泄漏。

---

### Phase 3 · 数据一致性、经济权威与合规加固（P1 · 商业化与提审底线）

> 目标：堵住双端并发数据覆盖、客户端改余额作弊、以及社交化后的微信内容安全审核红线。

- [ ] **WCA-12 · `WechatCloudDbStore` 原子事务升级（`db.runTransaction` + `_.inc()`）**
  - **动作**：扩展 `WechatCloudDatabaseLike` 最小接口支持 `runTransaction`；将 `saveDoc` 的 CAS 读写比对与 `commitLedger` 的幂等查重+扣款写账升级为数据库级原子事务；为 `listAnnouncements` 补齐显式 `.limit(20)` 与字段投影，消除全表扫描隐患。
  - **核心改动**：`cloud/gateway/src/stores/wechat-clouddb-store.ts`（客户端 **0 改动**）。
  - **验收判据**：纯 Node 事务桩单测覆盖并发 CAS 冲突回滚、双花拦截与事务异常安全回滚。
- [ ] **WCA-13 · 经济系统二期切服务端权威（`ledger.commit` 接线）**
  - **动作**：规划并实施关键经济变动（买皮肤/珠面、购体力、发豆奖励）经 `cloud.invoke('ledger.commit', { idempotencyKey, ... })` 上报服务端权威账本；客户端维持乐观展示 + 服务端回执对账，断网队列按 `idempotencyKey` 幂等补发。
  - **核心改动**：`games/beads/src/game/cloud-sync.ts` 与壳层经济协调器（核心对局 `beads-game.ts` **0 改动**，L0 契约 **0 改动**）。
  - **验收判据**：同 `idempotencyKey` 重放不双扣/不双发；余额不足服务端拒绝并回正本地显示；离线体验不阻塞。
- [ ] **WCA-14 · 内容安全分级策略门禁（公开展示必切 `fail-closed`）**
  - **动作**：一旦玩家昵称或任何自定义文本进入好友榜、全服榜、分享海报等**公开展示面**，将该展示链路的内容安全策略从 `fail-open` 切换为 `fail-closed`（未获 `pass: true` 仅显示默认安全昵称）；补前端相同文本去重缓存与 3s 节流省配额。
  - **核心改动**：壳层展示/提交适配逻辑（与具体社交功能同期实施）。
  - **验收判据**：单测验证审核超时/离线时公开面不露未审文本，且重复提交相同文本 0 额外云调用。
- [ ] **WCA-15 · 云存储最小闭环（按需启用）**
  - **动作**：当业务出现海报/分享图/热更关卡表需求时，启用 `WechatCloudExtension`（`uploadFile`/`getTempFileURL`），落地 `public/<game>/` 与 `users/<uid>/` 目录权限模板、客户端 90 分钟 `tempFileURL` 缓存与单文件 ≤ 512 KB 限制，并完成 runbook §1 行 1.6 真机验收。
  - **核心改动**：壳层消费器 + 权限模板（L0 契约 **0 改动**）。
  - **验收判据**：重复取同一 `fileID` 命中缓存 0 额外调用；超限文件前端拦截；runbook 1.6 真机 `PASS`。

---

### Phase 4 · 持续能力扩展模板与超配额迁出预案（P2 · 长期演进）

> 目标：为后续持续迭代建立“复制即用”的扩展模板，并保证业务起量后不被单一云厂商卡脖子。

- [ ] **WCA-16 · 可持续云能力扩展模板包（SOP + 候选能力池）**
  - **动作**：在 `cloud/gateway/src/modules/` 沉淀标准模块脚手架文档与最小模板，支持后续低成本按需接入：
    - 礼包兑换码 / 运营邮件（`redeem.claim` / `mail.list`）
    - 每日挑战云端统一种子与题库配置（`daily.meta`）
    - 全服/分段周榜快照（`rank.weekly`，走定时任务预生成静态 JSON 放云存储 CDN，零实时查库）
    - 关键异常与首通校准样本批量压缩上报（`telemetry.batch`，对接 `TODO-DEV-03`）
  - **核心改动**：每个新能力独立成单，严格遵守「0 改 L0 / 0 改核心玩法 / 必过配额预算单测」。
  - **验收判据**：新能力按 SOP 接入时仅触碰 `modules/<domain>.ts` + 1 份壳层消费器，全量门禁一次通过。
- [ ] **WCA-17 · 多游戏矩阵命名空间与集合治理**
  - **动作**：当矩阵启动第 2 款接入云开发的微信小游戏时，明确「一游戏一独立云环境（首选）」或「同环境 `gameId` 集合/文档键前缀隔离」规范，并在 `WechatCloudDbStore` 配置化注入 `gameId` 命名空间。
  - **验收判据**：跨游戏集成单测验证两款游戏同 `uid` 存档/配置零串扰。
- [ ] **WCA-18 · 超配额平滑迁出预演（CloudBase → 私有 HTTP / 微信云托管）**
  - **动作**：当月调用量推算触及 **16 万次（80%）** 或稳定 **> 1,500 DAU** 时，基于现成 `cloud/gateway/src/adapters/node-http.ts` + `PrivateHttpBackendProvider` 做一次预演压测，验证仅切 `backend.mode = 'http'` 即可 0 业务代码改写完成迁出。
  - **验收判据**：预演环境跑通登录/存档/公告/账本全链路，业务层零改动。
- [ ] **WCA-19 · 云函数自动化部署评估（解除 GUI 人工瓶颈）**
  - **动作**：验证腾讯云 CloudBase CLI（`@cloudbase/cli` / `tcb fn deploy`）在当前账号下是否支持「只传 14.6 KB 单文件 + 云端安装 `wx-server-sdk`」，若可用则封装为 `pnpm run deploy:cloud`（仍需显式人工触发，禁自动化无审批上线）。
  - **验收判据**：实测新部署函数控制台冷启动 `wechat.msgSecCheck` 返回预期 JSON，无 `Cannot find module 'wx-server-sdk'` 错误。

---

## 2. 优先级与依赖路线总览

```text
Phase 0 (P0 立即)           Phase 1 (P0 省配额)             Phase 2 (P1 稳结构)
WCA-01 到期/128MB/告警 ──┐
WCA-02 远端熔断开关    ──┼─▶ WCA-04 boot.sync 五合一 ──┐
WCA-03 Pass1 真机收口  ──┘   WCA-05 doc.batchSave     ──┼─▶ WCA-08 微内核+插件拆分 ──┐
                             WCA-06 热缓存+本地TTL    ──┤   WCA-09 中间件(限流/校验) ──┼─▶ Phase 3 (P1)
                             WCA-07 配额回归单测      ──┘   WCA-10 check:cloud-arch ──┤   WCA-12 原子事务
                                                            WCA-11 双环境+preflight ──┘   WCA-13 经济权威
                                                                                          WCA-14 合规升级
                                                                                          WCA-15 云存储
                                                                                                │
                                                                                                ▼
                                                                                          Phase 4 (P2)
                                                                                          WCA-16..19 持续扩展与迁出
```

---

## 3. 拍板决策记录（2026-12-13 用户已拍板：`A / A / A`）

用户已于 **2026-12-13** 确认以下 3 项关键决策，首轮施工已拆单落盘至 [production/specs/beads-cloud-quota-optimization/](../specs/beads-cloud-quota-optimization/spec.md)（**`WXG-T-1267`**）：

1. **首轮施工切分 → ✅ 已拍板选项 A**：
   - 先立单包 **`WXG-T-1267`** 一次性打通 **Phase 0（`WCA-02` 远端熔断开关与客户端护栏）+ Phase 1（`WCA-04..07` 省配额核心重构与配额回归单测）**，优先将单 DAU 配额消耗压降 75%+，随后再推进 Phase 2 微内核拆分（`WCA-08..11`）。
   - ~~选项 B（先拆微内核）/ 选项 C（暂缓重构）~~ 不采纳。
2. **经济权威（`WCA-12` + `WCA-13`）上线节奏 → ✅ 已拍板选项 A**：
   - 首版轻量化上线维持「本地先行 + CRDT + 服务端校时」（省配额、零阻塞）；`db.runTransaction` 与 `ledger.commit` 服务端权威账本留待首版过审及商业化防刷阶段启动。
   - ~~选项 B（首发前全切服务端账本）~~ 不采纳。
3. **公告/远端配置静态化（`WCA-06`）首期载体 → ✅ 已拍板选项 A**：
   - 首期采用「云函数热容器 120s 内存缓存 + `boot.sync` 版本指纹 `notModified` + 客户端本地 TTL 缓存」，免运维静态文件且消除 95% 公共表 DB 读；云存储 CDN 静态化作为规模起量后的平滑演进项保留。
   - ~~选项 B（首期即迁云存储 CDN）~~ 不采纳。

---

## 4. 变更记录

| 日期 | 变更摘要 |
|---|---|
| **2026-12-13** | 初版建档（`WXG-T-1266`）：基于仓内 ADR-0039/0040 与 `WXG-T-1202`/`1264`/`1265` 实证现状，提出 5 阶段 19 项（`WCA-01..19`）微信小游戏云开发架构演进 TODO 路线图与 3 项待拍板决策。 |
| **2026-12-13** | 用户拍板 **A / A / A**，落盘首轮施工交接包 `production/specs/beads-cloud-quota-optimization/{spec,tasks,checklist}.md`（**`WXG-T-1267`**，覆盖 `WCA-02` + `WCA-04..07`，零改动 `packages/framework/src/**` 与 `beads-game.ts`）。 |
| **2026-12-13** | **`WXG-T-1267` 盲审 PASS 收口**：施工 `61b53deb` + 审查追 `T-Fix-01..04` `a9eb2948` + 返工 `8985e29a`，复审零 P0/P1/P2；`WCA-02`、`WCA-04..07` 全部按实证勾选（定向 29+97 绿、`build-cloud-gateway --check` 24.9 KB、`verify` **26/26 全绿**）；云函数需人工经开发者工具 GUI 重新上传部署新版 `game-gateway`。 |
