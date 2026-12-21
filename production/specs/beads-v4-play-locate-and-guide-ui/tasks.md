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

- [x] Task 1: 主动寻珠独立三拍时间轴、抠窗/飞萤投影与开局小标计时
  - [x] SubTask 1.1: 在 `games/beads/src/config/tuning/motion.ts` 新增 `LOCATE_ACTIVE_*` 与 `OPENING_TAG_MS = 1500` 纯表现常量（不动 `LOCATE_PULSE_MS = 700` / `LOCATE_HOLD_MS = 1200`）
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts`
  - [x] SubTask 1.2: 扩展 `feedback-fx.ts`（`armLocatePulse` 可选起飞坐标、`source === 1` 1500ms 并发分段、`dismissLocateSpotlight`、`armOpeningTag` / `clearOpeningTag`）与 `state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts` 新增 5 个中性默认只读投影字段
    - **目标文件**：`games/beads/src/game/beads-game/feedback-fx.ts`、`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **验证命令**：`pnpm run typecheck && pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/ui-golden.test.ts`

- [x] Task 2: 新建纯视图辅助模块 `locate-vfx.ts`
  - [x] SubTask 2.1: 实现 `drawLocateCutoutOverlay`（4 矩形 `1.35×` 抠窗 `α<=0.15`）、`drawLocateFirefly`（5 尾点二次贝塞尔零分配）、`drawOffscreenDirectionBadge`（圆徽章+投影+珠色+色盲微符）、`drawEndgameMultiGlow`（`back:true` 亮晕）、`drawInRunGuideBubble`（6 条暖木气泡）与 `apprenticePauseAbilitySummary`
    - **目标文件**：`games/beads/src/view/locate-vfx.ts`
    - **验证命令**：`pnpm run typecheck`

- [x] Task 3: `play-page.ts`、`view-model.ts`、`hud-router.ts` 视图与路由接入
  - [x] SubTask 3.1: `play-page.ts` 接入 `powerupBarVisible` 门控、圆形屏外方向徽章、主动寻珠飞萤/抠窗、多点残局 `back:true` 亮晕、1 阶残局四角微发光角标、开局 1.5s 轻飘小标与局内引导气泡
    - **目标文件**：`games/beads/src/view/play-page.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/v4-urgent-hint-vfx-ui.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts`
  - [x] SubTask 3.2: `view-model.ts` 暂停木牌底缘增加 `apprenticeRank > 0` 单行能力明细；`hud-router.ts` 增加 `powerupBarVisible` 路由门控
    - **目标文件**：`games/beads/src/view/view-model.ts`、`games/beads/src/game/beads-game/hud-router.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/flow-modifiers.test.ts`

- [x] Task 4: `beads-game.ts` 零吞输入清除、6 类局内引导触发与开局小标武装
  - [x] SubTask 4.1: 透传 `powerupBarVisible` 给 `HudRouterHost`；主动寻珠调用 `armLocatePulse` 传入起点坐标；有效操作/拖动/缩放起步调 `dismissLocateSpotlight()` 与 `dismissInRunGuide()`（零吞输入）；新增 `setInRunGuidesEnabled(enabled)`（默认 `false`）与 `setHourglassInventoryCount(n)`（默认 `0`），接通 6 类首次引导事件；`applyApprenticeFlowModifiers` 在普通关 `rank >= 1` 武装 `armOpeningTag`
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/apprentice-track.test.ts tests/progressive-unlock.test.ts tests/ui-golden.test.ts`

- [x] Task 5: 专项单测、Cocos 镜像同步与全量门禁
  - [x] SubTask 5.1: 新建 `games/beads/tests/e4-e6-locate-and-guide-ui.test.ts` 覆盖 `spec.md §5` 全部 7 组验收场景
    - **目标文件**：`games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/e4-e6-locate-and-guide-ui.test.ts`
  - [x] SubTask 5.2: 同步 Cocos 镜像并跑全量门禁（如实记录 `check:cocos-mask` 既有陈旧构建状态）
    - **目标文件**：Cocos 镜像（自动生成）
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 可与 Task 1 并行
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 1, Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
> **首轮盲审基线**：`5f9357276..b94629eb7`（`b94629eb7`，审结裁定 **FAIL**）。
> **二轮返工状态**：`T-Fix-01..05` 已全部处理（定向单测 25/25 绿；`verify` 实测 `26/27 PASS + 1 FAIL (check:cocos-mask 既有陈旧构建产物，K-243)`，详见 `checklist.md §3`）。

- [x] **T-Fix-01 [P1 — 真输入链 `_routeTap → _settleIdleTap` 当帧瞬清并永久烧毁 4/6 类局内引导（K-038）]**：`games/beads/src/game/beads-game.ts` 在 `_routeTap` 执行 `routeTraySlot` / `retrieveSelectedGroup` / `routeGridCell` **之后**调用 `_settleIdleTap()`（`L5151` / `L5167` / `L5176`），而 `_settleIdleTap()` 内调用了 `this.dismissInRunGuide()`（`L4875`），导致真实玩家点按触发的 4 类首次引导（`tray_batch_pair` / `blocked_zero_empty` / `flow_combo_lv2` / `tray_near_full`）在刚置位 `activeInRunGuideId` 与 `seenGuideMask` 的同一帧被立即清回 `-1`（永远不会显示且永久消耗全账号唯一一次机会）；同时点击 `PUZZLE_BAND` 盘外空白（`L5177-L5182`）未调用 `dismissLocateSpotlight()` 与 `dismissInRunGuide()`，违背 `spec.md §2.4` 点击空白即消隐。
  - **修复要求**：
    - 从 `_settleIdleTap()` 中移除 `this.dismissInRunGuide()` 与 `this._fx.dismissLocateSpotlight()`；
    - 改为在 `_routeTap` 的 `case 'playing'` 派发**之前**（进入 `routeTraySlot` / `retrieveSelectedGroup` / `routeGridCell` / `_cancelSelectionOnVoid` 前）先调用 `this.dismissInRunGuide()` 与 `this._fx.dismissLocateSpotlight()`，清掉上一轮残留引导与暗罩，同时保留本次操作新触发的引导泡或新武装的主动寻珠三拍，并覆盖 `PUZZLE_BAND` 空白点击关闭；
    - 在 `games/beads/tests/e4-e6-locate-and-guide-ui.test.ts` 补齐**真实 `tapDesign` 链路**回归测试：真点触发 `blocked_zero_empty`（或 `tray_batch_pair`）后 `activeInRunGuideId >= 0` 存活至渲染帧；再点任意格或 `PUZZLE_BAND` 空白处后清为 `-1` 且暗罩同步清除。
  - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/e4-e6-locate-and-guide-ui.test.ts tests/flow-hint-core.test.ts tests/flow-hint-ui.test.ts`

