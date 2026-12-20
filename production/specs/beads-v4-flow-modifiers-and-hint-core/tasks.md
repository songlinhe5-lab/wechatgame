# Tasks: Wave 1-A · v4 心流修饰器安全钳位、残局拆雷与交互核心

> 关联 Spec：`production/specs/beads-v4-flow-modifiers-and-hint-core/spec.md` ｜ Task ID：`WXG-T-1349`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-v4-flow-modifiers-and-hint-core/`：
1. 完整阅读 `production/specs/beads-v4-flow-modifiers-and-hint-core/spec.md`、`tasks.md`、`checklist.md` 及权威来源（`systems-index.md §3` v2.34、`craft-stamps.md` v1.1、v4.5 总蓝图、`K-045/K-052/K-053/K-055/K-170/K-243`）。
2. 优先检查文末 `## Review Fix Queue`：若有未勾选 `T-Fix-*`，先完成修复项再继续。
3. 严守 `spec.md §4` 硬白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁 Math.random()）；绝对禁止触碰 `games/beads/src/view/**`、`config/tuning/rank-panel.ts`、`config/bead-material-feedback.ts`、`packages/framework/src/core/**`、`games/beads/package.json` 及 `detail-tips.ts.meta`。
4. 按依赖顺序完成 Tasks，每项验绿再勾 `[x]`；收尾跑 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest、`ui-golden`（13/13 零漂移）与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 纯函数地基与表现常量（`flow-modifiers` / `arc-ticket` / `clear-panel` / `idle-hint` / `motion`）
  - [x] SubTask 1.1: 新建 `flow-modifiers.ts`（`>=4500ms` 钳位、0 阶双态保底、模式公平、`定心印` 槽位，禁含 `lowMidComboGraceSec` 与 `flowActionScoreBonus`）
    - **目标文件**：`games/beads/src/systems/flow-modifiers.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`
  - [x] SubTask 1.2: `arcGateStars` 回调 `24★ → 21★`（`levelCount * STAR_MAX - Math.floor(levelCount * 2 / 3)`，短章 1–2 关不变）并更新注释
    - **目标文件**：`games/beads/src/systems/arc-ticket.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/arc-ticket.test.ts`
  - [x] SubTask 1.3: 普通关匠人订单 `combo-flow` 校准 `7 → 32`（`FLOW_COMBO_TIERS[1]`）与文案「单局连击达32颗」
    - **目标文件**：`games/beads/src/systems/clear-panel.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/artisan-order.test.ts`
  - [x] SubTask 1.4: 升级 `pickBestNextHint`（视口优先、槽位容量、`[WXG-T-1318]` 交换环守卫、距带中心最近代表珠，后参可选兼容旧调用）
    - **目标文件**：`games/beads/src/systems/idle-hint.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts`
  - [x] SubTask 1.5: 在 `motion.ts` 新增纯表现常量与 `visualUrgentThresholdSec(timeTotal)` 纯函数（非 `§3`）
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 2: 快照分片契约、`FeedbackFx`、`GameSettings`、`HudRouter`
  - [x] SubTask 2.1: 扩展 `state.ts`、`snapshot-shards.ts` 与 `snapshot-projection.ts`（`urgentVisual` / `urgentSprint` / `remainingUnplaced` / `fillableTotal` / `hintStyleTier` / `locatePulseSource` / `locatePulseKind` / `locateHoldProgress` / `colorCompleteRing*`；冷却分母改读 `modifiers.locateCooldownMs`；`showLocateHint` 由 `playing && locateHintEnabled && !onboarding` 驱动且默认 `false`）
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts`
  - [x] SubTask 2.2: 扩展 `FeedbackFx`（`armLocatePulse` 支持 `source/kind` 与 `1.2s` 驻留、`clearLocateHold`、`armColorCompleteRing`、落子五声音阶收官 `+1` 档）
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.3: 新增 `GameSettings.setBgmDuck(ducked)` 幂等退让与恢复
    - **目标文件**：`games/beads/src/game/beads-game/game-settings.ts`
    - **验证命令**：`pnpm run typecheck`
  - [x] SubTask 2.4: 复建 `HudRouter` `hitLocateHintButton(x, y)` 分支（受 `showLocateHint` 门控、托管态先接管）
    - **目标文件**：`games/beads/src/game/beads-game/hud-router.ts`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: `BeadsGame` / 路由 / 相机统一残局 / 埋点接入
  - [x] SubTask 3.1: `board-camera-controller._refreshOffscreenArrow` 残局统一 `grid.misplacedCount + tray.holdingCount`
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-core.test.ts`
  - [x] SubTask 3.2: `beads-game.ts` 与 `board-tap-router.ts` 接入 `setFlowModifiers`、废除 20s 退避、实现连错 2 次 / 盲点 3 次轻提示、三源分级 + 满槽挡路绕行、点 `void` 空白取消选中（`110ms` `armDeselectDrop`）、`urgentVisual` `+2s` 迟滞与 `urgentSprint`、BGM 退让与收官音阶 `+1` 档、开局 `openingHintDelayMs` 首点即撤
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-game/board-tap-router.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/flow-hint-core.test.ts`
  - [x] SubTask 3.3: 接入 3 项 `AnalyticsPort` 埋点（`hint_triggered` / `level_fail_reason` / `arc_gate_blocked`）
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/src/game/beads-shell.ts`、`games/beads/src/features/analytics-feature.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts`

