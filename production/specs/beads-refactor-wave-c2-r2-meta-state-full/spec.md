# 交接规格：Wave C2-R2 · `meta-state.ts` 全量深拆四业务域

- **Feature**：`beads-refactor-wave-c2-r2-meta-state-full`
- **Task ID**：`WXG-T-1392`
- **Target**：`games/beads`（`meta-state.ts` 一次性彻底收口并退出 `check:split-candidates`）
- **Orchestration Mode**：跨域编排子包（Wave C-R2 · Batch 2 / 方案 C 全量拆透）
- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`（`develop` == `origin/develop`）
- **Authoritative Sources**：
  - [2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
  - [beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
  - 既有教训：`K-045`（并发脏文件隔离）、`K-255`（禁手工伪造 `.meta`）
  - 同域先例：`WXG-T-1381`（Wave C2 `stamina-economy.ts`）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **并行性**：与 `C5-R2b`（`WXG-T-1390`）及 `C4-R2b`（`WXG-T-1391`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

继 C2 剥离 `stamina-economy.ts` 后，`games/beads/src/game/meta-state.ts` 现 `1,746L / 19.8k tok`。本包一次性剥离剩余 4 个局外业务域，将宿主瘦身至 **`<= 650L / <= 8.5k tok`**，彻底收口并退出 `check:split-candidates`：

1. `shop-cat.ts`（目标 `<= 290` 行）：`#region shop-cat-fsm` + `#region cat-pet`。
2. `stamps-daily-prep.ts`（目标 `<= 360` 行）：`#region stamps-daily-prep`。
3. `daily-ads.ts`（目标 `<= 210` 行）：`#region daily-ads`。
4. `shop-inventory.ts`（目标 `<= 450` 行）：`#region inventory-powerups` + `#region cosmetics-pricing` + `#region shop-purchases`（**不含 `buyHeart()`**）。

## 2. 关键架构与白盒防坑（零改测试文件！）

1. **严禁反向引用与同级互引**：
   - 4 个新文件**严禁 `import '../meta-state.js'`**，**严禁持有/导入 `SaveManager`**；
   - `meta-state/` 下全部 5 个子模块（含既有 `stamina-economy.ts`）**彼此严禁同级互引**——需要当日键时统一经 Host 回调 `todayKey(): string` 注入（`MetaState` 内部直接调既有 `dateKey`）。
2. **保留全部公开导出与白盒兼容探针**：
   - 保留 `export { ShopCatController, type ShopCatControllerOptions, type ShopCatScenePhase } from './meta-state/shop-cat.js';`
   - 保留 `export { dateKey, type ClearCoinGrant } from './meta-state/stamina-economy.js';`
   - 保留 `MetaEmit`、`MetaStateOptions`、`SigninReward`、`MetaState`；
   - 保留 `get _anchor()` 白盒兼容探针（委派读取体力控制器锚点，守 `tests/progressive-unlock.test.ts:621`）。
3. **落盘与原子性单源**：`SaveManager`、钱包余额、`reloadFromStorage()` / `applyMergedMeta()` 统一水合 5 个控制器仍全部留在 `MetaState`；`buyHeart()` 保留为 `MetaState` 对 `this._stamina.buyHeart()` 的 1 行委派。
4. **红线**：零改 `stamina-economy.ts`、零改 `meta-save-schema.ts`、零裸 hex、L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()`）。

## 3. 精确拆分清单

### 3.1 新增 4 个子模块

1. `games/beads/src/game/meta-state/shop-cat.ts`（`<= 290` 行）：
   - 导出 `ShopCatScenePhase`、`ShopCatControllerOptions`、`ShopCatController`（自 `#region shop-cat-fsm` 逐字迁入）。
   - 导出 `ShopCatMetaHost`、`ShopCatMetaController`（自 `#region cat-pet` 迁入：`canPetCatRewardToday`、`catPetTotalDays`、`catStyleSet`、`catAccessoryId`、`claimCatPetReward`、`setCatStyleSet`、`setCatAccessoryId`）。
