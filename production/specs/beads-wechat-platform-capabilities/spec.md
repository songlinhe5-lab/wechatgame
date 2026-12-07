# 微信小游戏平台能力总收口 Spec（云网关生产包 + 宿主配置注入 + 广告护栏补强）

- **Feature**: `beads-wechat-platform-capabilities`
- **Task ID**: `WXG-T-1202`
- **Target**: `cloud | framework | beads | tools`
- **Orchestration Mode**: `跨域编排子包`（阶段 0 诊断：横跨 `cloud/gateway` 微信云函数后端 + `packages/framework/src/core/ads` 框架广告服务 + `games/beads` 客户端云配置/公告/提示 + `tools/scripts` 构建打包 + `production/plans` 计划文档对账；按依赖拓扑收口为单一交接包）
- **Base Commit**: `0c1848284bd6eb4563f0896df2777526a9d5edcd`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`（Track 0–4 源规划单）
  - `docs/architecture/adr/ADR-0039-multi-platform-cloud-and-user-data-sync.md`（多平台云抽象与同步）
  - `docs/architecture/adr/ADR-0040-layered-architecture-and-frozen-contracts.md`（L0 冻结门禁；**本期零改动 `contracts/**`**）
  - `docs/architecture/adr/ADR-0035-minigame-open-data-domain-friend-leaderboard.md` & `production/archive/2026-12-01-wxg-t-1143-s5-weapp-opendata.md`（Track 2 已落地事实锚）
  - `docs/architecture/control-manifest.md §0/§2/§10`（L1–L5、热路径零分配、密钥零入仓）
  - `knowledge/lessons/process-ledger.md` & `cross-ide.md`（`K-045`/`K-046`/`K-243`）

---

## 1. Why

对 `2026-12-01-minigame-platform-capabilities-plan.md` 做源码级 Review 后确认：Track 2（开放数据域好友榜）代码与构建产物已随 `WXG-T-1143/1144/1190` 闭环，Track 3 的 `TODO-AD-02/05` 已随 `WXG-T-1191` 落地；但**不依赖正式 AppID / `envId` / `adUnitId`、今天即可工程清零**的核心缺口集中在 4 处：

1. `cloud/gateway/` 仅含内存存储 `MemoryGatewayStore`，缺少对接 `wx-server-sdk` 云数据库的真实 `GatewayStore`、云函数 `exports.main` 入口、一键打包脚本与集合权限模板（`TODO-CLD-01/02`）。
2. `BeadsBootstrap.createPlatformConfig()` 仅注入了 `defaultShare`，缺少 `backend`（`envId`）与 8 激励 + 1 插屏 `adUnitIds` 的零敏感信息构建期配置注入通道（`TODO-CLD-03` + `TODO-AD-04`）。
3. `BeadsCloudSyncController` / `BeadsShell` 尚未消费 `fetchAnnouncements()` 与 `fetchRemoteConfig()`（零调用方，`TODO-CLD-04/05` 断链）。
4. `DefaultAdService` 的 `showInterstitial()` 缺少音频暂停/恢复钩子与 `_busy` 互斥锁，且激励 `show()` 失败后的 `load() -> show()` 自动重试与 `onError` 缺少单测覆盖；局内激励失败缺统一友好轻提示（`TODO-AD-01`）。

用户于 2026-12-07 拍板 **`Q1-A / Q2-A / Q3-A / Q4-A`**：一次收口上述 4 项工程缺口，Banner/原生模板广告（`TODO-AD-03`）移入二期不动 L0 契约，生产 ID 采用「仓内留空占位 + 构建期 `.env.local` 可选注入」，并在收尾同步刷新计划文档全表状态。

---

## 2. What Changes

- `cloud/gateway/` + `tools/scripts/build-cloud-gateway.mjs`：
  - 新增 `WechatCloudDbStore`（可注入 `CloudDbLike` 抽象，零强绑定真云环境，纯 Node 可测：5 集合读写、CAS 乐观锁冲突返回 `serverDoc`、幂等账本 `commitLedger`）；
  - 新增 `wechat-entry.ts`（`createWechatMain` + 默认 `main(event, context)`）；
  - 新增 `cloud/gateway/wechat/collections-schema.json`（`saves`/`meta`/`config`/`announcements`/`ledger` 集合建表与权限规则模板）；
  - 新增 `tools/scripts/build-cloud-gateway.mjs`（esbuild 打包 `dist/cloud-gateway/game-gateway/{index.js,package.json}` + `--check` 自检）。
- `packages/framework/src/core/ads/ad-service.ts`（+ `framework:sync` 双端镜像）：
  - `showInterstitial()` 补齐 `_busy` 互斥锁与 `onBeforeShow`/`onAfterShow` 音频暂停恢复钩子（有 `onClose` 时等关闭/报错/销毁恢复；无 `onClose` 时 `show()` 结束后立即恢复，100% 兼容既有单测）；
  - `preload()` 发起真实加载时补 `ad_preload` 埋点。
- `games/beads/src/config/ad-placements.ts`、`tuning/gameplay.ts`、`game/cloud-sync.ts`、`game/beads-shell.ts`、`game/beads-game.ts` + `BeadsBootstrap.ts` + `tools/scripts/build-cocos.mjs`：
  - `ad-placements.ts` 新增零新文件配置解析纯函数 `resolveBeadsPlatformConfig(raw)`；`BeadsBootstrap.ts` 读取 `globalThis.__WXGAME_PLATFORM_CONFIG__`；`build-cocos.mjs` 支持可选 `.env.local`/环境变量注入构建产物 `platform-config.js`（仓内零敏感值）；
  - `cloud-sync.ts` & `beads-shell.ts` 接入 `fetchAnnouncements()`（远端优先、失败回退 `ANNOUNCEMENTS`）与 `fetchRemoteConfig()`；
  - `tuning/gameplay.ts` 新增 `AD_UNAVAILABLE_HINT`，`beads-game.ts` 激励广告错误/不可用回调触发统一友好轻提示 `_showHint`。
- `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`：
  - 全表按代码实证回写状态（勾选 Track 1/2/3 已完成项，纠偏 Track 2 `opendata`+`blit-carrier` 方案与 Track 3 8 激励+1 插屏位，标明 `TODO-AD-03` 移入二期）。
- 测试补齐：`packages/framework/tests/core/{ad-service,cloud-gateway-wechat}.test.ts`、`games/beads/tests/{cloud-sync,positive-iaa}.test.ts`。

---

## 3. 接口、数据与数值契约

> ⛔ **L0 契约零改动**：`packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json` 禁止修改；⛔ 禁止在 `games/beads/src/` 或 `packages/framework/src/` 新增 `.ts` 文件（防缺 `.ts.meta` 违 L1）。

### 3.1 `cloud/gateway` 微信云数据库适配器与入口

- **`cloud/gateway/src/stores/wechat-clouddb-store.ts`**：
  - 导出最小结构接口 `WechatCloudDatabaseLike`（仅封装 `collection(name)` → `doc(id)` / `where(cond)` / `get()` / `set()` / `add()` / `update()`），不要求在单测安装 `wx-server-sdk`。
  - 导出 `export class WechatCloudDbStore implements GatewayStore`：
    - 集合映射默认 `{ saves: 'saves', meta: 'meta', config: 'config', announcements: 'announcements', ledger: 'ledger' }`（对应业务 `player_progress` → `saves`、`player_meta` → `meta`，其余同名）。
    - 文档键规则：`docId = `${uid}::${key}``（避免不同玩家覆盖，且天然满足创建者隔离）。
    - `saveDoc` CAS 语义：读现存文档，若传入 `expectedRevision` 且与现存 `revision` 不一致（或现存已有文档而 `expectedRevision === undefined` 且 `expectedRevision !== ''` 冲突规则与 `MemoryGatewayStore` 逐字对齐），返回 `{ ok: false, conflict: true, serverDoc }`；否则写入新 `revision`（确定性单调递增整数串）并返回 `{ ok: true, revision }`。
    - `commitLedger` 幂等语义：以 `${uid}::${entry.idempotencyKey}` 查 `ledger` 集合，命中直接返回 `{ ok: true, duplicate: true, coins, stamina }`；未命中校验扣减后 `coins >= 0 && stamina >= 0`（不足返回 `{ ok: false, coins, stamina, error }`），通过则写回余额与幂等记录。
- **`cloud/gateway/src/wechat-entry.ts`**：
  - `export function createWechatMain(deps: { getOpenId: () => string | null; store: GatewayStore; clock?: () => number }): (event: WechatCloudFunctionEvent) => Promise<GatewayResponse>`
  - `export async function main(event: WechatCloudFunctionEvent, _context?: unknown): Promise<GatewayResponse>`（运行期 `require('wx-server-sdk')` 惰性初始化 `cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })` 并委托 `createWechatMain`）。
- **`tools/scripts/build-cloud-gateway.mjs`**：
  - 使用根部已有 `esbuild` 打 CommonJS 单文件到 `dist/cloud-gateway/game-gateway/index.js`（`platform: 'node'`, `target: 'node16'`, `external: ['wx-server-sdk']`），并写出最小 `dist/cloud-gateway/game-gateway/package.json`（含 `"main": "index.js"`、`"dependencies": { "wx-server-sdk": "~2.6.3" }`）；支持 `--check` 校验构建成功且产物含 `exports.main`（产物目录 `dist/` 不入仓）。

### 3.2 宿主生产配置解析与构建期注入（`TODO-CLD-03` + `TODO-AD-04`）

- **`games/beads/src/config/ad-placements.ts`**（复用既有文件，零新 `.ts.meta`）：
  ```ts
  export interface RawPlatformRuntimeConfig {
    readonly cloudEnvId?: string;
    readonly cloudGatewayFunction?: string;
    readonly adUnitIds?: Readonly<Record<string, string>>;
    readonly interstitialAdUnitIds?: Readonly<Record<string, string>>;
  }

  export function resolveBeadsPlatformConfig(
    raw?: RawPlatformRuntimeConfig | null,
    defaultShare?: { readonly title: string; readonly imageUrl: string },
  ): PlatformConfig;
  ```
  - 校验规则：
    - `cloudEnvId` 经 `trim()` 非空时才输出 `backend: { mode: 'wechat-cloud', envId, gatewayFunction: trimmedFn || 'game-gateway' }`；为空则省略 `backend`（离线/本地降级，零报错）。
    - `adUnitIds` 仅接收白名单键（`Object.values(BEADS_AD_PLACEMENTS)`）且值 `trim()` 非空；无有效项时省略 `adUnitIds`。
    - `interstitialAdUnitIds` 仅接收白名单键（`Object.values(BEADS_INTERSTITIAL_PLACEMENTS)`）且值 `trim()` 非空；无有效项时省略。
    - 非对象/脏类型/原型链键一律安全忽略，零抛错。
- **`games/beads/cocos/assets/scripts/BeadsBootstrap.ts`**：
  - `createPlatformConfig()` 读取 `(globalThis as { __WXGAME_PLATFORM_CONFIG__?: RawPlatformRuntimeConfig }).__WXGAME_PLATFORM_CONFIG__` 并调用 `resolveBeadsPlatformConfig(raw, { title: COPY_TOKENS.share_title, imageUrl: 'share-card.jpg' })`。
- **`tools/scripts/build-cocos.mjs`**：
  - 新增 `stagePlatformConfig({ productDir, env })`：读取仓库根 `.env.local`（不入仓）叠加 `process.env` 的 `WECHAT_CLOUD_ENV_ID`、`WECHAT_CLOUD_GATEWAY_FN`、`WECHAT_AD_UNIT_IDS_JSON`、`WECHAT_INTERSTITIAL_AD_UNIT_IDS_JSON`；仅当至少配置了一项有效值时，在构建产物根写出 `platform-config.js`（赋值 `globalThis.__WXGAME_PLATFORM_CONFIG__ = ...`）并在 `<productDir>/game.js` 首部幂等插入 `require('./platform-config.js');`；全空时完全跳过（既有构建产物零变化）。

### 3.3 客户端远端公告与远端开关消费口（`TODO-CLD-04/05`）

- **`games/beads/src/game/cloud-sync.ts`**（复用既有文件）：
  - 导出纯函数 `export function normalizeRemoteAnnouncements(raw: unknown): readonly AnnouncementEntry[]`（过滤缺 `id`/`date`/`title`/`body` 或非字符串脏项，保序不排序）。
  - 导出纯函数 `export function resolveEffectiveAnnouncements(remote: readonly AnnouncementEntry[], local: readonly AnnouncementEntry[] = ANNOUNCEMENTS): readonly AnnouncementEntry[]`（远端非空优先，否则回退 `local`）。
  - `BeadsCloudSyncOptions` 新增可选回调 `onAnnouncementsUpdated?: (list: readonly AnnouncementEntry[]) => void`、`onRemoteConfigUpdated?: (cfg: Readonly<Record<string, unknown>>) => void`。
  - `BeadsCloudSyncController` 新增只读属性 `remoteAnnouncements` / `remoteConfig`，在 `syncOnBoot()` 中并行安全拉取 `cloud.fetchAnnouncements?.()` 与 `cloud.fetchRemoteConfig?.()`（各自独立 `try/catch`，拉取失败绝不阻断存档同步或抛错）。
- **`games/beads/src/game/beads-shell.ts`**：
  - 挂载 `onAnnouncementsUpdated` / `onRemoteConfigUpdated` 回调，暴露只读 getter `announcements: readonly AnnouncementEntry[]`（走 `resolveEffectiveAnnouncements`）与 `remoteConfig: Readonly<Record<string, unknown>>`。

### 3.4 `DefaultAdService` 补强与友好提示（`TODO-AD-01`）

- **`packages/framework/src/core/ads/ad-service.ts`**：
  - `preload(placement)`：仅在真实触发 `this._loadEntry(entry)` 时上报 `this._opts.analytics?.track('ad_preload', { placement, adUnitId: entry.adUnitId })`。
  - `showInterstitial(placement)`：
    - 进入时置 `this._busy = true` 并调用 `this._opts.onBeforeShow?.()`；
    - 若 `ad.onClose` 存在且 `ad.show()` resolve：绑定一次性清理函数 `finish()`（触发 `this._busy = false` + `this._opts.onAfterShow?.()`），由 `onClose` / `onError` / `destroy()` 任意先到者调用一次（保证幂等绝不双调 `onAfterShow`）；
    - 若 `ad.onClose` 不存在或 `load()`/`show()` 抛错：在当前调用退出时立即执行 `finish()`，返回 `false`（抛错时）或 `true`（展示成功时）。
- **`games/beads/src/config/tuning/gameplay.ts` & `games/beads/src/game/beads-game.ts`**：
  - `tuning/gameplay.ts` 导出 `export const AD_UNAVAILABLE_HINT = '广告暂不可用，请稍后再试';` 与 `export const AD_UNAVAILABLE_HINT_MS = 2200;`。
  - `beads-game.ts` 在激励广告 `onError`（`failContinue` / `trayExpand` / `clearDoubleCoins` / `staminaRefill`）时触发 `this._showHint(AD_UNAVAILABLE_HINT, AD_UNAVAILABLE_HINT_MS)`；`skipped`（用户主动关闭）不弹错误提示。

---

## 4. 文件变更白名单（Hard Whitelist）

> ⛔ 执行端仅允许新增或修改以下列明路径；禁止在 `games/beads/src/` 或 `packages/framework/src/` 新增 `.ts` 文件（防缺 `.ts.meta`）。

### 允许新增
- `cloud/gateway/src/stores/wechat-clouddb-store.ts`
- `cloud/gateway/src/wechat-entry.ts`
- `cloud/gateway/wechat/collections-schema.json`
- `tools/scripts/build-cloud-gateway.mjs`
- `packages/framework/tests/core/cloud-gateway-wechat.test.ts`

### 允许修改
- `cloud/gateway/README.md`
- `packages/framework/src/core/ads/ad-service.ts`
- `packages/framework/tests/core/ad-service.test.ts`
- `games/beads/cocos/assets/scripts/framework/core/ads/ad-service.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/breakout/cocos/assets/scripts/framework/core/ads/ad-service.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/src/config/ad-placements.ts`
- `games/beads/src/config/tuning/gameplay.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/BeadsBootstrap.ts`
- `games/beads/cocos/assets/scripts/game/config/ad-placements.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/config/tuning/gameplay.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/game/cloud-sync.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（仅限 `pnpm run framework:sync` 自动产出）
- `tools/scripts/build-cocos.mjs`
- `games/beads/tests/cloud-sync.test.ts`
- `games/beads/tests/positive-iaa.test.ts`
- `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`
- `production/specs/beads-wechat-platform-capabilities/tasks.md`
- `production/specs/beads-wechat-platform-capabilities/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）
- ⛔ `packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json`（L0 冻结契约零改动）
- ⛔ `games/beads/design/gdd/systems-index.md §3`（本单零冻结数值变更）
- ⛔ `games/beads/src/config/copy-tokens.ts`、`games/beads/src/view/**`、`games/beads/tests/ui-golden*`（零 UI 视觉/金样变动）
- ⛔ 任何真实 AppID / AppSecret / `envId` / `adUnitId` 明文入仓（`check:secrets` 守）

---

## 5. Out of Scope（明确不做）

- ❌ Banner / 原生模板广告（`TODO-AD-03`：`wx.createCustomAd` / `wx.createBannerAd`，用户已拍板 Q2-A 移入二期）
- ❌ 微信内容安全 `msgSecCheck` / 云存储临时链接（`TODO-CLD-06` 二期）
- ❌ 抖音 / 快手 / 支付宝多平台扩展（Track 4 二期）
- ❌ 公告 UI 弹窗渲染实装（`announcements.ts` 头注规定 UI 排版归独立批，本单只打通数据消费口与回退契约）
- ❌ 真机部署上传与真机扫码验证（`TODO-PRE-01..04` / `TODO-CLD-02/05` / `TODO-SOC-06` / `TODO-AD-06` 待正式账号后实测，须在 checklist 显式标「未真机验证」）
- ❌ 清理或提交工作树中与本单无关的存量改动（如 `games/beads/cocos/assets/themes.meta`、`games/beads/package.json`，`K-045` / `K-243`）

---

## 6. 验收场景（WHEN / THEN）

### Scenario S1: `WechatCloudDbStore` + `wechat-entry` 全动作闭环与打包自检
- **WHEN** 经 `createWechatMain` 注入假 `WechatCloudDatabaseLike` 依次调用 `time` / `session` / `doc.save`（首次 + CAS 冲突）/ `doc.load` / `config.get` / `announcements.list` / `ledger.commit`（首次扣减 + 同 `idempotencyKey` 重放 + 余额不足拒绝）
- **THEN** 全部返回合规 `GatewayResponse`：CAS 冲突返回 `{ ok: false, code: 'CONFLICT', conflict: true, serverDoc }`；幂等重放返回 `{ ok: true, data: { duplicate: true, ... } }` 不二次扣款；余额不足拒绝且余额不变；未登录调用受保护 action 返回 `UNAUTHORIZED`；运行 `node tools/scripts/build-cloud-gateway.mjs --check` 退出码 `0` 且产物导出 `main`。

### Scenario S2: 宿主生产配置注入解析（正常 + 脏输入 + 空配置降级）
- **WHEN** `resolveBeadsPlatformConfig` 收到完整合法配置、部分空串、未知 placement 键、原型链键（`__proto__`/`constructor`）或 `undefined`/`null`
- **THEN** 合法项准确映射为 `PlatformConfig.backend` / `adUnitIds` / `interstitialAdUnitIds`；空串与未知键被剔除零抛错；全空输入时省略 `backend` 与广告位表且保留 `defaultShare`。

### Scenario S3: 客户端远端公告/远端开关拉取与断网回退
- **WHEN** `BeadsCloudSyncController.syncOnBoot()` 在远端返回有效公告与远端配置、返回脏数据、或 `fetchAnnouncements`/`fetchRemoteConfig` 抛异常三种状态下运行
- **THEN** 有效远端公告优先覆盖 `shell.announcements`，脏条目被过滤；断网/抛异常时静默回退本地 `ANNOUNCEMENTS` 与空 `{}`，**绝不阻断**存档 `pullAndMerge()` 与 `serverClockOffsetMs` 校准。

### Scenario S4: `DefaultAdService` 重试、插屏音频互斥与局内失败轻提示
- **WHEN** 激励视频首次 `show()` reject 后二次 `load()` + `show()` 成功或再次失败；以及 `showInterstitial()` 展示期间并发请求 `showRewarded()` 与随后触发 `onClose`/`onError`/`destroy`
- **THEN** 激励首次 `show()` reject 准确执行一次 `load() -> show()` 重试，仅 `isEnded === true` 返 `rewarded`、`isEnded === false` 返 `skipped`、`onError` 返 `error` 并释放 `_busy`；插屏展示期置 `_busy = true` 拦截并发激励返回 `'busy'`，成对调用 `onBeforeShow` / `onAfterShow`（幂等恰 1 次）；`beads-game` 激励 `onError` 弹出 `AD_UNAVAILABLE_HINT` 轻提示，`skipped` 不弹错误提示。

### Scenario S5: 计划文档状态对账同步
- **WHEN** 本单代码与单测全绿后审查 `production/plans/2026-12-01-minigame-platform-capabilities-plan.md`
- **THEN** Track 1/2/3 已落地项均精确勾选并附任务号/提交锚点，Track 2 技术方案与 Track 3 8+1 广告位已纠偏，`TODO-AD-03` 标明移入二期，真机项显式标注「待正式账号/真机复验」。
