# TODO-MT-05：正向 IAA 闭环补强（结算 2× 领豆 / 高阶材质单局试用 / 自然断点插屏频控 / AnalyticsPort 转化漏斗）Spec

- **Feature**: `beads-mt-05-positive-iaa`
- **Task ID**: `WXG-T-1191`（原预估 1190 已被并发单 `TODO-MT-04` 领走，按 K-046 顺延领号）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（横跨 GDD §3.11/§3.14/§4 真源与冻结常量、经济/存档/云同步、玩法/广告状态机与插屏频控、ClearPanel / 装扮馆确认弹窗 UX 与 `clear` 态金样、AnalyticsPort 转化漏斗五域；**零改动 `packages/framework/**`**、**零新增 `games/beads/src/**` 文件** ⇒ 零新增 `.ts.meta`）
- **Base Commit**: `05345a3f61f5aee909c14d8716130b3374a94361`
- **并发协同注（`WXG-T-1190` / `TODO-MT-04`）**：`BeadsMeta` 本单新增 4 个扁平日计数字段（均带安全默认值 `0` / `''`，`SaveManager` 浅合并 + `normalizeBeadsMeta` 天然向后兼容），**不升级 `META_SAVE_VERSION`**（若本单先合入则维持 `2`；若合并时 `WXG-T-1190` 已先升为 `3`，保留 `3` 不回退、仅扁平追加 4 字段）；2× 领豆与自然断点插屏均严格限定 `mode === 'normal'`，天然免疫 `zen` 与未来 `daily` 模式。
- **用户拍板裁定（2026-12-06）**：
  - **Q1 = A（过关结算 2× 领豆 + 重抓 `clear` 金样）**：普通关非封顶结算（`mode === 'normal' && clearCoins > 0 && !clearCoinsCapped`）在结算木牌 `+N 豆` 同行右侧提供「▶ 2× 领豆」激励按钮（每局至多翻倍 1 次、已翻倍隐藏）；日上限独立冻结为 `CLEAR_DOUBLE_AD_DAILY_LIMIT = 5`（不占用 `CLEAR_COIN_REPLAY_DAILY_CAP = 45`）；按 K-051/K-053 与 `check-golden-registration.mjs` 在 `docs/architecture/ui-architecture-beads.md §12` 先登记后于干净锚用 `ui-golden-capture.ts` 重抓 `clear` 态金样（其余 10 帧零漂移）；
  - **Q2 = A（高阶材质单局免费试用）**：在装扮馆未解锁材质的 `skin-confirm`（`buy` 态）弹窗单入口提供「试用1局」激励按钮（日上限 `MATERIAL_TRIAL_AD_DAILY_LIMIT = 3`）；看完激励视频后授予**纯内存单局体验态 `trialBeadStyle`**（**绝不写入 `ownedBeadStyleIds` 或 `settings.beadStyle` 存档**），进入下一局普通关即时生效（盘面渲染 + `TODO-AV-04` ASMR 材质音效/触觉全联动），该局过关推进/重玩/失败重试/暂停重开/回菜单时自动失效回退永久穿戴材质；展厅锁态提示保持只读引导；
  - **Q3 = A（自然断点插屏频控 + 修订 `systems-index.md §3.11`）**：修订 `§3.11` 将原「强制插屏」细化为「局中强弹/无频控插屏（仍禁）；放行温和频控自然断点插屏」，新增冻结常量 `INTERSTITIAL_MIN_CLEARS = 3`、`INTERSTITIAL_LEVEL_INTERVAL = 2`、`INTERSTITIAL_COOLDOWN_SEC = 180`（看完任意激励视频即重置冷却）；仅在普通关 `level-clear` 点「下一关」或「回主界面」时静默非阻塞尝试，禅意/新手/失败/暂停零插屏，展示失败或无能力永不阻断流转；
  - **Q4 = A（Meta 扁平日计数 + 全点位 `AnalyticsPort` 转化漏斗）**：在 `BeadsMeta` 扁平追加 `doubleCoinAdToday`/`doubleCoinAdDate`/`materialTrialAdToday`/`materialTrialAdDate` 并接入 `cloud-sync.ts::mergeBeadsMeta`；新增统一 IAA 漏斗事件 `iaa:offer` / `iaa:click` / `iaa:rewarded` / `iaa:dismissed` / `iaa:error` / `iaa:interstitial`，覆盖新旧全部广告位（`clear-double-coins`、`material-trial`、`natural-break` 及既有 `fail-continue`/`tray-expand`/`stamina-refill`），经 `AnalyticsFeature` 透传至 `services.capabilities?.analytics.track(...)`，零改动 `packages/framework/**`。

