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

- [x] Task 1: 新建测试文件与本地 helper
  - [x] SubTask 1.1: 夹具与 helper
    - **目标文件**：`games/beads/tests/camera-feel.test.ts`
    - **具体改法**：自建 `gframe` / `gscreen` / `cameraOf` / `ctrlOf`（与 `camera-phase-gate.test.ts` 同形，⛔ 从其他测试文件 import）；`bigLevel()` = 22×17 三色交错（`String(((r + c) % 3) + 1)`）；`batchLevel()` + `fillBoardExceptRow0Run(h, keep = 8)`（首行前 `keep` 格留空、其余按 `requiredColor` 填满，`keep` 参数供 Z3 用）；`flingAt(h, dDesign, frames, dir)`：先一帧越过 `BOARD_TAP_MOVE_THRESHOLD`，再 `frames` 帧每帧设计位移 `dDesign`（经 `gscreen` 换屏幕坐标），不抬手；`capsuleTap(h)`：先 `void h.game.snapshot` 刷新导航态，再在 `PANORAMA_RECT` 中心 down/up。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts`

- [x] Task 2: G 组 · 惯性衰减（spec §6 G1–G5）
  - [x] SubTask 2.1: G1–G5
    - **目标文件**：同上（`describe('[WXG-T-1157] G 惯性衰减', …)`）
    - **具体改法**：G1/G2 的 k 用 `CAMERA_GLIDE_KEEP ** STEP_S` 计算，v₀ 取**抬手帧之后**读到的 `glideSpeed`（抬手帧内 `step` 已衰减一次）；G2 的 n* 用循环求，⛔ 写死帧数。G3 两腿各用独立 harness。G5 记录拖动期最后一帧的位移符号，滑行中逐帧比较。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "G "`

