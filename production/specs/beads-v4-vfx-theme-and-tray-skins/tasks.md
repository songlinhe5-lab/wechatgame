# WXG-T-1357 任务拆分清单（Wave 4 · 程序化 `VfxTheme` 与托盘皮肤 + S12 良工 9 折券）

- **Base Commit**：`a25796d87a3e09314a59351dffde8105c2fe27a7`
- **对应规格**：[spec.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-vfx-theme-and-tray-skins/spec.md)
- **验收清单**：[checklist.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/specs/beads-v4-vfx-theme-and-tray-skins/checklist.md)

---

## T1 — `VfxTheme` 注册表、定价与 S12 9 折券常量
- **文件**：
  - 新建 `games/beads/src/config/vfx-themes.ts`
  - 修改 `games/beads/src/config/tuning/menu.ts`
  - 核查/必要时修改 `games/beads/src/config/tuning.ts`（确保 barrel 导出新符号）
- **产出**：
  - `VfxThemeId` / `VfxTheme` / 5 档冻结主题（`classic` + 4 套可购）/ `DEFAULT_VFX_THEME_ID` / `DEFAULT_VFX_THEME` / 3 条门禁常量 + `GOLD_STARDUST_FLASH_MAX_MS = 300` / `registeredVfxThemes` / `registeredVfxThemeIds` / `vfxThemeById` / `vfxThemeLabel` / `isRegisteredVfxThemeId`；
  - `VFX_THEME_PRICES_COINS`（`350 / 500 / 700 / 900`）/ `STAMP_CRAFTSMAN_THRESHOLD = 8` / `STAMP_DISCOUNT_RATE = 0.90` / `STAMP_DISCOUNT_TICKET_MAX = 99` / `discountedCosmeticPrice(price, useTicket)`。
- **避坑**：
  - ⛔ 不要改 `games/beads/src/view/palette.ts`（指纹冻结）。
  - ⛔ 不要改 `games/beads/design/gdd/systems-index.md §3`。
  - 核验 4 套 `trayInnerWell` `S_hsv ≤ 0.12`、`vfxAccent` `S_hsv ≤ 0.60`、`CR(ink, trayInnerWell) ≥ 4.5:1`。

## T2 — 零升版存档、CRDT 与状态/快照闭环
- **文件**：
  - `games/beads/src/game/save-schema.ts`
  - `games/beads/src/game/meta-save-schema.ts`
  - `games/beads/src/game/cloud-sync.ts`
  - `games/beads/src/game/meta-state.ts`
  - `games/beads/src/game/beads-game-types.ts`
  - `games/beads/src/game/beads-game/game-settings.ts`
  - `games/beads/src/game/beads-game.ts`
  - `games/beads/src/game/state.ts`
  - `games/beads/src/game/beads-game/snapshot-projection.ts`
- **产出**：
  - `SAVE_VERSION` 稳居 `7`、`META_SAVE_VERSION` 稳居 `3`；
  - `BeadsSettings.vfxThemeId`（非法单字段回落 `'classic'`，`settingsEqual` 纳入比对）；
  - `BeadsMeta` 可选扁平字段 `ownedVfxThemeIds?`、`stampDiscountTickets?`、`stampCraftsmanTierGranted?` 及清洗逻辑；
  - `cloud-sync.ts` CRDT 合并（并集 / `||` / LWW）+ `normalizeBeadsMeta` 收尾；
  - `MetaState`：`ownsVfxTheme` / `vfxThemePrice` / `buyVfxTheme` / `ensureVfxThemeOwnership` / `stampDiscountTickets` / `ensureCraftsmanDiscountTicket`（并在 `unlockStamps` 成功分支末尾自动调一次）；`buySkin` / `buyBeadStyle` / `buyVfxTheme` 新增默认参数 `useDiscountTicket = false`（原子扣豆扣券入档）；
  - `GameSettings` / `BeadsGame` / `BeadsSnapshot` 贯通 `vfxThemeId` 与 `wearVfxTheme`。
- **避坑**：
  - `buySkin`/`buyBeadStyle` 的 `useDiscountTicket` 必须默认 `false`，否则既有 `meta-state.test.ts` / `skins-dual-tab.test.ts` 会意外改变扣豆数。
  - 确保 `ensureCraftsmanDiscountTicket()` 在不足 8 枚或已发过时**零写盘**（严格幂等）。

