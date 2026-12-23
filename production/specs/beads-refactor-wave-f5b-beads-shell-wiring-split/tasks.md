# Tasks: Wave F5b · `game/beads-shell.ts` 构造装配与视图数据切片

> 关联 Spec：`production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/spec.md` ｜ Task ID：`WXG-T-1409`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`、`K-183`、`K-243`。可分段读 `beads-shell.ts` 的 L304–485 与 L541–1022。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；`_viewData` 与构造装配必须一起迁出，否则宿主退不出拆分候选；`_bindPlayRoutes()` 与 §3.2 静态门字符串必须留在 `beads-shell.ts`；构造内唯一一处 `as unknown as`；子片零同级 runtime 互引、零反引宿主、直连 tuning 子件、禁手造或暂存 `.meta`。禁改既有 7 协调器、禁触碰 `beads-game*`（F4c/F5a）。白名单外存量/环境红只报不修（K-243）。抽取前先 `git fetch` 对远端（K-183）。
4. ⚠️ 本批 4 包并行共享同一工作树（K-045）：只用 `git add <精确文件>`，**提交前立即核 `git diff --cached --stat`**，发现他单文件先 `git restore --staged` 再提交；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 10 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 迁出视图数据与构造装配并瘦身宿主
  - [x] SubTask 1.1: 新建 `view-data.ts`（≤240L / ≤3,800 tok）
    - **目标文件**：`games/beads/src/game/beads-shell/view-data.ts`
    - **具体改法**：原样搬迁 `_viewData` 字面量；导出类型与 `createBeadsShellViewData()`；宿主改为一次调用。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建 `play-wiring.ts` 与 `coordinator-wiring.ts`
    - **目标文件**：`games/beads/src/game/beads-shell/play-wiring.ts`、`games/beads/src/game/beads-shell/coordinator-wiring.ts`
    - **具体改法**：按 spec §3.1 搬迁；窄接口；不包含 `PhaseRouteBinder` / `buildMetaView(` / `renderPlayPage(this.play, b)` / `applySettingsAction(`。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 瘦身 `beads-shell.ts` 至 ≤899L / ≤15,000 tok
    - **目标文件**：`games/beads/src/game/beads-shell.ts`
    - **具体改法**：宿主保留选项落字段、一处类型擦除、字段赋值、`_bindPlayRoutes()`（含静态门字符串）与 `btn.slot` / `_uiRoot.draw`；补模块地图；`pnpm run framework:sync`。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck && grep -c "renderPlayPage(this.play, b)" games/beads/src/game/beads-shell.ts`

- [x] Task 2: 零改测试回归与全量门禁
  - [x] SubTask 2.1: 跑定向 10 套件与 `pnpm run verify`，确认宿主退出 `check:split-candidates`，勾选 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f5b-beads-shell-wiring-split/checklist.md`
    - **具体改法**：记录宿主与子片实测行数/tok；提交前核 `git diff --cached --stat`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/bead-style-settings.test.ts tests/meta-menu-wall.test.ts tests/game-view-decoupling.test.ts tests/save-schema.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/play-page.test.ts tests/pause-settings.test.ts tests/progressive-unlock.test.ts tests/stamps-and-daily-prep.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1、1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
