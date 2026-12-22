# 交接规格：Wave B2b · BoardTapRouterHost 收口 `setBoardSelected` 写口

- **关联任务单**：`WXG-T-1377`
- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`（`develop` == `origin/develop`，Wave B Batch 1 全 5/5 闭合）
- **类型**：`pure-refactor`（零行为变化、零视觉变化、零存档变更）
- **总规划锚点**：[2026-12-21-beads-architecture-refactor-plan.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/2026-12-21-beads-architecture-refactor-plan.md)
- **Phase 0 报告锚点**：[beads-refactor-baseline.md](file:///Users/stephenhe/Development/workspace/wechatgame/production/plans/beads-refactor-baseline.md)
- **并发与串行提示**：与 **`B7`（`WXG-T-1379`）零文件重叠，可立即并行**；与 **`B4a`（`WXG-T-1378`）共享 `games/beads/src/game/beads-game.ts`**——**建议本包先合并后再跑 `B4a`**（同一 worktree 内严禁并发编辑 `beads-game.ts`）。

## 1. 目标与背景

`WXG-T-1373`（B2a）已消除 `board-tap-router.ts::tryDirectFill` 的 3 处热路径数组/对象分配，但刻意保留了 `BoardTapRouterHost` 的可变字段契约 `boardSelected: BoardAnchor | null;`。协作模块直接写宿主属性（`this._host.boardSelected = ...`）会绕过主类编排边界，削弱 L5 单向数据流可读性与审计性。

本包将 `BoardTapRouterHost.boardSelected` 收口为只读读面（`readonly boardSelected`）+ 显式命名写口 `setBoardSelected(anchor: BoardAnchor | null): void`，并在 `beads-game.ts` 构造期接线处完成等价替换。

## 2. 精确契约变更

### 2.1 `games/beads/src/game/beads-game/board-tap-router.ts`

1. `BoardTapRouterHost`（现 L36）：
   - 原：`boardSelected: BoardAnchor | null;`
   - 新：`readonly boardSelected: BoardAnchor | null;`
   - 新增：`setBoardSelected(anchor: BoardAnchor | null): void;`
2. `tryDirectFill` 内 3 处直接写回全部替换为命名写口：
   - L278：`this._host.boardSelected = null;` → `this._host.setBoardSelected(null);`
   - L343：`this._host.boardSelected = null;` → `this._host.setBoardSelected(null);`
   - L362：`this._host.boardSelected = next;` → `this._host.setBoardSelected(next);`
3. 守卫要求：全文件不得再出现 `this._host.boardSelected =`。
   - 注：B2a 已校验 `tryDirectFill` 使用预分配缓冲 `this._targetsBuf` / `this._remainOrderBuf` / `this._nextAnchor` / `this._headTarget`，本包严禁回退或修改这些缓冲逻辑。

### 2.2 `games/beads/src/game/beads-game.ts`

**仅允许修改 `new BoardTapRouter({ ... })` 装配块内 L1323–1324**，严禁触碰其他任何行：

```ts
      get boardSelected() { return self._boardSelected; },
      setBoardSelected(anchor: BoardAnchor | null) { self._boardSelected = anchor; },
```

### 2.3 `games/beads/tests/board-tap-router.test.ts`

- 更新 `makeHost` 桩对象：移除 `boardSelected` 可写 setter（或改为 getter + `setBoardSelected(anchor)` 写口），记录调用参数。
- **严禁**删减或削弱现有 8 条测试断言。
- 新增断言：
  1. `setBoardSelected` 在 `alive.length === 0`、直填清空锚点时收到 `null`，在部分消费余锚时收到更新后的 `BoardAnchor`（`next`）；
  2. 源码静态守卫：读取 `board-tap-router.ts` 断言包含 `readonly boardSelected: BoardAnchor | null;` 与 `setBoardSelected(anchor: BoardAnchor | null): void;` 且不包含 `this._host.boardSelected =`。

## 3. 文件白名单

### 允许修改
- `games/beads/src/game/beads-game/board-tap-router.ts`
- `games/beads/src/game/beads-game.ts`（**仅限 L1323–1324**）
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-tap-router.ts`（由 `pnpm run framework:sync` 自动同步）
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`（由 `pnpm run framework:sync` 自动同步）
- `games/beads/tests/board-tap-router.test.ts`
- `production/specs/beads-refactor-wave-b2b-board-tap-host/tasks.md`
- `production/specs/beads-refactor-wave-b2b-board-tap-host/checklist.md`

### 明确禁止修改
- `games/beads/package.json`（并发 Cocos 构建脏文件，严禁触碰/还原/暂存，见 `K-045` / `K-224`）
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/solver-fx-queue.ts`（归 `B4a` / `WXG-T-1378`）
- 任何 `.meta` / `.scene` / `.prefab` 文件（L1 / `K-255`）
- 任何非白名单文件

## 4. `[R]` 项与红线

- **无新增 `.ts` 文件**：本包零新增 Cocos `.meta` `[R]` 项。
- **L1–L5 红线**：不引入 `Math.random()`、不引 `cc`、不破坏热路径零分配（不新增对象/数组分配）。
- **提交纪律**：遵循 `AGENTS.md §7`（禁 `--no-verify`、禁强推、精准 `git add` 排除 `games/beads/package.json`，推送后提供 `git ls-remote` 与 `git reflog` 证据）。

## 5. 验收门禁与验证命令

```bash
pnpm run framework:sync
pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check
pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts tests/tray-batch-fill.test.ts tests/ui-golden.test.ts
pnpm run verify
```

硬指标：
- 定向单测全绿（原 8 条全部保留 + 新增 `setBoardSelected` 与静态守卫用例全绿）；
- `ui-golden.test.ts` 零漂移；
- `pnpm run verify` 27/27 PASS。
