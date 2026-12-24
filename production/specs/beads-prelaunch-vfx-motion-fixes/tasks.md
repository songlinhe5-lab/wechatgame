# Tasks: 一期上线前动效与渲染热路径 P0/P1 修复

> 关联 Spec：`production/specs/beads-prelaunch-vfx-motion-fixes/spec.md` ｜ Task ID：`WXG-T-1416`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-prelaunch-vfx-motion-fixes/`：
1. 完整阅读 `production/specs/beads-prelaunch-vfx-motion-fixes/{spec,tasks,checklist}.md` 及 `K-045`、`K-051`、`K-183`、`K-243`、`K-249`、`K-258`。按 spec 文首行区间分段读源码，禁止整读大文件。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*` 先修。
3. 严守 `spec.md §4` 硬白名单：零触碰 `packages/framework/src/contracts/**`、`.meta`、`levels/**`、`systems-index.md`、`arch-baseline.json`；本包与并发包 `WXG-T-1417` 零交集，严禁越界修改。开工前先 `git fetch`（K-183）。
4. 共享工作树纪律（K-045）：只用 `git add <精确文件>`，提交前核 `git diff --cached --stat`；发现并发文件先隔离；⛔ `git add -A` / `git commit -a`。
5. 逐项完成并跑通验证命令后再勾选 `[x]`；收尾跑 `framework:sync` + `framework:sync:check` + `typecheck` + `check:contracts` + `check:arch` + 定向 vitest + `verify`，更新 `checklist.md` 并回传工具调用报告表。
```

## Tasks

- [x] Task 1: E1 Cocos Label 8px 分桶与节点缩放
  - [x] SubTask 1.1: 新增 `packages/framework/src/adapters/cocos/label-font-bucket.ts`（零 `cc`/DOM/`wx` 依赖，不进框架 barrel）
    - **目标文件**：`packages/framework/src/adapters/cocos/label-font-bucket.ts`
    - **具体改法**：按 `spec.md §3.1` 导出 `LABEL_FONT_BUCKET_STEP`、`LABEL_FONT_BUCKET_MIN`、`LabelFontBucket`、`resolveLabelFontBucket`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:arch`
  - [x] SubTask 1.2: 更新 `packages/framework/src/adapters/cocos/bindings.ts::wrapLabel` 接入分桶缓存与节点缩放
    - **目标文件**：`packages/framework/src/adapters/cocos/bindings.ts`
    - **具体改法**：按 `spec.md §3.1` 缓存 `lastBucket`/`lastScale`/`lastLogicalSize`；`outlineWidthFor` 按逻辑字号判；`measureWidth` 乘回 `lastScale`。
    - **验证命令**：`pnpm run typecheck && pnpm run check:contracts`

- [x] Task 2: E2 tint 臂缩放对齐与 E3 热路径每帧堆分配清理
  - [x] SubTask 2.1: 补齐 `drawTray` `tlScale` 与 `cell-filled-draft` `isWave` 的 `scaleX/scaleY` 透传
    - **目标文件**：`games/beads/src/view/play-page/draw-tray.ts`、`games/beads/src/view/play-page/draw-grid/cell-filled-draft.ts`
    - **具体改法**：按 `spec.md §3.2`。静息态零漂移。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/tray-view.test.ts tests/bead-tint-arm.test.ts`
  - [x] SubTask 2.2: 消除 `drawLiftBeadShadow`、`drawConfetti`、`drawFinishContent` 热路径分配
    - **目标文件**：`games/beads/src/view/bead-render/primitives.ts`、`games/beads/src/view/view-model/finish-screen.ts`
    - **具体改法**：按 `spec.md §3.3`；复用 `Float32Array` + 显式 `floatCount` + `starPointsInto`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/scene-vfx.test.ts tests/finish-screen.test.ts`
  - [x] SubTask 2.3: 提升 `drawTray` / `drawGrid` / `drawPowerupBand` 循环外 scratch/options 对象为模块级复用槽
    - **目标文件**：`games/beads/src/view/play-page/draw-tray.ts`、`draw-grid.ts`、`draw-powerup-band.ts`
    - **具体改法**：按 `spec.md §3.3`；每次写入前完整重置全部可变字段（守 `K-258`），守住 `arch-baseline.json` 棘轮。
    - **验证命令**：`pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/bead-style-seal.test.ts`

- [x] Task 3: E4 `reduceMotion` 惯性守卫、UUID 回填与规格同步
  - [x] SubTask 3.1: `endGesture` 透传 `reduceMotion` 阻断惯性滑行 + `drawOpeningTag` 保持柔淡出
    - **目标文件**：`games/beads/src/game/beads-game/board-camera/gesture-ops.ts`、`games/beads/src/game/beads-game/board-camera-controller.ts`、`games/beads/src/view/play-page/draw-hud.ts`
    - **具体改法**：按 `spec.md §3.4`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts tests/camera-feel.test.ts tests/e4-e6-locate-and-guide-ui.test.ts`
  - [x] SubTask 3.2: 在 `beads-blit-carrier.ts` 回填 4 款匠艺珠面 8 枚真实 `.meta` UUID（禁改 `.meta`）
    - **目标文件**：`games/beads/cocos/assets/scripts/host/beads-blit-carrier.ts`
    - **具体改法**：按 `spec.md §3.4` 逐条填入 UUID。
    - **验证命令**：`pnpm run check:cocos-mask`
  - [x] SubTask 3.3: 同步 `ux-spec.md §5` 与 `assets-spec.md §1.6.8` 文档状态
    - **目标文件**：`games/beads/design/ux/ux-spec.md`、`games/beads/design/art/specs/assets-spec.md`
    - **具体改法**：按 `spec.md §3.4` 同步 4 拍 1650ms 烫熨、三道具演出已落码、续时轻抖延至 1.1。
    - **验证命令**：`pnpm run check:frozen-values`

- [x] Task 4: 新增聚焦单测、镜像同步与全量自验
  - [x] SubTask 4.1: 新增 `label-font-bucket.test.ts` 与 `vfx-motion-prelaunch-fixes.test.ts`
    - **目标文件**：`packages/framework/tests/adapters/label-font-bucket.test.ts`、`games/beads/tests/vfx-motion-prelaunch-fixes.test.ts`
    - **具体改法**：按 `spec.md §3.5`；单文件 ≤150L / ≤400L。
    - **验证命令**：`pnpm --filter @wxgame/framework exec vitest run tests/adapters/label-font-bucket.test.ts && pnpm --filter @wxgame/beads exec vitest run tests/vfx-motion-prelaunch-fixes.test.ts`
  - [x] SubTask 4.2: 镜像同步与全量门禁
    - **目标文件**：本单改动对应的 Cocos 镜像（不含 `.meta`）
    - **具体改法**：跑 `framework:sync` → `framework:sync:check` → `verify`。
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on none (may run after Task 1)
- Task 3 depends on none
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