---

## 1. 背景与目标

`games/beads` 现网仅接入失败续时（`fail-continue`）、托盘扩槽（`tray-expand`）与 0 心补体（`stamina-refill`）三类偏“卡点救场”的激励视频，缺乏“奖励放大（过关 2× 领豆）”与“先试后买（高阶材质单局体验）”两类高接受度正向激励闭环，亦缺温和自然断点插屏频控与统一广告转化漏斗埋点。框架层 `AdService`（含 `showRewarded` / `showInterstitial`）与 `AnalyticsPort` 已齐备。本单在不触碰任何框架契约与引擎 `.meta` 的前提下，先升级 GDD §3.11/§3.14/§4 真源，再落码闭环并补齐单测与 `clear` 态金样登记。

---

## 2. 权威来源清单（施工与盲审必读）

- 规划方案：`production/plans/2026-12-01-beads-gameplay-research-and-optimization.md`（Track E `TODO-MT-05`）
- 冻结真源：`games/beads/design/gdd/systems-index.md`（§3.11 激励/广告、§3.14 钱包与复刷日上限、§4 事件总线）
- 金样纪律：`docs/architecture/ui-architecture-beads.md` §12、`tools/scripts/check-golden-registration.mjs`、`games/beads/tests/ui-golden-capture.ts`
- 框架只读契约：`packages/framework/src/core/ports/ad-service.ts`、`packages/framework/src/core/ports/analytics.ts`、`packages/framework/src/core/ads/ad-service.ts`
- 既有实现基线：`games/beads/src/config/ad-placements.ts`、`games/beads/src/game/beads-game/effects-dispatch.ts`、`games/beads/src/features/analytics-feature.ts`、`games/beads/src/systems/clear-panel.ts`、`games/beads/src/view/skins-content.ts`、`games/beads/src/game/meta-state.ts`、`games/beads/src/game/cloud-sync.ts`
- 必守教训：`K-045`（只提交本单白名单、不动脏树）、`K-046`（领号防撞）、`K-051/K-053`（金样先登记后官采、禁手改 sha）、`K-089`（断言必红反假绿）、`K-167`（干净锚官采复取）、`K-174`（§3 冻结常量三方对账）、`K-175`（单源派生）、`K-243`（跨 IDE 白名单铁律）、`K-245`（多帧断言逐检查点重取快照）。

---

## 3. 核心契约与精确设计

### 3.1 GDD 真源与冻结常量（`systems-index.md` v2.15 → v2.16）

必须在代码前同步更新 `games/beads/design/gdd/systems-index.md` 与 `systems-index-changelog.md`，使 `pnpm run check:frozen-values` A 面机械校验 100% 匹配：

1. **§3.11 激励视频与温和自然断点插屏（新增 5 个冻结常量 + 修订 Won't）**：

| 常量 | 冻结值 | 归属文件 | 说明 |
|---|---|---|---|
| `CLEAR_DOUBLE_AD_DAILY_LIMIT` | **5** | `src/config/tuning/gameplay.ts` | 过关结算 2× 领豆激励视频每日上限（本地 `YYYY-M-D` 跨日归零；独立于 `CLEAR_COIN_REPLAY_DAILY_CAP = 45`；普通关且未封顶时开放） |
| `MATERIAL_TRIAL_AD_DAILY_LIMIT` | **3** | `src/config/tuning/gameplay.ts` | 高阶珠面材质单局免费试用激励视频每日上限（本地 `YYYY-M-D` 跨日归零） |
| `INTERSTITIAL_MIN_CLEARS` | **3** | `src/config/tuning/gameplay.ts` | 自然断点插屏新手保护门槛（累计过关 `< 3` 零插屏） |
| `INTERSTITIAL_LEVEL_INTERVAL` | **2** | `src/config/tuning/gameplay.ts` | 自然断点插屏最小过关间隔（每满 2 局普通结算后最多尝试 1 次） |
| `INTERSTITIAL_COOLDOWN_SEC` | **180** | `src/config/tuning/gameplay.ts` | 自然断点插屏最小冷却秒数；**任意激励视频看完发奖后同步重置此冷却计时** |

