# 任务清单：Wave B2b · BoardTapRouterHost 收口 `setBoardSelected` 写口（`WXG-T-1377`）

- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`
- **依赖关系**：与 `B7`（`WXG-T-1379`）可并行；**与 `B4a`（`WXG-T-1378`）共享 `beads-game.ts`，本包优先合并，禁止同一 worktree 并发编辑 `beads-game.ts`**。
- **红线**：严禁改动 `games/beads/package.json`（`K-045`）；零新增 `.ts` 文件（无新增 `.meta` `[R]`）。

## 执行步骤

- [ ] **T1**：修改 `games/beads/src/game/beads-game/board-tap-router.ts`
  - `BoardTapRouterHost` L36 改为 `readonly boardSelected: BoardAnchor | null;`，新增 `setBoardSelected(anchor: BoardAnchor | null): void;`。
  - 将 `tryDirectFill` 内 3 处 `this._host.boardSelected = ...`（原 L278 / L343 / L362）全部替换为 `this._host.setBoardSelected(...)`。
  - 确认全文件零 `this._host.boardSelected =` 残留，且不回退 B2a 预分配缓冲。
- [ ] **T2**：修改 `games/beads/src/game/beads-game.ts`（**仅限 L1323–1324**）
  - 保留 `get boardSelected() { return self._boardSelected; },`。
  - 将 `set boardSelected(v: BoardAnchor | null) { self._boardSelected = v; },` 替换为 `setBoardSelected(anchor: BoardAnchor | null) { self._boardSelected = anchor; },`。
- [ ] **T3**：更新 `games/beads/tests/board-tap-router.test.ts`
  - 适配 `makeHost` 桩提供只读 `boardSelected` + `setBoardSelected(anchor)`。
  - 保留原有 8 条测试断言不削弱。
  - 新增 `setBoardSelected` 调用校验（清空 `null` 与更新 `next`）与源码静态守卫（断言 `readonly boardSelected` 且无 `this._host.boardSelected =`）。
- [ ] **T4**：同步镜像与运行验证门禁
  - `pnpm run framework:sync`
  - `pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts tests/tray-batch-fill.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [ ] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除 `games/beads/package.json`，填写 `checklist.md` 并附工具调用报告表回传盲审。
