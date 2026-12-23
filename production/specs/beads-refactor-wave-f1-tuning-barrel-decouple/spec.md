# Wave F1 · `config/tuning.ts` barrel 去耦与扇入棘轮 Spec

- **Feature**: `beads-refactor-wave-f1-tuning-barrel-decouple`
- **Task ID**: `WXG-T-1410`
- **Target**: `beads`（另含 `tools/scripts/check-architecture.mjs` 与 `arch-baseline.json`）
- **Task Type**: `pure-refactor`（零玩法数值/导出语义变化；测试与工具脚本可继续走 barrel）
- **Orchestration Mode**: `跨域编排子包`（Wave F Batch 4 · **先于 F6 串行**；与 F6 白名单在守卫脚本/基线上有交集，禁止并行）
- **Base Commit**: `c50b1e54c2f1375f3711d5a6f327fa2031ddfc44`（签发锚。并发入库 `ca2eedb6d` / `c50b1e54c` 后按 `K-051` 复测：官方扇入仍为 140 / 132，宿主仍 2,115L / 32,911 tok）
- **用户拍板（2026-12-24）**：
  1. 本波只签发 F1 与 F6；`beads-game.ts` 收到 `<1,000L` 的非纯搬迁推迟到后续波。
  2. F1 先做 barrel 去耦；F6 等 F1 闭合后再开工。
- **Authoritative Sources**:
  - `production/plans/2026-12-21-beads-architecture-refactor-plan.md`（v3.0 §5.5.1 第 2 条、§5.5.2 Batch 4、§5.5.3）
  - `games/beads/design/gdd/systems-index.md` §3（冻结常量唯一真源；本单不改数值）
  - `tools/scripts/analyze-beads-arch.mjs`（`tuningBarrelFanIn` 官方口径）
  - 命中教训：`K-045`、`K-046`、`K-051`、`K-053`、`K-183`、`K-243`
- **上下文读取预算声明**：140 个 src importer **各只读含 `config/tuning` 的 import 行**（≈ 11k tok）+ `config/tuning.ts` 与 38 个 `config/tuning/**/*.ts` 的 export 面定点读（≈ 8k tok）+ `beads-game.ts` **仅 L1–90**（≈ 1.5k tok）+ `check-architecture.mjs` 分段读 selftest / E1 扫描（≈ 4k tok）+ `analyze-beads-arch.mjs` L440–471（≈ 0.6k tok）≈ **25k tok**（低于 60k）。禁止整读 `beads-game.ts`（2,115L / 32,911 tok）或 140 个 importer 全文。

## 1. Why

`games/beads/src/config/tuning.ts` 仍是 33 行 re-export barrel。规划立项时写扇入 `144→≤40`；按 `K-051` 在签发 HEAD 复测，官方口径是 `node tools/scripts/analyze-beads-arch.mjs --json` 的 `tuningBarrelFanIn.count = 140`、`runtimeCount = 132`（`fanInTop` 的 148 / 134 是另一套边计数，**不得**当本单门禁）。高扇入 barrel 抹平真实依赖边界。本单把 src 侧引用改到声明符号的 tuning 子文件，并把上限钉进架构守卫。

## 2. What Changes

- 将 `games/beads/src` 内对 `config/tuning.ts` 的引用从 **140** 降到 **≤ 40**；`game/beads-game.ts` L71 / L73 两处 barrel 导入必须退出。
- `config/tuning.ts` barrel **保留**，继续给测试、工具脚本、Cocos 宿主脚本和公共入口做兼容门面。
- `arch-baseline.json` 新增 `tuningBarrelMaxFanIn: 40`；`check-architecture.mjs` 新增与官方口径一致的扇入棘轮（超限 FAIL），并补 `--selftest`。

## 3. 接口、数据与数值契约

### 3.1 官方计数口径（硬门）
- 真源命令：`node tools/scripts/analyze-beads-arch.mjs --json`，读取 `tuningBarrelFanIn.count`。
- 该口径只统计 `games/beads/src/**` 里指向 `config/tuning.ts` 的 importer 文件数（含 `import type`；同一文件多行只计 1）。
- 签发实测：**140**。规划旧值 144 作废。验收：`count ≤ 40` 且 `runtimeCount ≤ 40`。
- `fanInTop` 里 `config/tuning.ts` 的 `fanIn: 148` **不是**本单门禁。