2. `games/beads/src/game/meta-state/stamps-daily-prep.ts`（`<= 360` 行）：
   - 导出 `StampsDailyPrepHost`、`StampsDailyPrepController`（自 `#region stamps-daily-prep` 迁入：`unlockedStampIds`、`hasUnreadStamps`、`unlockStamps`、`flushDeferredStamps`、`markStampsRead`、`getStampsViewData`、`recordDailyPrepEvent`、`claimDailyPrepTask`、`claimDailyPrepWeeklyChest`、`swapDailyPrepTask`、`getDailyPrepViewData`）。
3. `games/beads/src/game/meta-state/daily-ads.ts`（`<= 210` 行）：
   - 导出 `DailyAdsHost`、`DailyAdsController`（自 `#region daily-ads` 迁入：每日挑战状态与 `recordDailyClear`、翻倍/试用/托管广告配额读写与消耗）。
4. `games/beads/src/game/meta-state/shop-inventory.ts`（`<= 450` 行）：
   - 导出 `ShopInventoryHost`、`ShopInventoryController`（自 `#region inventory-powerups` L441–620 + `#region cosmetics-pricing` L622–687 + `#region shop-purchases` L1362–1529 迁入，**不含 `buyHeart()`**）。

### 3.2 修改 `games/beads/src/game/meta-state.ts`（目标 `<= 650L / <= 8.5k tok`）

- 构造期一次性装配 4 个新控制器（与既有 `_stamina` 共 5 个），`reloadFromStorage()` / `applyMergedMeta()` 统一水合。
- 原公开 getter/method 改为 1 行薄转发；保留 `get _anchor()` 白盒探针与全部公开 re-export；清理迁出字段与未用 import。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/src/game/meta-state/shop-cat.ts`
- `games/beads/src/game/meta-state/stamps-daily-prep.ts`
- `games/beads/src/game/meta-state/daily-ads.ts`
- `games/beads/src/game/meta-state/shop-inventory.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/{shop-cat,stamps-daily-prep,daily-ads,shop-inventory}.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/meta-state.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c2-r2-meta-state-full/tasks.md`
- `production/specs/beads-refactor-wave-c2-r2-meta-state-full/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `games/beads/src/game/meta-state/stamina-economy.ts`、`games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/beads-game.ts`（归 `C5-R2b`）、`games/beads/src/game/beads-shell.ts`（归 `C4-R2b`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有未跟踪 `.meta` 与外部 `checklist.md`（`K-045`）

## 5. Out of Scope

- 不改存档字段或 CRDT 合并规则；不改 `stamina-economy.ts`；不改任何经济数值或事件载荷。

## 6. 验收场景（WHEN / THEN）

1. **正常主路径**：WHEN 触发店猫 FSM/摸猫领豆、印章解锁/延迟冲刷、每日备料单领取/周宝箱/换任务、每日挑战与广告配额、道具库存/升级、装扮买断与签到兑换 THEN 行为、事件与写档时机 100% 等价，10 个定向套件全绿。
2. **静态门与边界**：WHEN 执行静态扫描 THEN `meta-state.ts <= 650L`（退出 `check:split-candidates`）；5 个子模块零反引 `../meta-state.js`、零 `SaveManager` 引用、彼此零同级互引；`get _anchor()` 与全部原导出路径兼容。
3. **异常/边界**：WHEN `reloadFromStorage()` 或云合并 `applyMergedMeta()` 后读取任一域状态 THEN 5 个控制器均同步水合至最新存档快照，无陈旧镜像。

## 7. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/meta-state/shop-cat.ts.meta`、`stamps-daily-prep.ts.meta`、`daily-ads.ts.meta`、`shop-inventory.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 8. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/shop-cat-core.test.ts tests/stamps-and-daily-prep.test.ts tests/table-mats.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/beads-shell.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`meta-state.ts <= 650L`、4 新模块均达行数上限、定向 10 套件全绿、`pnpm run verify` 27 PASS / 1 WARN（观察项）/ 0 FAIL。
