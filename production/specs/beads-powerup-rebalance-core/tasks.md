# Tasks: Beads 道具数值重平衡、续命公式重构与 GDD v2.38 原子包

> 关联 Spec：`production/specs/beads-powerup-rebalance-core/spec.md` ｜ Task ID：`WXG-T-1448`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-powerup-rebalance-core/`（Task ID: WXG-T-1448，Wave 1 / 3）：
1. 完整阅读 `production/specs/beads-powerup-rebalance-core/spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-053`、`K-174` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止 Math.random()、禁止触碰并发脏件）；特别注意 `systems/powerups.ts` 体量棘轮硬顶 `789L / 10132 tok`（精简冗余注释保不超顶），且 `step-hint-coordinator.ts` 仅移除沙漏块 `freezeTotalSec += held`、严禁改动 Layer A 强引导冻表补偿。
4. 按依赖顺序完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`node tools/scripts/sim-powerup-2a.mjs`、`node tools/scripts/sim-powerup-2b.mjs`、`pnpm run check:frozen-values`、`pnpm run typecheck`、`node tools/scripts/check-architecture.mjs`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: GDD v2.38 冻结变更与 Tuning 数值真源原子同步
  - [x] SubTask 1.1: 升版 `systems-index.md`（v2.38）与 `systems-index-changelog.md`
    - **目标文件**：`games/beads/design/gdd/systems-index.md`、`games/beads/design/gdd/systems-index-changelog.md`
    - **具体改法**：更新 §3.6（`RANDOM_RESTORE_COUNT=16`、`POWERUP_BUY_PRICE_HOURGLASS=80`、`HOURGLASS_FREEZE_RATIO=0.15`、`MIN_S=15`、`MAX_S=30`、撤除沙漏 I-3 判星回拨注、`POWERUP_WEEKLY_BUDGET_COINS=240`）、§3.7（续时硬封顶 `REVIVE_STAR_CAP=2`）、§3.11（`REVIVE_BONUS_RATIO=0.30`、`MAX_SEC=180`、5s 取整公式）；文首版本行与 changelog 追加 `v2.38`（K-053 旧义划线留档）。
    - **验证命令**：`pnpm run check:frozen-values`（须与 SubTask 1.2 同批后跑绿）
  - [x] SubTask 1.2: 落码 `gameplay-powerups.ts`、`gameplay-timer.ts`、`gameplay.ts`
    - **目标文件**：`games/beads/src/config/tuning/gameplay-powerups.ts`、`games/beads/src/config/tuning/gameplay-timer.ts`、`games/beads/src/config/tuning/gameplay.ts`
    - **具体改法**：按 `spec.md §3.1/§3.2` 更新全部常量、`POWERUP_UPGRADE_COSTS_BY_TYPE`、`WINDOW_RESTORE_DIMS`、`HOURGLASS_FREEZE_LEVEL_RANGE_BONUS_S`、`hourglassFreezeSeconds`、`reviveBonusFor`（5s 取整）、`REVIVE_STAR_CAP = 2` 及 `computeClearStars` 的 `revived` 2★ 硬封顶。
    - **验证命令**：`pnpm run check:frozen-values && pnpm run typecheck`

- [x] Task 2: 核心系统逻辑升级（按型升阶 / 6×7 自适应窗 / 沙漏冲星 / 广告继承等级）
  - [x] SubTask 2.1: 按型升阶定价与库存宿主接线
    - **目标文件**：`games/beads/src/systems/powerup-upgrade.ts`、`games/beads/src/game/meta-state/shop-inventory.ts`
    - **具体改法**：`powerupUpgradeCost(level, type?)` 查 `POWERUP_UPGRADE_COSTS_BY_TYPE[type]`（缺省回落 `POWERUP_UPGRADE_COSTS`）；`upgradePowerupLevel` 与 `ShopInventoryController.powerupUpgradeCost(type)` 传入 `type`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts`
  - [x] SubTask 2.2: `windowRestore` Lv2 `6×7 / 7×6` 自动取更密矩形窗口
    - **目标文件**：`games/beads/src/systems/powerups.ts`
    - **具体改法**：读取 `WINDOW_RESTORE_DIMS[level]`；当 `dimH !== dimW` 时在 `densestWindow` 扫描 `(6, 7)` 与 `(7, 6)`（按盘面钳位），加权高者胜，平票优先 `6×7`→最小 `r0`→最小 `c0`；精简冗余历史注释确保文件 **≤ 789L 且 ≤ 10,132 tok**。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-upgrade-and-flow-aura.test.ts`
  - [x] SubTask 2.3: 解除沙漏 I-3 判星回拨与广告道具锁 Lv1
    - **目标文件**：`games/beads/src/game/beads-game/step-hint-coordinator.ts`、`games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`
    - **具体改法**：`step-hint-coordinator.ts` 沙漏块移除 `this._host.freezeTotalSec += held`（保留 Layer A 引导块 `freezeTotalSec += clockDt`）；`panels-rank-ad-coordinator.ts` `_onAdRewarded` `kind === 'powerup'` 改为 `this._host.powerupInputs(undefined, type)`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-inventory-and-hourglass.test.ts tests/tutorial-director.test.ts`