## T3 — 装扮馆 3 页签、9 折确认弹窗与壳层接线
- **文件**：
  - `games/beads/src/view/meta-types.ts`
  - `games/beads/src/view/skins-geometry.ts`
  - `games/beads/src/view/wood-controls.ts`
  - `games/beads/src/view/meta-layout.ts`
  - `games/beads/src/view/skins-content.ts`
  - `games/beads/src/game/beads-shell.ts`
- **产出**：
  - `SkinsTabKind` 增 `'vfx-tray'`；`SkinConfirmMode` 增 `'buy-vfx'`；`MetaAction` 增 `'skins-tab-vfx'`；`MetaViewData` 增 `vfxThemeId?`、`stampDiscountTickets?`；
  - `skins3TabBoxes`（3-tuple，保留 `skinsTabBoxes` 2-tuple 一字不动）；`drawWoodTripleTabs`（复用 `drawWoodTabSide`，K-186 `frame*`）；
  - `meta-layout.ts`：`skinsLayout` 切 3 页签、`SKIN_CONFIRM_MODE['buy-vfx']` 为 2 钮、`layoutCacheKey` 扩为 `4×3` 维纯数值无碰撞键；
  - `skins-content.ts`：`setVfxThemeOwnedResolver`、`drawVfxThemeCard`、`drawSkinConfirmPage` 兼容 `'vfx-tray'` / `'buy-vfx'`，并在**全三类装扮**购买态且 `stampDiscountTickets > 0` 时展示原价与 9 折实付价及余券提示（`0` 券完全隐藏）；
  - `beads-shell.ts`：注入拥有态、启动与云同步后补发 9 折券、3 页签事件与 `skin-confirm-ok` 全三类按 `useTicket = m.stampDiscountTickets > 0` 核销并穿戴、每帧投影 `vfxThemeId` 与 `stampDiscountTickets`。
- **避坑**：
  - ⛔ 绝不要改 `skinsTabBoxes` 函数签名或返回长度（签到 / 展厅 / `skins-dual-tab.test.ts` 共用）。
  - 热路径 `drawSkinsContentLeg` / `drawSkinConfirmContentLeg` 零分配（复用模块级槽位，不新建数组/对象）。

## T4 — 对局程序化托盘皮肤与 `VfxTheme` 光效染色（`play-page.ts`）
- **文件**：
  - `games/beads/src/view/play-page.ts`
- **产出**：
  - `theme = vfxThemeById(snap.vfxThemeId) ?? DEFAULT_VFX_THEME`；
  - `theme.isClassic === true` 100% 走现网原分支（零漂移）；
  - 非默认 4 套 `drawTray`：外框出彩 + 顶部高光细条 + 哑光素底内槽 + 解锁行槽位深墨细环（`alpha = 0.28`，随 `rowAlpha` 渐显）；
  - 非默认 4 套 `drawImpactEffects` / `drawGoldStar` / `drawBoardHalo` / `drawComboVfx`：主题色染色，**绝不覆盖 `M2 青瓷 > U1 告急红` 优先级栈**；
  - `gold-stardust` 专属 `≤300ms` 金箔星尘闪耀：仅烫熨拍 4（`270ms`）与单色齐备光带前 `300ms` 触发 6 枚黄金角确定性菱形星芒，`>300ms` 与 `reduceMotion` 均 0 命令。
- **避坑**：
  - ⛔ 禁止在 `play-page.ts` 中写任何裸 hex；全色值来自 `theme` 字段或既有 token。
  - ⛔ 禁止在热路径 `new` / `map` / `filter` 或使用 `Math.random()`。

## T5 — 专项验收单测
- **文件**：
  - 新建 `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
- **产出**：完整覆盖 `spec.md §4` 的 S1–S7 共 7 组核心测试（含饱和度/WCAG 数学断言、经典态命令流相等、4 套程序化托盘皮肤、盘缘优先级与 `gold-stardust` 300ms/reduceMotion 门、3 页签 5 卡 2 页分页、S12 8 章发券与三类装扮 9 折核销/0 券隐藏、存档降级与 CRDT 合并）。

## T6 — 镜像同步与全仓门禁自证
- 运行：
  1. `pnpm run framework:sync`
  2. 定向 Vitest 10 套件（`vfx-theme-and-tray-skins`、`skins-dual-tab`、`table-mats`、`stamps-and-daily-prep`、`meta-state`、`cloud-sync`、`beads-shell`、`play-page`、`ui-golden`、`bead-style-seal`）
  3. `pnpm run framework:sync:check && node tools/scripts/check-frozen-values.mjs --game=beads && node tools/scripts/check-assets.mjs`
  4. `pnpm run verify`（如遇主仓既有陈旧 `build/wechatgame` 导致的 `check:cocos-mask` FAIL，按 K-243 如实披露，禁止伪造全绿）
  5. 回填 `checklist.md` 工具调用报告表与 `[R]` 挂单，精准提交并推送（绝不触碰并发脏件）。

---

## Review Fix Queue

### [x] T-Fix-01（P1）— 修复非默认主题托盘有珠槽深墨细环层序压珠
- **级别**：P1（违背 `spec.md §2.6` 层序约束，会导致槽环压画在珠面与抬起珠下沿之上）
- **目标文件**：
  - `games/beads/src/view/play-page.ts`
  - `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
  - （及 `pnpm run framework:sync` 自动同步的 Cocos 镜像）
