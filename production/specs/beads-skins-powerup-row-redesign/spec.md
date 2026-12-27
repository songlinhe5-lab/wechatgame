# Beads 装扮馆道具页横向工坊卡重设计、双独立按钮与极简升阶弹窗 Spec

- **Feature**: `beads-skins-powerup-row-redesign`
- **Task ID**: `WXG-T-1451`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域`（装扮馆「道具」页签布局/排版/图标画框/双钮交互与极简确认窗重构；方案 `A + 1 + 甲`）
- **Base Commit**: `e8b6aa93c8c4751f90fe0f30960227b17ee466eb`
- **Authoritative Sources**:
  - 用户 2026-12-27 拍板：`A + 1 + 甲`（单列 4 行横向工坊卡 + 囤货卡片直购免弹窗 / 升阶极简 2 钮确认窗 + 复用局内 `ui_powerup_card_9s` 暖木铆钉画框 0 新 PNG）
  - `production/specs/beads-powerup-rebalance-core/spec.md`（v2.38 效果短句与按型升阶价）
  - `production/specs/beads-powerup-inventory-loop/spec.md`（`buyPowerupToInventory` 原子囤货契约）
  - `docs/architecture/control-manifest.md`、`tools/scripts/arch-baseline.json`（`skins-content.ts` 棘轮 `≤ 289L / ≤ 2979 tok`、`secondary-overlays.ts` / `powerup-cards.ts` / `confirm-page.ts` `≤ 500L`、L5 只读、零分配、零裸 hex）
  - `knowledge/lessons/criteria-render.md`（`K-186` 整体缩放换算器）、`knowledge/lessons/cross-ide.md`（`K-045` 并发脏件隔离）
- **上下文读取预算声明**：`view/skins-content/powerup-cards.ts`（199L，≈2.5k tok）+ `view/skins-content/confirm-page.ts`（419L，≈5.2k tok）+ `view/skins-content.ts`（L110–195，≈1.2k tok）+ `view/meta-layout/secondary-overlays.ts`（L65–95 & L435–482，≈1.5k tok）+ `view/meta-types.ts`（L605–630，≈0.5k tok）+ `game/beads-shell/meta-action-coordinator.ts`（L310–425，≈1.8k tok）+ `view/ui-theme.ts`（L50–150，≈1.5k tok）≈ **总 14.2k tok**（远低于 60k 阈值）。

## 1. Why

Wave 3（`WXG-T-1450`）合入后，道具页沿用 2×2 窄卡（`244×276px`）导致三大体验短板：① 卡宽过窄、`LvX` 与 `库 N/3` 使用 14px `badge` 字体偏小、底钮把“买/升”挤在一句文案里；② 图标裸贴暗木底板（64px 无暖木画框），相比局内道具栏显得简陋；③ 3 钮双通道弹窗塞入 5 行文字信息过载。本单按 `A + 1 + 甲` 一次性重设计：改为**单列 4 行横向工坊卡**铺满 `509×714px` 净空、统一套用局内 `ui_powerup_card_9s` 铆钉木框大图、右侧拆分**「买1件」直购钮与「升LvY」升阶钮**、并将升阶弹窗精简为 **2 钮 3 重点**。

## 2. What Changes

- `games/beads/src/view/meta-types.ts`: `MetaAction` 新增 `'skin-powerup-buy'` 与 `'skin-powerup-upgrade'`。
- `games/beads/src/view/meta-layout/secondary-overlays.ts`: `SKIN_CONFIRM_MODE['upgrade-powerup']` 回归 2 钮 `['skin-confirm-cancel', 'skin-confirm-ok']`；`skinsLayout` 在 `effectiveTab === 'powerup-upgrade'` 时按单列 4 行横向卡（`509×166px`，行距 `14px`）生成每行右侧上下两颗独立按钮热区（`skin-powerup-buy` / `skin-powerup-upgrade`，`158×58px`）。
- `games/beads/src/view/skins-content/powerup-cards.ts` + `games/beads/src/view/skins-content.ts`: `drawPowerupIcon` 统一套用 `MENU_TEXTURES.powerupCard9s` 暖木铆钉画框（缺图暖木+亚麻矢量兜底）；新增零分配 `drawPowerupRowCards` 绘制 4 行横向工坊卡（左 `116×116` 铆钉框大图、中 3 行大字重点信息、右双独立按钮）；`skins-content.ts` 接入该调用且严守 `≤ 289L / ≤ 2979 tok`。
- `games/beads/src/view/skins-content/confirm-page.ts`: `upgrade-powerup` 弹窗回归 2 钮（`取消 / 确认升级`，`UI_FONT.label`），内容区精简为 3 个重点（`96×96` 铆钉框大图 + 名称升阶 + 单行效果变化 + 单行消耗/差额）。
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`: 新增 `'skin-powerup-buy'`（卡片直购原子入库免弹窗 + 音效 + Toast）与 `'skin-powerup-upgrade'`（满阶轻提示不弹窗 / 未满阶弹极简 2 钮升阶窗）。
- `games/beads/tests/skins-powerup-dual-shop.test.ts` + `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`: 随迁断言覆盖新横向双钮、直购免弹窗、极简 2 钮窗与大字号契约，同步 Cocos 镜像。