- [x] Task 4: 单测补齐、镜像同步与全量门禁
  - [x] SubTask 4.1: 编写 `tests/flow-modifiers.test.ts` 覆盖 `spec.md §6` 全部场景，并同步受影响的既有断言（不削弱断言）
    - **目标文件**：`games/beads/tests/flow-modifiers.test.ts` 及受影响既有单测
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 4.2: 同步 Cocos 镜像并跑全量校验
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] **T-Fix-01 [P1] 补齐冲刺模式 `_setupSprintRun` 心流修饰器重解析与局态复位（模式公平）**
  - **位置**：`games/beads/src/game/beads-game.ts`（`_setupSprintRun`，约 L4186–L4201）
  - **问题**：`_setupLevel` 调用了 `this.setFlowModifiers(this._flowRaw)` 并复位 `_urgentVisual` / `_openingHintMs` / `_locateCooldownMs` / 闲置计数，但 `_setupSprintRun` 全部遗漏。玩家在普通关注入个人修饰器（如 `locateEnabled: true`、`idleDelayMs: 4500`、`openingHintDelayMs: 3000`、`hintStyleTier: 'B'`）后再进冲刺局，会直接继承普通关个人满配而非 `TIER0_FLOW_MODIFIERS`，违反 `spec.md §3.1` 与 `§6 Scenario: I-1`。
  - **修复**：在 `_setupSprintRun` 内与 `_setupLevel` 对齐补齐：`this._urgentVisual = false; this._settings.setBgmDuck(false); this._locateCooldownMs = 0; this._resetIdleHint(); this._resetSelectedIdle(true); this.setFlowModifiers(this._flowRaw); this._openingHintMs = this._flowModifiers.openingHintDelayMs ?? -1;`。并在 `games/beads/tests/flow-modifiers.test.ts` 补 1 条 game 级用例验证「普通关注入满配 → 切冲刺局 ⇒ `_flowModifiers` 逐字节等于 `TIER0_FLOW_MODIFIERS` 且 `_openingHintMs === -1`」。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/flow-modifiers.test.ts`

- [ ] **T-Fix-02 [P1] 离 `playing`/重置恢复 `setBgmDuck(false)` + 禅意模式隔离 `_urgentVisual` 与 BGM 退让**
  - **位置**：`games/beads/src/game/beads-game.ts`（约 L1818–L1820、L4123、L4462–L4473）
  - **问题**：① 告急段 `setBgmDuck(true)` 后，若玩家暂停 / 过关 / 超时失败 / 退菜单 / 重试，仅把 `this._urgentVisual = false` 而从未调用 `this._settings.setBgmDuck(false)`，导致非 playing 态（暂停/结算/失败/菜单）BGM 永久卡死在 `0.85×`；② `_stepPlaying`（L4462–L4473）未守卫 `this._mode !== 'zen'`，禅意模式无倒计时但若 `_timer.remaining <= T_vis` 会误置 `_urgentVisual = true`、触发 `setBgmDuck(true)` 并污染 `hint_triggered.urgent`。
  - **修复**：① 离 `playing`（L1819）及 `_setupLevel` / `_setupSprintRun` 同步调 `this._settings.setBgmDuck(false)`（幂等零开销）；② `_stepPlaying` 内当 `this._mode === 'zen'` 时固定 `this._urgentVisual = false` 且 `this._settings.setBgmDuck(false)`，跳过倒计时告急判断。并在 `tests/flow-modifiers.test.ts` 补用例验证「告急态暂停/失败/过关均恢复 BGM 音量 `1`」与「禅意模式永不置 `_urgentVisual` / 不退让 BGM」。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/flow-modifiers.test.ts`

