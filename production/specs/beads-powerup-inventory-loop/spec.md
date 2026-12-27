# Beads 背包经济轻循环：每日连胜与备料周宝箱接入投放 Spec

- **Feature**: `beads-powerup-inventory-loop`
- **Task ID**: `WXG-T-1449`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave 2 / 3；**强依赖 `WXG-T-1448` 合并后开工**；完成后解锁 `WXG-T-1450`）
- **Base Commit**: `d5026b573a24e832bbd176947d312dfab6e2129c`（执行端须基于 `WXG-T-1448` 合并后的最新 `HEAD` 开工）
- **Authoritative Sources**:
  - `games/beads/design/gdd/systems-index.md` §3.6 v2.38（`POWERUP_INV_CAP_PER_TYPE=3` / `TOTAL=8` / `POWERUP_WEEKLY_BUDGET_COINS=240` / `OVERFLOW_CONVERT=20`）
  - `production/specs/beads-powerup-rebalance-core/spec.md`（Wave 1 上游契约）
  - `docs/architecture/control-manifest.md`、`tools/scripts/arch-baseline.json`（`meta-state/*` 零同级互引、`shop-inventory.ts` ≤ 500L）
  - `knowledge/lessons/toolchain.md`（`K-174` 单源派生）
- **上下文读取预算声明**：`config/tuning/daily-challenge.ts`（143L，≈2.0k tok）+ `systems/powerup-inventory.ts`（263L，≈3.4k tok）+ `game/meta-state/shop-inventory.ts`（465L，≈6.0k tok）+ `game/meta-state/daily-ads.ts`（193L，≈2.5k tok）+ `game/meta-state/stamps-daily-prep.ts`（L240–350，≈1.8k tok）+ `game/meta-state.ts`（L245–365，≈2.2k tok）+ `game/beads-shell/play-wiring.ts`（L145–190，≈1.0k tok）+ `game/beads-shell/meta-action-coordinator.ts`（L575–615，≈0.9k tok）≈ **总 19.8k tok**（远低于 60k 阈值）。

## 1. Why

`systems/powerup-inventory.ts` 已在 Wave 3-A 建好 `daily_drop`（7 日滚动周预算 + 3/8 上限 + 溢出折 20 豆）与 `shop_buy` 通道，但全仓尚无任何业务调用方接入，导致玩家既拿不到每周稳定免费道具，也无法在局外主动用豆子囤货。本单打通「免费获取（每日挑战连胜 + 备料周宝箱）↔ 局外囤货购买（满仓防误买）」的背包经济轻循环，为 Wave 3 装扮馆双通道 UI 提供完整数据引擎。

## 2. What Changes

- `games/beads/src/config/tuning/daily-challenge.ts`: 声明每日连胜道具投放表（Day 3 `trayRestore` / Day 7 `hourglass`）与备料周宝箱投放常量（`randomRestore`）。
- `games/beads/src/game/meta-state/shop-inventory.ts` + `games/beads/src/game/meta-state.ts`: 新增原子囤货方法 `buyPowerupToInventory(type)`（先验 3/8 满仓防误花豆、再扣豆入库一次写盘）；向 `DailyAdsHost` 与 `StampsDailyPrepHost` 单向注入 `grantPowerup`（严守 `meta-state/*` 零同级互引）。
- `games/beads/src/game/meta-state/daily-ads.ts`: `recordDailyClear` 在周期第 3/7 天首通时经宿主触发 `daily_drop` 投放 1 件道具。
- `games/beads/src/game/meta-state/stamps-daily-prep.ts`: `claimDailyPrepWeeklyChest` 在领箱成功时经宿主触发 `daily_drop` 投放 `randomRestore ×1`（保持返回 `100` 兼容既有单测）。
- `games/beads/src/game/beads-shell/play-wiring.ts` + `games/beads/src/game/beads-shell/meta-action-coordinator.ts`: 为每日连胜赠礼与备料周宝箱赠礼补充清晰壳层 Toast（区分入库 / 满仓折 20 豆 / 超周预算纯发豆）。
- `games/beads/tests/powerup-inventory-loop.test.ts`（新增 ≤400L）+ `pnpm run framework:sync` 同步 Cocos 镜像。

