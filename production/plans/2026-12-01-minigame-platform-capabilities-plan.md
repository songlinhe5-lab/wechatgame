# 多平台云服务调研与微信小游戏能力接入规划（TODO 跟进单）

- **创建日期**：2026-12-01
- **状态**：进行中（持续跟进实现与真机验收）
- **关联文档**：
  - [ADR-0035 · 好友排行榜走微信开放数据域](../../docs/architecture/adr/ADR-0035-minigame-open-data-domain-friend-leaderboard.md)
  - [ADR-0039 · 多平台云服务抽象与用户数据同步](../../docs/architecture/adr/ADR-0039-multi-platform-cloud-and-user-data-sync.md)
  - [ADR-0040 · 六层能力解耦与冻结门禁](../../docs/architecture/adr/ADR-0040-layered-architecture-and-frozen-contracts.md)
  - [ADR-0041 · L0 运行期核心契约扩展](../../docs/architecture/adr/ADR-0041-core-runtime-contracts-and-renderer-pipeline.md)
  - [beads · 发布通道前置清单](../release/beads/launch-prerequisites.md)

---

## 1. 多平台小游戏云服务横向调研

| 平台 | 官方云服务 | 核心能力与通信原语 | 鉴权与身份 | 免 `request` 域名备案 | 官方文档入口 | 仓内适配落点 |
|---|---|---|---|---|---|---|
| **微信小游戏** | **云开发（CloudBase）** / **微信云托管** | `wx.cloud.callFunction` / 云数据库 / 云存储 CDN；云托管支持 Docker 全语言与弹性扩缩容 | 微信私有协议天然注入 `OPENID`，零前端密钥 | **是** | [微信开放文档官网](https://developers.weixin.qq.com/)（小游戏 → 开发 → 云服务）<br>[微信云开发快速入门](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/basis/getting-started.html) | `WechatCloudBaseProvider` + `WechatCloudExtension` + `cloud/gateway/src/adapters/wechat-cloudfunction.ts` |
| **抖音小游戏** | **抖音云（云托管 / 云函数）** | 容器托管 `cloud.callContainer`（单次超时 15s）；云函数（Node.js 14 CommonJS）、云数据库 | 网关自动注入 `X-TT-OPENID`，开平接口走内网专线 | **是** | [抖音开放平台官网](https://developer.open-douyin.com/)（文档中心 → 小游戏 → 抖音云 / 云函数） | `DouyinCloudProvider` + `DouyinCloudExtension` + `cloud/gateway/src/adapters/douyin-container.ts` |
| **支付宝小游戏** | **支付宝小程序云（Serverless）** | 云函数（IDE / `@minidev-plugin/cloud-function`）、云数据库、文件存储、定时/HTTP 触发器 | 通道 `login()` 换身份，支持 Cocos 等引擎集成 | **是** | [支付宝开放平台文档中心](https://opendocs.alipay.com/)（搜索「小程序云 / 云开发 / 云函数」） | 二期按 `MiniGameDriver` + `CloudPort` 扩展 |
| **快手小游戏** | **无原厂内置 CloudBase** | 官方默认通过 `ks.request` 对接自建后端，或使用第三方 BaaS（如知晓云）/ 标准 HTTP 云函数 | 自建后端 `login()` 换签发 Token | **否**（需配置合法域名） | [快手开放平台官网](https://open.kuaishou.com/)（文档中心 → 快手小游戏开发指南） | `PrivateHttpBackendProvider` + `cloud/gateway/src/adapters/node-http.ts` |

> **架构铁律**：上层玩法与 `games/*` 仅依赖 L0 `CloudPort` / `SocialPort` / `AdService` 契约，禁止出现 `wx.*` / `tt.*` / `ks.*` 或数据库查询语法。

---

## 2. 微信小游戏三大能力规划与现状差距

### 2.1 能力 A · 微信云服务（进度 / 货币 / 公告 / 时钟校准）

- **已落地**：
  - 核心层：`SessionService`、`SyncedSaveStore`（CAS 乐观锁 + 指数退避 + 幂等 flush）。
  - 业务层：`games/beads/src/game/cloud-sync.ts`（单调合并存档 & 经济资产）与 `beads-shell.ts` 启动/后台同步钩子；`[WXG-T-1202]` 追加远端公告（`fetchAnnouncements`）与远端开关（`fetchRemoteConfig`）消费口（远端优先、失败静默回退本地表）。
  - 平台与网关：`WechatCloudBaseProvider`、`cloud/gateway/src/router.ts`、`wechat-cloudfunction.ts`；`[WXG-T-1202]` 追加 `WechatCloudDbStore`（wx-server-sdk 云数据库适配 + CAS + 幂等账本）、`wechat-entry.ts`（云函数 `main` 入口）、`tools/scripts/build-cloud-gateway.mjs`（一键打包 + `--check`）与 `wechat/collections-schema.json` 集合权限模板。
  - 配置注入：`[WXG-T-1202]` `resolveBeadsPlatformConfig` + `BeadsBootstrap` 读 `globalThis.__WXGAME_PLATFORM_CONFIG__` + `build-cocos.mjs::stagePlatformConfig`（`.env.local`/CI 环境变量构建期注入，⛔ 仓内零敏感值）。
- **关键差距**：仅剩正式 AppID 与 CloudBase `envId`（TODO-PRE-01..03）与真机部署复验（TODO-CLD-02/05/06）。上线前静态预检入口：`pnpm run preflight:wechat`（`--strict` 为发布硬门，`WXG-T-1264`）；真机验收统一走 `production/release/beads/wechat-device-acceptance-runbook.md`。

### 2.2 能力 B · 微信好友关系链（开放数据域好友榜）

- **已落地**（技术方案纠偏：实际落地 = **`opendata/` 子域 + `blit-carrier` 载体**，非原设想 Cocos `WXSubContextView`；详见 `production/archive/2026-12-01-wxg-t-1143-s5-weapp-opendata.md` 与 ADR-0035 §5）：
  - 协议与架构：`ADR-0035` 决议、L0 `HostToOpenData` / `OpenDataToHost`、`SocialPort.openData` 与 `SocialPort.submitRankScore`。
  - 业务侧：`RankPanel`（`games/beads/src/systems/rank-panel.ts`）及主菜单/结算榜布局；`WechatMiniGameDriver` 真实 `postMessage` / `setUserCloudStorage`（`WXG-T-1143/1144`）；`openDataContext` 构建注入（`build-opendata.mjs`，`WXG-T-1190`）；子域 Canvas2D 榜单绘制经 blit 载体上屏。
- **关键差距**：真机同玩好友榜实帧验收（`TODO-SOC-06` `[R]`，待正式账号）。

### 2.3 能力 C · 微信小游戏广告接入（流量主变现）

- **已落地**：
  - 服务层：`DefaultAdService`（支持 `rewarded` 与 `interstitial`、音频暂停恢复钩子、埋点；`[WXG-T-1202]` 补齐激励 `show()` 失败 `load() -> show()` 重试单测、插屏 `_busy` 互斥锁 + `onBeforeShow`/`onAfterShow` 幂等成对、`ad_preload` 埋点）、`BEADS_AD_PLACEMENTS`（**纠偏 2026-12-13：9 激励位** = fail-continue / tray-expand / stamina-refill / powerup-window / powerup-random / powerup-tray / clear-double-coins / material-trial / **bot-assist（`WXG-T-1248` 新增）** **+ 1 插屏位** natural-break）。
  - 驱动与分发：`WechatMiniGameDriver` 已封装 `createRewardedVideoAd` / `createInterstitialAd`；`effects-dispatch.ts` 小游戏腿走 `capabilities.ads`；自然断点插屏频控三闸（`WXG-T-1191`）；`[WXG-T-1202]` 局内激励失败统一 `AD_UNAVAILABLE_HINT` 轻提示。
  - 埋点：`AnalyticsPort` IAA 全漏斗（`iaa:offer/click/rewarded/dismissed/error` + `ad_preload/ad_show/ad_complete/ad_skip/ad_error/interstitial_show`，`WXG-T-1191` + `WXG-T-1202`）。
- **关键差距**：仅剩流量主权限与真实 `adUnitId`（TODO-PRE-04，注入通道 `WXG-T-1202` 已就绪）；真机全位验收（TODO-AD-06 `[R]`）；Banner / 原生模板（TODO-AD-03）**移入二期**（用户 2026-12-07 拍板 Q2-A，不动 L0 契约）。

---

## 3. 可执行 TODO List（持续跟进）

### Track 0 · 平台账号与资质前置（USER 主导）

- [ ] **TODO-PRE-01**：完成正式微信小游戏账号注册与主体/软著/ICP 备案（替代当前测试号 `wx8cf9f756e5390749`，详见 `launch-prerequisites.md`）。**〔2026-12-13 USER 裁定：正式 AppID 已取得（脱敏 `wxc4****c916`，原值只住本机 `.env.local`）；主体认证/小游戏备案/软著等提审资质仍 `[待核实]`，故本项不整单勾结〕**
- [ ] **TODO-PRE-02**：获取正式 `AppID` 与上传密钥并配置出口 IP 白名单，在微信后台授权 Cocos 引擎插件。**〔2026-12-13：AppID + 上传私钥已就位本机 `.env.local`（`WECHAT_APPID`/`WECHAT_PRIVATE_KEY_PATH`，⛔ 不入仓）；「Cocos 引擎」插件授权 ✅ 已添加（USER 确认）；出口 IP 白名单待开通〕**
- [ ] **TODO-PRE-03**：开通微信云开发环境，记录 `envId`（用于 `game-gateway`）。
- [ ] **TODO-PRE-04**：达到流量主开通门槛后开通流量主，创建激励视频 / 插屏 / 原生模板广告位并记录 `adUnitId`。

### Track 1 · 微信云服务接入（CloudBase + `cloud/gateway`）

- [x] **TODO-CLD-01**：为 `cloud/gateway/` 增加微信云函数打包入口与构建脚本（导出 `main(event, context)`，包含 `package.json` 依赖声明与 `wx-server-sdk` 适配器）。**〔WXG-T-1202 已落码〕** `wechat-entry.ts` + `WechatCloudDbStore` + `build-cloud-gateway.mjs --check`。
- [ ] **TODO-CLD-02**：在微信云控制台创建 `saves`、`meta`、`config`、`announcements`、`ledger` 集合，并配置「仅服务端/创建者可读写」权限规则。**〔模板已落仓 `wechat/collections-schema.json`（WXG-T-1202）；控制台实操 + 真机复验待正式 `envId`（TODO-PRE-03），未真机验证〕**
- [x] **TODO-CLD-03**：在 `BeadsBootstrap`（或宿主配置文件，密钥与 `envId` 不入敏感明文）接入 `PlatformConfig.backend = { mode: 'wechat-cloud', envId, gatewayFunction: 'game-gateway' }`。**〔WXG-T-1202〕** 构建期 `.env.local`/环境变量 → `platform-config.js` 注入通道已落码（仓内留空占位）。
- [x] **TODO-CLD-04**：补齐客户端与网关端集成自检：断网离线开局不阻塞、弱网重启后单调合并恢复、服务端校时（防本地改表白嫖体力/签到）。**〔WXG-T-1143 + WXG-T-1202 Node 单测覆盖；真机腿并入 CLD-05〕**
- [ ] **TODO-CLD-05**：真机验证远端公告（`fetchAnnouncements`）不发版热更新与远端开关（`fetchRemoteConfig`）生效路径。**〔数据消费口与回退契约已落码（WXG-T-1202，Node 单测绿）；未真机验证，待正式账号〕**
- [ ] **TODO-CLD-06**：接入 `WechatCloudExtension` 内容安全校验（`msgSecCheck`）与云存储临时链接能力。**〔代码面已随 `WXG-T-1264` 落码：网关 `wechat.msgSecCheck` 路由 + `createWxSdkMsgSecChecker`（v2 fail-closed）+ `WeappPlatform.createWechatCloudExtension()` 工厂 + Node 端到端联调单测绿；真机验 `msgSecCheck` 待正式账号，见 `production/release/beads/wechat-device-acceptance-runbook.md` §1〕**

### Track 2 · 微信好友关系链（开放数据域 `ADR-0035` S-4 / S-5）

- [x] **TODO-SOC-01（S-5a）**：在 `WechatMiniGameDriver` 实现真实 `createOpenDataProvider()`（封装 `wx.getOpenDataContext().postMessage`）与 `submitRankScore`（封装主域 `wx.setUserCloudStorage`，单 KV ≤ 1KB）。**〔WXG-T-1143/1144 已落码〕**
- [x] **TODO-SOC-02（Q2）**：实现 `scope.WxFriendInteraction` 授权状态检查与主域引导流程（拒绝授权后通过 `wx.openSetting` 兜底提示，不崩溃、不阻塞对局）。**〔WXG-T-1144 已落码；真机引导复验并入 SOC-06〕**
- [x] **TODO-SOC-03（S-4a）**：建立独立轻量 `openDataContext/` 子域入口脚本（零引用 `@wxgame/framework` / Cocos），实现 `wx.onMessage` 消费 `init` / `rank:query` / `rank:refresh` / `render:resize` / `render:visible`。**〔WXG-T-1143/1190；纠偏：子域住在 `games/beads/opendata/`，esbuild 单文件装配件由 `build-opendata.mjs` 注入产物〕**
- [x] **TODO-SOC-04（S-4b）**：子域实现 `wx.getFriendCloudStorage` 排序与 `sharedCanvas` 绘制（按 `pixelRatio` 缩放避免模糊，视觉对齐 `beads` 木牌主题）。**〔WXG-T-1190；上屏通道纠偏 = blit-carrier 纹理搬运而非 Cocos `WXSubContextView`〕**
- [x] **TODO-SOC-05（S-5b）**：在 Cocos 构建模板中配置 `game.json` 的 `"openDataContext": "openDataContext"`，并在主域榜容器挂接 `WXSubContextView` 组件与显隐同步。**〔WXG-T-1190：`build-cocos.mjs::bundleOpenData + patchOpenDataContext` 已接；主域挂载改走 blit-carrier（见上）〕**
- [ ] **TODO-SOC-06**：在 Node 单测补齐 `WechatMiniGameDriver` 的 `openData` / `setUserCloudStorage` mock 覆盖，并在微信真机完成同玩好友榜单实帧验收。**〔Node mock 腿已随 WXG-T-1143/1190 落码；真机实帧 = 未真机验证，待正式账号〕**

### Track 3 · 微信广告接入与商业化护栏（`AdService`）

- [x] **TODO-AD-01**：完善 `DefaultAdService` 激励视频展示失败后的 `load() -> show()` 一次自动重试逻辑，保证仅 `isEnded === true` 才返回 `rewarded`（Node 单测覆盖）。**〔重试 + 单测 + 局内 `AD_UNAVAILABLE_HINT` 轻提示：WXG-T-1202〕**
- [x] **TODO-AD-02**：在 `games/beads` 接入插屏广告自然断点触发与冷却/每日频控策略（`capabilities.ads.showInterstitial`，受 `CooldownTimer` 控制）。**〔WXG-T-1191 已落码；`_busy` 互斥 + 音频钩子成对补强：WXG-T-1202〕**
- [ ] **TODO-AD-03（移入二期）**：按需在 L0/L2/L3 扩展 Banner / 原生模板广告（`wx.createCustomAd` / `wx.createBannerAd`）显隐与 `onResize` 安全区避让接口（避开底部托盘与 CTA 按钮）。**〔用户 2026-12-07 拍板 Q2-A：本期不动 L0 契约，二期另立单〕**
- [x] **TODO-AD-04**：将正式 `adUnitId` 映射表接入宿主 `PlatformConfig.adUnitIds` 与 `interstitialAdUnitIds`，并开启 `PlatformInfo.rewardedAdConfigured` 自动探测。**〔WXG-T-1202：白名单解析 + 构建期注入通道已落码；真实 `adUnitId` 值待 TODO-PRE-04〕**
- [x] **TODO-AD-05**：接入 `AnalyticsPort` 广告全漏斗埋点（`ad:preload` / `ad:show` / `ad:rewarded` / `ad:skipped` / `ad:error`）。**〔WXG-T-1191 漏斗 + WXG-T-1202 `ad_preload`/`interstitial_show` 补齐〕**
- [ ] **TODO-AD-06**：真机预览验证全部 **9 激励 + 1 插屏**逻辑广告位（`fail-continue`、`tray-expand`、`stamina-refill`、`powerup-window/random/tray`、`clear-double-coins`、`material-trial`、`bot-assist`、`natural-break`）的音频暂停/恢复与奖励发放。**〔未真机验证，待流量主 `adUnitId`；逐位清单见 `production/release/beads/wechat-device-acceptance-runbook.md` §3〕**

### Track 4 · 多平台横向扩展（二期）

- [ ] **TODO-MULTI-01**：基于 `DouyinCloudProvider` + `cloud/gateway/src/adapters/douyin-container.ts` 验证抖音云托管容器联调与 `DouyinCloudExtension` 侧边栏复访发奖。
- [ ] **TODO-MULTI-02**：补齐 `MiniGameDriver` 对快手小游戏（`ks`）的最小驱动与 `PrivateHttpBackendProvider` HTTP 网关接入。
- [ ] **TODO-MULTI-03**：评估并按需扩展支付宝小游戏云函数适配。

### Track 5 · 真机性能与校准接账（2026-12-13 归档移交）

> 来源：三份规划件代码面全落已移入 `production/archive/`（`2026-10-26-arch-review-weapp-framework-and-beads.md` / `2026-12-01-beads-gameplay-research-and-optimization.md` / `wxg-t-226-tint-pipeline-plan.md`），其**余真机腿**统一挂本 Track，阻塞前置 = Track 0。

- [ ] **TODO-DEV-01**：真机帧率实测（原 arch-review TODO-15，关闭 R1 风险）+ tint V-8 三读数（T2' wx composite / T3' 命令带宽 / T4' 低端机帧时间，ADR-0028 §5 通过线）+ TODO-16 菜单静止帧短路随本项复评。〔测量单 v1.2 与低端机已就位，卡 = 正式账号 + 后台核实 AppID 插件资格〕
- [ ] **TODO-DEV-02**：真机大倍率触控采样率与 `ShellPerfProbe` 帧间隔压测取证（原 gameplay-research TODO-UX-04，惯性/飞行池验证）。
- [ ] **TODO-DEV-03**：基于真机/外部玩家首通 `t_act` 样本全池倒计时二次校准（原 gameplay-research TODO-LV-04，含 `LEVEL_TIME_MAX` 2500s 开发暂放宽值回收）。〔规格包已在 `production/specs/beads-lv04-timing-recalib-gate/`〕
- [ ] **TODO-DEV-04**：架构重构 Wave D1–D3 性能提速的**真机帧率/GC 复验**（原 `2026-12-21-beads-architecture-refactor-plan.md` 真机 `[R]` 腿；Node `[N]` 口径已实证 `snapshot p50 -65%~-83%`、`ops maxOpMs -48%~-54%`、`SolverFx` 定长池零分配，真机/开发者工具口径未测）。〔2026-12-24 规划归档移交；来源件已入 `production/archive/`（§5.5.1）；阻塞前置 = Track 0〕

---

## 4. 变更与跟进记录

| 日期 | 变更摘要 |
|---|---|
| **2026-12-01** | 初版建档：汇总微信/抖音/支付宝/快手云服务调研与官方入口，盘点仓内云服务、开放数据域、广告底座现状，拆解 Track 0–4 共 22 项 TODO。 |
| **2026-12-07** | `WXG-T-1202` 源码级对账回写：CLD-01/03/04、SOC-01..05、AD-01/02/04/05 按实证勾选（附任务号）；Track 2 技术方案纠偏（`opendata/` 子域 + blit-carrier，非 `WXSubContextView`）；Track 3 广告位纠偏（8 激励 + 1 插屏）；`TODO-AD-03` 移入二期（用户拍板 Q2-A）；CLD-02/05、SOC-06、AD-06 真机项显式标「未真机验证，待正式账号」。 |
| **2026-12-13** | 用户令「完成的请归档」：arch-review（2026-10-26）、gameplay-research（2026-12-01）、tint 管线（WXG-T-226）三份规划件代码面全落，移入 `production/archive/`；其余真机腿（TODO-8 联调、TODO-15/16、V-8、UX-04、LV-04）接账为 **Track 5 TODO-DEV-01..03**；本单与 phase1 玩法规划（2026-12-10）留 `production/plans/` 继续活跃跟进。 | |
| **2026-12-24** | 用户令「归档 Wave F 规划」：`2026-12-21-beads-architecture-refactor-plan.md`（v3.0，一期 + Wave F Batch 1–5 全闭合，宿主 976L 退出拆分候选）与 `beads-refactor-baseline.md` 移入 `production/archive/`（WXG-T-1413/1414 闭合批，`45c0abab0`/`2e9dca643`）；其真机 `[R]` 腿（Wave D1–D3 帧率/GC 复验）接账为 **Track 5 TODO-DEV-04**。 | |
| **2026-12-13** | `WXG-T-1264` 微信首发收口包：`TODO-CLD-06` 代码面落码（网关 `wechat.msgSecCheck` 路由 + `createWxSdkMsgSecChecker` + `WeappPlatform.createWechatCloudExtension()`，Node 端到端联调绿）；新增上线前预检 `pnpm run preflight:wechat`（广告位白名单动态派生，守 K-174）与真机验收总控单 `production/release/beads/wechat-device-acceptance-runbook.md`；Track 3 广告位计数纠偏 **8→9 激励**（补 `bot-assist`，来源 `WXG-T-1248`）。 | |
| **2026-12-13** | USER 裁定 Track 0 口径刷新：**正式 AppID 已取得**且上传私钥已配置于本机 `.env.local`（脱敏 `wxc4****c916`，⛔ 原值严禁入仓）；TODO-PRE-01/02 改标「部分完成 + 待核实」，剩余阻塞收窄为后台三核实（Cocos 引擎插件授权 / 出口 IP 白名单 / 好友互动数据）+ TODO-PRE-03 云开发 + TODO-PRE-04 流量主。`launch-prerequisites.md` §0/§1.1/§1.2 与 `memory/MEMORY.md` §已知限制同步回写。 | |
| **2026-12-14** | USER 裁定方案 A（首发无广告形态）：preflight `ad-rewarded` / `ad-interstitial` 两项 BLOCKED 属 TODO-PRE-04 外部前置（流量主门槛未达），**不降级、不占位**；首发以空 `adUnitId` 构建上传开发版——运行时实证 `packages/framework/src/core/ads/ad-service.ts:92-94` 未配位 ⇒ 激励 `{status:'unavailable',reason:'unconfigured'}`、插屏 no-op，玩法 fail-continue 零抛错。`pnpm run preflight:wechat -- --strict` 维持为**广告版本上线硬门**；达到流量主门槛后回填真实 `adUnitId` 重构建再发版。当日晚些：开发版 **0.1.0** 已经微信开发者工具 CLI `upload` 上传成功（主包 2.2 MB / 总包 6.8 MB，`check:size` 达标；产物 = 08:42 release 构建、含 `8985e29a` T-Fix 代码，08:52 CLI 重跑假绿——实为 Agent 沙箱拦截 CocosCreator 用户数据目录写入（`~/Library/Application Support/CocosCreator/**` EACCES），编辑器崩在启动层 `(0, browser_1.init) is not a function`；引擎产物 mtime 未刷新，仅注入件更新。判真看 mtime + 日志体量；本机构建须沙箱外执行）。云函数 `game-gateway` GUI 部署（云端安装依赖）与真机验收仍待办。 | |
