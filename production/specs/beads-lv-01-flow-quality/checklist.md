# Checklist: Beads LV-01 全库心流质量与近色/碎点/章内跃迁收敛

> 关联：`production/specs/beads-lv-01-flow-quality/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1168`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（未触碰 `.scene/.prefab/.meta`、`packages/framework/**`、`games/breakout/**`、`systems-index.md`、`palette.json`、`src/view/**`、`__fixtures__/**`）
- [ ] 未触碰 `chapters/{mandala,A01}.json` 与 `singles/L00001..L00020.json`（前 18 关零改动）
- [ ] 未删改 2026-11-30 历史校准报告（K-053）；未改动 `arcs.test.ts` / `difficulty.test.ts` / `powerups-account.test.ts` / `save-schema.test.ts` / `ui-golden.test.ts` / `bead-style-seal.test.ts`
- [ ] 未触碰或暂存工作区原有 5 个并发脏文件（`games/beads/package.json` 及 4 个未追踪 `.meta`）
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`ghostSymbol` 快捷辅显留 `TODO-LV-02`、角标留 `TODO-LV-03`、`LEVEL_TIME_MAX` 留 `TODO-LV-04`）

## 2. 工程红线（L1–L5、珠色守恒与存档兼容）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/beads/src/**` 无 `import 'cc'`，`packages/framework/**` 零修改
- [ ] L4/L5：零 `Math.random()`；`difficultyOf` 保持确定性与纯函数语义
- [ ] 珠色守恒与双轴对齐：4 关碎点修复保持 `N`、`C`、`tier` 不变且 `misplaced`/`pattern` 多重集严格守恒（K-222）；`manifest.json` 重排后每章末位仍为 BOSS 且 `ARCS[i].levelRefs` 为连续单区间；`DEMO_LEVEL_COUNT = 207` 且 `uid` 不变（v5 `starsByUid` 存档零损）

## 3. 门禁升级、单测覆盖与自动化验证
- [ ] `FLOW_CLOSE_DELTA_E_HARD_FLOOR = 22`、`FLOW_SAWTOOTH_HARD_JUMP = 2.00`、`FLOW_BOSS_MAX_JUMP = 2.50` 与 `DifficultyResult.closePairs22` 已落码并经 `typecheck`
- [ ] 10 关 `ΔE < 22` 近色已清零（T0/T1 全 132 关 `closePairs28 === 0`，全库 198 新口径关 `closePairs22 === 0`）；4 关孤立碎点全部 `islandRatio ≤ 0.02`
- [ ] 门禁⑪已硬拦 T0/T1 `ΔE < 28`、全库 `ΔE < 22`、`islandRatio`、`openingBlobs` 并剥离 `peakTrayUsed12` 噪音；门禁⑫已硬拦跨两档断崖、普通 `> 2.00×` 与 BOSS `> 2.50×`
- [ ] `sync-levels-data.test.mjs`、`level-flow-quality.test.ts` 与 `production/qa/level-flow-calibration-report-20261204.md`（含 `TODO-LV-02` 触发集）已落地且全绿
- [ ] `pnpm run levels:sync && pnpm run levels:check` 通过，`pnpm run verify` 26/26 全绿（`SKIP` 项如存在须核实原因，不当作 `PASS`）

## 4. 关卡同步、框架镜像与视觉零回归
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] `ui-golden.test.ts`（13 态）、`bead-style-seal.test.ts`、`powerups-account.test.ts`、`arcs.test.ts`、`difficulty.test.ts`、`save-schema.test.ts` 无需改动测试夹具即全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1168` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1168` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证

## 6. 执行端备注（供盲审，施工完成后回填）
- 10 关 `ΔE < 22` 修复前后 `minDeltaE` 实测对照：
- 4 关孤立碎点修复前后 `islandRatio`、`openingBlobs` 与 `beads-bot` 重算 `time`/`steps` 实测对照：
- 14 章重排后门禁⑪/⑫ 警告与全库最大跃迁倍率实测汇总：
- `pnpm run levels:check`、`node --test tools/scripts/sync-levels-data.test.mjs`、定向 `vitest` 与 `pnpm run verify` 实测汇总：
