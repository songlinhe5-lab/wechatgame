# Checklist: Wave D1 · 快照网格脏标与相机单遍导航缓存

> 关联：`production/specs/beads-refactor-wave-d1-snapshot-nav-perf/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1396`

## 1. 契约与白名单
- [ ] 全部修改严格落在 `spec.md §4` 硬白名单内（零新增 `.ts`、零越界文件、零并发 WIP 夹带）
- [ ] `BeadGrid.version` / `cellAt`、缓存与导航脏键语义符合 `spec.md §3`
- [ ] `projectPlayShard` 保持单行函数签名且行末 `{`，`s.emptyColorMask` 在分支外无条件写出
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `beads-game.ts` / `ui-golden` 夹具 / `bench-beads-phase0.mjs`）

## 2. 工程红线（L1–L5 与性能纪律）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`games/*/src` 无 `import 'cc'`，未改动 `packages/framework/src/core/**`
- [ ] L4/L5：未使用 `Math.random()`；快照复用同一引用（`K-245`）且只读
- [ ] 热路径零新增每帧对象/数组分配，无遗留调试日志

## 3. 测试覆盖、基准证据与自动化门禁
- [ ] `grid.version` 写递增/失败不递增、快照缓存命中/失效、单遍箭头三态优先级（含「带内挡路豆 + 屏外空格」）与 mock 兼容均已实测断言
- [ ] 已附 `bench-beads-phase0.mjs --json` 与 `pnpm run bench:beads:ux03 -- --json` 前后对照表（`[N]` 口径，`[R]` 标留白）
- [ ] `idle.snapshot p50` 实测下降 ≥ 50%，`cameraNav.snapshot p50` 实测下降 ≥ 40%
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`snapshot-shards`、`board-camera`、`ui-golden` 15/15）全绿
- [ ] `pnpm run verify` 全量门禁通过（零 FAIL）

## 4. 镜像同步
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（3 份对应镜像已同步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1396` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1396` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