- **§3.11 激励主位与 Won't 修订**：
  - Live 激励位：失败页续时（`fail-continue`）+ 广告加心（`stamina-refill`）+ 托盘扩槽（`tray-expand`）+ **过关 2× 领豆（`clear-double-coins`）** + **高阶材质单局试用（`material-trial`）**；
  - Won't 修订为：`局中强弹插屏 / 无频控插屏 / 未看完激励发奖（允许受 INTERSTITIAL_* 冻结频控约束的自然断点插屏，且禅意/新手/失败零插屏、失败不阻断流转）`。
- **§3.14 协同口径补注**：结算 2× 领豆额外发放的 `+1×` 豆子不计入复刷日上限 `CLEAR_COIN_REPLAY_DAILY_CAP = 45`，且当本次结算已触发复刷封顶安慰奖（`capped === true`）时不开放 2× 翻倍入口（避免绕过复刷封顶）。
- **§4 事件总线新增 6 条 IAA 漏斗事件**（见 §3.5）。

### 3.2 广告位常量（`src/config/ad-placements.ts`）

```ts
export const BEADS_AD_PLACEMENTS = {
  failContinue: 'fail-continue',
  trayExpand: 'tray-expand',
  staminaRefill: 'stamina-refill',
  powerupWindow: 'powerup-window',
  powerupRandom: 'powerup-random',
  powerupTray: 'powerup-tray',
  clearDoubleCoins: 'clear-double-coins',
  materialTrial: 'material-trial',
} as const;

export const BEADS_INTERSTITIAL_PLACEMENTS = {
  naturalBreak: 'natural-break',
} as const;

export type BeadsInterstitialPlacement =
  (typeof BEADS_INTERSTITIAL_PLACEMENTS)[keyof typeof BEADS_INTERSTITIAL_PLACEMENTS];
```

### 3.3 过关结算 2× 领豆（Q1=A）

1. **展示与可点门禁（单源派生）**：
   - `clearDoubleAvailable = (mode === 'normal') && (phase === 'level-clear') && (clearCoins > 0) && !clearCoinsCapped && !clearDoubled && canWatchDoubleCoinAd() && rewardedAdAvailable`；
   - 在真小游戏宿主（`isMiniGame && capabilities?.ads`）下还须同时检查 `capabilities.ads.isPlacementEnabled(BEADS_AD_PLACEMENTS.clearDoubleCoins)`（若未配真广告位则不露出假入口，同 `fail-continue` / `tray-expand` 判例）。
2. **精确几何（零重叠、零穿框、`≥ TOUCH_MIN(88)`）**：
   - 保持 `CLEAR_PANEL_SIZE = { w: 545, h: 585 }` 与底部三钮（`next` / `retry` / `menu`，顶缘 `y = 583`）原坐标逐像素不动；
   - `ClearPanelAction` 新增 `'double-coins'`；`ClearPanelOptions` 新增 `readonly showDoubleCoins?: boolean`；
   - 在 `clearPanelLayout()` 新增 `double-coins` 固定按钮槽位：
     - 命中盒：`rect(385, rewardY - 44, 230, 88)`（`y = 589..677`, `w = 230 ≥ 88`, `h = 88 = TOUCH_MIN`；完全落在 `panel(102.5..647.5, 393..978)` 内；下缘 `589 > 583` 离三钮顶净空 `6px`，上缘 `677 < 680` 离 `timeY` 底净空 `3px`，离 `replay` 钮 `y=853` 净空 `176px`）；
     - 视觉绘制（`view-model.ts::drawClearPanel`）：
       - 当 `snap.clearDoubleAvailable` 为真：`+N 豆` 文本中心左移至 `x = 262`（避开右侧按钮）；在 `double-coins` 槽位内垂直居中绘制视觉高 `64px`（`y = rewardY - 32 = 601..665`）的暖橙胶囊钮（优先复用 `MENU_TEXTURES.clearNextBtn` 9-slice，缺图退化复用 `palette.button` + `palette.clearNextStroke` + `palette.clearNextInk`，**严禁裸 hex**），居中文案 `clearPanelLabel('double-coins', ...)` = `'▶ 2× 领豆'`（字号 `UI_FONT.label` / `28px`，宽 `≤ 155px < 230px` 零穿框），支持 `snap.pressedButton === 'double-coins'` 按下沉降；
       - 当 `!snap.clearDoubleAvailable`（已翻倍 / 封顶 / 日限用尽 / 禅意 / 0 豆）：`double-coins` 按钮不绘制且 `hitClearPanel` 跳过零热区；`+N 豆`（已翻倍时为翻倍后总额 `+2N 豆`）回到居中 `DESIGN_W / 2`。