### 3.2 改写规则
1. 每个被改写文件：把从 barrel 取用的名字，改到**声明该符号的叶子文件** `config/tuning/<subfile>.js`。`board.ts` / `menu.ts` / `motion.ts` / `gameplay.ts` 若只是再导出，不得当作落点；符号本体若就在薄桶文件内（例如 `board.ts` 的接缝常量、`gameplay.ts` 的难度/时长常量），才允许直连该薄桶。
2. 同一符号若在多个 tuning 文件导出，停工回报，禁止猜。
3. 相对路径按 importer 所在目录计算；`import type` 保持 type-only。
4. 禁止新建任何替代 barrel；禁止改符号名、禁止改数值、禁止改运行逻辑。
5. **必须退出 barrel**：`games/beads/src/game/beads-game.ts`（现 L71 `PANEL_IN_MS`、L73 超长单行）。
6. **允许留在剩余 ≤40 名额**：`games/beads/src/index.ts` 的 `export * from './config/tuning.js'`（公共入口兼容）。其余名额优先留给「直连后会突破该文件当前 `fileRatchets` 行数/tok 上限」的 importer。本单 **禁止放宽** 任何既有棘轮。
7. 改写后每个 importer 仍须通过既有静态门；`save-schema.test.ts` 对 `beads-game.ts` 的 `levelIdentityKeys(` 计数等字符串门不得被 import 重排破坏。

### 3.3 守卫契约
- `arch-baseline.json` 新增顶层字段 `tuningBarrelMaxFanIn`，值锁定 **40**。
- `check-architecture.mjs` 新增纯函数（生产扫描与 `--selftest` 共用）：统计 `games/beads/src` 内指向 `config/tuning.ts` 的唯一 importer 数；`count > baseline.tuningBarrelMaxFanIn` ⇒ `R-9-tuning-barrel-fan-in` **FAIL**。
- `--selftest` 至少 3 条：低于上限放行、超过上限命中、`import type` 计入 count。
- 结构自检：既有 `legacySiblingEdges !== 7` / `legacyBackwardEdges !== 10` / `fileRatchets !== 42` **保持精确相等**（`1e0cdf679`，禁止改成 `>`）。若本单未增删棘轮键，42 不变。新增对 `tuningBarrelMaxFanIn !== 40` 的精确断言。
- `--selftest` 收尾仍须 `FAIL = 0`；PASS 数因新增用例上升，签发时基线为 **85**。

### 3.4 硬约束
- **零改测试**：`games/beads/tests/**` 继续 `from '../src/config/tuning.js'`。
- 不改 `systems-index.md` §3 任何数值。
- 存量/环境红只报不修（`K-243`）；开工前 `git fetch`（`K-183`）。
- L1 禁手造或暂存 `.meta`。

## 4. 文件变更白名单（Hard Whitelist）

> 执行端仅允许新增或修改以下列明路径。140 个 importer 以签发时 `tuningBarrelFanIn.importers` 为准；若开工复测名单漂移，先停工回报，禁止自行扩名单。

### 允许新增
- 无（不新增业务源文件）

