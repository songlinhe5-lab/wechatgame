# Beads 装扮馆道具页整合囤货购买与永久升阶双通道 UI Spec

- **Feature**: `beads-skins-powerup-dual-shop-ui`
- **Task ID**: `WXG-T-1450`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave 3 / 3；**强依赖 `WXG-T-1448` 与 `WXG-T-1449` 合并后开工**）
- **Base Commit**: `d5026b573a24e832bbd176947d312dfab6e2129c`（执行端须基于 `WXG-T-1449` 合并后的最新 `HEAD` 开工）
- **Authoritative Sources**:
  - `production/specs/beads-powerup-rebalance-core/spec.md`（Wave 1 按型升阶价与各阶效果真源）
  - `production/specs/beads-powerup-inventory-loop/spec.md`（Wave 2 `buyPowerupToInventory` 契约）
  - `docs/architecture/control-manifest.md`、`tools/scripts/arch-baseline.json`（L5 只读视图、热路径零分配、色值进 `wood-palette.ts`）
  - `knowledge/lessons/criteria-render.md`（`K-186` 整体缩放换算器）、`knowledge/lessons/toolchain.md`（`K-174`）
- **上下文读取预算声明**：`view/skins-content/powerup-cards.ts`（180L，≈2.4k tok）+ `view/skins-content/confirm-page.ts`（377L，≈5.0k tok）+ `view/skins-content.ts`（288L，≈3.6k tok）+ `view/meta-layout/secondary-overlays.ts`（L60–155，≈1.6k tok）+ `view/meta-types.ts`（L340–375 & L605–625，≈1.2k tok）+ `beads-shell/view-data.ts`（L150–175，≈0.6k tok）+ `beads-shell/menu-input-view-coordinator.ts`（L345–370，≈0.6k tok）+ `beads-shell/meta-action-coordinator.ts`（L310–410，≈1.8k tok）≈ **总 16.8k tok**（远低于 60k 阈值）。

## 1. Why

当前装扮馆「道具」页签只支持永久升阶（且满阶 Lv3 点卡被直接拦截提示「已升至满阶」），玩家既看不到当前道具背包库存，也无法在局外提前囤货，且效果文案与升阶价停留在旧版。本单在不新增任何 PNG 切图的前提下，将装扮馆道具页整合为「**库存可见 + 囤货购买（买1件）+ 永久升阶（升至 LvY）**」的双通道工坊道具台。

## 2. What Changes