3. **状态机与防重刷**：
   - `BeadsGame` 内部持有 `_clearDoubled: boolean`（`level-clear` `onEnter` 复位为 `false`）；
   - `PanelRouter` 收到 `action === 'double-coins'` 调用 `h.requestDoubleCoins()`（不关闭结算面板）；
   - `requestDoubleCoins()` 检查 `phase === 'level-clear'`、`clearDoubleAvailable`、`!_watchingAd`，置 `_adKind = 'double-coins'`、`_watchingAd = true`，发 `iaa:click({ placement: 'clear-double-coins', levelId, coins })`，调用 `requestRewardedAd`；
   - `onRewarded` 仅当仍处 `level-clear` 且 `!_clearDoubled` 且 `_clearCoins && _clearCoins.coins > 0 && !_clearCoins.capped` 时执行：调用 `onDoubleClearCoins(extra)`（走 `MetaState.grantDoubleClearCoins(extra)`：扣 1 次今日 2× 额度 + `addCoins(extra)` + 落盘，**不动 `_replayCoins`**），成功后置 `_clearDoubled = true`、更新 `_clearCoins.coins += extra`、播 `AUDIO_CLIP_REVIVE_OK`（或现有正向反馈音）、通知 `onAdRewardedAny` 重置插屏冷却、发 `iaa:rewarded`；
   - `onDismissed` / `onError`：清 `_watchingAd`、不发豆、不置 `_clearDoubled`（按钮保留允许重看）、发 `iaa:dismissed` / `iaa:error`；
   - **快照与零分配**：`BeadsSnapshot` 新增 `clearDoubleAvailable: boolean` 与 `clearDoubled: boolean`，登记于 `snapshot-shards.ts::PANEL_SHARD_KEYS`，在 `snapshot-projection.ts::projectPanelShard` 写出；`ControlMap` 使用模块级冻结查找表（覆盖 `lastLevel × showReplay × showDoubleCoins` 8 种组合 + `CLEAR_OPTS_ZEN`），严禁每帧 `new` 对象。

### 3.4 高阶材质单局免费试用（Q2=A）

1. **纯内存单局体验态（零存档污染铁律）**：
   - `BeadsGame` 新增内存字段 `_trialBeadStyle: string | null = null`；
   - 新增方法：`setTrialBeadStyle(styleId: string | null): void`（非空时校验 `isRegisteredStyleId(styleId)`，非法忽略）、`clearTrialBeadStyle(): void`、`get trialBeadStyle(): string | null`、`get activeBeadStyle(): string`（仅当 `this._mode === 'normal' && this._trialBeadStyle !== null` 时返回 `this._trialBeadStyle`，否则返回 `this._settings.values.beadStyle`）；
   - **严禁**把 `_trialBeadStyle` 写入 `settings.values.beadStyle`、`save-schema` 或 `MetaState.ownedBeadStyleIds`；
   - `snapshot-projection.ts::projectMenuShard` 写 `s.beadStyle = src.activeBeadStyle`；`attachAudioCues` 第五参传 `() => this.activeBeadStyle` ⇒ 体验局内盘面视觉 + `TODO-AV-04` 物理接触微震与音色实时全联动；
   - **单局自动回退**：普通局（`this._mode === 'normal'`）只要存在 `_trialBeadStyle`，在以下任一“本局结束/离局”动作时立即调用 `clearTrialBeadStyle()`：`_advanceAfterClear()`、`retryLevel()`、`restartRun()`、`exitToMenu()`、`startSprintRun()`（注意：仅在本局已经进入过 `playing` 后离局才清空！在菜单看完试用广告后刚设置的 `_trialBeadStyle` 由 `_trialArmedInRun` 标志保护：`_setupLevel` 进普通关时置 `_trialArmedInRun = true`，上述离局点检测 `if (this._trialArmedInRun)` 再清空 `_trialBeadStyle` 与 `_trialArmedInRun`，避免在菜单刚点试用还没进关、因初始化或切换误清！进禅意局 `startZenLevel` 不消费、不激活 `_trialBeadStyle`）。