### 允许修改
- 下列 140 个当前 barrel importer（及其 Cocos 镜像 `.ts`）：
- `games/beads/src/bot/driver.ts`
- `games/beads/src/bot/observe.ts`
- `games/beads/src/bot/types.ts`
- `games/beads/src/config/audio-voices.ts`
- `games/beads/src/config/bead-charset.ts`
- `games/beads/src/config/bead-styles/registry.ts`
- `games/beads/src/config/levels.ts`
- `games/beads/src/config/menu-carousel.ts`
- `games/beads/src/entities/tray.ts`
- `games/beads/src/game/beads-game-types.ts`
- `games/beads/src/game/beads-game.ts`
- `games/beads/src/game/beads-game/bead-conservation.ts`
- `games/beads/src/game/beads-game/board-camera-controller.ts`
- `games/beads/src/game/beads-game/board-interaction-coordinator.ts`
- `games/beads/src/game/beads-game/boot-setup-coordinator.ts`
- `games/beads/src/game/beads-game/effects-dispatch.ts`
- `games/beads/src/game/beads-game/feedback-fx.ts`
- `games/beads/src/game/beads-game/feedback-fx/combo-impact-pool.ts`
- `games/beads/src/game/beads-game/feedback-fx/flight-pool.ts`
- `games/beads/src/game/beads-game/feedback-fx/powerup-locate-fx.ts`
- `games/beads/src/game/beads-game/feedback-fx/wave-celebration-fx.ts`
- `games/beads/src/game/beads-game/game-settings.ts`
- `games/beads/src/game/beads-game/hit-test.ts`
- `games/beads/src/game/beads-game/hud-router.ts`
- `games/beads/src/game/beads-game/input-router.ts`
- `games/beads/src/game/beads-game/lifecycle-debug-coordinator.ts`
- `games/beads/src/game/beads-game/menu-projection.ts`
- `games/beads/src/game/beads-game/panel-router.ts`
- `games/beads/src/game/beads-game/panels-rank-ad-coordinator.ts`
- `games/beads/src/game/beads-game/powerup-coordinator.ts`
- `games/beads/src/game/beads-game/progression-guide-coordinator.ts`
- `games/beads/src/game/beads-game/run-flow-coordinator.ts`
- `games/beads/src/game/beads-game/snapshot-projection.ts`
- `games/beads/src/game/beads-game/solver-fx-queue.ts`
- `games/beads/src/game/beads-game/state-machine-builder.ts`
- `games/beads/src/game/beads-game/step-hint-coordinator.ts`
- `games/beads/src/game/beads-shell.ts`
- `games/beads/src/game/beads-shell/gallery-daily-coordinator.ts`
- `games/beads/src/game/beads-shell/menu-input-view-coordinator.ts`
- `games/beads/src/game/beads-shell/menu-start-coordinator.ts`
- `games/beads/src/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/src/game/beads-shell/progressive-transition-coordinator.ts`
- `games/beads/src/game/beads-shell/replay-coordinator.ts`
- `games/beads/src/game/beads-shell/shell-init-coordinator.ts`
- `games/beads/src/game/crash-snapshot.ts`
- `games/beads/src/game/difficulty.ts`
- `games/beads/src/game/level-import.ts`
- `games/beads/src/game/meta-save-schema.ts`
- `games/beads/src/game/meta-state.ts`
- `games/beads/src/game/meta-state/daily-ads.ts`
- `games/beads/src/game/meta-state/shop-cat.ts`
- `games/beads/src/game/meta-state/shop-inventory.ts`
- `games/beads/src/game/meta-state/stamina-economy.ts`
- `games/beads/src/game/meta-state/stamps-daily-prep.ts`
- `games/beads/src/game/misplaced-assembler.ts`
- `games/beads/src/game/save-schema.ts`
- `games/beads/src/game/state.ts`
- `games/beads/src/game/state/fx.ts`
- `games/beads/src/game/state/menu.ts`
- `games/beads/src/game/state/panel.ts`
- `games/beads/src/game/state/play.ts`
- `games/beads/src/index.ts`
- `games/beads/src/replay/demo.ts`
- `games/beads/src/replay/player.ts`
- `games/beads/src/replay/recorder.ts`
- `games/beads/src/replay/sandbox.ts`
- `games/beads/src/systems/apprentice-track.ts`
- `games/beads/src/systems/arc-ticket.ts`
- `games/beads/src/systems/board-camera.ts`
- `games/beads/src/systems/buy-confirm-panel.ts`
- `games/beads/src/systems/clear-panel.ts`
- `games/beads/src/systems/combo-vfx.ts`
- `games/beads/src/systems/fail-panel.ts`
- `games/beads/src/systems/finish-panel.ts`
- `games/beads/src/systems/flow-aura.ts`
- `games/beads/src/systems/flow-modifiers.ts`
- `games/beads/src/systems/idle-hint.ts`
- `games/beads/src/systems/pause-panel.ts`
- `games/beads/src/systems/placement.ts`
- `games/beads/src/systems/powerup-inventory.ts`
- `games/beads/src/systems/powerup-upgrade.ts`
- `games/beads/src/systems/powerups.ts`
- `games/beads/src/systems/rank-panel.ts`
- `games/beads/src/systems/replay-transport.ts`
- `games/beads/src/systems/result-panel.ts`
- `games/beads/src/systems/smart-select.ts`
- `games/beads/src/systems/spawner.ts`
- `games/beads/src/systems/sprint-settle.ts`
- `games/beads/src/systems/sprint.ts`
- `games/beads/src/systems/timer.ts`
- `games/beads/src/ui/main-menu-presenter.ts`
- `games/beads/src/ui/poster-export.ts`
- `games/beads/src/ui/ui-root.ts`
- `games/beads/src/view/bead-styles/diagonal-facet.ts`
- `games/beads/src/view/bead-styles/dual-tone-13.ts`
- `games/beads/src/view/bead-styles/facet-4.ts`
- `games/beads/src/view/bead-styles/handdrawn.ts`
- `games/beads/src/view/bead-styles/legacy-ten.ts`
- `games/beads/src/view/bead-styles/lineart-18.ts`
- `games/beads/src/view/bead-styles/registry.ts`
- `games/beads/src/view/bead-tint-mask.ts`
- `games/beads/src/view/daily-challenge-view.ts`
- `games/beads/src/view/debug-layer.ts`
- `games/beads/src/view/gallery-view.ts`
- `games/beads/src/view/level-select-view-model.ts`
- `games/beads/src/view/level-select-view.ts`
- `games/beads/src/view/locate-vfx.ts`
- `games/beads/src/view/menu-signage.ts`
- `games/beads/src/view/meta-layout.ts`
- `games/beads/src/view/meta-level-detail-page.ts`
- `games/beads/src/view/meta-menu.ts`
- `games/beads/src/view/meta-types.ts`
- `games/beads/src/view/meta-view.ts`
- `games/beads/src/view/meta-widgets.ts`
- `games/beads/src/view/modal-frame.ts`
- `games/beads/src/view/play-page.ts`
- `games/beads/src/view/play-page/draw-combo-vfx.ts`
- `games/beads/src/view/play-page/draw-hud.ts`
- `games/beads/src/view/play-page/draw-powerup-band.ts`
- `games/beads/src/view/play-page/draw-tray.ts`
- `games/beads/src/view/play-page/shared.ts`
- `games/beads/src/view/poster-view.ts`
- `games/beads/src/view/progressive-ui.ts`
- `games/beads/src/view/rank-view.ts`
- `games/beads/src/view/render-context.ts`
- `games/beads/src/view/replay-page.ts`
- `games/beads/src/view/settings-content.ts`
- `games/beads/src/view/signin-content.ts`
- `games/beads/src/view/skins-geometry.ts`
- `games/beads/src/view/timeout-view-model.ts`
- `games/beads/src/view/timeout-view.ts`
- `games/beads/src/view/toast-view.ts`
- `games/beads/src/view/ui-frame.ts`
- `games/beads/src/view/ui-theme.ts`
- `games/beads/src/view/ui-widgets.ts`
- `games/beads/src/view/view-model.ts`
- `games/beads/src/view/view-model/clear-panel.ts`
- `games/beads/src/view/view-model/finish-screen.ts`
- `games/beads/src/view/view-model/pause-panel.ts`
- `games/beads/src/view/wood-controls.ts`
- 上列文件经 `pnpm run framework:sync` 生成的 Cocos 镜像 `.ts`（⛔ 不含 `.meta`），路径形如：
- `games/beads/cocos/assets/scripts/game/bot/driver.ts`
- `games/beads/cocos/assets/scripts/game/bot/observe.ts`
- `games/beads/cocos/assets/scripts/game/bot/types.ts`
- `games/beads/cocos/assets/scripts/game/config/audio-voices.ts`
- `games/beads/cocos/assets/scripts/game/config/bead-charset.ts`
- `games/beads/cocos/assets/scripts/game/config/bead-styles/registry.ts`
- `games/beads/cocos/assets/scripts/game/config/levels.ts`
- `games/beads/cocos/assets/scripts/game/config/menu-carousel.ts`
- `games/beads/cocos/assets/scripts/game/entities/tray.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game-types.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/bead-conservation.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-camera-controller.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/board-interaction-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/boot-setup-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/effects-dispatch.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/combo-impact-pool.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/flight-pool.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/powerup-locate-fx.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/feedback-fx/wave-celebration-fx.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/game-settings.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/hit-test.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/hud-router.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/input-router.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/lifecycle-debug-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/menu-projection.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/panel-router.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/panels-rank-ad-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/powerup-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/progression-guide-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/run-flow-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/snapshot-projection.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/solver-fx-queue.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/state-machine-builder.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-game/step-hint-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/gallery-daily-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/menu-input-view-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/menu-start-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/meta-action-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/progressive-transition-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/replay-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/beads-shell/shell-init-coordinator.ts`
- `games/beads/cocos/assets/scripts/game/game/crash-snapshot.ts`
- `games/beads/cocos/assets/scripts/game/game/difficulty.ts`
- `games/beads/cocos/assets/scripts/game/game/level-import.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-save-schema.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/daily-ads.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/shop-cat.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/shop-inventory.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/stamina-economy.ts`
- `games/beads/cocos/assets/scripts/game/game/meta-state/stamps-daily-prep.ts`
- `games/beads/cocos/assets/scripts/game/game/misplaced-assembler.ts`
- `games/beads/cocos/assets/scripts/game/game/save-schema.ts`
- `games/beads/cocos/assets/scripts/game/game/state.ts`
- `games/beads/cocos/assets/scripts/game/game/state/fx.ts`
- `games/beads/cocos/assets/scripts/game/game/state/menu.ts`
- `games/beads/cocos/assets/scripts/game/game/state/panel.ts`
- `games/beads/cocos/assets/scripts/game/game/state/play.ts`
- `games/beads/cocos/assets/scripts/game/index.ts`
- `games/beads/cocos/assets/scripts/game/replay/demo.ts`
- `games/beads/cocos/assets/scripts/game/replay/player.ts`
- `games/beads/cocos/assets/scripts/game/replay/recorder.ts`
- `games/beads/cocos/assets/scripts/game/replay/sandbox.ts`
- `games/beads/cocos/assets/scripts/game/systems/apprentice-track.ts`
- `games/beads/cocos/assets/scripts/game/systems/arc-ticket.ts`
- `games/beads/cocos/assets/scripts/game/systems/board-camera.ts`
- `games/beads/cocos/assets/scripts/game/systems/buy-confirm-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/clear-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/combo-vfx.ts`
- `games/beads/cocos/assets/scripts/game/systems/fail-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/finish-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/flow-aura.ts`
- `games/beads/cocos/assets/scripts/game/systems/flow-modifiers.ts`
- `games/beads/cocos/assets/scripts/game/systems/idle-hint.ts`
- `games/beads/cocos/assets/scripts/game/systems/pause-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/placement.ts`
- `games/beads/cocos/assets/scripts/game/systems/powerup-inventory.ts`
- `games/beads/cocos/assets/scripts/game/systems/powerup-upgrade.ts`
- `games/beads/cocos/assets/scripts/game/systems/powerups.ts`
- `games/beads/cocos/assets/scripts/game/systems/rank-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/replay-transport.ts`
- `games/beads/cocos/assets/scripts/game/systems/result-panel.ts`
- `games/beads/cocos/assets/scripts/game/systems/smart-select.ts`
- `games/beads/cocos/assets/scripts/game/systems/spawner.ts`
- `games/beads/cocos/assets/scripts/game/systems/sprint-settle.ts`
- `games/beads/cocos/assets/scripts/game/systems/sprint.ts`
- `games/beads/cocos/assets/scripts/game/systems/timer.ts`
- `games/beads/cocos/assets/scripts/game/ui/main-menu-presenter.ts`
- `games/beads/cocos/assets/scripts/game/ui/poster-export.ts`
- `games/beads/cocos/assets/scripts/game/ui/ui-root.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/diagonal-facet.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/dual-tone-13.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/facet-4.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/handdrawn.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/legacy-ten.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/lineart-18.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-styles/registry.ts`
- `games/beads/cocos/assets/scripts/game/view/bead-tint-mask.ts`
- `games/beads/cocos/assets/scripts/game/view/daily-challenge-view.ts`
- `games/beads/cocos/assets/scripts/game/view/debug-layer.ts`
- `games/beads/cocos/assets/scripts/game/view/gallery-view.ts`
- `games/beads/cocos/assets/scripts/game/view/level-select-view-model.ts`
- `games/beads/cocos/assets/scripts/game/view/level-select-view.ts`
- `games/beads/cocos/assets/scripts/game/view/locate-vfx.ts`
- `games/beads/cocos/assets/scripts/game/view/menu-signage.ts`
- `games/beads/cocos/assets/scripts/game/view/meta-layout.ts`
- `games/beads/cocos/assets/scripts/game/view/meta-level-detail-page.ts`
- `games/beads/cocos/assets/scripts/game/view/meta-menu.ts`
- `games/beads/cocos/assets/scripts/game/view/meta-types.ts`
- `games/beads/cocos/assets/scripts/game/view/meta-view.ts`
- `games/beads/cocos/assets/scripts/game/view/meta-widgets.ts`
- `games/beads/cocos/assets/scripts/game/view/modal-frame.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-combo-vfx.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-hud.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-powerup-band.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/draw-tray.ts`
- `games/beads/cocos/assets/scripts/game/view/play-page/shared.ts`
- `games/beads/cocos/assets/scripts/game/view/poster-view.ts`
- `games/beads/cocos/assets/scripts/game/view/progressive-ui.ts`
- `games/beads/cocos/assets/scripts/game/view/rank-view.ts`
- `games/beads/cocos/assets/scripts/game/view/render-context.ts`
- `games/beads/cocos/assets/scripts/game/view/replay-page.ts`
- `games/beads/cocos/assets/scripts/game/view/settings-content.ts`
- `games/beads/cocos/assets/scripts/game/view/signin-content.ts`
- `games/beads/cocos/assets/scripts/game/view/skins-geometry.ts`
- `games/beads/cocos/assets/scripts/game/view/timeout-view-model.ts`
- `games/beads/cocos/assets/scripts/game/view/timeout-view.ts`
- `games/beads/cocos/assets/scripts/game/view/toast-view.ts`
- `games/beads/cocos/assets/scripts/game/view/ui-frame.ts`
- `games/beads/cocos/assets/scripts/game/view/ui-theme.ts`
- `games/beads/cocos/assets/scripts/game/view/ui-widgets.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model/clear-panel.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model/finish-screen.ts`
- `games/beads/cocos/assets/scripts/game/view/view-model/pause-panel.ts`
- `games/beads/cocos/assets/scripts/game/view/wood-controls.ts`
- `tools/scripts/arch-baseline.json`（**仅新增** `tuningBarrelMaxFanIn: 40`；禁止改 `fileRatchets` 数值与键集）
- `tools/scripts/check-architecture.mjs`
- `production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/tasks.md`
- `production/specs/beads-refactor-wave-f1-tuning-barrel-decouple/checklist.md`

