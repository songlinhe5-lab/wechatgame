# Checklist: Beads Phase 3 Skins Dual-Tab & Pager UI (`P3-B1`)

> 关联：`production/specs/beads-phase3-skins-dual-tab-ui/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1331`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（含规划端追认的 `ui/meta-binding.ts` L6 桥接导出与 `beads-shell.test.ts:605-606` 几何随迁；零触碰 `tuning/menu.ts`、`meta-save-schema.ts`、`meta-state.ts`、`cloud-sync.ts`）
- [x] 未在 `games/beads/src/` 下新建任何 `.ts` 文件（避免 `.ts.meta` 债）
- [x] `drawWoodDualTabs` / `drawWoodPager` / 台面垫托盘卡零裸 hex，全部坐标/字号走 `frame*`（K-186）
- [x] `SKIN_CONFIRM_MODE` 与 `drawSkinConfirmPage` 同源支持 `'buy-mat'`（2 钮，零试用钮幽灵热区）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无 `cc`/DOM/`wx`/`window`/`document`，`games/*/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`skins-content.ts` 保持只读，热路径零临时集合/对象分配

## 3. 测试覆盖与自动化门禁
- [x] `tests/skins-dual-tab.test.ts` 真实断言 `spec.md §6` 正常、边界、异常三段场景（未削弱既有断言）
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`skins-dual-tab` / `dialog-content-menu` / `skin-system` / `meta-state` / `beads-shell` / `ui-golden`）全绿
- [x] `pnpm run test` 全仓全绿 & `pnpm run verify` 除并行轨 A 待接线孤儿外实质全过（`verify` 26/27 通过；仅 `check:assets` 报 14 项并行轨孤儿资产，与本包白名单文件无关）

## 4. 视觉 / 金样本 / 框架镜像
- [x] `ui-golden` 13/13 零漂移（未改动主菜单与对局既有金样本状态）
- [x] `pnpm run framework:sync` 与 `pnpm run framework:sync:check` 通过（无 `.meta` 改动）

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1331` 完成状态与实测摘要（并解锁 `P3-B2`）
- [ ] `pnpm run kb:sync -- --task=WXG-T-1331` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