- [x] Task 3: B 组 · 刹停（spec §6 B1–B5）
  - [x] SubTask 3.1: B1–B5
    - **目标文件**：同上（`describe('[WXG-T-1157] B 刹停吞点击', …)`）
    - **具体改法**：甩出速度用 `flingAt(h, CAMERA_BRAKE_V * STEP_S * 3, 4, …)`，保证全程不贴边；每条在按下前一帧断言 `offsetX` 仍在变化（贴边约束，Q1）。B1 推进帧数用循环等到 `glideSpeed ≤ CAMERA_BRAKE_V`（设上限 120 帧，超限即 fail）。B5 用同一 `gframe` 内 down+up 两个样本。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "B "`

- [x] Task 4: Z 组与 M 组（spec §6 Z1–Z6、M1–M6）
  - [x] SubTask 4.1: Z1–Z6 低倍智能门
    - **目标文件**：同上（`describe('[WXG-T-1157] Z 低倍智能门', …)`）
    - **具体改法**：倍率用 `_board.setZoom(z)`；点击坐标一律从 `gridLayoutFor(cols, rows, camera)` 的 `colCenterX` / `rowCenterY` 取（K-085）。Z2/Z3 选色：`const slot = h.game.giveTrayBead(1); h.game.selectTraySlot(slot);`。补间推进帧数 = `ceil(ZOOM_FOCUS_MS / 1000 / STEP_S) + 2`。Z6 落点取带内且 `hitGridCell` 为空的点，前置断言该点不在任何格内。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "Z "`
  - [x] SubTask 4.2: M1–M6 全景记忆
    - **目标文件**：同上（`describe('[WXG-T-1157] M 全景记忆', …)`）
    - **具体改法**：起始倍率 `fit + PANORAMA_SHOW_DELTA + 0.3`（`fit = computeFitZoom(cols, rows, grid.contentColSpan())`）；进入全景一律走 `capsuleTap` 真链（K-038）；⛔ 在 `_focusActive === true` 时点胶囊（Q2）。M2 的 N 用 `Math.ceil(PANORAMA_RETURN_MS / 1000 / STEP_S)`；M3 在返回补间第 2 帧按下盘面。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts -t "M "`

- [x] Task 5: 能红自证与全量自验
  - [x] SubTask 5.1: 守卫能红（K-089）
    - **目标文件**：不落盘（临时本地验证，验证完必须还原）
    - **具体改法**：只改**测试期望**、不改 `src/`：把 G2 的 n* 改为 n*−1、把 B1 的期望状态改为 `brakeSwallow`、把 Z3 的放行腿期望改为起聚焦、把 M1 的期望模式改为 2，确认四处均变红后立即还原；在回传报告中写明四处红的输出摘要。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts`
  - [x] SubTask 5.2: 全量门禁
    - **目标文件**：不适用（不改生产代码，无需 `framework:sync`；不涉及 UI 金样本）
    - **具体改法**：依次运行门禁；beads 全量 vitest 若有失败，须与 Base Commit 的失败集逐条对比，证明无新增。`verify` 中已知存量失败（`check:es5spread` 两行、`check:assets` 孤儿菜单箭头图标）照实记录，⛔ 修。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run && pnpm run typecheck && pnpm run check:arch && pnpm run check:frozen-values && pnpm run verify`

## Review Fix Queue

<!-- 盲审端（wxgame-handoff-review）在此追加 T-Fix-01..N -->

> 第 1 轮盲审（2026-12-03，审 `8cdb286e..f348fa42`）：**FAIL（需返工）**。门禁全绿（定向 22/22、beads 全量 2103 passed / 7 skipped、typecheck / check:arch / check:frozen-values / check:links / check:tasks exit 0），但 G1/G2 钉住了已裁定为 bug 的 Q1 现行为。仍只许改 `games/beads/tests/camera-feel.test.ts`，⛔ 改 `src/`。

- [x] **T-Fix-01**
  - **级别**：P1
  - **目标文件**：`games/beads/tests/camera-feel.test.ts` 的 G1（约 657–673 行）、G2（约 675–703 行）
  - **问题**：两条都用 `flingAt(h, 80, 4, 1, 0)`（约 4800 px/s），相机在滑行早期就撞上 clamp 边界，之后 glideSpeed 在相机不动的情况下继续衰减。G2 断言「n*−1 帧仍 gliding」，等于把「贴边仍在滑行 → 吞点击」（Q1）写成了契约。盲审模拟 Q1 修法（平移量为 0 时停止滑行）后 G1、G2 变红，违反 `spec.md §5/§7`。
  - **具体修改要求**：
    1. G1/G2 改用不会贴边的甩动速度，例如 `BRAKE_FLING_D` 或 `CAMERA_FLICK_V_MIN * STEP_S * k`。k 须满足：总滑行距离 \(v_0 / \ln(1/\text{KEEP})\) 小于抬手时该方向剩余的 clamp 余量。请在注释里写出这个不等式。
    2. G2 从抬手帧到 n*−1 帧，**每帧**都断言 `camera.offsetX` 相对上一帧严格变化（未贴边），然后才断言 gliding / idle。
    3. G1 的衰减比断言保留不变。
  - **验证命令**：
    1. `pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts`（22/22）。
    2. 自证不钉 Q1：本地临时把 `board-camera` 控制器的滑行步改成「本帧 clamp 后 offset 未变 ⇒ 速度清零、转 idle」，重跑 G 组须仍全绿，然后 `git checkout -- games/beads/src` 还原；在回传报告里写出这次自证的结果。

- [x] **T-Fix-02**
  - **级别**：P2
  - **目标文件**：`camera-feel.test.ts` 约 499 行（enterPanorama 前置断言）
  - **问题**：`ctrlOf(h.game).state` 是手势状态机（idle / pendingTap / panning / pinching / gliding / brakeSwallow），永远不会等于 `'focus'`，所以这条断言恒真，起不到守住「不在聚焦补间中点胶囊」的作用。
  - **具体修改要求**：改为 `expect(ctrlOf(h.game)._focusActive, '前置：非聚焦补间（可点胶囊）').toBe(false)`，并同步修改 checklist 里对应的描述。
  - **验证命令**：同 T-Fix-01 的第 1 条命令。另须自证：临时把前置条件改成在聚焦补间中途调用，该断言须变红，然后还原。

- [x] **T-Fix-03**
  - **级别**：P2
  - **目标文件**：`camera-feel.test.ts` 约 452–455 行（Z5）
  - **问题**：`visCols = DESIGN_W / layout.pitch`、`visRows = 带高 / pitch` 只取决于 zoom，与相机落点无关。被夹到盘角后实际可见的格数没有被检验，等于把「行列可见格数 ≥ MIN_VISIBLE_CELLS」重复验成了 zoom 上限。
  - **具体修改要求**：仿照 UX-01 的 visCells 写法，用 `gridLayoutFor` 得到盘面 left/right/top/bottom，分别与屏幕 `[0, DESIGN_W]`、`[PUZZLE_BAND.yMin, PUZZLE_BAND.yMax]` 求交，再除以 pitch，得到列、行可见格数，然后断言二者都 ≥ `MIN_VISIBLE_CELLS`。
  - **验证命令**：同 T-Fix-01 的第 1 条命令。

- [x] **T-Fix-04**
  - **级别**：P2
  - **目标文件**：`camera-feel.test.ts` 的 B2–B5（约 250–360 行）
  - **问题**：`spec.md §6` 要求 B 组凡是「滑行中按下」的用例，按下前一帧都要断言 `camera.offsetX` 相对上上帧仍在变化。目前只有 B1（经 `glideUntilBrakeWindow`）满足，B2–B5 只靠注释「天然不贴边」。
  - **具体修改要求**：B2–B5 在按下前补上与 `glideUntilBrakeWindow` 同口径的未贴边断言，可抽一个小工具函数复用。
  - **验证命令**：同 T-Fix-01 的第 1 条命令。

> 第 2 轮盲审（2026-12-03，审 `353bb4ae..61bb33f0`）：**PASS**。T-Fix-01..04 全部落实；盲审端自证：模拟 Q1 修法后 22/22 全绿，前置断言置真时 M 组 4 例红。越界提交 `55eaa070` 经用户裁定保留，由 WXG-T-1158 追认。
