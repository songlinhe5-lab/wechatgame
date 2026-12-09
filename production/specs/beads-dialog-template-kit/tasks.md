# Tasks: 对话框统一样式模版 · 包 1A（DialogTemplate 纯工程落码）

> 关联 Spec：`production/specs/beads-dialog-template-kit/spec.md` ｜ Task ID：`WXG-T-1217` ｜ 平行设计/预览包：`WXG-T-1218`（`beads-dialog-template-preview`，文件零交集）

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy · 工程落码端）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-dialog-template-kit/`（包 1A · 纯工程落码）：
1. 完整阅读 `production/specs/beads-dialog-template-kit/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-045` / `K-052` / `K-186` / `K-253` / `K-256` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、色值进 palette、禁止 Math.random()、view 中禁用 `phase ===` 命名防触发 `check:arch §20-3`）；不得触碰 `dev/harness/**`、`tools/scripts/**`（归平行包 1B `WXG-T-1218`）、`§5 Out of Scope` 及工作树 3 个预存脏件；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；完成后同步 Cocos 镜像（`pnpm run framework:sync && pnpm run framework:sync:check`）、运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 模版配置常量、外壳原语扩展与路由遮罩进度支持
  - [x] SubTask 1.1: 扩展 `games/beads/src/config/tuning/dialog.ts`
    - **目标文件**：`games/beads/src/config/tuning/dialog.ts`
    - **具体改法**：按 `spec.md §3.1` 新增类型与冻结常量 `DIALOG_BUTTON_ROW`、`DIALOG_SHORT_HEIGHT_CANDIDATES`、`DIALOG_PRESETS`（`tall` / `medium` / `short`）、`DIALOG_SCRIM`、`DIALOG_MOTION`；既有 `DIALOG_CLOSE`、`DialogTitleKey`、`DIALOG_TITLE_TEXTURES`、`DIALOG_TITLE_BOX` 逐字保留零改动。
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck`
  - [x] SubTask 1.2: 向后兼容扩展 `games/beads/src/view/dialog-shell.ts`
    - **目标文件**：`games/beads/src/view/dialog-shell.ts`
    - **具体改法**：按 `spec.md §3.2` 给 `drawDialogPlate` 增可选末参 `fx?: BlitFx`（未传时保持 5 参 `builder.blit` 零变化），给 `drawDialogClose` 增可选末参 `geo?: ModalFrameGeometry`（省略或 `scale === 1` 时零变化，缩放期同比缩放 `visual` 与 `arm`），新增 `dialogTitleFill(palette)` 返回 `palette.clearTitleInk`。⛔ 严禁从 `dialog-shell.ts` 导入 `dialog-template.ts`（保持 DAG 无环）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-shell.test.ts`
  - [x] SubTask 1.3: 扩展 `games/beads/src/ui/ui-root.ts` 的 `UiRoute.scrimProgress`
    - **目标文件**：`games/beads/src/ui/ui-root.ts`
    - **具体改法**：按 `spec.md §3.2` 新增可选 `scrimProgress?: () => number`，`UiRoot.draw` 在 `{route.name}:scrim` 注入前乘以 `clamp01(scrimProgress())`（缺省恒 `1`，`<= 0` 跳过容器）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-root.test.ts tests/modal-scrim-layer.test.ts`

- [x] Task 2: 实现 `DialogTemplate` 统一模版层与公共导出
  - [x] SubTask 2.1: 新建 `games/beads/src/view/dialog-template.ts`
    - **目标文件**：`games/beads/src/view/dialog-template.ts`
    - **具体改法**：按 `spec.md §3.3` 实现 `computeDialogLayout` / `resetDialogLayoutCache`（按 `liveDesignHeight()` 缓存）、`sampleDialogMotion` / `DIALOG_MOTION_IDLE`（复用框架 `Easings`，形参命名 `modalState` 避开 `§20-3`）、`dialogFrameGeometry`、`hitTestDialogTemplate`（静止态单源零分配命中）、`dialogRouteScrim`、`dialogPlateFx` 与 `drawDialogTemplate`（模块级复用缓冲零分配，`try/finally` 保 `clip`/`unclip` 与 `setAlpha`/`resetAlpha` 配对，全子件过 `frameX/Y/Len/Font` 守 K-186）。
    - **验证命令**：`pnpm --filter @wxgame/beads run typecheck && pnpm run check:arch && pnpm run check:es5spread`
  - [x] SubTask 2.2: 在 `games/beads/src/index.ts` 导出公共模版契约
    - **目标文件**：`games/beads/src/index.ts`
    - **具体改法**：补充 `export * from './config/tuning/dialog.js'`、`export * from './view/dialog-shell.js'`、`export * from './view/dialog-template.js'`（确保无同名冲突）。
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: 单测补齐、金样零漂移校验、Cocos 镜像与全量自验
  - [x] SubTask 3.1: 新建 `games/beads/tests/dialog-template.test.ts`
    - **目标文件**：`games/beads/tests/dialog-template.test.ts`
    - **具体改法**：完整覆盖 `spec.md §6` Scenario 1–6（三档几何与缓存、0–3 钮与叉显隐/同源命中、Q 弹动效 + K-186 同轴缩放 + `reduceMotion`、路由遮罩渐变、位图九宫格/缺图腿 + 暖杏金标题、越界/空状态/异常 `clip`&`alpha` 配对）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts tests/dialog-shell.test.ts tests/ui-root.test.ts tests/modal-frame.test.ts tests/modal-scrim-layer.test.ts tests/dialog-center.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 3.2: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（自动同步）、`production/specs/beads-dialog-template-kit/{tasks,checklist}.md`
    - **具体改法**：运行 `pnpm run framework:sync && pnpm run framework:sync:check`，再跑 `pnpm run typecheck && pnpm run verify`，核对工作树仅含白名单文件（未触碰 3 个预存脏件），勾选 `checklist.md` 并输出工具调用清单。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P1]** `games/beads/src/view/dialog-template.ts:326` — `spec.motion === 'none'` 契约字段被静默忽略（死字段）
  - **目标文件**：`games/beads/src/view/dialog-template.ts`、`games/beads/tests/dialog-template.test.ts`（+ `pnpm run framework:sync` 同步 Cocos 镜像）
  - **修改要求**：`drawDialogTemplate` 中消费 `spec.motion`：当 `spec.motion === 'none'` 时，若 `spec.modalState === 'closed'` 仍直接 `return`（零命令零回调），否则直接取 `DIALOG_MOTION_IDLE`（`scale = 1, alpha = 1`），跳过 `sampleDialogMotion` 补间；并在 `dialog-template.test.ts` 补单测覆盖 `motion: 'none'` 下 `opening(0.5)` 恒等于静止帧、`closed` 仍零命令。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts && pnpm run framework:sync && pnpm run framework:sync:check`

- [ ] `T-Fix-02` **[P1]** `games/beads/src/view/dialog-template.ts:104-106, 202-205` — `progress = NaN`（非有限数）未拦截，导致 `NaN` 几何与 `NaN` 透明度污染渲染命令流
  - **目标文件**：`games/beads/src/view/dialog-template.ts`、`games/beads/tests/dialog-template.test.ts`（+ `pnpm run framework:sync` 同步 Cocos 镜像）
  - **修改要求**：`sampleDialogMotion` 入口拦截非有限进度值（`if (modalState === 'closed' || !Number.isFinite(progress) || progress <= 0) return MOTION_ZERO;`；`clampUnit` 同样对非有限值兜底归 0），同时建议顺手收口两处 P2（`if (m.alpha < 1)` 门控 `setAlpha`/`resetAlpha`；`computeDialogLayout` 对无效 `heightOverride` 先归一再查 `_staticCache`）。在 `dialog-template.test.ts` 补单测断言 `sampleDialogMotion('opening', Number.NaN, false)` 返回 `alpha === 0` 且 `drawDialogTemplate` 零命令。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/dialog-template.test.ts tests/dialog-shell.test.ts tests/ui-root.test.ts tests/modal-frame.test.ts tests/modal-scrim-layer.test.ts tests/dialog-center.test.ts tests/ui-golden.test.ts && pnpm run typecheck && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`
