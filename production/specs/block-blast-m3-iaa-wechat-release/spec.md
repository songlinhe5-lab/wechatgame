# Spec: Block Blast M3（纯 IAA 商业化双态闭环、Banner 适配、构建收口与删 `platform/` 冗余）

- **Feature**: `block-blast-m3-iaa-wechat-release`
- **Task ID**: `WXG-T-1513`
- **Target**: `packages/framework/src/platform/minigame/**` + `games/block-blast/**` + `tools/scripts/build-cocos.mjs`
- **Orchestration Mode**: `跨域编排子包`（横跨 `@wxgame/framework` 平台 Banner 驱动、`games/block-blast` 商业化/布局/Bootstrap、`tools/scripts/build-cocos.mjs` 配置注入与冗余 `platform/` 清理）
- **Base Commit**: `fa9712a45ea8be759b8226c11a97cdc5396341d7`
- **Authoritative Sources**:
  - `games/block-blast/design/gdd/systems-index.md`（v1.3，§3.1 / §3.4 / §3.5 / §3.6 冻结常量）
  - `games/block-blast/design/gdd/mvp-prd.md`（v1.1，§2 / §3.3 / §4.2 / §5 / §6）
  - `docs/architecture/adr/ADR-0039`、`ADR-0040`、`ADR-0041`（L0 冻结契约不可无 RFC 改动）
  - 知识库必读：`K-111`（默认 release 构建档）、`K-124`（安全区接口优先不 `max` 抬高）、`K-156`（核对产物时间戳）、`K-260`（沙箱 `build:cocos` 假绿警示）、`K-102`（脏帧门控）

> **上下文读取预算声明（必读项总计 ≈ 29.5k tok < 60k，无需分段）**：
> - `spec.md` + `tasks.md` + `checklist.md`（≈ 4.5k）
> - `games/block-blast/design/gdd/mvp-prd.md` §5–§6 & `systems-index.md` §3.1/§3.4/§3.5/§3.6（≈ 2.5k）
> - `packages/framework/src/platform/minigame/{driver.ts,minigame-platform.ts,drivers/wechat.ts}` & `platform/index.ts`（≈ 8.5k）
> - `games/block-blast/src/game/{block-blast-game.ts,ProfileStore.ts}` & `src/view/Layout.ts` & `cocos/assets/scripts/BlockBlastBootstrap.ts`（≈ 10.5k）
> - `tools/scripts/build-cocos.mjs`（L470–L560，≈ 1.5k）+ `games/beads/src/config/ad-placements.ts`（参考范式，≈ 2.0k）

## 1. 背景与目标

在 M1（核心闭环与双层存档）与 M2（果冻 Duangduang 弹簧物理、对象池粒子飘字与 7+1 组离线 PCM 音效）全部盲审 PASS 后，本单交付 **M3（纯 IAA 商业化双态闭环 + 微信小游戏发布收口）**：
1. 在框架层补齐零 L0 契约改动的薄 `BannerAdPort`（监听 `onResize` 真实高度反推 `Layout` 防遮挡）；
2. 在 `games/block-blast/` 落地 `ad-placements.ts` 与 `AdCoordinator.ts`，打通冷启动无 `adUnitId` 降级与正式 IAA 双态（激励视频单飞锁 + 插屏前 2 局免打扰与 60s 冷却持久化 + Banner `playing` 显隐 + 主动/被动微信分享）；
3. 补齐 `BlockBlastBootstrap.ts` 生产配置注入与动态屏高，扩展 `build-cocos.mjs` 支持 `WECHAT_BANNER_AD_UNIT_ID` 注入；
4. 删除重复未接线的 `games/block-blast/platform/{AdAdapter,StorageAdapter}.ts`，并顺带收口 M2 留记的 2 条清晰 P2（`onAllClear` `'完美清盘 +200'`、刷新/复活 `onTrayDeal()`）。

## 2. 核心架构决策（已锁定）

