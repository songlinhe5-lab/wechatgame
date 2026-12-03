# 相机与盘面触摸的跨相位门禁修复 Spec

- **Feature**: `beads-camera-phase-gate`
- **Task ID**: `WXG-T-1156`
- **Target**: `beads`
- **Orchestration Mode**: `轻量单域（输入/相机控制器缺陷修复 + GDD 补述）`
- **Base Commit**: `8585c59ff18c80800713f74bc31532714e81e89c`
- **Authoritative Sources**:
  - `games/beads/design/gdd/input-control.md` 第 124 行「**非 `PLAYING` 相位**：相机旁路（平移与缩放不生效）」、§2.3 状态门禁、判据 8 / 8b / 8c / 8d（面板外零响应）、v2.13 区外按钮「按下与抬起同钮才提交」
  - `production/specs/beads-ux-01-camera-tests/spec.md §7 Q2`（用户 2026-12-03 裁定：算 bug，非 PLAYING 应冻结相机）
  - `games/beads/src/game/beads-game/board-camera-controller.ts`（`boardHeld` / `sliderHeld` / `releaseTap` / `_commitTap` / `endGesture` / `step`）
  - `games/beads/src/game/beads-game/input-router.ts`（`readFrame` 相位无关：`sliderHeld → boardHeld → justUp: releaseTap → commitUiTap → endGesture`）
  - `packages/framework/src/core/input/input-manager.ts`（owner 槽不迁移，ADR-0015 §3.2-3）
  - `docs/architecture/control-manifest.md`（L1–L5、热路径零分配）
  - `knowledge/lessons/` 命中条目：`K-038`（集成测试走真输入链）、`K-089`（修复前先写能红的测试）、`K-036`（不删不放宽既有断言）、`K-053`（文档改政留痕）

## 1. Why

`InputRouter.readFrame` 在所有相位都运行，而控制器的三条“按住中”路径都不查相位，导致 PLAYING 中开始的触摸在相位切走后仍然生效，违反 GDD 第 124 行与 §2.3：

1. **盘面捏合 / 拖动**：`boardHeld` 不查 `playing` ⇒ 面板下相机继续缩放、平移。
2. **滑杆拖拽**：`sliderHeld` 不查 `playing` ⇒ 面板下倍率继续变化。
3. **跨相位点击泄漏**：`pendingTap` 状态下面板弹出，原地抬手 ⇒ `releaseTap → _commitTap → host.handleTap(x, y)`，按坐标路由到面板按钮。侦察探针证实全部面板按钮与盘面带 `PUZZLE_BAND`（y 560–1120）重叠：暂停「继续」y 710–798、失败「重试」y 555–692、过关「下一关」y 477–583、「再玩」y 853–949。现实路径：倒计时归零瞬间手指正按在盘面 ⇒ 抬手直接重开本关，玩家看不到失败面板。

## 2. What Changes

- `games/beads/src/game/beads-game/board-camera-controller.ts`：新增私有 `_cancelGesture()`；`boardHeld`、`sliderHeld`、`releaseTap` 三处加相位门。
- `games/beads/tests/camera-phase-gate.test.ts`（新增）：§6 全部场景，先红后绿。
- `games/beads/design/gdd/input-control.md`：第 124 行补述“进行中触摸跨相位”的处理，版本头与修订表各补一处。
- Cocos 镜像拷贝件：由 `pnpm run framework:sync` 自动产出。

## 3. 接口、数据与数值契约

- **公开签名不变**：`boardHeld(snap, vp): boolean`、`sliderHeld(snap, vp): boolean`、`releaseTap(snap, vp): void`、`endGesture(): void`、`pressBoard(...)`、`state` 等 getter 全部不改。
- **新增私有方法**：`private _cancelGesture(): void` —— 把 `_state` 置 `'idle'`，`_panLatched = false`，`resetGesture(this._gesture)`，`_vHead = _vCount = 0`，`_panDx = _panDy = 0`，`_glideVx = _glideVy = 0`。⛔ 走 `endGesture`（它会按抬手速度把 panning 转成 gliding）。零分配。
- **三处相位门（相位真源 = `this._host.playing`）**：
  1. `boardHeld`：函数**第一条语句**（先于 `!snap.isDown` 早退，保证抬手帧也会执行）：`if (!this._host.playing) { if (状态 ∈ {pendingTap, panning, pinching, brakeSwallow}) this._cancelGesture(); return false; }`。`gliding` 保持现状（由 `step` 的既有护栏清速）。
  2. `sliderHeld`：`_zoomSliderDrag` 为 true 且非 PLAYING ⇒ 置 `_zoomSliderDrag = false` 并 `return false`，不调 `_applySlider`。
  3. `releaseTap`：提交条件改为 `this._state === 'pendingTap' && this._host.playing`（与第 1 条重复的防御腿，防止调用顺序变化后漏网）。
- **不改**：`pressBoard`（路由层已只在 PLAYING 调用）；`_commitTap`；`step`；`_advanceFocus`；`InputRouter`；框架 `input-manager`。
- **数值**：不新增常量，不触碰 `systems-index.md §3`。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- `games/beads/tests/camera-phase-gate.test.ts`

