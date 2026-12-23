# Checklist: Wave D3 · 解环器队列定长池零分配改造

> 关联：`production/specs/beads-refactor-wave-d3-solver-fx-pool/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1398`

## 1. 契约与白名单
- [x] 全部修改严格落在 `spec.md §4` 硬白名单内（零新增 `.ts`、零越界文件、零并发 WIP 夹带）
- [x] 公开类型与签名（`SolverFxQueue`/`SolverFxHost`/`recordSolverLand`/`SolverFxController`）零改动
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与性能纪律）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/*/src` 无 `import 'cc'`，未改动 `packages/framework/src/core/**`
- [x] L4/L5：未使用 `Math.random()`；`arm()` 内零 `new Array` / 零对象字面量分配
- [x] 保留 `paused` 冻结、`while` 追帧、`solved === 0` 原文 `console.warn` 与过关分流

## 3. 测试覆盖与自动化门禁
- [x] 已覆盖引用复用（`toBe`）、满→短残留尾槽/land* 全归 `-1`、`arm([])` 早退不破坏既有态
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`solver-vfx`、`powerup-upgrade-and-flow-aura`、`ui-golden` 15/15）全绿
- [x] 已附 `pnpm run bench:beads:ux03 -- --json` 对照数据
- [x] `pnpm run verify` 全量门禁通过（零 FAIL）—— 复跑：27 PASS / 1 WARN（`check:split-candidates` 观察项）/ 0 FAIL / 0 SKIP

## 4. 镜像同步
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（1 份对应镜像已同步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1398` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1398` 已执行并记录沉淀统计（活跃 267 / 归档 0 / nextId 271，本轮写入：无）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
