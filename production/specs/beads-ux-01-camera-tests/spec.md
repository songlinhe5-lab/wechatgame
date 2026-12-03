# TODO-UX-01 相机双指焦点缩放与退单指状态切换全覆盖单测 Spec

- **Feature**: `beads-ux-01-camera-tests`
- **Task ID**: `WXG-T-1155`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域（纯测试补强）`
- **Base Commit**: `ab73a016401731355584a52ca51bf0231cfabf14`
- **Authoritative Sources**:
  - `production/plans/2026-12-01-beads-gameplay-research-and-optimization.md §五 Track B（TODO-UX-01）`
  - `games/beads/src/systems/board-camera.ts`（`applyPinch` / `clampCamera` / `MIN_VISIBLE_CELLS`）
  - `games/beads/src/game/beads-game/board-camera-controller.ts`（`boardHeld` / `releaseTap` / `endGesture` / `step`）
  - `games/beads/src/game/beads-game/input-router.ts`（`readFrame`：相位无关调用 `boardHeld`）
  - `packages/framework/src/core/input/input-manager.ts`（owner 槽 / 次指槽；ADR-0015 §3.2-3 owner 不迁移）
  - `games/beads/design/gdd/systems-index.md §3`（`CAMERA_ZOOM_MIN = 0.2`、`CAMERA_ZOOM_MAX = 2.0`、`BOARD_TAP_MOVE_THRESHOLD = 8`；测试一律 import 符号，⛔ 不写字面量）
  - `docs/architecture/control-manifest.md`（L1–L5）
  - `knowledge/lessons/` 命中条目：`K-085`（缩放/焦点几何从 `gridLayoutFor` 取数，禁止手推屏幕式）、`K-038`（集成腿走真输入链 `gframe`，不只走便捷 API）、`K-089`（新断言须先验证“能红”）、`K-046`（领号防撞）

## 1. Why

`WXG-T-1148`（TODO-FLOW-03）落地了相机 6 态状态机与双指焦点缩放，`WXG-T-1154`（P1-7）补了“进捏合清惯性环、退单指 `resetGesture`”。现有测试只覆盖“中点静止 + 单次缩放”和“次指先抬”一条退指路径。本单只补测试，把焦点平移补偿、极值叠加 4 格夹取、退指对称分支、多轮重锚和退化输入钉成回归矩阵，⛔ 不改生产代码。

## 2. What Changes

- `games/beads/tests/board-camera.test.ts`：新增 `describe('[WXG-T-1155] …')` 段，覆盖 §6 的 A/B 组（纯函数）与 C/D 组（真输入链集成）。复用文件内已有 helper：`cam` / `two` / `gframe` / `gscreen` / `gestureOf` / `cameraOf` / `bigTestLevel` / `smallTestLevel`、常量 `SC/SR/BC/BR`。

## 3. 接口、数据与数值契约

- **被测符号（只读，不改签名）**：
  - `applyPinch(snap: PinchInput, cam: BoardCamera, g: Gesture, cols: number, rows: number, midDesignX?: number, midDesignY?: number): boolean`
  - `clampCamera(cam: BoardCamera, cols: number, rows: number): void`；`MIN_VISIBLE_CELLS = 4`
  - `createGesture()` / `resetGesture()`；`Gesture.pinchDist0 / zoom0 / focused / midX / midY`
  - 控制器只读面：`state`、`pinchDist0`、`glideSpeed`、`camera`（经 `(game as unknown as { _board })` 私有读取判例，⛔ 不为测试扩公开 API）
- **几何判据真源**：所有“中点下方内容保位 / 可见格数”一律从 `gridLayoutFor(cols, rows, cam)` 取 `left / top / bottom / pitch` 计算（K-085）。设计空间为 **y 向上、左下原点**（`viewport.screenToDesign` 翻转）；焦点公式 `o' = r·(o + Δ) + (1 − r)·(mid − C)`，`C = (DESIGN_W/2, BAND_MID_Y)`。
- **数值**：`CAMERA_ZOOM_MIN` / `CAMERA_ZOOM_MAX` / `BOARD_TAP_MOVE_THRESHOLD` / `MIN_VISIBLE_CELLS` / `BEAD_PITCH` / `DESIGN_W` / `PUZZLE_BAND` 一律 import；容差统一 `toBeCloseTo(x, 6)`（幂等/逐位类用 `toBe`）。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无

### 允许修改
- `games/beads/tests/board-camera.test.ts`（只追加新 `describe` 段；⛔ 删除或放宽既有断言，K-036）
- `production/specs/beads-ux-01-camera-tests/tasks.md`（勾选进度）
- `production/specs/beads-ux-01-camera-tests/checklist.md`（勾选核对项）