## 3. 接口、数据与数值契约

### 3.1 动作与布局热区契约（§20-4 绘制命中 100% 同源，不触碰并发脏件 `skins-geometry.ts`）

- `games/beads/src/view/meta-types.ts`: `MetaAction` 新增 `| 'skin-powerup-buy' | 'skin-powerup-upgrade'`（保留 `'skin-confirm-buy-powerup'` 类型兼容不删，防止外部引用报错）。
- `games/beads/src/view/meta-layout/secondary-overlays.ts`（守 **≤ 500L**）：
  - `SKIN_CONFIRM_MODE['upgrade-powerup'] = { count: 2, ids: ['skin-confirm-cancel', 'skin-confirm-ok'] }`；
  - `skinsLayout` 当 `effectiveTab === 'powerup-upgrade'`（即门开且选中道具页签）时，**不输出 `skin-tap`**，按以下精确几何为 `i = 0..ALL_POWERUP_TYPES.length - 1` 输出双独立按钮：
    - 顶距 `TOP_INSET = 80`（4 页签 `8 + 56 + 16`）、行高 `ROW_H = 166`、行距 `ROW_GAP = 14`（4 行总高 `4×166 + 3×14 = 706 ≤ 714`）；
    - 右侧双钮宽 `BTN_W = 158`、高 `BTN_H = 58`、右距 `PAD = 14`、上下距 `Y_PAD = 19`、钮间 `BTN_GAP = 12`（`19 + 58 + 12 + 58 + 19 = 166`）：
      - `rowY = content.y + content.h - 80 - 166 - i * 180`
      - `btnX = content.x + content.w - 14 - 158`
      - 上钮：`{ id: 'skin-powerup-buy', slot: i, box: { x: btnX, y: rowY + 89, w: 158, h: 58 } }`
      - 下钮：`{ id: 'skin-powerup-upgrade', slot: i, box: { x: btnX, y: rowY + 19, w: 158, h: 58 } }`
  - 门关（`powerupUpgradeEnabled === false`）回落 `bead-style`（2×2 `skin-tap`）逐字节不动。

### 3.2 铆钉画框图标与横向工坊卡视觉契约（`powerup-cards.ts` + `skins-content.ts`）

- **`drawPowerupIcon(builder, type, cx, cy, size, geo)`（方案 甲 · 0 新 PNG）**：
  - 底托：优先 `menuBitmapReady(MENU_TEXTURES.powerupCard9s)` 走 `builder.blit(MENU_TEXTURES.powerupCard9s, cx - size / 2, cy - size / 2, size, size, { fx: POWERUP_CARD_SLICE })`（`POWERUP_CARD_SLICE = nineSliceFx(56, 56)`，与局内 `draw-powerup-band.ts` 100% 同源）；缺图回退暖木外框 + 暖亚麻内衬（`WOOD_CONTROL_INK.linenBg` / `WOOD_CONTROL_INK.linenBorder` / `WOOD_CONTROL_INK.contentBorder`，零裸 hex）。
  - 道具图：`inner = size * 0.70` 居中绘制于画框内（`ALL_POWERUP_TILE_TEXTURES[type]` 就绪走 `builder.blit`，缺图居中绘单字 `WALNUT_INSET`、`UI_FONT.body`）。
  - ⛔ 画框与道具图标均走 `BlitLayerUI` 顺序 blit，严禁在位图区内叠绘 `Graphics` 徽章（防 `BlitLayerUI > Graphics` 吞底）。
