# Tasks: TODO-MT-05 正向 IAA 闭环补强

> 关联 Spec：`production/specs/beads-mt-05-positive-iaa/spec.md` ｜ Task ID：`WXG-T-1191`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-mt-05-positive-iaa/`：
1. 完整阅读 `production/specs/beads-mt-05-positive-iaa/spec.md`、`tasks.md`、`checklist.md` 及 Spec §2 列出的权威来源与 `K-045/046/051/053/089/167/174/175/243/245` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L6、热路径零分配、色值复用 palette 禁裸 hex、禁止 Math.random()、零改 `packages/framework/**` / `SAVE_VERSION(7)` / `META_SAVE_VERSION`、零新增 `games/beads/src/**` 文件 ⇒ 零新增 `.ts.meta`）；不得触碰 `§5 Out of Scope`；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；注意 Task 5 须先在 `docs/architecture/ui-architecture-beads.md §12` 登记再在干净锚跑 `ui-golden-capture.ts` 仅更新 `clear` 态 1 帧（其余 10 帧零漂移）；完成后运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 冻结真源（§3.11/§3.14/§4）、广告位常量与 Meta 持久化/云同步
  - [x] SubTask 1.1: 先更新 GDD 真源与代码常量镜像（确保三方对账 A 面先绿）
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`、`games/beads/src/config/ad-placements.ts`、`games/beads/src/config/tuning/gameplay.ts`
    - **具体改法**：
      - `systems-index.md` 升级 v2.15 → v2.16（`WXG-T-1191`）：§3.11 修订插屏 Won't 为“禁局中强弹/无频控插屏，放行受冻结频控的自然断点插屏”，新增 5 条冻结常量行 `CLEAR_DOUBLE_AD_DAILY_LIMIT = 5`、`MATERIAL_TRIAL_AD_DAILY_LIMIT = 3`、`INTERSTITIAL_MIN_CLEARS = 3`、`INTERSTITIAL_LEVEL_INTERVAL = 2`、`INTERSTITIAL_COOLDOWN_SEC = 180`，更新 Live 激励位表；§3.14 补 2× 领豆不计入复刷日上限且封顶态不开放注；§4 新增 `iaa:offer`/`iaa:click`/`iaa:rewarded`/`iaa:dismissed`/`iaa:error`/`iaa:interstitial` 6 行；
      - `systems-index-changelog.md` 追加 v2.16 条目；
      - `ad-placements.ts` 扩展 `BEADS_AD_PLACEMENTS`（`clearDoubleCoins: 'clear-double-coins'`、`materialTrial: 'material-trial'`）并导出 `BEADS_INTERSTITIAL_PLACEMENTS = { naturalBreak: 'natural-break' } as const` 与 `BeadsInterstitialPlacement`；
      - `tuning/gameplay.ts` 导出上述 5 个冻结常量（逐字匹配 §3.11）。
    - **验证命令**：`pnpm run check:frozen-values && pnpm run typecheck`
  - [x] SubTask 1.2: 扩展 `BeadsMeta` 扁平日计数、`MetaState` 方法与云同步合并
    - **目标文件**：`games/beads/src/game/meta-save-schema.ts`、`games/beads/src/game/meta-state.ts`、`games/beads/src/game/cloud-sync.ts`
    - **具体改法**：
      - `meta-save-schema.ts`：`BeadsMeta` 扁平追加 `doubleCoinAdToday`/`doubleCoinAdDate`/`materialTrialAdToday`/`materialTrialAdDate`（**不动 `META_SAVE_VERSION`**）；`defaultBeadsMeta` / `normalizeBeadsMeta` 分别按 `CLEAR_DOUBLE_AD_DAILY_LIMIT` 与 `MATERIAL_TRIAL_AD_DAILY_LIMIT` 钳制并兼容旧档；
      - `meta-state.ts`：新增 `doubleCoinAdsLeft`/`canWatchDoubleCoinAd`/`grantDoubleClearCoins(extraCoins)`（严禁修改 `_replayCoins`）与 `materialTrialAdsLeft`/`canWatchMaterialTrialAd`/`consumeMaterialTrialAd()`，跨本地 `YYYY-M-D` 自动归零；
      - `cloud-sync.ts`：`mergeBeadsMeta` 补充 `doubleCoinAd` 与 `materialTrialAd` 的 `mergeDailyCounter(...)` 合并。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/cloud-sync.test.ts`

- [x] Task 2: 统一 IAA 漏斗、`InterstitialPacer` 与 `AnalyticsFeature` 透传
  - [x] SubTask 2.1: 落地漏斗助手、插屏调用与 `InterstitialPacer` 纯频控状态机
    - **目标文件**：`games/beads/src/game/beads-game/effects-dispatch.ts`
    - **具体改法**：
      - 导出 `IaaFunnelStage`、`IaaFunnelPayload`、`IaaInterstitialPayload` 与 `emitIaaFunnel(events, stage, payload)`、`emitIaaInterstitial(events, payload)`；
      - 导出 `requestInterstitialAd(services, placement, onDone)`（非阻塞、异常安全降级 `false`）；
      - 导出 `InterstitialPacer` 类（支持注入 `clock` 与初始 `totalClears`，实现 `recordNormalClear`、`recordRewardedAd`、`evaluate`、`markShown`，默认阈值直接读 §3.11 冻结常量）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.2: `AnalyticsFeature` 订阅 6 条 `iaa:*` 漏斗事件并透传至 `AnalyticsPort`
    - **目标文件**：`games/beads/src/features/analytics-feature.ts`
    - **具体改法**：
      - 在 `init` 中订阅 `iaa:offer`、`iaa:click`、`iaa:rewarded`、`iaa:dismissed`、`iaa:error`、`iaa:interstitial`，安全构建 `AnalyticsParams`（剔除 `undefined`）后调用 `analytics.track(eventName, params)`；保持既有 `level:cleared` / `level:failed` / `powerup:used` 逻辑零改动。
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/effects-dispatch.test.ts`

- [x] Task 3: 过关结算 2× 领豆（Panel / 快照 / 路由 / 状态机 / 视图）
  - [x] SubTask 3.1: 扩展 `ClearPanel` 布局、快照分片与零分配控件映射/路由
    - **目标文件**：`games/beads/src/systems/clear-panel.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`、`games/beads/src/game/beads-game/control-map.ts`、`games/beads/src/game/beads-game/panel-router.ts`
    - **具体改法**：
      - `clear-panel.ts`：`ClearPanelAction` 增 `'double-coins'`；`ClearPanelOptions` 增 `showDoubleCoins?: boolean`；`clearPanelLayout()` 新增 `double-coins` 槽 `rect(385, rewardY - 44, 230, 88)`；`hitClearPanel` 当 `!opts.showDoubleCoins` 时跳过；`clearPanelLabel` 返回 `'▶ 2× 领豆'`；
      - `state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts`：`BeadsSnapshot` 与 `PANEL_SHARD_KEYS` 新增 `clearDoubleAvailable: boolean`、`clearDoubled: boolean` 并在 `projectPanelShard` 投影；`projectMenuShard` 读 `src.activeBeadStyle`；
      - `control-map.ts`：`ControlMapHost` 增 `clearDoubleAvailable: boolean`，用模块级冻结表覆写 `clearPanelOptions()`（零分配）；
      - `panel-router.ts`：`PanelRouterHost` 增 `requestDoubleCoins()`，`level-clear` 分派 `action === 'double-coins'`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/clear-panel.test.ts`
  - [x] SubTask 3.2: 落地 `BeadsGame` 2× 领豆状态机、内存体验材质、既有激励漏斗与结算面板渲染
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/view/view-model.ts`
    - **具体改法**：
      - `beads-game.ts`：
        - `BeadsGameOptions` 增 `canWatchDoubleCoinAd?`、`onDoubleClearCoins?`、`onAdRewardedAny?`、`onAfterClearAdvance?`；
        - 实现 `_clearDoubled`、`clearDoubleAvailable`、`requestDoubleCoins()`、`_onAdRewarded` `'double-coins'` 分支（更新 `_clearCoins.coins += extra`、置 `_clearDoubled = true`、发 `iaa:rewarded`、调 `onAdRewardedAny`），`level-clear` 进态复位 `_clearDoubled = false` 并在可翻倍时发 1 次 `iaa:offer`；
        - 对既有 `fail-continue` / `tray-expand` / `stamina-refill` 补齐 `iaa:click`/`iaa:rewarded`/`iaa:dismissed`/`iaa:error` 与 `onAdRewardedAny`；
        - 实现纯内存 `_trialBeadStyle` + `_trialArmedInRun`、`setTrialBeadStyle`、`clearTrialBeadStyle`、`activeBeadStyle`（仅 `normal` 生效；`attachAudioCues` 第 5 参绑定 `() => this.activeBeadStyle`；普通局进入 `_setupLevel` 后离局自动清空，进 `zen` 不消费不激活）；
        - `_advanceAfterClear` 推进下一关/通关后触发 `onAfterClearAdvance?.()`；
      - `view-model.ts`：`drawClearPanel` 在 `snap.clearDoubleAvailable` 时将 `+N 豆` 左移至 `x = 262`，并在 `double-coins` 槽位垂直居中绘高 `64px` 按钮「▶ 2× 领豆」（复用 `MENU_TEXTURES.clearNextBtn` 9-slice / `palette` token，零裸 hex）；其余态按钮隐藏且 `+N 豆` 居中。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/audio-cadence.test.ts tests/bead-material-feedback.test.ts`

- [x] Task 4: 装扮馆材质单局试用 UX 与壳层插屏频控闭环
  - [x] SubTask 4.1: 更新装扮馆二次确认弹窗三钮几何、布局与纯视图
    - **目标文件**：`games/beads/src/view/meta-types.ts`、`games/beads/src/view/skins-geometry.ts`、`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/skins-content.ts`
    - **具体改法**：
      - `meta-types.ts`：`MetaAction` 增 `'skin-confirm-trial'`，`MetaViewData` 增 `materialTrialAdsLeft?: number`、`trialBeadStyle?: string | null`；
      - `skins-geometry.ts`：`SKIN_CONFIRM_GEO` 增 `triBtnW: 146, triBtnGap: 14`；
      - `meta-layout.ts`：`skin-confirm` 使用独立 `skinConfirmLayout()`，底部注册 `skin-confirm-cancel` / `skin-confirm-trial` / `skin-confirm-ok`（各 `146×88` 互不重叠；`stamina-empty` 保持 `twoButtonConfirmLayout()` 零改动）；
      - `skins-content.ts`：`drawSkinConfirmPage` 在 `isBuy` 态绘制三钮「取消 / 试用1局 / 确认购买」（`UI_FONT.label` 防穿框；次数耗尽显示禁用态「今日已试」，已选同款显示「已选试用」）与内容框底行剩余试用次数提示；`equip` 态跳过 `skin-confirm-trial`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts`
  - [x] SubTask 4.2: `BeadsShell` 接线 2× 领豆、材质试用激励、全激励漏斗与自然断点插屏频控
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：
      - 构造 `BeadsGame` 时注入 `canWatchDoubleCoinAd`、`onDoubleClearCoins`、`onAdRewardedAny`、`onAfterClearAdvance`；
      - 实例化 `InterstitialPacer`（用当前账号已通关关数初始化 `totalClears`）；监听 `level:cleared` 调 `recordNormalClear()`；所有激励发奖（含壳层 `stamina-refill` 与 `material-trial` 以及玩法侧回调）均调 `recordRewardedAd()` 并补全 `iaa:*` 漏斗事件；
      - 在 `skin-tap` 进入 `skin-confirm(buy)` 时发 `iaa:offer({ placement: 'material-trial', styleId })`；在 `_applyMetaAction` 处理 `'skin-confirm-trial'`（校验未拥有 + 日限 + 非在飞 → `requestRewardedAd` → `consumeMaterialTrialAd` + `play.setTrialBeadStyle(styleId)` + 关闭确认弹窗）；在 `MetaViewData` 投影 `materialTrialAdsLeft` 与 `trialBeadStyle`；
      - 在 `onAfterClearAdvance` 与 `showMenu()`（仅离开前 `play.mode === 'normal' && play.phase === 'level-clear'`）调用非阻塞 `_maybeTriggerNaturalBreakInterstitial(trigger)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/zen-mode.test.ts`

- [x] Task 5: 专项单测、§12 视觉登记 + 干净锚 `clear` 金样官采、镜像同步与全量门禁
  - [x] SubTask 5.1: 新增 `positive-iaa.test.ts` 覆盖 Spec §6 Scenarios 1–5 并按需同步存量测试
    - **目标文件**：`games/beads/tests/positive-iaa.test.ts`（新增），按需最小同步 `clear-panel.test.ts` / `meta-state.test.ts` / `cloud-sync.test.ts` / `snapshot-shards.test.ts`
    - **具体改法**：完整落地 Scenarios 1–5（遵循 K-089 反假绿 + K-245 每检查点独立取快照）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/positive-iaa.test.ts tests/clear-panel.test.ts tests/meta-state.test.ts tests/cloud-sync.test.ts tests/snapshot-shards.test.ts tests/beads-shell.test.ts tests/zen-mode.test.ts`
  - [x] SubTask 5.2: 先登记 §12、官采重抓 `clear` 态金样（其余 10 帧零漂移）、同步 20 份 Cocos 镜像并跑通 `verify`
    - **目标文件**：`docs/architecture/ui-architecture-beads.md`、`games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`、20 份 `games/beads/cocos/assets/scripts/game/**` 镜像件、`production/specs/beads-mt-05-positive-iaa/checklist.md`
    - **具体改法**：
      - 先在 `docs/architecture/ui-architecture-beads.md §12` 新增日期戳登记行（满足 `check-golden-registration.mjs` 规则：以 `**…登记…（YYYY-MM-DD` 开头，例如 `**视觉变更登记（2026-12-06 · WXG-T-1191 / TODO-MT-05）**：...`）；
      - 按 K-167 在可复现锚用 `WXG298_SOURCE_REV=$(git rev-parse --short HEAD) node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts` 官采更新 `wxg-t-298-ui-golden.json`，并核验相对 Base 仅 `clear` 1 帧 sha 变更、其余 10 帧零漂移；
      - 执行 `pnpm run framework:sync` 同步 20 份 Cocos 镜像，跑通全量验证门禁并回填 `checklist.md` §1–§4。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/positive-iaa.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 2, Task 3
- Task 5 depends on Task 3, Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` [P1] 暂停重开与直跳关漏清 `_trialBeadStyle`，违反 spec Q2=A「暂停重开自动失效回退」
  - **目标文件**：`games/beads/src/game/beads-game.ts`（+ `framework:sync` 镜像）、`games/beads/tests/positive-iaa.test.ts`
  - **具体修改要求**：
    1. 在 `BeadsGame._resetLevelForArtifact()`（暂停菜单 `case 'restart'` 入口，line 3932）装配关卡前补齐：
       `if (this._trialArmedInRun) { this.clearTrialBeadStyle(); this._trialArmedInRun = false; }`，杜绝暂停重开无限白嫖单局体验材质；
    2. 在 `BeadsGame.goToLevel()`（line 2701）同法补齐 `if (this._trialArmedInRun)` 清理（菜单领卡未进关时 `_trialArmedInRun === false`，不受影响；局内直跳则即时回退）；
    3. 在 `positive-iaa.test.ts` Scenario 2 补齐「暂停重开（`paused` → `restart`）」与「失败重试（`game-over` → `retryLevel`）」两条离局腿实测断言（遵循 K-089 / K-245，断言 `trialBeadStyle === null` 且 `snapshot.beadStyle === DEFAULT_BEAD_STYLE_ID`）。
  - **验证命令**：`pnpm run framework:sync && pnpm --filter @wxgame/beads exec vitest run tests/positive-iaa.test.ts`

- [ ] `T-Fix-02` [P1] 非小游戏宿主（浏览器 harness / Node）下 `skin-confirm-trial` 激励广告断链并永久锁死；菜单 `stamina-refill` 广播腿漏发 `iaa:*` 漏斗
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（+ `framework:sync` 镜像）、`games/beads/tests/positive-iaa.test.ts`
  - **具体修改要求**：
    1. 在 `BeadsShell` 增加 `_materialTrialStyleId: string | null = null` 与统一收口私有方法（如 `_finishMaterialTrialRewarded()` / `_finishMaterialTrialDismissed()` / `_finishMaterialTrialError()`），让 `skin-confirm-trial` 传给 `requestRewardedAd` 的 `handlers` 与 `init()` 中 `services.rewardedAd.onRewarded/onClose/onError` 广播订阅共用同一收口逻辑（用 `_materialTrialPending` 单飞守卫防双触发）；确保在 `!isMiniGame`（Web harness / Node）下看完/关闭/报错均可正确扣次、设体验态、清 pending、发 `iaa:rewarded/dismissed/error` 并安全收窗；
    2. `onRewarded` 关闭确认弹窗前守卫 `if (this._phase.overlay === 'skin-confirm')`，避免极端情况下广告在飞期间已关闭确认页时误关底层 `skins` 页；
    3. 同步收口 `BeadsShell.init` 中 `_refillPending` 的 `onRewarded/onClose/onError` 广播腿：三腿均以 `if (!this._refillPending) return;` 守卫，并补齐 `emitIaaFunnel(services.events, 'rewarded' | 'dismissed' | 'error', { placement: BEADS_AD_PLACEMENTS.staminaRefill })`；
    4. 在 `positive-iaa.test.ts` 补一条 **非小游戏宿主（`isMiniGame: false` + `MockRewardedAdProvider.settle`）** 壳层单测，覆盖 `skin-confirm-trial`（complete / skip / error）与菜单 `stamina-refill` 的发奖、解锁 pending 与 `iaa:*` 漏斗上报。
  - **验证命令**：`pnpm run framework:sync && pnpm --filter @wxgame/beads exec vitest run tests/positive-iaa.test.ts tests/beads-shell.test.ts`

- [ ] `T-Fix-03` [P1] 装扮馆 `skin-confirm`（`buy` 态）试用余量提示与确认文案纵向重叠 10.2px 且水平穿出 456px 内容框
  - **目标文件**：`games/beads/src/view/skins-content.ts`（+ `framework:sync` 镜像）
  - **具体修改要求**：
    1. 现实现中 `prompt`（`innerY + contentH * 0.14 = innerY + 35.84`，`UI_FONT.label` 28px ⇒ 占 `21.84..49.84`）与新增试用提示（`innerY + 18`，`UI_FONT.label` 28px ⇒ 占 `4..32`）纵向直接重叠 `10.16px`，且 28px 宽约 `482px > contentW(456)` 穿框；
    2. 保留 `equip` 态原坐标不动；仅在 `isBuy === true` 时适度上移珠子预览 / 名称 / 确认提示纵向位置（建议：`beads = innerY + contentH * 0.72`、`name = innerY + contentH * 0.43`、`prompt = innerY + contentH * 0.27`），并将试用余量提示改用既有小字档 `UI_FONT.cell`（22px，宽 `~380px < 456px`）置于 `innerY + 24`（占 `13..35`，与 `prompt` 底缘 `55` 保持 `20px` 清晰净空），色值继续复用 `withAlpha(WOOD_CONTENT_TEXT, 0.85)` 零裸 hex；
    3. 核验 `ui-golden.test.ts` 13/13 保持零漂移（`skin-confirm` 不在金样 11 帧内，⛔ 不得改动金样夹具）。
  - **验证命令**：`pnpm run framework:sync && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/beads-shell.test.ts`

- [ ] `T-Fix-04` [P2] 对齐 `material-trial` 曝光/点击广告位能力守卫并同步全量门禁归绿
  - **目标文件**：`games/beads/src/game/beads-shell.ts`（+ `framework:sync` 镜像）、`games/beads/tests/positive-iaa.test.ts`
  - **具体修改要求**：
    1. 在 `BeadsShell` 抽单一 helper `_materialTrialAdUsable(services)`：同时校验 `services.rewardedAdAvailable ?? true` 与 `!(services.platform.isMiniGame && services.capabilities?.ads && !services.capabilities.ads.isPlacementEnabled(BEADS_AD_PLACEMENTS.materialTrial))`（与 `BeadsGame.clearDoubleAvailable` 同口径），在 `skin-tap` 发 `iaa:offer` 与 `skin-confirm-trial` 点击门两处共用；
    2. 完成 `T-Fix-01..04` 后执行 `pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`，确认全部 26 项 PASS（含 `ctx:check`；若跨日致 `memory/INDEX.md` 过期天数变动，提交前按提示跑 `pnpm run ctx:build` 同步）并回报二轮盲审。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`