## 3. 接口、数据与数值契约

### 3.1 免费投放映射（`config/tuning/daily-challenge.ts`）

```ts
/** 每日挑战 7 日连胜周期道具投放（走 `daily_drop`：Day 3 扫豆刷 60 豆 + Day 7 定格沙漏 80 豆）。 */
export const DAILY_STREAK_POWERUP_DROPS: Readonly<Record<number, AllPowerupType>> = Object.freeze({
  3: 'trayRestore',
  7: 'hourglass',
});
/** 每日备料单周宝箱附赠道具（走 `daily_drop`：抖豆筛 80 豆；三项周合计 60+80+80=220 ≤ 周预算 240）。 */
export const DAILY_PREP_WEEKLY_CHEST_POWERUP: AllPowerupType = 'randomRestore';
```

### 3.2 局外囤货原子购买契约（`shop-inventory.ts` + `meta-state.ts`）

```ts
export type BuyPowerupInventoryReason = 'ok' | 'invalid' | 'type_cap' | 'total_cap' | 'insufficient_coins';
export interface BuyPowerupInventoryOutcome {
  readonly ok: boolean;
  readonly reason: BuyPowerupInventoryReason;
  readonly price: number;
  readonly coins: number;
  readonly inventory: PowerupInventory;
}
```
- `buyPowerupToInventory(type: AllPowerupType): BuyPowerupInventoryOutcome` 判定顺序（铁律：**任一失败零扣豆、零写档、零事件**）：
  1. `type` 非 `ALL_POWERUP_TYPES` 成员 ⇒ `{ ok: false, reason: 'invalid', price: 0, ... }`；
  2. `inventory[type] >= POWERUP_INV_CAP_PER_TYPE`（3）⇒ `{ ok: false, reason: 'type_cap', price, ... }`（⛔ 禁止花高价购买后被折成 20 豆）；
  3. `totalInventoryCount(inventory) >= POWERUP_INV_CAP_TOTAL`（8）⇒ `{ ok: false, reason: 'total_cap', price, ... }`；
  4. `coins < price` ⇒ `{ ok: false, reason: 'insufficient_coins', price, ... }`；
  5. 全部通过：扣减 `price = powerupBuyPrice(type)` 并调 `grantPowerupItem(inv, grants, type, 1, 'shop_buy', today)`，**一次 `patchSave({ coins, powerupInventory })` 原子落盘** + `saveAndNotify()` + `emit('wallet:changed', { coins })`，返回 `{ ok: true, reason: 'ok', price, coins, inventory }`（`shop_buy` 不占 `daily_drop` 7 日周预算）。

### 3.3 单向宿主注入与事件载荷（零同级互引）

