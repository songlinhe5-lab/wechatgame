# Checklist: TODO-LV-04 先行收敛批 · `LEVEL_TIME_MAX` 1200s 结构硬顶与 §3 定价漂移追平

> 关联：`production/specs/beads-lv04-cap-and-sec3-align/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1184`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰 `WXG-T-1180` 采集链路与 207 关 JSON）
- [ ] `LEVEL_TIME_MAX = 1200`、`REPLAY_SEEK_MAX_MS = 1200000`、`STAR_TIER_K = [1.00, 0.80, 0.60]`、`SEC_PER_TAP_BY_TIER = [0.95, 1.00, 1.18, 1.23]`、`MIN_SEC_PER_BEAD_BY_TIER = [0.62, 0.67, 0.74, 1.02]` 在 `systems-index.md §3` / `changelog` / `src/config/tuning/` 三方一致（K-190）
- [ ] `tools/scripts/calibrate-level-timing.mjs` 已消除 `2500` 硬编码，动态与 `LEVEL_TIME_MAX = 1200` 同源
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改普通关 600s 分档顶、未跑 `--apply` 覆写 207 关）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且未在 `games/beads/src/**` 新增 `.ts` 文件
- [ ] L2/L3：`packages/framework/src/core/**` 未触碰；`games/beads/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有游戏状态
- [ ] 性能与数据驱动：热路径零新增分配，零无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/lv04-cap-and-frozen-align.test.ts` 与 `tools/scripts/calibrate-level-timing.test.mjs` 真实断言了 `spec.md §6` S1–S4（正常路径、边界钳位、越界拒收与异常输入），未削弱任何既有断言
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values` 通过（`STATUS: OK`，`STAR_TIER_K` 已进入 A 面机械守、退出 SKIP，文档 SKIP 计数零增长，K-192）
- [ ] `pnpm run check:links` 与 `pnpm run check:tasks` 通过
- [ ] 定向 `vitest`、`pnpm --filter @wxgame/beads exec vitest run` 与 `node --test tools/scripts/calibrate-level-timing.test.mjs` 全绿
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（`gameplay.ts` / `replay.ts` 2 个 Cocos 镜像完整同步）
- [ ] 金样本与封箱快照零触碰、零漂移（`ui-golden.test.ts` 与 `bead-style-seal` 零修改直接绿）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1184` 完成状态与实测摘要
- [ ] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` Track D `TODO-LV-04` 已同步标注 `WXG-T-1184` 结构硬顶与 §3 追平状态（真机样本定案批仍挂起）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1184` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
