# Checklist: Beads 道具数值重平衡、续命公式重构与 GDD v2.38 原子包

> 关联：`production/specs/beads-powerup-rebalance-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1448`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带工作树并发脏件）
- [x] `spec.md` 文首含「上下文读取预算声明」（总 22.0k tok < 60k）
- [x] GDD `systems-index.md` v2.38（§3.6/§3.7/§3.11）与 `config/tuning/gameplay-*.ts` 逐项一致
- [x] 未触碰 `spec.md §5` Out of Scope（Wave 2 背包投放 / Wave 3 装扮馆 UI / 强引导冻表逻辑）

## 2. 工程红线（L1–L5 与体量棘轮）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且 `games/beads/src` 零新增 `.ts` 文件
- [x] L2/L3：`packages/framework/src/core/**` 零改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（`densestWindow` 6×7/7×6 扫描零 RNG、确定性 tie-break）
- [x] 棘轮守卫：`systems/powerups.ts` ≤ 789L / ≤ 10,132 tok；`step-hint-coordinator.ts` ≤ 644L；`panels-rank-ad-coordinator.ts` ≤ 634L
- [x] 沙漏与强引导解耦：仅沙漏块移除 `freezeTotalSec += held`，Layer A 强引导块 `freezeTotalSec += clockDt` 完整保留

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/powerup-rebalance-v238.test.ts` ≤ 400L（实测 226L），真断言正常、边界/空状态与异常场景
- [x] `node tools/scripts/sim-powerup-2a.mjs` 全 207 关 0 违例通过
- [x] `node tools/scripts/sim-powerup-2b.mjs` 全 207 关 0 违例通过（Lv3 顶帽 49/25/56 0 赚豆、升满总耗 3200）
- [x] `pnpm run check:frozen-values`、`pnpm run check:es5spread`、`pnpm run typecheck` 通过（`check:es5spread` 439 文件 0 错、`tsc --noEmit` 0 错；`T-Fix-01` 已清零 `powerups-v2.md` 6 处 `RANDOM_RESTORE_COUNT=12`，`check:frozen-values` 仅余基线存量 `AUDIO_CLIP_TOTAL` 35/38，K-243 如实披露）
- [x] `node tools/scripts/check-architecture.mjs` 无本单新增违规（本单改动 8 源件零告警：`powerups.ts` 762L / `step-hint` 633L / `panels-rank-ad` 633L；存量 23 条系 base/并发 WIP 债，K-243 如实披露）
- [x] 定向 `vitest` 11 套件 **201/202 PASS**（`powerup-rebalance-v238` 7/7、`powerup-inventory-and-hourglass` 40/40、`revive` 13/13、`powerups` 32/32、`tuning` 25/25、`timeout-view` 11/11、`powerup-price-and-calm-mode` 17/17、`solver-vfx` 24/24、`clear-panel` 16/16、`combo-clear-display` 9/9 全绿；`powerup-bar-m2-ui-and-shell` 7/8 仅余 L350 基线存量 `hasGoldHaloFill`，本单引入失败清零）
- [x] 全量静态门禁复核通过（`check:tasks`、`check:links`、`framework:sync:check`、`sim-powerup-2a/2b` 全绿；全量 `test` 余项为并发 WIP 与 base 存量债，K-243 隔离披露）

## 4. 框架/游戏镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 无 UI 几何改动，既有静态金样零漂移

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1448` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1448` 已执行并记录沉淀统计（活跃 269 / 新补 0 / 归档 0 / nextId 273）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
