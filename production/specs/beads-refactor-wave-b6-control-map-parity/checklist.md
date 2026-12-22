# Checklist: Wave B6 — `ControlMap.hitUi` 两处热区门控/参数漂移修复

> 关联：`production/specs/beads-refactor-wave-b6-control-map-parity/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1376`

## 1. 契约与白名单
- [x] 全部修改文件严格落在 `spec.md §4` 白名单内（`control-map.ts` + `beads-game.ts` 1 行 + 2 自动同步镜像 + `flow-hint-ui.test.ts` + `tasks.md`/`checklist.md`）
- [x] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [x] 未触碰 `hud-router.ts`、`panel-router.ts`、`board-tap-router.ts`

## 2. 工程红线与契约
- [x] L1–L5：零 `.meta` 变动、零 `cc`/DOM/`Math.random()`、热区判断零额外分配
- [x] `control-map.ts:124` 与 `hud-router.ts:80` 同门；`control-map.ts:136` 与 `panel-router.ts:163` 同参
- [x] `beads-game.ts` 仅在 `new ControlMap` 处新增 1 行 `get showLocateHint()`

## 3. 测试覆盖与自动化门禁
- [x] `tests/flow-hint-ui.test.ts` 断言了 `showLocateHint` `false/true` 与 `paused` `assistAdUsable` `false/true` 双臂同门
- [x] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check` 通过
- [x] 定向 `vitest` 全绿：`flow-hint-ui`、`detail-pause-assist`、`powerup-bar-m2-ui-and-shell`、`ui-golden`（15/15 零漂移）
- [ ] `pnpm run verify` 全量门禁通过 —— ⚠️ 实测 26/27 PASS；唯一 FAIL 为 `test` 步骤中 `tools/scripts/calibrate-level-timing.test.mjs::parseActiveSlopes` 解析 `tuning/gameplay.ts` 失败（并发 B1 会话正在拆分该文件，属白名单外并发/存量红，按 K-243 只报不修）。本单相关读数：beads 214/214、framework 69/69、breakout 12/12、`selftest:fast` 19/19 全绿

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1376` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1376` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
