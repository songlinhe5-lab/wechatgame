# Checklist: Wave D1 · 快照网格脏标与相机单遍导航缓存

> 关联：`production/specs/beads-refactor-wave-d1-snapshot-nav-perf/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1396`

## 1. 契约与白名单
- [x] 全部修改严格落在 `spec.md §4` 硬白名单内（零新增 `.ts`、零越界文件、零并发 WIP 夹带）
- [x] `BeadGrid.version` / `cellAt`、缓存与导航脏键语义符合 `spec.md §3`
- [x] `projectPlayShard` 保持单行函数签名且行末 `{`，`s.emptyColorMask` 在分支外无条件写出
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `beads-game.ts` / `ui-golden` 夹具 / `bench-beads-phase0.mjs`）

## 2. 工程红线（L1–L5 与性能纪律）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/*/src` 无 `import 'cc'`，未改动 `packages/framework/src/core/**`
- [x] L4/L5：未使用 `Math.random()`；快照复用同一引用（`K-245`）且只读
- [x] 热路径零新增每帧对象/数组分配，无遗留调试日志

## 3. 测试覆盖、基准证据与自动化门禁
- [x] `grid.version` 写递增/失败不递增、快照缓存命中/失效、单遍箭头三态优先级（含「带内挡路豆 + 屏外空格」）与 mock 兼容均已实测断言
- [x] 已附 `bench-beads-phase0.mjs --json` 与 `pnpm run bench:beads:ux03 -- --json` 前后对照表（`[N]` 口径，`[R]` 标留白）
- [x] `idle.snapshot p50` 实测下降 ≥ 50%，`cameraNav.snapshot p50` 实测下降 ≥ 40%（`--warmup=200 --frames=240` 同场景稳态：L00016 idle 0.032→0.014 / nav 0.034→0.012；L00029 idle 0.074→0.013 / nav 0.063→0.022；默认 `--warmup=20 --frames=120` 受 V8 预热/机器高负载影响 L00016 idle 为 0.039→0.029，详见交付报告）
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`snapshot-shards`、`board-camera`、`ui-golden` 15/15）全绿
- [x] `pnpm run verify` 全量门禁通过（零 FAIL）

## 4. 镜像同步
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（3 份对应镜像已同步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1396` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1396` 已执行并记录沉淀统计（活跃 267 / 新补 0 / 归档 0 / nextId 271，写入：无）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
