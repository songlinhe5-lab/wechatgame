# Tasks: 拼豆心流提示核心（智能续选连招 + 停顿/残局兜底 + 托盘再点定位）

> 关联 Spec：`production/specs/beads-flow-hint-core/spec.md` ｜ Task ID：`WXG-T-1205`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-flow-hint-core/`：
1. 完整阅读 `production/specs/beads-flow-hint-core/spec.md`、`tasks.md`、`checklist.md` 及 Spec 中列出的权威来源与 `K-0NN` 教训（特别注意 K-045/K-052/K-055/K-243/K-244）。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 文件变更白名单与 `AGENTS.md §3`（L1–L5、热路径零分配、禁止 Math.random()）；不得触碰 `§5 Out of Scope`、`play-page.ts`、金样本夹具与工作树存量改动（`themes.meta` / `package.json`）；若必须改动白名单外文件，立即停下回报。
4. 按依赖顺序逐项完成 `## Tasks`，每项跑通对应验证命令后再勾选 `[x]`；收尾运行 `pnpm run framework:sync`、`pnpm run typecheck`、`pnpm run check:arch`、`pnpm run check:es5spread`、定向 vitest 与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [x] Task 1: 表现层提示常量与纯函数决策器升级
  - [x] SubTask 1.1: 在 `motion.ts` 新增 5 个提示/续选常量（不进 `§3`）
    - **目标文件**：`games/beads/src/config/tuning/motion.ts`
    - **具体改法**：按 `spec.md §3.1` 新增并导出 `SMART_URGENT_FREE_SLOTS = 2`、`IDLE_HINT_SELECTED_DELAY_MS = 4500`、`IDLE_HINT_ENDGAME_MAX_MISPLACED = 6`、`IDLE_HINT_ENDGAME_DELAY_MS = 3500`、`LOCATE_PULSE_MS = 700`（附注释说明 K-052 表现层口径，不碰 `systems-index.md`）。
    - **验证命令**：`pnpm run typecheck && pnpm run check:frozen-values`
  - [x] SubTask 1.2: 升级 `smart-select.ts` 连招决策树（腾槽优先 + 盘内视口直填）
    - **目标文件**：`games/beads/src/systems/smart-select.ts`
    - **具体改法**：按 `spec.md §3.2` 使用模块级静态 `Int16Array(32)` 复写（热路径零堆分配），实现档①托盘综合择优（视口内 → 清空整组 → 濒满腾槽数 → 最近切比雪夫距 → 行主序）与档②盘内视口可直填错位珠连招，保留档③末组收尾与 Path B。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts`
  - [x] SubTask 1.3: 在 `idle-hint.ts` 新增 `pickActiveLocateTarget` 与 `pickBestNextHint`
    - **目标文件**：`games/beads/src/systems/idle-hint.ts`
    - **具体改法**：按 `spec.md §3.3` 导出 `LocateTargetKind`、`LocateTarget`、`pickActiveLocateTarget`（带内优先最近空格 → 否则最近挡路豆，严守 K-055）与 `pickBestNextHint`（托盘可放 → 盘面可直填 → 闭环挖洞，供包 2 复用），全程零堆分配、色号 `1..30` 守卫。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts`

- [x] Task 2: 相机通用聚焦、FX 定位脉冲通道与快照分片
  - [x] SubTask 2.1: 扩展 `FeedbackFx`、`BeadsSnapshot` 与 `FX_SHARD_FIELDS`
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/feedback-fx.ts`
    - **具体改法**：按 `spec.md §3.7` 在 `BeadsSnapshot` 与 `FX_SHARD_FIELDS` 新增 `locatePulseRow/Col/ColorIdx/Progress`（初值 `-1/-1/0/0`）；在 `FeedbackFx` 实现 `armLocatePulse`、`clearLocatePulse`、`update` 推进（`LOCATE_PULSE_MS` 到点归位）并在 `writeSnapshot` 完整写出。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts`
  - [x] SubTask 2.2: `BoardCameraController` 新增 `focusCell` 与屏外挡路豆箭头
    - **目标文件**：`games/beads/src/game/beads-game/board-camera-controller.ts`
    - **具体改法**：按 `spec.md §3.4` 抽出 `focusCell(row, col)`（`centerOffscreenTarget` 复用它）；扩展 `_refreshOffscreenArrow` 在选中色盘面 0 空格时扫描并指向屏外最近挡路豆。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/camera-feel.test.ts tests/camera-glide-panorama-fixes.test.ts`

- [x] Task 3: 触摸路由托盘再点定位 + 选中停顿/残局加速 + 续选脉冲接线
  - [x] SubTask 3.1: `BoardTapRouter` 接入 `selected` 槽再点定位路由
    - **目标文件**：`games/beads/src/game/beads-game/board-tap-router.ts`
    - **具体改法**：按 `spec.md §3.5` 在 `BoardTapRouterHost` 新增 `locateSelectedTrayTarget(): void`；`routeTraySlot` 在 `traySlot.state === 'selected'` 时调用 `locateSelectedTrayTarget()` 并提前返回，保持 `selectTraySlot` 低层幂等不变。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/selection-anchor.test.ts`
  - [x] SubTask 3.2: `BeadsGame` 接线 `locateSelectedTrayTarget`、选中停顿 4.5s、残局 3.5s 与续选脉冲
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：按 `spec.md §3.5`、`§3.6` 接线 `_locateScratch`、`locateSelectedTrayTarget()`、`_stepIdleHint`（选中态 4.5s 单次兜底 + 残局 ≤6 颗首轮 3.5s 加速）、`_runSmartSelect` 续选后挂 `armLocatePulse`、离开 `playing`/换关清 `locatePulse` 与 `_selectedIdleMs`。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/smart-cadence.test.ts tests/idle-hint.test.ts`
  - [x] SubTask 3.3: 按 `K-053` 同步 `input-control.md` §2.1 路由 4a 说明
    - **目标文件**：`games/beads/design/gdd/input-control.md`
    - **具体改法**：在 §2.1 路由 4a 补记「已选中托盘槽再次轻点 ⇒ 雷达聚焦定位（不改低层 `selectTraySlot` 幂等）」，严禁修改任何 `##` / `###` 标题行。
    - **验证命令**：`pnpm run ctx:check`

