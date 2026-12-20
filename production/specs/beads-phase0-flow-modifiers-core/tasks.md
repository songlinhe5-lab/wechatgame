# Tasks: Beads Phase 0A — Flow Modifiers Core

> 关联 Spec：`production/specs/beads-phase0-flow-modifiers-core/spec.md` ｜ Task ID：`WXG-T-1346`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-phase0-flow-modifiers-core/`：
1. 完整阅读 `production/specs/beads-phase0-flow-modifiers-core/spec.md`、`tasks.md`、`checklist.md` 及 Spec 列出的权威来源与 `K-012/045/046/052/055/243`。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 硬白名单（绝不碰 `view/**`、`tuning/motion.ts`、`dev/harness/**`、`systems-index.md`、`timer.ts` 及并行包 0B `WXG-T-1347` 归属文件）与 `AGENTS.md §3`（L1–L5、热路径零分配、禁 Math.random()）。
4. 按依赖顺序完成 `## Tasks`，跑通 `pnpm run framework:sync`、定向 `vitest`、`pnpm run verify` 与 `ui-golden`（确认 13/13 零漂移），勾选 `checklist.md` 并输出工具调用清单。
```

## Tasks

- [ ] Task 1: 新建纯数据修饰器模块 `flow-modifiers.ts`
  - [ ] SubTask 1.1: 实现 `FlowModeKind`、`RunFlowModifiers`、`FlowModePolicy`、`FLOW_MODIFIER_CLAMPS`、`FLOW_MODE_POLICY`、`DEFAULT_RUN_FLOW_MODIFIERS`、`clampRunFlowModifiers`、`resolveRunFlowModifiers`
    - **目标文件**：`games/beads/src/systems/flow-modifiers.ts`
    - **具体改法**：严格按 `spec.md §3.1` 实现，engine-free、无 `Math.random()`、清洗 `NaN/Infinity`、冻结常量表
    - **验证命令**：`pnpm --filter @wxgame/beads typecheck`

- [ ] Task 2: 接入 `BeadsGame` 并拆除两处隐藏陷阱 + 透出 `hintStyleTier`
  - [ ] SubTask 2.1: `BeadsGame` 持有 `_flowMods` 与显式 `_idlePenalized`，改造 `_stepIdleHint` / `_resetIdleHint` / `_settleIdleTap` / `triggerLocateHint` / `_comboWindowForTier` 及 `SnapshotSource` getter
    - **目标文件**：`games/beads/src/game/beads-game.ts`
    - **具体改法**：严格按 `spec.md §3.2` 实现；确认 `tier >= 3` 连击窗增量硬短路 `0`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/idle-hint.test.ts tests/flow-hint-core.test.ts`
  - [ ] SubTask 2.2: `state.ts` / `snapshot-shards.ts` / `snapshot-projection.ts` 新增 `hintStyleTier` 并改动态冷却分母
    - **目标文件**：`games/beads/src/game/state.ts`、`games/beads/src/game/snapshot-shards.ts`、`games/beads/src/game/beads-game/snapshot-projection.ts`
    - **具体改法**：严格按 `spec.md §3.3` 实现；保持 `projectPlayShard` 单行签名行末 `{`；`showLocateHint` 维持 `false`
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts`

- [ ] Task 3: 测试补齐、镜像同步与全量自验
  - [ ] SubTask 3.1: 新建 `flow-modifiers.test.ts` 并补充回归用例覆盖 `spec.md §6` 全部 6 个场景
    - **目标文件**：`games/beads/tests/flow-modifiers.test.ts`、`games/beads/tests/idle-hint.test.ts`、`games/beads/tests/flow-hint-core.test.ts`、`games/beads/tests/snapshot-projection.test.ts`
    - **具体改法**：覆盖默认零回归、动态冷却归一化、钳位/NaN 清洗、`daily`/`sprint` 隔离、`_idlePenalized` 罚时与残局互不干扰、`dynamicStrongHintOnUrgent` 动态切 `'B'` 档、`Lv3/Lv4` 窗口恒零增量；禁止削弱既有断言
    - **验证命令**：`pnpm --filter @wxgame/beads exec vitest run tests/flow-modifiers.test.ts tests/idle-hint.test.ts tests/flow-hint-core.test.ts tests/snapshot-projection.test.ts tests/snapshot-shards.test.ts tests/ui-golden.test.ts`
  - [ ] SubTask 3.2: 同步 Cocos 镜像并跑全量门禁
    - **目标文件**：`games/beads/cocos/assets/scripts/game/**`（仅由脚本产出）
    - **具体改法**：运行 `pnpm run framework:sync` 后执行 `framework:sync:check` 与 `pnpm run verify`
    - **验证命令**：`pnpm run framework:sync && pnpm run framework:sync:check && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1
- Task 3 depends on Task 1, Task 2

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
