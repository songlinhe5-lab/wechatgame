# Tasks: Wave F3b · `view/skins-content.ts` 按装扮馆卡片与确认弹窗切片

> 关联 Spec：`production/specs/beads-refactor-wave-f3b-skins-content-split/spec.md` ｜ Task ID：`WXG-T-1403`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f3b-skins-content-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f3b-skins-content-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；4 个新子片须 ≤450L/≤6,000 tok、直连 `../../config/tuning/<subfile>.js`（禁新增 barrel 导入）、零同级 runtime 互引（仅允许 `import type`）、零反引 `../skins-content.js`、零裸 hex/L3/L4、禁手造或暂存 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 6 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [x] Task 1: 拆出 4 个正交子模块并瘦身 `skins-content.ts`
  - [x] SubTask 1.1: 新建 `powerup-cards.ts`（≤200L）与 `theme-cards.ts`（≤420L）
    - **目标文件**：`games/beads/src/view/skins-content/powerup-cards.ts`、`games/beads/src/view/skins-content/theme-cards.ts`
    - **具体改法**：逐字迁出道具升级卡与珠面/台面垫/光效主题卡片及 3 个 resolver；直连 `../../config/tuning/<subfile>.js`，零裸 hex。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建 `confirm-page.ts`（≤440L）与 `stamina-page.ts`（≤220L）
    - **目标文件**：`games/beads/src/view/skins-content/confirm-page.ts`、`games/beads/src/view/skins-content/stamina-page.ts`
    - **具体改法**：`confirm-page.ts` 经只读 `ConfirmPageDeps` 接收预览绘制函数（零同级 runtime 互引）；`stamina-page.ts` 内置局部 `setBtnSpec`；直连 `../../config/tuning/<subfile>.js`，零裸 hex。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 瘦身 `games/beads/src/view/skins-content.ts` 至 ≤320L / ≤4,000 tok
    - **目标文件**：`games/beads/src/view/skins-content.ts`
    - **具体改法**：保留 `SKINS_TITLE`、`drawSkinsContentLeg`、`drawSkinsPage`、模块级静态 `CONFIRM_DEPS` 表，显式重导出全部 11 项既有导出与已有 re-export（如 `SKIN_CARD_GRID`）。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [x] Task 2: 零改测试回归与全量门禁
  - [x] SubTask 2.1: 运行定向 6 套件与 `pnpm run verify`，确认 `skins-content.ts` 退出 `check:split-candidates`、`ui-golden` 15/15 零漂移，勾选 `checklist.md` §1–§4（留空 §5）
    - 执行注记（WXG-T-1403 施工端，K-051 复算）：定向 6 套件 132/132 全绿；`verify` 本单面 25 PASS / 1 WARN / 0 SKIP，
      另 2 红（`test` = `save-schema.test.ts §8-22` 静态臂、`check:board-seam` C2）经复算均系并发单
      WXG-T-1404（F4a `cloud-sync/` 拆分、F4b `bead-render/` 拆分）WIP 的字面量迁移重锚债，非本单文件；
      `skins-content.ts` 已退出 `check:split-candidates` 候选列表。
    - **目标文件**：`production/specs/beads-refactor-wave-f3b-skins-content-split/checklist.md`
    - **具体改法**：同步 Cocos 镜像后跑通全门禁；提交前核 `git diff --cached --stat`（零测试文件、零 `.meta`、`K-045`）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/skins-dual-tab.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/dialog-btn-variant.test.ts tests/beads-shell.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1, 1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