### 明确禁止触碰
- ⛔ `games/beads/src/**` 与 `packages/framework/src/**` 全部生产代码（含发现疑点时“顺手修”）
- ⛔ `games/beads/tests/flow-audit-regressions.test.ts`、`tests/helpers.ts` 及其他测试文件
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；`systems-index.md §3`；`games/breakout/`
- ⛔ 并发会话的未提交改动（Base Commit 时工作区已有 `games/beads/package.json` 未提交修改，与本单无关，⛔ 不得 add）

## 5. Out of Scope（明确不做）

- ❌ 修改 `applyPinch` / `boardHeld` / `input-manager` 任何行为（含 §7 Q2 的修复，另开 WXG 单）
- ❌ `TODO-UX-02`（惯性衰减、`BrakeSwallow`、`< 22dp` 放行、全景 ↔ 返回记忆栈；含 P1-7 “手动放大作废全景记忆”分支）
- ❌ `TODO-UX-03`（大盘逐帧耗时/零 GC 基线）与 `TODO-UX-04`（真机压测）
- ❌ 修正 `board-camera-controller.ts` 中 `_glideVx/_glideVy` 注释“y 向下正”的措辞（注释与实现不一致，但不影响行为）

## 6. 验收场景（WHEN / THEN）

> 已覆盖（⛔ 不重复造）：`applyPinch` 单指/锚帧零跳/比例/绝对档夹取/次指抬清锚；`[WXG-T-1100]` 拖到边缘后无焦点捏到最低倍仍 ≥4 格；`[WXG-T-1148]` 中点**静止**单次 0.8→1.2 焦点保位 + 盘心锚对照腿；`[WXG-T-1148]` 次指先抬 ⇒ panning、零派发、续拖平移；`S9①` 甩盘 → 捏合 → 次指先抬 → 全抬零假惯性。

### A 组 · 双指中点同步平移（纯函数，盘 16×16 起 zoom 0.8，未触夹）
- **A1 纯平移**：WHEN 锚定后双指间距不变、中点移动 Δ=(+40, −30) THEN `zoom` 不变，`offset` 变化恰为 Δ。
- **A2 平移 + 缩放同帧**：WHEN 中点由 M0 移到 M1 且间距 ×1.25 THEN 本帧前 M0 下方的内容分数格坐标 `(fx, fy)`，本帧后出现在 M1 下方（`toBeCloseTo(…, 6)`）。
- **A3 多帧连续**：WHEN 连续 ≥8 帧中点沿斜线移动、间距先放大后缩回锚定值 THEN 每帧都满足 A2 不变式；回到锚定间距时 `zoom` 回到 `zoom0`；全程无累计漂移。
- **A4 锚后零距离帧**：WHEN 已锚定后某帧双指重合（`dist = 0`）且中点移动 THEN 该帧 `zoom/offset` 不变、无 `NaN`；下一帧恢复间距时比例仍按原 `pinchDist0`，平移补齐两帧累计 Δ。
- **A5 零距离锚定**：WHEN 第二指落下首帧双指重合 THEN `pinchDist0 = 0`、返回 `true`、`zoom/offset` 不变；下一帧 `dist > 0` 成为新锚且零跳（钉住现行为）。
- **A6 极小非零锚距（Q1 裁定：接受现状并钉住）**：WHEN 锚定帧双指距离 0.5、下一帧距离 100 THEN `zoom === CAMERA_ZOOM_MAX`、`offset` 有限且满足 4 格可见；测试标题注明“现行为钉住（用户 2026-12-03 裁定 Q1）”。

### B 组 · 极值叠加 4 格夹取（纯函数）
- **B1 触上限**：WHEN 焦点放大越过 `CAMERA_ZOOM_MAX` THEN `zoom === CAMERA_ZOOM_MAX`；继续张开且中点不动 ⇒ `zoom` 与 `offset` 逐位不变（`r = 1` 无漂移）。
- **B2 触下限**：WHEN 焦点缩小越过 `CAMERA_ZOOM_MIN` THEN `zoom === CAMERA_ZOOM_MIN`；继续捏合逐位不变。
- **B3 小盘（`SC×SR`）**：WHEN 中点位于盘外远角，分别放大到 MAX 与缩到 MIN THEN 每帧后左右/上下可见格数 ≥ `MIN_VISIBLE_CELLS`，且对结果再调一次 `clampCamera` 数值逐位不变（幂等）。
- **B4 大盘（48×48）**：WHEN 中点贴屏幕边缘/盘角放大到 MAX、再缩到 MIN THEN 同 B3；夹取生效帧贴边一侧可见格数 `toBeCloseTo(MIN_VISIBLE_CELLS, 6)`（焦点不保位被允许，`clampCamera` 优先）。
- **B5 先拖到边缘再焦点放大**：WHEN `applyPan(1e4, 1e4)` 停在边缘后带中点放大到 MAX THEN 可见格数仍 ≥ 4（补 `[WXG-T-1100]` 只测缩小、无焦点的对称腿）。

