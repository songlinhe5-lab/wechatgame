# Checklist: 对话框统一样式模版 · 包 1A（DialogTemplate 纯工程落码）

> 关联：`production/specs/beads-dialog-template-kit/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1217`

## 1. 契约与白名单
- [x] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改，未触碰 `dev/harness/**`、`tools/scripts/**` 及工作树 3 个预存脏件 `themes.meta` / `information.json` / `games/beads/package.json`）〔施工时工作树实际仅 `games/beads/package.json` 一件预存脏，未触碰〕
- [x] 导出类型、函数签名、常量（`DIALOG_PRESETS`、`DIALOG_BUTTON_ROW`、`DIALOG_SCRIM`、`DIALOG_MOTION`、`computeDialogLayout`、`sampleDialogMotion`、`dialogFrameGeometry`、`hitTestDialogTemplate`、`dialogRouteScrim`、`drawDialogTemplate` 等）与 `spec.md §3` 完全一致
- [x] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（17 个现有弹窗零改动、`§3` 零改动、`packages/framework` 零改动、无新贴图入库）
- [x] 无循环依赖：`config/tuning/dialog.ts` → `view/dialog-shell.ts` → `view/dialog-template.ts` 单向无环

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [x] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [x] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src/**` 无 `import 'cc'` / DOM / `wx` / `window` / `document`
- [x] L4/L5：未使用 `Math.random()`；`drawDialogTemplate` / `computeDialogLayout` / `hitTestDialogTemplate` 只读不持游戏状态
- [x] 性能与数据驱动：`drawDialogTemplate`、`computeDialogLayout`（缓存命中）、`sampleDialogMotion`（`open` 或传 `out`）、`hitTestDialogTemplate` 热路径零堆分配；无裸 hex / 裸 `rgba()`（守 `§20-2`）；`view/dialog-template.ts` 无 `phase ===` 命名（守 `§20-3`）；`clip`/`unclip` 与 `setAlpha`/`resetAlpha` 经 `try/finally` 严格配对

## 3. 测试覆盖与自动化门禁
- [x] `games/beads/tests/dialog-template.test.ts` 完整断言 `spec.md §6` Scenario 1–6（未削弱既有断言）〔32 例（一轮 28 + 二轮返工 T-Fix-01/02 +4）；变异自证 M1 = `closing` 分支 `u = 1 − t` 改 `u = t` ⇒ Scenario 3 必红 1 例，还原复绿〕
- [x] `pnpm run typecheck` 通过
- [x] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [x] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [x] 定向 `vitest`（`dialog-template` / `dialog-shell` / `ui-root` / `modal-frame` / `modal-scrim-layer` / `dialog-center` / `ui-golden`）全绿（无跳过/假绿）〔102/102，二次盲审复跑确认〕
- [x] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）〔PASS 26｜WARN 0｜SKIP 0｜FAIL 0，二次盲审复跑确认〕

## 4. 视觉 / 金样本 / 镜像
- [x] `ui-golden.test.ts` 13/13 零漂移，且 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 零改动
- [x] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过

## 5. 收尾闭环（盲审 PASS 后执行）
- [x] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1217` 完成状态与实测摘要（二次盲审 PASS 零 P0/P1/P2，解锁包 1B `WXG-T-1218` Track 2）
- [x] `pnpm run kb:sync -- --task=WXG-T-1217` 已执行并记录沉淀统计（新增 0 / 修改 0 / 激活 0 / 归档 0，活跃 253，nextId 257）
- [x] 已 `commit` + `push`（禁 `--no-verify` / 强推，⛔ 不夹带工作树预存脏件），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