- [x] **T-Fix-02 [P1 — 暂停面板能力摘要压托管钮底缘、未过 `frameLen` 缩放且缺渲染单测（K-186）]**：`games/beads/src/view/view-model.ts:414-422` 中 `b.text(_content.x + _content.w / 2, _content.y + 16, ...)` 使用固定 `+ 16`（未过 `frameLen(geo, ...)`）且 `UI_FONT.plateSub` 约 22px 高（`16 + 11 = 27 > 23`），上缘压入 `toggle-assist` 钮底缘（`content.y + 23`）；同时 `e4-e6-locate-and-guide-ui.test.ts` 未测暂停面板实际渲染。
  - **修复要求**：将 y 改为 `_content.y + frameLen(geo, 11)`（位于 `[0, 22]` 净空条内，既不被 `_content` 裁切、不压托管钮，又随 Q 弹同轴缩放）；在 `e4-e6-locate-and-guide-ui.test.ts` 补 `renderPlayPanel('pause', ...)` 单测验证 `apprenticeRank === 2` 绘出摘要文案且不压托管钮、`apprenticeRank === 0` 零额外文字且 `ui-golden` 15/15 零漂移。
  - **目标文件**：`games/beads/src/view/view-model.ts`、`games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/e4-e6-locate-and-guide-ui.test.ts tests/ui-golden.test.ts`

- [x] **T-Fix-03 [P1 — `HudRouter.powerupBarVisible` 死字段双源分裂（K-174）]**：`games/beads/src/game/beads-game/hud-router.ts:618` 新增了从未在 `route()` 中读取的公共字段 `powerupBarVisible = true`（`route()` 实际读的是 `this._host.powerupBarVisible`），`beads-game.ts:167` 与单测 `e4-e6-locate-and-guide-ui.test.ts:753-757` 均读写该死字段。
  - **修复要求**：删除 `HudRouter.powerupBarVisible` 死字段与 `beads-game.ts:167` 冗余赋值，保持 `HudRouterHost.powerupBarVisible` 唯一真源；将 `e4-e6-locate-and-guide-ui.test.ts:750-759` 改为走真实 `game.tapDesign(cardX, cardY)` 断言 `setPowerupBarVisible(false)` 零触发道具、`setPowerupBarVisible(true)` 正常触发。
  - **目标文件**：`games/beads/src/game/beads-game/hud-router.ts`、`games/beads/src/game/beads-game.ts`、`games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/e4-e6-locate-and-guide-ui.test.ts`

- [x] **T-Fix-04 [P1 — 白名单外 3 份旧单测随迁登记与 `tasks.md` / `checklist.md` 未勾选]**：`b94629eb7` 修改了不在 `spec.md §3` 白名单内的 3 份旧单测（`tests/flow-hint-core.test.ts`、`tests/flow-hint-ui.test.ts`、`tests/play-page.test.ts`，经盲审复核均属新规必要最小随迁，50/50 PASS），且 `tasks.md` 与 `checklist.md` 全程未勾选。
  - **修复要求**：补齐 `tasks.md`（Task 1–5 与 `T-Fix-01..05`）与 `checklist.md` 勾项；在 `checklist.md` 第 1 节如实注记上述 3 份随迁测试（待用户/二次盲审追认），并在第 3 节如实写明 `pnpm run verify` 实测 `26/27 PASS + 1 FAIL (check:cocos-mask 既有陈旧构建产物，K-243)`。
  - **目标文件**：`production/specs/beads-v4-play-locate-and-guide-ui/tasks.md`、`production/specs/beads-v4-play-locate-and-guide-ui/checklist.md`。
  - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

- [x] **T-Fix-05 [P2 — `drawOpeningTag` 首帧 `p === 0` 跳过]**：`games/beads/src/view/play-page.ts:547` 写 `if (!(p > 0) || text === '') return;`，导致新局刚武装小标当帧（`openingTagProgress === 0, openingTagText !== ''`）跳过绘制 1 帧。
  - **修复要求**：改为 `if (text === '') return;`（非激活期 `openingTagText` 恒为 `''`，默认帧/金样仍 100% 零图元），并在 `e4-e6-locate-and-guide-ui.test.ts` 补 `openingTagProgress === 0 && openingTagText !== ''` 首帧即绘断言。
  - **目标文件**：`games/beads/src/view/play-page.ts`、`games/beads/tests/e4-e6-locate-and-guide-ui.test.ts`（同步 Cocos 镜像）。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/e4-e6-locate-and-guide-ui.test.ts tests/ui-golden.test.ts`
