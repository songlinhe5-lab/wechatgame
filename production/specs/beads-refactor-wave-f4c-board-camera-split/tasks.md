# Tasks: Wave F4c · `board-camera-controller.ts` 按状态袋、手势、补间与离屏导航切片

> 关联 Spec：`production/specs/beads-refactor-wave-f4c-board-camera-split/spec.md` ｜ Task ID：`WXG-T-1406`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f4c-board-camera-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f4c-board-camera-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`、`K-183`、`K-243`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试**；`_armArrowAt` 与 `const lr = LOCATE_HINT_RECT;` / `this._offscreenArrowY += lr.h + 12;` 两行逐字留宿主；4 子片仅允许 `import type` 自 `./state.js`、零反引宿主、直连 `../../../config/tuning/<subfile>.js`（禁 barrel）、逐帧路径零新增分配、禁手造或暂存 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。白名单外存量/环境红只报不修（K-243）。抽取前先 `git fetch` 对远端（K-183）。
4. ⚠️ 本批 4 包并行共享同一工作树（K-045）：只用 `git add <精确文件>`，**提交前立即核 `git diff --cached --stat`**，发现他单文件先 `git restore --staged` 再提交；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 10 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表。
```

## Tasks

- [ ] Task 1: 拆出 4 个子片并瘦身宿主
  - [ ] SubTask 1.1: 新建 `board-camera/state.ts`（≤200L / ≤2,800 tok）
    - **目标文件**：`games/beads/src/game/beads-game/board-camera/state.ts`
    - **具体改法**：定义 `BoardCameraState`（原私有可变字段，`_offscreenArrow*` 除外）+ `createBoardCameraState()` + `BoardCameraOps` 回调接口 + `OffscreenArrowPick` 槽类型；零 runtime import 兄弟子片。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: 新建 `gesture-ops.ts`（≤420L / ≤5,800 tok）与 `tween-ops.ts`（≤320L / ≤4,200 tok）
    - **目标文件**：`games/beads/src/game/beads-game/board-camera/gesture-ops.ts`、`games/beads/src/game/beads-game/board-camera/tween-ops.ts`
    - **具体改法**：按 spec §3.1 原行区间原样搬迁为 `fn(st, ops, ...)` 纯操作；`this._x` → `st.x`，跨子片调用改走 `ops.*`；常量直连 tuning 子件。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.3: 新建 `nav-search.ts`（≤280L / ≤3,600 tok）
    - **目标文件**：`games/beads/src/game/beads-game/board-camera/nav-search.ts`
    - **具体改法**：迁出 `refreshNavigation` 判定 + 单遍离屏搜索 + `_idleArrowPick`，结果写 `OffscreenArrowPick` 槽；**不含** `_armArrowAt` 与 `LOCATE_HINT_RECT` 避让两行。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.4: 瘦身 `board-camera-controller.ts` 至 ≤490L / ≤6,500 tok
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：构造期一次性创建 `st` 与 `ops`；公共 getter/方法改转发；保留 5 项导出、`_armArrowAt`/`_hideOffscreenArrow`/`_changed` 与 `_offscreenArrow*` 字段；`pnpm run framework:sync` 同步镜像。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck && grep -c "this._offscreenArrowY += lr.h + 12;" games/beads/src/game/beads-game/board-camera-controller.ts`

- [ ] Task 2: 零改测试回归与全量门禁
  - [ ] SubTask 2.1: 跑定向 10 套件与 `pnpm run verify`，确认宿主退出 `check:split-candidates`，勾选 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f4c-board-camera-split/checklist.md`
    - **具体改法**：记录宿主与 4 子片实测行数/tok；提交前核 `git diff --cached --stat`（零测试、零 `.meta`、零他单文件）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts tests/camera-feel.test.ts tests/camera-glide-panorama-fixes.test.ts tests/flow-hint-ui.test.ts tests/flow-hint-core.test.ts tests/e4-e6-locate-and-guide-ui.test.ts tests/flow-audit-regressions.test.ts tests/v4-urgent-hint-vfx-ui.test.ts tests/play-page.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTasks 1.2、1.3 depend on SubTask 1.1
- SubTask 1.4 depends on SubTasks 1.1–1.3
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
