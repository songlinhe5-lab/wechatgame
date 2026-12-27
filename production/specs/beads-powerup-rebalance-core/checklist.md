# Checklist: Beads 道具数值重平衡、续命公式重构与 GDD v2.38 原子包

> 关联：`production/specs/beads-powerup-rebalance-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1448`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带工作树并发脏件）
- [ ] `spec.md` 文首含「上下文读取预算声明」（总 22.0k tok < 60k）
- [ ] GDD `systems-index.md` v2.38（§3.6/§3.7/§3.11）与 `config/tuning/gameplay-*.ts` 逐项一致
- [ ] 未触碰 `spec.md §5` Out of Scope（Wave 2 背包投放 / Wave 3 装扮馆 UI / 强引导冻表逻辑）

## 2. 工程红线（L1–L5 与体量棘轮）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且 `games/beads/src` 零新增 `.ts` 文件
- [ ] L2/L3：`packages/framework/src/core/**` 零改动，`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（`densestWindow` 6×7/7×6 扫描零 RNG、确定性 tie-break）
- [ ] 棘轮守卫：`systems/powerups.ts` ≤ 789L / ≤ 10,132 tok；`step-hint-coordinator.ts` ≤ 644L；`panels-rank-ad-coordinator.ts` ≤ 634L
- [ ] 沙漏与强引导解耦：仅沙漏块移除 `freezeTotalSec += held`，Layer A 强引导块 `freezeTotalSec += clockDt` 完整保留

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/powerup-rebalance-v238.test.ts` ≤ 400L，真断言正常、边界/空状态与异常场景
- [ ] `node tools/scripts/sim-powerup-2a.mjs` 全 207 关 0 违例通过
- [ ] `node tools/scripts/sim-powerup-2b.mjs` 全 207 关 0 违例通过（Lv3 顶帽 49/25/56 0 赚豆、升满总耗 3200）
- [ ] `pnpm run check:frozen-values`、`pnpm run check:es5spread`、`pnpm run typecheck` 通过
- [ ] `node tools/scripts/check-architecture.mjs` 无本单新增违规（若有 base 既有存量债须按 K-243 如实披露）
- [ ] 定向 `vitest` 套件全绿（含 `tutorial-director.test.ts` 回归确认）
- [ ] `pnpm run verify` 全量门禁已实跑并按实披露结果

## 4. 框架/游戏镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] 无 UI 几何改动，既有静态金样零漂移

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1448` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1448` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
