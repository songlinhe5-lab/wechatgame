# Tasks: 阶段 2 第二单——「一气呵成」连击进结算展示与印章事件钩子

> **关联 Spec**：`production/specs/beads-phase2-combo-clear-display/spec.md`
> **关联 Checklist**：`production/specs/beads-phase2-combo-clear-display/checklist.md`
> **Task ID**：`WXG-T-1230` ｜ **Base Commit**：`aaf2264bbd8536e6ec44cb19796d14757ec1f8fd`

## 执行端启动指令（复制到 Trae / Qoder / Cursor / CodeBuddy）

```text
请先读取 my-skills/wxgame-handoff-exec/SKILL.md，然后严格按以下交接包施工：
- Spec: production/specs/beads-phase2-combo-clear-display/spec.md
- Tasks: production/specs/beads-phase2-combo-clear-display/tasks.md
- Checklist: production/specs/beads-phase2-combo-clear-display/checklist.md

硬约束提醒：
1. 严格遵守 spec.md §4 文件变更白名单（零新增 games/beads/src/**/*.ts、零改 .meta/.scene/.prefab、零改 packages/framework/**、零改 systems-index.md、零改 save-schema.ts、零改 play-page.ts、禁止触碰 ctx/savings-baseline.json）。
2. Task 1–4 完成后须先做干净树官采重抓 clear 金样本（Task 5）：先在 docs/architecture/ui-architecture-beads.md §12 新增日期戳登记行，再在干净隔离 worktree 跑 tests/ui-golden-capture.ts，确认仅 clear 1 态变（total +1 / text +1 =「行云流水 ×30」）、其余 10 态 sha 逐字节全等，且 §12 登记与夹具同笔提交以通过 check-golden-registration --staged。
3. 完成后执行 pnpm run framework:sync、定向 vitest 与全量 pnpm run verify（如实披露 PASS/SKIP/FAIL，禁止把 SKIP 报 PASS），勾选 tasks.md 与 checklist.md，commit + push 并用 git ls-remote 确认远端 hash 后提示切回规划端（wxgame-handoff-review）触发盲审。
```

---

## SubTasks

- [x] **Task 1：纯函数文案映射（`clear-panel.ts`）**
  - **目标文件**：
    - `games/beads/src/systems/clear-panel.ts`
  - **具体改法**：
    1. 从 `./sprint.js` 引入 `tierForStreak`（复用 `COMBO_STREAK_TIERS = [2, 4, 7]`，零魔法数字）。
    2. 导出 `CLEAR_COMBO_MIN_TIER = 2`、`CLEAR_COMBO_TIER2_PREFIX = '一气呵成'`、`CLEAR_COMBO_TIER3_PREFIX = '行云流水'` 与 `clearComboLabel(maxCombo: number): string`（按 `spec.md §3.1` 精确实现，非有限数 / `< 4` 返回 `''`、`4..6` 返回 `一气呵成 ×N`、`≥ 7` 返回 `行云流水 ×N`）。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts`

- [x] **Task 2：`BeadsGame` 峰值追踪、`level:cleared` 事件钩子与崩溃快照保值**
  - **目标文件**：
    - `games/beads/src/game/beads-game-types.ts`
    - `games/beads/src/game/beads-game.ts`
    - `games/beads/src/game/crash-snapshot.ts`
    - `games/beads/src/game/beads-game/crash-snapshot-io.ts`
  - **具体改法**：
    1. `beads-game-types.ts`：`BeadsEvents['level:cleared']` 末尾增量追加 `maxCombo: number; maxComboTier: number;`。
    2. `beads-game.ts`：
       - 新增 `private _maxPlaceCombo = 0;` 与只读 `get maxPlaceCombo(): number`；
       - `_armPlaceCombo` 中 `this._placeStreak += 1` 后刷新 `if (this._placeStreak > this._maxPlaceCombo) this._maxPlaceCombo = this._placeStreak;`；
       - `_breakPlaceCombo` 保持不动（不清 `_maxPlaceCombo`）；`_resetPlaceCombo` 补 `this._maxPlaceCombo = 0;`；`startSprintRun` 确保清零 `_maxPlaceCombo`；`reviveLevel` 不清零 `_maxPlaceCombo`；
       - `level:cleared` 发射处补 `maxCombo: game._maxPlaceCombo`、`maxComboTier: tierForStreak(game._maxPlaceCombo)`；
       - `_crashIO` 宿主对象补 `maxPlaceCombo` getter/setter。
    3. `crash-snapshot.ts`：`CrashSnapshot` 增 `readonly maxPlaceCombo?: number;`（`CRASH_VERSION` 维持 `1`）；`parseCrashSnapshot` 解析 `const maxPlaceCombo = nonNegInt(raw['maxPlaceCombo']) ?? 0;` 并写入返回对象。
    4. `crash-snapshot-io.ts`：`CrashSnapshotHost` 增 `maxPlaceCombo: number;`；`capture()` 写 `maxPlaceCombo: h.maxPlaceCombo`；`apply()` 在 `setupLevel`/`loadStage` 之后写回 `h.maxPlaceCombo = snapshot.maxPlaceCombo ?? 0;`。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/in-level-snapshot.test.ts tests/revive.test.ts tests/powerup-price-and-calm-mode.test.ts`