2. **装扮馆 `skin-confirm` 单入口 UX 与几何（零穿框、`≥ TOUCH_MIN(88)`）**：
   - `MetaAction` 新增 `'skin-confirm-trial'`；`MetaViewData` 新增 `readonly materialTrialAdsLeft?: number`、`readonly trialBeadStyle?: string | null`；
   - `SKIN_CONFIRM_GEO` 新增 `triBtnW: 146`、`triBtnGap: 14`（`146×3 + 14×2 = 466 ≤ plate.w(549)`，左右边距各 `41.5px`，高度 `76`、命中高 `Math.max(76, TOUCH_MIN) = 88`）；
   - `meta-layout.ts`：`skin-confirm` 使用独立 `skinConfirmLayout()`（保留 `stamina-empty` 用 `twoButtonConfirmLayout()` 零改动），底部三钮自左向右：`skin-confirm-cancel`（`x = plate.x + 41.5`）、`skin-confirm-trial`（`x = plate.x + 201.5`）、`skin-confirm-ok`（`x = plate.x + 361.5`）；
   - `skins-content.ts::drawSkinConfirmPage`：
     - `isBuy === true`（未拥有材质确认页）：绘制三钮「取消 / 试用1局 / 确认购买」（使用 `UI_FONT.label` / `28px` 或 `24px`，4 字宽 `≤ 112px < 146px` 零穿框；当 `materialTrialAdsLeft === 0` 时按钮置禁用态文案 `'今日已试'`，当 `trialBeadStyle === styleId` 时置禁用态文案 `'已选试用'`）；在内容框底部（`innerY + 18` 附近）轻字显示 `看视频免费试用 1 局（今日余 ${left}/${MATERIAL_TRIAL_AD_DAILY_LIMIT}）`（零裸 hex，复用 `WOOD_CONTENT_TEXT` / `palette`）；
     - `isBuy === false`（`equip` 态已拥有材质切换页）：跳过绘制 `skin-confirm-trial`，只绘左「取消」与右「确认穿戴」；
   - `beads-shell.ts`：
     - 打开 `skin-confirm`（`buy` 态）且可试用时发 1 次 `iaa:offer({ placement: 'material-trial', styleId })`；
     - `_applyMetaAction` 处理 `'skin-confirm-trial'`：校验 `skinConfirmMode === 'buy'`、`styleId` 合法且未拥有、`meta.canWatchMaterialTrialAd`、`play.trialBeadStyle !== styleId`、`!_materialTrialPending`、广告位可用；发 `iaa:click({ placement: 'material-trial', styleId })`；调 `requestRewardedAd(services, BEADS_AD_PLACEMENTS.materialTrial, ...)`；
     - `onRewarded`：调用 `meta.consumeMaterialTrialAd()` → `play.setTrialBeadStyle(styleId)` → 通知插屏频控 `recordRewardedAd(clock())` → 发 `iaa:rewarded` → 关闭 `skin-confirm` 弹窗（切回 `skins` 或 `none` 并触发重绘）；
     - `onDismissed` / `onError`：清 pending、发 `iaa:dismissed` / `iaa:error`、不扣次、不设试用态。
   - **装扮馆主弹窗零破坏**：`skins` 页面已选试用态时可在卡片状态文案上保持简洁或标 `下局试用`（可选非阻断），严禁改变 `skinCardBoxes` 与任何 `ui-golden` 11 态画面。

### 3.5 自然断点插屏频控与统一 `AnalyticsPort` 漏斗（Q3=A + Q4=A）

1. **`InterstitialPacer`（位于 `src/game/beads-game/effects-dispatch.ts`，纯 TS 无引擎依赖）**：
   - 构造入参：`{ clock: () => number; minClears?: number; levelInterval?: number; cooldownSec?: number }`（默认取冻结常量 `INTERSTITIAL_MIN_CLEARS`、`INTERSTITIAL_LEVEL_INTERVAL`、`INTERSTITIAL_COOLDOWN_SEC`）；
   - 状态：`totalClears`（初始化可同步账号已通关数）、`clearsSinceLast`、`lastAdMs`（初始 `-Infinity`）；
   - 方法：
     - `recordNormalClear(): void`（普通关过关时 `totalClears++`、`clearsSinceLast++`）；
     - `recordRewardedAd(): void`（**任意激励视频看完发奖时调用** ⇒ `lastAdMs = clock()`，重置 180s 冷却）；
     - `evaluate(): { allowed: true } | { allowed: false; reason: 'newbie' | 'interval' | 'cooldown' }`：
       1. `totalClears < minClears` ⇒ `{ allowed: false, reason: 'newbie' }`；
       2. `clearsSinceLast < levelInterval` ⇒ `{ allowed: false, reason: 'interval' }`；
       3. `(clock() - lastAdMs) < cooldownSec * 1000` ⇒ `{ allowed: false, reason: 'cooldown' }`；
       4. 否则 `{ allowed: true }`；
     - `markShown(): void`（插屏真实展示成功后：`clearsSinceLast = 0; lastAdMs = clock()`）。
