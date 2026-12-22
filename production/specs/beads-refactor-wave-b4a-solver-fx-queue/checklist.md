# 自检清单：Wave B4a · 抽出 `SolverFxQueue` 解环器表现队列（`WXG-T-1378`）

- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`
- **类型**：`pure-refactor`

## 白名单与范围
- [x] 已确认与 `B2b`（`WXG-T-1377`）串行合并（或独立 worktree 无冲突）。（`develop` = `origin/develop` = `db5f8f098`）
- [x] 仅新增/修改白名单文件与本包 `tasks.md` / `checklist.md`。（另经用户明确授权：`games/beads/tests/powerup-upgrade-and-flow-aura.test.ts` 5 处私有 `_solverFx` 断言适配为 `_solverFx.current`，不削弱断言）
- [x] 未修改 `snapshot-projection.ts`、`board-tap-router.ts`、`games/beads/package.json`（`K-045` / `K-224`）。
- [x] 未把 `arm()` 既有 `new Array(...).fill(-1)` 改成固定复用池（留归 Wave D `D3`）。
- [x] 未手工创建/编辑任何 `.meta` / `.scene` / `.prefab`（L1 / `K-255`）。

## 契约与铁律
- [x] `games/beads/src/game/beads-game/solver-fx-queue.ts` 行数 `<= 200`（157 行 / 1,641 tok），零导入 `beads-game.ts`（仅 `../state.js` 与 `../../config/tuning.js`）。
- [x] `beads-game.ts` 模块地图已登记 `solver-fx-queue.ts`，原本地 `SolverFxQueue` / `_armSolverFx` / `_stepSolverFx` 已清除。
- [x] `SolverFxController` 保持 `paused` 冻结、非 `playing` 作废、`while` 追帧、`console.warn`、`sprint`/`normal` 过关语义完全等价。
- [x] L2–L5 守住（无 `cc` / DOM / `wx` / `Math.random()` / UI 持态）。

## 验证与证据
- [x] `node tools/scripts/analyze-beads-arch.mjs --json`：`cycles.length === 0`（`solver-fx-queue.ts`: 157L / 1,641 tok / fanOut 2 / fanIn 1）。
- [x] `pnpm run typecheck` / `pnpm run check:arch` / `pnpm run framework:sync:check` PASS。
- [x] `vitest run tests/solver-vfx.test.ts tests/snapshot-shards.test.ts tests/ui-golden.test.ts` 全绿（3 文件 45/45；`solver-vfx` 21 用例，既有断言未削弱；`ui-golden` 15/15 零漂移）；受影响的 `powerup-upgrade-and-flow-aura.test.ts` 29/29 PASS。
- [ ] `pnpm run verify` 27/27 PASS —— 本轮实测 **26/27 PASS**：`test` 全绿（framework 809 / breakout 239 / beads 3435 passed，7 skipped），唯一 FAIL 为 `selftest:fast` 的 `check:secrets:selftest` 被沙箱拦截临时目录写（`/private/var/.../T/wxg-secrets-selftest-*/dropped.key`），非代码原因；待非沙箱复跑后勾选。
- [x] 回传完整工具调用报告表与 `git diff --stat`。

## `[R]` 人工 / 编辑器待办（未上机前禁止勾选！）
- [ ] `[R]` Cocos Creator 3.8.8 GUI 自动生成 `games/beads/cocos/assets/scripts/game/game/beads-game/solver-fx-queue.ts.meta`（`K-255`）
