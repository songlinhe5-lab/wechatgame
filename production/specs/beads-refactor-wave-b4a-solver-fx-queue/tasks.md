# 任务清单：Wave B4a · 抽出 `SolverFxQueue` 解环器表现队列（`WXG-T-1378`）

- **Base Commit**：`1dc99d36731a6589db81547e8b35f74f7a9d644a`
- **串行依赖警告**：本包与 **`B2b`（`WXG-T-1377`）** 共享 `games/beads/src/game/beads-game.ts`，**须等 `B2b` 合并后再开工**（或在独立 worktree 施工后按序合并），严禁同一 worktree 并发编辑。
- **Out of Scope**：严禁改 `arm()` 既有数组分配为固定复用池（归 Wave D `D3`）；严禁改 `snapshot-projection.ts`；严禁改动 `games/beads/package.json`（`K-045`）；新增 `.meta` 严格留 `[R]` 未勾选（`K-255`）。

## 执行步骤

- [x] **T0**：确认工作树已含 `B2b` 合并提交（或独立 worktree 已隔离）。
  - 实证：`develop` / `origin/develop` = `db5f8f098`（WXG-T-1377 B2b 已合入）；未跟踪 `.meta` 与并发脏件 `games/beads/package.json` 全程未触碰。
- [x] **T1**：新增 `games/beads/src/game/beads-game/solver-fx-queue.ts`（`<= 200` 行，零环）
  - 仅导入 `../state.js` 与 `../../config/tuning.js`（严禁导入 `beads-game.ts`）。
  - 导出 `SolverFxQueue`、`SolverFxHost`、`recordSolverLand`、`SolverFxController`（`current` / `active` / `reset` / `arm` / `step`）。
  - 逐行等价搬移原 `beads-game.ts` L271–290 与 L6962–7030，保留 `new Array(...).fill(-1)` 既有分配与 `console.warn` 原文。
  - 实证：157 行 / 1,641 tok，`fanOut: 2`，`analyze-beads-arch.mjs --json` `cycles.length === 0`。
- [x] **T2**：接线 `games/beads/src/game/beads-game.ts`
  - L27–46 模块地图登记 `solver-fx-queue.ts` 并移除 L45 待拆条目。
  - 删除本地 `SolverFxQueue` 与 `_armSolverFx` / `_stepSolverFx`，清理无用 `SOLVER_*` / `solverSequenceMs` 导入（若有其他引用则保留）。
  - L518 改为 `private readonly _solverFx: SolverFxController;`，构造期一次性绑定 `SolverFxHost`。
  - 替换 L1131 / L2165 / L2176 / L3309 / L3324 / L3536 / L3595 / L4898（`_noteSolverLand` 在 `fx` 非空时调用 `recordSolverLand`）。
  - 白名单缺口经用户授权：`games/beads/tests/powerup-upgrade-and-flow-aura.test.ts` 仅将 5 处私有 `_solverFx` 读取适配为 `_solverFx.current`（断言强度不变）。
- [x] **T3**：追加 `games/beads/tests/solver-vfx.test.ts` 独立单测
  - 保留全部既有断言不削弱。
  - 新增 `SolverFxController` 单测（空列表、`kind` 透传、`paused` 冻结、非 `playing` 作废、大 `dt` 追帧、`solved===0` warn、`sprint`/`normal` 过关、`reset`）与 `recordSolverLand` 越界守卫。
  - 实证：`tests/solver-vfx.test.ts` 12 → 21 用例（新增 9）；定向 3 套件 45/45 全绿。
- [ ] **T4**：同步镜像与运行验证门禁
  - `pnpm run framework:sync`（写入 2、未变 333、删除 0）
  - `node tools/scripts/analyze-beads-arch.mjs --json`（`cycles.length === 0`，`solver-fx-queue.ts` 157 行 ≤ 200）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run framework:sync:check`（全 PASS）
  - `pnpm --filter @wxgame/beads exec vitest run tests/solver-vfx.test.ts tests/snapshot-shards.test.ts tests/ui-golden.test.ts`（45/45 PASS；`ui-golden` 15/15 零漂移）
  - `pnpm run verify` 实测 **26/27 PASS**：唯一 FAIL = `selftest:fast` 的 `check:secrets:selftest` 被本机沙箱拦截临时目录写（`/private/var/.../T/wxg-secrets-selftest-*/dropped.key`），非代码失败；其余 26 项（含 `test`：framework 809 + breakout 239 + beads 3435 passed）全绿，待非沙箱复跑确认 27/27。
- [ ] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除 `games/beads/package.json`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并附工具调用报告表回传盲审。
  - 待非沙箱 `pnpm run verify` 27/27 后一并勾选 T4/T5 并回传。
