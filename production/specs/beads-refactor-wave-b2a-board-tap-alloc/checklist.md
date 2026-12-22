# Checklist: Wave B2a — `board-tap-router.ts::tryDirectFill` 点击热路径零分配

> 关联：`production/specs/beads-refactor-wave-b2a-board-tap-alloc/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1373`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（`board-tap-router.ts` + 镜像 + `board-tap-router.test.ts` + `tasks.md`/`checklist.md`）
- [ ] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [ ] 未触碰 `beads-game.ts`、`systems/placement.ts`、`BoardTapRouterHost` 契约

## 2. 工程红线与并发/别名安全
- [ ] L1–L5：零 `.meta` 变动、零 `cc`/DOM/`Math.random()`、逻辑行为逐枝等价
- [ ] `_aliveBuf` 与 `_remainOrderBuf` 为独立数组实例；先取 `ar/ac/color` 再写 `_nextAnchor`
- [ ] `tryDirectFill` 内已消除 `L252 .filter(`、`L267 [{ row, col }]`、`L330 .slice(used)` 三处分配

## 3. 测试覆盖与自动化门禁
- [ ] `tests/board-tap-router.test.ts` 真实断言了完整直填、连续两次部分直填复用同引用无别名污染、失活清锚、错色空格拒消费与源码静态门
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check` 通过
- [ ] 定向 `vitest` 全绿：`board-tap-router`、`tray-batch-fill`、`ui-golden`（15/15 零漂移）
- [ ] `pnpm run bench:beads:ux03 -- --json` 通过（零回退）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1373` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1373` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
