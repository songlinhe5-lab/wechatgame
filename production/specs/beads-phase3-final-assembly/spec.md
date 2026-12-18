# Beads Phase 3 Craft Bead Styles & Full Shell Assembly Spec (`P3-C4`)

- **Feature**: `beads-phase3-final-assembly`
- **Task ID**: `WXG-T-1335`（收编 `WXG-T-1235` 工程段 + 阶段 3 全系统总装；终装收口包 `P3-C4`）
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（阶段 3 第 9/9 包 · 终装总收口）
- **Base Commit**: `6a0552b84b446fdf8a83e12ab3e8a492c8493f3a`
- **Authoritative Sources**:
  - `production/plans/2026-12-18-beads-phase3-three-track-plan.md`（阶段 3 三轨总控，Q1–Q4=甲）
  - 用户 2026-12-18 `P3-C4` 前置拍板：**Q1=甲**（纪念卡保留 4 枚胶囊，装扮馆选好 8 款任意珠面即自动带入）、**Q2=甲**（设置页索引 11 新增 `'cycle-cat-style'` 循环行切换暖绒/绘本咪豆）、**Q3=甲**（先登 `§12` 再经 `ui-golden-capture.ts` 官采更新 `signin` 金样本并随迁既有测试全绿收口）
  - `games/beads/design/proposals/star-economy-and-retention.md §17.2`（D-7 器物匠艺 4 款珠面价目 `600/800/1000/1200`）
  - `production/specs/beads-phase3-{contracts-and-table-mats,skins-dual-tab-ui,shop-cat-core,stamps-and-daily-prep,cat-stamps-prep-ui}/spec.md`
  - `docs/architecture/ui-architecture-beads.md §12`、`docs/architecture/control-manifest.md`
  - `knowledge/lessons/` 命中条目：`K-045`、`K-051`、`K-053`、`K-186`、`K-246`、`K-253`

## 1. Why

阶段 3 前 8 包（`P3-A1..A3`、`P3-C1..C3`、`P3-B1..B2`）已全部交付并盲审闭环，仅余：
1. 4 款器物匠艺珠面尚未进入注册池、音振表与 tint mask 宿主映射（`check:assets` 仍余 8 项 `P3-A3` 孤儿）；
2. 咪豆逻辑 FSM / 摸猫、16 枚手艺印章册、每日备料单与周宝箱尚未总装接进 `BeadsShell`（主菜单 `'cat-pet'` 热区与设置页双套切换亦未接通）；
3. `signin` / `gallery` 弹窗切入双页签实链后须先登 `§12` 并官采 `wxg-t-298-ui-golden.json`（仅 `signin` 1 态更新）。

## 2. What Changes

- `games/beads/src/config/{tuning/bead-style,bead-styles/registry,bead-material-feedback}.ts` & `view/bead-styles/registry.ts`：注册 4 款器物匠艺珠面（600–1200 豆）及对应音振/物理弹性档。
- `games/beads/src/view/bead-tint-mask.ts`、`beads-blit-carrier.ts`、`serve-harness.mjs`、`dev/harness/main.ts`：接入 8 张匠艺 mask，`check:assets` 孤儿 8→0 清零。
- `games/beads/src/game/{beads-game-types,beads-game,meta-state}.ts`：补 `onZenClear?` 轻量回调与 `ShopCatController.project(styleSet?)`。
- `games/beads/src/view/{meta-types,settings-content,meta-widgets,meta-layout}.ts`：新增 `'cycle-cat-style'` 设置行与主菜单 `'cat-pet'` 热区（12→13）。
- `games/beads/src/game/beads-shell.ts`：完成咪豆 FSM/摸猫/双套/海报出镜、签到与备料单双页签（含激励广告换任务）、展厅与 16 印章双页签（含自动评估解锁与未读红点清除）及 `_hitMetaGated` 全参透传总装。
- `docs/architecture/ui-architecture-beads.md §12`、`wxg-t-298-ui-golden.json`、随迁既有测试与新增 `games/beads/tests/phase3-final-assembly.test.ts`：登记视觉变更、官采金样本并全绿验收。

## 3. 接口、数据与数值契约