### 明确禁止触碰
- ⛔ 所有 `games/beads/tests/**`
- ⛔ `games/beads/src/config/tuning.ts` 与 `games/beads/src/config/tuning/**`（barrel 与子文件本体不改）
- ⛔ `BEADS_SLICE_DIRS` / `BEADS_SLICE_HOSTS`（属 F6）
- ⛔ `fileRatchets` 收紧（属 F6）
- ⛔ `packages/**`、`games/breakout/**`、`tools/scripts/**` 其他脚本
- ⛔ 任何 `.scene` / `.prefab` / `.meta`（L1）
- ⛔ `production/TASKS.md`、`production/TASKS-DETAIL.md`（盲审 PASS 后由盲审端闭合）

## 5. Out of Scope（明确不做）

- ❌ 不改测试、工具脚本、取证脚本、Cocos 宿主脚本里的 barrel 导入
- ❌ 不删除 `config/tuning.ts` barrel
- ❌ 不把 `beads-game.ts` 收到 `<1,000L`，不改字段可见性，不拆状态容器，不合并公共转发方法
- ❌ 不扩编切片目录、不收紧体量棘轮、不归档 Wave F 规划（均属 F6 或后续波）
- ❌ 不借本单清理 F5a 编译期引用锚 `__f5aWiringAnchor`

