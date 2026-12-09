# Checklist: 对话框统一样式模版 · 包 1（DialogTemplate 契约、动效、遮罩与 Harness 预览）

> 关联：`production/specs/beads-dialog-template-kit/spec.md` ｜ `tasks.md` ｜ Task ID：`WXG-T-1217`

## 1. 契约与白名单
- [ ] 全部新增与修改文件严格落在 `spec.md §4` 白名单内（无越界修改、未触碰/未暂存工作树 3 个预存脏件 `themes.meta` / `information.json` / `games/beads/package.json`）
- [ ] 导出类型、函数签名、常量（`DIALOG_PRESETS`、`DIALOG_BUTTON_ROW`、`DIALOG_SCRIM`、`DIALOG_MOTION`、`computeDialogLayout`、`sampleDialogMotion`、`dialogFrameGeometry`、`hitTestDialogTemplate`、`dialogRouteScrim`、`drawDialogTemplate` 等）与 `spec.md §3` 完全一致
- [ ] 未触碰 `spec.md §5` 列明的任何 Out of Scope 事项（17 个现有弹窗零改动、`§3` 零改动、`packages/framework` 零改动、无新贴图入库）
- [ ] 无循环依赖：`config/tuning/dialog.ts` → `view/dialog-shell.ts` → `view/dialog-template.ts` 单向无环

## 2. 工程红线（L1–L5 与微信小游戏性能）
- [ ] L1：未手工编辑任何 `.scene` / `.prefab` / `.meta`
- [ ] L2/L3：`packages/framework/src/core/**` 未改动，`games/beads/src/**` 无 `import 'cc'` / DOM / `wx` / `window` / `document`
- [ ] L4/L5：未使用 `Math.random()`；`drawDialogTemplate` / `computeDialogLayout` / `hitTestDialogTemplate` 无游戏状态持有，只读消费参数
- [ ] 性能与数据驱动：`drawDialogTemplate`、`computeDialogLayout`（缓存命中）、`sampleDialogMotion`（`open` 或传 `out`）、`hitTestDialogTemplate` 热路径零堆分配；无裸 hex / 裸 `rgba()`（守 `§20-2`）；`view/dialog-template.ts` 无 `phase ===` 命名（守 `§20-3`）；`clip`/`unclip` 与 `setAlpha`/`resetAlpha` 经 `try/finally` 严格配对

## 3. 测试覆盖与自动化门禁
- [ ] `games/beads/tests/dialog-template.test.ts` 完整断言 `spec.md §6` Scenario 1–6（含正常、边界、越界、异常安全、K-186 缩放同轴、位图腿/缺图腿、路由遮罩渐变，未削弱既有断言）
- [ ] `pnpm run typecheck` 通过
- [ ] `pnpm run check:arch` 与 `pnpm run check:es5spread` 通过
- [ ] `pnpm run check:frozen-values`、`pnpm run check:links`、`pnpm run check:tasks` 通过
- [ ] 定向 `vitest`（`dialog-template` / `dialog-shell` / `ui-root` / `modal-frame` / `modal-scrim-layer` / `dialog-center` / `ui-golden`）全绿（无跳过/假绿）
- [ ] `pnpm run verify` 全量门禁通过（`SKIP` 项已核实原因，不当作 `PASS`）

## 4. 视觉 / 金样本 / 镜像 / Harness 审阅截图
- [ ] `ui-golden.test.ts` 13/13 零漂移，且 `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json` 零改动
- [ ] 已执行 `pnpm run framework:sync` 且 `pnpm run framework:sync:check` 通过
- [ ] `node tools/scripts/serve-harness.mjs --build-only` 通过
- [ ] `node tools/scripts/capture-dialog-template-preview.mjs` 成功生成 9 张 750×1334 实图 PNG 至 gitignored `temp/dialog-template-preview/`（`tall-0` / `tall-2` / `medium-2` / `medium-3` / `short-380` / `short-404` / `short-404-framed` / `short-440-framed` / `short-404-light`），未入库，路径已回报用户审阅定稿短模版高度

## 5. 收尾闭环（盲审 PASS 后执行）
- [ ] `production/TASKS.md` 与 `production/TASKS-DETAIL.md` 已回填 `WXG-T-1217` 完成状态与实测摘要
- [ ] `pnpm run kb:sync -- --task=WXG-T-1217` 已执行并记录沉淀统计
- [ ] 已 `commit` + `push`（禁 `--no-verify` / 强推，⛔ 不夹带工作树预存脏件），并完成 `git ls-remote` + `git reflog show origin/<branch>` 取证
