# 任务清单：Wave C6 · `feedback-fx.ts` 剥离飞行与批量落座池 `flight-pool.ts`（`WXG-T-1385`）

- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`
- **并行性**：与 `C4`（`WXG-T-1383`）及 `C5`（`WXG-T-1384`）零文件重叠，可立即并行施工。
- **红线**：一单仅剥飞行与批量落座池一域；保留 `get _flights()`、`writeSnapshot(s: SnapshotFx)` 壳与 `systems/combo-vfx.ts` 边；禁引 `../feedback-fx.js`；禁改任何测试文件与 `.meta`（`K-045` / `K-255`）。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/game/beads-game/feedback-fx/flight-pool.ts`（`<= 550` 行）
  - 导出 `FlightSlot`、`GroupLandFx`、`TrayLandFx`、`FlightPoolHost`、`FlightPool`（10 个私有字段 + 飞行/批量落座/批音阶/快照写出逻辑）。
  - 构造期预分配定长池，热路径零新增分配；零引 `../feedback-fx.js` 与 `../../beads-game.js`。
- [x] **T2**：瘦身 `games/beads/src/game/beads-game/feedback-fx.ts` 为薄转发
  - 构造期一次性装配 `this._flightPool`。
  - 保留 `get _flights(): readonly FlightSlot[] { return this._flightPool.slots; }` 白盒兼容探针。
  - 将公开飞行/落座入口、`resetForLevel`、`stepLandings`、`_stepFlights` 与 `writeSnapshot` 对应段委派 `this._flightPool.*`，清理迁出字段与旧实现。
- [x] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1`、`<= 550L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/flow-audit-regressions.test.ts tests/group-land-fx.test.ts tests/game-view-decoupling.test.ts tests/scene-vfx.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T4**：核对 `git diff --name-only` 100% 落在白名单内、排除既有 7 份未跟踪 `.meta`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。