- `games/beads/src/view/meta-types.ts` + `games/beads/src/game/beads-shell/view-data.ts` + `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`: `MetaViewData` 新增只读 `powerupInventory?: PowerupInventory`，`MetaAction` 新增 `'skin-confirm-buy-powerup'`，壳层零分配投影。
- `games/beads/src/view/meta-layout/secondary-overlays.ts`: `SKIN_CONFIRM_MODE['upgrade-powerup']` 由 2 钮升为 3 钮 `['skin-confirm-cancel', 'skin-confirm-buy-powerup', 'skin-confirm-ok']`（复用 `medium` 3 钮槽，绘制与命中同源 §20-4）。
- `games/beads/src/view/skins-content/powerup-cards.ts` + `games/beads/src/view/skins-content.ts`: 更新 `POWERUP_EFFECT_SHORT` 对齐 v2.38 数值；卡面新增 `库存 N/3` 轻标、按型查 `powerupUpgradeCost(level, type)`、底部状态钮在满阶时显示 `买1件 X豆`（仍可点开囤货）。
- `games/beads/src/view/skins-content/confirm-page.ts`: `upgrade-powerup` 弹窗升级为 3 钮双通道（`取消 / 买1件 X豆 / 升LvY Z豆`），自动按满仓（`3/3` 或总 `8/8`）禁用购买钮、按满阶（Lv3）禁用升阶钮，显示库存与实时余额（不足标红提示差额）。
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`: 解除 Lv3 点卡拦截；新增 `skin-confirm-buy-powerup` 动作（成功留窗实时刷库存+音效+Toast；满仓/余额不足播拒绝音+明确警告 Toast 不关窗）；补齐升阶余额不足拒绝音与差额提示。
- `games/beads/tests/skins-powerup-dual-shop.test.ts`（新增 ≤400L）+ `powerup-upgrade-ui-and-aura-shell.test.ts` 随迁 + `pnpm run framework:sync` 同步 Cocos 镜像。

## 3. 接口、数据与数值契约

### 3.1 只读视图与动作契约（L5 零状态、热路径零分配）

- `games/beads/src/view/meta-types.ts`:
  - `MetaViewData` 增加 `readonly powerupInventory?: PowerupInventory;`（`import type { PowerupInventory } from '../systems/powerup-inventory.js'`）；
  - `MetaAction` 联合增加 `| 'skin-confirm-buy-powerup'`。
- `games/beads/src/game/beads-shell/view-data.ts`: 新增 `powerupInventory: undefined as PowerupInventory | undefined`。
- `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`: 在 `v.powerupLevels` 紧邻处写 `v.powerupInventory = host.powerupUpgradeEnabled && m ? m.powerupInventory : undefined;`（只读引用，零拷贝）。
- `games/beads/src/view/meta-layout/secondary-overlays.ts`:
  - `SKIN_CONFIRM_MODE['upgrade-powerup'] = { count: 3, ids: ['skin-confirm-cancel', 'skin-confirm-buy-powerup', 'skin-confirm-ok'] }`（`buttonCount = 3` 与 `confirm-page.ts` 严格同源）。

### 3.2 卡面与弹窗视觉契约（零裸 hex、0 新 PNG、守 `BlitLayerUI > Graphics`）

- `POWERUP_EFFECT_SHORT`（`view/skins-content/powerup-cards.ts` 单源）：
  - `windowRestore`: `['6×6 密集窗', '6×7 加权窗', '7×7 加权窗']`
  - `randomRestore`: `['随机归 16 颗', '随机归 20 颗', '随机归 25 颗']`
  - `trayRestore`: `['清托盘+避选色', '双避让+直归4珠', '双避让+直归8珠']`
  - `hourglass`: `['冻结 15–30 秒', '冻结 20–38 秒', '冻结 25–45 秒']`
- `drawPowerupUpgradeCard(..., inventory?: PowerupInventory)`（末参可选保持旧调用兼容）：
  - 图标右缘外侧净空保留暖金 `LvX` 胶囊（⛔ 严禁压入位图区，防 Cocos 真机 `BlitLayerUI > Graphics` 吞底）；
  - 图标左缘外侧净空或标题下侧显示库存轻标 `库 N/3`（`N = inventory?.[type] ?? 0`；满仓 `N >= 3` 用 `GOLD_ACCENT`，余用 `WARM_CREAM_SUB`）；
  - 底部按钮文案：未满阶 `买${buyPrice} · 升${upCost}`（或字宽受限时 `囤货 / 升级`），满阶 `买1件 ${buyPrice}豆`（`disabled = false`，让 Lv3 玩家可点开囤货）。
- `drawSkinConfirmPage`（`confirm-page.ts`，`mode === 'upgrade-powerup'`）：
  - `buttonCount` 切 `3`；`title` 改为 `'工坊道具'`（或复用 `deps.titleKeys.buy` + `'道具工坊'`，严守 `menu-plate-title` 宿主登记键不新造非法 `DialogTitleKey`）；
  - 弹窗内容五分带（全经 `geo` 换算，K-186 零漂移）：图标 → 名称与等级（未满阶 `LvX → LvY`，满阶 `Lv3（已满阶）`）→ 效果对比行（满阶显示当前效果 + `已满阶，可继续囤货`）→ 库存行 `库存 N/3（总 M/8）` → 余额行 `当前余额 K 豆`（按当前可操作最低价判色，不足标 `DANGER_TEXT`）；
  - 三底钮（零 `leadingIcon`）：
    - 槽 0：`取消`（`cancel`，可用）
    - 槽 1：`bagFull ? '背包已满' : '买1件 ' + buyPrice + '豆'`（`confirm`，`disabled = bagFull`，其中 `bagFull = count >= 3 || total >= 8`）
    - 槽 2：`full ? '已满阶' : '升Lv' + nextLevel + ' ' + upCost + '豆'`（`confirm`，`disabled = full`）
- **交互闭环（`meta-action-coordinator.ts`）**：
  - `skin-tap`（`powerup-upgrade` 页签）：移除 `level >= POWERUP_MAX_LEVEL` 拦截，Lv1–Lv3 一律打开 `skin-confirm`（`skinConfirmMode = 'upgrade-powerup'`）；
  - `case 'skin-confirm-buy-powerup':` 调 `m.buyPowerupToInventory(type)`：
    - `type_cap` ⇒ `AUDIO_CLIP_DENIED` + 警告 Toast `该道具库存已满（3/3）`（不关窗）；
    - `total_cap` ⇒ `AUDIO_CLIP_DENIED` + 警告 Toast `背包总库存已满（8/8）`（不关窗）；
    - `insufficient_coins` ⇒ `AUDIO_CLIP_DENIED` + 警告 Toast `豆子不足，还差 ${res.price - res.coins} 豆`（不关窗）；
    - `ok` ⇒ `AUDIO_CLIP_REWARD_CLAIM` + 成功 Toast `已购入「${ALL_POWERUP_LABELS[type]}」×1（库存 ${res.inventory[type]}/3）`（**留窗不关**，支持连买或顺手升阶）；
  - `skin-confirm-ok`（`powerup-upgrade` 页签）：已满阶返 `false` 零动作；余额不足播 `AUDIO_CLIP_DENIED` + 警告 Toast `豆子不足，还差 ${res.cost - res.coins} 豆`（不关窗）；成功播 `AUDIO_CLIP_REWARD_CLAIM` + `play.setPowerupLevels(m.powerupLevels)` + 关窗 + 成功 Toast `已升至 Lv${m.powerupLevel(type)}`。
- **体量棘轮守卫**：`secondary-overlays.ts` ≤ 500L（现 482L，仅改 `SKIN_CONFIRM_MODE` 一行）；`confirm-page.ts` ≤ 500L（现 377L）；`powerup-cards.ts` ≤ 500L（现 180L）；`meta-action-coordinator.ts` 保持紧凑不恶化既有棘轮。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/skins-powerup-dual-shop.test.ts`