- **具体修改要求**：
  1. `play-page.ts:3383-3388` 目前将非默认主题有珠槽的深墨细环画在 `drawLiftShadowOn`（L3293）、`drawFilledBead`（L3324）、`drawStateRing` / `drawIdleHintRing` 及组首微光点（L3352–3381）**之后**；请将 L3383–3388 整段前移至 L3236 `drawEmptySocket(...)` 之后、`drawLiftShadowOn` 与 `drawFilledBead` **之前**（同时保留 `!theme.isClassic && !dashed` 与 `rowAlpha` 渐显门控）。
  2. 在 `tests/vfx-theme-and-tray-skins.test.ts` S3 中新增有珠槽渲染层序断言：构造含非空珠槽的快照，断言同一槽位内 `traySlotRing` 圆环命令下标严格小于对应珠体绘制命令下标（且位于内槽底矩形之后）。
- **验证命令**：
  ```bash
  pnpm run framework:sync
  pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/play-page.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts
  ```

### [x] T-Fix-02（P1）— 修复珠面买断 9 折确认页文字纵向重叠
- **级别**：P1（UI 文本叠字缺陷：`UI_FONT.cell` 9 折券副行与试用余量行纵向重叠 `2.5px`，含阴影 `4.5px`，且距提示行仅 `0.6px`）
- **目标文件**：
  - `games/beads/src/view/skins-content.ts`
  - `games/beads/tests/vfx-theme-and-tray-skins.test.ts`
  - （及 `pnpm run framework:sync` 自动同步的 Cocos 镜像）
- **具体修改要求**：
  1. `skins-content.ts:747-845`：`drawSkinConfirmContentLeg` 在珠面买断且 `discountEligible === true`（`!isMat && !isVfx`）时，仅在该分支调整五件纵坐标锚位（⛔ **绝不动 `discountEligible === false` 的任何坐标**，保证 0 券态逐字节零漂移）：
     - `beadsY = content.y + h * 0.77`
     - `nameY = content.y + h * 0.51`
     - `promptY = content.y + h * 0.35`
     - 9 折券副行：`content.y + h * 0.21`
     - 试用余量行：保持 `content.y + h * CONFIRM_TRIAL_HINT_FRAC`
     （相邻净空均 `≥ 7.8px`，顶部余量 `≥ 30px`）。
  2. 在 `tests/vfx-theme-and-tray-skins.test.ts` S6 珠面 9 折确认页用例补齐纵坐标非重叠几何断言：`promptY - discountY >= 28` 且 `discountY - trialY >= 24`（同时核验 0 券态无 9 折文案且原锚位不变）。
- **验证命令**：
  ```bash
  pnpm run framework:sync
  pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/skins-dual-tab.test.ts tests/beads-shell.test.ts
  ```

### [x] T-Fix-03（P2 · 顺收）— 统一 `setVfxThemeOwnedResolver` 缺失 `meta` 回落口径
- **级别**：P2（口径不一致：`beads-shell.ts:792` 回落 `?? false`，与同段 `ownsVfxTheme` L789 `?? true`、`setSkinOwnedResolver(ownsBeadStyle)`、`setTableMatOwnedResolver(ownsSkin)` 及 `skin-tap` L2571 `!m || m.ownsVfxTheme(theme.id)` 分叉）
- **目标文件**：
  - `games/beads/src/game/beads-shell.ts`
  - （及 `pnpm run framework:sync` 自动同步的 Cocos 镜像）
- **具体修改要求**：将 `beads-shell.ts:792` 改为 `setVfxThemeOwnedResolver(ownsVfxTheme);`，保持「卡面文案与点击门同一条腿」零分叉。
- **验证命令**：
  ```bash
  pnpm run framework:sync && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/vfx-theme-and-tray-skins.test.ts tests/beads-shell.test.ts
  ```
