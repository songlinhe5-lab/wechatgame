# 任务清单：Wave C3-R2 · `view-model.ts` 全量深拆剩余面板（`WXG-T-1395`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c3-r2-view-model-full/`（`WXG-T-1395`，Base Commit `a938037837304f0a6a905458e714c7a69f03339c`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/热路径红线，严禁改 `clear-panel.ts`、任何测试文件或 `.meta`（`K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **并行性**：与 `C5-R2c`（`WXG-T-1393`）及 `C6-R2`（`WXG-T-1394`）零文件重叠，可立即并行施工。
- **红线**：`view-model.ts <= 400L`；保留 `buy-confirm`/`fail-panel`/`banners`/`entry-helpers` 及全部公开 re-export；4 子模块零反引、零同级互引、零 `dialog-shell`/裸 hex/禁词；热路径复用槽全随迁。

## 执行步骤

- [ ] **T1**：新增 3 个单向面板模块（零反引、零同级互引、零 `dialog-shell`、零裸 hex、热路径复用槽随迁）
  - `games/beads/src/view/view-model/pause-panel.ts`（`<= 320` 行）
  - `games/beads/src/view/view-model/sprint-settle.ts`（`<= 200` 行）
  - `games/beads/src/view/view-model/finish-screen.ts`（`<= 240` 行，含 `drawConfetti`）
- [ ] **T2**：瘦身接线 `games/beads/src/view/view-model.ts`（目标 `<= 400L`）
  - 保留 `#region buy-confirm`（`'buy:scrim'`、`snap.buyConfirmPrice > 0`）、`#region fail-panel`、`#region banners`、`#region entry-helpers`。
  - 保留 `CALM_SETTLE_HINT`、`drawPauseResumePill`、`pauseAssistSubLabel`、`PlayPanelName`、`buildBeadsView`、`buildPhasePanel`、`panelOf`、`buildBeadsFrame` 全部导出；清理迁出定义与未用 import。
- [ ] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`view-model.ts <= 400L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/view-model.test.ts tests/dialog-template-play.test.ts tests/play-page.test.ts tests/settings-content.test.ts tests/artisan-orders.test.ts tests/bead-style-settings.test.ts tests/bead-style-pool.test.ts tests/skin-system.test.ts tests/bead-style-seal.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`
- [ ] **T4**：核对 `git diff --name-only` 100% 落在白名单内，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
