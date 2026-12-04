# Checklist: TODO-UX-03 · 32×32~48×48 大盘渲染耗时基线、热路径零分配收口与金样零漂移

> 关联：`production/specs/beads-ux-03-render-perf-baseline/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1162`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰并发脏文件 `games/beads/package.json` 及两枚未跟踪 `.ts.meta`）
- [x] H1 / H2 / H3 实现与 `spec.md §3.1` 逐字段对齐（`beadDraft` 与 `trayBeadDraft` 全部可选字段逐帧显式复位，无跨格串漏）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（未改 `packages/framework/**`、未改任何金样/封箱夹具、未改 `systems-index.md §3`）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`games/beads/src/**` 无 `import 'cc'`
- [x] L4/L5：基准脚本与新增测试均未使用 `Math.random()`；`drawPlayPage` / `buildRenderModel` 保持只读、不持有游戏状态
- [x] 性能与数据驱动：`drawGrid` / `drawTray` 槽循环内无 per-cell / per-slot 对象字面量分配；色值与常量均从 `palette.ts` / `tuning.ts` 导入

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/ux03-render-baseline.test.ts` 覆盖 `spec.md §6` S1–S6（含混合紧邻格零泄漏与带前置定位腿的静态守卫，未写墙钟阈值，未削弱既有断言）
- [x] `pnpm run bench:beads:ux03` 独立复跑通过，优化前（Base `78c39be1`）vs 优化后对照数据已如实落盘 `production/qa/beads/ux03-large-board-perf-baseline.md`（远低于 8,000 tok B 门）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run ctx:build && pnpm run ctx:check` 通过
- [x] 定向 `vitest`（`ux03-render-baseline`、`ui-golden`、`bead-style-seal`、`play-page`、`flight-fx`、`flow-audit-regressions`）及 `beads` 全量 `vitest` 全绿
- [x] `pnpm run verify` 全量门禁通过（PASS 25｜FAIL 0｜SKIP 1=`check:size` 存量自报，非本单引入，K-243）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 同步 `games/beads/cocos/assets/scripts/game/view/play-page.ts`，且 `pnpm run framework:sync:check` 与 `pnpm run cocos:check` 通过
- [x] `ui-golden.test.ts` 13 态与 `bead-style-seal.test.ts` S3 四腿零修改夹具直接全绿（逐字节零漂移）

## 5. 收尾闭环（盲审 PASS 后由盲审端执行）
- [x] `production/TASKS.md`、`production/TASKS-DETAIL.md` 已回填 `WXG-T-1162` 完成状态与实测摘要
- [x] `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md` 已勾选 `[x] TODO-UX-03` 并附落地摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1162` 已执行并记录沉淀统计
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/develop` 取证