### C 组 · 退单指与多轮重锚（真输入链 `gframe`，`bigTestLevel()` 22×17）
- **C1 次指先抬（加强）**：WHEN pinching 中 id=2 抬起 THEN 退指帧 `camera` 与上一帧逐位相等、`pinchDist0 === 0`、`state === 'panning'`。
- **C2 主指先抬**：WHEN pinching 中 id=1 抬起、id=2 保持 THEN `state === 'idle'`、`board:selected` 零增量；随后 id=2 单独移动 ≥3 帧，`camera` 逐位不变（owner 不迁移）；id=2 抬起后仍 `idle`，零派发、无 gliding。
- **C3 主指先抬后再落新指**：WHEN C2 中 id=2 未抬、id=3 落下 THEN id=3 成为 owner 进 `pendingTap`；下一帧（次指仍在场）进 `pinching`，锚帧 `zoom` 零跳。
- **C4 多轮重锚**：WHEN `panning → pinching → panning → pinching → panning`（≥2 轮）THEN 每次进 pinching 的锚帧与每次退指帧 `camera` 零跳；第二轮缩放比例相对**第二轮锚定时的 zoom**；全程 `board:selected` 零增量；末次慢速抬手不进 `gliding`。
- **C5 次指落下次帧即抬**：WHEN id=2 落下（1 帧 pinching，锚帧零跳）后下一帧抬起 THEN 进 `panning`；owner 抬手零派发。
- **C6 次指同帧落下并抬起（Q3 裁定：接受现状并钉住）**：WHEN 同一固定步内 id=2 down+up THEN 快照 `isDown2 = false`，`state` 保持 `pendingTap`，`camera` 不变；owner 随后原地抬手**提交 1 次 tap**——判据用对照腿：另起同夹具 harness 在同一点做单指 tap，两边 `board:selected` 等事件计数增量一致（⛔ 依赖格内具体珠色）。

### D 组 · 非 PLAYING 相位
- **D1 非 PLAYING 起手**：WHEN `onPause()` 后双指 down/move THEN `state === 'idle'`、`camera` 逐位不变。
- **D2 PLAYING 中拖动、切 PAUSED 后原地抬手**：WHEN 快速拖动中 `onPause()`，随后不再移动直接抬手 THEN 零 `board:selected`；后续帧 `state` 不为 `gliding` 且 `camera` 逐位不变（`step` 非 PLAYING 清速）。
- **D3 进行中手势跨相位继续移动**：❌ 本单不实现。Q2 已裁定为 bug（期望非 PLAYING 冻结相机），修复与对应测试归另开的 WXG 单。

## 7. 预期行为 vs 疑点（✅ 用户 2026-12-03 已裁定）

| # | 裁定 | 本单处理 |
|---|---|---|
| Q1 | 接受现状（真机两指难以贴得这么近） | 新增 A6 钉住现行为 |
| Q2 | 算 bug：非 PLAYING 应冻结相机 | 本单不测、不修；D3 移出，另开 WXG 单修 `boardHeld` 相位门并补测试。**已由 WXG-T-1156 修复**（`4ea779a7`，盲审 PASS 2026-12-03；测试在 `tests/camera-phase-gate.test.ts`） |
| Q3 | 接受现状（框架采样粒度） | C6 补断言 owner 抬手提交 1 次 tap |

侦察原始记录：

| # | 场景 | 现行为（侦察取证） | 疑点 |
|---|---|---|---|
| Q1 | 锚定帧双指距离极小但非零（如 0.5 px） | `applyPinch` 无 eps 下限：下一帧 `zoom0·dist/pinchDist0` 放大数十倍，直接夹到 `CAMERA_ZOOM_MAX`（`board-camera.ts` L198–199）；只有 `dist === 0` 才因 `pinchDist0 === 0` 每帧重锚 | 真机两指物理上难以 < 10 px，但触点合并/噪声可能触发“一下跳到最大”。是否应加 eps 守卫（另开单改源码），或接受现状并把现行为钉成测试 |
| Q2 | PLAYING 中开始的捏合/拖动，相位切到 PAUSED / GAME_OVER 后手指继续移动 | `readFrame` 相位无关调用 `boardHeld`，`boardHeld` 不检查 `playing` ⇒ 面板下相机继续缩放/平移；只有 `step` 清滑行速度 | 期望“非 PLAYING 冻结相机”（与 `step` 清速口径一致）还是“允许进行中手势收尾” |
| Q3 | 单指 pendingTap 期间次指在同一固定步内落下并抬起 | 框架快照看不到次指（`isDown2` 已回 false）⇒ 仍是 pendingTap，owner 抬手**提交 tap** | 与 C5（次帧抬起 ⇒ 不提交）不对称；是否接受 |
