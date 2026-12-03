# Tasks: TODO-UX-02 相机惯性 / 刹停 / 低倍放行 / 全景记忆边界单测

> 关联 Spec：`production/specs/beads-ux-02-camera-feel-tests/spec.md` ｜ Task ID：`WXG-T-1157` ｜ Base Commit：`a754f6a44e0da973f306fe39e9f8c051b81a62dc`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-ux-02-camera-feel-tests/`（WXG-T-1157，纯测试补强）：
1. 完整阅读 `production/specs/beads-ux-02-camera-feel-tests/spec.md`、`tasks.md`、`checklist.md`，以及 Spec 列出的权威来源（重点 `systems-index.md §3.3` 相机手感 / 低倍 / 全景三组常量与 `board-camera-controller.ts`）和 `K-038` / `K-085` / `K-089` / `K-036` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：只新增 `games/beads/tests/camera-feel.test.ts` 并勾选本目录 tasks/checklist。⛔ 改任何 `src/` 生产代码、既有测试文件（含 `board-camera.test.ts` / `helpers.ts`）、GDD、`.scene/.prefab/.meta`、`systems-index.md §3`；⛔ `Math.random()`。工作区里 `games/beads/package.json` 的未提交改动不属于本单，⛔ 不得 add。
4. `spec.md §7` 的 Q1（滑行贴边仍吞点击）、Q2（聚焦补间中点全景记下中间视角）已裁定为 bug、另开单修：⛔ 为这两种现行为写断言；B 组遵守贴边约束，M 组不在聚焦补间中点胶囊。若施工中发现新的疑似 bug，⛔ 改源码，写进回传报告。
5. 按依赖顺序完成 Task 1 → 5，每项跑通验证命令再勾选 `[x]`；收尾运行定向 vitest、beads 全量 vitest、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:frozen-values` 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 新建测试文件与本地 helper
  - [ ] SubTask 1.1: 夹具与 helper
    - **目标文件**：`games/beads/tests/camera-feel.test.ts`
    - **具体改法**：自建 `gframe` / `gscreen` / `cameraOf` / `ctrlOf`（与 `camera-phase-gate.test.ts` 同形，⛔ 从其他测试文件 import）；`bigLevel()` = 22×17 三色交错（`String(((r + c) % 3) + 1)`）；`batchLevel()` + `fillBoardExceptRow0Run(h, keep = 8)`（首行前 `keep` 格留空、其余按 `requiredColor` 填满，`keep` 参数供 Z3 用）；`flingAt(h, dDesign, frames, dir)`：先一帧越过 `BOARD_TAP_MOVE_THRESHOLD`，再 `frames` 帧每帧设计位移 `dDesign`（经 `gscreen` 换屏幕坐标），不抬手；`capsuleTap(h)`：先 `void h.game.snapshot` 刷新导航态，再在 `PANORAMA_RECT` 中心 down/up。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts`

- [ ] Task 2: G 组 · 惯性衰减（spec §6 G1–G5）
  - [ ] SubTask 2.1: G1–G5
    - **目标文件**：同上（`describe('[WXG-T-1157] G 惯性衰减', …)`）
    - **具体改法**：G1/G2 的 k 用 `CAMERA_GLIDE_KEEP ** STEP_S` 计算，v₀ 取**抬手帧之后**读到的 `glideSpeed`（抬手帧内 `step` 已衰减一次）；G2 的 n* 用循环求，⛔ 写死帧数。G3 两腿各用独立 harness。G5 记录拖动期最后一帧的位移符号，滑行中逐帧比较。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "G "`

- [ ] Task 3: B 组 · 刹停（spec §6 B1–B5）
  - [ ] SubTask 3.1: B1–B5
    - **目标文件**：同上（`describe('[WXG-T-1157] B 刹停吞点击', …)`）
    - **具体改法**：甩出速度用 `flingAt(h, CAMERA_BRAKE_V * STEP_S * 3, 4, …)`，保证全程不贴边；每条在按下前一帧断言 `offsetX` 仍在变化（贴边约束，Q1）。B1 推进帧数用循环等到 `glideSpeed ≤ CAMERA_BRAKE_V`（设上限 120 帧，超限即 fail）。B5 用同一 `gframe` 内 down+up 两个样本。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "B "`

- [ ] Task 4: Z 组与 M 组（spec §6 Z1–Z6、M1–M6）
  - [ ] SubTask 4.1: Z1–Z6 低倍智能门
    - **目标文件**：同上（`describe('[WXG-T-1157] Z 低倍智能门', …)`）
    - **具体改法**：倍率用 `_board.setZoom(z)`；点击坐标一律从 `gridLayoutFor(cols, rows, camera)` 的 `colCenterX` / `rowCenterY` 取（K-085）。Z2/Z3 选色：`const slot = h.game.giveTrayBead(1); h.game.selectTraySlot(slot);`。补间推进帧数 = `ceil(ZOOM_FOCUS_MS / 1000 / STEP_S) + 2`。Z6 落点取带内且 `hitGridCell` 为空的点，前置断言该点不在任何格内。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "Z "`
  - [ ] SubTask 4.2: M1–M6 全景记忆
    - **目标文件**：同上（`describe('[WXG-T-1157] M 全景记忆', …)`）
    - **具体改法**：起始倍率 `fit + PANORAMA_SHOW_DELTA + 0.3`（`fit = computeFitZoom(cols, rows, grid.contentColSpan())`）；进入全景一律走 `capsuleTap` 真链（K-038）；⛔ 在 `_focusActive === true` 时点胶囊（Q2）。M2 的 N 用 `Math.ceil(PANORAMA_RETURN_MS / 1000 / STEP_S)`；M3 在返回补间第 2 帧按下盘面。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "M "`

- [ ] Task 5: 能红自证与全量自验
  - [ ] SubTask 5.1: 守卫能红（K-089）
    - **目标文件**：不落盘（临时本地验证，验证完必须还原）
    - **具体改法**：只改**测试期望**、不改 `src/`：把 G2 的 n* 改为 n*−1、把 B1 的期望状态改为 `brakeSwallow`、把 Z3 的放行腿期望改为起聚焦、把 M1 的期望模式改为 2，确认四处均变红后立即还原；在回传报告中写明四处红的输出摘要。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts`
  - [ ] SubTask 5.2: 全量门禁
    - **目标文件**：不适用（不改生产代码，无需 `framework:sync`；不涉及 UI 金样本）
    - **具体改法**：依次运行门禁；beads 全量 vitest 若有失败，须与 Base Commit 的失败集逐条对比，证明无新增。`verify` 中已知存量失败（`check:es5spread` 两行、`check:assets` 孤儿菜单箭头图标）照实记录，⛔ 修。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run && pnpm run typecheck && pnpm run check:arch && pnpm run check:frozen-values && pnpm run verify`

## Review Fix Queue

<!-- 盲审端（wxgame-handoff-review）在此追加 T-Fix-01..N -->
