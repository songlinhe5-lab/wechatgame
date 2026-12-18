# Checklist: Beads Phase 3 Craft Bead Styles & Full Shell Assembly (`P3-C4`)

> 关联：`production/specs/beads-phase3-final-assembly/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1335`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零新增 `games/beads/src/*.ts`、零触碰 `packages/framework/src/**` 与 `systems-index.md §3`）；例外：全量 test 剩 5 个白名单外滞后测试（bead-style-pool / shop-cat-core / bead-style-settings / ui-input-timing / p3-pressed-shelf 共 11 红）经用户裁定**授权扩单随迁**（仅计数/选择器/滚量锚/钉值登记，⛔ 不削弱断言语义），含其门禁脚本 `tools/scripts/check-bead-style-pool.mjs` 的 FACET_OVERLAP_REGISTER 补 4 款实算钉值（119px，facet-4 层集副本逐 texel 同构）
- [x] 4 款匠艺珠面 ID / 标签 / 价目（600/800/1000/1200）、音振弹性表、设置页 `'cycle-cat-style'` 与主菜单 `'cat-pet'` 严格对齐 `spec.md §3`
- [x] 严守 Q1–Q3=甲口径，未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`（8 张新 mask 暂留 `path` 不伪造 `uuid`）
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`（`ShopCatController` 走 `services.rng`）；热路径零动态对象分配
- [x] `daily-prep-swap` 必验 `isPlacementAdUsable && canSwapTaskAd && !task.completed && !task.claimed`，`_hitMetaGated` 同步透传 `prepSwapMask`

## 3. 测试覆盖与自动化门禁
- [x] `tests/phase3-final-assembly.test.ts`（10/10 绿）与随迁既有测试真实覆盖正常/边界/异常态，未削弱既有断言
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] `pnpm run check:assets` 通过：**92/92 零孤儿、零断链、零死登记**
- [x] 全仓 `pnpm run test`（beads 3067 通过 + 7 skipped / framework 798 / breakout 239 全绿）与 `pnpm run verify` **PASS 27 ｜ WARN 0 ｜ SKIP 0 ｜ FAIL 0**（装置自测 19/19；frozen-values 的 §3 非原子值/文档值不可解析为脚本既有 SKIP 口径，如实登记非本包新增）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已先在 `docs/architecture/ui-architecture-beads.md §12` 登记 `WXG-T-1335` 视觉变更，并经官方 `tests/ui-golden-capture.ts` 重抓金样本（两遍确定性 PASS；仅 `signin` 1 态更新 `8310aae7→031890e2`、`total 2762→2768`，其余 10 态 sha 逐字节零漂移，`ui-golden` 13/13 全绿，⛔ 未手改 sha）
- [x] `pnpm run framework:sync`（写入 13 / 未变 286 / 删除 0）与 `pnpm run framework:sync:check` 通过（无 `.meta` 变动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1335` 完成状态与实测摘要（同步阶段 3 计划书总收口）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1335` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