1. **零 L0 冻结契约改动**：`packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json` 保持 0 改动（`pnpm run check:contracts` 恒绿）；参照 `WechatCloudExtension`（`WXG-T-1264` / `ADR-0039 DEC-2`）仅在 `platform/minigame/**` 扩展薄 `BannerAdPort`。
2. **冷启动无 `adUnitId` 降级口径（用户已拍板 A1）**：纯每局免费 1 次——`换一换` 与 `复活` 各免费 1 次，完全规避微信个人主体「诱导分享」审核风险，严禁弹「广告加载失败」提示；插屏静默跳过；Banner 隐藏。
3. **微信小游戏 release 构建档（用户已拍板 A2）**：默认引擎内联（`games/block-blast/package.json` 不强开 `cocosRelease.separateEngine`），保持零微信后台插件依赖，仍支持 `--separate-engine` 显式开启。
4. **既有 M1/M2 测试与布局零破坏**：未收到真实 `Banner.onResize(heightDp > 0)` 前，`LayoutOptions.bannerHeight` 维持 `DEFAULT_BANNER_HEIGHT`（100px）；收到真实 `heightDp > 0` 后按 `Math.round(heightDp * (DESIGN_W / screenWidth))` 动态重算 `Layout` 且守住 `bannerSafeGap >= MIN_BANNER_SAFE_GAP`（40px）。

## 3. 接口、数据与数值契约

### 3.1 框架层薄 Banner 驱动与端口（零 L0 改动）

1. **`packages/framework/src/platform/minigame/driver.ts`**：
   - 新增类型：
     - `RawBannerAdStyle`: `{ left: number; top: number; width: number; height?: number }`
     - `RawBannerAdResizeEvent`: `{ readonly width?: number; readonly height?: number }`
     - `RawBannerAdInstance`: `{ style?: { left?: number; top?: number; width?: number; height?: number }; show(): Promise<unknown> | void; hide(): void; destroy?(): void; onResize?(cb: (res: RawBannerAdResizeEvent) => void): void; offResize?(cb: (res: RawBannerAdResizeEvent) => void): void; onError?(cb: (err: { errMsg?: string; errCode?: number }) => void): void; offError?(cb: (err: { errMsg?: string; errCode?: number }) => void): void; }`
   - `MiniGameDriver` 增加可选方法：
     - `createBannerAd?(adUnitId: string, style: RawBannerAdStyle): RawBannerAdInstance | null;`
2. **`packages/framework/src/platform/minigame/drivers/wechat.ts`**：
   - `WxApi` 补 `createBannerAd?(opts: { adUnitId: string; style: RawBannerAdStyle }): RawBannerAdInstance;`
   - `buildWechatCaps` 在 `typeof wx.createBannerAd === 'function'` 时加入 `'banner-ad'`。
   - `WechatMiniGameDriver` 实现 `createBannerAd(adUnitId, style)`：空 `adUnitId` 或无 API 返回 `null`。
3. **`packages/framework/src/platform/minigame/banner-ad.ts`（≤ 140L）**：
   - 导出接口 `BannerAdPort`：
     - `readonly configured: boolean;`
     - `readonly heightDp: number;`
     - `show(): void;`
     - `hide(): void;`
     - `onResize(cb: (heightDp: number) => void): () => void;`
     - `destroy(): void;`
   - 导出 `NoopBannerAdPort`（`configured = false`, `heightDp = 0`, 方法全空操作）。
   - 导出 `MiniGameBannerAdPort(driver: MiniGameDriver, adUnitId?: string)`：
     - 空 `adUnitId` 或无 `driver.createBannerAd` 时绝不调 `createBannerAd`，`configured = false`；
     - 有效时按当前 `driver.getWindowMetrics()` 的 `windowWidth`/`windowHeight` 贴底建实例（`left: 0, width: windowWidth, top: Math.max(0, windowHeight - 100)`）；
     - `onResize` 更新 `heightDp`（仅有限正数生效）、将 `style.top = Math.max(0, windowHeight - height)` 贴底并广播给全部订阅者；
     - `show()` 捕获 Promise 拒绝、`onError` 静默吞错不弹框；
     - `destroy()` 解绑全部监听器、清空订阅表并销毁实例。
