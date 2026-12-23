# 任务清单：Wave C6-R2 · `feedback-fx.ts` 全量深拆三表现池（`WXG-T-1394`）

> **执行端启动指令（直接复制给 Trae / Qoder / Cursor / CodeBuddy）**：
> 请按 `wxgame-handoff-exec` 执行 `production/specs/beads-refactor-wave-c6-r2-feedback-fx-full/`（`WXG-T-1394`，Base Commit `a938037837304f0a6a905458e714c7a69f03339c`）。严格遵守 `spec.md` §4 文件白名单与 §2 静态门/白盒/热路径红线，严禁改 `flight-pool.ts`、任何测试文件或 `.meta`（`K-255`）。施工完跑全量门禁，回传工具调用报告表与 `git diff --stat`，`[R]` `.meta` 项保持 `- [ ]` 未勾选。

- **Base Commit**：`a938037837304f0a6a905458e714c7a69f03339c`
- **并行性**：与 `C5-R2c`（`WXG-T-1393`）及 `C3-R2`（`WXG-T-1395`）零文件重叠，可立即并行施工。
- **红线**：`feedback-fx.ts <= 850L`；保留 `systems/combo-vfx.ts` 运行时边、`writeSnapshot(s: SnapshotFx)`、`_flights`/`_host`/`_waveElapsedMs`/`_colorWaveElapsedMs`/`_colorWavePendingIdx`/`_deselectDrop*`/`_endgameAudioOffset` 白盒探针与字段；4 子模块零反引、零同级互引、零运行时 `view/*`、定长池构造期预分配零每帧新增分配。

## 执行步骤

- [ ] **T1**：新增 3 个单向表现池子模块（零反引、零同级互引、零运行时 `view/*`、热路径零新增分配）
  - `games/beads/src/game/beads-game/feedback-fx/wave-celebration-fx.ts`（`<= 420` 行）
  - `games/beads/src/game/beads-game/feedback-fx/combo-impact-pool.ts`（`<= 480` 行）
  - `games/beads/src/game/beads-game/feedback-fx/powerup-locate-fx.ts`（`<= 380` 行）
- [ ] **T2**：瘦身接线 `games/beads/src/game/beads-game/feedback-fx.ts`（目标 `<= 850L`）
  - 构造期一次性装配 3 新子池；`resetForLevel` / `stepPresentation` / `writeSnapshot` 统一委派 4 子池。
  - 保留 `systems/combo-vfx.ts` 运行时边、`_comboVfx`/`armCombo`/`_stepCombo`、`writeSnapshot(s: SnapshotFx)` 及全部白盒兼容探针/宿主标量字段；清理迁出字段与未用 import。
- [ ] **T3**：同步镜像与验证门禁
  - `pnpm run framework:sync`
  - `node tools/scripts/analyze-beads-arch.mjs --json`（核验 `cycles.length === 0`、零 `R-1-child-to-host`、零同级互引、`feedback-fx.ts <= 850L`）
  - `pnpm run typecheck && pnpm run check:arch && pnpm run check:es5spread && pnpm run framework:sync:check`
  - `pnpm --filter @wxgame/beads exec vitest run tests/snapshot-shards.test.ts tests/flow-audit-regressions.test.ts tests/group-land-fx.test.ts tests/game-view-decoupling.test.ts tests/scene-vfx.test.ts tests/idle-hint.test.ts tests/bead-material-feedback.test.ts tests/flow-modifiers.test.ts tests/e4-e6-locate-and-guide-ui.test.ts tests/ui-golden.test.ts`
  - `pnpm run verify`
- [ ] **T4**：核对 `git diff --name-only` 100% 落在白名单内，填写 `checklist.md`（**`[R]` `.meta` 项务必保持 `- [ ]`**）并回传工具调用报告表。

## Review Fix Queue

> 占位节：供盲审端 `wxgame-handoff-review` 按需追加 `T-Fix-01..N`。
