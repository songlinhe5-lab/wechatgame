# Checklist: 一期上线前动效与渲染热路径 P0/P1 修复

> 关联：`production/specs/beads-prelaunch-vfx-motion-fixes/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1416`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界、无夹带 `WXG-T-1417` 或并发改动）
- [ ] 未触碰 `packages/framework/src/contracts/**`、`contracts.lock.json`、`arch-baseline.json`
- [ ] `label-font-bucket.ts` 未进入框架 barrel，零 `cc`/DOM/`wx` 依赖
- [ ] 未触碰 `spec.md §5` Out of Scope（未引入外部动效 SDK、未改金样本夹具）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`；视图层不持有游戏状态
- [ ] 热路径零不必要分配且模块级复用槽均完整复位（守 `K-258`）；无新增无闸门 `console.log`

## 3. 测试覆盖与自动化门禁
- [ ] `label-font-bucket.test.ts` 与 `vfx-motion-prelaunch-fixes.test.ts` 已新增并全绿（含边界与 `reduceMotion`）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:contracts`、`pnpm run check:arch`、`pnpm run check:es5spread`、`pnpm run check:frozen-values` 通过
- [ ] `ui-golden` 15/15、`bead-style-seal` 12/12 零漂移
- [ ] `pnpm run verify` 全量门禁通过（记录 PASS / WARN / SKIP / FAIL 实测值）

## 4. 框架镜像与真机核验
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] `[R]` 真机复测留待 `RC-04` / `V4-07`（弹窗与连击飘字帧率、托盘落珠弹跳、4 匠艺珠面切换）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1416` 完成状态
- [ ] `pnpm run kb:sync -- --task=WXG-T-1416` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
