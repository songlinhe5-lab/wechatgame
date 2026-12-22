# 任务清单：Wave C2 · `meta-state.ts` 剥离体力与结算发豆经济域（`WXG-T-1381`）

- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`
- **并行性**：与 `C1`（`WXG-T-1380`）及 `C3`（`WXG-T-1382`）零文件重叠，可立即并行施工。
- **红线**：一单仅剥体力/购心/广告加心/茶歇/结算发豆一域；禁引 `../meta-state.js`；禁改 `meta-save-schema.ts`、`games/beads/package.json` 及既有未跟踪 `.meta`（`K-045`）；新增 `.meta` 严格留 `[R]` 未勾选（`K-255`）。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/game/meta-state/stamina-economy.ts`（`<= 350` 行）
  - 迁入 `ClearCoinGrant`、`dateKey`、`StaminaEconomyHost`、`StaminaEconomyController`（9 字段 + `syncFromMeta` + 全部 16 个体力/发豆读/写/判方法）。
  - 零 import `../meta-state.js`，零直接引用 `SaveManager`；保持全部事件与写档原子语义。
- [x] **T2**：改造 `games/beads/src/game/meta-state.ts` 为薄转发
  - `export type { ClearCoinGrant }` 与 `export { dateKey }` 兼容原路径。
  - 构造期一次性装配 `this._stamina`；`reloadFromStorage()` 调用 `syncFromMeta`；对应公开 getter/method 改为 1 行委派。
  - 删除已迁出的 9 个私有字段与 `_persistStamina` / `_persistClearCoins`；不动 `ShopCatController` 等其余域。
- [x] **T3**：扩展 `games/beads/tests/meta-state.test.ts`
  - 保留全部既有断言不削弱，追加 `StaminaEconomyController` 独立单测（恢复、破上限加心、茶歇、首通累计/复刷日上限、购心阶梯价与原子性）。
- [x] **T4**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、`<= 350` 行）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/meta-state.test.ts tests/beads-shell.test.ts tests/apprentice-track.test.ts tests/vfx-theme-and-tray-skins.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除 `games/beads/package.json` 与既有未跟踪 `.meta`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。
