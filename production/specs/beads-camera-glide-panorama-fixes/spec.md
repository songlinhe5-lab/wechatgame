# 相机惯性贴边停滑与补间中途全景记忆修复 Spec

- **Feature**: `beads-camera-glide-panorama-fixes`
- **Task ID**: `WXG-T-1159`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域（输入/相机控制器缺陷修复 + GDD 补述）`
- **Base Commit**: `c69ac3c942dc70ea64aa9c7f8e40e98ed1f3df08`
- **Authoritative Sources**:
  - `production/specs/beads-ux-02-camera-feel-tests/spec.md §7 Q1 / Q2`（用户 2026-12-03 裁定：均算 bug，另开修复单；用户同日拍板：合并为 1 单、Q1 按轴撞墙当帧清零、Q2 记 clamp 后补间目标且从当前位置平滑缩回 fit 并覆盖 `focus` + `target`）
  - `games/beads/design/gdd/input-control.md` §2.1（第 30 行 v2.16 全景导航、第 32 行 v2.14 惯性滑行与 BrakeSwallow）
  - `games/beads/design/gdd/systems-index.md §3.3`（相机手感组与全景导航组冻结常量；**本单零改动**）
  - `games/beads/src/game/beads-game/board-camera-controller.ts`（`step`、`activatePanorama`、`centerOffscreenTarget`、`_startFocus`）
  - `games/beads/src/systems/board-camera.ts`（`applyPan`、`clampCamera`）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/lessons/` 命中条目：`K-038`（集成测试走真输入链）、`K-089`（修复前先写能红的测试）、`K-036`（不删不放宽既有断言）、`K-053`（文档改政留痕）、`K-046`（领号查工作树全局最大号）、`K-085`（几何从布局真源取数）

## 1. Why

在 WXG-T-1157（TODO-UX-02）侦察阶段实测出两个相机手感缺陷，已由用户裁定为 bug 并安排在本单统一修复：

1. **Q1 — 滑行贴边后仍吞点击**：`BoardCameraController.step(dt)` 仅对 `_glideVx/_glideVy` 做指数衰减后调 `applyPan`，不检测位移是否被 `clampCamera` 截断。22×17 大盘快甩几帧撞上边界后画面已纹丝不动，但 `_glideVx` 仍高达数千 px/s，长达 ~1.6 秒内玩家每次点击都会被 `pressBoard` 判为 `brakeSwallow` 吞掉；斜向贴单边或窄盘无余量轴同理产生「幽灵速度」。
2. **Q2 — 补间中途点「全景」记下半路中间视角**：低倍聚焦补间（`_tweenKind === 'focus'`）推进到 `cam.zoom > fit + PANORAMA_SHOW_DELTA` 时，「全景」胶囊浮现。玩家此时点击胶囊，走 `HudRouter → activatePanorama()`，方法直接把半路插值态 `this._cam`（如 `zoom = 0.899`）写入 `_memory`，而不是聚焦终点 `ZOOM_FOCUS_TARGET`（1.15）与目标格居中偏移。屏外方向箭头平移补间（`_tweenKind === 'target'`）中途点全景存在完全同构的问题，且 `centerOffscreenTarget` 写入 `_focusTo` 时未先 `clampCamera`。

## 2. What Changes

- `games/beads/src/game/beads-game/board-camera-controller.ts`：
  1. `step(dt)`：按轴检测 `applyPan` 后是否被 `clampCamera` 截断，撞墙当帧清零该轴 `_glideV`；残余速度 `< CAMERA_GLIDE_V_STOP` 当帧转 `'idle'`；仅在相机实际偏移变化时调 `_changed()`。
  2. `centerOffscreenTarget()`：沿用 `_startFocus()` 零分配写法，对写入 `_focusTo` 的目标位先执行 `clampCamera`。
  3. `activatePanorama()`：进入全景（`_panoramaMode === 1`）时，若 `_focusActive && (_tweenKind === 'focus' || _tweenKind === 'target')`，将 `_memory` 写入 `_focusTo`（已 clamp 的目标视角），全景补间仍从当前 `_cam` 平滑缩回 fit（零瞬跳）。
- `games/beads/tests/camera-glide-panorama-fixes.test.ts`（新增）：§6 全部场景，严格 TDD 先红后绿。
- `games/beads/design/gdd/input-control.md`：第 32 行与第 30 行各补述一句；版本头升 `v2.19`；修订表追加 `v2.19` 行（只追加不删改旧口径，K-053）。
- Cocos 镜像：`games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`（**只能**由 `pnpm run framework:sync` 自动产出）。