## 6. 验收场景（WHEN / THEN）

### Scenario: 正常主路径（src 扇入降到上限内）
- **WHEN** 运行 `node tools/scripts/analyze-beads-arch.mjs --json` 与 `pnpm run check:arch`
- **THEN** `tuningBarrelFanIn.count ≤ 40` 且 `runtimeCount ≤ 40`；`beads-game.ts` 不再出现在 `importers`；`check:arch` 0 violation；`config/tuning.ts` 仍在。

### Scenario: 边界 / 棘轮不够用时保留 barrel 名额
- **WHEN** 某 importer 直连后会超过该文件当前 `fileRatchets` 上限
- **THEN** 该文件可留在剩余 ≤40 名额并在 checklist 登记路径与实测行数/tok；禁止放宽棘轮，禁止改测试。

### Scenario: 异常 / 存量红与全仓门禁
- **WHEN** 运行 `pnpm run typecheck && pnpm run framework:sync:check && pnpm run check:arch:selftest && pnpm run verify`，或出现白名单外存量/环境红
- **THEN** 0 类型错误；`selftest` `FAIL = 0` 且 `7/10/42` 仍精确相等；`verify` **27 PASS / 1 WARN / 0 SKIP / 0 FAIL**（`beads-game.ts` 仍留拆分候选属预期）；白名单外红项只报不修。