4. **`packages/framework/src/platform/minigame/minigame-platform.ts`**：
   - 新增 `createBannerAdPort(adUnitId?: string): BannerAdPort`。
5. **`packages/framework/src/platform/index.ts`**：
   - 重导出 `MiniGameBannerAdPort`、`NoopBannerAdPort` 及 `BannerAdPort`、`RawBannerAdStyle`、`RawBannerAdResizeEvent`、`RawBannerAdInstance` 类型。

### 3.2 `tools/scripts/build-cocos.mjs`

- 仅修改 `stagePlatformConfig`：补读 `WECHAT_BANNER_AD_UNIT_ID`（trim 非空才写入 `platform-config.js` 的 `bannerAdUnitId`），日志同步打印 `Banner位 有/无`。零敏感值入仓，向后兼容 `beads` 与 `breakout`。

### 3.3 `games/block-blast/src/config/ad-placements.ts`（≤ 120L）

- `BLOCK_BLAST_AD_PLACEMENTS = { refreshTray: 'refresh_tray', reviveClear3x3: 'revive_clear_3x3' } as const`
- `BLOCK_BLAST_INTERSTITIAL_PLACEMENTS = { gameOver: 'gameover_interstitial' } as const`
- `DEFAULT_BLOCK_BLAST_SHARE = { title: '我在《巧拼方块消除》挑战高分，你也来试试！' } as const`
- `RawBlockBlastPlatformConfig` 接口：`{ readonly adUnitIds?: Readonly<Record<string, string>>; readonly interstitialAdUnitIds?: Readonly<Record<string, string>>; readonly bannerAdUnitId?: string; readonly buildEnv?: { readonly mode?: string; readonly debugAllowed?: boolean }; }`
- `resolveBlockBlastPlatformConfig(raw?, defaultShare?): PlatformConfig`：白名单过滤自有可枚举键，免疫 `__proto__` / `constructor` 注入、脏类型与空串。
- `resolveBlockBlastBannerUnitId(raw?): string | undefined`：trim 非空字符串才返回。

### 3.4 `games/block-blast/src/game/AdCoordinator.ts`（≤ 180L，零 `wx`/`cc`/DOM）

- 结构化接口 `BannerAdPortLike`（与框架 `BannerAdPort` 同构）。
- 导出常量：`COLD_START_FREE_REFRESH_PER_RUN = 1`、`COLD_START_FREE_REVIVES_PER_RUN = 1`。
- `AdCoordinator` 方法契约：
  - `isRewardedConfigured(placement): boolean`：若显式注入了 `onRequestRewardedAd` 钩子或 `services.capabilities?.ads.isPlacementEnabled(placement) === true` 则为 `true`，否则为冷启动模式 `false`。
  - `getMaxRefreshesPerRun(): number`：正式 IAA 模式 = `MAX_REFRESH_PER_RUN`（3），冷启动模式 = `COLD_START_FREE_REFRESH_PER_RUN`（1）。
  - `getMaxRevivesPerRun(coreMax: number): number`：正式 IAA 模式 = `coreMax`（`DEFAULT_MAX_REVIVES` = 2），冷启动模式 = `Math.min(coreMax, COLD_START_FREE_REVIVES_PER_RUN)`（1）。
  - `preloadAll(): void`：仅对 `isPlacementEnabled === true` 的位调 `ads.preload(placement)`。
  - `requestRewarded(placement, onGranted, onCancelled): void`：
    1. 若有显式注入 `onRequestRewardedAd` 回调 → 透传执行（完全保 M1/M2 测试语义）；
    2. 否则若 `!isRewardedConfigured(placement)`（冷启动模式）→ 直接同步回调 `onGranted()`（零广告报错）；
    3. 否则（正式 IAA 模式）→ 调 `services.capabilities.ads.showRewarded(placement)`：仅 `outcome.status === 'rewarded'` 调 `onGranted()`；其余（`skipped` / `error` / `unavailable` / `busy`）调 `onCancelled()`；Promise catch 同样走 `onCancelled()`，绝不挂死 `adPending`。
  - `maybeShowInterstitial(profile, nowMs, onShown): Promise<boolean>`：
    - 严格守 `systems-index.md §3.5`：`profile.completedGames > INTERSTITIAL_MIN_GAMES`（前 2 局不弹）且 `nowMs - profile.lastInterstitialAtMs > INTERSTITIAL_COOLDOWN_MS`（> 60000 ms）；
    - 未达条件或 `showInterstitial` 不存在 / 返回 `false` ⇒ 静默返回 `false`；返回 `true` 时回调 `onShown(nowMs)` 更新并持久化 `profile.lastInterstitialAtMs`。
  - `syncBannerVisibility(screen): void`：仅 `screen === 'playing' && bannerAd?.configured` 调 `show()`，其余页面（`title` / `revive` / `gameover`）调 `hide()`。
  - `bindBannerResize(cb: (heightDp: number) => void): void` & `dispose(): void`（解绑 resize 订阅并隐藏/释放 Banner）。

