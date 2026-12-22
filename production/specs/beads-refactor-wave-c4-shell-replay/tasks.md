# 任务清单：Wave C4 · `beads-shell.ts` 剥离回放协调器 `replay-coordinator.ts`（`WXG-T-1383`）

- **Base Commit**：`8af7e371140eb167962217d1c8e3e8984ba4c6bf`
- **并行性**：与 `C5`（`WXG-T-1384`）及 `C6`（`WXG-T-1385`）零文件重叠，可立即并行施工。
- **红线**：一单仅剥回放页域（保留 `_tickBotAssist`）；禁引 `../beads-shell.js`；禁改任何测试文件与 `.meta`（`K-045` / `K-255`）。

## 执行步骤

- [ ] **T1**：新增 `games/beads/src/game/beads-shell/replay-coordinator.ts`（`<= 380` 行）
  - 导出 `ReplayCoordinatorHost` 与 `ReplayCoordinator`（迁入 11 个 `_replay*` 字段及回放页进入/步进/渲染/点击/淡出/暂停/销毁逻辑）。
  - 严格保持 `tick(dt)` 内 5 步顺序与原 L1619–1627 一致；零引 `../beads-shell.js`。
- [ ] **T2**：瘦身 `games/beads/src/game/beads-shell.ts` 为薄转发
  - 构造期一次性装配 `this._replayCoord`。
  - 委派 L848 / L985 / L1619–1627 / L1696 / L1767–1768 / L2609 及公开 `buildBotDemo` / `enterReplay` / `replayViewModel` / `tapReplay`。
  - 删除已迁出字段与私有方法，清理仅回放页使用的未用 import。
- [ ] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1`、`<= 380L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/replay-page.test.ts tests/replay-facility.test.ts tests/bot-driver.test.ts tests/meta-menu-wall.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [ ] **T4**：核对 `git diff --name-only` 100% 落在白名单内、排除既有 7 份未跟踪 `.meta`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。
