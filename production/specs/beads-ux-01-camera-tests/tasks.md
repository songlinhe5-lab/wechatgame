# Tasks: TODO-UX-01 相机双指焦点缩放与退单指状态切换全覆盖单测

> 关联 Spec：`production/specs/beads-ux-01-camera-tests/spec.md` ｜ Task ID：`WXG-T-1155` ｜ Base Commit：`ab73a016401731355584a52ca51bf0231cfabf14`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-ux-01-camera-tests/`（WXG-T-1155，纯测试补强）：
1. 完整阅读 `production/specs/beads-ux-01-camera-tests/spec.md`、`tasks.md`、`checklist.md`，以及 Spec 列出的权威来源与 `K-085` / `K-038` / `K-089` / `K-036` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 白名单只有 `games/beads/tests/board-camera.test.ts`（只追加新 describe 段）与本目录 `tasks.md` / `checklist.md`；⛔ 改任何 `src/` 生产代码、其他测试文件、`.scene/.prefab/.meta`、`systems-index.md §3`；⛔ 删改或放宽既有断言；⛔ `Math.random()`。工作区里 `games/beads/package.json` 的未提交改动不属于本单，⛔ 不得 add。
4. `spec.md §7` 三项疑点已由用户 2026-12-03 裁定：Q1、Q3 接受现状（分别由 A6、C6 钉住现行为）；Q2 算 bug，另开单修，本单 §6 D3 不实现、不改源码。若新用例暴露其他疑似生产 bug，立即停下回报，⛔ 顺手修。
5. 按依赖顺序完成 Task 1 → 2 → 3，每项跑通验证命令再勾选 `[x]`；收尾运行 `pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 纯函数矩阵（`applyPinch` 焦点平移补偿 + 极值 + 4 格夹取 + 零距离）
  - [ ] SubTask 1.1: A 组（spec §6 A1–A6）
    - **目标文件**：`games/beads/tests/board-camera.test.ts`（新增 `describe('[WXG-T-1155] applyPinch 中点平移补偿与退化输入', …)`，放在既有 `[WXG-T-1148] applyPinch 中点焦点` 段之后）
    - **具体改法**：盘 16×16、起始 `zoom = 0.8`；用 `two()` 构造双指，每帧传 `midDesignX/Y`。保位判据复用 `[WXG-T-1148]` 段的 `frac` 写法：`fx = (mid.x − L.left) / L.pitch`、`fy = (L.top − mid.y) / L.pitch`，`L = gridLayoutFor(cols, rows, c)`（K-085，⛔ 手推屏幕式）。A2/A3 断言“上一帧 M0 下方的 `(fx, fy)` 本帧出现在 M1 下方”；A3 用 `for` 循环 ≥8 帧；A4/A5 额外断言 `Number.isFinite` 与 `g.pinchDist0` 取值；A6 锚距 0.5 → 100，断言 `zoom === CAMERA_ZOOM_MAX` 且 4 格可见，标题注明“现行为钉住（Q1 裁定）”。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts -t "WXG-T-1155"`
  - [ ] SubTask 1.2: B 组（spec §6 B1–B5）
    - **目标文件**：同上（新增 `describe('[WXG-T-1155] 焦点捏合 × 绝对档极值 × 4 格夹取', …)`）
    - **具体改法**：可见格数与 `[WXG-T-1100]` 例同法：`visW = min(right, DESIGN_W) − max(left, 0)`、`visH = min(top, liveDesignHeight()) − max(bottom, 0)`，除以 `L.pitch` 后与 `MIN_VISIBLE_CELLS` 比较。幂等断言：复制相机 → `clampCamera(copy, cols, rows)` → `expect(copy).toEqual(c)`。B3 用 `SC×SR`，B4 用 48×48，B5 先 `applyPan(1e4, 1e4, …)`。上下限一律用 `CAMERA_ZOOM_MIN` / `CAMERA_ZOOM_MAX` 符号。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts -t "WXG-T-1155"`

- [ ] Task 2: 真输入链集成（退单指对称分支 + 多轮重锚 + 非 PLAYING）
  - [ ] SubTask 2.1: C 组（spec §6 C1–C6）
    - **目标文件**：同上（新增 `describe('[WXG-T-1155] 退单指对称分支与多轮重锚（真输入链）', …)`）
    - **具体改法**：`createBeadsHarness({ noAssemble: true, levels: [bigTestLevel()], saveKey: 'wxgame.beads.test.t1155-…' })`；输入只走 `gframe` + `gscreen`（K-038，⛔ 直接调 `boardHeld`）。逐帧快照 `{ ...cameraOf(h.game) }` 做“零跳”逐位比较；`pinchDist0` 经 `(h.game as unknown as { _board: { pinchDist0: number } })._board` 读取；派发计数用 `h.count('board:selected')`。落指点放在 `PUZZLE_BAND` 带内，确保走 `pressBoard`。C4 断言第二轮 `zoom ≈ zoomAtAnchor2 × dist/dist0_2`（未触上限时）。C6 断言 `state` 与 `camera` 后，owner 原地抬手应提交 1 次 tap：另起同夹具 harness 在同一点做单指 tap 作对照，两边事件计数增量一致（Q3 裁定钉住现行为）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts -t "WXG-T-1155"`
  - [ ] SubTask 2.2: D 组（spec §6 D1–D2；D3 因 Q2 裁定为 bug 移出本单）
    - **目标文件**：同上（并入 2.1 的 describe 或单独 `describe('[WXG-T-1155] 非 PLAYING 相位', …)`）
    - **具体改法**：`h.game.onPause()` 后 `expect(h.game.phase).toBe('paused')` 前置；D1 的落指点须避开 `pausePanelLayout('normal').buttons` 的矩形（防误点“继续”）。D2 在 PLAYING 中按既有 `flingRight` 的节奏（每帧 +40 screen px × 4 帧；该函数是既有 describe 的局部函数，⛔ 搬动它，在新段内另写）拖动但不抬手 → `onPause()` → 不移动直接抬手 → 再推 2 帧，断言零派发、`state !== 'gliding'`、`camera` 逐位不变。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts -t "WXG-T-1155"`

- [ ] Task 3: 能红自证与全量自验
  - [ ] SubTask 3.1: 守卫能红（K-089）
    - **目标文件**：不落盘（临时本地验证，验证完必须还原）
    - **具体改法**：临时把 A2 的期望点从 M1 改为 M0、把 B3 的 `MIN_VISIBLE_CELLS` 比较改为 `+1`、把 C2 的期望 `idle` 改为 `panning`，确认三处均变红后立即还原；在回传报告中写明三处红的输出摘要。⛔ 为“能红”去改 `src/`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/board-camera.test.ts`
  - [ ] SubTask 3.2: 全量门禁
    - **目标文件**：不适用（不改 `packages/framework/src/**`，无需 `framework:sync`；不涉及 UI 金样本）
    - **具体改法**：依次运行门禁；beads 全量 vitest 若有失败，须与 Base Commit 的失败集逐条对比，证明无新增。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1（复用 Task 1 中可能抽出的本段局部 helper，如 `visibleCells(c, cols, rows)`；局部 helper 只能定义在新 describe 内或文件尾，⛔ 改既有 helper 签名）
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> 格式示例：
> - [ ] `T-Fix-01` **[P0]** `<file>:<line>` — <问题描述>
>   - **目标文件**：`<file>`
>   - **修改要求**：<具体修复要求>
>   - **验证命令**：`<command>`
