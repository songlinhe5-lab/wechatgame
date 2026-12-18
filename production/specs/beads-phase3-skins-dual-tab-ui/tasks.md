# Tasks: Beads Phase 3 Skins Dual-Tab & Pager UI (`P3-B1`)

> 关联 Spec：`production/specs/beads-phase3-skins-dual-tab-ui/spec.md` ｜ Task ID：`WXG-T-1331`（收编 `WXG-T-1234` UI 段）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase3-skins-dual-tab-ui/`：
1. 完整阅读 `production/specs/beads-phase3-skins-dual-tab-ui/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-035` / `K-045` / `K-051` / `K-186` / `K-253` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止在 `games/beads/src/` 新建 `.ts`、严禁触碰 `tuning/menu.ts` / `meta-save-schema.ts` / `meta-state.ts` / `cloud-sync.ts` 与 `ui-golden` 夹具）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest（含 `skins-dual-tab`、`dialog-content-menu`、`skin-system`、`beads-shell`、`ui-golden`）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 新增双页签/分页绘制原语与装扮馆分页几何、类型契约
  - [ ] SubTask 1.1: 在 `wood-controls.ts` 新增 `drawWoodDualTabs` 与 `drawWoodPager`
    - **目标文件**：`games/beads/src/view/wood-controls.ts`
    - **具体改法**：按 `spec.md §3.1` 导出纯绘制零分配函数 `drawWoodDualTabs` 与 `drawWoodPager`；全坐标/字号经 `frame*` 换算（K-186），零裸 hex，色值全部取自 `WOOD_CONTROL_INK`
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: 扩展 `skins-geometry.ts` 分页几何与 `meta-types.ts` 契约
    - **目标文件**：`games/beads/src/view/skins-geometry.ts`、`games/beads/src/view/meta-types.ts`
    - **具体改法**：按 `spec.md §3.2` 导出 `SKINS_PAGE_SIZE`、`skinsTotalPages`、`skinsTabBoxes`、`skinCardBoxesFor`、`skinsPagerBoxes`（保留 `skinCardBoxes` 兼容委托）；按 `spec.md §3.3` 在 `meta-types.ts` 追加 `MetaViewData.skinsTab?`/`skinsPage?`、`SkinConfirmMode` `'buy-mat'` 与 4 个 `MetaAction`
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 2: 升级装扮馆视图绘制、布局热区与确认弹窗分流
  - [ ] SubTask 2.1: 升级 `skins-content.ts` 绘制双页签、台面垫色板卡与 `'buy-mat'` 确认页
    - **目标文件**：`games/beads/src/view/skins-content.ts`
    - **具体改法**：按 `spec.md §3.4` 导出 `setTableMatOwnedResolver`；`drawSkinsPage` 绘制双页签、当页珠面卡或低饱和台面垫托盘色板卡（零裸 hex）、总页数 > 1 时绘分页器；`drawSkinConfirmPage` 支持 `data.skinsTab === 'table-mat'` 及 `'buy-mat'` 2 钮确认框
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-content-menu.test.ts`
  - [ ] SubTask 2.2: 升级 `meta-layout.ts` 与 `meta-view.ts`（画/撞同源）
    - **目标文件**：`games/beads/src/view/meta-layout.ts`、`games/beads/src/view/meta-view.ts`
    - **具体改法**：按 `spec.md §3.4` 扩展 `SKIN_CONFIRM_MODE` 与 `SKIN_CONFIRM_MODE_INDEX` 含 `'buy-mat'`；`skinsLayout(tab, page)` 生成页签/当页卡（全局 `slot`）/翻页热区；`metaLayout`/`hitTestMeta` 末参追加可选 `skinsTab`/`skinsPage` 并在 `meta-view.ts` 透传
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/meta-view.test.ts tests/dialog-content-menu.test.ts`

- [ ] Task 3: 接通 `BeadsShell` 装扮馆双页签、翻页与台面垫买断穿戴
  - [ ] SubTask 3.1: 经 `ui/meta-binding.ts` 桥接并在 `beads-shell.ts` 完成壳层交互接线与状态重置
    - **目标文件**：`games/beads/src/ui/meta-binding.ts`、`games/beads/src/game/beads-shell.ts`
    - **具体改法**：先在 `ui/meta-binding.ts` 桥接导出 `setTableMatOwnedResolver`（自 `../view/skins-content.js`）与 `skinsTotalPages`（自 `../view/skins-geometry.js`）以守 `check:arch` `L6-direction`；再按 `spec.md §3.5` 在 `beads-shell.ts` 经 `../ui/meta-binding.js` 引入并注入 `setTableMatOwnedResolver(ownsSkin)`，维护 `_skinsTab` / `_skinsPage` 并投影到 `_viewData`，实现 `open-skins` 复位、`skins-tab-*` 切页签归零、`skins-page-*` 钳位翻页、`skin-tap` / `skin-confirm-ok` 台面垫分支（`buySkin` + `wearSkin`）及 `hitTestMeta` 透传
    - **验证命令**：`pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/dialog-content-menu.test.ts`

- [ ] Task 4: 编写回归测试、同步 Cocos 镜像与全仓门禁自验
  - [ ] SubTask 4.1: 新建 `tests/skins-dual-tab.test.ts` 并随迁 `beads-shell.test.ts` 首卡几何断言
    - **目标文件**：`games/beads/tests/skins-dual-tab.test.ts`、`games/beads/tests/beads-shell.test.ts`（仅第 603–606 行）
    - **具体改法**：仅在 `beads-shell.test.ts` 第 603–606 行将装扮馆首卡几何断言随迁为 `y = 665`、顶缘 `905` 并更新注释为页签下卡区（不得改削其他断言）；在 `tests/skins-dual-tab.test.ts` 覆盖正常切换/翻页/台面垫买断穿戴、边界页码钳位/无第 4 槽幽灵/无试用钮幽灵/重开复位、异常余额不足返 `false`/已穿戴零弹窗，以及页签/台面垫卡色值零裸 hex 与 K-186 缩放校验
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-dual-tab.test.ts tests/dialog-content-menu.test.ts tests/skin-system.test.ts tests/meta-state.test.ts tests/beads-shell.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 4.2: 镜像同步与全仓门禁校验
    - **目标文件**：`production/specs/beads-phase3-skins-dual-tab-ui/checklist.md`
    - **具体改法**：执行 `pnpm run framework:sync`、`pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run check:frozen-values && pnpm run verify`，确认 `ui-golden` 13/13 零漂移并勾选 `checklist.md`
    - **验证命令**：`pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