## 3. 接口、数据与数值契约

- **公开签名零变化**：`step(dt)`、`activatePanorama()`、`centerOffscreenTarget()`、`pressBoard(...)`、`state`、`glideSpeed` 等全部不变。
- **数值**：不新增常量，不触碰 `systems-index.md §3`；允许在 `step(dt)` 截断比较中使用既有同风格容差 `1e-6`。
- **热路径零分配**：以下三处修改均不得 `new`、不得创建临时对象/数组/闭包：
  1. **`step(dt)`（Q1，按轴撞墙当帧清零）**：
     - 指数衰减与 `< CAMERA_GLIDE_V_STOP` 预检保持不变；
     - 调用 `applyPan` 前记录 `ox = this._cam.offsetX`、`oy = this._cam.offsetY`、`dx = this._glideVx * dt`、`dy = this._glideVy * dt`；
     - `applyPan(dx, dy, this._cam, this._host.grid.cols, this._host.grid.rows)` 后：
       - 若 `this._glideVx !== 0 && Math.abs(this._cam.offsetX - (ox + dx)) > 1e-6` ⇒ `this._glideVx = 0`；
       - 若 `this._glideVy !== 0 && Math.abs(this._cam.offsetY - (oy + dy)) > 1e-6` ⇒ `this._glideVy = 0`；
       - 若 `Math.hypot(this._glideVx, this._glideVy) < CAMERA_GLIDE_V_STOP` ⇒ `this._state = 'idle'; this._glideVx = 0; this._glideVy = 0;`；
     - 仅当 `this._cam.offsetX !== ox || this._cam.offsetY !== oy` 时调用 `this._changed()`。
  2. **`centerOffscreenTarget()`（Q2 前置夹取）**：
     - 借助实例复用 scratch `this._focusFrom` 暂存当前 `_cam`（与 `_startFocus` 第 743–763 行同构、零分配）：先在 `this._cam` 上计算目标 `(zoom, offsetX, offsetY)` 并调用 `clampCamera(this._cam, cols, rows)`，抄入 `this._focusTo`，再把 `this._cam` 从 `this._focusFrom` 还原，随后照常调用 `this._startTween('target', OFFSCREEN_TARGET_MS / 1000)`。
  3. **`activatePanorama()`（Q2 记目标、平滑回 fit）**：
     - `_panoramaMode === 2 && _memoryActive` 的返回分支**一字不改**（保护 M5：全景补间中途再点平滑折返记忆点）；
     - `_panoramaMode === 1` 分支中，在覆写 `this._focusTo` 之前写入 `this._memory`：
       - 若 `this._focusActive && (this._tweenKind === 'focus' || this._tweenKind === 'target')`：`m.zoom = this._focusTo.zoom; m.ox = this._focusTo.ox; m.oy = this._focusTo.oy;`；
       - 否则照旧抄 `this._cam`；
     - **不**调用 `this._snapFocus()`，紧接着把 `this._focusTo` 设为 fit 并调 `this._startTween('panorama', PANORAMA_MS / 1000)`，使全景补间从当前 `_cam`（半路插值态）直接平滑缩回 fit，零瞬跳。
- **测试私有读取授权**：仅限 `games/beads/tests/camera-glide-panorama-fixes.test.ts` 通过只读断言视图读取 `_focusActive`、`_tweenKind`、`_focusTo`、`_memoryActive`、`_memory`、`_offscreenArrowVisible`、`_panoramaMode`，⛔ 在测试中写入私有字段制造假状态。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/camera-glide-panorama-fixes.test.ts`

### 允许修改
- `games/beads/src/game/beads-game/board-camera-controller.ts`（仅 §3 所列三处）
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`（**只能**由 `pnpm run framework:sync` 产出，⛔ 手改；对应 `.meta` ⛔ 触碰）
- `games/beads/design/gdd/input-control.md`（第 30 行、第 32 行各补述一句 + 版本头 `v2.19` + 修订表 `v2.19` 行）
- `production/specs/beads-camera-glide-panorama-fixes/tasks.md`
- `production/specs/beads-camera-glide-panorama-fixes/checklist.md`