### 3.5 `BlockBlastGame`、`JuiceSystem`、`BlockBlastBootstrap` 与 `platform/` 清理

1. **`games/block-blast/src/game/block-blast-game.ts`**：
   - `BlockBlastGameOptions` 新增可选 `readonly bannerAd?: BannerAdPortLike;`。
   - `init()` 创建 `AdCoordinator`、调 `preloadAll()`、注册被动分享 `services.capabilities?.social?.setPassiveShare?.(DEFAULT_BLOCK_BLAST_SHARE)`、订阅 `bannerAd.onResize`、同步 Banner 显隐；实现 `dispose()` 释放 `AdCoordinator`。
   - `syncLayout(force?: boolean)`：记录 `bannerHeightDp`；当 `bannerHeightDp > 0 && screenWidth > 0` 时，令 `bannerPx = Math.round(bannerHeightDp * (DESIGN_W / screenWidth))` 传入 `computeLayout(w, h, { topSafeInset: this.topSafeInset, bannerHeight: bannerPx })`；当 `bannerHeightDp <= 0` 时维持默认 `DEFAULT_BANNER_HEIGHT`（100px，零破坏既有 M1/M2 测试坐标）。
   - `refreshTray()` 与 `revive()`：严格使用 `adCoordinator.getMaxRefreshesPerRun()` / `getMaxRevivesPerRun(run.maxRevivesPerRun)` 与 `adCoordinator.requestRewarded(...)`；
     - HUD 换一换文案：账号首次免费未用 ⇒ `'换一换(首局免费)'`；已用完首次免费且正式 IAA 模式 ⇒ `` `换一换(${remaining})` ``；已用完首次免费且冷启动模式 ⇒ `remaining > 0 ? '换一换(免费)' : '换一换(0)'`；
     - 复活按钮文案：正式 IAA 模式 ⇒ `` `清空 3×3 复活 (${remaining})` ``；冷启动模式 ⇒ `'免费清空 3×3 复活'`；
     - 所有屏切换（`enterPlay` / `restartRun` / `revive` / `enterGameOver` / 死局进 `revive`）同步调用 `adCoordinator.syncBannerVisibility(this.screen)`。
   - 死局判定（`handlePointerUp` & `syncScreenWithRunState`）：使用 `run.revivesUsed < this.adCoordinator.getMaxRevivesPerRun(run.maxRevivesPerRun)` 决定进 `revive` 还是直接 `enterGameOver`（冷启动用完 1 次免费复活后直接进结算，无死入口）。
   - `enterGameOver(countCompletion)`：当 `countCompletion === true` 更新 `completedGames` 并落盘后，调用 `void this.adCoordinator?.maybeShowInterstitial(this.profile, this.services?.clock() ?? 0, (ts) => { this.profile = { ...this.profile, lastInterstitialAtMs: ts }; this.persistProfile(); });`。
   - `shareScore()`：优先调 `this.services?.share?.(opts)`，否则回退 `this.services?.capabilities?.social?.share(opts)`（保 M1 `services.share` 桩兼容）；`updateProfileAfterMove()` 破纪录时刷新被动转发标题。
   - 顺收 M2 P2-2：`refreshTray()` 与 `revive()` 发 3 块新牌后调用 `this.juice.onTrayDeal()`。