2. **`requestInterstitialAd(services, placement, onDone)`（位于 `effects-dispatch.ts`）**：
   - 若 `services.capabilities?.ads?.showInterstitial` 存在且 `isPlacementEnabled(placement)`（或允许直接调用 `showInterstitial` 由其返回 `false`），调用 `void adService.showInterstitial(placement).then(shown => onDone(Boolean(shown)), () => onDone(false))`；否则同步/微任务回调 `onDone(false)`；**永不抛异常、永不阻断游戏流转**。
3. **触发点与免疫清单（`BeadsShell`）**：
   - 仅在 **普通关 `level-clear` 过渡到下一关（`onAfterClearAdvance`）** 或 **从普通关 `level-clear` 点击「回主界面」（`showMenu` 且离开前 `play.mode === 'normal' && play.phase === 'level-clear'`）** 时触发 `_maybeTriggerNaturalBreakInterstitial(trigger)`；
   - **严格零插屏场景**：禅意模式（`zen`）、冲刺模式（`sprint`）、未来每日模式（`daily`）、失败页（`game-over`）、暂停回菜单（`paused`）、新手前 3 关（`totalClears < 3`）、刚看完任意激励视频 180s 内；
   - **非阻塞保障**：先完成「下一关 / 回主菜单」状态切换，再静默触发插屏评估与展示（或并行非阻塞），无论是否展示、无论成功失败均不影响界面可用性；每次评估或尝试均发 `iaa:interstitial({ placement: 'natural-break', trigger, shown, reason })`。
4. **统一 IAA 转化漏斗事件（`services.events` → `AnalyticsFeature` → `AnalyticsPort`）**：
   - 6 条事件全部登记进 `systems-index.md §4`：
     - `iaa:offer`: `{ placement: string; levelId?: string; styleId?: string; coins?: number }`
     - `iaa:click`: `{ placement: string; levelId?: string; styleId?: string; coins?: number }`
     - `iaa:rewarded`: `{ placement: string; levelId?: string; styleId?: string; coins?: number }`
     - `iaa:dismissed`: `{ placement: string; levelId?: string; styleId?: string }`
     - `iaa:error`: `{ placement: string; levelId?: string; styleId?: string }`
     - `iaa:interstitial`: `{ placement: string; trigger: string; shown: boolean; reason: string }`
   - 覆盖全部 6 个活跃点位：`clear-double-coins`、`material-trial`、`natural-break`、`fail-continue`、`tray-expand`、`stamina-refill`；
   - `AnalyticsFeature` 订阅上述 6 条事件，过滤掉 `undefined` 字段后透传 `analytics.track(eventName, params)`，不破坏已有 `level:cleared` / `level:failed` / `powerup:used` / `game:started` 映射。

### 3.6 Meta 持久化与云端合并（Q4=A）

- `meta-save-schema.ts`：
  - `BeadsMeta` 新增 4 个扁平字段：
    - `doubleCoinAdToday: number`（钳 `[0, CLEAR_DOUBLE_AD_DAILY_LIMIT]`，默认 `0`）
    - `doubleCoinAdDate: string`（默认 `''`）
    - `materialTrialAdToday: number`（钳 `[0, MATERIAL_TRIAL_AD_DAILY_LIMIT]`，默认 `0`）
    - `materialTrialAdDate: string`（默认 `''`）
  - **不改动 `META_SAVE_VERSION`**（保持当前版本，老档缺省字段由 `normalizeBeadsMeta` 安全回落 `0` / `''`）。
- `meta-state.ts`：
  - 新增 `get doubleCoinAdsLeft(): number`、`get canWatchDoubleCoinAd(): boolean`、`grantDoubleClearCoins(extraCoins: number): boolean`（检查跨日归零 + 日限 + `extraCoins > 0`；扣次 + `addCoins(extraCoins)` + 写盘 + 发 `wallet:changed`；**严禁触碰 `_replayCoins`**）；
  - 新增 `get materialTrialAdsLeft(): number`、`get canWatchMaterialTrialAd(): boolean`、`consumeMaterialTrialAd(): boolean`（检查跨日归零 + 日限；扣次 + 写盘）。
- `cloud-sync.ts`：
  - `mergeBeadsMeta` 对 `doubleCoinAd` 与 `materialTrialAd` 复用既有 `mergeDailyCounter(...)`（取较新日期，同日取大，防止双端绕过日上限）。

---

## 4. 文件变更白名单（硬边界）

