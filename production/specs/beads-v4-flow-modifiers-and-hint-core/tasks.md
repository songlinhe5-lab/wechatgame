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
  - [ ] SubTask 4.2: 同步 Cocos 镜像并跑全量校验
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 2, Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