### 允许修改
- `games/beads/src/game/beads-game/board-camera-controller.ts`（仅 §3 所列四处）
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`（**只能**由 `pnpm run framework:sync` 产出，⛔ 手改；对应 `.meta` ⛔ 触碰）
- `games/beads/design/gdd/input-control.md`（第 124 行补述 + 版本头 + 修订表一行）
- `production/specs/beads-camera-phase-gate/tasks.md`
- `production/specs/beads-camera-phase-gate/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/tests/board-camera.test.ts`（WXG-T-1155 执行端正在该文件施工，避免冲突）及其他既有测试文件、`tests/helpers.ts`
- ⛔ `input-router.ts`、`beads-game.ts`、`packages/framework/src/**`
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）；`systems-index.md §3`；`games/breakout/`
- ⛔ 并发会话未提交改动（Base Commit 时工作区有 `games/beads/package.json` 未提交修改，与本单无关，⛔ 不得 add）

## 5. Out of Scope（明确不做）

- ❌ 相机补间（聚焦 / 全景 / 返回 / 屏外目标）在非 PLAYING 时“直接跳到目标”的既有处理（`_advanceFocus` 第 746–748 行，WXG-T-1148 明文口径）
- ❌ `_glideVx/_glideVy` 注释“y 向下正”的措辞
- ❌ 区外按钮（`_uiPressTarget`）的跨相位提交——它已有“同钮门”，不在本单
- ❌ TODO-UX-01（WXG-T-1155）的测试矩阵与 TODO-UX-02~04
- ❌ 补登记 `input-control.md` 中 v2.17（WXG-T-1151）缺失的修订表行以外的其他文档漂移

## 6. 验收场景（WHEN / THEN）

> 夹具：22×17 大盘（fit < 1，可放大）；输入一律走 `gframe` 真输入链（K-038）；相位切换用 `h.game.onPause()`（PAUSED）或 `burnToRemaining(h, 0)`（GAME_OVER）。每条都带“PLAYING 中同样操作会生效”的正向对照，防假绿（K-089）。

### Scenario P1：捏合进行中切走相位
- **WHEN** PLAYING 中双指捏合已在缩放，随后 `onPause()`，双指继续张开 / 平移 ≥3 帧
- **THEN** 切相位后第一帧起 `state === 'idle'`、`pinchDist0 === 0`，`camera` 与切相位前一帧逐位相等；对照：不切相位时同样张开 ⇒ `zoom` 变化

### Scenario P2：单指拖动进行中切走相位并抬手
- **WHEN** PLAYING 中快速拖动（已进 panning），`onPause()` 后继续拖 ≥3 帧再抬手
- **THEN** 继续拖动期间 `camera` 逐位不变；抬手后 `state !== 'gliding'`，后续 2 帧 `camera` 不变；`board:selected` 零增量

### Scenario P3：跨相位点击泄漏（PAUSED）
- **WHEN** PLAYING 中在暂停面板「继续」按钮矩形中心（同时位于 `PUZZLE_BAND` 内）按下不动，`onPause()`，原地抬手
- **THEN** 相位仍为 `'paused'`（「继续」未被触发），`board:selected` 零增量；对照：PAUSED 中新按下并在同点抬起 ⇒ 相位回 `'playing'`（证明按钮本身可用）

### Scenario P4：跨相位点击泄漏（GAME_OVER）
- **WHEN** PLAYING 中在失败面板「重试」矩形中心按下不动，`burnToRemaining(h, 0)` 推到失败，原地抬手
- **THEN** 相位仍为 `'game-over'`，关卡未重开（`stageIndex` / 计时 / 盘面不变）；`board:selected` 零增量

### Scenario P5：滑杆拖拽中切走相位
- **WHEN** PLAYING 中按住滑杆轨道拖拽，`onPause()` 后沿轨道继续拖 ≥3 帧再抬手
- **THEN** 切相位后 `camera.zoom` 逐位不变；抬手后再沿轨道移动不改变倍率

### Scenario P6：取消后可正常恢复（不卡死）
- **WHEN** P1 或 P2 的手指全部抬起后，回到 PLAYING（暂停面板「继续」真链），重新单指拖动 / 双指捏合
- **THEN** 平移与缩放照常生效，状态机按 `pendingTap → panning`、`pinching` 正常流转

### Scenario P7：未进 PLAYING 的触摸不受影响
- **WHEN** 非 PLAYING 相位下新起触摸（未经 `pressBoard`），以及 `gliding` 中切走相位
- **THEN** 与 Base Commit 行为一致：前者相机不动、`state` 保持 `'idle'`；后者由 `step` 清速回 `'idle'`（既有护栏，不经 `_cancelGesture`）

### Scenario P8：回归
- **WHEN** 运行 beads 全量 vitest
- **THEN** 失败集与 Base Commit 逐条一致；`board-camera.test.ts`、`flow-audit-regressions.test.ts` S9 段全绿