- `DailyAdsHost` 与 `StampsDailyPrepHost` 各自追加方法：`grantPowerup(type: AllPowerupType, count: number, source: PowerupGrantSource): PowerupGrantOutcome;`（由 `MetaState` 宿主转交 `this._inventory.grantPowerup(...)`，⛔ `daily-ads.ts` / `stamps-daily-prep.ts` 严禁直接 import `shop-inventory.ts`）。
- `DailyClearOutcome` 扩展可选字段（或 `DailyAdsController.recordDailyClear` 返回类型 `DailyClearRecordResult = DailyClearOutcome & { readonly powerupGrant?: { readonly type: AllPowerupType; readonly outcome: PowerupGrantOutcome } }`）：仅在 `firstClearToday === true` 且命中 `DAILY_STREAK_POWERUP_DROPS[cycleDay]` 时触发并携带；同日复刷绝不重复触发。
- `StampsDailyPrepController.claimDailyPrepWeeklyChest()`：保持返回 `number`（`100` 或 `0`）确保既有单测零破坏；在内部将 `powerupGrant` 附入 `daily_prep:weekly_chest` 事件载荷并通过只读 getter `lastWeeklyChestPowerupGrant` 供壳层当帧读取弹 Toast（`MetaState` 同名转发）。
- **关键体量守卫**：`shop-inventory.ts` 现 465L，新增 `buyPowerupToInventory` 务必保持全文件 **≤ 500L**；`meta-action-coordinator.ts` 保持净增行数极简（≤ 10L，勿恶化体量棘轮）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/powerup-inventory-loop.test.ts`

### 允许修改
- `games/beads/src/config/tuning/daily-challenge.ts`
- `games/beads/src/game/meta-state/shop-inventory.ts`
- `games/beads/src/game/meta-state/daily-ads.ts`
- `games/beads/src/game/meta-state/stamps-daily-prep.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/beads-shell/play-wiring.ts`
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/**`（仅限 `pnpm run framework:sync` 自动同步上述 `src/` 对应镜像）
- `games/beads/tests/stamps-and-daily-prep.test.ts`（一审追认入白名单：随迁 L585 `daily_prep:weekly_chest` 载荷新增 `powerupGrant` 断言）
- `production/specs/beads-powerup-inventory-loop/tasks.md`
- `production/specs/beads-powerup-inventory-loop/checklist.md`

### 明确禁止触碰
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1，零新增 `src/**/*.ts`）
- ⛔ `games/beads/design/gdd/systems-index.md`（冻结值已在 Wave 1 完成）
- ⛔ `games/beads/src/view/**`（装扮馆 UI 归 Wave 3 `WXG-T-1450`）
- ⛔ `packages/framework/src/**`、`games/breakout/**`、工作树既有并发未提交脏件

## 5. Out of Scope（明确不做）

- ❌ 装扮馆「道具」页签卡片与 3 钮双通道弹窗 UI（归 `WXG-T-1450` Wave 3）
- ❌ 修改 `systems/powerup-inventory.ts` 既有预算/上限算法（已在 Wave 1 调整 `POWERUP_WEEKLY_BUDGET_COINS=240`）
- ❌ 每日挑战 UI / 备料单 UI 布局或图标重绘
- ❌ 新增存档版本号或改动云同步 CRDT 字段

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（周 3 件免费投放全额入库 + 局外囤货）
- **WHEN** 玩家在 7 日窗内依次达成每日挑战第 3 天首通、第 7 天首通、领取备料周宝箱，随后余额 500 豆时调用 `buyPowerupToInventory('windowRestore')`
- **THEN** 背包依次入库 `trayRestore +1`、`hourglass +1`、`randomRestore +1`，7 日周预算累计 `60+80+80 = 220 ≤ 240` 且 0 拦截；囤货购买原子扣 150 豆（余 350）并入库 `windowRestore +1`，且不占用 7 日免费预算。

### Scenario: 边界 / 空状态 / 越界输入（满仓拦截、满仓折豆与同日复刷幂等）
- **WHEN** (a) 同日二次完成第 3 天每日挑战；(b) 某型库存已达 3/3 或总量已达 8/8 时触发免费投放；(c) 某型已达 3/3 或总量已达 8/8 时调用 `buyPowerupToInventory`
- **THEN** (a) 同日复刷零道具投放、零写周账；(b) 免费投放溢出按 `20` 豆/件折豆入账且壳层提示折豆；(c) 囤货购买在扣豆前直接返回 `reason: 'type_cap'` / `'total_cap'`，**零扣豆、零写档、不折 20 豆**。

### Scenario: 异常 / 不兼容状态（余额不足、非法类型、超周预算）
- **WHEN** 余额不足调用 `buyPowerupToInventory`、传入非法道具 type、或 7 日窗内已耗 220 预算后再触发额外 `daily_drop`（如 60 豆 `trayRestore`，`220+60=280 > 240`）
- **THEN** 余额不足/非法 type 均 `ok: false` 零副作用；超周预算时 `blockedByBudget: true` 零入库零折豆，但原本的每日挑战豆子/周宝箱 100 豆照常发放不受阻断。