### 3.1 4 款器物匠艺珠面注册与价格表（非冻结调参位）
- `games/beads/src/config/tuning/bead-style.ts` 新增导出与表项（顺序与 `star-economy-and-retention.md §17.2` 一致）：
  - `WOOD_LACQUER_STYLE_ID = 'wood-lacquer'` → `BEAD_STYLE_LABELS`: `'原木漆豆'`，`BEAD_STYLE_PRICES_COINS`: `600`
  - `CERAMIC_GLAZE_STYLE_ID = 'ceramic-glaze'` → `BEAD_STYLE_LABELS`: `'素陶粗釉'`，`BEAD_STYLE_PRICES_COINS`: `800`
  - `CELADON_CRACKLE_STYLE_ID = 'celadon-crackle'` → `BEAD_STYLE_LABELS`: `'冰裂青瓷'`，`BEAD_STYLE_PRICES_COINS`: `1000`
  - `AMBER_BEESWAX_STYLE_ID = 'amber-beeswax'` → `BEAD_STYLE_LABELS`: `'蜜蜡琥珀'`，`BEAD_STYLE_PRICES_COINS`: `1200`
- `games/beads/src/config/bead-styles/registry.ts`：`STYLE_IDS` 与 `SKIN_HALL_STYLE_IDS` 在既有 4 款后按上序追加此 4 款（共 8 款；装扮馆「珠面」自然成 2 页 × 2×2）。
- `games/beads/src/view/bead-styles/registry.ts`：追加 4 个 `{ ...FACET4, id: *_STYLE_ID }` 矢量回退项至 `STYLE_BY_ID`。

### 3.2 4 款新珠面音振与物理弹性表（`config/bead-material-feedback.ts`）
在 `BEAD_MATERIAL_FEEDBACK_TABLE` 新增 4 条深冻结 `BeadMaterialFeedbackProfile`（触觉仅用 `'light' | 'medium'`，倍频 `<= MATERIAL_PLACE_RATE_MAX(1.85)`，音量 `<= 1.0`）：
- `'wood-lacquer'`：`place: { rateMul: 0.92, volumeMul: 0.94 }`, `select: { rateMul: 0.93, volumeMul: 0.94 }`, `placeHaptic: 'light'`, `lastBeatHaptic: 'light'`, `hapticBeatStride: 2`, `impact: { squashX: 1.10, squashY: 0.90, reboundX: 0.97, reboundY: 1.03, flashMul: 0.85, ringGoldTint: false }`
- `'ceramic-glaze'`：`place: { rateMul: 0.97, volumeMul: 0.95 }`, `select: { rateMul: 0.98, volumeMul: 0.95 }`, `placeHaptic: 'light'`, `lastBeatHaptic: 'light'`, `hapticBeatStride: 2`, `impact: { squashX: 1.11, squashY: 0.89, reboundX: 0.97, reboundY: 1.03, flashMul: 0.82, ringGoldTint: false }`
- `'celadon-crackle'`：`place: { rateMul: 1.04, volumeMul: 0.97 }`, `select: { rateMul: 1.05, volumeMul: 0.97 }`, `placeHaptic: 'light'`, `lastBeatHaptic: 'medium'`, `hapticBeatStride: 2`, `impact: { squashX: 1.15, squashY: 0.85, reboundX: 0.95, reboundY: 1.05, flashMul: 1.02, ringGoldTint: false }`
- `'amber-beeswax'`：`place: { rateMul: 1.01, volumeMul: 0.98 }`, `select: { rateMul: 1.02, volumeMul: 0.98 }`, `placeHaptic: 'light'`, `lastBeatHaptic: 'medium'`, `hapticBeatStride: 2`, `impact: { squashX: 1.13, squashY: 0.87, reboundX: 0.96, reboundY: 1.04, flashMul: 1.05, ringGoldTint: true }`