### 允许修改
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-layout/secondary-overlays.ts`
- `games/beads/src/view/skins-content/powerup-cards.ts`
- `games/beads/src/view/skins-content/confirm-page.ts`
- `games/beads/src/view/skins-content.ts`
- `games/beads/src/game/beads-shell/view-data.ts`
- `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动同步上述 `src/` 对应镜像）
- `games/beads/tests/powerup-upgrade-ui-and-aura-shell.test.ts`
- `production/specs/beads-skins-powerup-dual-shop-ui/tasks.md`
- `production/specs/beads-skins-powerup-dual-shop-ui/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，零新增 `src/**/*.ts`、零新增 PNG）
- ⛔ `games/beads/design/gdd/systems-index.md`、`games/beads/src/systems/**`、`games/beads/src/game/meta-state/**`（逻辑归 Wave 1/2）
- ⛔ 既有金样夹具文件（`powerupUpgradeEnabled` 兼容门与默认 `bead-style` 页签下静态金样零漂移，严禁手改夹具）
- ⛔ `packages/framework/src/**`、`games/breakout/**`、工作树既有并发未提交脏件

## 5. Out of Scope（明确不做）

- ❌ 修改局内 4 槽道具栏（`draw-powerup-band.ts`）或局内买用确认弹窗
- ❌ 装扮馆「珠面 / 台面垫 / 光效」三个页签的任何几何或文案改动
- ❌ 新增道具商店独立入口按钮或新弹窗类型（严格复用 `skins` + `skin-confirm`）
- ❌ 批量购买（如「买 3 件」）或 S12 9 折券接入道具消费

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（双通道同窗囤货 + 永久升阶）
- **WHEN** 玩家打开装扮馆「道具」页签（余额 600 豆、全 Lv1、库存全 0），点击「扫豆刷」卡片弹出 3 钮弹窗，先点「买1件 60豆」，再点「升Lv2 200豆」
- **THEN** 卡片正确显示 `Lv1`、`库 0/3`、`清托盘+避选色`；点买1件后余额 `600 → 540`、`trayRestore` 库存 `0 → 1`、弹窗保持开启且库存即时刷新为 `1/3`、弹成功 Toast；再点升阶后余额 `540 → 340`、`trayRestore` 等级 `Lv1 → Lv2`、`play.setPowerupLevels` 同步、关窗并弹「已升至 Lv2」Toast。

### Scenario: 边界 / 空状态 / 越界输入（Lv3 满阶仍可囤货 & 满仓禁用买钮）
- **WHEN** (a) 「扫豆刷」已满 Lv3 但库存 1/3，点卡片开窗；(b) 单型库存已满 3/3 或四型合计已满 8/8 时开窗
- **THEN** (a) 弹窗正常开启，槽 2 显示「已满阶」（`disabled: true`），槽 1「买1件 60豆」正常可点并成功入库至 2/3；(b) 槽 1 显示「背包已满」（`disabled: true`），点击槽 1 触发拒绝音与对应满仓提示且零扣豆。

### Scenario: 异常 / 不兼容状态（余额不足不关窗 & 兼容门关闭零漂移）
- **WHEN** 余额 30 豆时在双通道弹窗分别点击「买1件」与「升Lv2」；或 `powerupUpgradeEnabled = false` 渲染装扮馆与主菜单
- **THEN** 余额不足两次点击均不关窗、零扣豆、播拒绝音并弹含精确差额的警告 Toast；兼容门关闭时 3 页签与既有金样零漂移，`ui-golden` 与 `meta-layout` 命中/绘制按钮数 100% 同源无幽灵热区。