> 执行端严禁修改本清单之外的任何文件；若遇必须越界的情况，立即停下向用户/规划端回报。

### 4.1 文档与金样登记（3 份）
- `games/beads/design/gdd/systems-index.md`（v2.15 → v2.16：§3.11 修订 + 5 常量、§3.14 协同注、§4 6 条 `iaa:*` 事件）
- `games/beads/design/gdd/systems-index-changelog.md`（追加 v2.16 变更行）
- `docs/architecture/ui-architecture-beads.md`（§12 新增日期戳视觉变更登记行，与 `clear` 金样同提交）

### 4.2 业务源码（21 份现有 `games/beads/src/**`，零新增 `src/` 文件）
- `games/beads/src/game/beads-game-types.ts`（**执行端补登**，用户 2026-12-06 裁定：Task 3.2 要求 `BeadsGameOptions` 新增四可选字段，该接口正本在此文件，规划时遗漏）
- `games/beads/src/config/ad-placements.ts`
- `games/beads/src/config/tuning/gameplay.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/cloud-sync.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/features/analytics-feature.ts`
- `games/beads/src/systems/clear-panel.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/snapshot-shards.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/control-map.ts`
- `games/beads/src/game/beads-game/panel-router.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/view/view-model.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/skins-geometry.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/game/beads-shell.ts`

### 4.3 自动镜像（21 份，由 `pnpm run framework:sync` 自动写入）
- 对应上述 21 份 `games/beads/src/**` 在 `games/beads/cocos/assets/scripts/game/**` 下的同路径镜像文件（零新增 `.ts` ⇒ 零新增 `.ts.meta`）。

### 4.4 测试与官采金样夹具
- `games/beads/tests/positive-iaa.test.ts`（**新增**）
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（仅在干净锚通过 `ui-golden-capture.ts` 官采更新 `clear` 态 1 帧，其余 10 帧 sha 零漂移）
- 存量测试最小同步（仅当既有断言强依赖按钮计数或 `BeadsMeta` 全字段 `toEqual` 时才允许最小适配，严禁削弱任何断言）：
  - `games/beads/tests/clear-panel.test.ts`
  - `games/beads/tests/meta-state.test.ts`
  - `games/beads/tests/cloud-sync.test.ts`
  - `games/beads/tests/snapshot-shards.test.ts`
- 交接包回填与 pre-commit 自动产物：
  - `production/specs/beads-mt-05-positive-iaa/tasks.md`
  - `production/specs/beads-mt-05-positive-iaa/checklist.md`
  - `ctx/index.json`、`ctx/hot-files.md`、`ctx/reads-summary.md`（由 pre-commit 钩子自动生成）

---

## 5. Out of Scope（严禁越界）

- ❌ 修改 `packages/framework/**`（框架层 `AdService` / `AnalyticsPort` 已齐备，零改动）
- ❌ 修改 `SAVE_VERSION(7)` 或 `save-schema.ts`、`META_SAVE_VERSION` 升版
- ❌ 新建或手工编辑任何 `.scene` / `.prefab` / `.meta` 文件（零新增 `src/` 文件）
- ❌ 修改 `palette.ts` 或 `wood-palette.ts`（所有新 UI 必须复用既有色盘 token，禁止裸 `#rrggbb` / `rgba()`）
- ❌ 修改 `gallery` / `gallery-card` / `level-detail` / `stamina-empty` / `finish-panel` 布局与文案
- ❌ 修改 `ui-golden` 除 `clear` 外的其余 10 帧（若除 `clear` 外任一帧 sha 漂移即 P0 失败）
- ❌ 触碰 `TODO-MT-04`（`WXG-T-1190`）的任何文件或并发脏树

---

## 6. 验收场景（Test Scenarios，必须全部在 `positive-iaa.test.ts` 落地）

1. **Scenario 1 — 过关结算 2× 领豆全链路与反作弊**：
   - 普通关首次过关（非封顶、`clearCoins > 0`）⇒ `snap.clearDoubleAvailable === true`、`clearDoubled === false`、`clearPanelLayout` 的 `double-coins` 按钮严格 `230×88 ≥ TOUCH_MIN(88)` 且与 `next`/`retry`/`menu`/`replay` 零重叠；
   - 点击 `double-coins` 触发激励视频且看完（`onRewarded`）⇒ 钱包精确额外增加 `+clearCoins`、面板 `snap.clearCoins` 更新为 `2×`、`snap.clearDoubled === true`、`snap.clearDoubleAvailable === false`、同局二次点击无效；
   - 未看完关闭（`onDismissed`）或广告报错（`onError`）⇒ 零额外发豆、`clearDoubled === false`、`doubleCoinAdsLeft` 不扣减、按钮保持可重试；
   - 复刷封顶（`capped === true`）、禅意模式（`zen`）、或当日已用完 `CLEAR_DOUBLE_AD_DAILY_LIMIT(5)` 次 ⇒ `clearDoubleAvailable === false` 且点击热区无效；跨本地日期次日自动恢复 `5/5`；且 2× 发豆绝不增加 `replayCoinsToday`。
