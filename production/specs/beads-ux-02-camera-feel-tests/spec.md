# TODO-UX-02 相机惯性 / 刹停 / 低倍放行 / 全景记忆边界单测 Spec

- **Feature**: `beads-ux-02-camera-feel-tests`
- **Task ID**: `WXG-T-1157`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域（纯测试补强）`
- **Base Commit**: `a754f6a44e0da973f306fe39e9f8c051b81a62dc`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §五 Track B（TODO-UX-02）`
  - `games/beads/design/gdd/systems-index.md §3.3`（相机手感组 `CAMERA_FLICK_V_MIN` / `CAMERA_GLIDE_KEEP` / `CAMERA_GLIDE_V_STOP` / `CAMERA_BRAKE_V`；低倍组 `ZOOM_FOCUS_GRID_PX` / `ZOOM_FOCUS_TARGET` / `ZOOM_FOCUS_MS` / `ZOOM_FOCUS_RELEASE_CELLS`；全景组 `PANORAMA_SHOW_DELTA` / `PANORAMA_MS` / `PANORAMA_RETURN_MS` / `PANORAMA_RECT`）
  - `games/beads/design/gdd/input-control.md §2.1`（v2.14 六态手势机、v2.15 低倍智能门、v2.16 全景/返回胶囊）
  - `games/beads/src/game/beads-game/board-camera-controller.ts`（`pressBoard` / `boardHeld` / `endGesture` / `step` / `_flickVelocity` / `_commitTap` / `_lowZoomGate` / `_startFocus` / `activatePanorama` / `refreshNavigation` / `_finishTween`）
  - `games/beads/src/game/beads-game/hud-router.ts`（胶囊点击 → `activatePanorama`，不经 `pressBoard`）
  - `knowledge/lessons/` 命中条目：`K-038`（集成腿走 `gframe` 真输入链）、`K-085`（几何从 `gridLayoutFor` 取数）、`K-089`（新断言先自证能红）、`K-036`（不删不放宽既有断言）、`K-046`（领号防撞）

## 1. Why

`WXG-T-1148` 落地了惯性滑行、刹停吞点击、低倍聚焦与全景胶囊，`WXG-T-1154` 补了若干修复腿。现有测试只覆盖各功能的主路径；衰减律、各阈值两侧、低倍智能放行的整链落子、捏合作废记忆、倒计时边界等仍无断言。本单只补测试，⛔ 不改生产代码。

## 2. What Changes

- 新增 `games/beads/tests/camera-feel.test.ts`：§6 的 G / B / Z / M 四组。helper 在本文件内自建（与 `camera-phase-gate.test.ts` 同形），⛔ 从其他测试文件 import。

## 3. 接口、数据与数值契约