- **`drawPowerupRowCards(builder, layout, data, geo, rowX, rowW)`（导出自 `powerup-cards.ts`，模块级预分配长度为 4 的 `_buyBtns` / `_upBtns` scratch 槽，热路径零分配）**：
  - 按 `slot = 0..3` 从 `layout.buttons` 匹配 `buyBtn`（`skin-powerup-buy`）与 `upBtn`（`skin-powerup-upgrade`）；
  - 行卡框：`rowY = upBtn.box.y - 19`，`rowH = (buyBtn.box.y + buyBtn.box.h + 19) - rowY`（= `166`），调用 `drawSkinContentFrame(..., full)`；
  - **左区（图标展台）**：`116 × 116` 铆钉画框（内嵌约 `81×81` 道具大图），`iconCx = frameX(geo, rowX + 16 + 58)`，`iconCy = frameY(geo, rowY + rowH / 2)`；
  - **中区（3 行大字重点信息，`infoX = rowX + 146`，彻底告别 14px 小字）**：
    1. 顶行（`rowY + rowH - 36`）：道具名 `ALL_POWERUP_LABELS[type]` 左对齐（`UI_FONT.labelBold` **`bold 28px`**，`WOOD_CONTENT_TEXT`）+ 右侧暖金等级胶囊（`x = infoX + 122`, `w = 54`, `h = 28`, `fill = GOLD_ACCENT`, `radius = 14`），内字 `Lv${level}` 用 `UI_FONT.finishRing` **`bold 20px`**（`WALNUT_INSET`）；
    2. 中行（`rowY + rowH / 2 - 2`）：库存左对齐 `库存 ${stock}/${POWERUP_INV_CAP_PER_TYPE}`（`UI_FONT.plateSub` **`bold 22px`**；满仓 `>=3` 用 `GOLD_ACCENT`，有库存 `>0` 用 `WOOD_CONTENT_TEXT`，`0` 库存用 `WARM_CREAM_SUB`）；
    3. 底行（`rowY + 34`）：功效短句左对齐 `powerupEffectShort(type, level)`（`UI_FONT.cell` **`22px`**，`WARM_CREAM_SUB`）；
  - **右区（两颗独立操作按钮，直接使用 `buyBtn.box` / `upBtn.box` 同源坐标，独立按压反馈 `data.pressed === buyBtn` / `upBtn`）**：
    - 上钮（囤货购买）：`bagFull = stock >= POWERUP_INV_CAP_PER_TYPE || total >= POWERUP_INV_CAP_TOTAL`；文案 `bagFull ? '已满仓' : \`买1件 ${buyPrice}豆\``；字体 `UI_FONT.plateSub`（**`bold 22px`**）；`disabled = bagFull`；
    - 下钮（永久升阶）：文案 `full ? '已满阶' : \`升Lv${level + 1} ${cost ?? 0}豆\``；字体 `UI_FONT.plateSub`（**`bold 22px`**）；`disabled = full`。
- **`skins-content.ts` 棘轮硬守卫**：调用 `drawPowerupRowCards(...)` 替代原 `tab === 'powerup-upgrade'` 卡片分支，文件必须保持 **≤ 289 行且 ≤ 2979 tok**（0 新增棘轮违例）。

### 3.3 极简 2 钮升阶确认弹窗（`confirm-page.ts`）

- `drawSkinConfirmPage`（`mode === 'upgrade-powerup'`）：
  - `buttonCount = 2`（与 `SKIN_CONFIRM_MODE['upgrade-powerup']` 同源），标题 `title = '道具升级'`（`titleKey = deps.titleKeys.buy`）；
  - 槽 0 `取消`（`cancel`，`UI_FONT.label`），槽 1 `确认升级`（`confirm`，`UI_FONT.label`，`disabled = full`）；写钮前复位 `_confirmBtns[1..2]` 字体为 `UI_FONT.label` 且清 `leadingIcon`。
- `drawPowerupConfirmBody`（大瘦身：只留 **3 个重点**，全走 `geo` 换算 K-186，零库存行/零满阶提示行/零冗余余额行）：
  1. 带铆钉木框大图（`0.78`）：`iconSize = frameLen(geo, 96)`；
  2. 名称与等级（`0.50`）：`${ALL_POWERUP_LABELS[type]} Lv${level} → Lv${nextLevel}`（`UI_FONT.labelBold` **`bold 28px`**，`WOOD_CONTENT_TEXT`）；
  3. 核心增益单行（`0.32`）：`${deps.effectShort(type, level)} → ${deps.effectShort(type, nextLevel)}`（`UI_FONT.plateSub` **`bold 22px`**，`GOLD_ACCENT`）；
  4. 升级花费单行（`0.15`）：`bal >= upCost` 时显示 `消耗 ${upCost} 豆`（`UI_FONT.label` **`28px`**，`WOOD_CONTENT_TEXT`）；余额不足标红显示 `消耗 ${upCost} 豆（还差 ${upCost - bal} 豆）`（`UI_FONT.plateSub` **`bold 22px`**，`DANGER_TEXT`）。

### 3.4 壳层动作闭环（`meta-action-coordinator.ts`）

- `case 'skin-powerup-buy':`：校验 `powerupUpgradeEnabled && m && type`，直调 `m.buyPowerupToInventory(type)`（**不弹确认窗**）：
  - 失败 ⇒ `AUDIO_CLIP_DENIED` + 警告 Toast（`type_cap` `'该道具库存已满（3/3）'` / `total_cap` `'背包总库存已满（8/8）'` / `insufficient_coins` `` `豆子不足，还差 ${res.price - res.coins} 豆` ``）返 `false`；
  - 成功 ⇒ `AUDIO_CLIP_REWARD_CLAIM` + 成功 Toast（`` `已购入「${ALL_POWERUP_LABELS[type]}」×1（库存 ${res.inventory[type]}/3）` ``）返 `true`。
