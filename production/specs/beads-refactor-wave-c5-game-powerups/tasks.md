# 任务清单：Wave C5 · `beads-game.ts` 剥离道具协调器 `powerup-coordinator.ts`（`WXG-T-1384`）

- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`
- **并行性**：与 `C4`（`WXG-T-1383`）及 `C6`（`WXG-T-1385`）零文件重叠，可立即并行施工。
- **红线**：保留 `_openFailModal`/`_setFailConfirming`、`_powerups`、`_solverFx` 与 `_powerupInputs` 1 行转发；禁引 `../beads-game.js`；禁改任何测试文件与 `.meta`（`K-045` / `K-255`）。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/game/beads-game/powerup-coordinator.ts`（`<= 700` 行）
  - 导出 `PowerupCoordinatorHost` 与 `PowerupCoordinator`（迁入 `#region powerups-solver` 除 `_openFailModal`/`_setFailConfirming` 外全部 16 个方法）。
  - 严禁导入 `../beads-game.js`；保持 RNG 消费序、库存/购买双腿、广告锁与事件载荷 100% 等价。
- [x] **T2**：接线 `games/beads/src/game/beads-game.ts`
  - L27–46 模块地图登记 `powerup-coordinator.ts`。
  - 构造期一次性装配 `this._powerupCoord`。
  - 公开 API 与私有回调（含 `_powerupInputs` 白盒转发、`_applyPowerupUse`、`_solveMisplaced`）改为 1 行委派，清理旧实现与未用 import。
- [x] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1`、`<= 700L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/powerups.test.ts tests/powerups-account.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/solver-vfx.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T4**：核对 `git diff --name-only` 100% 落在白名单内、排除既有 7 份未跟踪 `.meta`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。
