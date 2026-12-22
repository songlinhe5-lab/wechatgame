# 自检清单：Wave B2b · BoardTapRouterHost 收口 `setBoardSelected` 写口（`WXG-T-1377`）

- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 仅修改白名单内 5 份业务/镜像/测试文件及本包 `tasks.md` / `checklist.md`。
- [x] `games/beads/src/game/beads-game.ts` 变更严格限定在 `new BoardTapRouter({ ... })` 的 L1323–1324。
- [x] 未触碰、还原或暂存 `games/beads/package.json`（`K-045` / `K-224`）。
- [x] 未修改任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）。
- [x] 零新增 `.ts` 文件（无 `[R]` `.meta` 项）。

## 契约与铁律
- [x] `BoardTapRouterHost` 声明 `readonly boardSelected: BoardAnchor | null;` 与 `setBoardSelected(anchor: BoardAnchor | null): void;`。
- [x] `board-tap-router.ts` 全文件零 `this._host.boardSelected =` 残留。
- [x] B2a 预分配缓冲（`_targetsBuf` / `_remainOrderBuf` / `_nextAnchor` / `_headTarget`）未被回退或新增热路径分配。
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [x] `pnpm run typecheck` PASS
- [x] `pnpm run check:arch` PASS
- [x] `pnpm run framework:sync:check` PASS
- [x] `vitest run tests/board-tap-router.test.ts tests/tray-batch-fill.test.ts tests/ui-golden.test.ts` 全绿（原 8 条未削弱 + 新增守卫用例通过）
- [x] `pnpm run verify` 27/27 PASS
- [x] 回传完整工具调用报告表与 `git diff --stat`