2. **Scenario 2 — 高阶材质单局免费试用与零存档污染**：
   - 在装扮馆点击未解锁珠面打开 `skin-confirm`（`buy` 态）⇒ 布局存在 `skin-confirm-cancel` / `skin-confirm-trial` / `skin-confirm-ok` 三钮且均 `≥ 146×88` 互不重叠；
   - 点击 `skin-confirm-trial` 并看完激励视频 ⇒ `meta.materialTrialAdsLeft` 减 1（`3→2`），`play.trialBeadStyle === targetStyleId`，但 `meta.ownsBeadStyle(targetStyleId) === false` 且 `settings.beadStyle` 与持久化存档**零变动**；
   - 进普通关开玩 ⇒ 快照 `snap.beadStyle === targetStyleId` 且 `activeBeadStyle === targetStyleId`（盘面渲染 + ASMR 材质反馈生效）；
   - 本局过关点「下一关」/ 重玩 / 失败回菜单 / 暂停回菜单任一离局路径后 ⇒ `play.trialBeadStyle === null`、`snap.beadStyle` 自动回退永久 `settings.beadStyle`；
   - 进禅意模式不消耗/不覆盖未用完的普通关体验卡；已拥有材质打开 `skin-confirm`（`equip` 态）时不展示且不响应 `skin-confirm-trial`；当日用满 `MATERIAL_TRIAL_AD_DAILY_LIMIT(3)` 次后拦截点击，跨日恢复 `3/3`。
3. **Scenario 3 — 自然断点插屏频控矩阵**：
   - `InterstitialPacer` 单测 + `BeadsShell` 集成测：
     - 新手前 2 关（`totalClears < 3`）过关点「下一关/回主界面」⇒ 零插屏（`reason: 'newbie'`）；
     - 满 3 关且间隔 `< 2` 局 ⇒ 零插屏（`reason: 'interval'`）；
     - 满 3 关且满 2 局间隔、冷却已过 ⇒ 触发 `showInterstitial('natural-break')`；展示后 180s 内再满 2 局 ⇒ 零插屏（`reason: 'cooldown'`）；
     - 冷却满足前若玩家刚看完任意激励视频（如刚看了 2× 领豆 / 续时 / 材质试用 / 补心）⇒ 冷却立即重置，180s 内零插屏（杜绝连看双广告）；
     - 禅意过关、失败页回菜单、暂停回菜单 ⇒ 绝对零插屏；
     - `showInterstitial` 返回 `false` 或 reject ⇒ 流转（进下一关 / 回主菜单）正常完成、零抛错。
4. **Scenario 4 — 全点位 `AnalyticsPort` 转化漏斗验证**：
   - 挂入 `AnalyticsFeature` 与内存 spy `AnalyticsPort`，分别驱动 `clear-double-coins`、`material-trial`、`natural-break` 及既有 `fail-continue` / `tray-expand` / `stamina-refill` 的展示/点击/完成/跳过/报错路径，断言 `analytics.track` 均收到对应 `iaa:offer` / `iaa:click` / `iaa:rewarded` / `iaa:dismissed` / `iaa:error` / `iaa:interstitial` 事件且字段准确、零 `undefined` 泄漏。
5. **Scenario 5 — Meta 存档降级与云端合并**：
   - 老版 `BeadsMeta`（不含新 4 字段）经 `normalizeBeadsMeta` 自动补齐为 `0` / `''` 且不丢失既有字段；越界负数/超上限值按冻结上限钳位；
   - `mergeBeadsMeta` 同日取大、跨日取新日期，确保多端同步不回退日限计数。
6. **Scenario 6 — 冻结常量与金样硬门**：
   - `pnpm run check:frozen-values` 5 个新常量全进 A 面且 0 FAIL；
   - `ui-golden.test.ts` 全 13 例全绿，且相对 Base `05345a3f` 仅 `clear` 1 帧变更、其余 10 帧 sha 逐字节一致；`bead-style-seal.test.ts` 12/12 全绿。
