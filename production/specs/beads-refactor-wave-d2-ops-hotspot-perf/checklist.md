# Checklist: Wave D2 · 选珠剥皮序与批量落子热点去分配/降阶

> 关联：`production/specs/beads-refactor-wave-d2-ops-hotspot-perf/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1397`

## 1. 契约与白名单
- [x] 全部修改严格落在 `spec.md §4` 硬白名单内（零新增 `.ts`、零越界文件、零并发 WIP 夹带）
- [x] `planConsumeOrder`、`planGroupFill`、`countEmptyColorRun`、`judgePlacement` 导出签名与返回序逐颗等价
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `entities/grid.ts` / `beads-game.ts` / `ui-golden` 夹具）

## 2. 工程红线（L1–L5 与性能纪律）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/*/src` 无 `import 'cc'`，未改动 `packages/framework/src/core/**`
- [x] L4/L5：未使用 `Math.random()`；无状态泄漏（`try/finally` 清理 `cellToLocal` 与 `memberCells`；`stampCounter` 溢出保护）
- [x] 无遗留调试日志，零新增魔法数字/色值

## 3. 测试覆盖、基准证据与自动化门禁
- [x] 已覆盖 80+ 格不规则大块、大小组交替、重复坐标、`anchor` 不在 `cells`、断联残块与 `planGroupFill` 零串扰
- [x] 已附 `bench-beads-phase0.mjs --json` 与 `pnpm run bench:beads:ux03 -- --json` 前后对照表（`[N]` 口径，`[R]` 标留白）
- [x] `L00016`/`L00029` `highFreqOps.frame.p95` 与 `maxOpMs` 均下降 ≥ 30%，且 `attempts`/`ok` 六项计数与基线完全一致
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`consume-order`、`place-combo`、`flight-fx`、`board-tap-router`、`ui-golden` 15/15）全绿
- [x] `pnpm run verify` 全量门禁通过（零 FAIL）

## 4. 镜像同步
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（3 份对应镜像已同步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1397` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1397` 已执行并记录沉淀统计（活跃 267 / 归档 0 / 新补号 0 / nextId 271；仅重写 `knowledge/CHANGELOG.md`）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
