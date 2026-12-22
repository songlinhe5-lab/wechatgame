# 任务清单：Wave C1 · `play-page.ts` 剥离棋盘绘制 `draw-grid.ts`（`WXG-T-1380`）

- **Base Commit**：`145a3134730c7b53b1a292f134f7ba6eb0bc9767`
- **并行性**：与 `C2`（`WXG-T-1381`）及 `C3`（`WXG-T-1382`）零文件重叠，可立即并行施工。
- **红线**：一单仅剥 `drawGrid` 一域；严禁反向引 `../play-page.js`；严禁触碰 `games/beads/package.json` 及既有未跟踪 `.meta`（`K-045`）；新增 `.meta` 严格留 `[R]` 未勾选（`K-255`）。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/view/play-page/shared.ts`（`<= 250` 行）
  - 沉淀跨 `drawGrid` 与 `play-page.ts` 共用的 11 个纯工具（`PLAN_D_URGENT_GLOW`、`breathe`、`hintAlpha`、`drawIdleHintRing`、`solverLandStep`、`selectLiftScale`、`drawLiftShadowOn`、`celadonRimAlpha`、`urgentRimAlpha`、`comboBoardRect`、`comboBoardRectInto`，及共用时的 `clipXmY` / `ironBandOut`）。
  - 零 import `../play-page.js` 与 `./draw-grid.js`。
- [x] **T2**：新增 `games/beads/src/view/play-page/draw-grid.ts`
  - 迁入 `drawGrid`（导出）、`drawDashedLine`、`drawImpactEffects` 与独占辅助/scratch（保持热路径零分配、零裸 hex）。
  - 零 import `../play-page.js`。
- [x] **T3**：修改 `games/beads/src/view/play-page.ts`
  - 接入 `./play-page/draw-grid.js` 与 `./play-page/shared.js`，清理已迁出定义与未用 import。
  - 保持 `drawPlayPage` 内调用序与 `drawGear` 导出不变（保障 `tests/play-page.test.ts` 零改动通过）。
- [x] **T4**：更新 `games/beads/tests/ux03-render-baseline.test.ts`（仅限 L538–555）
  - 将 `drawGrid` 守卫读取目标切至 `src/view/play-page/draw-grid.ts`（`drawTray` 保持 `src/view/play-page.ts`），断言不削弱。
- [x] **T5**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、无 `R-1-child-to-host`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/vfx-theme-and-tray-skins.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T6**：核对 `git diff --name-only` 100% 落在白名单内、排除 `games/beads/package.json` 与既有未跟踪 `.meta`，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。
