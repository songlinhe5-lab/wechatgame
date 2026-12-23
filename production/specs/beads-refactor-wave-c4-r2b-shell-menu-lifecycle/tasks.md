# 任务清单：Wave C4-R2b · `beads-shell.ts` 终拆菜单流与渐进过渡域（`WXG-T-1391`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c4-r2b-shell-menu-lifecycle/`（`WXG-T-1391`，Base Commit `6ea7e53f1477f966033876396db647010ac6a223`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/白盒红线，顺收 `meta-action-coordinator.ts` L41–42 重复声明行；严禁触碰任何测试文件、`.meta` 或工作区既有脏文件（`K-045` / `K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **并行性**：与 `C5-R2b`（`WXG-T-1390`）及 `C2-R2`（`WXG-T-1392`）零文件重叠，可立即并行施工。
- **红线**：`beads-shell.ts <= 1,750L`；保 `PhaseRouteBinder`/`buildMetaView`/`renderPlayPage`/`btn.slot`/唯一 `applySettingsAction(`/白盒转发与字段；7 个协调器零反引、零同级互引、零 `.sort(`、零 RNG、零禁词；禁改任何测试文件与 `.meta`。

## 执行步骤

- [x] **T1**：新增 4 个单向协调模块（均零反引、零同级互引、零 `.sort(`、零 RNG、零禁词）
  - `games/beads/src/game/beads-shell/menu-start-coordinator.ts`（`<= 460` 行）
  - `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`（`<= 480` 行）
  - `games/beads/src/game/beads-shell/progressive-transition-coordinator.ts`（`<= 450` 行）
  - `games/beads/src/game/beads-shell/shell-init-coordinator.ts`（`<= 430` 行）
- [x] **T2**：清理 `WXG-T-1387` P2-1
  - 删除 `games/beads/src/game/beads-shell/meta-action-coordinator.ts` L41–42 重复声明的 `finishMaterialTrialRewarded/Dismissed/Error` 行（仅此 1 行）。
- [x] **T3**：瘦身接线 `games/beads/src/game/beads-shell.ts`（目标 `<= 1,750L`）
  - 构造期一次性装配 4 个新协调器；`init(services)` 与对应方法改 1 行委派。
  - 保留 `PhaseRouteBinder` / 唯一 `buildMetaView(` / 唯一 `renderPlayPage(` / `_uiRoot.draw` / `btn.slot` / 唯一 `applySettingsAction(` / `_metaViewData` / `_onProgressiveClear` / `_refreshDailyPrep` / `_evaluateAndUnlockStamps` 及既有白盒字段。
- [x] **T4**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、行数达标）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/beads-shell.test.ts tests/meta-menu-wall.test.ts tests/bead-style-settings.test.ts tests/skin-system.test.ts tests/phase3-final-assembly.test.ts tests/progressive-ui-and-shell.test.ts tests/poster-share.test.ts tests/arc-ticket-gate.test.ts tests/arc-stamina-refill.test.ts tests/dialog-template-menu.test.ts tests/powerup-upgrade-ui-and-aura-shell.test.ts tests/ux04-stress-probe.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`
- [x] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除工作区既有脏文件，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