- [x] **Task 3：只读快照分片投影与结算木牌第 4 行排他渲染**
  - **目标文件**：
    - `games/beads/src/game/state.ts`
    - `games/beads/src/game/snapshot-shards.ts`
    - `games/beads/src/game/beads-game/snapshot-projection.ts`
    - `games/beads/src/game/beads-game.ts`（`_snapshotSource` 增 `get maxPlaceCombo()`）
    - `games/beads/src/view/view-model.ts`
  - **具体改法**：
    1. `state.ts`：`BeadsSnapshot` 新增 `clearMaxCombo: number;`；`createPanelShard()` 初始化 `clearMaxCombo: 0`。
    2. `snapshot-shards.ts`：`PANEL_SHARD_FIELDS` 登记 `'clearMaxCombo'`（⛔ 不进 `PLAY_SHARD_FIELDS`）。
    3. `snapshot-projection.ts`：`SnapshotSource` 增 `readonly maxPlaceCombo: number;`；`projectPanelShard` 写入 `s.clearMaxCombo = src.mode === 'normal' ? src.maxPlaceCombo : 0;`。
    4. `view-model.ts`：引入 `clearComboLabel`，在 `drawClearContent` 普通关分支（`else if (critLevel)`）按 `spec.md §3.3` 三级排他优先级绘制 `layout.hintY`（从容提示 > 差距提示 `gap > 0` > 连击小字），全部走 `frameX/frameY/frameLen/frameFont`、`GOLD_ACCENT`、`bodyFont(snap.largeText, 'sub')`、`TEXT_SHADOW_DARK`（K-186）。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/clear-panel.test.ts tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts tests/dialog-content-play.test.ts`

- [x] **Task 4：专项单测全覆盖与 Cocos 镜像同步**
  - **目标文件**：
    - `games/beads/tests/combo-clear-display.test.ts`（新增）
    - `games/beads/tests/{clear-panel,snapshot-shards,snapshot-projection}.test.ts`（按需随迁）
    - `games/beads/cocos/assets/scripts/game/**`（经 `pnpm run framework:sync` 自动生成）
  - **具体改法**：
    1. 新增 `tests/combo-clear-display.test.ts`，完整覆盖 `spec.md §6` Scenario 1–5（纯函数全边界、真输入链 K-038 断连保留峰值与 `level:cleared` payload 校验、局内零 HUD 负臂、跨关/跨模式清零与隔离、四态排他优先级、`largeText` 与 `opening` `scale ≠ 1` 缩放断言 K-186、崩溃恢复保值与老快照/非法值兼容、续时同局保值）。
    2. 运行 `pnpm run framework:sync` 同步 Cocos 镜像并用 `pnpm run framework:sync:check` 核验。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/combo-clear-display.test.ts tests/clear-panel.test.ts tests/in-level-snapshot.test.ts tests/powerup-price-and-calm-mode.test.ts tests/snapshot-shards.test.ts tests/snapshot-projection.test.ts && pnpm run framework:sync:check`

- [x] **Task 5：§12 登记、`clear` 金样本干净树官采重抓与全量门禁**
  - **目标文件**：
    - `docs/architecture/ui-architecture-beads.md`（§12 追加 1 条日期戳登记行）
    - `games/beads/tests/__fixtures__/wxg-t-298-ui-golden.json`（官采重抓）
    - `production/specs/beads-phase2-combo-clear-display/{tasks,checklist}.md`
  - **具体改法**：
    1. 先在 `docs/architecture/ui-architecture-beads.md` §12 末尾追加日期戳登记行（字形须匹配 `**视觉变更登记（2026-12-14 · WXG-T-1230 · …）**`），写明动因、改动面（仅普通关 3★/续时结算第 4 行 `hintY` 复用，零改布局/色表）、金样影响（仅 `clear` 1 态 `+1 text` = `行云流水 ×30`，其余 10 态零漂移）与真机 `[R]` 声明。
    2. 先提交 Task 1–4 代码（或以干净隔离 detached worktree 检出代码锚，遵循 K-167 / K-246），运行：
       `WXG298_SOURCE_REV=$(git rev-parse --short HEAD) node --experimental-transform-types --import=./tools/scripts/lib/ts-js-resolve.mjs games/beads/tests/ui-golden-capture.ts`
       核对仅 `clear` 1 态 `sha` 与 `total (+1)` / `kinds.text (+1)` 变化，其余 10 态逐字节全等。
    3. 将 §12 登记行与重抓夹具同笔提交（使 `check-golden-registration --staged` 自动通过），跑 `pnpm run typecheck`、`pnpm run verify`、`pnpm run ctx:check`，勾选本文件与 `checklist.md` 并推送。
  - **验证命令**：
    - `pnpm --filter @wxgame/beads exec vitest run tests/ui-golden.test.ts tests/combo-clear-display.test.ts && pnpm run verify`

---

## Dependencies
- Task 2 depends on Task 1（共用 `tierForStreak` / 文案语义）
- Task 3 depends on Task 1, Task 2
- Task 4 depends on Task 3
- Task 5 depends on Task 4

## Review Fix Queue

> 仅由 `wxgame-handoff-review` 在发现 P0 / P1 问题时追加；执行端优先处理此队列中的未勾选项。
