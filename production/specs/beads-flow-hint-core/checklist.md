# Checklist: 拼豆心流提示核心（WXG-T-1205）

> 关联：`production/specs/beads-flow-hint-core/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1205`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰工作树存量 `themes.meta` / `package.json`——后者为接包前存量 `M`，K-243 只报不碰）
- [x] 导出类型、函数签名、常量值与 `spec.md §3` 完全一致（含 `LocateTarget`、`pickActiveLocateTarget`、`pickBestNextHint`、`focusCell`、`locatePulse*`）
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（`play-page.ts`、`systems-index.md`、`save-schema.ts`、`wxg-t-298-ui-golden.json` 零改动）

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 无改动，`games/beads/src` 无 `import 'cc'`
- [x] L4/L5：未使用 `Math.random()`；`buildRenderModel()` 只读、视图层不持有状态
- [x] 热路径零分配：`decideSmartAutoSelectAfterPlace`、`pickActiveLocateTarget`、`pickBestNextHint`、`_stepIdleHint`、`FeedbackFx.writeSnapshot` 无逐帧堆分配，无遗留 `console.log`，无裸魔法数字

## 3. 测试覆盖与自动化门禁
- [x] `flow-hint-core.test.ts` 覆盖 `spec.md §6` Scenario 1–7（含边界/空盘/越界色号与异常态，未削弱既有断言；17/17 全绿，含 T-Fix-01/02 回归用例）
- [x] `tests/snapshot-shards.test.ts` 与 `tests/ui-golden.test.ts`（13/13 逐字节零漂移）通过
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过（均含于 `verify` 26/26）
- [x] `pnpm run verify` 全量门禁通过（PASS 26｜WARN 0｜SKIP 0｜FAIL 0）

## 4. 视觉 / 金样本 / 框架镜像
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [x] 本单零视图改动，`wxg-t-298-ui-golden.json` 未被修改且对拍全绿

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1205` 完成状态与实测摘要（二轮盲审 PASS 零缺陷，施工 `7c146083` + 返工 `4789963f`）
- [x] `pnpm run kb:sync -- --task=WXG-T-1205` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0；活跃 249 / nextId 253）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
