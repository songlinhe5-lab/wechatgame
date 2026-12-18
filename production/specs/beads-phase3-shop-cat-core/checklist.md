# Checklist: Beads Phase 3 Shop Cat Core (`P3-C2`)

> 关联：`production/specs/beads-phase3-shop-cat-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1332`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（零触碰 `src/view/**`、`beads-shell.ts`、`systems-index.md §3`）
- [ ] 未在 `games/beads/src/` 下新建任何 `.ts` 文件（避免 `.ts.meta` 债）
- [ ] `META_SAVE_VERSION` 保持 `3` 不变，4 个新字段在 `normalizeBeadsMeta` 对老档兼容降级
- [ ] `ShopCatController.project()` 输出严格匹配 `P3-C1` 冻结的 `ShopCatViewData`
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [ ] L4/L5：未使用 `Math.random()`（全部走注入 `rng`）；`ShopCatController.project()` 复用实例缓冲槽零新分配；对局/暂停态 `visible === false`

## 3. 测试覆盖与自动化门禁
- [ ] `tests/shop-cat-core.test.ts` 真实断言 `spec.md §6` 正常、边界、异常与 CRDT 云合并三段场景（未削弱既有断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`shop-cat-core` / `meta-state` / `cloud-sync` / `beads-shell` / `ui-golden`）全绿
- [ ] `pnpm run test` 全仓全绿 & `pnpm run verify` 除并行轨 A 待接线孤儿外实质全过

## 4. 视觉 / 金样本 / 框架镜像
- [ ] `ui-golden` 13/13 零漂移（纯逻辑与存档批零视觉变动）
- [ ] `pnpm run framework:sync` 与 `pnpm run framework:sync:check` 通过（无 `.meta` 改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1332` 完成状态与实测摘要（并解锁 `P3-C3` / `P3-B2`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1332` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
