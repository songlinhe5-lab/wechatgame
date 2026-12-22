# 任务清单：Wave C5-R2a · `beads-game.ts` 剥离流程与面板榜单协调器（`WXG-T-1386`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c5-r2a-game-flow-panels/`（`WXG-T-1386`，Base Commit `02124da961afaee72ce514fc9109e6ac6444ca3d`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/白盒红线，严禁触碰任何测试文件、`.meta` 或工作区既有脏文件（`K-045` / `K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **并行性**：与 `C4-R2a`（`WXG-T-1387`）及 `C1-R2`（`WXG-T-1388`）零文件重叠，可立即并行施工。
- **红线**：保留 `unlockAcrossArc` / `importLevel` / `applySettingsAction` / `_applyPanelAction` / `_lastStars`+`_clear*` 字段与 getter / `_reviveAvailable()` 转发；两新文件（含注释）禁含 `cycle-skin` 或 `cycle-bead-style`；禁引 `../beads-game.js`、禁同级互引、禁运行时 `view/*`；禁改任何测试文件与 `.meta`。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/game/beads-game/run-flow-coordinator.ts`（`<= 720` 行）
  - 导出 `RunFlowCoordinatorHost` 与 `RunFlowCoordinator`，等价迁入 `#region run-flow-actions`（除 `unlockAcrossArc` / `importLevel` / `applySettingsAction`）。
  - 验证：无 `import '../beads-game.js'`、无 `import './powerup-coordinator.js'`、无 `import './panels-rank-ad-coordinator.js'`、无运行时 `view/*`、无 `cycle-skin`/`cycle-bead-style` 字面量。
- [x] **T2**：新增 `games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`（`<= 700` 行）
  - 导出 `PanelsRankAdCoordinatorHost` 与 `PanelsRankAdCoordinator`，等价迁入 `#region panels-rank-ad`（不含 `_applyPanelAction`）+ `#region debug-skin-panel-api` 调试/装扮切换方法（L6173–6326）。
  - 验证：同 T1 依赖与字面量红线。
- [x] **T3**：接线 `games/beads/src/game/beads-game.ts`
  - L27–48 模块地图登记两个新文件。
  - 构造期一次性装配 `this._runFlow` 与 `this._panelsRankAd`。
  - 对应公开方法与私有回调改为 1 行委派；保留 `unlockAcrossArc` / `importLevel` / `applySettingsAction` / `_applyPanelAction` / 白盒字段与 getter / `_reviveAvailable()` 1 行转发；清理未用 import。
- [x] **T4**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、行数达标）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/camera-phase-gate.test.ts tests/save-identity-boot.test.ts tests/save-schema.test.ts tests/skin-system.test.ts tests/bead-style-settings.test.ts tests/game-view-decoupling.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/progressive-ui-and-shell.test.ts tests/run-start-stamina.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除工作区既有脏文件，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