- **被测入口（只读，不改签名）**：真输入链 `gframe` → `InputRouter.readFrame` → 控制器；`h.game.selectTraySlot` / `h.game.giveTrayBead` / `h.game.tapsThisLevel` / `h.count('board:selected')` / `h.game.snapshot.panoramaMode`。
- **私有读取**：沿用 `(game as unknown as { _board })` 判例读 `state` / `glideSpeed` / `camera` / `_focusActive` / `_focusTo` / `_memoryActive` / `_memory`；`_board.setZoom(z)` 用于设起始倍率。⛔ 为测试扩公开 API。
- **速度单位**：设计 px/s。抬手速度 = 最近 4 个固定步位移的线性加权平均 ÷ 时间；每帧等距位移 `d`（设计 px）⇒ 速度 = `d / STEP_S`。构造速度时先用 `gscreen` 把设计坐标换成屏幕坐标再喂 `gframe`。
- **常量**：上列 §3.3 常量与 `BEAD_PITCH` / `BOARD_TAP_MOVE_THRESHOLD` / `MIN_VISIBLE_CELLS` / `DESIGN_W` / `PUZZLE_BAND` 一律 import，⛔ 写字面量。格径 = `BEAD_PITCH × zoom`（`gridLayoutFor` 第 591 行）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/camera-feel.test.ts`

### 允许修改
- `production/specs/beads-ux-02-camera-feel-tests/tasks.md`（勾选进度）
- `production/specs/beads-ux-02-camera-feel-tests/checklist.md`（勾选核对项）

### 明确禁止触碰
- ⛔ `games/beads/src/**`、`packages/framework/src/**` 全部生产代码（含侦察疑点的“顺手修”）
- ⛔ 既有测试文件（`board-camera.test.ts`、`camera-phase-gate.test.ts`、`flow-audit-regressions.test.ts`、`helpers.ts` 等）
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；`systems-index.md §3`；GDD；`games/breakout/`
- ⛔ 并发会话未提交改动（Base Commit 时工作区有 `games/beads/package.json` 未提交修改，与本单无关，⛔ 不得 add）

## 5. Out of Scope（明确不做）

- ❌ §7 Q1（滑行贴边仍吞点击）与 Q2（聚焦动画中途点全景记下中间视角）的修复，以及钉住这两种现行为的断言；另开 WXG 单
- ❌ GDD `input-control.md` 中“盘面远区”的措辞修正（Q3 以代码为准）
- ❌ 屏外方向箭头、暂停期倒计时不扣（`flow-audit-regressions` S9③ 已覆盖）、弹窗期导航让位（S9④ 已覆盖）
- ❌ `TODO-UX-03`（大盘逐帧耗时 / 零 GC）与 `TODO-UX-04`（真机压测）

## 6. 验收场景（WHEN / THEN）

> 夹具：G / B / M 组用 22×17 大盘（`simpleTestLevel({ cols: 22, rows: 17, pattern })`，三色交错），起始倍率 1、相机居中；Z 组用 12×12、首行前 8 格为色 1 的夹具，其余格按 `requiredColor` 预先填满（同 `flow-audit-regressions.test.ts::batchLevel` + `fillBoardExceptRow0Run` 写法，本文件自建）。
> 已覆盖（⛔ 重复造）：快甩进滑行并收敛、慢拖不滑、高速按下吞点击、低倍点击起聚焦、格径 32 不聚焦、聚焦中按下取目标、全景显隐滞回、点胶囊回 fit、4 秒过期、盘面点击取消、返回飞回、换关清空、减弱动效、暂停不扣倒计时、滑行中点全景即清滑行、低倍聚焦居中点击格。
> **贴边约束**：G / B 组凡涉及“滑行中按下”的场景，按下前一帧须断言 `camera.offsetX` 相对上上帧仍在变化（未贴边），否则落入 Q1，测试作废。

### G 组 · 惯性衰减
- **G1 衰减律**：WHEN 快甩抬手进 `gliding`，读抬手帧后的 `glideSpeed` 为 v₀ THEN 之后每帧（仍 `gliding` 时）`glideSpeed` 与上一帧之比 `toBeCloseTo(CAMERA_GLIDE_KEEP ** STEP_S, 9)`。
- **G2 收敛帧**：WHEN 同 G1 THEN 令 n* = 使 v₀·k^n < `CAMERA_GLIDE_V_STOP` 的最小 n（k = `CAMERA_GLIDE_KEEP ** STEP_S`），第 n*−1 帧仍 `gliding`、第 n* 帧 `idle` 且 `glideSpeed === 0`；之后 2 帧相机逐位不变。
- **G3 滑行速度阈值两侧**：WHEN 先越过 tap 阈值进 `panning`，再连续 4 帧每帧等距位移 d = `CAMERA_FLICK_V_MIN × STEP_S × 1.25` 后抬手 THEN 进 `gliding`；改为 ×0.75 THEN 抬手直回 `idle`、相机零自造位移。
- **G4 甩后停住再抬**：WHEN 快速拖动 4 帧后手指停住不动 4 帧（仍按住）再抬手 THEN `idle`、不滑行。
- **G5 竖直与斜向方向**：WHEN 沿屏幕向下快甩（及斜向右下）THEN 滑行中每帧 `offsetY`（及 `offsetX`）的变化符号与拖动期间相同，且无反向。

### B 组 · 刹停吞点击（全部满足贴边约束）
- **B1 阈值下方照常落子**：WHEN 以 d = `CAMERA_BRAKE_V × STEP_S × 3` 的速度甩出，推进到 `CAMERA_GLIDE_V_STOP < glideSpeed ≤ CAMERA_BRAKE_V` 时原地点按 THEN 按下帧进 `pendingTap`（非 `brakeSwallow`），抬手 `tapsThisLevel` +1，滑行速度归 0。
- **B2 阈值上方吞点击（对照）**：WHEN 同夹具在 `glideSpeed > CAMERA_BRAKE_V` 时原地点按 THEN `brakeSwallow`，抬手 `tapsThisLevel` 与 `board:selected` 零增量。
- **B3 刹停后拖动**：WHEN `brakeSwallow` 后移动 ≥ `BOARD_TAP_MOVE_THRESHOLD` THEN 转 `panning`、相机跟随平移；慢速抬手 `idle`，零点击。
- **B4 刹停后双指**：WHEN `brakeSwallow` 后次指落下并张开 THEN 进 `pinching`、`zoom` 变化；次指抬 ⇒ `panning`；主指抬 ⇒ 零点击。
- **B5 刹停同帧按下抬起**：WHEN `glideSpeed > CAMERA_BRAKE_V` 时同一固定步内 down+up THEN 零点击、`idle`、`glideSpeed === 0`，之后相机不再移动。

### Z 组 · 低倍智能门（格径 < `ZOOM_FOCUS_GRID_PX`）
- **Z1 格径边界**：WHEN 倍率 = `ZOOM_FOCUS_GRID_PX / BEAD_PITCH`（前置断言 `gridLayoutFor(...).pitch === ZOOM_FOCUS_GRID_PX`）无选中色点击首行空格 THEN 不起聚焦、点击交给宿主（`tapsThisLevel` +1）；倍率再低 1% 同点点击 THEN 起聚焦、`tapsThisLevel` 零增量。
- **Z2 智能放行整链落子**：WHEN 托盘选中色 1、倍率 0.5（格径 16）、点击首行第 4 格（属 8 格同色空区）THEN 不起聚焦，该格变为 `filled`，`tapsThisLevel` +1。
- **Z3 连通数边界**：WHEN 首行色 1 空区恰剩 `ZOOM_FOCUS_RELEASE_CELLS − 1` 格（其余预填）THEN 点击其一 ⇒ 起聚焦、零落子；恰剩 `ZOOM_FOCUS_RELEASE_CELLS` 格 ⇒ 放行落子。
- **Z4 未选中颜色**：WHEN 无选中色、倍率 0.5、点击 8 格空区 THEN 起聚焦，`tapsThisLevel` 与 `board:selected` 零增量。
- **Z5 盘角聚焦夹取**：WHEN 倍率 0.5 无选中色点击右下角格 THEN 补间结束 `zoom ≈ ZOOM_FOCUS_TARGET`、行列可见格数 ≥ `MIN_VISIBLE_CELLS`、对结果再 `clampCamera` 逐位不变，且该格中心在屏内。
- **Z6 带内未命中格**：WHEN 倍率 0.5 点击盘面带内、盘外空白处 THEN 起聚焦，补间终点以中心格 `(floor(rows/2), floor(cols/2))` 为目标（钉住现行为）。

### M 组 · 全景 / 返回记忆（⛔ 在聚焦补间进行中点胶囊，见 Q2）
- **M1 捏合放大作废记忆**：WHEN 进入全景（模式 2）并等补间结束，再双指张开使 `zoom > fit + PANORAMA_SHOW_DELTA` THEN `_memoryActive === false`，刷新快照后模式 = 1（「全景」）；对照：张开到 `zoom` 仍 ≤ 阈值 ⇒ 模式保持 2。
- **M2 倒计时边界**：WHEN 点胶囊进入全景（激活帧计入倒计时，含 220ms 补间）THEN 第 N−2 帧仍为模式 2、第 N+1 帧为 0（N = `ceil(PANORAMA_RETURN_MS / 1000 / STEP_S)`，容浮点 1 帧）。
- **M3 返回补间中按下盘面**：WHEN 点「返回」后补间未完时按下盘面 THEN 相机直接到记忆点、记忆清空，刷新后模式 = 1；返回补间进行中倒计时不扣（补间内相邻两帧读 `_returnTtl` 相等）。
- **M4 记忆只有一份**：WHEN 全景 → 返回 → 平移到新视角 → 再进全景 → 返回 THEN 第二次返回落在新视角，不是第一次的记忆点。
- **M5 全景补间中再点胶囊**：WHEN 进入全景后补间未完（< `PANORAMA_MS`）再点胶囊 THEN 起返回补间，结束时相机 = 记忆点，记忆清空。
- **M6 任何盘面点击都取消、拖动不取消（Q3 裁定钉住）**：WHEN 模式 2 下单指拖动越阈后抬手 THEN 模式仍为 2；WHEN 模式 2 下点击紧邻原视角中心的格 THEN 模式离开 2（与点击远处同效）。

## 7. 预期行为 vs 疑点（✅ 用户 2026-12-03 已裁定）

| # | 侦察现行为（探针实测） | 裁定 | 本单处理 |
|---|---|---|---|
| Q1 | 22×17 盘每帧 +80 屏幕 px 快甩，第 4 帧 `offsetX` 已钉在 598 不动，`glideSpeed` 仍 ≈4023；衰减到 `CAMERA_BRAKE_V` 需约 1.6 秒，期间按下进 `brakeSwallow`，点击零落子 | 算 bug：贴边不动时应立即停止滑行 | 本单不测、不修；B 组加贴边约束避开；✅ **已由 WXG-T-1159 修复**（`655e1bea`，按轴撞墙当帧清零） |
| Q2 | 30×30 盘倍率 0.5 点格起聚焦（目标 1.15），第 3 帧 `zoom` 0.834 时胶囊已出现；此时点全景，`_memory.zoom` = 0.899（补间中间值）。胶囊点击走 `hud-router` → `activatePanorama`，不像 `zoomDown` 那样先 `_snapFocus` | 算 bug：点全景前应先让聚焦到位，记下聚焦目标 | 本单不测、不修；M 组禁止在聚焦补间中点胶囊；✅ **已由 WXG-T-1159 修复**（`655e1bea`，记忆 clamp 后补间目标、平滑回 fit 零瞬跳，含 `focus`+`target`） |
| Q3 | GDD 写“点击盘面远区取消返回记忆”；`_commitTap` 对任何提交到盘面的点击都取消，无距离判断 | 以代码为准，钉住 | M6 钉住；GDD 措辞留待文档单 |

另记：探针证实 Z2 智能放行整链可用（格径 16，点首行第 4 格直接落子、不起聚焦）。