- [x] Task 4: 新增全场景单测、镜像同步与全量门禁验收
  - [x] SubTask 4.1: 编写 `flow-hint-core.test.ts` 覆盖 `spec.md §6` 全部 7 个场景
    - **目标文件**：`games/beads/tests/flow-hint-core.test.ts`（并核查 `smart-cadence.test.ts` / `idle-hint.test.ts` 兼容）
    - **具体改法**：逐条验证 Scenario 1–7（含腾槽择优、盘内直填连招、托盘再点聚焦、低层幂等、4.5s 选中停顿不重复、3.5s 残局加速 vs 20s 罚时、屏外挡路箭头、边界越界与零金样漂移）。
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-core.test.ts tests/smart-cadence.test.ts tests/idle-hint.test.ts tests/ui-golden.test.ts`
  - [x] SubTask 4.2: 同步 Cocos 镜像并跑通全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（仅 `framework:sync` 产物）
    - **具体改法**：执行 `pnpm run framework:sync`，核对 `git status` 严格在白名单内，跑全套检查与 `verify`；更新 `checklist.md`。
    - **验证命令**：`pnpm run framework:sync:check && pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。

- [ ] `T-Fix-01` **[P1]** `games/beads/src/systems/idle-hint.ts:710-739` — `pickBestNextPass` 将档②（盘面已有同色洞可直填）与档③（拿开露闭环洞）写在同一个行主序循环里并立即 `return true`，导致当档③格行主序靠前（如 `(0,0)`）而档②格靠后（如 `(1,0)`）时优先级倒挂、错误返回档③（违背 `spec.md §3.3`「①托盘可放 → ②盘面直填 → ③闭环挖洞」）；此外 `pickBestNextHint` 两趟均无解返回 `false` 时未调 `writeInvalidTarget(out)` 清空复用槽残留；顺手订正 `idle-hint.ts:572` 与 `input-control.md:30` 注释/文案中「该色珠占据他色格」为「他色珠占据该色格」（P2 口径对齐）。
  - **目标文件**：`games/beads/src/systems/idle-hint.ts`、`games/beads/design/gdd/input-control.md`、`games/beads/tests/flow-hint-core.test.ts`（同步 `pnpm run framework:sync` 镜像）
  - **修改要求**：
    1. `pickBestNextPass` 扫描盘面时，命中档②立即写入 `out` 并 `return true`；命中首个档③仅记录标量 `(t3Row, t3Col, t3Color)` 不早退，全盘无档②时再写入档③并 `return true`（零堆分配）；
    2. `pickBestNextHint` 两趟均未命中时调用 `return writeInvalidTarget(out);`；
    3. 订正 `idle-hint.ts:572` 与 `input-control.md:30` 的挡路豆描述为「他色珠占据该色格」；
    4. 在 `flow-hint-core.test.ts` 新增回归用例：同盘 `(0,0)` 为档③闭环错位珠、`(1,0)` 为档②可直填错位珠且 `freeCount > 0`，断言 `pickBestNextHint` 必选 `(1,0)`（档②）；并断言无解时 `out` 被重置为 `-1/-1/-1/0`。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-core.test.ts tests/idle-hint.test.ts`

- [ ] `T-Fix-02` **[P1]** `games/beads/src/game/beads-game.ts:3540-3585` — 部分落子或部分取回导致同色残余锚继续保持（如托盘 4 颗色 2 落掉 1 颗后仍选中色 2，`key === _lastSelectedKey`）时，`_selectedIdleMs` 与 `_selectedIdleFired` 未清零（违背 `spec.md §3.6`「成功落子/取回 ⇒ 归零 `_selectedIdleMs = 0; _selectedIdleFired = false;`」），造成刚落子后 0.3s 误弹脉冲或此前已触发过一次后该组残余永久失去 4.5s 防卡壳兜底；同时 `_setupLevel` 换关/重试复位点漏清 `_lastSelectedKey / _selectedIdleMs / _selectedIdleFired`。
  - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/tests/flow-hint-core.test.ts`（同步 `pnpm run framework:sync` 镜像）
  - **修改要求**：
    1. 在 `BeadsGame` 新增私有方法 `_resetSelectedIdle(resetKey = false): void`（清 `_selectedIdleMs = 0; _selectedIdleFired = false;`，`resetKey` 为真时同步清 `_lastSelectedKey = 0`）；
    2. 在 `_placeSelected` 成功落子分支（`case 'placed'`）、`retrieveSelectedGroup` 成功取回 ≥1 颗时、`_onOnboardingDirectFill` / 直填落盘后调用 `_resetSelectedIdle()`；在 `_setupLevel`（紧邻 `_resetIdleHint()`）与离开 `playing` 门调用 `_resetSelectedIdle(true)`；
    3. 在 `flow-hint-core.test.ts` 新增回归用例：托盘持有 3 颗同色珠并选中，先等满 4.5s 触发脉冲（`_selectedIdleFired = true`）并等脉冲自清，再落 1 颗进 1 格空洞（同色残余 2 颗仍选中），推进 4.4s 不应提前触发，越过 4.5s 后再次触发新定位脉冲。
  - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-core.test.ts tests/smart-cadence.test.ts tests/idle-hint.test.ts && pnpm run framework:sync:check && pnpm run verify`
