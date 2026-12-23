# 任务清单：Wave C1-R2 · `play-page.ts` 全量深拆四渲染域（`WXG-T-1388`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c1-r2-play-page-full/`（`WXG-T-1388`，Base Commit `02124da961afaee72ce514fc9109e6ac6444ca3d`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/热路径红线，严禁动 `draw-grid.ts`、严禁在 `ux03-render-baseline.test.ts` L538–560 外改测试，严禁触碰 `.meta` 或工作区既有脏文件（`K-045` / `K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **并行性**：与 `C5-R2a`（`WXG-T-1386`）及 `C4-R2a`（`WXG-T-1387`）零文件重叠，可立即并行施工。
- **红线**：5 个 `draw-*.ts` 禁引 `../play-page.js`、彼此零同级互引；`play-page.ts` 保 exact 6 条调用序与 `export function drawGear(` 函数声明形式；零裸 hex、零 `starsTotal`、热路径零每帧分配；禁改 `draw-grid.ts` 与 `.meta`。

## 执行步骤

- [x] **T1**：扩展 `games/beads/src/view/play-page/shared.ts`（`<= 330` 行）
  - 下沉 `drawWoodFrame9s`、`hudTimerCy`、`drawGear`（严禁引 `../play-page.js` 或任何 `draw-*.ts`）。
- [x] **T2**：新增 4 个渲染子模块（均零反引、零同级互引、全量 scratch 随迁）
  - `games/beads/src/view/play-page/draw-hud.ts`（`<= 650` 行）
  - `games/beads/src/view/play-page/draw-tray.ts`（`<= 700` 行，保留 `function drawTray(` → `function drawExpandButton(` 锚点）
  - `games/beads/src/view/play-page/draw-combo-vfx.ts`（`<= 820` 行）
  - `games/beads/src/view/play-page/draw-powerup-band.ts`（`<= 520` 行）
- [x] **T3**：瘦身 `games/beads/src/view/play-page.ts`（`<= 480` 行）
  - 保留 `drawPlayPage`（含 `drawLevelEnterCurtain`）与 exact 6 条调用序。
  - 保留 `export function drawGear(...)` 薄包装函数，透传 `hudTimerCy` 与 `drawHollowOutlinedText`；清理迁出定义与未用 import。
- [x] **T4**：精准随迁 `games/beads/tests/ux03-render-baseline.test.ts`（**仅限 L538–560**）
  - 将 `drawTray` 源码守卫读取路径切至 `src/view/play-page/draw-tray.ts`（锚点与断言强度不变）。
- [ ] **T5**：同步镜像与验证门禁（除 `pnpm run verify` 的 `selftest:fast → check:secrets:selftest` 因沙箱拦截 `/var/folders` 临时文件写入 exit 1 外，其余全部 PASS；待沙箱外重跑）
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`play-page.ts <= 480L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/play-page.test.ts tests/ux03-render-baseline.test.ts tests/ui-golden.test.ts tests/bead-style-seal.test.ts tests/vfx-theme-and-tray-skins.test.ts tests/v4-urgent-hint-vfx-ui.test.ts tests/stars-total-hud.test.ts tests/flow-audit-regressions.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T6**：核对 `git diff --name-only` 100% 落在白名单内、排除工作区既有脏文件，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
