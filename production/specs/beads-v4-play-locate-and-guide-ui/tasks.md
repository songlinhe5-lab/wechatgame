# Tasks: Wave 2-B1 · v4.6 对局侧 E4–E6 寻珠三拍、局内 6 引导泡与道具栏显隐

> 关联 Spec：`production/specs/beads-v4-play-locate-and-guide-ui/spec.md` ｜ Task ID：`WXG-T-1359` ｜ **Base Commit：`6191b15c1c8cb8c780bc7a7ae62878a7c95deeda`** ｜ **合入后解锁 `WXG-T-1360`**

## 执行端启动指令（复制到执行端 IDE）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md`，严格按 `production/specs/beads-v4-play-locate-and-guide-ui/` 施工 `WXG-T-1359`（Base Commit: 6191b15c1c8cb8c780bc7a7ae62878a7c95deeda）：
1. 完整阅读 `spec.md`、`tasks.md`、`checklist.md` 及权威来源（v4.6 规划、WXG-T-1351 spec、`systems-index.md §3.8`、`palette.ts`）。
2. 锁定拍板：Q1=A（仅施工对局侧，严禁触碰 `beads-shell.ts`、`meta-*.ts`、`gallery-view.ts`、`signin-content.ts`、`clear-panel.ts`）；Q3=A（仅主动寻珠 `source===1` 走独立 1500ms 三拍并发时间轴，严禁改 `LOCATE_PULSE_MS=700` / `LOCATE_HOLD_MS=1200`）。
3. 严禁触碰/暂存并发未提交文件：`games/beads/package.json`、`production/plans/2026-12-21-beads-architecture-refactor-plan.md`、任何 `.scene/.prefab/.meta`（L1）及金样/封箱夹具。
4. 注意 K-243：既有 `check:cocos-mask` FAIL（陈旧构建产物缺 2 张主菜单贴图）与本单 0 PNG 无关，只如实报告不越界修改。
5. 收尾跑定向单测、`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`，仅暂存本单白名单文件 commit + push，并回传 `git ls-remote origin develop` + `git reflog show origin/develop` 取证。
```

## Tasks

- [ ] Task 1: 主动寻珠独立三拍时间轴、抠窗/飞萤投影与开局小标计时
  - [ ] SubTask 1.1: 在 `games/beads/src/config/tuning/motion.ts` 新增 `LOCATE_ACTIVE_*` 与 `OPENING_TAG_MS = 1500` 纯表现常量（不动 `LOCATE_PULSE_MS = 700` / `LOCATE_HOLD_MS = 1200`）
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`
  - [ ] SubTask 1.2: 扩展 `feedback-fx.ts`（`armLocatePulse` 可选起飞坐标、`source === 1` 1500ms 并发分段、`dismissLocateSpotlight`、`armOpeningTag` / `clearOpeningTag`）与 `state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts` 新增 5 个中性默认只读投影字段
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/ui-golden.test.ts`

- [ ] Task 2: 新建纯视图辅助模块 `locate-vfx.ts`
  - [ ] SubTask 2.1: 实现 `drawLocateCutoutOverlay`（4 矩形 `1.35×` 抠窗 `α<=0.15`）、`drawLocateFirefly`（5 尾点二次贝塞尔零分配）、`drawOffscreenDirectionBadge`（圆徽章+投影+珠色+色盲微符）、`drawEndgameMultiGlow`（`back:true` 亮晕）、`drawInRunGuideBubble`（6 条暖木气泡）与 `apprenticePauseAbilitySummary`
    - **目标文件**：`games/beads/src/view/locate-vfx.ts`
    - **验证命令**：`pnpm run typecheck`

- [ ] Task 3: `play-page.ts`、`view-model.ts`、`hud-router.ts` 视图与路由接入
  - [ ] SubTask 3.1: `play-page.ts` 接入 `powerupBarVisible` 门控、圆形屏外方向徽章、主动寻珠飞萤/抠窗、多点残局 `back:true` 亮晕、1 阶残局四角微发光角标、开局 1.5s 轻飘小标与局内引导气泡
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`
  - [ ] SubTask 3.2: `view-model.ts` 暂停木牌底缘增加 `apprenticeRank > 0` 单行能力明细；`hud-router.ts` 增加 `powerupBarVisible` 路由门控
    - **目标文件**：`games/beads/src/view/view-model.ts`、`games/beads/src/game/beads-game/hud-router.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/flow-modifiers.test.ts`

- [ ] Task 4: `beads-game.ts` 零吞输入清除、6 类局内引导触发与开局小标武装
  - [ ] SubTask 4.1: 透传 `powerupBarVisible` 给 `HudRouterHost`；主动寻珠调用 `armLocatePulse` 传入起点坐标；有效操作/拖动/缩放起步调 `dismissLocateSpotlight()` 与 `dismissInRunGuide()`（零吞输入）；新增 `setInRunGuidesEnabled(enabled)`（默认 `false`）与 `setHourglassInventoryCount(n)`（默认 `0`），接通 6 类首次引导事件；`applyApprenticeFlowModifiers` 在普通关 `rank >= 1` 武装 `armOpeningTag`
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts tests/ui-golden.test.ts`

- [ ] Task 5: 专项单测、Cocos 镜像同步与全量门禁
  - [ ] SubTask 5.1: 新建 `games/beads/tests/e4-e6-locate-and-guide-ui.test.ts` 覆盖 `spec.md §5` 全部 7 组验收场景
    - **目标文件**：`games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/e4-e6-locate-and-guide-ui.test.ts`
  - [ ] SubTask 5.2: 同步 Cocos 镜像并跑全量门禁（如实记录 `check:cocos-mask` 既有陈旧构建状态）
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 可与 Task 1 并行
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