### 明确禁止触碰
- ⛔ 所有既有测试文件（`camera-feel.test.ts`、`board-camera.test.ts`、`camera-phase-gate.test.ts`、`flow-audit-regressions.test.ts`、`helpers.ts` 等）
- ⛔ `board-camera.ts`、`hud-router.ts`、`input-router.ts`、`beads-game.ts`、`packages/framework/src/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；`systems-index.md §3`；`games/breakout/`
- ⛔ 门禁中的存量/环境红项（如 `selftest:fast` 内 `ctx:check` 因忽略目录引起的索引抖动）——**⛔ 顺手修改白名单之外的任何文件或删除资产**，如实记入回传报告即可
- ⛔ 工作区并发未提交项：`games/beads/package.json` 及两个未跟踪 `.meta`（`audio.ts.meta`、`weapp-open-data.ts.meta`）不属于本单，⛔ add / 修改 / 删除

## 5. Out of Scope（明确不做）

- ❌ UX-02 Q3（「远区」措辞与代码「任何盘面点击取消记忆」的文档对齐）
- ❌ `setZoom()` / `zoomDown()` 的补间交互逻辑改动
- ❌ `ctx` 索引器排除 `.gitignore` 文件的工具修复（另开工具单）
- ❌ `TODO-UX-03` / `TODO-UX-04`
- ❌ 重抓任何 UI 金样本

## 6. 验收场景（WHEN / THEN）

> 夹具：大盘用 `22×17`（fit < 1，可放可缩，可自造多色空格与离屏目标），窄轴用例按需构造小盘并先断言目标轴确实无可拖余量；所有输入一律经 `gframe` 真输入链（K-038），零 `Math.random()`。Q1-1、Q1-2、Q1-3、Q2-1、Q2-2 必须在 Base Commit 源码上**先红**，改源码后转绿（K-089）。

### Scenario Q1-1：单轴（+X 与 −Y）快甩撞边当帧停滑，紧接点击照常落子
- **WHEN** `22×17` 大盘放大态（如 `zoom = 1.0`），向 +X 快甩（如每帧 80px × 4 帧）抬手，推进至 `offsetX` 触达右边界当帧；随后立刻选中某色并短按盘面可见的该色空格
- **THEN** 撞边当帧即 `state === 'idle'`、`glideSpeed === 0`（Base 源码仍 `gliding` ⇒ 必红）；紧接短按进 `pendingTap`、抬手后 `tapsThisLevel` 增加且成功落子（未被 `brakeSwallow` 吞掉）；−Y 方向快甩撞底边同理当帧 `idle`、`glideSpeed === 0`

### Scenario Q1-2：已贴边再同向快甩，抬手同帧即归 `idle`
- **WHEN** 相机已推至 +X clamp 上限并静止，再沿 +X 快甩 4 帧并抬手
- **THEN** 抬手帧结束（`readFrame` 后同帧 `step`）即 `state === 'idle'`、`glideSpeed === 0`、`offsetX` 逐位不变（Base 源码为 `gliding` ⇒ 必红）；下一帧短按盘面正常响应

### Scenario Q1-3：斜向快甩贴单边（X 贴边、Y 未贴边）——按轴清零、无幽灵速度
- **WHEN** 相机靠近 +X 边界（距右界 < 30px）而 Y 处于中位（余量充裕），斜向快甩：X 分量高速（如 ≥ 1800 px/s，远超 `CAMERA_BRAKE_V`）、Y 分量中低速（抬手后落在 `(CAMERA_GLIDE_V_STOP, CAMERA_BRAKE_V)` 区间，如 ~90–100 px/s，注意验证抬手帧 X 撞边时 `glideSpeed` 已满足 `V_STOP < speed <= CAMERA_BRAKE_V`）
- **THEN** X 撞边当帧：仍 `state === 'gliding'`、`offsetX` 此后逐位不变、下一帧 `offsetY` 继续按 `CAMERA_GLIDE_KEEP^dt` 推进、且 `glideSpeed <= CAMERA_BRAKE_V`（不含虚高 X 分量；Base 源码 `glideSpeed >> CAMERA_BRAKE_V` ⇒ 必红）；此时原地点按盘面 ⇒ 进入 `pendingTap` 而非 `brakeSwallow`（Base 源码被吞成 `brakeSwallow` ⇒ 必红），抬手正常提交

### Scenario Q1-4：无可拖余量轴（窄盘退化居中）快甩抬手即 `idle`
- **WHEN** 构造某轴 `minOff === maxOff` 的小盘与倍率（前置断言沿该轴 `applyPan` 偏移纹丝不动），沿该轴快甩 4 帧并抬手
- **THEN** 抬手同帧即 `state === 'idle'`、`glideSpeed === 0`，无空滑
- **施工实证修订（用户 2026-12-03 裁定）**：现行 `clampCamera` 公式下，两轴余量 `DESIGN_W − 2·minVis(z) + b.w(z)`（≥ 298px）与 `liveDesignHeight − 2·minVis(z) + b.h(z)`（≥ 882px）在 `z ∈ [0.2, 2.0]`、任意盘幅下恒 > 0，`minOff === maxOff` 前提数学不可达。经用户裁定跳过原场景，保留 Q1-4 编号改写为全域数值守卫例。

### Scenario Q1-5：未贴边正常滑行与刹停回归对照
- **WHEN** 在远离边界处以不贴边速度（如 `BRAKE_FLING_D`）快甩抬手
- **THEN** 抬手后 `state === 'gliding'`、滑行推进且速度 > `CAMERA_BRAKE_V` 时按下仍正常触发 `brakeSwallow` 吞点击（零误伤）

### Scenario Q2-1：低倍聚焦补间中途点「全景」⇒ 记忆为聚焦目标、零瞬跳、返回到位
- **WHEN** `22×17` 大盘设低倍（`layout.pitch < ZOOM_FOCUS_GRID_PX`），点击一处非中心且不触发智能放行的格起聚焦补间；记录预期目标 `expectedTo = { ..._focusTo }`（前置断言 `expectedTo.zoom ≈ ZOOM_FOCUS_TARGET`）；推进若干帧至补间中途满足 `cam.zoom > fit + PANORAMA_SHOW_DELTA` 且 `cam.zoom < ZOOM_FOCUS_TARGET - 0.05`（前置断言 `_focusActive === true`、`_tweenKind === 'focus'`、`_panoramaMode === 1`），记录 `midZoom = cam.zoom`；真链点击「全景」胶囊
- **THEN**
  1. `_memoryActive === true`，`_memory` 的 `(zoom, ox, oy)` 与 `expectedTo` 逐项一致（精度 1e-6；Base 源码记下 `midZoom` ⇒ 必红）；
  2. **零瞬跳**：点胶囊当帧与全景补间第 1 步结束时，`cam.zoom <= midZoom + 1e-6` 且 `cam.zoom >= fit - 1e-6`（不先跳升至 `ZOOM_FOCUS_TARGET`）；
  3. 推进 `PANORAMA_MS` 帧后相机到达 `fit`；
  4. 真链再点「返回」胶囊并推进 `PANORAMA_MS` 帧 ⇒ 相机精确落到 `expectedTo`（`zoom / offsetX / offsetY` 均匹配），`_memoryActive === false`

### Scenario Q2-2：屏外箭头平移补间（`'target'`）中途点「全景」⇒ 记忆为 clamp 后目标位、零瞬跳、返回到位
- **WHEN** `22×17` 大盘放大态（`zoom = 1.5 > fit + PANORAMA_SHOW_DELTA`），构造选中色全部目标空格位于盘面一角（靠近边角以同时检验 `clampCamera`），平移相机使这些目标全部离开 `PUZZLE_BAND`（前置断言 `_offscreenArrowVisible === true`）；真链点击屏外箭头起 `'target'` 补间，记录 `expectedTo = { ..._focusTo }` 并前置断言对 `expectedTo` 再做 `clampCamera` 逐位不变；推进若干帧至补间中途（当前偏移与 `expectedTo` 尚有明显差距，`dist > 20px`），记录 `midOff = { ox, oy }`；真链点击「全景」胶囊
- **THEN**
  1. `_memory` 与 `expectedTo` 逐项一致（Base 源码记下半路 `midOff` ⇒ 必红）；
  2. **零瞬跳**：点胶囊当帧及全景首帧偏移位于 `midOff` 与 `0` 之间（未先瞬跳到 `expectedTo`）；
  3. 全景到位后再点「返回」并跑完 `PANORAMA_MS` ⇒ 相机精确落到 `expectedTo`

### Scenario Q2-3：静止态全景、全景补间折返（M5）、`reduceMotion` 退化零回归
- **WHEN** ① 静止放大态点全景；② 全景补间（`_tweenKind === 'panorama'`）中途再点胶囊；③ `reduceMotion = true` 下低倍聚焦后点全景再返回
- **THEN** ① 照常记忆当前 `_cam`；② 照常起 `'return'` 平滑折返原记忆点；③ 瞬时到位、记忆为聚焦目标、返回瞬时到位

### Scenario Q2-4：全量回归
- **WHEN** 运行相机相关测试集与 beads 全量 vitest
- **THEN** `camera-glide-panorama-fixes.test.ts`、`camera-feel.test.ts`、`camera-phase-gate.test.ts`、`board-camera.test.ts`、`flow-audit-regressions.test.ts` 及 beads 全量全部通过，零新增失败
