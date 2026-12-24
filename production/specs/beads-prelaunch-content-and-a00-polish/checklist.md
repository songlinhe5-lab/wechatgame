# Checklist: 一期上线前内容品控、重名合规与 A00 首章顺滑

> 关联：`production/specs/beads-prelaunch-content-and-a00-polish/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1417`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带 `WXG-T-1416` 或并发改动）
- [ ] 未手改 `levels-data.ts`（由 `sync-levels-data.mjs --game=beads` 生成）
- [ ] 未改 `systems-index.md §3` 冻结常量数值
- [ ] 未触碰 `spec.md §5` Out of Scope

## 2. 工程红线与关卡守恒（L1–L5）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] `L00088` 仍为 37×37、总豆数 `359`、6 色、`'3'` 色恰好 `20` 颗，无十字架外轮廓且可解
- [ ] 全 23 章每章内 9 关名唯一；207 关名零命中 `魔法|教堂|十字架`
- [ ] A00 顺序为 `L00001,L00002,L00004,L00003,L00005,L00006,L00007,L00008,L00009`（档位 `[0,0,0,1,1,1,1,1,1]`）

## 3. 测试覆盖与自动化门禁
- [ ] `level-content-quality.test.ts` 已新增并全绿
- [ ] `pnpm run levels:check`、`pnpm run check:frozen-values`、`pnpm run typecheck` 通过
- [ ] `ui-golden` 15/15、`bead-style-seal` 12/12 零漂移
- [ ] `pnpm run verify` 全量门禁通过（记录 PASS / WARN / SKIP / FAIL 实测值）

## 4. 框架镜像
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过（`levels-data.ts` 镜像同步）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1417` 完成状态
- [ ] `pnpm run kb:sync -- --task=WXG-T-1417` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
