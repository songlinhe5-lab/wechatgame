# Checklist: Wave B2a — `board-tap-router.ts::tryDirectFill` 点击热路径零分配

> 关联：`production/specs/beads-refactor-wave-b2a-board-tap-alloc/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1373`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（`board-tap-router.ts` + 镜像 + `board-tap-router.test.ts` + `tasks.md`/`checklist.md`）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 `beads-game.ts`、`systems/placement.ts`、`BoardTapRouterHost` 契约

## 2. 工程红线与并发/别名安全
- [x] L1–L5：零 `.meta` 变动、零 `cc`/DOM/`Math.random()`、逻辑行为逐枝等价
- [x] `_aliveBuf` 与 `_remainOrderBuf` 为独立数组实例；先取 `ar/ac/color` 再写 `_nextAnchor`
- [x] `tryDirectFill` 内已消除 `L252 .filter(`、`L267 [{ row, col }]`、`L330 .slice(used)` 三处分配

## 3. 测试覆盖与自动化门禁
- [x] `tests/board-tap-router.test.ts` 真实断言了完整直填、连续两次部分直填复用同引用无别名污染、失活清锚、错色空格拒消费与源码静态门
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check` 通过（另 `pnpm run check:es5spread` 通过）
- [x] 定向 `vitest` 全绿：`board-tap-router`(8) + `tray-batch-fill`(9) + `ui-golden`(15/15 零漂移) = 32/32
- [x] `pnpm run bench:beads:ux03 -- --json` 通过（exit 0，24 组 view/logic 读数，零回退）
- [x] `pnpm run verify` 全量门禁通过 —— 一轮盲审非沙箱整合复验（B1+B2a+B3+B5+B6）：**PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（已消除执行端遇到的并发 B1 瞬态红）。

## 4. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1373` 完成状态与实测摘要
- [x] `pnpm run kb:sync -- --task=WXG-T-1373` 已执行并记录沉淀统计（活跃 267 / 归档 0 / 新补号 0 / nextId 271）
- [x] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