### 3.3 8 张匠艺 Tint Mask 白名单与宿主注册
- `games/beads/src/view/bead-tint-mask.ts`：`EXTRA_TINT_STYLE_IDS`、`MASK_ID_TABLE`、`MASK_TILE_ID_TABLE` 追加 4 款新 id（`whitelistedTintStyles()` 扩为 8 款）。
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`：
  - 将 `MASK_ASSETS` 值类型改 `{ uuid?: string; path: string }`，`loadImageAsset` 在回落 uuid 腿前加 `if (!entry.uuid) return undefined;`；
  - 追加 8 条 `'mask__bead__{wood-lacquer,ceramic-glaze,celadon-crackle,amber-beeswax}__{holed,holeless}': { path: 'bead-<id>-{hole,holeless}-tint-128-mask' }`（⛔ 不填伪造 `uuid`，`check:assets` 孤儿 8→0 全绿，且不破 `check:cocos-mask`）。
- `tools/scripts/serve-harness.mjs`：`/mask-assets/` 映射增加 `fallbacks: [join(ROOT, 'games', 'beads', 'cocos', 'assets', 'mainres')]`（零复制 PNG）。
- `dev/harness/main.ts`：`MASK_FILE` 追加 8 条对应映射。

### 3.4 禅意通关轻量回调与咪豆双套投影
- `games/beads/src/game/beads-game-types.ts`：`BeadsGameOptions` 追加 `readonly onZenClear?: () => void;`。
- `games/beads/src/game/beads-game.ts`：保存 `private readonly _onZenClear?: () => void;` 并在 `mode === 'zen'` 通关分支（`!game._replaySandbox`）调用 `game._onZenClear?.()`；严守 zen 零 `level:cleared` / 零写档。
- `games/beads/src/game/meta-state.ts`：`ShopCatController.project(meta)` 入参追加 `readonly styleSet?: ShopCatStyleSet;` 并就地写入 `_view.styleSet`（零分配）。

### 3.5 设置页咪豆双套切换行 & 主菜单 `'cat-pet'` 热区（Q2=甲）
- `games/beads/src/view/meta-types.ts`：`MetaViewData` 追加 `readonly catStyleSet?: ShopCatStyleSet;`；`MetaAction` 追加 `'cycle-cat-style'`。
- `games/beads/src/view/settings-content.ts`：`SettingsAction` 追加 `'cycle-cat-style'`，`SettingsContentData` 追加 `readonly catStyleSet?: ShopCatStyleSet;`；`MENU_ORDER` 在 `'edit-nickname'` 后（索引 11）插入 `'cycle-cat-style'`（共 14 行、高度 `2088`、`settingsScrollMax = 1346`，`scroll = 0` 时落在视窗外）；文案 `{ name: '镇店咪豆', hint: data.catStyleSet === 'style5' ? '当前：绘本萌猫' : '当前：暖绒三花', toggle: null, icon: null }`（`settingsContentLabel` 同源）。
- `games/beads/src/view/meta-widgets.ts`：`label()` 新增 `case 'cycle-cat-style'` 转发 `settingsContentLabel`。
- `games/beads/src/view/meta-layout.ts`：`menuLayoutAnchored(a)` 在既有 12 钮后追加 `{ id: 'cat-pet', box: g.catBox }`（与 12 钮零重叠）。

### 3.6 `BeadsShell` 阶段 3 全量总装接线（`games/beads/src/game/beads-shell.ts`）
- **咪豆接入**：
  - `init()` 使用 `services.rng` 构造 `ShopCatController`（冷启 `offlineHours` 按上次活跃/本地钟推导，无 `Math.random`）；切屏/暂停调 `setScenePhase('menu' | 'play' | 'pause')`；
  - `update(dt)` 仅菜单相位推进 `catCtrl.tick(dt)` 与 `_catTimeSec += dt`；每帧就地投影 `_viewData.shopCat = catCtrl.project({ canPetRewardToday, accessoryId, styleSet })`、`_viewData.shopCatTimeSec`、`_viewData.catStyleSet`；
  - `_posterModel(...)` 附加静态 `shopCat`（`visible: true, pose: 'celebrate', frameIndex: 0, accessoryId, bubbleText: null, canPetRewardToday: false, styleSet`）；
  - `case 'cat-pet'`：调 `rewarded = meta.claimCatPetReward()` → `catCtrl.onPet(rewarded)` → `meta.recordDailyPrepEvent('pet_cat', 1)` → 刷新备料与印章 → `rewarded > 0` 时轻提示 `摸了摸咪豆，获得 +${rewarded} 豆`；
  - `case 'cycle-cat-style'`：在 `'style2'`/`'style5'` 间切换并调 `meta.setCatStyleSet(next)`。
- **签到 / 每日备料单双页签**：
  - 壳层持 UI 瞬态 `_signinTab: SigninModalTab = 'calendar'` 与缓存 `_dailyPrepCache`；`open-signin` 复位 `_signinTab = 'calendar'` 并刷新备料投影；
  - `signin-tab-calendar` / `signin-tab-prep` 切页签；`claim` 后触发 `_evaluateAndUnlockStamps()`；
  - `daily-prep-claim` / `daily-prep-chest` 分别调 `meta.claimDailyPrepTask(slot)` / `meta.claimDailyPrepWeeklyChest()` 并刷新备料与印章；
  - `daily-prep-swap`：前置守卫 `isPlacementAdUsable(services, BEADS_AD_PLACEMENTS.dailyPrepSwap)`、`prep.canSwapTaskAd` 与目标槽 `!task.completed && !task.claimed`（`P3-B2` P2 记注硬收口）→ 单飞激励视频流程（`_prepSwapPendingSlot` + `emitIaaFunnel` + 复用 `ad.onRewarded/onClose/onError` 与 `showRewardedAd`），发奖调 `meta.swapDailyPrepTask(slot)` + `_pacer.recordRewardedAd()` + 刷新备料；失败弹 `AD_UNAVAILABLE_HINT`。
- **展厅 / 16 枚手艺印章册双页签（Q1=甲）**：
  - 壳层持 UI 瞬态 `_galleryTab: GalleryModalTab = 'wall'`、`_stampsPage = 0` 与缓存 `_stampsCache`；`open-gallery` 复位至 `'wall'` 第 0 页并刷新印章投影；
  - `gallery-tab-wall` 切 `'wall'`；`gallery-tab-stamps` 切 `'stamps'`、页码归 0，先保留本轮 `isNew` 投影再调 `meta.markStampsRead()` 清除持久未读态；`stamps-page-prev` / `stamps-page-next` 钳位 `[0, stampsTotalPages - 1]`；
  - 纪念卡保留 4 枚预览胶囊零改几何，`_openGalleryCard` 置 `galleryPreviewStyle = play.beadStyle` 使 8 款任意已穿戴珠面所见即所得。
- **`_hitMetaGated` 全参透传**：按 `meta-view.ts` 同公式计算 `prepCanSwap` 与 `prepSwapMask`（仅未领且未完成槽置位），全参传入 `hitTestMeta`。
- **8 类备料单事件 + 16 枚印章自动评估闭环**：
  - `bead:placed`（非回放沙箱）→ `recordDailyPrepEvent('place_beads', 1)`；
  - `level:cleared`（普通关）→ `recordDailyPrepEvent('clear_level', 1)` + 达标时写 `'clear_3star'` / `'combo_lv2'` / `'artisan_order'` + 更新 `_maxComboTierReached` + `catCtrl.notifyEvent('celebrate')` + `_evaluateAndUnlockStamps()`；
  - `onDailyClear` → `recordDailyPrepEvent('daily_clear', 1)` + `catCtrl.notifyEvent('new-work')` + `_evaluateAndUnlockStamps()`；
  - `onZenClear` → `recordDailyPrepEvent('zen_clear', 1)` + `_evaluateAndUnlockStamps()`；
  - 装扮馆购买确认成功后 + `signin` 领取后 + `daily-prep` 领奖/周宝箱后 → `_evaluateAndUnlockStamps()`，聚合 `StampEvalFacts` 调 `evaluateStampUnlockIds` 与 `meta.unlockStamps(ids)`。

### 3.7 金样本 §12 登记与官采重抓（Q3=甲）
先于 `docs/architecture/ui-architecture-beads.md §12` 登记 `WXG-T-1335` 视觉变更，再经 `tests/ui-golden-capture.ts` 重抓 `wxg-t-298-ui-golden.json`（仅 `signin` 1 态更新，其余 10 态 sha 零漂移）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/phase3-final-assembly.test.ts`