- `case 'skin-powerup-upgrade':`：校验 `powerupUpgradeEnabled && m && type`：
  - 若 `m.powerupLevel(type) >= POWERUP_MAX_LEVEL` ⇒ `AUDIO_CLIP_DENIED` + info Toast `'已升至满阶'`（不弹窗）返 `true`；
  - 否则置 `skinConfirmIndex = slot`、`powerupConfirmType = type`、`skinConfirmMode = 'upgrade-powerup'` 并打开 `skin-confirm` 弹窗返 `true`。
- `case 'skin-confirm-ok':`（`powerup-upgrade`）：保持既有升阶扣豆 + 奖励/拒绝音效 + 差额 Toast + `play.setPowerupLevels` + 关窗。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无（0 新增源码文件、0 新增 PNG、0 新增 `.meta`）

### 允许修改
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-layout/secondary-overlays.ts`
- `games/beads/src/view/skins-content/powerup-cards.ts`
- `games/beads/src/view/skins-content/confirm-page.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动同步上述 6 个 `src/` 对应镜像）
- `games/beads/tests/skins-powerup-dual-shop.test.ts`
- `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`
- `production/specs/beads-skins-powerup-row-redesign/tasks.md`
- `production/specs/beads-skins-powerup-row-redesign/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件与 PNG 资产（方案 甲 = 0 新图）
- ⛔ `games/beads/src/view/skins-geometry.ts`（工作树存在并发 WIP，本单严禁触碰，横向卡几何封装在 `secondary-overlays.ts` + `powerup-cards.ts`）
- ⛔ `games/beads/design/gdd/systems-index.md`、`games/beads/src/systems/**`、`games/beads/src/game/meta-state/**`
- ⛔ 既有金样夹具文件、工作树既有并发未提交脏件

## 5. Out of Scope（明确不做）

- ❌ 重绘老三件道具位图 PNG（已明确选「甲」不改图，仅套用 `ui_powerup_card_9s` 暖木铆钉画框）
- ❌ 购买道具再弹二次确认窗（已明确选「1」直购免弹窗）
- ❌ 修改装扮馆「珠面 / 台面垫 / 光效」三个页签的 2×2 布局或几何
- ❌ 修改局内 4 槽道具栏（`draw-powerup-band.ts`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（横向工坊卡直购囤货 + 极简 2 钮升阶）
- **WHEN** 玩家打开装扮馆「道具」页签（余额 600 豆、全 Lv1、库存全 0），先点「扫豆刷」行右侧上钮「买1件 60豆」，再点下钮「升Lv2 200豆」并在极简确认窗点「确认升级」
- **THEN** 4 行横向卡全显铆钉画框图标、道具名（`bold 28px`）、等级胶囊（`bold 20px`）、库存（`bold 22px`）及左右无重叠双钮（`bold 22px`）；点「买1件 60豆」**不弹确认窗**直接扣豆 `600→540`、`trayRestore` 库存 `0→1` 且弹成功 Toast；点「升Lv2 200豆」弹出 **2 钮**「道具升级」窗（仅展示名称升阶、单行效果增益 `清托盘+避选色 → 双避让+直归4珠`、`消耗 200 豆`），点「确认升级」扣豆 `540→340`、`Lv1→Lv2` 同步 `play`、关窗并弹「已升至 Lv2」Toast。

### Scenario: 边界 / 空状态 / 越界输入（Lv3 满阶仍可直购囤货 & 满仓禁用直购）
- **WHEN** (a) 扫豆刷已 Lv3 且库存 1/3 时分别点下钮与上钮；(b) 单型库存达 3/3 或总库存达 8/8 时点上钮
- **THEN** (a) 下钮显示「已满阶」（`disabled`），点击不弹窗仅提示「已升至满阶」；上钮「买1件 60豆」正常直购入库至 2/3；(b) 满仓时上钮显示「已满仓」（`disabled`），点击播拒绝音并弹精确满仓提示，零扣豆零写档。

### Scenario: 异常 / 不兼容状态（余额不足提示差额 & 兼容门关闭零漂移）
- **WHEN** 余额 30 豆时点「买1件 60豆」或打开升阶弹窗点「确认升级」；或 `powerupUpgradeEnabled = false` 渲染装扮馆
- **THEN** 余额不足直购返回 `false` 弹 `豆子不足，还差 30 豆` 零扣豆；升阶窗标红显示 `消耗 200 豆（还差 170 豆）` 且点确认不关窗弹 `豆子不足，还差 170 豆`；兼容门关闭时 3 页签与 2×2 热区逐字节零漂移。
