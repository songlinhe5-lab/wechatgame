# 微信首发预检与云扩展闭环 Spec（TODO-CLD-06 + 上线 preflight + 真机验收总单）

- **Feature**: `beads-wechat-launch-preflight-and-cld06`
- **Task ID**: `WXG-T-1264`
- **Target**: `cloud | framework | beads | tools`
- **Orchestration Mode**: `跨域编排子包`（阶段 0 诊断：横跨 `cloud/gateway` 微信云函数网关 + `packages/framework/src/platform` 微信平台扩展接线 + `tools/scripts` 上线前预检工具 + `production/release/beads` 真机验收总单与 `production/plans` 规划对账；按依赖拓扑收敛为单一交接包）
- **Base Commit**: `7322f7d1c3f1b0f73f73df53964796c94734af49`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`（Track 0–5 源规划单）
  - `docs/architecture/adr/ADR-0039-multi-platform-cloud-and-user-data-sync.md`（多平台云抽象与扩展隔离）
  - `docs/architecture/adr/ADR-0040-layered-architecture-and-frozen-contracts.md`（L0 冻结门禁；**本期零改动 `contracts/**`**）
  - `docs/architecture/control-manifest.md §0/§2/§10`（L1–L5、热路径零分配、密钥零入仓）
  - `games/beads/src/config/ad-placements.ts`（现役 9 激励 + 1 插屏广告位唯一真源，含 `WXG-T-1248` 新增 `bot-assist`）
  - `production/release/beads/launch-prerequisites.md`（Track 0 平台账号与资质前置清单）
  - `knowledge/lessons/process-ledger.md`、`cross-ide.md`、`toolchain.md`、`engine-cocos-build.md`、`criteria-measure-evidence.md`（命中条目：`K-035`/`K-045`/`K-046`/`K-111`/`K-174`/`K-189`/`K-243`/`K-251`）

---

## 1. Why

对 `2026-12-01-minigame-platform-capabilities-plan.md` 做阶段 0 源码级诊断后确认：微信一期代码主体已于 `WXG-T-1143/1144/1190/1191/1202` 落码，剩余阻塞集中在 **Track 0 正式账号 + 物理真机**；而**今天不依赖正式账号即可纯工程闭环**的微信首发缺口有 3 处：

1. **`TODO-CLD-06` 断链**：客户端 `WechatCloudExtension`（`packages/framework/src/platform/minigame/extensions/wechat-cloud-ext.ts`）已调用 `action: 'wechat.msgSecCheck'`，但 `cloud/gateway/src/router.ts` 尚无该路由（直接返回 `UNKNOWN_ACTION`）、`wechat-entry.ts` 未接入 `wx-server-sdk` 内容安全适配器、`WeappPlatform` 缺少零 L0 变更的 `createWechatCloudExtension()` 工厂入口与端到端联调单测。
2. **上线前配置自检缺失 + 广告位计数漂移**：`.env.local` 缺可追踪的零敏感示例模板（`.env.local.example`），拿到正式 AppID / `envId` / `adUnitId` 后缺少一键静态预检（拦阻测试号 `wx8cf9f756e5390749`、脏键拼写、缺失广告位、集合权限错误）；且 `WXG-T-1248` 新增 `bot-assist` 后现役已为 **9 激励 + 1 插屏**，规划单仍记旧值「8 激励」。
3. **真机验收项散落**：`TODO-CLD-02/05`、`TODO-SOC-06`、`TODO-AD-06`、`TODO-DEV-01..03` 分布在 4 个 Track 中，缺少一份拿到正式账号即可按序执行与回填实测读数的统一真机验收总控单。

用户于 2026-12-13 拍板：**方案 A**（微信首发收口包）+ **严格保持零改 L0 契约 & 零新增 `packages/framework/src/` 与 `games/beads/src/` 下 `.ts` 文件**（无编辑器环境直接过全量门禁）。

---

## 2. What Changes

- `cloud/gateway/src/{types,router,wechat-entry}.ts` 与 `cloud/gateway/src/adapters/wechat-cloudfunction.ts`：
  - 新增 `wechat.msgSecCheck` 网关路由、可注入 `WechatMsgSecChecker` 契约与 `createWxSdkMsgSecChecker`（对接 `wx-server-sdk` `openapi.security.msgSecCheck` v2 协议，缺失时 fail-closed）。
- `packages/framework/src/platform/weapp.ts`（+ `pnpm run framework:sync` 更新 `beads`/`breakout` 双端镜像）：
  - 新增 `WeappPlatform.createWechatCloudExtension(): WechatCloudExtension` 工厂方法（零改 L0 契约、零新增 `src/*.ts`）。
- `.env.local.example`、`tools/scripts/check-wechat-launch-preflight.mjs`、`package.json`：
  - 落盘零敏感环境变量模板；
  - 新增微信首发上线前预检脚本与 `pnpm run preflight:wechat` 入口（动态从 `games/beads/src/config/ad-placements.ts` 派生广告位白名单，守 `K-174`；支持默认开发态与 `--strict` 发布硬门；输出全量脱敏，零密钥泄漏）。
- `production/release/beads/wechat-device-acceptance-runbook.md` & `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`：
  - 落盘统一真机验收总控单（覆盖 `TODO-CLD-02/05/06`、`TODO-SOC-06`、`TODO-AD-06`、`TODO-DEV-01..03`，含空白实测记录表，⛔ 禁止预填假通过）；
  - 回写源规划单 `TODO-CLD-06` 代码面状态、纠偏 8→9 激励位并挂接新工具与总控单链接。
- 测试补齐：`packages/framework/tests/core/{cloud-gateway-wechat,wechat-launch-preflight}.test.ts`、`packages/framework/tests/platform/cloud-providers.test.ts`。

---

## 3. 接口、数据与数值契约

> ⛔ **L0 契约零改动**：`packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json` 严禁修改；
> ⛔ **零新增引擎侧 `.ts`**：禁止在 `packages/framework/src/` 或 `games/*/src/` 新增 `.ts` 文件（防缺 `.ts.meta` 违 L1）。

### 3.1 `cloud/gateway` 微信内容安全路由（`TODO-CLD-06`）

- **`cloud/gateway/src/types.ts`** 新增导出：
  ```ts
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
  ```
- **`cloud/gateway/src/router.ts`**：
  - 签名向后兼容扩展：`export async function handleGatewayRequest(req: GatewayRequest, user: GatewayUser | null, store: GatewayStore, clock: () => number = () => Date.now(), extensions?: GatewayExtensions): Promise<GatewayResponse>`。
  - 新增 `req.action === 'wechat.msgSecCheck'` 分支（位于 `if (!user)` 鉴权门之后）：
    - 渠道校验：`user.channel !== 'wechat'` ⇒ `{ ok: false, code: 'FORBIDDEN', error: 'wechat channel required' }`；
    - 负载校验：`payload` 非对象、或 `content` 非字符串 / `trim().length === 0` / `content.length > 2500` ⇒ `{ ok: false, code: 'BAD_REQUEST', error: '...' }`；
    - 场景校验：`scene` 省略时默认 `2`；显式传入须为整数且属于 `1 | 2 | 3 | 4`（微信内容安全 v2 规范：1 资料 / 2 评论 / 3 论坛 / 4 社交日志），否则 ⇒ `{ ok: false, code: 'BAD_REQUEST', error: 'invalid scene (expected 1..4)' }`；
    - 未注入 checker：`!extensions?.checkWechatContentSecurity` ⇒ `{ ok: false, code: 'NOT_CONFIGURED', error: 'wechat.msgSecCheck checker not configured' }`；
    - 提取 `openId`：若 `user.uid.startsWith('wx:')` 取 `user.uid.slice(3)`，否则取 `user.uid`；若 `openId` 为空 ⇒ `{ ok: false, code: 'UNAUTHORIZED', error: 'invalid wechat openid' }`；
    - 执行校验：`try { const res = await extensions.checkWechatContentSecurity({ openId, content, scene }); return { ok: true, data: { pass: Boolean(res.pass), ...(res.label !== undefined ? { label: res.label } : {}), ...(res.suggest !== undefined ? { suggest: res.suggest } : {}) } }; } catch (e) { return { ok: false, code: 'SEC_CHECK_FAILED', error: e instanceof Error ? e.message : String(e) }; }`。
    - 响应形状严格匹配 `WechatCloudExtension.checkContentSecurity()` 消费口径 `{ ok: true, data: { pass: boolean } }`。
- **`cloud/gateway/src/adapters/wechat-cloudfunction.ts`**：
  - `WechatCloudFunctionDeps` 增加可选 `readonly checkWechatContentSecurity?: WechatMsgSecChecker`；
  - 调用 `handleGatewayRequest` 时透传 `{ checkWechatContentSecurity: deps.checkWechatContentSecurity }`。
- **`cloud/gateway/src/wechat-entry.ts`**：
  - `WechatMainDeps` 增加可选 `readonly checkWechatContentSecurity?: WechatMsgSecChecker`；
  - 扩展内部 `WxServerSdkLike` 增可选 `openapi?: { security?: { msgSecCheck?(opts: { openid: string; scene: number; version: 2; content: string }): Promise<{ errCode?: number; result?: { suggest?: string; label?: number } }> } }`；
  - 导出纯适配器工厂：`export function createWxSdkMsgSecChecker(sdk: { openapi?: { security?: { msgSecCheck?: (opts: { openid: string; scene: number; version: 2; content: string }) => Promise<{ errCode?: number; result?: { suggest?: string; label?: number } }> } } }): WechatMsgSecChecker`：
    - 缺失 `openapi.security.msgSecCheck` 时 fail-closed 返回 `{ pass: false, error: 'openapi.security.msgSecCheck unavailable' }`；
    - 调用时固定传 `version: 2`、`openid: input.openId`、`scene: input.scene`、`content: input.content`；
    - 仅当 `(res?.errCode ?? 0) === 0 && res?.result?.suggest === 'pass'` 时返回 `{ pass: true, suggest: 'pass', ...(typeof res?.result?.label === 'number' ? { label: res.result.label } : {}) }`，其余（`review`/`risky`/非零 `errCode`/缺 `result`）一律 fail-closed 返回 `pass: false`。
  - `buildRuntimeMain()` 注入 `checkWechatContentSecurity: createWxSdkMsgSecChecker(sdk)`。

### 3.2 `WeappPlatform` 微信云扩展工厂（零 L0 变更）

- **`packages/framework/src/platform/weapp.ts`**（复用既有类，不改 `Platform` 接口与 `contracts/**`）：
  - 新增方法：`createWechatCloudExtension(): WechatCloudExtension`
  - 行为：
    - `gatewayFunction` 取 `this._config.backend?.mode === 'wechat-cloud' && this._config.backend.gatewayFunction ? this._config.backend.gatewayFunction : 'game-gateway'`；
    - 若 `this._wx?.cloud?.init` 存在且配置了 `envId`（`this._config.backend?.mode === 'wechat-cloud' ? this._config.backend.envId : this._config.cloudEnvId`），以幂等标志避免重复 `init`（或与 `WechatCloudBaseProvider` 兼容仅初始化一次）；
    - 返回 `new WechatCloudExtension(this._wx?.cloud, gatewayFunction)`；离线 / 无 `wx.cloud` 时仍返回实例且 `isAvailable() === false`，所有方法安全降级不抛错。
  - **严格禁令**：`WechatCloudExtension` 绝不反向导入 `packages/framework/src/core/**`（ADR-0039 DEC-2 铁律）。

### 3.3 微信首发 `preflight` 预检脚本契约

- **`tools/scripts/check-wechat-launch-preflight.mjs`**（注意：⛔ **不要**内置 `--selftest` 命令行开关，避免触发 `selftests.mjs` 第三类完整性守卫 K-181/K-189；全部单测由 Vitest 承接）：
  - 导出核心纯函数供 Vitest 直接测试：
    ```js
    export const TEST_ONLY_WECHAT_APPID = 'wx8cf9f756e5390749';
    export function maskSecretValue(value) { ... }
    export function parsePlacementKeysFromSource(sourceText) { ... } // 返回 { rewarded: string[], interstitial: string[] }
    export function runWechatLaunchPreflight(options = {}) { ... }
    ```
  - `options` 支持：`{ rootDir?, envFile?, env?, strict?, checkDist? }`（默认 `rootDir = REPO_ROOT`，`envFile = join(rootDir, '.env.local')`，`env = process.env`，`strict = false`，`checkDist = false`）。
  - 返回结构：`{ ok: boolean, strict: boolean, exitCode: 0 | 1, summary: { pass: number, warn: number, blocked: number, fail: number }, checks: Array<{ id: string, status: 'PASS' | 'WARN' | 'BLOCKED' | 'FAIL', message: string }> }`。
  - 校验项（7 项，永不短路，守 `K-036`）：
    1. `appid`：格式 `/^wx[0-9a-f]{16}$/`；为空 ⇒ `BLOCKED`；等于 `TEST_ONLY_WECHAT_APPID` ⇒ `--strict` 下 `FAIL`，默认 `WARN`；格式非法 ⇒ `FAIL`。
    2. `cloud-env`：`WECHAT_CLOUD_ENV_ID` 为空或含占位词（`your-`/`placeholder`/`example`/`xxx` 不区分大小写）⇒ `BLOCKED`（含占位词在 `--strict` 下 `FAIL`）；`WECHAT_CLOUD_GATEWAY_FN` 默认 `game-gateway`，非空时须匹配 `/^[a-zA-Z0-9_-]{1,64}$/`，否则 `FAIL`。
    3. `cloud-schema`：读取 `cloud/gateway/wechat/collections-schema.json`，断言存在 5 集合 `saves` / `meta` / `config` / `announcements` / `ledger`，且 `saves` / `meta` / `ledger` 的 `permissionRules.read === false && permissionRules.write === false`（任一缺失或放开 ⇒ `FAIL`）。
    4. `ad-rewarded`：动态解析 `games/beads/src/config/ad-placements.ts` 中 `BEADS_AD_PLACEMENTS` 全量键（当前 9 项，含 `bot-assist`）；校验 `WECHAT_AD_UNIT_IDS_JSON`：JSON 语法非法或非对象 ⇒ `FAIL`；存在白名单外未知键 ⇒ `FAIL`（防拼写失误静默丢位）；有合法项但缺部分位或值为占位/空串 ⇒ `BLOCKED`（列明缺失键名）；全空 ⇒ `BLOCKED`；全部 9 位非空非占位 ⇒ `PASS`。
    5. `ad-interstitial`：动态解析 `BEADS_INTERSTITIAL_PLACEMENTS` 全量键（当前 1 项 `natural-break`），同口径校验 `WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON`。
    6. `opendata-source`：校验 `games/beads/opendata/src/index.ts` 与 `tools/scripts/build-opendata.mjs` 存在（缺则 `FAIL`；一轮盲审已将原笔误 `opendata/index.ts` 订正为仓内真实路径）。
    7. `gateway-dist`（仅 `checkDist: true` 或 CLI 传 `--check-dist` 时启用）：校验 `dist/cloud-gateway/game-gateway/index.js` 与 `package.json` 存在且 `index.js` 可导出 `main` 函数；否则 `FAIL` 并提示运行 `node tools/scripts/build-cloud-gateway.mjs --check`。
  - **退出码规则**：
    - 默认模式（`strict: false`）：存在任一 `FAIL` ⇒ `exitCode = 1`，否则 `0`；
    - 严格模式（`strict: true`）：存在任一 `FAIL` / `BLOCKED` / `WARN` ⇒ `exitCode = 1`，全 `PASS` 才 `0`。
  - **脱敏红线**：`checks[*].message` 与 CLI 打印文本严禁出现完整 `WECHAT_APPID`、`WECHAT_CLOUD_ENV_ID` 或任何 `adUnitId` 原文（仅显示 `maskSecretValue` 结果如 `wx12****cdef` 或仅显示逻辑键名与计数）。
- **`cloud/gateway/wechat/env.local.example`** & **`package.json`**（一轮盲审裁决缺口 ①：根目录 `.env.local.example` 命中 `check-secrets.mjs` `/^\.env(\.|$)/i` 文件名红线，守 `K-025` 不开豁免，改为无前导点的 `cloud/gateway/wechat/env.local.example`；缺口 ③ 追认：脚本与测试内测试号常量允许拆段拼接规避代码红线）：
  - `cloud/gateway/wechat/env.local.example` 仅含 5 个环境变量空值/安全占位示例（列出全部 9 激励 + 1 插屏逻辑位名，零真实凭证，严禁触发 `check:secrets`），供操作者 `cp cloud/gateway/wechat/env.local.example .env.local`；
  - `package.json` `scripts` 新增 `"preflight:wechat": "node tools/scripts/check-wechat-launch-preflight.mjs"`。

### 3.4 微信真机验收总控单与规划单对账

- **`production/release/beads/wechat-device-acceptance-runbook.md`**：
  - 结构固定为 5 节：`§0 使用前提与一键命令`（`preflight:wechat --strict`、`build-cloud-gateway.mjs --check`、`build:cocos` release 档）、`§1 Pass 1 云开发与热更（CLD-02/05/06）`、`§2 Pass 2 开放数据域好友榜（SOC-06）`、`§3 Pass 3 广告 9 激励 + 1 插屏全位验收（AD-06）`、`§4 Pass 4 真机性能与倒计时校准（DEV-01..03）`、`§5 真机实测回填表`（全空 `[待实测]`，⛔ 不得预填 PASS）。
- **`production/plans/2026-12-01-minigame-platform-capabilities-plan.md`**：
  - 勾选或更新 `TODO-CLD-06`（标注代码面与 Node 端到端联调已随 `WXG-T-1264` 落码，真机验 `msgSecCheck` 待正式账号）；
  - 纠偏 §2.3 与 `TODO-AD-06` 的广告位计数：`8 激励 + 1 插屏` → **`9 激励 + 1 插屏`**（补入 `bot-assist`，来源 `WXG-T-1248`）；
  - 挂接 `preflight:wechat` 与 `production/release/beads/wechat-device-acceptance-runbook.md` 入口，并追加 §4 变更记录。

---

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径；任何未列入文件均视为越界（如遇存量/环境红只报不修，守 `K-243`）。

### 允许新增
- `cloud/gateway/wechat/env.local.example`（一轮盲审替代原 `.env.local.example`，零豁免过 `check:secrets`）
- `tools/scripts/check-wechat-launch-preflight.mjs`
- `packages/framework/tests/core/wechat-launch-preflight.test.ts`
- `production/release/beads/wechat-device-acceptance-runbook.md`

### 允许修改
- `cloud/gateway/src/types.ts`
- `cloud/gateway/src/router.ts`
- `cloud/gateway/src/adapters/wechat-cloudfunction.ts`
- `cloud/gateway/src/wechat-entry.ts`
- `cloud/gateway/README.md`（补充 `wechat.msgSecCheck` 动作说明）
- `packages/framework/src/platform/weapp.ts`
- `games/beads/cocos/assets/scripts/framework/platform/weapp.ts`（⚠️ 仅由 `pnpm run framework:sync` 自动生成，禁止手改）
- `games/breakout/cocos/assets/scripts/framework/platform/weapp.ts`（⚠️ 仅由 `pnpm run framework:sync` 自动生成，禁止手改）
- `packages/framework/tests/core/cloud-gateway-wechat.test.ts`
- `packages/framework/tests/platform/cloud-providers.test.ts`
- `package.json`（仅增 `preflight:wechat` script 入口）
- `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`
- `production/specs/beads-wechat-launch-preflight-and-cld06/tasks.md`
- `production/specs/beads-wechat-launch-preflight-and-cld06/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json`（ADR-0040 L0 冻结契约）
- ⛔ `packages/framework/src/core/**`（L2 纯净度与扩展隔离铁律）
- ⛔ `games/beads/src/**` 与 `games/breakout/src/**`（本期不改玩法业务代码、不新增 `.ts`）
- ⛔ `games/beads/design/gdd/systems-index.md`（不改 §3 冻结常量）
- ⛔ `.env.local`（本机私有文件，严禁读取真实值入仓或修改）
- ⛔ `production/TASKS.md` 与 `production/TASKS-DETAIL.md`（由规划/盲审端收口维护，执行端不碰）

---

## 5. Out of Scope（明确不做）

- ❌ 不实现 Banner / 原生模板广告（`TODO-AD-03`，需解锁 L0 契约，留二期另立单）
- ❌ 不实现抖音云容器打包 / 侧边栏路由（`TODO-MULTI-01`）、快手 `ks` 驱动（`TODO-MULTI-02`）与支付宝云适配（`TODO-MULTI-03`）
- ❌ 不修改 `games/beads/src/**` 玩法逻辑、UI 布局或金样本夹具（金样零漂移）
- ❌ 不调用真实微信线上接口或伪造真机实测读数（所有真机验收项在 runbook 中严格保持 `[待实测]`）
- ❌ 不安装 `wx-server-sdk` 到仓库 `node_modules`（保持纯类型接口注入与 esbuild `external`）

---

## 6. 验收场景（WHEN / THEN）

### Scenario S1: `wechat.msgSecCheck` 正常放行与风控拦截
- **WHEN** 已登录微信用户（`wx:o-1`）经 `WeappPlatform.createWechatCloudExtension().checkContentSecurity('正常拼豆备注', 2)` 经由 `createWechatMain` 调用 `wechat.msgSecCheck`，且 `createWxSdkMsgSecChecker` 收到微信 v2 返回 `{ errCode: 0, result: { suggest: 'pass', label: 100 } }`
- **THEN** 网关返回 `{ ok: true, data: { pass: true, suggest: 'pass', label: 100 } }`，客户端 `checkContentSecurity()` 返回 `true`；当微信返回 `suggest: 'risky', label: 20001` 时，网关返回 `{ ok: true, data: { pass: false, suggest: 'risky', label: 20001 } }`，客户端返回 `false`。

### Scenario S2: `wechat.msgSecCheck` 边界、非法参数与未配置降级
- **WHEN** (a) 未登录（`openId = null`）、(b) 非微信渠道（`channel = 'douyin'`）、(c) `content` 为空串/纯空白/超过 2500 字符、(d) `scene` 为 `0`/`5`/`1.5`/`'2'`、(e) 未注入 `checkWechatContentSecurity`、(f) `openapi.security.msgSecCheck` 缺失或抛异常
- **THEN** 分别确定性返回 `UNAUTHORIZED` / `FORBIDDEN` / `BAD_REQUEST` / `BAD_REQUEST` / `NOT_CONFIGURED` / fail-closed（`pass: false` 或 `SEC_CHECK_FAILED`），客户端 `checkContentSecurity()` 恒安全返回 `false` 零未捕获异常。

### Scenario S3: `WeappPlatform.createWechatCloudExtension()` 离线安全降级与云存储转发
- **WHEN** `wx.cloud` 缺失时调用 `new WeappPlatform(undefined).createWechatCloudExtension()`；以及 `wx.cloud` 具备 `uploadFile`/`getTempFileURL` 时调用对应方法
- **THEN** 离线态 `isAvailable() === false`、`uploadFile` 返回 `null`、`getTempFileURL` 返回 `[]`、`checkContentSecurity` 返回 `false`；在线态透传 `cloudPath`/`fileList` 并返回有效 `fileID` 与临时链接数组。

### Scenario S4: `preflight:wechat` 默认态、严格态与畸形配置拦截
- **WHEN** 运行 `runWechatLaunchPreflight`：
  1. 全空环境 + `strict: false` ⇒ 无结构错误项（`cloud-schema`/`opendata-source` 为 `PASS`，Track 0 项为 `BLOCKED`），`exitCode === 0`；
  2. 全空环境或测试号 `wx8cf9f756e5390749` + `strict: true` ⇒ `exitCode === 1`；
  3. `WECHAT_AD_UNIT_IDS_JSON` 含未知拼写键（如 `{"bot-asist":"adunit-1"}`）或非法 JSON ⇒ 即使 `strict: false` 亦返回 `FAIL` 且 `exitCode === 1`；
  4. 提供合规正式 AppID、非占位 `envId` 与全部 9 激励 + 1 插屏有效 `adUnitId` + `strict: true` ⇒ 全项 `PASS`、`exitCode === 0`，且所有 `checks[*].message` 不包含传入的真实 AppID / `envId` / `adUnitId` 全串。

### Scenario S5: 云网关构建产物与双端镜像门禁回归
- **WHEN** 运行 `node tools/scripts/build-cloud-gateway.mjs --check`、`pnpm run framework:sync:check`、`pnpm run check:contracts`、`pnpm run check:secrets:selftest`、`pnpm run verify`
- **THEN** `dist/cloud-gateway/game-gateway/index.js` 成功导出 `main`；`beads`/`breakout` 双端 `weapp.ts` 镜像零漂移；L0 契约零变更；`.env.local.example` 过密钥守卫；仓内门禁全绿。