### 允许修改
- `games/beads/src/config/tuning/bead-style.ts`
- `games/beads/src/config/bead-styles/registry.ts`
- `games/beads/src/config/bead-material-feedback.ts`
- `games/beads/src/view/bead-styles/registry.ts`
- `games/beads/src/view/bead-tint-mask.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/settings-content.ts`
- `games/beads/src/view/meta-widgets.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/game/beads-game-types.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
- `tools/scripts/serve-harness.mjs`
- `dev/harness/main.ts`
- `docs/architecture/ui-architecture-beads.md`
- `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`
- 随迁测试（仅限因 8 珠面 / 13 菜单钮 / 14 设置行 / `signin`·`gallery` 双页签引起断言随迁）：
  - `games/beads/tests/{beads-shell,meta-menu-wall,daily-challenge,cat-stamps-prep-ui,gallery,poster-share,zen-mode,dialog-content-menu,dialog-template-menu,phase2-transition-polish-and-perf,bead-tint-arm,bead-material-feedback,skins-dual-tab,settings-content}.test.ts`
- `production/specs/beads-phase3-final-assembly/{tasks,checklist}.md`
- 机械派生同步件（`pnpm run framework:sync` 生成的 Cocos 镜像 `.ts` 与 `ctx/index.json`，无 `.meta` 变动）

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1），且禁止在 `games/beads/src/` 下新建 `.ts` 文件
- ⛔ `packages/framework/src/**` 与 `games/beads/design/gdd/systems-index.md §3`
- ⛔ 禁止手改金样本 sha 或在无正当契约依据下削弱既有断言

## 5. Out of Scope（明确不做）

- ❌ 纪念卡扩为 8 枚双行胶囊（Q1=甲保持 4 枚预览胶囊）
- ❌ 咪豆配饰商店（`WXG-T-1240`）与 4 套橱窗画框（`WXG-T-1238`）
- ❌ Cocos Creator 编辑器导入生成 8 张新 mask `.meta` 与物理真机打包验机（留待统一 `[R]` 收口）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（8 款珠面 + 全阶段 3 壳层闭环）
- **WHEN** 装扮馆切珠面第 2 页购买 `amber-beeswax`（1200 豆）并穿戴开局/进纪念卡；主菜单点 `'cat-pet'` 摸猫、设置页点 `'cycle-cat-style'`；打开签到切换 `'daily-prep'` 推进 8 类备料单事件、领奖/看广告换任务/领周宝箱；通关触发 16 枚印章评估并打开展厅切换 `'stamps'` 翻页与消红点
- **THEN** 装扮馆正确分页 `1/2` & `2/2`、精确扣 1200 豆并切至新珠面（`BEAD_MATERIAL_FEEDBACK_TABLE` 8 款齐全且 mask 命中 8/8）；`check:assets` **92/92 0 孤儿 0 断链 0 死登记**；首摸咪豆得 5 豆并推进 `pet_cat`；切换双套落档 `style5`；16 枚印章按条件解锁发豆并在进入印章页后清除持久未读态

### Scenario: 边界 / 空状态 / 越界输入
- **WHEN** 切入对局或暂停态、同日二次摸猫、`dailyPrepSwap` 广告位未配置或对应任务槽已 `completed/claimed`、无 `meta` 宿主初始化 `BeadsShell`
- **THEN** 对局/暂停态 `shopCat.visible === false` 且 0 绘制节点；同日二摸 0 豆 0 写档；不可换槽点 `daily-prep-swap` 零命中零拉起广告；无 `meta` 宿主正常降级零抛错

### Scenario: 异常 / 回归与全量门禁
- **WHEN** 按 `§3.7` 先登 `§12` 并官采 `wxg-t-298-ui-golden.json`，运行定向单测与全仓 `pnpm run test` / `pnpm run verify`
- **THEN** `ui-golden` 仅 `signin` 1 态更新、其余 10 态逐字节零漂移（13/13 绿），`check:assets` 0 孤儿，全仓单测与 `verify` 全绿（若 `check:cocos-mask` 等真机打包门因本机无 build 产物报 `SKIP` 须按 K-036 如实写明）
