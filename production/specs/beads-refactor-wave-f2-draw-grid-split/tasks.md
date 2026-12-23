# Tasks: Wave F2 · `view/play-page/draw-grid.ts` 按绘制层正交切片

> 关联 Spec：`production/specs/beads-refactor-wave-f2-draw-grid-split/spec.md` ｜ Task ID：`WXG-T-1401`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f2-draw-grid-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f2-draw-grid-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：所有新增子片均须 ≤500L/≤7,500 tok、直连 `config/tuning/<subfile>.js`（禁新增 `config/tuning.js` barrel 导入）、彼此零同级互引、零反引 `../draw-grid.js`、禁手造 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。
4. 逐项完成并跑通对应验证命令后再勾选 `[x]`；收尾跑定向 vitest 与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表（提交前核 `git diff --cached --stat`）。
```

## Tasks

- [ ] Task 1: 拆出 4 个正交绘制子片并瘦身 `draw-grid.ts`
  - [ ] SubTask 1.1: 新建 `games/beads/src/view/play-page/draw-grid/base-helpers.ts`（≤350L），迁出小工具函数与格循环前底图层绘制
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/base-helpers.ts`
    - **具体改法**：直连 `../../../config/tuning/<subfile>.js`，零同级互引、零反引宿主；保留 `back: true` 与告急宽光晕先于 `drawBoardOutline` 的命令顺序。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: 新建 `cell-empty-locked.ts`（≤300L）与 `cell-filled.ts`（≤450L），原样搬迁对应格分支并保持模块级 scratch / `const draft = beadDraft;` 零分配
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/cell-empty-locked.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled.ts`
    - **具体改法**：循环外草稿对象复用语义不变，直连 `../../../config/tuning/<subfile>.js`，严禁子片互引。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.3: 新建 `overlays.ts`（≤450L），迁出格循环后全部叠层与 `drawImpactEffects`
    - **目标文件**：`games/beads/src/view/play-page/draw-grid/overlays.ts`
    - **具体改法**：按原发射序逐字搬迁寻珠暗罩、E1–E3、飞萤、E5、M4 四拍烫熨、DEBUG 轮廓与金星芒；直连 `../../../config/tuning/<subfile>.js`。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.4: 瘦身 `games/beads/src/view/play-page/draw-grid.ts` 至 ≤320L / ≤5,500 tok，仅做外层包络计算、底图→格循环→叠层编排转发
    - **目标文件**：`games/beads/src/view/play-page/draw-grid.ts`
    - **具体改法**：保持 `export function drawGrid(...)` 签名与渲染命令序 100% 不变。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [ ] Task 2: 静态热路径守卫路径随迁
  - [ ] SubTask 2.1: 更新 `games/beads/tests/ux03-render-baseline.test.ts` L540–556，将 `gridSrc` 路径随迁至 `src/view/play-page/draw-grid/cell-filled.ts` 并保持断言强度不削弱
    - **目标文件**：`games/beads/tests/ux03-render-baseline.test.ts`
    - **具体改法**：仍严格断言无 `const draft = {` 且必含 `const draft = beadDraft;`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts`

- [ ] Task 3: 专项回归与全量门禁
  - [ ] SubTask 3.1: 运行定向视觉/玩法测试与 `pnpm run verify`，确认 `ui-golden` 15/15 与 `bead-style-seal` 12/12 零漂移且 `draw-grid.ts` 退出 `check:split-candidates`
    - **目标文件**：`production/specs/beads-refactor-wave-f2-draw-grid-split/checklist.md`
    - **具体改法**：勾选 §1–§4（留空 §5），提交前核 `git diff --cached --stat`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ux03-render-baseline.test.ts tests/play-page.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/iron-finale.test.ts tests/v4-urgent-hint-vfx-ui.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.4 depends on SubTasks 1.1–1.3
- Task 2 depends on SubTask 1.2
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
