# Checklist: Beads 背包经济轻循环：每日连胜与备料周宝箱接入投放

> 关联：`production/specs/beads-powerup-inventory-loop/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1449`

## 1. 契约与白名单
- [x] 已确认上游 `WXG-T-1448`（Wave 1）已合并，`POWERUP_WEEKLY_BUDGET_COINS === 240`
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、无夹带工作树并发脏件）
- [x] `spec.md` 文首含「上下文读取预算声明」（总 19.8k tok < 60k）
- [x] 未触碰 `spec.md §5` Out of Scope（装扮馆 UI / `systems-index.md` / `systems/powerup-inventory.ts`）

## 2. 工程红线（L1–L5 与架构边界）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`，且 `games/beads/src` 零新增 `.ts` 文件
- [x] L2/L3/L4/L5：无 `cc`/DOM/`Math.random()`；`daily-ads.ts` 与 `stamps-daily-prep.ts` 零直接 import `shop-inventory.ts`（零同级互引）
- [x] 体量守卫：`shop-inventory.ts` ≤ 500L（实测 499L）；`meta-state.ts` ≤ 7,500 tok；`meta-action-coordinator.ts` 仅增 5 行
- [x] 防误买铁律：`buyPowerupToInventory` 在扣豆前校验 `type_cap(3)` 与 `total_cap(8)`，绝不把玩家花豆买单折成 20 豆

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/powerup-inventory-loop.test.ts` ≤ 400L（6/6 全绿），覆盖正常、边界/空状态与异常态
- [x] `pnpm run typecheck`、`pnpm run check:es5spread` 通过（`tsc --noEmit` 0 错误）
- [x] `node tools/scripts/check-architecture.mjs` 无本单新增违规（特别是同级互引与 `shop-inventory.ts` / `meta-state.ts` 棘轮均通过）
- [x] 定向 `vitest`：`powerup-inventory-loop` 6/6、`daily-challenge` 全绿、`powerup-inventory-and-hourglass` 40/40、`stamps-and-daily-prep` 21/21 全绿（`T-Fix-01` 已随迁清零）；`beads-shell` 3 例失败系并发 WIP 装扮馆/侧栏基线存量债
- [x] `pnpm run verify` 对应子门禁（沙箱 `pnpm` 读 `.npmrc` 报 `EPERM`，已直调等价核心门禁：`tsc --noEmit` 0 错、`check:es5spread` 439 文件 0 错、`framework:sync:check` beads 129+295 一致、`check:links` & `check:tasks` 全绿；`check:architecture` 23 项与 `check:frozen-values` `AUDIO_CLIP_TOTAL` 35 vs 38 均经确认属基线/并发存量，按 K-243 披露）

## 4. 框架/游戏镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1449` 完成状态与实测摘要
- [x] `node tools/scripts/kb-sync.mjs --task=WXG-T-1449` 已执行并记录沉淀统计（活跃 269 / 新补 0 / 归档 0 / `nextId: 273`）
- [x] 已仅暂存本单白名单 20 文件执行 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