- [x] Task 3: 207 关仿真、测试补齐与镜像门禁自验
  - [x] SubTask 3.1: 更新 `sim-powerup-2a.mjs` 与 `sim-powerup-2b.mjs` 并实跑 207 关 0 违例
    - **目标文件**：`tools/scripts/sim-powerup-2a.mjs`、`tools/scripts/sim-powerup-2b.mjs`
    - **具体改法**：同步冻结包络 `[15,30]/[20,38]/[25,45]`、沙漏不再回拨判星验证、Lv3 硬顶 `49/25/56` 全 207 关 0 赚豆、按型升阶总耗 `3200`、周预算 `240` 与 3×80 拦截边界。
    - **验证命令**：`node tools/scripts/sim-powerup-2a.mjs && node tools/scripts/sim-powerup-2b.mjs`
  - [x] SubTask 3.2: 随迁 3 份旧断言测试并新增聚焦单测 `powerup-rebalance-v238.test.ts`（≤400L）
    - **目标文件**：`games/beads/tests/powerup-rebalance-v238.test.ts`、`games/beads/tests/powerup-inventory-and-hourglass.test.ts`、`games/beads/tests/powerup-upgrade-and-flow-aura.test.ts`、`games/beads/tests/revive.test.ts`
    - **具体改法**：完整覆盖 `spec.md §6` 正常路径、边界与异常场景，不削弱原有核心不变量断言。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/powerup-rebalance-v238.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/revive.test.ts`
  - [x] SubTask 3.3: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：运行 `pnpm run framework:sync` 并核验 `framework:sync:check` 与 `verify`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run check:frozen-values && pnpm run typecheck && node tools/scripts/check-architecture.mjs && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [x] `T-Fix-01` **[P1]** `games/beads/design/gdd/powerups-v2.md`（6 处） — `check:frozen-values` B 面报 6 处 `RANDOM_RESTORE_COUNT=12` 与 §3 v2.38 现值 `16` 冲突（规划端已追认 `powerups-v2.md` 入 `spec.md §4` 白名单）。
  - **目标文件**：`games/beads/design/gdd/powerups-v2.md`
  - **修改要求**：按 K-053 将现行条款同步为 `RANDOM_RESTORE_COUNT = 16`（v2.38），历史 v2.2/v2.6 史证处用删除线或「旧值 12」措辞避免触发等式匹配，直至 `node tools/scripts/check-frozen-values.mjs` 仅余基线存量 `AUDIO_CLIP_TOTAL`（0 条 `RANDOM_RESTORE_COUNT` 失败）。
  - **验证命令**：`node tools/scripts/check-frozen-values.mjs`

- [x] `T-Fix-02` **[P1]** 4 份既有单测因 v2.38 数值变更未随迁导致失败（规划端已追认 4 件入 `spec.md §4` 白名单）。
  - **目标文件**：`games/beads/tests/powerups.test.ts`、`games/beads/tests/tuning.test.ts`、`games/beads/tests/timeout-view.test.ts`、`games/beads/tests/powerup-bar-m2-ui-and-shell.test.ts`
  - **修改要求**：
    1. `powerups.test.ts:166`：`expect(RANDOM_RESTORE_COUNT).toBe(12)` → `16`（不削弱其余不变量）；
    2. `tuning.test.ts:259`：`expect(computeClearStars(10, 300, 300, 9, true).stars).toBe(3)` → `2`（同步 `REVIVE_STAR_CAP = 2`）；
    3. `timeout-view.test.ts:172-176`：`timeTotal: 600` 预期文案改 `'看广告能增加180秒时间'`，并补测非封顶关（如 `timeTotal: 400` → `'看广告能增加120秒时间'`）保缩放断言力度；
    4. `powerup-bar-m2-ui-and-shell.test.ts:239`：购沙漏（`80` 豆）后余额断言 `50 → 70`（`150 - POWERUP_BUY_PRICE_HOURGLASS`），同步用例标题 `100 豆 → 80 豆`；⛔ 不得改动 L350 基线存量失败用例。
  - **验证命令**：`cd games/beads && ../../node_modules/.bin/vitest run tests/powerups.test.ts tests/tuning.test.ts tests/timeout-view.test.ts tests/powerup-bar-m2-ui-and-shell.test.ts`

- [x] `T-Fix-03` **[P2]** `tools/scripts/sim-powerup-2a.mjs` & `tools/scripts/sim-powerup-2b.mjs` Leg 2 — 仍只验证代数恒等式 `(T - (E - F)) - F === T - E`，未验证 v2.38 撤除沙漏回拨后的真实增益语义。
  - **目标文件**：`tools/scripts/sim-powerup-2a.mjs`、`tools/scripts/sim-powerup-2b.mjs`
  - **修改要求**：在 Leg 2 增补无回拨增益断言——同真实耗时 `E` 下 `computeClearStars(Math.min(T, Math.max(0, T - (E - F))), T, lv.time, 1, false, lv.starTierK)` 满足 `stars >= plain.stars` 且 `stars <= 3`（全 207 关零降星、零超 3★）。
  - **验证命令**：`node tools/scripts/sim-powerup-2a.mjs && node tools/scripts/sim-powerup-2b.mjs`