2. **`games/block-blast/src/juice/JuiceSystem.ts`**：
   - 仅改 1 行（顺收 M2 P2-1）：`onAllClear` 飘字由 `'太棒了'` 改为 `'完美清盘 +200'`（保留既有 `hitStopRemain` 推进逻辑不动，避免影响 `m2-juice-physics-pool.test.ts`）。
3. **`games/block-blast/src/index.ts`**：
   - 导出 `ad-placements.ts` 与 `AdCoordinator.ts` 的公共接口与函数。
4. **`games/block-blast/cocos/assets/scripts/BlockBlastBootstrap.ts`**：
   - 覆写 `createPlatformConfig()`：读取 `globalThis.__WXGAME_PLATFORM_CONFIG__` 并走 `resolveBlockBlastPlatformConfig(raw, DEFAULT_BLOCK_BLAST_SHARE)`；
   - 覆写 `useDynamicHeight()` 返回 `true`；
   - 覆写 `createGame()`：经 `this.getHostEnv()` 初始化平台并从平台创建 `bannerAd`（`MiniGamePlatform.createBannerAdPort(resolveBlockBlastBannerUnitId(raw))`，零裸 `wx.` 访问），构造 `createBlockBlastGame({ bannerAd, showDebugSkinControls: hostEnv.debugAllowed && hostEnv.getLaunchQuery()['debugSkins'] === '1' })`。
5. **删除冗余 `platform/`**：删除 `games/block-blast/platform/AdAdapter.ts`、`games/block-blast/platform/StorageAdapter.ts`（及空目录），同步更新 `games/block-blast/design/concept.md` 中过时的 `platform/` 目录说明。

## 4. 文件变更白名单（Hard Whitelist）

- **允许新增**：
  - `packages/framework/src/platform/minigame/banner-ad.ts`
  - `packages/framework/tests/platform/banner-ad.test.ts`
  - `games/block-blast/src/config/ad-placements.ts`
  - `games/block-blast/src/game/AdCoordinator.ts`
  - `games/block-blast/tests/m3-iaa-banner-share.test.ts`
- **允许修改**：
  - `packages/framework/src/platform/minigame/driver.ts`
  - `packages/framework/src/platform/minigame/drivers/wechat.ts`
  - `packages/framework/src/platform/minigame/minigame-platform.ts`
  - `packages/framework/src/platform/index.ts`
  - `tools/scripts/build-cocos.mjs`（仅 `stagePlatformConfig` 补 `WECHAT_BANNER_AD_UNIT_ID` 注入）
  - `games/block-blast/src/game/block-blast-game.ts`
  - `games/block-blast/src/juice/JuiceSystem.ts`（仅 1 行：`onAllClear` `'太棒了'` → `'完美清盘 +200'`）
  - `games/block-blast/src/index.ts`
  - `games/block-blast/cocos/assets/scripts/BlockBlastBootstrap.ts`
  - `games/block-blast/design/concept.md`（仅清理过时的 `platform/` 目录描述）
  - `games/{beads,block-blast,breakout}/cocos/assets/scripts/framework/**`（仅由 `pnpm run framework:sync` 自动生成，禁止手改）
  - `games/block-blast/cocos/assets/scripts/game/**`（仅由 `pnpm run framework:sync` 自动生成，禁止手改）
  - `production/specs/block-blast-m3-iaa-wechat-release/{tasks,checklist}.md`
- **允许删除**：
  - `games/block-blast/platform/AdAdapter.ts`
  - `games/block-blast/platform/StorageAdapter.ts`