- [ ] **T-Fix-03 [P1] 接通 `FeedbackFx.armColorCompleteRing` 调用链（消除死代码，供 Wave 1-B 消费）**
  - **位置**：`games/beads/src/game/beads-game.ts`（`_subscribe` `bead:placed` 约 L4035–L4039、`_maybeColorCue` 约 L6127–L6140）
  - **问题**：`FeedbackFx.armColorCompleteRing(row, col, colorIdx)` 及 4 个快照字段 `colorCompleteRingRow/Col/ColorIdx/Progress` 已落地，但全仓无任何调用点（死代码），导致 Wave 1-B（`WXG-T-1350`）永远读不到单色齐备烫环进度。
  - **修复**：在 `_subscribe` 的 `bead:placed` 监听中取出 `{ row, col, colorIdx }` 传入 `_maybeColorCue(colorIdx, row, col)`，在 `this._fx.markColorAligned(colorIdx)` 同处调用 `this._fx.armColorCompleteRing(row, col, colorIdx)`（保留 `!this._grid.isComplete()` 及 `FeedbackFx` 内烫熨跳过守卫）。在 `tests/flow-modifiers.test.ts` 补用例验证单色齐备触发 `colorCompleteRingRow/Col/ColorIdx/Progress > 0` 且全盘收官跳过。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/flow-modifiers.test.ts`

- [ ] **T-Fix-04 [P1] 补齐 `hintStyleTier` 残局 / 濒满槽 / 告急动态升档 `'B'`（spec §3.1 / §3.4）**
  - **位置**：`games/beads/src/game/beads-game.ts`（`SnapshotSource.hintStyleTier` getter，约 L918）
  - **问题**：`spec.md §3.1` 与 `§3.4` 要求 `hintStyleTier` 在残局 / 濒满槽 / 危急时动态升 `'B'`，但当前仅静态返回 `self._flowModifiers.hintStyleTier`，`TIER0`/`DEFAULT` 下永为 `'A'`。
  - **修复**：在 `SnapshotSource.hintStyleTier` getter（标量零分配）返回：`self._flowModifiers.hintStyleTier === 'B' || self._urgentVisual || self._tray.freeCount <= SMART_URGENT_FREE_SLOTS || (unplaced > 0 && unplaced <= self._flowModifiers.idleEndgameMaxUnplaced) ? 'B' : 'A'`（其中 `unplaced = self._unplacedTotal()`）。补单测验证常态 `'A'`、残局/濒满槽/告急动态升 `'B'`，且 `ui-golden.test.ts` 保持 13/13 零漂移。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/flow-modifiers.test.ts tests/ui-golden.test.ts`

- [ ] **T-Fix-05 [P1] 补齐 `PUZZLE_BAND` 内棋盘外空白底面点击取消选中（spec §3.6）+ 补测 `HudRouter` 寻珠钮启用路由（P2 顺手补齐）**
  - **位置**：`games/beads/src/game/beads-game.ts`（`_routeTap` 约 L4857–L4864）
  - **问题**：当前仅网格矩形内的 `cell.void` 触发 `cancelSelectionOnVoid()`；对于无 `.` 格的矩形棋盘或玩家点击小/中盘四周 `PUZZLE_BAND` 空白底面（`this._hitGridCell(x, y) === null` 且 `y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax`），无法静默取消选中，偏离 `spec.md §3.6`「非珠格、非托盘、非 HUD」。
  - **修复**：在 `_routeTap` 的 `if (cell) { ... }` 后补 `else if (y >= PUZZLE_BAND.yMin && y <= PUZZLE_BAND.yMax) { this._cancelSelectionOnVoid(); }`（仅清锚 + 110ms `armDeselectDrop`，不走 `_settleIdleTap`/`armDenied`/`noteBlindTap`，确保无锚点盘外旧单测不受影响）。并在 `tests/flow-modifiers.test.ts` 补用例验证：① 选中态点击 `PUZZLE_BAND` 内棋盘外空白静默取消 + `armDeselectDrop` + 零事件/命令；② 注入 `locateEnabled: true` 后经 `tapDesign` / `HudRouter` 命中寻珠钮（常态 `'consumed'` + 触发寻珠，托管态 `'swallowed'` 仅接管）。
  - **验收命令**：`pnpm --dir games/beads exec vitest run tests/flow-modifiers.test.ts tests/idle-hint.test.ts tests/flow-hint-ui.test.ts && pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`
