# Wave B6: `ControlMap.hitUi` 两处热区门控/参数漂移修复 Spec

- **Feature**: `beads-refactor-wave-b6-control-map-parity`
- **Task ID**: `WXG-T-1376`
- **Target**: `beads`
- **Orchestration Mode**: `跨域编排子包`（Wave B Batch 1 并行包 B6，与 B1/B2a/B3/B5 白名单完全不相交，可 5 会话并行施工）
- **Change Type**: `bugfix`（修复按下腿与抬起腿热区漂移）
- **Base Commit**: `2cc1591f8e4d9e1bd1728442250d686d432ad17b`
- **Authoritative Sources**:
  - `production/plans/beads-refactor-baseline.md` §4 / §8 B6 行（`WXG-T-1368` T-Fix-01 实证）
  - `games/beads/src/game/beads-game/hud-router.ts:80` & `panel-router.ts:163`（抬起腿权威参照）
  - `knowledge/lessons/`：`K-045` / `K-224`（并发脏件隔离）、`K-142`（推送取证）、`K-265`（push 前 fetch）

## 1. Why

`WXG-T-1368` 盲审实证 `control-map.ts::hitUi`（按下腿）存在两处与 `HudRouter` / `PanelRouter`（抬起腿）的真实漂移：
1. `control-map.ts:124` 裸调 `hitLocateHintButton(x, y)`，缺失 `this._host.showLocateHint` 门控（对比 `hud-router.ts:80` 的 `playing && h.showLocateHint && hitLocateHintButton(x, y)`），导致按钮隐藏时按下腿仍误报 `'locateHint'`；
2. `control-map.ts:136` 调 `panel.hitTest(x, y, this._host.mode)`，缺失第 4 参 `this._host.assistAdUsable ?? true`（对比 `panel-router.ts:163`），导致托管广告不可用时暂停页按下腿与抬起腿热区不一致。

## 2. What Changes

- `games/beads/src/game/beads-game/control-map.ts`：
  - `ControlMapHost` 新增可选只读属性 `readonly showLocateHint?: boolean;`（缺省按 `true` 处理以兼容独立夹具）；
  - `L124` 改为 `if ((this._host.showLocateHint ?? true) && hitLocateHintButton(x, y)) return 'locateHint';`；
  - `L136` 改为 `if (phase === 'paused') return this._host.panel.hitTest(x, y, this._host.mode, this._host.assistAdUsable ?? true) ?? '';`。
- `games/beads/src/game/beads-game.ts`：
  - 仅在 `new ControlMap({ ... })`（约 L1393，`get assistAdUsable()` 旁）补接 1 行 `get showLocateHint() { return self._snapshot.showLocateHint; },`（与 `HudRouterHost` L1314 同源；`assistAdUsable` 已在 L1393 就位，无需重加）。⛔ 不改动 `beads-game.ts` 其他任何行。
- `games/beads/tests/flow-hint-ui.test.ts`：
  - 更新 L267–273 遗留漂移测试：断言 `showLocateHint === false` 时 `g._controls.hitUi(BTN_CENTER.x, BTN_CENTER.y)` 返回 `''`（与 `g._hud.route('playing', ...)` 返回 `'pass'` 同门等价），且 `showLocateHint === true` 时返回 `'locateHint'`；
  - 新增 `paused` 相位回归断言：`assistAdUsable === false` 时点击托管按钮热区，`ControlMap.hitUi` 与 `PanelRouter` 均不返回 `'assist'`；`assistAdUsable === true` 时返回 `'assist'`。
- 通过 `pnpm run framework:sync` 自动同步 2 份 Cocos 镜像（零新 `.meta`）。

## 3. 接口、数据与数值契约

- **接口变更**（向后兼容）：`ControlMapHost` 增可选字段 `readonly showLocateHint?: boolean;`（`assistAdUsable?: boolean` 已存在）。
- **同序同门不变式**：
  - `playing` 寻珠钮：`showLocateHint` 门与 `hud-router.ts:80` 完全同源；
  - `paused` 面板：`hitTest` 4 参传参与 `panel-router.ts:163` 完全同源。
- **数值与色板真源**：不涉及。

## 4. 文件变更白名单（Hard Whitelist）

### 允许新增
- 无

### 允许修改
- `games/beads/src/game/beads-game/control-map.ts`
- `games/beads/src/game/beads-game.ts`（仅 `new ControlMap` 接线 1 行 `get showLocateHint()`）
- 上述 2 文件经 `pnpm run framework:sync` 自动同步的对应 Cocos 镜像
- `games/beads/tests/flow-hint-ui.test.ts`
- `production/specs/beads-refactor-wave-b6-control-map-parity/tasks.md`
- `production/specs/beads-refactor-wave-b6-control-map-parity/checklist.md`

### 明确禁止触碰
- ⛔ `games/beads/src/game/beads-game/hud-router.ts`、`panel-router.ts`、`board-tap-router.ts`
- ⛔ `games/beads/src/game/beads-game.ts` 除 `new ControlMap` 接线 1 行外的任何代码
- ⛔ `games/beads/package.json`（并发脏件，`K-045` / `K-224`）
- ⛔ 任何 `.scene` / `.prefab` / `.meta` 文件（L1）

## 5. Out of Scope（明确不做）

- ❌ 不改造 `pressedButton()` 或其他面板路由
- ❌ 不修改 `hud-router.ts` / `panel-router.ts` 既有逻辑
- ❌ 不触碰 `board-tap-router.ts`（归 B2a / Batch 2 `B2b`）

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（`showLocateHint` 按下/抬起同门）
- **WHEN** `showLocateHint` 分别为 `false` / `true` 时点击 `BTN_CENTER`
- **THEN** `false` 时 `ControlMap.hitUi` 返 `''` 且 `HudRouter.route` 返 `'pass'`；`true` 时 `ControlMap.hitUi` 返 `'locateHint'`。

### Scenario: 正常主路径（`paused` 托管按钮 4 参同门）
- **WHEN** `paused` 相位下 `assistAdUsable` 分别为 `false` / `true` 时点击托管按钮热区
- **THEN** `false` 时 `ControlMap.hitUi` 与 `PanelRouter` 均不返 `'assist'`；`true` 时返 `'assist'`。

### Scenario: 边界 / 缺省兼容
- **WHEN** 独立单测夹具构造 `ControlMapHost` 时省略 `showLocateHint` / `assistAdUsable`
- **THEN** 缺省均按 `true` 处理，不抛错、不破坏既有夹具。

### Scenario: 全量门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check && pnpm --filter @wxgame/beads exec vitest run tests/flow-hint-ui.test.ts tests/detail-pause-assist.test.ts tests/powerup-bar-m2-ui-and-shell.test.ts tests/ui-golden.test.ts && pnpm run verify`
- **THEN** 全部通过，`ui-golden` 15/15 零漂移。