- **禁止触碰（Hard Denylist）**：
  - 任何 `.scene` / `.prefab` / `.meta`（L1）
  - `packages/framework/src/contracts/**` 与 `packages/framework/contracts.lock.json`（L0 冻结契约）
  - `packages/framework/src/core/**`（L2 纯核心）
  - `games/block-blast/src/core/**`、`games/block-blast/design/gdd/systems-index.md §3`
  - `games/beads/src/**`、`games/breakout/src/**`
  - `pnpm-lock.yaml`（既有 worktree 脏文件，绝对不得修改或提交）

## 5. Out of Scope

- 修改 L0 冻结契约或新增 ADR-0043；
- 开启微信引擎分离插件（默认保持内联，A2 已拍板）；
- 微信开放数据域排行榜、云开发存档、登录账号体系、第二模式 / 皮肤商店 / 新道具；
- 将真实 AppID / adUnitId 写入仓库（所有真值仅放本机 `.env.local` 或 CI 环境变量）；
- 沙箱内伪造 Cocos CLI 构建或真机扫码实拍（标注 `[R]` 人工非沙箱执行 `pnpm --filter @wxgame/block-blast run build:cocos` + `node tools/scripts/check-bundle-size.mjs games/block-blast/cocos/build/wechatgame`，规避 K-260）。

## 6. 验收场景（WHEN / THEN）

1. **冷启动无 `adUnitId` 双免费降级（A1）**：
   - WHEN 未配置任何 `adUnitId` 且未注入 `onRequestRewardedAd` 钩子时
   - THEN `换一换` 每局上限为 1（按钮文案「换一换(首局免费)」/「换一换(免费)」/「换一换(0)」）、`复活` 每局上限为 1（按钮文案「免费清空 3×3 复活」）、点击即生效且零报错提示、用完 1 次免费复活后再死局直接进 `gameover`、插屏静默跳过、Banner 保持隐藏。
2. **正式 IAA 激励成败与单飞锁**：
   - WHEN 激励位已配置且调用 `refreshTray()` / `revive()`
   - THEN 仅 `showRewarded` 返回 `{ status: 'rewarded' }` 才发奖；`skipped` / `error` / `unavailable` / `busy` 或 Promise reject 时解锁 `adPending`、轻提示「广告未完成，请稍后再试」、不扣次数、复活倒计时重置为 `REVIVE_RESUME_COUNTDOWN_S`（3s）。
3. **插屏频控与持久化（`systems-index.md §3.5`）**：
   - WHEN 游戏自然结束（`enterGameOver(true)`）
   - THEN 前 2 局（`completedGames <= 2`）不弹插屏；第 3 局起仅当 `nowMs - lastInterstitialAtMs > 60000` 才调用 `showInterstitial`，成功后更新并持久化 `profile.lastInterstitialAtMs`。
4. **Banner 显隐与 `onResize` 动态安全区**：
   - WHEN `BannerAdPort` 已配置并切换页面或收到 `onResize(heightDp)`
   - THEN 仅 `playing` 调用 `show()`，`title` / `revive` / `gameover` 调用 `hide()`；`onResize(heightDp > 0)` 后 `Layout` 按真实换算高度重算且 `bannerSafeGap >= 40`；`heightDp <= 0` 或非正数时忽略不破坏默认 100px 留白。
5. **主被动分享与配置白名单防注入**：
   - WHEN 传入含 `__proto__`、非白名单键、空串、非字符串的 `RawBlockBlastPlatformConfig`
   - THEN `resolveBlockBlastPlatformConfig` 仅保留合法白名单键与非空 trim 字符串；`resolveBlockBlastBannerUnitId` 对空串/空白返回 `undefined`；`init()` 注册被动分享，破纪录刷新被动标题，结算页主动分享优先走 `services.share` 并回退 `services.capabilities.social.share`。
6. **M2 P2 抛光与 `platform/` 清零**：
   - WHEN 触发 `onAllClear` 或 `refreshTray()` / `revive()`
   - THEN 清盘飘字为 `'完美清盘 +200'`；刷新/复活后调用 `juice.onTrayDeal()` 触发错峰弹跳；`games/block-blast/platform/` 已彻底删除且全仓零残余代码引用。
