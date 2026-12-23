# 任务清单：Wave C4-R2a · `beads-shell.ts` 剥离元动作与展厅每日协调器（`WXG-T-1387`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c4-r2a-shell-meta-actions/`（`WXG-T-1387`，Base Commit `02124da961afaee72ce514fc9109e6ac6444ca3d`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/白盒红线，严禁触碰任何测试文件、`.meta` 或工作区既有脏文件（`K-045` / `K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`02124da961afaee72ce514fc9109e6ac6444ca3d`
- **并行性**：与 `C5-R2a`（`WXG-T-1386`）及 `C1-R2`（`WXG-T-1388`）零文件重叠，可立即并行施工。
- **红线**：`beads-shell.ts` 保留 `btn.slot` 入口、唯一 1 处 `applySettingsAction(`（经 `Host.forwardSettingsAction`）及 `_refreshDailyPrep()`/`_evaluateAndUnlockStamps()` 1 行转发；两新文件（含注释）禁含 `cycle-skin`/`cycle-bead-style`；禁引 `../beads-shell.js`、禁同级互引、禁 `.sort(`、禁 `Math.random`/`createRng`；禁改任何测试文件与 `.meta`。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/game/beads-shell/meta-action-coordinator.ts`（`<= 620` 行）
  - 导出 `MetaActionCoordinatorHost` 与 `MetaActionCoordinator`（含 `pickLevelSlot` 与 `applyMetaAction`）。
  - 原 L2789 注释改写为“设置页选项动作”，确保全文件（含注释）不含 `cycle-skin`/`cycle-bead-style`；严禁导入 `../beads-shell.js`、同级协调器或调用 `.sort(`。
- [x] **T2**：新增 `games/beads/src/game/beads-shell/gallery-daily-coordinator.ts`（`<= 500` 行）
  - 导出 `GalleryDailyCoordinatorHost` 与 `GalleryDailyCoordinator`，迁入展厅 8 方法 + 每日/备料/印章刷新 4 方法 + `#region share-prep-actions` + `#region daily-poster-pages`。
  - 严禁导入 `../beads-shell.js`、同级协调器，零 `.sort(`、零裸 hex、零 RNG。
- [x] **T3**：接线 `games/beads/src/game/beads-shell.ts`
  - 构造期一次性装配 `this._metaActions` 与 `this._galleryDaily`。
  - `_applyMetaAction` 保留 `if (btn.id === 'pick-level') return this._metaActions.pickLevelSlot(btn.slot);` 与唯一 `forwardSettingsAction: (action) => this.play.applySettingsAction(action)`。
  - 保留 `_refreshDailyPrep()` 与 `_evaluateAndUnlockStamps()` 1 行私有转发；清理旧实现与未用 import。
- [x] **T4**：同步镜像与验证门禁（非沙箱复跑：`selftest:fast` 19/19 PASS，`pnpm run verify` PASS 27 + WARN 1 观察项 `check:split-candidates` + FAIL 0，共 28 项；`test` 全量通过）
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、行数达标）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/meta-menu-wall.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts tests/phase3-final-assembly.test.ts tests/progressive-ui-and-shell.test.ts tests/cat-stamps-prep-ui.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`（须 27/27 PASS）
- [x] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除工作区既有脏文件，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
