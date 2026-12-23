# Tasks: Wave F4d · `view/scene-vfx.ts` 按四类表现包络切片

> 关联 Spec：`production/specs/beads-refactor-wave-f4d-scene-vfx-split/spec.md` ｜ Task ID：`WXG-T-1407`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-f4d-scene-vfx-split/`：
1. 完整阅读 `production/specs/beads-refactor-wave-f4d-scene-vfx-split/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-053`、`K-183`、`K-243`。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：**零改任何测试与调用方**；宿主改为纯显式 re-export 门面（54 项导出零缺漏）；4 子片零同级 runtime 互引、零反引 `../scene-vfx.js`、`ease*/clamp/clamp01` 用逐字同构私有副本、直连 `../../config/tuning/<subfile>.js`（禁 barrel）、禁手造或暂存 `.meta`；禁触碰 `TASKS.md`/`TASKS-DETAIL.md` 或提前勾选 `checklist §5`。白名单外存量/环境红只报不修（K-243）。抽取前先 `git fetch` 对远端（K-183）。
4. ⚠️ 本批 4 包并行共享同一工作树（K-045）：只用 `git add <精确文件>`，**提交前立即核 `git diff --cached --stat`**，发现他单文件先 `git restore --staged` 再提交；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑定向 10 套件与 `pnpm run verify`，更新 `checklist.md` §1–§4 并输出工具调用报告表。
```

## Tasks

- [x] Task 1: 拆出 4 个纯函数子片并把宿主改为门面
  - [x] SubTask 1.1: 新建 `board-and-wave.ts` 与 `finale-and-confetti.ts`（各 ≤330/360L、≤4,000 tok）
    - **目标文件**：`games/beads/src/view/scene-vfx/board-and-wave.ts`、`games/beads/src/view/scene-vfx/finale-and-confetti.ts`
    - **具体改法**：按 spec §3.1 原样搬迁符号与 JSDoc；按需带 `ease*`/`clamp01` 私有副本；tuning 常量按符号直连子件。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.2: 新建 `impact-and-powerups.ts` 与 `ui-motion-and-hints.ts`（各 ≤360L、≤4,000 tok）
    - **目标文件**：`games/beads/src/view/scene-vfx/impact-and-powerups.ts`、`games/beads/src/view/scene-vfx/ui-motion-and-hints.ts`
    - **具体改法**：`TIME_FLY_ARC_OFFSET` 与 `timeFlyPointInto` 同落 `ui-motion-and-hints.ts`；模块级输出槽随唯一写函数落位。
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 1.3: 宿主改为纯 re-export 门面（≤140L / ≤2,000 tok）
    - **目标文件**：`games/beads/src/view/scene-vfx.ts`
    - **具体改法**：保留头注释模块地图（列 4 子片职责），其余仅 `export { … } from` / `export type { … } from`；对照改前导出清单逐项核 54 项；`pnpm run framework:sync` 同步镜像。
    - **验证命令**：`pnpm run check:arch && pnpm run typecheck`

- [x] Task 2: 零改测试回归与全量门禁
  - [x] SubTask 2.1: 跑定向 10 套件与 `pnpm run verify`，确认宿主退出 `check:split-candidates`，勾选 `checklist.md` §1–§4（留空 §5）
    - **目标文件**：`production/specs/beads-refactor-wave-f4d-scene-vfx-split/checklist.md`
    - **具体改法**：记录门面与 4 子片实测行数/tok、导出计数；提交前核 `git diff --cached --stat`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts tests/confetti.test.ts tests/iron-finale.test.ts tests/impact-and-flight-feel.test.ts tests/denied-press.test.ts tests/group-land-fx.test.ts tests/solver-vfx.test.ts tests/flight-fx.test.ts tests/phase2-transition-polish-and-perf.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- SubTask 1.3 depends on SubTasks 1.1、1.2
- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
