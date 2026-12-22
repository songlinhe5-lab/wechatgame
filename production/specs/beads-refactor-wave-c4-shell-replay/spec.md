# 交接规格：Wave C4 · `beads-shell.ts` 剥离回放协调器 `replay-coordinator.ts`

- **关联任务单**：`WXG-T-1383`
- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`（`develop` == `origin/develop`，Wave C Batch 1 全 3/3 包已闭环）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并行性**：与 `C5`（`WXG-T-1384`）及 `C6`（`WXG-T-1385`）**零文件重叠，可立即并行开工**。

## 1. 目标与背景

`games/beads/src/game/beads-shell.ts`（现 4,308L / ~98.7k tok）中的回放页面域包含 11 个 `_replay*` 私有字段（L396–417）、`#region replay-system`（L1806–2054）及散布于 `update` / `onHide` / `dispose` 的回放钩子。本包将其抽出为独立单向协作模块 `games/beads/src/game/beads-shell/replay-coordinator.ts`（目标 `<= 380` 行 / ~7.5k tok），`BeadsShell` 公开 API 100% 保持原样薄转发，将回放功能编辑工作集从 ~98.7k tok 降至 ~7.5k tok（-92%）。

**Out of Scope**：不拆 `_tickBotAssist`（保留在 `beads-shell.ts`，属对局托管）；不拆 `daily` / `shop` / `progression` / `meta-action-dispatch`（一单仅剥 1 域）。

## 2. 精确契约设计

### 2.1 新增 `games/beads/src/game/beads-shell/replay-coordinator.ts`（目标 `<= 380` 行）

依赖红线：**严禁 `import` `../beads-shell.js`**（确保 `cycles = 0`、`R-1-child-to-host = 0`；允许 `import type { BeadsGame } from '../beads-game.js'` 同层类型引用）。

- 导出 `ReplayCoordinatorHost`（最小单向宿主接口）：
  - `readonly screen: ShellScreen;`
  - `readonly wallBaseLevels: readonly BeadsLevelRaw[];`
  - `readonly play: BeadsGame;`
  - `readonly services: GameServices | null;`
  - `readonly pointer: { x: number; y: number };`
  - `readonly replayRecorder: ReplayRecorder;`
  - `resetPhaseTo(screen: ShellScreen): void;`
  - `syncPlayPhase(): void;`
  - `cancelPageFx(): void;`
- 导出 `class ReplayCoordinator`：
  - 持有 11 个原 `_replay*` 私有字段：`_player`、`_fxDir`、`_fxT`、`_hint`、`_hintMs`、`_seeking`、`_metricsBuf`、`_returnScreen`、`_vm`、`_pauseModal`、`_pauseWasPlaying`。
  - 公开方法（与原实现逐行等价）：
    - `get viewModel(): Readonly<ReplayViewModel>`
    - `buildBotDemo(levelIndex?: number): ReplayRecording | null`
    - `enter(source: 'own-last' | 'bot-demo', levelIndex?: number): boolean`
    - `tick(dt: number): void`（顺序严格保持：`_pauseModal.update` → `_player?.tick` → `_stepReplayFx` → `_hintMs` 衰减 → `_readReplayInput`，对齐原 L1619–1627）
    - `render(builder: RenderModelBuilder): void`
    - `tap(x: number, y: number): boolean`
    - `pauseForHide(): void`
    - `dispose(): void`

### 2.2 修改 `games/beads/src/game/beads-shell.ts`

- 构造期一次性装配 `private readonly _replayCoord: ReplayCoordinator;`（零每帧分配）。
- L848 `onReplayRequest`、L985 `replay: (b) => ...`、L1619–1627 `update` 回放段、L1696 `onHide`、L1767–1768 `dispose`、L2609 `bot-demo` 与公开 `buildBotDemo` / `enterReplay` / `replayViewModel` / `tapReplay` 全部 1 行委派 `this._replayCoord.*`。
- 删除迁出的 11 个私有字段与私有方法，清理仅被回放页使用的未用 import；保留 `ReplayRecorder` 及 `btn.slot` / `applySettingsAction` 零改动（保 `meta-menu-wall` 与 `bead-style-settings` 静态门绿）。

## 3. 文件白名单

### 允许新增
- `games/beads/src/game/beads-shell/replay-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/replay-coordinator.ts`（`pnpm run framework:sync` 自动生成）

### 允许修改
- `games/beads/src/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`（`pnpm run framework:sync` 自动同步）
- `production/specs/beads-refactor-wave-c4-shell-replay/tasks.md`
- `production/specs/beads-refactor-wave-c4-shell-replay/checklist.md`

### 明确禁止修改
- 任何测试文件（本包零断言迁移需求）
- `games/beads/src/game/beads-game.ts`（归 `C5`）、`games/beads/src/game/beads-game/feedback-fx.ts`（归 `C6`）
- 任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）及工作区既有 7 份未跟踪 `.meta`（`K-045`）

## 4. `[R]` 人工 / 编辑器待办（必须保留 `- [ ]` 未勾选）

- **`[R]`**：`games/beads/cocos/assets/scripts/game/game/beads-shell.meta`、`beads-shell/replay-coordinator.ts.meta` 须待 Cocos Creator 3.8.8 GUI 自动生成；**禁止手工伪造 `.meta`**，收口时**必须保持 `- [ ]` 未勾选**（`K-255`）。

## 5. 验收门禁与验证命令

```bash
pnpm run framework:sync
node tools/scripts/analyze-beads-arch.mjs --json
pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/replay-page.test.ts tests/replay-facility.test.ts tests/bot-driver.test.ts tests/meta-menu-wall.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：`cycles.length === 0`、零 `R-1-child-to-host`、`replay-coordinator.ts <= 380` 行、定向 6 套件全绿、`pnpm run verify` 27/27 PASS。
