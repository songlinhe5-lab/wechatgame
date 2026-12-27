# Tasks: Beads 背包经济轻循环：每日连胜与备料周宝箱接入投放

> 关联 Spec：`production/specs/beads-powerup-inventory-loop/spec.md` ｜ Task ID：`WXG-T-1449`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-powerup-inventory-loop/`（Task ID: WXG-T-1449，Wave 2 / 3，须在 WXG-T-1448 合并后开工）：
1. 完整阅读 `production/specs/beads-powerup-inventory-loop/spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-174` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、零同级互引、`shop-inventory.ts` ≤ 500L、禁止 Math.random()、禁止触碰并发脏件）；`daily-ads.ts` 与 `stamps-daily-prep.ts` 必须经单向 Host 接口调用 `grantPowerup`，严禁直接 import `shop-inventory.ts`。
4. 按依赖顺序完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`node tools/scripts/check-architecture.mjs`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 投放配置表与原子囤货购买引擎
  - [x] SubTask 1.1: 在 `daily-challenge.ts` 声明每日连胜与周宝箱道具投放真源
    - **目标文件**：`games/beads/src/config/tuning/daily-challenge.ts`
    - **具体改法**：新增 `DAILY_STREAK_POWERUP_DROPS`（`{ 3: 'trayRestore', 7: 'hourglass' }`）与 `DAILY_PREP_WEEKLY_CHEST_POWERUP = 'randomRestore'`（仅 `import type { AllPowerupType } from './gameplay-powerups.js'`，禁 barrel）。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 在 `shop-inventory.ts` 与 `meta-state.ts` 实现 `buyPowerupToInventory` 及 Host 注入
    - **目标文件**：`games/beads/src/game/meta-state/shop-inventory.ts`、`games/beads/src/game/meta-state.ts`
    - **具体改法**：实现 `buyPowerupToInventory(type)`（先验 `type` → `type_cap(3)` → `total_cap(8)` → `insufficient_coins`，通过则扣豆+入库一次 `patchSave` + `wallet:changed`）；`MetaState` 暴露 `buyPowerupToInventory` 并在构造 `DailyAdsController` / `StampsDailyPrepController` 时注入单向 `grantPowerup`。保持 `shop-inventory.ts` ≤ 500L。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts`

- [x] Task 2: 每日连胜与备料周宝箱接入 `daily_drop` 及壳层反馈
  - [x] SubTask 2.1: 接入 `daily-ads.ts` Day 3/7 与 `stamps-daily-prep.ts` 周宝箱投放
    - **目标文件**：`games/beads/src/game/meta-state/daily-ads.ts`、`games/beads/src/game/meta-state/stamps-daily-prep.ts`、`games/beads/src/game/meta-state.ts`
    - **具体改法**：`DailyAdsHost` / `StampsDailyPrepHost` 增 `grantPowerup`；`recordDailyClear` 仅首通命中 Day 3/7 时调 `grantPowerup(dropType, 1, 'daily_drop')` 并在返回值附 `powerupGrant`；`claimDailyPrepWeeklyChest` 保持返回 `100`（兼容旧测），触发 `grantPowerup('randomRestore', 1, 'daily_drop')`，记录 `lastWeeklyChestPowerupGrant` 并在 `daily_prep:weekly_chest` 事件载荷附之。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/daily-challenge.test.ts tests/stamps-and-daily-prep.test.ts`
  - [x] SubTask 2.2: 接入壳层 Toast / 结算文案提示
    - **目标文件**：`games/beads/src/game/beads-shell/play-wiring.ts`、`games/beads/src/game/beads-shell/meta-action-coordinator.ts`
    - **具体改法**：`onDailyClear` 根据 `outcome.powerupGrant` 在结算原因/壳层 Toast 提示获赠道具或满仓折 +20 豆；`daily-prep-chest` 领取后按 `meta.lastWeeklyChestPowerupGrant` 弹 Toast（入库 / 满仓折豆 / 超周预算纯发豆）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts`

- [x] Task 3: 聚焦测试补齐与镜像门禁自验
  - [x] SubTask 3.1: 新增聚焦单测 `powerup-inventory-loop.test.ts`（≤400L）
    - **目标文件**：`games/beads/tests/powerup-inventory-loop.test.ts`
    - **具体改法**：覆盖 `spec.md §6` 全部场景（Day 3/7 连胜、周宝箱、3 项周合计 `220 ≤ 240`、超预算拦截、同日复刷幂等、满仓折 20 豆、`buyPowerupToInventory` 正常/单型满/总量满/余额不足/非法 type 零副作用）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-loop.test.ts tests/daily-challenge.test.ts tests/stamps-and-daily-prep.test.ts tests/powerup-inventory-and-hourglass.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 并核验 `framework:sync:check` 与 `verify`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run typecheck && node tools/scripts/check-architecture.mjs && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P1]** `games/beads/tests/stamps-and-daily-prep.test.ts:585` — 周宝箱事件 `daily_prep:weekly_chest` 严格 `.toEqual` 未包含新增的 `powerupGrant` 字段导致用例失败（规划端已追认该测试文件入 `spec.md §4` 白名单）。
  - **目标文件**：`games/beads/tests/stamps-and-daily-prep.test.ts`
  - **修改要求**：将 L585–588 随迁为校验 `wallet:changed` 与 `daily_prep:weekly_chest`（`rewardCoins: 100`, `totalClaims: 1`, `powerupGrant: expect.objectContaining({ type: 'randomRestore', outcome: expect.objectContaining({ added: 1, convertedCoins: 0, blockedByBudget: false }) })`），同时断言 `r.meta.powerupInventory.randomRestore === 1`；⛔ 不得削弱同文件其余 20 条断言。
  - **验证命令**：`cd games/beads && ../../node_modules/.bin/vitest run tests/stamps-and-daily-prep.test.ts tests/powerup-inventory-loop.test.ts`
