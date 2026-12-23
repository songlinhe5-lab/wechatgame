# 任务清单：Wave C5-R2b · `beads-game.ts` 剥离棋盘交互与逐帧步进协调器（`WXG-T-1390`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c5-r2b-game-board-step/`（`WXG-T-1390`，Base Commit `6ea7e53f1477f966033876396db647010ac6a223`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/白盒/热路径红线，严禁触碰任何测试文件、既有协调器、`.meta` 或工作区既有脏文件（`K-045` / `K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`6ea7e53f1477f966033876396db647010ac6a223`
- **并行性**：与 `C4-R2b`（`WXG-T-1391`）及 `C2-R2`（`WXG-T-1392`）零文件重叠，可立即并行施工。
- **红线**：保留 `_persistProgress()` 与 `// ───... hit testing` 注释锚、全部既有静态门与白盒权威字段；两新文件禁引 `../beads-game.js`、禁同级互引、禁运行时 `view/*`、禁含 `cycle-skin`/`cycle-bead-style`；热路径零新增每帧分配；禁改任何测试文件与 `.meta`。

## 执行步骤

- [x] **T1**：新增 `games/beads/src/game/beads-game/board-interaction-coordinator.ts`（`<= 780` 行）
  - 导出 `BoardInteractionCoordinatorHost` 与 `BoardInteractionCoordinator`，等价迁入 `#region board-tray-actions` + `#region place-persist-onboarding`（不含 `_persistProgress()` 与 `_sfx()`）。
  - 核验：零反引宿主、零同级互引、零运行时 `view/*`、零禁词、热路径零新增分配。
  - 落码注记（用户裁定 2026-12-23）：原硬指标 ≤780 与「逐字等价迁入」冲突（迁出正文即 789 行，含全部历史
    注释与空行），经拍板放宽至 **≤870**；实落 **870 行**。请规划端后续把 spec §1/§3.1/§8 的 780 口径同步改 870。
- [x] **T2**：新增 `games/beads/src/game/beads-game/step-hint-coordinator.ts`（`<= 640` 行）
  - 导出 `StepHintCoordinatorHost` 与 `StepHintCoordinator`，等价迁入 `#region step-loops-hints`（L4347–4922）。
  - 核验：同 T1 依赖与热路径红线。实落 **640 行** ≤640 ✓。
- [x] **T3**：接线 `games/beads/src/game/beads-game.ts`
  - L27–50 模块地图登记 2 个新文件。
  - 构造期一次性装配 `this._boardInteraction` 与 `this._stepHint`。
  - 对应公开方法与私有回调改为 1 行委派；保留 `_persistProgress()` + `hit testing` 注释锚、全部既有静态门与白盒字段；清理未用 import。
  - 落码注记：9 个「迁出后宿主/装配零调用者」的私有委派未保留（`_clearTraySelection` / `_stepIdleHint` /
    `_settleIdleTap` / `_armLocateHint` / `_anchorColor` / `_lightMisplaced` / `_hintBestNext` /
    `_isOnboardingActive` / `_completeOnboarding`；测试命中均为注释非调用，TS6133 亦不放行空转私有委派），
    其余有调用者方法一律 1 行委派。宿主收敛至 **4,464 行**。
- [x] **T4**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、行数达标）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/board-tap-router.test.ts tests/selection-anchor.test.ts tests/idle-hint.test.ts tests/flow-hint-core.test.ts tests/flow-audit-regressions.test.ts tests/save-identity-boot.test.ts tests/save-schema.test.ts tests/game-view-decoupling.test.ts tests/powerup-inventory-and-hourglass.test.ts tests/powerup-upgrade-and-flow-aura.test.ts tests/progressive-unlock.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`
  - 结果：arch cycles=0、R-1=0、新文件零违规；typecheck 绿；静态三门绿；定向 12 套件 12 files / 308 tests 全绿（含 ui-golden 15/15）；verify = PASS 27 ｜ WARN 1（check:split-candidates 观察项，按裁定不阻断）｜ SKIP 0 ｜ FAIL 0。
- [x] **T5**：核对 `git diff --name-only` 100% 落在白名单内、排除工作区既有脏文件，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
