# Tasks: Wave F3a · `view/meta-layout.ts` 按锚定菜单与二级弹窗切片

> 关联 Spec：`production/specs/beads-refactor-wave-f3a-meta-layout-split/spec.md` ｜ Task ID：`WXG-T-1402`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f3a-meta-layout-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f3a-meta-layout-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；`signinLayout`（含 `signinCellLayout(`）必须留在 `meta-layout.ts`；2 个新子片须 ≤450L/≤6,500 tok、直连 `../../config/tuning/<subfile>.js`（禁新增 barrel 导入）、零同级互引、零反引宿主、禁手造 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通对应验证命令后再勾选 `[x]`；收尾跑定向 10 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [ ] Task 1: 拆出 2 个正交子模块并瘦身 `meta-layout.ts`
  - [ ] SubTask 1.1: 新建 `games/beads/src/view/meta-layout/menu-anchored.ts`（≤320L），迁出锚定菜单几何与 `menuLayoutAnchored`
    - **目标文件**：`games/beads/src/view/meta-layout/menu-anchored.ts`
    - **具体改法**：自含 1 行 `mkBox` 避免依赖宿主；直连 `../../config/tuning/<subfile>.js`；零裸 hex / L3 / L4。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: 新建 `games/beads/src/view/meta-layout/secondary-overlays.ts`（≤380L），迁出缓存键计算与二级/确认/展厅/每日/公告布局函数
    - **目标文件**：`games/beads/src/view/meta-layout/secondary-overlays.ts`
    - **具体改法**：`levelDetailLayout(band)` 经参数接收 `DetailBand`，零反引宿主、零同级互引、直连 `../../config/tuning/<subfile>.js`；保留 `LAYOUT_KEY_SPAN` 与 `layoutCacheKey` 数值逐位不变。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.3: 瘦身 `games/beads/src/view/meta-layout.ts` 至 ≤500L / ≤7,000 tok，显式重导出全集兼容符号并将 `signinLayout` 留在宿主
    - **目标文件**：`games/beads/src/view/meta-layout.ts`
    - **具体改法**：核对 `signinCellLayout(` 仍在 `meta-layout.ts` 内；保留全部 19 项既有导出符号。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [ ] Task 2: 零改测试回归与全量门禁
  - [ ] SubTask 2.1: 运行 10 个定向套件与 `pnpm run verify`，确认 `meta-layout.ts` 退出 `check:split-candidates`、`ui-golden` 15/15 零漂移，更新 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f3a-meta-layout-split/checklist.md`
    - **具体改法**：提交前核 `git diff --cached --stat`（确认零测试文件被修改、`K-045`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/signin-content.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/menu-anchors.test.ts tests/meta-level-detail.test.ts tests/arc-level-select-page.test.ts tests/dialog-center.test.ts tests/cat-stamps-prep-ui.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/architecture-features.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1, 1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
