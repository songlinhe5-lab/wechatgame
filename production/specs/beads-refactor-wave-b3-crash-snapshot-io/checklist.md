# Checklist: Wave B3 — `crash-snapshot-io.ts` 消除临时 `new BeadGrid` 与 Tray 直写

> 关联：`production/specs/beads-refactor-wave-b3-crash-snapshot-io/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1374`

## 1. 契约与白名单
- [ ] 全部修改文件严格落在 `spec.md §4` 白名单内（3 源码 + 3 镜像 + `in-level-snapshot.test.ts` + `tasks.md`/`checklist.md`）
- [ ] 未触碰、未暂存、未回滚并发脏件 `games/beads/package.json`（`K-045` / `K-224`）
- [ ] 未触碰 `beads-game.ts`、`save-schema.ts`、快照 `version: 1` 格式

## 2. 工程红线
- [ ] L1–L5：零 `.meta` 变动、零 `cc`/DOM/`Math.random()`
- [ ] `crash-snapshot-io.ts` 已不含 `new BeadGrid(`、`slot.state =`、`slot.colorIdx =`
- [ ] `restoreSlots` 完整处理扩容（12/24/48）、短快照尾槽清零、原 `selected` 清零与 `colorIdx <= 0` 降级

## 3. 测试覆盖与自动化门禁
- [ ] `tests/in-level-snapshot.test.ts` 覆盖正常/空盘/短快照/非法色号/超 48 槽及源码静态门
- [ ] `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run framework:sync:check` 通过
- [ ] 定向 `vitest` 全绿：`in-level-snapshot`、`save-schema`、`ui-golden`（15/15 零漂移）
- [ ] `pnpm run verify` 全量门禁通过

## 4. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1374` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1374` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（先 `git fetch origin`，禁 `--no-verify` / 强推），完成 `git ls-remote` + `git reflog show origin/develop` 取证（`K-142` / `K-265`）
