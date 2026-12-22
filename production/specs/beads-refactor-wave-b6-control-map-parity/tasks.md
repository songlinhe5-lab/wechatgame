# Tasks: Wave B6 — `ControlMap.hitUi` 两处热区门控/参数漂移修复

> 关联 Spec：`production/specs/beads-refactor-wave-b6-control-map-parity/spec.md` ｜ Task ID：`WXG-T-1376` ｜ Base Commit：`2cc1591f8e4d9e1bd1728442250d686d432ad17b`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 `my-skills/wxgame-handoff-exec/SKILL.md` 并严格按其 SOP 执行任务 `production/specs/beads-refactor-wave-b6-control-map-parity/`（WXG-T-1376）：
1. 完整阅读 `production/specs/beads-refactor-wave-b6-control-map-parity/{spec,tasks,checklist}.md`、`production/plans/beads-refactor-baseline.md` §4/§8 B6 行，以及命中的 `K-045` / `K-224` 教训。
2. 优先检查文末 `## Review Fix Queue`：若存在未勾选的 `T-Fix-*`，先完成修复项再继续未完任务。
3. 严守 `spec.md §4` 白名单：仅改 `control-map.ts`、`beads-game.ts`（仅 `new ControlMap` 增 1 行 `get showLocateHint()`）+ 自动同步镜像 + `tests/flow-hint-ui.test.ts`；⛔ 严禁触碰 `hud-router.ts`、`panel-router.ts`、`board-tap-router.ts`、`games/beads/package.json`（K-045）或任何 `.meta`。
4. 按序完成 `## Tasks`，跑通 `framework:sync`、定向单测与 `pnpm run verify`，更新 `checklist.md` 并输出工具调用报告表。
```

## Tasks

- [ ] Task 1: 修复 `control-map.ts` 与 `beads-game.ts` 宿主接线
  - [ ] SubTask 1.1: `control-map.ts` 补 `showLocateHint` 门控与 `assistAdUsable` 第 4 参
    - **目标文件**：`games/beads/src/game/beads-game/control-map.ts`
    - **具体改法**：`ControlMapHost` 增 `readonly showLocateHint?: boolean;`；L124 补 `(this._host.showLocateHint ?? true) &&`；L136 补第 4 参 `this._host.assistAdUsable ?? true`。
    - **验证命令**：`pnpm run typecheck`
  - [ ] SubTask 1.2: `beads-game.ts` 仅补 `get showLocateHint()` 1 行接线并同步镜像
    - **目标文件**：`games/beads/src/game/beads-game.ts`、`games/beads/cocos/assets/scripts/game/**`（自动同步）
    - **具体改法**：在 `new ControlMap({ ... })` 约 L1393 `get assistAdUsable()` 旁新增 `get showLocateHint() { return self._snapshot.showLocateHint; },`；不动其他任何行。
    - **验证命令**：`pnpm run typecheck && pnpm run framework:sync && pnpm run framework:sync:check`

- [ ] Task 2: 更新回归测试与全量自验
  - [ ] SubTask 2.1: 更新 `tests/flow-hint-ui.test.ts` 并补 `paused` 托管按钮同门断言
    - **目标文件**：`games/beads/tests/flow-hint-ui.test.ts`、`production/specs/beads-refactor-wave-b6-control-map-parity/checklist.md`
    - **具体改法**：更新 L267–273 断言验证 `showLocateHint` `false/true` 与 `HudRouter` 同门；新增 `paused` 相位 `assistAdUsable` `false/true` 与 `PanelRouter` 同门断言；核对无越界文件后勾选 `checklist.md`。
    - **验证命令**：`pnpm run check:arch && pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-ui.test.ts tests/detail-pause-assist.test.ts tests/powerup-bar-m2-ui-and-shell.test.ts tests/ui-golden.test.ts && pnpm run verify`

## Task Dependencies

- Task 2 depends on Task 1

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
