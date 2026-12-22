# 任务清单：Wave C3 · `view-model.ts` 剥离过关面板 `clear-panel.ts`（`WXG-T-1382`）

- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`
- **并行性**：与 `C1`（`WXG-T-1380`）及 `C2`（`WXG-T-1381`）零文件重叠，可立即并行施工。
- **红线**：一单仅剥 `clear-panel` 一面板；禁引 `../view-model.js` 与 `dialog-shell`；严禁修改 `games/beads/package.json` 及既有未跟踪 `.meta`（`K-045`）；新增 `.meta` 严格留 `[R]` 未勾选（`K-255`）。

## 执行步骤

- [ ] **T1**：新增 `games/beads/src/view/view-model/clear-panel.ts`
  - 原样迁入 `#region clear-panel`（L843–1344）及 `CALM_SETTLE_HINT`（L676），导出 `CALM_SETTLE_HINT` 与 `drawClearPanel`。
  - 暖木色别名直接取 `WOOD_CONTROL_INK`（零裸 hex、零回指 `view-model.ts`）；严格经 `drawDialogTemplate` 绘制。
- [ ] **T2**：瘦身 `games/beads/src/view/view-model.ts`
  - 引入并 re-export `CALM_SETTLE_HINT`，调用抽出的 `drawClearPanel`。
  - 删除原 `#region clear-panel` 与 `CALM_SETTLE_HINT` 定义，清理仅 `clear-panel` 使用的未用 import。
  - 保持 `buildBeadsView`、`buildPhasePanel` 及所有其他面板零改动。
- [ ] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/view-model.test.ts tests/dialog-template-play.test.ts tests/artisan-orders.test.ts tests/bead-style-settings.test.ts tests/bead-style-pool.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [ ] **T4**：核对 `git diff --name-only` 100% 落在白名单内、排除 `games/beads/package.json` 与既有未跟踪 `.meta`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。
